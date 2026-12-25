# Hướng dẫn thao tác một quy trình đơn hàng — LogiAI OS demo

Cập nhật: 24/12/2026. Giao diện hiện tại: **Brutalism** (`redesigned/brutal.css`).

> **Lưu ý trước khi bắt đầu**
> - Bản này là **demo tĩnh**: chưa có chức năng tạo đơn mới / sửa đơn và chưa có backend.
>   Hướng dẫn dưới đây thao tác trên **một lô mẫu có sẵn** để đi hết quy trình xử lý.
> - Mọi thay đổi trên app (upload, nội dung đã sửa, trạng thái duyệt, liên hệ, toggle workflow…)
>   chỉ lưu trong **RAM trình duyệt** — tải lại trang (F5) sẽ về mặc định.
> - Badge **“BẢN MÔ PHỎNG”** ở topbar là ghi chú cố định: email/Zalo/báo cáo chỉ được mô phỏng,
>   không gửi ra bên ngoài. Một số thao tác là thật: xem trước tệp, sao chép clipboard,
>   xuất CSV, mở link tracking ngoài, `tel:`/`mailto:`.

## 0. Mở app

Mở trực tiếp `redesigned/index.html` bằng Chrome/Edge (không cần server), hoặc:

```bash
cd /path/to/LogisticWeb
xdg-open redesigned/index.html        # Linux
# hoặc: scripts/preview.sh
```

Đơn mẫu xuyên suốt hướng dẫn: **SHP-261201 — Xuất khẩu US / EU**

| Trường | Giá trị mẫu |
|---|---|
| Khách hàng | Công ty Điện tử VinaTech Bắc Ninh |
| Tuyến | Hải Phòng (VNHPH) → Los Angeles (USLAX) |
| Phương thức | Sea FCL (2×40'HC) |
| Hãng tàu / B/L | Maersk Line / MAEU904821772 |
| Tàu / chuyến | Maersk Stralsund / 461S |
| Tình huống | Roll tàu +48h: ETD 12/12/2026 → 14/12/2026; ETA dự kiến 06/01/2027 |
| Người phụ trách nội bộ | Nguyễn Thu Hà |
| Việc cần làm | Xác nhận phương án A/B với khách |

**Bản đồ 7 màn hình** (menu bên trái; trên mobile bấm nút ☰ góc trên trái):

| Màn hình | Dùng khi nào |
|---|---|
| Tổng quan | Đầu ngày: chọn mảng vận hành, xem lô cần xử lý, KPI, cảnh báo, nhật ký tự động hóa |
| Chứng từ XNK & Tracking | Nhận chứng từ (upload / hộp thư), đối chiếu chứng từ, tra cứu hành trình tàu |
| Kiểm soát cước & Debit | Đối soát Rate Card, duyệt Debit Note, soạn email đòi NCC |
| Đánh giá Nhà vận chuyển | Xem hồ sơ/điểm đối tác, nhắc SLA, soạn email SLA |
| Danh bạ | Tra cứu/cập nhật liên hệ khách hàng, hãng tàu, nhà xe, đại lý, nội bộ; xuất CSV |
| POD, Container/Seal & Quản lý Claims | Theo dõi claim, đóng claim, quét lại POD/camera (mô phỏng) |
| Quy trình tự động hóa | Chạy thử workflow, bật/tắt quy trình, xem log |

Công cụ dùng chung:
- **Hỏi trợ lý LogiAI** (topbar) hoặc nút nổi **“Trợ lý LogiAI”** góc phải dưới: hỏi nhanh theo từ khóa.
- **Chạy mô phỏng** (topbar): chạy 4 bước mô phỏng ~4 giây, thêm dòng vào Nhật ký tự động hóa.
- **Esc**: đóng modal / drawer / Copilot / sidebar mobile.

---

## Quy trình 10 bước xử lý lô SHP-261201

### Bước 1 — Nắm lô cần xử lý trong ngày (Tổng quan)

1. Mở app. Topbar mặc định chọn mảng **“Xuất khẩu US / EU (Sea & Air) (42 lô)”**.
   Đổi mảng khác bằng hộp chọn **“MẢNG VẬN HÀNH”** nếu cần.
2. Xem bảng **“Lô hàng cần xử lý hôm nay”**. Với mảng xuất khẩu có 3 dòng:
   - `SHP-261204` — Sai chứng từ — Sửa Gross Weight & HS Code trước 16:00 — Trần Minh Quân
   - `SHP-261201` — Roll tàu +48h — Xác nhận phương án A/B với khách — Nguyễn Thu Hà
   - `SHP-261211` — Chờ debit note — Đối soát Debit Note #089 — Lê Thị Mai
3. Xác định **SHP-261201** là lô cần xử lý trước trong hướng dẫn này. (Bảng queue chưa bấm
   từng dòng được; muốn mở bảng lô hàng chi tiết bấm **“Mở danh sách lô hàng →”** hoặc vào mục
   **Chứng từ XNK & Tracking** ở sidebar.)
4. Liếc nhanh: thẻ KPI (Lô hàng đang vận hành 42, OTIF 94.2%, Chi phí & rủi ro DEM/DET, Giá trị
   tiết kiệm từ tự động hóa 194,5 Tr); biểu đồ OTIF; khối **“Cảnh báo vận hành”**.
5. Trong Cảnh báo vận hành có cảnh báo **“Lô SHP-261201 (2×40'HC đi Mỹ) bị Maersk thông báo dời ETD +48 giờ”**.
   Bước này chỉ ghi nhận; sang bước 5 mới soạn thư.

### Bước 2 — Nhận chứng từ vào hệ thống (Chứng từ XNK & Tracking)

Vào sidebar **“Chứng từ XNK & Tracking”**. Có 2 cách nhận chứng từ:

**Cách A — Lấy từ hộp thư mẫu (mô phỏng):**
1. Xem card **“Hộp thư chứng từ”** (badge *Mô phỏng*) ngay dưới khung đối chiếu.
2. Tìm email `ops@vinatech-demo.vn` — tiêu đề **“Draft B/L MAEU904821772 (SHP-261201)”** —
   đính kèm `Draft-BL-MAEU904821772.pdf`.
3. Bấm **“Lấy tệp”** ở email đó → tệp xuất hiện trong danh sách của card **“Tài chứng từ / hóa đơn lên”**
   (nguồn *Email • ops@vinatech-demo.vn*), badge đổi thành “Đã lấy tệp vào danh sách”.
   Có thể bấm **“Quét hộp thư”** để lấy toàn bộ 5 tệp của 3 email mẫu.
4. Các email mẫu khác: `docs@eurofashion-demo.vn` (bộ chứng từ SHP-261204), `ketoan@cmacgm-demo.vn`
   (Debit Note #089).

**Cách B — Tải tệp từ máy:**
1. Trong card **“Tải chứng từ / hóa đơn lên”**, kéo-thả tệp vào ô vàng *“Kéo thả tệp vào đây hoặc
   chọn tệp từ máy”* hoặc bấm vào ô đó để chọn tệp (chọn được nhiều tệp).
2. Định dạng nhận: **PDF, JPG/JPEG/PNG/WebP, XML, CSV, TXT, XLS/XLSX, DOC/DOCX**; tối đa **10 MB/tệp**.
   Tệp sai định dạng hoặc quá cỡ bị bỏ qua và có toast thông báo.
3. Với mỗi tệp trong danh sách có 3 nút:
   - **Xem trước**: ảnh xem inline, PDF xem trong khung, TXT/CSV/XML đọc nội dung thật;
     tệp lấy từ email mẫu chỉ hiện metadata (không có tệp nhị phân thật).
   - **Đưa vào ô đối chiếu**: chuyển sang bước 3 (với tệp text sẽ đổ nội dung thật vào ô đối chiếu;
     PDF/ảnh/email chèn khối `[MÔ PHỎNG BÓC TÁCH TỆP: …]`).
   - **Xoá** tệp khỏi danh sách; **“Xoá tất cả”** xoá toàn bộ.
4. Tệp chỉ được đọc trên trình duyệt, lưu trong RAM, chưa upload lên server, chưa có OCR thật.

### Bước 3 — Đối chiếu chứng từ

1. Ở danh sách tệp vừa nhận, bấm **“Đưa vào ô đối chiếu”** trên tệp muốn dùng.
   Ô **“ĐẦU VÀO: DỮ LIỆU CHỨNG TỪ / ZALO HIỆN TRƯỜNG”** sẽ cập nhật; dòng tiêu đề đen phía trên ghi
   `Tệp: <tên tệp> • …`; badge tệp đổi thành **“Đã đưa vào đối chiếu”**.
2. Chọn kịch bản ở 2 tab phía trên khung:
   - **“Đối chiếu chéo: Invoice vs Packing List vs Draft B/L”** (kịch bản mặc định, dữ liệu mẫu của SHP-261204)
   - **“Zalo Ops Hiện trường: Kéo cont Cảng Hải Phòng & Đổi Seal”**
3. Có thể sửa trực tiếp nội dung trong ô đối chiếu nếu muốn thử.
4. Bấm **“Soát lỗi & cập nhật Tracking”** (nút xanh/vàng có biểu tượng tia sét).
5. Chờ ~1 giây, khung kết quả bên phải hiển thị. Với kịch bản Invoice/PL/B/L:
   - Trạng thái: **“KHÔNG ĐẠT — Phát hiện 3 lỗi sai lệch nghiêm trọng”**
   - Lỗi #1 (Trọng lượng): Gross Weight lệch **120 kg** (Packing List 7.420 KGS vs Draft B/L 7.300 KGS)
   - Lỗi #2 (Mã HS Code): Invoice 6201.92.00 (Cotton) vs Draft B/L 6201.93.00 (Sợi nhân tạo)
   - Lỗi #3 (Điều kiện Incoterms): Invoice FOB (Freight Collect) nhưng B/L để FREIGHT PREPAID
   - Ô xanh “THÔNG TIN KHỚP / ĐÃ NHẬN DIỆN” (225 CTNS, 58,40 CBM, cảng đến DEHAM khớp 100%)
   - Khối đen **“Hành động tự động hóa đã kích hoạt”**: tạo bản yêu cầu chỉnh Draft B/L gửi COSCO,
     tạm khóa truyền Tờ khai VNACCS, gắn thẻ cảnh báo cho Docs.
   - Chọn tab Zalo Ops rồi bấm nút: kết quả là các trường cập nhật (Seal, thông quan, ETA…).
6. Toast “Đã hoàn tất rà soát chứng từ & cập nhật Tracking (mô phỏng)” và một dòng mới trong
   **Nhật ký tự động hóa** ở Tổng quan.

> **Điểm cần biết:** kết quả đối chiếu trong demo là **mô phỏng theo kịch bản đang chọn**
> (kịch bản mẫu gắn với SHP-261204), không phân tích thật nội dung tệp SHP-261201 vừa upload.
> Với tệp PDF/ảnh, bản demo chưa có OCR.

### Bước 4 — Tra cứu hành trình tàu cho SHP-261201

1. Vẫn ở màn **Chứng từ XNK & Tracking**, cuộn xuống card **“Tra cứu hành trình tàu & chuyến”**.
2. Nhập một trong các giá trị sau vào ô *“Nhập tên tàu, IMO/MMSI, số chuyến hoặc số B/L…”* rồi bấm
   **“Tra cứu hành trình”** hoặc Enter:
   - Số chuyến: `461S`
   - Tên tàu: `Maersk Stralsund`
   - IMO: `9775749` — B/L: `MAEU904821772` — Mã lô: `SHP-261201`
   - Hoặc bấm chip ví dụ **“Maersk Stralsund • 461S”**.
   - Cách nhanh khác: trong bảng **“Bảng Tracking Lô hàng Thời gian thực — Xuất khẩu US / EU (Sea & Air)”**
     ở cuối màn, dòng `SHP-261201`, cột **Phương thức & Hãng**, bấm link **“Tàu Maersk Stralsund • 461S”**.
3. Kết quả hiển thị (badge **“Roll tàu +48h”** + **“Mô phỏng”**):
   - **Tàu:** Maersk Stralsund — Chuyến 461S — Maersk Line • TP6 — Asia / USWC • Lô SHP-261201
   - **IMO** 9775749, **MMSI** 219236000, cờ Đan Mạch, Container 10.100 TEU,
     **B/L** MAEU904821772, cập nhật 10/12/2026 09:25
   - **Vị trí hiện tại:** “Đang neo tại cảng Hải Phòng, chưa rời cầu (chờ slot)” — 20.86°, 106.72° —
     0 kn — hướng 0°
   - **Lịch trình cảng:**
     - Hải Phòng (VNHPH) — POL — ETD **14/12/2026** (ghi chú: ETD dời từ 12/12 sang 14/12 do tắc nghẽn
       trung chuyển Singapore; thẻ màu cam vì delayed)
     - Singapore (SGSIN) — Trung chuyển — ETA 19/12/2026, ETD 22/12/2026
     - Los Angeles (USLAX) — POD — ETA 06/01/2027
   - **Mốc hành trình:** 09/12 16:40 cập cảng xếp hàng; 10/12 09:10 thông báo Roll +48h; dự kiến
     19/12 trung chuyển; dự kiến 06/01/2027 cập Los Angeles.
   - **Nguồn:** “Dữ liệu mẫu (mô phỏng lịch tàu Maersk)” + 2 link **Mở MarineTraffic** /
     **Mở VesselFinder** (mở tab mới theo IMO để tự đối chiếu AIS thật).
4. Các chuyến mẫu khác để thử: `COSCO Aries • 058W` (SHP-261204), `CMA CGM Marco Polo • 0FL9RW1MA`
   (SHP-261211), `SITC Haiphong • 2612S` (IMP-261202 — chọn mảng Nhập khẩu để thấy lô này).
5. Nhập sai → khung kết quả báo “Không tìm thấy … trong dữ liệu mẫu”.

> Hiện là dữ liệu mẫu, **chưa gọi API tracking thật** (các nhà cung cấp AIS/hãng tàu đều cần key/trả phí).
> Khi có backend, chỉ cần điền `DATA.trackingApiBase` trong `redesigned/data.js` để app gọi
> `GET {base}/tracking?q=…`; lỗi sẽ fallback về dữ liệu mẫu.

### Bước 5 — Soạn thư thông báo Roll tàu cho khách (SHP-261201)

1. Quay lại **Tổng quan** (sidebar).
2. Trong khối **“Cảnh báo vận hành”**, tìm cảnh báo Roll tàu của SHP-261201 và bấm
   **“Soạn thư báo khách hàng →”**.
   (Hoặc mở Copilot → bấm chip **“Soạn email báo trễ tàu”**; modal email sẽ tự mở sau ~0,4 giây.)
3. Modal **“Email soạn sẵn: Thông báo Roll tàu & Phương án xử lý”** mở ra, kèm dòng
   *Lô SHP-261201 (MAEU904821772) • Gửi tới: Công ty Điện tử VinaTech Bắc Ninh*.
4. Đọc nội dung thư (ô giấy trắng):
   - ETD cũ 12/12/2026 → ETD mới 14/12/2026 (chậm 48 giờ do tắc nghẽn Singapore); ETA Los Angeles 06/01/2027.
   - **Phương án A:** giữ 2 cont trên chuyến 14/12, đã xin ưu tiên slot nhận hàng tại kho Amazon LAX.
   - **Phương án B:** tách 200 kg linh kiện gấp đi Air Freight Nội Bài → LAX ngày 12/12 (ETA 14/12).
   - Đề nghị khách phản hồi trước 15:00 hôm nay.
5. Chân modal có dải vàng **“Bản mô phỏng — nội dung chỉ hiển thị/lưu trong RAM, không gửi email/Zalo thật.”**
   và 2 nút:
   - **“Sao chép Email”** — thật: copy toàn bộ nội dung thư vào clipboard.
   - **“Mô phỏng gửi khách hàng”** — đóng modal, hiện toast bắt đầu bằng `[Mô phỏng]`, thêm dòng
     “Đã gửi Email…” vào Nhật ký tự động hóa. Không có email nào thực sự được gửi.
6. Đóng modal bằng nút ×, bấm nền, hoặc Esc.

### Bước 6 — Cập nhật liên hệ khách hàng / hãng tàu trong Danh bạ

1. Sidebar → **“Danh bạ”** (nhóm *Danh mục & Liên hệ*, badge 17).
2. Gõ vào ô tìm kiếm để lọc (không phân biệt hoa/thường): `VinaTech`, `Maersk`, `Nguyễn Thu Hà`…
   - Với SHP-261201, các liên hệ liên quan: **Công ty Điện tử VinaTech Bắc Ninh** (khách hàng),
     **Maersk Line Vietnam** (hãng tàu), **Nguyễn Thu Hà** (nội bộ, phụ trách lô).
   - Các tab lọc: Tất cả (17), Khách hàng (6), Hãng tàu / Nhà xe (6), Đại lý & Kho (2), Nội bộ (3).
3. Bấm **“Chi tiết”** trên dòng VinaTech để xem modal: nhóm, người liên hệ (Đỗ Minh Trí),
   điện thoại/email/Zalo (bấm gọi/mail được), khu vực, thẻ, lô hàng liên quan
   (SHP-261201, IMP-261202), ghi chú, ngày cập nhật.
4. Bấm **“Sửa”** để cập nhật (ví dụ thêm ghi chú “Đã gửi thông báo Roll tàu 10/12”), sửa chức danh,
   thêm thẻ. Bắt buộc: **Tên** và **ít nhất điện thoại hoặc email**; email phải đúng định dạng.
   Bấm **“Lưu thay đổi”** → toast “Đã cập nhật liên hệ…”, danh sách cập nhật ngay.
5. **“+ Thêm liên hệ”**: mở form trống; điền tên, nhóm, người liên hệ, chức danh, điện thoại, email,
   Zalo, khu vực, thẻ (cách nhau bởi dấu phẩy), ghi chú → **“Thêm liên hệ”**. Form báo lỗi tại chỗ
   nếu thiếu dữ liệu; bấm “Huỷ” để đóng.
6. **“Xuất CSV”** — thật: tải về tệp `danh-ba-lien-he.csv` (UTF-8 có BOM, 12 cột) chứa toàn bộ liên hệ hiện tại.
7. **“Xoá”** trên mỗi dòng xoá liên hệ khỏi danh sách (trong RAM) và cập nhật badge sidebar.

> Thêm/sửa/xoá liên hệ chỉ lưu trong RAM, tải lại trang sẽ mất. Link `tel:` / `mailto:` mở ứng dụng
> mặc định của máy (hành vi thật); app chưa gửi email/Zalo trực tiếp.

### Bước 7 — Theo dõi khiếu nại / POD liên quan SHP-261201

1. Sidebar → **“POD, Container/Seal & Quản lý Claims”**.
2. Phía trên có 3 thẻ giám sát (Kiểm tra POD chuyến TRK-29H-44108; Camera cổng cảng đọc Container & Seal;
   Camera cửa xuất kho đối chiếu Cont) — đều là khung mô phỏng (nhãn “MÔ PHỎNG • OCR + DETECT”).
   Bấm **“Quét lại ảnh POD & Camera kho”** → toast “Đang quét (mô phỏng)…” rồi “Quét mô phỏng hoàn tất:
   40/41 POD khớp 100%…”. Không có OCR thật.
3. Trong bảng **“Danh sách Phiếu Sự cố & Khiếu nại (Claims / POD Discrepancy)”**, tìm dòng của SHP-261201:
   `CLM-2026-082 | SHP-261201 (MAEU904821772) | Maersk Line Vietnam | Roll tàu / Trễ lịch ETD | 45,0 Triệu (Dự kiến) | Đang khiếu nại`.
4. Bấm **“Đóng Claim”** trên dòng này → trạng thái đổi sang **“Đã chốt đền bù” / “Hoàn tất”**, toast
   “Đã xác nhận xử lý và đóng hồ sơ CLM-2026-082!”.
   (Bảng có bộ lọc: Tất cả (4) / Mới mở / Đã xử lý; claim CLM-2026-075 đã đóng sẵn.)
5. Các claim khác: CLM-2026-084 (DOM-261224, thiếu hàng/móp kiện, Mới mở),
   CLM-2026-079 (DN-2026-089 / SHP-261211, sai lệch Debit Note/DEM), CLM-2026-075 (IMP-261190, đã chốt).

> Đóng claim mang tính minh họa, chỉ đổi trạng thái trong RAM — không tạo chứng từ hay gửi thông báo thật.

### Bước 8 — Kiểm toán cước / Debit Note (minh họa DN-2026-089 — lô SHP-261211)

> Phần này minh họa cho **DN-2026-089** (gắn lô **SHP-261211** của An Cường Pro), không phải SHP-261201 —
> dữ liệu mẫu của app phân bổ debit note cho lô khác. Quy trình thao tác thì giống nhau cho mọi debit note.

1. Sidebar → **“Kiểm soát cước & Debit”** (Kiểm soát bảng giá cước & Đối soát Debit Note).
2. Có 3 thẻ debit note:
   - `DN-2026-089` — Debit Note #089 — Tuyến HPH → LAX (4×40'HC) — CMA CGM Vietnam — NCC đề nghị 486,5 Tr — *Chờ đối soát*
   - `DN-2026-092` — Bảng kê Cước Xe đầu kéo Tuần 49 (12 chuyến) — Vận tải Bắc Nam Hoàng Long — 164,0 Tr — *Chờ đối soát*
   - `DN-2026-095` — Debit Note #095 — Air Freight HAN → FRA (1.850 kg) — DHL Global Air Freight — 312,0 Tr — *Đã chốt duyệt*
3. Bấm thẻ **DN-2026-089** để chọn (viền/ nền vàng active). Dòng chi tiết bên dưới hiện
   “Lô hàng: SHP-261211 (An Cường Pro) • Ngày nhận: 09/12/2026”.
4. Bấm **“Chạy đối soát Rate Card”** → chờ ~1 giây, KPI hiện:
   - Tổng tiền NCC lập: **486,5 Tr**
   - Giá trị xác nhận đúng Rate Card: **443,7 Tr**
   - Phát hiện tính thừa / Đề nghị xuất Credit Note: **-42,8 Tr**
   - Các dòng lệch được tô cam: `OCF-40HC` -12 Tr (tính cao hơn đơn giá hợp đồng), `LOC-CIC` -13,8 Tr
     (trùng CIC), `PEN-DEM` -17 Tr (áp sai Free Time); dòng `LOC-THC` khớp 100%.
5. Bấm **“Chốt duyệt 443,7 Tr & soạn yêu cầu điều chỉnh”** → modal **“Biên bản Yêu cầu Điều chỉnh
   Debit Note (DN-2026-089)”** (thư soạn sẵn gửi CMA CGM: tổng đề nghị 486,5 Tr, khớp hợp đồng 443,7 Tr,
   đề nghị Credit Note 42,8 Tr kèm chi tiết từng khoản).
6. Chân modal: **“Sao chép Email”** (copy thật) hoặc **“Mô phỏng gửi NCC”** (toast `[Mô phỏng]`, đóng modal,
   thêm dòng nhật ký). Sau khi duyệt, nút đổi thành nhãn **“Đã phê duyệt thanh toán 443,7 Tr”**.
7. Có thể lặp lại với **DN-2026-092**: 164,0 → 148,5 → -15,5 Tr (phí chờ xe không hợp lệ & tạm giữ Claim).
   **DN-2026-095** đã duyệt sẵn (312,0 Tr, khớp 100%).
8. Muốn xem lại email đã soạn: với DN đã duyệt/đã chốt, nút đổi thành badge — cần chọn DN khác rồi quay lại
   nếu muốn thao tác lại từ đầu (trạng thái duyệt nằm trong RAM).

### Bước 9 — Chạy thử quy trình tự động hóa & hỏi trợ lý

**A. Workflow:**
1. Sidebar → **“Quy trình tự động hóa Logistics & XNK”**.
2. Đầu trang có badge **“5/6 Workflows đang bật”** và **“110 lượt chạy hôm nay”**.
3. Tìm thẻ workflow **“Email Chứng từ PDF → Đối chiếu chéo Invoice/PL/BL trước khi truyền Hải quan”**
   (nhóm *Chứng từ XNK (Docs)*). Mỗi thẻ có: các badge nhóm/tiết kiệm/lượt chạy, trigger, chuỗi 4 bước,
   công tắc bật/tắt và nút **“Chạy thử (Test Run)”**.
4. Bấm **“Chạy thử (Test Run)”**:
   - Từng ô bước chuyển trạng thái đang chạy rồi hoàn tất (nền đen) trong ~2–3 giây.
   - Khung log đen phía dưới hiện các dòng mốc thời gian và kết thúc bằng
     **“Pipeline hoàn tất trong 2.3 giây (Tiết kiệm 45 phút/lô hàng).”**; toast “Chạy thử thành công…”;
     tổng lượt chạy hôm nay tăng lên 111.
5. Bấm **công tắc** của một workflow để tạm dừng/bật lại → badge đầu trang đổi **4/6** / **5/6**,
   footer sidebar đổi “4/6 quy trình đang bật”, toast xác nhận. Workflow *“Kinh doanh (Sales)”* đang tắt mặc định.

**B. Trợ lý LogiAI (Copilot):**
1. Bấm nút nổi **“Trợ lý LogiAI”** (góc phải dưới) hoặc nút **“Hỏi trợ lý LogiAI”** trên topbar.
2. Bấm một chip gợi ý hoặc gõ câu hỏi rồi bấm **“Gửi”**:
   - **“Rủi ro Roll tàu & DEM/DET”** → liệt kê 3 cảnh báo (SHP-261201 Roll +48h, IMP-261202 còn 36h free time, SHP-261204 lệch chứng từ).
   - **“Xếp hạng Nhà vận chuyển”** → 2 đối tác cảnh báo SLA + đối tác xuất sắc nhất.
   - **“Sai lệch Debit Note”** → tổng tiền lệch + chi tiết DN-089, DN-092.
   - **“Soạn email báo trễ tàu”** → trả lời và tự mở modal email thông báo Roll tàu (SHP-261201).
   - Câu hỏi khác → tóm tắt nhanh mảng vận hành đang chọn (lô, OTIF, rủi ro, tiết kiệm).
3. Copilot trả lời theo từ khóa (rule-based, không gọi LLM), sau ~0,6 giây. Đóng bằng nút × hoặc Esc.

**C. Chạy mô phỏng từ topbar:**
- Bấm **“Chạy mô phỏng”** (nút vàng) → trong ~4 giây lần lượt thêm 4 dòng vào Nhật ký tự động hóa
  (chứng từ Email, DEM/DET, Kiểm toán cước, Pre-Alert CSKH) kèm toast; bước 2 cộng thêm 34 Tr và 6 giờ
  vào “Giá trị tiết kiệm từ tự động hóa” của mảng đang chọn. Mỗi lần bấm sẽ cộng tiếp (mô phỏng).

### Bước 10 — Kiểm tra lại & kết thúc

1. Quay lại **Tổng quan**:
   - Khối **“Nhật ký tự động hóa”** có thêm các dòng từ những bước đã làm (rà soát chứng từ, email mô phỏng,
     mô phỏng topbar…).
   - KPI **“Giá trị tiết kiệm từ tự động hóa”** tăng nếu bạn đã chạy “Chạy mô phỏng”.
   - **“Hiệu suất Hãng tàu & Nhà vận chuyển trọng yếu”**: bấm vào tên đối tác để mở drawer hồ sơ
     (điểm năng lực, chẩn đoán, 4 trụ cột, xu hướng OTIF 9 tuần, liên hệ, nút “Soạn email trao đổi SLA”).
     Hoặc vào màn **Đánh giá Nhà vận chuyển** để tìm kiếm, lọc (Tất cả 7 / Cảnh báo 2 / Đạt chuẩn),
     xem “Hồ sơ” / “Nhắc SLA” (Maersk 76 điểm, Hoàng Long 64 điểm) và soạn email SLA.
2. Đối chiếu nhanh những gì đã làm cho lô SHP-261201:

| Hạng mục | Đã thao tác ở bước | Trạng thái demo |
|---|---|---|
| Nắm tình trạng lô (Roll +48h) | 1 | Xem trên Tổng quan / bảng tracking |
| Nhận chứng từ (mail/upload) | 2 | Trong RAM |
| Đối chiếu chứng từ | 3 | Kết quả mô phỏng |
| Tra cứu hành trình tàu 461S | 4 | Dữ liệu mẫu |
| Soạn thông báo khách & copy/gửi mô phỏng | 5 | Copy thật; gửi mô phỏng |
| Cập nhật liên hệ VinaTech/Maersk | 6 | RAM; CSV tải thật |
| Đóng claim CLM-2026-082 | 7 | RAM |
| Kiểm toán DN-089 (SHP-261211) | 8 | RAM |
| Chạy thử workflow / Copilot / mô phỏng | 9 | Mô phỏng |
| Kiểm tra nhật ký, KPI, hồ sơ NCC | 10 | — |

3. **Kết thúc:** tải lại trang (F5) để đưa demo về trạng thái ban đầu (mất toàn bộ dữ liệu thêm/sửa trong RAM).
   Tệp CSV đã xuất vẫn nằm trong thư mục Downloads.

---

## Phân bổ Container / Seal & Chuyến tàu (FCL vs LCL)

Mở màn **Chứng từ XNK & Tracking** → card **“Phân bổ Container / Seal & Chuyến tàu”** (nằm giữa card upload/hộp thư và card tra cứu tàu).
Card tự chọn lô đầu tiên đã có phân bổ trong mảng vận hành đang chọn; đổi lô bằng hộp chọn ở góc phải card.

### FCL — container riêng (mẫu: SHP-261201, mảng Xuất khẩu)

1. Chọn lô `SHP-261201` trong hộp chọn. Card hiện badge **“FCL — CONTAINER RIÊNG”**, meta **Booking `MAEU-BKG-8821401` / B/L `MAEU904821772` / Chuyến tàu đã gán `Maersk Stralsund • 461S`**.
2. Bảng **Container & Seal** có 2 container mẫu:
   - `MSKU9042189` — 40'HC — VGM 14.780 kg — seal `MA-SL-771204` (Shipper seal • Shipper VinaTech) — Maersk Stralsund / chuyến 461S — gate-in 10/12/2026 14:20 — **Chờ lên tàu**
   - `MSKU9042194` — 40'HC — VGM 14.920 kg — seal `MA-SL-771205` — cùng chuyến — gate-in 10/12/2026 14:35 — **Chờ lên tàu**
3. Bấm **“Tra cứu tàu”** trên một dòng container → card tra cứu tàu phía dưới tự điền chuyến và hiển thị kết quả `Maersk Stralsund • 461S`.
4. Bấm **“Thêm container”** để mở form:
   - **Số container** (bắt buộc, ISO 6346: 4 chữ + 6 số + 1 số check digit, VD `MSKU9042189`; app tự kiểm tra check digit, chữ thứ 4 phải là U/J/Z).
   - **Loại container**: 20'DC / 40'DC / 40'HC / 40'RF / 20'RF.
   - **Số seal** (bắt buộc), **Loại seal** (Shipper seal / Carrier seal / CFS seal / Customs seal), **Người gán seal**.
   - **Seal hải quan** (nếu có), **VGM (kg)** (nếu nhập phải là số dương), **Chuyến tàu theo dõi** (chọn từ 5 chuyến mẫu), **Cổng vào / gate-in**, **Trạng thái** (Chờ lên tàu / Đã lên tàu / Đã cập cảng / Đã rút hàng).
   - Số container trùng với bất kỳ bản ghi nào khác sẽ bị từ chối. Bấm **“Thêm container”** để lưu (RAM), **“Huỷ”** để đóng.
5. Mỗi dòng container có **Sửa** (đổi seal, chuyến, VGM, trạng thái…) và **Xoá**.

### LCL — hàng ghép (mẫu: IMP-261198, mảng Nhập khẩu)

1. Đổi hộp **“MẢNG VẬN HÀNH”** trên topbar sang **“Nhập khẩu CN / KR (Hải quan) (28 lô)”** rồi vào lại **Chứng từ XNK & Tracking**.
2. Card tự chọn lô **`IMP-261198`** (Dệt may Sông Hồng, 86 CTNS / 4,8 CBM). Badge **“LCL — HÀNG GHÉP”**.
3. Meta hiển thị: **HBL `SITC26LCL0712`** / **MBL `SITC26128855` • Consol `CONS-2612-07`** / **CFS đóng/dỡ: CFS Ningbo → CFS Nam Đình Vũ, Hải Phòng** / **CFS cut-off 25/11/2026** / **Ngày nhận hàng CFS 26/11/2026** / **Booking `SITC-LCL-2611-071`**.
4. Bảng **“Hàng ghép trong container (HBL trong consol)”** có 3 dòng HBL: `SITC26LCL0712` (Dệt may Sông Hồng — có badge **Lô của bạn**), `SITC26LCL0713`, `SITC26LCL0714` — cho thấy khách không có container riêng mà ghép chung.
5. Bảng **“Container ghép & CFS seal”** có 1 container chung: `SITU9042180` (40'HC, VGM 13.850 kg) — seal `HQ-889201` (CFS seal • CFS Ningbo) — seal hải quan `CN-CUS-118204` — SITC Qingdao / chuyến 2611N — gate-in 27/11/2026 09:15 — **Đã lên tàu — đang chở**.
6. Bấm **“Thêm container ghép”** → form mặc định loại seal **CFS seal (bolt)**, người gán `CFS/consolidator`; có thể thêm container ghép khác/seal khác nếu consol đổi container. Bấm **“Tra cứu tàu”** → kết quả `SITC Qingdao • 2611N`.

### Quy tắc nghiệp vụ tóm tắt

| | FCL | LCL |
|---|---|---|
| Container | Container riêng của lô, có thể nhiều container cho 1 B/L | Container chung của consol, nhiều HBL ghép chung |
| Ai gán số container/seal | Hãng tàu/carrier gán số container (vỏ); shipper gắn **seal shipper** khi đóng hàng; hải quan gắn seal riêng nếu kiểm tra | CFS/consolidator gán container + **CFS seal** khi stuffing; hải quan gắn seal riêng nếu kiểm tra |
| Dữ liệu cần lưu | Booking, B/L, số container (ISO 6346), loại, seal, VGM, gate-in, vessel/voyage, trạng thái | HBL, MBL/Consol, CFS, cut-off, ngày nhận CFS, danh sách HBL ghép, container + CFS seal, vessel/voyage |
| Cách theo dõi | Kép: lịch tàu/chuyến + sự kiện từng container (gate-in, loaded, transship, discharge, gate-out, trả vỏ) | Theo consol/container (sự kiện container áp cho cả consol) + trạng thái HBL/CFS (rút hàng, bàn giao) |
| Khi đổi chuyến/roll | Giữ số container + seal, đổi voyage/chuyến tàu ở từng container | Giữ container ghép + CFS seal, đổi voyage cho consol; HBL không đổi |

> Trong app hiện tại việc phân bổ **lưu RAM** (F5 mất); chưa có DB/audit log/in EIR; “Tra cứu tàu” vẫn dùng dữ liệu mẫu. Hàng không/nội địa khi chọn sẽ hiện ghi chú “không phải hàng container” (theo dõi theo AWB/vận đơn).

---

## Thực tế vs mô phỏng

| Chức năng | Thật trên trình duyệt | Mô phỏng / giới hạn |
|---|---|---|
| Upload chứng từ | Chọn/kéo-thả tệp, đọc metadata, xem trước ảnh/PDF/text | Chỉ lưu RAM, không upload server, không OCR, tối đa 10 MB/tệp |
| Hộp thư chứng từ | Lấy tệp mẫu, xem metadata, xoá, lấy lại | Hộp thư mẫu trong `data.js`; chưa kết nối Gmail/Outlook/IMAP |
| Đối chiếu chứng từ | Sửa nội dung, chạy, xem kết quả | Kết quả theo kịch bản mẫu, không phân tích thật tệp |
| Tracking tàu | Tìm kiếm theo tàu/IMO/MMSI/chuyến/B/L, link MarineTraffic/VesselFinder | Dữ liệu mẫu; chưa gọi API; điểm nối `DATA.trackingApiBase` đã sẵn sàng |
| Email/Zalo/báo cáo | Xem nội dung soạn sẵn, **Sao chép** vào clipboard | Gửi là toast `[Mô phỏng]`, không gửi thật |
| Debit Note | Chọn, đối soát, xem chênh lệch, soạn biên bản, sao chép | Phê duyệt lưu RAM, không ghi DB/kế toán |
| Danh bạ | Tìm/lọc, xem chi tiết, thêm/sửa/xoá, **xuất CSV**, `tel:`/`mailto:` | Dữ liệu lưu RAM; chưa đồng bộ CRM/Google/Zalo |
| Phân bổ container/seal/chuyến | Thêm/sửa/xoá container, validate ISO 6346, chọn chuyến, nút tra cứu tàu | Lưu RAM; chưa ghi DB/EIR/audit log; sự kiện container chưa tự động lấy từ hãng tàu |
| Claims / POD / camera | Đóng claim, quét lại (toast) | Không OCR/ảnh thật, đóng claim chỉ đổi trạng thái RAM |
| Workflow / Copilot | Bật/tắt, chạy thử, xem log, hỏi theo chip | Rule-based, không gọi LLM/n8n/queue |

## Câu hỏi thường gặp / xử lý nhanh

- **Tải lại trang mất dữ liệu?** Đúng — mọi thứ lưu RAM. Chỉ tệp CSV đã xuất là còn trên máy.
- **Tệp upload bị từ chối?** Kiểm tra đuôi tệp (chỉ nhận PDF/ảnh/XML/CSV/TXT/Excel/Word) và dung lượng ≤ 10 MB.
- **Tra cứu tàu báo “Không tìm thấy”?** Thử đúng mẫu: `461S`, `Maersk Stralsund`, `9775749`, `MAEU904821772`, `SHP-261201`; không phân biệt hoa/thường/có dấu.
- **Bấm gửi email có gửi thật không?** Không. Nút ghi rõ “Mô phỏng gửi…”, toast có `[Mô phỏng]` và modal ghi chú “không gửi email/Zalo thật”.
- **Không thấy nút/panel?** Trên mobile bấm nút ☰ (góc trên trái) để mở menu; dùng Esc để đóng lớp phủ.
- **Muốn quay lại giao diện ERP trung tính cũ?** Bỏ dòng `<link rel="stylesheet" href="glass.css" />` trong `redesigned/index.html` (muốn quay lại Brutalism: đổi link thành `brutal.css`).
- **Muốn thêm đơn mới / lưu dữ liệu thật?** Demo chưa có chức năng tạo/sửa lô hàng, chưa có backend/DB. Cần làm Phase 2 (backend + PostgreSQL + auth/RBAC + audit log + OCR + tích hợp mail/tracking thật).

## Giới hạn của bản demo (không nằm trong quy trình thao tác)

- Không có chức năng tạo mới/chỉnh sửa/xoá lô hàng; 9 lô mẫu cố định.
- Không có phân quyền theo vai trò (Sales/Ops/Docs/Accounting); mọi người dùng thấy giống nhau.
- Không có lưu trữ tập trung, không audit log, không thông báo thật.
- Email, Zalo, hải quan, kế toán, hãng tàu đều chưa tích hợp thật.

## Thao tác nhanh Phase 1.9 — Tính cước & soát giấy tờ đặc biệt (màn Chứng từ)

1. Mở màn **Chứng từ XNK & Tracking**. Ở giữa trang có 2 card: **“Tính cước: khối lượng vs thể tích quy đổi”** (trái) và **“Soát kiểm dịch / kiểm định / giấy phép đặc biệt”** (phải).
2. **Tính cước:**
   - Chọn phương thức quy đổi (biển LCL / hàng không / đường bộ / chuyển phát nhanh) — quyết định 1 CBM đổi ra bao nhiêu kg.
   - Chọn cách nhập thể tích: **Khách đã có thể tích (CBM)** → nhập CBM; hoặc **Nhập D×R×C (cm/kiện)** → nhập dài, rộng, cao mỗi kiện + số kiện, app tự ra CBM.
   - Cách nhanh: chọn kịch bản “Đối chiếu chéo: Invoice vs Packing List vs Draft B/L” ở card trên cùng → bấm **“Lấy số liệu từ Packing List”** để tự điền 225 kiện / 7.420 kg / 58,40 CBM (hoặc bấm **“Điền số mẫu”**).
   - Nhập đơn giá/kg và đơn giá/CBM (mặc định 120.000 VNĐ/kg, 1.850.000 VNĐ/CBM) → xem kết quả: tổng kiện, CBM, khối lượng thực, trọng lượng thể tích, trọng lượng tính cước, cước ước tính; badge cho biết đang **tính theo khối lượng** hay **theo thể tích** (bên lớn hơn).
   - Ví dụ mẫu: 58,40 CBM × 1.000 kg/CBM = 58.400 kg > 7.420 kg → tính theo thể tích: 58,40 × 1.850.000 = 108.040.000 VNĐ. Đổi sang D×R×C 60×40×30 cm × 225 kiện → 16,20 CBM → 16.200 kg; nâng khối lượng thực lên 20.000 kg → tính theo khối lượng: 20.000 × 120.000 = 2.400.000.000 VNĐ.
3. **Soát giấy tờ:**
   - Để **“Tự nhận diện từ mô tả hàng / chứng từ”** (mặc định): app đọc nội dung ô chứng từ + tên tệp đã tải lên, dò nhóm hàng (ví dụ có “Cotton Jackets” → Dệt may; có “gỗ” → Gỗ & sản phẩm gỗ) và dò giấy tờ đã có theo từ khóa (Invoice, Packing List, B/L, C/O, kiểm dịch thực vật, hun trùng, giấy phép nhập khẩu, SDS/MSDS…).
   - Hoặc chọn tay nhóm hàng (13 nhóm) để xem danh sách yêu cầu: Gỗ cần kiểm dịch thực vật + hun trùng; Thiết bị y tế cần giấy phép nhập khẩu/lưu hành, CFS, kiểm định; Hóa chất cần giấy phép, SDS/MSDS, kiểm định…
   - Banner đỏ liệt kê **số giấy tờ còn thiếu** + tên từng loại; giấy tờ đã có nền xanh “Có trong chứng từ/tệp” (không bỏ tick được); giấy tờ khách đã có nhưng chưa upload thì tick tay vào ô vuông → badge “Đã đánh dấu”, số còn thiếu cập nhật ngay.
4. **Lưu ý:** đơn giá, hệ số quy đổi, nhóm hàng và danh mục giấy tờ là **mô phỏng**; chưa nối biểu giá/quy định hải quan/mã HS thật; nhập liệu lưu RAM, tải lại trang mất.

## Thao tác nhanh Phase 1.10 — Cảnh báo cut-off CFS / SI (màn Chứng từ)

1. Mở màn **Chứng từ XNK & Tracking**; cuộn xuống dưới 2 card tính cước/soát giấy tờ, trước card phân bổ container là card **“Cảnh báo cut-off CFS / SI — hàng hoá & chứng từ”**.
2. Bảng theo mảng vận hành đang chọn (đổi “Mảng vận hành” ở topbar):
   - **Xuất khẩu** (mặc định): 3 dòng `SHP-261201`, `SHP-261204`, `SHP-261211`, badge “3 cảnh báo”.
   - **Nhập khẩu**: 2 dòng `IMP-261198`, `IMP-261202`, badge “1 cảnh báo”.
3. Đọc từng cột: **CFS cut-off** / **SI cut-off** (giờ hạn + dòng đếm ngược “Còn X giờ Y phút” hoặc “Đã qua cut-off …”), **Hàng hoá** (Đã/Chưa cập nhật), **Chứng từ** (Đã/Chưa + ghi chú thiếu gì), **Cảnh báo**.
   - Điều kiện cảnh báo: hàng hoá chưa cập nhật theo **CFS cut-off** và/hoặc chứng từ chưa cập nhật theo **SI cut-off** → quá hạn = cảnh báo đỏ “Quá hạn CFS/SI cut-off …: chưa cập nhật …”; còn ≤ 24 giờ = vàng “Sắp đến … cut-off…”; còn xa = vàng “Chưa cập nhật … (hạn …)”.
   - Mốc giờ là mốc mô phỏng `10/12/2026 10:30` (ghi ngay dưới badge trong card), không phụ thuộc giờ máy.
4. Xử lý: bấm **“Ghi nhận hàng hoá”** hoặc **“Ghi nhận chứng từ”** ở cột Thao tác → cảnh báo tương ứng biến mất, dòng chuyển “Đã cập nhật trước cut-off.” khi đủ cả hai, badge đầu card và toast cập nhật ngay. Nút chỉ hiện khi còn thiếu.
5. **Quan hệ với dữ liệu khác:** “Hàng hoá đã cập nhật” cũng tự động đúng khi lô có phân bổ container (ví dụ `SHP-261201`, `IMP-261198`); thêm container cho lô khác trong card phân bổ rồi quay lại sẽ thấy trạng thái cập nhật. “Chứng từ đã cập nhật” khởi tạo từ dữ liệu mẫu (`SHP-261211`, `IMP-261198`, `IMP-261202` đã có; `SHP-261201`, `SHP-261204` chưa).
6. **Ví dụ nhanh:** ở Xuất khẩu, `SHP-261201` báo “Sắp đến SI cut-off 10/12/2026 16:00: chưa cập nhật chứng từ (Thiếu C/O, phiếu kiểm nghiệm)”; bấm “Ghi nhận chứng từ” → dòng hết cảnh báo. `SHP-261204` thiếu cả hàng hoá + chứng từ → 2 cảnh báo (CFS + SI). Chuyển Nhập khẩu: `IMP-261202` báo đỏ “Quá hạn CFS cut-off 02/12/2026 12:00: chưa cập nhật hàng hoá”; `IMP-261198` không cảnh báo.
7. **Lưu ý:** mốc giờ & trạng thái chứng từ từng lô là dữ liệu mô phỏng + ghi nhận tay; lưu RAM, tải lại trang về mặc định; chưa có thông báo đẩy/email nhắc cut-off.

## Thao tác nhanh Phase 1.11 — Màn “Lô hàng & Booking” (nghiệp vụ lõi)

1. Mở mục **“Lô hàng & Booking”** trong sidebar (màn thứ 8, ngay dưới Tổng quan, badge số hồ sơ — ban đầu 5).
2. Trang gồm: 4 KPI (**Tổng lô hàng / Đang xử lý / Yêu cầu chờ duyệt / Công nợ phải thu**), ô **tìm kiếm** (mã lô, khách, tuyến, phương thức, người phụ trách, hàng hoá, HS Code, số booking, hãng tàu), bộ lọc **chặng**, nút **“+ Thêm lô hàng”**, bảng 5 lô mẫu (SHP-261201, SHP-261204, SHP-261211, IMP-261198, IMP-261205) và **hồ sơ chi tiết** bên dưới.
3. **Thêm lô hàng:** bấm “+ Thêm lô hàng” → nhập Mảng vận hành, Khách hàng*, Tuyến*, Dịch vụ, Phương thức, Incoterm, Người phụ trách, ETD*/ETA* (dd/mm/yyyy), Hàng hoá, HS Code, Số kiện, Gross kg, CBM, Ghi chú → **Tạo lô hàng**. Mã tự sinh theo mảng (`SHP-`/`IMP-`/`DOM-`, bắt đầu 261231). Lô mới cũng xuất hiện trong bảng “Lô hàng cần xử lý hôm nay” của Tổng quan. Sửa/Xoá bằng nút ở cột Thao tác (hoặc “Sửa lô” trong hồ sơ).
4. **Hồ sơ lô — 6 tab:**
   - **Tổng quan:** thông tin lô, tóm tắt trạng thái Booking/Báo giá/Tờ khai/Hóa đơn/Công việc, ghi chú.
   - **Booking:** trạng thái (Nháp → Đã gửi hãng tàu → **Đã xác nhận** / Đã hủy), hãng tàu, số booking, tàu, chuyến, ETD/ETA, SI/CFS cut-off, container dự kiến (+ Thêm/Xoá), ghi chú → **Lưu booking**.
   - **Báo giá:** số, trạng thái, hiệu lực, ghi chú; **+ Thêm dòng phí** → nhập mô tả, số lượng, đơn vị, đơn giá → **Lưu báo giá** (tổng VNĐ tự tính); nút Xoá từng dòng.
   - **Tờ khai hải quan:** số tờ khai, loại, chi cục, trạng thái (Nháp / Đã nộp / Kiểm hóa / **Đã thông quan** / Bị trả), ngày nộp/thông quan, ghi chú → **Lưu tờ khai**.
   - **Hóa đơn & thanh toán:** số HĐ, ngày phát hành, hạn, giá trị, ghi chú → **Lưu hóa đơn**; trạng thái tự suy (Chưa phát hành → Chưa thanh toán → Thanh toán một phần → Đã thanh toán); ghi nhận thanh toán (ngày, số tiền, phương thức, mã tham chiếu) hoặc bấm **“Thu đủ …”**; xoá từng giao dịch.
   - **Công việc & duyệt:** thêm/tick/xoá task (nội dung, người phụ trách, hạn); gửi yêu cầu duyệt (Duyệt báo giá / Duyệt tờ khai hải quan / Duyệt thanh toán / Khác) → bấm **Duyệt** hoặc **Từ chối**. Duyệt báo giá tự chuyển “Khách chấp nhận”, duyệt tờ khai tự chuyển “Đã nộp”; từ chối trả về trạng thái tương ứng.
5. **Chuyển chặng:** dùng nút **“Chuyển chặng tiếp →” / “← Lùi chặng”** ở đầu hồ sơ. Thứ tự 8 chặng: Mới tạo → Booking → Chuẩn bị chứng từ → Hải quan → Đang vận chuyển → Đã giao hàng → Đã xuất hóa đơn → Đã đóng lô. Điều kiện bắt buộc:
   - Booking → Chuẩn bị chứng từ: booking phải **Đã xác nhận**.
   - Chuẩn bị chứng từ → Hải quan: phải có **số tờ khai**.
   - Hải quan → Đang vận chuyển: tờ khai phải **Đã thông quan**.
   - Đã giao hàng → Đã xuất hóa đơn: phải có **số hóa đơn + giá trị > 0**.
   - Đã xuất hóa đơn → Đã đóng lô: **đã thu đủ** (`paidAmount ≥ amount`).
   Nếu thiếu, hệ thống giữ nguyên chặng và hiện toast nêu lý do (ví dụ “booking chưa được hãng tàu xác nhận”).
6. **Ví dụ nhanh:** SHP-261211 đang ở Booking nhưng trạng thái “Đã gửi hãng tàu” → bấm Chuyển chặng bị chặn; vào tab Booking đổi sang “Đã xác nhận”, Lưu → chuyển được sang Chuẩn bị chứng từ. Hoặc chọn SHP-261204: tab Công việc & duyệt có sẵn yêu cầu “Duyệt tờ khai xuất khẩu SHP-261204” → bấm Duyệt → tờ khai tự chuyển sang “Đã nộp”.
7. **Lưu ý:** mọi dữ liệu chỉ lưu RAM (F5 mất); chưa có đăng nhập/phân quyền/DB/audit log thật; người xử lý duyệt ghi nhãn “Điều phối viên”; chưa xuất PDF; tạo/sửa/xoá lô chỉ đồng bộ dòng tóm tắt ở Tổng quan, chưa tự sinh phân bổ container/tracking.

## Thao tác nhanh Phase 1.12 — Phân quyền Quản trị / Nhân viên (mô phỏng)

1. Ở **sidebar cuối trang** có hộp **“Người dùng mô phỏng”**:
   - Ô chọn người dùng: **Trần Minh Quân — Quản trị**, **Nguyễn Thu Hà — Nhân viên**, **Vũ Thị Lan — Nhân viên**.
   - Nút **“Xem quyền”** mở bảng ma trận 20 quyền × 2 vai trò (Quản trị / Nhân viên, cột “Có” hoặc “—”).
   - Ghi chú ngay dưới cho biết vai trò hiện tại được làm gì.
   - Badge vai trò trên **topbar** (vàng “Quản trị” / xanh “Nhân viên”) luôn hiện vai trò đang dùng.
2. **Mặc định khi mở trang là Quản trị** (toàn quyền). Đổi sang Nhân viên để thấy ngay các nút bị khoá:
   - **Lô hàng & Booking:** nút **Xoá** bị khoá (vẫn thêm/sửa lô, booking, báo giá, tờ khai, công việc, gửi yêu cầu duyệt); tab **Hóa đơn & thanh toán** chỉ xem (banner “Chỉ Quản trị được sửa hóa đơn & ghi nhận thanh toán”, các ô/nút bị mờ); tab **Công việc & duyệt** hiện “Chỉ Quản trị được duyệt” thay cho nút Duyệt/Từ chối.
   - **Danh bạ:** nút Xoá liên hệ bị khoá (thêm/sửa vẫn được).
   - **Chứng từ:** nút Xoá container bị khoá (thêm/sửa vẫn được), upload/tick giấy tờ/ghi nhận cut-off vẫn dùng được.
   - **Kiểm soát cước & Debit:** chạy đối soát vẫn được, nhưng nút **Chốt duyệt Debit Note** bị khoá, ghi “(chỉ Quản trị)”.
   - **Quy trình tự động hóa:** công tắc bật/tắt bị khoá, nút “Chạy thử” vẫn dùng được.
3. Nếu cố gọi thao tác không có quyền, hệ thống hiện toast: “Bạn không có quyền … Vai trò hiện tại: Nhân viên — chỉ Quản trị được thực hiện.”
4. Chuyển lại **Trần Minh Quân — Quản trị** → các nút mở lại; tải lại trang (F5) cũng quay về Quản trị (trạng thái người dùng không lưu).
5. **Lưu ý:** đây chỉ là phân quyền mô phỏng phía trình duyệt, không phải đăng nhập/bảo mật thật; chưa có backend/DB/session, chưa có phân quyền theo từng lô hay audit log thao tác.

## Thao tác nhanh Phase 1.13 — Số chứng từ tự động, in PDF, xuất CSV, lịch sử thao tác

1. **Tự sinh số chứng từ:** vào hồ sơ lô → tab **Booking** để trống ô “Số booking” → bấm **Lưu booking** → hệ thống tự điền `BKG-2612-xxx`. Tương tự: tab **Báo giá** để trống “Số báo giá” → `QT-2612-xxx`; tab **Tờ khai hải quan** để trống “Số tờ khai” → `TK-2612-xxx`; tab **Hóa đơn & thanh toán** nhập giá trị > 0, để trống “Số hóa đơn” → `INV-2612-xxx`. Nếu đã nhập số thật thì giữ nguyên. Bộ đếm bắt đầu 101, bỏ qua số đã tồn tại; reset khi F5.
2. **In / Lưu PDF:**
   - Tab **Báo giá** bấm **“In / Lưu PDF”** → mở phiếu xem trước nền trắng (số báo giá, khách, tuyến, bảng dòng phí, tổng tiền, ghi chú) → bấm **“In / Lưu PDF”** trong modal → hộp thoại In của trình duyệt (chọn “Save as PDF” để lưu thành PDF hoặc chọn máy in).
   - Tab **Hóa đơn & thanh toán** bấm **“In / Lưu PDF”** (cần có số hóa đơn) → phiếu hóa đơn gồm trạng thái, tổng, đã thu, còn lại, lịch sử thanh toán.
   - Bấm **Đóng** để quay lại hồ sơ. CSS `@media print` chỉ in phiếu, ẩn phần còn lại của app.
3. **Xuất CSV lô hàng:** ở màn **Lô hàng & Booking**, lọc/tìm theo ý muốn → bấm **“Xuất CSV”** → tải về `lo-hang.csv` (UTF-8, mở được bằng Excel; 25 cột gồm trạng thái/số booking, báo giá, tờ khai, hóa đơn, tổng báo giá, giá trị HĐ, đã thu, còn lại, công việc, chờ duyệt). Chỉ xuất các dòng đang hiển thị theo bộ lọc/tìm kiếm.
4. **Lịch sử thao tác:** trong hồ sơ lô, tab **“Lịch sử”** (cuối hàng tab) liệt kê các thao tác trên lô theo thời gian thực, người dùng + badge vai trò (Quản trị/Nhân viên), hành động và chi tiết. Ví dụ: tạo lô, lưu booking, lưu báo giá, lưu tờ khai, lưu hóa đơn, ghi nhận/xoá thanh toán, thêm/tick/xoá công việc, gửi/duyệt/từ chối yêu cầu, chuyển/lùi chặng. Dữ liệu lịch sử mẫu có sẵn 6 mục; thao tác mới thêm lên đầu; chỉ lưu RAM, tối đa 500 mục.
5. **Lưu ý:** in PDF phụ thuộc hộp thoại In của trình duyệt; số tự sinh mang tính demo, không thay số thật hãng tàu/hải quan/kế toán; lịch sử lưu RAM, không bất biến và không thay audit log máy chủ; CSV chưa có import ngược.


## Thao tác nhanh Phase 1.14 — Nhập CSV, gợi ý báo giá từ Rate Card, xuất lịch sử

1. **Nhập CSV lô hàng:** mở **Lô hàng & Booking** → bấm **“Tải mẫu CSV”** để lấy `mau-nhap-lo-hang.csv` (16 cột + 1 dòng ví dụ; cột bắt buộc: Khách hàng, Tuyến, ETD, ETA `dd/mm/yyyy`) → sửa/thêm dòng → bấm **“Nhập CSV”** chọn tệp `.csv` (tối đa 2 MB). Hệ thống kiểm từng dòng: thiếu Khách/Tuyến, ngày sai/không tồn tại, Mảng không hợp lệ, số âm, Mã lô sai định dạng/trùng; dòng lỗi được bỏ qua (báo số dòng + lý do), dòng hợp lệ vẫn nhập. Kết quả mở modal “Kết quả nhập CSV lô hàng”; lô mới ở chặng **Mới tạo**, hiện trong bảng + queue Dashboard, có lịch sử “Nhập CSV lô hàng”. Đóng modal để xem lô đầu tiên vừa nhập. Trống “Mã lô” → tự sinh `SHP-/IMP-/DOM-xxxxxx`; “Mảng” có thể ghi mã (`ops-export`) hoặc tên (`Xuất khẩu US / EU (Sea & Air)`).
2. **Gợi ý báo giá từ Rate Card:** mở hồ sơ lô → tab **Báo giá** → ghi chú “Có rate card mẫu cho phương thức …” → bấm **“Điền từ rate card”**. Hệ thống thay toàn bộ dòng phí bằng đơn giá mẫu (FCL theo container: Ocean/THC/Chứng từ/CFS; LCL theo CBM; Air theo Gross kg; Road trọn chuyến), ghi chú “Sinh từ rate card Q4/2026 — …”, ghi lịch sử và hiện toast tổng tiền. Lưu ý: thao tác này **thay thế** các dòng phí đang có, không hỏi xác nhận; phương thức chưa có mẫu thì nút bị khoá (vẫn thêm dòng phí tay được). Nhớ bấm “Lưu báo giá” nếu muốn kiểm tra lại theo dữ liệu bảng (rate card đã cập nhật `quote.items` ngay).
3. **Xuất CSV lịch sử:** mở hồ sơ lô → tab **Lịch sử** → bấm **“Xuất CSV lịch sử”** → tải `lich-su-<mã lô>.csv` (Thời gian, Người dùng, Vai trò, Mã lô, Hành động, Chi tiết) đúng lô đang xem.
4. **Lưu ý:** nhập CSV chỉ tạo lô cơ bản (không nhập booking/quote/customs/invoice/task/approval/stage từ tệp); chưa hỗ trợ `.xlsx`; rate card cố định 8 mẫu, chưa theo tuyến/hãng tàu thực; lịch sử lưu RAM, chưa có localStorage.


## Thao tác nhanh Phase 1.15 — Đổi giao diện Sáng / Tối / Theo hệ thống

1. Ở **topbar bên phải**, cạnh nút “Chạy mô phỏng” có nút **icon mặt trời/mặt trăng** (`#btnThemeToggle`). Bấm để mở menu gồm:
   - **Sáng** — Xanh kính hiện tại (mặc định khi mở trang lần đầu).
   - **Tối** — Đen kính (nền đen/xanh đen, kính trắng mờ, chữ sáng).
   - **Theo hệ thống** — tự dùng Sáng khi Windows/macOS đặt Light, tự dùng Tối khi OS đặt Dark (có chấm xanh nhỏ trên nút để báo đang ở chế độ này).
2. Chọn xong menu tự đóng, nút đổi icon (mặt trời cho Sáng / mặt trăng cho Tối), hiện toast “Đã đổi giao diện: … (lưu trên máy này)”. Đóng menu bằng **Esc** hoặc bấm ra ngoài.
3. Lựa chọn **được lưu theo trình duyệt/máy** (`localStorage`), tải lại trang (F5) vẫn giữ nguyên; mở trang ở máy/trình duyệt khác sẽ về mặc định **Sáng** cho đến khi chọn lại.
4. **In báo giá / hóa đơn** (tab Báo giá/Hóa đơn → “In / Lưu PDF”) luôn hiện phiếu **nền trắng chữ navy** ở cả hai giao diện — kể cả khi đang dùng giao diện Tối.
5. **Kiểm thử nhanh cho dev:** `node scripts/glass-audit.cjs --theme dark`, `node scripts/visual-qa.cjs --tag glass --theme dark`, `node scripts/contrast-audit.cjs --theme dark`, `node scripts/qa-states.cjs --tag glass` (tạo thêm 4 ảnh `glass-dark-ui-*`). E2E hiện có 36 kịch bản (gồm 1 kịch bản theme).
6. **Lưu ý:** “Theo hệ thống” chỉ theo cài đặt sáng/tối của OS, không theo giờ; giao diện Tối không đồng bộ giữa các máy; ảnh QA dark dùng chung thư mục `assets/qa/`.


## Thao tác nhanh Phase 1.17 — Trải nghiệm vận hành & nền tảng

1. **Trung tâm thông báo:** bấm nút **chuông** trên topbar (có badge số chưa đọc). Panel liệt kê yêu cầu duyệt đang chờ (mục “Duyệt 2 cấp” cho thanh toán), công nợ hóa đơn chưa thu, cảnh báo cut-off. Bấm một thông báo → đánh dấu đã đọc và mở thẳng lô + tab (Công việc & duyệt / Hóa đơn) hoặc màn Chứng từ → Cut-off. Nút **“Đọc tất cả”** để đánh dấu toàn bộ; Esc/click ngoài để đóng.
2. **Duyệt 2 cấp / bình luận / rút yêu cầu:** mở hồ sơ lô → tab **Công việc & duyệt** → mục “Yêu cầu duyệt”. Với yêu cầu “Duyệt thanh toán”: Quản trị bấm **“Duyệt cấp 1/2”** (vẫn chờ, badge “Chờ duyệt cấp 2/2”) rồi **“Duyệt cấp 2/2”** để hoàn tất; **Từ chối** ở bất kỳ cấp nào sẽ kết thúc. Người gửi hoặc Quản trị có nút **“Rút yêu cầu”** (trạng thái “Đã rút”). Mọi người dùng đã đăng nhập có thể viết **bình luận** vào ô dưới mỗi yêu cầu rồi bấm **Gửi** (hoặc Enter).
3. **Liên kết chia sẻ (deep-link):** địa chỉ URL tự cập nhật dạng `#/shipments/SHP-261201/tasks?ops=...&stage=...&q=...` hay `#/contacts?q=Maersk`; copy URL gửi người khác hoặc F5 để mở đúng màn/lô/tab/bộ lọc. Có thể sửa hash tay (vd `#/docs?ops=ops-import`, `#/contacts?group=internal`).
4. **Cài đặt & dữ liệu:** bấm **“Cài đặt”** trong hộp người dùng (sidebar):
   - **Tự lưu dữ liệu demo vào localStorage**: bật để F5 không mất hồ sơ lô, liên hệ, phân bổ, lịch sử, trạng thái duyệt… (không lưu tệp upload/claim; mặc định tắt).
   - **Xuất JSON sao lưu** → tải `logiai-backup-*.json`; **Nhập JSON sao lưu** → chọn tệp để khôi phục; **Khôi phục dữ liệu mẫu** → xác nhận để reset toàn bộ về 5 lô / 17 liên hệ ban đầu (giữ giao diện đang chọn).
   - Xem thông tin Ngôn ngữ (Tiếng Việt), định dạng ngày dd/mm/yyyy, tiền VND, múi giờ GMT+7 (cố định trong demo).
5. **Đăng nhập/đăng xuất mô phỏng:** bấm **“Đăng xuất”** trong hộp người dùng → màn chọn tài khoản hiện lên; chọn người dùng rồi bấm **“Đăng nhập”** để vào lại (đổi vai trò hiển thị trên topbar/sidebar). F5 quay về Quản trị; vẫn có thể đổi vai trò nhanh bằng ô chọn người dùng.
6. **Lưu ý:** hash dùng replaceState nên nút Back của trình duyệt không duyệt lịch sử view trong app; dữ liệu lưu localStorage chỉ trên trình duyệt/máy đó, không tự đồng bộ sang máy khác (dùng Xuất/Nhập JSON).


## Thao tác nhanh Phase 1.17b — Lịch sử thông báo, preferences theo tài khoản, định dạng thật

1. **Lịch sử / đã đọc thông báo:** mở panel chuông → tab **Đang mở** / **Lịch sử**. Đọc một thông báo (click) sẽ giảm badge và **F5 vẫn nhớ**; thông báo đã xử lý (duyệt xong, thu đủ, hết cảnh báo) chuyển sang tab **Lịch sử** với nhãn “Đã xử lý + thời gian” và vẫn bấm để mở lại lô/tab nếu lô còn. Nút “Đọc tất cả” áp dụng cho tab đang xem. “Khôi phục dữ liệu mẫu” xoá lịch sử/đã đọc.
2. **Preferences theo tài khoản:** mở **Cài đặt** → chọn **Ngôn ngữ** (Tiếng Việt / English), **Định dạng ngày** (dd/mm/yyyy, mm/dd/yyyy, yyyy-mm-dd), **Đơn vị hiển thị tiền tệ** (VND / USD, tỷ giá mẫu 1 USD = 25.200 VNĐ), **Múi giờ**; dòng xem trước hiển thị “Bây giờ” và ví dụ tiền tệ. Thay đổi lưu vào tài khoản đang dùng; chuyển người dùng/đăng nhập tài khoản khác sẽ tự áp dụng bộ preferences của người đó (ví dụ Quản trị dùng EN/USD/Tối, Nhân viên vẫn VI/VND/Sáng).
3. **Phạm vi định dạng:** định dạng ngày áp dụng cho bảng, chi tiết, in ấn, lịch sử/thông báo; **ô nhập ngày vẫn nhập dd/mm/yyyy**; tiền tệ chỉ đổi đơn vị hiển thị (nhập liệu gốc vẫn VND); múi giờ áp dụng cho tem thời gian mới. English hiện dịch các nhãn chính (menu, topbar, tab hồ sơ, nút, Cài đặt, thông báo); nội dung nghiệp vụ sâu vẫn tiếng Việt.
4. **Đồng bộ backend:** trong `redesigned/data.js`, `preferencesApiBase` mặc định rỗng = lưu localStorage theo tài khoản trên máy; khi có backend, đặt URL để app tự `PUT /preferences/<userId>` (hiện là hook, chưa có server thật trong demo).
