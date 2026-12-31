def _ship_payload(**over):
    data = {
        "opsId": "ops-export", "customer": "Khách Claim P1", "route": "Hải Phòng → Los Angeles",
        "mode": "FCL", "containers": [{"type": "40HC", "quantity": 1}], "service": "FCL", "incoterm": "FOB",
        "origin": "Hải Phòng", "destination": "Los Angeles",
        "etd": "20/12/2026", "eta": "20/01/2027", "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng claim", "hsCode": "8544.42.00", "cartons": 1, "grossKg": 10, "cbm": 1,
        "note": "claim test", "stage": "new",
    }
    data.update(over)
    return data


def test_claim_create_scope_and_list(client, admin, staff):
    seeded = client.get("/claims", headers=admin).json()
    c82 = next(c for c in seeded if c["id"] == "CLM-2026-082")
    assert c82["shipmentId"] == "SHP-261201"
    # staff thấy claim gắn lô trong scope (export/import), không thấy claim domestic chưa gắn/ngoài scope
    staff_claims = client.get("/claims", headers=staff).json()
    assert all(c.get("shipmentId") for c in staff_claims)
    assert any(c["id"] == "CLM-2026-082" for c in staff_claims)

    created = client.post("/claims", json={
        "shipmentId": "SHP-261204", "vendor": "Maersk Line Vietnam", "type": "Hư hỏng hàng (POD)",
        "severity": "high", "desc": "Thiếu 2 thùng khi giao kho", "valueM": "8,0 Triệu",
    }, headers=staff)
    assert created.status_code == 201, created.text
    c = created.json()
    assert c["shipmentId"] == "SHP-261204" and c["status"] == "open" and c["version"] == 1
    assert c["updatedBy"] == "Nguyễn Thu Hà"
    assert any(x["id"] == c["id"] for x in client.get("/claims", headers=staff).json())
    assert client.post("/claims", json={"shipmentId": "SHP-261204", "type": "X", "desc": "abc"}, headers=staff).status_code == 422
    assert client.post("/claims", json={"shipmentId": "SHP-261204", "type": "Lỗi", "desc": "ngắn"}, headers=staff).status_code == 422
    assert client.post("/claims", json={"shipmentId": "SHP-KHONG-CO", "type": "Lỗi", "desc": "mô tả lỗi"}, headers=staff).status_code == 404

    # Lô ngoài scope: admin tạo claim domestic; staff không thấy, không sửa được
    dom = client.post("/shipments", json=_ship_payload(opsId="ops-domestic", owner="Phạm Văn Dũng"), headers=admin)
    assert dom.status_code == 201, dom.text
    dom_id = dom.json()["id"]
    out_claim = client.post("/claims", json={"shipmentId": dom_id, "type": "Chậm giao", "desc": "Giao trễ 2 giờ"}, headers=admin)
    assert out_claim.status_code == 201, out_claim.text
    oc = out_claim.json()
    assert all(x["id"] != oc["id"] for x in client.get("/claims", headers=staff).json())
    assert client.patch(f"/claims/{oc['id']}", json={"status": "closed", "reason": "Xong"}, headers=staff).status_code == 404
    assert client.post("/claims", json={"shipmentId": dom_id, "type": "Chậm giao", "desc": "Staff ngoài scope"}, headers=staff).status_code == 404
    assert client.delete(f"/shipments/{dom_id}", headers=admin).status_code == 204


def test_claim_state_machine_version_reason_and_soft_delete(client, admin, staff):
    ship = client.post("/shipments", json=_ship_payload(), headers=staff).json()
    sid = ship["id"]
    claim = client.post("/claims", json={"shipmentId": sid, "type": "Sai lệch POD", "desc": "Thiếu kiện hàng"}, headers=staff).json()
    cid = claim["id"]
    # open → in_progress
    p1 = client.patch(f"/claims/{cid}", json={"status": "in_progress", "reason": "Đang xác minh", "expectedVersion": 1}, headers=staff)
    assert p1.status_code == 200, p1.text
    assert p1.json()["status"] == "in_progress" and p1.json()["version"] == 2
    # expectedVersion stale bị chặn
    stale = client.patch(f"/claims/{cid}", json={"status": "closed", "reason": "Xong", "expectedVersion": 1}, headers=staff)
    assert stale.status_code == 409
    # đóng phải có lý do
    no_reason = client.patch(f"/claims/{cid}", json={"status": "closed", "expectedVersion": 2}, headers=staff)
    assert no_reason.status_code == 422 and "lý do" in no_reason.json()["detail"]
    closed = client.patch(f"/claims/{cid}", json={"status": "closed", "reason": "Đã đối soát", "expectedVersion": 2}, headers=staff)
    assert closed.status_code == 200 and closed.json()["status"] == "closed" and closed.json()["version"] == 3
    # retry same status: idempotent, không tăng version
    retry = client.patch(f"/claims/{cid}", json={"status": "closed", "reason": "Đã đối soát", "expectedVersion": 2}, headers=staff)
    assert retry.status_code == 200 and retry.json()["version"] == 3
    # closed là trạng thái cuối
    assert client.patch(f"/claims/{cid}", json={"status": "in_progress"}, headers=admin).status_code == 409
    # audit claim có before/after/reason
    with __import__("app.database", fromlist=["SessionLocal"]).SessionLocal() as db:
        from app import models
        from sqlalchemy import select
        logs = db.scalars(select(models.AuditLog).where(models.AuditLog.entity_type == "claim", models.AuditLog.entity_id == cid)).all()
        assert any((l.detail or {}).get("beforeStatus") == "in_progress" and (l.detail or {}).get("afterStatus") == "closed" and (l.detail or {}).get("reason") == "Đã đối soát" for l in logs)

    # xoá mềm lô: staff mất quyền xem/sửa claim; admin sửa claim gắn lô đã xoá bị 409; restore rồi đóng được
    claim2 = client.post("/claims", json={"shipmentId": sid, "type": "Sự cố khác", "desc": "Hàng móp góc"}, headers=staff).json()
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204
    assert client.patch(f"/claims/{claim2['id']}", json={"status": "in_progress"}, headers=staff).status_code == 404
    locked = client.patch(f"/claims/{claim2['id']}", json={"status": "closed", "reason": "Xong"}, headers=admin)
    assert locked.status_code == 409 and "xoá mềm" in locked.json()["detail"]
    assert client.post(f"/shipments/{sid}/restore", headers=admin).status_code == 200
    assert client.patch(f"/claims/{claim2['id']}", json={"status": "closed", "reason": "Đã xử lý sau khôi phục"}, headers=admin).status_code == 200
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204
