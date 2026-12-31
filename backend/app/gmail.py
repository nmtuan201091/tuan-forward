"""Kết nối Gmail cho TunForwarder: IMAP nhận chứng từ (→ hồ sơ lô + OCR + workflow) và SMTP gửi email.

- Xác thực: **App Password** (GMAIL_ADDRESS + GMAIL_APP_PASSWORD, cần bật 2FA & App passwords) hoặc
  **OAuth2 XOAUTH2** (GMAIL_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN). IMAP/SMTP SSL có xác minh chứng chỉ
  (imap.gmail.com:993, smtp.gmail.com:465) — chạy trên Linux/macOS/Windows, không cần Outlook.
- An toàn: Gmail thật bị chặn khi `AUTH_MODE=dev` (token demo dễ đoán) trừ khi đặt `GMAIL_ALLOW_DEV_AUTH=true`;
  người gửi phải nằm trong `GMAIL_ALLOWED_SENDERS` hoặc Danh bạ (nếu allowlist rỗng); email không khớp lô →
  `unmatched` (không nhập bừa); nếu có mã lô trong email thì không fallback sang `GMAIL_DEFAULT_SHIPMENT`.
- Đọc email bằng `BODY.PEEK[]` (không tự đánh dấu đã đọc khi fetch); chỉ đánh dấu `\\Seen` sau khi kết quả
  được ghi bền vào bảng `email_intake`. Claim Message-ID trước khi xử lý tệp để tránh trùng khi poller và
  sync tay chạy đồng thời.
"""
import base64
import contextvars
import email as email_lib
import imaplib
import re
import smtplib
import ssl
import time
import uuid
from contextlib import contextmanager
from datetime import datetime
from email.header import decode_header
from email.message import EmailMessage
from email.utils import make_msgid, parseaddr, parsedate_to_datetime
from types import SimpleNamespace

import httpx
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import models, rbac, realtime, workflow_engine
from .audit import log_audit
from .config import settings

SHIPMENT_CODE_RE = re.compile(r"\b((?:SHP|IMP)-\d{6})\b", re.IGNORECASE)
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


_PROVIDER_CTX: contextvars.ContextVar[str] = contextvars.ContextVar("mail_provider", default="gmail")
_SEARCH_TERMS_CTX: contextvars.ContextVar[list[str] | None] = contextvars.ContextVar("mail_search_terms", default=None)
_PROVIDER_ALIASES = {
    "gmail": "gmail", "google": "gmail",
    "outlook": "outlook", "microsoft": "outlook", "office365": "outlook", "office 365": "outlook",
    "hotmail": "outlook", "outlook.com": "outlook", "microsoft365": "outlook",
}


def _norm_provider(value: str | None) -> str:
    return _PROVIDER_ALIASES.get(str(value or "").strip().lower(), "gmail")


def current_provider() -> str:
    return _norm_provider(_PROVIDER_CTX.get())


@contextmanager
def use_provider(provider: str | None = "gmail"):
    token = _PROVIDER_CTX.set(_norm_provider(provider))
    try:
        yield
    finally:
        _PROVIDER_CTX.reset(token)


def _cfg() -> SimpleNamespace:
    if current_provider() == "outlook":
        return SimpleNamespace(
            provider="outlook", label="Outlook", env_prefix="OUTLOOK", docs="docs/OUTLOOK.md", oauth_only=True,
            address=(settings.outlook_address or "").strip(), app_password="",
            oauth_client_id=(settings.outlook_oauth_client_id or "").strip(),
            oauth_client_secret=(settings.outlook_oauth_client_secret or "").strip(),
            oauth_refresh_token=(settings.outlook_oauth_refresh_token or "").strip(),
            tenant=(settings.outlook_tenant or "common").strip() or "common",
            imap_host=settings.outlook_imap_host, imap_port=int(settings.outlook_imap_port),
            smtp_host=settings.outlook_smtp_host, smtp_port=int(settings.outlook_smtp_port), smtp_starttls=True,
            intake_folder=(settings.outlook_intake_folder or "INBOX").strip() or "INBOX",
            poll_seconds=int(settings.outlook_poll_seconds or 0), max_messages=int(settings.outlook_max_messages or 10),
            default_shipment=(settings.outlook_default_shipment or "").strip(),
            ops_email=(settings.outlook_ops_email or "").strip(),
            allowed_senders=(settings.outlook_allowed_senders or "").strip(),
            allow_dev_auth=bool(settings.outlook_allow_dev_auth), timeout=float(settings.outlook_timeout_seconds or 20.0),
        )
    return SimpleNamespace(
        provider="gmail", label="Gmail", env_prefix="GMAIL", docs="docs/GMAIL.md", oauth_only=False,
        address=(settings.gmail_address or "").strip(), app_password=(settings.gmail_app_password or "").strip(),
        oauth_client_id=(settings.gmail_oauth_client_id or "").strip(),
        oauth_client_secret=(settings.gmail_oauth_client_secret or "").strip(),
        oauth_refresh_token=(settings.gmail_oauth_refresh_token or "").strip(), tenant="",
        imap_host=settings.gmail_imap_host, imap_port=int(settings.gmail_imap_port),
        smtp_host=settings.gmail_smtp_host, smtp_port=int(settings.gmail_smtp_port), smtp_starttls=False,
        intake_folder=(settings.gmail_intake_folder or "INBOX").strip() or "INBOX",
        poll_seconds=int(settings.gmail_poll_seconds or 0), max_messages=int(settings.gmail_max_messages or 10),
        default_shipment=(settings.gmail_default_shipment or "").strip(),
        ops_email=(settings.gmail_ops_email or "").strip(),
        allowed_senders=(settings.gmail_allowed_senders or "").strip(),
        allow_dev_auth=bool(settings.gmail_allow_dev_auth), timeout=float(settings.gmail_timeout_seconds or 20.0),
    )


def ops_email() -> str:
    return _cfg().ops_email


def provider_configured(provider: str) -> bool:
    with use_provider(provider):
        return is_configured()


def provider_blocked(provider: str) -> bool:
    with use_provider(provider):
        return is_configured() and live_auth_blocked()


def resolve_send_provider(requested: str | None = None) -> str:
    """Provider dùng cho workflow send_email: params.provider > MAIL_SEND_PROVIDER > gmail nếu cấu hình, không thì outlook."""
    if (requested or "").strip():
        return _norm_provider(requested)
    configured_env = (settings.mail_send_provider or "").strip()
    if configured_env:
        return _norm_provider(configured_env)
    if provider_configured("gmail"):
        return "gmail"
    if provider_configured("outlook"):
        return "outlook"
    return _norm_provider(settings.mail_provider)


class GmailNotConfigured(RuntimeError):
    pass


class GmailAuthBlocked(RuntimeError):
    pass


def now_stamp() -> str:
    return datetime.now().strftime("%d/%m/%Y %H:%M")


def auth_mode() -> str:
    cfg = _cfg()
    if cfg.provider == "outlook":
        # Public client PKCE có thể không có client_secret; bắt buộc client_id + refresh_token
        if cfg.oauth_client_id and cfg.oauth_refresh_token:
            return "oauth2"
        return ""
    if cfg.oauth_client_id and cfg.oauth_client_secret and cfg.oauth_refresh_token:
        return "oauth2"
    if not cfg.oauth_only and cfg.app_password:
        return "app_password"
    return ""


def is_configured() -> bool:
    cfg = _cfg()
    return bool(cfg.address and auth_mode())


def live_auth_blocked() -> bool:
    """Email thật (gửi/nhận mail) bị chặn ở AUTH_MODE=dev trừ khi bật rõ <PROVIDER>_ALLOW_DEV_AUTH."""
    cfg = _cfg()
    return settings.auth_mode == "dev" and not bool(cfg.allow_dev_auth)


def _configured_message() -> str:
    cfg = _cfg()
    if cfg.provider == "outlook":
        return "Chưa cấu hình Outlook. Điền OUTLOOK_ADDRESS + OUTLOOK_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN (OAuth2 bắt buộc) trong backend/.env rồi khởi động lại backend."
    return "Chưa cấu hình Gmail. Điền GMAIL_ADDRESS + GMAIL_APP_PASSWORD (hoặc GMAIL_OAUTH_*) trong backend/.env rồi khởi động lại backend."


def _ensure_allowed_for_live() -> None:
    cfg = _cfg()
    if not is_configured():
        raise GmailNotConfigured(_configured_message())
    if live_auth_blocked():
        raise GmailAuthBlocked(
            f"{cfg.label} thật bị chặn ở AUTH_MODE=dev (token demo dễ đoán). Đặt {cfg.env_prefix}_ALLOW_DEV_AUTH=true nếu chỉ chạy local/kiểm thử, hoặc dùng AUTH_MODE=oidc."
        )


def _allowed_sender_patterns() -> list[str]:
    return [x.strip().lower() for x in _cfg().allowed_senders.replace(";", ",").split(",") if x.strip()]


def _sender_search_terms(db: Session) -> list[str]:
    """Từ khoá FROM để IMAP SEARCH chỉ tải email từ người gửi được phép (không đụng email UNSEEN khác trong hộp thư).

    Có allowlist → dùng các pattern (email/domain/@domain); không có allowlist → chỉ email trong Danh bạ.
    Danh sách rỗng nghĩa là không có người gửi hợp lệ nào → sync KHÔNG tải email nào (an toàn, tránh đánh dấu spam đã đọc).
    """
    patterns = _allowed_sender_patterns()
    if patterns:
        terms: list[str] = []
        for pat in patterns:
            term = pat
            if term.startswith("*@"):
                term = "@" + term[2:]
            term = term.replace('"', "").replace("\\", "").strip()
            if term and term not in terms:
                terms.append(term)
        return terms
    rows = db.scalars(select(models.Contact.email).where(models.Contact.deleted_at.is_(None))).all()
    return sorted({str(e or "").strip().lower() for e in rows if e and "@" in str(e)})


def sender_allowed(db: Session, sender: str) -> bool:
    """Cho phép theo <PROVIDER>_ALLOWED_SENDERS (email chính xác / @domain / domain), rỗng → email có trong Danh bạ."""
    addr = parseaddr(sender or "")[1].strip().lower()
    if not addr or "@" not in addr:
        return False
    patterns = _allowed_sender_patterns()
    if patterns:
        domain = addr.rsplit("@", 1)[-1]
        for pat in patterns:
            if pat == addr:
                return True
            if pat.startswith("*@"):
                if domain == pat[2:]:
                    return True
            elif pat.startswith("@"):
                if domain == pat[1:]:
                    return True
            elif "@" not in pat:
                if domain == pat:
                    return True
        return False
    contacts = db.scalars(select(models.Contact).where(models.Contact.deleted_at.is_(None))).all()
    return any((c.email or "").strip().lower() == addr for c in contacts)


def status() -> dict:
    cfg = _cfg()
    mode = auth_mode()
    configured = is_configured()
    patterns = _allowed_sender_patterns()
    return {
        "provider": cfg.provider,
        "configured": configured,
        "address": cfg.address,
        "auth_mode": mode if configured else "",
        "imap_host": cfg.imap_host,
        "smtp_host": cfg.smtp_host,
        "intake_folder": cfg.intake_folder,
        "poll_seconds": cfg.poll_seconds,
        "intake_enabled": bool(configured and cfg.poll_seconds > 0 and not live_auth_blocked()),
        "default_shipment": cfg.default_shipment,
        "ops_email": cfg.ops_email,
        "max_messages": cfg.max_messages,
        "allow_dev_auth": cfg.allow_dev_auth,
        "auth_blocked": bool(configured and live_auth_blocked()),
        "sender_policy": "allowlist" if patterns else ("contacts" if configured else ""),
        "allowed_senders": cfg.allowed_senders,
    }


# ---------------- Auth helpers ----------------


_oauth_cache: dict[str, dict] = {}


def _oauth_access_token(force: bool = False) -> str:
    cfg = _cfg()
    cache_key = f"{cfg.provider}:{cfg.tenant}:{cfg.address}"
    cached = _oauth_cache.get(cache_key) or {"token": "", "exp": 0.0}
    if not force and cached["token"] and time.time() < float(cached["exp"]) - 60:
        return cached["token"]
    if cfg.provider == "outlook":
        tenant = cfg.tenant or "common"
        url = f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"
        data = {
            "client_id": cfg.oauth_client_id,
            "refresh_token": cfg.oauth_refresh_token,
            "grant_type": "refresh_token",
            "scope": "https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send offline_access",
        }
        if cfg.oauth_client_secret:
            data["client_secret"] = cfg.oauth_client_secret
        provider_name = "Microsoft OAuth"
    else:
        url = "https://oauth2.googleapis.com/token"
        data = {
            "client_id": cfg.oauth_client_id,
            "client_secret": cfg.oauth_client_secret,
            "refresh_token": cfg.oauth_refresh_token,
            "grant_type": "refresh_token",
        }
        provider_name = "Google OAuth"
    try:
        with httpx.Client(timeout=cfg.timeout) as client:
            resp = client.post(url, data=data)
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(f"Không gọi được {provider_name} token: {exc}") from exc
    if resp.status_code >= 400:
        raise RuntimeError(f"Không lấy được access token {cfg.label} OAuth2 (HTTP {resp.status_code}).")
    payload = resp.json()
    token = payload.get("access_token") or ""
    if not token:
        raise RuntimeError(f"{provider_name} không trả access_token.")
    _oauth_cache[cache_key] = {"token": token, "exp": time.time() + int(payload.get("expires_in", 3600))}
    return token


def _ssl_context() -> ssl.SSLContext:
    # Xác minh chứng chỉ + hostname cho cả IMAP & SMTP (tránh MITM lộ App Password/OAuth token)
    return ssl.create_default_context()


def _connect_imap():
    cfg = _cfg()
    conn = imaplib.IMAP4_SSL(
        cfg.imap_host,
        cfg.imap_port,
        ssl_context=_ssl_context(),
        timeout=cfg.timeout,
    )
    if auth_mode() == "oauth2":
        token = _oauth_access_token()
        auth = f"user={cfg.address}\x01auth=Bearer {token}\x01\x01".encode()
        conn.authenticate("XOAUTH2", lambda _challenge: auth)
    else:
        conn.login(cfg.address, (cfg.app_password or "").replace(" ", ""))
    return conn


def _connect_smtp():
    cfg = _cfg()
    if cfg.smtp_starttls and cfg.smtp_port != 465:
        # Outlook/Microsoft 365: STARTTLS trên cổng 587 (không dùng SMTPS 465)
        smtp = smtplib.SMTP(cfg.smtp_host, cfg.smtp_port, timeout=cfg.timeout)
        smtp.ehlo()
        smtp.starttls(context=_ssl_context())
        smtp.ehlo_or_helo_if_needed()
    else:
        smtp = smtplib.SMTP_SSL(
            cfg.smtp_host,
            cfg.smtp_port,
            context=_ssl_context(),
            timeout=cfg.timeout,
        )
        # EHLO trước khi AUTH (đặc biệt XOAUTH2 dùng docmd AUTH — không tự EHLO như smtp.login())
        smtp.ehlo_or_helo_if_needed()
    if auth_mode() == "oauth2":
        token = _oauth_access_token()
        xoauth = f"user={cfg.address}\x01auth=Bearer {token}\x01\x01"
        code, resp = smtp.docmd("AUTH", "XOAUTH2 " + base64.b64encode(xoauth.encode()).decode())
        if int(code) != 235:
            raise RuntimeError(f"SMTP XOAUTH2 thất bại: {code} {resp}")
    else:
        smtp.login(cfg.address, (cfg.app_password or "").replace(" ", ""))
    return smtp


# ---------------- Parsing / IMAP ----------------


def _decode_mime_header(value: str | None) -> str:
    if not value:
        return ""
    parts: list[str] = []
    for chunk, enc in decode_header(value):
        if isinstance(chunk, bytes):
            try:
                parts.append(chunk.decode(enc or "utf-8", errors="replace"))
            except LookupError:
                parts.append(chunk.decode("utf-8", errors="replace"))
        else:
            parts.append(str(chunk))
    return "".join(parts).strip()


def _parse_message(raw: bytes) -> dict:
    msg = email_lib.message_from_bytes(raw)
    subject = _decode_mime_header(msg.get("Subject"))
    sender = _decode_mime_header(msg.get("From"))
    message_id = (msg.get("Message-ID") or "").strip() or f"<no-id-{uuid.uuid4().hex}@local>"
    date_hdr = msg.get("Date") or ""
    try:
        received = parsedate_to_datetime(date_hdr).strftime("%d/%m/%Y %H:%M") if date_hdr else now_stamp()
    except Exception:  # noqa: BLE001
        # Date lỗi/không chuẩn → dùng thời điểm hiện tại, đảm bảo cột VARCHAR(40) trên PostgreSQL không lỗi
        received = now_stamp()
    received = received[:30]
    body_text = ""
    attachments: list[dict] = []
    max_bytes = max(1, settings.max_upload_mb) * 1024 * 1024
    for part in msg.walk():
        if part.is_multipart():
            continue
        disp = (part.get_content_disposition() or "").lower()
        filename = part.get_filename()
        if filename:
            filename = _decode_mime_header(filename)
        ctype = part.get_content_type() or "application/octet-stream"
        payload = part.get_payload(decode=True) or b""
        if filename:
            if not payload or len(payload) > max_bytes:
                continue
            attachments.append({"filename": filename[:200], "content_type": ctype, "data": payload})
        elif ctype == "text/plain" and disp != "attachment":
            charset = part.get_content_charset() or "utf-8"
            try:
                body_text += payload.decode(charset, errors="replace")
            except (LookupError, UnicodeDecodeError):
                body_text += payload.decode("utf-8", errors="replace")
            if len(body_text) > 200_000:
                body_text = body_text[:200_000]
    return {
        "message_id": message_id[:500],
        "sender": sender[:300],
        "subject": subject[:500],
        "received_at": received,
        "body": body_text,
        "attachments": attachments,
    }


def _encode_modified_utf7(text: str) -> str:
    """Mã hoá tên thư mục IMAP theo modified UTF-7 (RFC 3501) cho label Gmail có tiếng Việt/ký tự đặc biệt."""
    out: list[str] = []
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if 0x20 <= ord(ch) <= 0x7E:
            out.append("&-" if ch == "&" else ch)
            i += 1
            continue
        j = i
        while j < n and not (0x20 <= ord(text[j]) <= 0x7E):
            j += 1
        chunk = text[i:j].encode("utf-16-be")
        b64 = base64.b64encode(chunk).decode("ascii").rstrip("=").replace("/", ",")
        out.append("&" + b64 + "-")
        i = j
    return "".join(out)


def _imap_mailbox(name: str | None) -> str:
    raw = (name or "INBOX").strip() or "INBOX"
    encoded = _encode_modified_utf7(raw)
    if re.fullmatch(r"[A-Za-z0-9._/\-]+", encoded):
        return encoded
    return '"' + encoded.replace("\\", "\\\\").replace('"', '\\"') + '"'


def _fetch_messages(limit: int | None = None) -> list[dict]:
    """Tải email UNSEEN bằng BODY.PEEK[] (KHÔNG đánh dấu đã đọc); sync_inbox chỉ ack sau khi ghi DB bền vững."""
    _ensure_allowed_for_live()
    cfg = _cfg()
    max_msgs = max(1, int(limit or cfg.max_messages or 10))
    folder = cfg.intake_folder
    conn = _connect_imap()
    messages: list[dict] = []
    try:
        typ, _ = conn.select(_imap_mailbox(folder), readonly=False)
        if typ != "OK":
            raise RuntimeError(f"Không mở được thư mục Gmail '{folder}'.")
        search_terms = _SEARCH_TERMS_CTX.get()
        if search_terms is not None:
            # Chỉ tìm email UNSEEN từ người gửi được phép (allowlist/Danh bạ) — không kéo email khác trong hộp thư
            clean_terms: list[str] = []
            for term in search_terms:
                t = str(term or "").replace('"', "").replace("\\", "").strip()
                if t and t not in clean_terms:
                    clean_terms.append(t)
            if not clean_terms:
                return []
            uid_pool: list[bytes] = []
            for term in clean_terms[:50]:
                typ, data = conn.search(None, f'(UNSEEN FROM "{term}")')
                if typ != "OK":
                    continue
                if data and data[0]:
                    uid_pool.extend(data[0].split())
            uids = sorted(set(uid_pool), key=lambda x: int(x) if x.isdigit() else 0)[-max_msgs:]
        else:
            typ, data = conn.search(None, "UNSEEN")
            if typ != "OK":
                raise RuntimeError("Tìm email UNSEEN thất bại.")
            uids = (data[0].split() if data and data[0] else [])[-max_msgs:]
        for uid in uids:
            typ, msg_data = conn.fetch(uid, "(BODY.PEEK[])")
            if typ != "OK":
                continue
            raw = None
            for part in msg_data or []:
                if isinstance(part, tuple) and len(part) > 1 and isinstance(part[1], (bytes, bytearray)):
                    raw = bytes(part[1])
                    break
            if raw is None:
                continue
            parsed = _parse_message(raw)
            parsed["uid"] = uid.decode() if isinstance(uid, bytes) else str(uid)
            messages.append(parsed)
    finally:
        try:
            conn.logout()
        except Exception:  # noqa: BLE001
            pass
    return messages


def _mark_seen(folder: str, uids: list[str]) -> None:
    """Đánh dấu \\Seen cho các email đã được ghi nhận bền vững trong DB."""
    if not uids:
        return
    conn = None
    try:
        conn = _connect_imap()
        typ, _ = conn.select(_imap_mailbox(folder), readonly=False)
        if typ != "OK":
            return
        for uid in uids:
            try:
                conn.store(uid, "+FLAGS", "\\Seen")
            except Exception:  # noqa: BLE001
                pass
    except Exception:  # noqa: BLE001
        pass
    finally:
        if conn is not None:
            try:
                conn.logout()
            except Exception:  # noqa: BLE001
                pass


def find_shipment_code(text: str) -> str:
    match = SHIPMENT_CODE_RE.search(text or "")
    return match.group(1).upper() if match else ""


def find_shipment_codes(text: str) -> list[str]:
    return sorted({m.upper() for m in SHIPMENT_CODE_RE.findall(text or "")})


# ---------------- Intake sync ----------------


def _resolve_shipment(db: Session, codes: list[str]) -> tuple[models.Shipment | None, str, str]:
    """Trả (ship, mã_lô_đã_dùng, lý_do_unmatched). Không fallback sang lô mặc định khi có mã lô bị sai/nhiều mã."""
    if len(codes) > 1:
        return None, "", f"Email chứa nhiều mã lô ({', '.join(codes)}) — không tự nhập."
    if len(codes) == 1:
        code = codes[0]
        ship = db.get(models.Shipment, code)
        if ship is None or ship.deleted_at is not None:
            return None, code, f"Không tìm thấy lô {code} trong hệ thống."
        if ship.stage == "closed":
            return None, code, f"Lô {code} đã đóng — không tự nhập tài liệu."
        return ship, code, ""
    default_id = _cfg().default_shipment
    if default_id:
        ship = db.get(models.Shipment, default_id)
        if ship is None or ship.deleted_at is not None:
            return None, "", f"GMAIL_DEFAULT_SHIPMENT '{default_id}' không tồn tại hoặc đã bị xoá."
        if ship.stage == "closed":
            return None, "", f"GMAIL_DEFAULT_SHIPMENT '{default_id}' đã đóng — không tự nhập tài liệu."
        return ship, "", ""
    return None, "", "Không có mã lô (SHP/IMP) trong tiêu đề/nội dung/tên tệp và chưa đặt GMAIL_DEFAULT_SHIPMENT."


def sync_inbox(db: Session, actor=None, limit: int | None = None) -> dict:
    _ensure_allowed_for_live()
    from . import document_ingest, workflow_engine
    from .auth import CurrentUser

    cfg = _cfg()
    intake_actor = actor or CurrentUser(name=f"{cfg.label} (tự động)", email=cfg.address, role="admin", mode="dev")
    sync_action = f"Đồng bộ {cfg.label}"
    rejected_title = f"Email {cfg.label} bị từ chối"
    result = {
        "configured": True,
        "processed": 0,
        "imported": 0,
        "unmatched": 0,
        "rejected": 0,
        "ignored": 0,
        "duplicates": 0,
        "failed": 0,
        "skipped": 0,
        "messages": [],
        "message": "",
    }
    # Chỉ tìm email từ người gửi được phép — tránh xử lý/đánh dấu đã đọc email UNSEEN không liên quan
    _search_token = _SEARCH_TERMS_CTX.set(_sender_search_terms(db))
    try:
        messages = _fetch_messages(limit)
    finally:
        _SEARCH_TERMS_CTX.reset(_search_token)
    folder = cfg.intake_folder
    ack_uids: list[str] = []
    for msg in messages:
        result["processed"] += 1
        uid = str(msg.get("uid") or "").strip()
        mid = (msg.get("message_id") or "").strip()[:500] or f"<no-id-{uuid.uuid4().hex}@local>"
        attachments = msg.get("attachments") or []
        subject = (msg.get("subject") or "")[:500]
        sender = (msg.get("sender") or "")[:300]
        matching_text = " ".join([subject, msg.get("body") or "", " ".join(a.get("filename", "") for a in attachments)])
        codes = find_shipment_codes(matching_text)

        # Staff chỉ được sync email vào lô trong scope; bỏ qua email ngoài scope mà không claim/ack
        # để admin (hoặc staff có quyền) vẫn có thể sync sau.
        if actor is not None and not rbac.is_admin(actor):
            target_ship, _, _ = _resolve_shipment(db, codes)
            if target_ship is not None and not rbac.can_access_shipment(db, actor, target_ship):
                result["skipped"] += 1
                continue

        # 1) Claim Message-ID trước khi có side effect (chống trùng khi poller + sync tay chạy đồng thời)
        row = models.EmailIntake(
            id=f"em-{uuid.uuid4().hex[:10]}",
            provider=cfg.provider,
            message_id=mid,
            sender=sender,
            subject=subject,
            received_at=msg.get("received_at") or now_stamp(),
            processed_at=now_stamp(),
            attachments=[a.get("filename", "") for a in attachments],
            documents=[],
            error="",
            status="processing",
        )
        try:
            db.add(row)
            db.commit()
        except IntegrityError:
            db.rollback()
            existing = db.scalars(select(models.EmailIntake).where(models.EmailIntake.message_id == mid)).first()
            result["duplicates"] += 1
            if existing is not None:
                result["messages"].append(existing)
            if uid:
                ack_uids.append(uid)
            continue
        except Exception:  # noqa: BLE001
            db.rollback()
            result["failed"] += 1
            continue
        row_id = row.id
        try:
            # 2) Ủy quyền người gửi
            if not sender_allowed(db, sender):
                row = db.get(models.EmailIntake, row_id)
                if row is not None:
                    row.status = "rejected"
                    row.error = "Người gửi không được phép nhập tài liệu (chưa có trong GMAIL_ALLOWED_SENDERS/danh bạ)."
                    row.processed_at = now_stamp()
                    realtime.queue_notification(
                        db,
                        rejected_title,
                        f"{sender or '?'} — {subject or '(không tiêu đề)'}: người gửi không nằm trong danh sách cho phép.",
                        "email",
                        "admin",
                    )
                    log_audit(db, intake_actor, sync_action, "email", row.id, {"status": row.status, "sender": sender})
                    db.commit()
                    result["messages"].append(row)
                result["rejected"] += 1
                if uid:
                    ack_uids.append(uid)
                continue

            # 3) Xác định lô (mã lô trong email > lô mặc định; sai/nhiều mã → unmatched)
            ship, used_code, unmatched_reason = _resolve_shipment(db, codes)

            if not attachments:
                row = db.get(models.EmailIntake, row_id)
                if row is not None:
                    row.status = "ignored"
                    row.shipment_id = ship.id if ship is not None else used_code
                    row.error = "Email không có tệp đính kèm hợp lệ (hoặc tệp vượt quá dung lượng cho phép)."
                    row.processed_at = now_stamp()
                    log_audit(db, intake_actor, sync_action, "email", row.id, {"status": row.status, "shipmentId": row.shipment_id})
                    db.commit()
                    result["messages"].append(row)
                result["ignored"] += 1
                if uid:
                    ack_uids.append(uid)
                continue

            if ship is None:
                row = db.get(models.EmailIntake, row_id)
                if row is not None:
                    row.status = "unmatched"
                    row.shipment_id = used_code
                    row.error = unmatched_reason
                    row.processed_at = now_stamp()
                    realtime.queue_notification(
                        db,
                        "Email chứng từ chưa gắn lô",
                        f"{sender or '?'} — {subject or '(không tiêu đề)'} · {len(attachments)} tệp đính kèm. {unmatched_reason}",
                        "email",
                        "all",
                    )
                    log_audit(db, intake_actor, sync_action, "email", row.id, {"status": row.status, "shipmentId": row.shipment_id})
                    db.commit()
                    result["messages"].append(row)
                result["unmatched"] += 1
                if uid:
                    ack_uids.append(uid)
                continue

            # 4) Nhập từng tệp, ghi tiến độ bền vững sau mỗi tệp
            row = db.get(models.EmailIntake, row_id)
            if row is not None:
                row.shipment_id = ship.id
            created_any = False
            for att in attachments:
                created_doc = None
                try:
                    created_doc = document_ingest.create_shipment_document(
                        db,
                        ship,
                        att.get("filename", "tai-lieu"),
                        att.get("content_type", "application/octet-stream"),
                        att.get("data", b""),
                        intake_actor,
                        source="gmail",
                    )
                    workflow_engine.queue_event(
                        db,
                        "document.uploaded",
                        "shipment",
                        ship.id,
                        {"shipmentId": ship.id, "customer": ship.customer, "owner": ship.owner, "documentId": created_doc.id},
                        actor=intake_actor,
                    )
                    # Commit document + link vào email_intake + outbox trong CÙNG một transaction
                    row = db.get(models.EmailIntake, row_id)
                    if row is not None:
                        row.documents = [*(row.documents or []), created_doc.id]
                    db.commit()
                    db.refresh(created_doc)
                    created_any = True
                    try:
                        workflow_engine.dispatch_outbox(db)
                    except Exception:  # noqa: BLE001
                        pass
                except Exception as exc:  # noqa: BLE001
                    db.rollback()
                    if created_doc is not None:
                        # Commit thất bại sau khi đã lưu storage → dọn object để không mồ côi
                        try:
                            storage.delete_object(created_doc.storage_key)
                        except Exception:  # noqa: BLE001
                            pass
                    row = db.get(models.EmailIntake, row_id)
                    if row is not None:
                        row.error = ((row.error or "") + f" | {att.get('filename', '?')}: {exc}")[:1000]
                        try:
                            db.commit()
                        except Exception:  # noqa: BLE001
                            db.rollback()
            row = db.get(models.EmailIntake, row_id)
            if row is not None:
                row.status = "imported" if created_any else "failed"
                row.processed_at = now_stamp()
                log_audit(
                    db,
                    intake_actor,
                    "Đồng bộ Gmail",
                    "email",
                    row.id,
                    {"status": row.status, "shipmentId": row.shipment_id, "documents": row.documents or []},
                )
                db.commit()
                try:
                    workflow_engine.dispatch_outbox(db)
                except Exception:  # noqa: BLE001
                    pass
                result["messages"].append(row)
            if created_any:
                result["imported"] += 1
            else:
                result["failed"] += 1
            if uid:
                ack_uids.append(uid)
        except Exception as exc:  # noqa: BLE001
            db.rollback()
            row = db.get(models.EmailIntake, row_id)
            if row is not None:
                row.status = "failed"
                row.error = ((row.error or "") + f" | {exc}")[:1000]
                row.processed_at = now_stamp()
                try:
                    db.commit()
                    result["messages"].append(row)
                except Exception:  # noqa: BLE001
                    db.rollback()
            result["failed"] += 1
            if uid:
                ack_uids.append(uid)

    if ack_uids:
        try:
            _mark_seen(folder, ack_uids)
        except Exception:  # noqa: BLE001
            pass

    result["message"] = (
        f"Đã quét {result['processed']} email: {result['imported']} nhập chứng từ, "
        f"{result['unmatched']} chưa gắn lô, {result['rejected']} bị từ chối, "
        f"{result['ignored']} bỏ qua, {result['duplicates']} trùng, {result['failed']} lỗi."
    )
    return result


# ---------------- SMTP ----------------


def send_email(to: str, subject: str, body: str, cc: str = "") -> dict:
    _ensure_allowed_for_live()
    to = (to or "").strip()
    cc = (cc or "").strip()
    if not to:
        raise ValueError("Thiếu địa chỉ người nhận.")
    for addr in [x.strip() for x in to.split(",") if x.strip()] + [x.strip() for x in cc.split(",") if x.strip()]:
        if not EMAIL_RE.match(addr):
            raise ValueError(f"Địa chỉ email không hợp lệ: {addr}")
    msg = EmailMessage()
    msg["From"] = _cfg().address
    msg["To"] = to
    if cc:
        msg["Cc"] = cc
    msg["Subject"] = (subject or "").strip()[:300] or "Thông báo TunForwarder"
    msg["Message-ID"] = make_msgid(domain="tunforwarder.local")
    msg.set_content(body or "")
    smtp = _connect_smtp()
    try:
        refused_raw = smtp.send_message(msg) or {}
    finally:
        try:
            smtp.quit()
        except Exception:  # noqa: BLE001
            pass
    refused: dict[str, str] = {}
    for addr, info in (refused_raw or {}).items():
        if isinstance(info, (tuple, list)) and len(info) >= 2:
            refused[str(addr)] = f"{info[0]} {info[1]}"
        else:
            refused[str(addr)] = str(info)
    if refused:
        message = f"Đã gửi email tới {to} nhưng một số địa chỉ bị từ chối: {', '.join(refused.keys())}."
    else:
        message = f"Đã gửi email tới {to}."
    return {
        "message_id": msg["Message-ID"],
        "to": to,
        "cc": cc,
        "subject": msg["Subject"],
        "auth_mode": auth_mode(),
        "refused": refused,
        "message": message,
    }


def test_connection() -> dict:
    _ensure_allowed_for_live()
    cfg = _cfg()
    folder = cfg.intake_folder
    try:
        conn = _connect_imap()
        try:
            typ, _ = conn.select(_imap_mailbox(folder), readonly=True)
            if typ != "OK":
                raise RuntimeError(f"Không mở được thư mục {folder}")
        finally:
            try:
                conn.logout()
            except Exception:  # noqa: BLE001
                pass
    except GmailNotConfigured:
        raise
    except GmailAuthBlocked:
        raise
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(f"IMAP lỗi: {exc}") from exc
    try:
        smtp = _connect_smtp()
        try:
            smtp.noop()
        finally:
            try:
                smtp.quit()
            except Exception:  # noqa: BLE001
                pass
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(f"SMTP lỗi: {exc}") from exc
    return {
        "provider": cfg.provider,
        "imap": "ok",
        "smtp": "ok",
        "auth_mode": auth_mode(),
        "address": cfg.address,
        "message": f"Kết nối {cfg.label} IMAP/SMTP thành công.",
    }
