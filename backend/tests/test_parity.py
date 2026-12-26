import io
import time

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa


def test_contacts_csv_export_and_import(client, admin, staff):
    exp = client.get("/contacts/export", headers=staff)
    assert exp.status_code == 200
    assert exp.headers["content-type"].startswith("text/csv")
    assert "attachment" in exp.headers.get("content-disposition", "")
    csv_text = exp.content.decode("utf-8-sig")
    assert csv_text.startswith("id,name,group,contactName,title,phone,email,zalo,address,tags,notes,relatedShipments,updatedAt")
    assert "Công ty Điện tử VinaTech Bắc Ninh" in csv_text
    assert "Khách hàng XK" in csv_text
    assert client.get("/contacts/export").status_code == 401

    # Import: 1 dòng mới, 1 dòng cập nhật theo email, 1 dòng lỗi
    csv_in = (
        "name,group,contactName,title,phone,email,zalo,address,tags,notes,relatedShipments\n"
        "Công ty CSV Mới,customer,Nguyễn CSV,Giám đốc,0909 888 777,csv-new@example.com,,Hà Nội,CSV;Khách hàng,ghi chú CSV,SHP-261201;SHP-261204\n"
        "Công ty Điện tử VinaTech Bắc Ninh — CSV,customer,Đỗ Minh Trí,Trưởng phòng,0900 000 101,xnk@vinatech-demo.vn,,KCN Quế Võ - cập nhật CSV,Khách hàng XK,ghi chú cập nhật,\n"
        ",customer,,,,,,\n"
        "Công ty Email Sai,customer,,, ,khong-phai-email,,,,\n"
    )
    up = client.post(
        "/contacts/import",
        files={"file": ("contacts.csv", ("\ufeff" + csv_in).encode("utf-8"), "text/csv")},
        headers=staff,
    )
    assert up.status_code == 200, up.text
    res = up.json()
    assert res["created"] == 1 and res["updated"] == 1 and res["skipped"] == 2
    assert len(res["errors"]) == 2 and res["errors"][0]["row"] == 4

    contacts = client.get("/contacts", headers=staff).json()
    new_c = next((c for c in contacts if c["email"] == "csv-new@example.com"), None)
    assert new_c is not None and new_c["name"] == "Công ty CSV Mới"
    assert new_c["tags"] == ["CSV", "Khách hàng"] and new_c["relatedShipments"] == ["SHP-261201", "SHP-261204"]
    assert set(new_c["group"] for _ in [0]) == {"customer"}
    updated = next(c for c in contacts if c["email"] == "xnk@vinatech-demo.vn")
    assert updated["name"].endswith("— CSV") and "cập nhật CSV" in updated["address"]

    assert client.post("/contacts/import", files={"file": ("bad.csv", b"foo,bar\n1,2\n", "text/csv")}, headers=staff).status_code == 400
    logs = client.get("/audit-logs", params={"entityType": "contact", "entityId": "import"}, headers=admin).json()
    assert any(log["action"] == "Nhập CSV liên hệ" for log in logs)

    # dọn dữ liệu test khỏi danh sách
    assert client.delete(f"/contacts/{new_c['id']}", headers=admin).status_code == 204
    restored_name = updated["name"].replace(" — CSV", "")
    client.patch(f"/contacts/{updated['id']}", json={"name": restored_name, "address": "KCN Quế Võ, Bắc Ninh", "notes": "Phụ trách lô SHP-261201, IMP-261202; ưu tiên cập nhật khi Roll tàu."}, headers=admin)


def test_rate_cards_crud_and_rbac(client, admin, staff):
    cards = client.get("/rate-cards", headers=staff)
    assert cards.status_code == 200
    data = cards.json()
    assert len(data) == 8
    assert any(c["id"] == "rc-fcl40" for c in data)

    payload = {"mode": "FCL 40'HC test", "kind": "fcl", "unit": "40'HC", "containers": 1, "oceanUnitPrice": 45000000, "thcUnitPrice": 2800000, "cfsUnitPrice": 1200000, "docsFee": 1500000, "effective": "Q1/2027", "note": "Rate test"}
    assert client.post("/rate-cards", json=payload, headers=staff).status_code == 403
    created = client.post("/rate-cards", json=payload, headers=admin)
    assert created.status_code == 201, created.text
    card = created.json()
    assert card["id"].startswith("rc-") and card["mode"] == "FCL 40'HC test"
    assert client.post("/rate-cards", json={**payload, "mode": ""}, headers=admin).status_code == 422
    assert client.post("/rate-cards", json={**payload, "oceanUnitPrice": -1}, headers=admin).status_code == 422

    assert client.patch(f"/rate-cards/{card['id']}", json={"oceanUnitPrice": 47000000}, headers=staff).status_code == 403
    upd = client.patch(f"/rate-cards/{card['id']}", json={"oceanUnitPrice": 47000000, "note": "đã cập nhật"}, headers=admin)
    assert upd.status_code == 200 and upd.json()["oceanUnitPrice"] == 47000000 and upd.json()["note"] == "đã cập nhật"
    assert client.patch("/rate-cards/khong-co", json={"note": "x"}, headers=admin).status_code == 404

    assert client.delete(f"/rate-cards/{card['id']}", headers=staff).status_code == 403
    assert client.delete(f"/rate-cards/{card['id']}", headers=admin).status_code == 204
    assert all(c["id"] != card["id"] for c in client.get("/rate-cards", headers=staff).json())


def test_debit_note_crud_with_computed_totals(client, admin, staff):
    payload = {
        "code": "Debit Note E2E — Test",
        "vendor": "Hãng tàu Test",
        "shipment": "SHP-261201",
        "submittedDate": "20/12/2026",
        "items": [
            {"feeCode": "OCF-40HC", "desc": "Ocean freight", "unit": "Cont", "qty": 4, "contractRateM": 80, "billedRateM": 90, "issue": "cao hơn hợp đồng"},
            {"feeCode": "LOC-CIC", "desc": "CIC", "unit": "Cont", "qty": 4, "contractRateM": 0, "billedRateM": 3.5, "issue": "tính trùng"},
            {"feeCode": "LOC-THC", "desc": "THC", "unit": "Cont", "qty": 4, "contractRateM": 5, "billedRateM": 5, "issue": ""},
        ],
    }
    created = client.post("/debit-notes", json=payload, headers=staff)
    assert created.status_code == 201, created.text
    note = created.json()
    assert note["id"].startswith("DN-2026-")
    # billed = 4*90 + 4*3.5 + 4*5 = 394; verified = 4*80 + 0 + 4*5 = 340; lệch = 54
    assert note["billedAmountM"] == 394 and note["aiVerifiedAmountM"] == 340 and note["discrepancyM"] == 54
    assert note["status"] == "pending_audit" and len(note["items"]) == 3
    assert note["items"][0]["diffM"] == 40 and note["items"][0]["severity"] == "high"
    assert note["items"][1]["diffM"] == 14 and note["items"][1]["severity"] == "high"
    assert note["items"][2]["diffM"] == 0

    # Validate
    assert client.post("/debit-notes", json={**payload, "items": []}, headers=staff).status_code == 422
    assert client.post("/debit-notes", json={**payload, "code": "X"}, headers=staff).status_code == 422
    assert client.post("/debit-notes", json={**payload, "submittedDate": "2026-12-20"}, headers=staff).status_code == 422

    # Đối soát rồi sửa items → reset pending_audit + tính lại
    assert client.post(f"/debit-notes/{note['id']}/reconcile", headers=staff).json()["note"]["status"] == "audited"
    upd = client.patch(
        f"/debit-notes/{note['id']}",
        json={"code": "Debit Note E2E — Đã sửa", "items": [{"feeCode": "OCF-40HC", "desc": "Ocean freight", "qty": 4, "contractRateM": 80, "billedRateM": 85, "unit": "Cont"}]},
        headers=staff,
    )
    assert upd.status_code == 200, upd.text
    u = upd.json()
    assert u["code"] == "Debit Note E2E — Đã sửa" and u["status"] == "pending_audit"
    assert u["billedAmountM"] == 340 and u["aiVerifiedAmountM"] == 320 and u["discrepancyM"] == 20
    assert client.patch("/debit-notes/khong-co", json={"code": "xx"}, headers=staff).status_code == 404

    assert client.delete(f"/debit-notes/{note['id']}", headers=staff).status_code == 403
    assert client.delete(f"/debit-notes/{note['id']}", headers=admin).status_code == 204
    assert all(n["id"] != note["id"] for n in client.get("/debit-notes", headers=staff).json())


def test_notifications_role_filter_mark_read_and_approval_events(client, admin, staff):
    admin_list = client.get("/notifications", headers=admin).json()
    staff_list = client.get("/notifications", headers=staff).json()
    assert len(admin_list) >= 4 and len(staff_list) >= 3
    assert any(n["role"] == "admin" for n in admin_list)
    assert all(n["role"] != "admin" for n in staff_list)  # staff không thấy thông báo riêng của admin

    # Tạo yêu cầu duyệt → sinh thông báo role admin
    before_admin = len(client.get("/notifications", headers=admin).json())
    ap = client.post(
        "/shipments/SHP-261204/approvals",
        json={"title": "Duyệt thông báo test", "level": 1},
        headers=staff,
    ).json()
    after_admin = client.get("/notifications", headers=admin).json()
    assert len(after_admin) == before_admin + 1
    assert any("Yêu cầu duyệt mới" in n["title"] and "Duyệt thông báo test" in n["detail"] for n in after_admin)

    # Admin duyệt → thông báo cho mọi người
    assert client.patch(f"/shipments/SHP-261204/approvals/{ap['id']}", json={"status": "approved", "decisionNote": "ok"}, headers=admin).status_code == 200
    staff_after = client.get("/notifications", headers=staff).json()
    assert any("Yêu cầu đã được duyệt" in n["title"] and "Duyệt thông báo test" in n["detail"] for n in staff_after)

    # Đánh dấu đã đọc 1 thông báo
    unread = next(n for n in staff_after if not n["read"])
    marked = client.patch(f"/notifications/{unread['id']}", json={"read": True}, headers=staff)
    assert marked.status_code == 200 and marked.json()["read"] is True
    # Staff không đánh dấu được thông báo role admin
    admin_only = next(n for n in admin_list if n["role"] == "admin")
    assert client.patch(f"/notifications/{admin_only['id']}", json={"read": True}, headers=staff).status_code == 404

    # Đọc tất cả
    rr = client.post("/notifications/read-all", headers=staff)
    assert rr.status_code == 200 and rr.json()["updated"] >= 1
    assert all(n["read"] for n in client.get("/notifications", headers=staff).json())
    assert client.patch("/notifications/khong-co", json={"read": True}, headers=staff).status_code == 404


def test_document_ocr_simulated_and_rerun(client, staff):
    # Tệp text có nội dung hoá đơn → regex trích được trường thật trong tệp
    invoice_text = (
        "COMMERCIAL INVOICE\nInvoice No: INV-2612-888\nHS Code: 6201.92.00\n"
        "Gross Weight: 7420 kg\nTotal Value: USD 148500\nCartons: 225\n"
    ).encode("utf-8")
    up = client.post(
        "/shipments/SHP-261204/documents",
        files={"file": ("invoice-ocr.txt", invoice_text, "text/plain")},
        headers=staff,
    )
    assert up.status_code == 201, up.text
    doc = up.json()
    assert doc["ocrStatus"] == "done" and 0 < doc["ocrConfidence"] <= 1
    labels = {f["label"]: f["value"] for f in doc["ocrFields"]}
    assert labels["Số hoá đơn"] == "INV-2612-888"
    assert labels["HS Code"] == "6201.92.00"
    assert labels["Trọng lượng gộp"] == "7420 kg"
    assert labels["Tổng giá trị"] == "USD 148500"
    assert labels["Số kiện"] == "225"

    # PDF nhị phân → OCR mô phỏng theo tên tệp, có cảnh báo cần người kiểm tra
    pdf = client.post(
        "/shipments/SHP-261204/documents",
        files={"file": ("Invoice-261204.pdf", b"%PDF-1.4 binary content", "application/pdf")},
        headers=staff,
    )
    assert pdf.status_code == 201
    pdf_doc = pdf.json()
    assert pdf_doc["ocrStatus"] == "done" and pdf_doc["ocrFields"]
    assert any("mô phỏng" in f["value"].lower() or "cần người" in f["value"].lower() for f in pdf_doc["ocrFields"])

    # Chạy lại OCR
    rerun = client.post(f"/shipments/SHP-261204/documents/{doc['id']}/ocr", headers=staff)
    assert rerun.status_code == 200 and rerun.json()["ocrStatus"] == "done"
    assert client.post("/shipments/SHP-261204/documents/khong-co/ocr", headers=staff).status_code == 404

    detail = client.get("/shipments/SHP-261204", headers=staff).json()
    assert any(h["action"] == "Chạy OCR tài liệu" for h in detail["history"])

    # dọn tài liệu
    for d in (doc, pdf_doc):
        assert client.delete(f"/shipments/SHP-261204/documents/{d['id']}", headers=staff).status_code == 204
