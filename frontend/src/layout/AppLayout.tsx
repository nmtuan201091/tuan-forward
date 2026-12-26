import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useOperations } from "../api/hooks";
import type { Operation, UserRole } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { BrandMark, MenuIcon, NavIcon, ThemeIcon, TrashIcon, type ViewKey } from "../components/icons";

const NAV: { view: ViewKey; label: string }[] = [
  { view: "dashboard", label: "Tổng quan" },
  { view: "shipments", label: "Lô hàng & Booking" },
  { view: "docs", label: "Chứng từ XNK & Tracking" },
  { view: "vision", label: "POD, Container & Claims" },
  { view: "audit", label: "Kiểm soát cước & Debit" },
  { view: "carriers", label: "Đánh giá Nhà vận chuyển" },
  { view: "contacts", label: "Danh bạ" },
  { view: "workflows", label: "Quy trình tự động hóa" },
];

export interface AppOutletContext {
  opsId: string;
  setOpsId: (id: string) => void;
  operations: Operation[];
  selectedOperation: Operation | null;
}

const THEME_KEY = "logiai-frontend-theme";

function readInitialTheme(): "light" | "dark" {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function AppLayout() {
  const [opsId, setOpsId] = useState("ops-export");
  const [theme, setTheme] = useState<"light" | "dark">(readInitialTheme);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { user, isDev, switchDevUser, logout } = useAuth();
  const operationsQuery = useOperations();
  const operations = operationsQuery.data ?? [];
  const selectedOperation = operations.find((o) => o.id === opsId) ?? null;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // trình duyệt chặn localStorage — bỏ qua, theme vẫn đổi trong phiên
    }
  }, [theme]);

  useEffect(() => {
    if (operations.length > 0 && !operations.some((o) => o.id === opsId)) {
      setOpsId(operations[0].id);
    }
  }, [operations, opsId]);

  const ctx: AppOutletContext = { opsId, setOpsId, operations, selectedOperation };

  return (
    <div className={`app-shell${menuOpen ? " sidebar-open" : ""}`}>
      <aside className="sidebar" id="sidebar" aria-label="Điều hướng chính">
        <div className="sidebar-brand">
          <span className="brand-logo">
            <BrandMark />
          </span>
          <div className="brand-text">
            <strong>LogiAI OS</strong>
            <span>Điều hành logistics &amp; chứng từ</span>
          </div>
        </div>
        <nav className="sidebar-nav" aria-label="Các màn vận hành">
          {NAV.map((item) => (
            <NavLink
              key={item.view}
              to={`/${item.view}`}
              className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
              onClick={() => setMenuOpen(false)}
            >
              <NavIcon view={item.view} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-trash">
          <NavLink
            to="/trash"
            className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
            onClick={() => setMenuOpen(false)}
          >
            <TrashIcon />
            <span>Thùng rác</span>
          </NavLink>
        </div>
        <div className="sidebar-footer">
          {isDev && user ? (
            <div className="auth-box">
              <div className="auth-box-head">
                <span>Người dùng mô phỏng</span>
                <span className="badge badge-demo">dev</span>
              </div>
              <select
                className="input"
                aria-label="Chọn người dùng mô phỏng"
                value={user.role}
                onChange={(e) => switchDevUser(e.target.value as UserRole)}
              >
                <option value="admin">Trần Minh Quân — Quản trị</option>
                <option value="staff">Nguyễn Thu Hà — Nhân viên</option>
              </select>
              <p className="side-note-text">
                {user.role === "admin"
                  ? "Toàn quyền: xem, thêm, sửa, xoá, duyệt."
                  : "Được xem/thêm/sửa; không được xoá, duyệt hoặc bật/tắt quy trình."}
              </p>
            </div>
          ) : user ? (
            <div className="auth-box">
              <div className="auth-box-head">
                <span>{user.name}</span>
                <span className="badge badge-demo">{user.role === "admin" ? "Quản trị" : "Nhân viên"}</span>
              </div>
              <p className="side-note-text">{user.email}</p>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => void logout()}>
                Đăng xuất
              </button>
            </div>
          ) : null}
          <div className="side-note">
            <strong>MVP nội bộ</strong>
            <span>React + Vite + TS + TanStack Query · {isDev ? "mock API" : "OIDC"} · dữ liệu mẫu.</span>
          </div>
        </div>
      </aside>

      {menuOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Đóng menu điều hướng"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="main-wrapper">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn menu-btn"
            aria-label={menuOpen ? "Đóng menu" : "Mở menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <MenuIcon />
          </button>

          <div className="project-selector">
            <label htmlFor="opsSelect">Mảng vận hành</label>
            <select
              id="opsSelect"
              value={opsId}
              onChange={(e) => setOpsId(e.target.value)}
              disabled={operationsQuery.isLoading}
            >
              {operations.length === 0 && <option value={opsId}>Đang tải…</option>}
              {operations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.shortName}
                </option>
              ))}
            </select>
          </div>

          <span className="badge badge-demo">Bản mô phỏng</span>

          <div className="topbar-right">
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
        </header>

        <main className="page-content">
          <ErrorBoundary key={location.pathname}>
            <Outlet context={ctx} />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
