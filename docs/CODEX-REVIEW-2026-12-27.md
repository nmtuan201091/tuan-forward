# Codex review + test — 27/12/2026

## Phạm vi

Codex CLI (native auth/config, model `gpt-5.6-sol`) chạy read-only review các thay đổi chưa commit trên nền commit `d9d57d2`: scheduler workflow in-process, 3 workflow/3 sự kiện mới (`approval.decided`, `payment.recorded`, `shipment.stage_changed`), seed bổ sung workflow cho DB cũ, mock/E2E 9 workflow, thêm `.github/workflows/ci.yml`, sửa `alembic.ini` và bổ sung `python-multipart`.

## Kết quả kiểm thử

- Codex sandbox không pytest collection được do `ImportError: DLL load failed while importing _ssl`; đây là lỗi môi trường phía sandbox Codex, không phải test failure.
- Coordinator chạy trực tiếp trong `backend/` bằng `.venv\Scripts\python.exe`:
  - Full suite: **92 passed, 4 skipped** (96 test).
  - Thứ tự đảo `tests/test_workflow_engine.py` trước `tests/test_shipment_tabs.py`: **15 passed** (xác nhận đã cô lập state test).
- Frontend: `node node_modules\typescript\bin\tsc --noEmit` → PASS; `vite build` → PASS (chạy ngoài sandbox DSH vì esbuild spawn bị EPERM trong sandbox).
- E2E: script đã cập nhật kỳ vọng 9 workflow nhưng **chưa chạy lại** trong môi trường này.

## Verdict của Codex

Luồng nghiệp vụ cơ bản mạch lạc cho POC single-worker: commit nghiệp vụ trước rồi mới phát event; context payment/approval/stage đúng; lưu `workflow_runs`; lỗi workflow được cô lập khỏi API. Không phát hiện lỗi Critical. **Chưa nên merge ngay** nếu hướng tới production — còn các điểm Important.

## Đã sửa sau review

- Test payment/approval/stage dọn state trực tiếp DB để không phụ thuộc thứ tự chạy.
- `lwf-demdet` notify thêm `dedupe: true`: bỏ qua nếu đã có notification chưa đọc cùng title (chống spam mỗi tick scheduler).
- `decide_approval`/`add_payment`: `SELECT ... FOR UPDATE` trên DB hỗ trợ (PostgreSQL); `decide_approval` gọi `get_ship()` để chặn duyệt lô đã xoá mềm.
- `ShipmentUpdate.stage = null` bị reject 422 thay vì có thể gây lỗi DB 500.
- Cập nhật docs/limits + ghi chú comment `ensure_workflow_defs`.

## Còn tồn (nên làm trước production)

1. **Outbox bền cho event sau commit:** nếu process chết giữa commit nghiệp vụ và `emit_event()` thì event/workflow có thể mất; nên ghi event trong cùng transaction (outbox) + worker retry/idempotent.
2. **Scheduler multi-worker:** hiện in-process theo từng worker, chưa có lease/advisory lock; dedupe notification chỉ giảm spam, chưa chống duplicate run tuyệt đối.
3. **Concurrency approval/payment:** đã có row lock nhưng chưa có idempotency key/optimistic version; payment còn là JSON read-modify-write (nên chuyển bảng con/atomic nếu dùng tiền thật).
4. **SSE + savepoint:** cần kiểm chứng `after_commit` của SQLAlchemy có publish notification ngay khi savepoint release trước outer commit hay không; thêm test rollback outer transaction sau một workflow action.
5. **Quyền/trạng thái đặc biệt:** rà soát tiếp approval của lô trong thùng rác (không purge dữ liệu con), payment method toàn khoảng trắng, tiền dùng `float` (không phù hợp kế toán).
6. **QA trình duyệt:** chạy lại E2E 9 workflow trên Chromium, bổ sung test reject/withdraw, stage+ETA đồng thời, deleted shipment, savepoint/SSE; test PostgreSQL thật trên CI.
