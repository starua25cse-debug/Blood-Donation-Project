from datetime import date
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.time_utils import UtcDatetime, dhaka_today


class DonationRecordCreate(BaseModel):
    request_id: Optional[int] = None
    donation_date: date
    location: str = Field(..., min_length=1, max_length=180)
    units_donated: int = Field(1, ge=1, le=10)
    notes: Optional[str] = None

    @field_validator("location", mode="before")
    @classmethod
    def strip_location(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v

    @field_validator("notes", mode="before")
    @classmethod
    def strip_notes(cls, v: object) -> object:
        if isinstance(v, str):
            cleaned = v.strip()
            return cleaned or None
        return v

    @field_validator("donation_date")
    @classmethod
    def validate_donation_date(cls, v: date) -> date:
        if v > dhaka_today():
            raise ValueError("donation_date cannot be in the future")
        return v


class DonationRecordUpdate(BaseModel):
    donation_date: Optional[date] = None
    location: Optional[str] = Field(None, min_length=1, max_length=180)
    units_donated: Optional[int] = Field(None, ge=1, le=10)
    notes: Optional[str] = None
    verified_by_admin: Optional[bool] = None

    @field_validator("location", mode="before")
    @classmethod
    def strip_location(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v

    @field_validator("notes", mode="before")
    @classmethod
    def strip_notes(cls, v: object) -> object:
        if isinstance(v, str):
            cleaned = v.strip()
            return cleaned or None
        return v

    @field_validator("donation_date")
    @classmethod
    def validate_donation_date(cls, v: Optional[date]) -> Optional[date]:
        if v is not None and v > dhaka_today():
            raise ValueError("donation_date cannot be in the future")
        return v


class DonationRecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    donor_id: int
    request_id: Optional[int] = None
    donation_date: date
    location: str
    units_donated: int
    notes: Optional[str] = None
    verified_by_admin: bool
    created_at: UtcDatetime
