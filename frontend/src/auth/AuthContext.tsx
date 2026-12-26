import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { UserManager, WebStorageStateStore, type User } from "oidc-client-ts";
import { setAuthTokenGetter } from "../api/client";
import type { UserRole } from "../api/types";

export interface AuthUser {
  name: string;
  email: string;
  role: UserRole;
  token: string;
  mode: "dev" | "oidc";
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isDev: boolean;
  error: string | null;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  switchDevUser: (role: UserRole) => void;
  completeLogin: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEV_ROLE_KEY = "logiai-frontend-dev-role";
const OIDC_AUTHORITY = (import.meta.env.VITE_OIDC_AUTHORITY ?? "").trim();
const OIDC_CLIENT_ID = (import.meta.env.VITE_OIDC_CLIENT_ID ?? "logiai-web").trim();
const OIDC_SCOPE = (import.meta.env.VITE_OIDC_SCOPE ?? "openid profile email").trim();
const OIDC_ROLE_CLAIM = (import.meta.env.VITE_OIDC_ROLE_CLAIM ?? "roles").trim();

const DEV_USERS: Record<UserRole, { name: string; email: string }> = {
  admin: { name: "Trần Minh Quân", email: "quan.tran@logiai.dev" },
  staff: { name: "Nguyễn Thu Hà", email: "ha.nguyen@logiai.dev" },
};

function readDevRole(): UserRole {
  try {
    return localStorage.getItem(DEV_ROLE_KEY) === "staff" ? "staff" : "admin";
  } catch {
    return "admin";
  }
}

function redirectUri(): string {
  const configured = (import.meta.env.VITE_OIDC_REDIRECT_URI ?? "").trim();
  if (configured) return configured;
  return `${window.location.origin}/auth/callback`;
}

/** Vai trò lấy từ claim OIDC (mặc định "roles"; hỗ trợ thêm realm_access.roles của Keycloak). */
function roleFromUser(u: User): UserRole {
  const profile = u.profile as Record<string, unknown>;
  const raw = profile[OIDC_ROLE_CLAIM] ?? (profile.realm_access as { roles?: unknown } | undefined)?.roles;
  const list = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" ? raw.split(/[\s,]+/) : [];
  const isAdmin = list.some((r) => /^(admin|administrator|logiai-admin|logistics-admin)$/i.test(r));
  return isAdmin ? "admin" : "staff";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const isDev = !OIDC_AUTHORITY;
  const [devRole, setDevRole] = useState<UserRole>(readDevRole);
  const [oidcUser, setOidcUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(!isDev);
  const [error, setError] = useState<string | null>(null);

  const managerRef = useRef<UserManager | null>(null);
  if (!isDev && !managerRef.current) {
    managerRef.current = new UserManager({
      authority: OIDC_AUTHORITY,
      client_id: OIDC_CLIENT_ID,
      redirect_uri: redirectUri(),
      post_logout_redirect_uri: `${window.location.origin}/dashboard`,
      response_type: "code",
      scope: OIDC_SCOPE,
      automaticSilentRenew: true,
      userStore: new WebStorageStateStore({ store: window.localStorage }),
    });
  }

  const user: AuthUser | null = useMemo(() => {
    if (isDev) {
      const base = DEV_USERS[devRole];
      return { ...base, role: devRole, token: `dev-${devRole}`, mode: "dev" };
    }
    if (!oidcUser || oidcUser.expired) return null;
    return {
      name: String((oidcUser.profile as { name?: string; preferred_username?: string }).name ||
        (oidcUser.profile as { preferred_username?: string }).preferred_username || oidcUser.profile.sub),
      email: String((oidcUser.profile as { email?: string }).email || ""),
      role: roleFromUser(oidcUser),
      token: oidcUser.access_token,
      mode: "oidc",
    };
  }, [isDev, devRole, oidcUser]);

  // Cấp token cho API client ngay trong render để query đầu tiên đã có Authorization.
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = user?.token ?? null;
  setAuthTokenGetter(() => tokenRef.current);

  useEffect(() => {
    if (isDev || !managerRef.current) return;
    let cancelled = false;
    managerRef.current
      .getUser()
      .then((u) => {
        if (cancelled) return;
        const valid = u && !u.expired ? u : null;
        setOidcUser(valid);
        setIsLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setIsLoading(false);
          setError("Không đọc được phiên OIDC đã lưu.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isDev]);

  const login = useCallback(async () => {
    if (isDev || !managerRef.current) return;
    setError(null);
    try {
      await managerRef.current.signinRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không bắt đầu được đăng nhập OIDC.");
    }
  }, [isDev]);

  const logout = useCallback(async () => {
    if (isDev || !managerRef.current) return;
    try {
      await managerRef.current.signoutRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không đăng xuất được khỏi OIDC.");
    }
  }, [isDev]);

  const completeLogin = useCallback(async () => {
    if (isDev || !managerRef.current) return;
    setError(null);
    try {
      const u = await managerRef.current.signinRedirectCallback();
      setOidcUser(u);
      setIsLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập OIDC không thành công.");
      setIsLoading(false);
    }
  }, [isDev]);

  const switchDevUser = useCallback((role: UserRole) => {
    if (!isDev) return;
    setDevRole(role);
    try {
      localStorage.setItem(DEV_ROLE_KEY, role);
    } catch {
      // bỏ qua nếu trình duyệt chặn localStorage
    }
  }, [isDev]);

  const value: AuthContextValue = {
    user,
    isLoading,
    isDev,
    error,
    login,
    logout,
    switchDevUser,
    completeLogin,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth phải dùng bên trong <AuthProvider>.");
  return ctx;
}
