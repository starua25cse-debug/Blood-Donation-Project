from datetime import date
from fastapi import HTTPException, status
from sqlalchemy import and_, asc, case, desc, func, or_, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.time_utils import dhaka_today
from app.models.donation_record import DonationRecord
from app.models.donor_profile import DonorProfile
from app.models.receiver_profile import (
    BloodRequestPledge,
    ReceiverBloodRequest,
    ReceiverProfile,
)
from app.models.user import User
from app.schemas.blood_request import (
    BloodRequestCreate,
    BloodRequestPledgeCreate,
    BloodRequestUpdate,
)
from app.services.blood_compatibility import BloodCompatibilityService
from app.services.db_sync_service import DatabaseSyncService
from app.services.donation_record_service import DonationRecordService

NULLABLE_REQUEST_FIELDS = {
    "condition_details",
    "ward_or_cabin",
    "permanent_address",
    "notes",
}


class BloodRequestService:
    @staticmethod
    def ensure_receiver_profile(receiver_db: Session, user: User) -> ReceiverProfile:
        profile = (
            receiver_db.query(ReceiverProfile)
            .filter(ReceiverProfile.user_id == user.id)
            .first()
        )
        full_name = f"{user.first_name} {user.last_name}".strip()
        if not profile:
            profile = ReceiverProfile(
                user_id=user.id,
                full_name=full_name or user.username,
                username=user.username,
                phone=user.phone or "N/A",
                blood_group=(user.blood_group or "O+").upper(),
                present_address=user.present_address or "N/A",
                permanent_address=user.permanent_address or "N/A",
            )
            receiver_db.add(profile)
            try:
                receiver_db.commit()
                receiver_db.refresh(profile)
            except IntegrityError:
                receiver_db.rollback()
                profile = (
                    receiver_db.query(ReceiverProfile)
                    .filter(ReceiverProfile.user_id == user.id)
                    .first()
                )
                if not profile:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Could not create receiver profile due to conflicting user details.",
                    )
        return profile

    @staticmethod
    def pledge_to_request(
        receiver_db: Session,
        donor_db: Session,
        request_id: int,
        current_user: User,
        payload: BloodRequestPledgeCreate,
    ) -> tuple[BloodRequestPledge, ReceiverBloodRequest]:
        bind = receiver_db.get_bind()
        if (
            not receiver_db.in_transaction()
            and bind is not None
            and bind.dialect.name == "sqlite"
        ):
            receiver_db.execute(text("BEGIN IMMEDIATE"))

        req_query = receiver_db.query(ReceiverBloodRequest).filter(
            ReceiverBloodRequest.id == request_id
        )
        if bind is not None and bind.dialect.name != "sqlite":
            req_query = req_query.with_for_update()
        req_obj = req_query.first()
        if not req_obj:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Blood request not found.",
            )
        if req_obj.status != "open" or req_obj.needed_date < dhaka_today():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This blood request is no longer open.",
            )
        if req_obj.requester_id == current_user.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot pledge to your own blood request.",
            )

        donor_profile = (
            donor_db.query(DonorProfile)
            .filter(
                DonorProfile.user_id == current_user.id,
                DonorProfile.is_verified.is_(True),
            )
            .first()
        )
        if not donor_profile:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only verified donors can respond to blood requests.",
            )
        if not donor_profile.is_available:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Your donor status is currently set to unavailable.",
            )

        effective_last_date = DonationRecordService.get_effective_last_donation_date(
            current_user.last_donation_date,
            donor_profile.last_donation_date,
        )
        eligibility = DonationRecordService.get_next_donation_info(
            effective_last_date
        )
        if not eligibility["can_donate_now"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"You are in cooldown period. Eligible in {eligibility['days_remaining']} day(s).",
            )

        compatible_groups = BloodCompatibilityService.get_compatible_donor_groups(
            req_obj.blood_group
        )
        if donor_profile.blood_group not in compatible_groups:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Your blood group ({donor_profile.blood_group}) is not compatible with {req_obj.blood_group}.",
            )

        existing_pledge = (
            receiver_db.query(BloodRequestPledge)
            .filter(
                BloodRequestPledge.request_id == request_id,
                BloodRequestPledge.donor_user_id == current_user.id,
                BloodRequestPledge.status.in_(["pledged", "completed"]),
            )
            .first()
        )
        if existing_pledge:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You have already pledged or completed a donation for this request.",
            )

        active_units = (
            receiver_db.query(
                func.coalesce(func.sum(BloodRequestPledge.units_pledged), 0)
            )
            .filter(
                BloodRequestPledge.request_id == req_obj.id,
                BloodRequestPledge.status.in_(["pledged", "completed"]),
            )
            .scalar()
            or 0
        )
        remaining_units = req_obj.units_needed - active_units
        if remaining_units <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="All required blood units for this request have already been pledged.",
            )
        if payload.units_pledged > remaining_units:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Only {remaining_units} unit(s) remaining for this request.",
            )

        pledge = BloodRequestPledge(
            request_id=req_obj.id,
            donor_user_id=current_user.id,
            donor_name=donor_profile.full_name,
            donor_phone=donor_profile.mobile_number or current_user.phone,
            donor_blood_group=donor_profile.blood_group,
            units_pledged=payload.units_pledged,
            message=payload.message.strip() if payload.message else None,
            status="pledged",
        )
        receiver_db.add(pledge)
        receiver_db.commit()
        receiver_db.refresh(pledge)
        return pledge, req_obj

    @staticmethod
    def list_pledges_for_request(
        receiver_db: Session,
        request_id: int,
        current_user: User,
    ) -> list[BloodRequestPledge]:
        req_obj = (
            receiver_db.query(ReceiverBloodRequest)
            .filter(ReceiverBloodRequest.id == request_id)
            .first()
        )
        if not req_obj:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Blood request not found.",
            )
        if req_obj.requester_id != current_user.id and current_user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the request creator or admin can view donor pledges.",
            )
        return (
            receiver_db.query(BloodRequestPledge)
            .filter(BloodRequestPledge.request_id == request_id)
            .order_by(BloodRequestPledge.created_at.desc())
            .all()
        )

    @staticmethod
    def update_pledge_status(
        receiver_db: Session,
        pledge_id: int,
        new_status: str,
        current_user: User,
        db: Session | None = None,
        donor_db: Session | None = None,
    ) -> BloodRequestPledge:
        pledge = (
            receiver_db.query(BloodRequestPledge)
            .filter(BloodRequestPledge.id == pledge_id)
            .first()
        )
        if not pledge:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Pledge not found.",
            )

        if pledge.status != "pledged":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot change status of a pledge that is already {pledge.status}.",
            )

        req_obj = (
            receiver_db.query(ReceiverBloodRequest)
            .filter(ReceiverBloodRequest.id == pledge.request_id)
            .first()
        )
        if not req_obj:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Blood request not found.",
            )

        is_donor = pledge.donor_user_id == current_user.id
        is_requester_or_admin = (
            req_obj.requester_id == current_user.id or current_user.role == "admin"
        )

        if new_status == "cancelled" and not (is_donor or is_requester_or_admin):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to cancel this pledge.",
            )
        if new_status == "completed" and not is_requester_or_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the requester or admin can mark a pledge as completed.",
            )
        if new_status == "completed" and (
            req_obj.status != "open" or req_obj.needed_date < dhaka_today()
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot complete a pledge for a blood request that is not open.",
            )

        donor_user: User | None = None
        existing_record: DonationRecord | None = None
        if new_status == "completed":
            donor_profile: DonorProfile | None = None
            if db is not None:
                donor_user = (
                    db.query(User).filter(User.id == pledge.donor_user_id).first()
                )
                existing_record = (
                    db.query(DonationRecord)
                    .filter(
                        DonationRecord.donor_id == pledge.donor_user_id,
                        DonationRecord.request_id == req_obj.id,
                    )
                    .first()
                )
            if donor_db is not None:
                donor_profile = (
                    donor_db.query(DonorProfile)
                    .filter(DonorProfile.user_id == pledge.donor_user_id)
                    .first()
                )
            already_verified_for_this_request = (
                existing_record is not None and existing_record.verified_by_admin
            )
            if not already_verified_for_this_request:
                effective_last_date = (
                    DonationRecordService.get_effective_last_donation_date(
                        donor_user.last_donation_date if donor_user else None,
                        donor_profile.last_donation_date if donor_profile else None,
                    )
                )
                eligibility = DonationRecordService.get_next_donation_info(
                    effective_last_date
                )
                if not eligibility["can_donate_now"]:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=(
                            "Donor is currently in the 90-day cooldown period. "
                            f"Eligible on {eligibility['next_eligible_date']}."
                        ),
                    )

        prev_pledge_status = pledge.status
        prev_req_status = req_obj.status
        pledge.status = new_status
        receiver_db.add(pledge)
        receiver_db.flush()

        cancelled_other_pledges: list[BloodRequestPledge] = []
        created_record: DonationRecord | None = None
        prev_record_verified: bool | None = None
        prev_user_last_date: date | None = None
        prev_user_available: bool | None = None
        should_sync_donor_db = False

        if new_status == "completed":
            other_active_pledges = (
                receiver_db.query(BloodRequestPledge)
                .filter(
                    BloodRequestPledge.donor_user_id == pledge.donor_user_id,
                    BloodRequestPledge.id != pledge.id,
                    BloodRequestPledge.status == "pledged",
                )
                .all()
            )
            for other_pledge in other_active_pledges:
                other_pledge.status = "cancelled"
                receiver_db.add(other_pledge)
                cancelled_other_pledges.append(other_pledge)

            if req_obj.status == "open":
                completed_units = (
                    receiver_db.query(
                        func.coalesce(func.sum(BloodRequestPledge.units_pledged), 0)
                    )
                    .filter(
                        BloodRequestPledge.request_id == req_obj.id,
                        BloodRequestPledge.status == "completed",
                    )
                    .scalar()
                    or 0
                )
                if completed_units >= req_obj.units_needed:
                    req_obj.status = "fulfilled"
                    receiver_db.add(req_obj)

            if db is not None:
                today = dhaka_today()
                increment_total = True
                if existing_record is not None:
                    prev_record_verified = existing_record.verified_by_admin
                    if existing_record.verified_by_admin:
                        increment_total = False
                    else:
                        existing_record.verified_by_admin = True
                        db.add(existing_record)
                else:
                    created_record = DonationRecord(
                        donor_id=pledge.donor_user_id,
                        request_id=req_obj.id,
                        donation_date=today,
                        location=req_obj.hospital_name,
                        units_donated=pledge.units_pledged,
                        notes=f"Completed pledge #{pledge.id} for {req_obj.patient_name}",
                        verified_by_admin=True,
                    )
                    db.add(created_record)

                if donor_user:
                    prev_user_last_date = donor_user.last_donation_date
                    prev_user_available = donor_user.is_available
                    if (
                        donor_user.last_donation_date is None
                        or today >= donor_user.last_donation_date
                    ):
                        donor_user.last_donation_date = today
                        donor_user.is_available = False
                        db.add(donor_user)

                db.flush()
                if donor_user and donor_db is not None:
                    DatabaseSyncService.sync_donation_update(
                        donor_db=donor_db,
                        user=donor_user,
                        donation_date=today,
                        increment_total=increment_total,
                        commit=False,
                    )
                    should_sync_donor_db = True

        try:
            receiver_db.commit()
        except Exception:
            receiver_db.rollback()
            if db is not None:
                db.rollback()
            if donor_db is not None:
                donor_db.rollback()
            raise

        if new_status == "completed" and db is not None:
            try:
                db.commit()
            except Exception:
                db.rollback()
                if donor_db is not None:
                    donor_db.rollback()
                pledge.status = prev_pledge_status
                req_obj.status = prev_req_status
                receiver_db.add(pledge)
                receiver_db.add(req_obj)
                for other_pledge in cancelled_other_pledges:
                    other_pledge.status = "pledged"
                    receiver_db.add(other_pledge)
                receiver_db.commit()
                raise

            if should_sync_donor_db and donor_db is not None:
                try:
                    donor_db.commit()
                except Exception:
                    donor_db.rollback()
                    if created_record is not None:
                        db.delete(created_record)
                    elif (
                        existing_record is not None
                        and prev_record_verified is not None
                    ):
                        existing_record.verified_by_admin = prev_record_verified
                        db.add(existing_record)
                    if donor_user is not None:
                        donor_user.last_donation_date = prev_user_last_date
                        if prev_user_available is not None:
                            donor_user.is_available = prev_user_available
                        db.add(donor_user)
                    db.commit()
                    pledge.status = prev_pledge_status
                    req_obj.status = prev_req_status
                    receiver_db.add(pledge)
                    receiver_db.add(req_obj)
                    for other_pledge in cancelled_other_pledges:
                        other_pledge.status = "pledged"
                        receiver_db.add(other_pledge)
                    receiver_db.commit()
                    raise

        receiver_db.refresh(pledge)
        return pledge

    @staticmethod
    def mark_expired_requests(receiver_db: Session) -> int:
        today = dhaka_today()
        updated = (
            receiver_db.query(ReceiverBloodRequest)
            .filter(
                ReceiverBloodRequest.status == "open",
                ReceiverBloodRequest.needed_date < today,
            )
            .update({ReceiverBloodRequest.status: "expired"}, synchronize_session=False)
        )
        receiver_db.commit()
        return updated

    @staticmethod
    def create_request(
        receiver_db: Session,
        current_user: User,
        payload: BloodRequestCreate,
    ) -> ReceiverBloodRequest:
        profile = BloodRequestService.ensure_receiver_profile(receiver_db, current_user)

        hospital_addr = payload.hospital_address.strip()
        present_addr = (
            payload.present_address.strip()
            if payload.present_address and payload.present_address.strip()
            else hospital_addr
        )
        permanent_addr = (
            payload.permanent_address.strip()
            if payload.permanent_address and payload.permanent_address.strip()
            else profile.permanent_address
        )

        req_obj = ReceiverBloodRequest(
            receiver_profile_id=profile.id,
            requester_id=current_user.id,
            patient_name=payload.patient_name.strip(),
            patient_age=payload.patient_age,
            blood_group=payload.blood_group.strip().upper(),
            medical_condition=payload.medical_condition,
            condition_details=(
                payload.condition_details.strip() if payload.condition_details else None
            ),
            units_needed=payload.units_needed,
            urgency=payload.urgency,
            needed_date=payload.needed_date,
            hospital_name=payload.hospital_name.strip(),
            hospital_address=hospital_addr,
            ward_or_cabin=(
                payload.ward_or_cabin.strip() if payload.ward_or_cabin else None
            ),
            contact_person=payload.contact_person.strip(),
            contact_phone=payload.contact_phone.strip(),
            present_address=present_addr,
            permanent_address=permanent_addr,
            notes=payload.notes.strip() if payload.notes else None,
            status="open",
        )
        receiver_db.add(req_obj)
        receiver_db.commit()
        receiver_db.refresh(req_obj)
        return req_obj

    @staticmethod
    def _build_filtered_query(
        receiver_db: Session,
        search: str | None = None,
        blood_group: str | None = None,
        medical_condition: str | None = None,
        urgency: str | None = None,
        status_filter: str | None = "open",
        date_from: date | None = None,
        date_to: date | None = None,
    ):
        today = dhaka_today()
        query = receiver_db.query(ReceiverBloodRequest)

        if search and search.strip():
            term = search.strip()
            pattern = f"%{term}%"
            search_conditions = [
                ReceiverBloodRequest.patient_name.ilike(pattern),
                ReceiverBloodRequest.hospital_name.ilike(pattern),
                ReceiverBloodRequest.contact_person.ilike(pattern),
                ReceiverBloodRequest.contact_phone.ilike(pattern),
            ]
            if (
                term.isascii()
                and term.isdigit()
                and 1 <= int(term) <= 9223372036854775807
            ):
                search_conditions.append(ReceiverBloodRequest.id == int(term))
            query = query.filter(or_(*search_conditions))

        if status_filter:
            normalized_status = status_filter.strip().lower()
            if normalized_status == "open":
                query = query.filter(
                    ReceiverBloodRequest.status == "open",
                    ReceiverBloodRequest.needed_date >= today,
                )
            elif normalized_status == "expired":
                query = query.filter(
                    or_(
                        ReceiverBloodRequest.status == "expired",
                        and_(
                            ReceiverBloodRequest.status == "open",
                            ReceiverBloodRequest.needed_date < today,
                        ),
                    )
                )
            elif normalized_status != "all":
                query = query.filter(ReceiverBloodRequest.status == normalized_status)

        if blood_group:
            query = query.filter(
                ReceiverBloodRequest.blood_group == blood_group.strip().upper()
            )
        if medical_condition:
            query = query.filter(
                ReceiverBloodRequest.medical_condition
                == medical_condition.strip().lower()
            )
        if urgency:
            query = query.filter(
                ReceiverBloodRequest.urgency == urgency.strip().lower()
            )
        if date_from is not None:
            query = query.filter(ReceiverBloodRequest.needed_date >= date_from)
        if date_to is not None:
            query = query.filter(ReceiverBloodRequest.needed_date <= date_to)

        return query

    @staticmethod
    def _apply_sort(query, sort_by: str, sort_order: str):
        urgency_rank = case(
            (ReceiverBloodRequest.urgency == "critical", 3),
            (ReceiverBloodRequest.urgency == "urgent", 2),
            (ReceiverBloodRequest.urgency == "normal", 1),
            else_=0,
        )
        sort_columns = {
            "created_at": ReceiverBloodRequest.created_at,
            "patient_name": func.lower(ReceiverBloodRequest.patient_name),
            "needed_date": ReceiverBloodRequest.needed_date,
            "urgency": urgency_rank,
            "units_needed": ReceiverBloodRequest.units_needed,
        }
        sort_col = sort_columns.get(
            sort_by.strip().lower(), ReceiverBloodRequest.created_at
        )
        direction_fn = asc if sort_order.strip().lower() == "asc" else desc
        return query.order_by(direction_fn(sort_col), ReceiverBloodRequest.id.desc())

    @staticmethod
    def list_requests(
        receiver_db: Session,
        search: str | None = None,
        blood_group: str | None = None,
        medical_condition: str | None = None,
        urgency: str | None = None,
        status_filter: str | None = "open",
        date_from: date | None = None,
        date_to: date | None = None,
        sort_by: str = "created_at",
        sort_order: str = "desc",
        limit: int = 20,
        offset: int = 0,
    ) -> list[ReceiverBloodRequest]:
        query = BloodRequestService._build_filtered_query(
            receiver_db=receiver_db,
            search=search,
            blood_group=blood_group,
            medical_condition=medical_condition,
            urgency=urgency,
            status_filter=status_filter,
            date_from=date_from,
            date_to=date_to,
        )
        sorted_query = BloodRequestService._apply_sort(query, sort_by, sort_order)
        return sorted_query.offset(offset).limit(limit).all()

    @staticmethod
    def list_requests_paginated(
        receiver_db: Session,
        search: str | None = None,
        blood_group: str | None = None,
        medical_condition: str | None = None,
        urgency: str | None = None,
        status_filter: str | None = "all",
        date_from: date | None = None,
        date_to: date | None = None,
        sort_by: str = "created_at",
        sort_order: str = "desc",
        limit: int = 20,
        offset: int = 0,
    ) -> dict:
        query = BloodRequestService._build_filtered_query(
            receiver_db=receiver_db,
            search=search,
            blood_group=blood_group,
            medical_condition=medical_condition,
            urgency=urgency,
            status_filter=status_filter,
            date_from=date_from,
            date_to=date_to,
        )
        total = query.count()
        sorted_query = BloodRequestService._apply_sort(query, sort_by, sort_order)
        items = sorted_query.offset(offset).limit(limit).all()
        return {
            "total": total,
            "limit": limit,
            "offset": offset,
            "items": items,
        }

    @staticmethod
    def update_request(
        receiver_db: Session,
        request_id: int,
        current_user: User,
        payload: BloodRequestUpdate,
    ) -> ReceiverBloodRequest:
        req_obj = (
            receiver_db.query(ReceiverBloodRequest)
            .filter(ReceiverBloodRequest.id == request_id)
            .first()
        )
        if not req_obj:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Blood request not found.",
            )
        if req_obj.requester_id != current_user.id and current_user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to update this blood request.",
            )

        updates = payload.model_dump(exclude_unset=True)
        effective_needed_date = updates.get("needed_date", req_obj.needed_date)
        effective_status = updates.get("status", req_obj.status)
        if effective_status == "open" and effective_needed_date < dhaka_today():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Open blood request cannot have needed_date in the past.",
            )

        active_pledge_rows = (
            receiver_db.query(
                BloodRequestPledge.status, BloodRequestPledge.units_pledged
            )
            .filter(
                BloodRequestPledge.request_id == req_obj.id,
                BloodRequestPledge.status.in_(["pledged", "completed"]),
            )
            .all()
        )
        completed_units = sum(
            units
            for pledge_status, units in active_pledge_rows
            if pledge_status == "completed"
        )
        active_units = sum(units for _, units in active_pledge_rows)

        if "blood_group" in updates and updates["blood_group"] is not None:
            new_blood_group = str(updates["blood_group"]).strip().upper()
            if (
                new_blood_group != (req_obj.blood_group or "").upper()
                and active_pledge_rows
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot change blood_group while active or completed pledges exist for this request.",
                )

        effective_units_needed = updates.get("units_needed", req_obj.units_needed)
        if effective_units_needed is not None:
            if effective_units_needed < active_units:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"units_needed cannot be lower than active pledged and completed units ({active_units}).",
                )
            if completed_units > 0 and effective_units_needed <= completed_units and effective_status == "open":
                if updates.get("status") == "open":
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Cannot keep status as open when all needed units are already completed.",
                    )
                updates["status"] = "fulfilled"

        for field, value in updates.items():
            if value is None and field not in NULLABLE_REQUEST_FIELDS:
                continue
            if isinstance(value, str):
                value = value.strip()
            if field == "blood_group" and isinstance(value, str):
                value = value.upper()
            setattr(req_obj, field, value)

        receiver_db.add(req_obj)
        receiver_db.commit()
        receiver_db.refresh(req_obj)
        return req_obj

    @staticmethod
    def delete_request(
        receiver_db: Session,
        request_id: int,
        current_user: User,
    ) -> dict:
        req_obj = (
            receiver_db.query(ReceiverBloodRequest)
            .filter(ReceiverBloodRequest.id == request_id)
            .first()
        )
        if not req_obj:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Blood request not found.",
            )
        if req_obj.requester_id != current_user.id and current_user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to delete this blood request.",
            )

        receiver_db.delete(req_obj)
        receiver_db.commit()
        return {
            "message": "Blood request deleted successfully.",
            "deleted_request_id": request_id,
        }
