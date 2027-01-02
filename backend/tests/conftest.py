import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

# Nếu đã có DATABASE_URL postgresql (vd: scripts/with_pg.py --fresh -- pytest) thì dùng
# PostgreSQL thật; còn lại dùng SQLite file tạm cho test.
preset_url = os.environ.get("DATABASE_URL", "")
if not preset_url.startswith("postgresql"):
    DB_PATH = pathlib.Path(__file__).resolve().parent / "test_logiai.db"
    if DB_PATH.exists():
        DB_PATH.unlink()
    os.environ["DATABASE_URL"] = f"sqlite:///{DB_PATH}"

os.environ["AUTH_MODE"] = "dev"
os.environ["CORS_ORIGINS"] = "http://localhost:5173"
os.environ.setdefault("RATE_LIMIT_PER_MINUTE", "1000")
os.environ.setdefault("RATE_LIMIT_UPLOAD_PER_MINUTE", "1000")
os.environ.setdefault("RATE_LIMIT_LOGIN_PER_MINUTE", "1000")
os.environ.setdefault("TRAQO_API_KEY", "")
os.environ.setdefault("TRAQO_USE_SANDBOX", "false")
os.environ.setdefault("OCR_PROVIDER", "tesseract")
os.environ.setdefault("STORAGE_BACKEND", "local")
os.environ.setdefault("STORAGE_DIR", str(pathlib.Path(__file__).resolve().parent / "_storage"))
# Test suite dùng catalog curated cô lập; dữ liệu ECUS đầy đủ là dependency local/production.
_ECUS_TEST_FILE = pathlib.Path(__file__).resolve().parent / "_ecus_hs_test.json"
if _ECUS_TEST_FILE.exists():
    _ECUS_TEST_FILE.unlink()
os.environ["RAG_ECUS_FILE"] = str(_ECUS_TEST_FILE)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.database import engine  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def admin(client):
    return {"Authorization": "Bearer dev-admin"}


@pytest.fixture(scope="session")
def staff(client):
    return {"Authorization": "Bearer dev-staff"}


def pytest_sessionfinish(session, exitstatus):  # pragma: no cover - thông tin dialect
    print(f"\n[pytest] database dialect: {engine.dialect.name}")
