from datetime import date, datetime, timezone
from sqlalchemy import Boolean, Column, Date, DateTime, Float, Integer, String, Text

from app.core.donor_database import DonorBase


class DonorProfile(DonorBase):
    __tablename__ = "donor_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, unique=True, index=True, nullable=False)
    full_name = Column(String(150), nullable=False)
    username = Column(String(100), unique=True, index=True, nullable=False)
    blood_group = Column(String(10), index=True, nullable=False)

    mobile_number = Column(String(30), nullable=True)
    phone_number = Column(String(30), nullable=True)
    nid_number = Column(String(50), index=True, nullable=True)
    education_institution = Column(String(200), nullable=True)
    date_of_birth = Column(Date, nullable=True)
    weight_kg = Column(Float, nullable=True)
    medical_notes = Column(Text, nullable=True)

    present_address = Column(String(255), nullable=True)
    permanent_address = Column(String(255), nullable=True)

    is_available = Column(Boolean, default=True, nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)
    last_donation_date = Column(Date, nullable=True)
    total_donations = Column(Integer, default=0, nullable=False)

    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class DonorApplication(DonorBase):
    __tablename__ = "donor_applications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, index=True, nullable=False)
    username = Column(String(100), index=True, nullable=False)

    full_name = Column(String(150), nullable=False)
    blood_group = Column(String(10), index=True, nullable=False)
    mobile_number = Column(String(30), nullable=False)
    phone_number = Column(String(30), nullable=True)
    nid_number = Column(String(50), nullable=False)
    education_institution = Column(String(200), nullable=False)
    date_of_birth = Column(Date, nullable=True)
    weight_kg = Column(Float, nullable=True)
    medical_notes = Column(Text, nullable=True)

    present_address = Column(String(255), nullable=False)
    permanent_address = Column(String(255), nullable=False)
    last_donation_date = Column(Date, nullable=True)

    # pending | approved | rejected
    status = Column(String(20), default="pending", index=True, nullable=False)
    admin_note = Column(Text, nullable=True)
    reviewed_by_admin_id = Column(Integer, nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class DonorDonationHistory(DonorBase):
    __tablename__ = "donor_donation_histories"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, index=True, nullable=False)
    donor_profile_id = Column(Integer, index=True, nullable=True)
    donation_date = Column(Date, nullable=False)
    location = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    verified_by_admin = Column(Boolean, default=False, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class DonorNotification(DonorBase):
    __tablename__ = "donor_notifications"

    id = Column(Integer, primary_key=True, index=True)
    donor_profile_id = Column(Integer, index=True, nullable=False)
    user_id = Column(Integer, index=True, nullable=False)
    blood_request_id = Column(Integer, index=True, nullable=False)

    title = Column(String(200), nullable=False)
    blood_group = Column(String(10), index=True, nullable=False)
    urgency = Column(String(20), nullable=False)
    patient_name = Column(String(140), nullable=False)
    patient_age = Column(Integer, nullable=False)
    medical_condition = Column(String(60), nullable=False)
    hospital_name = Column(String(180), nullable=False)
    hospital_address = Column(String(255), nullable=False)
    ward_or_cabin = Column(String(100), nullable=True)
    units_needed = Column(Integer, default=1, nullable=False)
    needed_date = Column(Date, nullable=False)
    contact_person = Column(String(150), nullable=False)
    contact_phone = Column(String(30), nullable=False)

    message = Column(Text, nullable=False)
    email_sent = Column(Boolean, default=False, nullable=False)
    is_read = Column(Boolean, default=False, index=True, nullable=False)
    read_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
