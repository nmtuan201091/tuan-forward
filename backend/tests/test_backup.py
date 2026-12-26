import pathlib

from app.backup import dump_database, restore_database
from app.config import settings
from app.database import SessionLocal


def test_backup_dump_and_restore(client, staff, tmp_path):
    storage_dir = pathlib.Path(settings.storage_dir)
    storage_dir.mkdir(parents=True, exist_ok=True)
    marker = storage_dir / "backup-marker.txt"
    marker.write_text("hello backup", encoding="utf-8")

    with SessionLocal() as db:
        result = dump_database(db, tmp_path / "bk")
    assert (tmp_path / "bk" / "db.json").exists()
    assert result["counts"]["shipments"] >= 60
    assert result["counts"]["contacts"] >= 17
    assert (tmp_path / "bk" / "storage" / "backup-marker.txt").exists()

    payload = {
        "name": "Liên hệ Sau Backup",
        "group": "customer",
        "contactName": "B",
        "title": "",
        "phone": "",
        "email": "after-backup@example.com",
        "zalo": "",
        "address": "",
        "tags": [],
        "notes": "",
        "relatedShipments": [],
    }
    created = client.post("/contacts", json=payload, headers=staff)
    assert created.status_code == 201
    extra_id = created.json()["id"]
    assert any(c["id"] == extra_id for c in client.get("/contacts", headers=staff).json())

    with SessionLocal() as db:
        restored = restore_database(db, tmp_path / "bk")
    assert restored["storage_restored"] is True
    assert all(c["id"] != extra_id for c in client.get("/contacts", headers=staff).json())

    # Sau restore vẫn ghi audit log bình thường (kiểm sequence PostgreSQL của audit_logs)
    created2 = client.post(
        "/contacts",
        json={**payload, "name": "Liên hệ Sau Restore", "email": "after-restore@example.com"},
        headers=staff,
    )
    assert created2.status_code == 201, created2.text
    marker.unlink(missing_ok=True)
