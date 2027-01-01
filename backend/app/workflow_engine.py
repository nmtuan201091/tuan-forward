"""Workflow engine thật (POC, in-process): thực thi các bước khai báo → task/notification/audit/rate card.

- Sự kiện thật từ API: `document.uploaded`, `shipment.eta_changed`, `debit_note.reconciled`,
  `approval.decided`, `payment.recorded`, `shipment.stage_changed`.
- Chạy tay: `POST /workflows/{id}/run` (chạy thật các bước, ghi `workflow_runs`).
- Chạy định kỳ: `run_scheduled_workflows(...)` (scheduler trong `main.py`, mặc định quét `lwf-demdet`).
- Mỗi bước chạy trong savepoint; lỗi bước nào ghi failed & dừng (bước sau skipped) nhưng run vẫn được lưu.
- Thông báo tạo qua `realtime.queue_notification` → commit xong tự publish SSE.
"""
import logging
import re
import time
import uuid
from datetime import datetime, timedelta
from types import SimpleNamespace

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from . import models, realtime
from .audit import log_audit
from .config import settings
from .workflow_defs import DEFAULT_STEPS, WORKFLOW_DEFS

logger = logging.getLogger("logiai.workflow")

_PLACEHOLDER_RE = re.compile(r"\{(\w+)\}")
_OUTBOX_TIMESTAMP_FORMAT = "%d/%m/%Y %H:%M:%S"
OUTBOX_LEASE_SECONDS = 300


def _render(template: str, ctx: dict, state: dict) -> str:
    def repl(m: re.Match) -> str:
        key = m.group(1)
        value = state.get(key, ctx.get(key, ""))
        return str(value if value is not None else "")

    return _PLACEHOLDER_RE.sub(repl, template or "")


def _pct(conf) -> str:
    try:
        return f"{round(float(conf) * 100)}%"
    except (TypeError, ValueError):
        return "—"


def _money(value) -> str:
    try:
        return f"{float(value):,.0f}".replace(",", ".") + " ₫"
    except (TypeError, ValueError):
        return "0 ₫"


def approval_result_label(status: str | None) -> str:
    """Nhãn tiếng Việt cho kết quả quyết định duyệt (dùng trong workflow/notification)."""
    return {
        "approved": "Đã duyệt đủ cấp",
        "rejected": "Bị từ chối",
        "withdrawn": "Đã thu hồi",
    }.get(status or "", "Đã duyệt một cấp")


def _ship_can_write(db: Session, ship_id: str | None) -> bool:
    if not ship_id:
        return False
    ship = db.get(models.Shipment, ship_id)
    return ship is not None and ship.deleted_at is None and ship.stage != "closed"


def _create_task(db: Session, ship_id: str, title: str, assignee: str, due_days: int, actor, dedupe: bool = True):
    if not _ship_can_write(db, ship_id):
        raise ValueError("Lô đã đóng hoặc đã xoá — không thể tạo task.")
    title = (title or "").strip()[:300]
    if dedupe:
        existing = db.scalars(
            select(models.ShipmentTask).where(
                models.ShipmentTask.shipment_id == ship_id,
                models.ShipmentTask.title == title,
                models.ShipmentTask.done.is_(False),
            )
        ).first()
        if existing is not None:
            return existing, False
    due = (datetime.now() + timedelta(days=max(0, int(due_days)))).strftime("%d/%m/%Y")
    task = models.ShipmentTask(
        id=f"task-wf-{uuid.uuid4().hex[:8]}",
        shipment_id=ship_id,
        title=title,
        assignee=assignee or "",
        due=due,
        done=False,
        created_at=datetime.now().strftime("%d/%m/%Y %H:%M"),
        created_by=actor.name if actor else "Hệ thống",
    )
    db.add(task)
    db.flush()
    return task, True


def _task_assignee(db: Session, ctx: dict, state: dict, params: dict, actor, *, ship=None, key: str = "assignee") -> str:
    """Tính assignee động: ưu tiên param tường minh, nếu là placeholder/{owner} thì lấy owner lô, fallback actor."""
    raw = params.get(key)
    if raw is None:
        raw = params.get("owner", "{owner}")
    rendered = _render(str(raw or ""), ctx, state).strip()
    if rendered and not (rendered.startswith("{") and rendered.endswith("}")):
        return rendered
    if ship is None:
        ship_id = ctx.get("shipmentId")
        if isinstance(ship_id, str) and ship_id:
            ship = db.get(models.Shipment, ship_id)
    owner = ""
    if ship is not None and ship.deleted_at is None:
        owner = (ship.owner or "").strip()
    if not owner:
        owner = str(ctx.get("owner") or "").strip()
    if owner and not (owner.startswith("{") and owner.endswith("}")):
        return owner
    if actor is not None:
        name = str(getattr(actor, "name", "") or "").strip()
        if name and name != "Hệ thống":
            return name
    return ""


def review_workflow_task_assignees(db: Session, apply: bool = False) -> dict:
    """Rà task do workflow tạo (id task-wf-*) có assignee lệch owner lô; apply=True thì gán lại owner + audit."""
    tasks = db.scalars(
        select(models.ShipmentTask).where(models.ShipmentTask.id.like("task-wf-%")).order_by(models.ShipmentTask.id)
    ).all()
    changes: list[dict] = []
    for task in tasks:
        ship = db.get(models.Shipment, task.shipment_id)
        if ship is None or ship.deleted_at is not None:
            continue
        owner = (ship.owner or "").strip()
        if not owner or (task.assignee or "").strip() == owner:
            continue
        changes.append(
            {
                "taskId": task.id,
                "shipmentId": ship.id,
                "title": task.title,
                "oldAssignee": task.assignee or "",
                "newAssignee": owner,
            }
        )
        if apply:
            task.assignee = owner
            log_audit(
                db,
                SimpleNamespace(name="Rà soát workflow", role="admin"),
                "Rà soát assignee workflow",
                "shipment",
                ship.id,
                {"taskId": task.id, "oldAssignee": changes[-1]["oldAssignee"], "newAssignee": owner},
            )
    if apply and changes:
        db.commit()
    return {"checked": len(tasks), "changed": len(changes), "applied": bool(apply), "changes": changes}


# ---------------- Actions ----------------


def act_log_history(db, ctx, state, params, actor):
    entity_type = ctx.get("entityType") or ("shipment" if ctx.get("shipmentId") else "workflow")
    entity_id = ctx.get("entityId") or ctx.get("shipmentId") or ctx.get("workflowId") or ""
    action = _render(params.get("action", "Quy trình tự động hoá"), ctx, state)
    detail = {
        "workflowId": ctx.get("workflowId"),
        "workflowName": ctx.get("workflowName"),
        "trigger": ctx.get("triggerEvent"),
    }
    extra = params.get("detail") or {}
    if isinstance(extra, dict):
        detail.update({k: (_render(str(v), ctx, state) if isinstance(v, str) else v) for k, v in extra.items()})
    log_audit(db, actor, action, entity_type, entity_id, detail)
    return "success", f"Đã ghi lịch sử: {action}", {"action": action, "entityType": entity_type, "entityId": entity_id}


def act_check_ocr_quality(db, ctx, state, params, actor):
    doc_id = ctx.get("documentId")
    doc = db.get(models.ShipmentDocument, doc_id) if doc_id else None
    if doc is None:
        return "skipped", "Không có tài liệu trong ngữ cảnh để kiểm tra OCR", {}
    from . import ocr as ocr_mod

    conf = doc.ocr_confidence
    fields = doc.ocr_fields or []
    # Chỉ đếm các trường nghiệp vụ thật; bỏ preview "Văn bản OCR (trích)"/"Loại tài liệu"/placeholder
    ignored_labels = {"Văn bản OCR (trích)", "Loại tài liệu", "Kết quả OCR"}
    meaningful = [
        f for f in fields
        if str(f.get("label", "")) not in ignored_labels
        and "cần người" not in str(f.get("value", "")).lower()
        and "không nhận dạng" not in str(f.get("value", "")).lower()
    ]
    min_conf = float(params.get("minConfidence", 0.8))
    pct = _pct(conf)
    provider = (doc.ocr_provider or "mock").lower()
    state.update({"documentName": doc.name, "ocrProvider": doc.ocr_provider or "mock", "ocrConfidence": pct})
    missing_fields: list[str] = []
    category = (doc.category or "other").lower()
    if category == "pod":
        pod_ok, missing_fields = ocr_mod.pod_fields_valid(fields)
    elif category == "invoice":
        pod_ok = any(str(f.get("label")) == "Số hoá đơn" for f in meaningful)
        if not pod_ok:
            missing_fields = ["Số hoá đơn"]
    elif category == "packing_list":
        pod_ok = any(str(f.get("label")) == "Số kiện" for f in meaningful)
        if not pod_ok:
            missing_fields = ["Số kiện"]
    else:
        pod_ok = True
    low = conf is None or float(conf) < min_conf or len(meaningful) == 0 or provider in ("mock", "simulated") or not pod_ok
    detail = {"documentId": doc.id, "ocrProvider": doc.ocr_provider, "ocrConfidence": conf, "fieldCount": len(meaningful), "category": category, "missingFields": missing_fields, "lowQuality": low}
    if not low:
        return "success", f"OCR đạt ngưỡng ({pct} · {doc.ocr_provider or 'mock'})", detail
    if params.get("createTaskOnLow", True) and ctx.get("shipmentId") and _ship_can_write(db, ctx["shipmentId"]):
        title = _render(params.get("taskTitle", "Kiểm tra OCR tài liệu {documentName}"), ctx, state)
        assignee = _task_assignee(db, ctx, state, params, actor)
        task, created = _create_task(db, ctx["shipmentId"], title, assignee, int(params.get("dueDays", 1)), actor, dedupe=True)
        detail.update({"taskId": task.id, "taskCreated": created})
    return "success", f"OCR thấp/thiếu trường ({pct} · {doc.ocr_provider or 'mock'}) → tạo task kiểm tra", detail


def act_create_task(db, ctx, state, params, actor):
    ship_id = ctx.get("shipmentId")
    if not ship_id:
        return "skipped", "Không có lô hàng trong ngữ cảnh", {}
    if not _ship_can_write(db, ship_id):
        return "skipped", "Lô đã đóng hoặc đã xoá — bỏ qua tạo task", {}
    title = _render(params.get("title", ""), ctx, state).strip()
    if not title:
        return "skipped", "Thiếu tiêu đề task", {}
    assignee = _task_assignee(db, ctx, state, params, actor)
    task, created = _create_task(db, ship_id, title, assignee, int(params.get("dueDays", 2)), actor, dedupe=bool(params.get("dedupe", True)))
    if not created:
        return "skipped", f"Task đã tồn tại (chưa hoàn thành): {title}", {"taskId": task.id, "existing": True}
    state.update({"taskId": task.id, "taskTitle": task.title})
    return "success", f"Đã tạo task: {title} (phụ trách {task.assignee}, hạn {task.due})", {"taskId": task.id, "title": task.title, "assignee": task.assignee, "due": task.due}


def act_check_shipment_docs(db, ctx, state, params, actor):
    ship_id = ctx.get("shipmentId")
    if not ship_id:
        return "skipped", "Không có lô hàng trong ngữ cảnh", {}
    docs = db.scalars(
        select(models.ShipmentDocument).where(models.ShipmentDocument.shipment_id == ship_id)
    ).all()
    category = str(params.get("category") or "").strip().lower()
    if category:
        docs = [d for d in docs if (d.category or "other").strip().lower() == category]
    if category == "pod":
        # POD phải được OCR thật + có đủ trường tối thiểu (container/người nhận/ngày giao)
        from . import ocr as ocr_mod
        docs = [
            d for d in docs
            if (d.ocr_provider or "mock") not in ("mock", "simulated")
            and d.ocr_status not in ("", "none", "failed")
            and bool(d.pod_verified)
            and ocr_mod.pod_fields_valid(d.ocr_fields)[0]
        ]
    count = len(docs)
    min_docs = int(params.get("minDocs", 1))
    state["docCount"] = count
    detail = {"shipmentId": ship_id, "docCount": count, "minDocs": min_docs, "category": category or "all"}
    if count >= min_docs:
        label = "POD hợp lệ" if category == "pod" else "tài liệu"
        return "success", f"Hồ sơ có {count} {label} (đủ tối thiểu {min_docs})", detail
    if params.get("createTaskOnMissing", True) and _ship_can_write(db, ship_id):
        title = _render(params.get("taskTitle", "Bổ sung ảnh POD / chứng từ cho lô {shipmentId}"), ctx, state)
        assignee = _task_assignee(db, ctx, state, params, actor)
        task, created = _create_task(db, ship_id, title, assignee, int(params.get("dueDays", 2)), actor, dedupe=True)
        detail.update({"taskId": task.id, "taskCreated": created})
        return "success", f"Thiếu {'POD hợp lệ' if category == 'pod' else 'tài liệu'} ({count}/{min_docs}) → tạo task bổ sung", detail
    detail["taskSkipped"] = "shipment_locked_or_deleted"
    return "success" if count >= min_docs else "skipped", f"Thiếu {'POD hợp lệ' if category == 'pod' else 'tài liệu'} ({count}/{min_docs}) — không tạo task vì lô đã đóng/xoá", detail


def act_scan_cutoffs(db, ctx, state, params, actor):
    now = datetime.now()
    within_days = max(0, int(params.get("withinDays", 3)))
    limit = max(1, int(params.get("limit", 3)))
    rows_all = db.scalars(select(models.CutOffDeadline).order_by(models.CutOffDeadline.id)).all()

    def due_time(c) -> datetime | None:
        best = None
        for value, done in ((c.cfs_cutoff, bool(c.cfs_done)), (c.si_cutoff, bool(c.si_done))):
            if done or not value:
                continue
            for fmt in ("%d/%m/%Y %H:%M", "%d/%m/%Y"):
                try:
                    dt = datetime.strptime(value.strip(), fmt)
                    if best is None or dt < best:
                        best = dt
                    break
                except ValueError:
                    continue
        return best

    pending = []
    for c in rows_all:
        if bool(c.cfs_done) and bool(c.si_done):
            continue
        dt = due_time(c)
        if dt is None or dt <= now + timedelta(days=within_days):
            pending.append((c, dt))
    total = len(pending)
    rows = pending[:limit]
    samples = ", ".join(f"{r.shipment_id} ({r.customer})" for r, _dt in rows) or "—"
    state.update({"cutoffCount": total, "cutoffSamples": samples})
    return "success", f"{total} lô có cut-off CFS/SI chưa xong trong {within_days} ngày tới", {"count": total, "samples": [r.shipment_id for r, _dt in rows], "withinDays": within_days}


def act_scan_quote_expiring(db, ctx, state, params, actor):
    within_days = max(0, int(params.get("withinDays", 3)))
    today = datetime.now().date()
    rows = db.scalars(select(models.Quote).where(models.Quote.status.in_(("draft", "sent")))).all()
    expiring = []
    for q in rows:
        value = (q.valid_until or "").strip()
        if not value:
            continue
        try:
            due = datetime.strptime(value, "%d/%m/%Y").date()
        except ValueError:
            continue
        delta = (due - today).days
        if delta < 0:
            if q.status == "sent":
                q.status = "expired"
                q.updated_at = datetime.now().strftime("%d/%m/%Y %H:%M")
            continue
        if delta <= within_days:
            expiring.append((q, delta))
    samples = ", ".join(f"{q.id} ({q.customer}, còn {d} ngày)" for q, d in expiring[:max(1, int(params.get("limit", 5)))])
    state.update({"quoteExpiringCount": len(expiring), "quoteExpiringSamples": samples or "—"})
    return "success", f"{len(expiring)} báo giá sắp hết hạn trong {within_days} ngày", {"count": len(expiring), "samples": [q.id for q, _ in expiring], "withinDays": within_days}


def act_audit_debit_note(db, ctx, state, params, actor):
    note_id = ctx.get("noteId")
    note = db.get(models.DebitNote, note_id) if note_id else None
    if note is None:
        return "skipped", "Không có Debit Note trong ngữ cảnh", {}
    threshold = float(params.get("thresholdM", 10))
    disc = float(note.discrepancy_m or 0)
    state.update({"noteCode": note.code, "discrepancyM": f"{disc:g}"})
    detail = {"noteId": note.id, "code": note.code, "discrepancyM": disc, "thresholdM": threshold}
    if disc < threshold:
        summary = f"Debit Note {note.code} lệch {disc:g} Tr — dưới ngưỡng {threshold:g} Tr, chưa cần tạo task."
        state["noteSummary"] = summary
        return "success", summary, detail
    match = re.search(r"[A-Z]{3}-\d{6}", note.shipment or "")
    ship = db.get(models.Shipment, match.group(0)) if match else None
    if ship is not None and ship.deleted_at is not None:
        ship = None
    if params.get("createTask", True) and ship is not None and _ship_can_write(db, ship.id):
        title = _render(params.get("taskTitle", "Xử lý chênh lệch Debit Note {noteCode} ({discrepancyM} Tr)"), ctx, state)
        assignee = _task_assignee(db, ctx, state, params, actor, ship=ship)
        task, created = _create_task(db, ship.id, title, assignee, int(params.get("dueDays", 2)), actor, dedupe=True)
        detail.update({"shipmentId": ship.id, "taskId": task.id, "taskCreated": created})
        summary = f"Debit Note {note.code} lệch {disc:g} Tr (ngưỡng {threshold:g} Tr) — đã tạo task xử lý cho lô {ship.id}."
    else:
        summary = f"Debit Note {note.code} lệch {disc:g} Tr nhưng không tìm thấy lô liên kết trong hệ thống — cần kiểm tra thủ công."
    state["noteSummary"] = summary
    return "success", summary, detail


def act_notify(db, ctx, state, params, actor):
    title = _render(params.get("title", "Quy trình tự động hoá"), ctx, state)
    detail_text = _render(params.get("detail", ""), ctx, state)
    if params.get("dedupe"):
        existing = db.scalars(
            select(models.Notification)
            .where(models.Notification.title == title, models.Notification.read.is_(False))
            .order_by(models.Notification.id.desc())
        ).first()
        if existing is not None:
            return "skipped", f"Thông báo trùng chưa đọc — bỏ qua: {title}", {"existingNotificationId": existing.id, "role": existing.role}
    notif = realtime.queue_notification(db, title, detail_text, params.get("kind", "workflow"), params.get("role", "all"), ctx.get("shipmentId"))
    return "success", f"Đã gửi thông báo: {title}", {"notificationId": notif.id, "role": notif.role}


def _rate_effective_valid(effective: str) -> bool:
    """Hiệu lực dạng Q1/2027 hoặc dd/mm/yyyy; rỗng coi như không giới hạn."""
    value = (effective or "").strip()
    if not value:
        return True
    now = datetime.now()
    match = re.match(r"^Q([1-4])/(\d{4})$", value, re.I)
    if match:
        quarter = int(match.group(1))
        year = int(match.group(2))
        return year == now.year and quarter == (now.month - 1) // 3 + 1
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%m/%Y"):
        try:
            dt = datetime.strptime(value, fmt)
            return (dt.year, dt.month) == (now.year, now.month)
        except ValueError:
            continue
    return True


def act_quote_from_rate_card(db, ctx, state, params, actor):
    ship_id = ctx.get("shipmentId")
    ship = db.get(models.Shipment, ship_id) if ship_id else None
    if ship is None or ship.deleted_at is not None:
        return "skipped", "Không có lô hàng trong ngữ cảnh", {}
    cards = db.scalars(select(models.RateCard).order_by(models.RateCard.id)).all()
    if not cards:
        return "skipped", "Chưa có rate card trong hệ thống", {}
    cards = [c for c in cards if _rate_effective_valid(c.effective)]
    if not cards:
        return "skipped", "Không có rate card còn hiệu lực", {}

    def norm(v: str) -> str:
        return re.sub(r"[^a-z0-9]", "", (v or "").lower())

    mode = (ship.mode or "").upper()
    items: list[dict] = []
    if mode == "FCL":
        lines = ship.containers or []
        if not lines:
            return "skipped", "Lô FCL chưa có dòng container — không thể chọn rate card", {"shipmentMode": ship.mode}
        card_ids: list[str] = []
        for line in lines:
            ctype = str(line.get("type", "")).upper()
            qty = max(1, int(line.get("quantity", 1)))
            card = next((c for c in cards if (c.kind or "").lower() == "fcl" and norm(c.unit) == norm(ctype)), None)
            if card is None:
                return "skipped", f"Không có rate card FCL còn hiệu lực cho container {ctype}", {"shipmentMode": ship.mode, "containerType": ctype}
            unit_total = float(card.ocean_unit_price) + float(card.thc_unit_price) + float(card.cfs_unit_price)
            items.append({"desc": f"Cước biển + THC + CFS {ctype}", "qty": qty, "unit": ctype, "unitPrice": round(unit_total, 2)})
            card_ids.append(card.id)
        docs_card = next((c for c in cards if (c.kind or "").lower() == "fcl"), None)
        if docs_card is not None and float(docs_card.docs_fee) > 0:
            items.append({"desc": "Phí chứng từ (B/L, manifest)", "qty": 1, "unit": "lô", "unitPrice": round(float(docs_card.docs_fee), 2)})
        card = docs_card or next((c for c in cards if norm(c.unit) == norm(str(lines[0].get("type", "")))), cards[0])
        card_label = card.mode
    elif mode == "LCL":
        card = next((c for c in cards if (c.kind or "").lower() == "lcl"), None)
        if card is None:
            return "skipped", "Không có rate card LCL còn hiệu lực", {"shipmentMode": ship.mode}
        cbm = float(ship.cbm or 0) or 1.0
        items.append({"desc": "Cước biển LCL", "qty": cbm, "unit": "CBM", "unitPrice": round(float(card.ocean_unit_price), 2)})
        if float(card.cfs_unit_price) > 0:
            items.append({"desc": "CFS / đóng ghép", "qty": cbm, "unit": "CBM", "unitPrice": round(float(card.cfs_unit_price), 2)})
        if float(card.docs_fee) > 0:
            items.append({"desc": "Phí chứng từ (HBL/DO)", "qty": 1, "unit": "lô", "unitPrice": round(float(card.docs_fee), 2)})
        card_ids = [card.id]
        card_label = card.mode
    else:
        return "skipped", f"Rate card chưa hỗ trợ mode '{ship.mode}'", {"shipmentMode": ship.mode}

    total = round(sum(float(it["qty"]) * float(it["unitPrice"]) for it in items), 2)
    quote = f"{total:,.0f}".replace(",", ".") + " ₫"
    state.update({"rateCard": card_label, "quoteTotal": quote, "shipmentMode": ship.mode})
    detail = {"rateCardId": card.id, "rateCardIds": sorted(set(card_ids)), "rateCardMode": card_label, "quoteTotal": total, "shipmentMode": ship.mode, "effective": card.effective}
    saved = False
    if params.get("saveToShipment", False) and _ship_can_write(db, ship.id):
        # Chỉ lưu báo giá nháp khi lô chưa có báo giá chính thức — không ghi đè accepted/sent
        if (ship.quote_status or "draft") == "draft" and not (ship.quote_items or []):
            ship.quote_items = items
            ship.quote_amount = total
            ship.quote_status = "draft"
            ship.updated_at = datetime.now().strftime("%d/%m/%Y")
            saved = True
            detail["savedToShipment"] = True
        else:
            detail["savedToShipment"] = False
            detail["saveSkippedReason"] = "Lô đã có báo giá chính thức/chờ gửi — không ghi đè"
    if params.get("createTask", True) and _ship_can_write(db, ship.id):
        title = _render(params.get("taskTitle", "Gửi báo giá cho lô {shipmentId}"), ctx, state)
        assignee = _task_assignee(db, ctx, state, params, actor, ship=ship)
        task, created = _create_task(db, ship.id, title, assignee, int(params.get("dueDays", 1)), actor, dedupe=True)
        detail.update({"taskId": task.id, "taskCreated": created})
    return "success", f"Rate card {card_label}: {quote} (lô {ship.mode})" + (" — đã lưu báo giá nháp" if saved else ""), detail


def act_send_email(db, ctx, state, params, actor):
    from . import gmail

    # Chạy thử tay không gửi email thật (tránh gửi nhầm khi bấm "Chạy thử" trên UI)
    if ctx.get("triggerEvent") == "manual":
        return "skipped", "Chạy thử không gửi email thật — bỏ qua (email chỉ gửi khi sự kiện thật)", {}
    provider = gmail.resolve_send_provider(params.get("provider"))
    with gmail.use_provider(provider):
        cfg = gmail._cfg()
        try:
            gmail._ensure_allowed_for_live()
        except gmail.GmailNotConfigured:
            return "skipped", f"{cfg.label} chưa cấu hình — bỏ qua gửi email", {}
        except gmail.GmailAuthBlocked as exc:
            return "skipped", str(exc)[:300], {}
        to = _render(params.get("to", ""), ctx, state).strip() or gmail.ops_email()
        if not to:
            return "skipped", f"Thiếu địa chỉ nhận email ({cfg.env_prefix}_OPS_EMAIL hoặc params.to)", {}
        subject = _render(params.get("subject", "Thông báo TunForwarder"), ctx, state)
        body = _render(params.get("body", ""), ctx, state)
        try:
            result = gmail.send_email(to, subject, body)
        except Exception as exc:  # noqa: BLE001
            return "failed", f"Gửi email lỗi: {exc}"[:300], {"to": to, "provider": provider}
        if result.get("refused") or result.get("status") == "failed":
            fallback = "Một số người nhận bị từ chối" if result.get("refused") else "Gửi email thất bại"
            return "failed", (result.get("message") or fallback)[:300], {"to": to, "provider": provider, "messageId": result.get("message_id", ""), "refused": result.get("refused")}
        return "success", f"Đã gửi email tới {to}", {"to": to, "provider": provider, "messageId": result.get("message_id", "")}


_ACTIONS = {
    "log_history": act_log_history,
    "send_email": act_send_email,
    "check_ocr_quality": act_check_ocr_quality,
    "create_task": act_create_task,
    "check_shipment_docs": act_check_shipment_docs,
    "scan_cutoffs": act_scan_cutoffs,
    "scan_quote_expiring": act_scan_quote_expiring,
    "audit_debit_note": act_audit_debit_note,
    "notify": act_notify,
    "quote_from_rate_card": act_quote_from_rate_card,
}


# ---------------- Context & execution ----------------


def _base_context(db: Session, wf: models.Workflow, trigger_event: str, context: dict | None, actor) -> dict:
    ctx = {
        "workflowId": wf.id,
        "workflowName": wf.name,
        "triggerEvent": trigger_event,
        "triggeredBy": getattr(actor, "name", "Hệ thống"),
        "oldEta": "—",
        "newEta": "—",
        "documentName": "—",
        "ocrProvider": "—",
        "ocrConfidence": "—",
        "noteCode": "—",
        "discrepancyM": "0",
        "noteSummary": "Không có Debit Note trong ngữ cảnh.",
        "approvalTitle": "—",
        "approvalResult": "—",
        "approvedLevel": "0",
        "requiredLevels": "0",
        "decidedBy": "—",
        "paymentAmount": "0 ₫",
        "paymentMethod": "—",
        "paidAmount": "0 ₫",
        "invoiceAmount": "0 ₫",
        "oldStage": "—",
        "newStage": "—",
    }
    ctx.update({k: v for k, v in (context or {}).items() if v is not None})

    ship_id = ctx.get("shipmentId")
    if isinstance(ship_id, str) and ship_id:
        ship = db.get(models.Shipment, ship_id)
        if ship is not None and ship.deleted_at is None:
            ctx.update({"shipmentId": ship.id, "customer": ship.customer, "shipmentMode": ship.mode, "owner": ship.owner, "hsCode": ship.hs_code, "eta": ship.eta})
            if ctx.get("newEta") in (None, "", "—"):
                ctx["newEta"] = ship.eta
            if ctx.get("oldEta") in (None, "", "—") and trigger_event != "shipment.eta_changed":
                ctx["oldEta"] = ship.eta
            if not ctx.get("entityType"):
                ctx["entityType"] = "shipment"
                ctx["entityId"] = ship.id
        else:
            ctx.pop("shipmentId", None)

    doc_id = ctx.get("documentId")
    if doc_id:
        doc = db.get(models.ShipmentDocument, doc_id)
        if doc is not None:
            ctx.update(
                {
                    "documentId": doc.id,
                    "documentName": doc.name,
                    "ocrProvider": doc.ocr_provider or "mock",
                    "ocrConfidence": _pct(doc.ocr_confidence),
                    "ocrStatus": doc.ocr_status or "none",
                }
            )

    note_id = ctx.get("noteId")
    if note_id:
        note = db.get(models.DebitNote, note_id)
        if note is not None:
            ctx.update(
                {
                    "noteId": note.id,
                    "noteCode": note.code,
                    "discrepancyM": f"{float(note.discrepancy_m or 0):g}",
                    "shipmentRef": note.shipment,
                    "vendor": note.vendor,
                }
            )
    return ctx


def build_manual_context(db: Session, wf: models.Workflow, shipment_id: str | None = None) -> dict:
    if not shipment_id:
        raise LookupError("Phải chọn lô hàng cho quy trình này.")
    ctx: dict = {}
    ship = db.get(models.Shipment, shipment_id)
    if ship is None or ship.deleted_at is not None:
        raise LookupError("Không tìm thấy lô hàng.")
    if ship is not None:
        ctx.update({"shipmentId": ship.id, "entityType": "shipment", "entityId": ship.id, "oldEta": "—", "newEta": ship.eta})
        if wf.event == "document.uploaded":
            doc = db.scalars(
                select(models.ShipmentDocument).where(models.ShipmentDocument.shipment_id == ship.id).order_by(models.ShipmentDocument.id.desc())
            ).first()
            if doc is not None:
                ctx.update({"documentId": doc.id, "documentName": doc.name, "ocrProvider": doc.ocr_provider or "mock", "ocrConfidence": _pct(doc.ocr_confidence), "ocrStatus": doc.ocr_status or "none"})
    if wf.event == "debit_note.reconciled":
        notes = db.scalars(select(models.DebitNote).order_by(models.DebitNote.id)).all()
        note = None
        if notes:
            if ship is not None:
                note = next((n for n in notes if ship.id in (n.shipment or "")), None)
            else:
                note = notes[0]
        if note is not None:
            ctx.update(
                {
                    "noteId": note.id,
                    "noteCode": note.code,
                    "discrepancyM": f"{float(note.discrepancy_m or 0):g}",
                    "shipmentRef": note.shipment,
                    "vendor": note.vendor,
                    "entityType": "debit_note",
                    "entityId": note.id,
                }
            )
    if wf.event == "approval.decided" and ship is not None:
        approval = db.scalars(
            select(models.ShipmentApproval)
            .where(models.ShipmentApproval.shipment_id == ship.id)
            .order_by(models.ShipmentApproval.id.desc())
        ).first()
        if approval is not None:
            ctx.update(
                {
                    "approvalId": approval.id,
                    "approvalTitle": approval.title,
                    "approvalResult": approval_result_label(approval.status),
                    "approvedLevel": approval.approved_level,
                    "requiredLevels": approval.level,
                    "decidedBy": approval.decided_by or "—",
                }
            )
    if wf.event == "payment.recorded" and ship is not None:
        ctx.update({"invoiceAmount": _money(ship.invoice_amount), "paidAmount": _money(ship.paid_amount)})
        payments = ship.payments or []
        payment = payments[-1] if payments else None
        if isinstance(payment, dict):
            ctx.update({"paymentAmount": _money(payment.get("amount", 0)), "paymentMethod": payment.get("method") or "—"})
    if wf.event == "shipment.stage_changed" and ship is not None:
        ctx.update({"oldStage": "—", "newStage": ship.stage or "—"})
    return ctx


def run_workflow(db: Session, wf: models.Workflow, trigger_event: str, context: dict | None, actor) -> models.WorkflowRun:
    steps = wf.steps or WORKFLOW_DEFS.get(wf.id, {}).get("steps") or DEFAULT_STEPS
    ctx = _base_context(db, wf, trigger_event, context, actor)
    started = datetime.now()
    state: dict = {}
    results: list[dict] = []
    logs: list[str] = []
    failed = False

    for idx, step in enumerate(steps, start=1):
        action = str(step.get("action", ""))
        params = step.get("params") or {}
        if failed:
            results.append({"index": idx, "action": action, "status": "skipped", "message": "Bỏ qua do bước trước lỗi", "detail": {}, "durationMs": 0})
            continue
        t0 = time.perf_counter()
        pending_len = len(db.info.get("pending_notifications", []))
        try:
            handler = _ACTIONS.get(action)
            if handler is None:
                raise ValueError(f"Hành động không hỗ trợ: {action}")
            with db.begin_nested():
                status, message, detail = handler(db, ctx, state, params, actor)
            status = status or "success"
        except Exception as exc:  # noqa: BLE001
            failed = True
            status = "failed"
            message = f"Lỗi: {exc}"[:400]
            detail = {}
            pending = db.info.get("pending_notifications")
            if pending is not None and len(pending) > pending_len:
                del pending[pending_len:]
            logger.exception("Workflow %s step %s (%s) failed", wf.id, idx, action)
        if status == "failed":
            failed = True
        dur = round((time.perf_counter() - t0) * 1000, 1)
        results.append({"index": idx, "action": action, "status": status, "message": message, "detail": detail or {}, "durationMs": dur})
        logs.append(f"[{datetime.now().strftime('%H:%M:%S')}] Bước {idx} ({action}) — {status}: {message}")

    finished = datetime.now()
    wf.runs_today = int(wf.runs_today or 0) + 1
    ok = sum(1 for r in results if r["status"] == "success")
    skipped = sum(1 for r in results if r["status"] == "skipped")
    errors = sum(1 for r in results if r["status"] == "failed")
    run = models.WorkflowRun(
        id=f"wfr-{uuid.uuid4().hex[:10]}",
        workflow_id=wf.id,
        workflow_name=wf.name,
        trigger_event=trigger_event,
        entity_type=ctx.get("entityType") or "",
        entity_id=ctx.get("entityId") or "",
        status="failed" if failed else "success",
        triggered_by=getattr(actor, "name", "Hệ thống"),
        started_at=started.strftime("%d/%m/%Y %H:%M:%S"),
        finished_at=finished.strftime("%d/%m/%Y %H:%M:%S"),
        duration_ms=round((finished - started).total_seconds() * 1000, 1),
        created_epoch=time.time(),
        steps=results,
        logs=logs,
        summary=f"{len(results)} bước: {ok} thành công, {skipped} bỏ qua, {errors} lỗi",
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def emit_event(
    db: Session, event: str, entity_type: str, entity_id: str, context: dict | None, actor, *, errors: list[str] | None = None
) -> list[models.WorkflowRun]:
    """Chạy các workflow đang bật, ghi exception vào errors khi caller cần theo dõi."""
    workflows = db.scalars(
        select(models.Workflow).where(models.Workflow.active.is_(True), models.Workflow.event == event).order_by(models.Workflow.id)
    ).all()
    runs: list[models.WorkflowRun] = []
    for wf in workflows:
        payload = {**(context or {}), "entityType": entity_type, "entityId": entity_id}
        workflow_id = wf.id
        try:
            runs.append(run_workflow(db, wf, event, payload, actor))
        except Exception as exc:  # noqa: BLE001
            logger.exception("Workflow %s failed on event %s", workflow_id, event)
            if errors is not None:
                errors.append(f"Workflow {workflow_id}: {exc}")
            try:
                db.rollback()
            except Exception:  # noqa: BLE001
                pass
    return runs


def _actor_dict(actor) -> dict:
    if actor is None:
        return {}
    return {
        "name": getattr(actor, "name", "Hệ thống"),
        "email": getattr(actor, "email", ""),
        "role": getattr(actor, "role", "admin"),
        "mode": getattr(actor, "mode", "dev"),
        "user_id": getattr(actor, "user_id", ""),
    }


def queue_event(db: Session, event: str, entity_type: str, entity_id: str, context: dict | None, actor) -> models.WorkflowEventOutbox:
    """Ghi event vào outbox trong cùng transaction nghiệp vụ (chưa commit)."""
    row = models.WorkflowEventOutbox(
        event=event,
        entity_type=entity_type,
        entity_id=entity_id,
        context=context or {},
        actor=_actor_dict(actor),
        status="pending",
        attempts=0,
        last_error="",
        created_at=datetime.now().strftime(_OUTBOX_TIMESTAMP_FORMAT),
        processed_at="",
    )
    db.add(row)
    return row


def dispatch_outbox(db: Session, limit: int | None = None) -> list[models.WorkflowRun]:
    """Dispatch các event pending trong outbox; lỗi sẽ retry tới outbox_max_attempts."""
    outbox = models.WorkflowEventOutbox
    batch = int(limit or settings.outbox_batch_size or 100)
    max_attempts = max(1, int(settings.outbox_max_attempts or 5))
    row_ids = db.scalars(
        select(outbox.id)
        .where(outbox.status == "pending", outbox.attempts < max_attempts)
        .order_by(outbox.id)
        .limit(batch)
    ).all()
    if not row_ids:
        return []

    # SQLite cần bắt đầu transaction ghi mới, tránh nâng cấp snapshot đọc khi có worker khác ghi.
    db.commit()
    runs: list[models.WorkflowRun] = []
    for row_id in row_ids:
        claimed_at = datetime.now().strftime(_OUTBOX_TIMESTAMP_FORMAT)
        claim = db.execute(
            update(outbox)
            .where(outbox.id == row_id, outbox.status == "pending", outbox.attempts < max_attempts)
            .values(status="processing", attempts=outbox.attempts + 1, processed_at=claimed_at)
            .execution_options(synchronize_session=False)
        )
        if claim.rowcount != 1:
            db.rollback()
            continue
        attempts, event, entity_type, entity_id, context, actor_data = db.execute(
            select(outbox.attempts, outbox.event, outbox.entity_type, outbox.entity_id, outbox.context, outbox.actor)
            .where(outbox.id == row_id)
        ).one()
        db.commit()

        last_error = ""
        try:
            errors: list[str] = []
            actor = SimpleNamespace(**actor_data) if actor_data else None
            event_runs = emit_event(db, event, entity_type, entity_id, context or {}, actor, errors=errors)
            runs.extend(event_runs)
            failed_run = next((run for run in event_runs if run.status != "success"), None)
            if failed_run is not None:
                step = next((step for step in (failed_run.steps or []) if step["status"] == "failed"), None)
                detail = f"{step['action']}: {step['message']}" if step else failed_run.summary or failed_run.status
                errors.append(f"Workflow {failed_run.workflow_id} (run {failed_run.id}): {detail}")
            last_error = " | ".join(errors)
            # emit_event có thể để lại transaction đọc sau query hoặc refresh run.
            db.commit()
        except Exception as exc:  # noqa: BLE001
            logger.exception("Outbox event #%s lỗi", row_id)
            db.rollback()
            last_error = str(exc) or type(exc).__name__

        status = "done"
        if last_error:
            status = "failed" if attempts >= max_attempts else "pending"
        # Claim hết hạn có thể đã được thu hồi hoặc giao cho lần thử mới.
        db.execute(
            update(outbox)
            .where(outbox.id == row_id, outbox.status == "processing", outbox.attempts == attempts)
            .values(
                status=status,
                processed_at="" if status == "pending" else datetime.now().strftime(_OUTBOX_TIMESTAMP_FORMAT),
                last_error=last_error[:1000],
            )
            .execution_options(synchronize_session=False)
        )
        db.commit()
    return runs


def recover_outbox(db: Session) -> int:
    """Khôi phục các claim đã hết lease, giữ nguyên claim còn hiệu lực."""
    outbox = models.WorkflowEventOutbox
    max_attempts = max(1, int(settings.outbox_max_attempts or 5))
    rows = db.execute(
        select(outbox.id, outbox.attempts, outbox.processed_at, outbox.created_at, outbox.last_error)
        .where(outbox.status == "processing")
        .order_by(outbox.id)
    ).all()
    if not rows:
        return 0

    db.commit()
    now = datetime.now()
    cutoff = now - timedelta(seconds=OUTBOX_LEASE_SECONDS)
    recovered = 0
    for row in rows:
        # Các worker cũ chưa ghi processed_at lúc claim.
        try:
            claimed_at = datetime.strptime(row.processed_at or row.created_at, _OUTBOX_TIMESTAMP_FORMAT)
        except ValueError:
            continue
        if claimed_at > cutoff:
            continue

        exhausted = row.attempts >= max_attempts
        result = db.execute(
            update(outbox)
            .where(
                outbox.id == row.id,
                outbox.status == "processing",
                outbox.attempts == row.attempts,
                outbox.processed_at == row.processed_at,
            )
            .values(
                status="failed" if exhausted else "pending",
                processed_at=now.strftime(_OUTBOX_TIMESTAMP_FORMAT) if exhausted else "",
                last_error=(row.last_error or "Outbox lease đã hết hạn")[:1000],
            )
            .execution_options(synchronize_session=False)
        )
        recovered += result.rowcount
    db.commit()
    return recovered


def run_scheduled_workflows(db: Session, workflow_ids: list[str]) -> list[models.WorkflowRun]:
    """Chạy các workflow đang bật có ID nằm trong danh sách cấu hình scheduler."""
    ids = [str(wf_id).strip() for wf_id in workflow_ids if str(wf_id).strip()]
    if not ids:
        return []
    workflows = db.scalars(
        select(models.Workflow)
        .where(models.Workflow.id.in_(ids), models.Workflow.active.is_(True))
        .order_by(models.Workflow.id)
    ).all()
    runs: list[models.WorkflowRun] = []
    for wf in workflows:
        try:
            runs.append(run_workflow(db, wf, "scheduler", {}, actor=None))
        except Exception:  # noqa: BLE001
            logger.exception("Workflow %s failed on scheduler", wf.id)
            try:
                db.rollback()
            except Exception:  # noqa: BLE001
                pass
    return runs
