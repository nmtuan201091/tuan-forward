# Việc còn tồn — TunForwarder

Cập nhật: **31/12/2026** (bổ sung mục "Còn tồn sau đối chiếu goskyvn + vnhscode" cuối file — backlog nâng cấp theo nền **React**; trước đó: RAG hybrid BM25 + embedding/vector in-memory + ingest ECUS CSV/TSV/JSON/XLSX, i18n toàn giao diện VI/EN, production hardening: outbox bền, Idempotency-Key, Redis pub/sub tùy chọn, backup scheduler, `/ready`/`/metrics`, migration 10; OCR Tesseract local, tra cứu mã HS, POC RAG, workflow engine + SSE, Gmail POC, CI, backup, feature parity, `/login`, `/users`; còn cross-browser/screen reader, nghiệm thu Docker/Keycloak/S3/Redis thật, vector DB chuyên dụng).

> Tiếp tục trên Windows + danh sách việc còn tồn dạng bàn giao (baseline test, Gmail thật, CI/CD, RAG, Docker…): **[TIEP-TUC-WINDOWS.md](TIEP-TUC-WINDOWS.md)**. Hướng dẫn Gmail: **[GMAIL.md](GMAIL.md)**.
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

- [x] **Keycloak service + realm export:** `deploy/keycloak/realm-tunforwarder.json` (realm `tunforwarder`; client `tunforwarder-web` public + PKCE S256, redirect `http://localhost:8080/*` & `http://localhost:5173/*`, post-logout redirect; user `admin`/`123456` role **admin** & `user`/`123456` role **staff**; protocol mapper `realm roles to claim roles` → claim `roles` trong ID/access token; audience mapper `aud=tunforwarder-web`); service `keycloak` (`quay.io/keycloak/keycloak:26.0`, `start-dev --import-realm`, port `8081→8080`, mount realm) thêm vào docker-compose dưới profile `oidc`; hướng dẫn ở `deploy/keycloak/README.md`.
- [x] **Compose profile `oidc` + biến:** `docker compose --profile oidc config -q` hợp lệ; web build args `VITE_OIDC_AUTHORITY/CLIENT_ID/REDIRECT_URI` lấy từ env; API đã có `AUTH_MODE=oidc`, `OIDC_ISSUER`, `OIDC_AUDIENCE`, `OIDC_JWKS_URL` (nội bộ `http://keycloak:8080/.../certs`), `OIDC_ROLE_CLAIM`, `OIDC_ADMIN_ROLES`; frontend `AuthContext` dùng `oidc-client-ts` (Authorization Code + PKCE, `/auth/callback`, `RequireAuth`, role `roles`/`realm_access.roles`, `signoutRedirect`) — màn đăng nhập OIDC đã kiểm tra hiển thị khi đặt `VITE_OIDC_AUTHORITY` (không render app shell).
- [x] **Unit/integration test backend không cần IdP:** `tests/test_oidc.py` (8 test) sinh cặp khoá RSA, giả lập JWKS client + discovery → kiểm tra chữ ký, hết hạn, sai issuer/audience, map role từ `roles` & `realm_access.roles` (admin/staff/logistics-admin), `GET /me` trả `mode: oidc`, thiếu/sai token 401, **staff bị 403** ở endpoint admin, admin qua phân quyền → `pytest` **25 passed** cả SQLite & PostgreSQL.
- [ ] **Chưa chạy Keycloak thật:** môi trường không có Docker daemon → chưa `docker compose --profile oidc up --build`, chưa import realm/đăng nhập thật với Keycloak; cần máy có Docker để nghiệm thu cuối theo `deploy/keycloak/README.md` (nếu format import khác version, xem log container `keycloak`).

## Nhóm nâng chất lượng

- [x] **CI GitHub Actions** `deploy/ci/github-actions-ci.yml` (kích hoạt bằng `scripts/install-ci.sh` → copy vào `.github/workflows/ci.yml`; push file workflow cần token có scope `workflow`): job `backend` matrix SQLite + PostgreSQL service (`alembic upgrade head` → `alembic check` → pytest), job `frontend` (npm ci, typecheck, build), job `e2e` (cài Chromium bằng `browser-actions/setup-chrome`, backend SQLite + Alembic, Vite dev dùng API thật, chạy E2E, upload ảnh), step validate `docker compose config` cho cả profile `oidc`/`s3`. YAML đã kiểm bằng PyYAML; (chưa chạy trên GitHub runner thật vì môi trường này không có Actions — nhưng các lệnh tương ứng đã chạy local PASS).
- [x] **Code-split + ErrorBoundary:** 9 trang dùng `React.lazy` + `Suspense` (mỗi màn 1 chunk: 3.8–34 kB); `manualChunks` tách vendor: vendor-react ~224 kB, vendor ~227 kB, index ~144 kB, vendor-router ~93 kB, vendor-oidc ~68 kB, vendor-query ~42 kB — **hết cảnh báo chunk >500 kB**; thêm `ErrorBoundary` (root + theo route, key theo pathname, nút Thử lại/Tải lại).
- [x] **Responsive/contrast/a11y:** viết 2 script QA mới chạy Chromium thật: `frontend/scripts/qa-responsive.cjs` → 9 route × 2 theme × 3 viewport (1440/1280/390) = **54/54 PASS** (không tràn ngang cấp trang); `frontend/scripts/qa-contrast.cjs` → 9 route × 2 theme = **18/18, 0 phần tử dưới AA** (ước lượng computed style 4.5:1 / 3:1 chữ lớn). **Modal focus trap** (focus vào trong khi mở, Tab/Shift+Tab kẹp trong modal, Esc đóng, trả focus về nút mở); **bàn phím cho bảng ảo hoá** (↑/↓ chọn dòng, Home/End, mở hồ sơ lô theo dòng) — thêm 2 check vào E2E.
- [x] **CSV danh bạ:** `GET /contacts/export` (UTF-8 có BOM, cột đầy đủ, `tags`/`relatedShipments` phân tách `;`) + `POST /contacts/import` (multipart, tối đa 2 MB, upsert theo email, mỗi dòng lỗi báo riêng, audit log `Nhập CSV liên hệ`); FE nút **Nhập CSV/Xuất CSV** + banner kết quả (thêm/cập nhật/bỏ qua + dòng lỗi); mock API có `mockDownload` và import CSV phía client.
- [x] **CRUD Debit Note + rate card:** `POST/PATCH/DELETE /debit-notes` (tính `billedAmountM`/`aiVerifiedAmountM`/`discrepancyM`, `diffM`/`severity` từng dòng, sửa items → reset `pending_audit`; xoá admin), modal Tạo/Sửa (dòng phí động, xem trước chênh lệch) + nút Xoá trên AuditPage; bảng `rate_cards` (8 mẫu seed) + `GET/POST/PATCH/DELETE /rate-cards` (thêm/sửa/xoá admin, staff 403), UI bảng rate card + modal CRUD (admin).
- [x] **OCR chứng từ — Tesseract local (thật, 27/12/2026; trước đây mô phỏng):** cột `ocr_status`/`ocr_confidence`/`ocr_fields` trên `shipment_documents`; upload tài liệu tự chạy `app/ocr.py` (tệp text: regex `Invoice No`, `HS Code`, `Gross Weight`, `Total Value`, `Cartons`; PDF/ảnh: trường mẫu theo tên/loại tệp, độ tin cậy thấp) + `POST /shipments/:id/documents/:docId/ocr` chạy lại; UI hiển thị trường + độ tin cậy + nhãn **“OCR mô phỏng — cần người kiểm tra”**; ghi audit `Chạy OCR tài liệu`. **Chưa nối dịch vụ OCR thật** (Tesseract/Google Vision…) — cần lazy khi tích hợp thật.
- [x] **Thông báo + duyệt 2 cấp:** bảng `notifications` (seed 4 mẫu), `GET /notifications` (lọc theo role `all`/`admin`/`staff`), `PATCH /notifications/:id`, `POST /notifications/read-all`; tự sinh thông báo khi tạo yêu cầu duyệt, duyệt từng cấp, duyệt đủ cấp, từ chối, thu hồi. `shipment_approvals` thêm `approved_level` + `decisions` JSON; duyệt đủ `level` cấp mới `approved` (vd. yêu cầu mẫu `ap-201-2` cần 2 cấp: duyệt cấp 1/2 vẫn `pending`, cấp 2/2 → `approved`); FE hiển thị tiến độ `Đã duyệt x/y`, nút `Duyệt cấp x/y`, lịch sử quyết định (cấp, người, giờ, ý kiến); topbar thêm **chuông thông báo** (badge chưa đọc, panel, đọc từng cái/Đọc tất cả, poll 30s).
- [x] **Migration + kiểm thử:** migration **`ab0407f55c0a_rate_cards_notifications_approval_.py`** (bảng `rate_cards`, `notifications`; cột `approved_level`, `decisions`, `ocr_*`); thêm `tests/test_parity.py` (CSV, rate card, Debit Note CRUD, thông báo, OCR) + cập nhật test duyệt nhiều cấp → **pytest 33 passed** cả SQLite & PostgreSQL (Alembic 4 migration, `alembic check` sạch); E2E PostgreSQL qua `entrypoint.sh` → **65/65 PASS** (thêm 14 check: duyệt 2 cấp, OCR + chạy lại, Debit Note tạo/sửa/xoá, rate card tạo/sửa/xoá, xuất/nhập CSV, thông báo đọc tất cả); mock mode kiểm riêng thông báo, tạo Debit Note, CSV → OK, 0 lỗi console; `qa-responsive` 54/54 & `qa-contrast` 18/18 vẫn PASS.
- [x] **Trang đăng nhập `/login` (bổ sung):** route riêng (lazy không áp dụng — tải ngay), chưa đăng nhập bị `RequireAuth` chuyển hướng về `/login` (cả dev lẫn OIDC); giao diện 2 cột (hero giới thiệu + card đăng nhập), responsive 390, light/dark, toggle hiện/ẩn mật khẩu, "Ghi nhớ đăng nhập" (localStorage vs sessionStorage), validate rỗng phía client, lỗi 401 hiển thị từ backend, nút **Tài khoản demo** điền nhanh `admin`/`123456` & `user`/`123456`, nút **Đăng xuất** ở sidebar (dev + OIDC). Backend: `POST /auth/login` (chỉ `AUTH_MODE=dev`; username hoặc email demo; `secrets.compare_digest`; 401 "Sai tài khoản hoặc mật khẩu."; 400 khi `AUTH_MODE=oidc`; rate limit riêng **10/phút/IP**; audit `Đăng nhập`), `DEV_ADMIN_PASSWORD`/`DEV_USER_PASSWORD`, `RATE_LIMIT_LOGIN_PER_MINUTE`. OIDC mode: `/login` ẩn form mật khẩu, hiện thông báo SSO + nút **“Đăng nhập với Keycloak (SSO)”** (`signinRedirect`), `/auth/callback` lỗi có link quay lại `/login`. Mock API có `POST /auth/login` tương ứng; AuthContext lưu token theo "ghi nhớ", `switchDevUser` đồng bộ token + role, logout xoá token quay về `/login`. **Kiểm thử:** `tests/test_auth_login.py` (4 test: admin/staff/email, sai mật khẩu/validate/audit, chặn khi OIDC, rate limit 429) → pytest **37 passed** cả SQLite & PostgreSQL; E2E PostgreSQL **73/73 PASS** (8 check login: redirect, validate rỗng, sai mật khẩu 401, hiện/ẩn mật khẩu, điền nhanh demo, đăng nhập admin, đăng xuất, đăng nhập staff); `qa-responsive` **60/60** & `qa-contrast` **20/20** (thêm trang `/login`); kiểm riêng mock mode (sai mật khẩu, admin login, logout) và OIDC mode (form ẩn, nút SSO hiển thị) → OK, 0 lỗi console. **Giới hạn:** dev login dùng mật khẩu demo tĩnh (phù hợp mô phỏng, production dùng OIDC); chưa có đăng ký/quên mật khẩu/refresh token cho dev; chưa chạy đăng nhập thật với Keycloak (chờ máy có Docker).
- [x] **Trang quản lý người dùng `/users` (admin):** bảng `users` (migration `34afaf0031b3_users_table_for_admin_user_management`, PBKDF2-HMAC-SHA256, seed `usr-001 admin` & `usr-002 user` mật khẩu 123456) + API admin `GET/POST /users`, `PATCH/DELETE /users/{id}` (staff 403; chặn tự hạ quyền/tự khoá/tự xoá; giữ ≥1 Quản trị hoạt động; trùng username/email 409; không trả password hash; audit Tạo/Cập nhật/Xoá người dùng); `/auth/login` tra DB → token `dev-{id}` (alias cũ `dev-admin`/`dev-staff` vẫn hỗ trợ), khoá/xoá → 401 ngay, đổi vai trò phản ánh ngay; Frontend trang **Người dùng & phân quyền** (`/users`, menu chỉ hiện với admin, staff thấy “Không có quyền truy cập”), modal thêm/sửa (username, họ tên, email, vai trò, mật khẩu, trạng thái), khoá/mở khoá, xoá, **ma trận phân quyền theo vai trò**; mock API `/users` + đăng nhập theo state; `AuthContext` lưu token + profile user từ server (tài khoản mới hiển thị đúng tên/vai trò); test `tests/test_users_admin.py` (3 test: list/RBAC, tạo/đăng nhập/cấp quyền/khoá/xoá/audit, self-protection & admin cuối cùng) + cập nhật `test_auth_login` → pytest **52 passed** SQLite & PostgreSQL (5 migration); E2E **82/82 PASS** (7 check mới: danh sách+ma trận, tạo user, cấp admin, đăng nhập user mới, khoá→401, xoá, staff 403/không thấy menu); mock probe users CRUD OK; `qa-responsive` **66/66** & `qa-contrast` **22/22** (thêm `/users`); ảnh `users-light.png`/`trash-light.png`. **Giới hạn:** tài khoản cục bộ chỉ cho `AUTH_MODE=dev` (OIDC quản lý trên IdP); phân quyền theo vai trò admin/staff (chưa có quyền chi tiết từng user); token `dev-{id}` không có bảng phiên → đổi mật khẩu không thu hồi token cũ (khoá/xoá thì có).
- [x] **Tra cứu mã HS — mô tả hàng hoá, chính sách & danh mục chứng từ (VI/EN):** backend `app/hs_catalog.py` + `GET /hs-codes` (danh mục mẫu 12 mã: 5 mã seed `8544.42.00`, `6201.92.00`, `9403.60.00`, `5208.12.00`, `8708.99.00` + 7 mã minh hoạ chính sách: gỗ xẻ, đồ chơi trẻ em, thuốc lá, thuốc, laptop, áo phông, xe ô tô) & `GET /hs-codes/{hs_code}` (nhận 6/8 số, nhiều định dạng; trả mô tả/chính sách/ghi chú VI+EN, `documents` song ngữ có `required` + ghi chú “Bắt buộc/Khi cần”, `source` + `sourceUrl` ECUS; mã lạ → `found: false` + danh mục chứng từ cơ bản; sai định dạng → 422). Nguồn tham khảo Biểu thuế XNK 2026 (ECUS `help.ecus.net.vn` — trang tĩnh, không có API công khai, chưa đồng bộ tự động; disclaimer đối chiếu quy định hiện hành). Frontend tab **Hải quan** có `HsCodeCard` (tự tra mã HS của lô, ô tra mã khác có datalist 12 mã, hiển thị mô tả/chính sách/chứng từ, link ECUS) + **toggle VI/EN** cho nội dung HS/chứng từ (lưu `logiai-frontend-lang`, đổi `<html lang>`); mock API + `src/data/hsCatalog.ts`; test `tests/test_hs_codes.py` (4 test) → pytest **67 passed** SQLite & PostgreSQL; E2E **89/89 PASS** (5 check mới: auto-load HS 8544.42.00 + chứng từ, VI/EN toggle, tra 6201.92.00, mã lạ fallback, mã sai validate); mock mode probe OK. **Lưu ý:** toàn bộ giao diện hiện vẫn tiếng Việt — **chưa có đổi ngôn ngữ toàn app (i18n)**; toggle VI/EN mới áp dụng cho nội dung HS & danh mục chứng từ (dữ liệu song ngữ sẵn sàng để mở rộng).
- [x] **POC RAG nội bộ — hỏi đáp chứng từ & chính sách (miễn phí, offline, 27/12/2026):** backend `app/rag.py` + `backend/knowledge/*.md` (3 tài liệu chính sách VI/EN) + 12 mã HS mẫu → chia chunk theo section (~800 ký tự), **BM25 lexical** hỗ trợ tiếng Việt không dấu (fold dấu), boost khớp chính xác mã HS; `POST /knowledge/ask` trả lời **trích xuất** (`mode: extractive`) 3 nguồn đầu kèm `citations[]` (id, kind, title, source, code, score, snippet) + disclaimer; câu hỏi không liên quan → thông báo không tìm thấy; hỗ trợ `lang: vi|en`; **LLM tuỳ chọn** OpenAI-compatible/Ollama qua `RAG_LLM_BASE_URL`+`RAG_LLM_MODEL` (lỗi → fallback extractive), chưa cấu hình → ghi chú POC; `GET /knowledge/search`, `GET /knowledge/stats`, `POST /knowledge/reindex` (admin). Frontend `RagAskCard` trong tab Hải quan (câu hỏi gợi ý, textarea `#rag-question`, badge mode, danh sách trích dẫn, dùng chung toggle VI/EN `useLang`); mock RAG `src/data/ragMock.ts` + mock API; test `tests/test_rag.py` **8 test** → pytest **75 passed** SQLite & PostgreSQL; E2E **92/92 PASS** (3 check mới: hỏi VI → 6201.92.00 + C/O + citations + mode trích xuất; hỏi EN → đồ chơi 9503.00.00 + citations; câu hỏi không liên quan → không citation); mock probe RAG OK. **Giới hạn POC:** chưa embedding/vector DB (Chroma/FAISS/pgvector) hay rerank; kho tri thức mẫu nhỏ (12 HS + 3 policy docs), chưa ingest toàn bộ ECUS/lịch sử lô/chứng từ khách; chưa cấu hình LLM mặc định; chỉ hỗ trợ tham khảo, cần người kiểm tra & đối chiếu quy định. *Việc tiếp theo:* CI/CD tự động ingest ECUS/regulations → reindex RAG, embedding local + pgvector/FAISS, LLM local (Ollama) cho câu trả lời tự nhiên, gợi ý mã HS từ mô tả hàng.
- [x] **Codex review round 2 merged vào main (28/12/2026):** rebase + merge nhánh `backup/review-518c042` lên outbox/scheduler/i18n/hybrid RAG/production hardening; toàn bộ fix backend/frontend của review round 2 đã vào main (Gmail TLS/allowlist/dev-auth guard/durable intake, SQLite SAVEPOINT BEGIN, realtime outer-commit publish, SSE revalidate token/role, upload OCR worker thread, SQLite auto-columns, ETA/Debit event transition, OCR pdftotext trước Tesseract + UTF-8 + scale-to + quality gate, storage cleanup, RAG chặn mã HS lạ + lock, sửa HS 5208.12.00; GmailCard/WorkflowsPage/SSE/HS/RAG/lang/mock fixes). Kết quả: pytest **118 passed** SQLite & PostgreSQL (10 migration, alembic check sạch), frontend typecheck/build PASS, **E2E 99/99 ALL PASS qua Docker**, **QA responsive 66/66 & contrast 22/22 ALL PASS**, Docker stack `db/api/web` healthy (đã sửa Dockerfile copy knowledge cho RAG policyDocs=19, compose forward GMAIL_*/RAG_*/TRAQO_*/scheduler/outbox/redis/backup, E2E check >=2 bước cho workflow đầu tiên 2 bước).
- [ ] **Việc còn tồn sau review round 2:** test Gmail thật trên Docker (cần App Password/OAuth2 của bạn; thêm `GMAIL_ALLOW_DEV_AUTH=true` cho local dev + `GMAIL_ALLOWED_SENDERS`), Keycloak/S3 profile thật trên Docker, Redis pub/sub thật + lease phân tán outbox/scheduler, sandbox CPU/RAM OCR, backfill created_epoch, sort email_intake theo epoch, retry/gán lại email unmatched/rejected/processing, Gmail IDLE, email khách từ Danh bạ cho send_email, semantic embedding/LLM thật, CI/CD deploy thật, test Firefox/Safari/Edge & screen reader.
- [ ] **Giới hạn feature parity:** OCR Tesseract local đã thật cho ảnh/PDF scan in rõ (chưa có OCR thương mại/LLM cho bảng biểu phức tạp; thiếu binary/ngôn ngữ thì fallback mô phỏng); import CSV tối đa 2 MB, không hỗ trợ cột tuỳ biến ngoài schema; thông báo realtime SSE in-process; gửi email qua Gmail connector khi cấu hình (chưa Zalo/SMS/push), lọc theo role đơn giản; duyệt nhiều cấp dùng chung quyền admin cho mọi cấp (chưa gán người duyệt riêng từng cấp); Debit Note vẫn đối soát theo mô hình mẫu (chưa nối bảng giá hãng tàu thật).
- [x] **Hardening backend:** structured access log JSON (`logiai.access`: ts, request_id, method, path, status, duration_ms, client) + header `X-Request-ID`; security headers (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, CSP `default-src 'none'` cho API, miễn `/docs`/`/openapi.json`); rate limit cửa sổ 60s theo IP trong bộ nhớ (mặc định 300 req/phút, upload tài liệu 30/phút; 429 + `Retry-After`); `scripts/backup.py` + `app/backup.py` dump/restore JSON 15 bảng + copy/khôi phục thư mục storage local (cập nhật sequence `audit_logs.id` cho PostgreSQL); bổ sung ghi chú NĐ 13/2023 (tối thiểu hoá dữ liệu, mã hoá, lưu trữ/xoá, DPIA — mức khuyến nghị, chưa chứng nhận). Test: `tests/test_hardening.py` + `tests/test_backup.py` → pytest **28 passed** cả SQLite & PostgreSQL (SQLite + PG service); E2E PostgreSQL qua entrypoint **51/51 PASS**; `qa-responsive`/`qa-contrast` PASS.
- [ ] **Test Firefox/Safari/Edge thật; screen reader:** mới chạy Chromium headless; chưa test trình duyệt khác hoặc screen reader (NVDA/VoiceOver).

## Nhóm tích hợp thật (cần tài khoản/API của bạn)

- [x] **OCR chứng từ — Tesseract local (miễn phí, offline):** `app/ocr.py` dùng Tesseract thật (TSV → text + confidence) cho ảnh, `pdftotext` cho PDF có lớp text, `pdftoppm` + Tesseract cho PDF scan (tối đa `OCR_PDF_MAX_PAGES`); hỗ trợ `vie+eng` (thiếu ngôn ngữ thì dùng ngôn ngữ có sẵn + ghi chú); thiếu binary/ngôn ngữ/tệp lỗi → fallback mock minh bạch. Trích trường `Số hoá đơn`, `HS Code`, `Trọng lượng gộp`, `Tổng giá trị`, `Số kiện`, `Số B/L`, `Số container`, `Văn bản OCR (trích)`; metadata `ocr_provider` (migration `2d976952cefc_document_ocr_provider`) + `DocumentOut.ocrProvider`; UI badge theo provider (OCR Tesseract (local) / OCR PDF text / OCR văn bản / OCR mô phỏng) + độ tin cậy + nhãn cần người kiểm tra. Cài: `apt tesseract-ocr tesseract-ocr-vie poppler-utils` hoặc `backend/scripts/setup_tesseract.py` (tải `vie.traineddata` vào `backend/tessdata/` gitignored); Dockerfile đã cài Tesseract + poppler + tiếng Việt; `OCR_PROVIDER`/`OCR_LANGS`/`OCR_PSD…` env. Test `tests/test_ocr_tesseract.py` 11 test (ảnh thật, PDF scan thật, PDF text, fallback, API) → pytest **63 passed** SQLite & PostgreSQL (6 migration); E2E **84/84 PASS** (fixture `scripts/fixtures/ocr-invoice.png` → provider `tesseract`, trích `INV-E2E-001`); chưa nối OCR thương mại/LLM cho bảng phức tạp — vẫn human-in-the-loop.
- [x] **Theo dõi container — Traqo Ocean API** (`traqocontainer.com`): backend `GET /tracking/containers/{number}?sealine=SCAC` + `app/tracking.py` (live khi có `TRAQO_API_KEY`; sandbox không key khi rỗng; fallback mô phỏng cục bộ khi sandbox lỗi mạng; cache 600s; map lỗi 404/402/429/502; validate ISO 6346 & SCAC); Frontend ô **Theo dõi container** trên Dashboard (trạng thái, tuyến, ETA/ATA, container, địa điểm, voyage plan, badge LIVE/SANDBOX/OFFLINE/MOCK); key live đặt trong `backend/.env` (gitignore, không commit) — gói Free Traqo: 4 shipment slot/30 ngày, 30 req/phút, dữ liệu refresh ~12h/4h (không realtime, nguồn bên thứ ba); kiểm thử: 12 test `tests/test_tracking.py` (sandbox/live/cache/validate/lỗi upstream/offline fallback/force sandbox) → pytest **49 passed** SQLite & PostgreSQL; E2E **75/75 PASS**; `qa-responsive` & `qa-contrast` PASS.
- [x] **Gmail connector POC — IMAP nhận chứng từ + SMTP gửi email (27/12/2026):** `backend/app/gmail.py` + `backend/app/document_ingest.py` (tách tạo `ShipmentDocument` dùng chung web/Gmail: lưu storage, OCR Tesseract, audit `Tải lên tài liệu` source=gmail); xác thực **App Password** (GMAIL_ADDRESS + GMAIL_APP_PASSWORD, cần 2FA + bật IMAP) hoặc **OAuth2 XOAUTH2** (GMAIL_OAUTH_CLIENT_ID/SECRET/REFRESH_TOKEN, tự refresh token); IMAP SSL `imap.gmail.com:993` / SMTP SSL `smtp.gmail.com:465`. Intake: quét `UNSEEN` trong `GMAIL_INTAKE_FOLDER` tối đa `GMAIL_MAX_MESSAGES`, khớp mã lô `SHP-xxxxxx`/`IMP-xxxxxx` trong tiêu đề + nội dung + tên tệp hoặc `GMAIL_DEFAULT_SHIPMENT`; tệp đính kèm (≤ `MAX_UPLOAD_MB`) → tài liệu lô + OCR + audit + workflow event `document.uploaded`; bảng `email_intake` (migration `362823eb3ad6_gmail_email_intake`) chống trùng theo `Message-ID`, lưu status imported/unmatched/ignored/failed + attachments/documents/error/times; email không khớp lô → `unmatched` + notification “Email chứng từ chưa gắn lô” (không nhập bừa); email xử lý xong đánh dấu `\Seen`. Poll nền trong lifespan khi `GMAIL_POLL_SECONDS>0` (tối thiểu 10s) hoặc quét tay `POST /email/sync`; SMTP `POST /email/send` (admin) + workflow action thứ 9 `send_email` (lwf-prealert gửi tới `GMAIL_OPS_EMAIL`, chưa cấu hình → skipped); API `GET /email/status` (không lộ secret), `GET /email/intake`, `POST /email/test-connection` (admin); chưa cấu hình → 503 với thông báo rõ. UI `GmailCard` đầu trang `/workflows`: trạng thái, tài khoản, kiểu xác thực, chế độ quét, nút Đồng bộ/Kiểm tra/Gửi email thử (admin), bảng Email Gmail gần đây; mock API có 2 email mẫu + sync/test/send mẫu. Sửa xếp hạng lịch sử workflow cùng giây bằng `workflow_runs.created_epoch` (migration `de6984919532_workflow_run_ordering`, tổng **9 migration**); `ensure_workflow_defs` đồng bộ steps theo defs mới (thêm bước send_email lwf-prealert). Test `tests/test_gmail.py` **8 test** (fake IMAP/SMTP, chưa gọi Gmail thật): parse MIME VI + đính kèm; status/403/422/503; không lộ secret + OAuth2 mode; sync nhập tệp → OCR/workflow/notify/audit + dedupe; unmatched + thông báo + default shipment; SMTP send + test connection; payload OAuth2 XOAUTH2; workflow send_email success/failed/skipped → pytest **92 passed** SQLite & PostgreSQL (9 migration, alembic check sạch); E2E **99/99 PASS** (2 check mới: Gmail card unconfigured + docs hint/nút disable; status unconfigured + intake list + sync 503); mock probe Gmail OK; QA responsive **66/66** & contrast **22/22** ALL PASS (sửa badge `.notif-count` dark theme dùng nền đậm `#b4231b` chữ trắng); typecheck + build PASS. **Giới hạn:** chỉ Gmail (chưa Outlook/Office 365/Microsoft Graph, Zalo); poll UNSEEN không IDLE push, 1 hộp thư; cấu hình `.env` + restart (chưa UI lưu credential); email `unmatched` dedupe Message-ID không tự nhập lại; test fake chưa nghiệm thu Gmail thật; `send_email` chưa lấy email khách từ danh bạ. Hướng dẫn: `docs/GMAIL.md`; tiếp tục trên Windows + việc còn tồn: `docs/TIEP-TUC-WINDOWS.md`.
- [x] **Kết nối Outlook/Microsoft 365 song song Gmail (29/12/2026):** context provider trong `app/gmail.py` (`use_provider("outlook")`, cấu hình `OUTLOOK_*`, OAuth2 Microsoft tenant consumers/common/tenant-id, scope IMAP.AccessAsUser.All + SMTP.Send + offline_access, public client PKCE không bắt buộc client secret), IMAP `outlook.office365.com:993` SSL + SMTP `smtp.office365.com:587` STARTTLS + XOAUTH2; endpoints `/outlook/status|intake|sync|test-connection|send`; cột `email_intake.provider` (migration `449b1ec0e533_email_intake_provider`, tổng 11 migration); workflow `send_email` chọn provider (`params.provider` → `MAIL_SEND_PROVIDER` → Gmail nếu cấu hình → Outlook); thẻ **Kết nối Outlook** cạnh **Kết nối Gmail** trên `/workflows` (hooks/GmailCard nhận prop provider, mock Outlook unconfigured, i18n VI/EN); Docker compose forward `OUTLOOK_*`/`MAIL_*`; script `backend/scripts/outlook_oauth_setup.py` (Authorization Code + PKCE loopback) + `docs/OUTLOOK.md`; test `tests/test_outlook.py` 5 test → backend **123 passed** SQLite & PostgreSQL (11 migration), frontend typecheck/build PASS, E2E **99/99** & QA **66/66 + 22/22** ALL PASS local (PG + Vite). **Chưa test Outlook/Microsoft 365 thật** (cần Azure App + refresh token; chưa có credentials); Docker daemon tắt trong phiên nên chưa rebuild/test Docker cho thay đổi Outlook.
- [ ] **Microsoft Graph / Outlook 365 / Office 365; Zalo OA; email/Zalo/SMS/push hàng loạt:** Gmail IMAP/SMTP đã có POC; Outlook/365/Zalo/SMS/push chưa làm (Windows/Linux đều không cần cài Outlook cho Gmail); gửi email khách từ danh bạ + hàng loạt cần phát triển thêm.
- [ ] Kế toán MISA/Fast/Odoo; hoá đơn điện tử; chữ ký số/ePOD.
- [ ] Hải quan VNACCS/ECUS qua phần mềm/đại lý được cấp phép (không có API công khai).
- [x] **Workflow engine thật + thông báo realtime SSE (27/12/2026):** `app/workflow_defs.py` + `app/workflow_engine.py` — 6 quy trình mẫu có `event` + `steps` khai báo (migration `030e75729e31_workflow_engine_and_runs` thêm `workflows.event/steps` + bảng `workflow_runs`; `ensure_workflow_defs` bổ sung DB cũ). Sự kiện thật sau commit: upload tài liệu (`document.uploaded`), đổi ETA (`shipment.eta_changed`), đối soát Debit Note (`debit_note.reconciled`) → workflow đang bật chạy thật 8 action: `log_history` (audit), `check_ocr_quality` (task nếu OCR thấp/thiếu trường), `create_task` (ShipmentTask chống trùng), `check_shipment_docs`, `scan_cutoffs`, `audit_debit_note` (ngưỡng chênh lệch → task lô liên kết), `notify` (Notification + SSE), `quote_from_rate_card` (báo giá tham khảo + task); mỗi bước savepoint, lỗi ghi failed/bước sau skipped; lưu run (status, triggerEvent, entity, triggeredBy, started/finished, durationMs, steps[], logs[], summary). `POST /workflows/{id}/run` chạy thật (body `{shipmentId}` tuỳ chọn, 404 nếu lô không tồn tại) + `GET /workflow-runs`, `GET /workflows/{id}/runs`. **Thông báo realtime:** `app/realtime.py` broker in-memory + hook SQLAlchemy `after_commit` (rollback không gửi) + `GET /notifications/stream` SSE (event ready/notification, heartbeat 15s, lọc role); `get_current_user` mở session ngắn tránh giữ DB khi stream; frontend `useNotificationStream` (fetch + ReadableStream kèm Bearer token, reconnect backoff 1s→15s) chèn vào React Query cache → chuông/panel cập nhật không cần refresh, polling 30s giữ làm fallback; `WorkflowsPage` hiển thị **Nhật ký thực thi thật** (status, nguồn Chạy thử/Tự động, thời gian, duration, logs từng bước), toggle cập nhật ngay cache; nginx `proxy_buffering off`; mock API có `workflowRuns` + run chi tiết (SSE bỏ qua ở mock). Test `tests/test_workflow_engine.py` 5 + `tests/test_realtime.py` 4 → pytest **84 passed** SQLite & PostgreSQL (7 migration, alembic check sạch); E2E **97/97 PASS** (5 check mới: upload trigger workflow run, manual run thật có steps/logs lưu DB, nhật ký thật trên UI, SSE đẩy chuông ngay không refresh, nội dung thông báo SSE trong panel); mock probe OK; typecheck + build PASS. **Giới hạn:** engine + SSE in-process/single-worker (multi-worker cần Redis/pub-sub); chưa gửi email/Zalo/SMS/push thật; chưa có scheduler cron/background job (quét cut-off chạy tay; sự kiện hiện có 3 loại); 8 action POC, chưa có editor kéo-thả/điều kiện rẽ nhánh.

- [x] **Scheduler workflow + 3 sự kiện nghiệp vụ (27/12/2026):** thêm `lwf-approval-followup` (event `approval.decided`), `lwf-payment-alert` (event `payment.recorded`), `lwf-stage-change` (event `shipment.stage_changed`) vào `seed_data.json` + `WORKFLOW_DEFS`; `ensure_workflow_defs` tự thêm workflow mới cho DB cũ; API phát sự kiện sau commit ở PATCH duyệt (mỗi cấp/từ chối/thu hồi), POST thanh toán, PATCH đổi stage (vẫn giữ ETA). Scheduler in-process trong lifespan: `WORKFLOW_SCHEDULER_SECONDS` (0 = tắt; tối thiểu 30s) + `WORKFLOW_SCHEDULER_IDS=lwf-demdet`; `workflow_engine.run_scheduled_workflows` chỉ chạy workflow đang bật, run có `triggerEvent=scheduler`, `triggeredBy=Hệ thống`; frontend mock có thêm 3 workflow + E2E kỳ vọng 9 thẻ. Kiểm chứng: backend `pytest` **92 passed, 4 skipped** (96 test; thêm 4 test scheduler/approval/payment/stage), frontend `tsc --noEmit` + `vite build` PASS; sửa dòng comment non-ASCII trong `alembic.ini` để test migration chạy trên Windows locale cp1252; E2E chưa chạy lại trong môi trường Windows này.
- [x] **Codex test + review luồng workflow (27/12/2026):** chạy Codex CLI (model `gpt-5.6-sol`, `CODEX_HOME` trong workspace) test/read-only review. Codex không chạy được pytest trong sandbox của nó do lỗi `_ssl` DLL load; coordinator đã chạy lại trực tiếp: **92 passed, 4 skipped**, thứ tự đảo `test_workflow_engine.py` trước `test_shipment_tabs.py` → 15 passed. Đã xử lý theo review: test payment/approval/stage cleanup để không phụ thuộc thứ tự; `lwf-demdet` notify dedupe theo title chưa đọc; khoá row `with_for_update()` cho duyệt/thanh toán + chặn duyệt lô đã xoá mềm; `stage=null` → 422. Còn tồn theo review: outbox bền/retry cho event sau commit, lease/idempotency scheduler multi-worker, idempotency key approval/payment, xác minh SSE `after_commit` trong savepoint; xem `docs/CODEX-REVIEW-2026-12-27.md`.

## RAG nâng cao, i18n & production hardening (28/12/2026)

- [x] **RAG hybrid BM25 + vector:** `app/rag.py` dùng embedding offline feature-hashing (token + char 4-gram + bigram, L2-normalized, mặc định 256 chiều) hoặc endpoint OpenAI-compatible `/embeddings` (`RAG_EMBEDDING_PROVIDER=openai` + `RAG_EMBEDDING_BASE_URL` + `RAG_EMBEDDING_MODEL`; thiếu cấu hình → fallback hash). Điểm hybrid = `(1-w)*BM25 chuẩn hoá + w*cosine` (`RAG_EMBEDDING_WEIGHT=0.35`); vector index **in-memory cosine**, tự dựng lại sau ingest/reindex; câu trả lời/citations giữ nguyên hành vi. `GET /knowledge/stats` trả thêm `retrieval`, `embeddingProvider`, `embeddingDim`, `vectorIndex`.
- [x] **Ingest ECUS:** `POST /knowledge/ingest-ecus` (admin, multipart) nhận `.csv/.tsv/.json/.xlsx` (XLSX qua `openpyxl`), chuẩn hoá mã HS + mô tả/chính sách/chứng từ, gộp đè lên 12 mã mẫu và lưu `RAG_ECUS_FILE` (mặc định `backend/knowledge/ecus_hs.json`, đã gitignore), tự reset index RAG; trả `{result, stats}` camelCase; lỗi dữ liệu 400, quá `MAX_UPLOAD_MB` 413, staff 403. CLI `backend/scripts/ingest_ecus.py <file> [--out <json>]`. Test `tests/test_advanced_hardening.py` phủ CSV + JSON + tra cứu HS + RAG search + lỗi/RBAC.
- [x] **i18n toàn giao diện VI/EN:** `frontend/src/lib/i18n.ts` (`useI18n`, `t(vi,en,vars)`, `phrase`, `formatMessage`); `LanguageToggle` ở topbar (`AppLayout`) và trang login; dịch 32 file UI (layout, pages, components, modals, form validation, toast/error, aria-label), mặc định **tiếng Việt**, lưu `logiai-frontend-lang` dùng chung với `HsCodeCard`/`RagAskCard`; định dạng số/đơn vị (`Tỷ/Tr` ↔ `B/M`, `vi-VN`/`en-US`); `lib/shipment.ts` dịch nhãn stage/group/claim động; giữ fallback tiếng Việt cho selector E2E. Dữ liệu mẫu `data/*`, `mockApi.ts`, `types.ts`, `hooks.ts` và message backend giữ nguyên. Kiểm chứng: `tsc --noEmit` PASS, `vite build` PASS (235 modules); **chưa chạy lại E2E/QA responsive-contrast** sau i18n.
- [x] **Outbox sự kiện workflow bền:** bảng `workflow_event_outbox` (migration `9c4f2a7b1d3e_hardening_outbox_idempotency`, tổng **10 migration / 22 bảng**). Event được ghi cùng transaction nghiệp vụ rồi dispatch sau commit cho `shipment.eta_changed`, `shipment.stage_changed`, `payment.recorded`, `approval.decided`, `document.uploaded` (web + Gmail), `debit_note.reconciled`; dispatch lúc startup + tùy chọn nền `OUTBOX_DISPATCH_SECONDS` (0 = tắt; tối thiểu 5s), batch `OUTBOX_BATCH_SIZE=100`, retry tới `OUTBOX_MAX_ATTEMPTS=5`; event kẹt `processing` do restart được `recover_outbox()` trả lại hàng đợi. Workflow lỗi không làm lỗi API.
- [x] **Idempotency-Key:** bảng `idempotency_keys`; header `Idempotency-Key` (≤120 ký tự) cho `POST /shipments/{id}/payments` và `PATCH /shipments/{id}/approvals/{approvalId}`; retry cùng key + cùng user/path/payload trả lại response đã lưu (không nhân đôi payment/quyết định), dùng lại key khác user/path/payload → 409. Chưa có TTL/dọn key cũ.
- [x] **Redis pub/sub cho SSE (tùy chọn):** `REDIS_URL` + `REDIS_NOTIFICATIONS_CHANNEL`; `NotificationBroker.publish` đẩy envelope `{origin, payload}` lên Redis rồi vẫn phát local; listener nền nhận message từ instance khác và bỏ qua origin của chính mình; không cấu hình → in-memory như cũ. `redis>=5.0` đã thêm requirements. Test dùng fake Redis client kiểm envelope + local fanout; **chưa chạy với Redis server thật**.
- [x] **Backup & monitoring:** `POST /admin/backup` (admin) tạo `backup-YYYYmmdd-HHMMSS` (toàn bộ **22 bảng** JSON + storage local, gồm các bảng outbox/idempotency mới) và dọn theo `BACKUP_RETAIN`; nền `BACKUP_INTERVAL_SECONDS` (0 tắt; tối thiểu 60s). `GET /ready` kiểm DB + outbox pending/failed; `GET /metrics` Prometheus text (uptime, số lô, thông báo chưa đọc, outbox/workflow_run theo status, info). `/metrics` chưa có auth; backup JSON không thay `pg_dump`/PITR; chưa có alerting.
- [x] **Kiểm thử backend:** thêm `tests/test_advanced_hardening.py` (8 test) + `test_backup.py` retention; toàn bộ suite SQLite **101 passed, 4 skipped**; `tests/test_migrations.py` xác nhận upgrade head → `alembic check` → downgrade base sạch drift với migration 10. **Chưa chạy lại suite mới trên PostgreSQL** trong môi trường Windows native này.
- [ ] Giới hạn còn lại: vector index in-memory (chưa `pgvector`/Chroma/FAISS, chưa rerank, chưa crawl toàn bộ ECUS tự động — mới nhập file thủ công/API/CLI); embedding OpenAI-compatible chưa test với endpoint thật; idempotency chưa TTL; outbox chưa có lease/khoá phân tán cho multi-worker; Redis chưa test server thật; `/metrics` public; backup JSON chưa phải PITR; chưa có alerting/log tập trung.


## Còn tồn cần làm sau Codex review 29/12/2026 (ưu tiên giảm dần)

> Báo cáo chi tiết (file:line, kịch bản tái hiện, đề xuất sửa): `docs/CODEX-REVIEW-2026-12-29.md`. Tình trạng: **chưa đủ chuẩn production** cho luồng `new → closed`; chatbot nhắc deadline & chat chữ đã chạy/test, các việc dưới đây cần làm tiếp.

### P0 — Bắt buộc trước khi dùng dữ liệu thật
- [x] **Khóa cấu hình production (29/12/2026):** thêm `APP_ENV` + `SEED_SAMPLE_DATA`; `Settings.validate_runtime_config()` chặn startup khi `APP_ENV=production` còn `AUTH_MODE=dev`, thiếu `OIDC_ISSUER`/`OIDC_AUDIENCE` hoặc bật seed demo; production bắt buộc OIDC (JWKS từ `OIDC_JWKS_URL` hoặc discovery). Docker Compose mặc định `APP_ENV=production`, `AUTH_MODE=oidc`, `SEED_SAMPLE_DATA=false`; local dev override `APP_ENV=development AUTH_MODE=dev SEED_SAMPLE_DATA=true`. `.env.example`, `docs/RBAC.md`, README/INSTALL/Keycloak docs cập nhật; test unit + startup subprocess.
- [x] **RBAC theo phạm vi dữ liệu (29/12/2026):** thêm `users.ops_ids` (migration 14 `a7c9e1d2f3b4`), UI/API `opsIds`; staff chỉ thấy/sửa lô theo owner trùng tên, `ops_ids`, task assignee hoặc approval requester. Áp dụng cho list/detail/update, tạo lô (ops + owner self), cấm đổi owner/opsId, payment/tasks/approvals/docs/OCR/download/delete, deadlines, operations, cutoffs, audit, trash, workflow run/list, email intake; `/email/sync` staff bỏ qua email ngoài scope (không claim/ack). Ma trận chi tiết: `docs/RBAC.md`. Test `backend/tests/test_p0_production_rbac.py` (11 test) + cập nhật test cũ; tổng backend **140 passed, 4 skipped** trên SQLite; frontend `tsc --noEmit` PASS. **Chưa chạy lại E2E/QA/PostgreSQL** cho phần P0 này. Còn tồn P0/P1 đã ghi rõ trong RBAC.md (owner/assignee theo tên text, task workflow cũ cần chạy script rà, contacts/chat chưa scope, application-layer không RLS).

### P1 — Luồng nghiệp vụ lô hàng
- [x] **State machine chặng (30/12/2026):** lô mới bắt buộc `new`; chỉ cho chuyển chặng hợp lệ theo thứ tự/điều kiện/quyền; khóa lô `closed` (không nhận payment/task/doc); mở lại lô đóng phải có quyền + lý do + audit; chống PATCH đồng thời ghi đè (version/lock).
- [x] **API/UI ghi booking/quote/customs/invoice (30/12/2026; POD còn thiếu):** booking (bookingNo/carrier/vessel/voyage), báo giá chính thức + quote items, customs decl/status, invoice/amount; workflow rate quote phải lưu giá đã chọn vào lô; từ chối field ngoài schema thay vì bỏ qua.
- [x] **Chặn thao tác con trên lô đã xoá mềm + lô closed (30/12/2026):** task/approval/payment/document upload/OCR/delete/cutoff đều phải kiểm tra lô cha đang hoạt động; đồng bộ với delete/restore.
- [x] **Cut-off CFS/SI (30/12/2026; còn dọn orphan khi xoá lô):** tạo/cập nhật mốc theo lô; tách cờ hoàn thành CFS vs SI (không dùng chung `docsUpdated`); FK/kiểm tra cut-off mồ côi; sửa seed `cut-05` trỏ tới lô không tồn tại.
- [x] **Phê duyệt 2 cấp (30/12/2026):** lưu người yêu cầu/người quyết định từng cấp; chặn tự duyệt/tự yêu cầu tự duyệt; nếu 2 cấp độc lập thì bắt buộc 2 người khác nhau; chỉ người yêu cầu/admin được thu hồi; UI khớp policy.
- [x] **Idempotency tài chính/duyệt (30/12/2026; Decimal check/tổng, cột tiền DB vẫn Float — Numeric ở P2):** UI gửi `Idempotency-Key` theo intention và giữ khi retry; backend claim key nguyên tử (unique insert trước side effect), trả response gốc cho retry; tiền dùng `Numeric`/số nguyên VND; xử lý thu vượt/ứng trước; `expectedLevel` cho approval; test retry đồng thời SQLite & PostgreSQL.
- [x] **Outbox claim/lease/retry (Codex, 30/12/2026; compose bật worker 30s):** claim nguyên tử (lease/lock) trước khi xử lý; không để 2 dispatcher nhận cùng row; action `failed` phải khiến event retry/failed thay vì `done`; recovery không lấy event đang chạy; bật dispatch nền mặc định hoặc có worker; test SMTP lỗi/worker chết.
- [x] **Transaction storage ↔ metadata (30/12/2026; upload/delete/Gmail link + cleanup; job đối soát định kỳ ở P2):** upload/delete object có trạng thái + retry; commit metadata liên kết (email intake links documents) cùng transaction; job đối soát object mồ côi/metadata thiếu file; không trả 204 khi xoá storage thất bại.
- [x] **Nghiệm thu full lifecycle `new → closed` (30/12/2026):** bộ test E2E/API bắt buộc trên PostgreSQL & SQLite: tạo lô mới qua UI/API → đủ 8 chặng → chuyển chặng cấm/đóng/mở lại → xoá–khôi phục → CFS/SI → deadline nhắc → mất response khi ghi tiền/duyệt → worker chết giữa giao dịch.

### P2 — Chất lượng dữ liệu & nghiệp vụ phụ
- [x] **Rà assignee workflow (29/12/2026):** bỏ hard-code `Nguyễn Thu Hà` trong `workflow_defs.py`/`workflow_engine.py`; task workflow lấy assignee động theo `shipment.owner` (fallback actor nếu lô chưa có owner), nên upload tài liệu vào lô người khác không còn mở scope staff; thêm `scripts/review_workflow_assignees.py [--apply]` rà task `task-wf-*` cũ lệch owner (dry-run mặc định, apply gán lại owner + audit). Test `test_workflow_task_assignee_follows_shipment_owner` + `test_review_workflow_task_assignees_reassigns_legacy_owner`; full backend **140 passed, 4 skipped** SQLite.
- [ ] **Validation nâng cao còn lại:** trim trước kiểm tra length, `next_id()` dùng sequence/atomic allocation. (Đã xong 31/12/2026: ngày thật `31/02` bị chặn, PATCH null bị chặn, ETA ≥ ETD cho tạo/sửa lô.)
- [x] **Debit Note reconcile (31/12/2026):** lưu `audit_history` snapshot từng lần đối soát, khóa row khi reconcile/update, đổi items/vendor/shipment/code/submittedDate sau audit → reset `pending_audit`, reconcile lại; chống emit trùng khi đã audited.
- [ ] **Workflow nâng cao còn lại:** scheduler khóa phân tán; dedupe task bằng khóa nghiệp vụ/unique index. (Đã xong 31/12/2026: bắt buộc lô/scope, chặn lô closed/xoá, staff workflow tắt, quét cut-off theo cfs_done/si_done + hạn `withinDays`.)
- [x] **OCR/POD/rate quote (31/12/2026):** OCR gate mock/low, required fields theo loại chứng từ, OCR lại queue lại gate; POD category + ≥2/3 trường + e-POD verified; rate quote theo container/CBM + hiệu lực + lưu draft không ghi đè accepted/sent.
- [x] **Vision/claims (31/12/2026):** Vision feed gắn lô + scope + API/UI tạo; claim FK lô + scope + tạo/gắn lô + state machine + lý do + version + audit; e-POD SHA-256 + delivered gate. (Tự động tạo claim từ Vision alert vẫn thủ công.)
- [ ] **Nhắc deadline:** lưu owner/assignee theo user ID thay vì tên tự do; fallback theo mảng/ca trực + xác nhận; chống gửi trùng/rate limit; cấu hình ngưỡng/giờ nhắc; xử lý múi giờ nghiệp vụ.
- [ ] **Chat an toàn dữ liệu:** query key theo user/session (đã xoá cache chat khi đổi user, cần thêm key theo phiên); đọc chat >100 tin phải theo cursor/số thực sự hiển thị; read nhóm chỉ khi tải xong; chuyển quyền creator khi xoá user; chính sách lịch sử thành viên mới; OIDC user chưa có trong bảng `users` bị 403.
- [ ] **Migration/nâng cấp DB cũ:** SQLite helper bổ sung cột hữu hạn → chạy Alembic head bắt buộc; backfill approval `approved_level` theo dữ liệu thật; biểu diễn phần lịch sử không khôi phục được.
- [ ] **Email intake:** parser nhận thêm mã `DOM-` (dùng chung quy tắc với tạo lô); dọn 40 dòng rejected/ignored cũ (nếu muốn); test Gmail OAuth2 thật & Outlook thật; retention/xoá tệp chat cũ (hiện chat attachments đã tắt mặc định).
- [ ] **Vận hành/QA:** Redis pub/sub thật multi-worker, S3/MinIO & Keycloak thật trên Docker, `pg_dump`/PITR/backup offsite, alerting/log tập trung, test Firefox/Safari/Edge & screen reader; QA tự động cho tab Tổng quan/deadline card (hiện QA script không mở tab này).

## Giới hạn môi trường hiện tại (ghi nhớ)

- **Windows native:** đã bổ sung `python-multipart` vào `requirements.txt` (trước đây thiếu nên cài mới bị lỗi import Form upload); `alembic.ini` đã chuyển comment sang ASCII để console cp1252 đọc được; `vite build` cần `esbuild` spawn được tiến trình (sandbox DSH chặn, chạy ngoài sandbox hoặc cấp quyền rộng hơn).

- Không có Docker daemon (`/var/run/docker.sock` không tồn tại, không có sudo để bật `dockerd`) → **không chạy được `docker compose up --build`** tại đây; chỉ validate được `docker compose config`. PostgreSQL thật kiểm tra bằng `pgserver` (embedded PostgreSQL).
- Chưa có IdP OIDC/Keycloak thật; OIDC mới test logic verify JWT + màn đăng nhập.
- Không có S3/MinIO thật; upload tài liệu sẽ test bằng local storage trước.
- Đã tích hợp Traqo Ocean tracking (key free lưu local `backend/.env`, không commit; hết slot/ngày thì dùng sandbox/mock); Gmail POC IMAP/SMTP đã có (chưa test tài khoản thật); chưa có API bên thứ ba khác (Outlook/365/Microsoft Graph, Zalo, kế toán, hải quan).

- [x] **Gmail thật & an toàn poll (29/12/2026):** test-connection IMAP/SMTP OK, `/email/send` OK, gửi email thật có đính kèm SHP-261204 → sync/OCR/workflow thành công trên Docker (App Password 16 ký tự); tắt poll trong `.env` hiện tại, khôi phục `\Unseen` 40 email bị poller cũ đánh dấu đã đọc; thêm bộ lọc IMAP SEARCH `UNSEEN FROM` theo allowlist/Danh bạ (rỗng → không fetch) + test `test_gmail_fetch_filters_by_allowed_senders`; pytest **124 passed** SQLite & PostgreSQL (11 migration). Còn: Gmail OAuth2 thật, Outlook/Microsoft 365 thật (placeholder đang comment), dọn 40 dòng rejected/ignored cũ trong `email_intake`.

- [x] **Mã NV/phòng ban & Chat nội bộ (29/12/2026):** thêm `employeeCode`/`department` cho user (form/bảng/API, unique 409, seed+backfill NV001/NV002, migration 12); chat 1-1 persistent `chat_messages` với `/chat/contacts|messages|read`, nút nổi bong bóng góc phải dưới + badge chưa đọc, panel tìm kiếm đồng nghiệp/hội thoại/mark read/polling/i18n/responsive/mock; test_chat 3 test → **127 passed** SQLite & PostgreSQL; E2E **103/103**; QA responsive **66/66** & contrast **22/22** ALL PASS; Docker rebuild + migration DB hiện có OK. Còn: chat chưa SSE/file/nhóm/phân trang, OIDC user ngoài bảng users bị 403.

- [x] **Chat nhóm, tệp/ảnh & SSE realtime (29/12/2026):** thêm `chat_groups`/`chat_group_members`/`chat_group_messages`/`chat_attachments` + `chat_messages.attachment_id` (migration 13); API groups/attachments/download; SSE `/chat/stream` theo user, publish sau commit; UI tab Trực tiếp/Nhóm, tạo nhóm, đính kèm file/ảnh (preview ảnh qua blob auth, tải file), chip tệp; mock API nhóm/tệp; test_chat 6 test → **130 passed** SQLite & PostgreSQL; E2E **105/105**; QA responsive **66/66** & contrast **22/22**; Docker rebuild + smoke nhóm/file/SSE live OK. Còn: nhiều tệp, sửa/xoá/thu hồi, thread/typing, phân trang, SSE khi panel đóng, upload progress/kéo thả.

- [x] **Quá trình lô & nhắc deadline qua chat (29/12/2026):** API `/shipments/{id}/deadlines` + `/deadlines/remind`; UI `ShipmentDeadlineCard` trong tab Tổng quan (quá hạn/sắp đến hạn ≤3 ngày, click gửi chat nhắc tới assignee/owner/fallback staff, tự mở chat); 2 test mới → **132 passed** SQLite & PostgreSQL; E2E **107/107**; Docker rebuild + GET deadline smoke OK. Còn: ngưỡng cố định 3 ngày, chưa cron tự nhắc, chưa cấu hình UI/chọn nhiều người nhận, lưu file chat vẫn nặng (cân nhắc retention/tắt đính kèm).

- [x] **Tắt đính kèm chat + Codex review toàn luồng (29/12/2026):** UI text-only (bỏ nút đính kèm/preview/download), backend flag `CHAT_ATTACHMENTS_ENABLED=false` chặn upload/gửi attachment, inline whitelist ảnh raster, xoá chat cache khi đổi tài khoản, invalidate deadline thêm; 133 test SQLite/PG, E2E 107/107. Codex review read-only (báo cáo `docs/CODEX-REVIEW-2026-12-29.md`) kết luận **chưa đủ chuẩn production** với các lỗi HIGH/CRITICAL còn tồn: dev-auth default, stage tự do/thiếu API nghiệp vụ, RBAC/approval, idempotency/outbox/storage transaction, cut-off, validation.

- **P1 phase 1–2 merge remote P0 (30/12/2026):** remote `b2b6d10` (P0 production lock/RBAC) đã rebase cùng commit P1 `c49d37b`; fix PG demo staff `ops_ids` backfill migration `b1f7c2e9a4d0`; state machine, business write fields, guards, cutoff CFS/SI + create API, seed cut-05, outbox Codex; **156 passed** SQLite & PostgreSQL (16 migration), E2E 107/107. Còn P1: approval identity, idempotency, outbox worker, storage transaction, lifecycle acceptance test, POD, cutoff orphan cleanup.

## P1 hoàn tất (30/12/2026)

- Phê duyệt 2 cấp: `shipment_approvals.requested_by_id` (migration 17 `bf98ebfd4adf`), quyết định lưu `byId`; chặn tự duyệt; cấp 2 bắt buộc người duyệt khác; chỉ requester/admin thu hồi; `expectedLevel`; seed admin thứ 2 `manager`/`123456` (chỉ seed dev, production không seed).
- Idempotency: `app/idempotency.claim()` unique insert trước side effect, replay/409 cho key đang xử lý/payload khác/user khác; UI sinh key theo intention, giữ khi retry cho payment/approval; payment dùng `Decimal` khi kiểm tra/tổng, chặn thu vượt hoá đơn; approval gửi `expectedLevel`.
- Storage: upload rollback dọn object; delete 502 khi xoá storage lỗi + phục hồi nếu commit lỗi; Gmail intake commit document + link + outbox cùng transaction; test storage failure.
- Outbox worker: docker-compose bật `OUTBOX_DISPATCH_SECONDS=30`; lease 300s; retry/failed; recovery.
- Nghiệm thu: `tests/test_p1_storage_lifecycle.py` (full new→closed, reopen, xoá/khôi phục, CFS/SI, deadline, payment/approval/document, storage failure), test idempotency/overpay/approval policy; E2E 107 cập nhật 2 cấp khác người + staff requester thu hồi.
- Kết quả: backend **160 passed** SQLite & PostgreSQL (17 migration, `alembic check` sạch); frontend typecheck/build PASS; E2E **107/107 ALL PASS**.

## Còn tồn sau đối chiếu goskyvn.com + vnhscode.com (31/12/2026) — triển khai trên React

Nguồn phân tích: [reports/PHAN-TICH-DOI-CHIEU-2-TRANG.md](../reports/PHAN-TICH-DOI-CHIEU-2-TRANG.md). Nguyên tắc: **toàn bộ UI mới làm trong `frontend/` bằng React** (React 19 + Vite 6 + TypeScript strict + TanStack Query v5 + TanStack Table v8 + React Hook Form + Zod v4 + React Router v7). Không dựng trang tĩnh/vanilla JS mới; không thêm UI library ngoài các thư viện đang có nếu không thật cần.

### Nguyên tắc hiện thực React (áp dụng cho mọi việc dưới đây)

- **Route:** thêm vào `frontend/src/router.tsx`, dùng `lazy()` + `Suspense` như 10 trang hiện có; màn nội bộ bọc trong nhánh `RequireAuth` + `AppLayout`; màn công khai đặt ngoài `RequireAuth`.
- **Dữ liệu:** thêm type vào `src/api/types.ts`, hàm gọi trong `src/api/client.ts`, hook TanStack Query (`useQuery`/`useMutation`) trong `src/api/hooks.ts`, query key theo module; **mock phải song song** trong `src/api/mockApi.ts` để `VITE_USE_MOCK=true` vẫn chạy.
- **Form:** React Hook Form + Zod v4; schema và thông báo lỗi dùng `useI18n()` (VI/EN), không viết chuỗi cứng một ngôn ngữ.
- **UI:** dùng component/class hiện có (`components/ui.tsx`, `styles/app.css`) để giữ light/dark, responsive 390→1440, contrast AA, focus trap modal, keyboard.
- **Không lưu dữ liệu nghiệp vụ dùng chung trong `localStorage`**: lịch sử báo giá, thư viện giá, khách hàng phải server-side + RBAC + audit. `localStorage` chỉ cho tuỳ chọn cá nhân (ngôn ngữ, theme, tên/viết tắt sales nếu muốn).
- **Trạng thái server là nguồn sự thật:** mutation invalidate query key liên quan (`shipments`, `quotes`, `notifications`, `workflow-runs`…), không tự tính lại tổng tiền ở nhiều nơi; server trả totals.
- **Xuất file/in:** component `QuotePreviewSheet` render A4; dùng `window.print()` + CSS `@page`/`@media print` (ưu tiên, không thêm dependency); nếu cần PDF tải về mới cân nhắc `react-to-print`/render server.

### P0 — Quote engine (ưu tiên trước, tận dụng hạ tầng sẵn có)

- [ ] **Backend + type:** migration `quotes` (header: số báo giá, khách, sales, rep initials, Incoterms, method/cont/weight/CBM, POL/POD, carrier, ETD, transit, schedule, free time, payment terms, hiệu lực, tiền tệ, tỷ giá, discount, VAT, remarks, trạng thái, version) + `quote_lines` (segment origin/freight/destination, desc, qty, unit, currency, unitPrice, responsibility, optional, incoterm, sort) + `quote_versions` + `fx_rates`; `src/api/types.ts` thêm `Quote`, `QuoteLine`, `QuoteVersion`, `FxRate`.
- [ ] **Hook React:** `quotes` query keys (`useQuotes`, `useQuote`, `useCreateQuote`, `useUpdateQuote`, `useDuplicateQuote`, `useSendQuote`, `useDeleteQuote`, `useQuoteVersions`, `usePriceLibrary`); mock parity; invalidation đúng sau mutation.
- [ ] **Màn `/quotes` (danh sách + follow-up)** và `/quotes/:id` (workbench) — lazy route, menu sidebar, ẩn với staff nếu chưa có quyền; nút mở từ tab **Báo giá** của `ShipmentDetailPanel` thay vì nhập liệu hai nơi.
- [ ] **Component workbench:** `QuoteHeaderCard`, `QuoteCargoCard` (FCL/LCL/AIR/ROAD/LTL, cont, truck, CBM, gross weight, pricing unit, volumetric ratio, min charge, weight bands), `QuoteRouteCard` (POL/POD + swap, carrier, ETD, transit, schedule, free time, payment, validity + nút nhanh 3/7/15 ngày).
- [ ] **`QuoteIncotermMatrix`:** chọn vai trò người mua/người bán, tự map Seller/Buyer theo Incoterms 2020, badge Included/Excluded/Missing, cho sửa tay; cảnh báo nội tuyến (thiếu tên khách, thiếu initials, CIF thiếu bảo hiểm) hiển thị cạnh nút xuất, không chặn lưu.
- [ ] **`QuoteChargeTable`:** nhóm chặng ① ② ③, chọn segment, thêm/xoá/sắp xếp dòng, tìm phí từ thư viện (datalist/chip), dòng tự định nghĩa, undo trong phiên; hiển thị subtotal từng nhóm + tỷ trọng % chi phí.
- [ ] **`QuoteDiscountTaxCard`:** chiết khấu %/số tiền → VAT, scope all/VND, nút nhanh 0/2/5/10% và VAT 0/8/10%; hiển thị rõ thứ tự chiết khấu trước thuế sau; server tính tổng.
- [ ] **`QuoteFxCard`:** đồng tiền hiển thị USD/CNY/VND/THB, tỷ giá sửa được, tổng theo nguyên tệ + tổng quy đổi; mỗi dòng giữ tiền tệ gốc.
- [ ] **`QuoteRemarksCard`:** remarks tự sinh theo Incoterms; tự cập nhật khi đổi phí/điều kiện, **ngưng tự cập nhật khi người dùng sửa tay** (state `manualRemarks` + nút "Tạo lại").
- [ ] **`QuotePreviewSheet` + in/PDF:** header công ty, Ref, ngày lập/hiệu lực, tuyến, hãng/transit/lịch tàu, bảng phí, subtotal, tổng quy đổi, tỷ giá, terms, chữ ký, MST; CSS `@media print`/`@page A4` ẩn nav/button. Thêm nút **In/PDF** và **Gửi email** (dùng lại Gmail connector).
- [ ] **Số báo giá & trạng thái:** format `QT-YYYYMMDD-{initials}-{seq}`; trạng thái draft/sent/accepted/rejected/expired; lịch sử phiên bản xem được trong tab riêng; nhắc hết hạn dùng lại deadline + notification/SSE + workflow `quote.expiring` (không viết cơ chế nhắc mới).
- [ ] **Validation + test:** Zod schema cho form; thêm kịch bản E2E CDP (tạo báo giá → thêm dòng → đổi Incoterms → chiết khấu/VAT → xuất hiện preview → reload còn dữ liệu → nhân viên không có quyền bị chặn) và giữ mock parity; `npm run typecheck` + `npm run build` PASS.
- [ ] **i18n:** mọi nhãn VI/EN qua `useI18n`; nếu làm khách Trung thì bổ sung `zh` vào `src/lib/lang.ts`/`i18n.ts` sau khi chốt phạm vi (hiện chỉ VI/EN).

### P1 — Front-office, AI hải quan & sales

- [ ] **Thư viện giá server-side:** mở rộng `RateCard`/bảng giá theo tuyến, cont, truck theo cảng, bậc thông quan, bậc trọng lượng, phí tối thiểu; trang `/price-library` React (bảng + modal sửa), chỉ admin sửa, staff xem; **không** dùng localStorage.
- [ ] **Dữ liệu biểu thuế HS:** nâng `backend` từ 12 mã mẫu lên nguồn 8 số (MFN, VAT, ACFTA/RCEP, kiểm dịch/CITES, mô tả zh/en/vi, ngày rà soát); cập nhật `HsCodeCard` hiển thị thuế suất/FTA/cảnh báo + link tra cứu; thêm trang tra cứu công khai bằng React nếu cần SEO.
- [ ] **Rule engine thông quan (backend trước, UI sau):** input HS + tên hàng + công dụng + điều kiện → giấy phép/kiểm tra, checklist chứng từ, ghi chú rủi ro, mô tả VNACCS; component `ComplianceCheckResult` + form RHF; không giao kết luận pháp lý cuối cùng, luôn ghi nguồn/ngày rà soát/miễn trừ.
- [ ] **Máy tính thuế landed:** component `LandedTaxCalculator` (CIF/FOB/EXW, ngày tính thuế, trị giá USD, tiền tệ, tỷ giá Vietcombank sửa được, MFN/AD-safeguard/TTĐB/VAT, so sánh có/không C/O, công thức minh bạch); kết quả từ API, không tính trùng ở client.
- [ ] **OCR có cấu trúc:** mở rộng schema trích xuất Invoice/Packing List (số HĐ, ngày, bán/mua, mô tả, qty, đơn giá, trị giá, GW, CBM, HS gợi ý) + confidence; UI trong tab Tài liệu dùng form RHF xem/sửa/duyệt từng trường trước khi map vào lô.
- [ ] **AI tools công khai (nếu làm):** `ToolsPage`, `HsCodeAiTool`, `DutyCalculatorTool`, `CustomsRiskTool`, `FileAnalyzerTool`, `CustomsAdvisor` — React components, dùng chung API/rule với back-office, KHÔNG gửi dữ liệu khách ra LLM ngoài nếu chưa có đồng ý/che dữ liệu.
- [ ] **Workflow contract UI:** mở rộng `WorkflowsPage`/type workflow thêm `inputSchema`, `outputSchema`, `riskLevel`, `skill`, `subagent`; modal chạy + report; `/workflows/history` React lọc theo `workflowId` + `riskLevel`, xem report, xoá (admin), **xuất JSON bằng Blob**; role viewer chỉ xem/export. Tận dụng engine/outbox/audit hiện có.
- [ ] **Paste inquiry → tự điền:** textarea + parser local (không gọi LLM mặc định) → preview các trường nhận diện → xác nhận rồi prefill form RHF; nếu bật AI thì phải có bước đồng ý và ghi log.
- [ ] **Tiện ích sales:** modal `LoadCalculator` (kích thước thùng → thể tích/trọng lượng/loại cont), `QuoteCompareDialog` (LTL/FTL/biển/bay), `QuoteFollowupBoard` (khách cần nhắc, đã chốt, hết hạn) — tất cả dùng dữ liệu quote server.
- [ ] **Công khai & SEO:** thêm nhánh route public trong `router.tsx` (ví dụ `/site`, `/quote-request`) **ngoài** `RequireAuth`, layout `PublicLayout`; form `PublicQuoteForm` RHF + Zod, honeypot/rate-limit, lưu lead + thông báo sales. Vì hiện là SPA một `index.html` (title/meta tĩnh), muốn SEO tốt phải **pre-render/SSR các route công khai** (vite-plugin-ssr/react-snap hoặc tách entry) + `hreflang`/OG; trang nội bộ giữ `noindex`. Không đổi `/` hiện tại trước khi có kế hoạch redirect để không phá E2E/người dùng.
- [ ] **Cổng khách hàng/tracking:** route public xem tracking + báo giá + tải chứng từ có link/token hết hạn; React page dùng API public riêng, không lộ endpoint nội bộ.

### P2 — Thương mại hoá & chất lượng

- [ ] **Pricing/register/upgrade** (nếu SaaS): trang React công khai, gói, giới hạn; backend phân quyền gói.
- [ ] **Admin AI logs/prompts:** trang React `/admin/ai-logs`, `/admin/prompts`; bảng lọc, xem prompt/response, không lộ PII/secret.
- [ ] **Blog/knowledge công khai:** route React + pre-render; đăng bài/SEO; dùng nguồn `backend/knowledge` hoặc DB riêng.
- [ ] **Zalo OA/SMS** bên cạnh email cho thị trường Việt; thông báo hết hạn báo giá/tracking.
- [ ] **zh (tiếng Trung)** cho UI/SEO nếu có khách Trung–Việt; mở rộng `useLang`/`useI18n` hiện chỉ VI/EN.
- [ ] **Kiểm thử React:** giữ typecheck/build/E2E CDP; cân nhắc thêm Vitest + React Testing Library cho component quote (form, tính toán hiển thị, validation) nếu muốn chặn hồi quy nhanh hơn.

### Không làm (tránh copy)

- Không lưu lịch sử báo giá/thư viện giá/khách vào `localStorage`; không dùng bảng giá client-only thiếu phân quyền/phiên bản.
- Không gửi dữ liệu khách cho LLM bên thứ ba khi chưa có đồng ý/che dữ liệu.
- Không hiển thị số liệu "live" giả (86%, 12h) — dùng KPI thật từ backend.
- Không dùng dấu "verified" trang trí khi chưa có luồng duyệt + audit thật.

## Kiểm tra việc còn tồn — 31/12/2026

### Đã xong gần đây
- Review POD/Container/Claims nhóm Must + Should/Nice: claims scoped/state/version/reason/audit; POD category/required fields/e-POD verify; workflow bắt buộc lô + scope + closed guard; notifications scope; storage/backup; OCR rerun gate; rate quote container/effective; tracking production guard/check digit/rate limit/cache/ATD.
- Vision feed gắn lô + scope + tạo feed; tracking quota toàn hệ thống + Redis cache tùy chọn.
- Security public repo: CORS production HTTPS, tắt docs production, secret scanner + history scan (không phát hiện secret thật), `.gitignore`, SECURITY.md, Dependabot.
- Dependency PRs đã merge: #1,#2,#3,#4,#5,#6,#7,#9,#10,#12,#13,#14,#15 (main CI xanh); còn #8, #11 là major fail CI.

### Còn tồn (ưu tiên cao → thấp)
1. **PR #8 `@vitejs/plugin-react` 4→6, #11 `@tanstack/react-table` 8→9:** frontend typecheck/build fail do major chưa tương thích; cần nâng Vite/refactor API hoặc close/ignore major.
2. **Workflow CI security:** `.github/workflows/security.yml` chưa có trên repo (token push thiếu `workflow`); thêm thủ công theo mẫu SECURITY.md hoặc cấp token workflow scope. Ruleset/GitHub settings do bạn bật trên UI.
3. **Workflow nâng cao:** scheduler khóa phân tán; dedupe task unique index; cut-off scan lọc hạn/trạng thái; OCR structured fields theo loại chứng từ chưa validate chuyên sâu.
4. **Validation & dữ liệu:** ngày không có thật (`31/02`), PATCH null, trim/length, ETA/ETD logic, `next_id()` atomic allocation.
5. **Debit Note:** lưu version giá/đầu vào, re-audit khi đổi vendor/shipment, khóa state + chống emit trùng.
6. **Deadline:** owner/assignee theo user ID, fallback theo mảng/ca, chống trùng/rate limit, cấu hình ngưỡng/giờ/múi giờ.
7. **Chat:** query key theo phiên; cursor lịch sử >100; read nhóm sau khi tải xong; chuyển quyền creator; policy lịch sử; OIDC user chưa có bảng users.
8. **Migration/DB cũ:** backfill approval `approved_level`, lịch sử không khôi phục được; email parser `DOM-`, dọn rejected/ignored cũ, test Gmail OAuth2/Outlook thật.
9. **QA/vận hành:** Redis pub/sub thật multi-worker, S3/MinIO + Keycloak thật, pg_dump/PITR/backup offsite, alerting/log tập trung, Firefox/Safari/Edge, screen reader, QA mở tab Tổng quan/deadline.
10. **P2/P3 lớn chưa làm:** Quote workbench (quotes/quote_lines/versions/fx, `/quotes`, workbench, Incoterm matrix, PDF/print), thư viện giá server-side, HS code đầy đủ + rule engine thông quan + landed tax, OCR có cấu trúc, AI tools công khai, workflow contract UI.
11. **Giới hạn còn lại:** `outbox` lease phân tán multi-worker, idempotency TTL, `/metrics` public, backup JSON chưa PITR; Vision chưa có model AI/camera thật; e-POD là hash chứng cứ chưa phải chữ ký số PKI.

## P2/P3 backlog — batch 1 (31/12/2026)

- Validation: ngày thật cho lô (ETD/ETA), task due, payment date, Debit Note submitted date; ETA ≥ ETD khi tạo/sửa lô; từ chối PATCH `null` vào trường lô.
- Debit Note: `audit_history` JSON snapshot (version, input, số tiền, người/thời điểm audit); row lock; sửa bất kỳ items/vendor/shipment/code/submittedDate sau audit → reset `pending_audit`; reconcile lại sinh version tiếp theo; không emit trùng nếu đã audited.
- Cut-off scan: dùng `cfs_done`/`si_done` riêng, lọc mốc đến hạn/overdue trong `withinDays` (mặc định 3).
- Test mới `test_p2_backlog.py`; full backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch).
- Còn lại: trim/length + `next_id()` atomic; scheduler distributed lock + dedupe unique; các nhóm Deadline/Chat/Migration/QA và Quote workbench/HS/rule engine/landed tax/OCR structured/AI tools/workflow contract như danh sách phía trên.

## Route document suggestions — CO Form D/E (31/12/2026)

Theo tham chiếu goskyvn.com/vnhscode.com và yêu cầu bổ sung chứng từ theo tuyến:

- [x] API `GET /route-document-suggestions` và `GET /shipments/{id}/document-suggestions`.
- [x] UI tab **Tài liệu** của lô hiển thị chứng từ gợi ý theo tuyến, badge C/O, cảnh báo thiếu quốc gia.
- Quy tắc C/O:
  - Trung Quốc ↔ Việt Nam/ASEAN: **C/O Form E (ACFTA)**.
  - ASEAN ↔ ASEAN: **C/O Form D (ATIGA)**.
  - Tuyến khác: C/O theo FTA phù hợp (RCEP/EVFTA/CPTPP...).
  - Nội địa: không gợi ý C/O quốc tế.
- Base docs quốc tế: Commercial Invoice, Packing List, B/L/AWB, Cargo Manifest/Shipping Instruction, Tờ khai hải quan, chứng từ bảo hiểm, giấy phép/kiểm dịch theo HS.
- Test: `tests/test_route_docs.py`; full backend **191 passed** SQLite & PostgreSQL; E2E **107/107 ALL PASS**; frontend typecheck/build PASS.
- Phần còn lại của P0 Quote engine (quotes/quote_lines/quote_versions/fx_rates, `/quotes`, workbench, preview/print) vẫn theo danh sách P0 phía trên, chưa làm.

## Quote engine P0 — đợt 1 (01/01/2027)

Đã triển khai nền tảng Quote engine (P0) + test; còn các phần nâng cao chưa làm:

- **Đã xong**:
  - Migration 25 `7ef3e87442b1_quote_engine.py`: bảng `quotes`, `quote_lines`, `quote_versions`, `fx_rates`.
  - Backend model/schema/service `quotes.py`: tính subtotal theo nguyên tệ/VND, chiết khấu trước thuế, VAT all/VND, tỷ giá snapshot; incoterm matrix; warnings; số báo giá `QT-YYYYMMDD-{initials}-{seq}`; trạng thái draft/sent/accepted/rejected/expired; version snapshot.
  - API: `GET/POST /quotes`, `GET/PATCH/DELETE /quotes/{id}`, `POST /quotes/{id}/duplicate`, `POST /quotes/{id}/send`, `GET /quotes/{id}/versions`, `GET /quotes/{id}/document-suggestions`, `GET /fx-rates`, `PATCH /fx-rates/{code}` (admin). RBAC: admin thấy tất cả; staff thấy quote mình tạo/sales hoặc gắn lô mình có quyền.
  - Frontend: types `Quote/QuoteLine/QuoteVersion/FxRate`; hooks `useQuotes`, `useQuote`, create/update/duplicate/send/delete/versions/FX/document suggestions; trang `/quotes` list + `/quotes/:id` workbench; route lazy, sidebar, nút mở từ tab Báo giá của lô; form header/cargo/route; bảng charge 3 chặng thêm/xoá/sắp xếp; discount/VAT/scope; FX sửa tay; preview A4 + nút In/PDF; warnings; version list; gợi ý chứng từ theo tuyến.
  - Test: `tests/test_quotes_p0.py` (2 test); full backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E existing **107/107 PASS**.
- **Chưa xong / đợt sau**:
  - Mock parity cho quote; `usePriceLibrary`.
  - Component tách riêng đầy đủ (`QuoteHeaderCard`, `QuoteCargoCard`, `QuoteRouteCard`, `QuoteIncotermMatrix` UI Included/Excluded/Missing cho từng chặng/từng phí, `QuoteChargeTable` subtotal theo nhóm/tỷ trọng/undo/tìm thư viện phí, `QuoteRemarksCard` tự sinh + nút Tạo lại).
  - Gửi email báo giá qua Gmail connector; nhắc hết hạn dùng workflow `quote.expiring`/notification; Zod schema + E2E CDP cho quote; ẩn `/quotes` với staff chưa có quyền; i18n đầy đủ.
  - P1/P2: thư viện giá server-side, HS/rule engine/landed tax, OCR structured, AI tools, workflow contract UI, public site/SEO, portal, SaaS, admin AI logs, blog, Zalo/SMS, zh, Vitest/RTL.

## Quote engine P0 — đợt 2 (01/01/2027)

- **Đã xong**:
  - Nhắc hết hạn báo giá: workflow `lwf-quote-expiring` (event scheduler) + action `scan_quote_expiring`; quét draft/sent có `valid_until` trong `withinDays`, chuyển sent quá hạn → `expired`, notification/SSE; đưa vào scheduler mặc định (`lwf-demdet,lwf-quote-expiring`) + seed workflow.
  - Gửi email báo giá: `POST /quotes/{id}/email` dùng Gmail/Outlook connector (`gmail.resolve_send_provider`), lấy email từ contact hoặc payload, audit; UI nút **Gửi email**.
  - Frontend: remarks tự sinh theo Incoterm/payment/validity/FX/hàng hoá; tự ngưng khi sửa tay + nút Tạo lại; Zod schema validate customer/validUntil/lines trước khi lưu.
  - Test mới expiry/email; full backend **191 passed** SQLite & PostgreSQL; frontend typecheck/build PASS; E2E **107/107 ALL PASS** (cập nhật workflow count >= 9).
- **Còn lại P0**:
  - Mock parity cho quote + `usePriceLibrary`; tách component đầy đủ (`QuoteHeaderCard`, `QuoteCargoCard`, `QuoteRouteCard`, `QuoteIncotermMatrix`, `QuoteChargeTable`, `QuoteRemarksCard`, `QuotePreviewSheet`).
  - Incoterm matrix UI Included/Excluded/Missing; charge table subtotal theo nhóm/tỷ trọng/undo/tìm phí từ thư viện; tiền tệ hiển thị/fx đầy đủ.
  - E2E CDP riêng cho quote; ẩn `/quotes` với staff chưa có quyền; i18n đầy đủ.
  - P1/P2 backlog như cũ.

## Quote engine P0 — đợt 3 (01/01/2027)

- **Đã xong**:
  - `usePriceLibrary` (alias `useRateCards`) + trong QuoteWorkbench có select **Thêm phí từ thư viện** (tạo dòng từ rate card) và datalist gợi ý mô tả phí.
  - Component `QuoteIncotermMatrix` hiển thị Seller/Buyer theo Origin/Freight/Destination, bảo hiểm, risk transfer; gắn vào workbench.
  - E2E smoke cho quote: tạo qua API → `/quotes` list → `/quotes/:id` workbench/preview → gợi ý C/O Form D theo tuyến VN→Singapore; frontend build/typecheck PASS; E2E ALL PASS (thêm 2 check quote).
- **Còn lại P0**:
  - Mock parity (`VITE_USE_MOCK=true`) cho quote/fx/versions; E2E form interaction đầy đủ (hiện smoke API+preview).
  - Tách component đầy đủ theo tên trong spec (hiện workbench vẫn gộp phần lớn trong `QuoteWorkbenchPage`).
  - Charge table: subtotal theo nhóm/tỷ trọng %/undo/tìm phí nâng cao; FX hiển thị quy đổi theo nguyên tệ; tiền tệ hiển thị chọn lựa đầy đủ; Incoterm Included/Excluded/Missing chi tiết từng phí và sửa tay.
  - Ẩn `/quotes` với staff chưa có quyền; i18n đầy đủ VI/EN.
  - P1/P2 backlog như cũ.

## Quote engine P0 — đợt 4 (01/01/2027)

- **Đã xong**: mock parity cơ bản cho `/quotes` (list/create/get/update/delete/duplicate/send/versions/document-suggestions), `/fx-rates` (get/patch); tính tổng/chiết khấu/VAT/tỷ giá/incoterm matrix tương tự backend trong mock mode; email mock trả 503 rõ ràng. Frontend typecheck/build PASS.
- **Còn lại P0**: tách component đầy đủ theo spec (hiện workbench gộp phần lớn), charge table subtotal nhóm/tỷ trọng/undo/tìm phí nâng cao, FX hiển thị quy đổi đầy đủ, ẩn `/quotes` với staff chưa có quyền, i18n đầy đủ; E2E form interaction đầy đủ (đã có smoke API→list→detail/preview→C/O Form D). P1/P2 backlog như cũ.

## Quote engine P0 — đợt 5 (01/01/2027)

- **Đã xong**:
  - Tách component: `QuoteHeaderCard`, `QuoteCargoCard`, `QuoteRouteCard`, `QuoteChargeTable`, `QuoteDiscountTaxCard`, `QuoteFxCard`, `QuoteRemarksCard`, `QuotePreviewSheet`, `QuoteIncotermMatrix`.
  - ChargeTable: subtotal theo 3 chặng + tỷ trọng %, undo stack, thêm dòng thủ công, thêm phí từ thư viện rate card, datalist mô tả phí.
  - FX card: nhập USD/CNY/THB, hiển thị tổng nguyên tệ → VND theo tỷ giá; tổng chính thức server.
  - Ẩn nav `/quotes` và chặn route với staff (chỉ admin); API vẫn giữ scope own/visible.
  - i18n các nhãn chính của quote (header, cargo, route, charge, discount, FX, remarks, preview) VI/EN.
  - E2E mở rộng: tạo quote qua API → list → detail/preview → gợi ý C/O Form D → thêm dòng phí → đổi Incoterm CIF → Lưu → reload còn dữ liệu; staff không thấy nav quote.
  - Frontend typecheck/build PASS; E2E ALL PASS; backend vẫn **191 passed** SQLite/PostgreSQL.
- **Còn polish P0** (không chặn dùng):
  - QuoteCargoCard mở rộng đầy đủ bậc cân/thể tích/volumetric ratio/min charge/weight bands.
  - QuoteRouteCard bổ sung field schedule (hiện form có dữ liệu nhưng UI chưa có ô nhập).
  - QuoteIncotermMatrix sửa tay từng phí Included/Excluded/Missing; preview thêm header công ty/MST/chữ ký.
  - E2E kiểm tra thêm duplicate/email/version; mock smoke UI.
  - P1/P2 backlog như cũ.

## P1 — HS/rule engine/landed tax/AI tools đợt 1 (01/01/2027)

- **Đã xong**:
  - `app/customs.py`: tax profile curated cho 12 mã HS mẫu (MFN/VAT/ACFTA/ATIGA/RCEP, excise), tính landed tax, rule engine thông quan, trích xuất text Invoice/Packing List local.
  - API: `GET /hs-codes/{code}/tax`, `POST /customs/landed-tax`, `POST /customs/compliance-check`, `POST /ai/extract-invoice`.
  - Frontend `/tools` (nav **Công cụ hải quan**): calculator landed tax, kiểm tra rủi ro/chứng từ thiếu, textarea trích xuất invoice; hiển thị cảnh báo/disclaimer.
  - Test `tests/test_customs_p1.py`; full backend **191 passed** SQLite & PostgreSQL; frontend typecheck/build PASS; E2E ALL PASS.
- **Còn lại P1**:
  - HS catalog mới 12 mã curated, chưa phải biểu thuế 8 số đầy đủ; tax profile cần cập nhật theo biểu thuế hiện hành; chưa có C/O rules engine đầy đủ/AD-safeguard.
  - AI extract hiện nhận text; chưa upload file/PDF ảnh và chưa có confidence/duyệt trường vào lô.
  - Public site / form báo giá online / SEO / pre-render; customer portal; workflow contract UI; paste inquiry → prefill; LoadCalculator, QuoteCompare, QuoteFollowupBoard; Zalo/SMS/zh/Vitest.

## P1 — Public site / form báo giá online / leads đợt 2 (01/01/2027)

- **Đã xong**:
  - Migration 26 `6350e1b4a269_public_quote_requests.py`: bảng `quote_requests` (lead từ website).
  - API: `POST /public/quote-requests` (không cần auth, honeypot `website`, validate email, tạo notification admin/SSE), `GET /quote-requests` (cần auth), `PATCH /quote-requests/{id}` (status new/contacted/quoted/closed, assignedTo, notes, audit).
  - Frontend public: `/site` landing + `/quote-request` form RHF + Zod + honeypot; `/leads` nội bộ (nav **Yêu cầu báo giá**) để sales cập nhật trạng thái/phụ trách/ghi chú.
  - SEO cơ bản: `document.title` + meta description động cho public pages; chưa pre-render/SSR.
  - E2E thêm: `/site` render + CTA, `/quote-request` submit lead, apiJson kiểm tra lead; staff vẫn không thấy `/quotes`.
  - Test `tests/test_quote_requests_p1.py`; full backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E ALL PASS.
- **Còn lại P1**:
  - SEO thực sự: pre-render/SSR `/site`, `/quote-request`, sitemap, OG/Twitter, hreflang; hiện SPA chỉ set title/meta client-side.
  - Customer portal/tracking public token; workflow contract UI; paste inquiry → prefill; LoadCalculator; QuoteCompareDialog; QuoteFollowupBoard.
  - Zalo OA/SMS; zh; Vitest/RTL; AI upload PDF/ảnh + duyệt trường; HS full/rule engine nâng cao.

## P1 — Sales tools đợt 3 (01/01/2027)

- **Đã xong**:
  - Backend `POST /ai/parse-inquiry`: parser local regex (không LLM) nhận diện company/contact/email/phone/route/mode/incoterm/cargo/weight/CBM; trả warning field thiếu.
  - QuoteWorkbench: `InquiryPasteCard` dán inquiry → parse → prefill customer/route/mode/incoterm/weight/CBM/remarks; `LoadCalculatorCard` tính CBM, gross, volumetric và gợi ý container 20DC/40HC/LCL, nút áp dụng vào form.
  - QuotesPage: chọn 2–3 báo giá → **So sánh** modal (khách, tuyến, Incoterm, subtotal, discount, VAT, tổng, hiệu lực, trạng thái); **Bảng theo dõi** follow-up theo 5 trạng thái.
  - Test `test_ai_parse_inquiry_local`; full backend **191 passed** SQLite & PostgreSQL; frontend typecheck/build PASS; E2E ALL PASS.
- **Còn lại P1**:
  - SEO pre-render/SSR `/site`, `/quote-request`, sitemap/OG/hreflang.
  - Customer portal/tracking public token.
  - Workflow contract UI (input/output schema, riskLevel, report, export JSON).
  - AI extract upload PDF/ảnh + duyệt trường vào lô; HS full/rule engine AD-safeguard/C/O rules; Zalo/SMS; zh; Vitest/RTL.

## P1 — Workflow contract UI đợt 4 (01/01/2027)

- **Đã xong**:
  - Migration 27 `7addf0fd31f8_workflow_contract_metadata.py`: `workflows.input_schema`, `output_schema`, `risk_level`, `skill`, `subagent`.
  - API `/workflows` trả contract; thêm `DELETE /workflow-runs/{id}` (admin, audit).
  - WorkflowsPage: hiển thị risk badge, skill/subagent, expand JSON input/output schema; link **Lịch sử & báo cáo workflow**.
  - Trang `/workflows/history`: lọc theo workflow + riskLevel, xem report/steps, xuất JSON bằng Blob, admin xoá run; staff chỉ xem/export.
  - Test `test_workflow_contract_fields_and_run_delete`; full backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E ALL PASS.
- **Còn lại P1**:
  - SEO thực sự: pre-render/SSR `/site`, `/quote-request`, sitemap, OG/Twitter, hreflang.
  - Customer portal/tracking public token.
  - AI extract upload PDF/ảnh + duyệt trường vào lô.
  - HS đầy đủ + rule engine AD/safeguard/C/O rules.
  - Zalo/SMS/zh không cần theo yêu cầu; Vitest/RTL còn tùy chọn.

## P1 — Customer portal / public token đợt 5 (01/01/2027)

- **Đã xong**:
  - Migration 28 `fff5362e423f_public_portal_links.py`: bảng `public_links` (token, kind shipment/quote, target_id, expires_at, revoked).
  - API: `POST /public-links` (auth, kiểm tra quyền target, token ngẫu nhiên, TTL 1–720h), `GET /public/portal/{token}` (không cần auth; chặn hết hạn/không hợp lệ; shipment chỉ trả thông tin hành trình/chứng từ metadata, **không** invoice/payment; quote trả báo giá + tổng tiền).
  - Frontend `/portal/:token` public: xem shipment tracking (chặng, tuyến, ETD/ETA, hãng tàu, vessel/voyage, booking, container, danh sách chứng từ) hoặc quote (lines + subtotal/discount/VAT/total); link hết hạn.
  - Nút **Chia sẻ khách** trong QuoteWorkbench và ShipmentDetailPanel tạo link 72h + copy.
  - Test `tests/test_public_portal.py`; E2E thêm tạo link + mở public portal quote.
  - Full backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E ALL PASS.
- **Còn lại P1**:
  - SEO thực sự: pre-render/SSR `/site`, `/quote-request`, sitemap/OG/Twitter/hreflang.
  - AI extract upload PDF/ảnh + duyệt trường vào lô.
  - HS đầy đủ + rule engine AD/safeguard/C/O rules.
  - Zalo/SMS/zh bỏ qua theo yêu cầu; Vitest/RTL tuỳ chọn.

## P1 — OCR approval / map fields vào lô đợt 6 (01/01/2027)

- **Đã xong**:
  - Migration 29 `f5124b94bb6f_ocr_approval_fields.py`: `shipment_documents.ocr_approved`, `ocr_approved_by`, `ocr_approved_at`, `ocr_approved_fields`.
  - API `POST /shipments/{id}/documents/{docId}/approve-ocr`: nhận fields đã kiểm tra, lưu duyệt + audit; map vào lô: invoiceNo, invoiceAmount, hsCode, grossKg, cbm, cargo; parse số có dấu phẩy/chấm; chỉ áp dụng khi applyToShipment=true.
  - UI tab Tài liệu: badge **Đã duyệt OCR** + nút **Duyệt OCR & điền lô**; gọi endpoint với fields OCR hiện có.
  - Test `tests/test_ocr_approval.py`; full backend **191 passed** SQLite & PostgreSQL (29 migration, alembic check sạch); frontend typecheck/build PASS; E2E ALL PASS.
- **Còn lại P1**:
  - SEO thực sự: pre-render/SSR `/site`, `/quote-request`, sitemap/OG/Twitter/hreflang.
  - HS đầy đủ + rule engine AD/safeguard/C/O rules.
  - UI duyệt OCR sửa từng trường bằng RHF (hiện duyệt nguyên fields hiện có; API đã hỗ trợ payload fields tùy chỉnh).
  - Zalo/SMS/zh bỏ qua theo yêu cầu; Vitest/RTL tùy chọn.

## P1 — SEO thực sự: pre-render /site /quote-request (02/01/2027)

- **Đã xong**:
  - Script `frontend/scripts/prerender.mjs` chạy sau `vite build`: SSR React (`renderToString`) cho `/site` và `/quote-request` bằng Vite SSR loader + `scripts/ssr-entry.tsx`, ghi `dist/site/index.html`, `dist/quote-request/index.html`; body HTML có nội dung thật ngay cả trước khi JS chạy.
  - Meta SEO từng route: title, description, robots index/follow, canonical, OG (type/site_name/title/description/url/locale), Twitter card, hreflang `vi`/`en`/`x-default`; trang nội bộ giữ `noindex,nofollow` (index.html gốc).
  - `readLang()` hỗ trợ `?lang=vi|en` để alternate hreflang hoạt động; ngôn ngữ vẫn lưu localStorage.
  - Build sinh `dist/robots.txt` (allow public, disallow dashboard/quotes/leads/users) và `dist/sitemap.xml`.
  - Nginx: location riêng `/site`, `/quote-request` phục vụ file pre-render; SPA fallback giữ nguyên cho route nội bộ.
  - `VITE_SITE_URL` (mặc định `https://tunforwarder.example`) dùng cho canonical/sitemap/OG — **cần đặt domain thật khi build production**.
  - `npm run build` PASS (gồm typecheck + vite build + prerender).
- **Còn lại P1**:
  - HS đầy đủ + rule engine AD/safeguard/C/O rules.
  - UI duyệt OCR sửa từng trường bằng RHF (API đã hỗ trợ payload fields tùy chỉnh).
  - Zalo/SMS/zh bỏ qua theo yêu cầu; Vitest/RTL tùy chọn.

## P1 — HS full import + rule engine nâng cao đợt 8 (02/01/2027)

- **Đã xong**:
  - `customs.co_eligibility`: kiểm tra Form D (ATIGA), Form E (ACFTA), RCEP theo tuyến; tiêu chí xuất xứ WO/PE/RVC40/CTH/CTC; cảnh báo thiếu tiêu chí; C/O không hợp lệ → fallback MFN + warning.
  - API `POST /customs/co-eligibility`; landed tax trả `coValid`, `coReason`, `originCriteria`; nhận `adRate`, `safeguardRate`; tính AD/safeguard, đưa vào base VAT/TTĐB; cảnh báo ngành thép/nhôm có thể thuộc AD/safeguard.
  - `POST /hs-codes/import` (admin): import CSV/TSV/JSON/XLSX ECUS vào `knowledge/ecus_hs.json` để mở rộng HS ngoài 12 mã curated; audit; validate file.
  - ToolsPage: thêm ô tiêu chí xuất xứ, AD %, Safeguard %, hiển thị C/O valid/reason, AD/Safeguard, cảnh báo trade remedy.
  - Test mở rộng `test_customs_p1.py`; full backend **191 passed** SQLite & PostgreSQL; frontend typecheck/build PASS.
- **Còn lại P1**:
  - Bộ HS 12 mã bundled vẫn là curated; muốn “đầy đủ” cần import file ECUS/Biểu thuế thật qua endpoint (repo không kèm dữ liệu 12k mã).
  - UI duyệt OCR sửa từng trường bằng RHF (API đã hỗ trợ payload fields).
  - Zalo/SMS/zh bỏ qua theo yêu cầu; Vitest/RTL tùy chọn.

## P1 — OCR RHF edit UI + HS import UI đợt 9 (02/01/2027)

- **Đã xong**:
  - `OcrApproveModal` (React Hook Form + Zod): sửa label/value/confidence từng trường OCR, thêm/xoá trường, chọn áp dụng vào lô, ghi chú; gọi `POST /documents/{docId}/approve-ocr`; ShipmentDetailPanel dùng nút **Sửa & duyệt OCR** + modal thay vì duyệt nguyên fields.
  - ToolsPage (admin): card **Import danh mục HS (ECUS)** upload CSV/TSV/JSON/XLSX gọi `/hs-codes/import`, hiển thị số imported/updated/total; nhắc repo không bundle 12k mã.
  - Frontend typecheck/build (gồm prerender SEO) PASS; backend giữ **191 passed** SQLite/PostgreSQL.
- **Còn lại P1**:
  - File dữ liệu ECUS/Biểu thuế thật để import đủ ~12k mã (dependency dữ liệu ngoài repo; endpoint + UI đã sẵn).
  - Zalo/SMS/zh bỏ qua theo yêu cầu; Vitest/RTL tùy chọn.

## ECUS full HS dataset — import local (02/01/2027)

- Nguồn chính thức: [help.ecus.net.vn/BieuThueXNK](http://help.ecus.net.vn/BieuThueXNK) — file **BIEU THUE XNK 2026.xlsx** (link “Tải file đầy đủ”, dữ liệu cập nhật 07/01/2026, tác giả Vũ Quý Hưng).
- Đã tải và import local:
  - `backend/knowledge/ecus_hs_2026.xlsx` (31 MB, **gitignored**)
  - `backend/knowledge/ecus_hs.json` (~11.882 mã, **gitignored**)
  - Kết quả import: 11.871 mã imported, 129 updated, 0 invalid; catalog cuối 11.882 entries (12 curated + ECUS).
- Adapter `_parse_ecus_rows` đọc sheet `BT2026`: mã hàng, mô tả VI/EN, đơn vị, NK thường/MFN, VAT, ACFTA, ATIGA, RCEP, TTĐB, chính sách mặt hàng. `customs.tax_profile` dùng thuế suất từ ECUS khi mã có dữ liệu.
- Test isolation: `backend/tests/conftest.py` trỏ `RAG_ECUS_FILE` sang file test riêng để bộ test curated không phụ thuộc dataset local; full **191 passed** SQLite & PostgreSQL.
- Cách import lại (local/production):
  ```bash
  curl -L -o backend/knowledge/ecus_hs_2026.xlsx \
    'http://help.ecus.net.vn/BieuThueXNK/BIEU%20THUE%20XNK%202026.xlsx'
  cd backend && .venv/bin/python -c "from app import hs_catalog; print(hs_catalog.ingest_ecus_file('knowledge/ecus_hs_2026.xlsx'))"
  ```
  Hoặc admin dùng `/tools` → **Import danh mục HS (ECUS)** / API `POST /hs-codes/import`.
- Lưu ý: file dữ liệu không commit (dependency ngoài repo, 31 MB, dữ liệu tham khảo có thể thay đổi); cần copy file/import khi deploy máy mới. Chính sách/mô tả EN của mã ECUS có thể trống — cần đối chiếu văn bản hiện hành.

### Đối chiếu lại ECUS (02/01/2027)

- Đối chiếu trực tiếp workbook ECUS `BT2026` với `knowledge/ecus_hs.json`:
  - 11.871 mã trong workbook / 11.871 mã trong JSON; **0 missing, 0 extra**.
  - Thuế MFN, VAT, ACFTA, ATIGA, RCEP, TTĐB: **0 mismatch**.
  - Mô tả VI có 11.871/11.871; mô tả EN 11.414/11.871; policy VI 7.928/11.871.
- File đã được copy vào Docker API:
  - `/app/knowledge/ecus_hs.json` (22 MB)
  - `/app/knowledge/ecus_hs_2026.xlsx` (31 MB)
- Kiểm tra API sau rebuild: `GET /hs-codes` = **11.882 entries** (11.871 ECUS + 12 curated − trùng); `GET /hs-codes/8504.23.10/tax` → MFN 5%, VAT 8%, ACFTA/ATIGA/RCEP 0%.
- Lưu ý: chưa có thông tin server remote/SSH trong repo; đã verify trên Docker local (`logisticweb-api-1`). Nếu deploy VPS riêng cần copy 2 file knowledge + rebuild image hoặc upload qua `/tools` / `POST /hs-codes/import`.
