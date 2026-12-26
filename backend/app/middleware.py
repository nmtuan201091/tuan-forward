"""Middleware vận hành: structured access log, request id, security headers, rate limit trong bộ nhớ."""
import json
import logging
import time
import uuid
from collections import defaultdict, deque

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response

from .config import settings

access_logger = logging.getLogger("logiai.access")
if not access_logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(message)s"))
    access_logger.addHandler(_handler)
    access_logger.setLevel(logging.INFO)
    access_logger.propagate = False

# Cửa sổ trượt 60 giây theo (bucket, IP). Chỉ trong 1 tiến trình — multi-worker cần Redis.
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)

_DOCS_PATHS = {"/docs", "/redoc", "/openapi.json", "/docs/oauth2-redirect"}


def reset_rate_limits() -> None:
    _rate_buckets.clear()


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _bucket_for(request: Request) -> tuple[str, int]:
    if request.url.path == "/auth/login" and request.method == "POST":
        return "login", settings.rate_limit_login_per_minute
    if "/documents" in request.url.path and request.method == "POST":
        return "upload", settings.rate_limit_upload_per_minute
    return "default", settings.rate_limit_per_minute


def _apply_security_headers(response: Response, request_id: str, path: str) -> None:
    response.headers.setdefault("X-Request-ID", request_id)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
    response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
    if path not in _DOCS_PATHS:
        response.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")


def install_middlewares(app: FastAPI) -> None:
    @app.middleware("http")
    async def observability_middleware(request: Request, call_next):
        request_id = uuid.uuid4().hex[:12]
        start = time.perf_counter()
        path = request.url.path
        client_ip = _client_ip(request)
        response: Response | None = None

        if request.method != "OPTIONS" and path != "/health":
            bucket, limit = _bucket_for(request)
            key = f"{bucket}:{client_ip}"
            now = time.monotonic()
            queue = _rate_buckets[key]
            while queue and now - queue[0] > 60.0:
                queue.popleft()
            if len(queue) >= limit:
                response = JSONResponse(
                    status_code=429,
                    content={"detail": "Quá nhiều yêu cầu — vui lòng thử lại sau ít phút."},
                    headers={"Retry-After": "60"},
                )
            else:
                queue.append(now)

        if response is None:
            try:
                response = await call_next(request)
            except Exception:
                access_logger.exception(
                    json.dumps(
                        {
                            "ts": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
                            "level": "error",
                            "request_id": request_id,
                            "method": request.method,
                            "path": path,
                            "status": 500,
                            "duration_ms": round((time.perf_counter() - start) * 1000, 1),
                            "client": client_ip,
                        },
                        ensure_ascii=False,
                    )
                )
                raise

        _apply_security_headers(response, request_id, path)
        access_logger.info(
            json.dumps(
                {
                    "ts": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
                    "level": "info",
                    "request_id": request_id,
                    "method": request.method,
                    "path": path,
                    "status": response.status_code,
                    "duration_ms": round((time.perf_counter() - start) * 1000, 1),
                    "client": client_ip,
                },
                ensure_ascii=False,
            )
        )
        return response
