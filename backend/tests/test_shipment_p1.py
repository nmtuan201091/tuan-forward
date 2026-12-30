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
    for stage in ["booking", "docs", "customs", "transit", "delivered", "billed", "closed"]:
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
    # đi tiếp booking→docs→...→closed
    for stage in ["docs", "customs", "transit", "delivered", "billed", "closed"]:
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
