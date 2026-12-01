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


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    payload = decode_token(token, expected_type="access")
    if not payload:
        raise credentials_exception

    sub = payload.get("sub")
    jti = payload.get("jti")
    if sub is None or not jti:
        raise credentials_exception

    try:
        user_id = int(sub)
    except ValueError:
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
    return user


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
