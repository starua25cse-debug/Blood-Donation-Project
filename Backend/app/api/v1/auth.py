from datetime import datetime, timezone
import html
from typing import Optional
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, oauth2_scheme, parse_token_subject_id
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
)
from app.models.audit_log import RevokedToken
from app.models.user import User
from app.schemas.auth import TokenResponse
from app.schemas.user import (
    ForgotPasswordRequest,
    ResetPasswordRequest,
    UserRegister,
    UserResponse,
)
from app.services.auth_service import AuthService
from app.services.donation_record_service import DonationRecordService
from app.services.notification_service import NotificationService

router = APIRouter(prefix="/auth", tags=["Auth"])


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None


def _prune_expired_revoked_tokens(db: Session) -> None:
    now = datetime.now(timezone.utc)
    db.query(RevokedToken).filter(RevokedToken.expires_at < now).delete(
        synchronize_session=False
    )


def _revoke_token_payload(db: Session, payload: Optional[dict]) -> None:
    if not payload:
        return
    jti = payload.get("jti")
    exp = payload.get("exp")
    if not jti or not exp:
        return
    exists = db.query(RevokedToken.id).filter(RevokedToken.jti == jti).first()
    if not exists:
        expires_at = datetime.fromtimestamp(exp, tz=timezone.utc)
        db.add(RevokedToken(jti=jti, expires_at=expires_at))


@router.post("/register", response_model=UserResponse, status_code=201)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    user = AuthService.register(db, payload)
    return DonationRecordService.attach_donation_eligibility(user)


@router.post("/login", response_model=TokenResponse)
def login(
    form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)
):
    return AuthService.login(db, form_data.username, form_data.password)


@router.post("/refresh", response_model=TokenResponse)
def refresh_tokens(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    decoded = decode_token(payload.refresh_token, expected_type="refresh")
    user_id = parse_token_subject_id(decoded.get("sub")) if decoded else None
    if not decoded or user_id is None or not decoded.get("jti"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    is_revoked = (
        db.query(RevokedToken.id).filter(RevokedToken.jti == decoded["jti"]).first()
        is not None
    )
    if is_revoked:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has been revoked",
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User inactive or not found",
        )
    if decoded.get("tv") != user.token_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token is no longer valid",
        )

    _prune_expired_revoked_tokens(db)
    _revoke_token_payload(db, decoded)
    db.commit()

    return {
        "access_token": create_access_token(
            {"sub": str(user.id), "tv": user.token_version}
        ),
        "refresh_token": create_refresh_token(
            {"sub": str(user.id), "tv": user.token_version}
        ),
        "token_type": "bearer",
    }


@router.post("/logout")
def logout(
    payload: Optional[LogoutRequest] = None,
    access_token: str = Depends(oauth2_scheme),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    access_decoded = decode_token(access_token, expected_type="access")
    _revoke_token_payload(db, access_decoded)

    if payload and payload.refresh_token:
        refresh_decoded = decode_token(payload.refresh_token, expected_type="refresh")
        if refresh_decoded:
            refresh_user_id = parse_token_subject_id(refresh_decoded.get("sub"))
            if refresh_user_id != _current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Refresh token does not belong to the current user",
                )
            _revoke_token_payload(db, refresh_decoded)

    _prune_expired_revoked_tokens(db)
    db.commit()
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return DonationRecordService.attach_donation_eligibility(current_user)


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    result = AuthService.create_password_reset_token(db, payload.email)
    if result:
        user, raw_token = result
        subject = "Password Reset Request — Blood Donation Platform"
        plain_body = (
            f"Hello {user.first_name},\n\n"
            f"Use the token below within 30 minutes to reset your password:\n"
            f"{raw_token}\n\n"
            f"If you did not request this, please ignore this email."
        )
        safe_first_name = html.escape(user.first_name)
        html_body = (
            f"<p>Hello <strong>{safe_first_name}</strong>,</p>"
            f"<p>Use the token below within <strong>30 minutes</strong> to reset your password:</p>"
            f"<pre style='background:#f1f5f9;padding:12px;border-radius:6px;'>{raw_token}</pre>"
        )
        background_tasks.add_task(
            NotificationService.send_email,
            user.email,
            subject,
            plain_body,
            html_body,
        )

    response = {
        "message": "If an active account exists with that email, a password reset token has been sent."
    }
    if (
        result
        and settings.ENVIRONMENT.lower() == "development"
        and settings.EXPOSE_DEV_TOKENS
    ):
        response["dev_reset_token"] = result[1]
    return response


@router.post("/reset-password")
def reset_password(
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    AuthService.reset_password(db, payload.token, payload.new_password)
    return {"message": "Password has been reset successfully. You can now log in."}
