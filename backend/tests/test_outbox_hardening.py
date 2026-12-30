from datetime import datetime, timedelta

import pytest
from sqlalchemy import delete, select

from app import gmail, models, workflow_engine
from app.config import settings
from app.database import Base, SessionLocal, engine


EVENT = "test.outbox.hardening"


@pytest.fixture
def outbox_db():
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        try:
            yield db
        finally:
            db.rollback()
            db.execute(delete(models.WorkflowRun).where(models.WorkflowRun.trigger_event == EVENT))
            db.execute(delete(models.Workflow).where(models.Workflow.event == EVENT))
            db.execute(delete(models.WorkflowEventOutbox).where(models.WorkflowEventOutbox.event == EVENT))
            db.commit()


@pytest.mark.parametrize("second_worker_runs_during_claim", [False, True])
def test_dispatchers_do_not_duplicate_event(outbox_db, monkeypatch, second_worker_runs_during_claim):
    db = outbox_db
    row = workflow_engine.queue_event(db, EVENT, "test", "one", {}, None)
    db.commit()
    emitted = []

    def emit(session, event, entity_type, entity_id, context, actor, **kwargs):
        emitted.append(entity_id)
        if second_worker_runs_during_claim and session is db:
            with SessionLocal() as other:
                claim = other.get(models.WorkflowEventOutbox, row.id)
                assert (claim.status, claim.attempts) == ("processing", 1)
                assert claim.processed_at
                assert workflow_engine.recover_outbox(other) == 0
                assert workflow_engine.dispatch_outbox(other) == []
        return []

    monkeypatch.setattr(workflow_engine, "emit_event", emit)
    if not second_worker_runs_during_claim:
        commit = db.commit

        def commit_scan_and_run_other_dispatcher():
            commit()
            # Worker A đã đọc candidate. Worker B xử lý xong trước khi A claim.
            monkeypatch.setattr(db, "commit", commit)
            with SessionLocal() as other:
                workflow_engine.dispatch_outbox(other)
            assert emitted == ["one"]

        monkeypatch.setattr(db, "commit", commit_scan_and_run_other_dispatcher)

    workflow_engine.dispatch_outbox(db)
    db.refresh(row)
    assert emitted == ["one"]
    assert (row.status, row.attempts) == ("done", 1)


@pytest.mark.parametrize("failure", ["returned_failed", "refused", "exception"])
def test_send_email_failure_retries_then_fails(outbox_db, monkeypatch, failure):
    db = outbox_db
    monkeypatch.setattr(settings, "outbox_max_attempts", 2)
    monkeypatch.setattr(gmail, "_ensure_allowed_for_live", lambda: None)

    def send_email(to, subject, body):
        if failure == "exception":
            raise RuntimeError("SMTP test failure")
        if failure == "refused":
            return {"refused": {to: "550 SMTP test failure"}, "message": "SMTP test failure"}
        return {"status": "failed", "message": "SMTP test failure"}

    monkeypatch.setattr(gmail, "send_email", send_email)
    db.add_all([
        models.Workflow(id="outbox-a-success", name="Success", event=EVENT, steps=[{"action": "scan_cutoffs"}]),
        models.Workflow(
            id="outbox-b-email", name="Email", event=EVENT,
            steps=[{"action": "send_email", "params": {"to": "test@example.com"}}],
        ),
    ])
    row = workflow_engine.queue_event(db, EVENT, "test", "email", {}, None)
    db.commit()

    for attempts, expected_status in [(1, "pending"), (2, "failed")]:
        runs = workflow_engine.dispatch_outbox(db)
        assert [run.status for run in runs] == ["success", "failed"]
        db.refresh(row)
        assert (row.status, row.attempts) == (expected_status, attempts)
        assert "outbox-b-email" in row.last_error
        assert "send_email" in row.last_error and "SMTP test failure" in row.last_error
        assert bool(row.processed_at) == (expected_status == "failed")

    assert workflow_engine.dispatch_outbox(db) == []
    assert len(db.scalars(select(models.WorkflowRun).where(models.WorkflowRun.trigger_event == EVENT)).all()) == 4


def test_emit_event_legacy_and_outbox_exception_reporting(outbox_db, monkeypatch):
    db = outbox_db
    db.add(models.Workflow(id="outbox-raises", name="Broken", event=EVENT))
    row = workflow_engine.queue_event(db, EVENT, "test", "exception", {}, None)
    db.commit()
    monkeypatch.setattr(settings, "outbox_max_attempts", 1)

    def raise_error(*args):
        raise RuntimeError("boom " + "x" * 1100)

    monkeypatch.setattr(workflow_engine, "run_workflow", raise_error)
    assert workflow_engine.emit_event(db, EVENT, "test", "legacy", {}, None) == []
    assert workflow_engine.dispatch_outbox(db) == []
    db.refresh(row)
    assert (row.status, row.attempts) == ("failed", 1)
    assert row.processed_at
    assert row.last_error.startswith("Workflow outbox-raises: boom")
    assert len(row.last_error) == 1000


def test_dispatch_no_active_workflow_marks_event_done(outbox_db):
    db = outbox_db
    db.add(models.Workflow(id="outbox-inactive", name="Inactive", event=EVENT, active=False))
    row = workflow_engine.queue_event(db, EVENT, "test", "inactive", {}, None)
    row.last_error = "Lỗi từ lần trước"
    db.commit()

    assert workflow_engine.dispatch_outbox(db) == []
    db.refresh(row)
    assert (row.status, row.attempts, row.last_error) == ("done", 1, "")
    assert row.processed_at


def test_outbox_recover_processing_and_retry(outbox_db, monkeypatch):
    db = outbox_db
    monkeypatch.setattr(settings, "outbox_max_attempts", 3)
    now = datetime.now()
    expired = now - timedelta(seconds=workflow_engine.OUTBOX_LEASE_SECONDS + 10)
    timestamp_format = "%d/%m/%Y %H:%M:%S"
    old_stamp = expired.strftime(timestamp_format)
    fresh_stamp = now.strftime(timestamp_format)

    rows = {}
    for entity_id, attempts, claim_stamp in [
        ("expired", 1, old_stamp), ("legacy", 1, ""), ("exhausted", 3, old_stamp), ("fresh", 3, fresh_stamp),
    ]:
        row = workflow_engine.queue_event(db, EVENT, "test", entity_id, {}, None)
        row.created_at = old_stamp
        row.processed_at = claim_stamp
        row.status = "processing"
        row.attempts = attempts
        rows[entity_id] = row
    db.commit()

    assert workflow_engine.recover_outbox(db) == 3
    for row in rows.values():
        db.refresh(row)
    assert (rows["fresh"].status, rows["fresh"].processed_at) == ("processing", fresh_stamp)
    assert (rows["exhausted"].status, rows["exhausted"].attempts) == ("failed", 3)
    assert rows["exhausted"].processed_at != old_stamp
    assert "lease" in rows["exhausted"].last_error
    for name in ("expired", "legacy"):
        row = rows[name]
        assert (row.status, row.attempts, row.processed_at) == ("pending", 1, "")

    assert workflow_engine.dispatch_outbox(db) == []
    for name in ("expired", "legacy"):
        db.refresh(rows[name])
        assert (rows[name].status, rows[name].attempts, rows[name].last_error) == ("done", 2, "")
