def _ship_payload(**over):
    data = {
        "opsId": "ops-export", "customer": "Khách ePOD", "route": "Hải Phòng → Los Angeles",
        "mode": "FCL", "containers": [{"type": "40HC", "quantity": 1}], "service": "FCL", "incoterm": "FOB",
        "origin": "Hải Phòng", "destination": "Los Angeles",
        "etd": "20/12/2026", "eta": "20/01/2027", "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng ePOD", "hsCode": "8544.42.00", "cartons": 1, "grossKg": 10, "cbm": 1,
        "note": "epod test", "stage": "new",
    }
    data.update(over)
    return data


def test_epod_verification_required_for_delivered(client, admin, staff):
    from app import models
    from app.database import SessionLocal

    ship = client.post("/shipments", json=_ship_payload(), headers=staff).json()
    sid = ship["id"]
    for stage in ["booking", "docs", "customs", "transit"]:
        assert client.patch(f"/shipments/{sid}", json={"stage": stage}, headers=staff).status_code == 200
    doc = client.post(
        f"/shipments/{sid}/documents",
        files={"file": ("pod-epod.txt", b"POD: receiver Nguyen Van A, container MRSU6859427, Delivery Date: 30/12/2026, signed OK", "text/plain")},
        data={"category": "pod"},
        headers=staff,
    )
    assert doc.status_code == 201, doc.text
    doc_id = doc.json()["id"]
    assert doc.json()["podVerified"] is False
    # chưa verify → delivered 422
    assert client.patch(f"/shipments/{sid}", json={"stage": "delivered"}, headers=staff).status_code == 422
    ver = client.post(f"/shipments/{sid}/documents/{doc_id}/verify-pod", json={"signerName": "Nguyễn Văn A", "signedAt": "30/12/2026", "note": "Đã đối chiếu bản gốc"}, headers=staff)
    assert ver.status_code == 200, ver.text
    body = ver.json()
    assert body["podVerified"] is True and body["podVerifiedBy"] == "Nguyễn Thu Hà"
    assert body["podSignedBy"] == "Nguyễn Văn A" and body["podSignedAt"] == "30/12/2026"
    assert len(body["podSignatureHash"]) == 64
    # verify lại không ghi đè chứng cứ
    assert client.post(f"/shipments/{sid}/documents/{doc_id}/verify-pod", json={"signerName": "Khác"}, headers=staff).status_code == 409
    # tài liệu không phải POD không được verify
    other = client.post(f"/shipments/{sid}/documents", files={"file": ("invoice-x.txt", b"Invoice No: X\nTotal Value: 1", "text/plain")}, data={"category": "invoice"}, headers=staff)
    assert other.status_code == 201
    assert client.post(f"/shipments/{sid}/documents/{other.json()['id']}/verify-pod", json={"signerName": "Nguyễn Văn A"}, headers=staff).status_code == 422
    # verify xong → delivered được
    assert client.patch(f"/shipments/{sid}", json={"stage": "delivered"}, headers=staff).status_code == 200
    # audit lưu hash
    logs = client.get("/audit-logs", params={"entityType": "shipment", "entityId": sid}, headers=staff).json()
    assert any(l["action"] == "Xác minh POD" and l["detail"].get("podSignatureHash") == body["podSignatureHash"] for l in logs)
    with SessionLocal() as db:
        obj = db.get(models.ShipmentDocument, doc_id)
        assert obj is not None and obj.pod_verified and len(obj.pod_signature_hash) == 64
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204


def test_vision_feed_scope_and_create(client, admin, staff):
    admin_feeds = client.get("/vision-feeds", headers=admin).json()
    assert len(admin_feeds) == 3
    staff_feeds = client.get("/vision-feeds", headers=staff).json()
    assert len(staff_feeds) == 1 and staff_feeds[0]["shipmentId"] == "SHP-261204"
    created = client.post("/vision-feeds", json={
        "shipmentId": "SHP-261204", "name": "Kiểm tra POD SHP-261204", "status": "normal",
        "metricLeft": "Đủ 225/225 kiện", "metricRight": "Chữ ký hợp lệ", "lastAlert": "Không có cảnh báo",
    }, headers=staff)
    assert created.status_code == 201, created.text
    feed = created.json()
    assert feed["shipmentId"] == "SHP-261204" and feed["id"].startswith("VIS-")
    assert any(f["id"] == feed["id"] for f in client.get("/vision-feeds", headers=staff).json())
    # ngoài scope không tạo được
    assert client.post("/vision-feeds", json={"shipmentId": "DOM-KHONG", "name": "Không có"}, headers=staff).status_code == 404
    assert client.post("/vision-feeds", json={"shipmentId": "SHP-261204", "name": "X"}, headers=staff).status_code == 422
    dom = client.post("/shipments", json=_ship_payload(opsId="ops-domestic", owner="Phạm Văn Dũng"), headers=admin)
    if dom.status_code == 201:
        assert client.delete(f"/shipments/{dom.json()['id']}", headers=admin).status_code == 204
    from app import models
    from app.database import SessionLocal
    with SessionLocal() as db:
        row = db.get(models.VisionFeed, feed["id"])
        if row is not None:
            db.delete(row)
            db.commit()
