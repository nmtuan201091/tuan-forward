# Phase 1.16 — Rà soát rủi ro, test case & thiết kế (báo cáo Team task-1)

Ngày: 25/12/2026. Người thực hiện: lead (DeepSeek V4.1 Flash — TokenRouter).

> **Ghi chú phối hợp:** teammate `glm-reviewer` (FPT Gateway / GLM-5.4) đã nhận task-1 nhưng không chạy được vì gateway FPT liên tục trả HTTP 529 "Server overloaded" (đã thử 3 lần, kể cả gọi trực tiếp curl). Theo quy tắc phối hợp, lead tiếp quản task-1, tự rà soát diff + chạy toàn bộ kiểm thử và ghi báo cáo này thay cho báo cáo độc lập của GLM-5.4. Khi FPT hết quá tải có thể chạy lại vòng review độc lập trên diff.

## 1. Mười rủi ro / edge case chính đã rà soát

1. **Vỡ selector/ID & test E2E hiện có:** thêm tab `docs` vào `SHIP_TABS` và thanh tab; không đổi ID cũ; E2E cũ phải xử lý thêm bước xác nhận khi xoá (container/lô/liên hệ/dòng phí) và xác nhận rate card → đã cập nhật test.
2. **Dirty-guard chặn nhầm luồng test/luồng hợp lệ:** baseline chỉ chụp DOM form hiện tại; chỉ chặn khi giá trị thực sự khác; form modal có bar “Ở lại / Rời đi không lưu” thay vì mở modal thứ hai (tránh mất form); `closeModal()` chỉ xoá baseline khi node nằm trong `#modalBody`.
3. **Toast “Hoàn tác” chọn nhầm thao tác cũ:** nhiều toast undo tồn tại đồng thời (8 giây); test phải bấm nút của toast mới nhất; `restoreRecycleEntry` kiểm tra trùng ID trước khi khôi phục để tránh nhân đôi bản ghi.
4. **Upload File không serialize được vào localStorage/JSON:** metadata lô (`documents`) nằm trong `coreShipments` (snapshot), còn `File`/blob URL nằm ở `Map` RAM `shipDocRuntime` theo `doc.id`; khôi phục backup chỉ giữ metadata, xem trước ảnh/PDF sẽ báo không có tệp.
5. **Xoá mềm làm lệch bộ lọc/đếm/tính toán:** dùng `recycleBin` (bản ghi bị gỡ khỏi mảng đang dùng, lưu bản sao sâu) thay vì `deletedAt` rải rác — không phải sửa mọi bộ lọc/đếm; restore chèn lại đúng index và tính lại `paidAmount` cho thanh toán.
6. **Liên kết booking ↔ phân bổ lệch dữ liệu:** booking dùng loại hiển thị (`40'HC`), phân bổ dùng `isoType`; so khớp theo tổng số lượng từng loại, hiển thị Lệch/Chưa phân bổ thay vì tự sửa.
7. **Cut-off lệch bối cảnh ops:** `computeCutOffRows` lọc theo `getOps()`; panel liên kết cần xem cut-off của lô bất kể màn hiện tại → tách `computeCutOffRow(entry, clock)` dùng chung.
8. **Validate chéo quá chặt làm gãy dữ liệu mẫu:** kiểm tra định dạng/so sánh ngày chỉ khi trường có giá trị; không bắt buộc `clearedAt`/`issuedAt` (tránh phá luồng seed/E2E cũ); chống trùng số chứng từ bỏ qua chính lô đang sửa, so khớp không phân biệt hoa thường.
9. **Thanh toán vượt còn phải thu vs “Thu đủ”:** `btnPayFull` truyền đúng `remaining` nên vẫn hợp lệ; nhập tay vượt `remaining` bị chặn (kể cả khi hoá đơn chưa có giá trị → remaining 0).
10. **Xung đột trạng thái giữa các card:** panel liên kết chỉ đọc, không sửa dữ liệu màn Chứng từ; nút “Mở ...” đổi `currentOpsId`/`allocationShipmentId` có chủ đích và đồng bộ lại `#opsSelect` + topbar; xoá tài liệu thay thế có revoke blob URL cũ.

## 2. Mười lăm test case (mô tả hành vi mong đợi)

1. Tab Tài liệu xuất hiện trong hồ sơ lô; bấm vào hiển thị dropzone, checklist, liên kết; không lỗi console.
2. Upload 2 tệp hợp lệ (tên chứa “invoice”, “packing”): danh sách có 2 dòng; checklist tự tick invoice/packing (disabled) và báo khớp; badge “Thiếu x/y” giảm.
3. Tệp sai đuôi bị bỏ qua và có toast cảnh báo; tệp > 10 MB bị bỏ qua.
4. Tick tay giấy tờ còn thiếu (C.O): trạng thái chuyển “Đã đánh dấu”, không bị ghi đè khi upload thêm tệp.
5. Nút “Đối chiếu tài liệu”: ghi `lastDocCheckAt`, toast tóm tắt thiếu/đủ, thêm dòng lịch sử “Đối chiếu tài liệu lô”.
6. Xem trước tệp txt: modal hiện nội dung; tệp ảnh/PDF hiện iframe/ảnh; tệp từ backup không có file hiện metadata.
7. Thay thế tệp: giữ nguyên `id`, tên đổi, xuất hiện “v2 (thay cho tên cũ)”, lịch sử ghi “Thay thế tài liệu”.
8. Xoá tài liệu: hỏi xác nhận; sau xác nhận biến mất; toast có nút “Hoàn tác”; bấm Hoàn tác → tài liệu trở lại đúng vị trí.
9. Xoá lô/liên hệ/container/dòng phí/công việc/thanh toán: đều hỏi xác nhận; xoá xong trừ đúng bộ đếm; hoàn tác khôi phục đúng bản ghi (thanh toán tính lại công nợ).
10. Panel liên kết SHP-261201: báo “Khớp booking ↔ phân bổ” (2×40'HC ↔ 2 container), hiện cut-off CFS/SI, compliance thiếu/đủ, tracking “Maersk Stralsund 461S”.
11. Nút liên kết: “Mở phân bổ container” → view Chứng từ, `#allocShipmentSelect` = lô hiện tại; “Mở cảnh báo cut-off”/“Mở soát giấy tờ”/“Tra cứu hành trình” tới đúng card; tra cứu tự ra kết quả tàu/chuyến.
12. Dirty-guard chuyển tab: sửa `#qtNote` rồi bấm tab Booking → modal “Có thay đổi chưa lưu”; “Ở lại” giữ nguyên tab & giá trị; “Rời đi không lưu” mới chuyển tab và mất thay đổi.
13. Dirty-guard modal: sửa form thêm lô rồi bấm Huỷ → bar “Bạn còn thay đổi chưa lưu”; “Ở lại” đóng bar, modal còn mở; “Rời đi không lưu” mới đóng.
14. Validate chéo: ETA < ETD (lô/booking) bị chặn; ngày thông quan < ngày nộp bị chặn; hạn thanh toán < ngày phát hành bị chặn; CFS > SI cut-off bị chặn; thanh toán > còn phải thu bị chặn; giá trị hoá đơn < đã thu bị chặn; trùng số booking/tờ khai/hoá đơn/báo giá giữa 2 lô bị chặn kèm tên lô trùng.
15. “Điền từ rate card”: bấm nút mở hộp thoại xác nhận nêu số dòng bị thay + tổng tiền; Huỷ → báo giá giữ nguyên; Xác nhận → tổng đổi 237.500.000 → 225.500.000, ghi lịch sử.

**Kết quả kiểm thử:** `node --check` PASS; `smoke-test.cjs` PASS; `e2e-test.cjs` **46/46 PASS**; `glass-audit.cjs` 11/11 cả 2 theme; `visual-qa.cjs` 2 theme `issues: none`; `contrast-audit.cjs` Sáng 38/1.543 dưới AA (0 dưới 3:1), Tối 0 dưới AA.

## 3. Thiết kế state/schema đã dùng (hoà hợp snapshot hiện có)

- `state.recycleBin: [{ id, type, label, data, deletedAt, deletedBy, index, queueRow?, queueIndex?, allocId?, shipmentId? }]`, `state.nextBinId` — lưu trong `snapshotAppState`/`applyAppSnapshot`; tối đa 30 mục.
- `state.nextShipDocId` — cấp id `sdoc-<n>`; nằm trong snapshot.
- Trong từng lô `coreShipments[i]`: `documents: [{ id, name, ext, kind, sizeLabel, bytes, addedAt, addedBy, version, replacedFrom?, textSnippet }]`, `docChecklist: { manual: [docKey] }`, `docProfileId: "auto" | profileId`, `lastDocCheckAt` — tự động nằm trong snapshot vì `coreShipments` được clone toàn bộ.
- RAM-only: `shipDocRuntime = Map(docId -> { file, url })`, `formBaseline = { node, values } | null`, `state.pendingReplaceShipDocId`.
- `SHIP_TABS` thêm `docs` để hash routing/persist tab hoạt động với tab mới.
- Không thêm key mới vào `DATA`; không thay đổi schema seed; tương thích backup JSON cũ (thiếu `recycleBin` → mảng rỗng).

## 4. Việc còn nên làm khi có GLM-5.4 / backend

- Chạy lại vòng review độc lập bằng GLM-5.4 khi FPT Gateway ổn định (đối chiếu diff `redesigned/app.js` phần `Phase 1.16`).
- Cân nhắc lưu tệp bằng IndexedDB, thêm OCR/taxonomy tài liệu thật, đồng bộ hai chiều liên kết lô ↔ chứng từ/phân bổ khi có backend.
