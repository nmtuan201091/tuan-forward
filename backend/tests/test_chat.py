def _create_user(client, admin, username, *, role="staff", active=True, employee_code="", department=""):
    r = client.post(
        "/users",
        json={
            "username": username,
            "name": f"User {username}",
            "email": f"{username}@tunforwarder.dev",
            "password": "123456",
            "role": role,
            "active": active,
            "employeeCode": employee_code,
            "department": department,
        },
        headers=admin,
    )
    return r


def test_user_employee_code_department_create_update_and_uniqueness(client, admin):
    r = _create_user(
        client,
        admin,
        "nv100",
        employee_code="NV100",
        department="Phòng Kinh doanh",
    )
    assert r.status_code == 201, r.text
    user = r.json()
    assert user["employeeCode"] == "NV100" and user["department"] == "Phòng Kinh doanh"
    user_id = user["id"]

    # trùng mã NV (không phân biệt hoa/thường) → 409
    dup = _create_user(client, admin, "nv101", employee_code="nv100")
    assert dup.status_code == 409 and "đã tồn tại" in dup.json()["detail"]

    # tạo không nhập mã/phòng ban vẫn được (mặc định rỗng)
    r2 = _create_user(client, admin, "nv102")
    assert r2.status_code == 201
    assert r2.json()["employeeCode"] == "" and r2.json()["department"] == ""
    user2_id = r2.json()["id"]

    # cập nhật mã + phòng ban; cập nhật giữ nguyên mã của chính mình OK
    patch = client.patch(
        f"/users/{user_id}",
        json={"employeeCode": "NV200", "department": "Phòng Xuất nhập khẩu"},
        headers=admin,
    )
    assert patch.status_code == 200, patch.text
    assert patch.json()["employeeCode"] == "NV200"
    assert patch.json()["department"] == "Phòng Xuất nhập khẩu"
    same = client.patch(f"/users/{user_id}", json={"employeeCode": "nv200"}, headers=admin)
    assert same.status_code == 200 and same.json()["employeeCode"] == "nv200"
    # nhân viên khác trùng mã → 409
    dup_patch = client.patch(f"/users/{user2_id}", json={"employeeCode": "NV200"}, headers=admin)
    assert dup_patch.status_code == 409 and "NV200" in dup_patch.json()["detail"]
    # trùng với mã mặc định NV001 của admin → 409
    dup_seed = client.patch(f"/users/{user2_id}", json={"employeeCode": "nv001"}, headers=admin)
    assert dup_seed.status_code == 409

    # danh sách trả về đủ trường
    listed = client.get("/users", headers=admin).json()
    row = next(u for u in listed if u["id"] == user_id)
    assert row["employeeCode"] == "nv200" and row["department"] == "Phòng Xuất nhập khẩu"

    # password không bị trả về; dữ liệu công khai không lộ field nội bộ
    assert "password" not in row and "passwordHash" not in row
    assert client.delete(f"/users/{user_id}", headers=admin).status_code == 204
    assert client.delete(f"/users/{user2_id}", headers=admin).status_code == 204


def test_chat_contacts_messages_send_read_validation_and_isolation(client, admin, staff):
    # seed user có mã NV/phòng ban
    contacts_admin = client.get("/chat/contacts", headers=admin)
    assert contacts_admin.status_code == 200, contacts_admin.text
    data = contacts_admin.json()
    assert data["me"]["username"] == "admin"
    assert all(c["id"] != data["me"]["id"] for c in data["contacts"])
    user_contact = next(c for c in data["contacts"] if c["username"] == "user")
    assert user_contact["employeeCode"] == "NV002"
    assert user_contact["department"] == "Phòng Vận hành"
    assert "email" not in user_contact  # danh bạ chat không trả email nội bộ

    # gửi tin: rỗng/self/unknown → 4xx
    assert client.post("/chat/messages", json={"toUserId": user_contact["id"], "body": "   "}, headers=admin).status_code == 422
    self_send = client.post("/chat/messages", json={"toUserId": data["me"]["id"], "body": "hi"}, headers=admin)
    assert self_send.status_code == 400
    assert client.post("/chat/messages", json={"toUserId": "usr-not-found", "body": "hi"}, headers=admin).status_code == 404
    too_long = client.post("/chat/messages", json={"toUserId": user_contact["id"], "body": "x" * 2001}, headers=admin)
    assert too_long.status_code == 422

    sent = client.post(
        "/chat/messages",
        json={"toUserId": user_contact["id"], "body": "Chào buổi sáng, nhớ đối soát Debit Note nhé!"},
        headers=admin,
    )
    assert sent.status_code == 201, sent.text
    msg = sent.json()
    assert msg["mine"] is True and msg["body"].startswith("Chào buổi sáng")
    assert msg["senderId"] == data["me"]["id"] and msg["recipientId"] == user_contact["id"]
    assert msg["readAt"] == ""

    # người nhận thấy unreadCount + lastMessage; người gửi không thấy unread
    staff_contacts = client.get("/chat/contacts", headers=staff).json()
    peer = next(c for c in staff_contacts["contacts"] if c["username"] == "admin")
    assert peer["unreadCount"] == 1 and peer["lastMessage"].startswith("Chào buổi sáng") and peer["lastFromMe"] is False
    admin_contacts = client.get("/chat/contacts", headers=admin).json()
    user_after = next(c for c in admin_contacts["contacts"] if c["id"] == user_contact["id"])
    assert user_after["unreadCount"] == 0 and user_after["lastFromMe"] is True

    # lịch sử tin nhắn: staff thấy mine=False; admin thấy mine=True; người ngoài không thấy hội thoại của người khác
    staff_msgs = client.get(f"/chat/messages?userId={data['me']['id']}", headers=staff).json()
    assert any(m["id"] == msg["id"] and m["mine"] is False for m in staff_msgs)
    admin_msgs = client.get(f"/chat/messages?userId={user_contact['id']}", headers=admin).json()
    assert any(m["id"] == msg["id"] and m["mine"] is True for m in admin_msgs)

    # đánh dấu đã đọc
    read = client.post("/chat/read", json={"userId": data["me"]["id"]}, headers=staff)
    assert read.status_code == 200 and read.json()["updated"] >= 1
    peer_after = next(c for c in client.get("/chat/contacts", headers=staff).json()["contacts"] if c["username"] == "admin")
    assert peer_after["unreadCount"] == 0
    assert client.post("/chat/read", json={"userId": data["me"]["id"]}, headers=staff).json()["updated"] == 0

    # 1-1 cách ly: tạo user thứ 3, staff nhắn cho user3; admin hỏi hội thoại admin↔user3 chỉ thấy của admin
    u3 = _create_user(client, admin, "chat3", employee_code="NV300", department="Phòng Kho")
    assert u3.status_code == 201
    u3_id = u3.json()["id"]
    assert u3.json()["employeeCode"] == "NV300"
    s3 = client.post("/chat/messages", json={"toUserId": u3_id, "body": "Tin riêng staff-user3"}, headers=staff)
    assert s3.status_code == 201
    admin_u3 = client.get(f"/chat/messages?userId={u3_id}", headers=admin).json()
    assert all(m["body"] != "Tin riêng staff-user3" for m in admin_u3)
    # user3 thấy đúng 1 tin chưa đọc từ staff
    u3_login = client.post("/auth/login", json={"username": "chat3", "password": "123456"}).json()
    u3_headers = {"Authorization": f"Bearer {u3_login['token']}"}
    u3_contacts = client.get("/chat/contacts", headers=u3_headers).json()
    staff_contact = next(c for c in u3_contacts["contacts"] if c["username"] == "user")
    assert staff_contact["unreadCount"] == 1 and staff_contact["lastMessage"] == "Tin riêng staff-user3"
    # xoá user3 → không còn trong danh bạ chat và tin nhắn liên quan bị dọn
    assert client.delete(f"/users/{u3_id}", headers=admin).status_code == 204
    assert all(c["username"] != "chat3" for c in client.get("/chat/contacts", headers=staff).json()["contacts"])


def test_chat_requires_auth_excludes_inactive_and_validation(client, admin, staff):
    assert client.get("/chat/contacts").status_code == 401
    assert client.post("/chat/messages", json={"toUserId": "usr-002", "body": "x"}).status_code == 401
    assert client.get("/chat/messages?userId=usr-001", headers=staff).status_code == 200
    assert client.get("/chat/messages?userId=usr-does-not-exist", headers=staff).status_code == 404
    assert client.get("/chat/messages?userId=usr-002", headers=staff).status_code == 400  # không tự nhắn tin mình
    assert client.get("/chat/messages", headers=staff).status_code == 422  # thiếu userId

    off = _create_user(client, admin, "chatoff", active=False, employee_code="NV400")
    assert off.status_code == 201
    off_id = off.json()["id"]
    assert all(c["id"] != off_id for c in client.get("/chat/contacts", headers=staff).json()["contacts"])
    assert client.post("/chat/messages", json={"toUserId": off_id, "body": "hi"}, headers=staff).status_code == 404
    assert client.delete(f"/users/{off_id}", headers=admin).status_code == 204
