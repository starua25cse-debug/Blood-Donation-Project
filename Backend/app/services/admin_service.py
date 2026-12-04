import secrets
from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.time_utils import dhaka_today
from app.models.admin_record import AdminRecord
from app.models.audit_log import AuditLog
from app.models.donation_record import DonationRecord
from app.models.donor_profile import DonorApplication, DonorProfile
from app.models.receiver_profile import ReceiverBloodRequest
from app.models.user import User
from app.schemas.user import UserAdminUpdate
from app.services.db_sync_service import DatabaseSyncService
from app.services.donation_record_service import DonationRecordService


class AdminService:
    @staticmethod
    def bootstrap_first_admin(
        db: Session,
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

        admin_entry = (
            db.query(AdminRecord).filter(AdminRecord.user_id == user.id).first()
        )
        if not admin_entry:
            admin_entry = AdminRecord(
                user_id=user.id,
                username=user.username,
                email=user.email,
                promoted_by_admin_id=None,
            )
            db.add(admin_entry)

        db.add(
            AuditLog(
                actor_user_id=user.id,
                actor_role="admin",
                action="ADMIN_BOOTSTRAPPED",
                target_type="user",
                target_id=str(user.id),
                details=f"username={user.username}",
            )
        )
        db.commit()
        db.refresh(user)
        db.refresh(admin_entry)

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
            db.query(AdminRecord).filter(AdminRecord.user_id == user.id).first()
        )
        if not admin_entry:
            admin_entry = AdminRecord(
                user_id=user.id,
                username=user.username,
                email=user.email,
                promoted_by_admin_id=current_admin.id,
            )
            db.add(admin_entry)

        db.commit()
        db.refresh(user)
        db.refresh(admin_entry)

        return {
            "message": "User promoted to admin successfully",
            "user_id": user.id,
            "username": user.username,
            "role": user.role,
            "admin_record": admin_entry,
        }

    @staticmethod
    def list_admins(db: Session) -> List[AdminRecord]:
        return db.query(AdminRecord).order_by(AdminRecord.id.asc()).all()

    @staticmethod
    def list_users(
        db: Session,
        search: Optional[str] = None,
        role: Optional[str] = None,
        is_active: Optional[bool] = None,
        is_verified: Optional[bool] = None,
        limit: int = 20,
        offset: int = 0,
    ) -> dict:
        query = db.query(User)

        if search and search.strip():
            term = search.strip()
            pattern = f"%{term}%"
            conditions = [
                User.first_name.ilike(pattern),
                User.last_name.ilike(pattern),
                User.username.ilike(pattern),
                User.email.ilike(pattern),
                User.phone.ilike(pattern),
                User.blood_group.ilike(pattern),
            ]
            if (
                term.isascii()
                and term.isdigit()
                and 1 <= int(term) <= 9223372036854775807
            ):
                conditions.append(User.id == int(term))
            query = query.filter(or_(*conditions))

        if role:
            query = query.filter(User.role == role.strip().lower())
        if is_active is not None:
            query = query.filter(User.is_active.is_(is_active))
        if is_verified is not None:
            query = query.filter(User.is_verified.is_(is_verified))

        total = query.count()
        users = (
            query.order_by(User.created_at.desc(), User.id.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        items = [DonationRecordService.attach_donation_eligibility(u) for u in users]
        return {
            "total": total,
            "limit": limit,
            "offset": offset,
            "items": items,
        }

    @staticmethod
    def list_verified_donors(
        donor_db: Session,
        search: Optional[str] = None,
        blood_group: Optional[str] = None,
        is_available: Optional[bool] = None,
        only_eligible_now: bool = False,
        limit: int = 20,
        offset: int = 0,
    ) -> dict:
        query = donor_db.query(DonorProfile).filter(DonorProfile.is_verified.is_(True))

        if search and search.strip():
            term = search.strip()
            pattern = f"%{term}%"
            conditions = [
                DonorProfile.full_name.ilike(pattern),
                DonorProfile.username.ilike(pattern),
                DonorProfile.mobile_number.ilike(pattern),
                DonorProfile.nid_number.ilike(pattern),
                DonorProfile.education_institution.ilike(pattern),
                DonorProfile.present_address.ilike(pattern),
            ]
            if (
                term.isascii()
                and term.isdigit()
                and 1 <= int(term) <= 9223372036854775807
            ):
                conditions.append(DonorProfile.id == int(term))
                conditions.append(DonorProfile.user_id == int(term))
            query = query.filter(or_(*conditions))

        if blood_group and blood_group.strip():
            query = query.filter(
                DonorProfile.blood_group == blood_group.strip().upper()
            )
        if is_available is not None:
            query = query.filter(DonorProfile.is_available.is_(is_available))

        profiles: List[DonorProfile] = query.order_by(
            DonorProfile.total_donations.desc(),
            DonorProfile.id.desc(),
        ).all()

        enriched = []
        for p in profiles:
            info = DonationRecordService.get_next_donation_info(p.last_donation_date)
            if only_eligible_now and not info["can_donate_now"]:
                continue
            enriched.append(
                {
                    "id": p.id,
                    "user_id": p.user_id,
                    "full_name": p.full_name,
                    "username": p.username,
                    "blood_group": p.blood_group,
                    "mobile_number": p.mobile_number,
                    "phone_number": p.phone_number,
                    "nid_number": p.nid_number,
                    "education_institution": p.education_institution,
                    "date_of_birth": p.date_of_birth,
                    "weight_kg": p.weight_kg,
                    "medical_notes": p.medical_notes,
                    "present_address": p.present_address,
                    "permanent_address": p.permanent_address,
                    "is_available": p.is_available,
                    "is_verified": p.is_verified,
                    "last_donation_date": p.last_donation_date,
                    "total_donations": p.total_donations,
                    "next_eligible_date": info["next_eligible_date"],
                    "can_donate_now": info["can_donate_now"],
                    "days_remaining": info["days_remaining"],
                    "updated_at": p.updated_at,
                }
            )

        total = len(enriched)
        return {
            "total": total,
            "limit": limit,
            "offset": offset,
            "items": enriched[offset : offset + limit],
        }

    @staticmethod
    def update_user_by_admin(
        db: Session,
        target_user_id: int,
        payload: UserAdminUpdate,
        current_admin: User,
        donor_db: Optional[Session] = None,
        receiver_db: Optional[Session] = None,
    ) -> User:
        target_user = db.query(User).filter(User.id == target_user_id).first()
        if not target_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )

        raw_updates = payload.model_dump(exclude_unset=True)
        updates = {k: v for k, v in raw_updates.items() if v is not None}

        if target_user.id == current_admin.id:
            if updates.get("is_active") is False:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Admin cannot deactivate their own account.",
                )
            if "role" in updates and updates["role"].strip().lower() != "admin":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Admin cannot demote their own account.",
                )

        if "role" in updates:
            normalized_role = updates["role"].strip().lower()
            if normalized_role not in {"user", "admin"}:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Role must be either 'user' or 'admin'.",
                )
            if normalized_role == "admin" and not target_user.is_active:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Inactive user cannot be promoted to admin.",
                )
            updates["role"] = normalized_role

        if "username" in updates:
            clean_username = updates["username"].strip()
            existing = (
                db.query(User)
                .filter(User.username == clean_username, User.id != target_user.id)
                .first()
            )
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Username already taken",
                )
            updates["username"] = clean_username

        if "phone" in updates:
            clean_phone = updates["phone"].strip()
            existing = (
                db.query(User)
                .filter(User.phone == clean_phone, User.id != target_user.id)
                .first()
            )
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Phone already registered",
                )
            updates["phone"] = clean_phone

        for field, value in updates.items():
            if isinstance(value, str) and field not in {"blood_group", "role"}:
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
            promoted_by_admin_id=current_admin.id,
        )
        return DonationRecordService.attach_donation_eligibility(target_user)

    @staticmethod
    def list_donation_records(
        db: Session,
        verified: Optional[bool] = None,
        search: Optional[str] = None,
        limit: int = 20,
        offset: int = 0,
    ) -> dict:
        query = db.query(DonationRecord, User).join(
            User, DonationRecord.donor_id == User.id
        )

        if verified is not None:
            query = query.filter(DonationRecord.verified_by_admin.is_(verified))

        if search and search.strip():
            term = search.strip()
            pattern = f"%{term}%"
            conditions = [
                User.first_name.ilike(pattern),
                User.last_name.ilike(pattern),
                User.username.ilike(pattern),
                User.blood_group.ilike(pattern),
                DonationRecord.location.ilike(pattern),
            ]
            if (
                term.isascii()
                and term.isdigit()
                and 1 <= int(term) <= 9223372036854775807
            ):
                conditions.append(DonationRecord.id == int(term))
                conditions.append(DonationRecord.donor_id == int(term))
            query = query.filter(or_(*conditions))

        total = query.count()
        rows = (
            query.order_by(
                DonationRecord.verified_by_admin.asc(),
                DonationRecord.created_at.desc(),
                DonationRecord.id.desc(),
            )
            .offset(offset)
            .limit(limit)
            .all()
        )

        items = [
            {
                "id": rec.id,
                "donor_id": rec.donor_id,
                "donor_name": f"{user.first_name} {user.last_name}".strip(),
                "donor_username": user.username,
                "donor_blood_group": user.blood_group,
                "request_id": rec.request_id,
                "donation_date": rec.donation_date,
                "location": rec.location,
                "units_donated": rec.units_donated,
                "notes": rec.notes,
                "verified_by_admin": rec.verified_by_admin,
                "created_at": rec.created_at,
            }
            for rec, user in rows
        ]
        return {
            "total": total,
            "limit": limit,
            "offset": offset,
            "items": items,
        }

    @staticmethod
    def list_audit_logs(
        db: Session,
        action: Optional[str] = None,
        limit: int = 30,
        offset: int = 0,
    ) -> dict:
        query = db.query(AuditLog)
        if action and action.strip():
            query = query.filter(AuditLog.action.ilike(f"%{action.strip()}%"))

        total = query.count()
        items = (
            query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        return {
            "total": total,
            "limit": limit,
            "offset": offset,
            "items": items,
        }

    @staticmethod
    def get_dashboard_stats(
        db: Session,
        donor_db: Session,
        receiver_db: Session,
    ) -> dict:
        today = dhaka_today()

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

        already_counted_for_request = False
        if record.request_id is not None:
            existing_verified = (
                db.query(DonationRecord.id)
                .filter(
                    DonationRecord.donor_id == record.donor_id,
                    DonationRecord.request_id == record.request_id,
                    DonationRecord.id != record.id,
                    DonationRecord.verified_by_admin.is_(True),
                )
                .first()
            )
            already_counted_for_request = existing_verified is not None

        record.verified_by_admin = True
        db.add(record)

        donor_user = db.query(User).filter(User.id == record.donor_id).first()
        prev_user_last_date = donor_user.last_donation_date if donor_user else None
        prev_user_available = donor_user.is_available if donor_user else None
        if donor_user and (
            donor_user.last_donation_date is None
            or record.donation_date >= donor_user.last_donation_date
        ):
            donor_user.last_donation_date = record.donation_date
            donor_user.is_available = False
            db.add(donor_user)

        db.flush()
        if donor_user and donor_db is not None:
            DatabaseSyncService.sync_donation_update(
                donor_db=donor_db,
                user=donor_user,
                donation_date=record.donation_date,
                increment_total=not already_counted_for_request,
                commit=False,
            )

        try:
            db.commit()
        except Exception:
            db.rollback()
            if donor_db is not None:
                donor_db.rollback()
            raise

        if donor_user and donor_db is not None:
            try:
                donor_db.commit()
            except Exception:
                donor_db.rollback()
                record.verified_by_admin = False
                db.add(record)
                donor_user.last_donation_date = prev_user_last_date
                if prev_user_available is not None:
                    donor_user.is_available = prev_user_available
                db.add(donor_user)
                db.commit()
                raise

        db.refresh(record)
        return record
