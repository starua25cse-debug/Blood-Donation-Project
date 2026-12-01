from datetime import UTC, datetime
from fastapi import HTTPException, status
from sqlalchemy import or_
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

        existing_pending = (
            donor_db.query(DonorApplication)
            .filter(
                DonorApplication.user_id == current_user.id,
                DonorApplication.status == "pending",
            )
            .first()
        )
        if existing_pending:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You already have a pending donor application under admin review.",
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

        application.status = review.decision
        application.admin_note = (
            review.admin_note.strip() if review.admin_note else None
        )
        application.reviewed_by_admin_id = admin_user.id
        application.reviewed_at = datetime.now(UTC)

        if review.decision == "approved":
            profile = (
                donor_db.query(DonorProfile)
                .filter(DonorProfile.user_id == application.user_id)
                .first()
            )
            if not profile:
                profile = DonorProfile(
                    user_id=application.user_id,
                    username=application.username,
                    full_name=application.full_name,
                    blood_group=application.blood_group,
                )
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
            profile.is_available = True
            profile.is_verified = True
            donor_db.add(profile)

            if db is not None:
                main_user = (
                    db.query(User).filter(User.id == application.user_id).first()
                )
                if main_user:
                    main_user.is_verified = True
                    db.add(main_user)
                    db.commit()

        donor_db.add(application)
        donor_db.commit()
        donor_db.refresh(application)
        return application

    @staticmethod
    def update_own_donor_profile(
        donor_db: Session,
        current_user: User,
        payload: DonorSelfUpdate,
    ) -> dict:
        profile = DonorService.get_verified_donor_profile(donor_db, current_user.id)
        if not profile:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only approved donors can update a donor profile.",
            )

        updates = payload.model_dump(exclude_unset=True)
        for field, value in updates.items():
            if value is None and field not in NULLABLE_DONOR_FIELDS:
                continue
            if isinstance(value, str):
                value = value.strip()
            setattr(profile, field, value)

        donor_db.add(profile)
        donor_db.commit()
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
    ) -> dict:
        query = donor_db.query(DonorProfile).filter(
            DonorProfile.is_verified.is_(True),
        )

        if search and search.strip():
            term = search.strip()
            pattern = f"%{term}%"
            search_conditions = [
                DonorProfile.full_name.ilike(pattern),
                DonorProfile.username.ilike(pattern),
                DonorProfile.education_institution.ilike(pattern),
            ]
            if term.isdigit() and 1 <= int(term) <= 9223372036854775807:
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

        items: list[EmergencyDonorItem] = []
        total_donations_map: dict[int, int] = {}
        reactivated = False
        for p in profiles:
            info = DonationRecordService.get_next_donation_info(p.last_donation_date)
            if (
                not p.is_available
                and p.last_donation_date is not None
                and info["can_donate_now"]
            ):
                p.is_available = True
                donor_db.add(p)
                reactivated = True

            if not p.is_available:
                continue
            if only_eligible_now and not info["can_donate_now"]:
                continue

            mobile = DonorService._clean_phone(p.mobile_number)
            phone = DonorService._clean_phone(p.phone_number)
            primary_contact = mobile or phone
            total_donations_map[p.donor_id if hasattr(p, "donor_id") else p.id] = (
                p.total_donations or 0
            )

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

        if reactivated:
            donor_db.commit()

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
            items.sort(key=lambda x: x.donor_id, reverse=True)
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
