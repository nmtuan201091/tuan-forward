"""Kết nối Gmail cho TunForwarder: IMAP nhận chứng từ (→ hồ sơ lô + OCR + workflow) và SMTP gửi email.

- Xác thực: **App Password** (GMAIL_ADDRESS + GMAIL_APP_PASSWORD, cần bật 2FA & App passwords) hoặc
  **OAuth2 XOAUTH2** (GMAIL_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN). Chỉ dùng IMAP/SMTP SSL của Gmail
  (imap.gmail.com:993, smtp.gmail.com:465) — chạy tốt trên Linux, không cần Outlook.
- Chỉ đọc email UNSEEN trong thư mục `GMAIL_INTAKE_FOLDER` (mặc định INBOX), tối đa `GMAIL_MAX_MESSAGES`/lần.
  Khớp lô hàng qua mã `SHP-xxxxxx` / `IMP-xxxxxx` trong tiêu đề + nội dung + tên tệp, hoặc
  `GMAIL_DEFAULT_SHIPMENT`; không khớp → lưu trạng thái `unmatched` + thông báo (không nhập bừa).
- Chống trùng theo Message-ID trong bảng `email_intake`; mỗi tệp đính kèm → tài liệu lô (OCR Tesseract,
  audit "Tải lên tài liệu" source=gmail) → kích hoạt workflow `document.uploaded`.
- SMTP: `send_email()` (API `/email/send`, workflow action `send_email`).
"""
import base64
import email as email_lib
import imaplib
import re
import smtplib
import time
import uuid
from datetime import datetime
from email.header import decode_header
from email.message import EmailMessage
from email.utils import make_msgid, parseaddr, parsedate_to_datetime

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models, realtime, workflow_engine
from .audit import log_audit
from .config import settings

SHIPMENT_CODE_RE = re.compile(r"\b((?:SHP|IMP)-\d{6})\b", re.IGNORECASE)
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class GmailNotConfigured(RuntimeError):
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


def status() -> dict:
    mode = auth_mode()
    configured = is_configured()
    poll = int(settings.gmail_poll_seconds or 0)
    return {
        "configured": configured,
        "address": (settings.gmail_address or "").strip(),
        "auth_mode": mode if configured else "",
        "imap_host": settings.gmail_imap_host,
        "smtp_host": settings.gmail_smtp_host,
        "intake_folder": settings.gmail_intake_folder or "INBOX",
        "poll_seconds": poll,
        "intake_enabled": bool(configured and poll > 0),
        "default_shipment": (settings.gmail_default_shipment or "").strip(),
        "ops_email": (settings.gmail_ops_email or "").strip(),
        "max_messages": int(settings.gmail_max_messages or 10),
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


def _connect_imap():
    conn = imaplib.IMAP4_SSL(settings.gmail_imap_host, int(settings.gmail_imap_port), timeout=settings.gmail_timeout_seconds)
    if auth_mode() == "oauth2":
        token = _oauth_access_token()
        auth = f"user={settings.gmail_address}\x01auth=Bearer {token}\x01\x01".encode()
        conn.authenticate("XOAUTH2", lambda _challenge: auth)
    else:
        conn.login(settings.gmail_address, (settings.gmail_app_password or "").replace(" ", ""))
    return conn


def _connect_smtp():
    smtp = smtplib.SMTP_SSL(settings.gmail_smtp_host, int(settings.gmail_smtp_port), timeout=settings.gmail_timeout_seconds)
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
        received = date_hdr or now_stamp()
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
    return {
        "message_id": message_id[:500],
        "sender": sender[:300],
        "subject": subject[:500],
        "received_at": received,
        "body": body_text,
        "attachments": attachments,
    }


def _fetch_messages(limit: int | None = None) -> list[dict]:
    """Tải email UNSEEN qua IMAP; đánh dấu Seen sau khi đã đọc xong nội dung (tách riêng để test mock)."""
    if not is_configured():
        raise GmailNotConfigured(
            "Chưa cấu hình Gmail. Điền GMAIL_ADDRESS + GMAIL_APP_PASSWORD (hoặc GMAIL_OAUTH_*) trong backend/.env rồi khởi động lại backend."
        )
    max_msgs = max(1, int(limit or settings.gmail_max_messages or 10))
    folder = settings.gmail_intake_folder or "INBOX"
    conn = _connect_imap()
    messages: list[dict] = []
    try:
        typ, _ = conn.select(folder, readonly=False)
        if typ != "OK":
            raise RuntimeError(f"Không mở được thư mục Gmail '{folder}'.")
        typ, data = conn.search(None, "UNSEEN")
        if typ != "OK":
            raise RuntimeError("Tìm email UNSEEN thất bại.")
        uids = (data[0].split() if data and data[0] else [])[-max_msgs:]
        for uid in uids:
            typ, msg_data = conn.fetch(uid, "(RFC822)")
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
        for m in messages:
            try:
                conn.store(m["uid"], "+FLAGS", "\\Seen")
            except Exception:  # noqa: BLE001
                pass
    finally:
        try:
            conn.logout()
        except Exception:  # noqa: BLE001
            pass
    return messages


def find_shipment_code(text: str) -> str:
    match = SHIPMENT_CODE_RE.search(text or "")
    return match.group(1).upper() if match else ""


# ---------------- Intake sync ----------------


def sync_inbox(db: Session, actor=None, limit: int | None = None) -> dict:
    if not is_configured():
        raise GmailNotConfigured(
            "Chưa cấu hình Gmail. Điền GMAIL_ADDRESS + GMAIL_APP_PASSWORD (hoặc GMAIL_OAUTH_*) trong backend/.env rồi khởi động lại backend."
        )
    from . import document_ingest, workflow_engine
    from .auth import CurrentUser

    intake_actor = actor or CurrentUser(name="Gmail (tự động)", email=(settings.gmail_address or "").strip(), role="admin", mode="dev")
    result = {
        "configured": True,
        "processed": 0,
        "imported": 0,
        "unmatched": 0,
        "ignored": 0,
        "duplicates": 0,
        "failed": 0,
        "messages": [],
        "message": "",
    }
    messages = _fetch_messages(limit)
    for msg in messages:
        result["processed"] += 1
        mid = (msg.get("message_id") or "").strip()[:500] or f"<no-id-{uuid.uuid4().hex}@local>"
        existing = db.scalars(select(models.EmailIntake).where(models.EmailIntake.message_id == mid)).first()
        if existing is not None:
            result["duplicates"] += 1
            result["messages"].append(existing)
            continue

        attachments = msg.get("attachments") or []
        subject = (msg.get("subject") or "")[:500]
        sender = (msg.get("sender") or "")[:300]
        matching_text = " ".join([subject, msg.get("body") or "", " ".join(a.get("filename", "") for a in attachments)])
        code = find_shipment_code(matching_text)
        ship = None
        if code:
            ship = db.get(models.Shipment, code)
            if ship is not None and ship.deleted_at is not None:
                ship = None
        if ship is None and (settings.gmail_default_shipment or "").strip():
            default_id = settings.gmail_default_shipment.strip()
            ship = db.get(models.Shipment, default_id)
            if ship is not None and ship.deleted_at is not None:
                ship = None

        row = models.EmailIntake(
            id=f"em-{uuid.uuid4().hex[:10]}",
            message_id=mid,
            sender=sender,
            subject=subject,
            received_at=msg.get("received_at") or "",
            processed_at=now_stamp(),
            attachments=[a.get("filename", "") for a in attachments],
        )
        try:
            if not attachments:
                row.status = "ignored"
                row.shipment_id = ship.id if ship is not None else ""
                row.error = "Email không có tệp đính kèm hợp lệ (hoặc tệp vượt quá dung lượng cho phép)."
                db.add(row)
                log_audit(db, intake_actor, "Đồng bộ Gmail", "email", row.id, {"status": row.status, "shipmentId": row.shipment_id})
                db.commit()
                result["ignored"] += 1
                result["messages"].append(row)
            elif ship is None:
                row.status = "unmatched"
                row.shipment_id = code
                row.error = "Không tìm thấy mã lô (SHP/IMP) trong tiêu đề/nội dung/tên tệp và chưa đặt GMAIL_DEFAULT_SHIPMENT."
                realtime.queue_notification(
                    db,
                    "Email chứng từ chưa gắn lô",
                    f"{sender or '?'} — {subject or '(không tiêu đề)'} · {len(attachments)} tệp đính kèm. Thêm mã lô (vd SHP-261201) vào tiêu đề/nội dung để tự động nhập.",
                    "email",
                    "all",
                )
                db.add(row)
                log_audit(db, intake_actor, "Đồng bộ Gmail", "email", row.id, {"status": row.status, "shipmentId": row.shipment_id})
                db.commit()
                result["unmatched"] += 1
                result["messages"].append(row)
            else:
                row.shipment_id = ship.id
                row.documents = []
                for att in attachments:
                    try:
                        doc = document_ingest.create_shipment_document(
                            db, ship, att.get("filename", "tai-lieu"), att.get("content_type", "application/octet-stream"), att.get("data", b""), intake_actor, source="gmail"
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
                        row.documents = [*row.documents, doc.id]
                    except Exception as exc:  # noqa: BLE001
                        db.rollback()
                        row.error = (row.error + f" | {att.get('filename', '?')}: {exc}")[:1000]
                # sau commit/rollback, row chưa được thêm vào DB — thêm lại
                if row.documents:
                    row.status = "imported"
                    result["imported"] += 1
                else:
                    row.status = "failed"
                    result["failed"] += 1
                db.add(row)
                log_audit(db, intake_actor, "Đồng bộ Gmail", "email", row.id, {"status": row.status, "shipmentId": row.shipment_id, "documents": row.documents})
                db.commit()
                try:
                    workflow_engine.dispatch_outbox(db)
                except Exception:  # noqa: BLE001
                    pass
                result["messages"].append(row)
        except Exception as exc:  # noqa: BLE001
            db.rollback()
            row.status = "failed"
            row.error = (row.error + f" | {exc}")[:1000]
            db.add(row)
            try:
                db.commit()
            except Exception:  # noqa: BLE001
                db.rollback()
            result["failed"] += 1
            result["messages"].append(row)

    result["message"] = (
        f"Đã quét {result['processed']} email: {result['imported']} nhập chứng từ, "
        f"{result['unmatched']} chưa gắn lô, {result['ignored']} bỏ qua, "
        f"{result['duplicates']} trùng, {result['failed']} lỗi."
    )
    return result


# ---------------- SMTP ----------------


def _require_configured() -> None:
    if not is_configured():
        raise GmailNotConfigured(
            "Chưa cấu hình Gmail. Điền GMAIL_ADDRESS + GMAIL_APP_PASSWORD (hoặc GMAIL_OAUTH_*) trong backend/.env rồi khởi động lại backend."
        )


def send_email(to: str, subject: str, body: str, cc: str = "") -> dict:
    _require_configured()
    to = (to or "").strip()
    cc = (cc or "").strip()
    if not to:
        raise ValueError("Thiếu địa chỉ người nhận.")
    for addr in [x.strip() for x in to.split(",") if x.strip()] + [x.strip() for x in cc.split(",") if x.strip()]:
        if not EMAIL_RE.match(addr):
            raise ValueError(f"Địa chỉ email không hợp lệ: {addr}")
    msg = EmailMessage()
    msg["From"] = settings.gmail_address.strip()
    msg["To"] = to
    if cc:
        msg["Cc"] = cc
    msg["Subject"] = (subject or "").strip()[:300] or "Thông báo TunForwarder"
    msg["Message-ID"] = make_msgid(domain="tunforwarder.local")
    msg.set_content(body or "")
    smtp = _connect_smtp()
    try:
        smtp.send_message(msg)
    finally:
        try:
            smtp.quit()
        except Exception:  # noqa: BLE001
            pass
    return {
        "message_id": msg["Message-ID"],
        "to": to,
        "cc": cc,
        "subject": msg["Subject"],
        "auth_mode": auth_mode(),
        "message": f"Đã gửi email tới {to}.",
    }


def test_connection() -> dict:
    _require_configured()
    folder = settings.gmail_intake_folder or "INBOX"
    try:
        conn = _connect_imap()
        try:
            typ, _ = conn.select(folder, readonly=True)
            if typ != "OK":
                raise RuntimeError(f"Không mở được thư mục {folder}")
        finally:
            try:
                conn.logout()
            except Exception:  # noqa: BLE001
                pass
    except GmailNotConfigured:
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
        "address": settings.gmail_address.strip(),
        "message": "Kết nối Gmail IMAP/SMTP thành công.",
    }
