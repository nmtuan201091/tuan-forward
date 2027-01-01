from typing import Any

from sqlalchemy import JSON, Boolean, Float, ForeignKey, Integer, String, Text
from sqlalchemy import text as sa_text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Operation(Base):
    __tablename__ = "operations"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    code: Mapped[str] = mapped_column(String(60))
    name: Mapped[str] = mapped_column(String(240))
    short_name: Mapped[str] = mapped_column(String(160))
    hub: Mapped[str] = mapped_column(String(240))
    manager: Mapped[str] = mapped_column(String(200))
    active_shipments: Mapped[int] = mapped_column(Integer, default=0)
    planned_shipments: Mapped[int] = mapped_column(Integer, default=0)
    otif_rate: Mapped[float] = mapped_column(Float, default=0)
    otif_target: Mapped[float] = mapped_column(Float, default=0)
    freight_cost_m: Mapped[float] = mapped_column(Float, default=0)
    dem_det_risk_m: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[str] = mapped_column(String(30), default="ok")
    status_label: Mapped[str] = mapped_column(String(200), default="")
    ai_saved_hours: Mapped[int] = mapped_column(Integer, default=0)
    ai_saved_money_m: Mapped[float] = mapped_column(Float, default=0)

    risks: Mapped[list["Risk"]] = relationship(
        back_populates="operation", cascade="all, delete-orphan", order_by="Risk.id"
    )


class Risk(Base):
    __tablename__ = "risks"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    ops_id: Mapped[str] = mapped_column(ForeignKey("operations.id", ondelete="CASCADE"), index=True)
    severity: Mapped[str] = mapped_column(String(20), default="medium")
    category: Mapped[str] = mapped_column(String(120), default="")
    title: Mapped[str] = mapped_column(String(300))
    detail: Mapped[str] = mapped_column(Text, default="")
    impact: Mapped[str] = mapped_column(Text, default="")
    action_label: Mapped[str] = mapped_column(String(160), default="")
    action_type: Mapped[str] = mapped_column(String(60), default="")
    timestamp: Mapped[str] = mapped_column(String(60), default="")

    operation: Mapped[Operation] = relationship(back_populates="risks")


class QueueShipment(Base):
    __tablename__ = "queue_shipments"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    ops_id: Mapped[str] = mapped_column(String(40), index=True)
    customer: Mapped[str] = mapped_column(String(200), default="")
    route: Mapped[str] = mapped_column(String(200), default="")
    mode: Mapped[str] = mapped_column(String(80), default="")
    etd: Mapped[str] = mapped_column(String(20), default="")
    eta: Mapped[str] = mapped_column(String(20), default="")
    status: Mapped[str] = mapped_column(String(300), default="on_track")
    status_label: Mapped[str] = mapped_column(String(80), default="")
    next_action: Mapped[str] = mapped_column(String(300), default="")
    owner: Mapped[str] = mapped_column(String(120), default="")


class CutOffDeadline(Base):
    __tablename__ = "cutoff_deadlines"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    shipment_id: Mapped[str] = mapped_column(String(40), default="")
    ops_id: Mapped[str] = mapped_column(String(40), index=True)
    customer: Mapped[str] = mapped_column(String(200), default="")
    mode: Mapped[str] = mapped_column(String(80), default="")
    cfs_cutoff: Mapped[str] = mapped_column(String(30), default="")
    si_cutoff: Mapped[str] = mapped_column(String(30), default="")
    docs_updated: Mapped[bool] = mapped_column(Boolean, default=False)
    cfs_done: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_text("false"))
    si_done: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_text("false"))
    docs_note: Mapped[str] = mapped_column(String(300), default="")


class Port(Base):
    __tablename__ = "ports"

    code: Mapped[str] = mapped_column(String(12), primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    country: Mapped[str] = mapped_column(String(80), default="")
    type: Mapped[str] = mapped_column(String(20), default="sea")
    aliases: Mapped[list] = mapped_column(JSON, default=list)
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=sa_text("true"))


class Shipment(Base):
    __tablename__ = "shipments"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    ops_id: Mapped[str] = mapped_column(String(40), index=True)
    customer: Mapped[str] = mapped_column(String(200))
    route: Mapped[str] = mapped_column(String(200))
    mode: Mapped[str] = mapped_column(String(80))
    service: Mapped[str] = mapped_column(String(60), default="")
    incoterm: Mapped[str] = mapped_column(String(20), default="")
    etd: Mapped[str] = mapped_column(String(20), default="")
    eta: Mapped[str] = mapped_column(String(20), default="")
    owner: Mapped[str] = mapped_column(String(120), default="")
    cargo: Mapped[str] = mapped_column(String(160), default="")
    hs_code: Mapped[str] = mapped_column(String(40), default="")
    cartons: Mapped[int] = mapped_column(Integer, default=0)
    gross_kg: Mapped[float] = mapped_column(Float, default=0)
    cbm: Mapped[float] = mapped_column(Float, default=0)
    origin: Mapped[str] = mapped_column(String(200), default="")
    destination: Mapped[str] = mapped_column(String(200), default="")
    origin_port_code: Mapped[str] = mapped_column(String(12), default="")
    destination_port_code: Mapped[str] = mapped_column(String(12), default="")
    containers: Mapped[list] = mapped_column(JSON, default=list, server_default=sa_text("'[]'"))
    contact_id: Mapped[str] = mapped_column(String(40), default="")
    note: Mapped[str] = mapped_column(Text, default="")
    stage: Mapped[str] = mapped_column(String(30), default="new")
    created_at: Mapped[str] = mapped_column(String(20), default="")
    updated_at: Mapped[str] = mapped_column(String(20), default="")
    booking_no: Mapped[str] = mapped_column(String(80), default="")
    carrier: Mapped[str] = mapped_column(String(80), default="")
    vessel: Mapped[str] = mapped_column(String(100), default="")
    voyage: Mapped[str] = mapped_column(String(30), default="")
    quote_status: Mapped[str] = mapped_column(String(30), default="draft")
    quote_amount: Mapped[float] = mapped_column(Float, default=0)
    customs_status: Mapped[str] = mapped_column(String(30), default="pending")
    customs_decl: Mapped[str] = mapped_column(String(60), default="")
    invoice_no: Mapped[str] = mapped_column(String(60), default="")
    invoice_amount: Mapped[float] = mapped_column(Float, default=0)
    paid_amount: Mapped[float] = mapped_column(Float, default=0)
    quote_items: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, server_default=sa_text("'[]'"))
    payments: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, server_default=sa_text("'[]'"))
    deleted_at: Mapped[str | None] = mapped_column(String(30), nullable=True, default=None)


class Contact(Base):
    __tablename__ = "contacts"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    group: Mapped[str] = mapped_column(String(30), default="customer")
    contact_name: Mapped[str] = mapped_column(String(120), default="")
    title: Mapped[str] = mapped_column(String(160), default="")
    phone: Mapped[str] = mapped_column(String(60), default="")
    email: Mapped[str] = mapped_column(String(160), default="")
    zalo: Mapped[str] = mapped_column(String(60), default="")
    address: Mapped[str] = mapped_column(String(240), default="")
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    notes: Mapped[str] = mapped_column(Text, default="")
    related_shipments: Mapped[list[str]] = mapped_column(JSON, default=list)
    updated_at: Mapped[str] = mapped_column(String(20), default="")
    deleted_at: Mapped[str | None] = mapped_column(String(30), nullable=True, default=None)


class Carrier(Base):
    __tablename__ = "carriers"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    code: Mapped[str] = mapped_column(String(20), default="")
    category: Mapped[str] = mapped_column(String(120), default="")
    routes: Mapped[str] = mapped_column(String(240), default="")
    monthly_spend_m: Mapped[float] = mapped_column(Float, default=0)
    shipments_month: Mapped[int] = mapped_column(Integer, default=0)
    ai_score: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(30), default="ok")
    status_text: Mapped[str] = mapped_column(String(120), default="")
    otif_score: Mapped[int] = mapped_column(Integer, default=0)
    claim_free_score: Mapped[int] = mapped_column(Integer, default=0)
    price_score: Mapped[int] = mapped_column(Integer, default=0)
    docs_score: Mapped[int] = mapped_column(Integer, default=0)
    on_time_trips: Mapped[int] = mapped_column(Integer, default=0)
    total_trips: Mapped[int] = mapped_column(Integer, default=0)
    open_claims: Mapped[int] = mapped_column(Integer, default=0)
    contact_name: Mapped[str] = mapped_column(String(200), default="")
    phone: Mapped[str] = mapped_column(String(60), default="")
    email: Mapped[str] = mapped_column(String(160), default="")
    ai_diagnosis: Mapped[str] = mapped_column(Text, default="")


class Claim(Base):
    __tablename__ = "claims"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    date: Mapped[str] = mapped_column(String(30), default="")
    shipment: Mapped[str] = mapped_column(String(160), default="")
    shipment_id: Mapped[str | None] = mapped_column(ForeignKey("shipments.id", ondelete="SET NULL"), nullable=True, index=True)
    vendor: Mapped[str] = mapped_column(String(200), default="")
    type: Mapped[str] = mapped_column(String(160), default="")
    severity: Mapped[str] = mapped_column(String(20), default="medium")
    desc: Mapped[str] = mapped_column("description", Text, default="")
    value_m: Mapped[str] = mapped_column(String(40), default="")
    status: Mapped[str] = mapped_column(String(30), default="open")
    version: Mapped[int] = mapped_column(Integer, default=1, server_default="1")
    updated_at: Mapped[str] = mapped_column(String(30), default="", server_default="")
    updated_by: Mapped[str] = mapped_column(String(120), default="", server_default="")


class DebitNote(Base):
    __tablename__ = "debit_notes"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    code: Mapped[str] = mapped_column(String(200))
    vendor: Mapped[str] = mapped_column(String(160), default="")
    shipment: Mapped[str] = mapped_column(String(160), default="")
    submitted_date: Mapped[str] = mapped_column(String(20), default="")
    billed_amount_m: Mapped[float] = mapped_column(Float, default=0)
    ai_verified_amount_m: Mapped[float] = mapped_column(Float, default=0)
    discrepancy_m: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[str] = mapped_column(String(30), default="pending_audit")
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    audit_history: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, server_default=sa_text("'[]'"))


class Quote(Base):
    __tablename__ = "quotes"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    shipment_id: Mapped[str | None] = mapped_column(String(40), ForeignKey("shipments.id", ondelete="SET NULL"), nullable=True, index=True)
    customer: Mapped[str] = mapped_column(String(200), default="")
    contact_id: Mapped[str] = mapped_column(String(40), default="")
    sales_name: Mapped[str] = mapped_column(String(160), default="")
    sales_initials: Mapped[str] = mapped_column(String(12), default="")
    incoterm: Mapped[str] = mapped_column(String(10), default="FOB")
    mode: Mapped[str] = mapped_column(String(30), default="FCL")
    containers: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    truck: Mapped[str] = mapped_column(String(80), default="")
    gross_weight: Mapped[float] = mapped_column(Float, default=0)
    cbm: Mapped[float] = mapped_column(Float, default=0)
    origin: Mapped[str] = mapped_column(String(200), default="")
    origin_port_code: Mapped[str] = mapped_column(String(12), default="")
    destination: Mapped[str] = mapped_column(String(200), default="")
    destination_port_code: Mapped[str] = mapped_column(String(12), default="")
    carrier: Mapped[str] = mapped_column(String(160), default="")
    etd: Mapped[str] = mapped_column(String(20), default="")
    transit_time: Mapped[str] = mapped_column(String(80), default="")
    schedule: Mapped[str] = mapped_column(String(200), default="")
    free_time: Mapped[str] = mapped_column(String(80), default="")
    payment_terms: Mapped[str] = mapped_column(String(200), default="")
    valid_until: Mapped[str] = mapped_column(String(20), default="")
    currency: Mapped[str] = mapped_column(String(10), default="VND")
    fx_rates: Mapped[dict[str, float]] = mapped_column(JSON, default=dict)
    discount_type: Mapped[str] = mapped_column(String(20), default="percent")
    discount_value: Mapped[float] = mapped_column(Float, default=0)
    vat_rate: Mapped[float] = mapped_column(Float, default=0)
    vat_scope: Mapped[str] = mapped_column(String(10), default="all")
    remarks: Mapped[str] = mapped_column(Text, default="")
    remarks_manual: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[str] = mapped_column(String(30), default="")
    updated_at: Mapped[str] = mapped_column(String(30), default="")
    created_by: Mapped[str] = mapped_column(String(160), default="")


class QuoteLine(Base):
    __tablename__ = "quote_lines"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    quote_id: Mapped[str] = mapped_column(String(80), ForeignKey("quotes.id", ondelete="CASCADE"), index=True)
    segment: Mapped[str] = mapped_column(String(20), default="freight")
    description: Mapped[str] = mapped_column(String(300), default="")
    qty: Mapped[float] = mapped_column(Float, default=1)
    unit: Mapped[str] = mapped_column(String(40), default="")
    currency: Mapped[str] = mapped_column(String(10), default="VND")
    unit_price: Mapped[float] = mapped_column(Float, default=0)
    responsibility: Mapped[str] = mapped_column(String(10), default="seller")
    optional: Mapped[bool] = mapped_column(Boolean, default=False)
    incoterm: Mapped[str] = mapped_column(String(10), default="")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class QuoteVersion(Base):
    __tablename__ = "quote_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    quote_id: Mapped[str] = mapped_column(String(80), ForeignKey("quotes.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    snapshot: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    note: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[str] = mapped_column(String(30), default="")
    created_by: Mapped[str] = mapped_column(String(160), default="")


class FxRate(Base):
    __tablename__ = "fx_rates"

    code: Mapped[str] = mapped_column(String(10), primary_key=True)
    name: Mapped[str] = mapped_column(String(80), default="")
    rate_to_vnd: Mapped[float] = mapped_column(Float, default=1)
    updated_at: Mapped[str] = mapped_column(String(30), default="")


class PublicLink(Base):
    __tablename__ = "public_links"

    token: Mapped[str] = mapped_column(String(100), primary_key=True)
    kind: Mapped[str] = mapped_column(String(20), default="shipment")
    target_id: Mapped[str] = mapped_column(String(80), index=True)
    expires_at: Mapped[str] = mapped_column(String(40), default="")
    created_at: Mapped[str] = mapped_column(String(30), default="")
    created_by: Mapped[str] = mapped_column(String(160), default="")
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)


class QuoteRequest(Base):
    __tablename__ = "quote_requests"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    company: Mapped[str] = mapped_column(String(200), default="")
    contact_name: Mapped[str] = mapped_column(String(160), default="")
    email: Mapped[str] = mapped_column(String(200), default="")
    phone: Mapped[str] = mapped_column(String(60), default="")
    origin: Mapped[str] = mapped_column(String(200), default="")
    destination: Mapped[str] = mapped_column(String(200), default="")
    mode: Mapped[str] = mapped_column(String(40), default="FCL")
    incoterm: Mapped[str] = mapped_column(String(10), default="FOB")
    cargo: Mapped[str] = mapped_column(Text, default="")
    gross_weight: Mapped[float] = mapped_column(Float, default=0)
    cbm: Mapped[float] = mapped_column(Float, default=0)
    message: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="new")
    assigned_to: Mapped[str] = mapped_column(String(160), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    source: Mapped[str] = mapped_column(String(40), default="website")
    created_at: Mapped[str] = mapped_column(String(30), default="")
    updated_at: Mapped[str] = mapped_column(String(30), default="")


class Workflow(Base):
    __tablename__ = "workflows"

    id: Mapped[str] = mapped_column(String(60), primary_key=True)
    name: Mapped[str] = mapped_column(String(300))
    category: Mapped[str] = mapped_column(String(120), default="")
    trigger: Mapped[str] = mapped_column(Text, default="")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    runs_today: Mapped[int] = mapped_column(Integer, default=0)
    time_saved: Mapped[str] = mapped_column(String(80), default="")
    nodes: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    sample_logs: Mapped[list[str]] = mapped_column(JSON, default=list)
    event: Mapped[str] = mapped_column(String(60), default="manual", server_default="manual")
    steps: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, server_default=sa_text("'[]'"))
    input_schema: Mapped[dict[str, Any]] = mapped_column(JSON, default=lambda: {"type": "object", "properties": {"shipmentId": {"type": "string"}}}, server_default=sa_text("'{}'"))
    output_schema: Mapped[dict[str, Any]] = mapped_column(JSON, default=lambda: {"type": "object", "properties": {"summary": {"type": "string"}}}, server_default=sa_text("'{}'"))
    risk_level: Mapped[str] = mapped_column(String(20), default="medium", server_default="medium")
    skill: Mapped[str] = mapped_column(String(120), default="", server_default="")
    subagent: Mapped[str] = mapped_column(String(120), default="", server_default="")


class WorkflowRun(Base):
    __tablename__ = "workflow_runs"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    workflow_id: Mapped[str] = mapped_column(String(60), index=True)
    workflow_name: Mapped[str] = mapped_column(String(300), default="")
    trigger_event: Mapped[str] = mapped_column(String(60), default="manual")
    entity_type: Mapped[str] = mapped_column(String(40), default="")
    entity_id: Mapped[str] = mapped_column(String(60), default="")
    status: Mapped[str] = mapped_column(String(20), default="success")
    triggered_by: Mapped[str] = mapped_column(String(120), default="")
    started_at: Mapped[str] = mapped_column(String(30), default="")
    finished_at: Mapped[str] = mapped_column(String(30), default="")
    duration_ms: Mapped[float] = mapped_column(Float, default=0)
    created_epoch: Mapped[float] = mapped_column(Float, default=0.0, server_default="0")
    steps: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    logs: Mapped[list[str]] = mapped_column(JSON, default=list)
    summary: Mapped[str] = mapped_column(Text, default="")


class EmailIntake(Base):
    __tablename__ = "email_intake"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    provider: Mapped[str] = mapped_column(String(20), default="gmail", server_default="gmail")
    message_id: Mapped[str] = mapped_column(String(500), unique=True, index=True, default="")
    sender: Mapped[str] = mapped_column(String(300), default="")
    subject: Mapped[str] = mapped_column(String(500), default="")
    shipment_id: Mapped[str] = mapped_column(String(60), default="")
    status: Mapped[str] = mapped_column(String(30), default="imported")
    attachments: Mapped[list[str]] = mapped_column(JSON, default=list)
    documents: Mapped[list[str]] = mapped_column(JSON, default=list)
    error: Mapped[str] = mapped_column(Text, default="")
    received_at: Mapped[str] = mapped_column(String(40), default="")
    processed_at: Mapped[str] = mapped_column(String(30), default="")


class VisionFeed(Base):
    __tablename__ = "vision_feeds"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    shipment_id: Mapped[str | None] = mapped_column(ForeignKey("shipments.id", ondelete="SET NULL"), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(260))
    status: Mapped[str] = mapped_column(String(30), default="ok")
    metric_left: Mapped[str] = mapped_column(String(200), default="")
    metric_right: Mapped[str] = mapped_column(String(200), default="")
    last_alert: Mapped[str] = mapped_column(Text, default="")
    zones: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)


class ShipmentTask(Base):
    __tablename__ = "shipment_tasks"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(300))
    assignee: Mapped[str] = mapped_column(String(120), default="")
    due: Mapped[str] = mapped_column(String(20), default="")
    done: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[str] = mapped_column(String(30), default="")
    created_by: Mapped[str] = mapped_column(String(120), default="")


class ShipmentApproval(Base):
    __tablename__ = "shipment_approvals"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(300))
    level: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    requested_by: Mapped[str] = mapped_column(String(120), default="")
    requested_by_id: Mapped[str] = mapped_column(String(120), default="", server_default="")
    note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[str] = mapped_column(String(30), default="")
    decided_by: Mapped[str] = mapped_column(String(120), default="")
    decided_at: Mapped[str] = mapped_column(String(30), default="")
    decision_note: Mapped[str] = mapped_column(Text, default="")
    approved_level: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    decisions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, server_default=sa_text("'[]'"))


class ShipmentDocument(Base):
    __tablename__ = "shipment_documents"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(260))
    kind: Mapped[str] = mapped_column(String(20), default="file")
    category: Mapped[str] = mapped_column(String(30), default="other", server_default="other")
    size: Mapped[int] = mapped_column(Integer, default=0)
    content_type: Mapped[str] = mapped_column(String(120), default="application/octet-stream")
    storage_key: Mapped[str] = mapped_column(String(400), default="")
    uploaded_at: Mapped[str] = mapped_column(String(30), default="")
    uploaded_by: Mapped[str] = mapped_column(String(120), default="")
    ocr_status: Mapped[str] = mapped_column(String(20), default="none", server_default="none")
    ocr_confidence: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    ocr_fields: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, server_default=sa_text("'[]'"))
    ocr_provider: Mapped[str] = mapped_column(String(30), default="mock", server_default="mock")
    pod_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_text("false"))
    pod_verified_by: Mapped[str] = mapped_column(String(120), default="", server_default="")
    pod_verified_at: Mapped[str] = mapped_column(String(30), default="", server_default="")
    pod_signed_by: Mapped[str] = mapped_column(String(160), default="", server_default="")
    pod_signed_at: Mapped[str] = mapped_column(String(30), default="", server_default="")
    pod_signature_hash: Mapped[str] = mapped_column(String(128), default="", server_default="")
    ocr_approved: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_text("false"))
    ocr_approved_by: Mapped[str] = mapped_column(String(160), default="", server_default="")
    ocr_approved_at: Mapped[str] = mapped_column(String(30), default="", server_default="")
    ocr_approved_fields: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, server_default=sa_text("'[]'"))


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    time: Mapped[str] = mapped_column(String(30), default="")
    user_name: Mapped[str] = mapped_column(String(120), default="")
    user_role: Mapped[str] = mapped_column(String(20), default="")
    action: Mapped[str] = mapped_column(String(200), default="")
    entity_type: Mapped[str] = mapped_column(String(40), default="", index=True)
    entity_id: Mapped[str] = mapped_column(String(60), default="", index=True)
    detail: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, server_default=sa_text("'{}'"))


class RateCard(Base):
    __tablename__ = "rate_cards"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    mode: Mapped[str] = mapped_column(String(80))
    kind: Mapped[str] = mapped_column(String(30), default="fcl")
    unit: Mapped[str] = mapped_column(String(30), default="")
    containers: Mapped[int] = mapped_column(Integer, default=1)
    ocean_unit_price: Mapped[float] = mapped_column(Float, default=0)
    thc_unit_price: Mapped[float] = mapped_column(Float, default=0)
    cfs_unit_price: Mapped[float] = mapped_column(Float, default=0)
    docs_fee: Mapped[float] = mapped_column(Float, default=0)
    effective: Mapped[str] = mapped_column(String(40), default="")
    note: Mapped[str] = mapped_column(Text, default="")


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    time: Mapped[str] = mapped_column(String(30), default="")
    title: Mapped[str] = mapped_column(String(300))
    detail: Mapped[str] = mapped_column(Text, default="")
    kind: Mapped[str] = mapped_column(String(30), default="info")
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    role: Mapped[str] = mapped_column(String(20), default="all")
    shipment_id: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    username: Mapped[str] = mapped_column(String(60), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    employee_code: Mapped[str] = mapped_column(String(50), default="", server_default="")
    department: Mapped[str] = mapped_column(String(100), default="", server_default="")
    # Phạm vi mảng vận hành được phép truy cập (CSV ops_id; rỗng = không có scope mảng, chỉ theo owner/assignee).
    ops_ids: Mapped[str] = mapped_column(String(200), default="", server_default="")
    role: Mapped[str] = mapped_column(String(20), default="staff")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    password_hash: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[str] = mapped_column(String(30), default="")
    updated_at: Mapped[str] = mapped_column(String(30), default="")
    last_login_at: Mapped[str] = mapped_column(String(30), default="")


class ChatMessage(Base):
    """Tin nhắn chat nội bộ (1-1) giữa các tài khoản người dùng đang hoạt động."""

    __tablename__ = "chat_messages"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    sender_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    recipient_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    body: Mapped[str] = mapped_column(Text, default="")
    attachment_id: Mapped[str] = mapped_column(String(50), default="", server_default="")
    created_at: Mapped[str] = mapped_column(String(30), default="")
    created_epoch: Mapped[float] = mapped_column(Float, default=0.0, index=True)
    read_at: Mapped[str] = mapped_column(String(30), default="")
    read_epoch: Mapped[float] = mapped_column(Float, default=0.0)


class ChatAttachment(Base):
    """Tệp/ảnh đính kèm chat (lưu qua storage local/S3)."""

    __tablename__ = "chat_attachments"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    uploader_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(255), default="")
    content_type: Mapped[str] = mapped_column(String(120), default="application/octet-stream")
    size: Mapped[int] = mapped_column(Integer, default=0)
    storage_key: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[str] = mapped_column(String(30), default="")
    created_epoch: Mapped[float] = mapped_column(Float, default=0.0)


class ChatGroup(Base):
    __tablename__ = "chat_groups"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), default="")
    created_by: Mapped[str] = mapped_column(String(40), default="")
    created_at: Mapped[str] = mapped_column(String(30), default="")
    created_epoch: Mapped[float] = mapped_column(Float, default=0.0)


class ChatGroupMember(Base):
    __tablename__ = "chat_group_members"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    group_id: Mapped[str] = mapped_column(ForeignKey("chat_groups.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    joined_at: Mapped[str] = mapped_column(String(30), default="")
    joined_epoch: Mapped[float] = mapped_column(Float, default=0.0)
    last_read_epoch: Mapped[float] = mapped_column(Float, default=0.0)


class ChatGroupMessage(Base):
    __tablename__ = "chat_group_messages"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    group_id: Mapped[str] = mapped_column(ForeignKey("chat_groups.id", ondelete="CASCADE"), index=True)
    sender_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    body: Mapped[str] = mapped_column(Text, default="")
    attachment_id: Mapped[str] = mapped_column(String(50), default="", server_default="")
    created_at: Mapped[str] = mapped_column(String(30), default="")
    created_epoch: Mapped[float] = mapped_column(Float, default=0.0, index=True)


class WorkflowEventOutbox(Base):
    """Outbox bền cho event workflow: ghi cùng transaction nghiệp vụ rồi dispatch sau commit."""

    __tablename__ = "workflow_event_outbox"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event: Mapped[str] = mapped_column(String(80), index=True)
    entity_type: Mapped[str] = mapped_column(String(40), default="")
    entity_id: Mapped[str] = mapped_column(String(80), default="")
    context: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, server_default=sa_text("'{}'"))
    actor: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, server_default=sa_text("'{}'"))
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[str] = mapped_column(String(30), default="")
    processed_at: Mapped[str] = mapped_column(String(30), default="")


class IdempotencyKey(Base):
    """Lưu response theo Idempotency-Key để retry request không nhân đôi giao dịch."""

    __tablename__ = "idempotency_keys"

    key: Mapped[str] = mapped_column(String(120), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(60), default="")
    method: Mapped[str] = mapped_column(String(10), default="")
    path: Mapped[str] = mapped_column(String(300), default="")
    request_hash: Mapped[str] = mapped_column(String(64), default="")
    status_code: Mapped[int] = mapped_column(Integer, default=200)
    response: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, server_default=sa_text("'{}'"))
    created_at: Mapped[str] = mapped_column(String(30), default="")
