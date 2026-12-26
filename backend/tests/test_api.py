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
    ships = r.json()
    assert len(ships) == 60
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
        "stage": "booking",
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
        json={"stage": "transit", "customer": "Khách hàng đã sửa"},
        headers=staff,
    )
    assert updated.status_code == 200
    assert updated.json()["stage"] == "transit"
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
    assert len(carriers.json()) == 7
    assert carriers.json()[0]["aiScore"] >= 0

    claims = client.get("/claims", headers=staff).json()
    assert len(claims) == 4
    claim = claims[0]
    r = client.patch(f"/claims/{claim['id']}", json={"status": "closed"}, headers=staff)
    assert r.status_code == 200
    assert r.json()["status"] == "closed"
    assert client.patch(f"/claims/{claim['id']}", json={"status": "xyz"}, headers=staff).status_code == 422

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

    feeds = client.get("/vision-feeds", headers=staff).json()
    assert len(feeds) == 3
    assert len(feeds[0]["zones"]) >= 2


def test_workflows_toggle_rbac_and_run(client, admin, staff):
    wfs = client.get("/workflows", headers=staff).json()
    assert len(wfs) == 6
    wf = next(w for w in wfs if w["id"] == "lwf-doc-check")
    assert wf["active"] is True
    runs_before = wf["runsToday"]

    assert client.patch(f"/workflows/{wf['id']}", json={"active": False}, headers=staff).status_code == 403
    toggled = client.patch(f"/workflows/{wf['id']}", json={"active": False}, headers=admin)
    assert toggled.status_code == 200
    assert toggled.json()["active"] is False

    ran = client.post(f"/workflows/{wf['id']}/run", headers=staff)
    assert ran.status_code == 200
    assert ran.json()["workflow"]["runsToday"] == runs_before + 1
    assert "Đã chạy thử" in ran.json()["message"]

    assert client.patch("/workflows/khong-co", json={"active": True}, headers=admin).status_code == 404
