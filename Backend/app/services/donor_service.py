from datetime import UTC, datetime
from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.donor_profile import DonorApplication, DonorProfile
from app.models.user import User
from app.schemas.donor import (
    DonorApplicationCreate,
    DonorApplicationReview,
    DonorSelfUpdate,
    EmergencyDonorItem,
)
from app.services.blood_compatibility import BloodCompatibilityService
from app.services.donation_record_service import DonationRecordService

NULLABLE_DONOR_FIELDS = {"phone_number", "medical_notes"}


class DonorService:
    @staticmethod
    def get_verified_donor_profile(
        donor_db: Session, user_id: int
    ) -> DonorProfile | None:
        return (
            donor_db.query(DonorProfile)
            .filter(DonorProfile.user_id == user_id, DonorProfile.is_verified.is_(True))
            .first()
        )

    @staticmethod
    def submit_application(
        donor_db: Session,
        current_user: User,
        payload: DonorApplicationCreate,
    ) -> DonorApplication:
        existing_verified = DonorService.get_verified_donor_profile(
            donor_db, current_user.id
        )
        if existing_verified:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You are already an approved and verified donor.",
            )

        latest_application = (
            donor_db.query(DonorApplication)
            .filter(DonorApplication.user_id == current_user.id)
            .order_by(DonorApplication.created_at.desc(), DonorApplication.id.desc())
            .first()
        )
        if latest_application:
            if latest_application.status == "pending":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="You already have a pending donor application under admin review.",
                )
            if latest_application.status == "approved":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Your donor application has already been approved.",
                )

        app_record = DonorApplication(
            user_id=current_user.id,
            username=current_user.username,
            full_name=payload.full_name.strip(),
            blood_group=payload.blood_group.strip().upper(),
            mobile_number=payload.mobile_number.strip(),
            phone_number=payload.phone_number.strip() if payload.phone_number else None,
            nid_number=payload.nid_number.strip(),
            education_institution=payload.education_institution.strip(),
            present_address=payload.present_address.strip(),
            permanent_address=payload.permanent_address.strip(),
            date_of_birth=payload.date_of_birth,
            weight_kg=payload.weight_kg,
            medical_notes=(
                payload.medical_notes.strip() if payload.medical_notes else None
            ),
            last_donation_date=payload.last_donation_date,
            status="pending",
        )
        donor_db.add(app_record)
        donor_db.commit()
        donor_db.refresh(app_record)
        return app_record

    @staticmethod
    def review_application(
        donor_db: Session,
        application_id: int,
        admin_user: User,
        review: DonorApplicationReview,
        db: Session | None = None,
    ) -> DonorApplication:
        application = (
            donor_db.query(DonorApplication)
            .filter(DonorApplication.id == application_id)
            .first()
        )
        if not application:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Donor application not found.",
            )

        if application.status != "pending":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Application is already {application.status}.",
            )

        clean_note = review.admin_note.strip() if review.admin_note else None
        if review.decision == "rejected" and not clean_note:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Rejection reason (admin_note) is required when rejecting an application.",
            )

        main_user = (
            db.query(User).filter(User.id == application.user_id).first()
            if db is not None
            else None
        )
        if review.decision == "approved" and db is not None and (
            not main_user or not main_user.is_active
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot approve donor application for a missing or suspended user account.",
            )

        prev_status = application.status
        prev_note = application.admin_note
        prev_reviewer = application.reviewed_by_admin_id
        prev_reviewed_at = application.reviewed_at

        application.status = review.decision
        application.admin_note = clean_note
        application.reviewed_by_admin_id = admin_user.id
        application.reviewed_at = datetime.now(UTC)

        created_profile = False
        profile: DonorProfile | None = None

        if review.decision == "approved":
            eligibility = DonationRecordService.get_next_donation_info(
                application.last_donation_date
            )
            effective_available = bool(eligibility["can_donate_now"])

            profile = (
                donor_db.query(DonorProfile)
                .filter(DonorProfile.user_id == application.user_id)
                .first()
            )
            if not profile:
                created_profile = True
                profile = DonorProfile(
                    user_id=application.user_id,
                    username=main_user.username if main_user else application.username,
                    full_name=application.full_name,
                    blood_group=application.blood_group,
                )
            elif main_user is not None:
                profile.username = main_user.username

            profile.full_name = application.full_name
            profile.blood_group = application.blood_group
            profile.mobile_number = application.mobile_number
            profile.phone_number = application.phone_number
            profile.nid_number = application.nid_number
            profile.education_institution = application.education_institution
            profile.date_of_birth = application.date_of_birth
            profile.weight_kg = application.weight_kg
            profile.medical_notes = application.medical_notes
            profile.present_address = application.present_address
            profile.permanent_address = application.permanent_address
            profile.last_donation_date = application.last_donation_date
            profile.is_available = effective_available
            profile.is_verified = True
            donor_db.add(profile)

            if main_user is not None:
                main_user.is_verified = True
                main_user.is_available = effective_available
                if application.last_donation_date is not None and (
                    main_user.last_donation_date is None
                    or application.last_donation_date >= main_user.last_donation_date
                ):
                    main_user.last_donation_date = application.last_donation_date
                db.add(main_user)

        donor_db.add(application)
        try:
            donor_db.flush()
            if db is not None and review.decision == "approved" and main_user is not None:
                db.flush()
            donor_db.commit()
        except IntegrityError:
            donor_db.rollback()
            if db is not None:
                db.rollback()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Donor profile conflicts with an existing username or record.",
            )
        except Exception:
            donor_db.rollback()
            if db is not None:
                db.rollback()
            raise

        if db is not None and review.decision == "approved" and main_user is not None:
            try:
                db.commit()
            except Exception:
                db.rollback()
                # Compensate donor_db if main DB commit fails after donor_db committed
                application.status = prev_status
                application.admin_note = prev_note
                application.reviewed_by_admin_id = prev_reviewer
                application.reviewed_at = prev_reviewed_at
                donor_db.add(application)
                if created_profile and profile is not None:
                    donor_db.delete(profile)
                elif profile is not None:
                    profile.is_verified = False
                    donor_db.add(profile)
                donor_db.commit()
                raise

        donor_db.refresh(application)
        return application

    @staticmethod
    def update_own_donor_profile(
        donor_db: Session,
        current_user: User,
        payload: DonorSelfUpdate,
        db: Optional[Session] = None,
    ) -> dict:
        profile = DonorService.get_verified_donor_profile(donor_db, current_user.id)
        if not profile:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only approved donors can update a donor profile.",
            )

        updates = payload.model_dump(exclude_unset=True)
        if updates.get("is_available") is True:
            effective_last_date = profile.last_donation_date or current_user.last_donation_date
            info = DonationRecordService.get_next_donation_info(effective_last_date)
            if not info["can_donate_now"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        "Cannot set availability to true while in the cooldown period. "
                        f"Eligible on {info['next_eligible_date']}."
                    ),
                )

        prev_profile_snapshot = {
            field: getattr(profile, field) for field in updates if hasattr(profile, field)
        }
        for field, value in updates.items():
            if value is None and field not in NULLABLE_DONOR_FIELDS:
                continue
            if isinstance(value, str):
                value = value.strip()
            setattr(profile, field, value)

        user_changed = False
        if db is not None:
            if "full_name" in updates and profile.full_name:
                name_parts = profile.full_name.split(None, 1)
                if name_parts:
                    current_user.first_name = name_parts[0]
                    current_user.last_name = name_parts[1] if len(name_parts) > 1 else ""
                    user_changed = True
            if "mobile_number" in updates and profile.mobile_number:
                if profile.mobile_number != current_user.phone:
                    existing_phone_user = (
                        db.query(User.id)
                        .filter(
                            User.phone == profile.mobile_number,
                            User.id != current_user.id,
                        )
                        .first()
                    )
                    if existing_phone_user:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Phone number already registered to another account.",
                        )
                current_user.phone = profile.mobile_number
                user_changed = True
            if "is_available" in updates and updates["is_available"] is not None:
                current_user.is_available = updates["is_available"]
                user_changed = True
            if "present_address" in updates and updates["present_address"]:
                current_user.present_address = profile.present_address
                user_changed = True
            if "permanent_address" in updates and updates["permanent_address"]:
                current_user.permanent_address = profile.permanent_address
                user_changed = True

        donor_db.add(profile)
        try:
            donor_db.flush()
            if db is not None and user_changed:
                db.add(current_user)
                db.flush()
            donor_db.commit()
        except IntegrityError:
            donor_db.rollback()
            if db is not None:
                db.rollback()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Phone number already registered to another account.",
            )
        except Exception:
            donor_db.rollback()
            if db is not None:
                db.rollback()
            raise

        if db is not None and user_changed:
            try:
                db.commit()
            except Exception:
                db.rollback()
                for field, prev_val in prev_profile_snapshot.items():
                    setattr(profile, field, prev_val)
                donor_db.add(profile)
                donor_db.commit()
                raise

        donor_db.refresh(profile)

        info = DonationRecordService.get_next_donation_info(profile.last_donation_date)
        return {
            "user_id": profile.user_id,
            "full_name": profile.full_name,
            "username": profile.username,
            "blood_group": profile.blood_group,
            "mobile_number": profile.mobile_number,
            "phone_number": profile.phone_number,
            "nid_number": profile.nid_number,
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

    @staticmethod
    def _clean_phone(phone: str | None) -> str | None:
        if not phone:
            return None
        cleaned = phone.strip()
        return cleaned if cleaned else None

    @staticmethod
    def _make_tel_link(phone: str | None) -> str | None:
        if not phone:
            return None
        digits = "".join(ch for ch in phone if ch.isdigit() or ch == "+")
        return f"tel:{digits}" if digits else None

    @staticmethod
    def get_emergency_donors(
        donor_db: Session,
        search: str | None = None,
        blood_group: str | None = None,
        compatible_with: str | None = None,
        area: str | None = None,
        only_eligible_now: bool = False,
        sort_by: str = "eligibility",
        sort_order: str = "asc",
        limit: int = 20,
        offset: int = 0,
        db: Session | None = None,
    ) -> dict:
        query = donor_db.query(DonorProfile).filter(
            DonorProfile.is_verified.is_(True),
            DonorProfile.is_available.is_(True),
        )

        if search and search.strip():
            term = search.strip()
            pattern = f"%{term}%"
            search_conditions = [
                DonorProfile.full_name.ilike(pattern),
                DonorProfile.username.ilike(pattern),
                DonorProfile.education_institution.ilike(pattern),
            ]
            if (
                term.isascii()
                and term.isdigit()
                and 1 <= int(term) <= 9223372036854775807
            ):
                search_conditions.append(DonorProfile.id == int(term))
                search_conditions.append(DonorProfile.user_id == int(term))
            query = query.filter(or_(*search_conditions))

        normalized_bg = blood_group.strip().upper() if blood_group else None
        normalized_compat = compatible_with.strip().upper() if compatible_with else None

        if normalized_bg:
            query = query.filter(DonorProfile.blood_group == normalized_bg)
        elif normalized_compat:
            compatible_groups = BloodCompatibilityService.get_compatible_donor_groups(
                normalized_compat
            )
            if compatible_groups:
                query = query.filter(DonorProfile.blood_group.in_(compatible_groups))

        if area and area.strip():
            pattern = f"%{area.strip()}%"
            query = query.filter(
                (DonorProfile.present_address.ilike(pattern))
                | (DonorProfile.permanent_address.ilike(pattern))
                | (DonorProfile.education_institution.ilike(pattern))
            )

        profiles: list[DonorProfile] = query.order_by(
            DonorProfile.total_donations.desc(),
            DonorProfile.id.asc(),
        ).all()

        active_user_ids: set[int] | None = None
        if db is not None and profiles:
            candidate_ids = [p.user_id for p in profiles]
            active_rows = (
                db.query(User.id)
                .filter(User.id.in_(candidate_ids), User.is_active.is_(True))
                .all()
            )
            active_user_ids = {uid for (uid,) in active_rows}

        items: list[EmergencyDonorItem] = []
        total_donations_map: dict[int, int] = {}
        for p in profiles:
            if active_user_ids is not None and p.user_id not in active_user_ids:
                continue

            info = DonationRecordService.get_next_donation_info(p.last_donation_date)
            if only_eligible_now and not info["can_donate_now"]:
                continue

            mobile = DonorService._clean_phone(p.mobile_number)
            phone = DonorService._clean_phone(p.phone_number)
            primary_contact = mobile or phone
            total_donations_map[p.id] = p.total_donations or 0

            items.append(
                EmergencyDonorItem(
                    donor_id=p.id,
                    user_id=p.user_id,
                    full_name=p.full_name,
                    blood_group=p.blood_group,
                    mobile_number=mobile,
                    phone_number=phone,
                    primary_contact=primary_contact,
                    tel_link=DonorService._make_tel_link(primary_contact),
                    present_address=p.present_address,
                    education_institution=p.education_institution,
                    is_available=p.is_available,
                    is_verified=p.is_verified,
                    can_donate_now=info["can_donate_now"],
                    days_remaining=info["days_remaining"],
                    next_eligible_date=info["next_eligible_date"],
                    last_donation_date=p.last_donation_date,
                )
            )

        reverse = sort_order.strip().lower() == "desc"
        normalized_sort = sort_by.strip().lower()
        if normalized_sort == "full_name":
            items.sort(key=lambda x: x.full_name.lower(), reverse=reverse)
        elif normalized_sort == "total_donations":
            items.sort(
                key=lambda x: total_donations_map.get(x.donor_id, 0),
                reverse=reverse,
            )
        elif normalized_sort == "newest":
            items.sort(key=lambda x: x.donor_id, reverse=reverse)
        else:
            items.sort(
                key=lambda x: (not x.can_donate_now, x.days_remaining, x.donor_id),
                reverse=reverse,
            )

        total_count = len(items)
        paginated_items = items[offset : offset + limit]

        return {
            "filter_blood_group": normalized_bg,
            "compatible_with_group": normalized_compat,
            "area": area.strip() if area and area.strip() else None,
            "total_count": total_count,
            "count": len(paginated_items),
            "limit": limit,
            "offset": offset,
            "donors": paginated_items,
        }
