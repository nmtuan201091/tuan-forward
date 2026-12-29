# Keycloak OIDC cho TunForwarder (profile `oidc`)

Realm export `realm-tunforwarder.json` tạo sẵn: realm **tunforwarder**, client **tunforwarder-web** (public + PKCE S256, Authorization Code),
2 realm role **admin** / **staff**, 2 user mẫu và 2 protocol mapper:
- `realm roles to claim roles`: đưa realm roles vào claim `roles` (ID token + access token + userinfo).
- `audience tunforwarder-web`: thêm `aud = tunforwarder-web` vào access token (backend kiểm tra `OIDC_AUDIENCE`).

| User | Password | Vai trò trong app | Quyền |
|---|---|---|---|
| `admin` | `admin` | admin | Toàn quyền (xoá, duyệt/từ chối, bật/tắt workflow, khôi phục thùng rác) |
| `staff` | `staff` | staff | Xem/thêm/sửa, chạy thử workflow, thu hồi yêu cầu duyệt; không xoá/duyệt |

## Chạy thử (cần Docker daemon)

Từ thư mục gốc repo:

```bash
APP_ENV=development SEED_SAMPLE_DATA=true \
AUTH_MODE=oidc \
OIDC_ISSUER=http://localhost:8081/realms/tunforwarder \
OIDC_AUDIENCE=tunforwarder-web \
OIDC_JWKS_URL=http://keycloak:8080/realms/tunforwarder/protocol/openid-connect/certs \
VITE_OIDC_AUTHORITY=http://localhost:8081/realms/tunforwarder \
VITE_OIDC_CLIENT_ID=tunforwarder-web \
VITE_OIDC_REDIRECT_URI=http://localhost:8080/auth/callback \
docker compose --profile oidc up --build
```

> Docker Compose mặc định `APP_ENV=production`, `AUTH_MODE=oidc`, `SEED_SAMPLE_DATA=false`. Ví dụ trên dùng `APP_ENV=development SEED_SAMPLE_DATA=true` để có dữ liệu mẫu + tài khoản demo cho local; khi chạy production thật bỏ hai biến đầu (bắt buộc cấu hình OIDC_ISSUER/OIDC_AUDIENCE, không seed demo).

- Web: http://localhost:8080 — bấm **Đăng nhập OIDC**, đăng nhập `admin`/`123456` hoặc `user`/`123456`.
  Access token được gửi dạng `Authorization: Bearer …` tới API; đăng xuất dùng `signoutRedirect` (post logout về `/dashboard`).
- Keycloak console: http://localhost:8081/admin (bootstrap admin `admin`/`123456` — đổi bằng `KC_ADMIN_USER`/`KC_ADMIN_PASSWORD`).
- API: http://localhost:8000/docs (kiểm tra `AUTH_MODE=oidc`, `health.authMode`). Gán scope mảng cho staff OIDC trong **Người dùng** (email token phải trùng email user nội bộ) hoặc dùng owner/assignee.

### Vì sao `OIDC_ISSUER` != `OIDC_JWKS_URL`?

Trình duyệt nhận token với `iss = http://localhost:8081/realms/tunforwarder` (URL công khai), nên backend kiểm tra `iss` bằng URL đó.
Container `api` không truy cập được `localhost:8081` của host → đặt riêng `OIDC_JWKS_URL` trỏ vào service nội bộ `http://keycloak:8080/.../certs`
để lấy khoá công khai. Code backend: nếu có `OIDC_JWKS_URL` thì dùng trực tiếp (không gọi discovery), còn `iss` vẫn đối chiếu `OIDC_ISSUER`.

## Chạy OIDC ở dev (không Docker) nếu có Keycloak cục bộ

```bash
# backend
AUTH_MODE=oidc OIDC_ISSUER=http://localhost:8081/realms/tunforwarder OIDC_AUDIENCE=tunforwarder-web \
  OIDC_JWKS_URL=http://localhost:8081/realms/tunforwarder/protocol/openid-connect/certs \
  .venv/bin/python -m uvicorn app.main:app --port 8000
# frontend
VITE_USE_MOCK=false VITE_API_BASE_URL=/api \
VITE_OIDC_AUTHORITY=http://localhost:8081/realms/tunforwarder VITE_OIDC_CLIENT_ID=tunforwarder-web \
  npm run dev
```

`realm-tunforwarder.json` đã cho phép redirect `http://localhost:5173/*` & `http://localhost:8080/*`.

## Đã kiểm chứng ở đâu?

- **Unit/integration test backend (không cần IdP):** `backend/tests/test_oidc.py` sinh cặp khoá RSA, giả lập JWKS client + discovery, kiểm tra:
  chữ ký, hạn token, issuer, audience, map role từ claim `roles` & `realm_access.roles` (admin/staff), `/me` trả `mode: oidc`,
  401 khi thiếu/sai token, staff bị 403 ở endpoint admin.
- **Frontend:** màn đăng nhập OIDC (`RequireAuth`) đã kiểm tra hiển thị khi đặt `VITE_OIDC_AUTHORITY` (không render app shell); role lấy từ `roles`/`realm_access.roles`.
- **Chưa chạy Keycloak thật:** môi trường phát triển không có Docker daemon nên chưa import realm / đăng nhập thật với Keycloak;
  cần máy có Docker để nghiệm thu cuối bằng lệnh ở trên (nếu Keycloak đổi format import, kiểm tra log container `keycloak`).
