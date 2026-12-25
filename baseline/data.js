// ============================================================================
// LogiAI OS - Dữ liệu mô phỏng (Mock Data) chuẩn ngành Logistics & XNK Việt Nam
// ============================================================================

window.LOGI_DATA = {
  operations: [
    {
      id: "ops-export",
      code: "OPS-EXP-2026",
      name: "Vận hành Xuất khẩu Biển & Hàng không (Tuyến US / EU)",
      shortName: "Xuất khẩu US / EU (Sea & Air)",
      hub: "Cảng Hải Phòng / Cát Lái → Los Angeles / Hamburg",
      manager: "Phòng Điều phối Xuất khẩu (Export Ops)",
      activeShipments: 42,
      plannedShipments: 45,
      otifRate: 94.2,
      otifTarget: 96.0,
      freightCostM: 4820, // Triệu VNĐ tháng này
      demDetRiskM: 86.5, // Triệu VNĐ nguy cơ phát sinh DEM/DET
      status: "warning",
      statusLabel: "Cảnh báo Roll tàu & 2 cont sát Cut-off",
      aiSavedHours: 640,
      aiSavedMoneyM: 194.5, // Triệu VNĐ tiết kiệm từ soát Debit Note & tránh DEM/DET
      monthlyChart: {
        labels: ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11", "T12"],
        target: [95, 95, 95, 95, 96, 96, 96, 96, 96, 96, 96, 96],
        actual: [91.5, 92.4, 93.0, 92.8, 94.1, 95.2, 94.8, 93.5, 94.2, null, null, null],
        aiForecast: [null, null, null, null, null, null, null, null, 94.2, 95.6, 96.4, 97.1]
      },
      shipments: [
        {
          id: "SHP-261201",
          blNumber: "MAEU904821772",
          customer: "Công ty Điện tử VinaTech Bắc Ninh",
          route: "Hải Phòng (VNHPH) → Los Angeles (USLAX)",
          mode: "Sea FCL (2×40'HC)",
          carrier: "Maersk Line",
          etd: "12/12/2026",
          eta: "04/01/2027",
          stageIndex: 3, // 1..5
          stageLabel: "Chờ xếp tàu (Bị Roll +48h)",
          progress: 62,
          status: "critical",
          aiNote: "Hãng tàu Maersk vừa gửi thông báo dời ETD sang 14/12. Nguy cơ trễ lịch giao kho Amazon LAX 2 ngày."
        },
        {
          id: "SHP-261204",
          blNumber: "COSU639182041",
          customer: "Tập đoàn Dệt may Phương Đông",
          route: "Cát Lái (VNSGN) → Hamburg (DEHAM)",
          mode: "Sea FCL (3×40'DC)",
          carrier: "COSCO Shipping",
          etd: "11/12/2026",
          eta: "09/01/2027",
          stageIndex: 2,
          stageLabel: "Đang rà soát chứng từ Hải quan",
          progress: 42,
          status: "warning",
          aiNote: "AI Cross-Check phát hiện Packing List lệch 120 kg Gross Weight so với Draft B/L. Cần sửa trước giờ Cut-off SI 16:00 hôm nay."
        },
        {
          id: "SHP-261208",
          blNumber: "176-88412904",
          customer: "Công ty Thiết bị Y tế MedPro",
          route: "Nội Bài (HAN) → Frankfurt (FRA)",
          mode: "Air Freight (1.850 kg)",
          carrier: "DHL Global Air",
          etd: "10/12/2026",
          eta: "12/12/2026",
          stageIndex: 4,
          stageLabel: "Đang bay chặng chính (In Transit)",
          progress: 82,
          status: "on_track",
          aiNote: "Đã thông quan xuất khẩu luồng Xanh. Dự kiến hạ cánh đúng lịch 06:40 ngày 12/12."
        },
        {
          id: "SHP-261211",
          blNumber: "CMDU22940182",
          customer: "Nội thất Gỗ Xuất khẩu An Cường Pro",
          route: "Cái Mép (VNCMT) → Savannah (USSAV)",
          mode: "Sea FCL (4×40'HC)",
          carrier: "CMA CGM",
          etd: "02/12/2026",
          eta: "28/12/2026",
          stageIndex: 4,
          stageLabel: "Tàu đang hành trình qua Kênh Panama",
          progress: 76,
          status: "on_track",
          aiNote: "Hành trình ổn định. Đã tự động gửi bộ chứng từ Pre-Alert tới đại lý Mỹ."
        },
        {
          id: "SHP-261215",
          blNumber: "HLCU77129301",
          customer: "Thủy sản Minh Phú Mekong",
          route: "Cát Lái (VNSGN) → Rotterdam (NLRTM)",
          mode: "Sea Reefer (2×40'RF -18°C)",
          carrier: "Hapag-Lloyd",
          etd: "20/11/2026",
          eta: "10/12/2026",
          stageIndex: 5,
          stageLabel: "Đã giao kho khách hàng (POD OK)",
          progress: 100,
          status: "done",
          aiNote: "Nhiệt độ container lạnh duy trì ổn định -18.2°C suốt hành trình. Vision AI đã xác nhận POD đầy đủ."
        }
      ],
      risks: [
        {
          id: "LR-01",
          severity: "high",
          category: "Roll tàu & Trễ lịch (Delay)",
          title: "Lô SHP-261201 (2×40'HC đi Mỹ) bị Maersk thông báo dời ETD +48 giờ",
          detail: "AI quét email thông báo tàu phát hiện tàu Maersk Stralsund tắc cảng Singapore, dời ETD từ 12/12 sang 14/12. Nếu không thông báo sớm sẽ bị phạt trễ slot giao kho Amazon LAX.",
          impact: "Nguy cơ phạt trễ slot ~1.800 USD | Cần gửi thông báo khách ngay",
          actionLabel: "AI Soạn thư báo Khách hàng",
          actionType: "delay_email",
          timestamp: "10 phút trước"
        },
        {
          id: "LR-02",
          severity: "high",
          category: "Sai lệch Chứng từ XNK",
          title: "Phát hiện lệch 120 kg & sai mã HS Code trên bộ chứng từ SHP-261204",
          detail: "AI Cross-Check so sánh Invoice, Packing List và Draft B/L tuyến Hamburg phát hiện trọng lượng gộp bị lệch 120 kg trước giờ Cut-off SI 16:00 chiều nay.",
          impact: "Tránh phí chỉnh sửa Bill (Amendment Fee) 100 USD & luồng Đỏ",
          actionLabel: "Mở AI Soát chứng từ",
          actionType: "docs",
          timestamp: "28 phút trước"
        },
        {
          id: "LR-03",
          severity: "medium",
          category: "Cước & Phụ phí (Freight Audit)",
          title: "Debit Note #DN-2026-089 (CMA CGM) tính thừa 42,8 Triệu VNĐ",
          detail: "AI đối soát với Rate Card hợp đồng quý IV phát hiện tính trùng phụ phí CIC và áp nhầm 2 ngày lưu container ngoài thỏa thuận Free Time 14 ngày.",
          impact: "Chặn thất thoát 42,8 Triệu VNĐ trước khi kế toán chuyển khoản",
          actionLabel: "Kiểm tra Debit Note",
          actionType: "audit",
          timestamp: "1 giờ trước"
        }
      ]
    },
    {
      id: "ops-import",
      code: "OPS-IMP-2026",
      name: "Chuỗi Nhập khẩu Nguyên liệu & Thông quan Hải quan (CN / KR)",
      shortName: "Nhập khẩu CN / KR (Hải quan)",
      hub: "Thượng Hải / Busan → Hải Phòng / Cát Lái / Nội Bài",
      manager: "Phòng Chứng từ & Hải quan Nhập khẩu",
      activeShipments: 28,
      plannedShipments: 28,
      otifRate: 96.8,
      otifTarget: 95.0,
      freightCostM: 2940,
      demDetRiskM: 34.0,
      status: "on_track",
      statusLabel: "Thông quan tốt — 3 cont cần lấy D/O gấp",
      aiSavedHours: 490,
      aiSavedMoneyM: 128.0,
      monthlyChart: {
        labels: ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11", "T12"],
        target: [95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95],
        actual: [94.0, 94.5, 95.2, 95.8, 96.0, 96.4, 96.1, 96.5, 96.8, null, null, null],
        aiForecast: [null, null, null, null, null, null, null, null, 96.8, 97.0, 97.3, 97.5]
      },
      shipments: [
        {
          id: "IMP-261202",
          blNumber: "SITC26129081",
          customer: "Nhà máy Linh kiện VinaTech Bắc Ninh",
          route: "Busan (KRPUS) → Hải Phòng (VNHPH)",
          mode: "Sea FCL (3×40'HC)",
          carrier: "SITC Container Lines",
          etd: "03/12/2026",
          eta: "09/12/2026",
          stageIndex: 3,
          stageLabel: "Hàng đã cập cảng — Còn 36h Free DEM",
          progress: 70,
          status: "warning",
          aiNote: "Cảnh báo: Còn 36 giờ miễn phí lưu bãi tại Cảng Nam Đình Vũ. Cần nộp thuế & lấy lệnh D/O trong ngày hôm nay."
        },
        {
          id: "IMP-261206",
          blNumber: "OOLU44812093",
          customer: "Công ty Bao bì Nhựa Tân Tiến",
          route: "Shanghai (CNSHA) → Cát Lái (VNSGN)",
          mode: "Sea FCL (5×20'DC)",
          carrier: "OOCL",
          etd: "01/12/2026",
          eta: "08/12/2026",
          stageIndex: 4,
          stageLabel: "Đã thông quan luồng Vàng — Đang kéo cont",
          progress: 88,
          status: "on_track",
          aiNote: "C/O Form E đã được AI kiểm tra hợp lệ (hưởng thuế suất 0%). Nhà xe Minh Phát đã nhận 3/5 cont."
        },
        {
          id: "IMP-261209",
          blNumber: "180-99102834",
          customer: "Công ty Dược phẩm MediCare",
          route: "Incheon (ICN) → Nội Bài (HAN)",
          mode: "Air Cargo (620 kg)",
          carrier: "Korean Air Cargo",
          etd: "09/12/2026",
          eta: "10/12/2026",
          stageIndex: 5,
          stageLabel: "Đã bàn giao kho lạnh Hà Nội",
          progress: 100,
          status: "done",
          aiNote: "Hoàn tất thông quan trong 4 giờ sau hạ cánh nhờ AI chuẩn bị tờ khai nháp trước khi tàu bay đến."
        }
      ],
      risks: [
        {
          id: "LR-11",
          severity: "high",
          category: "Cảnh báo DEM / DET",
          title: "3 container IMP-261202 tại Cảng Hải Phòng còn 36h miễn phí lưu bãi",
          detail: "Tàu cập cảng 09/12 nhưng hồ sơ kiểm tra chất lượng nhà nước đang chờ ký duyệt. Nếu quá 12/12 sẽ phát sinh 11,5 Triệu/ngày.",
          impact: "Nguy cơ phát sinh 34 Triệu phí DEM/DET nếu chậm giải phóng",
          actionLabel: "Gửi lệnh ưu tiên Ops hiện trường",
          actionType: "demdet_memo",
          timestamp: "18 phút trước"
        }
      ]
    },
    {
      id: "ops-domestic",
      code: "OPS-DOM-2026",
      name: "Vận tải Nội địa Bắc – Nam & Phân phối Kho 3PL",
      shortName: "Nội địa Bắc–Nam & Kho 3PL",
      hub: "Kho Hưng Yên ↔ Kho Đà Nẵng ↔ Kho Bình Dương",
      manager: "Phòng Điều độ Đội xe & Kho bãi 3PL",
      activeShipments: 64,
      plannedShipments: 68,
      otifRate: 91.5,
      otifTarget: 95.0,
      freightCostM: 1890,
      demDetRiskM: 28.5,
      status: "critical",
      statusLabel: "Ùn tắc QL1A & 2 POD thiếu chữ ký",
      aiSavedHours: 410,
      aiSavedMoneyM: 96.0,
      monthlyChart: {
        labels: ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11", "T12"],
        target: [95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95],
        actual: [93.2, 92.8, 94.0, 93.5, 92.9, 93.1, 92.4, 91.8, 91.5, null, null, null],
        aiForecast: [null, null, null, null, null, null, null, null, 91.5, 93.4, 94.8, 95.6]
      },
      shipments: [
        {
          id: "DOM-261220",
          blNumber: "TRK-51C-89412",
          customer: "Chuỗi Siêu thị MegaMart Miền Trung",
          route: "Kho Bình Dương → Kho Đà Nẵng",
          mode: "Xe đầu kéo 40ft (22 tấn)",
          carrier: "Vận tải Bắc Nam Hoàng Long",
          etd: "08/12/2026",
          eta: "10/12/2026",
          stageIndex: 4,
          stageLabel: "Chậm 4 tiếng do sửa đường đèo Cả",
          progress: 78,
          status: "critical",
          aiNote: "GPS + Zalo tài xế báo ùn tắc 12km khu vực Phú Yên. AI đã tính lại ETA mới lúc 19:30 tối nay."
        },
        {
          id: "DOM-261224",
          blNumber: "TRK-29H-44108",
          customer: "Tập đoàn FMCG Á Châu",
          route: "Kho Hưng Yên → KCN VSIP Hải Phòng",
          mode: "Xe tải thùng kín 15 tấn",
          carrier: "Vận tải Container Minh Phát",
          etd: "10/12/2026",
          eta: "10/12/2026",
          stageIndex: 5,
          stageLabel: "Đã giao hàng — POD báo thiếu 2 thùng",
          progress: 100,
          status: "warning",
          aiNote: "Vision AI quét ảnh phiếu POD ký tay phát hiện ghi chú viết tay 'Thiếu 2 carton dầu gội, 1 thùng móp'. Đã tự động mở phiếu Claim #CLM-2026-084."
        }
      ],
      risks: [
        {
          id: "LR-21",
          severity: "high",
          category: "Sự cố Giao nhận (POD Vision)",
          title: "Phát hiện ghi chú thiếu 2 thùng hàng trên ảnh POD chuyến TRK-29H-44108",
          detail: "Vision AI đọc ảnh phiếu giao nhận tài xế gửi qua nhóm Zalo lúc 08:15 và tự động đối chiếu số lượng giao thực tế 478/480 thùng.",
          impact: "Đã tự động lập phiếu Claim #CLM-2026-084 & tạm giữ cước chuyến",
          actionLabel: "Xem ảnh POD & Phiếu Claim",
          actionType: "pod",
          timestamp: "15 phút trước"
        }
      ]
    }
  ],

  carriers: [
    {
      id: "car-01",
      name: "Maersk Line Vietnam",
      code: "MAEU",
      category: "Hãng tàu Quốc tế (Sea FCL)",
      routes: "Hải Phòng / Cái Mép → Mỹ & Châu Âu",
      monthlySpendM: 1450,
      shipmentsMonth: 18,
      aiScore: 76,
      status: "warning",
      statusText: "Biến động lịch tàu",
      otifScore: 71,
      claimFreeScore: 94,
      priceScore: 72,
      docsScore: 78,
      onTimeTrips: 13,
      totalTrips: 18,
      openClaims: 1,
      contactName: "Bà Nguyễn Minh Thư (Key Account Manager)",
      phone: "0908 441 220",
      email: "thu.nguyen@maersk-partner.vn",
      otifTrend: [92, 90, 88, 85, 82, 79, 76, 73, 71],
      aiDiagnosis: "Tỷ lệ Roll tàu tại cảng trung chuyển Singapore tăng cao 3 tuần gần nhất (làm giảm OTIF xuống 71%). Độ an toàn hàng hóa vẫn rất tốt, tuy nhiên cần đa dạng hóa 30% sản lượng tuyến Mỹ sang hãng tàu có lịch trực tiếp."
    },
    {
      id: "car-02",
      name: "Vận tải Bắc Nam Hoàng Long",
      code: "HL-TRK",
      category: "Vận tải Đường bộ & Container nội địa",
      routes: "Bắc – Trung – Nam & Cảng Hải Phòng",
      monthlySpendM: 680,
      shipmentsMonth: 34,
      aiScore: 64,
      status: "critical",
      statusText: "Cảnh báo đỏ (Trễ & POD)",
      otifScore: 61,
      claimFreeScore: 68,
      priceScore: 74,
      docsScore: 55,
      onTimeTrips: 21,
      totalTrips: 34,
      openClaims: 4,
      contactName: "Ông Phạm Văn Long (Giám đốc Điều độ)",
      phone: "0912 773 891",
      email: "long.pv@hoanglongtrans.vn",
      otifTrend: [84, 82, 78, 75, 72, 69, 66, 63, 61],
      aiDiagnosis: "Tỷ lệ giao trễ hẹn cao (39% chuyến chậm > 2 giờ) và tài xế thường nộp thiếu phiếu POD bản gốc. Đang tồn 4 phiếu khiếu nại hàng móp méo/thiếu kiện. AI khuyến nghị gửi cảnh báo SLA và giảm tỷ trọng giao đơn."
    },
    {
      id: "car-03",
      name: "DHL Global Air Freight",
      code: "DHL-AIR",
      category: "Vận tải Hàng không (Air Express/Cargo)",
      routes: "Nội Bài / Tân Sơn Nhất → EU / US / JP",
      monthlySpendM: 920,
      shipmentsMonth: 15,
      aiScore: 95,
      status: "excellent",
      statusText: "Đối tác Chiến lược",
      otifScore: 98,
      claimFreeScore: 97,
      priceScore: 86,
      docsScore: 98,
      onTimeTrips: 15,
      totalTrips: 15,
      openClaims: 0,
      contactName: "Ông Lê Quốc Bảo (Air Freight Lead)",
      phone: "0903 118 450",
      email: "bao.le@dhl-demo.vn",
      otifTrend: [96, 97, 97, 98, 96, 98, 99, 98, 98],
      aiDiagnosis: "Duy trì OTIF 98% liên tục 9 tuần, không có khiếu nại hư hỏng. Chứng từ AWB chuẩn xác 100%, phù hợp hàng điện tử & y tế giá trị cao."
    },
    {
      id: "car-04",
      name: "CMA CGM Vietnam",
      code: "CMDU",
      category: "Hãng tàu Quốc tế (Sea FCL)",
      routes: "Cái Mép / Cát Lái → US East Coast & EU",
      monthlySpendM: 1180,
      shipmentsMonth: 14,
      aiScore: 81,
      status: "good",
      statusText: "Ổn định (Cần soát Debit)",
      otifScore: 88,
      claimFreeScore: 91,
      priceScore: 76,
      docsScore: 70,
      onTimeTrips: 12,
      totalTrips: 14,
      openClaims: 1,
      contactName: "Bà Trần Hải Yến (Pricing & Sales)",
      phone: "0989 652 103",
      email: "yen.tran@cmacgm-demo.vn",
      otifTrend: [85, 86, 87, 88, 86, 89, 88, 87, 88],
      aiDiagnosis: "Lịch tàu đi thẳng từ Cái Mép rất ổn định. Tuy nhiên Debit Note thường xuyên có sai lệch nhỏ ở mục Local Charges & Free Time → Cần chạy AI Freight Audit 100% trước khi thanh toán."
    },
    {
      id: "car-05",
      name: "Vận tải Container Minh Phát",
      code: "MP-LOG",
      category: "Kéo Container Cảng & Trucking KCN",
      routes: "Cảng Hải Phòng / Cát Lái ↔ KCN Bắc Ninh / Bình Dương",
      monthlySpendM: 540,
      shipmentsMonth: 46,
      aiScore: 89,
      status: "excellent",
      statusText: "Đạt chuẩn cao",
      otifScore: 91,
      claimFreeScore: 89,
      priceScore: 90,
      docsScore: 87,
      onTimeTrips: 42,
      totalTrips: 46,
      openClaims: 1,
      contactName: "Ông Đỗ Mạnh Cường (Trưởng phòng Vận tải)",
      phone: "0974 512 908",
      email: "cuong.dm@minhphatcontainer.vn",
      otifTrend: [88, 89, 90, 89, 91, 90, 92, 91, 91],
      aiDiagnosis: "Đáp ứng xe nhanh trong 2 giờ khi phát sinh đơn gấp giải phóng cont tránh DEM/DET. Giá cước ổn định, tài xế chụp gửi POD qua Zalo đúng quy chuẩn."
    },
    {
      id: "car-06",
      name: "COSCO Shipping Lines",
      code: "COSU",
      category: "Hãng tàu Quốc tế (Sea FCL/LCL)",
      routes: "Trung Quốc ↔ Việt Nam ↔ Châu Âu",
      monthlySpendM: 860,
      shipmentsMonth: 19,
      aiScore: 86,
      status: "good",
      statusText: "Ổn định",
      otifScore: 87,
      claimFreeScore: 92,
      priceScore: 88,
      docsScore: 79,
      onTimeTrips: 17,
      totalTrips: 19,
      openClaims: 0,
      contactName: "Ông Vũ Hoàng Minh (Account Exec)",
      phone: "0913 804 219",
      email: "minh.vh@cosco-demo.vn",
      otifTrend: [84, 85, 86, 87, 86, 88, 87, 86, 87],
      aiDiagnosis: "Giá cước tuyến Nội Á & Châu Âu rất cạnh tranh. Free Time DEM/DET linh hoạt (14 ngày) giúp tối ưu chi phí nhập khẩu."
    },
    {
      id: "car-07",
      name: "Kho Ngoại quan & 3PL Tân Cảng Pro",
      code: "TC-3PL",
      category: "Kho bãi, Đóng gói & Chia chọn 3PL",
      routes: "Cát Lái / Bình Dương / Đình Vũ",
      monthlySpendM: 490,
      shipmentsMonth: 52,
      aiScore: 93,
      status: "excellent",
      statusText: "Đối tác Chiến lược",
      otifScore: 95,
      claimFreeScore: 96,
      priceScore: 88,
      docsScore: 94,
      onTimeTrips: 50,
      totalTrips: 52,
      openClaims: 0,
      contactName: "Bà Hoàng Thị Lan (Warehouse Manager)",
      phone: "0909 331 742",
      email: "lan.ht@tancang3pl.vn",
      otifTrend: [92, 93, 94, 94, 95, 95, 96, 95, 95],
      aiDiagnosis: "Độ chính xác tồn kho đạt 99.8%. Hệ thống quét mã vạch & camera cửa xuất đồng bộ mượt mà với LogiAI Vision."
    }
  ],

  // Hồ sơ Debit Note cho module AI Freight Audit
  debitNotes: [
    {
      id: "DN-2026-089",
      code: "Debit Note #089 — Tuyến HPH → LAX (4×40'HC)",
      vendor: "CMA CGM Vietnam",
      shipment: "SHP-261211 (An Cường Pro)",
      submittedDate: "09/12/2026",
      billedAmountM: 486.5, // Triệu VNĐ
      aiVerifiedAmountM: 443.7,
      discrepancyM: 42.8,
      status: "pending_audit",
      items: [
        {
          feeCode: "OCF-40HC",
          desc: "Cước biển Ocean Freight (4×40'HC Cái Mép → Savannah)",
          unit: "Cont",
          qty: 4,
          contractRateM: 88.5,
          billedRateM: 91.5,
          issue: "Tính cao hơn báo giá hợp đồng quý IV (88,5 Tr vs 91,5 Tr/cont — chênh 120 USD/cont)",
          severity: "high",
          diffM: 12.0
        },
        {
          feeCode: "LOC-CIC",
          desc: "Phụ phí mất cân bằng vỏ container (CIC)",
          unit: "Cont",
          qty: 4,
          contractRateM: 0,
          billedRateM: 3.45,
          issue: "Tính trùng CIC! Điều khoản hợp đồng All-in đã bao gồm CIC trong cước biển",
          severity: "high",
          diffM: 13.8
        },
        {
          feeCode: "LOC-THC",
          desc: "Phí xếp dỡ tại cảng xuất (Terminal Handling Charge)",
          unit: "Cont",
          qty: 4,
          contractRateM: 5.2,
          billedRateM: 5.2,
          issue: "Khớp 100% với biểu phí công bố & hợp đồng",
          severity: "ok",
          diffM: 0
        },
        {
          feeCode: "PEN-DEM",
          desc: "Phí lưu bãi cảng (Demurrage) 2 ngày phát sinh",
          unit: "Cont",
          qty: 4,
          contractRateM: 0,
          billedRateM: 4.25,
          issue: "Áp sai Free Time! Hợp đồng được miễn 14 ngày nhưng hệ thống hãng tàu tính theo mặc định 7 ngày",
          severity: "high",
          diffM: 17.0
        }
      ]
    },
    {
      id: "DN-2026-092",
      code: "Bảng kê Cước Xe đầu kéo Tuần 49 (12 chuyến)",
      vendor: "Vận tải Bắc Nam Hoàng Long",
      shipment: "Chuỗi phân phối Miền Trung & KCN",
      submittedDate: "08/12/2026",
      billedAmountM: 164.0,
      aiVerifiedAmountM: 148.5,
      discrepancyM: 15.5,
      status: "pending_audit",
      items: [
        {
          feeCode: "TRK-BD-DN",
          desc: "Cước kéo 40ft Bình Dương → Đà Nẵng (5 chuyến)",
          unit: "Chuyến",
          qty: 5,
          contractRateM: 22.0,
          billedRateM: 22.0,
          issue: "Khớp 100% đơn giá hợp đồng vận chuyển 2026",
          severity: "ok",
          diffM: 0
        },
        {
          feeCode: "TRK-WAIT",
          desc: "Phụ phí chờ hạ hàng ban đêm tại kho (6 lượt)",
          unit: "Lượt",
          qty: 6,
          contractRateM: 0.5,
          billedRateM: 1.75,
          issue: "4/6 lượt không có xác nhận giờ chờ trên phiếu POD & log GPS xe đến trễ hơn lịch hẹn",
          severity: "high",
          diffM: 7.5
        },
        {
          feeCode: "TRK-POD",
          desc: "Khấu trừ tạm giữ do thiếu POD gốc & 2 thùng hư hỏng",
          unit: "Lô",
          qty: 1,
          contractRateM: 0,
          billedRateM: 8.0,
          issue: "Chuyến TRK-29H-44108 đang mở Claim #CLM-2026-084 — AI đề xuất tạm giữ 8,0 Tr chờ bồi thường",
          severity: "medium",
          diffM: 8.0
        }
      ]
    },
    {
      id: "DN-2026-095",
      code: "Debit Note #095 — Air Freight HAN → FRA (1.850 kg)",
      vendor: "DHL Global Air Freight",
      shipment: "SHP-261208 (MedPro)",
      submittedDate: "07/12/2026",
      billedAmountM: 312.0,
      aiVerifiedAmountM: 312.0,
      discrepancyM: 0,
      status: "verified",
      items: [
        {
          feeCode: "AIR-FRT",
          desc: "Cước hàng không HAN → FRA (Chargeable Weight 1.850 kg)",
          unit: "Kg",
          qty: 1850,
          contractRateM: 0.155,
          billedRateM: 0.155,
          issue: "Khớp 100% với Booking Confirmation & AWB 176-88412904",
          severity: "ok",
          diffM: 0
        },
        {
          feeCode: "AIR-FSC",
          desc: "Phụ phí xăng dầu & An ninh sân bay (FSC + SSC)",
          unit: "Lô",
          qty: 1,
          contractRateM: 25.25,
          billedRateM: 25.25,
          issue: "Khớp hoàn toàn với phụ lục biểu phí tháng 12",
          severity: "ok",
          diffM: 0
        }
      ]
    }
  ],

  // Kịch bản AI Soát Chứng từ XNK & Zalo Ops
  docCheckScenarios: [
    {
      id: "sc-xnk-docs",
      title: "Đối chiếu chéo: Invoice vs Packing List vs Draft B/L",
      sender: "Bộ chứng từ Lô SHP-261204 (Dệt may Phương Đông → Hamburg)",
      time: "Cut-off SI: 16:00 hôm nay",
      rawText: `[COMMERCIAL INVOICE #INV-2612-88]
Shipper: Cong Ty Det May Phuong Dong | Consignee: EuroFashion GmbH (Hamburg, Germany)
Terms: FOB Cat Lai Port, Vietnam | Total Value: USD 148,500.00
Goods: Men's Cotton Jackets - HS Code: 6201.92.00 | Qty: 4,500 PCS (225 Cartons)

[PACKING LIST #PKL-2612-88]
Total Cartons: 225 CTNS | Net Weight: 6,750.00 KGS | Gross Weight: 7,420.00 KGS | Volume: 58.40 CBM

[DRAFT BILL OF LADING #COSU639182041]
POL: Ho Chi Minh (Cat Lai) | POD: Hamburg, Germany | Container: 3x40'DC
Description: Men's Jackets - HS Code: 6201.93.00 | Packages: 225 Cartons
Gross Weight: 7,300.00 KGS | Measurement: 58.40 CBM | Freight: FREIGHT PREPAID`,
      parsedResult: {
        docStatus: "KHÔNG ĐẠT — Phát hiện 3 lỗi sai lệch nghiêm trọng",
        matchedFields: "Số kiện (225 CTNS), Thể tích (58.40 CBM), Cảng đi/đến (VNSGN → DEHAM) khớp 100%",
        error1: "Lệch Gross Weight 120 kg: Packing List ghi 7,420 KGS nhưng Draft B/L ghi 7,300 KGS → Nguy cơ bị Hải quan phân luồng Đỏ & phạt sửa Manifest.",
        error2: "Sai mã HS Code: Invoice ghi 6201.92.00 (Cotton) nhưng Draft B/L ghi 6201.93.00 (Sợi nhân tạo) → Sai thuế suất nhập khẩu tại EU.",
        error3: "Mâu thuẫn điều kiện Incoterms: Invoice là FOB (Freight Collect) nhưng B/L đang để nhầm FREIGHT PREPAID.",
        savingNote: "Tránh phí sửa Bill (100 USD/lần) & tránh trễ tàu 7 ngày tại Cát Lái",
        autoActions: [
          "Đã tạo Bảng yêu cầu chỉnh sửa Draft B/L (3 điểm đỏ) bằng tiếng Anh gửi Hãng tàu COSCO",
          "Đã tạm khóa bước truyền Tờ khai VNACCS tự động cho đến khi xác nhận bản sửa",
          "Đã gắn thẻ cảnh báo cho nhân viên chứng từ (Docs) trước hạn Cut-off SI 16:00"
        ]
      }
    },
    {
      id: "sc-zalo-ops",
      title: "Zalo Ops Hiện trường: Kéo cont Cảng Hải Phòng & Đổi Seal",
      sender: "Anh Tuấn (Ops Hiện trường Hải Phòng)",
      time: "08:32 sáng nay",
      rawText: "Báo cáo team Ops, 3 cont lô IMP-261202 (VinaTech) tàu SITC đã hạ bãi Nam Đình Vũ. Hải quan vừa yêu cầu kiểm hóa thực tế 10% đối với cont số SITU904218-4 do nghi ngờ đồng bộ phụ kiện. Đội hiện trường đã cắt seal cũ VN-44012, kiểm hóa xong kết quả khớp 100%, Hải quan đã bấm lại seal mới HQ-889201. Dự kiến xe nhà Minh Phát (biển 15C-339.12) sẽ lấy cont ra khỏi cảng lúc 13h30 chiều nay để kịp về nhà máy Bắc Ninh trước 17h.",
      parsedResult: {
        docStatus: "ĐÃ CHUẨN HÓA & CẬP NHẬT TRACKING TỰ ĐỘNG",
        matchedFields: "Lô IMP-261202 (VinaTech) | Cont SITU904218-4 | Xe 15C-339.12 (Minh Phát)",
        error1: "Cập nhật số Seal mới: VN-44012 → HQ-889201 (Đã lưu biên bản kiểm hóa Hải quan).",
        error2: "Trạng thái thông quan: Kiểm hóa 10% ĐẠT → Chuyển trạng thái sang 'Sẵn sàng kéo cont'.",
        error3: "Lịch dự kiến: Gate-out cảng 13:30 → ETA Nhà máy VinaTech Bắc Ninh 16:45 (Tránh được 34 Triệu phí DEM/DET).",
        savingNote: "Tự động cập nhật Tracking & gửi Pre-Alert cho kho khách hàng trong 3 giây",
        autoActions: [
          "Cập nhật tiến độ lô IMP-261202 từ 70% → 85% trên Dashboard & Cổng khách hàng",
          "Tự động ghi nhận số Seal mới HQ-889201 vào biên bản giao nhận điện tử (e-POD)",
          "Tự động gửi tin nhắn Zalo báo giờ xe 15C-339.12 tới nhận hàng cho Thủ kho VinaTech"
        ]
      }
    }
  ],

  // AI Automation Workflows (Logistics)
  workflows: [
    {
      id: "lwf-doc-check",
      name: "Email Chứng từ PDF → AI Đối chiếu chéo Invoice/PL/BL trước khi truyền Hải quan",
      category: "Chứng từ XNK (Docs)",
      trigger: "Khi Khách hàng/Đại lý gửi email đính kèm bộ chứng từ vào docs@logiai.vn",
      active: true,
      runsToday: 26,
      timeSaved: "45 phút/lô hàng",
      nodes: [
        { label: "Gmail / Outlook Trigger", sub: "Tự động tải PDF Invoice, PL, Draft B/L" },
        { label: "OCR & Extraction AI", sub: "Bóc tách 32 trường dữ liệu XNK chuẩn hóa" },
        { label: "Cross-Check Agent", sub: "So khớp Trọng lượng, HS Code, Incoterms" },
        { label: "Báo cáo & Sửa Bill", sub: "Khoanh đỏ lỗi & soạn sẵn email yêu cầu sửa" }
      ],
      sampleLogs: [
        "[08:40:02] Nhận email mới từ Dệt may Phương Đông — Đính kèm 3 file PDF lô SHP-261204.",
        "[08:40:06] OCR hoàn tất: Bóc tách 225 Cartons, 7.420 KGS (PL) vs 7.300 KGS (Draft B/L), HS 6201.92 vs 6201.93.",
        "[08:40:09] CẢNH BÁO: Phát hiện 3 sai lệch nghiêm trọng (Weight, HS Code, Freight Prepaid/Collect).",
        "[08:40:12] Đã tạm giữ bước truyền VNACCS và tạo sẵn email tiếng Anh yêu cầu COSCO chỉnh sửa B/L."
      ]
    },
    {
      id: "lwf-demdet",
      name: "Theo dõi Hạn Free Time DEM/DET → Bắn Cảnh báo Zalo & Ưu tiên Điều xe trước 48h",
      category: "Vận hành Cảng (Ops)",
      trigger: "Tự động quét danh sách container đã cập cảng mỗi 2 giờ",
      active: true,
      runsToday: 12,
      timeSaved: "Tránh 100% phạt DEM/DET",
      nodes: [
        { label: "Port & Carrier API", sub: "Kiểm tra ngày cập tàu ATA & hạn Free Time" },
        { label: "Risk Prediction AI", sub: "Lọc các cont còn < 48h chưa Gate-out" },
        { label: "Trucking Dispatcher", sub: "Đề xuất nhà xe có xe rỗng gần cảng nhất" },
        { label: "Zalo Ops Alert", sub: "Bắn cảnh báo đỏ kèm nút duyệt điều xe" }
      ],
      sampleLogs: [
        "[08:00:01] Quét 28 lô hàng nhập khẩu tại Cảng Hải Phòng & Cát Lái...",
        "[08:00:04] CẢNH BÁO: 3 cont lô IMP-261202 (VinaTech) chỉ còn 36 giờ Free Time tại Nam Đình Vũ.",
        "[08:00:07] AI đề xuất điều phối đội xe Minh Phát (đang trống 4 đầu kéo cách cảng 6 km).",
        "[08:00:09] Đã gửi lệnh ưu tiên tới nhóm Zalo Ops Hải Phòng & Thủ kho khách hàng."
      ]
    },
    {
      id: "lwf-freight-audit",
      name: "Debit Note Nhà cung cấp → AI Đối soát Rate Card & Chặn phụ phí trùng",
      category: "Kế toán Cước (Audit)",
      trigger: "Khi Hãng tàu/Nhà xe gửi hóa đơn hoặc bảng kê cước PDF/Excel",
      active: true,
      runsToday: 9,
      timeSaved: "2 giờ/bảng kê",
      nodes: [
        { label: "Invoice Intake", sub: "Nhận Debit Note PDF/Excel từ Hãng tàu" },
        { label: "Rate Card Lookup", sub: "Tra cứu hợp đồng giá cước & Free Time" },
        { label: "Freight Audit AI", sub: "Phát hiện lệch đơn giá, trùng CIC/DEM" },
        { label: "Dispute Email Draft", sub: "Soạn sẵn email khiếu nại & chuyển Kế toán" }
      ],
      sampleLogs: [
        "[09:05:10] Nhận Debit Note #DN-2026-089 từ CMA CGM (Tổng đề nghị: 486,5 Triệu VNĐ).",
        "[09:05:14] Đối chiếu 4 dòng phí với Hợp đồng quý IV (Free Time 14 ngày, All-in CIC).",
        "[09:05:18] CẢNH BÁO: Phát hiện tính vượt 42,8 Triệu (lệch Ocean Freight 12 Tr, trùng CIC 13,8 Tr, nhầm DEM 17 Tr).",
        "[09:05:21] Đã tự động giữ lệnh thanh toán & tạo biên bản yêu cầu CMA CGM xuất lại Credit Note."
      ]
    },
    {
      id: "lwf-pod-vision",
      name: "Ảnh Phiếu POD & Container trên Zalo Tài xế → Vision AI Chốt chuyến & Mở Claim",
      category: "Kho bãi & Vận tải",
      trigger: "Khi tài xế gửi ảnh phiếu POD ký tay hoặc ảnh cont vào Zalo Đội xe",
      active: true,
      runsToday: 41,
      timeSaved: "4 giờ/ngày",
      nodes: [
        { label: "Zalo Driver Bot", sub: "Thu thập ảnh POD, số Cont & số Seal" },
        { label: "Multimodal Vision AI", sub: "Đọc chữ viết tay, chữ ký & kiểm tra móp méo" },
        { label: "Auto Job Closer", sub: "Cập nhật trạng thái Delivered & lưu e-POD" },
        { label: "Claim Trigger", sub: "Tự mở phiếu khiếu nại nếu thiếu/hỏng hàng" }
      ],
      sampleLogs: [
        "[08:15:02] Nhận ảnh phiếu POD chuyến TRK-29H-44108 từ tài xế giao kho VSIP Hải Phòng.",
        "[08:15:05] Vision AI đọc chữ viết tay tại góc biên bản: 'Thiếu 2 carton dầu gội, 1 thùng móp góc'.",
        "[08:15:08] PHÁT HIỆN SỰ CỐ: Tự động khởi tạo phiếu Claim #CLM-2026-084 gán cho nhà xe Hoàng Long.",
        "[08:15:10] Đã gửi báo cáo sự cố kèm ảnh gốc tới CSKH & tạm giữ 8 Triệu đối soát cước."
      ]
    },
    {
      id: "lwf-prealert",
      name: "Tàu đổi lịch (Roll / Delay) → Tự động Cập nhật ETA & Gửi Email CSKH",
      category: "Chăm sóc Khách hàng",
      trigger: "Khi nhận thông báo thay đổi lịch tàu từ Hãng tàu hoặc Tracking API",
      active: true,
      runsToday: 7,
      timeSaved: "3 giờ/ngày",
      nodes: [
        { label: "Schedule Watcher", sub: "Giám sát ETD/ETA 24/7 theo số Bill" },
        { label: "Impact Analyzer", sub: "Tính toán rủi ro trễ hẹn kho người nhận" },
        { label: "CSKH Email AI", sub: "Soạn thư song ngữ Anh-Việt chuyên nghiệp" },
        { label: "Zalo/Email Dispatch", sub: "Gửi duyệt 1 click → Chuyển tới Khách hàng" }
      ],
      sampleLogs: [
        "[08:20:00] Phát hiện cập nhật lịch tàu Maersk Stralsund (Lô SHP-261201): ETD dời +48 giờ.",
        "[08:20:04] Tính toán lại ETA mới tại Los Angeles: 06/01/2027 (trễ 2 ngày so với lịch kho Amazon).",
        "[08:20:08] Đã soạn hoàn chỉnh email giải trình + đề xuất phương án chuyển Air 200kg hàng gấp gửi VinaTech."
      ]
    },
    {
      id: "lwf-rate-quote",
      name: "Khách hỏi Giá cước (RFQ) → AI Tra cứu Rate Card & Báo giá trong 30 giây",
      category: "Kinh doanh (Sales)",
      trigger: "Khi khách hàng gửi yêu cầu báo giá qua Email / Zalo Sales",
      active: false,
      runsToday: 14,
      timeSaved: "25 phút/báo giá",
      nodes: [
        { label: "RFQ Parser AI", sub: "Đọc tuyến đi/đến, loại cont, trọng lượng" },
        { label: "Multi-Carrier Pricing", sub: "So sánh giá 5 hãng tàu + Trucking nội địa" },
        { label: "Margin Optimizer", sub: "Áp biên lợi nhuận mục tiêu theo phân khúc" },
        { label: "Quotation PDF", sub: "Xuất bảng báo giá đẹp sẵn sàng gửi khách" }
      ],
      sampleLogs: [
        "[10:12:00] Nhận RFQ từ khách hàng: 2×40'HC đi Hải Phòng → Rotterdam, đóng hàng tuần sau.",
        "[10:12:04] So sánh nhanh 4 hãng tàu: COSCO (2.850 USD), CMA CGM (2.980 USD), Maersk (3.150 USD).",
        "[10:12:07] Đã tạo sẵn file Báo giá PDF kèm lịch tàu trực tiếp & Local Charges chuẩn."
      ]
    }
  ],

  // Vision AI Hiện trường (POD / Container / Warehouse) & Claims
  visionFeeds: [
    {
      id: "VIS-01",
      name: "AI POD Scanner | Chuyến TRK-29H-44108 (VSIP Hải Phòng)",
      status: "alert",
      metricLeft: "Giao thực tế: 478 / 480 CTNS",
      metricRight: "Độ tin cậy OCR: 98.6%",
      lastAlert: "08:15 — Phát hiện chữ viết tay 'Thiếu 2 thùng, 1 thùng móp' → Mở CLM-2026-084",
      zones: [
        { x: 10, y: 20, w: 36, h: 24, label: "Số lệnh: DOM-261224 (OK)", ok: true },
        { x: 52, y: 22, w: 38, h: 24, label: "Chữ ký Thủ kho: Đã xác thực", ok: true },
        { x: 14, y: 54, w: 72, h: 28, label: "CẢNH BÁO: Ghi chú 'Thiếu 2 thùng + Móp'!", ok: false }
      ]
    },
    {
      id: "VIS-02",
      name: "CAM Cổng Cảng | Đọc Số Container & Seal Chì (Nam Đình Vũ)",
      status: "normal",
      metricLeft: "Cont: SITU 904218-4",
      metricRight: "Seal mới: HQ-889201",
      lastAlert: "08:35 — Khớp 100% lệnh giao hàng IMP-261202 (VinaTech)",
      zones: [
        { x: 14, y: 24, w: 40, h: 28, label: "ISO: SITU 904218-4 (40'HC)", ok: true },
        { x: 58, y: 42, w: 32, h: 32, label: "Seal nguyên vẹn: HQ-889201", ok: true }
      ]
    },
    {
      id: "VIS-03",
      name: "CAM Cửa Xuất Kho 3PL | Kiểm tra Kiện hàng trước đóng Cont",
      status: "normal",
      metricLeft: "Đã đếm: 225 / 225 Cartons",
      metricRight: "Tình trạng: 100% Nguyên vẹn",
      lastAlert: "07:50 — Đủ kiện cho lô SHP-261204 (Dệt may Phương Đông)",
      zones: [
        { x: 12, y: 28, w: 34, h: 46, label: "Pallet #01-#04: Đạt chuẩn", ok: true },
        { x: 52, y: 28, w: 36, h: 46, label: "Tem Barcode: Quét khớp 225/225", ok: true }
      ]
    }
  ],

  claimsList: [
    {
      id: "CLM-2026-084",
      date: "10/12/2026 08:15",
      shipment: "DOM-261224 (TRK-29H-44108)",
      vendor: "Vận tải Bắc Nam Hoàng Long",
      type: "Thiếu hàng & Móp kiện (POD AI)",
      severity: "high",
      desc: "Vision AI đọc ghi chú viết tay trên phiếu POD: Thiếu 2 thùng hàng, 1 thùng móp góc khi giao kho VSIP.",
      valueM: "8,0 Triệu",
      status: "open"
    },
    {
      id: "CLM-2026-082",
      date: "08/12/2026 16:40",
      shipment: "SHP-261201 (MAEU904821772)",
      vendor: "Maersk Line Vietnam",
      type: "Roll tàu / Trễ lịch ETD",
      severity: "high",
      desc: "Tàu mẹ tắc cảng trung chuyển Singapore làm trễ ETD 48 giờ, ảnh hưởng cam kết giao kho Amazon LAX.",
      valueM: "45,0 Triệu (Dự kiến)",
      status: "in_progress"
    },
    {
      id: "CLM-2026-079",
      date: "06/12/2026 11:20",
      shipment: "DN-2026-089 (SHP-261211)",
      vendor: "CMA CGM Vietnam",
      type: "Sai lệch Debit Note / DEM",
      severity: "medium",
      desc: "Tính trùng phụ phí CIC và áp sai Free Time 7 ngày thay vì 14 ngày theo hợp đồng.",
      valueM: "42,8 Triệu",
      status: "in_progress"
    },
    {
      id: "CLM-2026-075",
      date: "03/12/2026 09:10",
      shipment: "IMP-261190 (Busan → HPH)",
      vendor: "Vận tải Container Minh Phát",
      type: "Chờ lấy hàng quá giờ",
      severity: "low",
      desc: "Xe chờ nâng hạ bãi 3 giờ do hệ thống E-port bảo trì. Đã đối soát GPS và chốt hỗ trợ 500k.",
      valueM: "0,5 Triệu",
      status: "closed"
    }
  ],

  liveActivityFeed: [
    { time: "08:35", agent: "Vision POD AI", text: "Đọc ảnh phiếu POD chuyến TRK-29H-44108 → Phát hiện thiếu 2 thùng, tự động mở Claim #CLM-2026-084.", type: "danger" },
    { time: "08:20", agent: "Docs Cross-Check AI", text: "Rà soát bộ chứng từ SHP-261204 (Hamburg): Khoanh đỏ lệch 120 kg Gross Weight & sai HS Code trước giờ Cut-off.", type: "warning" },
    { time: "08:05", agent: "Freight Audit AI", text: "Kiểm toán xong Debit Note #089 (CMA CGM): Phát hiện tính vượt 42,8 Triệu VNĐ → Đã tạm giữ lệnh chi.", type: "warning" },
    { time: "07:42", agent: "DEM/DET Guard AI", text: "Cảnh báo 3 container lô IMP-261202 còn 36h miễn phí lưu bãi tại Hải Phòng → Đã đẩy lệnh ưu tiên Ops.", type: "info" },
    { time: "Hôm qua", agent: "CSKH Pre-Alert AI", text: "Tự động gửi 14 email Pre-Alert & Arrival Notice kèm tracking link cho khách hàng xuất nhập khẩu.", type: "success" }
  ]
};
