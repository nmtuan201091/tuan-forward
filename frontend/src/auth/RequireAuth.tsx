import type { ReactNode } from "react";
import { useAuth } from "./AuthContext";

/** Chặn route khi chưa đăng nhập (chỉ áp dụng ở chế độ OIDC; dev mode luôn có user giả). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading, isDev, error, login } = useAuth();

  if (isLoading) {
    return (
      <div className="auth-screen">
        <div className="card auth-card">
          <p>Đang kiểm tra phiên đăng nhập…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="auth-screen">
        <div className="card auth-card">
          <div className="auth-brand">
            <span className="auth-mark" aria-hidden="true" />
            <div>
              <h1>LogiAI OS</h1>
              <p>Điều hành logistics &amp; chứng từ</p>
            </div>
          </div>
          <p className="auth-note">Đăng nhập bằng tài khoản OIDC của công ty để truy cập bàn điều phối.</p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="btn btn-primary" onClick={() => void login()}>
            Đăng nhập OIDC
          </button>
          {isDev && <p className="auth-hint">Chế độ dev không yêu cầu đăng nhập.</p>}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
