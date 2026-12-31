"""Thông báo realtime: queue thông báo theo session + broker SSE (in-memory).

- `queue_notification(db, ...)` tạo Notification + xếp payload vào `db.info["pending_notifications"]`.
- Sau khi commit thành công (SQLAlchemy `after_commit`), payload được publish tới các subscriber SSE
  theo role (`all` hoặc đúng role). Rollback sẽ xoá pending (không gửi nhầm).
- Broker chạy in-process: 1 tiến trình; đủ cho POC/dev/single-worker. Multi-worker cần Redis/pub-sub.
"""
import asyncio
import json
import logging
import threading
import uuid
from datetime import datetime

from sqlalchemy import event
from sqlalchemy.orm import Session

from . import models
from .config import settings

logger = logging.getLogger("logiai.realtime")
INSTANCE_ID = uuid.uuid4().hex
_redis_client = None


def _get_redis_client():
    global _redis_client
    if not (settings.redis_url or "").strip():
        return None
    if _redis_client is None:
        try:
            import redis

            _redis_client = redis.Redis.from_url(
                settings.redis_url,
                decode_responses=True,
                socket_connect_timeout=2,
                socket_timeout=5,
            )
        except Exception as exc:  # noqa: BLE001
            logger.warning("Redis pub/sub không khả dụng: %s", exc)
            return None
    return _redis_client


class NotificationBroker:
    def __init__(self) -> None:
        self._subs: list[tuple[str, asyncio.AbstractEventLoop, asyncio.Queue]] = []
        self._lock = threading.Lock()

    def subscribe(self, role: str, loop: asyncio.AbstractEventLoop) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue(maxsize=200)
        with self._lock:
            self._subs.append((role, loop, queue))
        return queue

    def unsubscribe(self, loop: asyncio.AbstractEventLoop, queue: asyncio.Queue) -> None:
        with self._lock:
            self._subs = [s for s in self._subs if not (s[1] is loop and s[2] is queue)]

    def subscriber_count(self) -> int:
        with self._lock:
            return len(self._subs)

    def publish(self, payload: dict) -> None:
        client = _get_redis_client()
        if client is not None:
            try:
                client.publish(
                    settings.redis_notifications_channel,
                    json.dumps({"origin": INSTANCE_ID, "payload": payload}, ensure_ascii=False),
                )
            except Exception as exc:  # noqa: BLE001
                logger.warning("Redis publish lỗi — vẫn phát local: %s", exc)
        self.publish_local(payload)

    def publish_local(self, payload: dict) -> None:
        with self._lock:
            targets = list(self._subs)
        role = payload.get("role", "all")
        for sub_role, loop, queue in targets:
            if role != "all" and role != sub_role:
                continue
            try:
                loop.call_soon_threadsafe(self._put, queue, payload.copy())
            except RuntimeError:
                # loop đã đóng
                continue

    @staticmethod
    def _put(queue: asyncio.Queue, payload: dict) -> None:
        try:
            queue.put_nowait(payload)
        except asyncio.QueueFull:
            pass


broker = NotificationBroker()


def start_redis_listener():
    """Khởi động listener Redis pub/sub -> broker local (cho multi-worker SSE)."""
    if not (settings.redis_url or "").strip():
        return None
    try:
        import redis
    except Exception as exc:  # noqa: BLE001
        logger.warning("Bật REDIS_URL nhưng thiếu package redis: %s", exc)
        return None
    stop = threading.Event()

    def loop() -> None:
        while not stop.is_set():
            client = None
            try:
                client = redis.Redis.from_url(
                    settings.redis_url,
                    decode_responses=True,
                    socket_connect_timeout=2,
                    socket_timeout=5,
                )
                pubsub = client.pubsub(ignore_subscribe_messages=True)
                pubsub.subscribe(settings.redis_notifications_channel)
                while not stop.is_set():
                    msg = pubsub.get_message(timeout=1.0)
                    if not msg or msg.get("type") != "message":
                        continue
                    data = json.loads(msg.get("data") or "{}")
                    if data.get("origin") == INSTANCE_ID:
                        continue
                    payload = data.get("payload") or {}
                    if payload:
                        broker.publish_local(payload)
            except Exception as exc:  # noqa: BLE001
                logger.warning("Redis pub/sub listener lỗi: %s", exc)
                stop.wait(2.0)
            finally:
                try:
                    if client is not None:
                        client.close()
                except Exception:  # noqa: BLE001
                    pass

    thread = threading.Thread(target=loop, name="redis-pubsub", daemon=True)
    thread.start()
    return thread, stop


def stop_redis_listener(handle) -> None:
    if not handle:
        return
    thread, stop = handle
    stop.set()
    thread.join(timeout=2.0)


def queue_notification(db: Session, title: str, detail: str = "", kind: str = "info", role: str = "all", shipment_id: str | None = None):
    """Tạo Notification (chưa commit) + xếp payload publish sau khi commit."""
    ts = datetime.now().strftime("%d/%m/%Y %H:%M")
    notif = models.Notification(
        id=f"ntf-{uuid.uuid4().hex[:8]}",
        time=ts,
        title=(title or "")[:300],
        detail=detail or "",
        kind=kind or "info",
        read=False,
        role=role or "all",
        shipment_id=shipment_id or None,
    )
    db.add(notif)
    payload = {
        "id": notif.id,
        "time": notif.time,
        "title": notif.title,
        "detail": notif.detail,
        "kind": notif.kind,
        "read": False,
        "role": notif.role,
        "shipmentId": notif.shipment_id,
    }
    db.info.setdefault("pending_notifications", []).append(payload)
    return notif


def _after_commit(session: Session) -> None:
    # SQLAlchemy phát after_commit cả khi release SAVEPOINT (workflow engine dùng begin_nested).
    # Chỉ publish khi transaction ngoài cùng commit thật sự.
    if session.in_nested_transaction():
        return
    pending = session.info.pop("pending_notifications", None)
    if not pending:
        return
    for payload in pending:
        try:
            broker.publish(payload)
        except Exception:  # noqa: BLE001
            logger.exception("Không publish được thông báo realtime")


def _after_rollback(session: Session) -> None:
    # Rollback savepoint: workflow engine tự cắt pending của bước lỗi; không xoá pending các bước trước.
    if session.in_nested_transaction():
        return
    session.info.pop("pending_notifications", None)


def install_hooks() -> None:
    if not getattr(Session, "_realtime_hooks_installed", False):
        event.listen(Session, "after_commit", _after_commit)
        event.listen(Session, "after_rollback", _after_rollback)
        Session._realtime_hooks_installed = True  # type: ignore[attr-defined]


install_hooks()
