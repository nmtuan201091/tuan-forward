import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../lib/i18n";

export function AuthCallback() {
  const { t } = useI18n();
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
            <h1>{t("Đăng nhập chưa thành công", "Sign-in did not complete")}</h1>
            <p className="form-error" role="alert">
              {localError}
            </p>
            <Link className="btn btn-primary" to="/login">
              {t("Quay lại trang đăng nhập", "Back to sign-in")}
            </Link>
          </>
        ) : (
          <p>{t("Đang hoàn tất đăng nhập OIDC…", "Completing OIDC sign-in…")}</p>
        )}
      </div>
    </div>
  );
}
