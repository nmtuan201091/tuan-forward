import io
import shutil

import pytest

from app import ocr
from app.config import settings

INVOICE_LINES = [
    "COMMERCIAL INVOICE",
    "Invoice No: INV-2612-888",
    "HS Code: 6201.92.00",
    "Gross Weight: 7420 kg",
    "Total Value: USD 148500",
    "Cartons: 225",
]


def _render_png() -> bytes:
    PIL = pytest.importorskip("PIL")
    from PIL import Image, ImageDraw, ImageFont

    img = Image.new("RGB", (1400, 560), "white")
    draw = ImageDraw.Draw(img)
    font = None
    for f in [
        "/usr/share/fonts/Adwaita/AdwaitaMono-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
    ]:
        try:
            font = ImageFont.truetype(f, 34)
            break
        except OSError:
            continue
    if font is None:
        font = ImageFont.load_default(size=34)
    y = 20
    for line in INVOICE_LINES:
        draw.text((30, y), line, fill="black", font=font)
        y += 80
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _tesseract_has_eng() -> bool:
    if not ocr._tesseract_cmd():
        return False
    return "eng" in ocr._available_langs()


@pytest.fixture
def tesseract_settings(monkeypatch):
    monkeypatch.setattr(settings, "ocr_provider", "tesseract")
    monkeypatch.setattr(settings, "ocr_langs", "eng")
    monkeypatch.setattr(settings, "ocr_tessdata_dir", "")
    monkeypatch.setattr(settings, "ocr_pdf_dpi", 150)


def test_extract_fields_patterns_vietnamese_and_english():
    text = (
        "HÓA ĐƠN THƯƠNG MẠI\n"
        "Số hóa đơn: INV-VN-001\n"
        "Mã HS: 6201.92.00\n"
        "Trọng lượng gộp: 7420 kg\n"
        "Tổng tiền: USD 148500\n"
        "Số kiện: 225\n"
        "B/L No: MAEU123456789\n"
        "Container No: MRSU6859427\n"
    )
    labels = {f["label"]: f["value"] for f in ocr._extract_fields(text)}
    assert labels["Số hoá đơn"] == "INV-VN-001"
    assert labels["HS Code"] == "6201.92.00"
    assert labels["Trọng lượng gộp"] == "7420 kg"
    assert labels["Tổng giá trị"] == "USD 148500"
    assert labels["Số kiện"] == "225"
    assert labels["Số B/L"] == "MAEU123456789"
    assert labels["Số container"] == "MRSU6859427"


def test_pick_langs_partial():
    picked, missing = ocr._pick_langs("vie+eng", ["eng", "osd"])
    assert picked == ["eng"] and missing == ["vie"]
    picked2, missing2 = ocr._pick_langs("vie+eng", ["eng", "vie"])
    assert picked2 == ["vie", "eng"] and missing2 == []


def test_ocr_image_tesseract_real(tesseract_settings, monkeypatch):
    if not _tesseract_has_eng():
        pytest.skip("Tesseract/eng.traineddata không có trong môi trường")
    monkeypatch.setattr(ocr, "_langs_cache", {})
    data = _render_png()
    result = ocr.run_ocr("invoice.png", "image/png", data)
    assert result["status"] == "done" and result["provider"] == "tesseract"
    assert 0.5 < result["confidence"] <= 1.0
    assert "Tesseract" in result["note"] and "cần người kiểm tra" in result["note"]
    labels = {f["label"]: f["value"] for f in result["fields"]}
    assert labels["Số hoá đơn"] == "INV-2612-888"
    assert labels["HS Code"] == "6201.92.00"
    assert labels["Trọng lượng gộp"] == "7420 kg"
    assert labels["Tổng giá trị"] == "USD 148500"
    assert labels["Số kiện"] == "225"
    assert "Văn bản OCR (trích)" in labels and "INV-2612-888" in labels["Văn bản OCR (trích)"]


def test_ocr_blank_image_reports_no_text(tesseract_settings):
    if not _tesseract_has_eng():
        pytest.skip("Tesseract không có trong môi trường")
    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", (400, 200), "white").save(buf, format="PNG")
    result = ocr.run_ocr("blank.png", "image/png", buf.getvalue())
    assert result["provider"] == "tesseract"
    assert result["confidence"] == 0.0
    assert result["fields"][0]["label"] == "Kết quả OCR"
    assert "không nhận dạng được chữ" in result["note"].lower() or "không nhận dạng được" in result["fields"][0]["value"].lower()


def test_ocr_pdf_image_only_tesseract(tesseract_settings):
    if not _tesseract_has_eng() or not shutil.which("pdftoppm"):
        pytest.skip("Thiếu Tesseract hoặc pdftoppm")
    from PIL import Image

    img = Image.open(io.BytesIO(_render_png()))
    buf = io.BytesIO()
    img.save(buf, format="PDF", resolution=150)
    result = ocr.run_ocr("scan.pdf", "application/pdf", buf.getvalue())
    assert result["provider"] == "tesseract"
    labels = {f["label"]: f["value"] for f in result["fields"]}
    assert labels.get("Số hoá đơn") == "INV-2612-888"
    assert "PDF scan" in result["note"] and "Tesseract" in result["note"]


def test_ocr_pdf_digital_text_uses_pdftotext(tesseract_settings, monkeypatch):
    monkeypatch.setattr(ocr, "_tesseract_cmd", lambda: "/usr/bin/tesseract")
    monkeypatch.setattr(ocr, "_available_langs", lambda: ["eng"])
    monkeypatch.setattr(ocr, "_pdf_text", lambda data: "\n".join(INVOICE_LINES))
    result = ocr.run_ocr("invoice.pdf", "application/pdf", b"%PDF-1.4 fake")
    assert result["provider"] == "pdf-text" and result["confidence"] == 0.97
    labels = {f["label"]: f["value"] for f in result["fields"]}
    assert labels["Số hoá đơn"] == "INV-2612-888" and labels["Tổng giá trị"] == "USD 148500"
    assert "pdftotext" in result["note"]


def test_ocr_text_file_provider_text(tesseract_settings):
    text = ("Invoice No: INV-2612-888\nHS Code: 6201.92.00\nGross Weight: 7420 kg\n"
            "Total Value: USD 148500\nCartons: 225\n").encode("utf-8")
    result = ocr.run_ocr("invoice.txt", "text/plain", text)
    assert result["provider"] == "text" and result["status"] == "done"
    labels = {f["label"]: f["value"] for f in result["fields"]}
    assert labels["Số hoá đơn"] == "INV-2612-888" and result["confidence"] >= 0.9


def test_ocr_falls_back_to_mock_when_tesseract_missing(monkeypatch, tesseract_settings):
    monkeypatch.setattr(ocr, "_tesseract_cmd", lambda: None)
    result = ocr.run_ocr("invoice.png", "image/png", b"\x89PNG\r\n\x1a\nfake")
    assert result["provider"] == "mock" and result["status"] == "done"
    assert "Tesseract chưa cài" in result["note"] and "mô phỏng" in result["note"]
    assert result["fields"]


def test_ocr_falls_back_to_mock_when_pdf_unreadable(tesseract_settings, monkeypatch):
    monkeypatch.setattr(ocr, "_tesseract_cmd", lambda: "/usr/bin/tesseract")
    monkeypatch.setattr(ocr, "_available_langs", lambda: ["eng"])
    monkeypatch.setattr(ocr, "_ocr_pdf", lambda data, langs, missing_note: None)
    result = ocr.run_ocr("Invoice-261204.pdf", "application/pdf", b"%PDF-1.4 broken")
    assert result["provider"] == "mock"
    assert "Không OCR được tệp bằng Tesseract" in result["note"] and "mô phỏng" in result["note"]
    assert any("mô phỏng" in f["value"] or "cần người" in f["value"] for f in result["fields"])


def test_ocr_provider_mock_setting(monkeypatch):
    monkeypatch.setattr(settings, "ocr_provider", "mock")
    result = ocr.run_ocr("invoice.png", "image/png", b"\x89PNG\r\n\x1a\nfake")
    assert result["provider"] == "mock" and "mô phỏng" in result["note"]


def test_document_upload_ocr_endpoint_with_tesseract(tesseract_settings, client, staff, admin):
    if not _tesseract_has_eng():
        pytest.skip("Thiếu Tesseract/eng")
    data = _render_png()
    up = client.post(
        "/shipments/SHP-261204/documents",
        files={"file": ("invoice-scan.png", data, "image/png")},
        headers=staff,
    )
    assert up.status_code == 201, up.text
    doc = up.json()
    assert doc["ocrStatus"] == "done" and doc["ocrProvider"] == "tesseract"
    labels = {f["label"]: f["value"] for f in doc["ocrFields"]}
    assert labels.get("Số hoá đơn") == "INV-2612-888"
    rerun = client.post(f"/shipments/SHP-261204/documents/{doc['id']}/ocr", headers=staff)
    assert rerun.status_code == 200 and rerun.json()["ocrProvider"] == "tesseract"
    logs = client.get("/audit-logs", params={"entityType": "shipment", "entityId": "SHP-261204", "limit": 200}, headers=admin).json()
    assert any(l["action"] == "Chạy OCR tài liệu" and l["detail"].get("provider") == "tesseract" for l in logs)
    assert client.delete(f"/shipments/SHP-261204/documents/{doc['id']}", headers=staff).status_code == 204


def test_ocr_pdf_text_without_tesseract(monkeypatch, tesseract_settings):
    # PDF có lớp text đọc bằng pdftotext ngay cả khi thiếu Tesseract (không fallback mock)
    monkeypatch.setattr(ocr, "_tesseract_cmd", lambda: None)
    monkeypatch.setattr(ocr, "_pdf_text", lambda data: "\n".join(INVOICE_LINES))
    result = ocr.run_ocr("invoice.pdf", "application/pdf", b"%PDF-1.4 fake")
    assert result["provider"] == "pdf-text" and result["confidence"] == 0.97
    labels = {f["label"]: f["value"] for f in result["fields"]}
    assert labels["Số hoá đơn"] == "INV-2612-888"


def test_hs_5208_description_corrected(client, staff):
    body = client.get("/hs-codes/5208.12.00", headers=staff).json()
    assert "chưa tẩy trắng" in body["descriptionVi"].lower() and "dệt trơn" in body["descriptionVi"].lower()
    assert "unbleached" in body["descriptionEn"].lower() and "plain weave" in body["descriptionEn"].lower()
    assert "nhuộm" not in body["descriptionVi"].lower() and "dyed" not in body["descriptionEn"].lower()
