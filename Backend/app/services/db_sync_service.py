from datetime import date
from typing import Optional
from sqlalchemy.orm import Session

from app.models.admin_record import AdminRecord
from app.models.donor_profile import (
    DonorApplication,
    DonorDonationHistory,
    DonorNotification,
    DonorProfile,
)
from app.models.receiver_profile import ReceiverProfile
from app.models.user import User


class DatabaseSyncService:
    @staticmethod
    def sync_user_profile(
        user: User,
        admin_db: Optional[Session] = None,
        donor_db: Optional[Session] = None,
        receiver_db: Optional[Session] = None,
    ) -> None:
        full_name = f"{user.first_name} {user.last_name}".strip()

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
                if not donor_profile.mobile_number:
                    donor_profile.mobile_number = user.phone
                if not donor_profile.present_address:
                    donor_profile.present_address = user.present_address
                if not donor_profile.permanent_address:
                    donor_profile.permanent_address = user.permanent_address
                if user.is_verified:
                    donor_profile.is_verified = True
                if user.last_donation_date is not None:
                    donor_profile.last_donation_date = user.last_donation_date
                donor_db.add(donor_profile)
                donor_db.commit()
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
                receiver_db.commit()
                receiver_db.refresh(receiver_profile)

        if admin_db is not None:
            admin_record = (
                admin_db.query(AdminRecord)
                .filter(AdminRecord.user_id == user.id)
                .first()
            )
            if user.role == "admin":
                if not admin_record:
                    admin_record = AdminRecord(
                        user_id=user.id,
                        username=user.username,
                        email=user.email,
                        promoted_by_admin_id=None,
                    )
                else:
                    admin_record.username = user.username
                    admin_record.email = user.email
                admin_db.add(admin_record)
                admin_db.commit()
                admin_db.refresh(admin_record)
            elif admin_record:
                admin_db.delete(admin_record)
                admin_db.commit()

    @staticmethod
    def sync_donation_update(
        donor_db: Session,
        user: User,
        donation_date: date,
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
        donor_profile.total_donations = (donor_profile.total_donations or 0) + 1

        donor_db.add(donor_profile)
        donor_db.commit()
        donor_db.refresh(donor_profile)

    @staticmethod
    def cleanup_deleted_user(
        user_id: int,
        admin_db: Optional[Session] = None,
        donor_db: Optional[Session] = None,
        receiver_db: Optional[Session] = None,
    ) -> None:
        if admin_db is not None:
            admin_record = (
                admin_db.query(AdminRecord)
                .filter(AdminRecord.user_id == user_id)
                .first()
            )
            if admin_record:
                admin_db.delete(admin_record)
                admin_db.commit()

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
            receiver_profile = (
                receiver_db.query(ReceiverProfile)
                .filter(ReceiverProfile.user_id == user_id)
                .first()
            )
            if receiver_profile:
                receiver_db.delete(receiver_profile)
                receiver_db.commit()
