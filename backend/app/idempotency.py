"""Hỗ trợ Idempotency-Key cho các API ghi giao dịch (payment/approval)."""
import hashlib
import json
from datetime import datetime

from fastapi import HTTPException

from . import models


def normalize_key(key: str | None) -> str:
    key = (key or "").strip()
    if len(key) > 120:
        raise HTTPException(400, "Idempotency-Key tối đa 120 ký tự.")
    return key


def request_hash(payload) -> str:
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def replay(db, key: str | None, user, method: str, path: str, payload) -> dict | None:
    key = normalize_key(key)
    if not key:
        return None
    row = db.get(models.IdempotencyKey, key)
    if row is None:
        return None
    user_id = getattr(user, "user_id", "") or ""
    if row.user_id != user_id or row.method != method or row.path != path[:300]:
        raise HTTPException(409, "Idempotency-Key đã được dùng cho request hoặc người dùng khác.")
    if row.request_hash != request_hash(payload):
        raise HTTPException(409, "Idempotency-Key đã được dùng với payload khác.")
    return row.response


def remember(db, key: str | None, user, method: str, path: str, payload, status_code: int, response: dict) -> None:
    key = normalize_key(key)
    if not key:
        return
    db.add(
        models.IdempotencyKey(
            key=key,
            user_id=getattr(user, "user_id", "") or "",
            method=method,
            path=path[:300],
            request_hash=request_hash(payload),
            status_code=status_code,
            response=response,
            created_at=datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
        )
    )
