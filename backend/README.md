# TunForwarder — Backend API (FastAPI + SQLAlchemy 2 + PostgreSQL)

Backend cho MVP nội bộ TunForwarder: REST API cho 8 màn của frontend (`../frontend/`), seed dữ liệu mẫu, auth dev/OIDC và RBAC.

## Stack

- **FastAPI** + **SQLAlchemy 2.0** (ORM) + **Pydantic v2** (validate/alias camelCase)
- **PostgreSQL** (`psycopg` v3) cho production; **SQLite** cho chạy local/test nhanh (cùng models)
- **Auth**: `dev` (Bearer `dev-admin` / `dev-staff`) hoặc `oidc` (xác minh JWT bằng JWKS, hỗ trợ Keycloak)
- **PyJWT**, **httpx**, **uvicorn**, **pytest**

## Chạy nhanh (local, SQLite)

> Cài đặt trên Windows / macOS / Linux (kể cả OCR Tesseract/poppler, PostgreSQL, Docker): xem **[docs/INSTALL.md](../docs/INSTALL.md)**.

```bash
cd backend
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements.txt   # requirements.txt đã gồm alembic cho `alembic upgrade head`
AUTH_MODE=dev .venv/bin/python -m uvicorn app.main:app --reload --port 8000
# API docs: http://127.0.0.1:8000/docs
```

Lần đầu chạy, app tự tạo bảng (`Base.metadata.create_all`) và nạp seed từ `seed_data.json` nếu DB trống.
Đặt `DATABASE_URL=sqlite:///./logiai.db` (mặc định trong `app/config.py`).

## PostgreSQL

```bash
createdb logiai
DATABASE_URL=postgresql+psycopg://logiai:logiai@localhost:5432/logiai \
AUTH_MODE=dev .venv/bin/python -m uvicorn app.main:app --port 8000
```

Hoặc dùng stack Docker ở thư mục gốc repo:

```bash
docker compose up --build
# web  http://localhost:8080 (nginx + React, proxy /api → api:8000)
# api  http://localhost:8000/docs
# db   postgres:16-alpine (volume pgdata)
```

**Đã kiểm chứng PostgreSQL thật (26/12/2026):** môi trường phát triển không có Docker daemon/PostgreSQL server nên dùng **embedded PostgreSQL 16.2 qua `pgserver`** (`scripts/with_pg.py`):
- pytest full suite trên PostgreSQL: **191 passed** (dialect `postgresql`, schema tạo bằng Alembic 11 migration, `alembic check` sạch — gồm OIDC, hardening/outbox/idempotency, backup, parity, đăng nhập dev, Traqo tracking, quản lý người dùng, OCR Tesseract, mã HS, RAG hybrid, workflow engine/scheduler/events, realtime/SSE & Gmail hardened); SQLite vẫn **191 passed**.
- Backend + frontend E2E trên PostgreSQL: **ALL PASS (99/99)**, `/health` → `{"database":"postgresql"}`, gồm **trang đăng nhập /login**, **theo dõi container Traqo**, **trang quản lý người dùng `/users`** (tạo/cấp quyền/khoá/xoá + RBAC), phân trang server, 8 tab hồ sơ lô, upload/download/xoá tài liệu + OCR Tesseract local (fallback mô phỏng), duyệt 2 cấp + thông báo, thanh toán, lịch sử, thùng rác/khôi phục (RBAC), Debit Note/rate card CRUD, CSV danh bạ, focus trap modal, điều hướng bảng bằng bàn phím.
- `docker compose config -q` hợp lệ; **`docker compose up --build` chưa chạy được tại đây** vì không có Docker daemon/không sudo (`unix:///var/run/docker.sock: no such file or directory`) — cần máy có Docker để nghiệm thu cuối.

### Test với PostgreSQL thật không cần cài PostgreSQL/Docker (embedded pgserver)

```bash
cd backend
uv pip install --python .venv/bin/python -r requirements-dev.txt   # có pgserver

# chạy pytest trên PostgreSQL (cluster tạm .pgdata, DB logiai, mỗi lần --fresh là DB mới):
.venv/bin/python scripts/with_pg.py --fresh -- .venv/bin/python -m pytest -q

# chạy backend thật trên PostgreSQL embedded (giữ foreground → Ctrl+C dừng cả PG):
.venv/bin/python scripts/with_pg.py --fresh -- .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# chạy bất kỳ lệnh nào với DATABASE_URL đã trỏ PostgreSQL:
.venv/bin/python scripts/with_pg.py --fresh -- bash -c 'echo $DATABASE_URL'
```

`with_pg.py` tạo cluster PostgreSQL tạm ở `backend/.pgdata` (đã gitignore), tạo database `logiai`, set `DATABASE_URL=postgresql+psycopg://...` rồi chạy lệnh; sau khi lệnh xong sẽ dừng PostgreSQL.

## Migrations (Alembic)

Schema do **Alembic** quản lý (11 bảng; migration đầu `b069103d5456_initial_schema`).

```bash
cd backend
.venv/bin/alembic upgrade head          # tạo/cập nhật schema
.venv/bin/alembic check                 # kiểm tra DB khớp metadata ORM (không drift)
.venv/bin/alembic downgrade base        # rollback toàn bộ (chỉ dùng dev)
.venv/bin/alembic revision --autogenerate -m "mo ta thay doi"   # sau khi sửa models → xem lại file rồi upgrade
```

- **`AUTO_CREATE_TABLES`**: bỏ trống → SQLite `true` (dev/test tiện, `create_all`), PostgreSQL `false` (bắt buộc migrate).
  Đặt `AUTO_CREATE_TABLES=false` cho production. Nếu PostgreSQL chưa có bảng và tắt auto-create, API dừng với lỗi rõ: “Database chưa có schema. Hãy chạy `alembic upgrade head`…”.
- **Docker:** `backend/entrypoint.sh` chạy `alembic upgrade head` rồi mới `exec uvicorn`; `Dockerfile` copy `alembic.ini`, `alembic/`, `entrypoint.sh`; `docker-compose.yml` đặt `AUTO_CREATE_TABLES=false` cho service `api`.
- **Đã kiểm chứng (28/12/2026 sau merge Codex review):** SQLite & PostgreSQL (embedded pgserver): `upgrade head` → `alembic check` → pytest **191 passed**; (10 migration: `b069103d5456_initial_schema` + `af4fb5b6ccbb_shipment_tabs_…` + `2092a8181de2_soft_delete_shipments_and_contacts` + `ab0407f55c0a_rate_cards_notifications_approval_` + `34afaf0031b3_users_table_for_admin_user_management` + `2d976952cefc_document_ocr_provider` + `030e75729e31_workflow_engine_and_runs` + `362823eb3ad6_gmail_email_intake` + `de6984919532_workflow_run_ordering`); pytest **191 passed** trên cả SQLite & PostgreSQL; backend start qua `entrypoint.sh` trên PostgreSQL + frontend E2E → **ALL PASS (99/99)**.
- **Bổ sung 28/12/2026:** migration thứ 10 `9c4f2a7b1d3e_hardening_outbox_idempotency` tạo bảng `workflow_event_outbox` + `idempotency_keys`; migration thứ 11 `449b1ec0e533_email_intake_provider` thêm cột `email_intake.provider` (gmail/outlook); đã kiểm `alembic upgrade head` → `alembic check` → `downgrade base` trên SQLite qua `tests/test_migrations.py`; sau merge Codex review round 2: pytest **191 passed** trên cả SQLite & PostgreSQL (host có Tesseract; thiếu Tesseract thì các test OCR thật tự skip).

## RAG nâng cao, ingest ECUS & production hardening (28/12/2026)

- **RAG hybrid BM25 + vector:** `app/rag.py` tính embedding offline bằng feature hashing (token + char 4-gram + bigram, L2-normalized, mặc định 256 chiều) hoặc gọi endpoint OpenAI-compatible `/embeddings` khi đặt `RAG_EMBEDDING_PROVIDER=openai` + `RAG_EMBEDDING_BASE_URL` + `RAG_EMBEDDING_MODEL` (thiếu cấu hình → fallback hash). Điểm xếp hạng = `(1-w)*BM25 chuẩn hoá + w*cosine` (`RAG_EMBEDDING_WEIGHT`, mặc định 0.35); vector index **in-memory cosine** (chưa phải vector DB/pgvector; reindex khi khởi động/`POST /knowledge/reindex`). `GET /knowledge/stats` trả thêm `retrieval: hybrid-bm25-vector`, `embeddingProvider`, `embeddingDim`, `vectorIndex`.
- **Ingest ECUS:** `POST /knowledge/ingest-ecus` (admin, multipart `file`) nhận `.csv/.tsv/.json/.xlsx`; chuẩn hoá mã HS + mô tả/chính sách/chứng từ, gộp đè lên danh mục mẫu và lưu vào `RAG_ECUS_FILE` (mặc định `backend/knowledge/ecus_hs.json`, đã gitignore); tự `reset_index()` RAG. Lỗi dữ liệu → 400, quá `MAX_UPLOAD_MB` → 413, staff → 403. CLI: `python scripts/ingest_ecus.py <file> [--out <json>]`. Danh mục gốc 12 mã curated vẫn giữ nguyên; dữ liệu ECUS nhập thêm cần đối chiếu biểu thuế hiện hành.
- **Outbox sự kiện workflow:** bảng `workflow_event_outbox` ghi cùng transaction nghiệp vụ rồi dispatch sau commit cho các sự kiện `shipment.eta_changed`, `shipment.stage_changed`, `payment.recorded`, `approval.decided`, `document.uploaded` (upload web + Gmail intake), `debit_note.reconciled`. Dispatch đồng bộ sau request, lúc startup và tùy chọn chạy nền `OUTBOX_DISPATCH_SECONDS` (0 = tắt; tối thiểu 5s), `OUTBOX_BATCH_SIZE=100`, retry tới `OUTBOX_MAX_ATTEMPTS=5`; event kẹt `processing` do restart được trả lại hàng đợi lúc startup. Lỗi workflow không làm lỗi API; run vẫn được lưu.
- **Idempotency-Key:** header `Idempotency-Key` (tối đa 120 ký tự) cho `POST /shipments/{id}/payments` và `PATCH /shipments/{id}/approvals/{approvalId}`; lưu response vào bảng `idempotency_keys`, retry cùng key + cùng user/path/payload trả lại đúng response (không nhân đôi giao dịch); dùng lại key cho user/path/payload khác → 409. Chưa có TTL/dọn key cũ tự động.
- **Redis pub/sub cho SSE:** đặt `REDIS_URL` + `REDIS_NOTIFICATIONS_CHANNEL` để `NotificationBroker` publish envelope `{origin, payload}` lên Redis và nghe từ instance khác, bỏ qua message của chính mình; không đặt → in-memory như cũ. Package `redis>=5.0` có trong `requirements.txt`; **chưa test với Redis server thật**, chỉ fallback in-memory được test.
- **Backup & monitoring:** `POST /admin/backup` (admin) tạo backup timestamp `backup-YYYYmmdd-HHMMSS` (toàn bộ 22 bảng JSON + storage local) và dọn theo `BACKUP_RETAIN`; tùy chọn scheduler `BACKUP_INTERVAL_SECONDS` (0 = tắt; tối thiểu 60s), `BACKUP_DIR=./backups`. `GET /ready` kiểm tra DB + đếm outbox pending/failed; `GET /metrics` trả Prometheus text (`tunforwarder_up`, `tunforwarder_uptime_seconds`, `tunforwarder_shipments_total`, `tunforwarder_notifications_unread`, `tunforwarder_outbox_events{status}`, `tunforwarder_workflow_runs{status}`, `tunforwarder_info`). Backup là JSON logic, không thay thế `pg_dump`/PITR; `/metrics` chưa yêu cầu auth (cân nhắc chặn ở reverse proxy); chưa có alerting.


## Lưu trữ tài liệu (local / S3-MinIO)

- **local (mặc định):** `STORAGE_BACKEND=local`, `STORAGE_DIR=./storage`; tệp lưu theo key `shipments/<ship>/<doc>-<tên>`. Tải qua `GET /shipments/{id}/documents/{docId}/download` (Bearer token).
- **s3/MinIO:** `STORAGE_BACKEND=s3`, `S3_ENDPOINT_URL` (vd `http://localhost:9000`), `S3_BUCKET=logiai`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION`; `S3_AUTO_CREATE_BUCKET=true` tự tạo bucket. `DocumentOut.presignedUrl` có URL tải trực tiếp (hết hạn 300s) khi dùng S3.
- **Giới hạn upload:** `MAX_UPLOAD_MB` (mặc định 10). Backend đọc tối đa `limit+1` byte để chặn sớm → 413.
- **Docker:** `docker compose up --build` dùng local storage (volume `apidata`). Muốn MinIO: `STORAGE_BACKEND=s3 S3_ENDPOINT_URL=http://minio:9000 S3_ACCESS_KEY=minioadmin S3_SECRET_KEY=minioadmin docker compose --profile s3 up --build` (service `minio`, console `:9001`).
- **Đã kiểm chứng:** backend **local** (pytest + E2E: upload multipart → download bytes + `Content-Disposition` → xoá). Đường **S3/MinIO chưa test thực tế** trong môi trường này (không Docker/MinIO) — cần chạy thử ở máy có Docker.
- Mock API (`frontend`, `VITE_USE_MOCK=true`) lưu metadata tài liệu trong bộ nhớ; tải xuống trả blob mô phỏng.


## Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./logiai.db` | Chuỗi kết nối SQLAlchemy (Postgres: `postgresql+psycopg://user:pass@host:5432/db`) |
| `APP_ENV` | `development` | `development` / `test` / `production`; production bắt buộc OIDC + không seed demo |
| `SEED_SAMPLE_DATA` | bỏ trống | Bỏ trống = bật ở dev/test, tắt ở production; `true` bị cấm ở production |
| `AUTH_MODE` | `dev` | `dev` (chỉ local/test) hoặc `oidc` (bắt buộc ở production) |
| `OIDC_ISSUER` | — | Issuer URL (dùng để lấy `/.well-known/openid-configuration`) |
| `OIDC_AUDIENCE` | — | Audience của access token (nếu bật kiểm tra `aud`) |
| `OIDC_JWKS_URL` | — | Ghi đè URL JWKS (bỏ trống → lấy từ discovery) |
| `OIDC_ROLE_CLAIM` | `roles` | Claim chứa vai trò (hỗ trợ thêm `realm_access.roles` của Keycloak) |
| `OIDC_ADMIN_ROLES` | `admin,administrator,tunforwarder-admin,logistics-admin` | Các role được map thành `admin` |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Danh sách origin cách nhau dấu phẩy |
| `AUTO_CREATE_TABLES` | bỏ trống | Bỏ trống: SQLite `true`, PostgreSQL `false`. `true` = `create_all` khi startup (dev/test); `false` = bắt buộc `alembic upgrade head` |
| `STORAGE_BACKEND` | `local` | `local` hoặc `s3` (S3/MinIO) |
| `STORAGE_DIR` | `./storage` | Thư mục lưu tệp khi backend local |
| `S3_ENDPOINT_URL` | — | URL S3/MinIO (vd `http://minio:9000`), để trống với AWS S3 |
| `S3_BUCKET` / `S3_REGION` | `logiai` / `us-east-1` | Bucket & region |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | — | Credentials S3/MinIO |
| `S3_AUTO_CREATE_BUCKET` | `true` | Tự tạo bucket nếu chưa có |
| `MAX_UPLOAD_MB` | `10` | Giới hạn dung lượng tệp tải lên |
| `RATE_LIMIT_PER_MINUTE` | `300` | Rate limit request/phút theo IP (cửa sổ 60s, trong bộ nhớ) |
| `RATE_LIMIT_UPLOAD_PER_MINUTE` | `30` | Rate limit riêng cho upload tài liệu/phút/IP |
| `RATE_LIMIT_LOGIN_PER_MINUTE` | `10` | Rate limit riêng cho `POST /auth/login` (chống dò mật khẩu) |
| `DEV_ADMIN_PASSWORD` / `DEV_USER_PASSWORD` | `123456` / `123456` | Mật khẩu tài khoản demo chế độ dev: `admin` (Quản trị) & `user` (Nhân viên, alias `staff`) |
| `TRAQO_API_KEY` | rỗng | Key Traqo Ocean (gói Free). Có key → gọi live; rỗng → gọi sandbox không cần key |
| `TRAQO_BASE_URL` | `https://traqocontainer.com/api/v1` | Base URL Traqo API |
| `TRAQO_USE_SANDBOX` | `false` | `true` → buộc dùng sandbox dù có key |
| `TRAQO_TIMEOUT_SECONDS` | `15` | Timeout gọi Traqo (giây) |
| `TRAQO_CACHE_TTL_SECONDS` | `600` | TTL cache trong bộ nhớ cho kết quả tracking (giây) |
| `OCR_PROVIDER` | `tesseract` | `tesseract` (local thật, fallback mock khi thiếu) hoặc `mock` |
| `OCR_TESSERACT_CMD` | `tesseract` | Đường dẫn/tên binary tesseract |
| `OCR_LANGS` | `vie+eng` | Ngôn ngữ Tesseract (thiếu bớt → dùng ngôn ngữ có sẵn + ghi chú) |
| `OCR_TESSDATA_DIR` | rỗng | Thư mục `*.traineddata`; rỗng → tự dùng `backend/tessdata/` nếu có, không thì tessdata hệ thống |
| `OCR_PSM` | `3` | Page segmentation mode của Tesseract |
| `OCR_PDF_MAX_PAGES` / `OCR_PDF_DPI` | `3` / `200` | Giới hạn trang & DPI khi render PDF scan |
| `OCR_TIMEOUT_SECONDS` | `30` | Timeout mỗi lần gọi Tesseract/pdftotext/pdftoppm |
| `RAG_LLM_BASE_URL` | rỗng | (Tuỳ chọn) endpoint OpenAI-compatible, vd `http://localhost:11434/v1` (Ollama). Rỗng → trả lời trích xuất |
| `RAG_LLM_API_KEY` | rỗng | Bearer token cho LLM (nếu cần) |
| `RAG_LLM_MODEL` | rỗng | Tên model LLM, vd `qwen2.5:3b` |
| `RAG_LLM_TIMEOUT_SECONDS` | `20` | Timeout gọi LLM |
| `RAG_EMBEDDING_PROVIDER` | `hash` | `hash` (offline feature hashing) hoặc `openai` (cần base URL + model; thiếu → fallback hash) |
| `RAG_EMBEDDING_DIM` | `256` | Số chiều embedding hash (16–2048) |
| `RAG_EMBEDDING_WEIGHT` | `0.35` | Trọng số cosine trong điểm hybrid BM25+vector |
| `RAG_EMBEDDING_BASE_URL` / `RAG_EMBEDDING_API_KEY` / `RAG_EMBEDDING_MODEL` | rỗng | Endpoint/model/API key OpenAI-compatible `/embeddings` (vd Ollama) |
| `RAG_EMBEDDING_TIMEOUT_SECONDS` | `20` | Timeout gọi embedding API |
| `RAG_ECUS_FILE` | rỗng | File JSON danh mục ECUS nhập thêm; rỗng → `backend/knowledge/ecus_hs.json` |
| `GMAIL_ADDRESS` | rỗng | Địa chỉ Gmail dùng gửi/nhận (vd `docs@...`) — cần cùng App Password hoặc bộ OAuth2 |
| `GMAIL_APP_PASSWORD` | rỗng | App Password 16 ký tự (bật 2FA Gmail); bỏ khoảng trắng khi nhập cũng được |
| `GMAIL_OAUTH_CLIENT_ID` / `GMAIL_OAUTH_CLIENT_SECRET` / `GMAIL_OAUTH_REFRESH_TOKEN` | rỗng | Bộ OAuth2 XOAUTH2 (Google Cloud + scope `https://mail.google.com/`); thay cho App Password |
| `GMAIL_IMAP_HOST` / `GMAIL_IMAP_PORT` | `imap.gmail.com` / `993` | IMAP SSL |
| `GMAIL_SMTP_HOST` / `GMAIL_SMTP_PORT` | `smtp.gmail.com` / `465` | SMTP SSL |
| `GMAIL_INTAKE_FOLDER` | `INBOX` | Thư mục/label IMAP quét email UNSEEN |
| `GMAIL_POLL_SECONDS` | `0` | `0` tắt poll; `>0` tự quét nền mỗi N giây (tối thiểu 10) |
| `GMAIL_MAX_MESSAGES` | `10` | Số email UNSEEN tối đa mỗi lần quét |
| `GMAIL_DEFAULT_SHIPMENT` | rỗng | Lô nhận email không có mã SHP/IMP |
| `GMAIL_OPS_EMAIL` | rỗng | Email nhận cảnh báo từ workflow action `send_email` |
| `GMAIL_TIMEOUT_SECONDS` | `20` | Timeout kết nối IMAP/SMTP/OAuth |
| `WORKFLOW_SCHEDULER_SECONDS` | `0` | `0` tắt scheduler; `>0` chạy nền mỗi N giây (tối thiểu 30), in-process single-worker |
| `WORKFLOW_SCHEDULER_IDS` | `lwf-demdet` | Danh sách ID workflow chạy định kỳ, cách nhau dấu phẩy; chỉ chạy workflow đang bật |
| `OUTBOX_DISPATCH_SECONDS` | `0` | `0` = dispatch sau request + startup; `>0` chạy nền mỗi N giây (tối thiểu 5) |
| `OUTBOX_BATCH_SIZE` | `100` | Số event outbox tối đa mỗi lượt dispatch |
| `OUTBOX_MAX_ATTEMPTS` | `5` | Số lần thử tối đa trước khi event chuyển `failed` |
| `REDIS_URL` | rỗng | URL Redis pub/sub cho SSE multi-worker; rỗng → in-memory broker |
| `REDIS_NOTIFICATIONS_CHANNEL` | `tunforwarder:notifications` | Kênh Redis pub/sub thông báo |
| `BACKUP_DIR` | `./backups` | Thư mục lưu backup JSON + storage |
| `BACKUP_INTERVAL_SECONDS` | `0` | `0` tắt backup nền; `>0` chạy nền mỗi N giây (tối thiểu 60) |
| `BACKUP_RETAIN` | `10` | Số bản backup gần nhất được giữ lại |

## Auth & phân quyền

- **Dev mode:** `Authorization: Bearer dev-admin` (Trần Minh Quân — Quản trị) hoặc `Bearer dev-staff` (Nguyễn Thu Hà — Nhân viên). Mọi endpoint (trừ `/health`) yêu cầu token.
- **Dev mode (mặc định):** tài khoản lưu bảng `users` (mật khẩu băm **PBKDF2-HMAC-SHA256**), seed/migration tạo sẵn **`admin`/`123456`** (Quản trị) và **`user`/`123456`** (Nhân viên; alias `staff`, không phân biệt hoa/thường; email `admin@tunforwarder.dev`/`user@tunforwarder.dev` hoặc `quan.tran@…`/`ha.nguyen@…`). `/auth/login` tra DB, trả token **`dev-{user.id}`**; alias cũ `dev-admin`/`dev-staff` vẫn được `get_current_user` chấp nhận (map username `admin`/`user`). Admin tạo/sửa/khoá/xoá user qua `/users` (trang `/users` trên UI) — quyền thay đổi/khoá có hiệu lực ngay vì token tra DB mỗi request; khoá/xoá → 401. Audit log ghi `Đăng nhập`, `Tạo người dùng`, `Cập nhật người dùng`, `Xoá người dùng`.
- **OIDC mode:** access token Bearer được xác minh chữ ký qua JWKS; role lấy từ claim `roles`/`realm_access.roles` → `admin` / `staff`. `POST /auth/login` trả 400 (chỉ dùng SSO).
- **Keycloak sẵn sàng:** realm export `../deploy/keycloak/realm-tunforwarder.json` (client `tunforwarder-web` public + PKCE S256, roles `admin`/`staff`, user `admin`/`123456` & `user`/`123456`, mapper claim `roles` + audience `tunforwarder-web`); service `keycloak` trong `docker-compose.yml` (profile `oidc`, port 8081→8080) — lệnh chạy & biến môi trường ở `../deploy/keycloak/README.md`.
- **Kiểm chứng OIDC không cần IdP:** `tests/test_oidc.py` (8 test: sinh RSA key, giả lập JWKS/discovery; chữ ký, hết hạn, issuer, audience, map role từ `roles` & `realm_access.roles`, `GET /me` → `mode: oidc`, thiếu/sai token 401, staff 403 ở endpoint admin). **Chưa chạy Keycloak thật** trong môi trường này (không Docker daemon) — cần máy có Docker để nghiệm thu cuối.
- **RBAC:**
  - `staff`: xem tất cả; tạo/sửa lô hàng, liên hệ; cập nhật cut-off, claim; đối soát Debit Note; chạy thử workflow.
  - `admin`: thêm quyền **xoá lô hàng**, **xoá liên hệ**, **bật/tắt workflow**.
  - Thiếu token → `401`; sai role → `403` (JSON `{ "detail": "..." }`).

## Endpoints

| Method | Path | Auth | Ghi chú |
|---|---|---|---|
| GET | `/health` | — | `{status, authMode, database}` |
| GET | `/me` | user | Người dùng hiện tại + role + mode |
| GET | `/operations` | user | 3 mảng vận hành kèm `risks` |
| GET | `/operations/{id}` | user | Chi tiết mảng |
| GET | `/operations/{id}/cutoffs` | user | Mốc cut-off theo mảng |
| GET | `/operations/{id}/queue` | user | Hàng chờ xử lý |
| GET | `/operations/{id}/risks` | user | Cảnh báo |
| GET | `/stages` | user | 8 chặng lô hàng |
| GET | `/shipments?page=&pageSize=&opsId=&stage=&q=&sort=&order=` | user | **Phân trang server** → `{ items, total, page, pageSize, pages }`; mặc định `page=1, pageSize=30, sort=id, order=desc`; `sort` ∈ `id, customer, route, etd, eta, stage, invoiceAmount, owner`; `order` ∈ `asc, desc`; `q` tìm id/khách/tuyến/owner/cargo/booking/invoice; sai → 422 |
| POST | `/shipments` | user | Tạo lô (validate ngày, chặng, số ≥ 0…) |
| GET | `/shipments/{id}` | user | **Chi tiết lô**: `ShipmentOut` + `quoteItems`, `payments`, `tasks`, `approvals`, `documents`, `history` |
| PATCH | `/shipments/{id}` | user | Sửa lô |
| DELETE | `/shipments/{id}` | **admin** | **Xoá mềm** → thùng rác (`deleted_at`), giữ tasks/approvals/documents/payments/file; ẩn khỏi danh sách, GET chi tiết → 404 |
| POST | `/shipments/{id}/restore` | **admin** | Khôi phục lô từ thùng rác (409 nếu không nằm trong thùng rác) |
| POST | `/shipments/{id}/payments` | user | Ghi thanh toán → cập nhật `paidAmount` (tổng payments) |
| POST/PATCH/DELETE | `/shipments/{id}/tasks[/{taskId}]` | user | Công việc của lô (thêm/tick/xoá) |
| POST | `/shipments/{id}/approvals` | user | Yêu cầu duyệt cấp 1–3 |
| PATCH | `/shipments/{id}/approvals/{id}` | user/**admin** | `approved`/`rejected` chỉ **admin** (403 nếu staff); `withdrawn` mọi user; đã xử lý → 409 |
| POST | `/shipments/{id}/documents` | user | Upload multipart (`file`, tùy chọn `kind`) — tối đa 10 MB; lỗi 400 tệp rỗng / 413 quá cỡ |
| GET | `/shipments/{id}/documents/{docId}/download` | user | Tải tệp (Bearer) + `Content-Disposition: attachment`; thiếu token → 401 |
| DELETE | `/shipments/{id}/documents/{docId}` | user | Xoá metadata + file lưu trữ |
| GET | `/audit-logs?entityType=&entityId=&limit=` | user | Lịch sử thao tác (mới nhất trước) |
| GET | `/cutoffs` | user | Tất cả mốc cut-off |
| PATCH | `/cutoffs/{id}` | user | `{ docsUpdated: bool }` |
| GET | `/contacts` | user | 17 liên hệ seed |
| POST | `/contacts` | user | Tạo liên hệ (validate email/nhóm) |
| PATCH | `/contacts/{id}` | user | Sửa liên hệ |
| DELETE | `/contacts/{id}` | **admin** | **Xoá mềm** liên hệ → thùng rác |
| GET | `/contacts/export` | user | Xuất CSV danh bạ (UTF-8 BOM, tải về `contacts.csv`) |
| POST | `/contacts/import` | user | Nhập CSV danh bạ (multipart `file`, tối đa 2 MB, upsert theo email, trả `{created, updated, skipped, errors}`) |
| GET/POST/PATCH/DELETE | `/rate-cards[/{id}]` | GET: user; ghi: **admin** | Rate card hợp đồng (8 mẫu seed) |
| POST/PATCH | `/debit-notes[/{id}]` | user | Thêm/sửa Debit Note (tính lại billed/verified/discrepancy; sửa items reset `pending_audit`) |
| DELETE | `/debit-notes/{id}` | **admin** | Xoá Debit Note |
| GET | `/notifications` | user | Thông báo theo role (`all` + role của user) |
| PATCH | `/notifications/{id}` | user | Đánh dấu `{read}` |
| POST | `/notifications/read-all` | user | Đánh dấu tất cả đã đọc |
| POST | `/shipments/{id}/documents/{docId}/ocr` | user | Chạy lại OCR cho tài liệu (Tesseract local; fallback mô phỏng nếu thiếu binary/ngôn ngữ/tệp lỗi) |
| GET/POST/PATCH/DELETE | `/contacts[/:id]` | ... | (xem mục Contacts ở trên) |
| POST | `/contacts/{id}/restore` | **admin** | Khôi phục liên hệ từ thùng rác |
| GET | `/trash` | user | `{ shipments, contacts }` đã xoá mềm (kèm `deletedAt`) |
| GET | `/carriers` | user | 7 nhà vận chuyển |
| GET | `/claims` | user | 4 claim |
| PATCH | `/claims/{id}` | user | `{ status: open/in_progress/closed }` |
| GET | `/debit-notes` | user | 3 Debit Note kèm items |
| POST | `/debit-notes/{id}/reconcile` | user | Đối soát → status `audited` |
| GET | `/workflows` | user | 6 quy trình |
| PATCH | `/workflows/{id}` | **admin** | `{ active: bool }` |
| POST | `/workflows/{id}/run` | user | Chạy thật các bước (task/thông báo/audit/OCR/cut-off/Debit Note/rate card), tăng `runsToday`, trả `run` chi tiết (steps/logs/summary); body tùy chọn `{shipmentId}`; lô không tồn tại → 404 |
| GET | `/workflow-runs?limit=` | user | Lịch sử thực thi thật toàn bộ workflow (mới nhất trước) |
| GET | `/workflows/{id}/runs?limit=` | user | Lịch sử thực thi thật của một workflow |
| GET | `/notifications/stream` | user | **SSE realtime** thông báo mới theo role (event `ready`/`notification`, heartbeat 15s) |
| GET | `/email/status` | user | Trạng thái Gmail connector (configured, address, authMode, pollSeconds, intakeEnabled, defaultShipment, opsEmail…) — không trả mật khẩu/token |
| GET | `/email/intake?limit=` | user | Danh sách email Gmail đã xử lý (imported/unmatched/ignored/failed, tệp, tài liệu, lỗi) |
| POST | `/email/sync` | user | Quét email UNSEEN ngay qua IMAP → nhập tệp vào hồ sơ lô (mã SHP/IMP hoặc `GMAIL_DEFAULT_SHIPMENT`); trả thống kê; chưa cấu hình → 503 |
| POST | `/email/test-connection` | **admin** | Kiểm tra kết nối IMAP (select) + SMTP (noop); chưa cấu hình → 503 |
| POST | `/email/send` | **admin** | Gửi email qua Gmail SMTP `{to, cc?, subject, body}`; audit `Gửi email`; chưa cấu hình → 503 |
| GET | `/vision-feeds` | user | 3 feed kiểm tra POD/container |

Dữ liệu trả về dùng **camelCase** (alias Pydantic), request body cũng nhận camelCase (và snake_case nhờ `populate_by_name`).

## Seed & dữ liệu mẫu

- `seed_data.json` là dữ liệu mẫu tĩnh của backend (nguồn gốc: bộ dữ liệu demo cũ, đã chuyển thành seed backend): 3 mảng vận hành, 5 cảnh báo, 9 hàng chờ, 5 cut-off, **60 lô hàng** (5 lô gốc + 55 lô sinh tự động để thử bảng ảo hoá), 17 liên hệ, 7 hãng tàu, 4 claim, 3 Debit Note, 6 workflow, 3 vision feed.
- `app/seed.py` nạp seed khi bảng `operations` trống. Muốn seed lại: xoá DB (`rm logiai.db`) rồi chạy lại.

## OCR tài liệu — Tesseract local

- **Miễn phí, offline, không gửi chứng từ ra ngoài** — module `app/ocr.py`, `OCR_PROVIDER=tesseract` (mặc định).
  - Tệp text (`txt/csv/md…`): trích trực tiếp bằng regex (`provider: "text"`), không gọi OCR.
  - Ảnh chứng từ (`png/jpg/tiff/webp/bmp`): gọi binary `tesseract` với `-c tessedit_create_tsv=1` (TSV) → dựng lại text theo dòng + tính confidence trung bình từng từ (`provider: "tesseract"`).
  - PDF: thử `pdftotext -layout` trước — PDF có lớp text ≥ 25 ký tự → `provider: "pdf-text"` (confidence 0.97); PDF scan ít text → `pdftoppm -png -r OCR_PDF_DPI` tối đa `OCR_PDF_MAX_PAGES` trang → Tesseract từng trang (`provider: "tesseract"`).
  - Trích trường: `Số hoá đơn` (Invoice No/Số hoá đơn), `HS Code`, `Trọng lượng gộp`, `Tổng giá trị`, `Số kiện`, `Số B/L`, `Số container`, thêm trường `Văn bản OCR (trích)` (180 ký tự đầu).
  - **Fallback mock** (`provider: "mock"`, ghi chú rõ) khi: thiếu binary Tesseract, thiếu dữ liệu ngôn ngữ, PDF/ảnh lỗi/định dạng chưa hỗ trợ, hoặc `OCR_PROVIDER=mock`; không chặn upload. Thiếu `vie` nhưng có `eng` → dùng `eng` + ghi chú “thiếu ngôn ngữ”.
- **Cài đặt:**
  - Debian/Ubuntu: `sudo apt-get install -y tesseract-ocr tesseract-ocr-eng tesseract-ocr-vie poppler-utils` (Dockerfile đã cài sẵn).
  - Hoặc tải dữ liệu ngôn ngữ: `cd backend && .venv/bin/python scripts/setup_tesseract.py` — tải `vie.traineddata` (tessdata_fast) + copy `eng/osd` từ hệ thống vào `backend/tessdata/` (đã gitignore; app tự dùng thư mục này nếu có).
- **Metadata & API:** `shipment_documents` thêm cột `ocr_provider` (migration `2d976952cefc_document_ocr_provider`, server_default `mock`); `DocumentOut` trả `ocrProvider`, `ocrConfidence`, `ocrFields`; audit `Tải lên tài liệu`/`Chạy OCR tài liệu` ghi `ocrProvider`/`provider`. Upload & `POST /documents/{docId}/ocr` dùng cùng pipeline `ocr.run_ocr`.
- **Ghi chú:** Tesseract phù hợp chứng từ in/scan rõ, tiếng Việt có dấu + tiếng Anh; bảng phức tạp/ảnh nghiêng có thể cần tiền xử lý hoặc OCR chuyên dụng (PaddleOCR/Document AI) sau này. Kết quả luôn cần người kiểm tra (`human-in-the-loop`).
- **Test:** `tests/test_ocr_tesseract.py` (11 test: regex trường VI/EN, chọn ngôn ngữ, OCR ảnh thật, ảnh trắng → confidence 0, PDF scan thật, PDF text mock pdftotext, provider text, fallback thiếu Tesseract/PDF lỗi, provider mock, upload API với PNG thật) — test real tự skip nếu môi trường thiếu Tesseract/eng; Pillow nằm trong `requirements-dev.txt` để tạo ảnh test.


## Container tracking (Traqo Ocean)

- Endpoint: `GET /tracking/containers/{containerNumber}?sealine=MAEU` (cần Bearer token như các API khác; validate container ISO 6346 `4 chữ + 7 số`, sealine 4 chữ cái).
- Nguồn: [Traqo Ocean API](https://traqocontainer.com/developer) — module `app/tracking.py`.
  - **Có `TRAQO_API_KEY`** → live: `GET {TRAQO_BASE_URL}/container/{number}?sealine=...` header `Authorization: Bearer <key>`.
  - **Không có key** (hoặc `TRAQO_USE_SANDBOX=true`) → sandbox không cần key: `GET {TRAQO_BASE_URL}/sandbox/container/{number}` (Traqo giới hạn 60 req/phút/IP; dữ liệu mẫu cùng schema).
  - **Sandbox lỗi mạng/5xx** → fallback dữ liệu mô phỏng cục bộ (`mode: "offline"`, `source: "local-demo"`, note minh bạch) để dev/demo không bị chặn; live lỗi mạng → `502`.
  - **Cache** trong bộ nhớ 600 giây theo `(container, sealine, mode)` → trả `cached: true` lần sau, tiết kiệm quota.
  - **Map lỗi upstream:** 404 → `404 Không tìm thấy container`; 402 (hết slot) → `402`; 429 → `429` + `Retry-After`; 401/403/5xx → `502` rõ lỗi (không lộ key).
- **Gói Free Traqo (đã kiểm tra qua `/account/usage`):** 4 shipment slot/chu kỳ 30 ngày (mỗi container/BL mới chiếm 1 slot; gọi lại reference đã có miễn phí; hết slot → 402), **30 request/phút**. Nên cache & hạn chế gọi reference mới.
- Dữ liệu live refresh ~12 giờ/lần (4 giờ/lần trong 48h trước arrival) — không realtime; là nguồn bên thứ ba nên không thay thế đối soát chính thức với hãng tàu.
- Cấu hình key: đặt `TRAQO_API_KEY=...` trong `backend/.env` (đã gitignore, không commit) hoặc biến môi trường; `backend/.env.example` có mẫu.


## Người dùng & phân quyền (admin)

- Bảng **`users`** (migration `34afaf0031b3_users_table_for_admin_user_management`): `id, username (unique), name, email (unique), role (admin|staff), active, password_hash (PBKDF2-HMAC-SHA256 120k iter, salt), created_at, updated_at, last_login_at`. Migration tạo sẵn `usr-001` (admin), `usr-002` (user); `seed.ensure_default_users` bảo đảm có tài khoản demo nếu bảng trống.
- API (đều yêu cầu **admin**, staff → 403, chưa đăng nhập → 401):
  - `GET /users` — danh sách (không trả `passwordHash`).
  - `POST /users` — tạo: username 3–40 ký tự `[a-z0-9._-]`, name ≥2, email hợp lệ, password ≥6, role `admin|staff`, active mặc định true; trùng username/email → 409; validate → 422.
  - `PATCH /users/{id}` — đổi name/email/role/active/password (password tuỳ chọn ≥6 → đặt lại mật khẩu); trùng email → 409.
  - `DELETE /users/{id}` — xoá tài khoản (204).
- **Quy tắc an toàn:** admin không thể tự hạ quyền/tự khoá/tự xoá chính mình (400); không thể hạ quyền/khoá/xoá Quản trị hoạt động cuối cùng (409). Khoá tài khoản → đăng nhập 401 và token cũ bị từ chối ngay; xoá → token cũ 401; đổi vai trò → token hiện có phản ánh vai trò mới ngay.
- Token dev là `dev-{user.id}`; **đổi mật khẩu không thu hồi token cũ** (chưa có bảng phiên). Toàn bộ audit: `Tạo người dùng`, `Cập nhật người dùng` (gồm `fields`, `role`, `active`, `passwordChanged` — không ghi mật khẩu), `Xoá người dùng`.
- Khi `AUTH_MODE=oidc`: `/auth/login` trả 400; tài khoản/roles quản lý trên Keycloak/IdP, trang `/users` chỉ quản lý tài khoản cục bộ (dev).


## Tra cứu mã HS (mô tả hàng hoá, chính sách, danh mục chứng từ)

- Module `app/hs_catalog.py` (dữ liệu song ngữ VI/EN) + endpoints `GET /hs-codes`, `GET /hs-codes/{hs_code}` (cần đăng nhập, mọi role).
- Chuẩn hoá mã: nhận `6201.92.00`, `62019200`, `6201 92 00`, `6201.92`… (6 hoặc 8 chữ số; 6 số khớp duy nhất với 1 mã 8 số); sai định dạng → 422 `"Mã HS phải gồm 6–8 chữ số…"`.
- Mỗi mã trả: `code, found, descriptionVi/En, policyVi/En, notesVi/En, documents[{code,nameVi,nameEn,required,noteVi,noteEn}], source, sourceUrl`.
- **Danh mục mẫu 12 mã:** 5 mã đang dùng trong seed (`8544.42.00` dây điện có đầu nối, `6201.92.00` áo khoác bông nam, `9403.60.00` nội thất gỗ, `5208.12.00` vải bông nhuộm, `8708.99.00` bộ phận ô tô) + 7 mã minh hoạ chính sách đặc thù (`4407.10.00` gỗ xẻ — hồ sơ nguồn gốc gỗ, `9503.00.00` đồ chơi trẻ em — hợp quy QCVN, `2402.20.00` thuốc lá — giấy phép nhập khẩu, `3004.90.00` thuốc — đăng ký lưu hành, `8471.30.00` laptop, `6109.10.00` áo phông bông, `8703.23.00` xe ô tô — kiểm tra chất lượng + nhãn năng lượng).
- Mã chưa có trong danh mục → `200` với `found: false`, chính sách hướng dẫn tra cứu ECUS và **danh mục chứng từ cơ bản** (hoá đơn, packing list, vận đơn, tờ khai hải quan, C/O khi ưu đãi).
- **Nguồn tham khảo:** Biểu thuế XNK 2026 trên https://help.ecus.net.vn/BieuThueXNK/index.htm (trang tĩnh, không có API công khai — chưa đồng bộ tự động; danh mục là dữ liệu mẫu, **cần đối chiếu quy định hiện hành trước khi khai hải quan**).
- **Test:** `tests/test_hs_codes.py` (4 test: auth + list 12 mã song ngữ, lookup 5 mã seed + định dạng 6/8 số + policy đặc thù, mã lạ/sai định dạng, tài liệu song ngữ cho mọi mã).


## POC RAG — kho tri thức chứng từ & chính sách

- **Miễn phí, offline, không phụ thuộc dịch vụ ngoài** (module `app/rag.py`):
  - Kho tri thức = **12 mã HS mẫu** từ `hs_catalog.py` + các tệp `.md/.txt` trong `backend/knowledge/` (`chung-tu-hai-quan-co-ban.md`, `chinh-sach-nhom-hang.md`, `customs-documents-english.md`) — tự chia section/chunk (~800 ký tự, overlap 80). Thêm tài liệu mới vào `knowledge/` rồi `POST /knowledge/reindex` (admin) hoặc gọi lại sau reset index.
  - Retrieval **BM25** (lexical) + fold dấu tiếng Việt (tìm “chung tu hai quan” vẫn ra “chứng từ hải quan”) + boost khớp chính xác mã HS (vd `6201.92.00`, `62019200`).
  - Trả lời mặc định **trích xuất** (`mode: extractive`): liệt kê 3 nguồn hàng đầu — nếu là mã HS thì tóm tắt mô tả/chính sách + danh mục chứng từ bắt buộc/khi cần; nếu là tài liệu chính sách thì trích đoạn liên quan; luôn kèm `citations[]` (title, source, code, score, snippet) + disclaimer đối chiếu ECUS/quy định & người kiểm tra.
  - **LLM tuỳ chọn:** đặt `RAG_LLM_BASE_URL` (OpenAI-compatible `/chat/completions`, vd Ollama `http://localhost:11434/v1`) + `RAG_LLM_MODEL` → gọi LLM với ngữ cảnh 4 nguồn đầu + yêu cầu trích [1], [2]…; LLM lỗi/không phản hồi → fallback trích xuất + ghi chú; chưa cấu hình → ghi chú “POC RAG … chưa cấu hình LLM”.
  - `lang` (`vi`/`en`): chọn ngôn ngữ trả lời; câu hỏi tiếng Anh dùng tài liệu tiếng Anh + trường `*_en` của mã HS. Không tìm thấy nguồn phù hợp → thông báo “Không tìm thấy thông tin phù hợp…” (không bịa).
- **API:** `POST /knowledge/ask` (`{question 2–500 ký tự, topK 1–8, lang vi|en}`), `GET /knowledge/search?q=&limit=`, `GET /knowledge/stats`, `POST /knowledge/reindex` (admin). Tất cả yêu cầu đăng nhập.
- **Test:** `tests/test_rag.py` 8 test (auth/stats/403 reindex, search VI/EN/không dấu/mã HS/không liên quan/limit, ask VI trích xuất + citations + C/O, ask EN + policy docs gỗ, unknown/validate, LLM path + fallback, reindex admin, tokenizer/chunk).
- **Giới hạn POC:** BM25 lexical (chưa embedding mô hình ngôn ngữ / vector DB Chroma-FAISS-pgvector / rerank); kho tri thức mẫu nhỏ (chưa ingest toàn bộ ECUS, chưa dùng lịch sử lô/chứng từ); chưa cấu hình LLM mặc định; luôn là hỗ trợ tham khảo — không thay thế văn bản pháp luật/tư vấn hải quan.


## Workflow engine thật & thông báo realtime (SSE)

- **Engine thật (in-process, không phụ thuộc dịch vụ ngoài):** `app/workflow_engine.py` + `app/workflow_defs.py` — 9 quy trình mẫu.
  - `Workflow.event` (`manual`, `document.uploaded`, `shipment.eta_changed`, `debit_note.reconciled`, `approval.decided`, `payment.recorded`, `shipment.stage_changed`) + `Workflow.steps` JSON (migration `030e75729e31_workflow_engine_and_runs`; `ensure_workflow_defs` đồng bộ event/steps và bổ sung workflow mới từ `seed_data.json` cho DB cũ khi startup).
  - **Sự kiện thật từ API** (sau commit, lỗi workflow không làm lỗi thao tác chính): `upload_document` → `document.uploaded`; `PATCH /shipments/{id}` đổi `eta` → `shipment.eta_changed`, đổi `stage` → `shipment.stage_changed`; `POST /debit-notes/{id}/reconcile` → `debit_note.reconciled`; `PATCH /shipments/{id}/approvals/{approvalId}` → `approval.decided`; `POST /shipments/{id}/payments` → `payment.recorded`. Chỉ workflow `active` được chạy tự động.
  - **Scheduler in-process:** `WORKFLOW_SCHEDULER_SECONDS > 0` tạo task nền trong lifespan, chạy `workflow_engine.run_scheduled_workflows` mỗi N giây (tối thiểu 30) cho các ID trong `WORKFLOW_SCHEDULER_IDS`; run có `trigger_event = "scheduler"`, `triggered_by = "Hệ thống"`. Mặc định tắt (0); multi-worker sẽ chạy lặp theo từng worker — cần Redis/pub-sub hoặc một scheduler riêng khi scale.
  - **Actions thật (9):** `log_history` (audit log), `send_email` (Gmail SMTP nếu cấu hình), `check_ocr_quality` (tạo task nếu OCR < ngưỡng/thiếu trường), `create_task` (ShipmentTask, chống trùng theo tiêu đề + chưa done), `check_shipment_docs` (task bổ sung POD/chứng từ nếu thiếu), `scan_cutoffs` (đếm cut-off `docs_updated=false` + ví dụ), `audit_debit_note` (chênh lệch ≥ ngưỡng → task trên lô liên kết), `notify` (Notification + SSE), `quote_from_rate_card` (báo giá tham khảo từ rate card khớp mode + task); template placeholder `{shipmentId}`, `{noteCode}`, `{discrepancyM}`, `{oldEta}`, `{newEta}`, `{approvalTitle}`, `{approvalResult}`, `{approvedLevel}`, `{requiredLevels}`, `{decidedBy}`, `{paymentAmount}`, `{paymentMethod}`, `{paidAmount}`, `{invoiceAmount}`, `{oldStage}`, `{newStage}`…
  - Mỗi bước chạy trong savepoint; lỗi ghi `failed`, bước sau `skipped`; run vẫn lưu (`workflow_runs`: status, trigger_event, entity, triggered_by, started/finished, duration_ms, steps[], logs[], summary). Manual run: `POST /workflows/{id}/run` (body tùy chọn `{shipmentId}`; mặc định lô đầu tiên chưa xoá; context tự chọn tài liệu/Debit Note theo event) trả message `Đã chạy thử "…" — N lượt hôm nay (thực thi k bước, trạng thái …)` + `run`.
- **Thông báo realtime SSE:** `app/realtime.py` (`NotificationBroker` in-memory) + `GET /notifications/stream` (StreamingResponse `text/event-stream`, headers `Cache-Control: no-cache`, `X-Accel-Buffering: no`).
  - `queue_notification(db, …)` tạo Notification + xếp payload vào `db.info["pending_notifications"]`; hook SQLAlchemy `after_commit` publish tới subscriber cùng role (hoặc `all`), `after_rollback` xoá pending → không gửi thông báo chưa commit.
  - Broker an toàn luồng: publish từ thread khác dùng `loop.call_soon_threadsafe`. Subscriber nhận event `ready` khi kết nối, `notification` khi có thông báo, comment `: ping` mỗi 15s; `get_current_user` mở session ngắn để không giữ DB connection suốt stream.
  - Frontend dùng `fetch` + `ReadableStream` + Authorization Bearer (không dùng EventSource vì không gửi được header), auto reconnect backoff; polling 30s vẫn là fallback. Nginx cần `proxy_buffering off` (đã cấu hình ở `frontend/nginx.conf`).
- **Test:** `tests/test_workflow_engine.py` 9 test (manual run thật + steps/logs/task/notify/audit/persist + dedupe + 404; chạy tay cả 9 workflow; event upload tài liệu + workflow tắt không trigger; event đổi ETA; event đối soát Debit Note; scheduler chạy workflow cấu hình đang bật và bỏ qua workflow tắt; event `payment.recorded`; event `approval.decided` cho duyệt nhiều cấp; event `shipment.stage_changed`); `tests/test_realtime.py` 4 test (broker lọc role + unsubscribe; queue_notification chỉ publish sau commit, rollback không gửi; tạo approval → admin nhận event qua loop nền; stream yêu cầu auth).
- **Giới hạn:** in-process/single-worker (multi-worker cần Redis/pub-sub hoặc message broker); gửi email đã có qua Gmail SMTP khi cấu hình (chưa Zalo/SMS/push, chưa email hàng loạt/khách từ danh bạ); scheduler theo chu kỳ giây chạy trong tiến trình API (chưa có cron biểu thức hoặc hàng đợi bền); actions thuộc phạm vi POC (9 action), chưa có editor kéo-thả/bước điều kiện rẽ nhánh.
- **Sau Codex review (27/12/2026):** `lwf-demdet` notify có `dedupe` theo title chưa đọc (1 worker); approval/payment dùng `with_for_update()` trên DB hỗ trợ (PostgreSQL) và chặn thao tác trên lô đã xoá mềm; `ShipmentUpdate.stage=null` bị 422. **Chưa làm:** outbox bền/retry cho event sau commit (process chết giữa commit và emit có thể mất workflow), lease/idempotency cho scheduler multi-worker, idempotency key cho approval/payment, xác minh SSE không publish trước outer commit khi action nằm trong savepoint. Chi tiết: [docs/CODEX-REVIEW-2026-12-27.md](../docs/CODEX-REVIEW-2026-12-27.md).


## Kết nối Outlook / Microsoft 365 (OAuth2 IMAP + SMTP) — song song Gmail

- Cùng module `app/gmail.py` với context provider (`gmail.use_provider("gmail"|"outlook")`), cấu hình riêng `OUTLOOK_*`; endpoint riêng `/outlook/status`, `/outlook/intake`, `/outlook/sync`, `/outlook/test-connection` (admin), `/outlook/send` (admin). `/email/*` giữ nguyên cho Gmail. Dữ liệu intake có cột `provider` (migration `449b1ec0e533_email_intake_provider`) và lọc theo provider.
- **OAuth2 bắt buộc** (basic auth/App Password của Microsoft đã bị tắt cho IMAP/SMTP): token endpoint `https://login.microsoftonline.com/{OUTLOOK_TENANT}/oauth2/v2.0/token` với scope `https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send offline_access`; public client PKCE không cần `client_secret`; refresh token lấy bằng `scripts/outlook_oauth_setup.py`. `OUTLOOK_TENANT`: `consumers` cho @outlook.com/@hotmail.com, `common`/tenant-id cho Microsoft 365.
- **Giao thức:** IMAP `outlook.office365.com:993` SSL (xác minh chứng chỉ) + XOAUTH2; SMTP `smtp.office365.com:587` **STARTTLS** (không dùng SMTPS 465) → EHLO → STARTTLS → EHLO → AUTH XOAUTH2. Cùng quy tắc bảo mật/intake như Gmail: `BODY.PEEK[]`, claim Message-ID, `_mark_seen` sau ghi DB, allowlist `OUTLOOK_ALLOWED_SENDERS`/Danh bạ → `rejected`, chặn `AUTH_MODE=dev` trừ `OUTLOOK_ALLOW_DEV_AUTH=true`, mã lô sai/nhiều mã → `unmatched`, partial SMTP refusal trả `refused{}`.
- **Workflow `send_email`:** provider chọn theo `params.provider` → `MAIL_SEND_PROVIDER` → Gmail nếu cấu hình, không thì Outlook; email gửi tới `<provider>_OPS_EMAIL`; chạy thử tay không gửi thật.
- **Cấu hình:** `OUTLOOK_ADDRESS`, `OUTLOOK_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN`, `OUTLOOK_TENANT`, `OUTLOOK_IMAP_HOST/PORT`, `OUTLOOK_SMTP_HOST/PORT`, `OUTLOOK_INTAKE_FOLDER`, `OUTLOOK_POLL_SECONDS`, `OUTLOOK_MAX_MESSAGES`, `OUTLOOK_DEFAULT_SHIPMENT`, `OUTLOOK_OPS_EMAIL`, `OUTLOOK_ALLOWED_SENDERS`, `OUTLOOK_ALLOW_DEV_AUTH`, `OUTLOOK_TIMEOUT_SECONDS`; `MAIL_SEND_PROVIDER`. Mẫu trong `.env.example`; Docker compose forward toàn bộ `OUTLOOK_*`/`MAIL_*`.
- **Hướng dẫn Azure App + refresh token + lỗi thường gặp:** [docs/OUTLOOK.md](../docs/OUTLOOK.md).
- **Test:** `tests/test_outlook.py` 5 test (fake IMAP/SMTP/httpx): status tách biệt provider + dev-auth block 403; OAuth token Microsoft tenant/scope/cache; IMAP SSL + SMTP STARTTLS 587 + XOAUTH2; `/outlook/sync` nhập tệp/OCR/workflow/notification + từ chối người gửi lạ + lọc intake; `/outlook/send` + `/outlook/test-connection` + phân quyền; Gmail vẫn tách biệt. Tổng pytest **191 passed** SQLite & PostgreSQL (11 migration, alembic check sạch). **Chưa test tài khoản Outlook/Microsoft 365 thật** (chưa có credentials).
- **Giới hạn:** mỗi provider 1 hộp thư; chưa dùng Microsoft Graph (chỉ IMAP/SMTP OAuth2); chưa IMAP IDLE; app Azure cần consent/IMAP-SMTP bật bởi admin với Microsoft 365.

## Kết nối Gmail (IMAP intake + SMTP)

- Module `app/gmail.py` (IMAP/SMTP Gmail) + `app/document_ingest.py` (tạo `ShipmentDocument` dùng chung cho upload web & Gmail: lưu storage, OCR Tesseract, audit `Tải lên tài liệu` với `source: gmail`).
- **Xác thực:** App Password (`GMAIL_ADDRESS` + `GMAIL_APP_PASSWORD`, cần bật 2FA + IMAP) hoặc OAuth2 XOAUTH2 (`GMAIL_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN`, token tự refresh qua `https://oauth2.googleapis.com/token`); mặc định `imap.gmail.com:993`, `smtp.gmail.com:465`.
- **Intake:** quét `UNSEEN` trong `GMAIL_INTAKE_FOLDER` tối đa `GMAIL_MAX_MESSAGES`/lần; khớp mã lô `SHP-xxxxxx`/`IMP-xxxxxx` trong tiêu đề + nội dung + tên tệp (hoặc `GMAIL_DEFAULT_SHIPMENT`); mỗi tệp đính kèm (≤ `MAX_UPLOAD_MB`) → tài liệu lô + OCR + audit + workflow event `document.uploaded`; lưu bảng `email_intake` (migration `362823eb3ad6_gmail_email_intake`): message_id unique (chống trùng), sender, subject, shipment_id, status (`imported`/`unmatched`/`ignored`/`failed`), attachments[], documents[], error, received_at, processed_at. Email không khớp lô → `unmatched` + notification “Email chứng từ chưa gắn lô” (không nhập bừa); email đã xử lý được đánh dấu `\Seen`.
- **Tự động:** lifespan tạo task nền khi `GMAIL_POLL_SECONDS > 0` và Gmail đã cấu hình (in-process, chạy `asyncio.to_thread` mỗi N giây, tối thiểu 10s). Quét tay: `POST /email/sync` hoặc nút trên UI.
- **SMTP:** `send_email(to, subject, body, cc)` + API `POST /email/send` (admin) + workflow action `send_email` (9 action của engine; `lwf-prealert` thêm bước gửi email tới `GMAIL_OPS_EMAIL` khi đổi ETA — chưa cấu hình Gmail/thiếu địa chỉ → bước `skipped`).
- **Lưu ý kỹ thuật:** `workflow_runs` thêm cột `created_epoch` (migration `de6984919532_workflow_run_ordering`) để xếp lịch sử chạy cùng giây ổn định; `ensure_workflow_defs` đồng bộ `steps/event` theo `WORKFLOW_DEFS` mỗi lần khởi động (POC chưa có editor step). Upload web dùng chung `document_ingest.create_shipment_document`.
- **Hướng dẫn cấu hình Gmail (App Password/OAuth2, lọc, lỗi thường gặp):** [docs/GMAIL.md](../docs/GMAIL.md). **Việc còn tồn & tiếp tục trên Windows:** [docs/TIEP-TUC-WINDOWS.md](../docs/TIEP-TUC-WINDOWS.md).
- **Test:** `tests/test_gmail.py` **14 test** — parse MIME VI + đính kèm + Date lỗi; status/unauth/validation/503/403; không lộ secret + OAuth2; chặn Gmail thật ở `AUTH_MODE=dev` trừ `GMAIL_ALLOW_DEV_AUTH=true`; sync nhập tệp → OCR/workflow/notification/audit/dedupe + `_mark_seen`; unmatched/default; mã lô sai/nhiều mã không fallback; từ chối người gửi lạ + Danh bạ; SMTP gửi + partial refusal + test connection; `BODY.PEEK[]`/ack; OAuth2 XOAUTH2 + TLS verify/EHLO; workflow `send_email` skipped khi chạy thử + success/failed khi sự kiện — dùng fake IMAP/SMTP; **đã nghiệm thu Gmail thật 29/12/2026** (App Password, IMAP/SMTP OK, `/email/send` OK, gửi email có đính kèm SHP-261204 → sync/OCR/workflow lwf-doc-check thành công trên Docker).
- **Giới hạn:** chỉ Gmail (chưa Outlook/365/Graph, Zalo); 1 hộp thư, poll UNSEEN (không IDLE push); cấu hình qua `.env` + restart; email `unmatched` dedupe theo Message-ID không tự nhập lại; chưa lấy email khách từ danh bạ cho `send_email`.


## Test

```bash
cd backend
.venv/bin/python -m pytest -q     # 178 test: auth + đăng nhập dev (/auth/login), dashboard, shipments CRUD + RBAC + validate, phân trang/lọc/sort server, tab lô hàng (payments/tasks/approvals/documents/history), cutoffs, contacts, claims/debit/vision, workflows (9 quy trình, scheduler, 6 loại sự kiện), soft-delete/trash/restore, OIDC JWT/JWKS/role, security headers/rate limit, backup/restore, CSV danh bạ, rate card, Debit Note CRUD, notifications, OCR Tesseract local (ảnh/PDF/fallback), Traqo container tracking, quản lý người dùng, tra cứu mã HS, POC RAG, Gmail IMAP/SMTP, migrations
```

## Vận hành: log, rate limit, security headers, backup

- **Structured access log**: mỗi request ghi 1 dòng JSON ra logger `logiai.access` (`ts, request_id, method, path, status, duration_ms, client`); trả header `X-Request-ID` cho client.
- **Security headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`; `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` cho API (miễn trừ `/docs`, `/redoc`, `/openapi.json` để Swagger UI hoạt động).
- **Rate limit** (`app/middleware.py`): cửa sổ trượt 60 giây theo IP trong bộ nhớ — mặc định `RATE_LIMIT_PER_MINUTE=300`, riêng upload tài liệu `RATE_LIMIT_UPLOAD_PER_MINUTE=30`; vượt → `429` + `Retry-After: 60`. **Chỉ đúng cho 1 tiến trình**; multi-worker cần Redis/API gateway. `/health` và CORS preflight (OPTIONS) được miễn.
- **Backup/restore mức ứng dụng** (`app/backup.py`, `scripts/backup.py`):
  ```bash
  cd backend
  .venv/bin/python scripts/backup.py dump --out backups/manual      # db.json (15 bảng) + storage/
  .venv/bin/python scripts/backup.py restore backups/manual --force # ghi đè dữ liệu hiện có
  ```
  `dump` xuất toàn bộ bảng theo thứ tự FK + copy thư mục storage local (nếu `STORAGE_BACKEND=local`); `restore` xoá rồi nạp lại, cập nhật sequence `audit_logs.id` cho PostgreSQL. Phù hợp MVP/di chuyển dữ liệu; production nên kết hợp `pg_dump`/PITR, versioning S3, quy trình 3-2-1 và mã hoá.
- **NĐ 13/2023 (khuyến nghị vận hành):** tối thiểu hoá dữ liệu cá nhân (chỉ lưu thông tin liên hệ cần cho vận hành), phân quyền RBAC + audit log (đã có), mã hoá đường truyền (TLS) và dữ liệu lưu, chính sách thời hạn lưu trữ/xoá, quy trình xử lý yêu cầu chủ thể dữ liệu, đánh giá tác động (DPIA) và thông báo vi phạm. **Mới ở mức tài liệu/khuyến nghị**, chưa phải chứng nhận tuân thủ.


## Giới hạn hiện tại / việc tiếp theo

- **Tra cứu mã HS:** danh mục mẫu 12 mã (curated), không phải toàn bộ Biểu thuế XNK; ECUS help page tĩnh không có API nên chưa tự đồng bộ; cần đối chiếu quy định hiện hành; chưa có i18n toàn app (chỉ nội dung HS song ngữ VI/EN ở frontend).

- **Người dùng & phân quyền:** tài khoản bảng `users` chỉ dùng cho `AUTH_MODE=dev`; phân quyền theo vai trò admin/staff (chưa có quyền chi tiết từng user); token `dev-{id}` không có danh sách thu hồi nên đổi mật khẩu không vô hiệu token cũ (khoá/xoá thì có).

- **Container tracking (Traqo Ocean)** là dịch vụ bên thứ ba: gói Free 4 slot/30 ngày, 30 req/phút, dữ liệu refresh ~12h/4h; sandbox/mock/offline chỉ để demo/test; key live lưu local trong `backend/.env` (không commit).

- Upload tài liệu đã có (local storage đã test; S3/MinIO code sẵn nhưng **chưa chạy thực tế**); audit log, thông báo (lưu DB, poll), OCR Tesseract local (fallback mô phỏng), Debit Note/rate card CRUD, CSV danh bạ, duyệt 2 cấp đã có; **OCR đã chạy Tesseract local thật** (miễn phí, offline; ảnh + PDF scan + PDF text; fallback mô phỏng khi thiếu binary/ngôn ngữ); chưa dùng OCR thương mại/LLM cho bảng biểu phức tạp; chưa tích hợp thật hãng tàu/hải quan/email/Zalo/push; import CSV tối đa 2 MB; duyệt nhiều cấp dùng chung quyền admin cho mọi cấp (chưa gán người duyệt riêng từng cấp).
- OIDC xác minh JWT/JWKS + RBAC đã test bằng RSA key tự sinh; **chưa chạy Keycloak/IdP thật** trong môi trường không Docker (realm + compose profile `oidc` + hướng dẫn đã sẵn).
- Xoá lô/liên hệ là **xoá mềm** → `GET /trash`, khôi phục bằng `POST .../restore` (admin); chưa có xoá vĩnh viễn/tự dọn thùng rác.
- Rate limit trong bộ nhớ 1 tiến trình (multi-worker cần Redis/API gateway); backup/restore JSON mức ứng dụng (không thay `pg_dump`/PITR); NĐ 13/2023 mới ở mức tài liệu; chưa test trình duyệt khác Chromium.

## Gmail sender-filter (29/12/2026)

- Trong `sync_inbox`, `_search_terms_ctx` được set từ `_sender_search_terms(db)`:
  - Có `GMAIL_ALLOWED_SENDERS` → IMAP SEARCH từng `(UNSEEN FROM "<email/domain>")` cho các pattern (email, `@domain`, `*@domain`, domain).
  - Không có allowlist → chỉ email trong `Contacts` (Danh bạ).
  - Không có allowlist và không có contact email → không tìm/tải email nào (tránh đánh dấu spam đã đọc).
- Nhờ vậy hộp thư cá nhân có nhiều email UNSEEN lạ không bị xử lý/đánh dấu đã đọc; test `test_gmail_fetch_filters_by_allowed_senders`. Gmail thật 29/12/2026: 40 email lạ bị poller cũ đánh dấu đã đọc đã được khôi phục `\Unseen` qua IMAP; poll tắt (`GMAIL_POLL_SECONDS=0`) trong `.env` hiện tại.
- Tổng test trước P0: **191 passed** SQLite & PostgreSQL (13 migration, alembic check sạch).

### P0 — Khoá production & RBAC theo phạm vi dữ liệu (29/12/2026)

- `APP_ENV=production` + `Settings.validate_runtime_config()` chặn startup nếu còn `AUTH_MODE=dev`, thiếu `OIDC_ISSUER`/`OIDC_AUDIENCE` hoặc bật `SEED_SAMPLE_DATA=true`; seed demo/tài khoản demo tách riêng bởi `SEED_SAMPLE_DATA` (mặc định tắt ở production).
- `users.ops_ids` (migration 14 `a7c9e1d2f3b4`) + `opsIds` API/UI form Người dùng; staff scope theo owner/ops_ids/task assignee/approval requester. Áp dụng cho list/detail/update/field owner-opsId, payment/tasks/approvals, tài liệu/OCR/download/delete, cut-off, operations, audit, trash, workflow run/list, email intake; `/email/sync` staff bỏ qua email ngoài scope. Ma trận đầy đủ: [../docs/RBAC.md](../docs/RBAC.md).
- Test mới `tests/test_p0_production_rbac.py` (11 test); full suite SQLite **140 passed, 4 skipped**; `alembic upgrade head → check → downgrade base` PASS SQLite. Chưa chạy lại full suite PostgreSQL/E2E cho phần P0.
- **Rà assignee workflow (P1/P2, 29/12/2026):** bỏ hard-code `Nguyễn Thu Hà` trong `workflow_defs.py`/`workflow_engine.py`; task workflow lấy assignee động theo `shipment.owner` (fallback actor/người tạo nếu lô chưa có owner), nên upload tài liệu vào lô của người khác không còn tự mở scope cho staff khác. Có script rà task cũ: `python scripts/review_workflow_assignees.py [--apply]` (chỉ task `task-wf-*` lệch owner; `--apply` gán lại owner + audit).

## Người dùng: mã NV/phòng ban & Chat nội bộ (29/12/2026)

- **User fields:** `users.employee_code` (String 50, mặc định "") & `users.department` (String 100) — model `User`, `UserCreate`/`UserUpdate` (strip, max length), `UserOut`; `_user_out` trả về; `POST/PATCH /users` kiểm tra mã NV không trùng không phân biệt hoa/thường (rỗng bỏ qua; trùng → 409); seed + migration backfill `NV001/Ban Điều hành` cho `usr-001`, `NV002/Phòng Vận hành` cho `usr-002`; `_ensure_sqlite_columns` tự thêm cột cho SQLite dev cũ.
- **Chat nội bộ:** model `ChatMessage` bảng `chat_messages` (id, sender_id/recipient_id FK users ondelete CASCADE indexed, body Text, created_at/created_epoch, read_at/read_epoch); migration `73f87b07c3ad_user_employee_code_department_and_chat_messages` (revises `449b1ec0e533`, tổng 12 migration). Endpoints (mọi user đăng nhập, phải có bản ghi `users` active — dev hoặc OIDC email khớp):
  - `GET /chat/contacts` → `{me, contacts}` gồm đồng nghiệp active (trừ mình), `lastMessage/lastAt/lastAtEpoch/unreadCount/lastFromMe`, có `employeeCode/department`, không trả email;
  - `GET /chat/messages?userId=<peer>&limit=100` (1..200) → tin 1-1 `createdEpoch` tăng dần, có `mine`;
  - `POST /chat/messages` `{toUserId, body}` → 201; body trim 1–2000, self 400, người nhận không tồn tại/inactive 404;
  - `POST /chat/read` `{userId}` → `{updated}` đánh dấu tin chưa đọc từ peer.
  - Kiểm tra người dùng hiện tại: `user_id` hoặc email khớp bảng users; inactive/không có → 403. Xoá user xoá kèm chat messages (`delete`). Không dùng SSE/notification cho chat (UI polling 5s/4s).
- **Test:** `tests/test_chat.py` 3 test; full suite **191 passed** SQLite & PostgreSQL (12 migration, `alembic check` sạch).

## Chat nhóm, tệp/ảnh & SSE realtime (29/12/2026)

- **Models:** `ChatAttachment` (uploader_id, name, content_type, size, storage_key), `ChatGroup` (name, created_by, created_epoch), `ChatGroupMember` (id `group:user`, group_id, user_id, last_read_epoch), `ChatGroupMessage` (group_id, sender_id, body, attachment_id, created_at/epoch); `ChatMessage.attachment_id`; migration `5e7f8855d5ab_chat_groups_attachments` (revises `73f87b07c3ad`, tổng 13 migration); `_ensure_sqlite_columns` thêm `chat_messages.attachment_id`.
- **API tệp/ảnh:** `POST /chat/attachments` (multipart `file`; max `MAX_UPLOAD_MB`; lưu `storage.save_bytes` dưới key `chat/<id>`; 400 rỗng, 413 quá lớn, 502 lưu lỗi; rollback xoá object); `GET /chat/attachments/{id}` (auth + access: uploader / người trong hội thoại 1-1 / thành viên nhóm; trả bytes với Content-Type, `Content-Disposition inline` cho `image/*` ngược lại `attachment`, `X-Content-Type-Options: nosniff`); gửi tin 1-1/nhóm nhận `attachmentId` (chỉ uploader được dùng; body rỗng nếu có tệp).
- **API nhóm:** `GET /chat/groups`, `POST /chat/groups` (`memberIds`, gồm self, ≥2 TV, ≤100, active; tạo membership với last_read_epoch=now), `PATCH /chat/groups/{id}` (chỉ creator; đổi tên/thay memberIds; member mới `last_read_epoch=now`), `GET/POST /chat/groups/{id}/messages`, `POST /chat/groups/{id}/read` (unread = tin người khác có epoch > last_read_epoch). Non-member 403; kiểm tra quyền tệp theo nhóm; xoá user dọn `chat_messages`, `chat_group_messages`, membership, group rỗng, attachment uploader.
- **SSE chat:** `GET /chat/stream` — resolve user local, subscribe broker role `chat:<user_id>`; gửi `event: ready`, heartbeat 15s, `event: chat` cho payload; publish exact user(s) qua `realtime.broker.publish` (dùng Redis channel hiện có cho multi-worker). `_publish_chat` gọi sau commit cho: direct send (sender+recipient), direct read (2 phía), group create/update/message (toàn bộ thành viên). Notification SSE role admin/staff không nhận chat events.
- **Test:** `tests/test_chat.py` **6 test**: user fields; direct chat/read/isolation; attachments upload/send/download/access/413/403/nosniff/inline ảnh; groups create/send/read/update/member/isolation/attachment; publish roles; auth/inactive validation. Full **191 passed** SQLite & PostgreSQL (13 migration, alembic check sạch).

## Deadline lô hàng & nhắc việc qua chat (29/12/2026)

- Endpoint `GET /shipments/{id}/deadlines` trả `stage/stageLabel`, item tasks + cutoffs CFS/SI (`key`, `kind`, `refId`, `title`, `due`, `daysLeft`, `status`, `done`, `remindable`, `assignee`, `owner`, `note`, `recipient`), `dueSoonCount`, `overdueCount`, `reminderDays=3`; task due date tính cuối ngày, cutoff theo giờ, cutoff docsUpdated=true → done. Sort overdue → due_soon → upcoming → no_due → done.
- `POST /shipments/{id}/deadlines/remind` (admin) body `{key, recipientId?}`: chỉ item chưa done, có hạn và còn ≤3 ngày hoặc quá hạn; tạo ChatMessage 1-1 body `[Nhắc hạn] Lô <id> · <title> — <còn N ngày/đã quá hạn ...> (hạn ...). Vui lòng kiểm tra và cập nhật tiến độ.`, audit `Gửi nhắc deadline` + publish SSE `chat` tới manager/recipient; trả `recipient`, `message`, `chatMessageId`. Chọn recipient: task assignee khớp active user → owner lô khớp active user → staff active fallback (exclude manager) → none 422; `recipientId` override (active, not self); staff gọi 403.
- Helpers `_parse_deadline_due`, `_deadline_item`, `_shipment_deadline_items`, `_resolve_deadline_recipient`; dùng `_chat_*` hiện có; không cần migration mới (tổng 13 migration).
- Test `tests/test_deadlines.py` 2 test; full **191 passed** SQLite & PostgreSQL (alembic check sạch).

## Tắt chat attachments (29/12/2026)

- Config `chat_attachments_enabled: bool = False` (`CHAT_ATTACHMENTS_ENABLED=false`); `POST /chat/attachments` 403; `_chat_attachment_for_send` 403 khi gửi `attachmentId`; chat chữ 1-1/nhóm + deadline reminders giữ nguyên; download tệp cũ vẫn cho phép theo quyền, inline chỉ whitelist ảnh raster an toàn, còn lại `attachment` + nosniff (SVG không inline).
- Test mới `test_chat_attachments_disabled_by_default`; full **191 passed** SQLite & PostgreSQL (13 migration, alembic check sạch).

## P1 phase 1–2 (30/12/2026)

- State machine `new→booking→docs→customs→transit→delivered→billed→closed` (strict next, closed locked, `POST /shipments/{id}/reopen` admin+reason+audit/event); business fields booking/quote_items/quote_amount/customs/invoice writable via PATCH (extra fields rejected); child guards for closed/deleted.
- Cutoff CFS/SI separate `cfs_done`/`si_done` + create endpoint + seed cut-05 fix; migration `3af741aab4de`; P0 backfill ops migration `b1f7c2e9a4d0`; outbox atomic claim/lease/retry (Codex). Full **191 passed** SQLite & PostgreSQL, 29 migrations.

### P1 hoàn tất (30/12/2026)

- Migration 17 `bf98ebfd4adf_approval_requested_by_id`; phê duyệt 2 cấp bắt buộc người duyệt khác/tắt tự duyệt/withdraw đúng quyền/expectedLevel; idempotency claim nguyên tử + UI key + Decimal/overpay; storage upload/delete/Gmail link transaction; full lifecycle test; outbox worker compose 30s. Tổng **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch), E2E 107/107.

## 15. Danh mục hãng tàu thủ công (30/12/2026)

- Seed 13 carrier (thêm MSCU/ONEY/HLCU/EGLV/YMLU/HMMU); `POST /carriers` thêm mã thủ công, uppercase, chặn trùng, audit; `ShipmentBase` nhận `carrier` khi tạo lô. Test `test_carriers_manual.py`; full **191 passed** SQLite/PostgreSQL.

## 16. Cảng/tuyến/FCL-LCL/dịch vụ/incoterm/danh bạ (30/12/2026)

- Migration 18 `e9d521855a18...` thêm `ports` và các cột shipment `origin/destination/origin_port_code/destination_port_code/containers/contact_id`; backfill route/mode/service cũ. `GET /ports`/`POST /ports`; validate cảng/contact; FCL container type+qty, LCL; service/incoterm allowlist; `modeSummary`. Test `test_ports_containers_origin.py`; full **191 passed** SQLite/PostgreSQL.

## 17. Operations label/scope (30/12/2026)

- Migration 19 `c4a7e2b9d1f0`: operations đổi nhãn generic Xuất khẩu/Nhập khẩu/Nội địa; staff demo `usr-002` được giao export+import. Full **191 passed** SQLite/PostgreSQL.

## 18. Must fixes POD/Container/Claims (31/12/2026)

- Migration 20 claims FK/version/reason, 21 document category, 22 notification shipment scope; claims API scoped + state machine/version/audit; POD category + workflow POD gate + delivered gate/admin exception; workflow run requires shipment/scope/active policy; closed guard for upload worker/email; notifications scoped; backup flush FK + ports. Full **191 passed** SQLite/PostgreSQL.

## 19. Should/Nice security/quality fixes (31/12/2026)

- Tracking production guard/checksum/rate limit/cache/ATD; OCR gate mock/required fields/rerun queue; rate quote container/effective/save draft; claim audit scope. Full **191 passed** SQLite/PostgreSQL.

## 20. P2 remaining: Vision/e-POD/tracking distributed (31/12/2026)

- Migration 23 vision shipment FK + e-POD fields; cached/global Traqo rate with optional Redis; full **191 passed** SQLite/PostgreSQL.

## 21. P2/P3 backlog batch 1 (31/12/2026)

- Real dates/ETA-ETD/null PATCH; Debit Note audit_history + re-audit; cutoff scan cfs/si/due window. Migration 24; full **191 passed** SQLite/PostgreSQL.

## 22. Quote engine P0 — đợt 1 (01/01/2027)

- Migration 25 (quotes/quote_lines/quote_versions/fx_rates); service `app/quotes.py`; API CRUD/duplicate/send/versions/fx; tests `test_quotes_p0.py`.
- Full backend 191 passed SQLite/PostgreSQL; alembic check sạch.

## 23. Quote engine P0 — đợt 3 (01/01/2027)

- Frontend: usePriceLibrary, QuoteIncotermMatrix, price library quick-add, E2E quote smoke; typecheck/build PASS.

## 24. P1 customs tools đợt 1 (01/01/2027)

- `customs.py`: tax profile, landed tax, rule engine, invoice text extraction; API + tests; full 191 passed.

## 25. Public quote requests đợt 2 (01/01/2027)

- Migration 26 public quote_requests; public POST + internal list/patch; notification; tests; full 191 passed.

## 26. P1 sales tools đợt 3 (01/01/2027)

- `/ai/parse-inquiry` regex parser + test; full 191 passed.

## 27. Workflow contract UI đợt 4 (01/01/2027)

- Migration 27 workflow contract fields; delete workflow run admin; test; full 191 passed.

## 28. Customer portal đợt 5 (01/01/2027)

- Migration 28 public_links; public token endpoints; tests; full 191 passed.

## 29. OCR approval đợt 6 (01/01/2027)

- Migration 29 OCR approval fields; approve-ocr endpoint; tests; full 191 passed.

## 30. SEO prerender public pages (02/01/2027)

- Frontend build: SSR/prerender `/site`, `/quote-request`, sitemap/robots/OG/hreflang; nginx static locations.

## 31. HS import + rule engine đợt 8 (02/01/2027)

- HS import admin endpoint; C/O eligibility; AD/safeguard; tests; full 191 passed.

## 32. OCR RHF edit + HS import UI đợt 9 (02/01/2027)

- Frontend OcrApproveModal + admin HS import card; frontend build/prerender PASS.

## 33. ECUS full HS dataset local (02/01/2027)

- Import `knowledge/ecus_hs_2026.xlsx` (gitignored) → `knowledge/ecus_hs.json` (~11.882 mã); test isolation via RAG_ECUS_FILE; full 191 passed.
