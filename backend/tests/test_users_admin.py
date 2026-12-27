from app import middleware


def _login(client, username, password):
    return client.post("/auth/login", json={"username": username, "password": password})


def test_users_list_requires_admin_and_hides_password(client, admin, staff):
    assert client.get("/users").status_code == 401
    assert client.get("/users", headers=staff).status_code == 403
    assert client.post("/users", json={"username": "x1", "name": "X Y", "email": "x1@example.com", "password": "123456"}, headers=staff).status_code == 403
    r = client.get("/users", headers=admin)
    assert r.status_code == 200
    users = r.json()
    assert len(users) >= 2
    admin_user = next(u for u in users if u["username"] == "admin")
    assert admin_user["role"] == "admin" and admin_user["active"] is True and admin_user["email"] == "quan.tran@tunforwarder.dev"
    user_user = next(u for u in users if u["username"] == "user")
    assert user_user["role"] == "staff" and user_user["active"] is True
    for u in users:
        assert "passwordHash" not in u and "password" not in u


def test_create_user_login_and_crud_flow(client, admin, staff):
    payload = {
        "username": "Sales.E2E",
        "name": "Nguyễn Văn Sales",
        "email": "sales.e2e@tunforwarder.dev",
        "password": "secret123",
        "role": "staff",
        "active": True,
    }
    # staff không được tạo
    assert client.post("/users", json=payload, headers=staff).status_code == 403
    r = client.post("/users", json=payload, headers=admin)
    assert r.status_code == 201, r.text
    created = r.json()
    assert created["username"] == "sales.e2e" and created["role"] == "staff" and created["active"] is True
    assert created["email"] == "sales.e2e@tunforwarder.dev" and created["id"].startswith("usr-")
    uid = created["id"]

    # trùng username/email → 409
    dup_u = client.post("/users", json={**payload, "username": "SALES.E2E", "email": "khac@tunforwarder.dev"}, headers=admin)
    assert dup_u.status_code == 409 and "đã tồn tại" in dup_u.json()["detail"]
    dup_e = client.post("/users", json={**payload, "username": "sales2", "email": "SALES.E2E@tunforwarder.dev"}, headers=admin)
    assert dup_e.status_code == 409 and "đã được sử dụng" in dup_e.json()["detail"]
    # validate
    assert client.post("/users", json={**payload, "username": "a", "email": "a@x.vn"}, headers=admin).status_code == 422
    assert client.post("/users", json={**payload, "username": "bad name!", "email": "b@x.vn"}, headers=admin).status_code == 422
    assert client.post("/users", json={**payload, "username": "okname", "email": "not-email"}, headers=admin).status_code == 422
    assert client.post("/users", json={**payload, "username": "okname", "email": "c@x.vn", "password": "123"}, headers=admin).status_code == 422
    assert client.post("/users", json={**payload, "username": "okname", "email": "d@x.vn", "role": "root"}, headers=admin).status_code == 422

    # user mới đăng nhập được (username & email), nhận token dev-usr-..., gọi API theo role staff
    login = _login(client, "sales.e2e", "secret123")
    assert login.status_code == 200, login.text
    tok = login.json()["token"]
    assert tok == f"dev-{uid}" and login.json()["user"]["role"] == "staff" and login.json()["user"]["name"] == "Nguyễn Văn Sales"
    h = {"Authorization": f"Bearer {tok}"}
    assert client.get("/me", headers=h).json()["name"] == "Nguyễn Văn Sales"
    assert client.get("/shipments", headers=h).status_code == 200
    assert client.get("/users", headers=h).status_code == 403
    # email đăng nhập cũng được (không phân biệt hoa/thường)
    assert _login(client, "SALES.E2E@tunforwarder.dev", "secret123").status_code == 200
    # last_login_at đã được cập nhật
    listed = next(u for u in client.get("/users", headers=admin).json() if u["id"] == uid)
    assert listed["lastLoginAt"] != ""

    # staff không được sửa/xoá
    assert client.patch(f"/users/{uid}", json={"name": "Hack"}, headers=staff).status_code == 403
    assert client.delete(f"/users/{uid}", headers=staff).status_code == 403

    # cấp quyền admin → token hiện có phản ánh ngay role admin
    upd = client.patch(f"/users/{uid}", json={"role": "admin", "name": "Quản Trị Mới"}, headers=admin)
    assert upd.status_code == 200, upd.text
    assert upd.json()["role"] == "admin" and upd.json()["name"] == "Quản Trị Mới"
    assert client.get("/me", headers=h).json()["role"] == "admin"
    assert client.get("/users", headers=h).status_code == 200
    # hạ lại staff
    assert client.patch(f"/users/{uid}", json={"role": "staff"}, headers=admin).json()["role"] == "staff"
    assert client.get("/users", headers=h).status_code == 403

    # đổi email/name + trùng email → 409
    assert client.patch(f"/users/{uid}", json={"email": "quan.tran@tunforwarder.dev"}, headers=admin).status_code == 409
    upd2 = client.patch(f"/users/{uid}", json={"email": "sales.new@tunforwarder.dev"}, headers=admin)
    assert upd2.status_code == 200 and upd2.json()["email"] == "sales.new@tunforwarder.dev"

    # đặt lại mật khẩu → mật khẩu cũ sai, mật khẩu mới đăng nhập được
    rp = client.patch(f"/users/{uid}", json={"password": "newpass456"}, headers=admin)
    assert rp.status_code == 200
    assert _login(client, "sales.e2e", "secret123").status_code == 401
    assert _login(client, "sales.e2e", "newpass456").status_code == 200

    # khoá tài khoản → đăng nhập 401 & token hiện có bị từ chối ngay
    locked = client.patch(f"/users/{uid}", json={"active": False}, headers=admin)
    assert locked.status_code == 200 and locked.json()["active"] is False
    assert _login(client, "sales.e2e", "newpass456").status_code == 401
    assert client.get("/me", headers=h).status_code == 401
    # mở khoá → dùng lại được
    assert client.patch(f"/users/{uid}", json={"active": True}, headers=admin).status_code == 200
    assert _login(client, "sales.e2e", "newpass456").status_code == 200
    assert client.get("/me", headers=h).status_code == 200

    # xoá user → 204, đăng nhập 401, token cũ 401
    assert client.delete("/users/khong-co", headers=admin).status_code == 404
    assert client.delete(f"/users/{uid}", headers=admin).status_code == 204
    assert _login(client, "sales.e2e", "newpass456").status_code == 401
    assert client.get("/me", headers=h).status_code == 401
    assert all(u["id"] != uid for u in client.get("/users", headers=admin).json())

    logs = client.get("/audit-logs", params={"entityType": "user", "limit": 100}, headers=admin).json()
    actions = {l["action"] for l in logs if l["entityId"] == uid}
    assert {"Tạo người dùng", "Cập nhật người dùng", "Xoá người dùng"} <= actions


def test_user_self_protection_and_last_admin_rule(client, admin, staff):
    users = client.get("/users", headers=admin).json()
    admin_user = next(u for u in users if u["username"] == "admin")
    user_user = next(u for u in users if u["username"] == "user")

    # Không tự khoá/hạ quyền/xoá chính mình
    self_demote = client.patch(f"/users/{admin_user['id']}", json={"role": "staff"}, headers=admin)
    assert self_demote.status_code == 400 and "tự hạ quyền" in self_demote.json()["detail"]
    self_lock = client.patch(f"/users/{admin_user['id']}", json={"active": False}, headers=admin)
    assert self_lock.status_code == 400
    self_del = client.delete(f"/users/{admin_user['id']}", headers=admin)
    assert self_del.status_code == 400 and "xoá tài khoản đang đăng nhập" in self_del.json()["detail"]
    # Tự đổi tên vẫn được, rồi trả lại
    ok = client.patch(f"/users/{admin_user['id']}", json={"name": "Trần Minh Quân"}, headers=admin)
    assert ok.status_code == 200

    # Không thể xoá admin cuối cùng còn lại (dùng phiên admin thứ hai để thử xoá admin gốc)
    second = client.post(
        "/users",
        json={"username": "admin2", "name": "Admin Hai", "email": "admin2@tunforwarder.dev", "password": "123456", "role": "admin"},
        headers=admin,
    ).json()
    h2 = {"Authorization": f"Bearer {_login(client, 'admin2', '123456').json()['token']}"}
    # admin2 không phải self của admin gốc → được phép khoá admin gốc vì còn admin2
    locked = client.patch(f"/users/{admin_user['id']}", json={"active": False}, headers=h2)
    assert locked.status_code == 200 and locked.json()["active"] is False
    # nhưng token dev-admin của admin gốc bị từ chối khi đang khoá
    assert client.get("/me", headers=admin).status_code == 401
    # admin2 là admin hoạt động cuối cùng → không thể tự khoá/xoá/hạ quyền
    self_del2 = client.delete(f"/users/{second['id']}", headers=h2)
    assert self_del2.status_code == 400
    # mở khoá lại admin gốc bằng admin2
    assert client.patch(f"/users/{admin_user['id']}", json={"active": True}, headers=h2).status_code == 200
    assert client.get("/me", headers=admin).status_code == 200
    # dọn admin2
    assert client.delete(f"/users/{second['id']}", headers=admin).status_code == 204

    # tài khoản staff bị khoá → token dev-staff & login user bị 401, mở lại OK
    assert client.patch(f"/users/{user_user['id']}", json={"active": False}, headers=admin).status_code == 200
    assert client.get("/me", headers=staff).status_code == 401
    assert _login(client, "user", "123456").status_code == 401
    assert client.patch(f"/users/{user_user['id']}", json={"active": True}, headers=admin).status_code == 200
    assert client.get("/me", headers=staff).status_code == 200
