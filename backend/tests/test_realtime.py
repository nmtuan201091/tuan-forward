import asyncio
import threading

from app import realtime


def test_broker_filters_by_role_and_unsubscribe():
    async def main():
        loop = asyncio.get_running_loop()
        q_admin = realtime.broker.subscribe("admin", loop)
        q_staff = realtime.broker.subscribe("staff", loop)
        try:
            realtime.broker.publish({"id": "n-all", "title": "all", "role": "all"})
            realtime.broker.publish({"id": "n-admin", "title": "admin", "role": "admin"})
            realtime.broker.publish({"id": "n-staff", "title": "staff", "role": "staff"})
            await asyncio.sleep(0.05)
            admin_ids = []
            while not q_admin.empty():
                admin_ids.append(q_admin.get_nowait()["id"])
            staff_ids = []
            while not q_staff.empty():
                staff_ids.append(q_staff.get_nowait()["id"])
            assert set(admin_ids) == {"n-all", "n-admin"}
            assert set(staff_ids) == {"n-all", "n-staff"}

            realtime.broker.unsubscribe(loop, q_staff)
            realtime.broker.publish({"id": "n-all-2", "title": "all2", "role": "all"})
            await asyncio.sleep(0.05)
            assert q_staff.empty()
            assert q_admin.qsize() == 1
        finally:
            realtime.broker.unsubscribe(loop, q_admin)
            realtime.broker.unsubscribe(loop, q_staff)

    asyncio.run(main())


def test_queue_notification_publishes_only_after_commit(monkeypatch, client):
    from app import models
    from app.database import SessionLocal

    published = []
    monkeypatch.setattr(realtime.broker, "publish", lambda payload: published.append(payload))

    with SessionLocal() as db:
        realtime.queue_notification(db, "Test rollback", "không được gửi", "info", "all")
        db.rollback()
    assert published == []

    with SessionLocal() as db:
        notif = realtime.queue_notification(db, "Test commit", "được gửi", "info", "admin")
        nid = notif.id
        assert published == []
        db.commit()
    assert len(published) == 1
    assert published[0]["id"] == nid and published[0]["title"] == "Test commit" and published[0]["role"] == "admin"
    assert published[0]["read"] is False

    # dọn notification test
    with SessionLocal() as db:
        row = db.get(models.Notification, nid)
        if row is not None:
            db.delete(row)
            db.commit()


def test_approval_creation_publishes_realtime_event(client, staff, admin):
    loop = asyncio.new_event_loop()
    thread = threading.Thread(target=loop.run_forever, daemon=True)
    thread.start()
    try:
        q = asyncio.run_coroutine_threadsafe(
            asyncio.sleep(0, result=None), loop
        )  # warm loop
        q.result(timeout=2)
        queue = asyncio.run_coroutine_threadsafe(_subscribe(loop, "admin"), loop).result(timeout=2)
        ap = client.post(
            "/shipments/SHP-261204/approvals",
            json={"title": "Duyệt realtime SSE test", "level": 1},
            headers=staff,
        )
        assert ap.status_code == 201, ap.text
        item = asyncio.run_coroutine_threadsafe(asyncio.wait_for(queue.get(), timeout=3.0), loop).result(timeout=4)
        assert item["title"] == "Yêu cầu duyệt mới" and "Duyệt realtime SSE test" in item["detail"]
        assert item["role"] == "admin" and item["read"] is False and item["id"].startswith("ntf-")
        notifs = client.get("/notifications", headers=admin).json()
        assert any(n["id"] == item["id"] for n in notifs)
    finally:
        asyncio.run_coroutine_threadsafe(_unsubscribe(loop), loop).result(timeout=2)
        loop.call_soon_threadsafe(loop.stop)
        thread.join(timeout=2)


async def _subscribe(loop, role):
    return realtime.broker.subscribe(role, loop)


async def _unsubscribe(loop):
    # dọn subscriber của test khỏi broker
    with realtime.broker._lock:  # noqa: SLF001
        realtime.broker._subs = [s for s in realtime.broker._subs if s[1] is not loop]


def test_stream_endpoint_requires_auth(client):
    r = client.get("/notifications/stream")
    assert r.status_code == 401


def test_nested_savepoint_does_not_publish_early(monkeypatch, client):
    from app import models
    from app.database import SessionLocal

    published = []
    monkeypatch.setattr(realtime.broker, "publish", lambda payload: published.append(payload))

    # Queue notification ngoài, release savepoint (after_commit của nested) KHÔNG được publish
    with SessionLocal() as db:
        notif = realtime.queue_notification(db, "Nested test", "chỉ gửi khi outer commit", "info", "all")
        nid = notif.id
        with db.begin_nested():
            db.execute(__import__("sqlalchemy").text("select 1"))
        assert published == []
        db.commit()
    assert len(published) == 1 and published[0]["id"] == nid

    # Rollback outer: không publish, pending bị xoá
    published.clear()
    with SessionLocal() as db:
        realtime.queue_notification(db, "Nested rollback", "không gửi", "info", "all")
        with db.begin_nested():
            db.execute(__import__("sqlalchemy").text("select 1"))
        assert published == []
        db.rollback()
    assert published == []

    with SessionLocal() as db:
        row = db.get(models.Notification, nid)
        if row is not None:
            db.delete(row)
            db.commit()


def test_stream_user_revalidation(client, admin):
    import time

    from app import auth
    from app import main as app_main

    assert app_main._stream_user_still_valid(auth.CurrentUser(name="x", email="", role="admin", mode="oidc", expires_at=time.time() - 1)) is False
    assert app_main._stream_user_still_valid(auth.CurrentUser(name="x", email="", role="admin", mode="oidc", expires_at=time.time() + 60)) is True
    assert app_main._stream_user_still_valid(auth.CurrentUser(name="Admin", email="", role="admin", mode="dev", user_id="usr-001")) is True
    assert app_main._stream_user_still_valid(auth.CurrentUser(name="Admin", email="", role="staff", mode="dev", user_id="usr-001")) is False
