from app import middleware
from app.config import settings


def test_login_dev_admin_user_and_aliases(client):
    # admin / 123456
    r = client.post("/auth/login", json={"username": "admin", "password": "123456"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["token"] == "dev-usr-001" and body["user"]["role"] == "admin" and body["user"]["mode"] == "dev"
    assert body["user"]["name"] == "Trần Minh Quân" and body["user"]["email"] == "quan.tran@tunforwarder.dev"
    me = client.get("/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me.status_code == 200 and me.json()["role"] == "admin"
    # alias legacy dev-admin/dev-staff vẫn dùng được (E2E/script cũ)
    assert client.get("/me", headers={"Authorization": "Bearer dev-admin"}).json()["role"] == "admin"
    assert client.get("/me", headers={"Authorization": "Bearer dev-staff"}).json()["role"] == "staff"

    # user / 123456 (không phân biệt hoa/thường)
    s = client.post("/auth/login", json={"username": "user", "password": "123456"})
    assert s.status_code == 200
    sm = s.json()
    assert sm["token"] == "dev-usr-002" and sm["user"]["role"] == "staff" and sm["user"]["name"] == "Nguyễn Thu Hà"
    assert sm["user"]["email"] == "ha.nguyen@tunforwarder.dev"
    assert client.post("/auth/login", json={"username": "User", "password": "123456"}).json()["token"] == "dev-usr-002"
    assert client.post("/auth/login", json={"username": "Admin", "password": "123456"}).json()["token"] == "dev-usr-001"
    # alias staff & email demo
    assert client.post("/auth/login", json={"username": "staff", "password": "123456"}).json()["token"] == "dev-usr-002"
    assert client.post("/auth/login", json={"username": "admin@tunforwarder.dev", "password": "123456"}).json()["token"] == "dev-usr-001"
    assert client.post("/auth/login", json={"username": "user@tunforwarder.dev", "password": "123456"}).json()["token"] == "dev-usr-002"
    assert client.post("/auth/login", json={"username": "quan.tran@tunforwarder.dev", "password": "123456"}).json()["token"] == "dev-usr-001"
    assert client.post("/auth/login", json={"username": "ha.nguyen@tunforwarder.dev", "password": "123456"}).json()["token"] == "dev-usr-002"


def test_login_dev_invalid_credentials_and_audit(client, admin):
    # mật khẩu cũ admin/admin, staff/staff, user/user không còn dùng được
    assert client.post("/auth/login", json={"username": "admin", "password": "admin"}).status_code == 401
    assert client.post("/auth/login", json={"username": "staff", "password": "staff"}).status_code == 401
    assert client.post("/auth/login", json={"username": "user", "password": "user"}).status_code == 401
    bad = client.post("/auth/login", json={"username": "admin", "password": "sai-mat-khau"})
    assert bad.status_code == 401 and "Sai tài khoản hoặc mật khẩu" in bad.json()["detail"]
    assert client.post("/auth/login", json={"username": "khong-co", "password": "123456"}).status_code == 401
    assert client.post("/auth/login", json={"username": "user", "password": "sai-mat-khau"}).status_code == 401
    assert client.post("/auth/login", json={"username": "", "password": ""}).status_code == 422
    assert client.post("/auth/login", json={"username": "admin"}).status_code == 422

    logs = client.get("/audit-logs", params={"entityType": "auth"}, headers=admin).json()
    assert any(l["action"] == "Đăng nhập" and l["entityId"] == "quan.tran@tunforwarder.dev" for l in logs)


def test_login_rejected_in_oidc_mode(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_mode", "oidc")
    r = client.post("/auth/login", json={"username": "admin", "password": "123456"})
    assert r.status_code == 400 and "SSO" in r.json()["detail"]


def test_login_rate_limited(client, monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_login_per_minute", 2)
    middleware.reset_rate_limits()
    try:
        assert client.post("/auth/login", json={"username": "admin", "password": "x"}).status_code == 401
        assert client.post("/auth/login", json={"username": "admin", "password": "x"}).status_code == 401
        blocked = client.post("/auth/login", json={"username": "admin", "password": "x"})
        assert blocked.status_code == 429 and blocked.headers.get("retry-after") == "60"
    finally:
        middleware.reset_rate_limits()
