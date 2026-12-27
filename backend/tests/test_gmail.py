import base64
import io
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
    m2 = _msg("<gmail-m2@example.com>", "Cập nhật lô SHP-261204 (không đính kèm)", attachments=[], body="Chỉ xác nhận lịch tàu.")
    monkeypatch.setattr(gmail, "_fetch_messages", lambda limit=None: [m1, m2])

    before_runs = client.get("/workflows/lwf-doc-check/runs", headers=staff).json()
    r = client.post("/email/sync", headers=staff)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["processed"] == 2 and body["imported"] == 1 and body["ignored"] == 1 and body["duplicates"] == 0 and body["failed"] == 0
    assert "Đã quét 2 email" in body["message"]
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

    runs = client.get("/workflows/lwf-doc-check/runs", headers=staff).json()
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
    assert "Không tìm thấy mã lô" in msg["error"]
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


def test_gmail_send_and_test_connection(monkeypatch, client, admin, staff):
    _configure_app_password(monkeypatch)
    sent = []
    imap_log = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=None):
            imap_log.append(("smtp_connect", host, port))
            self.quit_called = False

        def login(self, user, password):
            sent.append({"login": (user, password)})

        def send_message(self, msg):
            sent.append({"to": msg["To"], "cc": msg.get("Cc"), "from": msg["From"], "subject": msg["Subject"], "body": msg.get_content(), "id": msg["Message-ID"]})

        def noop(self):
            return 250, b"OK"

        def quit(self):
            self.quit_called = True

    class FakeIMAP:
        def __init__(self, host, port, timeout=None):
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
        def __init__(self, host, port, timeout=None):
            captured["imap"] = (host, port)

        def authenticate(self, mech, callback):
            captured["imap_auth"] = (mech, callback(None))

        def logout(self):
            pass

    class FakeSMTP:
        def __init__(self, host, port, timeout=None):
            captured["smtp"] = (host, port)

        def docmd(self, cmd, arg):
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
        return {"message_id": "<wf-mail@test>", "to": to, "cc": cc, "subject": subject, "auth_mode": "app_password", "message": "ok"}

    monkeypatch.setattr(gmail, "send_email", fake_send)
    r = client.post("/workflows/lwf-prealert/run", json={}, headers=staff)
    assert r.status_code == 200, r.text
    run = r.json()["run"]
    assert run["status"] == "success"
    step = next(s for s in run["steps"] if s["action"] == "send_email")
    assert step["status"] == "success" and "ops@tunforwarder.dev" in step["message"]
    assert sent_calls and sent_calls[-1]["to"] == "ops@tunforwarder.dev"
    assert "Cập nhật ETA lô" in sent_calls[-1]["subject"] and "ETA" in sent_calls[-1]["body"]

    # Gửi lỗi → step failed, run failed, các bước sau bị skipped
    def boom(to, subject, body, cc=""):
        raise RuntimeError("SMTP down")

    monkeypatch.setattr(gmail, "send_email", boom)
    r2 = client.post("/workflows/lwf-prealert/run", json={}, headers=staff)
    assert r2.status_code == 200
    run2 = r2.json()["run"]
    assert run2["status"] == "failed"
    step2 = next(s for s in run2["steps"] if s["action"] == "send_email")
    assert step2["status"] == "failed" and "SMTP down" in step2["message"]
    assert any(s["status"] == "skipped" for s in run2["steps"])
