#!/usr/bin/env python
"""Sao lưu / phục hồi dữ liệu TunForwarder (DB → JSON + thư mục tệp local).

Ví dụ (từ backend/):
  .venv/bin/python scripts/backup.py dump                       # → backups/backup-YYYYmmdd-HHMMSS/
  .venv/bin/python scripts/backup.py dump --out backups/manual
  .venv/bin/python scripts/backup.py restore backups/manual --force

Lưu ý: đây là backup mức dữ liệu ứng dụng (phù hợp MVP/môi trường nhỏ, di chuyển dữ liệu).
Production nên kết hợp pg_dump + PITR + sao lưu storage S3 + quy trình 3-2-1 và mã hoá theo NĐ 13/2023.
"""
import argparse
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.backup import dump_database, restore_database  # noqa: E402
from app.database import SessionLocal  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Backup/restore dữ liệu TunForwarder")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_dump = sub.add_parser("dump", help="Xuất toàn bộ bảng ra JSON + copy thư mục tệp local")
    p_dump.add_argument("--out", default=None, help="thư mục đích (mặc định backups/backup-<thời gian>)")
    p_restore = sub.add_parser("restore", help="Phục hồi từ thư mục backup (ghi đè dữ liệu hiện có)")
    p_restore.add_argument("src", help="thư mục backup đã dump")
    p_restore.add_argument("--force", action="store_true", help="xác nhận ghi đè dữ liệu hiện có")
    args = parser.parse_args()

    with SessionLocal() as db:
        if args.cmd == "dump":
            out = args.out or str(ROOT / "backups" / f"backup-{datetime.now().strftime('%Y%m%d-%H%M%S')}")
            result = dump_database(db, out)
            print(f"Đã backup vào {result['out']} (storage_copied={result['storage_copied']})")
            print("Số bản ghi:", ", ".join(f"{k}={v}" for k, v in result["counts"].items()))
            return 0
        if not args.force:
            print("Cảnh báo: restore sẽ GHI ĐÈ toàn bộ dữ liệu hiện có. Thêm --force để tiếp tục.", file=sys.stderr)
            return 2
        result = restore_database(db, args.src)
        print(f"Đã phục hồi từ {result['in']} (storage_restored={result['storage_restored']})")
        print("Số bản ghi:", ", ".join(f"{k}={v}" for k, v in result["counts"].items()))
        return 0


if __name__ == "__main__":
    sys.exit(main())
