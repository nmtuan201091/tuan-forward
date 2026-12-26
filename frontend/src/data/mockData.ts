// Dữ liệu mẫu cho mock API (chuyển thể từ redesigned/data.js).
// Khi nối backend thật, xóa file này khỏi luồng chạy (VITE_USE_MOCK=false).

import type { CutOffDeadline, Operation, QueueShipment } from "../api/types";

export const mockOperations: Operation[] = [
  {
    "id": "ops-export",
    "code": "OPS-EXP-2026",
    "name": "Vận hành Xuất khẩu Biển & Hàng không (Tuyến US / EU)",
    "shortName": "Xuất khẩu US / EU (Sea & Air)",
    "hub": "Cảng Hải Phòng / Cát Lái → Los Angeles / Hamburg",
    "manager": "Phòng Điều phối Xuất khẩu (Export Ops)",
    "activeShipments": 42,
    "plannedShipments": 45,
    "otifRate": 94.2,
    "otifTarget": 96,
    "freightCostM": 4820,
    "demDetRiskM": 86.5,
    "status": "warning",
    "statusLabel": "Cảnh báo Roll tàu & 2 cont sát Cut-off",
    "aiSavedHours": 640,
    "aiSavedMoneyM": 194.5,
    "risks": [
      {
        "id": "LR-01",
        "severity": "high",
        "category": "Roll tàu & Trễ lịch (Delay)",
        "title": "Lô SHP-261201 (2×40'HC đi Mỹ) bị Maersk thông báo dời ETD +48 giờ",
        "detail": "Đã quét email thông báo tàu: tàu Maersk Stralsund tắc cảng Singapore, dời ETD từ 12/12 sang 14/12. Nếu không thông báo sớm sẽ bị phạt trễ slot giao kho Amazon LAX.",
        "impact": "Nguy cơ phạt trễ slot ~1.800 USD | Cần gửi thông báo khách ngay",
        "actionLabel": "Soạn thư báo khách hàng",
        "actionType": "delay_email",
        "timestamp": "10 phút trước"
      },
      {
        "id": "LR-02",
        "severity": "high",
        "category": "Sai lệch Chứng từ XNK",
        "title": "Phát hiện lệch 120 kg & sai mã HS Code trên bộ chứng từ SHP-261204",
        "detail": "Đối soát Invoice, Packing List và Draft B/L tuyến Hamburg phát hiện trọng lượng gộp bị lệch 120 kg trước giờ Cut-off SI 16:00 chiều nay.",
        "impact": "Tránh phí chỉnh sửa Bill (Amendment Fee) 100 USD & luồng Đỏ",
        "actionLabel": "Mở soát chứng từ",
        "actionType": "docs",
        "timestamp": "28 phút trước"
      },
      {
        "id": "LR-03",
        "severity": "medium",
        "category": "Cước & Phụ phí (Freight Audit)",
        "title": "Debit Note #DN-2026-089 (CMA CGM) tính thừa 42,8 Triệu VNĐ",
        "detail": "Đối soát với Rate Card hợp đồng quý IV phát hiện tính trùng phụ phí CIC và áp nhầm 2 ngày lưu container ngoài thỏa thuận Free Time 14 ngày.",
        "impact": "Chặn thất thoát 42,8 Triệu VNĐ trước khi kế toán chuyển khoản",
        "actionLabel": "Kiểm tra Debit Note",
        "actionType": "audit",
        "timestamp": "1 giờ trước"
      }
    ]
  },
  {
    "id": "ops-import",
    "code": "OPS-IMP-2026",
    "name": "Chuỗi Nhập khẩu Nguyên liệu & Thông quan Hải quan (CN / KR)",
    "shortName": "Nhập khẩu CN / KR (Hải quan)",
    "hub": "Thượng Hải / Busan → Hải Phòng / Cát Lái / Nội Bài",
    "manager": "Phòng Chứng từ & Hải quan Nhập khẩu",
    "activeShipments": 28,
    "plannedShipments": 28,
    "otifRate": 96.8,
    "otifTarget": 95,
    "freightCostM": 2940,
    "demDetRiskM": 34,
    "status": "on_track",
    "statusLabel": "Thông quan tốt — 3 cont cần lấy D/O gấp",
    "aiSavedHours": 490,
    "aiSavedMoneyM": 128,
    "risks": [
      {
        "id": "LR-11",
        "severity": "high",
        "category": "Cảnh báo DEM / DET",
        "title": "3 container IMP-261202 tại Cảng Hải Phòng còn 36h miễn phí lưu bãi",
        "detail": "Tàu cập cảng 09/12 nhưng hồ sơ kiểm tra chất lượng nhà nước đang chờ ký duyệt. Nếu quá 12/12 sẽ phát sinh 11,5 Triệu/ngày.",
        "impact": "Nguy cơ phát sinh 34 Triệu phí DEM/DET nếu chậm giải phóng",
        "actionLabel": "Gửi lệnh ưu tiên Ops hiện trường",
        "actionType": "demdet_memo",
        "timestamp": "18 phút trước"
      }
    ]
  },
  {
    "id": "ops-domestic",
    "code": "OPS-DOM-2026",
    "name": "Vận tải Nội địa Bắc – Nam & Phân phối Kho 3PL",
    "shortName": "Nội địa Bắc–Nam & Kho 3PL",
    "hub": "Kho Hưng Yên ↔ Kho Đà Nẵng ↔ Kho Bình Dương",
    "manager": "Phòng Điều độ Đội xe & Kho bãi 3PL",
    "activeShipments": 64,
    "plannedShipments": 68,
    "otifRate": 91.5,
    "otifTarget": 95,
    "freightCostM": 1890,
    "demDetRiskM": 28.5,
    "status": "critical",
    "statusLabel": "Ùn tắc QL1A & 2 POD thiếu chữ ký",
    "aiSavedHours": 410,
    "aiSavedMoneyM": 96,
    "risks": [
      {
        "id": "LR-21",
        "severity": "high",
        "category": "Sự cố Giao nhận (POD Vision)",
        "title": "Phát hiện ghi chú thiếu 2 thùng hàng trên ảnh POD chuyến TRK-29H-44108",
        "detail": "Đọc ảnh phiếu giao nhận tài xế gửi qua nhóm Zalo lúc 08:15 và tự động đối chiếu số lượng giao thực tế 478/480 thùng.",
        "impact": "Đã tự động lập phiếu Claim #CLM-2026-084 & tạm giữ cước chuyến",
        "actionLabel": "Xem ảnh POD & Phiếu Claim",
        "actionType": "pod",
        "timestamp": "15 phút trước"
      }
    ]
  }
];

export const mockQueue: QueueShipment[] = [
  {
    "id": "SHP-261204",
    "opsId": "ops-export",
    "customer": "Dệt may Phương Đông",
    "route": "Cái Mép → Hamburg",
    "mode": "FCL 4×40'HC",
    "etd": "12/12/2026",
    "eta": "08/01/2027",
    "status": "critical",
    "statusLabel": "Sai chứng từ",
    "nextAction": "Sửa Gross Weight & HS Code trước 16:00",
    "owner": "Trần Minh Quân"
  },
  {
    "id": "SHP-261201",
    "opsId": "ops-export",
    "customer": "Điện tử VinaTech Bắc Ninh",
    "route": "Hải Phòng → Los Angeles",
    "mode": "FCL 2×40'HC",
    "etd": "14/12/2026",
    "eta": "06/01/2027",
    "status": "warning",
    "statusLabel": "Roll tàu +48h",
    "nextAction": "Xác nhận phương án A/B với khách",
    "owner": "Nguyễn Thu Hà"
  },
  {
    "id": "SHP-261211",
    "opsId": "ops-export",
    "customer": "An Cường Pro",
    "route": "Cái Mép → Savannah",
    "mode": "FCL 4×40'HC",
    "etd": "18/12/2026",
    "eta": "20/01/2027",
    "status": "good",
    "statusLabel": "Chờ debit note",
    "nextAction": "Đối soát Debit Note #089",
    "owner": "Lê Thị Mai"
  },
  {
    "id": "IMP-261202",
    "opsId": "ops-import",
    "customer": "Điện tử VinaTech Bắc Ninh",
    "route": "SITC → Hải Phòng",
    "mode": "FCL 3×40'HC",
    "etd": "03/12/2026",
    "eta": "09/12/2026",
    "status": "warning",
    "statusLabel": "Sắp hết free time",
    "nextAction": "Giải phóng container trước 12/12",
    "owner": "Phạm Văn Dũng"
  },
  {
    "id": "IMP-261205",
    "opsId": "ops-import",
    "customer": "An Phát Logistics",
    "route": "Busan → Hải Phòng",
    "mode": "FCL 2×40'HC",
    "etd": "09/12/2026",
    "eta": "15/12/2026",
    "status": "good",
    "statusLabel": "Đang thông quan",
    "nextAction": "Bổ sung C/O trước khi nộp tờ khai",
    "owner": "Vũ Thị Lan"
  },
  {
    "id": "IMP-261198",
    "opsId": "ops-import",
    "customer": "Dệt may Sông Hồng",
    "route": "Ningbo → Hải Phòng",
    "mode": "LCL",
    "etd": "28/11/2026",
    "eta": "11/12/2026",
    "status": "on_track",
    "statusLabel": "Đã thanh toán",
    "nextAction": "Lưu hồ sơ & đóng lô",
    "owner": "Phạm Văn Dũng"
  },
  {
    "id": "DOM-261224",
    "opsId": "ops-domestic",
    "customer": "VinaTech Bắc Ninh (VSIP)",
    "route": "VSIP Hải Phòng → Kho Bắc Ninh",
    "mode": "480 CTNS",
    "etd": "10/12/2026",
    "eta": "10/12/2026",
    "status": "critical",
    "statusLabel": "Thiếu 2 thùng",
    "nextAction": "Mở claim CLM-2026-084 & thông báo khách",
    "owner": "Hoàng Anh"
  },
  {
    "id": "DOM-261226",
    "opsId": "ops-domestic",
    "customer": "Kho 3PL Hưng Yên",
    "route": "Cảng Nam Đình Vũ → Hưng Yên",
    "mode": "3×40'HC",
    "etd": "11/12/2026",
    "eta": "12/12/2026",
    "status": "warning",
    "statusLabel": "Chờ lệnh D/O",
    "nextAction": "Lấy D/O điện tử trước 11:30",
    "owner": "Nguyễn Thu Hà"
  },
  {
    "id": "DOM-261230",
    "opsId": "ops-domestic",
    "customer": "Nhà máy Bắc Ninh",
    "route": "Kho Bắc Ninh → Cảng Hải Phòng",
    "mode": "4×40'HC",
    "etd": "13/12/2026",
    "eta": "14/12/2026",
    "status": "on_track",
    "statusLabel": "Đúng kế hoạch",
    "nextAction": "Chốt lịch xe & seal",
    "owner": "Hoàng Anh"
  }
];

export const mockCutoffs: CutOffDeadline[] = [
  {
    "id": "cut-01",
    "shipmentId": "SHP-261201",
    "opsId": "ops-export",
    "customer": "Điện tử VinaTech Bắc Ninh",
    "mode": "FCL 2×40'HC",
    "cfsCutoff": "10/12/2026 12:00",
    "siCutoff": "10/12/2026 16:00",
    "docsUpdated": false,
    "docsNote": "Thiếu C/O, phiếu kiểm nghiệm"
  },
  {
    "id": "cut-02",
    "shipmentId": "SHP-261204",
    "opsId": "ops-export",
    "customer": "Dệt may Phương Đông",
    "mode": "FCL 4×40'HC",
    "cfsCutoff": "10/12/2026 12:00",
    "siCutoff": "10/12/2026 16:00",
    "docsUpdated": false,
    "docsNote": "Sai Gross Weight/HS Code; thiếu C/O, kiểm nghiệm"
  },
  {
    "id": "cut-03",
    "shipmentId": "SHP-261211",
    "opsId": "ops-export",
    "customer": "An Cường Pro",
    "mode": "FCL 4×40'HC",
    "cfsCutoff": "15/12/2026 12:00",
    "siCutoff": "15/12/2026 16:00",
    "docsUpdated": true,
    "docsNote": ""
  },
  {
    "id": "cut-04",
    "shipmentId": "IMP-261198",
    "opsId": "ops-import",
    "customer": "Dệt may Sông Hồng",
    "mode": "LCL",
    "cfsCutoff": "28/11/2026 12:00",
    "siCutoff": "27/11/2026 17:00",
    "docsUpdated": true,
    "docsNote": ""
  },
  {
    "id": "cut-05",
    "shipmentId": "IMP-261202",
    "opsId": "ops-import",
    "customer": "Điện tử VinaTech Bắc Ninh",
    "mode": "FCL 3×40'HC",
    "cfsCutoff": "02/12/2026 12:00",
    "siCutoff": "01/12/2026 16:00",
    "docsUpdated": true,
    "docsNote": ""
  }
];
