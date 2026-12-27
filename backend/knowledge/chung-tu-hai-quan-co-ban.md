# Chứng từ hải quan cơ bản và quy trình kiểm tra trước khi khai

Tài liệu nội bộ TunForwarder (POC RAG) — tham khảo nghiệp vụ xuất nhập khẩu; không thay thế văn bản pháp luật. Luôn đối chiếu Biểu thuế XNK (ECUS) và quy định hiện hành trước khi khai hải quan.

## Bộ chứng từ cơ bản cho hầu hết lô hàng

Hầu hết lô hàng xuất hoặc nhập khẩu đều cần tối thiểu: Hoá đơn thương mại (Commercial Invoice), Danh sách đóng gói (Packing List), Vận đơn (Bill of Lading — đường biển, hoặc Air Waybill — đường hàng không) và Tờ khai hải quan xuất/nhập khẩu do doanh nghiệp hoặc đại lý hải quan khai trên hệ thống VNACCS/ECUS.

## Giấy chứng nhận xuất xứ (C/O) và ưu đãi thuế

C/O (Certificate of Origin) thường là chứng từ **bắt buộc nếu muốn hưởng thuế suất ưu đãi** theo Hiệp định thương mại tự do (FTA). Lô hàng nhập khẩu từ Trung Quốc thường dùng C/O Form E (ACFTA), từ ASEAN dùng Form D, từ Nhật/EU… tuỳ FTA. Nếu không có C/O hợp lệ theo quy tắc xuất xứ, hàng sẽ áp thuế suất MFN/ưu đãi thông thường cao hơn.

## Quy trình kiểm tra chứng từ trước khi khai

1. Đối chiếu mã HS (8 chữ số) với Biểu thuế XNK 2026 (ECUS) để xác định mô tả hàng hoá, chính sách mặt hàng và thuế suất.
2. Kiểm tra chứng từ cơ bản: người gửi/người nhận, hàng hoá, số kiện, trọng lượng, trị giá, vận đơn, cảng xếp/dỡ khớp nhau giữa Invoice, Packing List và B/L/AWB.
3. Xác định chứng từ chuyên ngành theo chính sách mã HS: hồ sơ nguồn gốc gỗ, giấy phép nhập khẩu, giấy đăng ký lưu hành thuốc, chứng nhận hợp quy, kiểm tra chất lượng xe…
4. Kiểm tra thời hạn C/O, thuế suất, trị giá tính thuế; rà soát phụ phí cảng/biển (THC, CIC, DEM/DET) trước khi thanh toán.
5. Người có chuyên môn (chứng từ/hải quan) xác nhận trước khi truyền tờ khai; lưu hồ sơ và audit log.

## Lưu ý về nguồn dữ liệu và trách nhiệm

Biểu thuế XNK 2026 trên help.ecus.net.vn là công cụ tra cứu tham khảo (trang tĩnh, không có API công khai). Danh mục mã HS trong TunForwarder hiện là danh mục mẫu 12 mã. Kết quả tra cứu/tra lời RAG chỉ mang tính hỗ trợ; cán bộ hải quan/chuyên gia chứng từ phải kiểm tra và chịu trách nhiệm cuối cùng trước khi khai.
