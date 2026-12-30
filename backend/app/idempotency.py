"""Hỗ trợ Idempotency-Key cho các API ghi giao dịch (payment/approval).

Claim nguyên tử: chèn row key với response rỗng ngay trong transaction nghiệp vụ trước side effect.
- Request thứ 2 cùng key/payload: nếu row đã có response → replay; nếu còn đang xử lý → 409.
- Nếu transaction đầu rollback (lỗi/validation) → row claim cũng rollback, client retry được.
- Hỗ trợ key người dùng (user_id/email) + method + path + request_hash.
"""
import hashlib
import json
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from . import models


def normalize_key(key: str | None) -> str:
    key = (key or "").strip()
    if len(key) > 120:
        raise HTTPException(400, "Idempotency-Key tối đa 120 ký tự.")
    return key


def request_hash(payload) -> str:
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _user_key(user) -> str:
    return str(getattr(user, "user_id", "") or (getattr(user, "email", "") or "").strip().lower() or getattr(user, "name", "")).strip()


def _replay_row(row, user, method: str, path: str, payload) -> dict | None:
    if row.user_id != _user_key(user) or row.method != method or row.path != path[:300]:
        raise HTTPException(409, "Idempotency-Key đã được dùng cho request hoặc người dùng khác.")
    if row.request_hash != request_hash(payload):
        raise HTTPException(409, "Idempotency-Key đã được dùng với payload khác.")
    if row.response:
        return row.response
    raise HTTPException(409, "Idempotency-Key đang được xử lý — vui lòng thử lại sau.")


def replay(db, key: str | None, user, method: str, path: str, payload) -> dict | None:
    """Đọc response cũ nếu key đã hoàn tất; không tạo claim (tương thích caller cũ)."""
    key = normalize_key(key)
    if not key:
        return None
    row = db.get(models.IdempotencyKey, key)
    if row is None:
        return None
    return _replay_row(row, user, method, path, payload)


def claim(db, key: str | None, user, method: str, path: str, payload) -> dict | None:
    """Claim key nguyên tử trước side effect. Trả response nếu đã replay; None nếu claim mới (hoặc không có key)."""
    key = normalize_key(key)
    if not key:
        return None
    existing = db.get(models.IdempotencyKey, key)
    if existing is not None:
        return _replay_row(existing, user, method, path, payload)
    row = models.IdempotencyKey(
        key=key,
        user_id=_user_key(user),
        method=method,
        path=path[:300],
        request_hash=request_hash(payload),
        status_code=0,
        response={},
        created_at=datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
    )
    db.add(row)
    try:
        db.flush()
    except IntegrityError:
        # Request khác vừa thắng race claim key này; đọc lại row của họ
        db.rollback()
        existing = db.get(models.IdempotencyKey, key)
        if existing is None:
            raise HTTPException(409, "Idempotency-Key đang được xử lý — vui lòng thử lại sau.")
        return _replay_row(existing, user, method, path, payload)
    return None


def remember(db, key: str | None, user, method: str, path: str, payload, status_code: int, response: dict) -> None:
    """Ghi response vào row đã claim (hoặc tạo mới nếu caller cũ không gọi claim)."""
    key = normalize_key(key)
    if not key:
        return
    row = db.get(models.IdempotencyKey, key)
    if row is None:
        row = models.IdempotencyKey(
            key=key,
            user_id=_user_key(user),
            method=method,
            path=path[:300],
            request_hash=request_hash(payload),
            status_code=status_code,
            response=response,
            created_at=datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
        )
        db.add(row)
    else:
        row.status_code = status_code
        row.response = response
