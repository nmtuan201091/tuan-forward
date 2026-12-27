#!/usr/bin/env python
"""Chuẩn bị dữ liệu ngôn ngữ Tesseract local cho OCR (miễn phí, offline).

- Tải `vie.traineddata` (tessdata_fast) vào `backend/tessdata/` nếu chưa có.
- Copy `eng.traineddata` / `osd.traineddata` từ tessdata hệ thống nếu có.
- Ứng dụng tự dùng `backend/tessdata/` khi thư mục này có file `.traineddata`
  (hoặc đặt OCR_TESSDATA_DIR). Cần binary `tesseract` (và `pdftoppm`/`pdftotext`
  nếu xử lý PDF): `apt-get install tesseract-ocr poppler-utils`.

Chạy từ backend/: `.venv/bin/python scripts/setup_tesseract.py [--force]`
"""
import argparse
import shutil
import sys
import urllib.request
from pathlib import Path

TARGET = Path(__file__).resolve().parent.parent / "tessdata"
URL = "https://github.com/tesseract-ocr/tessdata_fast/raw/main/vie.traineddata"
SYSTEM_DIRS = [
    Path("/usr/share/tessdata"),
    Path("/usr/share/tesseract-ocr/5/tessdata"),
    Path("/usr/share/tesseract-ocr/4.00/tessdata"),
]


def main() -> int:
    parser = argparse.ArgumentParser(description="Tải/cài dữ liệu ngôn ngữ Tesseract local (vie + eng)")
    parser.add_argument("--force", action="store_true", help="tải/copy lại dù file đã tồn tại")
    args = parser.parse_args()
    TARGET.mkdir(parents=True, exist_ok=True)

    if not shutil.which("tesseract"):
        print("CẢNH BÁO: chưa có binary 'tesseract' trong PATH — cài trước (apt-get install tesseract-ocr poppler-utils).", file=sys.stderr)

    vie = TARGET / "vie.traineddata"
    if args.force or not vie.exists():
        print("Đang tải vie.traineddata từ", URL)
        tmp = vie.with_suffix(".tmp")
        try:
            urllib.request.urlretrieve(URL, tmp)
            tmp.replace(vie)
            print(f"OK vie.traineddata ({vie.stat().st_size} bytes)")
        except Exception as exc:  # noqa: BLE001
            tmp.unlink(missing_ok=True)
            print("LỖI tải vie.traineddata:", exc, file=sys.stderr)
    else:
        print("Đã có", vie)

    for name in ("eng.traineddata", "osd.traineddata"):
        dest = TARGET / name
        if dest.exists() and not args.force:
            print("Đã có", dest)
            continue
        for d in SYSTEM_DIRS:
            src = d / name
            if src.exists():
                shutil.copyfile(src, dest)
                print(f"Đã copy {name} từ {d}")
                break
        else:
            if name == "eng.traineddata":
                url = "https://github.com/tesseract-ocr/tessdata_fast/raw/main/eng.traineddata"
                try:
                    print("Đang tải", name)
                    urllib.request.urlretrieve(url, dest)
                    print("OK", dest)
                except Exception as exc:  # noqa: BLE001
                    print("LỖI tải", name, ":", exc, file=sys.stderr)
            else:
                print("Bỏ qua", name, "(không bắt buộc — chỉ dùng --psm 0/OSD)")

    print("\nThư mục tessdata:", TARGET)
    print("File hiện có:", ", ".join(sorted(p.name for p in TARGET.glob("*.traineddata"))) or "(trống)")
    if shutil.which("tesseract"):
        print("Kiểm tra: TESSDATA_PREFIX=%s tesseract --list-langs" % TARGET)
    return 0


if __name__ == "__main__":
    sys.exit(main())
