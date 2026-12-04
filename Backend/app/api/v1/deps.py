from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.donor_database import get_donor_db
from app.core.security import decode_token
from app.models.audit_log import RevokedToken
from app.models.donor_profile import DonorProfile
from app.models.user import User
from app.services.donor_service import DonorService

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_PREFIX}/auth/login")
oauth2_scheme_optional = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_PREFIX}/auth/login",
    auto_error=False,
)


def normalize_blood_group_query(bg: str | None) -> str | None:
    if not bg:
        return None
    cleaned = bg.strip().upper()
    if cleaned in {"A", "B", "AB", "O"}:
        cleaned = f"{cleaned}+"
    return cleaned


def parse_token_subject_id(sub: object) -> int | None:
    if sub is None or isinstance(sub, bool):
        return None
    if isinstance(sub, int):
        return sub if sub > 0 else None
    if not isinstance(sub, str):
        return None
    clean = sub.strip()
    if not (clean.isascii() and clean.isdigit()):
        return None
    try:
        parsed = int(clean)
    except (ValueError, TypeError):
        return None
    return parsed if parsed > 0 else None


def _resolve_user_from_access_token(token: str, db: Session) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    payload = decode_token(token, expected_type="access")
    if not payload:
        raise credentials_exception

    user_id = parse_token_subject_id(payload.get("sub"))
    jti = payload.get("jti")
    if user_id is None or not jti:
        raise credentials_exception

    is_revoked = (
        db.query(RevokedToken.id).filter(RevokedToken.jti == jti).first() is not None
    )
    if is_revoked:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has been revoked",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user or not user.is_active:
        raise credentials_exception
    if payload.get("tv") != user.token_version:
        raise credentials_exception
    return user


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    return _resolve_user_from_access_token(token, db)


def get_optional_current_user(
    token: str | None = Depends(oauth2_scheme_optional),
    db: Session = Depends(get_db),
) -> User | None:
    if not token:
        return None
    try:
        return _resolve_user_from_access_token(token, db)
    except HTTPException:
        return None


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required",
        )
    return current_user


def require_verified_donor(
    current_user: User = Depends(get_current_user),
    donor_db: Session = Depends(get_donor_db),
) -> DonorProfile:
    profile = DonorService.get_verified_donor_profile(donor_db, current_user.id)
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must apply to become a donor and wait for admin approval first.",
        )
    return profile
