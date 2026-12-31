"""Gợi ý chứng từ theo tuyến/CO Form D/E (ATIGA/ACFTA) — dùng chung cho lô hàng & báo giá."""
from __future__ import annotations

import re
import unicodedata
from typing import Any

from sqlalchemy.orm import Session

from . import models

ASEAN = {
    "viet nam", "singapore", "thailand", "malaysia", "indonesia", "philippines",
    "brunei", "cambodia", "lao", "laos", "myanmar",
}
CHINA = {"trung quoc", "china", "trung hoa", "cn"}


def _norm(value: str | None) -> str:
    text = unicodedata.normalize("NFD", (value or "").strip().lower())
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = text.replace("đ", "d")
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def _country_from_text(text: str | None) -> str:
    n = _norm(text)
    if not n:
        return ""
    if any(k in n for k in ("viet nam", "vietnam", "vn")):
        return "Việt Nam"
    if any(k in n for k in ("trung quoc", "china", "trung hoa")):
        return "Trung Quốc"
    if any(k in n for k in ("singapore",)):
        return "Singapore"
    if any(k in n for k in ("thai lan", "thailand")):
        return "Thái Lan"
    if any(k in n for k in ("malaysia",)):
        return "Malaysia"
    if any(k in n for k in ("indonesia",)):
        return "Indonesia"
    if any(k in n for k in ("philippines",)):
        return "Philippines"
    if any(k in n for k in ("brunei",)):
        return "Brunei"
    if any(k in n for k in ("cambodia", "campuchia")):
        return "Campuchia"
    if any(k in n for k in ("lao", "laos")):
        return "Lào"
    if any(k in n for k in ("myanmar",)):
        return "Myanmar"
    if any(k in n for k in ("hoa ky", "united states", "usa", "us")):
        return "Hoa Kỳ"
    if any(k in n for k in ("anh", "united kingdom", "uk")):
        return "Anh"
    if any(k in n for k in ("duc", "germany")):
        return "Đức"
    if any(k in n for k in ("ha lan", "netherlands")):
        return "Hà Lan"
    if any(k in n for k in ("nhat", "japan")):
        return "Nhật Bản"
    if any(k in n for k in ("han quoc", "korea")):
        return "Hàn Quốc"
    if any(k in n for k in ("dubai", "uae")):
        return "UAE"
    return ""


def _port_country(db: Session, code: str) -> str:
    code = (code or "").strip().upper()
    if not code:
        return ""
    port = db.get(models.Port, code)
    return port.country if port is not None else ""


def resolve_country(db: Session, text: str | None, port_code: str = "") -> str:
    return _country_from_text(_port_country(db, port_code) or text)


def suggest_documents(
    db: Session,
    origin: str = "",
    destination: str = "",
    origin_port_code: str = "",
    destination_port_code: str = "",
) -> dict[str, Any]:
    origin_country = resolve_country(db, origin, origin_port_code)
    destination_country = resolve_country(db, destination, destination_port_code)
    origin_norm, dest_norm = _norm(origin_country), _norm(destination_country)
    suggested: list[dict[str, Any]] = []

    def add(code: str, name: str, reason: str, priority: int = 5) -> None:
        if not any(x["code"] == code for x in suggested):
            suggested.append({"code": code, "name": name, "reason": reason, "priority": priority})

    same_country = bool(origin_norm and dest_norm and origin_norm == dest_norm)
    if same_country:
        add("POD", "Phiếu giao nhận (POD)", "Tuyến nội địa — cần biên bản giao nhận/kiểm đếm.", 1)
        add("INVOICE", "Hoá đơn thương mại", "Chứng từ thanh toán.", 2)
        add("PACKING_LIST", "Packing list", "Đối chiếu kiện hàng.", 2)
        add("DOMESTIC_DELIVERY", "Lệnh giao hàng / vận đơn nội địa", "Vận chuyển nội địa.", 3)
    else:
        if (origin_norm in CHINA and dest_norm in ASEAN) or (dest_norm in CHINA and origin_norm in ASEAN):
            add(
                "CO_FORM_E",
                "C/O Form E (ACFTA)",
                "Tuyến Trung Quốc ↔ Việt Nam/ASEAN: đề xuất C/O mẫu E để hưởng ưu đãi ACFTA (nếu hàng đáp ứng quy tắc xuất xứ).",
                1,
            )
        elif origin_norm in ASEAN and dest_norm in ASEAN:
            add(
                "CO_FORM_D",
                "C/O Form D (ATIGA)",
                "Tuyến nội khối ASEAN: đề xuất C/O mẫu D để hưởng ưu đãi ATIGA (nếu hàng đáp ứng quy tắc xuất xứ).",
                1,
            )
        else:
            add(
                "CO_FTA",
                "C/O theo FTA phù hợp (RCEP / EVFTA / CPTPP...)",
                "Tuyến ngoài ASEAN/Trung Quốc: cần xác định FTA và quy tắc xuất xứ trước khi chọn mẫu C/O.",
                2,
            )
        add("INVOICE", "Commercial Invoice", "Chứng từ bắt buộc cho thông quan/thanh toán.", 2)
        add("PACKING_LIST", "Packing List", "Phục vụ kiểm tra số kiện/trọng lượng.", 2)
        add("BL_AWB", "B/L hoặc AWB", "Vận đơn đường biển/hàng không.", 2)
        add("CARGO_MANIFEST", "Cargo Manifest / Shipping Instruction", "Khai báo hàng hoá với hãng tàu.", 3)
        add("CUSTOMS_DECLARATION", "Tờ khai hải quan", "Khai báo xuất/nhập khẩu.", 2)
        add("LEGAL_DOCS", "Giấy phép/kiểm dịch/chứng nhận chuyên ngành (nếu hàng thuộc diện quản lý)", "Kiểm tra theo HS code và chính sách mặt hàng.", 3)
        add("INSURANCE", "Chứng từ bảo hiểm", "Bắt buộc/đề xuất với CIF/CIP; nên có cho hàng giá trị cao.", 3)

    warnings: list[str] = []
    if not origin_norm:
        warnings.append("Chưa xác định được quốc gia điểm đi từ cảng/địa điểm — kiểm tra lại tuyến để chọn C/O phù hợp.")
    if not dest_norm:
        warnings.append("Chưa xác định được quốc gia điểm đến từ cảng/địa điểm — kiểm tra lại tuyến để chọn C/O phù hợp.")
    if not same_country and not any(x["code"] in ("CO_FORM_D", "CO_FORM_E", "CO_FTA") for x in suggested):
        warnings.append("Chưa xác định được mẫu C/O ưu đãi cho tuyến này.")
    suggested.sort(key=lambda x: (x["priority"], x["name"]))
    return {
        "origin_country": origin_country,
        "destination_country": destination_country,
        "suggested": suggested,
        "warnings": warnings,
    }
