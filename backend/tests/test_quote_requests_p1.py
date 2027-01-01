def test_public_quote_request_create_list_update(client, admin, staff):
    payload = {
        "company": "Công ty Public Lead", "contactName": "Nguyễn Lead", "email": "lead@example.com", "phone": "0909 000 111",
        "origin": "Việt Nam", "destination": "Singapore", "mode": "FCL", "incoterm": "FOB", "cargo": "Hàng mẫu", "grossWeight": 100, "cbm": 2, "message": "Cần báo giá gấp",
    }
    created = client.post("/public/quote-requests", json=payload)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["ok"] and body["id"].startswith("RQ-")
    rid = body["id"]
    # danh sách cần đăng nhập
    assert client.get("/quote-requests").status_code == 401
    rows = client.get("/quote-requests", headers=staff)
    assert rows.status_code == 200 and any(r["id"] == rid for r in rows.json())
    # admin có notification lead
    notifs = client.get("/notifications", headers=admin).json()
    assert any(n.get("title") == "Yêu cầu báo giá công khai mới" for n in notifs)
    # cập nhật trạng thái/assigned/notes
    upd = client.patch(f"/quote-requests/{rid}", json={"status": "contacted", "assignedTo": "Nguyễn Thu Hà", "notes": "Đã gọi"}, headers=staff)
    assert upd.status_code == 200 and upd.json()["status"] == "contacted" and upd.json()["assignedTo"] == "Nguyễn Thu Hà"
    # honeypot: không lưu
    honeypot = client.post("/public/quote-requests", json={**payload, "company": "Bot", "website": "http://spam.example"})
    assert honeypot.status_code == 201 and honeypot.json()["id"] is None
    assert not any(r["company"] == "Bot" for r in client.get("/quote-requests", headers=admin).json())
    # email invalid
    assert client.post("/public/quote-requests", json={**payload, "email": "not-an-email"}).status_code == 422
