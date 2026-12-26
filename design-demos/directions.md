# Hướng thiết kế giao diện LogiAI OS — bớt “AI-generated”

Ngày: 26/12/2026. Theo quy trình 花叔Design (3 hướng thiết kế thật cho người dùng chọn trước khi áp vào app).
Trạng thái: **đã chọn hướng B + trục giờ C** (`direction-approved.md`); app `redesigned/` chưa bị thay đổi.

## Spec dùng chung cho 3 hướng

- **Sản phẩm:** LogiAI OS — web app vận hành logistics/XNK cho forwarder Việt Nam (demo tĩnh, dữ liệu mẫu).
- **Người xem/người dùng:** điều phối viên, chứng từ, kế toán, quản lý ca — ngồi 8 giờ/ngày trước màn hình desktop, cần đọc nhanh lô nào có vấn đề, mốc nào sắp tới, ai đang làm gì.
- **Màn trình bày trong bản phác thảo:** màn “Tổng quan” (dashboard) + khung điều hướng 8 màn; dữ liệu thật từ `redesigned/data.js` (3 mảng vận hành, lô hàng, cut-off, rủi ro, hoá đơn).
- **Định dạng thống nhất để so sánh:** desktop 1440×900 (responsive 390×844), HTML thuần offline (không CDN, font hệ thống + mono cho số), tương tác thật: đổi mảng vận hành, chọn lô, đổi tab/chi tiết.
- **Thông điệp:** “phần mềm chạy việc thật, bình tĩnh, đáng tin” — không hào nhoáng kiểu AI demo.
- **Cảm giác:** khô, chuyên nghiệp, mật độ cao vừa phải; ưu tiên số liệu/tình trạng/công việc hơn trang trí.
- **Ràng buộc:** giữ dữ liệu & luồng hiện có; icon được phép thay; không dùng ảnh AI; tiếng Việt nghiệp vụ; không gradient/emoji/bo góc lớn/glass blur.

## Form 五问 cho màn Tổng quan

1. **Narrative role:** mỗi sáng điều phối viên mở lên trả lời 3 câu: lô nào có vấn đề, tiền/tiến độ đang ở đâu, việc gì làm trước.
2. **Audience distance:** người dùng cách màn hình 50–70 cm, đọc quét theo dòng, không phải người ngắm landing page.
3. **Visual temperature:** thấp — sổ/phiếu vận hành, không phải “sản phẩm AI hào nhoáng”.
4. **Capacity:** 5–9 lô trong một mảng, 3 mảng, 3–5 cut-off, 3 rủi ro; cần thấy cùng lúc trên 1–2 màn hình 1440×900.
5. **Visual motif:** “bảng kê việc đang chạy” lấy từ tờ lệnh/phiếu vận đơn và sổ theo dõi chuyến, không phải dashboard thẻ KPI.

## Sáu ứng viên (ba logic, mỗi logic hai hướng)

| # | Logic & nguồn | Cơ chế vay một lớp | Không vay (tự lớn từ đề tài) | Skeleton | Chủ chất liệu | Ghi chú |
|---|---|---|---|---|---|---|
| 1 | **Best designer:** Massimo Vignelli / Unimark — hệ thống manual, grid cứng, chữ grotesque, nét kẻ | Lưới 12 cột, đường kẻ đen làm cấu trúc, thứ bậc bằng cỡ chữ & đường kẻ, không thẻ/không bóng | Không lấy đỏ-black-white-khung poster mà tạo bảng kê nền giấy lạnh, mực xanh đen, đỏ chỉ dành cho việc gấp | Tạp chí vận hành: masthead trên cùng, tab mảng, bảng sổ cái dày bên trái + hồ sơ bên phải | Dữ liệu thật (bảng lô, dòng tiền, dòng cut-off) | **Chọn làm bản A** |
| 2 | **Best designer:** Dieter Rams / Braun — thiết bị văn phòng, ít màu, nhãn rõ, module lặp lại | Mọi thông tin có nhãn & vị trí cố định như mặt máy; một màu chức năng duy nhất | Không “mô phỏng máy Braun” — giữ giao diện web phẳng, dùng lưới dòng, không bo góc trang trí | Bảng điều khiển nền xám nhạt, các dải module dọc | Dữ liệu + trạng thái | Ứng viên dự phòng (B’) |
| 3 | **Reference thực:** phần mềm forwarder desktop (kiểu CargoWise/WiseTech, Magaya) — dense master-detail | Màn làm việc chia 2 vùng: danh sách lô bên trái, hồ sơ + tab công việc bên phải; thao tác ngay trên dòng | Không dựng lại giao diện Windows cũ; dùng palette lạnh, điều hướng tối giản hiện đại | Sidebar tối, topbar chọn mảng, bảng trái + panel phải có tab | Dữ liệu (danh sách + hồ sơ) | **Chọn làm bản B** |
| 4 | **Reference thực:** bảng điều phối sân bay/hãng tàu (FIDS, hãng tàu hiển thị lịch) — lấy thời gian làm trục | Trục thời gian ngang làm thứ tự đọc, dòng lô đọc theo mốc cut-off/ETA | Không dùng đèn LED, không làm bảng đen toàn tập như sân bay; chuyển sang tông sáng, tiếng Việt | Bảng chuyến/lô cuộn ngang 06:00–24:00 | Mốc thời gian + trạng thái | Ứng viên dự phòng |
| 5 | **Wheel (ngẫu nhiên):** ops console tối — bảng ca vận hành ban đêm | Nền tối theo ca, số mono, chỉ dùng màu cảnh báo cho việc gấp; rail icon hẹp | Không “neon cyberpunk”; giữ giấy tối trung tính, màu teal/amber/ded chỉ là chức năng | Rail icon 60px + bảng timeline + hàng chờ + cột hãng tàu | Trục thời gian + hàng chờ | **Chọn làm bản C** |
| 6 | **Wheel:** “phiếu lệnh” giấy than (waybill/carbon copy) | Ô phiếu in, dòng kẻ, dấu đóng — trình bày lô như tờ lệnh | Không làm cả app giống tờ giấy than; giữ chức năng web | Trang sổ lệnh 3 liên | Dữ liệu hồ sơ lô | Ứng viên dự phòng |

Ghi chú nguồn: môi trường không có web_search/Playwright nên chưa chụp được reference board trực tiếp cho #3/#4; #1/#2/#5 là design principle đã biết, không sao chép bề mặt cụ thể. Khi triển khai có thể bổ sung reference board thực.

## Ba hướng được chọn làm bản thật (dựng draft HTML + screenshot)

### A. “Sổ điều hành” — `A-so-dieu-hanh.html`

- **Nguồn & cơ chế:** Vignelli/Unimark (grid, đường kẻ, không trang trí) + ẩn dụ tờ lệnh forwarder; lấy “masthead → tab mảng → dải chỉ số → bảng sổ cái + cột hồ sơ” làm xương sống.
- **Tầm nhìn:** nền giấy lạnh `#eef0ee`, mực `#111a21`, xanh đen; 0 bo góc thẻ, 0 bóng đổ; chữ hệ thống 14px, số mono; **không dùng icon** (chỉ dấu vuông nhỏ ở nhãn), tránh pill badge.
- **Điểm mạnh:** giống báo cáo/sổ vận hành chuyên nghiệp, đọc bảng rất nhanh, ít “AI”; in ra cũng giống biểu mẫu thật.
- **Điểm yếu:** không có cảm giác “app desktop” mạnh, người trẻ có thể thấy hơi khô.
- **Ảnh:** `screens/A-full.png`, `screens/A-1440.png`, `screens/A-390.png`.

### B. “Bàn điều phối” — `B-ban-dieu-phoi.html`

- **Nguồn & cơ chế:** phần mềm forwarder desktop (master-detail: sidebar mục, bảng lô bên trái, hồ sơ công việc có tab bên phải) + dải chỉ số thay cho thẻ KPI.
- **Tầm nhìn:** sidebar `#1e2632`, nền `#edf0f4`, panel trắng viền 1px, bo 4px; navy `#234a78` cho active/nút chính; chữ 13.5–14px; icon **bộ nét tự vẽ 16px, stroke 1.6, 8 icon chức năng** (lưới, hộp, tài liệu, hoá đơn, tàu, người, camera, quy trình), ẩn nhãn icon ở nút phụ.
- **Điểm mạnh:** gần cảm giác công cụ làm việc hằng ngày nhất, dễ chuyển từ demo thành sản phẩm; cấu trúc đã có sẵn chỗ cho 8 màn.
- **Điểm yếu:** gần nhiều TMS/ERP hiện có → ít “dấu ấn” riêng hơn.
- **Ảnh:** `screens/B-1440.png`, `screens/B-full.png`, `screens/B-390.png`.

### C. “Bảng ca” — `C-bang-ca.html`

- **Nguồn & cơ chế:** ops console theo ca — rail icon hẹp, **trục thời gian cut-off 06:00–24:00 làm vật thể chính**, hàng chờ xử lý bên dưới, cột hãng tàu.
- **Tầm nhìn:** nền `#0f1318`, panel `#141a21`, viền `#232d38`; teal/amber/đỏ chỉ cho trạng thái; mono cho mã/thời gian; icon **8 icon hình học đơn giản 18px, stroke 1.6** trên rail tối; không thẻ KPI.
- **Điểm mạnh:** khác biệt rõ, nhìn theo thời gian cut-off là công việc thật của điều phối; phù hợp ca đêm/phòng ops.
- **Điểm yếu:** tối có thể mỏi mắt nếu dùng cả ngày; người dùng quen nền sáng cần làm quen.
- **Ảnh:** `screens/C-full.png`, `screens/C-1440.png`, `screens/C-390.png`.

## Hướng icon (áp cho cả 3, theo yêu cầu “đổi icon nhìn bớt AI hơn”)

- Bỏ emoji, bỏ icon trang trí ở tiêu đề/nút có chữ, bỏ icon đổ màu nền/bo tròn kiểu app AI.
- Dùng bộ icon nét mảnh đồng nhất: 16–18px, `stroke-width: 1.6`, `stroke-linecap/linejoin: round`, không fill, chỉ còn 8 biểu tượng chức năng cho 8 màn (lưới, container, tài liệu, hoá đơn, tàu, danh bạ, camera POD, sơ đồ quy trình).
- Logo: chữ wordmark “LogiAI” + dấu hình học đơn giản (vuông/hai nét ngang) thay khối outline “nhà/tàu” của bản hiện tại; không dùng biểu tượng “lóe AI”.
- Nút hành động chính dùng chữ, chỉ giữ icon dấu cộng (tạo mới) hoặc kính lúp; không dùng mũi tên “→” ở đuôi nút.

## Việc diễn ra sau khi bạn chọn

1. Ghi lựa chọn của bạn vào `direction-approved.md` (trích nguyên lời).
2. Viết assumptions + map selector hiện có (giữ toàn bộ ID/selector/test; thay theme layer; cập nhật `smoke-test`, `e2e-test`, `glass-audit`/`contrast-audit`/`visual-qa` sang bộ audit mới).
3. Áp UI ra toàn bộ 8 màn + các tab/modal/drawer (theme sáng/tối nếu cần), 2 vòng polish, chạy lại toàn bộ QA.
