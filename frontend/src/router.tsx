import { Suspense, lazy } from "react";
import { Navigate, createBrowserRouter } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth";
import { useAuth } from "./auth/AuthContext";
import { AppLayout } from "./layout/AppLayout";
import { AuthCallback } from "./pages/AuthCallback";
import { LoginPage } from "./pages/LoginPage";

// Code-split theo route: mỗi màn là một chunk riêng, tải khi điều hướng tới.
const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const ShipmentsPage = lazy(() => import("./pages/ShipmentsPage").then((m) => ({ default: m.ShipmentsPage })));
const DocsPage = lazy(() => import("./pages/DocsPage").then((m) => ({ default: m.DocsPage })));
const VisionPage = lazy(() => import("./pages/VisionPage").then((m) => ({ default: m.VisionPage })));
const QuotesPage = lazy(() => import("./pages/QuotesPage").then((m) => ({ default: m.QuotesPage })));
const QuoteWorkbenchPage = lazy(() => import("./pages/QuoteWorkbenchPage").then((m) => ({ default: m.QuoteWorkbenchPage })));
const ToolsPage = lazy(() => import("./pages/ToolsPage").then((m) => ({ default: m.ToolsPage })));
const LeadsPage = lazy(() => import("./pages/LeadsPage").then((m) => ({ default: m.LeadsPage })));
const PublicSitePage = lazy(() => import("./pages/PublicSitePage").then((m) => ({ default: m.PublicSitePage })));
const PublicQuotePage = lazy(() => import("./pages/PublicQuotePage").then((m) => ({ default: m.PublicQuotePage })));
const PortalPage = lazy(() => import("./pages/PortalPage").then((m) => ({ default: m.PortalPage })));
const AuditPage = lazy(() => import("./pages/AuditPage").then((m) => ({ default: m.AuditPage })));
const CarriersPage = lazy(() => import("./pages/CarriersPage").then((m) => ({ default: m.CarriersPage })));
const ContactsPage = lazy(() => import("./pages/ContactsPage").then((m) => ({ default: m.ContactsPage })));
const WorkflowsPage = lazy(() => import("./pages/WorkflowsPage").then((m) => ({ default: m.WorkflowsPage })));
const WorkflowHistoryPage = lazy(() => import("./pages/WorkflowHistoryPage").then((m) => ({ default: m.WorkflowHistoryPage })));
const TrashPage = lazy(() => import("./pages/TrashPage").then((m) => ({ default: m.TrashPage })));
const UsersPage = lazy(() => import("./pages/UsersPage").then((m) => ({ default: m.UsersPage })));

const PageFallback = (
  <div className="page">
    <div className="card state-card">Đang tải màn…</div>
  </div>
);

const page = (node: React.ReactNode) => <Suspense fallback={PageFallback}>{node}</Suspense>;

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return user?.role === "admin" ? <>{children}</> : <Navigate to="/dashboard" replace />;
}

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/site", element: page(<PublicSitePage />) },
  { path: "/quote-request", element: page(<PublicQuotePage />) },
  { path: "/portal/:token", element: page(<PortalPage />) },
  { path: "/auth/callback", element: <AuthCallback /> },
  {
    path: "/",
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: "dashboard", element: page(<DashboardPage />) },
      { path: "shipments", element: page(<ShipmentsPage />) },
      { path: "docs", element: page(<DocsPage />) },
      { path: "vision", element: page(<VisionPage />) },
      { path: "quotes", element: page(<RequireAdmin><QuotesPage /></RequireAdmin>) },
      { path: "quotes/:quoteId", element: page(<RequireAdmin><QuoteWorkbenchPage /></RequireAdmin>) },
      { path: "tools", element: page(<ToolsPage />) },
      { path: "leads", element: page(<LeadsPage />) },
      { path: "audit", element: page(<AuditPage />) },
      { path: "carriers", element: page(<CarriersPage />) },
      { path: "contacts", element: page(<ContactsPage />) },
      { path: "workflows", element: page(<WorkflowsPage />) },
      { path: "workflows/history", element: page(<WorkflowHistoryPage />) },
      { path: "trash", element: page(<TrashPage />) },
      { path: "users", element: page(<UsersPage />) },
    ],
  },
  { path: "*", element: <Navigate to="/dashboard" replace /> },
]);
