# Tiếp tục TunForwarder trên Windows (dành cho DSH / dev)

Tài liệu bàn giao ngắn: trạng thái mới nhất đã push, cách chạy baseline trên Windows, và **danh sách việc còn tồn** để tiếp tục. Xem chi tiết cài đặt tại [INSTALL.md](INSTALL.md), Gmail tại [GMAIL.md](GMAIL.md), backlog đầy đủ tại [VIEC-CON-TON.md](VIEC-CON-TON.md).

## 1. Trạng thái hiện tại (đã push lên GitHub)

- **P0 + rà assignee workflow (29/12/2026):** khoá production (`APP_ENV=production` bắt buộc OIDC + không seed demo; compose mặc định production/OIDC/seed false) và RBAC theo phạm vi dữ liệu (owner/ops_ids/assignee/field; migration 14 `users.ops_ids`; UI/API `opsIds`; email intake/sync scope). Workflow task assignee động theo shipment owner, bỏ hard-code `Nguyễn Thu Hà`; script `scripts/review_workflow_assignees.py [--apply]` rà task cũ. Test `test_p0_production_rbac.py` 11 test; backend SQLite **140 passed, 4 skipped**; frontend `tsc --noEmit` + `vite build` PASS. Chi tiết [RBAC.md](RBAC.md). Chưa chạy lại E2E/QA/PostgreSQL cho phần P0.
- **Backend:** FastAPI + SQLite (dev) / PostgreSQL 16 — **118 test pass** trên cả SQLite & PostgreSQL (host có Tesseract; thiếu Tesseract test OCR tự skip), **10 migration** Alembic (`alembic check` sạch).
- **Frontend:** React 19 + Vite 6 + TS strict — **i18n toàn giao diện VI/EN** (mặc định VI, toggle ở topbar/login, `lib/i18n.ts`); `tsc --noEmit` + `vite build` PASS (235 modules).
- **E2E full-stack:** **99/99 PASS** (backend PostgreSQL + Vite + Chromium, DB sạch).
- **QA:** `qa-responsive` ALL PASS (66/66), `qa-contrast` ALL PASS (22/22) — đã chạy lại sau khi thêm GmailCard; đã sửa lỗi tương phản badge `.notif-count` ở dark theme.
- **Tính năng đã xong:** OCR Tesseract local thật (vie+eng; PDF text/scan), tra cứu mã HS VI/EN (12 mã mẫu + ingest ECUS), RAG hybrid BM25 + vector in-memory + citations (LLM tuỳ chọn), workflow engine thật (9 quy trình; 6 sự kiện qua **outbox bền**, Idempotency-Key payment/approval, scheduler quét cut-off/DEM-DET; lưu `workflow_runs`), thông báo realtime SSE (Redis pub/sub tùy chọn), **kết nối Gmail POC (IMAP nhận chứng từ + SMTP gửi email)**, **i18n toàn giao diện VI/EN**, backup scheduler + `/ready`/`/metrics`, quản lý người dùng, hướng dẫn cài Windows/macOS/Linux + Docker.
- **Gmail:** `backend/app/gmail.py`, `backend/app/document_ingest.py`, thẻ `GmailCard` trên `/workflows`, migration `362823eb3ad6_gmail_email_intake`; **13 test dùng fake IMAP/SMTP, chưa nghiệm thu với Gmail thật**; đã merge hardening Codex review round 2 (TLS verify, EHLO XOAUTH2, chặn dev-auth trừ `GMAIL_ALLOW_DEV_AUTH=true`, allowlist `GMAIL_ALLOWED_SENDERS`/Danh bạ → rejected, `BODY.PEEK[]` + claim Message-ID + ack sau ghi DB, partial SMTP refusal, folder IMAP UTF-7, Date lỗi chuẩn hoá, `send_email` chỉ gửi khi sự kiện thật).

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
   .\.venv\Scripts\python.exe -m pytest -q          # kỳ vọng 118 passed (test OCR thật tự skip nếu thiếu Tesseract/eng)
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
- [x] Đã thêm `.github/workflows/ci.yml` (copy từ `deploy/ci/github-actions-ci.yml`) và đã push lên GitHub (commit `773c9e7`); workflow dùng cho runner thật khi repo bật Actions.
- [x] Nhập **Biểu thuế XNK 2026 (ECUS)** từ file: API `POST /knowledge/ingest-ecus` (CSV/TSV/JSON/XLSX) + CLI `backend/scripts/ingest_ecus.py`, lưu `backend/knowledge/ecus_hs.json` (gitignore) và gộp vào catalog/RAG; **chưa có cron tự tải/crawl ECUS** (trang ECUS là HTML tĩnh, cần nguồn export hoặc parser riêng).
- [ ] CD deploy (VPS/Docker/SSH hoặc Kubernetes) + secrets + smoke test + rollback — cần server đích và thông tin truy cập.

### C. Nghiệm thu Docker / Keycloak / S3
- [x] **Docker stack cơ bản đã nghiệm thu (28/12/2026):** `docker compose up -d --build` → `db` (postgres:16-alpine, healthy), `api` (Alembic 10 migration, `/health` OK), `web` (nginx :8080) đều chạy; proxy `/api/health` OK; đăng nhập admin/123456 OK; Tesseract trong container có `eng/osd/vie`. E2E full-stack qua Docker (`BASE_URL=http://127.0.0.1:8080 API_URL=http://127.0.0.1:8000 node scripts/e2e-check.cjs`) **ALL PASS**; `qa-responsive` & `qa-contrast` (`BASE_URL=http://127.0.0.1:8080`) **ALL PASS**. Đã sửa 3 lỗi phát hiện khi test Docker: `backend/Dockerfile` thêm `COPY knowledge ./knowledge` (trước đó RAG trong container `policyDocs=0` → nay `documents=31/chunks=31/policyDocs=19`, `/knowledge/ask` trả citations từ tài liệu chính sách); `docker-compose.yml` forward `GMAIL_*`, `RAG_LLM_*`, `TRAQO_*`, `WORKFLOW_SCHEDULER_*`, `OUTBOX_*`, `REDIS_*`, `BACKUP_INTERVAL_SECONDS` từ `.env` vào container `api`; E2E workflow check chấp nhận workflow đầu tiên (`lwf-approval-followup`) có 2 bước (trước yêu cầu ≥3 nên fail khi repo có 9 workflow).
- [ ] **Còn tồn Docker:** chạy `docker compose --profile oidc up --build` (Keycloak thật) và `--profile s3` (MinIO/S3 thật) + kiểm upload S3/đăng nhập SSO; test cấu hình Gmail thật qua `.env` của compose; trên host sandbox phải đặt `DOCKER_CONFIG=$PWD/.docker-config` (home read-only) — trên Windows Docker Desktop không cần.

### D. RAG nâng cao (đã có hybrid BM25 + embedding + ingest ECUS)
- [x] Hybrid retrieval BM25 + vector cosine in-memory; embedding offline feature-hashing hoặc OpenAI-compatible `/embeddings` (fallback hash); stats mở rộng; test pass.
- [x] Ingest ECUS từ file CSV/TSV/JSON/XLSX qua API/CLI (gộp vào catalog 12 mã curated + RAG); **chưa crawl tự động toàn bộ ECUS**.
- [ ] Nâng cấp vector DB chuyên dụng (`pgvector`/Chroma/FAISS), rerank, embedding local `sentence-transformers`; LLM local (Ollama) hoặc OpenAI-compatible đã hỗ trợ qua `RAG_LLM_BASE_URL/MODEL`.
- [ ] Gợi ý mã HS từ mô tả hàng; hỏi đáp trên lịch sử lô/chứng từ có kiểm soát quyền; test retrieval/citations.

### E. Workflow & thông báo nâng cao (POC hiện tại: 9 action gồm `send_email`, 6 sự kiện, scheduler in-process, SSE in-process)
- [x] Scheduler in-process quét cut-off/DEM-DET: `WORKFLOW_SCHEDULER_SECONDS` (mặc định 0 = tắt; tối thiểu 30 giây) + `WORKFLOW_SCHEDULER_IDS=lwf-demdet`; chạy nền trong lifespan, run có `triggerEvent=scheduler`, bỏ qua workflow tắt; test scheduler pass. Giới hạn: chạy theo từng worker khi multi-worker, chưa có cron biểu thức.
- [x] Thêm sự kiện: `approval.decided` (mỗi quyết định cấp/từ chối/thu hồi), `payment.recorded`, `shipment.stage_changed`; kèm 3 workflow mới `lwf-approval-followup`, `lwf-payment-alert`, `lwf-stage-change`; phát sau commit qua outbox, lỗi workflow không làm lỗi API; test 4 luồng mới pass (tổng hiện 101 passed, 4 skipped).
- [x] Outbox bền + retry cho sự kiện workflow (`workflow_event_outbox`), Idempotency-Key cho payment/approval (`idempotency_keys`), Redis pub/sub tùy chọn cho SSE (`REDIS_URL`), backup scheduler + `/ready`/`/metrics`; test SQLite pass (Redis test bằng fake client, chưa chạy Redis server thật; chưa chạy lại PostgreSQL cho phần mới).
- [ ] Lease/khoá phân tán cho outbox/scheduler multi-worker; editor cấu hình bước/kẽ nhánh điều kiện; gửi Zalo/SMS/push (email đã có qua Gmail); gửi email cho khách hàng từ danh bạ.
- [ ] Workflow `send_email` chỉ gửi tới `GMAIL_OPS_EMAIL`/`params.to`; cấu hình Gmail cần thiết mới gửi thật.

### F. Khác
- [x] **i18n toàn bộ giao diện VI/EN:** `lib/i18n.ts` + `LanguageToggle` ở topbar/login; 32 file UI đã dịch (nav/page/modal/toast/label/validation/aria); mặc định VI, lưu `logiai-frontend-lang` dùng chung HS/RAG; định dạng số/đơn vị theo ngôn ngữ; `tsc --noEmit` + `vite build` PASS; **chưa chạy lại E2E/QA sau i18n**; dữ liệu mẫu/message backend giữ nguyên.
- [ ] **HS catalog đầy đủ**: 12 mã mẫu hiện tại; cần nhập full Biểu thuế XNK 2026 (ECUS) & cập nhật chính sách.
- [x] Backup định kỳ (JSON + storage, retention, `POST /admin/backup`, `BACKUP_INTERVAL_SECONDS`) + test restore; `/ready` + `/metrics` Prometheus text.
- [ ] **POC → production:** đăng nhập OIDC thật với Keycloak; thu hồi token/phiên dev; rate limit Redis khi multi-worker; S3 thật; backup PostgreSQL `pg_dump`/PITR; monitoring/log tập trung + alerting; virus scan upload.
- [ ] **QA/UX:** test Firefox/Safari/Edge thật & screen reader; bổ sung E2E cho luồng Gmail thật/mock; chụp ảnh GmailCard vào `docs/screenshots/` nếu muốn; chạy lại QA responsive/contrast mỗi khi đổi CSS.

## 4. Giới hạn đã biết (tóm tắt)

- **Gmail:** chỉ Gmail IMAP/SMTP; poll UNSEEN (không push tức thời), 1 hộp thư; test tự động dùng fake IMAP/SMTP chưa phải Gmail thật; email `unmatched` bị dedupe theo Message-ID nên không tự nhập lại.
- **Workflow/SSE (cập nhật 28/12/2026):** đã có outbox bền + retry, Idempotency-Key payment/approval, Redis pub/sub tùy chọn (chưa test Redis server thật), scheduler in-process theo chu kỳ giây và 6 loại sự kiện; vẫn chưa có lease phân tán multi-worker/cron biểu thức/editor điều kiện. **Đã chạy lại E2E 99/99 & QA responsive/contrast trên Docker sau khi merge hardening review round 2.**
- **RAG (cập nhật 28/12/2026):** hybrid BM25 + embedding vector in-memory (hash local hoặc OpenAI-compatible, fallback hash), ingest ECUS CSV/TSV/JSON/XLSX; chưa có vector DB chuyên dụng/rerank/crawl ECUS tự động; LLM mặc định chưa cấu hình.
- **OCR:** Tesseract local (vie+eng) chạy thật cho ảnh/PDF scan; PDF cần poppler (`pdftotext`/`pdftoppm`); thiếu binary/lang → fallback mock; bảng biểu phức tạp/ảnh nghiêng chính xác kém OCR chuyên dụng.
- **Tra cứu HS:** 12 mã curated, ECUS trang tĩnh không API — cần đối chiếu quy định trước khi khai hải quan.
- **Hạ tầng:** Docker stack cơ bản đã nghiệm thu thật (db/api/web + E2E + QA, 28/12/2026); chưa nghiệm thu Keycloak/S3 profile thật; E2E/QA chỉ Chromium headless; SSE multi-worker đã có Redis pub/sub tùy chọn (`REDIS_URL`) nhưng chưa test Redis server thật; outbox/scheduler chưa có lease phân tán; backup JSON chưa thay `pg_dump`/PITR.
- **i18n:** dữ liệu mẫu `data/*`/`mockApi.ts` và message lỗi backend không dịch; E2E/QA responsive-contrast chưa chạy lại sau khi thêm i18n; chỉ mới xác minh typecheck/build tĩnh.

## 5. Review round 2 đã merge & còn tồn

- **Đã merge (`220626b` + docs):** toàn bộ fix Codex review round 2 vào nhánh `main` (rebased trên outbox/scheduler/i18n/hybrid RAG/production hardening của bạn). Backend: Gmail TLS verify/allowlist/dev-auth guard/durable intake `BODY.PEEK[]` + claim Message-ID + ack, SMTP partial refusal, folder UTF-7, Date lỗi; SQLite transaction BEGIN cho SAVEPOINT; realtime chỉ publish outer commit; SSE revalidate token/account/role; upload OCR worker thread; SQLite auto bổ sung cột thiếu; ETA/Debit event chỉ phát khi transition; OCR `pdftotext` trước Tesseract, UTF-8, `-scale-to 2400`, quality gate bỏ preview; xoá storage object khi lỗi; RAG chặn mã HS lạ + lock; sửa HS 5208.12.00. Frontend: GmailCard blocked banner/validate/refused/intake error + polling; WorkflowsPage lịch sử thật theo từng workflow (không bị cắt bởi global limit), failed run banner lỗi, refresh 15s; SSE key theo token + OIDC renew + backoff ready + abort; HS retry; RAG 2–500; html lang giữ vi + card lang; useLang memory fallback; mock admin/validation/mock doc/HS decode.
- **Test sau merge:** backend **118 passed** SQLite & PostgreSQL (10 migration, alembic check sạch); frontend typecheck/build PASS; **E2E 99/99 ALL PASS qua Docker stack**; **QA responsive 66/66 & contrast 22/22 ALL PASS qua Docker web**; Docker stack `db/api/web` healthy.
- **Còn tồn sau review (ưu tiên):**
  - Gmail: test tài khoản Gmail thật (App Password/OAuth2) trên Docker: điền `.env` gốc `GMAIL_ADDRESS`, `GMAIL_APP_PASSWORD`, `GMAIL_OPS_EMAIL`, `GMAIL_POLL_SECONDS=60`, `GMAIL_ALLOW_DEV_AUTH=true` (chỉ local `AUTH_MODE=dev`), `GMAIL_ALLOWED_SENDERS=...` rồi `docker compose up -d api`; test connection/sync/send thực tế. Retry/gán lại email `unmatched`/`rejected`/row `processing`; Gmail IDLE push; email khách từ Danh bạ cho `send_email`.
  - Hạ tầng: test `--profile oidc` (Keycloak thật) & `--profile s3` (MinIO/S3 thật) trên Docker; Redis pub/sub thật; lease phân tán outbox/scheduler cho multi-worker; sandbox CPU/RAM OCR & cắt output TSV; backfill `created_epoch`; sort `email_intake` theo epoch.
  - RAG/HS/i18n/khác: semantic embedding + LLM thật, ingest full ECUS định kỳ qua CI, test Firefox/Safari/Edge & screen reader, `pg_dump`/PITR/backup offsite, monitoring/alerting, CI/CD deploy thật.


## 6. Kết nối thêm Outlook/Microsoft 365 (29/12/2026)

- **Đã làm:** hỗ trợ Outlook **song song Gmail** (không thay thế): API `/outlook/status|intake|sync|test-connection|send`, thẻ **Kết nối Outlook** cạnh **Kết nối Gmail** trên `/workflows`, cột `email_intake.provider` (migration `449b1ec0e533_email_intake_provider`, tổng 11 migration); OAuth2 Microsoft (tenant `consumers`/`common`/`<tenant-id>`, scope `IMAP.AccessAsUser.All SMTP.Send offline_access`, public client PKCE không cần secret hoặc confidential client có secret), IMAP `outlook.office365.com:993` SSL + SMTP `smtp.office365.com:587` STARTTLS + XOAUTH2; workflow `send_email` chọn provider (`params.provider` → `MAIL_SEND_PROVIDER` → Gmail nếu cấu hình, không thì Outlook); `docker-compose.yml` forward `OUTLOOK_*` + `MAIL_*`; script `backend/scripts/outlook_oauth_setup.py` lấy refresh token; hướng dẫn đầy đủ `docs/OUTLOOK.md`.
- **Kiểm thử:** `tests/test_outlook.py` 5 test (fake IMAP/SMTP/OAuth) → backend **123 passed** SQLite & PostgreSQL (11 migration, alembic check sạch); frontend typecheck/build PASS; E2E **99/99 ALL PASS** + QA **66/66 & 22/22 ALL PASS** chạy local (PG + Vite) sau khi thêm thẻ Outlook. **Docker chưa rebuild lại được trong phiên này vì Docker daemon/socket trên máy đã tắt** (`/var/run/docker.sock` không tồn tại) — khi mở lại Docker Desktop: `docker compose up -d --build`, kiểm tra `/outlook/status`, chạy E2E Docker như trước.
- **Việc còn lại cho Outlook thật:** tạo Azure App Registration + refresh token theo `docs/OUTLOOK.md`; điền `.env` gốc (`OUTLOOK_ADDRESS`, `OUTLOOK_OAUTH_CLIENT_ID`, `OUTLOOK_OAUTH_CLIENT_SECRET` nếu có, `OUTLOOK_OAUTH_REFRESH_TOKEN`, `OUTLOOK_TENANT`, `OUTLOOK_OPS_EMAIL`, `OUTLOOK_POLL_SECONDS=60`, `OUTLOOK_ALLOW_DEV_AUTH=true` chỉ local, `OUTLOOK_ALLOWED_SENDERS=...`); `docker compose up -d api`; Kiểm tra kết nối → gửi email thật có mã `SHP-261204` + đính kèm → Đồng bộ → xem `/outlook/intake`, tab Tài liệu, workflow, SSE; test người gửi lạ (rejected), mã sai (unmatched), gửi email thử. **Chưa test tài khoản Outlook thật** (chưa có credentials).

## 7. Gmail thật & sửa an toàn poll (29/12/2026)

- **Đã nghiệm thu Gmail thật trên Docker:** App Password 16 ký tự (`GMAIL_APP_PASSWORD`) + `GMAIL_ALLOW_DEV_AUTH=true`; `POST /email/test-connection` 200 (imap ok, smtp ok); `POST /email/send` 200 (gửi thật tới `GMAIL_OPS_EMAIL`); gửi email thật có đính kèm `gmail-live-invoice.txt`, tiêu đề `Bộ chứng từ lô SHP-261204` từ địa chỉ allowlist → `POST /email/sync` → tài liệu `doc-64776c1ec5` vào `SHP-261204`; OCR provider `text` trích `INV-LIVE-GMAIL-001`, `6201.92.00`, `7420 kg`; workflow `lwf-doc-check` (log_history → check_ocr_quality → create_task → notify) success.
- **Sự cố & khắc phục:** `GMAIL_POLL_SECONDS=60` trước đó tự quét UNSEEN của hộp thư Gmail cá nhân và đánh dấu đã đọc **40 email lạ** (rejected/ignored). Đã tắt poll (`GMAIL_POLL_SECONDS=0`), tắt Outlook placeholder (`OUTLOOK_POLL_SECONDS=0`, comment `OUTLOOK_*`), khôi phục `\Unseen` cho 40 email qua IMAP, và **sửa code**: `sync_inbox` chỉ IMAP SEARCH `UNSEEN FROM` người gửi trong allowlist/Danh bạ; rỗng cả hai → không fetch. Thêm test `test_gmail_fetch_filters_by_allowed_senders`; pytest **124 passed** SQLite & PostgreSQL (11 migration, alembic check sạch); API Docker đã rebuild, test Gmail thật chạy trên image mới.
- **Còn tồn:** Gmail OAuth2 thật; Outlook/Microsoft 365 thật (cần Azure App + refresh token theo `docs/OUTLOOK.md`); chỉ bật poll định kỳ (`GMAIL_POLL_SECONDS=60`) khi dùng hộp thư chuyên dụng hoặc allowlist/ Danh bạ đúng; 40 dòng rejected/ignored cũ vẫn còn trong bảng `email_intake` (UI Email gần đây) — có thể dọn nếu muốn.

## 8. Mã NV/phòng ban & Chat nội bộ (29/12/2026)

- **Người dùng:** thêm `employeeCode` (max 50) & `department` (max 100) ở model/schema/API/form/bảng `/users`; mã NV unique không phân biệt hoa/thường (trùng 409; rỗng OK); seed & migration backfill `NV001/Ban Điều hành`, `NV002/Phòng Vận hành`; migration `73f87b07c3ad_user_employee_code_department_and_chat_messages` (tổng 12 migration).
- **Chat nội bộ:** bảng `chat_messages`; API `/chat/contacts`, `/chat/messages?userId=`, `POST /chat/messages`, `POST /chat/read`; 1-1 giữa tài khoản active (dev hoặc OIDC email khớp users), không trả email, xoá user dọn tin; UI `ChatWidget` nút nổi bong bóng góc phải dưới + badge chưa đọc, panel tìm kiếm đồng nghiệp, hội thoại, polling 5s/4s, mark read, i18n, responsive, mock API có dữ liệu mẫu.
- **Kiểm thử:** `tests/test_chat.py` 3 test → pytest **127 passed** SQLite & PostgreSQL (12 migration, alembic check sạch); frontend typecheck/build PASS; E2E **103/103 ALL PASS** (form NV/phòng ban + 4 check chat) trên PG+Vite fresh; QA responsive **66/66** & contrast **22/22** ALL PASS trên Docker web; Docker API/web đã rebuild + migration chạy trên DB hiện có (users admin/user có NV001/NV002), chat smoke API OK, mock CDP smoke OK 0 lỗi console.
- **Còn tồn chat:** hiện 1-1, polling (chưa SSE/notification đẩy tức thời), chưa gửi file/ảnh, chưa nhóm/read-all/typing, chưa phân trang lịch sử >100 tin (limit tối đa 200), user OIDC chưa có trong bảng `users` bị 403; nên bổ sung nếu cần.

## 9. Chat nhóm, tệp/ảnh & SSE realtime (29/12/2026)

- **Đã làm:** bảng `chat_groups`, `chat_group_members` (last_read_epoch), `chat_group_messages`, `chat_attachments`, cột `chat_messages.attachment_id` (migration `5e7f8855d5ab_chat_groups_attachments`, tổng 13 migration); API `/chat/groups` (list/create/update creator/messages/read), `/chat/attachments` (upload multipart ≤ `MAX_UPLOAD_MB`, download auth theo uploader/hội thoại/nhóm; ảnh inline, file attachment, nosniff), gửi tin 1-1/nhóm có thể thêm `attachmentId` (body rỗng nếu chỉ tệp); SSE `/chat/stream` theo kênh `chat:<userId>` (broker + Redis tùy chọn), publish sau commit cho direct send/read, group create/update/message; frontend ChatWidget tab Trực tiếp/Nhóm, tạo nhóm, chọn/tải/xem ảnh & tệp, chip tệp, `useChatStream` SSE khi panel mở + polling 20s fallback; mock API nhóm/tệp + mockDownload; E2E +2 check (tổng 105).
- **Kiểm thử:** backend `tests/test_chat.py` 6 test → **130 passed** SQLite & PostgreSQL (13 migration, alembic check sạch); frontend typecheck/build PASS; **E2E 105/105 ALL PASS**; **QA responsive 66/66 & contrast 22/22 ALL PASS**; Docker api/web rebuilt + migration 13 chạy trên DB hiện có; live Docker: upload file, tạo nhóm, gửi nhóm kèm file, tải file bởi thành viên OK; live SSE: mở `/chat/stream` admin, staff gửi tin → nhận `event: chat` (direct) trong ~1s; mock CDP smoke tạo nhóm OK 0 lỗi console.
- **Lưu ý vận hành:** SSE chat chỉ mở khi panel chat mở; đóng panel badge unread cập nhật bằng polling 20s (SSE always-on làm QA/điều hướng chậm do nhiều stream trên HTTP/1.1). E2E dài dễ vượt rate limit mặc định 300 request/phút/IP — khi chạy E2E local đặt `RATE_LIMIT_PER_MINUTE=100000 RATE_LIMIT_UPLOAD_PER_MINUTE=10000 RATE_LIMIT_LOGIN_PER_MINUTE=1000`; production nên theo dõi/cấu hình rate limit theo số user sau NAT. E2E keyboard test đã chờ detail tải xong trước khi ArrowDown lần 2.
- **Còn tồn:** chưa nhiều tệp/tin, chưa sửa/xoá/thu hồi/thread/typing, chưa phân trang >200 tin, chưa kéo-thả/tiến trình upload, SSE không chạy khi panel đóng; chat chỉ cho user local/OIDC có trong bảng `users`.

## 10. Quá trình lô & nhắc deadline qua chat (29/12/2026)

- **Đã làm:** API `GET /shipments/{id}/deadlines` (tasks + cut-off CFS/SI, daysLeft/status/remindable/recipient, dueSoon/overdue counts, reminderDays=3) và `POST /shipments/{id}/deadlines/remind` (admin; tạo chat 1-1 `[Nhắc hạn]` tới assignee/owner/fallback staff; audit + SSE chat; validation done/no due/>3 ngày/self/staff 403); UI `ShipmentDeadlineCard` trong tab Tổng quan hồ sơ lô (badge Còn 2/3 ngày, Quá hạn, click cả dòng để nhắc + tự mở chat qua `openChatWithUser`/`CHAT_OPEN_EVENT`; staff chỉ xem); cache deadline refetch on mount + invalidation khi task/cutoff đổi; mock API deadline/reminder; E2E +2 check.
- **Kiểm thử:** `tests/test_deadlines.py` 2 test → **132 passed** SQLite & PostgreSQL (13 migration, alembic check sạch); frontend typecheck/build PASS; **E2E 107/107 ALL PASS**; Docker api/web rebuilt; GET deadline Docker OK (`SHP-261201`: dueSoonCount=2, overdueCount=2, recipient `user`). QA responsive/contrast hiện có vẫn pass nhưng QA scripts không mở tab Tổng quan nên deadline card chưa nằm trong audit tự động.
- **Còn tồn:** ngưỡng nhắc cố định 3 ngày (`DEADLINE_REMINDER_DAYS`), chưa tự động theo lịch/cron, chưa cấu hình ngưỡng trong UI, chưa chọn nhiều người nhận/ghi log nhắc riêng (đã có audit + chat), chưa hiển thị deadline cho cut-off ngoài CFS/SI. **Gửi file chat** hiện 1 tệp/tin ≤10MB lưu local/S3 nên vẫn nặng dung lượng — có thể thêm retention/xoá định kỳ hoặc tắt đính kèm nếu cần nhẹ hơn.

## 11. Tắt đính kèm chat & Codex review toàn luồng lô hàng (29/12/2026)

- **Tắt đính kèm:** UI ChatWidget bỏ nút 📎/file input/chip/preview/download; backend `CHAT_ATTACHMENTS_ENABLED=false` chặn upload & gửi `attachmentId` (403), tệp cũ vẫn tải theo quyền; inline chỉ ảnh raster an toàn; compose/.env.example có biến flag; test mới + E2E cập nhật text-only. 29/12/2026.
- **Codex review (subagent read-only, toàn bộ new→closed):** xem báo cáo đầy đủ `docs/CODEX-REVIEW-2026-12-29.md`. Kết luận: **chưa đủ chuẩn production**; phát hiện chính: dev-auth mặc định trong compose (critical), `stage` sửa tự do/nhảy chặng/mở lại lô đóng, thiếu API ghi booking/quote/customs/invoice cho lô mới, sửa task/tài liệu khi lô trong thùng rác, RBAC chưa theo owner/mảng, duyệt 2 cấp có thể cùng 1 admin/ staff khác thu hồi, thiếu Idempotency-Key từ UI, outbox claim trùng/failed vẫn done, transaction storage-metadata lệch, cut-off CFS/SI dùng chung docsUpdated + seed cut-05 trỏ lô không tồn tại, cache chat lộ tài khoản trước (đã vá xoá cache khi đổi tài khoản), một số validation ngày/null/next_id race, reconcile debit chưa khóa/phiên bản giá, chạy thử workflow có thể tạo task trên lô ngoài ý định/closed, OCR/rate quote/POD chưa đủ điều kiện, deadline nhắc trùng/fallback sai người. Các điểm đã đúng: CRUD/audit, amount/approval terminal, storage path safety & download attachment/nosniff, outbox cùng transaction nghiệp vụ, workflow 6 trigger/email skip test, chat membership/SSE/deadline threshold + audit.
- **Đã vá trong lượt này:** tắt attachment UI/API flag, inline whitelist ảnh, xoá chat cache theo tài khoản, invalidate deadline khi update/run workflow/reconcile, deadline card staleTime/refetch + task/cutoff invalidation. **Chưa vá** các phát hiện HIGH/CRITICAL còn lại (ưu tiên: khóa dev-auth/seed production, state machine chặng + API booking/quote/customs/invoice, approval/idempotency, outbox claim, storage transaction, cut-off per-field).
- **Kiểm thử sau đợt này:** backend **133 passed** SQLite & PostgreSQL (13 migration, alembic check sạch); frontend typecheck/build PASS; **E2E 107/107 ALL PASS**; Docker rebuild final; QA responsive/contrast hiện có giữ nguyên kết quả pass (không mở tab Tổng quan/deadline card).

## 12. P1 phase 1–2 (30/12/2026, remote P0 đã merge)

- Merge remote `b2b6d10` (P0 production lock/RBAC + ops scope) với P1: `c49d37b` + cutoff/backfill. State machine chặng, khóa lô closed, reopen admin+lý do, ghi booking/quote/customs/invoice, guards con, tách CFS/SI, outbox claim/lease/retry (Codex). Fix migration P0: `b1f7c2e9a4d0` backfill `usr-002.ops_ids=ops-export` (PostgreSQL fresh từ migration 34 tạo user demo với ops_ids rỗng nên RBAC staff bị 403).
- Test: **189 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build; E2E **107/107 ALL PASS**; P0 tests điều chỉnh stage new→booking cho state machine.
- P1 còn: approval 2 cấp, idempotency UI/claim/tiền, outbox worker định kỳ, storage metadata transaction/reconcile, test nghiệm thu new→closed, POD, dọn cutoff mồ côi.

## 13. P1 hoàn tất (30/12/2026)

- Hoàn tất approval 2 cấp (self/dual approver/withdraw requester-admin/expectedLevel), idempotency claim nguyên tử + UI key + Decimal/overpay, storage transaction (upload/delete/Gmail link), outbox worker compose 30s, full lifecycle test SQLite+PG. Migration 17 `bf98ebfd4adf_approval_requested_by_id`; seed dev thêm admin `manager/123456` (không seed ở production).
- Test: backend **189 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E **107/107 ALL PASS**.
- Còn P2: chuyển cột tiền Float→Numeric, POD API/UI, job đối soát storage mồ côi, dọn cut-off orphan khi xoá cứng.

## 14. Danh mục hãng tàu + thêm mã thủ công (30/12/2026)

- Seed thêm 6 mã: MSCU, ONEY, HLCU, EGLV, YMLU, HMMU → tổng 13 carrier; `POST /carriers` (staff/admin) chuẩn hóa uppercase, chặn trùng, validate mã/tên, audit; form lô hàng + Booking dùng datalist mã hãng tàu, vẫn nhập tay được; trang Carriers có form thêm mã/tên/nhóm.
- Test mới `tests/test_carriers_manual.py`; full backend **189 passed** SQLite & PostgreSQL (29 migration, alembic check sạch), frontend build PASS, E2E **107/107 ALL PASS**.

## 15. Danh mục cảng + FCL/LCL + dịch vụ/incoterm + danh bạ + owner (30/12/2026)

- Migration 18 `e9d521855a18_ports_origin_destination_containers_`: bảng `ports` (23 cảng/địa điểm), shipment thêm `origin/destination/origin_port_code/destination_port_code/containers/contact_id`; backfill tách route cũ, chuẩn hóa mode/service cũ.
- Backend: `GET/POST /ports`, validate port/contact, normalize FCL containers & legacy mode, service/incoterm allowlist; `ShipmentOut.modeSummary`. Seed_data chuẩn hóa mode/containers/service/origin-destination.
- Frontend: form lô chọn danh bạ → customer, chọn cảng hoặc nhập tay, mode FCL/LCL + dòng container, dropdown dịch vụ/incoterm, staff owner readonly/admin chọn user, datalist mã hãng tàu; bảng/chi tiết hiển thị `modeSummary`.
- Kiểm thử: `tests/test_ports_containers_origin.py`; full backend **189 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build; E2E **107/107 ALL PASS**.

## 16. Mảng vận hành generic + staff export/import + modal hồ sơ lô (30/12/2026)

- Seed/migration 19 `c4a7e2b9d1f0`: đổi tên/hiển thị mảng thành Xuất khẩu / Nhập khẩu / Nội địa (bỏ US/EU/CN/KR...); staff demo `usr-002` có `ops_ids=ops-export,ops-import`; test P0/API cập nhật scope mặc định 60 lô (staff tạm trong test email chỉ có ops-export).
- UI: hồ sơ lô chuyển từ card inline dưới bảng (gây cuộn danh sách) sang modal lớn `.ship-detail-modal` trong overlay, 8 tab giữ nguyên; body khóa cuộn, panel tab tự cuộn, Esc/click nền/Đóng.
- Kiểm thử: full backend **189 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build; E2E **107/107 ALL PASS**.

## 17. Sửa Must theo review POD/Container/Claims (31/12/2026)

- Claims FK/version/state machine/reason/scoped create+update+UI; POD document category + workflow POD thật + delivered gate/admin exception; workflow manual bắt buộc lô + scope + inactive admin-only + task guard closed/deleted; upload worker/email chặn lô đóng; notifications/SSE scope theo lô; backup thêm ports + flush FK.
- Migration 20 `466fbc61be3e` claims, 21 `d3ee434e5364` doc category, 22 `9126c86ffcda` notifications scope. Full backend **189 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build; E2E **107/107 ALL PASS**.
- Còn Should/Nice: POD required fields/Vision thật scoped, OCR re-run gate, rate quote container/effective, claim audit scope, tracking production fallback/quota/UI stale/ATD/check digit.

## 18. Should/Nice fixes (31/12/2026)

- Tracking production 503 khi thiếu key/sandbox, ISO 6346 check digit, rate limit user 60/phút, cache max 500, ATD tách date, UI clear stale/không prefill demo, E2E điền số container.
- OCR gate mock luôn low + required fields invoice/packing/POD (POD ≥2/3 trường), OCR lại queue workflow gate, delivered cần POD đủ trường.
- Rate quote theo container line/CBM + hiệu lực quý/ngày + lưu draft có kiểm soát; claim audit scope.
- Test mới `test_rate_quote_audit_scope.py` + tracking tests; full **189 passed** SQLite & PostgreSQL (29 migration); E2E **107/107 ALL PASS**.

## 19. Hoàn tất P2: Vision scoped + e-POD + tracking phân tán (31/12/2026)

- Migration 23 `210c691f0444`: `vision_feeds.shipment_id`, `shipment_documents` POD verification fields. Vision GET scope + POST tạo feed gắn lô + UI. e-POD verify API SHA-256 + UI + delivered yêu cầu POD đã xác minh. Tracking global quota + Redis cache/rate limit optional. Full **189 passed** SQLite & PostgreSQL (29 migration); E2E 107/107.
