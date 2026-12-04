from datetime import date
from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.admin_record import AdminRecord
from app.models.donor_profile import (
    DonorApplication,
    DonorDonationHistory,
    DonorNotification,
    DonorProfile,
)
from app.models.receiver_profile import BloodRequestPledge, ReceiverProfile
from app.models.user import User


class DatabaseSyncService:
    @staticmethod
    def sync_admin_record(
        db: Session,
        user: User,
        promoted_by_admin_id: Optional[int] = None,
    ) -> None:
        admin_record = (
            db.query(AdminRecord).filter(AdminRecord.user_id == user.id).first()
        )
        if user.role == "admin":
            if not admin_record:
                admin_record = AdminRecord(
                    user_id=user.id,
                    username=user.username,
                    email=user.email,
                    promoted_by_admin_id=promoted_by_admin_id,
                )
            else:
                admin_record.username = user.username
                admin_record.email = user.email
            db.add(admin_record)
        elif admin_record:
            db.delete(admin_record)

    @staticmethod
    def sync_user_profile(
        user: User,
        db: Optional[Session] = None,
        donor_db: Optional[Session] = None,
        receiver_db: Optional[Session] = None,
        promoted_by_admin_id: Optional[int] = None,
    ) -> None:
        full_name = f"{user.first_name} {user.last_name}".strip()

        if db is not None:
            DatabaseSyncService.sync_admin_record(
                db=db,
                user=user,
                promoted_by_admin_id=promoted_by_admin_id,
            )
            db.commit()

        if donor_db is not None:
            donor_profile = (
                donor_db.query(DonorProfile)
                .filter(DonorProfile.user_id == user.id)
                .first()
            )
            if donor_profile:
                donor_profile.full_name = full_name
                donor_profile.username = user.username
                donor_profile.blood_group = user.blood_group
                donor_profile.mobile_number = user.phone
                donor_profile.present_address = user.present_address
                donor_profile.permanent_address = user.permanent_address
                donor_profile.is_verified = bool(user.is_verified)
                donor_profile.is_available = (
                    False if not user.is_active else bool(user.is_available)
                )
                if user.last_donation_date is not None:
                    donor_profile.last_donation_date = user.last_donation_date
                donor_db.add(donor_profile)
                try:
                    donor_db.commit()
                except IntegrityError:
                    donor_db.rollback()
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Donor profile conflicts with an existing username.",
                    )
                donor_db.refresh(donor_profile)

        if receiver_db is not None:
            receiver_profile = (
                receiver_db.query(ReceiverProfile)
                .filter(ReceiverProfile.user_id == user.id)
                .first()
            )
            if receiver_profile:
                receiver_profile.full_name = full_name
                receiver_profile.username = user.username
                receiver_profile.phone = user.phone
                receiver_profile.blood_group = user.blood_group
                receiver_profile.present_address = user.present_address
                receiver_profile.permanent_address = user.permanent_address
                receiver_db.add(receiver_profile)
                try:
                    receiver_db.commit()
                except IntegrityError:
                    receiver_db.rollback()
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Receiver profile conflicts with an existing username.",
                    )
                receiver_db.refresh(receiver_profile)

    @staticmethod
    def sync_donation_update(
        donor_db: Session,
        user: User,
        donation_date: date,
        increment_total: bool = True,
        commit: bool = True,
    ) -> None:
        donor_profile = (
            donor_db.query(DonorProfile).filter(DonorProfile.user_id == user.id).first()
        )
        if not donor_profile:
            return

        if (
            donor_profile.last_donation_date is None
            or donation_date >= donor_profile.last_donation_date
        ):
            donor_profile.last_donation_date = donation_date
            donor_profile.is_available = False
        if increment_total:
            donor_profile.total_donations = (donor_profile.total_donations or 0) + 1

        donor_db.add(donor_profile)
        if commit:
            donor_db.commit()
            donor_db.refresh(donor_profile)
        else:
            donor_db.flush()

    @staticmethod
    def cleanup_deleted_user(
        user_id: int,
        db: Optional[Session] = None,
        donor_db: Optional[Session] = None,
        receiver_db: Optional[Session] = None,
    ) -> None:
        if db is not None:
            admin_record = (
                db.query(AdminRecord).filter(AdminRecord.user_id == user_id).first()
            )
            if admin_record:
                db.delete(admin_record)
                db.commit()

        if donor_db is not None:
            donor_db.query(DonorNotification).filter(
                DonorNotification.user_id == user_id
            ).delete(synchronize_session=False)
            donor_db.query(DonorDonationHistory).filter(
                DonorDonationHistory.user_id == user_id
            ).delete(synchronize_session=False)
            donor_db.query(DonorApplication).filter(
                DonorApplication.user_id == user_id
            ).delete(synchronize_session=False)
            donor_db.query(DonorProfile).filter(DonorProfile.user_id == user_id).delete(
                synchronize_session=False
            )
            donor_db.commit()

        if receiver_db is not None:
            receiver_db.query(BloodRequestPledge).filter(
                BloodRequestPledge.donor_user_id == user_id
            ).delete(synchronize_session=False)

            receiver_profile = (
                receiver_db.query(ReceiverProfile)
                .filter(ReceiverProfile.user_id == user_id)
                .first()
            )
            if receiver_profile:
                receiver_db.delete(receiver_profile)
            receiver_db.commit()
