from datetime import date
import secrets
from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.admin_record import AdminRecord
from app.models.donation_record import DonationRecord
from app.models.donor_profile import DonorApplication, DonorProfile
from app.models.receiver_profile import ReceiverBloodRequest
from app.models.user import User
from app.services.db_sync_service import DatabaseSyncService
from app.services.donation_record_service import DonationRecordService


class AdminService:
    @staticmethod
    def bootstrap_first_admin(
        db: Session,
        admin_db: Session,
        target_user_id: int,
        bootstrap_secret: str,
    ) -> dict:
        if not settings.ADMIN_BOOTSTRAP_SECRET:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Admin bootstrap is disabled on this server.",
            )
        if not secrets.compare_digest(
            bootstrap_secret, settings.ADMIN_BOOTSTRAP_SECRET
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid bootstrap secret.",
            )

        existing_admin_count = (
            db.query(func.count(User.id)).filter(User.role == "admin").scalar() or 0
        )
        if existing_admin_count > 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="An admin already exists. Use an existing admin account to promote users.",
            )

        user = db.query(User).filter(User.id == target_user_id).first()
        if not user or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Active target user not found.",
            )

        user.role = "admin"
        db.add(user)

        admin_entry = AdminRecord(
            user_id=user.id,
            username=user.username,
            email=user.email,
            promoted_by_admin_id=None,
        )
        admin_db.add(admin_entry)
        db.commit()
        admin_db.commit()
        db.refresh(user)
        admin_db.refresh(admin_entry)

        return {
            "message": "Initial admin created successfully",
            "user_id": user.id,
            "username": user.username,
            "role": user.role,
            "admin_record": admin_entry,
        }

    @staticmethod
    def promote_user_to_admin(
        db: Session,
        admin_db: Session,
        target_user_id: int,
        current_admin: User,
    ) -> dict:
        user = db.query(User).filter(User.id == target_user_id).first()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Target user not found",
            )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Inactive user cannot be promoted to admin",
            )

        user.role = "admin"
        db.add(user)

        admin_entry = (
            admin_db.query(AdminRecord).filter(AdminRecord.user_id == user.id).first()
        )
        if not admin_entry:
            admin_entry = AdminRecord(
                user_id=user.id,
                username=user.username,
                email=user.email,
                promoted_by_admin_id=current_admin.id,
            )
            admin_db.add(admin_entry)

        db.commit()
        admin_db.commit()
        db.refresh(user)
        admin_db.refresh(admin_entry)

        return {
            "message": "User promoted to admin successfully",
            "user_id": user.id,
            "username": user.username,
            "role": user.role,
            "admin_record": admin_entry,
        }

    @staticmethod
    def list_admins(admin_db: Session) -> List[AdminRecord]:
        return admin_db.query(AdminRecord).order_by(AdminRecord.id.asc()).all()

    @staticmethod
    def get_dashboard_stats(
        db: Session,
        donor_db: Session,
        receiver_db: Session,
    ) -> dict:
        today = date.today()

        total_users = db.query(func.count(User.id)).scalar() or 0
        active_users = (
            db.query(func.count(User.id)).filter(User.is_active.is_(True)).scalar() or 0
        )
        verified_users = (
            db.query(func.count(User.id)).filter(User.is_verified.is_(True)).scalar()
            or 0
        )
        total_admins = (
            db.query(func.count(User.id)).filter(User.role == "admin").scalar() or 0
        )

        total_verified_donors = (
            donor_db.query(func.count(DonorProfile.id))
            .filter(DonorProfile.is_verified.is_(True))
            .scalar()
            or 0
        )
        available_donors_count = (
            donor_db.query(func.count(DonorProfile.id))
            .filter(
                DonorProfile.is_verified.is_(True),
                DonorProfile.is_available.is_(True),
            )
            .scalar()
            or 0
        )

        available_donors = (
            donor_db.query(DonorProfile.last_donation_date)
            .filter(
                DonorProfile.is_verified.is_(True),
                DonorProfile.is_available.is_(True),
            )
            .all()
        )
        eligible_now_count = sum(
            1
            for (last_date,) in available_donors
            if DonationRecordService.get_next_donation_info(last_date)["can_donate_now"]
        )

        grouped_rows = (
            donor_db.query(DonorProfile.blood_group, func.count(DonorProfile.id))
            .filter(DonorProfile.is_verified.is_(True))
            .group_by(DonorProfile.blood_group)
            .all()
        )
        donors_by_blood_group = {(bg or "UNKNOWN"): count for bg, count in grouped_rows}

        pending_applications = (
            donor_db.query(func.count(DonorApplication.id))
            .filter(DonorApplication.status == "pending")
            .scalar()
            or 0
        )

        open_requests = (
            receiver_db.query(func.count(ReceiverBloodRequest.id))
            .filter(
                ReceiverBloodRequest.status == "open",
                ReceiverBloodRequest.needed_date >= today,
            )
            .scalar()
            or 0
        )
        critical_open_requests = (
            receiver_db.query(func.count(ReceiverBloodRequest.id))
            .filter(
                ReceiverBloodRequest.status == "open",
                ReceiverBloodRequest.needed_date >= today,
                ReceiverBloodRequest.urgency == "critical",
            )
            .scalar()
            or 0
        )
        fulfilled_requests = (
            receiver_db.query(func.count(ReceiverBloodRequest.id))
            .filter(ReceiverBloodRequest.status == "fulfilled")
            .scalar()
            or 0
        )

        total_donation_records = db.query(func.count(DonationRecord.id)).scalar() or 0
        verified_donation_records = (
            db.query(func.count(DonationRecord.id))
            .filter(DonationRecord.verified_by_admin.is_(True))
            .scalar()
            or 0
        )
        total_units_donated = (
            db.query(func.coalesce(func.sum(DonationRecord.units_donated), 0)).scalar()
            or 0
        )

        return {
            "users": {
                "total": total_users,
                "active": active_users,
                "verified": verified_users,
                "admins": total_admins,
            },
            "donors": {
                "total_verified": total_verified_donors,
                "available": available_donors_count,
                "eligible_now": eligible_now_count,
                "pending_applications": pending_applications,
                "by_blood_group": donors_by_blood_group,
            },
            "blood_requests": {
                "open": open_requests,
                "critical_open": critical_open_requests,
                "fulfilled": fulfilled_requests,
            },
            "donations": {
                "total_records": total_donation_records,
                "verified_records": verified_donation_records,
                "total_units_donated": total_units_donated,
            },
        }

    @staticmethod
    def verify_donation_record(
        db: Session,
        record_id: int,
        donor_db: Optional[Session] = None,
    ) -> DonationRecord:
        record = db.query(DonationRecord).filter(DonationRecord.id == record_id).first()
        if not record:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Donation record not found.",
            )
        if record.verified_by_admin:
            return record

        record.verified_by_admin = True
        db.add(record)

        donor_user = db.query(User).filter(User.id == record.donor_id).first()
        if donor_user and (
            donor_user.last_donation_date is None
            or record.donation_date >= donor_user.last_donation_date
        ):
            donor_user.last_donation_date = record.donation_date
            donor_user.is_available = False
            db.add(donor_user)

        db.commit()
        db.refresh(record)

        if donor_user and donor_db is not None:
            DatabaseSyncService.sync_donation_update(
                donor_db=donor_db,
                user=donor_user,
                donation_date=record.donation_date,
            )

        return record
