import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotificationStream, useNotifications, useOperations } from "../api/hooks";
import type { NotificationItem, Operation, UserRole } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { ChatWidget } from "../components/ChatWidget";
import { LanguageToggle } from "../components/ui";
import { BellIcon, BrandMark, MenuIcon, NavIcon, ThemeIcon, TrashIcon, UsersIcon, type ViewKey } from "../components/icons";
import { useI18n } from "../lib/i18n";
import { applyTheme, readInitialTheme, type Theme } from "../lib/theme";

const NAV: { view: ViewKey; label: string; labelEn: string }[] = [
  { view: "dashboard", label: "Tổng quan", labelEn: "Overview" },
  { view: "shipments", label: "Lô hàng & Booking", labelEn: "Shipments & Booking" },
  { view: "docs", label: "Chứng từ XNK & Tracking", labelEn: "Trade Docs & Tracking" },
  { view: "vision", label: "POD, Container & Claims", labelEn: "POD, Container & Claims" },
  { view: "quotes", label: "Báo giá", labelEn: "Quotations" },
  { view: "tools", label: "Công cụ hải quan", labelEn: "Customs tools" },
  { view: "leads", label: "Yêu cầu báo giá", labelEn: "Quote requests" },
  { view: "audit", label: "Kiểm soát cước & Debit", labelEn: "Freight & Debit Control" },
  { view: "carriers", label: "Đánh giá Nhà vận chuyển", labelEn: "Carrier Scorecards" },
  { view: "contacts", label: "Danh bạ", labelEn: "Contacts" },
  { view: "workflows", label: "Quy trình tự động hóa", labelEn: "Automation Workflows" },
];

export interface AppOutletContext {
  opsId: string;
  setOpsId: (id: string) => void;
  operations: Operation[];
  selectedOperation: Operation | null;
}

export function AppLayout() {
  const { t } = useI18n();
  const [opsId, setOpsId] = useState("ops-export");
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  const { user, isDev, switchDevUser, logout } = useAuth();
  const notificationsQuery = useNotifications(user?.role);
  useNotificationStream(user?.role, user?.token);
  const markNotification = useMarkNotificationRead();
  const markAllNotifications = useMarkAllNotificationsRead();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);

  useEffect(() => {
    setNotifOpen(false);
  }, [location.pathname]);

  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter((n) => !n.read).length;
  const handleReadNotification = async (n: NotificationItem) => {
    if (n.read) return;
    setNotifError(null);
    try {
      await markNotification.mutateAsync({ id: n.id, read: true });
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : t("Không đánh dấu được thông báo.", "Could not mark the notification."));
    }
  };
  const handleMarkAll = async () => {
    setNotifError(null);
    try {
      await markAllNotifications.mutateAsync();
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : t("Không đánh dấu được thông báo.", "Could not mark notifications."));
    }
  };
  const operationsQuery = useOperations();
  const operations = operationsQuery.data ?? [];
  const selectedOperation = operations.find((o) => o.id === opsId) ?? null;

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (operations.length > 0 && !operations.some((o) => o.id === opsId)) {
      setOpsId(operations[0].id);
    }
  }, [operations, opsId]);

  const ctx: AppOutletContext = { opsId, setOpsId, operations, selectedOperation };

  return (
    <div className={`app-shell${menuOpen ? " sidebar-open" : ""}`}>
      <aside className="sidebar" id="sidebar" aria-label={t("Điều hướng chính", "Main navigation")}>
        <div className="sidebar-brand">
          <span className="brand-logo">
            <BrandMark />
          </span>
          <div className="brand-text">
            <strong>TunForwarder</strong>
            <span>{t("Điều hành logistics & chứng từ", "Logistics & document operations")}</span>
          </div>
        </div>
        <nav className="sidebar-nav" aria-label={t("Các màn vận hành", "Operations screens")}>
          {NAV.filter((item) => item.view !== "quotes" || user?.role === "admin").map((item) => (
            <NavLink
              key={item.view}
              to={`/${item.view}`}
              className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
              onClick={() => setMenuOpen(false)}
            >
              <NavIcon view={item.view} />
              <span>{t(item.label, item.labelEn)}</span>
            </NavLink>
          ))}
          {user?.role === "admin" && (
            <NavLink
              to="/users"
              className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
              onClick={() => setMenuOpen(false)}
            >
              <UsersIcon />
              <span>{t("Người dùng", "Users")}</span>
            </NavLink>
          )}
        </nav>
        <div className="sidebar-trash">
          <NavLink
            to="/trash"
            className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
            onClick={() => setMenuOpen(false)}
          >
            <TrashIcon />
            <span>{t("Thùng rác", "Trash")}</span>
          </NavLink>
        </div>
        <div className="sidebar-footer">
          {isDev && user ? (
            <div className="auth-box">
              <div className="auth-box-head">
                <span>{user.name}</span>
                <span className="badge badge-demo">{user.role === "staff" ? t("Nhân viên", "Staff") : t("Quản trị", "Admin")} · dev</span>
              </div>
              <p className="side-note-text">{user.email}</p>
              <select
                className="input"
                aria-label={t("Chọn người dùng mô phỏng", "Choose simulated user")}
                value={user.role}
                onChange={(e) => switchDevUser(e.target.value as UserRole)}
              >
                <option value="admin">{t("Trần Minh Quân — Quản trị", "Trần Minh Quân — Admin")}</option>
                <option value="staff">{t("Nguyễn Thu Hà — Nhân viên", "Nguyễn Thu Hà — Staff")}</option>
              </select>
              <p className="side-note-text">
                {user.role === "admin"
                  ? t("Toàn quyền: xem, thêm, sửa, xoá, duyệt.", "Full access: view, create, edit, delete, approve.")
                  : t("Được xem/thêm/sửa; không được xoá, duyệt hoặc bật/tắt quy trình.", "Can view/create/edit; cannot delete, approve, or toggle workflows.")}
              </p>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => void logout()}>
                {t("Đăng xuất", "Sign out")}
              </button>
            </div>
          ) : user ? (
            <div className="auth-box">
              <div className="auth-box-head">
                <span>{user.name}</span>
                <span className="badge badge-demo">{user.role === "admin" ? t("Quản trị", "Admin") : t("Nhân viên", "Staff")}</span>
              </div>
              <p className="side-note-text">{user.email}</p>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => void logout()}>
                {t("Đăng xuất", "Sign out")}
              </button>
            </div>
          ) : null}
          <div className="side-note">
            <strong>{t("MVP nội bộ", "Internal MVP")}</strong>
            <span>{t("React + Vite + TS + TanStack Query · {auth} · dữ liệu mẫu.", "React + Vite + TS + TanStack Query · {auth} · sample data.", { auth: isDev ? t("mock API", "mock API") : "OIDC" })}</span>
          </div>
        </div>
      </aside>

      {menuOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label={t("Đóng menu điều hướng", "Close navigation menu")}
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="main-wrapper">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn menu-btn"
            aria-label={menuOpen ? t("Đóng menu", "Close menu") : t("Mở menu", "Open menu")}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <MenuIcon />
          </button>

          <div className="project-selector">
            <label htmlFor="opsSelect">{t("Mảng vận hành", "Operating area")}</label>
            <select
              id="opsSelect"
              value={opsId}
              onChange={(e) => setOpsId(e.target.value)}
              disabled={operationsQuery.isLoading}
            >
              {operations.length === 0 && <option value={opsId}>{t("Đang tải…", "Loading…")}</option>}
              {operations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.shortName}
                </option>
              ))}
            </select>
          </div>

          <span className="badge badge-demo">{t("Bản mô phỏng", "Simulation")}</span>

          <div className="topbar-right">
            <LanguageToggle />
            <div className="notif-wrap">
              <button
                type="button"
                className="icon-btn notif-btn"
                aria-label={t("Thông báo ({count} chưa đọc)", "Notifications ({count} unread)", { count: unreadCount })}
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((v) => !v)}
              >
                <BellIcon />
                {unreadCount > 0 && <span className="notif-count">{unreadCount > 99 ? "99+" : unreadCount}</span>}
              </button>
              {notifOpen && (
                <div className="notif-panel" role="dialog" aria-label={t("Thông báo", "Notifications")}>
                  <div className="notif-head">
                    <strong>{t("Thông báo", "Notifications")}</strong>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={markAllNotifications.isPending || unreadCount === 0}
                      onClick={() => void handleMarkAll()}
                    >
                      {markAllNotifications.isPending ? t("Đang xử lý…", "Processing…") : t("Đọc tất cả", "Mark all read")}
                    </button>
                  </div>
                  {notifError && (
                    <p className="form-error" role="alert">
                      {notifError}
                    </p>
                  )}
                  {notificationsQuery.isLoading ? (
                    <p className="empty-note">{t("Đang tải…", "Loading…")}</p>
                  ) : notifications.length === 0 ? (
                    <p className="empty-note">{t("Không có thông báo nào.", "No notifications.")}</p>
                  ) : (
                    <ul className="notif-list">
                      {notifications.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            className={`notif-item${n.read ? "" : " is-unread"}`}
                            onClick={() => void handleReadNotification(n)}
                          >
                            <span className="notif-dot" aria-hidden="true" />
                            <span className="notif-body">
                              <span className="notif-title">
                                {n.title}
                                {n.role === "admin" && <span className="badge badge-warning">{t("Quản trị", "Admin")}</span>}
                              </span>
                              <span className="notif-detail">{n.detail}</span>
                              <span className="notif-time">{n.time}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              className="icon-btn theme-btn"
              aria-label={theme === "dark" ? t("Chuyển giao diện sáng", "Switch to light theme") : t("Chuyển giao diện tối", "Switch to dark theme")}
              title={theme === "dark" ? t("Giao diện: Tối", "Theme: Dark") : t("Giao diện: Sáng", "Theme: Light")}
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
      <ChatWidget />
    </div>
  );
}
