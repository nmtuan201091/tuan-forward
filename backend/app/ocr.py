"""OCR mô phỏng cho tài liệu lô hàng.

CHƯA nối dịch vụ OCR thật: với tệp text (txt/csv/markdown…) thì trích bằng regex đơn giản;
với PDF/ảnh nhị phân thì trả các trường mẫu theo tên tệp/loại tệp kèm độ tin cậy thấp.
Mọi kết quả đều ghi rõ là mô phỏng và cần người kiểm tra (human-in-the-loop).
"""
import re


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
    name = (filename or "").lower()
    fields: list[dict] = []
    text = _decode_text(data)

    if text:
        def find(patterns: list[str], label: str, confidence: float) -> None:
            for pat in patterns:
                m = re.search(pat, text, flags=re.IGNORECASE | re.MULTILINE)
                if m:
                    fields.append({"label": label, "value": m.group(1).strip()[:180], "confidence": confidence})
                    return

        find([r"Invoice\s*(?:No|Number|#)[:\s]*([A-Z0-9][A-Z0-9\-/]+)"], "Số hoá đơn", 0.94)
        find([r"HS\s*Code[:\s]*([0-9.]+)"], "HS Code", 0.93)
        find([r"(?:Gross\s*Weight|G\.?W\.?|Trọng lượng)[:\s]*([0-9.,]+\s*(?:kg|KGS?)?)"], "Trọng lượng gộp", 0.9)
        find([r"(?:Total\s*Value|Tổng\s*giá trị|Amount)[:\s]*([A-Z]{0,3}\s*[0-9.,]+)"], "Tổng giá trị", 0.9)
        find([r"(?:Cartons|Số kiện|Packages)[:\s]*([0-9.,]+)"], "Số kiện", 0.9)
        if not fields:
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
        "confidence": round(confidence, 2),
        "fields": fields,
        "note": "Kết quả OCR mô phỏng (chưa nối dịch vụ OCR thật) — chỉ tham khảo, cần người kiểm tra trước khi dùng.",
    }
