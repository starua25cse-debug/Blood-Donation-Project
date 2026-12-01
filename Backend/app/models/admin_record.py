from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Integer, String

from app.core.admin_database import AdminBase


class AdminRecord(AdminBase):
    __tablename__ = "admin_records"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, unique=True, index=True, nullable=False)
    username = Column(String(50), unique=True, index=True, nullable=False)
    email = Column(String(180), unique=True, index=True, nullable=False)
    promoted_by_admin_id = Column(Integer, nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
