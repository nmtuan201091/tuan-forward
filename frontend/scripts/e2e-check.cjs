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
  await navigate(cdp, BASE + "/site");
  await waitFor(`(document.querySelector('.public-hero')?.innerText || '').includes('TunForwarder') || (document.querySelector('.public-hero')?.innerText || '').includes('Vận tải')`, "public site");
  const publicSite = await evaluate(cdp, `({ title: document.title, hasQuoteCta: !!document.querySelector('a[href="/quote-request"]') })`);
  check("public: landing /site render + CTA báo giá", publicSite.title.includes('TunForwarder') && publicSite.hasQuoteCta, JSON.stringify(publicSite));
  await navigate(cdp, BASE + "/quote-request");
  await waitFor(`!!document.querySelector('input[name="company"]')`, "public quote form");
  await setVal('input[name="company"]', "Công ty E2E Public");
  await setVal('input[name="contactName"]', "Nguyễn Public");
  await setVal('input[name="email"]', "public-e2e@example.com");
  await setVal('input[name="origin"]', "Việt Nam");
  await setVal('input[name="destination"]', "Trung Quốc");
  await clickText("button", "Gửi yêu cầu");
  await waitFor(`(document.querySelector('.banner-success')?.innerText || '').includes('Đã tiếp nhận')`, "public quote success");
  const publicLeadResp = await apiJson('/quote-requests');
  check("public: form báo giá online gửi lead", publicLeadResp.status === 200 && publicLeadResp.body.some((r) => r.company === "Công ty E2E Public"), JSON.stringify({ status: publicLeadResp.status }));
  await navigate(cdp, BASE + "/");
  await waitFor(`!!document.querySelector('.login-screen') && !!document.querySelector('#login-username')`, "login page");
  const loginInfo = await evaluate(cdp, `({ path: location.pathname, hasPw: !!document.querySelector('#login-password'), hasDemo: document.querySelectorAll('.login-demo-btn').length === 2, hasHero: !!document.querySelector('.login-hero') })`);
  check("login: chưa đăng nhập → chuyển về /login (form + demo + hero)", loginInfo.path === "/login" && loginInfo.hasPw && loginInfo.hasDemo && loginInfo.hasHero, JSON.stringify(loginInfo));
  await shot("login-light");

  // Validate rỗng
  await evaluate(cdp, `document.querySelector('.login-form').requestSubmit()`);
  await waitFor(`(document.querySelector('.login-error')?.textContent || '').includes('Vui lòng nhập tài khoản')`, "login empty validation");
  check("login: submit rỗng → báo lỗi kiểm tra", true);

  // Sai mật khẩu → lỗi 401 từ backend
  await setVal('#login-username', "admin");
  await setVal('#login-password', "sai-mat-khau");
  await evaluate(cdp, `document.querySelector('.login-form').requestSubmit()`);
  await waitFor(`(document.querySelector('.login-error')?.textContent || '').includes('Sai tài khoản hoặc mật khẩu')`, "login wrong password", 15000);
  check("login: sai mật khẩu → lỗi 401 'Sai tài khoản hoặc mật khẩu'", true);

  // Hiện/ẩn mật khẩu
  await click('.password-toggle');
  const pwShown = await evaluate(cdp, `document.querySelector('#login-password')?.type`);
  await click('.password-toggle');
  const pwHidden = await evaluate(cdp, `document.querySelector('#login-password')?.type`);
  check("login: nút hiện/ẩn mật khẩu", pwShown === "text" && pwHidden === "password", JSON.stringify({ pwShown, pwHidden }));

  // Điền nhanh tài khoản demo admin → đăng nhập
  await evaluate(cdp, `(() => { const btn = Array.from(document.querySelectorAll('.login-demo-btn')).find(b => (b.textContent || '').includes('admin')); if (!btn) throw new Error('demo admin'); btn.click(); return true; })()`);
  await sleep(150);
  const demoFilled = await evaluate(cdp, `({ u: document.querySelector('#login-username')?.value, p: document.querySelector('#login-password')?.value })`);
  check("login: nút tài khoản demo điền sẵn admin/123456", demoFilled.u === "admin" && demoFilled.p === "123456", JSON.stringify(demoFilled));
  await evaluate(cdp, `document.querySelector('.login-form').requestSubmit()`);
  await waitFor(`location.pathname === '/dashboard' && document.querySelectorAll('.kpi-card').length === 4`, "dashboard after login");
  check("login: đăng nhập admin/123456 → /dashboard", true);
  await waitFor(`document.querySelector('.page-title') && document.querySelectorAll('#cutoffTimeline .ot-row').length === 3`, "dashboard from API");
  check("dashboard loads from real backend", true);
  // Container tracking (Traqo Ocean) — trên Dashboard
  await setVal("#track-container", "MRSU6859427");
  await evaluate(cdp, `(() => { const btn = Array.from(document.querySelectorAll('.tracking-card button')).find(b => (b.textContent || '').includes('Theo dõi container')); if (!btn) throw new Error('tracking button'); btn.click(); return true; })()`);
  await waitFor(`(() => { const el = document.querySelector('.tracking-result'); return el && el.innerText.includes('MRSU6859427') && el.innerText.includes('Maersk'); })()`, "tracking result card", 20000);
  const trackingUi = await evaluate(cdp, `(() => { const el = document.querySelector('.tracking-result'); return el ? { text: el.innerText.slice(0, 400), hasBadge: !!el.querySelector('.badge') } : null; })()`);
  check("tracking: Traqo container card shows data on dashboard", !!trackingUi && trackingUi.hasBadge && /LIVE|SANDBOX|OFFLINE|MOCK/.test(trackingUi.text), JSON.stringify(trackingUi));
  const trackingApi = await apiJson(`/tracking/containers/MRSU6859427?sealine=MAEU`);
  check("tracking: GET /tracking/containers returns normalized Traqo data", trackingApi.status === 200 && trackingApi.body.containerNumber === "MRSU6859427" && ["traqo", "local-demo"].includes(trackingApi.body.source) && ["live", "sandbox", "offline"].includes(trackingApi.body.mode) && Array.isArray(trackingApi.body.locations), JSON.stringify({ status: trackingApi.status, mode: trackingApi.body && trackingApi.body.mode, source: trackingApi.body && trackingApi.body.source }));

  /* ---------------- Admin: quản lý người dùng & phân quyền ---------------- */
  await click('.nav-item[href="/users"]');
  await waitFor(`document.querySelectorAll('.user-row').length >= 2 && !!document.querySelector('.perm-matrix')`, "users page");
  const usersPageInfo = await evaluate(cdp, `(() => { const t = document.querySelector('.page')?.innerText || ''; return { rows: document.querySelectorAll('.user-row').length, hasAdmin: t.includes('admin'), hasUser: t.includes('user'), matrixRows: document.querySelectorAll('.perm-matrix tbody tr').length, hasTitle: t.includes('Phân quyền theo vai trò') }; })()`);
  check("users: admin sees user list + permission matrix", usersPageInfo.rows >= 2 && usersPageInfo.hasAdmin && usersPageInfo.hasUser && usersPageInfo.hasTitle && usersPageInfo.matrixRows >= 10, JSON.stringify(usersPageInfo));
  await shot("users-light");

  // Tạo người dùng mới (Nhân viên)
  await clickText("button", "+ Thêm người dùng");
  await waitFor(`!!document.querySelector('#user-username')`, "user form modal");
  await setVal('#user-username', "e2e_staff");
  await setVal('#user-name', "E2E Nhân Viên");
  await setVal('#user-employee-code', "NV-E2E-01");
  await setVal('#user-department', "Phòng E2E");
  await setVal('#user-email', "e2e-staff@tunforwarder.dev");
  await setVal('#user-password', "123456");
  await clickText(".modal-box button", "Tạo người dùng");
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã tạo người dùng "e2e_staff"'); })()`, "user created banner");
  await waitFor(`Array.from(document.querySelectorAll('.user-row')).some(r => r.innerText.includes('e2e_staff'))`, "user row visible");
  const createdRow = await evaluate(cdp, `(() => { const r = Array.from(document.querySelectorAll('.user-row')).find(r => r.innerText.includes('e2e_staff')); return r ? { roleStaff: r.innerText.includes('Nhân viên'), active: r.innerText.includes('Hoạt động'), emp: r.innerText.includes('NV-E2E-01'), dept: r.innerText.includes('Phòng E2E') } : null; })()`);
  check("users: create user (e2e_staff) via form with employee code & department", !!createdRow && createdRow.roleStaff && createdRow.active && createdRow.emp && createdRow.dept, JSON.stringify(createdRow));

  // Cấp quyền admin (sửa role + tên)
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.user-row')).find(r => r.innerText.includes('e2e_staff')); Array.from(row.querySelectorAll('button')).find(b => b.textContent.trim() === 'Sửa').click(); return true; })()`);
  await waitFor(`!!document.querySelector('#user-role')`, "user edit modal");
  await setVal('#user-role', "admin");
  await setVal('#user-name', "E2E Quản Trị");
  await clickText(".modal-box button", "Lưu thay đổi");
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã cập nhật người dùng "e2e_staff"'); })()`, "user updated banner");
  const roleUpd = await evaluate(cdp, `(() => { const r = Array.from(document.querySelectorAll('.user-row')).find(r => r.innerText.includes('e2e_staff')); return r ? { roleAdmin: r.innerText.includes('Quản trị'), name: r.innerText.includes('E2E Quản Trị') } : null; })()`);
  check("users: grant admin role via edit", !!roleUpd && roleUpd.roleAdmin && roleUpd.name, JSON.stringify(roleUpd));

  // Hạ lại Nhân viên → kiểm tra đăng nhập bằng tài khoản mới qua API
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.user-row')).find(r => r.innerText.includes('e2e_staff')); Array.from(row.querySelectorAll('button')).find(b => b.textContent.trim() === 'Sửa').click(); return true; })()`);
  await waitFor(`!!document.querySelector('#user-role')`, "user edit modal 2");
  await setVal('#user-role', "staff");
  await clickText(".modal-box button", "Lưu thay đổi");
  await waitFor(`(() => { const b = document.querySelector('.banner-success')?.textContent || ''; const r = Array.from(document.querySelectorAll('.user-row')).find((x) => x.innerText.includes('e2e_staff')); return b.includes('Đã cập nhật người dùng "e2e_staff"') && b.includes('Nhân viên') && r && r.innerText.includes('Nhân viên'); })()`, "user demoted banner & row");
  const loginRes = await evaluate(cdp, `fetch(${JSON.stringify(API)} + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'e2e_staff', password: '123456' }) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))`);
  const newLoginOk = loginRes.status === 200 && !!loginRes.body && typeof loginRes.body.token === "string" && loginRes.body.token.startsWith("dev-") && loginRes.body.user && loginRes.body.user.role === "staff";
  check("users: new user logs in with 123456 and receives staff token", newLoginOk, JSON.stringify({ status: loginRes.status, role: loginRes.body && loginRes.body.user && loginRes.body.user.role }));

  // Khoá tài khoản → login 401, nút chuyển "Mở khoá"
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.user-row')).find(r => r.innerText.includes('e2e_staff')); Array.from(row.querySelectorAll('button')).find(b => b.textContent.trim() === 'Khoá').click(); return true; })()`);
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('khoá tài khoản "e2e_staff"'); })()`, "user locked banner");
  await waitFor(`(() => { const r = Array.from(document.querySelectorAll('.user-row')).find(r => r.innerText.includes('e2e_staff')); return r && r.innerText.includes('Đã khoá') && Array.from(r.querySelectorAll('button')).some(b => b.textContent.trim() === 'Mở khoá'); })()`, "user locked row");
  const lockedLogin = await evaluate(cdp, `fetch(${JSON.stringify(API)} + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'e2e_staff', password: '123456' }) }).then((r) => r.status)`);
  check("users: locked user cannot login (401)", lockedLogin === 401, String(lockedLogin));

  // Xoá người dùng
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.user-row')).find(r => r.innerText.includes('e2e_staff')); Array.from(row.querySelectorAll('button')).find(b => b.textContent.trim() === 'Xoá').click(); return true; })()`);
  await waitFor(`!!document.querySelector('.modal-box .btn-danger')`, "user delete confirm");
  await click(".modal-box .btn-danger");
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã xoá người dùng "e2e_staff"'); })()`, "user deleted banner");
  await waitFor(`!Array.from(document.querySelectorAll('.user-row')).some(r => r.innerText.includes('e2e_staff'))`, "user row gone");
  check("users: delete user (admin)", true);

  /* ---------------- Chat nội bộ ---------------- */
  await waitFor(`!!document.querySelector('.chat-fab')`, "chat floating button");
  const chatFabInfo = await evaluate(cdp, `(() => { const b = document.querySelector('.chat-fab'); return { hasSvg: !!b?.querySelector('svg'), aria: b?.getAttribute('aria-label') || '' }; })()`);
  check("chat: floating bubble button visible with icon", chatFabInfo.hasSvg && chatFabInfo.aria.includes("Chat nội bộ"), JSON.stringify(chatFabInfo));
  await click(".chat-fab");
  await waitFor(`!!document.querySelector('.chat-panel') && document.querySelectorAll('.chat-contact').length >= 1`, "chat contact list");
  const chatContactsInfo = await evaluate(cdp, `(() => { const rows = Array.from(document.querySelectorAll('.chat-contact')); const peer = rows.find(r => r.innerText.includes('Nguyễn Thu Hà')); return { count: rows.length, peerText: peer ? peer.innerText : '', hasSearch: !!document.querySelector('.chat-search input') }; })()`);
  check("chat: contact list shows colleague with employee code & department", chatContactsInfo.count >= 1 && chatContactsInfo.peerText.includes('NV002') && chatContactsInfo.peerText.includes('Phòng Vận hành') && chatContactsInfo.hasSearch, JSON.stringify(chatContactsInfo));
  await evaluate(cdp, `(() => { const peer = Array.from(document.querySelectorAll('.chat-contact')).find(r => r.innerText.includes('Nguyễn Thu Hà')); peer.click(); return true; })()`);
  await waitFor(`!!document.querySelector('.chat-input')`, "chat conversation input");
  await setVal('.chat-input', "E2E: đã nhập chứng từ lô SHP-261201 chưa?");
  await click(".chat-send");
  await waitFor(`Array.from(document.querySelectorAll('.chat-bubble')).some(b => b.textContent.includes('E2E: đã nhập chứng từ'))`, "chat message sent");
  const chatSentInfo = await evaluate(cdp, `({ hasMine: !!document.querySelector('.chat-msg.mine .chat-bubble'), bubbles: document.querySelectorAll('.chat-bubble').length, hasClose: !!document.querySelector('.chat-close') })`);
  check("chat: send message renders in conversation", chatSentInfo.hasMine && chatSentInfo.bubbles >= 1 && chatSentInfo.hasClose, JSON.stringify(chatSentInfo));
  await click(".chat-close");
  await waitFor(`!document.querySelector('.chat-panel')`, "chat panel closed");
  check("chat: close button hides panel", true);

  // Nhóm chat + nút đính kèm tệp/ảnh
  await click(".chat-fab");
  await waitFor(`!!document.querySelector('.chat-panel')`, "chat panel reopen for group");
  await evaluate(cdp, `(() => { const b = document.querySelector('.chat-back'); if (b) { b.click(); return true; } return false; })()`);
  await waitFor(`!!document.querySelector('.chat-tab')`, "chat tabs visible");
  await clickText(".chat-tab", "Nhóm");
  await waitFor(`!!document.querySelector('.chat-new-group')`, "group tab");
  await click(".chat-new-group");
  await waitFor(`!!document.querySelector('#chat-group-name')`, "group create form");
  await setVal('#chat-group-name', "E2E Nhóm điều phối");
  await evaluate(cdp, `(() => { const cb = document.querySelector('.chat-member-option input[type="checkbox"]'); if (!cb) return false; cb.click(); return true; })()`);
  await click(".chat-group-create-actions .btn-primary");
  await waitFor(`!!document.querySelector('.chat-input') && !document.querySelector('.chat-attach-btn')`, "group chat opened");
  const groupUi = await evaluate(cdp, `({ title: document.querySelector('.chat-peer-info strong')?.textContent || '', noAttachBtn: !document.querySelector('.chat-attach-btn'), noFileInput: !document.querySelector('.chat-file-input'), textInput: !!document.querySelector('.chat-input') })`);
  check("chat: create group opens group conversation (text-only, no attachment button)", groupUi.title.includes("E2E Nhóm điều phối") && groupUi.noAttachBtn && groupUi.noFileInput && groupUi.textInput, JSON.stringify(groupUi));
  await setVal('.chat-input', "E2E nhóm: chào cả nhóm");
  await click(".chat-send");
  await waitFor(`Array.from(document.querySelectorAll('.chat-bubble')).some(b => b.textContent.includes('E2E nhóm'))`, "group message sent");
  const groupMsg = await evaluate(cdp, `({ mine: !!document.querySelector('.chat-msg.mine .chat-bubble'), bubbles: document.querySelectorAll('.chat-bubble').length })`);
  check("chat: group message renders in conversation", groupMsg.mine && groupMsg.bubbles >= 1, JSON.stringify(groupMsg));
  await click(".chat-close");
  await waitFor(`!document.querySelector('.chat-panel')`, "chat panel closes after group");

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
  await setVal("#sf-origin", "Hải Phòng");
  await setVal("#sf-destination", "Los Angeles");
  await setVal("#sf-mode", "FCL");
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
  await setVal("#sf-stage", "booking");
  await click('button[form="shipmentForm"]');
  const editMsg = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã cập nhật lô') ? b.textContent : null; })()`, "edit banner");
  check("shipments: update mutation via PATCH /shipments/:id", editMsg.includes(newId), editMsg);
  const editedApi = await apiJson(`/shipments/${newId}`);
  check("shipments: edited fields persisted (stage booking)", editedApi.body.stage === "booking" && editedApi.body.customer.endsWith("đã sửa"), JSON.stringify({ stage: editedApi.body.stage, customer: editedApi.body.customer }));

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

  // Mã HS: mô tả hàng hoá + chính sách + danh mục chứng từ, VI/EN toggle, tra cứu mã khác, mã chưa có dữ liệu, validate
  await waitFor(`!!document.querySelector('.hs-card .hs-result') && (document.querySelector('.hs-card')?.innerText || '').includes('Dây điện có đầu nối') && (document.querySelector('.hs-card')?.innerText || '').includes('Chính sách mặt hàng') && document.querySelectorAll('.hs-card .hs-doc-item').length >= 5`, "HS card auto lookup", 15000);
  const hsAuto = await evaluate(cdp, `(() => { const c = document.querySelector('.hs-card'); return c ? { text: c.innerText, docs: c.querySelectorAll('.hs-doc-item').length, requiredDocs: Array.from(c.querySelectorAll('.hs-doc-item')).filter(x => x.innerText.includes('Bắt buộc')).length } : null; })()`);
  check("hs: customs tab auto-loads HS 8544.42.00 description, policy & document checklist", !!hsAuto && hsAuto.text.includes("HS 8544.42.00") && hsAuto.text.includes("Dây điện có đầu nối") && hsAuto.docs >= 5 && hsAuto.requiredDocs >= 4, JSON.stringify({ docs: hsAuto && hsAuto.docs, required: hsAuto && hsAuto.requiredDocs }));

  // Toggle VI → EN lưu localStorage
  await evaluate(cdp, `(() => { const btns = Array.from(document.querySelectorAll('.hs-lang-toggle button')); btns.find(b => b.textContent.trim() === 'EN').click(); return true; })()`);
  await waitFor(`(document.querySelector('.hs-card')?.innerText || '').includes('Electric conductors') && (document.querySelector('.hs-card')?.innerText || '').includes('Goods policy') && (document.querySelector('.hs-card')?.innerText || '').includes('Required documents')`, "HS EN content");
  const hsEn = await evaluate(cdp, `({ lang: localStorage.getItem('logiai-frontend-lang'), htmlLang: document.documentElement.lang, cardLang: document.querySelector('.hs-card')?.getAttribute('lang') || '', hasEnDesc: (document.querySelector('.hs-card')?.innerText || '').includes('Electric conductors') })`);
  check("hs: VI/EN toggle shows English description & policy (persisted + card lang, html lang stays vi)", hsEn.lang === "en" && hsEn.htmlLang === "vi" && hsEn.cardLang === "en" && hsEn.hasEnDesc, JSON.stringify(hsEn));
  await evaluate(cdp, `(() => { const btns = Array.from(document.querySelectorAll('.hs-lang-toggle button')); btns.find(b => b.textContent.trim() === 'VI').click(); return true; })()`);
  await waitFor(`(document.querySelector('.hs-card')?.innerText || '').includes('Dây điện có đầu nối')`, "HS back to VI");

  // Tra cứu mã khác: 6201.92.00
  await setVal('#hs-lookup-input', "6201.92.00");
  await clickText(".hs-card button", "Tra cứu HS");
  await waitFor(`(document.querySelector('.hs-card')?.innerText || '').includes('Áo khoác nam giới') && (document.querySelector('.hs-card')?.innerText || '').includes('HS 6201.92.00')`, "HS 6201.92.00 lookup");
  const hs6201 = await evaluate(cdp, `(() => { const c = document.querySelector('.hs-card'); return c ? { text: c.innerText, docs: c.querySelectorAll('.hs-doc-item').length } : null; })()`);
  check("hs: lookup 6201.92.00 returns description, policy & matching documents", !!hs6201 && hs6201.text.includes("Áo khoác nam giới, bằng bông") && hs6201.text.includes("Giấy chứng nhận xuất xứ") && hs6201.docs >= 5, JSON.stringify({ docs: hs6201 && hs6201.docs }));

  // Mã chưa có dữ liệu → generic docs + thông báo
  await setVal('#hs-lookup-input', "9999.99.99");
  await clickText(".hs-card button", "Tra cứu HS");
  await waitFor(`(document.querySelector('.hs-card')?.innerText || '').includes('Chưa có dữ liệu chi tiết') && (document.querySelector('.hs-card')?.innerText || '').includes('HS 9999.99.99')`, "HS unknown code");
  const hsUnknown = await evaluate(cdp, `(() => { const c = document.querySelector('.hs-card'); return { docs: c.querySelectorAll('.hs-doc-item').length, hasGeneric: c.innerText.includes('Tờ khai hải quan') }; })()`);
  check("hs: unknown HS code shows fallback message + generic document checklist", hsUnknown.docs >= 5 && hsUnknown.hasGeneric, JSON.stringify(hsUnknown));

  // Mã sai định dạng → lỗi validate phía client
  await setVal('#hs-lookup-input', "ABC");
  await clickText(".hs-card button", "Tra cứu HS");
  await waitFor(`(document.querySelector('.hs-card .form-error')?.textContent || '').includes('Mã HS phải gồm 6–8 chữ số')`, "HS invalid format error");
  check("hs: invalid HS code shows validation error", true);
  // để lại input theo mã HS của lô (không bắt buộc)
  await setVal('#hs-lookup-input', "8544.42.00");

  // POC RAG: hỏi đáp chứng từ/chính sách (VI), tiếng Anh, câu hỏi không liên quan
  await setVal('#rag-question', "Áo jacket nam bằng bông cần chứng từ gì?");
  await clickText(".rag-card button", "Hỏi RAG");
  await waitFor(`(() => { const a = document.querySelector('.rag-answer'); return a && a.innerText.includes('6201.92.00') && a.innerText.includes('Giấy chứng nhận xuất xứ (C/O)'); })()`, "RAG VI answer", 15000);
  const ragVi = await evaluate(cdp, `(() => { const a = document.querySelector('.rag-answer'); return a ? { text: a.innerText.slice(0, 800), citations: a.querySelectorAll('.rag-citation').length, hasMode: a.innerText.includes('Trích xuất · BM25'), hasNote: a.innerText.includes('POC RAG:') } : null; })()`);
  check("rag: Vietnamese question returns grounded answer + citations (HS 6201.92.00, C/O)", !!ragVi && ragVi.citations >= 1 && ragVi.hasMode && ragVi.hasNote && ragVi.text.includes("Chứng từ bắt buộc"), JSON.stringify({ citations: ragVi && ragVi.citations, hasMode: ragVi && ragVi.hasMode }));

  // Đổi nội dung HS sang EN (dùng chung useLang) → hỏi tiếng Anh
  await evaluate(cdp, `(() => { const btns = Array.from(document.querySelectorAll('.hs-card .hs-lang-toggle button')); btns.find(b => b.textContent.trim() === 'EN').click(); return true; })()`);
  await waitFor(`(document.querySelector('.rag-card')?.innerText || '').includes('Ask RAG')`, "RAG EN labels");
  await setVal('#rag-question', "What documents are required to import children's toys?");
  await clickText(".rag-card button", "Ask RAG");
  await waitFor(`(() => { const a = document.querySelector('.rag-answer'); return a && a.innerText.includes('Based on the most relevant sources') && a.innerText.includes('9503.00.00'); })()`, "RAG EN answer", 15000);
  const ragEn = await evaluate(cdp, `(() => { const a = document.querySelector('.rag-answer'); return a ? { text: a.innerText.slice(0, 500), citations: a.querySelectorAll('.rag-citation').length, hasExtractive: a.innerText.includes('Extractive · BM25') } : null; })()`);
  check("rag: English question returns English answer + citation (toys HS 9503.00.00)", !!ragEn && ragEn.citations >= 1 && ragEn.hasExtractive && /toys|conformity/i.test(ragEn.text), JSON.stringify({ citations: ragEn && ragEn.citations, hasExtractive: ragEn && ragEn.hasExtractive }));

  // Về VI + câu hỏi không liên quan → thông báo không tìm thấy
  await evaluate(cdp, `(() => { const btns = Array.from(document.querySelectorAll('.hs-card .hs-lang-toggle button')); btns.find(b => b.textContent.trim() === 'VI').click(); return true; })()`);
  await waitFor(`(document.querySelector('.rag-card')?.innerText || '').includes('Hỏi RAG')`, "RAG VI labels");
  await setVal('#rag-question', "zzzxxyy qqqq wwww");
  await clickText(".rag-card button", "Hỏi RAG");
  await waitFor(`(document.querySelector('.rag-answer')?.innerText || '').includes('Không tìm thấy thông tin phù hợp')`, "RAG unknown fallback", 15000);
  const ragUnknown = await evaluate(cdp, `({ citations: document.querySelectorAll('.rag-answer .rag-citation').length })`);
  check("rag: unrelated question shows no-result message without citations", ragUnknown.citations === 0, JSON.stringify(ragUnknown));

  await clickText("#shipDetailCard .tab-btn", "Công việc & Duyệt");
  await waitFor(`document.querySelectorAll('#shipDetailCard .task-row').length === 3 && document.querySelectorAll('#shipDetailCard .approval-row').length === 2`, "tasks & approvals tab");
  const pendingApproval = await evaluate(cdp, `({ approveBtns: Array.from(document.querySelectorAll('#shipDetailCard .approval-row .btn-primary')).length })`);
  check("detail: tasks (3) + approvals (2) render", pendingApproval.approveBtns >= 1, JSON.stringify(pendingApproval));

  // Admin duyệt yêu cầu đang chờ — yêu cầu mẫu cần 2 cấp (ap-201-2)
  await click("#shipDetailCard .approval-row .btn-primary");
  await waitFor(`(() => { const b = document.querySelector('#shipDetailCard .banner-success')?.textContent || ''; const row = Array.from(document.querySelectorAll('#shipDetailCard .approval-row')).find(r => r.innerText.includes('Cần 2 cấp')); return b.includes('Đã duyệt cấp 1/2') && row && row.innerText.includes('Đã duyệt 1/2') && row.querySelectorAll('.decision-list li').length === 1 && !row.querySelector('.btn-primary'); })()`, "approve level 1 banner & row");
  const afterOne = await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .approval-row')).find(r => r.innerText.includes('Cần 2 cấp')); return row ? { text: row.innerText, stillPending: row.innerText.includes('Chờ duyệt'), hasApproveBtn: !!row.querySelector('.btn-primary'), decisions: row.querySelectorAll('.decision-list li').length } : null; })()`);
  check("detail: 2-level approval — cấp 1/2 xong vẫn Chờ duyệt, ẩn nút duyệt cấp 2 với người đã duyệt", !!afterOne && afterOne.stillPending && !afterOne.hasApproveBtn && afterOne.decisions === 1, JSON.stringify(afterOne));
  const secondApproval = await evaluate(cdp, `(async () => {
    const login = await fetch(${JSON.stringify(API)} + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'manager', password: '123456' }) }).then((r) => r.json());
    const r = await fetch(${JSON.stringify(API)} + '/shipments/SHP-261201/approvals/ap-201-2', { method: 'PATCH', headers: { Authorization: 'Bearer ' + login.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'approved', decisionNote: 'Đồng ý cấp 2.', expectedLevel: 2 }) });
    return { status: r.status, body: await r.json().catch(() => null) };
  })()`);
  check("detail: 2-level approval cấp 2 bởi người duyệt khác (manager)", secondApproval.status === 200 && secondApproval.body.status === 'approved' && secondApproval.body.approvedLevel === 2 && secondApproval.body.decisions.length === 2 && new Set(secondApproval.body.decisions.map((d) => d.by)).size === 2, JSON.stringify(secondApproval));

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

  // Deadline còn 2 ngày → click quá trình → chat tự nhắc nhân viên phụ trách
  const dueDeadline = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  })();
  const deadlineTask = await apiJson(`/shipments/SHP-261201/tasks`, {
    method: "POST",
    body: JSON.stringify({ title: "E2E nhắc deadline", assignee: "Nguyễn Thu Hà", due: dueDeadline }),
  });
  if (deadlineTask.status !== 201) throw new Error("create deadline task failed: " + JSON.stringify(deadlineTask));
  const deadlineTaskId = deadlineTask.body && deadlineTask.body.id;
  await clickText("#shipDetailCard .tab-btn", "Tổng quan");
  await waitFor(`Array.from(document.querySelectorAll('.deadline-card .deadline-item')).some(r => r.innerText.includes('E2E nhắc deadline'))`, "deadline card item");
  const deadlineUi = await evaluate(cdp, `(() => {
    const row = Array.from(document.querySelectorAll('.deadline-card .deadline-item')).find(r => r.innerText.includes('E2E nhắc deadline'));
    return { text: row?.innerText || '', hasHit: !!row?.querySelector('.deadline-hit'), cardTitle: document.querySelector('.deadline-card .sub-title')?.textContent || '' };
  })()`);
  check("deadlines: lô hiển thị quá trình còn 2 ngày, click được để nhắc", deadlineUi.text.includes("Còn 2 ngày") && deadlineUi.hasHit && deadlineUi.cardTitle.includes("Quá trình"), JSON.stringify(deadlineUi));
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.deadline-card .deadline-item')).find(r => r.innerText.includes('E2E nhắc deadline')); const hit = row?.querySelector('.deadline-hit'); if (!hit) throw new Error('deadline hit missing'); hit.click(); return true; })()`);
  await waitFor(`(document.querySelector('.chat-peer-info strong')?.textContent || '').includes('Nguyễn Thu Hà') && Array.from(document.querySelectorAll('.chat-bubble')).some(b => b.textContent.includes('[Nhắc hạn]') && b.textContent.includes('E2E nhắc deadline'))`, "deadline reminder chat", 15000);
  const chatReminder = await evaluate(cdp, `(() => { const peer = document.querySelector('.chat-peer-info strong')?.textContent || ''; const bubbles = Array.from(document.querySelectorAll('.chat-bubble')).map(b => b.textContent || ''); return { peer, hasMsg: bubbles.some(b => b.includes('[Nhắc hạn]') && b.includes('E2E nhắc deadline')), sample: bubbles.slice(-2) }; })()`);
  check("deadlines: click quá trình tự gửi nhắc vào chat cho nhân viên phụ trách", chatReminder.hasMsg && chatReminder.peer.includes("Nguyễn Thu Hà"), JSON.stringify(chatReminder));
  await click(".chat-close");
  await waitFor(`!document.querySelector('.chat-panel')`, "chat closed after deadline reminder");
  if (deadlineTaskId) await apiJson(`/shipments/SHP-261201/tasks/${deadlineTaskId}`, { method: "DELETE" });
  await clickText("#shipDetailCard .tab-btn", "Công việc & Duyệt");
  await waitFor(`!!document.querySelector('#shipDetailCard input[aria-label="Tiêu đề yêu cầu duyệt"]')`, "tasks tab after deadline check");

  // Tạo yêu cầu duyệt (staff là requester) → staff thu hồi (không thấy nút Duyệt)
  await setVal(".auth-box select", "staff");
  await sleep(300);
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

  // Workflow engine thật: upload tài liệu tự động chạy lwf-doc-check (event document.uploaded)
  const wfUploadRuns = await apiJson(`/workflow-runs?limit=20`);
  const uploadWfRun = (wfUploadRuns.body || []).find((r) => r.workflowId === "lwf-doc-check" && r.triggerEvent === "document.uploaded" && r.entityId === "SHP-261201" && r.status === "success");
  check("workflows: document upload auto-triggers doc-check workflow run (event + steps)", !!uploadWfRun && (uploadWfRun.steps || []).some((s) => s.action === "notify" && s.status === "success") && (uploadWfRun.logs || []).length >= 3, JSON.stringify({ status: uploadWfRun && uploadWfRun.status, steps: uploadWfRun && (uploadWfRun.steps || []).map((s) => s.action + ":" + s.status) }));
  const ocrRow = await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).find(r => r.innerText.includes('_e2e_upload.pdf')); return row ? { hasOcr: row.innerText.includes('OCR mô phỏng'), hasBtn: Array.from(row.querySelectorAll('button')).some(b => b.textContent.includes('Chạy lại OCR')) } : null; })()`);
  check("detail: OCR simulated fields shown on uploaded doc", !!upDoc && upDoc.ocrStatus === "done" && Array.isArray(upDoc.ocrFields) && upDoc.ocrFields.length > 0 && !!ocrRow && ocrRow.hasOcr && ocrRow.hasBtn, JSON.stringify({ ocrRow, ocrStatus: upDoc && upDoc.ocrStatus }));
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).find(r => r.innerText.includes('_e2e_upload.pdf')); Array.from(row.querySelectorAll('button')).find(b => b.textContent.includes('Chạy lại OCR')).click(); return true; })()`);
  await waitFor(`(document.querySelector('#shipDetailCard .banner-success')?.textContent || '').includes('Đã chạy lại OCR')`, "rerun OCR banner");
  check("detail: OCR rerun works", true);
  const dlCheck = await evaluate(cdp, `(async () => { const r = await fetch(${JSON.stringify(API)} + ${JSON.stringify(upDoc ? upDoc.downloadUrl : "/shipments/x")}, { headers: { Authorization: "Bearer dev-admin" } }); const txt = await r.text(); return { status: r.status, hasContent: txt.includes("E2E upload SHP-261201"), disposition: r.headers.get("content-disposition") }; })()`);
  check("detail: document download returns bytes with attachment header", dlCheck.status === 200 && dlCheck.hasContent && (dlCheck.disposition || "").includes("attachment"), JSON.stringify(dlCheck));
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).find(r => r.innerText.includes('_e2e_upload.pdf')); row.querySelector('.btn-soft-danger').click(); return true; })()`);
  await waitFor(`(document.querySelector('#shipDetailCard .banner-success')?.textContent || '').includes('Đã xoá tài liệu')`, "doc delete banner");
  await waitFor(`!Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).some(r => r.innerText.includes('_e2e_upload.pdf'))`, "doc gone");
  fs.unlinkSync(uploadPath);
  check("detail: document deleted", true);

  // OCR thật bằng Tesseract local: upload ảnh invoice PNG (fixture) → ép OCR → kiểm tra trường trích được
  const ocrFixture = path.join(__dirname, "fixtures", "ocr-invoice.png");
  const domDoc2 = await cdp.send("DOM.getDocument", { depth: -1 });
  const fileInput2 = await cdp.send("DOM.querySelector", { nodeId: domDoc2.root.nodeId, selector: '#shipDetailCard input[type="file"]' });
  await cdp.send("DOM.setFileInputFiles", { files: [ocrFixture], nodeId: fileInput2.nodeId });
  await waitFor(`(document.querySelector('#shipDetailCard .doc-upload')?.innerText || '').includes('ocr-invoice.png')`, "ocr fixture selected");
  await clickText("#shipDetailCard button", "Tải lên tài liệu");
  await waitFor(`Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).some(r => r.innerText.includes('ocr-invoice.png'))`, "ocr fixture doc row");
  const ocrRowInfo = await waitFor(`(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).find(r => r.innerText.includes('ocr-invoice.png')); if (!row) return null; return { text: row.innerText.slice(0, 600), hasTess: row.innerText.includes('OCR Tesseract (local)'), hasInvoice: row.innerText.includes('INV-E2E-001') }; })()`, "OCR Tesseract row result", 30000);
  const docApi2 = await apiJson(`/shipments/SHP-261201`);
  const ocrDoc = (docApi2.body.documents || []).find((d) => d.name === "ocr-invoice.png");
  const ocrFieldLabels = {};
  if (ocrDoc) for (const f of ocrDoc.ocrFields || []) ocrFieldLabels[f.label] = f.value;
  check("detail: OCR Tesseract local extracts invoice fields from image", !!ocrDoc && ocrDoc.ocrProvider === "tesseract" && ocrDoc.ocrStatus === "done" && ocrFieldLabels["Số hoá đơn"] === "INV-E2E-001" && ocrFieldLabels["HS Code"] === "6201.92.00" && !!ocrRowInfo && ocrRowInfo.hasTess && ocrRowInfo.hasInvoice, JSON.stringify({ provider: ocrDoc && ocrDoc.ocrProvider, fields: ocrFieldLabels, row: ocrRowInfo && { hasTess: ocrRowInfo.hasTess, hasInvoice: ocrRowInfo.hasInvoice } }));
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).find(r => r.innerText.includes('ocr-invoice.png')); row.querySelector('.btn-soft-danger').click(); return true; })()`);
  await waitFor(`(document.querySelector('#shipDetailCard .banner-success')?.textContent || '').includes('Đã xoá tài liệu')`, "ocr fixture delete banner");
  await waitFor(`!Array.from(document.querySelectorAll('#shipDetailCard .doc-row')).some(r => r.innerText.includes('ocr-invoice.png'))`, "ocr fixture doc gone");
  check("detail: OCR fixture document cleaned up", true);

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
    const reason = row.querySelector('input[aria-label="Lý do xử lý claim"]');
    if (reason) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(reason, 'Đã đối soát E2E');
      reason.dispatchEvent(new Event('input', { bubbles: true }));
      reason.dispatchEvent(new Event('change', { bubbles: true }));
    }
    Array.from(row.querySelectorAll('button')).find(b => b.textContent.includes('Đóng claim')).click();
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

  // Debit Note: tạo → sửa → xoá (mô-đun quản lý đầy đủ)
  await clickText("button", "+ Thêm Debit Note");
  await waitFor(`!!document.querySelector('#dn-code')`, "debit note modal");
  await setVal("#dn-code", "Debit Note E2E — Test");
  await setVal("#dn-vendor", "Hãng tàu E2E");
  await setVal("#dn-shipment", "SHP-261201");
  await setVal("#dn-date", "20/12/2026");
  await setVal('input[aria-label="Mã phí dòng 1"]', "OCF-40HC");
  await setVal('input[aria-label="Mô tả dòng 1"]', "Ocean freight E2E");
  await setVal('input[aria-label="Số lượng dòng 1"]', "4");
  await setVal('input[aria-label="Giá hợp đồng dòng 1"]', "80");
  await setVal('input[aria-label="Giá NCC ghi dòng 1"]', "90");
  await clickText(".modal-box button", "Tạo Debit Note");
  const dnMsg = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã tạo DN-2026') ? b.textContent : null; })()`, "debit note created");
  await waitFor(`document.querySelectorAll('.note-card').length === 4 && (document.querySelector('#dnDetailTitle')?.textContent || '').includes('Debit Note E2E — Test')`, "debit note 4th card selected");
  const dnDetail = await evaluate(cdp, `document.querySelector('#dnDetailTitle')?.closest('.card')?.innerText || ''`);
  check("audit: create debit note with computed discrepancy (4×10=40 Tr)", dnMsg.includes("lệch") && dnDetail.includes("40 Tr"), JSON.stringify({ dnMsg, has40: dnDetail.includes("40 Tr") }));
  await evaluate(cdp, `(() => { const h = document.querySelector('#dnDetailTitle').closest('.card-header'); Array.from(h.querySelectorAll('button')).find(b => b.textContent.trim() === 'Sửa').click(); return true; })()`);
  await waitFor(`!!document.querySelector('#dn-code')`, "debit note edit modal");
  await setVal("#dn-code", "Debit Note E2E — Đã sửa");
  await clickText(".modal-box button", "Lưu thay đổi");
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã cập nhật DN-2026'); })()`, "debit note updated");
  await waitFor(`(document.querySelector('#dnDetailTitle')?.textContent || '').includes('Đã sửa')`, "debit note title updated");
  check("audit: update debit note", true);
  await evaluate(cdp, `(() => { const h = document.querySelector('#dnDetailTitle').closest('.card-header'); Array.from(h.querySelectorAll('button')).find(b => b.textContent.trim() === 'Xoá').click(); return true; })()`);
  await waitFor(`!!document.querySelector('.modal-box .btn-danger')`, "debit note delete confirm");
  await click(".modal-box .btn-danger");
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã xoá Debit Note'); })()`, "debit note deleted");
  await waitFor(`document.querySelectorAll('.note-card').length === 3`, "debit notes back to 3");
  check("audit: delete debit note (admin)", true);

  // Rate card: thêm → sửa → xoá
  await clickText("button", "+ Thêm rate card");
  await waitFor(`!!document.querySelector('#rc-mode')`, "rate card modal");
  await setVal("#rc-mode", "FCL 40HC E2E");
  await setVal("#rc-effective", "Q1/2027");
  await clickText(".modal-box button", "Tạo rate card");
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã thêm rate card'); })()`, "rate card created");
  await waitFor(`document.querySelectorAll('.rate-card-row').length === 9 && Array.from(document.querySelectorAll('.rate-card-row')).some(r => r.innerText.includes('FCL 40HC E2E'))`, "rate card row visible");
  check("audit: create rate card", true);
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.rate-card-row')).find(r => r.innerText.includes('FCL 40HC E2E')); Array.from(row.querySelectorAll('button')).find(b => b.textContent.trim() === 'Sửa').click(); return true; })()`);
  await waitFor(`!!document.querySelector('#rc-mode')`, "rate card edit modal");
  await setVal("#rc-mode", "FCL 40HC E2E — Sửa");
  await clickText(".modal-box button", "Lưu thay đổi");
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã cập nhật rate card'); })()`, "rate card updated");
  await waitFor(`Array.from(document.querySelectorAll('.rate-card-row')).some(r => r.innerText.includes('FCL 40HC E2E — Sửa'))`, "rate card updated row");
  check("audit: update rate card", true);
  await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll('.rate-card-row')).find(r => r.innerText.includes('FCL 40HC E2E — Sửa')); Array.from(row.querySelectorAll('button')).find(b => b.textContent.trim() === 'Xoá').click(); return true; })()`);
  await waitFor(`!!document.querySelector('.modal-box .btn-danger')`, "rate card delete confirm");
  await click(".modal-box .btn-danger");
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã xoá rate card'); })()`, "rate card deleted");
  await waitFor(`document.querySelectorAll('.rate-card-row').length === 8`, "rate cards back to 8");
  check("audit: delete rate card (admin)", true);

  /* ---------------- Carriers ---------------- */
  await go("carriers");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 13`, "carriers");
  await clickText(".data-table tbody tr:first-child button", "Xem chẩn đoán");
  await waitFor(`!!document.querySelector('.carrier-diagnosis')`, "carrier diagnosis");
  check("carriers: 13 carriers + diagnosis panel", (await evaluate(cdp, `document.querySelectorAll('.score-row').length`)) === 4);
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

  // CSV danh bạ: xuất + nhập
  await clickText("button", "Xuất CSV");
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã xuất danh bạ'); })()`, "contacts export banner");
  check("contacts: export CSV works", true);
  const csvContent = "name,group,contactName,title,phone,email,zalo,address,tags,notes,relatedShipments\nCông ty E2E CSV,customer,Nguyễn CSV,Giám đốc,0909 111 222,e2e-csv@example.com,,Hà Nội,E2E;CSV,Ghi chú CSV,SHP-261201\n";
  await evaluate(cdp, `(() => { const input = document.querySelector('input[aria-label="Tệp CSV liên hệ"]'); const file = new File([${JSON.stringify(csvContent)}], "e2e-contacts.csv", { type: "text/csv" }); const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
  const impMsg = await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã nhập CSV') ? b.textContent : null; })()`, "contacts import banner");
  check("contacts: CSV import creates contact (1 thêm)", impMsg.includes("1 thêm") && impMsg.includes("0 bỏ qua"), impMsg);
  await setVal(".toolbar-search", "Công ty E2E CSV");
  await waitFor(`Array.from(document.querySelectorAll('.data-table tbody tr')).some(r => r.innerText.includes('Công ty E2E CSV'))`, "imported contact visible");
  await setVal(".toolbar-search", "");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 18`, "contacts 18 after import");
  check("contacts: imported contact shown in list", true);
  // dọn: xoá mềm liên hệ CSV
  await setVal(".toolbar-search", "Công ty E2E CSV");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 1 && document.querySelector('.data-table tbody tr').innerText.includes('Công ty E2E CSV')`, "filtered CSV contact");
  await click('.data-table tbody tr:first-child .row-actions .btn-soft-danger');
  await waitFor(`!!document.querySelector('.modal-box .btn-danger')`, "csv contact delete confirm");
  await click('.modal-box .btn-danger');
  await waitFor(`(() => { const b = document.querySelector('.banner-success'); return b && b.textContent.includes('Đã xoá liên hệ'); })()`, "csv contact deleted");
  await setVal(".toolbar-search", "");
  await waitFor(`document.querySelectorAll('.data-table tbody tr').length === 17`, "contacts back to 17 after CSV test");

  /* ---------------- Workflows ---------------- */
  await go("workflows");
  await waitFor(`document.querySelectorAll('.wf-card').length >= 9`, "workflows");

  // Gmail connector (chưa cấu hình trong E2E — backend/.env không có Gmail): card hiển thị hướng dẫn, nút bị disable
  const gmailStatus = await apiJson("/email/status");
  await waitFor(`!!document.querySelector('.gmail-card') && (document.querySelector('.gmail-card')?.innerText || '').includes('Chưa cấu hình Gmail')`, "gmail card unconfigured", 12000);
  const gmailUi = await evaluate(cdp, `({ text: document.querySelector('.gmail-card')?.innerText || '', buttons: Array.from(document.querySelectorAll('.gmail-card button')).map((b) => ({ t: b.innerText, d: b.disabled })), hasDocsHint: (document.querySelector('.gmail-card')?.innerText || '').includes('docs/GMAIL.md') })`);
  check("gmail: status unconfigured + UI setup card visible with docs hint & disabled actions", gmailStatus.status === 200 && gmailStatus.body.configured === false && gmailStatus.body.authMode === "" && gmailUi.hasDocsHint && gmailUi.buttons.length >= 2 && gmailUi.buttons.every((b) => b.d), JSON.stringify({ status: gmailStatus.body, buttons: gmailUi.buttons }));
  const gmailIntake = await apiJson("/email/intake");
  const gmailSyncResp = await evaluate(cdp, `fetch('/api/email/sync', { method: 'POST', headers: { Authorization: 'Bearer dev-staff' } }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))`);
  check("gmail: unconfigured sync returns 503 + intake endpoint returns list", gmailIntake.status === 200 && Array.isArray(gmailIntake.body) && gmailSyncResp.status === 503 && String(gmailSyncResp.body && gmailSyncResp.body.detail).includes("Chưa cấu hình Gmail"), JSON.stringify({ intakeStatus: gmailIntake.status, syncStatus: gmailSyncResp.status }));
  const beforeToggle = await evaluate(cdp, `document.querySelector('.wf-card .switch').getAttribute('aria-checked')`);
  await click('.wf-card .switch');
  await waitFor(`(() => { const b = document.querySelector('.wf-card .banner-success'); return b && b.textContent.includes('quy trình'); })()`, "workflow toggle banner");
  await waitFor(`document.querySelector('.wf-card .switch').getAttribute('aria-checked') !== ${JSON.stringify(beforeToggle)}`, "workflow switch flips");
  const afterToggle = await evaluate(cdp, `document.querySelector('.wf-card .switch').getAttribute('aria-checked')`);
  check("workflows: toggle mutation (admin) flips active", beforeToggle !== afterToggle, `${beforeToggle} → ${afterToggle}`);
  await clickText(".wf-card:first-child button", "Chạy thử");
  const runMsg = await waitFor(`(() => { const b = document.querySelector('.wf-card .banner-success'); return b && b.textContent.includes('Đã chạy thử') ? b.textContent : null; })()`, "workflow run banner");
  check("workflows: run-test mutation", runMsg.includes("lượt hôm nay"), runMsg);

  const wfRuns = await apiJson(`/workflow-runs?limit=10`);
  const manualRun = (wfRuns.body || []).find((r) => r.triggerEvent === "manual" && r.status === "success" && (r.steps || []).length >= 2 && (r.logs || []).length >= 2);
  check("workflows: manual run executes real steps & persists run history", !!manualRun && (manualRun.steps || []).some((s) => s.action === "notify" && s.status === "success") && manualRun.triggeredBy, JSON.stringify({ id: manualRun && manualRun.id, workflow: manualRun && manualRun.workflowId, steps: manualRun && (manualRun.steps || []).map((s) => s.action + ":" + s.status) }));
  await waitFor(`!!document.querySelector('.wf-card .wf-run') && (document.querySelector('.wf-card .wf-run')?.innerText || '').includes('Chạy thử')`, "workflow real run history UI", 12000);
  check("workflows: real run history rendered in workflow card", true);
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
  await waitFor(`(() => { const sel = document.querySelector('.vt-row.selected')?.id || ''; const title = document.querySelector('#shipDetailTitle')?.textContent || ''; return sel.length > 0 && title.includes(sel.replace('ship-row-', '')) && !!document.querySelector('#shipDetailCard'); })()`, "ArrowDown selects first row + opens detail");
  const sel1 = await evaluate(cdp, `document.querySelector('.vt-row.selected')?.id || ''`);
  await press("ArrowDown", 40);
  await waitFor(`(() => { const sel = document.querySelector('.vt-row.selected')?.id || ''; const title = document.querySelector('#shipDetailTitle')?.textContent || ''; return sel !== ${JSON.stringify(sel1)} && sel.length > 0 && title.includes(sel.replace('ship-row-', '')); })()`, "ArrowDown moves selection & detail loaded");
  const sel2 = await evaluate(cdp, `({ id: document.querySelector('.vt-row.selected')?.id || '', detailOpen: !!document.querySelector('#shipDetailCard'), title: document.querySelector('#shipDetailTitle')?.textContent || '' })`);
  check("quality: keyboard ArrowDown selects row + moves selection, detail panel follows", sel2.id !== sel1 && sel2.detailOpen && sel2.title.includes(sel2.id.replace('ship-row-', '')), JSON.stringify({ sel1, sel2 }));

  /* ---------------- Dashboard dark/light + screenshot ---------------- */
  await go("dashboard");
  await waitFor(`document.querySelectorAll('.kpi-card').length === 4`, "dashboard back");

  // Notifications: chuông + panel + đọc tất cả
  const notifBefore = await evaluate(cdp, `({ count: document.querySelector('.notif-count')?.textContent || '', hasBtn: !!document.querySelector('.notif-btn') })`);
  check("notifications: bell shows unread badge", notifBefore.hasBtn && Number(notifBefore.count) >= 1, JSON.stringify(notifBefore));
  await click(".notif-btn");
  await waitFor(`!!document.querySelector('.notif-panel') && document.querySelectorAll('.notif-item').length >= 1`, "notif panel");
  await clickText(".notif-head button", "Đọc tất cả");
  await waitFor(`!document.querySelector('.notif-count') && document.querySelectorAll('.notif-item.is-unread').length === 0`, "notifications all read");
  const notifApi = await apiJson("/notifications");
  check("notifications: read-all marks all read (UI + API)", Array.isArray(notifApi.body) && notifApi.body.length >= 3 && notifApi.body.every((n) => n.read === true), JSON.stringify({ count: Array.isArray(notifApi.body) ? notifApi.body.length : -1 }));
  await shot("notifications-light");
  await click(".notif-btn");
  await waitFor(`!document.querySelector('.notif-panel')`, "notif panel closed");

  // Thông báo realtime SSE: chờ stream sẵn sàng, rồi tạo yêu cầu duyệt bằng token staff → admin nhận thông báo ngay
  await waitFor(`window.__tunforwarderSseReady === true`, "SSE stream ready", 8000);
  const sseTrigger = await evaluate(cdp, `fetch('/api/shipments/SHP-261204/approvals', { method: 'POST', headers: { Authorization: 'Bearer dev-staff', 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Duyệt realtime SSE', level: 1 }) }).then((r) => r.status)`);
  await waitFor(`!!document.querySelector('.notif-count') && Number(document.querySelector('.notif-count').textContent) >= 1`, "SSE realtime unread badge", 4000);
  const sseInfo = await evaluate(cdp, `({ count: document.querySelector('.notif-count')?.textContent || '' })`);
  check("notifications: SSE pushes new notification in realtime (bell updates without refresh)", sseTrigger === 201 && Number(sseInfo.count) >= 1, JSON.stringify({ triggerStatus: sseTrigger, count: sseInfo.count }));
  await click(".notif-btn");
  await waitFor(`!!document.querySelector('.notif-panel') && Array.from(document.querySelectorAll('.notif-item')).some((n) => (n.innerText || '').includes('Yêu cầu duyệt mới') && (n.innerText || '').includes('Duyệt realtime SSE'))`, "SSE notif in panel", 5000);
  check("notifications: SSE notification content shown in panel", true);
  await clickText(".notif-head button", "Đọc tất cả");
  await waitFor(`!document.querySelector('.notif-count')`, "SSE notif marked read");
  await click(".notif-btn");
  await waitFor(`!document.querySelector('.notif-panel')`, "notif panel closed after SSE");

  // Quote workbench: tạo quote qua API → list → detail/preview → gợi ý C/O theo tuyến
  const quoteResp = await evaluate(cdp, `fetch('/api/quotes', { method: 'POST', headers: { Authorization: 'Bearer dev-admin', 'Content-Type': 'application/json' }, body: JSON.stringify({ customer: 'Công ty E2E Quote', salesName: 'Admin', salesInitials: 'ADM', incoterm: 'FOB', mode: 'FCL', origin: 'Việt Nam', originPortCode: 'VNHPH', destination: 'Singapore', destinationPortCode: 'SGSIN', carrier: 'Maersk', validUntil: '31/12/2027', currency: 'VND', vatRate: 8, lines: [{ segment: 'freight', description: 'Ocean freight', qty: 1, unit: 'Cont', currency: 'VND', unitPrice: 1000000, responsibility: 'seller' }] }) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))`);
  check("quote: tạo báo giá qua API", quoteResp.status === 201 && quoteResp.body && quoteResp.body.id && quoteResp.body.totalVnd > 0, JSON.stringify({ status: quoteResp.status, id: quoteResp.body && quoteResp.body.id }));
  const e2eQuoteId = quoteResp.body && quoteResp.body.id;
  if (e2eQuoteId) {
    await go("quotes");
    await waitFor(`Array.from(document.querySelectorAll('.data-table tbody tr')).some(r => r.innerText.includes('Công ty E2E Quote'))`, "quote list row");
    await evaluate(cdp, `document.querySelector('a[href="/quotes/${e2eQuoteId}"]').click(), true`);
    await waitFor(`!!document.querySelector('.quote-print') && (document.querySelector('.quote-print')?.innerText || '').includes('Công ty E2E Quote')`, "quote workbench preview");
    await waitFor(`(document.querySelector('.doc-suggestions, .quote-page')?.innerText || '').includes('Form D')`, "quote route CO Form D");
    const quotePreview = await evaluate(cdp, `({ print: !!document.querySelector('.quote-print'), id: document.querySelector('.page-title')?.textContent || '', matrix: !!document.querySelector('.quote-incoterm-matrix') })`);
    check("quote: detail/preview + gợi ý C/O Form D", quotePreview.print && quotePreview.id.includes('QT-') && quotePreview.matrix, JSON.stringify(quotePreview));
    // Form interaction: thêm dòng phí, đổi Incoterm, lưu, reload và kiểm tra còn dữ liệu
    const rowsBefore = await evaluate(cdp, `document.querySelectorAll('.quote-lines-table tbody tr').length`);
    await clickText(".quote-page button", "Thêm dòng");
    await waitFor(`document.querySelectorAll('.quote-lines-table tbody tr').length === ${rowsBefore + 1}`, "quote add line");
    await setVal('.quote-lines-table tbody tr:last-child input[aria-label="Description"]', "E2E phụ phí");
    await setVal('.quote-lines-table tbody tr:last-child input[aria-label="Unit price"]', "123000");
    await setVal('.quote-page select[aria-label="Incoterm"]', "CIF");
    await clickText(".quote-page button", "Lưu");
    await waitFor(`(document.querySelector('.quote-print')?.innerText || '').includes('E2E phụ phí') && (document.querySelector('.quote-print')?.innerText || '').includes('CIF')`, "quote form saved preview");
    await navigate(cdp, BASE + "/quotes/" + e2eQuoteId);
    await waitFor(`(document.querySelector('.quote-print')?.innerText || '').includes('E2E phụ phí')`, "quote reload persisted");
    await waitFor(`(document.querySelector('.quote-incoterm-matrix')?.innerText || '').includes('CIF')`, "quote matrix CIF after reload");
    check("quote: form interaction add line/incoterm/save/reload", true);
    const linkResp = await apiJson('/public-links', { method: 'POST', body: JSON.stringify({ kind: 'quote', targetId: e2eQuoteId }) });
    check("portal: tạo link khách cho quote", linkResp.status === 201 && linkResp.body.token && linkResp.body.url.startsWith('/portal/'), JSON.stringify({ status: linkResp.status }));
    if (linkResp.body.token) {
      await navigate(cdp, BASE + linkResp.body.url);
      await waitFor(`(document.querySelector('.public-main')?.innerText || '').includes('Công ty E2E Quote')`, "public portal quote");
      check("portal: public quote view", true);
    }
    await navigate(cdp, BASE + "/dashboard");
    await waitFor(`document.querySelectorAll('.kpi-card').length === 4`, "dashboard after portal");
  }

  // Đăng xuất → /login → đăng nhập lại bằng staff (gõ tay)
  await clickText(".auth-box button", "Đăng xuất");
  await waitFor(`location.pathname === '/login' && !!document.querySelector('#login-username')`, "login after logout");
  const afterLogout = await evaluate(cdp, `({ path: location.pathname, emptyUser: (document.querySelector('#login-username')?.value || '') === '', emptyPw: (document.querySelector('#login-password')?.value || '') === '' })`);
  check("login: đăng xuất → về /login, form trống", afterLogout.path === "/login" && afterLogout.emptyUser && afterLogout.emptyPw, JSON.stringify(afterLogout));
  await setVal('#login-username', "user");
  await setVal('#login-password', "123456");
  await evaluate(cdp, `document.querySelector('.login-form').requestSubmit()`);
  await waitFor(`location.pathname === '/dashboard' && (document.querySelector('.auth-box select')?.value === 'staff')`, "staff logged in");
  const staffDash = await evaluate(cdp, `({ badge: document.querySelector('.auth-box .badge-demo')?.textContent || '', text: document.querySelector('.auth-box')?.innerText || '' })`);
  check("login: đăng nhập user/123456 → vai trò Nhân viên", staffDash.badge.includes("Nhân viên") && staffDash.text.includes("Nguyễn Thu Hà"), JSON.stringify(staffDash));

  // Staff không thấy link Người dùng & /users báo không có quyền (API 403)
  const staffNav = await evaluate(cdp, `({ users: !!document.querySelector('.nav-item[href="/users"]'), quotes: !!document.querySelector('.nav-item[href="/quotes"]') })`);
  await navigate(cdp, BASE + "/users");
  await waitFor(`(document.querySelector('.page')?.innerText || '').includes('Không có quyền truy cập')`, "staff users forbidden");
  const staff403 = await evaluate(cdp, `fetch(${JSON.stringify(API)} + '/users', { headers: { Authorization: 'Bearer dev-staff' } }).then((r) => r.status)`);
  check("users: staff has no nav link, /users forbidden (API 403)", !staffNav.users && !staffNav.quotes && staff403 === 403, JSON.stringify({ nav: staffNav, status: staff403 }));
  await go("dashboard");
  await waitFor(`document.querySelectorAll('.kpi-card').length === 4`, "dashboard back after staff users check");

  await click(".theme-btn");
  await sleep(350);
  const darkInfo = await evaluate(cdp, `({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor })`);
  check("theme: toggle to dark", darkInfo.theme === "dark" && darkInfo.bg === "rgb(15, 19, 24)", JSON.stringify(darkInfo));
  await shot("dashboard-dark");
  await click(".theme-btn");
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
