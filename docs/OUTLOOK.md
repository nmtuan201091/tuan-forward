# Kết nối Outlook / Microsoft 365 (OAuth2 IMAP/SMTP)

TunForwarder hỗ trợ **cả Gmail và Outlook cùng lúc**:
- Gmail: thẻ **Kết nối Gmail** + API `/email/*` (App Password hoặc OAuth2).
- Outlook/Microsoft 365: thẻ **Kết nối Outlook** + API `/outlook/*` — **bắt buộc OAuth2 XOAUTH2** (Microsoft đã tắt basic auth/App Password cho IMAP/SMTP của Outlook.com và Microsoft 365).

Cả hai dùng chung pipeline nhận chứng từ như Gmail: quét UNSEEN bằng `BODY.PEEK[]` → claim Message-ID → tệp đính kèm vào hồ sơ lô (theo mã `SHP/IMP-xxxxxx`) → OCR Tesseract → workflow `document.uploaded` → thông báo SSE; người gửi phải nằm trong allowlist/Danh bạ; mã lô sai/nhiều mã → `unmatched`; chống trùng theo Message-ID; trạng thái trong bảng `email_intake` có cột `provider` (`gmail`/`outlook`).

## 1. Tạo Azure App Registration (một lần)

1. Vào **Microsoft Entra ID** (Azure Portal) → **App registrations** → **New registration**.
   - Name: `TunForwarder`.
   - Supported account types:
     - `Outlook.com` / `Hotmail.com` cá nhân: chọn **Personal Microsoft accounts only** (dùng `OUTLOOK_TENANT=consumers`).
     - Cả tài khoản công ty (Microsoft 365) + cá nhân: **Accounts in any organizational directory and personal Microsoft accounts** (`OUTLOOK_TENANT=common`).
     - Chỉ tenant công ty: chọn tenant của bạn (`OUTLOOK_TENANT=<tenant-id hoặc domain>`).
   - Redirect URI: chọn **Mobile and desktop applications** → `http://localhost:53682/callback`.
2. **Authentication** → bật **Allow public client flows = Yes** (cho script PKCE, không cần client secret). Nếu muốn confidential client: thêm Web redirect `http://localhost:53682/callback` + tạo **Client secret** trong Certificates & secrets.
3. **API permissions** → Add a permission:
   - **APIs my organization uses** → **Office 365 Exchange Online** → Delegated permissions: `IMAP.AccessAsUser.All`, `SMTP.Send`.
   - **Microsoft Graph** → Delegated: `User.Read`, `offline_access`.
   - Bấm **Grant admin consent** nếu là tài khoản công ty (admin có thể bật IMAP/SMTP cho mailbox trong Exchange admin center).
4. Copy **Application (client) ID** (và client secret nếu dùng).

## 2. Lấy refresh token bằng script có sẵn

```bash
# Linux/macOS/WSL (từ thư mục repo)
OUTLOOK_OAUTH_CLIENT_ID=<client-id> OUTLOOK_TENANT=consumers \
  backend/.venv/bin/python backend/scripts/outlook_oauth_setup.py
# Nếu dùng client secret (confidential client): thêm OUTLOOK_OAUTH_CLIENT_SECRET=<secret>
```

Windows PowerShell:

```powershell
$env:OUTLOOK_OAUTH_CLIENT_ID="<client-id>"
$env:OUTLOOK_TENANT="consumers"   # hoặc common / tenant-id
backend\.venv\Scripts\python.exe backend\scripts\outlook_oauth_setup.py
```

Script mở URL đăng nhập Microsoft (hoặc in URL để bạn copy sang trình duyệt Windows), nhận callback tại `http://localhost:53682/callback`, đổi authorization code lấy token và in ra **refresh_token**. Copy token vào file cấu hình — **không commit/chia sẻ token**.

## 3. Cấu hình `.env`

- **Chạy Docker:** file `.env` ở **thư mục gốc repo**, cạnh `docker-compose.yml` (Windows: `D:\DSH\LogisticWeb\.env`; WSL: `/mnt/D/DSH/LogisticWeb/.env`).
- **Chạy local không Docker:** `backend/.env`.

```env
OUTLOOK_ADDRESS=your.account@outlook.com
OUTLOOK_OAUTH_CLIENT_ID=<application-client-id>
OUTLOOK_OAUTH_CLIENT_SECRET=            # có thể để trống nếu dùng public client PKCE
OUTLOOK_OAUTH_REFRESH_TOKEN=<refresh-token>
OUTLOOK_TENANT=consumers                # consumers | common | organizations | <tenant-id>
OUTLOOK_IMAP_HOST=outlook.office365.com
OUTLOOK_IMAP_PORT=993
OUTLOOK_SMTP_HOST=smtp.office365.com
OUTLOOK_SMTP_PORT=587                   # STARTTLS (connector tự dùng STARTTLS, không dùng 465)
OUTLOOK_INTAKE_FOLDER=INBOX
OUTLOOK_POLL_SECONDS=60                 # 0 = tắt poll tự động, chỉ quét tay
OUTLOOK_MAX_MESSAGES=10
OUTLOOK_OPS_EMAIL=your.account@outlook.com
OUTLOOK_DEFAULT_SHIPMENT=               # (tuỳ chọn) lô nhận email không có mã lô
OUTLOOK_ALLOWED_SENDERS=your.account@outlook.com   # email/domain được phép; rỗng = chỉ email trong Danh bạ
OUTLOOK_ALLOW_DEV_AUTH=true             # CHỈ local/kiểm thử: cho phép Outlook thật khi AUTH_MODE=dev
OUTLOOK_TIMEOUT_SECONDS=20

# Workflow action send_email dùng provider nào (rỗng = Gmail nếu cấu hình, không thì Outlook)
# MAIL_SEND_PROVIDER=outlook
```

Sau khi sửa `.env`: **Docker** chạy `docker compose up -d api` (compose đã forward toàn bộ `OUTLOOK_*` + `MAIL_*` vào container `api`); **local** khởi động lại backend.

> `OUTLOOK_ALLOW_DEV_AUTH=true` chỉ dùng khi chạy local với `AUTH_MODE=dev` (token demo dễ đoán) — mặc định bị chặn 403. Production dùng `AUTH_MODE=oidc` (không cần biến này).

## 4. API & UI

| Endpoint | Quyền | Mô tả |
| --- | --- | --- |
| `GET /outlook/status` | user | Trạng thái Outlook (`provider: "outlook"`, configured, authMode `oauth2`, hosts, pollSeconds, intakeEnabled, authBlocked, senderPolicy, opsEmail…) — không trả secret |
| `GET /outlook/intake?limit=` | user | Email Outlook đã xử lý (lọc `provider="outlook"`) |
| `POST /outlook/sync` | user | Quét hộp thư Outlook UNSEEN ngay (IMAP); chưa cấu hình → 503; dev-mode chưa bật `OUTLOOK_ALLOW_DEV_AUTH` → 403 |
| `POST /outlook/test-connection` | **admin** | Kiểm tra IMAP + SMTP Outlook |
| `POST /outlook/send` | **admin** | Gửi email qua Outlook SMTP (`{to, cc?, subject, body}`), trả `refused{}` nếu một phần người nhận bị từ chối, audit `Gửi email` |

- **UI:** trang **Quy trình tự động hoá** (`/workflows`) hiển thị 2 thẻ cạnh nhau: **Kết nối Gmail** và **Kết nối Outlook** — trạng thái, tài khoản, chế độ quét, chính sách người gửi, nút Đồng bộ hộp thư / Kiểm tra kết nối / Gửi email thử, bảng Email gần đây (có badge trạng thái Đã nhập/Chưa gắn lô/Từ chối/Bỏ qua/Lỗi).
- **Workflow `send_email`:** chọn provider theo thứ tự `params.provider` → `MAIL_SEND_PROVIDER` → Gmail nếu đã cấu hình, không thì Outlook. Lwf-prealert gửi tới `<provider>_OPS_EMAIL` khi sự kiện đổi ETA thật; chạy thử tay không gửi email thật.

## 5. Kiểm tra & xử lý lỗi

- **Kiểm tra nhanh:** vào `/workflows` → thẻ **Kết nối Outlook** → **Kiểm tra kết nối**; hoặc `POST /outlook/test-connection` (admin). Gửi email thật có tiêu đề `Bộ chứng từ lô SHP-261204` + đính kèm từ địa chỉ trong `OUTLOOK_ALLOWED_SENDERS` → **Đồng bộ hộp thư ngay** → kiểm tra `/outlook/intake`, tab Tài liệu lô, thông báo SSE.
- **`AADSTS` / consent / invalid_grant:**
  - `AADSTS65001` / consent required → admin chưa grant consent hoặc user chưa đồng ý scope → cấp lại quyền hoặc tạo refresh token mới.
  - `AADSTS70000`/`invalid_grant` → refresh token hết hạn/bị thu hồi (đổi mật khẩu, admin revoke) → chạy lại `backend/scripts/outlook_oauth_setup.py`.
  - `AADSTS90002` / tenant sai → tài khoản @outlook.com dùng `consumers`, tài khoản công ty dùng `common` hoặc tenant-id.
- **IMAP/SMTP bị tắt trên Microsoft 365:** admin Exchange cần bật IMAP/SMTP cho mailbox; personal Outlook.com bật trong Settings → Mail → Sync email / POP and IMAP.
- **`403 ... OUTLOOK_ALLOW_DEV_AUTH`:** đặt `OUTLOOK_ALLOW_DEV_AUTH=true` khi chạy local `AUTH_MODE=dev`, hoặc dùng `AUTH_MODE=oidc`.
- **Email bị `rejected`:** người gửi không có trong `OUTLOOK_ALLOWED_SENDERS`/Danh bạ → thêm địa chỉ/domain hoặc gửi lại từ địa chỉ được phép.
- **`503 Chưa cấu hình Outlook…`:** thiếu `OUTLOOK_ADDRESS` hoặc OAuth (`OUTLOOK_OAUTH_CLIENT_ID` + `OUTLOOK_OAUTH_REFRESH_TOKEN`) → sửa `.env`, restart backend/container.
- **Gửi lỗi `refused`:** một phần người nhận bị SMTP từ chối; API trả `refused{}` + message, UI báo lỗi.
- **Giới hạn POC:** mỗi provider 1 hộp thư; Outlook chưa test với tài khoản/Microsoft 365 thật trong môi trường dev (test tự động dùng fake IMAP/SMTP/OAuth token); chưa dùng Microsoft Graph (chỉ IMAP/SMTP OAuth2); chưa có IMAP IDLE push; chưa tự gán lại email `unmatched`/`rejected`/row `processing`; email khách từ Danh bạ cho `send_email` chưa hỗ trợ; test Firefox/Safari/Edge chưa chạy.

## 6. Kiểm thử tự động

`backend/tests/test_outlook.py` (5 test, fake IMAP/SMTP/httpx):
1. `/email/status` Gmail unconfigured tách biệt `/outlook/status` configured; dev-auth block 403 (`OUTLOOK_ALLOW_DEV_AUTH`); status không lộ secret.
2. OAuth token Microsoft: URL tenant `consumers`, scope `IMAP.AccessAsUser.All SMTP.Send offline_access`, cache/force refresh.
3. IMAP `outlook.office365.com:993` SSL verify + XOAUTH2 payload; SMTP `smtp.office365.com:587` thứ tự EHLO → STARTTLS (verify cert) → EHLO → AUTH XOAUTH2 (không dùng SMTP_SSL 465).
4. `/outlook/sync`: nhập tệp đính kèm → OCR → workflow → notification, từ chối người gửi lạ, intake lọc theo provider (Outlook không lẫn Gmail), dedupe.
5. `/outlook/send` + `/outlook/test-connection`; nhân viên 403; Gmail vẫn tách biệt.

Tổng backend **124 passed** SQLite & PostgreSQL (11 migration, `alembic check` sạch).

## Ghi chú bổ sung (29/12/2026)

- Dùng chung bộ lọc IMAP SEARCH theo allowlist/Danh bạ từ Gmail: `OUTLOOK_ALLOWED_SENDERS` (hoặc Danh bạ) giới hạn email được tải, tránh xử lý/đánh dấu đã đọc email UNSEEN lạ. Allowlist + Danh bạ rỗng → không fetch.
- Trong `.env` hiện tại, khối `OUTLOOK_*` đang là placeholder nên đã được comment; `POST /outlook/test-connection` trả 502 (OAuth Microsoft HTTP 400) — cần tạo Azure app + refresh token thật trước khi bỏ comment.
- Tổng test sau bổ sung bộ lọc: **124 passed** SQLite & PostgreSQL (11 migration).
