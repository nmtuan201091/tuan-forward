"""HS tax profile, landed-cost calculator, customs rule engine và trích xuất invoice local (P1)."""
from __future__ import annotations

import re
from typing import Any

from . import hs_catalog
from .route_docs import _country_from_text, _norm, resolve_country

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
    entry = hs_catalog.lookup(code)
    if entry.get("found") and any(k in entry for k in ("mfn", "vat", "acfta", "atiga", "rcep", "excise")):
        return {
            "code": code, "found": True,
            "mfn": float(entry.get("mfn") or 0), "vat": float(entry.get("vat") or 0),
            "acfta": entry.get("acfta"), "atiga": entry.get("atiga"), "rcep": entry.get("rcep"),
            "excise": float(entry.get("excise") or 0),
            "source": entry.get("source", hs_catalog.SOURCE_URL),
            "note": "Thuế suất lấy từ danh mục ECUS đã import; cần đối chiếu văn bản hiện hành.",
        }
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


ASEAN_COUNTRIES = {"viet nam", "singapore", "thailand", "malaysia", "indonesia", "philippines", "brunei", "cambodia", "lao", "laos", "myanmar"}
RCEP_COUNTRIES = ASEAN_COUNTRIES | {"trung quoc", "nhat ban", "han quoc", "uc", "new zealand", "australia", "japan", "korea"}
ALLOWED_ORIGIN_CRITERIA = {"WO", "PE", "RVC40", "RVC40+CTH", "CTH", "CTC", "RVC"}
AD_SAFEGUARD_NOTES: dict[str, str] = {
    "7208": "Mặt hàng thép cán phẳng có thể thuộc diện AD/safeguard — bắt buộc tra cứu quyết định áp dụng hiện hành trước khi tính thuế.",
    "7209": "Mặt hàng thép cán phẳng có thể thuộc diện AD/safeguard — kiểm tra quyết định hiện hành.",
    "7210": "Mặt hàng thép cán phẳng có thể thuộc diện AD/safeguard — kiểm tra quyết định hiện hành.",
    "7606": "Nhôm tấm/lá có thể thuộc diện AD/safeguard — kiểm tra quyết định hiện hành.",
}


def co_eligibility(origin: str = "", destination: str = "", co_form: str = "", origin_criteria: str = "") -> dict[str, Any]:
    oc = _country_from_text(origin); dc = _country_from_text(destination)
    on, dn = _norm(oc), _norm(dc)
    form = (co_form or "").strip().upper()
    warnings: list[str] = []
    valid = True
    reason = ""
    suggested: list[str] = []
    if on in ASEAN_COUNTRIES and dn in ASEAN_COUNTRIES and on != dn:
        suggested.append("D")
    if (on in ("trung quoc", "china", "trung hoa") and dn in ASEAN_COUNTRIES) or (dn in ("trung quoc", "china", "trung hoa") and on in ASEAN_COUNTRIES):
        suggested.append("E")
    if on in RCEP_COUNTRIES and dn in RCEP_COUNTRIES:
        suggested.append("RCEP")
    if not form:
        return {"origin": oc, "destination": dc, "suggested_forms": suggested, "valid": False, "reason": "Chưa chọn mẫu C/O.", "warnings": ["Chọn mẫu C/O để kiểm tra quyền ưu đãi."], "origin_criteria": origin_criteria}
    if form in ("D", "ATIGA"):
        if not (on in ASEAN_COUNTRIES and dn in ASEAN_COUNTRIES):
            valid = False; reason = "Form D (ATIGA) chỉ áp dụng tuyến nội khối ASEAN."
    elif form in ("E", "ACFTA"):
        if not ((on in ("trung quoc", "china", "trung hoa") and dn in ASEAN_COUNTRIES) or (dn in ("trung quoc", "china", "trung hoa") and on in ASEAN_COUNTRIES)):
            valid = False; reason = "Form E (ACFTA) chỉ áp dụng tuyến Trung Quốc ↔ ASEAN."
    elif form == "RCEP":
        if not (on in RCEP_COUNTRIES and dn in RCEP_COUNTRIES):
            valid = False; reason = "RCEP chỉ áp dụng giữa các thành viên RCEP."
    else:
        valid = False; reason = "Mẫu C/O chưa được hỗ trợ trong rule engine."
    criteria = (origin_criteria or "").strip().upper()
    if criteria and criteria not in ALLOWED_ORIGIN_CRITERIA:
        valid = False; reason = (reason + " " if reason else "") + "Tiêu chí xuất xứ không hợp lệ (WO/PE/RVC40/CTH/CTC)."
    if valid and not criteria:
        warnings.append("Chưa nhập tiêu chí xuất xứ; cần xác nhận RVC/CTH/WO trước khi phát hành C/O.")
    if valid and not (oc and dc):
        valid = False; reason = "Chưa xác định quốc gia xuất xứ/điểm đến."
    if valid:
        reason = f"Đủ điều kiện tuyến cho C/O {form} (cần xác nhận quy tắc xuất xứ và chứng từ)."
    return {"origin": oc, "destination": dc, "suggested_forms": suggested, "valid": valid, "reason": reason, "warnings": warnings, "origin_criteria": criteria}


def calculate_landed_tax(
    hs_code: str,
    customs_value_vnd: float,
    origin: str = "",
    destination: str = "",
    co_form: str = "",
    other_fees_vnd: float = 0,
    quantity: float = 1,
    origin_criteria: str = "",
    ad_rate: float = 0,
    safeguard_rate: float = 0,
) -> dict[str, Any]:
    profile = tax_profile(hs_code)
    fta = _fta_key(co_form, origin, destination)
    co_info = co_eligibility(origin, destination, co_form, origin_criteria)
    duty_rate = profile.get(fta) if fta else profile.get("mfn", 10.0)
    if duty_rate is None:
        duty_rate = profile.get("mfn", 10.0)
    warnings: list[str] = []
    if not profile.get("found"):
        warnings.append(profile.get("note", "Mã HS chưa có hồ sơ thuế chính xác; kết quả chỉ tham khảo."))
    co_valid = bool(co_info["valid"]) if co_form else False
    if co_form and not co_valid:
        duty_rate = profile.get("mfn", 10.0)
        warnings.append(co_info.get("reason") or "C/O không đủ điều kiện; áp dụng MFN.")
    if co_info.get("warnings"):
        warnings.extend(co_info["warnings"])
    if fta and co_valid and duty_rate == profile.get("mfn"):
        warnings.append("C/O chưa làm thay đổi thuế suất (hoặc FTA không áp dụng cho mã này).")
    value = max(0.0, float(customs_value_vnd or 0))
    other = max(0.0, float(other_fees_vnd or 0))
    duty = value * float(duty_rate or 0) / 100.0
    anti_dumping = value * max(0.0, float(ad_rate or 0)) / 100.0
    safeguard = value * max(0.0, float(safeguard_rate or 0)) / 100.0
    excise_rate = float(profile.get("excise") or 0)
    excise = (value + duty + anti_dumping + safeguard) * excise_rate / 100.0 if excise_rate else 0.0
    vat_rate = float(profile.get("vat") or 0)
    vat = (value + other + duty + anti_dumping + safeguard + excise) * vat_rate / 100.0
    tax_total = duty + anti_dumping + safeguard + excise + vat
    total = value + other + tax_total
    remedy_notes = [note for prefix, note in AD_SAFEGUARD_NOTES.items() if profile["code"].replace(".", "").startswith(prefix)]
    return {
        "hs_code": profile["code"],
        "profile_found": bool(profile.get("found")),
        "origin": origin,
        "destination": destination,
        "co_form": (co_form or "").upper(),
        "co_valid": co_valid,
        "co_reason": co_info.get("reason", ""),
        "origin_criteria": co_info.get("origin_criteria", ""),
        "fta_applied": (fta if co_valid else "mfn") or "mfn",
        "duty_rate": duty_rate,
        "ad_rate": max(0.0, float(ad_rate or 0)),
        "safeguard_rate": max(0.0, float(safeguard_rate or 0)),
        "excise_rate": excise_rate,
        "vat_rate": vat_rate,
        "customs_value_vnd": round(value, 2),
        "other_fees_vnd": round(other, 2),
        "import_duty_vnd": round(duty, 2),
        "ad_duty_vnd": round(anti_dumping, 2),
        "safeguard_duty_vnd": round(safeguard, 2),
        "excise_tax_vnd": round(excise, 2),
        "vat_vnd": round(vat, 2),
        "total_tax_vnd": round(tax_total, 2),
        "total_landed_vnd": round(total, 2),
        "unit_landed_vnd": round(total / quantity, 2) if quantity and quantity > 0 else round(total, 2),
        "quantity": quantity,
        "warnings": warnings,
        "trade_remedy_notes": remedy_notes,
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


def parse_inquiry_text(text: str) -> dict[str, Any]:
    """Parser local (không gọi LLM) cho text inquiry/email khách hàng."""
    raw = text or ""
    fields: dict[str, Any] = {}
    warnings: list[str] = []

    def grab(label: str, pattern: str) -> str | None:
        m = re.search(pattern, raw, re.I | re.M)
        if m:
            value = (m.group(1) or "").strip()
            if value:
                fields[label] = value
                return value
        return None

    grab("company", r"^(?:company|from company|công ty|cty)\s*[:：]\s*([^\n]{2,160})")
    if not fields.get("company"):
        first = next((line.strip() for line in raw.splitlines() if line.strip()), "")
        if first and len(first) <= 120 and not re.search(r"@|https?://", first):
            fields["company"] = first
    grab("contactName", r"^(?:contact|attn|người liên hệ|liên hệ)\s*[:：]\s*([^\n]{2,120})")
    email = re.search(r"([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})", raw)
    if email:
        fields["email"] = email.group(1)
    phone = re.search(r"(?:phone|tel|điện thoại|dt|zalo)\s*[:：]?\s*(\+?[0-9][0-9 .()-]{7,20})", raw, re.I)
    if phone:
        fields["phone"] = phone.group(1).strip()
    grab("origin", r"(?:pol|from|origin|từ|điểm đi|cảng đi)\s*[:：-]?\s*([^\n,;→]{2,120})")
    grab("destination", r"(?:pod|to|destination|đến|điểm đến|cảng đến)\s*[:：-]?\s*([^\n,;→]{2,120})")
    if fields.get("origin"):
        parts = re.split(r"\s+(?:to|đến)\s*[:：]?\s*", str(fields["origin"]), maxsplit=1, flags=re.I)
        if len(parts) == 2:
            fields["origin"] = parts[0].strip(" -:,")
            fields.setdefault("destination", parts[1].strip(" -:,"))
    if not fields.get("origin") or not fields.get("destination"):
        route = re.search(r"([A-Za-zÀ-ỹ][\w\s.-]{1,60})\s*(?:→|->|to|đến)\s*([A-Za-zÀ-ỹ][\w\s.-]{1,60})", raw, re.I)
        if route:
            fields.setdefault("origin", route.group(1).strip(" -:,"))
            fields.setdefault("destination", route.group(2).strip(" -:,"))
    incoterm = re.search(r"\b(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)\b", raw, re.I)
    if incoterm:
        fields["incoterm"] = incoterm.group(1).upper()
    mode = re.search(r"\b(FCL|LCL|AIR|ROAD|LTL|SEA|TRUCK)\b", raw, re.I)
    if mode:
        fields["mode"] = "AIR" if mode.group(1).upper() in ("AIR",) else ("ROAD" if mode.group(1).upper() in ("ROAD", "TRUCK", "LTL") else "FCL" if mode.group(1).upper() == "FCL" else "LCL")
    cargo = re.search(r"(?:cargo|commodity|hàng hóa|hàng hoá|mặt hàng)\s*[:：]\s*([^\n]{2,200})", raw, re.I)
    if cargo:
        fields["cargo"] = cargo.group(1).strip()
    weight = re.search(r"([\d.,]+)\s*(kg|kgs|tons?|tấn)\b", raw, re.I)
    if weight:
        try:
            value = float(weight.group(1).replace(",", "."))
            if weight.group(2).lower().startswith(("ton", "tấn")):
                value *= 1000
            fields["grossWeight"] = value
        except ValueError:
            pass
    cbm = re.search(r"([\d.,]+)\s*(?:cbm|m3|m³)\b", raw, re.I)
    if cbm:
        try:
            fields["cbm"] = float(cbm.group(1).replace(",", "."))
        except ValueError:
            pass
    fields["message"] = raw.strip()[:4000]
    for key, label in (("company", "công ty"), ("email", "email"), ("origin", "điểm đi"), ("destination", "điểm đến"), ("cargo", "hàng hoá")):
        if not fields.get(key):
            warnings.append(f"Chưa nhận diện được {label} — hãy kiểm tra và điền tay.")
    return {"fields": fields, "warnings": warnings, "rawLength": len(raw)}
