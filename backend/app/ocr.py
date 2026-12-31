"""OCR tài liệu: Tesseract local (miễn phí, offline) + trích text PDF số bằng pdftotext.

- Provider mặc định `tesseract` (cấu hình `OCR_PROVIDER=tesseract|mock`):
  - Tệp text: trích trực tiếp bằng regex (không cần OCR).
  - Ảnh (png/jpg/tiff/webp...): gọi binary `tesseract` local (TSV để lấy text + confidence).
  - PDF: thử `pdftotext -layout` trước (PDF có lớp text → nhanh, chính xác); nếu ít text (PDF scan)
    → `pdftoppm -png` render tối đa `OCR_PDF_MAX_PAGES` trang → Tesseract từng trang.
- Thiếu binary Tesseract / thiếu ngôn ngữ / tệp lỗi → tự động fallback `run_mock_ocr` (provider `mock`,
  ghi chú rõ) để app không chặn; cài đặt thật: apt `tesseract-ocr tesseract-ocr-vie poppler-utils`
  hoặc chạy `scripts/setup_tesseract.py` (tải `vie.traineddata`).
- Mọi kết quả đều cần người kiểm tra (human-in-the-loop) trước khi dùng chính thức.
"""
import csv
import io
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from .config import settings


# ---------------- Trích trường từ văn bản ----------------


def _extract_fields(text: str) -> list[dict]:
    fields: list[dict] = []

    def find(patterns: list[str], label: str, confidence: float) -> None:
        for pat in patterns:
            m = re.search(pat, text, flags=re.IGNORECASE | re.MULTILINE)
            if m:
                value = (m.group(1) or "").strip()[:180]
                if value:
                    fields.append({"label": label, "value": value, "confidence": confidence})
                    return

    find(
        [
            r"Invoice\s*(?:No|Number|#)\.?[:\s]*([A-Z0-9][A-Z0-9\-/]+)",
            r"S[ốo]\s*h[oó][áa]\s*[đd][ơo]n[:\s]*([A-Z0-9][A-Z0-9\-/]+)",
        ],
        "Số hoá đơn",
        0.94,
    )
    find([r"HS\s*Code[:\s]*([0-9.]+)", r"M[ãa]\s*HS[:\s]*([0-9.]+)"], "HS Code", 0.93)
    find(
        [
            r"(?:Gross\s*Weight|G\.?W\.?|Tr[ọo]ng\s*l[ưu][ợo]ng(?:\s*g[ộo]p)?)[:\s]*([0-9.,]+\s*(?:kg|KGS?)?)",
        ],
        "Trọng lượng gộp",
        0.9,
    )
    find(
        [
            r"(?:Total\s*Value|T[ổo]ng\s*(?:gi[áa]\s*tr[ịi]|ti[ềe]n)|Amount)[:\s]*([A-Z]{0,3}\s*[0-9.,]+)",
        ],
        "Tổng giá trị",
        0.9,
    )
    find([r"(?:Cartons|S[ốo]\s*ki[ệe]n|Packages)[:\s]*([0-9.,]+)"], "Số kiện", 0.9)
    find([r"(?:B/L\s*No\.?|Bill\s*of\s*Lading\s*(?:No\.?)?)[:\s]*([A-Z0-9][A-Z0-9\-/]+)"], "Số B/L", 0.88)
    find([r"Container\s*(?:No\.?|Number|#)?[:\s]*([A-Z]{4}\d{7})"], "Số container", 0.9)
    find([r"(?:Delivery\s*Date|Ng[àa]y\s*giao(?:\s*h[àa]ng)?)[:\s]*([^\n]{1,40})"], "Ngày giao hàng", 0.86)
    find([r"(?:Receiver|Ng[ưu][ờo]i\s*nh[ậa]n(?:\s*h[àa]ng)?|Signed\s*by)[:\s]*([^\n]{1,120})"], "Người nhận", 0.86)
    return fields


POD_REQUIRED_LABELS = {"Số container", "Người nhận", "Ngày giao hàng"}


def pod_fields_valid(fields: list[dict] | None) -> tuple[bool, list[str]]:
    """POD cần ít nhất 2/3 trường: số container, người nhận, ngày giao hàng."""
    labels = {str(f.get("label", "")) for f in (fields or []) if str(f.get("value", "")).strip()}
    found = labels & POD_REQUIRED_LABELS
    missing = sorted(POD_REQUIRED_LABELS - found)
    return len(found) >= 2, missing


def _pack(provider: str, confidence: float, fields: list[dict], text: str, note: str) -> dict:
    clean = re.sub(r"\s+", " ", text or "").strip()
    out = list(fields)
    if not out and clean:
        out.append({"label": "Loại tài liệu", "value": "Không nhận dạng được trường chuẩn — xem văn bản OCR", "confidence": round(confidence, 2)})
    if clean:
        out.append({"label": "Văn bản OCR (trích)", "value": clean[:180], "confidence": round(confidence, 2)})
    if not out:
        out = [{"label": "Kết quả OCR", "value": "Không nhận dạng được chữ — kiểm tra chất lượng ảnh/ngôn ngữ", "confidence": 0.0}]
    return {
        "status": "done",
        "provider": provider,
        "confidence": round(max(0.0, min(1.0, confidence)), 2),
        "fields": out[:12],
        "note": note,
    }


# ---------------- Mock fallback (giữ nguyên hành vi cũ) ----------------


def _decode_text(data: bytes) -> str | None:
    # PDF/ảnh nhị phân: không coi là text dù phần đầu có thể đọc được
    if data.startswith(b"%PDF") or b"\x00" in data[:512]:
        return None
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        return None
    sample = text[:800]
    if not sample.strip():
        return None
    printable = sum(1 for ch in sample if ch.isprintable() or ch in "\n\r\t")
    return text if printable / len(sample) > 0.9 else None


def _digits(name: str) -> str:
    return re.sub(r"\D", "", name)[-6:] or "MOCK01"


def run_mock_ocr(filename: str, content_type: str, data: bytes) -> dict:
    """OCR mô phỏng (fallback khi không có Tesseract/ngôn ngữ hoặc tệp lỗi)."""
    name = (filename or "").lower()
    fields: list[dict] = []
    text = _decode_text(data)

    if text:
        extracted = _extract_fields(text)
        if extracted:
            fields = extracted
        else:
            fields.append({"label": "Loại tài liệu", "value": filename[:120], "confidence": 0.72})
        confidence = 0.94 if len(fields) >= 2 else 0.82
    else:
        if name.endswith(".pdf") or (content_type or "") == "application/pdf":
            if any(k in name for k in ("invoice", "hoa-don", "inv")):
                fields = [
                    {"label": "Loại tài liệu", "value": "Commercial Invoice (mô phỏng)", "confidence": 0.92},
                    {"label": "Số hoá đơn", "value": f"INV-{_digits(name)}", "confidence": 0.85},
                    {"label": "Tổng giá trị", "value": "— cần người xác nhận", "confidence": 0.55},
                    {"label": "HS Code", "value": "— cần người xác nhận", "confidence": 0.55},
                ]
            elif any(k in name for k in ("packing", "pl")):
                fields = [
                    {"label": "Loại tài liệu", "value": "Packing List (mô phỏng)", "confidence": 0.92},
                    {"label": "Số kiện", "value": "— cần người xác nhận", "confidence": 0.6},
                    {"label": "Trọng lượng gộp", "value": "— cần người xác nhận", "confidence": 0.56},
                ]
            else:
                fields = [
                    {"label": "Loại tài liệu", "value": "PDF — cần người kiểm tra", "confidence": 0.72},
                    {"label": "Số trang (ước lượng)", "value": "1", "confidence": 0.65},
                ]
        elif (content_type or "").startswith("image/") or name.endswith((".png", ".jpg", ".jpeg", ".webp")):
            fields = [
                {"label": "Loại tài liệu", "value": "Ảnh chứng từ / POD (mô phỏng)", "confidence": 0.8},
                {"label": "Nội dung nhận dạng", "value": "— OCR mô phỏng, chưa đọc ảnh thật", "confidence": 0.5},
            ]
        else:
            fields = [{"label": "Loại tài liệu", "value": "Tệp đính kèm — cần người kiểm tra", "confidence": 0.65}]
        confidence = 0.76

    return {
        "status": "done",
        "provider": "mock",
        "confidence": round(confidence, 2),
        "fields": fields,
        "note": "Kết quả OCR mô phỏng — chỉ tham khảo, cần người kiểm tra trước khi dùng.",
    }


# ---------------- Tesseract local ----------------


def _tessdata_dir() -> str | None:
    if settings.ocr_tessdata_dir:
        return settings.ocr_tessdata_dir
    default = Path(__file__).resolve().parent.parent / "tessdata"
    if default.is_dir() and any(default.glob("*.traineddata")):
        return str(default)
    return None


def _ocr_env() -> dict:
    env = dict(os.environ)
    td = _tessdata_dir()
    if td:
        env["TESSDATA_PREFIX"] = td
    return env


def _tesseract_cmd() -> str | None:
    configured = settings.ocr_tesseract_cmd or "tesseract"
    found = shutil.which(configured)
    if found:
        return found
    if Path(configured).exists():
        return configured
    return None


_langs_cache: dict[str, list[str]] = {}


def _available_langs() -> list[str]:
    key = _tessdata_dir() or ""
    if key in _langs_cache:
        return _langs_cache[key]
    cmd = _tesseract_cmd()
    if not cmd:
        _langs_cache[key] = []
        return []
    try:
        r = subprocess.run(
            [cmd, "--list-langs"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=settings.ocr_timeout_seconds,
            env=_ocr_env(),
        )
    except (OSError, subprocess.SubprocessError):
        _langs_cache[key] = []
        return []
    langs = []
    for line in ((r.stdout or "") + "\n" + (r.stderr or "")).splitlines():
        line = line.strip()
        if re.match(r"^[a-z][a-z0-9_]*$", line):
            langs.append(line)
    _langs_cache[key] = langs
    return langs


def _pick_langs(requested: str, available: list[str]) -> tuple[list[str], list[str]]:
    req = [x.strip() for x in re.split(r"[+,]", requested or "eng") if x.strip()]
    picked = [x for x in req if x in available]
    missing = [x for x in req if x not in available]
    return picked, missing


def _run_tesseract(path: Path, langs: list[str]) -> tuple[str, float]:
    cmd = _tesseract_cmd()
    if not cmd:
        raise RuntimeError("tesseract binary not found")
    r = subprocess.run(
        [cmd, str(path), "stdout", "-l", "+".join(langs), "--psm", str(settings.ocr_psm), "-c", "tessedit_create_tsv=1"],
        capture_output=True,
        text=True,
        timeout=settings.ocr_timeout_seconds,
        env=_ocr_env(),
    )
    if r.returncode != 0:
        raise RuntimeError((r.stderr or "tesseract failed").strip()[:300])

    reader = csv.reader(io.StringIO(r.stdout or ""), delimiter="\t")
    lines_by_key: dict[tuple[str, str, str, str], list[str]] = {}
    order: list[tuple[str, str, str, str]] = []
    confs: list[float] = []
    for row in reader:
        if len(row) < 12 or row[0] != "5":
            continue
        key = (row[1], row[2], row[3], row[4])
        word = row[11].strip()
        if not word:
            continue
        if key not in lines_by_key:
            lines_by_key[key] = []
            order.append(key)
        lines_by_key[key].append(word)
        try:
            c = float(row[10])
        except ValueError:
            c = -1.0
        if c >= 0:
            confs.append(c)
    text = "\n".join(" ".join(lines_by_key[k]) for k in order)
    avg_conf = (sum(confs) / len(confs) / 100.0) if confs else 0.0
    return text, avg_conf


def _ocr_image(data: bytes, filename: str, langs: list[str], missing_note: str) -> dict | None:
    suffix = Path(filename).suffix.lower()
    if suffix not in {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".webp", ".bmp"}:
        suffix = ".png"
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as f:
            f.write(data)
            tmp_path = Path(f.name)
        text, conf = _run_tesseract(tmp_path, langs)
    except (OSError, subprocess.SubprocessError, RuntimeError):
        return None
    finally:
        if tmp_path is not None:
            try:
                tmp_path.unlink(missing_ok=True)
            except OSError:
                pass
    if not text.strip():
        return _pack(
            "tesseract",
            0.0,
            [],
            "",
            f"Tesseract ({'+'.join(langs)}) không nhận dạng được chữ trong ảnh{missing_note} — cần người kiểm tra.",
        )
    fields = _extract_fields(text)
    return _pack(
        "tesseract",
        conf,
        fields,
        text,
        f"OCR Tesseract local ({'+'.join(langs)})[psm {settings.ocr_psm}]{missing_note} — chỉ tham khảo, cần người kiểm tra.",
    )


def _pdf_text(data: bytes) -> str:
    cmd = shutil.which("pdftotext")
    if not cmd:
        return ""
    with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as f:
        f.write(data)
        pdf_path = Path(f.name)
    try:
        r = subprocess.run(
            [cmd, "-layout", str(pdf_path), "-"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=settings.ocr_timeout_seconds,
        )
        return (r.stdout or "") if r.returncode == 0 else ""
    except (OSError, subprocess.SubprocessError):
        return ""
    finally:
        try:
            pdf_path.unlink(missing_ok=True)
        except OSError:
            pass


def _ocr_pdf(data: bytes, langs: list[str], missing_note: str) -> dict | None:
    pdftoppm = shutil.which("pdftoppm")
    if not pdftoppm:
        return None
    tmpdir = Path(tempfile.mkdtemp(prefix="ocr-pdf-"))
    pdf_path = tmpdir / "input.pdf"
    try:
        pdf_path.write_bytes(data)
        prefix = tmpdir / "page"
        max_pages = max(1, int(settings.ocr_pdf_max_pages))
        r = subprocess.run(
            [
                pdftoppm,
                "-png",
                "-r",
                str(settings.ocr_pdf_dpi),
                "-scale-to",
                str(max(300, int(settings.ocr_pdf_max_dimension))),
                "-f",
                "1",
                "-l",
                str(max_pages),
                str(pdf_path),
                str(prefix),
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=settings.ocr_timeout_seconds,
        )
        pages = sorted(tmpdir.glob("page-*.png"))
        if r.returncode != 0 or not pages:
            return None
        texts: list[str] = []
        confs: list[float] = []
        for page in pages:
            t, c = _run_tesseract(page, langs)
            texts.append(t)
            if c > 0:
                confs.append(c)
        combined = "\n".join(t for t in texts if t.strip())
        if not combined.strip():
            return _pack(
                "tesseract",
                0.0,
                [],
                "",
                f"Tesseract ({'+'.join(langs)}) không nhận dạng được chữ trong PDF scan{missing_note} — cần người kiểm tra.",
            )
        avg = sum(confs) / len(confs) if confs else 0.0
        fields = _extract_fields(combined)
        return _pack(
            "tesseract",
            avg,
            fields,
            combined,
            f"OCR Tesseract local ({'+'.join(langs)}) trên {len(pages)} trang PDF scan (tối đa {max_pages}){missing_note} — chỉ tham khảo, cần người kiểm tra.",
        )
    except (OSError, subprocess.SubprocessError, RuntimeError):
        return None
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


def _fallback_mock(filename: str, content_type: str, data: bytes, note: str) -> dict:
    res = run_mock_ocr(filename, content_type, data)
    res["provider"] = "mock"
    res["note"] = note
    return res


def run_ocr(filename: str, content_type: str, data: bytes) -> dict:
    """Chạy OCR theo cấu hình `OCR_PROVIDER` (tesseract mặc định, tự fallback mock)."""
    provider = (settings.ocr_provider or "tesseract").strip().lower()
    if provider == "mock":
        return run_mock_ocr(filename, content_type, data)

    text_data = _decode_text(data)
    if text_data is not None:
        fields = _extract_fields(text_data)
        conf = 0.95 if len(fields) >= 2 else (0.85 if fields else 0.7)
        return _pack("text", conf, fields, text_data, "Trích trực tiếp từ tệp văn bản (không cần OCR) — kiểm tra lại.")

    is_pdf = data.startswith(b"%PDF") or (content_type or "") == "application/pdf" or (filename or "").lower().endswith(".pdf")
    # PDF có lớp text: đọc trực tiếp bằng pdftotext, KHÔNG cần Tesseract
    if is_pdf:
        pdf_text = _pdf_text(data)
        if len(re.sub(r"\s+", "", pdf_text)) >= 25:
            fields = _extract_fields(pdf_text)
            return _pack(
                "pdf-text",
                0.97,
                fields,
                pdf_text,
                "Trích trực tiếp lớp text của PDF bằng pdftotext (không cần OCR ảnh) — kiểm tra lại trước khi dùng.",
            )

    if not _tesseract_cmd():
        return _fallback_mock(
            filename,
            content_type,
            data,
            "Tesseract chưa cài (thiếu binary tesseract) — đã dùng OCR mô phỏng. Cài `tesseract-ocr` + `tesseract-ocr-vie` hoặc chạy scripts/setup_tesseract.py.",
        )

    langs, missing = _pick_langs(settings.ocr_langs, _available_langs())
    if not langs:
        return _fallback_mock(
            filename,
            content_type,
            data,
            f"Tesseract không có dữ liệu ngôn ngữ ({settings.ocr_langs}) — dùng OCR mô phỏng. Chạy scripts/setup_tesseract.py để tải vie/eng traineddata.",
        )
    missing_note = f" — thiếu ngôn ngữ: {', '.join(missing)}" if missing else ""

    result = _ocr_pdf(data, langs, missing_note) if is_pdf else _ocr_image(data, filename, langs, missing_note)
    if result is None:
        return _fallback_mock(
            filename,
            content_type,
            data,
            f"Không OCR được tệp bằng Tesseract/pdftoppm (tệp lỗi hoặc định dạng chưa hỗ trợ){missing_note} — dùng OCR mô phỏng.",
        )
    return result
