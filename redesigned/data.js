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
          etd: "14/12/2026",
          eta: "06/01/2027",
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
          aiNote: "Đối soát chứng từ phát hiện Packing List lệch 120 kg Gross Weight so với Draft B/L. Cần sửa trước giờ Cut-off SI 16:00 hôm nay."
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
          aiNote: "Nhiệt độ container lạnh duy trì ổn định -18.2°C suốt hành trình. Ảnh POD đã được đối chiếu đầy đủ."
        }
      ],
      risks: [
        {
          id: "LR-01",
          severity: "high",
          category: "Roll tàu & Trễ lịch (Delay)",
          title: "Lô SHP-261201 (2×40'HC đi Mỹ) bị Maersk thông báo dời ETD +48 giờ",
          detail: "Đã quét email thông báo tàu: tàu Maersk Stralsund tắc cảng Singapore, dời ETD từ 12/12 sang 14/12. Nếu không thông báo sớm sẽ bị phạt trễ slot giao kho Amazon LAX.",
          impact: "Nguy cơ phạt trễ slot ~1.800 USD | Cần gửi thông báo khách ngay",
          actionLabel: "Soạn thư báo khách hàng",
          actionType: "delay_email",
          timestamp: "10 phút trước"
        },
        {
          id: "LR-02",
          severity: "high",
          category: "Sai lệch Chứng từ XNK",
          title: "Phát hiện lệch 120 kg & sai mã HS Code trên bộ chứng từ SHP-261204",
          detail: "Đối soát Invoice, Packing List và Draft B/L tuyến Hamburg phát hiện trọng lượng gộp bị lệch 120 kg trước giờ Cut-off SI 16:00 chiều nay.",
          impact: "Tránh phí chỉnh sửa Bill (Amendment Fee) 100 USD & luồng Đỏ",
          actionLabel: "Mở soát chứng từ",
          actionType: "docs",
          timestamp: "28 phút trước"
        },
        {
          id: "LR-03",
          severity: "medium",
          category: "Cước & Phụ phí (Freight Audit)",
          title: "Debit Note #DN-2026-089 (CMA CGM) tính thừa 42,8 Triệu VNĐ",
          detail: "Đối soát với Rate Card hợp đồng quý IV phát hiện tính trùng phụ phí CIC và áp nhầm 2 ngày lưu container ngoài thỏa thuận Free Time 14 ngày.",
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
          aiNote: "C/O Form E đã được kiểm tra hợp lệ (hưởng thuế suất 0%). Nhà xe Minh Phát đã nhận 3/5 cont."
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
          aiNote: "Hoàn tất thông quan trong 4 giờ sau hạ cánh nhờ chuẩn bị tờ khai nháp trước khi tàu bay đến."
        },
        {
          id: "IMP-261198",
          blNumber: "SITC26LCL0712",
          customer: "Dệt may Sông Hồng",
          route: "Ningbo (CNNGB) → Hải Phòng (VNHPH)",
          mode: "LCL (hàng ghép — 86 CTNS / 4,8 CBM)",
          carrier: "SITC Container Lines",
          etd: "28/11/2026",
          eta: "11/12/2026",
          stageIndex: 4,
          stageLabel: "Đã lên tàu — ETA Hải Phòng 11/12",
          progress: 82,
          status: "on_track",
          aiNote: "Hàng LCL ghép trong container SITU9042180 (CFS seal HQ-889201); container & seal do CFS/consolidator gán khi đóng hàng."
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
          aiNote: "GPS + Zalo tài xế báo ùn tắc 12km khu vực Phú Yên. Đã tính lại ETA mới lúc 19:30 tối nay."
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
          aiNote: "Đối chiếu ảnh phiếu POD ký tay phát hiện ghi chú viết tay 'Thiếu 2 carton dầu gội, 1 thùng móp'. Đã tự động mở phiếu Claim #CLM-2026-084."
        }
      ],
      risks: [
        {
          id: "LR-21",
          severity: "high",
          category: "Sự cố Giao nhận (POD Vision)",
          title: "Phát hiện ghi chú thiếu 2 thùng hàng trên ảnh POD chuyến TRK-29H-44108",
          detail: "Đọc ảnh phiếu giao nhận tài xế gửi qua nhóm Zalo lúc 08:15 và tự động đối chiếu số lượng giao thực tế 478/480 thùng.",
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
      aiDiagnosis: "Tỷ lệ giao trễ hẹn cao (39% chuyến chậm > 2 giờ) và tài xế thường nộp thiếu phiếu POD bản gốc. Đang tồn 4 phiếu khiếu nại hàng móp méo/thiếu kiện. Đề xuất gửi cảnh báo SLA và giảm tỷ trọng giao đơn."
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
      aiDiagnosis: "Lịch tàu đi thẳng từ Cái Mép rất ổn định. Tuy nhiên Debit Note thường xuyên có sai lệch nhỏ ở mục Local Charges & Free Time → Cần đối soát 100% trước khi thanh toán."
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
      code: "Debit Note #089 — Tuyến CMT → SAV (4×40'HC)",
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
          issue: "Chuyến TRK-29H-44108 đang mở Claim #CLM-2026-084 — đề xuất tạm giữ 8,0 Tr chờ bồi thường",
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
      name: "Email Chứng từ PDF → Đối chiếu chéo Invoice/PL/BL trước khi truyền Hải quan",
      category: "Chứng từ XNK (Docs)",
      trigger: "Khi Khách hàng/Đại lý gửi email đính kèm bộ chứng từ vào docs@logiai.vn",
      active: true,
      runsToday: 26,
      timeSaved: "45 phút/lô hàng",
      nodes: [
        { label: "Gmail / Outlook Trigger", sub: "Tự động tải PDF Invoice, PL, Draft B/L" },
        { label: "OCR & trích xuất dữ liệu", sub: "Bóc tách 32 trường dữ liệu XNK chuẩn hóa" },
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
        { label: "Dự báo rủi ro", sub: "Lọc các cont còn < 48h chưa Gate-out" },
        { label: "Trucking Dispatcher", sub: "Đề xuất nhà xe có xe rỗng gần cảng nhất" },
        { label: "Zalo Ops Alert", sub: "Bắn cảnh báo đỏ kèm nút duyệt điều xe" }
      ],
      sampleLogs: [
        "[08:00:01] Quét 28 lô hàng nhập khẩu tại Cảng Hải Phòng & Cát Lái...",
        "[08:00:04] CẢNH BÁO: 3 cont lô IMP-261202 (VinaTech) chỉ còn 36 giờ Free Time tại Nam Đình Vũ.",
        "[08:00:07] Đề xuất điều phối đội xe Minh Phát (đang trống 4 đầu kéo cách cảng 6 km).",
        "[08:00:09] Đã gửi lệnh ưu tiên tới nhóm Zalo Ops Hải Phòng & Thủ kho khách hàng."
      ]
    },
    {
      id: "lwf-freight-audit",
      name: "Debit Note Nhà cung cấp → Đối soát Rate Card & chặn phụ phí trùng",
      category: "Kế toán Cước (Audit)",
      trigger: "Khi Hãng tàu/Nhà xe gửi hóa đơn hoặc bảng kê cước PDF/Excel",
      active: true,
      runsToday: 9,
      timeSaved: "2 giờ/bảng kê",
      nodes: [
        { label: "Invoice Intake", sub: "Nhận Debit Note PDF/Excel từ Hãng tàu" },
        { label: "Rate Card Lookup", sub: "Tra cứu hợp đồng giá cước & Free Time" },
        { label: "Kiểm toán cước", sub: "Phát hiện lệch đơn giá, trùng CIC/DEM" },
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
      name: "Ảnh phiếu POD & Container trên Zalo tài xế → Đối chiếu ảnh, chốt chuyến & mở Claim",
      category: "Kho bãi & Vận tải",
      trigger: "Khi tài xế gửi ảnh phiếu POD ký tay hoặc ảnh cont vào Zalo Đội xe",
      active: true,
      runsToday: 41,
      timeSaved: "4 giờ/ngày",
      nodes: [
        { label: "Zalo Driver Bot", sub: "Thu thập ảnh POD, số Cont & số Seal" },
        { label: "Đối chiếu hình ảnh", sub: "Đọc chữ viết tay, chữ ký & kiểm tra móp méo" },
        { label: "Auto Job Closer", sub: "Cập nhật trạng thái Delivered & lưu e-POD" },
        { label: "Claim Trigger", sub: "Tự mở phiếu khiếu nại nếu thiếu/hỏng hàng" }
      ],
      sampleLogs: [
        "[08:15:02] Nhận ảnh phiếu POD chuyến TRK-29H-44108 từ tài xế giao kho VSIP Hải Phòng.",
        "[08:15:05] Đọc chữ viết tay tại góc biên bản: 'Thiếu 2 carton dầu gội, 1 thùng móp góc'.",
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
        { label: "Soạn email CSKH", sub: "Soạn thư song ngữ Anh-Việt chuyên nghiệp" },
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
      name: "Khách hỏi Giá cước (RFQ) → Tra cứu Rate Card & báo giá trong 30 giây",
      category: "Kinh doanh (Sales)",
      trigger: "Khi khách hàng gửi yêu cầu báo giá qua Email / Zalo Sales",
      active: false,
      runsToday: 14,
      timeSaved: "25 phút/báo giá",
      nodes: [
        { label: "Phân tích RFQ", sub: "Đọc tuyến đi/đến, loại cont, trọng lượng" },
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
      name: "Kiểm tra POD | Chuyến TRK-29H-44108 (VSIP Hải Phòng)",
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
      type: "Thiếu hàng & Móp kiện (POD)",
      severity: "high",
      desc: "Đọc ghi chú viết tay trên phiếu POD: Thiếu 2 thùng hàng, 1 thùng móp góc khi giao kho VSIP.",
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

  shipments: [
    { id: "SHP-261204", opsId: "ops-export", customer: "Dệt may Phương Đông", route: "Cái Mép → Hamburg", mode: "FCL 4×40'HC", etd: "12/12/2026", eta: "08/01/2027", status: "critical", statusLabel: "Sai chứng từ", nextAction: "Sửa Gross Weight & HS Code trước 16:00", owner: "Trần Minh Quân" },
    { id: "SHP-261201", opsId: "ops-export", customer: "Điện tử VinaTech Bắc Ninh", route: "Hải Phòng → Los Angeles", mode: "FCL 2×40'HC", etd: "14/12/2026", eta: "06/01/2027", status: "warning", statusLabel: "Roll tàu +48h", nextAction: "Xác nhận phương án A/B với khách", owner: "Nguyễn Thu Hà" },
    { id: "SHP-261211", opsId: "ops-export", customer: "An Cường Pro", route: "Cái Mép → Savannah", mode: "FCL 4×40'HC", etd: "18/12/2026", eta: "20/01/2027", status: "good", statusLabel: "Chờ debit note", nextAction: "Đối soát Debit Note #089", owner: "Lê Thị Mai" },
    { id: "IMP-261202", opsId: "ops-import", customer: "Điện tử VinaTech Bắc Ninh", route: "SITC → Hải Phòng", mode: "FCL 3×40'HC", etd: "03/12/2026", eta: "09/12/2026", status: "warning", statusLabel: "Sắp hết free time", nextAction: "Giải phóng container trước 12/12", owner: "Phạm Văn Dũng" },
    { id: "IMP-261205", opsId: "ops-import", customer: "An Phát Logistics", route: "Busan → Hải Phòng", mode: "FCL 2×40'HC", etd: "09/12/2026", eta: "15/12/2026", status: "good", statusLabel: "Đang thông quan", nextAction: "Bổ sung C/O trước khi nộp tờ khai", owner: "Vũ Thị Lan" },
    { id: "IMP-261198", opsId: "ops-import", customer: "Dệt may Sông Hồng", route: "Ningbo → Hải Phòng", mode: "LCL", etd: "28/11/2026", eta: "11/12/2026", status: "on_track", statusLabel: "Đã thanh toán", nextAction: "Lưu hồ sơ & đóng lô", owner: "Phạm Văn Dũng" },
    { id: "DOM-261224", opsId: "ops-domestic", customer: "VinaTech Bắc Ninh (VSIP)", route: "VSIP Hải Phòng → Kho Bắc Ninh", mode: "480 CTNS", etd: "10/12/2026", eta: "10/12/2026", status: "critical", statusLabel: "Thiếu 2 thùng", nextAction: "Mở claim CLM-2026-084 & thông báo khách", owner: "Hoàng Anh" },
    { id: "DOM-261226", opsId: "ops-domestic", customer: "Kho 3PL Hưng Yên", route: "Cảng Nam Đình Vũ → Hưng Yên", mode: "3×40'HC", etd: "11/12/2026", eta: "12/12/2026", status: "warning", statusLabel: "Chờ lệnh D/O", nextAction: "Lấy D/O điện tử trước 11:30", owner: "Nguyễn Thu Hà" },
    { id: "DOM-261230", opsId: "ops-domestic", customer: "Nhà máy Bắc Ninh", route: "Kho Bắc Ninh → Cảng Hải Phòng", mode: "4×40'HC", etd: "13/12/2026", eta: "14/12/2026", status: "on_track", statusLabel: "Đúng kế hoạch", nextAction: "Chốt lịch xe & seal", owner: "Hoàng Anh" }
  ],

  // Cấu hình API tracking thật (để trống = dùng dữ liệu mẫu).
  // Ví dụ backend: "https://api.example.com" → GET {base}/tracking?q=<từ khóa>
  // Trả về JSON chuẩn hóa cùng cấu trúc với phần tử trong mảng vesselTracking.
  trackingApiBase: "",
  // Phase 1.17b — để trống = lưu preferences theo tài khoản bằng localStorage;
  // đặt URL backend (VD https://api.example.com) để PUT /preferences/<userId>.
  preferencesApiBase: "",

  // Dữ liệu mẫu tracking tàu/chuyến (mô phỏng lịch tàu; số IMO/MMSI chỉ để minh họa)
  vesselTracking: [
    {
      vessel: { name: "Maersk Stralsund", imo: "9775749", mmsi: "219236000", flag: "Đan Mạch", type: "Container 10.100 TEU", carrier: "Maersk Line" },
      voyage: "461S",
      service: "TP6 — Asia / USWC",
      blNumbers: ["MAEU904821772"],
      shipmentId: "SHP-261201",
      status: "delayed",
      statusLabel: "Roll tàu +48h",
      position: { lat: 20.86, lon: 106.72, description: "Đang neo tại cảng Hải Phòng, chưa rời cầu (chờ slot)", speedKn: 0, courseDeg: 0, lastUpdate: "10/12/2026 09:20" },
      ports: [
        { code: "VNHPH", name: "Hải Phòng", role: "POL", etd: "14/12/2026", status: "delayed", note: "ETD dời từ 12/12 sang 14/12 do tắc nghẽn trung chuyển Singapore" },
        { code: "SGSIN", name: "Singapore", role: "Trung chuyển", eta: "19/12/2026", etd: "22/12/2026", status: "expected" },
        { code: "USLAX", name: "Los Angeles", role: "POD", eta: "06/01/2027", status: "expected" }
      ],
      events: [
        { time: "09/12 16:40", port: "Hải Phòng", text: "Tàu cập cảng, bắt đầu xếp hàng (2×40'HC).", status: "done" },
        { time: "10/12 09:10", port: "Hải Phòng", text: "Hãng tàu thông báo Roll +48h: ETD dời 12/12 → 14/12.", status: "warning" },
        { time: "Dự kiến 19/12", port: "Singapore", text: "Trung chuyển sang tàu mẹ.", status: "pending" },
        { time: "Dự kiến 06/01/2027", port: "Los Angeles", text: "Cập cảng và dỡ hàng.", status: "pending" }
      ],
      updatedAt: "10/12/2026 09:25",
      source: "Dữ liệu mẫu (mô phỏng lịch tàu Maersk)"
    },
    {
      vessel: { name: "COSCO Aries", imo: "9783471", mmsi: "477123400", flag: "Hồng Kông", type: "Container 13.386 TEU", carrier: "COSCO Shipping" },
      voyage: "058W",
      service: "NEU3 — Asia / North Europe",
      blNumbers: ["COSU639182041"],
      shipmentId: "SHP-261204",
      status: "on_track",
      statusLabel: "Đúng lịch (chờ ETD)",
      position: { lat: 10.74, lon: 107.05, description: "Đang xếp hàng tại Cái Mép (VNSGN) — ETD 11/12", speedKn: 0, courseDeg: 0, lastUpdate: "10/12/2026 09:15" },
      ports: [
        { code: "VNSGN", name: "Cái Mép", role: "POL", etd: "11/12/2026", status: "expected" },
        { code: "SGSIN", name: "Singapore", role: "Trung chuyển", eta: "15/12/2026", etd: "17/12/2026", status: "expected" },
        { code: "DEHAM", name: "Hamburg", role: "POD", eta: "09/01/2027", status: "expected" }
      ],
      events: [
        { time: "10/12 07:30", port: "Cái Mép", text: "Hạ đủ 3×40'DC, chờ rời cầu theo lịch ETD 11/12.", status: "done" },
        { time: "Dự kiến 11/12 14:00", port: "Cái Mép", text: "Tàu rời cầu, khởi hành chặng Cái Mép → Singapore.", status: "pending" },
        { time: "Dự kiến 15/12", port: "Singapore", text: "Trung chuyển sang tàu mẹ đi Bắc Âu.", status: "pending" },
        { time: "Dự kiến 09/01/2027", port: "Hamburg", text: "Cập cảng và dỡ hàng.", status: "pending" }
      ],
      updatedAt: "10/12/2026 09:15",
      source: "Dữ liệu mẫu (mô phỏng lịch tàu COSCO)"
    },
    {
      vessel: { name: "SITC Haiphong", imo: "9666879", mmsi: "477332500", flag: "Hồng Kông", type: "Container 1.800 TEU", carrier: "SITC Container Lines" },
      voyage: "2612S",
      service: "KRPUS — VNHPH (Busan / Hải Phòng)",
      blNumbers: ["SITC26129081"],
      shipmentId: "IMP-261202",
      status: "arrived",
      statusLabel: "Đã cập cảng 09/12/2026",
      position: { lat: 20.86, lon: 106.71, description: "Đã cập Cảng Nam Đình Vũ, Hải Phòng — chờ lệnh D/O & giải phóng container", speedKn: 0, courseDeg: 0, lastUpdate: "10/12/2026 08:40" },
      ports: [
        { code: "KRPUS", name: "Busan", role: "POL", atd: "03/12/2026", status: "done" },
        { code: "VNHPH", name: "Hải Phòng (Nam Đình Vũ)", role: "POD", eta: "09/12/2026", ata: "09/12/2026", status: "done", note: "Hạn miễn phí lưu bãi: 12/12/2026 — còn 36 giờ" }
      ],
      events: [
        { time: "03/12 18:20", port: "Busan", text: "Tàu rời Busan, khởi hành đi Hải Phòng.", status: "done" },
        { time: "09/12 06:30", port: "Hải Phòng", text: "Tàu cập Cảng Nam Đình Vũ, bắt đầu dỡ hàng.", status: "done" },
        { time: "10/12 08:40", port: "Hải Phòng", text: "Hãng tàu xác nhận ATA 09/12; hạn DEM/DET miễn phí đến 12/12.", status: "warning" }
      ],
      updatedAt: "10/12/2026 08:40",
      source: "Dữ liệu mẫu (mô phỏng lịch tàu SITC)"
    },
    {
      vessel: { name: "CMA CGM Marco Polo", imo: "9454436", mmsi: "228160000", flag: "Pháp", type: "Container 16.020 TEU", carrier: "CMA CGM" },
      voyage: "0FL9RW1MA",
      service: "USEC — Asia / US East Coast",
      blNumbers: ["CMDU22940182"],
      shipmentId: "SHP-261211",
      status: "on_track",
      statusLabel: "Đang chờ qua Kênh Panama",
      position: { lat: 9.08, lon: -79.68, description: "Đang chờ qua Kênh Panama (Balboa)", speedKn: 0.6, courseDeg: 310, lastUpdate: "10/12/2026 09:05" },
      ports: [
        { code: "VNCMT", name: "Cái Mép", role: "POL", atd: "02/12/2026", status: "done" },
        { code: "PABLB", name: "Kênh Panama (Balboa)", role: "Trung chuyển", eta: "22/12/2026", status: "expected" },
        { code: "USSAV", name: "Savannah", role: "POD", eta: "28/12/2026", status: "expected" }
      ],
      events: [
        { time: "02/12 21:10", port: "Cái Mép", text: "Tàu rời Cái Mép (VNSGN), khởi hành đi Savannah.", status: "done" },
        { time: "Dự kiến 22/12", port: "Kênh Panama", text: "Quá cảnh Kênh Panama.", status: "pending" },
        { time: "Dự kiến 28/12", port: "Savannah", text: "Cập cảng và dỡ hàng.", status: "pending" }
      ],
      updatedAt: "10/12/2026 09:05",
      source: "Dữ liệu mẫu (mô phỏng lịch tàu CMA CGM)"
    },
    {
      vessel: { name: "SITC Qingdao", imo: "9781234", mmsi: "477556200", flag: "Hồng Kông", type: "Container 1.800 TEU", carrier: "SITC Container Lines" },
      voyage: "2611N",
      service: "CNNGB — VNHPH (Ningbo / Hải Phòng) • LCL consol CONS-2612-07",
      blNumbers: ["SITC26LCL0712", "SITC26128855"],
      shipmentId: "IMP-261198",
      status: "on_track",
      statusLabel: "Đang chở — ETA Hải Phòng 11/12",
      position: { lat: 22.5, lon: 114.2, description: "Đang hành trình Biển Đông, cách Hải Phòng khoảng 2 ngày", speedKn: 13.5, courseDeg: 235, lastUpdate: "10/12/2026 09:10" },
      ports: [
        { code: "CNNGB", name: "Ningbo", role: "POL / CFS", atd: "28/11/2026", status: "done", note: "Hàng nhận tại CFS 26/11, đóng ghép vào SITU9042180" },
        { code: "VNHPH", name: "Hải Phòng (CFS Nam Đình Vũ)", role: "POD / CFS dỡ hàng", eta: "11/12/2026", status: "expected" }
      ],
      events: [
        { time: "26/11 15:20", port: "CFS Ningbo", text: "Nhận 86 kiện (1.240 kg / 4,8 CBM) của HBL SITC26LCL0712, đóng ghép vào container SITU9042180, gắn CFS seal HQ-889201.", status: "done" },
        { time: "28/11 19:40", port: "Ningbo", text: "Tàu rời Ningbo, khởi hành đi Hải Phòng.", status: "done" },
        { time: "Dự kiến 11/12", port: "Hải Phòng", text: "Cập cảng, rút hàng tại CFS Nam Đình Vũ và bàn giao theo HBL.", status: "pending" }
      ],
      updatedAt: "10/12/2026 09:10",
      source: "Dữ liệu mẫu (mô phỏng lịch tàu SITC — LCL consol)"
    }
  ],

  // Phân bổ Container / Seal / Chuyến tàu (demo; thêm/sửa/xoá lưu RAM)
  // FCL: mỗi container có số container + seal riêng; LCL: HBL ghép trong container chung của consol.
  containerAllocations: [
    {
      id: "alloc-shp-261201",
      shipmentId: "SHP-261201",
      mode: "FCL",
      bookingNo: "MAEU-BKG-8821401",
      blNumbers: ["MAEU904821772"],
      hbl: "",
      mbl: "",
      consolId: "",
      cfs: "",
      cfsCutoff: "",
      cfsReceipt: "",
      consolMembers: [],
      containers: [
        {
          id: "cnt-261201-1",
          no: "MSKU9042189",
          isoType: "40'HC",
          sealNo: "MA-SL-771204",
          sealType: "Shipper seal (bolt)",
          sealBy: "Shipper (VinaTech)",
          customsSeal: "",
          vgmKg: 14780,
          vessel: "Maersk Stralsund",
          voyage: "461S",
          gateIn: "10/12/2026 14:20",
          status: "warning",
          statusLabel: "Chờ lên tàu"
        },
        {
          id: "cnt-261201-2",
          no: "MSKU9042194",
          isoType: "40'HC",
          sealNo: "MA-SL-771205",
          sealType: "Shipper seal (bolt)",
          sealBy: "Shipper (VinaTech)",
          customsSeal: "",
          vgmKg: 14920,
          vessel: "Maersk Stralsund",
          voyage: "461S",
          gateIn: "10/12/2026 14:35",
          status: "warning",
          statusLabel: "Chờ lên tàu"
        }
      ]
    },
    {
      id: "alloc-imp-261198",
      shipmentId: "IMP-261198",
      mode: "LCL",
      bookingNo: "SITC-LCL-2611-071",
      blNumbers: [],
      hbl: "SITC26LCL0712",
      mbl: "SITC26128855",
      consolId: "CONS-2612-07",
      cfs: "CFS Ningbo (Trung Quốc) → CFS Nam Đình Vũ, Hải Phòng",
      cfsCutoff: "25/11/2026",
      cfsReceipt: "26/11/2026",
      consolMembers: [
        { hbl: "SITC26LCL0712", shipmentId: "IMP-261198", customer: "Dệt may Sông Hồng", cartons: 86, grossKg: 1240, cbm: 4.8 },
        { hbl: "SITC26LCL0713", shipmentId: "", customer: "Công ty Bao bì An Phát (demo)", cartons: 140, grossKg: 2100, cbm: 7.6 },
        { hbl: "SITC26LCL0714", shipmentId: "", customer: "Nội thất Hòa Phát (demo)", cartons: 64, grossKg: 980, cbm: 3.9 }
      ],
      containers: [
        {
          id: "cnt-261198-1",
          no: "SITU9042180",
          isoType: "40'HC",
          sealNo: "HQ-889201",
          sealType: "CFS seal (bolt)",
          sealBy: "CFS Ningbo",
          customsSeal: "CN-CUS-118204",
          vgmKg: 13850,
          vessel: "SITC Qingdao",
          voyage: "2611N",
          gateIn: "27/11/2026 09:15",
          status: "on_track",
          statusLabel: "Đã lên tàu — đang chở"
        }
      ]
    }
  ],

  // Danh bạ liên hệ mẫu (mô phỏng; lưu trong RAM khi thêm/sửa/xoá)
  contacts: [
    {
      id: "ct-001", name: "Công ty Điện tử VinaTech Bắc Ninh", group: "customer",
      contactName: "Đỗ Minh Trí", title: "Trưởng phòng Xuất nhập khẩu",
      phone: "0900 000 101", email: "xnk@vinatech-demo.vn", zalo: "0900 000 101",
      address: "KCN Quế Võ, Bắc Ninh", tags: ["Khách hàng XK", "Tuyến US"],
      notes: "Phụ trách lô SHP-261201, IMP-261202; ưu tiên cập nhật khi Roll tàu.",
      relatedShipments: ["SHP-261201", "IMP-261202"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-002", name: "Tập đoàn Dệt may Phương Đông", group: "customer",
      contactName: "Lê Quốc Bảo", title: "Chuyên viên chứng từ",
      phone: "0900 000 102", email: "chungtu@phuongdong-demo.vn", zalo: "",
      address: "KCN Bàu Bàng, Bình Dương", tags: ["Khách hàng XK", "Tuyến EU"],
      notes: "Lô SHP-261204 — cần sửa Gross Weight & HS Code trước Cut-off.",
      relatedShipments: ["SHP-261204"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-003", name: "Nội thất Gỗ Xuất khẩu An Cường Pro", group: "customer",
      contactName: "Trần Anh Khoa", title: "Giám đốc cung ứng",
      phone: "0900 000 103", email: "xuatkhau@ancuong-demo.vn", zalo: "",
      address: "KCN Sông Mây, Đồng Nai", tags: ["Khách hàng XK", "Tuyến US"],
      notes: "Lô SHP-261211 — chờ xử lý Debit Note #089.",
      relatedShipments: ["SHP-261211"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-004", name: "Công ty Thiết bị Y tế MedPro", group: "customer",
      contactName: "Phạm Thùy Dung", title: "Điều phối viên logistics",
      phone: "0900 000 104", email: "logistics@medpro-demo.vn", zalo: "",
      address: "Nội Bài, Hà Nội", tags: ["Khách hàng", "Hàng không"],
      notes: "Lô SHP-261208 — hàng y tế, ưu tiên xử lý nhanh.",
      relatedShipments: ["SHP-261208"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-005", name: "Thủy sản Minh Phú Mekong", group: "customer",
      contactName: "Võ Văn Tâm", title: "Quản lý chuỗi cung ứng",
      phone: "0900 000 105", email: "scm@minhphu-demo.vn", zalo: "",
      address: "Cần Thơ", tags: ["Khách hàng", "Reefer"],
      notes: "Lô SHP-261215 — container lạnh -18°C.",
      relatedShipments: ["SHP-261215"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-006", name: "Công ty Bao bì Nhựa Tân Tiến", group: "customer",
      contactName: "Nguyễn Kiều Oanh", title: "Nhân viên thu mua",
      phone: "0900 000 106", email: "muahang@tantien-demo.vn", zalo: "",
      address: "TP. Hồ Chí Minh", tags: ["Khách hàng NK", "Form E"],
      notes: "Lô IMP-261206 — C/O Form E hợp lệ.",
      relatedShipments: ["IMP-261206"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-007", name: "Maersk Line Vietnam", group: "carrier",
      contactName: "Nguyễn Minh Thư", title: "Key Account Manager",
      phone: "0908 441 220", email: "thu.nguyen@maersk-partner.vn", zalo: "",
      address: "Hải Phòng / TP. Hồ Chí Minh", tags: ["Hãng tàu", "FCL"],
      notes: "Tuyến US/EU; theo dõi Roll tàu lô SHP-261201.",
      relatedShipments: ["SHP-261201"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-008", name: "CMA CGM Vietnam", group: "carrier",
      contactName: "Trần Hải Yến", title: "Pricing & Sales",
      phone: "0989 652 103", email: "yen.tran@cmacgm-demo.vn", zalo: "",
      address: "TP. Hồ Chí Minh", tags: ["Hãng tàu", "Debit Note"],
      notes: "Phụ trách Debit Note #089 (CMA CGM).",
      relatedShipments: ["SHP-261211"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-009", name: "COSCO Shipping Lines", group: "carrier",
      contactName: "Vũ Hoàng Minh", title: "Account Executive",
      phone: "0913 804 219", email: "minh.vh@cosco-demo.vn", zalo: "",
      address: "TP. Hồ Chí Minh", tags: ["Hãng tàu", "Draft B/L"],
      notes: "Theo vụ Draft B/L lô SHP-261204.",
      relatedShipments: ["SHP-261204"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-010", name: "DHL Global Air Freight", group: "carrier",
      contactName: "Lê Quốc Bảo", title: "Air Freight Lead",
      phone: "0903 118 450", email: "bao.le@dhl-demo.vn", zalo: "",
      address: "Hà Nội / TP. Hồ Chí Minh", tags: ["Hàng không", "Air"],
      notes: "Lô air SHP-261208.",
      relatedShipments: ["SHP-261208"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-011", name: "Vận tải Bắc Nam Hoàng Long", group: "trucking",
      contactName: "Phạm Văn Long", title: "Giám đốc Điều độ",
      phone: "0912 773 891", email: "long.pv@hoanglongtrans.vn", zalo: "",
      address: "Hải Phòng", tags: ["Nhà xe", "SLA cảnh báo"],
      notes: "OTIF thấp, đang chờ báo cáo khắc phục SLA.",
      relatedShipments: [], updatedAt: "10/12/2026"
    },
    {
      id: "ct-012", name: "Vận tải Container Minh Phát", group: "trucking",
      contactName: "Đỗ Mạnh Cường", title: "Trưởng phòng Vận tải",
      phone: "0974 512 908", email: "cuong.dm@minhphatcontainer.vn", zalo: "",
      address: "Hải Phòng", tags: ["Nhà xe", "Container"],
      notes: "Điều xe giải phóng cont lô IMP-261202.",
      relatedShipments: ["IMP-261202"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-013", name: "Kho Ngoại quan & 3PL Tân Cảng Pro", group: "logistics",
      contactName: "Hoàng Thị Lan", title: "Warehouse Manager",
      phone: "0909 331 742", email: "lan.ht@tancang3pl.vn", zalo: "",
      address: "TP. Hồ Chí Minh", tags: ["Kho bãi", "3PL"],
      notes: "Kho ngoại quan Cát Lái / Đình Vũ.",
      relatedShipments: [], updatedAt: "10/12/2026"
    },
    {
      id: "ct-014", name: "Đại lý Hải quan Sao Việt", group: "logistics",
      contactName: "Lý Thanh Tuấn", title: "Trưởng nhóm khai hải quan",
      phone: "0900 000 114", email: "khaihq@saoviet-demo.vn", zalo: "0900 000 114",
      address: "Hải Phòng", tags: ["Hải quan", "VNACCS"],
      notes: "Khai tờ khai luồng Vàng/Đỏ; hỗ trợ hồ sơ điện tử.",
      relatedShipments: ["IMP-261202", "SHP-261204"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-015", name: "Trần Minh Quân", group: "internal",
      contactName: "Trần Minh Quân", title: "Điều phối viên Xuất khẩu",
      phone: "0900 000 115", email: "quan.tran@logiai-demo.vn", zalo: "",
      address: "VP Hải Phòng", tags: ["Nội bộ", "Ops"],
      notes: "Phụ trách lô SHP-261204.",
      relatedShipments: ["SHP-261204"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-016", name: "Nguyễn Thu Hà", group: "internal",
      contactName: "Nguyễn Thu Hà", title: "Chuyên viên chứng từ",
      phone: "0900 000 116", email: "ha.nguyen@logiai-demo.vn", zalo: "",
      address: "VP Hải Phòng", tags: ["Nội bộ", "Docs"],
      notes: "Phụ trách lô SHP-261201.",
      relatedShipments: ["SHP-261201"], updatedAt: "10/12/2026"
    },
    {
      id: "ct-017", name: "Lê Thị Mai", group: "internal",
      contactName: "Lê Thị Mai", title: "Kế toán cước",
      phone: "0900 000 117", email: "mai.le@logiai-demo.vn", zalo: "",
      address: "VP TP. Hồ Chí Minh", tags: ["Nội bộ", "Kế toán"],
      notes: "Theo dõi Debit Note #089.",
      relatedShipments: ["SHP-261211"], updatedAt: "10/12/2026"
    }
  ],

  // Hộp thư chứng từ mẫu (mô phỏng; kết nối Gmail/Outlook/IMAP thật cần backend + API/OAuth)
  inboxMessages: [
    {
      id: "mail-001",
      from: "docs@eurofashion-demo.vn",
      subject: "Bộ chứng từ lô SHP-261204 — Invoice + Packing List",
      receivedAt: "10/12/2026 08:42",
      attachments: [
        { name: "INV-2612-88.pdf", sizeLabel: "248 KB" },
        { name: "PL-2612-88.pdf", sizeLabel: "132 KB" }
      ]
    },
    {
      id: "mail-002",
      from: "ops@vinatech-demo.vn",
      subject: "Draft B/L MAEU904821772 (SHP-261201)",
      receivedAt: "10/12/2026 09:05",
      attachments: [
        { name: "Draft-BL-MAEU904821772.pdf", sizeLabel: "310 KB" }
      ]
    },
    {
      id: "mail-003",
      from: "ketoan@cmacgm-demo.vn",
      subject: "Debit Note #089 — CMA CGM",
      receivedAt: "10/12/2026 09:20",
      attachments: [
        { name: "DebitNote-089.pdf", sizeLabel: "96 KB" },
        { name: "CINV-089.xml", sizeLabel: "12 KB" }
      ]
    }
  ],

  // ==========================================================================
  // Phase 1.9 — Tính cước theo khối lượng quy đổi & soát giấy tờ đặc biệt
  // Công thức / quy tắc MÔ PHỎNG để minh họa; không phải biểu giá hay tư vấn pháp lý thật.
  // ==========================================================================
  cargoCalcOptions: {
    // kgPerCbm = trọng lượng quy đổi (kg) cho 1 CBM
    modes: [
      { id: "sea", label: "Đường biển LCL — 1 CBM = 1.000 kg", kgPerCbm: 1000 },
      { id: "air", label: "Đường hàng không — 6.000 cm³/kg", kgPerCbm: 166.67 },
      { id: "road", label: "Đường bộ — 1 CBM = 333 kg", kgPerCbm: 333.33 },
      { id: "express", label: "Chuyển phát nhanh — 5.000 cm³/kg", kgPerCbm: 200 }
    ],
    defaultMode: "sea",
    defaultRateKg: 120000,
    defaultRateCbm: 1850000
  },
  cargoCalcSample: { grossKg: 7420, cartons: 225, cbm: 58.4, dimL: 60, dimW: 40, dimH: 30 },

  complianceDocTypes: [
    { key: "invoice", label: "Commercial Invoice (hóa đơn thương mại)", hints: ["commercial invoice", "invoice", "hóa đơn thương mại", "hoa don thuong mai", "inv-"] },
    { key: "packing", label: "Packing List (phiếu đóng gói)", hints: ["packing list", "packing", "pkl", "pl-", "phiếu đóng gói"] },
    { key: "bl", label: "B/L hoặc AWB (vận đơn)", hints: ["b/l", "bill of lading", "awb", "air waybill", "vận đơn", "van don", "draft-bl", "mbl", "hbl"] },
    { key: "co", label: "C/O (giấy chứng nhận xuất xứ)", hints: ["c/o", "certificate of origin", "chứng nhận xuất xứ", "form e"] },
    { key: "test", label: "Phiếu kiểm nghiệm / test report", hints: ["kiểm nghiệm", "kiem nghiem", "test report", "phiếu kết quả", "kết quả thử nghiệm"] },
    { key: "phyto", label: "Giấy chứng nhận kiểm dịch thực vật (Phytosanitary)", hints: ["kiểm dịch thực vật", "kdtv", "phytosanitary", "phyto"] },
    { key: "fumigation", label: "Giấy chứng nhận hun trùng (Fumigation)", hints: ["hun trùng", "fumigation", "fumigat"] },
    { key: "veterinary", label: "Giấy chứng nhận kiểm dịch động vật / thú y", hints: ["kiểm dịch động vật", "kiểm dịch thú y", "thú y", "veterinary", "animal health"] },
    { key: "cites", label: "Giấy phép CITES", hints: ["cites"] },
    { key: "atp", label: "Giấy chứng nhận an toàn thực phẩm (ATTP)", hints: ["an toàn thực phẩm", "an toan thuc pham", "attp", "food safety"] },
    { key: "permit", label: "Giấy phép nhập khẩu / lưu hành", hints: ["giấy phép", "giay phep", "import permit", "import license", "import licence"] },
    { key: "gmp", label: "Chứng nhận GMP", hints: ["gmp"] },
    { key: "cfs", label: "Giấy chứng nhận lưu hành tự do (CFS)", hints: ["free sale", "giấy chứng nhận lưu hành", "luu hanh tu do", "cfs certificate"] },
    { key: "msds", label: "SDS / MSDS (phiếu an toàn hóa chất)", hints: ["msds", "safety data sheet", "phiếu an toàn hóa chất", "phiếu an toàn"] },
    { key: "conformity", label: "Chứng nhận hợp quy (CR / conformity)", hints: ["hợp quy", "hop quy", "certificate of conformity", "conformity"] },
    { key: "inspection", label: "Giấy chứng nhận kiểm định / giám định", hints: ["kiểm định", "giám định", "inspection certificate", "certificate of inspection", "inspection cert"] },
    { key: "quality", label: "Giấy chứng nhận chất lượng / Mill certificate", hints: ["chứng nhận chất lượng", "mill certificate", "mill cert", "quality certificate", "quality cert"] }
  ],

  cargoProfiles: [
    {
      id: "live",
      label: "Động vật sống",
      keywords: ["động vật sống", "live animal", "con giống", "cá giống", "chim cảnh"],
      required: ["invoice", "packing", "bl", "co", "veterinary", "cites", "permit"],
      note: "Động vật sống phải có kiểm dịch động vật/thú y; loài thuộc CITES cần giấy phép CITES; một số loài cần giấy phép nhập khẩu đặc biệt."
    },
    {
      id: "animal",
      label: "Động vật & sản phẩm động vật",
      keywords: ["động vật", "thú y", "vật nuôi", "gia súc", "gia cầm", "thủy sản", "hải sản", "seafood", "animal", "livestock", "poultry"],
      required: ["invoice", "packing", "bl", "co", "veterinary"],
      note: "Động vật và sản phẩm động vật cần giấy chứng nhận kiểm dịch động vật/thú y của cơ quan có thẩm quyền."
    },
    {
      id: "wood",
      label: "Gỗ & sản phẩm gỗ",
      keywords: ["gỗ", "wood", "nội thất", "furniture", "timber", "plywood", "ván ép", "pallet gỗ", "đồ mộc"],
      required: ["invoice", "packing", "bl", "co", "phyto", "fumigation"],
      note: "Gỗ và bao bì gỗ làm từ gỗ phải kiểm dịch thực vật + hun trùng (ISPM 15) theo quy định nước nhập."
    },
    {
      id: "plant",
      label: "Thực vật / nông sản tươi",
      keywords: ["nông sản", "rau củ", "trái cây", "hoa tươi", "cà phê", "gạo", "hạt điều", "thực vật", "plant", "fresh fruit", "vegetable", "agricultural"],
      required: ["invoice", "packing", "bl", "co", "phyto", "test"],
      note: "Nông sản/thực vật tươi phải có kiểm dịch thực vật; hàng dùng làm thực phẩm cần thêm phiếu kiểm nghiệm."
    },
    {
      id: "food",
      label: "Thực phẩm chế biến / thực phẩm chức năng",
      keywords: ["thực phẩm", "food", "bánh kẹo", "nước uống", "đồ uống", "thực phẩm chức năng", "tpcn", "snack", "beverage"],
      required: ["invoice", "packing", "bl", "co", "atp", "test"],
      note: "Thực phẩm cần hồ sơ công bố/hợp quy an toàn thực phẩm và phiếu kiểm nghiệm; nếu nguồn gốc động/thực vật có thể phát sinh kiểm dịch."
    },
    {
      id: "medical",
      label: "Thiết bị y tế",
      keywords: ["thiết bị y tế", "y tế", "medical device", "medical", "bơm kim tiêm", "máy siêu âm", "vật tư y tế", "nha khoa"],
      required: ["invoice", "packing", "bl", "permit", "cfs", "inspection"],
      note: "Thiết bị y tế cần giấy phép nhập khẩu/lưu hành, CFS; thiết bị đo/điện y tế có thể cần giấy chứng nhận kiểm định."
    },
    {
      id: "pharma",
      label: "Thuốc & dược phẩm",
      keywords: ["thuốc", "dược phẩm", "pharma", "medicine", "vaccine", "vắc xin"],
      required: ["invoice", "packing", "bl", "permit", "gmp", "test"],
      note: "Thuốc cần giấy phép nhập khẩu/lưu hành, chứng nhận GMP và phiếu kiểm nghiệm."
    },
    {
      id: "chemical",
      label: "Hóa chất",
      keywords: ["hóa chất", "chemical", "dung môi", "sơn", "paint", "chất tẩy", "axit", "acid", "solvent"],
      required: ["invoice", "packing", "bl", "permit", "msds", "inspection"],
      note: "Hóa chất cần giấy phép nhập khẩu/khai báo hóa chất, SDS/MSDS; một số chất nguy hiểm cần kiểm định/giám định."
    },
    {
      id: "textile",
      label: "Dệt may / quần áo",
      keywords: ["jacket", "cotton", "quần áo", "dệt may", "vải", "textile", "apparel", "garment", "hàng may mặc", "6201", "6203", "6109"],
      required: ["invoice", "packing", "bl", "co", "test"],
      note: "Dệt may thường không phải kiểm dịch; một số thị trường yêu cầu phiếu kiểm nghiệm (AZO/formaldehyde) và C/O để hưởng ưu đãi thuế."
    },
    {
      id: "electronics",
      label: "Điện tử / thiết bị điện",
      keywords: ["điện tử", "electronic", "linh kiện", "mạch điện", "thiết bị điện", "máy móc", "màn hình", "laptop", "điện thoại", "pin lithium", "battery"],
      required: ["invoice", "packing", "bl", "co", "conformity", "inspection"],
      note: "Thiết bị điện/điện tử có thể cần chứng nhận hợp quy (CR) và giấy chứng nhận kiểm định an toàn điện."
    },
    {
      id: "toys",
      label: "Đồ chơi trẻ em",
      keywords: ["đồ chơi", "toy", "trẻ em"],
      required: ["invoice", "packing", "bl", "co", "conformity", "test"],
      note: "Đồ chơi trẻ em cần chứng nhận hợp quy và phiếu kiểm nghiệm theo quy chuẩn kỹ thuật."
    },
    {
      id: "steel",
      label: "Sắt thép / kim loại",
      keywords: ["thép", "steel", "kim loại", "metal", "tôn", "nhôm", "aluminium", "aluminum", "đồng thau"],
      required: ["invoice", "packing", "bl", "co", "quality", "inspection"],
      note: "Sắt thép/kim loại cần chứng nhận chất lượng (Mill Certificate); hợp đồng có thể yêu cầu kiểm định/giám định."
    },
    {
      id: "general",
      label: "Hàng thường (không cần kiểm dịch/kiểm định đặc biệt)",
      keywords: [],
      required: ["invoice", "packing", "bl", "co"],
      note: "Không thuộc nhóm phải kiểm dịch/kiểm định đặc biệt; vẫn cần bộ chứng từ thương mại cơ bản."
    }
  ],

  // Phase 1.10 — Cảnh báo cut-off CFS / SI (mốc giờ mô phỏng, không phải giờ hệ thống thật)
  // Hàng hoá coi là đã cập nhật nếu lô có phân bổ container (state.containerAllocations)
  // hoặc người dùng bấm "Ghi nhận hàng hoá"; chứng từ coi là đã cập nhật theo state.cutOffDocsMarked.
  cutOffDemoNow: "10/12/2026 10:30",
  cutOffDeadlines: [
    {
      id: "cut-01",
      shipmentId: "SHP-261201",
      opsId: "ops-export",
      customer: "Điện tử VinaTech Bắc Ninh",
      mode: "FCL 2×40'HC",
      cfsCutoff: "10/12/2026 12:00",
      siCutoff: "10/12/2026 16:00",
      docsUpdated: false,
      docsNote: "Thiếu C/O, phiếu kiểm nghiệm"
    },
    {
      id: "cut-02",
      shipmentId: "SHP-261204",
      opsId: "ops-export",
      customer: "Dệt may Phương Đông",
      mode: "FCL 4×40'HC",
      cfsCutoff: "10/12/2026 12:00",
      siCutoff: "10/12/2026 16:00",
      docsUpdated: false,
      docsNote: "Sai Gross Weight/HS Code; thiếu C/O, kiểm nghiệm"
    },
    {
      id: "cut-03",
      shipmentId: "SHP-261211",
      opsId: "ops-export",
      customer: "An Cường Pro",
      mode: "FCL 4×40'HC",
      cfsCutoff: "15/12/2026 12:00",
      siCutoff: "15/12/2026 16:00",
      docsUpdated: true,
      docsNote: ""
    },
    {
      id: "cut-04",
      shipmentId: "IMP-261198",
      opsId: "ops-import",
      customer: "Dệt may Sông Hồng",
      mode: "LCL",
      cfsCutoff: "28/11/2026 12:00",
      siCutoff: "27/11/2026 17:00",
      docsUpdated: true,
      docsNote: ""
    },
    {
      id: "cut-05",
      shipmentId: "IMP-261202",
      opsId: "ops-import",
      customer: "Điện tử VinaTech Bắc Ninh",
      mode: "FCL 3×40'HC",
      cfsCutoff: "02/12/2026 12:00",
      siCutoff: "01/12/2026 16:00",
      docsUpdated: true,
      docsNote: ""
    }
  ],

  // ==========================================================================
  // Phase 1.11 — Nghiệp vụ lõi: hồ sơ lô hàng + booking + báo giá + hải quan
  //   + hóa đơn/thanh toán + công việc & luồng duyệt (mô phỏng, lưu RAM)
  // ==========================================================================
  shipmentStages: [
    { id: "new", label: "Mới tạo" },
    { id: "booking", label: "Booking" },
    { id: "docs", label: "Chuẩn bị chứng từ" },
    { id: "customs", label: "Hải quan" },
    { id: "transit", label: "Đang vận chuyển" },
    { id: "delivered", label: "Đã giao hàng" },
    { id: "billed", label: "Đã xuất hóa đơn" },
    { id: "closed", label: "Đã đóng lô" }
  ],

  coreShipments: [
    {
      id: "SHP-261201",
      opsId: "ops-export",
      customer: "Điện tử VinaTech Bắc Ninh",
      route: "Hải Phòng → Los Angeles",
      mode: "FCL 2×40'HC",
      service: "FCL export",
      incoterm: "FOB",
      etd: "14/12/2026",
      eta: "06/01/2027",
      owner: "Nguyễn Thu Hà",
      cargo: "Linh kiện điện tử",
      hsCode: "8544.42.00",
      cartons: 640,
      grossKg: 18600,
      cbm: 42.5,
      note: "Hàng xuất Mỹ; ưu tiên xác nhận phương án roll tàu với khách.",
      stage: "transit",
      createdAt: "08/12/2026",
      updatedAt: "10/12/2026",
      booking: {
        status: "confirmed",
        carrier: "Maersk Line",
        bookingNo: "MAEU-BKG-8821401",
        vessel: "Maersk Stralsund",
        voyage: "461S",
        siCutoff: "10/12/2026 16:00",
        cfsCutoff: "10/12/2026 12:00",
        etd: "14/12/2026",
        eta: "06/01/2027",
        containers: [
          { type: "40'HC", qty: 2 }
        ],
        note: "Hãng tàu xác nhận chỗ; ETD dời +48h do roll tàu."
      },
      quote: {
        status: "accepted",
        quoteNo: "QT-2612-001",
        validUntil: "15/12/2026",
        currency: "VND",
        items: [
          { desc: "Ocean freight HPH → LAX", qty: 2, unit: "40'HC", unitPrice: 46000000 },
          { desc: "THC cảng đi", qty: 2, unit: "container", unitPrice: 2800000 },
          { desc: "Phí chứng từ (B/L, manifest)", qty: 1, unit: "lô", unitPrice: 1500000 },
          { desc: "Phí nâng hạ / CFS", qty: 2, unit: "container", unitPrice: 1200000 }
        ],
        note: "Giá đã gồm phụ phí mùa cao điểm; chưa gồm DEM/DET."
      },
      customs: {
        status: "cleared",
        declarationNo: "306123456789",
        type: "Xuất khẩu",
        office: "Chi cục Hải quan cửa khẩu Hải Phòng",
        submittedAt: "09/12/2026",
        clearedAt: "10/12/2026",
        note: "Luồng xanh, miễn kiểm hóa."
      },
      invoice: {
        invoiceNo: "INV-2612-001",
        issuedAt: "10/12/2026",
        dueDate: "25/12/2026",
        amount: 101500000,
        paidAmount: 0,
        payments: [],
        note: "Xuất hóa đơn sau khi có B/L; chưa thu."
      },
      tasks: [
        { id: "tk-201-1", title: "Xác nhận phương án roll tàu với khách", assignee: "Nguyễn Thu Hà", due: "10/12/2026", done: false },
        { id: "tk-201-2", title: "Gửi Pre-Alert + tracking link cho khách", assignee: "Lê Thị Mai", due: "11/12/2026", done: true },
        { id: "tk-201-3", title: "Kiểm tra phí THC so với rate card", assignee: "Lê Thị Mai", due: "12/12/2026", done: false }
      ],
      approvals: [
        { id: "ap-201-1", type: "Duyệt báo giá", title: "Duyệt báo giá QT-2612-001", target: "quote", requestedBy: "Nguyễn Thu Hà", status: "approved", decidedBy: "Trần Minh Quân", decidedAt: "09/12/2026", note: "Đã duyệt theo rate card." },
        { id: "ap-201-2", type: "Duyệt thanh toán", title: "Duyệt thanh toán hóa đơn INV-2612-001", target: "invoice", requestedBy: "Nguyễn Thu Hà", status: "pending", decidedBy: "", decidedAt: "", note: "Cần duyệt 2 cấp: Điều phối → Quản trị trước khi xác nhận thu tiền.", requiredLevels: 2, approvedLevel: 0, comments: [] }
      ]
    },
    {
      id: "SHP-261204",
      opsId: "ops-export",
      customer: "Dệt may Phương Đông",
      route: "Cái Mép → Hamburg",
      mode: "FCL 4×40'HC",
      service: "FCL export",
      incoterm: "FOB",
      etd: "12/12/2026",
      eta: "08/01/2027",
      owner: "Trần Minh Quân",
      cargo: "Áo jacket cotton",
      hsCode: "6201.92.00",
      cartons: 225,
      grossKg: 7420,
      cbm: 58.4,
      note: "Đang xử lý lệch Gross Weight/HS Code; cần C/O + phiếu kiểm nghiệm trước cut-off.",
      stage: "docs",
      createdAt: "09/12/2026",
      updatedAt: "10/12/2026",
      booking: {
        status: "confirmed",
        carrier: "COSCO Shipping Lines",
        bookingNo: "COSU-BKG-639182",
        vessel: "COSCO Aries",
        voyage: "058W",
        siCutoff: "10/12/2026 16:00",
        cfsCutoff: "10/12/2026 12:00",
        etd: "12/12/2026",
        eta: "08/01/2027",
        containers: [
          { type: "40'HC", qty: 4 }
        ],
        note: "Đã xác nhận chỗ; chờ hoàn tất chứng từ."
      },
      quote: {
        status: "accepted",
        quoteNo: "QT-2612-002",
        validUntil: "12/12/2026",
        currency: "VND",
        items: [
          { desc: "Ocean freight CMT → HAM", qty: 4, unit: "40'HC", unitPrice: 52000000 },
          { desc: "THC cảng đi", qty: 4, unit: "container", unitPrice: 2800000 },
          { desc: "Phí chứng từ (B/L, manifest)", qty: 1, unit: "lô", unitPrice: 1500000 },
          { desc: "Phí nâng hạ / CFS", qty: 4, unit: "container", unitPrice: 1200000 }
        ],
        note: "Khách chấp nhận; chưa phát hành hóa đơn."
      },
      customs: {
        status: "draft",
        declarationNo: "",
        type: "Xuất khẩu",
        office: "Chi cục Hải quan Cát Lái",
        submittedAt: "",
        clearedAt: "",
        note: "Chưa nộp tờ khai do còn lệch chứng từ."
      },
      invoice: {
        invoiceNo: "",
        issuedAt: "",
        dueDate: "",
        amount: 225500000,
        paidAmount: 0,
        payments: [],
        note: "Dự kiến phát hành sau khi có B/L."
      },
      tasks: [
        { id: "tk-204-1", title: "Sửa Gross Weight & HS Code trước 16:00", assignee: "Trần Minh Quân", due: "10/12/2026", done: false },
        { id: "tk-204-2", title: "Bổ sung C/O + phiếu kiểm nghiệm", assignee: "Lê Thị Mai", due: "10/12/2026", done: false },
        { id: "tk-204-3", title: "Kiểm tra test AZO/formaldehyde", assignee: "Vũ Thị Lan", due: "11/12/2026", done: true }
      ],
      approvals: [
        { id: "ap-204-1", type: "Duyệt tờ khai hải quan", title: "Duyệt tờ khai xuất khẩu SHP-261204", target: "customs", requestedBy: "Trần Minh Quân", status: "pending", decidedBy: "", decidedAt: "", note: "Chờ sửa lệch trọng lượng/HS trước khi duyệt.", comments: [{ id: "cmt-204-1", user: "Nguyễn Thu Hà", role: "staff", time: "10/12/2026 08:25", text: "Nhờ anh duyệt sớm để kịp cut-off SI 16:00." }] }
      ]
    },
    {
      id: "SHP-261211",
      opsId: "ops-export",
      customer: "An Cường Pro",
      route: "Cái Mép → Savannah",
      mode: "FCL 4×40'HC",
      service: "FCL export",
      incoterm: "CIF",
      etd: "18/12/2026",
      eta: "20/01/2027",
      owner: "Lê Thị Mai",
      cargo: "Nội thất gỗ",
      hsCode: "9403.60.00",
      cartons: 320,
      grossKg: 21400,
      cbm: 96.0,
      note: "Hàng gỗ: cần kiểm dịch thực vật + hun trùng trước khi đóng hàng.",
      stage: "booking",
      createdAt: "10/12/2026",
      updatedAt: "10/12/2026",
      booking: {
        status: "requested",
        carrier: "CMA CGM",
        bookingNo: "CMA-BKG-261211",
        vessel: "",
        voyage: "",
        siCutoff: "15/12/2026 16:00",
        cfsCutoff: "15/12/2026 12:00",
        etd: "18/12/2026",
        eta: "20/01/2027",
        containers: [
          { type: "40'HC", qty: 4 }
        ],
        note: "Đã gửi yêu cầu booking, chờ hãng tàu xác nhận."
      },
      quote: {
        status: "sent",
        quoteNo: "QT-2612-003",
        validUntil: "16/12/2026",
        currency: "VND",
        items: [
          { desc: "Ocean freight CMT → SAV", qty: 4, unit: "40'HC", unitPrice: 55000000 },
          { desc: "THC cảng đi", qty: 4, unit: "container", unitPrice: 2800000 },
          { desc: "Phí chứng từ (B/L, manifest)", qty: 1, unit: "lô", unitPrice: 1500000 },
          { desc: "Phí nâng hạ / CFS", qty: 4, unit: "container", unitPrice: 1200000 }
        ],
        note: "Đã gửi khách, chờ phản hồi."
      },
      customs: {
        status: "draft",
        declarationNo: "",
        type: "Xuất khẩu",
        office: "",
        submittedAt: "",
        clearedAt: "",
        note: ""
      },
      invoice: {
        invoiceNo: "",
        issuedAt: "",
        dueDate: "",
        amount: 0,
        paidAmount: 0,
        payments: [],
        note: ""
      },
      tasks: [
        { id: "tk-211-1", title: "Gửi yêu cầu booking hãng tàu", assignee: "Lê Thị Mai", due: "10/12/2026", done: true },
        { id: "tk-211-2", title: "Xác nhận giá với khách", assignee: "Lê Thị Mai", due: "12/12/2026", done: false }
      ],
      approvals: [
        { id: "ap-211-1", type: "Duyệt báo giá", title: "Duyệt báo giá QT-2612-003", target: "quote", requestedBy: "Lê Thị Mai", status: "pending", decidedBy: "", decidedAt: "", note: "" }
      ]
    },
    {
      id: "IMP-261198",
      opsId: "ops-import",
      customer: "Dệt may Sông Hồng",
      route: "Ningbo → Hải Phòng",
      mode: "LCL",
      service: "LCL consol",
      incoterm: "FOB",
      etd: "28/11/2026",
      eta: "11/12/2026",
      owner: "Phạm Văn Dũng",
      cargo: "Vải cotton",
      hsCode: "5208.12.00",
      cartons: 86,
      grossKg: 1240,
      cbm: 4.8,
      note: "LCL ghép consol; hồ sơ đã đóng.",
      stage: "closed",
      createdAt: "25/11/2026",
      updatedAt: "11/12/2026",
      booking: {
        status: "confirmed",
        carrier: "SITC",
        bookingNo: "SITC-BKG-261198",
        vessel: "SITC Qingdao",
        voyage: "2611N",
        siCutoff: "27/11/2026 17:00",
        cfsCutoff: "28/11/2026 12:00",
        etd: "28/11/2026",
        eta: "11/12/2026",
        containers: [
          { type: "40'HC (consol)", qty: 1 }
        ],
        note: "Đã ghép consol, CFS seal HQ-889201."
      },
      quote: {
        status: "accepted",
        quoteNo: "QT-2611-018",
        validUntil: "28/11/2026",
        currency: "VND",
        items: [
          { desc: "LCL ocean freight NGB → HPH", qty: 4.8, unit: "CBM", unitPrice: 3800000 },
          { desc: "CFS / đóng ghép", qty: 4.8, unit: "CBM", unitPrice: 350000 },
          { desc: "THC cảng đích", qty: 1, unit: "lô", unitPrice: 2800000 },
          { desc: "Phí chứng từ (HBL/DO)", qty: 1, unit: "lô", unitPrice: 1200000 }
        ],
        note: "Đã chấp nhận."
      },
      customs: {
        status: "cleared",
        declarationNo: "306198765432",
        type: "Nhập khẩu",
        office: "Chi cục Hải quan cửa khẩu Hải Phòng",
        submittedAt: "09/12/2026",
        clearedAt: "10/12/2026",
        note: "Đã thông quan."
      },
      invoice: {
        invoiceNo: "INV-2611-018",
        issuedAt: "11/12/2026",
        dueDate: "20/12/2026",
        amount: 23920000,
        paidAmount: 23920000,
        payments: [
          { id: "pay-198-1", date: "11/12/2026", amount: 23920000, method: "Chuyển khoản", ref: "FT2612110018" }
        ],
        note: "Đã thu đủ."
      },
      tasks: [
        { id: "tk-198-1", title: "Nhận HBL & đối chiếu packing list", assignee: "Phạm Văn Dũng", due: "27/11/2026", done: true },
        { id: "tk-198-2", title: "Nộp tờ khai hải quan", assignee: "Vũ Thị Lan", due: "09/12/2026", done: true },
        { id: "tk-198-3", title: "Xuất hóa đơn & thu tiền", assignee: "Lê Thị Mai", due: "11/12/2026", done: true }
      ],
      approvals: [
        { id: "ap-198-1", type: "Duyệt thanh toán", title: "Duyệt thu đủ công nợ INV-2611-018", target: "invoice", requestedBy: "Lê Thị Mai", status: "approved", decidedBy: "Trần Minh Quân", decidedAt: "11/12/2026", note: "" }
      ]
    },
    {
      id: "IMP-261205",
      opsId: "ops-import",
      customer: "An Phát Logistics",
      route: "Busan → Hải Phòng",
      mode: "FCL 2×40'HC",
      service: "FCL import",
      incoterm: "FOB",
      etd: "09/12/2026",
      eta: "15/12/2026",
      owner: "Vũ Thị Lan",
      cargo: "Linh kiện ô tô",
      hsCode: "8708.99.00",
      cartons: 410,
      grossKg: 15200,
      cbm: 66.0,
      note: "Chờ bổ sung C/O trước khi thông quan.",
      stage: "customs",
      createdAt: "06/12/2026",
      updatedAt: "10/12/2026",
      booking: {
        status: "confirmed",
        carrier: "Maersk Line",
        bookingNo: "MAEU-BKG-261205",
        vessel: "Maersk Stralsund",
        voyage: "461S",
        siCutoff: "08/12/2026 16:00",
        cfsCutoff: "09/12/2026 12:00",
        etd: "09/12/2026",
        eta: "15/12/2026",
        containers: [
          { type: "40'HC", qty: 2 }
        ],
        note: ""
      },
      quote: {
        status: "accepted",
        quoteNo: "QT-2612-005",
        validUntil: "10/12/2026",
        currency: "VND",
        items: [
          { desc: "Ocean freight PUS → HPH", qty: 2, unit: "40'HC", unitPrice: 30000000 },
          { desc: "THC cảng đích", qty: 2, unit: "container", unitPrice: 2800000 },
          { desc: "Phí chứng từ (B/L, DO)", qty: 1, unit: "lô", unitPrice: 1500000 }
        ],
        note: ""
      },
      customs: {
        status: "submitted",
        declarationNo: "306888888888",
        type: "Nhập khẩu",
        office: "Chi cục Hải quan cửa khẩu Hải Phòng",
        submittedAt: "10/12/2026",
        clearedAt: "",
        note: "Đã nộp tờ khai, chờ bổ sung C/O."
      },
      invoice: {
        invoiceNo: "",
        issuedAt: "",
        dueDate: "",
        amount: 67100000,
        paidAmount: 0,
        payments: [],
        note: ""
      },
      tasks: [
        { id: "tk-205-1", title: "Bổ sung C/O trước khi nộp tờ khai", assignee: "Vũ Thị Lan", due: "13/12/2026", done: false },
        { id: "tk-205-2", title: "Chuẩn bị hồ sơ tờ khai hải quan", assignee: "Vũ Thị Lan", due: "10/12/2026", done: true }
      ],
      approvals: [
        { id: "ap-205-1", type: "Khác", title: "Duyệt bổ sung C/O trước khi thông quan", target: "", requestedBy: "Vũ Thị Lan", status: "pending", decidedBy: "", decidedAt: "", note: "" }
      ]
    }
  ],

  // ==========================================================================
  // Phase 1.12 — Phân quyền mô phỏng: Quản trị / Nhân viên (không phải đăng nhập thật)
  // ==========================================================================
  authRoles: {
    admin: {
      id: "admin",
      label: "Quản trị",
      description: "Toàn quyền: xem, thêm, sửa, xoá, duyệt, thanh toán, cấu hình workflow.",
      permissions: ["*"]
    },
    staff: {
      id: "staff",
      label: "Nhân viên",
      description: "Xem tất cả; thêm/sửa lô hàng, booking, báo giá, tờ khai, công việc; tick giấy tờ & ghi nhận cut-off. Không được xoá, duyệt, sửa hóa đơn/thanh toán, chốt Debit Note hay đổi workflow.",
      permissions: [
        "shipment.view",
        "shipment.create",
        "shipment.edit",
        "booking.edit",
        "quote.edit",
        "customs.edit",
        "task.manage",
        "approval.request",
        "contacts.edit",
        "container.edit",
        "cutoff.mark",
        "compliance.mark"
      ]
    }
  },
  authUsers: [
    { id: "u-admin", name: "Trần Minh Quân", role: "admin", title: "Quản trị hệ thống" },
    { id: "u-staff-ha", name: "Nguyễn Thu Hà", role: "staff", title: "Nhân viên điều hành" },
    { id: "u-staff-lan", name: "Vũ Thị Lan", role: "staff", title: "Nhân viên chứng từ" }
  ],
  authPermissions: [
    { key: "shipment.view", label: "Xem lô hàng & nghiệp vụ", group: "Lô hàng" },
    { key: "shipment.create", label: "Tạo lô hàng", group: "Lô hàng" },
    { key: "shipment.edit", label: "Sửa lô hàng", group: "Lô hàng" },
    { key: "shipment.delete", label: "Xoá lô hàng", group: "Lô hàng" },
    { key: "booking.edit", label: "Sửa booking", group: "Lô hàng" },
    { key: "quote.edit", label: "Sửa báo giá", group: "Lô hàng" },
    { key: "customs.edit", label: "Sửa tờ khai hải quan", group: "Lô hàng" },
    { key: "invoice.edit", label: "Sửa hóa đơn", group: "Tài chính" },
    { key: "payment.add", label: "Ghi nhận / xoá thanh toán", group: "Tài chính" },
    { key: "task.manage", label: "Thêm / sửa / xoá công việc", group: "Công việc & duyệt" },
    { key: "approval.request", label: "Gửi yêu cầu duyệt", group: "Công việc & duyệt" },
    { key: "approval.decide", label: "Duyệt / từ chối yêu cầu", group: "Công việc & duyệt" },
    { key: "debit.approve", label: "Chốt duyệt Debit Note", group: "Cước & Debit" },
    { key: "contacts.edit", label: "Thêm / sửa liên hệ", group: "Danh bạ" },
    { key: "contacts.delete", label: "Xoá liên hệ", group: "Danh bạ" },
    { key: "container.edit", label: "Thêm / sửa container", group: "Container" },
    { key: "container.delete", label: "Xoá container", group: "Container" },
    { key: "workflow.toggle", label: "Bật / tắt quy trình tự động", group: "Workflow" },
    { key: "cutoff.mark", label: "Ghi nhận hàng hoá / chứng từ cut-off", group: "Chứng từ" },
    { key: "compliance.mark", label: "Tick giấy tờ tuân thủ", group: "Chứng từ" }
  ],

  // Phase 1.13 — Lịch sử thao tác hồ sơ lô hàng (audit log mô phỏng, lưu RAM)
  coreAuditLog: [
    { id: "lg-001", time: "10/12/2026 09:40", user: "Nguyễn Thu Hà", role: "staff", shipmentId: "SHP-261201", action: "Lưu booking", detail: "Xác nhận booking MAEU-BKG-8821401 — Maersk Stralsund 461S." },
    { id: "lg-002", time: "10/12/2026 08:55", user: "Trần Minh Quân", role: "admin", shipmentId: "SHP-261201", action: "Duyệt yêu cầu", detail: "Duyệt báo giá QT-2612-001." },
    { id: "lg-003", time: "10/12/2026 08:20", user: "Nguyễn Thu Hà", role: "staff", shipmentId: "SHP-261204", action: "Gửi yêu cầu duyệt", detail: "Duyệt tờ khai xuất khẩu SHP-261204." },
    { id: "lg-004", time: "10/12/2026 08:05", user: "Lê Thị Mai", role: "staff", shipmentId: "SHP-261211", action: "Gửi yêu cầu duyệt", detail: "Duyệt báo giá QT-2612-003." },
    { id: "lg-005", time: "11/12/2026 10:15", user: "Lê Thị Mai", role: "staff", shipmentId: "IMP-261198", action: "Ghi nhận thanh toán", detail: "Thu đủ 23.920.000 VNĐ — INV-2611-018." },
    { id: "lg-006", time: "10/12/2026 14:10", user: "Vũ Thị Lan", role: "staff", shipmentId: "IMP-261205", action: "Lưu tờ khai hải quan", detail: "Nộp tờ khai 306888888888 — chờ bổ sung C/O." }
  ],

  // Phase 1.14 — Rate card mẫu để gợi ý báo giá (lưu RAM)
  rateCardTemplates: [
    { id: "rc-fcl20", mode: "FCL 20'DC", kind: "fcl", unit: "20'DC", containers: 1, oceanUnitPrice: 28000000, thcUnitPrice: 2800000, cfsUnitPrice: 1200000, docsFee: 1500000, effective: "Q4/2026", note: "Rate card mẫu — tuyến Hải Phòng/Cái Mép; chưa gồm DEM/DET và phụ phí mùa cao điểm." },
    { id: "rc-fcl40", mode: "FCL 40'HC", kind: "fcl", unit: "40'HC", containers: 1, oceanUnitPrice: 46000000, thcUnitPrice: 2800000, cfsUnitPrice: 1200000, docsFee: 1500000, effective: "Q4/2026", note: "Rate card mẫu — tuyến Hải Phòng/Cái Mép; chưa gồm DEM/DET và phụ phí mùa cao điểm." },
    { id: "rc-fcl2x40", mode: "FCL 2×40'HC", kind: "fcl", unit: "40'HC", containers: 2, oceanUnitPrice: 46000000, thcUnitPrice: 2800000, cfsUnitPrice: 1200000, docsFee: 1500000, effective: "Q4/2026", note: "Rate card mẫu — tuyến Hải Phòng/Cái Mép; chưa gồm DEM/DET và phụ phí mùa cao điểm." },
    { id: "rc-fcl3x40", mode: "FCL 3×40'HC", kind: "fcl", unit: "40'HC", containers: 3, oceanUnitPrice: 46000000, thcUnitPrice: 2800000, cfsUnitPrice: 1200000, docsFee: 1500000, effective: "Q4/2026", note: "Rate card mẫu — tuyến Hải Phòng/Cái Mép; chưa gồm DEM/DET và phụ phí mùa cao điểm." },
    { id: "rc-fcl4x40", mode: "FCL 4×40'HC", kind: "fcl", unit: "40'HC", containers: 4, oceanUnitPrice: 52000000, thcUnitPrice: 2800000, cfsUnitPrice: 1200000, docsFee: 1500000, effective: "Q4/2026", note: "Rate card mẫu — tuyến Hải Phòng/Cái Mép; chưa gồm DEM/DET và phụ phí mùa cao điểm." },
    { id: "rc-lcl", mode: "LCL", kind: "lcl", unit: "CBM", oceanUnitPrice: 3800000, cfsUnitPrice: 350000, thcFee: 2800000, docsFee: 1200000, effective: "Q4/2026", note: "Rate card mẫu LCL — tính theo CBM thực tế của lô; chưa gồm DEM/DET." },
    { id: "rc-air", mode: "Air freight", kind: "air", unit: "kg", oceanUnitPrice: 120000, docsFee: 800000, effective: "Q4/2026", note: "Rate card mẫu hàng không — tính theo Gross kg; chưa gồm phụ phí nhiên liệu/security." },
    { id: "rc-road", mode: "Road", kind: "road", unit: "chuyến", oceanUnitPrice: 12000000, docsFee: 300000, effective: "Q4/2026", note: "Rate card mẫu đường bộ — giá trọn chuyến; chưa gồm chờ xe/lưu ca." }
  ],

  liveActivityFeed: [
    { time: "08:35", agent: "Kiểm tra POD", text: "Đọc ảnh phiếu POD chuyến TRK-29H-44108 → Phát hiện thiếu 2 thùng, tự động mở Claim #CLM-2026-084.", type: "danger" },
    { time: "08:20", agent: "Đối soát chứng từ", text: "Rà soát bộ chứng từ SHP-261204 (Hamburg): Khoanh đỏ lệch 120 kg Gross Weight & sai HS Code trước giờ Cut-off.", type: "warning" },
    { time: "08:05", agent: "Kiểm toán cước", text: "Kiểm toán xong Debit Note #089 (CMA CGM): Phát hiện tính vượt 42,8 Triệu VNĐ → Đã tạm giữ lệnh chi.", type: "warning" },
    { time: "07:42", agent: "Theo dõi DEM/DET", text: "Cảnh báo 3 container lô IMP-261202 còn 36h miễn phí lưu bãi tại Hải Phòng → Đã đẩy lệnh ưu tiên Ops.", type: "info" },
    { time: "Hôm qua", agent: "Pre-Alert CSKH", text: "Tự động gửi 14 email Pre-Alert & Arrival Notice kèm tracking link cho khách hàng xuất nhập khẩu.", type: "success" }
  ]
};
