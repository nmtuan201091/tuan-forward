# Phase 1.18 — Rà soát rủi ro, test case & thiết kế (Team task-3)

Ngày: 25/12/2026. Người thực hiện: lead (DeepSeek V4.1 Flash — TokenRouter). Thay cho teammate GLM-5.4.

> **Ghi chú phối hợp:** FPT Gateway (GLM-5.4) vẫn trả HTTP 529 "Server overloaded" khi kiểm tra lúc 22:22 ngày 25/12/2026 (đã thử lại nhiều lần trong ngày; lần gần nhất gọi trực tiếp `/v1/chat/completions` vẫn 529). Theo yêu cầu người dùng, lead tiếp quản phần rà soát rủi ro của Phase 1.18 và tự thực hiện, ghi báo cáo này. Khi gateway FPT ổn định có thể chạy lại vòng review độc lập trên diff.

## 1. Mười rủi ro / edge case chính đã rà soát

1. **Vỡ selector/ID & test E2E cũ:** giữ nguyên mọi ID cũ; thêm cột checkbox vào bảng lô hàng (8 cột) và danh bạ (7 cột) → cập nhật `colspan` của dòng rỗng; thêm nút sort/checkbox mới không trùng ID cũ. Test cũ dựa trên số dòng mặc định vẫn đúng vì pageSize mặc định lô hàng = 10 (5–7 dòng), liên hệ = 20 (17–18 dòng).
2. **Sắp xếp làm đổi thứ tự mặc định & phá test tìm dòng:** mặc định `id` tăng dần (IMP trước SHP); các test cũ đều tìm dòng theo text thay vì vị trí; bấm sort lần nữa quay lại thứ tự tăng dần; sort ổn định với khoá phụ `id`.
3. **Chọn nhiều dòng + re-render mất DOM:** mỗi lần tick checkbox gọi `renderView()` nên phần tử cũ bị thay; test phải tick tuần tự; `state.shipSelected`/`contactSelected` được rà soát lại mỗi lần render (bỏ ID đã bị xoá) để bulk bar không hiển thị số "ma".
4. **Bulk delete & hoàn tác nhiều bản ghi:** dùng bin type `shipmentBatch`/`contactBatch` lưu `items[{index,data,queueRow,...}]`; xoá theo index giảm dần, khôi phục theo index tăng dần để đúng thứ tự; kiểm tra trùng ID khi khôi phục; tránh xoá/khôi phục kép.
5. **Phân trang + bộ lọc/tìm kiếm:** mọi thay đổi từ khoá/lọc/sort reset `page = 1`; số trang được clamp khi tổng dòng giảm (sau xoá/undo); nút Trước/Sau disabled đúng biên; `aria-live` cho thông tin trang.
6. **Excel `.xls` không cần thư viện ngoài:** xuất HTML table kèm namespace Office + BOM UTF-8, MIME `application/vnd.ms-excel` → Excel mở được; escape `& < >` tránh XML/HTML injection từ dữ liệu người dùng; tên sheet được lọc ký tự cấm.
7. **In báo cáo:** dùng `.print-doc#printArea` cùng cơ chế `openPrintDoc` (CSS `@media print` ẩn mọi thứ trừ `#printArea`); lấy đúng tập dòng đang lọc/sắp xếp; báo cáo chỉ mô phỏng, có ngày lập/người lập.
8. **Tìm kiếm toàn cục:** chuẩn hoá tiếng Việt bằng `normalizeSearch` (bỏ dấu, đ→d) + tìm theo mọi token; kết quả giới hạn 30; render escape HTML; điều hướng qua `guardUnsavedChanges` để không mất form đang sửa (trừ liên hệ mở modal chi tiết); overlay/modal dùng focus trap + trả focus khi đóng.
9. **Ctrl/Cmd+K xung đột phím tắt:** chỉ chặn khi tổ hợp đúng (không Alt), toggles đóng/mở; Esc trong input đóng overlay, document Esc đóng thêm các lớp phủ khác (idempotent); mở lại reset query/index.
10. **Contrast Sáng AA:** audit đo nền thực từ screenshot (gradient + card/rgba overlay). Thay đổi: làm tối canvas gradient (`#154582→#235cad→#3673be→#447ec9`), đổi nền dòng highlight `.ship-row-selected`/`tr.alloc-mine` từ trắng 0.12 sang xanh đậm 0.26–0.28, đổi `.row-warn/.row-bad` sang nền xanh đậm + inset border cảnh báo để giữ tín hiệu màu mà vẫn đạt contrast.

## 2. Mười lăm test case (mô tả hành vi mong đợi)

1. Bảng lô hàng có 6 nút sort; bấm sort cột mã lô lần 1 đổi thứ tự + `aria-sort="descending"`, lần 2 trở lại `ascending`.
2. Chọn 2 checkbox lô → hiện `#shipBulkBar` "Đã chọn 2 lô"; chọn tất cả checkbox trang → "Đã chọn 5 lô"; "Bỏ chọn" ẩn bulk bar.
3. "Xuất Excel đã chọn" → toast nêu số lô xuất; "Xuất Excel" (tất cả theo bộ lọc) tương tự; file tải về tên `lo-hang*.xls`.
4. "Xoá đã chọn" → hộp thoại xác nhận → 2 lô biến mất, bộ đếm nav giảm còn 3; toast có nút "Hoàn tác"; bấm Hoàn tác → đủ 5 lô trở lại, nav = 5.
5. Danh bạ mặc định hiển thị 17 dòng; đổi "Hiển thị" = 10 → 10 dòng trang 1/2; Trang sau → 7 dòng trang 2/2; Trang trước → 10 dòng.
6. Sort danh bạ theo tên đổi thứ tự dòng đầu; đổi chiều lần nữa trở lại; `aria-sort` cập nhật.
7. "Xuất Excel" danh bạ (theo bộ lọc hiện tại) có toast; chọn 2 liên hệ → bulk bar; "Xuất Excel đã chọn" có toast; "Xoá đã chọn" → confirm → đếm 15/17 → Hoàn tác → 17/17; đổi lại page size 20.
8. Ctrl+K (hoặc nút kính lúp topbar) mở palette, focus vào ô nhập; gõ "maersk" ra ≥ 2 kết quả gồm lô hàng/liên hệ/tàu.
9. ArrowDown/ArrowUp đổi mục đang chọn; Enter mở kết quả; Esc đóng overlay và trả focus về phần tử trước đó.
10. Tìm "SHP-261204" → Enter mở màn Lô hàng, chọn đúng lô, tab Tổng quan; tìm "Minh Thư" → click kết quả Liên hệ mở modal "Chi tiết liên hệ".
11. Truy vấn không khớp hiện "Không tìm thấy kết quả"; nút Esc/click nền đóng palette.
12. "In báo cáo" mở modal có `#printArea` tiêu đề "BÁO CÁO TỔNG HỢP LÔ HÀNG", có KPI + bảng lô theo bộ lọc; "Đóng" đóng modal; nút "In / Lưu PDF" gọi `window.print()`.
13. Focus trap trong modal: từ phần tử cuối nhấn Tab quay về phần tử đầu; từ phần tử đầu nhấn Shift+Tab quay về phần tử cuối; đóng modal trả focus về nút mở.
14. Skip link lên đầu trang (chỉ hiện khi focus), nhãn ARIA cho sort/checkbox/bulk bar/nút trang; thông báo trang dùng `aria-live`.
15. Contrast Sáng: `contrast-audit.cjs` báo **0 phần tử dưới AA** (trước đó 38), Tối vẫn 0 dưới AA; không lỗi console, không tràn ngang desktop/mobile.

**Kết quả kiểm thử:** `node --check` PASS; `smoke-test.cjs` PASS; `e2e-test.cjs` **50/50 PASS** (44 cũ + 2 của Phase 1.16 + 4 của Phase 1.18); `glass-audit.cjs` 11/11 cả 2 theme; `visual-qa.cjs` 2 theme `issues: none`; `contrast-audit.cjs` Sáng **0 dưới AA**, Tối 0 dưới AA. Trình duyệt thật: môi trường chỉ có Chromium/Google Chrome (`/usr/bin/chromium`, `/usr/bin/google-chrome-stable`), không có Firefox/Safari/Edge → **chưa test được** 3 trình duyệt đó, ghi rõ giới hạn.

## 3. Thiết kế state/selector đã dùng

- State mới (RAM, reset trong `resetDemoState`, không lưu snapshot): `shipSortKey`, `shipSortDir`, `shipPage`, `shipPageSize`, `shipSelected: Set`, `contactSortKey`, `contactSortDir`, `contactPage`, `contactPageSize`, `contactSelected: Set`, `globalSearchQuery`, `globalSearchIndex`.
- Selector mới: `[data-ship-sort]`, `#shipPageSize`, `#shipPageInfo`, `#shipPrevPage`, `#shipNextPage`, `#shipSelectAll`, `.ship-select`, `#shipBulkBar`, `#btnBulkExportShips`, `#btnBulkDeleteShips`, `#btnBulkClearShips`, `#btnExportShipmentsExcel`, `#btnPrintShipReport`; tương tự cho danh bạ (`[data-contact-sort]`, `#contactPageSize`, `#contactNextPage`, `.contact-select`, `#contactBulkBar`, `#btnContactBulkExport/Delete/Clear`, `#btnExportContactsExcel`).
- Global search: `#btnGlobalSearch`, `#globalSearchOverlay`, `#globalSearchInput`, `#globalSearchResults`, `.gsearch-item`, `#btnCloseGlobalSearch`; hàm `getGlobalSearchResults`, `renderGlobalSearchResults`, `openGlobalSearch`, `closeGlobalSearch`, `openGlobalResult`, `initGlobalSearchUI`.
- Helpers: `SHIP_SORT_DEFS`/`CONTACT_SORT_DEFS`, `compareSortValues`, `getFilteredSortedShipments`, `getFilteredSortedContacts`, `buildShipmentExportRows`, `buildContactExportRows`, `downloadExcelWorkbook`, `openShipReportPrint`, `bulkDeleteSelectedShipments`, `bulkDeleteSelectedContacts`, `getFocusable`, `handleFocusTrap`.
- Bin mở rộng: type `shipmentBatch` / `contactBatch` (hoàn tác nhiều bản ghi).
- CSS: `.skip-link`, `.gs-topbar-btn`, `.table-tools`, `.table-page-size`, `.table-pager`, `.bulk-bar`, `.sort-btn`, `.row-select-cell`, `.print-grid-full`, `.gsearch-overlay`, `.gsearch-box`, `.gsearch-head`, `.gsearch-input`, `.gsearch-results`, `.gsearch-item`, `.gsearch-main`, `.gsearch-title`, `.gsearch-empty`, `.gsearch-hint`; tinh chỉnh màu canvas Sáng + `.ship-row-selected`/`tr.alloc-mine`/`.row-warn`/`.row-bad`.

## 4. Việc còn nên làm

- Khi FPT Gateway ổn định: chạy lại review độc lập bằng GLM-5.4 trên diff Phase 1.18.
- Test thật Firefox/Safari/Edge + screen reader trên máy có các trình duyệt đó (môi trường hiện tại chỉ có Chromium).
