import json
from datetime import datetime
from pathlib import Path

from sqlalchemy.orm import Session

from . import models
from .passwords import hash_password
from .workflow_defs import WORKFLOW_DEFS

SEED_FILE = Path(__file__).resolve().parent.parent / "seed_data.json"

STAGE_DEFS: list[dict[str, str]] = [
    {"id": "new", "label": "Mới tạo"},
    {"id": "booking", "label": "Booking"},
    {"id": "docs", "label": "Chuẩn bị chứng từ"},
    {"id": "customs", "label": "Hải quan"},
    {"id": "transit", "label": "Đang vận chuyển"},
    {"id": "delivered", "label": "Đã giao hàng"},
    {"id": "billed", "label": "Đã xuất hoá đơn"},
    {"id": "closed", "label": "Đã đóng lô"},
]


def seed_if_empty(db: Session) -> None:
    """Nạp dữ liệu mẫu từ seed_data.json khi database còn trống."""
    if db.query(models.Operation).first() is not None:
        return
    data = json.loads(SEED_FILE.read_text(encoding="utf-8"))

    for o in data["operations"]:
        db.add(
            models.Operation(
                id=o["id"],
                code=o["code"],
                name=o["name"],
                short_name=o["shortName"],
                hub=o["hub"],
                manager=o["manager"],
                active_shipments=o["activeShipments"],
                planned_shipments=o["plannedShipments"],
                otif_rate=o["otifRate"],
                otif_target=o["otifTarget"],
                freight_cost_m=o["freightCostM"],
                dem_det_risk_m=o["demDetRiskM"],
                status=o["status"],
                status_label=o["statusLabel"],
                ai_saved_hours=o["aiSavedHours"],
                ai_saved_money_m=o["aiSavedMoneyM"],
            )
        )
    db.flush()

    for r in data["risks"]:
        db.add(
            models.Risk(
                id=r["id"],
                ops_id=r["opsId"],
                severity=r["severity"],
                category=r["category"],
                title=r["title"],
                detail=r["detail"],
                impact=r["impact"],
                action_label=r["actionLabel"],
                action_type=r["actionType"],
                timestamp=r["timestamp"],
            )
        )

    for q in data["queue"]:
        db.add(
            models.QueueShipment(
                id=q["id"],
                ops_id=q["opsId"],
                customer=q["customer"],
                route=q["route"],
                mode=q["mode"],
                etd=q["etd"],
                eta=q["eta"],
                status=q["status"],
                status_label=q["statusLabel"],
                next_action=q["nextAction"],
                owner=q["owner"],
            )
        )

    for c in data["cutoffs"]:
        db.add(
            models.CutOffDeadline(
                id=c["id"],
                shipment_id=c["shipmentId"],
                ops_id=c["opsId"],
                customer=c["customer"],
                mode=c["mode"],
                cfs_cutoff=c["cfsCutoff"],
                si_cutoff=c["siCutoff"],
                docs_updated=bool(c["docsUpdated"]),
                cfs_done=bool(c.get("cfsDone", c["docsUpdated"])),
                si_done=bool(c.get("siDone", c["docsUpdated"])),
                docs_note=c.get("docsNote", ""),
            )
        )

    for s in data["shipments"]:
        db.add(
            models.Shipment(
                id=s["id"],
                ops_id=s["opsId"],
                customer=s["customer"],
                route=s["route"],
                mode=s["mode"],
                service=s.get("service", ""),
                incoterm=s.get("incoterm", ""),
                etd=s["etd"],
                eta=s["eta"],
                owner=s["owner"],
                cargo=s.get("cargo", ""),
                hs_code=s.get("hsCode", ""),
                cartons=int(s.get("cartons", 0)),
                gross_kg=float(s.get("grossKg", 0)),
                cbm=float(s.get("cbm", 0)),
                origin=s.get("origin", ""),
                destination=s.get("destination", ""),
                origin_port_code=s.get("originPortCode", ""),
                destination_port_code=s.get("destinationPortCode", ""),
                containers=s.get("containers", []),
                contact_id=s.get("contactId", ""),
                note=s.get("note", ""),
                stage=s.get("stage", "new"),
                created_at=s.get("createdAt", ""),
                updated_at=s.get("updatedAt", ""),
                booking_no=s.get("bookingNo", ""),
                carrier=s.get("carrier", ""),
                vessel=s.get("vessel", ""),
                voyage=s.get("voyage", ""),
                quote_status=s.get("quoteStatus", ""),
                quote_amount=float(s.get("quoteAmount", 0)),
                customs_status=s.get("customsStatus", ""),
                customs_decl=s.get("customsDecl", ""),
                invoice_no=s.get("invoiceNo", ""),
                invoice_amount=float(s.get("invoiceAmount", 0)),
                paid_amount=float(s.get("paidAmount", 0)),
                quote_items=s.get("quoteItems", []),
                payments=s.get("payments", []),
            )
        )

    for c in data["contacts"]:
        db.add(
            models.Contact(
                id=c["id"],
                name=c["name"],
                group=c["group"],
                contact_name=c.get("contactName", ""),
                title=c.get("title", ""),
                phone=c.get("phone", ""),
                email=c.get("email", ""),
                zalo=c.get("zalo", ""),
                address=c.get("address", ""),
                tags=c.get("tags", []),
                notes=c.get("notes", ""),
                related_shipments=c.get("relatedShipments", []),
                updated_at=c.get("updatedAt", ""),
            )
        )

    for c in data["carriers"]:
        db.add(
            models.Carrier(
                id=c["id"],
                name=c["name"],
                code=c.get("code", ""),
                category=c.get("category", ""),
                routes=c.get("routes", ""),
                monthly_spend_m=float(c.get("monthlySpendM", 0)),
                shipments_month=int(c.get("shipmentsMonth", 0)),
                ai_score=int(c.get("aiScore", 0)),
                status=c.get("status", "ok"),
                status_text=c.get("statusText", ""),
                otif_score=int(c.get("otifScore", 0)),
                claim_free_score=int(c.get("claimFreeScore", 0)),
                price_score=int(c.get("priceScore", 0)),
                docs_score=int(c.get("docsScore", 0)),
                on_time_trips=int(c.get("onTimeTrips", 0)),
                total_trips=int(c.get("totalTrips", 0)),
                open_claims=int(c.get("openClaims", 0)),
                contact_name=c.get("contactName", ""),
                phone=c.get("phone", ""),
                email=c.get("email", ""),
                ai_diagnosis=c.get("aiDiagnosis", ""),
            )
        )

    # Flush shipments/contacts/carriers trước để FK claims.shipment_id có bản ghi đích (PostgreSQL)
    db.flush()

    for c in data["claims"]:
        db.add(
            models.Claim(
                id=c["id"],
                date=c.get("date", ""),
                shipment=c.get("shipment", ""),
                shipment_id=c.get("shipmentId") or None,
                vendor=c.get("vendor", ""),
                type=c.get("type", ""),
                severity=c.get("severity", "medium"),
                desc=c.get("desc", ""),
                value_m=c.get("valueM", ""),
                status=c.get("status", "open"),
                version=int(c.get("version", 1)),
                updated_at=c.get("updatedAt", c.get("date", "")),
                updated_by=c.get("updatedBy", ""),
            )
        )

    for n in data["debitNotes"]:
        db.add(
            models.DebitNote(
                id=n["id"],
                code=n["code"],
                vendor=n.get("vendor", ""),
                shipment=n.get("shipment", ""),
                submitted_date=n.get("submittedDate", ""),
                billed_amount_m=float(n.get("billedAmountM", 0)),
                ai_verified_amount_m=float(n.get("aiVerifiedAmountM", 0)),
                discrepancy_m=float(n.get("discrepancyM", 0)),
                status=n.get("status", "pending_audit"),
                items=n.get("items", []),
            )
        )

    for w in data["workflows"]:
        db.add(
            models.Workflow(
                id=w["id"],
                name=w["name"],
                category=w.get("category", ""),
                trigger=w.get("trigger", ""),
                active=bool(w.get("active", True)),
                runs_today=int(w.get("runsToday", 0)),
                time_saved=w.get("timeSaved", ""),
                nodes=w.get("nodes", []),
                sample_logs=w.get("sampleLogs", []),
                event=WORKFLOW_DEFS.get(w["id"], {}).get("event", "manual"),
                steps=WORKFLOW_DEFS.get(w["id"], {}).get("steps", []),
            )
        )

    for f in data["visionFeeds"]:
        db.add(
            models.VisionFeed(
                id=f["id"],
                shipment_id=(f.get("shipmentId") or None),
                name=f["name"],
                status=f.get("status", "ok"),
                metric_left=f.get("metricLeft", ""),
                metric_right=f.get("metricRight", ""),
                last_alert=f.get("lastAlert", ""),
                zones=f.get("zones", []),
            )
        )

    for ship_id, tasks in data.get("tasksByShip", {}).items():
        for t in tasks:
            db.add(
                models.ShipmentTask(
                    id=t["id"],
                    shipment_id=ship_id,
                    title=t.get("title", ""),
                    assignee=t.get("assignee", ""),
                    due=t.get("due", ""),
                    done=bool(t.get("done")),
                    created_at=t.get("createdAt", ""),
                    created_by=t.get("createdBy", ""),
                )
            )

    for ship_id, approvals in data.get("approvalsByShip", {}).items():
        for a in approvals:
            db.add(
                models.ShipmentApproval(
                    id=a["id"],
                    shipment_id=ship_id,
                    title=a.get("title", ""),
                    level=int(a.get("level", 1)),
                    status=a.get("status", "pending"),
                    requested_by=a.get("requestedBy", ""),
                    note=a.get("note", ""),
                    created_at=a.get("createdAt", ""),
                    decided_by=a.get("decidedBy", ""),
                    decided_at=a.get("decidedAt", ""),
                    decision_note=a.get("decisionNote", ""),
                    approved_level=int(a.get("approvedLevel", 0)),
                    decisions=a.get("decisions", []),
                )
            )

    for _ship_id, logs in data.get("historyByShip", {}).items():
        for entry in logs:
            db.add(
                models.AuditLog(
                    time=entry.get("time", ""),
                    user_name=entry.get("userName", ""),
                    user_role=entry.get("userRole", ""),
                    action=entry.get("action", ""),
                    entity_type=entry.get("entityType", "shipment"),
                    entity_id=entry.get("entityId", ""),
                    detail=entry.get("detail") or {},
                )
            )

    for rc in data.get("rateCards", []):
        db.add(
            models.RateCard(
                id=rc["id"],
                mode=rc.get("mode", ""),
                kind=rc.get("kind", "fcl"),
                unit=rc.get("unit", ""),
                containers=int(rc.get("containers", 1)),
                ocean_unit_price=float(rc.get("oceanUnitPrice", 0)),
                thc_unit_price=float(rc.get("thcUnitPrice", 0)),
                cfs_unit_price=float(rc.get("cfsUnitPrice", 0)),
                docs_fee=float(rc.get("docsFee", 0)),
                effective=(
                    f"Q{(datetime.now().month - 1) // 3 + 1}/{datetime.now().year}"
                    if str(rc.get("effective", "")).upper().startswith("Q")
                    else rc.get("effective", "")
                ),
                note=rc.get("note", ""),
            )
        )

    for n in data.get("notifications", []):
        db.add(
            models.Notification(
                id=n["id"],
                time=n.get("time", ""),
                title=n.get("title", ""),
                detail=n.get("detail", ""),
                kind=n.get("kind", "info"),
                read=bool(n.get("read", False)),
                role=n.get("role", "all"),
            )
        )

    db.commit()


DEFAULT_USERS = [
    {
        "id": "usr-001",
        "username": "admin",
        "name": "Trần Minh Quân",
        "email": "quan.tran@tunforwarder.dev",
        "employee_code": "NV001",
        "department": "Ban Điều hành",
        "ops_ids": "",
        "role": "admin",
    },
    {
        "id": "usr-002",
        "username": "user",
        "name": "Nguyễn Thu Hà",
        "email": "ha.nguyen@tunforwarder.dev",
        "employee_code": "NV002",
        "department": "Phòng Vận hành",
        "ops_ids": "ops-export,ops-import",
        "role": "staff",
    },
    {
        "id": "usr-003",
        "username": "manager",
        "name": "Hoàng Quản Lý",
        "email": "manager@tunforwarder.dev",
        "employee_code": "NV003",
        "department": "Ban Giám đốc",
        "ops_ids": "",
        "role": "admin",
    },
]


DEFAULT_PORTS = [
    {"code": "VNSGN", "name": "Cảng Sài Gòn / Cát Lái", "country": "Việt Nam", "type": "sea", "aliases": ["SGN", "Hồ Chí Minh", "Cát Lái"]},
    {"code": "VNHPH", "name": "Cảng Hải Phòng", "country": "Việt Nam", "type": "sea", "aliases": ["HPH", "Đình Vũ", "Hải Phòng"]},
    {"code": "VNDAD", "name": "Cảng Đà Nẵng", "country": "Việt Nam", "type": "sea", "aliases": ["DAD", "Đà Nẵng"]},
    {"code": "VNUIH", "name": "Cảng Quy Nhơn", "country": "Việt Nam", "type": "sea", "aliases": ["UIH", "Quy Nhơn"]},
    {"code": "VNCLI", "name": "Cảng Cái Lân", "country": "Việt Nam", "type": "sea", "aliases": ["CLI", "Cái Lân", "Quảng Ninh"]},
    {"code": "VNCMT", "name": "Cảng Cái Mép - Thị Vải", "country": "Việt Nam", "type": "sea", "aliases": ["CMT", "Cái Mép", "Thị Vải"]},
    {"code": "VNNHA", "name": "Cảng Nha Trang", "country": "Việt Nam", "type": "sea", "aliases": ["NHA", "Nha Trang"]},
    {"code": "SGN", "name": "Sân bay Tân Sơn Nhất", "country": "Việt Nam", "type": "air", "aliases": ["Tân Sơn Nhất", "Hồ Chí Minh"]},
    {"code": "HAN", "name": "Sân bay Nội Bài", "country": "Việt Nam", "type": "air", "aliases": ["Nội Bài", "Hà Nội"]},
    {"code": "DAD", "name": "Sân bay Đà Nẵng", "country": "Việt Nam", "type": "air", "aliases": ["Đà Nẵng"]},
    {"code": "SGSIN", "name": "Cảng Singapore", "country": "Singapore", "type": "sea", "aliases": ["SIN", "Singapore"]},
    {"code": "USLAX", "name": "Cảng Los Angeles", "country": "Hoa Kỳ", "type": "sea", "aliases": ["LAX", "Los Angeles"]},
    {"code": "USLGB", "name": "Cảng Long Beach", "country": "Hoa Kỳ", "type": "sea", "aliases": ["LGB", "Long Beach"]},
    {"code": "USNYC", "name": "Cảng New York / New Jersey", "country": "Hoa Kỳ", "type": "sea", "aliases": ["NYC", "New York"]},
    {"code": "CNSHA", "name": "Cảng Thượng Hải", "country": "Trung Quốc", "type": "sea", "aliases": ["SHA", "Shanghai", "Thượng Hải"]},
    {"code": "CNNGB", "name": "Cảng Ningbo", "country": "Trung Quốc", "type": "sea", "aliases": ["NGB", "Ningbo", "Ninh Ba"]},
    {"code": "HKHKG", "name": "Cảng Hồng Kông", "country": "Hồng Kông", "type": "sea", "aliases": ["HKG", "Hong Kong"]},
    {"code": "JPTYO", "name": "Cảng Tokyo", "country": "Nhật Bản", "type": "sea", "aliases": ["TYO", "Tokyo"]},
    {"code": "NLRTM", "name": "Cảng Rotterdam", "country": "Hà Lan", "type": "sea", "aliases": ["RTM", "Rotterdam"]},
    {"code": "DEHAM", "name": "Cảng Hamburg", "country": "Đức", "type": "sea", "aliases": ["HAM", "Hamburg"]},
    {"code": "GBFXT", "name": "Cảng Felixstowe", "country": "Anh", "type": "sea", "aliases": ["FXT", "Felixstowe"]},
    {"code": "AEJEA", "name": "Cảng Jebel Ali", "country": "UAE", "type": "sea", "aliases": ["JEA", "Jebel Ali", "Dubai"]},
    {"code": "KRPUS", "name": "Cảng Busan", "country": "Hàn Quốc", "type": "sea", "aliases": ["PUS", "Busan"]},
]


def ensure_default_ports(db: Session) -> None:
    """Bổ sung danh mục cảng/địa điểm chuẩn nếu còn thiếu (chỉ thêm theo mã, không ghi đè chỉnh sửa)."""
    changed = False
    for p in DEFAULT_PORTS:
        if db.get(models.Port, p["code"]) is None:
            db.add(
                models.Port(
                    code=p["code"],
                    name=p["name"],
                    country=p["country"],
                    type=p["type"],
                    aliases=p.get("aliases", []),
                    active=True,
                )
            )
            changed = True
    if changed:
        db.commit()


def ensure_default_users(db: Session) -> None:
    """Đảm bảo các tài khoản demo (DEFAULT_USERS) tồn tại; chỉ thêm user còn thiếu, không ghi đè user đã có."""
    today = datetime.now().strftime("%d/%m/%Y")
    changed = False
    for u in DEFAULT_USERS:
        exists = db.get(models.User, u["id"])
        if exists is None:
            exists = db.query(models.User).filter(
                (models.User.username == u["username"]) | (models.User.email == u["email"])
            ).first()
        if exists is not None:
            continue
        db.add(
            models.User(
                id=u["id"],
                username=u["username"],
                name=u["name"],
                email=u["email"],
                employee_code=u.get("employee_code", ""),
                department=u.get("department", ""),
                ops_ids=u.get("ops_ids", ""),
                role=u["role"],
                active=True,
                password_hash=hash_password("123456"),
                created_at=today,
                updated_at=today,
                last_login_at="",
            )
        )
        changed = True
    if changed:
        db.commit()


def ensure_workflow_defs(db: Session) -> None:
    """Bổ sung workflow mới và đồng bộ event/steps thật cho các workflow đã seed trước đây."""
    changed = False
    existing = db.query(models.Workflow).all()
    for wf in existing:
        definition = WORKFLOW_DEFS.get(wf.id)
        if not definition:
            continue
        # POC: chưa có editor steps — đồng bộ steps/event theo định nghĩa mới mỗi lần khởi động
        if wf.steps != definition.get("steps", []):
            wf.steps = definition.get("steps", [])
            changed = True
        desired_event = definition.get("event", "manual")
        if wf.event != desired_event:
            wf.event = desired_event
            changed = True
    # Bổ sung workflow mới vào seed_data.json cho DB đã tồn tại (giữ active/metadata đã có; POC vẫn đồng bộ event/steps theo code).
    known_ids = {wf.id for wf in existing}
    data = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    for w in data.get("workflows", []):
        if w["id"] in known_ids:
            continue
        db.add(
            models.Workflow(
                id=w["id"],
                name=w["name"],
                category=w.get("category", ""),
                trigger=w.get("trigger", ""),
                active=bool(w.get("active", True)),
                runs_today=int(w.get("runsToday", 0)),
                time_saved=w.get("timeSaved", ""),
                nodes=w.get("nodes", []),
                sample_logs=w.get("sampleLogs", []),
                event=WORKFLOW_DEFS.get(w["id"], {}).get("event", "manual"),
                steps=WORKFLOW_DEFS.get(w["id"], {}).get("steps", []),
            )
        )
        changed = True
    if changed:
        db.commit()
