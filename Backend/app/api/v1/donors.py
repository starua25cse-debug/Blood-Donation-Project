from datetime import UTC, datetime
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.v1.deps import (
    get_current_user,
    normalize_blood_group_query,
    require_verified_donor,
)
from app.core.database import get_db
from app.core.donor_database import get_donor_db
from app.core.receiver_database import get_receiver_db
from app.core.time_utils import dhaka_today
from app.models.donor_profile import DonorApplication, DonorNotification, DonorProfile
from app.models.receiver_profile import ReceiverBloodRequest
from app.models.user import User
from app.schemas.donor import (
    DonorApplicationCreate,
    DonorApplicationResponse,
    DonorNotificationResponse,
    DonorSelfUpdate,
    EmergencyDonorListResponse,
)
from app.services.blood_compatibility import (
    COMPATIBLE_DONORS_FOR_RECEIVER,
    BloodCompatibilityService,
)
from app.services.donation_record_service import DonationRecordService
from app.services.donor_service import DonorService

router = APIRouter(prefix="/donors", tags=["Donors"])


def _mask_nid(nid: str | None) -> str | None:
    if not nid:
        return None
    if len(nid) <= 4:
        return "****"
    return "*" * (len(nid) - 4) + nid[-4:]


@router.get("/emergency", response_model=EmergencyDonorListResponse)
def get_emergency_donors(
    search: str | None = Query(
        None, description="Search by donor name, username, institution, or ID"
    ),
    blood_group: str | None = Query(
        None, description="Exact blood group filter, e.g. O+, A-, B+"
    ),
    compatible_with: str | None = Query(
        None, description="Patient blood group to find compatible donors, e.g. O+"
    ),
    area: str | None = Query(None, description="Filter by area/address/institution"),
    only_eligible_now: bool = Query(
        False, description="If True, show only donors past the 90-day cooldown"
    ),
    sort_by: Literal["eligibility", "full_name", "total_donations", "newest"] = Query(
        "eligibility"
    ),
    sort_order: Literal["asc", "desc"] = Query("asc"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0, le=1_000_000),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
):
    return DonorService.get_emergency_donors(
        donor_db=donor_db,
        search=search,
        blood_group=normalize_blood_group_query(blood_group),
        compatible_with=normalize_blood_group_query(compatible_with),
        area=area,
        only_eligible_now=only_eligible_now,
        sort_by=sort_by,
        sort_order=sort_order,
        limit=limit,
        offset=offset,
        db=db,
    )


@router.post(
    "/apply",
    response_model=DonorApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
def apply_to_be_donor(
    payload: DonorApplicationCreate,
    current_user: User = Depends(get_current_user),
    donor_db: Session = Depends(get_donor_db),
):
    return DonorService.submit_application(donor_db, current_user, payload)


@router.get("/my-application", response_model=DonorApplicationResponse)
def get_my_donor_application(
    current_user: User = Depends(get_current_user),
    donor_db: Session = Depends(get_donor_db),
):
    app_record = (
        donor_db.query(DonorApplication)
        .filter(DonorApplication.user_id == current_user.id)
        .order_by(DonorApplication.created_at.desc(), DonorApplication.id.desc())
        .first()
    )
    if not app_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No donor application found for your account.",
        )
    return app_record


@router.get("/me")
def get_my_donor_profile(
    profile: DonorProfile = Depends(require_verified_donor),
):
    info = DonationRecordService.get_next_donation_info(profile.last_donation_date)
    return {
        "user_id": profile.user_id,
        "full_name": profile.full_name,
        "username": profile.username,
        "blood_group": profile.blood_group,
        "mobile_number": profile.mobile_number,
        "phone_number": profile.phone_number,
        "nid_number": _mask_nid(profile.nid_number),
        "education_institution": profile.education_institution,
        "present_address": profile.present_address,
        "permanent_address": profile.permanent_address,
        "date_of_birth": profile.date_of_birth,
        "weight_kg": profile.weight_kg,
        "medical_notes": profile.medical_notes,
        "is_available": profile.is_available,
        "is_verified": profile.is_verified,
        "last_donation_date": profile.last_donation_date,
        "total_donations": profile.total_donations,
        "next_eligible_date": info["next_eligible_date"],
        "can_donate_now": info["can_donate_now"],
        "days_remaining": info["days_remaining"],
    }


@router.patch("/me")
def update_my_donor_profile(
    payload: DonorSelfUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
):
    result = DonorService.update_own_donor_profile(
        donor_db, current_user, payload, db=db
    )
    result["nid_number"] = _mask_nid(result.get("nid_number"))
    return result


@router.get("/urgent-requests")
def get_urgent_requests_for_verified_donor(
    area: str | None = Query(None),
    verified_profile: DonorProfile = Depends(require_verified_donor),
    receiver_db: Session = Depends(get_receiver_db),
):
    all_groups = list(COMPATIBLE_DONORS_FOR_RECEIVER.keys())
    compatible_receiver_groups = [
        rg
        for rg in all_groups
        if verified_profile.blood_group
        in BloodCompatibilityService.get_compatible_donor_groups(rg)
    ]

    query = receiver_db.query(ReceiverBloodRequest).filter(
        ReceiverBloodRequest.status == "open",
        ReceiverBloodRequest.needed_date >= dhaka_today(),
        ReceiverBloodRequest.requester_id != verified_profile.user_id,
        ReceiverBloodRequest.blood_group.in_(compatible_receiver_groups),
    )

    target_area = area or verified_profile.present_address
    if target_area:
        parts = [p.strip() for p in target_area.split(",") if len(p.strip()) >= 3]
        tokens = parts[-2:] if len(parts) >= 2 else parts
        if tokens:
            area_filters = []
            for tok in tokens:
                pattern = f"%{tok}%"
                area_filters.append(ReceiverBloodRequest.present_address.ilike(pattern))
                area_filters.append(ReceiverBloodRequest.hospital_name.ilike(pattern))
                area_filters.append(
                    ReceiverBloodRequest.hospital_address.ilike(pattern)
                )
            query = query.filter(or_(*area_filters))

    requests_list = query.order_by(ReceiverBloodRequest.needed_date.asc()).all()
    return {
        "donor_blood_group": verified_profile.blood_group,
        "compatible_receiver_groups": compatible_receiver_groups,
        "count": len(requests_list),
        "requests": requests_list,
    }


@router.get("/notifications", response_model=list[DonorNotificationResponse])
def get_my_donor_notifications(
    response: Response,
    unread_only: bool = Query(False),
    limit: int = Query(30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    donor_db: Session = Depends(get_donor_db),
):
    unread_count = (
        donor_db.query(DonorNotification)
        .filter(
            DonorNotification.user_id == current_user.id,
            DonorNotification.is_read.is_(False),
        )
        .count()
    )
    response.headers["X-Unread-Count"] = str(unread_count)

    query = donor_db.query(DonorNotification).filter(
        DonorNotification.user_id == current_user.id
    )
    if unread_only:
        query = query.filter(DonorNotification.is_read.is_(False))
    return query.order_by(DonorNotification.created_at.desc()).limit(limit).all()


@router.get("/notifications/unread-count")
def get_my_unread_notification_count(
    current_user: User = Depends(get_current_user),
    donor_db: Session = Depends(get_donor_db),
):
    unread_count = (
        donor_db.query(DonorNotification)
        .filter(
            DonorNotification.user_id == current_user.id,
            DonorNotification.is_read.is_(False),
        )
        .count()
    )
    return {"unread_count": unread_count}


@router.patch("/notifications/read-all")
def mark_all_notifications_as_read(
    current_user: User = Depends(get_current_user),
    donor_db: Session = Depends(get_donor_db),
):
    now = datetime.now(UTC)
    updated_count = (
        donor_db.query(DonorNotification)
        .filter(
            DonorNotification.user_id == current_user.id,
            DonorNotification.is_read.is_(False),
        )
        .update(
            {DonorNotification.is_read: True, DonorNotification.read_at: now},
            synchronize_session=False,
        )
    )
    donor_db.commit()
    return {"marked_read": updated_count}


@router.patch(
    "/notifications/{notification_id}/read",
    response_model=DonorNotificationResponse,
)
def mark_notification_as_read(
    notification_id: int = Path(..., ge=1, le=9223372036854775807),
    current_user: User = Depends(get_current_user),
    donor_db: Session = Depends(get_donor_db),
):
    notif = (
        donor_db.query(DonorNotification)
        .filter(
            DonorNotification.id == notification_id,
            DonorNotification.user_id == current_user.id,
        )
        .first()
    )
    if not notif:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )
    if not notif.is_read:
        notif.is_read = True
        notif.read_at = datetime.now(UTC)
        donor_db.add(notif)
        donor_db.commit()
        donor_db.refresh(notif)
    return notif
