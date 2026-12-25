# Handoff — LogiAI OS demo (giai đoạn 1 + Phase 1.2 → 1.15, 1.17; Phase 1.16 chưa làm)

Ngày đóng gói: **25/12/2026** — làm việc nhiều máy qua repo private `nmtuan201091/tuan-forward` (sau Phase 1.8 Glassmorphism + 1.9 tính cước/soát giấy tờ + 1.10 cảnh báo cut-off + 1.11 nghiệp vụ lõi lô hàng + 1.12 phân quyền Quản trị/Nhân viên + 1.13 số chứng từ/in PDF/CSV/lịch sử + 1.14 nhập CSV, rate card, xuất lịch sử, dọn dữ liệu mẫu + 1.15 nút đổi giao diện Sáng/Tối/Theo hệ thống + 1.17 trung tâm thông báo, duyệt 2 cấp/bình luận/rút yêu cầu, hash deep-link, lưu localStorage/backup JSON, Cài đặt, đăng nhập–đăng xuất mô phỏng; **đã commit/push**. Lưu ý: Phase 1.16 (nối hồ sơ lô thành luồng hoàn chỉnh: tab Tài liệu, liên kết booking↔phân bổ↔cut-off↔compliance↔tracking, confirm/xoá mềm/dirty-guard) **chưa làm** — nằm trong NEXT-STEPS.)

- Nguồn gốc tham khảo (bản demo gốc — **không phải của bạn**): https://sunlight3d.github.io/ColeVN/logiai-demo/
- Repo GitHub (private): https://github.com/nmtuan201091/tuan-forward — nhánh `main`, remote `origin`. **Không đẩy lên `sunlight3d/ColeVN`** (chỉ là nguồn gốc tham khảo).
- Trạng thái: **Phase 1, 1.2 → 1.15 và 1.17 đã làm xong** (Phase 1.16 chưa làm); **đã push lên repo private `nmtuan201091/tuan-forward` (nhánh `main`)**. Giao diện hiện tại: **Glassmorphism xanh dương nhạt** (`glass.css`, nạp sau `theme.css`; `brutal.css` giữ lại để rollback nhưng **không còn nạp**). Mới nhất (Phase 1.17): **trải nghiệm vận hành & nền tảng** — trung tâm thông báo (bell + badge + panel + đọc tất cả + click deep-link), duyệt 2 cấp cho “Duyệt thanh toán” + bình luận + rút yêu cầu, hash routing/deep-link tới view/lô/tab/bộ lọc/ops/contacts, tự lưu dữ liệu demo vào localStorage (tuỳ chọn), xuất/nhập bản sao lưu JSON, khôi phục dữ liệu mẫu, màn Cài đặt, đăng nhập/đăng xuất mô phỏng. Trước đó (Phase 1.15): nút đổi giao diện Sáng (xanh kính hiện tại) / Tối (đen kính) / Theo hệ thống. Phase 1.14: nhập CSV lô hàng, gợi ý báo giá từ rate card, xuất CSV lịch sử, dọn dữ liệu mẫu. Phase 1.13: tự sinh số chứng từ, in/Lưu PDF báo giá & hóa đơn, xuất CSV, tab **Lịch sử**. Trước đó (Phase 1.12): phân quyền mô phỏng Quản trị / Nhân viên. Trước đó (Phase 1.11): màn **Lô hàng & Booking** (màn thứ 8) với CRUD lô hàng, booking, báo giá, tờ khai hải quan, hóa đơn & thanh toán, công việc & yêu cầu duyệt, chuyển chặng có kiểm tra điều kiện. Trước đó nữa: tính cước theo khối lượng thực vs thể tích quy đổi, soát giấy tờ kiểm dịch/kiểm định/giấy phép, cảnh báo cut-off CFS/SI. Kiểm thử mới nhất: smoke PASS, E2E **42/42 PASS**, `glass-audit` **PASS 11/11** cả 2 theme, visual QA `--tag glass` `issues: none` cả 2 theme (48 ảnh view), contrast light 0 dưới 3:1 (38/1.543 nhãn nhỏ dưới AA, ≥4.03:1) / dark 0 dưới AA (thấp nhất 5.63:1).
- Gói mang về máy nhà: **`LogisticWeb-handoff-2026-12-24.zip`** (cùng cấp thư mục này).
- Gói này không chứa token, API key hay tài khoản GitHub nào.

## Mở nhanh

- Làm việc trên máy khác: `gh repo clone nmtuan201091/tuan-forward` (private — cần đăng nhập GitHub của bạn) hoặc `git clone https://github.com/nmtuan201091/tuan-forward.git`; sau khi sửa: `git add -A && git commit && git push`.
- Xem bản đã sửa: mở `redesigned/index.html` bằng Chrome/Edge (double-click là chạy, không cần server).
- Hoặc chạy: `scripts\preview.cmd` (Windows) / `scripts/preview.sh` (macOS/Linux).
- Bản gốc để so sánh: `baseline/index.html`.
- Kiểm tra nhanh sau khi sửa:
  - `node scripts/smoke-test.cjs` — smoke test DOM giả, không cần trình duyệt.
  - `node scripts/visual-qa.cjs --tag glass` — chụp 8 màn × 1440/1280/390 vào `assets/qa/`, báo lỗi console/tràn ngang (cần Chromium + Node ≥ 22).
  - `node scripts/e2e-test.cjs` — 42 kiểm tra tương tác thật trong Chromium headless (cần Chromium).
  - `node scripts/glass-audit.cjs --theme dark` / `node scripts/visual-qa.cjs --tag glass --theme dark` — kiểm tra theme Tối (cũng chạy được cho theme Sáng mặc định).
  - `node scripts/contrast-audit.cjs --theme dark` — đo contrast theme Tối (0 phần tử dưới AA, thấp nhất ~5.63:1).
  - `node scripts/qa-states.cjs --tag glass` — chụp ảnh trạng thái modal/drawer/Copilot/menu mobile/workflow/allocation.
  - `node scripts/glass-audit.cjs` — audit computed style theo checklist skill glassmorphism (gradient, blur ≥15px, card kính trắng mờ, viền sáng 1px, chữ không đen thuần, shadow mềm, không còn dấu vết brutal).
  - `node scripts/contrast-audit.cjs` — đo contrast chữ/nền xấp xỉ từ ảnh render (WCAG; sau chỉnh: 0 phần tử dưới 3:1 / 38 nhãn nhỏ dưới AA (38/1.543) trên 8 màn theme Sáng; theme Tối 0 phần tử dưới AA (thấp nhất ~5.63:1)).
  - `node scripts/brutal-audit.cjs` — chỉ còn là audit lịch sử cho lớp Brutalism (không dùng làm nghiệm thu hiện tại).
- Ảnh before/after + checklist: `assets/qa/` và `QA-CHECKLIST.md`.
- Muốn quay lại theme ERP trung tính trước Phase 1.6: bỏ dòng `<link rel="stylesheet" href="glass.css" />` trong `redesigned/index.html` (theme cũ vẫn nằm trong `theme.css`). Muốn quay lại Brutalism: đổi link đó thành `brutal.css` (file còn nguyên trong `redesigned/`).

## Trong gói có gì

| Đường dẫn | Nội dung |
|---|---|
| `redesigned/` | Bản giao diện hoàn thiện: `index.html`, `data.js`, `app.js`, `styles.css`, `theme.css`, **`glass.css`** (theme Glassmorphism hiện tại), `brutal.css` (lớp Brutalism cũ, giữ để rollback) |
| `baseline/` | 4 file gốc tải từ GitHub Pages (để đối chiếu, không sửa) |
| `assets/live-dashboard.png`, `assets/rea-evidence.json` | Ảnh chụp baseline và evidence phân tích |
| `assets/qa/` | Ảnh `glass-*` (theme hiện tại), `brutal-*`/`after-*`/`before-*` (lịch sử theme), báo cáo `qa-report-*.json` |
| `scripts/` | `preview.cmd`, `preview.sh`, `smoke-test.cjs`, `visual-qa.cjs`, `e2e-test.cjs`, `qa-states.cjs`, `glass-audit.cjs`, `contrast-audit.cjs`, `brutal-audit.cjs`, `cdp-utils.cjs` |
| `PHAN-TICH-WEBAPP.md` | Tóm tắt phân tích webapp gốc |
| `HANDOFF.md` | Đã làm gì, kiểm thử, giới hạn, cách đưa lên GitHub |
| `NEXT-STEPS.md` | Checklist Phase 1.2 (đã xong), lộ trình Phase 2/3, bộ công cụ |
| `QA-CHECKLIST.md` | Phát hiện visual QA trước → sửa, 17 kiểm tra E2E, ảnh, giới hạn còn lại |
| `HUONG-DAN-THAO-TAC.md` | Hướng dẫn thao tác 1 quy trình đơn hàng mẫu (SHP-261201) qua 10 bước, thật vs mô phỏng, FAQ |
| `TRANG-THAI-BAN-GIAO.md` | **Đọc trước tiên khi về máy nhà**: tóm tắt đã làm (mới nhất: Phase 1.8 Glassmorphism), việc cần làm tiếp, cách test, nợ kỹ thuật, bản đồ file |
| `references/glassmorphism-SKILL.md` | Bản nội dung skill `glassmorphism` (dsh-design-skills) để làm Phase 1.8 kể cả khi máy nhà chưa cài skill |
| `AGENT-BRIEF.md` | Brief ngắn để đưa cho AI/đồng nghiệp ở máy khác |
| `PROMPT-TIEP-THEO.txt` | Prompt sẵn để dán vào phiên làm việc mới (A/B/C đã xong + **D: duyệt, dọn kỹ thuật & commit/push**) |
| `MANIFEST.txt` | Danh sách file + SHA-256 để kiểm tra khi chuyển máy |

## Đã xong — Phase 1.8: Glassmorphism xanh dương nhạt

- Đã tạo `redesigned/glass.css` (~1.000 dòng) nạp sau `theme.css`; **bỏ link `brutal.css`** khỏi `index.html` (brutal.css có global reset `border-radius:0` / `background-image:none` / `backdrop-filter:none` sẽ phá glass) và **thêm link `glass.css`**.
- Nền gradient xanh dương nhạt `linear-gradient(135deg, #1a4f9c → #2a6cc0 → #4a8ad6 → #6aa3e6)` + 2 blob sáng; card kính `rgba(255,255,255,0.14)` + `backdrop-filter: blur(20px)` + viền sáng `1px rgba(255,255,255,0.28)` + bo góc 20px + shadow mềm `0 8px 32px rgba(8,32,76,0.28)`; thêm lớp tint xanh đậm để chữ trắng đọc tốt trên nền nhạt; chữ trắng/hệ trắng, không chữ đen thuần.
- Phủ toàn bộ 7 màn + sidebar/topbar/KPI/bảng/nút/badge/form/modal/drawer/Copilot/toast/upload/mailbox/tracking/allocation/contacts/vision/workflow; đồng bộ `.legend-swatch`; đổi màu SVG biểu đồ OTIF + đường xu hướng drawer + icon inline sang palette glass.
- Sửa nhỏ: badge phân bổ container không còn hiện `undefined` (dùng `statusLabel || stageLabel || "Đang theo dõi"`).
- `scripts/smoke-test.cjs` cập nhật assert `glass.css` sau `theme.css`, không nạp `brutal.css`, token glass, không còn màu chart brutal; thêm `scripts/glass-audit.cjs` → **PASS 10/10 states**.
- Kiểm thử: smoke PASS, E2E **24/24 PASS**, visual QA `--tag glass` `issues: none`, `qa-states --tag glass` 15 ảnh; tổng 34 ảnh `glass-*` unique (21 ảnh view + 15 ảnh trạng thái; 2 ảnh contacts-1440/390 trùng tên được state ghi đè). Ảnh `brutal-*` giữ nguyên lịch sử.
- Chi tiết: `TRANG-THAI-BAN-GIAO.md` mục 3, `QA-CHECKLIST.md` mục 11, `NEXT-STEPS.md` mục 1.6.

## Đã hoàn thiện ở Phase 1.2

- Sửa lỗi mobile: thêm nút menu hamburger + sidebar trượt + backdrop (trước đây không mở được menu trên mobile).
- Sửa bảng queue dashboard bị cắt cột ở 1280px; hàng dưới dashboard xếp 1 cột dưới 1360px.
- Dọn toàn bộ copy “AI” chung chung trong giao diện/dữ liệu mẫu sang ngôn ngữ nghiệp vụ (giữ thương hiệu LogiAI).
- Thêm badge **“Bản mô phỏng”** ở topbar, nút “Mô phỏng gửi…”, toast `[Mô phỏng]`, ghi chú trong modal.
- Bỏ gradient/emoji/ký hiệu trang trí; inline style trong `app.js` 143 → 3 (dữ liệu động).
- Accessibility: aria-label, label sr-only, role dialog, aria-expanded/aria-hidden/aria-live, focus-visible, Esc đóng lớp phủ, bàn phím cho card debit note.
- Kiểm thử: smoke test, visual QA, E2E 17/17 PASS; ảnh before/after.

## Đã bổ sung ở Phase 1.3 (24/12/2026)

- **Upload hóa đơn/chứng từ trực tiếp trên web** (màn Chứng từ XNK & Tracking): kéo-thả hoặc chọn nhiều tệp PDF/ảnh/XML/Excel/Word/CSV/TXT, tối đa 10 MB/tệp; xem danh sách, xem trước, xoá, xoá tất cả; đưa tệp vào ô đối chiếu (text đọc nội dung thật; PDF/ảnh/email chèn khối **mô phỏng bóc tách**). Tệp chỉ lưu trong RAM trình duyệt, tải lại trang sẽ mất, chưa upload lên máy chủ.
- **Hộp thư chứng từ (mô phỏng):** 3 email mẫu với 5 tệp đính kèm; “Lấy tệp” từng email hoặc “Quét hộp thư”; tệp vào chung danh sách upload. Đây là dữ liệu mẫu — muốn lấy hóa đơn từ Gmail/Outlook/IMAP thật cần backend + API/OAuth (Phase 2).
- Kiểm thử E2E tăng lên **19/19 PASS**; ảnh trạng thái mới `assets/qa/after-doc-intake-1440.png`.

## Đã bổ sung ở Phase 1.4 (24/12/2026)

- **Tra cứu hành trình tàu theo số tàu / số chuyến**: ô nhập nhận tên tàu, IMO, MMSI, số chuyến, số B/L hoặc mã lô; kết quả hiển thị vị trí, tốc độ/hướng, lịch trình cảng (POL → trung chuyển → POD), mốc hành trình, trạng thái, block “Mô phỏng”.
- Chip ví dụ 4 chuyến mẫu; bảng tracking lô hàng có link “Tàu … • chuyến …” bấm để tra cứu; link ngoài **MarineTraffic / VesselFinder** theo IMO (mở tab mới).
- Dữ liệu tracking hiện là **mẫu/mô phỏng** (`DATA.vesselTracking`). Có sẵn điểm nối API thật: điền `DATA.trackingApiBase` → app gọi `GET {base}/tracking?q=…`; cần backend proxy + provider AIS/hãng tàu/aggregator (CORS/API key). Bảng nguồn thật xem `QA-CHECKLIST.md` mục 7.2.
- Kiểm thử E2E tăng lên **21/21 PASS**; ảnh `assets/qa/after-vessel-tracking-1440.png`, `after-vessel-tracking-390.png`.

## Đã bổ sung ở Phase 1.5 (24/12/2026)

- **Tab “Danh bạ”** mới trong sidebar (nhóm “Danh mục & Liên hệ”) — tổng **7 màn**: danh bạ 17 liên hệ mẫu (khách hàng, hãng tàu, nhà xe, đại lý/kho bãi, nội bộ).
- KPI tổng/khách hàng/đối tác; **tìm kiếm** đa trường; **lọc nhóm** (Tất cả / Khách hàng / Hãng tàu & Nhà xe / Đại lý & Kho / Nội bộ); bảng liên hệ với link `tel:`/`mailto:`; modal **Chi tiết**; **Thêm/Sửa** có validate; **Xoá**; **Xuất CSV** thật phía trình duyệt (`danh-ba-lien-he.csv`). Dữ liệu thêm/sửa/xoá lưu trong RAM, tải lại trang sẽ mất.
- Kiểm thử E2E tăng lên **23/23 PASS**; ảnh `assets/qa/after-contacts-1440.png`, `after-contact-form-1440.png`, `after-contacts-390.png`.

## Đã bổ sung ở Phase 1.6 (24/12/2026) — Giao diện Brutalism

- Áp dụng skill **`brutalism`** (bộ `dsh-design-skills`): thêm `redesigned/brutal.css` nạp sau `theme.css`.
- Đen/trắng + 2 màu nhấn **vàng `#ffde00`** và **cam `#ff4d00`**; vuông góc (border-radius 0 toàn trang), viền đen 2–4px, hard offset shadow `4px 4px 0 #000` (hover tăng lên 6–8px), không gradient/blur/soft shadow.
- Tiêu đề trang khối vàng chữ đen Arial Black 900 uppercase; sidebar/bảng/modal/workflow/toast đảo màu đen; KPI trắng→vàng→cam→đen; biểu đồ OTIF nền vàng; camera màu vàng.
- `node scripts/brutal-audit.cjs` → **PASS 10/10 states**; E2E **23/23 PASS**; visual QA `--tag brutal` issues: none; ảnh `assets/qa/brutal-*` (32 ảnh).

## Đã bổ sung ở Phase 1.7 (24/12/2026) — Phân bổ Container / Seal / Chuyến (FCL & LCL)

- Card **“Phân bổ Container / Seal & Chuyến tàu”** trong màn Chứng từ XNK & Tracking:
  - **FCL** (mẫu `SHP-261201`): Booking, B/L, bảng 2 container `40'HC` (`MSKU9042189` / `MSKU9042194`) kèm seal shipper, VGM, gate-in, chuyến Maersk Stralsund 461S, trạng thái; nút **“Thêm container”**, **“Tra cứu tàu”**, **“Sửa”**, **“Xoá”**.
  - **LCL** (mẫu `IMP-261198`, chọn mảng Nhập khẩu): HBL `SITC26LCL0712`, MBL/Consol `SITC26128855` / `CONS-2612-07`, CFS cut-off/nhận hàng, bảng 3 HBL ghép (đánh dấu “Lô của bạn”), container ghép `SITU9042180` + CFS seal `HQ-889201` + seal hải quan, chuyến SITC Qingdao 2611N; nút **“Thêm container ghép”**.
  - Form validate **ISO 6346** (check digit), chống trùng số container, bắt buộc seal, VGM dương; chọn chuyến từ danh sách mẫu; lưu RAM; xoá được container.
- Thêm lô LCL `IMP-261198` vào mảng Nhập khẩu và chuyến mẫu thứ 5 `SITC Qingdao • 2611N` vào `vesselTracking` (Tổng 5 chuyến mẫu).
- Kiểm thử E2E tăng lên **24/24 PASS**; ảnh `assets/qa/brutal-allocation-1440.png` (FCL), `assets/qa/brutal-allocation-lcl-1440.png` (LCL).

## Đã bổ sung ở Phase 1.8 (24/12/2026) — Giao diện Glassmorphism xanh dương nhạt

- Lớp theme mới `redesigned/glass.css` nạp sau `theme.css`; `index.html` không còn nạp `brutal.css` (giữ file để rollback).
- Nền gradient xanh dương nhạt + 2 blob sáng; card/kính trắng mờ `rgba(255,255,255,0.14)` + `backdrop-filter: blur(20px)` + viền sáng 1px + bo góc 20px + shadow mềm; nút/badge/input/nav/topbar/card KPI/bảng/modal/drawer/Copilot/toast đều theo ngôn ngữ kính; chữ trắng/hệ trắng.
- Biểu đồ OTIF + đường xu hướng drawer + icon inline trong `app.js` đổi sang palette trắng/xanh nhạt; `.legend-swatch` đồng bộ trong `glass.css`.
- `node scripts/glass-audit.cjs`: **PASS 10/10 states** (gradient nền, blur ≥15px, card kính trắng alpha <1, viền sáng 1px, chữ không pure black, không panel đặc, không viền đen dày, shadow mềm); độ phủ kính đo tự động 47–71% (≤80% ngưỡng audit).
- Smoke PASS, E2E **24/24 PASS**, visual QA `--tag glass` `issues: none`, `qa-states --tag glass` 15 ảnh; ảnh `glass-*` mới, giữ `brutal-*` cũ.

## Đã bổ sung ở Phase 1.9 (24/12/2026) — Tính cước theo khối lượng/thể tích & soát giấy tờ đặc biệt

- **Card “Tính cước: khối lượng vs thể tích quy đổi”** (`#cargoCalcCard`): 4 chế độ quy đổi (biển LCL 1 CBM = 1.000 kg; hàng không 6.000 cm³/kg ≈ 166,67 kg/CBM; đường bộ 1 CBM = 333 kg; chuyển phát nhanh 5.000 cm³/kg = 200 kg/CBM). Chọn khách đã có **CBM** hoặc nhập **D×R×C (cm/kiện)** để tự tính thể tích (`D×R×C×số kiện/1.000.000`); nút **“Lấy số liệu từ Packing List”** bóc `Total Cartons` / `Gross Weight` / `Volume CBM` / `D×R×C` từ ô chứng từ hiện tại; nút **“Điền số mẫu”**. Tự so sánh khối lượng thực vs trọng lượng thể tích; bên lớn hơn quyết định cách tính cước (`kg × đơn giá/kg` hoặc `CBM × đơn giá/CBM`), đơn giá nhập tay; hiển thị tổng kiện, CBM, khối lượng thực, trọng lượng thể tích, trọng lượng tính cước, cước ước tính.
- **Card “Soát kiểm dịch / kiểm định / giấy phép đặc biệt”** (`#complianceCard`): 13 nhóm hàng (động vật sống, động vật & sản phẩm động vật, gỗ, thực vật/nông sản, thực phẩm, thiết bị y tế, thuốc, hóa chất, dệt may, điện tử, đồ chơi, sắt thép, hàng thường) với 17 loại giấy tờ (kiểm dịch thực vật/động vật, hun trùng, CITES, giấy phép nhập khẩu/lưu hành, CFS, SDS/MSDS, hợp quy, kiểm định, ATTP, kiểm nghiệm, C/O, hóa đơn, packing list, vận đơn…). Tự nhận diện nhóm hàng theo từ khóa trong chứng từ/tên tệp, tự dò giấy tờ đã có, cảnh báo giấy tờ còn thiếu; tick tay được giấy tờ khách đã có.
- Kiểm thử: smoke PASS (data 4 modes / 13 profiles / 17 doc types + code/class), E2E **26/26 PASS** (thêm 2 kịch bản parse Packing List / D×R×C / so sánh cơ sở tính cước và soát giấy tờ thiếu), `glass-audit` 10/10, visual QA `--tag glass` `issues: none`; ảnh trạng thái mới `glass-cargo-calc-1440.png`; tổng 35 ảnh `glass-*`.
- Lưu ý: công thức, đơn giá mặc định, nhóm hàng/giấy tờ là **mô phỏng**, chưa nối biểu giá thật/quy định hải quan thật/mã HS thật; dữ liệu lưu RAM, F5 mất.

## Đã bổ sung ở Phase 1.10 (24/12/2026) — Cảnh báo cut-off CFS / SI

- **Card “Cảnh báo cut-off CFS / SI — hàng hoá & chứng từ”** (`#cutOffCard`) trong màn Chứng từ: theo dõi 5 lô mẫu — `SHP-261201`, `SHP-261204`, `SHP-261211` (xuất khẩu) và `IMP-261198`, `IMP-261202` (nhập khẩu). Mỗi dòng hiển thị hạn **CFS cut-off** và **SI cut-off** kèm đếm ngược theo mốc giờ mô phỏng `DATA.cutOffDemoNow = 10/12/2026 10:30`, trạng thái **Hàng hoá** / **Chứng từ** (Đã cập nhật / Chưa cập nhật), danh sách cảnh báo, nút **“Ghi nhận hàng hoá”** / **“Ghi nhận chứng từ”**.
- Cách xác định: hàng hoá đã cập nhật nếu lô có phân bổ container (hoặc bấm ghi nhận); chứng từ theo trạng thái ghi nhận của từng lô (dữ liệu mẫu + nút bấm). Quá hạn cut-off → cảnh báo đỏ “Quá hạn CFS/SI cut-off…: chưa cập nhật hàng hoá/chứng từ”; còn ≤24 giờ → cảnh báo vàng “Sắp đến … cut-off: chưa cập nhật …”; còn xa → “Chưa cập nhật … (hạn …)”; đầy đủ → “Đã cập nhật trước cut-off.” Cảnh báo tự cập nhật khi bấm ghi nhận hoặc khi thêm container vào phân bổ.
- Kiểm thử: smoke PASS (5 cut-off entries, code/class), E2E **27/27 PASS** (thêm kịch bản: export 3 dòng, SHP-261201 thiếu chứng từ → cảnh báo SI, SHP-261204 thiếu cả hàng hoá + chứng từ → cảnh báo CFS+SI; bấm ghi nhận chứng từ/hàng hoá → cảnh báo tương ứng biến mất; chuyển nhập khẩu → IMP-261202 quá hạn, IMP-261198 không cảnh báo), `glass-audit` 10/10, visual QA `--tag glass` `issues: none`; ảnh `glass-cargo-calc-1440.png` (full page) đã có card cut-off; tổng 35 ảnh `glass-*`.
- Lưu ý: mốc giờ là mốc mô phỏng, không phải giờ hệ thống thật; trạng thái chứng từ của từng lô là dữ liệu mẫu + ghi nhận tay (chưa tự suy từ chứng từ thật); lưu RAM, F5 về mặc định.

## Rà soát contrast chữ/nền (24/12/2026)

- Thêm `scripts/contrast-audit.cjs`: chụp render 7 màn, lấy mẫu màu nền thật, composite màu chữ CSS lên nền và tính tỉ lệ WCAG.
- Phát hiện chữ bị chìm ở vài chỗ: nút primary ~2.1–2.4:1, tab-pill lọc ~2.2–2.6:1, header bảng ~2.7–2.9:1, nhãn nhóm sidebar ~2.85:1, mũi tên workflow ~2.4:1, chữ phụ 10–11px ~2.7–3.8:1.
- Đã chỉnh trong `glass.css`: tăng lớp tint kính (`--glass-tint 0.36 → 0.54`, sidebar/topbar/active nav tối hơn), làm tối nút primary/outline/soft-danger, tab-pill, header bảng, badge, contact-tag, score-pill, copilot FAB; nâng alpha toàn bộ chữ phụ/nhãn lên 0.80–0.98 (`--text-muted 0.9`, `--text-subtle 0.8`, `cell-sub 0.98`); chữ chart SVG `0.9`; gradient giữ tông xanh dương nhạt (`#1a4f9c → #2a6cc0 → #4384d2 → #4f8bd8`).
- Đo lại (lúc đó 7 màn): **0 phần tử chữ dưới 3:1**; 22/1.255 phần tử còn 4.09–4.49:1 (nhãn 10–11px, sát dưới AA 4.5:1). Sau khi thêm màn Lô hàng & Booking (Phase 1.11) đo lại 8 màn: 0 dưới 3:1, 31/1.483 dưới AA (đều ≥4.03:1). Chi tiết: `QA-CHECKLIST.md` mục 14, `TRANG-THAI-BAN-GIAO.md` mục 3.5.

## Đã bổ sung ở Phase 1.11 (24/12/2026) — Nghiệp vụ lõi: lô hàng, booking, báo giá, hải quan, hóa đơn, công việc & duyệt

- **Màn thứ 8 — “Lô hàng & Booking”** (`data-view="shipments"`, badge `#navShipmentCount`): danh sách 5 lô mẫu (SHP-261201/204/211, IMP-261198/205), 4 KPI (tổng lô, đang xử lý, yêu cầu chờ duyệt, công nợ phải thu), tìm kiếm + lọc theo 8 chặng, bảng trạng thái Booking/Báo giá/Hải quan/Hóa đơn/Công việc.
- **CRUD lô hàng** (RAM): nút “+ Thêm lô hàng”, form thêm/sửa có validate (khách, tuyến, ETD/ETA dd/mm/yyyy, số kiện/khối lượng/CBM ≥ 0), mã tự sinh theo mảng (SHP-/IMP-/DOM-), xoá lô; lô mới cũng được thêm vào bảng queue Dashboard và đồng bộ khi sửa/xoá.
- **Hồ sơ chi tiết 6 tab**: Tổng quan (meta, ghi chú, tóm tắt trạng thái); **Booking** (trạng thái, hãng tàu, số booking, tàu/chuyến, ETD/ETA, SI/CFS cut-off, container dự kiến, ghi chú); **Báo giá** (số, trạng thái, hiệu lực, bảng dòng phí thêm/xoá/sửa, tính tổng VNĐ); **Tờ khai hải quan** (số tờ khai, loại, chi cục, trạng thái, ngày nộp/thông quan); **Hóa đơn & thanh toán** (số HĐ, ngày, hạn, giá trị, trạng thái tự suy Chưa phát hành/Chưa thanh toán/Một phần/Đã thanh toán, lịch sử thanh toán thêm/xoá, nút “Thu đủ”); **Công việc & duyệt** (thêm/tick/xoá task, gửi yêu cầu duyệt, Duyệt/Từ chối — duyệt/từ chối báo giá hoặc tờ khai tự cập nhật trạng thái tương ứng).
- **Chuyển chặng 8 bước** (Mới tạo → Booking → Chuẩn bị chứng từ → Hải quan → Đang vận chuyển → Đã giao hàng → Đã xuất hóa đơn → Đã đóng lô) có kiểm tra điều kiện: booking phải “Đã xác nhận”; có số tờ khai mới vào Hải quan; tờ khai “Đã thông quan” mới sang Vận chuyển; có số HĐ + giá trị mới xuất HĐ; thu đủ mới đóng lô; có nút “Lùi chặng” và toast lý do khi bị chặn.
- Kiểm thử: smoke PASS; E2E **30/30 PASS** (thêm 3 kịch bản: list/search/filter/CRUD; sửa booking/quote/customs/invoice/payment/task/approval; chặn chuyển chặng + happy path đủ 8 bước rồi dọn dữ liệu); `glass-audit` **11/11 states**; visual QA `issues: none` (8 màn); `qa-states` 17 trạng thái; ảnh mới `glass-shipments-1440/1280/390.png` + `glass-shipments-1440.png` (trạng thái, ghi đè ảnh view 1440); tổng 38 ảnh `glass-*`.
- Lưu ý: toàn bộ dữ liệu lưu RAM, xoá/tải lại trang mất; chưa có DB/auth/RBAC/audit log thật; “người duyệt” là nhãn “Điều phối viên”, chưa có đăng nhập; duyệt chưa có lịch sử bất biến; chưa xuất PDF hóa đơn/báo giá.

## Đã bổ sung ở Phase 1.12 (24/12/2026) — Phân quyền mô phỏng: Quản trị / Nhân viên

- **Người dùng & vai trò mô phỏng** (`DATA.authRoles`, `DATA.authUsers`, `DATA.authPermissions`): Quản trị (wildcard `*`) và Nhân viên (12 quyền giới hạn); 3 người dùng mẫu — Trần Minh Quân (Quản trị), Nguyễn Thu Hà / Vũ Thị Lan (Nhân viên). Chọn người dùng ở **sidebar → “Người dùng mô phỏng”** (`#authUserSelect`); badge vai trò hiện tại trên topbar (`#authRoleBadge`); nút **“Xem quyền”** (`#btnAuthInfo`) mở modal ma trận 20 quyền × 2 vai trò. Mặc định khi mở trang là Quản trị; F5 quay lại Quản trị.
- **Quyền Nhân viên:** xem tất cả; tạo/sửa lô hàng, sửa booking/báo giá/tờ khai, thêm/sửa/xoá công việc, gửi yêu cầu duyệt, thêm/sửa liên hệ & container, ghi nhận cut-off, tick giấy tờ tuân thủ, chạy đối soát Debit Note & chạy thử workflow, upload/tra cứu.
- **Chỉ Quản trị:** xoá lô hàng / liên hệ / container; sửa hóa đơn & ghi nhận/xoá thanh toán; duyệt/từ chối yêu cầu; chốt duyệt Debit Note; bật/tắt workflow.
- **Thực thi phía UI + kiểm tra trong handler:** nút bị `disabled` kèm `title` giải thích; tab Hóa đơn hiện banner “Chỉ Quản trị được sửa hóa đơn & ghi nhận thanh toán”, các ô/nút bị khoá; tab Công việc & duyệt hiện nhãn “Chỉ Quản trị được duyệt”; các handler gọi `requirePermission(...)` để chặn cả khi bị gọi trực tiếp (toast nêu lý do). Người xử lý yêu cầu duyệt ghi theo tên người dùng hiện tại.
- Kiểm thử: smoke PASS (roles/users/permissions + 8 guard); E2E **31/31 PASS** (thêm kịch bản RBAC: mặc định Quản trị, mở ma trận quyền, chuyển Nhân viên → nút xoá lô/liên hệ/container bị khoá, hóa đơn read-only, duyệt bị khoá, workflow toggle bị khoá, Debit approve bị khoá; vẫn thêm được task, sửa booking/báo giá/tờ khai, thêm liên hệ; chuyển lại Quản trị mở khoá; reload reset). `glass-audit` 11/11, visual QA `issues: none`, `qa-states` 18 ảnh (thêm `glass-permission-matrix-1440.png`), tổng 39 ảnh `glass-*`; contrast: 0 dưới 3:1, 39/1.515 nhãn nhỏ dưới AA (≥4.03:1).
- Lưu ý: RBAC chỉ mô phỏng phía trình duyệt (client-side), **không phải đăng nhập/bảo mật thật**; chưa có backend/DB; đổi vai trò chỉ ẩn/khoá UI và chặn handler, không bảo vệ dữ liệu; trạng thái người dùng lưu RAM.

## Đã bổ sung ở Phase 1.13 (25/12/2026) — Hoàn thiện hồ sơ lô hàng: số chứng từ tự động, in PDF, xuất CSV, lịch sử thao tác

- **Tự sinh số chứng từ** khi để trống lúc lưu: booking `BKG-2612-xxx`, báo giá `QT-2612-xxx`, tờ khai `TK-2612-xxx`, hóa đơn `INV-2612-xxx` (chỉ sinh khi giá trị hóa đơn > 0); bộ đếm dùng chung `state.nextDocSeq` bắt đầu 101, bỏ qua số đã tồn tại; vẫn cho nhập số thật (không ghi đè nếu đã có). Ô nhập có placeholder “Để trống sẽ tự sinh”; ghi chú trong từng tab.
- **In / Lưu PDF báo giá & hóa đơn**: nút “In / Lưu PDF” trong tab Báo giá (`#btnPrintQuote`) và Hóa đơn (`#btnPrintInvoice`, bị khoá khi chưa có số hóa đơn) mở modal xem trước phiếu trắng (`#printArea`, `.print-doc`) gồm tiêu đề, số chứng từ, khách hàng/tuyến, bảng dòng phí, tổng tiền (và với hóa đơn: trạng thái, đã thu/còn lại, lịch sử thanh toán); nút `#btnDoPrint` gọi `window.print()`; CSS `@media print` chỉ in vùng `#printArea`. In ấn thực tế dùng hộp thoại In của trình duyệt để lưu PDF.
- **Xuất CSV danh sách lô hàng**: nút “Xuất CSV” ở toolbar (`#btnExportShipments`) xuất đúng các dòng đang lọc/tìm kiếm ra `lo-hang.csv` (UTF-8 BOM, 25 cột: mảng, khách, tuyến, mode, ETD/ETA, chặng, trạng thái & số booking/báo giá/tờ khai/hóa đơn, tổng báo giá, giá trị HĐ, đã thu, còn lại, công việc, chờ duyệt); dùng Blob + tải về như xuất CSV danh bạ.
- **Lịch sử thao tác (audit log mô phỏng)**: `DATA.coreAuditLog` (6 mục mẫu) + `state.coreAuditLog`; mọi thao tác trên hồ sơ được ghi `time` thực, `user` + `role` theo người dùng mô phỏng hiện tại, `action`, `detail` (tạo/sửa/xoá lô, lưu booking/báo giá/tờ khai/hóa đơn, ghi nhận/xoá thanh toán, thêm/tick/xoá task, gửi yêu cầu duyệt, duyệt/từ chối, chuyển/lùi chặng). Tab **“Lịch sử”** (`data-ship-tab="history"`) liệt kê mới nhất ở trên kèm badge vai trò; giới hạn 500 mục, lưu RAM.
- Kiểm thử: smoke PASS (seed audit log + code/style hooks); E2E **33/33 PASS** (thêm 2 kịch bản: tạo lô mới → lịch sử “Tạo lô hàng” → lưu booking/báo giá/tờ khai/hóa đơn để trống số → tự sinh đúng `BKG-/QT-/TK-/INV-2612-xxx`, lịch sử có đủ 4 thao tác, xoá dọn; mở SHP-261201 → xem trước in báo giá & hóa đơn (nội dung, tổng 101.500.000 VNĐ), kiểm tra `window.print()` được gọi, xuất CSV đọc lại blob có header “Mã lô” + SHP-261201 + IMP-261198). `glass-audit` 11/11, visual QA `issues: none`, `qa-states` thêm `glass-quote-print-1440.png` (19 state, 40 ảnh `glass-*`); contrast 0 dưới 3:1, 39/1.515 dưới AA (≥4.03:1).
- Lưu ý: in PDF phụ thuộc hộp thoại In của trình duyệt (chưa có thư viện PDF); số chứng từ tự sinh chỉ mang tính demo, không thay số thật của hãng tàu/hải quan/kế toán; lịch sử lưu RAM, không bất biến, không thay audit log phía server; CSV xuất theo bộ lọc hiện tại, chưa import ngược.

## Đã bổ sung ở Phase 1.14 (25/12/2026) — Nhập CSV lô hàng, gợi ý báo giá từ Rate Card, xuất CSV lịch sử, dọn dữ liệu mẫu

- **Nhập CSV lô hàng** (nút `#btnImportShipments` + `#shipCsvInput` trong màn Lô hàng & Booking):
  - **Tải mẫu CSV** (`#btnTemplateShipments` → `mau-nhap-lo-hang.csv`, 16 cột, 1 dòng ví dụ).
  - Parser CSV hỗ trợ dấu ngoặc kép/commas trong ô (`parseCsvText`); cột bắt buộc: **Khách hàng, Tuyến, ETD, ETA** (`dd/mm/yyyy`, kiểm tra ngày thực `isValidDdMmYyyy`, ví dụ `32/13/2026` bị báo lỗi); cột tuỳ chọn: Mã lô (để trống sẽ tự sinh theo mảng), Mảng (nhận id / tên / shortName; trống = mảng đang chọn), Phương thức, Dịch vụ, Incoterm, Người phụ trách, Hàng hoá, HS Code, Số kiện, Gross kg, CBM, Ghi chú.
  - Kiểm tra theo dòng: thiếu cột/khách/tuyến, ngày sai, mảng không hợp lệ, số âm, mã lô sai định dạng hoặc trùng (với hồ sơ hiện có & queue). Kết quả mở modal **“Kết quả nhập CSV lô hàng”**: số dòng thành công/lỗi, danh sách dòng lỗi + lý do (kèm số dòng), danh sách lô đã nhập; lô mới ở chặng “Mới tạo”, đủ sub-record mặc định, đồng bộ queue Dashboard, ghi lịch sử “Nhập CSV lô hàng”; chọn lô đầu tiên vừa nhập; cập nhật badge; giới hạn tệp 2 MB, chỉ nhận `.csv`; lưu RAM.
  - Quyền: cần `shipment.create` (cả Quản trị & Nhân viên đều có).
- **Gợi ý báo giá từ Rate Card** (`DATA.rateCardTemplates`: 8 mẫu — FCL 20'DC, 40'HC, 2/3/4×40'HC, LCL, Air freight, Road; có `oceanUnitPrice`, `thcUnitPrice`/`thcFee`, `cfsUnitPrice`, `docsFee`, `effective`, `note`):
  - Tab **Báo giá** hiển thị ghi chú rate card khớp phương thức + nút **“Điền từ rate card”** (`#btnQuoteFromRateCard`, disabled nếu chưa có mẫu). Bấm → thay toàn bộ dòng phí hiện tại bằng các dòng tính theo rate card (FCL: Ocean freight/THC/Chứng từ/CFS theo số container; LCL: theo CBM; Air: theo Gross kg; Road: trọn chuyến), ghi chú “Sinh từ rate card Q4/2026 — …”, ghi lịch sử “Điền báo giá từ rate card”, toast tổng tiền. Cần quyền `quote.edit`.
  - Kiểm chứng: SHP-261211 (FCL 4×40'HC) ban đầu 237.500.000 VNĐ → rate card 52.000.000/40'HC → tổng 225.500.000 VNĐ; SHP-261201/204/IMP-261198 cho kết quả trùng khớp dữ liệu mẫu (101.5M / 225.5M / 23.92M).
- **Xuất CSV lịch sử**: nút `#btnExportShipHistory` trong tab **Lịch sử** → `lich-su-<mã lô>.csv` (UTF-8 BOM; cột Thời gian, Người dùng, Vai trò, Mã lô, Hành động, Chi tiết) theo đúng lô đang xem.
- **Dọn dữ liệu mẫu lệch:** tracking ops-export SHP-261201 sửa ETD `12/12 → 14/12`, ETA `04/01 → 06/01/2027` cho khớp queue/core/risk Roll tàu; tiêu đề Debit Note #DN-2026-089 sửa tuyến `HPH → LAX` → `CMT → SAV` cho khớp SHP-261211; kiểm tra ngày nhập CSV dùng lịch thực (cả form tạo/sửa lô cũng dùng `isValidDdMmYyyy`).
- Kiểm thử: smoke PASS (rate card templates + helper/hook); E2E **35/35 PASS** (thêm 2 kịch bản: tải mẫu CSV; nhập CSV 2 dòng hợp lệ + 3 dòng lỗi (ngày `32/13/2026`, thiếu khách, trùng mã SHP-261201) → báo đúng “Dòng lỗi / bỏ qua (3)”, bảng 7 lô, badge 7, chọn lô đầu, xoá dọn về 5; SHP-261211 bấm rate card → tổng 225.500.000 VNĐ, ghi chú “Sinh từ rate card”, đơn giá 52.000.000, lịch sử có thao tác, xuất CSV lịch sử đọc lại blob có header “Thời gian” + “Gửi yêu cầu duyệt” + SHP-261211). `glass-audit` 11/11, visual QA `issues: none` (8 màn × 3 viewport), `qa-states` thêm `glass-quote-ratecard-1440.png` (20 state, 41 ảnh `glass-*`); contrast 0 dưới 3:1, 39/1.519 dưới AA (≥4.03:1).
- Lưu ý: nhập CSV chỉ tạo lô cơ bản (không nhập booking/quote/customs/invoice/task/approval/stage từ file); chưa hỗ trợ .xlsx; rate card là mẫu cố định trong `DATA.rateCardTemplates`, chưa chỉnh trên UI, chưa theo tuyến/hãng tàu thực; nút “Điền từ rate card” thay thế toàn bộ dòng phí hiện tại (không hỏi xác nhận); lịch sử xuất theo đúng lô, lưu RAM; chưa lưu lịch sử qua localStorage.

## Đã bổ sung ở Phase 1.15 (25/12/2026) — Nút đổi giao diện Sáng / Tối / Theo hệ thống

- **Nút đổi giao diện ở topbar:** `#btnThemeToggle` (icon mặt trời khi Sáng / mặt trăng khi Tối; có chấm nhỏ khi chọn “Theo hệ thống”) + popover `#themeMenu` 3 mục `role="menuitemradio"`: **Sáng** (xanh kính — giữ nguyên giao diện hiện tại, mặc định), **Tối** (chủ đạo đen — kính trắng mờ trên nền đen/xanh đen), **Theo hệ thống**. Đóng menu bằng Esc / click ngoài; thao tác bàn phím có focus-visible; chọn xong hiện toast.
- **Lưu & khôi phục:** `localStorage['logiai-theme']` = `light | dark | system` (mặc định `light`); script nhỏ trong `<head>` đặt `html[data-theme]` trước khi vẽ để tránh nháy (FOUC); “Theo hệ thống” lắng nghe `prefers-color-scheme` và tự đổi khi OS đổi; cập nhật `<meta name="theme-color" id="metaThemeColor">` (light `#1a4f9c`, dark `#05080f`); đặt `color-scheme: light/dark` để select/scrollbar/input native hợp theme.
- **Theme Tối (black-dominant glassmorphism):** `html[data-theme="dark"]` ghi đè token (`--glass-tint`, `--gradient-bg`, chart tokens, legacy tokens) + phần overrides cho nền body (gradient đen `#05080f → #0a1524 → #0f1f36 → #070d17`), glass cards/panels/modal/drawer/copilot/toast (giữ rgba trắng mờ + blur, border sáng, shadow tối), sidebar/topbar, nav active, input/select/th, header/footer modal; overlay backdrop tối hơn; vẫn giữ cấu trúc glass hợp checklist (glass-audit PASS 11/11 ở cả 2 theme). Theme Sáng giữ nguyên 100%.
- **Luôn nền trắng khi in:** `.print-doc` / `#printArea` được ép nền `#f7fbff`, chữ navy, bảng `#e8f1fb` ở cả hai theme; in báo giá/hóa đơn trong theme Tối vẫn ra phiếu trắng (đã có test E2E + ảnh `glass-dark-ui-quote-print-1440.png`).
- **Chart SVG đổi màu theo theme:** `renderOtifChartSVG` và sparkline trong drawer nhà vận chuyển chuyển từ màu cứng sang token `--chart-grid/label/line/forecast/dot-fill/dot-stroke/area/target/tip-bg/tip-text/warn`; theme Tối có bộ màu riêng, theme Sáng giữ nguyên màu cũ.
- **Kiểm thử:** smoke PASS (hook index/JS/CSS/theme tokens + chart tokens); E2E **36/36 PASS** (thêm kịch bản `theme toggle: light/dark/system, persistence, print stays white`: mặc định Sáng → mở menu 3 mục → chọn Tối (`data-theme=dark`, `data-mode=dark`, lưu localStorage, nền card `rgba(255,255,255,.07)`, nền body gradient) → reload vẫn Tối → in báo giá trong Tối vẫn nền trắng `rgb(247,251,255)` → giả lập OS dark + chọn Theo hệ thống → tự Tối; giả lập OS light → tự Sáng; trả về Sáng & reload). `glass-audit` **11/11** theme Sáng và **11/11** theme Tối; visual QA 8 màn × 3 viewport × 2 theme `issues: none` (24 ảnh Sáng + 24 ảnh `glass-dark-*`); contrast theme Tối: **0 phần tử dưới AA** (thấp nhất ~5.63:1 trên 8 màn), theme Sáng giữ 0 dưới 3:1 / 39 nhãn nhỏ dưới AA (≥4.03:1); `qa-states` thêm 4 ảnh trạng thái Tối (`glass-dark-ui-dashboard-1440.png`, `glass-dark-ui-quote-print-1440.png`, `glass-dark-ui-theme-menu-1440.png`, `glass-dark-ui-permission-1440.png`) → 24 ảnh trạng thái, tổng 69 ảnh `glass-*`.
- **Lưu ý:** tùy chọn theme lưu theo từng trình duyệt/máy (`localStorage`), không đồng bộ qua GitHub/giữa các máy; theme Tối dùng bộ overrides + token ở cuối `glass.css` (chưa tách file riêng), một số màu trắng-alpha trang trí của theme Sáng vẫn giữ; “Theo hệ thống” chỉ theo `prefers-color-scheme` của OS (không theo giờ); chưa có theme theo mùa/đổi màu nhấn tuỳ chỉnh; ảnh chụp dark hiện dùng chung thư mục `assets/qa/`; script audit/visual/contrast hỗ trợ `--theme dark`, chưa tự chạy cả 2 theme trong một lần gọi.

## Đã bổ sung ở Phase 1.17 (25/12/2026) — Trải nghiệm vận hành & nền tảng

- **Trung tâm thông báo:** nút chuông `#btnNotifications` + badge `#notifBadge` (số chưa đọc) + panel `#notifPanel` (`#notifSummary`, `#notifList`, nút `#btnMarkAllNotifs`, nền xanh đậm gần đục để đọc rõ; dark mode có nền riêng). Danh sách **tự tổng hợp**: (1) yêu cầu duyệt đang chờ (gồm nhãn “Duyệt 2 cấp” + trạng thái cấp), (2) công nợ hóa đơn đã phát hành chưa thu đủ, (3) cảnh báo cut-off CFS/SI theo mảng hiện tại. Click thông báo → đánh dấu đã đọc, đóng panel, điều hướng thẳng tới lô + tab (tasks/invoice) hoặc màn Chứng từ → card Cut-off; “Đọc tất cả”; đóng bằng Esc/click ngoài; trạng thái đọc lưu Set trong RAM.
- **Duyệt nâng cao (trong tab Công việc & duyệt):**
  - **Duyệt 2 cấp** cho yêu cầu loại “Duyệt thanh toán” (`requiredLevels: 2`, `approvedLevel`, `levelLogs`): Quản trị duyệt cấp 1 (vẫn `pending`, badge “Chờ duyệt cấp 2/2”, nút “Duyệt cấp 2/2”) → duyệt cấp 2 mới “Đã duyệt” và thực thi side-effect; từ chối ở bất kỳ cấp nào → “Từ chối”.
  - **Rút yêu cầu:** nút “Rút yêu cầu” cho yêu cầu đang chờ, dành cho người gửi hoặc Quản trị → trạng thái “Đã rút”, ghi người/thời gian xử lý; staff khác vẫn bị khoá duyệt như cũ.
  - **Bình luận:** mỗi yêu cầu có luồng bình luận (người dùng + badge vai trò + thời gian thực + nội dung), ô nhập + nút “Gửi” (Enter cũng gửi), ghi lịch sử “Bình luận yêu cầu duyệt”; cả hai vai trò đều bình luận được.
  - Seed: thêm yêu cầu `ap-201-2` “Duyệt thanh toán hóa đơn INV-2612-001” (2 cấp, đang chờ) cho SHP-261201; bình luận mẫu cho yêu cầu duyệt tờ khai SHP-261204.
- **Hash routing / deep-link:** `#/<view>/<ship>/<tab>?ops=&stage=&q=&group=`; `buildAppHash`/`syncHashToLocation` dùng `history.replaceState` sau mỗi `renderView`; `parseAppHash`/`applyHashStateFromLocation` áp dụng khi mở trang hoặc khi `hashchange`; hỗ trợ view, chọn lô, tab hồ sơ (overview/booking/quote/customs/invoice/tasks/history), ops, lọc chặng + tìm kiếm lô, lọc nhóm + tìm kiếm danh bạ; hash không hợp lệ bị bỏ qua an toàn. F5/share link mở đúng màn/lô/tab/bộ lọc.
- **Lưu trữ & sao lưu:** `logiai-prefs-v1` + `logiai-state-v1` (localStorage) — mặc định **tắt**; bật trong **Cài đặt** để F5 không mất hồ sơ/liên hệ/phân bổ/lịch sử/trạng thái duyệt/notifications đã đọc (không lưu tệp đã upload & claim/workflows chạy); **Xuất JSON sao lưu** tải `logiai-backup-*.json`; **Nhập JSON sao lưu** kiểm version 1 + cấu trúc rồi khôi phục; **Khôi phục dữ liệu mẫu** (có confirm) reset toàn bộ `DATA` (snapshot ban đầu) + state + counters + UI, xoá tệp upload, giữ tuỳ chọn theme.
- **Màn Cài đặt:** mở từ link **“Cài đặt”** trong hộp người dùng (sidebar) — `#btnSettings` mở modal “Cài đặt & dữ liệu”: bật/tắt tự lưu localStorage, xuất/nhập JSON, khôi phục dữ liệu mẫu; thông tin hiển thị/định dạng (giao diện hiện tại, Ngôn ngữ Tiếng Việt (VI), ngày dd/mm/yyyy, tiền VND, múi giờ Asia/Ho_Chi_Minh GMT+7 — cố định trong demo); thông tin tài khoản mô phỏng.
- **Đăng nhập/đăng xuất mô phỏng:** link **“Đăng xuất”** (`#btnLogout`) trong hộp người dùng → overlay `#loginOverlay` (chọn tài khoản `#loginUserSelect`, nút `#btnLoginSubmit`); đăng nhập lại đổi `currentUserId`/vai trò, cập nhật select sidebar + badge topbar; phiên lưu RAM (F5 quay lại Quản trị). Vẫn giữ select người dùng mô phỏng cũ để đổi vai trò nhanh.
- **Kiểm thử:** smoke PASS (data/hook/helper/CSS); E2E **42/42 PASS** — thêm 6 kịch bản: notifications (badge/panel/8 mục/click deep-link/mark-all/Esc), approvals (duyệt cấp 1 → cấp 2, comment, lịch sử, rút yêu cầu), hash deep-links (mở trang với hash, hashchange lô/tab, ops, contacts q/group, hash lạ), settings export/import JSON (đọc blob, thêm task rồi import khôi phục), persistence + reset (bật lưu → thêm task → F5 còn task → tắt lưu → reset về 5 lô/17 liên hệ), login/logout (overlay, đổi sang Nhân viên rồi Quản trị). `glass-audit` 11/11 cả 2 theme; visual QA 8 màn × 3 viewport × 2 theme `issues: none`; contrast theme Sáng 0 dưới 3:1 / 38 nhãn nhỏ dưới AA (38/1.543, ≥4.03:1), theme Tối 0 dưới AA (thấp nhất 5.63:1); `qa-states` thêm 4 ảnh trạng thái `glass-notifications-1440.png`, `glass-settings-1440.png`, `glass-ship-tasks-1440.png`, `glass-login-1440.png` → 28 ảnh trạng thái, tổng 73 ảnh `glass-*`.
- **Lưu ý:** đăng nhập mô phỏng (không auth thật); hash dùng `replaceState` nên nút Back của trình duyệt không duyệt lịch sử view trong app (chỉ F5/share link/hashchange); localStorage không lưu File upload, trạng thái claim/vision và không đồng bộ giữa các máy (dùng Xuất/Nhập JSON để chuyển); “Cài đặt” chưa đổi được ngôn ngữ/định dạng ngày/tiền tệ; notifications tính lại từ dữ liệu hiện tại (không lưu lịch sử thông báo); duyệt 2 cấp chỉ áp dụng cho loại “Duyệt thanh toán” (các loại khác 1 cấp); Phase 1.16 (nối hồ sơ lô: tab Tài liệu, liên kết booking↔phân bổ↔cut-off↔compliance↔tracking, confirm/xoá mềm/dirty-guard) chưa làm.

## Một câu tóm tắt

Webapp gốc là demo tĩnh 100% (không backend, “AI” chỉ là rule-based + dữ liệu mẫu), chưa đủ cho một quy trình forwarder thật. Phase 1 + 1.2 → 1.11 đã hoàn thiện bản demo UI (hiện dùng giao diện **Glassmorphism xanh dương nhạt**), chạy tốt desktop/mobile, có nhãn mô phỏng rõ ràng, **8 màn** gồm nghiệp vụ lõi lô hàng (CRUD + booking + báo giá + tờ khai hải quan + hóa đơn/thanh toán + công việc/duyệt + chuyển chặng có kiểm tra), upload chứng từ (RAM), hộp thư mô phỏng, tra cứu hành trình tàu, phân bổ container/seal/chuyến FCL & LCL, danh bạ (CRUD + CSV), tính cước khối lượng vs thể tích, soát giấy tờ đặc biệt và cảnh báo cut-off CFS/SI, kèm phân quyền Quản trị/Nhân viên, tự sinh số chứng từ, in báo giá/hóa đơn, xuất CSV, lịch sử thao tác, nhập CSV, gợi ý báo giá từ rate card, đổi giao diện Sáng/Tối/Theo hệ thống, trung tâm thông báo, duyệt 2 cấp/bình luận/rút yêu cầu, hash deep-link, lưu localStorage/backup JSON, Cài đặt, đăng nhập mô phỏng, bộ kiểm thử + ảnh before/after. **Việc tiếp theo:** duyệt giao diện → commit/push lên **repo GitHub của riêng bạn** (thư mục tuỳ chọn, copy thêm `glass.css`); dọn kỹ thuật tuỳ chọn; nếu làm sản phẩm thật thì chọn Phase 2 (backend/DB/auth/RBAC/audit log thật).
