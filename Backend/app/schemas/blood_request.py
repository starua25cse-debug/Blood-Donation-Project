from datetime import date
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.time_utils import UtcDatetime, dhaka_today

BloodGroupType = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
RequestStatusType = Literal["open", "fulfilled", "cancelled", "expired"]
MedicalConditionType = Literal[
    "surgery",
    "accident",
    "dengue",
    "pregnancy_delivery",
    "thalassemia_cancer",
    "dialysis",
    "other",
]
UrgencyType = Literal["critical", "urgent", "normal"]


class BloodRequestCreate(BaseModel):
    patient_name: str = Field(..., min_length=2, max_length=140)
    patient_age: int = Field(..., ge=0, le=120)
    blood_group: BloodGroupType
    medical_condition: MedicalConditionType
    condition_details: Optional[str] = Field(None, max_length=500)
    hospital_name: str = Field(..., min_length=2, max_length=180)
    hospital_address: str = Field(..., min_length=2, max_length=255)
    ward_or_cabin: Optional[str] = Field(None, max_length=100)
    units_needed: int = Field(1, ge=1, le=20)
    needed_date: date
    urgency: UrgencyType = "urgent"
    contact_person: str = Field(..., min_length=2, max_length=150)
    contact_phone: str = Field(..., min_length=6, max_length=30)
    present_address: Optional[str] = Field(None, max_length=255)
    permanent_address: Optional[str] = Field(None, max_length=255)
    notes: Optional[str] = Field(None, max_length=1000)

    @field_validator(
        "patient_name",
        "hospital_name",
        "hospital_address",
        "contact_person",
        "contact_phone",
        mode="before",
    )
    @classmethod
    def strip_required_text(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v

    @field_validator(
        "condition_details",
        "ward_or_cabin",
        "present_address",
        "permanent_address",
        "notes",
        mode="before",
    )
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

    @field_validator("needed_date")
    @classmethod
    def validate_needed_date(cls, v: date) -> date:
        if v < dhaka_today():
            raise ValueError("needed_date cannot be in the past")
        return v


class BloodRequestUpdate(BaseModel):
    patient_name: Optional[str] = Field(None, min_length=2, max_length=140)
    patient_age: Optional[int] = Field(None, ge=0, le=120)
    blood_group: Optional[BloodGroupType] = None
    medical_condition: Optional[MedicalConditionType] = None
    condition_details: Optional[str] = Field(None, max_length=500)
    units_needed: Optional[int] = Field(None, ge=1, le=20)
    urgency: Optional[UrgencyType] = None
    hospital_name: Optional[str] = Field(None, min_length=2, max_length=180)
    hospital_address: Optional[str] = Field(None, min_length=2, max_length=255)
    ward_or_cabin: Optional[str] = Field(None, max_length=100)
    contact_person: Optional[str] = Field(None, min_length=2, max_length=150)
    contact_phone: Optional[str] = Field(None, min_length=6, max_length=30)
    present_address: Optional[str] = Field(None, min_length=2, max_length=255)
    permanent_address: Optional[str] = Field(None, min_length=2, max_length=255)
    needed_date: Optional[date] = None
    notes: Optional[str] = Field(None, max_length=1000)
    status: Optional[RequestStatusType] = None

    @field_validator(
        "patient_name",
        "hospital_name",
        "hospital_address",
        "contact_person",
        "contact_phone",
        "present_address",
        "permanent_address",
        mode="before",
    )
    @classmethod
    def strip_text_fields(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v

    @field_validator("condition_details", "ward_or_cabin", "notes", mode="before")
    @classmethod
    def strip_optional_nullable_text(cls, v: object) -> object:
        if isinstance(v, str):
            cleaned = v.strip()
            return cleaned or None
        return v

    @field_validator("blood_group", mode="before")
    @classmethod
    def normalize_blood_group(cls, v: Optional[str]) -> Optional[str]:
        return v.strip().upper() if isinstance(v, str) else v


class BloodRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    requester_id: int
    patient_name: str
    patient_age: int
    blood_group: str
    medical_condition: str
    condition_details: Optional[str] = None
    units_needed: int
    urgency: str
    needed_date: date
    hospital_name: str
    hospital_address: str
    ward_or_cabin: Optional[str] = None
    contact_person: str
    contact_phone: Optional[str] = None
    present_address: str
    permanent_address: Optional[str] = None
    notes: Optional[str] = None
    status: str
    created_at: UtcDatetime


PledgeStatusType = Literal["pledged", "completed", "cancelled"]


class BloodRequestPledgeCreate(BaseModel):
    units_pledged: int = Field(1, ge=1, le=5)
    message: Optional[str] = Field(None, max_length=500)

    @field_validator("message", mode="before")
    @classmethod
    def strip_message(cls, v: object) -> object:
        if isinstance(v, str):
            cleaned = v.strip()
            return cleaned or None
        return v


class BloodRequestPledgeStatusUpdate(BaseModel):
    status: Literal["completed", "cancelled"]


class BloodRequestPledgeResponse(BaseModel):
    id: int
    request_id: int
    donor_user_id: int
    donor_name: str
    donor_phone: str
    donor_blood_group: str
    units_pledged: int
    message: Optional[str]
    status: str
    created_at: UtcDatetime

    model_config = ConfigDict(from_attributes=True)
