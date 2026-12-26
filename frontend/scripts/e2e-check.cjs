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

  // Delete (admin)
  await waitFor(`!!document.querySelector('.vt-row') && Array.from(document.querySelectorAll('.vt-row')).some(r => r.innerText.includes(${JSON.stringify(newId)}))`, "row after edit");
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.vt-row')).find(r => r.innerText.includes(${JSON.stringify(newId)})); const btn = Array.from(row.querySelectorAll('.btn-soft-danger'))[0]; btn.click(); return true; })()`);
  await waitFor(`!!document.querySelector('.modal-box .btn-danger')`, "delete confirm modal");
  await click('.modal-box .btn-danger');
  const delMsg = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã xoá lô') ? b.textContent : null; })()`, "delete banner");
  check("shipments: delete mutation via DELETE /shipments/:id (admin)", delMsg.includes(newId), delMsg);
  const gone = await apiJson(`/shipments/${newId}`);
  check("shipments: deleted row returns 404 from backend", gone.status === 404, "status " + gone.status);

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
  await setVal(".toolbar-search", "");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 17`, "contacts back to 17");
  await shot("contacts-light");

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
