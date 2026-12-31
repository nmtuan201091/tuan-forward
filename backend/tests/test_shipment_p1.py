from pathlib import Path


def _payload(**over):
    data = {
        "opsId": "ops-export",
        "customer": "Khách P1 Kiểm thử",
        "route": "Hải Phòng → Los Angeles",
        "mode": "FCL 1×40'HC",
        "service": "FCL export",
        "incoterm": "FOB",
        "etd": "20/12/2026",
        "eta": "20/01/2027",
        "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng P1",
        "hsCode": "8544.42.00",
        "cartons": 5,
        "grossKg": 500,
        "cbm": 3.2,
        "note": "P1",
        "stage": "new",
    }
    data.update(over)
    return data


def _create(client, staff, **over):
    r = client.post("/shipments", json=_payload(**over), headers=staff)
    assert r.status_code == 201, r.text
    return r.json()


def _advance_to_closed(client, staff, sid):
    for stage in ["booking", "docs", "customs", "transit"]:
        r = client.patch(f"/shipments/{sid}", json={"stage": stage}, headers=staff)
        assert r.status_code == 200, (stage, r.text)
    pod = client.post(
        f"/shipments/{sid}/documents",
        files={"file": ("p1-pod.txt", b"POD: receiver Nguyen Van A, container MRSU6859427, Delivery Date: 30/12/2026, signed OK", "text/plain")},
        data={"category": "pod"},
        headers=staff,
    )
    assert pod.status_code == 201, pod.text
    ver = client.post(
        f"/shipments/{sid}/documents/{pod.json()['id']}/verify-pod",
        json={"signerName": "Nguyễn Văn Nhận", "signedAt": "30/12/2026"},
        headers=staff,
    )
    assert ver.status_code == 200 and ver.json()["podVerified"] is True, ver.text
    for stage in ["delivered", "billed", "closed"]:
        r = client.patch(f"/shipments/{sid}", json={"stage": stage}, headers=staff)
        assert r.status_code == 200, (stage, r.text)


def test_stage_state_machine_new_only_adjacent_and_reopen(client, admin, staff):
    assert client.post("/shipments", json=_payload(stage="booking"), headers=staff).status_code == 422
    ship = _create(client, staff)
    sid = ship["id"]
    assert ship["stage"] == "new"
    # nhảy chặng/backward bị chặn
    skip = client.patch(f"/shipments/{sid}", json={"stage": "docs"}, headers=staff)
    assert skip.status_code == 422 and "kế tiếp" in skip.json()["detail"]
    ok = client.patch(f"/shipments/{sid}", json={"stage": "booking"}, headers=staff)
    assert ok.status_code == 200 and ok.json()["stage"] == "booking"
    backward = client.patch(f"/shipments/{sid}", json={"stage": "new"}, headers=staff)
    assert backward.status_code == 422
    # đi tiếp booking→docs→customs→transit, cần POD hợp lệ trước delivered
    for stage in ["docs", "customs", "transit"]:
        r = client.patch(f"/shipments/{sid}", json={"stage": stage}, headers=staff)
        assert r.status_code == 200, (stage, r.text)
    pod = client.post(
        f"/shipments/{sid}/documents",
        files={"file": ("state-pod.txt", b"POD: receiver Nguyen Van A, container MRSU6859427, Delivery Date: 30/12/2026, signed OK", "text/plain")},
        data={"category": "pod"},
        headers=staff,
    )
    assert pod.status_code == 201, pod.text
    ver = client.post(
        f"/shipments/{sid}/documents/{pod.json()['id']}/verify-pod",
        json={"signerName": "Nguyễn Văn Nhận", "signedAt": "30/12/2026"},
        headers=staff,
    )
    assert ver.status_code == 200 and ver.json()["podVerified"] is True, ver.text
    for stage in ["delivered", "billed", "closed"]:
        r = client.patch(f"/shipments/{sid}", json={"stage": stage}, headers=staff)
        assert r.status_code == 200, (stage, r.text)
    # lô closed: mọi PATCH bị chặn, kể cả đổi stage
    closed_patch = client.patch(f"/shipments/{sid}", json={"customer": "Sửa lô đóng"}, headers=admin)
    assert closed_patch.status_code == 409 and "đã đóng" in closed_patch.json()["detail"].lower()
    # chỉ admin mở lại, bắt buộc lý do
    assert client.post(f"/shipments/{sid}/reopen", json={"reason": "Mở lại kiểm tra", "stage": "billed"}, headers=staff).status_code == 403
    assert client.post(f"/shipments/{sid}/reopen", json={"reason": "abc", "stage": "billed"}, headers=admin).status_code == 422
    assert client.post(f"/shipments/{sid}/reopen", json={"reason": "Lý do hợp lệ", "stage": "closed"}, headers=admin).status_code == 422
    reopened = client.post(f"/shipments/{sid}/reopen", json={"reason": "Khách bổ sung chứng từ", "stage": "billed"}, headers=admin)
    assert reopened.status_code == 200, reopened.text
    assert reopened.json()["stage"] == "billed"
    again = client.post(f"/shipments/{sid}/reopen", json={"reason": "Mở lại lần nữa", "stage": "billed"}, headers=admin)
    assert again.status_code == 409
    history = client.get(f"/shipments/{sid}", headers=admin).json()["history"]
    assert any(h["action"] == "Mở lại lô hàng" and h["detail"].get("reason") == "Khách bổ sung chứng từ" for h in history)
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204


def test_shipment_business_write_fields_booking_quote_customs_invoice(client, admin, staff):
    ship = _create(client, staff)
    sid = ship["id"]
    r = client.patch(
        f"/shipments/{sid}",
        json={
            "bookingNo": "BK-2612-001",
            "carrier": "MAEU",
            "vessel": "MAERSK TEST",
            "voyage": "012E",
            "quoteStatus": "sent",
            "quoteItems": [
                {"desc": "Ocean freight", "qty": 2, "unit": "40HC", "unitPrice": 50000000},
                {"desc": "THC", "qty": 1, "unit": "Cont", "unitPrice": 2500000},
            ],
            "customsStatus": "processing",
            "customsDecl": "TD-2612-0001",
            "invoiceNo": "INV-2612-001",
            "invoiceAmount": 102500000,
        },
        headers=staff,
    )
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["bookingNo"] == "BK-2612-001" and d["carrier"] == "MAEU"
    assert d["vessel"] == "MAERSK TEST" and d["voyage"] == "012E"
    assert d["quoteStatus"] == "sent" and len(d["quoteItems"]) == 2
    assert d["quoteAmount"] == 102500000.0
    assert d["customsStatus"] == "processing" and d["customsDecl"] == "TD-2612-0001"
    assert d["invoiceNo"] == "INV-2612-001" and d["invoiceAmount"] == 102500000.0
    # đọc lại từ DB/detail
    saved = client.get(f"/shipments/{sid}", headers=staff).json()
    assert saved["quoteAmount"] == 102500000.0 and saved["invoiceNo"] == "INV-2612-001"
    # field lạ bị từ chối (extra=forbid)
    assert client.patch(f"/shipments/{sid}", json={"khongHopLe": 1}, headers=staff).status_code == 422
    assert client.patch(f"/shipments/{sid}", json={"invoiceAmount": -1}, headers=staff).status_code == 422
    # xoá báo giá (đưa items rỗng) → quoteAmount 0
    r0 = client.patch(f"/shipments/{sid}", json={"quoteItems": []}, headers=staff)
    assert r0.status_code == 200 and r0.json()["quoteAmount"] == 0.0
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204


def test_closed_locks_all_child_mutations_and_deleted_blocks_children(client, admin, staff):
    from app import models
    from app.database import SessionLocal

    ship = _create(client, staff)
    sid = ship["id"]
    task = client.post(f"/shipments/{sid}/tasks", json={"title": "Task trước đóng", "assignee": "Nguyễn Thu Hà", "due": "31/12/2026"}, headers=staff).json()
    approval = client.post(f"/shipments/{sid}/approvals", json={"title": "Duyệt trước đóng", "level": 1}, headers=staff).json()
    payment = client.post(f"/shipments/{sid}/payments", json={"amount": 1000000, "method": "Chuyển khoản", "ref": "P1"}, headers=staff)
    assert payment.status_code == 201
    up = client.post(
        f"/shipments/{sid}/documents",
        files={"file": ("p1.txt", b"P1 document", "text/plain")},
        headers=staff,
    )
    assert up.status_code == 201, up.text
    doc_id = up.json()["id"]
    _advance_to_closed(client, staff, sid)

    # lô closed: chặn mọi thao tác con
    assert client.post(f"/shipments/{sid}/payments", json={"amount": 1, "method": "Tiền mặt", "ref": ""}, headers=staff).status_code == 409
    assert client.post(f"/shipments/{sid}/tasks", json={"title": "Task đóng", "due": "31/12/2026"}, headers=staff).status_code == 409
    assert client.patch(f"/shipments/{sid}/tasks/{task['id']}", json={"done": True}, headers=staff).status_code == 409
    assert client.delete(f"/shipments/{sid}/tasks/{task['id']}", headers=admin).status_code == 409
    assert client.post(f"/shipments/{sid}/approvals", json={"title": "Duyệt đóng", "level": 1}, headers=staff).status_code == 409
    assert client.patch(f"/shipments/{sid}/approvals/{approval['id']}", json={"status": "approved"}, headers=admin).status_code == 409
    assert client.post(f"/shipments/{sid}/documents", files={"file": ("p1b.txt", b"x", "text/plain")}, headers=staff).status_code == 409
    assert client.post(f"/shipments/{sid}/documents/{doc_id}/ocr", headers=staff).status_code == 409
    assert client.delete(f"/shipments/{sid}/documents/{doc_id}", headers=staff).status_code == 409
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204

    # Lô khác: task/tài liệu/approval không thể sửa khi lô cha đã xoá mềm (lô ở thùng rác)
    ship2 = _create(client, staff)
    sid2 = ship2["id"]
    task2 = client.post(f"/shipments/{sid2}/tasks", json={"title": "Task trước xoá", "assignee": "Nguyễn Thu Hà", "due": "31/12/2026"}, headers=staff).json()
    approval2 = client.post(f"/shipments/{sid2}/approvals", json={"title": "Duyệt trước xoá", "level": 1}, headers=staff).json()
    up2 = client.post(f"/shipments/{sid2}/documents", files={"file": ("p1c.txt", b"P1 deleted", "text/plain")}, headers=staff)
    assert up2.status_code == 201
    doc2 = up2.json()["id"]
    assert client.delete(f"/shipments/{sid2}", headers=admin).status_code == 204
    assert client.patch(f"/shipments/{sid2}/tasks/{task2['id']}", json={"done": True}, headers=staff).status_code == 404
    assert client.delete(f"/shipments/{sid2}/tasks/{task2['id']}", headers=staff).status_code == 404
    assert client.patch(f"/shipments/{sid2}/approvals/{approval2['id']}", json={"status": "approved"}, headers=admin).status_code == 404
    assert client.patch(f"/shipments/{sid2}/approvals/{approval2['id']}", json={"status": "withdrawn"}, headers=staff).status_code == 404
    assert client.post(f"/shipments/{sid2}/payments", json={"amount": 1, "method": "Tiền mặt", "ref": ""}, headers=staff).status_code == 404
    assert client.post(f"/shipments/{sid2}/documents/{doc2}/ocr", headers=staff).status_code == 404
    assert client.delete(f"/shipments/{sid2}/documents/{doc2}", headers=staff).status_code == 404
    # restore rồi dọn sạch
    assert client.post(f"/shipments/{sid2}/restore", headers=admin).status_code == 200
    assert client.delete(f"/shipments/{sid2}/documents/{doc2}", headers=admin).status_code == 204
    assert client.patch(f"/shipments/{sid2}/tasks/{task2['id']}", json={"done": True}, headers=admin).status_code == 200
    assert client.delete(f"/shipments/{sid2}", headers=admin).status_code == 204
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 404  # đã xoá ở trên


def test_cutoff_create_and_separate_cfs_si_flags(client, admin, staff):
    ship = _create(client, staff)
    sid = ship["id"]
    bad = client.post(f"/shipments/{sid}/cutoffs", json={"cfs_cutoff": "31/02/2026 12:00"}, headers=staff)
    assert bad.status_code == 422
    empty = client.post(f"/shipments/{sid}/cutoffs", json={"mode": "FCL"}, headers=staff)
    assert empty.status_code == 422
    created = client.post(
        f"/shipments/{sid}/cutoffs",
        json={"mode": "FCL 2×40'HC", "cfs_cutoff": "05/01/2027 12:00", "si_cutoff": "05/01/2027 16:00", "docsNote": "Thiếu C/O"},
        headers=staff,
    )
    assert created.status_code == 201, created.text
    c = created.json()
    cid = c["id"]
    assert c["shipmentId"] == sid and c["opsId"] == "ops-export" and c["customer"] == ship["customer"]
    assert c["cfsDone"] is False and c["siDone"] is False and c["docsUpdated"] is False
    dup = client.post(f"/shipments/{sid}/cutoffs", json={"cfs_cutoff": "06/01/2027 12:00"}, headers=staff)
    assert dup.status_code == 409
    # từng mốc độc lập
    p1 = client.patch(f"/cutoffs/{cid}", json={"cfsDone": True}, headers=staff)
    assert p1.status_code == 200, p1.text
    b1 = p1.json()
    assert b1["cfsDone"] is True and b1["siDone"] is False and b1["docsUpdated"] is False
    p2 = client.patch(f"/cutoffs/{cid}", json={"siDone": True}, headers=staff)
    assert p2.status_code == 200
    b2 = p2.json()
    assert b2["cfsDone"] is True and b2["siDone"] is True and b2["docsUpdated"] is True
    # legacy docsUpdated=false tác động cả hai nếu không gửi cờ riêng
    p3 = client.patch(f"/cutoffs/{cid}", json={"docsUpdated": False}, headers=staff)
    assert p3.status_code == 200
    b3 = p3.json()
    assert b3["cfsDone"] is False and b3["siDone"] is False and b3["docsUpdated"] is False
    # chỉ admin/staff cùng scope được đổi; user khác mảng không thấy
    assert client.patch(f"/cutoffs/{cid}", json={"cfsDone": True}, headers=staff).status_code == 200
    # seed cut-05 giờ trỏ tới lô tồn tại
    all_cut = client.get("/cutoffs", headers=admin).json()
    c5 = next(x for x in all_cut if x["id"] == "cut-05")
    assert c5["shipmentId"] != "IMP-261202"
    assert client.get(f"/shipments/{c5['shipmentId']}", headers=admin).status_code == 200
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204


def test_approval_policy_self_dual_and_expected_level(client, admin, staff):
    # staff tạo lô + yêu cầu duyệt 2 cấp
    ship = _create(client, staff)
    sid = ship["id"]
    ap = client.post(f"/shipments/{sid}/approvals", json={"title": "Duyệt 2 cấp P1", "level": 2}, headers=staff)
    assert ap.status_code == 201
    aid = ap.json()["id"]
    # staff không được duyệt; requester admin không được tự duyệt
    assert client.patch(f"/shipments/{sid}/approvals/{aid}", json={"status": "approved"}, headers=staff).status_code == 403
    own = client.post(f"/shipments/{sid}/approvals", json={"title": "Admin tự tạo", "level": 1}, headers=admin).json()
    self_deny = client.patch(f"/shipments/{sid}/approvals/{own['id']}", json={"status": "approved"}, headers=admin)
    assert self_deny.status_code == 403 and "chính mình" in self_deny.json()["detail"]
    # admin duyệt cấp 1; cùng admin không được duyệt cấp 2
    first = client.patch(f"/shipments/{sid}/approvals/{aid}", json={"status": "approved", "expectedLevel": 1}, headers=admin)
    assert first.status_code == 200 and first.json()["approvedLevel"] == 1
    same = client.patch(f"/shipments/{sid}/approvals/{aid}", json={"status": "approved", "expectedLevel": 2}, headers=admin)
    assert same.status_code == 403 and "khác người đã duyệt" in same.json()["detail"]
    # expectedLevel sai -> 409
    stale = client.patch(f"/shipments/{sid}/approvals/{aid}", json={"status": "approved", "expectedLevel": 1}, headers=admin)
    assert stale.status_code == 409
    # manager (admin thứ 2) duyệt cấp 2 thành công, decision lưu identity người duyệt
    mgr_token = client.post("/auth/login", json={"username": "manager", "password": "123456"}).json()["token"]
    manager = {"Authorization": f"Bearer {mgr_token}"}
    second = client.patch(f"/shipments/{sid}/approvals/{aid}", json={"status": "approved", "expectedLevel": 2}, headers=manager)
    assert second.status_code == 200, second.text
    body = second.json()
    assert body["status"] == "approved" and body["approvedLevel"] == 2 and len(body["decisions"]) == 2
    assert body["decisions"][0]["by"] == "Trần Minh Quân" and body["decisions"][1]["by"] == "Hoàng Quản Lý"
    assert body["decisions"][1].get("level") == 2
    # manager duyệt yêu cầu do admin tạo (không tự duyệt)
    assert client.patch(f"/shipments/{sid}/approvals/{own['id']}", json={"status": "approved"}, headers=manager).status_code == 200
    # chỉ requester/staff khác không được thu hồi; người yêu cầu được thu hồi
    ap2 = client.post(f"/shipments/{sid}/approvals", json={"title": "Thu hồi P1", "level": 1}, headers=staff).json()
    assert client.patch(f"/shipments/{sid}/approvals/{ap2['id']}", json={"status": "withdrawn"}, headers=admin).status_code == 200
    ap3 = client.post(f"/shipments/{sid}/approvals", json={"title": "Thu hồi", "level": 1}, headers=staff).json()
    assert client.patch(f"/shipments/{sid}/approvals/{ap3['id']}", json={"status": "withdrawn"}, headers=staff).status_code == 200
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204


def test_payment_idempotency_atomic_claim_and_overpay(client, admin, staff):
    from app import idempotency, models
    from app.database import SessionLocal

    ship = _create(client, staff)
    sid = ship["id"]
    # đặt invoice 1.000.000
    assert client.patch(f"/shipments/{sid}", json={"invoiceNo": "INV-P1-IDEM", "invoiceAmount": 1000000}, headers=staff).status_code == 200
    path = f"/shipments/{sid}/payments"
    k = "p1-pay-idem-atomic"
    headers = {**staff, "Idempotency-Key": k}
    p1 = client.post(path, json={"amount": 600000, "method": "Chuyển khoản", "ref": "R1"}, headers=headers)
    assert p1.status_code == 201, p1.text
    pay_id = p1.json()["id"]
    replay = client.post(path, json={"amount": 600000, "method": "Chuyển khoản", "ref": "R1"}, headers=headers)
    assert replay.status_code == 201 and replay.json()["id"] == pay_id
    conflict = client.post(path, json={"amount": 1, "method": "Chuyển khoản", "ref": "R1"}, headers=headers)
    assert conflict.status_code == 409
    other_user = client.post(path, json={"amount": 600000, "method": "Chuyển khoản", "ref": "R1"}, headers={**admin, "Idempotency-Key": k})
    assert other_user.status_code == 409
    # overpay bị chặn và transaction không tạo payment
    over = client.post(path, json={"amount": 500000, "method": "Tiền mặt", "ref": "OVER"}, headers=staff)
    assert over.status_code == 422 and "vượt quá" in over.json()["detail"]
    detail = client.get(f"/shipments/{sid}", headers=staff).json()
    assert detail["paidAmount"] == 600000 and len(detail["payments"]) == 1
    # trả đủ còn lại OK
    assert client.post(path, json={"amount": 400000, "method": "Tiền mặt", "ref": "R2"}, headers=staff).status_code == 201
    assert client.get(f"/shipments/{sid}", headers=staff).json()["paidAmount"] == 1000000

    # row IdempotencyKey đang xử lý (response rỗng) → request thứ 2 bị 409, không side effect
    payload = {"amount": 1000.0, "method": "Tiền mặt", "ref": "INPROG", "date": None}
    # payload model_dump(mode=json) của PaymentCreate: amount, method, ref, date
    key_inprog = "p1-in-progress-key"
    with SessionLocal() as db:
        db.add(models.IdempotencyKey(
            key=key_inprog, user_id="usr-002", method="POST", path=path,
            request_hash=idempotency.request_hash(payload), status_code=0, response={},
            created_at="30/12/2026 10:00:00",
        ))
        db.commit()
    r_inprog = client.post(path, json={"amount": 1000, "method": "Tiền mặt", "ref": "INPROG"}, headers={**staff, "Idempotency-Key": key_inprog})
    assert r_inprog.status_code == 409 and "đang được xử lý" in r_inprog.json()["detail"]
    with SessionLocal() as db:
        row = db.get(models.IdempotencyKey, key_inprog)
        if row is not None:
            db.delete(row); db.commit()
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204
