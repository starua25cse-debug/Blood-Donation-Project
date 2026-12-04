from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.user import User
from app.schemas.user import UserProfileUpdate
from app.services.db_sync_service import DatabaseSyncService
from app.services.donation_record_service import DonationRecordService


class UserService:
    @staticmethod
    def update_user_profile(
        db: Session,
        target_user: User,
        payload: UserProfileUpdate,
        donor_db: Optional[Session] = None,
        receiver_db: Optional[Session] = None,
    ) -> User:
        raw_updates = payload.model_dump(exclude_unset=True)
        updates = {k: v for k, v in raw_updates.items() if v is not None}

        if "username" in updates:
            clean_username = updates["username"].strip()
            existing_user = (
                db.query(User)
                .filter(User.username == clean_username, User.id != target_user.id)
                .first()
            )
            if existing_user:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Username already taken",
                )
            updates["username"] = clean_username

        if "phone" in updates:
            clean_phone = updates["phone"].strip()
            existing_phone = (
                db.query(User)
                .filter(User.phone == clean_phone, User.id != target_user.id)
                .first()
            )
            if existing_phone:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Phone already registered",
                )
            updates["phone"] = clean_phone

        if "blood_group" in updates:
            new_bg = updates["blood_group"].strip().upper()
            if new_bg != target_user.blood_group and target_user.is_verified:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Verified donors cannot change their blood group directly. Please contact an admin for re-verification.",
                )
            updates["blood_group"] = new_bg

        if updates.get("is_available") is True:
            info = DonationRecordService.get_next_donation_info(
                target_user.last_donation_date
            )
            if not info["can_donate_now"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        "Cannot set availability to true while in the cooldown period. "
                        f"Eligible on {info['next_eligible_date']}."
                    ),
                )

        for field, value in updates.items():
            if isinstance(value, str) and field != "blood_group":
                value = value.strip()
            setattr(target_user, field, value)

        db.add(target_user)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username or phone already registered",
            )
        db.refresh(target_user)

        DatabaseSyncService.sync_user_profile(
            user=target_user,
            db=db,
            donor_db=donor_db,
            receiver_db=receiver_db,
        )
        return target_user

    @staticmethod
    def delete_user_permanently(
        db: Session,
        user_id: int,
        admin_user: User,
        donor_db: Optional[Session] = None,
        receiver_db: Optional[Session] = None,
    ) -> dict:
        if admin_user.id == user_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Admin cannot permanently delete their own account",
            )

        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )

        db.delete(user)
        db.commit()

        DatabaseSyncService.cleanup_deleted_user(
            user_id=user_id,
            db=db,
            donor_db=donor_db,
            receiver_db=receiver_db,
        )
        return {
            "message": "User and related records permanently deleted across databases",
            "deleted_user_id": user_id,
        }
