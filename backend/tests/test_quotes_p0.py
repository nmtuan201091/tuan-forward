BASE = {
    "customer": "Khách Quote P0", "salesName": "Nguyễn Thu Hà", "salesInitials": "NTH", "incoterm": "CIF",
    "mode": "FCL", "origin": "Trung Quốc", "originPortCode": "CNSHA", "destination": "Việt Nam", "destinationPortCode": "VNHPH",
    "carrier": "Maersk", "etd": "20/01/2027", "transitTime": "7 ngày", "schedule": "Thứ 3", "freeTime": "7 ngày",
    "paymentTerms": "Net 30", "validUntil": "31/12/2027", "currency": "VND",
    "discountType": "percent", "discountValue": 10, "vatRate": 8, "vatScope": "all",
    "lines": [
        {"segment": "origin", "description": "THC", "qty": 1, "unit": "Cont", "currency": "VND", "unitPrice": 500000, "responsibility": "seller"},
        {"segment": "freight", "description": "Ocean freight", "qty": 1, "unit": "Cont", "currency": "USD", "unitPrice": 100, "responsibility": "seller"},
        {"segment": "destination", "description": "Insurance", "qty": 1, "unit": "shipment", "currency": "USD", "unitPrice": 10, "responsibility": "seller"},
    ],
}


def test_quote_create_totals_versions_and_route_docs(client, admin, staff):
    r = client.post("/quotes", json=BASE, headers=staff)
    assert r.status_code == 201, r.text
    q = r.json()
    assert q["id"].startswith("QT-") and q["salesInitials"] == "NTH" and q["status"] == "draft" and q["version"] == 1
    # 500k + 100*25500 + 10*25500 = 3,305,000; discount 10% = 330,500; after=2,974,500; VAT 8%=237,960; total=3,212,460
    assert q["subtotalByCurrency"]["VND"] == 500000
    assert q["subtotalByCurrency"]["USD"] == 110
    assert q["subtotalVnd"] == 3305000
    assert q["discountAmountVnd"] == 330500
    assert q["vatAmountVnd"] == 237960
    assert q["totalVnd"] == 3212460
    assert q["incotermMatrix"]["incoterm"] == "CIF" and q["incotermMatrix"]["insurance"] == "seller"
    assert len(q["lines"]) == 3 and q["lines"][0]["amount"] == 500000
    qid = q["id"]
    # versions
    versions = client.get(f"/quotes/{qid}/versions", headers=staff)
    assert versions.status_code == 200 and len(versions.json()) == 1
    # route doc suggestion from quote route: China -> Vietnam => Form E
    sug = client.get(f"/quotes/{qid}/document-suggestions", headers=staff).json()
    codes = {x["code"] for x in sug["suggested"]}
    assert "CO_FORM_E" in codes
    # update with expected version + change VAT/discount & lines
    upd = client.patch(f"/quotes/{qid}", json={"expectedVersion": 1, "vatRate": 0, "discountValue": 0, "lines": BASE["lines"][:2]}, headers=staff)
    assert upd.status_code == 200, upd.text
    u = upd.json()
    assert u["version"] == 2 and u["totalVnd"] == 3050000 and len(u["lines"]) == 2
    assert len(client.get(f"/quotes/{qid}/versions", headers=staff).json()) == 2
    stale = client.patch(f"/quotes/{qid}", json={"expectedVersion": 1, "customer": "X"}, headers=staff)
    assert stale.status_code == 409
    # duplicate
    dup = client.post(f"/quotes/{qid}/duplicate", headers=staff)
    assert dup.status_code == 201 and dup.json()["id"] != qid and dup.json()["status"] == "draft" and dup.json()["version"] == 1
    # send
    sent = client.post(f"/quotes/{qid}/send", headers=staff)
    assert sent.status_code == 200 and sent.json()["status"] == "sent"
    # staff cannot delete another salesperson's quote; admin can
    other = client.post("/quotes", json={**BASE, "customer": "Khách Admin", "salesName": "Admin", "salesInitials": "ADM"}, headers=admin).json()
    assert client.get(f"/quotes/{other['id']}", headers=staff).status_code == 404
    assert client.delete(f"/quotes/{other['id']}", headers=staff).status_code == 404
    assert client.delete(f"/quotes/{other['id']}", headers=admin).status_code == 204
    # invalid validation
    assert client.post("/quotes", json={**BASE, "incoterm": "BAD"}, headers=staff).status_code == 422
    assert client.post("/quotes", json={**BASE, "validUntil": "31/02/2027"}, headers=staff).status_code == 422
    assert client.post("/quotes", json={**BASE, "customer": ""}, headers=staff).status_code == 422


def test_fx_rates_list_and_update(client, admin, staff):
    rates = client.get("/fx-rates", headers=staff)
    assert rates.status_code == 200
    codes = {r["code"] for r in rates.json()}
    assert {"VND", "USD", "CNY", "THB"} <= codes
    assert client.patch("/fx-rates/USD", json={"rateToVnd": 25600}, headers=staff).status_code == 403
    upd = client.patch("/fx-rates/USD", json={"rateToVnd": 25600}, headers=admin)
    assert upd.status_code == 200 and upd.json()["rateToVnd"] == 25600


def test_quote_expiry_workflow_and_email(client, admin, staff, monkeypatch):
    from datetime import datetime, timedelta
    from app import gmail

    tomorrow = (datetime.now() + timedelta(days=1)).strftime("%d/%m/%Y")
    yesterday = (datetime.now() - timedelta(days=1)).strftime("%d/%m/%Y")
    q1 = client.post("/quotes", json={**BASE, "customer": "Khách sắp hết hạn", "validUntil": tomorrow}, headers=staff).json()
    q2 = client.post("/quotes", json={**BASE, "customer": "Khách quá hạn", "validUntil": yesterday}, headers=staff).json()
    assert client.post(f"/quotes/{q2['id']}/send", headers=staff).status_code == 200
    run = client.post("/workflows/lwf-quote-expiring/run", json={"shipmentId": "SHP-261204"}, headers=admin)
    assert run.status_code == 200, run.text
    steps = run.json()["run"]["steps"]
    step = next(s for s in steps if s["action"] == "scan_quote_expiring")
    assert step["status"] == "success" and step["detail"]["count"] >= 1
    assert client.get(f"/quotes/{q2['id']}", headers=staff).json()["status"] == "expired"
    assert any(s["action"] == "notify" and "Báo giá sắp hết hạn" in (s.get("title") or s.get("detail") or "") for s in steps) or any("Báo giá sắp hết hạn" in str(s) for s in steps)

    captured = {}
    monkeypatch.setattr(gmail, "resolve_send_provider", lambda requested=None: "gmail")
    monkeypatch.setattr(gmail, "_ensure_allowed_for_live", lambda: None)
    def fake_send(to, subject, body, cc=""):
        captured.update({"to": to, "subject": subject, "body": body})
        return {"status": "sent", "message_id": "test-msg"}
    monkeypatch.setattr(gmail, "send_email", fake_send)
    resp = client.post(f"/quotes/{q1['id']}/email", json={"to": "khach@example.com", "subject": "Báo giá test", "message": "Nội dung"}, headers=staff)
    assert resp.status_code == 200, resp.text
    assert captured["to"] == "khach@example.com" and captured["subject"] == "Báo giá test"
    assert client.post(f"/quotes/{q1['id']}/email", json={}, headers=staff).status_code == 422
