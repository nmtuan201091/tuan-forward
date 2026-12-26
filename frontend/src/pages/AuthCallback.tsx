import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function AuthCallback() {
  const { completeLogin, error } = useAuth();
  const navigate = useNavigate();
  const [localError, setLocalError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void completeLogin().then(() => {
      navigate("/dashboard", { replace: true });
    });
  }, [completeLogin, navigate]);

  useEffect(() => {
    if (error) setLocalError(error);
  }, [error]);

  return (
    <div className="auth-screen">
      <div className="card auth-card">
        {localError ? (
          <>
            <h1>Đăng nhập chưa thành công</h1>
            <p className="form-error" role="alert">
              {localError}
            </p>
            <Link className="btn btn-primary" to="/login">
              Quay lại trang đăng nhập
            </Link>
          </>
        ) : (
          <p>Đang hoàn tất đăng nhập OIDC…</p>
        )}
      </div>
    </div>
  );
}
