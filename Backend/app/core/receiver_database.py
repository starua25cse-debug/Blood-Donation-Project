from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings
from app.core.database import normalize_database_url

_receiver_database_url = normalize_database_url(settings.RECEIVER_DATABASE_URL)
connect_args = (
    {"check_same_thread": False}
    if _receiver_database_url.startswith("sqlite")
    else {}
)
receiver_engine = create_engine(
    _receiver_database_url, connect_args=connect_args, pool_pre_ping=True
)
ReceiverSessionLocal = sessionmaker(
    autocommit=False, autoflush=False, bind=receiver_engine
)
ReceiverBase = declarative_base()


def get_receiver_db():
    db = ReceiverSessionLocal()
    try:
        yield db
    finally:
        db.close()
