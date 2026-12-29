# Hướng dẫn cài đặt TunForwarder — Windows, macOS, Linux

Hướng dẫn cài đặt và chạy **TunForwarder** (backend FastAPI + frontend React/Vite) trên cả 3 hệ điều hành, dạng chạy local (dev) hoặc Docker. Ngôn ngữ giao diện hiện là tiếng Việt.

- Backend: Python **3.12** (FastAPI, SQLAlchemy, Alembic) — thư mục `backend/`
- Frontend: Node.js **20 LTS trở lên**, React 19 + Vite 6 + TypeScript — thư mục `frontend/`
- CSDL: **SQLite** mặc định cho dev nhanh (không cần cài gì) hoặc **PostgreSQL 16** cho test/production
- OCR local miễn phí: **Tesseract 5** (`eng` + `vie`) và **poppler-utils** (`pdftotext`/`pdftoppm`) — thiếu thì OCR tự fallback mô phỏng
- Tuỳ chọn: Docker Desktop/Engine; `TRAQO_API_KEY` (không có key vẫn chạy sandbox/offline); LLM OpenAI-compatible/Ollama cho POC RAG (không có vẫn trả lời trích xuất)

Sau khi seed DB, tài khoản demo là **`admin / 123456`** (quản trị) và **`user / 123456`** (nhân viên, alias `staff`); email `admin@tunforwarder.dev` / `user@tunforwarder.dev`. Đăng nhập tại `/login`.

---

## 1. Linux (Ubuntu/Debian)

### 1.1 Cài công cụ

```bash
sudo apt update
sudo apt install -y git curl python3.12 python3.12-venv nodejs npm \
  postgresql postgresql-contrib tesseract-ocr tesseract-ocr-eng tesseract-ocr-vie poppler-utils
```

- Nếu repo Ubuntu không có gói `tesseract-ocr-vie`: bỏ gói đó, dùng script `backend/scripts/setup_tesseract.py` ở mục 5 để tải `vie.traineddata`.
- Node trong repo Ubuntu có thể cũ (`node -v` < 20): cài Node 22 từ NodeSource hoặc nvm:
  ```bash
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt install -y nodejs
  ```
- Kiểm tra: `python3.12 --version`, `node -v`, `npm -v`, `tesseract --version`, `tesseract --list-langs`, `pdftotext -v`.

### 1.2 Backend

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements-dev.txt
cp .env.example .env
```

Chạy dev với SQLite (mặc định, tự tạo bảng + seed):

```bash
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
# API docs: http://127.0.0.1:8000/docs · health: http://127.0.0.1:8000/health
```

Hoặc dùng PostgreSQL:

```bash
sudo systemctl enable --now postgresql
sudo -u postgres psql -c "CREATE USER tunforwarder WITH PASSWORD 'tunforwarder';" \
  -c "CREATE DATABASE tunforwarder OWNER tunforwarder;"
```

Sửa `backend/.env`:

```env
DATABASE_URL=postgresql+psycopg://tunforwarder:tunforwarder@localhost:5432/tunforwarder
```

Rồi chạy migration và khởi động:

```bash
.venv/bin/python -m alembic upgrade head
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

> Ứng dụng đọc `.env` theo thư mục hiện tại — luôn chạy lệnh trong thư mục `backend/`. Với SQLite dev không cần chạy Alembic (app tự `create_all`); với PostgreSQL bắt buộc `alembic upgrade head` (script `entrypoint.sh` làm việc này tự động).

### 1.3 Frontend

```bash
cd ../frontend
npm ci                 # hoặc npm install
```

- **Chạy với backend thật:** tạo `frontend/.env.local` (không commit — đã gitignore):
  ```env
  VITE_USE_MOCK=false
  VITE_API_BASE_URL=/api
  ```
- **Chỉ xem UI với mock API** (không cần backend): bỏ `.env.local` hoặc đặt `VITE_USE_MOCK=true`.
- Chạy dev: `npm run dev` → mở http://localhost:5173 (tự chuyển về `/login`). Vite proxy `/api` → `http://127.0.0.1:8000`; nếu backend khác port, đặt `VITE_PROXY_TARGET` khi chạy `npm run dev`.
- Build production: `npm run build` (ra `frontend/dist/`), xem thử: `npm run preview`.

---

## 2. macOS (Homebrew — Apple Silicon & Intel)

### 2.1 Cài công cụ

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
brew install python@3.12 node git postgresql@16 tesseract tesseract-lang poppler
```

- `tesseract-lang` khá nặng nhưng có sẵn `vie`; nếu muốn nhẹ hơn: `brew install tesseract poppler` rồi tải `vie.traineddata` bằng `python scripts/setup_tesseract.py` (mục 5).
- Apple Silicon dùng `/opt/homebrew/bin`, Intel dùng `/usr/local/bin` — thêm vào PATH nếu cần:
  ```bash
  echo 'export PATH="/opt/homebrew/opt/postgresql@16/bin:/opt/homebrew/bin:$PATH"' >> ~/.zshrc
  source ~/.zshrc
  ```
- Kiểm tra: `python3.12 --version`, `node -v`, `tesseract --version`, `tesseract --list-langs | grep -E 'vie|eng'`, `pdftotext -v`.

### 2.2 Backend

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements-dev.txt
cp .env.example .env
```

- SQLite dev: `python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`.
- PostgreSQL:
  ```bash
  brew services start postgresql@16
  createdb tunforwarder
  ```
  Trong `backend/.env`: `DATABASE_URL=postgresql+psycopg://$(whoami)@localhost:5432/tunforwarder` (Homebrew tạo superuser trùng tên user macOS, không mật khẩu). Sau đó:
  ```bash
  python -m alembic upgrade head
  python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
  ```
- Nếu cài lỗi thiếu `libpq`: `brew install libpq && brew link --force libpq`.

### 2.3 Frontend

Làm như mục 1.3: `cd frontend && npm ci`, tạo `.env.local` với `VITE_USE_MOCK=false` + `VITE_API_BASE_URL=/api`, chạy `npm run dev`, mở http://localhost:5173.

---

## 3. Windows

### 3.1 Khuyến nghị: Windows + WSL2 (Ubuntu)

Dễ nhất vì backend scripts (`with_pg.py`, E2E/QA) và `entrypoint.sh` dùng bash.

1. Mở **PowerShell (Admin)**: `wsl --install` → khởi động lại máy → mở Ubuntu, tạo user.
2. Trong WSL, làm đúng **mục 1 (Linux)**:
   ```bash
   sudo apt update
   sudo apt install -y git curl python3.12 python3.12-venv nodejs npm postgresql postgresql-contrib tesseract-ocr tesseract-ocr-eng tesseract-ocr-vie poppler-utils
   ```
   (Node cũ thì dùng NodeSource/nvm như mục 1.1.)
3. Code nên đặt trong Linux filesystem (`~/projects/...`) để `npm`/`pip` nhanh; nếu mở từ ổ Windows (`/mnt/d/...`) vẫn chạy được nhưng chậm hơn.
4. Chạy backend/frontend như mục 1; mở Chrome/Edge **trên Windows** vào `http://localhost:5173` và `http://127.0.0.1:8000` (WSL2 tự forward localhost).
5. Tuỳ chọn: cài **Docker Desktop** (bật WSL2 integration) rồi dùng mục 4.

### 3.2 Windows native (PowerShell, không dùng WSL)

Cần cài thủ công các thành phần:

| Thành phần | Cách cài |
| --- | --- |
| Python 3.12 | https://www.python.org/downloads/ (tick **Add python.exe to PATH**) hoặc `winget install -e --id Python.Python.3.12` |
| Node.js 20/22 LTS | https://nodejs.org/ hoặc `winget install -e --id OpenJS.NodeJS.LTS` |
| Git | https://git-scm.com/download/win hoặc `winget install -e --id Git.Git` |
| PostgreSQL 16 (tuỳ chọn) | Installer EDB hoặc `winget install -e --id PostgreSQL.PostgreSQL.16`; nhớ mật khẩu user `postgres`; thêm `C:\Program Files\PostgreSQL\16\bin` vào PATH nếu muốn dùng `psql` |
| Tesseract OCR | Installer **UB Mannheim**: https://github.com/UB-Mannheim/tesseract/wiki — khi cài chọn thêm ngôn ngữ **Vietnamese** + **English** (mặc định cài vào `C:\Program Files\Tesseract-OCR`) |
| poppler (`pdftotext`/`pdftoppm`) | Tải **poppler-windows** release: https://github.com/oschwartz10612/poppler-windows/releases — giải nén ví dụ `C:\tools\poppler-24.08.0`, thêm `C:\tools\poppler-24.08.0\Library\bin` vào PATH (Environment Variables) |

Mở **PowerShell mới** sau khi cài để nhận PATH, kiểm tra:
```powershell
python --version; node -v; npm -v; tesseract --version; tesseract --list-langs; pdftotext -v
```
Cần thấy `eng` và `vie` trong `tesseract --list-langs`. Nếu thiếu `vie`: xem mục 5.

**Backend:**

```powershell
cd D:\DSH\LogisticWeb\backend
py -3.12 -m venv .venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass   # chỉ nếu PowerShell chặn Activate.ps1
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements-dev.txt
Copy-Item .env.example .env
notepad .env
```

- Nếu **Tesseract không có trong PATH** hoặc muốn chỉ định rõ, thêm vào `.env` (dùng dấu `/` cho an toàn):
  ```env
  OCR_PROVIDER=tesseract
  OCR_TESSERACT_CMD=C:/Program Files/Tesseract-OCR/tesseract.exe
  OCR_LANGS=vie+eng
  OCR_TESSDATA_DIR=C:/Program Files/Tesseract-OCR/tessdata
  ```
  Nếu dùng `python scripts\setup_tesseract.py` để tải `vie.traineddata` vào `backend\tessdata\`, hãy để trống `OCR_TESSDATA_DIR` (app tự dùng `backend/tessdata/` nếu có `*.traineddata`).
- **SQLite dev** (không cần PostgreSQL):
  ```powershell
  .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
  ```
- **PostgreSQL:**
  1. Tạo DB (SQL Shell/psql hoặc pgAdmin):
     ```powershell
     & "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -c "CREATE DATABASE tunforwarder;"
     ```
  2. Trong `.env`: `DATABASE_URL=postgresql+psycopg://postgres:<mat_khau>@localhost:5432/tunforwarder` (ký tự đặc biệt trong mật khẩu cần URL-encode).
  3. Chạy migration rồi khởi động:
     ```powershell
     .\.venv\Scripts\python.exe -m alembic upgrade head
     .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
     ```

> `backend/entrypoint.sh` là shell POSIX — Windows native bỏ qua, chạy `alembic` tay như trên (hoặc dùng Git Bash/WSL). Không cần chạy `alembic` với SQLite dev.

**Frontend:**

```powershell
cd ..\frontend
npm ci
@"
VITE_USE_MOCK=false
VITE_API_BASE_URL=/api
"@ | Set-Content -Encoding utf8 .env.local
npm run dev
```

Mở http://localhost:5173. Muốn chỉ xem mock UI: xoá `.env.local` (hoặc đặt `VITE_USE_MOCK=true`) rồi chạy `npm run dev`.

**Lưu ý riêng Windows native:**
- Đừng chạy `scripts/with_pg.py -- bash ...` hay script E2E/QA (dùng bash/công cụ Linux) trên PowerShell; dùng **PostgreSQL thật** hoặc **Docker Desktop**, hoặc chuyển sang WSL/Git Bash.
- Vẫn chạy test backend được: `.\.venv\Scripts\python.exe -m pytest -q` (test OCR real tự skip nếu thiếu Tesseract/ngôn ngữ).
- Nếu gặp lỗi `Activate.ps1 cannot be loaded`: dùng lệnh `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` ở trên, hoặc gọi trực tiếp `.\.venv\Scripts\python.exe` không cần activate.
- Lỗi CORS/404 khi frontend gọi backend: kiểm tra `backend/.env` có `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173` (mặc định đã có) và backend đang chạy port 8000.

---

## 4. Docker (Windows / macOS / Linux)

- **Windows/macOS:** cài Docker Desktop (Windows nên dùng WSL2 backend).
- **Linux:** cài Docker Engine + plugin Compose (`docker compose version`).

Chạy toàn bộ stack (web nginx + api + PostgreSQL 16):

```bash
# Local dev/demo (compose mặc định production/OIDC/không seed demo):
APP_ENV=development AUTH_MODE=dev SEED_SAMPLE_DATA=true docker compose up --build
# web: http://localhost:8080 · api: http://localhost:8000 (docs /docs) · db: localhost:5432
```

- **Production:** đặt `APP_ENV=production` (mặc định), `AUTH_MODE=oidc`, `OIDC_ISSUER`, `OIDC_AUDIENCE` (và `OIDC_JWKS_URL` nếu không dùng discovery); `SEED_SAMPLE_DATA=false` (mặc định). Backend từ chối khởi động nếu production còn dev-auth, thiếu OIDC hoặc bật seed demo.
- Image backend đã cài sẵn Tesseract + tiếng Việt + poppler; `entrypoint.sh` tự chạy `alembic upgrade head` rồi khởi động API.
- Tuỳ chọn:
  - Keycloak SSO local: `APP_ENV=development SEED_SAMPLE_DATA=true AUTH_MODE=oidc ... docker compose --profile oidc up --build` (xem `deploy/keycloak/README.md`).
  - MinIO/S3: `docker compose --profile s3 up --build` + đặt `STORAGE_BACKEND=s3`.
- Dừng: `docker compose down` (thêm `-v` để xoá dữ liệu volume `pgdata`/`apidata`).
- Sau khi sửa code backend: `docker compose up --build` để build lại image.
- Lưu ý: môi trường dev hiện tại không có Docker daemon nên cụm container chưa được chạy thực tế; `docker compose config -q` đã kiểm tra cú pháp.

---

## 5. OCR local (Tesseract + tiếng Việt + poppler)

Kiểm tra:

```bash
tesseract --version
tesseract --list-langs        # cần: eng, vie
pdftotext -v
pdftoppm -v
```

- **Thiếu `vie.traineddata`** (hoặc muốn có bản nhẹ tessdata_fast): chạy
  ```bash
  cd backend
  python scripts/setup_tesseract.py      # Windows: python scripts\setup_tesseract.py
  ```
  Script tải `vie.traineddata` (~531 KB) và bổ sung `eng/osd` nếu hệ thống có vào `backend/tessdata/` (gitignored). App tự dùng thư mục này khi có `*.traineddata` (hoặc đặt `OCR_TESSDATA_DIR`). Cần internet khi chạy script.
- **Thiếu hoàn toàn Tesseract/poppler:** app vẫn chạy — OCR ảnh/PDF scan tự fallback `provider: mock` kèm ghi chú (không chặn upload). Muốn OCR thật:
  - Ảnh chứng từ: cần binary `tesseract` + ngôn ngữ (`eng`/`vie`).
  - PDF có lớp text: cần `pdftotext` (poppler).
  - PDF scan: cần `pdftoppm` (poppler) + Tesseract.
- Cấu hình OCR trong `backend/.env` (mặc định đã ổn nếu cài theo hướng dẫn):

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `OCR_PROVIDER` | `tesseract` | `tesseract` (thật, fallback mock) hoặc `mock` để ép mô phỏng |
| `OCR_TESSERACT_CMD` | `tesseract` | Đường dẫn binary (Windows nên đặt tuyệt đối, dùng dấu `/`) |
| `OCR_LANGS` | `vie+eng` | Ngôn ngữ Tesseract; thiếu bớt → dùng ngôn ngữ có sẵn + ghi chú |
| `OCR_TESSDATA_DIR` | rỗng | Thư mục `*.traineddata`; rỗng → tự dùng `backend/tessdata/` nếu có |
| `OCR_PSM` | `3` | Page segmentation mode |
| `OCR_PDF_MAX_PAGES` / `OCR_PDF_DPI` | `3` / `200` | Giới hạn trang/DPI khi render PDF scan |
| `OCR_TIMEOUT_SECONDS` | `30` | Timeout gọi Tesseract/poppler |

- Biến tuỳ chọn khác: `TRAQO_API_KEY` (thiếu → sandbox/offline, không chặn), `RAG_LLM_BASE_URL` + `RAG_LLM_MODEL` + `RAG_LLM_API_KEY` (OpenAI-compatible/Ollama; thiếu → trả lời trích xuất), **Gmail** `GMAIL_ADDRESS` + `GMAIL_APP_PASSWORD` (hoặc `GMAIL_OAUTH_*`) + `GMAIL_OPS_EMAIL` + `GMAIL_POLL_SECONDS` + `GMAIL_ALLOW_DEV_AUTH=true` (chỉ local `AUTH_MODE=dev`) + `GMAIL_ALLOWED_SENDERS` — xem **[GMAIL.md](GMAIL.md)** (không cần Outlook trên Linux), `AUTH_MODE=dev` (mặc định) / `oidc`.

---

## 6. Tài khoản demo & kiểm tra nhanh

| Tài khoản | Mật khẩu | Vai trò |
| --- | --- | --- |
| `admin` | `123456` | Quản trị (toàn quyền, bật/tắt workflow, quản lý người dùng) |
| `user` | `123456` | Nhân viên (alias `staff`; email `user@tunforwarder.dev`) |

- Mở http://localhost:5173 → `/login` → đăng nhập.
- Health API: Linux/macOS `curl http://127.0.0.1:8000/health`; PowerShell `Invoke-RestMethod http://127.0.0.1:8000/health`.
- API docs: http://127.0.0.1:8000/docs.
- Đổi mật khẩu demo qua `DEV_ADMIN_PASSWORD` / `DEV_USER_PASSWORD` trong `backend/.env` (hoặc sửa trong trang `/users` bằng admin).
- Kiểm thử:
  ```bash
  cd backend && python -m pytest -q            # 84 test (SQLite). Test OCR thật tự skip nếu thiếu Tesseract/eng
  cd frontend && npm run typecheck && npm run build
  ```
  E2E/QA full-stack (cần backend + Vite đang chạy, Chromium): xem `frontend/README.md`; chạy thuận tiện nhất trên Linux/macOS/WSL.
- Reset dữ liệu dev SQLite: dừng backend, xoá `backend/logiai.db` (và `backend/storage/` nếu muốn xoá tài liệu), chạy lại backend (tự tạo bảng + seed). Với PostgreSQL: `DROP DATABASE tunforwarder; CREATE DATABASE tunforwarder;` rồi `python -m alembic upgrade head`.

---

## 7. Lỗi thường gặp & xử lý

| Lỗi / hiện tượng | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| `python: command not found` hoặc mở Microsoft Store | Chưa cài Python/không có trong PATH | Dùng `python3.12` (Linux/macOS) hoặc `py -3.12` (Windows); cài lại có tick PATH |
| PowerShell không chạy `Activate.ps1` | ExecutionPolicy | `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` hoặc gọi thẳng `.venv\Scripts\python.exe` |
| `ModuleNotFoundError: No module named 'alembic'` | Chưa cài deps trong venv | Kích hoạt `.venv` rồi `pip install -r requirements-dev.txt` (hoặc `pip install -r requirements.txt` với bản mới) |
| Backend báo `Database chưa có schema` (PostgreSQL) | Chưa migrate | Chạy `python -m alembic upgrade head` (Linux/macOS/WSL có thể dùng `./entrypoint.sh ...`) |
| `connection refused` / lỗi xác thực PostgreSQL | Service chưa chạy sai URL/user/db | Linux: `sudo systemctl start postgresql`; macOS: `brew services start postgresql@16`; Windows: service `postgresql-x64-16`; kiểm tra `DATABASE_URL` & đã `CREATE DATABASE` |
| OCR luôn hiện “OCR mô phỏng” | Thiếu Tesseract/ngôn ngữ/poppler hoặc sai đường dẫn | Xem mục 5; kiểm tra `OCR_TESSERACT_CMD` (Windows dùng `/`), `OCR_LANGS`, chạy `setup_tesseract.py`, restart backend |
| PDF scan không OCR được nhưng ảnh thì được | Thiếu `pdftoppm` (poppler) | Cài poppler, thêm PATH, restart backend |
| Cổng 8000/5173 đang bận | Ứng dụng khác chiếm cổng | Đổi port backend + đặt `VITE_PROXY_TARGET`; frontend `npm run dev -- --port 5174`; cập nhật `CORS_ORIGINS` |
| Frontend gọi API 404/CORS | Chưa đặt `.env.local` hoặc backend chưa chạy | Tạo `frontend/.env.local` (`VITE_USE_MOCK=false`, `VITE_API_BASE_URL=/api`), chạy backend 8000, kiểm tra `CORS_ORIGINS` |
| `npm ci` lỗi engine/phiên bản Node | Node quá cũ | Nâng Node lên bản 20 LTS hoặc 22 LTS |
| Thông báo realtime không tự cập nhật sau nginx | Proxy buffer SSE | Giữ `proxy_buffering off` trong `frontend/nginx.conf` (đã cấu hình) |
| Không chạy được script `.sh` / E2E trên Windows native | Thiếu bash/Chromium/CDP | Dùng WSL2 hoặc Git Bash; hoặc chạy E2E trên Linux/macOS |

---

## 8. Sau khi cài (file/thư mục cần biết)

```text
backend/.env              cấu hình local — KHÔNG commit (đã gitignore)
backend/.venv/            virtualenv Python
backend/logiai.db         SQLite dev (tự sinh, gitignored)
backend/tessdata/         traineddata Tesseract tải bởi setup_tesseract.py (gitignored)
backend/storage/          tài liệu upload local (gitignored)
frontend/.env.local       bật backend thật cho Vite — KHÔNG commit (đã gitignore)
frontend/node_modules/    dependencies npm
```

Xem thêm: [README.md](../README.md) (tổng quan, chạy nhanh), [backend/README.md](../backend/README.md) (API, env, PostgreSQL, test), [frontend/README.md](../frontend/README.md) (màn hình, E2E/QA, mock), **[GMAIL.md](GMAIL.md)** (kết nối Gmail IMAP/SMTP trên mọi OS — không cần Outlook), **[TIEP-TUC-WINDOWS.md](TIEP-TUC-WINDOWS.md)** (trạng thái & việc còn tồn để tiếp tục trên Windows).
