#!/usr/bin/env node
/**
 * Captures interaction-state screenshots (modal, drawer, copilot, mobile menu,
 * analysis result, workflow log) into assets/qa/. Requires headless Chromium.
 * Run: node scripts/qa-states.cjs
 */
const fs = require("fs");
const path = require("path");
const { launch, evaluate, waitFor, navigate, setViewport, sleep } = require("./cdp-utils.cjs");

const root = path.join(__dirname, "..");
const pageUrl = "file://" + path.join(root, "redesigned", "index.html");
const outDir = path.join(root, "assets", "qa");
fs.mkdirSync(outDir, { recursive: true });

// Optional prefix: `node scripts/qa-states.cjs --tag brutal`
const tagIdx = process.argv.indexOf("--tag");
const tag = tagIdx >= 0 && process.argv[tagIdx + 1] ? process.argv[tagIdx + 1] : "after";

(async () => {
  const session = await launch({ width: 1440, height: 900 });
  const { cdp } = session;
  const cdpShoot = async (file, fullPage = false) => {
    let params = { format: "png", fromSurface: true };
    if (fullPage) {
      const m = await cdp.send("Page.getLayoutMetrics");
      const cs = m.cssContentSize || m.contentSize;
      params = { ...params, captureBeyondViewport: true, clip: { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.min(9000, Math.ceil(cs.height)), scale: 1 } };
    }
    const res = await cdp.send("Page.captureScreenshot", params);
    const finalName = file.replace(/^after-/, `${tag}-`);
    fs.writeFileSync(path.join(outDir, finalName), Buffer.from(res.data, "base64"));
    console.log("saved", "assets/qa/" + finalName);
  };
  const click = (sel) => evaluate(cdp, `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error("not found"); el.click(); return true; })()`);
  const go = async (view) => { await click(`.nav-item[data-view="${view}"]`); await sleep(200); };
  const clearToasts = () => evaluate(cdp, `document.querySelector("#toastContainer").innerHTML = ""; true`);

  await navigate(cdp, pageUrl);

  // 1. Docs analysis result
  await go("docs");
  await click("#btnAnalyzeDocs");
  await waitFor(cdp, `!!document.querySelector("#aiDocOutput .doc-result")`, { label: "docs result" });
  await clearToasts();
  await cdpShoot("after-docs-analyzed-1440.png", true);

  // 1b. Document intake: local upload + fetched mail
  await go("docs");
  await evaluate(cdp, `(() => { const dt = new DataTransfer(); dt.items.add(new File(["COMMERCIAL INVOICE #INV-2612-88\\nGross Weight: 7,420 KGS"], "INV-2612-88.txt", { type: "text/plain" })); const inp = document.querySelector("#docFileInput"); inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
  await sleep(300);
  await clearToasts();
  await click('.btn-fetch-mail[data-mail-id="mail-001"]');
  await waitFor(cdp, `document.querySelectorAll("#uploadedDocsList .uploaded-item").length >= 3`, { label: "intake docs" });
  await clearToasts();
  await cdpShoot("after-doc-intake-1440.png", true);

  // 1c. Vessel tracking lookup result
  await go("docs");
  await evaluate(cdp, `(() => { const i = document.querySelector("#vesselTrackInput"); i.value = "461S"; document.querySelector("#btnTrackVessel").click(); return true; })()`);
  await waitFor(cdp, `!!document.querySelector("#vesselTrackResult .vessel-result")`, { label: "tracking result" });
  await sleep(250);
  await clearToasts();
  await evaluate(cdp, `window.scrollTo(0, 0); true`);
  await sleep(150);
  await cdpShoot("after-vessel-tracking-1440.png", true);

  // 1d. Container / seal / voyage allocation — FCL
  await go("docs");
  await waitFor(cdp, `!!document.querySelector(".alloc-container-table tbody tr")`, { label: "FCL allocation table" });
  await clearToasts();
  await evaluate(cdp, `window.scrollTo(0, 0); true`);
  await sleep(150);
  await cdpShoot("after-allocation-1440.png", true);

  // 1e. Container allocation — LCL consol (switch to import ops)
  await evaluate(cdp, `(() => { const s = document.querySelector("#opsSelect"); s.value = "ops-import"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
  await sleep(250);
  await waitFor(cdp, `document.querySelector("#allocShipmentSelect") && document.querySelector("#allocShipmentSelect").value === "IMP-261198"`, { label: "LCL allocation view" });
  await clearToasts();
  await evaluate(cdp, `window.scrollTo(0, 0); true`);
  await sleep(150);
  await cdpShoot("after-allocation-lcl-1440.png", true);
  await evaluate(cdp, `(() => { const s = document.querySelector("#opsSelect"); s.value = "ops-export"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
  await sleep(200);

  // 1f. Chargeable weight + cargo compliance check (sample scenario)
  await go("docs");
  await click('.scenario-tab[data-sc-id="sc-xnk-docs"]');
  await sleep(150);
  await click("#btnParsePackingList");
  await waitFor(cdp, `document.querySelector("#calcResult").innerText.includes("Tính cước theo thể tích quy đổi")`, { label: "cargo calc result" });
  await clearToasts();
  await evaluate(cdp, `window.scrollTo(0, 0); true`);
  await sleep(150);
  await cdpShoot("after-cargo-calc-1440.png", true);

  // 1g. Core shipments (CRUD + booking/quote/customs/invoice/tasks)
  await go("shipments");
  await sleep(250);
  await clearToasts();
  await evaluate(cdp, `window.scrollTo(0, 0); true`);
  await sleep(150);
  await cdpShoot("after-shipments-1440.png", true);

  // 1h. RBAC permission matrix (admin vs staff)
  await click("#btnAuthInfo");
  await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("Phân quyền")`, { label: "permission matrix" });
  await sleep(150);
  await cdpShoot("after-permission-matrix-1440.png");
  await click("#btnClosePermInfo");
  await sleep(150);

  // 1i. Printable quote preview
  await go("shipments");
  await sleep(200);
  await click('.ship-tab[data-ship-tab="quote"]');
  await sleep(150);
  await click("#btnPrintQuote");
  await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#printArea")`, { label: "quote print preview" });
  await sleep(150);
  await cdpShoot("after-quote-print-1440.png");
  await click("#btnClosePrint");
  await sleep(150);

  // 1j. Rate card suggestion in quote tab
  await evaluate(cdp, `document.querySelector("#shipDetailCard").scrollIntoView({ block: "start" }); true`);
  await sleep(150);
  await click("#btnQuoteFromRateCard");
  await sleep(180);
  await cdpShoot("after-quote-ratecard-1440.png");

  // 2. Audit result + simulation modal
  await go("audit");
  await click("#btnRunDnAudit");
  await waitFor(cdp, `document.querySelector("#dnAuditBody").innerText.toLowerCase().includes("giá trị xác nhận đúng rate card")`, { label: "audit result" });
  await click("#btnApproveDn");
  await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open")`, { label: "modal" });
  await sleep(200);
  await clearToasts();
  await cdpShoot("after-simulation-modal-1440.png");
  await click("#closeModalBtn");
  await sleep(150);
  await clearToasts();
  await cdpShoot("after-audit-result-1440.png", true);

  // 3. Carrier drawer
  await go("carriers");
  await click(".open-car-drawer");
  await waitFor(cdp, `document.querySelector("#carrierDrawer").classList.contains("open")`, { label: "drawer" });
  await sleep(200);
  await clearToasts();
  await cdpShoot("after-carrier-drawer-1440.png");
  await click("#closeDrawerBtn");
  await sleep(200);

  // 4. Workflow test run with log
  await go("workflows");
  await click(".wf-run-btn");
  await waitFor(cdp, `Array.from(document.querySelectorAll(".wf-log-console")).some((el) => el.innerText.includes("Pipeline hoàn tất"))`, { timeout: 6000, label: "workflow log" });
  await sleep(200);
  await clearToasts();
  await cdpShoot("after-workflow-run-1440.png", true);

  // 5. Copilot answer
  await click("#copilotFab");
  await sleep(200);
  await evaluate(cdp, `(() => { const i = document.querySelector("#copilotInput"); i.value = "Tổng hợp sai lệch Debit Note"; document.querySelector("#copilotForm").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); return true; })()`);
  await waitFor(cdp, `document.querySelectorAll("#copilotMessages .chat-msg").length >= 3 && !document.querySelector("#copilotMessages").innerText.includes("đang truy xuất")`, { timeout: 3000, label: "copilot reply" });
  await sleep(150);
  await clearToasts();
  await cdpShoot("after-copilot-1440.png");
  await click("#closeCopilotBtn");

  // 6. Contacts directory + add-contact form
  await go("contacts");
  await sleep(200);
  await clearToasts();
  await evaluate(cdp, `window.scrollTo(0, 0); true`);
  await sleep(100);
  await cdpShoot("after-contacts-1440.png", true);
  await click("#btnAddContact");
  await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#contactForm")`, { label: "contact form" });
  await sleep(150);
  await clearToasts();
  await cdpShoot("after-contact-form-1440.png");
  await click("#btnCancelContact");
  await sleep(150);

  // 6. Mobile menu open
  await setViewport(cdp, 390, 844, true);
  await navigate(cdp, pageUrl);
  await click("#btnMenu");
  await sleep(450);
  await cdpShoot("after-mobile-menu-390.png");

  // 7. Mobile vessel tracking result
  await click("#sidebarBackdrop");
  await sleep(250);
  await go("docs");
  await evaluate(cdp, `(() => { const i = document.querySelector("#vesselTrackInput"); i.value = "461S"; document.querySelector("#btnTrackVessel").click(); return true; })()`);
  await waitFor(cdp, `!!document.querySelector("#vesselTrackResult .vessel-result")`, { label: "mobile tracking result" });
  await sleep(200);
  await clearToasts();
  await evaluate(cdp, `window.scrollTo(0, 0); true`);
  await sleep(150);
  await cdpShoot("after-vessel-tracking-390.png", true);

  // 8. Mobile contacts view
  await go("contacts");
  await sleep(200);
  await clearToasts();
  await evaluate(cdp, `window.scrollTo(0, 0); true`);
  await sleep(100);
  await cdpShoot("after-contacts-390.png", true);

  // 9. Dark theme states (Phase 1.15)
  await setViewport(cdp, 1440, 900, false);
  await navigate(cdp, pageUrl);
  await evaluate(cdp, `(() => { localStorage.setItem("logiai-theme", "dark"); return true; })()`);
  await navigate(cdp, pageUrl);
  await sleep(300);
  await clearToasts();
  await go("dashboard");
  await evaluate(cdp, `window.scrollTo(0, 0); true`);
  await sleep(200);
  await cdpShoot("after-dark-ui-dashboard-1440.png", true);

  // 9b. Dark quote print preview (paper stays white)
  await go("shipments");
  await click('.ship-tab[data-ship-tab="quote"]');
  await sleep(150);
  await click("#btnPrintQuote");
  await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#printArea")`, { label: "dark quote print preview" });
  await sleep(150);
  await cdpShoot("after-dark-ui-quote-print-1440.png");
  await click("#btnClosePrint");
  await sleep(150);

  // 9c. Dark theme menu open
  await click("#btnThemeToggle");
  await sleep(180);
  await cdpShoot("after-dark-ui-theme-menu-1440.png");
  await evaluate(cdp, `(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true; })()`);
  await sleep(120);

  // 9d. Dark permission matrix
  await click("#btnAuthInfo");
  await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("Phân quyền")`, { label: "dark permission matrix" });
  await sleep(150);
  await cdpShoot("after-dark-ui-permission-1440.png");
  await click("#btnClosePermInfo");
  await sleep(120);

  // 10. Phase 1.17 — notification center, settings, 2-level approval, login overlay (light theme)
  await evaluate(cdp, `(() => { localStorage.removeItem("logiai-theme"); localStorage.removeItem("logiai-prefs-v1"); localStorage.removeItem("logiai-state-v1"); return true; })()`);
  await navigate(cdp, pageUrl);
  await sleep(350);
  await clearToasts();
  await click("#btnNotifications");
  await waitFor(cdp, `!document.querySelector("#notifPanel").hidden && document.querySelectorAll(".notif-item").length > 0`, { label: "notifications panel" });
  await sleep(180);
  await cdpShoot("after-notifications-1440.png");
  await evaluate(cdp, `document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); true`);
  await sleep(120);

  await click("#btnSettings");
  await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("Cài đặt")`, { label: "settings modal" });
  await sleep(150);
  await cdpShoot("after-settings-1440.png");
  await click("#closeModalBtn");
  await sleep(120);

  await go("shipments");
  await click('.ship-open-btn[data-ship-id="SHP-261201"]');
  await sleep(200);
  await click('.ship-tab[data-ship-tab="tasks"]');
  await waitFor(cdp, `!!document.querySelector('.ship-approval[data-approval-id="ap-201-2"]')`, { label: "approval 2 cấp card" });
  await evaluate(cdp, `document.querySelector("#shipDetailCard").scrollIntoView({ block: "start" }); true`);
  await sleep(200);
  await clearToasts();
  await cdpShoot("after-ship-tasks-1440.png");

  await click("#btnLogout");
  await waitFor(cdp, `!document.querySelector("#loginOverlay").hidden`, { label: "login overlay" });
  await sleep(180);
  await cdpShoot("after-login-1440.png");

  await session.close();
})().catch((e) => { console.error("qa-states failed:", e); process.exit(1); });
