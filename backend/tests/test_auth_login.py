from app import middleware
from app.config import settings


def test_login_dev_admin_staff_and_email(client):
    r = client.post("/auth/login", json={"username": "admin", "password": "admin"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["token"] == "dev-admin" and body["user"]["role"] == "admin" and body["user"]["mode"] == "dev"
    assert body["user"]["name"] == "Trần Minh Quân" and body["user"]["email"] == "quan.tran@tunforwarder.dev"
    me = client.get("/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me.status_code == 200 and me.json()["role"] == "admin"

    s = client.post("/auth/login", json={"username": "staff", "password": "staff"})
    assert s.status_code == 200
    sm = s.json()
    assert sm["token"] == "dev-staff" and sm["user"]["role"] == "staff" and sm["user"]["name"] == "Nguyễn Thu Hà"
    assert sm["user"]["email"] == "ha.nguyen@tunforwarder.dev"

    e = client.post("/auth/login", json={"username": "ha.nguyen@tunforwarder.dev", "password": "staff"})
    assert e.status_code == 200 and e.json()["token"] == "dev-staff"
    e2 = client.post("/auth/login", json={"username": "QUAN.TRAN@tunforwarder.dev", "password": "admin"})
    assert e2.status_code == 200 and e2.json()["token"] == "dev-admin"


def test_login_dev_invalid_credentials_and_audit(client, admin):
    bad = client.post("/auth/login", json={"username": "admin", "password": "sai-mat-khau"})
    assert bad.status_code == 401 and "Sai tài khoản hoặc mật khẩu" in bad.json()["detail"]
    assert client.post("/auth/login", json={"username": "khong-co", "password": "admin"}).status_code == 401
    assert client.post("/auth/login", json={"username": "admin", "password": "staff"}).status_code == 401
    assert client.post("/auth/login", json={"username": "staff", "password": "admin"}).status_code == 401
    assert client.post("/auth/login", json={"username": "", "password": ""}).status_code == 422
    assert client.post("/auth/login", json={"username": "admin"}).status_code == 422

    logs = client.get("/audit-logs", params={"entityType": "auth"}, headers=admin).json()
    assert any(l["action"] == "Đăng nhập" and l["entityId"] == "quan.tran@tunforwarder.dev" for l in logs)


def test_login_rejected_in_oidc_mode(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_mode", "oidc")
    r = client.post("/auth/login", json={"username": "admin", "password": "admin"})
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
