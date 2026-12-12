from datetime import date
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.time_utils import UtcDatetime, dhaka_today

BloodGroupType = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]


class DonorApplicationCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    blood_group: BloodGroupType
    mobile_number: str = Field(..., min_length=6, max_length=30)
    phone_number: str | None = Field(None, max_length=30)
    nid_number: str = Field(..., min_length=5, max_length=50)
    education_institution: str = Field(..., min_length=2, max_length=200)
    date_of_birth: date | None = None
    weight_kg: float | None = Field(None, ge=30, le=250)
    medical_notes: str | None = Field(None, max_length=1000)
    present_address: str = Field(..., min_length=2, max_length=255)
    permanent_address: str = Field(..., min_length=2, max_length=255)
    last_donation_date: date | None = None

    @field_validator(
        "full_name",
        "mobile_number",
        "nid_number",
        "education_institution",
        "present_address",
        "permanent_address",
        mode="before",
    )
    @classmethod
    def strip_required_text(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v

    @field_validator("phone_number", "medical_notes", mode="before")
    @classmethod
    def strip_optional_nullable_text(cls, v: object) -> object:
        if isinstance(v, str):
            cleaned = v.strip()
            return cleaned or None
        return v

    @field_validator("blood_group", mode="before")
    @classmethod
    def normalize_blood_group(cls, v: str) -> str:
        return v.strip().upper() if isinstance(v, str) else v

    @field_validator("last_donation_date")
    @classmethod
    def validate_last_donation_date(cls, v: date | None) -> date | None:
        if v is not None and v > dhaka_today():
            raise ValueError("last_donation_date cannot be in the future")
        return v


class DonorApplicationResponse(BaseModel):
    id: int
    user_id: int
    username: str
    full_name: str
    blood_group: str
    mobile_number: str
    phone_number: str | None
    nid_number: str
    education_institution: str
    present_address: str
    permanent_address: str
    date_of_birth: date | None
    weight_kg: float | None
    medical_notes: str | None
    last_donation_date: date | None
    status: str
    admin_note: str | None
    reviewed_by_admin_id: int | None
    created_at: UtcDatetime
    reviewed_at: UtcDatetime | None
    email: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

    @field_validator("nid_number", mode="before")
    @classmethod
    def mask_nid(cls, v: str) -> str:
        if not v or len(v) <= 4:
            return "****"
        return "*" * (len(v) - 4) + v[-4:]


class DonorApplicationAdminResponse(BaseModel):
    id: int
    user_id: int
    username: str
    full_name: str
    blood_group: str
    mobile_number: str
    phone_number: str | None
    nid_number: str
    education_institution: str
    present_address: str
    permanent_address: str
    date_of_birth: date | None
    weight_kg: float | None
    medical_notes: str | None
    last_donation_date: date | None
    status: str
    admin_note: str | None
    reviewed_by_admin_id: int | None
    created_at: UtcDatetime
    reviewed_at: UtcDatetime | None
    email: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class DonorApplicationReview(BaseModel):
    decision: Literal["approved", "rejected"]
    admin_note: str | None = Field(None, max_length=500)
    review_note: str | None = Field(None, max_length=500)
    rejection_reason: str | None = Field(None, max_length=500)

    @model_validator(mode="after")
    def validate_rejection_reason(self) -> "DonorApplicationReview":
        resolved_note = next(
            (
                val.strip()
                for val in (self.admin_note, self.review_note, self.rejection_reason)
                if isinstance(val, str) and val.strip()
            ),
            None,
        )
        self.admin_note = resolved_note
        if self.decision == "rejected" and not resolved_note:
            raise ValueError(
                "Rejection reason (admin_note) is required when rejecting."
            )
        return self


class DonorSelfUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=150)
    mobile_number: str | None = Field(None, min_length=6, max_length=30)
    phone_number: str | None = Field(None, max_length=30)
    education_institution: str | None = Field(None, min_length=2, max_length=200)
    present_address: str | None = Field(None, min_length=2, max_length=255)
    permanent_address: str | None = Field(None, min_length=2, max_length=255)
    weight_kg: float | None = Field(None, ge=30, le=250)
    medical_notes: str | None = Field(None, max_length=1000)
    is_available: bool | None = None

    @field_validator(
        "full_name",
        "mobile_number",
        "education_institution",
        "present_address",
        "permanent_address",
        mode="before",
    )
    @classmethod
    def strip_min_length_text(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v

    @field_validator("phone_number", "medical_notes", mode="before")
    @classmethod
    def strip_optional_nullable_text(cls, v: object) -> object:
        if isinstance(v, str):
            cleaned = v.strip()
            return cleaned or None
        return v


class EmergencyDonorItem(BaseModel):
    donor_id: int
    user_id: int
    full_name: str
    blood_group: str
    mobile_number: str | None = None
    phone_number: str | None = None
    primary_contact: str | None = None
    tel_link: str | None = None
    present_address: str | None = None
    education_institution: str | None = None
    is_available: bool
    is_verified: bool
    can_donate_now: bool
    days_remaining: int
    next_eligible_date: date | None = None
    last_donation_date: date | None = None


class EmergencyDonorListResponse(BaseModel):
    filter_blood_group: str | None = None
    compatible_with_group: str | None = None
    area: str | None = None
    total_count: int = 0
    count: int
    limit: int = 20
    offset: int = 0
    donors: list[EmergencyDonorItem]


class DonorNotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    donor_profile_id: int
    user_id: int
    blood_request_id: int
    title: str
    blood_group: str
    urgency: str
    patient_name: str
    patient_age: int
    medical_condition: str
    hospital_name: str
    hospital_address: str
    ward_or_cabin: str | None = None
    units_needed: int
    needed_date: date
    contact_person: str
    contact_phone: str
    message: str
    email_sent: bool
    is_read: bool
    read_at: UtcDatetime | None = None
    created_at: UtcDatetime
