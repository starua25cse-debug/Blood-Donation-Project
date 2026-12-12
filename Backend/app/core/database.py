from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings

def normalize_database_url(url: str) -> str:
    """Normalize legacy postgres:// URLs to postgresql:// for SQLAlchemy."""
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql://", 1)
    return url


_database_url = normalize_database_url(settings.DATABASE_URL)
connect_args = (
    {"check_same_thread": False} if _database_url.startswith("sqlite") else {}
)
engine = create_engine(_database_url, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
