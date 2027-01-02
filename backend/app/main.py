import asyncio
import csv
import hashlib
import io
import json
import logging
import re
import secrets
import time
import uuid
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Literal
from urllib.parse import quote

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import String, cast, delete, func, inspect, or_, select, text
from sqlalchemy.orm import Session, selectinload

from . import auth, backup, customs, document_ingest, gmail, hs_catalog, idempotency, models, ocr, quotes as quote_svc, rag, rbac, realtime, route_docs, schemas, storage, tracking, workflow_engine
from .audit import log_audit
from .middleware import install_middlewares
from .config import settings
from .database import Base, SessionLocal, engine, get_db
from .passwords import hash_password
from .seed import STAGE_DEFS, ensure_default_ports, ensure_default_users, ensure_workflow_defs, seed_if_empty


logger = logging.getLogger("logiai.workflow")
STARTED_MONOTONIC = time.monotonic()


def _ensure_sqlite_columns(target_engine=None) -> None:
    """SQLite dev: bổ sung cột mới cho DB tạo bằng create_all từ phiên bản cũ (không cần Alembic).
    PostgreSQL vẫn bắt buộc chạy `alembic upgrade head`."""
    target = target_engine or engine
    if target.dialect.name != "sqlite":
        return
    insp = inspect(target)
    if not insp.has_table("workflows"):
        return
    additions = {
        "workflows": {"event": "VARCHAR(60) NOT NULL DEFAULT 'manual'", "steps": "JSON NOT NULL DEFAULT '[]'"},
        "shipment_documents": {"ocr_provider": "VARCHAR(30) NOT NULL DEFAULT 'mock'"},
        "workflow_runs": {"created_epoch": "FLOAT NOT NULL DEFAULT 0"},
        "users": {
            "employee_code": "VARCHAR(50) NOT NULL DEFAULT ''",
            "department": "VARCHAR(100) NOT NULL DEFAULT ''",
            "ops_ids": "VARCHAR(200) NOT NULL DEFAULT ''",
        },
        "chat_messages": {"attachment_id": "VARCHAR(50) NOT NULL DEFAULT ''"},
    }
    with target.begin() as conn:
        for table, cols in additions.items():
            if not insp.has_table(table):
                continue
            existing = {c["name"] for c in inspect(conn).get_columns(table)}
            for col, ddl in cols.items():
                if col not in existing:
                    conn.exec_driver_sql(f'ALTER TABLE "{table}" ADD COLUMN "{col}" {ddl}')


def _ingest_upload_sync(ship_id: str, original_name: str, content_type: str, data: bytes, kind, user, category=None) -> str:
    """Lưu tài liệu + OCR + audit + ghi outbox workflow trong worker thread (session riêng)."""
    with SessionLocal() as db:
        ship = db.get(models.Shipment, ship_id)
        if ship is None or ship.deleted_at is not None or not rbac.can_access_shipment(db, user, ship):
            raise LookupError("Không tìm thấy lô hàng.")
        if ship.stage == "closed":
            raise HTTPException(409, f"Lô {ship.id} đã đóng — không thể upload tài liệu.")
        doc = document_ingest.create_shipment_document(db, ship, original_name, content_type, data, user, kind=kind, category=category)
        storage_key = doc.storage_key
        workflow_engine.queue_event(
            db,
            "document.uploaded",
            "shipment",
            ship.id,
            {"shipmentId": ship.id, "customer": ship.customer, "owner": ship.owner, "documentId": doc.id},
            actor=user,
        )
        try:
            db.commit()
        except Exception:
            db.rollback()
            # Metadata không ghi được → dọn object vừa lưu để không tạo tệp mồ côi
            try:
                storage.delete_object(storage_key)
            except Exception:  # noqa: BLE001
                logger.exception("Không xoá được tệp sau khi commit tài liệu lỗi: %s", storage_key)
            raise
        db.refresh(doc)
        doc_id = doc.id
    with SessionLocal() as db:
        try:
            workflow_engine.dispatch_outbox(db)
        except Exception:  # noqa: BLE001
            logger.exception("Outbox dispatch sau upload lỗi")
    return doc_id


def _stream_user_still_valid(user: auth.CurrentUser) -> bool:
    """Kiểm tra lại quyền/phiên cho SSE stream dài hạn (token OIDC hết hạn / user bị khoá, đổi vai trò)."""
    if user.mode == "oidc":
        return not (user.expires_at and time.time() >= user.expires_at)
    if user.user_id:
        with SessionLocal() as db:
            row = db.get(models.User, user.user_id)
        return row is not None and bool(row.active) and row.role == user.role
    return True


def _email_poll_once(provider: str) -> None:
    with SessionLocal() as db:
        with gmail.use_provider(provider):
            try:
                gmail.sync_inbox(db)
            except (gmail.GmailNotConfigured, gmail.GmailAuthBlocked):
                return
            except Exception:  # noqa: BLE001
                logger.exception("%s poll lỗi", provider)


def _gmail_poll_once() -> None:
    _email_poll_once("gmail")


async def _email_poll_loop(provider: str, seconds: int) -> None:
    interval = max(10, int(seconds or 10))
    while True:
        await asyncio.sleep(interval)
        try:
            await asyncio.to_thread(_email_poll_once, provider)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            logger.exception("%s poll loop lỗi", provider)


async def _gmail_poll_loop() -> None:
    await _email_poll_loop("gmail", int(settings.gmail_poll_seconds or 0))


def _workflow_scheduler_once() -> None:
    ids = settings.workflow_scheduler_id_list
    if not ids:
        return
    with SessionLocal() as db:
        try:
            workflow_engine.run_scheduled_workflows(db, ids)
        except Exception:  # noqa: BLE001
            logger.exception("Workflow scheduler lỗi")


async def _workflow_scheduler_loop() -> None:
    interval = max(30, int(settings.workflow_scheduler_seconds or 0))
    while True:
        await asyncio.sleep(interval)
        try:
            await asyncio.to_thread(_workflow_scheduler_once)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            logger.exception("Workflow scheduler loop lỗi")


def _outbox_dispatch_once() -> None:
    with SessionLocal() as db:
        try:
            workflow_engine.dispatch_outbox(db)
        except Exception:  # noqa: BLE001
            logger.exception("Outbox dispatch lỗi")


async def _outbox_dispatch_loop() -> None:
    interval = max(5, int(settings.outbox_dispatch_seconds or 0))
    while True:
        await asyncio.sleep(interval)
        try:
            await asyncio.to_thread(_outbox_dispatch_once)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            logger.exception("Outbox dispatch loop lỗi")


def _backup_once() -> None:
    with SessionLocal() as db:
        try:
            result = backup.create_backup(db)
            logger.info("Backup hoàn tất: %s", result.get("out"))
        except Exception:  # noqa: BLE001
            logger.exception("Backup định kỳ lỗi")


async def _backup_loop() -> None:
    interval = max(60, int(settings.backup_interval_seconds or 0))
    while True:
        await asyncio.sleep(interval)
        try:
            await asyncio.to_thread(_backup_once)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            logger.exception("Backup loop lỗi")


def _dispatch_outbox(db: Session) -> None:
    try:
        workflow_engine.dispatch_outbox(db)
    except Exception:  # noqa: BLE001
        logger.exception("Outbox dispatch sau request lỗi")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.validate_runtime_config()
    if settings.should_auto_create_tables:
        Base.metadata.create_all(bind=engine)
    elif not inspect(engine).has_table("operations"):
        raise RuntimeError(
            "Database chưa có schema. Hãy chạy `alembic upgrade head` trước khi khởi động API "
            "(hoặc đặt AUTO_CREATE_TABLES=true nếu muốn tạo bảng tự động trong môi trường dev)."
        )
    _ensure_sqlite_columns()
    with SessionLocal() as db:
        if settings.should_seed_sample_data:
            seed_if_empty(db)
            ensure_default_users(db)
        ensure_default_ports(db)
        ensure_workflow_defs(db)
        quote_svc.seed_fx_rates(db)
        try:
            workflow_engine.recover_outbox(db)
            workflow_engine.dispatch_outbox(db)
        except Exception:  # noqa: BLE001
            logger.exception("Outbox dispatch lúc startup lỗi")
    poller: asyncio.Task | None = None
    outlook_poller: asyncio.Task | None = None
    scheduler: asyncio.Task | None = None
    outbox_task: asyncio.Task | None = None
    backup_task: asyncio.Task | None = None
    redis_handle = None
    if int(settings.gmail_poll_seconds or 0) > 0 and gmail.provider_configured("gmail") and not gmail.provider_blocked("gmail"):
        poller = asyncio.create_task(_email_poll_loop("gmail", int(settings.gmail_poll_seconds or 0)))
    if int(settings.outlook_poll_seconds or 0) > 0 and gmail.provider_configured("outlook") and not gmail.provider_blocked("outlook"):
        outlook_poller = asyncio.create_task(_email_poll_loop("outlook", int(settings.outlook_poll_seconds or 0)))
    if int(settings.workflow_scheduler_seconds or 0) > 0:
        scheduler = asyncio.create_task(_workflow_scheduler_loop())
    if int(settings.outbox_dispatch_seconds or 0) > 0:
        outbox_task = asyncio.create_task(_outbox_dispatch_loop())
    if int(settings.backup_interval_seconds or 0) > 0:
        backup_task = asyncio.create_task(_backup_loop())
    if (settings.redis_url or "").strip():
        redis_handle = realtime.start_redis_listener()
    try:
        yield
    finally:
        realtime.stop_redis_listener(redis_handle)
        for task in (poller, outlook_poller, scheduler, outbox_task, backup_task):
            if task is not None:
                task.cancel()
                with suppress(asyncio.CancelledError):
                    await task


_docs_enabled = (not settings.is_production) or bool(settings.enable_api_docs)
app = FastAPI(
    title="TunForwarder API",
    version="0.3.0",
    lifespan=lifespan,
    docs_url="/docs" if _docs_enabled else None,
    redoc_url="/redoc" if _docs_enabled else None,
    openapi_url="/openapi.json" if _docs_enabled else None,
)
# Middleware vận hành (log JSON + request id + security headers + rate limit) — đăng ký trước
# để CORS (đăng ký sau, nằm ngoài cùng) vẫn gắn header cho cả response 429.
install_middlewares(app)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


# ---------------- Helpers ----------------


def today() -> str:
    return datetime.now().strftime("%d/%m/%Y")


def money_vnd(value) -> str:
    try:
        return f"{float(value):,.0f}".replace(",", ".") + " ₫"
    except (TypeError, ValueError):
        return "0 ₫"


def now_stamp() -> str:
    return datetime.now().strftime("%d/%m/%Y %H:%M")


def get_op(db: Session, ops_id: str, user=None) -> models.Operation:
    op = db.get(models.Operation, ops_id)
    if op is None:
        raise HTTPException(404, "Không tìm thấy mảng vận hành.")
    if user is not None and not rbac.can_access_op(user, ops_id):
        raise HTTPException(404, "Không tìm thấy mảng vận hành.")
    return op


def get_ship(db: Session, ship_id: str, user=None, include_deleted: bool = False) -> models.Shipment:
    ship = db.get(models.Shipment, ship_id)
    if ship is None or (not include_deleted and ship.deleted_at is not None):
        raise HTTPException(404, "Không tìm thấy lô hàng.")
    if user is not None and not rbac.can_access_shipment(db, user, ship):
        raise HTTPException(404, "Không tìm thấy lô hàng.")
    return ship


STAGE_ORDER: list[str] = [str(s["id"]) for s in STAGE_DEFS]


def _ship_locked(db: Session, ship_id: str, user=None) -> models.Shipment:
    ship = db.scalars(
        select(models.Shipment).where(models.Shipment.id == ship_id).with_for_update()
    ).first()
    if ship is None or ship.deleted_at is not None:
        raise HTTPException(404, "Không tìm thấy lô hàng.")
    if user is not None and not rbac.can_access_shipment(db, user, ship):
        raise HTTPException(404, "Không tìm thấy lô hàng.")
    return ship


def _ensure_ship_mutable(ship: models.Shipment, action: str = "cập nhật dữ liệu") -> None:
    if ship.stage == "closed":
        raise HTTPException(409, f"Lô {ship.id} đã đóng — không thể {action}. Hãy mở lại lô trước (Quản trị, kèm lý do).")


def _next_stage(stage: str) -> str | None:
    try:
        idx = STAGE_ORDER.index(stage)
    except ValueError:
        return None
    return STAGE_ORDER[idx + 1] if idx + 1 < len(STAGE_ORDER) else None


def _legacy_fcl_containers(mode: str) -> list[dict]:
    match = re.search(r"(\d+)\s*[x×]\s*(\d{2})'?\s*(HC|DC|RF|OT|FR)?", mode or "", re.I)
    if not match:
        return []
    qty = int(match.group(1))
    typ = f"{match.group(2)}{(match.group(3) or 'DC').upper()}"
    if qty < 1 or qty > 99 or typ not in schemas.CONTAINER_TYPES:
        return []
    return [{"type": typ, "quantity": qty}]


def _normalize_mode_containers(mode: str, containers) -> tuple[str, list[dict]]:
    raw_mode = (mode or "").strip()
    lines: list[dict] = []
    for item in containers or []:
        obj = item.model_dump() if hasattr(item, "model_dump") else dict(item)
        typ = str(obj.get("type", "")).strip().upper()
        qty = int(obj.get("quantity", 0))
        if typ not in schemas.CONTAINER_TYPES or qty < 1 or qty > 99:
            raise HTTPException(422, "Loại/số lượng container không hợp lệ.")
        lines.append({"type": typ, "quantity": qty})
    upper = raw_mode.upper()
    if upper.startswith("FCL"):
        if not lines:
            lines = _legacy_fcl_containers(raw_mode)
        if not lines:
            raise HTTPException(422, "FCL cần chọn ít nhất một loại container và số lượng.")
        return "FCL", lines
    if upper.startswith("LCL"):
        return "LCL", []
    raise HTTPException(422, "Phương thức chỉ hỗ trợ FCL hoặc LCL.")


def _require_port(db: Session, code: str, label: str) -> models.Port:
    port = db.scalars(
        select(models.Port).where(models.Port.code == code.upper(), models.Port.active.is_(True))
    ).first()
    if port is None:
        raise HTTPException(422, f"{label} không có trong danh mục cảng: {code}.")
    return port


def _validate_contact_id(db: Session, contact_id: str) -> None:
    contact = db.get(models.Contact, contact_id)
    if contact is None or contact.deleted_at is not None:
        raise HTTPException(422, "Liên hệ trong danh bạ không tồn tại hoặc đã xoá.")


def get_contact(db: Session, contact_id: str) -> models.Contact:
    contact = db.get(models.Contact, contact_id)
    if contact is None or contact.deleted_at is not None:
        raise HTTPException(404, "Không tìm thấy liên hệ.")
    return contact


def get_or_404(db: Session, model: type, ident: str, label: str):
    obj = db.get(model, ident)
    if obj is None:
        raise HTTPException(404, f"Không tìm thấy {label}.")
    return obj


def _quote_initials(name: str) -> str:
    parts = [p for p in re.split(r"\s+", (name or "").strip()) if p]
    if not parts:
        return "QT"
    return "".join(p[0] for p in parts).upper()[:4]


def _quote_visible(db: Session, user, quote: models.Quote) -> bool:
    if rbac.is_admin(user):
        return True
    if quote.created_by == user.name or quote.sales_name == user.name:
        return True
    if quote.shipment_id:
        ship = db.get(models.Shipment, quote.shipment_id)
        return bool(ship is not None and ship.deleted_at is None and rbac.can_access_shipment(db, user, ship))
    return False


def _get_quote(db: Session, quote_id: str, user, lock: bool = False) -> models.Quote:
    stmt = select(models.Quote).where(models.Quote.id == quote_id)
    if lock:
        stmt = stmt.with_for_update()
    quote = db.scalars(stmt).first()
    if quote is None or not _quote_visible(db, user, quote):
        raise HTTPException(404, "Không tìm thấy báo giá.")
    return quote


def _quote_lines(db: Session, quote_id: str) -> list[models.QuoteLine]:
    return list(db.scalars(select(models.QuoteLine).where(models.QuoteLine.quote_id == quote_id).order_by(models.QuoteLine.sort_order, models.QuoteLine.id)).all())


def _quote_out(db: Session, quote: models.Quote) -> dict:
    lines = _quote_lines(db, quote.id)
    totals = quote_svc.compute_totals(lines, quote.fx_rates, quote.discount_type, quote.discount_value, quote.vat_rate, quote.vat_scope)
    line_out = []
    for line in lines:
        line_out.append({
            "id": line.id, "segment": line.segment, "description": line.description, "qty": line.qty, "unit": line.unit,
            "currency": line.currency, "unit_price": line.unit_price, "responsibility": line.responsibility,
            "optional": line.optional, "incoterm": line.incoterm, "sort_order": line.sort_order,
            "amount": round(float(line.qty or 0) * float(line.unit_price or 0), 2),
        })
    data = {
        "id": quote.id, "shipment_id": quote.shipment_id, "customer": quote.customer, "contact_id": quote.contact_id,
        "sales_name": quote.sales_name, "sales_initials": quote.sales_initials, "incoterm": quote.incoterm,
        "mode": quote.mode, "containers": quote.containers or [], "truck": quote.truck, "gross_weight": quote.gross_weight,
        "cbm": quote.cbm, "origin": quote.origin, "origin_port_code": quote.origin_port_code, "destination": quote.destination,
        "destination_port_code": quote.destination_port_code, "carrier": quote.carrier, "etd": quote.etd,
        "transit_time": quote.transit_time, "schedule": quote.schedule, "free_time": quote.free_time,
        "payment_terms": quote.payment_terms, "valid_until": quote.valid_until, "currency": quote.currency,
        "fx_rates": quote.fx_rates or {}, "discount_type": quote.discount_type, "discount_value": quote.discount_value,
        "vat_rate": quote.vat_rate, "vat_scope": quote.vat_scope, "remarks": quote.remarks, "remarks_manual": quote.remarks_manual,
        "status": quote.status, "version": quote.version, "created_at": quote.created_at, "updated_at": quote.updated_at,
        "created_by": quote.created_by, "lines": line_out, "subtotal_by_currency": totals["subtotal_by_currency"],
        "subtotal_vnd": totals["subtotal_vnd"], "discount_amount_vnd": totals["discount_amount_vnd"],
        "vat_base_vnd": totals["vat_base_vnd"], "vat_amount_vnd": totals["vat_amount_vnd"], "total_vnd": totals["total_vnd"],
        "warnings": quote_svc.quote_warnings(quote, lines), "incoterm_matrix": quote_svc.incoterm_matrix(quote.incoterm),
    }
    return data


def _quote_default_fx(db: Session) -> dict[str, float]:
    rows = db.scalars(select(models.FxRate)).all()
    rates = quote_svc.normalized_fx({r.code: r.rate_to_vnd for r in rows})
    return rates or dict(quote_svc.DEFAULT_FX)


def _add_quote_version(db: Session, quote: models.Quote, note: str, user_name: str) -> None:
    db.flush()
    data = _quote_out(db, quote)
    db.add(models.QuoteVersion(quote_id=quote.id, version=quote.version, snapshot=data, note=note, created_at=now_stamp(), created_by=user_name))


def _replace_quote_lines(db: Session, quote_id: str, incoming: list[schemas.QuoteLineIn]) -> None:
    existing = db.scalars(select(models.QuoteLine).where(models.QuoteLine.quote_id == quote_id)).all()
    for row in existing:
        db.delete(row)
    db.flush()
    for idx, item in enumerate(incoming):
        data = item.model_dump()
        db.add(models.QuoteLine(quote_id=quote_id, id=f"QL-{uuid.uuid4().hex[:16]}", **{**data, "sort_order": item.sort_order or idx}))


def next_id(db: Session, model: type, prefix: str, start: int) -> str:
    seq = start + db.query(model).count() + 1
    while True:
        candidate = f"{prefix}{seq:04d}"
        if db.get(model, candidate) is None:
            return candidate
        seq += 1


def _doc_kind(filename: str, content_type: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext == "pdf" or content_type == "application/pdf":
        return "pdf"
    if ext in {"png", "jpg", "jpeg", "webp", "gif"} or content_type.startswith("image/"):
        return "img"
    if ext in {"xls", "xlsx", "csv"}:
        return "xls"
    if ext in {"doc", "docx"}:
        return "doc"
    return "file"


def _notify(db: Session, title: str, detail: str, kind: str = "info", role: str = "all", shipment_id: str | None = None) -> None:
    realtime.queue_notification(db, title, detail, kind, role, shipment_id)


def _split_multi(value: str | None) -> list[str]:
    return [x.strip() for x in (value or "").replace(";", ",").split(",") if x.strip()]


def _compute_debit_items(items: list[schemas.DebitNoteItemIn]) -> tuple[list[dict], float, float, float]:
    out: list[dict] = []
    billed = verified = 0.0
    for it in items:
        qty = float(it.qty)
        contract = float(it.contract_rate_m)
        billed_rate = float(it.billed_rate_m)
        diff = round(qty * (billed_rate - contract), 2)
        billed += qty * billed_rate
        verified += qty * contract
        severity = it.severity if it.severity in ("high", "medium", "low") else ("high" if diff >= 10 else "medium" if diff > 0 else "low")
        out.append(
            {
                "feeCode": it.fee_code.strip(),
                "desc": it.desc.strip(),
                "unit": it.unit.strip() or "Cont",
                "qty": qty,
                "contractRateM": contract,
                "billedRateM": billed_rate,
                "issue": it.issue.strip(),
                "severity": severity,
                "diffM": diff,
            }
        )
    billed = round(billed, 2)
    verified = round(verified, 2)
    return out, billed, verified, round(billed - verified, 2)


def _doc_out(doc: models.ShipmentDocument) -> schemas.ShipmentDocumentOut:
    return schemas.ShipmentDocumentOut(
        id=doc.id,
        shipment_id=doc.shipment_id,
        name=doc.name,
        kind=doc.kind,
        category=doc.category or "other",
        size=doc.size,
        content_type=doc.content_type,
        uploaded_at=doc.uploaded_at,
        uploaded_by=doc.uploaded_by,
        download_url=f"/shipments/{doc.shipment_id}/documents/{doc.id}/download",
        presigned_url=storage.presigned_download_url(doc.storage_key, doc.name) if storage.is_s3() else None,
        ocr_status=doc.ocr_status or "none",
        ocr_confidence=doc.ocr_confidence,
        ocr_fields=doc.ocr_fields or [],
        ocr_provider=doc.ocr_provider or "mock",
        pod_verified=bool(getattr(doc, "pod_verified", False)),
        pod_verified_by=getattr(doc, "pod_verified_by", "") or "",
        pod_verified_at=getattr(doc, "pod_verified_at", "") or "",
        pod_signed_by=getattr(doc, "pod_signed_by", "") or "",
        pod_signed_at=getattr(doc, "pod_signed_at", "") or "",
        pod_signature_hash=getattr(doc, "pod_signature_hash", "") or "",
        ocr_approved=bool(getattr(doc, "ocr_approved", False)),
        ocr_approved_by=getattr(doc, "ocr_approved_by", "") or "",
        ocr_approved_at=getattr(doc, "ocr_approved_at", "") or "",
        ocr_approved_fields=getattr(doc, "ocr_approved_fields", []) or [],
    )


def _build_shipment_detail(db: Session, ship: models.Shipment) -> schemas.ShipmentDetailOut:
    tasks = db.scalars(
        select(models.ShipmentTask)
        .where(models.ShipmentTask.shipment_id == ship.id)
        .order_by(models.ShipmentTask.created_at, models.ShipmentTask.id)
    ).all()
    approvals = db.scalars(
        select(models.ShipmentApproval)
        .where(models.ShipmentApproval.shipment_id == ship.id)
        .order_by(models.ShipmentApproval.created_at.desc(), models.ShipmentApproval.id.desc())
    ).all()
    docs = db.scalars(
        select(models.ShipmentDocument)
        .where(models.ShipmentDocument.shipment_id == ship.id)
        .order_by(models.ShipmentDocument.uploaded_at.desc(), models.ShipmentDocument.id.desc())
    ).all()
    history = db.scalars(
        select(models.AuditLog)
        .where(models.AuditLog.entity_type == "shipment", models.AuditLog.entity_id == ship.id)
        .order_by(models.AuditLog.id.desc())
        .limit(80)
    ).all()
    base = schemas.ShipmentOut.model_validate(ship).model_dump()
    return schemas.ShipmentDetailOut(
        **base,
        tasks=[schemas.ShipmentTaskOut.model_validate(t) for t in tasks],
        approvals=[schemas.ShipmentApprovalOut.model_validate(a) for a in approvals],
        documents=[_doc_out(d) for d in docs],
        history=[schemas.AuditLogOut.model_validate(h) for h in history],
    )


# ---------------- Health & auth ----------------


@app.get("/health")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "authMode": settings.auth_mode, "database": engine.dialect.name}


@app.get("/ready")
def ready(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    pending = db.scalar(select(func.count()).select_from(models.WorkflowEventOutbox).where(models.WorkflowEventOutbox.status == "pending")) or 0
    failed = db.scalar(select(func.count()).select_from(models.WorkflowEventOutbox).where(models.WorkflowEventOutbox.status == "failed")) or 0
    return {
        "status": "ready",
        "database": engine.dialect.name,
        "pendingOutbox": int(pending),
        "failedOutbox": int(failed),
    }


@app.get("/metrics")
def metrics(db: Session = Depends(get_db)):
    uptime = time.monotonic() - STARTED_MONOTONIC
    shipments = db.scalar(select(func.count()).select_from(models.Shipment)) or 0
    outbox: dict[str, int] = {}
    for status in ("pending", "processing", "done", "failed"):
        outbox[status] = int(db.scalar(select(func.count()).select_from(models.WorkflowEventOutbox).where(models.WorkflowEventOutbox.status == status)) or 0)
    runs: dict[str, int] = {}
    for status in ("success", "failed"):
        runs[status] = int(db.scalar(select(func.count()).select_from(models.WorkflowRun).where(models.WorkflowRun.status == status)) or 0)
    unread = int(db.scalar(select(func.count()).select_from(models.Notification).where(models.Notification.read.is_(False))) or 0)
    lines = [
        "# HELP tunforwarder_up 1 if API process is up",
        "# TYPE tunforwarder_up gauge",
        "tunforwarder_up 1",
        "# HELP tunforwarder_uptime_seconds Process uptime in seconds",
        "# TYPE tunforwarder_uptime_seconds gauge",
        f"tunforwarder_uptime_seconds {uptime:.1f}",
        "# HELP tunforwarder_shipments_total Number of shipment rows",
        "# TYPE tunforwarder_shipments_total gauge",
        f"tunforwarder_shipments_total {int(shipments)}",
        "# HELP tunforwarder_notifications_unread Unread notifications",
        "# TYPE tunforwarder_notifications_unread gauge",
        f"tunforwarder_notifications_unread {unread}",
        'tunforwarder_info{auth_mode="%s",database="%s"} 1' % (settings.auth_mode.replace('"', ""), engine.dialect.name),
    ]
    for status, count in outbox.items():
        lines.append(f'tunforwarder_outbox_events{{status="{status}"}} {count}')
    for status, count in runs.items():
        lines.append(f'tunforwarder_workflow_runs{{status="{status}"}} {count}')
    return Response("\n".join(lines) + "\n", media_type="text/plain; version=0.0.4; charset=utf-8")


@app.post("/admin/backup")
def admin_backup(db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    result = backup.create_backup(db)
    log_audit(db, admin, "Backup dữ liệu", "system", "backup", {"out": result.get("out"), "pruned": len(result.get("pruned", []))})
    db.commit()
    return result


@app.get("/me", response_model=schemas.MeOut)
def me(user: auth.CurrentUser = Depends(auth.get_current_user)):
    return schemas.MeOut(name=user.name, email=user.email, role=user.role, mode=user.mode)


@app.post("/auth/login", response_model=schemas.LoginOut)
def login(payload: schemas.LoginIn, db: Session = Depends(get_db)):
    if settings.auth_mode != "dev":
        raise HTTPException(400, "AUTH_MODE=oidc — vui lòng đăng nhập bằng SSO (OIDC), không dùng mật khẩu cục bộ.")
    result = auth.authenticate_dev(payload.username, payload.password, db)
    if result is None:
        raise HTTPException(401, "Sai tài khoản hoặc mật khẩu.")
    user, token = result
    row = db.get(models.User, user.user_id) if user.user_id else None
    if row is not None:
        row.last_login_at = now_stamp()
    log_audit(db, user, "Đăng nhập", "auth", user.email, {"mode": "dev"})
    db.commit()
    return schemas.LoginOut(
        token=token,
        user=schemas.MeOut(name=user.name, email=user.email, role=user.role, mode=user.mode),
    )


# ---------------- Operations & dashboard ----------------


@app.get("/operations", response_model=list[schemas.OperationOut])
def list_operations(db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    stmt = select(models.Operation).options(selectinload(models.Operation.risks)).order_by(models.Operation.id)
    if not rbac.is_admin(user):
        ops_ids = rbac.user_ops_ids(user)
        if not ops_ids:
            return []
        stmt = stmt.where(models.Operation.id.in_(ops_ids))
    return db.scalars(stmt).all()


@app.get("/operations/{ops_id}", response_model=schemas.OperationOut)
def get_operation(ops_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    if not rbac.can_access_op(user, ops_id):
        raise HTTPException(404, "Không tìm thấy mảng vận hành.")
    op = db.scalars(
        select(models.Operation)
        .where(models.Operation.id == ops_id)
        .options(selectinload(models.Operation.risks))
    ).first()
    if op is None:
        raise HTTPException(404, "Không tìm thấy mảng vận hành.")
    return op


@app.get("/operations/{ops_id}/cutoffs", response_model=list[schemas.CutOffOut])
def operation_cutoffs(ops_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    get_op(db, ops_id, user)
    return db.scalars(select(models.CutOffDeadline).where(models.CutOffDeadline.ops_id == ops_id)).all()


@app.get("/operations/{ops_id}/queue", response_model=list[schemas.QueueShipmentOut])
def operation_queue(ops_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    get_op(db, ops_id, user)
    return db.scalars(select(models.QueueShipment).where(models.QueueShipment.ops_id == ops_id)).all()


@app.get("/operations/{ops_id}/risks", response_model=list[schemas.RiskOut])
def operation_risks(ops_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    get_op(db, ops_id, user)
    return db.scalars(select(models.Risk).where(models.Risk.ops_id == ops_id).order_by(models.Risk.id)).all()


@app.get("/stages", response_model=list[schemas.StageOut])
def list_stages(_user=Depends(auth.get_current_user)):
    return STAGE_DEFS


# ---------------- Shipments ----------------


def _date_key_expr(col):
    """dd/mm/yyyy → yyyymmdd để sort theo thời gian (dùng || tương thích SQLite + PostgreSQL)."""
    year = cast(func.substr(col, 7, 4), String(4))
    month = cast(func.substr(col, 4, 2), String(2))
    day = cast(func.substr(col, 1, 2), String(2))
    return year.op("||")(month).op("||")(day)


SHIPMENT_SORTS = {
    "id": models.Shipment.id,
    "customer": func.lower(models.Shipment.customer),
    "route": func.lower(models.Shipment.route),
    "etd": _date_key_expr(models.Shipment.etd),
    "eta": _date_key_expr(models.Shipment.eta),
    "stage": models.Shipment.stage,
    "invoiceAmount": models.Shipment.invoice_amount,
    "owner": func.lower(models.Shipment.owner),
}


@app.get("/shipments", response_model=schemas.ShipmentPageOut)
def list_shipments(
    ops_id: str | None = Query(default=None, alias="opsId"),
    stage: str | None = Query(default=None),
    q: str | None = Query(default=None),
    sort: str = Query(default="id"),
    order: Literal["asc", "desc"] = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=200, alias="pageSize"),
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    if sort not in SHIPMENT_SORTS:
        raise HTTPException(422, f"Trường sắp xếp không hợp lệ: {sort}. Hợp lệ: {', '.join(SHIPMENT_SORTS)}.")

    stmt = select(models.Shipment).where(models.Shipment.deleted_at.is_(None))
    scope_clause = rbac.shipment_scope_clause(user)
    if scope_clause is not None:
        stmt = stmt.where(scope_clause)
    if ops_id:
        stmt = stmt.where(models.Shipment.ops_id == ops_id)
    if stage:
        stmt = stmt.where(models.Shipment.stage == stage)
    if q and q.strip():
        needle = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                *[
                    func.lower(col).like(needle)
                    for col in (
                        models.Shipment.id,
                        models.Shipment.customer,
                        models.Shipment.route,
                        models.Shipment.owner,
                        models.Shipment.cargo,
                        models.Shipment.booking_no,
                        models.Shipment.invoice_no,
                    )
                ]
            )
        )

    total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
    pages = (total + page_size - 1) // page_size if total else 0

    sort_expr = SHIPMENT_SORTS[sort]
    order_by = [sort_expr.desc() if order == "desc" else sort_expr.asc()]
    if sort != "id":
        order_by.append(models.Shipment.id.asc())
    offset = (page - 1) * page_size
    items = db.scalars(stmt.order_by(*order_by).offset(offset).limit(page_size)).all()
    return schemas.ShipmentPageOut(
        items=[schemas.ShipmentOut.model_validate(i) for i in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@app.post("/shipments", response_model=schemas.ShipmentOut, status_code=201)
def create_shipment(
    payload: schemas.ShipmentCreate, db: Session = Depends(get_db), user=Depends(auth.get_current_user)
):
    get_op(db, payload.ops_id)
    rbac.check_shipment_create(user, payload)
    if payload.stage != "new":
        raise HTTPException(422, "Lô mới phải bắt đầu ở chặng 'new'.")
    prefix = {"ops-import": "IMP-26", "ops-domestic": "DOM-26"}.get(payload.ops_id, "SHP-26")
    new_id = next_id(db, models.Shipment, prefix, 7000)
    now = today()
    mode, containers = _normalize_mode_containers(payload.mode, payload.containers)
    origin = (payload.origin or "").strip()
    destination = (payload.destination or "").strip()
    origin_port_code = (payload.origin_port_code or "").strip().upper()
    destination_port_code = (payload.destination_port_code or "").strip().upper()
    if origin_port_code:
        port = _require_port(db, origin_port_code, "Cảng đi")
        origin = origin or port.name
    if destination_port_code:
        port = _require_port(db, destination_port_code, "Cảng đến")
        destination = destination or port.name
    route = (payload.route or "").strip()
    if origin or destination:
        route = f"{origin} → {destination}".strip(" →")
    elif "→" in route and not origin and not destination:
        left, right = route.split("→", 1)
        origin, destination = left.strip(), right.strip()
    contact_id = (payload.contact_id or "").strip()
    if contact_id:
        _validate_contact_id(db, contact_id)
    ship = models.Shipment(
        id=new_id,
        **payload.model_dump(exclude={"stage", "mode", "containers", "origin", "destination", "origin_port_code", "destination_port_code", "contact_id", "route", "service", "incoterm"}),
        route=route,
        mode=mode,
        containers=containers,
        origin=origin,
        destination=destination,
        origin_port_code=origin_port_code,
        destination_port_code=destination_port_code,
        contact_id=contact_id,
        service=payload.service,
        incoterm=payload.incoterm,
        stage="new",
        created_at=now,
        updated_at=now,
        booking_no="",
        vessel="",
        voyage="",
        quote_status="draft",
        quote_amount=0,
        customs_status="pending",
        customs_decl="",
        invoice_no="",
        invoice_amount=0,
        paid_amount=0,
        quote_items=[],
        payments=[],
    )
    db.add(ship)
    log_audit(db, user, "Tạo lô hàng", "shipment", new_id, {"stage": payload.stage, "customer": payload.customer})
    db.commit()
    db.refresh(ship)
    return ship


@app.get("/shipments/{ship_id}", response_model=schemas.ShipmentDetailOut)
def get_shipment(ship_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    return _build_shipment_detail(db, get_ship(db, ship_id, user))


@app.patch("/shipments/{ship_id}", response_model=schemas.ShipmentOut)
def update_shipment(
    ship_id: str,
    payload: schemas.ShipmentUpdate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = _ship_locked(db, ship_id, user)
    if ship.stage == "closed":
        raise HTTPException(409, f"Lô {ship_id} đã đóng — chỉ xem hoặc mở lại lô (Quản trị, kèm lý do).")
    old_eta = ship.eta
    old_stage = ship.stage
    data = payload.model_dump(exclude_unset=True)
    null_fields = sorted(k for k, v in data.items() if v is None)
    if null_fields:
        raise HTTPException(422, f"Không được gửi null cho trường: {', '.join(null_fields)}.")
    rbac.check_shipment_update(user, data)
    if "ops_id" in data and data["ops_id"] is not None:
        get_op(db, data["ops_id"])
    if "etd" in data or "eta" in data:
        check_etd = data.get("etd", ship.etd)
        check_eta = data.get("eta", ship.eta)
        if check_etd and check_eta:
            try:
                if datetime.strptime(check_eta, "%d/%m/%Y") < datetime.strptime(check_etd, "%d/%m/%Y"):
                    raise HTTPException(422, "ETA phải lớn hơn hoặc bằng ETD.")
            except ValueError as exc:
                raise HTTPException(422, "Ngày phải theo định dạng dd/mm/yyyy hợp lệ.") from exc
    new_stage = data.get("stage")
    if new_stage is not None and new_stage != old_stage:
        nxt = _next_stage(old_stage)
        if nxt is None or new_stage != nxt:
            raise HTTPException(
                422,
                f"Chỉ được chuyển chặng kế tiếp: {old_stage} → {nxt or '(không có)'}."
                + (" Lô đã đóng dùng chức năng mở lại lô." if old_stage == "closed" else ""),
            )
    pod_exception_reason = ""
    if old_stage == "transit" and new_stage == "delivered":
        pod_docs = db.scalars(
            select(models.ShipmentDocument).where(
                models.ShipmentDocument.shipment_id == ship.id,
                func.lower(models.ShipmentDocument.category) == "pod",
                models.ShipmentDocument.ocr_provider.notin_(["mock", "simulated"]),
                models.ShipmentDocument.ocr_status.notin_(["", "none", "failed"]),
            )
        ).all()
        pod_count = sum(1 for d in pod_docs if d.pod_verified and ocr.pod_fields_valid(d.ocr_fields)[0])
        if pod_count == 0:
            pod_exception_reason = (data.get("pod_exception_reason") or "").strip()
            if user.role != "admin" or not pod_exception_reason:
                raise HTTPException(422, "Cần ít nhất một POD hợp lệ (chứng từ loại POD, OCR thật) trước khi chuyển sang 'delivered'. Quản trị có thể nhập podExceptionReason để ghi đè có audit.")
    # Chuẩn hóa mode/container + tuyến/điểm đi-đến + danh bạ
    if "mode" in data or "containers" in data:
        eff_mode = data.get("mode") if data.get("mode") is not None else ship.mode
        eff_containers = data.get("containers") if "containers" in data and data.get("containers") is not None else (ship.containers or [])
        norm_mode, norm_containers = _normalize_mode_containers(eff_mode, eff_containers)
        data["mode"] = norm_mode
        data["containers"] = norm_containers
    if any(k in data for k in ("origin", "destination", "origin_port_code", "destination_port_code")):
        new_origin = data.get("origin", ship.origin) if data.get("origin", ship.origin) is not None else ""
        new_destination = data.get("destination", ship.destination) if data.get("destination", ship.destination) is not None else ""
        new_opc = data.get("origin_port_code", ship.origin_port_code) if data.get("origin_port_code", ship.origin_port_code) is not None else ""
        new_dpc = data.get("destination_port_code", ship.destination_port_code) if data.get("destination_port_code", ship.destination_port_code) is not None else ""
        new_origin = str(new_origin).strip()
        new_destination = str(new_destination).strip()
        new_opc = str(new_opc).strip().upper()
        new_dpc = str(new_dpc).strip().upper()
        if new_opc:
            port = _require_port(db, new_opc, "Cảng đi")
            new_origin = new_origin or port.name
        if new_dpc:
            port = _require_port(db, new_dpc, "Cảng đến")
            new_destination = new_destination or port.name
        ship.origin = new_origin
        ship.destination = new_destination
        ship.origin_port_code = new_opc
        ship.destination_port_code = new_dpc
        ship.route = f"{new_origin} → {new_destination}".strip(" →") or ship.route
        for k in ("origin", "destination", "origin_port_code", "destination_port_code"):
            data.pop(k, None)
    if "contact_id" in data:
        cid = (data.get("contact_id") or "").strip()
        if cid:
            _validate_contact_id(db, cid)
        ship.contact_id = cid
        data.pop("contact_id", None)
    eta_updated = "eta" in data and data.get("eta") != old_eta
    update_fields = ["ops_id", "customer", "route", "mode", "service", "incoterm", "etd", "eta", "owner", "cargo", "hs_code", "cartons", "gross_kg", "cbm", "note", "stage", "booking_no", "carrier", "vessel", "voyage", "quote_status", "customs_status", "customs_decl", "invoice_no", "invoice_amount"]
    for key in update_fields:
        if key in data and data[key] is not None:
            setattr(ship, key, data[key])
    if "containers" in data and data["containers"] is not None:
        ship.containers = data["containers"]
    if "quote_items" in data and data["quote_items"] is not None:
        items = [dict(it) for it in data["quote_items"]]
        ship.quote_items = items
        ship.quote_amount = round(sum(float(it.get("qty", 0)) * float(it.get("unit_price", 0)) for it in items), 2)
    ship.updated_at = today()
    log_audit(
        db,
        user,
        "Cập nhật lô hàng",
        "shipment",
        ship.id,
        {
            "fields": sorted(data.keys()),
            **({"fromStage": old_stage, "toStage": ship.stage} if old_stage != ship.stage else {}),
            **({"podExceptionReason": pod_exception_reason} if pod_exception_reason else {}),
        },
    )
    if eta_updated and old_eta != ship.eta:
        workflow_engine.queue_event(
            db,
            "shipment.eta_changed",
            "shipment",
            ship.id,
            {"shipmentId": ship.id, "oldEta": old_eta or "—", "newEta": ship.eta or "—"},
            actor=user,
        )
    if old_stage != ship.stage:
        workflow_engine.queue_event(
            db,
            "shipment.stage_changed",
            "shipment",
            ship.id,
            {"shipmentId": ship.id, "oldStage": old_stage or "—", "newStage": ship.stage or "—"},
            actor=user,
        )
    db.commit()
    db.refresh(ship)
    _dispatch_outbox(db)
    return ship


@app.post("/shipments/{ship_id}/reopen", response_model=schemas.ShipmentOut)
def reopen_shipment(
    ship_id: str,
    payload: schemas.ShipmentReopenIn,
    db: Session = Depends(get_db),
    admin=Depends(auth.require_admin),
):
    ship = _ship_locked(db, ship_id)
    if ship.stage != "closed":
        raise HTTPException(409, "Chỉ lô đang ở chặng 'closed' mới cần mở lại.")
    target = (payload.stage or "").strip()
    if target not in STAGE_ORDER or target == "closed":
        raise HTTPException(422, "Chặng mở lại phải là một chặng hợp lệ trước 'closed'.")
    old_stage = ship.stage
    ship.stage = target
    ship.updated_at = today()
    log_audit(
        db,
        admin,
        "Mở lại lô hàng",
        "shipment",
        ship.id,
        {"oldStage": old_stage, "newStage": target, "reason": payload.reason.strip()},
    )
    workflow_engine.queue_event(
        db,
        "shipment.stage_changed",
        "shipment",
        ship.id,
        {"shipmentId": ship.id, "oldStage": old_stage, "newStage": target, "reason": payload.reason.strip()},
        actor=admin,
    )
    db.commit()
    db.refresh(ship)
    _dispatch_outbox(db)
    return ship


@app.delete("/shipments/{ship_id}", status_code=204)
def delete_shipment(ship_id: str, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    """Xoá mềm: chuyển lô vào thùng rác (giữ tài liệu/tasks/approvals/payments để khôi phục)."""
    ship = get_ship(db, ship_id)
    ship.deleted_at = now_stamp()
    ship.updated_at = today()
    log_audit(db, admin, "Xoá lô hàng", "shipment", ship.id, {"customer": ship.customer, "softDelete": True, "deletedAt": ship.deleted_at})
    db.commit()
    return Response(status_code=204)


@app.post("/shipments/{ship_id}/restore", response_model=schemas.ShipmentOut)
def restore_shipment(ship_id: str, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    ship = db.get(models.Shipment, ship_id)
    if ship is None:
        raise HTTPException(404, "Không tìm thấy lô hàng.")
    if ship.deleted_at is None:
        raise HTTPException(409, "Lô hàng không nằm trong thùng rác.")
    ship.deleted_at = None
    ship.updated_at = today()
    log_audit(db, admin, "Khôi phục lô hàng", "shipment", ship.id, {"customer": ship.customer})
    db.commit()
    db.refresh(ship)
    return ship


# ---------------- Shipment tabs: payments, tasks, approvals, documents ----------------


@app.post("/shipments/{ship_id}/payments", response_model=schemas.PaymentOut, status_code=201)
def add_payment(
    ship_id: str,
    payload: schemas.PaymentCreate,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    payload_dict = payload.model_dump(mode="json")
    path = f"/shipments/{ship_id}/payments"
    get_ship(db, ship_id, user)
    cached = idempotency.claim(db, idempotency_key, user, "POST", path, payload_dict)
    if cached is not None:
        return schemas.PaymentOut.model_validate(cached)
    ship = db.scalars(select(models.Shipment).where(models.Shipment.id == ship_id).with_for_update()).first()
    if ship is None or ship.deleted_at is not None:
        raise HTTPException(404, "Không tìm thấy lô hàng.")
    _ensure_ship_mutable(ship, "ghi nhận thanh toán")
    try:
        amount_dec = Decimal(str(payload.amount))
        invoice_dec = Decimal(str(ship.invoice_amount or 0))
        paid_dec = Decimal(str(ship.paid_amount or 0))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(422, "Số tiền thanh toán không hợp lệ.") from exc
    if invoice_dec > 0 and paid_dec + amount_dec > invoice_dec + Decimal("0.01"):
        raise HTTPException(422, "Tổng thanh toán vượt quá giá trị hoá đơn của lô.")
    payment = {
        "id": f"pay-{uuid.uuid4().hex[:8]}",
        "date": payload.date or today(),
        "amount": float(payload.amount),
        "method": payload.method.strip(),
        "ref": payload.ref.strip(),
    }
    ship.payments = [*(ship.payments or []), payment]
    ship.paid_amount = float(sum(Decimal(str(p.get("amount", 0))) for p in ship.payments))
    ship.updated_at = today()
    log_audit(
        db,
        user,
        "Ghi nhận thanh toán",
        "shipment",
        ship.id,
        {"paymentId": payment["id"], "amount": payment["amount"], "method": payment["method"], "paidAmount": ship.paid_amount},
    )
    response = schemas.PaymentOut.model_validate(payment)
    workflow_engine.queue_event(
        db,
        "payment.recorded",
        "shipment",
        ship.id,
        {
            "shipmentId": ship.id,
            "paymentId": payment["id"],
            "paymentAmount": money_vnd(payment["amount"]),
            "paymentMethod": payment["method"],
            "paidAmount": money_vnd(ship.paid_amount),
            "invoiceAmount": money_vnd(ship.invoice_amount),
        },
        actor=user,
    )
    idempotency.remember(db, idempotency_key, user, "POST", path, payload_dict, 201, response.model_dump(mode="json"))
    db.commit()
    db.refresh(ship)
    _dispatch_outbox(db)
    return response


@app.post("/shipments/{ship_id}/tasks", response_model=schemas.ShipmentTaskOut, status_code=201)
def create_task(
    ship_id: str,
    payload: schemas.ShipmentTaskCreate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, ship_id, user)
    _ensure_ship_mutable(ship, "thêm công việc")
    task = models.ShipmentTask(
        id=f"tk-{uuid.uuid4().hex[:8]}",
        shipment_id=ship.id,
        title=payload.title.strip(),
        assignee=payload.assignee.strip(),
        due=payload.due.strip(),
        done=False,
        created_at=now_stamp(),
        created_by=user.name,
    )
    db.add(task)
    log_audit(db, user, "Thêm công việc", "shipment", ship.id, {"taskId": task.id, "title": task.title})
    db.commit()
    db.refresh(task)
    return task


@app.patch("/shipments/{ship_id}/tasks/{task_id}", response_model=schemas.ShipmentTaskOut)
def update_task(
    ship_id: str,
    task_id: str,
    payload: schemas.ShipmentTaskUpdate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, ship_id, user)
    _ensure_ship_mutable(ship, "sửa công việc")
    task = db.scalars(
        select(models.ShipmentTask).where(models.ShipmentTask.id == task_id, models.ShipmentTask.shipment_id == ship_id)
    ).first()
    if task is None:
        raise HTTPException(404, "Không tìm thấy công việc.")
    data = payload.model_dump(exclude_unset=True)
    was_done = task.done
    for key, value in data.items():
        if key in {"title", "assignee", "due"} and isinstance(value, str):
            setattr(task, key, value.strip())
        else:
            setattr(task, key, value)
    action = "Cập nhật công việc"
    if "done" in data and bool(data["done"]) != was_done:
        action = "Hoàn thành công việc" if task.done else "Mở lại công việc"
    log_audit(db, user, action, "shipment", ship_id, {"taskId": task.id, "done": task.done})
    db.commit()
    db.refresh(task)
    return task


@app.delete("/shipments/{ship_id}/tasks/{task_id}", status_code=204)
def delete_task(ship_id: str, task_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    ship = get_ship(db, ship_id, user)
    _ensure_ship_mutable(ship, "xoá công việc")
    task = db.scalars(
        select(models.ShipmentTask).where(models.ShipmentTask.id == task_id, models.ShipmentTask.shipment_id == ship_id)
    ).first()
    if task is None:
        raise HTTPException(404, "Không tìm thấy công việc.")
    log_audit(db, user, "Xoá công việc", "shipment", ship_id, {"taskId": task.id, "title": task.title})
    db.delete(task)
    db.commit()
    return Response(status_code=204)


def _user_identity(user) -> str:
    return str(getattr(user, "user_id", "") or (getattr(user, "email", "") or "").strip().lower() or getattr(user, "name", "")).strip()


def _is_approval_requester(approval: models.ShipmentApproval, user) -> bool:
    ident = _user_identity(user)
    if (approval.requested_by_id or "").strip():
        return approval.requested_by_id == ident
    # Dữ liệu cũ chưa có requested_by_id: fallback theo tên/email
    return (approval.requested_by or "").strip().lower() in {
        (getattr(user, "name", "") or "").strip().lower(),
        (getattr(user, "email", "") or "").strip().lower(),
    }


def _decision_actor_matches(decision: dict, user) -> bool:
    ident = _user_identity(user)
    if (decision.get("byId") or "").strip():
        return decision.get("byId") == ident
    return (decision.get("by") or "").strip().lower() == ((getattr(user, "name", "") or "").strip().lower())


@app.post("/shipments/{ship_id}/approvals", response_model=schemas.ShipmentApprovalOut, status_code=201)
def create_approval(
    ship_id: str,
    payload: schemas.ShipmentApprovalCreate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, ship_id, user)
    _ensure_ship_mutable(ship, "tạo yêu cầu duyệt")
    approval = models.ShipmentApproval(
        id=f"ap-{uuid.uuid4().hex[:8]}",
        shipment_id=ship.id,
        title=payload.title.strip(),
        level=payload.level,
        status="pending",
        requested_by=user.name,
        requested_by_id=_user_identity(user),
        note=payload.note.strip(),
        created_at=now_stamp(),
        decided_by="",
        decided_at="",
        decision_note="",
        approved_level=0,
        decisions=[],
    )
    db.add(approval)
    _notify(db, "Yêu cầu duyệt mới", f"{ship.customer} — {approval.title} (cần {approval.level} cấp)", "approval", "admin")
    log_audit(db, user, "Yêu cầu duyệt", "shipment", ship.id, {"approvalId": approval.id, "title": approval.title})
    db.commit()
    db.refresh(approval)
    return approval


@app.patch("/shipments/{ship_id}/approvals/{approval_id}", response_model=schemas.ShipmentApprovalOut)
def decide_approval(
    ship_id: str,
    approval_id: str,
    payload: schemas.ShipmentApprovalUpdate,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    payload_dict = payload.model_dump(mode="json")
    path = f"/shipments/{ship_id}/approvals/{approval_id}"
    ship = get_ship(db, ship_id, user)
    cached = idempotency.claim(db, idempotency_key, user, "PATCH", path, payload_dict)
    if cached is not None:
        return schemas.ShipmentApprovalOut.model_validate(cached)
    _ensure_ship_mutable(get_ship(db, ship_id), "xử lý yêu cầu duyệt")
    approval = db.scalars(
        select(models.ShipmentApproval).where(
            models.ShipmentApproval.id == approval_id, models.ShipmentApproval.shipment_id == ship_id
        ).with_for_update()
    ).first()
    if approval is None:
        raise HTTPException(404, "Không tìm thấy yêu cầu duyệt.")
    if approval.status != "pending":
        raise HTTPException(409, "Yêu cầu này đã được xử lý.")
    next_expected = (approval.approved_level or 0) + 1
    if payload.expected_level is not None and payload.expected_level != next_expected:
        raise HTTPException(409, f"Cấp duyệt đã thay đổi (hiện chờ cấp {next_expected}/{approval.level}); hãy tải lại yêu cầu.")
    if payload.status == "withdrawn":
        if user.role != "admin" and not _is_approval_requester(approval, user):
            raise HTTPException(403, "Chỉ người yêu cầu hoặc Quản trị mới được thu hồi yêu cầu.")
    else:
        if user.role != "admin":
            raise HTTPException(403, "Chỉ Quản trị (admin) được duyệt/từ chối yêu cầu.")
        if _is_approval_requester(approval, user):
            raise HTTPException(403, "Không thể tự duyệt/từ chối yêu cầu của chính mình.")
        prior_approved = [d for d in (approval.decisions or []) if d.get("status") == "approved"]
        if prior_approved and any(_decision_actor_matches(d, user) for d in prior_approved):
            raise HTTPException(403, f"Người duyệt cấp {next_expected} phải khác người đã duyệt cấp trước.")

    note = payload.decision_note.strip()
    decisions = list(approval.decisions or [])
    customer = ship.customer
    at = now_stamp()
    if payload.status == "withdrawn":
        approval.status = "withdrawn"
        approval.decided_by = user.name
        approval.decided_at = at
        approval.decision_note = note or "Thu hồi yêu cầu."
        decisions.append({"level": (approval.approved_level or 0) + 1, "by": user.name, "byId": _user_identity(user), "at": at, "status": "withdrawn", "note": approval.decision_note})
        action = "Thu hồi yêu cầu duyệt"
        _notify(db, "Yêu cầu duyệt đã thu hồi", f"{customer} — {approval.title} (thu hồi bởi {user.name}).", "approval", "admin", ship_id)
    elif payload.status == "rejected":
        approval.status = "rejected"
        approval.decided_by = user.name
        approval.decided_at = at
        approval.decision_note = note
        decisions.append({"level": (approval.approved_level or 0) + 1, "by": user.name, "byId": _user_identity(user), "at": at, "status": "rejected", "note": note})
        action = "Từ chối yêu cầu"
        _notify(db, "Yêu cầu duyệt bị từ chối", f"{customer} — {approval.title} (từ chối ở cấp {(approval.approved_level or 0) + 1}/{approval.level}).", "approval", "all", ship_id)
    else:
        next_level = (approval.approved_level or 0) + 1
        approval.approved_level = min(approval.level, next_level)
        approval.decided_by = user.name
        approval.decided_at = at
        approval.decision_note = note
        decisions.append({"level": approval.approved_level, "by": user.name, "byId": _user_identity(user), "at": at, "status": "approved", "note": note})
        if approval.approved_level >= approval.level:
            approval.status = "approved"
            _notify(db, "Yêu cầu đã được duyệt", f"{customer} — {approval.title} (đã duyệt đủ {approval.level} cấp).", "approval", "all", ship_id)
        else:
            _notify(db, f"Đã duyệt cấp {approval.approved_level}/{approval.level}", f"{customer} — {approval.title} (chờ duyệt cấp {approval.approved_level + 1}/{approval.level}).", "approval", "admin", ship_id)
        action = "Duyệt yêu cầu"
    approval.decisions = decisions
    log_audit(
        db,
        user,
        action,
        "shipment",
        ship_id,
        {"approvalId": approval.id, "status": approval.status, "approvedLevel": approval.approved_level, "requiredLevels": approval.level},
    )
    response = schemas.ShipmentApprovalOut.model_validate(approval)
    workflow_engine.queue_event(
        db,
        "approval.decided",
        "shipment",
        ship_id,
        {
            "shipmentId": ship_id,
            "approvalId": approval.id,
            "approvalTitle": approval.title,
            "approvalResult": workflow_engine.approval_result_label(approval.status),
            "approvedLevel": approval.approved_level,
            "requiredLevels": approval.level,
            "decidedBy": approval.decided_by or user.name,
            "decisionNote": approval.decision_note,
        },
        actor=user,
    )
    idempotency.remember(db, idempotency_key, user, "PATCH", path, payload_dict, 200, response.model_dump(mode="json"))
    db.commit()
    db.refresh(approval)
    _dispatch_outbox(db)
    return approval


@app.post("/shipments/{ship_id}/documents", response_model=schemas.ShipmentDocumentOut, status_code=201)
async def upload_document(
    ship_id: str,
    file: UploadFile = File(...),
    kind: str | None = Form(default=None),
    category: str | None = Form(default=None),
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    _ensure_ship_mutable(get_ship(db, ship_id, user), "upload tài liệu")
    db.rollback()  # đóng transaction đọc trước khi worker ghi (tránh SQLite lock & giữ session ngắn)
    limit_bytes = max(1, settings.max_upload_mb) * 1024 * 1024
    data = await file.read(limit_bytes + 1)
    if not data:
        raise HTTPException(400, "Tệp rỗng.")
    if len(data) > limit_bytes:
        raise HTTPException(413, f"Tệp vượt quá {settings.max_upload_mb} MB.")

    original_name = ((file.filename or "tai-lieu").strip() or "tai-lieu")[:200]
    content_type = (file.content_type or "application/octet-stream").strip() or "application/octet-stream"

    try:
        # OCR + storage + workflow là I/O/subprocess nặng → chạy trong worker thread, không chặn event loop/SSE
        doc_id = await asyncio.to_thread(_ingest_upload_sync, ship_id, original_name, content_type, data, kind, user, category)
    except HTTPException:
        raise
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, f"Không lưu được tệp: {exc}") from exc

    doc = db.get(models.ShipmentDocument, doc_id)
    if doc is None:
        raise HTTPException(500, "Không tìm thấy tài liệu vừa tạo.")
    return _doc_out(doc)


def _parse_ocr_number(value: str) -> float:
    cleaned = re.sub(r"[^0-9.,]", "", value or "")
    if "," in cleaned and "." in cleaned:
        cleaned = cleaned.replace(",", "")
    elif "," in cleaned:
        cleaned = cleaned.replace(",", "") if re.fullmatch(r"\d{1,3}(,\d{3})+", cleaned) else cleaned.replace(",", ".")
    try:
        return float(cleaned or 0)
    except ValueError:
        return 0.0


@app.post("/shipments/{ship_id}/documents/{doc_id}/approve-ocr", response_model=schemas.ShipmentDocumentOut)
def approve_document_ocr(
    ship_id: str, doc_id: str, payload: schemas.OcrApproveIn,
    db: Session = Depends(get_db), user=Depends(auth.get_current_user),
):
    ship = get_ship(db, ship_id, user)
    _ensure_ship_mutable(ship, "duyệt OCR tài liệu")
    doc = db.get(models.ShipmentDocument, doc_id)
    if doc is None or doc.shipment_id != ship_id:
        raise HTTPException(404, "Không tìm thấy tài liệu.")
    fields = payload.fields if payload.fields is not None else (doc.ocr_fields or [])
    if doc.ocr_status != "done":
        raise HTTPException(422, "Tài liệu chưa có kết quả OCR để duyệt.")
    if not fields:
        raise HTTPException(422, "Không có trường OCR để duyệt.")
    mapped: dict[str, Any] = {}
    for field in fields:
        label = str(field.get("label", "")).lower()
        value = str(field.get("value", "")).strip()
        if not value:
            continue
        if any(k in label for k in ("invoice no", "số hoá đơn", "so hoa don", "số hóa đơn")):
            mapped["invoice_no"] = value
        elif any(k in label for k in ("invoice amount", "total", "tổng giá trị", "trị giá", "tong gia tri")):
            num = _parse_ocr_number(value)
            if num > 0:
                mapped["invoice_amount"] = num
        elif any(k in label for k in ("hs code", "mã hs", "ma hs")):
            mapped["hs_code"] = value
        elif any(k in label for k in ("gross weight", "trọng lượng", "trong luong")):
            num = _parse_ocr_number(value)
            if num > 0:
                mapped["gross_kg"] = num
        elif any(k in label for k in ("cbm", "thể tích", "the tich")):
            num = _parse_ocr_number(value)
            if num > 0:
                mapped["cbm"] = num
        elif any(k in label for k in ("mô tả", "description", "tên hàng", "ten hang")):
            mapped["cargo"] = value[:160]
    doc.ocr_approved = True
    doc.ocr_approved_by = user.name
    doc.ocr_approved_at = now_stamp()
    doc.ocr_approved_fields = fields
    if payload.apply_to_shipment and mapped:
        for key, value in mapped.items():
            setattr(ship, key, value)
        ship.updated_at = now_stamp()
    log_audit(db, user, "Duyệt OCR tài liệu", "shipment_document", doc.id, {"shipmentId": ship_id, "fields": len(fields), "applied": mapped, "note": payload.note})
    db.commit()
    db.refresh(doc)
    return _doc_out(doc)


@app.post("/shipments/{ship_id}/documents/{doc_id}/verify-pod", response_model=schemas.ShipmentDocumentOut)
def verify_pod_document(
    ship_id: str,
    doc_id: str,
    payload: schemas.PodVerifyIn,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    """Xác minh POD thủ công: lưu người ký, ngày ký, người xác minh và mã băm chứng cứ (SHA-256)."""
    _ensure_ship_mutable(get_ship(db, ship_id, user), "xác minh POD")
    doc = db.get(models.ShipmentDocument, doc_id)
    if doc is None or doc.shipment_id != ship_id:
        raise HTTPException(404, "Không tìm thấy tài liệu.")
    if (doc.category or "other") != "pod":
        raise HTTPException(422, "Chỉ tài liệu loại POD mới được xác minh.")
    if doc.pod_verified:
        raise HTTPException(409, "POD đã được xác minh.")
    valid, missing = ocr.pod_fields_valid(doc.ocr_fields)
    if not valid:
        raise HTTPException(422, f"POD thiếu trường OCR bắt buộc: {', '.join(missing) or 'không đủ 2/3 trường'}.")
    try:
        data = storage.load_bytes(doc.storage_key)
    except FileNotFoundError as exc:
        raise HTTPException(404, "Không tìm thấy tệp lưu trữ.") from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, f"Không đọc được tệp: {exc}") from exc
    signed_at = payload.signed_at or today()
    evidence = f"{payload.signer_name}|{signed_at}|".encode("utf-8") + data
    doc.pod_verified = True
    doc.pod_verified_by = user.name
    doc.pod_verified_at = now_stamp()
    doc.pod_signed_by = payload.signer_name
    doc.pod_signed_at = signed_at
    doc.pod_signature_hash = hashlib.sha256(evidence).hexdigest()
    log_audit(
        db,
        user,
        "Xác minh POD",
        "shipment",
        ship_id,
        {
            "documentId": doc.id,
            "podSignedBy": doc.pod_signed_by,
            "podSignedAt": doc.pod_signed_at,
            "podSignatureHash": doc.pod_signature_hash,
            "note": payload.note,
        },
    )
    db.commit()
    db.refresh(doc)
    return _doc_out(doc)


@app.post("/shipments/{ship_id}/documents/{doc_id}/ocr", response_model=schemas.ShipmentDocumentOut)
def rerun_document_ocr(ship_id: str, doc_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    _ensure_ship_mutable(get_ship(db, ship_id, user), "chạy lại OCR")
    doc = db.get(models.ShipmentDocument, doc_id)
    if doc is None or doc.shipment_id != ship_id:
        raise HTTPException(404, "Không tìm thấy tài liệu.")
    try:
        data = storage.load_bytes(doc.storage_key)
    except FileNotFoundError as exc:
        raise HTTPException(404, "Không tìm thấy tệp lưu trữ.") from exc
    except Exception as exc:
        raise HTTPException(502, f"Không đọc được tệp: {exc}") from exc
    result = ocr.run_ocr(doc.name, doc.content_type, data)
    doc.ocr_status = result["status"]
    doc.ocr_confidence = result["confidence"]
    doc.ocr_fields = result["fields"]
    doc.ocr_provider = result.get("provider", doc.ocr_provider or "mock")
    log_audit(
        db,
        user,
        "Chạy OCR tài liệu",
        "shipment",
        ship_id,
        {"documentId": doc.id, "confidence": doc.ocr_confidence, "provider": doc.ocr_provider},
    )
    # OCR lại phải chạy lại quality gate của workflow (tạo task nếu chất lượng/trường yếu)
    workflow_engine.queue_event(
        db,
        "document.uploaded",
        "shipment",
        ship_id,
        {"shipmentId": ship_id, "customer": doc.name, "documentId": doc.id, "ocrRerun": True},
        actor=user,
    )
    db.commit()
    db.refresh(doc)
    _dispatch_outbox(db)
    return _doc_out(doc)


@app.get("/shipments/{ship_id}/documents/{doc_id}/download")
def download_document(ship_id: str, doc_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    get_ship(db, ship_id, user)
    doc = db.get(models.ShipmentDocument, doc_id)
    if doc is None or doc.shipment_id != ship_id:
        raise HTTPException(404, "Không tìm thấy tài liệu.")
    try:
        data = storage.load_bytes(doc.storage_key)
    except FileNotFoundError as exc:
        raise HTTPException(404, "Không tìm thấy tệp lưu trữ.") from exc
    except Exception as exc:
        raise HTTPException(502, f"Không đọc được tệp: {exc}") from exc
    ascii_name = re.sub(r"[^A-Za-z0-9._-]+", "_", doc.name) or "tai-lieu"
    headers = {
        "Content-Disposition": f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(doc.name)}",
        "X-Content-Type-Options": "nosniff",
    }
    return Response(content=data, media_type=doc.content_type or "application/octet-stream", headers=headers)


@app.delete("/shipments/{ship_id}/documents/{doc_id}", status_code=204)
def delete_document(ship_id: str, doc_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    _ensure_ship_mutable(get_ship(db, ship_id, user), "xoá tài liệu")
    doc = db.get(models.ShipmentDocument, doc_id)
    if doc is None or doc.shipment_id != ship_id:
        raise HTTPException(404, "Không tìm thấy tài liệu.")
    storage_key = doc.storage_key
    content_type = doc.content_type
    backup: bytes | None = None
    try:
        backup = storage.load_bytes(storage_key)
    except FileNotFoundError:
        backup = None
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, f"Không đọc được tệp trước khi xoá: {exc}") from exc
    try:
        storage.delete_object(storage_key)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, f"Không xoá được tệp lưu trữ: {exc}") from exc
    try:
        log_audit(db, user, "Xoá tài liệu", "shipment", ship_id, {"documentId": doc.id, "name": doc.name})
        db.delete(doc)
        db.commit()
    except Exception:
        db.rollback()
        if backup is not None:
            try:
                storage.save_bytes(storage_key, backup, content_type)
            except Exception:  # noqa: BLE001
                logger.exception("Không phục hồi được tệp sau khi commit xoá lỗi: %s", storage_key)
        raise
    return Response(status_code=204)


@app.get("/audit-logs", response_model=list[schemas.AuditLogOut])
def list_audit_logs(
    entity_type: str | None = Query(default=None, alias="entityType"),
    entity_id: str | None = Query(default=None, alias="entityId"),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    stmt = select(models.AuditLog)
    scope_clause = rbac.audit_scope_clause(user)
    if scope_clause is not None:
        stmt = stmt.where(scope_clause)
    if entity_type:
        stmt = stmt.where(models.AuditLog.entity_type == entity_type)
    if entity_id:
        stmt = stmt.where(models.AuditLog.entity_id == entity_id)
    return db.scalars(stmt.order_by(models.AuditLog.id.desc()).limit(limit)).all()


# ---------------- Cut-offs ----------------


@app.get("/cutoffs", response_model=list[schemas.CutOffOut])
def list_cutoffs(db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    stmt = select(models.CutOffDeadline).order_by(models.CutOffDeadline.id)
    scope_clause = rbac.cutoff_scope_clause(user)
    if scope_clause is not None:
        stmt = stmt.where(scope_clause)
    return db.scalars(stmt).all()


@app.patch("/cutoffs/{cutoff_id}", response_model=schemas.CutOffOut)
def update_cutoff(
    cutoff_id: str,
    payload: schemas.CutOffUpdate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    cutoff = get_or_404(db, models.CutOffDeadline, cutoff_id, "mốc cut-off")
    if not rbac.can_access_cutoff(db, user, cutoff):
        raise HTTPException(404, "Không tìm thấy mốc cut-off.")
    data = payload.model_dump(exclude_unset=True)
    if "docs_updated" in data and data["docs_updated"] is not None:
        val = bool(data["docs_updated"])
        cutoff.docs_updated = val
        # Legacy: docsUpdated điều khiển cả hai mốc nếu client cũ không gửi cờ riêng
        if "cfs_done" not in data:
            cutoff.cfs_done = val
        if "si_done" not in data:
            cutoff.si_done = val
    if "cfs_done" in data and data["cfs_done"] is not None:
        cutoff.cfs_done = bool(data["cfs_done"])
    if "si_done" in data and data["si_done"] is not None:
        cutoff.si_done = bool(data["si_done"])
    cutoff.docs_updated = bool(cutoff.cfs_done and cutoff.si_done)
    log_audit(
        db,
        user,
        "Cập nhật chứng từ cut-off",
        "cutoff",
        cutoff.id,
        {"shipmentId": cutoff.shipment_id, "docsUpdated": cutoff.docs_updated, "cfsDone": cutoff.cfs_done, "siDone": cutoff.si_done},
    )
    db.commit()
    db.refresh(cutoff)
    return cutoff


@app.post("/shipments/{ship_id}/cutoffs", response_model=schemas.CutOffOut, status_code=201)
def create_shipment_cutoff(
    ship_id: str,
    payload: schemas.CutOffCreate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, ship_id, user)
    _ensure_ship_mutable(ship, "tạo mốc cut-off")
    if not (payload.cfs_cutoff or payload.si_cutoff):
        raise HTTPException(422, "Cần ít nhất một mốc CFS hoặc SI.")
    existing = db.scalars(select(models.CutOffDeadline).where(models.CutOffDeadline.shipment_id == ship.id)).first()
    if existing is not None:
        raise HTTPException(409, "Lô này đã có mốc cut-off; hãy cập nhật mốc hiện có (CFS/SI riêng).")
    cutoff = models.CutOffDeadline(
        id=f"cut-{uuid.uuid4().hex[:10]}",
        shipment_id=ship.id,
        ops_id=ship.ops_id,
        customer=ship.customer,
        mode=payload.mode.strip(),
        cfs_cutoff=payload.cfs_cutoff.strip(),
        si_cutoff=payload.si_cutoff.strip(),
        docs_updated=False,
        cfs_done=False,
        si_done=False,
        docs_note=payload.docs_note.strip(),
    )
    db.add(cutoff)
    log_audit(db, user, "Tạo mốc cut-off", "cutoff", cutoff.id, {"shipmentId": ship.id, "cfsCutoff": cutoff.cfs_cutoff, "siCutoff": cutoff.si_cutoff})
    db.commit()
    db.refresh(cutoff)
    return cutoff


# ---------------- Contacts ----------------


@app.get("/contacts", response_model=list[schemas.ContactOut])
def list_contacts(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(
        select(models.Contact).where(models.Contact.deleted_at.is_(None)).order_by(models.Contact.id)
    ).all()


@app.post("/contacts", response_model=schemas.ContactOut, status_code=201)
def create_contact(
    payload: schemas.ContactCreate, db: Session = Depends(get_db), user=Depends(auth.get_current_user)
):
    new_id = next_id(db, models.Contact, "ct-", 100)
    contact = models.Contact(id=new_id, **payload.model_dump(), updated_at=today())
    db.add(contact)
    log_audit(db, user, "Thêm liên hệ", "contact", new_id, {"name": contact.name})
    db.commit()
    db.refresh(contact)
    return contact


@app.patch("/contacts/{contact_id}", response_model=schemas.ContactOut)
def update_contact(
    contact_id: str,
    payload: schemas.ContactUpdate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    contact = get_contact(db, contact_id)
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(contact, key, value)
    contact.updated_at = today()
    log_audit(db, user, "Cập nhật liên hệ", "contact", contact.id, {"fields": sorted(data.keys())})
    db.commit()
    db.refresh(contact)
    return contact


@app.delete("/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: str, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    """Xoá mềm: chuyển liên hệ vào thùng rác."""
    contact = get_contact(db, contact_id)
    contact.deleted_at = now_stamp()
    contact.updated_at = today()
    log_audit(db, admin, "Xoá liên hệ", "contact", contact.id, {"name": contact.name, "softDelete": True, "deletedAt": contact.deleted_at})
    db.commit()
    return Response(status_code=204)


@app.post("/contacts/{contact_id}/restore", response_model=schemas.ContactOut)
def restore_contact(contact_id: str, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    contact = db.get(models.Contact, contact_id)
    if contact is None:
        raise HTTPException(404, "Không tìm thấy liên hệ.")
    if contact.deleted_at is None:
        raise HTTPException(409, "Liên hệ không nằm trong thùng rác.")
    contact.deleted_at = None
    contact.updated_at = today()
    log_audit(db, admin, "Khôi phục liên hệ", "contact", contact.id, {"name": contact.name})
    db.commit()
    db.refresh(contact)
    return contact


@app.get("/trash", response_model=schemas.TrashOut)
def get_trash(db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    ship_stmt = select(models.Shipment).where(models.Shipment.deleted_at.is_not(None))
    scope_clause = rbac.shipment_scope_clause(user, include_deleted=True)
    if scope_clause is not None:
        ship_stmt = ship_stmt.where(scope_clause)
    ships = db.scalars(
        ship_stmt.order_by(models.Shipment.deleted_at.desc(), models.Shipment.id.desc())
    ).all()
    contacts = db.scalars(
        select(models.Contact)
        .where(models.Contact.deleted_at.is_not(None))
        .order_by(models.Contact.deleted_at.desc(), models.Contact.id.desc())
    ).all()
    return schemas.TrashOut(
        shipments=[schemas.ShipmentOut.model_validate(s) for s in ships],
        contacts=[schemas.ContactOut.model_validate(c) for c in contacts],
    )


@app.get("/ports", response_model=list[schemas.PortOut])
def list_ports(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.Port).where(models.Port.active.is_(True)).order_by(models.Port.code)).all()


@app.post("/ports", response_model=schemas.PortOut, status_code=201)
def create_port(
    payload: schemas.PortCreate,
    db: Session = Depends(get_db),
    admin=Depends(auth.require_admin),
):
    code = payload.code.strip().upper()
    if db.get(models.Port, code) is not None:
        raise HTTPException(409, f"Mã cảng {code} đã tồn tại.")
    port = models.Port(
        code=code,
        name=payload.name.strip(),
        country=payload.country.strip(),
        type=payload.type,
        aliases=[str(a).strip() for a in payload.aliases if str(a).strip()],
        active=True,
    )
    db.add(port)
    log_audit(db, admin, "Thêm cảng/địa điểm", "port", code, {"name": port.name, "type": port.type})
    db.commit()
    db.refresh(port)
    return port


@app.get("/fx-rates", response_model=list[schemas.FxRateOut])
def list_fx_rates(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    rows = db.scalars(select(models.FxRate).order_by(models.FxRate.code)).all()
    if not rows:
        quote_svc.seed_fx_rates(db)
        db.commit()
        rows = db.scalars(select(models.FxRate).order_by(models.FxRate.code)).all()
    return rows


@app.patch("/fx-rates/{code}", response_model=schemas.FxRateOut)
def update_fx_rate(code: str, payload: schemas.FxRateUpdate, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    row = db.get(models.FxRate, code.upper())
    if row is None:
        row = models.FxRate(code=code.upper(), name=code.upper(), rate_to_vnd=payload.rate_to_vnd)
    if payload.name is not None:
        row.name = payload.name.strip()
    row.rate_to_vnd = payload.rate_to_vnd
    row.updated_at = now_stamp()
    db.add(row)
    log_audit(db, admin, "Cập nhật tỷ giá", "fx_rate", row.code, {"rateToVnd": row.rate_to_vnd})
    db.commit()
    db.refresh(row)
    return row


@app.post("/public-links", response_model=schemas.PublicLinkOut, status_code=201)
def create_public_link(payload: schemas.PublicLinkCreate, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    if payload.kind == "shipment":
        get_ship(db, payload.target_id, user)
    else:
        _get_quote(db, payload.target_id, user)
    token = secrets.token_urlsafe(32)
    expires = (datetime.now() + timedelta(hours=payload.expires_hours)).isoformat(timespec="seconds")
    row = models.PublicLink(token=token, kind=payload.kind, target_id=payload.target_id, expires_at=expires, created_at=now_stamp(), created_by=user.name, revoked=False)
    db.add(row)
    log_audit(db, user, "Tạo link khách", "public_link", token[:12], {"kind": row.kind, "targetId": row.target_id, "expiresAt": expires})
    db.commit()
    return {"token": token, "kind": row.kind, "target_id": row.target_id, "expires_at": expires, "created_at": row.created_at, "created_by": row.created_by, "url": f"/portal/{token}"}


@app.get("/public/portal/{token}", response_model=schemas.PublicPortalOut)
def public_portal(token: str, db: Session = Depends(get_db)):
    link = db.get(models.PublicLink, token)
    if link is None or link.revoked:
        raise HTTPException(404, "Liên kết không tồn tại hoặc đã bị thu hồi.")
    try:
        expires = datetime.fromisoformat(link.expires_at)
    except ValueError:
        raise HTTPException(410, "Liên kết không hợp lệ.")
    if datetime.now() > expires:
        raise HTTPException(410, "Liên kết đã hết hạn.")
    if link.kind == "shipment":
        ship = db.get(models.Shipment, link.target_id)
        if ship is None or ship.deleted_at is not None:
            raise HTTPException(404, "Không tìm thấy lô hàng.")
        docs = db.scalars(select(models.ShipmentDocument).where(models.ShipmentDocument.shipment_id == ship.id)).all()
        return {"kind": "shipment", "expires_at": link.expires_at, "shipment": {
            "id": ship.id, "customer": ship.customer, "route": ship.route, "mode": ship.mode, "stage": ship.stage,
            "etd": ship.etd, "eta": ship.eta, "carrier": ship.carrier, "vessel": ship.vessel, "voyage": ship.voyage,
            "bookingNo": ship.booking_no, "origin": ship.origin, "destination": ship.destination,
            "originPortCode": ship.origin_port_code, "destinationPortCode": ship.destination_port_code,
            "containers": ship.containers or [], "documents": [
                {"name": d.name, "kind": d.kind, "category": d.category, "size": d.size, "uploadedAt": d.uploaded_at} for d in docs
            ],
        }, "quote": None}
    quote = db.get(models.Quote, link.target_id)
    if quote is None:
        raise HTTPException(404, "Không tìm thấy báo giá.")
    quote_data = schemas.QuoteOut.model_validate(_quote_out(db, quote)).model_dump(by_alias=True)
    return {"kind": "quote", "expires_at": link.expires_at, "shipment": None, "quote": quote_data}


@app.post("/public/quote-requests", response_model=schemas.QuoteRequestSubmitOut, status_code=201)
def create_public_quote_request(payload: schemas.QuoteRequestCreate, db: Session = Depends(get_db)):
    # Honeypot: bot điền trường ẩn -> trả thành công nhưng không lưu.
    if (payload.website or "").strip():
        return {"ok": True, "id": None, "message": "Đã tiếp nhận yêu cầu. Chúng tôi sẽ liên hệ sớm."}
    now = now_stamp()
    rid = f"RQ-{datetime.now():%Y%m%d}-{uuid.uuid4().hex[:8].upper()}"
    row = models.QuoteRequest(
        id=rid, company=payload.company.strip(), contact_name=payload.contact_name.strip(), email=payload.email.strip(),
        phone=payload.phone.strip(), origin=payload.origin.strip(), destination=payload.destination.strip(),
        mode=payload.mode.strip().upper(), incoterm=payload.incoterm.strip().upper(), cargo=payload.cargo.strip(),
        gross_weight=payload.gross_weight, cbm=payload.cbm, message=payload.message.strip(), status="new",
        assigned_to="", notes="", source="website", created_at=now, updated_at=now,
    )
    db.add(row)
    realtime.queue_notification(
        db, "Yêu cầu báo giá công khai mới",
        f"{row.company} — {row.origin or '?'} → {row.destination or '?'} · {row.contact_name} ({row.email})",
        kind="lead", role="admin",
    )
    db.commit()
    return {"ok": True, "id": rid, "message": "Đã tiếp nhận yêu cầu. Chúng tôi sẽ liên hệ sớm."}


@app.get("/quote-requests", response_model=list[schemas.QuoteRequestOut])
def list_quote_requests(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    rows = db.scalars(select(models.QuoteRequest).order_by(models.QuoteRequest.created_at.desc(), models.QuoteRequest.id.desc()).limit(300)).all()
    return rows


@app.patch("/quote-requests/{request_id}", response_model=schemas.QuoteRequestOut)
def update_quote_request(request_id: str, payload: schemas.QuoteRequestUpdate, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    row = db.get(models.QuoteRequest, request_id)
    if row is None:
        raise HTTPException(404, "Không tìm thấy yêu cầu báo giá.")
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        if value is not None:
            setattr(row, key, value.strip() if isinstance(value, str) else value)
    row.updated_at = now_stamp()
    log_audit(db, user, "Cập nhật yêu cầu báo giá", "quote_request", row.id, {"status": row.status, "assignedTo": row.assigned_to})
    db.commit()
    db.refresh(row)
    return row


@app.get("/quotes", response_model=list[schemas.QuoteOut])
def list_quotes(status: str | None = None, q: str | None = None, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    stmt = select(models.Quote).order_by(models.Quote.updated_at.desc(), models.Quote.id.desc())
    if status:
        stmt = stmt.where(models.Quote.status == status)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(models.Quote.id.like(like), models.Quote.customer.like(like), models.Quote.sales_name.like(like)))
    rows = db.scalars(stmt.limit(300)).all()
    return [_quote_out(db, row) for row in rows if _quote_visible(db, user, row)]


@app.post("/quotes", response_model=schemas.QuoteOut, status_code=201)
def create_quote(payload: schemas.QuoteCreate, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    if payload.shipment_id:
        get_ship(db, payload.shipment_id, user)
    sales_name = (payload.sales_name or user.name).strip()
    initials = (payload.sales_initials or _quote_initials(sales_name)).strip().upper()
    now = now_stamp()
    quote = models.Quote(
        id=quote_svc.next_quote_id(db, initials), shipment_id=payload.shipment_id, customer=payload.customer.strip(),
        contact_id=payload.contact_id.strip(), sales_name=sales_name, sales_initials=initials,
        incoterm=payload.incoterm.strip().upper(), mode=payload.mode.strip().upper(), containers=[c.model_dump() for c in payload.containers],
        truck=payload.truck.strip(), gross_weight=payload.gross_weight, cbm=payload.cbm, origin=payload.origin.strip(),
        origin_port_code=payload.origin_port_code.strip().upper(), destination=payload.destination.strip(),
        destination_port_code=payload.destination_port_code.strip().upper(), carrier=payload.carrier.strip(), etd=payload.etd.strip(),
        transit_time=payload.transit_time.strip(), schedule=payload.schedule.strip(), free_time=payload.free_time.strip(),
        payment_terms=payload.payment_terms.strip(), valid_until=payload.valid_until.strip(), currency=payload.currency,
        fx_rates=payload.fx_rates or _quote_default_fx(db), discount_type=payload.discount_type, discount_value=payload.discount_value,
        vat_rate=payload.vat_rate, vat_scope=payload.vat_scope, remarks=payload.remarks, remarks_manual=payload.remarks_manual,
        status="draft", version=1, created_at=now, updated_at=now, created_by=user.name,
    )
    db.add(quote)
    db.flush()
    _replace_quote_lines(db, quote.id, payload.lines)
    _add_quote_version(db, quote, "Tạo mới", user.name)
    log_audit(db, user, "Tạo báo giá", "quote", quote.id, {"customer": quote.customer, "totalVnd": _quote_out(db, quote)["total_vnd"]})
    db.commit()
    db.refresh(quote)
    return _quote_out(db, quote)


@app.get("/quotes/{quote_id}", response_model=schemas.QuoteOut)
def get_quote(quote_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    return _quote_out(db, _get_quote(db, quote_id, user))


@app.patch("/quotes/{quote_id}", response_model=schemas.QuoteOut)
def update_quote(quote_id: str, payload: schemas.QuoteUpdate, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    quote = _get_quote(db, quote_id, user, lock=True)
    if payload.expected_version is not None and payload.expected_version != quote.version:
        raise HTTPException(409, "Báo giá đã được người khác cập nhật; hãy tải lại.")
    data = payload.model_dump(exclude_unset=True)
    data.pop("expected_version", None)
    lines = payload.lines
    data.pop("lines", None)
    for key, value in data.items():
        if value is None:
            continue
        if key == "shipment_id":
            if value:
                get_ship(db, value, user)
            setattr(quote, key, value or None)
        elif key == "containers":
            setattr(quote, key, [c if isinstance(c, dict) else c.model_dump() for c in value])
        elif key in ("customer", "contact_id", "sales_name", "sales_initials", "truck", "origin", "destination", "carrier", "transit_time", "schedule", "free_time", "payment_terms", "remarks"):
            setattr(quote, key, value.strip() if isinstance(value, str) else value)
        elif key in ("origin_port_code", "destination_port_code"):
            setattr(quote, key, value.strip().upper())
        elif key in ("incoterm", "mode"):
            setattr(quote, key, value.strip().upper() if isinstance(value, str) else value)
        else:
            setattr(quote, key, value)
    if lines is not None:
        _replace_quote_lines(db, quote.id, lines)
    quote.version += 1
    quote.updated_at = now_stamp()
    db.flush()
    _add_quote_version(db, quote, "Cập nhật", user.name)
    log_audit(db, user, "Cập nhật báo giá", "quote", quote.id, {"version": quote.version, "status": quote.status})
    db.commit()
    db.refresh(quote)
    return _quote_out(db, quote)


@app.post("/quotes/{quote_id}/duplicate", response_model=schemas.QuoteOut, status_code=201)
def duplicate_quote(quote_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    src = _get_quote(db, quote_id, user, lock=True)
    now = now_stamp()
    initials = src.sales_initials or _quote_initials(src.sales_name)
    new = models.Quote(
        id=quote_svc.next_quote_id(db, initials), shipment_id=src.shipment_id, customer=src.customer, contact_id=src.contact_id,
        sales_name=src.sales_name, sales_initials=initials, incoterm=src.incoterm, mode=src.mode, containers=src.containers or [],
        truck=src.truck, gross_weight=src.gross_weight, cbm=src.cbm, origin=src.origin, origin_port_code=src.origin_port_code,
        destination=src.destination, destination_port_code=src.destination_port_code, carrier=src.carrier, etd=src.etd,
        transit_time=src.transit_time, schedule=src.schedule, free_time=src.free_time, payment_terms=src.payment_terms,
        valid_until=src.valid_until, currency=src.currency, fx_rates=src.fx_rates or {}, discount_type=src.discount_type,
        discount_value=src.discount_value, vat_rate=src.vat_rate, vat_scope=src.vat_scope, remarks=src.remarks,
        remarks_manual=src.remarks_manual, status="draft", version=1, created_at=now, updated_at=now, created_by=user.name,
    )
    db.add(new)
    db.flush()
    for line in _quote_lines(db, src.id):
        db.add(models.QuoteLine(quote_id=new.id, id=f"QL-{uuid.uuid4().hex[:16]}", segment=line.segment, description=line.description,
                                qty=line.qty, unit=line.unit, currency=line.currency, unit_price=line.unit_price,
                                responsibility=line.responsibility, optional=line.optional, incoterm=line.incoterm, sort_order=line.sort_order))
    _add_quote_version(db, new, f"Nhân bản từ {src.id}", user.name)
    log_audit(db, user, "Nhân bản báo giá", "quote", new.id, {"source": src.id})
    db.commit()
    db.refresh(new)
    return _quote_out(db, new)


@app.post("/quotes/{quote_id}/send", response_model=schemas.QuoteOut)
def send_quote(quote_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    quote = _get_quote(db, quote_id, user, lock=True)
    if quote.status in ("accepted", "rejected", "expired"):
        raise HTTPException(409, "Không thể gửi báo giá ở trạng thái hiện tại.")
    quote.status = "sent"
    quote.version += 1
    quote.updated_at = now_stamp()
    db.flush()
    _add_quote_version(db, quote, "Gửi khách", user.name)
    log_audit(db, user, "Gửi báo giá", "quote", quote.id, {"version": quote.version})
    db.commit()
    db.refresh(quote)
    return _quote_out(db, quote)


@app.post("/quotes/{quote_id}/email")
def email_quote(quote_id: str, payload: schemas.QuoteEmailIn, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    quote = _get_quote(db, quote_id, user)
    contact = db.get(models.Contact, quote.contact_id) if quote.contact_id else None
    to = (payload.to or (contact.email if contact else "") or "").strip()
    if not to:
        raise HTTPException(422, "Thiếu email người nhận (nhập email hoặc gắn contact có email).")
    subject = payload.subject.strip() or f"Báo giá {quote.id} — {quote.customer}"
    body = payload.message.strip() or (
        f"Kính gửi {contact.name if contact else quote.customer},\n\n"
        f"Vui lòng xem báo giá {quote.id}: {quote.origin} → {quote.destination}, Incoterm {quote.incoterm}.\n"
        f"Tổng giá trị: {_quote_out(db, quote)['total_vnd']:,.0f} VND.\n\nTrân trọng,\n{quote.sales_name}"
    )
    from . import gmail
    provider = gmail.resolve_send_provider()
    with gmail.use_provider(provider):
        try:
            gmail._ensure_allowed_for_live()
        except gmail.GmailNotConfigured as exc:
            raise HTTPException(503, str(exc)) from exc
        except gmail.GmailAuthBlocked as exc:
            raise HTTPException(409, str(exc)) from exc
        try:
            result = gmail.send_email(to, subject, body)
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(502, f"Gửi email lỗi: {exc}") from exc
    if result.get("refused") or result.get("status") == "failed":
        raise HTTPException(502, result.get("message") or "Gửi email thất bại.")
    log_audit(db, user, "Gửi email báo giá", "quote", quote.id, {"to": to, "provider": provider, "messageId": result.get("message_id", "")})
    db.commit()
    return {"status": "sent", "to": to, "provider": provider, "messageId": result.get("message_id", "")}


@app.delete("/quotes/{quote_id}", status_code=204)
def delete_quote(quote_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    quote = _get_quote(db, quote_id, user, lock=True)
    if not rbac.is_admin(user) and quote.created_by != user.name:
        raise HTTPException(403, "Chỉ admin hoặc người tạo được xoá báo giá.")
    for row in db.scalars(select(models.QuoteLine).where(models.QuoteLine.quote_id == quote.id)).all():
        db.delete(row)
    for row in db.scalars(select(models.QuoteVersion).where(models.QuoteVersion.quote_id == quote.id)).all():
        db.delete(row)
    db.delete(quote)
    log_audit(db, user, "Xoá báo giá", "quote", quote_id, {"customer": quote.customer})
    db.commit()
    return Response(status_code=204)


@app.get("/quotes/{quote_id}/versions", response_model=list[schemas.QuoteVersionOut])
def list_quote_versions(quote_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    _get_quote(db, quote_id, user)
    rows = db.scalars(select(models.QuoteVersion).where(models.QuoteVersion.quote_id == quote_id).order_by(models.QuoteVersion.version.desc())).all()
    return rows


@app.get("/quotes/{quote_id}/document-suggestions", response_model=schemas.DocumentSuggestionsOut)
def quote_document_suggestions(quote_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    quote = _get_quote(db, quote_id, user)
    return route_docs.suggest_documents(db, quote.origin, quote.destination, quote.origin_port_code, quote.destination_port_code)


@app.get("/shipments/{ship_id}/document-suggestions", response_model=schemas.DocumentSuggestionsOut)
def shipment_document_suggestions(ship_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    ship = get_ship(db, ship_id, user)
    return route_docs.suggest_documents(db, ship.origin, ship.destination, ship.origin_port_code, ship.destination_port_code)


@app.get("/route-document-suggestions", response_model=schemas.DocumentSuggestionsOut)
def route_document_suggestions(
    origin: str = "",
    destination: str = "",
    originPortCode: str = "",
    destinationPortCode: str = "",
    db: Session = Depends(get_db),
    _user=Depends(auth.get_current_user),
):
    return route_docs.suggest_documents(db, origin, destination, originPortCode, destinationPortCode)


# ---------------- Carriers, claims, debit notes, workflows, vision ----------------


@app.get("/carriers", response_model=list[schemas.CarrierOut])
def list_carriers(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.Carrier).order_by(models.Carrier.id)).all()


@app.post("/carriers", response_model=schemas.CarrierOut, status_code=201)
def create_carrier(
    payload: schemas.CarrierCreate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    """Thêm mã hãng tàu thủ công vào danh mục (mã chuẩn hóa uppercase, chống trùng không phân biệt hoa thường)."""
    code = payload.code.strip().upper()
    exists = db.scalars(
        select(models.Carrier).where(func.lower(models.Carrier.code) == code.lower())
    ).first()
    if exists is not None:
        raise HTTPException(409, f"Mã hãng tàu {code} đã tồn tại.")
    new_id = next_id(db, models.Carrier, "car-", 8)
    carrier = models.Carrier(
        id=new_id,
        name=payload.name.strip(),
        code=code,
        category=payload.category.strip(),
        routes=payload.routes.strip(),
        status="ok",
        status_text="Thủ công",
    )
    db.add(carrier)
    log_audit(db, user, "Thêm hãng tàu", "carrier", new_id, {"code": code, "name": carrier.name})
    db.commit()
    db.refresh(carrier)
    return carrier


def _claim_accessible(db: Session, user, claim: models.Claim) -> bool:
    if rbac.is_admin(user):
        return True
    if not claim.shipment_id:
        return False
    ship = db.get(models.Shipment, claim.shipment_id)
    if ship is None or ship.deleted_at is not None:
        return False
    return rbac.can_access_shipment(db, user, ship)


@app.get("/claims", response_model=list[schemas.ClaimOut])
def list_claims(db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    stmt = select(models.Claim)
    if not rbac.is_admin(user):
        stmt = stmt.where(
            models.Claim.shipment_id.isnot(None),
            models.Claim.shipment_id.in_(rbac.shipment_ids_subquery(user)),
        )
    return db.scalars(stmt.order_by(models.Claim.id)).all()


@app.post("/claims", response_model=schemas.ClaimOut, status_code=201)
def create_claim(
    payload: schemas.ClaimCreate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, payload.shipment_id.strip(), user)
    now = datetime.now().strftime("%d/%m/%Y %H:%M")
    claim = models.Claim(
        id=f"CLM-{datetime.now().year}-{uuid.uuid4().hex[:6].upper()}",
        date=now,
        shipment=ship.id,
        shipment_id=ship.id,
        vendor=payload.vendor,
        type=payload.type,
        severity=payload.severity,
        desc=payload.desc,
        value_m=payload.value_m,
        status="open",
        version=1,
        updated_at=now,
        updated_by=user.name,
    )
    db.add(claim)
    log_audit(db, user, "Tạo claim", "claim", claim.id, {"shipmentId": ship.id, "status": "open", "severity": claim.severity, "type": claim.type})
    db.commit()
    db.refresh(claim)
    return claim


@app.patch("/claims/{claim_id}", response_model=schemas.ClaimOut)
def update_claim(
    claim_id: str,
    payload: schemas.ClaimUpdate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    claim = db.scalars(select(models.Claim).where(models.Claim.id == claim_id).with_for_update()).first()
    if claim is None or not _claim_accessible(db, user, claim):
        raise HTTPException(404, "Không tìm thấy claim.")
    # Idempotent retry: đã ở đúng trạng thái đích thì trả về, không audit trùng
    if payload.status == claim.status:
        return claim
    if payload.expected_version is not None and payload.expected_version != claim.version:
        raise HTTPException(409, "Claim đã được cập nhật bởi người khác; hãy tải lại.")
    if claim.status == "closed":
        raise HTTPException(409, "Claim đã đóng — không thể thay đổi trạng thái.")
    allowed = {"open": {"in_progress", "closed"}, "in_progress": {"closed"}}
    if payload.status not in allowed.get(claim.status, set()):
        raise HTTPException(409, f"Không thể chuyển claim từ {claim.status} sang {payload.status}.")
    if payload.status == "closed" and not payload.reason:
        raise HTTPException(422, "Cần nhập lý do khi đóng claim.")
    if claim.shipment_id:
        ship = db.get(models.Shipment, claim.shipment_id)
        if ship is None or ship.deleted_at is not None:
            raise HTTPException(409, "Lô của claim đã bị xoá mềm — không thể cập nhật claim.")
    before = claim.status
    claim.status = payload.status
    claim.version = int(claim.version or 1) + 1
    claim.updated_at = datetime.now().strftime("%d/%m/%Y %H:%M")
    claim.updated_by = user.name
    action = "Đóng claim" if payload.status == "closed" else "Nhận xử lý claim"
    log_audit(
        db,
        user,
        action,
        "claim",
        claim.id,
        {
            "shipmentId": claim.shipment_id or "",
            "beforeStatus": before,
            "afterStatus": claim.status,
            "reason": payload.reason,
            "version": claim.version,
        },
    )
    db.commit()
    db.refresh(claim)
    return claim


@app.get("/debit-notes", response_model=list[schemas.DebitNoteOut])
def list_debit_notes(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.DebitNote).order_by(models.DebitNote.id)).all()


@app.post("/debit-notes/{note_id}/reconcile", response_model=schemas.DebitNoteReconcileOut)
def reconcile_debit_note(
    note_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)
):
    note = db.scalars(select(models.DebitNote).where(models.DebitNote.id == note_id).with_for_update()).first()
    if note is None:
        raise HTTPException(404, "Không tìm thấy Debit Note.")
    already = note.status == "audited"
    if not already:
        history = list(note.audit_history or [])
        snapshot = {
            "version": len(history) + 1,
            "code": note.code,
            "vendor": note.vendor,
            "shipment": note.shipment,
            "submittedDate": note.submitted_date,
            "items": note.items or [],
            "billedAmountM": note.billed_amount_m,
            "aiVerifiedAmountM": note.ai_verified_amount_m,
            "discrepancyM": note.discrepancy_m,
            "auditedAt": now_stamp(),
            "auditedBy": user.name,
        }
        history.append(snapshot)
        note.audit_history = history
    note.status = "audited"
    log_audit(db, user, "Đối soát Debit Note", "debit_note", note.id, {"status": "audited", "discrepancyM": note.discrepancy_m, "auditVersion": len(note.audit_history or [])})
    if not already:
        workflow_engine.queue_event(
            db,
            "debit_note.reconciled",
            "debit_note",
            note.id,
            {"noteId": note.id, "noteCode": note.code, "discrepancyM": float(note.discrepancy_m or 0), "shipment": note.shipment},
            actor=user,
        )
    db.commit()
    db.refresh(note)
    _dispatch_outbox(db)
    if already:
        message = f"{note.code} đã được đối soát trước đó."
    else:
        message = f"Đã đối soát {note.code} — phát hiện chênh lệch {note.discrepancy_m:g} Tr cần điều chỉnh."
    return schemas.DebitNoteReconcileOut(note=schemas.DebitNoteOut.model_validate(note), message=message)


@app.get("/workflows", response_model=list[schemas.WorkflowOut])
def list_workflows(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.Workflow).order_by(models.Workflow.id)).all()


@app.patch("/workflows/{workflow_id}", response_model=schemas.WorkflowOut)
def update_workflow(
    workflow_id: str,
    payload: schemas.WorkflowUpdate,
    db: Session = Depends(get_db),
    admin=Depends(auth.require_admin),
):
    wf = get_or_404(db, models.Workflow, workflow_id, "quy trình")
    wf.active = payload.active
    log_audit(db, admin, "Bật/tắt quy trình", "workflow", wf.id, {"active": wf.active})
    db.commit()
    db.refresh(wf)
    return wf


@app.post("/workflows/{workflow_id}/run", response_model=schemas.WorkflowRunOut)
def run_workflow(
    workflow_id: str,
    payload: schemas.WorkflowRunIn | None = None,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    wf = get_or_404(db, models.Workflow, workflow_id, "quy trình")
    if not wf.active and user.role != "admin":
        raise HTTPException(403, "Quy trình đang tắt — chỉ Quản trị được chạy thử.")
    if payload is None or not payload.shipment_id:
        raise HTTPException(422, "Phải chọn lô hàng cho quy trình này.")
    get_ship(db, payload.shipment_id, user)
    try:
        context = workflow_engine.build_manual_context(db, wf, payload.shipment_id)
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    run = workflow_engine.run_workflow(db, wf, "manual", context, user)
    db.refresh(wf)
    log_audit(db, user, "Chạy thử quy trình", "workflow", wf.id, {"runId": run.id, "status": run.status, "steps": len(run.steps)})
    db.commit()
    return schemas.WorkflowRunOut(
        workflow=schemas.WorkflowOut.model_validate(wf),
        message=f'Đã chạy thử "{wf.name}" — {wf.runs_today} lượt hôm nay (thực thi {len(run.steps)} bước, trạng thái {run.status}).',
        run=schemas.WorkflowRunDetailOut.model_validate(run),
    )


@app.get("/workflow-runs", response_model=list[schemas.WorkflowRunDetailOut])
def list_workflow_runs(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    stmt = select(models.WorkflowRun)
    scope_clause = rbac.workflow_run_scope_clause(user)
    if scope_clause is not None:
        stmt = stmt.where(scope_clause)
    return db.scalars(
        stmt.order_by(models.WorkflowRun.created_epoch.desc(), models.WorkflowRun.id.desc()).limit(limit)
    ).all()


@app.delete("/workflow-runs/{run_id}", status_code=204)
def delete_workflow_run(run_id: str, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    run = db.get(models.WorkflowRun, run_id)
    if run is None:
        raise HTTPException(404, "Không tìm thấy lần chạy workflow.")
    db.delete(run)
    log_audit(db, admin, "Xoá lần chạy workflow", "workflow_run", run_id, {"workflowId": run.workflow_id, "status": run.status})
    db.commit()
    return Response(status_code=204)


@app.get("/workflows/{workflow_id}/runs", response_model=list[schemas.WorkflowRunDetailOut])
def list_runs_for_workflow(
    workflow_id: str,
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    get_or_404(db, models.Workflow, workflow_id, "quy trình")
    stmt = select(models.WorkflowRun).where(models.WorkflowRun.workflow_id == workflow_id)
    scope_clause = rbac.workflow_run_scope_clause(user)
    if scope_clause is not None:
        stmt = stmt.where(scope_clause)
    return db.scalars(
        stmt.order_by(models.WorkflowRun.created_epoch.desc(), models.WorkflowRun.id.desc()).limit(limit)
    ).all()


def _email_provider_label(provider: str) -> str:
    return "Outlook" if provider == "outlook" else "Gmail"


def _email_status_for(provider: str) -> dict:
    with gmail.use_provider(provider):
        return gmail.status()


def _email_intake_for(db: Session, provider: str, limit: int, user=None):
    stmt = select(models.EmailIntake).where(models.EmailIntake.provider == provider)
    if user is not None and not rbac.is_admin(user):
        stmt = stmt.where(
            models.EmailIntake.shipment_id.in_(rbac.shipment_ids_subquery(user, include_deleted=True))
        )
    return db.scalars(
        stmt.order_by(models.EmailIntake.processed_at.desc(), models.EmailIntake.id.desc()).limit(limit)
    ).all()


def _email_sync_for(db: Session, provider: str, user):
    with gmail.use_provider(provider):
        return gmail.sync_inbox(db, actor=user)


def _email_test_for(provider: str) -> dict:
    with gmail.use_provider(provider):
        return gmail.test_connection()


def _email_send_for(provider: str, payload: schemas.GmailSendIn) -> dict:
    with gmail.use_provider(provider):
        return gmail.send_email(payload.to, payload.subject, payload.body, payload.cc)


def _email_routes(prefix: str, provider: str) -> None:
    label = _email_provider_label(provider)

    @app.get(f"{prefix}/status", response_model=schemas.GmailStatusOut, name=f"{provider}_status")
    def _status(_user=Depends(auth.get_current_user)):
        return _email_status_for(provider)

    @app.get(f"{prefix}/intake", response_model=list[schemas.EmailIntakeOut], name=f"{provider}_intake")
    def _intake(
        limit: int = Query(default=20, ge=1, le=100),
        db: Session = Depends(get_db),
        user=Depends(auth.get_current_user),
    ):
        return _email_intake_for(db, provider, limit, user)

    @app.post(f"{prefix}/sync", response_model=schemas.GmailSyncOut, name=f"{provider}_sync")
    def _sync(db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
        try:
            return _email_sync_for(db, provider, user)
        except gmail.GmailAuthBlocked as exc:
            raise HTTPException(403, str(exc)) from exc
        except gmail.GmailNotConfigured as exc:
            raise HTTPException(503, str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(502, f"Không đồng bộ được {label}: {exc}") from exc

    @app.post(f"{prefix}/test-connection", response_model=schemas.GmailConnectionTestOut, name=f"{provider}_test")
    def _test(_admin=Depends(auth.require_admin)):
        try:
            return _email_test_for(provider)
        except gmail.GmailAuthBlocked as exc:
            raise HTTPException(403, str(exc)) from exc
        except gmail.GmailNotConfigured as exc:
            raise HTTPException(503, str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(502, f"Kiểm tra kết nối {label} lỗi: {exc}") from exc

    @app.post(f"{prefix}/send", response_model=schemas.GmailSendOut, name=f"{provider}_send")
    def _send(payload: schemas.GmailSendIn, admin=Depends(auth.require_admin), db: Session = Depends(get_db)):
        try:
            result = _email_send_for(provider, payload)
        except gmail.GmailAuthBlocked as exc:
            raise HTTPException(403, str(exc)) from exc
        except gmail.GmailNotConfigured as exc:
            raise HTTPException(503, str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(502, f"Gửi email lỗi: {exc}") from exc
        log_audit(
            db,
            admin,
            "Gửi email",
            "email",
            result.get("message_id", ""),
            {"to": payload.to, "subject": payload.subject[:200], "provider": provider},
        )
        db.commit()
        return result


_email_routes("/email", "gmail")
_email_routes("/outlook", "outlook")


@app.get("/vision-feeds", response_model=list[schemas.VisionFeedOut])
def list_vision_feeds(db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    stmt = select(models.VisionFeed).order_by(models.VisionFeed.id)
    if not rbac.is_admin(user):
        stmt = stmt.where(
            models.VisionFeed.shipment_id.isnot(None),
            models.VisionFeed.shipment_id.in_(rbac.shipment_ids_subquery(user)),
        )
    return db.scalars(stmt).all()


@app.post("/vision-feeds", response_model=schemas.VisionFeedOut, status_code=201)
def create_vision_feed(
    payload: schemas.VisionFeedCreate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, payload.shipment_id, user)
    feed = models.VisionFeed(
        id=f"VIS-{uuid.uuid4().hex[:6].upper()}",
        shipment_id=ship.id,
        name=payload.name,
        status=payload.status,
        metric_left=payload.metric_left,
        metric_right=payload.metric_right,
        last_alert=payload.last_alert,
        zones=[],
    )
    db.add(feed)
    log_audit(db, user, "Thêm kiểm tra Vision", "shipment", ship.id, {"feedId": feed.id, "name": feed.name, "status": feed.status})
    db.commit()
    db.refresh(feed)
    return feed


# ---------------- Feature parity: CSV danh bạ, rate card, Debit Note CRUD, thông báo ----------------


@app.get("/contacts/export")
def export_contacts(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    buf = io.StringIO()
    fields = ["id", "name", "group", "contactName", "title", "phone", "email", "zalo", "address", "tags", "notes", "relatedShipments", "updatedAt"]
    writer = csv.DictWriter(buf, fieldnames=fields)
    writer.writeheader()
    contacts = db.scalars(select(models.Contact).where(models.Contact.deleted_at.is_(None)).order_by(models.Contact.id)).all()
    for c in contacts:
        writer.writerow(
            {
                "id": c.id,
                "name": c.name,
                "group": c.group,
                "contactName": c.contact_name,
                "title": c.title,
                "phone": c.phone,
                "email": c.email,
                "zalo": c.zalo,
                "address": c.address,
                "tags": ";".join(c.tags or []),
                "notes": c.notes,
                "relatedShipments": ";".join(c.related_shipments or []),
                "updatedAt": c.updated_at,
            }
        )
    # BOM để Excel mở đúng tiếng Việt
    content = ("\ufeff" + buf.getvalue()).encode("utf-8")
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="contacts.csv"'},
    )


@app.post("/contacts/import", response_model=schemas.ContactImportOut)
async def import_contacts(file: UploadFile = File(...), db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    raw = await file.read(2 * 1024 * 1024 + 1)
    if len(raw) > 2 * 1024 * 1024:
        raise HTTPException(413, "Tệp CSV vượt quá 2 MB.")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(400, "Tệp CSV phải mã hoá UTF-8.") from exc
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or "name" not in reader.fieldnames:
        raise HTTPException(400, "CSV thiếu cột bắt buộc: name.")

    existing = db.scalars(select(models.Contact).where(models.Contact.deleted_at.is_(None))).all()
    by_email = {c.email.strip().lower(): c for c in existing if c.email and c.email.strip()}
    created = updated = skipped = 0
    errors: list[dict] = []
    for idx, row in enumerate(reader, start=2):
        try:
            name = (row.get("name") or "").strip()
            if len(name) < 2:
                raise ValueError("Tên phải có ít nhất 2 ký tự")
            group = (row.get("group") or "customer").strip() or "customer"
            if group not in schemas.CONTACT_GROUPS:
                raise ValueError(f"Nhóm không hợp lệ: {group}")
            email = (row.get("email") or "").strip()
            if email and not schemas.EMAIL_RE.match(email):
                raise ValueError("Email không hợp lệ")
            payload = {
                "name": name,
                "group": group,
                "contact_name": (row.get("contactName") or "").strip(),
                "title": (row.get("title") or "").strip(),
                "phone": (row.get("phone") or "").strip(),
                "email": email,
                "zalo": (row.get("zalo") or "").strip(),
                "address": (row.get("address") or "").strip(),
                "tags": _split_multi(row.get("tags")),
                "notes": (row.get("notes") or "").strip(),
                "related_shipments": _split_multi(row.get("relatedShipments")),
            }
            target = by_email.get(email.lower()) if email else None
            if target is not None:
                for key, value in payload.items():
                    setattr(target, key, value)
                target.updated_at = today()
                updated += 1
            else:
                new_id = next_id(db, models.Contact, "ct-", 100)
                contact = models.Contact(id=new_id, **payload, updated_at=today())
                db.add(contact)
                db.flush()
                if email:
                    by_email[email.lower()] = contact
                created += 1
        except ValueError as exc:
            skipped += 1
            if len(errors) < 50:
                errors.append({"row": idx, "message": str(exc)})
    log_audit(db, user, "Nhập CSV liên hệ", "contact", "import", {"created": created, "updated": updated, "skipped": skipped})
    db.commit()
    return {"created": created, "updated": updated, "skipped": skipped, "errors": errors}


@app.get("/rate-cards", response_model=list[schemas.RateCardOut])
def list_rate_cards(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.RateCard).order_by(models.RateCard.id)).all()


@app.post("/rate-cards", response_model=schemas.RateCardOut, status_code=201)
def create_rate_card(payload: schemas.RateCardCreate, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    card = models.RateCard(id=f"rc-{uuid.uuid4().hex[:6]}", **payload.model_dump())
    db.add(card)
    log_audit(db, admin, "Thêm rate card", "rate_card", card.id, {"mode": card.mode, "kind": card.kind})
    db.commit()
    db.refresh(card)
    return card


@app.patch("/rate-cards/{card_id}", response_model=schemas.RateCardOut)
def update_rate_card(card_id: str, payload: schemas.RateCardUpdate, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    card = get_or_404(db, models.RateCard, card_id, "rate card")
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(card, key, value)
    log_audit(db, admin, "Cập nhật rate card", "rate_card", card.id, {"fields": sorted(data.keys())})
    db.commit()
    db.refresh(card)
    return card


@app.delete("/rate-cards/{card_id}", status_code=204)
def delete_rate_card(card_id: str, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    card = get_or_404(db, models.RateCard, card_id, "rate card")
    log_audit(db, admin, "Xoá rate card", "rate_card", card.id, {"mode": card.mode})
    db.delete(card)
    db.commit()
    return Response(status_code=204)


@app.post("/debit-notes", response_model=schemas.DebitNoteOut, status_code=201)
def create_debit_note(payload: schemas.DebitNoteCreate, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    items, billed, verified, discrepancy = _compute_debit_items(payload.items)
    new_id = next_id(db, models.DebitNote, "DN-2026-", 900)
    note = models.DebitNote(
        id=new_id,
        code=payload.code.strip(),
        vendor=payload.vendor.strip(),
        shipment=payload.shipment.strip(),
        submitted_date=payload.submitted_date or today(),
        billed_amount_m=billed,
        ai_verified_amount_m=verified,
        discrepancy_m=discrepancy,
        status="pending_audit",
        items=items,
    )
    db.add(note)
    log_audit(db, user, "Thêm Debit Note", "debit_note", new_id, {"code": note.code, "discrepancyM": discrepancy})
    db.commit()
    db.refresh(note)
    return note


@app.patch("/debit-notes/{note_id}", response_model=schemas.DebitNoteOut)
def update_debit_note(note_id: str, payload: schemas.DebitNoteUpdate, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    note = db.scalars(select(models.DebitNote).where(models.DebitNote.id == note_id).with_for_update()).first()
    if note is None:
        raise HTTPException(404, "Không tìm thấy Debit Note.")
    data = payload.model_dump(exclude_unset=True)
    changed: list[str] = []
    if "items" in data and payload.items is not None:
        items, billed, verified, discrepancy = _compute_debit_items(payload.items)
        if note.items != items or note.discrepancy_m != discrepancy:
            changed.append("items")
        note.items = items
        note.billed_amount_m = billed
        note.ai_verified_amount_m = verified
        note.discrepancy_m = discrepancy
    for key in ("code", "vendor", "shipment", "submitted_date"):
        if key in data and data[key] is not None:
            value = data[key].strip() if isinstance(data[key], str) else data[key]
            if getattr(note, key) != value:
                changed.append(key)
            setattr(note, key, value)
    reconciled_reset = bool(note.status == "audited" and changed)
    if reconciled_reset:
        note.status = "pending_audit"  # đổi bất kỳ đầu vào/đối tác/giao dịch → cần đối soát lại
    log_audit(db, user, "Cập nhật Debit Note", "debit_note", note.id, {"code": note.code, "changed": changed, "reconciledReset": reconciled_reset})
    db.commit()
    db.refresh(note)
    return note


@app.delete("/debit-notes/{note_id}", status_code=204)
def delete_debit_note(note_id: str, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    note = get_or_404(db, models.DebitNote, note_id, "Debit Note")
    log_audit(db, admin, "Xoá Debit Note", "debit_note", note.id, {"code": note.code})
    db.delete(note)
    db.commit()
    return Response(status_code=204)


@app.get("/notifications", response_model=list[schemas.NotificationOut])
def list_notifications(db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    stmt = select(models.Notification).where(or_(models.Notification.role == "all", models.Notification.role == user.role))
    if not rbac.is_admin(user):
        stmt = stmt.where(
            or_(
                models.Notification.shipment_id.is_(None),
                models.Notification.shipment_id.in_(rbac.shipment_ids_subquery(user)),
            )
        )
    return db.scalars(stmt.order_by(models.Notification.time.desc(), models.Notification.id.desc())).all()


def _stream_user_can_receive(user, payload: dict) -> bool:
    shipment_id = payload.get("shipmentId")
    if not shipment_id or rbac.is_admin(user):
        return True
    if user.mode == "dev" and user.user_id:
        with SessionLocal() as db:
            row = db.get(models.User, user.user_id)
            if row is None or not row.active:
                return False
    with SessionLocal() as db:
        ship = db.get(models.Shipment, shipment_id)
        return ship is not None and ship.deleted_at is None and rbac.can_access_shipment(db, user, ship)


@app.get("/notifications/stream")
async def notifications_stream(request: Request, user=Depends(auth.get_current_user)):
    """SSE: đẩy thông báo mới realtime theo role; tự đóng khi phiên/token hết hiệu lực (kiểm tra định kỳ)."""
    loop = asyncio.get_running_loop()

    async def event_generator():
        queue = None
        try:
            if not _stream_user_still_valid(user):
                return
            queue = realtime.broker.subscribe(user.role, loop)
            yield "event: ready\ndata: " + json.dumps({"ok": True, "role": user.role}) + "\n\n"
            while True:
                if await request.is_disconnected() or not _stream_user_still_valid(user):
                    break
                try:
                    payload = await asyncio.wait_for(queue.get(), timeout=15.0)
                except asyncio.TimeoutError:
                    if not _stream_user_still_valid(user):
                        break
                    yield ": ping\n\n"
                    continue
                if not _stream_user_still_valid(user):
                    break
                if not _stream_user_can_receive(user, payload):
                    continue
                yield "event: notification\ndata: " + json.dumps(payload, ensure_ascii=False) + "\n\n"
        finally:
            if queue is not None:
                realtime.broker.unsubscribe(loop, queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


@app.patch("/notifications/{notif_id}", response_model=schemas.NotificationOut)
def update_notification(notif_id: str, payload: schemas.NotificationUpdate, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    notif = db.get(models.Notification, notif_id)
    if notif is None or notif.role not in ("all", user.role):
        raise HTTPException(404, "Không tìm thấy thông báo.")
    notif.read = payload.read
    db.commit()
    db.refresh(notif)
    return notif


@app.post("/notifications/read-all")
def read_all_notifications(db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    rows = db.scalars(
        select(models.Notification).where(
            or_(models.Notification.role == "all", models.Notification.role == user.role),
            models.Notification.read.is_(False),
        )
    ).all()
    for notif in rows:
        notif.read = True
    db.commit()
    return {"updated": len(rows)}


# ---------------- Container tracking (Traqo Ocean) ----------------


@app.get("/tracking/containers/{container_number}", response_model=schemas.ContainerTrackingOut)
def track_container(container_number: str, sealine: str = "", _user=Depends(auth.get_current_user)):
    number = container_number.strip().upper()
    if not tracking.is_valid_container(number):
        raise HTTPException(422, "Số container phải theo chuẩn ISO 6346: 4 chữ cái + 7 chữ số kèm check digit hợp lệ (vd MRSU6859427).")
    tracking.check_rate_limit(_user.user_id or _user.email or _user.name)
    code = sealine.strip().upper()
    if code and not tracking.is_valid_sealine(code):
        raise HTTPException(422, "Mã hãng tàu (sealine/SCAC) phải gồm 4 chữ cái, vd MAEU.")
    return tracking.fetch_container_tracking(number, code)


# ---------------- Quản lý người dùng & phân quyền (admin) ----------------


def _user_out(u: models.User) -> schemas.UserOut:
    return schemas.UserOut(
        id=u.id,
        username=u.username,
        name=u.name,
        email=u.email,
        employee_code=u.employee_code or "",
        department=u.department or "",
        ops_ids=rbac.parse_ops_ids(u.ops_ids),
        role=u.role,
        active=bool(u.active),
        created_at=u.created_at,
        updated_at=u.updated_at,
        last_login_at=u.last_login_at,
    )


def _validated_ops_ids(db: Session, ops_ids: list[str]) -> list[str]:
    out: list[str] = []
    for op_id in ops_ids or []:
        value = str(op_id).strip()
        if not value:
            continue
        if db.get(models.Operation, value) is None:
            raise HTTPException(422, f"Mảng vận hành không tồn tại: {value}")
        if value not in out:
            out.append(value)
    return out


def _other_active_admins(db: Session, exclude_id: str) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(models.User)
            .where(models.User.role == "admin", models.User.active.is_(True), models.User.id != exclude_id)
        )
        or 0
    )


@app.get("/users", response_model=list[schemas.UserOut])
def list_users(db: Session = Depends(get_db), _admin=Depends(auth.require_admin)):
    rows = db.scalars(select(models.User).order_by(models.User.created_at, models.User.id)).all()
    return [_user_out(u) for u in rows]


@app.post("/users", response_model=schemas.UserOut, status_code=201)
def create_user(payload: schemas.UserCreate, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    username = payload.username.strip().lower()
    email = payload.email.strip().lower()
    if db.scalars(select(models.User).where(func.lower(models.User.username) == username)).first() is not None:
        raise HTTPException(409, f"Tên đăng nhập '{username}' đã tồn tại.")
    if db.scalars(select(models.User).where(func.lower(models.User.email) == email)).first() is not None:
        raise HTTPException(409, f"Email '{email}' đã được sử dụng.")
    emp_code = (payload.employee_code or "").strip()
    if emp_code and db.scalars(
        select(models.User).where(func.lower(models.User.employee_code) == emp_code.lower())
    ).first() is not None:
        raise HTTPException(409, f"Mã số nhân viên '{emp_code}' đã tồn tại.")
    ops_ids = _validated_ops_ids(db, payload.ops_ids)
    user = models.User(
        id=f"usr-{uuid.uuid4().hex[:8]}",
        username=username,
        name=payload.name.strip(),
        email=email,
        employee_code=emp_code,
        department=(payload.department or "").strip(),
        ops_ids=",".join(ops_ids),
        role=payload.role,
        active=bool(payload.active),
        password_hash=hash_password(payload.password),
        created_at=today(),
        updated_at=today(),
        last_login_at="",
    )
    db.add(user)
    log_audit(db, admin, "Tạo người dùng", "user", user.id, {"username": user.username, "role": user.role, "active": user.active})
    db.commit()
    db.refresh(user)
    return _user_out(user)


@app.patch("/users/{user_id}", response_model=schemas.UserOut)
def update_user(user_id: str, payload: schemas.UserUpdate, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    user = db.get(models.User, user_id)
    if user is None:
        raise HTTPException(404, "Không tìm thấy người dùng.")
    data = payload.model_dump(exclude_unset=True)
    is_self = bool(admin.user_id) and admin.user_id == user.id
    new_role = data.get("role", user.role)
    new_active = data.get("active", user.active)
    if is_self and (new_role != user.role or new_active is False):
        raise HTTPException(400, "Không thể tự hạ quyền hoặc khoá tài khoản đang đăng nhập.")
    if user.role == "admin" and user.active and (new_role != "admin" or not new_active):
        if _other_active_admins(db, user.id) == 0:
            raise HTTPException(409, "Phải còn ít nhất một Quản trị đang hoạt động.")
    if "email" in data and data["email"] is not None:
        email = data["email"].strip().lower()
        dup = db.scalars(
            select(models.User).where(func.lower(models.User.email) == email, models.User.id != user.id)
        ).first()
        if dup is not None:
            raise HTTPException(409, f"Email '{email}' đã được sử dụng.")
        user.email = email
    if "name" in data and data["name"] is not None:
        user.name = data["name"].strip()
    if "employee_code" in data and data["employee_code"] is not None:
        emp_code = data["employee_code"].strip()
        if emp_code:
            dup_code = db.scalars(
                select(models.User).where(
                    func.lower(models.User.employee_code) == emp_code.lower(),
                    models.User.id != user.id,
                )
            ).first()
            if dup_code is not None:
                raise HTTPException(409, f"Mã số nhân viên '{emp_code}' đã tồn tại.")
        user.employee_code = emp_code
    if "department" in data and data["department"] is not None:
        user.department = data["department"].strip()
    if "ops_ids" in data and data["ops_ids"] is not None:
        user.ops_ids = ",".join(_validated_ops_ids(db, data["ops_ids"]))
    password_changed = False
    if "password" in data and data["password"]:
        user.password_hash = hash_password(data["password"])
        password_changed = True
    if "role" in data and data["role"] is not None:
        user.role = data["role"]
    if "active" in data and data["active"] is not None:
        user.active = bool(data["active"])
    user.updated_at = today()
    changed = sorted(k for k in data.keys() if k != "password") + (["password"] if password_changed else [])
    log_audit(
        db,
        admin,
        "Cập nhật người dùng",
        "user",
        user.id,
        {
            "username": user.username,
            "fields": changed,
            "role": user.role,
            "active": bool(user.active),
            "passwordChanged": password_changed,
        },
    )
    db.commit()
    db.refresh(user)
    return _user_out(user)


@app.delete("/users/{user_id}", status_code=204)
def delete_user(user_id: str, db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    user = db.get(models.User, user_id)
    if user is None:
        raise HTTPException(404, "Không tìm thấy người dùng.")
    if admin.user_id and admin.user_id == user.id:
        raise HTTPException(400, "Không thể xoá tài khoản đang đăng nhập.")
    if user.role == "admin" and user.active and _other_active_admins(db, user.id) == 0:
        raise HTTPException(409, "Phải còn ít nhất một Quản trị đang hoạt động.")
    log_audit(db, admin, "Xoá người dùng", "user", user.id, {"username": user.username})
    db.execute(
        delete(models.ChatMessage).where(
            or_(models.ChatMessage.sender_id == user.id, models.ChatMessage.recipient_id == user.id)
        )
    )
    group_ids = db.scalars(select(models.ChatGroupMember.group_id).where(models.ChatGroupMember.user_id == user.id)).all()
    db.execute(delete(models.ChatGroupMember).where(models.ChatGroupMember.user_id == user.id))
    db.execute(delete(models.ChatGroupMessage).where(models.ChatGroupMessage.sender_id == user.id))
    db.execute(delete(models.ChatAttachment).where(models.ChatAttachment.uploader_id == user.id))
    for gid in set(group_ids):
        remaining = db.scalar(
            select(func.count()).select_from(models.ChatGroupMember).where(models.ChatGroupMember.group_id == gid)
        ) or 0
        if remaining == 0:
            db.execute(delete(models.ChatGroupMessage).where(models.ChatGroupMessage.group_id == gid))
            db.execute(delete(models.ChatGroup).where(models.ChatGroup.id == gid))
    db.delete(user)
    db.commit()
    return Response(status_code=204)


# ---------------- Chat nội bộ (1-1 + nhóm + tệp/ảnh + SSE realtime) ----------------


def _chat_user_out(u: models.User) -> schemas.ChatUserOut:
    return schemas.ChatUserOut(
        id=u.id,
        username=u.username,
        name=u.name,
        role=u.role,
        employee_code=u.employee_code or "",
        department=u.department or "",
    )


def _chat_require_user(db: Session, current: auth.CurrentUser) -> models.User:
    row = db.get(models.User, current.user_id) if current.user_id else None
    if row is None and current.email:
        row = db.scalars(select(models.User).where(func.lower(models.User.email) == current.email.strip().lower())).first()
    if row is None or not row.active:
        raise HTTPException(403, "Chat nội bộ chỉ dùng cho tài khoản người dùng đang hoạt động.")
    return row


def _chat_peer(db: Session, peer_id: str, me: models.User) -> models.User:
    peer = db.get(models.User, peer_id)
    if peer is None or not peer.active:
        raise HTTPException(404, "Không tìm thấy người dùng nhận tin nhắn.")
    if peer.id == me.id:
        raise HTTPException(400, "Không thể nhắn tin cho chính mình.")
    return peer


def _chat_attachment_out(att: models.ChatAttachment | None) -> schemas.ChatAttachmentOut | None:
    if att is None:
        return None
    return schemas.ChatAttachmentOut(
        id=att.id,
        name=att.name,
        content_type=att.content_type,
        size=int(att.size or 0),
        created_at=att.created_at,
    )


def _chat_attachment_for_send(db: Session, attachment_id: str, me: models.User) -> models.ChatAttachment | None:
    aid = (attachment_id or "").strip()
    if not aid:
        return None
    if not settings.chat_attachments_enabled:
        raise HTTPException(403, "Gửi tệp/ảnh trong chat đã tắt; chỉ gửi tin nhắn chữ.")
    att = db.get(models.ChatAttachment, aid)
    if att is None:
        raise HTTPException(404, "Không tìm thấy tệp đính kèm.")
    if att.uploader_id != me.id:
        raise HTTPException(403, "Chỉ được gửi tệp do chính bạn tải lên.")
    return att


def _chat_attachment_allowed(db: Session, att: models.ChatAttachment, me_id: str) -> bool:
    if att.uploader_id == me_id:
        return True
    direct = db.scalars(
        select(models.ChatMessage).where(
            models.ChatMessage.attachment_id == att.id,
            or_(models.ChatMessage.sender_id == me_id, models.ChatMessage.recipient_id == me_id),
        )
    ).first()
    if direct is not None:
        return True
    group = db.scalars(
        select(models.ChatGroupMessage)
        .join(models.ChatGroupMember, models.ChatGroupMember.group_id == models.ChatGroupMessage.group_id)
        .where(models.ChatGroupMessage.attachment_id == att.id, models.ChatGroupMember.user_id == me_id)
    ).first()
    return group is not None


def _chat_message_out(db: Session, m: models.ChatMessage, me_id: str) -> schemas.ChatMessageOut:
    att = db.get(models.ChatAttachment, m.attachment_id) if (m.attachment_id or "") else None
    return schemas.ChatMessageOut(
        id=m.id,
        sender_id=m.sender_id,
        recipient_id=m.recipient_id,
        body=m.body,
        attachment_id=m.attachment_id or "",
        attachment=_chat_attachment_out(att),
        created_at=m.created_at,
        created_epoch=float(m.created_epoch or 0),
        read_at=m.read_at or "",
        mine=(m.sender_id == me_id),
    )


def _publish_chat(user_ids, payload: dict) -> None:
    """Phát sự kiện chat tới đúng user qua broker SSE (role riêng `chat:<user_id>`; Redis pub/sub dùng lại channel)."""
    for uid in sorted({u for u in user_ids if u}):
        try:
            realtime.broker.publish({**payload, "role": f"chat:{uid}", "targetUser": uid})
        except Exception:  # noqa: BLE001
            logger.exception("Không publish được chat event")


def _chat_group_member_id(group_id: str, user_id: str) -> str:
    return f"{group_id}:{user_id}"


def _chat_group_member(db: Session, group_id: str, me: models.User):
    group = db.get(models.ChatGroup, group_id)
    if group is None:
        raise HTTPException(404, "Không tìm thấy nhóm chat.")
    membership = db.get(models.ChatGroupMember, _chat_group_member_id(group_id, me.id))
    if membership is None:
        raise HTTPException(403, "Bạn không phải thành viên của nhóm chat này.")
    return group, membership


def _chat_group_member_ids(db: Session, group_id: str) -> list[str]:
    return list(db.scalars(select(models.ChatGroupMember.user_id).where(models.ChatGroupMember.group_id == group_id)).all())


def _chat_group_out(db: Session, group: models.ChatGroup, me_id: str) -> schemas.ChatGroupOut:
    mrows = db.scalars(select(models.ChatGroupMember).where(models.ChatGroupMember.group_id == group.id)).all()
    user_ids = [m.user_id for m in mrows]
    users = db.scalars(select(models.User).where(models.User.id.in_(user_ids))).all() if user_ids else []
    users_sorted = sorted(users, key=lambda u: ((u.name or u.username or "").lower(), u.id))
    last = db.scalars(
        select(models.ChatGroupMessage)
        .where(models.ChatGroupMessage.group_id == group.id)
        .order_by(models.ChatGroupMessage.created_epoch.desc(), models.ChatGroupMessage.id.desc())
        .limit(1)
    ).first()
    me_member = next((m for m in mrows if m.user_id == me_id), None)
    unread = 0
    if me_member is not None:
        unread = (
            db.scalar(
                select(func.count())
                .select_from(models.ChatGroupMessage)
                .where(
                    models.ChatGroupMessage.group_id == group.id,
                    models.ChatGroupMessage.created_epoch > float(me_member.last_read_epoch or 0),
                    models.ChatGroupMessage.sender_id != me_id,
                )
            )
            or 0
        )
    sender_name = ""
    if last is not None:
        sender = db.get(models.User, last.sender_id)
        sender_name = sender.name if sender is not None else ""
    return schemas.ChatGroupOut(
        id=group.id,
        name=group.name,
        created_by=group.created_by or "",
        created_at=group.created_at or "",
        members=[_chat_user_out(u) for u in users_sorted],
        member_count=len(users),
        last_message=last.body if last is not None else "",
        last_sender_name=sender_name,
        last_at=last.created_at if last is not None else "",
        last_at_epoch=float(last.created_epoch or 0) if last is not None else 0.0,
        unread_count=int(unread),
    )


def _chat_group_message_out(db: Session, m: models.ChatGroupMessage, me_id: str) -> schemas.ChatGroupMessageOut:
    sender = db.get(models.User, m.sender_id)
    att = db.get(models.ChatAttachment, m.attachment_id) if (m.attachment_id or "") else None
    return schemas.ChatGroupMessageOut(
        id=m.id,
        group_id=m.group_id,
        sender_id=m.sender_id,
        sender_name=(sender.name if sender is not None else ""),
        body=m.body,
        attachment_id=m.attachment_id or "",
        attachment=_chat_attachment_out(att),
        created_at=m.created_at,
        created_epoch=float(m.created_epoch or 0),
        mine=(m.sender_id == me_id),
    )


def _chat_group_members_validate(db: Session, member_ids: list[str], me_id: str) -> list[str]:
    ids: list[str] = []
    for raw in [me_id, *(member_ids or [])]:
        uid = str(raw or "").strip()
        if uid and uid not in ids:
            ids.append(uid)
    if len(ids) < 2:
        raise HTTPException(422, "Nhóm cần ít nhất 2 thành viên (bạn và ít nhất 1 đồng nghiệp).")
    if len(ids) > 100:
        raise HTTPException(422, "Nhóm tối đa 100 thành viên.")
    rows = db.scalars(select(models.User).where(models.User.id.in_(ids), models.User.active.is_(True))).all()
    if len(rows) != len(ids):
        raise HTTPException(404, "Một số người dùng không tồn tại hoặc đã bị khoá.")
    return ids


@app.get("/chat/contacts", response_model=schemas.ChatContactsOut)
def list_chat_contacts(db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    me = _chat_require_user(db, current)
    rows = db.scalars(select(models.User).where(models.User.active.is_(True), models.User.id != me.id)).all()
    msgs = db.scalars(
        select(models.ChatMessage)
        .where(or_(models.ChatMessage.sender_id == me.id, models.ChatMessage.recipient_id == me.id))
        .order_by(models.ChatMessage.created_epoch.asc(), models.ChatMessage.id.asc())
    ).all()
    last: dict[str, models.ChatMessage] = {}
    unread: dict[str, int] = {}
    for m in msgs:
        peer_id = m.recipient_id if m.sender_id == me.id else m.sender_id
        last[peer_id] = m
        if m.recipient_id == me.id and not (m.read_at or ""):
            unread[peer_id] = unread.get(peer_id, 0) + 1
    contacts = []
    for u in rows:
        lm = last.get(u.id)
        contacts.append(
            schemas.ChatContactOut(
                **_chat_user_out(u).model_dump(),
                last_message=(lm.body if lm is not None else ""),
                last_at=(lm.created_at if lm is not None else ""),
                last_at_epoch=float(lm.created_epoch or 0) if lm is not None else 0.0,
                unread_count=unread.get(u.id, 0),
                last_from_me=bool(lm is not None and lm.sender_id == me.id),
            )
        )
    contacts.sort(key=lambda c: (-c.last_at_epoch, (c.name or c.username).lower()))
    return schemas.ChatContactsOut(me=_chat_user_out(me), contacts=contacts)


@app.get("/chat/messages", response_model=list[schemas.ChatMessageOut])
def list_chat_messages(
    user_id: str = Query(..., alias="userId", min_length=1, max_length=40),
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    current=Depends(auth.get_current_user),
):
    me = _chat_require_user(db, current)
    peer = _chat_peer(db, user_id, me)
    rows = db.scalars(
        select(models.ChatMessage)
        .where(
            or_(
                (models.ChatMessage.sender_id == me.id) & (models.ChatMessage.recipient_id == peer.id),
                (models.ChatMessage.sender_id == peer.id) & (models.ChatMessage.recipient_id == me.id),
            )
        )
        .order_by(models.ChatMessage.created_epoch.desc(), models.ChatMessage.id.desc())
        .limit(limit)
    ).all()
    return [_chat_message_out(db, m, me.id) for m in reversed(rows)]


@app.post("/chat/messages", response_model=schemas.ChatMessageOut, status_code=201)
def send_chat_message(payload: schemas.ChatMessageIn, db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    me = _chat_require_user(db, current)
    peer = _chat_peer(db, payload.to_user_id, me)
    att = _chat_attachment_for_send(db, payload.attachment_id, me)
    now = datetime.now()
    msg = models.ChatMessage(
        id=f"chat-{uuid.uuid4().hex[:12]}",
        sender_id=me.id,
        recipient_id=peer.id,
        body=payload.body,
        attachment_id=(att.id if att is not None else ""),
        created_at=now.strftime("%d/%m/%Y %H:%M"),
        created_epoch=now.timestamp(),
        read_at="",
        read_epoch=0.0,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    _publish_chat([me.id, peer.id], {"type": "direct", "messageId": msg.id, "senderId": me.id, "recipientId": peer.id})
    return _chat_message_out(db, msg, me.id)


@app.post("/chat/read", response_model=schemas.ChatReadOut)
def mark_chat_read(payload: schemas.ChatReadIn, db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    me = _chat_require_user(db, current)
    peer = _chat_peer(db, payload.user_id, me)
    rows = db.scalars(
        select(models.ChatMessage).where(
            models.ChatMessage.sender_id == peer.id,
            models.ChatMessage.recipient_id == me.id,
            models.ChatMessage.read_at == "",
        )
    ).all()
    now = datetime.now()
    for m in rows:
        m.read_at = now.strftime("%d/%m/%Y %H:%M")
        m.read_epoch = now.timestamp()
    if rows:
        db.commit()
        _publish_chat([me.id, peer.id], {"type": "read", "readerId": me.id, "peerId": peer.id})
    return schemas.ChatReadOut(updated=len(rows))


# ---------------- Chat: tệp/ảnh đính kèm ----------------


@app.post("/chat/attachments", response_model=schemas.ChatAttachmentOut, status_code=201)
async def upload_chat_attachment(file: UploadFile = File(...), db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    me = _chat_require_user(db, current)
    if not settings.chat_attachments_enabled:
        raise HTTPException(403, "Gửi tệp/ảnh trong chat đã tắt; chỉ gửi tin nhắn chữ.")
    limit_bytes = max(1, settings.max_upload_mb) * 1024 * 1024
    data = await file.read(limit_bytes + 1)
    if not data:
        raise HTTPException(400, "Tệp rỗng.")
    if len(data) > limit_bytes:
        raise HTTPException(413, f"Tệp vượt quá {settings.max_upload_mb} MB.")
    name = ((file.filename or "tep-dinh-kem").strip() or "tep-dinh-kem").replace("\\", "/").split("/")[-1][:255]
    content_type = ((file.content_type or "application/octet-stream").strip() or "application/octet-stream")[:120]
    att_id = f"catt-{uuid.uuid4().hex[:12]}"
    storage_key = f"chat/{att_id}"
    try:
        storage.save_bytes(storage_key, data, content_type)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, f"Không lưu được tệp: {exc}") from exc
    now = datetime.now()
    att = models.ChatAttachment(
        id=att_id,
        uploader_id=me.id,
        name=name,
        content_type=content_type,
        size=len(data),
        storage_key=storage_key,
        created_at=now.strftime("%d/%m/%Y %H:%M"),
        created_epoch=now.timestamp(),
    )
    db.add(att)
    try:
        db.commit()
    except Exception:
        db.rollback()
        try:
            storage.delete_object(storage_key)
        except Exception:  # noqa: BLE001
            pass
        raise
    db.refresh(att)
    return _chat_attachment_out(att)


@app.get("/chat/attachments/{attachment_id}")
def download_chat_attachment(attachment_id: str, db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    me = _chat_require_user(db, current)
    att = db.get(models.ChatAttachment, attachment_id)
    if att is None:
        raise HTTPException(404, "Không tìm thấy tệp đính kèm.")
    if not _chat_attachment_allowed(db, att, me.id):
        raise HTTPException(403, "Bạn không có quyền tải tệp này.")
    try:
        data = storage.load_bytes(att.storage_key)
    except FileNotFoundError as exc:
        raise HTTPException(404, "Tệp không còn trên máy chủ.") from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, f"Không đọc được tệp: {exc}") from exc
    safe_inline = {"image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"}
    disposition = "inline" if att.content_type.lower() in safe_inline else "attachment"
    headers = {
        "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(att.name or 'tep-dinh-kem')}",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
    }
    return Response(content=data, media_type=att.content_type or "application/octet-stream", headers=headers)


# ---------------- Chat nhóm ----------------


@app.get("/chat/groups", response_model=list[schemas.ChatGroupOut])
def list_chat_groups(db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    me = _chat_require_user(db, current)
    group_ids = db.scalars(select(models.ChatGroupMember.group_id).where(models.ChatGroupMember.user_id == me.id)).all()
    groups = db.scalars(select(models.ChatGroup).where(models.ChatGroup.id.in_(group_ids))).all() if group_ids else []
    out = [_chat_group_out(db, g, me.id) for g in groups]
    out.sort(key=lambda g: (-g.last_at_epoch, g.name.lower()))
    return out


@app.post("/chat/groups", response_model=schemas.ChatGroupOut, status_code=201)
def create_chat_group(payload: schemas.ChatGroupCreateIn, db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    me = _chat_require_user(db, current)
    ids = _chat_group_members_validate(db, payload.member_ids, me.id)
    now = datetime.now()
    epoch = now.timestamp()
    stamp = now.strftime("%d/%m/%Y %H:%M")
    group = models.ChatGroup(
        id=f"grp-{uuid.uuid4().hex[:12]}",
        name=payload.name.strip(),
        created_by=me.id,
        created_at=stamp,
        created_epoch=epoch,
    )
    db.add(group)
    for uid in ids:
        db.add(models.ChatGroupMember(
            id=_chat_group_member_id(group.id, uid),
            group_id=group.id,
            user_id=uid,
            joined_at=stamp,
            joined_epoch=epoch,
            last_read_epoch=epoch,
        ))
    db.commit()
    db.refresh(group)
    _publish_chat(ids, {"type": "group", "groupId": group.id, "event": "created"})
    return _chat_group_out(db, group, me.id)


@app.patch("/chat/groups/{group_id}", response_model=schemas.ChatGroupOut)
def update_chat_group(group_id: str, payload: schemas.ChatGroupUpdateIn, db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    me = _chat_require_user(db, current)
    group, _membership = _chat_group_member(db, group_id, me)
    if group.created_by != me.id:
        raise HTTPException(403, "Chỉ người tạo nhóm được sửa nhóm/thành viên.")
    old_ids = _chat_group_member_ids(db, group.id)
    if payload.name is not None:
        group.name = payload.name.strip()
    new_ids = old_ids
    if payload.member_ids is not None:
        new_ids = _chat_group_members_validate(db, payload.member_ids, me.id)
        now = datetime.now()
        epoch = now.timestamp()
        stamp = now.strftime("%d/%m/%Y %H:%M")
        for uid in old_ids:
            if uid not in new_ids:
                db.execute(delete(models.ChatGroupMember).where(
                    models.ChatGroupMember.group_id == group.id, models.ChatGroupMember.user_id == uid
                ))
        existing = set(old_ids)
        for uid in new_ids:
            if uid not in existing:
                db.add(models.ChatGroupMember(
                    id=_chat_group_member_id(group.id, uid),
                    group_id=group.id,
                    user_id=uid,
                    joined_at=stamp,
                    joined_epoch=epoch,
                    last_read_epoch=epoch,
                ))
    db.commit()
    db.refresh(group)
    _publish_chat([*old_ids, *new_ids], {"type": "group", "groupId": group.id, "event": "updated"})
    return _chat_group_out(db, group, me.id)


@app.get("/chat/groups/{group_id}/messages", response_model=list[schemas.ChatGroupMessageOut])
def list_chat_group_messages(
    group_id: str,
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    current=Depends(auth.get_current_user),
):
    me = _chat_require_user(db, current)
    _chat_group_member(db, group_id, me)
    rows = db.scalars(
        select(models.ChatGroupMessage)
        .where(models.ChatGroupMessage.group_id == group_id)
        .order_by(models.ChatGroupMessage.created_epoch.desc(), models.ChatGroupMessage.id.desc())
        .limit(limit)
    ).all()
    return [_chat_group_message_out(db, m, me.id) for m in reversed(rows)]


@app.post("/chat/groups/{group_id}/messages", response_model=schemas.ChatGroupMessageOut, status_code=201)
def send_chat_group_message(group_id: str, payload: schemas.ChatGroupMessageIn, db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    me = _chat_require_user(db, current)
    _group, _membership = _chat_group_member(db, group_id, me)
    att = _chat_attachment_for_send(db, payload.attachment_id, me)
    now = datetime.now()
    msg = models.ChatGroupMessage(
        id=f"gmsg-{uuid.uuid4().hex[:12]}",
        group_id=group_id,
        sender_id=me.id,
        body=payload.body,
        attachment_id=(att.id if att is not None else ""),
        created_at=now.strftime("%d/%m/%Y %H:%M"),
        created_epoch=now.timestamp(),
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    _publish_chat(_chat_group_member_ids(db, group_id), {"type": "group", "groupId": group_id, "event": "message", "messageId": msg.id})
    return _chat_group_message_out(db, msg, me.id)


@app.post("/chat/groups/{group_id}/read", response_model=schemas.ChatReadOut)
def mark_chat_group_read(group_id: str, db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    me = _chat_require_user(db, current)
    _group, membership = _chat_group_member(db, group_id, me)
    old_epoch = float(membership.last_read_epoch or 0)
    latest = db.scalar(select(func.max(models.ChatGroupMessage.created_epoch)).where(models.ChatGroupMessage.group_id == group_id)) or 0
    updated = db.scalar(
        select(func.count())
        .select_from(models.ChatGroupMessage)
        .where(
            models.ChatGroupMessage.group_id == group_id,
            models.ChatGroupMessage.created_epoch > old_epoch,
            models.ChatGroupMessage.sender_id != me.id,
        )
    ) or 0
    membership.last_read_epoch = max(time.time(), float(latest or 0))
    db.commit()
    return schemas.ChatReadOut(updated=int(updated))


# ---------------- Chat realtime SSE (1 kết nối/user; sự kiện chat đẩy ngay, polling vẫn là fallback) ----------------


@app.get("/chat/stream")
async def chat_stream(request: Request, user=Depends(auth.get_current_user)):
    with SessionLocal() as db:
        me = _chat_require_user(db, user)
        me_id = me.id
    loop = asyncio.get_running_loop()

    async def event_generator():
        queue = None
        try:
            if not _stream_user_still_valid(user):
                return
            queue = realtime.broker.subscribe(f"chat:{me_id}", loop)
            yield "event: ready\ndata: " + json.dumps({"ok": True, "userId": me_id}) + "\n\n"
            while True:
                if await request.is_disconnected() or not _stream_user_still_valid(user):
                    break
                try:
                    payload = await asyncio.wait_for(queue.get(), timeout=15.0)
                except asyncio.TimeoutError:
                    if not _stream_user_still_valid(user):
                        break
                    yield ": ping\n\n"
                    continue
                if not _stream_user_still_valid(user):
                    break
                yield "event: chat\ndata: " + json.dumps(payload, ensure_ascii=False) + "\n\n"
        finally:
            if queue is not None:
                realtime.broker.unsubscribe(loop, queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


# ---------------- Deadline lô hàng & nhắc việc qua chat nội bộ ----------------


DEADLINE_REMINDER_DAYS = 3


def _parse_deadline_due(raw: str) -> datetime | None:
    value = (raw or "").strip()
    if not value:
        return None
    for fmt in ("%d/%m/%Y %H:%M", "%d/%m/%Y"):
        try:
            dt = datetime.strptime(value, fmt)
        except ValueError:
            continue
        if fmt == "%d/%m/%Y":
            dt = dt.replace(hour=23, minute=59, second=59)
        return dt
    return None


def _chat_local_user(db: Session, current: auth.CurrentUser) -> models.User | None:
    row = db.get(models.User, current.user_id) if current.user_id else None
    if row is None and current.email:
        row = db.scalars(select(models.User).where(func.lower(models.User.email) == current.email.strip().lower())).first()
    return row if (row is not None and row.active) else None


def _match_deadline_user(db: Session, name: str, exclude_id: str = "") -> models.User | None:
    key = (name or "").strip().lower()
    if not key:
        return None
    rows = db.scalars(select(models.User).where(models.User.active.is_(True))).all()
    for u in rows:
        if exclude_id and u.id == exclude_id:
            continue
        if key in {(u.name or "").strip().lower(), (u.username or "").strip().lower(), (u.email or "").strip().lower()}:
            return u
    return None


def _resolve_deadline_recipient(db: Session, ship: models.Shipment, assignee: str, current: auth.CurrentUser) -> models.User | None:
    """Người nhận nhắc: người làm task (assignee) khớp tài khoản → chủ lô (owner) khớp → nhân viên active fallback."""
    me = _chat_local_user(db, current)
    exclude_id = me.id if me is not None else ""
    matched = _match_deadline_user(db, assignee, exclude_id) or _match_deadline_user(db, ship.owner, exclude_id)
    if matched is not None:
        return matched
    rows = db.scalars(select(models.User).where(models.User.active.is_(True), models.User.id != exclude_id)).all()
    staff_rows = sorted([u for u in rows if u.role == "staff"], key=lambda u: ((u.name or u.username or "").lower(), u.id))
    if staff_rows:
        return staff_rows[0]
    others = sorted(rows, key=lambda u: ((u.name or u.username or "").lower(), u.id))
    return others[0] if others else None


def _deadline_item(
    *,
    key: str,
    kind: str,
    ref_id: str,
    title: str,
    due: str,
    done: bool,
    assignee: str = "",
    owner: str = "",
    note: str = "",
    recipient: models.User | None,
    now: datetime,
) -> schemas.ShipmentDeadlineOut:
    due_dt = _parse_deadline_due(due)
    days_left: int | None = None
    if due_dt is None:
        status = "done" if done else "no_due"
    else:
        days_left = (due_dt.date() - now.date()).days
        if done:
            status = "done"
        elif due_dt < now:
            status = "overdue"
        elif days_left <= DEADLINE_REMINDER_DAYS:
            status = "due_soon"
        else:
            status = "upcoming"
    remindable = bool((not done) and due_dt is not None and (status == "overdue" or (days_left is not None and days_left <= DEADLINE_REMINDER_DAYS)))
    return schemas.ShipmentDeadlineOut(
        key=key,
        kind=kind,  # type: ignore[arg-type]
        ref_id=ref_id,
        title=title,
        due=(due or "").strip(),
        days_left=days_left,
        status=status,  # type: ignore[arg-type]
        done=bool(done),
        remindable=remindable,
        assignee=assignee or "",
        owner=owner or "",
        note=note or "",
        recipient=_chat_user_out(recipient) if recipient is not None else None,
    )


def _shipment_deadline_items(db: Session, ship: models.Shipment, current: auth.CurrentUser) -> list[schemas.ShipmentDeadlineOut]:
    now = datetime.now()
    items: list[schemas.ShipmentDeadlineOut] = []
    tasks = db.scalars(
        select(models.ShipmentTask).where(models.ShipmentTask.shipment_id == ship.id).order_by(models.ShipmentTask.created_at, models.ShipmentTask.id)
    ).all()
    for task in tasks:
        recipient = None if task.done else _resolve_deadline_recipient(db, ship, task.assignee, current)
        items.append(
            _deadline_item(
                key=f"task:{task.id}",
                kind="task",
                ref_id=task.id,
                title=task.title or "Công việc",
                due=task.due or "",
                done=bool(task.done),
                assignee=task.assignee or "",
                owner=ship.owner or "",
                note=("Tạo bởi " + (task.created_by or "—")) if task.created_by else "",
                recipient=recipient,
                now=now,
            )
        )
    cutoffs = db.scalars(select(models.CutOffDeadline).where(models.CutOffDeadline.shipment_id == ship.id)).all()
    for c in cutoffs:
        for field, kind, label in (("cfs_cutoff", "cutoff_cfs", "Cut-off CFS"), ("si_cutoff", "cutoff_si", "Cut-off SI")):
            raw_due = getattr(c, field, "") or ""
            if not raw_due.strip():
                continue
            done = bool(c.cfs_done if kind == "cutoff_cfs" else c.si_done)
            recipient = None if done else _resolve_deadline_recipient(db, ship, "", current)
            note_parts = [c.mode or ""]
            if done:
                note_parts.append("Đã cập nhật chứng từ")
            elif c.docs_note:
                note_parts.append(c.docs_note)
            items.append(
                _deadline_item(
                    key=f"cutoff:{c.id}:{kind.replace('cutoff_', '')}",
                    kind=kind,
                    ref_id=c.id,
                    title=f"{label} — {c.mode or 'lô hàng'}",
                    due=raw_due,
                    done=done,
                    assignee="",
                    owner=ship.owner or "",
                    note=" · ".join(p for p in note_parts if p),
                    recipient=recipient,
                    now=now,
                )
            )
    order = {"overdue": 0, "due_soon": 1, "upcoming": 2, "no_due": 3, "done": 4}
    items.sort(key=lambda x: (order.get(x.status, 9), x.days_left if x.days_left is not None else 9999, x.due, x.title.lower()))
    return items


@app.get("/shipments/{ship_id}/deadlines", response_model=schemas.ShipmentDeadlinesOut)
def get_shipment_deadlines(ship_id: str, db: Session = Depends(get_db), current=Depends(auth.get_current_user)):
    ship = get_ship(db, ship_id, current)
    items = _shipment_deadline_items(db, ship, current)
    stage_label = next((s.get("label", s.get("id", "")) for s in STAGE_DEFS if s.get("id") == ship.stage), ship.stage or "")
    return schemas.ShipmentDeadlinesOut(
        shipment_id=ship.id,
        stage=ship.stage or "",
        stage_label=stage_label,
        items=items,
        due_soon_count=sum(1 for x in items if x.status == "due_soon"),
        overdue_count=sum(1 for x in items if x.status == "overdue"),
        reminder_days=DEADLINE_REMINDER_DAYS,
    )


@app.post("/shipments/{ship_id}/deadlines/remind", response_model=schemas.DeadlineReminderOut)
def remind_shipment_deadline(
    ship_id: str,
    payload: schemas.DeadlineRemindIn,
    db: Session = Depends(get_db),
    admin=Depends(auth.require_admin),
):
    ship = get_ship(db, ship_id)
    me = _chat_require_user(db, admin)
    items = _shipment_deadline_items(db, ship, admin)
    key = (payload.key or "").strip()
    item = next((x for x in items if x.key == key), None)
    if item is None:
        raise HTTPException(404, "Không tìm thấy công việc/deadline trong lô hàng.")
    if item.done:
        raise HTTPException(409, "Công việc/deadline này đã hoàn thành.")
    if item.days_left is None:
        raise HTTPException(422, "Công việc/deadline chưa có hạn.")
    if not item.remindable:
        raise HTTPException(422, f"Chỉ gửi nhắc khi deadline còn tối đa {DEADLINE_REMINDER_DAYS} ngày hoặc đã quá hạn.")

    peer: models.User | None
    if payload.recipient_id.strip():
        peer = db.get(models.User, payload.recipient_id.strip())
        if peer is None or not peer.active:
            raise HTTPException(404, "Người nhận không tồn tại hoặc đã bị khoá.")
        if peer.id == me.id:
            raise HTTPException(400, "Không thể tự nhắc chính mình.")
    else:
        if item.recipient is None:
            raise HTTPException(422, "Không tìm thấy nhân viên đang quản lý lô hàng có tài khoản chat.")
        peer = db.get(models.User, item.recipient.id)
        if peer is None or not peer.active:
            raise HTTPException(422, "Người nhận nhắc không còn hoạt động.")
        if peer.id == me.id:
            raise HTTPException(422, "Không tìm thấy nhân viên khác đang quản lý lô hàng để nhắc.")

    due_dt = _parse_deadline_due(item.due)
    if due_dt is not None and due_dt < datetime.now():
        if (item.days_left or 0) < 0:
            when = f"đã quá hạn {abs(int(item.days_left or 0))} ngày"
        else:
            when = "đã quá hạn trong hôm nay"
    elif item.days_left == 0:
        when = "hạn hôm nay"
    else:
        when = f"còn {int(item.days_left or 0)} ngày"
    body = (
        f"[Nhắc hạn] Lô {ship.id} · {item.title} — {when} (hạn {item.due or '—'}). "
        "Vui lòng kiểm tra và cập nhật tiến độ."
    )[:2000]
    now = datetime.now()
    msg = models.ChatMessage(
        id=f"chat-{uuid.uuid4().hex[:12]}",
        sender_id=me.id,
        recipient_id=peer.id,
        body=body,
        attachment_id="",
        created_at=now.strftime("%d/%m/%Y %H:%M"),
        created_epoch=now.timestamp(),
        read_at="",
        read_epoch=0.0,
    )
    db.add(msg)
    log_audit(
        db,
        admin,
        "Gửi nhắc deadline",
        "shipment",
        ship.id,
        {"key": item.key, "title": item.title, "recipientId": peer.id, "chatMessageId": msg.id},
    )
    db.commit()
    db.refresh(msg)
    _publish_chat([me.id, peer.id], {"type": "direct", "messageId": msg.id, "senderId": me.id, "recipientId": peer.id, "reminder": True})
    return schemas.DeadlineReminderOut(
        ok=True,
        shipment_id=ship.id,
        key=item.key,
        title=item.title,
        due=item.due,
        days_left=item.days_left,
        recipient=_chat_user_out(peer),
        message=body,
        chat_message_id=msg.id,
    )


# ---------------- Tra cứu mã HS (mô tả, chính sách, danh mục chứng từ) ----------------


@app.get("/hs-codes", response_model=list[schemas.HsCodeOut])
def list_hs_codes(_user=Depends(auth.get_current_user)):
    return hs_catalog.list_entries()


@app.post("/hs-codes/import")
async def import_hs_codes(file: UploadFile = File(...), db: Session = Depends(get_db), admin=Depends(auth.require_admin)):
    data = await file.read()
    try:
        result = hs_catalog.ingest_ecus_bytes(file.filename or "upload.csv", data)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    audit_id = str(result.get("file", "")).rsplit("/", 1)[-1][:78]
    log_audit(db, admin, "Nhập danh mục HS", "hs_catalog", audit_id, {"imported": result.get("imported"), "updated": result.get("updated")})
    db.commit()
    return result


@app.get("/hs-codes/{hs_code}/tax", response_model=schemas.HsTaxProfileOut)
def get_hs_tax_profile(hs_code: str, _user=Depends(auth.get_current_user)):
    if not hs_catalog.is_valid_hs_code(hs_code):
        raise HTTPException(422, "Mã HS phải gồm 6–8 chữ số (vd 8544.42.00).")
    return customs.tax_profile(hs_code)


@app.post("/customs/landed-tax", response_model=schemas.LandedTaxOut)
def calculate_landed_tax(payload: schemas.LandedTaxIn, _user=Depends(auth.get_current_user)):
    if not hs_catalog.is_valid_hs_code(payload.hs_code):
        raise HTTPException(422, "Mã HS phải gồm 6–8 chữ số (vd 8544.42.00).")
    return customs.calculate_landed_tax(payload.hs_code, payload.customs_value_vnd, payload.origin, payload.destination, payload.co_form, payload.other_fees_vnd, payload.quantity, payload.origin_criteria, payload.ad_rate, payload.safeguard_rate)


@app.post("/customs/co-eligibility", response_model=schemas.CoEligibilityOut)
def customs_co_eligibility(payload: schemas.CoEligibilityIn, _user=Depends(auth.get_current_user)):
    return customs.co_eligibility(payload.origin, payload.destination, payload.co_form, payload.origin_criteria)


@app.post("/customs/compliance-check", response_model=schemas.ComplianceCheckOut)
def compliance_check(payload: schemas.ComplianceCheckIn, _user=Depends(auth.get_current_user)):
    try:
        return customs.compliance_check(payload.hs_code, payload.product_name, payload.usage, payload.provided_documents)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.post("/ai/parse-inquiry", response_model=schemas.InquiryParseOut)
def ai_parse_inquiry(payload: schemas.InvoiceExtractIn, _user=Depends(auth.get_current_user)):
    return customs.parse_inquiry_text(payload.text)


@app.post("/ai/extract-invoice", response_model=schemas.InvoiceExtractOut)
def ai_extract_invoice(payload: schemas.InvoiceExtractIn, _user=Depends(auth.get_current_user)):
    return customs.extract_invoice_text(payload.text)


@app.get("/hs-codes/{hs_code}", response_model=schemas.HsCodeOut)
def lookup_hs_code(hs_code: str, _user=Depends(auth.get_current_user)):
    if not hs_catalog.is_valid_hs_code(hs_code):
        raise HTTPException(422, "Mã HS phải gồm 6–8 chữ số (vd 6201.92.00 hoặc 62019200).")
    return hs_catalog.lookup(hs_code)


# ---------------- POC RAG: hỏi đáp chứng từ & chính sách ----------------


@app.post("/knowledge/ask", response_model=schemas.RagAnswerOut)
def knowledge_ask(payload: schemas.RagAskIn, _user=Depends(auth.get_current_user)):
    return rag.answer_question(payload.question, payload.top_k, payload.lang)


@app.get("/knowledge/search", response_model=list[schemas.RagHitOut])
def knowledge_search(
    q: str = Query(min_length=1, max_length=300),
    limit: int = Query(default=5, ge=1, le=8),
    _user=Depends(auth.get_current_user),
):
    return rag.search_knowledge(q, limit)


@app.get("/knowledge/stats", response_model=schemas.RagStatsOut)
def knowledge_stats(_user=Depends(auth.get_current_user)):
    return rag.index_stats()


@app.post("/knowledge/reindex", response_model=schemas.RagStatsOut)
def knowledge_reindex(_admin=Depends(auth.require_admin)):
    rag.reset_index()
    return rag.index_stats()


@app.post("/knowledge/ingest-ecus", response_model=schemas.RagIngestOut)
async def knowledge_ingest_ecus(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin=Depends(auth.require_admin),
):
    limit_bytes = max(1, settings.max_upload_mb) * 1024 * 1024
    data = await file.read(limit_bytes + 1)
    if not data:
        raise HTTPException(400, "Tệp rỗng.")
    if len(data) > limit_bytes:
        raise HTTPException(413, f"Tệp vượt quá {settings.max_upload_mb} MB.")
    try:
        result = hs_catalog.ingest_ecus_bytes(file.filename or "ecus.csv", data)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    rag.reset_index()
    log_audit(db, admin, "Nhập ECUS HS catalog", "knowledge", "ecus", result)
    db.commit()
    return {"result": result, "stats": rag.index_stats()}
