# Codex review toàn luồng lô hàng — 29/12/2026

Reviewer: subagent Codex read-only (không sửa repo). Phạm vi: quy trình lô hàng từ tạo mới (`new`) → booking → docs → customs → transit → delivered → billed → closed, kèm tasks/approvals/payments/documents/OCR/workflows/cutoffs/claims/debit/chat/deadline/S3/local storage/RBAC/frontend-backend.

## Kết luận

**Chưa thể nghiệm thu luồng `new → closed` cho production.** API kiểm tra tên chặng nhưng chưa thực thi thứ tự/ quyền theo chặng/ điều kiện nghiệp vụ; nhiều đường ghi nghiệp vụ còn thiếu; các lỗi phân quyền, idempotency, outbox và storage transaction cần xử lý trước khi dùng dữ liệu thật.

## Phát hiện chính (xem báo cáo gốc cho file:line & tái hiện)

### CRITICAL
1. Docker Compose mặc định `AUTH_MODE=dev` + seed tài khoản demo/token cố định — không được dùng production; bắt buộc OIDC, chặn startup nếu còn dev auth/seed demo.

### HIGH
2. `stage` là trường PATCH tự do: staff tạo lô `closed`, nhảy chặng, lô `closed` vẫn nhận payment/task/doc; cần state machine + quyền chuyển chặng + khóa lô đóng.
3. Lô mới thiếu API/UI ghi booking, báo giá chính thức, kết quả hải quan, hóa đơn; workflow rate quote không lưu giá vào lô.
4. Task/tài liệu vẫn sửa/xóa được khi lô đang trong thùng rác (chỉ kiểm tra ID con thuộc lô).
5. RBAC mới theo role toàn cục: staff xem/sửa lô mọi mảng, tải chứng từ, xem payments/audit/trash; chưa scope owner/mảng.
6. Duyệt 2 cấp đếm lượt bấm: cùng một admin duyệt cả 2 cấp; staff khác có thể thu hồi yêu cầu; chưa chặn tự duyệt.
7. Thiếu `Idempotency-Key` từ UI → retry có thể ghi tiền 2 lần/duyệt thêm cấp; claim key chưa nguyên tử; tiền dùng float; `paidAmount` vượt invoice bị che bởi `Math.max(0, ...)`.
8. Outbox: claim `pending` rồi mới ghi `processing` (2 dispatcher trùng); workflow run `failed` vẫn có thể đánh dấu event `done`; recovery có thể lấy lại event đang chạy; periodic dispatch default 0.
9. Transaction storage/metadata lệch: upload lưu object trước commit; delete xóa object trước commit và bỏ lỗi; email intake commit doc trước khi commit link; cần upload/delete state + job đối soát.
10. Lô mới không có đường nhập cut-off CFS/SI; một cờ `docsUpdated` áp cả CFS & SI; seed `cut-05` trỏ tới lô không tồn tại.
11. Cache chat dùng chung giữa tài khoản (đã vá xoá cache `["chat"]` khi đổi user trong đợt này); cần thêm key theo session/người dùng.

### MEDIUM (tóm tắt)
12. Validation ngày không tồn tại (31/02), PATCH `null` vào cột non-null, trim sau length, `next_id()` count race.
13. Debit reconcile dựa giá nhập tay, không lưu phiên bản giá/không re-audit khi đổi vendor/shipment.
14. Chạy thử workflow tự chọn lô ngoài ý định (kể cả closed), staff chạy được workflow tắt; scheduler/dedupe race; POD/OCR/rate quote chưa đủ điều kiện.
15. Vision/claims chưa nối vòng đời lô; claims PATCH đổi trạng thái tùy ý.
16. Deadline nhắc có thể fallback sai người/trùng (tên assignee/owner tự do, fallback staff đầu tiên, không khóa chống gửi lại).
17. Chat đánh dấu đã đọc >100 tin chưa hiển thị; group read dùng metadata trước khi tải xong; xóa creator giữ group; policy lịch sử thành viên mới chưa chốt.
18. Tệp chat cũ vẫn mở API/download, inline expiry; (đợt này đã tắt upload/gửi, whitelist inline ảnh an toàn, còn tệp cũ).
19. Migration/upgrade SQLite helper hữu hạn; approval migration backfill `approved_level=0`.
20. LOW: một số mutation chưa invalidate deadline/chi tiết; Gmail/Outlook parser chỉ nhận `SHP/IMP`, bỏ sót `DOM-`.

## Điểm đúng nên giữ
- CRUD/audit/soft-delete/restore & quyền admin; thanh toán cộng dồn; approval lưu lịch sử từng cấp & terminal; storage path kiểm tra; download attachment/nosniff; outbox cùng transaction; workflow 6 trigger & chạy thử skip email; chat membership/SSE/deadline threshold/audit; frontend render text.

## Top 5 ưu tiên sửa trước production
1. Khóa cấu hình production (OIDC, tắt seed demo) + scope RBAC dữ liệu + cache theo phiên.
2. Hoàn thiện ghi booking/quote/customs/invoice/POD + state machine chuyển chặng + khóa lô closed.
3. Idempotency xuyên UI/API + tiền chính xác + ràng buộc người duyệt/thu hồi.
4. Outbox claim/lease/retry thực + storage transaction/đối soát.
5. Bổ sung test nghiệm thu new→closed bắt buộc trên PostgreSQL & SQLite (gồm chuyển chặng cấm, xóa–khôi phục, CFS/SI, mất response khi ghi tiền, worker chết giữa giao dịch).

