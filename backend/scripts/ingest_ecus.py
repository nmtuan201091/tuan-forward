"""Nhập danh mục mã HS từ file ECUS (CSV/TSV/JSON/XLSX) vào kho tri thức cục bộ.

Ví dụ:
    cd backend
    .venv/bin/python scripts/ingest_ecus.py /duong/dan/ecus_export.csv
    .venv/bin/python scripts/ingest_ecus.py ecus.json --out knowledge/ecus_hs.json

Dữ liệu được ghi vào `RAG_ECUS_FILE` (mặc định `backend/knowledge/ecus_hs.json`) và tự động
được gộp đè lên danh mục mẫu trong `app/hs_catalog.py`; RAG sẽ đọc lại ở lần truy vấn kế tiếp.
"""
import argparse
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from app import hs_catalog, rag  # noqa: E402
from app.config import settings  # noqa: E402


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    parser = argparse.ArgumentParser(description="Ingest ECUS HS catalog (CSV/TSV/JSON/XLSX)")
    parser.add_argument("file", help="Đường dẫn file ECUS export")
    parser.add_argument("--out", default="", help="Ghi vào file JSON khác RAG_ECUS_FILE (tuỳ chọn)")
    args = parser.parse_args()

    path = Path(args.file)
    if not path.is_file():
        print(f"Không tìm thấy tệp: {path}", file=sys.stderr)
        return 2
    if args.out:
        settings.rag_ecus_file = args.out
    try:
        result = hs_catalog.ingest_ecus_file(path)
    except Exception as exc:  # noqa: BLE001
        print(f"Nhập ECUS thất bại: {exc}", file=sys.stderr)
        return 1
    rag.reset_index()
    stats = rag.index_stats()
    print(
        f"Đã nhập ECUS: thêm={result['imported']} cập nhật={result['updated']} "
        f"tổng={result['total']} nhận={result['received']} không hợp lệ={result['invalid']}"
    )
    print(f"File: {result['file']}")
    print(f"RAG: {stats['hs_codes']} mã HS, {stats['chunks']} chunk, retrieval={stats['retrieval']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
