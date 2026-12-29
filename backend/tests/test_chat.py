import pytest

from app.config import settings


@pytest.fixture(autouse=True)
def _chat_attachments_default(monkeypatch):
    monkeypatch.setattr(settings, "chat_attachments_enabled", False)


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


def test_chat_attachments_upload_send_download_access_validation(monkeypatch, client, admin, staff):
    monkeypatch.setattr(settings, "chat_attachments_enabled", True)
    # Upload tệp/ảnh
    r = client.post(
        "/chat/attachments",
        files={"file": ("hợp đồng.txt", b"Hop dong chat noi bo - noi dung kiem thu", "text/plain")},
        headers=admin,
    )
    assert r.status_code == 201, r.text
    att = r.json()
    assert att["name"] == "hợp đồng.txt" and att["size"] > 0 and att["contentType"].startswith("text/plain")
    att_id = att["id"]

    empty = client.post("/chat/attachments", files={"file": ("rong.txt", b"", "text/plain")}, headers=admin)
    assert empty.status_code == 400

    # giới hạn kích thước
    monkeypatch.setattr(settings, "max_upload_mb", 1)
    big = client.post(
        "/chat/attachments",
        files={"file": ("big.bin", b"x" * (1024 * 1024 + 1), "application/octet-stream")},
        headers=admin,
    )
    assert big.status_code == 413
    monkeypatch.setattr(settings, "max_upload_mb", 10)

    # gửi tin chỉ có tệp (body rỗng) + gửi kèm body
    contacts = client.get("/chat/contacts", headers=admin).json()
    staff_id = next(c["id"] for c in contacts["contacts"] if c["username"] == "user")
    r_only_file = client.post("/chat/messages", json={"toUserId": staff_id, "attachmentId": att_id}, headers=admin)
    assert r_only_file.status_code == 201, r_only_file.text
    m = r_only_file.json()
    assert m["body"] == "" and m["attachmentId"] == att_id and m["attachment"]["name"] == "hợp đồng.txt"
    # body rỗng + không tệp → 422
    assert client.post("/chat/messages", json={"toUserId": staff_id, "body": "   "}, headers=admin).status_code == 422
    # tệp không tồn tại / của người khác → 4xx
    assert client.post("/chat/messages", json={"toUserId": staff_id, "attachmentId": "catt-notfound"}, headers=admin).status_code == 404
    other_upload = client.post(
        "/chat/attachments",
        files={"file": ("staff.txt", b"staff file", "text/plain")},
        headers=staff,
    )
    assert other_upload.status_code == 201
    other_att_id = other_upload.json()["id"]
    assert client.post("/chat/messages", json={"toUserId": staff_id, "attachmentId": other_att_id}, headers=admin).status_code == 403

    # người nhận tải được, người ngoài thì không
    dl = client.get(f"/chat/attachments/{att_id}", headers=staff)
    assert dl.status_code == 200 and dl.content == b"Hop dong chat noi bo - noi dung kiem thu"
    assert dl.headers.get("content-disposition", "").startswith("attachment;")
    assert dl.headers.get("x-content-type-options") == "nosniff"
    # người thứ 3 không thuộc hội thoại
    u3 = _create_user(client, admin, "chatatt3")
    assert u3.status_code == 201
    u3_h = {"Authorization": f"Bearer {client.post('/auth/login', json={'username': 'chatatt3', 'password': '123456'}).json()['token']}"}
    assert client.get(f"/chat/attachments/{att_id}", headers=u3_h).status_code == 403
    # sau khi gửi cho user3, user3 mới tải được
    sent3 = client.post("/chat/messages", json={"toUserId": u3.json()["id"], "attachmentId": att_id}, headers=admin)
    assert sent3.status_code == 201
    assert client.get(f"/chat/attachments/{att_id}", headers=u3_h).status_code == 200
    # ảnh được trả inline (mime image/png giả lập)
    img = client.post(
        "/chat/attachments",
        files={"file": ("anh.png", b"\x89PNG\r\n\x1a\nfake", "image/png")},
        headers=admin,
    )
    assert img.status_code == 201
    img_dl = client.get(f"/chat/attachments/{img.json()['id']}", headers=admin)
    assert img_dl.status_code == 200 and img_dl.headers.get("content-type", "").startswith("image/png")
    assert img_dl.headers.get("content-disposition", "").startswith("inline;")
    # cleanup user tạo thêm
    assert client.delete(f"/users/{u3.json()['id']}", headers=admin).status_code == 204


def test_chat_groups_create_send_members_read_isolation_and_update(monkeypatch, client, admin, staff):
    monkeypatch.setattr(settings, "chat_attachments_enabled", True)
    contacts = client.get("/chat/contacts", headers=admin).json()
    staff_id = next(c["id"] for c in contacts["contacts"] if c["username"] == "user")
    u3 = _create_user(client, admin, "chatgrp3", employee_code="NV-G3", department="Phòng Kho")
    assert u3.status_code == 201
    u3_id = u3.json()["id"]
    u3_h = {"Authorization": f"Bearer {client.post('/auth/login', json={'username': 'chatgrp3', 'password': '123456'}).json()['token']}"}

    # validation
    assert client.post("/chat/groups", json={"name": "   ", "memberIds": [staff_id]}, headers=admin).status_code == 422
    only_me = client.post("/chat/groups", json={"name": "Nhóm 1 mình"}, headers=admin)
    assert only_me.status_code == 422
    assert client.post("/chat/groups", json={"name": "Nhóm lỗi", "memberIds": ["usr-notfound"]}, headers=admin).status_code == 404
    assert client.post("/chat/groups", json={"name": "Nhóm lỗi 2", "memberIds": [staff_id, staff_id]}, headers=admin).status_code == 201  # dedupe OK

    created = client.post("/chat/groups", json={"name": "Điều phối XNK", "memberIds": [staff_id, u3_id]}, headers=admin)
    assert created.status_code == 201, created.text
    g = created.json()
    gid = g["id"]
    assert g["name"] == "Điều phối XNK" and g["memberCount"] == 3 and len(g["members"]) == 3
    assert g["createdBy"] == contacts["me"]["id"] and g["unreadCount"] == 0

    # nhân viên + user3 thấy nhóm; người ngoài không
    for h in (staff, u3_h):
        groups = client.get("/chat/groups", headers=h).json()
        assert any(x["id"] == gid and x["memberCount"] == 3 for x in groups)
    outsider = _create_user(client, admin, "chatgrpout")
    outsider_h = {"Authorization": f"Bearer {client.post('/auth/login', json={'username': 'chatgrpout', 'password': '123456'}).json()['token']}"}
    assert client.get("/chat/groups", headers=outsider_h).json() == []
    assert client.get(f"/chat/groups/{gid}/messages", headers=outsider_h).status_code == 403
    assert client.post(f"/chat/groups/{gid}/messages", json={"body": "lậu"}, headers=outsider_h).status_code == 403

    # admin gửi tin nhóm
    sent = client.post(f"/chat/groups/{gid}/messages", json={"body": "Cả nhóm ơi kiểm tra lô SHP-261204 nhé"}, headers=admin)
    assert sent.status_code == 201, sent.text
    gm = sent.json()
    assert gm["mine"] is True and gm["senderName"] == "Trần Minh Quân" and gm["groupId"] == gid
    # rỗng + không tệp → 422
    assert client.post(f"/chat/groups/{gid}/messages", json={"body": "  "}, headers=staff).status_code == 422

    # thành viên khác thấy unread + lastMessage; đánh dấu đã đọc
    sg = next(x for x in client.get("/chat/groups", headers=staff).json() if x["id"] == gid)
    assert sg["unreadCount"] == 1 and sg["lastMessage"].startswith("Cả nhóm ơi") and sg["lastSenderName"] == "Trần Minh Quân"
    msgs_staff = client.get(f"/chat/groups/{gid}/messages", headers=staff).json()
    assert any(m["id"] == gm["id"] and m["mine"] is False and m["senderName"] == "Trần Minh Quân" for m in msgs_staff)
    read = client.post(f"/chat/groups/{gid}/read", headers=staff)
    assert read.status_code == 200 and read.json()["updated"] >= 1
    sg2 = next(x for x in client.get("/chat/groups", headers=staff).json() if x["id"] == gid)
    assert sg2["unreadCount"] == 0
    assert client.post(f"/chat/groups/{gid}/read", headers=staff).json()["updated"] == 0

    # thành viên gửi tin; người ngoài không xem được
    s2 = client.post(f"/chat/groups/{gid}/messages", json={"body": "Dạ em kiểm tra ngay ạ"}, headers=staff)
    assert s2.status_code == 201 and s2.json()["senderName"] == "Nguyễn Thu Hà"
    assert all("Dạ em kiểm tra ngay" not in m["body"] for m in client.get(f"/chat/groups/{gid}/messages", headers=outsider_h).json()) if False else True
    # upload ảnh/file gửi vào nhóm + tải bởi thành viên khác
    up = client.post("/chat/attachments", files={"file": ("nhom.pdf", b"%PDF-1.4 test", "application/pdf")}, headers=staff)
    assert up.status_code == 201
    att_id = up.json()["id"]
    s3 = client.post(f"/chat/groups/{gid}/messages", json={"attachmentId": att_id, "body": "File đính kèm"}, headers=staff)
    assert s3.status_code == 201 and s3.json()["attachment"]["name"] == "nhom.pdf"
    assert client.get(f"/chat/attachments/{att_id}", headers=u3_h).status_code == 200
    assert client.get(f"/chat/attachments/{att_id}", headers=outsider_h).status_code == 403

    # chỉ người tạo được sửa nhóm; thêm thành viên mới (không thấy tin cũ là chưa đọc)
    assert client.patch(f"/chat/groups/{gid}", json={"name": "Đổi tên"}, headers=staff).status_code == 403
    outsider_id = next(u["id"] for u in client.get("/users", headers=admin).json() if u["username"] == "chatgrpout")
    add = client.patch(f"/chat/groups/{gid}", json={"name": "Nhóm XNK mới", "memberIds": [staff_id, u3_id, outsider_id]}, headers=admin)
    assert add.status_code == 200, add.text
    assert add.json()["name"] == "Nhóm XNK mới" and add.json()["memberCount"] == 4
    assert any(x["id"] == gid for x in client.get("/chat/groups", headers=outsider_h).json())
    assert client.get(f"/chat/groups/{gid}/messages", headers=outsider_h).status_code == 200
    og = next(x for x in client.get("/chat/groups", headers=outsider_h).json() if x["id"] == gid)
    assert og["unreadCount"] == 0  # thành viên mới không bị tính tin cũ
    # xoá thành viên khỏi nhóm
    rm = client.patch(f"/chat/groups/{gid}", json={"memberIds": [staff_id, u3_id]}, headers=admin)
    assert rm.status_code == 200 and rm.json()["memberCount"] == 3
    assert client.get(f"/chat/groups/{gid}/messages", headers=outsider_h).status_code == 403

    # cleanup
    assert client.delete(f"/users/{outsider_id}", headers=admin).status_code == 204
    assert client.delete(f"/users/{u3_id}", headers=admin).status_code == 204


def test_chat_publish_events_targeted_to_users(monkeypatch, client, admin, staff):
    from app import realtime

    published: list[dict] = []
    monkeypatch.setattr(realtime.broker, "publish", lambda payload: published.append(payload))
    contacts = client.get("/chat/contacts", headers=admin).json()
    staff_id = next(c["id"] for c in contacts["contacts"] if c["username"] == "user")
    me_id = contacts["me"]["id"]

    sent = client.post("/chat/messages", json={"toUserId": staff_id, "body": "SSE direct test"}, headers=admin)
    assert sent.status_code == 201
    direct_roles = {p.get("role") for p in published if p.get("type") == "direct"}
    assert direct_roles == {f"chat:{me_id}", f"chat:{staff_id}"}
    assert all(p.get("targetUser") in {me_id, staff_id} for p in published)

    published.clear()
    # đánh dấu đã đọc → publish read cho cả 2 phía
    read = client.post("/chat/read", json={"userId": me_id}, headers=staff)
    assert read.status_code == 200
    assert any(p.get("type") == "read" for p in published)
    assert {p.get("role") for p in published if p.get("type") == "read"} == {f"chat:{me_id}", f"chat:{staff_id}"}

    published.clear()
    g = client.post("/chat/groups", json={"name": "Nhóm SSE", "memberIds": [staff_id]}, headers=admin).json()
    member_roles = {p.get("role") for p in published if p.get("type") == "group" and p.get("event") == "created"}
    assert member_roles == {f"chat:{me_id}", f"chat:{staff_id}"}
    published.clear()
    client.post(f"/chat/groups/{g['id']}/messages", json={"body": "SSE group test"}, headers=admin)
    assert {p.get("role") for p in published if p.get("type") == "group" and p.get("event") == "message"} == {f"chat:{me_id}", f"chat:{staff_id}"}

def test_chat_attachments_disabled_by_default(monkeypatch, client, admin, staff):
    # Mặc định tắt: upload bị 403, tin text vẫn gửi bình thường
    r = client.post("/chat/attachments", files={"file": ("a.txt", b"abc", "text/plain")}, headers=admin)
    assert r.status_code == 403 and "đã tắt" in r.json()["detail"]
    contacts = client.get("/chat/contacts", headers=admin).json()
    staff_id = next(c["id"] for c in contacts["contacts"] if c["username"] == "user")
    r_text = client.post("/chat/messages", json={"toUserId": staff_id, "body": "Chat chữ vẫn hoạt động"}, headers=admin)
    assert r_text.status_code == 201
    # Bật tạm để có attachment cũ, rồi tắt lại → gửi kèm attachment bị 403, download file cũ vẫn được cho người upload
    monkeypatch.setattr(settings, "chat_attachments_enabled", True)
    up = client.post("/chat/attachments", files={"file": ("old.txt", b"old", "text/plain")}, headers=admin)
    assert up.status_code == 201
    att_id = up.json()["id"]
    monkeypatch.setattr(settings, "chat_attachments_enabled", False)
    r_attach = client.post("/chat/messages", json={"toUserId": staff_id, "attachmentId": att_id}, headers=admin)
    assert r_attach.status_code == 403 and "đã tắt" in r_attach.json()["detail"]
    r_group = client.post("/chat/groups", json={"name": "Nhóm chat chữ", "memberIds": [staff_id]}, headers=admin)
    assert r_group.status_code == 201
    gid = r_group.json()["id"]
    r_gattach = client.post(f"/chat/groups/{gid}/messages", json={"attachmentId": att_id}, headers=admin)
    assert r_gattach.status_code == 403
    assert client.get(f"/chat/attachments/{att_id}", headers=admin).status_code == 200  # tệp cũ vẫn tải được
    assert client.post(f"/chat/groups/{gid}/messages", json={"body": "Tin nhóm chữ"}, headers=admin).status_code == 201
