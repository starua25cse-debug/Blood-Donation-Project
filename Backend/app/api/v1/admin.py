from typing import List, Optional
from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy.orm import Session

from app.api.v1.deps import require_admin
from app.core.admin_database import get_admin_db
from app.core.database import get_db
from app.core.donor_database import get_donor_db
from app.core.receiver_database import get_receiver_db
from app.models.donor_profile import DonorApplication
from app.models.user import User
from app.schemas.admin import AdminRecordResponse, PromoteUserResponse
from app.schemas.donation_record import DonationRecordResponse
from app.schemas.donor import DonorApplicationAdminResponse, DonorApplicationReview
from app.services.admin_service import AdminService
from app.services.audit_service import AuditService
from app.services.donor_service import DonorService

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.post(
    "/bootstrap/{user_id}",
    response_model=PromoteUserResponse,
    status_code=status.HTTP_200_OK,
)
def bootstrap_first_admin(
    user_id: int,
    x_bootstrap_secret: str = Header(..., alias="X-Bootstrap-Secret"),
    db: Session = Depends(get_db),
    admin_db: Session = Depends(get_admin_db),
):
    return AdminService.bootstrap_first_admin(
        db=db,
        admin_db=admin_db,
        target_user_id=user_id,
        bootstrap_secret=x_bootstrap_secret,
    )


@router.post(
    "/promote/{user_id}",
    response_model=PromoteUserResponse,
    status_code=status.HTTP_200_OK,
)
def promote_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin_db: Session = Depends(get_admin_db),
    current_admin: User = Depends(require_admin),
):
    return AdminService.promote_user_to_admin(
        db=db,
        admin_db=admin_db,
        target_user_id=user_id,
        current_admin=current_admin,
    )


@router.get(
    "/admins", response_model=List[AdminRecordResponse], status_code=status.HTTP_200_OK
)
def get_all_admins(
    admin_db: Session = Depends(get_admin_db),
    current_admin: User = Depends(require_admin),
):
    return AdminService.list_admins(admin_db=admin_db)


@router.get("/donor-applications", response_model=List[DonorApplicationAdminResponse])
def list_donor_applications(
    status_filter: Optional[str] = Query(
        None, description="pending | approved | rejected"
    ),
    _admin: User = Depends(require_admin),
    donor_db: Session = Depends(get_donor_db),
):
    query = donor_db.query(DonorApplication)
    if status_filter:
        query = query.filter(DonorApplication.status == status_filter.strip().lower())
    return query.order_by(DonorApplication.created_at.desc()).all()


@router.patch(
    "/donor-applications/{application_id}/review",
    response_model=DonorApplicationAdminResponse,
)
def review_donor_application(
    application_id: int,
    payload: DonorApplicationReview,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
):
    updated_app = DonorService.review_application(
        donor_db, application_id, admin_user, payload, db=db
    )
    AuditService.log_action(
        db=db,
        action=f"DONOR_APPLICATION_{payload.decision.upper()}",
        target_type="donor_application",
        target_id=updated_app.id,
        details=f"user_id={updated_app.user_id}, note={payload.admin_note}",
        actor=admin_user,
    )
    return updated_app


@router.get("/dashboard/stats")
def get_admin_dashboard_stats(
    _admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
):
    return AdminService.get_dashboard_stats(db, donor_db, receiver_db)


@router.patch(
    "/donation-records/{record_id}/verify",
    response_model=DonationRecordResponse,
)
def verify_donation_record_by_admin(
    record_id: int,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
):
    record = AdminService.verify_donation_record(db, record_id, donor_db=donor_db)
    AuditService.log_action(
        db=db,
        action="DONATION_RECORD_VERIFIED",
        target_type="donation_record",
        target_id=record.id,
        details=f"donor_id={record.donor_id}, units={record.units_donated}",
        actor=admin_user,
    )
    return record
