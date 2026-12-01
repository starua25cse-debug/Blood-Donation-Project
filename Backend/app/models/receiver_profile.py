from datetime import date, datetime, timezone
from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.core.receiver_database import ReceiverBase


class ReceiverProfile(ReceiverBase):
    __tablename__ = "receiver_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, unique=True, index=True, nullable=False)
    full_name = Column(String(200), nullable=False)
    username = Column(String(50), unique=True, index=True, nullable=False)
    phone = Column(String(30), index=True, nullable=False)
    blood_group = Column(String(5), index=True, nullable=False)
    present_address = Column(String(255), nullable=False)
    permanent_address = Column(String(255), nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    requests = relationship(
        "ReceiverBloodRequest",
        back_populates="receiver_profile",
        cascade="all, delete-orphan",
    )


class ReceiverBloodRequest(ReceiverBase):
    __tablename__ = "receiver_blood_requests"

    id = Column(Integer, primary_key=True, index=True)
    receiver_profile_id = Column(
        Integer,
        ForeignKey("receiver_profiles.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    requester_id = Column(Integer, index=True, nullable=False)

    patient_name = Column(String(140), index=True, nullable=False)
    patient_age = Column(Integer, nullable=False)
    blood_group = Column(String(5), index=True, nullable=False)

    medical_condition = Column(String(60), index=True, nullable=False)
    condition_details = Column(Text, nullable=True)

    units_needed = Column(Integer, default=1, nullable=False)
    urgency = Column(String(20), index=True, default="urgent", nullable=False)
    needed_date = Column(Date, index=True, nullable=False)

    hospital_name = Column(String(180), index=True, nullable=False)
    hospital_address = Column(String(255), nullable=False)
    ward_or_cabin = Column(String(100), nullable=True)

    contact_person = Column(String(150), nullable=False)
    contact_phone = Column(String(30), nullable=False)
    present_address = Column(String(255), nullable=False)
    permanent_address = Column(String(255), nullable=True)

    notes = Column(Text, nullable=True)
    status = Column(String(20), index=True, default="open", nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    receiver_profile = relationship("ReceiverProfile", back_populates="requests")


class BloodRequestPledge(ReceiverBase):
    __tablename__ = "blood_request_pledges"

    id = Column(Integer, primary_key=True, index=True)
    request_id = Column(
        Integer,
        ForeignKey("receiver_blood_requests.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    donor_user_id = Column(Integer, index=True, nullable=False)
    donor_name = Column(String(150), nullable=False)
    donor_phone = Column(String(30), nullable=False)
    donor_blood_group = Column(String(5), nullable=False)
    units_pledged = Column(Integer, default=1, nullable=False)
    message = Column(String(500), nullable=True)
    status = Column(
        String(20), index=True, default="pledged", nullable=False
    )  # pledged | completed | cancelled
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
