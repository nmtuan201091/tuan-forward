from contextlib import asynccontextmanager
from datetime import datetime
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import String, cast, func, inspect, or_, select, text
from sqlalchemy.orm import Session, selectinload

from . import auth, models, schemas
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


app = FastAPI(title="LogiAI OS API", version="0.2.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def today() -> str:
    return datetime.now().strftime("%d/%m/%Y")


def get_op(db: Session, ops_id: str) -> models.Operation:
    op = db.get(models.Operation, ops_id)
    if op is None:
        raise HTTPException(404, "Không tìm thấy mảng vận hành.")
    return op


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
    ops = db.scalars(
        select(models.Operation).options(selectinload(models.Operation.risks)).order_by(models.Operation.id)
    ).all()
    return ops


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

    stmt = select(models.Shipment)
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
    payload: schemas.ShipmentCreate, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)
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
    )
    db.add(ship)
    db.commit()
    db.refresh(ship)
    return ship


@app.get("/shipments/{ship_id}", response_model=schemas.ShipmentOut)
def get_shipment(ship_id: str, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return get_or_404(db, models.Shipment, ship_id, "lô hàng")


@app.patch("/shipments/{ship_id}", response_model=schemas.ShipmentOut)
def update_shipment(
    ship_id: str,
    payload: schemas.ShipmentUpdate,
    db: Session = Depends(get_db),
    _user=Depends(auth.get_current_user),
):
    ship = get_or_404(db, models.Shipment, ship_id, "lô hàng")
    data = payload.model_dump(exclude_unset=True)
    if "ops_id" in data and data["ops_id"] is not None:
        get_op(db, data["ops_id"])
    for key, value in data.items():
        setattr(ship, key, value)
    ship.updated_at = today()
    db.commit()
    db.refresh(ship)
    return ship


@app.delete("/shipments/{ship_id}", status_code=204)
def delete_shipment(ship_id: str, db: Session = Depends(get_db), _admin=Depends(auth.require_admin)):
    ship = get_or_404(db, models.Shipment, ship_id, "lô hàng")
    db.delete(ship)
    db.commit()
    return Response(status_code=204)


# ---------------- Cut-offs ----------------


@app.get("/cutoffs", response_model=list[schemas.CutOffOut])
def list_cutoffs(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.CutOffDeadline).order_by(models.CutOffDeadline.id)).all()


@app.patch("/cutoffs/{cutoff_id}", response_model=schemas.CutOffOut)
def update_cutoff(
    cutoff_id: str,
    payload: schemas.CutOffUpdate,
    db: Session = Depends(get_db),
    _user=Depends(auth.get_current_user),
):
    cutoff = get_or_404(db, models.CutOffDeadline, cutoff_id, "mốc cut-off")
    cutoff.docs_updated = payload.docs_updated
    db.commit()
    db.refresh(cutoff)
    return cutoff


# ---------------- Contacts ----------------


@app.get("/contacts", response_model=list[schemas.ContactOut])
def list_contacts(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.Contact).order_by(models.Contact.id)).all()


@app.post("/contacts", response_model=schemas.ContactOut, status_code=201)
def create_contact(
    payload: schemas.ContactCreate, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)
):
    new_id = next_id(db, models.Contact, "ct-", 100)
    contact = models.Contact(id=new_id, **payload.model_dump(), updated_at=today())
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return contact


@app.patch("/contacts/{contact_id}", response_model=schemas.ContactOut)
def update_contact(
    contact_id: str,
    payload: schemas.ContactUpdate,
    db: Session = Depends(get_db),
    _user=Depends(auth.get_current_user),
):
    contact = get_or_404(db, models.Contact, contact_id, "liên hệ")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(contact, key, value)
    contact.updated_at = today()
    db.commit()
    db.refresh(contact)
    return contact


@app.delete("/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: str, db: Session = Depends(get_db), _admin=Depends(auth.require_admin)):
    contact = get_or_404(db, models.Contact, contact_id, "liên hệ")
    db.delete(contact)
    db.commit()
    return Response(status_code=204)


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
    _user=Depends(auth.get_current_user),
):
    claim = get_or_404(db, models.Claim, claim_id, "claim")
    claim.status = payload.status
    db.commit()
    db.refresh(claim)
    return claim


@app.get("/debit-notes", response_model=list[schemas.DebitNoteOut])
def list_debit_notes(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.DebitNote).order_by(models.DebitNote.id)).all()


@app.post("/debit-notes/{note_id}/reconcile", response_model=schemas.DebitNoteReconcileOut)
def reconcile_debit_note(
    note_id: str, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)
):
    note = get_or_404(db, models.DebitNote, note_id, "Debit Note")
    already = note.status == "audited"
    note.status = "audited"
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
    _admin=Depends(auth.require_admin),
):
    wf = get_or_404(db, models.Workflow, workflow_id, "quy trình")
    wf.active = payload.active
    db.commit()
    db.refresh(wf)
    return wf


@app.post("/workflows/{workflow_id}/run", response_model=schemas.WorkflowRunOut)
def run_workflow(workflow_id: str, db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    wf = get_or_404(db, models.Workflow, workflow_id, "quy trình")
    wf.runs_today += 1
    db.commit()
    db.refresh(wf)
    return schemas.WorkflowRunOut(
        workflow=schemas.WorkflowOut.model_validate(wf),
        message=f'Đã chạy thử "{wf.name}" — {wf.runs_today} lượt hôm nay (mô phỏng, chưa gửi thật).',
    )


@app.get("/vision-feeds", response_model=list[schemas.VisionFeedOut])
def list_vision_feeds(db: Session = Depends(get_db), _user=Depends(auth.get_current_user)):
    return db.scalars(select(models.VisionFeed).order_by(models.VisionFeed.id)).all()
