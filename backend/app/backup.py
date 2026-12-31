"""Sao lưu / phục hồi dữ liệu dạng JSON (toàn bộ bảng) + thư mục tệp local.

Dùng: app.backup.dump_database(db, out_dir) / restore_database(db, in_dir), hoặc CLI scripts/backup.py.
Không thay thế pg_dump/PITR cho production — phù hợp backup logic nghiệp vụ, di chuyển dữ liệu, môi trường nhỏ.
"""
import json
import shutil
from datetime import datetime
from pathlib import Path

from sqlalchemy import inspect as sa_inspect
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from . import models
from .config import settings

MODELS_IN_ORDER = [
    models.Port,
    models.Operation,
    models.Risk,
    models.QueueShipment,
    models.CutOffDeadline,
    models.Shipment,
    models.Contact,
    models.Carrier,
    models.Claim,
    models.DebitNote,
    models.Workflow,
    models.WorkflowRun,
    models.EmailIntake,
    models.VisionFeed,
    models.ShipmentTask,
    models.ShipmentApproval,
    models.ShipmentDocument,
    models.AuditLog,
    models.RateCard,
    models.Notification,
    models.User,
    models.WorkflowEventOutbox,
    models.IdempotencyKey,
]


def _column_keys(model) -> set[str]:
    """Tên thuộc tính ORM (khác tên cột khi map alias, vd Claim.desc ↔ cột description)."""
    return {attr.key for attr in sa_inspect(model).mapper.column_attrs}


def _serialize(obj) -> dict:
    return {attr.key: getattr(obj, attr.key) for attr in sa_inspect(obj).mapper.column_attrs}


def dump_database(db: Session, out_dir: str | Path) -> dict:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    tables: dict[str, list[dict]] = {}
    for model in MODELS_IN_ORDER:
        rows = db.scalars(select(model)).all()
        tables[model.__tablename__] = [_serialize(row) for row in rows]
    payload = {
        "version": 1,
        "exported_at": datetime.now().isoformat(timespec="seconds"),
        "tables": tables,
    }
    (out / "db.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    storage_copied = False
    if settings.storage_backend == "local":
        src = Path(settings.storage_dir)
        if src.exists():
            shutil.copytree(src, out / "storage", dirs_exist_ok=True)
            storage_copied = True
    return {"out": str(out), "counts": {k: len(v) for k, v in tables.items()}, "storage_copied": storage_copied}


def restore_database(db: Session, in_dir: str | Path) -> dict:
    src = Path(in_dir)
    payload = json.loads((src / "db.json").read_text(encoding="utf-8"))
    tables = payload.get("tables", {})

    # Xoá theo thứ tự ngược để không vi phạm khoá ngoại
    for model in reversed(MODELS_IN_ORDER):
        db.execute(model.__table__.delete())
    db.flush()

    counts: dict[str, int] = {}
    for model in MODELS_IN_ORDER:
        rows = tables.get(model.__tablename__, [])
        cols = _column_keys(model)
        if rows:
            db.add_all([model(**{k: v for k, v in row.items() if k in cols}) for row in rows])
            # Flush theo từng bảng để FK (vd claims.shipment_id → shipments, task → shipment) có bản ghi đích trên PostgreSQL
            db.flush()
        counts[model.__tablename__] = len(rows)
    db.flush()

    # PostgreSQL: audit_logs.id là INTEGER autoincrement — cập nhật sequence sau khi insert id thủ công
    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "postgresql" and "audit_logs" in tables:
        db.execute(
            text(
                "SELECT setval(pg_get_serial_sequence('audit_logs','id'), "
                "COALESCE((SELECT MAX(id) FROM audit_logs), 1))"
            )
        )
    if bind is not None and bind.dialect.name == "postgresql" and "workflow_event_outbox" in tables:
        db.execute(
            text(
                "SELECT setval(pg_get_serial_sequence('workflow_event_outbox','id'), "
                "COALESCE((SELECT MAX(id) FROM workflow_event_outbox), 1))"
            )
        )
    db.commit()

    storage_restored = False
    backup_storage = src / "storage"
    if backup_storage.exists() and settings.storage_backend == "local":
        dest = Path(settings.storage_dir)
        dest.mkdir(parents=True, exist_ok=True)
        shutil.copytree(backup_storage, dest, dirs_exist_ok=True)
        storage_restored = True
    return {"in": str(src), "counts": counts, "storage_restored": storage_restored}


def create_backup(db: Session, out_root: str | Path | None = None, retain: int | None = None) -> dict:
    """Tạo backup mới có timestamp và dọn bản cũ theo retention."""
    root = Path(out_root if out_root is not None else settings.backup_dir)
    root.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    target = root / f"backup-{stamp}"
    suffix = 1
    while target.exists():
        target = root / f"backup-{stamp}-{suffix}"
        suffix += 1
    result = dump_database(db, target)
    keep = max(1, int(retain if retain is not None else settings.backup_retain or 10))
    backups = sorted(
        [p for p in root.iterdir() if p.is_dir() and p.name.startswith("backup-")],
        key=lambda p: p.name,
        reverse=True,
    )
    pruned: list[str] = []
    for old in backups[keep:]:
        try:
            shutil.rmtree(old)
            pruned.append(old.name)
        except OSError:
            pass
    result["pruned"] = pruned
    return result
