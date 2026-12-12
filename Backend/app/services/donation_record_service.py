from datetime import date, timedelta
from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.time_utils import dhaka_today
from app.models.donation_record import DonationRecord
from app.models.donor_profile import DonorProfile
from app.models.receiver_profile import ReceiverBloodRequest
from app.models.user import User
from app.schemas.donation_record import DonationRecordCreate
from app.services.blood_compatibility import BloodCompatibilityService


class DonationRecordService:
    @staticmethod
    def get_effective_last_donation_date(
        *dates: Optional[date],
    ) -> Optional[date]:
        valid_dates = [d for d in dates if d is not None]
        return max(valid_dates) if valid_dates else None

    @staticmethod
    def get_next_donation_info(
        last_donation_date: Optional[date],
        cooldown_days: int = settings.DONATION_COOLDOWN_DAYS,
    ) -> dict:
        today = dhaka_today()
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

        verified_profile: Optional[DonorProfile] = None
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

        effective_last_date = DonationRecordService.get_effective_last_donation_date(
            current_user.last_donation_date,
            verified_profile.last_donation_date if verified_profile else None,
        )
        eligibility = DonationRecordService.get_next_donation_info(
            effective_last_date
        )
        if not eligibility["can_donate_now"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"You are still in the 90-day cooldown period. Eligible on {eligibility['next_eligible_date']}.",
            )

        if payload.request_id is not None:
            if receiver_db is not None:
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
                if blood_req.status != "open" or blood_req.needed_date < dhaka_today():
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Cannot log a donation for a blood request that is not open.",
                    )
                if blood_req.requester_id == current_user.id:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="You cannot log a donation for your own blood request.",
                    )
                compatible_groups = (
                    BloodCompatibilityService.get_compatible_donor_groups(
                        blood_req.blood_group
                    )
                )
                if current_user.blood_group not in compatible_groups:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=(
                            f"Your blood group ({current_user.blood_group}) is not "
                            f"compatible with {blood_req.blood_group}."
                        ),
                    )

            existing_req_record = (
                db.query(DonationRecord)
                .filter(
                    DonationRecord.donor_id == current_user.id,
                    DonationRecord.request_id == payload.request_id,
                )
                .first()
            )
            if existing_req_record:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="You have already logged a donation record for this blood request.",
                )

        clean_location = payload.location.strip()
        duplicate_pending = (
            db.query(DonationRecord)
            .filter(
                DonationRecord.donor_id == current_user.id,
                DonationRecord.donation_date == payload.donation_date,
                DonationRecord.location == clean_location,
                DonationRecord.verified_by_admin.is_(False),
            )
            .first()
        )
        if duplicate_pending:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A pending donation record for this date and location already exists.",
            )

        record = DonationRecord(
            donor_id=current_user.id,
            request_id=payload.request_id,
            donation_date=payload.donation_date,
            location=clean_location,
            units_donated=payload.units_donated,
            notes=payload.notes.strip() if payload.notes else None,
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
