from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import html
import logging
import secrets
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Path, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, require_admin
from app.core.config import settings
from app.core.database import get_db
from app.core.donor_database import get_donor_db
from app.core.receiver_database import get_receiver_db
from app.core.security import verify_password
from app.models.admin_record import AdminRecord
from app.models.user import EmailChangeOTP, User
from app.schemas.user import (
    EmailChangeConfirmPayload,
    EmailChangeRequestPayload,
    EmailChangeRequestResponse,
    UserProfileUpdate,
    UserResponse,
)
from app.services.audit_service import AuditService
from app.services.donation_record_service import DonationRecordService
from app.services.notification_service import NotificationService
from app.services.user_service import UserService

router = APIRouter(prefix="/users", tags=["Users"])
logger = logging.getLogger(__name__)
EMAIL_OTP_TTL_MINUTES = 10
EMAIL_OTP_MAX_ATTEMPTS = 5


def _hash_email_otp(user_id: int, new_email: str, otp: str) -> str:
    payload = f"{user_id}:{new_email}:{otp}".encode("utf-8")
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"), payload, hashlib.sha256
    ).hexdigest()


@router.patch("/me", response_model=UserResponse)
def update_my_profile(
    payload: UserProfileUpdate,
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
    current_user: User = Depends(get_current_user),
):
    updated_user = UserService.update_user_profile(
        db=db,
        target_user=current_user,
        payload=payload,
        donor_db=donor_db,
        receiver_db=receiver_db,
    )
    return DonationRecordService.attach_donation_eligibility(updated_user)


@router.post(
    "/me/email-change/request",
    response_model=EmailChangeRequestResponse,
    status_code=status.HTTP_200_OK,
)
def request_email_change(
    payload: EmailChangeRequestPayload,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    normalized_email = payload.new_email.strip().lower()
    if normalized_email == current_user.email.strip().lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New email must be different from your current email.",
        )

    existing_user = (
        db.query(User.id)
        .filter(func.lower(User.email) == normalized_email, User.id != current_user.id)
        .first()
    )
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=EMAIL_OTP_TTL_MINUTES)

    db.query(EmailChangeOTP).filter(
        EmailChangeOTP.user_id == current_user.id
    ).delete(synchronize_session=False)
    db.add(
        EmailChangeOTP(
            user_id=current_user.id,
            new_email=normalized_email,
            otp_hash=_hash_email_otp(current_user.id, normalized_email, otp_code),
            attempts=0,
            expires_at=expires_at,
        )
    )
    db.commit()

    safe_name = html.escape(current_user.first_name)
    subject = "Verify Your New Email Address — LifeDrop"
    plain_body = (
        f"Hello {current_user.first_name},\n\n"
        f"Your 6-digit verification code to update your LifeDrop account email to {normalized_email} is:\n\n"
        f"{otp_code}\n\n"
        f"This code expires in {EMAIL_OTP_TTL_MINUTES} minutes. If you did not request this change, ignore this message."
    )
    html_body = (
        f"<p>Hello <strong>{safe_name}</strong>,</p>"
        f"<p>Use the 6-digit verification code below within <strong>{EMAIL_OTP_TTL_MINUTES} minutes</strong> "
        f"to confirm updating your LifeDrop email to <strong>{html.escape(normalized_email)}</strong>:</p>"
        f"<p style='font-size:24px;font-weight:700;letter-spacing:6px;background:#fef2f2;color:#b91c1c;"
        f"padding:12px 16px;border-radius:8px;display:inline-block;'>{otp_code}</p>"
        f"<p style='color:#64748b;font-size:12px;'>If you did not request this change, you can safely ignore this email.</p>"
    )
    try:
        background_tasks.add_task(
            NotificationService.send_email,
            normalized_email,
            subject,
            plain_body,
            html_body,
        )
    except Exception:  # noqa BLE001
        logger.exception(
            "Failed to queue email change OTP for user_id=%s", current_user.id
        )

    dev_otp = (
        otp_code
        if settings.ENVIRONMENT.lower() == "development" and settings.EXPOSE_DEV_TOKENS
        else None
    )
    return EmailChangeRequestResponse(
        message="A 6-digit verification code has been sent to your new email address.",
        pending_email=normalized_email,
        expires_in_minutes=EMAIL_OTP_TTL_MINUTES,
        dev_otp=dev_otp,
    )


@router.post(
    "/me/email-change/confirm",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
)
def confirm_email_change(
    payload: EmailChangeConfirmPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    normalized_email = payload.new_email.strip().lower()
    otp_record = (
        db.query(EmailChangeOTP)
        .filter(
            EmailChangeOTP.user_id == current_user.id,
            EmailChangeOTP.new_email == normalized_email,
        )
        .order_by(EmailChangeOTP.created_at.desc(), EmailChangeOTP.id.desc())
        .first()
    )
    if not otp_record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No pending verification request found for this email address.",
        )

    expires_at = otp_record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) > expires_at:
        db.delete(otp_record)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired. Please request a new code.",
        )

    if otp_record.attempts >= EMAIL_OTP_MAX_ATTEMPTS:
        db.delete(otp_record)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Too many failed verification attempts. Please request a new code.",
        )

    expected_hash = _hash_email_otp(current_user.id, normalized_email, payload.otp)
    if not hmac.compare_digest(otp_record.otp_hash, expected_hash):
        otp_record.attempts += 1
        db.add(otp_record)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid 6-digit verification code.",
        )

    existing_user = (
        db.query(User.id)
        .filter(func.lower(User.email) == normalized_email, User.id != current_user.id)
        .first()
    )
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    prev_email = current_user.email
    current_user.email = normalized_email
    current_user.token_version = (current_user.token_version or 0) + 1
    db.add(current_user)

    admin_rec = (
        db.query(AdminRecord).filter(AdminRecord.user_id == current_user.id).first()
    )
    if admin_rec:
        admin_rec.email = normalized_email
        db.add(admin_rec)

    db.query(EmailChangeOTP).filter(
        EmailChangeOTP.user_id == current_user.id
    ).delete(synchronize_session=False)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    db.refresh(current_user)
    AuditService.log_action(
        db=db,
        action="USER_EMAIL_UPDATED",
        target_type="user",
        target_id=current_user.id,
        details=f"old_email={prev_email}, new_email={normalized_email}",
        actor=current_user,
    )
    return DonationRecordService.attach_donation_eligibility(current_user)


@router.delete("/{user_id}", status_code=status.HTTP_200_OK)
def delete_user(
    user_id: int = Path(..., ge=1, le=9223372036854775807),
    db: Session = Depends(get_db),
    donor_db: Session = Depends(get_donor_db),
    receiver_db: Session = Depends(get_receiver_db),
    admin_user: User = Depends(require_admin),
):
    result = UserService.delete_user_permanently(
        db=db,
        user_id=user_id,
        admin_user=admin_user,
        donor_db=donor_db,
        receiver_db=receiver_db,
    )
    AuditService.log_action(
        db=db,
        action="USER_PERMANENTLY_DELETED",
        target_type="user",
        target_id=user_id,
        details="Deleted user and related admin, donor, and receiver records",
        actor=admin_user,
    )
    return result
