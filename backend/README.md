# TunForwarder — Backend API (FastAPI + SQLAlchemy 2 + PostgreSQL)

Backend cho MVP nội bộ TunForwarder: REST API cho 8 màn của frontend (`../frontend/`), seed dữ liệu mẫu, auth dev/OIDC và RBAC.

## Stack

- **FastAPI** + **SQLAlchemy 2.0** (ORM) + **Pydantic v2** (validate/alias camelCase)
- **PostgreSQL** (`psycopg` v3) cho production; **SQLite** cho chạy local/test nhanh (cùng models)
- **Auth**: `dev` (Bearer `dev-admin` / `dev-staff`) hoặc `oidc` (xác minh JWT bằng JWKS, hỗ trợ Keycloak)
- **PyJWT**, **httpx**, **uvicorn**, **pytest**

## Chạy nhanh (local, SQLite)

```bash
cd backend
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements.txt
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
- pytest full suite trên PostgreSQL: **52 passed** (dialect `postgresql`, schema tạo bằng Alembic 5 migration, gồm 8 test OIDC, hardening, backup, parity, 4 test đăng nhập dev, 12 test Traqo tracking & 3 test quản lý người dùng); SQLite vẫn **52 passed**.
- Backend + frontend E2E trên PostgreSQL: **ALL PASS (82/82)**, `/health` → `{"database":"postgresql"}`, gồm **trang đăng nhập /login**, **theo dõi container Traqo**, **trang quản lý người dùng `/users`** (tạo/cấp quyền/khoá/xoá + RBAC), phân trang server, 8 tab hồ sơ lô, upload/download/xoá tài liệu + OCR mô phỏng, duyệt 2 cấp + thông báo, thanh toán, lịch sử, thùng rác/khôi phục (RBAC), Debit Note/rate card CRUD, CSV danh bạ, focus trap modal, điều hướng bảng bằng bàn phím.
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
- **Đã kiểm chứng (26/12/2026):** SQLite & PostgreSQL (embedded pgserver): `upgrade head` → `alembic check` → `downgrade base` → `upgrade head` OK (5 migration: `b069103d5456_initial_schema` + `af4fb5b6ccbb_shipment_tabs_…` + `2092a8181de2_soft_delete_shipments_and_contacts` + `ab0407f55c0a_rate_cards_notifications_approval_` + `34afaf0031b3_users_table_for_admin_user_management`); pytest **25 passed** trên cả SQLite & PostgreSQL; backend start qua `entrypoint.sh` trên PostgreSQL + frontend E2E → **ALL PASS (49/49)**.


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
| `AUTH_MODE` | `dev` | `dev` hoặc `oidc` |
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
| POST | `/shipments/{id}/documents/{docId}/ocr` | user | Chạy lại OCR mô phỏng cho tài liệu |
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
| POST | `/workflows/{id}/run` | user | Chạy thử (tăng `runsToday`) |
| GET | `/vision-feeds` | user | 3 feed kiểm tra POD/container |

Dữ liệu trả về dùng **camelCase** (alias Pydantic), request body cũng nhận camelCase (và snake_case nhờ `populate_by_name`).

## Seed & dữ liệu mẫu

- `seed_data.json` là dữ liệu mẫu tĩnh của backend (nguồn gốc: bộ dữ liệu demo cũ, đã chuyển thành seed backend): 3 mảng vận hành, 5 cảnh báo, 9 hàng chờ, 5 cut-off, **60 lô hàng** (5 lô gốc + 55 lô sinh tự động để thử bảng ảo hoá), 17 liên hệ, 7 hãng tàu, 4 claim, 3 Debit Note, 6 workflow, 3 vision feed.
- `app/seed.py` nạp seed khi bảng `operations` trống. Muốn seed lại: xoá DB (`rm logiai.db`) rồi chạy lại.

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


## Test

```bash
cd backend
.venv/bin/python -m pytest -q     # 52 test: auth + đăng nhập dev (/auth/login), dashboard, shipments CRUD + RBAC + validate, phân trang/lọc/sort server, tab lô hàng (payments/tasks/approvals/documents/history), cutoffs, contacts, claims/debit/vision, workflows, soft-delete/trash/restore, OIDC JWT/JWKS/role, security headers/rate limit, backup/restore, CSV danh bạ, rate card, Debit Note CRUD, notifications, OCR, Traqo container tracking, quản lý người dùng, migrations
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

- **Người dùng & phân quyền:** tài khoản bảng `users` chỉ dùng cho `AUTH_MODE=dev`; phân quyền theo vai trò admin/staff (chưa có quyền chi tiết từng user); token `dev-{id}` không có danh sách thu hồi nên đổi mật khẩu không vô hiệu token cũ (khoá/xoá thì có).

- **Container tracking (Traqo Ocean)** là dịch vụ bên thứ ba: gói Free 4 slot/30 ngày, 30 req/phút, dữ liệu refresh ~12h/4h; sandbox/mock/offline chỉ để demo/test; key live lưu local trong `backend/.env` (không commit).

- Upload tài liệu đã có (local storage đã test; S3/MinIO code sẵn nhưng **chưa chạy thực tế**); audit log, thông báo (lưu DB, poll), OCR mô phỏng, Debit Note/rate card CRUD, CSV danh bạ, duyệt 2 cấp đã có; **OCR mới mô phỏng** (text trích regex; PDF/ảnh trả trường mẫu, cần người kiểm tra), chưa nối dịch vụ OCR thật; chưa tích hợp thật hãng tàu/hải quan/email/Zalo/push; import CSV tối đa 2 MB; duyệt nhiều cấp dùng chung quyền admin cho mọi cấp (chưa gán người duyệt riêng từng cấp).
- OIDC xác minh JWT/JWKS + RBAC đã test bằng RSA key tự sinh; **chưa chạy Keycloak/IdP thật** trong môi trường không Docker (realm + compose profile `oidc` + hướng dẫn đã sẵn).
- Xoá lô/liên hệ là **xoá mềm** → `GET /trash`, khôi phục bằng `POST .../restore` (admin); chưa có xoá vĩnh viễn/tự dọn thùng rác.
- Rate limit trong bộ nhớ 1 tiến trình (multi-worker cần Redis/API gateway); backup/restore JSON mức ứng dụng (không thay `pg_dump`/PITR); NĐ 13/2023 mới ở mức tài liệu; chưa test trình duyệt khác Chromium.
