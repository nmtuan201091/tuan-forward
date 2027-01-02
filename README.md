<div align="center">

# TunForwarder

**Bàn điều phối vận tải biển, chứng từ & đối soát cước** — MVP mô phỏng với backend FastAPI + PostgreSQL và frontend React + TypeScript.

![Backend](https://img.shields.io/badge/Backend-FastAPI%20%C2%B7%20SQLAlchemy%202%20%C2%B7%20Alembic-234a78)
![Frontend](https://img.shields.io/badge/Frontend-React%2019%20%C2%B7%20Vite%20%C2%B7%20TypeScript-234a78)
![DB](https://img.shields.io/badge/Database-PostgreSQL%2016%20%C2%B7%20SQLite-336791)
![Tests](https://img.shields.io/badge/Tests-pytest%20140%20passed%20%C2%B7%204%20skipped-1c6b45)
![A11y](https://img.shields.io/badge/Responsive%20%C2%B7%20Contrast-66%2F66%20%C2%B7%2022%2F22-1c6b45)

</div>

## Giới thiệu

TunForwarder mô phỏng luồng vận hành hằng ngày của một forwarder: theo dõi lô hàng, cut-off, cảnh báo rủi ro, hồ sơ chứng từ, duyệt nhiều cấp, đối soát Debit Note với rate card hợp đồng, quản lý danh bạ và phân quyền **Quản trị / Nhân viên**. Toàn bộ dữ liệu là **dữ liệu mẫu** phục vụ demo & kiểm thử.

- **Backend:** FastAPI, SQLAlchemy 2, Pydantic v2, Alembic (14 migration), PostgreSQL (hoặc SQLite khi dev/test), lưu tệp local/S3-MinIO, OIDC JWT/JWKS (Keycloak realm sẵn có).
- **Frontend:** React 19 + Vite 6 + TypeScript strict, TanStack Query v5, TanStack Table v8 + Virtual v3, React Hook Form + Zod v4, React Router v7, `oidc-client-ts`.
- **Chất lượng:** pytest **140 passed, 4 skipped** trên SQLite (full suite PostgreSQL trước đợt P0: 133 passed; 14 migration, `alembic check` sạch trên SQLite), E2E Chromium **107/107** (trước đợt P0), QA responsive **66/66** & contrast **22/22** WCAG AA (light/dark), CI GitHub Actions, tài liệu vận hành đầy đủ.

## Ảnh giao diện

| Đăng nhập | Dashboard điều phối |
| --- | --- |
| ![Đăng nhập](docs/screenshots/login-light.png) | ![Dashboard](docs/screenshots/dashboard-light.png) |

| Danh sách lô hàng (bảng ảo hoá, phân trang server) | Hồ sơ lô hàng (8 tab) |
| --- | --- |
| ![Lô hàng](docs/screenshots/shipments-light.png) | ![Hồ sơ lô](docs/screenshots/shipment-detail-light.png) |

| Kiểm soát bảng giá cước & Debit Note | Trung tâm thông báo |
| --- | --- |
| ![Kiểm soát cước](docs/screenshots/audit-light.png) | ![Thông báo](docs/screenshots/notifications-light.png) |

| Quản lý người dùng & phân quyền | Thùng rác & khôi phục |
| --- | --- |
| ![Người dùng](docs/screenshots/users-light.png) | ![Thùng rác](docs/screenshots/trash-light.png) |

> Ảnh chụp từ E2E thật (backend PostgreSQL + frontend React). Xem thêm tại [`docs/screenshots/`](docs/screenshots/).

## Tính năng chính

### Đăng nhập & phân quyền
- Trang **`/login`**: form tài khoản/mật khẩu (chế độ dev), hiện/ẩn mật khẩu, ghi nhớ đăng nhập, tài khoản demo điền nhanh, hiển thị lỗi từ backend; chế độ `AUTH_MODE=oidc` ẩn form và hiện nút **Đăng nhập với Keycloak (SSO)**.
- RBAC thực thi ở backend: **admin** toàn quyền (xoá, duyệt, rate card, khôi phục thùng rác) — **staff** bị chặn `403` ở thao tác quản trị; UI ẩn nút tương ứng, sidebar có nút **Đăng xuất**.
- **RBAC theo phạm vi dữ liệu (P0, 29/12/2026):** staff chỉ thấy/sửa lô theo **owner** (tên hiển thị), **mảng vận hành** (`users.ops_ids`), task **assignee** hoặc approval **requester**; áp dụng cho list/detail/update, payment/tasks/approvals, tài liệu/OCR/download, cut-off, audit, thùng rác, workflow run, email intake; không được đổi `owner`/`opsId`, tạo lô ngoài mảng hoặc gán owner cho người khác. Ma trận đầy đủ: [docs/RBAC.md](docs/RBAC.md). Gán mảng trong form **Người dùng** (admin) hoặc `opsIds` API.
- **Khoá production:** `APP_ENV=production` bắt buộc `AUTH_MODE=oidc` + `OIDC_ISSUER`/`OIDC_AUDIENCE` và cấm `SEED_SAMPLE_DATA=true`; startup fail nếu còn dev-auth/seed demo. Docker Compose mặc định production (OIDC, không seed demo); local dev override `APP_ENV=development AUTH_MODE=dev SEED_SAMPLE_DATA=true`. Chi tiết: [docs/RBAC.md](docs/RBAC.md).

### Ngôn ngữ giao diện VI/EN (i18n toàn app)
- Nút **VI | EN** trên topbar (và trang đăng nhập) đổi toàn bộ giao diện: sidebar, tiêu đề/trang, bảng, form, modal, toast/lỗi, aria-label; **mặc định tiếng Việt**, lưu `logiai-frontend-lang` (dùng chung với toggle nội dung HS/RAG), đồng bộ `<html lang>`.
- `frontend/src/lib/i18n.ts` (`useI18n`, `t(vi,en,vars)`); định dạng số/đơn vị theo ngôn ngữ (`Tỷ/Tr` ↔ `B/M`, `vi-VN`/`en-US`); validation form build động theo ngôn ngữ; giữ fallback nhãn tiếng Việt cho các selector E2E chính.
- Giới hạn: dữ liệu mẫu `frontend/src/data/*` và thông báo lỗi từ backend vẫn theo ngôn ngữ gốc; chưa chạy lại E2E/QA responsive-contrast sau khi thêm i18n (mới xác minh `tsc --noEmit` + `vite build` PASS).

### Quản lý người dùng & phân quyền (admin)
- Trang **`/users`** (menu “Người dùng” chỉ hiện với Quản trị): danh sách tài khoản, thống kê, **thêm người dùng**, **sửa** (họ tên, email, vai trò, trạng thái, đặt lại mật khẩu), **khoá/mở khoá**, **xoá** và bảng **ma trận phân quyền** theo vai trò.
- Vai trò: **Quản trị (admin)** toàn quyền · **Nhân viên (staff)** nghiệp vụ, không xoá/duyệt/rate card/quản lý người dùng (backend trả 403). Không thể tự hạ quyền/tự khoá/tự xoá; luôn giữ ít nhất một Quản trị đang hoạt động.
- Tài khoản lưu bảng `users` (PBKDF2-HMAC-SHA256), đăng nhập `/login` tra DB → token `dev-{id}`; đổi vai trò/khoá/xoá có hiệu lực ngay với token hiện có; khoá/xoá chặn đăng nhập (401). Tài khoản mới tạo đăng nhập được ngay bằng username/email + mật khẩu.
- Phân quyền theo **vai trò** (admin/staff); khi bật `AUTH_MODE=oidc`, người dùng quản lý trên Keycloak/IdP.

### Vận hành lô hàng
- Dashboard KPI, trục giờ cut-off, cảnh báo rủi ro, hàng chờ xử lý.
- Danh sách lô: bảng ảo hoá 60+ lô, phân trang/lọc/sort **phía server**, tìm kiếm debounce, điều hướng bàn phím ↑/↓/Home/End.
- Hồ sơ lô 8 tab: Tổng quan, Booking, Báo giá, Hải quan, Hoá đơn, **Công việc & Duyệt**, **Tài liệu**, Lịch sử.
- Công việc (thêm/tick/xoá), thanh toán, **duyệt nhiều cấp** (tiến độ `x/y`, lịch sử quyết định, nút `Duyệt cấp x/y`), tải lên/tải xuống/xoá tài liệu + **OCR thật bằng Tesseract local** (ảnh & PDF scan qua Tesseract, PDF có lớp text qua `pdftotext`, hỗ trợ `vie+eng`; hiển thị provider + độ tin cậy + nhãn “cần người kiểm tra”; thiếu Tesseract/ngôn ngữ hoặc tệp lỗi → tự fallback mô phỏng).
- **Thùng rác**: xoá mềm lô hàng & liên hệ, khôi phục (admin), giữ nguyên dữ liệu con.

### Theo dõi container ngoài (Traqo Ocean)
- Ô **“Theo dõi container”** trên Dashboard: nhập số container ISO 6346 (vd `MRSU6859427`) + hãng tàu SCAC (tuỳ chọn, vd `MAEU`) → gọi backend `GET /tracking/containers/{number}?sealine=...` → hiển thị trạng thái, tuyến, ETA/ATA, tổng/còn lại ngày, container, địa điểm, voyage plan.
- Backend gọi **Traqo Ocean API** (`traqocontainer.com`): có `TRAQO_API_KEY` → **live** (gói Free của Traqo: 4 shipment slot/30 ngày, 30 req/phút); không có key → **sandbox không cần key** (60 req/phút/IP, dữ liệu mẫu cùng schema); sandbox lỗi mạng → fallback dữ liệu mô phỏng cục bộ (`mode: offline`, minh bạch). Cache kết quả 10 phút trong bộ nhớ để tiết kiệm quota.
- Key thật chỉ nằm trong `backend/.env` (đã gitignore) — mẫu cấu hình trong `backend/.env.example`.

### Tra cứu mã HS — mô tả hàng hoá, chính sách & chứng từ
- Trong tab **Hải quan** của hồ sơ lô: tự động tra mã HS của lô (hoặc nhập mã 6–8 chữ số để tra mã khác) → hiển thị **mô tả hàng hoá**, **chính sách mặt hàng** và **danh mục chứng từ phù hợp** (phân biệt *Bắt buộc* / *Khi cần* — vd C/O khi hưởng ưu đãi FTA, hồ sơ nguồn gốc gỗ, giấy phép nhập khẩu thuốc lá, chứng nhận hợp quy đồ chơi trẻ em…).
- Nguồn tham khảo **Biểu thuế XNK 2026 (ECUS — help.ecus.net.vn)** kèm link tra cứu; danh mục mẫu 12 mã HS (5 mã của dữ liệu seed + 7 mã minh hoạ chính sách). Mã chưa có trong danh mục → hiển thị thông báo + danh mục chứng từ cơ bản (hoá đơn, packing list, vận đơn, tờ khai, C/O) và link ECUS. Luôn cần đối chiếu quy định hiện hành trước khi khai hải quan.
- **Song ngữ VI/EN cho nội dung HS & chứng từ:** nút `VI | EN` trong mục HS (dùng chung key `logiai-frontend-lang` với toggle ngôn ngữ toàn giao diện).

### RAG — hỏi đáp chứng từ & chính sách nội bộ (hybrid BM25 + vector, ingest ECUS)
- Thẻ **“Hỏi đáp chứng từ & chính sách”** trong tab Hải quan: nhập câu hỏi hoặc bấm câu hỏi gợi ý (vd *“Áo jacket nam bằng bông cần chứng từ gì?”* / *“What documents are required to import children's toys?”*) → **tìm kiếm hybrid BM25 + vector** trên kho tri thức nội bộ (12 mã HS mẫu + danh mục ECUS nhập thêm + 3 tài liệu chính sách trong `backend/knowledge/`) → trả lời **trích xuất kèm citations** ([1] HS 6201.92.00 + danh mục chứng từ, nguồn/tài liệu, score, snippet), hỗ trợ **VI/EN**. Câu hỏi không liên quan → thông báo không tìm thấy, không bịa.
- Backend: `POST /knowledge/ask` (`{question, topK, lang}`), `GET /knowledge/search?q=&limit=`, `GET /knowledge/stats`, `POST /knowledge/reindex` (admin), `POST /knowledge/ingest-ecus` (admin, CSV/TSV/JSON/XLSX) — `app/rag.py`, `app/hs_catalog.py`; hỗ trợ tiếng Việt không dấu nhờ fold dấu; boost khớp chính xác mã HS. **RAG nâng cao:** embedding offline feature-hashing (256 chiều, mặc định) hoặc OpenAI-compatible `/embeddings`; điểm hybrid `(1-w)*BM25 + w*cosine`; vector index in-memory cosine (chưa phải vector DB/pgvector); stats trả `embeddingProvider`, `embeddingDim`, `vectorIndex`. CLI nhập ECUS: `backend/scripts/ingest_ecus.py`.
- **LLM tuỳ chọn:** chưa cấu hình → trả lời trích xuất (`mode: extractive`, ghi chú “POC RAG … chưa cấu hình LLM”); nếu đặt `RAG_LLM_BASE_URL` + `RAG_LLM_MODEL` (OpenAI-compatible `/chat/completions`, vd Ollama `http://localhost:11434/v1` + `qwen2.5:3b`) → gọi LLM với ngữ cảnh + citations, lỗi thì fallback trích xuất. Luôn có disclaimer cần đối chiếu ECUS/quy định & người kiểm tra.

### Quy trình tự động hoá — engine thật & thông báo realtime (SSE)
- **Engine thật (in-process, miễn phí):** 9 quy trình mẫu (gồm 3 quy trình mới cho `approval.decided`, `payment.recorded`, `shipment.stage_changed`) có `event` + `steps` khai báo (migration `030e75729e31_workflow_engine_and_runs` + bảng `workflow_runs`). Khi sự kiện thật xảy ra trong API — **upload tài liệu** (`document.uploaded`), **đổi ETA lô hàng** (`shipment.eta_changed`), **đối soát Debit Note** (`debit_note.reconciled`), **quyết định duyệt** (`approval.decided`), **ghi nhận thanh toán** (`payment.recorded`), **đổi trạng thái lô** (`shipment.stage_changed`) — event được ghi vào **outbox bền** cùng transaction nghiệp vụ, dispatch sau commit/lúc startup/tùy chọn nền, retry tới `OUTBOX_MAX_ATTEMPTS=5` (migration `9c4f2a7b1d3e_hardening_outbox_idempotency` tạo `workflow_event_outbox` + `idempotency_keys`). Các workflow đang bật thực thi thật: ghi audit, kiểm tra chất lượng OCR, tạo task chống trùng, quét cut-off, đối soát Debit Note theo ngưỡng, tính báo giá tham khảo từ rate card, gửi thông báo. Nút **Chạy thử** chạy thật và lưu lịch sử (`GET /workflow-runs`, `GET /workflows/{id}/runs`). Scheduler in-process (`WORKFLOW_SCHEDULER_SECONDS`, mặc định tắt; `WORKFLOW_SCHEDULER_IDS=lwf-demdet`) chạy định kỳ quét cut-off/DEM-DET, ghi run với trigger `scheduler`.
- **UI Quy trình tự động hoá:** mỗi thẻ hiển thị **Nhật ký thực thi thật** (trạng thái, nguồn kích hoạt *Chạy thử* / *Tự động · sự kiện*, thời gian, thời lượng, người chạy, từng bước + log), bật/tắt cập nhật ngay; nhãn sự kiện & mô tả rõ không còn “mô phỏng”.
- **Thông báo realtime SSE:** `GET /notifications/stream` (text/event-stream, lọc theo role `all`/`admin`/`staff`, heartbeat 15s); thông báo tạo trong transaction chỉ được đẩy **sau khi commit** (SQLAlchemy `after_commit`), rollback không gửi; frontend kết nối bằng `fetch` + `ReadableStream` (gửi được Bearer token), tự reconnect backoff, chèn thông báo vào React Query cache → chuông/số chưa đọc cập nhật **không cần refresh**; polling 30s vẫn giữ làm fallback. Nginx cấu hình `proxy_buffering off` cho SSE.
- **Kiểm thử:** backend `tests/test_workflow_engine.py` (9 test) + `tests/test_realtime.py` (4 test) + `tests/test_advanced_hardening.py` (8 test); full suite **105 test (101 passed, 4 skipped khi thiếu Tesseract)** trên SQLite; frontend `typecheck` + `build` pass; E2E script chưa chạy lại trong môi trường Windows này.
- **Giới hạn:** engine + SSE + scheduler chạy in-process (1 worker — Redis pub/sub tùy chọn qua `REDIS_URL` cho SSE, nhưng outbox/scheduler chưa có lease phân tán); scheduler theo chu kỳ giây (chưa có cron biểu thức); chưa gửi email/Zalo/SMS/push thật, chỉ thông báo in-app + SSE (email qua Gmail nếu cấu hình); 9 action POC.

### Kết nối Gmail — nhận chứng từ (IMAP) & gửi email (SMTP)
- **Gmail connector POC** (`app/gmail.py`, `app/document_ingest.py`, migration `362823eb3ad6_gmail_email_intake` + `de6984919532_workflow_run_ordering`): xác thực bằng **App Password** (bật 2FA) hoặc **OAuth2 XOAUTH2** (client id/secret/refresh token); chỉ dùng IMAP/SMTP SSL của Gmail (`imap.gmail.com:993`, `smtp.gmail.com:465`) — chạy trên Linux/macOS/Windows, **không cần Outlook**.
- **Nhận chứng từ:** quét email UNSEEN (tự động mỗi `GMAIL_POLL_SECONDS` giây nếu > 0, hoặc bấm **Đồng bộ hộp thư ngay** / `POST /email/sync`); tìm mã lô `SHP-xxxxxx`/`IMP-xxxxxx` trong tiêu đề + nội dung + tên tệp (hoặc `GMAIL_DEFAULT_SHIPMENT`); tệp đính kèm → tài liệu lô + **OCR Tesseract** + audit (`source: gmail`) + kích hoạt workflow `document.uploaded`; chống trùng theo `Message-ID` trong bảng `email_intake`; email không khớp lô → `unmatched` + thông báo SSE (không nhập bừa); không có tệp → `ignored`; tệp > `MAX_UPLOAD_MB` bị bỏ qua.
- **Gửi email:** `POST /email/send` (admin), nút **Gửi email thử** trong thẻ Gmail, workflow action `send_email` (quy trình `lwf-prealert` gửi tới `GMAIL_OPS_EMAIL` khi đổi ETA; chưa cấu hình Gmail → bước `skipped`). `GET /email/status` (không trả secret), `GET /email/intake`, `POST /email/test-connection` (admin); chưa cấu hình → API 503 với thông báo rõ, UI hiển thị hướng dẫn + nút disable.
- **UI:** thẻ **Kết nối Gmail** trên trang `/workflows` (trạng thái, tài khoản, kiểu xác thực, chế độ quét, đồng bộ/kiểm tra/gửi thử, bảng Email Gmail gần đây); mock API có dữ liệu mẫu. Hướng dẫn tạo App Password/OAuth2 + xử lý lỗi: **[docs/GMAIL.md](docs/GMAIL.md)**.
- **Hardening sau Codex review (đã merge 28/12/2026):** TLS verify IMAP/SMTP; EHLO trước XOAUTH2; chặn Gmail thật ở `AUTH_MODE=dev` trừ khi `GMAIL_ALLOW_DEV_AUTH=true` (403 + UI banner); ủy quyền người gửi `GMAIL_ALLOWED_SENDERS`/Danh bạ → `rejected` + thông báo admin; đọc bằng `BODY.PEEK[]` + claim Message-ID trước side effect + `_mark_seen` sau khi ghi DB bền + tiến độ từng tệp; partial SMTP refusal trả `refused` + workflow failed; Date lỗi chuẩn hoá; folder IMAP modified UTF-7; `send_email` chỉ gửi khi sự kiện thật (chạy thử → skipped).
- **Kiểm thử:** `tests/test_gmail.py` **14 test** (fake IMAP/SMTP) → pytest **191 passed** SQLite & PostgreSQL (29 migration, `alembic check` sạch); E2E **107/107 PASS**; QA responsive **66/66** & contrast **22/22** ALL PASS. **Đã nghiệm thu Gmail thật (29/12/2026) trên Docker:** App Password 16 ký tự, `POST /email/test-connection` IMAP+SMTP OK; gửi email thật qua API `/email/send` OK; gửi email thật có đính kèm tiêu đề `Bộ chứng từ lô SHP-261204` từ địa chỉ allowlist → `POST /email/sync` nhập tài liệu `gmail-live-invoice.txt` vào SHP-261204, OCR text lấy `INV-LIVE-GMAIL-001` / `6201.92.00` / `7420 kg`, workflow `lwf-doc-check` 4 bước success; các email lạ không bị đụng tới.
- **Giới hạn:** Gmail + Outlook/Microsoft 365 (xem docs/OUTLOOK.md), chưa Microsoft Graph/Zalo OA; poll UNSEEN (không IDLE push tức thời), 1 hộp thư; cấu hình qua `.env` + restart (chưa có UI lưu credential); email `unmatched`/`rejected` được dedupe theo Message-ID nên không tự nhập lại; đã nghiệm thu Gmail thật 29/12/2026; còn chưa test Gmail OAuth2 thật và Outlook/Microsoft 365 thật; bật Gmail thật ở local `AUTH_MODE=dev` cần `GMAIL_ALLOW_DEV_AUTH=true` + `GMAIL_ALLOWED_SENDERS` (hoặc thêm email vào Danh bạ).

### Kết nối Outlook / Microsoft 365 (OAuth2 IMAP/SMTP) — hỗ trợ song song với Gmail
- **Hỗ trợ đồng thời Gmail + Outlook:** provider `outlook` dùng chung pipeline intake/OCR/workflow với Gmail nhưng có bộ cấu hình/host/endpoint/UI riêng: API `/outlook/status|intake|sync|test-connection|send`; bảng `email_intake` thêm cột `provider` (migration `449b1ec0e533_email_intake_provider`, tổng 11 migration); trang `/workflows` hiển thị 2 thẻ **Kết nối Gmail** + **Kết nối Outlook**.
- **OAuth2 bắt buộc** (Microsoft đã tắt basic auth/App Password cho IMAP/SMTP): token qua `https://login.microsoftonline.com/{OUTLOOK_TENANT}/oauth2/v2.0/token`, scope `https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send offline_access`; `OUTLOOK_TENANT=consumers` cho @outlook.com/@hotmail.com, `common` hoặc tenant-id cho Microsoft 365; IMAP `outlook.office365.com:993` SSL, SMTP `smtp.office365.com:587` STARTTLS (xác minh chứng chỉ) + XOAUTH2.
- **Script lấy refresh token:** `backend/scripts/outlook_oauth_setup.py` (Authorization Code + PKCE, loopback `http://localhost:53682/callback`) — hướng dẫn tạo Azure App Registration & quyền trong **[docs/OUTLOOK.md](docs/OUTLOOK.md)**.
- **Cấu hình:** `OUTLOOK_ADDRESS`, `OUTLOOK_OAUTH_CLIENT_ID`, `OUTLOOK_OAUTH_CLIENT_SECRET` (có thể trống với public client PKCE), `OUTLOOK_OAUTH_REFRESH_TOKEN`, `OUTLOOK_TENANT`, `OUTLOOK_IMAP_HOST/PORT`, `OUTLOOK_SMTP_HOST/PORT`, `OUTLOOK_INTAKE_FOLDER`, `OUTLOOK_POLL_SECONDS`, `OUTLOOK_MAX_MESSAGES`, `OUTLOOK_DEFAULT_SHIPMENT`, `OUTLOOK_OPS_EMAIL`, `OUTLOOK_ALLOWED_SENDERS`, `OUTLOOK_ALLOW_DEV_AUTH`, `OUTLOOK_TIMEOUT_SECONDS`; `MAIL_SEND_PROVIDER` chọn provider cho workflow `send_email` (mặc định Gmail nếu cấu hình, không thì Outlook; `params.provider` ghi đè). Cùng các quy tắc bảo mật Gmail: allowlist người gửi/Danh bạ → `rejected`, chặn `AUTH_MODE=dev` trừ `<PROVIDER>_ALLOW_DEV_AUTH=true`, `BODY.PEEK[]` + claim + ack sau ghi DB, mã lô sai/nhiều mã → `unmatched`.
- **Docker:** `docker-compose.yml` đã forward toàn bộ `OUTLOOK_*`, `MAIL_*` (và `GMAIL_*`); đặt biến trong `.env` cạnh `docker-compose.yml` rồi `docker compose up -d api`.
- **Kiểm thử:** `tests/test_outlook.py` 5 test (fake IMAP/SMTP/OAuth): tách biệt provider + dev-auth block + 403; token Microsoft tenant/scope/cache; IMAP SSL + SMTP STARTTLS 587 thứ tự EHLO→STARTTLS→EHLO→AUTH XOAUTH2; sync nhập tệp OCR/workflow/notification + từ chối người gửi lạ + lọc intake theo provider; send/test-connection + phân quyền. Tổng **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E **99/99 ALL PASS** & QA **66/66 + 22/22** trên local sau khi thêm thẻ Outlook. **Chưa test với tài khoản Outlook/Microsoft 365 thật** (cần Azure app + refresh token như docs/OUTLOOK.md); mỗi provider 1 hộp thư, chưa Graph API/IDLE push.

### Chứng từ, cước & danh bạ
- **Kiểm soát bảng giá cước:** CRUD Debit Note (tự tính chênh lệch theo từng dòng phí), chạy đối soát, CRUD **rate card** hợp đồng (8 mẫu seed).
- **Danh bạ:** CRUD khách hàng/hãng tàu/nhà xe/đại lý, validate Zod, **nhập/xuất CSV** (upsert theo email, báo lỗi từng dòng).
- Chứng từ & cut-off, hãng tàu (chẩn đoán), vision-feed (đóng claim), quy trình tự động hoá (bật/tắt admin, chạy thử).

### Thông báo, audit & vận hành
- **Thông báo** lưu DB: chuông + badge chưa đọc, panel, đọc từng cái/Đọc tất cả; tự sinh khi tạo/duyệt/từ chối/thu hồi yêu cầu.
- **Audit log** mọi mutation (ai, lúc nào, làm gì, entity nào, detail); tab Lịch sử trong hồ sơ lô.
- Structured access log JSON + `X-Request-ID`, security headers + CSP, rate limit theo IP (mặc định 300/phút, upload 30/phút, login 10/phút), **Idempotency-Key** cho payment/approval, **outbox bền** cho sự kiện workflow, **Redis pub/sub tùy chọn** cho SSE multi-worker (`REDIS_URL`).
- **Backup & monitoring:** `POST /admin/backup` (admin) tạo backup timestamp JSON toàn bộ 22 bảng + storage local, dọn theo `BACKUP_RETAIN`, tùy chọn nền `BACKUP_INTERVAL_SECONDS`; `GET /ready` (DB + outbox pending/failed), `GET /metrics` Prometheus text (uptime, shipments, notifications unread, outbox/workflow runs theo status). Lưu ý: backup JSON không thay `pg_dump`/PITR; `/metrics` chưa auth; chưa có alerting.
- Frontend: code-split theo route + `ErrorBoundary`, focus trap cho modal, responsive 390→1440, contrast WCAG AA light/dark.

## Công nghệ

| Tầng | Công nghệ |
| --- | --- |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Pydantic v2, Alembic (29 migration), PyJWT, httpx, boto3, psycopg, pgserver, redis (tùy chọn), openpyxl (ECUS XLSX); OCR **Tesseract local** + poppler-utils (pdftotext/pdftoppm) |
| Frontend | React 19, Vite 6, TypeScript strict, TanStack Query v5, TanStack Table v8, TanStack Virtual v3, React Hook Form, Zod v4, React Router v7, oidc-client-ts |
| Dữ liệu & hạ tầng | PostgreSQL 16 (production/test) · SQLite (dev nhanh) · Docker Compose (web nginx + api + db; profile `oidc` Keycloak, `s3` MinIO) |
| Kiểm thử | pytest, FastAPI TestClient, E2E Chromium qua CDP (không phụ thuộc Playwright), QA responsive/contrast scripts |

## Chạy nhanh

> Hướng dẫn cài đặt chi tiết cho **Windows (WSL2 + native PowerShell)**, **macOS** và **Linux**, kèm Docker, OCR và xử lý lỗi: **[docs/INSTALL.md](docs/INSTALL.md)**.

### 1) Backend (FastAPI, mặc định SQLite)

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # tuỳ chọn: chỉnh AUTH_MODE, DEV_*_PASSWORD, RATE_LIMIT_*, ...
uvicorn app.main:app --reload --port 8000
# API docs: http://127.0.0.1:8000/docs · health: http://127.0.0.1:8000/health
```

- **PostgreSQL:** đặt `DATABASE_URL=postgresql+psycopg://user:pass@host:5432/tunforwarder` rồi chạy `.venv/bin/alembic upgrade head` (xem [backend/README.md](backend/README.md)).
- **Không có PostgreSQL server?** Dùng cluster nhúng cho test/dev: `.venv/bin/python scripts/with_pg.py --fresh -- .venv/bin/python -m pytest -q`.
- **OCR local (Tesseract, miễn phí):** cài `tesseract-ocr` + `poppler-utils` (Debian/Ubuntu: `sudo apt-get install tesseract-ocr poppler-utils`) rồi chạy `.venv/bin/python scripts/setup_tesseract.py` để tải `vie.traineddata` + copy `eng/osd` vào `backend/tessdata/` (đã gitignore). Docker image đã cài sẵn Tesseract + tiếng Việt + poppler.

### 2) Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev                   # mặc định VITE_USE_MOCK=true → mock API trong trình duyệt
# hoặc chạy với backend thật (proxy /api → 127.0.0.1:8000):
VITE_USE_MOCK=false VITE_API_BASE_URL=/api npm run dev
```

Mở http://localhost:5173 → tự chuyển về **`/login`**.

### Tài khoản demo

| Tài khoản | Mật khẩu | Vai trò | Quyền |
| --- | --- | --- | --- |
| `admin` | `123456` | Quản trị | Toàn quyền: xoá, duyệt, rate card, khôi phục thùng rác, quản lý người dùng, bật/tắt quy trình, xem mọi mảng |
| `user` | `123456` | Nhân viên (alias `staff`) | Mặc định scope `ops-export`: xem/thêm/sửa lô trong scope, chạy thử quy trình, thu hồi yêu cầu duyệt; không xoá/duyệt, không đổi owner/opsId |

> Đăng nhập không phân biệt hoa/thường (`Admin`, `User` đều được). Đổi mật khẩu demo bằng `DEV_ADMIN_PASSWORD` / `DEV_USER_PASSWORD` phía backend. Hỗ trợ thêm email demo: `admin@tunforwarder.dev` / `user@tunforwarder.dev` (hoặc `quan.tran@tunforwarder.dev` / `ha.nguyen@tunforwarder.dev`).

### 3) Toàn bộ stack bằng Docker Compose

```bash
# Local dev/demo (compose mặc định production/OIDC/không seed):
APP_ENV=development AUTH_MODE=dev SEED_SAMPLE_DATA=true docker compose up --build
# web http://localhost:8080 · api http://localhost:8000 · db postgres:16

# Production (cần IdP OIDC thật; không seed demo):
# APP_ENV=production AUTH_MODE=oidc OIDC_ISSUER=https://id.example/realms/x OIDC_AUDIENCE=tunforwarder-web docker compose up --build

# Local Keycloak SSO (dữ liệu mẫu cho demo; xem deploy/keycloak/README.md):
APP_ENV=development SEED_SAMPLE_DATA=true AUTH_MODE=oidc \
OIDC_ISSUER=http://localhost:8081/realms/tunforwarder OIDC_AUDIENCE=tunforwarder-web \
OIDC_JWKS_URL=http://keycloak:8080/realms/tunforwarder/protocol/openid-connect/certs \
VITE_OIDC_AUTHORITY=http://localhost:8081/realms/tunforwarder VITE_OIDC_CLIENT_ID=tunforwarder-web \
VITE_OIDC_REDIRECT_URI=http://localhost:8080/auth/callback docker compose --profile oidc up --build
```

> **Đã nghiệm thu Docker (28/12/2026):** `docker compose up -d --build` → 3 container `db`/`api`/`web` healthy (PostgreSQL 16, Alembic 10 migration), web http://localhost:8080 + api http://localhost:8000, Tesseract trong container có `eng/osd/vie`; E2E full-stack qua Docker (`BASE_URL=http://127.0.0.1:8080 API_URL=http://127.0.0.1:8000`) **ALL PASS**, QA responsive/contrast **ALL PASS**. `docker-compose.yml` đã forward `GMAIL_*`, `RAG_LLM_*`, `TRAQO_*`, `WORKFLOW_SCHEDULER_*`, `OUTBOX_*`, `REDIS_*`, `BACKUP_INTERVAL_SECONDS` từ `.env` cạnh compose vào container `api`; image backend copy `knowledge/` để RAG có tài liệu chính sách (`policyDocs=19`). Profile `oidc`/`s3` (Keycloak/MinIO) vẫn chưa chạy thực tế.

## Kiểm thử

```bash
# Backend — 140 passed, 4 skipped (SQLite)
cd backend && .venv/bin/python -m pytest -q

# Backend — pytest trên PostgreSQL thật + Alembic upgrade/check
.venv/bin/python scripts/with_pg.py --fresh -- bash -c \
  '.venv/bin/alembic upgrade head && .venv/bin/alembic check && .venv/bin/python -m pytest -q'

# Frontend
cd frontend && npm run typecheck && npm run build

# E2E full-stack (backend + vite đang chạy, DB sạch): 99/99 PASS
node scripts/e2e-check.cjs
# QA responsive 66/66 & contrast 22/22 (light/dark, kể cả /login)
node scripts/qa-responsive.cjs && node scripts/qa-contrast.cjs
```

- CI GitHub Actions có sẵn tại [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (nguồn: [`deploy/ci/github-actions-ci.yml`](deploy/ci/github-actions-ci.yml); backend SQLite + PostgreSQL service, frontend typecheck/build, E2E Chromium) — cần push lên GitHub để bật trên runner thật.
- Quy trình kiểm thử chi tiết: [`docs/QA-CHECKLIST.md`](docs/QA-CHECKLIST.md).

## Cấu trúc thư mục

```text
backend/              FastAPI app, models/schemas, Alembic migrations (16), seed, tests, scripts (backup, ingest_ecus, with_pg, setup_tesseract, outlook_oauth_setup), knowledge/ (RAG + ECUS), realtime.py (SSE + Redis tùy chọn), workflow_engine.py (engine + outbox), gmail.py (Gmail IMAP/SMTP), document_ingest.py, storage local/S3
frontend/             React + Vite + TS: src/ (pages, components, auth, api, lib, styles), scripts/ (e2e + qa responsive/contrast)
deploy/keycloak/      Realm export tunforwarder-web PKCE + hướng dẫn Keycloak OIDC (profile `oidc`)
.github/workflows/    GitHub Actions CI (ci.yml — copy từ deploy/ci)
deploy/ci/            Bản nguồn GitHub Actions workflow
docs/                 VIEC-CON-TON (backlog), HANDOFF, QA-CHECKLIST, screenshots/ (ảnh cho README)
scripts/              cdp-utils.cjs (dùng bởi E2E/QA), install-ci.sh
docker-compose.yml    web (nginx + React) · api (FastAPI) · db (postgres:16) · profile oidc (Keycloak) · s3 (MinIO)
```

## Tài liệu

- [docs/VIEC-CON-TON.md](docs/VIEC-CON-TON.md) — việc còn tồn, trạng thái từng nhóm & giới hạn đã biết
- [docs/HANDOFF.md](docs/HANDOFF.md) — lịch sử triển khai & ghi chú kỹ thuật
- [docs/QA-CHECKLIST.md](docs/QA-CHECKLIST.md) — checklist kiểm thử
- [backend/README.md](backend/README.md) — API, cấu hình, seed, observability, backup/restore, PostgreSQL
- [frontend/README.md](frontend/README.md) — màn hình, hooks, mock API, auth/OIDC, script QA/E2E
- [deploy/keycloak/README.md](deploy/keycloak/README.md) — chạy thử Keycloak OIDC bằng Docker Compose
- [deploy/ci/github-actions-ci.yml](deploy/ci/github-actions-ci.yml) — pipeline CI

## Giới hạn đã biết

- **RAG:** hybrid BM25 + vector in-memory cosine (embedding hash offline hoặc OpenAI-compatible, fallback hash), ingest ECUS CSV/TSV/JSON/XLSX qua API/CLI; **chưa có vector DB chuyên dụng** (Chroma/FAISS/pgvector), rerank hay crawl tự động toàn bộ ECUS; kho mẫu 12 mã HS + 3 tài liệu + dữ liệu ECUS nhập thêm, chưa dùng lịch sử lô/chứng từ khách; mặc định trả lời **trích xuất** (LLM tuỳ chọn OpenAI-compatible/Ollama); luôn cần người kiểm tra/đối chiếu quy định.
- **Tra cứu mã HS:** danh mục mẫu 12 mã (curated) + dữ liệu ECUS nhập thêm qua API/CLI — không phải toàn bộ Biểu thuế XNK; trang ECUS là công cụ tĩnh không có API công khai nên chưa đồng bộ tự động, cần đối chiếu ECUS/văn bản pháp luật trước khi khai. Đã có i18n toàn giao diện VI/EN (mặc định VI).
- **OCR:** đã dùng **Tesseract local** (free, offline) cho ảnh/PDF scan (`vie+eng`); PDF có text dùng `pdftotext` (poppler). Cần cài `tesseract-ocr` (+ `vie.traineddata` qua `backend/scripts/setup_tesseract.py`) và `poppler-utils`; thiếu binary/ngôn ngữ → tự fallback mô phỏng. Chưa có OCR thương mại/LLM cho bảng biểu phức tạp; kết quả vẫn cần người kiểm tra (human-in-the-loop).
- **Container tracking là nguồn bên thứ ba (Traqo Ocean):** gói Free giới hạn **4 slot/30 ngày** (mỗi container/BL mới chiếm 1 slot, vượt trả HTTP 402), **30 req/phút**, dữ liệu live refresh ~12 giờ/lần (4 giờ/lần trong 48h trước arrival) — không phải realtime; dữ liệu sandbox/mock là mẫu, không dùng để đối soát thật.
- **Debit Note/rate card** và đối soát theo mô hình mẫu — chưa nối hãng tàu/hải quan thật; **thông báo** đã đẩy realtime SSE in-process + polling 30 giây fallback; **gửi email** đã có qua Gmail connector (SMTP/API/action `send_email`) khi cấu hình Gmail, chưa gửi Zalo/SMS/push; **workflow engine** chạy thật theo 6 loại sự kiện/tay + scheduler in-process (multi-worker cần Redis/pub-sub), scheduler theo chu kỳ giây (chưa có cron biểu thức), 9 action POC (audit/task/thông báo/OCR/cut-off/Debit Note/rate card/email); duyệt nhiều cấp dùng chung quyền admin.
- **Workflow sau Codex review (27/12/2026):** scheduler mặc định tắt, có dedupe thông báo theo title chưa đọc; đã khoá row PostgreSQL cho duyệt/thanh toán và chặn `stage=null`; **chưa có** outbox bền/retry cho event sau commit, lease multi-worker, idempotency key cho approval/payment; hook SSE `after_commit` bên trong savepoint cần kiểm chứng thêm. Chi tiết: [docs/CODEX-REVIEW-2026-12-27.md](docs/CODEX-REVIEW-2026-12-27.md).
- **Gmail connector:** chỉ Gmail IMAP/SMTP (chưa Outlook/365/Microsoft Graph, Zalo OA); test tự động dùng fake IMAP/SMTP, đã nghiệm thu Gmail thật 29/12/2026 (App Password); poll UNSEEN theo `GMAIL_POLL_SECONDS` (không IDLE push); IMAP SEARCH chỉ tìm `UNSEEN FROM` người gửi trong allowlist/Danh bạ để không đánh dấu đã đọc email lạ; 1 hộp thư; cấu hình `.env` + restart; email `unmatched` dedupe Message-ID không tự nhập lại. Chi tiết giới hạn & việc còn tồn: [docs/GMAIL.md](docs/GMAIL.md), [docs/TIEP-TUC-WINDOWS.md](docs/TIEP-TUC-WINDOWS.md).
- **Docker stack cơ bản đã nghiệm thu thật** (db/api/web + E2E + QA); **chưa nghiệm thu** Keycloak đăng nhập thật (profile `oidc`) và S3/MinIO thật (profile `s3`) — cần cấu hình/khởi chạy profile tương ứng.
- **CI** đã có tại `.github/workflows/ci.yml`; cần push lên GitHub (token/SSH có quyền cập nhật workflow) để bật runner thật.
- **Cross-browser:** mới chạy Chromium headless; chưa test Firefox/Safari/Edge thật hoặc screen reader.
- **Dev login / người dùng cục bộ:** tài khoản trong bảng `users` (mặc định `admin`/`123456`, `user`/`123456`) chỉ dùng cho chế độ dev/demo; production dùng `AUTH_MODE=oidc` (người dùng quản lý trên IdP). Token dev là `dev-{user.id}` (không có danh sách thu hồi phiên: đổi mật khẩu **không** làm token cũ hết hiệu lực, còn khoá/xoá tài khoản thì token bị từ chối ngay). P0 đã có RBAC theo phạm vi owner/ops/assignee + field owner/opsId (xem [docs/RBAC.md](docs/RBAC.md)); còn owner/assignee theo tên text, contacts/chat/claims chưa scope, application-layer (chưa RLS).

## Codex review round 2 (đã merge 28/12/2026)

- Gọi 2 review độc lập (backend logic/security + frontend/API contract); đã sửa P1 + phần lớn P2/P3 và merge lên nhánh `main` sau khi rebase với outbox/scheduler/i18n/hybrid RAG/production hardening: Gmail TLS verify/allowlist/dev-auth guard/durable intake (`BODY.PEEK[]` + claim + ack), SMTP partial refusal/folder encoding/date; SQLite SAVEPOINT transaction đúng; realtime chỉ publish outer commit + SSE revalidate token/account/role; upload OCR chạy worker thread; `_ensure_sqlite_columns` cho SQLite dev DB cũ; ETA/Debit event chỉ emit đúng transition; OCR PDF text trước Tesseract, UTF-8 subprocess, `-scale-to 2400`, quality gate bỏ preview, xoá storage object khi lỗi; RAG chặn mã HS lạ + lock; sửa HS 5208.12.00; frontend GmailCard/WorkflowsPage per-card history/SSE token & backoff/HS retry/RAG length/lang attr/memory fallback/mock admin; test tổng **118**.
- **Còn tồn sau review:** retry/gán lại email `unmatched`/`rejected`/row `processing`; Gmail IDLE push; email khách từ Danh bạ cho `send_email`; sandbox CPU/RAM OCR; backfill `created_epoch`; sort `email_intake` theo epoch; lease phân tán outbox/scheduler; test Outlook thật + Gmail OAuth2 thật; Keycloak/S3 profile thật; RAG semantic embedding/LLM thật; test Firefox/Safari/Edge/screen reader (xem [docs/TIEP-TUC-WINDOWS.md](docs/TIEP-TUC-WINDOWS.md)).

## Gmail thật & an toàn hộp thư (cập nhật 29/12/2026)

- **Đã nghiệm thu Gmail thật trên Docker:** `GMAIL_APP_PASSWORD` App Password 16 ký tự + `GMAIL_ALLOW_DEV_AUTH=true`; test-connection IMAP/SMTP 200; `/email/send` gửi thật thành công; gửi email thật (từ chính địa chỉ allowlist) tiêu đề `Bộ chứng từ lô SHP-261204` + đính kèm `gmail-live-invoice.txt` → `/email/sync` nhập tài liệu `doc-64776c1ec5` vào SHP-261204, OCR `text` trích `INV-LIVE-GMAIL-001`, `6201.92.00`, `7420 kg`; workflow `lwf-doc-check` success (log_history → check_ocr_quality → create_task → notify).
- **Lưu ý vận hành:** trước khi vá, poller `GMAIL_POLL_SECONDS=60` đã quét UNSEEN cả inbox Gmail cá nhân và đánh dấu đã đọc 40 email không liên quan (rejected/ignored). Đã: tắt poll (`GMAIL_POLL_SECONDS=0`) trong `.env`; khôi phục `\Unseen` cho 40 email đó trực tiếp qua IMAP; **sửa code** để `sync_inbox` chỉ IMAP SEARCH `UNSEEN FROM` người gửi trong allowlist/Danh bạ (không kéo email lạ, không đánh dấu chúng đã đọc; allowlist rỗng + Danh bạ rỗng → không fetch). Chỉ nên bật poll định kỳ khi dùng hộp thư chuyên dụng hoặc allowlist đúng; test thêm `tests/test_gmail.py::test_gmail_fetch_filters_by_allowed_senders`.
- **Outlook:** `.env` hiện vẫn là placeholder (`your.account@outlook.com`, `<client-id>`, `<refresh-token>`) → đã tạm comment khối `OUTLOOK_*` trong `.env`; test-connection Outlook trả 502 HTTP 400 (chưa có Azure app thật). Làm theo docs/OUTLOOK.md khi muốn bật.

## Quản lý người dùng: mã số NV, phòng ban & Chat nội bộ (29/12/2026)

- **Người dùng (admin `/users`):** thêm 2 trường tuỳ chọn **Mã số NV (`employeeCode`)** và **Phòng ban (`department`)** ở form thêm/sửa + bảng danh sách; backend `users` thêm cột (migration `73f87b07c3ad_user_employee_code_department_and_chat_messages`, tổng 12 migration); mã NV không phân biệt hoa/thường, không trùng (rỗng được phép; trùng → 409); seed gán `NV001 / Ban Điều hành` (admin) & `NV002 / Phòng Vận hành` (user); migration backfill 2 tài khoản demo cũ; mock API hỗ trợ trường mới.
- **Chat nội bộ 1-1:** bảng `chat_messages` (senderId, recipientId, body, createdAt/createdEpoch, readAt/readEpoch, FK users, cascade), API `/chat/contacts` (toàn bộ tài khoản đang hoạt động trừ mình: mã NV, phòng ban, tin cuối, unreadCount, lastFromMe), `/chat/messages?userId=&limit=` (lịch sử 1-1, `mine`), `POST /chat/messages` (trim 1–2000 ký tự, không tự nhắn mình, người nhận phải active), `POST /chat/read` (đánh dấu đã đọc). Không trả email trong danh bạ chat; user OIDC không có trong bảng `users` → 403; xoá user dọn tin nhắn liên quan; mock API có dữ liệu chat mẫu.
- **UI:** nút nổi **bong bóng chat** góc phải dưới (icon SVG, badge chưa đọc) trên mọi trang sau đăng nhập; panel chat hiển thị danh sách đồng nghiệp kèm tìm kiếm (tên/mã NV/phòng ban), trạng thái Admin, unread, tin cuối; hội thoại bong bóng trái/phải (mine), thời gian, “Đã xem”, Enter gửi / Shift+Enter xuống dòng, polling contacts 5s + messages 4s, tự đánh dấu đã đọc khi mở hội thoại, đóng bằng × hoặc Esc, responsive mobile; i18n VI/EN; CSS dùng token theme (đã sửa `.gmail-error` sang `--ops-crit` để đạt contrast dark).
- **Kiểm thử:** `tests/test_chat.py` 3 test (trường NV/phòng ban + trùng mã 409 + cập nhật; chat contacts/message/read/validation/cách ly 1-1/xoá user; auth + loại inactive) → pytest **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E **103/103 ALL PASS** (thêm check form mã NV/phòng ban + 4 check chat: nút nổi, contacts có NV002/Phòng Vận hành, gửi tin, đóng panel); QA responsive **66/66** & contrast **22/22** ALL PASS trên Docker web (mock CDP smoke: chat gửi/nhận OK, 0 lỗi console).

## Chat nhóm, tệp/ảnh đính kèm & realtime SSE (29/12/2026)

- **Chat nhóm:** model `ChatGroup` / `ChatGroupMember` (last_read_epoch cho unread) / `ChatGroupMessage`; migration `5e7f8855d5ab_chat_groups_attachments` (tổng 13 migration). API:
  - `GET /chat/groups` (nhóm mình là thành viên, members, memberCount, lastMessage/lastSenderName/lastAtEpoch/unreadCount),
  - `POST /chat/groups` `{name, memberIds}` (name 1–120, ≥1 đồng nghiệp khác active, tối đa 100 TV; self tự thêm),
  - `PATCH /chat/groups/{id}` (chỉ người tạo: đổi tên/thay danh sách thành viên; thành viên mới không tính unread tin cũ),
  - `GET/POST /chat/groups/{id}/messages`, `POST /chat/groups/{id}/read`; non-member 403; tin rỗng + không tệp → 422.
- **Tệp/ảnh:** model `ChatAttachment` (name/contentType/size/storage_key) + `POST /chat/attachments` multipart (tối đa `MAX_UPLOAD_MB`, mặc định 10MB; 400 rỗng/413 quá lớn; lưu local/S3 qua storage), gắn `attachmentId` khi gửi tin 1-1 hoặc nhóm (có thể chỉ có tệp, không cần body); `GET /chat/attachments/{id}` có auth + kiểm tra quyền (uploader, người trong hội thoại 1-1, hoặc thành viên nhóm); ảnh trả `inline`, tệp khác `attachment`, `X-Content-Type-Options: nosniff`. Xoá user dọn tin nhắn/nhóm/attachment liên quan.
- **Realtime SSE:** endpoint `GET /chat/stream` (mỗi user một kênh `chat:<userId>` qua broker SSE + Redis pub/sub tùy chọn); khi gửi tin 1-1/nhóm, đánh dấu đã đọc hoặc tạo/sửa nhóm → publish event tới đúng user; frontend `useChatStream` (fetch + ReadableStream có Authorization) mở khi **panel chat đang mở**, invalidates cache `["chat"]` ngay lập tức; polling 20s vẫn là fallback khi SSE lỗi/đóng panel (badge chưa đọc khi đóng panel cập nhật theo polling). Đã test thật trên Docker: mở `/chat/stream` admin, staff gửi tin → nhận event `chat` `{type:"direct", senderId, recipientId, role:"chat:usr-001"}` trong ~1s; group event tương tự.
- **UI:** panel chat có tab **Trực tiếp / Nhóm**; tạo nhóm (chọn đồng nghiệp checkbox), danh sách nhóm (thành viên, tin cuối, unread), hội thoại nhóm hiển thị tên người gửi; nút đính kèm 📎 + input file ẩn (ảnh preview qua blob URL có auth, tệp khác tải xuống), chip tệp trước khi gửi; i18n VI/EN; responsive; mock API có dữ liệu nhóm/tệp mẫu và tạo/gửi nhóm; E2E thêm 2 check (tạo nhóm mở hội thoại + có nút đính kèm; gửi tin nhóm) → tổng **105/105 ALL PASS**.
- **Kiểm thử:** `tests/test_chat.py` **6 test** (thêm upload/send/download/isolation/validation tệp; nhóm create/send/read/member/isolation/update; publish SSE đúng role user) → pytest **191 passed** SQLite & PostgreSQL (29 migration, `alembic check` sạch); frontend typecheck/build PASS; E2E **105/105 ALL PASS**; QA responsive **66/66** & contrast **22/22** ALL PASS; Docker api/web rebuilt + migration 13 chạy trên DB hiện có; live smoke tạo nhóm/gửi tệp/tải tệp và SSE event thành công; mock CDP smoke tạo nhóm OK 0 lỗi console.
- **Còn tồn chat:** chưa gửi nhiều tệp/tin, chưa thu hồi/sửa/xoá tin, chưa reply/thread/typing, chưa phân trang lịch sử >200 tin, chưa đẩy SSE khi panel đóng (badge polling 20s), chưa upload tiến trình/kéo-thả; chat 1-1/nhóm chỉ cho user local/OIDC khớp bảng users.

## Quá trình lô hàng & nhắc deadline qua chat nội bộ (29/12/2026)

- **Mục tiêu:** người quản lý xem quá trình của lô (các chặng + công việc + cut-off CFS/SI); quá trình nào sắp đến hạn trong **≤3 ngày** (bao gồm mốc 2 ngày / 3 ngày) hoặc đã quá hạn thì click để chat tự gửi lời nhắc cho nhân viên phụ trách lô.
- **Backend API:**
  - `GET /shipments/{id}/deadlines` → trả `stage/stageLabel`, danh sách item `task`/`cutoff_cfs`/`cutoff_si` gồm `key`, `title`, `due`, `daysLeft`, `status` (`overdue`/`due_soon`/`upcoming`/`no_due`/`done`), `done`, `remindable`, `assignee`, `owner`, `note`, `recipient` (`ChatUserOut`); `dueSoonCount`, `overdueCount`, `reminderDays=3`. Item sắp xếp quá hạn → sắp đến hạn → sắp tới → chưa hạn → đã xong. Task due lấy theo cuối ngày; cut-off theo giờ; cut-off `docsUpdated=true` coi như đã xong.
  - `POST /shipments/{id}/deadlines/remind` (chỉ admin/quản lý) `{key, recipientId?}` → tạo tin nhắn chat 1-1 từ manager tới nhân viên (`[Nhắc hạn] Lô SHP-... · <title> — còn 2 ngày (hạn ...). Vui lòng kiểm tra và cập nhật tiến độ.`), audit `Gửi nhắc deadline`, publish SSE `chat`; trả `recipient`, `message`, `chatMessageId`. Validation: item không tồn tại 404; đã xong 409; chưa có hạn/không trong ≤3 ngày và chưa quá hạn 422; staff 403; tự nhắc mình 400; recipientId không hợp lệ 404.
  - **Chọn nhân viên nhận:** `assignee` của task khớp user active → `owner` lô khớp user active → fallback nhân viên `staff` active (không chọn chính manager) → nếu không có trả 422. Hiển thị recipient trên từng item; API cho phép `recipientId` ghi đè.
- **Frontend:** `ShipmentDeadlineCard` nằm trong tab **Tổng quan** của hồ sơ lô (dưới stepper chặng hiện có): tiêu đề “Quá trình & deadline sắp đến hạn”, badge đếm còn ≤3 ngày/quá hạn, mỗi dòng badge trạng thái (`Còn 2 ngày`, `Còn 3 ngày`, `Quá hạn N ngày`, `Đã xong`…), hạn, chủ lô/người làm/người nhận; **admin click cả dòng** → gọi API nhắc → toast “Đã gửi nhắc nhở tới … qua chat” + tự mở panel chat tới đúng nhân viên (event bus `openChatWithUser`) và thấy tin `[Nhắc hạn]`; staff chỉ xem, không có nút gửi. Query deadline `staleTime: 0`, refetch khi mount + 30s; mutation task/cutoff invalidation xoá cache deadline để thêm/sửa task là thấy ngay.
- **Kiểm thử:** `tests/test_deadlines.py` 2 test (urgency/daysLeft/recipient/ordering/validation/reminder chat/seen + override recipient) → pytest **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E **107/107 ALL PASS** (thêm 2 check: card hiển thị quá trình còn 2 ngày click được; click tự gửi nhắc vào chat cho Nguyễn Thu Hà); Docker rebuild + GET deadline smoke OK (`SHP-261201`: đủ task/cutoff, dueSoon/overdue counts, recipient `user`). QA responsive/contrast hiện có vẫn pass (QA scripts không mở tab Tổng quan nên card deadline không nằm trong route audit).
- **Lưu ý & giới hạn:** hiện gom deadline từ `ShipmentTask` + `CutOffDeadline` (CFS/SI); ngưỡng nhắc cố định 3 ngày (`DEADLINE_REMINDER_DAYS`); chưa tự động tạo reminder theo lịch (chỉ click thủ công), chưa tuỳ chọn ngưỡng/giờ nhắc trong UI, chưa ghi lịch sử nhắc riêng (audit + chat message), chưa gửi nhiều người cùng lúc. Về **gửi file chat**: hiện 1 tệp/tin, tối đa 10 MB, lưu local/S3 nên vẫn tốn dung lượng — nếu muốn nhẹ hơn có thể thêm retention/xoá tệp chat định kỳ hoặc tắt nút đính kèm; chưa làm ở lượt này.

## Tắt đính kèm file trong chat (29/12/2026)

- **Yêu cầu:** chat chỉ còn **chat chữ + nhắc deadline** để không phình storage. Đã tắt:
  - **UI:** bỏ nút 📎, input file, chip tệp, preview/tải tệp khỏi `ChatWidget`; tin cũ chỉ có tệp hiển thị “📎 Tệp/ảnh đã bị tắt” (không tải/preview). Vẫn gửi/nhận chat chữ 1-1, nhóm, SSE, đã đọc, nhắc deadline bình thường.
  - **Backend:** `CHAT_ATTACHMENTS_ENABLED` (mặc định **false**); `POST /chat/attachments` → 403; gửi tin 1-1/nhóm kèm `attachmentId` → 403; tệp cũ `GET /chat/attachments/{id}` vẫn tải được cho người có quyền (legacy), và chỉ inline ảnh raster an toàn (`image/png|jpeg|gif|webp|avif`), còn lại `attachment` (SVG luôn attachment) + nosniff. Muốn bật lại: `CHAT_ATTACHMENTS_ENABLED=true`. Compose forward biến này (mặc định false).
  - **Cache chat:** xoá cache `["chat"]` khi đổi/đăng xuất tài khoản; deadline invalidation thêm vào update shipment/workflow/reconcile/task/cutoff.
- **Test:** thêm `test_chat_attachments_disabled_by_default` (upload 403, gửi text OK, gửi attachment cũ 403, group text OK, tệp cũ vẫn tải) + cập nhật E2E check nhóm không còn nút đính kèm → pytest **191 passed** SQLite & PostgreSQL; E2E **107/107 ALL PASS**.

## P1 tiến độ (30/12/2026 — hoàn tất)

- **State machine & nghiệp vụ:** lô mới bắt buộc `new`; chỉ chuyển chặng kế tiếp; lô `closed` khóa mọi PATCH/con; `POST /shipments/{id}/reopen` (admin + lý do + audit/event); API/UI ghi booking/quote (`quoteItems`, tự tính `quoteAmount`)/customs/invoice; từ chối field lạ; chặn con khi lô xoá mềm/closed.
- **Cut-off:** tách cờ `cfsDone`/`siDone`; `POST /shipments/{id}/cutoffs`; deadline dùng cờ riêng; sửa seed `cut-05`.
- **Phê duyệt 2 cấp:** lưu `requestedById` + `byId` từng quyết định; chặn tự duyệt; cấp 2 bắt buộc admin khác; chỉ requester/admin thu hồi; `expectedLevel` chống quyết định lệch cấp; seed thêm admin `manager` (dev/demo, mật khẩu `123456`) để duyệt 2 cấp; UI ẩn nút duyệt với người đã duyệt/người yêu cầu.
- **Idempotency tài chính/duyệt:** claim key nguyên tử (unique insert trước side effect), replay response gốc, 409 payload/user/path khác hoặc key đang xử lý; UI gửi `Idempotency-Key` theo intention và giữ khi retry; payment kiểm tra/tổng bằng `Decimal`, chặn thu vượt hoá đơn; UI/API gửi `expectedLevel`.
- **Outbox:** Codex claim/lease 300s/retry/failed theo action; Docker compose bật `OUTBOX_DISPATCH_SECONDS=30` mặc định (worker nền).
- **Storage ↔ metadata:** upload commit lỗi dọn object; delete object lỗi trả 502 giữ metadata, commit lỗi phục hồi object; Gmail intake commit document + link + outbox cùng transaction và dọn object nếu lỗi.
- **Nghiệm thu:** full lifecycle `new→closed` trên SQLite & PostgreSQL; test storage failure; test idempotency/overpay; test phê duyệt; E2E cập nhật policy.
- **Kiểm thử:** backend **191 passed** SQLite & PostgreSQL (29 migration, `alembic check` sạch); frontend typecheck/build PASS; E2E **107/107 ALL PASS**.
- **Còn ngoài phạm vi P1 (ghi nhận P2):** cột tiền DB vẫn `Float` (đã dùng `Decimal` cho kiểm tra/tổng, chuyển `Numeric` là thay đổi schema rộng), POD API/UI, job đối soát object mồ côi định kỳ, dọn cut-off orphan khi xoá cứng.

## Danh mục hãng tàu (30/12/2026)

- Seed thêm mã hãng tàu: `MSCU`, `ONEY`, `HLCU`, `EGLV`, `YMLU`, `HMMU` (tổng 13 nhà vận chuyển).
- `POST /carriers` thêm mã hãng tàu thủ công (chuẩn hóa uppercase, chặn trùng không phân biệt hoa thường, validate mã/tên, audit); UI trang Nhà vận chuyển có form thêm mã/tên/nhóm dịch vụ.
- Form thêm/sửa lô có field mã hãng tàu (datalist từ `/carriers`, vẫn cho nhập mã thủ công); tab Booking cũng có datalist. Test `test_carriers_manual.py`; tổng backend **191 passed** SQLite & PostgreSQL, E2E **107/107 ALL PASS**.

## Lô hàng: cảng, tuyến, FCL/LCL, dịch vụ, danh bạ, owner (30/12/2026)

- **Mảng vận hành:** giữ 3 mảng `ops-export`, `ops-import`, `ops-domestic` (nội địa là mảng riêng; nội địa trong lô XK/NK có thể xử lý như chặng/dịch vụ, không tạo lô trùng).
- **Danh mục cảng:** bảng `ports` + `GET /ports` (23 cảng/địa điểm VN & quốc tế), `POST /ports` admin thêm cảng; form lô chọn cảng cho điểm đi/điểm đến hoặc nhập tay địa chỉ; `route` tự sinh từ điểm đi → điểm đến.
- **Tách tuyến:** shipment có `origin`, `destination`, `originPortCode`, `destinationPortCode`; migration 18 `e9d521855a18` tách dữ liệu cũ từ `route`.
- **FCL/LCL:** `mode` chỉ FCL/LCL; FCL chọn dòng container (loại + số lượng: 20DC/40DC/40HC/45HC/20RF/40RF/20OT/40OT/20FR/40FR) và hiển thị `modeSummary` (vd `2×40HC + 1×20DC`); LCL dùng kiện/kg/CBM. Legacy `FCL 1×40'HC` được parse tương thích.
- **Dịch vụ / Incoterm:** dropdown `SERVICE_OPTIONS` (FCL, LCL, Trucking nội địa, Kho bãi/CFS, Hải quan, Door-to-door) và 11 Incoterms 2020 + `N/A`; backend validate, legacy service map.
- **Danh bạ:** form chọn liên hệ khách hàng để tự điền tên khách hàng; lưu `contactId`; vẫn nhập tay/sửa được.
- **Người phụ trách:** staff tự động là chính mình (readonly, backend P0 chặn owner khác); admin/quản lý chọn từ danh sách user active.
- **Test:** `tests/test_ports_containers_origin.py`; backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E **107/107 ALL PASS**.

## Mảng vận hành gọn + hồ sơ lô dạng cửa sổ lớn (30/12/2026)

- Nhãn mảng vận hành đổi thành chung chung: **Xuất khẩu**, **Nhập khẩu**, **Nội địa** (bỏ US/EU/CN/KR, Sea & Air, mô tả kho/3PL khỏi tên hiển thị). Migration 19 `c4a7e2b9d1f0` cập nhật dữ liệu DB cũ.
- Staff demo mặc định được giao cả `ops-export` + `ops-import` nên dropdown góc trên có **Xuất khẩu** và **Nhập khẩu**; admin vẫn thấy cả 3 mảng; domestic chỉ admin hoặc user được giao mới thấy.
- Click một dòng lô (vd SHP-267061) mở **modal lớn** `#shipDetailCard` với 8 tab: Tổng quan, Booking, Báo giá, Hải quan, Hoá đơn & thanh toán, Công việc & Duyệt, Tài liệu, Lịch sử; chỉ nội dung modal cuộn, khóa cuộn danh sách phía sau, Esc/click nền/Đóng để thoát.
- Test: backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E **107/107 ALL PASS**.

## Fix hiển thị báo giá (30/12/2026)

- Tổng quan/ tab Báo giá dùng `formatVnd` thay `formatMoneyM`: `23.920.000 ₫` (không còn hiển thị nhầm `23.920 Tỷ` do helper định dạng theo đơn vị triệu).
- Dịch trạng thái báo giá: draft → Nháp, sent → Đã gửi khách, accepted → Đã chấp nhận, rejected → Từ chối; dropdown sửa báo giá cũng hiện tiếng Việt.

## Cải thiện trình sửa báo giá (30/12/2026)

- Trình sửa báo giá dạng bảng có header cột (Hạng mục phí / Số lượng / Đơn vị / Đơn giá VNĐ / Thành tiền), nút **Xoá** rõ ràng, nút **+ Thêm dòng phí**, tổng báo giá tự tính, responsive mobile.
- Ô số lượng/đơn giá nhập theo định dạng Việt Nam: phân cách nghìn bằng `.`, số lẻ bằng `,` (vd `46.000.000`, `12,5`); tự format khi blur; read-only table và tổng tiền hiển thị `formatVnd` (tối đa 2 số lẻ).
- E2E **107/107 ALL PASS**; frontend typecheck/build PASS.

## Sửa theo review POD / Container / Claims — nhóm Must (31/12/2026)

- **Claims:** thêm `shipment_id` FK (migration 20 `466fbc61be3e`), `version`, `updated_at/by`; seed backfill claim gắn lô; list/create/update scoped theo lô; API `POST /claims`; trạng thái `open → in_progress → closed` (closed terminal), bắt buộc lý do khi đóng, `expectedVersion`, audit before/after/reason, retry cùng trạng thái idempotent; chặn sửa claim khi lô xoá mềm; UI tạo claim từ lô, nhận xử lý/đóng kèm lý do.
- **POD:** thêm `shipment_documents.category` (migration 21 `d3ee434e5364`), upload chọn loại chứng từ (POD/Invoice/B/L...); workflow `lwf-pod-vision` chỉ đếm **POD hợp lệ (category pod + OCR thật, không mock)**; chuyển `transit → delivered` bắt buộc có POD hợp lệ, admin có thể override bằng `podExceptionReason` và audit.
- **Workflow/ingest:** chạy tay bắt buộc `shipmentId` trong scope; workflow tắt chỉ admin chạy; workflow context dùng lô truyền vào (không tự chọn lô đầu tiên); action tạo task bị chặn khi lô `closed`/xoá mềm (cả chạy tay lẫn outbox); upload worker/Gmail/Outlook kiểm tra lại lô đóng; UI Workflows có chọn lô chạy thử.
- **Notifications:** thêm `notifications.shipment_id` (migration 22 `9126c86ffcda`), workflow/approval notification gắn lô; GET + SSE lọc theo scope lô (staff ngoài scope không nhận).
- **Backup:** thêm bảng `ports`, flush theo từng bảng khi restore để FK claims/shipments hợp lệ trên PostgreSQL.
- **Kiểm thử:** test mới `test_claims_p1.py`, `test_pod_notifications_scope.py`; full backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E **107/107 ALL PASS**.
- **Còn lại nhóm Should/Nice (P2):** POD required fields theo loại chứng từ + Vision thật scoped; OCR quality gate chạy lại khi OCR lại; rate quote theo container/hiệu lực; claim audit scope; tracking production không auto-fallback demo, quota, UI stale result, ATD/date, check digit ISO 6346.

## Sửa nhóm Should/Nice theo review POD/Container/Claims (31/12/2026)

- **Tracking:** production thiếu `TRAQO_API_KEY` hoặc bật sandbox trả 503 (không tự fallback dữ liệu demo); kiểm tra check digit ISO 6346 (không chỉ regex); rate limit theo user 60/phút; cache tối đa 500 entry, xoá entry hết hạn/cũ; `atd` không lấy `date` thay thế — thêm cột ngày dự kiến riêng; UI không điền sẵn số container demo, xoá kết quả cũ khi tra mới lỗi.
- **OCR/POD:** provider `mock/simulated` luôn bị quality gate đánh dấu low; required fields theo loại chứng từ (invoice: Số hoá đơn; packing list: Số kiện; POD: cần ≥2/3 số container/người nhận/ngày giao hàng); OCR lại queue lại workflow quality gate; delivered cần POD đủ trường (hoặc admin exception).
- **Rate quote:** chọn rate card còn hiệu lực theo quý/ngày; FCL tính theo từng dòng container (loại × số lượng), LCL tính theo CBM; chỉ lưu báo giá nháp khi lô chưa có báo giá chính thức (không ghi đè accepted/sent).
- **Claim audit:** staff đọc được audit `entity_type=claim` của claim thuộc lô trong scope.
- **Kiểm thử:** thêm `test_rate_quote_audit_scope.py`, bổ sung test tracking; full backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build; E2E **107/107 ALL PASS**.
- **Còn lại (P2, ngoài phạm vi đợt này):** Vision feeds vẫn dữ liệu mẫu chưa gắn lô; POD e-POD ký số/chứng cứ đầy đủ; tracking quota toàn hệ thống/cache phân tán.

## Hoàn tất P2 còn lại: Vision scoped, e-POD, tracking quota/cache phân tán (31/12/2026)

- **Vision feeds gắn lô + scope:** thêm `vision_feeds.shipment_id` FK (migration 23 `210c691f0444`), backfill seed (VIS-03 → SHP-261204); `GET /vision-feeds` lọc theo scope lô cho staff (admin thấy cả feed demo chưa gắn lô); `POST /vision-feeds` tạo kiểm tra gắn lô (scope-check + audit); UI Vision có form tạo kiểm tra gắn lô, hiển thị mã lô trên card.
- **e-POD đầy đủ:** `shipment_documents` thêm `pod_verified`, `pod_verified_by/at`, `pod_signed_by/at`, `pod_signature_hash`; API `POST /shipments/{id}/documents/{docId}/verify-pod` kiểm tra category POD + ≥2/3 trường OCR, lưu người ký/ngày ký + mã băm SHA-256 chứng cứ, audit, chặn verify lại; chuyển `transit → delivered` bắt buộc POD đã xác minh (hoặc admin exception); UI nút **Xác minh POD** + badge.
- **Tracking toàn hệ thống + cache phân tán:** thêm `TRAQO_GLOBAL_RATE_PER_MINUTE` (global quota) + `TRAQO_CACHE_PREFIX`; rate limit user + global dùng Redis nếu có `REDIS_URL` (fallback in-memory); cache tra cứu dùng Redis phân tán khi cấu hình (fallback memory, giới hạn 500 entry).
- **Kiểm thử:** thêm `test_epod_vision_scope.py`, test global rate limit tracking; full backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build; E2E **107/107 ALL PASS**.

## Bảo mật repo public (31/12/2026)

- Thêm [SECURITY.md](SECURITY.md): chính sách secret, cấu hình production bắt buộc, checklist GitHub public (secret scanning/push protection, Dependabot, CodeQL, branch protection, 2FA, private vulnerability reporting).
- Thêm `scripts/check_secrets.py` quét tracked files & lịch sử Git (giá trị được ẩn); `.github/dependabot.yml`; `.gitignore` bổ sung `out/`, `scripts/outlook_signup.py`, `*.pem/key/p12`, service account, `.env.*` (vẫn giữ các `.env.example`). Workflow security.yml chưa push được do token GitHub thiếu `workflow` scope — xem mẫu trong `SECURITY.md`.
- Production: `APP_ENV=production` bắt buộc OIDC + `SEED_SAMPLE_DATA=false` + `CORS_ORIGINS` HTTPS thật (không `*`/localhost/http); **tắt `/docs`, `/redoc`, `/openapi.json`** trừ khi `ENABLE_API_DOCS=true`; dev/docs vẫn bật ở development.
- Kết quả quét: không phát hiện secret thật trong tracked files & lịch sử Git (chỉ còn placeholder/demo trong test/docs).
- **Cần bạn làm trên GitHub:** bật Secret scanning + Push protection, Dependabot alerts/security updates, CodeQL/Code scanning, branch protection cho `main`, bật 2FA, kiểm tra collaborators/deploy keys/PAT, và rotate bất kỳ secret thật nào từng bị dán ra ngoài (nếu có).

## P2/P3 backlog batch 1 (31/12/2026)

- Real-date validation (shipment ETD/ETA, task due, payment date, Debit Note date), ETA ≥ ETD, reject PATCH null on shipment.
- Debit Note `audit_history` snapshots + re-audit when items/vendor/shipment/code/submittedDate changes after audit; row lock.
- Cut-off scan uses `cfs_done`/`si_done` and `withinDays` window.
- Tests: `test_p2_backlog.py`; full backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch).

## Route document suggestions (31/12/2026)

- API + UI gợi ý chứng từ theo tuyến trong tab Tài liệu của lô; tự đề xuất CO Form E (ACFTA) cho tuyến Trung Quốc ↔ ASEAN, CO Form D (ATIGA) cho ASEAN ↔ ASEAN; base docs invoice/packing/BL/customs/insurance.
- `tests/test_route_docs.py`; full backend **191 passed** SQLite & PostgreSQL; E2E 107/107.

## Quote engine P0 — đợt 1 (01/01/2027)

- Thêm migration 25: `quotes`, `quote_lines`, `quote_versions`, `fx_rates`; API CRUD + duplicate/send/versions/fx/route suggestions; RBAC theo sales/creator/shipment.
- Frontend `/quotes`, `/quotes/:id` workbench: header, charge 3 chặng, discount/VAT, FX, preview A4/print, warnings, versions; mở từ tab Báo giá của lô.
- Backend **191 passed** SQLite/PostgreSQL (29 migration); frontend typecheck/build PASS; E2E 107/107.
- Còn lại P0: mock parity, component tách đầy đủ, email Gmail, nhắc hết hạn, Zod/E2E quote, i18n đầy đủ.

## Quote engine P0 — đợt 2 (01/01/2027)

- Workflow `lwf-quote-expiring` + `scan_quote_expiring` (scheduler), email báo giá qua Gmail/Outlook connector, auto remarks + nút tạo lại, Zod validate form.
- Backend **191 passed** SQLite/PostgreSQL; frontend typecheck/build PASS; E2E 107/107.

## Quote engine P0 — đợt 3 (01/01/2027)

- Thêm `usePriceLibrary` + thêm phí từ thư viện rate card; component `QuoteIncotermMatrix`; E2E smoke quote (API → list → detail/preview → C/O Form D).

## Quote engine P0 — đợt 4 (01/01/2027)

- Mock API parity cơ bản cho quote/fx (list/create/update/delete/duplicate/send/versions/document-suggestions); typecheck/build PASS.

## Quote engine P0 — đợt 5 (01/01/2027)

- Tách đầy đủ component quote; charge table subtotal/tỷ trọng/undo/price library; FX quy đổi; ẩn quote với staff; i18n; E2E form interaction add line/incoterm/save/reload.
- Frontend typecheck/build PASS; E2E ALL PASS; backend 191 passed.

## P1 — HS/rule engine/landed tax/AI tools đợt 1 (01/01/2027)

- API HS tax profile, landed tax, compliance check, extract invoice text; `/tools` UI; test `test_customs_p1.py`.
- Backend **191 passed** SQLite/PostgreSQL; frontend typecheck/build PASS; E2E ALL PASS.

## P1 — Public site/form/leads đợt 2 (01/01/2027)

- Migration 26 quote_requests; API public lead + honeypot + admin notification; `/site`, `/quote-request` (RHF/Zod), `/leads`; E2E public form.
- Backend **191 passed** SQLite/PostgreSQL; frontend typecheck/build PASS; E2E ALL PASS.

## P1 — Sales tools đợt 3 (01/01/2027)

- `/ai/parse-inquiry` local parser; InquiryPasteCard + LoadCalculatorCard; QuoteCompareDialog + QuoteFollowupBoard.
- Backend **191 passed** SQLite/PostgreSQL; frontend typecheck/build PASS; E2E ALL PASS.

## P1 — Workflow contract UI đợt 4 (01/01/2027)

- Migration 27 workflow contract metadata; risk/skill/subagent/schema UI; `/workflows/history` filters/export/report/delete; API delete run.
- Backend **191 passed** SQLite/PostgreSQL; frontend typecheck/build PASS; E2E ALL PASS.

## P1 — Customer portal/public token đợt 5 (01/01/2027)

- Migration 28 public_links; `POST /public-links`, `GET /public/portal/{token}`, `/portal/:token` UI; share buttons; E2E public portal.
- Backend **191 passed** SQLite/PostgreSQL; frontend typecheck/build PASS; E2E ALL PASS.

## P1 — OCR approval/map vào lô đợt 6 (01/01/2027)

- Migration 29 OCR approval fields; `approve-ocr` API maps invoiceNo/amount/hsCode/grossKg/cbm/cargo; UI button + badge; tests 189; typecheck/build/E2E PASS.

## P1 — SEO pre-render đợt 7 (02/01/2027)

- Build script SSR/prerender `/site`, `/quote-request`; meta title/description/canonical/OG/Twitter/hreflang; robots.txt + sitemap.xml; Nginx routes riêng; hỗ trợ `?lang=vi|en`.
- `npm run build` PASS. Production cần đặt `VITE_SITE_URL` là domain thật trước khi build.

## P1 — HS import + rule engine nâng cao đợt 8 (02/01/2027)

- C/O eligibility rules (D/E/RCEP + origin criteria), AD/safeguard rates & trade-remedy warnings, `/customs/co-eligibility`, admin `/hs-codes/import` CSV/TSV/JSON/XLSX.
- Backend **191 passed** SQLite/PostgreSQL; frontend typecheck/build PASS.

## P1 — OCR RHF edit + HS import UI đợt 9 (02/01/2027)

- OcrApproveModal RHF/Zod sửa từng trường OCR; ToolsPage admin import HS ECUS; frontend build PASS (backend 191 passed).

## ECUS full HS dataset (02/01/2027)

- Đã tải file ECUS 2026 và import local: ~11.882 mã HS (file Excel 31 MB + JSON generated được gitignore); adapter đọc sheet BT2026 (MFN/VAT/ACFTA/ATIGA/RCEP/TTĐB/policy).
- Test isolated khỏi dataset local; backend **191 passed** SQLite/PostgreSQL. Cách tải/import lại xem `docs/VIEC-CON-TON.md`.

## ECUS reconciliation (02/01/2027)

- Workbook BT2026 ↔ JSON: 11.871 mã, 0 missing/extra, 0 tax mismatch (MFN/VAT/ACFTA/ATIGA/RCEP/TTĐB).
- Copied to local Docker API `/app/knowledge` (22 MB JSON + 31 MB xlsx); API `/hs-codes` = 11.882 entries; tax lookup verified.
