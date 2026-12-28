// Mock RAG cho chế độ VITE_USE_MOCK=true — đồng bộ kho tri thức từ backend/app/rag.py + knowledge/.
// Trích xuất (extractive) bằng BM25-lite + boost mã HS, không cần LLM/embedding.
import type { RagAnswer, RagCitation } from "../api/types";
import { MOCK_HS_CATALOG } from "./hsCatalog";

interface MockRagDoc {
  id: string;
  kind: "hs" | "policy";
  code?: string | null;
  title: string;
  source: string;
  text: string;
}

const DOCS: MockRagDoc[] = [
  {
    "id": "hs-2402.20.00",
    "kind": "hs",
    "code": "2402.20.00",
    "title": "HS 2402.20.00 — Thuốc lá điếu có chứa thuốc lá",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 2402.20.00\nDescription (VI): Thuốc lá điếu có chứa thuốc lá\nDescription (EN): Cigarettes containing tobacco\nPolicy (VI): Mặt hàng hạn chế kinh doanh/nhập khẩu — cần giấy phép nhập khẩu thuốc lá do cơ quan có thẩm quyền cấp.\nPolicy (EN): Restricted/conditional business and import item — an import licence for cigarettes from the competent authority is required.\nNotes (VI): Kiểm tra kỹ điều kiện kinh doanh, giấy phép nhập khẩu và quy định tiêu thụ đặc biệt trước khi giao dịch.\nNotes (EN): Verify business eligibility, import licence and excise rules before trading.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Giấy phép nhập khẩu thuốc lá / Cigarette import licence (bắt buộc / required — Do cơ quan có thẩm quyền cấp / Issued by competent authority)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-3004.90.00",
    "kind": "hs",
    "code": "3004.90.00",
    "title": "HS 3004.90.00 — Thuốc thành phẩm khác, đóng gói để bán lẻ",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 3004.90.00\nDescription (VI): Thuốc thành phẩm khác, đóng gói để bán lẻ\nDescription (EN): Other medicaments consisting of mixed products, in retail packaging\nPolicy (VI): Quản lý chuyên ngành Y tế — cần giấy chứng nhận đăng ký lưu hành thuốc/hồ sơ đăng ký theo quy định.\nPolicy (EN): Under Ministry of Health specialised management — a drug marketing authorisation/registration dossier is required.\nNotes (VI): Kiểm tra số đăng ký lưu hành, hạn dùng, điều kiện bảo quản; C/O cho ưu đãi thuế.\nNotes (EN): Check marketing authorisation number, expiry and storage conditions; C/O for preferential duty.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Giấy chứng nhận đăng ký lưu hành thuốc / hồ sơ đăng ký / Drug marketing authorisation / registration dossier (bắt buộc / required)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-4407.10.00",
    "kind": "hs",
    "code": "4407.10.00",
    "title": "HS 4407.10.00 — Gỗ xẻ từ cây lá kim (đã cưa/chẻ theo chiều dọc, dày > 6 mm)",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 4407.10.00\nDescription (VI): Gỗ xẻ từ cây lá kim (đã cưa/chẻ theo chiều dọc, dày > 6 mm)\nDescription (EN): Coniferous wood sawn or chipped lengthwise, thickness > 6 mm\nPolicy (VI): Quản lý nguồn gỗ hợp pháp; gỗ tròn xuất khẩu bị hạn chế/chịu quản lý theo quy định — cần hồ sơ nguồn gốc gỗ và văn bản theo quy định xuất khẩu gỗ.\nPolicy (EN): Legal timber-origin management; export of logs is restricted/regulated — wood-origin documentation and required timber-export documents are needed.\nNotes (VI): Kiểm tra kỹ chủng loại gỗ, nguồn gốc và quy định xuất khẩu hiện hành trước khi ký hợp đồng.\nNotes (EN): Verify wood species, origin and current export rules before signing the contract.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Hồ sơ chứng minh nguồn gốc gỗ hợp pháp / Legal wood-origin documentation (bắt buộc / required)\n- Văn bản/giấy phép theo quy định xuất khẩu gỗ (nếu thuộc diện) / Timber export permit/document (if applicable) (khi cần / conditional — Khi thuộc diện quản lý theo quy định / When subject to export regulation)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-5208.12.00",
    "kind": "hs",
    "code": "5208.12.00",
    "title": "HS 5208.12.00 — Vải dệt thoi từ bông, chưa tẩy trắng, dệt trơn (plain weave), trọng lượng > 100 g/m² (nhóm 5208: ≤ 200 g/m²)",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 5208.12.00\nDescription (VI): Vải dệt thoi từ bông, chưa tẩy trắng, dệt trơn (plain weave), trọng lượng > 100 g/m² (nhóm 5208: ≤ 200 g/m²)\nDescription (EN): Woven fabrics of cotton, unbleached, plain weave, weighing more than 100 g/m² (heading 5208: ≤ 200 g/m²)\nPolicy (VI): Hàng thông thường — không cần giấy phép xuất/nhập khẩu; C/O cần cho ưu đãi thuế.\nPolicy (EN): Regular goods — no export/import licence required; C/O is required for preferential duty.\nNotes (VI): Kiểm tra mô tả kỹ thuật (chưa tẩy trắng, dệt trơn, trọng lượng > 100 g/m²) khớp hợp đồng; kết quả thử nghiệm chất lượng nếu khách yêu cầu.\nNotes (EN): Ensure technical specs (unbleached, plain weave, weight > 100 g/m²) match the contract; quality test report if requested by buyer.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Kết quả thử nghiệm chất lượng hàng dệt may / Textile quality test report (khi cần / conditional — Nếu khách hàng yêu cầu / If requested by buyer)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-6109.10.00",
    "kind": "hs",
    "code": "6109.10.00",
    "title": "HS 6109.10.00 — Áo phông (T-shirt), áo may-ô và áo ba lỗ bằng bông",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 6109.10.00\nDescription (VI): Áo phông (T-shirt), áo may-ô và áo ba lỗ bằng bông\nDescription (EN): T-shirts, singlets and other vests of cotton\nPolicy (VI): Hàng thông thường — không cần giấy phép xuất/nhập khẩu; C/O cho ưu đãi thuế.\nPolicy (EN): Regular goods — no export/import licence required; C/O for preferential duty.\nNotes (VI): Kiểm tra nhãn thành phần/xuất xứ và quy tắc xuất xứ ưu đãi.\nNotes (EN): Check composition/origin labels and preferential rules of origin.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-6201.92.00",
    "kind": "hs",
    "code": "6201.92.00",
    "title": "HS 6201.92.00 — Áo khoác nam giới, bằng bông (áo jacket / áo dạ cotton)",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 6201.92.00\nDescription (VI): Áo khoác nam giới, bằng bông (áo jacket / áo dạ cotton)\nDescription (EN): Men's or boys' overcoats, car coats, capes, cloaks, anoraks and similar articles of cotton\nPolicy (VI): Hàng thông thường — không cần giấy phép xuất/nhập khẩu. Hưởng thuế suất ưu đãi cần C/O hợp lệ theo quy tắc xuất xứ FTA.\nPolicy (EN): Regular goods — no export/import licence required. Preferential duty requires a valid C/O under FTA rules of origin.\nNotes (VI): Kiểm tra nhãn hàng hoá (thành phần, xuất xứ), quy tắc xuất xứ ưu đãi; có thể cần kết quả thử nghiệm nếu khách yêu cầu.\nNotes (EN): Check product labels (composition, origin) and preferential rules of origin; test reports may be requested by the buyer.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Kết quả thử nghiệm chất lượng hàng dệt may / Textile quality test report (khi cần / conditional — Nếu khách hàng yêu cầu (formaldehyde, AZO…) / If requested by buyer (formaldehyde, AZO tests, etc.))\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-8471.30.00",
    "kind": "hs",
    "code": "8471.30.00",
    "title": "HS 8471.30.00 — Máy tính xách tay (laptop) và máy tính di động trọng lượng ≤ 10 kg",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 8471.30.00\nDescription (VI): Máy tính xách tay (laptop) và máy tính di động trọng lượng ≤ 10 kg\nDescription (EN): Portable automatic data processing machines (laptops), weight ≤ 10 kg\nPolicy (VI): Hàng thông thường — không cần giấy phép xuất/nhập khẩu; kiểm tra chất lượng/tiêu chuẩn kỹ thuật nếu hợp đồng yêu cầu; C/O cho ưu đãi thuế.\nPolicy (EN): Regular goods — no export/import licence required; quality/technical standard checks if required by contract; C/O for preferential duty.\nNotes (VI): Kiểm tra cấu hình, xuất xứ và nhãn năng lượng/điện từ nếu có yêu cầu.\nNotes (EN): Check configuration, origin and energy/EMC labels if required.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Chứng nhận chất lượng / kiểm tra thiết bị điện tử / Electronics quality/compliance certificate (khi cần / conditional — Nếu hợp đồng yêu cầu / If required by contract)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-8544.42.00",
    "kind": "hs",
    "code": "8544.42.00",
    "title": "HS 8544.42.00 — Dây điện có đầu nối, dùng cho điện áp ≤ 1.000 V (cáp kết nối / linh kiện điện tử)",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 8544.42.00\nDescription (VI): Dây điện có đầu nối, dùng cho điện áp ≤ 1.000 V (cáp kết nối / linh kiện điện tử)\nDescription (EN): Electric conductors, fitted with connectors, for a voltage not exceeding 1,000 V\nPolicy (VI): Hàng thông thường — không cần giấy phép xuất/nhập khẩu. Linh kiện điện tử có thể cần kiểm tra chất lượng nếu hợp đồng/khách hàng yêu cầu; C/O cần cho ưu đãi thuế.\nPolicy (EN): Regular goods — no export/import licence required. Electronic components may need quality testing if required by contract/buyer; C/O is required for preferential duty.\nNotes (VI): Kiểm tra nhãn, thông số kỹ thuật và tiêu chuẩn an toàn điện theo yêu cầu hợp đồng.\nNotes (EN): Check labels, technical specs and electrical-safety standards per contract requirements.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Chứng nhận chất lượng / chỉ tiêu kỹ thuật / Quality certificate / technical datasheet (khi cần / conditional — Khi hợp đồng hoặc bên mua yêu cầu / When required by contract or buyer)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-8703.23.00",
    "kind": "hs",
    "code": "8703.23.00",
    "title": "HS 8703.23.00 — Xe ô tô chở người, dung tích xi-lanh 1.500–3.000 cm³",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 8703.23.00\nDescription (VI): Xe ô tô chở người, dung tích xi-lanh 1.500–3.000 cm³\nDescription (EN): Motor cars with petrol engine capacity 1,500–3,000 cc\nPolicy (VI): Quản lý chuyên ngành Giao thông vận tải — cần giấy chứng nhận kiểm tra chất lượng xe cơ giới nhập khẩu, nhãn năng lượng; chịu thuế tiêu thụ đặc biệt (nếu NK).\nPolicy (EN): Under Ministry of Transport specialised management — imported vehicle quality inspection certificate and energy label required; subject to excise tax (imports).\nNotes (VI): Kiểm tra tiêu chuẩn khí thải, nhãn năng lượng và giấy chứng nhận kiểm tra chất lượng trước khi thông quan.\nNotes (EN): Verify emission standards, energy label and quality inspection certificate before clearance.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Giấy chứng nhận kiểm tra chất lượng xe cơ giới nhập khẩu / Imported motor vehicle quality inspection certificate (bắt buộc / required)\n- Nhãn năng lượng xe / Vehicle energy label (khi cần / conditional — Theo quy định dán nhãn năng lượng / Per energy labelling rules)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-8708.99.00",
    "kind": "hs",
    "code": "8708.99.00",
    "title": "HS 8708.99.00 — Bộ phận khác của xe ô tô (chi tiết, linh kiện khác)",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 8708.99.00\nDescription (VI): Bộ phận khác của xe ô tô (chi tiết, linh kiện khác)\nDescription (EN): Other parts and accessories of motor vehicles\nPolicy (VI): Hàng thông thường; linh kiện ô tô có thể thuộc diện kiểm tra chất lượng / chứng nhận hợp quy theo quy định chuyên ngành.\nPolicy (EN): Regular goods; automotive parts may be subject to quality inspection/conformity certification under specialised regulations.\nNotes (VI): Đối chiếu danh mục kiểm tra chất lượng linh kiện ô tô theo quy định hiện hành; C/O cho ưu đãi thuế.\nNotes (EN): Check the current list of automotive parts subject to quality inspection; C/O for preferential duty.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Giấy chứng nhận chất lượng / kiểm tra linh kiện ô tô / Automotive parts quality/conformity certificate (khi cần / conditional — Khi thuộc diện hoặc hợp đồng yêu cầu / When subject to inspection or required by contract)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-9403.60.00",
    "kind": "hs",
    "code": "9403.60.00",
    "title": "HS 9403.60.00 — Đồ nội thất bằng gỗ khác (bàn, tủ, kệ, giường…)",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 9403.60.00\nDescription (VI): Đồ nội thất bằng gỗ khác (bàn, tủ, kệ, giường…)\nDescription (EN): Other wooden furniture (tables, cabinets, shelves, beds, etc.)\nPolicy (VI): Hàng thông thường nhưng sản phẩm gỗ phải có hồ sơ chứng minh nguồn gốc gỗ hợp pháp theo quy định hiện hành về quản lý nguồn gỗ; C/O cần cho ưu đãi thuế.\nPolicy (EN): Regular goods, but wooden products must have documentation proving legal wood origin under current timber-origin regulations; C/O is required for preferential duty.\nNotes (VI): Chuẩn bị hồ sơ nguồn gốc gỗ (bản kê, hoá đơn/chứng từ nguồn gỗ) trước khi làm thủ tục hải quan.\nNotes (EN): Prepare wood-origin documentation (wood statement, invoices/source documents) before customs clearance.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Hồ sơ chứng minh nguồn gốc gỗ hợp pháp / Legal wood-origin documentation (bắt buộc / required — Bản kê/hoá đơn/chứng từ chứng minh nguồn gỗ theo quy định / Wood statement/invoices proving timber source as required)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "hs-9503.00.00",
    "kind": "hs",
    "code": "9503.00.00",
    "title": "HS 9503.00.00 — Đồ chơi trẻ em các loại (búp bê, mô hình, trò chơi, xe đạp trẻ em…)",
    "source": "hs_catalog.py · https://help.ecus.net.vn/BieuThueXNK/index.htm",
    "text": "HS code: 9503.00.00\nDescription (VI): Đồ chơi trẻ em các loại (búp bê, mô hình, trò chơi, xe đạp trẻ em…)\nDescription (EN): Tricycles, scooters, dolls, puzzles and other toys for children\nPolicy (VI): Đồ chơi trẻ em thuộc danh mục kiểm tra chất lượng khi nhập khẩu (QCVN hiện hành) — cần chứng nhận hợp quy/đăng ký kiểm tra chất lượng.\nPolicy (EN): Children's toys are subject to import quality inspection (current QCVN) — conformity certification/quality inspection registration required.\nNotes (VI): Kiểm tra hợp quy theo QCVN hiện hành; nhãn hàng hoá đầy đủ; C/O cho ưu đãi thuế.\nNotes (EN): Check conformity with current QCVN; full product labelling; C/O for preferential duty.\nDocuments:\n- Hoá đơn thương mại / Commercial Invoice (bắt buộc / required)\n- Danh sách đóng gói (Packing List) / Packing List (bắt buộc / required)\n- Vận đơn (B/L hoặc AWB) / Bill of Lading / Air Waybill (bắt buộc / required)\n- Tờ khai hải quan xuất/nhập khẩu / Customs declaration (bắt buộc / required)\n- Giấy chứng nhận xuất xứ (C/O) / Certificate of Origin (C/O) (khi cần / conditional — Bắt buộc nếu hưởng thuế suất ưu đãi theo FTA / Required only for preferential duty under an FTA)\n- Giấy chứng nhận hợp quy / đăng ký kiểm tra chất lượng đồ chơi trẻ em / Conformity certificate / quality inspection registration (toys) (bắt buộc / required — Theo QCVN hiện hành khi nhập khẩu / Per current QCVN for imports)\nSource: Tham khảo Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn); chính sách & chứng từ theo quy định hiện hành, cần đối chiếu trước khi khai hải quan. (https://help.ecus.net.vn/BieuThueXNK/index.htm)"
  },
  {
    "id": "chinh-sach-nhom-hang-0-0",
    "kind": "policy",
    "code": null,
    "title": "Chính sách mặt hàng và chứng từ theo nhóm hàng (tham khảo)",
    "source": "knowledge/chinh-sach-nhom-hang.md",
    "text": "Tài liệu nội bộ TunForwarder (POC RAG) — tóm tắt chính sách tham khảo theo nhóm hàng. Không thay thế văn bản pháp luật hiện hành; cần đối chiếu Biểu thuế XNK 2026 (ECUS) và quy định chuyên ngành."
  },
  {
    "id": "chinh-sach-nhom-hang-1-0",
    "kind": "policy",
    "code": null,
    "title": "Nhóm gỗ và sản phẩm gỗ (HS 4407, 9403.60.00)",
    "source": "knowledge/chinh-sach-nhom-hang.md",
    "text": "Sản phẩm gỗ (nội thất gỗ 9403.60.00, gỗ xẻ 4407.10.00) phải có **hồ sơ chứng minh nguồn gốc gỗ hợp pháp** theo quy định về quản lý nguồn gỗ. Xuất khẩu gỗ tròn bị hạn chế; cần kiểm tra quy định xuất khẩu gỗ và chuẩn bị bản kê/hóa đơn/chứng từ nguồn gỗ trước khi làm thủ tục hải quan. C/O cần cho ưu đãi thuế."
  },
  {
    "id": "chinh-sach-nhom-hang-2-0",
    "kind": "policy",
    "code": null,
    "title": "Đồ chơi trẻ em (HS 9503.00.00)",
    "source": "knowledge/chinh-sach-nhom-hang.md",
    "text": "Đồ chơi trẻ em thuộc danh mục kiểm tra chất lượng khi nhập khẩu. Doanh nghiệp cần **giấy chứng nhận hợp quy / đăng ký kiểm tra chất lượng** theo QCVN hiện hành, nhãn hàng hoá đầy đủ; C/O cho ưu đãi thuế."
  },
  {
    "id": "chinh-sach-nhom-hang-3-0",
    "kind": "policy",
    "code": null,
    "title": "Thuốc lá điếu (HS 2402.20.00)",
    "source": "knowledge/chinh-sach-nhom-hang.md",
    "text": "Thuốc lá là mặt hàng hạn chế kinh doanh/nhập khẩu — cần **giấy phép nhập khẩu thuốc lá** do cơ quan có thẩm quyền cấp và đáp ứng điều kiện kinh doanh; lưu ý quy định tiêu thụ đặc biệt."
  },
  {
    "id": "chinh-sach-nhom-hang-4-0",
    "kind": "policy",
    "code": null,
    "title": "Thuốc và dược phẩm (HS 3004.90.00)",
    "source": "knowledge/chinh-sach-nhom-hang.md",
    "text": "Thuốc thành phẩm chịu quản lý chuyên ngành Y tế — cần **giấy chứng nhận đăng ký lưu hành thuốc/hồ sơ đăng ký**; kiểm tra số đăng ký, hạn dùng, điều kiện bảo quản."
  },
  {
    "id": "chinh-sach-nhom-hang-5-0",
    "kind": "policy",
    "code": null,
    "title": "Xe ô tô và linh kiện ô tô (HS 8703.23.00, 8708.99.00)",
    "source": "knowledge/chinh-sach-nhom-hang.md",
    "text": "Xe ô tô chở người nhập khẩu chịu quản lý chuyên ngành Giao thông vận tải: cần **giấy chứng nhận kiểm tra chất lượng xe cơ giới nhập khẩu**, nhãn năng lượng và chịu thuế tiêu thụ đặc biệt. Linh kiện ô tô (8708.99.00) có thể thuộc diện kiểm tra chất lượng/chứng nhận hợp quy tuỳ quy định hiện hành."
  },
  {
    "id": "chinh-sach-nhom-hang-6-0",
    "kind": "policy",
    "code": null,
    "title": "Dệt may (HS 6201.92.00, 5208.12.00, 6109.10.00)",
    "source": "knowledge/chinh-sach-nhom-hang.md",
    "text": "Áo khoác nam bằng bông (6201.92.00), vải bông chưa tẩy trắng, dệt trơn, trọng lượng > 100 g/m² (5208.12.00), áo phông bông (6109.10.00) là hàng thông thường — không cần giấy phép xuất/nhập khẩu. Cần C/O cho ưu đãi thuế; kiểm tra nhãn thành phần/xuất xứ; kết quả thử nghiệm chất lượng (formaldehyde, AZO…) nếu khách hàng yêu cầu."
  },
  {
    "id": "chinh-sach-nhom-hang-7-0",
    "kind": "policy",
    "code": null,
    "title": "Linh kiện điện tử và laptop (HS 8544.42.00, 8471.30.00)",
    "source": "knowledge/chinh-sach-nhom-hang.md",
    "text": "Dây điện có đầu nối (8544.42.00) và máy tính xách tay (8471.30.00) là hàng thông thường. Có thể cần chứng nhận chất lượng/chỉ tiêu kỹ thuật hoặc tiêu chuẩn an toàn điện/EMC nếu hợp đồng hoặc bên mua yêu cầu; C/O cho ưu đãi thuế."
  },
  {
    "id": "chung-tu-hai-quan-co-ban-0-0",
    "kind": "policy",
    "code": null,
    "title": "Chứng từ hải quan cơ bản và quy trình kiểm tra trước khi khai",
    "source": "knowledge/chung-tu-hai-quan-co-ban.md",
    "text": "Tài liệu nội bộ TunForwarder (POC RAG) — tham khảo nghiệp vụ xuất nhập khẩu; không thay thế văn bản pháp luật. Luôn đối chiếu Biểu thuế XNK (ECUS) và quy định hiện hành trước khi khai hải quan."
  },
  {
    "id": "chung-tu-hai-quan-co-ban-1-0",
    "kind": "policy",
    "code": null,
    "title": "Bộ chứng từ cơ bản cho hầu hết lô hàng",
    "source": "knowledge/chung-tu-hai-quan-co-ban.md",
    "text": "Hầu hết lô hàng xuất hoặc nhập khẩu đều cần tối thiểu: Hoá đơn thương mại (Commercial Invoice), Danh sách đóng gói (Packing List), Vận đơn (Bill of Lading — đường biển, hoặc Air Waybill — đường hàng không) và Tờ khai hải quan xuất/nhập khẩu do doanh nghiệp hoặc đại lý hải quan khai trên hệ thống VNACCS/ECUS."
  },
  {
    "id": "chung-tu-hai-quan-co-ban-2-0",
    "kind": "policy",
    "code": null,
    "title": "Giấy chứng nhận xuất xứ (C/O) và ưu đãi thuế",
    "source": "knowledge/chung-tu-hai-quan-co-ban.md",
    "text": "C/O (Certificate of Origin) thường là chứng từ **bắt buộc nếu muốn hưởng thuế suất ưu đãi** theo Hiệp định thương mại tự do (FTA). Lô hàng nhập khẩu từ Trung Quốc thường dùng C/O Form E (ACFTA), từ ASEAN dùng Form D, từ Nhật/EU… tuỳ FTA. Nếu không có C/O hợp lệ theo quy tắc xuất xứ, hàng sẽ áp thuế suất MFN/ưu đãi thông thường cao hơn."
  },
  {
    "id": "chung-tu-hai-quan-co-ban-3-0",
    "kind": "policy",
    "code": null,
    "title": "Quy trình kiểm tra chứng từ trước khi khai",
    "source": "knowledge/chung-tu-hai-quan-co-ban.md",
    "text": "1. Đối chiếu mã HS (8 chữ số) với Biểu thuế XNK 2026 (ECUS) để xác định mô tả hàng hoá, chính sách mặt hàng và thuế suất.\n2. Kiểm tra chứng từ cơ bản: người gửi/người nhận, hàng hoá, số kiện, trọng lượng, trị giá, vận đơn, cảng xếp/dỡ khớp nhau giữa Invoice, Packing List và B/L/AWB.\n3. Xác định chứng từ chuyên ngành theo chính sách mã HS: hồ sơ nguồn gốc gỗ, giấy phép nhập khẩu, giấy đăng ký lưu hành thuốc, chứng nhận hợp quy, kiểm tra chất lượng xe…\n4. Kiểm tra thời hạn C/O, thuế suất, trị giá tính thuế; rà soát phụ phí cảng/biển (THC, CIC, DEM/DET) trước khi thanh toán.\n5. Người có chuyên môn (chứng từ/hải quan) xác nhận trước khi truyền tờ khai; lưu hồ sơ và audit log."
  },
  {
    "id": "chung-tu-hai-quan-co-ban-4-0",
    "kind": "policy",
    "code": null,
    "title": "Lưu ý về nguồn dữ liệu và trách nhiệm",
    "source": "knowledge/chung-tu-hai-quan-co-ban.md",
    "text": "Biểu thuế XNK 2026 trên help.ecus.net.vn là công cụ tra cứu tham khảo (trang tĩnh, không có API công khai). Danh mục mã HS trong TunForwarder hiện là danh mục mẫu 12 mã. Kết quả tra cứu/tra lời RAG chỉ mang tính hỗ trợ; cán bộ hải quan/chuyên gia chứng từ phải kiểm tra và chịu trách nhiệm cuối cùng trước khi khai."
  },
  {
    "id": "customs-documents-english-0-0",
    "kind": "policy",
    "code": null,
    "title": "Customs documents and goods policy — English reference",
    "source": "knowledge/customs-documents-english.md",
    "text": "Internal TunForwarder POC knowledge document. For reference only — not a substitute for current Vietnamese customs regulations; always verify against the ECUS 2026 Import-Export Tariff and competent authority rules before declaration."
  },
  {
    "id": "customs-documents-english-1-0",
    "kind": "policy",
    "code": null,
    "title": "Base documents for most import/export shipments",
    "source": "knowledge/customs-documents-english.md",
    "text": "Most shipments require at minimum: Commercial Invoice, Packing List, Bill of Lading (sea) or Air Waybill (air), and the customs declaration filed through VNACCS/ECUS."
  },
  {
    "id": "customs-documents-english-2-0",
    "kind": "policy",
    "code": null,
    "title": "Certificate of Origin (C/O) and preferential duty",
    "source": "knowledge/customs-documents-english.md",
    "text": "A Certificate of Origin (C/O) is **required only when claiming preferential duty** under a Free Trade Agreement (FTA) — for example Form E for ACFTA (China), Form D for ASEAN. Without a valid C/O the shipment is subject to MFN/normal duty rates."
  },
  {
    "id": "customs-documents-english-3-0",
    "kind": "policy",
    "code": null,
    "title": "Specialised documents by product group",
    "source": "knowledge/customs-documents-english.md",
    "text": "- Wood products / wooden furniture (HS 9403.60.00, 4407.10.00): legal wood-origin documentation (wood statement/invoices proving timber source); check timber export regulations for logs/sawn wood.\n- Children's toys (HS 9503.00.00): conformity certificate / quality inspection registration under current QCVN and full product labelling.\n- Cigarettes (HS 2402.20.00): cigarette import licence from the competent authority (restricted/conditional business item).\n- Medicaments (HS 3004.90.00): drug marketing authorisation / registration dossier under Ministry of Health rules.\n- Motor cars (HS 8703.23.00): imported motor vehicle quality inspection certificate and energy label; subject to excise tax. Automotive parts (HS 8708.99.00) may be subject to quality inspection/conformity certification."
  },
  {
    "id": "customs-documents-english-3-1",
    "kind": "policy",
    "code": null,
    "title": "Specialised documents by product group",
    "source": "knowledge/customs-documents-english.md",
    "text": "s (HS 8708.99.00) may be subject to quality inspection/conformity certification.\n- Textiles and garments (HS 6201.92.00, 5208.12.00, 6109.10.00): regular goods — no import/export licence; C/O for preferential duty; check composition/origin labels and test reports if requested by the buyer.\n- Electronic components and laptops (HS 8544.42.00, 8471.30.00): regular goods — no licence; quality/technical or electrical-safety certificates may be requested by contract; C/O for preferential duty."
  },
  {
    "id": "customs-documents-english-4-0",
    "kind": "policy",
    "code": null,
    "title": "Pre-declaration checklist",
    "source": "knowledge/customs-documents-english.md",
    "text": "1. Verify the 8-digit HS code and goods policy against the ECUS 2026 tariff.\n2. Cross-check Invoice, Packing List and B/L/AWB for consignee, goods, cartons, weight, value and ports.\n3. Collect specialised documents required by the HS policy.\n4. Check C/O validity, duty rates and customs value; review local charges (THC, CIC, DEM/DET).\n5. Have a customs/documentation specialist review and confirm before filing; keep audit trail."
  }
];

const STOPWORDS = new Set([
  "la", "cua", "va", "gi", "nao", "nhung", "mot", "cac", "duoc", "khong", "hay", "thi",
  "khi", "ve", "voi", "trong", "the", "and", "or", "of", "to", "in", "on", "for",
  "a", "an", "is", "are", "what", "which", "how", "need", "needed", "can", "with", "do", "does",
]);

export function tokenizeRag(text: string): string[] {
  const folded = (text || "").toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return (folded.match(/[a-z0-9]+/g) || []).filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function searchRag(question: string, topK: number): { score: number; doc: MockRagDoc }[] {
  const qTokens = tokenizeRag(question);
  if (qTokens.length === 0) return [];
  const entries = DOCS.map((doc) => {
    const toks = tokenizeRag(`${doc.title} ${doc.text}`);
    const tf: Record<string, number> = {};
    for (const t of toks) tf[t] = (tf[t] || 0) + 1;
    return { doc, tf, len: Math.max(1, toks.length) };
  });
  const df: Record<string, number> = {};
  for (const e of entries) for (const t of Object.keys(e.tf)) df[t] = (df[t] || 0) + 1;
  const n = entries.length;
  const avgdl = entries.reduce((a, e) => a + e.len, 0) / Math.max(1, n);
  const queryLower = question.toLowerCase();
  const queryDigits = queryLower.replace(/\D/g, "");
  const scored: { score: number; doc: MockRagDoc }[] = [];
  for (const e of entries) {
    let score = 0;
    for (const t of qTokens) {
      const f = e.tf[t];
      if (!f) continue;
      const idf = Math.log(1 + (n - (df[t] || 0) + 0.5) / ((df[t] || 0) + 0.5));
      const denom = f + 1.5 * (1 - 0.75 + (0.75 * e.len) / avgdl);
      score += (idf * (f * 2.5)) / denom;
    }
    if (e.doc.code) {
      const codeDigits = e.doc.code.replace(/\./g, "");
      if (queryDigits.includes(codeDigits) || queryLower.includes(e.doc.code)) score += 12;
    }
    if (score > 0) scored.push({ score, doc: e.doc });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.max(1, Math.min(topK, 8)));
}

export function mockRagAsk(question: string, topK = 4, lang: "vi" | "en" = "vi"): RagAnswer {
  const q = question.trim();
  const en = lang === "en";
  const hits = searchRag(q, topK);
  if (hits.length === 0) {
    return {
      question: q,
      answer: en
        ? "No relevant information found in TunForwarder's knowledge base. Try rephrasing, or add documents to backend/knowledge/."
        : "Không tìm thấy thông tin phù hợp trong kho tri thức TunForwarder. Hãy thử diễn đạt lại hoặc bổ sung tài liệu vào backend/knowledge/.",
      citations: [],
      mode: "extractive",
      model: "",
      note: "",
    };
  }
  const citations: RagCitation[] = hits.map((h) => {
    const flat = h.doc.text.replace(/\s+/g, " ");
    return {
      id: h.doc.id,
      kind: h.doc.kind,
      title: h.doc.title,
      source: h.doc.source,
      code: h.doc.code || null,
      score: Math.round(h.score * 1000) / 1000,
      snippet: flat.slice(0, 240) + (flat.length > 240 ? "…" : ""),
    };
  });
  const lines: string[] = [en ? "Based on the most relevant sources in TunForwarder's knowledge base:" : "Dựa trên các nguồn tài liệu liên quan nhất trong kho tri thức TunForwarder:"];
  hits.slice(0, 3).forEach((h, idx) => {
    const i = idx + 1;
    if (h.doc.kind === "hs" && h.doc.code) {
      const entry = MOCK_HS_CATALOG.find((e) => e.code === h.doc.code);
      if (entry) {
        lines.push(`[${i}] HS ${entry.code} — ${en ? entry.descriptionEn : entry.descriptionVi}. ${en ? entry.policyEn : entry.policyVi}`);
        const required = entry.documents.filter((d) => d.required).map((d) => (en ? d.nameEn : d.nameVi));
        const conditional = entry.documents.filter((d) => !d.required).map((d) => (en ? d.nameEn : d.nameVi));
        lines.push(
          en
            ? `Required documents: ${required.join(", ") || "—"}.${conditional.length ? ` Conditional: ${conditional.join(", ")}.` : ""}`
            : `Chứng từ bắt buộc: ${required.join(", ") || "—"}.${conditional.length ? ` Khi cần: ${conditional.join(", ")}.` : ""}`,
        );
        return;
      }
    }
    let snippet = h.doc.text.replace(/\s+/g, " ").trim();
    if (snippet.length > 420) snippet = snippet.slice(0, 420).replace(/\s+\S*$/, "") + "…";
    lines.push(`[${i}] ${h.doc.title}: ${snippet}`);
  });
  lines.push("");
  lines.push(
    en
      ? "Note: extractive answer from TunForwarder's internal POC knowledge base (mock mode) — verify against the ECUS 2026 tariff and current regulations; a customs specialist must review before declaration."
      : "Lưu ý: câu trả lời trích xuất từ kho tri thức nội bộ (POC, mock mode) — cần đối chiếu Biểu thuế XNK (ECUS) và quy định hiện hành; người có chuyên môn kiểm tra trước khi khai hải quan.",
  );
  return {
    question: q,
    answer: lines.join("\n"),
    citations,
    mode: "extractive",
    model: "",
    note: en
      ? "POC RAG (mock): extractive answer from retrieved sources (no LLM configured)."
      : "POC RAG (mock): trả lời trích xuất từ nguồn tìm được (chưa cấu hình LLM).",
  };
}
