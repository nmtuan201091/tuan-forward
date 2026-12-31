def _ship_payload():
    return {
        "opsId": "ops-export", "customer": "Khách POD Scope", "route": "Hải Phòng → Los Angeles",
        "mode": "FCL", "containers": [{"type": "40HC", "quantity": 1}], "service": "FCL", "incoterm": "FOB",
        "origin": "Hải Phòng", "destination": "Los Angeles",
        "etd": "20/12/2026", "eta": "20/01/2027", "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng POD", "hsCode": "8544.42.00", "cartons": 1, "grossKg": 10, "cbm": 1,
        "note": "pod test", "stage": "new",
    }


def test_delivered_requires_pod_or_admin_exception(client, admin, staff):
    ship = client.post("/shipments", json=_ship_payload(), headers=staff).json()
    sid = ship["id"]
    for stage in ["booking", "docs", "customs", "transit"]:
        assert client.patch(f"/shipments/{sid}", json={"stage": stage}, headers=staff).status_code == 200
    # Không có POD → chặn delivered
    denied = client.patch(f"/shipments/{sid}", json={"stage": "delivered"}, headers=staff)
    assert denied.status_code == 422 and "POD" in denied.json()["detail"]
    # Staff không được override; admin override có lý do thì được + audit
    denied_override = client.patch(f"/shipments/{sid}", json={"stage": "delivered", "podExceptionReason": "Khách xác nhận miệng"}, headers=staff)
    assert denied_override.status_code == 422
    override = client.patch(f"/shipments/{sid}", json={"stage": "delivered", "podExceptionReason": "Khách xác nhận miệng, bổ sung sau"}, headers=admin)
    assert override.status_code == 200, override.text

    # Lô khác: POD mock/ảnh thường không đủ; POD thật dạng text + category pod đủ
    ship2 = client.post("/shipments", json=_ship_payload(), headers=staff).json()
    sid2 = ship2["id"]
    for stage in ["booking", "docs", "customs", "transit"]:
        assert client.patch(f"/shipments/{sid2}", json={"stage": stage}, headers=staff).status_code == 200
    up_other = client.post(f"/shipments/{sid2}/documents", files={"file": ("invoice.txt", b"Invoice No: 1\nPOD text", "text/plain")}, data={"category": "invoice"}, headers=staff)
    assert up_other.status_code == 201 and up_other.json()["category"] == "invoice"
    assert client.patch(f"/shipments/{sid2}", json={"stage": "delivered"}, headers=staff).status_code == 422
    pod = client.post(f"/shipments/{sid2}/documents", files={"file": ("pod-signed.txt", b"POD: receiver Nguyen Van A, container MRSU6859427, Delivery Date: 30/12/2026, signed OK", "text/plain")}, data={"category": "pod"}, headers=staff)
    assert pod.status_code == 201 and pod.json()["category"] == "pod", pod.text
    # chưa xác minh e-POD → vẫn bị chặn
    assert client.patch(f"/shipments/{sid2}", json={"stage": "delivered"}, headers=staff).status_code == 422
    ver = client.post(f"/shipments/{sid2}/documents/{pod.json()['id']}/verify-pod", json={"signerName": "Nguyễn Văn Nhận", "signedAt": "30/12/2026"}, headers=staff)
    assert ver.status_code == 200 and ver.json()["podVerified"] is True, ver.text
    assert client.patch(f"/shipments/{sid2}", json={"stage": "delivered"}, headers=staff).status_code == 200
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204
    assert client.delete(f"/shipments/{sid2}", headers=admin).status_code == 204


def test_notification_shipment_scope(client, admin, staff):
    from app import realtime
    from app.database import SessionLocal

    dom = client.post("/shipments", json={**_ship_payload(), "opsId": "ops-domestic", "owner": "Phạm Văn Dũng"}, headers=admin)
    assert dom.status_code == 201, dom.text
    dom_id = dom.json()["id"]
    with SessionLocal() as db:
        realtime.queue_notification(db, "Thông báo lô ngoài scope", f"Lô {dom_id} có sự cố", "workflow", "all", dom_id)
        db.commit()
    staff_list = client.get("/notifications", headers=staff).json()
    admin_list = client.get("/notifications", headers=admin).json()
    assert all(n.get("shipmentId") != dom_id for n in staff_list)
    assert any(n.get("shipmentId") == dom_id for n in admin_list)
    assert client.delete(f"/shipments/{dom_id}", headers=admin).status_code == 204
