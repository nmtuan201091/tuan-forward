from app import middleware
from app.config import settings


def test_security_headers_and_request_id(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.headers.get("x-content-type-options") == "nosniff"
    assert r.headers.get("x-frame-options") == "DENY"
    assert r.headers.get("referrer-policy") == "no-referrer"
    assert "geolocation=()" in (r.headers.get("permissions-policy") or "")
    assert r.headers.get("x-request-id")
    assert r.headers.get("content-security-policy") == "default-src 'none'; frame-ancestors 'none'"

    # Swagger/OpenAPI không bị CSP chặn
    r2 = client.get("/openapi.json")
    assert r2.status_code == 200
    assert "content-security-policy" not in r2.headers


def test_rate_limit_and_retry_after(client, monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_per_minute", 2)
    middleware.reset_rate_limits()
    try:
        headers = {"Authorization": "Bearer dev-admin"}
        assert client.get("/operations", headers=headers).status_code == 200
        assert client.get("/operations", headers=headers).status_code == 200
        blocked = client.get("/operations", headers=headers)
        assert blocked.status_code == 429
        assert blocked.headers.get("retry-after") == "60"
        assert "Quá nhiều yêu cầu" in blocked.json()["detail"]
        # Cùng IP, request khác cũng bị chặn trong cửa sổ
        assert client.get("/me", headers=headers).status_code == 429
    finally:
        middleware.reset_rate_limits()
