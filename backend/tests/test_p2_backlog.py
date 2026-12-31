def _ship_payload(**over):
    data = {
        "opsId": "ops-export", "customer": "Khách P2 Backlog", "route": "Hải Phòng → Los Angeles",
        "mode": "FCL", "containers": [{"type": "40HC", "quantity": 1}], "service": "FCL", "incoterm": "FOB",
        "origin": "Hải Phòng", "destination": "Los Angeles",
        "etd": "20/12/2026", "eta": "20/01/2027", "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng P2", "hsCode": "8544.42.00", "cartons": 1, "grossKg": 10, "cbm": 1,
        "note": "p2 test", "stage": "new",
    }
    data.update(over)
    return data


def test_real_date_eta_etd_and_null_patch(client, admin, staff):
    assert client.post("/shipments", json=_ship_payload(etd="31/02/2026"), headers=staff).status_code == 422
    assert client.post("/shipments", json=_ship_payload(eta="19/12/2026"), headers=staff).status_code == 422
    ship = client.post("/shipments", json=_ship_payload(), headers=staff).json()
    sid = ship["id"]
    early = client.patch(f"/shipments/{sid}", json={"eta": "19/12/2026"}, headers=staff)
    assert early.status_code == 422 and "ETA" in early.json()["detail"]
    assert client.patch(f"/shipments/{sid}", json={"customer": None}, headers=staff).status_code == 422
    assert client.post(f"/shipments/{sid}/tasks", json={"title": "Task ngày sai", "due": "31/02/2026"}, headers=staff).status_code == 422
    assert client.post(f"/shipments/{sid}/payments", json={"amount": 1, "method": "Tiền mặt", "date": "31/02/2026"}, headers=staff).status_code == 422
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204


def test_debit_note_audit_history_and_reaudit_on_change(client, admin, staff):
    payload = {
        "code": "DN-P2-HISTORY", "vendor": "Maersk Line", "shipment": "SHP-261204", "submittedDate": "31/12/2026",
        "items": [{"feeCode": "OCF", "desc": "Ocean", "unit": "Cont", "qty": 2, "contractRateM": 10, "billedRateM": 12}],
    }
    note = client.post("/debit-notes", json=payload, headers=staff).json()
    nid = note["id"]
    assert client.post(f"/debit-notes/{nid}/reconcile", headers=staff).status_code == 200
    once = client.get("/debit-notes", headers=admin).json()
    n1 = next(x for x in once if x["id"] == nid)
    assert n1["status"] == "audited" and len(n1["auditHistory"]) == 1
    assert n1["auditHistory"][0]["vendor"] == "Maersk Line" and n1["auditHistory"][0]["version"] == 1
    # reconcile lại khi đã audited: idempotent, không thêm history
    assert client.post(f"/debit-notes/{nid}/reconcile", headers=staff).status_code == 200
    n1b = next(x for x in client.get("/debit-notes", headers=admin).json() if x["id"] == nid)
    assert len(n1b["auditHistory"]) == 1
    # đổi vendor sau audit → reset pending_audit
    upd = client.patch(f"/debit-notes/{nid}", json={"vendor": "MSC"}, headers=staff)
    assert upd.status_code == 200 and upd.json()["status"] == "pending_audit"
    # reconcile lại → history có version 2, snapshot vendor mới
    assert client.post(f"/debit-notes/{nid}/reconcile", headers=staff).status_code == 200
    n2 = next(x for x in client.get("/debit-notes", headers=admin).json() if x["id"] == nid)
    assert len(n2["auditHistory"]) == 2
    assert n2["auditHistory"][-1]["vendor"] == "MSC" and n2["auditHistory"][-1]["version"] == 2
    assert client.delete(f"/debit-notes/{nid}", headers=admin).status_code == 204


def test_cutoff_scan_uses_cfs_si_flags_and_due_window(client, admin):
    r = client.post("/workflows/lwf-demdet/run", json={"shipmentId": "SHP-261204"}, headers=admin)
    assert r.status_code == 200, r.text
    step = next(s for s in r.json()["run"]["steps"] if s["action"] == "scan_cutoffs")
    assert step["status"] == "success" and step["detail"]["withinDays"] == 3
    assert step["detail"]["count"] >= 1
