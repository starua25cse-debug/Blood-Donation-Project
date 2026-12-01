from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings

connect_args = (
    {"check_same_thread": False}
    if settings.DONOR_DATABASE_URL.startswith("sqlite")
    else {}
)
donor_engine = create_engine(settings.DONOR_DATABASE_URL, connect_args=connect_args)
DonorSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=donor_engine)
DonorBase = declarative_base()


def get_donor_db():
    db = DonorSessionLocal()
    try:
        yield db
    finally:
        db.close()
