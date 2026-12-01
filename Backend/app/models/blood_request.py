from datetime import datetime, timezone
from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from app.core.database import Base


class BloodRequest(Base):
    __tablename__ = "blood_requests"

    id = Column(Integer, primary_key=True, index=True)
    requester_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    patient_name = Column(String(140), index=True, nullable=False)
    blood_group = Column(String(5), index=True, nullable=False)
    units_needed = Column(Integer, default=1, nullable=False)
    urgency = Column(String(20), index=True, default="urgent", nullable=False)
    hospital_name = Column(String(180), index=True, nullable=False)
    present_address = Column(String(255), nullable=False)
    permanent_address = Column(String(255), nullable=True)
    contact_phone = Column(String(30), nullable=False)
    needed_date = Column(Date, index=True, nullable=False)
    notes = Column(Text, nullable=True)
    status = Column(String(20), index=True, default="open", nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    requester = relationship("User", back_populates="blood_requests")
