"""Phân quyền theo phạm vi dữ liệu (P0).

Ma trận:
- admin: toàn quyền, mọi mảng/dữ liệu/field.
- staff: chỉ thấy/sửa lô thuộc phạm vi của mình — owner trùng tên hiển thị, mảng nằm trong
  `users.ops_ids`, hoặc được assignee của task / người yêu cầu approval trên lô.
  Staff không được đổi `owner`/`ops_id` của lô, không được tạo lô ngoài mảng được gán hoặc
  gán owner cho người khác; không được xoá/khôi phục/duyệt (các quyền admin hiện có giữ nguyên).
  Audit/trash/workflow run chỉ thấy dữ liệu lô trong phạm vi; operations chỉ thấy mảng được gán.
"""
from fastapi import HTTPException
from sqlalchemy import and_, exists, false, func, or_, select
from sqlalchemy.orm import Session

from . import models

STAFF_ADMIN_ONLY_SHIPMENT_FIELDS = {"ops_id", "owner"}


def _norm(value: str | None) -> str:
    return (value or "").strip().casefold()


def parse_ops_ids(raw) -> list[str]:
    if raw is None:
        return []
    if isinstance(raw, (list, tuple, set)):
        items = [str(x) for x in raw]
    else:
        items = str(raw).replace(";", ",").split(",")
    out: list[str] = []
    for item in items:
        value = item.strip()
        if value and value not in out:
            out.append(value)
    return out


def is_admin(user) -> bool:
    return getattr(user, "role", "") == "admin"


def user_ops_ids(user) -> list[str]:
    return parse_ops_ids(getattr(user, "ops_ids", None))


def can_access_op(user, ops_id: str) -> bool:
    return is_admin(user) or ops_id in user_ops_ids(user)


def shipment_scope_clause(user, *, include_deleted: bool = False):
    """Điều kiện SQL phạm vi lô hàng cho staff; None nghĩa là admin không giới hạn."""
    if is_admin(user):
        return None
    name = _norm(getattr(user, "name", ""))
    conds = []
    if name:
        conds.append(func.lower(func.trim(models.Shipment.owner)) == name)
        conds.append(
            exists(
                select(1).where(
                    models.ShipmentTask.shipment_id == models.Shipment.id,
                    func.lower(func.trim(models.ShipmentTask.assignee)) == name,
                )
            )
        )
        conds.append(
            exists(
                select(1).where(
                    models.ShipmentApproval.shipment_id == models.Shipment.id,
                    func.lower(func.trim(models.ShipmentApproval.requested_by)) == name,
                )
            )
        )
    ops = user_ops_ids(user)
    if ops:
        conds.append(models.Shipment.ops_id.in_(ops))
    return or_(*conds) if conds else false()


def can_access_shipment(db: Session, user, ship: models.Shipment) -> bool:
    if ship is None:
        return False
    if is_admin(user):
        return True
    name = _norm(getattr(user, "name", ""))
    if name and _norm(ship.owner) == name:
        return True
    if ship.ops_id in user_ops_ids(user):
        return True
    if name:
        task_id = db.scalar(
            select(models.ShipmentTask.id)
            .where(
                models.ShipmentTask.shipment_id == ship.id,
                func.lower(func.trim(models.ShipmentTask.assignee)) == name,
            )
            .limit(1)
        )
        if task_id:
            return True
        approval_id = db.scalar(
            select(models.ShipmentApproval.id)
            .where(
                models.ShipmentApproval.shipment_id == ship.id,
                func.lower(func.trim(models.ShipmentApproval.requested_by)) == name,
            )
            .limit(1)
        )
        if approval_id:
            return True
    return False


def shipment_ids_subquery(user, *, include_deleted: bool = False):
    stmt = select(models.Shipment.id)
    clause = shipment_scope_clause(user, include_deleted=include_deleted)
    if clause is not None:
        stmt = stmt.where(clause)
    return stmt


def check_shipment_create(user, payload) -> None:
    if is_admin(user):
        return
    if not can_access_op(user, payload.ops_id):
        raise HTTPException(403, "Nhân viên chỉ được tạo lô trong mảng vận hành được phân công.")
    if _norm(payload.owner) != _norm(getattr(user, "name", "")):
        raise HTTPException(403, "Nhân viên chỉ được tạo lô với người phụ trách là chính mình.")


def check_shipment_update(user, data: dict) -> None:
    if is_admin(user):
        return
    forbidden = sorted(set(data) & STAFF_ADMIN_ONLY_SHIPMENT_FIELDS)
    if forbidden:
        raise HTTPException(403, f"Nhân viên không được thay đổi trường: {', '.join(forbidden)}.")


def workflow_run_scope_clause(user):
    if is_admin(user):
        return None
    return or_(
        models.WorkflowRun.entity_type != "shipment",
        models.WorkflowRun.entity_id.in_(shipment_ids_subquery(user, include_deleted=True)),
    )


def audit_scope_clause(user):
    if is_admin(user):
        return None
    claim_ids = select(models.Claim.id).where(
        models.Claim.shipment_id.in_(shipment_ids_subquery(user, include_deleted=True))
    )
    return or_(
        and_(
            models.AuditLog.entity_type == "shipment",
            models.AuditLog.entity_id.in_(shipment_ids_subquery(user, include_deleted=True)),
        ),
        and_(
            models.AuditLog.entity_type == "claim",
            models.AuditLog.entity_id.in_(claim_ids),
        ),
    )


def cutoff_scope_clause(user):
    if is_admin(user):
        return None
    conds = []
    ops = user_ops_ids(user)
    if ops:
        conds.append(models.CutOffDeadline.ops_id.in_(ops))
    conds.append(
        models.CutOffDeadline.shipment_id.in_(shipment_ids_subquery(user, include_deleted=True))
    )
    return or_(*conds)


def can_access_cutoff(db: Session, user, cutoff: models.CutOffDeadline) -> bool:
    if is_admin(user):
        return True
    if cutoff.ops_id in user_ops_ids(user):
        return True
    ship = db.get(models.Shipment, cutoff.shipment_id) if cutoff.shipment_id else None
    return bool(ship and can_access_shipment(db, user, ship))
