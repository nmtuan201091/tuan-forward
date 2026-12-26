# Việc còn tồn — LogiAI OS

Cập nhật: **26/12/2026** (xong 6 mục nhóm ưu tiên cao + phần lớn nhóm nâng chất lượng: CI, code-split, responsive/contrast, a11y bàn phím/focus trap, logging/rate-limit/security headers/backup; còn feature parity: CSV/Debit Note/OCR/notification và cross-browser).
Đây là danh sách việc còn lại đã thống nhất với người dùng; đánh dấu `[x]` khi xong và ghi rõ đã kiểm chứng thế nào.

## Trạng thái hiện tại (đã có)

- **Demo tĩnh** `redesigned/` — Theme B “Bàn điều phối” + trục giờ cut-off 06:00–24:00, 8 màn vanilla JS, Phase 1.20.
- **Frontend MVP** `frontend/` — React 19 + Vite 6 + TypeScript strict + TanStack Query + TanStack Table v8/Virtual v3 + React Hook Form + Zod v4 + oidc-client-ts; **8/8 màn** đã chuyển; mock API + API thật; auth dev/OIDC; RBAC UI; E2E full-stack 26/26 PASS; ảnh `frontend/screenshots/`.
- **Backend MVP** `backend/` — FastAPI + SQLAlchemy 2 + Pydantic v2; 60 lô · 17 liên hệ · 7 hãng tàu · 4 claim · 3 Debit Note · 6 workflow · 5 cut-off · 3 feed; auth dev/OIDC JWKS; RBAC admin/staff; pytest 7 passed trên SQLite.
- **Docker** `docker-compose.yml` (db postgres:16 + api + web nginx) — mới viết cấu hình, **chưa chạy thực tế** vì môi trường phát triển không có Docker daemon/PostgreSQL server.

## Nhóm ưu tiên cao (làm lần lượt)

### 1. Chạy thật PostgreSQL + `docker compose up --build`, sửa lỗi phát sinh

- [x] Kiểm chứng backend + seed trên **PostgreSQL thật** — dùng `pgserver` embedded **PostgreSQL 16.2** (môi trường không có Docker/PostgreSQL server). Health trả `{"status":"ok","authMode":"dev","database":"postgresql"}`, `/shipments` trả đủ 60 lô.
- [x] Chạy pytest full suite trên PostgreSQL: `with_pg.py --fresh -- .venv/bin/python -m pytest -q` → **7 passed**, dialect `postgresql` (cùng bộ test với SQLite — SQLite vẫn 7 passed).
- [x] Chạy backend + frontend thật + E2E `frontend/scripts/e2e-check.cjs` trên PostgreSQL → **ALL PASS** (toàn bộ mutation tạo/sửa/xoá lô, liên hệ, cut-off, claim, Debit Note, workflow, RBAC, theme, mobile 390, 0 lỗi console).
- [x] Sửa lỗi phát sinh: schema/JSON/seed/UTF-8 chạy tốt trên PostgreSQL, không phải sửa model; đã sửa `backend/tests/conftest.py` để nhận `DATABASE_URL=postgresql...` có sẵn (trước đây luôn ép SQLite) và bổ sung `backend/scripts/with_pg.py`, `backend/requirements-dev.txt`, `.gitignore` (`.pgdata*/`, `backend/storage/`).
- [x] `docker compose config -q` → **exit 0** (hợp lệ). **Không chạy được `docker compose up --build`** tại môi trường này: `failed to connect to the docker API at unix:///var/run/docker.sock` — không có Docker daemon và không có sudo để bật `dockerd`. Cần chạy trên máy có Docker để nghiệm thu cuối.
- [x] Script tái sử dụng `backend/scripts/with_pg.py` + hướng dẫn trong `backend/README.md`; E2E local bằng SQLite/PG đã có lệnh rõ ràng.

### 2. Alembic migration

- [x] Thêm Alembic: `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/versions/b069103d5456_initial_schema.py` (11 bảng, autogenerate từ models; `alembic check` sạch drift trên cả SQLite & PostgreSQL).
- [x] `AUTO_CREATE_TABLES`: bỏ trống → SQLite `true` (dev/test), PostgreSQL `false`; startup kiểm tra bảng `operations` và báo lỗi rõ nếu DB chưa migrate khi tắt auto-create. Docker: `backend/entrypoint.sh` chạy `alembic upgrade head` rồi mới exec uvicorn; `Dockerfile` copy alembic + entrypoint; `docker-compose.yml` đặt `AUTO_CREATE_TABLES=false`.
- [x] Test upgrade/downgrade trên SQLite + PostgreSQL: `pytest` có thêm `tests/test_migrations.py` (SQLite upgrade → `alembic check` → downgrade base; startup fail rõ khi `AUTO_CREATE_TABLES=false` trên DB trống) → **9 passed** cả SQLite & PostgreSQL; trên PostgreSQL chạy thêm `upgrade head → check → downgrade base → upgrade head → pytest` OK; E2E full-stack qua `entrypoint.sh` trên PostgreSQL → **ALL PASS**; README/HANDOFF/QA-CHECKLIST cập nhật.

### 3. Phân trang/lọc/sort phía server cho `/shipments`

- [x] API `GET /shipments?page&pageSize&opsId&stage&q&sort&order` trả `{ items, total, page, pageSize, pages }` — mặc định `page=1, pageSize=30, sort=id, order=desc`; `sort` allowlist 8 trường (`id, customer, route, etd, eta, stage, invoiceAmount, owner`); `etd/eta` sort theo thời gian thật (dd/mm/yyyy → yyyymmdd); `q` tìm trên id/khách/tuyến/owner/cargo/booking/invoice; tham số sai → 422; page vượt cuối trả `items=[]` kèm `total/pages`.
- [x] Frontend `ShipmentsPage` dùng `useInfiniteQuery` + `placeholderData: keepPreviousData` + giữ **TanStack Virtual**; tự `fetchNextPage()` khi cuộn gần cuối + nút “Tải thêm”; debounce tìm kiếm 250ms; click tiêu đề cột → `manualSorting` gửi sort/order lên server; hiển thị “Tổng X lô · trang n/p” + “Hiển thị k/total lô”.
- [x] Mock API cập nhật phân trang/lọc/sort giống backend (cùng response shape); E2E `frontend/scripts/e2e-check.cjs` thêm check 30/36 → tải trang 2 36/36, tìm kiếm server `q=VinaTech` → 12 lô, sort `customer asc`; backend thêm `test_shipments_pagination_filter_sort`.
- [x] Kiểm thử: pytest **10 passed** trên SQLite & PostgreSQL (embedded, schema Alembic); E2E full-stack trên PostgreSQL qua `entrypoint.sh` → **29/29 PASS**, 0 lỗi console; chế độ mock (`vite preview`) kiểm tra pagination/search OK (30/36 → 36/36, q=VinaTech → 12 lô).

### 4. Hoàn thiện màn Lô hàng (các tab như demo) + upload tài liệu

- [x] **Tab hồ sơ lô hàng** (`ShipmentDetailPanel`): Tổng quan, Booking, Báo giá (bảng `quoteItems`), Hải quan, Hoá đơn & thanh toán (payments + form ghi thanh toán), Công việc & Duyệt (task + approval), Tài liệu (upload/download/xoá), Lịch sử (audit log của lô).
- [x] **API + UI:** `POST /shipments/:id/payments` (cập nhật `paidAmount` = tổng payments), `POST/PATCH/DELETE /shipments/:id/tasks`, `POST /shipments/:id/approvals` + `PATCH .../{approvalId}` (approved/rejected chỉ admin, withdrawn mọi user; 403/409 đúng), `POST/GET download/DELETE /shipments/:id/documents`, `GET /shipments/:id` trả `ShipmentDetailOut` (`quoteItems, payments, tasks, approvals, documents, history`), `GET /audit-logs?entityType&entityId&limit`; ghi audit log cho mọi thao tác (shipments, contacts, cutoffs, claim, debit, workflow…).
- [x] **Lưu tệp:** `app/storage.py` abstraction **local** (mặc định `STORAGE_DIR`, đã test) + **S3/MinIO** (boto3, `STORAGE_BACKEND=s3`, `S3_ENDPOINT_URL/BUCKET/REGION/ACCESS_KEY/SECRET_KEY`, tự tạo bucket, presigned URL trong `DocumentOut.presignedUrl`); upload multipart qua backend, download stream kèm Bearer + `Content-Disposition` (CORS expose header); giới hạn 10 MB (`MAX_UPLOAD_MB`), validate tệp rỗng (400) / quá cỡ (413). Thêm service `minio` (profile `s3`) + volume `apidata` vào docker-compose; `.env.example`, `.gitignore`.
- [x] **Migration:** thêm `af4fb5b6ccbb_shipment_tabs_payments_tasks_approvals_.py` (bảng `shipment_tasks`, `shipment_approvals`, `shipment_documents`, `audit_logs`; cột `shipments.quote_items`, `shipments.payments` JSON default `'[]'`) — `alembic upgrade head` + `alembic check` OK trên SQLite & PostgreSQL.
- [x] **Kiểm thử:** backend thêm `tests/test_shipment_tabs.py` (6 test: detail data, task CRUD, approval flow + RBAC, payment + paidAmount, upload/download/delete + size/empty + audit, audit-logs) → **16 passed** cả SQLite & PostgreSQL (embedded, schema Alembic). E2E full-stack PostgreSQL qua `entrypoint.sh` → **42/42 PASS** (thêm: 8 tab, quote 4 dòng, tờ khai hải quan, task thêm/tick/xoá, duyệt + staff thu hồi, thanh toán +5.000.000, upload multipart → download bytes + `Content-Disposition` → xoá, lịch sử, RBAC ẩn nút duyệt với staff, 0 lỗi console). Mock mode kiểm tra riêng: 8 tab, quote 4 dòng, thêm task, thanh toán, upload metadata, lịch sử → OK, 0 lỗi console. Ảnh `frontend/screenshots/shipment-detail-light.png`.
- [ ] Giới hạn: đường **S3/MinIO chưa test thực tế** (môi trường không Docker/MinIO) — mới test local storage; cần chạy thử `docker compose --profile s3 up` ở máy có Docker; mock mode không enforce RBAC duyệt (UI ẩn nút, backend thật mới chặn 403); chưa có sửa/xoá quote items/customs trên UI (chỉ hiển thị dữ liệu).

### 5. Audit log + soft-delete/thùng rác

- [x] **Audit log:** bảng `audit_logs` + ghi log **mọi mutation** (ai, lúc nào, làm gì, entity nào, detail) đã có từ #4 (`log_audit` trong main.py, `GET /audit-logs?entityType&entityId&limit`, tab **Lịch sử** trong hồ sơ lô); #5 bổ sung audit log cho xoá mềm & khôi phục (`Xoá lô hàng`/`Khôi phục lô hàng`, `Xoá liên hệ`/`Khôi phục liên hệ`, detail có `softDelete: true`, `deletedAt`).
- [x] **Soft-delete:** thêm cột `deleted_at` (nullable) cho `shipments` & `contacts` — migration **`2092a8181de2_soft_delete_shipments_and_contacts.py`**; `DELETE /shipments/:id` & `DELETE /contacts/:id` (admin) giờ là xoá mềm (giữ tasks/approvals/documents/payments/file để khôi phục). Danh sách + tìm kiếm + thống kê ẩn mục đã xoá; `GET /shipments/:id` & PATCH contact với mục đã xoá → 404.
- [x] **Thùng rác & khôi phục:** `GET /trash` → `{ shipments, contacts }` (kèm `deletedAt`); `POST /shipments/:id/restore` (admin), `POST /contacts/:id/restore` (admin) → 200 (409 nếu mục không nằm trong thùng rác, 403 với staff, 404 nếu không tồn tại); audit log ghi nhận xoá/khôi phục.
- [x] **Frontend:** trang **“Thùng rác”** (`/trash`, `TrashPage.tsx`) + link “Thùng rác” trong sidebar (icon mới) — 2 bảng lô hàng/liên hệ đã xoá kèm thời điểm xoá, nút **Khôi phục** chỉ hiện với admin (staff thấy “Chỉ Quản trị” + banner); mutation `useDeleteShipment/useDeleteContact` invalidate thêm `["trash"]`, hooks mới `useTrash`, `useRestoreShipment`, `useRestoreContact`; mock API mô phỏng xoá mềm/`/trash`/restore đúng như backend. E2E thêm luồng: xoá lô → thùng rác → staff không thấy nút khôi phục → admin khôi phục → lô active lại (`deletedAt: null`); xoá liên hệ → thùng rác → khôi phục → xuất hiện lại trong danh bạ → xoá lại (doanh sách về 17).
- [x] **Kiểm thử:** backend thêm `test_soft_delete_trash_restore` → pytest **17 passed** cả SQLite & PostgreSQL (embedded, schema Alembic 3 migration, `alembic check` sạch); E2E full-stack PostgreSQL qua `entrypoint.sh` → **49/49 PASS** (0 lỗi console); mock mode kiểm tra riêng xoá mềm → thùng rác → khôi phục (lưu ý: state mock là trong bộ nhớ nên F5/reload trang sẽ reset về seed).
- [ ] Giới hạn #5: mock mode reset state khi reload trang (backend thật lưu DB); thùng rác chưa có “xoá vĩnh viễn” (hard delete) hay tự dọn sau N ngày; audit log chưa có màn hình xem toàn cục trên UI (chỉ xem trong tab Lịch sử của lô + endpoint `/audit-logs`).

### 6. OIDC thật với Keycloak

- [x] **Keycloak service + realm export:** `deploy/keycloak/realm-logiai.json` (realm `logiai`; client `logiai-web` public + PKCE S256, redirect `http://localhost:8080/*` & `http://localhost:5173/*`, post-logout redirect; user `admin`/`admin` role **admin** & `staff`/`staff` role **staff**; protocol mapper `realm roles to claim roles` → claim `roles` trong ID/access token; audience mapper `aud=logiai-web`); service `keycloak` (`quay.io/keycloak/keycloak:26.0`, `start-dev --import-realm`, port `8081→8080`, mount realm) thêm vào docker-compose dưới profile `oidc`; hướng dẫn ở `deploy/keycloak/README.md`.
- [x] **Compose profile `oidc` + biến:** `docker compose --profile oidc config -q` hợp lệ; web build args `VITE_OIDC_AUTHORITY/CLIENT_ID/REDIRECT_URI` lấy từ env; API đã có `AUTH_MODE=oidc`, `OIDC_ISSUER`, `OIDC_AUDIENCE`, `OIDC_JWKS_URL` (nội bộ `http://keycloak:8080/.../certs`), `OIDC_ROLE_CLAIM`, `OIDC_ADMIN_ROLES`; frontend `AuthContext` dùng `oidc-client-ts` (Authorization Code + PKCE, `/auth/callback`, `RequireAuth`, role `roles`/`realm_access.roles`, `signoutRedirect`) — màn đăng nhập OIDC đã kiểm tra hiển thị khi đặt `VITE_OIDC_AUTHORITY` (không render app shell).
- [x] **Unit/integration test backend không cần IdP:** `tests/test_oidc.py` (8 test) sinh cặp khoá RSA, giả lập JWKS client + discovery → kiểm tra chữ ký, hết hạn, sai issuer/audience, map role từ `roles` & `realm_access.roles` (admin/staff/logistics-admin), `GET /me` trả `mode: oidc`, thiếu/sai token 401, **staff bị 403** ở endpoint admin, admin qua phân quyền → `pytest` **25 passed** cả SQLite & PostgreSQL.
- [ ] **Chưa chạy Keycloak thật:** môi trường không có Docker daemon → chưa `docker compose --profile oidc up --build`, chưa import realm/đăng nhập thật với Keycloak; cần máy có Docker để nghiệm thu cuối theo `deploy/keycloak/README.md` (nếu format import khác version, xem log container `keycloak`).

## Nhóm nâng chất lượng

- [x] **CI GitHub Actions** `deploy/ci/github-actions-ci.yml` (kích hoạt bằng `scripts/install-ci.sh` → copy vào `.github/workflows/ci.yml`; push file workflow cần token có scope `workflow`): job `backend` matrix SQLite + PostgreSQL service (`alembic upgrade head` → `alembic check` → pytest), job `frontend` (npm ci, typecheck, build), job `e2e` (cài Chromium bằng `browser-actions/setup-chrome`, backend SQLite + Alembic, Vite dev dùng API thật, chạy E2E, upload ảnh), step validate `docker compose config` cho cả profile `oidc`/`s3`. YAML đã kiểm bằng PyYAML; (chưa chạy trên GitHub runner thật vì môi trường này không có Actions — nhưng các lệnh tương ứng đã chạy local PASS).
- [x] **Code-split + ErrorBoundary:** 9 trang dùng `React.lazy` + `Suspense` (mỗi màn 1 chunk: 3.8–34 kB); `manualChunks` tách vendor: vendor-react ~224 kB, vendor ~227 kB, index ~144 kB, vendor-router ~93 kB, vendor-oidc ~68 kB, vendor-query ~42 kB — **hết cảnh báo chunk >500 kB**; thêm `ErrorBoundary` (root + theo route, key theo pathname, nút Thử lại/Tải lại).
- [x] **Responsive/contrast/a11y:** viết 2 script QA mới chạy Chromium thật: `frontend/scripts/qa-responsive.cjs` → 9 route × 2 theme × 3 viewport (1440/1280/390) = **54/54 PASS** (không tràn ngang cấp trang); `frontend/scripts/qa-contrast.cjs` → 9 route × 2 theme = **18/18, 0 phần tử dưới AA** (ước lượng computed style 4.5:1 / 3:1 chữ lớn). **Modal focus trap** (focus vào trong khi mở, Tab/Shift+Tab kẹp trong modal, Esc đóng, trả focus về nút mở); **bàn phím cho bảng ảo hoá** (↑/↓ chọn dòng, Home/End, mở hồ sơ lô theo dòng) — thêm 2 check vào E2E.
- [ ] **Feature parity còn lại (chưa làm):** import/export CSV danh bạ; CRUD Debit Note + rate card; OCR chứng từ (upload tài liệu đã có từ #4); notification + duyệt 2 cấp như bản demo.
- [x] **Hardening backend:** structured access log JSON (`logiai.access`: ts, request_id, method, path, status, duration_ms, client) + header `X-Request-ID`; security headers (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, CSP `default-src 'none'` cho API, miễn `/docs`/`/openapi.json`); rate limit cửa sổ 60s theo IP trong bộ nhớ (mặc định 300 req/phút, upload tài liệu 30/phút; 429 + `Retry-After`); `scripts/backup.py` + `app/backup.py` dump/restore JSON 15 bảng + copy/khôi phục thư mục storage local (cập nhật sequence `audit_logs.id` cho PostgreSQL); bổ sung ghi chú NĐ 13/2023 (tối thiểu hoá dữ liệu, mã hoá, lưu trữ/xoá, DPIA — mức khuyến nghị, chưa chứng nhận). Test: `tests/test_hardening.py` + `tests/test_backup.py` → pytest **28 passed** cả SQLite & PostgreSQL (SQLite + PG service); E2E PostgreSQL qua entrypoint **51/51 PASS**; `qa-responsive`/`qa-contrast` PASS.
- [ ] **Test Firefox/Safari/Edge thật; screen reader:** mới chạy Chromium headless; chưa test trình duyệt khác hoặc screen reader (NVDA/VoiceOver).

## Nhóm tích hợp thật (cần tài khoản/API của bạn)

- [ ] OCR chứng từ: PaddleOCR / Document AI + human-in-the-loop.
- [ ] Tracking hãng tàu: AIS/aggregator (ShipsGo/Portcast/Datalastic/AISStream…).
- [ ] Email Gmail API / Microsoft Graph; Zalo OA.
- [ ] Kế toán MISA/Fast/Odoo; hoá đơn điện tử; chữ ký số/ePOD.
- [ ] Hải quan VNACCS/ECUS qua phần mềm/đại lý được cấp phép (không có API công khai).
- [ ] Workflow engine thật + thông báo realtime (SSE/WebSocket) thay cho “chạy thử mô phỏng”.

## Giới hạn môi trường hiện tại (ghi nhớ)

- Không có Docker daemon (`/var/run/docker.sock` không tồn tại, không có sudo để bật `dockerd`) → **không chạy được `docker compose up --build`** tại đây; chỉ validate được `docker compose config`. PostgreSQL thật kiểm tra bằng `pgserver` (embedded PostgreSQL).
- Chưa có IdP OIDC/Keycloak thật; OIDC mới test logic verify JWT + màn đăng nhập.
- Không có S3/MinIO thật; upload tài liệu sẽ test bằng local storage trước.
- Chưa có tài khoản/API bên thứ ba (hãng tàu, Gmail, Zalo, kế toán, hải quan).
