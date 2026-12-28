// Danh mục mã HS mẫu cho mock mode — đồng bộ từ backend/app/hs_catalog.py.
// Nguồn tham khảo: Biểu thuế XNK 2026 (ECUS — https://help.ecus.net.vn/BieuThueXNK/index.htm).
import type { HsCodeInfo, HsDocument } from "../api/types";

export const HS_SOURCE_URL = "https://help.ecus.net.vn/BieuThueXNK/index.htm";

const GENERIC_DOCS: HsDocument[] = [
  {
    "code": "commercial_invoice",
    "nameVi": "Hoá đơn thương mại",
    "nameEn": "Commercial Invoice",
    "required": true,
    "noteVi": "",
    "noteEn": ""
  },
  {
    "code": "packing_list",
    "nameVi": "Danh sách đóng gói (Packing List)",
    "nameEn": "Packing List",
    "required": true,
    "noteVi": "",
    "noteEn": ""
  },
  {
    "code": "transport_doc",
    "nameVi": "Vận đơn (B/L hoặc AWB)",
    "nameEn": "Bill of Lading / Air Waybill",
    "required": true,
    "noteVi": "",
    "noteEn": ""
  },
  {
    "code": "customs_declaration",
    "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
    "nameEn": "Customs declaration",
    "required": true,
    "noteVi": "",
    "noteEn": ""
  },
  {
    "code": "certificate_of_origin",
    "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
    "nameEn": "Certificate of Origin (C/O)",
    "required": false,
    "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
    "noteEn": "Required only for preferential duty under an FTA"
  }
];

export const MOCK_HS_CATALOG: HsCodeInfo[] = [
  {
    "code": "2402.20.00",
    "found": true,
    "descriptionVi": "Thuốc lá điếu có chứa thuốc lá",
    "descriptionEn": "Cigarettes containing tobacco",
    "policyVi": "Mặt hàng hạn chế kinh doanh/nhập khẩu — cần giấy phép nhập khẩu thuốc lá do cơ quan có thẩm quyền cấp.",
    "policyEn": "Restricted/conditional business and import item — an import licence for cigarettes from the competent authority is required.",
    "notesVi": "Kiểm tra kỹ điều kiện kinh doanh, giấy phép nhập khẩu và quy định tiêu thụ đặc biệt trước khi giao dịch.",
    "notesEn": "Verify business eligibility, import licence and excise rules before trading.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "import_license",
        "nameVi": "Giấy phép nhập khẩu thuốc lá",
        "nameEn": "Cigarette import licence",
        "required": true,
        "noteVi": "Do cơ quan có thẩm quyền cấp",
        "noteEn": "Issued by competent authority"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "3004.90.00",
    "found": true,
    "descriptionVi": "Thuốc thành phẩm khác, đóng gói để bán lẻ",
    "descriptionEn": "Other medicaments consisting of mixed products, in retail packaging",
    "policyVi": "Quản lý chuyên ngành Y tế — cần giấy chứng nhận đăng ký lưu hành thuốc/hồ sơ đăng ký theo quy định.",
    "policyEn": "Under Ministry of Health specialised management — a drug marketing authorisation/registration dossier is required.",
    "notesVi": "Kiểm tra số đăng ký lưu hành, hạn dùng, điều kiện bảo quản; C/O cho ưu đãi thuế.",
    "notesEn": "Check marketing authorisation number, expiry and storage conditions; C/O for preferential duty.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "marketing_authorization",
        "nameVi": "Giấy chứng nhận đăng ký lưu hành thuốc / hồ sơ đăng ký",
        "nameEn": "Drug marketing authorisation / registration dossier",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "4407.10.00",
    "found": true,
    "descriptionVi": "Gỗ xẻ từ cây lá kim (đã cưa/chẻ theo chiều dọc, dày > 6 mm)",
    "descriptionEn": "Coniferous wood sawn or chipped lengthwise, thickness > 6 mm",
    "policyVi": "Quản lý nguồn gỗ hợp pháp; gỗ tròn xuất khẩu bị hạn chế/chịu quản lý theo quy định — cần hồ sơ nguồn gốc gỗ và văn bản theo quy định xuất khẩu gỗ.",
    "policyEn": "Legal timber-origin management; export of logs is restricted/regulated — wood-origin documentation and required timber-export documents are needed.",
    "notesVi": "Kiểm tra kỹ chủng loại gỗ, nguồn gốc và quy định xuất khẩu hiện hành trước khi ký hợp đồng.",
    "notesEn": "Verify wood species, origin and current export rules before signing the contract.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "wood_origin",
        "nameVi": "Hồ sơ chứng minh nguồn gốc gỗ hợp pháp",
        "nameEn": "Legal wood-origin documentation",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "export_permit",
        "nameVi": "Văn bản/giấy phép theo quy định xuất khẩu gỗ (nếu thuộc diện)",
        "nameEn": "Timber export permit/document (if applicable)",
        "required": false,
        "noteVi": "Khi thuộc diện quản lý theo quy định",
        "noteEn": "When subject to export regulation"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "5208.12.00",
    "found": true,
    "descriptionVi": "Vải dệt thoi từ bông, chưa tẩy trắng, dệt trơn (plain weave), trọng lượng > 100 g/m² (nhóm 5208: ≤ 200 g/m²)",
    "descriptionEn": "Woven fabrics of cotton, unbleached, plain weave, weighing more than 100 g/m² (heading 5208: ≤ 200 g/m²)",
    "policyVi": "Hàng thông thường — không cần giấy phép xuất/nhập khẩu; C/O cần cho ưu đãi thuế.",
    "policyEn": "Regular goods — no export/import licence required; C/O is required for preferential duty.",
    "notesVi": "Kiểm tra mô tả kỹ thuật (chưa tẩy trắng, dệt trơn, trọng lượng > 100 g/m²) khớp hợp đồng; kết quả thử nghiệm chất lượng nếu khách yêu cầu.",
    "notesEn": "Ensure technical specs (unbleached, plain weave, weight > 100 g/m²) match the contract; quality test report if requested by buyer.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "test_report",
        "nameVi": "Kết quả thử nghiệm chất lượng hàng dệt may",
        "nameEn": "Textile quality test report",
        "required": false,
        "noteVi": "Nếu khách hàng yêu cầu",
        "noteEn": "If requested by buyer"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "6109.10.00",
    "found": true,
    "descriptionVi": "Áo phông (T-shirt), áo may-ô và áo ba lỗ bằng bông",
    "descriptionEn": "T-shirts, singlets and other vests of cotton",
    "policyVi": "Hàng thông thường — không cần giấy phép xuất/nhập khẩu; C/O cho ưu đãi thuế.",
    "policyEn": "Regular goods — no export/import licence required; C/O for preferential duty.",
    "notesVi": "Kiểm tra nhãn thành phần/xuất xứ và quy tắc xuất xứ ưu đãi.",
    "notesEn": "Check composition/origin labels and preferential rules of origin.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "6201.92.00",
    "found": true,
    "descriptionVi": "Áo khoác nam giới, bằng bông (áo jacket / áo dạ cotton)",
    "descriptionEn": "Men's or boys' overcoats, car coats, capes, cloaks, anoraks and similar articles of cotton",
    "policyVi": "Hàng thông thường — không cần giấy phép xuất/nhập khẩu. Hưởng thuế suất ưu đãi cần C/O hợp lệ theo quy tắc xuất xứ FTA.",
    "policyEn": "Regular goods — no export/import licence required. Preferential duty requires a valid C/O under FTA rules of origin.",
    "notesVi": "Kiểm tra nhãn hàng hoá (thành phần, xuất xứ), quy tắc xuất xứ ưu đãi; có thể cần kết quả thử nghiệm nếu khách yêu cầu.",
    "notesEn": "Check product labels (composition, origin) and preferential rules of origin; test reports may be requested by the buyer.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "test_report",
        "nameVi": "Kết quả thử nghiệm chất lượng hàng dệt may",
        "nameEn": "Textile quality test report",
        "required": false,
        "noteVi": "Nếu khách hàng yêu cầu (formaldehyde, AZO…)",
        "noteEn": "If requested by buyer (formaldehyde, AZO tests, etc.)"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "8471.30.00",
    "found": true,
    "descriptionVi": "Máy tính xách tay (laptop) và máy tính di động trọng lượng ≤ 10 kg",
    "descriptionEn": "Portable automatic data processing machines (laptops), weight ≤ 10 kg",
    "policyVi": "Hàng thông thường — không cần giấy phép xuất/nhập khẩu; kiểm tra chất lượng/tiêu chuẩn kỹ thuật nếu hợp đồng yêu cầu; C/O cho ưu đãi thuế.",
    "policyEn": "Regular goods — no export/import licence required; quality/technical standard checks if required by contract; C/O for preferential duty.",
    "notesVi": "Kiểm tra cấu hình, xuất xứ và nhãn năng lượng/điện từ nếu có yêu cầu.",
    "notesEn": "Check configuration, origin and energy/EMC labels if required.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "quality_cert",
        "nameVi": "Chứng nhận chất lượng / kiểm tra thiết bị điện tử",
        "nameEn": "Electronics quality/compliance certificate",
        "required": false,
        "noteVi": "Nếu hợp đồng yêu cầu",
        "noteEn": "If required by contract"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "8544.42.00",
    "found": true,
    "descriptionVi": "Dây điện có đầu nối, dùng cho điện áp ≤ 1.000 V (cáp kết nối / linh kiện điện tử)",
    "descriptionEn": "Electric conductors, fitted with connectors, for a voltage not exceeding 1,000 V",
    "policyVi": "Hàng thông thường — không cần giấy phép xuất/nhập khẩu. Linh kiện điện tử có thể cần kiểm tra chất lượng nếu hợp đồng/khách hàng yêu cầu; C/O cần cho ưu đãi thuế.",
    "policyEn": "Regular goods — no export/import licence required. Electronic components may need quality testing if required by contract/buyer; C/O is required for preferential duty.",
    "notesVi": "Kiểm tra nhãn, thông số kỹ thuật và tiêu chuẩn an toàn điện theo yêu cầu hợp đồng.",
    "notesEn": "Check labels, technical specs and electrical-safety standards per contract requirements.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "quality_cert",
        "nameVi": "Chứng nhận chất lượng / chỉ tiêu kỹ thuật",
        "nameEn": "Quality certificate / technical datasheet",
        "required": false,
        "noteVi": "Khi hợp đồng hoặc bên mua yêu cầu",
        "noteEn": "When required by contract or buyer"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "8703.23.00",
    "found": true,
    "descriptionVi": "Xe ô tô chở người, dung tích xi-lanh 1.500–3.000 cm³",
    "descriptionEn": "Motor cars with petrol engine capacity 1,500–3,000 cc",
    "policyVi": "Quản lý chuyên ngành Giao thông vận tải — cần giấy chứng nhận kiểm tra chất lượng xe cơ giới nhập khẩu, nhãn năng lượng; chịu thuế tiêu thụ đặc biệt (nếu NK).",
    "policyEn": "Under Ministry of Transport specialised management — imported vehicle quality inspection certificate and energy label required; subject to excise tax (imports).",
    "notesVi": "Kiểm tra tiêu chuẩn khí thải, nhãn năng lượng và giấy chứng nhận kiểm tra chất lượng trước khi thông quan.",
    "notesEn": "Verify emission standards, energy label and quality inspection certificate before clearance.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "vehicle_quality",
        "nameVi": "Giấy chứng nhận kiểm tra chất lượng xe cơ giới nhập khẩu",
        "nameEn": "Imported motor vehicle quality inspection certificate",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "energy_label",
        "nameVi": "Nhãn năng lượng xe",
        "nameEn": "Vehicle energy label",
        "required": false,
        "noteVi": "Theo quy định dán nhãn năng lượng",
        "noteEn": "Per energy labelling rules"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "8708.99.00",
    "found": true,
    "descriptionVi": "Bộ phận khác của xe ô tô (chi tiết, linh kiện khác)",
    "descriptionEn": "Other parts and accessories of motor vehicles",
    "policyVi": "Hàng thông thường; linh kiện ô tô có thể thuộc diện kiểm tra chất lượng / chứng nhận hợp quy theo quy định chuyên ngành.",
    "policyEn": "Regular goods; automotive parts may be subject to quality inspection/conformity certification under specialised regulations.",
    "notesVi": "Đối chiếu danh mục kiểm tra chất lượng linh kiện ô tô theo quy định hiện hành; C/O cho ưu đãi thuế.",
    "notesEn": "Check the current list of automotive parts subject to quality inspection; C/O for preferential duty.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "quality_cert",
        "nameVi": "Giấy chứng nhận chất lượng / kiểm tra linh kiện ô tô",
        "nameEn": "Automotive parts quality/conformity certificate",
        "required": false,
        "noteVi": "Khi thuộc diện hoặc hợp đồng yêu cầu",
        "noteEn": "When subject to inspection or required by contract"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "9403.60.00",
    "found": true,
    "descriptionVi": "Đồ nội thất bằng gỗ khác (bàn, tủ, kệ, giường…)",
    "descriptionEn": "Other wooden furniture (tables, cabinets, shelves, beds, etc.)",
    "policyVi": "Hàng thông thường nhưng sản phẩm gỗ phải có hồ sơ chứng minh nguồn gốc gỗ hợp pháp theo quy định hiện hành về quản lý nguồn gỗ; C/O cần cho ưu đãi thuế.",
    "policyEn": "Regular goods, but wooden products must have documentation proving legal wood origin under current timber-origin regulations; C/O is required for preferential duty.",
    "notesVi": "Chuẩn bị hồ sơ nguồn gốc gỗ (bản kê, hoá đơn/chứng từ nguồn gỗ) trước khi làm thủ tục hải quan.",
    "notesEn": "Prepare wood-origin documentation (wood statement, invoices/source documents) before customs clearance.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "wood_origin",
        "nameVi": "Hồ sơ chứng minh nguồn gốc gỗ hợp pháp",
        "nameEn": "Legal wood-origin documentation",
        "required": true,
        "noteVi": "Bản kê/hoá đơn/chứng từ chứng minh nguồn gỗ theo quy định",
        "noteEn": "Wood statement/invoices proving timber source as required"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  },
  {
    "code": "9503.00.00",
    "found": true,
    "descriptionVi": "Đồ chơi trẻ em các loại (búp bê, mô hình, trò chơi, xe đạp trẻ em…)",
    "descriptionEn": "Tricycles, scooters, dolls, puzzles and other toys for children",
    "policyVi": "Đồ chơi trẻ em thuộc danh mục kiểm tra chất lượng khi nhập khẩu (QCVN hiện hành) — cần chứng nhận hợp quy/đăng ký kiểm tra chất lượng.",
    "policyEn": "Children's toys are subject to import quality inspection (current QCVN) — conformity certification/quality inspection registration required.",
    "notesVi": "Kiểm tra hợp quy theo QCVN hiện hành; nhãn hàng hoá đầy đủ; C/O cho ưu đãi thuế.",
    "notesEn": "Check conformity with current QCVN; full product labelling; C/O for preferential duty.",
    "documents": [
      {
        "code": "commercial_invoice",
        "nameVi": "Hoá đơn thương mại",
        "nameEn": "Commercial Invoice",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "packing_list",
        "nameVi": "Danh sách đóng gói (Packing List)",
        "nameEn": "Packing List",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "transport_doc",
        "nameVi": "Vận đơn (B/L hoặc AWB)",
        "nameEn": "Bill of Lading / Air Waybill",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "customs_declaration",
        "nameVi": "Tờ khai hải quan xuất/nhập khẩu",
        "nameEn": "Customs declaration",
        "required": true,
        "noteVi": "",
        "noteEn": ""
      },
      {
        "code": "certificate_of_origin",
        "nameVi": "Giấy chứng nhận xuất xứ (C/O)",
        "nameEn": "Certificate of Origin (C/O)",
        "required": false,
        "noteVi": "Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA",
        "noteEn": "Required only for preferential duty under an FTA"
      },
      {
        "code": "conformity",
        "nameVi": "Giấy chứng nhận hợp quy / đăng ký kiểm tra chất lượng đồ chơi trẻ em",
        "nameEn": "Conformity certificate / quality inspection registration (toys)",
        "required": true,
        "noteVi": "Theo QCVN hiện hành khi nhập khẩu",
        "noteEn": "Per current QCVN for imports"
      }
    ],
    "source": "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    "sourceUrl": "https://help.ecus.net.vn/BieuThueXNK/index.htm"
  }
];

export function normalizeHsCode(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.length === 8) return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6)}`;
  if (digits.length === 6) return `${digits.slice(0, 4)}.${digits.slice(4)}`;
  return digits;
}

export function isValidHsCode(raw: string): boolean {
  const trimmed = (raw || "").trim();
  const digits = trimmed.replace(/\D/g, "");
  return (digits.length === 6 || digits.length === 8) && /^[0-9.\s-]+$/.test(trimmed);
}

export function lookupMockHs(raw: string): HsCodeInfo {
  const norm = normalizeHsCode(raw);
  const exact = MOCK_HS_CATALOG.find((e) => e.code === norm);
  if (exact) return exact;
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.length === 6) {
    const matches = MOCK_HS_CATALOG.filter((e) => e.code.replace(/\./g, "").startsWith(digits));
    if (matches.length === 1) return matches[0];
  }
  return {
    code: norm,
    found: false,
    descriptionVi: "",
    descriptionEn: "",
    policyVi:
      "Chưa có dữ liệu chi tiết cho mã HS này trong danh mục mẫu của TunForwarder. Cần tra cứu Biểu thuế XNK (ECUS) hoặc văn bản pháp luật hiện hành để xác định mô tả hàng hoá, chính sách mặt hàng và giấy phép/chứng từ chuyên ngành.",
    policyEn:
      "No detailed data for this HS code in TunForwarder's sample catalogue. Look up the Import-Export Tariff (ECUS) or current regulations to determine goods description, policy measures and specialised licences/documents.",
    notesVi: "Danh mục chứng từ dưới đây chỉ là bộ cơ bản — bổ sung chứng từ chuyên ngành theo chính sách thực tế của mã HS.",
    notesEn: "The document list below is the basic set — add specialised documents required by the actual policy for this HS code.",
    documents: GENERIC_DOCS.map((d) => ({ ...d })),
    source: "Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan.",
    sourceUrl: HS_SOURCE_URL,
  };
}
