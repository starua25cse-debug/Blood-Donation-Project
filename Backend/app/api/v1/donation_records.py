from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.database import get_db
from app.core.donor_database import get_donor_db
from app.core.receiver_database import get_receiver_db
from app.models.user import User
from app.schemas.donation_record import DonationRecordCreate, DonationRecordResponse
from app.services.donation_record_service import DonationRecordService

router = APIRouter(prefix="/donation-records", tags=["Donation Records"])


@router.post("/", response_model=DonationRecordResponse, status_code=201)
def create_donation_record(
    payload: DonationRecordCreate,
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
    current_user: User = Depends(get_current_user),
):
    return DonationRecordService.create_record(
        db, current_user, payload, donor_db=donor_db, receiver_db=receiver_db
    )


@router.get("/me", response_model=List[DonationRecordResponse])
def my_donation_records(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return DonationRecordService.list_my_records(db, current_user)


@router.get("/next-eligible-date")
def next_eligible_donation_date(current_user: User = Depends(get_current_user)):
    return DonationRecordService.get_next_donation_info(current_user.last_donation_date)
