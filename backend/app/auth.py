import re
import secrets
from dataclasses import dataclass

import httpx
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

from .config import settings

DEV_USERS: dict[str, dict[str, str]] = {
    "dev-admin": {"name": "Trần Minh Quân", "email": "quan.tran@tunforwarder.dev", "role": "admin"},
    "dev-staff": {"name": "Nguyễn Thu Hà", "email": "ha.nguyen@tunforwarder.dev", "role": "staff"},
}

_bearer = HTTPBearer(auto_error=False)
_oidc_config: dict | None = None
_jwk_clients: dict[str, PyJWKClient] = {}


@dataclass
class CurrentUser:
    name: str
    email: str
    role: str
    mode: str = "dev"


def _jwks_url() -> str:
    global _oidc_config
    if settings.oidc_jwks_url:
        return settings.oidc_jwks_url
    if not settings.oidc_issuer:
        raise HTTPException(500, "AUTH_MODE=oidc nhưng thiếu OIDC_ISSUER/OIDC_JWKS_URL.")
    if _oidc_config is None:
        url = settings.oidc_issuer.rstrip("/") + "/.well-known/openid-configuration"
        try:
            with httpx.Client(timeout=10) as client:
                resp = client.get(url)
                resp.raise_for_status()
                _oidc_config = resp.json()
        except Exception as exc:  # pragma: no cover - lỗi mạng/cấu hình OIDC
            raise HTTPException(503, f"Không lấy được cấu hình OIDC: {exc}") from exc
    return str(_oidc_config["jwks_uri"])


def _jwk_client(jwks_url: str) -> PyJWKClient:
    client = _jwk_clients.get(jwks_url)
    if client is None:
        client = PyJWKClient(jwks_url, cache_keys=True)
        _jwk_clients[jwks_url] = client
    return client


def _verify_oidc(token: str) -> CurrentUser:
    try:
        signing_key = _jwk_client(_jwks_url()).get_signing_key_from_jwt(token).key
        options = {"verify_aud": bool(settings.oidc_audience)}
        payload = jwt.decode(
            token,
            signing_key,
            algorithms=["RS256", "ES256", "PS256"],
            audience=settings.oidc_audience or None,
            issuer=settings.oidc_issuer or None,
            options=options,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(401, f"Token OIDC không hợp lệ: {exc}") from exc

    roles = payload.get(settings.oidc_role_claim)
    if roles is None:
        realm = payload.get("realm_access") or {}
        roles = realm.get("roles") if isinstance(realm, dict) else None
    if isinstance(roles, str):
        role_list = re.split(r"[\s,]+", roles)
    elif isinstance(roles, list):
        role_list = [str(r) for r in roles]
    else:
        role_list = []
    role = "admin" if any(r.lower() in settings.admin_roles for r in role_list) else "staff"

    name = payload.get("name") or payload.get("preferred_username") or payload.get("sub") or "OIDC user"
    return CurrentUser(name=str(name), email=str(payload.get("email") or ""), role=role, mode="oidc")


def get_current_user(cred: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> CurrentUser:
    if cred is None or not cred.credentials:
        raise HTTPException(401, "Thiếu Authorization: Bearer <token>.", headers={"WWW-Authenticate": "Bearer"})
    token = cred.credentials
    if settings.auth_mode == "dev":
        dev_user = DEV_USERS.get(token)
        if not dev_user:
            raise HTTPException(401, "Token dev không hợp lệ (dùng dev-admin hoặc dev-staff).")
        return CurrentUser(**dev_user, mode="dev")
    return _verify_oidc(token)


def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if user.role != "admin":
        raise HTTPException(403, "Chỉ Quản trị (admin) được thực hiện thao tác này.")
    return user


def authenticate_dev(username: str, password: str) -> tuple[CurrentUser, str] | None:
    """Đăng nhập cục bộ chế độ dev.

    Tài khoản mặc định: admin / 123456 (Quản trị) và user / 123456 (Nhân viên; alias staff).
    Chấp nhận thêm email demo: quan.tran@tunforwarder.dev (admin), ha.nguyen@tunforwarder.dev (staff),
    admin@tunforwarder.dev, user@tunforwarder.dev. Username không phân biệt hoa/thường.
    """
    key = username.strip().lower()
    for token, info in DEV_USERS.items():
        short = token.removeprefix("dev-")  # admin | staff
        if info["role"] == "admin":
            aliases = {"admin", "admin@tunforwarder.dev", info["email"].lower()}
            expected = settings.dev_admin_password
        else:
            aliases = {"user", "staff", "user@tunforwarder.dev", info["email"].lower()}
            expected = settings.dev_user_password
        if key in aliases and secrets.compare_digest(password, expected):
            return CurrentUser(name=info["name"], email=info["email"], role=info["role"], mode="dev"), token
    return None
