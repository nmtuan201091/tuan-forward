import base64
import ssl

import pytest

from app import gmail
from app.config import settings


@pytest.fixture(autouse=True)
def _outlook_defaults(monkeypatch):
    # Gmail mặc định chưa cấu hình (để kiểm tra cô lập provider)
    for attr in ("gmail_address", "gmail_app_password", "gmail_oauth_client_id", "gmail_oauth_client_secret", "gmail_oauth_refresh_token", "gmail_allowed_senders", "gmail_poll_seconds", "gmail_default_shipment", "gmail_ops_email"):
        monkeypatch.setattr(settings, attr, "")
    monkeypatch.setattr(settings, "gmail_allow_dev_auth", True)
    monkeypatch.setattr(settings, "mail_provider", "gmail")
    monkeypatch.setattr(settings, "mail_send_provider", "")
    monkeypatch.setattr(settings, "outlook_address", "")
    monkeypatch.setattr(settings, "outlook_oauth_client_id", "")
    monkeypatch.setattr(settings, "outlook_oauth_client_secret", "")
    monkeypatch.setattr(settings, "outlook_oauth_refresh_token", "")
    monkeypatch.setattr(settings, "outlook_tenant", "common")
    monkeypatch.setattr(settings, "outlook_imap_host", "outlook.office365.com")
    monkeypatch.setattr(settings, "outlook_imap_port", 993)
    monkeypatch.setattr(settings, "outlook_smtp_host", "smtp.office365.com")
    monkeypatch.setattr(settings, "outlook_smtp_port", 587)
    monkeypatch.setattr(settings, "outlook_intake_folder", "INBOX")
    monkeypatch.setattr(settings, "outlook_poll_seconds", 0)
    monkeypatch.setattr(settings, "outlook_max_messages", 10)
    monkeypatch.setattr(settings, "outlook_default_shipment", "")
    monkeypatch.setattr(settings, "outlook_ops_email", "")
    monkeypatch.setattr(settings, "outlook_allowed_senders", "")
    monkeypatch.setattr(settings, "outlook_allow_dev_auth", True)
    monkeypatch.setattr(settings, "outlook_timeout_seconds", 20.0)
    gmail._oauth_cache.clear()
    yield
    gmail._oauth_cache.clear()


def _configure_outlook(monkeypatch):
    monkeypatch.setattr(settings, "outlook_address", "docs@outlook.com")
    monkeypatch.setattr(settings, "outlook_oauth_client_id", "ms-client")
    monkeypatch.setattr(settings, "outlook_oauth_client_secret", "ms-secret")
    monkeypatch.setattr(settings, "outlook_oauth_refresh_token", "ms-refresh")


def test_outlook_status_context_isolation_and_dev_auth_block(monkeypatch, client, staff, admin):
    _configure_outlook(monkeypatch)
    monkeypatch.setattr(settings, "outlook_allow_dev_auth", False)
    monkeypatch.setattr(settings, "outlook_ops_email", "ops@outlook.com")
    monkeypatch.setattr(settings, "outlook_allowed_senders", "khach@example.com,@khach.vn")
    monkeypatch.setattr(settings, "outlook_poll_seconds", 60)

    # Gmail chưa cấu hình, Outlook đã cấu hình → tách biệt provider
    gmail_st = client.get("/email/status", headers=staff)
    assert gmail_st.status_code == 200
    assert gmail_st.json()["provider"] == "gmail" and gmail_st.json()["configured"] is False

    out = client.get("/outlook/status", headers=staff)
    assert out.status_code == 200
    body = out.json()
    assert body["provider"] == "outlook" and body["configured"] is True
    assert body["address"] == "docs@outlook.com" and body["authMode"] == "oauth2"
    assert body["imapHost"] == "outlook.office365.com" and body["smtpHost"] == "smtp.office365.com"
    assert body["pollSeconds"] == 60 and body["intakeEnabled"] is False  # bị chặn dev-auth
    assert body["authBlocked"] is True and body["allowDevAuth"] is False
    assert body["senderPolicy"] == "allowlist" and body["opsEmail"] == "ops@outlook.com"
    assert "ms-secret" not in out.text and "ms-refresh" not in out.text

    # Endpoint Outlook bị chặn 403 khi AUTH_MODE=dev chưa bật OUTLOOK_ALLOW_DEV_AUTH
    r_sync = client.post("/outlook/sync", headers=staff)
    assert r_sync.status_code == 403 and "OUTLOOK_ALLOW_DEV_AUTH" in r_sync.json()["detail"]
    assert client.post("/outlook/test-connection", headers=admin).status_code == 403
    r_send = client.post("/outlook/send", json={"to": "ops@example.com", "subject": "Test", "body": "Xin chào"}, headers=admin)
    assert r_send.status_code == 403 and "OUTLOOK_ALLOW_DEV_AUTH" in r_send.json()["detail"]

    # Khi bật OUTLOOK_ALLOW_DEV_AUTH → authBlocked false, intakeEnabled true
    monkeypatch.setattr(settings, "outlook_allow_dev_auth", True)
    body2 = client.get("/outlook/status", headers=staff).json()
    assert body2["authBlocked"] is False and body2["intakeEnabled"] is True
    # context helper
    with gmail.use_provider("outlook"):
        assert gmail.is_configured() and gmail.auth_mode() == "oauth2"
    with gmail.use_provider("gmail"):
        assert not gmail.is_configured()


def test_outlook_oauth_token_request_and_cache(monkeypatch):
    _configure_outlook(monkeypatch)
    monkeypatch.setattr(settings, "outlook_tenant", "consumers")
    calls = []

    class FakeResp:
        status_code = 200

        def json(self):
            return {"access_token": "ms-access-token", "expires_in": 3600}

    class FakeClient:
        def __init__(self, timeout=None):
            self.timeout = timeout

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def post(self, url, data=None):
            calls.append((url, data))
            return FakeResp()

    monkeypatch.setattr(gmail.httpx, "Client", FakeClient)
    with gmail.use_provider("outlook"):
        token = gmail._oauth_access_token()
        assert token == "ms-access-token"
        assert gmail._oauth_access_token() == "ms-access-token"  # cache
    assert len(calls) == 1
    url, data = calls[0]
    assert url == "https://login.microsoftonline.com/consumers/oauth2/v2.0/token"
    assert data["client_id"] == "ms-client" and data["client_secret"] == "ms-secret"
    assert data["refresh_token"] == "ms-refresh" and data["grant_type"] == "refresh_token"
    assert "IMAP.AccessAsUser.All" in data["scope"] and "SMTP.Send" in data["scope"] and "offline_access" in data["scope"]
    # force refresh gọi lại
    with gmail.use_provider("outlook"):
        gmail._oauth_access_token(force=True)
    assert len(calls) == 2


def test_outlook_imap_and_smtp_starttls_xoauth2(monkeypatch):
    _configure_outlook(monkeypatch)
    monkeypatch.setattr(gmail, "_oauth_access_token", lambda force=False: "ms-access")

    captured = {}

    class FakeIMAP:
        def __init__(self, host, port, ssl_context=None, timeout=None):
            captured["imap"] = (host, port, ssl_context)

        def authenticate(self, mech, callback):
            captured["imap_auth"] = (mech, callback(None))

        def logout(self):
            pass

    class FakeSMTP:
        def __init__(self, host, port, timeout=None):
            captured["smtp"] = (host, port)
            captured["order"] = []

        def ehlo(self):
            captured["order"].append("ehlo")

        def starttls(self, context=None):
            captured["order"].append("starttls")
            captured["smtp_tls"] = context
            return 220, b"Ready"

        def ehlo_or_helo_if_needed(self):
            captured["order"].append("ehlo_or_helo")

        def docmd(self, cmd, arg):
            captured["order"].append("auth")
            captured["smtp_auth"] = (cmd, arg)
            return 235, b"2.7.0 Authentication successful"

        def quit(self):
            pass

    monkeypatch.setattr(gmail.imaplib, "IMAP4_SSL", FakeIMAP)
    monkeypatch.setattr(gmail.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(gmail.smtplib, "SMTP_SSL", lambda *a, **k: (_ for _ in ()).throw(AssertionError("Outlook phải dùng SMTP STARTTLS 587, không phải SMTPS 465")))

    with gmail.use_provider("outlook"):
        gmail._connect_imap()
        gmail._connect_smtp()

    host, port, ctx = captured["imap"]
    assert (host, port) == ("outlook.office365.com", 993)
    assert ctx.verify_mode == ssl.CERT_REQUIRED and ctx.check_hostname is True
    assert captured["imap_auth"][0] == "XOAUTH2"
    assert captured["imap_auth"][1].decode() == "user=docs@outlook.com\x01auth=Bearer ms-access\x01\x01"

    assert captured["smtp"] == ("smtp.office365.com", 587)
    assert captured["order"] == ["ehlo", "starttls", "ehlo_or_helo", "auth"]
    assert captured["smtp_tls"].verify_mode == ssl.CERT_REQUIRED and captured["smtp_tls"].check_hostname is True
    assert captured["smtp_auth"][0] == "AUTH" and captured["smtp_auth"][1].startswith("XOAUTH2 ")
    decoded = base64.b64decode(captured["smtp_auth"][1].split(" ", 1)[1]).decode()
    assert decoded == "user=docs@outlook.com\x01auth=Bearer ms-access\x01\x01"


def test_outlook_sync_endpoint_imports_and_isolates_intake(monkeypatch, client, staff, admin):
    _configure_outlook(monkeypatch)
    monkeypatch.setattr(settings, "outlook_allowed_senders", "khach@example.com")
    monkeypatch.setattr(settings, "outlook_ops_email", "ops@outlook.com")
    msgs = [
        {
            "uid": "301",
            "message_id": "<outlook-m1@example.com>",
            "sender": "Khách <khach@example.com>",
            "subject": "Bộ chứng từ lô SHP-261204",
            "body": "Kính gửi chứng từ.",
            "received_at": "29/12/2026 09:00",
            "attachments": [{"filename": "outlook-invoice.txt", "content_type": "text/plain", "data": b"Invoice No: INV-OUTLOOK-001\nHS Code: 6201.92.00\nGross Weight: 7420 kg\n"}],
        },
        {
            "uid": "302",
            "message_id": "<outlook-m2@example.com>",
            "sender": "Kẻ lạ <evil@example.com>",
            "subject": "Bộ chứng từ lô SHP-261204",
            "body": "",
            "received_at": "29/12/2026 09:05",
            "attachments": [{"filename": "evil-outlook.txt", "content_type": "text/plain", "data": b"Invoice No: EVIL\n"}],
        },
    ]
    monkeypatch.setattr(gmail, "_fetch_messages", lambda limit=None: msgs)
    acked = []
    monkeypatch.setattr(gmail, "_mark_seen", lambda folder, uids: acked.append((folder, sorted(uids))))

    r = client.post("/outlook/sync", headers=staff)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["processed"] == 2 and body["imported"] == 1 and body["rejected"] == 1 and body["failed"] == 0
    imported = next(m for m in body["messages"] if m["messageId"] == "<outlook-m1@example.com>")
    assert imported["provider"] == "outlook" and imported["status"] == "imported" and imported["shipmentId"] == "SHP-261204"
    doc_id = imported["documents"][0]
    detail = client.get("/shipments/SHP-261204", headers=staff).json()
    doc = next((d for d in detail["documents"] if d["id"] == doc_id), None)
    assert doc is not None and doc["name"] == "outlook-invoice.txt"
    fields = {f["label"]: f["value"] for f in doc["ocrFields"]}
    assert fields.get("Số hoá đơn") == "INV-OUTLOOK-001"
    assert acked and acked[0][0] == "INBOX" and acked[0][1] == ["301", "302"]

    # Intake được lọc theo provider: /outlook/intake thấy, /email/intake không thấy
    out_rows = client.get("/outlook/intake", headers=staff).json()
    assert any(x["messageId"] == "<outlook-m1@example.com>" and x["provider"] == "outlook" for x in out_rows)
    gmail_rows = client.get("/email/intake", headers=staff).json()
    assert all(x["provider"] == "gmail" for x in gmail_rows)
    assert all(x["messageId"] != "<outlook-m1@example.com>" for x in gmail_rows)

    # Email Gmail vẫn chưa cấu hình → 503 (không bị Outlook làm cho "configured")
    assert client.post("/email/sync", headers=staff).status_code == 503

    assert client.delete(f"/shipments/SHP-261204/documents/{doc_id}", headers=staff).status_code == 204


def test_outlook_send_and_test_connection_endpoints(monkeypatch, client, admin, staff):
    _configure_outlook(monkeypatch)
    monkeypatch.setattr(gmail, "_oauth_access_token", lambda force=False: "ms-access")
    sent = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=None):
            sent.append({"connect": (host, port)})

        def ehlo(self):
            pass

        def starttls(self, context=None):
            assert context is not None and context.verify_mode == ssl.CERT_REQUIRED

        def ehlo_or_helo_if_needed(self):
            pass

        def docmd(self, cmd, arg):
            return 235, b"2.7.0 ok"

        def send_message(self, msg):
            sent.append({"from": msg["From"], "to": msg["To"], "subject": msg["Subject"], "body": msg.get_content()})
            return {}

        def noop(self):
            return 250, b"OK"

        def quit(self):
            pass

    class FakeIMAP:
        def __init__(self, host, port, ssl_context=None, timeout=None):
            pass

        def authenticate(self, mech, callback):
            callback(None)

        def select(self, folder, readonly=False):
            return "OK", [b"1"]

        def logout(self):
            pass

    monkeypatch.setattr(gmail.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(gmail.imaplib, "IMAP4_SSL", FakeIMAP)

    tc = client.post("/outlook/test-connection", headers=admin)
    assert tc.status_code == 200, tc.text
    tb = tc.json()
    assert tb["provider"] == "outlook" and tb["imap"] == "ok" and tb["smtp"] == "ok" and tb["authMode"] == "oauth2"
    assert tb["address"] == "docs@outlook.com" and "Outlook" in tb["message"]

    r = client.post(
        "/outlook/send",
        json={"to": "ops@outlook.com", "subject": "Cảnh báo ETA lô SHP-261201", "body": "Nội dung email Outlook"},
        headers=admin,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["authMode"] == "oauth2" and body["to"] == "ops@outlook.com" and "Đã gửi email" in body["message"]
    mail = next(x for x in sent if "to" in x)
    assert mail["from"] == "docs@outlook.com" and mail["to"] == "ops@outlook.com" and "Nội dung email Outlook" in mail["body"]
    assert client.post("/outlook/send", json={"to": "ops@outlook.com", "subject": "x", "body": "y"}, headers=staff).status_code == 403

    # Gmail không bị ảnh hưởng
    assert client.post("/email/send", json={"to": "a@example.com", "subject": "x", "body": "y"}, headers=admin).status_code == 503
