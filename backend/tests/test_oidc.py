"""Kiểm thử xác minh OIDC JWT/JWKS không cần IdP thật: sinh khoá RSA, giả lập JWKS client + discovery."""
import time
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException

from app import auth
from app.config import settings

ISSUER = "http://issuer.test/realms/tunforwarder"
AUDIENCE = "tunforwarder-web"


def _gen_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


PRIVATE_KEY = _gen_key()
PUBLIC_KEY = PRIVATE_KEY.public_key()
OTHER_PRIVATE_KEY = _gen_key()


class FakeJWKClient:
    def __init__(self, key):
        self.key = key

    def get_signing_key_from_jwt(self, token):
        return SimpleNamespace(key=self.key)


@pytest.fixture
def oidc_settings(monkeypatch):
    monkeypatch.setattr(settings, "auth_mode", "oidc")
    monkeypatch.setattr(settings, "oidc_issuer", ISSUER)
    monkeypatch.setattr(settings, "oidc_audience", AUDIENCE)
    monkeypatch.setattr(settings, "oidc_jwks_url", "http://issuer.test/jwks")
    monkeypatch.setattr(settings, "oidc_role_claim", "roles")
    monkeypatch.setattr(auth, "_oidc_config", None)
    monkeypatch.setattr(auth, "_jwk_client", lambda url: FakeJWKClient(PUBLIC_KEY))
    return settings


def make_token(private_key=PRIVATE_KEY, **overrides):
    now = int(time.time())
    payload = {
        "sub": "user-1",
        "iss": ISSUER,
        "aud": AUDIENCE,
        "iat": now,
        "exp": now + 300,
        "name": "Quản Trị OIDC",
        "email": "admin@tunforwarder.test",
        "roles": ["admin"],
    }
    payload.update(overrides)
    return jwt.encode(payload, private_key, algorithm="RS256")


def test_oidc_valid_admin_token_from_roles(oidc_settings):
    user = auth._verify_oidc(make_token())
    assert user.role == "admin" and user.mode == "oidc"
    assert user.name == "Quản Trị OIDC" and user.email == "admin@tunforwarder.test"


def test_oidc_staff_role_from_realm_access(oidc_settings):
    token = make_token(roles=[], realm_access={"roles": ["staff"]})
    user = auth._verify_oidc(token)
    assert user.role == "staff"


def test_oidc_admin_alias_role(oidc_settings):
    user = auth._verify_oidc(make_token(roles=["logistics-admin"], name="Alias Admin"))
    assert user.role == "admin" and user.name == "Alias Admin"


def test_oidc_invalid_signature(oidc_settings):
    with pytest.raises(HTTPException) as exc:
        auth._verify_oidc(make_token(private_key=OTHER_PRIVATE_KEY))
    assert exc.value.status_code == 401


def test_oidc_expired_token(oidc_settings):
    now = int(time.time())
    with pytest.raises(HTTPException) as exc:
        auth._verify_oidc(make_token(iat=now - 600, exp=now - 60))
    assert exc.value.status_code == 401


def test_oidc_wrong_issuer_and_audience(oidc_settings):
    with pytest.raises(HTTPException) as e1:
        auth._verify_oidc(make_token(iss="http://evil.test/realms/tunforwarder"))
    assert e1.value.status_code == 401
    with pytest.raises(HTTPException) as e2:
        auth._verify_oidc(make_token(aud="another-client"))
    assert e2.value.status_code == 401


def test_oidc_discovery_when_jwks_url_missing(monkeypatch, oidc_settings):
    monkeypatch.setattr(settings, "oidc_jwks_url", "")
    seen = {}

    class FakeResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {"jwks_uri": "http://issuer.test/discovered/jwks"}

    class FakeClient:
        def __init__(self, *a, **k):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def get(self, url):
            seen["url"] = url
            return FakeResp()

    monkeypatch.setattr(auth.httpx, "Client", FakeClient)
    assert auth._jwks_url() == "http://issuer.test/discovered/jwks"
    assert seen["url"] == ISSUER + "/.well-known/openid-configuration"


def test_oidc_me_endpoint_and_admin_enforcement(client, oidc_settings):
    admin_token = make_token()
    r = client.get("/me", headers={"Authorization": f"Bearer {admin_token}"})
    assert r.status_code == 200
    body = r.json()
    assert body["role"] == "admin" and body["mode"] == "oidc" and body["name"] == "Quản Trị OIDC"

    staff_token = make_token(roles=["staff"], name="Nhân Viên OIDC")
    r2 = client.get("/me", headers={"Authorization": f"Bearer {staff_token}"})
    assert r2.status_code == 200 and r2.json()["role"] == "staff"

    assert client.get("/me").status_code == 401
    assert client.get("/me", headers={"Authorization": "Bearer dev-admin"}).status_code == 401

    # Staff không được gọi endpoint admin; admin qua được phân quyền (404 vì id không tồn tại)
    assert client.delete("/shipments/SHP-261201", headers={"Authorization": f"Bearer {staff_token}"}).status_code == 403
    assert client.delete("/shipments/khong-co", headers={"Authorization": f"Bearer {admin_token}"}).status_code == 404
    # Staff gọi endpoint thường OK
    assert client.get("/shipments", headers={"Authorization": f"Bearer {staff_token}"}).status_code == 200
    assert client.get("/operations", headers={"Authorization": f"Bearer {staff_token}"}).status_code == 200
