# LogiAI OS — MVP frontend (React + Vite + TS + TanStack Query)

Project frontend cho **MVP nội bộ** LogiAI OS, tách khỏi bản demo tĩnh (`../redesigned/`).
Hướng giao diện: **Theme B “Bàn điều phối”** + **trục giờ cut-off 06:00–24:00** (giống bản demo Phase 1.20).

## Stack

- **React 19 + Vite 6 + TypeScript (strict)**
- **TanStack Query v5** cho dữ liệu server (cache, refetch, loading/error state)
- **React Router v7** (`createBrowserRouter`) với 8 route theo 8 màn
- **Mock API trong trình duyệt** (`VITE_USE_MOCK=true`, mặc định) để chạy standalone, cùng đường dẫn với API thật

## Chạy nhanh

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run build      # tsc --noEmit + vite build
npm run preview    # xem bản build
```

Node ≥ 20 (khuyến nghị Node 22+).

## Biến môi trường

Sao chép `.env.example` → `.env` khi cần:

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `VITE_USE_MOCK` | `true` | `true`: dùng mock API trong trình duyệt; `false`: gọi backend thật |
| `VITE_API_BASE_URL` | `/api` (dev proxy) | URL gốc của API (FastAPI/NestJS); dev server Vite proxy `/api` → `http://127.0.0.1:8000` (`VITE_PROXY_TARGET`) |

## Hợp đồng API dự kiến

| Method | Đường dẫn | Trả về |
|---|---|---|
| GET | `/operations` | `Operation[]` (gồm cả `risks` của từng mảng) |
| GET | `/operations/:id` | `Operation` |
| GET | `/operations/:id/cutoffs` | `CutOffDeadline[]` |
| GET | `/operations/:id/queue` | `QueueShipment[]` |
| GET | `/operations/:id/risks` | `Risk[]` |

Types nằm ở `src/api/types.ts`; khi backend có OpenAPI nên sinh type bằng `openapi-typescript`/Orval để tránh lệch hợp đồng.

## Cấu trúc

```
frontend/
  src/
    api/        client.ts (fetch + ApiError), mockApi.ts, hooks.ts (useOperations/useCutoffs/useQueue/useRisks), types.ts
    data/       mockData.ts (dữ liệu mẫu chuyển từ redesigned/data.js, có type)
    layout/     AppLayout.tsx (sidebar tối, topbar chọn mảng, theme sáng/tối, menu mobile)
    components/ CutoffTimeline.tsx, icons.tsx
    pages/      DashboardPage.tsx (đã nối dữ liệu qua TanStack Query), PlaceholderPage.tsx
    router.tsx  /dashboard, /shipments, /docs, /vision, /audit, /carriers, /contacts, /workflows
    styles/     app.css (token Theme B light/dark)
```

## Đã làm

- [x] Scaffold React + Vite + TS strict + TanStack Query + React Router
- [x] `apiGet` + `ApiError` + mock API cùng path với API thật; query keys & hooks có `signal` để huỷ request
- [x] Layout Theme B: sidebar tối 8 mục với icon nét mảnh, topbar chọn mảng vận hành, nút sáng/tối (lưu `logiai-frontend-theme`), menu mobile
- [x] Màn **Tổng quan** thực sự: 4 KPI, `CutoffTimeline` 06:00–24:00, bảng hàng chờ, danh sách việc cần xử lý; trạng thái loading/error + nút thử lại; đổi mảng vận hành tự refetch theo `opsId`
- [x] 7 màn còn lại là placeholder có tiêu đề + mô tả (chờ chuyển tiếp)

## Việc tiếp theo (đề xuất)

1. Chuyển 7 màn còn lại sang React theo cùng pattern (hook + query key + page), bắt đầu từ **Lô hàng & Booking** (bảng dữ liệu lớn → thêm TanStack Table + Virtual).
2. Form & validate: React Hook Form + Zod; mutation + `queryClient.invalidateQueries({ queryKey: ['operations', opsId] })`.
3. Auth: OIDC (Keycloak/Supabase) — token ở cookie `httpOnly` hoặc BFF; route guard trong `AppLayout`.
4. Backend: FastAPI hoặc NestJS + PostgreSQL; thay `VITE_USE_MOCK=false`; xoá `src/data/mockData.ts` khỏi bundle production.
5. Realtime: `refetchInterval` 30–60s cho hàng chờ/việc cần xử lý; sau đó SSE/WebSocket cho thông báo/tracking.

Bản demo tĩnh đầy đủ 8 màn vẫn ở `../redesigned/index.html` (mở trực tiếp, không cần build).
