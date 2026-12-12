from datetime import date, datetime, timezone
import re
from typing import Literal, Optional
from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_serializer,
    field_validator,
)

BloodGroupType = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
RoleType = Literal["user", "admin"]
USERNAME_REGEX = re.compile(r"^[A-Za-z0-9_.-]{3,50}$")


class UserRegister(BaseModel):
    first_name: str = Field(..., min_length=1, max_length=100)
    last_name: str = Field(..., min_length=1, max_length=100)
    username: str = Field(
        ..., min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]{3,50}$"
    )
    email: EmailStr
    phone: str = Field(..., min_length=5, max_length=30)
    password: str = Field(..., min_length=8, max_length=128)
    blood_group: BloodGroupType
    present_address: str = Field(..., min_length=1, max_length=255)
    permanent_address: str = Field(..., min_length=1, max_length=255)

    @field_validator(
        "first_name",
        "last_name",
        "phone",
        "present_address",
        "permanent_address",
        mode="before",
    )
    @classmethod
    def strip_text_fields(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        clean = v.strip()
        if not USERNAME_REGEX.fullmatch(clean):
            raise ValueError(
                "Username may only contain letters, digits, underscores, dots, and hyphens (3-50 characters)."
            )
        return clean

    @field_validator("blood_group", mode="before")
    @classmethod
    def normalize_blood_group(cls, v: str) -> str:
        return v.strip().upper() if isinstance(v, str) else v


class UserProfileUpdate(BaseModel):
    first_name: Optional[str] = Field(None, min_length=1, max_length=100)
    last_name: Optional[str] = Field(None, min_length=1, max_length=100)
    username: Optional[str] = Field(
        None, min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]{3,50}$"
    )
    phone: Optional[str] = Field(None, min_length=5, max_length=30)
    blood_group: Optional[BloodGroupType] = None
    present_address: Optional[str] = Field(None, min_length=1, max_length=255)
    permanent_address: Optional[str] = Field(None, min_length=1, max_length=255)
    is_available: Optional[bool] = None

    @field_validator(
        "first_name",
        "last_name",
        "phone",
        "present_address",
        "permanent_address",
        mode="before",
    )
    @classmethod
    def strip_optional_text_fields(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        clean = v.strip()
        if not USERNAME_REGEX.fullmatch(clean):
            raise ValueError(
                "Username may only contain letters, digits, underscores, dots, and hyphens (3-50 characters)."
            )
        return clean

    @field_validator("blood_group", mode="before")
    @classmethod
    def normalize_blood_group(cls, v: Optional[str]) -> Optional[str]:
        return v.strip().upper() if isinstance(v, str) else v


class UserUpdate(UserProfileUpdate):
    pass


class UserAdminUpdate(UserProfileUpdate):
    is_active: Optional[bool] = None
    is_verified: Optional[bool] = None
    role: Optional[str] = None


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    first_name: str
    last_name: str
    username: str
    email: EmailStr
    phone: str
    role: str
    blood_group: str
    present_address: str
    permanent_address: str
    is_available: bool
    is_active: bool
    is_verified: bool
    last_donation_date: Optional[date] = None
    next_eligible_date: Optional[date] = None
    can_donate_now: bool = True
    days_remaining: int = 0
    created_at: datetime

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()


class DonorProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    first_name: str
    last_name: str
    username: str
    phone: str
    blood_group: str
    present_address: str
    permanent_address: str
    is_available: bool
    is_verified: bool
    last_donation_date: Optional[date] = None
    next_eligible_date: Optional[date] = None
    can_donate_now: bool = True
    days_remaining: int = 0


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)
    new_password: str = Field(..., min_length=8, max_length=128)


class EmailChangeRequestPayload(BaseModel):
    new_email: EmailStr
    current_password: str = Field(..., min_length=1, max_length=128)


class EmailChangeRequestResponse(BaseModel):
    message: str
    pending_email: EmailStr
    expires_in_minutes: int
    dev_otp: Optional[str] = None


class EmailChangeConfirmPayload(BaseModel):
    new_email: EmailStr
    otp: str = Field(..., pattern=r"^\d{6}$")
