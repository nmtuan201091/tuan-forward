def test_shipment_detail_has_tabs_data(client, staff):
    r = client.get("/shipments/SHP-261201", headers=staff)
    assert r.status_code == 200
    d = r.json()
    for key in ["quoteItems", "payments", "tasks", "approvals", "documents", "history"]:
        assert key in d, key
    assert len(d["quoteItems"]) == 4 and d["quoteItems"][0]["unitPrice"] > 0
    assert isinstance(d["payments"], list)
    assert len(d["tasks"]) >= 3
    assert len(d["approvals"]) == 2
    assert any(a["status"] == "pending" for a in d["approvals"])
    assert len(d["history"]) >= 1 and d["history"][0]["entityId"] == "SHP-261201"
    assert client.get("/shipments/khong-co", headers=staff).status_code == 404


def test_tasks_crud_and_history(client, staff):
    base = client.get("/shipments/SHP-261204", headers=staff).json()
    n0 = len(base["tasks"])
    created = client.post(
        "/shipments/SHP-261204/tasks",
        json={"title": "Gọi hãng tàu xác nhận booking", "assignee": "Nguyễn Thu Hà", "due": "22/12/2026"},
        headers=staff,
    )
    assert created.status_code == 201, created.text
    t = created.json()
    assert t["id"].startswith("tk-") and t["done"] is False

    assert client.post("/shipments/SHP-261204/tasks", json={"title": ""}, headers=staff).status_code == 422
    assert client.post("/shipments/SHP-261204/tasks", json={"title": "X", "due": "2026-12-22"}, headers=staff).status_code == 422

    upd = client.patch(f"/shipments/SHP-261204/tasks/{t['id']}", json={"done": True}, headers=staff)
    assert upd.status_code == 200 and upd.json()["done"] is True

    d = client.get("/shipments/SHP-261204", headers=staff).json()
    assert len(d["tasks"]) == n0 + 1
    assert any(x["id"] == t["id"] and x["done"] for x in d["tasks"])
    assert any(h["action"] == "Hoàn thành công việc" for h in d["history"])

    assert client.delete(f"/shipments/SHP-261204/tasks/{t['id']}", headers=staff).status_code == 204
    assert len(client.get("/shipments/SHP-261204", headers=staff).json()["tasks"]) == n0
    assert client.patch("/shipments/SHP-261204/tasks/khong-co", json={"done": True}, headers=staff).status_code == 404


def test_approvals_request_and_admin_decision(client, admin, staff):
    n0 = len(client.get("/shipments/SHP-261211", headers=staff).json()["approvals"])
    created = client.post(
        "/shipments/SHP-261211/approvals",
        json={"title": "Duyệt phương án giao hàng", "level": 2, "note": "Cần duyệt trước khi chốt với khách."},
        headers=staff,
    )
    assert created.status_code == 201, created.text
    ap = created.json()
    assert ap["status"] == "pending" and ap["level"] == 2 and ap["approvedLevel"] == 0 and ap["decisions"] == []
    assert ap["requestedBy"] == "Nguyễn Thu Hà"

    assert client.post("/shipments/SHP-261211/approvals", json={"title": ""}, headers=staff).status_code == 422
    assert client.post("/shipments/SHP-261211/approvals", json={"title": "X", "level": 9}, headers=staff).status_code == 422

    # Nhân viên không được duyệt/từ chối
    denied = client.patch(
        f"/shipments/SHP-261211/approvals/{ap['id']}",
        json={"status": "approved", "decisionNote": "OK"},
        headers=staff,
    )
    assert denied.status_code == 403

    # Duyệt 2 cấp: cấp 1 xong vẫn pending (1/2), cấp 2 xong mới approved
    first = client.patch(
        f"/shipments/SHP-261211/approvals/{ap['id']}",
        json={"status": "approved", "decisionNote": "Đồng ý cấp 1."},
        headers=admin,
    )
    assert first.status_code == 200
    body = first.json()
    assert body["status"] == "pending" and body["approvedLevel"] == 1 and len(body["decisions"]) == 1
    assert body["decisions"][0]["level"] == 1 and body["decisions"][0]["by"] == "Trần Minh Quân"
    assert body["decisions"][0]["status"] == "approved"

    # Cùng admin đã duyệt cấp 1 không được duyệt cấp 2
    same = client.patch(
        f"/shipments/SHP-261211/approvals/{ap['id']}",
        json={"status": "approved", "decisionNote": "Cố duyệt lại."},
        headers=admin,
    )
    assert same.status_code == 403 and "khác người đã duyệt" in same.json()["detail"]
    # Manager (admin thứ 2) duyệt cấp 2
    mgr_token = client.post("/auth/login", json={"username": "manager", "password": "123456"}).json()["token"]
    manager = {"Authorization": f"Bearer {mgr_token}"}
    second = client.patch(
        f"/shipments/SHP-261211/approvals/{ap['id']}",
        json={"status": "approved", "decisionNote": "Đồng ý cấp 2.", "expectedLevel": 2},
        headers=manager,
    )
    assert second.status_code == 200, second.text
    final = second.json()
    assert final["status"] == "approved" and final["approvedLevel"] == 2 and len(final["decisions"]) == 2
    assert final["decisions"][1]["by"] == "Hoàng Quản Lý" and final["decisions"][1]["level"] == 2
    assert final["decidedBy"] == "Hoàng Quản Lý" and final["decisionNote"] == "Đồng ý cấp 2."
    # expectedLevel cũ bị từ chối
    ap_late = client.post("/shipments/SHP-261211/approvals", json={"title": "Duyệt expected level", "level": 1}, headers=staff).json()
    late = client.patch(f"/shipments/SHP-261211/approvals/{ap_late['id']}", json={"status": "approved", "expectedLevel": 2}, headers=admin)
    assert late.status_code == 409
    # Admin tạo yêu cầu của chính mình không được tự duyệt; manager duyệt được
    own = client.post("/shipments/SHP-261211/approvals", json={"title": "Tự tạo", "level": 1}, headers=admin).json()
    self_deny = client.patch(f"/shipments/SHP-261211/approvals/{own['id']}", json={"status": "approved"}, headers=admin)
    assert self_deny.status_code == 403 and "chính mình" in self_deny.json()["detail"]
    own_ok = client.patch(f"/shipments/SHP-261211/approvals/{own['id']}", json={"status": "approved"}, headers=manager)
    assert own_ok.status_code == 200 and own_ok.json()["status"] == "approved"
    # Staff khác không phải requester không được thu hồi
    other = client.post("/shipments/SHP-261211/approvals", json={"title": "Chỉ requester thu hồi", "level": 1}, headers=admin).json()
    deny_withdraw = client.patch(f"/shipments/SHP-261211/approvals/{other['id']}", json={"status": "withdrawn"}, headers=staff)
    assert deny_withdraw.status_code == 403

    again = client.patch(f"/shipments/SHP-261211/approvals/{ap['id']}", json={"status": "rejected"}, headers=admin)
    assert again.status_code == 409

    ap2 = client.post("/shipments/SHP-261211/approvals", json={"title": "Duyệt tạm", "level": 1}, headers=staff).json()
    w = client.patch(f"/shipments/SHP-261211/approvals/{ap2['id']}", json={"status": "withdrawn"}, headers=staff)
    assert w.status_code == 200 and w.json()["status"] == "withdrawn"

    ap3 = client.post("/shipments/SHP-261211/approvals", json={"title": "Duyệt sai", "level": 1}, headers=staff).json()
    rj = client.patch(
        f"/shipments/SHP-261211/approvals/{ap3['id']}",
        json={"status": "rejected", "decisionNote": "Thiếu căn cứ"},
        headers=admin,
    )
    assert rj.status_code == 200 and rj.json()["status"] == "rejected"

    d = client.get("/shipments/SHP-261211", headers=staff).json()
    assert len(d["approvals"]) == n0 + 6
    assert any(h["action"] == "Duyệt yêu cầu" for h in d["history"])


def test_payments_update_paid_amount(client, staff):
    before = client.get("/shipments/SHP-261204", headers=staff).json()
    assert before["paidAmount"] == 0
    p1 = client.post(
        "/shipments/SHP-261204/payments",
        json={"amount": 50000000, "method": "Chuyển khoản", "ref": "FT-001", "date": "20/12/2026"},
        headers=staff,
    )
    assert p1.status_code == 201, p1.text
    pay = p1.json()
    assert pay["id"].startswith("pay-") and pay["amount"] == 50000000

    p2 = client.post(
        "/shipments/SHP-261204/payments",
        json={"amount": 25500000, "method": "Tiền mặt", "ref": "PT-002"},
        headers=staff,
    )
    assert p2.status_code == 201

    d = client.get("/shipments/SHP-261204", headers=staff).json()
    assert len(d["payments"]) == 2 and d["paidAmount"] == 75500000
    page = client.get("/shipments", params={"q": "SHP-261204"}, headers=staff).json()
    assert page["items"][0]["paidAmount"] == 75500000

    assert client.post("/shipments/SHP-261204/payments", json={"amount": 0, "method": "Tiền mặt"}, headers=staff).status_code == 422
    assert client.post("/shipments/SHP-261204/payments", json={"amount": 1000, "method": "", "ref": ""}, headers=staff).status_code == 422
    assert any(h["action"] == "Ghi nhận thanh toán" for h in d["history"])


def test_document_upload_download_delete_and_audit(client, staff, monkeypatch):
    from app.config import settings

    content = b"%PDF-1.4\nTest invoice SHP-261201\n"
    up = client.post(
        "/shipments/SHP-261201/documents",
        files={"file": ("Hoa-don-261201.pdf", content, "application/pdf")},
        headers=staff,
    )
    assert up.status_code == 201, up.text
    doc = up.json()
    assert doc["name"] == "Hoa-don-261201.pdf" and doc["kind"] == "pdf" and doc["size"] == len(content)
    assert doc["downloadUrl"].startswith("/shipments/SHP-261201/documents/") and doc["downloadUrl"].endswith("/download")
    assert doc["presignedUrl"] is None

    d = client.get("/shipments/SHP-261201", headers=staff).json()
    assert any(x["id"] == doc["id"] for x in d["documents"])
    assert any(h["action"] == "Tải lên tài liệu" for h in d["history"])

    dl = client.get(doc["downloadUrl"], headers=staff)
    assert dl.status_code == 200 and dl.content == content
    assert dl.headers["content-type"].startswith("application/pdf")
    assert "attachment" in dl.headers["content-disposition"]
    assert client.get(doc["downloadUrl"]).status_code == 401

    empty = client.post(
        "/shipments/SHP-261201/documents", files={"file": ("empty.txt", b"", "text/plain")}, headers=staff
    )
    assert empty.status_code == 400

    monkeypatch.setattr(settings, "max_upload_mb", 1)
    big = client.post(
        "/shipments/SHP-261201/documents",
        files={"file": ("big.bin", b"x" * (1024 * 1024 + 10), "application/octet-stream")},
        headers=staff,
    )
    assert big.status_code == 413
    monkeypatch.setattr(settings, "max_upload_mb", 10)

    assert client.delete(f"/shipments/SHP-261201/documents/{doc['id']}", headers=staff).status_code == 204
    assert client.get(doc["downloadUrl"], headers=staff).status_code == 404
    assert not any(x["id"] == doc["id"] for x in client.get("/shipments/SHP-261201", headers=staff).json()["documents"])
    assert client.delete(f"/shipments/SHP-261201/documents/{doc['id']}", headers=staff).status_code == 404


def test_audit_logs_endpoint(client, staff):
    r = client.get(
        "/audit-logs", params={"entityType": "shipment", "entityId": "SHP-261201", "limit": 20}, headers=staff
    )
    assert r.status_code == 200
    logs = r.json()
    assert len(logs) >= 1 and all(item["entityId"] == "SHP-261201" for item in logs)
    assert client.get("/audit-logs").status_code == 401
