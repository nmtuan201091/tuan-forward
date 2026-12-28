import asyncio
import json
import pathlib

import pytest
from sqlalchemy import func, select

from app import models, rag, realtime, workflow_engine
from app.config import settings
from app.database import SessionLocal


@pytest.fixture(autouse=True)
def _reset_rag():
    rag.reset_index()
    yield
    rag.reset_index()


def _outbox_status(event: str, entity_id: str) -> list[str]:
    with SessionLocal() as db:
        rows = db.scalars(
            select(models.WorkflowEventOutbox)
            .where(models.WorkflowEventOutbox.event == event, models.WorkflowEventOutbox.entity_id == entity_id)
            .order_by(models.WorkflowEventOutbox.id)
        ).all()
        return [r.status for r in rows]


def test_payment_idempotency_replay_conflict_and_outbox(client, staff, admin):
    ship_id = "SHP-262201"
    headers = {**staff, "Idempotency-Key": "test-payment-idem-1"}
    payload = {"amount": 1234000, "method": "Chuyển khoản", "ref": "IDEMP-001", "date": "21/12/2026"}
    before = client.get(f"/shipments/{ship_id}", headers=staff).json()

    first = client.post(f"/shipments/{ship_id}/payments", json=payload, headers=headers)
    assert first.status_code == 201, first.text
    payment = first.json()

    second = client.post(f"/shipments/{ship_id}/payments", json=payload, headers=headers)
    assert second.status_code == 201, second.text
    assert second.json() == payment

    after = client.get(f"/shipments/{ship_id}", headers=staff).json()
    assert len(after["payments"]) == len(before["payments"]) + 1
    assert [p["id"] for p in after["payments"]].count(payment["id"]) == 1
    assert float(after["paidAmount"]) == float(before["paidAmount"]) + 1234000

    # Cùng key nhưng payload khác → 409
    conflict = client.post(
        f"/shipments/{ship_id}/payments", json={**payload, "amount": 999999}, headers=headers
    )
    assert conflict.status_code == 409
    # Cùng key nhưng người dùng khác → 409
    other_user = client.post(
        f"/shipments/{ship_id}/payments",
        json=payload,
        headers={**admin, "Idempotency-Key": "test-payment-idem-1"},
    )
    assert other_user.status_code == 409

    # Không có Idempotency-Key vẫn ghi nhận bình thường (mỗi lần 1 payment)
    r1 = client.post(
        f"/shipments/{ship_id}/payments",
        json={"amount": 5000, "method": "Tiền mặt", "ref": "NOKEY-1", "date": "21/12/2026"},
        headers=staff,
    )
    r2 = client.post(
        f"/shipments/{ship_id}/payments",
        json={"amount": 5000, "method": "Tiền mặt", "ref": "NOKEY-1", "date": "21/12/2026"},
        headers=staff,
    )
    assert r1.status_code == r2.status_code == 201
    assert r1.json()["id"] != r2.json()["id"]

    statuses = _outbox_status("payment.recorded", ship_id)
    assert statuses and statuses[-1] == "done"


def test_approval_idempotency_replay(client, staff, admin):
    ship_id = "SHP-262202"
    approval = client.post(
        f"/shipments/{ship_id}/approvals",
        json={"title": "Duyệt idempotent", "level": 1, "note": "kiểm thử"},
        headers=staff,
    )
    assert approval.status_code == 201, approval.text
    ap_id = approval.json()["id"]
    headers = {**admin, "Idempotency-Key": "test-approval-idem-1"}
    payload = {"status": "approved", "decisionNote": "OK"}
    first = client.patch(f"/shipments/{ship_id}/approvals/{ap_id}", json=payload, headers=headers)
    assert first.status_code == 200, first.text
    assert first.json()["status"] == "approved"

    second = client.patch(f"/shipments/{ship_id}/approvals/{ap_id}", json=payload, headers=headers)
    assert second.status_code == 200, second.text
    assert second.json() == first.json()

    # Không có key → đã xử lý, trả 409 bình thường
    again = client.patch(f"/shipments/{ship_id}/approvals/{ap_id}", json={"status": "rejected"}, headers=admin)
    assert again.status_code == 409
    statuses = _outbox_status("approval.decided", ship_id)
    assert statuses and statuses[-1] == "done"


def test_ingest_ecus_csv_json_and_rag_search(client, staff, admin, tmp_path, monkeypatch):
    target = tmp_path / "ecus_hs.json"
    monkeypatch.setattr(settings, "rag_ecus_file", str(target))
    csv_data = (
        "code,description_vi,description_en,policy_vi,policy_en,notes_vi,notes_en,documents\n"
        "8888.88.00,Áo thử nghiệm ECUS,ECUS test garment,Hàng thử nghiệm,Test policy,Ghi chú thử,Ghi chú test,"
        "\"Giấy phép thử nghiệm; Hoá đơn\"\n"
    ).encode("utf-8-sig")
    r = client.post(
        "/knowledge/ingest-ecus",
        files={"file": ("ecus.csv", csv_data, "text/csv")},
        headers=admin,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["result"]["imported"] == 1 and body["result"]["updated"] == 0
    assert body["result"]["total"] == 1 and body["result"]["invalid"] == 0
    assert body["stats"]["hsCodes"] >= 13
    assert body["stats"]["retrieval"] == "hybrid-bm25-vector"

    lookup = client.get("/hs-codes/8888.88.00", headers=staff)
    assert lookup.status_code == 200
    detail = lookup.json()
    assert detail["found"] is True and "thử nghiệm ECUS" in detail["descriptionVi"]
    assert any(d["nameVi"] == "Giấy phép thử nghiệm" for d in detail["documents"])
    assert detail["source"] == "ECUS import"

    hits = client.get("/knowledge/search", params={"q": "áo thử nghiệm ECUS"}, headers=staff)
    assert hits.status_code == 200
    assert any(h["code"] == "8888.88.00" for h in hits.json())

    # JSON cập nhật + thêm mã mới
    payload = [
        {
            "code": "8888.88.00",
            "description_vi": "Áo thử nghiệm ECUS (cập nhật)",
            "description_en": "ECUS test garment updated",
            "documents": [
                {"code": "test_license", "name_vi": "Giấy phép thử nghiệm", "name_en": "Test licence", "required": True}
            ],
        },
        {"hs_code": "7777.77.77", "description": "Mã thử nghiệm thứ hai"},
    ]
    r2 = client.post(
        "/knowledge/ingest-ecus",
        files={"file": ("ecus.json", __import__("json").dumps(payload).encode("utf-8"), "application/json")},
        headers=admin,
    )
    assert r2.status_code == 200, r2.text
    assert r2.json()["result"]["updated"] == 1 and r2.json()["result"]["imported"] == 1
    assert r2.json()["stats"]["hsCodes"] >= 14
    lookup2 = client.get("/hs-codes/8888.88.00", headers=staff).json()
    assert "cập nhật" in lookup2["descriptionVi"]

    # File lỗi / rỗng / không phải admin
    bad = client.post(
        "/knowledge/ingest-ecus",
        files={"file": ("bad.csv", b"foo,bar\n1,2\n", "text/csv")},
        headers=admin,
    )
    assert bad.status_code == 400
    forbidden = client.post(
        "/knowledge/ingest-ecus",
        files={"file": ("ecus.csv", csv_data, "text/csv")},
        headers=staff,
    )
    assert forbidden.status_code == 403
    empty = client.post(
        "/knowledge/ingest-ecus",
        files={"file": ("empty.csv", b"", "text/csv")},
        headers=admin,
    )
    assert empty.status_code == 400


def test_ready_metrics_and_admin_backup(client, staff, admin, tmp_path, monkeypatch):
    ready = client.get("/ready")
    assert ready.status_code == 200
    ready_body = ready.json()
    assert ready_body["status"] == "ready"
    assert "pendingOutbox" in ready_body and "failedOutbox" in ready_body

    metrics = client.get("/metrics")
    assert metrics.status_code == 200
    assert "text/plain" in metrics.headers["content-type"]
    text = metrics.text
    for line in ("tunforwarder_up 1", "tunforwarder_uptime_seconds", "tunforwarder_shipments_total", "tunforwarder_outbox_events", "tunforwarder_workflow_runs"):
        assert line in text

    monkeypatch.setattr(settings, "backup_dir", str(tmp_path / "backups"))
    assert client.post("/admin/backup", headers=staff).status_code == 403
    backed = client.post("/admin/backup", headers=admin)
    assert backed.status_code == 200, backed.text
    body = backed.json()
    out = pathlib.Path(body["out"])
    assert out.is_dir() and (out / "db.json").exists()
    assert body["counts"]["shipments"] >= 60
    for table in ("workflow_event_outbox", "idempotency_keys", "workflow_runs", "notifications", "rate_cards", "users", "email_intake"):
        assert table in body["counts"], table


def test_outbox_recover_processing_and_retry(monkeypatch):
    with SessionLocal() as db:
        row = models.WorkflowEventOutbox(
            event="test.recovered.event",
            entity_type="test",
            entity_id="t-1",
            context={},
            actor={},
            status="processing",
            attempts=1,
            last_error="",
            created_at="28/12/2026 00:00:00",
            processed_at="",
        )
        db.add(row)
        db.commit()
        row_id = row.id
        recovered = workflow_engine.recover_outbox(db)
        assert recovered >= 1
        db.refresh(row)
        assert row.status == "pending"

        # Giả lập event luôn lỗi: tăng attempts tới max → failed
        monkeypatch.setattr(settings, "outbox_max_attempts", 1)
        original = workflow_engine.emit_event

        def boom(*args, **kwargs):
            raise RuntimeError("boom")

        monkeypatch.setattr(workflow_engine, "emit_event", boom)
        try:
            row.attempts = 0
            db.commit()
            workflow_engine.dispatch_outbox(db)
        finally:
            monkeypatch.setattr(workflow_engine, "emit_event", original)
        db.refresh(row)
        assert row.status == "failed" and "boom" in row.last_error
        db.delete(row)
        db.commit()


def test_rag_embedding_hash_and_provider_fallback(monkeypatch):
    vec = rag._hash_embedding("Áo jacket nam bằng bông", 64)
    assert len(vec) == 64 and abs(sum(x * x for x in vec) - 1.0) < 1e-6
    assert vec == rag._hash_embedding("Áo jacket nam bằng bông", 64)
    assert all(x == 0.0 for x in rag._hash_embedding("", 64))

    monkeypatch.setattr(settings, "rag_embedding_provider", "openai")
    monkeypatch.setattr(settings, "rag_embedding_base_url", "")
    monkeypatch.setattr(settings, "rag_embedding_model", "")
    rag.reset_index()
    stats = rag.index_stats()
    assert stats["embedding_provider"] == "hash"
    assert stats["retrieval"] == "hybrid-bm25-vector"


def test_realtime_broker_publish_local_without_redis(monkeypatch):
    monkeypatch.setattr(settings, "redis_url", "")
    broker = realtime.NotificationBroker()
    loop = asyncio.new_event_loop()
    try:
        queue = broker.subscribe("all", loop)
        broker.publish({"id": "n-test", "title": "Thử", "role": "all"})
        # publish_local đẩy vào queue qua call_soon_threadsafe → chạy loop một nhịp
        loop.run_until_complete(asyncio.sleep(0))
        msg = queue.get_nowait()
        assert msg["id"] == "n-test"
        broker.unsubscribe(loop, queue)
    finally:
        loop.close()


def test_realtime_publish_envelope_to_redis_and_local(monkeypatch):
    monkeypatch.setattr(settings, "redis_url", "redis://fake:6379/0")

    class FakeRedis:
        def __init__(self):
            self.published = []

        def publish(self, channel, message):
            self.published.append((channel, message))
            return 1

    fake = FakeRedis()
    monkeypatch.setattr(realtime, "_redis_client", fake)
    broker = realtime.NotificationBroker()
    loop = asyncio.new_event_loop()
    try:
        queue = broker.subscribe("all", loop)
        payload = {"id": "n-redis", "title": "Redis test", "role": "all"}
        broker.publish(payload)
        loop.run_until_complete(asyncio.sleep(0))
        assert fake.published and fake.published[0][0] == settings.redis_notifications_channel
        envelope = json.loads(fake.published[0][1])
        assert envelope["origin"] == realtime.INSTANCE_ID
        assert envelope["payload"] == payload
        assert queue.get_nowait() == payload
        broker.unsubscribe(loop, queue)
    finally:
        loop.close()
        monkeypatch.setattr(realtime, "_redis_client", None)
