from fastapi import APIRouter, Depends, Path, status
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, require_admin
from app.core.database import get_db
from app.core.donor_database import get_donor_db
from app.core.receiver_database import get_receiver_db
from app.models.user import User
from app.schemas.user import UserProfileUpdate, UserResponse
from app.services.audit_service import AuditService
from app.services.donation_record_service import DonationRecordService
from app.services.user_service import UserService

router = APIRouter(prefix="/users", tags=["Users"])


@router.patch("/me", response_model=UserResponse)
def update_my_profile(
    payload: UserProfileUpdate,
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
    current_user: User = Depends(get_current_user),
):
    updated_user = UserService.update_user_profile(
        db=db,
        target_user=current_user,
        payload=payload,
        donor_db=donor_db,
        receiver_db=receiver_db,
    )
    return DonationRecordService.attach_donation_eligibility(updated_user)


@router.delete("/{user_id}", status_code=status.HTTP_200_OK)
def delete_user(
    user_id: int = Path(..., ge=1, le=9223372036854775807),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
    admin_user: User = Depends(require_admin),
):
    result = UserService.delete_user_permanently(
        db=db,
        user_id=user_id,
        admin_user=admin_user,
        donor_db=donor_db,
        receiver_db=receiver_db,
    )
    AuditService.log_action(
        db=db,
        action="USER_PERMANENTLY_DELETED",
        target_type="user",
        target_id=user_id,
        details="Deleted user and related admin, donor, and receiver records",
        actor=admin_user,
    )
    return result
