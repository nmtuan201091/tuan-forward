def test_public_portal_links_shipment_and_quote(client, admin, staff):
    assert client.post("/public-links", json={"kind": "shipment", "targetId": "SHP-261204"}).status_code == 401
    created = client.post("/public-links", json={"kind": "shipment", "targetId": "SHP-261204", "expiresHours": 24}, headers=staff)
    assert created.status_code == 201, created.text
    token = created.json()["token"]
    assert created.json()["url"] == f"/portal/{token}"
    portal = client.get(f"/public/portal/{token}")
    assert portal.status_code == 200, portal.text
    data = portal.json()
    assert data["kind"] == "shipment" and data["shipment"]["id"] == "SHP-261204"
    assert "origin" in data["shipment"] and "documents" in data["shipment"]
    assert "invoiceAmount" not in data["shipment"] and "payments" not in data["shipment"]
    # quote link
    quote = client.post("/quotes", json={"customer": "Khách Portal", "salesName": "Admin", "salesInitials": "ADM", "incoterm": "FOB", "mode": "FCL", "origin": "Việt Nam", "destination": "Singapore", "validUntil": "31/12/2027", "lines": [{"segment": "freight", "description": "Ocean freight", "qty": 1, "unit": "Cont", "currency": "VND", "unitPrice": 1000000}]}, headers=staff).json()
    qlink = client.post("/public-links", json={"kind": "quote", "targetId": quote["id"]}, headers=staff)
    assert qlink.status_code == 201
    qp = client.get(f"/public/portal/{qlink.json()['token']}")
    assert qp.status_code == 200 and qp.json()["quote"]["id"] == quote["id"] and qp.json()["quote"]["totalVnd"] == quote["totalVnd"]
    # invalid token / target / auth
    assert client.get("/public/portal/khong-hop-le").status_code == 404
    assert client.post("/public-links", json={"kind": "shipment", "targetId": "SHP-999999"}, headers=staff).status_code == 404
