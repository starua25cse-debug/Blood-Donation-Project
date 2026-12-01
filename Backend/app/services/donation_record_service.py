from datetime import date, timedelta
from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.donation_record import DonationRecord
from app.models.donor_profile import DonorProfile
from app.models.receiver_profile import ReceiverBloodRequest
from app.models.user import User
from app.schemas.donation_record import DonationRecordCreate


class DonationRecordService:
    @staticmethod
    def get_next_donation_info(
        last_donation_date: Optional[date],
        cooldown_days: int = settings.DONATION_COOLDOWN_DAYS,
    ) -> dict:
        today = date.today()
        if not last_donation_date:
            return {
                "last_donation_date": None,
                "next_eligible_date": today,
                "can_donate_now": True,
                "days_remaining": 0,
            }

        next_date = last_donation_date + timedelta(days=cooldown_days)
        remaining = max((next_date - today).days, 0)
        return {
            "last_donation_date": last_donation_date,
            "next_eligible_date": next_date,
            "can_donate_now": today >= next_date,
            "days_remaining": remaining,
        }

    @staticmethod
    def attach_donation_eligibility(user: User) -> User:
        info = DonationRecordService.get_next_donation_info(user.last_donation_date)
        setattr(user, "next_eligible_date", info["next_eligible_date"])
        setattr(user, "can_donate_now", info["can_donate_now"])
        setattr(user, "days_remaining", info["days_remaining"])
        return user

    @staticmethod
    def create_record(
        db: Session,
        current_user: User,
        payload: DonationRecordCreate,
        donor_db: Optional[Session] = None,
        receiver_db: Optional[Session] = None,
    ) -> DonationRecord:
        if not current_user.is_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only verified donors can submit donation records.",
            )

        if donor_db is not None:
            verified_profile = (
                donor_db.query(DonorProfile)
                .filter(
                    DonorProfile.user_id == current_user.id,
                    DonorProfile.is_verified.is_(True),
                )
                .first()
            )
            if not verified_profile:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Verified donor profile not found.",
                )

        eligibility = DonationRecordService.get_next_donation_info(
            current_user.last_donation_date
        )
        if not eligibility["can_donate_now"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"You are still in the 90-day cooldown period. Eligible on {eligibility['next_eligible_date']}.",
            )

        if payload.request_id is not None and receiver_db is not None:
            blood_req = (
                receiver_db.query(ReceiverBloodRequest)
                .filter(ReceiverBloodRequest.id == payload.request_id)
                .first()
            )
            if not blood_req:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Referenced blood request not found.",
                )

        record = DonationRecord(
            donor_id=current_user.id,
            request_id=payload.request_id,
            donation_date=payload.donation_date,
            location=payload.location.strip(),
            units_donated=payload.units_donated,
            notes=payload.notes,
            verified_by_admin=False,
        )

        db.add(record)
        db.commit()
        db.refresh(record)
        return record

    @staticmethod
    def list_my_records(db: Session, current_user: User) -> List[DonationRecord]:
        return (
            db.query(DonationRecord)
            .filter(DonationRecord.donor_id == current_user.id)
            .order_by(DonationRecord.donation_date.desc())
            .all()
        )
