# RBAC theo phạm vi dữ liệu & khoá production (P0)

Cập nhật: **29/12/2026** — triển khai 2 mục P0 trong `docs/VIEC-CON-TON.md`.

## 1. Khoá cấu hình production

Backend kiểm tra cấu hình ngay đầu `lifespan` (`Settings.validate_runtime_config()`), trước khi tạo bảng/seed/start:

- `APP_ENV` (mặc định `development`): chỉ nhận `development`, `test`, `production` (hoặc `dev`/`prod`).
- Khi `APP_ENV=production`:
  - **Bắt buộc** `AUTH_MODE=oidc` — từ chối `dev` (token cố định `dev-admin`/`dev-staff`/`dev-{id}`).
  - **Bắt buộc** `OIDC_ISSUER` và `OIDC_AUDIENCE`; JWKS lấy từ `OIDC_JWKS_URL` hoặc discovery `{issuer}/.well-known/openid-configuration`.
  - **Cấm** `SEED_SAMPLE_DATA=true` — không seed dữ liệu mẫu/tài khoản demo `admin`/`user`.
  - Nếu vi phạm → startup fail rõ ràng (`RuntimeError`), API không phục vụ.
- Seed tách riêng bởi `SEED_SAMPLE_DATA`: bỏ trống = bật ở dev/test, tắt ở production. Tắt cờ này cũng bỏ qua `seed_if_empty` + `ensure_default_users`; `ensure_workflow_defs` vẫn chạy để có định nghĩa quy trình.
- Docker Compose mặc định production: `APP_ENV=${APP_ENV:-production}`, `AUTH_MODE=${AUTH_MODE:-oidc}`, `SEED_SAMPLE_DATA=${SEED_SAMPLE_DATA:-false}`. Chạy local demo phải override:
  `APP_ENV=development AUTH_MODE=dev SEED_SAMPLE_DATA=true docker compose up --build`.

## 2. Ma trận quyền (application-layer RBAC)

Cột mới **`users.ops_ids`** (CSV `ops_id`, migration `a7c9e1d2f3b4_p0_user_ops_scope`): danh sách mảng vận hành được gán cho user; quản lý qua form Người dùng (admin) hoặc `POST/PATCH /users` (`opsIds`).

### Phạm vi lô hàng của staff

Staff truy cập lô nếu **một trong** điều kiện sau đúng:

1. Owner lô trùng tên hiển thị của user (so khớp trim + không phân biệt hoa/thường).
2. `shipment.ops_id` nằm trong `users.ops_ids`.
3. User là **assignee** của một task (`shipment_tasks.assignee`) trên lô.
4. User là **người yêu cầu** approval (`shipment_approvals.requested_by`) trên lô.

Admin bỏ qua mọi giới hạn scope.

> **Rà assignee workflow (29/12/2026):** các workflow mẫu không còn hard-code người phụ trách; task do workflow tạo lấy assignee động theo **owner của lô** (fallback actor/người tạo nếu lô chưa có owner). Vì vậy upload tài liệu vào lô của người khác không còn tự gán task cho `Nguyễn Thu Hà` và không mở rộng scope ngoài ý muốn. Với DB cũ, chạy `cd backend && .venv/bin/python scripts/review_workflow_assignees.py` để rà task `task-wf-*` lệch owner, thêm `--apply` để gán lại owner + ghi audit.

### Bảng quyền endpoint

| Nhóm / endpoint | Admin | Staff |
|---|---|---|
| `GET /shipments` | Tất cả | Chỉ lô trong phạm vi (lọc SQL, tổng/pages tính theo phạm vi) |
| `GET /shipments/{id}` (detail/tasks/approvals/docs/history) | Tất cả | Chỉ lô trong phạm vi; ngoài phạm vi → 404 |
| `POST /shipments` | Mọi mảng, mọi owner | Chỉ `opsId` thuộc `ops_ids` **và** `owner` phải là tên chính mình (nếu không → 403) |
| `PATCH /shipments/{id}` | Mọi field | Trong phạm vi; **không được đổi `owner`/`opsId`** (403); được sửa trường nghiệp vụ (customer, route, stage, ETA/ETD, booking, cargo…) |
| Xoá mềm / khôi phục lô | Có | Không (403 như cũ) |
| `POST /shipments/{id}/payments` | Mọi lô | Trong phạm vi; Idempotency-Key giữ nguyên |
| Tasks (`POST/PATCH/DELETE /shipments/{id}/tasks`) | Mọi lô | Trong phạm vi |
| Approvals (tạo/thu hồi) | Mọi lô | Trong phạm vi; duyệt/từ chối vẫn chỉ admin (403) |
| Documents: upload / OCR / download / delete | Mọi lô | Chỉ lô trong phạm vi; ngoài phạm vi → 404 |
| `GET /shipments/{id}/deadlines` | Mọi lô | Trong phạm vi; gửi nhắc (`POST .../remind`) vẫn admin-only |
| `GET /operations`, `/operations/{id}/*` | Tất cả mảng | Chỉ mảng trong `ops_ids` (rỗng → không thấy mảng nào; ngoài scope → 404) |
| `GET/PATCH /cutoffs` | Tất cả | Cutoff thuộc `ops_ids` hoặc thuộc lô trong phạm vi; còn lại → 404 |
| `GET /audit-logs` | Tất cả | Chỉ audit `entityType=shipment` của lô trong phạm vi (kể cả lô trong thùng rác); entity khác/ngoài phạm vi → rỗng |
| `GET /trash` | Tất cả | Chỉ lô đã xoá mềm trong phạm vi; danh bạ vẫn dùng chung (chưa scope) |
| `POST /workflows/{id}/run` | Mọi lô | Nếu truyền `shipmentId` phải thuộc phạm vi; chạy không có lô giữ nguyên (P1 sẽ siết) |
| `GET /workflow-runs`, `/workflows/{id}/runs` | Tất cả | Ẩn run gắn `entityType=shipment` ngoài phạm vi; run không gắn lô (manual/scheduler) vẫn thấy |
| `GET /email/intake`, `/outlook/intake` | Tất cả | Chỉ email gắn lô trong phạm vi |
| `POST /email/sync`, `/outlook/sync` | Mọi email | Email xác định lô ngoài phạm vi → **skipped**, không claim/không đánh dấu đã đọc để admin sync sau; email trong phạm vi/unmatched xử lý như cũ |
| `GET /users`, CRUD users, `PATCH /workflows/{id}`, `/admin/backup`, `/knowledge/reindex`, ingest ECUS | Admin | 403 (như cũ) |
| Danh bạ, hãng tàu, claims, debit note, rate card, RAG/HS, chat, notifications | Theo role hiện có (chưa scope thêm ở P0) | Theo role hiện có |

### Field matrix (lô hàng)

- **Admin:** toàn bộ field.
- **Staff:**
  - Tạo lô: `ops_id ∈ ops_ids`, `owner = user.name`.
  - Sửa lô: chỉ field nghiệp vụ đang có trong `ShipmentUpdate` — `customer, route, mode, service, incoterm, etd, eta, cargo, hs_code, cartons, gross_kg, cbm, note, stage`; **cấm** `ops_id`, `owner`.
  - `paidAmount`/`payments` chỉ ghi qua endpoint payment (không có trong PATCH); tiền vẫn `float` (P1 sẽ chuyển `Numeric`/VND nguyên).

## 3. Admin gán scope

- UI: **Người dùng → Sửa/Thêm** → tick **Mảng vận hành được phân công** (3 mảng seed: `ops-export`, `ops-import`, `ops-domestic`).
- API: `opsIds` là mảng chuỗi, ví dụ:
  ```json
  { "username": "sales02", "name": "Nguyễn Văn B", "email": "b@example.com",
    "password": "secret123", "role": "staff", "opsIds": ["ops-export"] }
  ```
- OIDC: nếu email token trùng email user nội bộ đang hoạt động, backend lấy `ops_ids` từ user đó; nếu không có, staff OIDC chỉ có scope theo owner/assignee/requester (tên hiển thị trong token).

## 4. Kiểm thử & giới hạn

- Test: `backend/tests/test_p0_production_rbac.py` (9 test): guard production (unit + startup subprocess), chặn dev-auth/thiếu OIDC, production OIDC không seed demo; scope list/detail/ops/cutoff, owner, assignee, field owner/opsId, tài liệu, trash/audit/workflow, gán `opsIds`, email sync skip.
- Cập nhật 30/12/2026: staff demo mặc định được giao `ops-export,ops-import` nên list mặc định thấy 60 lô export+import (không thấy domestic); test email scope dùng user staff tạm chỉ có `ops-export`.
- **Chưa làm trong P0/P1 (thuộc P2):** owner/assignee vẫn so khớp theo tên text (chưa dùng user ID); task workflow cũ trong DB cần chạy `scripts/review_workflow_assignees.py --apply` để đồng bộ owner; workflow `manual` không có `shipmentId` và các workflow chưa có ngữ cảnh lô vẫn cần siết ở P1; contacts/chat/claims/debit note chưa scope theo mảng; chưa có PostgreSQL RLS (chỉ enforce ở API layer); chưa chạy lại E2E/PostgreSQL cho các thay đổi P0/P1 này.

## Cập nhật 31/12/2026 — Claims & notifications scoped

- `GET/POST/PATCH /claims` đã scope theo lô (staff chỉ thấy/tao/sửa claim gắn lô trong scope); claim lô xoá mềm bị ẩn/không cập nhật; admin vẫn quản lý toàn bộ.
- Notifications có `shipment_id`; GET và SSE lọc theo scope lô (staff ngoài scope không nhận); workflow/approval notification gắn lô.
- Workflow chạy tay bắt buộc `shipmentId` trong scope; workflow tắt chỉ admin chạy thử.
- Còn: Vision feed vẫn dữ liệu demo chưa scoped; claim audit `entity_type=claim` staff chưa đọc qua `/audit-logs` (audit filter hiện chỉ shipment).
