from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings
from app.core.database import normalize_database_url

_donor_database_url = normalize_database_url(settings.DONOR_DATABASE_URL)
connect_args = (
    {"check_same_thread": False}
    if _donor_database_url.startswith("sqlite")
    else {}
)
donor_engine = create_engine(
    _donor_database_url, connect_args=connect_args, pool_pre_ping=True
)
DonorSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=donor_engine)
DonorBase = declarative_base()


def get_donor_db():
    db = DonorSessionLocal()
    try:
        yield db
    finally:
        db.close()
