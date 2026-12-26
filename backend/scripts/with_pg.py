#!/usr/bin/env python
"""Chạy một lệnh với PostgreSQL thật (embedded pgserver) — dùng khi không có Docker/PostgreSQL server.

Ví dụ (chạy từ backend/):
  .venv/bin/python scripts/with_pg.py --fresh -- .venv/bin/python -m pytest -q
  .venv/bin/python scripts/with_pg.py --fresh -- .venv/bin/python -m uvicorn app.main:app --port 8000
  .venv/bin/python scripts/with_pg.py --fresh -- bash -c '.venv/bin/python -m pytest -q && echo done'

Script tạo cluster PostgreSQL tạm (mặc định backend/.pgdata), tạo database `logiai`,
set DATABASE_URL dạng `postgresql+psycopg://...` rồi chạy lệnh truyền vào.
Sau khi lệnh kết thúc, PostgreSQL được dừng (cleanup_mode="stop"); dùng --fresh để xoá cluster cũ trước khi chạy.
Yêu cầu: pgserver đã cài trong venv (xem requirements-dev.txt).
"""
import argparse
import os
import pathlib
import shutil
import subprocess
import sys

BACKEND_ROOT = pathlib.Path(__file__).resolve().parents[1]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", default=str(BACKEND_ROOT / ".pgdata"), help="thư mục dữ liệu PostgreSQL tạm")
    parser.add_argument("--database", default="logiai", help="tên database (mặc định: logiai)")
    parser.add_argument("--fresh", action="store_true", help="xoá cluster cũ trước khi khởi động")
    parser.add_argument("command", nargs=argparse.REMAINDER, help="lệnh cần chạy (đặt sau --)")
    args = parser.parse_args()

    cmd = args.command
    if cmd and cmd[0] == "--":
        cmd = cmd[1:]
    if not cmd:
        parser.error("Thiếu lệnh cần chạy (ví dụ: ... -- .venv/bin/python -m pytest -q)")

    try:
        import pgserver
    except ImportError:
        print("Thiếu pgserver. Cài: .venv/bin/python -m pip install -r requirements-dev.txt (hoặc uv pip install pgserver)", file=sys.stderr)
        return 2

    data_dir = pathlib.Path(args.data)
    if args.fresh and data_dir.exists():
        shutil.rmtree(data_dir)

    server = pgserver.get_server(str(data_dir), cleanup_mode="stop")
    try:
        try:
            server.psql(f'CREATE DATABASE "{args.database}";')
        except Exception:
            # database đã tồn tại (khi không dùng --fresh) — bỏ qua
            pass
        uri = server.get_uri(database=args.database)
        sqlalchemy_uri = uri.replace("postgresql://", "postgresql+psycopg://", 1)
        env = os.environ.copy()
        env["DATABASE_URL"] = sqlalchemy_uri
        env["PYTHONUTF8"] = "1"
        print(f"[with_pg] PostgreSQL embedded sẵn sàng: database={args.database}")
        print(f"[with_pg] DATABASE_URL={sqlalchemy_uri}")
        return subprocess.call(cmd, cwd=str(BACKEND_ROOT), env=env)
    finally:
        server.cleanup()


if __name__ == "__main__":
    sys.exit(main())
