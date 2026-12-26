import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";

/** Chặn route khi chưa đăng nhập — chuyển về trang /login (cả dev lẫn OIDC). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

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

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <>{children}</>;
}
