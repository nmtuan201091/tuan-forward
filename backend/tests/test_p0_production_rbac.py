import os
import pathlib
import subprocess
import sys

import pytest
from sqlalchemy import select

from app import gmail, models, rbac, workflow_engine
from app.config import Settings, settings
from app.database import SessionLocal

ROOT = pathlib.Path(__file__).resolve().parents[1]

BASE_PAYLOAD = {
    "opsId": "ops-export",
    "customer": "KH P0 Scope",
    "route": "Hải Phòng → Los Angeles",
    "mode": "FCL 1×40'HC",
    "service": "FCL export",
    "incoterm": "FOB",
    "etd": "20/12/2026",
    "eta": "20/01/2027",
    "owner": "Nguyễn Thu Hà",
    "cargo": "Hàng mẫu P0",
    "hsCode": "1234.56.78",
    "cartons": 10,
    "grossKg": 100.5,
    "cbm": 2.5,
    "note": "P0 scope test",
    "stage": "new",
}


def _hard_delete_shipment(ship_id: str) -> None:
    with SessionLocal() as db:
        ship = db.get(models.Shipment, ship_id)
        if ship is None:
            return
        for model in (models.ShipmentTask, models.ShipmentApproval, models.ShipmentDocument):
            rows = db.scalars(select(model).where(model.shipment_id == ship_id)).all()
            for row in rows:
                db.delete(row)
        db.delete(ship)
        db.commit()


def test_production_config_guard_unit():
    base = dict(
        app_env="production",
        auth_mode="oidc",
        oidc_issuer="https://id.example/realms/tunforwarder",
        oidc_audience="tunforwarder-web",
        oidc_jwks_url="https://id.example/realms/tunforwarder/protocol/openid-connect/certs",
        seed_sample_data=False,
        cors_origins="https://app.tunforwarder.example",
    )
    ok = Settings(**base)
    ok.validate_runtime_config()
    assert ok.is_production and ok.should_seed_sample_data is False

    with pytest.raises(RuntimeError, match="AUTH_MODE=oidc"):
        Settings(**{**base, "auth_mode": "dev"}).validate_runtime_config()
    with pytest.raises(RuntimeError, match="OIDC_ISSUER"):
        Settings(**{**base, "oidc_issuer": ""}).validate_runtime_config()
    with pytest.raises(RuntimeError, match="OIDC_AUDIENCE"):
        Settings(**{**base, "oidc_audience": ""}).validate_runtime_config()
    with pytest.raises(RuntimeError, match="SEED_SAMPLE_DATA"):
        Settings(**{**base, "seed_sample_data": True}).validate_runtime_config()
    with pytest.raises(RuntimeError, match="APP_ENV không hợp lệ"):
        Settings(**{**base, "app_env": "prod-ish"}).validate_runtime_config()
    with pytest.raises(RuntimeError, match="CORS_ORIGINS"):
        Settings(**{**base, "cors_origins": "*"}).validate_runtime_config()
    with pytest.raises(RuntimeError, match="CORS_ORIGINS"):
        Settings(**{**base, "cors_origins": "http://localhost:5173"}).validate_runtime_config()
    with pytest.raises(RuntimeError, match="https"):
        Settings(**{**base, "cors_origins": "http://app.example.com"}).validate_runtime_config()

    dev = Settings(app_env="development")
    dev.validate_runtime_config()
    assert dev.should_seed_sample_data is True
    assert Settings(app_env="production").should_seed_sample_data is False


def _startup_probe(tmp_path: pathlib.Path, extra_env: dict[str, str], body: str) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env.update(
        {
            "DATABASE_URL": f"sqlite:///{tmp_path / 'probe.db'}",
            "AUTO_CREATE_TABLES": "true",
            **extra_env,
        }
    )
    return subprocess.run(
        [sys.executable, "-c", body],
        cwd=str(ROOT),
        env=env,
        capture_output=True,
        text=True,
        timeout=90,
    )


def test_production_startup_blocks_dev_auth(tmp_path):
    proc = _startup_probe(
        tmp_path,
        {
            "APP_ENV": "production",
            "CORS_ORIGINS": "https://app.tunforwarder.example",
            "AUTH_MODE": "dev",
            "SEED_SAMPLE_DATA": "false",
        },
        "from fastapi.testclient import TestClient\n"
        "from app.main import app\n"
        "with TestClient(app):\n"
        "    pass\n",
    )
    assert proc.returncode != 0
    assert "AUTH_MODE=oidc" in (proc.stderr + proc.stdout)


def test_production_startup_requires_oidc_config(tmp_path):
    proc = _startup_probe(
        tmp_path,
        {
            "APP_ENV": "production",
            "CORS_ORIGINS": "https://app.tunforwarder.example",
            "AUTH_MODE": "oidc",
            "SEED_SAMPLE_DATA": "false",
            "OIDC_ISSUER": "",
            "OIDC_AUDIENCE": "",
            "OIDC_JWKS_URL": "",
        },
        "from fastapi.testclient import TestClient\n"
        "from app.main import app\n"
        "with TestClient(app):\n"
        "    pass\n",
    )
    assert proc.returncode != 0
    assert "OIDC_ISSUER" in (proc.stderr + proc.stdout)


def test_production_oidc_startup_does_not_seed_demo_data(tmp_path):
    body = (
        "from fastapi.testclient import TestClient\n"
        "from sqlalchemy import func, select\n"
        "from app.main import app\n"
        "from app.database import SessionLocal\n"
        "from app import models\n"
        "with TestClient(app) as c:\n"
        "    assert c.get('/health').status_code == 200\n"
        "    assert c.get('/openapi.json').status_code == 404\n"
        "    assert c.get('/docs').status_code == 404\n"
        "    with SessionLocal() as db:\n"
        "        users = db.scalar(select(func.count()).select_from(models.User))\n"
        "        ops = db.scalar(select(func.count()).select_from(models.Operation))\n"
        "        ships = db.scalar(select(func.count()).select_from(models.Shipment))\n"
        "        wfs = db.scalar(select(func.count()).select_from(models.Workflow))\n"
        "        print('COUNTS', users, ops, ships, wfs)\n"
        "        assert users == 0 and ops == 0 and ships == 0\n"
        "        assert wfs >= 9\n"
    )
    proc = _startup_probe(
        tmp_path,
        {
            "APP_ENV": "production",
            "CORS_ORIGINS": "https://app.tunforwarder.example",
            "AUTH_MODE": "oidc",
            "SEED_SAMPLE_DATA": "false",
            "OIDC_ISSUER": "http://issuer.test/realms/tunforwarder",
            "OIDC_AUDIENCE": "tunforwarder-web",
            "OIDC_JWKS_URL": "http://issuer.test/jwks",
        },
        body,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    assert "COUNTS 0 0 0" in proc.stdout


def test_staff_scope_list_detail_operations_and_field_matrix(client, admin, staff):
    page = client.get("/shipments", params={"pageSize": 200}, headers=staff).json()
    items = page["items"]
    assert page["total"] >= 60
    # Staff mặc định được giao cả export + import; không thấy domestic.
    assert len([s for s in items if s["opsId"] == "ops-export"]) == 36
    assert len([s for s in items if s["opsId"] == "ops-import"]) == 24
    assert client.get("/shipments/IMP-262204", headers=staff).status_code == 200
    assert client.get("/shipments/IMP-262204", headers=admin).status_code == 200
    # Trong cùng mảng ops-export, staff thấy cả lô do người khác phụ trách.
    assert client.get("/shipments/SHP-261204", headers=staff).status_code == 200

    ops = client.get("/operations", headers=staff).json()
    assert [o["id"] for o in ops] == ["ops-export", "ops-import"]
    assert len(client.get("/operations", headers=admin).json()) == 3
    assert client.get("/operations/ops-import", headers=staff).status_code == 200
    assert client.get("/operations/ops-domestic", headers=staff).status_code == 404
    assert client.get("/operations/ops-export/cutoffs", headers=staff).status_code == 200
    assert client.get("/operations/ops-import/cutoffs", headers=staff).status_code == 200

    cutoffs = client.get("/cutoffs", headers=staff).json()
    assert {c["id"] for c in cutoffs} >= {"cut-01", "cut-02", "cut-03", "cut-05"}
    assert client.patch("/cutoffs/cut-05", json={"docsUpdated": True}, headers=staff).status_code == 200

    created_ids: list[str] = []
    try:
        # Staff không được tạo lô ngoài mảng được giao (domestic) hoặc gán owner cho người khác.
        assert client.post("/shipments", json={**BASE_PAYLOAD, "opsId": "ops-domestic"}, headers=staff).status_code == 403
        assert client.post("/shipments", json={**BASE_PAYLOAD, "owner": "Trần Minh Quân"}, headers=staff).status_code == 403
        created = client.post("/shipments", json=BASE_PAYLOAD, headers=staff)
        assert created.status_code == 201, created.text
        sid = created.json()["id"]
        created_ids.append(sid)
        assert client.get(f"/shipments/{sid}", headers=staff).status_code == 200

        # Field matrix: staff không được đổi owner/opsId, nhưng được sửa trường nghiệp vụ trong scope.
        assert client.patch(f"/shipments/{sid}", json={"owner": "Trần Minh Quân"}, headers=staff).status_code == 403
        assert client.patch(f"/shipments/{sid}", json={"opsId": "ops-import"}, headers=staff).status_code == 403
        ok = client.patch(f"/shipments/{sid}", json={"customer": "KH P0 Scope đã sửa", "stage": "booking"}, headers=staff)
        assert ok.status_code == 200 and ok.json()["customer"] == "KH P0 Scope đã sửa"

        # Scope theo owner: lô ops-domestic (ngoài ops được giao) nhưng owner là staff vẫn được thấy.
        own = client.post(
            "/shipments", json={**BASE_PAYLOAD, "opsId": "ops-domestic", "owner": "Nguyễn Thu Hà"}, headers=admin
        )
        assert own.status_code == 201, own.text
        own_id = own.json()["id"]
        created_ids.append(own_id)
        assert client.get(f"/shipments/{own_id}", headers=staff).status_code == 200

        # Scope theo assignee: lô ops-domestic owner khác, giao task cho staff thì staff thấy.
        other = client.post(
            "/shipments", json={**BASE_PAYLOAD, "opsId": "ops-domestic", "owner": "Phạm Văn Dũng"}, headers=admin
        )
        assert other.status_code == 201, other.text
        other_id = other.json()["id"]
        created_ids.append(other_id)
        assert client.get(f"/shipments/{other_id}", headers=staff).status_code == 404
        task = client.post(f"/shipments/{other_id}/tasks", json={"title": "Task giao scope", "assignee": "Nguyễn Thu Hà"}, headers=admin)
        assert task.status_code == 201, task.text
        assert client.get(f"/shipments/{other_id}", headers=staff).status_code == 200
    finally:
        for ship_id in created_ids:
            _hard_delete_shipment(ship_id)


def test_scoped_documents_trash_audit_and_workflow(client, admin, staff):
    created = client.post(
        "/shipments", json={**BASE_PAYLOAD, "opsId": "ops-domestic", "owner": "Phạm Văn Dũng"}, headers=admin
    )
    assert created.status_code == 201, created.text
    sid = created.json()["id"]
    doc_id = ""
    try:
        up = client.post(
            f"/shipments/{sid}/documents",
            files={"file": ("scope.pdf", b"%PDF-1.4\nScope P0 test\n", "application/pdf")},
            headers=admin,
        )
        assert up.status_code == 201, up.text
        doc_id = up.json()["id"]
        # Workflow document.uploaded tạo task assignee động = owner lô (Phạm Văn Dũng), không phải Nguyễn Thu Hà.
        detail_admin = client.get(f"/shipments/{sid}", headers=admin).json()
        wf_tasks = [t for t in detail_admin["tasks"] if (t["id"] or "").startswith("task-wf-")]
        assert wf_tasks and all(t["assignee"] == "Phạm Văn Dũng" for t in wf_tasks)
        assert client.get(f"/shipments/{sid}/documents/{doc_id}/download", headers=staff).status_code == 404
        assert client.post(f"/shipments/{sid}/documents/{doc_id}/ocr", headers=staff).status_code == 404
        assert client.delete(f"/shipments/{sid}/documents/{doc_id}", headers=staff).status_code == 404
        assert client.get(f"/shipments/{sid}/documents/{doc_id}/download", headers=admin).status_code == 200

        # Workflow gắn lô ngoài scope → 404; audit lô ngoài scope → rỗng.
        assert client.post("/workflows/lwf-doc-check/run", json={"shipmentId": sid}, headers=staff).status_code == 404
        assert client.get("/audit-logs", params={"entityType": "shipment", "entityId": sid}, headers=staff).json() == []
        assert len(client.get("/audit-logs", params={"entityType": "shipment", "entityId": sid}, headers=admin).json()) >= 2

        # Xoá mềm: staff không thấy trong trash; admin thấy.
        assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204
        assert all(s["id"] != sid for s in client.get("/trash", headers=staff).json()["shipments"])
        assert any(s["id"] == sid for s in client.get("/trash", headers=admin).json()["shipments"])
    finally:
        if doc_id:
            with SessionLocal() as db:
                doc = db.get(models.ShipmentDocument, doc_id)
                if doc is not None:
                    db.delete(doc)
                    db.commit()
        _hard_delete_shipment(sid)


def test_user_ops_ids_assignment_and_scope(client, admin, staff):
    username = "p0_scoped_staff"
    created = client.post(
        "/users",
        json={
            "username": username,
            "name": "P0 Scoped Staff",
            "email": "p0.scoped@tunforwarder.dev",
            "password": "secret123",
            "role": "staff",
            "opsIds": ["ops-import"],
        },
        headers=admin,
    )
    assert created.status_code == 201, created.text
    uid = created.json()["id"]
    assert created.json()["opsIds"] == ["ops-import"]
    token = client.post("/auth/login", json={"username": username, "password": "secret123"}).json()["token"]
    h = {"Authorization": f"Bearer {token}"}
    try:
        assert client.get("/me", headers=h).json()["role"] == "staff"
        page = client.get("/shipments", params={"pageSize": 200}, headers=h).json()
        assert page["total"] == 24
        assert all(s["opsId"] == "ops-import" for s in page["items"])
        assert client.get("/shipments/SHP-261201", headers=h).status_code == 404
        assert client.get("/shipments/IMP-262204", headers=h).status_code == 200
        assert [o["id"] for o in client.get("/operations", headers=h).json()] == ["ops-import"]

        # Admin đổi scope sang ops-export, token hiện có phản ánh ngay.
        upd = client.patch(f"/users/{uid}", json={"opsIds": ["ops-export"]}, headers=admin)
        assert upd.status_code == 200 and upd.json()["opsIds"] == ["ops-export"]
        page2 = client.get("/shipments", params={"pageSize": 200}, headers=h).json()
        assert page2["total"] == 36
        assert all(s["opsId"] == "ops-export" for s in page2["items"])

        assert client.patch(f"/users/{uid}", json={"opsIds": ["ops-khong-co"]}, headers=admin).status_code == 422
        assert client.patch(f"/users/{uid}", json={"opsIds": []}, headers=admin).json()["opsIds"] == []
        # Không còn ops: chỉ thấy lô có owner/assignee trùng tên, không thấy toàn bộ export.
        assert client.get("/shipments", headers=h).json()["total"] == 0
    finally:
        client.delete(f"/users/{uid}", headers=admin)


def test_rbac_parse_and_scope_helpers():
    assert rbac.parse_ops_ids("ops-export, ops-import;") == ["ops-export", "ops-import"]
    assert rbac.parse_ops_ids(["ops-export", "ops-export", ""]) == ["ops-export"]
    assert rbac.can_access_op(type("U", (), {"role": "admin", "ops_ids": []})(), "ops-import")
    assert not rbac.can_access_op(type("U", (), {"role": "staff", "ops_ids": []})(), "ops-import")


def test_workflow_task_assignee_follows_shipment_owner(client, staff):
    r = client.post("/workflows/lwf-doc-check/run", json={"shipmentId": "SHP-261204"}, headers=staff)
    assert r.status_code == 200, r.text
    detail = client.get("/shipments/SHP-261204", headers=staff).json()
    task = next(
        t for t in detail["tasks"]
        if t["title"] == "Đối chiếu Invoice / Packing List / B/L cho lô SHP-261204"
    )
    assert task["assignee"] == "Trần Minh Quân"


def test_review_workflow_task_assignees_reassigns_legacy_owner(client, admin):
    legacy_id = "task-wf-p0-legacy-review"
    with SessionLocal() as db:
        task = models.ShipmentTask(
            id=legacy_id,
            shipment_id="SHP-261204",
            title="Legacy workflow task assignee check",
            assignee="Nguyễn Thu Hà",
            due="31/12/2026",
            done=False,
            created_at="29/12/2026 19:00",
            created_by="Hệ thống",
        )
        db.add(task)
        db.commit()
        try:
            dry = workflow_engine.review_workflow_task_assignees(db, apply=False)
            item = next(x for x in dry["changes"] if x["taskId"] == legacy_id)
            assert item["oldAssignee"] == "Nguyễn Thu Hà" and item["newAssignee"] == "Trần Minh Quân"
            db.refresh(task)
            assert task.assignee == "Nguyễn Thu Hà"

            applied = workflow_engine.review_workflow_task_assignees(db, apply=True)
            assert any(x["taskId"] == legacy_id for x in applied["changes"])
            db.refresh(task)
            assert task.assignee == "Trần Minh Quân"
        finally:
            obj = db.get(models.ShipmentTask, legacy_id)
            if obj is not None:
                db.delete(obj)
                db.commit()


def test_email_sync_scope_skips_out_of_scope_for_staff(monkeypatch, client, admin, staff):
    monkeypatch.setattr(settings, "gmail_address", "docs.tunforwarder@gmail.com")
    monkeypatch.setattr(settings, "gmail_app_password", "abcd efgh ijkl mnop")
    monkeypatch.setattr(settings, "gmail_allow_dev_auth", True)
    monkeypatch.setattr(settings, "gmail_allowed_senders", "khach@example.com")
    monkeypatch.setattr(settings, "gmail_default_shipment", "")
    monkeypatch.setattr(settings, "gmail_poll_seconds", 0)

    # Tạo staff tạm chỉ có scope ops-export (mặc định staff demo giờ có export + import)
    created_user = client.post(
        "/users",
        json={
            "username": "p0_email_staff",
            "name": "P0 Email Staff",
            "email": "p0.email.staff@tunforwarder.dev",
            "password": "secret123",
            "role": "staff",
            "opsIds": ["ops-export"],
        },
        headers=admin,
    )
    assert created_user.status_code == 201, created_user.text
    scoped_uid = created_user.json()["id"]
    scoped_token = client.post("/auth/login", json={"username": "p0_email_staff", "password": "secret123"}).json()["token"]
    h = {"Authorization": f"Bearer {scoped_token}"}

    def msg(mid, uid, ship):
        return {
            "message_id": mid,
            "uid": uid,
            "sender": "Khách hàng <khach@example.com>",
            "subject": f"Chứng từ lô {ship}",
            "body": f"Kính gửi đội chứng từ lô {ship}.",
            "received_at": "29/12/2026 19:00",
            "attachments": [
                {
                    "filename": f"p0-{ship}.txt",
                    "content_type": "text/plain",
                    "data": b"Invoice No: P0-SCOPE-001\nHS Code: 6201.92.00\n",
                }
            ],
        }

    messages = [
        msg("<p0-in-scope@example.com>", "9001", "SHP-261204"),
        msg("<p0-out-scope@example.com>", "9002", "IMP-262204"),
    ]
    monkeypatch.setattr(gmail, "_fetch_messages", lambda limit=None: messages)
    acked: list[tuple[str, list[str]]] = []
    monkeypatch.setattr(gmail, "_mark_seen", lambda folder, uids: acked.append((folder, list(uids))))

    r = client.post("/email/sync", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["processed"] == 2 and body["imported"] == 1 and body["skipped"] == 1
    assert [m["messageId"] for m in body["messages"]] == ["<p0-in-scope@example.com>"]
    assert acked and acked[0][1] == ["9001"]  # không đánh dấu đã đọc email ngoài scope

    staff_intake = client.get("/email/intake", params={"limit": 100}, headers=h).json()
    assert any(x["messageId"] == "<p0-in-scope@example.com>" for x in staff_intake)
    assert all(x["messageId"] != "<p0-out-scope@example.com>" for x in staff_intake)
    admin_intake = client.get("/email/intake", params={"limit": 100}, headers=admin).json()
    assert all(x["messageId"] != "<p0-out-scope@example.com>" for x in admin_intake)

    # Dọn tài liệu + email intake do test tạo
    try:
        detail = client.get("/shipments/SHP-261204", headers=admin).json()
        for doc in detail["documents"]:
            if doc["name"] == "p0-SHP-261204.txt":
                client.delete(f"/shipments/SHP-261204/documents/{doc['id']}", headers=admin)
        with SessionLocal() as db:
            rows = db.scalars(
                select(models.EmailIntake).where(models.EmailIntake.message_id == "<p0-in-scope@example.com>")
            ).all()
            for row in rows:
                db.delete(row)
            db.commit()
    finally:
        try:
            client.delete(f"/users/{scoped_uid}", headers=admin)
        except Exception:
            pass

