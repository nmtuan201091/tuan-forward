from datetime import datetime, timedelta


def _payload():
    return {
        "opsId": "ops-export", "customer": "Khách Lifecycle P1", "route": "Hải Phòng → Los Angeles",
        "mode": "FCL 2×40'HC", "service": "FCL export", "incoterm": "FOB",
        "etd": "20/12/2026", "eta": "20/01/2027", "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng lifecycle", "hsCode": "8544.42.00", "cartons": 10, "grossKg": 900, "cbm": 5.5,
        "note": "P1 lifecycle", "stage": "new",
    }


def test_document_delete_storage_failure_keeps_metadata(client, admin, staff, monkeypatch):
    from app import storage

    ship = client.post("/shipments", json=_payload(), headers=staff).json()
    sid = ship["id"]
    up = client.post(f"/shipments/{sid}/documents", files={"file": ("keep.txt", b"keep me", "text/plain")}, headers=staff)
    assert up.status_code == 201, up.text
    doc_id = up.json()["id"]

    def boom(key):
        raise RuntimeError("storage unavailable")

    monkeypatch.setattr(storage, "delete_object", boom)
    denied = client.delete(f"/shipments/{sid}/documents/{doc_id}", headers=staff)
    assert denied.status_code == 502 and "Không xoá được tệp" in denied.json()["detail"]
    # metadata vẫn còn sau khi xoá object thất bại
    detail = client.get(f"/shipments/{sid}", headers=staff).json()
    assert any(d["id"] == doc_id for d in detail["documents"])
    # restore storage.delete_object rồi xoá lại
    monkeypatch.undo()
    assert client.delete(f"/shipments/{sid}/documents/{doc_id}", headers=staff).status_code == 204
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204


def test_full_lifecycle_new_to_closed_reopen_and_restore(client, admin, staff):
    mgr_token = client.post("/auth/login", json={"username": "manager", "password": "123456"}).json()["token"]
    manager = {"Authorization": f"Bearer {mgr_token}"}
    ship = client.post("/shipments", json=_payload(), headers=staff).json()
    sid = ship["id"]
    assert ship["stage"] == "new"

    # Nghiệp vụ trước/khi chuyển chặng: booking, quote, invoice, task, payment, approval, document, deadline
    p = client.patch(f"/shipments/{sid}", json={
        "bookingNo": "BK-P1-LC", "carrier": "MAEU", "vessel": "MSC LIFE", "voyage": "001E",
        "invoiceNo": "INV-P1-LC", "invoiceAmount": 2000000,
        "quoteStatus": "accepted", "quoteItems": [{"desc": "Ocean", "qty": 2, "unit": "40HC", "unitPrice": 1000000}],
    }, headers=staff)
    assert p.status_code == 200 and p.json()["quoteAmount"] == 2000000.0
    assert client.patch(f"/shipments/{sid}", json={"stage": "booking"}, headers=staff).status_code == 200
    task = client.post(f"/shipments/{sid}/tasks", json={"title": "Task lifecycle", "assignee": "Nguyễn Thu Hà", "due": (datetime.now() + timedelta(days=2)).strftime("%d/%m/%Y")}, headers=staff)
    assert task.status_code == 201
    task_id = task.json()["id"]
    pay = client.post(f"/shipments/{sid}/payments", json={"amount": 500000, "method": "Chuyển khoản", "ref": "LC1"}, headers={**staff, "Idempotency-Key": "lc-pay-1"})
    assert pay.status_code == 201
    ap = client.post(f"/shipments/{sid}/approvals", json={"title": "Duyệt lifecycle", "level": 2}, headers=staff).json()
    assert client.patch(f"/shipments/{sid}/approvals/{ap['id']}", json={"status": "approved", "expectedLevel": 1}, headers=admin).status_code == 200
    assert client.patch(f"/shipments/{sid}/approvals/{ap['id']}", json={"status": "approved", "expectedLevel": 2}, headers=manager).json()["status"] == "approved"
    up = client.post(f"/shipments/{sid}/documents", files={"file": ("lifecycle.txt", b"lifecycle doc", "text/plain")}, headers=staff)
    assert up.status_code == 201
    doc_id = up.json()["id"]
    pod = client.post(
        f"/shipments/{sid}/documents",
        files={"file": ("lifecycle-pod.txt", b"POD: receiver Nguyen Van A, container MRSU6859427, Delivery Date: 30/12/2026, signed OK", "text/plain")},
        data={"category": "pod"},
        headers=staff,
    )
    assert pod.status_code == 201 and pod.json()["category"] == "pod", pod.text
    ver = client.post(
        f"/shipments/{sid}/documents/{pod.json()['id']}/verify-pod",
        json={"signerName": "Nguyễn Văn Nhận", "signedAt": "30/12/2026"},
        headers=staff,
    )
    assert ver.status_code == 200 and ver.json()["podVerified"] is True, ver.text
    rem = client.post(f"/shipments/{sid}/deadlines/remind", json={"key": f"task:{task_id}"}, headers=admin)
    assert rem.status_code == 200 and rem.json()["recipient"]["username"] == "user"

    # Đi đủ các chặng còn lại tới closed
    for stage in ["docs", "customs", "transit", "delivered", "billed", "closed"]:
        r = client.patch(f"/shipments/{sid}", json={"stage": stage}, headers=staff)
        assert r.status_code == 200, (stage, r.text)
    assert client.patch(f"/shipments/{sid}", json={"stage": "closed"}, headers=staff).status_code == 409  # đã closed, không tự chuyển
    assert client.post(f"/shipments/{sid}/payments", json={"amount": 1, "method": "Tiền mặt", "ref": ""}, headers=staff).status_code == 409
    assert client.post(f"/shipments/{sid}/tasks", json={"title": "x"}, headers=staff).status_code == 409
    assert client.delete(f"/shipments/{sid}/documents/{doc_id}", headers=staff).status_code == 409
    assert client.post(f"/shipments/{sid}/documents/{doc_id}/ocr", headers=staff).status_code == 409
    # reopen admin có lý do → tiếp tục sửa được; staff không được reopen
    assert client.post(f"/shipments/{sid}/reopen", json={"reason": "Khách bổ sung hồ sơ"}, headers=staff).status_code == 403
    reopened = client.post(f"/shipments/{sid}/reopen", json={"reason": "Khách bổ sung hồ sơ", "stage": "billed"}, headers=admin)
    assert reopened.status_code == 200 and reopened.json()["stage"] == "billed"
    assert client.post(f"/shipments/{sid}/payments", json={"amount": 200000, "method": "Tiền mặt", "ref": "LC2"}, headers=staff).status_code == 201
    # xoá mềm → ẩn khỏi scope; restore → quay lại; cuối cùng xoá
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204
    assert client.get(f"/shipments/{sid}", headers=staff).status_code == 404
    assert client.get(f"/shipments/{sid}", headers=admin).status_code == 404
    restored = client.post(f"/shipments/{sid}/restore", headers=admin)
    assert restored.status_code == 200 and restored.json()["deletedAt"] is None
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204
