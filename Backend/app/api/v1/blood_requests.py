from datetime import date
import html
from typing import Literal
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Path,
    Query,
    status,
)
from sqlalchemy.orm import Session

from app.api.v1.deps import (
    get_current_user,
    get_optional_current_user,
    normalize_blood_group_query,
)
from app.core.database import get_db
from app.core.donor_database import get_donor_db
from app.core.receiver_database import get_receiver_db
from app.models.receiver_profile import ReceiverBloodRequest
from app.models.user import User
from app.schemas.blood_request import (
    BloodRequestCreate,
    BloodRequestPledgeCreate,
    BloodRequestPledgeResponse,
    BloodRequestPledgeStatusUpdate,
    BloodRequestResponse,
    BloodRequestUpdate,
)
from app.services.blood_request_service import BloodRequestService
from app.services.notification_service import NotificationService

router = APIRouter(prefix="/blood-requests", tags=["Blood Requests"])


def _serialize_blood_request(
    req_obj: ReceiverBloodRequest, is_authenticated: bool
) -> BloodRequestResponse:
    item = BloodRequestResponse.model_validate(req_obj)
    if not is_authenticated:
        return item.model_copy(
            update={
                "contact_phone": None,
                "ward_or_cabin": None,
                "permanent_address": None,
            }
        )
    return item


@router.post(
    "/", response_model=BloodRequestResponse, status_code=status.HTTP_201_CREATED
)
def create_blood_request(
    payload: BloodRequestCreate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    receiver_db: Session = Depends(get_receiver_db),
):
    new_req = BloodRequestService.create_request(receiver_db, current_user, payload)
    background_tasks.add_task(
        NotificationService.notify_matching_donors_for_request, new_req.id
    )
    return new_req


@router.get("/", response_model=list[BloodRequestResponse])
def list_blood_requests(
    search: str | None = Query(
        None,
        description="Search by patient name, hospital name, contact person, or request ID",
    ),
    blood_group: str | None = Query(None),
    medical_condition: str | None = Query(None),
    urgency: str | None = Query(None),
    status_filter: str | None = Query(
        "open", description="open | fulfilled | cancelled | expired | all"
    ),
    date_from: date | None = Query(
        None, description="Filter needed_date >= YYYY-MM-DD"
    ),
    date_to: date | None = Query(None, description="Filter needed_date <= YYYY-MM-DD"),
    sort_by: Literal[
        "created_at", "patient_name", "needed_date", "urgency", "units_needed"
    ] = Query("created_at"),
    sort_order: Literal["asc", "desc"] = Query("desc"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0, le=1_000_000),
    current_user: User | None = Depends(get_optional_current_user),
    receiver_db: Session = Depends(get_receiver_db),
):
    items = BloodRequestService.list_requests(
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
    is_authenticated = current_user is not None
    return [_serialize_blood_request(item, is_authenticated) for item in items]


@router.get("/{request_id}", response_model=BloodRequestResponse)
def get_blood_request(
    request_id: int = Path(..., ge=1, le=9223372036854775807),
    current_user: User | None = Depends(get_optional_current_user),
    receiver_db: Session = Depends(get_receiver_db),
):
    req_obj = (
        receiver_db.query(ReceiverBloodRequest)
        .filter(ReceiverBloodRequest.id == request_id)
        .first()
    )
    if not req_obj:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Blood request not found.",
        )
    return _serialize_blood_request(req_obj, current_user is not None)


@router.patch("/{request_id}", response_model=BloodRequestResponse)
def update_blood_request(
    payload: BloodRequestUpdate,
    request_id: int = Path(..., ge=1, le=9223372036854775807),
    current_user: User = Depends(get_current_user),
    receiver_db: Session = Depends(get_receiver_db),
):
    return BloodRequestService.update_request(
        receiver_db=receiver_db,
        request_id=request_id,
        current_user=current_user,
        payload=payload,
    )


@router.delete("/{request_id}")
def delete_blood_request(
    request_id: int = Path(..., ge=1, le=9223372036854775807),
    current_user: User = Depends(get_current_user),
    receiver_db: Session = Depends(get_receiver_db),
):
    return BloodRequestService.delete_request(
        receiver_db=receiver_db,
        request_id=request_id,
        current_user=current_user,
    )


@router.post(
    "/{request_id}/pledge",
    response_model=BloodRequestPledgeResponse,
    status_code=status.HTTP_201_CREATED,
)
def pledge_to_blood_request(
    payload: BloodRequestPledgeCreate,
    background_tasks: BackgroundTasks,
    request_id: int = Path(..., ge=1, le=9223372036854775807),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
):
    pledge, req_obj = BloodRequestService.pledge_to_request(
        receiver_db, donor_db, request_id, current_user, payload
    )
    requester = db.query(User).filter(User.id == req_obj.requester_id).first()
    if requester and requester.email:
        subject = f"Donor Matched for {req_obj.patient_name} ({req_obj.blood_group})"
        plain_body = (
            f"Good news! Verified donor {pledge.donor_name} ({pledge.donor_blood_group}) "
            f"has pledged {pledge.units_pledged} unit(s) for {req_obj.patient_name} "
            f"at {req_obj.hospital_name}.\n"
            f"Donor Contact: {pledge.donor_phone}\n"
            f"Message: {pledge.message or 'N/A'}"
        )
        safe_html_body = (
            f"<p>Good news! Verified donor <strong>{html.escape(pledge.donor_name)}</strong> "
            f"({html.escape(pledge.donor_blood_group)}) has pledged "
            f"<strong>{pledge.units_pledged}</strong> unit(s) for "
            f"<strong>{html.escape(req_obj.patient_name)}</strong> at "
            f"{html.escape(req_obj.hospital_name)}.</p>"
            f"<p><strong>Donor Contact:</strong> {html.escape(pledge.donor_phone)}<br>"
            f"<strong>Message:</strong> {html.escape(pledge.message or 'N/A')}</p>"
        )
        background_tasks.add_task(
            NotificationService.send_email,
            requester.email,
            subject,
            plain_body,
            safe_html_body,
        )
    return pledge


@router.get(
    "/{request_id}/pledges",
    response_model=list[BloodRequestPledgeResponse],
)
def get_request_pledges(
    request_id: int = Path(..., ge=1, le=9223372036854775807),
    current_user: User = Depends(get_current_user),
    receiver_db: Session = Depends(get_receiver_db),
):
    return BloodRequestService.list_pledges_for_request(
        receiver_db, request_id, current_user
    )


@router.patch(
    "/pledges/{pledge_id}",
    response_model=BloodRequestPledgeResponse,
)
def update_blood_request_pledge(
    payload: BloodRequestPledgeStatusUpdate,
    pledge_id: int = Path(..., ge=1, le=9223372036854775807),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
):
    return BloodRequestService.update_pledge_status(
        receiver_db,
        pledge_id,
        payload.status,
        current_user,
        db=db,
        donor_db=donor_db,
    )
