from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
)
from app.models.user import User
from app.schemas.user import UserRegister


class AuthService:
    @staticmethod
    def register(db: Session, payload: UserRegister) -> User:
        clean_email = payload.email.lower().strip()
        clean_username = payload.username.strip()
        clean_phone = payload.phone.strip()

        existing = (
            db.query(User)
            .filter(
                or_(
                    User.email == clean_email,
                    User.username == clean_username,
                    User.phone == clean_phone,
                )
            )
            .first()
        )
        if existing:
            if existing.email == clean_email:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Email already registered",
                )
            if existing.username == clean_username:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Username already taken",
                )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Phone already registered",
            )

        user = User(
            first_name=payload.first_name.strip(),
            last_name=payload.last_name.strip(),
            username=clean_username,
            email=clean_email,
            phone=clean_phone,
            password_hash=hash_password(payload.password),
            blood_group=payload.blood_group.strip().upper(),
            present_address=payload.present_address.strip(),
            permanent_address=payload.permanent_address.strip(),
        )
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="User with this email, username, or phone already exists",
            )
        db.refresh(user)
        return user

    @staticmethod
    def login(db: Session, identifier: str, password: str) -> dict:
        clean_id = identifier.strip()
        user = (
            db.query(User)
            .filter(or_(User.username == clean_id, User.email == clean_id.lower()))
            .first()
        )
        if not user or not verify_password(password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials"
            )
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="User is inactive"
            )

        return {
            "access_token": create_access_token(
                {"sub": str(user.id), "tv": user.token_version}
            ),
            "refresh_token": create_refresh_token(
                {"sub": str(user.id), "tv": user.token_version}
            ),
            "token_type": "bearer",
        }

    @staticmethod
    def create_password_reset_token(
        db: Session, email: str
    ) -> Optional[tuple[User, str]]:
        clean_email = email.lower().strip()
        user = (
            db.query(User)
            .filter(User.email == clean_email, User.is_active.is_(True))
            .first()
        )
        if not user:
            return None

        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        user.reset_token_hash = token_hash
        user.reset_token_expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)

        db.add(user)
        db.commit()
        db.refresh(user)
        return user, raw_token

    @staticmethod
    def reset_password(db: Session, raw_token: str, new_password: str) -> None:
        token_hash = hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()
        user = (
            db.query(User)
            .filter(
                User.reset_token_hash == token_hash,
                User.is_active.is_(True),
            )
            .first()
        )
        if not user or not user.reset_token_expires_at:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or expired password reset token.",
            )

        expires_at = user.reset_token_expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)

        if datetime.now(timezone.utc) > expires_at:
            user.reset_token_hash = None
            user.reset_token_expires_at = None
            db.add(user)
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Password reset token has expired.",
            )

        user.password_hash = hash_password(new_password)
        user.reset_token_hash = None
        user.reset_token_expires_at = None
        user.token_version = (user.token_version or 1) + 1
        db.add(user)
        db.commit()
