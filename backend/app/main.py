import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Literal
from urllib.parse import quote

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import String, cast, func, inspect, or_, select, text
from sqlalchemy.orm import Session, selectinload

from . import auth, models, schemas, storage
from .middleware import install_middlewares
from .config import settings
from .database import Base, SessionLocal, engine, get_db
from .seed import STAGE_DEFS, seed_if_empty


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.should_auto_create_tables:
        Base.metadata.create_all(bind=engine)
    elif not inspect(engine).has_table("operations"):
        raise RuntimeError(
            "Database chưa có schema. Hãy chạy `alembic upgrade head` trước khi khởi động API "
            "(hoặc đặt AUTO_CREATE_TABLES=true nếu muốn tạo bảng tự động trong môi trường dev)."
        )
    with SessionLocal() as db:
        seed_if_empty(db)
    yield


app = FastAPI(title="LogiAI OS API", version="0.3.0", lifespan=lifespan)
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


def now_stamp() -> str:
    return datetime.now().strftime("%d/%m/%Y %H:%M")


def get_op(db: Session, ops_id: str) -> models.Operation:
    op = db.get(models.Operation, ops_id)
    if op is None:
        raise HTTPException(404, "Không tìm thấy mảng vận hành.")
    return op


def get_ship(db: Session, ship_id: str) -> models.Shipment:
    ship = db.get(models.Shipment, ship_id)
    if ship is None or ship.deleted_at is not None:
        raise HTTPException(404, "Không tìm thấy lô hàng.")
    return ship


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


def next_id(db: Session, model: type, prefix: str, start: int) -> str:
    seq = start + db.query(model).count() + 1
    while True:
        candidate = f"{prefix}{seq:04d}"
        if db.get(model, candidate) is None:
            return candidate
        seq += 1


def log_audit(
    db: Session,
    user: auth.CurrentUser,
    action: str,
    entity_type: str,
    entity_id: str,
    detail: dict | None = None,
) -> None:
    db.add(
        models.AuditLog(
            time=now_stamp(),
            user_name=user.name,
            user_role=user.role,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            detail=detail or {},
        )
    )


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


def _doc_out(doc: models.ShipmentDocument) -> schemas.ShipmentDocumentOut:
    return schemas.ShipmentDocumentOut(
        id=doc.id,
        shipment_id=doc.shipment_id,
        name=doc.name,
        kind=doc.kind,
        size=doc.size,
        content_type=doc.content_type,
        uploaded_at=doc.uploaded_at,
        uploaded_by=doc.uploaded_by,
        download_url=f"/shipments/{doc.shipment_id}/documents/{doc.id}/download",
        presigned_url=storage.presigned_download_url(doc.storage_key, doc.name) if storage.is_s3() else None,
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


@app.get("/me", response_model=schemas.MeOut)
def me(user: auth.CurrentUser = Depends(auth.get_current_user)):
    return schemas.MeOut(name=user.name, email=user.email, role=user.role, mode=user.mode)


# ---------------- Operations & dashboard ----------------


@app.get("/operations", response_model=list[schemas.OperationOut])
def list_operations(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(
        select(models.Operation).options(selectinload(models.Operation.risks)).order_by(models.Operation.id)
    ).all()


@app.get("/operations/{ops_id}", response_model=schemas.OperationOut)
def get_operation(ops_id: str, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    op = db.scalars(
        select(models.Operation)
        .where(models.Operation.id == ops_id)
        .options(selectinload(models.Operation.risks))
    ).first()
    if op is None:
        raise HTTPException(404, "Không tìm thấy mảng vận hành.")
    return op


@app.get("/operations/{ops_id}/cutoffs", response_model=list[schemas.CutOffOut])
def operation_cutoffs(ops_id: str, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    get_op(db, ops_id)
    return db.scalars(select(models.CutOffDeadline).where(models.CutOffDeadline.ops_id == ops_id)).all()


@app.get("/operations/{ops_id}/queue", response_model=list[schemas.QueueShipmentOut])
def operation_queue(ops_id: str, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    get_op(db, ops_id)
    return db.scalars(select(models.QueueShipment).where(models.QueueShipment.ops_id == ops_id)).all()


@app.get("/operations/{ops_id}/risks", response_model=list[schemas.RiskOut])
def operation_risks(ops_id: str, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    get_op(db, ops_id)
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
    _user=Depends(auth.get_current_user),
):
    if sort not in SHIPMENT_SORTS:
        raise HTTPException(422, f"Trường sắp xếp không hợp lệ: {sort}. Hợp lệ: {', '.join(SHIPMENT_SORTS)}.")

    stmt = select(models.Shipment).where(models.Shipment.deleted_at.is_(None))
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
    prefix = {"ops-import": "IMP-26", "ops-domestic": "DOM-26"}.get(payload.ops_id, "SHP-26")
    new_id = next_id(db, models.Shipment, prefix, 7000)
    now = today()
    ship = models.Shipment(
        id=new_id,
        **payload.model_dump(),
        created_at=now,
        updated_at=now,
        booking_no="",
        carrier="",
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
def get_shipment(ship_id: str, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return _build_shipment_detail(db, get_ship(db, ship_id))


@app.patch("/shipments/{ship_id}", response_model=schemas.ShipmentOut)
def update_shipment(
    ship_id: str,
    payload: schemas.ShipmentUpdate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, ship_id)
    data = payload.model_dump(exclude_unset=True)
    if "ops_id" in data and data["ops_id"] is not None:
        get_op(db, data["ops_id"])
    for key, value in data.items():
        setattr(ship, key, value)
    ship.updated_at = today()
    log_audit(db, user, "Cập nhật lô hàng", "shipment", ship.id, {"fields": sorted(data.keys())})
    db.commit()
    db.refresh(ship)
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
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, ship_id)
    payment = {
        "id": f"pay-{uuid.uuid4().hex[:8]}",
        "date": payload.date or today(),
        "amount": float(payload.amount),
        "method": payload.method.strip(),
        "ref": payload.ref.strip(),
    }
    ship.payments = [*(ship.payments or []), payment]
    ship.paid_amount = float(sum(float(p.get("amount", 0)) for p in ship.payments))
    ship.updated_at = today()
    log_audit(
        db,
        user,
        "Ghi nhận thanh toán",
        "shipment",
        ship.id,
        {"paymentId": payment["id"], "amount": payment["amount"], "method": payment["method"], "paidAmount": ship.paid_amount},
    )
    db.commit()
    db.refresh(ship)
    return schemas.PaymentOut.model_validate(payment)


@app.post("/shipments/{ship_id}/tasks", response_model=schemas.ShipmentTaskOut, status_code=201)
def create_task(
    ship_id: str,
    payload: schemas.ShipmentTaskCreate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, ship_id)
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
    task = db.scalars(
        select(models.ShipmentTask).where(models.ShipmentTask.id == task_id, models.ShipmentTask.shipment_id == ship_id)
    ).first()
    if task is None:
        raise HTTPException(404, "Không tìm thấy công việc.")
    log_audit(db, user, "Xoá công việc", "shipment", ship_id, {"taskId": task.id, "title": task.title})
    db.delete(task)
    db.commit()
    return Response(status_code=204)


@app.post("/shipments/{ship_id}/approvals", response_model=schemas.ShipmentApprovalOut, status_code=201)
def create_approval(
    ship_id: str,
    payload: schemas.ShipmentApprovalCreate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, ship_id)
    approval = models.ShipmentApproval(
        id=f"ap-{uuid.uuid4().hex[:8]}",
        shipment_id=ship.id,
        title=payload.title.strip(),
        level=payload.level,
        status="pending",
        requested_by=user.name,
        note=payload.note.strip(),
        created_at=now_stamp(),
        decided_by="",
        decided_at="",
        decision_note="",
    )
    db.add(approval)
    log_audit(db, user, "Yêu cầu duyệt", "shipment", ship.id, {"approvalId": approval.id, "title": approval.title})
    db.commit()
    db.refresh(approval)
    return approval


@app.patch("/shipments/{ship_id}/approvals/{approval_id}", response_model=schemas.ShipmentApprovalOut)
def decide_approval(
    ship_id: str,
    approval_id: str,
    payload: schemas.ShipmentApprovalUpdate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    approval = db.scalars(
        select(models.ShipmentApproval).where(
            models.ShipmentApproval.id == approval_id, models.ShipmentApproval.shipment_id == ship_id
        )
    ).first()
    if approval is None:
        raise HTTPException(404, "Không tìm thấy yêu cầu duyệt.")
    if approval.status != "pending":
        raise HTTPException(409, "Yêu cầu này đã được xử lý.")
    if payload.status in ("approved", "rejected") and user.role != "admin":
        raise HTTPException(403, "Chỉ Quản trị (admin) được duyệt/từ chối yêu cầu.")
    approval.decided_by = user.name
    approval.decided_at = now_stamp()
    if payload.status == "withdrawn":
        approval.status = "withdrawn"
        approval.decision_note = payload.decision_note.strip() or "Thu hồi yêu cầu."
        action = "Thu hồi yêu cầu duyệt"
    else:
        approval.status = payload.status
        approval.decision_note = payload.decision_note.strip()
        action = "Duyệt yêu cầu" if payload.status == "approved" else "Từ chối yêu cầu"
    log_audit(db, user, action, "shipment", ship_id, {"approvalId": approval.id, "status": approval.status})
    db.commit()
    db.refresh(approval)
    return approval


@app.post("/shipments/{ship_id}/documents", response_model=schemas.ShipmentDocumentOut, status_code=201)
async def upload_document(
    ship_id: str,
    file: UploadFile = File(...),
    kind: str | None = Form(default=None),
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    ship = get_ship(db, ship_id)
    limit_bytes = max(1, settings.max_upload_mb) * 1024 * 1024
    data = await file.read(limit_bytes + 1)
    if not data:
        raise HTTPException(400, "Tệp rỗng.")
    if len(data) > limit_bytes:
        raise HTTPException(413, f"Tệp vượt quá {settings.max_upload_mb} MB.")

    original_name = ((file.filename or "tai-lieu").strip() or "tai-lieu")[:200]
    content_type = (file.content_type or "application/octet-stream").strip() or "application/octet-stream"
    doc_id = f"doc-{uuid.uuid4().hex[:10]}"
    safe = (re.sub(r"[^A-Za-z0-9._-]+", "-", original_name).strip("-._") or "file")[:80]
    if "." in original_name:
        ext = "." + original_name.rsplit(".", 1)[-1].lower()[:8]
        if ext and not safe.lower().endswith(ext):
            safe = f"{safe}{ext}"
    storage_key = f"shipments/{ship_id}/{doc_id}-{safe}"
    doc_kind = kind if kind in {"pdf", "img", "xls", "doc", "file"} else _doc_kind(original_name, content_type)

    try:
        storage.save_bytes(storage_key, data, content_type)
    except Exception as exc:
        raise HTTPException(502, f"Không lưu được tệp: {exc}") from exc

    doc = models.ShipmentDocument(
        id=doc_id,
        shipment_id=ship_id,
        name=original_name,
        kind=doc_kind,
        size=len(data),
        content_type=content_type,
        storage_key=storage_key,
        uploaded_at=now_stamp(),
        uploaded_by=user.name,
    )
    db.add(doc)
    ship.updated_at = today()
    log_audit(db, user, "Tải lên tài liệu", "shipment", ship.id, {"documentId": doc_id, "name": original_name, "size": len(data)})
    db.commit()
    db.refresh(doc)
    return _doc_out(doc)


@app.get("/shipments/{ship_id}/documents/{doc_id}/download")
def download_document(ship_id: str, doc_id: str, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    get_ship(db, ship_id)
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
    doc = db.get(models.ShipmentDocument, doc_id)
    if doc is None or doc.shipment_id != ship_id:
        raise HTTPException(404, "Không tìm thấy tài liệu.")
    try:
        storage.delete_object(doc.storage_key)
    except Exception:
        pass
    log_audit(db, user, "Xoá tài liệu", "shipment", ship_id, {"documentId": doc.id, "name": doc.name})
    db.delete(doc)
    db.commit()
    return Response(status_code=204)


@app.get("/audit-logs", response_model=list[schemas.AuditLogOut])
def list_audit_logs(
    entity_type: str | None = Query(default=None, alias="entityType"),
    entity_id: str | None = Query(default=None, alias="entityId"),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _user=Depends(auth.get_current_user),
):
    stmt = select(models.AuditLog)
    if entity_type:
        stmt = stmt.where(models.AuditLog.entity_type == entity_type)
    if entity_id:
        stmt = stmt.where(models.AuditLog.entity_id == entity_id)
    return db.scalars(stmt.order_by(models.AuditLog.id.desc()).limit(limit)).all()


# ---------------- Cut-offs ----------------


@app.get("/cutoffs", response_model=list[schemas.CutOffOut])
def list_cutoffs(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.CutOffDeadline).order_by(models.CutOffDeadline.id)).all()


@app.patch("/cutoffs/{cutoff_id}", response_model=schemas.CutOffOut)
def update_cutoff(
    cutoff_id: str,
    payload: schemas.CutOffUpdate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    cutoff = get_or_404(db, models.CutOffDeadline, cutoff_id, "mốc cut-off")
    cutoff.docs_updated = payload.docs_updated
    log_audit(db, user, "Cập nhật chứng từ cut-off", "cutoff", cutoff.id, {"shipmentId": cutoff.shipment_id, "docsUpdated": cutoff.docs_updated})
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
def get_trash(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    ships = db.scalars(
        select(models.Shipment)
        .where(models.Shipment.deleted_at.is_not(None))
        .order_by(models.Shipment.deleted_at.desc(), models.Shipment.id.desc())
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


# ---------------- Carriers, claims, debit notes, workflows, vision ----------------


@app.get("/carriers", response_model=list[schemas.CarrierOut])
def list_carriers(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.Carrier).order_by(models.Carrier.id)).all()


@app.get("/claims", response_model=list[schemas.ClaimOut])
def list_claims(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.Claim).order_by(models.Claim.id)).all()


@app.patch("/claims/{claim_id}", response_model=schemas.ClaimOut)
def update_claim(
    claim_id: str,
    payload: schemas.ClaimUpdate,
    db: Session = Depends(get_db),
    user=Depends(auth.get_current_user),
):
    claim = get_or_404(db, models.Claim, claim_id, "claim")
    claim.status = payload.status
    log_audit(db, user, "Cập nhật claim", "claim", claim.id, {"status": claim.status})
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
    note = get_or_404(db, models.DebitNote, note_id, "Debit Note")
    already = note.status == "audited"
    note.status = "audited"
    log_audit(db, user, "Đối soát Debit Note", "debit_note", note.id, {"status": "audited", "discrepancyM": note.discrepancy_m})
    db.commit()
    db.refresh(note)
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
def run_workflow(workflow_id: str, db: Session = Depends(get_db), user=Depends(auth.get_current_user)):
    wf = get_or_404(db, models.Workflow, workflow_id, "quy trình")
    wf.runs_today += 1
    log_audit(db, user, "Chạy thử quy trình", "workflow", wf.id, {"runsToday": wf.runs_today})
    db.commit()
    db.refresh(wf)
    return schemas.WorkflowRunOut(
        workflow=schemas.WorkflowOut.model_validate(wf),
        message=f'Đã chạy thử "{wf.name}" — {wf.runs_today} lượt hôm nay (mô phỏng, chưa gửi thật).',
    )


@app.get("/vision-feeds", response_model=list[schemas.VisionFeedOut])
def list_vision_feeds(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.VisionFeed).order_by(models.VisionFeed.id)).all()
