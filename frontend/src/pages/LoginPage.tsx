import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BrandMark, ThemeIcon } from "../components/icons";
import { applyTheme, readInitialTheme, type Theme } from "../lib/theme";

const DEMO_ACCOUNTS = [
  {
    username: "admin",
    password: "123456",
    name: "Trần Minh Quân",
    roleLabel: "Quản trị",
    desc: "Toàn quyền: xoá, duyệt, rate card, khôi phục thùng rác.",
  },
  {
    username: "user",
    password: "123456",
    name: "Nguyễn Thu Hà",
    roleLabel: "Nhân viên",
    desc: "Xem/thêm/sửa, chạy thử quy trình; không xoá/duyệt.",
  },
];

function safeFrom(raw: unknown): string {
  if (typeof raw !== "string") return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/login")) return "/dashboard";
  return raw;
}

export function LoginPage() {
  const { user, isLoading, isDev, error, loginDev, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = safeFrom((location.state as { from?: string } | null)?.from);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ssoBusy, setSsoBusy] = useState(false);
  const [theme, setTheme] = useState<Theme>(readInitialTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  if (isLoading) {
    return (
      <div className="auth-screen">
        <div className="card auth-card">
          <div className="auth-brand">
            <span className="auth-mark" aria-hidden="true" />
            <div>
              <h1>TunForwarder</h1>
              <p>Đang kiểm tra phiên đăng nhập…</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to={from} replace />;
  }

  const shownError = isDev ? localError : error;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!isDev) return;
    if (!username.trim() || !password) {
      setLocalError("Vui lòng nhập tài khoản và mật khẩu.");
      return;
    }
    setSubmitting(true);
    try {
      await loginDev(username.trim(), password, remember);
      navigate(from, { replace: true });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Đăng nhập không thành công.");
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (acc: (typeof DEMO_ACCOUNTS)[number]) => {
    setUsername(acc.username);
    setPassword(acc.password);
    setLocalError(null);
  };

  const startSso = async () => {
    setSsoBusy(true);
    try {
      await login();
    } finally {
      setSsoBusy(false);
    }
  };

  return (
    <div className="login-screen">
      <section className="login-hero" aria-label="Giới thiệu TunForwarder">
        <div className="login-hero-brand">
          <span className="login-brand-mark">
            <BrandMark />
          </span>
          <div>
            <strong>TunForwarder</strong>
            <span>Điều hành logistics &amp; chứng từ</span>
          </div>
        </div>
        <div className="login-hero-copy">
          <h1>
            Bàn điều phối vận tải biển,
            <br />
            chứng từ &amp; đối soát cước.
          </h1>
          <p>
            Theo dõi lô hàng, cut-off, duyệt nhiều cấp, tài liệu OCR, Debit Note/rate card và cảnh báo vi phạm trên một màn
            hình vận hành duy nhất.
          </p>
        </div>
        <ul className="login-hero-points">
          <li>
            <strong>9 màn vận hành</strong>
            <span>Dashboard, lô hàng, chứng từ, hải quan, khoản phí, hãng tàu, danh bạ, quy trình, thùng rác…</span>
          </li>
          <li>
            <strong>Phân quyền admin / staff</strong>
            <span>RBAC thực thi ở backend: 403 khi nhân viên cố xoá, duyệt hoặc sửa rate card.</span>
          </li>
          <li>
            <strong>Dữ liệu mẫu 60+ lô</strong>
            <span>PostgreSQL + Alembic · API FastAPI · React + TanStack Query.</span>
          </li>
        </ul>
        <p className="login-hero-foot">Bản mô phỏng nội bộ — dữ liệu minh hoạ, không dùng cho production.</p>
      </section>

      <main className="login-panel">
        <div className="login-panel-top">
          <span className="badge badge-demo">{isDev ? "Chế độ dev" : "SSO / OIDC"}</span>
          <button
            type="button"
            className="icon-btn"
            aria-label={theme === "dark" ? "Chuyển giao diện sáng" : "Chuyển giao diện tối"}
            title={theme === "dark" ? "Giao diện: Tối" : "Giao diện: Sáng"}
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          >
            <ThemeIcon theme={theme} />
          </button>
        </div>

        <div className="login-card">
          <div className="login-mobile-brand">
            <span className="login-brand-mark">
              <BrandMark />
            </span>
            <div>
              <strong>TunForwarder</strong>
              <span>Điều hành logistics &amp; chứng từ</span>
            </div>
          </div>

          <div>
            <h2>Đăng nhập</h2>
            <p className="login-sub">Sử dụng tài khoản TunForwarder để tiếp tục.</p>
          </div>

          {shownError && (
            <p className="form-error login-error" role="alert">
              {shownError}
            </p>
          )}

          {isDev ? (
            <>
              <form className="login-form" onSubmit={(e) => void submit(e)} noValidate>
                <div className="field">
                  <label htmlFor="login-username">Tài khoản</label>
                  <input
                    id="login-username"
                    className="input"
                    type="text"
                    name="username"
                    autoComplete="username"
                    autoFocus
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="admin hoặc email công ty"
                    aria-label="Tài khoản"
                    aria-invalid={Boolean(localError) && !username.trim()}
                  />
                </div>
                <div className="field">
                  <label htmlFor="login-password">Mật khẩu</label>
                  <div className="password-wrap">
                    <input
                      id="login-password"
                      className="input"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      placeholder="Nhập mật khẩu"
                      aria-label="Mật khẩu"
                      aria-invalid={Boolean(localError) && !password}
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? "Ẩn" : "Hiện"}
                    </button>
                  </div>
                </div>
                <div className="login-row">
                  <label className="checkbox-row">
                    <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                    <span>Ghi nhớ đăng nhập</span>
                  </label>
                  <span className="cell-sub">Quên mật khẩu? Liên hệ quản trị.</span>
                </div>
                <button type="submit" className="btn btn-primary login-submit" disabled={submitting}>
                  {submitting ? "Đang đăng nhập…" : "Đăng nhập"}
                </button>
              </form>

              <div className="login-demo">
                <div className="login-demo-head">
                  <span>Tài khoản demo</span>
                  <span className="cell-sub">Bấm để điền nhanh</span>
                </div>
                <div className="login-demo-grid">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      className="login-demo-btn"
                      aria-label={`Dùng tài khoản ${acc.username}`}
                      onClick={() => fillDemo(acc)}
                    >
                      <span className="login-demo-role">{acc.roleLabel}</span>
                      <strong>{acc.name}</strong>
                      <span className="mono">
                        {acc.username} / {acc.password}
                      </span>
                      <span className="cell-sub">{acc.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
              <p className="login-foot">
                Chế độ dev dùng mật khẩu demo (đổi bằng <code>DEV_ADMIN_PASSWORD</code>/<code>DEV_USER_PASSWORD</code> phía
                backend). Khi bật <code>AUTH_MODE=oidc</code>, trang này chuyển sang đăng nhập SSO.
              </p>
            </>
          ) : (
            <>
              <div className="login-sso-note">
                Chế độ SSO (OIDC) đang bật. Đăng nhập bằng tài khoản công ty trên Keycloak để tiếp tục.
              </div>
              <button type="button" className="btn btn-primary login-submit" disabled={ssoBusy} onClick={() => void startSso()}>
                {ssoBusy ? "Đang chuyển tới SSO…" : "Đăng nhập với Keycloak (SSO)"}
              </button>
              <p className="login-foot">Bạn sẽ được chuyển tới trang đăng nhập của tổ chức rồi quay lại TunForwarder.</p>
            </>
          )}
        </div>

        <p className="login-panel-foot">
          TunForwarder · MVP mô phỏng · <span>React + FastAPI</span>
        </p>
      </main>
    </div>
  );
}
