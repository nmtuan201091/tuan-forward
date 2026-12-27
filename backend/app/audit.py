"""Ghi audit log dùng chung cho API và workflow engine."""
from datetime import datetime

from sqlalchemy.orm import Session

from . import models


def log_audit(
    db: Session,
    user,
    action: str,
    entity_type: str,
    entity_id: str,
    detail: dict | None = None,
) -> None:
    db.add(
        models.AuditLog(
            time=datetime.now().strftime("%d/%m/%Y %H:%M"),
            user_name=getattr(user, "name", "Hệ thống"),
            user_role=getattr(user, "role", "admin"),
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            detail=detail or {},
        )
    )
