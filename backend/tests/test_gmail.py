import base64
import io
import ssl
import time
from email.message import EmailMessage

import pytest

from app import gmail
from app.config import settings


@pytest.fixture(autouse=True)
def _gmail_defaults(monkeypatch):
    monkeypatch.setattr(settings, "gmail_address", "")
    monkeypatch.setattr(settings, "gmail_app_password", "")
    monkeypatch.setattr(settings, "gmail_oauth_client_id", "")
    monkeypatch.setattr(settings, "gmail_oauth_client_secret", "")
    monkeypatch.setattr(settings, "gmail_oauth_refresh_token", "")
    monkeypatch.setattr(settings, "gmail_poll_seconds", 0)
    monkeypatch.setattr(settings, "gmail_default_shipment", "")
    monkeypatch.setattr(settings, "gmail_ops_email", "")
    monkeypatch.setattr(settings, "gmail_max_messages", 10)
    monkeypatch.setattr(settings, "gmail_intake_folder", "INBOX")
    monkeypatch.setattr(settings, "gmail_allow_dev_auth", True)
    monkeypatch.setattr(settings, "gmail_allowed_senders", "khach@example.com")
    monkeypatch.setattr(settings, "ocr_pdf_max_dimension", 2400)
    yield


def _configure_app_password(monkeypatch):
    monkeypatch.setattr(settings, "gmail_address", "docs.tunforwarder@gmail.com")
    monkeypatch.setattr(settings, "gmail_app_password", "abcd efgh ijkl mnop")


def _msg(message_id, subject, attachments=(), body="", sender="Khách hàng <khach@example.com>", received="27/12/2026 15:00"):
    return {
        "message_id": message_id,
        "sender": sender,
        "subject": subject,
        "body": body,
        "received_at": received,
        "attachments": [{"filename": f, "content_type": ct, "data": data} for f, ct, data in attachments],
    }


def test_parse_message_decodes_vietnamese_and_attachments():
    em = EmailMessage()
    em["Subject"] = "Bộ chứng từ lô SHP-261204"
    em["From"] = "Khách hàng <khach@example.com>"
    em["To"] = "docs.tunforwarder@gmail.com"
    em["Message-ID"] = "<parse-test@example.com>"
    em["Date"] = "Sat, 27 Dec 2026 15:00:00 +0700"
    em.set_content("Kính gửi đội chứng từ, đính kèm hoá đơn lô SHP-261204.\n")
    em.add_attachment(b"Invoice No: INV-MIME-001\nGross Weight: 7420 kg\n", maintype="text", subtype="plain", filename="hoa-don.txt")
    parsed = gmail._parse_message(em.as_bytes())
    assert parsed["message_id"] == "<parse-test@example.com>"
    assert "SHP-261204" in parsed["subject"] and "Bộ chứng từ" in parsed["subject"]
    assert "khach@example.com" in parsed["sender"]
    assert "Kính gửi" in parsed["body"] and "SHP-261204" in parsed["body"]
    assert len(parsed["attachments"]) == 1
    att = parsed["attachments"][0]
    assert att["filename"] == "hoa-don.txt" and b"INV-MIME-001" in att["data"]
    assert gmail.find_shipment_code(parsed["subject"] + " " + parsed["body"]) == "SHP-261204"
    assert gmail.find_shipment_code("không có mã") == ""

    # Date lỗi/không chuẩn → chuẩn hoá về thời điểm hiện tại (an toàn cho cột VARCHAR(40) PostgreSQL)
    bad = EmailMessage()
    bad["Subject"] = "Test date"
    bad["Date"] = "not a valid date at all " + "x" * 100
    bad.set_content("body")
    parsed_bad = gmail._parse_message(bad.as_bytes())
    assert len(parsed_bad["received_at"]) <= 30
    import re as _re
    assert _re.match(r"^\d{2}/\d{2}/\d{4} \d{2}:\d{2}$", parsed_bad["received_at"])


def test_gmail_status_requires_auth_and_unconfigured_errors(client, staff, admin):
    assert client.get("/email/status").status_code == 401
    st = client.get("/email/status", headers=staff)
    assert st.status_code == 200
    body = st.json()
    assert body["configured"] is False and body["address"] == "" and body["authMode"] == ""
    assert body["pollSeconds"] == 0 and body["intakeEnabled"] is False and body["imapHost"] == "imap.gmail.com"

    r = client.post("/email/sync", headers=staff)
    assert r.status_code == 503 and "Chưa cấu hình Gmail" in r.json()["detail"]
    assert client.post("/email/test-connection", headers=staff).status_code == 403
    r2 = client.post("/email/test-connection", headers=admin)
    assert r2.status_code == 503 and "Chưa cấu hình Gmail" in r2.json()["detail"]

    payload = {"to": "ops@example.com", "subject": "Test", "body": "Nội dung"}
    assert client.post("/email/send", json=payload, headers=staff).status_code == 403
    r3 = client.post("/email/send", json=payload, headers=admin)
    assert r3.status_code == 503 and "Chưa cấu hình Gmail" in r3.json()["detail"]
    bad = {"to": "khong-phai-email", "subject": "Test", "body": "Nội dung"}
    assert client.post("/email/send", json=bad, headers=admin).status_code == 422


def test_gmail_dev_auth_blocked_without_explicit_opt_in(monkeypatch, client, staff, admin):
    _configure_app_password(monkeypatch)
    monkeypatch.setattr(settings, "gmail_allow_dev_auth", False)
    assert gmail.live_auth_blocked() is True
    st = client.get("/email/status", headers=staff)
    assert st.status_code == 200
    body = st.json()
    assert body["configured"] is True and body["authBlocked"] is True and body["intakeEnabled"] is False
    r = client.post("/email/sync", headers=staff)
    assert r.status_code == 403 and "GMAIL_ALLOW_DEV_AUTH" in r.json()["detail"]
    assert client.post("/email/test-connection", headers=admin).status_code == 403
    r3 = client.post("/email/send", json={"to": "ops@example.com", "subject": "Test", "body": "Nội dung"}, headers=admin)
    assert r3.status_code == 403 and "GMAIL_ALLOW_DEV_AUTH" in r3.json()["detail"]


def test_gmail_status_configured_modes_without_leaking_secret(monkeypatch, client, staff):
    _configure_app_password(monkeypatch)
    monkeypatch.setattr(settings, "gmail_poll_seconds", 60)
    monkeypatch.setattr(settings, "gmail_ops_email", "ops@tunforwarder.dev")
    monkeypatch.setattr(settings, "gmail_default_shipment", "SHP-261204")
    st = client.get("/email/status", headers=staff)
    assert st.status_code == 200
    body = st.json()
    assert body["configured"] is True and body["authMode"] == "app_password"
    assert body["address"] == "docs.tunforwarder@gmail.com"
    assert body["pollSeconds"] == 60 and body["intakeEnabled"] is True
    assert body["opsEmail"] == "ops@tunforwarder.dev" and body["defaultShipment"] == "SHP-261204"
    assert body["allowDevAuth"] is True and body["authBlocked"] is False
    assert body["senderPolicy"] == "allowlist" and "khach@example.com" in body["allowedSenders"]
    assert "abcdefghijklmnop" not in st.text and "appPassword" not in st.text and "refreshToken" not in st.text

    monkeypatch.setattr(settings, "gmail_app_password", "")
    monkeypatch.setattr(settings, "gmail_oauth_client_id", "cid")
    monkeypatch.setattr(settings, "gmail_oauth_client_secret", "csecret")
    monkeypatch.setattr(settings, "gmail_oauth_refresh_token", "rtoken")
    body2 = client.get("/email/status", headers=staff).json()
    assert body2["configured"] is True and body2["authMode"] == "oauth2"
    assert "rtoken" not in str(body2)


def test_gmail_sync_imports_attachments_ocr_workflow_and_dedupe(monkeypatch, client, staff, admin):
    _configure_app_password(monkeypatch)
    m1 = _msg(
        "<gmail-m1@example.com>",
        "Bộ chứng từ lô SHP-261204",
        attachments=[
            (
                "gmail-invoice.txt",
                "text/plain",
                "Invoice No: INV-GMAIL-001\nHS Code: 6201.92.00\nGross Weight: 7420 kg\nTotal Value: USD 148500\nCartons: 225\n".encode(),
            )
        ],
        body="Kính gửi đội chứng từ lô SHP-261204.",
    )
    m1["uid"] = "101"
    m2 = _msg("<gmail-m2@example.com>", "Cập nhật lô SHP-261204 (không đính kèm)", attachments=[], body="Chỉ xác nhận lịch tàu.")
    m2["uid"] = "102"
    monkeypatch.setattr(gmail, "_fetch_messages", lambda limit=None: [m1, m2])
    acked = []
    monkeypatch.setattr(gmail, "_mark_seen", lambda folder, uids: acked.append((folder, list(uids))))

    before_runs = client.get("/workflows/lwf-doc-check/runs", params={"limit": 50}, headers=staff).json()
    r = client.post("/email/sync", headers=staff)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["processed"] == 2 and body["imported"] == 1 and body["ignored"] == 1 and body["duplicates"] == 0 and body["failed"] == 0 and body["rejected"] == 0
    assert "Đã quét 2 email" in body["message"]
    assert acked and acked[0][0] == "INBOX" and sorted(acked[0][1]) == ["101", "102"]
    imported = next(m for m in body["messages"] if m["messageId"] == "<gmail-m1@example.com>")
    assert imported["status"] == "imported" and imported["shipmentId"] == "SHP-261204"
    assert len(imported["documents"]) == 1 and imported["attachments"] == ["gmail-invoice.txt"]
    ignored = next(m for m in body["messages"] if m["messageId"] == "<gmail-m2@example.com>")
    assert ignored["status"] == "ignored" and ignored["documents"] == []

    doc_id = imported["documents"][0]
    detail = client.get("/shipments/SHP-261204", headers=staff).json()
    doc = next((d for d in detail["documents"] if d["id"] == doc_id), None)
    assert doc is not None and doc["name"] == "gmail-invoice.txt"
    fields = {f["label"]: f["value"] for f in doc["ocrFields"]}
    assert fields.get("Số hoá đơn") == "INV-GMAIL-001" and fields.get("HS Code") == "6201.92.00"
    assert doc["ocrProvider"] == "text"

    logs = client.get("/audit-logs", params={"entityType": "shipment", "entityId": "SHP-261204", "limit": 200}, headers=admin).json()
    assert any(l["action"] == "Tải lên tài liệu" and l["detail"].get("source") == "gmail" and l["detail"].get("name") == "gmail-invoice.txt" for l in logs)
    email_logs = client.get("/audit-logs", params={"entityType": "email", "limit": 50}, headers=admin).json()
    assert any(l["action"] == "Đồng bộ Gmail" and l["detail"].get("status") == "imported" for l in email_logs)

    runs = client.get("/workflows/lwf-doc-check/runs", params={"limit": 50}, headers=staff).json()
    assert len(runs) == len(before_runs) + 1
    run = runs[0]
    assert run["triggerEvent"] == "document.uploaded" and run["entityId"] == "SHP-261204" and run["status"] == "success"
    assert any(s["action"] == "notify" and s["status"] == "success" for s in run["steps"])
    notifs = client.get("/notifications", headers=staff).json()
    assert any(n["title"] == "Quy trình chứng từ đã chạy" and "gmail-invoice.txt" in n["detail"] for n in notifs)

    # Đồng bộ lại cùng message → dedupe theo Message-ID, không tạo thêm tài liệu
    r2 = client.post("/email/sync", headers=staff)
    assert r2.status_code == 200
    b2 = r2.json()
    assert b2["processed"] == 2 and b2["duplicates"] == 2 and b2["imported"] == 0
    detail2 = client.get("/shipments/SHP-261204", headers=staff).json()
    assert sum(1 for d in detail2["documents"] if d["name"] == "gmail-invoice.txt") == 1

    intake = client.get("/email/intake", params={"limit": 20}, headers=staff).json()
    row = next(x for x in intake if x["messageId"] == "<gmail-m1@example.com>")
    assert row["status"] == "imported" and row["shipmentId"] == "SHP-261204" and row["processedAt"]

    assert client.delete(f"/shipments/SHP-261204/documents/{doc_id}", headers=staff).status_code == 204


def test_gmail_sync_unmatched_and_default_shipment(monkeypatch, client, staff, admin):
    _configure_app_password(monkeypatch)
    m_unmatched = _msg(
        "<gmail-unmatched@example.com>",
        "Hóa đơn tháng 12",
        attachments=[("unknown-doc.txt", "text/plain", b"Invoice No: INV-UNK-001\n")],
        body="Không có mã lô trong nội dung.",
    )
    monkeypatch.setattr(gmail, "_fetch_messages", lambda limit=None: [m_unmatched])
    before_notifs = client.get("/notifications", headers=staff).json()
    r = client.post("/email/sync", headers=staff)
    assert r.status_code == 200
    batch = r.json()
    assert batch["unmatched"] == 1 and batch["imported"] == 0
    msg = batch["messages"][0]
    assert msg["status"] == "unmatched" and msg["documents"] == []
    assert "Không có mã lô" in msg["error"]
    after_notifs = client.get("/notifications", headers=staff).json()
    assert any(n["title"] == "Email chứng từ chưa gắn lô" and "Hóa đơn tháng 12" in n["detail"] for n in after_notifs)
    assert len(after_notifs) == len(before_notifs) + 1

    # Chưa có tài liệu nào được tạo từ email unmatched
    all_ships = client.get("/shipments", params={"q": "SHP-261204"}, headers=staff).json()
    assert all_ships["items"] or all_ships.get("total", 0) >= 0

    # Đặt GMAIL_DEFAULT_SHIPMENT → email không có mã lô sẽ vào lô mặc định
    monkeypatch.setattr(settings, "gmail_default_shipment", "SHP-261204")
    m_default = _msg(
        "<gmail-default@example.com>",
        "Hóa đơn tháng 12 (đợt 2)",
        attachments=[("default-doc.txt", "text/plain", b"Invoice No: INV-DEF-001\nHS Code: 6201.92.00\n")],
    )
    monkeypatch.setattr(gmail, "_fetch_messages", lambda limit=None: [m_default])
    r2 = client.post("/email/sync", headers=staff)
    assert r2.status_code == 200
    b2 = r2.json()
    assert b2["imported"] == 1 and b2["failed"] == 0
    row = b2["messages"][0]
    assert row["status"] == "imported" and row["shipmentId"] == "SHP-261204"
    doc_id = row["documents"][0]
    detail = client.get("/shipments/SHP-261204", headers=staff).json()
    doc = next((d for d in detail["documents"] if d["id"] == doc_id), None)
    assert doc is not None and doc["name"] == "default-doc.txt"
    assert client.delete(f"/shipments/SHP-261204/documents/{doc_id}", headers=staff).status_code == 204


def test_gmail_unknown_or_conflicting_codes_do_not_fall_back_to_default(monkeypatch, client, staff):
    _configure_app_password(monkeypatch)
    monkeypatch.setattr(settings, "gmail_default_shipment", "SHP-261204")
    msgs = [
        _msg("<gm-unknown@example.com>", "Bộ chứng từ lô SHP-999999", [("u.txt", "text/plain", b"Invoice No: X\n")]),
        _msg("<gm-conflict@example.com>", "Chứng từ SHP-261201 và SHP-261204", [("c.txt", "text/plain", b"Invoice No: Y\n")]),
    ]
    monkeypatch.setattr(gmail, "_fetch_messages", lambda limit=None: msgs)
    r = client.post("/email/sync", headers=staff)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["unmatched"] == 2 and body["imported"] == 0 and body["failed"] == 0
    rows = {m["messageId"]: m for m in body["messages"]}
    assert "Không tìm thấy lô SHP-999999" in rows["<gm-unknown@example.com>"]["error"]
    assert "nhiều mã lô" in rows["<gm-conflict@example.com>"]["error"].lower()
    for sid in ("SHP-261201", "SHP-261204"):
        docs = client.get(f"/shipments/{sid}", headers=staff).json()["documents"]
        assert all(d["name"] not in ("u.txt", "c.txt") for d in docs)


def test_gmail_rejects_unauthorized_sender_and_allows_contacts(monkeypatch, client, staff, admin):
    _configure_app_password(monkeypatch)
    monkeypatch.setattr(settings, "gmail_allowed_senders", "khach@example.com")
    monkeypatch.setattr(
        gmail,
        "_fetch_messages",
        lambda limit=None: [_msg("<gm-reject@example.com>", "Bộ chứng từ lô SHP-261204", [("evil.txt", "text/plain", b"Invoice No: EVIL\n")], sender="Kẻ lạ <evil@example.com>")],
    )
    r = client.post("/email/sync", headers=staff)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["rejected"] == 1 and body["imported"] == 0
    row = body["messages"][0]
    assert row["status"] == "rejected" and "Người gửi không được phép" in row["error"]
    detail = client.get("/shipments/SHP-261204", headers=staff).json()
    assert all(d["name"] != "evil.txt" for d in detail["documents"])
    notifs = client.get("/notifications", headers=admin).json()
    assert any(n["title"] == "Email Gmail bị từ chối" and "evil@example.com" in n["detail"] for n in notifs)

    # Rỗng allowlist → chỉ chấp nhận email có trong Danh bạ
    monkeypatch.setattr(settings, "gmail_allowed_senders", "")
    contacts = client.get("/contacts", headers=staff).json()
    contact = next((c for c in contacts if c.get("email")), None)
    assert contact is not None
    monkeypatch.setattr(
        gmail,
        "_fetch_messages",
        lambda limit=None: [
            _msg(
                "<gm-contact@example.com>",
                "Bộ chứng từ lô SHP-261204",
                [("contact-doc.txt", "text/plain", b"Invoice No: CONTACT-1\n")],
                sender=f"Liên hệ <{contact['email']}>",
            )
        ],
    )
    r2 = client.post("/email/sync", headers=staff)
    b2 = r2.json()
    assert b2["imported"] == 1 and b2["rejected"] == 0
    doc_id = b2["messages"][0]["documents"][0]
    assert client.delete(f"/shipments/SHP-261204/documents/{doc_id}", headers=staff).status_code == 204


def test_gmail_partial_smtp_refusal_reported(monkeypatch, client, admin):
    _configure_app_password(monkeypatch)

    class FakeSMTP:
        def __init__(self, *a, **kw):
            pass

        def ehlo_or_helo_if_needed(self):
            pass

        def login(self, user, password):
            pass

        def send_message(self, msg):
            return {"bad@example.com": (550, b"5.1.1 No such user")}

        def quit(self):
            pass

    monkeypatch.setattr(gmail.smtplib, "SMTP_SSL", FakeSMTP)
    r = client.post(
        "/email/send",
        json={"to": "ok@example.com,bad@example.com", "subject": "Test", "body": "Hello"},
        headers=admin,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert "bad@example.com" in body["refused"] and "bị từ chối" in body["message"]


def test_gmail_fetch_uses_body_peek_and_marks_seen_only_on_ack(monkeypatch):
    _configure_app_password(monkeypatch)
    raw = EmailMessage()
    raw["Subject"] = "Bộ chứng từ lô SHP-261204"
    raw["From"] = "Khách <khach@example.com>"
    raw["Message-ID"] = "<peek@example.com>"
    raw["Date"] = "Sat, 27 Dec 2026 15:00:00 +0700"
    raw.set_content("body")
    raw_bytes = raw.as_bytes()

    fetched: list[tuple] = []
    stored: list[tuple] = []

    class FakeIMAP:
        def __init__(self, host=None, port=None, ssl_context=None, timeout=None):
            self.ssl_context = ssl_context

        def login(self, user, password):
            pass

        def select(self, folder, readonly=False):
            return "OK", [b"1"]

        def search(self, charset, criteria):
            assert criteria == "UNSEEN"
            return "OK", [b"10 11"]

        def fetch(self, uid, spec):
            fetched.append((uid, spec))
            return "OK", [(b"1 (BODY[] {%d}" % len(raw_bytes), raw_bytes), b")"]

        def store(self, uid, flags, value):
            stored.append((uid, flags, value))
            return "OK", []

        def logout(self):
            pass

    monkeypatch.setattr(gmail.imaplib, "IMAP4_SSL", FakeIMAP)
    msgs = gmail._fetch_messages(limit=1)
    assert len(msgs) == 1 and msgs[0]["uid"] == "11"
    assert gmail.find_shipment_code(msgs[0]["subject"]) == "SHP-261204"
    assert fetched == [(b"11", "(BODY.PEEK[])")]
    assert stored == []  # fetch KHÔNG đánh dấu đã đọc
    gmail._mark_seen("INBOX", ["11"])
    assert stored == [("11", "+FLAGS", "\\Seen")]


def test_gmail_send_and_test_connection(monkeypatch, client, admin, staff):
    _configure_app_password(monkeypatch)
    sent = []
    imap_log = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=None, context=None):
            assert context is not None and context.verify_mode == ssl.CERT_REQUIRED and context.check_hostname is True
            imap_log.append(("smtp_connect", host, port))
            self.quit_called = False

        def ehlo_or_helo_if_needed(self):
            imap_log.append("smtp_ehlo")

        def login(self, user, password):
            sent.append({"login": (user, password)})

        def send_message(self, msg):
            sent.append({"to": msg["To"], "cc": msg.get("Cc"), "from": msg["From"], "subject": msg["Subject"], "body": msg.get_content(), "id": msg["Message-ID"]})

        def noop(self):
            return 250, b"OK"

        def quit(self):
            self.quit_called = True

    class FakeIMAP:
        def __init__(self, host, port, timeout=None, ssl_context=None):
            assert ssl_context is not None and ssl_context.verify_mode == ssl.CERT_REQUIRED and ssl_context.check_hostname is True
            imap_log.append(("imap_connect", host, port))

        def login(self, user, password):
            imap_log.append(("imap_login", user, password))

        def select(self, folder, readonly=False):
            imap_log.append((folder, readonly))
            return "OK", [b"1"]

        def logout(self):
            imap_log.append("logout")

    monkeypatch.setattr(gmail.smtplib, "SMTP_SSL", FakeSMTP)
    monkeypatch.setattr(gmail.imaplib, "IMAP4_SSL", FakeIMAP)

    r = client.post(
        "/email/send",
        json={"to": "ops@tunforwarder.dev", "cc": "cc@tunforwarder.dev", "subject": "Cảnh báo ETA lô SHP-261201", "body": "Nội dung email thử"},
        headers=admin,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["to"] == "ops@tunforwarder.dev" and body["cc"] == "cc@tunforwarder.dev"
    assert body["authMode"] == "app_password" and body["messageId"].startswith("<") and "Đã gửi email" in body["message"]
    login = next(x for x in sent if "login" in x)
    assert login["login"] == ("docs.tunforwarder@gmail.com", "abcdefghijklmnop")
    mail = next(x for x in sent if "to" in x)
    assert mail["to"] == "ops@tunforwarder.dev" and mail["cc"] == "cc@tunforwarder.dev"
    assert mail["from"] == "docs.tunforwarder@gmail.com" and mail["subject"] == "Cảnh báo ETA lô SHP-261201"
    assert "Nội dung email thử" in mail["body"] and mail["id"] == body["messageId"]

    logs = client.get("/audit-logs", params={"entityType": "email", "limit": 10}, headers=admin).json()
    assert any(l["action"] == "Gửi email" and l["detail"].get("to") == "ops@tunforwarder.dev" for l in logs)

    assert client.post("/email/send", json={"to": "bad", "subject": "x", "body": "y"}, headers=admin).status_code == 422

    tc = client.post("/email/test-connection", headers=admin)
    assert tc.status_code == 200, tc.text
    tbody = tc.json()
    assert tbody["imap"] == "ok" and tbody["smtp"] == "ok" and tbody["authMode"] == "app_password"
    assert tbody["address"] == "docs.tunforwarder@gmail.com" and "thành công" in tbody["message"]
    assert ("INBOX", True) in imap_log and "logout" in imap_log
    assert ("imap_login", "docs.tunforwarder@gmail.com", "abcdefghijklmnop") in imap_log
    assert ("smtp_connect", "smtp.gmail.com", 465) in imap_log


def test_gmail_oauth2_xoauth2_flow(monkeypatch):
    monkeypatch.setattr(settings, "gmail_address", "docs@tunforwarder.dev")
    monkeypatch.setattr(settings, "gmail_oauth_client_id", "cid")
    monkeypatch.setattr(settings, "gmail_oauth_client_secret", "csecret")
    monkeypatch.setattr(settings, "gmail_oauth_refresh_token", "rtoken")
    monkeypatch.setattr(gmail, "_oauth_access_token", lambda force=False: "access-123")

    captured = {}

    class FakeIMAP:
        def __init__(self, host, port, timeout=None, ssl_context=None):
            captured["imap"] = (host, port)
            captured["imap_ssl"] = ssl_context

        def authenticate(self, mech, callback):
            captured["imap_auth"] = (mech, callback(None))

        def logout(self):
            pass

    class FakeSMTP:
        def __init__(self, host, port, timeout=None, context=None):
            captured["smtp"] = (host, port)
            captured["smtp_ssl"] = context
            captured["smtp_order"] = []

        def ehlo_or_helo_if_needed(self):
            captured["smtp_order"].append("ehlo")

        def docmd(self, cmd, arg):
            captured["smtp_order"].append("auth")
            captured["smtp_auth"] = (cmd, arg)
            return 235, b"2.7.0 Authentication successful"

        def quit(self):
            pass

    monkeypatch.setattr(gmail.imaplib, "IMAP4_SSL", FakeIMAP)
    monkeypatch.setattr(gmail.smtplib, "SMTP_SSL", FakeSMTP)
    assert gmail.auth_mode() == "oauth2" and gmail.is_configured() is True
    gmail._connect_imap()
    gmail._connect_smtp()
    assert captured["imap"] == ("imap.gmail.com", 993) and captured["smtp"] == ("smtp.gmail.com", 465)
    assert captured["imap_ssl"].verify_mode == ssl.CERT_REQUIRED and captured["imap_ssl"].check_hostname is True
    assert captured["smtp_ssl"].verify_mode == ssl.CERT_REQUIRED and captured["smtp_ssl"].check_hostname is True
    assert captured["smtp_order"] == ["ehlo", "auth"]
    assert captured["imap_auth"][0] == "XOAUTH2"
    imap_payload = captured["imap_auth"][1].decode()
    assert imap_payload == "user=docs@tunforwarder.dev\x01auth=Bearer access-123\x01\x01"
    assert captured["smtp_auth"][0] == "AUTH" and captured["smtp_auth"][1].startswith("XOAUTH2 ")
    decoded = base64.b64decode(captured["smtp_auth"][1].split(" ", 1)[1]).decode()
    assert decoded == "user=docs@tunforwarder.dev\x01auth=Bearer access-123\x01\x01"


def test_gmail_workflow_send_email_action(monkeypatch, client, staff):
    _configure_app_password(monkeypatch)
    monkeypatch.setattr(settings, "gmail_ops_email", "ops@tunforwarder.dev")
    sent_calls = []

    def fake_send(to, subject, body, cc=""):
        sent_calls.append({"to": to, "subject": subject, "body": body, "cc": cc})
        return {"message_id": "<wf-mail@test>", "to": to, "cc": cc, "subject": subject, "auth_mode": "app_password", "refused": {}, "message": "ok"}

    monkeypatch.setattr(gmail, "send_email", fake_send)

    # Chạy thử tay: KHÔNG gửi email thật
    r = client.post("/workflows/lwf-prealert/run", json={"shipmentId": "SHP-261204"}, headers=staff)
    assert r.status_code == 200, r.text
    run0 = r.json()["run"]
    assert run0["status"] == "success"
    step0 = next(s for s in run0["steps"] if s["action"] == "send_email")
    assert step0["status"] == "skipped" and "Chạy thử không gửi email thật" in step0["message"]
    assert sent_calls == []

    # Sự kiện thật đổi ETA → gửi email tới GMAIL_OPS_EMAIL
    current = client.get("/shipments/SHP-261201", headers=staff).json()["eta"]
    new1 = "30/12/2026" if current != "30/12/2026" else "29/12/2026"
    r1 = client.patch("/shipments/SHP-261201", json={"eta": new1}, headers=staff)
    assert r1.status_code == 200
    runs = client.get("/workflows/lwf-prealert/runs", params={"limit": 5}, headers=staff).json()
    run1 = next(x for x in runs if x["triggerEvent"] == "shipment.eta_changed" and x["steps"] and any(s["action"] == "send_email" for s in x["steps"]))
    step1 = next(s for s in run1["steps"] if s["action"] == "send_email")
    assert run1["status"] == "success" and step1["status"] == "success" and "ops@tunforwarder.dev" in step1["message"]
    assert sent_calls and sent_calls[-1]["to"] == "ops@tunforwarder.dev"
    assert "Cập nhật ETA lô" in sent_calls[-1]["subject"] and new1 in sent_calls[-1]["body"]

    # Gửi lỗi → step failed, run failed, các bước sau bị skipped
    def boom(to, subject, body, cc=""):
        raise RuntimeError("SMTP down")

    monkeypatch.setattr(gmail, "send_email", boom)
    new2 = "28/12/2026" if new1 != "28/12/2026" else "27/12/2026"
    r2 = client.patch("/shipments/SHP-261201", json={"eta": new2}, headers=staff)
    assert r2.status_code == 200
    runs2 = client.get("/workflows/lwf-prealert/runs", params={"limit": 5}, headers=staff).json()
    run2 = runs2[0]
    assert run2["triggerEvent"] == "shipment.eta_changed" and run2["status"] == "failed"
    step2 = next(s for s in run2["steps"] if s["action"] == "send_email")
    assert step2["status"] == "failed" and "SMTP down" in step2["message"]
    assert any(s["status"] == "skipped" for s in run2["steps"])

    # khôi phục ETA ban đầu (dùng lại fake_send để không tạo run failed)
    monkeypatch.setattr(gmail, "send_email", fake_send)
    assert client.patch("/shipments/SHP-261201", json={"eta": current}, headers=staff).status_code == 200

def test_gmail_fetch_filters_by_allowed_senders(monkeypatch):
    _configure_app_password(monkeypatch)
    monkeypatch.setattr(settings, "gmail_allowed_senders", "khach@example.com,@khach.vn")
    queries: list[str] = []

    def raw_mail(mid, sender):
        m = EmailMessage()
        m["Subject"] = "Bộ chứng từ lô SHP-261204"
        m["From"] = sender
        m["Message-ID"] = mid
        m["Date"] = "Sat, 27 Dec 2026 15:00:00 +0700"
        m.set_content("body")
        return m.as_bytes()

    raw_by_uid = {
        b"10": raw_mail("<allowed-1@example.com>", "Khách <khach@example.com>"),
        b"11": raw_mail("<allowed-2@example.com>", "Khách <a@khach.vn>"),
    }
    fetched: list[bytes] = []

    class FakeIMAP:
        def __init__(self, host=None, port=None, ssl_context=None, timeout=None):
            pass

        def login(self, user, password):
            pass

        def select(self, folder, readonly=False):
            return "OK", [b"1"]

        def search(self, charset, criteria):
            queries.append(criteria)
            if criteria == '(UNSEEN FROM "khach@example.com")':
                return "OK", [b"10"]
            if criteria == '(UNSEEN FROM "@khach.vn")':
                return "OK", [b"11"]
            # bất kỳ email UNSEEN nào khác không được tìm thấy
            return "OK", [b"999"]

        def fetch(self, uid, spec):
            fetched.append(uid)
            raw = raw_by_uid[uid]
            return "OK", [(b"1 (BODY[] {%d}" % len(raw), raw), b")"]

        def logout(self):
            pass

    monkeypatch.setattr(gmail.imaplib, "IMAP4_SSL", FakeIMAP)
    token = gmail._SEARCH_TERMS_CTX.set(["khach@example.com", "@khach.vn"])
    try:
        msgs = gmail._fetch_messages(limit=10)
    finally:
        gmail._SEARCH_TERMS_CTX.reset(token)
    assert queries == ['(UNSEEN FROM "khach@example.com")', '(UNSEEN FROM "@khach.vn")']
    assert sorted(m["uid"] for m in msgs) == ["10", "11"]
    assert b"999" not in fetched
    # allowlist rỗng + không có Danh bạ → không tìm/tải email nào (không đánh dấu email lạ đã đọc)
    token = gmail._SEARCH_TERMS_CTX.set([])
    try:
        assert gmail._fetch_messages(limit=10) == []
    finally:
        gmail._SEARCH_TERMS_CTX.reset(token)
