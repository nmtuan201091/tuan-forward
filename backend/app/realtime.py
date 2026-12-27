"""Thông báo realtime: queue thông báo theo session + broker SSE (in-memory).

- `queue_notification(db, ...)` tạo Notification + xếp payload vào `db.info["pending_notifications"]`.
- Sau khi commit thành công (SQLAlchemy `after_commit`), payload được publish tới các subscriber SSE
  theo role (`all` hoặc đúng role). Rollback sẽ xoá pending (không gửi nhầm).
- Broker chạy in-process: 1 tiến trình; đủ cho POC/dev/single-worker. Multi-worker cần Redis/pub-sub.
"""
import asyncio
import logging
import threading
import uuid
from datetime import datetime

from sqlalchemy import event
from sqlalchemy.orm import Session

from . import models

logger = logging.getLogger("logiai.realtime")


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


def queue_notification(db: Session, title: str, detail: str = "", kind: str = "info", role: str = "all"):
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
    }
    db.info.setdefault("pending_notifications", []).append(payload)
    return notif


def _after_commit(session: Session) -> None:
    pending = session.info.pop("pending_notifications", None)
    if not pending:
        return
    for payload in pending:
        try:
            broker.publish(payload)
        except Exception:  # noqa: BLE001
            logger.exception("Không publish được thông báo realtime")


def _after_rollback(session: Session) -> None:
    session.info.pop("pending_notifications", None)


def install_hooks() -> None:
    if not getattr(Session, "_realtime_hooks_installed", False):
        event.listen(Session, "after_commit", _after_commit)
        event.listen(Session, "after_rollback", _after_rollback)
        Session._realtime_hooks_installed = True  # type: ignore[attr-defined]


install_hooks()
