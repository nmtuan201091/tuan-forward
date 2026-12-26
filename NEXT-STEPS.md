# Việc cần làm tiếp theo

## 0. Chốt mục tiêu trước khi làm tiếp

- [ ] **A — Chỉ hoàn thiện demo UI** để trình diễn/đào tạo (không đầu tư backend).
- [ ] **B — Làm MVP thật** cho một quy trình forwarder (cần backend, DB, tích hợp).
- [ ] **C — Làm A trước, rồi B.**

Gợi ý: nếu mục tiêu là đi bán/trình diễn cho khách thì làm nốt A; nếu muốn dùng nội bộ thật thì chọn B và chỉ chọn **một luồng hẹp** để tránh làm dở.

---

## 1. Phase 1.2 — Hoàn thiện giao diện ✅ ĐÃ XONG LOCAL (24/12/2026)

Mục tiêu: 6 màn nhất quán, không còn cảm giác “AI-generated”, chạy tốt desktop/mobile.

Chi tiết + bằng chứng: `QA-CHECKLIST.md`, ảnh `assets/qa/before-*` / `assets/qa/after-*`.

- [x] **Visual QA:** mở `redesigned/index.html` bằng Chrome/Edge, duyệt đủ 6 màn:
  - Tổng quan, Chứng từ & Tracking, Kiểm soát cước & Debit, Nhà vận chuyển, Vision & Claims, Quy trình tự động hóa.
  - Test ở 1440px, 1280px và 390px (mobile).
  - Kiểm tra bảng mới “Lô hàng cần xử lý hôm nay” khi đổi 3 mảng vận hành.
  - Kiểm tra modal, drawer, Copilot, toast, workflow toggle/test run.
- [x] **Dọn copy “AI” còn sót** trong `app.js`/`data.js`: tiêu đề màn, nút, nhãn, câu mô tả; dùng ngôn ngữ nghiệp vụ (ví dụ “Kiểm tra chứng từ”, “Đối soát debit note”). Giữ thương hiệu LogiAI.
- [x] **Làm rõ đây là bản mô phỏng:** badge “Bản mô phỏng” ở topbar; nút “Mô phỏng gửi…”, toast `[Mô phỏng]`, ghi chú trong modal.
- [x] **Dọn inline style** trong `app.js`: 143 → 3 (đều là dữ liệu động); style mới đưa vào `theme.css`. Còn lại: gộp `theme.css` + `styles.css` (chưa làm, ghi ở mục giới hạn).
- [x] **Accessibility:** `aria-label` cho nút icon/đóng, label cho input Copilot + textarea + search, `role=dialog`/`aria-hidden`/`aria-expanded`/`aria-live`, focus-visible, Esc đóng lớp phủ, card debit note dùng bàn phím được. Contrast kiểm tra thủ công.
- [x] **Kiểm thử trình duyệt:** Chromium headless qua CDP (không cần Playwright); `scripts/e2e-test.cjs` 17/17 PASS, `scripts/visual-qa.cjs` không lỗi console, không tràn ngang document; mobile 390 có menu hamburger.
- [x] **Chụp ảnh before/after** vào `assets/qa/` (6 màn × 3 viewport + 7 ảnh trạng thái).
- [ ] **Commit/push GitHub** sau khi duyệt xong (hiện chưa commit/push).

**Definition of Done Phase 1.2 — đã đạt (trừ commit/push):**
- [x] 6 màn hiển thị ổn định trên desktop/mobile, không lỗi console.
- [x] Không còn emoji/gradient/glow/pulse trang trí ở các màn chính.
- [x] Có ít nhất 1 nhãn “mô phỏng” rõ ràng; không quảng cáo sai là hệ thống thật.
- [x] Có ảnh chụp before/after + checklist test (`QA-CHECKLIST.md`).
- [ ] Commit/push (chờ người dùng duyệt).

**Còn lại sau Phase 1.2 (khuyến nghị):** gộp `theme.css` + `styles.css` thành 1 file; kiểm tra thêm trên Firefox/Edge/Safari thật và screen reader; commit/push sau khi duyệt ảnh.

### 1.1. Phase 1.3 — Upload chứng từ trực tiếp + hộp thư chứng từ ✅ ĐÃ XONG LOCAL (24/12/2026)

- [x] Card “Tải chứng từ / hóa đơn lên” trong màn Chứng từ XNK & Tracking: kéo-thả + chọn nhiều tệp (PDF, ảnh, XML, CSV, TXT, Excel, Word), tối đa 10 MB/tệp, bỏ qua tệp sai định dạng/quá cỡ kèm toast.
- [x] Danh sách tệp: xem trước (ảnh/PDF inline, text đọc thật, tệp email hiện metadata), đưa vào ô đối chiếu, xoá từng tệp, xoá tất cả; lưu trong RAM, tải lại trang sẽ mất.
- [x] Hộp thư chứng từ mô phỏng (3 email mẫu / 5 đính kèm trong `DATA.inboxMessages`): lấy từng email hoặc quét toàn bộ, chống trùng, reset khi xoá hết.
- [x] Ghi chú rõ trong UI: chưa upload lên máy chủ, chưa có OCR thật, hộp thư là dữ liệu mẫu; kết nối email thật cần backend + OAuth.
- [x] E2E `19/19 PASS` (thêm 2 kịch bản upload + mailbox), visual QA lại `issues: none`, ảnh `assets/qa/after-doc-intake-1440.png`.
- [ ] Làm thật (thuộc Phase 2): API upload + lưu trữ/versioning tệp, OCR/bóc tách thật, kết nối Gmail API/Microsoft Graph/IMAP (OAuth) hoặc webhook hộp thư, rule engine đối chiếu trên dữ liệu bóc tách.

### 1.2. Phase 1.4 — Tra cứu hành trình tàu theo số tàu / số chuyến ✅ ĐÃ XONG LOCAL (24/12/2026)

- [x] Card “Tra cứu hành trình tàu & chuyến” trong màn Chứng từ XNK & Tracking: nhập tên tàu, IMO, MMSI, số chuyến, số B/L hoặc mã lô; chip ví dụ 4 chuyến mẫu; kết quả gồm vị trí (tọa độ, tốc độ, hướng), lịch trình cảng (POL/trung chuyển/POD, ATA/ETA/ATD/ETD), mốc hành trình, trạng thái + badge “Mô phỏng”.
- [x] Bảng tracking lô hàng có link “Tàu … • chuyến …” bấm để tra cứu; link ngoài MarineTraffic / VesselFinder theo IMO (tab mới, noopener).
- [x] Sẵn điểm nối API thật: `DATA.trackingApiBase` (mặc định rỗng) → `GET {base}/tracking?q=<từ khóa>`; JSON cùng cấu trúc `vesselTracking`; lỗi → toast + fallback dữ liệu mẫu.
- [x] Tài liệu nguồn thật (AISStream/Datalastic/VesselAPI/MarineTraffic/VesselFinder/FleetMon; API hãng tàu Maersk/Hapag-Lloyd/CMA CGM/EDI; aggregator ShipsGo/Portcast/project44/Vizion/Terminal49) và lưu ý CORS/API key trong `QA-CHECKLIST.md` mục 7.2.
- [x] E2E `21/21 PASS` (thêm kịch bản tracking desktop + mobile), visual QA `issues: none`, ảnh `assets/qa/after-vessel-tracking-1440.png` và `after-vessel-tracking-390.png`.
- [ ] Làm thật (thuộc Phase 2): backend proxy `/tracking?q=…` + provider key/AIS websocket, chuẩn hóa payload, cache 5–15 phút, audit log, tự đồng bộ ETA/ATD vào bảng tracking lô hàng; cân nhắc bản đồ hải đồ.

### 1.3. Phase 1.5 — Tab “Danh bạ” ✅ ĐÃ XONG LOCAL (24/12/2026)

- [x] Thêm mục điều hướng “Danh bạ” (`data-view="contacts"`, badge `#navContactCount`) → tổng 7 màn (giữ nguyên 6 màn cũ).
- [x] 17 liên hệ mẫu (`DATA.contacts`: khách hàng, hãng tàu, nhà xe, đại lý/kho bãi, nội bộ); KPI tổng/khách hàng/đối tác.
- [x] Tìm kiếm đa trường; lọc nhóm tab-pill kèm số lượng; bảng có `tel:`/`mailto:`; modal chi tiết; thêm/sửa form có validate; xoá; badge sidebar cập nhật.
- [x] Xuất CSV thật phía trình duyệt (`danh-ba-lien-he.csv`, UTF-8 BOM, 12 cột).
- [x] E2E `23/23 PASS` (thêm 2 kịch bản danh bạ), visual QA 7 màn `issues: none`, ảnh `after-contacts-1440.png`, `after-contact-form-1440.png`, `after-contacts-390.png`.
- [ ] Làm thật (thuộc Phase 2): lưu DB/backend, import/đồng bộ Excel/Google/Zalo, đồng bộ CRUD với khách hàng/nhà vận chuyển, phân quyền + audit log.

### 1.4. Phase 1.6 — Giao diện Brutalism theo skill `dsh-design-skills/brutalism` ✅ ĐÃ XONG LOCAL (24/12/2026)

- [x] Thêm `redesigned/brutal.css` (nạp sau `theme.css`); token đen/trắng + vàng `#ffde00` + cam `#ff4d00` (2 màu nhấn); `border-radius: 0` toàn trang, viền đen 2–4px, hard shadow `4px 4px 0 #000` (hover tăng offset), không gradient/blur/soft shadow/animation.
- [x] Thiết kế lại 7 màn + sidebar/topbar/KPI/bảng/nút/badge/form/biểu đồ OTIF/vision/workflow/drawer/modal/Copilot/toast theo phong cách brutalism (tiêu đề vàng chữ đen Arial Black 900 uppercase; khối đảo màu đen; KPI trắng→vàng→cam→đen).
- [x] `index.html` thêm link `brutal.css`; chuyển header Copilot sang class `.copilot-brand*` (style tương đương trong `theme.css` để rollback); đổi màu SVG biểu đồ/drawer trong `app.js`.
- [x] `scripts/brutal-audit.cjs`: **PASS 10/10 states** (7 view + modal + drawer + copilot) — 0 radius, 0 gradient/bg-image, 0 shadow blur/inset/alpha, border ≥2px đen, background chỉ trắng/đen/vàng/cam, tiêu đề 900.
- [x] E2E cập nhật so sánh text không phân biệt hoa/thường (do uppercase) → **23/23 PASS**; visual QA `--tag brutal` 7 màn × 3 viewport `issues: none`; smoke test thêm kiểm tra theme; ảnh `assets/qa/brutal-*` (32 ảnh).
- [ ] Còn lại (không bắt buộc): gộp `styles.css` + `theme.css` + `brutal.css` thành 1 file; test Firefox/Safari/Edge thật; nhúng font nếu muốn đồng nhất Arial Black; chụp ảnh hover/focus states.

### 1.5. Phase 1.7 — Phân bổ Container / Seal / Chuyến tàu (FCL & LCL) ✅ ĐÃ XONG LOCAL (24/12/2026)

- [x] `DATA.containerAllocations`: FCL `SHP-261201` (Booking `MAEU-BKG-8821401`, 2 container `40'HC` MSKU9042189/MSKU9042194, shipper seal, VGM, gate-in, Maersk Stralsund 461S) và LCL `IMP-261198` (HBL `SITC26LCL0712`, MBL/Consol, CFS cut-off/nhận hàng, 3 HBL ghép, container `SITU9042180` + CFS seal `HQ-889201` + seal hải quan, SITC Qingdao 2611N).
- [x] Thêm lô LCL `IMP-261198` vào `operations[ops-import].shipments`; thêm chuyến mẫu thứ 5 `SITC Qingdao • 2611N` vào `vesselTracking`.
- [x] Card “Phân bổ Container / Seal & Chuyến tàu” trong màn Chứng từ: selector lô, meta FCL/LCL, bảng container/HBL ghép, thêm/sửa/xoá container; form validate ISO 6346 + chống trùng + bắt buộc seal + VGM dương; chọn chuyến từ danh sách mẫu; nút “Tra cứu tàu” theo từng container.
- [x] CSS `.alloc-*` cho cả theme ERP (`theme.css`) và brutalism (`brutal.css`); responsive mobile bảng trong `.table-wrap`.
- [x] Smoke test + E2E **24/24 PASS** (thêm kịch bản container allocation), visual QA brutal `issues: none`, brutal audit **10/10**, ảnh `brutal-allocation-1440.png` & `brutal-allocation-lcl-1440.png`.
- [ ] Làm thật (Phase 2): lưu DB/audit log, in EIR/phiếu đóng hàng, lịch sử sửa seal/container, sự kiện container tự động từ hãng tàu/AIS, nhập danh sách HBL consol từ file, phân quyền sửa seal, mã hoá/che số seal.

### 1.6. Phase 1.8 — Chuyển giao diện sang Glassmorphism (xanh dương nhạt) ✅ ĐÃ XONG LOCAL (24/12/2026)

> Yêu cầu: “Chuyển dsh-design-skills thành glassmorphism với màu chủ đạo xanh dương nhạt nhạt nha.”

- [x] Tạo `redesigned/glass.css` nạp sau `theme.css`; **bỏ link `brutal.css`** khỏi `index.html` (brutal.css có global reset `border-radius:0` / `background-image:none` / `backdrop-filter:none` sẽ phá glass); giữ `brutal.css` để rollback.
- [x] Nền gradient xanh dương nhạt `linear-gradient(135deg, #1a4f9c → #2a6cc0 → #4a8ad6 → #6aa3e6)` + 2 blob sáng; card kính `rgba(255,255,255,0.14)` + lớp tint xanh đậm `rgba(10,38,82,0.36)` để chữ trắng đọc tốt + `backdrop-filter: blur(20px)` + viền `1px solid rgba(255,255,255,0.28)` + bo góc 20px + shadow mềm `0 8px 32px rgba(8,32,76,0.28)`; chữ trắng/hệ trắng, không chữ đen thuần; phủ kín 7 màn + sidebar/topbar/KPI/bảng/nút/badge/form/modal/drawer/Copilot/toast/upload/mailbox/tracking/alloc/contacts/vision/workflow.
- [x] Kiểm contrast qua ảnh chụp + audit: không còn chữ pure black, không panel đặc, không viền đen ≥2px, không dấu vết brutal; độ phủ kính đo tự động 47–71% (ngưỡng audit ≤80%).
- [x] Đổi màu SVG OTIF + đường xu hướng drawer + icon inline trong `app.js` sang palette trắng/xanh nhạt (`#ffffff`, `#a9dcff`, grid `rgba(255,255,255,0.28)`, tooltip `rgba(8,30,68,0.82)`); đồng bộ `.legend-swatch`.
- [x] Cập nhật `scripts/smoke-test.cjs`: bỏ assertion link `brutal.css`, kiểm `glass.css` sau `theme.css` + token/luật glass + không còn màu chart brutal; giữ kiểm tra `brutal.css` còn nguyên để rollback. Thêm `scripts/glass-audit.cjs` kiểm computed style: gradient nền, blur ≥15px, card trắng alpha <1, viền sáng 1px, bo góc, shadow mềm, không chữ pure black, không panel đặc, không viền đen dày, nút/badge bo tròn, coverage ≤80% → **PASS 10/10 states**.
- [x] Sửa nhỏ: badge phân bổ container không còn `undefined` (`statusLabel || stageLabel || "Đang theo dõi"`).
- [x] Chạy: smoke PASS, E2E **24/24 PASS**, `visual-qa --tag glass` `issues: none`, `qa-states --tag glass` 15 ảnh; giữ ảnh `brutal-*` cũ. Tổng 34 ảnh `glass-*` unique (2 ảnh contacts-1440/390 trùng tên giữa view và state).
- [x] Cập nhật `QA-CHECKLIST.md` (mục 11), `HANDOFF.md`, `README.md`, `AGENT-BRIEF.md`, `TRANG-THAI-BAN-GIAO.md`, `PROMPT-TIEP-THEO.txt`, `MANIFEST.txt` + zip.
- [x] Chưa commit/push (chờ người dùng duyệt).
- [ ] Còn lại (tuỳ chọn): gộp `styles.css` + `theme.css` + `glass.css`; test Firefox/Safari/Edge thật + screen reader; contrast audit chi tiết; chụp hover/focus; dọn dữ liệu mẫu lệch.

### 1.7. Phase 1.9 — Tính cước theo khối lượng/thể tích & soát giấy tờ đặc biệt ✅ ĐÃ XONG LOCAL (24/12/2026)

> Yêu cầu: “Nếu khách hàng đưa packing list hoặc mình tự nhập khối lượng và dài rộng cao hoặc thể tích, nếu khách chưa tính thể tích thì mình nhập DxRxC thì sẽ ra thể tích rồi tự so sánh khối lượng với thể tích cái nào nhiều hơn thì sẽ tính giá dựa theo khối lượng hoặc thể tích. Nếu khách gửi hàng nào cần phải kiểm dịch, kiểm định hoặc giấy phép đặc biệt nào thì mình sẽ cảnh báo còn thiếu giấy tờ.”

- [x] `DATA.cargoCalcOptions`: 4 chế độ quy đổi — biển LCL `1 CBM = 1.000 kg`; hàng không `6.000 cm³/kg` (`166,67 kg/CBM`); đường bộ `1 CBM = 333 kg`; chuyển phát nhanh `5.000 cm³/kg` (`200 kg/CBM`); `DATA.cargoCalcSample` mẫu SHP-261204 (225 kiện, 7.420 kg, 58,40 CBM, D×R×C 60×40×30 cm); đơn giá mặc định 120.000 VNĐ/kg và 1.850.000 VNĐ/CBM (người dùng sửa được).
- [x] Card `#cargoCalcCard` trong màn Chứng từ: nhập khối lượng thực, số kiện; chọn khách đã có **CBM** hoặc **nhập D×R×C (cm/kiện)** → tự tính `D×R×C×số kiện/1.000.000` ra CBM; nút `#btnParsePackingList` bóc `Total Cartons` / `Gross Weight` / `Volume CBM` / `D×R×C` từ ô chứng từ hiện tại; nút `#btnSampleCalc` điền số mẫu; tính `trọng lượng thể tích = CBM × kgPerCbm`, so sánh với khối lượng thực; **bên lớn hơn quyết định cách tính**: thể tích lớn hơn → `CBM × đơn giá/CBM`; khối lượng lớn hơn → `kg × đơn giá/kg`; hiển thị tổng kiện, CBM, khối lượng thực, trọng lượng thể tích, trọng lượng tính cước, cước ước tính.
- [x] `DATA.cargoProfiles` (13 nhóm hàng: động vật sống, động vật & sản phẩm động vật, gỗ, thực vật/nông sản, thực phẩm, thiết bị y tế, thuốc, hóa chất, dệt may, điện tử, đồ chơi, sắt thép, hàng thường) + `DATA.complianceDocTypes` (17 loại giấy tờ: Invoice, Packing List, B/L/AWB, C/O, kiểm nghiệm, kiểm dịch thực vật, hun trùng, kiểm dịch động vật/thú y, CITES, ATTP, giấy phép nhập khẩu/lưu hành, GMP, CFS, SDS/MSDS, hợp quy, kiểm định/giám định, chứng nhận chất lượng).
- [x] Card `#complianceCard` trong màn Chứng từ: chọn nhóm hàng hoặc **tự nhận diện** theo từ khóa trong chứng từ/tên tệp; tự dò giấy tờ đã có từ nội dung chứng từ + tên tệp đã tải lên; cảnh báo “Cần bổ sung N giấy tờ…” kèm danh sách; tick tay giấy tờ khách đã có → cập nhật số còn thiếu; đủ → banner xanh.
- [x] `glass.css`: style `.calc-form`, `.form-row-3`, `.calc-result`, `.compliance-result`, `.compliance-banner`, `.compliance-item` (glass); `glass-audit.cjs` audit thêm 2 khối kết quả; `qa-states.cjs` thêm ảnh `glass-cargo-calc-1440.png`.
- [x] Kiểm thử: smoke PASS (data 4 modes / 13 profiles / 17 doc types + code/class); E2E **26/26 PASS** (thêm 2 kịch bản: parse Packing List 225 kiện/7.420 kg/58,40 CBM → tính theo thể tích `108.040.000 VNĐ`; D×R×C 60×40×30×225 → 16,20 CBM/16.200 kg; nâng khối lượng 20.000 kg → tính theo khối lượng; soát Dệt may thiếu C/O + kiểm nghiệm; Gỗ thiếu kiểm dịch thực vật + hun trùng; tick tay C/O; Thiết bị y tế thiếu giấy phép nhập khẩu); `glass-audit` 10/10; visual QA `--tag glass` `issues: none`.
- [x] Cập nhật `QA-CHECKLIST.md` (mục 12), `HANDOFF.md`, `README.md`, `AGENT-BRIEF.md`, `TRANG-THAI-BAN-GIAO.md`, `PROMPT-TIEP-THEO.txt`, `MANIFEST.txt` + zip.
- [ ] Mở rộng (tuỳ chọn): bảng mã HS → nhóm hàng, biểu giá theo tuyến/phương thức thay đơn giá nhập tay, quy tắc giấy tờ chỉnh được, đọc nhiều packing list cùng lúc, in bảng tính cước/phiếu yêu cầu bổ sung chứng từ.

---

### 1.8. Phase 1.10 — Cảnh báo cut-off CFS / SI khi hàng hoá/chứng từ chưa cập nhật ✅ ĐÃ XONG LOCAL (24/12/2026)

> Yêu cầu: “Nếu lô hàng đó chưa cập nhật hàng hoá hoặc chứng từ theo như CFS, SI cutoff thì cảnh báo.”

- [x] `DATA.cutOffDemoNow = "10/12/2026 10:30"` (mốc giờ mô phỏng) + `DATA.cutOffDeadlines` cho 5 lô: SHP-261201/204/211 (xuất khẩu), IMP-261198/202 (nhập khẩu); mỗi bản ghi có `cfsCutoff`, `siCutoff`, `docsUpdated`, `docsNote`.
- [x] Card `#cutOffCard` trong màn Chứng từ (sau 2 card tính cước/soát giấy tờ, trước card phân bổ container): bảng theo mảng vận hành đang chọn gồm Lô/Khách, CFS cut-off (+ “Còn X giờ Y phút” / “Đã qua cut-off …”), SI cut-off, Hàng hoá (Đã/Chưa cập nhật), Chứng từ (Đã/Chưa + ghi chú thiếu), Cảnh báo, Thao tác.
- [x] Quy tắc: hàng hoá = đã cập nhật nếu lô có phân bổ container (container > 0) hoặc người dùng bấm “Ghi nhận hàng hoá”; chứng từ theo `state.cutOffDocsMarked` (khởi tạo từ `docsUpdated`). Quá hạn → cảnh báo đỏ “Quá hạn CFS/SI cut-off …: chưa cập nhật hàng hoá/chứng từ”; còn ≤24 giờ → vàng “Sắp đến … cut-off…”; còn xa → vàng “Chưa cập nhật … (hạn …)”; đủ → “Đã cập nhật trước cut-off.”; dòng cảnh báo tô nền nhạt; badge đầu card `#cutOffBadge` + toast khi ghi nhận.
- [x] `glass.css`: `.cutoff-summary`, `.cutoff-table`, `.cutoff-alerts`, `.cutoff-alert.is-warning/.is-danger`, `.cutoff-btn`.
- [x] Kiểm thử: smoke PASS (5 cut-off entries + code/class); E2E **27/27 PASS** (thêm kịch bản cut-off: export 3 dòng; SHP-261201 hàng hoá OK/chứng từ thiếu → cảnh báo SI; SHP-261204 thiếu cả hàng hoá + chứng từ → cảnh báo CFS + SI; ghi nhận chứng từ SHP-261201 → dòng OK; ghi nhận hàng hoá SHP-261211 → dòng OK; SHP-261204 vẫn cảnh báo chứng từ; chuyển import → IMP-261202 “Quá hạn”, IMP-261198 không cảnh báo); `glass-audit` 10/10; visual QA `--tag glass` `issues: none`; ảnh `glass-cargo-calc-1440.png` full page đã có card cut-off.
- [x] Cập nhật `QA-CHECKLIST.md` (mục 13), `HANDOFF.md`, `README.md`, `AGENT-BRIEF.md`, `TRANG-THAI-BAN-GIAO.md`, `HUONG-DAN-THAO-TAC.md`, `PROMPT-TIEP-THEO.txt`, `MANIFEST.txt` + zip.
- [ ] Mở rộng (tuỳ chọn): dùng giờ hệ thống thật/cho nhập mốc cut-off; tự suy “chứng từ đã cập nhật” từ hồ sơ lô; thêm cut-off cho lô khác; nhắc việc/thông báo đẩy.

### 1.9. Phase 1.11 — Nghiệp vụ lõi: Lô hàng & Booking (CRUD + booking + báo giá + hải quan + hóa đơn + công việc/duyệt) ✅ ĐÃ XONG LOCAL (24/12/2026)

> Yêu cầu: “Bổ sung nghiệp vụ lõi” (sau khi xem danh sách chức năng hiện có).

- [x] Thêm màn thứ 8 **“Lô hàng & Booking”** (`data-view="shipments"`, badge `#navShipmentCount`): 4 KPI (tổng lô, đang xử lý, yêu cầu chờ duyệt, công nợ phải thu), tìm kiếm + lọc theo chặng, bảng trạng thái Booking/Báo giá/Hải quan/Hóa đơn/Công việc.
- [x] `DATA.shipmentStages` (8 chặng) + `DATA.coreShipments` (5 hồ sơ mẫu: SHP-261201/204/211, IMP-261198/205) gồm booking, quote items, customs, invoice + payments, tasks, approvals.
- [x] **CRUD lô hàng** (RAM): modal thêm/sửa validate (khách, tuyến, ETD/ETA dd/mm/yyyy, số kiện/kg/CBM ≥ 0), mã mới tự sinh theo mảng `SHP-/IMP-/DOM-` (bắt đầu 261231), xoá; đồng bộ dòng tóm tắt vào `DATA.shipments` (queue Dashboard).
- [x] Hồ sơ chi tiết 6 tab: Tổng quan; Booking (trạng thái, hãng tàu, số booking, tàu/chuyến, ETD/ETA, SI/CFS cut-off, container dự kiến); Báo giá (dòng phí thêm/xoá/sửa, tổng VNĐ); Tờ khai hải quan; Hóa đơn & thanh toán (trạng thái tự suy, lịch sử thanh toán, “Thu đủ”); Công việc & duyệt (task, gửi yêu cầu duyệt, Duyệt/Từ chối tự cập nhật trạng thái báo giá/tờ khai).
- [x] Chuyển chặng 8 bước có kiểm tra điều kiện (booking phải “Đã xác nhận”; có số tờ khai; tờ khai “Đã thông quan”; có số HĐ + giá trị; thu đủ mới đóng lô) + nút “Lùi chặng”; toast lý do khi bị chặn.
- [x] `glass.css`: `.ship-core-table`, `.ship-detail`, `.ship-stepper/.ship-step`, `.ship-tabs`, `.ship-summary-row`, `.ship-section-title`, `.bk-container-row`, `.quote-items-table`, `.pay-table`, `.quote-total-row`, `.ship-task-list/.ship-task`, `.ship-approval-list/.ship-approval`, `.ship-inline-add`.
- [x] Kiểm thử: smoke PASS; E2E **30/30 PASS** (thêm 3 kịch bản: list/search/filter/CRUD; sửa booking/quote/customs/invoice/payment/task/approval; chặn chuyển chặng + happy path 8 chặng rồi xoá dọn); `glass-audit` **11/11**; visual QA 8 màn `issues: none`; `qa-states` thêm `glass-shipments-1440.png`; tổng 38 ảnh `glass-*`.
- [x] Cập nhật `QA-CHECKLIST.md` (mục 15), `HANDOFF.md`, `README.md`, `AGENT-BRIEF.md`, `TRANG-THAI-BAN-GIAO.md` (mục 3.6), `HUONG-DAN-THAO-TAC.md`, `PROMPT-TIEP-THEO.txt`, `MANIFEST.txt` + zip.
- [ ] Mở rộng (tuỳ chọn): xuất PDF báo giá/hóa đơn, sinh số chứng từ, import/export Excel, audit log/lịch sử thay đổi, phân quyền thật, liên kết hồ sơ lô với phân bổ container/chứng từ, gợi ý báo giá từ rate card.

### 1.10. Phase 1.12 — Phân quyền mô phỏng Quản trị / Nhân viên ✅ ĐÃ XONG LOCAL (24/12/2026)

> Yêu cầu: “Thêm phân quyền quản trị, nhân viên.”

- [x] `DATA.authRoles` (Quản trị wildcard `*`; Nhân viên 12 quyền), `DATA.authUsers` (Trần Minh Quân — Quản trị; Nguyễn Thu Hà, Vũ Thị Lan — Nhân viên), `DATA.authPermissions` (20 quyền × nhóm).
- [x] UI: hộp “Người dùng mô phỏng” ở sidebar (`#authUserSelect`, `#btnAuthInfo`, `#authPermNote`), badge vai trò trên topbar (`#authRoleBadge`), modal ma trận quyền `openPermissionInfo()`; đổi người dùng → render lại màn hiện tại + toast; F5 reset Quản trị.
- [x] Thực thi: `can(perm)` / `requirePermission(perm, actionLabel)` + guard trong handler; disable + title trên nút xoá lô hàng/liên hệ/container, sửa hóa đơn & thanh toán (banner read-only), duyệt/từ chối yêu cầu, chốt Debit Note, bật/tắt workflow. Nhân viên vẫn tạo/sửa lô, booking, báo giá, tờ khai, task, gửi duyệt, thêm/sửa liên hệ & container, tick giấy tờ, ghi nhận cut-off, chạy audit/thử workflow.
- [x] Kiểm thử: smoke PASS (roles/users/permissions + 8 guard); E2E **31/31 PASS** (thêm kịch bản RBAC); `glass-audit` 11/11; visual QA 8 màn `issues: none`; `qa-states` thêm `glass-permission-matrix-1440.png` (18 state, 39 ảnh glass); contrast 0 dưới 3:1, 39/1.515 dưới AA (≥4.03:1).
- [x] Cập nhật `QA-CHECKLIST.md` (mục 16), `HANDOFF.md`, `README.md`, `AGENT-BRIEF.md`, `TRANG-THAI-BAN-GIAO.md` (mục 3.7), `HUONG-DAN-THAO-TAC.md`, `PROMPT-TIEP-THEO.txt`, `MANIFEST.txt` + zip.
- [ ] Mở rộng (tuỳ chọn): thêm vai trò Kế toán/Chứng từ/Quản lý; ma trận quyền chỉnh trên UI; phân quyền theo bản ghi/owner; đăng nhập + backend RBAC/session thật; audit log hành động; khóa tài khoản.

---

### 1.11. Phase 1.13 — Hoàn thiện hồ sơ lô hàng: số chứng từ tự động, in PDF, xuất CSV, lịch sử thao tác ✅ ĐÃ XONG LOCAL (25/12/2026)

> Yêu cầu: “Tiếp tục thực hiện công việc còn dang dở.”

- [x] Tự sinh số chứng từ khi để trống lúc lưu: booking `BKG-2612-xxx`, báo giá `QT-2612-xxx`, tờ khai `TK-2612-xxx`, hóa đơn `INV-2612-xxx` (chỉ khi giá trị > 0); bộ đếm chung bắt đầu 101, bỏ qua số đã tồn tại; vẫn cho nhập số thật.
- [x] In / Lưu PDF báo giá & hóa đơn: nút `#btnPrintQuote` / `#btnPrintInvoice` mở modal xem trước phiếu trắng `#printArea` (bảng dòng phí, tổng, ghi chú; hóa đơn có trạng thái/đã thu/còn lại/lịch sử thanh toán), `#btnDoPrint` gọi `window.print()`, CSS `@media print`; nút disabled khi chưa có số HĐ.
- [x] Xuất CSV lô hàng theo bộ lọc/tìm kiếm hiện tại (`#btnExportShipments`, `lo-hang.csv`, 25 cột, UTF-8 BOM, escape chuẩn).
- [x] Lịch sử thao tác: `DATA.coreAuditLog` + `state.coreAuditLog`, `logCoreAction()` ghi time thực, user+role, action, detail; gắn vào mọi thao tác hồ sơ (tạo/sửa/xoá lô, lưu booking/quote/customs/invoice, thanh toán, task, duyệt/từ chối, chuyển/lùi chặng); tab “Lịch sử” trong hồ sơ.
- [x] Kiểm thử: smoke PASS; E2E **33/33 PASS** (thêm 2 kịch bản: auto numbers + audit history; print preview + CSV blob); `glass-audit` 11/11; visual QA 8 màn `issues: none`; `qa-states` thêm `glass-quote-print-1440.png` (19 state, 40 ảnh glass); contrast 0 dưới 3:1, 39/1.515 dưới AA (≥4.03:1).
- [x] Cập nhật `QA-CHECKLIST.md` (mục 17), `HANDOFF.md`, `README.md`, `AGENT-BRIEF.md`, `TRANG-THAI-BAN-GIAO.md` (mục 3.8), `HUONG-DAN-THAO-TAC.md`, `PROMPT-TIEP-THEO.txt`, `MANIFEST.txt` + zip.
- [ ] Mở rộng (tuỳ chọn): import CSV/Excel lô hàng & báo giá; gợi ý báo giá từ rate card theo tuyến/mode; in phiếu có mẫu số/chữ ký số; lịch sử lọc/sắp xếp/xuất; lưu lịch sử qua localStorage ở bản demo; validate định dạng số chứng từ thật.

---

### 1.12. Phase 1.14 — Nhập CSV lô hàng, gợi ý báo giá từ Rate Card, xuất CSV lịch sử, dọn dữ liệu mẫu ✅ ĐÃ XONG (25/12/2026)

> Yêu cầu: “Giờ thực hiện tiếp công việc còn tồn.”

- [x] Nhập CSV lô hàng: nút `#btnImportShipments` + `#shipCsvInput`; tải mẫu `#btnTemplateShipments` (`mau-nhap-lo-hang.csv`); parser CSV; cột bắt buộc Khách hàng/Tuyến/ETD/ETA (kiểm ngày thực `isValidDdMmYyyy`); báo lỗi theo dòng + modal kết quả; lô mới stage new, đồng bộ queue, ghi lịch sử; chọn lô đầu; giới hạn 2 MB, `.csv`; lưu RAM.
- [x] Gợi ý báo giá từ Rate Card: `DATA.rateCardTemplates` 8 mẫu (FCL 20'DC/40'HC/2-3-4×40'HC, LCL, Air, Road); nút `#btnQuoteFromRateCard` trong tab Báo giá; thay dòng phí + ghi chú + lịch sử; cần `quote.edit`. Kiểm chứng SHP-261211 237.5M → 225.5M.
- [x] Xuất CSV lịch sử: `#btnExportShipHistory` → `lich-su-<mã>.csv`.
- [x] Dọn dữ liệu mẫu: SHP-261201 ETD 14/12, ETA 06/01/2027 (ops tracking); DN-2026-089 tuyến CMT → SAV; form tạo/sửa lô dùng kiểm tra ngày thực.
- [x] Kiểm thử: smoke PASS; E2E **35/35 PASS**; `glass-audit` 11/11; visual QA 8 màn `issues: none`; `qa-states` thêm `glass-quote-ratecard-1440.png` (20 state, 41 ảnh glass); contrast 0 dưới 3:1, 39/1.519 dưới AA (≥4.03:1).
- [x] Cập nhật tài liệu (`TRANG-THAI-BAN-GIAO.md` mục 3.9, `QA-CHECKLIST.md` mục 18, `HANDOFF.md`, `README.md`, `AGENT-BRIEF.md`, `HUONG-DAN-THAO-TAC.md`, `PROMPT-TIEP-THEO.txt`), MANIFEST + zip, commit & push repo `nmtuan201091/tuan-forward`.
- [ ] Mở rộng (tuỳ chọn): import `.xlsx`, nhập sub-record từ CSV; rate card chỉnh UI/theo tuyến & hãng tàu; xác nhận trước khi thay dòng phí; lịch sử lọc/tìm/xuất toàn bộ + lưu localStorage; đồng bộ tracking ops ↔ queue; test Firefox/Safari/Edge thật + screen reader.

---

### 1.13. Phase 1.15 — Nút đổi giao diện Sáng / Tối / Theo hệ thống ✅ ĐÃ XONG (25/12/2026)

> Yêu cầu: “Tôi muốn thêm nút đổi giao diện, light, dark, bạn đề xuất cho tôi” → chốt Phương án A gốc: Sáng = xanh kính hiện tại, Tối = đen kính, Theo hệ thống = tự đổi.

- [x] Nút đổi giao diện topbar: `#btnThemeToggle` + popover `#themeMenu` 3 lựa chọn (Sáng / Tối / Theo hệ thống), icon mặt trời/mặt trăng, aria-label/aria-expanded/aria-checked, focus-visible, đóng bằng Esc/click ngoài, toast khi đổi.
- [x] Lưu lựa chọn `localStorage['logiai-theme']`, mặc định light; script `<head>` chống nháy FOUC; cập nhật `meta[name=theme-color]` + `color-scheme`; “Theo hệ thống” lắng nghe `prefers-color-scheme`.
- [x] Theme Tối: nền đen gradient, kính trắng mờ tối, chữ sáng, override modal/drawer/copilot/toast/sidebar/topbar/input/table/nav/theme menu; theme Sáng giữ nguyên; phiếu in luôn trắng; chart OTIF + sparkline dùng token `--chart-*`.
- [x] Scripts hỗ trợ `--theme dark`: `glass-audit` 11/11 cả 2 theme, `visual-qa` (24 ảnh Sáng + 24 ảnh Tối, issues none), `contrast-audit` (Tối 0 dưới AA, thấp nhất 5.63:1; Sáng 39/1.519 dưới AA, 0 dưới 3:1), `qa-states` thêm 4 ảnh Tối (24 state, tổng 69 ảnh glass).
- [x] Kiểm thử: smoke PASS; E2E **36/36 PASS** (thêm 1 kịch bản theme toggle/persist/print/system); cập nhật tài liệu (README, HANDOFF 2.19, TRANG 3.10, QA 19, AGENT-BRIEF, HUONG-DAN, PROMPT), MANIFEST + zip, commit & push repo `nmtuan201091/tuan-forward`.
- [ ] Mở rộng (tuỳ chọn): đồng bộ theme giữa các máy qua tài khoản/backend; tuỳ chỉnh màu nhấn; theme theo giờ; `color-scheme` cho form/scrollbar tinh chỉnh thêm; tách dark theme thành file token riêng khi refactor CSS; chạy QA cả 2 theme trong 1 lệnh.

---

### 1.14e. Phase 1.20 — Theme B “Bàn điều phối” + trục giờ cut-off C ✅ ĐÃ XONG (26/12/2026)

- [x] Chốt hướng thiết kế **B + trục giờ C** (`design-demos/direction-approved.md`); 6 hướng + 3 draft + ảnh + polish log trong `design-demos/`.
- [x] `redesigned/ops.css` thay `glass.css` (nạp sau `theme.css`): sidebar tối, panel trắng viền 1px bo 4px, navy `#234a78`, status màu chức năng, dark theme riêng (`#0f1318/#141a21`), chart tokens, ~240 dark override sinh từ `theme.css`.
- [x] Trục thời gian cut-off 06:00–24:00 trên dashboard (`#cutoffTimelineCard`), mốc CFS/SI cho 3 lô ops-export, lọc theo mảng.
- [x] Bộ icon nét mảnh mới (brand logo, 8 nav, topbar), bỏ mũi tên cuối nhãn nút; `index.html` dùng logo mới cả ở login.
- [x] Kiểm thử: E2E **53/53 PASS**, smoke PASS, `ops-audit.cjs` 8/8 views × 2 theme, contrast **0 dưới AA** × 2 theme, `visual-qa --tag ops` × 2 theme `issues: none`; `glass-audit.cjs` giữ cho rollback glass.css.
- [ ] Giới hạn: chưa test Firefox/Safari/Edge thật; chưa commit/push; MVP frontend dự kiến React + Vite + TS + TanStack Query.

### 1.14d. Phase 1.19 — Nền tảng frontend: History API Back/Forward, IndexedDB tệp upload, color-scheme ✅ ĐÃ XONG (26/12/2026)

- [x] **History API đầy đủ:** `pushState` cho điều hướng người dùng (view/lô/tab/ops/global search), `popstate` + `hashchange` qua `handleHistoryNavigation()` + `lastAppliedHash`; Back/Forward trình duyệt duyệt đúng view/lô/tab; dirty-guard khi Back/Forward còn form dở (Ở lại giữ nguyên hash + form; Rời đi mới áp hash đích).
- [x] **IndexedDB lưu tệp upload** (`logiai-files-v1`/`files`): tệp màn Chứng từ (`g:<docId>`) + tài liệu lô (`s:<shipId>:<docId>`) lưu khi bật tự lưu; khôi phục sau F5 (cập nhật `nextUploadId`); đồng bộ khi thêm/thay thế/xoá/hoàn tác/reset/tắt tự lưu; Cài đặt có `#idbFileCount` + nút `#btnClearIdbFiles`; mọi lỗi IDB bị bắt (fallback RAM).
- [x] **Native color-scheme** light/dark theo `html[data-theme]`.
- [x] Kiểm thử: smoke PASS; E2E **52/52 PASS** (thêm 2 check); glass-audit/visual-qa/contrast-audit giữ nguyên (0 dưới AA cả 2 theme). Giới hạn: chưa lưu claim/vision vào IDB, chưa đồng bộ backend, chưa test Firefox/Safari/Edge.

### 1.14c. Phase 1.18 — Bảng dữ liệu, tìm kiếm toàn cục, xuất Excel/in báo cáo, a11y, contrast Sáng AA ✅ ĐÃ XONG (25/12/2026)

- [x] Bảng **Lô hàng** & **Danh bạ**: sort 3 trạng thái tăng/giảm/mặc định (`aria-sort`), phân trang (chọn số dòng/trang, Trước/Sau, `aria-live`), chọn nhiều + bulk bar (xuất Excel đã chọn, xoá đã chọn có xác nhận + hoàn tác batch `shipmentBatch`/`contactBatch`, bỏ chọn).
- [x] **Tìm kiếm toàn cục Ctrl/Cmd+K**: palette `role=dialog` + combobox/listbox/option, tìm lô hàng/liên hệ/debit note/tàu-chuyến/quy trình, ↑↓/Enter/Esc, focus trap, điều hướng đúng màn/modal.
- [x] **Xuất Excel** `.xls` (HTML table + BOM UTF-8) cho lô hàng/danh bạ/dòng đã chọn; **in báo cáo lô hàng** theo bộ lọc + sort (`.print-doc#printArea`).
- [x] **A11y/keyboard**: focus trap modal & palette + trả focus khi đóng modal, skip-link, `aria-sort`/nhãn checkbox/pager/bulk.
- [x] **Contrast Sáng AA**: tối canvas gradient (`#154582→#235cad→#3673be→#447ec9`) + nền dòng highlight; `.row-warn/.row-bad` nền xanh đậm + inset border màu cảnh báo; `contrast-audit`: Sáng **0 dưới AA**, Tối 0 dưới AA.
- [x] Kiểm thử: `node --check` PASS; smoke PASS; E2E **50/50 PASS** (thêm 4 check); `glass-audit` 11/11 cả 2 theme; `visual-qa` 2 theme `issues: none`; giới hạn: môi trường chỉ có Chromium/Google Chrome — **chưa test thật Firefox/Safari/Edge**.

### 1.14a. Phase 1.16 — Nối hồ sơ lô: tab Tài liệu, liên kết dữ liệu, xoá mềm/hoàn tác, dirty-guard ✅ ĐÃ XONG (25/12/2026)

> Thực hiện sau Phase 1.17b (trước đây gác lại sơ bộ). Không commit/push (chờ người dùng yêu cầu).

- [x] Tab **Tài liệu** trong hồ sơ lô (`data-ship-tab="docs"`): upload/kéo-thả nhiều tệp, xem trước, **Thay thế** (version `v2 (thay cho …)`), **Xoá** (xác nhận + hoàn tác), checklist theo nhóm hàng/loại lô tự nhận diện (dùng `DATA.cargoProfiles` + tên tệp), tick tay, chọn profile thủ công, kết quả đối chiếu + nút **Đối chiếu tài liệu** (ghi lịch sử).
- [x] Panel **Liên kết hồ sơ**: booking container ↔ phân bổ container ↔ cut-off ↔ compliance ↔ tracking (trạng thái khớp/lệch/số mục thiếu + nút mở nhanh tới tab Booking, card phân bổ, card cut-off, card soát giấy tờ, tra cứu hành trình).
- [x] Xác nhận trước khi xoá (lô, liên hệ, container, tài liệu lô, dòng phí báo giá, công việc, thanh toán) + **xoá mềm** vào `state.recycleBin` + toast **Hoàn tác**.
- [x] **Dirty-guard**: chặn rời view/tab/lô khi form có thay đổi chưa lưu (modal xác nhận); modal form có bar “Ở lại / Rời đi không lưu”; `beforeunload` cảnh báo.
- [x] **Validate chéo**: ETA ≥ ETD, ngày thông quan ≥ ngày nộp, hạn thanh toán ≥ ngày phát hành, CFS cut-off ≤ SI cut-off, thanh toán ≤ còn phải thu, giá trị hoá đơn ≥ đã thu, trùng số booking/báo giá/tờ khai/hoá đơn, container dự kiến nguyên dương.
- [x] **Xác nhận trước khi “Điền từ rate card”** (hiển thị số dòng phí bị thay + tổng tiền sau thay).
- [x] Kiểm thử: `node --check` OK; smoke PASS; E2E **46/46 PASS** (thêm 2 check: tài liệu lô + liên kết; dirty-guard/validate/xoá mềm). Giới hạn: tệp chỉ lưu RAM theo phiên (không lưu vào JSON/localStorage), chưa OCR thật, liên kết chỉ đọc.

### 1.14. Phase 1.17 — Trải nghiệm vận hành & nền tảng ✅ ĐÃ XONG (25/12/2026)

> Yêu cầu: “Phase 1.17 — Trải nghiệm vận hành & nền tảng” (Phase 1.16 nối hồ sơ lô mới chuẩn bị sơ bộ và được gác lại).

- [x] Trung tâm thông báo: chuông + badge + panel; nguồn tự tính (approval pending, hóa đơn còn nợ, cut-off alerts); click deep-link tới lô/tab hoặc card Cut-off; “Đọc tất cả”; Esc/click ngoài đóng.
- [x] Duyệt 2 cấp cho “Duyệt thanh toán” (`requiredLevels`/`approvedLevel`/`levelLogs`) + bình luận (người, vai trò, thời gian, nội dung) + rút yêu cầu (người gửi/Quản trị); seed `ap-201-2` + comment mẫu.
- [x] Hash deep-link `#/<view>/<ship>/<tab>?ops=&stage=&q=&group=` + hashchange; F5/share link giữ view/lô/tab/bộ lọc.
- [x] Lưu localStorage (tuỳ chọn, mặc định tắt) + Xuất/Nhập JSON backup + Khôi phục dữ liệu mẫu (snapshot) + màn Cài đặt (data, hiển thị/định dạng cố định, tài khoản).
- [x] Đăng nhập/đăng xuất mô phỏng bằng overlay + chọn tài khoản; phiên RAM, đồng bộ select sidebar + badge vai trò.
- [x] Kiểm thử: smoke PASS; E2E **42/42 PASS**; `glass-audit` 11/11 cả 2 theme; visual QA 2 theme `issues: none`; contrast Sáng 38/1.543 dưới AA (0 dưới 3:1), Tối 0 dưới AA; `qa-states` 28 state, **73 ảnh `glass-*`**; cập nhật tài liệu, MANIFEST, zip, commit & push.
- [x] **Phase 1.16 ✅ ĐÃ XONG (25/12/2026):** xem mục 1.14a.
- [ ] Mở rộng Phase 1.17 (tuỳ chọn): Back/Forward đầy đủ bằng pushState/popstate; lưu theme + preferences theo tài khoản/backend; cấu hình ngôn ngữ/định dạng thật; lưu File upload bằng IndexedDB; thông báo có lịch sử/đánh dấu đã đọc lưu localStorage.

---

### 1.15. Phase 1.17b — Mở rộng Phase 1.17: lịch sử/đã đọc thông báo, preferences theo tài khoản, định dạng thật ✅ ĐÃ XONG (25/12/2026)

- [x] Lịch sử + trạng thái đã đọc thông báo: store `logiai-notif-store-v1`, tab Đang mở/Lịch sử, tự đánh dấu “Đã xử lý” + thời gian, click lịch sử mở lại lô/tab, “Đọc tất cả” theo tab, reset demo xoá store.
- [x] Preferences theo tài khoản (`logiai-account-prefs-v1`): theme/locale/dateFormat/currency/timezone/persistState; đổi người dùng/đăng nhập áp dụng ngay; hook backend `DATA.preferencesApiBase` (PUT preferences) khi cấu hình.
- [x] Cài đặt thật: VI/EN, dd/mm/yyyy ↔ mm/dd/yyyy ↔ yyyy-mm-dd, VND ↔ USD (tỷ giá mẫu 25.200), múi giờ (Asia/Ho_Chi_Minh/Asia/Singapore/UTC/America/Los_Angeles) + preview giờ/tiền tệ.
- [x] Áp dụng thật: `fmtD` cho bảng/chi tiết/in/lịch sử/thông báo; `fmtVnd` quy đổi hiển thị; `nowPartsInTz` cho tem thời gian mới; EN dịch nhãn chính (sidebar/topbar/tab/nút/Cài đặt/thông báo).
- [x] Kiểm thử: smoke PASS; E2E **44/44 PASS**; `glass-audit` 11/11 cả 2 theme; visual QA 2 theme `issues: none`; contrast Sáng 38/1.543 dưới AA (0 dưới 3:1), Tối 0 dưới AA; `qa-states` 28 state, 73 ảnh `glass-*`; cập nhật tài liệu, MANIFEST, zip, commit & push.
- [ ] Giới hạn: i18n chỉ phủ nhãn chính; ô nhập ngày/tiền gốc vẫn dd/mm/yyyy & VND; backend đồng bộ mới là hook, chưa có server thật; múi giờ chỉ tem thời gian mới; lịch sử tối đa 100 mục, mất khi xoá dữ liệu trình duyệt.
- [x] **Phase 1.18 đã xong (25/12/2026)** — xem mục 1.14c.

---

---

## 2. Phase 2 — MVP thật cho 1 luồng forwarder

Đề xuất luồng hẹp: **FCL export: RFQ/Booking → Chứng từ → Tracking → Debit Note**.

### 2.1. Mô hình dữ liệu & state machine
- [ ] Thiết kế schema: `shipment/job`, `customer`, `carrier`, `vendor`, `port`, `rate_card`, `charge_code`, `document`, `task`, `approval`, `audit_log`, `user/role`.
- [ ] State machine: `New → Booking → Docs → Customs → In-transit → Delivered → Billed → Closed`; định nghĩa ai được chuyển trạng thái, điều kiện, SLA.
- [ ] Master data: khách hàng, đại lý, hãng tàu, cảng, kho, mã phí, Incoterms, tỷ giá, biểu mẫu chứng từ.
- [ ] Versioning cho Rate Card/biểu mẫu; audit log bất biến.

### 2.2. Nền tảng backend
- [ ] Backend: **FastAPI (Python)** hoặc **NestJS (TypeScript)** — chọn theo kỹ năng team.
- [ ] **PostgreSQL** (có thể dùng `pgvector` sau này cho RAG).
- [ ] **Redis** cho cache/queue (BullMQ hoặc Celery).
- [ ] **S3-compatible storage** (AWS S3 / Cloudflare R2 / MinIO) cho chứng từ, ảnh POD.
- [ ] API REST/OpenAPI, validation (`Pydantic`/`Zod`), migration (`Alembic`/`Prisma`).
- [ ] Auth: Keycloak / Supabase Auth / Auth0 / Entra ID; RBAC theo vai trò Sales, Ops, Docs, Customs, Accounting, Manager, Admin.
- [ ] Audit trail: ai xem/sửa/duyệt/gửi, khi nào.

### 2.3. Nghiệp vụ lõi
- [ ] CRUD lô hàng, khách hàng, hãng tàu, rate card; import Excel/CSV nếu cần.
- [ ] Task/approval: việc cần làm, người phụ trách, hạn, trạng thái; notification.
- [ ] Chứng từ: upload PDF/ảnh, versioning, OCR/bóc tách, đối chiếu Invoice/Packing List/B/L, phát hiện lệch.
- [ ] Rule engine: kiểm tra trọng lượng, HS Code, Incoterms, Rate Card, phụ phí trùng.
- [ ] Debit note: tạo/import, đối soát, phê duyệt, xuất Credit Note/email điều chỉnh.
- [ ] Email: Gmail API/Google Workspace hoặc Microsoft Graph (Outlook 365); gửi thật, lưu luồng.
- [ ] Xuất PDF/chứng từ: WeasyPrint / Playwright / docxtemplater.
- [ ] Tracking: nhập tay/email trước, sau đó nối API carrier hoặc aggregator.

### 2.4. Tích hợp (làm dần, không cần ngay từ ngày 1)
- [ ] Hãng tàu/hàng không: API/EDI (Maersk, CMA CGM, COSCO, DHL…) hoặc aggregator (ShipsGo, Portcast, project44, Vizion…). **Cần hợp đồng/approval.**
- [ ] Hải quan: phần mềm khai báo VNACCS/ECUS được cấp phép hoặc qua đại lý hải quan; **không có API công khai cho mọi doanh nghiệp**.
- [ ] Kế toán/ERP: MISA, Fast, Odoo, SAP B1… đồng bộ công nợ/hóa đơn.
- [ ] Hóa đơn điện tử: MISA, Viettel, VNPT, BKAV… qua API nhà cung cấp.
- [ ] Zalo Official Account API (cần xác thực OA), webhook nhận tin.

### 2.5. Lớp AI (human-in-the-loop)
- [ ] OCR/Document AI: Google Document AI, Azure Document Intelligence, AWS Textract; hoặc self-host PaddleOCR/Tesseract.
- [ ] LLM: OpenAI/Anthropic/Gemini/Azure OpenAI hoặc self-host vLLM/Ollama nếu cần bảo mật.
- [ ] Output có schema (Zod/Pydantic), confidence, bắt buộc người duyệt trước khi ghi vào chứng từ/hải quan/kế toán.
- [ ] RAG trên chứng từ/rate card (pgvector); eval/prompt test (promptfoo/DeepEval).

### 2.6. Vận hành, bảo mật, chất lượng
- [ ] Docker, CI/CD (GitHub Actions), staging/prod.
- [ ] Sentry, Grafana/Prometheus/Loki, uptime monitoring.
- [ ] Backup 3-2-1, PITR; mã hóa at-rest/in-transit; secrets manager; CSP/WAF/rate limit.
- [ ] Test: pytest/Vitest, Playwright/Cypress E2E, k6 load test.
- [ ] Tuân thủ Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân nếu lưu dữ liệu khách hàng/tài xế/liên hệ.
- [ ] UAT với đội vận hành thật; đo KPI (thời gian xử lý/lô, tỷ lệ lỗi chứng từ, tiền thu hồi từ debit note).

---

## 3. Phase 3 — Mở rộng sau khi MVP ổn định

- [ ] Mở rộng sang các mảng: import, domestic/3PL, air freight, customs.
- [ ] Tự động hóa cảnh báo DEM/DET, roll tàu, cut-off; dự báo ETA.
- [ ] Claims workflow đầy đủ; vendor scorecard dùng dữ liệu thật.
- [ ] BI/dashboard quản trị (Metabase/Superset/Power BI).
- [ ] PWA/mobile hoặc Zalo Mini App cho đội hiện trường/tài xế.
- [ ] Multi-tenant nếu bán cho nhiều doanh nghiệp.

---

## 4. Bộ công cụ gợi ý (tóm tắt)

| Nhóm | Công cụ đề xuất |
|---|---|
| Frontend | Next.js/React + TypeScript + Tailwind/shadcn + TanStack Query + PDF.js |
| Backend | FastAPI hoặc NestJS; OpenAPI; Pydantic/Zod |
| DB & lưu trữ | PostgreSQL (+ pgvector), Redis, S3/R2/MinIO |
| Workflow/queue | BullMQ/Celery trước; Temporal/n8n khi quy trình dài |
| Auth | Keycloak / Supabase Auth / Auth0 / Entra ID; RBAC |
| Tài liệu/AI | Document AI (Google/Azure/AWS) hoặc PaddleOCR; LLM API hoặc self-host; schema validation |
| Email/Zalo | Gmail API/Microsoft Graph hoặc SMTP; Zalo OA API |
| Kế toán/hóa đơn | MISA/Fast/Odoo/SAP B1; nhà cung cấp hóa đơn điện tử VN |
| Hạ tầng | Docker, GitHub Actions, VPS/cloud (Viettel/VNPT/FPT/AWS/GCP/Azure) |
| Giám sát | Sentry, Grafana Cloud/Prometheus/Loki, Uptime Kuma |
| Test | Playwright/Cypress, pytest/Vitest, k6; promptfoo/DeepEval cho AI |
| Quản lý dự án | Jira/Linear, Notion/Confluence, Figma |

**Không nên làm ngay:** microservices, Kubernetes, Kafka, data lake, blockchain — dễ over-engineering trước khi có 1 luồng chạy ổn định.

---

## 5. Thứ tự ưu tiên gợi ý

1. Làm việc qua repo GitHub private `nmtuan201091/tuan-forward` (nhánh `main`) — đã push đến Phase 1.17b; Phase 1.16, 1.18 & 1.19 đã xong local (chưa commit/push). Trên máy khác `gh repo clone nmtuan201091/tuan-forward`; khi người dùng yêu cầu mới `git add -A && git commit && git push`. Tiếp theo: lưu claim/vision vào IndexedDB, đồng bộ backend khi có Phase 2, hoặc mở rộng nghiệp vụ.
2. Chốt mục tiêu A/B/C; nếu B, chốt đúng 1 luồng hẹp + 1 khách hàng/đội vận hành thử nghiệm.
3. Dựng backend + DB + auth/RBAC + CRUD lô hàng + audit log.
4. Làm chứng từ: upload → OCR → đối chiếu → duyệt → xuất email/PDF thật.
5. Nối tracking/debit note; sau đó mới tới hải quan/kế toán/Zalo.
6. Đưa AI/LLM vào ở lớp gợi ý, luôn có người duyệt.
7. UAT, đo lỗi, rồi mở rộng.

---

## 6. Definition of Done cho MVP

- [ ] Một lô hàng thật được tạo mới, có người phụ trách, trạng thái thay đổi và lưu DB.
- [ ] Upload được chứng từ thật, bóc tách/đối chiếu cho kết quả có thể kiểm tra lại.
- [ ] Có luồng duyệt nhiều bước, phân quyền và audit log.
- [ ] Xuất được email/PDF thật (không còn toast giả).
- [ ] Có ít nhất 1 tích hợp thật (email hoặc tracking) chạy ổn định.
- [ ] Có backup, monitoring, test E2E và tài liệu vận hành.


### 1.15. MVP v0.2 — 8 màn React + form/mutation + OIDC + backend FastAPI ✅ ĐÃ XONG (26/12/2026)

- [x] Chuyển 7 màn còn lại sang React (Shipments dùng TanStack Table + Virtual).
- [x] Form + mutation: Shipment (RHF + Zod), Contact (RHF + Zod), cut-off toggle, claim close, Debit Note reconcile, workflow toggle/run.
- [x] Auth dev + OIDC (oidc-client-ts PKCE) + RBAC UI/API.
- [x] Backend FastAPI + SQLAlchemy 2 + seed 60 lô/17 liên hệ/…; PostgreSQL config + docker-compose + Dockerfile + nginx.
- [x] Kiểm thử: backend pytest 7 passed; frontend typecheck/build PASS; E2E full-stack ALL PASS; mock mode & OIDC gate OK.
- [ ] Tiếp theo: Alembic migrations, phân trang server `/shipments` + `useInfiniteQuery`, upload S3/MinIO, audit log, code-split bundle, test PostgreSQL + IdP OIDC thật, upload file/thật & tích hợp ngoài (hãng tàu, hải quan, email/Zalo).
