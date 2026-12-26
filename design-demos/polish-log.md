# Polish log — 3 hướng thiết kế (vòng 1)

Ngày: 26/12/2026. Phương pháp: chụp thật bằng Chromium (CDP) ở 1440×900 + full page + 390×844, xem ảnh rồi sửa.

## A. Sổ điều hành (`A-so-dieu-hanh.html`)

**Ảnh trước:** `screens/A-full.png` (bản trước khi sửa: cột trái bảng lô hàng bị trống nửa dưới trong khi cột phải dài; footer lặp ngày; chưa có nhịp cho Cut-off).

**3 chỗ tệ nhất → đã sửa**

1. Bố cục lệch: khối `aside` (hồ sơ + cut-off + việc) dài 600px trong khi khối bảng chỉ ~300px → **sửa:** chuyển “Cut-off trong hôm nay” xuống dưới bảng lô (3 cột), giữ cột phải cho hồ sơ + việc cần xử lý; chiều cao trang 1425 → 1136px, hai cột cân hơn.
2. Footer trống/nhắc ngày lặp là “Dữ liệu mẫu cập nhật 26/12/2026” → đổi thành “Mảng đang xem: …” theo mảng đang chọn.
3. Cut-off chưa có số đếm/nhịp → thêm đếm “3 mốc cần theo dõi” ở tiêu đề khối.

**Lần chụp lại:** 1440 `screens/A-1440.png`, full `screens/A-full.png`, 390 `screens/A-390.png`; console lỗi: 0; tràn ngang 390: không.

## B. Bàn điều phối (`B-ban-dieu-phoi.html`)

**Ảnh trước:** `screens/B-1440.png` (bản trước: mã lô bị xuống dòng “SHP- / 261201” do cột hẹp; cột phải ngắn hơn cột trái ~100px; chưa có cut-off trong màn).

**3 chỗ tệ nhất → đã sửa**

1. `.id` xuống dòng → thêm `white-space: nowrap`, nâng `min-width` bảng 660 → 700px; ô mã lô giờ trên một dòng.
2. Cột phải trống dưới panel chi tiết → thêm panel “Cut-off hôm nay” (3 mốc thật của mảng) vào cột phải; cân với chiều cao bảng trái.
3. Cột “Trạng thái” sát mép panel → giữ padding 10px, tag gọn; không cần sửa thêm sau khi nới bảng.

**Lần chụp lại:** `screens/B-1440.png`, 390 `screens/B-390.png`; console lỗi: 0; tràn ngang 390: không.

## C. Bảng ca (`C-bang-ca.html`)

**Ảnh trước:** `screens/C-full.png` (bản trước: nhãn “đã cập nhật” nằm sai trong cột trục thời gian; mốc 24:00 bị cắt chữ; chưa có khoảng thở bên phải trục).

**3 chỗ tệ nhất → đã sửa**

1. `.docs-ok` không nằm absolute vì selector `.m.docs-ok` → đổi sang `.tl-track .docs-ok { position:absolute; top:4px; right:2px; }`, giờ nằm góc phải hàng SHP-261211.
2. Tick 24:00 bị cắt → thêm `margin-right: 22px` cho trục/track và class `.end` cho tick cuối (nhãn căn phải); giờ thấy “24:00” đầy đủ.
3. Hàng không có mốc cut-off vẫn hiện 2 tick mờ gây nhiễu → giữ nhưng đặt câu “Không có mốc cut-off” rõ; không cần bỏ tick vì đó là lưới thời gian chung.

**Lần chụp lại:** `screens/C-full.png`, 1440 `screens/C-1440.png`, 390 `screens/C-390.png`; console lỗi: 0; tràn ngang 390: không.

## Kiểm tra khác

- `python3 design_lint.py check` không chạy được vì thiếu Python Playwright (môi trường không có) → đã tự soát theo quy tắc: không gradient/emoji/bo góc lớn/left-border card, chữ ≥14px (nhãn ≥12px), không all-caps letter-spacing eyebrow, không mũi tên đuôi nút, không lưới thẻ KPI giống nhau (A dùng bảng, B dùng master-detail, C dùng timeline).
- 3 hướng thuộc 3 family khác nhau (print/ledger sáng; desktop app trung tính; dark ops console) — không trùng appearance family.
