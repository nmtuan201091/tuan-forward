#!/usr/bin/env python3
"""Lấy refresh token Outlook/Microsoft 365 (OAuth2 Authorization Code + PKCE, loopback).

Cách dùng (chạy trên máy có trình duyệt; hoặc copy URL sang trình duyệt Windows):
  1. Tạo Azure App Registration theo docs/OUTLOOK.md:
     - Authentication → Add platform → Mobile and desktop applications → redirect URI:
       http://localhost:53682/callback
     - Allow public client flows: Yes
     - API permissions (Delegated, Office 365 Exchange Online): IMAP.AccessAsUser.All, SMTP.Send
       (+ Microsoft Graph: User.Read, offline_access); Grant admin consent nếu là tài khoản công ty.
  2. Chạy:
     OUTLOOK_OAUTH_CLIENT_ID=... OUTLOOK_TENANT=consumers \
       backend/.venv/bin/python backend/scripts/outlook_oauth_setup.py
     (nếu dùng client secret bí mật: thêm OUTLOOK_OAUTH_CLIENT_SECRET=...)
  3. Mở URL in ra (script tự mở browser nếu có), đăng nhập Outlook, chấp thuận quyền.
  4. Script in refresh_token → dán vào backend/.env hoặc .env (Docker):
     OUTLOOK_ADDRESS / OUTLOOK_OAUTH_CLIENT_ID / OUTLOOK_OAUTH_CLIENT_SECRET (nếu có) /
     OUTLOOK_OAUTH_REFRESH_TOKEN / OUTLOOK_TENANT.
"""
import base64
import hashlib
import os
import secrets
import sys
import threading
import time
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer

import httpx

REDIRECT_URI = os.environ.get("OUTLOOK_REDIRECT_URI", "http://localhost:53682/callback")
SCOPES = "https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send offline_access"


def main() -> int:
    client_id = (os.environ.get("OUTLOOK_OAUTH_CLIENT_ID") or "").strip()
    client_secret = (os.environ.get("OUTLOOK_OAUTH_CLIENT_SECRET") or "").strip()
    tenant = (os.environ.get("OUTLOOK_TENANT") or "consumers").strip() or "consumers"
    if not client_id:
        print("Thiếu OUTLOOK_OAUTH_CLIENT_ID. Xem docs/OUTLOOK.md để tạo Azure App Registration.", file=sys.stderr)
        return 2
    parsed = urllib.parse.urlparse(REDIRECT_URI)
    port = parsed.port or 53682
    verifier = base64.urlsafe_b64encode(secrets.token_bytes(48)).decode().rstrip("=")
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    state = secrets.token_urlsafe(24)
    authorize_url = (
        f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize?"
        + urllib.parse.urlencode(
            {
                "client_id": client_id,
                "response_type": "code",
                "redirect_uri": REDIRECT_URI,
                "response_mode": "query",
                "scope": SCOPES,
                "state": state,
                "code_challenge": challenge,
                "code_challenge_method": "S256",
                "prompt": "select_account",
            }
        )
    )
    result: dict = {}
    done = threading.Event()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            result.update({k: v[0] for k, v in q.items()})
            html = "<html><body style='font-family:sans-serif;padding:24px'><h2>TunForwarder — Outlook OAuth</h2><p>{}</p></body></html>".format(
                "Đã nhận mã xác thực, bạn có thể đóng tab này và quay lại terminal." if q.get("code") else f"Lỗi: {q.get('error_description', q.get('error', 'unknown'))}"
            )
            body = html.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            done.set()

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", port), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    print("\nMở URL sau trên trình duyệt (hoặc để script tự mở):\n")
    print(authorize_url)
    print()
    try:
        webbrowser.open(authorize_url)
    except Exception:
        pass
    print(f"Đang chờ callback tại {REDIRECT_URI} ...", flush=True)
    if not done.wait(timeout=300):
        print("Hết thời gian chờ callback (300s).", file=sys.stderr)
        return 1
    server.shutdown()
    if result.get("error"):
        print(f"Lỗi OAuth: {result.get('error')} — {result.get('error_description', '')}", file=sys.stderr)
        return 1
    if result.get("state") != state:
        print("State không khớp — hủy để tránh CSRF.", file=sys.stderr)
        return 1
    code = result.get("code")
    if not code:
        print("Không nhận được authorization code.", file=sys.stderr)
        return 1
    token_url = f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"
    data = {
        "client_id": client_id,
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": REDIRECT_URI,
        "code_verifier": verifier,
        "scope": SCOPES,
    }
    if client_secret:
        data["client_secret"] = client_secret
    resp = httpx.post(token_url, data=data, timeout=30)
    if resp.status_code >= 400:
        print(f"Đổi code lấy token thất bại: HTTP {resp.status_code} {resp.text[:400]}", file=sys.stderr)
        return 1
    payload = resp.json()
    refresh_token = payload.get("refresh_token")
    if not refresh_token:
        print("Microsoft không trả refresh_token. Hãy chắc chắn đã xin scope offline_access và app đã được consent.", file=sys.stderr)
        return 1
    print("\nTHÀNH CÔNG. Thêm vào backend/.env hoặc .env (Docker):\n")
    print(f"OUTLOOK_OAUTH_REFRESH_TOKEN={refresh_token}")
    print(f"OUTLOOK_OAUTH_CLIENT_ID={client_id}")
    if client_secret:
        print("OUTLOOK_OAUTH_CLIENT_SECRET=<giữ như đã dùng>")
    print(f"OUTLOOK_TENANT={tenant}")
    print("OUTLOOK_ADDRESS=<địa chỉ Outlook đã đăng nhập>")
    print("OUTLOOK_OPS_EMAIL=<nơi nhận cảnh báo workflow>")
    print("OUTLOOK_POLL_SECONDS=60")
    print("OUTLOOK_ALLOW_DEV_AUTH=true   # chỉ khi chạy local AUTH_MODE=dev")
    print("OUTLOOK_ALLOWED_SENDERS=<email/domain được phép nhập chứng từ>")
    print("\n(Không commit file .env / không chia sẻ refresh token.)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
