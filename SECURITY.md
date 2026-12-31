# Bảo mật repo public & API — TunForwarder/LogisticWeb

Repo này có thể public, nhưng **không được chứa secret thật**. Tài liệu này ghi chính sách, cấu hình production bắt buộc và checklist GitHub cần bật.

## 1. Trạng thái kiểm tra (31/12/2026)

- `python scripts/check_secrets.py --history`: **không phát hiện secret thật** trong tracked files và toàn bộ lịch sử git.
- Các giá trị trông giống secret trong repo chỉ là **placeholder/demo**: `backend/.env.example`, `frontend/.env.example`, test fixtures (`abcd efgh ijkl mnop`, `abcdefghijklmnop`), tài khoản demo dev (`admin/123456`, `user/123456`), MinIO demo (`minioadmin`).
- File local chứa secret **không được commit** và đã nằm trong `.gitignore`:
  - `.env`, `backend/.env`, `frontend/.env.local`, `frontend/.env.*.local`
  - `.docker-config/`, `.npm-cache/`, `.uv-cache/`, `.pgdata*/`, `backend/storage/`
  - `out/`, `scripts/outlook_signup.py`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*service-account*.json`
- Nếu bạn từng dán secret thật vào issue/PR/chat/commit cũ (kể cả commit đã xoá), phải **rotate ngay** secret đó (Gmail App Password, Traqo API key, OAuth client secret, mật khẩu DB, token GitHub…). Xoá file không đủ vì lịch sử Git vẫn còn.

## 2. Production bắt buộc

```env
APP_ENV=production
AUTH_MODE=oidc
SEED_SAMPLE_DATA=false
OIDC_ISSUER=https://<idp>/realms/<realm>
OIDC_AUDIENCE=<audience>
CORS_ORIGINS=https://<domain-that-goi-api>   # KHÔNG dùng *, localhost, 127.0.0.1; bắt buộc https://
ENABLE_API_DOCS=false                        # /docs, /redoc, /openapi.json tắt mặc định ở production
```

- Production **từ chối khởi động** nếu thiếu OIDC, bật seed demo, CORS là `*`/localhost/http hoặc CORS rỗng.
- API docs (`/docs`, `/redoc`, `/openapi.json`) **tắt ở production**; bật lại chỉ khi thật cần tạm thời: `ENABLE_API_DOCS=true` (khuyến nghị không bật).
- Không dùng tài khoản demo `admin/123456`, `user/123456`, `manager/123456` ở production; seed demo bị chặn ở production.
- Đổi mật khẩu PostgreSQL/Mongo/Redis/MinIO mặc định; không public port DB/Redis ra Internet.
- Bật HTTPS ở reverse proxy; chỉ mở port 443 (và port nội bộ cần thiết). Không expose `:8000`, `:5432`, `:6379`, `:9000` ra public.
- Backup chứa dữ liệu khách: mã hoá, phân quyền, không commit, không upload lên storage public.
- Dùng secret manager / GitHub Environment Secrets cho deploy; không đặt secret trong Dockerfile, compose, workflow hay mã nguồn.
- Gmail/Outlook: dùng App Password/OAuth2 riêng cho production, bật allowlist sender; rotate định kỳ.

## 3. API/source hiện đã bảo vệ

- Auth: production bắt buộc OIDC; dev token `dev-admin/dev-staff` bị chặn ở production.
- RBAC scope theo ops/owner/assignee/requester; claims, notifications, workflow, tài liệu, audit đã scope.
- Rate limit in-memory theo IP; security headers (`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, CSP, Permissions-Policy).
- Upload giới hạn dung lượng/loại; lưu storage key an toàn; không trả 204 khi xoá storage lỗi.
- Idempotency-Key cho payment/approval; audit log; OIDC JWT verify/JWKS.
- Secret scan: `scripts/check_secrets.py` (tracked files + `--history`). Có thể thêm bước CI chạy script này; repo hiện chưa có workflow security do token push thiếu `workflow` scope.
- API docs tắt ở production; CORS production bắt buộc domain HTTPS thật.

## 4. GitHub public — checklist cần bật (làm trên GitHub Settings)

1. **Settings → Code security**: bật **Secret scanning** + **Push protection**; bật **Dependabot alerts** và **Dependabot security updates**; bật **Code scanning/CodeQL**.
2. **Branch protection** cho `main`: require PR, require status checks (CI + Security), require review, disallow force-push, restrict who can push.
3. **Actions**: chỉ cho phép Actions tin cậy; bật “Read repository contents permission”; không lưu secret dạng plaintext; dùng Environments + required reviewers cho deploy.
4. Kiểm tra **Collaborators, Deploy keys, SSH/GPG keys, Personal access tokens, GitHub Apps**; thu hồi cái không dùng.
5. Bật 2FA cho tài khoản GitHub và các thành viên; bật “Private vulnerability reporting” để nhận báo lỗi qua Security Advisory (không public email cá nhân nếu không cần).
6. Nếu repo từng private: kiểm tra forks/PR cũ; nếu đã public, coi mọi secret từng commit là đã lộ và rotate.
7. Không commit ảnh chụp màn hình/dữ liệu khách thật (`out/`, `frontend/screenshots/`, backup, `backend/storage/`).

## 5. Báo cáo lỗ hổng

Vui lòng dùng tab **Security → Report a vulnerability** trên GitHub (Private vulnerability reporting) hoặc mở Security Advisory riêng tư. Không tạo issue công khai chứa secret/PII hoặc chi tiết khai thác.

## 6. Chạy kiểm tra local trước khi push

```bash
python scripts/check_secrets.py             # tracked files
python scripts/check_secrets.py --history   # toàn bộ lịch sử git
git status --ignored --short                # xem file local bị bỏ qua
git ls-files | grep -E '(^|/)\.env($|\.)'   # chỉ nên ra .env.example
```

Có thể thêm GitHub Actions workflow sau (cần token/actions có `workflow` scope; repo hiện chưa có security workflow vì token push thiếu scope):

```yaml
name: Security
on: [push, pull_request]
permissions:
  contents: read
jobs:
  secret-scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - run: python scripts/check_secrets.py --history
```

Xem thêm: `docs/RBAC.md`, `backend/README.md` mục production, `docs/TIEP-TUC-WINDOWS.md`.
