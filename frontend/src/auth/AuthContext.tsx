import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { UserManager, WebStorageStateStore, type User } from "oidc-client-ts";
import { apiPost, setAuthTokenGetter } from "../api/client";
import type { UserRole } from "../api/types";
import { t } from "../lib/i18n";

export interface AuthUser {
  name: string;
  email: string;
  role: UserRole;
  token: string;
  mode: "dev" | "oidc";
}

interface DevSession {
  token: string;
  name: string;
  email: string;
  role: UserRole;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isDev: boolean;
  error: string | null;
  /** Bắt đầu đăng nhập OIDC (redirect tới IdP). */
  login: () => Promise<void>;
  /** Đăng nhập cục bộ chế độ dev bằng username/email + mật khẩu (POST /auth/login). */
  loginDev: (username: string, password: string, remember: boolean) => Promise<void>;
  logout: () => Promise<void>;
  switchDevUser: (role: UserRole) => void;
  completeLogin: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const DEV_TOKEN_KEY = "logiai-frontend-dev-token";
const DEV_PROFILE_KEY = "logiai-frontend-dev-profile";
const DEV_ROLE_KEY = "logiai-frontend-dev-role";
const DEV_TOKEN_RE = /^dev-[A-Za-z0-9_-]+$/;
const OIDC_AUTHORITY = (import.meta.env.VITE_OIDC_AUTHORITY ?? "").trim();
const OIDC_CLIENT_ID = (import.meta.env.VITE_OIDC_CLIENT_ID ?? "tunforwarder-web").trim();
const OIDC_SCOPE = (import.meta.env.VITE_OIDC_SCOPE ?? "openid profile email").trim();
const OIDC_ROLE_CLAIM = (import.meta.env.VITE_OIDC_ROLE_CLAIM ?? "roles").trim();

const DEV_USERS: Record<UserRole, { name: string; email: string }> = {
  admin: { name: "Trần Minh Quân", email: "quan.tran@tunforwarder.dev" },
  staff: { name: "Nguyễn Thu Hà", email: "ha.nguyen@tunforwarder.dev" },
};

function readDevSession(): DevSession | null {
  try {
    let token: string | null = null;
    let store: Storage | null = null;
    if (localStorage.getItem(DEV_TOKEN_KEY)) {
      token = localStorage.getItem(DEV_TOKEN_KEY);
      store = localStorage;
    } else if (sessionStorage.getItem(DEV_TOKEN_KEY)) {
      token = sessionStorage.getItem(DEV_TOKEN_KEY);
      store = sessionStorage;
    }
    if (!token || !DEV_TOKEN_RE.test(token)) return null;
    const rawProfile = store?.getItem(DEV_PROFILE_KEY);
    if (rawProfile) {
      const p = JSON.parse(rawProfile) as { name?: string; email?: string; role?: string };
      if (p.role === "admin" || p.role === "staff") {
        return { token, name: p.name || "", email: p.email || "", role: p.role };
      }
    }
    // Fallback cho script/QA chỉ set token (dev-admin/dev-staff) + role key
    const role: UserRole =
      token === "dev-staff"
        ? "staff"
        : token === "dev-admin"
          ? "admin"
          : localStorage.getItem(DEV_ROLE_KEY) === "staff"
            ? "staff"
            : "admin";
    const base = DEV_USERS[role];
    return { token, name: base.name, email: base.email, role };
  } catch {
    return null;
  }
}

function writeDevSession(session: DevSession | null, remember: boolean): void {
  try {
    localStorage.removeItem(DEV_TOKEN_KEY);
    sessionStorage.removeItem(DEV_TOKEN_KEY);
    localStorage.removeItem(DEV_PROFILE_KEY);
    sessionStorage.removeItem(DEV_PROFILE_KEY);
    if (session) {
      const store = remember ? localStorage : sessionStorage;
      store.setItem(DEV_TOKEN_KEY, session.token);
      store.setItem(DEV_PROFILE_KEY, JSON.stringify({ name: session.name, email: session.email, role: session.role }));
      localStorage.setItem(DEV_ROLE_KEY, session.role);
    } else {
      localStorage.removeItem(DEV_ROLE_KEY);
    }
  } catch {
    // bỏ qua nếu trình duyệt chặn storage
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
  const isAdmin = list.some((r) => /^(admin|administrator|tunforwarder-admin|logistics-admin)$/i.test(r));
  return isAdmin ? "admin" : "staff";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const isDev = !OIDC_AUTHORITY;
  const [devSession, setDevSession] = useState<DevSession | null>(readDevSession);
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
      if (!devSession) return null;
      return { ...devSession, mode: "dev" as const };
    }
    if (!oidcUser || oidcUser.expired) return null;
    return {
      name: String(
        (oidcUser.profile as { name?: string; preferred_username?: string }).name ||
          (oidcUser.profile as { preferred_username?: string }).preferred_username ||
          oidcUser.profile.sub,
      ),
      email: String((oidcUser.profile as { email?: string }).email || ""),
      role: roleFromUser(oidcUser),
      token: oidcUser.access_token,
      mode: "oidc",
    };
  }, [isDev, devSession, oidcUser]);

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
          setError(t("Không đọc được phiên OIDC đã lưu.", "Could not read the saved OIDC session."));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isDev]);

  // OIDC silent renew: cập nhật user (token mới) khi userLoaded/userUnloaded để SSE & API dùng token mới
  useEffect(() => {
    if (isDev || !managerRef.current) return;
    const mgr = managerRef.current;
    const onLoaded = (u: User) => setOidcUser(u && !u.expired ? u : null);
    const onUnloaded = () => setOidcUser(null);
    mgr.events.addUserLoaded(onLoaded);
    mgr.events.addUserUnloaded(onUnloaded);
    return () => {
      mgr.events.removeUserLoaded(onLoaded);
      mgr.events.removeUserUnloaded(onUnloaded);
    };
  }, [isDev]);

  const login = useCallback(async () => {
    if (isDev || !managerRef.current) return;
    setError(null);
    try {
      await managerRef.current.signinRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không bắt đầu được đăng nhập OIDC.", "Could not start OIDC sign-in."));
    }
  }, [isDev]);

  const loginDev = useCallback(
    async (username: string, password: string, remember: boolean) => {
      if (!isDev) return;
      setError(null);
      try {
        const res = await apiPost<{
          token: string;
          user: { name?: string; email?: string; role?: UserRole; mode?: string };
        }>("/auth/login", { username, password });
        const token = res.token;
        if (!DEV_TOKEN_RE.test(token)) {
          throw new Error(t("Máy chủ trả token dev không hợp lệ.", "The server returned an invalid dev token."));
        }
        const role: UserRole = res.user?.role === "staff" || res.user?.role === "admin" ? res.user.role : token === "dev-staff" ? "staff" : "admin";
        const fallback = DEV_USERS[role];
        const session: DevSession = {
          token,
          name: res.user?.name || fallback.name,
          email: res.user?.email || fallback.email,
          role,
        };
        writeDevSession(session, remember);
        setDevSession(session);
      } catch (err) {
        const message = err instanceof Error ? err.message : t("Đăng nhập không thành công.", "Sign-in failed.");
        setError(message);
        throw err;
      }
    },
    [isDev],
  );

  const logout = useCallback(async () => {
    if (isDev) {
      writeDevSession(null, true);
      setDevSession(null);
      setError(null);
      return;
    }
    if (!managerRef.current) return;
    try {
      await managerRef.current.signoutRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không đăng xuất được khỏi OIDC.", "Could not sign out from OIDC."));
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
      setError(err instanceof Error ? err.message : t("Đăng nhập OIDC không thành công.", "OIDC sign-in failed."));
      setIsLoading(false);
    }
  }, [isDev]);

  const switchDevUser = useCallback(
    (role: UserRole) => {
      if (!isDev || !devSession) return;
      let remember = true;
      try {
        remember = localStorage.getItem(DEV_TOKEN_KEY) !== null;
      } catch {
        remember = true;
      }
      const base = DEV_USERS[role];
      const next: DevSession = {
        token: role === "staff" ? "dev-staff" : "dev-admin",
        name: base.name,
        email: base.email,
        role,
      };
      writeDevSession(next, remember);
      setDevSession(next);
    },
    [isDev, devSession],
  );

  const value: AuthContextValue = {
    user,
    isLoading,
    isDev,
    error,
    login,
    loginDev,
    logout,
    switchDevUser,
    completeLogin,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error(t("useAuth phải dùng bên trong <AuthProvider>.", "useAuth must be used within <AuthProvider>."));
  return ctx;
}
