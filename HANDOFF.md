# HANDOFF — Đã làm gì & trạng thái hiện tại

Cập nhật: **26/12/2026** (sau Phase 1.20 Theme B + trục giờ C, Phase 1.8 Glassmorphism + 1.9 tính cước/soát giấy tờ + 1.10 cảnh báo cut-off + 1.11 nghiệp vụ lõi lô hàng + 1.12 phân quyền Quản trị/Nhân viên + 1.13 số chứng từ/in PDF/CSV/lịch sử + 1.14 nhập CSV/rate card/xuất lịch sử/dọn dữ liệu mẫu + 1.15 nút đổi giao diện Sáng/Tối/Theo hệ thống + 1.17 trải nghiệm vận hành & nền tảng + 1.17b mở rộng 1.17 (lịch sử/đã đọc thông báo, preferences theo tài khoản, ngôn ngữ/định dạng thật) + **1.16 nối hồ sơ lô** + **1.18 bảng dữ liệu/a11y/contrast AA** + **1.19 nền tảng frontend (History API + IndexedDB tệp + color-scheme)** + **1.20 Theme B “Bàn điều phối” + trục giờ cut-off C**; **đã push repo private `nmtuan201091/tuan-forward`, nhánh `main`** — riêng Phase 1.16, 1.18, 1.19 & 1.20 mới làm local, chưa commit/push).

## 0. Bàn giao máy nhà — trạng thái hiện tại

- Gói chuyển máy: **`LogisticWeb-handoff-2026-12-24.zip`** (cùng cấp thư mục `LogisticWeb/`).
  Tóm tắt bàn giao đầy đủ: **`TRANG-THAI-BAN-GIAO.md`** (đọc trước tiên).
- Đã xong và push lên repo private `nmtuan201091/tuan-forward` (nhánh `main`): Phase 1 + 1.2 → **1.15, 1.17 và 1.17b** (các commit docs/1.14/1.15/1.17/1.17b sau commit đầu `bcd3987`); **Phase 1.16 đã xong local 25/12/2026; Phase 1.18, 1.19 & 1.20 đã xong local 26/12/2026 (chưa commit/push)**. Giao diện hiện tại là **Theme B “Bàn điều phối”** (`redesigned/ops.css`, nạp sau `theme.css`; `glass.css` (glassmorphism) và `brutal.css` giữ để rollback nhưng **không nạp**).
  Mới nhất (Phase 1.17): **trải nghiệm vận hành & nền tảng** — trung tâm thông báo (chuông + badge + panel, click
  deep-link, đọc tất cả), duyệt 2 cấp cho “Duyệt thanh toán” + bình luận + rút yêu cầu, hash routing deep-link,
  tự lưu localStorage (tuỳ chọn) + xuất/nhập JSON backup + khôi phục dữ liệu mẫu + màn Cài đặt, đăng nhập/đăng xuất
  mô phỏng. Trước đó: Phase 1.15 (theme Sáng/Tối/Theo hệ thống), Phase 1.14 (nhập CSV, rate card, xuất lịch sử),
  Phase 1.13 (số chứng từ, in PDF, lịch sử), RBAC, màn Lô hàng & Booking, tính cước/soát giấy tờ, cut-off.
  (Phase 1.16 — nối hồ sơ lô: tab Tài liệu, liên kết booking↔phân bổ↔cut-off↔compliance↔tracking, xác nhận xoá/
  xoá mềm/hoàn tác/dirty-guard/validate chéo — **đã xong local 25/12/2026**, chưa commit/push.)
  Mới nhất (Phase 1.17b): lưu lịch sử + trạng thái đã đọc thông báo (`logiai-notif-store-v1`, tab Đang mở/Lịch sử), preferences theo tài khoản (`logiai-account-prefs-v1`: theme/VI-EN/định dạng ngày/VND-USD/múi giờ; hook backend `preferencesApiBase`), Cài đặt cấu hình thật, EN dịch nhãn chính.
  Test mới nhất (sau Phase 1.20): smoke PASS, E2E **53/53 PASS**, visual QA `--tag ops` `issues: none` cả 2 theme, `ops-audit.cjs` **8/8 views** cả 2 theme, `contrast-audit` Sáng **0 dưới AA** / Tối 0 dưới AA; `glass-audit.cjs` chỉ còn dùng khi rollback glass.css.
- **Việc tiếp theo:** làm việc qua repo private **`nmtuan201091/tuan-forward`** (`gh repo clone nmtuan201091/tuan-forward`); commit/push các thay đổi mới; dọn kỹ thuật tuỳ chọn (gộp CSS, test Firefox/Safari/Edge, contrast audit, dữ liệu mẫu lệch); nếu làm thật
  thì chọn Phase 2. Prompt gợi ý: **PROMPT D** trong `PROMPT-TIEP-THEO.txt`.
- Rollback: đổi link `glass.css` trong `index.html` thành `brutal.css` (Brutalism) hoặc xoá link theme lớp cuối
  (quay về ERP trung tính `theme.css`).

## 1. Mục tiêu

- Phân tích webapp demo gốc **LogiAI OS** (nguồn gốc tham khảo, không phải repo của bạn) tại `https://sunlight3d.github.io/ColeVN/logiai-demo/`.
- Đánh giá xem đã đủ quy trình forwarder chưa và cần công cụ gì để hoàn chỉnh.
- Làm lại giao diện theo hướng bớt “AI-generated”.
- **Phase 1.2 (đã xong local):** hoàn thiện giao diện 6 màn desktop/mobile, dọn copy “AI”,
  gắn nhãn mô phỏng, accessibility, kiểm thử trình duyệt, ảnh before/after.

## 2. Đã hoàn thành

### 2.1. Phân tích webapp gốc

- Tải 4 file từ trang live, đối chiếu repo nguồn `sunlight3d/ColeVN` (thư mục `logiai-demo`) — chỉ để tham khảo baseline.
- Phân tích tĩnh bằng REA (JavaScript application analysis): **0 client route** (đúng với thiết kế chuyển view bằng state), không phát hiện API/mạng; lưu ý REA đánh dấu parse `app.js` một phần.
- Kiểm tra cấu trúc `window.LOGI_DATA`, tính nhất quán dữ liệu (5/6 workflow bật khớp nhãn), quét `fetch`/XHR/WebSocket/storage/eval/innerHTML.
- Xem chi tiết trong `PHAN-TICH-WEBAPP.md`.

### 2.2. Đánh giá & tư vấn

- Kết luận: demo chưa đủ cho quy trình forwarder thật; phù hợp làm prototype/demo.
- Liệt kê bộ công cụ cần thiết (frontend, backend, DB, lưu trữ, workflow, OCR/AI, tích hợp, bảo mật, DevOps) — xem `NEXT-STEPS.md` mục 4.

### 2.3. Giai đoạn 1 — làm lại giao diện

Đã tạo bản mới trong `redesigned/` (không sửa bản gốc trong `baseline/`):

- **`theme.css`:** lớp override phủ lên `styles.css`: bảng màu trung tính (nền `#F4F5F7`, card trắng, viền `#E4E7EC`, nhấn navy `#1F4E79`), sidebar sáng 236px, topbar 52px, font hệ thống 13px, bo góc 4–6px, shadow nhẹ. Bỏ gradient/glow/pulse/shimmer/emoji, ẩn `.pulse-dot` và `.kpi-icon`.
- **`index.html`:** nạp thêm `theme.css`; đổi nhãn sidebar/topbar/modal/Copilot.
- **`data.js`:** thêm `shipments` gồm 9 lô mẫu (3 lô cho mỗi mảng vận hành).
- **`app.js`:** dashboard thêm card **“Lô hàng cần xử lý hôm nay”** (bảng 7 cột, lọc theo mảng đang chọn) + nút chuyển sang Chứng từ & Tracking; đổi nhãn KPI/chart/risk/feed; bỏ emoji; sửa lời chào Copilot.
- **`styles.css`:** giữ nguyên (chỉ bị override bởi `theme.css`).

### 2.4. Phase 1.2 — hoàn thiện giao diện (đã xong local)

Chi tiết checklist + bằng chứng trong **`QA-CHECKLIST.md`**. Tóm tắt thay đổi:

- **Visual QA bằng browser thật (Chromium headless):** chụp before/after 6 màn × 3 độ rộng (1440/1280/390) vào `assets/qa/`, ghi lỗi tràn/copy tự động. Xem ảnh trước khi sửa (`before-*`) và sau khi sửa (`after-*`), cộng 7 ảnh trạng thái tương tác.
- **Sửa lỗi bố cục:**
  - Mobile ≤860px trước đây không có cách mở sidebar → thêm nút menu `#btnMenu`, backdrop `#sidebarBackdrop`, đóng khi chọn màn/bấm nền/Esc; topbar mobile không sticky.
  - Bảng queue dashboard bị cắt cột Phụ trách ở 1280px → `min-width` 1040 → 940; hàng dưới dashboard xếp 1 cột dưới 1360px (hết cắt badge/bảng hiệu suất NCC).
  - Workbench chứng từ + tab-pills wrap gọn ở 390px; bỏ gradient header.
- **Dọn copy “AI”:** toàn bộ tiêu đề/nút/KPI/log/agent/data mẫu chuyển sang ngôn ngữ nghiệp vụ (ví dụ “AI Soát lỗi” → “Soát lỗi & cập nhật Tracking”, “AI Score” → “Điểm đánh giá”, “AI Agents đang chạy” → “quy trình đang bật”, tên agent → “Đối soát chứng từ”, “Kiểm toán cước”…). Giữ thương hiệu **LogiAI / LogiAI OS / Trợ lý LogiAI**.
- **Nhãn mô phỏng rõ ràng:** badge topbar **“Bản mô phỏng”** (`#demoBadge`); nút gửi đổi thành “Mô phỏng gửi báo cáo / NCC / khách hàng / đối tác / bắn Zalo Ops”; toast có tiền tố `[Mô phỏng]`; modal footer có ghi chú “Bản mô phỏng — nội dung chỉ hiển thị, không gửi email/Zalo thật.”; camera preview ghi “MÔ PHỎNG • OCR + DETECT”.
- **Dọn style trang trí:** bỏ gradient vùng biểu đồ OTIF (đổi nền phẳng + bảng màu navy), bỏ `animation` inline; bỏ ký hiệu ✓/⚠; inline style trong `app.js` giảm **143 → 3** (chỉ còn width thanh tiến độ và tọa độ khung camera — dữ liệu động).
- **Accessibility:** `aria-label` cho nút đóng; label sr-only cho input/textarea/search; `role="dialog"`, `aria-modal`, `aria-hidden`, `aria-expanded`, `aria-live`; focus-visible; card debit note thao tác được bằng bàn phím; Esc đóng drawer/modal/Copilot/sidebar.
- **Sửa lỗi logic nhỏ:** toggle workflow cập nhật badge đầu màn + footer sidebar; chạy thử cập nhật tổng lượt chạy (`#wfRunsBadge`). Mỗi lần toggle re-render màn workflows.
- **Kiểm thử mới:** `scripts/smoke-test.cjs` (mở rộng), `scripts/visual-qa.cjs`, `scripts/e2e-test.cjs`, `scripts/qa-states.cjs`, `scripts/cdp-utils.cjs`.
- **Tài liệu:** thêm `QA-CHECKLIST.md`; cập nhật `README.md`, `NEXT-STEPS.md`, `AGENT-BRIEF.md`, `MANIFEST.txt`.
- **Hướng dẫn thao tác:** `HUONG-DAN-THAO-TAC.md` — quy trình 10 bước cho một đơn hàng mẫu (SHP-261201), bảng thật/mô phỏng, FAQ.

### 2.5. Phase 1.3 — Tải chứng từ trực tiếp + hộp thư mô phỏng (24/12/2026)

- **Upload chứng từ ngay trên web** (màn Chứng từ XNK & Tracking, dữ liệu chỉ trong RAM):
  - Card “Tải chứng từ / hóa đơn lên”: vùng kéo-thả + chọn nhiều tệp (`#uploadDropzone`, `#docFileInput`), hỗ trợ PDF, ảnh, XML, CSV, TXT, Excel, Word; tối đa 10 MB/tệp; tệp sai định dạng/quá cỡ bị bỏ qua và báo toast.
  - Danh sách tệp (`#uploadedDocsList`): loại, tên, dung lượng, nguồn, giờ thêm, trạng thái; hành động Xem trước (ảnh/PDF inline, text đọc thật, tệp email hiện metadata), Đưa vào ô đối chiếu (tệp text đổ nội dung thật vào `#docRawInput`; tệp khác chèn khối mô phỏng bóc tách), Xoá, Xoá tất cả.
  - `rawText` của textarea được escape HTML; nội dung người dùng sửa được giữ qua `state.docRawOverride`.
- **Hộp thư chứng từ (mô phỏng):** 3 email mẫu trong `DATA.inboxMessages` (5 tệp đính kèm) vào cùng danh sách upload; nút “Lấy tệp” từng email và “Quét hộp thư” (delay 600ms); chống trùng bằng `mailRef`; xoá tệp thì email có thể lấy lại. Ghi chú rõ trong UI: kết nối Gmail/Outlook/IMAP thật cần backend + API/OAuth.
- **Không làm thật:** chưa upload lên server/lưu trữ, chưa OCR thật, chưa gọi mail API; kết quả đối chiếu vẫn theo kịch bản mẫu đang chọn.
- File mới/đổi: `redesigned/app.js` (2143 dòng), `redesigned/data.js` (934 dòng, thêm `inboxMessages`), `redesigned/theme.css` (1238 dòng), tests/tài liệu; index.html không đổi selector cũ, chỉ thêm CSS class/aria trong JS.

### 2.6. Phase 1.4 — Tra cứu hành trình tàu theo số tàu / số chuyến (24/12/2026)

- **Card “Tra cứu hành trình tàu & chuyến”** trong màn Chứng từ XNK & Tracking:
  - Nhập **tên tàu, IMO, MMSI, số chuyến, số B/L hoặc mã lô** (Enter hoặc nút “Tra cứu hành trình”); không phân biệt hoa/thường, có/không dấu; nhiều từ khóa khớp đồng thời.
  - Chip ví dụ 4 chuyến; kết quả gồm: tàu + chuyến + hãng/dịch vụ/lô, trạng thái + badge “Mô phỏng”, IMO/MMSI/cờ/loại tàu/B/L/cập nhật, vị trí (mô tả, tọa độ, tốc độ, hướng), lịch trình cảng (POL/trung chuyển/POD với ATA/ETA/ATD/ETD), mốc hành trình, nguồn dữ liệu, link ngoài **MarineTraffic / VesselFinder** (tab mới, noopener).
  - Bảng tracking lô hàng: cột Phương thức & Hãng hiện link “Tàu … • chuyến …” cho lô có dữ liệu tàu → bấm là tra cứu.
  - Không tìm thấy → thông báo rõ trong kết quả + gợi ý cần backend/API; query rỗng → nhắc nhập.
- **Dữ liệu mẫu:** `DATA.vesselTracking` 4 chuyến (Maersk Stralsund 461S → SHP-261201; COSCO Aries 058W → SHP-261204; SITC Haiphong 2612S → IMP-261202; CMA CGM Marco Polo 0FL9RW1MA → SHP-261211). Ghi chú rõ số IMO/MMSI chỉ minh họa, dữ liệu mô phỏng.
- **Điểm nối API thật:** `DATA.trackingApiBase = ""` mặc định. Điền base URL backend → `GET {base}/tracking?q=<từ khóa>`, JSON cùng cấu trúc phần tử `vesselTracking`; lỗi → toast cảnh báo + fallback dữ liệu mẫu. Lý do cần proxy: CORS + không được để lộ API key ở client.
- Nguồn thật gợi ý (ghi trong `QA-CHECKLIST.md` mục 7.2): AIS (AISStream.io, Datalastic, VesselAPI, MarineTraffic, VesselFinder, FleetMon); hãng tàu (Maersk, Hapag-Lloyd, CMA CGM, SITC/OOCL/COSCO portal/EDI); aggregator (ShipsGo, Portcast, project44, Vizion, Terminal49); trang lịch tàu có thể scrape server-side nếu được phép nhưng ưu tiên API.
- File đổi: `redesigned/app.js` (2429 dòng), `redesigned/data.js` (1032 dòng), `redesigned/theme.css` (1339 dòng); `index.html` giữ nguyên; tests + tài liệu + ảnh trạng thái.

### 2.7. Phase 1.5 — Tab “Danh bạ” (24/12/2026)

- **Mục điều hướng mới** “Danh bạ” (`data-view="contacts"`, nhóm “Danh mục & Liên hệ”, badge `#navContactCount`); tổng **7 màn** (giữ nguyên 6 màn cũ). Bố cục sidebar thêm section mới.
- **Dữ liệu mẫu** `DATA.contacts`: 17 liên hệ (6 khách hàng, 4 hãng tàu, 2 nhà xe, 2 đại lý/kho bãi, 3 nội bộ) — thông tin hãng tàu/nhà xe khớp `DATA.carriers`; trường: tên, nhóm, người liên hệ, chức danh, điện thoại, email, Zalo, địa chỉ, thẻ, ghi chú, lô hàng liên quan, ngày cập nhật.
- **Màn Danh bạ:** KPI (tổng/khách hàng/đối tác vận tải & dịch vụ); tìm kiếm đa trường; lọc tab-pill (Tất cả/Khách hàng/Hãng tàu & Nhà xe/Đại lý & Kho/Nội bộ) kèm số lượng; bảng liên hệ có link `tel:`/`mailto:`, thẻ, ghi chú; **Chi tiết** (modal); **Thêm/Sửa** (modal form có validate bắt buộc tên + cần điện thoại hoặc email + email đúng định dạng; lưu RAM; thêm mới đưa về bộ lọc Tất cả); **Xoá** (RAM, cập nhật badge + toast); **Xuất CSV** thật phía trình duyệt (Blob UTF-8 BOM, tệp `danh-ba-lien-he.csv`, 12 cột).
- **Modal chung:** ghi chú mô phỏng đổi thành “Bản mô phỏng — nội dung chỉ hiển thị/lưu trong RAM, không gửi email/Zalo thật.”; thêm `window.__closeModal`.
- **Responsive:** bảng trong `.table-wrap` cuộn ngang mobile; form 1 cột ≤860px; badge nhóm không wrap; cột thao tác đủ chỗ 3 nút.
- File đổi: `redesigned/index.html` (188 dòng, thêm nav Danh bạ), `redesigned/app.js` (2841 dòng), `redesigned/data.js` (1172 dòng, thêm `contacts`), `redesigned/theme.css` (1398 dòng); tests + tài liệu + ảnh trạng thái (`after-contacts-1440.png`, `after-contact-form-1440.png`, `after-contacts-390.png`).

### 2.8. Phase 1.6 — Giao diện Brutalism (24/12/2026)

- Skill áp dụng: **`brutalism`** thuộc bộ `dsh-design-skills` (thư mục `~/.dsh/profiles/tuan/node_modules/dsh-design-skills/skills/brutalism`), tên “粗野主义风格（Brutalism / Neo-brutalism）”.
- Thêm **`redesigned/brutal.css`** (1318 dòng), nạp sau `theme.css` trong `index.html`; không đổi logic JS/dữ liệu. **Rollback:** bỏ `<link href="brutal.css">` là về theme ERP trung tính cũ.
- Token: đen `#000` / trắng `#fff` / vàng `#ffde00` / cam `#ff4d00` (2 màu nhấn); `border-radius: 0 !important`, `background-image: none !important` (bỏ mọi gradient), `animation/transition/backdrop-filter: none` toàn cục.
- Thiết kế lại toàn bộ 7 màn + modal/drawer/Copilot/toast: sidebar trắng viền đen 4px, section label đen/vàng, nav active đen/trắng; topbar trắng viền dưới 4px; tiêu đề trang khối vàng chữ đen Arial Black 900 uppercase viền 3px + shadow 4px; card trắng viền 3px + hard shadow; KPI luân phiên trắng→vàng→cam→đen; bảng header đen chữ trắng monospace, hàng hover vàng, hàngđối soát lỗi nền cam/vàng; nút viền 3px đen shadow 3px, hover dịch và tăng shadow; badge vuông viền 2px; form/input viền đen focus nền vàng; biểu đồ OTIF nền vàng/đường đen/cam; vision camera nền vàng; workflow node hoàn tất nền đen; console log đen; modal/drawer header đen; toast đen/vàng/cam.
- Chi tiết: `app.js` đổi màu SVG biểu đồ OTIF + đường xu hướng drawer sang đen/vàng/cam; `index.html` chuyển header Copilot từ inline style sang class `.copilot-brand*` (thêm style tương đương vào `theme.css` để rollback vẫn đẹp); thêm style `.sr-only` nền trong suốt cho brutalism.
- E2E: sửa các so sánh `innerText` thành không phân biệt hoa/thường (do `text-transform: uppercase` làm Chrome trả text uppercase).
- File mới/đổi: `redesigned/brutal.css` (mới, 1318 dòng), `redesigned/theme.css` (1413 dòng), `redesigned/index.html` (190 dòng, thêm link brutal.css + class copilot), `redesigned/app.js` (2841 dòng, màu chart), tests/tài liệu.
- Kiểm tra theo checklist skill: `scripts/brutal-audit.cjs` → **PASS 10/10 states** (7 màn + modal + drawer + copilot): 0 border-radius, 0 background-image/gradient, 0 shadow blur/inset/alpha, border ≥2px màu đen, background chỉ trắng/đen/vàng/cam, tiêu đề 900/30px uppercase.

### 2.9. Phase 1.7 — Phân bổ Container / Seal / Chuyến tàu (FCL & LCL) (24/12/2026)

- **Nghiệp vụ:** FCL = mỗi lô có 1-nhiều container riêng, mỗi container có số container (ISO 6346), loại, seal riêng, VGM, seal hải quan, gate-in, chuyến tàu; LCL = hàng vào CFS, consolidator đóng ghép nhiều HBL vào container chung + CFS seal; app theo dõi consol/container và HBL của khách (đánh dấu “Lô của bạn”). Hàng không/nội địa không phân bổ container.
- **Dữ liệu mới (`data.js`):** `containerAllocations` gồm 2 mẫu:
  - `SHP-261201` (FCL): booking `MAEU-BKG-8821401`, B/L `MAEU904821772`, 2 container `40'HC`: `MSKU9042189` (seal `MA-SL-771204`, Shipper seal, VGM 14.780 kg, Maersk Stralsund 461S, gate-in 10/12 14:20, Chờ lên tàu) và `MSKU9042194` (seal `MA-SL-771205`, VGM 14.920 kg, cùng chuyến).
  - `IMP-261198` (LCL): HBL `SITC26LCL0712`, MBL `SITC26128855`, consol `CONS-2612-07`, CFS Ningbo → CFS Nam Đình Vũ, cut-off 25/11, nhận CFS 26/11; 3 HBL ghép (`…0712` của Dệt may Sông Hồng, `…0713`, `…0714`); container ghép `SITU9042180` (40'HC, CFS seal `HQ-889201`, seal hải quan `CN-CUS-118204`, VGM 13.850 kg, SITC Qingdao 2611N, Đã lên tàu — đang chở).
  - Thêm lô `IMP-261198` vào `operations[ops-import].shipments` (hiện ở bảng tracking & selector khi chọn mảng Nhập khẩu) và thêm chuyến mẫu thứ 5 `SITC Qingdao • 2611N` vào `vesselTracking` (HBL `SITC26LCL0712`) để nút tra cứu tàu của container LCL có kết quả.
- **UI (`app.js` + CSS):** card **“Phân bổ Container / Seal & Chuyến tàu”** trong màn Chứng từ (trước card tra cứu tàu):
  - Selector lô (`#allocShipmentSelect`, mặc định ưu tiên lô đã có phân bổ); FCL hiển thị meta Booking/B/L/Chuyến + bảng container; LCL hiển thị meta HBL/MBL-Consol/CFS/Cut-off/Ngày nhận/Booking + bảng HBL ghép + bảng container ghép/CFS seal.
  - Nút **Thêm container / Thêm container ghép**, **Tra cứu tàu**, **Sửa**, **Xoá** từng container. Form modal `#containerForm`: số container, loại (20'DC/40'DC/40'HC/40'RF/20'RF), số seal, loại seal (Shipper/Carrier/CFS/Customs), người gán, seal hải quan, VGM, chuyến (chọn từ `vesselTracking`), gate-in, trạng thái.
  - **Validate ISO 6346**: 4 chữ + 6 số + 1 check digit (chữ thứ 4 thuộc U/J/Z, tính check digit); bắt buộc seal; VGM số dương; chống trùng số container toàn hệ thống; lỗi hiện trong form.
  - Chạy **Tra cứu tàu** từ dòng container → gọi `searchVesselTracking(vessel + voyage)`.
  - CSS mới cho `.alloc-*` trong `theme.css` (fallback theme cũ) và `brutal.css` (giữ luật brutalism).
  - Lưu RAM; F5 về mặc định.
- **Kiểm thử:** smoke thêm checks cho 2 allocation + 5 voyages; E2E thêm kịch bản **container allocation** → tổng **24/24 PASS** (FCL list 2 container, track link 461S, ISO reject `ABC123`, thêm `MSKU9042208` + seal + chuyến, trùng số bị từ chối, sửa seal/trạng thái, xoá; chuyển mảng Nhập khẩu → LCL `IMP-261198` 3 HBL + container ghép `SITU9042180`/`HQ-889201`, form mặc định CFS seal, tra cứu SITC Qingdao 2611N; trả lại mảng Xuất khẩu).
- **Ảnh mới:** `assets/qa/brutal-allocation-1440.png` (FCL), `assets/qa/brutal-allocation-lcl-1440.png` (LCL). Visual QA `--tag brutal` issues none; brutal audit vẫn 10/10 states.
- File đổi: `redesigned/app.js` (3365 dòng), `redesigned/data.js` (1294 dòng), `redesigned/theme.css` (1425 dòng), `redesigned/brutal.css` (1330 dòng); `index.html` không đổi.

### 2.10. Kiểm thử đã chạy (24/12/2026)

| Lệnh | Kết quả |
|---|---|
| `node --check redesigned/app.js` | OK (3365 dòng) |
| `node --check redesigned/data.js` | OK (1294 dòng) |
| `node scripts/smoke-test.cjs` | PASS |
| `node scripts/glass-audit.cjs` | **PASS 10/10 states** (theme glassmorphism hiện tại) |
| `node scripts/visual-qa.cjs --tag glass` | 7 màn × 3 viewport dưới theme glassmorphism, `issues: none` |
| `node scripts/e2e-test.cjs` | **PASS 44/44** (gồm 42 kịch bản trước + 2 kịch bản Phase 1.17b: đọc/lịch sử thông báo bền; locale/date/currency/timezone + theme theo tài khoản) |
| `node scripts/qa-states.cjs --tag glass` | 28 ảnh trạng thái `glass-*` (gồm 4 ảnh dark-ui + 4 ảnh Phase 1.17: notifications, settings, ship-tasks, login; **73 ảnh glass unique**) |
| `node scripts/brutal-audit.cjs` | Chỉ còn đúng cho lớp Brutalism cũ (không nạp) — không dùng nghiệm thu |

Chi tiết từng mục kiểm tra nằm trong `QA-CHECKLIST.md` mục 3.

### 2.11. Phase 1.8 — Giao diện Glassmorphism xanh dương nhạt (24/12/2026)

- Tạo `redesigned/glass.css` (~1.000 dòng) nạp sau `theme.css`; **bỏ link `brutal.css`** khỏi `index.html` và thêm link `glass.css` (giữ `brutal.css` để rollback).
- Nền gradient xanh dương nhạt `#1a4f9c → #2a6cc0 → #4a8ad6 → #6aa3e6` + 2 blob sáng; card kính `rgba(255,255,255,0.14)` + tint xanh đậm `rgba(10,38,82,0.36)` + `backdrop-filter: blur(20px)` + viền sáng `1px rgba(255,255,255,0.28)` + bo góc `20px` + shadow mềm `0 8px 32px rgba(8,32,76,0.28)`; chữ trắng/hệ trắng, không chữ đen thuần.
- Phủ toàn bộ 7 màn + sidebar/topbar/KPI/bảng/nút/badge/form/modal/drawer/Copilot/toast/upload/mailbox/tracking/allocation/contacts/vision/workflow; đồng bộ `.legend-swatch`.
- `app.js`: đổi màu SVG OTIF + đường xu hướng drawer + icon inline sang palette trắng/xanh nhạt (`#ffffff`, `#a9dcff`, grid `rgba(255,255,255,0.28)`, tooltip `rgba(8,30,68,0.82)`); sửa badge phân bổ hết `undefined`.
- `scripts/smoke-test.cjs` cập nhật assert `glass.css` sau `theme.css` + token glass; thêm `scripts/glass-audit.cjs` kiểm computed style → **PASS 10/10 states** (độ phủ kính 47–71%, ngưỡng audit ≤80%).
- Kiểm thử: smoke PASS, E2E **24/24 PASS**, visual QA `--tag glass` `issues: none`, `qa-states --tag glass` 15 ảnh; ảnh `glass-*` mới, giữ `brutal-*`.
- Chi tiết: `QA-CHECKLIST.md` mục 11; `TRANG-THAI-BAN-GIAO.md` mục 3.

### 2.12. Phase 1.9 — Tính cước theo khối lượng vs thể tích & soát giấy tờ đặc biệt (24/12/2026)

- `data.js`: thêm `cargoCalcOptions` (4 chế độ quy đổi), `cargoCalcSample`, `complianceDocTypes` (17 loại giấy tờ) và `cargoProfiles` (13 nhóm hàng: động vật sống, động vật & sản phẩm động vật, gỗ, thực vật/nông sản, thực phẩm, thiết bị y tế, thuốc, hóa chất, dệt may, điện tử, đồ chơi, sắt thép, hàng thường).
- `app.js`: thêm state `cargoCalc`, `complianceProfileId`, `complianceChecked`; card `#cargoCalcCard` trong màn Chứng từ (nhập khối lượng thực, số kiện, CBM hoặc D×R×C; 4 chế độ quy đổi; đơn giá kg/CBM; nút lấy số liệu từ Packing List `#btnParsePackingList`, nút điền số mẫu `#btnSampleCalc`; kết quả `#calcResult` tự so sánh khối lượng thực vs trọng lượng thể tích, chọn cách tính theo bên lớn hơn); card `#complianceCard` (chọn nhóm hàng hoặc tự nhận diện theo từ khóa; tự dò giấy tờ từ nội dung chứng từ + tên tệp đã tải lên; cảnh báo giấy tờ còn thiếu; tick tay giấy tờ khách đã có; kết quả `#complianceResult`).
- `glass.css`: thêm style cho `.calc-form`, `.form-row-3`, `.calc-result`, `.compliance-result`, `.compliance-banner`, `.compliance-item`; `glass-audit.cjs` audit thêm `.calc-result`/`.compliance-result`; `qa-states.cjs` thêm ảnh `glass-cargo-calc-1440.png`.
- Kiểm thử: smoke PASS (data 4 modes / 13 profiles / 17 doc types + code/class), E2E **26/26 PASS** (thêm 2 kịch bản: parse Packing List 225 kiện/7.420 kg/58,40 CBM → tính theo thể tích; D×R×C 60×40×30×225 → 16,20 CBM/16.200 kg; nâng 20.000 kg → tính theo khối lượng; soát Dệt may thiếu C/O + kiểm nghiệm, Gỗ thiếu kiểm dịch thực vật + hun trùng, tick tay C/O, Thiết bị y tế thiếu giấy phép nhập khẩu), `glass-audit` 10/10 PASS, visual QA `--tag glass` `issues: none`.
- Lưu ý: quy tắc/đơn giá/nhóm hàng là mô phỏng, chưa nối biểu giá/quy định/mã HS thật; dữ liệu lưu RAM.
- Chi tiết: `QA-CHECKLIST.md` mục 12; `TRANG-THAI-BAN-GIAO.md` mục 3.3.

### 2.13. Phase 1.10 — Cảnh báo cut-off CFS / SI (24/12/2026)

- `data.js`: thêm `cutOffDemoNow = "10/12/2026 10:30"` và `cutOffDeadlines` (5 lô mẫu: SHP-261201/204/211 xuất khẩu, IMP-261198/202 nhập khẩu) với hạn CFS cut-off, SI cut-off, cờ `docsUpdated`, ghi chú giấy tờ thiếu.
- `app.js`: thêm state `cutOffCargoMarked` / `cutOffDocsMarked`; card `#cutOffCard` trong màn Chứng từ (bảng theo dõi theo mảng vận hành đang chọn: Lô/Khách, CFS cut-off + đếm ngược, SI cut-off + đếm ngược, Hàng hoá, Chứng từ, Cảnh báo, Thao tác). Hàng hoá = đã cập nhật khi lô có phân bổ container hoặc bấm “Ghi nhận hàng hoá”; chứng từ theo `state.cutOffDocsMarked`; cảnh báo đỏ khi quá hạn (“Quá hạn CFS/SI cut-off …: chưa cập nhật …”), vàng khi còn ≤24 giờ (“Sắp đến … cut-off…”), vàng khi còn xa; đủ → “Đã cập nhật trước cut-off.”; nút ghi nhận cập nhật ngay bảng + badge (`#cutOffBadge`) và toast.
- `glass.css`: thêm `.cutoff-summary`, `.cutoff-table`, `.cutoff-alerts`, `.cutoff-alert.is-warning/.is-danger`, `.cutoff-btn`.
- Kiểm thử: smoke PASS (5 cut-off entries + code/class); E2E **27/27 PASS** (thêm kịch bản cut-off: export 3 dòng, SHP-261201 thiếu chứng từ → cảnh báo SI; SHP-261204 thiếu hàng hoá + chứng từ → cảnh báo CFS+SI; ghi nhận chứng từ SHP-261201 → dòng OK; ghi nhận hàng hoá SHP-261211 → dòng OK; SHP-261204 vẫn cảnh báo chứng từ; chuyển import → IMP-261202 “Quá hạn”, IMP-261198 không cảnh báo); `glass-audit` 10/10; visual QA `--tag glass` `issues: none`; ảnh `glass-cargo-calc-1440.png` (full page) đã có card cut-off.
- Lưu ý: mốc giờ là mốc mô phỏng (không phải giờ hệ thống thật); trạng thái chứng từ từng lô là dữ liệu mẫu + ghi nhận tay; trạng thái ghi nhận lưu RAM.
- Chi tiết: `QA-CHECKLIST.md` mục 13; `TRANG-THAI-BAN-GIAO.md` mục 3.4.

### 2.14. Rà soát contrast chữ/nền (24/12/2026)

- Thêm `scripts/contrast-audit.cjs` (chụp render 7 màn → canvas lấy mẫu nền → composite màu chữ → tỉ lệ WCAG xấp xỉ). Phát hiện chữ chìm: nút primary 2.1–2.4:1, tab-pill 2.2–2.6:1, header bảng 2.7–2.9:1, nhãn sidebar 2.85:1, mũi tên workflow 2.4:1, chữ phụ 10–11px 2.7–3.8:1.
- Sửa `glass.css`: `--glass-tint 0.36 → 0.54`, sidebar/topbar/active nav/copilot-fab/contact-tag/score-pill/mail-attachment tối hơn, nút primary/outline/soft-danger + tab-pill + th + badge thêm dark tint, nâng alpha 87 khai báo chữ (0.80–0.98), `--text-muted 0.9`, `--text-subtle 0.8`, `cell-sub 0.98`, chart labels trong `app.js` 0.72 → 0.9; gradient `#1a4f9c → #2a6cc0 → #4384d2 → #4f8bd8`.
- Đo lại: 0 phần tử dưới 3:1 trên 7 màn; 22/1.255 còn 4.09–4.49:1 (nhãn rất nhỏ; sát dưới AA). `smoke` PASS, `glass-audit` 10/10, `e2e` 27/27, visual QA `issues: none`, ảnh `glass-*` chụp lại; MANIFEST/zip cập nhật.
- Chi tiết: `QA-CHECKLIST.md` mục 14; `TRANG-THAI-BAN-GIAO.md` mục 3.5.

### 2.15. Phase 1.11 — Nghiệp vụ lõi: Lô hàng & Booking (24/12/2026)

- `data.js`: thêm `shipmentStages` (8 chặng: new → booking → docs → customs → transit → delivered → billed → closed) và `coreShipments` (5 hồ sơ mẫu: SHP-261201/204/211, IMP-261198/205) gồm thông tin cơ bản, booking, quote items, customs, invoice + payments, tasks, approvals.
- `index.html`: thêm nav-item `data-view="shipments"` “Lô hàng & Booking” (màn thứ 8, badge `#navShipmentCount`).
- `app.js`: thêm state `coreShipments`, `selectedShipId`, `shipTab`, `shipSearch`, `shipStageFilter`, counter; view `renderShipments()` (4 KPI, tìm kiếm/lọc theo chặng, bảng 7 cột, nút “+ Thêm lô hàng”); hồ sơ `#shipDetailCard` với stepper 8 chặng + 6 tab (Tổng quan, Booking, Báo giá, Tờ khai hải quan, Hóa đơn & thanh toán, Công việc & duyệt); modal thêm/sửa lô hàng validate; CRUD + đồng bộ queue `DATA.shipments`; `tryAdvanceCoreShipment()` kiểm tra điều kiện từng bước; `bindShipmentEvents()`.
- `glass.css`: `.ship-core-table`, `.ship-detail`, `.ship-stepper/.ship-step`, `.ship-tabs`, `.ship-summary-row`, `.ship-section-title`, `.bk-container-row`, `.quote-items-table`, `.pay-table`, `.quote-total-row`, `.ship-task-list/.ship-task`, `.ship-approval-list/.ship-approval`, `.ship-inline-add`; `.ship-core-table` min-width 1080px cuộn ngang trong `.table-wrap`.
- Kiểm thử: smoke PASS (8 stage, 5 core samples, sub-records, code/class, nav); E2E **30/30 PASS** (thêm 3 kịch bản: list/search/filter + validate + tạo/sửa/xoá lô `SHP-261231`; sửa booking/quote/customs/invoice/payment/task/approval, duyệt tờ khai → submitted, hóa đơn → đã thanh toán; chặn chuyển chặng + happy path `IMP-261232` qua 8 bước rồi xoá dọn); `glass-audit` **11/11 states**; visual QA `--tag glass` 8 màn `issues: none`; `qa-states` thêm `glass-shipments-1440.png`; ảnh `glass-shipments-1280/1440/390.png`; tổng 38 ảnh `glass-*` unique.
- Lưu ý: dữ liệu lưu RAM; chưa DB/auth/RBAC/audit log thật; “Điều phối viên” chỉ là nhãn; chưa xuất PDF báo giá/hóa đơn; approval chưa có lịch sử bất biến; các màn Chứng từ/Container vẫn dùng dữ liệu mẫu riêng, chưa tự sinh booking/alloc từ hồ sơ mới.
- Chi tiết: `QA-CHECKLIST.md` mục 15; `TRANG-THAI-BAN-GIAO.md` mục 3.6.

### 2.16. Phase 1.12 — Phân quyền mô phỏng: Quản trị / Nhân viên (24/12/2026)

- `data.js`: `authRoles` (`admin` wildcard `*`; `staff` 12 quyền), `authUsers` (3 người mẫu: Trần Minh Quân — Quản trị; Nguyễn Thu Hà, Vũ Thị Lan — Nhân viên), `authPermissions` (20 quyền có nhóm/nhãn).
- `index.html`: topbar badge `#authRoleBadge`; sidebar footer `.auth-box` (“Người dùng mô phỏng”) với `#authUserSelect`, nút `#btnAuthInfo` “Xem quyền”, ghi chú `#authPermNote`.
- `app.js`: state `currentUserId`; `currentAuthUser()`, `currentAuthRole()`, `can(perm)`, `requirePermission(perm, actionLabel)`, `updateAuthUI()`, `switchAuthUser()`, `openPermissionInfo()` (modal ma trận quyền), `initAuthUI()`; gắn guard/disabled cho: xoá lô hàng, sửa hóa đơn & thanh toán, duyệt/từ chối yêu cầu, chốt Debit Note, xoá liên hệ/container, bật/tắt workflow; các quyền Nhân viên vẫn hoạt động (tạo/sửa lô, booking, báo giá, tờ khai, task, gửi duyệt, thêm/sửa liên hệ/container, tick giấy tờ, ghi nhận cut-off, chạy audit/thử workflow).
- `glass.css`: `.auth-box`, `.auth-box-head`, `.auth-info-btn`, `.auth-select`, `.auth-box-note`, `.role-lock-note`, `.perm-table`, disabled states.
- Kiểm thử: smoke PASS (roles/users/permissions + 8 guard); E2E **31/31 PASS** (thêm kịch bản RBAC: ma trận quyền, chuyển Nhân viên → nút xoá/duyệt/thanh toán/workflow/approve Debit bị khoá, vẫn sửa lô/booking/báo giá/tờ khai/thêm task/thêm liên hệ; chuyển lại Quản trị mở khoá; reload reset); `glass-audit` 11/11; visual QA 8 màn `issues: none`; `qa-states` thêm `glass-permission-matrix-1440.png` (18 state, 39 ảnh glass); contrast 0 dưới 3:1, 39/1.515 dưới AA (≥4.03:1).
- Lưu ý: RBAC mô phỏng client-side, không phải đăng nhập/backend/RBAC thật; đổi vai trò chỉ khoá UI + guard handler; trạng thái người dùng lưu RAM (F5 về Quản trị); chưa có phân quyền theo bản ghi/owner hay audit log.
- Chi tiết: `QA-CHECKLIST.md` mục 16; `TRANG-THAI-BAN-GIAO.md` mục 3.7.

### 2.17. Phase 1.13 — Hoàn thiện hồ sơ lô hàng: số chứng từ tự động, in PDF, xuất CSV, lịch sử thao tác (25/12/2026)

- `data.js`: thêm `coreAuditLog` (6 mục mẫu: người dùng, vai trò, lô, thao tác, chi tiết, thời gian).
- `app.js`: state `coreAuditLog`, `nextAuditId`, `nextDocSeq = 101`; helpers `coreNowStamp`, `logCoreAction`, `coreAllDocNumbers`, `autoCoreDocNumber` (BKG-/QT-/TK-/INV-2612-xxx, bỏ qua trùng), `coreLabel`, `openPrintDoc` (modal phiếu trắng `#printArea`, nút `#btnDoPrint` → `window.print()`), `exportCoreShipmentsCsv` (`lo-hang.csv`, 25 cột, UTF-8 BOM), `renderShipHistoryTab`; tự sinh số khi lưu nếu trống (invoice chỉ khi amount > 0); ghi lịch sử ở mọi thao tác hồ sơ (tạo/sửa/xoá lô, booking/quote/customs/invoice, payment add/delete, task add/toggle/delete, approval request/decide, chuyển/lùi chặng); thêm tab “Lịch sử” thứ 7 trong hồ sơ, nút `#btnPrintQuote` / `#btnPrintInvoice` / `#btnExportShipments`; placeholder “Để trống sẽ tự sinh”.
- `glass.css`: `.ship-history-*`, `.print-doc*` (phiếu trắng, bảng, tổng, ghi chú, footer), `@media print` chỉ in `#printArea`; mobile thu 1 cột.
- Kiểm thử: smoke PASS; E2E **33/33 PASS** (thêm 2 kịch bản: auto numbers + audit history; print quote/invoice preview + CSV blob); `glass-audit` 11/11; visual QA 8 màn `issues: none`; `qa-states` thêm `glass-quote-print-1440.png` (19 state, 40 ảnh glass); contrast 0 dưới 3:1, 39/1.515 dưới AA (≥4.03:1).
- Lưu ý: in PDF dùng hộp thoại In của trình duyệt; số tự sinh là demo, không thay số thật hãng tàu/hải quan/kế toán; lịch sử lưu RAM/không bất biến, chưa có audit log server; CSV xuất theo bộ lọc, chưa import ngược.
- Chi tiết: `QA-CHECKLIST.md` mục 17; `TRANG-THAI-BAN-GIAO.md` mục 3.8.

### 2.18. Phase 1.14 — Nhập CSV lô hàng, gợi ý báo giá từ Rate Card, xuất CSV lịch sử, dọn dữ liệu mẫu (25/12/2026)

- `data.js`: thêm `rateCardTemplates` (8 mẫu: FCL 20'DC, 40'HC, 2/3/4×40'HC, LCL, Air freight, Road — ocean/THC/CFS/chứng từ, hiệu lực Q4/2026, ghi chú); sửa dữ liệu mẫu: tracking ops SHP-261201 ETD 14/12/2026 & ETA 06/01/2027; Debit Note DN-2026-089 tuyến CMT → SAV.
- `app.js`: thêm `isValidDdMmYyyy`, `csvEscape`, `parseCsvText`, `resolveOpsIdFromCsv`, `downloadShipmentCsvTemplate`, `importShipmentsFromFile`, `exportShipHistoryCsv`, `findRateCardForShip`, `buildRateCardQuote`; UI mới: `#btnTemplateShipments`, `#btnImportShipments`, `#shipCsvInput` (hidden .csv), `#btnQuoteFromRateCard` (tab Báo giá, disabled nếu không có rate card), `#btnExportShipHistory` (tab Lịch sử); modal kết quả nhập CSV (`#btnCloseImportResult`); import tạo hồ sơ cơ bản ở stage new, đồng bộ queue, ghi lịch sử; rate card thay `quote.items` + ghi chú + log; form tạo/sửa lô dùng `isValidDdMmYyyy`.
- `glass.css`: `.ship-history-head` thêm flex để đặt nút xuất lịch sử.
- Kiểm thử: smoke PASS (rateCardTemplates + helper/hook); E2E **35/35 PASS** (thêm 2 kịch bản CSV import/template và rate card + history CSV); `glass-audit` 11/11; visual QA 8 màn `issues: none`; `qa-states` thêm `glass-quote-ratecard-1440.png` (20 state, 41 ảnh glass); contrast 0 dưới 3:1, 39/1.519 dưới AA (≥4.03:1).
- Lưu ý: CSV nhập chỉ tạo lô cơ bản (không nhập sub-record/stage từ file), chưa hỗ trợ .xlsx; rate card cố định 8 mẫu, chưa chỉnh UI/theo tuyến thật; “Điền từ rate card” thay thế toàn bộ dòng phí hiện tại; lịch sử xuất theo lô, lưu RAM; dữ liệu mẫu vẫn còn lệch sâu giữa tracking ops và queue ở vài lô, KPI tĩnh.
- Chi tiết: `QA-CHECKLIST.md` mục 18; `TRANG-THAI-BAN-GIAO.md` mục 3.9.

### 2.19. Phase 1.15 — Nút đổi giao diện Sáng / Tối / Theo hệ thống (25/12/2026)

- `index.html`: `<meta name="theme-color" id="metaThemeColor">` + script inline trong `<head>` đặt `html[data-theme]`/`data-theme-mode` trước CSS (chống FOUC, đọc localStorage `logiai-theme`, mặc định light); topbar thêm `.theme-switch#themeSwitch` với nút icon `#btnThemeToggle` (svg mặt trời/mặt trăng + aria-label/expanded, title) và popover `#themeMenu` 3 `.theme-option[data-theme-mode]` (Sáng / Tối / Theo hệ thống).
- `app.js`: `THEME_STORAGE_KEY`, `THEME_MODES`, `THEME_LABELS`, `THEME_ICONS`; `readThemeMode`, `systemPrefersDark`, `resolveThemeFor`, `updateThemeUI`, `applyThemeMode` (set `data-theme` + `data-theme-mode`, lưu localStorage, cập nhật meta theme-color, gọi updateThemeUI), `initThemeUI` (gọi ở `init`; listener `matchMedia('(prefers-color-scheme: dark)')` change cho mode system + toast; mở/đóng menu, chọn option → apply + toast + focus, click ngoài/Esc đóng); chart OTIF & sparkline chuyển sang `var(--chart-*)`.
- `glass.css`: `:root` thêm token chart; `.theme-switch/.theme-toggle/.theme-menu/.theme-option*`; `html[data-theme="dark"]` (color-scheme dark, token glass/tint/gradient/legacy/chart) + overrides nền body gradient đen, glass cards/panels/modal/drawer/copilot/toast, backdrop, sidebar/topbar, nav active/hover, tab, selector, input/select/option/focus, th/hover, header/footer, auth-box, theme menu; `.print-doc/.print-table` ép lại nền trắng/chữ navy trong dark; theme Sáng giữ nguyên.
- Scripts: `glass-audit.cjs --theme dark`, `contrast-audit.cjs --theme dark` (+ fallback sampling glyph), `visual-qa.cjs --theme dark` (file `glass-dark-*`, report `qa-report-glass-dark.json`), `qa-states.cjs` thêm 4 state tối (`glass-dark-ui-dashboard-1440.png`, `glass-dark-ui-quote-print-1440.png`, `glass-dark-ui-theme-menu-1440.png`, `glass-dark-ui-permission-1440.png`).
- Kiểm thử: smoke PASS (theme hooks/tokens); E2E **36/36 PASS** (thêm kịch bản theme: mặc định Sáng → menu 3 mục → Tối (attr/localStorage/card bg/body gradient) → reload giữ Tối → in báo giá giữ giấy trắng `rgb(247,251,255)` → giả lập OS dark + Theo hệ thống → Tối; OS light → Sáng; trả về Sáng); `glass-audit` **11/11** cả 2 theme; visual QA 8 màn × 3 viewport × 2 theme `issues: none` (24 ảnh Sáng + 24 ảnh Tối); `contrast-audit --theme dark` **0 dưới AA / 0 dưới 3:1** (thấp nhất ~5.63:1); theme Sáng giữ 39/1.519 dưới AA, 0 dưới 3:1; `qa-states` 24 ảnh trạng thái, tổng **69 ảnh `glass-*`**.
- Lưu ý: theme lưu theo trình duyệt/máy (`localStorage`), không đồng bộ GitHub; theme Tối là override + token ở cuối `glass.css` (không tách file); “Theo hệ thống” chỉ theo `prefers-color-scheme`; chưa có tuỳ chỉnh màu nhấn/theme theo giờ; QA dark phải truyền `--theme dark` riêng; phiếu in luôn trắng.
- Chi tiết: `QA-CHECKLIST.md` mục 19; `TRANG-THAI-BAN-GIAO.md` mục 3.10.

### 2.20. Phase 1.17 — Trải nghiệm vận hành & nền tảng (25/12/2026)

- **Trung tâm thông báo:** `#btnNotifications` + `#notifBadge` + `#notifPanel` (`#notifSummary`, `#notifList`, `#btnMarkAllNotifs`); `buildNotifications()` suy từ approvals pending + hóa đơn còn nợ + cut-off alerts; `updateNotificationUI`/`initNotificationUI`/`handleNotificationClick`/`openCoreShipmentTab`; đọc tất cả, Esc/click ngoài đóng; click điều hướng tới lô+tab hoặc card Cut-off.
- **Duyệt nâng cao:** `approvalReqLevels` (2 cấp cho “Duyệt thanh toán”), `approvalDoneLevels`, `approvalStatusInfo`; UI tab Công việc & duyệt có badge cấp, nút “Duyệt cấp x/y”, “Rút yêu cầu”, khối bình luận + ô nhập/Gửi/Enter; handler duyệt 2 cấp ghi `levelLogs`, cấp 2 mới hoàn tất + side-effect; rút → `withdrawn`; comment lưu `comments` + lịch sử; seed `ap-201-2` (thanh toán 2 cấp) + comment mẫu ở `ap-204-1`.
- **Hash deep-link:** `buildAppHash`/`syncHashToLocation`/`parseAppHash`/`applyHashStateFromLocation` + listener `hashchange` + `openCoreShipmentTab`; dạng `#/<view>/<ship>/<tab>?ops=&stage=&q=&group=`; khôi phục view/ops/lô/tab/lọc chặng/tìm kiếm lô/lọc nhóm+tìm kiếm danh bạ; hash lạ bỏ qua an toàn.
- **Persistence/backup/settings:** prefs `logiai-prefs-v1` + state `logiai-state-v1` (mặc định tắt); `snapshotAppState`/`applyAppSnapshot`/`persistAppState`/`loadPreferencesAndSavedState`; `exportAppState`/`importAppStateFile`; `resetDemoState` từ `INITIAL_DATA_SNAPSHOT`; modal Cài đặt `#btnSettings` → `#prefPersistState`, `#btnExportState`, `#importStateInput`, `#btnResetDemoState` (confirm); thông tin ngôn ngữ/định dạng/múi giờ.
- **Login mô phỏng:** `#btnLogout` + `#loginOverlay` (`#loginUserSelect`, `#btnLoginSubmit`); `logoutSimulated`/`loginSimulated`/`applyLoggedInUI`/`initLoginUI`; phiên RAM, F5 về Quản trị; đồng bộ select sidebar + badge vai trò.
- **CSS:** `.notif-badge/.notif-panel/.notif-item*`, `.login-overlay/.login-card`, `.settings-section/.settings-check/.settings-actions/.settings-grid`, `.approval-comments/.approval-comment*`, `.auth-box-links`; dark overrides cho notif panel, login card, overlay.
- **Kiểm thử:** smoke PASS; E2E **42/42 PASS** (6 kịch bản mới); `glass-audit` **11/11** cả 2 theme; visual QA 8 màn × 3 viewport × 2 theme `issues: none`; contrast Sáng 0 dưới 3:1 / 38/1.543 dưới AA (≥4.03:1), Tối 0 dưới AA (min 5.63:1); `qa-states` 28 state, tổng **73 ảnh `glass-*`** (thêm `glass-notifications-1440.png`, `glass-settings-1440.png`, `glass-ship-tasks-1440.png`, `glass-login-1440.png`).
- **Lưu ý:** auth mô phỏng; hash dùng replaceState (Back trình duyệt không duyệt view trong app); localStorage không lưu File upload/claim/vision-state, không đồng bộ máy khác (dùng xuất/nhập JSON); Cài đặt chưa đổi ngôn ngữ/định dạng; notifications tính lại không lưu lịch sử; duyệt 2 cấp chỉ cho “Duyệt thanh toán”; **Phase 1.16 đã xong sau đó (25/12/2026)** (tab Tài liệu trong hồ sơ lô, liên kết booking↔phân bổ↔cut-off↔compliance↔tracking, confirm/xoá mềm/dirty-guard/validate chéo).
- Chi tiết: `QA-CHECKLIST.md` mục 20; `TRANG-THAI-BAN-GIAO.md` mục 3.11.

### 2.21. Phase 1.17b — Mở rộng Phase 1.17: lịch sử/đã đọc thông báo, preferences theo tài khoản, định dạng thật (25/12/2026)

- **Notification store:** `logiai-notif-store-v1` (`readIds`, `history`); `loadNotificationStore`/`saveNotificationStore`/`syncNotificationHistory`; panel thêm tab Đang mở/Lịch sử (`.notif-tab-btn`), mục lịch sử có trạng thái Đang mở/Đã xử lý + thời gian; click lịch sử mở lại lô/tab nếu còn; “Đọc tất cả” theo tab; reset demo xoá store.
- **Account preferences:** `logiai-account-prefs-v1` (`normalizeAppPrefs`, `getPrefsForUser`, `loadPrefsForCurrentUser`, `saveUserPrefs`); `DEFAULT_APP_PREFS = { theme, locale, dateFormat, currency, timezone, persistState }`; `switchAuthUser`/`loginSimulated`/init tải prefs của tài khoản; `syncPrefsToBackend` PUT tới `DATA.preferencesApiBase` nếu có (chưa có backend thật); mirror legacy `logiai-theme` + `logiai-prefs-v1`.
- **Cài đặt thật:** select `#prefLocale` (vi/en), `#prefDateFormat` (dd/mm/yyyy, mm/dd/yyyy, yyyy-mm-dd), `#prefCurrency` (VND/USD @25.200), `#prefTimezone` (4 lựa chọn); preview `#prefsNowPreview`.
- **Format/locale helpers:** `nowPartsInTz` (Intl), `formatDateInternal`/`fmtD`, `fmtVnd` quy đổi hiển thị, `coreNowStamp`/`nowTimeLabel` theo múi giờ; `I18N_EN` + `applyLanguageToDom` (WeakMap) dịch nhãn chính (sidebar/topbar/tabs/buttons/settings/notif), `html lang`; ô nhập ngày/tiền gốc vẫn dd/mm/yyyy & VND.
- **Kiểm thử:** E2E **44/44 PASS** (2 kịch bản mới); smoke PASS; `glass-audit` 11/11 cả 2 theme; visual QA 2 theme `issues: none`; contrast Sáng 38/1.543 dưới AA (0 dưới 3:1), Tối 0 dưới AA (min 5.63:1); `qa-states` 28 state (cập nhật ảnh notifications/settings), 73 ảnh `glass-*`.
- **Lưu ý:** i18n chỉ phủ nhãn chính (khớp chính xác), nội dung sâu vẫn tiếng Việt; ô nhập ngày/tiền gốc vẫn dd/mm/yyyy & VND; backend đồng bộ mới là hook (`preferencesApiBase`), chưa có server thật; múi giờ chỉ áp dụng tem thời gian mới; lịch sử thông báo tối đa 100, mất nếu xoá dữ liệu trình duyệt.
- Chi tiết: `QA-CHECKLIST.md` mục 21; `TRANG-THAI-BAN-GIAO.md` mục 3.12.

### 2.22. Phase 1.16 — Nối hồ sơ lô: tab Tài liệu, liên kết dữ liệu, xoá mềm/hoàn tác, dirty-guard, validate chéo (25/12/2026)

- **Tab Tài liệu** (`data-ship-tab="docs"`, `SHIP_TABS` thêm `docs`): upload/kéo-thả nhiều tệp (`#shipDocDropzone`, `#shipDocFileInput`, giới hạn đuôi/tối đa 10 MB như màn Chứng từ), danh sách `#shipDocList` (xem trước `previewShipDoc`, **Thay thế** `#shipDocReplaceInput` → tăng `version` + `replacedFrom`, **Xoá** có xác nhận + hoàn tác). **Checklist theo loại lô**: `computeShipDocChecklist` nhận diện `cargoProfiles` từ mô tả hàng + tên tệp, tick tay `.ship-doc-check`, chọn profile `#shipDocProfileSelect`, nút `#btnShipDocCheck` ghi lịch sử + `#btnShipDocResetManual`; chỉ báo đủ/thiếu + nguồn tài liệu.
- **Liên kết hồ sơ** (`#shipLinksPanel`, `renderShipLinksPanel`): booking container ↔ phân bổ container (so khớp loại/số lượng, badge Khớp/Lệch/Chưa phân bổ), cut-off (`computeCutOffRow` tách từ `computeCutOffRows`), compliance (đủ/thiếu), tracking (`findSampleVessel` theo tàu/chuyến/B/L); nút `[data-ship-link-action]` mở nhanh tab Booking, card phân bổ (`#allocCard`), card cut-off (`#cutOffCard`), card soát giấy tờ (`#complianceCard`), tra cứu hành trình (`#vesselTrackCard`).
- **Xoá mềm/hoàn tác:** `pushRecycleBin`/`restoreRecycleEntry`/`showUndoToast`; toast có nút **Hoàn tác** (8 giây, class `.toast-undo-btn`); `confirmAction` trước khi xoá lô, liên hệ, container, tài liệu lô, dòng phí báo giá, công việc, thanh toán; `recycleBin`/`nextBinId`/`nextShipDocId` được đưa vào snapshot JSON/localStorage (giữ tối đa 30 mục xoá gần nhất).
- **Dirty-guard:** `setFormBaseline`/`isFormDirty`/`guardUnsavedChanges`/`requestCloseModal`; cảnh báo khi chuyển view (sidebar), chuyển tab/lô trong màn Lô hàng, mở form sửa lô từ tab; modal form (lô, liên hệ, container) hiện bar `.dirty-guard-bar` “Ở lại / Rời đi không lưu” khi bấm Huỷ/X/backdrop/Esc; `beforeunload` cảnh báo khi rời trang còn thay đổi.
- **Validate chéo:** ETA ≥ ETD (lô & booking), ngày thông quan ≥ ngày nộp tờ khai, hạn thanh toán ≥ ngày phát hành hoá đơn, CFS cut-off ≤ SI cut-off, ngày thanh toán dd/mm/yyyy, số tiền thanh toán ≤ còn phải thu, giá trị hoá đơn ≥ đã thu, chống trùng số booking/báo giá/tờ khai/hoá đơn giữa các lô (`findDuplicateShipDocNo`), container dự kiến loại + số lượng nguyên dương.
- **Xác nhận trước khi “Điền từ rate card”** (báo số dòng phí bị thay + tổng tiền sau thay); sau xác nhận mới ghi đè `quote.items` (và `quote.note`).
- **Kiểm thử:** `node --check` OK; smoke PASS; E2E **46/46 PASS** (2 kịch bản mới: tài liệu lô + liên kết; dirty-guard/validate/xoá mềm-undo); `glass-audit` 11/11 cả 2 theme; `visual-qa` 2 theme `issues: none`; contrast Sáng 38/1.543 dưới AA (0 dưới 3:1), Tối 0 dưới AA.
- **Lưu ý/giới hạn:** tệp lô chỉ lưu RAM theo phiên (không có trong JSON/localStorage — khôi phục backup chỉ giữ metadata nếu có); chưa OCR thật, phân loại tài liệu dựa trên từ khoá tên tệp + mô tả hàng; liên kết chỉ đọc, không tự đồng bộ ngược sang màn Chứng từ; **chưa commit/push** (theo quy tắc không tự commit).

### 2.23. Phase 1.18 — Bảng dữ liệu, tìm kiếm toàn cục, xuất Excel/in báo cáo, a11y, contrast Sáng AA (25/12/2026)

- **Bảng Lô hàng:** sort 3 trạng thái tăng/giảm/mặc định trên 6 cột (`[data-ship-sort]` = id/route/stage/booking/amount/tasks; mặc định `default` = thứ tự mới-tạo-ở-trên, `aria-sort` cập nhật; click lần 3 trở về mặc định); phân trang `#shipPageSize` (5/10/20/50, mặc định 10) + `#shipPageInfo`, `#shipPrevPage`, `#shipNextPage`; chọn nhiều `.ship-select` + `#shipSelectAll` (indeterminate) + bulk bar `#shipBulkBar`: `#btnBulkExportShips` (Excel đã chọn), `#btnBulkDeleteShips` (xác nhận, xoá mềm batch `shipmentBatch`, toast Hoàn tác khôi phục đúng thứ tự), `#btnBulkClearShips`.
- **Bảng Danh bạ:** sort name/group/contact/address/notes (`[data-contact-sort]`, mặc định name tăng dần), phân trang `#contactPageSize` (10/20/50, mặc định 20), `#contactPrevPage/#contactNextPage/#contactPageInfo`, chọn nhiều `.contact-select` + `#contactBulkBar` (`#btnContactBulkExport`, `#btnContactBulkDelete` → `contactBatch` + Hoàn tác, `#btnContactBulkClear`).
- **Tìm kiếm toàn cục Ctrl/Cmd+K:** nút `#btnGlobalSearch` trên topbar + phím tắt toàn trang; overlay `#globalSearchOverlay` (`role=dialog`, combobox/listbox/option, `aria-activedescendant`), ô `#globalSearchInput`, kết quả `#globalSearchResults` (`renderGlobalSearchResults`); tìm theo `normalizeSearch` (bỏ dấu tiếng Việt, mọi token) trên lô hàng (mã/khách/tuyến/hàng/chủ/booking/tàu/chuyến/số chứng từ), liên hệ, debit note, tàu/chuyến mẫu, quy trình; tối đa 30 kết quả; ↑↓ chọn, Enter mở (lô → `openCoreShipmentTab`, liên hệ → modal chi tiết, debit note → màn Kiểm soát cước, tàu → màn Chứng từ + tra cứu, quy trình → màn Quy trình), Esc/click nền đóng, trả focus, focus trap, guardUnsavedChanges khi điều hướng.
- **Xuất Excel & in báo cáo:** `downloadExcelWorkbook` xuất `.xls` (HTML table + namespace Office + BOM UTF-8, escape HTML) cho lô hàng (`#btnExportShipmentsExcel` → `lo-hang.xls`) / danh bạ (`#btnExportContactsExcel` → `danh-ba-lien-he.xls`) / dòng đã chọn; `openShipReportPrint` (`#btnPrintShipReport`) mở modal `.print-doc#printArea` “BÁO CÁO TỔNG HỢP LÔ HÀNG” theo bộ lọc + sort (KPI, phân bố chặng, bảng lô, công nợ; nút In/Lưu PDF gọi `window.print()`); `.print-doc-grid .print-grid-full` cho dòng trải rộng.
- **A11y/keyboard:** `getFocusable`/`handleFocusTrap` áp cho `#actionModal .modal-box` và `.gsearch-box`; `openModal` lưu `modalReturnFocus` + `closeModal` trả focus; skip-link `.skip-link` tới `#pageContent`; nút sort/checkbox/bulk/pager có `aria-label`/`aria-sort`/`aria-live`; form modal có role dialog hiện hữu; nút mở tìm kiếm có `aria-haspopup`/`aria-expanded`.
- **Contrast Sáng AA:** tối canvas gradient `#154582 → #235cad → #3673be → #447ec9` (đồng bộ `html`/`body`/`--gradient-bg`); `.ship-row-selected > td` và `tr.alloc-mine > td` đổi từ trắng 0.12 sang nền xanh đậm 0.28/0.26; `.row-warn/.row-bad` đổi sang nền xanh đậm 0.34/0.42 + `box-shadow: inset 3px 0 0` màu cảnh báo để giữ tín hiệu. `contrast-audit`: Sáng **0 dưới AA** (trước 38), Tối 0 dưới AA.
- **Kiểm thử:** `node --check` PASS; smoke PASS (assert hook Phase 1.18); E2E **50/50 PASS** (thêm 4 check: table tools; contacts pagination/sort/bulk/Excel; global search Ctrl+K; report print + focus trap); `glass-audit` 11/11 cả 2 theme; `visual-qa` 2 theme `issues: none`; `contrast-audit` 0 dưới AA cả 2 theme.
- **Lưu ý/giới hạn:** sort/trang/chọn dòng lưu RAM (không vào snapshot); Excel là HTML-table `.xls` (mở bằng Excel/LibreOffice, không phải XLSX XML); Ctrl+K xử lý ở document (chặn phím mặc định); môi trường chỉ có Chromium/Google Chrome nên **chưa test trình duyệt thật Firefox/Safari/Edge**; chưa commit/push.

### 2.24. Phase 1.19 — Nền tảng frontend: History API Back/Forward, IndexedDB tệp upload, color-scheme (26/12/2026)

- **History API đầy đủ:** thêm `historyIntent` (`push`/`replace`), `lastAppliedHash`; `syncHashToLocation()` dùng `history.pushState` cho điều hướng người dùng (`switchView`, `openCoreShipmentTab`, chọn tab hồ sơ, chọn lô, đổi mảng vận hành, kết quả tìm kiếm toàn cục debit/vessel) và `replaceState` cho cập nhật phụ (gõ tìm kiếm, lọc, phân trang…); `handleHistoryNavigation()` gắn cho `popstate` + `hashchange` (Back/Forward trình duyệt duyệt đúng view/lô/tab); chống xử lý kép bằng `lastAppliedHash`; **dirty-guard** khi Back/Forward còn form dở: modal "Có thay đổi chưa lưu" — "Ở lại" giữ nguyên hash + giá trị form, "Rời đi không lưu" mới `replaceState` hash đích + áp trạng thái.
- **IndexedDB tệp upload** (`IDB_NAME = "logiai-files-v1"`, store `files`, `keyPath: "key"`): `openFileDb`, `idbReplaceScope` (xoá đúng prefix rồi ghi lại), `clearAllIdbFiles`, `countIdbFiles`, `syncGlobalFilesToIdb` (key `g:<docId>`, meta + blob), `syncShipFilesToIdb` (key `s:<shipId>:<docId>`, meta + blob), `syncAllFilesToIdb`, `restoreFilesFromIdb` (khôi phục tệp toàn cục + tái tạo blob URL/preview, gắn runtime cho tài liệu lô, cập nhật `nextUploadId` tránh trùng id). Hook tại: `handleIncomingFiles`, `clearUploadedDocs`, `removeUploadedDoc`, `addMailAttachmentToDocs`, `handleShipDocsIncoming`, `replaceShipDocFile`, `removeShipDoc`, `restoreRecycleEntry` (shipDoc/shipmentBatch), `setPersistState` (bật: clear rồi sync all; tắt: clear IDB + bỏ snapshot), `resetDemoState`, `init` (restore sau render). Mọi lỗi IDB bị bắt (fallback RAM, không lỗi console).
- **Cài đặt:** mô tả checkbox tự lưu cập nhật (localStorage + tệp IndexedDB); thêm `#idbFileCount` (đếm tệp đã lưu, cập nhật khi mở Cài đặt) + nút `#btnClearIdbFiles` (xoá tệp IndexedDB trên máy, không xoá tệp RAM hiện tại).
- **color-scheme:** `html[data-theme="light"] { color-scheme: light; }`, `html[data-theme="dark"] { color-scheme: dark; }` cho form control/scrollbar native.
- **Kiểm thử:** `node --check` PASS; smoke PASS (assert Phase 1.19); E2E **52/52 PASS** (thêm 2 check: browser Back/Forward + dirty-guard; IndexedDB persistence toàn cục + tài liệu lô + xem trước text sau reload + Cài đặt đếm/xoá + tắt tự lưu); `glass-audit` 11/11 cả 2 theme; `visual-qa` 2 theme `issues: none`; `contrast-audit` Sáng 0 dưới AA, Tối 0 dưới AA.
- **Lưu ý/giới hạn:** chưa lưu trạng thái claim/vision vào IndexedDB; chưa đồng bộ nhiều máy/backend (cần Phase 2); FPT Gateway/GLM-5.4 vẫn không khả dụng (HTTP 529/timeout) nên lead tự rà soát (báo cáo `reports/phase-1.19-self-review.md`); môi trường chỉ có Chromium/Google Chrome — chưa test Firefox/Safari/Edge thật; Back/Forward khi bị dirty-guard chặn có thể để lại bản ghi hash trùng trong lịch sử (không ảnh hưởng chức năng); chưa commit/push.


### 2.25. Phase 1.20 — Theme B “Bàn điều phối” + trục giờ cut-off C (26/12/2026)

- **Chốt hướng:** người dùng chọn **B + trục giờ C** (`design-demos/direction-approved.md`, 6 hướng ở `design-demos/directions.md`, 3 bản draft + ảnh ở `design-demos/`, polish log `design-demos/polish-log.md`); MVP frontend chốt **React + Vite + TypeScript + TanStack Query** (UI tĩnh giữ làm demo).
- **Theme layer mới `redesigned/ops.css`** (nạp sau `theme.css`, thay `glass.css`; `glass.css`/`brutal.css` giữ rollback): tokens `--ops-*` light (`--ops-bg #eef1f5`, `--ops-side #1e2632`, `--ops-panel #fff`, `--ops-navy #234a78`, `--ops-teal #17796c`…) + dark (`#0f1318`/`#141a21`/`#2c5d8c` primary…), chart tokens `--chart-*`, map lại token theme cũ; sidebar tối, topbar/panel trắng viền 1px bo 4px, badge/button nhỏ gọn, bảng mật độ cao, form/overlay/notif/login/settings/global-search/print/toast/dirty-guard/ship tài liệu…; ~240 rule dark override tự sinh từ `theme.css`.
- **Trục giờ cut-off 06:00–24:00 (C):** `renderOpsCutoffTimeline()` (`#cutoffTimelineCard`, `.ot-inner/.ot-axis/.ot-tick/.ot-row/.ot-track/.ot-mark/.ot-doc`, legend) trên dashboard, lọc theo mảng vận hành, 3 mốc mẫu cho ops-export; đánh dấu CFS (hình thoi teal), SI (vạch amber/đỏ nếu chưa cập nhật), nhãn trạng thái chứng từ; tooltip `title` giờ chính xác.
- **Icon mới:** brand logo 2 khối, 8 icon nav nét mảnh 16px (`stroke-width 1.6`, geometric: lưới/hộp/tài liệu/camera-hoá đơn-tàu-người-quy trình), icon topbar (search, chuông, mặt trời, play) thay icon cũ; bỏ `&rarr;` cuối nhãn nút; login dùng logo mới.
- **Kiểm thử:** `node --check` PASS; smoke PASS (assert `ops.css` sau `theme.css`, không nạp `glass.css`, token `--ops-*`, không gradient/blur, timeline hooks, icon cũ đã thay); E2E **53/53 PASS** (thêm kịch bản Phase 1.20: ops.css thay glass.css, sidebar tối, card trắng bo 4px không blur, timeline 3 rows/3 CFS/3 SI/7 tick, đổi mảng ops-import còn 2 rows, 8 icon nav); `ops-audit.cjs` **8/8 views** cả light/dark; `contrast-audit` **0 dưới AA** cả 2 theme; `visual-qa --tag ops` (light + dark) `issues: none`; ảnh `assets/qa/ops-*.png`.
- **Lưu ý/giới hạn:** `glass-audit.cjs` (11/11) chỉ dùng khi rollback glass.css; `ops.css` phụ thuộc thứ tự nạp sau `theme.css`; dark overrides sinh tự động nên nếu sửa màu theme.css cần chạy lại generator/kiểm tra; chưa test Firefox/Safari/Edge thật; chưa commit/push.

### 2.26. MVP frontend scaffold — React + Vite + TS + TanStack Query (26/12/2026)

- **Thư mục `frontend/`** (tách khỏi demo tĩnh `redesigned/`): React 19 + Vite 6 + TypeScript strict + TanStack Query v5 + React Router v7.
- **Cấu trúc:** `src/api/` (`client.ts` fetch + `ApiError`, `mockApi.ts`, `hooks.ts`: `useOperations/useOperation/useCutoffs/useQueue/useRisks`, `types.ts`), `src/data/mockData.ts` (dữ liệu mẫu có type, chuyển từ `redesigned/data.js`), `src/layout/AppLayout.tsx` (sidebar tối 8 mục + icon nét mảnh, topbar chọn mảng vận hành, theme sáng/tối lưu `logiai-frontend-theme`, menu mobile), `src/components/CutoffTimeline.tsx` (trục giờ 06:00–24:00 hướng C, palette Theme B), `src/pages/DashboardPage.tsx` (4 KPI, timeline, bảng hàng chờ, việc cần xử lý; loading/error + thử lại; đổi mảng tự refetch), 7 màn còn lại là `PlaceholderPage`, `src/styles/app.css` (token Theme B light/dark).
- **Mock/real API:** `VITE_USE_MOCK=true` (mặc định) dùng mock cùng đường dẫn `/operations`, `/operations/:id`, `/operations/:id/{cutoffs,queue,risks}`; đặt `VITE_USE_MOCK=false`, `VITE_API_BASE_URL=/api` để nối backend FastAPI/NestJS (Vite proxy `/api` → `http://127.0.0.1:8000`, đổi bằng `VITE_PROXY_TARGET`).
- **Đã kiểm chứng:** `npm install` (74 packages) và `npm run build` PASS (`tsc --noEmit` + `vite build`, 96 modules, bundle 384 kB/121 kB gzip); chạy `vite preview` + Chromium CDP: `/` → redirect `/dashboard`, 4 KPI, timeline 3 rows/7 tick, 8 nav, 3 ops, 3 hàng chờ/3 risk, đổi sang `ops-import` → 2 rows & 28 lô, điều hướng `/shipments` + `history.back()` về `/dashboard`, đổi theme tối nền `rgb(15,19,24)`, **0 lỗi console**; ảnh `frontend/screenshots/dashboard-{light,dark}.png`.
- **Lưu ý:** 7 màn còn lại chưa chuyển (placeholder); chưa có auth/form/mutation; dữ liệu vẫn là mẫu; Node ≥ 20; `node_modules/`, `dist/`, `.npm-cache/` đã nằm trong `.gitignore` gốc.
- **Việc tiếp theo:** chuyển màn Lô hàng & Booking (TanStack Table/Virtual), form React Hook Form + Zod, mutation + invalidate, auth OIDC, backend FastAPI/NestJS + PostgreSQL, thay mock bằng API thật.

### 2.27. MVP v0.2 — 8 màn React, form/mutation, OIDC, backend FastAPI (26/12/2026)

- **Frontend `frontend/` — 8/8 màn:** Dashboard (KPI + CutoffTimeline 06:00–24:00 + hàng chờ + việc cần xử lý), **Lô hàng & Booking** (TanStack Table v8 + TanStack Virtual, sort/lọc/tìm kiếm, panel chi tiết + stepper 8 chặng, tạo/sửa/xoá lô bằng modal **React Hook Form + Zod**, xoá chỉ admin), **Chứng từ XNK & Tracking** (bảng cut-off, toggle `docsUpdated`), **POD/Container & Claims** (3 feed + bảng claim, đóng claim), **Kiểm soát cước & Debit** (3 note, bảng đối soát items, chạy đối soát), **Đánh giá Nhà vận chuyển** (7 hãng, score bar + chẩn đoán), **Danh bạ** (17 liên hệ, tìm/lọc, thêm/sửa/xoá RHF+Zod, xoá admin), **Quy trình tự động hóa** (6 workflow, bật/tắt admin, chạy thử, nhật ký mẫu).
- **Hạ tầng frontend:** `api/client.ts` có `apiGet/Post/Patch/Delete` + `ApiError` + Bearer token; `api/mockApi.ts` có state CRUD cho mọi endpoint (mock mode vẫn chạy đủ tạo/sửa/xoá); `api/hooks.ts` đủ query + mutation invalidate; auth **dev** (chọn Quản trị/Nhân viên ở sidebar, token `dev-admin`/`dev-staff`) hoặc **OIDC** (`oidc-client-ts` Authorization Code + PKCE, `VITE_OIDC_AUTHORITY`, route `/auth/callback`, `RequireAuth`); RBAC UI ẩn nút xoá/tắt workflow với Nhân viên; responsive 390; theme sáng/tối.
- **Backend `backend/` — FastAPI + SQLAlchemy 2 + Pydantic v2 + PostgreSQL (psycopg) / SQLite local:** models cho operations/risks/queue/cutoffs/shipments/contacts/carriers/claims/debit_notes/workflows/vision_feeds; `seed.py` nạp `seed_data.json` (60 lô, 17 liên hệ, 7 hãng tàu, 4 claim, 3 debit note, 6 workflow, 5 cut-off, 3 feed, 3 mảng); endpoints cho toàn bộ màn + `/health`, `/me`, `/stages`; auth dev token hoặc xác minh JWT bằng JWKS (Keycloak hỗ trợ `realm_access.roles`), map role admin/staff; RBAC: `DELETE /shipments/:id`, `DELETE /contacts/:id`, `PATCH /workflows/:id` yêu cầu admin (403 nếu staff); validate Pydantic (ngày dd/mm/yyyy, chặng hợp lệ, số ≥ 0, email/nhóm…); **docker-compose.yml** (db postgres:16 + api + web nginx proxy `/api`), Dockerfile cho backend/frontend, `.env.example`, README riêng.
- **Kiểm thử đã chạy:** backend `.venv/bin/python -m pytest -q` → **7 passed** (auth 401/403, dashboard, shipments CRUD + validate + RBAC, cutoffs, contacts CRUD + validate + RBAC, carriers/claims/debit/vision, workflows toggle/run); frontend `npm run typecheck` + `npm run build` PASS (bundle ~814 kB, cảnh báo chunk >500 kB); **E2E full-stack** `frontend/scripts/e2e-check.cjs` với backend FastAPI + DB sạch → **ALL PASS** (dashboard, bảng ảo hoá 60 lô/36 lô export, validate Zod hiện lỗi tiếng Việt, tạo/sửa/xoá lô + kiểm tra API, toggle cut-off, đóng claim, đối soát Debit Note, chẩn đoán hãng tàu, tạo/sửa/xoá liên hệ, RBAC UI + API 403, bật/tắt + chạy workflow, theme tối, mobile 390 không tràn ngang, **0 lỗi console**); kiểm tra chế độ mock (`vite preview`: dashboard, 60/36 lô, tạo liên hệ 17→18, toggle workflow) và chế độ OIDC (hiện màn đăng nhập, không render app shell) đều OK; ảnh chụp 8 màn trong `frontend/screenshots/`.
- **Giới hạn:** Docker daemon/PostgreSQL server **không có trong môi trường này** → đường PostgreSQL + `docker compose up` chưa chạy thực tế, mới kiểm thử bằng SQLite (cùng schema SQLAlchemy, JSON column tương thích Postgres); OIDC chưa test với IdP thật; `/shipments` chưa phân trang server (60 lô, ảo hoá client); chưa upload file thật/S3, chưa audit log, chưa Alembic migration; bundle chưa code-split theo route; chưa commit/push ở thời điểm ghi mục này (sẽ push cùng đợt).

### 2.28. Việc còn tồn + Nhóm ưu tiên cao #1 — chạy thật PostgreSQL (26/12/2026)

- **Backlog:** tạo `VIEC-CON-TON.md` — liệt kê trạng thái hiện tại, nhóm ưu tiên cao 1–6, nhóm nâng chất lượng, nhóm tích hợp thật, giới hạn môi trường; đánh dấu tiến độ khi xong.
- **#1 PostgreSQL:** môi trường không có Docker daemon/PostgreSQL server nên dùng **embedded PostgreSQL 16.2 (`pgserver`)** qua script mới `backend/scripts/with_pg.py` (tạo cluster tạm `.pgdata`, DB `logiai`, set `DATABASE_URL=postgresql+psycopg://...`, chạy lệnh, tự dừng PG). Thêm `backend/requirements-dev.txt` (pytest, pgserver), cập nhật `.gitignore` (`.pgdata*/`, `backend/storage/`), sửa `backend/tests/conftest.py` để dùng `DATABASE_URL` postgresql có sẵn thay vì luôn ép SQLite.
- **Kết quả kiểm chứng trên PostgreSQL thật:** `with_pg.py --fresh -- pytest -q` → **7 passed**, dialect `postgresql` (schema, JSON column, seed 60 lô/17 liên hệ/…, UTF-8 không lỗi); chạy backend `uvicorn` trên PostgreSQL + frontend Vite dev + E2E `frontend/scripts/e2e-check.cjs` → **ALL PASS** (health `database=postgresql`, mọi mutation/RBAC/theme/mobile/0 lỗi console); SQLite vẫn 7 passed.
- **Docker:** `docker compose config -q` → exit 0; **`docker compose up --build` không chạy được tại môi trường này** (`failed to connect to the docker API at unix:///var/run/docker.sock`, không có daemon, không sudo) → cần máy có Docker để nghiệm thu cuối; ghi rõ trong `VIEC-CON-TON.md` mục 1 và `backend/README.md`.
- **Việc kế tiếp trong nhóm ưu tiên cao:** #2 Alembic migration → #3 phân trang server `/shipments` + infinite query → #4 tab lô hàng + upload tài liệu (local → S3/MinIO) → #5 audit log + soft-delete/thùng rác → #6 Keycloak OIDC thật.

### 2.29. Nhóm ưu tiên cao #2 — Alembic migration (26/12/2026)

- **Alembic:** thêm `backend/alembic.ini`, `backend/alembic/env.py` (đọc `DATABASE_URL` từ `app.config`, `compare_type=True`, `render_as_batch` cho SQLite), `backend/alembic/script.py.mako`, migration đầu **`b069103d5456_initial_schema.py`** (11 bảng: operations, risks, queue_shipments, cutoff_deadlines, shipments, contacts, carriers, claims, debit_notes, workflows, vision_feeds) — autogenerate từ models, `alembic check` sạch drift trên SQLite & PostgreSQL.
- **`AUTO_CREATE_TABLES`:** bỏ trống → SQLite `true` (dev/test), PostgreSQL `false`; `app/main.py` lifespan chỉ gọi `create_all` khi bật, nếu PostgreSQL chưa migrate thì dừng với thông báo rõ “chạy `alembic upgrade head`”. `.env.example` bổ sung biến này.
- **Docker/entrypoint:** thêm `backend/entrypoint.sh` chạy `alembic upgrade head` rồi `exec uvicorn`; `Dockerfile` copy `alembic.ini`, `alembic/`, `entrypoint.sh`, set `AUTO_CREATE_TABLES=false`; `docker-compose.yml` đặt `AUTO_CREATE_TABLES=false` cho `api`.
- **Kiểm thử:** `tests/test_migrations.py` mới (SQLite: upgrade → `alembic check` → downgrade base; startup fail rõ khi DB trống + `AUTO_CREATE_TABLES=false`) → pytest **9 passed** trên SQLite và **9 passed** trên PostgreSQL (embedded pgserver, schema từ Alembic); PostgreSQL thêm chuỗi `upgrade head → check → downgrade base → upgrade head → pytest` OK; backend start qua `entrypoint.sh` trên PostgreSQL (log “Running upgrade -> b069103d5456, initial schema”) + frontend E2E → **ALL PASS**, health `database=postgresql`.
- **Ghi chú:** migration đầu tạo schema hiện tại; khi làm #4/#5 (tab lô hàng, upload, audit log, soft-delete…) sẽ thêm migration mới bằng `alembic revision --autogenerate`. Docker daemon vẫn không có trong môi trường này nên chưa chạy `docker compose up --build`; sẽ nghiệm thu ở máy có Docker.

### 2.30. Nhóm ưu tiên cao #3 — Phân trang/lọc/sort server cho `/shipments` + infinite query (26/12/2026)

- **Backend:** `GET /shipments` trả `ShipmentPageOut { items, total, page, pageSize, pages }`; query `page` (≥1), `pageSize` (alias `pageSize`, 1–200, mặc định 30), `opsId`, `stage`, `q` (tìm trên id/khách/tuyến/owner/cargo/booking/invoice, `lower like`), `sort` (allowlist: id, customer, route, etd, eta, stage, invoiceAmount, owner), `order` (asc/desc, mặc định desc). Mặc định `sort=id&order=desc`; tie-breaker `id asc` khi sort khác id; `etd/eta` sort theo thời gian thật (dd/mm/yyyy → `yyyymmdd` bằng `substr` + `||`, tương thích SQLite & PostgreSQL); tham số sai → 422; page vượt cuối → `items=[]` kèm total/pages.
- **Frontend:** `api/hooks.ts` thêm `useShipmentsInfinite` (`useInfiniteQuery` + `keepPreviousData` + `getNextPageParam` theo `pages`), query key `["shipments","list",params]`; `ShipmentsPage` gộp các page, giữ TanStack Table (`manualSorting`) + TanStack Virtual, tự `fetchNextPage()` khi cuộn gần cuối + nút “Tải thêm”, debounce tìm kiếm 250ms, hiển thị “Tổng X lô · trang n/p” và “Hiển thị k/total lô”; sort qua click tiêu đề cột gửi `sort/order` lên server. `api/mockApi.ts` mô phỏng đúng phân trang/lọc/sort/response shape như backend.
- **Kiểm thử:** backend thêm `test_shipments_pagination_filter_sort` (page 1/2/5, opsId, stage, q, sort invoiceAmount/customer/etd, tham số sai 422) → pytest **10 passed** cả SQLite & PostgreSQL (embedded, schema Alembic). E2E full-stack trên PostgreSQL qua `entrypoint.sh` → **29/29 PASS** (thêm: 30/36 → tải trang 2 36/36, tìm kiếm server `q=VinaTech` → 12 lô, sort customer asc; 0 lỗi console). Mock mode (`vite preview`) kiểm tra riêng: 30/36 → 36/36, q=VinaTech → 12 lô, 0 lỗi console.
- **Ghi chú:** `pageSize` cố định 30 trên UI (backend nhận 1–200); `q` dùng `lower()` nên tìm tiếng Việt có dấu trên SQLite bị hạn chế (PostgreSQL đúng hoàn toàn) — nếu cần thống nhất, chuyển sang cột search đã chuẩn hoá/citext ở bản sau.

### 2.31. Nhóm ưu tiên cao #4 — Tab hồ sơ lô hàng + upload tài liệu (26/12/2026)

- **Backend model/migration:** thêm cột JSON `shipments.quote_items` (desc, qty, unit, unitPrice) & `shipments.payments` (id, date, amount, method, ref); bảng mới `shipment_tasks`, `shipment_approvals`, `shipment_documents`, `audit_logs`; migration **`af4fb5b6ccbb_shipment_tabs_payments_tasks_approvals_.py`** (autogenerate; server_default `'[]'`/`'{}'`); seed bổ sung quoteItems/payments cho 60 lô + tasks/approvals cho 5 lô gốc + audit log khởi tạo “Tạo lô hàng”.
- **API mới:** `GET /shipments/{id}` → `ShipmentDetailOut` (+ `quoteItems, payments, tasks, approvals, documents, history`); `POST /shipments/{id}/payments` (cập nhật `paidAmount` = tổng payments); `POST/PATCH/DELETE /shipments/{id}/tasks[/{taskId}]`; `POST /shipments/{id}/approvals` + `PATCH .../{approvalId}` (`approved`/`rejected` chỉ admin → 403 với staff; `withdrawn` mọi user; đã xử lý → 409); `POST /shipments/{id}/documents` multipart (≤ `MAX_UPLOAD_MB` mặc định 10 MB; rỗng → 400, quá cỡ → 413), `GET .../documents/{docId}/download` (Bearer + `Content-Disposition: attachment`, CORS `expose_headers`), `DELETE .../documents/{docId}`; `GET /audit-logs?entityType&entityId&limit`; audit log được ghi cho toàn bộ mutation hiện có (shipments, contacts, cutoffs, claim, debit note, workflow, …).
- **Storage:** `app/storage.py` abstraction **local** (`STORAGE_DIR`, mặc định `./storage`, đã test) và **S3/MinIO** (`STORAGE_BACKEND=s3`, `S3_ENDPOINT_URL/BUCKET/REGION/ACCESS_KEY/SECRET_KEY`, tự tạo bucket, `presignedUrl` 300s trong DocumentOut). Docker: thêm service `minio` (profile `s3`, console `:9001`), volume `apidata` cho storage local; `.env.example` bổ sung biến storage; `.gitignore` thêm `backend/tests/_storage/`.
- **Frontend:** `ShipmentDetailPanel` 8 tab (Tổng quan, Booking, Báo giá, Hải quan, Hoá đơn & thanh toán, Công việc & Duyệt, Tài liệu, Lịch sử) gắn vào `ShipmentsPage` (key theo id lô, nút Sửa lô/Đóng); hooks mới `useShipmentDetail`, `useAddPayment`, `useCreateTask/UpdateTask/DeleteTask`, `useCreateApproval/DecideApproval`, `useUploadDocument/DeleteDocument` (invalidate `["shipment", id]` + `["shipments"]`); `client.ts` thêm `apiUpload` (multipart), `apiDownload` (blob + Bearer + parse filename), mock API mô phỏng đầy đủ detail/tasks/approvals/payments/documents/history + upload metadata + lịch sử; CSS mới cho tabs/task/approval/doc/history. Nút Duyệt/Từ chối chỉ hiện với admin; staff chỉ Thu hồi.
- **Kiểm thử:** backend `tests/test_shipment_tabs.py` (6 test) + cập nhật migrations test → pytest **16 passed** trên SQLite & PostgreSQL (embedded, schema Alembic); E2E full-stack PostgreSQL qua `entrypoint.sh` → **42/42 PASS** (thêm 12 check: 8 tab, quote 4 dòng, tờ khai HQ, task thêm/tick/xoá, duyệt/từ chối + staff thu hồi, thanh toán +5.000.000, upload multipart → download bytes + attachment header → xoá, lịch sử, RBAC ẩn nút, 0 lỗi console); mock mode kiểm tra riêng (8 tab, thêm task, thanh toán, upload metadata, lịch sử) OK, 0 lỗi console; ảnh `frontend/screenshots/shipment-detail-light.png`.
- **Giới hạn:** đường **S3/MinIO chưa chạy thực tế** (môi trường không Docker/MinIO; mới test local storage); chưa có UI sửa/xoá quote items/tờ khai hải quan; mock mode không chặn RBAC duyệt (backend thật mới 403); `docker compose up --build` vẫn chưa chạy được tại môi trường này (không Docker daemon) — `docker compose config -q` hợp lệ.

### 2.32. Nhóm ưu tiên cao #5 — Audit log + soft-delete/thùng rác (26/12/2026)

- **Audit log:** đã có nền tảng từ #4 (`audit_logs`, `log_audit`, `GET /audit-logs`, tab Lịch sử trong hồ sơ lô); #5 bổ sung log cho xoá mềm/khôi phục (`Xoá lô hàng`/`Khôi phục lô hàng`, `Xoá liên hệ`/`Khôi phục liên hệ` kèm `softDelete`, `deletedAt`).
- **Soft-delete:** cột `deleted_at` (nullable) cho `shipments` & `contacts`; migration **`2092a8181de2_soft_delete_shipments_and_contacts.py`** (autogenerate); `DELETE /shipments/:id` & `DELETE /contacts/:id` (admin) chỉ set `deleted_at` (giữ tasks/approvals/documents/payments/file để khôi phục); danh sách/tìm kiếm/thống kê và contacts list lọc `deleted_at IS NULL`; `GET /shipments/:id` & PATCH contact với mục đã xoá → 404; xoá lại mục đã ở thùng rác → 404.
- **Thùng rác & khôi phục:** `GET /trash` → `{ shipments, contacts }` (ShipmentOut/ContactOut có `deletedAt`); `POST /shipments/:id/restore`, `POST /contacts/:id/restore` (admin) → 200 (staff 403, không có/không tồn tại 404, đang active 409). `docker-compose`, seed, model không đổi khác.
- **Frontend:** `TrashPage.tsx` + route `/trash` + link “Thùng rác” ở sidebar (icon mới `TrashIcon`) — 2 bảng lô/liên hệ đã xoá kèm thời điểm xoá; nút **Khôi phục** chỉ admin (staff thấy “Chỉ Quản trị” + banner thông tin); hooks `useTrash`, `useRestoreShipment`, `useRestoreContact`; `useDeleteShipment`/`useDeleteContact` invalidate thêm `["trash"]`; mock API mô phỏng soft-delete/`/trash`/restore (đã sửa lỗi POST `/contacts/:id/restore` bị route tạo liên hệ bắt nhầm); `types.ts` thêm `deletedAt?`, `TrashResponse`.
- **Kiểm thử:** backend thêm `test_soft_delete_trash_restore` → pytest **17 passed** trên SQLite & PostgreSQL (embedded, schema Alembic 3 migration; `alembic check` sạch); E2E full-stack PostgreSQL qua `entrypoint.sh` → **49/49 PASS** (thêm 7 check: lô vào `/trash`, staff không thấy nút khôi phục, admin khôi phục → `deletedAt: null`, liên hệ vào thùng rác → khôi phục → xuất hiện lại 18 dòng → xoá lại còn 17; 0 lỗi console); mock mode kiểm tra riêng xoá mềm → thùng rác → khôi phục OK (lưu ý state mock reset khi reload).
- **Giới hạn:** mock reset state khi F5; chưa có xoá vĩnh viễn/tự dọn thùng rác theo thời hạn; audit log chưa có màn hình xem toàn cục (chỉ trong tab Lịch sử lô + endpoint `/audit-logs`); Docker daemon vẫn không có trong môi trường này.

### 2.33. Nhóm ưu tiên cao #6 — Keycloak OIDC (26/12/2026)

- **Realm export:** `deploy/keycloak/realm-logiai.json` — realm `logiai`; client `logiai-web` (public, Authorization Code + PKCE S256, redirect URIs `:8080/*` & `:5173/*`, `post.logout.redirect.uris`, fullScopeAllowed); 2 realm role `admin`/`staff`; user `admin`/`admin` (role admin) & `staff`/`staff` (role staff); protocol mapper `oidc-usermodel-realm-role-mapper` → claim `roles` (ID token + access token + userinfo) và `oidc-audience-mapper` → `aud=logiai-web` (backend kiểm tra `OIDC_AUDIENCE`).
- **Compose:** thêm service `keycloak` (`quay.io/keycloak/keycloak:26.0`, `start-dev --import-realm`, profile `oidc`, port `8081:8080`, mount realm JSON); `docker compose --profile oidc config -q` hợp lệ (và compose thường vẫn hợp lệ). Web build args `VITE_OIDC_AUTHORITY/CLIENT_ID/REDIRECT_URI` lấy từ env (đã thêm ở #4); API env `AUTH_MODE=oidc`, `OIDC_ISSUER`, `OIDC_AUDIENCE`, `OIDC_JWKS_URL` (nội bộ `http://keycloak:8080/.../certs`), `OIDC_ROLE_CLAIM`, `OIDC_ADMIN_ROLES` đã có sẵn. Hướng dẫn lệnh chạy + user mẫu ở `deploy/keycloak/README.md` (kèm giải thích vì sao `OIDC_ISSUER` công khai khác `OIDC_JWKS_URL` nội bộ).
- **Backend OIDC test:** thêm `backend/tests/test_oidc.py` (8 test) — sinh cặp khoá RSA, giả lập `PyJWKClient` + discovery `/.well-known/openid-configuration`; kiểm tra chữ ký hợp lệ, sai khoá ký, token hết hạn, sai issuer/audience, map role từ `roles` và `realm_access.roles` (admin, staff, alias `logistics-admin`), `GET /me` trả `mode: oidc` + role đúng, thiếu token 401, token `dev-admin` bị 401 khi `AUTH_MODE=oidc`, staff gọi endpoint admin → 403, admin qua phân quyền (404 với id không tồn tại), staff gọi endpoint thường 200. Tổng pytest **25 passed** cả SQLite & PostgreSQL (embedded, schema Alembic 3 migration).
- **Frontend OIDC:** đã có từ trước (`AuthContext` dùng `oidc-client-ts`, Authorization Code + PKCE, `/auth/callback`, `RequireAuth`, `roleFromUser` đọc `roles`/`realm_access.roles`, `signoutRedirect`); màn đăng nhập OIDC đã được kiểm tra hiển thị khi đặt `VITE_OIDC_AUTHORITY` (không render app shell, 0 lỗi console).
- **Giới hạn:** **chưa chạy Keycloak thật** (`docker compose --profile oidc up --build`) và chưa đăng nhập thật trong môi trường này vì không có Docker daemon; cần máy có Docker để nghiệm thu cuối theo `deploy/keycloak/README.md`. Nếu Keycloak version khác làm khác format import realm, xem log container `keycloak` và chỉnh `realm-logiai.json` tương ứng.
- **Trạng thái nhóm ưu tiên cao:** đã xong cả 6 mục (#1 PostgreSQL thật qua pgserver, #2 Alembic, #3 phân trang server, #4 tab lô hàng + upload, #5 audit log + soft-delete/thùng rác, #6 Keycloak OIDC); việc còn lại là nghiệm thu thật Docker/Keycloak/S3-MinIO trên máy có Docker, sau đó tới nhóm nâng chất lượng & tích hợp thật trong `VIEC-CON-TON.md`.

## 3. Trạng thái GitHub

- **Đã cấu hình & push** repo private **`https://github.com/nmtuan201091/tuan-forward`** (nhánh `main`, remote `origin`, commit đầu `bcd3987`). Thư mục local đã là git repo; `gh` CLI đăng nhập tài khoản `nmtuan201091`, cấu hình lưu trong `.gh-config/` (đã gitignore, **không commit**).
- Bản gốc trong `baseline/` giữ nguyên hash (đã kiểm tra lại bằng sha256sum):
  - `index.html`: `167DDFA508EA…`
  - `app.js`: `BAAD3EF78CA3…`
  - `data.js`: `E833948A6A0C…`
  - `styles.css`: `67EF79A5D804…`

## 4. Cách làm việc / đưa bản mới lên repo `nmtuan201091/tuan-forward`

> Repo đích (private): **https://github.com/nmtuan201091/tuan-forward** — nhánh `main`. `sunlight3d/ColeVN` chỉ là **nguồn gốc tham khảo** (không phải của bạn) — không push lên đó.

1. Trên máy mới: `gh repo clone nmtuan201091/tuan-forward` (cần đăng nhập GitHub của bạn; hoặc `git clone https://github.com/nmtuan201091/tuan-forward.git`). Repo private nên cần quyền tài khoản `nmtuan201091`.
2. Cấu trúc repo = toàn bộ thư mục làm việc (trừ `LogisticWeb-handoff-*.zip` và `.gh-config/` đã gitignore): `redesigned/` (source demo), `baseline/`, `scripts/`, `assets/qa/` (ảnh QA), tài liệu. Không cần copy tay từng file — sửa trực tiếp rồi commit.
3. Chạy thử: `node scripts/smoke-test.cjs`, `node scripts/e2e-test.cjs` (44/44), `node scripts/glass-audit.cjs` (11/11 Sáng) + `--theme dark` (11/11 Tối), `node scripts/visual-qa.cjs --tag glass` + `--theme dark` (cần Chromium), `node scripts/contrast-audit.cjs` + `--theme dark`, `node scripts/qa-states.cjs --tag glass` (28 ảnh trạng thái).
4. `git add -A` → `git commit -m "..."` → `git push` (nhánh `main`, remote `origin`).
5. Trạng thái live hiện **chưa bật GitHub Pages** (repo private; muốn xem live phải bật Pages hoặc chạy local `redesigned/index.html`).

## 5. Giới hạn hiện tại

- **Chưa commit/push**; chưa có backend/DB/auth — vẫn là demo tĩnh, dữ liệu mẫu, ngày cố định quanh 09–10/12/2026.
- Gửi Email/Zalo/báo cáo vẫn là mô phỏng (toast), không gửi thật. Copilot là rule theo từ khóa.
- **Upload chứng từ chỉ lưu trong RAM của tab**, tải lại trang là mất; chưa upload lên server/DB/S3, chưa quét virus, chưa giới hạn số tệp.
- **“Lấy hóa đơn qua mail” là hộp thư mẫu** (`DATA.inboxMessages`), không kết nối Gmail/Outlook/IMAP thật; OCR/bóc tách từ PDF/ảnh vẫn là khối mô phỏng, chưa có OCR.
- **Tracking tàu hiện là dữ liệu mẫu** (5 chuyến, gồm `SITC Qingdao • 2611N` cho LCL), chưa gọi API/AIS thật; `trackingApiBase` chỉ là điểm nối + hợp đồng JSON, chưa có backend proxy/provider key. Chưa có bản đồ hải đồ; bảng tracking lô hàng chưa tự đồng bộ ETA/ATD từ kết quả tra cứu.
- **Danh bạ chỉ lưu trong RAM**: thêm/sửa/xoá mất khi tải lại trang; chưa có DB/backend, chưa import Excel/CSV, chưa đồng bộ với CRUD khách hàng/nhà vận chuyển ở màn khác, chưa phân quyền/audit log. Xuất CSV là chức năng thật (tạo tệp trên máy); link `tel:`/`mailto:` mở ứng dụng mặc định.
- **Theme glassmorphism là lớp override** (`styles.css` → `theme.css` → `glass.css`, ~1.000 dòng, nhiều `!important`), chưa gộp thành 1 file; `backdrop-filter` phụ thuộc trình duyệt (Chromium/Edge/Safari tốt, Firefox cần bản hỗ trợ đầy đủ); mới kiểm thử Chromium headless; chưa đo contrast tự động từng cặp màu, chưa chụp ảnh hover/focus; độ phủ kính đo tự động 47–71% (ngưỡng audit ≤80%, khuyến nghị skill ≤60% chỉ đạt ở một số màn). `brutal.css` cũ vẫn còn để rollback nhưng không nạp.
- **Tính cước & soát giấy tờ (Phase 1.9) là quy tắc mô phỏng:** 4 chế độ quy đổi, đơn giá mặc định, 13 nhóm hàng/17 loại giấy tờ là dữ liệu mẫu; chưa nối biểu giá thật/quy định hải quan thật/mã HS thật; đơn giá do người dùng nhập. Parser Packing List dùng regex cho các mẫu phổ biến (`Total Cartons`, `Gross Weight`, `Volume/Measurement`, `D×R×C cm`), bố cục lạ có thể không bóc được → nhập tay. Tự dò giấy tờ theo từ khóa trong nội dung + tên tệp, có thể nhận nhầm/bỏ sót → đã có tick tay. Số liệu/tick lưu RAM, F5 mất.
- **Cảnh báo cut-off (Phase 1.10) dùng mốc giờ mô phỏng** (`DATA.cutOffDemoNow = 10/12/2026 10:30`), không phải giờ hệ thống thật; “hàng hoá đã cập nhật” suy từ phân bổ container hoặc nút ghi nhận tay, “chứng từ đã cập nhật” theo cờ dữ liệu mẫu + nút ghi nhận tay (chưa tự suy từ chứng từ thật của từng lô); trạng thái ghi nhận lưu RAM.
- **Nghiệp vụ lõi (Phase 1.11) chỉ lưu RAM**: lô hàng, booking, báo giá, tờ khai, hóa đơn/thanh toán, task, yêu cầu duyệt mất khi F5; chưa có DB/auth/RBAC/audit log thật, “Điều phối viên” chỉ là nhãn; chưa xuất PDF báo giá/hóa đơn; tạo/sửa/xoá lô đồng bộ dòng tóm tắt trong `DATA.shipments` nhưng chưa nối tự động sang phân bổ container/chứng từ; số lô mới bắt đầu từ 261231.
- **Phân quyền (Phase 1.12) chỉ mô phỏng client-side**: không có đăng nhập/backend/session; người dùng đổi vai trò ở sidebar chỉ khoá UI + guard handler, không bảo vệ dữ liệu thật; F5 quay về Quản trị; chưa phân quyền theo bản ghi/owner, chưa audit log hành động.
- **Phase 1.13 (in báo giá/hóa đơn, CSV, lịch sử):** in PDF phụ thuộc hộp thoại In của trình duyệt, chưa có thư viện PDF/phiếu có chữ ký số; số chứng từ tự sinh là demo; CSV xuất theo bộ lọc; đã có nhập CSV cơ bản từ Phase 1.14 (chưa import ngược booking/quote/customs/invoice/task); lịch sử thao tác lưu RAM, không bất biến, reset khi F5.
- **Phase 1.17b (mở rộng 1.17):** i18n chỉ phủ nhãn chính; ô nhập ngày/tiền gốc vẫn dd/mm/yyyy & VND; backend mới là hook `preferencesApiBase` (chưa có server thật); múi giờ chỉ tem thời gian mới; lịch sử thông báo tối đa 100 mục, mất khi xoá dữ liệu trình duyệt; Phase 1.16 đã xong sau đó (25/12/2026).
- **Phase 1.17 (vận hành & nền tảng):** auth mô phỏng; hash dùng replaceState (Back trình duyệt không duyệt view trong app); localStorage không lưu File upload/claim/vision-state, không đồng bộ máy khác; Cài đặt chưa đổi ngôn ngữ/định dạng; notifications tính lại không lưu lịch sử; duyệt 2 cấp chỉ cho “Duyệt thanh toán”; **Phase 1.16 đã xong sau đó (25/12/2026)**.
- **Phase 1.15 (đổi giao diện):** theme lưu `localStorage` theo máy/trình duyệt, không đồng bộ giữa các máy; theme Tối dùng block override + token ở cuối `glass.css` (không tách file); chưa có tuỳ chỉnh màu nhấn/theme theo giờ; QA dark phải truyền `--theme dark`; ảnh dark dùng chung `assets/qa/`; phiếu in luôn trắng.
- **Phase 1.14 (nhập CSV/rate card/lịch sử):** nhập CSV chỉ tạo hồ sơ cơ bản (chưa .xlsx, chưa sub-record/stage từ file); rate card 8 mẫu cố định, chưa theo tuyến/hãng tàu thực, chưa chỉnh trên UI; “Điền từ rate card” thay toàn bộ dòng phí không hỏi xác nhận; xuất lịch sử theo lô, chưa lưu localStorage; tracking ops vs queue vẫn lệch ở một số lô (mode/ngày), KPI tĩnh.
- **Phân bổ container/seal lưu RAM**: chưa có DB, audit log, in phiếu đóng hàng/EIR, lịch sử chỉnh sửa, tách/đổi container; chưa tự động lấy sự kiện container từ hãng tàu (nút tra cứu tàu vẫn dùng dữ liệu mẫu).
- `theme.css` vẫn là lớp override; `styles.css` cũ còn nguyên (nên gộp một stylesheet khi có thời gian).
- Một số tên class/key nội bộ còn chữ “ai” (`ai-status-box`, `highlight-ai`, `aiNote`, `aiScore`, `aiSavedMoneyM`…) — không hiển thị, giữ để không phá dữ liệu/logic.
- Mới kiểm thử bằng Chromium headless trên Linux, chưa test Firefox/Safari/Edge thật, chưa test screen reader; contrast/focus ở mức thủ công + kiểm tra tự động giới hạn.
- Trên mobile: bảng rộng cuộn ngang trong card, pipeline workflow cuộn ngang — đúng thiết kế.
- Không nên dùng dữ liệu liên hệ mẫu như thông tin thật.

## 6. Việc tiếp theo

Xem `NEXT-STEPS.md`. Tóm tắt:

1. **Làm việc qua GitHub:** repo private `nmtuan201091/tuan-forward` đã có commit đầu; trên máy khác `gh repo clone nmtuan201091/tuan-forward`; sửa xong `git add -A && git commit && git push` (xem mục 4). Muốn quay lại giao diện ERP trung tính: bỏ link `glass.css` trong `index.html`; muốn quay lại Brutalism: đổi link thành `brutal.css`.
2. **Mở rộng Phase 1.9 (tuỳ chọn):** bảng mã HS → nhóm hàng, biểu giá theo tuyến/phương thức thay đơn giá nhập tay, quy tắc giấy tờ chỉnh được, đọc nhiều packing list, in bảng tính cước/phiếu yêu cầu bổ sung chứng từ.
3. **Mở rộng Phase 1.10 (tuỳ chọn):** dùng giờ hệ thống thật/cho nhập mốc cut-off, tự suy “chứng từ đã cập nhật” từ hồ sơ lô, thêm cut-off cho các lô khác, thông báo đẩy/nhắc việc.
4. **Mở rộng Phase 1.14 (tuỳ chọn):** import `.xlsx` & nhập sub-record từ CSV; rate card chỉnh trên UI/theo tuyến & hãng tàu; hỏi xác nhận khi thay dòng phí; lịch sử lọc/tìm/xuất toàn bộ + lưu localStorage; đồng bộ tracking ops ↔ queue.
5. **Mở rộng Phase 1.12 (tuỳ chọn):** thêm vai trò (Kế toán, Chứng từ, Quản lý), ma trận quyền chỉnh được trên UI, phân quyền theo bản ghi/owner, đăng nhập + backend RBAC/session thật, audit log thao tác; khi đó UI hiện tại có thể giữ nguyên chỉ thay nguồn `DATA.authUsers/authRoles`.
6. **Mở rộng Phase 1.11 (tuỳ chọn):** xuất PDF báo giá/hóa đơn, sinh số chứng từ, import/export Excel, lịch sử thay đổi/audit log, phân quyền thật, liên kết hồ sơ lô với phân bổ container/chứng từ, gợi ý báo giá từ rate card.
7. **Dọn kỹ thuật tuỳ chọn:** gộp `styles.css` + `theme.css` + `glass.css`; test Firefox/Safari/Edge thật + screen reader; contrast audit chi tiết; chụp hover/focus; dọn dữ liệu mẫu lệch (`TRANG-THAI-BAN-GIAO.md` mục 6).
8. **Phase 2 (nếu làm thật, người dùng chưa chọn A/B/C):** chọn 1 luồng hẹp (gợi ý FCL export: RFQ/Booking → Chứng từ → Tracking → Debit Note), dựng backend/DB/auth/RBAC/CRUD/audit log/OCR/tích hợp thật. Cụ thể cho tính năng mới: API upload + lưu trữ/versioning tệp, OCR/bóc tách có kiểm chứng, kết nối Gmail/Microsoft Graph/IMAP (OAuth) hoặc webhook vào hộp thư chứng từ thật, Rule engine đối chiếu trên dữ liệu bóc tách; **backend proxy tracking (`/tracking?q=…`) + provider AIS/hãng tàu/aggregator, đặt `DATA.trackingApiBase`, cache + audit log**. Xem `NEXT-STEPS.md` mục 2.
9. **Phase 3:** mở rộng workflow, tích hợp carrier/hải quan/kế toán, BI, mobile/PWA.
