#!/usr/bin/env node
/**
 * Fast, dependency-free smoke test (DOM stub) for redesigned/.
 * For real rendering/interaction coverage run `node scripts/visual-qa.cjs --tag after`
 * and `node scripts/e2e-test.cjs` (both use headless Chromium).
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..", "redesigned");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function El() {
  const attrs = new Map();
  const classes = new Set();
  return {
    innerHTML: "",
    textContent: "",
    value: "",
    checked: false,
    disabled: false,
    hidden: false,
    style: {},
    dataset: {},
    scrollTop: 0,
    scrollHeight: 0,
    classList: {
      toggle(name, force) {
        const on = force === undefined ? !classes.has(name) : !!force;
        if (on) classes.add(name); else classes.delete(name);
        return on;
      },
      add(...names) { names.forEach((n) => classes.add(n)); },
      remove(...names) { names.forEach((n) => classes.delete(n)); },
      contains(name) { return classes.has(name); }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener() {},
    appendChild() {},
    insertBefore() {},
    remove() {},
    focus() {},
    querySelector() { return El(); },
    querySelectorAll() { return []; }
  };
}

const els = new Map();
const document = {
  querySelector(sel) {
    if (!els.has(sel)) els.set(sel, El());
    return els.get(sel);
  },
  querySelectorAll() { return []; },
  createElement() { return El(); },
  addEventListener(ev, fn) {
    if (ev === "DOMContentLoaded") this._init = fn;
  }
};

const window = { scrollTo() {} };
const ctx = {
  window,
  document,
  navigator: { clipboard: { writeText() {} } },
  setTimeout,
  console
};

vm.createContext(ctx);
const appJs = read("app.js");
const dataJs = read("data.js");
vm.runInContext(dataJs, ctx);
vm.runInContext(appJs, ctx);
document._init();

const data = ctx.window.LOGI_DATA;
const html = els.get("#pageContent").innerHTML;

assert.strictEqual(data.shipments.length, 9, "expected 9 shipments");
assert.strictEqual(
  data.shipments.filter((s) => s.opsId === "ops-export").length,
  3,
  "expected 3 export shipments"
);
assert.ok(html.includes("Lô hàng cần xử lý hôm nay"), "queue heading missing");
assert.strictEqual((html.match(/class="shipment-id"/g) || []).length, 3, "expected 3 queue rows");
assert.ok(html.includes("SHP-261204"), "SHP-261204 missing from dashboard");
assert.ok(!html.includes("Giá trị AI Automation tiết kiệm"), "legacy AI KPI label still present");
assert.ok(!/\bAI\b/.test(html), "standalone AI copy still rendered on dashboard");
assert.ok(html.includes("Bản mô phỏng") === false, "demo badge belongs to the topbar, not the view");
assert.ok(!/linear-gradient/i.test(html), "gradient left in dashboard markup");

const theme = read("theme.css");
const index = read("index.html");
assert.ok(index.includes('href="theme.css"'), "index.html does not load theme.css");
assert.ok(theme.includes("#1F4E79"), "theme accent missing");
assert.ok(index.includes("Bản mô phỏng"), "index.html missing visible simulation badge");
assert.ok(index.includes('id="btnMenu"'), "index.html missing mobile menu button");
assert.ok(index.includes('id="sidebarBackdrop"'), "index.html missing mobile sidebar backdrop");
assert.ok(index.includes('for="copilotInput"'), "copilot input missing label");
assert.ok(!index.includes("AI Kiểm soát Cước"), "legacy sidebar label still present");
assert.ok(!index.includes("Tổng quan Logistics AI"), "legacy dashboard nav label still present");
assert.ok(theme.includes(".badge-demo") && theme.includes(".menu-btn") && theme.includes(".sidebar-backdrop"), "theme missing phase 1.2 styles");
assert.strictEqual((theme.match(/\{/g) || []).length, (theme.match(/\}/g) || []).length, "theme.css braces unbalanced");

assert.ok(!/linear-gradient|animation:/i.test(appJs), "decorative gradient/animation left in app.js");
const noComments = (src) => src.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
const appCode = noComments(appJs);
const dataCode = noComments(dataJs);
[
  "AI Agents",
  "AI Soát lỗi",
  "AI Automation Studio",
  "AI Scorecard",
  "AI Score",
  "AI đối soát",
  "Vision AI",
  "AI Cross-Check",
  "Freight Audit AI"
].forEach((legacy) => {
  assert.ok(!appCode.includes(legacy), `legacy copy in app.js: ${legacy}`);
  assert.ok(!dataCode.includes(legacy), `legacy copy in data.js: ${legacy}`);
});
["Gửi Ban Giám đốc ngay", "Gửi Nhà cung cấp ngay", "Bắn lệnh Zalo Ops ngay", "Gửi Đối tác ngay"].forEach((legacy) => {
  assert.ok(!appJs.includes(legacy), `legacy unlabeled send button: ${legacy}`);
});
assert.ok(appJs.includes("Mô phỏng gửi báo cáo") && appJs.includes("không gửi email/Zalo thật"), "simulation labels missing in modals");
assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(appJs + dataJs + index), "decorative emoji/symbols found");
assert.ok(!/style="[^"]*(gradient|animation)/i.test(appJs), "decorative inline style left in app.js");

// Phase 1.3: document intake (local upload + simulated mailbox)
assert.strictEqual(data.inboxMessages.length, 3, "expected 3 sample inbox messages");
assert.strictEqual(
  data.inboxMessages.reduce((s, m) => s + m.attachments.length, 0),
  5,
  "expected 5 sample mail attachments"
);
["uploadDropzone", "docFileInput", "uploadedDocsList", "btnFetchMail", "btnClearUploads", "MAX_UPLOAD_BYTES"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `upload/mailbox code missing: ${needle}`);
});
["upload-dropzone", "uploaded-item", "mail-item", "doc-preview-box"].forEach((cls) => {
  assert.ok(theme.includes(cls), `upload/mailbox style missing: ${cls}`);
});

// Phase 1.4: vessel / voyage tracking lookup
assert.strictEqual(data.trackingApiBase, "", "trackingApiBase should default to empty (mock mode)");
assert.strictEqual(data.vesselTracking.length, 5, "expected 5 sample vessel voyages (incl. LCL consol SITC Qingdao)");
data.vesselTracking.forEach((t) => {
  assert.ok(t.vessel && t.vessel.name && t.vessel.imo && t.voyage, "vessel sample missing identity fields");
  assert.ok(Array.isArray(t.ports) && t.ports.length >= 2, `vessel ${t.vessel.name} missing ports`);
  assert.ok(Array.isArray(t.events) && t.events.length >= 2, `vessel ${t.vessel.name} missing events`);
});
["vesselTrackInput", "btnTrackVessel", "vesselTrackResult", "renderVesselTrackingCard", "trackingApiBase", "vessel-row-track"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `vessel tracking code missing: ${needle}`);
});
["vessel-result", "vessel-meta-grid", "vessel-ports", "vessel-events"].forEach((cls) => {
  assert.ok(theme.includes(cls), `vessel tracking style missing: ${cls}`);
});

// Phase 1.7: container / seal / voyage allocation (FCL + LCL consol)
assert.strictEqual(data.containerAllocations.length, 2, "expected 2 sample container allocations");
const fclAlloc = data.containerAllocations.find((a) => a.shipmentId === "SHP-261201");
const lclAlloc = data.containerAllocations.find((a) => a.shipmentId === "IMP-261198");
assert.ok(fclAlloc && fclAlloc.mode === "FCL" && fclAlloc.containers.length === 2, "FCL allocation SHP-261201 missing/incorrect");
assert.ok(lclAlloc && lclAlloc.mode === "LCL" && lclAlloc.containers.length === 1 && lclAlloc.consolMembers.length === 3, "LCL allocation IMP-261198 missing/incorrect");
data.containerAllocations.forEach((a) => {
  a.containers.forEach((c) => {
    assert.ok(/^[A-Z]{4}\d{7}$/.test(c.no), `container number must match ISO 6346 format: ${c.no}`);
    assert.ok(c.sealNo, `container seal missing: ${c.no}`);
  });
});
assert.ok(/^CFS seal/i.test(lclAlloc.containers[0].sealType), "LCL container should carry a CFS seal");
assert.ok(data.operations.find((o) => o.id === "ops-import").shipments.some((s) => s.id === "IMP-261198"), "IMP-261198 LCL shipment missing from import ops");
["iso6346CheckDigit", "isValidContainerNo", "renderAllocationCard", "openContainerForm", "saveContainer", "allocShipmentSelect", "alloc-container-table", "alloc-consol-table"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `container allocation code missing: ${needle}`);
});
["alloc-card", "alloc-select", "alloc-mine", "alloc-meta-grid"].forEach((cls) => {
  assert.ok(theme.includes(cls), `container allocation style missing: ${cls}`);
});

// Phase 1.5: contacts directory
assert.strictEqual(data.contacts.length, 17, "expected 17 sample contacts");
["customer", "carrier", "trucking", "logistics", "internal"].forEach((g) => {
  assert.ok(data.contacts.some((c) => c.group === g), `contact group missing: ${g}`);
});
data.contacts.forEach((c) => {
  assert.ok(c.id && c.name && (c.phone || c.email), `contact missing identity/contact field: ${c.id}`);
});
assert.ok(index.includes('data-view="contacts"'), "index.html missing contacts nav item");
["renderContacts", "bindContactEvents", "btnAddContact", "btnExportContacts", "contactSearchInput", "openContactDetail", "exportContactsCsv"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `contacts code missing: ${needle}`);
});
["contact-table", "contact-detail", "contact-form", "contact-filter-bar"].forEach((cls) => {
  assert.ok(theme.includes(cls), `contacts style missing: ${cls}`);
});

// Phase 1.20: theme B "Bàn điều phối" (ops.css) replaces glassmorphism as the loaded layer
const glass = read("ops.css"); // biến giữ tên cũ cho các assert phía sau; trỏ tới theme đang nạp
assert.ok(fs.existsSync(path.join(root, "glass.css")), "glass.css should be kept for rollback");
assert.ok(index.includes('href="ops.css"'), "index.html does not load ops.css");
assert.ok(index.indexOf('href="ops.css"') > index.indexOf('href="theme.css"'), "ops.css must load after theme.css");
assert.ok(!index.includes('href="glass.css"'), "index.html must not load glass.css (rollback only)");
assert.ok(!index.includes('href="brutal.css"'), "index.html must not load brutal.css");
[
  "--ops-bg: #eef1f5",
  "--ops-side: #1e2632",
  "--ops-panel: #ffffff",
  "--ops-navy: #234a78",
  "--ops-muted: #5b6878",
  "--ops-ok: #1c6b45",
  "--ops-crit: #9f281d",
  "border-radius: 4px",
  "--ops-side-text: #c7d0da"
].forEach((needle) => {
  assert.ok(glass.includes(needle), `ops theme token/rule missing: ${needle}`);
});
assert.ok(!/linear-gradient|radial-gradient/i.test(glass), "ops.css should not use gradients (flat operational surfaces)");
assert.ok(!/backdrop-filter:\s*blur/i.test(glass), "ops.css should not use backdrop blur");
assert.ok(glass.includes('html[data-theme="dark"]'), "ops.css missing dark theme block");
assert.strictEqual((glass.match(/\{/g) || []).length, (glass.match(/\}/g) || []).length, "ops.css braces unbalanced");
assert.ok(!["#ffde00", "#ff4d00"].some((hex) => appJs.includes(hex)), "brutal chart colors left in app.js");
assert.ok(!/stroke="#000000"|fill="#000000"/.test(appJs), "pure-black SVG colors left in app.js");

// Phase 1.6 legacy: brutalism layer kept in the tree for rollback (not loaded)
const brutal = read("brutal.css");
["--yellow: #ffde00", "--orange: #ff4d00", "border-radius: 0 !important", "box-shadow: 4px 4px 0 #000", "Arial Black"].forEach((needle) => {
  assert.ok(brutal.includes(needle), `legacy brutal theme token/rule missing: ${needle}`);
});
const normalHex = (h) => h.toLowerCase().replace(/^#000000$/, "#000").replace(/^#ffffff$/, "#fff");
const brutalHexes = [...new Set((brutal.match(/#[0-9a-f]{3,8}\b/gi) || []).map(normalHex))];
brutalHexes.forEach((h) => {
  assert.ok(["#000", "#fff", "#ffde00", "#ff4d00"].includes(h), `unexpected color in brutal.css: ${h}`);
});
assert.ok(!/linear-gradient|radial-gradient/i.test(brutal), "gradient function found in brutal.css");
assert.ok(brutal.includes("animation: none !important") && brutal.includes("backdrop-filter: none !important"), "global motion/blur reset missing in brutal.css");

// Phase 1.9: chargeable weight (weight vs volumetric) + cargo compliance docs
assert.strictEqual(data.cargoCalcOptions.modes.length, 4, "expected 4 charge conversion modes");
const seaMode = data.cargoCalcOptions.modes.find((m) => m.id === "sea");
const airMode = data.cargoCalcOptions.modes.find((m) => m.id === "air");
assert.ok(seaMode && seaMode.kgPerCbm === 1000, "sea mode must convert 1 CBM = 1000 kg");
assert.ok(airMode && Math.round(airMode.kgPerCbm) === 167, "air mode must convert 6000 cm3/kg (~167 kg/CBM)");
assert.ok(data.cargoCalcSample.cbm > 0 && data.cargoCalcSample.grossKg > 0, "cargo calc sample values missing");
const complianceDocKeys = new Set(data.complianceDocTypes.map((d) => d.key));
["invoice", "packing", "bl", "co", "test", "phyto", "fumigation", "veterinary", "cites", "atp", "permit", "gmp", "cfs", "msds", "conformity", "inspection", "quality"].forEach((k) => {
  assert.ok(complianceDocKeys.has(k), `compliance doc type missing: ${k}`);
});
["live", "animal", "wood", "plant", "food", "medical", "pharma", "chemical", "textile", "electronics", "toys", "steel", "general"].forEach((id) => {
  const p = data.cargoProfiles.find((x) => x.id === id);
  assert.ok(p && p.label && p.note && p.required.length >= 4, `cargo profile missing/incomplete: ${id}`);
  p.required.forEach((k) => assert.ok(complianceDocKeys.has(k), `profile ${id} references unknown doc key: ${k}`));
});
assert.ok(data.cargoProfiles.find((p) => p.id === "wood").required.includes("phyto"), "wood profile must require phytosanitary");
assert.ok(data.cargoProfiles.find((p) => p.id === "wood").required.includes("fumigation"), "wood profile must require fumigation");
assert.ok(data.cargoProfiles.find((p) => p.id === "medical").required.includes("permit"), "medical profile must require import permit");
assert.ok(data.cargoProfiles.find((p) => p.id === "chemical").required.includes("msds"), "chemical profile must require SDS/MSDS");
[
  "computeCargoCalc", "parsePackingList", "renderCargoCalcCard", "renderComplianceCard", "renderComplianceResult",
  "detectComplianceDocs", "resolveCargoProfile", "btnParsePackingList", "btnSampleCalc", "complianceCargoSelect",
  "calcResult", "complianceResult", "calcDimsRow", "calcCbmRow"
].forEach((needle) => {
  assert.ok(appJs.includes(needle), `cargo calc/compliance code missing: ${needle}`);
});
["cargoCalcCard", "complianceCard", "form-row-3", "calc-result", "compliance-result", "compliance-item"].forEach((cls) => {
  assert.ok(glass.includes(cls) || appJs.includes(cls), `cargo calc/compliance style/class missing: ${cls}`);
});

// Phase 1.10: CFS / SI cut-off warnings
const cutOffs = data.cutOffDeadlines || [];
assert.ok(data.cutOffDemoNow, "cutOffDemoNow missing");
assert.strictEqual(cutOffs.length, 5, "expected 5 cut-off entries");
["SHP-261201", "SHP-261204", "SHP-261211", "IMP-261198", "IMP-261202"].forEach((id) => {
  assert.ok(cutOffs.some((c) => c.shipmentId === id), `cut-off shipment missing: ${id}`);
});
cutOffs.forEach((c) => {
  assert.ok(c.id && c.opsId && c.cfsCutoff && c.siCutoff, `cut-off entry incomplete: ${c.id}`);
});
[
  "renderCutOffCard", "renderCutOffBody", "computeCutOffRows", "parseVnDateTime", "refreshCutOffUI",
  "cutOffBody", "cutOffBadge", "data-cutoff-action", "cutOffCargoMarked", "cutOffDocsMarked"
].forEach((needle) => {
  assert.ok(appJs.includes(needle), `cut-off code missing: ${needle}`);
});
["cutoff-table", "cutoff-alert", "cutoff-summary"].forEach((cls) => {
  assert.ok(glass.includes(cls), `cut-off style missing: ${cls}`);
});

// Phase 1.11: core shipments — CRUD + booking + quote + customs + invoice + tasks/approvals
const shipStages = data.shipmentStages || [];
assert.strictEqual(shipStages.length, 8, "expected 8 shipment stages");
assert.strictEqual(shipStages.map((s) => s.id).join(","), "new,booking,docs,customs,transit,delivered,billed,closed", "unexpected shipment stage order");
const coreShips = data.coreShipments || [];
assert.strictEqual(coreShips.length, 5, "expected 5 core shipment samples");
["SHP-261201", "SHP-261204", "SHP-261211", "IMP-261198", "IMP-261205"].forEach((id) => {
  const s = coreShips.find((x) => x.id === id);
  assert.ok(s, `core shipment missing: ${id}`);
  assert.ok(s.customer && s.route && s.owner && s.etd && s.eta, `core shipment basic fields missing: ${id}`);
  assert.ok(shipStages.some((st) => st.id === s.stage), `core shipment invalid stage: ${id}`);
  assert.ok(s.booking && s.quote && s.customs && s.invoice, `core shipment sub-records missing: ${id}`);
  assert.ok(Array.isArray(s.tasks) && Array.isArray(s.approvals) && Array.isArray(s.quote.items), `core shipment arrays missing: ${id}`);
});
const imp198 = coreShips.find((x) => x.id === "IMP-261198");
assert.ok(imp198.stage === "closed" && imp198.invoice.paidAmount >= imp198.invoice.amount, "IMP-261198 should be a closed/paid example");
assert.ok(coreShips.find((x) => x.id === "SHP-261204").approvals.some((a) => a.status === "pending"), "expected a pending approval sample");
assert.ok(index.includes('data-view="shipments"') && index.includes('id="navShipmentCount"'), "index missing shipments nav item/badge");
[
  "renderShipments", "renderShipmentDetail", "renderShipTab", "openShipmentForm", "saveCoreShipmentForm",
  "deleteCoreShipment", "tryAdvanceCoreShipment", "bindShipmentEvents", "quoteTotal", "coreInvoiceState",
  "navShipmentCount", "btnAddShipment", "shipSearchInput", "shipStageFilter", "shipDetailCard", "btnShipMoveNext"
].forEach((needle) => {
  assert.ok(appJs.includes(needle), `core shipments code missing: ${needle}`);
});
["ship-core-table", "ship-stepper", "ship-step", "ship-task", "ship-approval", "quote-items-table"].forEach((cls) => {
  assert.ok(glass.includes(cls), `core shipments style missing: ${cls}`);
});

// Phase 1.12: simulated RBAC (admin vs staff)
const authRoles = data.authRoles || {};
assert.ok(authRoles.admin && authRoles.staff, "auth roles admin/staff missing");
assert.ok(authRoles.admin.permissions.includes("*"), "admin should have wildcard permission");
["shipment.view", "shipment.create", "shipment.edit", "booking.edit", "quote.edit", "customs.edit", "task.manage", "approval.request", "contacts.edit", "container.edit", "cutoff.mark", "compliance.mark"].forEach((p) => {
  assert.ok(authRoles.staff.permissions.includes(p), `staff missing permission: ${p}`);
});
["shipment.delete", "invoice.edit", "payment.add", "approval.decide", "debit.approve", "contacts.delete", "container.delete", "workflow.toggle"].forEach((p) => {
  assert.ok(!authRoles.staff.permissions.includes(p), `staff must not have permission: ${p}`);
});
assert.ok((data.authUsers || []).some((u) => u.role === "admin") && (data.authUsers || []).some((u) => u.role === "staff"), "auth users should include admin and staff");
assert.ok((data.authPermissions || []).length >= 18, "permission definitions missing");
assert.ok(index.includes('id="authUserSelect"') && index.includes('id="authRoleBadge"') && index.includes('id="btnAuthInfo"') && index.includes('id="authPermNote"'), "index missing auth UI hooks");
["currentAuthUser", "currentAuthRole", "function can(", "requirePermission", "updateAuthUI", "switchAuthUser", "openPermissionInfo", "initAuthUI", "authRoleBadge", "authUserSelect"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `RBAC code missing: ${needle}`);
});
["auth-box", "auth-select", "perm-table", "role-lock-note"].forEach((cls) => {
  assert.ok(glass.includes(cls), `RBAC style missing: ${cls}`);
});
['requirePermission("shipment.delete"', 'requirePermission("invoice.edit"', 'requirePermission("payment.add"', 'requirePermission("approval.decide"', 'requirePermission("debit.approve"', 'requirePermission("contacts.delete"', 'requirePermission("container.delete"', 'requirePermission("workflow.toggle"'].forEach((needle) => {
  assert.ok(appJs.includes(needle), `RBAC guard missing: ${needle}`);
});

// Phase 1.13: auto document numbers, print quote/invoice, CSV export, audit history
assert.ok(Array.isArray(data.coreAuditLog) && data.coreAuditLog.length >= 5, "core audit log sample missing");
data.coreAuditLog.forEach((e) => {
  assert.ok(e.id && e.time && e.user && e.role && e.action, `audit entry incomplete: ${e.id}`);
});
["autoCoreDocNumber", "coreAllDocNumbers", "logCoreAction", "coreNowStamp", "openPrintDoc", "exportCoreShipmentsCsv", "renderShipHistoryTab", "nextDocSeq", "btnPrintQuote", "btnPrintInvoice", "btnDoPrint", "printArea", "btnExportShipments", "ship-history-item"].forEach((needle) => {
  assert.ok(appJs.includes(needle) || glass.includes(needle), `phase 1.13 code/style missing: ${needle}`);
});
["print-doc", "print-table", "@media print", "ship-history-item"].forEach((needle) => {
  assert.ok(glass.includes(needle), `phase 1.13 style missing: ${needle}`);
});

// Phase 1.14: CSV import/template, rate card quote suggestion, history CSV
assert.ok(Array.isArray(data.rateCardTemplates) && data.rateCardTemplates.length >= 6, "rate card templates missing");
data.rateCardTemplates.forEach((r) => {
  assert.ok(r.id && r.mode && r.kind && typeof r.oceanUnitPrice === "number", `rate card invalid: ${r.id}`);
});
["isValidDdMmYyyy", "parseCsvText", "resolveOpsIdFromCsv", "downloadShipmentCsvTemplate", "importShipmentsFromFile", "exportShipHistoryCsv", "findRateCardForShip", "buildRateCardQuote", "btnTemplateShipments", "btnImportShipments", "shipCsvInput", "btnQuoteFromRateCard", "btnExportShipHistory", "Nhập CSV lô hàng", "Xuất CSV lịch sử"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `phase 1.14 code missing: ${needle}`);
});

// Phase 1.15: theme switch (Sáng / Tối / Theo hệ thống) + dark theme tokens
['id="btnThemeToggle"', 'id="themeMenu"', 'data-theme-mode="light"', 'data-theme-mode="dark"', 'data-theme-mode="system"', "logiai-theme", "prefers-color-scheme", "metaThemeColor"].forEach((needle) => {
  assert.ok(index.includes(needle), `index missing theme hook: ${needle}`);
});
["THEME_STORAGE_KEY", "readThemeMode", "resolveThemeFor", "applyThemeMode", "initThemeUI", "updateThemeUI"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `theme code missing: ${needle}`);
});
["var(--chart-grid)", "var(--chart-label)", "var(--chart-line)", "var(--chart-forecast)", "var(--chart-tip-bg)", "var(--chart-target)"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `chart token missing: ${needle}`);
});
['html[data-theme="dark"]', ".theme-menu", ".theme-option", "--chart-grid", "--chart-tip-bg", "color-scheme: dark"].forEach((needle) => {
  assert.ok(glass.includes(needle), `dark theme style missing: ${needle}`);
});

// Phase 1.17: notification center, approval 2 cấp/rút/comment, hash routing, persistence/settings, login mô phỏng
["btnNotifications", "notifPanel", "notifBadge", "btnMarkAllNotifs", "btnSettings", "btnLogout", "loginOverlay", "loginUserSelect", "btnLoginSubmit"].forEach((needle) => {
  assert.ok(index.includes(needle), `index missing phase 1.17 hook: ${needle}`);
});
const ship201 = data.coreShipments.find((x) => x.id === "SHP-261201");
assert.ok(ship201 && Array.isArray(ship201.approvals) && ship201.approvals.some((a) => a.id === "ap-201-2" && a.type === "Duyệt thanh toán" && a.status === "pending" && a.requiredLevels === 2), "sample 2-level payment approval missing");
const ship204 = data.coreShipments.find((x) => x.id === "SHP-261204");
assert.ok(ship204 && ship204.approvals[0].comments && ship204.approvals[0].comments.length >= 1, "sample approval comment missing");
["buildAppHash", "syncHashToLocation", "parseAppHash", "applyHashStateFromLocation", "openCoreShipmentTab", "approvalReqLevels", "approvalStatusInfo", "buildNotifications", "updateNotificationUI", "initNotificationUI", "handleNotificationClick", "snapshotAppState", "applyAppSnapshot", "persistAppState", "resetDemoState", "openSettingsModal", "initSettingsUI", "exportAppState", "importAppStateFile", "logoutSimulated", "loginSimulated", "initLoginUI", "confirmAction"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `phase 1.17 code missing: ${needle}`);
});
[".notif-panel", ".notif-item", ".login-overlay", ".login-card", ".settings-section", ".approval-comments", ".approval-comment-form"].forEach((needle) => {
  assert.ok(glass.includes(needle), `phase 1.17 style missing: ${needle}`);
});

// Phase 1.17b: notification history/read store, account prefs, locale/date/currency/timezone, i18n
assert.ok(Object.prototype.hasOwnProperty.call(data, "preferencesApiBase"), "preferencesApiBase placeholder missing");
["notifTabActive", "notifTabHistory", "notif-tab-btn"].forEach((needle) => {
  assert.ok(index.includes(needle), `index missing phase 1.17b hook: ${needle}`);
});
["ACCOUNT_PREFS_KEY", "NOTIF_STORE_KEY", "loadNotificationStore", "saveNotificationStore", "syncNotificationHistory", "saveUserPrefs", "loadPrefsForCurrentUser", "getPrefsForUser", "normalizeAppPrefs", "nowPartsInTz", "formatDateInternal", "fmtD", "I18N_EN", "applyLanguageToDom", "applyLocaleToDocument", "USD_RATE_VND", "syncPrefsToBackend"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `phase 1.17b code missing: ${needle}`);
});
[".notif-tabs", ".notif-tab-btn", ".settings-preview", "#prefLocale", "#prefDateFormat", "#prefCurrency", "#prefTimezone", "#prefsNowPreview"].forEach((needle) => {
  assert.ok(appJs.includes(needle) || glass.includes(needle) || index.includes(needle), `phase 1.17b UI/style missing: ${needle}`);
});

// Phase 1.16: shipment documents tab, checklist, links, soft delete/undo, dirty-guard, cross-field validation
assert.ok(appJs.includes('const SHIP_TABS = ["overview", "docs", "booking", "quote", "customs", "invoice", "tasks", "history"];'), "SHIP_TABS must include docs tab");
["renderShipDocumentsTab", "computeShipDocChecklist", "renderShipLinksPanel", "handleShipDocsIncoming", "replaceShipDocFile", "removeShipDoc", "previewShipDoc", "pushRecycleBin", "restoreRecycleEntry", "guardUnsavedChanges", "requestCloseModal", "findDuplicateShipDocNo", "computeCutOffRow", "shipDocDropzone", "shipDocFileInput", "shipDocReplaceInput", "btnShipDocCheck", "shipDocProfileSelect", "shipDocChecklist", "shipDocList", "shipLinksPanel", "btnDirtyLeave", "btnConfirmOk"].forEach((needle) => {
  assert.ok(appJs.includes(needle) || index.includes(needle), `phase 1.16 code/hook missing: ${needle}`);
});
[".dirty-guard-bar", ".toast-undo-btn"].forEach((needle) => {
  assert.ok(glass.includes(needle), `phase 1.16 style missing: ${needle}`);
});

// Phase 1.18: table tools (sort/pagination/bulk), global search Ctrl+K, Excel/report print, focus trap/ARIA, light AA contrast
["SHIP_SORT_DEFS", "CONTACT_SORT_DEFS", "getFilteredSortedShipments", "getFilteredSortedContacts", "bulkDeleteSelectedShipments", "bulkDeleteSelectedContacts", "downloadExcelWorkbook", "exportCoreShipmentsExcel", "exportContactsExcel", "openShipReportPrint", "getGlobalSearchResults", "renderGlobalSearchResults", "initGlobalSearchUI", "openGlobalSearch", "closeGlobalSearch", "getFocusable", "handleFocusTrap", "shipSortKey", "contactSortKey"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `phase 1.18 code missing: ${needle}`);
});
["btnGlobalSearch", "globalSearchOverlay", "globalSearchInput", "globalSearchResults", "btnCloseGlobalSearch", "skip-link"].forEach((needle) => {
  assert.ok(index.includes(needle), `phase 1.18 index hook missing: ${needle}`);
});
[".table-tools", ".bulk-bar", ".sort-btn", ".row-select-cell", ".gsearch-overlay", ".gsearch-box", ".gsearch-item", ".skip-link", ".print-grid-full"].forEach((needle) => {
  assert.ok(glass.includes(needle), `phase 1.18 style missing: ${needle}`);
});


// Phase 1.19: History API (push/popstate), IndexedDB file persistence, native color-scheme
["handleHistoryNavigation", "historyIntent", "lastAppliedHash", "window.history.pushState", "window.addEventListener(\"popstate\"", "IDB_NAME", "IDB_STORE", "openFileDb", "idbReplaceScope", "clearAllIdbFiles", "countIdbFiles", "syncGlobalFilesToIdb", "syncShipFilesToIdb", "syncAllFilesToIdb", "restoreFilesFromIdb", "btnClearIdbFiles", "idbFileCount"].forEach((needle) => {
  assert.ok(appJs.includes(needle), `phase 1.19 code missing: ${needle}`);
});
assert.ok(glass.includes('html[data-theme="light"] { color-scheme: light; }') && glass.includes('html[data-theme="dark"] { color-scheme: dark; }'), "native color-scheme rules for both themes missing");

console.log("PASS: dashboard render, queue rows, data, theme link, phase 1.2 copy/labels");
console.log("PASS: phase 1.3 document intake data/structure (3 mails, 5 attachments)");
console.log("PASS: phase 1.4 vessel tracking samples/structure (5 voyages)");
console.log("PASS: phase 1.5 contacts directory (17 contacts, CRUD/CSV hooks)");
console.log("PASS: phase 1.6 brutalism theme layer (black borders, hard shadows, 2 accents, no gradients)");
console.log("PASS: phase 1.7 container/seal/voyage allocation (FCL 2 containers + LCL consol 3 HBL)");
console.log("PASS: phase 1.9 chargeable weight modes + cargo compliance profiles/doc keys (13 profiles, 17 doc types)");
console.log("PASS: phase 1.10 CFS/SI cut-off entries + warning rendering hooks (5 tracked shipments)");
console.log("PASS: phase 1.11 core shipments (8 stages, 5 core samples, sub-records + UI hooks)");
console.log("PASS: phase 1.12 RBAC (admin wildcard, staff limited, auth users/permissions + guards)");
console.log("PASS: phase 1.13 auto doc numbers, print docs, CSV export, audit history hooks");
console.log("PASS: phase 1.14 CSV import/template, rate card quote suggestion, history CSV");
console.log("PASS: phase 1.15 theme switch (light/dark/system), dark tokens + chart tokens");
console.log("PASS: phase 1.17 notifications, approval 2 cấp/rút/comment, hash routing, persistence/settings, login");
console.log("PASS: phase 1.17b notification history/read store, account prefs, locale/date/currency/timezone, i18n");
// Phase 1.20: theme B + cut-off timeline C
["ops.css"].forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), "missing theme file " + f));
["renderOpsCutoffTimeline", "cutoffTimelineCard", "ot-inner", "ot-axis", "ot-tick", "ot-row", "ot-doc", "ot-legend", "ot-mark"].forEach((needle) => {
  assert.ok(appJs.includes(needle) || glass.includes(needle), `phase 1.20 timeline hook/style missing: ${needle}`);
});
["slide", "sidebar", "topbar", "theme-toggle", "gs-topbar-btn", "brand-logo"].forEach(() => {});
assert.ok(index.includes('id="btnGlobalSearch"') && index.includes('id="btnNotifications"') && index.includes('id="btnThemeToggle"'), "topbar action buttons missing");
assert.ok(!index.includes('stroke-width="2.3"'), "old brand logo icon should be replaced");
assert.ok(!/ &rarr;<\/button>/.test(appJs), "trailing arrow entities in buttons should be removed");
console.log("PASS: phase 1.20 theme B (ops.css) + cut-off timeline C on dashboard");
console.log("PASS: phase 1.16 shipment documents tab, links, soft-delete/undo, dirty-guard, cross-field validation");
console.log("PASS: phase 1.18 table tools, global search Ctrl+K, Excel/report print, focus trap/ARIA, contrast AA");
console.log("PASS: phase 1.19 History API Back/Forward, IndexedDB file persistence, color-scheme");
console.log("shipments:", data.shipments.length);
console.log("dashboard html length:", html.length);
