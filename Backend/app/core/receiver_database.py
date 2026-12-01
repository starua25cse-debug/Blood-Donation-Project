from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings

connect_args = (
    {"check_same_thread": False}
    if settings.RECEIVER_DATABASE_URL.startswith("sqlite")
    else {}
)
receiver_engine = create_engine(
    settings.RECEIVER_DATABASE_URL, connect_args=connect_args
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
