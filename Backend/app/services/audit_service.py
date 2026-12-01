from typing import Optional
from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog
from app.models.user import User


class AuditService:
    @staticmethod
    def log_action(
        db: Session,
        action: str,
        target_type: str,
        target_id: Optional[str] = None,
        details: Optional[str] = None,
        actor: Optional[User] = None,
    ) -> AuditLog:
        entry = AuditLog(
            actor_user_id=actor.id if actor else None,
            actor_role=actor.role if actor else "system",
            action=action,
            target_type=target_type,
            target_id=str(target_id) if target_id is not None else None,
            details=details,
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
        return entry
