import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BrandMark, ThemeIcon } from "../components/icons";
import { LanguageToggle } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { applyTheme, readInitialTheme, type Theme } from "../lib/theme";

const DEMO_ACCOUNTS = [
  {
    username: "admin",
    password: "123456",
    name: "Trần Minh Quân",
    roleLabel: "Quản trị",
    roleLabelEn: "Admin",
    desc: "Toàn quyền: xoá, duyệt, rate card, khôi phục thùng rác.",
    descEn: "Full access: delete, approve, rate cards, restore from trash.",
  },
  {
    username: "user",
    password: "123456",
    name: "Nguyễn Thu Hà",
    roleLabel: "Nhân viên",
    roleLabelEn: "Staff",
    desc: "Xem/thêm/sửa, chạy thử quy trình; không xoá/duyệt.",
    descEn: "View/create/edit and test-run workflows; cannot delete/approve.",
  },
];

function safeFrom(raw: unknown): string {
  if (typeof raw !== "string") return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/login")) return "/dashboard";
  return raw;
}

export function LoginPage() {
  const { t } = useI18n();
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
              <p>{t("Đang kiểm tra phiên đăng nhập…", "Checking your sign-in session…")}</p>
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
      setLocalError(t("Vui lòng nhập tài khoản và mật khẩu.", "Please enter your username and password."));
      return;
    }
    setSubmitting(true);
    try {
      await loginDev(username.trim(), password, remember);
      navigate(from, { replace: true });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t("Đăng nhập không thành công.", "Sign-in failed."));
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
      <section className="login-hero" aria-label={t("Giới thiệu TunForwarder", "About TunForwarder")}>
        <div className="login-hero-brand">
          <span className="login-brand-mark">
            <BrandMark />
          </span>
          <div>
            <strong>TunForwarder</strong>
            <span>{t("Điều hành logistics & chứng từ", "Logistics & document operations")}</span>
          </div>
        </div>
        <div className="login-hero-copy">
          <h1>
            {t("Bàn điều phối vận tải biển,", "Ocean freight operations desk,")}
            <br />
            {t("chứng từ & đối soát cước.", "documents & freight reconciliation.")}
          </h1>
          <p>
            {t(
              "Theo dõi lô hàng, cut-off, duyệt nhiều cấp, tài liệu OCR, Debit Note/rate card và cảnh báo vi phạm trên một màn hình vận hành duy nhất.",
              "Track shipments and cut-offs, multi-level approvals, OCR documents, debit notes/rate cards, and exception alerts in one operations workspace.",
            )}
          </p>
        </div>
        <ul className="login-hero-points">
          <li>
            <strong>{t("9 màn vận hành", "9 operations screens")}</strong>
            <span>{t("Dashboard, lô hàng, chứng từ, hải quan, khoản phí, hãng tàu, danh bạ, quy trình, thùng rác…", "Dashboard, shipments, documents, customs, charges, carriers, contacts, workflows, trash…")}</span>
          </li>
          <li>
            <strong>{t("Phân quyền admin / staff", "Admin / staff permissions")}</strong>
            <span>{t("RBAC thực thi ở backend: 403 khi nhân viên cố xoá, duyệt hoặc sửa rate card.", "RBAC is enforced by the backend: 403 when staff tries to delete, approve, or edit a rate card.")}</span>
          </li>
          <li>
            <strong>{t("Dữ liệu mẫu 60+ lô", "Sample data for 60+ shipments")}</strong>
            <span>PostgreSQL + Alembic · API FastAPI · React + TanStack Query.</span>
          </li>
        </ul>
        <p className="login-hero-foot">{t("Bản mô phỏng nội bộ — dữ liệu minh hoạ, không dùng cho production.", "Internal simulation — illustrative data, not for production use.")}</p>
      </section>

      <main className="login-panel">
        <div className="login-panel-top">
          <span className="badge badge-demo">{isDev ? t("Chế độ dev", "Dev mode") : "SSO / OIDC"}</span>
          <div className="login-panel-actions">
            <LanguageToggle />
            <button
              type="button"
              className="icon-btn"
              aria-label={theme === "dark" ? t("Chuyển giao diện sáng", "Switch to light theme") : t("Chuyển giao diện tối", "Switch to dark theme")}
              title={theme === "dark" ? t("Giao diện: Tối", "Theme: Dark") : t("Giao diện: Sáng", "Theme: Light")}
              onClick={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
            >
              <ThemeIcon theme={theme} />
            </button>
          </div>
        </div>

        <div className="login-card">
          <div className="login-mobile-brand">
            <span className="login-brand-mark">
              <BrandMark />
            </span>
            <div>
              <strong>TunForwarder</strong>
              <span>{t("Điều hành logistics & chứng từ", "Logistics & document operations")}</span>
            </div>
          </div>

          <div>
            <h2>{t("Đăng nhập", "Sign in")}</h2>
            <p className="login-sub">{t("Sử dụng tài khoản TunForwarder để tiếp tục.", "Use your TunForwarder account to continue.")}</p>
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
                  <label htmlFor="login-username">{t("Tài khoản", "Username")}</label>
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
                    placeholder={t("admin hoặc email công ty", "admin or company email")}
                    aria-label={t("Tài khoản", "Username")}
                    aria-invalid={Boolean(localError) && !username.trim()}
                  />
                </div>
                <div className="field">
                  <label htmlFor="login-password">{t("Mật khẩu", "Password")}</label>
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
                      placeholder={t("Nhập mật khẩu", "Enter password")}
                      aria-label={t("Mật khẩu", "Password")}
                      aria-invalid={Boolean(localError) && !password}
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      aria-label={showPassword ? t("Ẩn mật khẩu", "Hide password") : t("Hiện mật khẩu", "Show password")}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? t("Ẩn", "Hide") : t("Hiện", "Show")}
                    </button>
                  </div>
                </div>
                <div className="login-row">
                  <label className="checkbox-row">
                    <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                    <span>{t("Ghi nhớ đăng nhập", "Remember me")}</span>
                  </label>
                  <span className="cell-sub">{t("Quên mật khẩu? Liên hệ quản trị.", "Forgot password? Contact your administrator.")}</span>
                </div>
                <button type="submit" className="btn btn-primary login-submit" disabled={submitting}>
                  {submitting ? t("Đang đăng nhập…", "Signing in…") : t("Đăng nhập", "Sign in")}
                </button>
              </form>

              <div className="login-demo">
                <div className="login-demo-head">
                  <span>{t("Tài khoản demo", "Demo accounts")}</span>
                  <span className="cell-sub">{t("Bấm để điền nhanh", "Click to fill")}</span>
                </div>
                <div className="login-demo-grid">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      className="login-demo-btn"
                      aria-label={t("Dùng tài khoản {username}", "Use {username} account", { username: acc.username })}
                      onClick={() => fillDemo(acc)}
                    >
                      <span className="login-demo-role">{t(acc.roleLabel, acc.roleLabelEn)}</span>
                      <strong>{acc.name}</strong>
                      <span className="mono">
                        {acc.username} / {acc.password}
                      </span>
                      <span className="cell-sub">{t(acc.desc, acc.descEn)}</span>
                    </button>
                  ))}
                </div>
              </div>
              <p className="login-foot">
                {t("Chế độ dev dùng mật khẩu demo (đổi bằng {admin}/DEV_USER_PASSWORD phía backend). Khi bật {oidc}, trang này chuyển sang đăng nhập SSO.", "Dev mode uses demo passwords (change them with DEV_ADMIN_PASSWORD/DEV_USER_PASSWORD on the backend). When AUTH_MODE=oidc is enabled, this page switches to SSO sign-in.", { admin: "DEV_ADMIN_PASSWORD", oidc: "AUTH_MODE=oidc" })}
              </p>
            </>
          ) : (
            <>
              <div className="login-sso-note">
                {t("Chế độ SSO (OIDC) đang bật. Đăng nhập bằng tài khoản công ty trên Keycloak để tiếp tục.", "SSO (OIDC) mode is enabled. Sign in with your company account on Keycloak to continue.")}
              </div>
              <button type="button" className="btn btn-primary login-submit" disabled={ssoBusy} onClick={() => void startSso()}>
                {ssoBusy ? t("Đang chuyển tới SSO…", "Redirecting to SSO…") : t("Đăng nhập với Keycloak (SSO)", "Sign in with Keycloak (SSO)")}
              </button>
              <p className="login-foot">{t("Bạn sẽ được chuyển tới trang đăng nhập của tổ chức rồi quay lại TunForwarder.", "You will be redirected to your organization's sign-in page and then back to TunForwarder.")}</p>
            </>
          )}
        </div>

        <p className="login-panel-foot">
          {t("TunForwarder · MVP mô phỏng", "TunForwarder · Simulation MVP")} · <span>React + FastAPI</span>
        </p>
      </main>
    </div>
  );
}
