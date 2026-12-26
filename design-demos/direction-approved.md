# Direction approved — hướng giao diện LogiAI OS

- **Ngày chốt:** 26/12/2026
- **Hướng được chọn:** **B — “Bàn điều phối”** + thành phần **trục giờ cut-off 06:00–24:00 của hướng C** (“B + trục giờ C”).
- **Nguyên văn người dùng:** “B + trục giờ C với Frontend thật (khi làm MVP): cân nhắc chuyển sang Next.js/React + TypeScript + TanStack Query; UI tĩnh hiện tại giữ làm bản demo. cái nextjs hay react có thuận lợi, hoặc nhược điểm gì”
- **Ảnh tham chiếu:** `screens/B-1440.png` (khung chính hướng B), `screens/C-full.png` (phần trục thời gian cut-off), bảng so sánh `screens/so-sanh-3-huong.png`.
- **Phạm vi đã chốt cho bản demo tĩnh:**
  - Nền sáng/xám nhạt, sidebar tối, panel trắng viền 1px, bo 4px, navy `#234a78` cho active/nút chính, icon nét mảnh tự vẽ (bộ 8 icon cho 8 màn), mật độ bảng cao, không glass/gradient/blur/emoji.
  - Thêm **trục thời gian cut-off 06:00–24:00** (từ hướng C) vào đầu màn Tổng quan, chuyển sang palette sáng của B: hàng theo lô, nhãn giờ, mốc CFS/SI, đánh dấu “chưa cập nhật chứng từ”.
  - Giữ nguyên selector/DOM/luồng chức năng hiện có; cập nhật `smoke-test`, `e2e-test`, audit theme, visual/contrast QA.
- **MVP frontend chốt (26/12/2026):** “MVP nội bộ → React + Vite + TS + TanStack Query”; UI tĩnh hiện tại giữ làm demo.
- **Trạng thái:** ✅ đã triển khai trong `redesigned/` (Phase 1.20): `ops.css` (thay `glass.css`), timeline cut-off 06:00–24:00 trên dashboard, icon nét mảnh mới; E2E 53/53, ops-audit 8/8 × 2 theme, contrast 0 dưới AA × 2 theme, visual `issues: none` (chi tiết `HANDOFF.md` mục 2.25 / `QA-CHECKLIST.md` mục 25).
