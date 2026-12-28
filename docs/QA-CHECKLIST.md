# QA Checklist — Phase 1.2 (24/12/2026)

Môi trường kiểm thử: Node v26.13.1, Chromium 159.0.8154.112 (headless qua DevTools
protocol), Linux, mở trực tiếp `file://.../redesigned/index.html`.
Bản `baseline/` giữ nguyên (không sửa). Chưa commit/push.

## 1. Lệnh kiểm thử và kết quả

| Lệnh | Kết quả |
|---|---|
| `node --check redesigned/app.js` | OK |
| `node --check redesigned/data.js` | OK |
| `node scripts/smoke-test.cjs` | PASS — render dashboard, 9 shipments, nhãn copy/label, theme link |
| `node scripts/visual-qa.cjs --tag after` | 7 màn × 1440/1280/390, `issues: none`, không tràn ngang document (theme ERP trung tính trước Phase 1.6) |
| `node scripts/visual-qa.cjs --tag brutal` | 7 màn × 1440/1280/390 dưới theme brutalism, `issues: none`, không tràn ngang |
| `node scripts/e2e-test.cjs` | PASS **44/44** checks (gồm 42 kịch bản trước + 2 kịch bản Phase 1.17b: lịch sử/đã đọc thông báo bền; locale/date/currency/timezone + theme theo tài khoản) |
| `node scripts/qa-states.cjs` | Chụp 13 ảnh trạng thái theme ERP (`after-*`) |
| `node scripts/qa-states.cjs --tag brutal` | Chụp 15 ảnh trạng thái theme brutalism (`brutal-*`, thêm allocation + allocation LCL) |
| `node scripts/brutal-audit.cjs` | **PASS 10/10 states** — audit computed style theo checklist skill `brutalism` |
| `node scripts/visual-qa.cjs --tag glass` | 8 màn × 1440/1280/390 dưới theme Sáng hiện tại, `issues: none`, không tràn ngang; chạy thêm `--theme dark` (theme Tối) cũng `issues: none`, 24 ảnh Tối `glass-dark-*` |
| `node scripts/qa-states.cjs --tag glass` | Chụp 28 ảnh trạng thái (`glass-*`, gồm 24 ảnh trước + 4 ảnh Phase 1.17: notifications, settings, ship-tasks, login) |
| `node scripts/glass-audit.cjs` | **PASS 11/11 states** theme Sáng + **PASS 11/11** theme Tối (`--theme dark`) — audit computed style theo checklist skill `glassmorphism` |

Ảnh so sánh: `assets/qa/before-<view>-<width>.png` và
`assets/qa/after-<view>-<width>.png` cho 7 màn × 3 độ rộng (màn contacts chưa có ảnh before vì thêm mới).
Ảnh theme glassmorphism hiện tại: `assets/qa/glass-<view>-<width>.png` + 24 ảnh trạng thái Sáng (20 trước + 4 ảnh Phase 1.17) + 4 ảnh trạng thái Tối `glass-dark-ui-*` + 24 ảnh view Tối `glass-dark-*` → tổng **73 ảnh `glass-*`** unique (3 ảnh contacts-1440/390 + shipments-1440 trùng tên giữa view và state nên được ảnh state ghi đè);
`brutal-*` (Phase 1.6–1.7) và `after-*` (theme ERP trung tính trước Phase 1.6) giữ lại làm lịch sử.
Ảnh trạng thái: `assets/qa/after-docs-analyzed-1440.png`,
`after-doc-intake-1440.png` (upload + hộp thư),
`after-vessel-tracking-1440.png`, `after-vessel-tracking-390.png` (tra cứu tàu),
`after-contacts-1440.png`, `after-contact-form-1440.png`, `after-contacts-390.png` (danh bạ),
`after-simulation-modal-1440.png`, `after-audit-result-1440.png`,
`after-carrier-drawer-1440.png`, `after-workflow-run-1440.png`,
`after-copilot-1440.png`, `after-mobile-menu-390.png`.
Báo cáo tự động: `assets/qa/qa-report-before.json`, `qa-report-after.json`.

## 2. Visual QA trước → đã sửa

| # | Phát hiện (trước) | Cách sửa |
|---|---|---|
| 1 | Ở ≤860px sidebar bị đẩy ra ngoài nhưng không có nút mở — không thể chuyển màn trên mobile | Thêm `#btnMenu` (hamburger) trong topbar, `#sidebarBackdrop`; sidebar mở bằng `body/.app-shell.sidebar-open`, đóng khi chọn màn, bấm backdrop hoặc nhấn Esc; topbar mobile không sticky |
| 2 | Bảng “Lô hàng cần xử lý hôm nay” (`min-width: 1040px`) bị cắt cột Phụ trách ở 1280px | Giảm `min-width` xuống 940px; kiểm tra tự động bảng vừa `.table-wrap` tại 1280px |
| 3 | Hàng dưới dashboard (feed + hiệu suất hãng tàu) bị bóp cột, badge/NCC bị cắt ở 1280px | Thêm class `.dashboard-bottom`; xếp 1 cột dưới 1360px |
| 4 | Mobile: header chia 3–4 hàng, nút “Hỏi trợ lý” chiếm chỗ | Nút menu gọn, select co giãn, nút hành động chia đều hàng dưới |
| 5 | Bảng tracking/claims/carriers/debit note bị cắt ngang trên mobile (nằm trong `.table-wrap`, không thấy đường cuộn) | Giữ cuộn ngang trong card (đã xác nhận document không tràn ngang); tiêu đề card + tab-pills wrap gọn |
| 6 | Tiêu đề workbench chứng từ và tab bị dồn chữ xấu ở 390px | Bỏ gradient header, thêm `.doc-workbench` cho phép wrap, tab-pills wrap |
| 7 | Còn nhiều copy “AI” chung chung (tiêu đề màn, nút, KPI, agent log, data mẫu) | Đổi sang ngôn ngữ nghiệp vụ; giữ thương hiệu “TunForwarder / TunForwarder” và tên “Trợ lý TunForwarder” |
| 8 | Hành động gửi Email/Zalo trông như gửi thật | Badge topbar “Bản mô phỏng”; nút “Mô phỏng gửi…”, toast tiền tố `[Mô phỏng]`, ghi chú cố định trong modal footer; camera preview ghi “MÔ PHỎNG • OCR + DETECT” |
| 9 | Gradient trang trí ở header workbench & vùng biểu đồ OTIF; animation inline | Bỏ gradient, dùng nền phẳng + bảng màu navy `#1F4E79`; bỏ `animation:fadeInSlide` inline |
| 10 | Emoji/ký hiệu trang trí ✓ ⚠ trong nút và kết luận | Bỏ ký hiệu, dùng chữ + màu trạng thái |
| 11 | 143 inline style trong `app.js` | Giảm còn 3 (đều là dữ liệu động: độ rộng thanh tiến độ ×2, tọa độ khung camera); phần còn lại chuyển thành class trong `theme.css` |
| 12 | Thiếu accessibility: nút đóng chỉ có ×, input Copilot không label, không aria cho dialog, card debit note chỉ click chuột | Thêm `aria-label`, `<label class="sr-only">`, `role="dialog"`, `aria-modal`, `aria-hidden`, `aria-expanded`, `aria-live`, focus-visible; card debit note `role="button" tabindex="0"` + Enter/Space; Esc đóng drawer/modal/Copilot/sidebar |
| 13 | Toggle workflow không cập nhật badge “x/6” ở đầu màn; chạy thử không cập nhật tổng lượt chạy | Re-render màn workflows khi toggle (đồng bộ cả footer sidebar); cập nhật `#wfRunsBadge` khi pipeline xong |
| 14 | Sidebar footer bị JS ghi đè thành “5/6 AI Agents đang chạy” | Đổi thành “5/6 quy trình đang bật” |

## 3. Kiểm tra chức năng (E2E — 23/23 PASS)

- [x] Tiêu đề trang, đủ 6 mục điều hướng.
- [x] Badge “Bản mô phỏng” hiển thị ở topbar (desktop + mobile).
- [x] Mọi `<button>` có accessible name (text hoặc aria-label/title).
- [x] 6 màn render đủ nội dung, không còn từ “AI” đơn lẻ trong `#pageContent`, không emoji, không tràn ngang document.
- [x] Đổi 3 mảng vận hành → bảng queue luôn 3 dòng đúng tiền tố (SHP/IMP/DOM), badge topbar cập nhật.
- [x] Chứng từ: chạy đối chiếu → hiện lỗi/trường khớp có cấu trúc; đổi tab kịch bản Zalo → kết quả khác; toast hoàn tất.
- [x] Upload chứng từ: từ chối `.exe` (toast “bị bỏ qua”), nhận tệp `.txt` + `.pdf` qua `#docFileInput`, hiển thị đúng tên/đếm, “Xem trước” tệp `.txt` đọc đúng nội dung, “Đưa vào ô đối chiếu” đổ nội dung thật vào `#docRawInput` + đổi sender label, xoá 1 tệp và “Xoá tất cả” hoạt động.
- [x] Hộp thư mô phỏng: “Lấy tệp” từng email thêm đúng đính kèm, “Quét hộp thư” lấy nốt 3 tệp còn lại (tổng 5), trạng thái email đổi “Đã lấy tệp vào danh sách”, xem trước tệp email hiện metadata (không có file nhị phân), “Đưa vào ô đối chiếu” tạo khối `[MÔ PHỎNG BÓC TÁCH TỆP: …]`, “Xoá tất cả” đưa email về nút “Lấy tệp”.
- [x] Tracking tàu: tra cứu theo số chuyến `461S`, IMO `9783471`, số B/L thường `sitc26129081`; chọn chip mẫu CMA CGM; link “Tàu …” trên bảng tracking; không tìm thấy → thông báo; kết quả có cờ “Mô phỏng”, cảng, mốc hành trình, link ngoài MarineTraffic/VesselFinder (`target=_blank`, `rel=noopener`); mobile 390 kết quả không tràn viewport.
- [x] Danh bạ: đủ 17 liên hệ, badge sidebar `17`; tìm “maersk” → 1 dòng, xoá tìm → 17; lọc Khách hàng 6 / Hãng tàu & Nhà xe 6 / Đại lý & Kho 2 / Nội bộ 3 / Tất cả 17; không có kết quả → thông báo + “Xoá bộ lọc”; “Chi tiết” mở modal đúng liên hệ (Nguyễn Minh Thư / 0908 441 220) và đóng được.
- [x] Danh bạ CRUD: form trống báo lỗi tại chỗ và không đóng modal; thiếu cả điện thoại/email báo lỗi; thêm “Liên hệ Test Demo” → 18 dòng, badge 18; “Sửa” prefill đúng, đổi chức danh → hiển thị mới; “Xuất CSV” có toast; “Xoá” → về 17, badge 17.
- [x] Debit note: chạy đối soát → KPI + dòng lệch được highlight; nút chốt duyệt → modal có ghi chú mô phỏng, nút “Mô phỏng gửi NCC”, toast `[Mô phỏng]`; đóng modal.
- [x] Nhà vận chuyển: lọc tìm kiếm “Maersk” → 1 dòng, xóa → 7 dòng; mở drawer hồ sơ (điểm, 4 trụ cột, xu hướng OTIF); mở modal email SLA; Esc đóng drawer.
- [x] POD/Claims: nút quét lại có toast; đóng claim giảm số nút xử lý.
- [x] Workflow: chạy thử → log có “Pipeline hoàn tất”, nút bật lại; toggle 5/6 → 4/6 (badge đầu màn + footer sidebar) → 5/6.
- [x] Copilot: mở/đóng, aria-hidden đúng; gửi câu hỏi Debit Note → trả lời sau ~620ms.
- [x] 1280px: bảng queue không vượt wrapper, document không tràn ngang.
- [x] Mobile 390px: không tràn ngang; nút menu hiện, sidebar mở/đóng đúng; chuyển màn bằng menu; 6 màn đều sạch copy; cửa sổ Copilot nằm trong viewport.
- [x] Không có console.error / exception trong toàn bộ phiên kiểm thử.

## 4. Kiểm tra thủ công / trực quan đã xem ảnh

- [x] 1440px: dashboard, chứng từ, debit, nhà vận chuyển, POD/claims, workflows.
- [x] 1280px: dashboard (bảng queue vừa, hàng dưới 1 cột), các màn còn lại.
- [x] 390px: dashboard, chứng từ, workflows, menu mobile mở.
- [x] Modal mô phỏng, drawer hồ sơ NCC, Copilot có câu trả lời, log workflow, kết quả đối chiếu chứng từ.
- [x] Không còn gradient/glow/pulse/shimmer/emoji trang trí ở các màn chính (grid nền camera là họa tiết chức năng, giữ lại).

## 5. Giới hạn / chưa làm

- [ ] **Chưa commit/push GitHub** (theo yêu cầu quy trình; người dùng tự quyết).
- [ ] Chưa chọn Phase 2 (backend/DB/auth/OCR/tích hợp thật) — demo vẫn 100% tĩnh, dữ liệu mẫu, ngày cố định 09–10/12/2026.
- [ ] Gửi Email/Zalo/báo cáo vẫn là mô phỏng (toast), không có tích hợp thật.
- [ ] Copilot vẫn là rule theo từ khóa, không gọi LLM.
- [ ] Chưa test trên Firefox/Safari/Edge thật, chưa test screen reader; kiểm tra contrast/focus-visible ở mức thủ công + vài kiểm tra tự động, không phải audit WCAG đầy đủ.
- [ ] Tên class/label nội bộ cũ (`ai-status-box`, `highlight-ai`, các key `aiNote`, `aiScore`…) vẫn giữ để không phá dữ liệu/logic.
- [ ] Trên mobile các bảng rộng vẫn cuộn ngang trong card; pipeline workflow cuộn ngang — đúng thiết kế.
- [ ] `redesigned/styles.css` là bản sao của `baseline/styles.css`; `theme.css` vẫn là lớp override (chưa gộp 1 file).

## 6. Phase 1.3 — Upload chứng từ trực tiếp + hộp thư chứng từ (24/12/2026)

### 6.1. Đã thêm

- **Tải chứng từ / hóa đơn lên** (card trong màn *Chứng từ XNK & Tracking*):
  - Vùng kéo-thả `#uploadDropzone` + input `#docFileInput` (chọn nhiều tệp, bàn phím Enter/Space).
  - Nhận: PDF, JPG/JPEG/PNG/WebP, XML, CSV, TXT, XLS/XLSX, DOC/DOCX; tối đa **10 MB/tệp**; tệp sai định dạng/quá cỡ bị bỏ qua và báo trong toast.
  - Danh sách tệp đã thêm (`#uploadedDocsList`): loại tệp, tên, dung lượng, nguồn (Máy của bạn / Email + địa chỉ), giờ thêm, badge trạng thái (Chờ đối chiếu / Đã đưa vào đối chiếu).
  - Hành động: **Xem trước** (ảnh: `<img>`, PDF: `<iframe>`; TXT/CSV/XML: đọc nội dung thật; tệp email mẫu: hiện metadata + ghi chú), **Đưa vào ô đối chiếu** (tệp text đổ nội dung thật vào `#docRawInput`; tệp nhị phân/email mẫu chèn khối `[MÔ PHỎNG BÓC TÁCH TỆP: …]`), **Xoá**, **Xoá tất cả**.
  - Ghi chú rõ trong UI: tệp chỉ đọc trên trình duyệt, lưu **RAM**, tải lại trang sẽ mất; chưa upload lên máy chủ; chưa có OCR thật.
- **Hộp thư chứng từ (mô phỏng)**:
  - 3 email mẫu trong `DATA.inboxMessages` (mail-001/002/003) với 5 tệp đính kèm; đánh dấu badge **Mô phỏng**.
  - Nút **Lấy tệp** từng email và **Quét hộp thư** (lấy toàn bộ tệp đính kèm còn thiếu, delay 600ms mô phỏng).
  - Tệp lấy từ email vào cùng danh sách upload (nguồn “Email • …”), có ref chống trùng; nếu xoá tệp thì email cho phép “Lấy tệp” lại.
  - Ghi chú trong UI: kết nối Gmail/Outlook/IMAP thật cần backend + API/OAuth (không có trong bản tĩnh).

### 6.2. Kiểm thử

- [x] E2E thêm 2 kịch bản (upload + mailbox) → tổng **19/19 PASS**, không lỗi console.
- [x] Visual QA lại 6 màn × 3 viewport sau khi thêm tính năng: `issues: none`, không tràn ngang document; docs 1440 vẫn 2 cột upload/hộp thư, 390 xếp dọc.
- [x] Ảnh trạng thái mới: `assets/qa/after-doc-intake-1440.png`.
- [x] Smoke test vẫn PASS.

### 6.3. Giới hạn của tính năng mới

- [ ] Chưa upload lên server/lưu trữ thật: danh sách tệp chỉ sống trong RAM của tab, refresh mất; chưa có DB/S3/versioning.
- [ ] Chưa có OCR/bóc tách thật: “Đưa vào ô đối chiếu” với PDF/ảnh/email chỉ là khối mô phỏng; kết quả đối chiếu vẫn theo kịch bản mẫu đang chọn.
- [ ] “Lấy hóa đơn qua mail” hiện là hộp thư mẫu trong `data.js`, không kết nối Gmail/Outlook/IMAP thật; muốn thật cần backend (OAuth2 Gmail API/Microsoft Graph hoặc IMAP server-side), webhook/lịch quét, lưu tệp + audit log — thuộc Phase 2.
- [ ] Chưa giới hạn số tệp tối đa; chưa quét virus/kiểm tra nội dung tệp; chưa hỗ trợ kéo nhiều tệp thư mục.

## 7. Phase 1.4 — Tra cứu hành trình tàu theo số tàu / số chuyến (24/12/2026)

### 7.1. Đã thêm

- Card **“Tra cứu hành trình tàu & chuyến”** trong màn Chứng từ XNK & Tracking:
  - Ô nhập `#vesselTrackInput` + nút `#btnTrackVessel` (Enter cũng chạy): nhận **tên tàu, IMO, MMSI, số chuyến, số B/L hoặc mã lô hàng**; không phân biệt hoa/thường, có/không dấu tiếng Việt; nhiều từ khóa phải khớp đồng thời (ví dụ `maersk 461S`).
  - Chip ví dụ: Maersk Stralsund • 461S, COSCO Aries • 058W, SITC Haiphong • 2612S, CMA CGM Marco Polo • 0FL9RW1MA.
  - Kết quả hiển thị: tên tàu + chuyến, hãng/dịch vụ/lô liên kết, badge trạng thái + badge “Mô phỏng”, IMO, MMSI, cờ, loại tàu, B/L, thời điểm cập nhật, vị trí hiện tại (mô tả, tọa độ, tốc độ, hướng), lịch trình cảng (POL/trung chuyển/POD với ATA/ETA/ATD/ETD), mốc hành trình, nguồn dữ liệu.
  - Link ngoài **Mở MarineTraffic / Mở VesselFinder** (theo IMO, tab mới, noopener) để người dùng tự đối chiếu dữ liệu AIS thật.
  - Bảng tracking lô hàng có link “Tàu … • chuyến …” ở cột Phương thức & Hãng cho các lô có dữ liệu tàu → bấm là tra cứu luôn.
- Dữ liệu mẫu `DATA.vesselTracking` gồm 4 chuyến: Maersk Stralsund/461S (SHP-261201), COSCO Aries/058W (SHP-261204), SITC Haiphong/2612S (IMP-261202), CMA CGM Marco Polo/0FL9RW1MA (SHP-261211). UI ghi rõ số IMO/MMSI chỉ để minh họa.
- **Khung nối API thật:** `DATA.trackingApiBase` (mặc định `""` = dùng dữ liệu mẫu). Nếu điền base URL backend, app gọi `GET {base}/tracking?q=<từ khóa>`; JSON trả về cùng cấu trúc object trong `vesselTracking`; lỗi/timeout → toast cảnh báo và tự rơi về dữ liệu mẫu. Không gọi API trực tiếp từ trình duyệt vì CORS + lộ API key.

### 7.2. Nguồn dữ liệu tracking tàu thật (khi chuyển Phase 2 backend)

| Nhóm | Nguồn / API | Ghi chú |
|---|---|---|
| AIS vị trí tàu | AISStream.io (WebSocket, có bản miễn phí), Datalastic, VesselAPI, MarineTraffic, VesselFinder, FleetMon | Cần API key/đăng ký; cho vị trí, tốc độ, hướng, cảng gần nhất; không có ETA/chứng từ |
| Hãng tàu | Maersk Track & Trace API, Hapag-Lloyd API, CMA CGM eBusiness API, SITC/ONE/COSCO portal/EDI | Chính xác nhất cho B/L & voyage; mỗi hãng một chuẩn, cần hợp đồng/API key hoặc EDI |
| Aggregator | ShipsGo, Portcast, project44, Vizion, Terminal49 | Gộp nhiều hãng, trả ETA/events chuẩn hóa; có phí |
| Trang lịch tàu | Maersk Schedules, SeaRates, trang hãng tàu… | Có thể scrape server-side bằng Playwright nếu được phép, nhưng dễ vỡ khi đổi giao diện; ưu tiên API |

Cách nối đề xuất: backend proxy (`/tracking?q=…`) giữ API key, chuẩn hóa payload về cùng schema, cache ngắn (5–15 phút) và audit log; front end chỉ cần đặt `DATA.trackingApiBase = "https://api-cua-ban"`.

### 7.3. Kiểm thử

- [x] E2E thêm kịch bản tracking (desktop + mobile) → tổng **21/21 PASS**, không lỗi console.
- [x] Visual QA lại: `issues: none`; ảnh `assets/qa/after-vessel-tracking-1440.png`, `after-vessel-tracking-390.png`.
- [x] Smoke test có kiểm tra cấu trúc 4 chuyến mẫu + selector/class tracking.

### 7.4. Giới hạn

- [ ] Dữ liệu tracking hiện là **mẫu/mô phỏng** (4 chuyến), không phải dữ liệu AIS/lịch tàu thật; chưa gọi mạng ngoài.
- [ ] `trackingApiBase` mới là điểm nối + hợp đồng JSON; chưa có backend proxy, chưa cấu hình provider/key thật, chưa test với API thật.
- [ ] Chưa có bản đồ hải đồ (map), chỉ hiển thị tọa độ + lộ trình dạng thẻ cảng.
- [ ] Chưa tự động đồng bộ ETA/ATD vào bảng tracking lô hàng (hiện bảng vẫn dùng dữ liệu tĩnh; người dùng tra cứu tàu để xem chi tiết).

## 8. Phase 1.5 — Tab “Danh bạ” (24/12/2026)

### 8.1. Đã thêm

- **Mục điều hướng mới “Danh bạ”** (nhóm “Danh mục & Liên hệ”, `data-view="contacts"`, badge `#navContactCount`): tổng **7 màn** thay vì 6; giữ nguyên 6 màn cũ.
- **Dữ liệu mẫu** `DATA.contacts`: 17 liên hệ — 6 khách hàng, 4 hãng tàu, 2 nhà xe, 2 đại lý/kho bãi, 3 nội bộ; mỗi liên hệ có tên, nhóm, người liên hệ, chức danh, điện thoại, email, Zalo, khu vực, thẻ, ghi chú, lô hàng liên quan, ngày cập nhật. Thông tin hãng tàu/nhà xe lấy khớp với dữ liệu `DATA.carriers` hiện có; danh bạ chỉ dùng liên hệ mẫu.
- **KPI**: Tổng liên hệ, Khách hàng, Đối tác vận tải & dịch vụ.
- **Tìm kiếm** theo tên, người liên hệ, chức danh, điện thoại, email, Zalo, địa chỉ, thẻ, ghi chú (không phân biệt hoa/thường).
- **Lọc nhóm** dạng tab-pill: Tất cả / Khách hàng / Hãng tàu &amp; Nhà xe / Đại lý &amp; Kho / Nội bộ — kèm số lượng.
- **Bảng liên hệ**: đối tác + người liên hệ + thẻ, nhóm, danh sách liên hệ (`tel:` / `mailto:` bấm được), khu vực, ghi chú, thao tác “Chi tiết / Sửa / Xoá”.
- **Chi tiết** (modal): đầy đủ trường + lô hàng liên quan; đóng bằng nút hoặc Esc.
- **Thêm / Sửa** (modal form): validate tại chỗ (bắt buộc tên; cần ít nhất điện thoại hoặc email; email đúng định dạng); lưu trong RAM; thêm mới tự đưa về bộ lọc “Tất cả” để thấy dòng mới. Nút “Huỷ”/nút X/backdrop/Esc đóng form.
- **Xoá** trực tiếp khỏi danh sách RAM, cập nhật badge sidebar; có toast.
- **Xuất CSV** (chức năng thật phía trình duyệt): tạo Blob UTF-8 có BOM, tải tệp `danh-ba-lien-he.csv` gồm 12 cột tiếng Việt; không cần backend.
- **Responsive**: bảng nằm trong `.table-wrap` cuộn ngang trên mobile; modal form chuyển 1 cột dưới 860px.

### 8.2. Kiểm thử

- [x] E2E thêm 2 kịch bản danh bạ (list/search/filter/detail; validation/add/edit/CSV/delete) → tổng **23/23 PASS**, không lỗi console.
- [x] Visual QA lại 7 màn × 3 viewport: `issues: none`, không tràn ngang document.
- [x] Ảnh trạng thái mới: `assets/qa/after-contacts-1440.png`, `after-contact-form-1440.png`, `after-contacts-390.png`.
- [x] Smoke test bổ sung kiểm tra 17 liên hệ, đủ 5 nhóm, selector/class và mục nav mới.

### 8.3. Giới hạn

- [ ] Danh bạ chỉ lưu trong RAM của tab: tải lại trang là mất dữ liệu thêm/sửa/xoá; chưa có backend/DB/import Excel.
- [ ] Chưa đồng bộ với danh sách khách hàng/nhà vận chuyển ở các màn khác (dữ liệu tĩnh mẫu, chưa nối CRUD).
- [ ] Chưa phân quyền ai được thêm/sửa/xoá/xem danh bạ; chưa có audit log; chưa mã hoá/che bớt thông tin liên hệ.
- [ ] Liên kết `tel:`/`mailto:` mở ứng dụng mặc định của máy (hành vi thật, không phải mô phỏng); chưa gửi email/Zalo từ trong app.
- [ ] Chưa hỗ trợ import danh bạ từ CSV/Excel hoặc đồng bộ danh bạ Google/Zalo.

## 9. Phase 1.6 — Giao diện Brutalism (24/12/2026)

### 9.1. Skill & cách áp dụng

- Skill: **`brutalism`** (bộ `dsh-design-skills`, thư mục
  `~/.dsh/profiles/tuan/node_modules/dsh-design-skills/skills/brutalism`) — tên hiển thị “粗野主义风格（Brutalism / Neo-brutalism）”.
- Thêm lớp theme mới **`redesigned/brutal.css`** (1318 dòng), nạp **sau** `theme.css` trong `index.html`.
  Không sửa logic JS/dữ liệu; bản theme ERP trung tính cũ vẫn còn nguyên (`theme.css`).
  **Rollback:** xoá dòng `<link rel="stylesheet" href="brutal.css" />` trong `index.html` là quay lại theme cũ.
- Token màu: `--ink #000`, `--paper #fff`, `--yellow #ffde00` (nhấn 1), `--orange #ff4d00` (nhấn 2) — đúng **2 màu nhấn**.
- Font tiêu đề: `"Arial Black", "Helvetica Neue", "DejaVu Sans", Impact, sans-serif` (weight 900, uppercase); nhãn/meta dùng monospace (`ui-monospace…`).

### 9.2. Thành phần đã thiết kế lại

- **Reset toàn cục:** `border-radius: 0 !important`, `background-image: none !important` (bỏ mọi gradient cũ), `backdrop-filter: none`, `animation: none`, `transition: none`.
- **Sidebar:** nền trắng, viền phải 4px đen; section label là thanh đen chữ vàng; nav item hộp trắng viền 2px đen + shadow 2px; hover nền vàng + offset 4px; active nền đen chữ trắng, icon vàng; badge đen/trắng/đen; box trạng thái cuối sidebar nền vàng viền 3px đen shadow 4px.
- **Topbar:** trắng, viền dưới 4px đen; select viền 2px đen + shadow; badge cảnh báo cam, badge “Bản mô phỏng” đen/chữ vàng; nút chạy mô phỏng vàng, nút hỏi trợ lý đen.
- **Tiêu đề trang:** khối **vàng** chữ đen kiểu Arial Black 900, uppercase, viền 3px đen, shadow 4px đen (30px desktop / 22px mobile); subtitle monospace uppercase; page-header có đường kẻ dưới 4px.
- **Thẻ/KPI:** card trắng viền 3px đen shadow `4px 4px 0 #000`; KPI luân phiên nền **trắng → vàng → cam → đen** (thẻ thứ 4 chữ trắng/giá trị vàng) cho lưới 4 thẻ, lưới 3 thẻ dùng trắng → vàng → cam.
- **Bảng:** header nền đen chữ trắng monospace uppercase; hàng viền dưới 2px đen; hover hàng nền vàng; hàng cảnh báo (đối soát debit note) nền cam/vàng, chữ đen.
- **Nút:** viền 3px đen, shadow 3px đen; primary nền vàng, dark nền đen, soft-danger nền cam; hover dịch `-3px,-3px`, shadow 6–8px; active lún xuống; focus-visible viền đen 3px + quầng cam.
- **Badge/chip:** vuông, viền 2px đen, monospace uppercase; success vàng, warning cam, danger đen/chữ trắng, neutral/info trắng.
- **Form/input:** viền 2px đen, monospace; focus nền vàng + shadow 3px; tab-pill active nền đen chữ vàng; lỗi form nền cam viền đen.
- **Biểu đồ OTIF:** vùng nền vàng đặc, đường thực tế đen 4px, dự báo cam nét đứt 4px, mục tiêu đen nét đứt, tooltip đen chữ vàng; legend dùng swatch viền đen.
- **Rủi ro/nhật ký:** risk card viền trái 10px đen, rủi ro cao nền cam; feed ngăn cách bằng nét đứt 2px.
- **Chứng từ:** khung nhập có thanh tiêu đề đen chữ vàng; vùng kết quả trống nền vàng viền đứt; trường lỗi nền cam, trường khớp nền vàng; khối hành động nền đen chữ trắng.
- **Upload/hộp thư:** dropzone vàng viền đứt 3px; mail đã lấy nền vàng; file chip loại PDF nền cam, loại khác đen/vàng.
- **Tracking tàu:** kết quả viền 3px đen shadow 4px; khối vị trí nền đen chữ trắng/nhãn vàng; thẻ cảng trắng/viền trái 8px đen, cảng đã qua nền vàng, trễ nền cam; link ngoài là nút vàng viền đen.
- **Debit note/NCC:** thẻ chọn nền vàng khi active, shadow 6px; drawer header nền đen, khối điểm nền vàng, chẩn đoán nền đen, thanh tiến độ khung đen.
- **Vision:** khung camera nền vàng viền 3px đen (bỏ lưới gradient), nhãn “MÔ PHỎNG” đen/vàng, khung phát hiện trắng/viền đen, khung lỗi nền cam.
- **Workflow:** node trắng viền 3px đen; đang chạy nền vàng; hoàn tất nền **đen** chữ trắng/nhãn vàng; console nền đen chữ trắng/vàng/cam; toggle vuông viền đen, bật nền vàng.
- **Modal/drawer/Copilot/Toast:** header đen chữ trắng + sub vàng, nút đóng vàng; nút footer viền đen; ghi chú mô phỏng thành dải vàng; Copilot header đen, vùng chat vàng, bong bóng AI trắng/user đen, chip wrap 2 hàng; toast nền đen (success vàng, danger cam) viền 3px đen, shadow 4px.
- **Chi tiết nhỏ:** chart SVG và đường xu hướng trong drawer đổi sang đen/vàng/cam; header Copilot chuyển từ inline style sang class `.copilot-brand*` (có style tương đương trong `theme.css` để rollback vẫn đẹp); nút `.sr-only` có nền trong suốt.

### 9.3. Kiểm tra theo checklist skill (tự động + ảnh)

- [x] **Toàn trang border-radius: 0** — `scripts/brutal-audit.cjs` quét mọi phần tử hiển thị ở 7 màn + modal + drawer + Copilot: 0 vi phạm.
- [x] **Border ≥ 2px, màu đen** — audit không thấy border nào < 2px hay khác đen (transparent border của tab-pill không tính).
- [x] **Shadow hard offset, không blur** — audit parse `box-shadow`: không có blur > 0, không inset, không alpha; hover tăng offset (CSS: nút 3→6px, nav 2→4px, prompt 2→4px, card chọn debit 4→6px, FAB 4→8px, risk 3→5px).
- [x] **Chỉ 2 màu nhấn** — audit tập background chỉ gồm trắng/đen/vàng/cam (+ nền backdrop `rgba(0,0,0,0.6)`); hex trong `brutal.css` cũng chỉ 4 mã này.
- [x] **Có khối đảo màu** — nhiều: sidebar labels, active nav, header bảng, page title vàng, KPI thẻ 4 đen, workflow completed, console log, modal/drawer header, toast đen.
- [x] **Tiêu đề cực đậm** — audit: `.page-title` weight **900**, 30px desktop / 22px mobile, uppercase, font Arial Black stack.
- [x] **Không gradient/blur/glass/soft shadow** — audit `background-image: none` toàn bộ; `backdrop-filter` bị vô hiệu.
- [x] Ảnh: 7 màn × 3 viewport `assets/qa/brutal-<view>-<width>.png` (21 ảnh) + 13 ảnh trạng thái `assets/qa/brutal-*.png` (docs-analyzed, doc-intake, vessel-tracking 1440/390, simulation-modal, audit-result, carrier-drawer, workflow-run, copilot, contacts, contact-form, mobile-menu, contacts-390).

### 9.4. Kiểm thử sau khi đổi giao diện

- [x] `node scripts/smoke-test.cjs` PASS — thêm kiểm tra: `index.html` nạp `brutal.css` sau `theme.css`; token màu; `border-radius: 0 !important`; `box-shadow: 4px 4px 0 #000`; reset animation/backdrop-filter; hex chỉ gồm #000/#fff/#ffde00/#ff4d00; không có gradient trong `brutal.css`.
- [x] `node scripts/brutal-audit.cjs` → **PASS 10/10 states** (7 view + modal + drawer + copilot).
- [x] `node scripts/e2e-test.cjs` → **PASS 23/23**; đã sửa các so sánh `innerText` thành không phân biệt hoa/thường vì theme dùng `text-transform: uppercase` (Chrome trả `innerText` đã uppercase).
- [x] `node scripts/visual-qa.cjs --tag brutal` → 7 màn × 3 viewport: `issues: none`, không tràn ngang document, không lỗi console.
- [x] `node scripts/qa-states.cjs --tag brutal` → chụp đủ 13 ảnh trạng thái (không ghi đè ảnh `after-*` của theme cũ).

### 9.5. Giới hạn / lưu ý

- [ ] Đây vẫn là **lớp override** (`styles.css` → `theme.css` → `brutal.css`), chưa gộp thành một stylesheet duy nhất; muốn về theme ERP cũ chỉ cần bỏ link `brutal.css`.
- [ ] Font Arial Black phụ thuộc máy người xem; trên Linux headless đang fallback DejaVu Sans bold (vẫn weight 900). Có thể nhúng font nếu cần đồng nhất tuyệt đối.
- [ ] Ảnh `assets/qa/after-*` là của theme ERP trước Phase 1.6 (giữ lịch sử); ảnh hiện tại là `assets/qa/brutal-*`.
- [ ] Hover/focus được kiểm tra bằng CSS + audit computed style, chưa chụp ảnh từng trạng thái hover; mới kiểm thử Chromium, chưa test Firefox/Safari/Edge thật.
- [ ] Một số inline style trong `index.html` của tiêu đề modal/drawer vẫn còn (đã override bằng CSS); có thể chuyển hết sang class khi dọn tiếp.

## 10. Phase 1.7 — Phân bổ Container / Seal / Chuyến tàu (FCL & LCL) (24/12/2026)

### 10.1. Nghiệp vụ & cách app mô hình hóa

- **FCL:** 1 lô/booking → 1 hoặc nhiều container **riêng**; mỗi container có số container (ISO 6346), loại container,
  seal riêng, VGM, seal hải quan (nếu có), gate-in, chuyến tàu (vessel + voyage) và trạng thái. Một B/L có thể gồm
  nhiều container. Theo dõi **kép**: lịch trình tàu/chuyến + sự kiện của từng container.
- **LCL:** lô của khách không được gán container riêng lúc booking; hàng vào CFS, consolidator đóng ghép nhiều HBL
  vào **container chung** rồi gắn **CFS seal** (và seal hải quan khi cần). App lưu: HBL, MBL/Consol, CFS đóng/dỡ,
  CFS cut-off, ngày nhận hàng CFS, danh sách HBL ghép trong consol (kiện/kg/CBM, đánh dấu “Lô của bạn”), container
  ghép + CFS seal. Theo dõi ở cấp consol/container; sự kiện container áp cho cả consol.
- **Hàng không/nội địa:** card hiển thị ghi chú không phân bổ container/seal biển; theo dõi theo AWB/vận đơn/chuyến xe.
- Trường dữ liệu mới trong `data.js`:
  - `containerAllocations` (2 bản ghi mẫu):
    - `SHP-261201` — FCL — Booking `MAEU-BKG-8821401`, B/L `MAEU904821772`, 2 container `40'HC`:
      `MSKU9042189` (seal `MA-SL-771204`, Shipper seal, VGM 14.780 kg, Maersk Stralsund 461S, gate-in 10/12 14:20, Chờ lên tàu)
      và `MSKU9042194` (seal `MA-SL-771205`, VGM 14.920 kg, cùng chuyến, Chờ lên tàu).
    - `IMP-261198` — LCL — HBL `SITC26LCL0712`, MBL `SITC26128855`, consol `CONS-2612-07`,
      CFS Ningbo → CFS Nam Đình Vũ Hải Phòng, CFS cut-off 25/11/2026, nhận hàng CFS 26/11/2026; consol gồm 3 HBL
      (`SITC26LCL0712` — Dệt may Sông Hồng — lô của bạn; `…0713`; `…0714`); container ghép `SITU9042180` (40'HC, CFS seal
      `HQ-889201`, seal hải quan `CN-CUS-118204`, VGM 13.850 kg, SITC Qingdao 2611N, Đã lên tàu — đang chở).
  - Thêm `IMP-261198` (LCL, 86 CTNS / 4,8 CBM) vào `operations[ops-import].shipments` để hiện trong bảng tracking &
    selector phân bổ khi chọn mảng Nhập khẩu.
  - Thêm chuyến mẫu thứ 5 `SITC Qingdao • 2611N` vào `vesselTracking` (LCL consol; HBL `SITC26LCL0712`) để nút
    “Tra cứu tàu” của container LCL có kết quả.
- UI: card **“Phân bổ Container / Seal & Chuyến tàu”** trong màn Chứng từ XNK & Tracking (trước card tra cứu tàu):
  - Selector lô hàng theo mảng vận hành đang chọn (`#allocShipmentSelect`), mặc định ưu tiên lô đã có phân bổ.
  - FCL: meta Booking/B/L/Chuyến tàu đã gán + bảng container (Container, Seal, Tàu/Chuyến, Gate-in, Trạng thái, Thao tác)
    + nút **“Thêm container”**.
  - LCL: meta HBL/MBL-Consol/CFS/Cut-off/Ngày nhận/Booking + bảng HBL ghép (consol) + bảng container ghép/CFS seal
    + nút **“Thêm container ghép”** (form mặc định `CFS seal (bolt)`).
  - Hành động mỗi container: **Tra cứu tàu** (chạy tra cứu vessel/voyage tương ứng), **Sửa**, **Xoá**.
  - Modal thêm/sửa container (`#containerForm`): số container, loại (20'DC/40'DC/40'HC/40'RF/20'RF), số seal, loại seal
    (Shipper/Carrier/CFS/Customs), người gán seal, seal hải quan, VGM (kg), chuyến tàu (chọn từ `vesselTracking`),
    gate-in, trạng thái (Chờ lên tàu/Đã lên tàu/Đã cập cảng/Đã rút hàng).
  - Validate: số container bắt buộc, đúng **ISO 6346** (4 chữ + 6 số + 1 check digit, chữ thứ 4 thuộc U/J/Z, tính check digit),
    seal bắt buộc, VGM nếu có phải là số dương, chống trùng số container trên toàn bộ phân bổ; lỗi hiện tại chỗ trong form.
  - Lưu trong RAM; xoá container khỏi phân bổ; không xoá lô hàng.

### 10.2. Kiểm thử

- [x] Smoke test: 2 bản ghi phân bổ, FCL 2 container + LCL 1 container/3 HBL, định dạng số container, CFS seal cho LCL,
      selector/class và mã nguồn; `vesselTracking` 5 chuyến.
- [x] E2E thêm kịch bản **“container allocation”** → tổng **24/24 PASS**:
  - Mặc định chọn `SHP-261201`, bảng FCL có 2 container đúng số/seal/chuyến; nút “Tra cứu tàu” mở kết quả Maersk Stralsund 461S.
  - Form thêm: số container sai `ABC123` báo lỗi ISO 6346 và modal không đóng; thêm `MSKU9042208` + seal + chuyến + trạng thái → 3 dòng.
  - Trùng số container bị từ chối (“đã được phân bổ”); sửa seal/trạng thái hiển thị mới; xoá quay về 2 dòng.
  - Chuyển mảng Nhập khẩu → card mặc định `IMP-261198` (LCL): 3 dòng HBL consol, 1 container ghép `SITU9042180`/`HQ-889201`,
    có badge “Lô của bạn”, form thêm mặc định `CFS seal (bolt)`, tiêu đề “Thêm container ghép (LCL)”, nút tra cứu ra SITC Qingdao 2611N.
  - Trả lại mảng Xuất khẩu sau kiểm thử.
- [x] Visual QA `--tag brutal` 7 màn × 3 viewport: `issues: none`; ảnh mới `assets/qa/brutal-allocation-1440.png`
      (FCL) và `assets/qa/brutal-allocation-lcl-1440.png` (LCL).
- [x] `brutal-audit.cjs` vẫn **PASS 10/10 states** (CSS mới giữ đúng luật brutalism).
- [x] `e2e-test.cjs` không còn lỗi console; mobile 7 màn không tràn ngang (bảng phân bổ nằm trong `.table-wrap`).

### 10.3. Giới hạn

- [ ] Phân bổ container lưu **RAM** (F5 mất); chưa lưu DB, chưa in phiếu đóng hàng/EIR, chưa sinh file Excel.
- [ ] Chưa tự động lấy sự kiện container từ hãng tàu/AIS; nút “Tra cứu tàu” dùng dữ liệu mẫu như mục 7.
- [ ] Chưa có nghiệp vụ tách/đổi container (roll container, shut out), chưa lịch sử chỉnh sửa (audit log); sửa là ghi đè.
- [ ] LCL mới có 1 consol mẫu; chưa có màn quản lý CFS riêng, chưa nhập HBL ghép từ file consol/packing list.
- [ ] Chưa mã hoá/che thông tin seal, không giới hạn số container/lô, chưa phân quyền ai được sửa seal (quan trọng khi vận hành thật).

## 11. Phase 1.8 — Giao diện Glassmorphism xanh dương nhạt (24/12/2026)

### 11.1. Yêu cầu & triển khai

- Yêu cầu người dùng: chuyển từ Brutalism sang **Glassmorphism, màu chủ đạo xanh dương nhạt** theo skill `glassmorphism` (bản skill lưu tại `references/glassmorphism-SKILL.md`).
- `redesigned/index.html`: bỏ link `brutal.css` (có global reset `border-radius:0` / `background-image:none` / `backdrop-filter:none` → phá glass), thêm `glass.css` nạp sau `theme.css`. Thứ tự: `styles.css` → `theme.css` → `glass.css`. `brutal.css` vẫn giữ trong thư mục để rollback.
- `redesigned/glass.css` (~1.000 dòng) là lớp override toàn bộ component:
  - **Nền**: `linear-gradient(135deg, #1a4f9c 0%, #2a6cc0 38%, #4a8ad6 70%, #6aa3e6 100%)` + 2 blob `radial-gradient` sáng; `background-attachment: fixed`; không nền phẳng.
  - **Card/kính**: `background-color: rgba(255,255,255,0.14)` + lớp highlight trắng mờ + lớp tint xanh đậm `rgba(10,38,82,0.36)` (để chữ trắng đủ contrast trên nền xanh nhạt); `backdrop-filter: blur(20px) saturate(140%)`; viền `1px solid rgba(255,255,255,0.28)`; bo góc `20px`; shadow `0 8px 32px rgba(8,32,76,0.28)` + inner highlight. Panel lồng nhau: glass nhẹ hơn (`rgba(255,255,255,0.09)`, blur 16px, bo 14px).
  - **Chữ**: trắng `#fff`; muted `rgba(255,255,255,0.8)`; subtle `0.62`; không chữ đen thuần; tiêu đề trang trắng 26px/700, không uppercase.
  - **Thành phần**: sidebar, topbar, nút, badge, KPI, bảng, form/input/select/textarea, tab, switch, chart, progress, risk/feed, docs/upload/mailbox, vessel tracking, allocation, debit/audit, carrier drawer, vision/camera, workflow, contacts, modal/drawer/overlay, Copilot, toast, responsive mobile.
  - **Modal / drawer / Copilot**: glass đậm hơn (tint 0.6, blur 24px, bo 24px, viền 0.34); backdrop blur 8px. Chat user bong bóng trắng chữ xanh đậm; AI bong bóng kính.
  - **Toast**: glass đậm (tint 0.58), bo 16px, viền trái màu trạng thái nhạt.
- `redesigned/app.js`: đổi màu SVG OTIF + đường xu hướng drawer + icon inline (`stroke="#0284C7"` / `stroke="#DC2626"` → `currentColor`): nền grid `rgba(255,255,255,0.28)`, area `rgba(255,255,255,0.14)`, thực tế `#ffffff`, dự báo `#a9dcff`, tooltip `rgba(8,30,68,0.82)`. Đồng bộ `.legend-swatch` trong `glass.css`.
- Sửa nhỏ: badge trạng thái trong card phân bổ container hết `undefined` (`statusLabel || stageLabel || "Đang theo dõi"`).

### 11.2. Kiểm thử

- [x] `node --check redesigned/app.js` / `data.js` → OK.
- [x] `node scripts/smoke-test.cjs` → PASS: `index.html` nạp `glass.css` sau `theme.css`, **không** nạp `brutal.css`; token glass (`--glass-bg`, `backdrop-filter: blur(20px)`, viền `rgba(255,255,255,0.28)`, gradient, bo 20px, chữ trắng); `brutal.css` vẫn còn nguyên để rollback; `app.js` không còn `#ffde00`/`#ff4d00`/màu SVG đen.
- [x] `node scripts/glass-audit.cjs` → **PASS 10/10 states** (7 view + modal + drawer + Copilot):
  - body có `linear-gradient`; card có blur ≥15px, nền trắng rgba alpha <1, viền sáng 1px, bo góc ≥12px, shadow mềm (blur > 0, alpha <1);
  - không chữ pure black, không panel đặc diện tích lớn, không viền đen ≥2px;
  - nút/badge bo tròn ≥10px, chữ trắng;
  - độ phủ kính đo bằng lấy mẫu lưới 40×30 điểm: dashboard 59%, docs 59%, audit 47%, carriers 52%, contacts 66%, vision 66%, workflows 63%, modal 71%, drawer 67%, Copilot 55% (ngưỡng audit ≤80%; khuyến nghị skill ≤60% chỉ đạt ở một số màn).
- [x] `node scripts/e2e-test.cjs` → **PASS 24/24** (desktop 1440/1280 + mobile 390; không lỗi console).
- [x] `node scripts/visual-qa.cjs --tag glass` → 7 màn × 3 viewport: `issues: none`, không tràn ngang document.
- [x] `node scripts/qa-states.cjs --tag glass` → 15 ảnh trạng thái `glass-*` (docs-analyzed, doc-intake, vessel-tracking 1440/390, allocation, allocation-lcl, simulation-modal, audit-result, carrier-drawer, workflow-run, copilot, contacts 1440/390, contact-form, mobile-menu); giữ nguyên ảnh `brutal-*`.
- [x] Kiểm tra ảnh thủ công: dashboard/docs/allocation/contacts/modal/drawer/Copilot/mobile-menu — chữ trắng đọc rõ, không còn dấu vết brutal (viền đen dày, vuông góc, nền vàng/cam/đen), không thấy tràn ngang.

### 11.3. Giới hạn / lưu ý

- [ ] Vẫn là **lớp override** (`styles.css` → `theme.css` → `glass.css`), nhiều `!important`; nên gộp stylesheet khi dọn kỹ thuật.
- [ ] `backdrop-filter` phụ thuộc trình duyệt (Chromium/Edge/Safari tốt; Firefox cần bản hỗ trợ đầy đủ); mới test Chromium headless, chưa test Firefox/Safari/Edge thật, chưa test screen reader.
- [ ] Chưa đo contrast tự động từng cặp màu; đã kiểm bằng ảnh chụp + audit màu chữ/không pure black. Nền gradient xanh được giữ độ đậm vừa đủ cho chữ trắng; nếu muốn nhạt hơn cần tăng tint card hoặc kiểm lại contrast.
- [ ] Độ phủ kính một số màn 63–71% (audit ngưỡng ≤80%); nếu muốn siết ≤60% như khuyến nghị skill cần giảm bớt card hoặc tăng khoảng trống.
- [ ] Ảnh `glass-*` là của theme hiện tại; `brutal-*` (34 ảnh) và `after-*` giữ lịch sử; `brutal-audit.cjs` không còn là tiêu chí nghiệm thu.
- [ ] Chưa commit/push; dữ liệu mẫu lệch còn nguyên (xem `TRANG-THAI-BAN-GIAO.md` mục 6).

## 12. Phase 1.9 — Tính cước theo khối lượng/thể tích & soát giấy tờ đặc biệt (24/12/2026)

### 12.1. Yêu cầu & triển khai

- Yêu cầu người dùng: (1) nếu khách đưa packing list hoặc tự nhập khối lượng + D×R×C hoặc thể tích; nếu khách chưa tính thể tích thì nhập D×R×C để tự ra thể tích, so sánh khối lượng với thể tích, bên nào lớn hơn thì tính giá theo bên đó; (2) nếu hàng cần kiểm dịch, kiểm định hoặc giấy phép đặc biệt thì cảnh báo còn thiếu giấy tờ.
- Vị trí: màn **Chứng từ XNK & Tracking**, 2 card mới dạng grid 2 cột (glass), đặt sau 2 card upload/hộp thư và trước card phân bổ container.
- **`DATA.cargoCalcOptions`** — 4 chế độ quy đổi: `sea` (LCL, 1 CBM = 1.000 kg), `air` (6.000 cm³/kg ≈ 166,67 kg/CBM), `road` (1 CBM = 333 kg), `express` (5.000 cm³/kg = 200 kg/CBM); đơn giá mặc định 120.000 VNĐ/kg và 1.850.000 VNĐ/CBM (sửa được); **`DATA.cargoCalcSample`** = 225 kiện, 7.420 kg, 58,40 CBM, D×R×C 60×40×30 cm.
- **Card `#cargoCalcCard`**:
  - Chọn phương thức quy đổi; chọn cách nhập thể tích: **Khách đã có thể tích (CBM)** (hiện ô `#calcCbm`) hoặc **Nhập D×R×C (cm/kiện)** (hiện 3 ô `#calcDimL/W/H`, ẩn ô CBM) → tự tính `D×R×C×số kiện / 1.000.000` CBM.
  - Input khối lượng thực (`#calcGross`), số kiện (`#calcCartons`), đơn giá/kg (`#calcRateKg`), đơn giá/CBM (`#calcRateCbm`); mọi thay đổi cập nhật kết quả ngay (không cần bấm nút).
  - Nút `#btnParsePackingList` (“Lấy số liệu từ Packing List”) đọc `#docRawInput` và bóc `Total Cartons` / `Gross Weight` / `Volume/Measurement CBM` / `D×R×C cm`; nếu có CBM thì chọn chế độ CBM, nếu chỉ có D×R×C thì chuyển chế độ D×R×C; không tìm thấy → toast hướng dẫn nhập tay.
  - Nút `#btnSampleCalc` (“Điền số mẫu”) khôi phục mẫu SHP-261204.
  - Tính: `trọng lượng thể tích = CBM × kgPerCbm`; so sánh với khối lượng thực; **nếu thể tích quy đổi lớn hơn → `CBM × đơn giá/CBM`**; ngược lại → `khối lượng thực × đơn giá/kg`; hiển thị tổng kiện, tổng CBM, khối lượng thực, trọng lượng thể tích, trọng lượng tính cước, cước ước tính; badge cơ sở tính cước; kết quả `#calcResult`.
- **`DATA.cargoProfiles`** — 13 nhóm hàng (động vật sống; động vật & sản phẩm động vật; gỗ & sản phẩm gỗ; thực vật/nông sản tươi; thực phẩm chế biến; thiết bị y tế; thuốc & dược phẩm; hóa chất; dệt may; điện tử/thiết bị điện; đồ chơi trẻ em; sắt thép/kim loại; hàng thường), mỗi nhóm có `label`, `keywords`, `required` (danh sách khóa giấy tờ) và `note` cảnh báo. **`DATA.complianceDocTypes`** — 17 loại giấy tờ: invoice, packing, bl, co, test, phyto, fumigation, veterinary, cites, atp, permit, gmp, cfs, msds, conformity, inspection, quality kèm `hints` để dò.
- **Card `#complianceCard`**:
  - Chọn nhóm hàng `#complianceCargoSelect`: **“Tự nhận diện từ mô tả hàng / chứng từ”** hoặc chọn tay 1 trong 13 nhóm. Tự nhận diện = dò `keywords` (không phân biệt hoa/thường) trong nội dung chứng từ hiện tại (`#docRawInput`/scenario) + tên tệp đã tải lên; không khớp → “Hàng thường”.
  - Tự dò giấy tờ đã có (`detectComplianceDocs`) theo `hints` trên nội dung chứng từ + tên tệp đã tải lên/hộp thư; giấy tờ có sẵn hiện badge “Có trong chứng từ/tệp” và checkbox bị khóa.
  - Giấy tờ còn thiếu hiện hàng `.compliance-item.is-missing` (viền trái đỏ) + badge “Còn thiếu”; banner “Cần bổ sung N giấy tờ cho nhóm …” + danh sách ưu tiên bổ sung; tick tay checkbox (không bị khóa) → `state.complianceChecked`, badge “Đã đánh dấu”, số giấy tờ còn thiếu giảm; đủ → banner xanh “Đã đủ giấy tờ theo nhóm …”.
  - Kết quả `#complianceResult` cập nhật ngay khi đổi nhóm hàng / tick tay; khi upload/xoá tệp (render lại view) tự dò lại theo tệp mới.
- CSS glass mới: `.calc-form`, `.form-row-3`, `.calc-result`, `.compliance-result`, `.compliance-banner`, `.compliance-item`, `.compliance-item-label`; `.calc-result`/`.compliance-result` được thêm vào nhóm glass tier 2 và vào `glass-audit.cjs`.
- Ảnh trạng thái mới: `glass-cargo-calc-1440.png` (qa-states bước 1f: chọn scenario Invoice/Packing/BL → bấm “Lấy số liệu từ Packing List” → chụp toàn trang).

### 12.2. Kiểm thử

- [x] `node --check redesigned/app.js` / `data.js` → OK.
- [x] `node scripts/smoke-test.cjs` → PASS; thêm kiểm tra: 4 modes quy đổi (`sea` 1 CBM = 1000 kg, `air` ≈ 167 kg/CBM), `cargoCalcSample`, 13 profiles + 17 doc types, mọi `required` tham chiếu doc key hợp lệ, nhóm gỗ cần phyto + fumigation, nhóm y tế cần permit, nhóm hóa chất cần MSDS, code/class Phase 1.9.
- [x] `node scripts/e2e-test.cjs` → **PASS 26/26**, thêm 2 kịch bản:
  - **cargo weight**: chọn scenario Invoice/Packing/BL, bấm “Lấy số liệu từ Packing List” → `#calcGross=7420`, `#calcCartons=225`, `#calcCbm=58.4`, kết quả “Tính cước theo thể tích quy đổi”, 58,40 CBM, 58.400,00 kg, 108.040.000 VNĐ; đổi sang D×R×C 60×40×30 cm × 225 kiện → 16,20 CBM, 16.200,00 kg, vẫn tính theo thể tích; nâng khối lượng thực lên 20.000 kg → “Tính cước theo khối lượng thực”, 20.000,00 kg, 2.400.000.000 VNĐ; bấm “Điền số mẫu” trả lại 58.4 CBM.
  - **compliance**: scenario mẫu (Men's Cotton Jackets) → tự nhận diện “Dệt may”, còn thiếu 2 giấy tờ (C/O + phiếu kiểm nghiệm), invoice tự động bị khóa; chọn “Gỗ & sản phẩm gỗ” → cảnh báo thiếu kiểm dịch thực vật + hun trùng, còn thiếu 3 (C/O + phyto + fumigation); tick tay C/O → còn thiếu 2, badge “Đã đánh dấu”; chọn “Thiết bị y tế” → cảnh báo thiếu giấy phép nhập khẩu; trả về auto.
- [x] `node scripts/glass-audit.cjs` → **PASS 10/10 states** (docs view tăng lên 21 phần tử kính; `.calc-result`/`.compliance-result` đạt chuẩn glass); coverage docs 59% (không đổi).
- [x] `node scripts/visual-qa.cjs --tag glass` → 7 màn × 3 viewport, `issues: none`, không tràn ngang (docs 390 có 2 card mới xếp dọc, `.form-row-3` về 1 cột).
- [x] `node scripts/qa-states.cjs --tag glass` → 16 ảnh trạng thái, thêm `glass-cargo-calc-1440.png`; tổng 35 ảnh `glass-*` unique.
- [x] Kiểm tra ảnh `glass-cargo-calc-1440.png`: 2 card hiển thị đúng cột, kết quả tính cước đọc rõ, banner cảnh báo Dệt may thiếu 2 giấy tờ (C/O + phiếu kiểm nghiệm) rõ ràng, các giấy tờ đã có màu xanh; không tràn ngang.

### 12.3. Giới hạn / lưu ý

- [ ] Đây là **quy tắc mô phỏng**: đơn giá mặc định, hệ số quy đổi, nhóm hàng và danh mục giấy tờ là dữ liệu mẫu — không phải biểu giá hay tư vấn hải quan thật. Người dùng phải tự nhập đơn giá và đối chiếu quy định nước nhập.
- [ ] Chưa có bảng mã HS đầy đủ → tự nhận diện nhóm hàng dựa trên từ khóa; có thể nhận nhầm hoặc bỏ sót (có thể chọn tay nhóm hàng để khắc phục).
- [ ] Parser Packing List dùng regex cho các nhãn phổ biến (`Total Cartons`, `Gross Weight`, `Volume/Measurement`, `D×R×C cm`); packing list dạng bảng PDF/scan hoặc bố cục lạ có thể không bóc được → nhập tay; chưa có OCR thật.
- [ ] Tự dò giấy tờ dựa trên từ khóa trong nội dung chứng từ + tên tệp đã tải lên; không đọc nội dung PDF/scan thật; có thể false positive; checkbox tick tay giúp bổ sung.
- [ ] Số liệu nhập, nhóm hàng đang chọn, checkbox tick tay chỉ lưu RAM; F5 về mặc định.
- [ ] Chưa có lưu lịch sử tính cước/phiếu yêu cầu bổ sung chứng từ, chưa nối vào Debit Note hay workflow tự động; chưa có biểu giá theo tuyến/phương thức.

## 13. Phase 1.10 — Cảnh báo cut-off CFS / SI (24/12/2026)

### 13.1. Yêu cầu & triển khai

- Yêu cầu người dùng: “Nếu lô hàng đó chưa cập nhật hàng hoá hoặc chứng từ theo như CFS, SI cutoff thì cảnh báo.”
- Vị trí: màn **Chứng từ XNK & Tracking**, card `#cutOffCard` — **“Cảnh báo cut-off CFS / SI — hàng hoá & chứng từ”**, đặt sau 2 card tính cước/soát giấy tờ và trước card phân bổ container. Bảng lọc theo mảng vận hành đang chọn (`#opsSelect`).
- **Dữ liệu mới trong `data.js`:** `cutOffDemoNow = "10/12/2026 10:30"` (mốc giờ mô phỏng, không phụ thuộc giờ máy) + `cutOffDeadlines` 5 lô:
  | id | Lô | Mảng | CFS cut-off | SI cut-off | Chứng từ ban đầu | Ghi chú |
  |---|---|---|---|---|---|---|
  | cut-01 | SHP-261201 | export | 10/12/2026 12:00 | 10/12/2026 16:00 | chưa | Thiếu C/O, phiếu kiểm nghiệm |
  | cut-02 | SHP-261204 | export | 10/12/2026 12:00 | 10/12/2026 16:00 | chưa | Sai Gross Weight/HS Code; thiếu C/O, kiểm nghiệm |
  | cut-03 | SHP-261211 | export | 15/12/2026 12:00 | 15/12/2026 16:00 | đã | — |
  | cut-04 | IMP-261198 | import | 28/11/2026 12:00 | 27/11/2026 17:00 | đã | — |
  | cut-05 | IMP-261202 | import | 02/12/2026 12:00 | 01/12/2026 16:00 | đã | — |
- **Quy tắc xác định:**
  - **Hàng hoá:** đã cập nhật nếu `state.containerAllocations` có phân bổ cho lô với `containers.length > 0` **hoặc** người dùng bấm “Ghi nhận hàng hoá” (`state.cutOffCargoMarked`). Vì vậy SHP-261201 & IMP-261198 tự động “Đã cập nhật” (có phân bổ mẫu); SHP-261204, SHP-261211, IMP-261202 “Chưa cập nhật”.
  - **Chứng từ:** theo `state.cutOffDocsMarked`, khởi tạo từ `docsUpdated` trong data (SHP-261211, IMP-261198, IMP-261202 đã có; SHP-261201, SHP-261204 chưa) hoặc khi bấm “Ghi nhận chứng từ”.
  - **Thời gian:** so sánh mốc giờ mô phỏng với từng hạn (parse `dd/mm/yyyy hh:mm`); hiển thị “Còn X giờ Y phút” / “Còn X ngày Y giờ” hoặc “Đã qua cut-off …”.
- **Cảnh báo:**
  - Thiếu hàng hoá: nếu đã quá CFS cut-off → đỏ “Quá hạn CFS cut-off …: chưa cập nhật hàng hoá”; còn ≤24 giờ → vàng “Sắp đến CFS cut-off …: chưa cập nhật hàng hoá”; còn xa → vàng “Chưa cập nhật hàng hoá (hạn CFS …)”.
  - Thiếu chứng từ: tương tự theo SI cut-off, kèm ghi chú thiếu gì (“Thiếu C/O, phiếu kiểm nghiệm”…). Quá hạn → đỏ; ≤24 giờ → vàng “Sắp đến SI cut-off …: chưa cập nhật chứng từ (…)”; còn xa → vàng.
  - Dòng có cảnh báo đỏ dùng `row-bad` (nền đỏ nhạt), vàng dùng `row-warn` (nền vàng nhạt); dòng đủ dùng chữ “Đã cập nhật trước cut-off.”
  - Badge đầu card `#cutOffBadge`: “N cảnh báo” (vàng) hoặc “Không có cảnh báo” (xanh); trong bảng có dòng tổng “N lô cần xử lý” + mốc giờ mô phỏng + tên mảng.
  - Nút trong cột Thao tác: **“Ghi nhận hàng hoá”** / **“Ghi nhận chứng từ”** (chỉ hiện khi còn thiếu) → cập nhật state, render lại `#cutOffBody` + badge, toast xác nhận (lưu RAM, mô phỏng).
- **CSS glass mới:** `.cutoff-summary`, `.cutoff-table` (min-width 1000px trong `.table-wrap`, cuộn ngang trên mobile), `.cutoff-alerts` (min-width 240px), `.cutoff-alert.is-warning/.is-danger`, `.cutoff-btn` (white-space nowrap).
- **Trạng thái mặc định khi mở trang (mốc 10/12/2026 10:30):**
  - Xuất khẩu: SHP-261201 — hàng hoá đã cập nhật, chứng từ thiếu → “Sắp đến SI cut-off 10/12/2026 16:00: chưa cập nhật chứng từ (Thiếu C/O, phiếu kiểm nghiệm)”. SHP-261204 — thiếu cả hai → cảnh báo CFS + SI. SHP-261211 — chứng từ OK, hàng hoá thiếu → “Chưa cập nhật hàng hoá (hạn CFS 15/12/2026 12:00)” (còn 5 ngày 1 giờ). Tổng **3 cảnh báo**.
  - Nhập khẩu: IMP-261198 — đủ → “Đã cập nhật trước cut-off.”; IMP-261202 — thiếu hàng hoá, đã qua hạn → “Quá hạn CFS cut-off 02/12/2026 12:00: chưa cập nhật hàng hoá”. Tổng **1 cảnh báo**.

### 13.2. Kiểm thử

- [x] `node --check redesigned/app.js` / `data.js` → OK.
- [x] `node scripts/smoke-test.cjs` → PASS; thêm kiểm tra: `cutOffDemoNow`, 5 `cutOffDeadlines` đủ `id/opsId/cfsCutoff/siCutoff`, đủ 5 mã lô, code (`renderCutOffCard`, `renderCutOffBody`, `computeCutOffRows`, `parseVnDateTime`, `refreshCutOffUI`, `cutOffBody`, `cutOffBadge`, `data-cutoff-action`, `cutOffCargoMarked`, `cutOffDocsMarked`), class glass (`.cutoff-table`, `.cutoff-alert`, `.cutoff-summary`).
- [x] `node scripts/e2e-test.cjs` → **PASS 27/27**, thêm kịch bản **cut-off alerts**:
  - ops-export: 3 dòng (SHP-261201/204/211); text có “CFS cut-off”, “SI cut-off”, “Sắp đến SI cut-off”, “chưa cập nhật chứng từ”, “Sắp đến CFS cut-off”, “chưa cập nhật hàng hoá”;
  - SHP-261201: có cả badge “Đã cập nhật” (hàng hoá) và “Chưa cập nhật” (chứng từ); bấm “Ghi nhận chứng từ” → dòng chuyển “Đã cập nhật trước cut-off.”, không còn “Chưa cập nhật”;
  - bấm “Ghi nhận hàng hoá” cho SHP-261204 & SHP-261211 → SHP-261211 dòng OK; SHP-261204 vẫn cảnh báo chứng từ;
  - chuyển ops-import → IMP-261202 có “Quá hạn”, IMP-261198 “Đã cập nhật trước cut-off.”; trả lại ops-export.
- [x] `node scripts/glass-audit.cjs` → **PASS 10/10 states** (docs vẫn sạch; card cut-off là `.card` glass, bảng/badge đạt).
- [x] `node scripts/visual-qa.cjs --tag glass` → 7 màn × 3 viewport, `issues: none`, không tràn ngang (bảng cut-off cuộn ngang trong `.table-wrap` trên mobile).
- [x] `node scripts/qa-states.cjs --tag glass` → 16 ảnh trạng thái; ảnh `glass-cargo-calc-1440.png` (full page) đã chụp lại và có card cut-off; tổng 35 ảnh `glass-*` unique.
- [x] Kiểm tra ảnh: card cut-off hiển thị 3 dòng xuất khẩu, đỏ “Sắp đến … cut-off”, nút “Ghi nhận chứng từ” / “Ghi nhận hàng hoá”, badge “3 cảnh báo”, không tràn ngang.

### 13.3. Giới hạn / lưu ý

- [ ] Mốc giờ là **mốc mô phỏng cố định** `10/12/2026 10:30` trong `DATA.cutOffDemoNow`, không phải giờ hệ thống thật; muốn dùng giờ thật phải đổi sang thời điểm hiện tại theo đúng định dạng `dd/mm/yyyy hh:mm`.
- [ ] “Hàng hoá đã cập nhật” đang suy từ phân bổ container hoặc nút ghi nhận tay — chưa đọc từ trường hàng hoá/HS/trọng lượng thật của lô; “chứng từ đã cập nhật” theo cờ dữ liệu mẫu + ghi nhận tay, chưa tự suy từ chứng từ thật của từng lô.
- [ ] Chỉ có 5 lô mẫu được theo dõi cut-off; chưa có nhập mốc cut-off trên UI, chưa có thông báo đẩy/email nhắc việc, chưa lưu lịch sử cảnh báo.
- [ ] Trạng thái ghi nhận lưu RAM, F5 về mặc định (SHP-261201/204 lại cảnh báo chứng từ, SHP-261204/211/IMP-261202 lại chưa cập nhật hàng hoá).
- [ ] Bảng cut-off rộng (min-width 1000px) nên trên mobile phải cuộn ngang trong card — đúng thiết kế hiện tại.

## 14. Rà soát contrast chữ trên nền (24/12/2026)

### 14.1. Câu hỏi & phương pháp đo

- Người dùng hỏi: “Cái màu chữ có bị chìm so với màu nền không?”
- Thêm `scripts/contrast-audit.cjs` (không phụ thuộc npm): Chromium headless render 7 màn → chụp toàn trang PNG → dùng `<canvas>` trong trang lấy mẫu màu nền thật ở vùng của phần tử cha gần nhất có nền (surface) → composite màu chữ CSS (kể cả alpha) lên nền → tính tỉ lệ tương phản WCAG `(L1+0.05)/(L2+0.05)`. Ngưỡng AA: 4.5:1 cho chữ thường, 3:1 cho chữ lớn. Lưu ý: đây là phép đo xấp xỉ (mẫu lưới, không phải từng pixel glyph; không thay thế kiểm thủ công/screen reader).

### 14.2. Kết quả trước khi sửa (phát hiện chữ bị chìm)

- Nút primary (chữ trắng trên kính trắng mờ): **~2.1–2.4:1** (ví dụ “Chạy mô phỏng” 2.36:1, “Thêm liên hệ” 2.13:1, “Quét lại ảnh POD…” 2.43:1).
- Tab-pill lọc trạng thái: **~2.2–2.6:1** (“Tất cả (7)” 2.16:1, “Cảnh báo (2)” 2.22:1…).
- Header bảng `th`: **~2.7–2.9:1**; nhãn nhóm sidebar (`nav-section-label`, alpha 0.55): **~2.85:1**; mũi tên workflow (alpha 0.5): **~2.4:1**.
- Chữ phụ 10–11.5px (`cell-sub`, `kpi-meta`, `vessel-meta-label`, `mail-time`… alpha 0.62–0.8): **~2.7–3.8:1**.
- Kết luận: có, một số chữ phụ/nút/tab bị chìm nhẹ trên vùng kính sáng; chữ chính (tiêu đề, số liệu, nội dung bảng) vẫn đọc được.

### 14.3. Đã chỉnh (trong `glass.css`, `app.js`)

- Nền gradient giữ tông xanh dương nhạt, tối nhẹ điểm cuối: `#1a4f9c → #2a6cc0 → #4384d2 (70%) → #4f8bd8`.
- Tăng lớp tint kính: `--glass-tint 0.36 → 0.54`; sidebar `0.32 → 0.44`; topbar `0.3 → 0.42`; active nav thêm tint `0.3` + giảm trắng xuống 0.14.
- Nút: `.btn` dark tint `0.22 → 0.52`; `.btn-primary` dark tint `0.2 → 0.64`; `.btn-outline` `0.16 → 0.42`; `.btn-soft-danger` `0.12 → 0.42`; `.btn-dark` tối hơn; hover giảm độ trắng.
- Tab-pill & bảng: `.tab-pills` thêm dark tint `0.5`; `.tab-pill.active` dark tint `0.42`; `th` dark tint `0.5`, chữ `0.95`.
- Badge: `.badge` dark tint `0.12 → 0.34`; `.nav-badge` thêm tint `0.32`; `.contact-tag`, `.score-pill`, `.mail-attachment`, `.doc-input-sender` tối hơn; `.copilot-fab` dark tint `0.4 → 0.62`.
- Chữ: nâng alpha toàn bộ khai báo `color: rgba(255,255,255,…)` thấp (87 chỗ) lên 0.80–0.98; `--text-muted 0.8 → 0.9`; `--text-subtle 0.62 → 0.8`; `cell-sub`/`cell-sub-11` → 0.98; `vessel-meta-label` → 0.98; `text-muted`/`text-faint` → 0.93; chữ `text-danger`/`is-low` sáng hơn (`#ffe8e8`); chart SVG labels `rgba(255,255,255,0.72) → 0.9`; `.cutoff-alert` cảnh báo/nguy hiểm sáng hơn.
- Giữ nguyên bố cục, 7 màn, logic; ảnh `glass-*` đã chụp lại.

### 14.4. Kết quả sau khi sửa (đo lại — cập nhật sau Phase 1.12, 24/12/2026)

| Màn | Số phần tử chữ | Dưới 3:1 | Dưới AA (4.5:1) | Thấp nhất |
|---|---|---|---|---|
| dashboard | 194 | **0** | 1 | 4.40:1 |
| shipments | 225 | **0** | 13 (nhãn 11–12px trong bảng) | 4.03:1 |
| docs | 313 | **0** | 18 (4.36–4.49, nhãn 10–11px) | 4.36:1 |
| audit | 97 | **0** | 1 | 4.40:1 |
| carriers | 158 | **0** | 1 | 4.40:1 |
| contacts | 266 | **0** | 1 | 4.40:1 |
| vision | 112 | **0** | 1 | 4.40:1 |
| workflows | 178 | **0** | 2 | 4.40:1 |
| **Tổng** | **1.543** | **0** | **38** (đều ≥4.03:1) | — |

- [x] `node scripts/smoke-test.cjs` PASS; `node scripts/glass-audit.cjs` **11/11**; `node scripts/e2e-test.cjs` **33/33**; `node scripts/visual-qa.cjs --tag glass` `issues: none`; `node scripts/qa-states.cjs --tag glass` 19 ảnh trạng thái (40 ảnh `glass-*`).
- [x] Kiểm tra ảnh `glass-dashboard-1440.png`, `glass-cargo-calc-1440.png` sau chỉnh: chữ trắng rõ hơn, nút primary/tab/tiêu đề bảng không còn bị chìm; nền kính xanh đậm hơn nhẹ, vẫn giữ tông xanh dương nhạt ở nền/blob.

### 14.5. Lưu ý / còn lại

- [ ] Phép đo contrast là xấp xỉ theo vùng nền mẫu; chưa đo từng glyph/anti-alias, chưa test screen reader, chưa audit contrast trên Firefox/Safari thật.
- [ ] 22 nhãn nhỏ còn 4.09–4.49:1 (sát dưới ngưỡng AA 4.5): chủ yếu nhãn 10–11px trong bảng docs và 4 số tiền màu đỏ nhạt ở vision. Nếu muốn tuyệt đối AA, có thể tăng thêm `--glass-tint` (0.54 → 0.58) hoặc dùng chữ trắng hoàn toàn cho các nhãn này.
- [ ] Nền kính đã đậm hơn trước một chút (tint 0.36 → 0.54) để đổi lấy contrast; nếu muốn nền nhạt/trong hơn, phải chấp nhận chữ phụ thấp hơn hoặc dùng chữ đậm màu tối trên card sáng.

## 15. Phase 1.11 — Nghiệp vụ lõi: màn “Lô hàng & Booking” (24/12/2026)

### 15.1. Yêu cầu & triển khai

- Yêu cầu người dùng: “Bổ sung nghiệp vụ lõi” (sau khi xem danh sách chức năng hiện có) — tạo/sửa/xoá lô hàng, booking, báo giá, tờ khai hải quan, hóa đơn/thanh toán, phân công công việc & luồng duyệt.
- Thêm **màn thứ 8** vào sidebar: nút `.nav-item[data-view="shipments"]` nhãn “Lô hàng & Booking”, badge `#navShipmentCount` (đếm tổng hồ sơ, ban đầu 5).
- **Dữ liệu mới (`data.js`):**
  - `shipmentStages` — 8 chặng: `new` (Mới tạo) → `booking` (Booking) → `docs` (Chuẩn bị chứng từ) → `customs` (Hải quan) → `transit` (Đang vận chuyển) → `delivered` (Đã giao hàng) → `billed` (Đã xuất hóa đơn) → `closed` (Đã đóng lô).
  - `coreShipments` — 5 hồ sơ mẫu:
    | Lô | Khách | Chặng | Booking | Báo giá | Tờ khai | Hóa đơn | Ghi chú |
    |---|---|---|---|---|---|---|---|
    | SHP-261201 | Điện tử VinaTech Bắc Ninh | transit | confirmed (Maersk, MAEU-BKG-8821401, Maersk Stralsund 461S, 2×40'HC) | accepted, 4 dòng, 101.500.000 VNĐ | cleared, 306123456789 | INV-2612-001, 101.500.000, chưa thu | 1 duyệt đã xong, 1/3 task xong |
    | SHP-261204 | Dệt may Phương Đông | docs | confirmed (COSCO, COSU-BKG-639182, COSCO Aries 058W, 4×40'HC) | accepted, 4 dòng, 225.500.000 VNĐ | draft | chưa phát hành (dự kiến 225.500.000) | 1 yêu cầu duyệt tờ khai đang chờ, 1/3 task |
    | SHP-261211 | An Cường Pro | booking | requested (CMA CGM, CMA-BKG-261211) | sent, 4 dòng, 237.500.000 VNĐ | draft | chưa phát hành | 1 yêu cầu duyệt báo giá đang chờ, 1/2 task |
    | IMP-261198 | Dệt may Sông Hồng | closed | confirmed (SITC, SITC-BKG-261198, SITC Qingdao 2611N, 1 container consol) | accepted, 4 dòng, 23.920.000 VNĐ | cleared, 306198765432 | INV-2611-018, 23.920.000, đã thu đủ + 1 payment | mẫu lô đã đóng |
    | IMP-261205 | An Phát Logistics | customs | confirmed (Maersk, MAEU-BKG-261205, Maersk Stralsund 461S, 2×40'HC) | accepted, 3 dòng, 67.100.000 VNĐ | submitted, 306888888888 | chưa phát hành (dự kiến 67.100.000) | 1 yêu cầu duyệt “Khác” đang chờ, 1/2 task |
- **Màn danh sách (`renderShipments`):**
  - 4 KPI: Tổng lô hàng, Đang xử lý (chưa `closed`), Yêu cầu chờ duyệt (tổng approval `pending`), Công nợ phải thu (tổng `amount - paidAmount` của hóa đơn đã phát hành chưa thu đủ).
  - Thanh công cụ: ô tìm kiếm `#shipSearchInput` (mã, khách, tuyến, mode, dịch vụ, owner, hàng, HS, số booking, hãng tàu), lọc `#shipStageFilter` theo 8 chặng; nút `#btnAddShipment` “+ Thêm lô hàng”.
  - Bảng `.ship-core-table` (min-width 1080px trong `.table-wrap`, cuộn ngang mobile) gồm 7 cột: Lô hàng/Khách; Tuyến/Phương thức; Chặng hiện tại (badge + x/y chặng + “Hoàn tất” nếu closed); Booking · Báo giá (badge + tổng VNĐ); Hải quan · Hóa đơn (badge + paid/total); Công việc (x/y việc + badge chờ duyệt); Thao tác (Mở hồ sơ / Sửa / Xoá). Dòng đang chọn có `ship-row-selected`.
  - `renderShipmentTable()` hiển thị `.upload-empty` khi không khớp bộ lọc.
- **CRUD lô hàng (`openShipmentForm`, `saveCoreShipmentForm`, `deleteCoreShipment`):**
  - Form modal `#shipmentForm` gồm: mảng vận hành `#sfOps`, dịch vụ `#sfService`, khách hàng `#sfCustomer`*, tuyến `#sfRoute`*, phương thức `#sfMode`, Incoterm `#sfIncoterm`, người phụ trách `#sfOwner` (datalist), ETD `#sfEtd`*/ETA `#sfEta`* (dd/mm/yyyy), HS `#sfHs`, hàng hoá `#sfCargo`, số kiện `#sfCartons`, gross `#sfGross`, CBM `#sfCbm`, ghi chú `#sfNote`; lỗi `#sfError`.
  - Validate: khách & tuyến bắt buộc; ETD/ETA đúng `dd/mm/yyyy`; số kiện/kg/CBM ≥ 0; mảng vận hành hợp lệ.
  - Tạo mới: mã tự sinh `newCoreShipmentCode()` — `SHP-`/`IMP-`/`DOM-` + số tăng dần từ `state.nextShipmentId` (bắt đầu 261231), bỏ qua mã đã tồn tại; khởi tạo sẵn booking/quote/customs/invoice rỗng, tasks/approvals rỗng, stage `new`; thêm dòng tóm tắt vào `DATA.shipments` (queue Dashboard); chọn lô mới & tab Tổng quan; toast + cập nhật badge.
  - Sửa: giữ nguyên id & sub-records, cập nhật trường cơ bản + `updatedAt`, đồng bộ dòng queue `DATA.shipments` nếu có.
  - Xoá: xoá khỏi `state.coreShipments` và dòng `DATA.shipments` trùng id; nếu lô đang chọn bị xoá → chọn lô đầu tiên còn lại (hoặc bỏ chọn); cập nhật badge + toast.
- **Hồ sơ chi tiết (`renderShipmentDetail`, `renderShipTab`):** stepper 8 chặng (đã qua/đang ở), 6 tab `.ship-tab[data-ship-tab]`:
  1. `overview` — `.ship-meta-grid` (khách, tuyến, phương thức/dịch vụ, Incoterm, ETD/ETA, owner, hàng/HS, kiện/kg/CBM, cập nhật) + `.ship-summary-list` (Booking/Báo giá/Tờ khai/Hóa đơn/Công việc & duyệt) + ghi chú lô + hướng dẫn quy trình.
  2. `booking` — `#bkStatus`, `#bkCarrier`, `#bkNo`, `#bkVessel`, `#bkVoyage`, `#bkEtd`, `#bkEta`, `#bkSiCutoff`, `#bkCfsCutoff`, danh sách container `.bk-container-row` (thêm `#btnAddBkContainer`, xoá `.bk-container-del`), `#bkNote`; lưu `#btnSaveBooking` → cập nhật `ship.booking`.
  3. `quote` — `#qtNo`, `#qtStatus`, `#qtValidUntil`, `#qtNote`; bảng `.quote-items-table` mỗi dòng `.quote-item-row` có input `data-qi-field="desc|qty|unit|unitPrice"`, nút xoá `.quote-del-btn`, tổng `.quote-total-row`; thêm dòng `#btnAddQuoteItem`, lưu `#btnSaveQuote` (tính lại items & tổng từ DOM); `quoteTotal()` = Σ qty × unitPrice.
  4. `customs` — `#csDeclNo`, `#csType`, `#csOffice`, `#csStatus`, `#csSubmittedAt`, `#csClearedAt`, `#csNote`; lưu `#btnSaveCustoms`.
  5. `invoice` — `#ivNo`, `#ivIssuedAt`, `#ivDueDate`, `#ivAmount`, `#ivNote`; trạng thái tự suy `coreInvoiceState()` (draft/unpaid/partial/paid); bảng `.pay-table` lịch sử `.pay-del-btn`; form thanh toán `#payDate`, `#payAmount`, `#payMethod`, `#payRef`, nút `#btnAddPayment` và `#btnPayFull` (“Thu đủ” = remaining); `paidAmount` luôn tính lại từ mảng `payments`.
  6. `tasks` — danh sách `.ship-task` (checkbox `.ship-task-toggle`, nút xoá `.ship-task-del`), form thêm `#newTaskTitle`, `#newTaskAssignee` (datalist `#shipAssigneeList`), `#newTaskDue`, nút `#btnAddTask`; danh sách `.ship-approval` kèm badge trạng thái, nút `.ship-approval-btn[data-decision="approved|rejected"]`; form `#newApprovalType`, `#newApprovalTitle`, nút `#btnAddApproval`. Duyệt/Từ chối cập nhật `ap.status`, `decidedBy = "Điều phối viên"`, `decidedAt = 10/12/2026` và tự đổi `quote.status` (accepted/rejected) hoặc `customs.status` (submitted/draft, set submittedAt) khi target tương ứng.
- **Chuyển chặng (`tryAdvanceCoreShipment`):**
  - `booking → docs`: booking.status === "confirmed"; `docs → customs`: customs.declarationNo khác rỗng; `customs → transit`: customs.status === "cleared"; `delivered → billed`: invoiceNo & amount > 0; `billed → closed`: paidAmount >= amount (amount > 0). Các bước còn lại không điều kiện.
  - Khi thiếu điều kiện: không đổi stage, toast “Chưa thể chuyển sang “<chặng>”: <lý do>.”; nút “Lùi chặng” luôn cho lùi (nếu > chặng đầu); nút bị disable ở chặng đầu/cuối.
- **CSS glass mới:** `.ship-core-table` (min-width 1080px), `.ship-row-selected > td`, `.ship-detail`, `.ship-stepper/.ship-step(.is-done/.is-current)/.ship-step-dot`, `.ship-tabs`, `.ship-meta-grid`, `.ship-summary-list/.ship-summary-row`, `.ship-section-title`, `.bk-container-row`, `.quote-items-table` (min-width 760px, input gọn), `.pay-table`, `.quote-total-row`, `.ship-task-list/.ship-task/.ship-task-body/.ship-task-title`, `.ship-approval-list/.ship-approval`, `.ship-inline-add`; dùng lại `.form-row-2/3`, `.table-wrap`, `.card`, `.btn`, `.badge`, `.upload-empty`, `.form-input`.
- **Scripts cập nhật:** `visual-qa.cjs` VIEWS thêm `shipments`; `glass-audit.cjs` VIEWS thêm `shipments` (11 states); `contrast-audit.cjs` VIEWS thêm `shipments`; `qa-states.cjs` thêm bước 1g chụp `glass-shipments-1440.png`; `smoke-test.cjs` thêm kiểm tra Phase 1.11; `e2e-test.cjs` nâng lên 8 nav item / 8 view + 3 kịch bản mới (30 check).

### 15.2. Kiểm thử

- [x] `node --check redesigned/app.js` / `data.js` → OK.
- [x] `node scripts/smoke-test.cjs` → PASS: 8 `shipmentStages` đúng thứ tự; 5 `coreShipments` đủ trường cơ bản + booking/quote(items)/customs/invoice/tasks/approvals + stage hợp lệ; IMP-261198 là mẫu closed + đã thu đủ; SHP-261204 có approval pending; `index.html` có `data-view="shipments"` + `#navShipmentCount`; code/class Phase 1.11 hiện diện.
- [x] `node scripts/e2e-test.cjs` → **PASS 30/30**; 3 kịch bản mới:
  - **core shipments CRUD**: 5 dòng ban đầu, badge 5; tìm “hamburg” → 1 dòng SHP-261204; lọc chặng “booking” → 1 dòng SHP-261211; thêm lô trống → lỗi “khách hàng”, modal còn mở; điền hợp lệ → tạo `SHP-261231`, badge 6, chi tiết chọn lô mới, chặng “Mới tạo”; sửa tên khách → cập nhật chi tiết; xoá → còn 5 dòng, badge 5.
  - **sub-records**: mở SHP-261204; booking lưu ghi chú; báo giá ban đầu tổng 225.500.000 VNĐ → thêm dòng “Phí test” 1.000.000 → 226.500.000 VNĐ → xoá còn 4 dòng; lưu tờ khai 306999999999 (draft); thêm task “Việc kiểm thử” + tick; duyệt yêu cầu “Duyệt tờ khai xuất khẩu SHP-261204” → trạng thái “Đã duyệt”, `csStatus` tự thành “submitted”; phát hành INV-TEST-204 230.000.000 → bấm “Thu đủ” → “Đã thanh toán”, còn lại 0 VNĐ.
  - **workflow & guards**: SHP-261211 (booking requested) → nút “Chuyển chặng tiếp” bị chặn, toast “booking chưa được hãng tàu xác nhận”, vẫn ở Booking; tạo `IMP-261232`; new → booking (ok); booking confirmed (save) → docs (ok); docs → customs bị chặn vì “chưa nhập số tờ khai hải quan”; nhập tờ khai 306777777777 + cleared → lần lượt docs → customs → transit → delivered; delivered → billed bị chặn vì “chưa phát hành hóa đơn”; phát hành INV-HAPPY-001 10.000.000 → billed; billed → closed bị chặn vì “chưa được thanh toán đủ”; “Thu đủ” → closed; xoá lô test → còn 5 dòng.
- [x] `node scripts/glass-audit.cjs` → **PASS 11/11 states** (thêm `[view:shipments]` elements=393 glass=9 coverage=65%; docs elements tăng lên 641 glass=22; modal/drawer/copilot vẫn sạch).
- [x] `node scripts/visual-qa.cjs --tag glass` → 8 màn × 3 viewport, `issues: none`, không tràn ngang document; ảnh mới `glass-shipments-1280/1440/390.png`.
- [x] `node scripts/qa-states.cjs --tag glass` → 17 ảnh trạng thái, thêm `glass-shipments-1440.png` (full page, ghi đè ảnh view 1440 cùng tên); tổng 38 ảnh `glass-*` unique.
- [x] `node scripts/contrast-audit.cjs` → 8 màn: **0 phần tử dưới 3:1**; `shipments` 214 phần tử, 13 dưới AA (4.03–4.49, nhãn nhỏ trong bảng); tổng 31/1.483 dưới AA, tất cả ≥4.03:1.
- [x] Kiểm tra ảnh `glass-shipments-1440.png`: bảng 5 lô + badge trạng thái, KPI, stepper 8 chặng, tab hồ sơ, meta grid và tóm tắt trạng thái hiển thị đúng; không tràn ngang; nút “+ Thêm lô hàng”/“Chuyển chặng tiếp”/“Lùi chặng” rõ ràng.

### 15.3. Giới hạn / lưu ý

- [ ] Toàn bộ hồ sơ nghiệp vụ lõi (lô hàng, booking, báo giá, tờ khai, hóa đơn/thanh toán, task, approval) chỉ lưu **RAM**; F5 quay về 5 hồ sơ mẫu.
- [ ] Chưa có DB/backend/auth/RBAC/audit log thật; nút Duyệt/Từ chối ai bấm cũng được, người xử lý chỉ ghi nhãn “Điều phối viên”; ngày xử lý lấy mốc mô phỏng 10/12/2026 (`coreDemoToday()` lấy từ `DATA.cutOffDemoNow`).
- [ ] Chưa có upload đính kèm theo hồ sơ, chưa xuất PDF báo giá/hóa đơn, chưa in ấn/chứng từ; chưa có lịch sử thay đổi bất biến (chỉ ghi đè giá trị).
- [ ] Tạo/sửa/xoá lô đồng bộ dòng tóm tắt trong `DATA.shipments` (queue Dashboard) nhưng **không tự sinh** phân bổ container ở màn Chứng từ hay bản ghi tracking; các màn đó vẫn dùng bộ dữ liệu mẫu riêng. Xoá lô mẫu trong màn này cũng xoá dòng queue tương ứng.
- [ ] Báo giá chưa nối rate card/biểu giá thật; hóa đơn chưa nối kế toán; tờ khai chưa nối VNACCS/VCIS; trạng thái hóa đơn không tự tính quá hạn theo ngày.
- [ ] Bảng rộng (`.ship-core-table` min-width 1080px, báo giá 760px) cuộn ngang trong card trên màn nhỏ — đúng thiết kế hiện tại; chưa test Firefox/Safari/Edge thật hay screen reader.


## 16. Phase 1.12 — Phân quyền mô phỏng Quản trị / Nhân viên (24/12/2026)

### 16.1. Yêu cầu & triển khai

- Yêu cầu người dùng: “Thêm phân quyền quản trị, nhân viên.”
- **Dữ liệu (`data.js`):**
  - `authRoles.admin`: nhãn “Quản trị”, mô tả toàn quyền, `permissions: ["*"]`.
  - `authRoles.staff`: nhãn “Nhân viên”, mô tả giới hạn, 12 quyền: `shipment.view`, `shipment.create`, `shipment.edit`, `booking.edit`, `quote.edit`, `customs.edit`, `task.manage`, `approval.request`, `contacts.edit`, `container.edit`, `cutoff.mark`, `compliance.mark`.
  - `authUsers`: `u-admin` Trần Minh Quân (admin, “Quản trị hệ thống”), `u-staff-ha` Nguyễn Thu Hà (staff, “Nhân viên điều hành”), `u-staff-lan` Vũ Thị Lan (staff, “Nhân viên chứng từ”).
  - `authPermissions`: 20 quyền × nhóm (Lô hàng, Tài chính, Công việc & duyệt, Cước & Debit, Danh bạ, Container, Workflow, Chứng từ).
- **UI (`index.html`, `app.js`):**
  - Topbar: badge `#authRoleBadge` hiển thị “Quản trị” (badge-warning) hoặc “Nhân viên” (badge-info), title nêu người dùng hiện tại.
  - Sidebar footer: `.auth-box` “Người dùng mô phỏng” — select `#authUserSelect` (đổi → `switchAuthUser()`), link `#btnAuthInfo` “Xem quyền”, ghi chú `#authPermNote` (mô tả quyền vai trò hiện tại). `data-role` trên `#authBox`.
  - Mặc định `state.currentUserId = "u-admin"`; F5 reset về Quản trị; đổi vai trò render lại màn hiện tại + toast “Đã chuyển sang … — vai trò …”.
  - Modal “Phân quyền mô phỏng — Quản trị / Nhân viên” (`openPermissionInfo`): bảng 20 dòng (Nhóm, Quyền, Quản trị: badge “Có”/—, Nhân viên: badge “Có”/—) + ghi chú; nút Đóng `#btnClosePermInfo`.
- **Thực thi phía UI:**
  - Shipments: nút `.ship-delete-btn` disabled + title “Chỉ Quản trị được xoá lô hàng” với Nhân viên; sửa lô/booking/báo giá/tờ khai/task/gửi duyệt vẫn mở; tab Hóa đơn hiện banner `.compliance-banner.is-warning.role-lock-note` “Chỉ Quản trị được sửa hóa đơn & ghi nhận thanh toán”, toàn bộ input/select/nút lưu/ghi nhận/xoá thanh toán/“Thu đủ” bị disabled + title; tab Công việc & duyệt: với yêu cầu đang chờ, Nhân viên thấy badge “Chỉ Quản trị được duyệt” thay vì nút Duyệt/Từ chối; ghi chú “chỉ được gửi yêu cầu duyệt…”.
  - Contacts: `.contact-delete-btn` disabled + title; thêm/sửa vẫn mở.
  - Containers: `.alloc-delete-btn` disabled + title; thêm/sửa vẫn mở.
  - Audit: `#btnApproveDn` disabled + title “Chỉ Quản trị được chốt duyệt Debit Note” (nhãn có “(chỉ Quản trị)”); chạy đối soát vẫn mở.
  - Workflows: `.wf-toggle` disabled + title; nút chạy thử vẫn mở.
- **Thực thi trong handler (`requirePermission`):** các hành động nhạy cảm đều có guard (kể cả nếu gọi vượt UI): xoá lô hàng; sửa booking/báo giá/tờ khai/hóa đơn; thêm/xoá thanh toán; thêm/xoá/tick task; gửi yêu cầu duyệt; duyệt/từ chối; mở/thêm/sửa liên hệ & xoá liên hệ; mở/thêm/sửa container & xoá container; chốt Debit Note; toggle workflow; tạo/sửa lô hàng. Toast từ chối: “Bạn không có quyền <hành động>. Vai trò hiện tại: <vai trò> — chỉ Quản trị được thực hiện.”
- **Đổi chi tiết:** duyệt/từ chối yêu cầu ghi `decidedBy = currentAuthUser().name` thay cho nhãn tĩnh.
- **CSS (`glass.css`):** `.auth-box`, `.auth-box[data-role="admin"]`, `.auth-box-head`, `.auth-info-btn`, `.auth-select`, `.auth-box-note`, `.role-lock-note`, `.perm-table`, `.form-input:disabled / input:disabled / select:disabled / textarea:disabled` (opacity .62), `.switch input:disabled + .slider`.

### 16.2. Kiểm thử

- [x] `node --check redesigned/app.js` / `data.js` → OK.
- [x] `node scripts/smoke-test.cjs` → PASS: `authRoles.admin.permissions` chứa `*`; staff có 12 quyền cho phép & không có 8 quyền cấm (`shipment.delete`, `invoice.edit`, `payment.add`, `approval.decide`, `debit.approve`, `contacts.delete`, `container.delete`, `workflow.toggle`); có user admin + staff; 20 định nghĩa quyền; index có `#authUserSelect/#authRoleBadge/#btnAuthInfo/#authPermNote`; code/class RBAC + 8 chuỗi guard `requirePermission("…")` hiện diện.
- [x] `node scripts/e2e-test.cjs` → **PASS 31/31**, thêm kịch bản **RBAC**:
  - Mặc định badge “Quản trị”, không có `.ship-delete-btn:disabled`; bấm “Xem quyền” → modal “Phân quyền …” có “Quản trị”, “Nhân viên”, “Xoá lô hàng”, “Duyệt / từ chối yêu cầu”; đóng modal.
  - Chọn `u-staff-ha` → badge “Nhân viên”, ghi chú vai trò hiển thị; shipments còn 5 dòng, cả 5 nút xoá disabled, nút sửa vẫn bật; mở SHP-261204: booking/quote/customs vẫn lưu được (nút bật), invoice `#ivNo/#btnSaveInvoice/#btnAddPayment/#btnPayFull` disabled + banner “Chỉ Quản trị được sửa hóa đơn”; thêm task “Việc nhân viên” thành công (quyền nhân viên); mở SHP-261211 → tab Công việc & duyệt có badge “Chỉ Quản trị được duyệt”, 0 nút duyệt bật.
  - Contacts: 17 nút xoá disabled, nút thêm vẫn bật; Docs: `.alloc-delete-btn:disabled` ≥1, nút sửa container bật; Workflows: 6 toggle disabled, nút chạy thử bật; Audit: chạy đối soát trên Debit Note “Chờ đối soát” được nhưng `#btnApproveDn` disabled + title có “Quản trị”.
  - Chuyển lại `u-admin` → badge “Quản trị”, nút xoá lô & workflow toggle mở lại; reload trang → về Quản trị, dữ liệu mẫu sạch.
- [x] `node scripts/glass-audit.cjs` → **PASS 11/11 states** (auth box/badge/topbar glass vẫn đạt; modal permission matrix không nằm trong state kiểm nhưng dùng chung style modal).
- [x] `node scripts/visual-qa.cjs --tag glass` → 8 màn × 3 viewport, `issues: none`; auth box trong sidebar không gây tràn ngang.
- [x] `node scripts/qa-states.cjs --tag glass` → 18 ảnh trạng thái, thêm `glass-permission-matrix-1440.png`; tổng 39 ảnh `glass-*` unique.
- [x] `node scripts/contrast-audit.cjs` → 8 màn: **0 phần tử dưới 3:1**; 39/1.515 nhãn nhỏ dưới AA (≥4.03:1); thêm 1 nhãn topbar/badge ở 4.42:1.
- [x] Kiểm tra ảnh `glass-shipments-1440.png`, `glass-permission-matrix-1440.png`: badge vai trò trên topbar, hộp người dùng ở sidebar, bảng ma trận quyền rõ ràng; nút bị khoá chỉ thấy khi đổi vai trò Nhân viên.

### 16.3. Giới hạn / lưu ý

- [ ] Đây là **phân quyền mô phỏng phía trình duyệt (client-side)** — không phải đăng nhập, không có session, không bảo vệ dữ liệu thật; người biết sửa JS có thể vượt qua. Chỉ phù hợp demo/đào tạo.
- [ ] Chưa có backend/DB/RBAC thật; chưa có đăng nhập, đổi mật khẩu, phân quyền theo bản ghi/owner (ví dụ nhân viên chỉ thấy lô mình phụ trách), chưa có audit log hành động.
- [ ] Ma trận quyền đang cố định trong `DATA.authRoles/authPermissions`; chưa chỉnh được trên UI; chưa có vai trò Kế toán/Docs/Quản lý.
- [ ] Một số thao tác ít nhạy cảm vẫn mở cho cả hai vai trò: upload/xoá tệp, tick giấy tờ, ghi nhận cut-off, chạy đối soát, chạy thử workflow, xuất CSV, tra cứu tàu, gửi email mô phỏng, Copilot.
- [ ] Người dùng mô phỏng lưu RAM; F5 quay về Quản trị; không có khóa tài khoản/đổi vai trò bền.
- [ ] Các trạng thái bị khoá/sửa đổi trong lúc kiểm thử (E2E) không ảnh hưởng dữ liệu mẫu do mỗi lần chạy tải lại trang; bản thân app không lưu localStorage.


## 17. Phase 1.13 — Hoàn thiện hồ sơ lô hàng: số chứng từ tự động, in PDF, xuất CSV, lịch sử thao tác (25/12/2026)

### 17.1. Yêu cầu & triển khai

- Yêu cầu người dùng: “Tiếp tục thực hiện công việc còn dang dở” (sau khi đóng gói Phase 1.12).
- **Tự sinh số chứng từ (`autoCoreDocNumber`):**
  - Bộ đếm chung `state.nextDocSeq = 101`; tiền tố: booking `BKG-2612-`, báo giá `QT-2612-`, tờ khai `TK-2612-`, hóa đơn `INV-2612-` + 3 chữ số; kiểm `coreAllDocNumbers()` để không trùng số đã có trong 5 hồ sơ mẫu; chỉ sinh khi trường đang trống lúc lưu (hóa đơn chỉ sinh khi `amount > 0`); nếu người dùng đã nhập số thì giữ nguyên.
  - Ô `#bkNo`, `#qtNo`, `#ivNo` có placeholder “Để trống sẽ tự sinh”; `#csDeclNo` placeholder “Để trống sẽ tự sinh (hoặc nhập số thật)”; ghi chú từng tab.
- **In / Lưu PDF báo giá & hóa đơn (`openPrintDoc`):**
  - Nút `#btnPrintQuote` trong tab Báo giá (cạnh “Lưu báo giá”); nút `#btnPrintInvoice` trong tab Hóa đơn (disabled khi chưa có số hóa đơn); `#btnDoPrint` gọi `window.print()`; `#btnClosePrint` đóng modal.
  - Phiếu xem trước `#printArea` (`.print-doc`, nền trắng chữ đậm): tiêu đề “TunForwarder Logistics”, tag “BÁO GIÁ VẬN CHUYỂN” / “HÓA ĐƠN THANH TOÁN”; lưới thông tin (số, hiệu lực/ngày, khách, lô, tuyến, mode/dịch vụ, Incoterm, ETD/ETA; hóa đơn thêm trạng thái, ngày phát hành, hạn thanh toán); bảng dòng phí (STT, mô tả, SL, đơn vị, đơn giá, thành tiền); tổng báo giá hoặc tổng hóa đơn + đã thu/còn lại; lịch sử thanh toán (nếu có); ghi chú; footer “Bản mô phỏng — không có giá trị pháp lý. Ngày lập … Người lập …”.
  - CSS `.print-doc*` (`.print-doc-head`, `.print-doc-brand`, `.print-doc-sub`, `.print-doc-tag`, `.print-doc-grid`, `.print-table`, `.print-total`, `.print-summary`, `.print-sub`, `.print-note`, `.print-foot`) + `@media print` ẩn mọi thứ trừ `#printArea`, nền trắng, bỏ border/shadow modal; mobile `.print-doc` padding nhỏ + lưới 1 cột.
  - In thật sử dụng hộp thoại In của trình duyệt (chọn “Save as PDF”); chưa dùng thư viện PDF nhúng.
- **Xuất CSV lô hàng (`exportCoreShipmentsCsv`, nút `#btnExportShipments`):**
  - Xuất các dòng đang lọc/tìm kiếm (`shipMatchesFilter`), file `lo-hang.csv`, UTF-8 BOM, 25 cột: mã lô, mảng, khách, tuyến, phương thức, dịch vụ, Incoterm, ETD, ETA, owner, chặng, trạng thái + số booking, trạng thái + số báo giá, tổng báo giá, trạng thái + số tờ khai, trạng thái + số hóa đơn, giá trị HĐ, đã thu, còn lại, công việc xong/tổng, chờ duyệt; escape dấu ngoặc kép; tải về qua Blob + `<a download>`; toast số dòng.
- **Lịch sử thao tác (`coreAuditLog`, `logCoreAction`, tab `history`):**
  - `DATA.coreAuditLog` 6 mục mẫu; `state.coreAuditLog` khởi tạo từ data, `nextAuditId`; `logCoreAction(shipmentId, action, detail)` thêm `{ id, time: coreNowStamp() (dd/mm/yyyy hh:mm thực), user: currentAuthUser().name, role: currentAuthRole().id, shipmentId, action, detail }`; giới hạn 500 mục.
  - Ghi log tại: tạo/sửa/xoá lô; lưu booking/báo giá/tờ khai/hóa đơn; ghi nhận/xoá thanh toán; thêm/tick/mở lại/xoá công việc; gửi yêu cầu duyệt; duyệt/từ chối; chuyển/lùi chặng.
  - Tab thứ 7 “Lịch sử” (`data-ship-tab="history"`, `renderShipHistoryTab`): danh sách `.ship-history-item` mới nhất trước, hiển thị thời gian, badge vai trò (Quản trị vàng / Nhân viên xanh), tên người dùng, action, detail; không có thì `.upload-empty`.

### 17.2. Kiểm thử

- [x] `node --check redesigned/app.js` / `data.js` → OK.
- [x] `node scripts/smoke-test.cjs` → PASS: `coreAuditLog` ≥ 5 mục đủ trường; code `autoCoreDocNumber`, `coreAllDocNumbers`, `logCoreAction`, `coreNowStamp`, `openPrintDoc`, `exportCoreShipmentsCsv`, `renderShipHistoryTab`, `nextDocSeq`, `btnPrintQuote`, `btnPrintInvoice`, `btnDoPrint`, `printArea`, `btnExportShipments`; CSS `.print-doc`, `.print-table`, `@media print`, `.ship-history-item`.
- [x] `node scripts/e2e-test.cjs` → **PASS 33/33**, thêm 2 kịch bản:
  - **shipment automation**: tạo lô “Công ty Tự Động” → tab Lịch sử có “Tạo lô hàng” + “Trần Minh Quân”; tab Booking đặt status confirmed, để trống số booking, bấm lưu → `#bkNo` khớp `^BKG-2612-\d{3}$`; tab Báo giá thêm dòng 1.000.000, để trống số, lưu → `#qtNo` khớp `^QT-2612-\d{3}$`; tab Tờ khai lưu trống → `#csDeclNo` khớp `^TK-2612-\d{3}$`; tab Hóa đơn nhập 1.000.000, để trống số, lưu → `#ivNo` khớp `^INV-2612-\d{3}$`; tab Lịch sử có đủ “Lưu booking/báo giá/tờ khai hóa đơn” + số tự sinh; xoá lô dọn dữ liệu (còn 5 dòng).
  - **shipment output**: mở SHP-261201 → tab Báo giá bấm `#btnPrintQuote` → modal “In báo giá” có `#printArea` chứa “BÁO GIÁ VẬN CHUYỂN”, `QT-2612-001`, “Ocean freight HPH → LAX”, “101.500.000 VNĐ”, `SHP-261201`, “Bản mô phỏng”; stub `window.print`, bấm `#btnDoPrint` → `window.__printed === true`; đóng; tab Hóa đơn bấm `#btnPrintInvoice` → “In hóa đơn” có “HÓA ĐƠN THANH TOÁN”, `INV-2612-001`, “101.500.000 VNĐ”, “Còn lại”, `SHP-261201`; đóng; về shipments, chặn `URL.createObjectURL` để bắt blob, bấm `#btnExportShipments` → toast “CSV”, blob > 300 ký tự, có header “Mã lô”, `SHP-261201`, `IMP-261198`.
- [x] `node scripts/glass-audit.cjs` → **PASS 11/11 states**; `node scripts/visual-qa.cjs --tag glass` 8 màn `issues: none`; `node scripts/qa-states.cjs --tag glass` → 19 ảnh trạng thái, thêm `glass-quote-print-1440.png` (xem trước báo giá nền trắng hiển thị rõ); tổng 40 ảnh `glass-*` unique.
- [x] `node scripts/contrast-audit.cjs` → 8 màn: **0 phần tử dưới 3:1**; 39/1.517 nhãn nhỏ dưới AA (≥4.03:1). Phiếu in không nằm trong 8 view nhưng nền trắng/chữ navy đậm đảm bảo tương phản cao (ảnh `glass-quote-print-1440.png`).

### 17.3. Giới hạn / lưu ý

- [ ] In PDF dùng hộp thoại In của trình duyệt (chọn Save as PDF); chưa có thư viện PDF nhúng, chưa có mẫu số/chữ ký số/logo file; phiếu in chỉ là bản mô phỏng, không có giá trị pháp lý.
- [ ] Số chứng từ tự sinh là số demo (`BKG-/QT-/TK-/INV-2612-xxx`), không thay số thật của hãng tàu/hải quan/kế toán; chưa validate định dạng số thật; bộ đếm reset khi F5; có thể trùng với số thật người dùng nhập sau này.
- [ ] CSV xuất theo bộ lọc hiện tại, chưa có import ngược; chưa xuất báo giá/hóa đơn ra Excel.
- [ ] Lịch sử thao tác lưu RAM, tối đa 500 mục, không bất biến, reset khi F5; không ghi thao tác đổi người dùng/vai trò; chưa có lọc/xuất lịch sử; không thay audit log phía server.
- [ ] Các thao tác upload/xoá tệp, sửa liên hệ/container/cut-off chưa ghi vào lịch sử hồ sơ lô (chỉ ghi thao tác trong hồ sơ lô hàng).
- [ ] `glass-audit` không quét modal in (chỉ 11 state cũ); đã kiểm ảnh `glass-quote-print-1440.png` thủ công.


## 18. Phase 1.14 — Nhập CSV lô hàng, gợi ý báo giá từ Rate Card, xuất CSV lịch sử, dọn dữ liệu mẫu (25/12/2026)

### 18.1. Yêu cầu & triển khai

- Yêu cầu người dùng: “Giờ thực hiện tiếp công việc còn tồn” (sau khi đã đưa repo lên GitHub private `nmtuan201091/tuan-forward`).
- **Nhập CSV lô hàng:**
  - Toolbar màn Lô hàng & Booking thêm nút `#btnTemplateShipments` “Tải mẫu CSV”, `#btnImportShipments` “Nhập CSV” và input ẩn `#shipCsvInput` (accept `.csv,text/csv`).
  - `downloadShipmentCsvTemplate`: xuất `mau-nhap-lo-hang.csv` gồm 16 cột (Mã lô, Mảng, Khách hàng, Tuyến, Phương thức, Dịch vụ, Incoterm, ETD, ETA, Người phụ trách, Hàng hoá, HS Code, Số kiện, Gross kg, CBM, Ghi chú) + 1 dòng ví dụ; UTF-8 BOM.
  - `parseCsvText`: parser CSV (BOM, dấu ngoặc kép, escape `""`, comma/newline trong ô, bỏ dòng trống); `isValidDdMmYyyy`: kiểm tra ngày theo lịch thực (dùng chung form tạo/sửa lô); `resolveOpsIdFromCsv`: nhận id / tên / shortName mảng, trống → mảng đang chọn.
  - Cột bắt buộc: Khách hàng, Tuyến, ETD, ETA. Thiếu cột → modal báo thiếu cột. Từng dòng kiểm tra: thiếu Khách/Tuyến; ETD/ETA không đúng dd/mm/yyyy hoặc ngày không tồn tại (vd 32/13/2026); Mảng không hợp lệ; số kiện/kg/CBM không phải số hoặc âm; Mã lô sai định dạng (`SHP-/IMP-/DOM-` + số) hoặc trùng hồ sơ/queue. Dòng lỗi bị bỏ qua nhưng các dòng hợp lệ vẫn nhập.
  - Dòng hợp lệ: tự sinh Mã lô nếu trống (`newCoreShipmentCode`), tạo hồ sơ đủ sub-record mặc định ở `stage: "new"`, thêm vào `state.coreShipments` + queue `DATA.shipments`, ghi lịch sử “Nhập CSV lô hàng”, chọn lô đầu tiên vừa nhập; giới hạn 2 MB; yêu cầu permission `shipment.create`.
  - Modal “Kết quả nhập CSV lô hàng”: số dòng dữ liệu/thành công/lỗi; bảng Dòng + Lý do cho dòng lỗi; danh sách lô đã nhập; ghi chú cột; nút `#btnCloseImportResult`; toast kết quả; badge cập nhật.
- **Gợi ý báo giá từ Rate Card:**
  - `DATA.rateCardTemplates` 8 mẫu: FCL 20'DC (1 cont, ocean 28M), FCL 40'HC (1, 46M), FCL 2×40'HC (2, 46M), FCL 3×40'HC (3, 46M), FCL 4×40'HC (4, 52M), LCL (CBM: ocean 3,8M, CFS 350k, THC/lô 2,8M, chứng từ 1,2M), Air freight (kg: 120k, chứng từ 800k), Road (chuyến: 12M, chứng từ 300k); kèm `effective: Q4/2026`, ghi chú.
  - `findRateCardForShip` khớp phương thức; `buildRateCardQuote` dựng dòng phí (FCL: Ocean+THC+Chứng từ+CFS theo số container; LCL theo CBM; Air theo Gross kg; Road trọn chuyến), tính tổng; tab Báo giá hiện ghi chú rate card khớp mode, nút `#btnQuoteFromRateCard` “Điền từ rate card” (disabled nếu không có mẫu); bấm → thay toàn bộ `quote.items`, ghi chú “Sinh từ rate card Q4/2026 — …”, ghi lịch sử “Điền báo giá từ rate card”, toast tổng; cần `quote.edit`.
- **Xuất CSV lịch sử:** nút `#btnExportShipHistory` trong tab Lịch sử; xuất `lich-su-<mã lô>.csv` UTF-8 BOM, cột Thời gian, Người dùng, Vai trò, Mã lô, Hành động, Chi tiết theo đúng lô đang xem.
- **Dọn dữ liệu mẫu:** tracking ops-export SHP-261201 ETD 12/12 → 14/12/2026, ETA 04/01 → 06/01/2027; Debit Note #DN-2026-089 tiêu đề tuyến HPH → LAX đổi thành CMT → SAV (khớp SHP-261211); form tạo/sửa lô dùng kiểm tra ngày thực.
- **Kiểm thử:** smoke PASS (rateCardTemplates ≥6 + helper/hook mới); E2E **35/35 PASS**, thêm 2 kịch bản:
  1. **CSV import**: tải mẫu CSV (đọc blob có header Mã lô/Khách hàng/ETD/Gross kg); tạo File CSV 5 dòng dữ liệu qua DataTransfer gắn vào `#shipCsvInput` → modal kết quả “Đã nhập 2 lô” và “Dòng lỗi / bỏ qua (3)” với lý do ETD sai định dạng, thiếu Khách hàng, mã SHP-261201 đã tồn tại; đóng modal → bảng 7 lô, badge 7, chọn “Công ty CSV A”; xoá 2 lô nhập → còn 5, badge 5.
  2. **Rate card + history CSV**: mở SHP-261211 tab Báo giá (có nút + ghi chú rate card, tổng 237.500.000) → bấm Điền từ rate card → tổng 225.500.000, ghi chú “Sinh từ rate card”, đơn giá ocean 52.000.000; tab Lịch sử có “Điền báo giá từ rate card”; bấm xuất CSV lịch sử → toast CSV, blob có “Thời gian”, “Hành động”, “Gửi yêu cầu duyệt”, SHP-261211.
- `glass-audit` **11/11**; visual QA 8 màn `issues: none`; `qa-states` thêm `glass-quote-ratecard-1440.png` (20 state, 41 ảnh `glass-*`); contrast 8 màn: 0 dưới 3:1, 39/1.519 dưới AA (≥4.03:1).

### 18.2. Giới hạn / lưu ý

- [ ] Nhập CSV chỉ tạo **lô cơ bản** (không nhập booking/quote/customs/invoice/task/approval/stage từ tệp); chưa hỗ trợ `.xlsx`; chưa có map cột tuỳ biến; mã lô tự sinh theo bộ đếm `nextShipmentId` (RAM, reset khi F5).
- [ ] Rate card cố định 8 mẫu trong `DATA.rateCardTemplates`, chưa chỉnh trên UI, chưa theo tuyến/hãng tàu/ngày hiệu lực thực; “Điền từ rate card” **thay thế toàn bộ dòng phí hiện tại** không hỏi xác nhận; báo giá đã “Khách chấp nhận” vẫn bị thay nếu bấm.
- [ ] Xuất CSV lịch sử theo đúng lô, chưa lọc/tìm theo hành động/người dùng; chưa lưu lịch sử qua localStorage; lịch sử vẫn lưu RAM tối đa 500 mục.
- [ ] Dữ liệu mẫu vẫn còn lệch sâu: ops tracking vs queue khác mode/ngày ở vài lô (vd SHP-261204 ops 3×40'DC ETA 09/01 vs core 4×40'HC ETA 08/01; SHP-261211 ops ETD 02/12 ETA 28/12 vs queue 18/12 → 20/01), KPI Dashboard tĩnh; chưa đồng bộ hai nguồn.
- [ ] `qa-states` thêm ảnh `glass-quote-ratecard-1440.png`; chưa đưa tab Báo giá/CSV import vào `glass-audit`/contrast-audit (chỉ E2E + ảnh chụp).
- [ ] Toàn bộ dữ liệu vẫn lưu RAM (F5 reset); repo GitHub private `nmtuan201091/tuan-forward` đã có push.


## 19. Phase 1.15 — Nút đổi giao diện Sáng / Tối / Theo hệ thống (25/12/2026)

### 19.1. Yêu cầu & triển khai

- Yêu cầu người dùng: thêm nút đổi giao diện light/dark → chốt Phương án A gốc: **Sáng** = giao diện xanh kính hiện tại (mặc định), **Tối** = đen kính, **Theo hệ thống** = tự đổi Sáng/Tối theo OS.
- **UI (`index.html`, `app.js`):**
  - `<meta name="theme-color" content="#1a4f9c" id="metaThemeColor">` + script inline trong `<head>` đọc `localStorage['logiai-theme']` (`light|dark|system`, mặc định light), kiểm `matchMedia('(prefers-color-scheme: dark)')` nếu system, đặt `html[data-theme]` (light/dark) + `html[data-theme-mode]` trước khi CSS nạp để tránh nháy (FOUC); bọc try/catch.
  - Topbar `.theme-switch#themeSwitch`: nút `.btn.theme-outline.theme-toggle#btnThemeToggle` (icon mặt trời/mặt trăng, `aria-haspopup="menu"`, `aria-expanded`, `aria-label` dạng “Giao diện: <mode> — hiển thị <Sáng|Tối>. Bấm để chọn giao diện.”, `title`); popover `#themeMenu[role=menu]` 3 nút `.theme-option[role=menuitemradio]` `data-theme-mode="light|dark|system"` (Sáng — Xanh kính hiện tại; Tối — Đen kính; Theo hệ thống — Tự đổi Sáng/Tối) có aria-checked + class `is-active`.
  - JS mới: `THEME_STORAGE_KEY='logiai-theme'`, `THEME_MODES`, `THEME_LABELS`, `THEME_ICONS`; `readThemeMode()`, `systemPrefersDark()`, `resolveThemeFor(mode)`, `updateThemeUI(mode, effective)` (icon/aria/option active), `applyThemeMode(mode)` (attr + localStorage + meta theme-color light `#1a4f9c` / dark `#05080f` + UI), `initThemeUI()` gọi trong `init()` (đăng ký listener `matchMedia` change cho mode system + toast; mở/đóng menu, chọn option → apply + toast + focus, click ngoài/Esc đóng).
  - Chart SVG: `renderOtifChartSVG` + sparkline drawer chuyển màu cứng sang `var(--chart-grid|label|line|forecast|dot-fill|dot-stroke|area|target|tip-bg|tip-text|warn)`.
- **CSS (`glass.css`):**
  - `:root` thêm token chart màu Sáng + `color-scheme: light`; `.theme-switch/.theme-toggle/.theme-menu/.theme-option*` (menu nền xanh đậm gần đục để đọc rõ trên nền sáng).
  - `html[data-theme="dark"]`: `color-scheme: dark`; token glass (`--glass-bg .07`, `--glass-border .16`, tint đen, shadow đen), `--gradient-bg` đen `#05080f → #0a1524 → #0f1f36 → #070d17`, legacy tokens + chart tokens; override: `html/body` gradient đen + radial xanh mờ; `.card/.kpi-card/.../.letter-paper` bg trắng `.07` + tint đen `.34` + border trắng `.14` + shadow đen; `.kpi-card.highlight-ai`; `.modal-box/.drawer-panel/.copilot-window` bg trắng `.08` + tint đen `.5` + border trắng `.2`; backdrop `.62` đen; `.toast`; `.sidebar/.topbar`; `.nav-item` hover/active; `.tab-pill`; `.project-selector-wrap`; `select/textarea/.search-input/.form-input/.copilot-input-bar input` + `select option` nền `#0b1628`; `input/select/textarea:focus`; `th` + row hover; modal/drawer header/footer; `.auth-box`; `.theme-menu/.theme-option`.
  - Phiếu in: `html[data-theme="dark"] .print-doc / .print-table th / .print-table td` được ép lại nền trắng `#f7fbff`, chữ `#16233d`/`#123a72`, border `#b7cbe3`/`#d7e3f0` để in luôn trắng; phần Sáng giữ nguyên 100%.
- **Scripts QA:** `glass-audit.cjs --theme dark` (đặt localStorage + reload); `contrast-audit.cjs --theme dark` (+ fallback sampling khi glyph chữ đậm chiếm bucket nền của heading dài — không đổi kết quả light); `visual-qa.cjs --theme dark` (đặt localStorage + reload; ảnh `glass-dark-<view>-<width>.png`, report `qa-report-glass-dark.json`); `qa-states.cjs` thêm 4 state Tối: dashboard full-page, quote print preview, theme menu mở, permission matrix → `glass-dark-ui-*.png`.

### 19.2. Kiểm thử

- [x] `node --check redesigned/app.js` / `data.js`; `node scripts/smoke-test.cjs` → PASS: index có `#btnThemeToggle/#themeMenu/data-theme-mode/logiai-theme/prefers-color-scheme/metaThemeColor`; JS có theme functions; chart tokens; CSS có dark selector/token/chart tokens.
- [x] `node scripts/e2e-test.cjs` → **PASS 36/36**; kịch bản mới **theme toggle**:
  - Mặc định: `data-theme=light`, nhãn nút chứa “Sáng”, menu ẩn.
  - Mở menu: 3 option; chọn `dark`: `data-theme=dark`, `data-theme-mode=dark`, `localStorage['logiai-theme']='dark'`, nhãn chứa “Tối”, menu đóng, cardBg `rgba(255, 255, 255, 0.07)`, body giữ gradient.
  - Reload → vẫn dark, nhãn “Tối”.
  - Dark → mở SHP-261201 tab Báo giá → In: `#printArea` nền `rgb(247, 251, 255)` (giấy trắng).
  - Giả lập OS dark (`Emulation.setEmulatedMedia` prefers-color-scheme dark) → chọn “Theo hệ thống”: `data-theme=dark`, mode/storage system, nhãn chứa “Theo hệ thống”.
  - Giả lập OS light → (listener tự đổi hoặc chọn lại system) `data-theme=light`; trả emulation về mặc định; chọn lại Sáng: attr/mode/storage light, nhãn “Sáng”, menu ẩn; reload.
- [x] `node scripts/glass-audit.cjs` → **PASS 11/11** (theme Sáng); `--theme dark` → **PASS 11/11** (theme Tối; giữ glass trắng mờ, border sáng, blur ≥15px, không chữ đen thuần, không panel đục).
- [x] `node scripts/visual-qa.cjs --tag glass` → 8 màn × 3 viewport, `issues: none`; `--theme dark` → 8 màn × 3 viewport, `issues: none`; 24 ảnh view Sáng + 24 ảnh `glass-dark-<view>-<width>.png`; không tràn ngang ở cả 2 theme (1440/1280/390).
- [x] `node scripts/qa-states.cjs --tag glass` → 24 ảnh trạng thái, thêm `glass-dark-ui-dashboard-1440.png`, `glass-dark-ui-quote-print-1440.png`, `glass-dark-ui-theme-menu-1440.png`, `glass-dark-ui-permission-1440.png`; tổng **69 ảnh `glass-*`**; đã xem ảnh: dark dashboard/shipments/docs/audit hợp lý, menu đọc rõ, phiếu in vẫn trắng.
- [x] `node scripts/contrast-audit.cjs --theme dark` → 8 màn: **0 phần tử dưới AA, 0 dưới 3:1**; thấp nhất ~5.63:1 (docs); các màn khác 6.13–8.96:1. Theme Sáng giữ nguyên: 0 dưới 3:1, 39/1.519 nhãn nhỏ dưới AA (≥4.03:1).

### 19.3. Giới hạn / lưu ý

- [ ] Theme lưu `localStorage` theo trình duyệt/máy — không đồng bộ giữa các máy hay qua GitHub; xoá dữ liệu trình duyệt sẽ về mặc định Sáng.
- [ ] Mặc định là **Sáng** (không tự theo OS) để giữ trải nghiệm hiện tại; ai muốn tự động chọn “Theo hệ thống”. “Theo hệ thống” chỉ theo `prefers-color-scheme`, không theo giờ.
- [ ] Theme Tối là block token + override ở cuối `glass.css` (không tách file riêng); một số màu trắng-alpha trang trí của theme Sáng giữ nguyên; chưa có tuỳ chỉnh màu nhấn/theme riêng.
- [ ] Ảnh dark dùng chung `assets/qa/`; scripts QA hỗ trợ `--theme dark` nhưng chưa tự chạy cả 2 theme trong một lệnh; contrast-audit có fallback sampling cho heading dài (đã kiểm lại không đổi kết quả Sáng).
- [ ] Phiếu in luôn nền trắng ở cả 2 theme (không có bản in nền tối); modal in trong theme Tối vẫn dùng modal glass tối.
- [ ] Chưa test Firefox/Safari/Edge thật; mới test Chromium headless; chưa test `color-scheme` native select trên từng OS.


## 20. Phase 1.17 — Trải nghiệm vận hành & nền tảng (25/12/2026)

### 20.1. Yêu cầu & triển khai

- Yêu cầu người dùng: “Phase 1.17 — Trải nghiệm vận hành & nền tảng” (Phase 1.16 mới dựng khung sơ bộ, đã revert để code/test sạch và được gác lại).
- **Trung tâm thông báo:** `#btnNotifications` (chuông, `aria-expanded`, aria-label “Thông báo — N chưa đọc”), badge `#notifBadge`; panel `#notifPanel[role=dialog]` fixed dưới topbar (`openNotificationPanel` tính top theo topbar), nền gần đục đọc rõ + dark override; `#notifSummary`, `#notifList`, `#btnMarkAllNotifs`; mục `.notif-item` có badge loại, dot chưa đọc, tiêu đề, chi tiết; click → `handleNotificationClick` (đánh dấu đã đọc vào `state.notifReadIds`, đóng panel, `openCoreShipmentTab(shipId, tab)` hoặc `switchView("docs")` + cuộn `#cutOffCard`); `buildNotifications` suy từ approval pending, hóa đơn đã phát hành còn nợ, cut-off alerts theo mảng; badge cập nhật ở cuối `renderView`; Esc/click ngoài đóng.
- **Duyệt nâng cao:** `approvalReqLevels` (2 cấp cho “Duyệt thanh toán”, còn lại 1), `approvalDoneLevels`, `approvalStatusInfo`; UI tab Công việc & duyệt: badge “Chờ duyệt cấp 1/2”, “Chờ duyệt cấp 2/2”, “Đã duyệt”, “Từ chối”, “Đã rút”; nút “Duyệt cấp x/y”, “Từ chối”, “Rút yêu cầu” (người gửi hoặc Quản trị); khối `.approval-comments` hiển thị bình luận (tên + badge vai trò + thời gian thực + nội dung), ô `.approval-comment-input` + nút `.approval-comment-btn`/Enter; handler duyệt cấp 1 giữ pending + ghi `levelLogs`, cấp 2 mới hoàn tất + side-effect quote/customs; rút → `withdrawn`; comment ghi lịch sử “Bình luận yêu cầu duyệt”; tạo approval mới tự set `requiredLevels/approvedLevel/comments`. Seed: `ap-201-2` (Duyệt thanh toán 2 cấp, pending) SHP-261201; comment mẫu `ap-204-1`.
- **Hash deep-link:** `buildAppHash` `#/<view>/<ship>/<tab>?ops=&stage=&q=&group=`; `syncHashToLocation` (history.replaceState cuối `renderView`); `parseAppHash`/`applyHashStateFromLocation`; listener `hashchange`; `openCoreShipmentTab`; hỗ trợ view, lô, tab, ops, lọc chặng + tìm kiếm lô, lọc nhóm + tìm kiếm liên hệ; hash lạ bị bỏ qua, không trắng app.
- **Persistence/backup/settings:** `logiai-prefs-v1` + `logiai-state-v1` (mặc định tắt); `snapshotAppState` (lô hàng, audit log, liên hệ, phân bổ, counters, cut-off/compliance sets, DN audit/approved, notif đã đọc, queue `DATA.shipments`, workflow active); `applyAppSnapshot` (validate version 1, bỏ qua thiếu mảng, khôi phục Set, counters); `persistAppState` (cuối `renderView`), `loadPreferencesAndSavedState` (init); `exportAppState` (blob `logiai-backup-*.json`), `importAppStateFile` (validate, refresh UI), `resetDemoState` (từ `INITIAL_DATA_SNAPSHOT`, reset DATA/state/counters/UI, đóng modal, giữ theme), confirm trước reset; modal Cài đặt mở từ link `#btnSettings` trong hộp người dùng (sidebar): checkbox `#prefPersistState`, `#btnExportState`, `#importStateInput`, `#btnResetDemoState`; hiển thị Ngôn ngữ Tiếng Việt (VI), ngày dd/mm/yyyy, tiền VND, múi giờ Asia/Ho_Chi_Minh (GMT+7) — cố định.
- **Đăng nhập/đăng xuất mô phỏng:** `#btnLogout` trong hộp người dùng → `state.loggedIn=false`, overlay `#loginOverlay` hiện, `#loginUserSelect` + `#btnLoginSubmit`; `loginSimulated` đặt `currentUserId`, ẩn overlay, cập nhật select sidebar/badge vai trò, render lại; phiên RAM, F5 về Quản trị; nút đổi “Đăng xuất”/“Đăng nhập”.
- **Kiểm thử:** smoke PASS (data/hook/helper/CSS); E2E **42/42 PASS**, thêm 6 kịch bản:
  1. Notifications: mặc định badge ≥1 + panel ẩn; mở panel ≥4 mục, mục đầu “Duyệt thanh toán…SHP-261201”; click → sang lô SHP-261201 tab Công việc & duyệt, hash `#/shipments/SHP-261201/tasks`, badge giảm 1; mở lại + Đọc tất cả → badge ẩn, summary “0 chưa đọc”, tất cả `.is-read`; Esc đóng.
  2. Approvals: `ap-201-2` “Chờ duyệt cấp 1/2” + nút “Duyệt cấp 1/2” → cấp 1 vẫn “Chờ duyệt cấp 2/2” + nút “Duyệt cấp 2/2”; thêm comment → hiện tên/nội dung; duyệt cấp 2 → “Đã duyệt”, 0 nút, comment còn; lịch sử có “Duyệt cấp 1/2” + “Duyệt yêu cầu”; SHP-261204 rút yêu cầu → “Đã rút”, actor Trần Minh Quân, comment mẫu còn.
  3. Hash deep-links: mở `#/shipments/SHP-261211/quote` chọn đúng lô/tab; hashchange `#/shipments/SHP-261204/tasks` đổi đúng; `#/docs?ops=ops-import` đổi mảng + view; `#/contacts?q=Maersk` lọc đúng; `#/contacts?group=internal` xoá search + lọc nhóm; hash lạ không làm trắng app.
  4. Settings export/import: mở Cài đặt thấy thông tin định dạng; xuất JSON (>500 ký tự, `"version": 1`); thêm task “Việc cần bỏ khi import”; nhập lại JSON xuất → task biến mất, task seed còn.
  5. Persistence + reset: bật tự lưu → có `logiai-state-v1` + prefs true; thêm task “Việc lưu localStorage”; F5 với hash tasks → task còn; tắt tự lưu → mất state key; Khôi phục dữ liệu mẫu → confirm → về dashboard, 5 lô, 17 liên hệ, hash `#/dashboard`, không còn saved key.
  6. Login/logout: bấm Đăng xuất → overlay hiện, ≥3 tài khoản, nhãn nút “Đăng nhập”; đăng nhập Nhân viên → ẩn overlay, badge “Nhân viên”, select sidebar đúng; đăng xuất + đăng nhập Quản trị → badge “Quản trị”.
- `glass-audit` **11/11** cả 2 theme; visual QA 8 màn × 3 viewport × 2 theme `issues: none`; contrast theme Sáng 0 dưới 3:1 / **38/1.543** nhãn nhỏ dưới AA (≥4.03:1), theme Tối **0 dưới AA** (thấp nhất 5.63:1, 0 dưới 3:1); `qa-states` thêm `glass-notifications-1440.png`, `glass-settings-1440.png`, `glass-ship-tasks-1440.png`, `glass-login-1440.png` → 28 ảnh trạng thái, tổng **73 ảnh `glass-*`**.

### 20.2. Giới hạn / lưu ý

- [ ] Đăng nhập/đăng xuất mô phỏng, phiên RAM; F5 quay lại Quản trị; không phải auth/backend thật.
- [ ] Deep-link dùng `history.replaceState`; nút Back/Forward của trình duyệt không duyệt lịch sử view trong app (F5/share link/hashchange hoạt động).
- [ ] localStorage không lưu tệp đã upload (File/Blob), trạng thái claim/vision, trạng thái chạy workflow; không đồng bộ giữa các máy — dùng Xuất/Nhập JSON để chuyển (kèm giới hạn trên).
- [ ] Màn Cài đặt chỉ hiển thị ngôn ngữ/định dạng ngày/tiền tệ/múi giờ cố định; chưa đổi được.
- [ ] Thông báo tính lại từ dữ liệu hiện tại, không lưu lịch sử; trạng thái đã đọc lưu Set RAM (chỉ đi kèm snapshot nếu bật tự lưu & xuất JSON).
- [ ] Duyệt 2 cấp chỉ áp dụng loại “Duyệt thanh toán”; các loại khác 1 cấp. Rút yêu cầu cho người gửi/Quản trị; không có duyệt ủy quyền/chuyển cấp.
- [x] Phase 1.16 (nối hồ sơ lô: tab Tài liệu, liên kết booking↔phân bổ↔cut-off↔compliance↔tracking, confirm xoá/xoá mềm/hoàn tác, dirty-guard, validate chéo, xác nhận rate card) **đã xong 25/12/2026** — chi tiết mục 22.
- [ ] Chưa test Firefox/Safari/Edge thật + screen reader; dark contrast/screenshot vẫn cần truyền `--theme dark`.


## 21. Phase 1.17b — Mở rộng Phase 1.17: lịch sử/đã đọc thông báo, preferences theo tài khoản, định dạng thật (25/12/2026)

### 21.1. Đã triển khai

- **Notification store:** `logiai-notif-store-v1` (`readIds`, `history`); `loadNotificationStore`/`saveNotificationStore`/`syncNotificationHistory`; panel thêm 2 tab `#notifTabActive`/`#notifTabHistory` (Đang mở / Lịch sử); mục lịch sử hiển thị trạng thái “Đang mở”/“Đã xử lý” + thời gian xử lý/ghi nhận; click mục lịch sử mở lại lô/tab nếu còn tồn tại (nếu không báo không còn tồn tại); “Đọc tất cả” áp dụng cho tab đang xem; lưu tối đa 100 mục; reset demo xoá store.
- **Preferences theo tài khoản:** `DEFAULT_APP_PREFS` (`theme`, `locale`, `dateFormat`, `currency`, `timezone`, `persistState`); store `logiai-account-prefs-v1` (`accounts[uid]`); `normalizeAppPrefs`, `getPrefsForUser` (u-admin migrate legacy `logiai-theme`/`logiai-prefs-v1`), `loadPrefsForCurrentUser`, `saveUserPrefs` (account + mirror legacy + theme/locale + hook backend); `switchAuthUser`, `loginSimulated`, init đều tải preferences; `syncPrefsToBackend()` PUT `{DATA.preferencesApiBase}/preferences/<uid>` nếu có URL (chưa có backend thật trong demo).
- **Cài đặt thật:** `#prefLocale` (vi/en), `#prefDateFormat` (dd/mm/yyyy, mm/dd/yyyy, yyyy-mm-dd), `#prefCurrency` (VND/USD, tỷ giá mẫu 1 USD = 25.200 VNĐ), `#prefTimezone` (Asia/Ho_Chi_Minh, Asia/Singapore, UTC, America/Los_Angeles); preview `#prefsNowPreview`; nút theme trên topbar lưu theme vào tài khoản hiện tại.
- **Định dạng/hiển thị:** `nowPartsInTz` (Intl.TimeZone), `formatDateInternal`/`fmtD` áp dụng cho dashboard queue, bảng lô, chi tiết ETA, in báo giá/hóa đơn, thanh toán, task, duyệt, lịch sử, thông báo; `fmtVnd` quy đổi USD/VND; `coreNowStamp`/`nowTimeLabel` theo múi giờ; ô nhập ngày/tiền gốc vẫn dd/mm/yyyy & VND. **EN:** `I18N_EN` + `applyLanguageToDom` dịch khớp chính xác các nhãn sidebar/topbar/tab hồ sơ/nút chính/Cài đặt/panel thông báo; `html lang` đổi; nội dung nghiệp vụ sâu vẫn tiếng Việt.
- **Kiểm thử:** smoke PASS; E2E **44/44 PASS** — 2 kịch bản mới:
  1. `notifications: persistent read state + resolved history tab`: xoá store → đọc 1 thông báo (badge giảm) → F5 vẫn giữ → duyệt tờ khai SHP-261204 → tab Lịch sử có “Duyệt tờ khai xuất khẩu SHP-261204” + “Đã xử lý • thời gian” → click mở lại SHP-261204 tasks → dọn store.
  2. `preferences: locale/date/currency/timezone + theme per account`: mặc định VI/dd-mm/VND/Asia/Ho_Chi_Minh; đổi EN/mm-dd/USD/UTC → `html lang=en`, nav “Overview”, “Settings”, preview có UTC + `$` + mm/dd/yyyy, account store lưu đúng; bảng lô hiển thị “ETD 12/14/2026”, tổng báo giá `$4,027.78`; theme dark; chuyển Nhân viên → defaults VI/light/Tổng quan; quay lại Quản trị → EN/dark/Overview; F5 giữ nguyên; dọn store về mặc định.
- `glass-audit` **11/11** cả 2 theme; visual QA 8 màn × 3 viewport × 2 theme `issues: none`; contrast Sáng 0 dưới 3:1 / 38/1.543 dưới AA (≥4.03:1), Tối **0 dưới AA** (min 5.63:1); `qa-states` 28 state (cập nhật ảnh notifications/settings), 73 ảnh `glass-*`.

### 21.2. Giới hạn / lưu ý

- [ ] EN chỉ dịch các nhãn/nút chính theo từ điển khớp chính xác; chuỗi động/nghiệp vụ sâu vẫn tiếng Việt (chưa phải bản địa hoá toàn diện).
- [ ] Ô nhập ngày & số tiền gốc vẫn theo dd/mm/yyyy & VND; đổi định dạng/tiền tệ chỉ áp dụng hiển thị/in/tem thời gian.
- [ ] Đồng bộ preferences/theme backend mới là hook (`DATA.preferencesApiBase`), chưa có server thật; hiện đồng bộ giữa các tài khoản mô phỏng trên cùng trình duyệt/máy.
- [ ] Múi giờ chỉ áp dụng cho tem thời gian mới; dữ liệu mẫu tĩnh giữ nguyên; lịch sử thông báo tối đa 100 mục, mất nếu xoá dữ liệu trình duyệt.
- [x] **Phase 1.16 & Phase 1.18 đã xong (25/12/2026)**.

## 22. Phase 1.16 — Nối hồ sơ lô: tab Tài liệu, liên kết dữ liệu, xoá mềm/hoàn tác, dirty-guard, validate chéo (25/12/2026)

### 22.1. Đã triển khai

- **Tab Tài liệu trong hồ sơ lô** (`data-ship-tab="docs"`, `SHIP_TABS` thêm `docs`): upload/kéo-thả nhiều tệp (`#shipDocDropzone`, `#shipDocFileInput`, giới hạn đuôi/tối đa 10 MB như màn Chứng từ), danh sách `#shipDocList` với **Xem trước**, **Thay thế** (`#shipDocReplaceInput`, tăng `version`, hiển thị `v2 (thay cho …)`), **Xoá** (có xác nhận + hoàn tác); checklist theo nhóm hàng/loại lô (`computeShipDocChecklist`: `cargoProfiles` tự nhận diện từ mô tả hàng + tên tệp, tick tay `.ship-doc-check`, chọn profile `#shipDocProfileSelect`, nút `#btnShipDocCheck` ghi lịch sử, `#btnShipDocResetManual`), banner kết quả đủ/thiếu + nguồn đối chiếu.
- **Liên kết hồ sơ** (`#shipLinksPanel`): booking container ↔ phân bổ container (so khớp theo loại & số lượng; badge Khớp/Lệch/Chưa phân bổ), cut-off (`computeCutOffRow`), compliance (đủ/thiếu), tracking (`findSampleVessel` theo tàu/chuyến/B/L); nút `[data-ship-link-action]` mở nhanh tab Booking / card phân bổ / card cut-off / card soát giấy tờ / tra cứu hành trình.
- **Xoá mềm/hoàn tác**: `pushRecycleBin`, `restoreRecycleEntry`, `showUndoToast` (toast nút “Hoàn tác”, 8 giây); `confirmAction` trước khi xoá lô, liên hệ, container, tài liệu lô, dòng phí báo giá, công việc, thanh toán; `recycleBin` + `nextBinId` + `nextShipDocId` nằm trong snapshot JSON/localStorage (giữ tối đa 30 mục xoá gần nhất).
- **Dirty-guard**: `setFormBaseline`/`isFormDirty`/`guardUnsavedChanges`/`requestCloseModal`; chặn rời view/tab/lô khi form đang sửa (modal xác nhận “Có thay đổi chưa lưu”); modal form (lô, liên hệ, container) có bar `.dirty-guard-bar` “Ở lại / Rời đi không lưu” khi Huỷ/X/backdrop/Esc; `beforeunload` cảnh báo.
- **Validate chéo**: ETA ≥ ETD (lô & booking), ngày thông quan ≥ ngày nộp tờ khai, hạn thanh toán ≥ ngày phát hành hoá đơn, CFS cut-off ≤ SI cut-off, ngày thanh toán dd/mm/yyyy, số tiền thanh toán ≤ còn phải thu, giá trị hoá đơn ≥ đã thu, chống trùng số booking/báo giá/tờ khai/hoá đơn giữa các lô (`findDuplicateShipDocNo`), container dự kiến loại + số lượng nguyên dương.
- **Xác nhận trước khi “Điền từ rate card”**: hộp thoại hiển thị số dòng phí hiện tại bị thay, số dòng mới và tổng tiền sau thay; chỉ ghi đè sau khi xác nhận.

### 22.2. Kiểm thử

- [x] `node --check redesigned/app.js` + `node --check scripts/e2e-test.cjs` PASS; `node scripts/smoke-test.cjs` PASS (có assert hook Phase 1.16).
- [x] E2E **46/46 PASS** — thêm 2 kịch bản: (1) tài liệu lô: upload 2 tệp, auto-detect invoice/packing, tick tay CO, nút Đối chiếu, xem trước, thay thế v2, xoá + confirm + Hoàn tác, panel liên kết khớp booking↔phân bổ, mở card phân bổ/cut-off/compliance/tracking; (2) dirty-guard (chuyển tab, bar trong modal, ở lại/rời đi), validate ETA<ETD, trùng số booking/tờ khai/hoá đơn, ngày thông quan < ngày nộp, hạn thanh toán < ngày phát hành, thanh toán vượt còn phải thu, xoá mềm lô + Hoàn tác.
- [x] `glass-audit.cjs`: **11/11 PASS** cả 2 theme; `visual-qa.cjs --tag glass`: `issues: none` cả 2 theme; `contrast-audit.cjs`: Sáng 38/1.543 dưới AA (0 dưới 3:1), Tối 0 dưới AA.

### 22.3. Giới hạn / lưu ý

- [ ] Tệp tài liệu lô chỉ lưu RAM theo phiên (không lưu vào JSON/localStorage; khôi phục backup chỉ giữ metadata nếu có); chưa có OCR thật — phân loại theo từ khoá tên tệp + mô tả hàng.
- [ ] Panel liên kết chỉ đọc, không tự đồng bộ ngược sang màn Chứng từ; xoá mềm lưu tối đa 30 mục gần nhất trong snapshot.
- [ ] Dirty-guard theo dõi form đang hiển thị (so DOM với baseline lúc render); không theo dõi thay đổi của các phần không phải input/select/textarea.
- [ ] Chưa commit/push Phase 1.16 (theo quy tắc không tự commit/push).


## 23. Phase 1.18 — Bảng dữ liệu, tìm kiếm toàn cục, xuất Excel/in báo cáo, a11y, contrast Sáng AA (25/12/2026)

### 23.1. Đã triển khai

- **Bảng Lô hàng:** sort 3 trạng thái (`[data-ship-sort]` id/route/stage/booking/amount/tasks; mặc định `default`, `aria-sort`), phân trang `#shipPageSize` (5/10/20/50, mặc định 10) + `#shipPrevPage/#shipNextPage/#shipPageInfo`, chọn nhiều `.ship-select` + `#shipSelectAll` + `#shipBulkBar` (`#btnBulkExportShips`, `#btnBulkDeleteShips` → confirm + `shipmentBatch` + Hoàn tác, `#btnBulkClearShips`).
- **Bảng Danh bạ:** sort (`[data-contact-sort]` name/group/contact/address/notes), phân trang `#contactPageSize` (10/20/50, mặc định 20) + `#contactPrevPage/#contactNextPage/#contactPageInfo`, chọn nhiều `.contact-select` + `#contactBulkBar` (`#btnContactBulkExport/#btnContactBulkDelete/#btnContactBulkClear`).
- **Tìm kiếm toàn cục Ctrl/Cmd+K:** `#btnGlobalSearch`, `#globalSearchOverlay`, `#globalSearchInput`, `#globalSearchResults`; `getGlobalSearchResults`/`renderGlobalSearchResults`/`openGlobalSearch`/`closeGlobalSearch`/`openGlobalResult`/`initGlobalSearchUI`; tìm lô hàng/liên hệ/debit note/tàu-chuyến/quy trình; ↑↓/Enter/Esc; focus trap; điều hướng có `guardUnsavedChanges`.
- **Xuất Excel & báo cáo:** `downloadExcelWorkbook` xuất `.xls` (HTML table + BOM UTF-8) cho lô hàng/danh bạ/đã chọn; `openShipReportPrint` (`#btnPrintShipReport`) in báo cáo lô hàng theo bộ lọc + sort (`.print-doc#printArea`, KPI, phân bố chặng, bảng công nợ).
- **A11y:** `getFocusable`/`handleFocusTrap` cho `#actionModal .modal-box` và `.gsearch-box`; `modalReturnFocus` trả focus khi đóng modal; skip-link `.skip-link`; nhãn/ARIA cho sort, checkbox, bulk bar, pager.
- **Contrast Sáng AA:** gradient canvas `#154582→#235cad→#3673be→#447ec9`; `.ship-row-selected`/`tr.alloc-mine` nền xanh đậm; `.row-warn/.row-bad` nền xanh đậm 0.34/0.42 + `inset 3px` màu cảnh báo.

### 23.2. Kiểm thử

- [x] `node --check` PASS; `smoke-test.cjs` PASS (assert hook + gradient mới).
- [x] E2E **50/50 PASS** (thêm 4 kịch bản: table tools; contacts pagination/sort/bulk/Excel; global search; report print + focus trap).
- [x] `glass-audit.cjs` 11/11 cả 2 theme; `visual-qa.cjs` 2 theme `issues: none`; `contrast-audit.cjs`: Sáng **0 dưới AA**, Tối 0 dưới AA.

### 23.3. Giới hạn / lưu ý

- [ ] Sort/trang/chọn dòng lưu RAM (không vào snapshot); Excel là HTML-table `.xls` (không phải XLSX).
- [ ] Ctrl+K ở cấp document, chặn phím mặc định khi palette mở/đóng; chưa có tùy biến phím tắt.
- [ ] Môi trường chỉ có Chromium/Google Chrome — **chưa test thật Firefox/Safari/Edge** và screen reader.
- [ ] Chưa commit/push Phase 1.16 & 1.18.


## 24. Phase 1.19 — Nền tảng frontend: History API, IndexedDB tệp upload, color-scheme (26/12/2026)

### 24.1. Đã triển khai

- **History API đầy đủ:** `historyIntent` (`push`/`replace`), `lastAppliedHash`, `syncHashToLocation()` dùng `pushState` cho điều hướng người dùng (`switchView`, `openCoreShipmentTab`, tab hồ sơ, chọn lô, đổi mảng, kết quả global search) và `replaceState` cho cập nhật phụ; `handleHistoryNavigation()` gắn cho `popstate` + `hashchange`; dirty-guard khi Back/Forward còn form dở. `window.openGlobalResult`/global search điều hướng có push.
- **IndexedDB tệp upload** (`logiai-files-v1` / store `files`): `openFileDb`, `idbReplaceScope`, `clearAllIdbFiles`, `countIdbFiles`, `syncGlobalFilesToIdb` (`g:<docId>`), `syncShipFilesToIdb` (`s:<shipId>:<docId>`), `syncAllFilesToIdb`, `restoreFilesFromIdb`; hook trong `handleIncomingFiles`, `clearUploadedDocs`, `removeUploadedDoc`, `addMailAttachmentToDocs`, `handleShipDocsIncoming`, `replaceShipDocFile`, `removeShipDoc`, `restoreRecycleEntry` (shipDoc/shipmentBatch), `setPersistState`, `resetDemoState`, `init` (restore sau render). Cài đặt: `#idbFileCount`, `#btnClearIdbFiles`; cập nhật mô tả checkbox tự lưu.
- **color-scheme:** `html[data-theme="light"] { color-scheme: light; }`, `html[data-theme="dark"] { color-scheme: dark; }`.

### 24.2. Kiểm thử

- [x] `node --check` PASS; `smoke-test.cjs` PASS (assert Phase 1.19).
- [x] E2E **52/52 PASS** (thêm 2 check: browser Back/Forward + dirty-guard; IndexedDB persistence toàn cục + tài liệu lô + xem trước text sau reload + Cài đặt đếm/xoá + tắt tự lưu).
- [x] `glass-audit` 11/11 cả 2 theme; `visual-qa` 2 theme `issues: none`; `contrast-audit` Sáng 0 dưới AA, Tối 0 dưới AA.

### 24.3. Giới hạn

- [ ] Chưa lưu claim/vision vào IndexedDB; chưa đồng bộ nhiều máy qua backend (cần Phase 2).
- [ ] Dirty-guard khi Back/Forward có thể để lại bản ghi hash trùng trong lịch sử (không ảnh hưởng chức năng).
- [ ] Môi trường chỉ có Chromium/Google Chrome — chưa test thật Firefox/Safari/Edge.
- [ ] Chưa commit/push Phase 1.16, 1.18, 1.19.


## 25. Phase 1.20 — Theme B “Bàn điều phối” + trục giờ cut-off C (26/12/2026)

### 25.1. Đã triển khai

- **Theme B `redesigned/ops.css`** nạp sau `theme.css`, thay `glass.css` (giữ `glass.css`/`brutal.css` rollback): bộ token `--ops-*` light/dark, chart token `--chart-*`, sidebar tối `#1e2632`, canvas `#eef1f5`, panel trắng viền 1px bo 4px, navy `#234a78` (primary `--ops-primary-bg #2c5d8c` ở dark), status xanh/amber/đỏ dùng chung biến; phủ style mới cho ship/tài liệu/compliance/cut-off/table-tools/bulk/global-search/notif/login/settings/print/toast/dirty-guard/copilot + ~240 dark override sinh tự động từ `theme.css`.
- **Trục giờ cut-off 06:00–24:00 (C)** trên dashboard: `renderOpsCutoffTimeline`, `#cutoffTimelineCard`, `.ot-*`; lọc theo mảng vận hành, nhãn lô + khách, mốc CFS (hình thoi teal) / SI (vạch amber hoặc đỏ nếu chưa cập nhật chứng từ), legend, tooltip, 7 tick 06..24.
- **Icon mới:** logo 2 khối, 8 icon nav nét mảnh (16px, stroke 1.6), icon topbar mới; bỏ `&rarr;` cuối nhãn nút; login dùng logo mới.
- **Hướng thiết kế:** chốt B + trục giờ C trong `design-demos/direction-approved.md`; 6 hướng/directions.md, 3 draft HTML + ảnh `design-demos/screens/`, polish log; MVP frontend chốt React + Vite + TS + TanStack Query.

### 25.2. Kiểm thử

- [x] `node --check redesigned/app.js` PASS; smoke PASS (assert `ops.css`, token `--ops-*`, không gradient/blur, timeline hooks, icon cũ đã thay, không còn ` &rarr;</button>`).
- [x] E2E **53/53 PASS** — thêm kịch bản "phase 1.20: theme B (ops.css) + cut-off timeline C + new icons".
- [x] `scripts/ops-audit.cjs` PASS **8/8 views** cả light & dark; `contrast-audit.cjs` **0 dưới AA** cả 2 theme; `visual-qa.cjs --tag ops` (light + dark) `issues: none`, 48 ảnh `ops-*` / `ops-dark-*`.
- [x] `glass-audit.cjs` giữ cho rollback glass.css (không còn là audit mặc định).

### 25.3. Giới hạn

- [ ] `ops.css` phụ thuộc thứ tự nạp sau `theme.css`; dark override tự sinh từ `theme.css` (nếu sửa màu nền theme.css cần regenerate/kiểm tra lại).
- [ ] Môi trường chỉ có Chromium/Google Chrome — chưa test Firefox/Safari/Edge thật.
- [ ] Chưa commit/push (Phase 1.16, 1.18, 1.19, 1.20).


## 26. MVP v0.2 — 8 màn React, form/mutation, OIDC, backend FastAPI (26/12/2026)

### 26.1. Đã triển khai

- [x] Frontend `frontend/`: chuyển đủ **8/8 màn** sang React + TanStack Query (Dashboard, Shipments, Docs, Vision, Audit, Carriers, Contacts, Workflows); xoá placeholder.
- [x] **Lô hàng & Booking**: TanStack Table v8 + TanStack Virtual v3 (bảng ảo hoá 60 lô), sort 3 trạng thái, tìm kiếm, lọc chặng, panel chi tiết + stepper; tạo/sửa/xoá lô bằng **React Hook Form + Zod** (validate ngày dd/mm/yyyy, chặng, số ≥ 0, tên khách ≥ 2 ký tự…).
- [x] **Danh bạ**: tìm/lọc nhóm, tạo/sửa/xoá bằng RHF + Zod (email, nhóm), xoá chỉ admin.
- [x] Mutation các màn khác: toggle chứng từ cut-off, đóng claim, đối soát Debit Note, bật/tắt + chạy thử workflow.
- [x] **Auth**: dev mode (chọn Quản trị/Nhân viên trong sidebar → Bearer `dev-admin`/`dev-staff`) + **OIDC** (oidc-client-ts Authorization Code + PKCE, route `/auth/callback`, `RequireAuth`, env `VITE_OIDC_*`); RBAC UI (ẩn nút xoá / disable switch với staff).
- [x] **Backend `backend/`**: FastAPI + SQLAlchemy 2 + Pydantic v2; SQLite local/PostgreSQL production (`postgresql+psycopg`); models + seed 60 lô · 17 liên hệ · 7 hãng tàu · 4 claim · 3 Debit Note · 6 workflow · 5 cut-off · 3 feed; endpoints đủ 8 màn + `/health`, `/me`, `/stages`; auth dev/OIDC (JWKS), RBAC admin/staff (403); Dockerfile, docker-compose (db/api/web), nginx proxy `/api`.
- [x] Mock API trong trình duyệt có state CRUD cho mọi endpoint (mock mode chạy đủ tạo/sửa/xoá).

### 26.2. Kiểm thử

- [x] Backend: `.venv/bin/python -m pytest -q` → **7 passed** (auth 401/403, dashboard, shipments CRUD/validate/RBAC, cutoffs, contacts CRUD/validate/RBAC, carriers/claims/debit/vision, workflows toggle/run).
- [x] Frontend: `npm run typecheck` PASS, `npm run build` PASS.
- [x] **E2E full-stack** `frontend/scripts/e2e-check.cjs` (backend FastAPI + SQLite DB sạch + Vite dev + Chromium): **ALL PASS**, 0 lỗi console, ảnh `frontend/screenshots/*.png`.
- [x] Mock mode (`vite preview` build mặc định): dashboard, shipments 60/36 lô, tạo liên hệ 17→18, toggle workflow — OK, 0 lỗi console.
- [x] OIDC gate (Vite dev có `VITE_OIDC_AUTHORITY`): hiện màn “Đăng nhập OIDC”, không render app shell, 0 lỗi console.

### 26.3. Giới hạn

- [ ] Môi trường không có Docker daemon/PostgreSQL server → **chưa chạy thực tế** `docker compose up` / PostgreSQL; đã kiểm thử bằng SQLite (cùng schema SQLAlchemy).
- [ ] OIDC chưa test với IdP thật; chưa có refresh-token flow ngoài automaticSilentRenew của oidc-client-ts.
- [ ] Chưa phân trang server cho `/shipments`; ảo hoá đang chạy phía client trên 60 lô.
- [ ] Chưa upload file thật (S3/MinIO), chưa audit log, chưa Alembic migration; bundle chưa code-split (814 kB).


## 27. Nhóm ưu tiên cao #1 — PostgreSQL thật (26/12/2026)

- [x] Tạo backlog `VIEC-CON-TON.md` (nhóm ưu tiên cao 1–6, nâng chất lượng, tích hợp, giới hạn môi trường).
- [x] `backend/scripts/with_pg.py` + `requirements-dev.txt`: chạy lệnh với **embedded PostgreSQL 16.2** (`pgserver`) khi không có Docker/PostgreSQL server.
- [x] pytest trên PostgreSQL: **7 passed** (dialect `postgresql`); SQLite giữ 7 passed.
- [x] Backend `uvicorn` trên PostgreSQL + frontend Vite dev + E2E `frontend/scripts/e2e-check.cjs`: **ALL PASS**, health `database=postgresql`.
- [x] `docker compose config -q` → exit 0; `docker compose up --build` bị chặn bởi môi trường (không có Docker daemon/sudo) — ghi rõ giới hạn, chưa nghiệm thu compose thật.


## 28. Nhóm ưu tiên cao #2 — Alembic migration (26/12/2026)

- [x] `backend/alembic.ini`, `alembic/env.py`, `alembic/script.py.mako`, migration `b069103d5456_initial_schema.py` (11 bảng).
- [x] `AUTO_CREATE_TABLES` (SQLite mặc định true, PostgreSQL false) + startup báo lỗi rõ khi thiếu migration.
- [x] `backend/entrypoint.sh` + `Dockerfile` + compose (`AUTO_CREATE_TABLES=false`) chạy `alembic upgrade head` trước uvicorn.
- [x] `tests/test_migrations.py`: SQLite upgrade/check/downgrade/startup-fail; pytest **9 passed** SQLite & **9 passed** PostgreSQL; PG thêm `upgrade → check → downgrade base → upgrade → pytest` OK.
- [x] Backend start qua `entrypoint.sh` trên PostgreSQL (log migration) + E2E full-stack → **ALL PASS**.


## 29. Nhóm ưu tiên cao #3 — Phân trang/lọc/sort server `/shipments` (26/12/2026)

- [x] Backend `GET /shipments` → `{ items, total, page, pageSize, pages }`; `page/pageSize/opsId/stage/q/sort/order`; sort allowlist 8 trường; `etd/eta` theo thời gian thật; sai → 422.
- [x] Frontend `useShipmentsInfinite` (TanStack `useInfiniteQuery` + `keepPreviousData`) + TanStack Table `manualSorting` + TanStack Virtual; tự fetchNextPage khi cuộn gần cuối + nút “Tải thêm”; debounce tìm kiếm; sort header → server.
- [x] Mock API mô phỏng phân trang/lọc/sort/response shape giống backend.
- [x] pytest thêm `test_shipments_pagination_filter_sort` → **10 passed** SQLite & PostgreSQL.
- [x] E2E full-stack PostgreSQL qua entrypoint → **29/29 PASS** (30/36 → 36/36, q=VinaTech → 12 lô, sort customer asc); mock mode kiểm tra riêng OK.


## 30. Nhóm ưu tiên cao #4 — Tab hồ sơ lô hàng + upload tài liệu (26/12/2026)

- [x] Migration `af4fb5b6ccbb_…`: bảng `shipment_tasks`, `shipment_approvals`, `shipment_documents`, `audit_logs`; cột JSON `shipments.quote_items`, `shipments.payments`; upgrade/check/downgrade OK trên SQLite & PostgreSQL.
- [x] Backend: detail tabs, payments (+paidAmount), tasks CRUD, approvals (admin duyệt/từ chối 403 với staff, 409 đã xử lý, withdrawn), documents upload/download/delete (400 rỗng, 413 quá cỡ, 401 thiếu token), audit-logs + log mọi mutation.
- [x] Storage local (`STORAGE_DIR`) test đầy đủ; S3/MinIO code + env + compose `minio` profile `s3` (chưa chạy thực tế).
- [x] Frontend: `ShipmentDetailPanel` 8 tab + mutations + mock API; CSS; E2E 42/42 PASS trên PostgreSQL; mock mode OK.
- [x] Backend pytest 16 passed SQLite & PostgreSQL; ảnh `shipment-detail-light.png`.
- [ ] Giới hạn: S3/MinIO chưa nghiệm thu thật; chưa sửa quote items/tờ khai trên UI; mock mode không chặn RBAC duyệt.


## 31. Nhóm ưu tiên cao #5 — Audit log + soft-delete/thùng rác (26/12/2026)

- [x] Migration `2092a8181de2_soft_delete_shipments_and_contacts`: thêm `deleted_at` cho `shipments`, `contacts`; upgrade/check/downgrade OK SQLite & PostgreSQL.
- [x] `DELETE` lô/liên hệ = xoá mềm; danh sách/tìm kiếm ẩn mục đã xoá; GET detail/PATCH mục đã xoá → 404; `GET /trash`; `POST .../restore` (admin; 403 staff; 409 nếu active).
- [x] Audit log ghi xoá mềm + khôi phục (kèm `softDelete`, `deletedAt`), test kiểm tra.
- [x] Frontend `TrashPage` (`/trash`, link sidebar, icon “Thùng rác”), hooks `useTrash/useRestoreShipment/useRestoreContact`, invalidate `["trash"]`; mock API soft-delete/trash/restore.
- [x] Backend pytest **17 passed** SQLite & PostgreSQL; E2E PostgreSQL **49/49 PASS**; mock mode check OK (state reset khi reload).
- [ ] Giới hạn: chưa hard delete/tự dọn thùng rác; audit log chưa có màn hình toàn cục.


## 32. Nhóm ưu tiên cao #6 — Keycloak OIDC (26/12/2026)

- [x] `deploy/keycloak/realm-tunforwarder.json`: realm `tunforwarder`, client `tunforwarder-web` (PKCE S256), roles `admin`/`staff`, user `admin`/`123456` & `user`/`123456`, mapper claim `roles` + audience `tunforwarder-web`, post-logout redirect.
- [x] `docker-compose.yml`: service `keycloak` profile `oidc` (port 8081, `start-dev --import-realm`); `docker compose --profile oidc config -q` hợp lệ.
- [x] `deploy/keycloak/README.md`: lệnh chạy, biến `AUTH_MODE=oidc`, `OIDC_*`, `VITE_OIDC_*`, user mẫu, lưu ý `OIDC_ISSUER` vs `OIDC_JWKS_URL`.
- [x] `backend/tests/test_oidc.py` (8 test) — RSA key tự sinh, JWKS/discovery giả lập: chữ ký, hết hạn, issuer, audience, role `roles`/`realm_access.roles`, `/me`, 401, staff 403 ở endpoint admin → pytest **25 passed** SQLite & PostgreSQL.
- [x] Frontend OIDC gate (màn đăng nhập, `RequireAuth`, `/auth/callback`, `signoutRedirect`) đã kiểm tra hiển thị; role `roles`/`realm_access.roles`.
- [ ] Giới hạn: **chưa chạy Keycloak thật** (không Docker daemon) — cần máy có Docker để nghiệm thu `docker compose --profile oidc up --build` + đăng nhập `admin`/`staff`.


## 33. Nhóm nâng chất lượng (26/12/2026)

- [x] `deploy/ci/github-actions-ci.yml` (kích hoạt bằng `scripts/install-ci.sh` → `.github/workflows/ci.yml`; chưa push được file workflow do token thiếu scope `workflow`): backend matrix SQLite + PostgreSQL service, frontend typecheck/build, E2E Chromium, validate compose profiles (YAML hợp lệ; lệnh tương ứng đã chạy local PASS).
- [x] Code-split 9 route (`React.lazy`) + `ErrorBoundary` root/route + vendor `manualChunks` — mọi chunk < 230 kB, hết cảnh báo >500 kB.
- [x] `qa-responsive.cjs` 54/54 PASS (9 route × 2 theme × 3 viewport), `qa-contrast.cjs` 18/18 PASS (0 dưới AA).
- [x] Focus trap modal (24×Tab vẫn trong, Esc đóng & trả focus) + bàn phím bảng ảo hoá (↑/↓ chọn dòng, mở hồ sơ) — E2E 51/51 PASS.
- [x] Backend: structured log JSON + `X-Request-ID`, security headers + CSP, rate limit 429/`Retry-After`, backup/restore JSON + storage copy, ghi chú NĐ 13/2023; pytest 28 passed SQLite & PostgreSQL.
- [ ] Còn tồn: CSV danh bạ, CRUD Debit Note/rate card, OCR, notification + duyệt 2 cấp; Firefox/Safari/Edge + screen reader.


## 34. Feature parity nhóm nâng chất lượng (26/12/2026)

- [x] Migration `ab0407f55c0a`: `rate_cards`, `notifications`, `shipment_approvals.approved_level/decisions`, `shipment_documents.ocr_*` (upgrade/check/downgrade SQLite & PostgreSQL).
- [x] CSV danh bạ: `GET /contacts/export`, `POST /contacts/import` (upsert email, lỗi theo dòng, audit) + UI Nhập/Xuất CSV + mock.
- [x] Debit Note CRUD (`POST/PATCH/DELETE`, tính toán, reset audit khi sửa items; xoá admin) + rate card CRUD (8 seed; ghi admin) + UI modal/bảng trên AuditPage.
- [x] OCR mô phỏng: upload tự chạy + `POST .../ocr` chạy lại; UI hiển thị trường/độ tin cậy/nhãn cần người kiểm tra.
- [x] Thông báo: bảng + seed + role filter + mark read/read-all + tự sinh khi sự kiện duyệt; UI chuông/panel/read-all.
- [x] Duyệt nhiều cấp: `approved_level`/`decisions`; duyệt đủ `level` mới approved; UI tiến độ + lịch sử quyết định + nút "Duyệt cấp x/y".
- [x] pytest **33 passed** SQLite & PostgreSQL; E2E **65/65 PASS**; mock probe OK; `qa-responsive` 54/54, `qa-contrast` 18/18.
- [ ] Giới hạn: OCR chưa nối dịch vụ thật; CSV ≤2 MB; thông báo chưa realtime/email/push; duyệt cấp nào cũng admin; cross-browser/screen reader chưa test.


## 35. Trang đăng nhập /login (26/12/2026)

- [x] `POST /auth/login` (dev): admin/staff hoặc email + mật khẩu demo; 401 sai mật khẩu; 400 khi OIDC; audit `Đăng nhập`; rate limit login 10/phút/IP; env `DEV_ADMIN_PASSWORD`/`DEV_USER_PASSWORD`/`RATE_LIMIT_LOGIN_PER_MINUTE`.
- [x] `RequireAuth` chưa đăng nhập → `/login`; `/login` form đầy đủ (hiện/ẩn mật khẩu, ghi nhớ đăng nhập, tài khoản demo điền nhanh, lỗi 401, đã đăng nhập thì chuyển về đích); OIDC mode ẩn form + nút SSO Keycloak.
- [x] Đăng xuất (dev & OIDC) quay về `/login`; sidebar dev hiển thị tên/role/email + select đổi vai trò demo.
- [x] Mock API `POST /auth/login`; mock mode login/logout OK; OIDC login page (Vite dev với `VITE_OIDC_AUTHORITY`) hiển thị SSO đúng.
- [x] pytest **37 passed** SQLite & PostgreSQL; E2E **73/73 PASS**; `qa-responsive` **60/60**; `qa-contrast` **20/20**; `typecheck` + `build` PASS.
- [ ] Giới hạn: dev password demo tĩnh, chưa đăng ký/quên mật khẩu/refresh token dev; chưa chạy Keycloak thật.


## 36. Tài khoản test quyền admin & user — mật khẩu 123456 (26/12/2026)

- [x] Dev login: **`admin` / `123456`** (Quản trị) và **`user` / `123456`** (Nhân viên; alias `staff`), không phân biệt hoa/thường; email demo `admin@tunforwarder.dev`, `user@tunforwarder.dev`, `quan.tran@tunforwarder.dev`, `ha.nguyen@tunforwarder.dev`; mật khẩu cũ bị 401.
- [x] Env `DEV_ADMIN_PASSWORD` / `DEV_USER_PASSWORD` (mặc định `123456`); bỏ `DEV_STAFF_PASSWORD`.
- [x] Keycloak realm: user `admin`/`123456` (admin) & `user`/`123456` (staff); trang `/login` có 2 nút điền nhanh admin & user; mock API đồng bộ.
- [x] pytest **37 passed** SQLite & PostgreSQL; E2E **73/73 PASS** (admin/123456 login, user/123456 login; ẩn nút quản trị với user); typecheck + build PASS; ảnh `docs/screenshots/login-light.png` cập nhật.
- [x] Cách test quyền: admin thấy nút Xoá/Duyệt/Sửa rate card/Khôi phục; user bị ẩn các nút này và gọi API admin trực tiếp → 403.


## 37. Tích hợp theo dõi container — Traqo Ocean API (27/12/2026)

- [x] Key Traqo free hoạt động (đã gọi live `/account/usage` → 4 slot/30 ngày, 30 req/phút; live container `MRSU6859427` → IN_TRANSIT Guarujá → Rotterdam); key lưu `backend/.env` (gitignore, không commit), mẫu ở `.env.example`.
- [x] Backend: `GET /tracking/containers/{number}?sealine=` + `app/tracking.py` (live/sandbox/offline fallback, cache 600s, validate ISO 6346/SCAC, map lỗi 404/402/429/502, yêu cầu Bearer).
- [x] Frontend: ô **Theo dõi container** trên Dashboard (form, badge LIVE/SANDBOX/OFFLINE/MOCK, trạng thái, tuyến, ETA/ATA, container, địa điểm, voyage plan); mock API `mode: mock`.
- [x] 12 test `tests/test_tracking.py` → pytest **49 passed** SQLite & PostgreSQL; E2E **75/75 PASS**; `qa-responsive` & `qa-contrast` PASS; typecheck + build PASS; cập nhật `docs/screenshots/dashboard-light.png`.
- [ ] Giới hạn: Traqo free 4 slot/30 ngày, 30 req/phút, dữ liệu refresh ~12h/4h (không realtime, bên thứ ba); sandbox/offline/mock chỉ để demo/test.


## 38. Trang quản lý người dùng & phân quyền `/users` (27/12/2026)

- [x] Bảng `users` (migration `34afaf0031b3`): PBKDF2-HMAC-SHA256, seed `admin`/`user` (123456); `/auth/login` tra DB → token `dev-{id}`; alias legacy `dev-admin`/`dev-staff` vẫn map username `admin`/`user`; khoá/xoá → 401, đổi role phản ánh ngay.
- [x] API admin `GET/POST /users`, `PATCH/DELETE /users/{id}` (staff 403; duplicate 409; validate 422; chặn tự hạ quyền/tự khoá/tự xoá 400; giữ ≥1 admin hoạt động 409; không trả hash; audit Tạo/Cập nhật/Xoá).
- [x] Trang `/users` (menu chỉ admin): danh sách + thống kê, tạo, sửa, cấp vai trò, khoá/mở khoá, xoá, ma trận phân quyền; staff thấy “Không có quyền truy cập”; AuthContext lưu profile user mới.
- [x] `tests/test_users_admin.py` (3 test) + cập nhật test_auth_login → pytest **52 passed** SQLite & PostgreSQL; E2E **82/82 PASS**; mock probe OK; `qa-responsive` **66/66**, `qa-contrast` **22/22**; typecheck + build PASS; ảnh `users-light.png`, `trash-light.png`.
- [ ] Giới hạn: user cục bộ chỉ AUTH_MODE=dev (OIDC quản lý trên IdP); RBAC theo vai trò admin/staff; token dev chưa có session store (đổi mật khẩu không thu hồi token cũ).


## 39. OCR thật bằng Tesseract local (27/12/2026)

- [x] `app/ocr.py` provider `tesseract`: ảnh qua Tesseract TSV (`-c tessedit_create_tsv=1`) → text + confidence; PDF text qua `pdftotext -layout`; PDF scan qua `pdftoppm` + Tesseract (max pages/DPI); text file trích regex; fallback mock minh bạch khi thiếu binary/ngôn ngữ/tệp lỗi; trích trường VI/EN + `Văn bản OCR (trích)`.
- [x] Cài đặt: `backend/tessdata/` (vie+eng+osd, gitignored) + `scripts/setup_tesseract.py`; Dockerfile cài `tesseract-ocr`, `tesseract-ocr-eng`, `tesseract-ocr-vie`, `poppler-utils`; CI cài Tesseract+poppler; env `OCR_*`; Pillow vào requirements-dev.
- [x] `shipment_documents.ocr_provider` (migration `2d976952cefc`), `DocumentOut.ocrProvider`, audit provider; frontend badge theo provider (`OCR Tesseract (local)`, `OCR PDF text (local)`, `OCR văn bản (text)`, `OCR mô phỏng`); mock `ocrProvider: mock`.
- [x] `tests/test_ocr_tesseract.py` 11 test → pytest **63 passed** SQLite & PostgreSQL; E2E **84/84 PASS** (fixture PNG `ocr-invoice.png` → provider tesseract, trích `INV-E2E-001`, HS Code, xoá tài liệu); typecheck + build PASS; ảnh `shipment-detail-light.png` cập nhật.
- [ ] Giới hạn: Tesseract local chưa xử lý tốt bảng biểu/ảnh nghiêng phức tạp (chưa nối OCR thương mại/LLM); fallback mock khi thiếu binary/ngôn ngữ; huấn luyện/tiền xử lý ảnh nâng cao chưa làm.


## 40. Tra cứu mã HS + song ngữ nội dung HS VI/EN (27/12/2026)

- [x] `app/hs_catalog.py` 12 mã mẫu song ngữ VI/EN (mô tả, chính sách, ghi chú, chứng từ bắt buộc/khi cần, nguồn ECUS); mã lạ → `found: false` + danh mục cơ bản; validate 6–8 số.
- [x] API `GET /hs-codes`, `GET /hs-codes/{hs_code}` (cần đăng nhập; 422 sai định dạng; hỗ trợ 6201.92.00/62019200/620192…).
- [x] Frontend `HsCodeCard` trong tab Hải quan: auto-load mã HS của lô, tra mã khác (datalist), hiển thị mô tả/chính sách/chứng từ, link ECUS; toggle VI/EN lưu `logiai-frontend-lang` + `<html lang>`; mock API + `hsCatalog.ts`.
- [x] `tests/test_hs_codes.py` 4 test → pytest **67 passed** SQLite & PostgreSQL; E2E **89/89 PASS** (5 check HS); mock probe OK; typecheck + build PASS.
- [ ] Giới hạn: danh mục mẫu 12 mã (không phải full biểu thuế; ECUS không API → chưa đồng bộ tự động); **chưa có i18n toàn bộ giao diện** (chỉ nội dung HS/chứng từ song ngữ).


## 41. POC RAG nội bộ — hỏi đáp chứng từ & chính sách (27/12/2026)

- [x] `backend/knowledge/` 3 tài liệu chính sách VI/EN + 12 mã HS → `app/rag.py` chunk + BM25 (fold dấu tiếng Việt, boost mã HS) + citations.
- [x] API `POST /knowledge/ask`, `GET /knowledge/search`, `GET /knowledge/stats`, `POST /knowledge/reindex` (admin); extractive mặc định, LLM OpenAI-compatible/Ollama tuỳ chọn + fallback; validate câu hỏi/topK/lang.
- [x] Frontend `RagAskCard` trong tab Hải quan (chip gợi ý, textarea, VI/EN dùng chung `useLang`, badge mode, citations, disclaimer); mock `ragMock.ts` + mock API.
- [x] `tests/test_rag.py` 8 test → pytest **75 passed** SQLite & PostgreSQL; E2E **92/92 PASS** (3 check RAG); mock probe RAG OK; typecheck + build PASS.
- [ ] Giới hạn POC: BM25 lexical (chưa embedding/vector DB/rerank); kho tri thức mẫu nhỏ (chưa ingest full ECUS/lô/chứng từ); LLM chưa cấu hình mặc định; cần người kiểm tra & đối chiếu quy định.


## 42. Workflow engine thật + thông báo realtime SSE (27/12/2026)

- [x] `app/workflow_defs.py` + `app/workflow_engine.py`: 6 workflow mẫu có event + steps; sự kiện thật (`document.uploaded`, `shipment.eta_changed`, `debit_note.reconciled`) trigger workflow active sau commit; 8 action thật (audit, OCR task, task dedupe, POD docs, scan cutoffs, Debit Note threshold task, notify, rate card quote); savepoint từng bước, lưu `workflow_runs` (steps/logs/summary/duration/triggeredBy); manual run `POST /workflows/{id}/run` + `GET /workflow-runs`, `GET /workflows/{id}/runs`.
- [x] Migration `030e75729e31_workflow_engine_and_runs` (`workflows.event/steps` + `workflow_runs`), `ensure_workflow_defs` cho DB cũ.
- [x] `app/realtime.py` broker in-memory + queue_notification + after_commit/after_rollback hooks; `GET /notifications/stream` SSE lọc role, ready/notification/heartbeat; auth mở session ngắn cho SSE; nginx `proxy_buffering off`.
- [x] Frontend: WorkflowsPage nhật ký thực thi thật (badge, trigger, logs), toggle cập nhật cache ngay; `useNotificationStream` fetch stream + reconnect + cache update; mock workflowRuns + run chi tiết.
- [x] Tests: `test_workflow_engine.py` 5, `test_realtime.py` 4 → pytest **84 passed** SQLite & PostgreSQL; E2E **97/97 PASS** (5 check mới); mock probe OK; typecheck + build PASS.
- [ ] Giới hạn: in-process 1 worker (multi-worker cần Redis/pub-sub); chưa gửi email/Zalo/SMS/push thật; chưa có scheduler cron (quét cut-off chạy tay); 8 action POC, chưa có editor kéo-thả/kẽ nhánh.


## 43. Gmail connector POC (IMAP intake + SMTP) & QA contrast dark badge (27/12/2026)

- [x] `app/gmail.py`: App Password + OAuth2 XOAUTH2; IMAP SSL 993 quét UNSEEN, parse MIME VI + tệp đính kèm, đánh dấu Seen; khớp mã `SHP/IMP-xxxxxx` (subject/body/tên tệp) hoặc `GMAIL_DEFAULT_SHIPMENT`; bảng `email_intake` (migration `362823eb3ad6`) chống trùng Message-ID; trạng thái imported/unmatched/ignored/failed; unmatched → notification (không nhập bừa); tệp → tài liệu + OCR + audit source=gmail + workflow `document.uploaded`; SMTP `send_email` + `test_connection` + `status` không lộ secret; poll nền khi `GMAIL_POLL_SECONDS>0`.
- [x] API `GET /email/status`, `GET /email/intake`, `POST /email/sync` (user), `POST /email/test-connection` (admin), `POST /email/send` (admin, audit Gửi email); chưa cấu hình → 503; `.env.example` + `docs/GMAIL.md`.
- [x] Workflow action thứ 9 `send_email` (lwf-prealert gửi `GMAIL_OPS_EMAIL`; unconfigured → skipped; lỗi → step failed/run failed/bước sau skipped); `workflow_runs.created_epoch` (migration `de6984919532`) xếp lịch sử cùng giây ổn định; `ensure_workflow_defs` sync steps theo defs.
- [x] Frontend `GmailCard` trên `/workflows`: trạng thái, hướng dẫn + docs link khi chưa cấu hình, nút disable, đồng bộ/kiểm tra/gửi thử (admin), bảng Email gần đây; hooks/types/mock; CSS responsive.
- [x] Sửa tương phản `.notif-count` dark theme (nền `#b4231b` chữ trắng) — QA contrast 22/22 ALL PASS; `qa-responsive` 66/66 ALL PASS.
- [x] Tests: `tests/test_gmail.py` 8 test (fake IMAP/SMTP) → pytest **92 passed** SQLite & PostgreSQL (9 migration, alembic check sạch); E2E **99/99 PASS** (2 check Gmail); mock probe Gmail OK; typecheck + build PASS.
- [ ] Giới hạn: chỉ Gmail (chưa Outlook/365/Graph, Zalo); poll UNSEEN (không IDLE push), 1 hộp thư; cấu hình `.env` + restart; unmatched dedupe Message-ID; **chưa nghiệm thu tài khoản Gmail thật** — xem `docs/TIEP-TUC-WINDOWS.md` mục A.


## 44. Codex review fixes — backend + frontend hardening (28/12/2026)

- [x] Gmail: TLS verify IMAP/SMTP; EHLO trước XOAUTH2; chặn Gmail thật ở `AUTH_MODE=dev` trừ `GMAIL_ALLOW_DEV_AUTH=true` (403 + status `authBlocked` + UI banner); ủy quyền người gửi `GMAIL_ALLOWED_SENDERS`/Danh bạ → `rejected` + thông báo admin; `BODY.PEEK[]` + `_mark_seen` sau ghi DB bền; claim Message-ID trước side effect + tiến độ từng tệp; mã lô sai/nhiều mã → `unmatched` không fallback default; partial SMTP refusal trả `refused` + workflow failed; Date lỗi chuẩn hoá; folder IMAP modified UTF-7 + quote; `send_email` skip khi chạy thử tay.
- [x] Workflow/DB/SSE: SQLite proper BEGIN cho SAVEPOINT; realtime chỉ publish outer commit (không publish khi release savepoint); SSE kiểm tra lại token/user/role định kỳ + subscribe trong generator; upload OCR/storage chạy worker thread; SQLite auto-add cột thiếu khi startup; ETA event chỉ khi request đổi eta; debit event chỉ khi chuyển trạng thái; manual debit không fallback note lô khác; rate card không fallback card đầu; OCR: pdftotext trước Tesseract, UTF-8 subprocess, `-scale-to 2400`, quality gate bỏ preview, xoá storage object khi lỗi; Docker copy knowledge; RAG chặn mã HS lạ + lock reindex; sửa HS 5208.12.00.
- [x] Frontend: GmailCard blocked banner/disable/validate/refused/intake error+polling; WorkflowsPage per-card runs (`GET /workflows/:id/runs`) + loading/error/retry + failed run banner + refresh 15s; SSE key theo token + OIDC renew + content-type/backoff ready/abort + readiness flag; HS retry; RAG 2–500; html lang giữ vi + card lang + memory fallback; mock admin/validation/mock doc/HS decode.
- [x] Tests: `test_gmail.py` 13, `test_rag.py` +1, `test_ocr_tesseract.py` +2, `test_realtime.py` +2, `test_workflow_engine.py` +4 → pytest **105 passed** SQLite & PostgreSQL (9 migration); E2E **99/99 PASS**; QA responsive **66/66** & contrast **22/22** ALL PASS; mock probe OK; typecheck + build PASS.
- [ ] Còn tồn sau review: outbox event + retry, unique dedupe task đồng thời, Redis/pub-sub + single poller multi-worker, sandbox CPU/RAM OCR, backfill created_epoch, sort email_intake theo epoch, retry/gán lại email unmatched/rejected/processing, Gmail IDLE, email khách từ Danh bạ, test Gmail thật.
