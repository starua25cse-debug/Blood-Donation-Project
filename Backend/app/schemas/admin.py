from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, EmailStr


class AdminRecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    username: str
    email: EmailStr
    promoted_by_admin_id: Optional[int] = None
    created_at: datetime


class PromoteUserResponse(BaseModel):
    message: str
    user_id: int
    username: str
    role: str
    admin_record: AdminRecordResponse
