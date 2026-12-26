#!/usr/bin/env node
/**
 * E2E kiểm tra frontend + backend thật (chạy tay khi dev):
 *   1) backend: cd backend && DATABASE_URL=sqlite:///./e2e_logiai.db AUTH_MODE=dev .venv/bin/python -m uvicorn app.main:app --port 8000
 *   2) frontend: cd frontend && VITE_USE_MOCK=false VITE_API_BASE_URL=/api npx vite --port 5137
 *   3) node scripts/e2e-check.cjs   (đổi URL bằng biến BASE_URL)
 * Yêu cầu backend dùng DB mới (seed sạch) để số liệu khớp.
 */
const path = require("path");
const fs = require("fs");
const { launch, evaluate, navigate, setViewport, sleep } = require(path.join(__dirname, "..", "..", "scripts", "cdp-utils.cjs"));

const BASE = process.env.BASE_URL || "http://127.0.0.1:5173";
const API = process.env.API_URL || "http://127.0.0.1:8000";
const outDir = path.join(__dirname, "..", "screenshots");

let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (ok || !detail ? "" : " — " + detail));
};

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const session = await launch({ width: 1440, height: 1000 });
  const { cdp } = session;
  const errs = [];
  cdp.on((m, p) => {
    if (m === "Runtime.exceptionThrown") errs.push(p.exceptionDetails.exception && p.exceptionDetails.exception.description);
    if (m === "Runtime.consoleAPICalled" && p.type === "error") errs.push(p.args.map((a) => a.value || a.description || "").join(" "));
  });

  const waitFor = async (expr, label, timeout = 9000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const v = await evaluate(cdp, expr);
      if (v) return v;
      await sleep(120);
    }
    throw new Error("timeout: " + label);
  };
  const click = (sel) => evaluate(cdp, `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('missing ${sel}'); el.click(); return true; })()`);
  const clickText = (scope, text) => evaluate(cdp, `(() => {
    const nodes = Array.from(document.querySelectorAll(${JSON.stringify(scope)}));
    const el = nodes.find((n) => (n.innerText || '').trim().includes(${JSON.stringify(text)}) && !n.disabled);
    if (!el) throw new Error('missing text: ${text}');
    el.click();
    return true;
  })()`);
  const setVal = (sel, value) => evaluate(cdp, `(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) throw new Error('missing ${sel}');
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    if (!(el instanceof HTMLSelectElement)) el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  const apiJson = (p, opts = {}) =>
    evaluate(cdp, `fetch(${JSON.stringify(API + p)}, { headers: { Authorization: 'Bearer dev-admin', 'Content-Type': 'application/json' }, ...${JSON.stringify(opts)} }).then(async (r) => ({ status: r.status, body: r.status === 204 ? null : await r.json().catch(() => null) }))`);
  const shot = async (name) => {
    const r = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(path.join(outDir, name + ".png"), Buffer.from(r.data, "base64"));
  };
  const go = async (view) => {
    await click(`.nav-item[href="/${view}"]`);
    await sleep(450);
  };

  await setViewport(cdp, 1440, 1000, false);
  await navigate(cdp, BASE + "/");
  await waitFor(`document.querySelector('.page-title') && document.querySelectorAll('#cutoffTimeline .ot-row').length === 3`, "dashboard from API");
  check("dashboard loads from real backend", true);

  /* ---------------- Shipments ---------------- */
  await go("shipments");
  await waitFor(`document.querySelectorAll('.vt-row').length > 0`, "shipments table");
  const shipInfo = await evaluate(cdp, `({
    rows: document.querySelectorAll('.vt-row').length,
    total: document.querySelector('.vt-body')?.style.height,
    note: document.querySelector('.toolbar-note')?.textContent,
    footer: document.querySelector('.vt-footer .toolbar-note')?.textContent,
    nav: location.pathname
  })`);
  check("shipments: virtualized table renders", shipInfo.rows > 0 && shipInfo.rows < 20, JSON.stringify(shipInfo));
  check("shipments: server pagination 30/36 lô export (infinite query)", (shipInfo.note || "").includes("Tổng 36 lô") && (shipInfo.note || "").includes("trang 1/2") && (shipInfo.footer || "").includes("Hiển thị 30/36"), shipInfo.note + " | " + shipInfo.footer);
  await shot("shipments-light");

  // Tải trang 2 qua infinite query (nút Tải thêm; cuộn gần cuối cũng tự gọi fetchNextPage)
  await clickText(".vt-footer button", "Tải thêm");
  await waitFor(`(() => { const f = document.querySelector('.vt-footer .toolbar-note')?.textContent || ''; return f.includes('Hiển thị 36/36') && f.includes('trang 2/2'); })()`, "load more page 2");
  const afterMore = await evaluate(cdp, `({ footer: document.querySelector('.vt-footer')?.innerText, note: document.querySelector('.toolbar-note')?.textContent })`);
  check("shipments: fetchNextPage loads page 2 (36/36, trang 2/2)", (afterMore.footer || "").includes("Đã tải hết 36 lô"), afterMore.footer);

  // Tìm kiếm phía server (debounce 250ms)
  await setVal(".toolbar-search", "VinaTech");
  await waitFor(`(() => { const n = document.querySelector('.toolbar-note')?.textContent || ''; return /Tổng \\d+ lô/.test(n) && !n.includes('Tổng 36 lô'); })()`, "server search filter");
  const searchInfo = await evaluate(cdp, `({ note: document.querySelector('.toolbar-note')?.textContent, rows: Array.from(document.querySelectorAll('.vt-row')).map(r => r.innerText) })`);
  check("shipments: server search q=VinaTech filters rows", searchInfo.rows.length > 0 && searchInfo.rows.every((t) => t.includes("VinaTech")) && !(searchInfo.note || "").includes("Tổng 36 lô"), JSON.stringify({ note: searchInfo.note, rows: searchInfo.rows.length }));
  await setVal(".toolbar-search", "");
  await waitFor(`(() => { const n = document.querySelector('.toolbar-note')?.textContent || ''; return n.includes('Tổng 36 lô'); })()`, "clear search");

  // Create — first test validation (empty form)
  await clickText("button", "+ Thêm lô hàng");
  await waitFor(`!!document.querySelector('#shipmentForm')`, "shipment modal");
  await click('button[form="shipmentForm"]');
  await waitFor(`!!document.querySelector('.field-error')`, "schema validation errors");
  const formErr = await evaluate(cdp, `Array.from(document.querySelectorAll('.field-error')).map(e => e.textContent).join(' | ')`);
  check("shipments: Zod validation shows Vietnamese errors", formErr.includes("Nhập tên khách hàng") && formErr.includes("dd/mm/yyyy"), formErr);

  const testCustomer = "Công ty E2E Kiểm thử";
  await setVal("#sf-customer", testCustomer);
  await setVal("#sf-route", "Hải Phòng → Los Angeles");
  await setVal("#sf-mode", "FCL 1×40'HC");
  await setVal("#sf-etd", "20/12/2026");
  await setVal("#sf-eta", "20/01/2027");
  await setVal("#sf-owner", "Nguyễn Thu Hà");
  await setVal("#sf-cargo", "Hàng kiểm thử");
  await setVal("#sf-cartons", "12");
  await setVal("#sf-kg", "1200");
  await setVal("#sf-cbm", "12.5");
  await setVal("#sf-note", "Tạo bởi e2e-check");
  await click('button[form="shipmentForm"]');
  const createMsg = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã tạo lô') ? b.textContent : null; })()`, "create shipment banner");
  const newId = (createMsg.match(/SHP-26\d{4}/) || [""])[0];
  check("shipments: create mutation via POST /shipments", !!newId, createMsg);
  const createdApi = await apiJson(`/shipments/${newId}`);
  check("shipments: created row persisted in backend", createdApi.status === 200 && createdApi.body.customer === testCustomer, JSON.stringify(createdApi));

  // Edit
  await waitFor(`!!document.querySelector('.vt-row') && document.querySelector('.vt-row').innerText.includes(${JSON.stringify(newId)})`, "new row visible");
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.vt-row')).find(r => r.innerText.includes(${JSON.stringify(newId)})); row.querySelector('.row-actions .btn').click(); return true; })()`);
  await waitFor(`!!document.querySelector('#shipmentForm')`, "edit shipment modal");
  await setVal("#sf-customer", testCustomer + " đã sửa");
  await setVal("#sf-stage", "docs");
  await click('button[form="shipmentForm"]');
  const editMsg = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã cập nhật lô') ? b.textContent : null; })()`, "edit banner");
  check("shipments: update mutation via PATCH /shipments/:id", editMsg.includes(newId), editMsg);
  const editedApi = await apiJson(`/shipments/${newId}`);
  check("shipments: edited fields persisted (stage docs)", editedApi.body.stage === "docs" && editedApi.body.customer.endsWith("đã sửa"), JSON.stringify({ stage: editedApi.body.stage, customer: editedApi.body.customer }));

  /* ---------------- Shipment detail tabs (#4) ---------------- */
  // Mở hồ sơ SHP-261201 (seed) để kiểm tra các tab dữ liệu mẫu
  await setVal(".toolbar-search", "SHP-261201");
  await waitFor(`(() => { const r = document.querySelector('.vt-row'); return r && r.innerText.includes('SHP-261201'); })()`, "search SHP-261201");
  await evaluate(cdp, `(() => { document.querySelector('.vt-row').click(); return true; })()`);
  await waitFor(`!!document.querySelector('#shipDetailCard .tabs') && (document.querySelector('#shipDetailTitle')?.innerText || '').includes('SHP-261201')`, "detail panel tabs");
  check("detail: tabs render (8 tabs)", (await evaluate(cdp, `document.querySelectorAll('#shipDetailCard .tab-btn').length`)) === 8);

  await clickText("#shipDetailCard .tab-btn", "Báo giá");
  await waitFor(`document.querySelectorAll('#shipDetailCard table tbody tr').length === 4`, "quote items");
  check("detail: quote tab shows 4 quote items", true);

  await clickText("#shipDetailCard .tab-btn", "Hải quan");
  await waitFor(`(document.querySelector('#shipDetailCard')?.innerText || '').includes('306123456789')`, "customs tab");
  check("detail: customs tab shows declaration no", true);

  await clickText("#shipDetailCard .tab-btn", "Công việc & Duyệt");
  await waitFor(`document.querySelectorAll('#shipDetailCard .task-row').length === 3 && document.querySelectorAll('#shipDetailCard .approval-row').length === 2`, "tasks & approvals tab");
  const pendingApproval = await evaluate(cdp, `({ approveBtns: Array.from(document.querySelectorAll('#shipDetailCard .approval-row .btn-primary')).length })`);
  check("detail: tasks (3) + approvals (2) render", pendingApproval.approveBtns >= 1, JSON.stringify(pendingApproval));

  // Admin duyệt yêu cầu đang chờ
  await click("#shipDetailCard .approval-row .btn-primary");
  await waitFor(`(document.querySelector('#shipDetailCard .banner-success')?.textContent || '').includes('Đã duyệt yêu cầu')`, "approve banner");
  check("detail: approval approved by admin", (await evaluate(cdp, `document.querySelector('#shipDetailCard')?.innerText || ''`)).includes("Đã duyệt"), "no approved badge");

  // Thêm task → tick → xoá
  await setVal('#shipDetailCard input[aria-label="Tiêu đề công việc"]', "Việc E2E");
  await setVal('#shipDetailCard input[aria-label="Người làm công việc"]', "Nguyễn Thu Hà");
  await setVal('#shipDetailCard input[aria-label="Hạn công việc"]', "22/12/2026");
  await clickText("#shipDetailCard button", "Thêm công việc");
  await waitFor(`(() => { const b = document.querySelector('#shipDetailCard .banner-success'); return b && b.textContent.includes('Đã thêm công việc'); })()`, "task added");
  await waitFor(`Array.from(document.querySelectorAll('#shipDetailCard .task-row')).some(r => r.innerText.includes('Việc E2E'))`, "task row visible");
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .task-row')).find(r => r.innerText.includes('Việc E2E')); row.querySelector('input[type="checkbox"]').click(); return true; })()`);
  await waitFor(`(document.querySelector('#shipDetailCard .banner-success')?.textContent || '').includes('Đã hoàn thành công việc')`, "task toggled");
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .task-row')).find(r => r.innerText.includes('Việc E2E')); row.querySelector('.btn-soft-danger').click(); return true; })()`);
  await waitFor(`(document.querySelector('#shipDetailCard .banner-success')?.textContent || '').includes('Đã xoá công việc')`, "task deleted");
  await waitFor(`!Array.from(document.querySelectorAll('#shipDetailCard .task-row')).some(r => r.innerText.includes('Việc E2E'))`, "task gone");
  check("detail: task add/toggle/delete mutations", true);

  // Tạo yêu cầu duyệt → staff thu hồi (không thấy nút Duyệt)
  await setVal('#shipDetailCard input[aria-label="Tiêu đề yêu cầu duyệt"]', "Duyệt E2E");
  await clickText("#shipDetailCard button", "Gửi yêu cầu duyệt");
  await waitFor(`(() => { const b = document.querySelector('#shipDetailCard .banner-success'); return b && b.textContent.includes('Đã gửi yêu cầu duyệt'); })()`, "approval requested");
  await waitFor(`Array.from(document.querySelectorAll('#shipDetailCard .approval-row')).some(r => r.innerText.includes('Duyệt E2E') && r.innerText.includes('Chờ duyệt'))`, "approval row visible");
  await setVal(".auth-box select", "staff");
  await sleep(300);
  const staffAp = await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .approval-row')).find(r => r.innerText.includes('Duyệt E2E')); return { approve: !!row.querySelector('.btn-primary'), withdraw: !!row.querySelector('.btn-outline'), hiddenNote: row.innerText.includes('Chỉ Quản trị') }; })()`);
  check("detail: staff cannot approve (no Duyệt button, only Thu hồi)", !staffAp.approve && staffAp.withdraw && staffAp.hiddenNote, JSON.stringify(staffAp));
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .approval-row')).find(r => r.innerText.includes('Duyệt E2E')); row.querySelector('.btn-outline').click(); return true; })()`);
  await waitFor(`(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .approval-row')).find(r => r.innerText.includes('Duyệt E2E')); return row && row.innerText.includes('Đã thu hồi'); })()`, "approval withdrawn");
  check("detail: approval withdrawn by staff", true);
  await setVal(".auth-box select", "admin");
  await sleep(300);

  // Ghi thanh toán
  await clickText("#shipDetailCard .tab-btn", "Hoá đơn & thanh toán");
  await waitFor(`!!document.querySelector('#shipDetailCard input[aria-label="Số tiền thanh toán"]')`, "invoice tab");
  await setVal('#shipDetailCard input[aria-label="Số tiền thanh toán"]', "5000000");
  await setVal('#shipDetailCard input[aria-label="Tham chiếu thanh toán"]', "FT-E2E-001");
  await clickText("#shipDetailCard button", "Ghi nhận thanh toán");
  await waitFor(`(document.querySelector('#shipDetailCard .banner-success')?.textContent || '').includes('Đã ghi nhận thanh toán')`, "payment banner");
  await waitFor(`(document.querySelector('#shipDetailCard')?.innerText || '').includes('FT-E2E-001')`, "payment row visible");
  const seedApi = await apiJson(`/shipments/SHP-261201`);
  check("detail: payment recorded (paidAmount +5,000,000)", seedApi.body.paidAmount === 5000000 && seedApi.body.payments.some((p) => p.ref === "FT-E2E-001"), JSON.stringify({ paidAmount: seedApi.body.paidAmount, payments: seedApi.body.payments.length }));

  // Tài liệu: upload multipart → download kèm Bearer → xoá
  await clickText("#shipDetailCard .tab-btn", "Tài liệu");
  await waitFor(`!!document.querySelector('#shipDetailCard input[type="file"]')`, "documents tab");
  const uploadPath = path.join(outDir, "_e2e_upload.pdf");
  fs.writeFileSync(uploadPath, "%PDF-1.4\nE2E upload SHP-261201\n");
  const domDoc = await cdp.send("DOM.getDocument", { depth: -1 });
  const fileInput = await cdp.send("DOM.querySelector", { nodeId: domDoc.root.nodeId, selector: '#shipDetailCard input[type="file"]' });
  await cdp.send("DOM.setFileInputFiles", { files: [uploadPath], nodeId: fileInput.nodeId });
  await waitFor(`(document.querySelector('#shipDetailCard .doc-upload')?.innerText || '').includes('_e2e_upload.pdf')`, "file selected");
  await clickText("#shipDetailCard button", "Tải lên tài liệu");
  await waitFor(`(document.querySelector('#shipDetailCard .banner-success')?.textContent || '').includes('Đã tải lên tài liệu')`, "upload banner");
  await waitFor(`Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).some(r => r.innerText.includes('_e2e_upload.pdf'))`, "doc row visible");
  const docApi = await apiJson(`/shipments/SHP-261201`);
  const upDoc = (docApi.body.documents || []).find((d) => d.name === "_e2e_upload.pdf");
  check("detail: document uploaded (multipart) with metadata", !!upDoc && upDoc.kind === "pdf" && upDoc.size > 0, JSON.stringify({ upDoc: upDoc && { name: upDoc.name, kind: upDoc.kind, size: upDoc.size } }));
  const dlCheck = await evaluate(cdp, `(async () => { const r = await fetch(${JSON.stringify(API)} + ${JSON.stringify(upDoc ? upDoc.downloadUrl : "/shipments/x")}, { headers: { Authorization: "Bearer dev-admin" } }); const txt = await r.text(); return { status: r.status, hasContent: txt.includes("E2E upload SHP-261201"), disposition: r.headers.get("content-disposition") }; })()`);
  check("detail: document download returns bytes with attachment header", dlCheck.status === 200 && dlCheck.hasContent && (dlCheck.disposition || "").includes("attachment"), JSON.stringify(dlCheck));
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).find(r => r.innerText.includes('_e2e_upload.pdf')); row.querySelector('.btn-soft-danger').click(); return true; })()`);
  await waitFor(`(document.querySelector('#shipDetailCard .banner-success')?.textContent || '').includes('Đã xoá tài liệu')`, "doc delete banner");
  await waitFor(`!Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).some(r => r.innerText.includes('_e2e_upload.pdf'))`, "doc gone");
  fs.unlinkSync(uploadPath);
  check("detail: document deleted", true);

  // Lịch sử
  await clickText("#shipDetailCard .tab-btn", "Lịch sử");
  await waitFor(`document.querySelectorAll('#shipDetailCard .history-row').length >= 5`, "history rows");
  const histText = await evaluate(cdp, `document.querySelector('#shipDetailCard')?.innerText || ''`);
  check("detail: history records actions (duyệt, thanh toán, tài liệu)", ["Duyệt yêu cầu", "Ghi nhận thanh toán", "Tải lên tài liệu"].every((s) => histText.includes(s)), histText.slice(0, 200));
  await shot("shipment-detail-light");

  // Đóng panel + xoá bộ lọc để quay lại lô vừa tạo cho bước xoá
  await evaluate(cdp, `(() => { const btns = document.querySelectorAll('#shipDetailCard .card-header .row-actions .btn'); btns[btns.length - 1]?.click(); return true; })()`);
  await setVal(".toolbar-search", "");
  await waitFor(`(() => { const r = document.querySelector('.vt-row'); return r && r.innerText.includes(${JSON.stringify(newId)}); })()`, "back to new shipment row");

  // Delete (admin)
  await waitFor(`!!document.querySelector('.vt-row') && Array.from(document.querySelectorAll('.vt-row')).some(r => r.innerText.includes(${JSON.stringify(newId)}))`, "row after edit");
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.vt-row')).find(r => r.innerText.includes(${JSON.stringify(newId)})); const btn = Array.from(row.querySelectorAll('.btn-soft-danger'))[0]; btn.click(); return true; })()`);
  await waitFor(`!!document.querySelector('.modal-box .btn-danger')`, "delete confirm modal");
  await click('.modal-box .btn-danger');
  const delMsg = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã xoá lô') ? b.textContent : null; })()`, "delete banner");
  check("shipments: delete mutation via DELETE /shipments/:id (admin)", delMsg.includes(newId), delMsg);
  const gone = await apiJson(`/shipments/${newId}`);
  check("shipments: deleted row returns 404 from backend", gone.status === 404, "status " + gone.status);

  // Thùng rác: lô vừa xoá xuất hiện, staff không thấy nút khôi phục, admin khôi phục
  await click('a[href="/trash"]');
  await waitFor(`Array.from(document.querySelectorAll('.trash-ship-row')).some(r => r.innerText.includes(${JSON.stringify(newId)}))`, "trash shipment row");
  const trashInfo = await evaluate(cdp, `({ path: location.pathname, shipRows: document.querySelectorAll('.trash-ship-row').length, hasRestore: !!Array.from(document.querySelectorAll('.trash-ship-row')).find(r => r.innerText.includes(${JSON.stringify(newId)}))?.querySelector('button') })`);
  check("trash: deleted shipment listed in /trash", trashInfo.path === "/trash" && trashInfo.shipRows >= 1 && trashInfo.hasRestore, JSON.stringify(trashInfo));
  await shot("trash-light");
  await setVal(".auth-box select", "staff");
  await sleep(300);
  const staffTrash = await evaluate(cdp, `({ restoreButtons: Array.from(document.querySelectorAll('.trash-ship-row button')).length, note: document.querySelector('.banner-info')?.textContent || '', rowNote: document.querySelector('.trash-ship-row')?.innerText.includes('Chỉ Quản trị') })`);
  check("trash: staff sees no restore button", staffTrash.restoreButtons === 0 && staffTrash.note.includes("Nhân viên") && staffTrash.rowNote, JSON.stringify(staffTrash));
  await setVal(".auth-box select", "admin");
  await sleep(300);
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.trash-ship-row')).find(r => r.innerText.includes(${JSON.stringify(newId)})); row.querySelector('button').click(); return true; })()`);
  const restoredMsg = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã khôi phục lô') ? b.textContent : null; })()`, "restore shipment banner");
  check("trash: admin restores shipment", restoredMsg.includes(newId), restoredMsg);
  const restoredApi = await apiJson(`/shipments/${newId}`);
  check("trash: restored shipment active again in backend (deletedAt null)", restoredApi.status === 200 && restoredApi.body.deletedAt === null, JSON.stringify({ status: restoredApi.status, deletedAt: restoredApi.body && restoredApi.body.deletedAt }));
  await waitFor(`!Array.from(document.querySelectorAll('.trash-ship-row')).some(r => r.innerText.includes(${JSON.stringify(newId)}))`, "trash row gone after restore");

  /* ---------------- Docs ---------------- */
  await go("docs");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 3`, "docs cutoffs");
  await click(".data-table tbody tr:first-child button");
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('chứng từ'); })()`, "docs toggle banner");
  check("docs: PATCH /cutoffs/:id toggles docs status", true);
  await shot("docs-light");

  /* ---------------- Vision ---------------- */
  await go("vision");
  await waitFor(`document.querySelectorAll('.vision-card').length === 3 && document.querySelectorAll('.data-table tbody tr').length === 4`, "vision feeds + claims");
  const targetClaim = await evaluate(cdp, `(() => {
    const row = Array.from(document.querySelectorAll('.data-table tbody tr')).find(r => Array.from(r.querySelectorAll('button')).some(b => b.textContent.includes('Đóng claim')));
    if (!row) throw new Error('no open claim row');
    const id = row.querySelector('.mono')?.textContent.trim();
    row.querySelector('button').click();
    return id;
  })()`);
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã đóng claim'); })()`, "claim close banner");
  const claimsList = await apiJson(`/claims`);
  const claimClosed = (claimsList.body || []).find((c) => c.id === targetClaim);
  check("vision: claim closed via PATCH /claims/:id", claimClosed && claimClosed.status === "closed", JSON.stringify({ targetClaim, status: claimClosed && claimClosed.status }));
  await shot("vision-light");

  /* ---------------- Audit ---------------- */
  await go("audit");
  await waitFor(`document.querySelectorAll('.note-card').length === 3`, "debit notes");
  await clickText("button", "Chạy đối soát Rate Card");
  const auditMsg = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã đối soát') ? b.textContent : null; })()`, "reconcile banner");
  check("audit: reconcile mutation", auditMsg.includes("chênh lệch"), auditMsg);
  await shot("audit-light");

  /* ---------------- Carriers ---------------- */
  await go("carriers");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 7`, "carriers");
  await clickText(".data-table tbody tr:first-child button", "Xem chẩn đoán");
  await waitFor(`!!document.querySelector('.carrier-diagnosis')`, "carrier diagnosis");
  check("carriers: 7 carriers + diagnosis panel", (await evaluate(cdp, `document.querySelectorAll('.score-row').length`)) === 4);
  await shot("carriers-light");

  /* ---------------- Contacts ---------------- */
  await go("contacts");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 17`, "contacts");
  await clickText("button", "+ Thêm liên hệ");
  await waitFor(`!!document.querySelector('#contactForm')`, "contact modal");
  await click('button[form="contactForm"]');
  await waitFor(`!!document.querySelector('.field-error')`, "contact validation");
  const cErr = await evaluate(cdp, `Array.from(document.querySelectorAll('.field-error')).map(e => e.textContent).join(' | ')`);
  check("contacts: Zod validation errors", cErr.includes("Nhập tên tổ chức"), cErr);

  const contactName = "Công ty E2E Liên hệ";
  await setVal("#cf-name", contactName);
  await setVal("#cf-contactName", "E2E Tester");
  await setVal("#cf-email", "e2e@example.com");
  await setVal("#cf-phone", "0909 123 456");
  await setVal("#cf-address", "Hải Phòng");
  await setVal("#cf-tags", "Khách hàng E2E, Tuyến US");
  await click('button[form="contactForm"]');
  const cMsg = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã thêm liên hệ') ? b.textContent : null; })()`, "contact create banner");
  check("contacts: create mutation", cMsg.includes(contactName), cMsg);

  // Search + edit
  await setVal(".toolbar-search", "E2E Liên hệ");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 1 && document.querySelector('.data-table tbody tr').innerText.includes(${JSON.stringify(contactName)})`, "contact filtered");
  await click('.data-table tbody tr:first-child .row-actions .btn');
  await waitFor(`!!document.querySelector('#contactForm')`, "contact edit modal");
  await setVal("#cf-group", "carrier");
  await click('button[form="contactForm"]');
  const cEdit = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã cập nhật liên hệ') ? b.textContent : null; })()`, "contact edit banner");
  check("contacts: update mutation", cEdit.includes(contactName), cEdit);

  // Staff cannot see delete buttons
  await setVal(".auth-box select", "staff");
  await sleep(300);
  const staffView = await evaluate(cdp, `({ deleteButtons: Array.from(document.querySelectorAll('.data-table .btn-soft-danger')).filter(b => b.offsetParent !== null).length, note: document.querySelector('.empty-note')?.textContent || '', userRole: document.querySelector('.auth-box select').value })`);
  check("RBAC UI: staff has no delete buttons + note", staffView.deleteButtons === 0 && staffView.note.includes("không được xoá") && staffView.userRole === "staff", JSON.stringify(staffView));
  const staffDelete = await evaluate(cdp, `fetch(${JSON.stringify(API + "/contacts/ct-001")}, { method: "DELETE", headers: { Authorization: "Bearer dev-staff" } }).then(r => r.status)`);
  check("RBAC API: staff DELETE /contacts → 403", staffDelete === 403, "status " + staffDelete);

  // Back to admin + delete created contact
  await setVal(".auth-box select", "admin");
  await sleep(300);
  await click('.data-table tbody tr:first-child .row-actions .btn-soft-danger');
  await waitFor(`!!document.querySelector('.modal-box .btn-danger')`, "contact delete confirm");
  await click('.modal-box .btn-danger');
  const cDel = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã xoá liên hệ') ? b.textContent : null; })()`, "contact delete banner");
  check("contacts: delete mutation (admin)", cDel.includes(contactName), cDel);

  // Thùng rác liên hệ: xoá mềm → khôi phục → xoá lại
  await click('a[href="/trash"]');
  await waitFor(`Array.from(document.querySelectorAll('.trash-contact-row')).some(r => r.innerText.includes(${JSON.stringify(contactName)}))`, "trash contact row");
  check("trash: deleted contact listed in /trash", true);
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.trash-contact-row')).find(r => r.innerText.includes(${JSON.stringify(contactName)})); row.querySelector('button').click(); return true; })()`);
  const cRestored = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã khôi phục liên hệ') ? b.textContent : null; })()`, "restore contact banner");
  check("trash: admin restores contact", cRestored.includes(contactName), cRestored);
  await go("contacts");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 18 && Array.from(document.querySelectorAll('.data-table tbody tr')).some(r => r.innerText.includes(${JSON.stringify(contactName)}))`, "contact back in contacts list");
  await setVal(".toolbar-search", "E2E Liên hệ");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 1 && document.querySelector('.data-table tbody tr').innerText.includes(${JSON.stringify(contactName)})`, "contact filtered for re-delete");
  await click('.data-table tbody tr:first-child .row-actions .btn-soft-danger');
  await waitFor(`!!document.querySelector('.modal-box .btn-danger')`, "contact delete confirm again");
  await click('.modal-box .btn-danger');
  const cDel2 = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã xoá liên hệ') ? b.textContent : null; })()`, "contact delete again banner");
  check("trash: restored contact can be deleted again (soft)", cDel2.includes(contactName), cDel2);
  await setVal(".toolbar-search", "");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 17`, "contacts back to 17 after restore test");

  /* ---------------- Workflows ---------------- */
  await go("workflows");
  await waitFor(`document.querySelectorAll('.wf-card').length === 6`, "workflows");
  const beforeToggle = await evaluate(cdp, `document.querySelector('.wf-card .switch').getAttribute('aria-checked')`);
  await click('.wf-card .switch');
  await waitFor(`(() => { const b = document.querySelector('.wf-card .banner-success'); return b && b.textContent.includes('quy trình'); })()`, "workflow toggle banner");
  const afterToggle = await evaluate(cdp, `document.querySelector('.wf-card .switch').getAttribute('aria-checked')`);
  check("workflows: toggle mutation (admin) flips active", beforeToggle !== afterToggle, `${beforeToggle} → ${afterToggle}`);
  await clickText(".wf-card:first-child button", "Chạy thử");
  const runMsg = await waitFor(`(() => { const b = document.querySelector('.wf-card .banner-success'); return b && b.textContent.includes('Đã chạy thử') ? b.textContent : null; })()`, "workflow run banner");
  check("workflows: run-test mutation", runMsg.includes("lượt hôm nay"), runMsg);
  await shot("workflows-light");

  // Staff: switch disabled
  await setVal(".auth-box select", "staff");
  await sleep(300);
  const wfStaff = await evaluate(cdp, `({ disabled: Array.from(document.querySelectorAll('.wf-card .switch')).every(b => b.disabled), banner: document.querySelector('.banner-info')?.textContent || '' })`);
  check("workflows: staff cannot toggle (switch disabled)", wfStaff.disabled && wfStaff.banner.includes("Nhân viên"), JSON.stringify(wfStaff));
  await setVal(".auth-box select", "admin");
  await sleep(300);
  await click('.wf-card .switch');
  await sleep(300);

  // Sắp xếp phía server qua click tiêu đề cột (TanStack Table manualSorting)
  await go("shipments");
  await waitFor(`document.querySelectorAll('.vt-row').length > 0`, "shipments for sort");
  await evaluate(cdp, `(() => { const btn = Array.from(document.querySelectorAll('.vt-th .sort-btn')).find((b) => (b.getAttribute('aria-label') || '').includes('Khách hàng')); if (!btn) throw new Error('sort header missing'); btn.click(); return true; })()`);
  await waitFor(`(() => { const first = document.querySelector('.vt-row')?.innerText || ''; return first.includes('An Cường Pro'); })()`, "sort customer asc");
  check("shipments: server sort (customer asc) via header click", true);

  // Quality: modal focus trap + Esc trả focus
  await evaluate(cdp, `(() => { const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('+ Thêm lô hàng')); if (!btn) throw new Error('add button'); btn.focus(); btn.click(); return true; })()`);
  await waitFor(`!!document.querySelector('#shipmentForm')`, "modal for focus trap");
  await sleep(150);
  const focusStart = await evaluate(cdp, `!!document.activeElement && !!document.activeElement.closest('.modal-box')`);
  let trapped = true;
  for (let i = 0; i < 24; i += 1) {
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    const inside = await evaluate(cdp, `!!document.activeElement && !!document.activeElement.closest('.modal-box')`);
    if (!inside) trapped = false;
  }
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitFor(`!document.querySelector('#shipmentForm')`, "modal closed by Esc");
  await sleep(200);
  const focusBack = await evaluate(cdp, `((document.activeElement?.textContent || '').includes('Thêm lô hàng'))`);
  check("quality: modal focus trap (focus inside, 24 Tab stays inside, Esc closes & returns focus)", focusStart && trapped && focusBack, JSON.stringify({ focusStart, trapped, focusBack }));
  await sleep(200);

  // Quality: điều hướng bảng ảo hoá bằng bàn phím ↑/↓
  await evaluate(cdp, `(() => { const el = document.querySelector('.vt-scroll'); if (!el) throw new Error('no vt-scroll'); el.focus(); return true; })()`);
  const press = async (key, vk) => {
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: vk });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: vk });
  };
  await press("ArrowDown", 40);
  await waitFor(`!!document.querySelector('.vt-row.selected') && !!document.querySelector('#shipDetailCard')`, "ArrowDown selects first row + opens detail");
  const sel1 = await evaluate(cdp, `document.querySelector('.vt-row.selected')?.id || ''`);
  await press("ArrowDown", 40);
  await waitFor(`(() => { const sel = document.querySelector('.vt-row.selected')?.id || ''; const title = document.querySelector('#shipDetailTitle')?.textContent || ''; return sel !== ${JSON.stringify(sel1)} && sel.length > 0 && title.includes(sel.replace('ship-row-', '')); })()`, "ArrowDown moves selection & detail loaded");
  const sel2 = await evaluate(cdp, `({ id: document.querySelector('.vt-row.selected')?.id || '', detailOpen: !!document.querySelector('#shipDetailCard'), title: document.querySelector('#shipDetailTitle')?.textContent || '' })`);
  check("quality: keyboard ArrowDown selects row + moves selection, detail panel follows", sel2.id !== sel1 && sel2.detailOpen && sel2.title.includes(sel2.id.replace('ship-row-', '')), JSON.stringify({ sel1, sel2 }));

  /* ---------------- Dashboard dark/light + screenshot ---------------- */
  await go("dashboard");
  await waitFor(`document.querySelectorAll('.kpi-card').length === 4`, "dashboard back");
  await click(".topbar-right .icon-btn");
  await sleep(350);
  const darkInfo = await evaluate(cdp, `({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor })`);
  check("theme: toggle to dark", darkInfo.theme === "dark" && darkInfo.bg === "rgb(15, 19, 24)", JSON.stringify(darkInfo));
  await shot("dashboard-dark");
  await click(".topbar-right .icon-btn");
  await sleep(300);
  await shot("dashboard-light");

  // mobile overflow quick check
  await setViewport(cdp, 390, 844, true);
  await sleep(350);
  const mob = await evaluate(cdp, `({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })`);
  check("mobile 390: no horizontal body overflow on dashboard", mob.sw <= mob.iw + 1, JSON.stringify(mob));

  check("no console errors during E2E", errs.length === 0, errs.slice(0, 3).join(" | "));
  console.log(failures === 0 ? "\nALL PASS" : `\nFAILURES: ${failures}`);
  await session.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error("E2E crash:", e.message || e);
  process.exit(1);
});
