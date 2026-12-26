# Đánh giá mức đủ quy trình forwarder & công cụ cần để hoàn chỉnh

Cập nhật: 26/12/2026. Cơ sở đánh giá: mã nguồn demo `redesigned/` (sau Phase 1.19), `redesigned/data.js`, `PHAN-TICH-WEBAPP.md`, `NEXT-STEPS.md`, `TRANG-THAI-BAN-GIAO.md`.

## 1. Kết luận ngắn

**Chưa đủ để vận hành thật; đủ để trình diễn / đào tạo / pre-sales / khảo sát yêu cầu.**

- **Bề mặt quy trình (UI, mô phỏng):** đã phủ khá rộng, ước lượng **~60–70%** các bước chính của một forwarder xuất nhập khẩu (booking → chứng từ → hải quan → vận chuyển → giao nhận → hoá đơn/công nợ → đối soát cước), nhưng mọi thứ là dữ liệu mẫu thao tác trên RAM/localStorage.
- **Năng lực vận hành thật:** gần như **chưa có** (0–10%): chưa có backend/DB, chưa có đăng nhập & phân quyền thật, chưa có OCR, chưa nối API/EDI hãng tàu, hải quan, kế toán, email/Zalo thật, chưa có audit log bất biến, chưa có đồng bộ nhiều người/máy.
- **Giá trị hiện có:** chuẩn hoá được ngôn ngữ nghiệp vụ, luồng màn hình, checklist chứng từ, mẫu báo giá/hoá đơn, cấu trúc dữ liệu lô hàng — có thể dùng làm đặc tả UI cho MVP thật.

## 2. Mức phủ theo từng bước quy trình forwarder

| Bước quy trình | Demo hiện có (mức mô phỏng) | Còn thiếu để dùng thật |
|---|---|---|
| 1. Kinh doanh / RFQ / Rate card / Báo giá | Tab Báo giá (dòng phí, VAT/char), báo giá từ mẫu rate card (`MODES`), in/Lưu PDF, duyệt báo giá qua yêu cầu duyệt | Biểu giá theo tuyến/hãng/khách/hiệu lực, phiên bản rate, phê duyệt theo hạn mức, chuyển báo giá thành booking, lịch sử giá |
| 2. Khách hàng / Booking | Hồ sơ lô, chọn hãng tàu, số booking, tàu/chuyến, cut-off SI/CFS, container dự kiến, trạng thái booking; CRUD khách/liên hệ | Đặt chỗ thật với hãng tàu/co-loader (API/EDI), xác nhận booking, chọn tuyến/chuyến từ schedule thật, kiểm tra capacity |
| 3. Chứng từ (Invoice, PL, B/L, C/O, giấy phép…) | Tab Tài liệu trong lô (upload/kéo-thả, xem trước, thay thế, xoá, checklist theo nhóm hàng, đối chiếu từ khoá tên tệp), hộp thư mẫu, soát chứng từ mô phỏng | Upload lưu S3/DB + versioning, OCR/bóc tách thật, đối chiếu số liệu (trọng lượng, HS, trị giá), sinh B/L/C.O/hợp đồng từ mẫu, chữ ký số, gửi bộ chứng từ cho đại lý/hải quan |
| 4. Hải quan | Tab Tờ khai (số tờ khai, loại, chi cục, trạng thái, ngày nộp/thông quan), cảnh báo thiếu giấy tôi cơ bản | Không có kết nối VNACCS/VCIS/ECUS (chỉ qua phần mềm được cấp phép hoặc đại lý hải quan); chưa có bảng mã HS, biểu thuế, luồng xanh/đỏ, truyền file hải quan, quản lý vận đơn/ECUS |
| 5. Vận tải / Container / Tracking / Cut-off | Phân bổ container & seal (ISO 6346), chuyến tàu, cut-off CFS/SI, tra cứu hành trình mẫu (5 chuyến), cảnh báo quá hạn, Debit Note audit mô phỏng | API tracking thật (AIS/hãng tàu/aggregator), cập nhật mốc từ email/EDI, cập nhật ETA/ATD, quản lý DEM/DET theo khoá thực, phí lưu bãi/lưu cont, phát hành D/O |
| 6. Kho / CFS / Trucking / POD | POD/Claims mô phỏng (rescan, claim), phân bổ container, không có lịch xe | WMS/CFS hoặc ít nhất bảng điều xe, chuyến xe, tài xế, lệnh giao nhận, POD điện tử có chữ ký/ảnh thật, đối chiếu số kiện |
| 7. Kế toán / Hoá đơn / Công nợ / Đối soát cước | Tab Hoá đơn & thanh toán (issue, payment, công nợ), Debit Note audit (3 mẫu), in/Lưu PDF, CSV | Kết nối MISA/Fast/Odoo/SAP, hoá đơn điện tử (VNPT/Viettel/MISA), phân bổ phí theo lô/khách, kiểm soát phải thu–phải trả thật, tỷ giá, bút toán |
| 8. Claims / Bảo hiểm | Danh sách claim mẫu, trạng thái, đóng claim (mô phỏng) | Quy trình bồi thường đầy đủ: hồ sơ, ảnh, biên bản giám định, tính toán, theo dõi với hãng tàu/bảo hiểm |
| 9. CSKH / Email / Zalo | Toast mô phỏng gửi email/Zalo, modal soạn thư, hộp thư mẫu, trung tâm thông báo | Gửi thật qua Gmail API/Microsoft Graph/SMTP, Zalo OA API/webhook, lưu luồng hội thoại, template email/Zalo, SLA & nhắc việc |
| 10. Quản trị / Người dùng / Báo cáo | Phân quyền mô phỏng (Quản trị/Nhân viên), audit log trên client, dashboard, xuất CSV/Excel, in báo cáo, tìm kiếm toàn cục, localStorage + IndexedDB tệp | Auth thật (SSO/MFA), RBAC theo vai trò + phạm vi dữ liệu, audit bất biến phía server, BI/báo cáo thật, backup/PITR, nhật ký truy cập, phân quyền theo bộ phận |

## 3. Điểm mạnh / rủi ro của demo hiện tại

**Mạnh**

- Nghiệp vụ được kể đúng tiếng nói forwarder: booking, chứng từ, cut-off, container, debit note, pod/claim, duyệt 2 cấp, phân quyền.
- Có nhiều “điểm chạm” thực tế: checklist chứng từ theo nhóm hàng, cảnh báo cut-off, kiểm cước theo kg/CBM, in chứng từ, xuất CSV/Excel.
- Nền tảng UI đã ổn: 8 màn, hash deep-link, global search, undo, dirty-guard, persistence localStorage + IndexedDB, Back/Forward, i18n nhãn chính, light/dark đạt AA.
- Kiểm thử tự động khá đầy đủ (E2E 52 kịch bản, smoke, accessibility, contrast, visual regression).

**Rủi ro/giới hạn cần nói thật**

- “AI”/Copilot/OCR/tracking/debit audit đều là rule/click-based + dữ liệu mẫu; không được trình bày là hệ thống thật.
- Dữ liệu lưu trên trình duyệt từng máy; không có đồng bộ đa người dùng, không có phân quyền server, mất máy là mất dữ liệu.
- Không có backend/DB nên không thể đáp ứng yêu cầu pháp lý/lưu trữ/đối soát thật.
- Chưa test Firefox/Safari/Edge thật và screen reader.
- Bảo mật: chưa có CSP, không có auth thật; dữ liệu nhạy cảm (giá cước, khách hàng) chỉ nằm trong file tĩnh.

## 4. Công cụ cần để hoàn chỉnh (đề xuất theo nhóm)

### 4.1. Bắt buộc cho MVP thật (1 luồng hẹp FCL export: Booking → Chứng từ → Tracking → Debit Note)

| Nhóm | Đề xuất | Phương án thay thế | Ghi chú |
|---|---|---|---|
| Backend | **FastAPI** (Python) hoặc **NestJS** (TypeScript) | Django REST, Go Fiber | Chọn theo kỹ năng team; OpenAPI + validation (Pydantic/Zod) |
| CSDL | **PostgreSQL** | MySQL/MariaDB | Bảng: shipment/job, customer, vendor, carrier, port, rate_card, charge, document, task, approval, audit_log, user/role |
| Tệp/chứng từ | **S3-compatible** (R2/MinIO/S3) | ổ đĩa server giai đoạn thử | Versioning, lưu PDF/ảnh, ký URL, mã hoá at-rest |
| Auth/RBAC | **Keycloak** hoặc **Supabase Auth** | Entra ID, Auth0, Ory | Vai trò: Sales, Ops, Docs, Customs, Accounting, Manager, Admin |
| Queue/background | **Redis + BullMQ** (nếu NestJS) hoặc **Celery + Redis** (nếu FastAPI) | quartz/Cloud Tasks | Gửi email, quét hộp thư, đồng bộ tracking, nhắc SLA |
| Frontend | **Next.js/React + TypeScript** + TanStack Query + shadcn/ui (hoặc giữ UI tĩnh gọi API nếu muốn nhanh) | Vue/Nuxt, SvelteKit | Nên tách frontend khỏi hotline demo tĩnh để lên production |
| OCR / bóc tách | **Google Document AI / Azure Document Intelligence / AWS Textract**; hoặc **PaddleOCR** self-host | Tesseract + rules | Bắt buộc human-in-the-loop, lưu confidence, không tự ghi sổ kế toán/hải quan |
| Workflow/duyệt | Rule engine nhẹ trong DB + hàng đợi; **Temporal** khi quy trình dài | n8n/Zapier (nội bộ), Camunda | SLA, nhắc việc, phân cấp duyệt, uỷ quyền |
| Email | **Gmail API / Microsoft Graph** (OAuth) hoặc SMTP; webhook hộp thư | IMAP | Lưu luồng email, gắn vào lô, tự tạo chứng từ từ đính kèm |

### 4.2. Tích hợp nghiệp vụ (làm dần theo hợp đồng/đối tác)

- **Tracking/AIS:** AISStream.io, Datalastic, VesselAPI, MarineTraffic, VesselFinder, FleetMon; aggregator: ShipsGo, Portcast, project44, Vizion, Terminal49. Backend proxy giữ API key, cache 5–15 phút, chuẩn hoá về schema tracking hiện có.
- **Hãng tàu/hãng bay:** API/EDI Maersk, CMA CGM, COSCO, Hapag-Lloyd, SITC, DHL… hoặc EDI qua INTTRA/CargoSmart; cần hợp đồng/approval.
- **Hải quan:** bắt buộc qua phần mềm khai báo VNACCS/ECUS được cấp phép hoặc đại lý hải quan (không có API công khai cho mọi DN); hệ thống chỉ lưu số tờ khai/trạng thái hoặc tích hợp qua đối tác.
- **Kế toán/ERP:** MISA, Fast, Odoo, SAP B1; đồng bộ công nợ, hoá đơn, bút toán; **hoá đơn điện tử** qua API MISA/Viettel/VNPT/BKAV.
- **Zalo:** Zalo Official Account API (cần xác thực OA), webhook nhận tin; gửi thông báo trạng thái lô.
- **Chữ ký số / ePOD:** ký số PDF (USB token/HSM hoặc dịch vụ ký số), upload ảnh POD có GPS/thời gian, chữ ký tay trên mobile.

### 4.3. Vận hành, bảo mật, chất lượng

- **Hạ tầng:** Docker, GitHub Actions CI/CD, môi trường staging/prod, reverse proxy Nginx/Traefik, HTTPS, secrets manager (Vault/SOPS/cloud KMS).
- **Giám sát:** Sentry (lỗi), Prometheus + Grafana + Loki (metrics/log), Uptime Kuma/kiểm tra uptime, cảnh báo qua Zalo/Email.
- **Kiểm thử:** pytest/Vitest (unit), Playwright/Cypress (E2E), k6 (tải), promptfoo/DeepEval (nếu có LLM).
- **Sao lưu:** backup 3-2-1 + PITR PostgreSQL; kiểm tra phục hồi định kỳ.
- **Bảo mật:** CSP/WAF/rate limit, mã hoá at-rest/in-transit, phân quyền theo bản ghi/owner, audit log bất biến (append-only/WORM), tuân thủ **Nghị định 13/2023/NĐ-CP** nếu lưu dữ liệu cá nhân (tài xế, liên hệ khách hàng).

### 4.4. Lớp AI (không thay thế người)

- Chỉ dùng AI cho: OCR/bóc tách chứng từ, gợi ý đối chiếu, tóm tắt email/Zalo, gợi ý phí; **không auto-approve** hải quan/kế toán/thanh toán.
- Đầu ra có schema (Pydantic/Zod), confidence, log lại prompt/phiên bản để kiểm toán; LLM có thể dùng API (OpenAI/Anthropic/Gemini/Azure) hoặc self-host vLLM/Ollama nếu cần bảo mật; RAG trên chứng từ/rate card dùng pgvector.
- Khuyến nghị: giữ “Copilot” hiện tại là UI mô phỏng; khi nối AI thật phải gắn nhãn nguồn, confidence và nút duyệt thủ công.

## 5. Lộ trình gợi ý

| Giai đoạn | Nội dung | Ước lượng |
|---|---|---|
| **P0 — hiện tại** | Demo UI tĩnh đầy đủ để trình diễn/đào tạo/đặc tả | Đã xong (Phase 1 → 1.19) |
| **P1 — MVP thật 1 luồng** | Backend + Postgres + S3 + Auth/RBAC + CRUD lô + upload/OCR cơ bản + duyệt + audit + 1 luồng FCL export; deploy Docker/CI | ~6–10 tuần cho team 2–3 người (1 backend, 1 frontend, 0.5 QA/DevOps) |
| **P2 — Tích hợp vận hành** | Email Gmail/Graph, tracking API/aggregator, Zalo OA, kế toán/hoá đơn điện tử, ePOD, báo cáo BI | ~4–8 tuần + thời gian xin hợp đồng/approval hãng tàu & đối tác |
| **P3 — Mở rộng** | Portal khách hàng, đa mảng (import/domestic/air/customs), multi-tenant, mobile/PWA, AI assist mở rộng | Theo hợp đồng/nhu cầu |

## 6. Việc nên làm ngay

1. Chốt **một luồng hẹp** làm MVP (đề xuất FCL export: Booking → Chứng từ → Tracking → Debit Note), chốt 1 khách hàng/đội vận hành dùng thử.
2. Dựng backend + Postgres + auth/RBAC + S3 + audit log; chuyển dữ liệu mẫu thành seed thật; viết OpenAPI.
3. Lấy tài khoản/approval cho: email (Gmail/Graph), tracking (1 aggregator hoặc AIS), OCR (1 nhà cung cấp), kế toán/hoá đơn điện tử (1 nhà cung cấp); hải quan đi qua đại lý/đối tác licensed.
4. Nếu muốn demo tiếp: giữ UI tĩnh này làm bản trình diễn; **không** dùng dữ liệu thật/khách thật trên bản demo.

*Muốn triển khai P1, mình có thể dựng khung backend FastAPI + Postgres + JWT/RBAC + CRUD lô + upload/OCR mock + audit log và nối dần UI hiện có — báo hướng nào làm trước.*
