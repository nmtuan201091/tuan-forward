# Kết nối Gmail — nhận chứng từ (IMAP) & gửi email (SMTP)

> Muốn kết nối thêm **Outlook/Microsoft 365** song song Gmail? Xem **[OUTLOOK.md](OUTLOOK.md)** (API `/outlook/*`, thẻ **Kết nối Outlook** trên `/workflows`, OAuth2 Microsoft).

TunForwarder kết nối **Gmail** trực tiếp từ backend Python qua **IMAP** (đọc hộp thư nhận chứng từ) và **SMTP** (gửi email) — chạy trên Windows/macOS/Linux, **không cần cài Outlook** hay ứng dụng email nào.

## 1. Tính năng

- **Nhận chứng từ tự động/thủ công:** quét email **UNSEEN** trong thư mục `GMAIL_INTAKE_FOLDER` (mặc định `INBOX`), tối đa `GMAIL_MAX_MESSAGES` email/lần (mặc định 10).
  - Tìm mã lô `SHP-xxxxxx` / `IMP-xxxxxx` trong **tiêu đề + nội dung + tên tệp đính kèm**; nếu **không có mã** và đã đặt `GMAIL_DEFAULT_SHIPMENT` thì nhập vào lô mặc định; mã lô không tồn tại/đã xoá hoặc email chứa **nhiều mã** → `unmatched`, **không fallback** sang lô mặc định.
  - **Ủy quyền người gửi:** email phải từ địa chỉ khớp `GMAIL_ALLOWED_SENDERS` (email chính xác, `@domain` hoặc domain, phân tách dấu phẩy); nếu allowlist rỗng → phải là email có trong **Danh bạ**. Sai → `rejected` (không nhập tài liệu) + thông báo “Email Gmail bị từ chối” cho admin.
  - Tệp đính kèm → tài liệu hồ sơ lô (`ShipmentDocument`), tự chạy **OCR Tesseract local**, ghi audit `Tải lên tài liệu` (`source: gmail`), kích hoạt workflow `document.uploaded` (quy trình `lwf-doc-check`: tạo task đối chiếu + thông báo SSE). Lỗi một tệp được ghi vào cột lỗi, các tệp còn lại vẫn nhập tiếp.
  - Không khớp lô → trạng thái `unmatched`, **không nhập bừa**, tạo thông báo in-app “Email chứng từ chưa gắn lô”.
  - Không có tệp đính kèm hợp lệ (hoặc tệp > `MAX_UPLOAD_MB`) → `ignored`.
  - **Chống trùng & không mất email:** đọc bằng `BODY.PEEK[]` (không đánh dấu đã đọc khi fetch), **claim `Message-ID`** trong bảng `email_intake` (migration `362823eb3ad6_gmail_email_intake`) trước khi tạo tài liệu; chỉ đánh dấu `\Seen` sau khi kết quả được ghi bền; mỗi tệp cập nhật tiến độ `documents` ngay sau khi lưu.
- **Gửi email (SMTP):** API `POST /email/send` (admin), nút **Gửi email thử** trong thẻ Gmail (admin), và workflow action `send_email` (quy trình `lwf-prealert` gửi tới `GMAIL_OPS_EMAIL` khi **sự kiện thật** đổi ETA; chạy thử tay → bước `skipped`, không gửi email thật; chưa cấu hình Gmail → `skipped`). Nếu SMTP từ chối một phần người nhận, kết quả trả `refused{}` + thông báo; workflow coi bước đó `failed`.
- **An toàn kết nối:** IMAP/SMTP dùng `ssl.create_default_context()` (xác minh chứng chỉ + hostname), EHLO trước khi AUTH XOAUTH2; tên thư mục IMAP có tiếng Việt/ký tự đặc biệt được mã hoá modified UTF-7 + quote; Date header lỗi được chuẩn hoá. **Gmail thật (gửi/nhận) bị chặn 403 khi `AUTH_MODE=dev`** (token demo dễ đoán) trừ khi đặt `GMAIL_ALLOW_DEV_AUTH=true` — chỉ dùng cho local/kiểm thử; production dùng `AUTH_MODE=oidc`.
- **Quét tự động:** đặt `GMAIL_POLL_SECONDS=60` → backend tự quét hộp thư trong nền mỗi 60 giây (tối thiểu 10s; `0` = tắt, chỉ quét tay). Poll chạy in-process trong lifespan backend (1 worker).
- **UI:** thẻ **Kết nối Gmail** ở đầu trang **Quy trình tự động hoá** (`/workflows`): trạng thái cấu hình, tài khoản, kiểu xác thực, chế độ quét, nút **Đồng bộ hộp thư ngay**, **Kiểm tra kết nối** (admin), form **Gửi email thử** (admin), bảng **Email Gmail gần đây** (thời gian, người gửi/tiêu đề, lô, trạng thái Đã nhập/Chưa gắn lô/Bỏ qua/Lỗi, tệp & tài liệu đã lưu, lỗi).

## 2. Cách 1 — App Password (đơn giản, khuyến nghị)

Điều kiện: tài khoản Gmail bật **2-Step Verification** (nếu là Google Workspace và admin tắt App Password → dùng OAuth2 ở mục 3).

1. Bật xác minh 2 bước: https://myaccount.google.com/security → **2-Step Verification**.
2. Tạo App Password: https://myaccount.google.com/apppasswords → đặt tên `TunForwarder` → tạo mã **16 ký tự** (dạng `abcd efgh ijkl mnop`).
3. Bật IMAP: Gmail → **Cài đặt** → **Chuyển tiếp và POP/IMAP** → **Bật IMAP** (https://mail.google.com/mail/u/0/#settings/fwdandpop).
4. Thêm vào `backend/.env`:

```env
GMAIL_ADDRESS=docs.tunforwarder@gmail.com
GMAIL_APP_PASSWORD=abcdefghijklmnop      # 16 ký tự (có thể dán liền, không khoảng trắng)
GMAIL_OPS_EMAIL=ops@tunforwarder.dev     # (tuỳ chọn) email nhận cảnh báo từ workflow send_email
GMAIL_POLL_SECONDS=60                    # 0 = tắt poll tự động; 60 = tự quét mỗi 60 giây
GMAIL_ALLOW_DEV_AUTH=true                # CHỈ local/kiểm thử: cho phép Gmail thật khi AUTH_MODE=dev (mặc định bị chặn 403)
GMAIL_ALLOWED_SENDERS=khach@example.com,@phuongdong-demo.vn   # email/domain được phép; rỗng = chỉ email trong Danh bạ
# GMAIL_DEFAULT_SHIPMENT=SHP-261204      # (tuỳ chọn) lô nhận email KHÔNG có mã lô
```

5. **Khởi động lại backend** (cấu hình Gmail đọc lúc khởi động). Vào `/workflows` → thẻ **Kết nối Gmail** → **Kiểm tra kết nối** → **Đồng bộ hộp thư ngay**; hoặc gọi API bên dưới.

> Không dùng mật khẩu đăng nhập Gmail thường. Không commit `backend/.env` (đã gitignore). Nếu dùng `AUTH_MODE=oidc` thì không cần `GMAIL_ALLOW_DEV_AUTH`. Xem hướng dẫn cài đặt từng OS tại `docs/INSTALL.md`.

## 3. Cách 2 — OAuth2 (XOAUTH2) cho Google Workspace / không dùng App Password

1. Google Cloud Console (https://console.cloud.google.com/) → tạo project → **OAuth consent screen** (Internal/Testing) → **Credentials** → tạo **OAuth client ID** (Desktop app hoặc Web).
2. Scope cần xin: `https://mail.google.com/` (scope này cho phép IMAP/SMTP XOAUTH2; app External có thể cần xác minh).
3. Lấy refresh token: dùng **OAuth 2.0 Playground** https://developers.google.com/oauthplayground → gear ⚙️ → nhập đúng Client ID/Secret của bạn → scope `https://mail.google.com/` → Authorize → **Exchange authorization code for tokens** → copy **Refresh token**.
4. Thêm vào `backend/.env` (để trống `GMAIL_APP_PASSWORD`):

```env
GMAIL_ADDRESS=docs@yourdomain.com
GMAIL_OAUTH_CLIENT_ID=...
GMAIL_OAUTH_CLIENT_SECRET=...
GMAIL_OAUTH_REFRESH_TOKEN=...
```

Backend tự lấy access token qua `https://oauth2.googleapis.com/token` và dùng XOAUTH2 cho cả IMAP & SMTP; token hết hạn tự refresh. Vẫn cần bật IMAP trong cài đặt Gmail.

## 4. API & quyền

| Endpoint | Quyền | Mô tả |
| --- | --- | --- |
| `GET /email/status` | user | Trạng thái cấu hình: `configured`, `address`, `authMode` (`app_password`/`oauth2`/rỗng), `imapHost`, `smtpHost`, `intakeFolder`, `pollSeconds`, `intakeEnabled`, `defaultShipment`, `opsEmail`, `maxMessages`, `allowDevAuth`, `authBlocked`, `senderPolicy`, `allowedSenders`. **Không trả mật khẩu/token.** |
| `GET /email/intake?limit=` | user | Danh sách email đã xử lý (mới nhất trước, tối đa 100): sender, subject, shipmentId, status, attachments[], documents[], error, receivedAt, processedAt |
| `POST /email/sync` | user | Quét hộp thư UNSEEN ngay; trả `processed/imported/unmatched/rejected/ignored/duplicates/failed`, `messages[]`, `message`. Chưa cấu hình → **503**; bị chặn ở dev-mode → **403** `GMAIL_ALLOW_DEV_AUTH` |
| `POST /email/test-connection` | **admin** | Kiểm tra IMAP (select thư mục) + SMTP (`noop`) → `{imap:"ok", smtp:"ok", authMode, address, message}`; chưa cấu hình → 503 |
| `POST /email/send` | **admin** | Body `{to, cc?, subject, body}` → gửi email SMTP thật; trả `{messageId, to, cc, subject, authMode, refused{}, message}` (refused khi một phần người nhận bị từ chối); audit `Gửi email`; chưa cấu hình → 503; bị chặn dev-mode → 403; email sai → 422 |

- Cấu hình đọc từ biến môi trường/`backend/.env`: `GMAIL_ADDRESS`, `GMAIL_APP_PASSWORD`, `GMAIL_OAUTH_CLIENT_ID`, `GMAIL_OAUTH_CLIENT_SECRET`, `GMAIL_OAUTH_REFRESH_TOKEN`, `GMAIL_IMAP_HOST` (`imap.gmail.com`), `GMAIL_IMAP_PORT` (`993`), `GMAIL_SMTP_HOST` (`smtp.gmail.com`), `GMAIL_SMTP_PORT` (`465`), `GMAIL_INTAKE_FOLDER` (`INBOX`), `GMAIL_POLL_SECONDS` (`0`), `GMAIL_MAX_MESSAGES` (`10`), `GMAIL_DEFAULT_SHIPMENT`, `GMAIL_OPS_EMAIL`, `GMAIL_TIMEOUT_SECONDS` (`20`). Mẫu trong `backend/.env.example`.
- **Chưa cấu hình:** thẻ Gmail hiển thị hướng dẫn (không cần Outlook trên Linux), nút Đồng bộ/Kiểm tra/Gửi bị disable; API sync/test/send trả 503. **Bị chặn ở dev-mode:** banner cảnh báo trong thẻ Gmail + nút disable, API trả 403.

## 5. Luồng sử dụng gợi ý

1. Khách gửi email tiêu đề dạng **“Bộ chứng từ lô SHP-261204”** (hoặc nội dung/tên tệp có mã lô) kèm PDF/ảnh vào hộp thư Gmail đã cấu hình.
2. Trong vòng tối đa `GMAIL_POLL_SECONDS` giây (hoặc bấm **Đồng bộ hộp thư ngay**): tài liệu vào lô `SHP-261204`, OCR Tesseract chạy, workflow `lwf-doc-check` tạo task “Đối chiếu Invoice / Packing List / B/L cho lô SHP-261204” + thông báo SSE; xem tab **Tài liệu** của lô.
3. Email không có mã lô → thông báo “Email chứng từ chưa gắn lô”; xem bảng **Email Gmail gần đây** (`status: unmatched`). Cách xử lý: gửi lại email có mã lô; hoặc đặt `GMAIL_DEFAULT_SHIPMENT` rồi gửi email mới (email cũ đã `unmatched` được dedupe theo Message-ID nên không tự nhập lại — cần gửi lại hoặc xử lý thủ công).
4. Gửi email: dùng form **Gửi email thử** hoặc API `/email/send`; workflow đổi ETA (`lwf-prealert`) tự gửi tới `GMAIL_OPS_EMAIL` nếu đã cấu hình Gmail + email nhận.
5. Gmail filter gợi ý (tuỳ chọn): tạo filter trong Gmail cho email từ khách có tiêu đề chứa `SHP-`/`IMP-` → áp label `TunForwarder/Chứng từ`; nếu muốn chỉ quét label này, đặt `GMAIL_INTAKE_FOLDER=TunForwarder/Chứng từ` (tên label IMAP phải khớp; mặc định `INBOX`).

## 6. Bảo mật

- Credentials chỉ nằm trong `backend/.env` (gitignored); không trả qua API/UI, không ghi log.
- Nên dùng tài khoản Gmail chuyên dụng cho chứng từ (vd `docs@...`), bật 2FA; thu hồi App Password bất cứ lúc nào tại Google Account.
- OAuth2 scope `https://mail.google.com/` là toàn quyền thư — cân nhắc; Workspace dùng Internal app nếu được.
- Kết nối TLS: IMAP SSL 993, SMTP SSL 465 (có thể đổi host/port). Dữ liệu tài liệu lưu trong DB/storage của bạn; Gmail vẫn lưu bản gốc email.

## 7. Kiểm thử & xử lý lỗi

- **Test tự động:** `backend/tests/test_gmail.py` — **14 test**: parse MIME tiếng Việt + tệp đính kèm + Date lỗi; status/unauth/validation/unconfigured 503/403; status không lộ secret + chọn OAuth2; chặn Gmail thật ở `AUTH_MODE=dev` khi chưa đặt `GMAIL_ALLOW_DEV_AUTH` (403); sync email có tệp → tạo tài liệu + OCR + workflow + thông báo + audit + dedupe theo Message-ID + `_mark_seen` sau khi ghi DB; `unmatched` + thông báo + `GMAIL_DEFAULT_SHIPMENT`; mã lô sai/nhiều mã không fallback lô mặc định; từ chối người gửi lạ + chấp nhận email trong Danh bạ; SMTP gửi + partial refusal + kiểm tra kết nối; `BODY.PEEK[]`/ack; payload OAuth2 XOAUTH2 + TLS verifying; workflow `send_email` skipped khi chạy thử + success/failed khi sự kiện thật. **Dùng fake IMAP/SMTP — chưa gọi Gmail thật** (môi trường không có credentials). Cần nghiệm thu thủ công với Gmail thật trên máy bạn: điền `.env` (nhớ `GMAIL_ALLOW_DEV_AUTH=true` nếu còn `AUTH_MODE=dev` + `GMAIL_ALLOWED_SENDERS` hoặc thêm email vào Danh bạ), bấm Kiểm tra kết nối, gửi thử 1 email có mã lô từ địa chỉ được phép, 1 email không mã, 1 email người gửi lạ (kỳ vọng `rejected`), bấm Đồng bộ, xem `/email/intake` + tab Tài liệu + thông báo; thử Gửi email thử.
- **Lỗi thường gặp:**
  - `503 Chưa cấu hình Gmail…`: thiếu `GMAIL_ADDRESS` + (`GMAIL_APP_PASSWORD` hoặc đủ bộ OAuth2) → sửa `.env`, **restart backend**.
  - `403 Gmail thật bị chặn ở AUTH_MODE=dev…`: đặt `GMAIL_ALLOW_DEV_AUTH=true` (local) hoặc dùng `AUTH_MODE=oidc`.
  - Email hiện `rejected` / “bị từ chối”: người gửi không khớp `GMAIL_ALLOWED_SENDERS` và không có trong Danh bạ → thêm địa chỉ/domain vào allowlist hoặc Danh bạ, gửi lại email mới.
  - `LOGIN failed` / `Application-specific password required`: dùng App Password 16 ký tự (bật 2FA), không dùng mật khẩu thường; bật IMAP trong Gmail settings; kiểm tra Workspace admin có chặn App Password/IMAP không (→ dùng OAuth2).
  - `IMAP lỗi` / timeout: mạng chặn outbound 993/465 (firewall/proxy); tăng `GMAIL_TIMEOUT_SECONDS`; kiểm tra host/port.
  - `Không mở được thư mục Gmail 'X'`: tên label IMAP chưa đúng → để `INBOX`.
  - Email không được nhập: phải UNSEEN; có mã `SHP-xxxxxx`/`IMP-xxxxxx` trong tiêu đề/nội dung/tên tệp hoặc đặt `GMAIL_DEFAULT_SHIPMENT`; tệp ≤ `MAX_UPLOAD_MB`; xem cột lỗi trong bảng Email Gmail gần đây; email đã `unmatched` được dedupe nên gửi email mới sau khi sửa.
  - Gửi mail lỗi: kiểm tra địa chỉ người nhận/`GMAIL_OPS_EMAIL`, SMTP 465, tài khoản Gmail bị giới hạn gửi.
- **Giới hạn POC:** có Gmail + Outlook/Microsoft 365 (OAuth2; xem OUTLOOK.md), chưa Microsoft Graph/Zalo OA; một hộp thư, quét UNSEEN theo poll (không IDLE push tức thời); cấu hình credentials qua `.env` + restart (chưa có UI lưu credential); chưa tự gán lại email `unmatched`/`rejected` (dedupe Message-ID); workflow `send_email` gửi tới `GMAIL_OPS_EMAIL`/`params.to` (chưa lấy email khách hàng từ danh bạ); tệp lớn hơn giới hạn bị bỏ qua; đã test Gmail thật (App Password) 29/12/2026, chưa test OAuth2 Gmail thật; race claim khi crash giữa chừng có thể để lại row `processing` cần xử lý tay; chưa có outbox event/unique index task (xem `docs/TIEP-TUC-WINDOWS.md`).

## Lọc theo người gửi khi IMAP SEARCH (29/12/2026)

- `sync_inbox` chỉ tìm `UNSEEN` bằng `(UNSEEN FROM "<pattern>")` với các mẫu trong `GMAIL_ALLOWED_SENDERS` (email, `@domain`, `*@domain`, domain); nếu không có allowlist thì chỉ email trong Danh bạ; nếu cả hai rỗng thì **không tải email nào** (an toàn, tránh đánh dấu email lạ đã đọc).
- Lý do: poller `GMAIL_POLL_SECONDS=60` trên inbox cá nhân có nhiều UNSEEN không liên quan đã từng xử lý/đánh dấu đã đọc 40 email (rejected/ignored); đã khôi phục `\Unseen` cho 40 email đó qua IMAP và tắt poll trong `.env` hiện tại (`GMAIL_POLL_SECONDS=0`). Chỉ bật poll định kỳ khi dùng hộp thư chuyên dụng hoặc allowlist/ Danh bạ đúng.
- **Đã nghiệm thu Gmail thật 29/12/2026 trên Docker:** `POST /email/test-connection` OK (IMAP+SMTP, App Password 16 ký tự); `POST /email/send` OK; gửi email thật tiêu đề `Bộ chứng từ lô SHP-261204` + đính kèm `gmail-live-invoice.txt` → `POST /email/sync` → tài liệu `doc-64776c1ec5` vào SHP-261204, OCR text (`INV-LIVE-GMAIL-001`, HS `6201.92.00`, gross `7420 kg`), workflow `lwf-doc-check` 4 bước success, 0 email lạ bị đụng tới.
- **Còn chưa test thật:** Gmail OAuth2 (chỉ test fake), Outlook/Microsoft 365 thật (cần Azure app + refresh token theo docs/OUTLOOK.md).
