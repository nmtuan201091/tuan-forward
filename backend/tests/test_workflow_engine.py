import io

from app import gmail, realtime


def _find_run(client, headers, **filters):
    runs = client.get("/workflow-runs", params={"limit": 50}, headers=headers).json()
    for r in runs:
        if all(r.get(k) == v for k, v in filters.items()):
            return r
    return None


def test_manual_run_executes_real_steps_and_records_run(client, staff, admin):
    from sqlalchemy import select
    from app import models
    from app.database import SessionLocal

    # Các test trước có thể đã tạo task cùng tiêu đề trên SHP-261204 (Gmail/P1) → dọn để test độc lập
    with SessionLocal() as db:
        stale = db.scalars(
            select(models.ShipmentTask).where(
                models.ShipmentTask.shipment_id == "SHP-261204",
                models.ShipmentTask.title == "Đối chiếu Invoice / Packing List / B/L cho lô SHP-261204",
            )
        ).all()
        for t in stale:
            db.delete(t)
        db.commit()
    wfs = client.get("/workflows", headers=staff).json()
    wf = next(w for w in wfs if w["id"] == "lwf-doc-check")
    assert wf["event"] == "document.uploaded" and len(wf["steps"]) == 4
    before = wf["runsToday"]

    r = client.post("/workflows/lwf-doc-check/run", json={"shipmentId": "SHP-261204"}, headers=staff)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["workflow"]["runsToday"] == before + 1
    assert "Đã chạy thử" in body["message"] and "lượt hôm nay" in body["message"] and "thực thi 4 bước" in body["message"]
    run = body["run"]
    assert run["id"].startswith("wfr-") and run["workflowId"] == "lwf-doc-check"
    assert run["triggerEvent"] == "manual" and run["status"] == "success"
    assert run["entityType"] == "shipment" and run["entityId"] == "SHP-261204"
    actions = [s["action"] for s in run["steps"]]
    assert actions == ["log_history", "check_ocr_quality", "create_task", "notify"]
    assert all(s["status"] in ("success", "skipped") for s in run["steps"])
    assert any(s["action"] == "notify" and s["status"] == "success" for s in run["steps"])
    assert run["logs"] and "Bước 4 (notify)" in run["logs"][-1]
    assert "thành công" in run["summary"]

    # run được lưu & truy vấn lại được
    assert _find_run(client, staff, id=run["id"]) is not None
    per_wf = client.get("/workflows/lwf-doc-check/runs?limit=50", headers=staff).json()
    assert any(x["id"] == run["id"] for x in per_wf)

    # task thật được tạo trong lô
    detail = client.get("/shipments/SHP-261204", headers=staff).json()
    assert any(t["title"] == "Đối chiếu Invoice / Packing List / B/L cho lô SHP-261204" and t["createdBy"] == staff_user_name(client, admin) and not t["done"] for t in detail["tasks"])

    # notification thật
    notifs = client.get("/notifications", headers=staff).json()
    assert any(n["title"] == "Quy trình chứng từ đã chạy" and "SHP-261204" in n["detail"] for n in notifs)

    # audit thật
    logs = client.get("/audit-logs", params={"entityType": "shipment", "entityId": "SHP-261204", "limit": 200}, headers=admin).json()
    assert any(l["action"] == "Quy trình kiểm tra chứng từ" and l["detail"].get("workflowId") == "lwf-doc-check" for l in logs)

    # chạy lần 2: task dedupe → skipped, run vẫn success
    r2 = client.post("/workflows/lwf-doc-check/run", json={"shipmentId": "SHP-261204"}, headers=staff)
    run2 = r2.json()["run"]
    step_task = next(s for s in run2["steps"] if s["action"] == "create_task")
    assert step_task["status"] == "skipped" and "đã tồn tại" in step_task["message"].lower()
    assert run2["status"] == "success" and "bỏ qua" in run2["summary"]

    # shipment không tồn tại → 404
    assert client.post("/workflows/lwf-doc-check/run", json={"shipmentId": "SHP-NOPE"}, headers=staff).status_code == 404


def staff_user_name(client, admin):
    users = client.get("/users", headers=admin).json()
    u = next(x for x in users if x["username"] == "user")
    return u["name"]


def test_all_seeded_workflows_manual_run_success(client, staff, admin):
    wfs = client.get("/workflows", headers=staff).json()
    assert len(wfs) >= 9
    for wf in wfs:
        assert wf["event"] in (
            "manual",
            "document.uploaded",
            "shipment.eta_changed",
            "debit_note.reconciled",
            "approval.decided",
            "payment.recorded",
            "shipment.stage_changed",
            "scheduler",
        )
        # Workflow đang tắt: staff bị chặn 403, admin được chạy thử
        headers = staff if wf["active"] else admin
        if not wf["active"]:
            assert client.post(f"/workflows/{wf['id']}/run", json={"shipmentId": "SHP-261204"}, headers=staff).status_code == 403
        r = client.post(f"/workflows/{wf['id']}/run", json={"shipmentId": "SHP-261204"}, headers=headers)
        assert r.status_code == 200, (wf["id"], r.text)
        run = r.json()["run"]
        assert run["status"] == "success", (wf["id"], run["steps"])
        assert len(run["steps"]) >= 2
        assert not any(s["status"] == "failed" for s in run["steps"])
        assert all("message" in s and "durationMs" in s for s in run["steps"])
    # kiểm tra đặc thù báo giá & quét cut-off có thông báo thật
    notifs = client.get("/notifications", headers=staff).json()
    assert any("Báo giá tham khảo lô" in n["title"] for n in notifs)
    assert any("Quét cut-off / DEM-DET" in n["title"] for n in notifs)


def test_document_upload_event_triggers_workflow_and_inactive_skips(client, staff, admin):
    before_runs = client.get("/workflows/lwf-doc-check/runs", params={"limit": 50}, headers=staff).json()
    up = client.post(
        "/shipments/SHP-261204/documents",
        files={"file": ("workflow-invoice.txt", "Invoice No: INV-WF-001\nHS Code: 6201.92.00\nGross Weight: 7420 kg\n".encode(), "text/plain")},
        headers=staff,
    )
    assert up.status_code == 201, up.text
    doc_id = up.json()["id"]
    runs = client.get("/workflows/lwf-doc-check/runs", params={"limit": 50}, headers=staff).json()
    assert len(runs) == len(before_runs) + 1
    run = runs[0]
    assert run["triggerEvent"] == "document.uploaded" and run["entityId"] == "SHP-261204"
    assert run["status"] == "success" and run["triggeredBy"]
    assert any(s["action"] == "notify" and s["status"] == "success" for s in run["steps"])
    # task + notification thật
    detail = client.get("/shipments/SHP-261204", headers=staff).json()
    assert any(t["title"] == "Đối chiếu Invoice / Packing List / B/L cho lô SHP-261204" for t in detail["tasks"])
    notifs = client.get("/notifications", headers=staff).json()
    assert any(n["title"] == "Quy trình chứng từ đã chạy" and "workflow-invoice.txt" in n["detail"] for n in notifs)

    # tắt workflow → upload không trigger thêm run
    assert client.patch("/workflows/lwf-doc-check", json={"active": False}, headers=admin).status_code == 200
    runs_now = client.get("/workflows/lwf-doc-check/runs", params={"limit": 50}, headers=staff).json()
    up2 = client.post(
        "/shipments/SHP-261204/documents",
        files={"file": ("workflow-invoice-2.txt", b"Invoice No: INV-WF-002\n", "text/plain")},
        headers=staff,
    )
    assert up2.status_code == 201
    runs_after = client.get("/workflows/lwf-doc-check/runs", params={"limit": 50}, headers=staff).json()
    assert len(runs_after) == len(runs_now)

    # bật lại & dọn tài liệu
    assert client.patch("/workflows/lwf-doc-check", json={"active": True}, headers=admin).status_code == 200
    for did in (doc_id, up2.json()["id"]):
        assert client.delete(f"/shipments/SHP-261204/documents/{did}", headers=staff).status_code == 204


def test_eta_changed_event_triggers_prealert(client, staff, admin, monkeypatch):
    monkeypatch.setattr(gmail, "_ensure_allowed_for_live", lambda: None)
    monkeypatch.setattr(gmail, "ops_email", lambda: "ops@example.com")
    monkeypatch.setattr(gmail, "send_email", lambda to, subject, body: {"message_id": "prealert-test", "refused": {}})
    before = client.get("/shipments/SHP-261201", headers=staff).json()["eta"]
    r = client.patch("/shipments/SHP-261201", json={"eta": "31/12/2026"}, headers=staff)
    assert r.status_code == 200
    runs = client.get("/workflows/lwf-prealert/runs", headers=staff).json()
    assert runs and runs[0]["triggerEvent"] == "shipment.eta_changed" and runs[0]["entityId"] == "SHP-261201"
    assert runs[0]["status"] == "success"
    assert any(step["action"] == "send_email" and step["status"] == "success" for step in runs[0]["steps"])
    notifs = client.get("/notifications", headers=staff).json()
    assert any(n["title"] == "Cập nhật ETA lô SHP-261201" and "31/12/2026" in n["detail"] for n in notifs)
    detail = client.get("/shipments/SHP-261201", headers=staff).json()
    assert any("Cập nhật ETA & thông báo khách lô SHP-261201" in t["title"] and "31/12/2026" in t["title"] for t in detail["tasks"])
    # khôi phục ETA
    assert client.patch("/shipments/SHP-261201", json={"eta": before}, headers=staff).status_code == 200


def test_debit_note_reconciled_event_triggers_freight_audit(client, staff, admin):
    # Tạo Debit Note riêng (tránh phụ thuộc DN-089 đã bị test_api reconcile trước đó)
    created = client.post(
        "/debit-notes",
        json={
            "code": "Debit Note #WF-E2E-089",
            "vendor": "CMA CGM Vietnam",
            "shipment": "SHP-261211 (An Cường Pro)",
            "items": [
                {"feeCode": "OCF-40HC", "desc": "Ocean freight test", "unit": "Cont", "qty": 4, "contractRateM": 80, "billedRateM": 92}
            ],
        },
        headers=staff,
    )
    assert created.status_code == 201, created.text
    note = created.json()
    note_id = note["id"]
    try:
        before_runs = client.get("/workflows/lwf-freight-audit/runs", params={"limit": 50}, headers=staff).json()
        r = client.post(f"/debit-notes/{note_id}/reconcile", headers=staff)
        assert r.status_code == 200, r.text
        runs = client.get("/workflows/lwf-freight-audit/runs", params={"limit": 50}, headers=staff).json()
        assert len(runs) == len(before_runs) + 1
        assert runs[0]["triggerEvent"] == "debit_note.reconciled" and runs[0]["entityType"] == "debit_note"
        assert runs[0]["status"] == "success"
        note_code = note["code"]
        notifs = client.get("/notifications", headers=staff).json()
        assert any(n["title"] == "Đối soát Debit Note tự động" and note_code in n["detail"] for n in notifs)
        detail = client.get("/shipments/SHP-261211", headers=staff).json()
        assert any("Xử lý chênh lệch Debit Note" in t["title"] and note_code in t["title"] for t in detail["tasks"])

        # Gọi lại khi đã audited: không phát event / tạo thêm run
        assert client.post(f"/debit-notes/{note_id}/reconcile", headers=staff).status_code == 200
        runs_after = client.get("/workflows/lwf-freight-audit/runs", params={"limit": 50}, headers=staff).json()
        assert len(runs_after) == len(runs)
    finally:
        assert client.delete(f"/debit-notes/{note_id}", headers=admin).status_code == 204


def test_scheduler_runs_configured_active_workflow(client, staff, admin, monkeypatch):
    from sqlalchemy import select

    from app import main, models
    from app.config import settings
    from app.database import SessionLocal

    # Đánh dấu thông báo DEM/DET cũ đã đọc để quan sát đúng thông báo mới
    with SessionLocal() as db:
        for n in db.scalars(select(models.Notification).where(models.Notification.title.like("Quét cut-off / DEM-DET:%"))).all():
            n.read = True
        db.commit()

    def demdet_note_count() -> int:
        return sum(1 for n in client.get("/notifications", headers=staff).json() if n["title"].startswith("Quét cut-off / DEM-DET:"))

    notes_before = demdet_note_count()
    before = client.get("/workflows/lwf-demdet/runs", headers=staff).json()
    monkeypatch.setattr(settings, "workflow_scheduler_ids", "lwf-demdet,khong-co")
    monkeypatch.setattr(settings, "workflow_scheduler_seconds", 30)
    main._workflow_scheduler_once()
    runs = client.get("/workflows/lwf-demdet/runs", headers=staff).json()
    assert len(runs) == len(before) + 1
    run = runs[0]
    assert run["triggerEvent"] == "scheduler" and run["status"] == "success"
    assert run["triggeredBy"] == "Hệ thống"
    assert [s["action"] for s in run["steps"]] == ["scan_cutoffs", "notify", "log_history"]
    assert next(s for s in run["steps"] if s["action"] == "notify")["status"] == "success"
    assert demdet_note_count() == notes_before + 1

    # Tick thứ 2 cùng dữ liệu: run vẫn ghi nhưng notify bị dedupe (chưa đọc) → không thêm thông báo
    main._workflow_scheduler_once()
    runs2 = client.get("/workflows/lwf-demdet/runs", headers=staff).json()
    assert len(runs2) == len(before) + 2
    notify2 = next(s for s in runs2[0]["steps"] if s["action"] == "notify")
    assert notify2["status"] == "skipped" and "trùng" in notify2["message"].lower()
    assert demdet_note_count() == notes_before + 1

    # Workflow đang tắt không được scheduler chạy
    assert client.patch("/workflows/lwf-demdet", json={"active": False}, headers=admin).status_code == 200
    try:
        disabled_before = len(client.get("/workflows/lwf-demdet/runs", headers=staff).json())
        main._workflow_scheduler_once()
        disabled_after = len(client.get("/workflows/lwf-demdet/runs", headers=staff).json())
        assert disabled_after == disabled_before
    finally:
        assert client.patch("/workflows/lwf-demdet", json={"active": True}, headers=admin).status_code == 200


def test_payment_recorded_event_triggers_workflow(client, staff):
    from app import models
    from app.database import SessionLocal

    with SessionLocal() as db:
        ship = db.get(models.Shipment, "SHP-261204")
        original_payments = list(ship.payments or [])
        original_paid = ship.paid_amount
    before = client.get("/workflows/lwf-payment-alert/runs?limit=50", headers=staff).json()
    try:
        r = client.post(
            "/shipments/SHP-261204/payments",
            json={"amount": 2500000, "method": "Chuyển khoản", "ref": "WF-TEST"},
            headers=staff,
        )
        assert r.status_code == 201, r.text
        runs = client.get("/workflows/lwf-payment-alert/runs?limit=50", headers=staff).json()
        assert len(runs) == len(before) + 1
        run = runs[0]
        assert run["triggerEvent"] == "payment.recorded" and run["status"] == "success"
        assert run["entityType"] == "shipment" and run["entityId"] == "SHP-261204"
        notifs = client.get("/notifications", headers=staff).json()
        assert any(
            n["title"] == "Đã ghi nhận thanh toán lô SHP-261204" and "2.500.000 ₫" in n["detail"] and "Chuyển khoản" in n["detail"]
            for n in notifs
        )
    finally:
        # Trả lại trạng thái payment ban đầu để test suite không phụ thuộc thứ tự chạy
        with SessionLocal() as db:
            ship = db.get(models.Shipment, "SHP-261204")
            ship.payments = original_payments
            ship.paid_amount = original_paid
            db.commit()


def test_approval_decided_event_triggers_workflow(client, staff, admin):
    from app import models
    from app.database import SessionLocal

    before = client.get("/workflows/lwf-approval-followup/runs?limit=50", headers=staff).json()
    r = client.post(
        "/shipments/SHP-261204/approvals",
        json={"title": "Duyệt hồ sơ workflow test", "level": 2},
        headers=staff,
    )
    assert r.status_code == 201, r.text
    ap_id = r.json()["id"]
    try:
        # Tạo yêu cầu duyệt chưa phải quyết định → chưa chạy workflow approval.decided
        assert len(client.get("/workflows/lwf-approval-followup/runs?limit=50", headers=staff).json()) == len(before)

        r1 = client.patch(
            f"/shipments/SHP-261204/approvals/{ap_id}",
            json={"status": "approved", "decisionNote": "OK cấp 1"},
            headers=admin,
        )
        assert r1.status_code == 200, r1.text
        assert r1.json()["status"] == "pending" and r1.json()["approvedLevel"] == 1
        runs1 = client.get("/workflows/lwf-approval-followup/runs?limit=50", headers=staff).json()
        assert len(runs1) == len(before) + 1
        assert runs1[0]["triggerEvent"] == "approval.decided" and runs1[0]["status"] == "success"
        assert runs1[0]["entityId"] == "SHP-261204"

        # Cấp 2 phải do người duyệt khác (manager admin) quyết định
        same_admin = client.patch(
            f"/shipments/SHP-261204/approvals/{ap_id}",
            json={"status": "approved", "decisionNote": "Cố duyệt cấp 2"},
            headers=admin,
        )
        assert same_admin.status_code == 403
        mgr_token = client.post("/auth/login", json={"username": "manager", "password": "123456"}).json()["token"]
        r2 = client.patch(
            f"/shipments/SHP-261204/approvals/{ap_id}",
            json={"status": "approved", "decisionNote": "OK cấp 2", "expectedLevel": 2},
            headers={"Authorization": f"Bearer {mgr_token}"},
        )
        assert r2.status_code == 200, r2.text
        assert r2.json()["status"] == "approved" and r2.json()["approvedLevel"] == 2
        runs2 = client.get("/workflows/lwf-approval-followup/runs?limit=50", headers=staff).json()
        assert len(runs2) == len(before) + 2
        notifs = client.get("/notifications", headers=staff).json()
        assert any(
            n["title"] == "Kết quả phê duyệt lô SHP-261204"
            and "Duyệt hồ sơ workflow test" in n["detail"]
            and "2/2" in n["detail"]
            for n in notifs
        )
    finally:
        # Xoá approval test để không ảnh hưởng các test khác dùng chung DB
        with SessionLocal() as db:
            ap = db.get(models.ShipmentApproval, ap_id)
            if ap is not None:
                db.delete(ap)
                db.commit()


def test_stage_changed_event_triggers_workflow(client, staff):
    from app import models
    from app.database import SessionLocal

    ship = client.get("/shipments/SHP-261204", headers=staff).json()
    old_stage = ship["stage"]
    new_stage = "customs" if old_stage != "customs" else "docs"
    before = client.get("/workflows/lwf-stage-change/runs?limit=50", headers=staff).json()
    try:
        r = client.patch("/shipments/SHP-261204", json={"stage": new_stage}, headers=staff)
        assert r.status_code == 200, r.text
        assert r.json()["stage"] == new_stage
        runs = client.get("/workflows/lwf-stage-change/runs?limit=50", headers=staff).json()
        assert len(runs) == len(before) + 1
        run = runs[0]
        assert run["triggerEvent"] == "shipment.stage_changed" and run["status"] == "success"
        assert run["entityId"] == "SHP-261204"
        notifs = client.get("/notifications", headers=staff).json()
        assert any(
            n["title"] == f"Lô SHP-261204 chuyển trạng thái: {old_stage} → {new_stage}" for n in notifs
        )
    finally:
        # Khôi phục trực tiếp DB để không phát thêm workflow run/notification
        with SessionLocal() as db:
            ship_obj = db.get(models.Shipment, "SHP-261204")
            ship_obj.stage = old_stage
            db.commit()

def test_manual_debit_workflow_does_not_pick_unrelated_note(client, admin, staff):
    # IMP-261198 thuộc ops-import (ngoài scope staff ops-export) → dùng admin để test hành vi workflow.
    r = client.post("/workflows/lwf-freight-audit/run", json={"shipmentId": "IMP-261198"}, headers=admin)
    assert r.status_code == 200, r.text
    run = r.json()["run"]
    step = next(s for s in run["steps"] if s["action"] == "audit_debit_note")
    assert step["status"] == "skipped" and "Debit Note" in step["message"]
    assert run["status"] == "success"

def test_ocr_quality_gate_ignores_preview_only_fields(monkeypatch, client, staff, admin):
    from app import ocr

    def fake_ocr(filename, content_type, data):
        return {
            "status": "done",
            "provider": "pdf-text",
            "confidence": 0.97,
            "fields": [
                {"label": "Văn bản OCR (trích)", "value": "text preview only", "confidence": 0.97},
                {"label": "Loại tài liệu", "value": "Không nhận dạng được trường chuẩn — xem văn bản OCR", "confidence": 0.97},
            ],
            "note": "test",
        }

    monkeypatch.setattr(ocr, "run_ocr", fake_ocr)
    up = client.post(
        "/shipments/SHP-261204/documents",
        files={"file": ("preview-only.txt", b"no business fields", "text/plain")},
        headers=staff,
    )
    assert up.status_code == 201, up.text
    doc_id = up.json()["id"]
    try:
        runs = client.get("/workflows/lwf-doc-check/runs", params={"limit": 10}, headers=staff).json()
        run = next(r for r in runs if r["triggerEvent"] == "document.uploaded" and r["entityId"] == "SHP-261204")
        step = next(s for s in run["steps"] if s["action"] == "check_ocr_quality")
        assert step["status"] == "success" and step["detail"].get("lowQuality") is True
        assert step["detail"].get("fieldCount") == 0 and step["detail"].get("taskId")
        # task thật được tạo cho tài liệu OCR chỉ có preview
        detail = client.get("/shipments/SHP-261204", headers=staff).json()
        assert any("Kiểm tra OCR tài liệu preview-only.txt" in t["title"] for t in detail["tasks"])
    finally:
        assert client.delete(f"/shipments/SHP-261204/documents/{doc_id}", headers=staff).status_code == 204

def test_ensure_sqlite_columns_upgrades_old_schema(tmp_path):
    from sqlalchemy import create_engine, inspect

    from app.main import _ensure_sqlite_columns

    eng = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with eng.begin() as conn:
        conn.exec_driver_sql("CREATE TABLE workflows (id VARCHAR(60) PRIMARY KEY, name VARCHAR(300))")
        conn.exec_driver_sql("CREATE TABLE shipment_documents (id VARCHAR(50) PRIMARY KEY, name VARCHAR(200))")
    _ensure_sqlite_columns(eng)
    cols = {c["name"] for c in inspect(eng).get_columns("workflows")}
    assert {"event", "steps"} <= cols
    dcols = {c["name"] for c in inspect(eng).get_columns("shipment_documents")}
    assert "ocr_provider" in dcols
