"""Danh mục mã HS mẫu (mô tả hàng hoá, chính sách mặt hàng, danh mục chứng từ) — song ngữ VI/EN.

Nguồn tham khảo: Biểu thuế XNK 2026 trên https://help.ecus.net.vn/BieuThueXNK/index.htm
(trang công cụ tra cứu tĩnh, không có API công khai — dữ liệu dưới đây là danh mục mẫu/curated
cho các mã HS dùng trong app + một số mã minh hoạ chính sách đặc thù). Luôn cần đối chiếu lại
Biểu thuế XNK / văn bản pháp luật hiện hành trước khi khai hải quan.
"""
import csv
import io
import json
import re
from pathlib import Path

from .config import settings

SOURCE_URL = "https://help.ecus.net.vn/BieuThueXNK/index.htm"
SOURCE_VI = "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan."
SOURCE_EN = "Reference: 2026 Import-Export Tariff (ECUS — help.ecus.net.vn); policies and documents follow current regulations — verify before customs declaration."


def _doc(code, name_vi, name_en, required=True, note_vi="", note_en=""):
    return {
        "code": code,
        "name_vi": name_vi,
        "name_en": name_en,
        "required": required,
        "note_vi": note_vi,
        "note_en": note_en,
    }


_STANDARD_DOCS = [
    _doc("commercial_invoice", "Hoá đơn thương mại", "Commercial Invoice"),
    _doc("packing_list", "Danh sách đóng gói (Packing List)", "Packing List"),
    _doc("transport_doc", "Vận đơn (B/L hoặc AWB)", "Bill of Lading / Air Waybill"),
    _doc("customs_declaration", "Tờ khai hải quan xuất/nhập khẩu", "Customs declaration"),
    _doc(
        "certificate_of_origin",
        "Giấy chứng nhận xuất xứ (C/O)",
        "Certificate of Origin (C/O)",
        required=False,
        note_vi="Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        note_en="Required only for preferential duty under an FTA",
    ),
]


def _docs(*extra: dict) -> list[dict]:
    return [dict(d) for d in _STANDARD_DOCS] + list(extra)


_CATALOG: list[dict] = [
    {
        "code": "8544.42.00",
        "description_vi": "Dây điện có đầu nối, dùng cho điện áp ≤ 1.000 V (cáp kết nối / linh kiện điện tử)",
        "description_en": "Electric conductors, fitted with connectors, for a voltage not exceeding 1,000 V",
        "policy_vi": "Hàng thông thường — không cần giấy phép xuất/nhập khẩu. Linh kiện điện tử có thể cần kiểm tra chất lượng nếu hợp đồng/khách hàng yêu cầu; C/O cần cho ưu đãi thuế.",
        "policy_en": "Regular goods — no export/import licence required. Electronic components may need quality testing if required by contract/buyer; C/O is required for preferential duty.",
        "notes_vi": "Kiểm tra nhãn, thông số kỹ thuật và tiêu chuẩn an toàn điện theo yêu cầu hợp đồng.",
        "notes_en": "Check labels, technical specs and electrical-safety standards per contract requirements.",
        "documents": _docs(
            _doc("quality_cert", "Chứng nhận chất lượng / chỉ tiêu kỹ thuật", "Quality certificate / technical datasheet", required=False, note_vi="Khi hợp đồng hoặc bên mua yêu cầu", note_en="When required by contract or buyer"),
        ),
    },
    {
        "code": "6201.92.00",
        "description_vi": "Áo khoác nam giới, bằng bông (áo jacket / áo dạ cotton)",
        "description_en": "Men's or boys' overcoats, car coats, capes, cloaks, anoraks and similar articles of cotton",
        "policy_vi": "Hàng thông thường — không cần giấy phép xuất/nhập khẩu. Hưởng thuế suất ưu đãi cần C/O hợp lệ theo quy tắc xuất xứ FTA.",
        "policy_en": "Regular goods — no export/import licence required. Preferential duty requires a valid C/O under FTA rules of origin.",
        "notes_vi": "Kiểm tra nhãn hàng hoá (thành phần, xuất xứ), quy tắc xuất xứ ưu đãi; có thể cần kết quả thử nghiệm nếu khách yêu cầu.",
        "notes_en": "Check product labels (composition, origin) and preferential rules of origin; test reports may be requested by the buyer.",
        "documents": _docs(
            _doc("test_report", "Kết quả thử nghiệm chất lượng hàng dệt may", "Textile quality test report", required=False, note_vi="Nếu khách hàng yêu cầu (formaldehyde, AZO…)", note_en="If requested by buyer (formaldehyde, AZO tests, etc.)"),
        ),
    },
    {
        "code": "9403.60.00",
        "description_vi": "Đồ nội thất bằng gỗ khác (bàn, tủ, kệ, giường…)",
        "description_en": "Other wooden furniture (tables, cabinets, shelves, beds, etc.)",
        "policy_vi": "Hàng thông thường nhưng sản phẩm gỗ phải có hồ sơ chứng minh nguồn gốc gỗ hợp pháp theo quy định hiện hành về quản lý nguồn gỗ; C/O cần cho ưu đãi thuế.",
        "policy_en": "Regular goods, but wooden products must have documentation proving legal wood origin under current timber-origin regulations; C/O is required for preferential duty.",
        "notes_vi": "Chuẩn bị hồ sơ nguồn gốc gỗ (bản kê, hoá đơn/chứng từ nguồn gỗ) trước khi làm thủ tục hải quan.",
        "notes_en": "Prepare wood-origin documentation (wood statement, invoices/source documents) before customs clearance.",
        "documents": _docs(
            _doc("wood_origin", "Hồ sơ chứng minh nguồn gốc gỗ hợp pháp", "Legal wood-origin documentation", required=True, note_vi="Bản kê/hoá đơn/chứng từ chứng minh nguồn gỗ theo quy định", note_en="Wood statement/invoices proving timber source as required"),
        ),
    },
    {
        "code": "5208.12.00",
        "description_vi": "Vải dệt thoi từ bông, chưa tẩy trắng, dệt trơn (plain weave), trọng lượng > 100 g/m² (nhóm 5208: ≤ 200 g/m²)",
        "description_en": "Woven fabrics of cotton, unbleached, plain weave, weighing more than 100 g/m² (heading 5208: ≤ 200 g/m²)",
        "policy_vi": "Hàng thông thường — không cần giấy phép xuất/nhập khẩu; C/O cần cho ưu đãi thuế.",
        "policy_en": "Regular goods — no export/import licence required; C/O is required for preferential duty.",
        "notes_vi": "Kiểm tra mô tả kỹ thuật (chưa tẩy trắng, dệt trơn, trọng lượng > 100 g/m²) khớp hợp đồng; kết quả thử nghiệm chất lượng nếu khách yêu cầu.",
        "notes_en": "Ensure technical specs (unbleached, plain weave, weight > 100 g/m²) match the contract; quality test report if requested by buyer.",
        "documents": _docs(
            _doc("test_report", "Kết quả thử nghiệm chất lượng hàng dệt may", "Textile quality test report", required=False, note_vi="Nếu khách hàng yêu cầu", note_en="If requested by buyer"),
        ),
    },
    {
        "code": "8708.99.00",
        "description_vi": "Bộ phận khác của xe ô tô (chi tiết, linh kiện khác)",
        "description_en": "Other parts and accessories of motor vehicles",
        "policy_vi": "Hàng thông thường; linh kiện ô tô có thể thuộc diện kiểm tra chất lượng / chứng nhận hợp quy theo quy định chuyên ngành.",
        "policy_en": "Regular goods; automotive parts may be subject to quality inspection/conformity certification under specialised regulations.",
        "notes_vi": "Đối chiếu danh mục kiểm tra chất lượng linh kiện ô tô theo quy định hiện hành; C/O cho ưu đãi thuế.",
        "notes_en": "Check the current list of automotive parts subject to quality inspection; C/O for preferential duty.",
        "documents": _docs(
            _doc("quality_cert", "Giấy chứng nhận chất lượng / kiểm tra linh kiện ô tô", "Automotive parts quality/conformity certificate", required=False, note_vi="Khi thuộc diện hoặc hợp đồng yêu cầu", note_en="When subject to inspection or required by contract"),
        ),
    },
    {
        "code": "4407.10.00",
        "description_vi": "Gỗ xẻ từ cây lá kim (đã cưa/chẻ theo chiều dọc, dày > 6 mm)",
        "description_en": "Coniferous wood sawn or chipped lengthwise, thickness > 6 mm",
        "policy_vi": "Quản lý nguồn gỗ hợp pháp; gỗ tròn xuất khẩu bị hạn chế/chịu quản lý theo quy định — cần hồ sơ nguồn gốc gỗ và văn bản theo quy định xuất khẩu gỗ.",
        "policy_en": "Legal timber-origin management; export of logs is restricted/regulated — wood-origin documentation and required timber-export documents are needed.",
        "notes_vi": "Kiểm tra kỹ chủng loại gỗ, nguồn gốc và quy định xuất khẩu hiện hành trước khi ký hợp đồng.",
        "notes_en": "Verify wood species, origin and current export rules before signing the contract.",
        "documents": _docs(
            _doc("wood_origin", "Hồ sơ chứng minh nguồn gốc gỗ hợp pháp", "Legal wood-origin documentation", required=True),
            _doc("export_permit", "Văn bản/giấy phép theo quy định xuất khẩu gỗ (nếu thuộc diện)", "Timber export permit/document (if applicable)", required=False, note_vi="Khi thuộc diện quản lý theo quy định", note_en="When subject to export regulation"),
        ),
    },
    {
        "code": "9503.00.00",
        "description_vi": "Đồ chơi trẻ em các loại (búp bê, mô hình, trò chơi, xe đạp trẻ em…)",
        "description_en": "Tricycles, scooters, dolls, puzzles and other toys for children",
        "policy_vi": "Đồ chơi trẻ em thuộc danh mục kiểm tra chất lượng khi nhập khẩu (QCVN hiện hành) — cần chứng nhận hợp quy/đăng ký kiểm tra chất lượng.",
        "policy_en": "Children's toys are subject to import quality inspection (current QCVN) — conformity certification/quality inspection registration required.",
        "notes_vi": "Kiểm tra hợp quy theo QCVN hiện hành; nhãn hàng hoá đầy đủ; C/O cho ưu đãi thuế.",
        "notes_en": "Check conformity with current QCVN; full product labelling; C/O for preferential duty.",
        "documents": _docs(
            _doc("conformity", "Giấy chứng nhận hợp quy / đăng ký kiểm tra chất lượng đồ chơi trẻ em", "Conformity certificate / quality inspection registration (toys)", required=True, note_vi="Theo QCVN hiện hành khi nhập khẩu", note_en="Per current QCVN for imports"),
        ),
    },
    {
        "code": "2402.20.00",
        "description_vi": "Thuốc lá điếu có chứa thuốc lá",
        "description_en": "Cigarettes containing tobacco",
        "policy_vi": "Mặt hàng hạn chế kinh doanh/nhập khẩu — cần giấy phép nhập khẩu thuốc lá do cơ quan có thẩm quyền cấp.",
        "policy_en": "Restricted/conditional business and import item — an import licence for cigarettes from the competent authority is required.",
        "notes_vi": "Kiểm tra kỹ điều kiện kinh doanh, giấy phép nhập khẩu và quy định tiêu thụ đặc biệt trước khi giao dịch.",
        "notes_en": "Verify business eligibility, import licence and excise rules before trading.",
        "documents": _docs(
            _doc("import_license", "Giấy phép nhập khẩu thuốc lá", "Cigarette import licence", required=True, note_vi="Do cơ quan có thẩm quyền cấp", note_en="Issued by competent authority"),
        ),
    },
    {
        "code": "3004.90.00",
        "description_vi": "Thuốc thành phẩm khác, đóng gói để bán lẻ",
        "description_en": "Other medicaments consisting of mixed products, in retail packaging",
        "policy_vi": "Quản lý chuyên ngành Y tế — cần giấy chứng nhận đăng ký lưu hành thuốc/hồ sơ đăng ký theo quy định.",
        "policy_en": "Under Ministry of Health specialised management — a drug marketing authorisation/registration dossier is required.",
        "notes_vi": "Kiểm tra số đăng ký lưu hành, hạn dùng, điều kiện bảo quản; C/O cho ưu đãi thuế.",
        "notes_en": "Check marketing authorisation number, expiry and storage conditions; C/O for preferential duty.",
        "documents": _docs(
            _doc("marketing_authorization", "Giấy chứng nhận đăng ký lưu hành thuốc / hồ sơ đăng ký", "Drug marketing authorisation / registration dossier", required=True),
        ),
    },
    {
        "code": "8471.30.00",
        "description_vi": "Máy tính xách tay (laptop) và máy tính di động trọng lượng ≤ 10 kg",
        "description_en": "Portable automatic data processing machines (laptops), weight ≤ 10 kg",
        "policy_vi": "Hàng thông thường — không cần giấy phép xuất/nhập khẩu; kiểm tra chất lượng/tiêu chuẩn kỹ thuật nếu hợp đồng yêu cầu; C/O cho ưu đãi thuế.",
        "policy_en": "Regular goods — no export/import licence required; quality/technical standard checks if required by contract; C/O for preferential duty.",
        "notes_vi": "Kiểm tra cấu hình, xuất xứ và nhãn năng lượng/điện từ nếu có yêu cầu.",
        "notes_en": "Check configuration, origin and energy/EMC labels if required.",
        "documents": _docs(
            _doc("quality_cert", "Chứng nhận chất lượng / kiểm tra thiết bị điện tử", "Electronics quality/compliance certificate", required=False, note_vi="Nếu hợp đồng yêu cầu", note_en="If required by contract"),
        ),
    },
    {
        "code": "6109.10.00",
        "description_vi": "Áo phông (T-shirt), áo may-ô và áo ba lỗ bằng bông",
        "description_en": "T-shirts, singlets and other vests of cotton",
        "policy_vi": "Hàng thông thường — không cần giấy phép xuất/nhập khẩu; C/O cho ưu đãi thuế.",
        "policy_en": "Regular goods — no export/import licence required; C/O for preferential duty.",
        "notes_vi": "Kiểm tra nhãn thành phần/xuất xứ và quy tắc xuất xứ ưu đãi.",
        "notes_en": "Check composition/origin labels and preferential rules of origin.",
        "documents": _docs(),
    },
    {
        "code": "8703.23.00",
        "description_vi": "Xe ô tô chở người, dung tích xi-lanh 1.500–3.000 cm³",
        "description_en": "Motor cars with petrol engine capacity 1,500–3,000 cc",
        "policy_vi": "Quản lý chuyên ngành Giao thông vận tải — cần giấy chứng nhận kiểm tra chất lượng xe cơ giới nhập khẩu, nhãn năng lượng; chịu thuế tiêu thụ đặc biệt (nếu NK).",
        "policy_en": "Under Ministry of Transport specialised management — imported vehicle quality inspection certificate and energy label required; subject to excise tax (imports).",
        "notes_vi": "Kiểm tra tiêu chuẩn khí thải, nhãn năng lượng và giấy chứng nhận kiểm tra chất lượng trước khi thông quan.",
        "notes_en": "Verify emission standards, energy label and quality inspection certificate before clearance.",
        "documents": _docs(
            _doc("vehicle_quality", "Giấy chứng nhận kiểm tra chất lượng xe cơ giới nhập khẩu", "Imported motor vehicle quality inspection certificate", required=True),
            _doc("energy_label", "Nhãn năng lượng xe", "Vehicle energy label", required=False, note_vi="Theo quy định dán nhãn năng lượng", note_en="Per energy labelling rules"),
        ),
    },
]


def normalize_hs_code(raw: str) -> str:
    digits = re.sub(r"[^0-9]", "", raw or "")
    if len(digits) == 8:
        return f"{digits[:4]}.{digits[4:6]}.{digits[6:]}"
    if len(digits) == 6:
        return f"{digits[:4]}.{digits[4:]}"
    return digits


def is_valid_hs_code(raw: str) -> bool:
    digits = re.sub(r"[^0-9]", "", raw or "")
    if len(digits) not in (6, 8):
        return False
    # không cho ký tự lạ ngoài chữ số, dấu chấm, khoảng trắng, gạch nối
    return bool(re.fullmatch(r"[0-9.\s-]+", (raw or "").strip()))


def _document_list(raw) -> list[dict]:
    if raw is None or raw == "":
        return _docs()
    if isinstance(raw, str):
        text = raw.strip()
        if not text:
            return _docs()
        try:
            raw = json.loads(text)
        except Exception:  # noqa: BLE001
            return [_doc(name, name, name, required=False) for name in (x.strip() for x in text.split(";") if x.strip())] or _docs()
    if not isinstance(raw, list):
        return _docs()
    docs: list[dict] = []
    for item in raw:
        if isinstance(item, str):
            docs.append(_doc(item, item, item, required=False))
        elif isinstance(item, dict):
            name_vi = str(item.get("name_vi") or item.get("name") or item.get("code") or "").strip()
            name_en = str(item.get("name_en") or item.get("name") or item.get("code") or "").strip()
            docs.append(
                _doc(
                    str(item.get("code") or name_vi),
                    name_vi,
                    name_en,
                    required=bool(item.get("required", False)),
                    note_vi=str(item.get("note_vi") or ""),
                    note_en=str(item.get("note_en") or ""),
                )
            )
    return docs or _docs()


def _rate_value(value) -> float | None:
    if value is None:
        return None
    text = str(value).strip().replace(",", ".")
    if not text:
        return None
    if text == "*":
        return None
    nums = re.findall(r"\d+(?:\.\d+)?", text)
    if not nums:
        return None
    try:
        return float(nums[0])
    except ValueError:
        return None


def normalize_import_entry(row: dict) -> dict | None:
    """Chuẩn hoá 1 dòng ECUS/CSV/JSON thành entry catalog; trả None nếu mã HS không hợp lệ."""
    if not isinstance(row, dict):
        return None
    code = normalize_hs_code(str(row.get("code") or row.get("hs_code") or row.get("hsCode") or row.get("ma_hs") or ""))
    if not is_valid_hs_code(code):
        return None
    description_vi = str(row.get("description_vi") or row.get("descriptionVi") or row.get("description") or "").strip()
    description_en = str(row.get("description_en") or row.get("descriptionEn") or "").strip()
    if not description_vi and not description_en:
        return None
    entry = {
        "code": code,
        "description_vi": description_vi,
        "description_en": description_en,
        "policy_vi": str(row.get("policy_vi") or row.get("policyVi") or "").strip(),
        "policy_en": str(row.get("policy_en") or row.get("policyEn") or "").strip(),
        "notes_vi": str(row.get("notes_vi") or row.get("notesVi") or "").strip(),
        "notes_en": str(row.get("notes_en") or row.get("notesEn") or "").strip(),
        "documents": _document_list(row.get("documents")),
        "source": str(row.get("source") or "ECUS import").strip(),
        "source_url": str(row.get("source_url") or SOURCE_URL).strip(),
    }
    # Trường thuế từ ECUS (MFN/VAT/ACFTA/ATIGA/RCEP/TTĐB) — giữ nếu file có.
    for key in ("mfn", "vat", "acfta", "atiga", "rcep", "excise"):
        value = _rate_value(row.get(key))
        if value is not None:
            entry[key] = value
    unit = str(row.get("unit") or row.get("unit_vi") or "").strip()
    if unit:
        entry["unit"] = unit
    return entry


def _extra_entries() -> list[dict]:
    path = Path(settings.ecus_hs_path)
    if not path.is_file():
        return []
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        rows = raw.get("entries", []) if isinstance(raw, dict) else raw
        if not isinstance(rows, list):
            return []
        return [e for e in (normalize_import_entry(r) for r in rows) if e]
    except Exception:  # noqa: BLE001
        return []


def _all_entries() -> list[dict]:
    merged: dict[str, dict] = {e["code"]: dict(e) for e in _CATALOG}
    for entry in _extra_entries():
        merged[entry["code"]] = entry
    return list(merged.values())


def _by_code() -> dict[str, dict]:
    return {e["code"]: e for e in _all_entries()}


def _with_meta(entry: dict) -> dict:
    out = dict(entry)
    out.setdefault("found", True)
    out.setdefault("source", SOURCE_VI)
    out.setdefault("source_url", SOURCE_URL)
    return out


def list_entries() -> list[dict]:
    return [_with_meta(e) for e in sorted(_all_entries(), key=lambda x: x["code"])]


def _generic(code: str) -> dict:
    return {
        "code": code,
        "found": False,
        "description_vi": "",
        "description_en": "",
        "policy_vi": (
            "Chưa có dữ liệu chi tiết cho mã HS này trong danh mục mẫu của TunForwarder. "
            "Cần tra cứu Biểu thuế XNK (ECUS) hoặc văn bản pháp luật hiện hành để xác định mô tả hàng hoá, "
            "chính sách mặt hàng và giấy phép/chứng từ chuyên ngành."
        ),
        "policy_en": (
            "No detailed data for this HS code in TunForwarder's sample catalogue. "
            "Look up the Import-Export Tariff (ECUS) or current regulations to determine goods description, "
            "policy measures and specialised licences/documents."
        ),
        "notes_vi": "Danh mục chứng từ dưới đây chỉ là bộ cơ bản — bổ sung chứng từ chuyên ngành theo chính sách thực tế của mã HS.",
        "notes_en": "The document list below is the basic set — add specialised documents required by the actual policy for this HS code.",
        "documents": _docs(),
        "source": SOURCE_VI,
        "source_url": SOURCE_URL,
    }


def lookup(raw_code: str) -> dict:
    norm = normalize_hs_code(raw_code)
    catalog = _by_code()
    if norm in catalog:
        return _with_meta(catalog[norm])
    digits = re.sub(r"[^0-9]", "", raw_code or "")
    # Cho phép tra 6 số nếu khớp duy nhất một mã 8 số trong danh mục
    if len(digits) == 6:
        matches = [e for code, e in catalog.items() if code.replace(".", "").startswith(digits)]
        if len(matches) == 1:
            return _with_meta(matches[0])
    return _generic(norm)


def _parse_ecus_rows(filename: str, data: bytes) -> list[dict]:
    ext = Path(filename or "").suffix.lower()
    if ext == ".json":
        payload = json.loads(data.decode("utf-8-sig"))
        if isinstance(payload, dict):
            payload = payload.get("entries") or payload.get("items") or payload.get("records") or payload.get("hsCodes") or []
        if not isinstance(payload, list):
            raise ValueError("File JSON phải là mảng entry hoặc object có entries/items/records.")
        return payload
    if ext in (".csv", ".tsv"):
        text = data.decode("utf-8-sig")
        delimiter = "\t" if ext == ".tsv" else ","
        return list(csv.DictReader(io.StringIO(text), delimiter=delimiter))
    if ext in (".xlsx", ".xlsm"):
        try:
            from openpyxl import load_workbook
        except Exception as exc:  # noqa: BLE001
            raise ValueError("Cần cài openpyxl để nhập ECUS XLSX (hoặc xuất CSV/JSON).") from exc
        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        try:
            # Bản ECUS chính thức có sheet BT2026, header dòng 3, dữ liệu từ dòng 8.
            if "BT2026" in wb.sheetnames:
                ws = wb["BT2026"]
                out_ecus: list[dict] = []
                for values in ws.iter_rows(min_row=8, values_only=True):
                    if not values or len(values) < 8:
                        continue
                    code = values[5] if len(values) > 5 else None
                    desc_vi = values[6] if len(values) > 6 else None
                    desc_en = values[7] if len(values) > 7 else None
                    if code is None or not str(code).strip():
                        continue
                    if not re.fullmatch(r"\d{8}", re.sub(r"[^0-9]", "", str(code))):
                        continue
                    if not desc_vi and not desc_en:
                        continue
                    def col(idx: int):
                        return values[idx] if len(values) > idx else None
                    out_ecus.append({
                        "code": str(code).strip(),
                        "description_vi": str(desc_vi or "").strip(),
                        "description_en": str(desc_en or "").strip(),
                        "unit": str(col(8) or "").strip(),
                        "nktt": col(10), "mfn": col(13), "vat": col(16), "acfta": col(19), "atiga": col(22),
                        "rcep": col(70), "excise": col(81), "policy_vi": str(col(99) or "").strip(),
                        "source": "ECUS Biểu thuế XNK 2026", "source_url": SOURCE_URL,
                    })
                if out_ecus:
                    return out_ecus
            sheet = wb.active
            rows = list(sheet.iter_rows(values_only=True))
        finally:
            wb.close()
        if len(rows) < 2:
            raise ValueError("Sheet XLSX trống hoặc thiếu dòng tiêu đề.")
        headers = [str(h).strip() if h is not None else "" for h in rows[0]]
        out: list[dict] = []
        for values in rows[1:]:
            if values is None or all(v is None or str(v).strip() == "" for v in values):
                continue
            out.append({headers[i]: values[i] for i in range(min(len(headers), len(values))) if headers[i]})
        return out
    raise ValueError("Chỉ hỗ trợ .csv, .tsv, .json, .xlsx (ECUS export).")


def ingest_ecus_bytes(filename: str, data: bytes) -> dict:
    raw_rows = _parse_ecus_rows(filename, data)
    entries = [e for e in (normalize_import_entry(r) for r in raw_rows) if e]
    if not entries:
        raise ValueError("Không tìm thấy mã HS hợp lệ (cần code + description_vi/description_en).")
    path = Path(settings.ecus_hs_path)
    existing = {e["code"]: e for e in _extra_entries()}
    created = updated = 0
    for entry in entries:
        if entry["code"] in existing:
            updated += 1
        else:
            created += 1
        existing[entry["code"]] = entry
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(list(existing.values()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {
        "imported": created,
        "updated": updated,
        "total": len(existing),
        "received": len(raw_rows),
        "invalid": len(raw_rows) - len(entries),
        "file": str(path),
    }


def ingest_ecus_file(path: str | Path) -> dict:
    p = Path(path)
    return ingest_ecus_bytes(p.name, p.read_bytes())
