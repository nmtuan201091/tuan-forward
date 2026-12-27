import io

from app import realtime


def _find_run(client, headers, **filters):
    runs = client.get("/workflow-runs", params={"limit": 50}, headers=headers).json()
    for r in runs:
        if all(r.get(k) == v for k, v in filters.items()):
            return r
    return None


def test_manual_run_executes_real_steps_and_records_run(client, staff, admin):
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
    per_wf = client.get("/workflows/lwf-doc-check/runs", headers=staff).json()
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


def test_all_seeded_workflows_manual_run_success(client, staff):
    wfs = client.get("/workflows", headers=staff).json()
    assert len(wfs) >= 6
    for wf in wfs:
        assert wf["event"] in ("manual", "document.uploaded", "shipment.eta_changed", "debit_note.reconciled")
        r = client.post(f"/workflows/{wf['id']}/run", json={}, headers=staff)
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


def test_eta_changed_event_triggers_prealert(client, staff, admin):
    before = client.get("/shipments/SHP-261201", headers=staff).json()["eta"]
    r = client.patch("/shipments/SHP-261201", json={"eta": "31/12/2026"}, headers=staff)
    assert r.status_code == 200
    runs = client.get("/workflows/lwf-prealert/runs", headers=staff).json()
    assert runs and runs[0]["triggerEvent"] == "shipment.eta_changed" and runs[0]["entityId"] == "SHP-261201"
    assert runs[0]["status"] == "success"
    notifs = client.get("/notifications", headers=staff).json()
    assert any(n["title"] == "Cập nhật ETA lô SHP-261201" and "31/12/2026" in n["detail"] for n in notifs)
    detail = client.get("/shipments/SHP-261201", headers=staff).json()
    assert any("Cập nhật ETA & thông báo khách lô SHP-261201" in t["title"] and "31/12/2026" in t["title"] for t in detail["tasks"])
    # khôi phục ETA
    assert client.patch("/shipments/SHP-261201", json={"eta": before}, headers=staff).status_code == 200


def test_debit_note_reconciled_event_triggers_freight_audit(client, staff, admin):
    notes = client.get("/debit-notes", headers=staff).json()
    note = next(n for n in notes if n["id"] == "DN-2026-089")
    r = client.post("/debit-notes/DN-2026-089/reconcile", headers=staff)
    assert r.status_code == 200, r.text
    runs = client.get("/workflows/lwf-freight-audit/runs", headers=staff).json()
    assert runs and runs[0]["triggerEvent"] == "debit_note.reconciled" and runs[0]["entityType"] == "debit_note"
    assert runs[0]["status"] == "success"
    notifs = client.get("/notifications", headers=staff).json()
    assert any(n["title"] == "Đối soát Debit Note tự động" and "Debit Note #089" in n["detail"] for n in notifs)
    detail = client.get("/shipments/SHP-261211", headers=staff).json()
    assert any("Xử lý chênh lệch Debit Note" in t["title"] and "42.8" in t["title"] for t in detail["tasks"])
    assert note["discrepancyM"] >= 10
