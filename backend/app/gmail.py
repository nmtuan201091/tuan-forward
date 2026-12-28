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
import email as email_lib
import imaplib
import re
import smtplib
import ssl
import time
import uuid
from datetime import datetime
from email.header import decode_header
from email.message import EmailMessage
from email.utils import make_msgid, parseaddr, parsedate_to_datetime

import httpx
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import models, realtime, workflow_engine
from .audit import log_audit
from .config import settings

SHIPMENT_CODE_RE = re.compile(r"\b((?:SHP|IMP)-\d{6})\b", re.IGNORECASE)
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class GmailNotConfigured(RuntimeError):
    pass


class GmailAuthBlocked(RuntimeError):
    pass


def now_stamp() -> str:
    return datetime.now().strftime("%d/%m/%Y %H:%M")


def auth_mode() -> str:
    if (settings.gmail_oauth_client_id or "").strip() and (settings.gmail_oauth_client_secret or "").strip() and (settings.gmail_oauth_refresh_token or "").strip():
        return "oauth2"
    if (settings.gmail_app_password or "").strip():
        return "app_password"
    return ""


def is_configured() -> bool:
    return bool((settings.gmail_address or "").strip() and auth_mode())


def live_auth_blocked() -> bool:
    """Gmail thật (gửi/nhận mail) bị chặn ở AUTH_MODE=dev trừ khi bật rõ GMAIL_ALLOW_DEV_AUTH."""
    return settings.auth_mode == "dev" and not bool(settings.gmail_allow_dev_auth)


def _configured_message() -> str:
    return "Chưa cấu hình Gmail. Điền GMAIL_ADDRESS + GMAIL_APP_PASSWORD (hoặc GMAIL_OAUTH_*) trong backend/.env rồi khởi động lại backend."


def _ensure_allowed_for_live() -> None:
    if not is_configured():
        raise GmailNotConfigured(_configured_message())
    if live_auth_blocked():
        raise GmailAuthBlocked(
            "Gmail thật bị chặn ở AUTH_MODE=dev (token demo dễ đoán). Đặt GMAIL_ALLOW_DEV_AUTH=true nếu chỉ chạy local/kiểm thử, hoặc dùng AUTH_MODE=oidc."
        )


def _allowed_sender_patterns() -> list[str]:
    return [x.strip().lower() for x in (settings.gmail_allowed_senders or "").replace(";", ",").split(",") if x.strip()]


def sender_allowed(db: Session, sender: str) -> bool:
    """Cho phép theo GMAIL_ALLOWED_SENDERS (email chính xác / @domain / domain), rỗng → email có trong Danh bạ."""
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
    mode = auth_mode()
    configured = is_configured()
    poll = int(settings.gmail_poll_seconds or 0)
    patterns = _allowed_sender_patterns()
    return {
        "configured": configured,
        "address": (settings.gmail_address or "").strip(),
        "auth_mode": mode if configured else "",
        "imap_host": settings.gmail_imap_host,
        "smtp_host": settings.gmail_smtp_host,
        "intake_folder": settings.gmail_intake_folder or "INBOX",
        "poll_seconds": poll,
        "intake_enabled": bool(configured and poll > 0 and not live_auth_blocked()),
        "default_shipment": (settings.gmail_default_shipment or "").strip(),
        "ops_email": (settings.gmail_ops_email or "").strip(),
        "max_messages": int(settings.gmail_max_messages or 10),
        "allow_dev_auth": bool(settings.gmail_allow_dev_auth),
        "auth_blocked": bool(configured and live_auth_blocked()),
        "sender_policy": "allowlist" if patterns else ("contacts" if configured else ""),
        "allowed_senders": (settings.gmail_allowed_senders or "").strip(),
    }


# ---------------- Auth helpers ----------------


_oauth_cache: dict = {"token": "", "exp": 0.0}


def _oauth_access_token(force: bool = False) -> str:
    if not force and _oauth_cache["token"] and time.time() < float(_oauth_cache["exp"]) - 60:
        return _oauth_cache["token"]
    data = {
        "client_id": settings.gmail_oauth_client_id,
        "client_secret": settings.gmail_oauth_client_secret,
        "refresh_token": settings.gmail_oauth_refresh_token,
        "grant_type": "refresh_token",
    }
    try:
        with httpx.Client(timeout=settings.gmail_timeout_seconds) as client:
            resp = client.post("https://oauth2.googleapis.com/token", data=data)
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(f"Không gọi được Google OAuth token: {exc}") from exc
    if resp.status_code >= 400:
        raise RuntimeError(f"Không lấy được access token Gmail OAuth2 (HTTP {resp.status_code}).")
    payload = resp.json()
    token = payload.get("access_token") or ""
    if not token:
        raise RuntimeError("Google OAuth2 không trả access_token.")
    _oauth_cache.update({"token": token, "exp": time.time() + int(payload.get("expires_in", 3600))})
    return token


def _ssl_context() -> ssl.SSLContext:
    # Xác minh chứng chỉ + hostname cho cả IMAP & SMTP (tránh MITM lộ App Password/OAuth token)
    return ssl.create_default_context()


def _connect_imap():
    conn = imaplib.IMAP4_SSL(
        settings.gmail_imap_host,
        int(settings.gmail_imap_port),
        ssl_context=_ssl_context(),
        timeout=settings.gmail_timeout_seconds,
    )
    if auth_mode() == "oauth2":
        token = _oauth_access_token()
        auth = f"user={settings.gmail_address}\x01auth=Bearer {token}\x01\x01".encode()
        conn.authenticate("XOAUTH2", lambda _challenge: auth)
    else:
        conn.login(settings.gmail_address, (settings.gmail_app_password or "").replace(" ", ""))
    return conn


def _connect_smtp():
    smtp = smtplib.SMTP_SSL(
        settings.gmail_smtp_host,
        int(settings.gmail_smtp_port),
        context=_ssl_context(),
        timeout=settings.gmail_timeout_seconds,
    )
    # EHLO trước khi AUTH (đặc biệt XOAUTH2 dùng docmd AUTH — không tự EHLO như smtp.login())
    smtp.ehlo_or_helo_if_needed()
    if auth_mode() == "oauth2":
        token = _oauth_access_token()
        xoauth = f"user={settings.gmail_address}\x01auth=Bearer {token}\x01\x01"
        code, resp = smtp.docmd("AUTH", "XOAUTH2 " + base64.b64encode(xoauth.encode()).decode())
        if int(code) != 235:
            raise RuntimeError(f"SMTP XOAUTH2 thất bại: {code} {resp}")
    else:
        smtp.login(settings.gmail_address, (settings.gmail_app_password or "").replace(" ", ""))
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
    max_msgs = max(1, int(limit or settings.gmail_max_messages or 10))
    folder = settings.gmail_intake_folder or "INBOX"
    conn = _connect_imap()
    messages: list[dict] = []
    try:
        typ, _ = conn.select(_imap_mailbox(folder), readonly=False)
        if typ != "OK":
            raise RuntimeError(f"Không mở được thư mục Gmail '{folder}'.")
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
        return ship, code, ""
    default_id = (settings.gmail_default_shipment or "").strip()
    if default_id:
        ship = db.get(models.Shipment, default_id)
        if ship is None or ship.deleted_at is not None:
            return None, "", f"GMAIL_DEFAULT_SHIPMENT '{default_id}' không tồn tại hoặc đã bị xoá."
        return ship, "", ""
    return None, "", "Không có mã lô (SHP/IMP) trong tiêu đề/nội dung/tên tệp và chưa đặt GMAIL_DEFAULT_SHIPMENT."


def sync_inbox(db: Session, actor=None, limit: int | None = None) -> dict:
    _ensure_allowed_for_live()
    from . import document_ingest, workflow_engine
    from .auth import CurrentUser

    intake_actor = actor or CurrentUser(name="Gmail (tự động)", email=(settings.gmail_address or "").strip(), role="admin", mode="dev")
    result = {
        "configured": True,
        "processed": 0,
        "imported": 0,
        "unmatched": 0,
        "rejected": 0,
        "ignored": 0,
        "duplicates": 0,
        "failed": 0,
        "messages": [],
        "message": "",
    }
    messages = _fetch_messages(limit)
    folder = settings.gmail_intake_folder or "INBOX"
    ack_uids: list[str] = []
    for msg in messages:
        result["processed"] += 1
        uid = str(msg.get("uid") or "").strip()
        mid = (msg.get("message_id") or "").strip()[:500] or f"<no-id-{uuid.uuid4().hex}@local>"
        attachments = msg.get("attachments") or []
        subject = (msg.get("subject") or "")[:500]
        sender = (msg.get("sender") or "")[:300]

        # 1) Claim Message-ID trước khi có side effect (chống trùng khi poller + sync tay chạy đồng thời)
        row = models.EmailIntake(
            id=f"em-{uuid.uuid4().hex[:10]}",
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
                        "Email Gmail bị từ chối",
                        f"{sender or '?'} — {subject or '(không tiêu đề)'}: người gửi không nằm trong danh sách cho phép.",
                        "email",
                        "admin",
                    )
                    log_audit(db, intake_actor, "Đồng bộ Gmail", "email", row.id, {"status": row.status, "sender": sender})
                    db.commit()
                    result["messages"].append(row)
                result["rejected"] += 1
                if uid:
                    ack_uids.append(uid)
                continue

            # 3) Xác định lô (mã lô trong email > lô mặc định; sai/nhiều mã → unmatched)
            matching_text = " ".join([subject, msg.get("body") or "", " ".join(a.get("filename", "") for a in attachments)])
            codes = find_shipment_codes(matching_text)
            ship, used_code, unmatched_reason = _resolve_shipment(db, codes)

            if not attachments:
                row = db.get(models.EmailIntake, row_id)
                if row is not None:
                    row.status = "ignored"
                    row.shipment_id = ship.id if ship is not None else used_code
                    row.error = "Email không có tệp đính kèm hợp lệ (hoặc tệp vượt quá dung lượng cho phép)."
                    row.processed_at = now_stamp()
                    log_audit(db, intake_actor, "Đồng bộ Gmail", "email", row.id, {"status": row.status, "shipmentId": row.shipment_id})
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
                    log_audit(db, intake_actor, "Đồng bộ Gmail", "email", row.id, {"status": row.status, "shipmentId": row.shipment_id})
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
                try:
                    doc = document_ingest.create_shipment_document(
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
                        {"shipmentId": ship.id, "customer": ship.customer, "owner": ship.owner, "documentId": doc.id},
                        actor=intake_actor,
                    )
                    db.commit()
                    db.refresh(doc)
                    row = db.get(models.EmailIntake, row_id)
                    if row is not None:
                        row.documents = [*(row.documents or []), doc.id]
                        db.commit()
                    created_any = True
                    try:
                        workflow_engine.dispatch_outbox(db)
                    except Exception:  # noqa: BLE001
                        pass
                except Exception as exc:  # noqa: BLE001
                    db.rollback()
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
    msg["From"] = (settings.gmail_address or "").strip()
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
    folder = settings.gmail_intake_folder or "INBOX"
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
        "imap": "ok",
        "smtp": "ok",
        "auth_mode": auth_mode(),
        "address": (settings.gmail_address or "").strip(),
        "message": "Kết nối Gmail IMAP/SMTP thành công.",
    }
