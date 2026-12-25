# Brief cho phiên làm việc mới

Bạn đang tiếp tục dự án **LogiAI OS** — web demo logistics/XNK tiếng Việt, chạy tĩnh trên GitHub Pages.

## Thông tin nguồn

- Nguồn gốc tham khảo: `sunlight3d/ColeVN` (thư mục `logiai-demo/`) — **không phải repo của bạn**, chỉ dùng để đối chiếu baseline.
- Live bản gốc: `https://sunlight3d.github.io/ColeVN/logiai-demo/`
- Repo GitHub (private): https://github.com/nmtuan201091/tuan-forward — nhánh `main`, remote `origin`; clone: `gh repo clone nmtuan201091/tuan-forward` (hoặc `git clone https://github.com/nmtuan201091/tuan-forward.git`).
- Gói handoff: thư mục chứa file này (`TRANG-THAI-BAN-GIAO.md`, `README.md`, `HANDOFF.md`, `NEXT-STEPS.md`, `QA-CHECKLIST.md`, `HUONG-DAN-THAO-TAC.md`, `PROMPT-TIEP-THEO.txt`, `references/glassmorphism-SKILL.md`, `redesigned/`, `baseline/`, `assets/qa/`, `scripts/`).
- Cập nhật gần nhất: 25/12/2026 (Phase 1.8 → 1.14: Glassmorphism, tính cước/soát giấy tờ, cảnh báo cut-off, nghiệp vụ lõi lô hàng, phân quyền Quản trị/Nhân viên, số chứng từ tự động/in PDF/CSV/lịch sử, nhập CSV/rate card/xuất lịch sử/dọn dữ liệu mẫu **đã xong**; đã push repo private `nmtuan201091/tuan-forward` (nhánh `main`)).

## Hiện trạng

- `baseline/` là 4 file gốc tải từ GitHub Pages, không sửa.
- `redesigned/` là bản giai đoạn 1 + Phase 1.2 → 1.8:
  - Giao diện hiện tại **Glassmorphism xanh dương nhạt** (Phase 1.8): `glass.css` nạp sau `theme.css` (thứ tự `styles.css` → `theme.css` → `glass.css`); nền gradient xanh dương nhạt + blob sáng; card kính `rgba(255,255,255,0.14)` + `backdrop-filter: blur(20px)` + viền sáng 1px + bo góc 20px + shadow mềm; chữ trắng/hệ trắng; có lớp tint xanh đậm (0.54) để đảm bảo contrast. `brutal.css` (Brutalism Phase 1.6) vẫn còn trong thư mục để rollback nhưng **không được nạp** trong `index.html`. **8 màn**: Tổng quan, **Lô hàng & Booking**, Chứng từ XNK & Tracking, Kiểm soát cước & Debit, Đánh giá nhà vận chuyển, **Danh bạ**, POD/Container & Claims, Quy trình tự động hóa.
  - Dashboard có bảng “Lô hàng cần xử lý hôm nay” (9 shipments, lọc theo 3 mảng).
  - Topbar có badge **“Bản mô phỏng”**; nút gửi là “Mô phỏng gửi…”, modal có ghi chú không gửi thật.
  - Mobile có nút menu `#btnMenu` + `#sidebarBackdrop`; topbar không sticky ở mobile.
  - Copy “AI” chung chung đã dọn; giữ thương hiệu LogiAI.
  - Inline style trong `app.js` chỉ còn 3 (dữ liệu động).
  - **Phase 1.3:** màn Chứng từ có card “Tải chứng từ / hóa đơn lên” (kéo-thả + chọn tệp, xem trước, xoá, đưa vào ô đối chiếu; tệp lưu RAM) và card “Hộp thư chứng từ (Mô phỏng)” (3 email mẫu, 5 tệp đính kèm, nút Lấy tệp/Quét hộp thư). Chưa upload lên server, chưa OCR thật, chưa gọi mail API thật.
  - **Phase 1.4:** card “Tra cứu hành trình tàu & chuyến” trong màn Chứng từ: nhập tên tàu/IMO/MMSI/số chuyến/số B/L/mã lô, **5 chuyến mẫu** (Maersk Stralsund 461S, COSCO Aries 058W, SITC Haiphong 2612S, CMA CGM Marco Polo 0FL9RW1MA, SITC Qingdao 2611N cho LCL), kết quả gồm vị trí, lịch trình cảng, mốc hành trình, link MarineTraffic/VesselFinder; bảng tracking có link tàu theo lô. Dữ liệu mẫu (`DATA.vesselTracking`); điểm nối API thật `DATA.trackingApiBase` (mặc định rỗng) → `GET {base}/tracking?q=…`, lỗi thì fallback mẫu.
  - **Phase 1.5:** tab “Danh bạ” (nhóm sidebar “Danh mục & Liên hệ”, `data-view="contacts"`, badge `#navContactCount`): 17 liên hệ mẫu trong `DATA.contacts`; KPI; tìm kiếm; lọc nhóm (Tất cả/Khách hàng/Hãng tàu & Nhà xe/Đại lý & Kho/Nội bộ); bảng có `tel:`/`mailto:`; modal chi tiết; thêm/sửa form validate; xoá; xuất CSV thật (`danh-ba-lien-he.csv`). Thêm/sửa/xoá lưu RAM.
  - **Phase 1.7:** card “Phân bổ Container / Seal & Chuyến tàu” trong màn Chứng từ: FCL mẫu `SHP-261201` (2 container MSKU9042189/MSKU9042194 + shipper seal + Maersk Stralsund 461S), LCL mẫu `IMP-261198` (mảng Nhập khẩu; HBL SITC26LCL0712, 3 HBL ghép trong consol, container SITU9042180 + CFS seal HQ-889201, SITC Qingdao 2611N); form thêm/sửa có validate ISO 6346 + chống trùng số container; nút “Tra cứu tàu” theo chuyến; `DATA.containerAllocations`; lưu RAM. Thêm chuyến mẫu thứ 5 SITC Qingdao 2611N vào `vesselTracking`.
  - **Phase 1.8:** `glass.css` (~1.000 dòng) phủ toàn bộ component; đổi màu SVG OTIF/trend drawer + icon inline trong `app.js` sang palette trắng/xanh nhạt; `legend-swatch` đồng bộ; sửa badge phân bổ hết `undefined`; ảnh `glass-*` (34 ảnh unique: 21 ảnh view 7×3 + 15 ảnh trạng thái; 2 ảnh contacts-1440/390 trùng tên được ảnh trạng thái ghi đè).
  - **Phase 1.9:** trong màn Chứng từ thêm 2 card: `#cargoCalcCard` (tính cước khối lượng thực vs thể tích quy đổi: 4 chế độ — biển LCL 1 CBM = 1.000 kg, hàng không 6.000 cm³/kg ≈ 166,67 kg/CBM, đường bộ 1 CBM = 333 kg, chuyển phát nhanh 5.000 cm³/kg = 200 kg/CBM; chọn khách đã có CBM hoặc nhập D×R×C cm/kiện; nút “Lấy số liệu từ Packing List” bóc Total Cartons/Gross Weight/Volume/D×R×C từ `#docRawInput`; nút “Điền số mẫu”; so sánh khối lượng thực vs trọng lượng thể tích; bên lớn hơn quyết định tính theo kg × đơn giá/kg hay CBM × đơn giá/CBM; đơn giá nhập tay; kết quả `#calcResult`) và `#complianceCard` (13 nhóm hàng `DATA.cargoProfiles`, 17 loại giấy tờ `DATA.complianceDocTypes`; tự nhận diện nhóm hàng theo từ khóa; tự dò giấy tờ từ nội dung chứng từ + tên tệp đã tải lên; cảnh báo còn thiếu; tick tay giấy tờ đã có; kết quả `#complianceResult`). Dữ liệu/quy tắc là mô phỏng, lưu RAM; đã thêm 2 check E2E; ảnh trạng thái mới `glass-cargo-calc-1440.png`.
  - **Phase 1.10:** card `#cutOffCard` trong màn Chứng từ — cảnh báo cut-off CFS/SI cho 5 lô mẫu (`DATA.cutOffDeadlines`: SHP-261201/204/211 export, IMP-261198/202 import), mốc giờ mô phỏng `DATA.cutOffDemoNow = "10/12/2026 10:30"`. Bảng theo mảng đang chọn: CFS cut-off + đếm ngược, SI cut-off + đếm ngược, Hàng hoá (đã cập nhật = có phân bổ container hoặc bấm “Ghi nhận hàng hoá”), Chứng từ (theo `state.cutOffDocsMarked`), cảnh báo đỏ khi quá hạn / vàng khi còn ≤24 giờ hoặc chưa cập nhật, nút “Ghi nhận hàng hoá”/“Ghi nhận chứng từ” cập nhật ngay bảng + `#cutOffBadge`; toast lưu RAM. Đã thêm 1 check E2E (tổng 27).
  - **Phase 1.11:** màn thứ 8 **Lô hàng & Booking** (`data-view="shipments"`, badge `#navShipmentCount`): 5 hồ sơ mẫu (`DATA.coreShipments`: SHP-261201/204/211, IMP-261198/205), 4 KPI (tổng lô, đang xử lý, chờ duyệt, công nợ), tìm kiếm + lọc 8 chặng, bảng 7 cột; **CRUD lô hàng** (modal `#shipmentForm` validate khách/tuyến/ETD-ETA dd/mm/yyyy/số kiện-kg-CBM ≥ 0; mã tự sinh `SHP-/IMP-/DOM-` từ 261231; đồng bộ queue `DATA.shipments`); hồ sơ 6 tab: Tổng quan, Booking (trạng thái/hãng tàu/số booking/tàu-chuyến/cut-off/container), Báo giá (dòng phí thêm-xoá-sửa, tổng VNĐ), Tờ khai hải quan, Hóa đơn & thanh toán (trạng thái tự suy, lịch sử payments, “Thu đủ”), Công việc & duyệt (task, yêu cầu duyệt, Duyệt/Từ chối tự cập nhật quote/customs); chuyển 8 chặng `new→booking→docs→customs→transit→delivered→billed→closed` có guard (booking confirmed / có số tờ khai / tờ khai cleared / có số HĐ+giá trị / thu đủ) + nút lùi chặng + toast lý do. Toàn bộ lưu RAM.
- Kiểm thử: `smoke-test.cjs` PASS (assert `glass.css` sau `theme.css`, không nạp `brutal.css`, data 4 modes / 13 profiles / 17 doc types / 5 cut-off entries / 8 stages / 5 core shipments + code/class), `glass-audit.cjs` **11/11 states PASS** (8 view + modal + drawer + copilot), `visual-qa.cjs --tag glass` không lỗi console/tràn ngang (8 màn × 3 viewport), `e2e-test.cjs` **30/30 PASS**, `qa-states.cjs --tag glass` 17 ảnh trạng thái (38 ảnh `glass-*` unique), `contrast-audit.cjs` 0 phần tử dưới 3:1 (31/1.483 dưới AA, ≥4.03:1); `brutal-audit.cjs` chỉ còn là audit lịch sử cho lớp Brutalism (không nạp).
  - **Phase 1.12:** phân quyền mô phỏng Quản trị / Nhân viên — `DATA.authRoles` (admin `*`; staff 12 quyền), `DATA.authUsers` (Trần Minh Quân admin; Nguyễn Thu Hà, Vũ Thị Lan staff), `DATA.authPermissions` (20 quyền); sidebar `.auth-box` (`#authUserSelect`, `#btnAuthInfo` “Xem quyền”, `#authPermNote`), topbar `#authRoleBadge`; `can(perm)`/`requirePermission()` guard trong handler + disable/title trên nút xoá lô/liên hệ/container, sửa hóa đơn & thanh toán, duyệt/từ chối, chốt Debit Note, toggle workflow; Nhân viên vẫn sửa lô/booking/báo giá/tờ khai, task, gửi duyệt, thêm/sửa liên hệ & container, tick giấy tờ, ghi nhận cut-off, chạy audit/thử workflow. Modal ma trận quyền.
- Kiểm thử: `smoke-test.cjs` PASS (assert `glass.css` sau `theme.css`, không nạp `brutal.css`, data 4 modes / 13 profiles / 17 doc types / 5 cut-off entries / 8 stages / 5 core shipments / RBAC / 8 rate card + code/class), `glass-audit.cjs` **11/11 states PASS** (8 view + modal + drawer + copilot), `visual-qa.cjs --tag glass` không lỗi console/tràn ngang (8 màn × 3 viewport), `e2e-test.cjs` **35/35 PASS** (thêm RBAC + import/rate card/lịch sử), `qa-states.cjs --tag glass` 20 ảnh trạng thái (41 ảnh `glass-*` unique), `contrast-audit.cjs` 0 phần tử dưới 3:1 (39/1.519 dưới AA, ≥4.03:1); `brutal-audit.cjs` chỉ còn là audit lịch sử cho lớp Brutalism (không nạp).
  - **Phase 1.13:** tự sinh số chứng từ khi để trống lúc lưu (`autoCoreDocNumber`: BKG-/QT-/TK-/INV-2612-xxx; bộ đếm `state.nextDocSeq`=101, tránh trùng, vẫn cho nhập số thật); in/Lưu PDF báo giá & hóa đơn (`openPrintDoc` → modal phiếu trắng `#printArea.print-doc` + `#btnDoPrint` → `window.print()`, CSS `@media print`; nút `#btnPrintQuote`/`#btnPrintInvoice`); xuất CSV lô hàng theo bộ lọc (`#btnExportShipments`, `lo-hang.csv`, 25 cột, UTF-8 BOM); lịch sử thao tác `DATA.coreAuditLog` + `state.coreAuditLog`, `logCoreAction()` (time thực, user+role, action, detail) ghi mọi thao tác hồ sơ, tab “Lịch sử” (`data-ship-tab="history"`, `renderShipHistoryTab`). Đã thêm 2 check E2E (tổng 33).
  - **Phase 1.14:** nhập CSV lô hàng (`#btnImportShipments` + `#shipCsvInput`, `parseCsvText`, `isValidDdMmYyyy`, modal kết quả lỗi theo dòng, tải mẫu `#btnTemplateShipments` → `mau-nhap-lo-hang.csv`, tạo lô stage new + queue + lịch sử); rate card `DATA.rateCardTemplates` 8 mẫu + `buildRateCardQuote` + nút `#btnQuoteFromRateCard` (SHP-261211 237.5M → 225.5M); xuất CSV lịch sử `#btnExportShipHistory`; dọn ETD/ETA SHP-261201 (14/12 → 06/01/2027) & tuyến DN-2026-089 (CMT → SAV); thêm 2 E2E (tổng 35).
- **Chưa commit/push; chưa có backend/DB.** Phase 2 chưa được chọn.

## Định hướng người dùng đã chốt (mới nhất thắng)

- Người dùng nhận xét bản gốc **“nhìn vẫn AI lắm”** → cần giao diện giống sản phẩm vận hành thật.
- Giai đoạn 1.2: ERP logistics trung tính (nền trắng/xám, nhấn navy) — nền tảng `theme.css`.
- Phase 1.6: **Brutalism** (`brutal.css`) — đã bị thay thế bởi Phase 1.8, giữ file để rollback.
- **Phase 1.8 (đã hoàn thành local): Glassmorphism, màu chủ đạo xanh dương nhạt nhạt** — theo skill glassmorphism: nền gradient bắt buộc, card kính trắng mờ + blur ≥15–20px + viền sáng 1px + bo góc 20px + shadow mềm, chữ trắng/hệ trắng (không chữ đen thuần). Xem `references/glassmorphism-SKILL.md`, `TRANG-THAI-BAN-GIAO.md` mục 3, `NEXT-STEPS.md` mục 1.6, `PROMPT-TIEP-THEO.txt` (PROMPT D cho việc tiếp theo).
- Giữ nguyên logic các màn cũ; hiện có **8 màn** (7 màn trước + Lô hàng & Booking thêm Phase 1.11).
- Ngôn ngữ làm việc: tiếng Việt.
- **Không tự commit/push** nếu người dùng chưa yêu cầu.

## Ràng buộc kỹ thuật

- Vanilla JS: `index.html` nạp `data.js` rồi `app.js`; `app.js` là IIFE, render bằng template string + `innerHTML`, state trong RAM.
- Dữ liệu: `window.LOGI_DATA` trong `data.js`; `shipments` có `opsId` để lọc theo mảng.
- Không phá các selector/ID chính: `#sidebarNav .nav-item`, `#pageContent`, `#opsSelect`, `#topbarOpsBadge`, `#badgeRisks`, `#btnRunLiveSim`, `#btnOpenCopilotTop`, `#carrierDrawer`, `#closeDrawerBtn`, `#actionModal`, `#closeModalBtn`, `#copilotFab`, `#copilotWindow`, `#closeCopilotBtn`, `#copilotPrompts .prompt-chip`, `#copilotForm`, `#copilotInput`, `#copilotMessages`, `#toastContainer`, `#btnGoDocs`, và các selector mới `#btnMenu`, `#sidebarBackdrop`, `#demoBadge`.
- Selector Phase 1.3: `#uploadDropzone`, `#docFileInput`, `#uploadedDocsList`, `#uploadedDocsCount`, `#btnClearUploads`, `#btnFetchMail`, `.btn-fetch-mail`, `.doc-preview-btn`, `.doc-use-btn`, `.doc-remove-btn`, `#docTextPreview`.
- Selector Phase 1.4: `#vesselTrackCard`, `#vesselTrackInput`, `#btnTrackVessel`, `#vesselTrackResult`, `.vessel-sample-chip`, `.vessel-row-track`, `.vessel-result`, `.vessel-ext-links`.
- Selector Phase 1.5: `#navContactCount`, `#btnAddContact`, `#btnExportContacts`, `#contactSearchInput`, `#contactResultCount`, `.contact-filter-btn`, `.contact-view-btn`, `.contact-edit-btn`, `.contact-delete-btn`, `#contactForm`, `#cfName`, `#cfError`, `#btnSaveContact`, `#btnCancelContact`, `#btnClearContactFilter`.
- Selector Phase 1.7: `#allocCard`, `#allocShipmentSelect`, `#btnAddContainer`, `.alloc-container-table`, `.alloc-consol-table`, `.alloc-track-btn`, `.alloc-edit-btn`, `.alloc-delete-btn`, `#containerForm`, `#ctNo`, `#ctType`, `#ctSeal`, `#ctSealType`, `#ctSealBy`, `#ctCustomsSeal`, `#ctVgm`, `#ctVoyage`, `#ctGateIn`, `#ctStatus`, `#ctError`, `#btnSaveContainer`, `#btnCancelContainer`.
- Selector Phase 1.9: `#cargoCalcCard`, `#calcMode`, `#calcVolumeMode`, `#calcGross`, `#calcCartons`, `#calcCbm`, `#calcCbmRow`, `#calcDimL`, `#calcDimW`, `#calcDimH`, `#calcDimsRow`, `#calcRateKg`, `#calcRateCbm`, `#btnParsePackingList`, `#btnSampleCalc`, `#calcResult`, `#complianceCard`, `#complianceCargoSelect`, `#complianceResult`, `.compliance-check[data-doc-key]`, `.compliance-item`, `.calc-result`; data: `DATA.cargoCalcOptions`, `DATA.cargoCalcSample`, `DATA.cargoProfiles`, `DATA.complianceDocTypes`.
- Selector Phase 1.10: `#cutOffCard`, `#cutOffBadge`, `#cutOffBody`, `.cutoff-table`, `.cutoff-alert.is-warning/.is-danger`, `[data-cutoff-action="cargo"|"docs"][data-cutoff-id]`; data: `DATA.cutOffDemoNow`, `DATA.cutOffDeadlines` (5 lô; `cfsCutoff`, `siCutoff`, `docsUpdated`, `docsNote`).
- Selector Phase 1.11: nav `.nav-item[data-view="shipments"]` + `#navShipmentCount`; `#shipSearchInput`, `#shipStageFilter`, `#btnAddShipment`, `.ship-core-table`, `.ship-open-btn/.ship-edit-btn/.ship-delete-btn[data-ship-id]`, `#shipDetailCard`, `.ship-step`, `.ship-tab[data-ship-tab]`, `#btnShipMoveNext/#btnShipMoveBack/#btnShipEditDetail`, `#shipTabBody`; form `#shipmentForm`, `#sfOps/#sfService/#sfCustomer/#sfRoute/#sfMode/#sfIncoterm/#sfOwner/#sfEtd/#sfEta/#sfHs/#sfCargo/#sfCartons/#sfGross/#sfCbm/#sfNote/#sfError`, `#btnSaveShipForm/#btnCancelShipForm`; booking `#bkStatus/#bkCarrier/#bkNo/#bkVessel/#bkVoyage/#bkEtd/#bkEta/#bkSiCutoff/#bkCfsCutoff/#bkNote/#btnSaveBooking`, `.bk-container-row`, `#btnAddBkContainer`; quote `#qtNo/#qtStatus/#qtValidUntil/#qtNote`, `.quote-item-row[data-qi-field]`, `#btnAddQuoteItem/#btnSaveQuote`, `.quote-del-btn`; customs `#csDeclNo/#csType/#csOffice/#csStatus/#csSubmittedAt/#csClearedAt/#csNote/#btnSaveCustoms`; invoice `#ivNo/#ivIssuedAt/#ivDueDate/#ivAmount/#ivNote/#btnSaveInvoice`, `#payDate/#payAmount/#payMethod/#payRef/#btnAddPayment/#btnPayFull`, `.pay-del-btn`; tasks `#newTaskTitle/#newTaskAssignee/#newTaskDue/#btnAddTask`, `.ship-task-toggle`, `.ship-task-del`, `#newApprovalType/#newApprovalTitle/#btnAddApproval`, `.ship-approval-btn[data-decision]`; data `DATA.shipmentStages`, `DATA.coreShipments`.
- Selector Phase 1.12: `#authUserSelect`, `#btnAuthInfo`, `#authPermNote`, `#authBox`, `#authRoleBadge`, `#btnClosePermInfo`; modal `.perm-table`; trạng thái disabled `.ship-delete-btn:disabled`, `.contact-delete-btn:disabled`, `.alloc-delete-btn:disabled`, `#btnApproveDn:disabled`, `.wf-toggle:disabled`, `#btnSaveInvoice:disabled`, `#btnPayFull:disabled`; data `DATA.authRoles`, `DATA.authUsers`, `DATA.authPermissions`.
- Selector Phase 1.13: `#btnExportShipments`, `#btnPrintQuote`, `#btnPrintInvoice`, `#btnDoPrint`, `#btnClosePrint`, `#printArea` (`.print-doc`), `.ship-tab[data-ship-tab="history"]`, `.ship-history-list/.ship-history-item`; data `DATA.coreAuditLog`; state `coreAuditLog`, `nextDocSeq`.
- Selector Phase 1.14: `#btnTemplateShipments`, `#btnImportShipments`, `#shipCsvInput`, `#btnCloseImportResult`, `#btnQuoteFromRateCard`, `#btnExportShipHistory`; data `DATA.rateCardTemplates`; hàm `parseCsvText`, `importShipmentsFromFile`, `buildRateCardQuote`, `exportShipHistoryCsv`.
- `styles.css` gốc vẫn còn; thứ tự nạp hiện tại: `styles.css` → `theme.css` → `glass.css`. **Không nạp `brutal.css` cùng lúc** (có global reset `border-radius:0 !important`, `background-image:none !important`, `backdrop-filter:none !important` → phá glass). Giữ `brutal.css` để rollback: đổi link `glass.css` thành `brutal.css`.
- Audit hiện tại là `scripts/glass-audit.cjs` (computed style: gradient nền, blur ≥15px, card trắng alpha <1, viền sáng 1px, chữ không pure black, không panel đặc, không viền đen ≥2px, shadow mềm, coverage ≤80%). `brutal-audit.cjs` không dùng làm nghiệm thu.
- `scripts/smoke-test.cjs` đã cập nhật: assert `index.html` nạp `glass.css` sau `theme.css`, không nạp `brutal.css`, token glass, không còn `#ffde00`/`#ff4d00`/màu SVG đen trong `app.js`; vẫn kiểm file `brutal.css` còn nguyên để rollback.
- Màu SVG biểu đồ OTIF + đường xu hướng drawer + icon inline trong `app.js` đã đổi sang palette glass (trắng `#ffffff`, xanh nhạt `#a9dcff`, grid `rgba(255,255,255,0.28)`, tooltip `rgba(8,30,68,0.82)`); đồng bộ `.legend-swatch` trong `glass.css`.
- E2E so sánh text dùng `.toLowerCase()` — giữ cách so sánh này khi đổi theme.
- Tên class/key nội bộ còn `ai*` (`ai-status-box`, `highlight-ai`, `aiNote`, `aiScore`, `aiSavedMoneyM`…) — không hiển thị, giữ để không phá dữ liệu/logic.

## Kiểm thử nhanh

```bash
node --check redesigned/app.js
node --check redesigned/data.js
node scripts/smoke-test.cjs
node scripts/visual-qa.cjs --tag glass    # cần Chromium headless; ảnh assets/qa/glass-*
node scripts/e2e-test.cjs                  # cần Chromium headless (31 checks)
node scripts/qa-states.cjs --tag glass     # chụp ảnh trạng thái glass-*
node scripts/glass-audit.cjs               # audit computed style theo checklist skill glassmorphism (PASS 10/10)
node scripts/contrast-audit.cjs            # đo contrast chữ/nền xấp xỉ (0 phần tử dưới 3:1; 39/1.515 nhãn nhỏ ≥4.03:1)
```

`brutal-audit.cjs` chỉ còn dùng nếu rollback về Brutalism. Mở `redesigned/index.html` bằng Chrome/Edge để kiểm tra trực quan; ảnh tham chiếu trong `assets/qa/`.

**Contrast (24/12/2026):** đã rà soát chữ/nền bằng `scripts/contrast-audit.cjs`; `glass.css` được chỉnh để chữ không bị chìm (tint card `0.36 → 0.54`, nút/tab/th/badge tối hơn, chữ phụ alpha 0.80–0.98; gradient `#1a4f9c → #2a6cc0 → #4384d2 → #4f8bd8`). Kết quả 0 phần tử dưới 3:1, còn 22 nhãn nhỏ 4.09–4.49:1. Khi đổi màu nền/chữ phải chạy lại script này.

Mở `redesigned/index.html` bằng Chrome/Edge để kiểm tra trực quan; ảnh tham chiếu trong `assets/qa/`.

## Việc cần làm (ưu tiên)

1. **Ưu tiên số 1:** duyệt giao diện Glassmorphism rồi commit/push lên GitHub (xem `HANDOFF.md` mục 4) — nhớ copy thêm `glass.css`; hiện chưa commit/push. Nếu người dùng muốn, dùng `PROMPT-TIEP-THEO.txt` PROMPT D.
2. Mở rộng Phase 1.14 nếu người dùng yêu cầu: import `.xlsx` & nhập sub-record từ CSV; rate card chỉnh trên UI/theo tuyến & hãng tàu; hỏi xác nhận trước khi thay dòng phí; lịch sử lọc/tìm/xuất toàn bộ + lưu localStorage; đồng bộ tracking ops ↔ queue; test trình duyệt thật/screen reader.
3. Mở rộng Phase 1.12 nếu người dùng yêu cầu: thêm vai trò Kế toán/Chứng từ/Quản lý; ma trận quyền chỉnh trên UI; phân quyền theo bản ghi/owner; đăng nhập + backend RBAC/session thật; audit log hành động.
4. Mở rộng Phase 1.11 nếu người dùng yêu cầu: xuất PDF báo giá/hóa đơn, sinh số chứng từ, import/export Excel, audit log/lịch sử thay đổi, phân quyền thật, liên kết hồ sơ lô với phân bổ container/chứng từ, gợi ý báo giá từ rate card.
5. Mở rộng Phase 1.9 nếu người dùng yêu cầu: bảng mã HS → nhóm hàng, biểu giá theo tuyến/phương thức thay đơn giá nhập tay, quy tắc giấy tờ chỉnh được, đọc nhiều packing list, in bảng tính cước/phiếu yêu cầu bổ sung chứng từ.
6. Mở rộng Phase 1.10 nếu người dùng yêu cầu: mốc cut-off dùng giờ hệ thống thật/cho nhập, tự suy “chứng từ đã cập nhật” từ hồ sơ lô, thêm cut-off cho lô khác, nhắc việc/thông báo đẩy.
7. Dọn kỹ thuật (không bắt buộc): gộp `styles.css` + `theme.css` + `glass.css`; test Firefox/Safari/Edge thật + screen reader; contrast audit chi tiết; chụp hover/focus; dọn dữ liệu mẫu lệch (xem `TRANG-THAI-BAN-GIAO.md` mục 6).
8. Nếu người dùng chọn làm thật: Phase 2 — chọn 1 luồng hẹp (gợi ý FCL export: Booking → Chứng từ → Tracking → Debit Note), dựng backend/DB/auth/RBAC/CRUD/audit log/OCR/tích hợp. Xem `NEXT-STEPS.md` mục 2.
   - Riêng yêu cầu “lấy hóa đơn qua mail + upload chứng từ thật”: cần API upload/lưu trữ tệp (S3/DB), OCR/bóc tách, kết nối Gmail API/Microsoft Graph/IMAP server-side (OAuth), hàng đợi quét hộp thư + audit log.
   - Riêng tracking tàu thật: backend proxy giữ API key (AIS: AISStream.io/Datalastic/VesselAPI/MarineTraffic/VesselFinder/FleetMon; hãng tàu: Maersk/Hapag-Lloyd/CMA CGM…; aggregator: ShipsGo/Portcast/project44/Vizion/Terminal49), chuẩn hóa payload về schema `vesselTracking`, cache + audit log, đặt `DATA.trackingApiBase`. Nguồn chi tiết: `QA-CHECKLIST.md` mục 7.2.
4. Việc phụ (không bắt buộc): gộp `styles.css` + `theme.css` + theme lớp cuối, test Firefox/Edge/Safari thật + screen reader; dọn dữ liệu mẫu lệch (xem `TRANG-THAI-BAN-GIAO.md` mục 6).
5. Cập nhật `HANDOFF.md` sau mỗi mốc.

## Lưu ý

- Bản gốc là demo tĩnh; “AI”/Copilot chỉ là rule-based + dữ liệu mẫu. Không được trình bày là hệ thống thật.
- Các hành động gửi Email/Zalo là mô phỏng; không thêm tích hợp thật nếu chưa có yêu cầu + cấu hình.
- Dữ liệu liên hệ/email là mẫu, không dùng như thông tin thật.
