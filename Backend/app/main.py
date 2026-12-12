from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address
from sqlalchemy import inspect, text

import app.core.sqlite_tuning  # noqa: F401
from app.api.v1 import api_router
from app.core.config import settings
from app.core.database import Base, engine
from app.core.donor_database import DonorBase, donor_engine
from app.core.receiver_database import ReceiverBase, receiver_engine
from app.models import (  # noqa: F401
    admin_record,
    audit_log,
    blood_request,
    donation_record,
    donor_profile,
    receiver_profile,
    user,
)

logger = logging.getLogger(__name__)


def init_databases() -> None:
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name == "sqlite":
        with engine.begin() as conn:
            cols = {col["name"] for col in inspect(conn).get_columns("users")}
            if "token_version" not in cols:
                conn.execute(
                    text(
                        "ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1"
                    )
                )
    DonorBase.metadata.create_all(bind=donor_engine)
    ReceiverBase.metadata.create_all(bind=receiver_engine)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_databases()
    yield


limiter = Limiter(
    key_func=get_remote_address, default_limits=[settings.RATE_LIMIT_PER_MINUTE]
)

app = FastAPI(title=settings.APP_NAME, lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()]
allow_all_origins = not origins or origins == ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if allow_all_origins else origins,
    allow_origin_regex=r"^https://.*\.vercel\.app$",
    allow_credentials=not allow_all_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.exception_handler(OverflowError)
async def overflow_exception_handler(request: Request, exc: OverflowError):
    return JSONResponse(
        status_code=422,
        content={"detail": "Integer value exceeds maximum allowed database range."},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error", "path": str(request.url.path)},
    )


@app.get("/")
def root():
    return {"status": "ok", "app": settings.APP_NAME}


@app.get("/health")
def health_check():
    db_status = {}
    for name, eng in [
        ("main_db", engine),
        ("donor_db", donor_engine),
        ("receiver_db", receiver_engine),
    ]:
        try:
            with eng.connect() as conn:
                conn.execute(text("SELECT 1"))
            db_status[name] = "connected"
        except Exception:
            db_status[name] = "error"

    all_ok = all(v == "connected" for v in db_status.values())
    return {"status": "healthy" if all_ok else "degraded", "databases": db_status}
