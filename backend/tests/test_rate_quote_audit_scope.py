def _ship_payload(**over):
    data = {
        "opsId": "ops-export", "customer": "Khách Rate Quote", "route": "Hải Phòng → Los Angeles",
        "mode": "FCL", "containers": [{"type": "40HC", "quantity": 2}], "service": "FCL", "incoterm": "FOB",
        "origin": "Hải Phòng", "destination": "Los Angeles",
        "etd": "20/12/2026", "eta": "20/01/2027", "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng quote", "hsCode": "8544.42.00", "cartons": 1, "grossKg": 10, "cbm": 1,
        "note": "quote test", "stage": "new",
    }
    data.update(over)
    return data


def test_rate_quote_workflow_uses_container_lines_and_saves_draft(client, admin, staff):
    ship = client.post("/shipments", json=_ship_payload(), headers=staff).json()
    sid = ship["id"]
    r = client.post("/workflows/lwf-rate-quote/run", json={"shipmentId": sid}, headers=admin)
    assert r.status_code == 200, r.text
    step = next(s for s in r.json()["run"]["steps"] if s["action"] == "quote_from_rate_card")
    assert step["status"] == "success"
    detail = step["detail"]
    assert detail["savedToShipment"] is True and detail["rateCardIds"]
    assert detail["quoteTotal"] > 0
    got = client.get(f"/shipments/{sid}", headers=staff).json()
    assert got["quoteStatus"] == "draft" and got["quoteItems"] and abs(got["quoteAmount"] - detail["quoteTotal"]) < 0.01
    # Không ghi đè báo giá accepted (SHP-261204) khi chạy lại workflow
    before = client.get("/shipments/SHP-261204", headers=staff).json()
    r2 = client.post("/workflows/lwf-rate-quote/run", json={"shipmentId": "SHP-261204"}, headers=admin)
    assert r2.status_code == 200
    step2 = next(s for s in r2.json()["run"]["steps"] if s["action"] == "quote_from_rate_card")
    assert step2["detail"].get("savedToShipment") is False
    after = client.get("/shipments/SHP-261204", headers=staff).json()
    assert after["quoteItems"] == before["quoteItems"] and after["quoteAmount"] == before["quoteAmount"]
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204


def test_claim_audit_log_scoped_for_staff(client, admin, staff):
    ship = client.post("/shipments", json=_ship_payload(), headers=staff).json()
    sid = ship["id"]
    claim = client.post("/claims", json={"shipmentId": sid, "type": "Sai lệch", "desc": "Thiếu kiện"}, headers=staff).json()
    closed = client.patch(f"/claims/{claim['id']}", json={"status": "closed", "reason": "Đã đối soát"}, headers=staff)
    assert closed.status_code == 200
    logs = client.get("/audit-logs", params={"entityType": "claim", "entityId": claim["id"]}, headers=staff).json()
    assert logs and any(l["action"] == "Đóng claim" for l in logs)
    # Lô ngoài scope: staff không thấy audit claim của lô domestic
    dom = client.post("/shipments", json=_ship_payload(opsId="ops-domestic", owner="Phạm Văn Dũng"), headers=admin).json()
    dom_claim = client.post("/claims", json={"shipmentId": dom["id"], "type": "Chậm", "desc": "Giao chậm 2 giờ"}, headers=admin).json()
    assert client.patch(f"/claims/{dom_claim['id']}", json={"status": "closed", "reason": "Xong"}, headers=admin).status_code == 200
    staff_logs = client.get("/audit-logs", params={"entityType": "claim", "entityId": dom_claim["id"]}, headers=staff).json()
    assert staff_logs == []
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204
    assert client.delete(f"/shipments/{dom['id']}", headers=admin).status_code == 204


def test_ocr_rerun_rechecks_quality_gate(monkeypatch, client, staff):
    from app import ocr

    up = client.post(
        "/shipments/SHP-261204/documents",
        files={"file": ("invoice-rerun.txt", b"Invoice No: INV-RERUN\nTotal Value: 100", "text/plain")},
        data={"category": "invoice"},
        headers=staff,
    )
    assert up.status_code == 201, up.text
    doc_id = up.json()["id"]
    try:
        def fake_bad_ocr(filename, content_type, data):
            return {
                "status": "done", "provider": "mock", "confidence": 0.99,
                "fields": [{"label": "Loại tài liệu", "value": "Ảnh chứng từ (mô phỏng)", "confidence": 0.9}],
                "note": "mock",
            }

        monkeypatch.setattr(ocr, "run_ocr", fake_bad_ocr)
        rerun = client.post(f"/shipments/SHP-261204/documents/{doc_id}/ocr", headers=staff)
        assert rerun.status_code == 200, rerun.text
        assert rerun.json()["ocrProvider"] == "mock"
        runs = client.get("/workflows/lwf-doc-check/runs", params={"limit": 50}, headers=staff).json()
        run = next(r for r in runs if r["triggerEvent"] == "document.uploaded" and any(s["action"] == "check_ocr_quality" and (s.get("detail") or {}).get("documentId") == doc_id for s in r["steps"]))
        step = next(s for s in run["steps"] if s["action"] == "check_ocr_quality")
        assert step["detail"].get("lowQuality") is True
        assert any("Kiểm tra OCR tài liệu invoice-rerun.txt" in t["title"] for t in client.get("/shipments/SHP-261204", headers=staff).json()["tasks"])
    finally:
        assert client.delete(f"/shipments/SHP-261204/documents/{doc_id}", headers=staff).status_code == 204
