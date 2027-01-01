"""HS tax profile, landed-cost calculator, customs rule engine và trích xuất invoice local (P1)."""
from __future__ import annotations

import re
from typing import Any

from . import hs_catalog
from .route_docs import resolve_country

# Hồ sơ thuế curated cho các mã HS mẫu trong app; cần đối chiếu biểu thuế hiện hành trước khi khai.
TAX_PROFILES: dict[str, dict[str, Any]] = {
    "8544.42.00": {"mfn": 10.0, "vat": 10.0, "acfta": 0.0, "atiga": 0.0, "rcep": 0.0},
    "6201.92.00": {"mfn": 20.0, "vat": 10.0, "acfta": 0.0, "atiga": 0.0, "rcep": 0.0},
    "9403.60.00": {"mfn": 25.0, "vat": 10.0, "acfta": 0.0, "atiga": 0.0, "rcep": 0.0},
    "5208.12.00": {"mfn": 12.0, "vat": 10.0, "acfta": 0.0, "atiga": 0.0, "rcep": 0.0},
    "8708.99.00": {"mfn": 15.0, "vat": 10.0, "acfta": 0.0, "atiga": 0.0, "rcep": 0.0},
    "4407.10.00": {"mfn": 5.0, "vat": 10.0, "acfta": 0.0, "atiga": 0.0, "rcep": 0.0},
    "9503.00.00": {"mfn": 20.0, "vat": 10.0, "acfta": 0.0, "atiga": 0.0, "rcep": 0.0},
    "2402.20.00": {"mfn": 30.0, "vat": 10.0, "acfta": 30.0, "atiga": 30.0, "rcep": 30.0, "excise": 70.0},
    "3004.90.00": {"mfn": 5.0, "vat": 5.0, "acfta": 0.0, "atiga": 0.0, "rcep": 0.0},
    "8471.30.00": {"mfn": 0.0, "vat": 10.0, "acfta": 0.0, "atiga": 0.0, "rcep": 0.0},
    "6109.10.00": {"mfn": 20.0, "vat": 10.0, "acfta": 0.0, "atiga": 0.0, "rcep": 0.0},
    "8703.23.00": {"mfn": 50.0, "vat": 10.0, "acfta": 50.0, "atiga": 50.0, "rcep": 50.0, "excise": 35.0},
}
DEFAULT_PROFILE = {"mfn": 10.0, "vat": 10.0, "acfta": None, "atiga": None, "rcep": None, "excise": 0.0}


def normalize_hs(raw: str) -> str:
    code = re.sub(r"[^0-9]", "", raw or "")
    if len(code) == 8:
        return f"{code[:4]}.{code[4:6]}.{code[6:]}"
    if len(code) == 6:
        return f"{code[:4]}.{code[4:]}"
    if len(code) == 10:
        return f"{code[:4]}.{code[4:6]}.{code[6:]}"
    return code


def tax_profile(raw: str) -> dict[str, Any]:
    code = normalize_hs(raw)
    if code in TAX_PROFILES:
        return {"code": code, "found": True, **TAX_PROFILES[code], "source": hs_catalog.SOURCE_URL}
    # prefix 4/6 số fallback
    for known, profile in sorted(TAX_PROFILES.items(), key=lambda kv: len(kv[0]), reverse=True):
        if code.startswith(known[:4]):
            return {"code": code, "found": False, **DEFAULT_PROFILE, "source": hs_catalog.SOURCE_URL, "note": "Chưa có hồ sơ thuế chính xác cho mã này; đang dùng mức mặc định cần kiểm tra lại."}
    return {"code": code, "found": False, **DEFAULT_PROFILE, "source": hs_catalog.SOURCE_URL, "note": "Chưa có hồ sơ thuế cho mã này; cần đối chiếu biểu thuế."}


def _fta_key(co_form: str, origin_country: str, destination_country: str) -> str | None:
    value = (co_form or "").strip().upper()
    if value in ("D", "ATIGA", "CO_FORM_D"):
        return "atiga"
    if value in ("E", "ACFTA", "CO_FORM_E"):
        return "acfta"
    if value == "RCEP":
        return "rcep"
    return None


def calculate_landed_tax(
    hs_code: str,
    customs_value_vnd: float,
    origin: str = "",
    destination: str = "",
    co_form: str = "",
    other_fees_vnd: float = 0,
    quantity: float = 1,
) -> dict[str, Any]:
    profile = tax_profile(hs_code)
    fta = _fta_key(co_form, origin, destination)
    duty_rate = profile.get(fta) if fta else profile.get("mfn", 10.0)
    if duty_rate is None:
        duty_rate = profile.get("mfn", 10.0)
    warnings: list[str] = []
    if not profile.get("found"):
        warnings.append(profile.get("note", "Mã HS chưa có hồ sơ thuế chính xác; kết quả chỉ tham khảo."))
    if fta and duty_rate == profile.get("mfn"):
        warnings.append("C/O chưa làm thay đổi thuế suất (hoặc FTA không áp dụng cho mã này).")
    value = max(0.0, float(customs_value_vnd or 0))
    other = max(0.0, float(other_fees_vnd or 0))
    duty = value * float(duty_rate or 0) / 100.0
    excise_rate = float(profile.get("excise") or 0)
    excise = (value + duty) * excise_rate / 100.0 if excise_rate else 0.0
    vat_rate = float(profile.get("vat") or 0)
    vat = (value + duty + excise + other) * vat_rate / 100.0
    tax_total = duty + excise + vat
    total = value + other + tax_total
    return {
        "hs_code": profile["code"],
        "profile_found": bool(profile.get("found")),
        "origin": origin,
        "destination": destination,
        "co_form": (co_form or "").upper(),
        "fta_applied": fta or "mfn",
        "duty_rate": duty_rate,
        "excise_rate": excise_rate,
        "vat_rate": vat_rate,
        "customs_value_vnd": round(value, 2),
        "other_fees_vnd": round(other, 2),
        "import_duty_vnd": round(duty, 2),
        "excise_tax_vnd": round(excise, 2),
        "vat_vnd": round(vat, 2),
        "total_tax_vnd": round(tax_total, 2),
        "total_landed_vnd": round(total, 2),
        "unit_landed_vnd": round(total / quantity, 2) if quantity and quantity > 0 else round(total, 2),
        "quantity": quantity,
        "warnings": warnings,
        "source": profile.get("source", hs_catalog.SOURCE_URL),
        "disclaimer": "Kết quả tham khảo, không phải kết luận pháp lý; đối chiếu biểu thuế và chính sách hiện hành trước khi khai báo.",
    }


def compliance_check(hs_code: str, product_name: str = "", usage: str = "", provided_documents: list[str] | None = None) -> dict[str, Any]:
    if not hs_catalog.is_valid_hs_code(hs_code):
        raise ValueError("Mã HS phải gồm 6–8 chữ số (vd 8544.42.00).")
    entry = hs_catalog.lookup(hs_code)
    required = [d for d in entry.get("documents", []) if d.get("required")]
    optional = [d for d in entry.get("documents", []) if not d.get("required")]
    provided = {str(x).strip().lower() for x in (provided_documents or [])}
    missing = [d for d in required if d.get("code", "").lower() not in provided]
    policy = (entry.get("policy_vi", "") + " " + entry.get("policy_en", "")).lower()
    high_risk_words = ("giấy phép", "hạn chế", "kiểm tra chất lượng", "thuốc", "ô tô", "đồ chơi", "nguồn gốc gỗ")
    risk = "high" if any(w in policy for w in high_risk_words) or entry.get("code", "").startswith(("2402", "3004", "8703", "9503")) else ("medium" if optional or "kiểm tra" in policy else "low")
    warnings: list[str] = []
    if missing:
        warnings.append("Thiếu chứng từ bắt buộc: " + ", ".join(d.get("name_vi") or d.get("name_en") or d.get("code", "") for d in missing))
    if not (product_name or "").strip():
        warnings.append("Chưa nhập tên hàng để đối chiếu mô tả HS.")
    return {
        "hs_code": normalize_hs(hs_code),
        "risk_level": risk,
        "description_vi": entry.get("description_vi", ""),
        "description_en": entry.get("description_en", ""),
        "policy_vi": entry.get("policy_vi", ""),
        "notes_vi": entry.get("notes_vi", ""),
        "required_documents": required,
        "optional_documents": optional,
        "missing_documents": missing,
        "warnings": warnings,
        "product_name": product_name,
        "usage": usage,
        "source": entry.get("source", hs_catalog.SOURCE_URL),
        "source_url": entry.get("source_url", hs_catalog.SOURCE_URL),
        "disclaimer": "Kiểm tra sơ bộ, không phải kết luận pháp lý; xác nhận với hải quan/đại lý được cấp phép trước khi khai báo.",
    }


def extract_invoice_text(text: str) -> dict[str, Any]:
    raw = text or ""
    fields: list[dict[str, Any]] = []

    def add(label: str, value: str | None, confidence: float = 0.5) -> None:
        if value:
            fields.append({"label": label, "value": value.strip(), "confidence": confidence})

    patterns = [
        ("Invoice No", r"(?:invoice\s*(?:no|number)|số\s*hóa\s*đơn|so\s*hoa\s*don)\s*[:：#]?\s*([A-Za-z0-9._/-]{2,})", 0.75),
        ("Invoice Date", r"(?:invoice\s*date|ngày\s*hóa\s*đơn)\s*[:：]?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})", 0.7),
        ("Seller", r"(?:seller|exporter|người\s*bán|bên\s*bán)\s*[:：]\s*([^\n]{2,150})", 0.65),
        ("Buyer", r"(?:buyer|importer|người\s*mua|bên\s*mua)\s*[:：]\s*([^\n]{2,150})", 0.65),
        ("Total", r"(?:total|tổng\s*cộng|tong\s*cong)\s*(?:amount|value|trị\s*giá)?\s*[:：]?\s*(?:USD|VND|CNY|EUR)?\s*([\d.,]+)", 0.6),
        ("Currency", r"\b(USD|VND|CNY|EUR|THB|JPY)\b", 0.55),
        ("Gross Weight", r"(?:gross\s*weight|trọng\s*lượng\s*brutto|\bG\.?W\.?)\s*[:：]?\s*([\d.,]+\s*(?:kg|KGS?)?)", 0.65),
        ("Quantity", r"(?:qty|quantity|số\s*lượng)\s*[:：]?\s*([\d.,]+)", 0.6),
        ("HS Code", r"(?:HS\s*code|mã\s*HS)\s*[:：]?\s*([\d.]{6,12})", 0.7),
    ]
    for label, pattern, conf in patterns:
        match = re.search(pattern, raw, re.I)
        if match:
            add(label, match.group(1), conf)
    return {
        "fields": fields,
        "raw_length": len(raw),
        "warning": "Trích xuất local bằng mẫu chữ; cần người kiểm tra trước khi dùng để khai hoặc lập chứng từ.",
    }
