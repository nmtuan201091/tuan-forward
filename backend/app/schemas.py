import re
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator, model_validator
from pydantic.alias_generators import to_camel

DATE_RE = re.compile(r"^\d{2}/\d{2}/\d{4}$")


def parse_real_date(value: str) -> datetime:
    """Validate ngày thật dd/mm/yyyy (loại 31/02, 30/02...)."""
    return datetime.strptime((value or "").strip(), "%d/%m/%Y")


def check_real_date(value: str) -> str:
    v = (value or "").strip()
    if not DATE_RE.match(v):
        raise ValueError("Ngày phải theo định dạng dd/mm/yyyy")
    try:
        parse_real_date(v)
    except ValueError as exc:
        raise ValueError("Ngày không có thật (dd/mm/yyyy)") from exc
    return v
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
STAGES = {"new", "booking", "docs", "customs", "transit", "delivered", "billed", "closed"}
CONTACT_GROUPS = {"customer", "carrier", "trucking", "logistics", "internal"}
CONTAINER_TYPES = {"20DC", "40DC", "40HC", "45HC", "20RF", "40RF", "20OT", "40OT", "20FR", "40FR"}
SERVICE_OPTIONS = ("FCL", "LCL", "Trucking nội địa", "Kho bãi/CFS", "Hải quan", "Door-to-door")
LEGACY_SERVICE_MAP = {"FCL export": "FCL", "FCL import": "FCL", "LCL consol": "LCL"}
INCOTERM_OPTIONS = ("EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF", "N/A")


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


# ---------------- Operations & dashboard ----------------


class RiskOut(CamelModel):
    id: str
    ops_id: str
    severity: str
    category: str
    title: str
    detail: str
    impact: str
    action_label: str
    action_type: str
    timestamp: str


class OperationOut(CamelModel):
    id: str
    code: str
    name: str
    short_name: str
    hub: str
    manager: str
    active_shipments: int
    planned_shipments: int
    otif_rate: float
    otif_target: float
    freight_cost_m: float
    dem_det_risk_m: float
    status: str
    status_label: str
    ai_saved_hours: int
    ai_saved_money_m: float
    risks: list[RiskOut] = []


class QueueShipmentOut(CamelModel):
    id: str
    ops_id: str
    customer: str
    route: str
    mode: str
    etd: str
    eta: str
    status: str
    status_label: str
    next_action: str
    owner: str


class CutOffOut(CamelModel):
    id: str
    shipment_id: str
    ops_id: str
    customer: str
    mode: str
    cfs_cutoff: str
    si_cutoff: str
    docs_updated: bool
    cfs_done: bool = False
    si_done: bool = False
    docs_note: str


class CutOffUpdate(CamelModel):
    docs_updated: bool | None = None
    cfs_done: bool | None = None
    si_done: bool | None = None


class CutOffCreate(CamelModel):
    mode: str = Field(default="", max_length=80)
    cfs_cutoff: str = Field(default="", max_length=30)
    si_cutoff: str = Field(default="", max_length=30)
    docs_note: str = Field(default="", max_length=300)

    @field_validator("cfs_cutoff", "si_cutoff")
    @classmethod
    def _check_cutoff_time(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            return v
        for fmt in ("%d/%m/%Y %H:%M", "%d/%m/%Y"):
            try:
                datetime.strptime(v, fmt)
                return v
            except ValueError:
                continue
        raise ValueError("Mốc cut-off phải theo dạng dd/mm/yyyy HH:mm (ngày hợp lệ)")


class ContainerLine(CamelModel):
    type: str
    quantity: int = Field(ge=1, le=99)

    @field_validator("type")
    @classmethod
    def _check_type(cls, v: str) -> str:
        v = (v or "").strip().upper()
        if v not in CONTAINER_TYPES:
            raise ValueError(f"Loại container không hợp lệ (hỗ trợ: {', '.join(sorted(CONTAINER_TYPES))})")
        return v


class PortOut(CamelModel):
    code: str
    name: str
    country: str
    type: str
    aliases: list[str] = []
    active: bool = True


class PortCreate(CamelModel):
    model_config = ConfigDict(extra="forbid")
    code: str = Field(min_length=3, max_length=12)
    name: str = Field(min_length=2, max_length=160)
    country: str = Field(default="", max_length=80)
    type: Literal["sea", "air", "land", "warehouse"] = "sea"
    aliases: list[str] = []

    @field_validator("code")
    @classmethod
    def _code_upper(cls, v: str) -> str:
        v = (v or "").strip().upper()
        if not re.match(r"^[A-Z0-9]{3,12}$", v):
            raise ValueError("Mã cảng chỉ gồm chữ/số, 3–12 ký tự")
        return v

    @field_validator("name", "country")
    @classmethod
    def _trim(cls, v: str) -> str:
        return (v or "").strip()


class StageOut(CamelModel):
    id: str
    label: str


# ---------------- Shipments ----------------


class QuoteItemOut(CamelModel):
    desc: str
    qty: float
    unit: str
    unit_price: float


class PaymentOut(CamelModel):
    id: str
    date: str
    amount: float
    method: str
    ref: str


class PaymentCreate(CamelModel):
    amount: float = Field(gt=0)
    method: str = Field(min_length=1)
    ref: str = ""
    date: str | None = None

    @field_validator("date")
    @classmethod
    def _check_date(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return v
        return check_real_date(v)


class ShipmentTaskOut(CamelModel):
    id: str
    shipment_id: str
    title: str
    assignee: str
    due: str
    done: bool
    created_at: str
    created_by: str


class ShipmentTaskCreate(CamelModel):
    title: str = Field(min_length=1)
    assignee: str = ""
    due: str = ""

    @field_validator("due")
    @classmethod
    def _check_due(cls, v: str) -> str:
        if v:
            return check_real_date(v)
        return v


class ShipmentTaskUpdate(CamelModel):
    title: str | None = Field(default=None, min_length=1)
    assignee: str | None = None
    due: str | None = None
    done: bool | None = None

    @field_validator("due")
    @classmethod
    def _check_due(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if v:
            return check_real_date(v)
        return v


class ShipmentApprovalOut(CamelModel):
    id: str
    shipment_id: str
    title: str
    level: int
    status: str
    requested_by: str
    note: str
    created_at: str
    decided_by: str
    decided_at: str
    decision_note: str
    approved_level: int = 0
    requested_by_id: str = ""
    decisions: list[dict[str, Any]] = []


class ShipmentApprovalCreate(CamelModel):
    title: str = Field(min_length=1)
    level: int = Field(default=1, ge=1, le=3)
    note: str = ""


class ShipmentApprovalUpdate(CamelModel):
    status: Literal["approved", "rejected", "withdrawn"]
    decision_note: str = ""
    expected_level: int | None = Field(default=None, ge=1, le=3)


class ShipmentDocumentOut(CamelModel):
    id: str
    shipment_id: str
    name: str
    kind: str
    category: str = "other"
    size: int
    content_type: str
    uploaded_at: str
    uploaded_by: str
    download_url: str
    presigned_url: str | None = None
    ocr_status: str = "none"
    ocr_confidence: float | None = None
    ocr_fields: list[dict[str, Any]] = []
    ocr_provider: str = "mock"
    pod_verified: bool = False
    pod_verified_by: str = ""
    pod_verified_at: str = ""
    pod_signed_by: str = ""
    pod_signed_at: str = ""
    pod_signature_hash: str = ""
    ocr_approved: bool = False
    ocr_approved_by: str = ""
    ocr_approved_at: str = ""
    ocr_approved_fields: list[dict[str, Any]] = []


class OcrApproveIn(CamelModel):
    fields: list[dict[str, Any]] | None = None
    apply_to_shipment: bool = True
    note: str = ""


class AuditLogOut(CamelModel):
    id: int
    time: str
    user_name: str
    user_role: str
    action: str
    entity_type: str
    entity_id: str
    detail: dict[str, Any] = {}


class ShipmentOut(CamelModel):
    id: str
    ops_id: str
    customer: str
    route: str
    mode: str
    service: str
    incoterm: str
    etd: str
    eta: str
    owner: str
    cargo: str
    hs_code: str
    cartons: int
    gross_kg: float
    cbm: float
    note: str
    stage: str
    created_at: str
    updated_at: str
    booking_no: str
    carrier: str
    vessel: str
    voyage: str
    quote_status: str
    quote_amount: float
    customs_status: str
    customs_decl: str
    invoice_no: str
    invoice_amount: float
    paid_amount: float
    quote_items: list[QuoteItemOut] = []
    payments: list[PaymentOut] = []
    origin: str = ""
    destination: str = ""
    origin_port_code: str = ""
    destination_port_code: str = ""
    containers: list[ContainerLine] = []
    contact_id: str = ""
    deleted_at: str | None = None

    @computed_field
    @property
    def mode_summary(self) -> str:
        if self.mode.upper() == "FCL" and self.containers:
            return " + ".join(f"{c.quantity}×{c.type}" for c in self.containers)
        if self.mode.upper() == "LCL":
            return f"LCL {self.cbm:g} CBM" if self.cbm else "LCL"
        return self.mode


class ShipmentDetailOut(ShipmentOut):
    tasks: list[ShipmentTaskOut] = []
    approvals: list[ShipmentApprovalOut] = []
    documents: list[ShipmentDocumentOut] = []
    history: list[AuditLogOut] = []


class ShipmentPageOut(CamelModel):
    items: list[ShipmentOut]
    total: int
    page: int
    page_size: int
    pages: int


class ShipmentBase(CamelModel):
    model_config = ConfigDict(extra="forbid")
    ops_id: str = Field(min_length=1)
    customer: str = Field(min_length=2)
    route: str = Field(min_length=3)
    mode: str = Field(min_length=2)
    service: str = ""
    incoterm: str = ""
    etd: str
    eta: str
    owner: str = Field(min_length=2)
    cargo: str = ""
    hs_code: str = ""
    cartons: int = Field(default=0, ge=0)
    gross_kg: float = Field(default=0, ge=0)
    cbm: float = Field(default=0, ge=0)
    origin: str = Field(default="", max_length=200)
    destination: str = Field(default="", max_length=200)
    origin_port_code: str = Field(default="", max_length=12)
    destination_port_code: str = Field(default="", max_length=12)
    containers: list[ContainerLine] = []
    contact_id: str = Field(default="", max_length=40)
    note: str = ""
    carrier: str = Field(default="", max_length=80)
    stage: str = "new"

    @field_validator("etd", "eta")
    @classmethod
    def _check_date(cls, v: str) -> str:
        return check_real_date(v)

    @model_validator(mode="after")
    def _check_eta_after_etd(self):
        if parse_real_date(self.eta) < parse_real_date(self.etd):
            raise ValueError("ETA phải lớn hơn hoặc bằng ETD")
        return self

    @field_validator("stage")
    @classmethod
    def _check_stage(cls, v: str) -> str:
        if v not in STAGES:
            raise ValueError("Chặng không hợp lệ")
        return v

    @field_validator("service")
    @classmethod
    def _check_service(cls, v: str) -> str:
        v = (v or "").strip()
        v = LEGACY_SERVICE_MAP.get(v, v)
        if v and v not in SERVICE_OPTIONS:
            raise ValueError(f"Dịch vụ không hợp lệ (hỗ trợ: {', '.join(SERVICE_OPTIONS)})")
        return v

    @field_validator("incoterm")
    @classmethod
    def _check_incoterm(cls, v: str) -> str:
        v = (v or "").strip().upper()
        if v == "N/A":
            return v
        if v and v not in INCOTERM_OPTIONS:
            raise ValueError(f"Incoterm không hợp lệ (hỗ trợ: {', '.join(INCOTERM_OPTIONS)})")
        return v


class ShipmentCreate(ShipmentBase):
    pass


class ShipmentUpdate(CamelModel):
    model_config = ConfigDict(extra="forbid")
    ops_id: str | None = None
    customer: str | None = Field(default=None, min_length=2)
    route: str | None = Field(default=None, min_length=3)
    mode: str | None = Field(default=None, min_length=2)
    service: str | None = None
    incoterm: str | None = None
    etd: str | None = None
    eta: str | None = None
    owner: str | None = Field(default=None, min_length=2)
    cargo: str | None = None
    hs_code: str | None = None
    cartons: int | None = Field(default=None, ge=0)
    gross_kg: float | None = Field(default=None, ge=0)
    cbm: float | None = Field(default=None, ge=0)
    origin: str | None = Field(default=None, max_length=200)
    destination: str | None = Field(default=None, max_length=200)
    origin_port_code: str | None = Field(default=None, max_length=12)
    destination_port_code: str | None = Field(default=None, max_length=12)
    containers: list[ContainerLine] | None = None
    contact_id: str | None = Field(default=None, max_length=40)
    note: str | None = None
    stage: str | None = None
    # Nghiệp vụ ghi trực tiếp trên lô (trước đây chỉ có dữ liệu seed)
    booking_no: str | None = Field(default=None, max_length=80)
    carrier: str | None = Field(default=None, max_length=80)
    vessel: str | None = Field(default=None, max_length=100)
    voyage: str | None = Field(default=None, max_length=30)
    quote_status: str | None = Field(default=None, max_length=30)
    quote_items: list[QuoteItemOut] | None = None
    customs_status: str | None = Field(default=None, max_length=30)
    customs_decl: str | None = Field(default=None, max_length=60)
    invoice_no: str | None = Field(default=None, max_length=60)
    invoice_amount: float | None = Field(default=None, ge=0)
    pod_exception_reason: str | None = Field(default=None, max_length=500)

    @field_validator("etd", "eta")
    @classmethod
    def _check_date(cls, v: str | None) -> str | None:
        if v is None:
            return v
        return check_real_date(v)

    @field_validator("stage")
    @classmethod
    def _check_stage(cls, v: str | None) -> str | None:
        if v is None or v not in STAGES:
            raise ValueError("Chặng không hợp lệ")
        return v

    @field_validator("service")
    @classmethod
    def _check_service(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = (v or "").strip()
        v = LEGACY_SERVICE_MAP.get(v, v)
        if v and v not in SERVICE_OPTIONS:
            raise ValueError(f"Dịch vụ không hợp lệ (hỗ trợ: {', '.join(SERVICE_OPTIONS)})")
        return v

    @field_validator("incoterm")
    @classmethod
    def _check_incoterm(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = (v or "").strip().upper()
        if v == "N/A":
            return v
        if v and v not in INCOTERM_OPTIONS:
            raise ValueError(f"Incoterm không hợp lệ (hỗ trợ: {', '.join(INCOTERM_OPTIONS)})")
        return v

    @field_validator("booking_no", "carrier", "vessel", "voyage", "quote_status", "customs_status", "customs_decl", "invoice_no")
    @classmethod
    def _trim_optional_text(cls, v: str | None) -> str | None:
        return None if v is None else v.strip()


class ShipmentReopenIn(CamelModel):
    reason: str = Field(min_length=5, max_length=500)
    stage: str = "billed"

    @field_validator("reason", "stage")
    @classmethod
    def _trim(cls, v: str) -> str:
        return (v or "").strip()


# ---------------- Contacts ----------------


class ContactOut(CamelModel):
    id: str
    name: str
    group: str
    contact_name: str
    title: str
    phone: str
    email: str
    zalo: str
    address: str
    tags: list[str]
    notes: str
    related_shipments: list[str]
    updated_at: str
    deleted_at: str | None = None


class TrashOut(CamelModel):
    shipments: list[ShipmentOut] = []
    contacts: list[ContactOut] = []


class ContactBase(CamelModel):
    name: str = Field(min_length=2)
    group: str = "customer"
    contact_name: str = ""
    title: str = ""
    phone: str = ""
    email: str = ""
    zalo: str = ""
    address: str = ""
    tags: list[str] = []
    notes: str = ""
    related_shipments: list[str] = []

    @field_validator("group")
    @classmethod
    def _check_group(cls, v: str) -> str:
        if v not in CONTACT_GROUPS:
            raise ValueError("Nhóm liên hệ không hợp lệ")
        return v

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str) -> str:
        v = v.strip()
        if v and not EMAIL_RE.match(v):
            raise ValueError("Email không hợp lệ")
        return v


class ContactCreate(ContactBase):
    pass


class ContactUpdate(CamelModel):
    name: str | None = Field(default=None, min_length=2)
    group: str | None = None
    contact_name: str | None = None
    title: str | None = None
    phone: str | None = None
    email: str | None = None
    zalo: str | None = None
    address: str | None = None
    tags: list[str] | None = None
    notes: str | None = None
    related_shipments: list[str] | None = None

    @field_validator("group")
    @classmethod
    def _check_group(cls, v: str | None) -> str | None:
        if v is not None and v not in CONTACT_GROUPS:
            raise ValueError("Nhóm liên hệ không hợp lệ")
        return v

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip()
        if v and not EMAIL_RE.match(v):
            raise ValueError("Email không hợp lệ")
        return v


class HsTaxProfileOut(CamelModel):
    code: str
    found: bool = False
    mfn: float = 10
    vat: float = 10
    acfta: float | None = None
    atiga: float | None = None
    rcep: float | None = None
    excise: float = 0
    source: str = ""
    note: str = ""


class LandedTaxIn(CamelModel):
    hs_code: str = Field(min_length=6)
    customs_value_vnd: float = Field(ge=0)
    origin: str = ""
    destination: str = "Việt Nam"
    co_form: str = ""
    other_fees_vnd: float = Field(default=0, ge=0)
    quantity: float = Field(default=1, gt=0)
    origin_criteria: str = ""
    ad_rate: float = Field(default=0, ge=0, le=1000)
    safeguard_rate: float = Field(default=0, ge=0, le=1000)


class CoEligibilityIn(CamelModel):
    origin: str = ""
    destination: str = ""
    co_form: str = ""
    origin_criteria: str = ""


class CoEligibilityOut(CamelModel):
    origin: str = ""
    destination: str = ""
    suggested_forms: list[str] = []
    valid: bool = False
    reason: str = ""
    warnings: list[str] = []
    origin_criteria: str = ""


class LandedTaxOut(CamelModel):
    hs_code: str
    profile_found: bool = False
    origin: str = ""
    destination: str = ""
    co_form: str = ""
    fta_applied: str = "mfn"
    co_valid: bool = False
    co_reason: str = ""
    origin_criteria: str = ""
    duty_rate: float = 0
    ad_rate: float = 0
    safeguard_rate: float = 0
    excise_rate: float = 0
    vat_rate: float = 0
    customs_value_vnd: float = 0
    other_fees_vnd: float = 0
    import_duty_vnd: float = 0
    ad_duty_vnd: float = 0
    safeguard_duty_vnd: float = 0
    excise_tax_vnd: float = 0
    vat_vnd: float = 0
    total_tax_vnd: float = 0
    total_landed_vnd: float = 0
    unit_landed_vnd: float = 0
    quantity: float = 1
    warnings: list[str] = []
    trade_remedy_notes: list[str] = []
    source: str = ""
    disclaimer: str = ""


class ComplianceCheckIn(CamelModel):
    hs_code: str = Field(min_length=6)
    product_name: str = ""
    usage: str = ""
    provided_documents: list[str] = []


class ComplianceCheckOut(CamelModel):
    hs_code: str
    risk_level: str = "low"
    description_vi: str = ""
    description_en: str = ""
    policy_vi: str = ""
    notes_vi: str = ""
    required_documents: list[dict[str, Any]] = []
    optional_documents: list[dict[str, Any]] = []
    missing_documents: list[dict[str, Any]] = []
    warnings: list[str] = []
    product_name: str = ""
    usage: str = ""
    source: str = ""
    source_url: str = ""
    disclaimer: str = ""


class InvoiceExtractIn(CamelModel):
    text: str = Field(default="", max_length=200000)


class InvoiceExtractFieldOut(CamelModel):
    label: str
    value: str
    confidence: float


class InquiryParseOut(CamelModel):
    fields: dict[str, Any] = {}
    warnings: list[str] = []
    raw_length: int = 0


class InvoiceExtractOut(CamelModel):
    fields: list[InvoiceExtractFieldOut] = []
    raw_length: int = 0
    warning: str = ""


class DocumentSuggestionOut(CamelModel):
    code: str
    name: str
    reason: str
    priority: int = 5


class DocumentSuggestionsOut(CamelModel):
    origin_country: str = ""
    destination_country: str = ""
    suggested: list[DocumentSuggestionOut] = []
    warnings: list[str] = []

QUOTE_STATUSES = {"draft", "sent", "accepted", "rejected", "expired"}
QUOTE_CURRENCIES = {"VND", "USD", "CNY", "THB"}


class PublicLinkCreate(CamelModel):
    kind: Literal["shipment", "quote"]
    target_id: str = Field(min_length=1, max_length=80)
    expires_hours: int = Field(default=72, ge=1, le=720)


class PublicLinkOut(CamelModel):
    token: str
    kind: str
    target_id: str
    expires_at: str
    created_at: str = ""
    created_by: str = ""
    url: str = ""


class PublicPortalOut(CamelModel):
    kind: str
    expires_at: str
    shipment: dict[str, Any] | None = None
    quote: dict[str, Any] | None = None


class QuoteRequestCreate(CamelModel):
    company: str = Field(min_length=1, max_length=200)
    contact_name: str = Field(min_length=1, max_length=160)
    email: str = Field(min_length=3, max_length=200)
    phone: str = Field(default="", max_length=60)
    origin: str = Field(default="", max_length=200)
    destination: str = Field(default="", max_length=200)
    mode: str = Field(default="FCL", max_length=40)
    incoterm: str = Field(default="FOB", max_length=10)
    cargo: str = Field(default="", max_length=2000)
    gross_weight: float = Field(default=0, ge=0)
    cbm: float = Field(default=0, ge=0)
    message: str = Field(default="", max_length=4000)
    website: str = Field(default="", max_length=200)  # honeypot

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        if not EMAIL_RE.match((v or "").strip()):
            raise ValueError("Email không hợp lệ")
        return v.strip()


class QuoteRequestUpdate(CamelModel):
    status: Literal["new", "contacted", "quoted", "closed"] | None = None
    assigned_to: str | None = None
    notes: str | None = None


class QuoteRequestOut(CamelModel):
    id: str
    company: str = ""
    contact_name: str = ""
    email: str = ""
    phone: str = ""
    origin: str = ""
    destination: str = ""
    mode: str = "FCL"
    incoterm: str = "FOB"
    cargo: str = ""
    gross_weight: float = 0
    cbm: float = 0
    message: str = ""
    status: str = "new"
    assigned_to: str = ""
    notes: str = ""
    source: str = "website"
    created_at: str = ""
    updated_at: str = ""


class QuoteRequestSubmitOut(CamelModel):
    ok: bool = True
    id: str | None = None
    message: str = ""


class QuoteLineIn(CamelModel):
    segment: Literal["origin", "freight", "destination"] = "freight"
    description: str = Field(default="", max_length=300)
    qty: float = Field(default=1, ge=0)
    unit: str = Field(default="", max_length=40)
    currency: str = Field(default="VND", max_length=10)
    unit_price: float = Field(default=0, ge=0)
    responsibility: Literal["seller", "buyer"] = "seller"
    optional: bool = False
    incoterm: str = Field(default="", max_length=10)
    sort_order: int = 0

    @field_validator("currency")
    @classmethod
    def _currency(cls, v: str) -> str:
        return (v or "VND").strip().upper()


class QuoteLineOut(QuoteLineIn):
    id: str
    amount: float = 0


class QuoteCreate(CamelModel):
    shipment_id: str | None = None
    customer: str = Field(min_length=1, max_length=200)
    contact_id: str = Field(default="", max_length=40)
    sales_name: str = Field(default="", max_length=160)
    sales_initials: str = Field(default="", max_length=12)
    incoterm: str = Field(default="FOB", max_length=10)
    mode: str = Field(default="FCL", max_length=30)
    containers: list[ContainerLine] = []
    truck: str = Field(default="", max_length=80)
    gross_weight: float = Field(default=0, ge=0)
    cbm: float = Field(default=0, ge=0)
    origin: str = Field(default="", max_length=200)
    origin_port_code: str = Field(default="", max_length=12)
    destination: str = Field(default="", max_length=200)
    destination_port_code: str = Field(default="", max_length=12)
    carrier: str = Field(default="", max_length=160)
    etd: str = Field(default="", max_length=20)
    transit_time: str = Field(default="", max_length=80)
    schedule: str = Field(default="", max_length=200)
    free_time: str = Field(default="", max_length=80)
    payment_terms: str = Field(default="", max_length=200)
    valid_until: str = Field(default="", max_length=20)
    currency: str = Field(default="VND", max_length=10)
    fx_rates: dict[str, float] = {}
    discount_type: Literal["percent", "amount"] = "percent"
    discount_value: float = Field(default=0, ge=0)
    vat_rate: float = Field(default=0, ge=0, le=100)
    vat_scope: Literal["all", "vnd"] = "all"
    remarks: str = ""
    remarks_manual: bool = False
    lines: list[QuoteLineIn] = []

    @field_validator("etd", "valid_until")
    @classmethod
    def _quote_date(cls, v: str) -> str:
        if not (v or "").strip():
            return ""
        return check_real_date(v)

    @field_validator("currency")
    @classmethod
    def _quote_currency(cls, v: str) -> str:
        v = (v or "VND").strip().upper()
        if v not in QUOTE_CURRENCIES:
            raise ValueError(f"Tiền tệ hỗ trợ: {', '.join(sorted(QUOTE_CURRENCIES))}")
        return v

    @field_validator("incoterm")
    @classmethod
    def _quote_incoterm(cls, v: str) -> str:
        v = (v or "FOB").strip().upper()
        if v not in INCOTERM_OPTIONS:
            raise ValueError("Incoterm không hợp lệ")
        return v

    @field_validator("fx_rates")
    @classmethod
    def _quote_fx(cls, v: dict[str, float]) -> dict[str, float]:
        out: dict[str, float] = {}
        for key, value in (v or {}).items():
            code = str(key).strip().upper()
            if code and float(value) > 0:
                out[code] = float(value)
        return out


class QuoteUpdate(CamelModel):
    expected_version: int | None = None
    shipment_id: str | None = None
    customer: str | None = Field(default=None, min_length=1, max_length=200)
    contact_id: str | None = Field(default=None, max_length=40)
    sales_name: str | None = Field(default=None, max_length=160)
    sales_initials: str | None = Field(default=None, max_length=12)
    incoterm: str | None = None
    mode: str | None = Field(default=None, max_length=30)
    containers: list[ContainerLine] | None = None
    truck: str | None = Field(default=None, max_length=80)
    gross_weight: float | None = Field(default=None, ge=0)
    cbm: float | None = Field(default=None, ge=0)
    origin: str | None = Field(default=None, max_length=200)
    origin_port_code: str | None = Field(default=None, max_length=12)
    destination: str | None = Field(default=None, max_length=200)
    destination_port_code: str | None = Field(default=None, max_length=12)
    carrier: str | None = Field(default=None, max_length=160)
    etd: str | None = Field(default=None, max_length=20)
    transit_time: str | None = Field(default=None, max_length=80)
    schedule: str | None = Field(default=None, max_length=200)
    free_time: str | None = Field(default=None, max_length=80)
    payment_terms: str | None = Field(default=None, max_length=200)
    valid_until: str | None = Field(default=None, max_length=20)
    currency: str | None = Field(default=None, max_length=10)
    fx_rates: dict[str, float] | None = None
    discount_type: Literal["percent", "amount"] | None = None
    discount_value: float | None = Field(default=None, ge=0)
    vat_rate: float | None = Field(default=None, ge=0, le=100)
    vat_scope: Literal["all", "vnd"] | None = None
    remarks: str | None = None
    remarks_manual: bool | None = None
    status: Literal["draft", "sent", "accepted", "rejected", "expired"] | None = None
    lines: list[QuoteLineIn] | None = None

    @field_validator("etd", "valid_until")
    @classmethod
    def _quote_date(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return v
        return check_real_date(v)

    @field_validator("currency")
    @classmethod
    def _quote_currency(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip().upper()
        if v not in QUOTE_CURRENCIES:
            raise ValueError(f"Tiền tệ hỗ trợ: {', '.join(sorted(QUOTE_CURRENCIES))}")
        return v

    @field_validator("incoterm")
    @classmethod
    def _quote_incoterm(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip().upper()
        if v not in INCOTERM_OPTIONS:
            raise ValueError("Incoterm không hợp lệ")
        return v

    @field_validator("fx_rates")
    @classmethod
    def _quote_fx(cls, v: dict[str, float] | None) -> dict[str, float] | None:
        if v is None:
            return v
        out: dict[str, float] = {}
        for key, value in v.items():
            code = str(key).strip().upper()
            if code and float(value) > 0:
                out[code] = float(value)
        return out


class QuoteOut(CamelModel):
    id: str
    shipment_id: str | None = None
    customer: str
    contact_id: str = ""
    sales_name: str = ""
    sales_initials: str = ""
    incoterm: str = "FOB"
    mode: str = "FCL"
    containers: list[ContainerLine] = []
    truck: str = ""
    gross_weight: float = 0
    cbm: float = 0
    origin: str = ""
    origin_port_code: str = ""
    destination: str = ""
    destination_port_code: str = ""
    carrier: str = ""
    etd: str = ""
    transit_time: str = ""
    schedule: str = ""
    free_time: str = ""
    payment_terms: str = ""
    valid_until: str = ""
    currency: str = "VND"
    fx_rates: dict[str, float] = {}
    discount_type: str = "percent"
    discount_value: float = 0
    vat_rate: float = 0
    vat_scope: str = "all"
    remarks: str = ""
    remarks_manual: bool = False
    status: str = "draft"
    version: int = 1
    created_at: str = ""
    updated_at: str = ""
    created_by: str = ""
    lines: list[QuoteLineOut] = []
    subtotal_by_currency: dict[str, float] = {}
    subtotal_vnd: float = 0
    discount_amount_vnd: float = 0
    vat_base_vnd: float = 0
    vat_amount_vnd: float = 0
    total_vnd: float = 0
    warnings: list[str] = []
    incoterm_matrix: dict[str, Any] = {}


class QuoteVersionOut(CamelModel):
    id: int
    version: int
    snapshot: dict[str, Any] = {}
    note: str = ""
    created_at: str = ""
    created_by: str = ""


class QuoteEmailIn(CamelModel):
    to: str = ""
    subject: str = ""
    message: str = ""


class FxRateOut(CamelModel):
    code: str
    name: str
    rate_to_vnd: float
    updated_at: str = ""


class FxRateUpdate(CamelModel):
    rate_to_vnd: float = Field(gt=0)
    name: str | None = None





# ---------------- Carriers, claims, debit notes, workflows, vision ----------------


class CarrierOut(CamelModel):
    id: str
    name: str
    code: str
    category: str
    routes: str
    monthly_spend_m: float
    shipments_month: int
    ai_score: int
    status: str
    status_text: str
    otif_score: int
    claim_free_score: int
    price_score: int
    docs_score: int
    on_time_trips: int
    total_trips: int
    open_claims: int
    contact_name: str
    phone: str
    email: str
    ai_diagnosis: str


class CarrierCreate(CamelModel):
    code: str = Field(min_length=2, max_length=20)
    name: str = Field(min_length=2, max_length=160)
    category: str = Field(default="", max_length=120)
    routes: str = Field(default="", max_length=240)

    @field_validator("code")
    @classmethod
    def _check_code(cls, v: str) -> str:
        v = (v or "").strip().upper()
        if not re.match(r"^[A-Z0-9._-]{2,20}$", v):
            raise ValueError("Mã hãng tàu chỉ gồm chữ, số, dấu chấm/gạch, 2–20 ký tự")
        return v

    @field_validator("name", "category", "routes")
    @classmethod
    def _trim(cls, v: str) -> str:
        return (v or "").strip()


class ClaimOut(CamelModel):
    id: str
    date: str
    shipment: str
    shipment_id: str | None = None
    vendor: str
    type: str
    severity: str
    desc: str
    value_m: str
    status: str
    version: int = 1
    updated_at: str = ""
    updated_by: str = ""


class ClaimCreate(CamelModel):
    model_config = ConfigDict(extra="forbid")
    shipment_id: str = Field(min_length=1, max_length=40)
    vendor: str = Field(default="", max_length=200)
    type: str = Field(min_length=2, max_length=160)
    severity: Literal["low", "medium", "high"] = "medium"
    desc: str = Field(min_length=5, max_length=2000)
    value_m: str = Field(default="", max_length=40)

    @field_validator("shipment_id", "vendor", "type", "desc", "value_m")
    @classmethod
    def _trim(cls, v: str) -> str:
        return (v or "").strip()


class ClaimUpdate(CamelModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["open", "in_progress", "closed"]
    reason: str = Field(default="", max_length=500)
    expected_version: int | None = Field(default=None, ge=1)

    @field_validator("reason")
    @classmethod
    def _trim_reason(cls, v: str) -> str:
        return (v or "").strip()


class DebitNoteItemOut(CamelModel):
    fee_code: str
    desc: str
    unit: str
    qty: float
    contract_rate_m: float
    billed_rate_m: float
    issue: str
    severity: str
    diff_m: float


class DebitNoteOut(CamelModel):
    id: str
    code: str
    vendor: str
    shipment: str
    submitted_date: str
    billed_amount_m: float
    ai_verified_amount_m: float
    discrepancy_m: float
    status: str
    items: list[DebitNoteItemOut] = []
    audit_history: list[dict[str, Any]] = []


class DebitNoteReconcileOut(CamelModel):
    note: DebitNoteOut
    message: str


class WorkflowNodeOut(CamelModel):
    label: str
    sub: str


class WorkflowOut(CamelModel):
    id: str
    name: str
    category: str
    trigger: str
    active: bool
    runs_today: int
    time_saved: str
    nodes: list[WorkflowNodeOut] = []
    sample_logs: list[str] = []
    event: str = "manual"
    steps: list[dict[str, Any]] = []
    input_schema: dict[str, Any] = {}
    output_schema: dict[str, Any] = {}
    risk_level: str = "medium"
    skill: str = ""
    subagent: str = ""


class WorkflowUpdate(CamelModel):
    active: bool


class WorkflowRunIn(CamelModel):
    shipment_id: str | None = None


class WorkflowRunDetailOut(CamelModel):
    id: str
    workflow_id: str
    workflow_name: str = ""
    trigger_event: str = "manual"
    entity_type: str = ""
    entity_id: str = ""
    status: str = "success"
    triggered_by: str = ""
    started_at: str = ""
    finished_at: str = ""
    duration_ms: float = 0
    steps: list[dict[str, Any]] = []
    logs: list[str] = []
    summary: str = ""


class WorkflowRunOut(CamelModel):
    workflow: WorkflowOut
    message: str
    run: WorkflowRunDetailOut | None = None


class VisionZoneOut(CamelModel):
    x: float
    y: float
    w: float
    h: float
    label: str
    ok: bool


class VisionFeedOut(CamelModel):
    id: str
    shipment_id: str | None = None
    name: str
    status: str
    metric_left: str
    metric_right: str
    last_alert: str
    zones: list[VisionZoneOut] = []


class VisionFeedCreate(CamelModel):
    model_config = ConfigDict(extra="forbid")
    shipment_id: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=2, max_length=260)
    status: Literal["normal", "alert"] = "normal"
    metric_left: str = Field(default="", max_length=200)
    metric_right: str = Field(default="", max_length=200)
    last_alert: str = Field(default="", max_length=1000)

    @field_validator("shipment_id", "name", "metric_left", "metric_right", "last_alert")
    @classmethod
    def _trim(cls, v: str) -> str:
        return (v or "").strip()


class PodVerifyIn(CamelModel):
    model_config = ConfigDict(extra="forbid")
    signer_name: str = Field(min_length=2, max_length=160)
    signed_at: str = ""
    note: str = Field(default="", max_length=500)

    @field_validator("signer_name", "note")
    @classmethod
    def _trim(cls, v: str) -> str:
        return (v or "").strip()

    @field_validator("signed_at")
    @classmethod
    def _check_date(cls, v: str) -> str:
        v = (v or "").strip()
        if v and not DATE_RE.match(v):
            raise ValueError("Ngày ký phải theo định dạng dd/mm/yyyy")
        return v


class MeOut(CamelModel):
    name: str
    email: str
    role: str
    mode: str


class LoginIn(CamelModel):
    username: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=1, max_length=200)


class LoginOut(CamelModel):
    token: str
    user: MeOut


# ---------------- Rate cards, notifications, debit note CRUD, contact import ----------------


class RateCardOut(CamelModel):
    id: str
    mode: str
    kind: str
    unit: str
    containers: int
    ocean_unit_price: float
    thc_unit_price: float
    cfs_unit_price: float
    docs_fee: float
    effective: str
    note: str


class RateCardCreate(CamelModel):
    mode: str = Field(min_length=1)
    kind: str = "fcl"
    unit: str = ""
    containers: int = Field(default=1, ge=1, le=100)
    ocean_unit_price: float = Field(default=0, ge=0)
    thc_unit_price: float = Field(default=0, ge=0)
    cfs_unit_price: float = Field(default=0, ge=0)
    docs_fee: float = Field(default=0, ge=0)
    effective: str = ""
    note: str = ""


class RateCardUpdate(CamelModel):
    mode: str | None = Field(default=None, min_length=1)
    kind: str | None = None
    unit: str | None = None
    containers: int | None = Field(default=None, ge=1, le=100)
    ocean_unit_price: float | None = Field(default=None, ge=0)
    thc_unit_price: float | None = Field(default=None, ge=0)
    cfs_unit_price: float | None = Field(default=None, ge=0)
    docs_fee: float | None = Field(default=None, ge=0)
    effective: str | None = None
    note: str | None = None


class NotificationOut(CamelModel):
    id: str
    time: str
    title: str
    detail: str
    kind: str
    read: bool
    role: str
    shipment_id: str | None = None


class NotificationUpdate(CamelModel):
    read: bool


class DebitNoteItemIn(CamelModel):
    fee_code: str = Field(min_length=1)
    desc: str = ""
    unit: str = "Cont"
    qty: float = Field(default=1, ge=0)
    contract_rate_m: float = Field(default=0, ge=0)
    billed_rate_m: float = Field(default=0, ge=0)
    issue: str = ""
    severity: str | None = None


class DebitNoteCreate(CamelModel):
    code: str = Field(min_length=2)
    vendor: str = Field(min_length=1)
    shipment: str = ""
    submitted_date: str = ""
    items: list[DebitNoteItemIn] = Field(min_length=1)

    @field_validator("submitted_date")
    @classmethod
    def _check_submitted(cls, v: str) -> str:
        if v:
            return check_real_date(v)
        return v


class DebitNoteUpdate(CamelModel):
    code: str | None = Field(default=None, min_length=2)
    vendor: str | None = Field(default=None, min_length=1)
    shipment: str | None = None
    submitted_date: str | None = None
    items: list[DebitNoteItemIn] | None = Field(default=None, min_length=1)

    @field_validator("submitted_date")
    @classmethod
    def _check_submitted(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if v:
            return check_real_date(v)
        return v


class ContactImportError(CamelModel):
    row: int
    message: str


class ContactImportOut(CamelModel):
    created: int
    updated: int
    skipped: int
    errors: list[ContactImportError] = []


# ---------------- Container tracking (Traqo Ocean) ----------------


class TrackingContainerOut(CamelModel):
    container_number: str
    iso_code: str = ""
    size_type: str = ""
    status: str = ""
    description: str = ""


class TrackingLocationOut(CamelModel):
    name: str
    country: str = ""
    locode: str = ""
    lat: float | None = None
    lng: float | None = None


class TrackingVoyageLegOut(CamelModel):
    port: str = ""
    locode: str = ""
    vessel: str = ""
    voyage: str = ""
    atd: str = ""
    leg: str = ""
    date: str = ""


class ContainerTrackingOut(CamelModel):
    container_number: str
    sealine: str = ""
    sealine_name: str = ""
    status: str
    origin: str = ""
    destination: str = ""
    eta: str = ""
    ata: str = ""
    total_days: int | None = None
    remaining_days: int | None = None
    is_active: bool = False
    is_delayed: bool = False
    last_updated_at: str = ""
    mode: str
    source: str = "traqo"
    note: str = ""
    cached: bool = False
    containers: list[TrackingContainerOut] = []
    locations: list[TrackingLocationOut] = []
    voyage_plan: list[TrackingVoyageLegOut] = []


# ---------------- Chat nội bộ ----------------


class ChatUserOut(CamelModel):
    id: str
    username: str
    name: str
    role: str
    employee_code: str = ""
    department: str = ""


class ChatContactOut(ChatUserOut):
    last_message: str = ""
    last_at: str = ""
    last_at_epoch: float = 0.0
    unread_count: int = 0
    last_from_me: bool = False


class ChatContactsOut(CamelModel):
    me: ChatUserOut
    contacts: list[ChatContactOut] = []


class ChatAttachmentOut(CamelModel):
    id: str
    name: str = ""
    content_type: str = "application/octet-stream"
    size: int = 0
    created_at: str = ""


class ChatMessageOut(CamelModel):
    id: str
    sender_id: str
    recipient_id: str
    body: str
    attachment_id: str = ""
    attachment: ChatAttachmentOut | None = None
    created_at: str = ""
    created_epoch: float = 0.0
    read_at: str = ""
    mine: bool = False


class ChatContentIn(CamelModel):
    body: str = Field(default="", max_length=2000)
    attachment_id: str = Field(default="", max_length=50)

    @model_validator(mode="after")
    def _check_content(self):
        self.body = (self.body or "").strip()
        self.attachment_id = (self.attachment_id or "").strip()
        if not self.body and not self.attachment_id:
            raise ValueError("Tin nhắn cần có nội dung hoặc tệp/ảnh đính kèm.")
        return self


class ChatMessageIn(ChatContentIn):
    to_user_id: str


class ChatReadIn(CamelModel):
    user_id: str


class ChatReadOut(CamelModel):
    updated: int


class ChatGroupCreateIn(CamelModel):
    name: str = Field(min_length=1, max_length=120)
    member_ids: list[str] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def _check_group_name(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("Tên nhóm không được để trống.")
        return v


class ChatGroupUpdateIn(CamelModel):
    name: str | None = Field(default=None, max_length=120)
    member_ids: list[str] | None = None

    @field_validator("name")
    @classmethod
    def _check_group_name_optional(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip()
        if not v:
            raise ValueError("Tên nhóm không được để trống.")
        return v


class ChatGroupMemberOut(ChatUserOut):
    joined_at: str = ""


class ChatGroupOut(CamelModel):
    id: str
    name: str
    created_by: str = ""
    created_at: str = ""
    members: list[ChatUserOut] = []
    member_count: int = 0
    last_message: str = ""
    last_sender_name: str = ""
    last_at: str = ""
    last_at_epoch: float = 0.0
    unread_count: int = 0


class ChatGroupMessageIn(ChatContentIn):
    pass


class ChatGroupMessageOut(CamelModel):
    id: str
    group_id: str
    sender_id: str
    sender_name: str = ""
    body: str
    attachment_id: str = ""
    attachment: ChatAttachmentOut | None = None
    created_at: str = ""
    created_epoch: float = 0.0
    mine: bool = False


# ---------------- Shipment deadlines & nhắc việc qua chat ----------------


class ShipmentDeadlineOut(CamelModel):
    key: str
    kind: Literal["task", "cutoff_cfs", "cutoff_si"]
    ref_id: str
    title: str
    due: str = ""
    days_left: int | None = None
    status: Literal["done", "no_due", "overdue", "due_soon", "upcoming"]
    done: bool = False
    remindable: bool = False
    assignee: str = ""
    owner: str = ""
    note: str = ""
    recipient: ChatUserOut | None = None


class ShipmentDeadlinesOut(CamelModel):
    shipment_id: str
    stage: str
    stage_label: str = ""
    items: list[ShipmentDeadlineOut] = []
    due_soon_count: int = 0
    overdue_count: int = 0
    reminder_days: int = 3


class DeadlineRemindIn(CamelModel):
    key: str = Field(min_length=1, max_length=120)
    recipient_id: str = Field(default="", max_length=40)


class DeadlineReminderOut(CamelModel):
    ok: bool = True
    shipment_id: str
    key: str
    title: str
    due: str = ""
    days_left: int | None = None
    recipient: ChatUserOut
    message: str = ""
    chat_message_id: str = ""


# ---------------- Người dùng & phân quyền (admin) ----------------

USERNAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{2,39}$")


class UserOut(CamelModel):
    id: str
    username: str
    name: str
    email: str
    employee_code: str = ""
    department: str = ""
    ops_ids: list[str] = []
    role: Literal["admin", "staff"]
    active: bool
    created_at: str = ""
    updated_at: str = ""
    last_login_at: str = ""


class UserCreate(CamelModel):
    username: str
    name: str = Field(min_length=2, max_length=120)
    email: str
    employee_code: str = Field(default="", max_length=50)
    department: str = Field(default="", max_length=100)
    ops_ids: list[str] = Field(default_factory=list)
    password: str = Field(min_length=6, max_length=128)
    role: Literal["admin", "staff"] = "staff"
    active: bool = True

    @field_validator("employee_code", "department")
    @classmethod
    def _strip_org_fields(cls, v: str) -> str:
        return (v or "").strip()

    @field_validator("ops_ids")
    @classmethod
    def _check_ops_ids(cls, v: list[str]) -> list[str]:
        out: list[str] = []
        for item in v or []:
            value = str(item).strip()
            if value and value not in out:
                out.append(value)
        if len(out) > 10:
            raise ValueError("Tối đa 10 mảng vận hành")
        return out

    @field_validator("username")
    @classmethod
    def _check_username(cls, v: str) -> str:
        v = v.strip().lower()
        if not USERNAME_RE.match(v):
            raise ValueError("Tên đăng nhập 3–40 ký tự, bắt đầu bằng chữ/số; chỉ gồm chữ, số, dấu . _ -")
        return v

    @field_validator("name")
    @classmethod
    def _check_name(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Họ tên phải có ít nhất 2 ký tự")
        return v

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str) -> str:
        v = v.strip().lower()
        if not EMAIL_RE.match(v):
            raise ValueError("Email không hợp lệ")
        return v


class UserUpdate(CamelModel):
    name: str | None = Field(default=None, max_length=120)
    email: str | None = None
    employee_code: str | None = Field(default=None, max_length=50)
    department: str | None = Field(default=None, max_length=100)
    ops_ids: list[str] | None = None
    password: str | None = Field(default=None, max_length=128)
    role: Literal["admin", "staff"] | None = None
    active: bool | None = None

    @field_validator("employee_code", "department")
    @classmethod
    def _strip_org_fields(cls, v: str | None) -> str | None:
        return None if v is None else v.strip()

    @field_validator("ops_ids")
    @classmethod
    def _check_ops_ids(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        out: list[str] = []
        for item in v:
            value = str(item).strip()
            if value and value not in out:
                out.append(value)
        if len(out) > 10:
            raise ValueError("Tối đa 10 mảng vận hành")
        return out

    @field_validator("name")
    @classmethod
    def _check_name(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Họ tên phải có ít nhất 2 ký tự")
        return v

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip().lower()
        if not EMAIL_RE.match(v):
            raise ValueError("Email không hợp lệ")
        return v

    @field_validator("password")
    @classmethod
    def _check_password(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if len(v) < 6:
            raise ValueError("Mật khẩu phải có ít nhất 6 ký tự")
        return v


# ---------------- Tra cứu mã HS (mô tả hàng hoá, chính sách, chứng từ) ----------------


class HsDocumentOut(CamelModel):
    code: str
    name_vi: str
    name_en: str
    required: bool = True
    note_vi: str = ""
    note_en: str = ""


class HsCodeOut(CamelModel):
    code: str
    found: bool = True
    description_vi: str = ""
    description_en: str = ""
    policy_vi: str = ""
    policy_en: str = ""
    notes_vi: str = ""
    notes_en: str = ""
    documents: list[HsDocumentOut] = []
    source: str = ""
    source_url: str = ""


# ---------------- POC RAG: hỏi đáp kho tri thức chứng từ/chính sách ----------------


class RagCitationOut(CamelModel):
    id: str
    kind: str
    title: str
    source: str
    code: str | None = None
    score: float
    snippet: str = ""


class RagAskIn(CamelModel):
    question: str = Field(min_length=2, max_length=500)
    top_k: int = Field(default=4, ge=1, le=8)
    lang: Literal["vi", "en"] = "vi"

    @field_validator("question")
    @classmethod
    def _check_question(cls, v: str) -> str:
        v = (v or "").strip()
        if len(v) < 2:
            raise ValueError("Câu hỏi phải có ít nhất 2 ký tự")
        return v


class RagAnswerOut(CamelModel):
    question: str
    answer: str
    citations: list[RagCitationOut] = []
    mode: str = "extractive"
    model: str = ""
    note: str = ""


class RagHitOut(CamelModel):
    id: str
    kind: str
    title: str
    source: str
    code: str | None = None
    score: float
    snippet: str = ""


class RagStatsOut(CamelModel):
    documents: int
    chunks: int
    hs_codes: int
    policy_docs: int
    retrieval: str = "hybrid-bm25-vector"
    embedding_provider: str = "hash"
    embedding_dim: int = 256
    vector_index: str = "in-memory-cosine"
    llm_configured: bool = False
    llm_model: str = ""


class RagIngestResultOut(CamelModel):
    imported: int
    updated: int
    total: int
    received: int
    invalid: int
    file: str


class RagIngestOut(CamelModel):
    result: RagIngestResultOut
    stats: RagStatsOut


# ---------------- Gmail: IMAP nhận chứng từ + SMTP gửi email ----------------


class GmailStatusOut(CamelModel):
    provider: str = "gmail"
    configured: bool
    address: str = ""
    auth_mode: str = ""
    imap_host: str = ""
    smtp_host: str = ""
    intake_folder: str = "INBOX"
    poll_seconds: int = 0
    intake_enabled: bool = False
    default_shipment: str = ""
    ops_email: str = ""
    max_messages: int = 10
    allow_dev_auth: bool = False
    auth_blocked: bool = False
    sender_policy: str = ""
    allowed_senders: str = ""


class EmailIntakeOut(CamelModel):
    id: str
    provider: str = "gmail"
    message_id: str = ""
    sender: str = ""
    subject: str = ""
    shipment_id: str = ""
    status: str = "imported"
    attachments: list[str] = []
    documents: list[str] = []
    error: str = ""
    received_at: str = ""
    processed_at: str = ""


class GmailSyncOut(CamelModel):
    configured: bool = True
    processed: int = 0
    imported: int = 0
    unmatched: int = 0
    rejected: int = 0
    ignored: int = 0
    duplicates: int = 0
    failed: int = 0
    skipped: int = 0
    messages: list[EmailIntakeOut] = []
    message: str = ""


class GmailSendIn(CamelModel):
    to: str = Field(min_length=3, max_length=500)
    subject: str = Field(min_length=1, max_length=300)
    body: str = Field(min_length=1, max_length=10000)
    cc: str = Field(default="", max_length=500)

    @field_validator("to", "cc")
    @classmethod
    def _check_emails(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            return v
        for part in v.split(","):
            addr = part.strip()
            if addr and not EMAIL_RE.match(addr):
                raise ValueError(f"Địa chỉ email không hợp lệ: {addr}")
        return ", ".join(p.strip() for p in v.split(",") if p.strip())

    @field_validator("subject", "body")
    @classmethod
    def _strip_text(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("Không được để trống")
        return v


class GmailSendOut(CamelModel):
    message_id: str = ""
    to: str = ""
    cc: str = ""
    subject: str = ""
    auth_mode: str = ""
    refused: dict[str, str] = {}
    message: str = ""


class GmailConnectionTestOut(CamelModel):
    provider: str = "gmail"
    imap: str = "ok"
    smtp: str = "ok"
    auth_mode: str = ""
    address: str = ""
    message: str = ""
