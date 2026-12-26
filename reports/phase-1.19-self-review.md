# Phase 1.19 — Nền tảng frontend: History API, IndexedDB tệp, color-scheme (Team task-5)

Ngày: 26/12/2026. Người thực hiện: lead (DeepSeek V4.1 Flash — TokenRouter).

> **Phối hợp:** GLM-5.4 (FPT Gateway) tiếp tục trả HTTP 529 "Server overloaded" (hệ thống báo lỗi subagent `glm-reviewer` lúc 07:05 ngày 26/12; gateway chưa ổn định). Theo yêu cầu người dùng, lead tự làm cả phần rà soát lẫn triển khai. Khi FPT ổn định có thể chạy lại review độc lập trên diff.

## 1. Phạm vi (phần nền tảng frontend còn thiếu từ Phase 1.17/1.18)

1. **History API đầy đủ:** điều hướng người dùng (đổi view sidebar, chọn lô, chọn tab hồ sơ, đổi mảng vận hành, kết quả tìm kiếm toàn cục) dùng `history.pushState`; `popstate` + `hashchange` → `handleHistoryNavigation()` áp hash và render lại đúng view/lô/tab/bộ lọc; `lastAppliedHash` chống xử lý kép.
2. **IndexedDB lưu tệp upload:** DB `logiai-files-v1`, store `files` (`keyPath: "key"`); tệp màn Chứng từ (`g:<docId>`) và tài liệu lô (`s:<shipId>:<docId>`) được ghi khi bật tự lưu; khôi phục sau F5; đồng bộ khi thêm/thay thế/xoá/hoàn tác/reset/tắt tự lưu; Cài đặt có số tệp đã lưu + nút "Xoá tệp đã lưu trên máy".
3. **Native controls:** `color-scheme: light` / `dark` theo `html[data-theme]`.

## 2. Mười rủi ro / edge case đã rà soát

1. **pushState gây nhiễu lịch sử:** chỉ đánh dấu `historyIntent = "push"` cho hành động điều hướng rõ ràng; gõ tìm kiếm/lọc/paginate vẫn `replaceState` để không nhồi lịch sử; `renderView` tự reset cờ về `"replace"`.
2. **popstate + hashchange cùng bắn:** `lastAppliedHash` chặn xử lý lặp; sau khi `renderView`/`syncHashToLocation` luôn cập nhật `lastAppliedHash`.
3. **Back khi form đang sửa (dirty-guard):** `handleHistoryNavigation` phát hiện `isFormDirty()` → `pushState` trả URL về hash hiện tại (để URL khớp trạng thái màn hình), mở hộp thoại xác nhận; "Ở lại" giữ nguyên hash + giá trị form; "Rời đi không lưu" `replaceState` về hash đích rồi áp trạng thái + render.
4. **Hash lạ/rỗng:** nếu `applyHashStateFromLocation()` không áp được, `renderView()` sẽ tự `replaceState` về hash hợp lệ hiện tại.
5. **IndexedDB có thể bị chặn (private mode/file:// cũ):** mọi hàm IDB `.catch()` → trả `false`/`0`; app vẫn chạy RAM bình thường, không lỗi console.
6. **Tệp không serialize được vào localStorage:** chỉ lưu snapshot metadata trong localStorage (tùy trạng thái); blob/File nằm trong IDB; tránh ghi File vào JSON.
7. **Trùng ID sau khôi phục:** khôi phục tệp toàn cục cập nhật `state.nextUploadId` theo `doc-<n>` lớn nhất; tài liệu lô dùng `state.nextShipDocId` đã có trong snapshot.
8. **Ghi đè/ đồng bộ sai phạm vi:** mỗi lần sync dùng `idbReplaceScope(prefix, records)` — xoá đúng prefix rồi ghi lại bản ghi hiện tại, tránh tệp "mồ côi" sau xoá/thay thế; tắt tự lưu → `clearAllIdbFiles()`.
9. **Tệp email mô phỏng (không có blob):** vẫn lưu metadata + `mailRef` để khôi phục trạng thái "đã lấy tệp" của hộp thư; xem trước báo metadata như cũ.
10. **Khôi phục bất đồng bộ sau render:** `restoreFilesFromIdb()` chạy sau `renderView()` trong `init`; nếu đang ở màn Chứng từ/Lô hàng thì `renderView()` lại (sau khi `clearFormBaseline`), nếu ở màn khác thì dữ liệu đã nằm trong state cho lần điều hướng kế tiếp.

## 3. Mười lăm test case

1. Sidebar: Docs → Contacts → `history.back()` → quay lại Docs (hash + nav active); `history.forward()` → Contacts.
2. Trong Lô hàng: chọn SHP-261204 → tab Báo giá (hash `#/shipments/SHP-261204/quote`); Back → hash về `#/shipments/SHP-261204`, tab Tổng quan active; Forward → tab Báo giá active lại.
3. Sửa `#qtNote` (dirty) rồi `history.back()` → modal "Có thay đổi chưa lưu"; "Ở lại" → hash vẫn `/quote`, giá trị sửa còn nguyên; modal đóng.
4. Sau khi "Ở lại", bấm tab khác → vẫn hỏi xác nhận; "Rời đi không lưu" → chuyển tab, hash có `/history` (push).
5. Bật tự lưu trong Cài đặt → nhãn `#idbFileCount` hiển thị số tệp (0 khi mới bật).
6. Tải 1 tệp txt ở màn Chứng từ → `#uploadedDocsList` có 1 dòng; IndexedDB store đếm được ≥ 1 bản ghi.
7. Tải 1 tệp txt vào tab Tài liệu của lô SHP-261201 → `#shipDocList` có 1 dòng; IDB có thêm bản ghi `s:SHP-261201:...`.
8. F5 tại `#/shipments/SHP-261201/docs` → tài liệu lô được khôi phục từ IndexedDB, đúng tên; xem trước đọc được nội dung text từ Blob.
9. Đi tới màn Chứng từ sau reload → tệp toàn cục được khôi phục đúng tên; tải thêm tệp không trùng ID.
10. Cài đặt hiển thị "Tệp đã lưu trên máy (IndexedDB): N" khớp số tệp; nút "Xoá tệp đã lưu trên máy" → count về 0, IDB store rỗng, tệp RAM hiện tại không mất.
11. Tắt tự lưu → localStorage snapshot bị xoá, IDB bị xoá; F5 không khôi phục tệp.
12. Tải tệp khi tắt tự lưu → IDB không có bản ghi mới; app chạy bình thường.
13. Xoá tệp/tài liệu rồi Hoàn tác → bản ghi IDB được đồng bộ lại (có tệp trở lại sau reload).
14. Thay thế tài liệu lô (v2) → bản ghi IDB cập nhật tên/blob mới, reload vẫn ra bản v2.
15. `color-scheme` đổi theo theme Sáng/Tối (`html[data-theme]`), không lỗi console, không tràn ngang desktop/mobile.

**Kết quả kiểm thử:** `node --check` PASS; `smoke-test.cjs` PASS; `e2e-test.cjs` **52/52 PASS** (thêm 2 kịch bản Phase 1.19); `glass-audit` 11/11 cả 2 theme; `visual-qa` 2 theme `issues: none`; `contrast-audit` Sáng 0 dưới AA, Tối 0 dưới AA. Môi trường chỉ có Chromium/Google Chrome — chưa test Firefox/Safari/Edge.

## 4. Thiết kế/selector mới

- State/module: `historyIntent`, `lastAppliedHash`; hàm `syncHashToLocation()` (push/replace theo cờ), `handleHistoryNavigation()`.
- IDB: `IDB_NAME = "logiai-files-v1"`, `IDB_STORE = "files"`; `openFileDb`, `idbReplaceScope`, `clearAllIdbFiles`, `countIdbFiles`, `syncGlobalFilesToIdb`, `syncShipFilesToIdb`, `syncAllFilesToIdb`, `restoreFilesFromIdb`.
- UI Cài đặt: `#idbFileCount`, `#btnClearIdbFiles`.
- CSS: `html[data-theme="light"] { color-scheme: light; }`, `html[data-theme="dark"] { color-scheme: dark; }`.
- IDB record: `{ key, scope: "global"|"ship", shipmentId?, meta, blob }`.

## 5. Giới hạn còn lại

- Chưa lưu trạng thái claim/vision vào IndexedDB; chưa đồng bộ nhiều máy qua backend (cần Phase 2).
- Chưa test được Firefox/Safari/Edge thật (môi trường chỉ có Chromium/Google Chrome).
- `history.back/forward` trên các bản ghi vừa `pushState` sau khi bị dirty-guard chặn có thể tạo bản ghi trùng hash (không ảnh hưởng chức năng).
