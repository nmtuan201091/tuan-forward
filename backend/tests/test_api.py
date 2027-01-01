def test_health_and_auth(client, admin, staff):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.json()["authMode"] == "dev"

    assert client.get("/operations").status_code == 401
    assert client.get("/operations", headers={"Authorization": "Bearer sai-token"}).status_code == 401

    me_admin = client.get("/me", headers=admin)
    assert me_admin.status_code == 200
    assert me_admin.json()["role"] == "admin"
    assert me_admin.json()["mode"] == "dev"

    me_staff = client.get("/me", headers=staff)
    assert me_staff.status_code == 200
    assert me_staff.json()["role"] == "staff"


def test_operations_and_dashboard_data(client, admin):
    ops = client.get("/operations", headers=admin)
    assert ops.status_code == 200
    data = ops.json()
    assert len(data) == 3
    export = next(o for o in data if o["id"] == "ops-export")
    assert export["otifRate"] == 94.2
    assert len(export["risks"]) == 3
    assert export["activeShipments"] == 42

    assert len(client.get("/operations/ops-export/cutoffs", headers=admin).json()) == 3
    assert len(client.get("/operations/ops-import/cutoffs", headers=admin).json()) == 2
    assert len(client.get("/operations/ops-export/queue", headers=admin).json()) == 3
    assert len(client.get("/operations/ops-export/risks", headers=admin).json()) == 3
    assert client.get("/operations/khong-co", headers=admin).status_code == 404
    assert len(client.get("/stages", headers=admin).json()) == 8


def test_shipments_list_and_crud_with_rbac(client, admin, staff):
    r = client.get("/shipments", headers=staff)
    assert r.status_code == 200
    page = r.json()
    # Staff mặc định được giao ops-export + ops-import (60 lô), không thấy ops-domestic.
    assert page["total"] == 60 and page["page"] == 1 and page["pageSize"] == 30 and page["pages"] == 2
    ships = page["items"]
    assert len(ships) == 30
    assert {"id", "customer", "stage", "invoiceAmount", "bookingNo", "opsId"} <= set(ships[0].keys())

    payload = {
        "opsId": "ops-export",
        "customer": "Khách hàng kiểm thử",
        "route": "Hải Phòng → Los Angeles",
        "mode": "FCL 1×40'HC",
        "service": "FCL export",
        "incoterm": "FOB",
        "etd": "20/12/2026",
        "eta": "20/01/2027",
        "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng mẫu",
        "hsCode": "1234.56.78",
        "cartons": 10,
        "grossKg": 100.5,
        "cbm": 2.5,
        "note": "Tạo từ pytest",
        "stage": "new",
    }
    created = client.post("/shipments", json=payload, headers=staff)
    assert created.status_code == 201, created.text
    new_ship = created.json()
    assert new_ship["id"].startswith("SHP-26")
    assert new_ship["customer"] == "Khách hàng kiểm thử"
    assert new_ship["quoteStatus"] == "draft"
    assert new_ship["createdAt"] == new_ship["updatedAt"]

    fetched = client.get(f"/shipments/{new_ship['id']}", headers=staff)
    assert fetched.status_code == 200
    assert fetched.json()["cbm"] == 2.5

    updated = client.patch(
        f"/shipments/{new_ship['id']}",
        json={"stage": "booking", "customer": "Khách hàng đã sửa"},
        headers=staff,
    )
    assert updated.status_code == 200
    assert updated.json()["stage"] == "booking"
    assert updated.json()["customer"] == "Khách hàng đã sửa"

    # Validate dữ liệu
    bad_date = client.post("/shipments", json={**payload, "etd": "2026-12-20"}, headers=staff)
    assert bad_date.status_code == 422
    bad_stage = client.post("/shipments", json={**payload, "stage": "xyz"}, headers=staff)
    assert bad_stage.status_code == 422
    bad_cartons = client.post("/shipments", json={**payload, "cartons": -1}, headers=staff)
    assert bad_cartons.status_code == 422
    bad_customer = client.post("/shipments", json={**payload, "customer": "A"}, headers=staff)
    assert bad_customer.status_code == 422
    bad_op = client.post("/shipments", json={**payload, "opsId": "ops-khong-co"}, headers=staff)
    assert bad_op.status_code == 404

    # Xoá: staff bị chặn, admin được phép
    assert client.delete(f"/shipments/{new_ship['id']}", headers=staff).status_code == 403
    assert client.delete(f"/shipments/{new_ship['id']}", headers=admin).status_code == 204
    assert client.get(f"/shipments/{new_ship['id']}", headers=staff).status_code == 404


def test_shipments_pagination_filter_sort(client, staff):
    def get(**params):
        return client.get("/shipments", params=params, headers=staff)

    # Mặc định: id desc, page 1, pageSize 30, tổng 60 lô thuộc scope xuất khẩu + nhập khẩu của staff
    d1 = get().json()
    assert d1["page"] == 1 and d1["pageSize"] == 30 and d1["pages"] == 2 and d1["total"] == 60
    assert [s["id"] for s in d1["items"]] == sorted([s["id"] for s in d1["items"]], reverse=True)

    # Phân trang: page 2 không trùng page 1, gộp đủ 60
    d2 = get(page=2, pageSize=30).json()
    assert d2["page"] == 2 and len(d2["items"]) == 30
    ids1 = {s["id"] for s in d1["items"]}
    ids2 = {s["id"] for s in d2["items"]}
    assert ids1.isdisjoint(ids2) and len(ids1 | ids2) == 60

    # Page vượt quá cuối → items rỗng, vẫn giữ total/pages
    d5 = get(page=5, pageSize=30).json()
    assert d5["items"] == [] and d5["total"] == 60 and d5["pages"] == 2

    # Lọc theo mảng + pageSize tối đa
    de = get(opsId="ops-export", pageSize=200).json()
    assert de["total"] == 36 and len(de["items"]) == 36 and de["pages"] == 1
    assert all(s["opsId"] == "ops-export" for s in de["items"])

    # Lọc theo chặng
    dt = get(stage="transit", pageSize=200).json()
    assert dt["total"] > 0 and all(s["stage"] == "transit" for s in dt["items"])

    # Tìm kiếm q (ASCII để tương thích cả SQLite)
    dq = get(q="vinatech", pageSize=200).json()
    assert dq["total"] > 0 and all("vinatech" in s["customer"].lower() for s in dq["items"])

    # Sắp xếp theo số tiền hoá đơn (desc & asc)
    amounts_desc = [s["invoiceAmount"] for s in get(sort="invoiceAmount", order="desc", pageSize=200).json()["items"]]
    assert amounts_desc == sorted(amounts_desc, reverse=True)
    amounts_asc = [s["invoiceAmount"] for s in get(sort="invoiceAmount", order="asc", pageSize=200).json()["items"]]
    assert amounts_asc == sorted(amounts_asc)

    # Sắp xếp theo khách hàng (không phân biệt hoa/thường)
    customers = [s["customer"].lower() for s in get(sort="customer", order="asc", pageSize=200).json()["items"]]
    assert customers == sorted(customers)

    # Sắp xếp ETD dd/mm/yyyy theo thứ tự thời gian (không phải alphabet)
    etds = [s["etd"] for s in get(sort="etd", order="asc", pageSize=200).json()["items"]]

    def date_key(v: str):
        dd, mm, yyyy = v.split("/")
        return (yyyy, mm, dd)

    assert [date_key(e) for e in etds] == sorted(date_key(e) for e in etds)

    # Tham số không hợp lệ → 422
    assert get(sort="khong-co").status_code == 422
    assert get(order="ngang").status_code == 422
    assert get(page=0).status_code == 422
    assert get(pageSize=500).status_code == 422


def test_cutoffs_patch(client, admin, staff):
    r = client.patch("/cutoffs/cut-01", json={"docsUpdated": True}, headers=staff)
    assert r.status_code == 200
    assert r.json()["docsUpdated"] is True
    all_cutoffs = client.get("/cutoffs", headers=admin).json()
    assert len(all_cutoffs) == 5
    assert next(c for c in all_cutoffs if c["id"] == "cut-01")["docsUpdated"] is True
    assert client.patch("/cutoffs/khong-co", json={"docsUpdated": True}, headers=staff).status_code == 404


def test_contacts_crud_and_rbac(client, admin, staff):
    contacts = client.get("/contacts", headers=staff).json()
    assert len(contacts) == 17

    payload = {
        "name": "Công ty Kiểm Thử",
        "group": "customer",
        "contactName": "Nguyễn Văn Test",
        "title": "Trưởng phòng",
        "phone": "0909 000 000",
        "email": "test@example.com",
        "zalo": "0909 000 000",
        "address": "Hải Phòng",
        "tags": ["Khách hàng XK"],
        "notes": "Ghi chú kiểm thử",
        "relatedShipments": ["SHP-261201"],
    }
    created = client.post("/contacts", json=payload, headers=staff)
    assert created.status_code == 201, created.text
    new_contact = created.json()
    assert new_contact["id"].startswith("ct-")
    assert new_contact["email"] == "test@example.com"

    updated = client.patch(
        f"/contacts/{new_contact['id']}", json={"group": "carrier", "tags": ["Hãng tàu"]}, headers=staff
    )
    assert updated.status_code == 200
    assert updated.json()["group"] == "carrier"
    assert updated.json()["tags"] == ["Hãng tàu"]

    assert client.post("/contacts", json={**payload, "email": "sai-email"}, headers=staff).status_code == 422
    assert client.post("/contacts", json={**payload, "group": "khong-co"}, headers=staff).status_code == 422
    assert client.post("/contacts", json={**payload, "name": "A"}, headers=staff).status_code == 422

    assert client.delete(f"/contacts/{new_contact['id']}", headers=staff).status_code == 403
    assert client.delete(f"/contacts/{new_contact['id']}", headers=admin).status_code == 204
    assert len(client.get("/contacts", headers=staff).json()) == 17


def test_carriers_claims_debit_notes_vision(client, admin, staff):
    carriers = client.get("/carriers", headers=staff)
    assert carriers.status_code == 200
    assert len(carriers.json()) >= 13
    assert carriers.json()[0]["aiScore"] >= 0

    claims = client.get("/claims", headers=admin).json()
    assert len(claims) == 4
    staff_claims = client.get("/claims", headers=staff).json()
    assert len(staff_claims) == 2 and all(c.get("shipmentId") for c in staff_claims)
    claim = next(c for c in claims if c["status"] == "in_progress")
    no_reason = client.patch(f"/claims/{claim['id']}", json={"status": "closed"}, headers=admin)
    assert no_reason.status_code == 422
    r = client.patch(f"/claims/{claim['id']}", json={"status": "closed", "reason": "Đã đối soát xong"}, headers=admin)
    assert r.status_code == 200
    assert r.json()["status"] == "closed" and r.json()["version"] == claim["version"] + 1
    assert client.patch(f"/claims/{claim['id']}", json={"status": "in_progress"}, headers=admin).status_code == 409
    assert client.patch(f"/claims/{claim['id']}", json={"status": "xyz"}, headers=admin).status_code == 422

    notes = client.get("/debit-notes", headers=staff).json()
    assert len(notes) == 3
    assert len(notes[0]["items"]) >= 3
    first = notes[0]
    assert first["status"] == "pending_audit"
    rec = client.post(f"/debit-notes/{first['id']}/reconcile", headers=staff)
    assert rec.status_code == 200
    assert rec.json()["note"]["status"] == "audited"
    assert "Đã đối soát" in rec.json()["message"]
    rec2 = client.post(f"/debit-notes/{first['id']}/reconcile", headers=staff)
    assert "trước đó" in rec2.json()["message"]

    feeds = client.get("/vision-feeds", headers=admin).json()
    assert len(feeds) == 3
    assert len(feeds[0]["zones"]) >= 2
    staff_feeds = client.get("/vision-feeds", headers=staff).json()
    assert len(staff_feeds) == 1 and staff_feeds[0]["shipmentId"] == "SHP-261204"


def test_workflows_toggle_rbac_and_run(client, admin, staff):
    wfs = client.get("/workflows", headers=staff).json()
    assert len(wfs) >= 9
    wf = next(w for w in wfs if w["id"] == "lwf-doc-check")
    assert wf["active"] is True
    runs_before = wf["runsToday"]

    assert client.patch(f"/workflows/{wf['id']}", json={"active": False}, headers=staff).status_code == 403
    toggled = client.patch(f"/workflows/{wf['id']}", json={"active": False}, headers=admin)
    assert toggled.status_code == 200
    assert toggled.json()["active"] is False

    # Staff không được chạy workflow đang tắt; admin được chạy thử khi truyền lô
    assert client.post(f"/workflows/{wf['id']}/run", json={"shipmentId": "SHP-261204"}, headers=staff).status_code == 403
    assert client.post(f"/workflows/{wf['id']}/run", json={}, headers=admin).status_code == 422
    ran = client.post(f"/workflows/{wf['id']}/run", json={"shipmentId": "SHP-261204"}, headers=admin)
    assert ran.status_code == 200, ran.text
    assert ran.json()["workflow"]["runsToday"] == runs_before + 1
    assert "Đã chạy thử" in ran.json()["message"]
    assert ran.json()["run"]["status"] == "success"
    # bật lại workflow để các test sau không bị ảnh hưởng
    assert client.patch(f"/workflows/{wf['id']}", json={"active": True}, headers=admin).status_code == 200

    assert client.patch("/workflows/khong-co", json={"active": True}, headers=admin).status_code == 404


def test_soft_delete_trash_restore(client, admin, staff):
    payload = {
        "opsId": "ops-export",
        "customer": "KH Thùng Rác",
        "route": "Hải Phòng → Los Angeles",
        "mode": "FCL 1×40'HC",
        "service": "FCL export",
        "incoterm": "FOB",
        "etd": "20/12/2026",
        "eta": "20/01/2027",
        "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng mẫu",
        "hsCode": "1234.56.78",
        "cartons": 10,
        "grossKg": 100.5,
        "cbm": 2.5,
        "note": "test trash",
        "stage": "new",
    }
    created = client.post("/shipments", json=payload, headers=staff).json()
    sid = created["id"]

    # RBAC: staff không được xoá, admin xoá mềm
    assert client.delete(f"/shipments/{sid}", headers=staff).status_code == 403
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204
    assert client.get("/shipments", params={"q": sid}, headers=staff).json()["total"] == 0
    assert client.get(f"/shipments/{sid}", headers=staff).status_code == 404
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 404  # đã ở thùng rác

    # Thùng rác có lô + deletedAt
    trash = client.get("/trash", headers=staff).json()
    item = next((s for s in trash["shipments"] if s["id"] == sid), None)
    assert item is not None and item["deletedAt"] and item["customer"] == "KH Thùng Rác"

    # Khôi phục: staff 403, admin 200; đã active thì 409
    assert client.post(f"/shipments/{sid}/restore", headers=staff).status_code == 403
    restored = client.post(f"/shipments/{sid}/restore", headers=admin)
    assert restored.status_code == 200 and restored.json()["deletedAt"] is None
    assert client.get(f"/shipments/{sid}", headers=staff).status_code == 200
    assert not any(s["id"] == sid for s in client.get("/trash", headers=admin).json()["shipments"])
    assert client.post(f"/shipments/{sid}/restore", headers=admin).status_code == 409

    logs = client.get("/audit-logs", params={"entityType": "shipment", "entityId": sid}, headers=admin).json()
    actions = [item["action"] for item in logs]
    assert "Xoá lô hàng" in actions and "Khôi phục lô hàng" in actions
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204  # dọn khỏi danh sách

    # Liên hệ: xoá mềm → thùng rác → khôi phục → xoá lại (giữ danh sách 17)
    cpayload = {
        "name": "Liên hệ Thùng Rác",
        "group": "customer",
        "contactName": "A",
        "title": "",
        "phone": "",
        "email": "trash@example.com",
        "zalo": "",
        "address": "",
        "tags": [],
        "notes": "",
        "relatedShipments": [],
    }
    cid = client.post("/contacts", json=cpayload, headers=staff).json()["id"]
    assert client.delete(f"/contacts/{cid}", headers=admin).status_code == 204
    assert all(x["id"] != cid for x in client.get("/contacts", headers=staff).json())
    assert client.patch(f"/contacts/{cid}", json={"group": "carrier"}, headers=staff).status_code == 404
    trash = client.get("/trash", headers=staff).json()
    tc = next((x for x in trash["contacts"] if x["id"] == cid), None)
    assert tc is not None and tc["deletedAt"] and tc["name"] == "Liên hệ Thùng Rác"
    assert client.post(f"/contacts/{cid}/restore", headers=staff).status_code == 403
    rc = client.post(f"/contacts/{cid}/restore", headers=admin)
    assert rc.status_code == 200 and rc.json()["deletedAt"] is None
    assert any(x["id"] == cid for x in client.get("/contacts", headers=staff).json())
    assert client.post(f"/contacts/{cid}/restore", headers=admin).status_code == 409
    assert client.delete(f"/contacts/{cid}", headers=admin).status_code == 204
    assert len(client.get("/contacts", headers=staff).json()) == 17

    logs_c = client.get("/audit-logs", params={"entityType": "contact", "entityId": cid}, headers=admin).json()
    c_actions = [item["action"] for item in logs_c]
    assert "Xoá liên hệ" in c_actions and "Khôi phục liên hệ" in c_actions
