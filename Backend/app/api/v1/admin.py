from datetime import date
import html
import logging
from typing import List, Literal, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Path, Query, status
from sqlalchemy.orm import Session

from app.api.v1.deps import normalize_blood_group_query, require_admin
from app.core.database import get_db
from app.core.donor_database import get_donor_db
from app.core.receiver_database import get_receiver_db
from app.core.time_utils import dhaka_today
from app.models.donor_profile import DonorApplication, DonorNotification, DonorProfile
from app.models.receiver_profile import ReceiverBloodRequest
from app.models.user import User
from app.schemas.admin import (
    AdminBloodRequestListResponse,
    AdminDonationRecordListResponse,
    AdminDonorListResponse,
    AdminRecordResponse,
    AdminUserDetailResponse,
    AdminUserListResponse,
    AuditLogListResponse,
    ExpireRequestsResponse,
    PromoteUserResponse,
)
from app.schemas.donation_record import DonationRecordResponse
from app.schemas.donor import DonorApplicationAdminResponse, DonorApplicationReview
from app.schemas.user import UserAdminUpdate, UserResponse
from app.services.admin_service import AdminService
from app.services.audit_service import AuditService
from app.services.blood_request_service import BloodRequestService
from app.services.donation_record_service import DonationRecordService
from app.services.donor_service import DonorService
from app.services.notification_service import NotificationService

router = APIRouter(prefix="/admin", tags=["Admin"])
logger = logging.getLogger(__name__)


@router.post(
    "/bootstrap/{user_id}",
    response_model=PromoteUserResponse,
    status_code=status.HTTP_200_OK,
)
def bootstrap_first_admin(
    user_id: int = Path(..., ge=1, le=9223372036854775807),
    x_bootstrap_secret: str = Header(..., alias="X-Bootstrap-Secret"),
    db: Session = Depends(get_db),
):
    return AdminService.bootstrap_first_admin(
        db=db,
        target_user_id=user_id,
        bootstrap_secret=x_bootstrap_secret,
    )


@router.post(
    "/promote/{user_id}",
    response_model=PromoteUserResponse,
    status_code=status.HTTP_200_OK,
)
def promote_user(
    user_id: int = Path(..., ge=1, le=9223372036854775807),
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    result = AdminService.promote_user_to_admin(
        db=db,
        target_user_id=user_id,
        current_admin=current_admin,
    )
    AuditService.log_action(
        db=db,
        action="USER_PROMOTED_TO_ADMIN",
        target_type="user",
        target_id=user_id,
        details=f"username={result['username']}",
        actor=current_admin,
    )
    return result


@router.get(
    "/admins", response_model=List[AdminRecordResponse], status_code=status.HTTP_200_OK
)
def get_all_admins(
    db: Session = Depends(get_db),
    _current_admin: User = Depends(require_admin),
):
    return AdminService.list_admins(db=db)


@router.get(
    "/users",
    response_model=AdminUserListResponse,
    status_code=status.HTTP_200_OK,
)
def list_all_users(
    search: Optional[str] = Query(
        None, description="Search by name, username, email, phone, blood group, or ID"
    ),
    role: Optional[str] = Query(None, description="user | admin"),
    is_active: Optional[bool] = Query(None),
    is_verified: Optional[bool] = Query(None),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0, le=1_000_000),
    db: Session = Depends(get_db),
    _current_admin: User = Depends(require_admin),
):
    return AdminService.list_users(
        db=db,
        search=search,
        role=role,
        is_active=is_active,
        is_verified=is_verified,
        limit=limit,
        offset=offset,
    )


@router.patch(
    "/users/{user_id}",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
)
def admin_update_user(
    payload: UserAdminUpdate,
    user_id: int = Path(..., ge=1, le=9223372036854775807),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
    current_admin: User = Depends(require_admin),
):
    updated_user = AdminService.update_user_by_admin(
        db=db,
        target_user_id=user_id,
        payload=payload,
        current_admin=current_admin,
        donor_db=donor_db,
        receiver_db=receiver_db,
    )
    AuditService.log_action(
        db=db,
        action="ADMIN_USER_UPDATED",
        target_type="user",
        target_id=user_id,
        details=f"updates={payload.model_dump(exclude_unset=True)}",
        actor=current_admin,
    )
    return updated_user


@router.get(
    "/users/{user_id}/details",
    response_model=AdminUserDetailResponse,
    status_code=status.HTTP_200_OK,
)
def get_admin_user_details(
    user_id: int = Path(..., ge=1, le=9223372036854775807),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
    _current_admin: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    donor_profile = (
        donor_db.query(DonorProfile)
        .filter(DonorProfile.user_id == user.id)
        .first()
    )
    latest_app = (
        donor_db.query(DonorApplication)
        .filter(DonorApplication.user_id == user.id)
        .order_by(DonorApplication.created_at.desc(), DonorApplication.id.desc())
        .first()
    )
    blood_requests_count = (
        receiver_db.query(ReceiverBloodRequest)
        .filter(ReceiverBloodRequest.requester_id == user.id)
        .count()
    )

    effective_last_donation = (
        donor_profile.last_donation_date
        if donor_profile and donor_profile.last_donation_date is not None
        else user.last_donation_date
    )
    cooldown = DonationRecordService.get_next_donation_info(effective_last_donation)

    nid_raw = (
        donor_profile.nid_number
        if donor_profile and donor_profile.nid_number
        else (latest_app.nid_number if latest_app else None)
    )
    if not nid_raw:
        nid_masked = None
    elif len(nid_raw) <= 4:
        nid_masked = "****"
    else:
        nid_masked = "*" * (len(nid_raw) - 4) + nid_raw[-4:]

    return AdminUserDetailResponse(
        id=user.id,
        username=user.username,
        email=user.email,
        first_name=user.first_name,
        last_name=user.last_name,
        full_name=f"{user.first_name} {user.last_name}".strip(),
        phone=user.phone,
        role=user.role,
        blood_group=donor_profile.blood_group if donor_profile else user.blood_group,
        is_verified=user.is_verified,
        is_active=user.is_active,
        is_available=donor_profile.is_available if donor_profile else user.is_available,
        present_address=user.present_address,
        permanent_address=user.permanent_address,
        created_at=user.created_at,
        updated_at=user.updated_at,
        has_donor_profile=donor_profile is not None,
        donor_profile_id=donor_profile.id if donor_profile else None,
        mobile_number=(
            donor_profile.mobile_number or donor_profile.phone_number
            if donor_profile
            else (
                latest_app.mobile_number or latest_app.phone_number
                if latest_app
                else None
            )
        ),
        education_institution=(
            donor_profile.education_institution
            if donor_profile
            else (latest_app.education_institution if latest_app else None)
        ),
        nid_masked=nid_masked,
        nid_number=nid_raw,
        date_of_birth=(
            donor_profile.date_of_birth
            if donor_profile
            else (latest_app.date_of_birth if latest_app else None)
        ),
        weight_kg=(
            donor_profile.weight_kg
            if donor_profile
            else (latest_app.weight_kg if latest_app else None)
        ),
        medical_notes=(
            donor_profile.medical_notes
            if donor_profile
            else (latest_app.medical_notes if latest_app else None)
        ),
        donor_present_address=donor_profile.present_address if donor_profile else None,
        donor_permanent_address=(
            donor_profile.permanent_address if donor_profile else None
        ),
        last_donation_date=effective_last_donation,
        next_eligible_date=cooldown["next_eligible_date"],
        can_donate_now=bool(cooldown["can_donate_now"]),
        days_remaining=int(cooldown["days_remaining"]),
        total_donations=donor_profile.total_donations if donor_profile else 0,
        blood_requests_count=blood_requests_count,
        latest_application_status=latest_app.status if latest_app else None,
    )


@router.get(
    "/donors",
    response_model=AdminDonorListResponse,
    status_code=status.HTTP_200_OK,
)
def list_verified_donors_for_admin(
    search: Optional[str] = Query(
        None,
        description="Search by name, username, phone, NID, institution, address, or ID",
    ),
    blood_group: Optional[str] = Query(None),
    is_available: Optional[bool] = Query(None),
    only_eligible_now: bool = Query(False),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0, le=1_000_000),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    _current_admin: User = Depends(require_admin),
):
    return AdminService.list_verified_donors(
        donor_db=donor_db,
        search=search,
        blood_group=normalize_blood_group_query(blood_group),
        is_available=is_available,
        only_eligible_now=only_eligible_now,
        limit=limit,
        offset=offset,
        db=db,
    )


@router.get(
    "/blood-requests",
    response_model=AdminBloodRequestListResponse,
    status_code=status.HTTP_200_OK,
)
def list_blood_requests_for_admin(
    search: Optional[str] = Query(None),
    blood_group: Optional[str] = Query(None),
    medical_condition: Optional[str] = Query(None),
    urgency: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(
        "all", description="all | open | fulfilled | cancelled | expired"
    ),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    sort_by: Literal[
        "created_at", "patient_name", "needed_date", "urgency", "units_needed"
    ] = Query("created_at"),
    sort_order: Literal["asc", "desc"] = Query("desc"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0, le=1_000_000),
    receiver_db: Session = Depends(get_receiver_db),
    _current_admin: User = Depends(require_admin),
):
    return BloodRequestService.list_requests_paginated(
        receiver_db=receiver_db,
        search=search,
        blood_group=normalize_blood_group_query(blood_group),
        medical_condition=medical_condition,
        urgency=urgency,
        status_filter=status_filter,
        date_from=date_from,
        date_to=date_to,
        sort_by=sort_by,
        sort_order=sort_order,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/maintenance/expire-requests",
    response_model=ExpireRequestsResponse,
    status_code=status.HTTP_200_OK,
)
def expire_outdated_blood_requests(
    db: Session = Depends(get_db),
    receiver_db: Session = Depends(get_receiver_db),
    current_admin: User = Depends(require_admin),
):
    expired_count = BloodRequestService.mark_expired_requests(receiver_db)
    AuditService.log_action(
        db=db,
        action="EXPIRE_OUTDATED_BLOOD_REQUESTS",
        target_type="blood_request",
        target_id=None,
        details=f"expired_count={expired_count}",
        actor=current_admin,
    )
    return {
        "expired_count": expired_count,
        "message": f"Marked {expired_count} past-due blood request(s) as expired.",
    }


@router.get("/donor-applications", response_model=List[DonorApplicationAdminResponse])
def list_donor_applications(
    status_filter: Optional[str] = Query(
        None, description="pending | approved | rejected"
    ),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
):
    query = donor_db.query(DonorApplication)
    if status_filter:
        query = query.filter(DonorApplication.status == status_filter.strip().lower())
    applications = query.order_by(DonorApplication.created_at.desc()).all()
    if not applications:
        return []

    user_ids = {app.user_id for app in applications}
    email_by_user_id = dict(
        db.query(User.id, User.email).filter(User.id.in_(user_ids)).all()
    )
    results: List[DonorApplicationAdminResponse] = []
    for app in applications:
        item = DonorApplicationAdminResponse.model_validate(app)
        item.email = email_by_user_id.get(app.user_id)
        results.append(item)
    return results


@router.patch(
    "/donor-applications/{application_id}/review",
    response_model=DonorApplicationAdminResponse,
)
def review_donor_application(
    payload: DonorApplicationReview,
    background_tasks: BackgroundTasks,
    application_id: int = Path(..., ge=1, le=9223372036854775807),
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
        details=f"user_id={updated_app.user_id}, note={updated_app.admin_note}",
        actor=admin_user,
    )

    applicant = db.query(User).filter(User.id == updated_app.user_id).first()

    donor_profile = (
        donor_db.query(DonorProfile)
        .filter(DonorProfile.user_id == updated_app.user_id)
        .first()
        if updated_app.status == "approved"
        else None
    )
    if updated_app.status == "approved":
        notif_title = "Donor Application Approved"
        notif_message = (
            "Congratulations! Your donor verification application has been approved. "
            "You are now listed as a verified emergency donor."
            + (
                f"\n\nAdmin Note: {updated_app.admin_note}"
                if updated_app.admin_note
                else ""
            )
        )
    else:
        notif_title = "Donor Application Rejected"
        notif_message = (
            "Your donor verification application could not be approved at this time."
            + (
                f"\n\nReason: {updated_app.admin_note}"
                if updated_app.admin_note
                else ""
            )
            + "\n\nYou may update your details and submit a new application."
        )

    try:
        decision_notif = DonorNotification(
            donor_profile_id=donor_profile.id if donor_profile else 0,
            user_id=updated_app.user_id,
            blood_request_id=0,
            title=notif_title,
            blood_group=updated_app.blood_group,
            urgency="normal",
            patient_name=updated_app.full_name,
            patient_age=0,
            medical_condition=f"application_{updated_app.status}",
            hospital_name="LifeDrop Admin Review",
            hospital_address=updated_app.present_address,
            ward_or_cabin=updated_app.admin_note,
            units_needed=1,
            needed_date=dhaka_today(),
            contact_person="LifeDrop Administration",
            contact_phone=updated_app.mobile_number,
            message=notif_message,
            email_sent=False,
            is_read=False,
        )
        donor_db.add(decision_notif)
        donor_db.commit()
    except Exception:  # noqa BLE001
        donor_db.rollback()
        logger.exception(
            "Failed to create in-app decision notification for application_id=%s",
            updated_app.id,
        )

    if applicant and applicant.email:
        safe_name = html.escape(updated_app.full_name)
        safe_note = html.escape(updated_app.admin_note or "")
        if payload.decision == "approved":
            subject = "Donor Application Approved — LifeDrop Blood Donation"
            plain_body = (
                f"Hello {updated_app.full_name},\n\n"
                f"Congratulations! Your donor application ({updated_app.blood_group}) has been approved by an administrator.\n"
                f"You are now listed as a verified donor and can respond to urgent blood requests.\n"
                + (
                    f"\nAdmin Note: {updated_app.admin_note}\n"
                    if updated_app.admin_note
                    else ""
                )
            )
            html_body = (
                f"<p>Hello <strong>{safe_name}</strong>,</p>"
                f"<p>Congratulations! Your donor application (<strong>{html.escape(updated_app.blood_group)}</strong>) "
                f"has been <strong>approved</strong> by an administrator.</p>"
                f"<p>You are now listed as a verified donor and can respond to urgent blood requests.</p>"
                + (
                    f"<p><strong>Admin Note:</strong> {safe_note}</p>"
                    if safe_note
                    else ""
                )
            )
        else:
            subject = "Update on Your Donor Application — LifeDrop Blood Donation"
            plain_body = (
                f"Hello {updated_app.full_name},\n\n"
                f"Your donor application could not be approved at this time.\n"
                f"Reason: {updated_app.admin_note}\n\n"
                f"You may submit a new application after addressing the issue above."
            )
            html_body = (
                f"<p>Hello <strong>{safe_name}</strong>,</p>"
                f"<p>Your donor application could not be approved at this time.</p>"
                f"<p><strong>Reason:</strong> {safe_note}</p>"
                f"<p>You may submit a new application after addressing the issue above.</p>"
            )

        try:
            background_tasks.add_task(
                NotificationService.send_email,
                applicant.email,
                subject,
                plain_body,
                html_body,
            )
        except Exception:  # noqa BLE001
            logger.exception(
                "Failed to queue decision email for application_id=%s",
                updated_app.id,
            )

    result = DonorApplicationAdminResponse.model_validate(updated_app)
    result.email = applicant.email if applicant else None
    return result


@router.get("/dashboard/stats")
def get_admin_dashboard_stats(
    _admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
):
    return AdminService.get_dashboard_stats(db, donor_db, receiver_db)


@router.get(
    "/donation-records",
    response_model=AdminDonationRecordListResponse,
    status_code=status.HTTP_200_OK,
)
def list_donation_records_for_admin(
    verified: Optional[bool] = Query(
        None, description="Filter by verified_by_admin status (true/false)"
    ),
    search: Optional[str] = Query(
        None, description="Search by donor name, username, blood group, location, or ID"
    ),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0, le=1_000_000),
    db: Session = Depends(get_db),
    _admin_user: User = Depends(require_admin),
):
    return AdminService.list_donation_records(
        db=db,
        verified=verified,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.patch(
    "/donation-records/{record_id}/verify",
    response_model=DonationRecordResponse,
)
def verify_donation_record_by_admin(
    record_id: int = Path(..., ge=1, le=9223372036854775807),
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


@router.get(
    "/audit-logs",
    response_model=AuditLogListResponse,
    status_code=status.HTTP_200_OK,
)
def get_audit_logs(
    action: Optional[str] = Query(None),
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0, le=1_000_000),
    db: Session = Depends(get_db),
    _admin_user: User = Depends(require_admin),
):
    return AdminService.list_audit_logs(
        db=db,
        action=action,
        limit=limit,
        offset=offset,
    )
