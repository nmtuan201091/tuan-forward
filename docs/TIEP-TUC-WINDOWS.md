# Tiếp tục TunForwarder trên Windows (dành cho DSH / dev)

Tài liệu bàn giao ngắn: trạng thái mới nhất đã push, cách chạy baseline trên Windows, và **danh sách việc còn tồn** để tiếp tục. Xem chi tiết cài đặt tại [INSTALL.md](INSTALL.md), Gmail tại [GMAIL.md](GMAIL.md), backlog đầy đủ tại [VIEC-CON-TON.md](VIEC-CON-TON.md).

## 1. Trạng thái hiện tại (đã push lên GitHub)

- **Backend:** FastAPI + SQLite (dev) / PostgreSQL 16 — **96 test (92 passed, 4 skipped khi thiếu Tesseract)** trên SQLite, **9 migration** Alembic (`alembic check` sạch).
- **Frontend:** React 19 + Vite 6 + TS strict — `npm run typecheck` + `npm run build` PASS.
- **E2E full-stack:** **99/99 PASS** (backend PostgreSQL + Vite + Chromium, DB sạch).
- **QA:** `qa-responsive` ALL PASS (66/66), `qa-contrast` ALL PASS (22/22) — đã chạy lại sau khi thêm GmailCard; đã sửa lỗi tương phản badge `.notif-count` ở dark theme.
- **Tính năng đã xong:** OCR Tesseract local thật (vie+eng; PDF text/scan), tra cứu mã HS VI/EN (12 mã mẫu), POC RAG nội bộ (BM25 + citations, LLM tuỳ chọn), workflow engine thật (9 quy trình; 6 sự kiện: upload/đổi ETA/đối soát Debit Note/duyệt/thanh toán/đổi trạng thái + chạy tay + scheduler quét cut-off/DEM-DET; lưu `workflow_runs`), thông báo realtime SSE, **kết nối Gmail POC (IMAP nhận chứng từ + SMTP gửi email, App Password/OAuth2)**, quản lý người dùng, hướng dẫn cài Windows/macOS/Linux + Docker.
- **Gmail:** `backend/app/gmail.py`, `backend/app/document_ingest.py`, thẻ `GmailCard` trên `/workflows`, migration `362823eb3ad6_gmail_email_intake`; **8 test dùng fake IMAP/SMTP, chưa nghiệm thu với Gmail thật** (cần bạn cấu hình credentials thật).

## 2. Bắt đầu trên Windows

1. **Lấy code:**
   ```powershell
   git clone https://github.com/nmtuan201091/tuan-forward.git
   cd tuan-forward      # hoặc repo LogisticWeb đã có: git pull origin main
   ```
2. **Chọn cách chạy** (chi tiết trong [INSTALL.md](INSTALL.md)):
   - **WSL2 (Ubuntu) — khuyến nghị:** `wsl --install` → Ubuntu → làm theo mục Linux trong INSTALL (apt cài Python 3.12, Node, PostgreSQL, Tesseract+vie, poppler; `source .venv/bin/activate`; `scripts/with_pg.py` và E2E/QA chạy được trong WSL). Mở trình duyệt Windows vào `http://localhost:5173`.
   - **Native PowerShell:** cài Python 3.12, Node 20/22 LTS, PostgreSQL 16 (hoặc SQLite dev), Tesseract UB Mannheim (chọn Vietnamese+English), poppler-windows; dùng `.venv\Scripts\python.exe`; **`entrypoint.sh` là POSIX nên chạy Alembic tay** (`python -m alembic upgrade head`); `with_pg.py`/E2E/QA cần bash nên dùng WSL/Git Bash hoặc PostgreSQL thật.
3. **Cấu hình:**
   ```powershell
   cd backend
   Copy-Item .env.example .env      # sửa DATABASE_URL / Gmail / OCR nếu cần
   cd ..\frontend
   @"
   VITE_USE_MOCK=false
   VITE_API_BASE_URL=/api
   "@ | Set-Content -Encoding utf8 .env.local
   ```
   `backend/.env`, `frontend/.env.local`, `backend/tessdata/`, `backend/storage/`, `.venv/`, `node_modules/` đều gitignored — không commit.
4. **Chạy:**
   - Backend: `.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000` (từ `backend/`; SQLite mặc định tự tạo bảng + seed; PostgreSQL chạy `python -m alembic upgrade head` trước).
   - Frontend: `npm ci` rồi `npm run dev` → http://localhost:5173/login → **admin/123456** hoặc **user/123456**.
5. **Baseline kiểm thử trên Windows:**
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe -m pytest -q          # kỳ vọng 92 passed (test OCR thật tự skip nếu thiếu Tesseract/eng)
   cd ..\frontend
   npm run typecheck; npm run build
   ```
   - **E2E/QA** (cần backend + Vite đang chạy, Chromium, DB sạch): `node scripts/e2e-check.cjs` → kỳ vọng **99/99 ALL PASS**; `node scripts/qa-responsive.cjs` (66/66); `node scripts/qa-contrast.cjs` (22/22). Nên chạy trong WSL/Git Bash; trên native Windows có thể cần sửa đường dẫn Chrome hoặc chạy E2E/QA trong WSL.
   - **PostgreSQL test:** trong WSL/Linux/macOS: `backend/.venv/bin/python backend/scripts/with_pg.py --fresh -- bash -c '...alembic upgrade head; alembic check; pytest -q'`; native Windows dùng PostgreSQL thật qua `DATABASE_URL`.

## 3. Việc còn tồn (ưu tiên từ trên xuống)

### A. Gmail thật (tiếp theo ngay — POC đã code, chưa test với tài khoản thật)
- [ ] Tạo **App Password** Gmail (bật 2FA, bật IMAP) hoặc OAuth2 theo [GMAIL.md](GMAIL.md); điền `backend/.env`: `GMAIL_ADDRESS`, `GMAIL_APP_PASSWORD` (hoặc `GMAIL_OAUTH_*`), `GMAIL_OPS_EMAIL`, `GMAIL_POLL_SECONDS=60` (hoặc 0 để quét tay); restart backend.
- [ ] `POST /email/test-connection` (admin) hoặc nút **Kiểm tra kết nối** → IMAP + SMTP OK.
- [ ] Gửi email thật tới hộp thư đó: (1) tiêu đề có `SHP-261204` + đính kèm PDF/ảnh; (2) email không có mã lô. Bấm **Đồng bộ hộp thư ngay** → kiểm tra `/email/intake`, tài liệu vào lô SHP-261204, OCR, workflow `lwf-doc-check` tạo task + thông báo SSE; email không mã → `unmatched` + thông báo “Email chứng từ chưa gắn lô” (không nhập bừa).
- [ ] `POST /email/send` / nút **Gửi email thử** → nhận email thật; thử workflow `lwf-prealert` (đổi ETA lô) → email gửi tới `GMAIL_OPS_EMAIL`.
- [ ] Nếu cần nâng cấp POC: tự gán lại email `unmatched` (hiện dedupe theo Message-ID), map email khách từ danh bạ cho `send_email`, lọc loại tệp, IMAP IDLE/poll ngắn, UI lưu cấu hình Gmail (mã hoá), script lấy OAuth refresh token.
- [ ] **Outlook/Office 365/Microsoft Graph**: chưa làm (bạn chỉ có Gmail; Linux không cần Outlook). Nếu sau này cần, làm module tương tự `gmail.py` dùng `outlook.office365.com` IMAP/SMTP OAuth2 XOAUTH2 hoặc Graph API.

### B. CI/CD & tự động hoá dữ liệu
- [x] Đã thêm `.github/workflows/ci.yml` (copy từ `deploy/ci/github-actions-ci.yml`) — **chưa push** lên GitHub; khi push cần token/SSH có quyền cập nhật workflow để runner thật bật.
- [ ] Thêm workflow cron tải **Biểu thuế XNK 2026 (ECUS)** → parse Excel → cập nhật catalog HS → chạy test → tạo PR (hiện danh mục mới 12 mã curated, chưa full).
- [ ] CD deploy (VPS/Docker/SSH hoặc Kubernetes) + secrets + smoke test + rollback — cần server đích và thông tin truy cập.

### C. Nghiệm thu Docker / Keycloak / S3 (cần máy có Docker)
- [ ] `docker compose up --build` trên Windows Docker Desktop / WSL2; `docker compose --profile oidc up --build` (Keycloak thật); `--profile s3` (MinIO/S3 thật). Repo mới kiểm `docker compose config -q`, chưa chạy thực tế.

### D. RAG nâng cao (POC hiện tại: BM25 12 mã HS + 3 tài liệu, trả lời trích xuất)
- [ ] Ingest toàn bộ ECUS (Excel/HTML) + văn bản pháp luật; embedding local (`sentence-transformers`) + Chroma/FAISS hoặc `pgvector`; rerank; LLM local (Ollama) hoặc OpenAI-compatible đã hỗ trợ qua `RAG_LLM_BASE_URL/MODEL`.
- [ ] Gợi ý mã HS từ mô tả hàng; hỏi đáp trên lịch sử lô/chứng từ có kiểm soát quyền; test retrieval/citations.

### E. Workflow & thông báo nâng cao (POC hiện tại: 9 action gồm `send_email`, 6 sự kiện, scheduler in-process, SSE in-process)
- [x] Scheduler in-process quét cut-off/DEM-DET: `WORKFLOW_SCHEDULER_SECONDS` (mặc định 0 = tắt; tối thiểu 30 giây) + `WORKFLOW_SCHEDULER_IDS=lwf-demdet`; chạy nền trong lifespan, run có `triggerEvent=scheduler`, bỏ qua workflow tắt; test scheduler pass. Giới hạn: chạy theo từng worker khi multi-worker, chưa có cron biểu thức.
- [x] Thêm sự kiện: `approval.decided` (mỗi quyết định cấp/từ chối/thu hồi), `payment.recorded`, `shipment.stage_changed`; kèm 3 workflow mới `lwf-approval-followup`, `lwf-payment-alert`, `lwf-stage-change`; phát sau commit, lỗi workflow không làm lỗi API; test 4 luồng mới pass (tổng 92 passed, 4 skipped).
- [ ] Redis pub/sub cho SSE multi-worker; editor cấu hình bước/kẽ nhánh điều kiện; gửi Zalo/SMS/push (email đã có qua Gmail); gửi email cho khách hàng từ danh bạ.
- [ ] Workflow `send_email` chỉ gửi tới `GMAIL_OPS_EMAIL`/`params.to`; cấu hình Gmail cần thiết mới gửi thật.

### F. Khác
- [ ] **i18n toàn bộ giao diện VI/EN**: hiện chỉ nội dung HS/chứng từ + RAG song ngữ; các màn khác vẫn tiếng Việt (nút đổi ngôn ngữ toàn app chưa có).
- [ ] **HS catalog đầy đủ**: 12 mã mẫu hiện tại; cần nhập full Biểu thuế XNK 2026 (ECUS) & cập nhật chính sách.
- [ ] **POC → production:** đăng nhập OIDC thật với Keycloak; thu hồi token/phiên dev; rate limit Redis khi multi-worker; S3 thật; backup định kỳ + test restore; monitoring/log tập trung; virus scan upload.
- [ ] **QA/UX:** test Firefox/Safari/Edge thật & screen reader; bổ sung E2E cho luồng Gmail thật/mock; chụp ảnh GmailCard vào `docs/screenshots/` nếu muốn; chạy lại QA responsive/contrast mỗi khi đổi CSS.

## 4. Giới hạn đã biết (tóm tắt)

- **Gmail:** chỉ Gmail IMAP/SMTP; poll UNSEEN (không push tức thời), 1 hộp thư; test tự động dùng fake IMAP/SMTP chưa phải Gmail thật; email `unmatched` bị dedupe theo Message-ID nên không tự nhập lại.
- **Workflow/SSE (cập nhật 27/12/2026):** đã có scheduler in-process theo chu kỳ giây và 6 loại sự kiện; vẫn chưa có cron biểu thức/Redis pub-sub/editor điều kiện; E2E script đã cập nhật cho 9 workflow nhưng chưa chạy lại trên máy có Chromium.
- **RAG:** BM25 lexical, kho mẫu nhỏ, chưa embedding/vector DB, LLM mặc định chưa cấu hình.
- **OCR:** Tesseract local (vie+eng) chạy thật cho ảnh/PDF scan; PDF cần poppler (`pdftotext`/`pdftoppm`); thiếu binary/lang → fallback mock; bảng biểu phức tạp/ảnh nghiêng chính xác kém OCR chuyên dụng.
- **Tra cứu HS:** 12 mã curated, ECUS trang tĩnh không API — cần đối chiếu quy định trước khi khai hải quan.
- **Hạ tầng:** chưa nghiệm thu Docker/Keycloak/MinIO thật trong môi trường dev; E2E/QA chỉ Chromium headless; SSE multi-worker cần Redis.
