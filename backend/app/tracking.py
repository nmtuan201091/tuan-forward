"""Tích hợp Traqo Ocean API (https://traqocontainer.com/developer) để theo dõi container.

- Có TRAQO_API_KEY → gọi live: GET {base}/container/{number}?sealine=SCAC (Bearer key).
- Không có key (hoặc TRAQO_USE_SANDBOX=true) → gọi sandbox không cần key: GET {base}/sandbox/container/...
- Sandbox lỗi mạng / 5xx → fallback dữ liệu mô phỏng cục bộ (mode=offline, source=local-demo) để dev/demo không bị chặn.
- Cache trong bộ nhớ theo (container, sealine, mode) để tiết kiệm quota (gói free Traqo: 4 slot/30 ngày, 30 req/phút).
"""
import json
import re
import time
from datetime import datetime, timedelta
from typing import Any

import httpx
from fastapi import HTTPException

from .config import settings

_CONTAINER_RE = re.compile(r"^[A-Z]{4}\d{7}$")
_SEALINE_RE = re.compile(r"^[A-Z]{4}$")

_cache: dict[str, tuple[float, dict]] = {}
_rate: dict[str, list[float]] = {}
_global_rate: list[float] = []
_LETTER_VALUES = {c: v for c, v in zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ", [10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 36, 37, 38])}

_SEALINE_NAMES = {
    "MAEU": "Maersk",
    "MSCU": "MSC",
    "CMDU": "CMA CGM",
    "HLCU": "Hapag-Lloyd",
    "COSU": "COSCO",
    "EGLV": "Evergreen",
    "ONEY": "ONE",
    "YMLU": "Yang Ming",
    "HDMU": "HMM",
    "ZIMU": "ZIM",
}


def reset_cache() -> None:
    _cache.clear()
    _rate.clear()
    _global_rate.clear()


def _redis_client():
    """Redis tùy chọn cho cache/quota phân tán (REDIS_URL); lỗi kết nối thì fallback bộ nhớ."""
    if not (settings.redis_url or "").strip():
        return None
    try:
        import redis

        return redis.Redis.from_url(settings.redis_url, decode_responses=True, socket_connect_timeout=1, socket_timeout=1)
    except Exception:  # noqa: BLE001
        return None


def is_valid_container(value: str) -> bool:
    """ISO 6346: 4 chữ + 6 số + check digit (không chỉ regex định dạng)."""
    number = (value or "").strip().upper()
    if not _CONTAINER_RE.match(number):
        return False
    total = 0
    for idx, ch in enumerate(number[:10]):
        val = _LETTER_VALUES[ch] if ch.isalpha() else int(ch)
        total += val * (2 ** idx)
    return total % 11 % 10 == int(number[-1])


def check_rate_limit(user_key: str, limit_per_minute: int | None = None) -> None:
    limit = settings.traqo_user_rate_per_minute if limit_per_minute is None else int(limit_per_minute)
    global_limit = int(settings.traqo_global_rate_per_minute)
    now = time.monotonic()
    client = _redis_client()
    if client is not None:
        minute = int(time.time() // 60)
        try:
            gkey = f"traqo:rate:global:{minute}"
            gcount = int(client.incr(gkey))
            if gcount == 1:
                client.expire(gkey, 70)
            ukey = f"traqo:rate:user:{minute}:{user_key}"
            ucount = int(client.incr(ukey))
            if ucount == 1:
                client.expire(ukey, 70)
            if (limit > 0 and ucount > limit) or (global_limit > 0 and gcount > global_limit):
                raise HTTPException(429, "Tra cứu container quá nhanh hoặc đã hết hạn mức chung — thử lại sau ít phút.")
            return
        except HTTPException:
            raise
        except Exception:  # noqa: BLE001
            # Redis lỗi → fallback in-memory
            pass
    recent = [t for t in _rate.get(user_key, []) if now - t < 60]
    recent_global = [t for t in _global_rate if now - t < 60]
    if (limit > 0 and len(recent) >= limit) or (global_limit > 0 and len(recent_global) >= global_limit):
        raise HTTPException(429, "Tra cứu container quá nhanh hoặc đã hết hạn mức chung — thử lại sau ít phút.")
    if limit > 0:
        recent.append(now)
        _rate[user_key] = recent
    if global_limit > 0:
        recent_global.append(now)
        _global_rate.clear()
        _global_rate.extend(recent_global)


def is_valid_sealine(value: str) -> bool:
    return bool(_SEALINE_RE.match((value or "").strip().upper()))


def _to_float(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _to_int(value: Any) -> int | None:
    if value is None or value == "":
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _normalize(container: str, sealine: str, payload: dict, requested_mode: str, cached: bool, source: str = "traqo") -> dict:
    data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
    containers: list[dict] = []
    for c in data.get("containers_table") or []:
        if isinstance(c, dict):
            containers.append(
                {
                    "container_number": str(c.get("container_number") or c.get("container") or ""),
                    "iso_code": str(c.get("iso_code") or ""),
                    "size_type": str(c.get("size_type") or ""),
                    "status": str(c.get("status") or ""),
                    "description": str(c.get("container_description") or ""),
                }
            )
    locations: list[dict] = []
    for loc in data.get("locations_table") or []:
        if isinstance(loc, dict):
            locations.append(
                {
                    "name": str(loc.get("location") or loc.get("name") or ""),
                    "country": str(loc.get("country") or ""),
                    "locode": str(loc.get("locode") or ""),
                    "lat": _to_float(loc.get("lat") if loc.get("lat") is not None else loc.get("latitude")),
                    "lng": _to_float(loc.get("lng") if loc.get("lng") is not None else loc.get("longitude")),
                }
            )
    voyage_plan: list[dict] = []
    for v in data.get("voyage_plan_table") or []:
        if isinstance(v, dict):
            voyage_plan.append(
                {
                    "port": str(v.get("port") or ""),
                    "locode": str(v.get("locode") or ""),
                    "vessel": str(v.get("vessel") or ""),
                    "voyage": str(v.get("voyage") or ""),
                    "atd": str(v.get("atd") or ""),
                    "leg": str(v.get("leg") or v.get("phase") or ""),
                    "date": str(v.get("date") or ""),
                }
            )
    note_parts = [str(payload.get("note") or "").strip()]
    warnings = payload.get("warnings")
    if isinstance(warnings, list) and warnings:
        note_parts.append("Cảnh báo: " + "; ".join(str(w) for w in warnings[:3]))
    return {
        "container_number": str(data.get("reference_number") or container),
        "sealine": str(data.get("sealine") or sealine),
        "sealine_name": str(data.get("sealine_name") or _SEALINE_NAMES.get(sealine, "")),
        "status": str(data.get("status") or "UNKNOWN"),
        "origin": str(data.get("origin") or ""),
        "destination": str(data.get("destination") or ""),
        "eta": str(data.get("eta") or ""),
        "ata": str(data.get("ata") or ""),
        "total_days": _to_int(data.get("total_days")),
        "remaining_days": _to_int(data.get("remaining_days")),
        "is_active": bool(data.get("is_active")),
        "is_delayed": bool(data.get("is_delayed")),
        "last_updated_at": str(data.get("last_synced_at") or data.get("last_updated_at") or ""),
        "mode": str(payload.get("mode") or requested_mode),
        "source": source,
        "note": " · ".join(p for p in note_parts if p),
        "cached": cached,
        "containers": containers,
        "locations": locations,
        "voyage_plan": voyage_plan,
    }


def _local_demo(container: str, sealine: str) -> dict:
    """Dữ liệu mô phỏng cục bộ khi sandbox Traqo không kết nối được (offline fallback)."""
    code = sealine or "MAEU"
    now = datetime.now()
    eta = now + timedelta(days=18)
    fmt = "%Y-%m-%d %H:%M:%S"
    return {
        "mode": "offline",
        "source": "local-demo",
        "note": "Chưa gọi được Traqo sandbox — hiển thị dữ liệu mô phỏng cục bộ (chưa phải dữ liệu thật).",
        "data": {
            "reference_number": container,
            "shipment_type": "Container",
            "sealine": code,
            "sealine_name": _SEALINE_NAMES.get(code, code),
            "status": "IN_TRANSIT",
            "origin": "Port of Hai Phong, Vietnam",
            "destination": "Port of Los Angeles, United States",
            "eta": eta.strftime(fmt),
            "ata": None,
            "total_days": 30,
            "remaining_days": 18,
            "is_active": True,
            "is_delayed": False,
            "last_synced_at": now.strftime(fmt),
            "containers_table": [
                {
                    "container_number": container,
                    "iso_code": "45G1",
                    "size_type": "40HC",
                    "status": "IN_TRANSIT",
                    "container_description": "40ft High Cube General Purpose",
                }
            ],
            "locations_table": [
                {"location": "Port of Hai Phong", "country": "Vietnam", "locode": "VNHPH", "lat": "20.856", "lng": "106.724"},
                {"location": "Port of Singapore", "country": "Singapore", "locode": "SGSIN", "lat": "1.264", "lng": "103.84"},
                {"location": "Port of Los Angeles", "country": "United States", "locode": "USLAX", "lat": "33.7395", "lng": "-118.2597"},
            ],
            "voyage_plan_table": [
                {
                    "port": "Port of Hai Phong",
                    "locode": "VNHPH",
                    "vessel": "MAERSK SAMPLE",
                    "voyage": "000E",
                    "atd": (now - timedelta(days=12)).strftime(fmt),
                    "leg": "pol",
                    "date": (now - timedelta(days=12)).strftime(fmt),
                },
                {
                    "port": "Port of Singapore",
                    "locode": "SGSIN",
                    "vessel": "MAERSK SAMPLE",
                    "voyage": "000E",
                    "atd": (now - timedelta(days=5)).strftime(fmt),
                    "leg": "t/s",
                    "date": (now - timedelta(days=5)).strftime(fmt),
                },
                {
                    "port": "Port of Los Angeles",
                    "locode": "USLAX",
                    "vessel": "MAERSK SAMPLE",
                    "voyage": "000E",
                    "atd": eta.strftime(fmt),
                    "leg": "pod",
                    "date": eta.strftime(fmt),
                },
            ],
        },
    }


def _offline(container: str, sealine: str) -> dict:
    return _normalize(container, sealine, _local_demo(container, sealine), "offline", False, source="local-demo")


def fetch_container_tracking(container: str, sealine: str = "") -> dict:
    container = container.strip().upper()
    sealine = sealine.strip().upper()
    if settings.is_production:
        # Production không tự rơi về sandbox/offline demo
        if not settings.traqo_api_key:
            raise HTTPException(503, "Traqo chưa cấu hình TRAQO_API_KEY cho production.")
        if settings.traqo_use_sandbox:
            raise HTTPException(503, "TRAQO_USE_SANDBOX không được bật trong production — cần dữ liệu live.")
    mode = "sandbox" if (settings.traqo_use_sandbox or not settings.traqo_api_key) else "live"
    cache_key = f"{container}|{sealine}|{mode}"
    now = time.monotonic()
    # Redis cache phân tán (nếu cấu hình) trước, rồi cache bộ nhớ
    redis_cache = _redis_client()
    if redis_cache is not None:
        try:
            raw_cached = redis_cache.get(f"{settings.traqo_cache_prefix}{cache_key}")
            if raw_cached:
                cached_payload = json.loads(raw_cached)
                if isinstance(cached_payload, dict):
                    return {**cached_payload, "cached": True}
        except Exception:  # noqa: BLE001
            pass
    hit = _cache.get(cache_key)
    if hit and now < hit[0]:
        return {**hit[1], "cached": True}

    base = (settings.traqo_base_url or "https://traqocontainer.com/api/v1").rstrip("/")
    url = f"{base}/sandbox/container/{container}" if mode == "sandbox" else f"{base}/container/{container}"
    params = {"sealine": sealine} if sealine else None
    headers = {"Accept": "application/json"}
    if settings.traqo_api_key:
        headers["Authorization"] = f"Bearer {settings.traqo_api_key}"

    try:
        with httpx.Client(timeout=settings.traqo_timeout_seconds) as client:
            resp = client.get(url, params=params, headers=headers)
    except httpx.HTTPError as exc:
        if mode == "sandbox":
            return _offline(container, sealine)
        raise HTTPException(502, f"Không kết nối được Traqo API ({exc.__class__.__name__}).") from exc

    if resp.status_code >= 400:
        if mode == "sandbox" and resp.status_code >= 500:
            return _offline(container, sealine)
        if resp.status_code == 404:
            raise HTTPException(404, f"Không tìm thấy container '{container}' trên Traqo (hoặc sai sealine).")
        if resp.status_code == 402:
            raise HTTPException(402, "Traqo báo hết slot/chu kỳ (HTTP 402) — kiểm tra plan/usage trên Traqo.")
        if resp.status_code == 429:
            retry_after = resp.headers.get("Retry-After", "60") if resp.headers else "60"
            raise HTTPException(429, "Traqo giới hạn tốc độ (HTTP 429) — thử lại sau ít phút.", headers={"Retry-After": retry_after})
        if resp.status_code in (401, 403):
            raise HTTPException(502, f"Traqo API từ chối xác thực (HTTP {resp.status_code}) — kiểm tra TRAQO_API_KEY.")
        raise HTTPException(502, f"Traqo API trả lỗi HTTP {resp.status_code}.")

    try:
        payload = resp.json()
    except ValueError as exc:
        raise HTTPException(502, "Traqo API trả về dữ liệu không phải JSON.") from exc
    if not isinstance(payload, dict) or payload.get("success") is False:
        message = payload.get("message") if isinstance(payload, dict) else ""
        raise HTTPException(502, f"Traqo trả về lỗi: {message or 'không rõ'}.")

    result = _normalize(container, sealine, payload, mode, False, source="traqo")
    if settings.traqo_cache_ttl_seconds > 0:
        _cache[cache_key] = (now + settings.traqo_cache_ttl_seconds, result)
        if redis_cache is not None:
            try:
                redis_cache.setex(f"{settings.traqo_cache_prefix}{cache_key}", int(settings.traqo_cache_ttl_seconds), json.dumps(result, ensure_ascii=False, default=str))
            except Exception:  # noqa: BLE001
                pass
        # Giới hạn cache: xoá hết hạn trước, nếu vẫn quá lớn thì bỏ entry cũ nhất
        if len(_cache) > max(1, int(settings.traqo_cache_max_entries)):
            expired = [k for k, (expires, _v) in _cache.items() if expires <= now]
            for k in expired:
                _cache.pop(k, None)
            if len(_cache) > max(1, int(settings.traqo_cache_max_entries)):
                for k, _v in sorted(_cache.items(), key=lambda kv: kv[1][0])[: len(_cache) - max(1, int(settings.traqo_cache_max_entries))]:
                    _cache.pop(k, None)
    return result
