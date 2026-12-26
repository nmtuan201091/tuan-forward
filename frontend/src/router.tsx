import { Navigate, createBrowserRouter } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth";
import { AppLayout } from "./layout/AppLayout";
import { AuditPage } from "./pages/AuditPage";
import { AuthCallback } from "./pages/AuthCallback";
import { CarriersPage } from "./pages/CarriersPage";
import { ContactsPage } from "./pages/ContactsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DocsPage } from "./pages/DocsPage";
import { ShipmentsPage } from "./pages/ShipmentsPage";
import { TrashPage } from "./pages/TrashPage";
import { VisionPage } from "./pages/VisionPage";
import { WorkflowsPage } from "./pages/WorkflowsPage";

export const router = createBrowserRouter([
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
      { path: "dashboard", element: <DashboardPage /> },
      { path: "shipments", element: <ShipmentsPage /> },
      { path: "docs", element: <DocsPage /> },
      { path: "vision", element: <VisionPage /> },
      { path: "audit", element: <AuditPage /> },
      { path: "carriers", element: <CarriersPage /> },
      { path: "contacts", element: <ContactsPage /> },
      { path: "workflows", element: <WorkflowsPage /> },
      { path: "trash", element: <TrashPage /> },
    ],
  },
  { path: "*", element: <Navigate to="/dashboard" replace /> },
]);
