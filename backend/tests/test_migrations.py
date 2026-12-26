import os
import pathlib
import sqlite3
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
ALEMBIC = str(pathlib.Path(sys.executable).parent / "alembic")
EXPECTED_TABLES = {
    "operations",
    "risks",
    "queue_shipments",
    "cutoff_deadlines",
    "shipments",
    "contacts",
    "carriers",
    "claims",
    "debit_notes",
    "workflows",
    "vision_feeds",
    "shipment_tasks",
    "shipment_approvals",
    "shipment_documents",
    "audit_logs",
}


def _env(db_url: str, **extra: str) -> dict[str, str]:
    env = os.environ.copy()
    env["DATABASE_URL"] = db_url
    env.update(extra)
    return env


def _alembic(db_url: str, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run([ALEMBIC, *args], cwd=str(ROOT), env=_env(db_url), capture_output=True, text=True)


def _tables(db_path: pathlib.Path) -> set[str]:
    con = sqlite3.connect(db_path)
    try:
        return {row[0] for row in con.execute("select name from sqlite_master where type='table'")}
    finally:
        con.close()


def test_alembic_upgrade_check_downgrade_sqlite(tmp_path):
    db_path = tmp_path / "alembic_test.db"
    db_url = f"sqlite:///{db_path}"

    up = _alembic(db_url, "upgrade", "head")
    assert up.returncode == 0, up.stderr
    tables = _tables(db_path)
    assert EXPECTED_TABLES <= tables
    assert "alembic_version" in tables

    # Schema trong DB phải khớp metadata ORM (không có drift)
    check = _alembic(db_url, "check")
    assert check.returncode == 0, check.stdout + check.stderr

    down = _alembic(db_url, "downgrade", "base")
    assert down.returncode == 0, down.stderr
    remaining = _tables(db_path)
    assert not (EXPECTED_TABLES & remaining)


def test_startup_requires_migration_when_auto_create_off(tmp_path):
    db_path = tmp_path / "empty.db"
    code = (
        "from fastapi.testclient import TestClient\n"
        "from app.main import app\n"
        "with TestClient(app):\n"
        "    pass\n"
    )
    proc = subprocess.run(
        [sys.executable, "-c", code],
        cwd=str(ROOT),
        env=_env(f"sqlite:///{db_path}", AUTO_CREATE_TABLES="false"),
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert proc.returncode != 0
    assert "alembic upgrade head" in (proc.stderr + proc.stdout)
