# Phân tích webapp gốc — LogiAI OS demo

## 1. Hiện trạng kỹ thuật

Webapp tải từ `https://sunlight3d.github.io/ColeVN/logiai-demo/` gồm 4 file:

| File | Kích thước | Vai trò |
|---|---:|---|
| `index.html` | 8.572 B / 176 dòng | Shell: sidebar, topbar, modal, Copilot, toast |
| `data.js` | 40.578 B / 889 dòng | Toàn bộ dữ liệu mẫu trong `window.LOGI_DATA` |
| `app.js` | 81.316 B / 1.661 dòng | State, render view, sự kiện, “AI” mô phỏng |
| `styles.css` | 25.465 B / 1.347 dòng | CSS thuần, icon SVG inline |

- Vanilla HTML/CSS/JS, không framework, không build tool, không backend.
- HTML chỉ nạp 3 asset cùng origin (`styles.css`, `data.js`, `app.js`); không có thư viện ngoài.
- `app.js` không có `fetch`, XHR, WebSocket, `localStorage`, cookie hay `eval`.
- Không cần server: mở `index.html` là chạy; dữ liệu và trạng thái chỉ nằm trong RAM, refresh là mất.
- README của repo xác nhận demo “chạy 100% tĩnh, không cần backend”.

## 2. Dữ liệu mẫu

- 3 mảng vận hành (`ops-export`, `ops-import`, `ops-domestic`)
- 7 nhà vận chuyển/hãng tàu
- 3 debit note (1 đã audit/approve sẵn)
- 2 kịch bản chứng từ
- 6 workflow (5 đang bật, khớp nhãn “5/6”)
- 3 vision feed, 4 claim, 5 dòng live feed
- Toàn bộ ngày tháng cố định quanh 09–10/12/2026; chữ “hôm nay” sẽ lệch theo thời gian.
- Email/điện thoại là dữ liệu mẫu; nhiều domain dạng `*-demo.vn`, một vài domain trông giống thật — không nên coi là liên hệ thực tế.

## 3. “AI” thực chất là mô phỏng

| Giao diện | Trong code |
|---|---|
| “AI Agents đang chạy 24/7” | Text + biến `active` tĩnh |
| “AI soát lỗi chứng từ” | `setTimeout` 950 ms rồi hiện `parsedResult` có sẵn |
| “Chạy mô phỏng AI Live” | 4 bước `setTimeout` 350–3900 ms, cộng số liệu vào biến |
| “Vision AI đọc POD” | Khung CSS + tọa độ/nhãn hardcode, không có ảnh/OCR |
| “Copilot kết nối trực tiếp” | `if/else` theo từ khóa, trả lời mẫu, delay 620 ms |
| “Đã gửi Email / Bắn lệnh Zalo” | Toast + thêm dòng feed, không gửi gì thật |

## 4. Đánh giá độ phủ quy trình forwarder

**Chưa đủ** cho một quy trình vận hành thật (booking → chứng từ → hải quan → tracking → giao nhận → thanh toán/claim).

- Demo bao phủ khoảng **15–25% ở mức ý tưởng**; phần thực thi nghiệp vụ, dữ liệu và tích hợp gần như chưa có.
- Thiếu: CRUD lô hàng/khách hàng/rate card, booking/EDI, hải quan, tracking API, upload/OCR chứng từ, sinh chứng từ, kế toán/hóa đơn, phân quyền, audit log, backend/DB, tích hợp email/Zalo/carrier.
- Ngay cả một luồng hẹp (ví dụ “Debit Note audit”) vẫn thiếu khoảng 80% lõi để dùng thật.
- Giá trị chính: clickable prototype / pre-sales / workshop yêu cầu / đào tạo.

## 5. Bảo mật

- Bề mặt tấn công mạng gần như bằng 0 trong phạm vi trang tĩnh: không API, không login, không cookie, không đọc URL.
- `fbclid` trong link là click ID của Meta/Facebook; trang không dùng.
- Copilot escape input người dùng (`&`, `<`, `>`) trước khi đưa vào `innerHTML`; dữ liệu còn lại là tĩnh.
- Nhiều `innerHTML` + inline `onclick` chứa nội suy tên/email đối tác. Nếu chuyển sang dữ liệu động/API phải sanitize đầy đủ, bỏ inline handler, thêm CSP.
- Không có secret/API key trong mã nguồn.

## 6. Điểm mạnh / hạn chế

**Mạnh:** không dependency, chạy nhanh, kể chuyện nghiệp vụ đúng ngôn ngữ forwarder, dễ deploy GitHub Pages.

**Hạn chế:** `app.js` monolithic, state toàn cục, nhiều inline style, không test, không persistence, dữ liệu tĩnh, hai workflow có 3 log cho 4 node (node cuối lặp log trước), nhãn “AI” lặp lại quá nhiều.
