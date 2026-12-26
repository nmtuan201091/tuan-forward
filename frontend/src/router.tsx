import { Navigate, createBrowserRouter } from "react-router-dom";
import { AppLayout } from "./layout/AppLayout";
import { DashboardPage } from "./pages/DashboardPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: "dashboard", element: <DashboardPage /> },
      {
        path: "shipments",
        element: (
          <PlaceholderPage
            title="Lô hàng & Booking"
            description="Danh sách lô, booking, báo giá, tờ khai hải quan, hoá đơn và phân công xử lý."
          />
        ),
      },
      {
        path: "docs",
        element: (
          <PlaceholderPage
            title="Chứng từ XNK & Tracking"
            description="Đối chiếu Invoice / Packing List / Draft B/L và cảnh báo cut-off CFS/SI."
          />
        ),
      },
      {
        path: "vision",
        element: (
          <PlaceholderPage
            title="POD, Container & Claims"
            description="Kiểm tra POD, container/seal và quản lý khiếu nại phát sinh."
          />
        ),
      },
      {
        path: "audit",
        element: (
          <PlaceholderPage
            title="Kiểm soát cước & Debit"
            description="Đối soát Debit Note với rate card và phát hiện phụ phí tính thừa."
          />
        ),
      },
      {
        path: "carriers",
        element: (
          <PlaceholderPage
            title="Đánh giá Nhà vận chuyển"
            description="Điểm chất lượng dịch vụ, tỷ lệ đúng hẹn và tranh chấp theo hãng tàu/đại lý."
          />
        ),
      },
      {
        path: "contacts",
        element: (
          <PlaceholderPage
            title="Danh bạ"
            description="Khách hàng, hãng tàu, nhà xe, kho bãi và đại lý hải quan."
          />
        ),
      },
      {
        path: "workflows",
        element: (
          <PlaceholderPage
            title="Quy trình tự động hóa"
            description="Quy trình xử lý email chứng từ, hạn DEM/DET, POD và debit note."
          />
        ),
      },
    ],
  },
  { path: "*", element: <Navigate to="/dashboard" replace /> },
]);
