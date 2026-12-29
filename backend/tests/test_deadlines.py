from datetime import datetime, timedelta


def _due(days: int) -> str:
    return (datetime.now() + timedelta(days=days)).strftime("%d/%m/%Y")


def _create_task(client, admin, ship_id, title, assignee, due):
    return client.post(
        f"/shipments/{ship_id}/tasks",
        json={"title": title, "assignee": assignee, "due": due},
        headers=admin,
    )


def test_shipment_deadlines_items_urgency_and_recipient(client, admin, staff):
    ship_id = "SHP-261201"  # seed owner: Nguyễn Thu Hà (user/usr-002)
    created: list[tuple[str, str]] = []
    t2 = _create_task(client, admin, ship_id, "E2E deadline 2 ngày", "Nguyễn Thu Hà", _due(2))
    assert t2.status_code == 201, t2.text
    created.append((ship_id, t2.json()["id"]))
    t3 = _create_task(client, admin, ship_id, "E2E deadline 3 ngày", "Nguyễn Thu Hà", _due(3))
    assert t3.status_code == 201
    created.append((ship_id, t3.json()["id"]))
    t4 = _create_task(client, admin, ship_id, "E2E deadline 4 ngày", "Nguyễn Thu Hà", _due(4))
    assert t4.status_code == 201
    created.append((ship_id, t4.json()["id"]))
    # assignee không khớp user → fallback owner của lô (Nguyễn Thu Hà)
    t_owner = _create_task(client, admin, ship_id, "E2E deadline fallback owner", "Lê Thị Mai", _due(2))
    assert t_owner.status_code == 201
    created.append((ship_id, t_owner.json()["id"]))
    t_done = _create_task(client, admin, ship_id, "E2E deadline đã xong", "Nguyễn Thu Hà", _due(1))
    assert t_done.status_code == 201
    created.append((ship_id, t_done.json()["id"]))
    assert client.patch(f"/shipments/{ship_id}/tasks/{t_done.json()['id']}", json={"done": True}, headers=admin).status_code == 200

    r = client.get(f"/shipments/{ship_id}/deadlines", headers=admin)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["shipmentId"] == ship_id and data["stage"] and data["stageLabel"]
    assert data["reminderDays"] == 3
    assert data["dueSoonCount"] >= 2 and data["overdueCount"] >= 1
    items = {x["title"]: x for x in data["items"]}

    it2 = items["E2E deadline 2 ngày"]
    assert it2["kind"] == "task" and it2["daysLeft"] == 2 and it2["status"] == "due_soon" and it2["remindable"] is True
    assert it2["assignee"] == "Nguyễn Thu Hà" and it2["key"].startswith("task:")
    assert it2["recipient"] and it2["recipient"]["username"] == "user" and it2["recipient"]["id"] == "usr-002"
    assert "email" not in it2["recipient"]  # không lộ email trong chat recipient

    it3 = items["E2E deadline 3 ngày"]
    assert it3["daysLeft"] == 3 and it3["status"] == "due_soon" and it3["remindable"] is True
    it4 = items["E2E deadline 4 ngày"]
    assert it4["daysLeft"] == 4 and it4["status"] == "upcoming" and it4["remindable"] is False
    it_done = items["E2E deadline đã xong"]
    assert it_done["done"] is True and it_done["status"] == "done" and it_done["remindable"] is False and it_done["recipient"] is None
    it_owner = items["E2E deadline fallback owner"]
    assert it_owner["recipient"] and it_owner["recipient"]["username"] == "user"

    # cutoff seed của lô (CFS/SI) cũng xuất hiện như một deadline quá trình (quá hạn/đã cập nhật)
    assert any(x["kind"] in ("cutoff_cfs", "cutoff_si") for x in data["items"])
    # items được sắp xếp: quá hạn → sắp đến hạn → sắp tới → chưa hạn → đã xong
    statuses = [x["status"] for x in data["items"]]
    assert statuses.index("overdue") < statuses.index("due_soon") < statuses.index("upcoming") < statuses.index("done")

    # staff xem được danh sách deadline của lô, nhưng không được gửi nhắc (chỉ quản lý/admin)
    assert client.get(f"/shipments/{ship_id}/deadlines", headers=staff).status_code == 200
    denied = client.post(f"/shipments/{ship_id}/deadlines/remind", json={"key": it2["key"]}, headers=staff)
    assert denied.status_code == 403

    # validation gửi nhắc
    assert client.post(f"/shipments/{ship_id}/deadlines/remind", json={"key": "task:notfound"}, headers=admin).status_code == 404
    assert client.post(f"/shipments/{ship_id}/deadlines/remind", json={"key": items["E2E deadline 4 ngày"]["key"]}, headers=admin).status_code == 422
    assert client.post(f"/shipments/{ship_id}/deadlines/remind", json={"key": it_done["key"]}, headers=admin).status_code == 409
    assert client.post(f"/shipments/{ship_id}/deadlines/remind", json={"key": it2["key"], "recipientId": "usr-notfound"}, headers=admin).status_code == 404
    assert client.post(f"/shipments/{ship_id}/deadlines/remind", json={"key": it2["key"], "recipientId": "usr-001"}, headers=admin).status_code == 400  # tự nhắc mình

    # gửi nhắc thật → tạo chat 1-1 từ admin tới nhân viên owner; nội dung có tiêu đề + số ngày còn lại
    remind = client.post(f"/shipments/{ship_id}/deadlines/remind", json={"key": it2["key"]}, headers=admin)
    assert remind.status_code == 200, remind.text
    rb = remind.json()
    assert rb["ok"] is True and rb["key"] == it2["key"] and rb["title"] == "E2E deadline 2 ngày"
    assert rb["recipient"]["id"] == "usr-002" and rb["daysLeft"] == 2
    assert rb["chatMessageId"].startswith("chat-")
    assert "[Nhắc hạn]" in rb["message"] and ship_id in rb["message"] and "E2E deadline 2 ngày" in rb["message"]
    assert "còn 2 ngày" in rb["message"] and "hạn" in rb["message"]

    # nhân viên nhận được tin nhắn trong hội thoại 1-1 với admin + unread
    staff_contacts = client.get("/chat/contacts", headers=staff).json()
    admin_peer = next(c for c in staff_contacts["contacts"] if c["username"] == "admin")
    assert admin_peer["unreadCount"] >= 1
    msgs = client.get(f"/chat/messages?userId={staff_contacts['me']['id'] if False else 'usr-001'}", headers=staff).json()
    hit = next((m for m in msgs if m["id"] == rb["chatMessageId"]), None)
    assert hit is not None and hit["mine"] is False and "[Nhắc hạn]" in hit["body"] and ship_id in hit["body"]
    admin_msgs = client.get(f"/chat/messages?userId={staff_contacts['me']['id']}", headers=admin).json()
    assert any(m["id"] == rb["chatMessageId"] and m["mine"] is True for m in admin_msgs)

    # nhắc quá hạn cũng gửi được (khi có quá hạn)
    over_item = next((x for x in data["items"] if x["status"] == "overdue" and x["remindable"]), None)
    if over_item is not None:
        over = client.post(f"/shipments/{ship_id}/deadlines/remind", json={"key": over_item["key"]}, headers=admin)
        assert over.status_code == 200
        assert "quá hạn" in over.json()["message"]

    # cleanup tasks
    for sid, tid in created:
        assert client.delete(f"/shipments/{sid}/tasks/{tid}", headers=admin).status_code == 204


def test_deadlines_recipient_override_and_task_done_boundary(client, admin, staff):
    ship_id = "SHP-261201"
    t2 = _create_task(client, admin, ship_id, "E2E override recipient", "Lê Thị Mai", _due(2))
    assert t2.status_code == 201
    tid = t2.json()["id"]
    # mặc định fallback owner (nguyễn thu hà), ép recipientId sang admin? admin tự nhắc mình 400;
    # ép recipientId sang nhân viên khác (tạo tạm) → gửi được tới người đó.
    extra = client.post(
        "/users",
        json={"username": "deadline3", "name": "Nguyễn Văn Deadline", "email": "deadline3@tunforwarder.dev", "password": "123456", "role": "staff"},
        headers=admin,
    )
    assert extra.status_code == 201, extra.text
    extra_id = extra.json()["id"]
    extra_h = {"Authorization": "Bearer " + client.post("/auth/login", json={"username": "deadline3", "password": "123456"}).json()["token"]}
    remind = client.post(
        f"/shipments/{ship_id}/deadlines/remind",
        json={"key": f"task:{tid}", "recipientId": extra_id},
        headers=admin,
    )
    assert remind.status_code == 200, remind.text
    assert remind.json()["recipient"]["id"] == extra_id
    # extra nhận được tin nhắn nhắc; nhưng không thấy trong contacts nếu admin? extra contacts có admin
    extra_contacts = client.get("/chat/contacts", headers=extra_h).json()
    admin_contact = next(c for c in extra_contacts["contacts"] if c["username"] == "admin")
    assert admin_contact["unreadCount"] >= 1
    assert any("[Nhắc hạn]" in c["lastMessage"] for c in extra_contacts["contacts"] if c["username"] == "admin")
    # dọn dữ liệu
    assert client.delete(f"/users/{extra_id}", headers=admin).status_code == 204
    assert client.delete(f"/shipments/{ship_id}/tasks/{tid}", headers=admin).status_code == 204
