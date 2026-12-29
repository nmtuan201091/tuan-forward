import re
from dataclasses import dataclass, field

import httpx
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models
from .config import settings
from .database import SessionLocal
from .passwords import verify_password
from .rbac import parse_ops_ids

_bearer = HTTPBearer(auto_error=False)
_oidc_config: dict | None = None
_jwk_clients: dict[str, PyJWKClient] = {}


@dataclass
class CurrentUser:
    name: str
    email: str
    role: str
    mode: str = "dev"
    user_id: str = ""
    expires_at: float = 0.0
    ops_ids: list[str] = field(default_factory=list)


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
    exp = payload.get("exp")
    return CurrentUser(
        name=str(name),
        email=str(payload.get("email") or ""),
        role=role,
        mode="oidc",
        user_id=str(payload.get("sub") or ""),
        expires_at=float(exp) if isinstance(exp, (int, float)) else 0.0,
    )


def _resolve_dev_user(token: str, db: Session) -> CurrentUser | None:
    """Token dev: `dev-{user.id}` (do /auth/login cấp) hoặc alias cũ `dev-admin`/`dev-staff`."""
    user = None
    if token in ("dev-admin", "dev-staff"):
        username = "admin" if token == "dev-admin" else "user"
        user = db.scalars(select(models.User).where(models.User.username == username)).first()
    elif token.startswith("dev-"):
        user = db.get(models.User, token[4:])
    if user is None or not user.active:
        return None
    return CurrentUser(
        name=user.name,
        email=user.email,
        role=user.role,
        mode="dev",
        user_id=user.id,
        ops_ids=parse_ops_ids(user.ops_ids),
    )


def get_current_user(cred: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> CurrentUser:
    if cred is None or not cred.credentials:
        raise HTTPException(401, "Thiếu Authorization: Bearer <token>.", headers={"WWW-Authenticate": "Bearer"})
    token = cred.credentials
    if settings.auth_mode == "dev":
        # Mở session ngắn và đóng ngay — không giữ DB connection suốt SSE stream
        with SessionLocal() as db:
            dev_user = _resolve_dev_user(token, db)
        if dev_user is None:
            raise HTTPException(401, "Token dev không hợp lệ hoặc tài khoản đã bị khoá.")
        return dev_user
    user = _verify_oidc(token)
    # OIDC không tự quản lý ops scope: nếu có user nội bộ trùng email thì lấy ops_ids từ đó.
    if user.mode == "oidc" and user.email:
        try:
            with SessionLocal() as db:
                local = db.scalars(
                    select(models.User).where(
                        func.lower(models.User.email) == user.email.strip().lower(),
                        models.User.active.is_(True),
                    )
                ).first()
                if local is not None:
                    user.ops_ids = parse_ops_ids(local.ops_ids)
        except Exception:  # noqa: BLE001 - không chặn đăng nhập nếu DB chưa sẵn sàng
            pass
    return user


def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if user.role != "admin":
        raise HTTPException(403, "Chỉ Quản trị (admin) được thực hiện thao tác này.")
    return user


def authenticate_dev(username: str, password: str, db: Session) -> tuple[CurrentUser, str] | None:
    """Đăng nhập cục bộ (bảng users).

    Chấp nhận username hoặc email (không phân biệt hoa/thường); alias cũ `staff` → username `user`,
    `admin@tunforwarder.dev` → `admin`, `user@tunforwarder.dev` → `user`. Trả (CurrentUser, token `dev-{id}`).
    """
    key = username.strip().lower()
    rows = db.scalars(select(models.User)).all()
    match = next((u for u in rows if u.username.lower() == key or u.email.lower() == key), None)
    if match is None:
        alias = {"staff": "user", "admin@tunforwarder.dev": "admin", "user@tunforwarder.dev": "user"}.get(key)
        if alias:
            match = next((u for u in rows if u.username.lower() == alias), None)
    if match is None or not match.active or not verify_password(password, match.password_hash):
        return None
    return (
        CurrentUser(
            name=match.name,
            email=match.email,
            role=match.role,
            mode="dev",
            user_id=match.id,
            ops_ids=parse_ops_ids(match.ops_ids),
        ),
        f"dev-{match.id}",
    )
