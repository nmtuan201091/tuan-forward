# Trạng thái bàn giao — LogiAI OS demo (mang về máy nhà làm tiếp)

Ngày đóng gói: **24/12/2026** (cập nhật sau Phase 1.8 Glassmorphism + Phase 1.9 tính cước/soát giấy tờ + Phase 1.10 cảnh báo cut-off + rà soát contrast + Phase 1.11 nghiệp vụ lõi lô hàng + Phase 1.12 phân quyền Quản trị/Nhân viên + Phase 1.13 số chứng từ tự động/in PDF/CSV/lịch sử + Phase 1.14 nhập CSV/rate card/xuất lịch sử/dọn dữ liệu mẫu + Phase 1.15 nút đổi giao diện Sáng/Tối/Theo hệ thống + Phase 1.17 trải nghiệm vận hành & nền tảng + Phase 1.17b lịch sử thông báo/preferences theo tài khoản/định dạng thật + **Phase 1.16 đã xong local 25/12/2026**). Thư mục gốc: `LogisticWeb/`.
Tệp nén để mang đi: **`LogisticWeb-handoff-2026-12-24.zip`** (cùng cấp thư mục `LogisticWeb/`).

---

## 1. Tóm tắt nhanh

- App là **web demo tĩnh 100%** (vanilla JS, không framework, không build, không backend), chạy bằng cách mở `redesigned/index.html` trong Chrome/Edge.
- Hiện có **8 màn hình**: Tổng quan; **Lô hàng & Booking**; Chứng từ XNK & Tracking; Kiểm soát cước & Debit; Đánh giá Nhà vận chuyển; Danh bạ; POD, Container/Seal & Quản lý Claims; Quy trình tự động hóa.
- **Giao diện hiện tại: Glassmorphism xanh dương nhạt** (`redesigned/glass.css`, Phase 1.8) — nạp sau `theme.css`. `brutal.css` vẫn nằm trong thư mục để rollback nhưng **không còn được nạp** trong `index.html`.
- **Mới — Phase 1.9:** trong màn Chứng từ có thêm 2 card: **Tính cước theo khối lượng thực vs thể tích quy đổi** (lấy số liệu từ Packing List hoặc nhập tay; nhập D×R×C để tự ra CBM; so sánh và tính cước theo bên lớn hơn) và **Soát kiểm dịch / kiểm định / giấy phép đặc biệt** (13 nhóm hàng, 17 loại giấy tờ, tự nhận diện từ chứng từ/tên tệp, cảnh báo giấy tờ còn thiếu, tick tay được).
- **Mới — Phase 1.10:** card **Cảnh báo cut-off CFS / SI** trong màn Chứng từ: theo dõi 5 lô mẫu (SHP-261201/204/211, IMP-261198/202), hiển thị hạn CFS/SI + đếm ngược theo mốc giờ mô phỏng, cảnh báo khi **hàng hoá** hoặc **chứng từ** chưa cập nhật trước cut-off (quá hạn = đỏ, sắp đến hạn = vàng); có nút “Ghi nhận hàng hoá” / “Ghi nhận chứng từ” để xử lý, cảnh báo tự cập nhật.
- **Mới — rà soát contrast:** đo contrast chữ/nền thật từ ảnh chụp render (`scripts/contrast-audit.cjs`); đã tăng độ đậm lớp kính card (tint `0.36 → 0.54`), tăng alpha chữ phụ/nhãn nhỏ, làm tối nút primary/tab-pill/header bảng, badge, copilot FAB. Kết quả: **0 phần tử chữ dưới 3:1** trên 7 màn (trước đó nhiều nút/tab/nhãn ở 2.1–2.9:1); chỉ còn ~22 nhãn rất nhỏ ở 4.1–4.5:1.
- **Mới — Phase 1.11 (nghiệp vụ lõi):** thêm màn thứ 8 **“Lô hàng & Booking”** — CRUD lô hàng (validate, mã tự sinh, đồng bộ queue Dashboard), hồ sơ 6 tab: Tổng quan / Booking / Báo giá (nhiều dòng phí) / Tờ khai hải quan / Hóa đơn & thanh toán (ghi nhận thanh toán, thu đủ) / Công việc & yêu cầu duyệt (Duyệt/Từ chối tự cập nhật trạng thái báo giá/tờ khai); chuyển 8 chặng có kiểm tra điều kiện; dữ liệu 5 lô mẫu, lưu RAM.
- **Mới — Phase 1.12 (phân quyền Quản trị / Nhân viên):** chọn người dùng mô phỏng ở sidebar (`#authUserSelect`: Trần Minh Quân — Quản trị; Nguyễn Thu Hà / Vũ Thị Lan — Nhân viên), badge vai trò trên topbar (`#authRoleBadge`), nút “Xem quyền” mở ma trận 20 quyền × 2 vai trò. Nhân viên được xem tất cả + tạo/sửa lô hàng, booking, báo giá, tờ khai, task, gửi yêu cầu duyệt, thêm/sửa liên hệ & container, tick giấy tờ, ghi nhận cut-off; **chỉ Quản trị** được xoá lô/liên hệ/container, sửa hóa đơn & thanh toán, duyệt/từ chối yêu cầu, chốt duyệt Debit Note, bật/tắt workflow. Nút bị khoá kèm `title`, banner nhắc trong tab Hóa đơn/Công việc & duyệt, và handler kiểm tra quyền (`requirePermission`). Mô phỏng phía trình duyệt, lưu RAM.
- **Mới — Phase 1.13 (hoàn thiện hồ sơ):** tự sinh số booking/báo giá/tờ khai/hóa đơn khi để trống lúc lưu (`BKG-/QT-/TK-/INV-2612-xxx`); nút “In / Lưu PDF” xem trước phiếu trắng cho báo giá & hóa đơn rồi gọi `window.print()` (CSS `@media print`); nút “Xuất CSV” lô hàng theo bộ lọc hiện tại (`lo-hang.csv`, 25 cột); tab **Lịch sử** ghi mọi thao tác theo người dùng/vai trò (seed 6 mục, lưu RAM).
- **Mới — Phase 1.14 (nhập CSV, rate card, xuất lịch sử, dọn dữ liệu):** nút Nhập CSV (+ Tải mẫu CSV `mau-nhap-lo-hang.csv`) trong màn Lô hàng & Booking — kiểm tra cột/ngày thực/số/mảng/mã trùng theo dòng, modal kết quả lỗi kèm số dòng, lô mới chặng “Mới tạo” + ghi lịch sử; tab Báo giá có nút “Điền từ rate card” (8 mẫu rate card trong `DATA.rateCardTemplates`) thay dòng phí theo container/CBM/kg; tab Lịch sử có nút “Xuất CSV lịch sử” (`lich-su-<mã>.csv`); sửa ETD/ETA SHP-261201 (14/12 → 06/01/2027) và tuyến DN-2026-089 (CMT → SAV).
- **Mới — Phase 1.15 (đổi giao diện Sáng / Tối / Theo hệ thống):** nút `#btnThemeToggle` + popover `#themeMenu` ở topbar; **Sáng** = giao diện xanh kính hiện tại (mặc định), **Tối** = đen kính (nền đen/xanh đen, token + override trong `glass.css`), **Theo hệ thống** = tự theo `prefers-color-scheme`; lưu `localStorage['logiai-theme']`; script `<head>` chống nháy FOUC; chart SVG dùng token `--chart-*`; phiếu in luôn nền trắng; test E2E theme + audit/visual/contrast `--theme dark`.
- **Mới — Phase 1.17 (trải nghiệm vận hành & nền tảng):** trung tâm thông báo (chuông + badge + panel, tổng hợp yêu cầu duyệt/công nợ/cut-off, click deep-link, đọc tất cả); duyệt 2 cấp cho “Duyệt thanh toán” + bình luận + rút yêu cầu; hash routing deep-link `#/view/ship/tab?ops=&stage=&q=&group=`; tự lưu localStorage (tuỳ chọn) + xuất/nhập JSON backup + khôi phục dữ liệu mẫu + màn **Cài đặt**; đăng nhập/đăng xuất mô phỏng (overlay chọn tài khoản). **Phase 1.16 đã xong local 25/12/2026** (tab Tài liệu trong hồ sơ lô, liên kết booking↔phân bổ↔cut-off↔compliance↔tracking, confirm/xoá mềm/hoàn tác, dirty-guard, validate chéo — chưa commit/push).
- **Mới — Phase 1.17b (mở rộng 1.17):** lưu lịch sử + trạng thái đã đọc thông báo (`logiai-notif-store-v1`, tab Đang mở/Lịch sử, tự đánh dấu “Đã xử lý”); preferences theo tài khoản (`logiai-account-prefs-v1`: theme/locale/dateFormat/currency/timezone/persistState, đổi người dùng là áp dụng ngay, hook `DATA.preferencesApiBase`); lưu lựa chọn Cài đặt thật (VI/EN, dd/mm/yyyy ↔ mm/dd/yyyy ↔ yyyy-mm-dd, VND/USD tỷ giá 25.200, múi giờ); định dạng ngày/tiền tệ/múi giờ áp dụng cho bảng/chi tiết/in/tem thời gian; EN dịch các nhãn chính (sidebar/topbar/tab/nút/Cài đặt).
- **Đã commit & push GitHub**: repo private **`nmtuan201091/tuan-forward`** (nhánh `main`, remote `origin`), commit đầu `bcd3987`. Nguồn gốc tham khảo: `sunlight3d/ColeVN` (**không phải của bạn**, không đẩy lên đó). Clone về máy khác: `gh repo clone nmtuan201091/tuan-forward` hoặc `git clone https://github.com/nmtuan201091/tuan-forward.git`.
- Kiểm thử mới nhất: smoke PASS; **E2E 44/44 PASS**; `glass-audit` **11/11 PASS** (cả 2 theme); `visual-qa --tag glass` `issues: none` (cả 2 theme); `qa-states --tag glass` 28 ảnh; `sha256sum -c MANIFEST.txt` OK.
- Không cần API key, không cần Internet, không cài npm package nào để chạy app. (Test tự động cần Node + Chromium.)

---

## 2. Đã hoàn thành (local)

| Phase | Nội dung chính | File chính |
|---|---|---|
| 1 + 1.2 | Làm lại giao diện ERP trung tính; thêm bảng “Lô hàng cần xử lý hôm nay”; mobile menu; dọn copy “AI”; nhãn “Bản mô phỏng”; accessibility; inline style 143 → 3; bộ test + ảnh before/after | `redesigned/theme.css`, `app.js`, `data.js`, `index.html`; `scripts/*`; `assets/qa/*` |
| 1.3 | Upload chứng từ trực tiếp (kéo-thả/chọn tệp, xem trước, đưa vào ô đối chiếu, xoá; RAM) + hộp thư chứng từ mô phỏng (3 email, 5 tệp) | `app.js`, `data.js` (`inboxMessages`), `theme.css` |
| 1.4 | Tra cứu hành trình tàu theo tên tàu/IMO/MMSI/chuyến/B/L/mã lô; kết quả vị trí, lịch cảng, mốc hành trình, link MarineTraffic/VesselFinder; điểm nối API thật `DATA.trackingApiBase` (đang rỗng) | `app.js`, `data.js` (`vesselTracking`, 5 chuyến mẫu), `theme.css` |
| 1.5 | Tab **Danh bạ** (17 liên hệ mẫu): tìm/lọc, chi tiết, thêm/sửa/xoá (RAM), xuất CSV thật, `tel:`/`mailto:` | `index.html` (nav), `app.js`, `data.js` (`contacts`), `theme.css` |
| 1.6 | Giao diện **Brutalism** theo skill `brutalism` (đen/trắng + vàng/cam, vuông góc, viền đen, hard shadow); `brutal-audit.cjs` PASS 10/10; ảnh `brutal-*` | `redesigned/brutal.css` (giữ để rollback), `scripts/brutal-audit.cjs` |
| 1.7 | Phân bổ **Container / Seal / Chuyến tàu** cho FCL & LCL: form thêm/sửa/xoá container, validate ISO 6346 + chống trùng, chọn chuyến, nút tra cứu tàu; LCL consol nhiều HBL; thêm lô LCL `IMP-261198` và chuyến mẫu `SITC Qingdao • 2611N` | `app.js`, `data.js` (`containerAllocations`), `theme.css`, `brutal.css` |
| **1.8** | **Giao diện Glassmorphism xanh dương nhạt**: `glass.css` nạp sau `theme.css`; bỏ link `brutal.css`; card kính trắng mờ + `backdrop-filter: blur(20px)` + viền sáng 1px + bo góc 20px + shadow mềm; chữ trắng/hệ trắng; nền gradient xanh dương nhạt; đổi màu SVG chart + icon inline; `glass-audit.cjs` PASS 10/10; ảnh `glass-*` | `redesigned/glass.css`, `index.html`, `app.js`, `scripts/smoke-test.cjs`, `scripts/glass-audit.cjs` |
| **1.9** | **Tính cước khối lượng vs thể tích + soát giấy tờ đặc biệt**: card tính cước (4 chế độ quy đổi; nhập CBM hoặc D×R×C; lấy số liệu từ Packing List; so sánh khối lượng thực vs trọng lượng thể tích; cước theo kg hoặc CBM); card soát kiểm dịch/kiểm định/giấy phép (13 nhóm hàng, 17 loại giấy tờ, tự nhận diện, cảnh báo còn thiếu, tick tay); CSS glass + 2 kịch bản E2E mới | `redesigned/data.js` (`cargoCalcOptions`, `cargoCalcSample`, `complianceDocTypes`, `cargoProfiles`), `redesigned/app.js`, `redesigned/glass.css`, `scripts/smoke-test.cjs`, `scripts/e2e-test.cjs`, `scripts/glass-audit.cjs`, `scripts/qa-states.cjs` |
| **1.10** | **Cảnh báo cut-off CFS / SI**: card theo dõi hạn CFS cut-off & SI cut-off cho 5 lô mẫu (theo mảng vận hành đang chọn), hiển thị trạng thái hàng hoá/chứng từ, cảnh báo đỏ khi quá hạn & vàng khi sắp đến hạn, đếm ngược theo mốc giờ mô phỏng `DATA.cutOffDemoNow`, nút ghi nhận hàng hoá/chứng từ; thêm kịch bản E2E | `redesigned/data.js` (`cutOffDemoNow`, `cutOffDeadlines`), `redesigned/app.js`, `redesigned/glass.css`, `scripts/smoke-test.cjs`, `scripts/e2e-test.cjs` |
| **1.11** | **Nghiệp vụ lõi — Lô hàng & Booking (màn thứ 8)**: CRUD lô hàng (form validate, mã tự sinh SHP-/IMP-/DOM-, xoá, đồng bộ queue Dashboard), 5 lô mẫu, 4 KPI, tìm kiếm/lọc chặng; hồ sơ 6 tab: Tổng quan, Booking (hãng tàu, số booking, tàu/chuyến, SI/CFS cut-off, container), Báo giá (dòng phí thêm/sửa/xoá, tổng VNĐ), Tờ khai hải quan, Hóa đơn & thanh toán (trạng thái tự suy, lịch sử thanh toán, thu đủ), Công việc & duyệt (task, yêu cầu duyệt, Duyệt/Từ chối tự cập nhật trạng thái); chuyển 8 chặng có kiểm tra điều kiện + lùi chặng | `redesigned/data.js` (`shipmentStages`, `coreShipments`), `redesigned/index.html` (nav), `redesigned/app.js`, `redesigned/glass.css`, `scripts/smoke-test.cjs`, `scripts/e2e-test.cjs`, `scripts/visual-qa.cjs`, `scripts/glass-audit.cjs`, `scripts/qa-states.cjs` |
| **1.12** | **Phân quyền mô phỏng Quản trị / Nhân viên**: 2 vai trò (`authRoles`), 3 người dùng mẫu (`authUsers`), 20 quyền (`authPermissions`); chọn người dùng ở sidebar + badge vai trò topbar + modal “Xem quyền”; khoá/tô mờ nút & form theo quyền (xoá lô/liên hệ/container, sửa hóa đơn/thanh toán, duyệt/từ chối, chốt Debit Note, bật/tắt workflow) và `requirePermission` trong handler; thêm kịch bản E2E RBAC | `redesigned/data.js` (`authRoles`, `authUsers`, `authPermissions`), `redesigned/index.html` (auth box + role badge), `redesigned/app.js`, `redesigned/glass.css`, `scripts/smoke-test.cjs`, `scripts/e2e-test.cjs`, `scripts/qa-states.cjs` |
| **1.13** | **Hoàn thiện hồ sơ lô hàng**: tự sinh số booking/báo giá/tờ khai/hóa đơn khi trống (bộ đếm chung, tránh trùng, vẫn cho nhập số thật); in/Lưu PDF báo giá & hóa đơn (modal phiếu trắng `#printArea`, `.print-doc`, `@media print`, nút `#btnDoPrint` → `window.print()`); xuất CSV lô hàng theo bộ lọc (`#btnExportShipments`, 25 cột, UTF-8 BOM); audit log mô phỏng `DATA.coreAuditLog` + tab “Lịch sử” trong hồ sơ (time thực, user+role, action, detail); thêm 2 kịch bản E2E | `redesigned/data.js` (`coreAuditLog`), `redesigned/app.js`, `redesigned/glass.css`, `scripts/smoke-test.cjs`, `scripts/e2e-test.cjs`, `scripts/qa-states.cjs` |
| **1.14** | **Nhập CSV, rate card, xuất lịch sử, dọn dữ liệu mẫu**: nhập CSV lô hàng (`parseCsvText`, cột bắt buộc Khách hàng/Tuyến/ETD/ETA kiểm ngày thực, mã trùng/mảng/số theo dòng, modal kết quả lỗi kèm số dòng, lô mới chặng new + đồng bộ queue + ghi lịch sử); tải mẫu CSV 16 cột; gợi ý báo giá từ `DATA.rateCardTemplates` (8 mẫu, FCL/LCL/Air/Road) bằng nút “Điền từ rate card”; xuất CSV lịch sử theo lô; sửa lệch ETD/ETA SHP-261201 & tuyến DN-2026-089; kiểm tra ngày thực cho form tạo/sửa lô; thêm 2 kịch bản E2E (tổng 35) | `redesigned/data.js` (`rateCardTemplates`, sửa dữ liệu mẫu), `redesigned/app.js`, `redesigned/glass.css`, `scripts/smoke-test.cjs`, `scripts/e2e-test.cjs`, `scripts/qa-states.cjs` |
| **1.15** | **Đổi giao diện Sáng / Tối / Theo hệ thống**: nút icon + popover 3 lựa chọn ở topbar; Sáng = xanh kính hiện tại (mặc định), Tối = đen kính (token `html[data-theme="dark"]` + override component), Theo hệ thống = tự đổi theo `prefers-color-scheme`; lưu `localStorage`, script head chống FOUC, cập nhật `meta theme-color` & `color-scheme`; chart OTIF/sparkline token hoá `--chart-*`; phiếu in luôn trắng; thêm 1 E2E (tổng 36), scripts audit/visual/contrast/qa-states hỗ trợ theme Tối, 4 ảnh state Tối | `redesigned/index.html`, `redesigned/app.js`, `redesigned/glass.css`, `scripts/smoke-test.cjs`, `scripts/e2e-test.cjs`, `scripts/glass-audit.cjs`, `scripts/contrast-audit.cjs`, `scripts/visual-qa.cjs`, `scripts/qa-states.cjs` |
| **1.17** | **Trải nghiệm vận hành & nền tảng**: Trung tâm thông báo (chuông/badge/panel, suy từ approval–công nợ–cut-off, click deep-link, đọc tất cả); duyệt 2 cấp cho “Duyệt thanh toán” + bình luận + rút yêu cầu; hash deep-link `#/view/ship/tab?ops=&stage=&q=&group=` + hashchange; tự lưu localStorage (mặc định tắt) + xuất/nhập JSON backup + khôi phục dữ liệu mẫu (snapshot `INITIAL_DATA_SNAPSHOT`) + màn Cài đặt; đăng nhập/đăng xuất mô phỏng; thêm 6 kịch bản E2E (tổng 42), 4 ảnh state mới | `redesigned/data.js` (approval 2 cấp/comment mẫu), `redesigned/index.html`, `redesigned/app.js`, `redesigned/glass.css`, `scripts/smoke-test.cjs`, `scripts/e2e-test.cjs`, `scripts/qa-states.cjs` |
| **1.17b** | **Mở rộng 1.17**: lưu lịch sử/đã đọc thông báo (`logiai-notif-store-v1`, tab Đang mở / Lịch sử, “Đã xử lý”); preferences theo tài khoản (`logiai-account-prefs-v1`: theme, locale, dateFormat, currency, timezone, persistState; hook backend `preferencesApiBase`); Cài đặt thật (VI/EN, dd/mm/yyyy ↔ mm/dd/yyyy ↔ yyyy-mm-dd, VND/USD @25.200, múi giờ Intl); `fmtD`/`fmtVnd`/`nowPartsInTz`; dịch nhãn chính EN; thêm 2 kịch bản E2E (tổng 44) | `redesigned/data.js` (`preferencesApiBase`), `redesigned/index.html` (tab thông báo), `redesigned/app.js`, `redesigned/glass.css`, `scripts/smoke-test.cjs`, `scripts/e2e-test.cjs` |

**Tài liệu đã có đầy đủ**: `README.md`, `HANDOFF.md` (nhật ký từng phase + cách đưa lên GitHub), `NEXT-STEPS.md` (checklist & lộ trình), `QA-CHECKLIST.md` (kiểm thử/giới hạn; mục 11 Glassmorphism, mục 12 tính cước/soát giấy tờ), `HUONG-DAN-THAO-TAC.md` (hướng dẫn thao tác 1 đơn hàng mẫu + phân bổ FCL/LCL), `AGENT-BRIEF.md` (brief ngắn cho phiên mới), `PROMPT-TIEP-THEO.txt` (prompt A/B/C đã xong + D/E cho việc tiếp theo), `references/glassmorphism-SKILL.md` (nội dung skill), `MANIFEST.txt` (SHA-256).

### Kết quả kiểm thử mới nhất (25/12/2026, sau Phase 1.17; Phase 1.16 đã xong sau đó (25/12/2026))

| Lệnh | Kết quả |
|---|---|
| `node --check redesigned/app.js` / `data.js` | OK |
| `node scripts/smoke-test.cjs` | PASS (assert `glass.css` nạp sau `theme.css`, không nạp `brutal.css`, token glass, không còn màu chart brutal…) |
| `node scripts/e2e-test.cjs` | **PASS 44/44** (Chromium headless; desktop 1440/1280 + mobile 390; gồm 36 kịch bản trước + 6 kịch bản Phase 1.17: notifications, approvals 2 cấp/comment/rút, hash deep-link, settings export/import, persistence/reset, login/logout) |
| `node scripts/glass-audit.cjs` | **PASS 11/11 states** (8 view + modal + drawer + Copilot; độ phủ kính 47–71%) |
| `node scripts/visual-qa.cjs --tag glass` | 8 màn × 3 viewport, `issues: none`, không tràn ngang |
| `node scripts/qa-states.cjs --tag glass` | 28 ảnh trạng thái (gồm 4 ảnh dark-ui + 4 ảnh Phase 1.17: notifications, settings, ship-tasks, login) — tổng **73 ảnh `glass-*`** unique |
| `sha256sum -c MANIFEST.txt` | OK |

---

## 3. Phase 1.8 — Glassmorphism xanh dương nhạt (ĐÃ XONG)

**Yêu cầu của người dùng:** “Chuyển dsh-design-skills thành glassmorphism với màu chủ đạo xanh dương nhạt nhạt nha.”

### 3.1. Đã triển khai

- `redesigned/index.html`: **bỏ** `<link rel="stylesheet" href="brutal.css" />`, **thêm** `<link rel="stylesheet" href="glass.css" />` sau `theme.css`. Thứ tự nạp: `styles.css` → `theme.css` → `glass.css`. `brutal.css` vẫn giữ trong thư mục để rollback.
- `redesigned/glass.css` (~1.000 dòng): override toàn bộ theme trung tính, gồm token glass (`--glass-bg: rgba(255,255,255,0.14)`, `--glass-border`, `--glass-blur: blur(20px)`, `--glass-shadow`), nền, sidebar, topbar, nút, badge, card/KPI, bảng, form, chart, progress, risk/feed, docs/upload/mailbox, vessel tracking, allocation, debit/audit, carrier drawer, vision/camera, workflow, contacts, modal/drawer/overlay, Copilot, toast, responsive mobile.
- **Nền**: `linear-gradient(135deg, #1a4f9c 0%, #2a6cc0 38%, #4a8ad6 70%, #6aa3e6 100%)` + 2 blob sáng (`radial-gradient`) cố định (`background-attachment: fixed`).
- **Card kính**: `background-color: rgba(255,255,255,0.14)` + lớp highlight trắng mờ + lớp tint xanh đậm `rgba(10,38,82,0.36)` để chữ trắng đọc tốt trên nền xanh nhạt; `backdrop-filter: blur(20px) saturate(140%)`; viền `1px solid rgba(255,255,255,0.28)`; bo góc `20px`; shadow `0 8px 32px rgba(8,32,76,0.28)` + inner highlight. Panel lồng nhau dùng glass nhẹ hơn (blur 16px, bo 14px, nền 0.09).
- **Chữ**: trắng `#fff`; muted `rgba(255,255,255,0.8)`; subtle `0.62`; không dùng chữ đen thuần; tiêu đề trang trắng 26px/700, không uppercase.
- **Modal / drawer / Copilot**: glass đậm hơn (tint 0.6, blur 24px, bo 24px, viền 0.34), backdrop blur 8px; chat user bong bóng trắng chữ xanh đậm, AI bong bóng kính.
- **Toast**: glass đậm (tint 0.58), bo 16px, viền trái màu trạng thái nhạt.
- **Chart**: `app.js` đổi toàn bộ SVG OTIF + trend drawer + icon inline: trắng/xanh nhạt, grid `rgba(255,255,255,0.28)`, area `rgba(255,255,255,0.14)`, dự báo `#a9dcff`, tooltip nền `rgba(8,30,68,0.82)`; `.legend-swatch` đồng bộ trong `glass.css`. Icon inline đổi sang `stroke="currentColor"`.
- **Sửa nhỏ**: badge trạng thái trong card phân bổ container không còn hiện `undefined` (`statusLabel || stageLabel || "Đang theo dõi"`).
- **Kiểm thử**: `scripts/smoke-test.cjs` cập nhật sang `glass.css` (và giữ kiểm tra file `brutal.css` còn nguyên để rollback); thêm `scripts/glass-audit.cjs` kiểm computed style: gradient nền, blur ≥15px, card nền trắng rgba alpha <1, viền sáng 1px, bo góc, shadow mềm, không chữ pure black, không panel đặc, không viền đen ≥2px, nút/badge bo tròn, độ phủ kính ≤80%. Kết quả **10/10 states PASS**; độ phủ đo tự động 47–71% (dashboard/docs 59%, audit 47%, carriers 52%, contacts/vision 66%, workflows 63%, modal 71%, drawer 67%, copilot 55%).
- **Ảnh**: `assets/qa/glass-<view>-<width>.png` (7 màn × 3 viewport) + 15 ảnh trạng thái `glass-*`; giữ nguyên `brutal-*`, `after-*`, `before-*`.

### 3.2. Lưu ý kỹ thuật

- **Không nạp `brutal.css` cùng `glass.css`**: brutal.css có reset toàn cục `* { border-radius: 0 !important; background-image: none !important; backdrop-filter: none !important; }` → sẽ phá sạch glassmorphism.
- **Rollback**: bỏ link `glass.css` → về theme ERP trung tính (`theme.css`); hoặc đổi link thành `brutal.css` → về Brutalism.
- Nền xanh được giữ độ đậm vừa đủ để chữ trắng đạt contrast; nếu muốn “nhạt” hơn nữa, sửa gradient + `--glass-tint` trong `glass.css` rồi chạy lại `glass-audit.cjs` + `visual-qa.cjs --tag glass` và kiểm ảnh.
- `backdrop-filter` hoạt động trên Chromium/Edge/Safari; Firefox cần bật/từ phiên bản hỗ trợ đầy đủ. Chưa test thật Firefox/Safari.
- Riêng Phase 1.8 chỉ là CSS overlay + màu SVG; Phase 1.9 (bên dưới) mới thêm logic/dữ liệu tính cước và soát giấy tờ.

### 3.3. Phase 1.9 — Tính cước theo khối lượng vs thể tích & soát giấy tờ đặc biệt (ĐÃ XONG)

**Yêu cầu người dùng:** “Nếu khách hàng đưa packing list hoặc mình tự nhập khối lượng và dài rộng cao hoặc thể tích, nếu khách chưa tính thể tích thì mình nhập D×R×C thì sẽ ra thể tích rồi tự so sánh khối lượng với thể tích cái nào nhiều hơn thì sẽ tính giá dựa theo khối lượng hoặc thể tích. Nếu khách gửi hàng nào cần phải kiểm dịch, kiểm định hoặc giấy phép đặc biệt nào thì mình sẽ cảnh báo còn thiếu giấy tờ.”

**Đã triển khai trong màn Chứng từ XNK & Tracking (2 card mới, glass style):**

1. **`#cargoCalcCard` — Tính cước: khối lượng vs thể tích quy đổi**
   - 4 chế độ quy đổi (`DATA.cargoCalcOptions.modes`): Đường biển LCL `1 CBM = 1.000 kg`; Đường hàng không `6.000 cm³/kg` (`166,67 kg/CBM`); Đường bộ `1 CBM = 333 kg`; Chuyển phát nhanh `5.000 cm³/kg` (`200 kg/CBM`).
   - Chọn cách nhập thể tích: **Khách đã có thể tích (CBM)** hoặc **Nhập D×R×C (cm/kiện)** → tự tính `D×R×C×số kiện / 1.000.000` ra CBM.
   - Nút **“Lấy số liệu từ Packing List”** (`#btnParsePackingList`) đọc ô chứng từ hiện tại (`#docRawInput`) và bóc `Total Cartons` / `Gross Weight` / `Volume CBM` / `D×R×C cm` (nếu có); nút **“Điền số mẫu”** (`#btnSampleCalc`) trả về mẫu SHP-261204 (225 kiện, 7.420 kg, 58,40 CBM, D×R×C 60×40×30 cm).
   - Tính: `trọng lượng thể tích (kg) = CBM × kgPerCbm`; so sánh với khối lượng thực; **bên lớn hơn quyết định cách tính**: nếu thể tích quy đổi lớn hơn → `CBM × đơn giá/CBM`; ngược lại → `kg × đơn giá/kg`. Hiển thị tổng kiện, tổng CBM, khối lượng thực, trọng lượng thể tích, trọng lượng tính cước, cước ước tính (VNĐ), badge cơ sở tính cước (màu xanh dương nhạt / xanh lá nhạt).
   - Input cập nhật trực tiếp (không cần bấm nút), trạng thái lưu trong RAM (`state.cargoCalc`).
2. **`#complianceCard` — Soát kiểm dịch / kiểm định / giấy phép đặc biệt**
   - 13 nhóm hàng (`DATA.cargoProfiles`): động vật sống, động vật & sản phẩm động vật, gỗ & sản phẩm gỗ, thực vật/nông sản tươi, thực phẩm chế biến, thiết bị y tế, thuốc & dược phẩm, hóa chất, dệt may, điện tử/thiết bị điện, đồ chơi trẻ em, sắt thép/kim loại, hàng thường. Mỗi nhóm có danh sách giấy tờ bắt buộc + ghi chú cảnh báo.
   - 17 loại giấy tờ (`DATA.complianceDocTypes`): Commercial Invoice, Packing List, B/L/AWB, C/O, phiếu kiểm nghiệm, kiểm dịch thực vật (Phytosanitary), hun trùng (Fumigation), kiểm dịch động vật/thú y, CITES, ATTP, giấy phép nhập khẩu/lưu hành, GMP, CFS, SDS/MSDS, hợp quy, kiểm định/giám định, chứng nhận chất lượng.
   - Chọn **“Tự nhận diện từ mô tả hàng / chứng từ”** hoặc chọn tay nhóm hàng; tự nhận diện nhóm hàng theo từ khóa trong nội dung chứng từ hiện tại (ví dụ “Men's Cotton Jackets” → Dệt may; “gỗ” → Gỗ & sản phẩm gỗ; “thiết bị y tế” → Thiết bị y tế…).
   - Tự dò giấy tờ đã có từ **nội dung chứng từ (`#docRawInput`) + tên tệp đã tải lên/hộp thư** (ví dụ `INV-2612-88.pdf` → Invoice, `PL-...` → Packing List, `Draft-BL-...` → B/L); hiện badge “Có trong chứng từ/tệp” và khóa checkbox; giấy tờ chưa có hiện đỏ “Còn thiếu”; tick tay được các giấy tờ khách đã có → badge “Đã đánh dấu”, số giấy tờ còn thiếu cập nhật ngay.
   - Banner cảnh báo: “Cần bổ sung N giấy tờ cho nhóm …” kèm danh sách ưu tiên bổ sung; nếu đủ → banner xanh “Đã đủ giấy tờ theo nhóm …”.
3. **Kiểm thử:** smoke PASS (thêm kiểm tra data 4 modes, 13 profiles, 17 doc types, code/class); **E2E 26/26 PASS** (thêm 2 kịch bản: parse Packing List → 58,40 CBM/58.400 kg/thể tích; đổi D×R×C 60×40×30×225 → 16,20 CBM/16.200 kg; nâng khối lượng 20.000 kg → tính theo khối lượng; soát Dệt may thiếu C/O + kiểm nghiệm, Gỗ thiếu kiểm dịch thực vật + hun trùng, tick tay C/O, Thiết bị y tế thiếu giấy phép nhập khẩu); `glass-audit` 10/10 PASS; visual QA `issues: none`; thêm ảnh trạng thái `glass-cargo-calc-1440.png`.
4. **Ảnh hưởng:** `docs` view có thêm card; CSS mới thêm `.calc-form`, `.form-row-3`, `.calc-result`, `.compliance-result`, `.compliance-banner`, `.compliance-item`; glass audit bổ sung `.calc-result`/`.compliance-result`; `qa-states.cjs` thêm bước chụp 1f; `e2e-test.cjs` thêm 2 check (tổng 26).
5. **Lưu ý:** công thức, đơn giá mặc định, nhóm hàng và quy tắc giấy tờ là **mô phỏng** để minh họa luồng; chưa thay thế biểu giá thật/quy định hải quan thật; chưa có mã HS đầy đủ hay OCR thật; dữ liệu nhập lưu RAM, F5 mất.

### 3.4. Phase 1.10 — Cảnh báo cut-off CFS / SI (ĐÃ XONG)

**Yêu cầu người dùng:** “Nếu lô hàng đó chưa cập nhật hàng hoá hoặc chứng từ theo như CFS, SI cutoff thì cảnh báo.”

**Đã triển khai trong màn Chứng từ:**

- **Dữ liệu mới:** `DATA.cutOffDemoNow = "10/12/2026 10:30"` (mốc giờ mô phỏng, không phụ thuộc giờ hệ thống) và `DATA.cutOffDeadlines` (5 lô mẫu):
  - `SHP-261201` (export): CFS `10/12/2026 12:00`, SI `10/12/2026 16:00`; hàng hoá đã cập nhật (có phân bổ container), chứng từ chưa (thiếu C/O, phiếu kiểm nghiệm) → cảnh báo “Sắp đến SI cut-off…”.
  - `SHP-261204` (export): CFS `10/12/2026 12:00`, SI `10/12/2026 16:00`; hàng hoá + chứng từ chưa cập nhật → cảnh báo CFS + SI.
  - `SHP-261211` (export): CFS `15/12/2026 12:00`, SI `15/12/2026 16:00`; chứng từ đã cập nhật, hàng hoá chưa → cảnh báo chưa cập nhật hàng hoá.
  - `IMP-261198` (import, LCL): CFS `28/11/2026 12:00`, SI `27/11/2026 17:00`; hàng hoá (có phân bổ) + chứng từ đã cập nhật → không cảnh báo.
  - `IMP-261202` (import): CFS `02/12/2026 12:00`, SI `01/12/2026 16:00`; hàng hoá chưa cập nhật, chứng từ đã cập nhật, đã qua hạn → cảnh báo đỏ “Quá hạn CFS cut-off…”.
- **Card `#cutOffCard` — “Cảnh báo cut-off CFS / SI — hàng hoá & chứng từ”** (đặt sau 2 card tính cước/soát giấy tờ, trước card phân bổ container):
  - Lọc theo mảng vận hành đang chọn (`#opsSelect`); bảng gồm: Lô hàng/Khách, CFS cut-off (+ đếm ngược “Còn X giờ Y phút” / “Đã qua cut-off…”), SI cut-off (+ đếm ngược), Hàng hoá (badge Đã/Chưa cập nhật), Chứng từ (badge + ghi chú thiếu gì), Cảnh báo, Thao tác.
  - Cách xác định: “Hàng hoá” đã cập nhật nếu lô có phân bổ container trong `state.containerAllocations` (container > 0) hoặc người dùng bấm “Ghi nhận hàng hoá”; “Chứng từ” theo `state.cutOffDocsMarked` (khởi tạo từ `docsUpdated` trong data).
  - Cảnh báo: quá hạn cut-off → đỏ (`is-danger`); còn ≤24 giờ → vàng “Sắp đến … cut-off: chưa cập nhật …”; còn xa → vàng “Chưa cập nhật … (hạn …)”; không thiếu → “Đã cập nhật trước cut-off.”; dòng có cảnh báo được tô nền nhạt (`row-warn`/`row-bad`).
  - Nút **“Ghi nhận hàng hoá”** / **“Ghi nhận chứng từ”** trong dòng (khi còn thiếu): bấm → thêm vào state, cập nhật ngay bảng + badge đầu card (`#cutOffBadge`), toast xác nhận (lưu RAM, mô phỏng).
- **Kiểm thử:** smoke PASS (5 cut-off entries đủ trường, code/class); **E2E 27/27 PASS** (thêm 1 kịch bản: export 3 dòng, SHP-261201 có hàng hoá/thiếu chứng từ → cảnh báo SI; SHP-261204 cảnh báo CFS+SI; bấm ghi nhận chứng từ SHP-261201 → row OK; ghi nhận hàng hoá SHP-261211 → row OK; SHP-261204 vẫn cảnh báo chứng từ; chuyển import → IMP-261202 “Quá hạn”, IMP-261198 không cảnh báo); `glass-audit` 10/10; visual QA `issues: none`; ảnh `glass-cargo-calc-1440.png` (full page) đã chụp lại có card cut-off; tổng 35 ảnh `glass-*`.
- **Lưu ý:** mốc giờ là dữ liệu mẫu (10/12/2026 10:30), không dùng giờ hệ thống thật; trạng thái chứng từ khởi tạo theo dữ liệu mẫu, chưa tự suy ra từ chứng từ thật của từng lô; trạng thái ghi nhận lưu RAM, F5 về mặc định.

### 3.5. Rà soát contrast chữ trên nền (24/12/2026)

**Người dùng hỏi:** “Cái màu chữ có bị chìm so với màu nền không?”

**Đã đo bằng `node scripts/contrast-audit.cjs`** (chụp toàn trang 7 màn, lấy mẫu màu nền thật từ canvas sau khi render, composite màu chữ CSS lên nền, tính tỉ lệ WCAG; ngưỡng AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn):

- **Trước khi sửa:** nhiều chữ bị chìm rõ — nút primary (trắng trên kính trắng mờ) ~2.1–2.4:1; tab-pill lọc ~2.2–2.6:1; header bảng ~2.7–2.9:1; nhãn nhóm sidebar (alpha 0.55) ~2.85:1; mũi tên workflow (0.5) ~2.4:1; chữ phụ 10–11px (0.72–0.8) ~2.7–3.8:1.
- **Đã chỉnh trong `glass.css`:** giữ nền gradient xanh dương nhạt nhưng tối hơn nhẹ ở điểm cuối (`#4080ce → #4f8bd8`); tăng lớp tint của card `--glass-tint 0.36 → 0.54`, sidebar/topbar/active nav tối hơn; nút primary/outline/soft-danger & badge & tab-pill & th có thêm lớp tint xanh đậm; `.copilot-fab`, `.contact-tag`, `.score-pill`, `.mail-attachment` tối hơn; nâng alpha toàn bộ chữ phụ/nhãn (0.5–0.8 → 0.84–0.98), `--text-muted 0.8 → 0.9`, `--text-subtle 0.62 → 0.8`; chữ thang đo SVG chart `0.72 → 0.9`; màu chữ cảnh báo/nguy hiểm sáng hơn.
- **Sau khi sửa (đo lại lúc đó 7 màn; sau Phase 1.11 là 8 màn — 31/1.483 dưới AA, đều ≥4.03:1):** **0 phần tử dưới 3:1** ở cả 7 màn; dashboard/audit/carriers/contacts đạt AA toàn bộ (worst 4.57–4.94:1); docs còn 17 nhãn nhỏ 4.36–4.49:1; vision còn 4 số tiền nhỏ 4.09–4.27:1; workflows còn 1 badge 4.46:1. Tổng còn 22/1.155 phần tử chữ sát dưới ngưỡng AA (đều ≥4.09:1, chữ 10–12px). Ảnh `glass-*` đã chụp lại; `glass-audit` 10/10, E2E 27/27, visual QA `issues: none`.
- **Ghi chú:** phép đo là xấp xỉ (mẫu nền theo vùng của phần tử cha gần nhất có nền, không thay thế audit thủ công/screen reader); nền kính mới đậm hơn một chút nên trông “xanh dương sâu” hơn trước, vẫn giữ tông xanh dương nhạt ở nền/nền blob. Muốn nhạt lại: giảm `--glass-tint` + tăng alpha chữ, rồi chạy lại `node scripts/contrast-audit.cjs`.

### 3.6. Phase 1.11 — Nghiệp vụ lõi: lô hàng, booking, báo giá, hải quan, hóa đơn, công việc & duyệt (ĐÃ XONG)

**Yêu cầu người dùng:** “Bổ sung nghiệp vụ lõi” (sau khi xem danh sách chức năng hiện có).

**Đã triển khai màn thứ 8 `Lô hàng & Booking` (`data-view="shipments"`, badge `#navShipmentCount`):**

- **Dữ liệu mới trong `data.js`:** `shipmentStages` (8 chặng) và `coreShipments` (5 hồ sơ mẫu):
  - `SHP-261201` — xuất khẩu, chặng Đang vận chuyển, booking đã xác nhận, báo giá chấp nhận, tờ khai đã thông quan, hóa đơn đã phát hành chưa thu, 2 việc còn mở, 1 duyệt đã xong.
  - `SHP-261204` — xuất khẩu, chặng Chuẩn bị chứng từ, booking đã xác nhận, báo giá chấp nhận, tờ khai nháp, chưa phát hành hóa đơn, 1 yêu cầu duyệt tờ khai đang chờ.
  - `SHP-261211` — xuất khẩu, chặng Booking, booking “Đã gửi hãng tàu” (chưa xác nhận), báo giá đã gửi khách, 1 yêu cầu duyệt báo giá đang chờ.
  - `IMP-261198` — nhập khẩu LCL, chặng Đã đóng lô, mọi bước hoàn tất, hóa đơn đã thu đủ.
  - `IMP-261205` — nhập khẩu, chặng Hải quan, tờ khai đã nộp chờ bổ sung C/O.
- **Màn danh sách:** 4 KPI (tổng lô, đang xử lý, yêu cầu chờ duyệt, công nợ phải thu), tìm kiếm theo mã/khách/tuyến/booking/HS/người phụ trách, lọc theo chặng, bảng 7 cột (lô/khách, tuyến/phương thức, chặng, booking·báo giá, hải quan·hóa đơn, công việc, thao tác). Nút **“+ Thêm lô hàng”** mở modal thêm/sửa.
- **CRUD lô hàng:** form gồm mảng vận hành, khách hàng (bắt buộc), tuyến (bắt buộc), dịch vụ, phương thức, Incoterm, người phụ trách, ETD/ETA (bắt buộc dd/mm/yyyy), hàng hoá, HS Code, số kiện, gross kg, CBM, ghi chú; validate lỗi tại chỗ (`#sfError`); mã mới tự sinh theo mảng (`SHP-`/`IMP-`/`DOM-` + số tăng dần, bắt đầu 261231); khi tạo mới cũng thêm dòng vào `DATA.shipments` (queue Dashboard) và đồng bộ khi sửa; khi xoá cũng xoá dòng queue tương ứng. Xoá lô đang chọn tự chọn lô khác.
- **Hồ sơ chi tiết 6 tab** (`state.shipTab`):
  1. **Tổng quan:** meta lô (khách, tuyến, phương thức, Incoterm, ETD/ETA, owner, hàng/HS, kiện/kg/CBM, cập nhật) + tóm tắt trạng thái Booking/Báo giá/Hải quan/Hóa đơn/Công việc + ghi chú lô.
  2. **Booking:** trạng thái (Nháp / Đã gửi hãng tàu / Đã xác nhận / Đã hủy), hãng tàu, số booking, tàu, chuyến, ETD/ETA, SI/CFS cut-off, danh sách container dự kiến (thêm/xoá dòng), ghi chú; nút “Lưu booking”.
  3. **Báo giá:** số báo giá, trạng thái (Nháp / Đã gửi khách / Khách chấp nhận / Khách từ chối), hiệu lực, ghi chú; bảng dòng phí thêm/xoá/sửa (mô tả, số lượng, đơn vị, đơn giá, thành tiền), tổng VNĐ tự tính; nút “Lưu báo giá”.
  4. **Tờ khai hải quan:** số tờ khai, loại (Xuất khẩu/Nhập khẩu/Tạm nhập tái xuất/Chuyển cửa khẩu), chi cục, trạng thái (Nháp / Đã nộp / Kiểm hóa / Đã thông quan / Bị trả), ngày nộp, ngày thông quan, ghi chú.
  5. **Hóa đơn & thanh toán:** số hóa đơn, ngày phát hành, hạn thanh toán, giá trị, ghi chú; trạng thái tự suy (Chưa phát hành / Chưa thanh toán / Thanh toán một phần / Đã thanh toán); bảng lịch sử thanh toán thêm/xoá; form ghi nhận thanh toán (ngày, số tiền, phương thức, mã tham chiếu) và nút **“Thu đủ [số còn lại]”**; khi lưu hóa đơn/thêm/xoá thanh toán, `paidAmount` tính lại từ danh sách payments.
  6. **Công việc & duyệt:** danh sách task (checkbox hoàn thành, người phụ trách, hạn, xoá), form thêm task; danh sách yêu cầu duyệt (loại Duyệt báo giá / Duyệt tờ khai hải quan / Duyệt thanh toán / Khác, nội dung, người yêu cầu, trạng thái Chờ/Đã duyệt/Từ chối) với nút **Duyệt / Từ chối**; duyệt báo giá → `quote.status = accepted`, từ chối → `rejected`; duyệt tờ khai → `customs.status = submitted` (nếu đang nháp) + ngày nộp, từ chối → về `draft`; form gửi yêu cầu duyệt mới. Người xử lý ghi “Điều phối viên”, ngày xử lý lấy mốc mô phỏng 10/12/2026.
- **Chuyển chặng (8 bước)** nút “Chuyển chặng tiếp” và “Lùi chặng” trên đầu hồ sơ; stepper đánh dấu chặng đã qua/đang ở:
  - `new → booking`: không điều kiện.
  - `booking → docs`: booking phải “Đã xác nhận”.
  - `docs → customs`: phải có số tờ khai hải quan.
  - `customs → transit`: tờ khai phải “Đã thông quan”.
  - `transit → delivered`: không điều kiện.
  - `delivered → billed`: phải có số hóa đơn + giá trị > 0.
  - `billed → closed`: `paidAmount >= amount` (thu đủ).
  - Khi thiếu điều kiện: giữ nguyên chặng, toast nêu rõ lý do (ví dụ “booking chưa được hãng tàu xác nhận”, “chưa nhập số tờ khai hải quan”…).
- **Kiểm thử:** smoke PASS (8 stage, 5 hồ sơ, sub-record, code/class, nav item); E2E **30/30 PASS** — thêm 3 kịch bản:
  1. danh sách/tìm kiếm/lọc, validate form thêm, tạo lô `SHP-261231` (badge 6), sửa tên khách, xoá về 5 (badge 5);
  2. sửa booking, thêm/xoá dòng báo giá (225.500.000 → 226.500.000 VNĐ → về 4 dòng), lưu tờ khai, thêm/tick task, duyệt yêu cầu tờ khai → `customs.status = submitted`, phát hành hóa đơn + trả đủ → “Đã thanh toán”, còn lại 0;
  3. chặn chuyển chặng (SHP-261211 booking chưa xác nhận), tạo lô `IMP-261232` đi đủ 8 chặng (new → booking → docs → customs → transit → delivered → billed → closed) kèm kiểm tra điều kiện ở từng bước, rồi xoá dọn dữ liệu.
- `glass-audit` **11/11 states** (thêm màn shipments, coverage 65%), visual QA `issues: none` (8 màn), `qa-states` thêm `glass-shipments-1440.png`; ảnh `glass-shipments-1280/1440/390.png`; tổng 38 ảnh `glass-*` unique.
- **Lưu ý:** toàn bộ dữ liệu lưu RAM (F5 mất); chưa có DB/auth/RBAC/audit log thật; “Điều phối viên” chỉ là nhãn; chưa có PDF báo giá/hóa đơn; approval chưa có lịch sử bất biến; dữ liệu mẫu có thể không khớp hoàn toàn với các màn khác (queue Dashboard chỉ đồng bộ khi sửa/tạo/xoá qua màn này).

### 3.7. Phase 1.12 — Phân quyền mô phỏng Quản trị / Nhân viên (ĐÃ XONG)

**Yêu cầu người dùng:** “Thêm phân quyền quản trị, nhân viên.”

**Đã triển khai:**
- **Dữ liệu (`data.js`):** `authRoles` gồm `admin` (“Quản trị”, permissions `["*"]` — toàn quyền) và `staff` (“Nhân viên”, 12 quyền: `shipment.view/create/edit`, `booking.edit`, `quote.edit`, `customs.edit`, `task.manage`, `approval.request`, `contacts.edit`, `container.edit`, `cutoff.mark`, `compliance.mark`); `authUsers` 3 người mẫu: `u-admin` Trần Minh Quân (Quản trị), `u-staff-ha` Nguyễn Thu Hà, `u-staff-lan` Vũ Thị Lan (Nhân viên); `authPermissions` 20 quyền có nhóm/nhãn để dựng ma trận.
- **UI:** sidebar footer thêm hộp **“Người dùng mô phỏng”** (`#authBox`, `#authUserSelect`, nút `#btnAuthInfo` “Xem quyền”, ghi chú `#authPermNote`); topbar thêm badge vai trò hiện tại `#authRoleBadge` (“Quản trị” vàng / “Nhân viên” xanh). Mặc định `state.currentUserId = "u-admin"`; đổi select → `switchAuthUser()` cập nhật badge, ghi chú, render lại màn hiện tại + toast. F5 quay lại Quản trị (lưu RAM). Modal “Xem quyền” là bảng 20 dòng × 2 vai trò (Có / —) kèm ghi chú mô phỏng.
- **Quyền Nhân viên:** xem tất cả bảng; tạo/sửa lô hàng; sửa booking, báo giá (thêm/xoá dòng phí), tờ khai hải quan; thêm/tick/xoá công việc; gửi yêu cầu duyệt; thêm/sửa liên hệ; thêm/sửa container; tick giấy tờ tuân thủ; ghi nhận hàng hoá/chứng từ ở card cut-off; chạy đối soát Debit Note; chạy thử workflow; upload/tra cứu tàu.
- **Chỉ Quản trị:** xoá lô hàng; xoá liên hệ; xoá container; sửa hóa đơn (số/ngày/giá trị) & ghi nhận/xoá thanh toán/“Thu đủ”; duyệt/từ chối yêu cầu duyệt; chốt duyệt Debit Note; bật/tắt workflow.
- **Thực thi phía UI:** nút bị `disabled` + `title` lý do (`.ship-delete-btn`, `.contact-delete-btn`, `.alloc-delete-btn`, `#btnApproveDn`, `.wf-toggle`); tab Hóa đơn hiện banner “Chỉ Quản trị được sửa hóa đơn & ghi nhận thanh toán” + toàn bộ ô/nút bị khoá; tab Công việc & duyệt hiện nhãn “Chỉ Quản trị được duyệt” thay cho nút Duyệt/Từ chối; form modal/select vẫn mở cho phép nhân viên tạo/sửa lô hàng, task, liên hệ, container.
- **Thực thi trong handler:** thêm `currentAuthUser()`, `currentAuthRole()`, `can(perm)`, `requirePermission(perm, actionLabel)` (toast nêu vai trò hiện tại & chỉ Quản trị được làm); chèn guard vào `openShipmentForm`, `deleteCoreShipment`, lưu booking/báo giá/tờ khai/hóa đơn, thêm/xoá thanh toán, task, gửi yêu cầu duyệt, duyệt/từ chối, `deleteContact`, `openContactForm`, `openContainerForm`, `deleteContainer`, chốt duyệt Debit Note, toggle workflow. Người xử lý yêu cầu duyệt đổi từ nhãn “Điều phối viên” → tên người dùng hiện tại.
- **CSS (`glass.css`):** `.auth-box`, `.auth-box[data-role="admin"]`, `.auth-box-head`, `.auth-info-btn`, `.auth-select`, `.auth-box-note`, `.role-lock-note`, `.perm-table`, `:disabled` cho form/switch (opacity 0.62 / con trỏ not-allowed).
- **Kiểm thử:** smoke PASS (roles/users/permissions: admin wildcard, staff 12 quyền, không có quyền cấm; 8 chuỗi guard; index hooks; CSS/JS). E2E **31/31 PASS** (thêm 1 kịch bản RBAC: mặc định Quản trị, mở ma trận quyền, chuyển `u-staff-ha` → 5 nút xoá lô disabled, sửa lô/booking/báo giá/tờ khai vẫn bật, hóa đơn read-only + banner, duyệt bị khoá ở SHP-261211, thêm task vẫn được, xoá liên hệ/container bị khoá, workflow toggle bị khoá nhưng chạy thử được, chạy đối soát Debit Note được nhưng nút chốt duyệt bị khoá; chuyển lại `u-admin` → mở khoá; reload reset về Quản trị). `glass-audit` 11/11, visual QA `issues: none`, `qa-states` thêm `glass-permission-matrix-1440.png` (18 state, 39 ảnh glass). Contrast: 8 màn, 0 dưới 3:1, 39/1.515 nhãn nhỏ dưới AA (≥4.03:1).
- **Lưu ý:** đây là phân quyền **mô phỏng phía trình duyệt** (client-side), không phải đăng nhập/bảo mật thật; chưa có backend/DB/session; người dùng có thể sửa JS để vượt qua — chỉ phù hợp demo. Chưa có phân quyền theo từng bản ghi (owner), chưa có đăng nhập, chưa có audit log hành động.

---

### 3.8. Phase 1.13 — Hoàn thiện hồ sơ lô hàng: số chứng từ tự động, in PDF, CSV, lịch sử thao tác (ĐÃ XONG)

**Yêu cầu người dùng:** “Tiếp tục thực hiện công việc còn dang dở.”

**Đã triển khai:**
- **Tự sinh số chứng từ:** `autoCoreDocNumber(kind)` + `coreAllDocNumbers()`; bộ đếm chung `state.nextDocSeq = 101`; tiền tố `BKG-2612-`, `QT-2612-`, `TK-2612-`, `INV-2612-` + số 3 chữ số, bỏ qua số đã tồn tại. Sinh khi lưu nếu trường trống: booking `bk.bookingNo`, quote `q.quoteNo`, customs `c.declarationNo`, invoice `inv.invoiceNo` (chỉ khi `inv.amount > 0`). Placeholder “Để trống sẽ tự sinh” ở các ô số; ghi chú trong từng tab.
- **In / Lưu PDF báo giá & hóa đơn:** `openPrintDoc(shipId, "quote" | "invoice")` dựng phiếu trắng `#printArea.print-doc` trong modal (tiêu đề công ty, số, khách, tuyến, mode/dịch vụ, Incoterm, ETD/ETA; bảng dòng phí; tổng; ghi chú; footer “Bản mô phỏng — không có giá trị pháp lý”; hóa đơn thêm trạng thái, đã thu/còn lại, lịch sử thanh toán). Nút `#btnPrintQuote` (tab Báo giá), `#btnPrintInvoice` (tab Hóa đơn; disabled nếu chưa có số HĐ), `#btnDoPrint` gọi `window.print()`, `#btnClosePrint` đóng. CSS `.print-doc`, `.print-table`, `.print-doc-grid`, `.print-summary`, `.print-foot` + `@media print` (chỉ hiện `#printArea`, ẩn phần còn lại, nền trắng chữ đậm); responsive mobile thu 1 cột.
- **Xuất CSV lô hàng:** `exportCoreShipmentsCsv()` gắn nút `#btnExportShipments`; xuất các dòng đang lọc/tìm kiếm, file `lo-hang.csv`, UTF-8 BOM, 25 cột (mã, mảng, khách, tuyến, mode, dịch vụ, Incoterm, ETD/ETA, owner, chặng, trạng thái + số booking/báo giá/tờ khai/hóa đơn, tổng báo giá, giá trị HĐ, đã thu, còn lại, công việc, chờ duyệt), escape CSV chuẩn; toast số dòng đã xuất.
- **Lịch sử thao tác:** `DATA.coreAuditLog` 6 mục mẫu + `state.coreAuditLog`; `logCoreAction(shipmentId, action, detail)` thêm mục với `time: coreNowStamp()` (giờ thật), `user/role` theo người dùng mô phỏng hiện tại, `action`, `detail`; gọi ở: tạo/sửa/xoá lô, lưu booking/báo giá/tờ khai/hóa đơn, ghi nhận/xoá thanh toán, thêm/tick/xoá task, gửi yêu cầu duyệt, duyệt/từ chối, chuyển/lùi chặng. Tab **“Lịch sử”** (`data-ship-tab="history"`, `renderShipHistoryTab`) liệt kê mới nhất trước, badge vai trò, giới hạn 500 mục, lưu RAM.
- **Kiểm thử:** smoke PASS (seed audit + code/style hooks); E2E **33/33 PASS** — thêm 2 kịch bản:
  1. `shipment automation`: tạo lô mới → tab Lịch sử có “Tạo lô hàng”/“Trần Minh Quân”; lưu booking (status confirmed, không nhập số) → `BKG-2612-101`; thêm dòng phí + lưu báo giá không nhập số → `QT-2612-xxx`; lưu tờ khai trống → `TK-2612-xxx`; lưu hóa đơn giá trị 1.000.000 trống số → `INV-2612-xxx`; lịch sử có đủ “Lưu booking/báo giá/tờ khai/hóa đơn” + số tự sinh; xoá lô dọn dữ liệu.
  2. `shipment output`: SHP-261201 → tab Báo giá bấm In → modal “In báo giá” có `QT-2612-001`, “Ocean freight HPH → LAX”, 101.500.000 VNĐ, SHP-261201, “Bản mô phỏng”; stub `window.print` và bấm `#btnDoPrint` → xác nhận được gọi; tab Hóa đơn bấm In → “In hóa đơn”, `INV-2612-001`, “Còn lại”; xuất CSV → toast CSV, đọc blob có header “Mã lô”, `SHP-261201`, `IMP-261198`.
- `glass-audit` 11/11; visual QA 8 màn `issues: none`; `qa-states` thêm `glass-quote-print-1440.png` (19 state, 40 ảnh glass); contrast 8 màn 0 dưới 3:1, 39/1.515 nhãn nhỏ dưới AA (≥4.03:1).
- **Lưu ý:** in PDF dùng hộp thoại In của trình duyệt (chưa có thư viện PDF nhúng); số chứng từ tự sinh phục vụ demo, vẫn cho nhập số thật nhưng chưa validate định dạng số thật; lịch sử lưu RAM/không bất biến, chưa có audit log máy chủ; CSV xuất theo bộ lọc hiện tại, chưa có import ngược; phiếu in không có chữ ký số/logo file.

---

### 3.9. Phase 1.14 — Nhập CSV lô hàng, gợi ý báo giá từ Rate Card, xuất CSV lịch sử, dọn dữ liệu mẫu (ĐÃ XONG)

**Yêu cầu người dùng:** “Giờ thực hiện tiếp công việc còn tồn.”

**Đã triển khai:**
- **Nhập CSV lô hàng:**
  - UI: nút `#btnImportShipments` (mở hộp chọn tệp) + `#shipCsvInput` (hidden, accept `.csv`), nút `#btnTemplateShipments` (tải `mau-nhap-lo-hang.csv` 16 cột + 1 dòng ví dụ) trong toolbar màn Lô hàng & Booking. Yêu cầu quyền `shipment.create` (cả hai vai trò).
  - `parseCsvText()`: parser RFC4180 đơn giản (BOM, dấu ngoặc kép, `""`, comma/newline trong ô); `resolveOpsIdFromCsv()` nhận `opsId`, tên hoặc shortName; `isValidDdMmYyyy()` kiểm tra ngày thực (dùng chung với form tạo/sửa lô).
  - Cột bắt buộc: Khách hàng, Tuyến, ETD, ETA (dd/mm/yyyy); tuỳ chọn: Mã lô, Mảng, Phương thức, Dịch vụ, Incoterm, Người phụ trách, Hàng hoá, HS Code, Số kiện, Gross kg, CBM, Ghi chú. Thiếu cột → modal lỗi; từng dòng kiểm tra: thiếu Khách/Tuyến, ngày sai/không tồn tại, Mảng không hợp lệ, số âm/không phải số, Mã lô sai định dạng hoặc trùng với hồ sơ/queue; dòng lỗi bỏ qua, các dòng còn lại vẫn nhập.
  - `importShipmentsFromFile()`: tạo hồ sơ đầy đủ sub-record mặc định, `stage: "new"`, chuyển mới (không nhập sub-record từ file), đồng bộ queue `DATA.shipments`, ghi lịch sử “Nhập CSV lô hàng”, chọn lô đầu tiên vừa nhập, mở modal **“Kết quả nhập CSV lô hàng”** (số dòng dữ liệu/thành công/lỗi; bảng Dòng + Lý do; danh sách lô đã nhập); toast; badge cập nhật; lưu RAM; giới hạn 2 MB, chỉ `.csv`.
- **Gợi ý báo giá từ Rate Card:** `DATA.rateCardTemplates` 8 mẫu (FCL 20'DC, 40'HC, 2/3/4×40'HC, LCL, Air freight, Road) gồm đơn giá ocean/THC/CFS/ chứng từ, hiệu lực, ghi chú; `findRateCardForShip`, `buildRateCardQuote` (FCL theo số container; LCL theo `cbm`; Air theo `grossKg`; Road trọn chuyến); tab Báo giá hiện ghi chú rate card khớp mode + nút `#btnQuoteFromRateCard` “Điền từ rate card” (disabled nếu không có mẫu); bấm → thay toàn bộ `quote.items` bằng dòng phí rate card, ghi chú “Sinh từ rate card Q4/2026 — …”, ghi lịch sử “Điền báo giá từ rate card”, toast tổng; cần `quote.edit`. Kiểm chứng SHP-261211: 237.500.000 → 225.500.000 VNĐ (4×52.000.000 + THC + chứng từ + CFS).
- **Xuất CSV lịch sử:** nút `#btnExportShipHistory` trong tab Lịch sử → `lich-su-<mã lô>.csv` (UTF-8 BOM; Thời gian, Người dùng, Vai trò, Mã lô, Hành động, Chi tiết).
- **Dọn dữ liệu mẫu:** tracking ops-export SHP-261201 sửa ETD 12/12 → 14/12/2026, ETA 04/01 → 06/01/2027 (khớp queue/core/risk Roll tàu +48h); Debit Note #DN-2026-089 đổi tiêu đề tuyến `HPH → LAX` → `CMT → SAV` (khớp SHP-261211).
- **Kiểm thử:** smoke PASS (8 rate card + helper/hook); E2E **35/35 PASS** — thêm 2 kịch bản: (1) tải mẫu CSV đọc blob có header; nhập CSV 5 dòng (2 hợp lệ: 1 dòng để trống Mã lô + 1 dòng SHP-261398; 3 lỗi: ngày 32/13/2026, thiếu Khách hàng, trùng SHP-261201) → modal báo “Dòng lỗi / bỏ qua (3)” + đủ lý do, bảng 7 lô, badge 7, chọn “Công ty CSV A”, xoá 2 lô nhập → về 5, badge 5; (2) mở SHP-261211 tab Báo giá thấy tổng 237.500.000 + ghi chú rate card, bấm Điền từ rate card → tổng 225.500.000, ghi chú “Sinh từ rate card”, đơn giá ocean đầu tiên 52.000.000, tab Lịch sử có “Điền báo giá từ rate card”, xuất CSV lịch sử đọc blob có “Thời gian”, “Hành động”, “Gửi yêu cầu duyệt”, SHP-261211.
- `glass-audit` 11/11; visual QA 8 màn `issues: none`; `qa-states` thêm `glass-quote-ratecard-1440.png` (20 state, 41 ảnh `glass-*`); contrast 8 màn 0 dưới 3:1, 39/1.519 dưới AA (≥4.03:1).
- **Lưu ý:** nhập CSV chỉ tạo lô cơ bản (không nhập booking/báo giá/tờ khai/hóa đơn/task/duyệt/stage từ tệp); chưa hỗ trợ `.xlsx`; rate card cố định trong `DATA.rateCardTemplates`, chưa chỉnh trên UI, chưa theo tuyến/hãng tàu thực; “Điền từ rate card” thay thế dòng phí hiện tại không hỏi xác nhận; lịch sử xuất theo đúng lô, lưu RAM, chưa có localStorage; dữ liệu mẫu vẫn còn lệch sâu ở tracking ops vs queue (mode/ngày của một số lô, KPI tĩnh).

---

### 3.10. Phase 1.15 — Nút đổi giao diện Sáng / Tối / Theo hệ thống (ĐÃ XONG)

**Yêu cầu người dùng:** “Tôi muốn thêm nút đổi giao diện, light, dark, bạn đề xuất cho tôi” → chốt Phương án A gốc: Sáng = xanh kính hiện tại, Tối = đen kính, Theo hệ thống = tự đổi Sáng/Tối.

**Đã triển khai:**
- **UI topbar:** `.theme-switch` (`#themeSwitch`) gồm nút icon `.btn.theme-toggle#btnThemeToggle` (aria-haspopup, aria-expanded, aria-label mô tả mode + hiển thị thực tế; icon mặt trời/mặt trăng đổi theo theme hiệu lực; chấm nhỏ khi mode “Theo hệ thống”) và popover `#themeMenu` 3 `.theme-option[role="menuitemradio"]` `data-theme-mode="light|dark|system"` (Sáng — “Xanh kính hiện tại”, Tối — “Đen kính”, Theo hệ thống — “Tự đổi Sáng/Tối”); click ngoài/Esc đóng, focus-visible, `aria-checked` theo mode.
- **JS (`app.js`):** `THEME_STORAGE_KEY='logiai-theme'`, `THEME_MODES`, `THEME_LABELS`, `THEME_ICONS`; `readThemeMode()` (mặc định light), `systemPrefersDark()` (`matchMedia`), `resolveThemeFor(mode)`, `applyThemeMode(mode)` (đặt `html[data-theme]` + `data-theme-mode`, lưu localStorage, cập nhật `meta[name=theme-color]` light `#1a4f9c` / dark `#05080f`, gọi `updateThemeUI`), `updateThemeUI` (đổi icon/aria/menu active), `initThemeUI` (gọi lúc init; gắn listener `prefers-color-scheme` change cho mode system + toast; đóng menu bằng click ngoài/Esc).
- **Chống nháy FOUC:** script inline trong `<head>` đọc localStorage và đặt `html[data-theme]`/`data-theme-mode` trước khi CSS nạp (mặc định light nếu chưa chọn / lỗi). `<meta name="theme-color" id="metaThemeColor">`.
- **Theme Tối (đen kính):** phần cuối `glass.css`: `html[data-theme="dark"]` khai báo lại `color-scheme: dark`, token `--glass-*`, `--glass-tint*` (đen), `--gradient-bg` (đen `#05080f → #0a1524 → #0f1f36 → #070d17`), legacy tokens, token chart; overrides: `html/body` nền gradient đen + radial xanh mờ; card/kpi/wf/etc. `background-color rgba(255,255,255,.07)` + tint đen `.34` + border trắng `.14` + shadow đen; `.kpi-card.highlight-ai`; modal/drawer/copilot/toast; backdrop `.62` đen; sidebar/topbar; nav active/hover; tab; project selector; select/textarea/input/form-input/copilot input + `option` nền `#0b1628`; focus; `th` & row hover; modal header/footer; auth box; theme menu; `.print-doc/.print-table` được ép nền trắng/chữ navy lại (in luôn trắng). Theme Sáng giữ nguyên.
- **Chart SVG:** `renderOtifChartSVG` (grid/label/dot fill-stroke/area/target/line/forecast/tooltip) và sparkline drawer nhà vận chuyển chuyển sang `var(--chart-*)`; `:root` khai báo token chart màu cũ, theme Tối ghi đè (label sáng, line `#eef8ff`, forecast `#7cc4ff`, dot stroke `#1b4f8f`, area xanh nhạt, tip nền đen).
- **Scripts QA:** `glass-audit.cjs`, `contrast-audit.cjs`, `visual-qa.cjs` thêm `--theme dark` (đặt localStorage + reload; visual-qa ghi file `glass-dark-<view>-<width>.png` + `qa-report-glass-dark.json`); `qa-states.cjs` thêm 4 state tối: dashboard full-page, quote print preview (giấy trắng), theme menu mở, permission matrix → `glass-dark-ui-*.png`. `contrast-audit.cjs` thêm fallback cho trường hợp glyph chữ đậm chiếm bucket nền (heading dài bị sample nhầm nền trắng ở dark) — không đổi kết quả theme Sáng (vẫn 39 nhãn nhỏ dưới AA, ≥4.03:1).
- **Kiểm thử:** `node --check` OK; smoke PASS (hook index, `THEME_STORAGE_KEY/readThemeMode/resolveThemeFor/applyThemeMode/initThemeUI/updateThemeUI`, chart tokens, CSS dark selectors/tokens); E2E **36/36 PASS** — kịch bản mới: mặc định Sáng → mở menu 3 mục → chọn Tối (data-theme/mode, localStorage, cardBg `rgba(255,255,255,.07)`, body gradient) → reload vẫn Tối → in báo giá trong dark vẫn nền `rgb(247,251,255)` → `Emulation.setEmulatedMedia` dark + chọn Theo hệ thống → hiển thị Tối; đổi emulated light → hiển thị Sáng; chọn lại Sáng + reload. `glass-audit --theme dark` **11/11**; `visual-qa --tag glass --theme dark` `issues: none`; `contrast-audit --theme dark` **0 dưới AA / 0 dưới 3:1** trên 8 màn (thấp nhất ~5.63:1; đối chiếu Sáng 39/1.519 dưới AA, 0 dưới 3:1); `qa-states` 24 ảnh trạng thái, tổng **69 ảnh `glass-*`**.
- **Lưu ý:** theme lưu riêng từng máy/trình duyệt (`localStorage`), không đồng bộ qua GitHub; theme Tối là block override + token ở cuối `glass.css`, không tách file riêng; một số trang trí alpha trắng của theme Sáng vẫn giữ; “Theo hệ thống” chỉ theo `prefers-color-scheme`; không có tuỳ chỉnh màu nhấn riêng; script QA chưa tự chạy 2 theme trong 1 lệnh (phải truyền `--theme dark`).

---

### 3.11. Phase 1.17 — Trải nghiệm vận hành & nền tảng (ĐÃ XONG)

**Yêu cầu người dùng:** “Phase 1.17 — Trải nghiệm vận hành & nền tảng” (sau khi Phase 1.16 mới chuẩn bị sơ bộ và được gác lại để code sạch).

**Đã triển khai:**
- **Trung tâm thông báo:** `#btnNotifications` (chuông) + `#notifBadge` + panel `#notifPanel` (fixed dưới topbar, nền gần đục để đọc rõ, có style dark). Nguồn thông báo tự tính qua `buildNotifications()`: yêu cầu duyệt `pending` (badge “Duyệt 2 cấp” nếu >1 cấp + trạng thái cấp), hóa đơn đã phát hành còn nợ, cut-off cảnh báo theo mảng hiện tại (dùng `computeCutOffRows()`); badge đếm chưa đọc, `#notifSummary`; click → `handleNotificationClick` thêm id vào `state.notifReadIds`, đóng panel, `openCoreShipmentTab(shipId, tab)` hoặc chuyển màn Chứng từ + cuộn `#cutOffCard`; `#btnMarkAllNotifs` đọc tất cả; Esc/click ngoài đóng; cập nhật badge ở cuối mỗi `renderView`.
- **Duyệt nâng cao:** `approvalReqLevels` (mặc định 2 cho “Duyệt thanh toán”, 1 cho loại khác), `approvalDoneLevels`, `approvalStatusInfo`; UI tab Công việc & duyệt hiển thị badge trạng thái (Chờ duyệt / Chờ duyệt cấp 1/2, 2/2 / Đã duyệt / Từ chối / Đã rút), log cấp duyệt, nút “Duyệt cấp x/y”, “Từ chối”, “Rút yêu cầu” (người gửi hoặc Quản trị), khối bình luận (người + badge vai trò + thời gian + nội dung) + ô nhập/nút Gửi/Enter; xử lý trong handler: duyệt cấp 1 giữ `pending` + ghi `levelLogs`, duyệt cấp 2 mới hoàn tất + side-effect quote/customs; rút → `withdrawn`; bình luận ghi lịch sử “Bình luận yêu cầu duyệt”. Seed: `ap-201-2` (thanh toán 2 cấp, pending) cho SHP-261201, comment mẫu ở `ap-204-1`; tạo approval mới tự set `requiredLevels`/`approvedLevel`/`comments`.
- **Hash deep-link:** `buildAppHash` (`#/<view>/<ship>/<tab>?ops=&stage=&q=&group=`), `syncHashToLocation` (history.replaceState ở cuối `renderView`), `parseAppHash`, `applyHashStateFromLocation` (gọi trong init + listener `hashchange`); áp dụng view, ops, lô, tab hồ sơ, lọc chặng + tìm kiếm lô, lọc nhóm + tìm kiếm danh bạ; hash lạ bị bỏ qua, không làm trắng app; F5/share link giữ đúng màn/lô/tab/bộ lọc.
- **Persistence & backup:** prefs `logiai-prefs-v1` + state `logiai-state-v1`; mặc định **tắt**; `snapshotAppState` gồm lô hàng, audit log, liên hệ, phân bổ container, counters, cut-off/compliance sets, DN audit/approved, notifications đã đọc, queue `DATA.shipments`, trạng thái active workflow…; `applyAppSnapshot` kiểm version 1; `persistAppState` gọi ở cuối `renderView` khi bật; tự khôi phục lúc init; **Xuất JSON** (`exportAppState`, file `logiai-backup-<ngày>.json`), **Nhập JSON** (`importAppStateFile`, validate version/cấu trúc, refresh UI), **Khôi phục dữ liệu mẫu** (`resetDemoState` dùng `INITIAL_DATA_SNAPSHOT` chụp đầu script, reset DATA + state + counters + select + theme giữ nguyên, confirm trước khi chạy).
- **Cài đặt:** link `#btnSettings` trong hộp người dùng (sidebar) mở modal “Cài đặt & dữ liệu”: bật/tắt tự lưu localStorage, Xuất/Nhập JSON, Khôi phục dữ liệu mẫu; thông tin giao diện hiện tại, Ngôn ngữ Tiếng Việt (VI), ngày dd/mm/yyyy, tiền VND, múi giờ Asia/Ho_Chi_Minh (GMT+7) — cố định trong demo; thông tin tài khoản mô phỏng.
- **Đăng nhập/đăng xuất mô phỏng:** `#btnLogout` trong hộp người dùng → overlay `#loginOverlay` (chọn `#loginUserSelect`, `#btnLoginSubmit`); `logoutSimulated`/`loginSimulated`/`applyLoggedInUI`/`initLoginUI`; phiên lưu RAM (F5 về Quản trị), đồng bộ select sidebar + badge vai trò topbar; vẫn giữ select đổi vai trò nhanh.
- **Kiểm thử:** smoke PASS; E2E **42/42 PASS** (6 kịch bản mới: notifications; approvals 2 cấp/comment/lịch sử/rút; hash deep-link + hashchange + contacts q/group + hash lạ; settings export/import JSON; persistence + reset; login/logout). `glass-audit` 11/11 cả 2 theme; visual QA 8 màn × 3 viewport × 2 theme `issues: none`; contrast Sáng 0 dưới 3:1 / 38/1.543 nhãn nhỏ dưới AA (≥4.03:1), Tối 0 dưới AA (min 5.63:1); `qa-states` thêm 4 ảnh `glass-notifications-1440.png`, `glass-settings-1440.png`, `glass-ship-tasks-1440.png`, `glass-login-1440.png` (28 state, 73 ảnh `glass-*`).
- **Lưu ý:** auth mô phỏng; hash dùng replaceState nên Back của trình duyệt không duyệt view trong app; localStorage không lưu File upload/claim/vision-state, không đồng bộ máy khác (dùng xuất/nhập JSON); Cài đặt chưa đổi được ngôn ngữ/định dạng; thông báo tính lại (không lưu lịch sử); duyệt 2 cấp chỉ áp dụng “Duyệt thanh toán”; **Phase 1.16 đã xong sau đó (25/12/2026)** (tab Tài liệu trong hồ sơ lô, liên kết booking↔phân bổ↔cut-off↔compliance↔tracking, confirm/xoá mềm/dirty-guard/validate chéo).

---

### 3.12. Phase 1.17b — Mở rộng Phase 1.17: lịch sử/đã đọc thông báo, preferences theo tài khoản, định dạng thật (ĐÃ XONG)

**Yêu cầu người dùng:** chọn 3 mục mở rộng 1.17: lưu lịch sử/đã đọc thông báo; cấu hình ngôn ngữ/định dạng thật (VI/EN, dd/mm/yyyy ↔ mm/dd/yyyy, VND/USD, múi giờ); đồng bộ theme/preferences theo tài khoản/backend.

**Đã triển khai:**
- **Thông báo bền:** `logiai-notif-store-v1` (`readIds`, `history`); `loadNotificationStore`/`saveNotificationStore`; `syncNotificationHistory` thêm mục mới, tự mark “Đã xử lý” + `resolvedAt` khi thông báo hết hiệu lực, giữ tối đa 100; panel có tab **Đang mở / Lịch sử** (`.notif-tab-btn`), mục lịch sử hiển thị trạng thái + thời gian; click lịch sử mở lô/tab nếu còn tồn tại (else toast); “Đọc tất cả” theo tab; `resetDemoState` xoá store thông báo.
- **Preferences theo tài khoản:** `logiai-account-prefs-v1` (`accounts[uid]`), `normalizeAppPrefs`, `getPrefsForUser` (u-admin migrate legacy `logiai-theme`/`logiai-prefs-v1` khi chưa có hồ sơ), `loadPrefsForCurrentUser`, `saveUserPrefs` (lưu account + mirror legacy + áp theme/locale + hook backend); `switchAuthUser`/`loginSimulated`/init đều gọi load preferences; đổi preferences chỉ ảnh hưởng tài khoản hiện tại. `syncPrefsToBackend()` gọi `PUT {DATA.preferencesApiBase}/preferences/<uid>` nếu URL được cấu hình (chưa có backend thật).
- **Cài đặt thật:** select `#prefLocale` (vi/en), `#prefDateFormat` (dd/mm/yyyy, mm/dd/yyyy, yyyy-mm-dd), `#prefCurrency` (VND/USD @ 25.200), `#prefTimezone` (Asia/Ho_Chi_Minh, Asia/Singapore, UTC, America/Los_Angeles); preview `#prefsNowPreview` (giờ hiện tại theo định dạng/múi giờ + ví dụ tiền tệ); lưu ngay & re-render.
- **Định dạng:** `nowPartsInTz` (Intl), `formatDateInternal`/`fmtD` áp dụng cho dashboard queue, bảng lô, chi tiết ETA, print báo giá/hóa đơn, thanh toán, task, duyệt, lịch sử, thông báo; `fmtVnd` quy đổi hiển thị VND/USD (mặc định VND giữ nguyên); `coreNowStamp`/`nowTimeLabel` theo múi giờ; **ô nhập ngày & tiền gốc vẫn dd/mm/yyyy & VND** (ghi chú trong Cài đặt). EN dùng `I18N_EN` + `applyLanguageToDom` (WeakMap lưu bản gốc) dịch khớp chính xác nhãn sidebar/topbar/tab/nút chính/Cài đặt/thông báo; `html lang` đổi theo; nội dung nghiệp vụ sâu vẫn tiếng Việt.
- **Kiểm thử:** E2E **44/44 PASS** (thêm `notifications: persistent read state + resolved history tab`; `preferences: locale/date/currency/timezone + theme per account`); smoke PASS; `glass-audit` 11/11 cả 2 theme; visual QA 2 theme `issues: none`; contrast Sáng 38/1.543 dưới AA (0 dưới 3:1, ≥4.03:1), Tối 0 dưới AA (min 5.63:1); `qa-states` 28 state (cập nhật ảnh notifications/settings), 73 ảnh `glass-*`.

**Lưu ý:**
- [ ] i18n chỉ phủ các nhãn/nút chính theo từ điển khớp chính xác; chuỗi động/nghiệp vụ sâu vẫn tiếng Việt — chưa phải bản địa hoá toàn diện.
- [ ] Ô nhập ngày/số tiền gốc vẫn theo dd/mm/yyyy & VND; đổi định dạng/tiền tệ chỉ áp dụng hiển thị/in/tem thời gian.
- [ ] Đồng bộ backend mới là hook (`DATA.preferencesApiBase`), chưa có server thật; preferences/theme đồng bộ giữa các tài khoản mô phỏng trên cùng trình duyệt/máy.
- [ ] Múi giờ chỉ áp dụng cho tem thời gian mới; dữ liệu mẫu tĩnh giữ nguyên; lịch sử thông báo tối đa 100 mục; xoá dữ liệu trình duyệt mất lịch sử/đã đọc.
- [x] **Phase 1.16 đã xong local 25/12/2026** (tab Tài liệu trong hồ sơ lô, liên kết dữ liệu, xác nhận xoá/xoá mềm/hoàn tác/dirty-guard/validate chéo) — chưa commit/push.

---

---

## 4. Việc cần làm tiếp

1. **Làm việc nhiều máy qua repo GitHub private `nmtuan201091/tuan-forward`** (nhánh `main`): trên máy mới `gh repo clone nmtuan201091/tuan-forward` (cần đăng nhập GitHub của bạn) hoặc `git clone https://github.com/nmtuan201091/tuan-forward.git` → chạy test → sửa → `git add -A && git commit && git push`. Không đẩy lên `sunlight3d/ColeVN`. Nếu chưa push thay đổi mới: `git status` → `git add -A` → `git commit` → `git push`. Xem `HANDOFF.md` mục 4.
2. **Mở rộng nghiệp vụ lõi (tuỳ chọn, nếu người dùng muốn):** xuất PDF báo giá/hóa đơn, sinh số chứng từ tự động, import/export Excel lô hàng & báo giá, gán nhiều người phụ trách/team, lịch sử thay đổi (audit log) cho từng hồ sơ, phân quyền theo vai trò thật, liên kết hồ sơ lô hàng với màn Chứng từ/Container (booking ↔ phân bổ container), gợi ý báo giá từ rate card.
3. **Mở rộng nghiệp vụ tính cước/giấy tờ (tuỳ chọn):** bảng mã HS → nhóm hàng, bảng đơn giá theo tuyến/phương thức thay cho đơn giá nhập tay, lưu cấu hình quy tắc giấy tờ chỉnh được, đọc nhiều tệp packing list cùng lúc, in bảng tính cước/phiếu yêu cầu bổ sung chứng từ.
4. **Dọn kỹ thuật (tuỳ chọn):**
   - Gộp `styles.css` + `theme.css` + `glass.css` thành 1 stylesheet (hiện 3 lớp override chồng nhau).
   - Kiểm thử thật trên Firefox/Safari/Edge + screen reader; contrast audit chi tiết; chụp ảnh hover/focus.
   - Nhúng font nếu muốn đồng nhất typography.
   - Dữ liệu mẫu còn vài chỗ lệch (xem mục 6).
5. **Phase 2 — backend thật** (khi người dùng chọn A/B/C): gợi ý FCL export `RFQ/Booking → Chứng từ → Tracking → Debit Note`; cần:
   - CRUD lô hàng (hiện không có tạo đơn mới), DB PostgreSQL, auth/RBAC, audit log, upload lưu trữ file + versioning, OCR thật.
   - Email thật: Gmail API/Microsoft Graph (OAuth) hoặc IMAP server-side + hàng đợi lịch quét.
   - Tracking thật: backend proxy `/tracking?q=…` + provider (AISStream/Datalastic/VesselAPI/MarineTraffic/VesselFinder/FleetMon; API hãng tàu; aggregator ShipsGo/Portcast/project44/Vizion/Terminal49) — cần API key (tốn phí); FE đã có `DATA.trackingApiBase` chờ sẵn.
   - Sự kiện container tự động (gate-in/loaded/transship/discharge), đồng bộ ETA/ATD vào bảng tracking, danh bạ lưu DB/import Excel, phân quyền sửa seal.
6. **Phase 3**: mở rộng workflow, hải quan/kế toán/Zalo, BI, PWA/mobile, multi-tenant (xem `NEXT-STEPS.md` mục 3).

---

## 5. Cách kiểm thử tại máy nhà

Yêu cầu: Node (đã test v26.13.1 — cần `WebSocket` toàn cục cho CDP), Chromium trên PATH (headless). Không cần `npm install`.

```bash
cd LogisticWeb
node --check redesigned/app.js
node --check redesigned/data.js
node scripts/smoke-test.cjs
node scripts/glass-audit.cjs                  # PASS 11/11
node scripts/e2e-test.cjs                     # PASS 44/44
node scripts/glass-audit.cjs                  # PASS 11/11 (Sáng)
node scripts/glass-audit.cjs --theme dark     # PASS 11/11 (Tối)
node scripts/visual-qa.cjs --tag glass --theme dark   # 24 ảnh view Tối, issues: none
node scripts/contrast-audit.cjs --theme dark  # theme Tối: 0 dưới AA (8 màn)
node scripts/visual-qa.cjs --tag glass        # 8 màn × 3 viewport, issues: none
node scripts/qa-states.cjs --tag glass        # 28 ảnh trạng thái glass-* (gồm 4 ảnh Tối + 4 ảnh Phase 1.17)
node scripts/contrast-audit.cjs               # đo contrast chữ/nền (0 phần tử dưới 3:1)
sha256sum -c MANIFEST.txt                     # Windows: certutil / PowerShell Get-FileHash
```

- Mở app: double-click `redesigned/index.html` hoặc `scripts/preview.sh` / `scripts/preview.cmd`.
- `scripts/cdp-utils.cjs` và `scripts/visual-qa.cjs` đang gọi lệnh **`chromium`**; máy Windows/macOS cần đổi sang đường dẫn Chrome/Chromium (hoặc chạy trong WSL/Linux). Các script tự tính đường dẫn `file://` từ vị trí script nên phải giữ nguyên cấu trúc thư mục.
- E2E dùng `DataTransfer`/`File` để giả lập upload, nên cần trình duyệt ≥ Chromium 86; `qa-states.cjs --tag <tag>` để tránh ghi đè ảnh theme cũ.
- `brutal-audit.cjs` chỉ còn đúng cho lớp Brutalism cũ (không nạp nữa) — không dùng làm nghiệm thu hiện tại.

---

## 6. Nợ kỹ thuật / điểm dữ liệu cần biết

- Toàn bộ dữ liệu sửa/thêm (upload, liên hệ, phân bổ container, trạng thái duyệt, toggle workflow, …) chỉ nằm trong **RAM** — F5 về mặc định; chỉ xuất CSV tải về máy và copy clipboard là “thật”.
- Email/Zalo/báo cáo là **mô phỏng** (toast `[Mô phỏng]`, không gửi thật); Copilot rule theo từ khóa; OCR/POD/camera không có thật.
- Tracking/ hành trình tàu là **dữ liệu mẫu** (5 chuyến); `DATA.trackingApiBase` mới là điểm nối (chưa có backend/API key).
- Dữ liệu mẫu còn lệch nhỏ giữa các màn (nên dọn khi làm tiếp):
  - `SHP-261201`: ETD 12/12→14/12, ETA có chỗ 04/01/2027 (bảng tracking ops) và 06/01/2027 (tracking tàu/email); `DN-2026-089` gắn lô `SHP-261211` nhưng tiêu đề ghi tuyến HPH→LAX.
  - `DATA.shipments` (bảng queue dashboard) khác `operations[].shipments` (bảng tracking) vài mã (IMP-261205 vs IMP-261206/IMP-261209); `IMP-261198` đã được thêm vào ops-import ở Phase 1.7.
  - KPI `activeShipments`… là số tĩnh, không tự cộng/trừ khi thêm/xoá.
- Không có chức năng tạo/sửa/xoá **lô hàng**; 9 lô mẫu trong queue + 10 dòng trong ops sau khi thêm IMP-261198 (KHÔNG sửa số liệu KPI tĩnh).
- Không có phân quyền, audit log, DB; tên class/key nội bộ còn chữ `ai` (`aiNote`, `aiScore`, `ai-status-box`…) — không hiển thị, đừng đổi kẻo vỡ dữ liệu.
- Vài chi tiết UI đã chỉnh cho theme (card header flex-wrap, `.dashboard-bottom` stack <1360px, `.contact-table td:last-child { min-width: 212px }`, `.shipment-table { min-width: 940px }`…) nằm trong `theme.css`/`glass.css`; giữ các kích thước này để 1280/mobile vẫn pass.
- Trong `index.html`, tiêu đề modal/drawer còn inline style (`font-size`, màu `#64748B`); `glass.css` đã override bằng `!important` (chữ trắng).
- Glassmorphism mới kiểm bằng Chromium headless + audit computed style; độ phủ kính đo tự động 47–71% (ngưỡng audit ≤80%, khuyến nghị skill ≤60% chỉ đạt ở một số màn); chưa đo contrast tự động từng cặp màu, chưa test Firefox/Safari/Edge/screen reader.
- `glass.css` là lớp override khá dài (~1.000 dòng, nhiều `!important`); nên gộp CSS khi có thời gian.
- **Phase 1.9 (tính cước & soát giấy tờ) là quy tắc mô phỏng:** 4 chế độ quy đổi + đơn giá mặc định + 13 nhóm hàng/17 loại giấy tờ là dữ liệu mẫu, chưa nối biểu giá thật/quy định hải quan thật/mã HS thật; đơn giá do người dùng nhập. Parser Packing List dùng regex cho các mẫu phổ biến (`Total Cartons`, `Gross Weight`, `Volume/Measurement`, `D×R×C cm`) — packing list bố cục lạ có thể không bóc được, khi đó nhập tay. Tự dò giấy tờ dựa trên từ khóa trong nội dung chứng từ + tên tệp, có thể nhận nhầm/bỏ sót; đã có checkbox tick tay để bổ sung. Toàn bộ số liệu/tick lưu RAM, F5 mất.
- **Phase 1.10 (cut-off CFS/SI):** mốc giờ lấy từ `DATA.cutOffDemoNow` (dữ liệu mẫu), không phải giờ hệ thống thật — muốn dùng giờ thật đổi `cutOffDemoNow` sang thời điểm hiện tại và định dạng ngày tương ứng; “hàng hoá đã cập nhật” đang suy từ phân bổ container hoặc nút ghi nhận tay, “chứng từ đã cập nhật” theo cờ dữ liệu mẫu/nút ghi nhận tay, chưa tự suy từ chứng từ thật; trạng thái ghi nhận lưu RAM, F5 về mặc định.
- **Phase 1.11 (nghiệp vụ lõi):** hồ sơ lô hàng/booking/báo giá/tờ khai/hóa đơn/task/duyệt chỉ lưu RAM, F5 mất; chưa có DB/auth/RBAC/audit log thật — “Điều phối viên” chỉ là nhãn người xử lý; chưa xuất PDF báo giá/hóa đơn; chưa có upload đính kèm theo hồ sơ; approval chưa có lịch sử bất biến; tạo/sửa/xoá lô ở màn này đồng bộ dòng queue Dashboard, nhưng các màn Chứng từ/Container vẫn dùng dữ liệu mẫu riêng, chưa tự sinh booking/alloc; mã lô tự sinh bắt đầu từ 261231.
- **Phase 1.12 (phân quyền):** RBAC chỉ mô phỏng client-side (không đăng nhập/backend/DB/session); đổi người dùng chỉ khoá UI + guard handler, không bảo vệ dữ liệu thật; trạng thái người dùng lưu RAM (F5 về Quản trị); chưa có phân quyền theo bản ghi/owner, chưa có audit log thao tác; các màn khác ngoài danh sách quyền vẫn mở cho cả hai vai trò.
- **Phase 1.13 (số chứng từ/in/CSV/lịch sử):** số tự sinh & lịch sử chỉ mang tính mô phỏng, lưu RAM; in PDF phụ thuộc hộp thoại In của trình duyệt; CSV xuất theo bộ lọc, chưa import; lịch sử chưa bất biến/không thay audit log phía server; cờ `coreAuditLog` reset khi F5.
- **Phase 1.14 (nhập CSV/rate card/lịch sử):** nhập CSV chỉ tạo lô cơ bản, chưa nhập sub-record, chưa hỗ trợ Excel; rate card là 8 mẫu cố định, chưa theo tuyến/hãng tàu thực; nút “Điền từ rate card” thay toàn bộ dòng phí không hỏi xác nhận; xuất lịch sử theo đúng lô, chưa lưu localStorage; một số dữ liệu mẫu vẫn lệch (tracking ops vs queue, KPI tĩnh); ảnh QA mới cần Chromium để tạo lại.
- **Phase 1.15 (đổi giao diện):** theme lưu localStorage theo máy/trình duyệt, không đồng bộ giữa các máy; theme Tối dùng override + token ở cuối glass.css (không tách file); chưa có tuỳ chỉnh màu nhấn/theme theo giờ; QA dark phải truyền `--theme dark` riêng; ảnh dark dùng chung `assets/qa/`; phiếu in vẫn cố định trắng (không có bản in nền tối).
- **Phase 1.17 (vận hành & nền tảng):** auth mô phỏng/RAM; hash dùng replaceState (Back trình duyệt không duyệt view trong app); localStorage không lưu File upload/claim/vision-state và không đồng bộ giữa các máy; Cài đặt chưa đổi ngôn ngữ/định dạng; notifications tính lại, không lưu lịch sử; duyệt 2 cấp chỉ cho “Duyệt thanh toán”; **Phase 1.16 đã xong sau đó (25/12/2026)**.
- **Phase 1.17b (mở rộng 1.17):** i18n chỉ phủ nhãn chính (khớp chính xác), nghiệp vụ sâu vẫn tiếng Việt; ô nhập ngày/tiền gốc vẫn dd/mm/yyyy & VND; backend mới là hook `preferencesApiBase`, chưa có server đồng bộ thật; múi giờ chỉ áp dụng tem thời gian mới; lịch sử thông báo tối đa 100 mục, mất nếu xoá dữ liệu trình duyệt; Phase 1.16 đã xong sau đó (25/12/2026).

---

## 7. Bản đồ file quan trọng

```
LogisticWeb/
├── redesigned/
│   ├── index.html        # app shell (7 màn; nạp styles.css → theme.css → glass.css)
│   ├── app.js            # toàn bộ logic UI + màu SVG palette glass
│   ├── data.js           # LOGI_DATA: operations, shipments, inboxMessages, vesselTracking (5),
│   │                     #   containerAllocations (2), contacts (17), debitNotes, workflows, …
│   ├── styles.css        # CSS gốc (không sửa)
│   ├── theme.css         # theme ERP trung tính (lớp giữa)
│   ├── glass.css         # theme Glassmorphism xanh dương nhạt hiện tại (Phase 1.8)
│   └── brutal.css        # theme Brutalism cũ (Phase 1.6) — giữ để rollback, KHÔNG nạp
├── baseline/             # 4 file gốc tải từ GitHub Pages (không sửa)
├── scripts/
│   ├── preview.sh/.cmd   # mở app
│   ├── cdp-utils.cjs     # helper CDP + launch Chromium headless
│   ├── smoke-test.cjs    # smoke DOM stub (PASS; assert glass.css)
│   ├── visual-qa.cjs     # chụp 7 màn × 3 viewport + báo lỗi (--tag glass)
│   ├── e2e-test.cjs      # 44 kịch bản tương tác (PASS 44/44)
│   ├── qa-states.cjs     # chụp trạng thái modal/drawer/copilot/… (--tag glass)
│   ├── glass-audit.cjs   # audit computed style cho Glassmorphism (PASS 11/11)
│   ├── contrast-audit.cjs # đo contrast chữ/nền từ ảnh render (WCAG xấp xỉ)
│   └── brutal-audit.cjs  # audit lịch sử cho Brutalism (không dùng nghiệm thu)
├── assets/qa/            # before-*, after-* (ERP), brutal-* (1.6–1.7), glass-* (hiện tại, 73 ảnh cả Sáng + Tối), qa-report-*.json
├── references/glassmorphism-SKILL.md   # nội dung skill glassmorphism
├── MANIFEST.txt          # SHA-256; KHÔNG gồm chính nó và file zip
├── README.md, HANDOFF.md, NEXT-STEPS.md, QA-CHECKLIST.md, HUONG-DAN-THAO-TAC.md, AGENT-BRIEF.md
├── PROMPT-TIEP-THEO.txt  # Prompt A/B/C (đã xong) + D (việc tiếp theo)
└── LogisticWeb-handoff-2026-12-24.zip   # gói mang về máy nhà
```

**Khi về nhà:** giải nén, chạy `sha256sum -c MANIFEST.txt` để kiểm tra đủ file, đọc file này + `README.md`,
mở app kiểm tra giao diện glass, chạy bộ test; sau đó duyệt → commit/push hoặc dùng **PROMPT D** trong `PROMPT-TIEP-THEO.txt` cho việc tiếp theo.
