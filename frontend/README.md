# TunForwarder — MVP frontend (React + Vite + TS + TanStack Query)

Project frontend cho **MVP nội bộ** TunForwarder (React 19 + Vite + TypeScript).
Hướng giao diện: **Theme B “Bàn điều phối”** + **trục giờ cut-off 06:00–24:00**.

## Stack

- **React 19 + Vite 6 + TypeScript (strict)**
- **TanStack Query v5** — cache, refetch, mutation + invalidate
- **TanStack Table v8 + TanStack Virtual v3** — bảng Lô hàng ảo hoá (60 lô seed, cuộn dọc)
- **React Hook Form + Zod v4 + @hookform/resolvers** — form & validate (lô hàng, liên hệ)
- **React Router v7** (`createBrowserRouter`) — 8 màn + `/auth/callback`
- **oidc-client-ts** — OIDC Authorization Code + PKCE; mặc định chế độ dev (Bearer `dev-admin`/`dev-staff`)
- **Mock API** trong trình duyệt (`VITE_USE_MOCK=true`, mặc định): CRUD đầy đủ bằng state trong bộ nhớ, cùng đường dẫn với API thật

## Chạy nhanh

> Hướng dẫn cài đặt đầy đủ cho Windows / macOS / Linux & Docker: **[docs/INSTALL.md](../docs/INSTALL.md)**. Chạy với backend thật: tạo `frontend/.env.local` (`VITE_USE_MOCK=false`, `VITE_API_BASE_URL=/api`) rồi `npm run dev`.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (mock API, không cần backend)
npm run typecheck  # tsc --noEmit
npm run build      # tsc --noEmit + vite build
npm run preview
```

Node ≥ 20 (khuyến nghị Node 22+).

### Nối backend thật (FastAPI ở `../backend/`)

```bash
cd backend && AUTH_MODE=dev .venv/bin/python -m uvicorn app.main:app --port 8000
cd frontend && VITE_USE_MOCK=false VITE_API_BASE_URL=/api npm run dev
# Dev server Vite proxy /api → http://127.0.0.1:8000 (đổi bằng VITE_PROXY_TARGET)
```

Hoặc chạy toàn bộ stack bằng `docker compose up --build` ở thư mục gốc (web http://localhost:8080).

## Biến môi trường (`.env.example`)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `VITE_USE_MOCK` | `true` | `true`: mock API trong trình duyệt; `false`: gọi backend thật |
| `VITE_API_BASE_URL` | `/api` | URL gốc API (dev: Vite proxy; docker: nginx `/api/`) |
| `VITE_OIDC_AUTHORITY` | — | Bỏ trống → chế độ dev (chọn Quản trị/Nhân viên ở sidebar). Có giá trị → bật OIDC |
| `VITE_OIDC_CLIENT_ID` | `tunforwarder-web` | Client ID OIDC |
| `VITE_OIDC_SCOPE` | `openid profile email` | Scope |
| `VITE_OIDC_REDIRECT_URI` | `{origin}/auth/callback` | Redirect URI sau đăng nhập |
| `VITE_OIDC_ROLE_CLAIM` | `roles` | Claim vai trò (hỗ trợ thêm `realm_access.roles`) |

> Dev mode: người dùng mô phỏng chọn trong sidebar (lưu `logiai-frontend-dev-role`), frontend gửi `Authorization: Bearer dev-admin|dev-staff`.
> Dev mode: chưa đăng nhập → chuyển về `/login`; đăng nhập bằng tài khoản trong bảng `users` (mặc định **`admin`/`123456`** — Quản trị & **`user`/`123456`** — Nhân viên; admin có thể tạo thêm ở `/users`), `POST /auth/login` trả token `dev-{id}` + hồ sơ user; token + profile lưu localStorage (ghi nhớ) hoặc sessionStorage; sidebar có select đổi vai trò demo + nút **Đăng xuất**.
>
> OIDC mode: `/login` hiển thị nút **Đăng nhập với Keycloak (SSO)** (form mật khẩu bị ẩn); sau callback, access token được gắn vào mọi request; role `admin` nếu claim khớp `VITE_OIDC_ADMIN_ROLES` phía backend.
>
> **Keycloak:** realm export `../deploy/keycloak/realm-tunforwarder.json` + service `keycloak` (profile `oidc`, port 8081) + hướng dẫn `../deploy/keycloak/README.md` — client `tunforwarder-web` (PKCE S256), user `admin`/`123456` & `user`/`123456`, claim `roles` + `aud=tunforwarder-web`.
> Chạy nhanh (khi có Docker): `AUTH_MODE=oidc OIDC_ISSUER=http://localhost:8081/realms/tunforwarder OIDC_AUDIENCE=tunforwarder-web OIDC_JWKS_URL=http://keycloak:8080/realms/tunforwarder/protocol/openid-connect/certs VITE_OIDC_AUTHORITY=http://localhost:8081/realms/tunforwarder VITE_OIDC_CLIENT_ID=tunforwarder-web VITE_OIDC_REDIRECT_URI=http://localhost:8080/auth/callback docker compose --profile oidc up --build`. Màn đăng nhập OIDC đã kiểm tra hiển thị khi đặt `VITE_OIDC_AUTHORITY`; **chưa đăng nhập thật với Keycloak** trong môi trường không Docker.

## 8 màn đã chuyển sang React

| Route | Màn | Dữ liệu / thao tác |
|---|---|---|
| `/dashboard` | Tổng quan | 4 KPI, **CutoffTimeline 06:00–24:00**, bảng hàng chờ, việc cần xử lý |
| `/shipments` | **Lô hàng & Booking** | **Phân trang/lọc/sort phía server** (`useInfiniteQuery`), **TanStack Table + Virtual**; thêm/sửa/xoá lô (RHF + Zod); **hồ sơ lô 8 tab**: Tổng quan (stepper), Booking, Báo giá, Hải quan, Hoá đơn & thanh toán (ghi thanh toán), Công việc & Duyệt (thêm/tick task, yêu cầu duyệt, admin duyệt/từ chối, thu hồi), Tài liệu (upload/download/xoá), Lịch sử |
| `/docs` | Chứng từ XNK & Tracking | Bảng cut-off theo mảng/tất cả; đánh dấu chứng từ đã/chưa cập nhật (`PATCH /cutoffs/:id`) |
| `/vision` | POD, Container & Claims | 3 feed kiểm tra (khung zone mô phỏng) + bảng claim; đóng claim (`PATCH /claims/:id`) |
| `/audit` | Kiểm soát cước & Debit | Chọn Debit Note, bảng đối soát items, chạy đối soát (`POST /debit-notes/:id/reconcile`) |
| `/carriers` | Đánh giá Nhà vận chuyển | 7 hãng tàu, điểm AI/OTIF, thanh điểm chi tiết + chẩn đoán |
| `/contacts` | Danh bạ | Tìm kiếm/lọc nhóm, thêm/sửa/xoá (RHF + Zod); xoá chỉ admin (RBAC) |
| `/workflows` | Quy trình tự động hóa | Thẻ **Kết nối Gmail** (trạng thái, đồng bộ hộp thư, kiểm tra kết nối, gửi email thử, bảng Email gần đây) + 9 quy trình, bật/tắt (admin), chạy thử thật (task/thông báo/audit/email), nhật ký thực thi thật + nhật ký mẫu |
| `/trash` | **Thùng rác** | Lô hàng & liên hệ đã xoá mềm (kèm thời điểm xoá); **Khôi phục** chỉ admin (staff chỉ xem); link ở sidebar |

## Hợp đồng API đã dùng

| Method | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/operations`, `/operations/:id` | 3 mảng vận hành (kèm `risks`) |
| GET | `/operations/:id/{cutoffs,queue,risks}` | Dữ liệu dashboard |
| GET | `/shipments?page&pageSize&opsId&stage&q&sort&order` | Phân trang server → `{ items, total, page, pageSize, pages }` (mặc định pageSize 30, sort id desc) |
| POST/PATCH/DELETE | `/shipments[/:id]` | DELETE yêu cầu admin |
| GET | `/shipments/:id` | Chi tiết lô + `quoteItems, payments, tasks, approvals, documents, history` |
| POST | `/shipments/:id/payments` | Ghi thanh toán → cập nhật `paidAmount` |
| POST/PATCH/DELETE | `/shipments/:id/tasks[/:taskId]` | Công việc của lô |
| POST | `/shipments/:id/approvals`; PATCH `/shipments/:id/approvals/:id` | Duyệt/từ chối (**admin**), thu hồi |
| POST/GET download/DELETE | `/shipments/:id/documents[/:docId]` | Upload multipart (≤10MB), tải kèm Bearer, xoá |
| GET | `/audit-logs?entityType&entityId&limit` | Lịch sử thao tác |
| GET | `/cutoffs`; PATCH `/cutoffs/:id` | `{ docsUpdated }` |
| GET/POST/PATCH/DELETE | `/contacts[/:id]` | DELETE yêu cầu admin |
| GET | `/carriers`, `/vision-feeds` | |
| GET/PATCH | `/claims[/:id]` | `{ status }` |
| GET | `/debit-notes`; POST `/debit-notes/:id/reconcile` | |
| GET | `/workflows`; PATCH `/workflows/:id` (admin); POST `/workflows/:id/run`; GET `/workflow-runs`; GET `/workflows/:id/runs`; GET `/notifications/stream` (SSE); GET `/email/status`; GET `/email/intake`; POST `/email/sync`; POST `/email/test-connection` (admin); POST `/email/send` (admin) | |
| GET | `/stages` | Danh sách 8 chặng |

Types: `src/api/types.ts`; hooks & query keys: `src/api/hooks.ts`; mock: `src/api/mockApi.ts` + `src/data/mockData.ts`.

## Cấu trúc

```
frontend/
  src/
    api/        client.ts (fetch + ApiError + Bearer token), mockApi.ts, hooks.ts, types.ts
    auth/       AuthContext.tsx (dev + OIDC), RequireAuth.tsx
    components/ CutoffTimeline, ShipmentDetailPanel (8 tab hồ sơ lô), ShipmentFormModal, ContactFormModal, icons, ui (PageHeader/Modal/Field/Banner)
    data/       mockData.ts (dữ liệu mẫu có type)
    layout/     AppLayout.tsx (sidebar tối, chọn mảng, theme sáng/tối, đổi user dev/đăng xuất OIDC, menu mobile)
    lib/        format.ts (tiền/ngày), shipment.ts (nhãn chặng, badge, nhóm liên hệ)
    components/ ContainerTrackingCard (Traqo), HsCodeCard (mã HS, VI/EN), RagAskCard (POC RAG), GmailCard (Gmail IMAP/SMTP), DebitNoteFormModal, RateCardFormModal, ShipmentDetailPanel, ...
    pages/      Login, Dashboard, Shipments, Docs, Vision, Audit, Carriers, Contacts, Workflows, Trash, Users, AuthCallback
    styles/     app.css (Theme B light/dark, form, modal, virtual table, …)
  scripts/e2e-check.cjs   E2E full-stack (cần backend + vite dev)
  screenshots/            ảnh chụp E2E sinh tự động (đã gitignore; ảnh chọn lọc cho README ở ../docs/screenshots/)
```

## Quản lý người dùng & phân quyền (`/users`, admin)

- Menu **Người dùng** trong sidebar chỉ hiện với vai trò `admin`; staff vào trực tiếp `/users` thấy thông báo “Không có quyền truy cập” (API `/users` trả 403).
- Danh sách tài khoản (username, họ tên, email, vai trò, trạng thái, đăng nhập gần nhất, ngày tạo), thống kê nhanh, **+ Thêm người dùng**, **Sửa** (họ tên/email/vai trò/trạng thái/mật khẩu mới tuỳ chọn), **Khoá/Mở khoá**, **Xoá** (modal xác nhận), badge “Bạn” cho tài khoản đang đăng nhập (ẩn nút khoá/xoá; không cho tự hạ quyền).
- **Ma trận phân quyền** theo vai trò Quản trị/Nhân viên; form validate phía client (username, email, mật khẩu ≥6) + lỗi từ backend (409 trùng, 400 tự thao tác, 409 admin cuối cùng).
- Mock mode: API `/users` & `/auth/login` mô phỏng bằng state trong bộ nhớ; token là `dev-{id}`.

## Kiểm thử

- `npm run typecheck` / `npm run build` — PASS (**99/99 E2E PASS**; trang đăng nhập /login, **quản lý người dùng `/users`**, CSV danh bạ, Debit Note/rate card CRUD, **OCR Tesseract local (fixture ảnh invoice PNG)**, thông báo + duyệt 2 cấp + **SSE realtime**, **workflow engine thật (event upload + manual run + nhật ký UI)**, **Gmail card (unconfigured + API 503/intake)**, Traqo tracking).
- **E2E full-stack** (`scripts/e2e-check.cjs`) chạy Chromium thật với backend FastAPI + DB sạch: **trang /login** (chuyển hướng khi chưa đăng nhập, validate rỗng, sai mật khẩu → 401, hiện/ẩn mật khẩu, tài khoản demo admin/123456, đăng xuất → form trống, đăng nhập user/123456), dashboard (KPI, **ô Theo dõi container Traqo**, cut-off), bảng ảo hoá + phân trang server, tìm kiếm server, sort customer asc, validate Zod, tạo/sửa/xoá lô, 8 tab hồ sơ, upload/download/xoá tài liệu, OCR mô phỏng + chạy lại, **OCR Tesseract local với ảnh invoice PNG (fixture `scripts/fixtures/ocr-invoice.png` → provider `tesseract`, trích `INV-E2E-001`, `HS Code` rồi xoá tài liệu)**, duyệt 2 cấp, thanh toán, lịch sử, thùng rác/khôi phục, toggle cut-off, đóng claim, đối soát Debit Note, Debit Note/rate card CRUD, chẩn đoán hãng tàu, liên hệ CRUD + nhập/xuất CSV, RBAC admin/staff (UI + API 403), workflow, chuông thông báo + đọc tất cả, **focus trap modal**, **điều hướng bảng bằng bàn phím**, theme tối, mobile 390 không tràn ngang, **0 lỗi console** → **ALL PASS (107/107)**.
- Kiểm tra riêng: chế độ mock (`vite preview`, build mặc định) chạy được dashboard, shipments 60/36 lô, tạo liên hệ, toggle workflow; chế độ OIDC (đặt `VITE_OIDC_AUTHORITY`) hiển thị màn đăng nhập và chặn app shell.
- **Responsive QA** (`node scripts/qa-responsive.cjs`, cần frontend + backend đang chạy): (10 route gồm `/users` + trang `/login`) × 2 theme × 3 viewport (1440/1280/390) → **66/66 PASS**, không tràn ngang cấp trang.
- **Contrast QA** (`node scripts/qa-contrast.cjs`): (10 route gồm `/users` + trang `/login`) × 2 theme (light/dark) → **0 phần tử dưới AA** (**22/22** lượt PASS, đã chạy lại sau merge Codex review & GmailCard/i18n trên Docker; sửa badge `.notif-count` dark theme) (ước lượng computed style: 4.5:1 chữ thường / 3:1 chữ lớn, bỏ qua aria-hidden/disabled). Chạy lại 2 script QA sau khi đổi CSS/theme.
- **CI:** `deploy/ci/github-actions-ci.yml` (kích hoạt bằng `scripts/install-ci.sh` → `.github/workflows/ci.yml`; push workflow cần token có scope `workflow`) — backend pytest (SQLite + PostgreSQL service, Alembic upgrade/check), frontend typecheck + build, E2E full-stack (Chromium cài qua `browser-actions/setup-chrome`, backend SQLite + Alembic, Vite API thật), upload ảnh E2E.
- Backend pytest: xem `../backend/README.md` (**184 tests PASS** trên SQLite & PostgreSQL, gồm đăng nhập dev `/auth/login`, quản lý người dùng `/users`, OIDC, hardening, backup, CSV, rate card, Debit Note CRUD, notifications + SSE realtime, OCR Tesseract local, duyệt nhiều cấp, Traqo container tracking, tra cứu mã HS, POC RAG, workflow engine thật, Gmail connector).

### Chạy E2E

```bash
# terminal 1 — backend DB sạch
cd backend && rm -f e2e_logiai.db && DATABASE_URL=sqlite:///./e2e_logiai.db AUTH_MODE=dev .venv/bin/python -m uvicorn app.main:app --port 8000
# terminal 2 — frontend nối backend
cd frontend && VITE_USE_MOCK=false VITE_API_BASE_URL=/api npm run dev
# terminal 3
cd frontend && node scripts/e2e-check.cjs
```

## Giới hạn hiện tại / việc tiếp theo

- Code-split theo route (`React.lazy` + `Suspense`) + `ErrorBoundary` root & theo route; vendor tách chunk — không còn cảnh báo >500 kB (lớn nhất vendor-react ~224 kB, vendor ~227 kB, index ~144 kB).
- Đã kiểm responsive/contrast toàn bộ 9 route × 2 theme; **mới chạy Chromium**, chưa test Firefox/Safari/Edge thật và screen reader.
- Feature parity: trang **Danh bạ** có Nhập/Xuất CSV; **Kiểm soát bảng giá cước** có CRUD Debit Note + rate card (sửa/xoá rate card admin); tab Tài liệu hiển thị kết quả OCR kèm badge theo provider (**OCR Tesseract (local)** / **OCR PDF text** / **OCR văn bản** / **OCR mô phỏng**), độ tin cậy + Chạy lại OCR; backend dùng Tesseract local thật (fallback mô phỏng khi thiếu binary/ngôn ngữ), mock mode vẫn trả provider `mock`; **Công việc & Duyệt** hỗ trợ duyệt nhiều cấp (tiến độ x/y, lịch sử quyết định); topbar có **chuông thông báo** (badge chưa đọc, panel, đọc tất cả, poll 30s). OCR/Debit Note/chưa nối dịch vụ thật; mock mode reset state khi reload.

- Đã có upload tài liệu lô (mock lưu metadata; backend thật local storage/S3); chưa có sửa/xoá quote items & tờ khai hải quan trên UI (chỉ hiển thị).
- Mock mode không thực thi RBAC duyệt (UI ẩn nút Duyệt/Từ chối với staff; backend thật chặn 403).
- OIDC mới ở mức code + kiểm tra màn đăng nhập (chưa có IdP thật để test end-to-end); refresh token dùng automaticSilentRenew của oidc-client-ts.
- RBAC phía client chỉ ẩn nút; backend là nơi thực thi thật (403). Mock mode lưu state trong bộ nhớ nên **F5/reload trang sẽ reset** dữ liệu (kể cả thùng rác) về seed.
- **i18n toàn giao diện VI/EN:** nút `VI | EN` ở topbar (và trang login), mặc định tiếng Việt, lưu `logiai-frontend-lang`; `src/lib/i18n.ts` (`useI18n`, `t(vi,en,vars)`); dịch nav/page/modal/toast/label/validation, định dạng số & đơn vị theo ngôn ngữ; nội dung HS/RAG dùng chung key ngôn ngữ. Dữ liệu mẫu trong `data/*`/`mockApi.ts` và message lỗi backend giữ nguyên; chưa chạy lại E2E/QA sau i18n (đã pass `tsc --noEmit` + `vite build`). Chưa test Firefox/Safari/Edge thật và screen reader.

Ảnh giao diện chọn lọc xem tại [`../docs/screenshots/`](../docs/screenshots/).

## Quản lý người dùng: mã NV/phòng ban & Chat nội bộ (29/12/2026)

- **UsersPage/UserFormModal:** thêm field **Mã số NV** (`#user-employee-code`, max 50) & **Phòng ban** (`#user-department`, max 100) ở form thêm/sửa (prefill khi sửa), hiển thị 2 cột trong bảng.users; `AdminUser`, `UserCreateInput`, `UserUpdateInput`, mock API validate trùng mã NV (409)/cập nhật; seed mock `NV001/Ban Điều hành`, `NV002/Phòng Vận hành`.
- **ChatWidget:** mount trong `AppLayout` (sau khi đăng nhập); nút nổi `.chat-fab` góc phải dưới với icon SVG + badge chưa đọc; panel `.chat-panel` danh sách đồng nghiệp (search tên/mã NV/phòng ban/role, badge Admin, unread, tin cuối), hội thoại bubble mine/khác, thời gian + “Đã xem”, textarea Enter gửi / Shift+Enter xuống dòng, polling contacts 5s + messages 4s, tự mark read, đóng × / Esc / đổi tài khoản reset; responsive mobile `@media (max-width: 600px)`; i18n VI/EN; hooks `useChatContacts/useChatMessages/useSendChatMessage/useMarkChatRead`; mock API `/chat/contacts|messages|read` với tin mẫu (unread cho admin) và state thật trong bộ nhớ.
- **CSS:** thêm styles chat dùng token `--ops-*` (light/dark), sửa `.gmail-error` dùng `--ops-crit` để đạt contrast AA dark; QA contrast **22/22 ALL PASS**, responsive **66/66 ALL PASS**.
- **E2E:** thêm check form mã NV/phòng ban + 4 check chat (nút nổi, contacts NV002/Phòng Vận hành, gửi tin, đóng) → **103/103 ALL PASS**; backend pytest **127 passed**.

## Chat nhóm, tệp/ảnh & SSE realtime (29/12/2026)

- **Types/hooks:** `ChatAttachment`, `ChatGroup`, `ChatGroupMessage`, `ChatGroupCreateInput`, `ChatGroupMessageInput`; `useUploadChatAttachment` (multipart `/chat/attachments`), `useChatGroups`, `useCreateChatGroup`, `useUpdateChatGroup`, `useChatGroupMessages`, `useSendChatGroupMessage`, `useMarkChatGroupRead`; `useChatStream(enabled, token)` — fetch SSE `/chat/stream` kèm Authorization, parse `event: chat` → invalidate `["chat"]`, backoff tới 15s, bỏ qua mock; **chỉ mở khi panel chat đang mở** (badge khi đóng cập nhật theo polling 20s; tránh nhiều kết nối SSE dư khi điều hướng/QA).
- **ChatWidget:** tab **Trực tiếp / Nhóm**; tạo nhóm (chọn thành viên checkbox, tên nhóm), danh sách nhóm (members, tin cuối, unread), hội thoại nhóm có tên người gửi; composer dùng chung cho 1-1/nhóm: nút 📎 mở file input ẩn (`image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.zip`, tối đa 10MB client-side), chip tệp + nút xoá, upload trước khi gửi rồi gửi `attachmentId` (có thể gửi chỉ tệp); hiển thị tệp/ảnh: ảnh tải blob qua `apiDownload` (có auth) → preview object URL, tệp khác nút Tải xuống; `.chat-msg-sender` cho nhóm; SSE mở khi panel open, polling 20s fallback; giữ selector E2E cũ (`.chat-fab`, `.chat-contact`, `.chat-input`, `.chat-send`, `.chat-bubble`, `.chat-close`).
- **Mock API:** `/chat/attachments` (mockUpload → metadata), `/chat/groups` GET/POST, `/chat/groups/:id/messages` GET/POST, `/chat/groups/:id/read`; nhóm mẫu “Điều phối XNK”; `mockDownload` trả file mô phỏng cho `/chat/attachments/:id`; tin nhắn có `attachmentId/attachment`.
- **CSS:** tabs, group create/member picker, attachment chip/button/preview, sender label; dùng token theme; contrast/responsive QA ALL PASS.
- **E2E:** thêm 2 check nhóm (tạo nhóm mở hội thoại + có nút đính kèm; gửi tin nhóm) → **105/105 ALL PASS**; backend pytest **130 passed** SQLite & PostgreSQL (13 migration). Mock CDP smoke: tạo nhóm mock OK, 0 lỗi console.

## Quá trình/deadline lô hàng & nhắc qua chat (29/12/2026)

- Types `ShipmentDeadline`, `ShipmentDeadlinesResult`, `DeadlineReminderResult`; hooks `useShipmentDeadlines(shipmentId)` (staleTime 0, refetchOnMount="always", 30s) và `useRemindDeadline(shipmentId)` (invalidate `["chat"]`); `useInvalidateShipment` + `useUpdateCutoff` invalidate cache `["shipment-deadlines", id]` để task/cutoff mới hiển thị ngay.
- `ShipmentDeadlineCard` (mount trong tab **Tổng quan** của `ShipmentDetailPanel`, dưới stepper chặng): badge đếm còn ≤3 ngày/quá hạn; mỗi item có badge `Còn 2 ngày`/`Còn 3 ngày`/`Quá hạn N ngày`/`Hạn hôm nay`/`Sắp tới`/`Đã xong`, hạn, chủ lô, assignee, recipient; **admin click dòng** `.deadline-hit` → gọi reminder → banner “Đã gửi nhắc nhở tới … qua chat” + `openChatWithUser(recipient.id)` (event bus `lib/chatBus.ts`), ChatWidget lắng nghe `CHAT_OPEN_EVENT` mở panel tới đúng nhân viên; staff chỉ xem. Mobile responsive.
- Mock API: `GET /shipments/:id/deadlines` & `POST /shipments/:id/deadlines/remind` tính deadline từ state.tasks + state.cutoffs, tạo mock ChatMessage `[Nhắc hạn]`.
- E2E thêm 2 check (card còn 2 ngày click được; click gửi nhắc + mở chat Nguyễn Thu Hà) → **107/107 ALL PASS**; backend pytest **132 passed** SQLite & PostgreSQL.

## Tắt đính kèm trong chat (29/12/2026)

- `ChatWidget` chỉ còn chat chữ + nhóm + nhắc deadline: bỏ nút/nhập tệp, chip/preview/tải tệp; tin cũ có tệp hiển thị “Tệp/ảnh đã bị tắt”. Xoá cache `["chat"]` khi đổi tài khoản; deadline cache invalidations bổ sung cho update shipment/run workflow/reconcile debit note. E2E vẫn **107/107 ALL PASS**, backend **133 passed**.

## P1 phase 1–2 frontend (30/12/2026)

- Shipment stage select chỉ chặng hiện tại/kế tiếp; lô mới ẩn stage (new), lô closed chỉ xem; DetailPanel thêm form sửa booking/quote (quoteItems + trạng thái)/customs/invoice; DocsPage tách trạng thái & nút CFS/SI; E2E **107/107 ALL PASS**.

### P1 hoàn tất frontend (30/12/2026)

- Approval UI ẩn nút duyệt với người yêu cầu/người đã duyệt, chỉ requester/admin thấy Thu hồi; gửi `expectedLevel` + `Idempotency-Key` theo intention cho payment/approval (giữ khi retry); E2E 2 cấp dùng admin thứ 2 `manager`, staff tự tạo yêu cầu và thu hồi. E2E **107/107 ALL PASS**.

## Hãng tàu thủ công (30/12/2026)

- Form thêm/sửa lô có mã hãng tàu (datalist từ `/carriers`, nhập tay được); tab Booking dùng datalist; trang Nhà vận chuyển thêm form thêm mã/tên/nhóm dịch vụ. E2E 107/107.

## Form lô mới: cảng/FCL/LCL/danh bạ/owner (30/12/2026)

- Form chọn danh bạ để điền khách hàng; điểm đi/điểm đến chọn cảng hoặc nhập tay; FCL có dòng container loại × số lượng, LCL nhập CBM/kg/kiện; dropdown dịch vụ & Incoterm; staff owner readonly, admin chọn từ danh sách user; datalist mã hãng tàu. E2E 107/107.

## Hồ sơ lô dạng modal + nhãn mảng (30/12/2026)

- Click dòng lô mở modal lớn `#shipDetailCard` thay vì card inline; 8 tab giữ nguyên, body khóa cuộn danh sách, tab panel tự cuộn, Esc/click nền/Đóng; top selector hiển thị Xuất khẩu/Nhập khẩu cho staff (Nội địa cho admin/user được giao); E2E 107/107.

## Claims/POD/Workflow UI (31/12/2026)

- VisionPage: tạo claim gắn lô, nhận xử lý/đóng claim kèm lý do + expectedVersion. Documents: chọn category (POD/Invoice/B/L...). Workflows: chọn lô bắt buộc để chạy thử. E2E 107/107.

## Tracking/OCR/Rate quote UI (31/12/2026)

- Tracking card không điền sẵn container demo, check digit client, clear kết quả cũ, cột ngày dự kiến tách ATD; E2E 107/107.

## Vision/e-POD UI (31/12/2026)

- Vision tạo kiểm tra gắn lô + hiển thị shipmentId; Documents có nút xác minh POD + badge đã xác minh; E2E 107/107.
