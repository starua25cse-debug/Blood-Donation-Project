from datetime import date
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, EmailStr

from app.core.time_utils import UtcDatetime
from app.schemas.blood_request import BloodRequestResponse
from app.schemas.user import UserResponse


class AdminRecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    username: str
    email: EmailStr
    promoted_by_admin_id: Optional[int] = None
    created_at: UtcDatetime


class PromoteUserResponse(BaseModel):
    message: str
    user_id: int
    username: str
    role: str
    admin_record: AdminRecordResponse


class AdminUserListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: List[UserResponse]


class AdminUserDetailResponse(BaseModel):
    id: int
    username: str
    email: EmailStr
    first_name: str
    last_name: str
    full_name: str
    phone: str
    role: str
    blood_group: str
    is_verified: bool
    is_active: bool
    is_available: bool
    present_address: str
    permanent_address: str
    created_at: UtcDatetime
    updated_at: UtcDatetime

    has_donor_profile: bool
    donor_profile_id: Optional[int] = None
    mobile_number: Optional[str] = None
    education_institution: Optional[str] = None
    nid_masked: Optional[str] = None
    nid_number: Optional[str] = None
    date_of_birth: Optional[date] = None
    weight_kg: Optional[float] = None
    medical_notes: Optional[str] = None
    donor_present_address: Optional[str] = None
    donor_permanent_address: Optional[str] = None
    last_donation_date: Optional[date] = None
    next_eligible_date: Optional[date] = None
    can_donate_now: bool = True
    days_remaining: int = 0
    total_donations: int = 0
    blood_requests_count: int = 0
    latest_application_status: Optional[str] = None


class AdminDonorProfileItem(BaseModel):
    id: int
    user_id: int
    full_name: str
    username: str
    blood_group: str
    mobile_number: Optional[str] = None
    phone_number: Optional[str] = None
    nid_number: Optional[str] = None
    education_institution: Optional[str] = None
    date_of_birth: Optional[date] = None
    weight_kg: Optional[float] = None
    medical_notes: Optional[str] = None
    present_address: Optional[str] = None
    permanent_address: Optional[str] = None
    is_available: bool
    is_verified: bool
    last_donation_date: Optional[date] = None
    total_donations: int
    next_eligible_date: Optional[date] = None
    can_donate_now: bool
    days_remaining: int
    updated_at: UtcDatetime


class AdminDonorListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: List[AdminDonorProfileItem]


class AdminBloodRequestListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: List[BloodRequestResponse]


class ExpireRequestsResponse(BaseModel):
    expired_count: int
    message: str


class AdminDonationRecordItem(BaseModel):
    id: int
    donor_id: int
    donor_name: str
    donor_username: str
    donor_blood_group: str
    request_id: Optional[int] = None
    donation_date: date
    location: str
    units_donated: int
    notes: Optional[str] = None
    verified_by_admin: bool
    created_at: UtcDatetime


class AdminDonationRecordListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: List[AdminDonationRecordItem]


class AuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_user_id: Optional[int] = None
    actor_role: Optional[str] = None
    action: str
    target_type: str
    target_id: Optional[str] = None
    details: Optional[str] = None
    created_at: UtcDatetime


class AuditLogListResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: List[AuditLogResponse]
