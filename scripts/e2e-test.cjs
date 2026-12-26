#!/usr/bin/env node
/**
 * End-to-end interaction checks for redesigned/index.html in headless Chromium.
 * Covers navigation, copy cleanup, simulation labels, modal/drawer/copilot,
 * workflow toggle/test-run, mobile menu and console errors.
 *
 * Run: node scripts/e2e-test.cjs
 */
const assert = require("assert");
const path = require("path");
const { launch, evaluate, waitFor, navigate, setViewport, sleep } = require("./cdp-utils.cjs");

const pageUrl = "file://" + path.join(__dirname, "..", "redesigned", "index.html");
const VIEWS = ["dashboard", "shipments", "docs", "audit", "carriers", "contacts", "vision", "workflows"];

(async () => {
  const session = await launch({ width: 1440, height: 900 });
  const { cdp } = session;
  const consoleIssues = [];
  cdp.on((method, params) => {
    if (method === "Runtime.exceptionThrown") {
      consoleIssues.push("exception: " + (params.exceptionDetails.exception?.description || params.exceptionDetails.text));
    } else if (method === "Runtime.consoleAPICalled" && params.type === "error") {
      consoleIssues.push("console.error: " + params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    } else if (method === "Log.entryAdded" && params.entry.level === "error") {
      consoleIssues.push("log.error: " + params.entry.text);
    }
  });

  const results = [];
  let failed = 0;

  async function check(name, fn) {
    try { await fn(); results.push({ name, pass: true }); console.log("  PASS " + name); }
    catch (e) { failed++; results.push({ name, pass: false, error: e.message }); console.log("  FAIL " + name + " — " + e.message); }
  }
  const click = (selector) => evaluate(cdp,
    `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error("element not found"); el.click(); return true; })()`);
  const clickDocBtn = (name, btnSelector) => evaluate(cdp, `(() => {
    const item = Array.from(document.querySelectorAll("#uploadedDocsList .uploaded-item")).find((el) => el.innerText.includes(${JSON.stringify(name)}));
    if (!item) throw new Error("uploaded doc not found");
    const btn = item.querySelector(${JSON.stringify(btnSelector)});
    if (!btn) throw new Error("doc action not found");
    btn.click();
    return true;
  })()`);
  const text = (selector) => evaluate(cdp, `(document.querySelector(${JSON.stringify(selector)}) || {}).innerText || ""`);
  const count = (selector) => evaluate(cdp, `document.querySelectorAll(${JSON.stringify(selector)}).length`);
  const go = async (view) => { await click(`.nav-item[data-view="${view}"]`); await sleep(150); };
  const confirmOk = async () => {
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#btnConfirmOk")`, { label: "confirm dialog" });
    await click("#btnConfirmOk");
  };
  const noHorizontalDocOverflow = async () => {
    const m = await evaluate(cdp, `({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })`);
    assert.ok(m.sw <= m.iw + 1, `document overflows horizontally: ${m.sw} > ${m.iw}`);
  };

  console.log("== Desktop 1440x900 ==");
  await setViewport(cdp, 1440, 900, false);
  await navigate(cdp, pageUrl);

  await check("page title and 8 nav items", async () => {
    assert.ok((await evaluate(cdp, "document.title")).includes("LogiAI OS"));
    assert.strictEqual(await count("#sidebarNav .nav-item"), 8);
  });

  await check("simulation badge is visible in topbar", async () => {
    const info = await evaluate(cdp, `(() => { const el = document.querySelector("#demoBadge"); if (!el) return null; const r = el.getBoundingClientRect(); return { text: el.innerText.trim(), w: r.width, visible: el.offsetParent !== null }; })()`);
    assert.ok(info && info.text.toLowerCase() === "bản mô phỏng", "badge text mismatch: " + JSON.stringify(info));
    assert.ok(info.w > 0 && info.visible, "badge not visible");
  });

  await check("all buttons have an accessible name", async () => {
    const unnamed = await evaluate(cdp, `Array.from(document.querySelectorAll("button")).filter((b) => { const n = (b.getAttribute("aria-label") || b.innerText || b.getAttribute("title") || "").trim(); return !n; }).map((b) => b.id || b.className)`);
    assert.deepStrictEqual(unnamed, []);
  });

  await check("all 8 views render with clean copy and no overflow", async () => {
    for (const view of VIEWS) {
      await go(view);
      const info = await evaluate(cdp, `(() => { const c = document.querySelector("#pageContent"); const active = document.querySelector("#sidebarNav .nav-item.active"); return { heading: (c.querySelector("h2.page-title") || {}).innerText || "", text: c.innerText, htmlLen: c.innerHTML.length, active: active && active.dataset.view, sw: document.documentElement.scrollWidth, iw: window.innerWidth }; })()`);
      assert.strictEqual(info.active, view, `nav active mismatch on ${view}`);
      assert.ok(info.heading.length > 3, `missing heading on ${view}`);
      assert.ok(info.htmlLen > 3000, `view ${view} rendered too little HTML`);
      assert.ok(!/\bAI\b/.test(info.text), `standalone "AI" copy still rendered in ${view}: ` + (info.text.match(/.{0,30}\bAI\b.{0,30}/) || [""])[0]);
      assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(info.text), `decorative emoji found in ${view}`);
      assert.ok(info.sw <= info.iw + 1, `horizontal overflow on ${view}: ${info.sw} > ${info.iw}`);
    }
  });

  await check("ops switch re-filters the dashboard queue (3 rows each)", async () => {
    await go("dashboard");
    const expectations = { "ops-import": "IMP-", "ops-domestic": "DOM-", "ops-export": "SHP-" };
    for (const [opsId, prefix] of Object.entries(expectations)) {
      await evaluate(cdp, `(() => { const s = document.querySelector("#opsSelect"); s.value = ${JSON.stringify(opsId)}; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
      await sleep(150);
      assert.strictEqual(await count("#pageContent .shipment-id"), 3, `queue rows for ${opsId}`);
      const first = await text("#pageContent .shipment-id");
      assert.ok(first.startsWith(prefix), `first queue row for ${opsId} was ${first}`);
      const badge = await text("#topbarOpsBadge");
      assert.ok(badge.length > 2, "topbar ops badge empty");
    }
  });

  await check("docs cross-check runs and shows structured results", async () => {
    await go("docs");
    await click("#btnAnalyzeDocs");
    await waitFor(cdp, `!!document.querySelector("#aiDocOutput .doc-result") && /lỗi #1/i.test(document.querySelector("#aiDocOutput").innerText)`, { label: "docs result" });
    assert.ok((await count("#aiDocOutput .field-error")) >= 2, "expected error fields");
    assert.ok((await count("#aiDocOutput .field-ok")) >= 1, "expected ok field");
    assert.ok((await text("#toastContainer")).includes("hoàn tất rà soát"));
    // second scenario (Zalo ops)
    await click(".scenario-tab:not(.active)");
    await sleep(120);
    await click("#btnAnalyzeDocs");
    await waitFor(cdp, `!!document.querySelector("#aiDocOutput .doc-result") && !/lỗi #1/i.test(document.querySelector("#aiDocOutput").innerText)`, { label: "zalo scenario result" });
    assert.ok((await text("#aiDocOutput")).length > 40);
  });

  await check("upload: rejects bad type, accepts files, previews text and feeds cross-check", async () => {
    await go("docs");
    // unsupported extension must be skipped
    await evaluate(cdp, `(() => { const dt = new DataTransfer(); dt.items.add(new File(["x"], "virus.exe", { type: "application/octet-stream" })); const inp = document.querySelector("#docFileInput"); inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(200);
    assert.strictEqual(await count("#uploadedDocsList .uploaded-item"), 0, "invalid type should not be added");
    assert.ok((await text("#toastContainer")).includes("bị bỏ qua"), "no warning for unsupported file type");
    // valid text + pdf files
    await evaluate(cdp, `(() => { const dt = new DataTransfer(); dt.items.add(new File(["COMMERCIAL INVOICE #INV-TEST-01\\nGross Weight: 7,300 KGS\\nHS Code: 6201.92.00"], "hoa-don-test.txt", { type: "text/plain" })); dt.items.add(new File(["%PDF-1.4\\n%fake"], "packing-list-test.pdf", { type: "application/pdf" })); const inp = document.querySelector("#docFileInput"); inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelectorAll("#uploadedDocsList .uploaded-item").length === 2`, { label: "uploaded rows" });
    assert.strictEqual((await text("#uploadedDocsCount")).trim(), "2");
    const listText = await text("#uploadedDocsList");
    assert.ok(listText.includes("hoa-don-test.txt") && listText.includes("packing-list-test.pdf"), "uploaded names missing");
    assert.ok(listText.toLowerCase().includes("chờ đối chiếu"), "pending status missing");
    // preview text file
    await clickDocBtn("hoa-don-test.txt", ".doc-preview-btn");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.toLowerCase().includes("hoa-don-test.txt")`, { label: "preview modal" });
    await waitFor(cdp, `document.querySelector("#docTextPreview") && document.querySelector("#docTextPreview").innerText.includes("INV-TEST-01")`, { label: "text preview content" });
    await click("#closeModalBtn");
    await sleep(120);
    // feed into cross-check textarea (real text content for .txt)
    await clickDocBtn("hoa-don-test.txt", ".doc-use-btn");
    await waitFor(cdp, `document.querySelector("#docRawInput").value.includes("INV-TEST-01")`, { label: "textarea override" });
    assert.ok((await text(".doc-input-sender")).toLowerCase().includes("hoa-don-test.txt"), "sender line not updated");
    await waitFor(cdp, `Array.from(document.querySelectorAll("#uploadedDocsList .uploaded-item")).some((el) => el.innerText.toLowerCase().includes("hoa-don-test.txt") && el.innerText.toLowerCase().includes("đã đưa vào đối chiếu"))`, { label: "used badge" });
    // remove the pdf doc, then clear all
    await clickDocBtn("packing-list-test.pdf", ".doc-remove-btn");
    await waitFor(cdp, `document.querySelectorAll("#uploadedDocsList .uploaded-item").length === 1`, { label: "doc removed" });
    await click("#btnClearUploads");
    await waitFor(cdp, `document.querySelectorAll("#uploadedDocsList .uploaded-item").length === 0`, { label: "uploads cleared" });
    assert.ok((await text("#uploadedDocsList")).toLowerCase().includes("chưa có tệp nào"));
  });

  await check("mailbox: per-message fetch, scan-all, metadata preview, simulated extraction and reset", async () => {
    await go("docs");
    await click('.btn-fetch-mail[data-mail-id="mail-001"]');
    await waitFor(cdp, `document.querySelectorAll("#uploadedDocsList .uploaded-item").length === 2`, { label: "mail-001 attachments" });
    assert.ok((await text("#uploadedDocsList")).includes("INV-2612-88.pdf"));
    const firstMailText = await evaluate(cdp, `Array.from(document.querySelectorAll(".mail-item")).find((el) => el.innerText.includes("eurofashion-demo.vn")).innerText`);
    assert.ok(firstMailText.includes("Đã lấy tệp vào danh sách"), "mail item not marked fetched");
    // scan all remaining mail
    await click("#btnFetchMail");
    await waitFor(cdp, `document.querySelectorAll("#uploadedDocsList .uploaded-item").length === 5`, { timeout: 4000, label: "all mail attachments" });
    const mailTexts = await evaluate(cdp, `Array.from(document.querySelectorAll(".mail-item")).map((el) => el.innerText)`);
    assert.ok(mailTexts.every((t) => t.includes("Đã lấy tệp vào danh sách")), "not all mail items marked fetched");
    // metadata-only preview for simulated attachment
    await clickDocBtn("INV-2612-88.pdf", ".doc-preview-btn");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.toLowerCase().includes("inv-2612-88.pdf")`, { label: "mail preview modal" });
    assert.ok((await text("#modalBody")).toLowerCase().includes("tệp mẫu từ hộp thư mô phỏng"), "metadata note missing");
    await click("#closeModalBtn");
    await sleep(120);
    // use email attachment in cross-check → simulated extraction block
    await clickDocBtn("CINV-089.xml", ".doc-use-btn");
    await waitFor(cdp, `document.querySelector("#docRawInput").value.includes("[MÔ PHỎNG BÓC TÁCH TỆP: CINV-089.xml]")`, { label: "simulated extraction text" });
    assert.ok((await text(".doc-input-sender")).toLowerCase().includes("cinv-089.xml"), "sender line not updated for mail attachment");
    // clear all → mail items reset to fetch state
    await click("#btnClearUploads");
    await waitFor(cdp, `document.querySelectorAll("#uploadedDocsList .uploaded-item").length === 0`, { label: "uploads cleared again" });
    const resetBtnTexts = await evaluate(cdp, `Array.from(document.querySelectorAll(".btn-fetch-mail")).map((b) => b.innerText)`);
    assert.ok(resetBtnTexts.every((t) => t.toLowerCase().includes("lấy tệp")), "mail items did not reset after clearing: " + JSON.stringify(resetBtnTexts));
  });

  await check("vessel tracking: lookup by voyage/IMO/B/L/chip/row, not-found message and external links", async () => {
    await go("docs");
    assert.ok((await text("#vesselTrackResult")).toLowerCase().includes("nhập số tàu / số chuyến"), "empty tracking state missing");
    // lookup by voyage number
    await evaluate(cdp, `(() => { const i = document.querySelector("#vesselTrackInput"); i.value = "461S"; document.querySelector("#btnTrackVessel").click(); return true; })()`);
    await waitFor(cdp, `!!document.querySelector("#vesselTrackResult .vessel-result")`, { label: "tracking result" });
    const res = await evaluate(cdp, `({ name: (document.querySelector("#vesselTrackResult .vessel-name") || {}).innerText || "", text: document.querySelector("#vesselTrackResult").innerText, input: document.querySelector("#vesselTrackInput").value })`);
    assert.ok(res.name.toLowerCase().includes("maersk stralsund") && res.name.includes("461S"), "wrong vessel for voyage 461S: " + res.name);
    assert.ok(res.text.toUpperCase().includes("VNHPH") && res.text.toUpperCase().includes("USLAX"), "port codes missing");
    assert.ok(res.text.includes("9775749"), "IMO missing");
    assert.ok(res.text.toLowerCase().includes("mô phỏng"), "mock badge missing in result");
    assert.ok(!/\bAI\b/.test(res.text), "standalone AI copy in tracking result");
    assert.strictEqual(res.input, "461S", "query not preserved in input");
    // lookup by IMO
    await evaluate(cdp, `(() => { const i = document.querySelector("#vesselTrackInput"); i.value = "9783471"; document.querySelector("#btnTrackVessel").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#vesselTrackResult .vessel-name") && document.querySelector("#vesselTrackResult .vessel-name").innerText.toLowerCase().includes("cosco aries")`, { label: "IMO lookup" });
    // lookup by B/L (lowercase)
    await evaluate(cdp, `(() => { const i = document.querySelector("#vesselTrackInput"); i.value = "sitc26129081"; document.querySelector("#btnTrackVessel").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#vesselTrackResult .vessel-name") && document.querySelector("#vesselTrackResult .vessel-name").innerText.toLowerCase().includes("sitc haiphong")`, { label: "B/L lookup" });
    // sample chip
    await evaluate(cdp, `(() => { const c = Array.from(document.querySelectorAll(".vessel-sample-chip")).find((el) => el.innerText.toLowerCase().includes("cma cgm marco polo")); if (!c) throw new Error("sample chip missing"); c.click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#vesselTrackResult .vessel-name") && document.querySelector("#vesselTrackResult .vessel-name").innerText.toLowerCase().includes("cma cgm marco polo")`, { label: "chip lookup" });
    // not found
    await evaluate(cdp, `(() => { const i = document.querySelector("#vesselTrackInput"); i.value = "KhongCoTauNay"; document.querySelector("#btnTrackVessel").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#vesselTrackResult").innerText.toLowerCase().includes("không tìm thấy")`, { label: "not-found message" });
    // row link in the tracking table
    await evaluate(cdp, `(() => { const b = Array.from(document.querySelectorAll(".vessel-row-track")).find((el) => (el.dataset.trackQ || "").includes("Maersk Stralsund")); if (!b) throw new Error("row track link missing"); b.click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#vesselTrackResult .vessel-name") && document.querySelector("#vesselTrackResult .vessel-name").innerText.toLowerCase().includes("maersk stralsund")`, { label: "row lookup" });
    // external deep links (open only on user click, safe rel)
    const links = await evaluate(cdp, `Array.from(document.querySelectorAll("#vesselTrackResult .vessel-ext-links a")).map((a) => ({ href: a.getAttribute("href") || "", target: a.getAttribute("target"), rel: a.getAttribute("rel") || "" }))`);
    assert.ok(links.length === 2, "expected 2 external links, got " + links.length);
    assert.ok(links.every((l) => /marinetraffic\.com|vesselfinder\.com/.test(l.href) && l.target === "_blank" && /noopener/.test(l.rel)), "external link attributes wrong: " + JSON.stringify(links));
  });

  await check("container allocation: FCL container/seal/voyage CRUD + ISO 6346, track link, LCL consol view", async () => {
    await go("docs");
    // default ops-export -> selection defaults to SHP-261201 (first shipment with allocation)
    const sel = await evaluate(cdp, `({ value: document.querySelector("#allocShipmentSelect").value, options: document.querySelectorAll("#allocShipmentSelect option").length })`);
    assert.strictEqual(sel.value, "SHP-261201", "default allocation shipment should be SHP-261201");
    assert.strictEqual(sel.options, 5, "expected 5 export shipments in selector");
    assert.strictEqual(await count(".alloc-container-table tbody tr"), 2, "expected 2 FCL containers");
    const allocText = await text("#allocCard");
    assert.ok(allocText.includes("MSKU9042189") && allocText.includes("MSKU9042194"), "container numbers missing");
    assert.ok(allocText.includes("MA-SL-771204") && allocText.includes("MA-SL-771205"), "seals missing");
    assert.ok(allocText.toLowerCase().includes("maersk stralsund") && allocText.includes("461S"), "voyage missing");
    assert.strictEqual(await count(".alloc-track-btn"), 2, "expected track buttons for FCL containers");
    // track vessel from a container row
    await evaluate(cdp, `(() => { document.querySelector(".alloc-container-table .alloc-track-btn").click(); return true; })()`);
    await waitFor(cdp, `!!document.querySelector("#vesselTrackResult .vessel-result") && document.querySelector("#vesselTrackResult .vessel-name").innerText.toLowerCase().includes("maersk stralsund")`, { label: "allocation track result" });
    // add form: invalid ISO 6346 container rejected
    await click("#btnAddContainer");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#containerForm")`, { label: "container form" });
    await evaluate(cdp, `(() => { document.querySelector("#ctNo").value = "ABC123"; document.querySelector("#ctSeal").value = "TEST-SEAL-01"; document.querySelector("#btnSaveContainer").click(); return true; })()`);
    await sleep(120);
    const err = await evaluate(cdp, `({ hidden: document.querySelector("#ctError").hidden, text: document.querySelector("#ctError").innerText, open: document.querySelector("#actionModal").classList.contains("open") })`);
    assert.strictEqual(err.hidden, false, "invalid container number should show inline error");
    assert.ok(err.text.includes("ISO 6346"), "ISO 6346 error text missing");
    assert.ok(err.open, "modal closed on container validation error");
    // valid new container MSKU9042208 + seal + voyage + status
    await evaluate(cdp, `(() => { document.querySelector("#ctNo").value = "MSKU9042208"; document.querySelector("#ctSeal").value = "TEST-SEAL-01"; document.querySelector("#ctVoyage").value = "Maersk Stralsund|461S"; document.querySelector("#ctStatus").value = "on_track"; document.querySelector("#btnSaveContainer").click(); return true; })()`);
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open") && document.querySelectorAll(".alloc-container-table tbody tr").length === 3`, { label: "container added" });
    const addedText = await text(".alloc-container-table tbody");
    assert.ok(addedText.includes("MSKU9042208") && addedText.includes("TEST-SEAL-01"), "new container row missing");
    // duplicate container number rejected across allocations
    await click("#btnAddContainer");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#containerForm")`, { label: "container form duplicate" });
    await evaluate(cdp, `(() => { document.querySelector("#ctNo").value = "MSKU9042208"; document.querySelector("#ctSeal").value = "DUP-SEAL"; document.querySelector("#btnSaveContainer").click(); return true; })()`);
    await sleep(120);
    assert.ok((await evaluate(cdp, `document.querySelector("#ctError").innerText`)).includes("đã được phân bổ"), "duplicate container should be rejected");
    await click("#btnCancelContainer");
    await waitFor(cdp, `!!document.querySelector(".dirty-guard-bar")`, { label: "dirty guard bar in container modal" });
    await click("#btnDirtyLeave");
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open")`, { label: "container modal closed after leaving" });
    // edit the new container: change seal + status
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll(".alloc-container-table tbody tr")).find((tr) => tr.innerText.includes("MSKU9042208")); if (!row) throw new Error("new container row missing"); row.querySelector(".alloc-edit-btn").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#ctNo") && document.querySelector("#ctNo").value === "MSKU9042208"`, { label: "container edit form" });
    await evaluate(cdp, `(() => { document.querySelector("#ctSeal").value = "TEST-SEAL-02"; document.querySelector("#ctStatus").value = "done"; document.querySelector("#btnSaveContainer").click(); return true; })()`);
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open") && document.querySelector(".alloc-container-table tbody").innerText.includes("TEST-SEAL-02")`, { label: "container edited" });
    // delete the test container -> back to 2 FCL containers
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll(".alloc-container-table tbody tr")).find((tr) => tr.innerText.includes("MSKU9042208")); row.querySelector(".alloc-delete-btn").click(); return true; })()`);
    await confirmOk();
    await waitFor(cdp, `document.querySelectorAll(".alloc-container-table tbody tr").length === 2`, { label: "container deleted" });
    // switch ops to import -> default selection LCL IMP-261198
    await evaluate(cdp, `(() => { const s = document.querySelector("#opsSelect"); s.value = "ops-import"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(200);
    await waitFor(cdp, `document.querySelector("#allocShipmentSelect") && document.querySelector("#allocShipmentSelect").value === "IMP-261198"`, { label: "LCL default selection" });
    const lcl = await evaluate(cdp, `(() => { const card = document.querySelector("#allocCard"); return { text: card.innerText, consolRows: document.querySelectorAll(".alloc-consol-table tbody tr").length, containerRows: document.querySelectorAll(".alloc-container-table tbody tr").length, addLabel: (document.querySelector("#btnAddContainer") || {}).innerText || "" }; })()`);
    assert.ok(lcl.text.toLowerCase().includes("lcl"), "LCL badge/text missing");
    assert.ok(lcl.addLabel.toLowerCase().includes("container ghép"), "LCL add button should say Thêm container ghép");
    assert.strictEqual(lcl.consolRows, 3, "expected 3 HBL rows in LCL consol");
    assert.strictEqual(lcl.containerRows, 1, "expected 1 shared container for LCL");
    const lclLower = lcl.text.toLowerCase();
    assert.ok(lclLower.includes("situ9042180") && lclLower.includes("hq-889201"), "LCL shared container / CFS seal missing");
    assert.ok(lclLower.includes("cfs seal") && lclLower.includes("sitc26lcl0712"), "CFS seal / HBL missing");
    assert.ok(lclLower.includes("lô của bạn"), "current HBL marker missing");
    // LCL add form defaults to CFS seal, cancel
    await click("#btnAddContainer");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#containerForm")`, { label: "LCL container form" });
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#ctSealType").value`), "CFS seal (bolt)", "LCL form should default to CFS seal");
    assert.ok((await evaluate(cdp, `document.querySelector("#modalTitle").innerText`)).toLowerCase().includes("container ghép"), "LCL form title should mention container ghép");
    await click("#btnCancelContainer");
    await sleep(120);
    // tracking from LCL shared container row
    await evaluate(cdp, `(() => { document.querySelector(".alloc-container-table .alloc-track-btn").click(); return true; })()`);
    await waitFor(cdp, `!!document.querySelector("#vesselTrackResult .vessel-name") && document.querySelector("#vesselTrackResult .vessel-name").innerText.toLowerCase().includes("sitc qingdao")`, { label: "LCL container tracking" });
    // restore ops-export for subsequent checks
    await evaluate(cdp, `(() => { const s = document.querySelector("#opsSelect"); s.value = "ops-export"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(150);
  });

  await check("cargo weight: packing list parse, dims volume and billable basis (weight vs volumetric)", async () => {
    await go("docs");
    // first scenario has Invoice + Packing List + Draft B/L (225 CTNS, 7,420 kg, 58.40 CBM)
    await click('.scenario-tab[data-sc-id="sc-xnk-docs"]');
    await sleep(150);
    await click("#btnParsePackingList");
    await waitFor(cdp, `document.querySelector("#calcResult").innerText.includes("Tính cước theo thể tích quy đổi") && document.querySelector("#calcCbm").value === "58.4"`, { label: "packing list parse result" });
    const parsed = await evaluate(cdp, `({ gross: document.querySelector("#calcGross").value, cartons: document.querySelector("#calcCartons").value, cbm: document.querySelector("#calcCbm").value, result: document.querySelector("#calcResult").innerText, toast: document.querySelector("#toastContainer").innerText })`);
    assert.strictEqual(parsed.gross, "7420", "gross weight not parsed: " + parsed.gross);
    assert.strictEqual(parsed.cartons, "225", "cartons not parsed: " + parsed.cartons);
    assert.ok(parsed.result.includes("58,40 CBM"), "parsed CBM missing in result");
    assert.ok(parsed.result.includes("58.400,00 kg"), "volumetric weight (sea: 1 CBM = 1000 kg) missing in result");
    assert.ok(parsed.result.includes("108.040.000 VNĐ"), "estimated charge (58.4 x 1,850,000) missing: " + parsed.result);
    assert.ok(parsed.toast.includes("Đã lấy số liệu từ Packing List"), "parse toast missing");
    // switch to dims mode: 60 x 40 x 30 cm x 225 cartons = 16.2 CBM
    await evaluate(cdp, `(() => { const s = document.querySelector("#calcVolumeMode"); s.value = "dims"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(120);
    const rows1 = await evaluate(cdp, `({ dimsHidden: document.querySelector("#calcDimsRow").hidden, cbmHidden: document.querySelector("#calcCbmRow").hidden })`);
    assert.strictEqual(rows1.dimsHidden, false, "dims row should show in dims mode");
    assert.strictEqual(rows1.cbmHidden, true, "cbm row should hide in dims mode");
    await evaluate(cdp, `(() => { const vals = { calcDimL: "60", calcDimW: "40", calcDimH: "30" }; Object.entries(vals).forEach(([id, v]) => { const el = document.querySelector("#" + id); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }); return true; })()`);
    await sleep(120);
    const dimsResult = await text("#calcResult");
    assert.ok(dimsResult.includes("16,20 CBM"), "dims volume 60x40x30x225 = 16.2 CBM missing: " + dimsResult);
    assert.ok(dimsResult.includes("16.200,00 kg"), "dims volumetric weight (16.2 x 1000) missing");
    assert.ok(dimsResult.includes("Tính cước theo thể tích quy đổi"), "dims case should bill by volume");
    // raise gross weight above volumetric -> bill by weight
    await evaluate(cdp, `(() => { const el = document.querySelector("#calcGross"); el.value = "20000"; el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await sleep(120);
    const weightResult = await text("#calcResult");
    assert.ok(weightResult.includes("Tính cước theo khối lượng thực"), "gross > volumetric should bill by weight: " + weightResult);
    assert.ok(weightResult.includes("20.000,00 kg"), "gross weight basis missing");
    assert.ok(weightResult.includes("2.400.000.000 VNĐ"), "charge by weight (20,000 x 120,000) missing");
    // reset to sample values for later tests/screenshots
    await click("#btnSampleCalc");
    await sleep(120);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#calcCbm").value`), "58.4", "sample reset did not restore CBM");
  });

  await check("compliance: auto-detect cargo profile + warn missing quarantine / inspection / permit docs", async () => {
    await go("docs");
    await click('.scenario-tab[data-sc-id="sc-xnk-docs"]');
    await sleep(150);
    // auto mode → sample text (cotton jackets) => textile profile; invoice/packing/BL present, C/O + test missing
    let res = await text("#complianceResult");
    assert.ok(res.includes("Dệt may"), "auto profile should detect textile from sample text: " + res.slice(0, 240));
    assert.ok(res.toLowerCase().includes("cần bổ sung 2 giấy tờ"), "expected 2 missing docs for textile: " + res.slice(0, 240));
    assert.ok(res.includes("C/O") && res.toLowerCase().includes("kiểm nghiệm"), "missing C/O/test labels not listed");
    assert.strictEqual(await count("#complianceResult .compliance-item.is-missing"), 2, "expected 2 missing compliance items");
    assert.ok(await evaluate(cdp, `document.querySelector('.compliance-check[data-doc-key="invoice"]').disabled`), "auto-detected invoice should be locked");
    // switch profile to wood → quarantine + fumigation warning
    await evaluate(cdp, `(() => { const s = document.querySelector("#complianceCargoSelect"); s.value = "wood"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(120);
    res = await text("#complianceResult");
    assert.ok(res.includes("Gỗ & sản phẩm gỗ"), "wood profile label missing");
    assert.ok(res.toLowerCase().includes("kiểm dịch thực vật") && res.toLowerCase().includes("hun trùng"), "wood warning should mention quarantine + fumigation");
    assert.strictEqual(await count("#complianceResult .compliance-item.is-missing"), 3, "wood: expected C/O + phyto + fumigation missing");
    // manually tick C/O → missing count drops, badge changes
    await evaluate(cdp, `(() => { const cb = document.querySelector('.compliance-check[data-doc-key="co"]'); if (!cb || cb.disabled) throw new Error("co checkbox missing/disabled"); cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(120);
    assert.strictEqual(await count("#complianceResult .compliance-item.is-missing"), 2, "manual C/O tick should reduce missing docs");
    assert.ok((await text("#complianceResult")).includes("Đã đánh dấu"), "manual tick badge missing");
    // medical profile → import permit / CFS / inspection warning
    await evaluate(cdp, `(() => { const s = document.querySelector("#complianceCargoSelect"); s.value = "medical"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(120);
    res = await text("#complianceResult");
    assert.ok(res.includes("Thiết bị y tế") && res.toLowerCase().includes("giấy phép nhập khẩu"), "medical permit warning missing");
    // back to auto for later screenshots/tests
    await evaluate(cdp, `(() => { const s = document.querySelector("#complianceCargoSelect"); s.value = "auto"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(120);
  });

  await check("cut-off alerts: CFS/SI deadlines warn when cargo or documents are not updated", async () => {
    await go("docs");
    await evaluate(cdp, `(() => { const s = document.querySelector("#opsSelect"); s.value = "ops-export"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(200);
    await waitFor(cdp, `!!document.querySelector("#cutOffCard")`, { label: "cut-off card" });
    const info = await evaluate(cdp, `({ text: document.querySelector("#cutOffCard").innerText, rows: document.querySelectorAll("#cutOffCard tbody tr").length, rowTexts: Array.from(document.querySelectorAll("#cutOffCard tbody tr")).map((tr) => tr.innerText) })`);
    assert.strictEqual(info.rows, 3, "expected 3 export cut-off rows");
    assert.ok(info.text.includes("SHP-261201") && info.text.includes("SHP-261204") && info.text.includes("SHP-261211"), "export shipment ids missing");
    const lower = info.text.toLowerCase();
    assert.ok(lower.includes("si cut-off") && lower.includes("cfs cut-off"), "CFS/SI cutoff labels missing");
    assert.ok(lower.includes("sắp đến si cut-off") && lower.includes("chưa cập nhật chứng từ"), "SI cutoff docs warning missing: " + info.text.slice(0, 320));
    assert.ok(lower.includes("sắp đến cfs cut-off") && lower.includes("chưa cập nhật hàng hoá"), "CFS cutoff cargo warning missing");
    const row201 = info.rowTexts.find((t) => t.includes("SHP-261201"));
    assert.ok(row201.includes("Đã cập nhật") && row201.includes("Chưa cập nhật"), "SHP-261201 cargo/docs state wrong: " + row201);
    // mark docs for SHP-261201 → its warnings clear (cargo already updated via container allocation)
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#cutOffCard tbody tr")).find((tr) => tr.innerText.includes("SHP-261201")); const b = row.querySelector('[data-cutoff-action="docs"]'); if (!b) throw new Error("docs button missing"); b.click(); return true; })()`);
    await sleep(150);
    const row201After = await evaluate(cdp, `Array.from(document.querySelectorAll("#cutOffCard tbody tr")).find((tr) => tr.innerText.includes("SHP-261201")).innerText`);
    assert.ok(row201After.includes("Đã cập nhật trước cut-off.") && !row201After.includes("Chưa cập nhật"), "SHP-261201 warning did not clear: " + row201After);
    // mark cargo for SHP-261204 & SHP-261211
    for (const sid of ["SHP-261204", "SHP-261211"]) {
      await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#cutOffCard tbody tr")).find((tr) => tr.innerText.includes(${JSON.stringify(sid)})); const b = row.querySelector('[data-cutoff-action="cargo"]'); if (!b) throw new Error("cargo button missing for ${sid}"); b.click(); return true; })()`);
      await sleep(120);
    }
    const rowTexts2 = await evaluate(cdp, `Array.from(document.querySelectorAll("#cutOffCard tbody tr")).map((tr) => tr.innerText)`);
    const row211 = rowTexts2.find((t) => t.includes("SHP-261211"));
    assert.ok(row211.includes("Đã cập nhật trước cut-off."), "SHP-261211 should be OK after cargo + docs: " + row211);
    const row204 = rowTexts2.find((t) => t.includes("SHP-261204"));
    assert.ok(row204.toLowerCase().includes("chưa cập nhật chứng từ"), "SHP-261204 should still warn about documents: " + row204);
    // import ops → overdue warning for IMP-261202 (no container allocation, cut-offs passed)
    await evaluate(cdp, `(() => { const s = document.querySelector("#opsSelect"); s.value = "ops-import"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(250);
    const imp = await text("#cutOffCard");
    assert.ok(imp.includes("IMP-261202") && imp.toLowerCase().includes("quá hạn"), "import overdue warning missing: " + imp.slice(0, 320));
    const row198 = await evaluate(cdp, `Array.from(document.querySelectorAll("#cutOffCard tbody tr")).find((tr) => tr.innerText.includes("IMP-261198")).innerText`);
    assert.ok(row198.includes("Đã cập nhật trước cut-off."), "IMP-261198 should have no warning: " + row198);
    // restore ops-export for subsequent checks
    await evaluate(cdp, `(() => { const s = document.querySelector("#opsSelect"); s.value = "ops-export"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(150);
  });

  await check("core shipments: list, search/filter, create, edit, delete (RAM)", async () => {
    await go("shipments");
    assert.strictEqual(await count("#pageContent .ship-core-table tbody tr"), 5, "expected 5 core shipments");
    assert.strictEqual((await text("#navShipmentCount")).trim(), "5");
    assert.ok((await text("#shipDetailCard")).includes("SHP-261201"), "default selected shipment missing");
    // search
    await evaluate(cdp, `(() => { const i = document.querySelector("#shipSearchInput"); i.value = "hamburg"; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await sleep(150);
    assert.strictEqual(await count("#pageContent .ship-core-table tbody tr"), 1, "search should narrow to SHP-261204");
    assert.ok((await text("#pageContent .ship-core-table tbody")).includes("SHP-261204"));
    await evaluate(cdp, `(() => { const i = document.querySelector("#shipSearchInput"); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await sleep(150);
    assert.strictEqual(await count("#pageContent .ship-core-table tbody tr"), 5);
    // stage filter
    await evaluate(cdp, `(() => { const s = document.querySelector("#shipStageFilter"); s.value = "booking"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(150);
    assert.strictEqual(await count("#pageContent .ship-core-table tbody tr"), 1, "booking filter should show SHP-261211");
    assert.ok((await text("#pageContent .ship-core-table tbody")).includes("SHP-261211"));
    await evaluate(cdp, `(() => { const s = document.querySelector("#shipStageFilter"); s.value = "all"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(150);
    // add form: validation first
    await click("#btnAddShipment");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#shipmentForm")`, { label: "shipment form" });
    await click("#btnSaveShipForm");
    await sleep(120);
    const err = await evaluate(cdp, `({ hidden: document.querySelector("#sfError").hidden, text: document.querySelector("#sfError").innerText, open: document.querySelector("#actionModal").classList.contains("open") })`);
    assert.strictEqual(err.hidden, false, "empty shipment form should show error");
    assert.ok(err.text.toLowerCase().includes("khách hàng"), "customer validation message missing");
    assert.ok(err.open, "modal closed on validation error");
    // fill valid new shipment
    await evaluate(cdp, `(() => {
      const set = (id, v) => { const el = document.querySelector("#" + id); el.value = v; };
      set("sfOps", "ops-export"); set("sfCustomer", "Công ty Test Lõi"); set("sfRoute", "Hải Phòng → Busan");
      set("sfMode", "FCL 20'DC"); set("sfService", "FCL export"); set("sfIncoterm", "FOB"); set("sfOwner", "Nguyễn Thu Hà");
      set("sfEtd", "20/12/2026"); set("sfEta", "25/12/2026"); set("sfCargo", "Hàng test"); set("sfHs", "9999.99.99");
      set("sfCartons", "10"); set("sfGross", "500"); set("sfCbm", "2.5"); set("sfNote", "Tạo từ kiểm thử");
      document.querySelector("#btnSaveShipForm").click(); return true;
    })()`);
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open") && document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 6`, { label: "shipment created" });
    const created = await evaluate(cdp, `({ nav: document.querySelector("#navShipmentCount").innerText.trim(), detail: document.querySelector("#shipDetailCard").innerText, rows: document.querySelectorAll("#pageContent .ship-core-table tbody tr").length })`);
    assert.strictEqual(created.nav, "6", "nav shipment count should be 6");
    assert.ok(created.detail.includes("SHP-261231") && created.detail.includes("Công ty Test Lõi"), "created shipment not selected/rendered: " + created.detail.slice(0, 200));
    assert.ok(created.detail.includes("Mới tạo"), "new shipment should start at new stage");
    // edit the created row
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#pageContent .ship-core-table tbody tr")).find((tr) => tr.innerText.includes("SHP-261231")); row.querySelector(".ship-edit-btn").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#sfCustomer") && document.querySelector("#sfCustomer").value === "Công ty Test Lõi"`, { label: "edit shipment form prefilled" });
    await evaluate(cdp, `(() => { document.querySelector("#sfCustomer").value = "Công ty Test Lõi (đã sửa)"; document.querySelector("#btnSaveShipForm").click(); return true; })()`);
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#shipDetailCard").innerText.includes("Công ty Test Lõi (đã sửa)")`, { label: "shipment edited" });
    // delete the created row -> back to 5
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#pageContent .ship-core-table tbody tr")).find((tr) => tr.innerText.includes("SHP-261231")); row.querySelector(".ship-delete-btn").click(); return true; })()`);
    await confirmOk();
    await waitFor(cdp, `document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 5`, { label: "shipment deleted" });
    assert.strictEqual((await text("#navShipmentCount")).trim(), "5", "nav shipment count should return to 5");
  });

  await check("core shipment sub-records: booking, quote, customs, invoice/payment, tasks & approvals", async () => {
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261204"]');
    await waitFor(cdp, `document.querySelector("#shipDetailCard").innerText.includes("SHP-261204")`, { label: "SHP-261204 detail" });
    // booking
    await click('.ship-tab[data-ship-tab="booking"]');
    await sleep(120);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#bkNo").value`), "COSU-BKG-639182");
    await evaluate(cdp, `(() => { const n = document.querySelector("#bkNote"); n.value = "Đã cập nhật theo kiểm thử"; document.querySelector("#btnSaveBooking").click(); return true; })()`);
    await sleep(150);
    assert.ok((await text("#toastContainer")).includes("Đã lưu booking"), "booking save toast missing");
    // quote: add a line, save, total updates, then delete line
    await click('.ship-tab[data-ship-tab="quote"]');
    await sleep(120);
    const qtBefore = await text("#shipTabBody .quote-total-row");
    assert.ok(qtBefore.includes("225.500.000 VNĐ"), "quote total (4 items) wrong: " + qtBefore);
    await click("#btnAddQuoteItem");
    await sleep(120);
    assert.strictEqual(await count("#shipTabBody .quote-item-row"), 5, "expected 5 quote rows after add");
    await evaluate(cdp, `(() => { const rows = Array.from(document.querySelectorAll("#shipTabBody .quote-item-row")); const last = rows[rows.length - 1]; const set = (f, v) => { last.querySelector('[data-qi-field="' + f + '"]').value = v; }; set("desc", "Phí test"); set("qty", "1"); set("unit", "lô"); set("unitPrice", "1000000"); document.querySelector("#btnSaveQuote").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#shipTabBody .quote-total-row").innerText.includes("226.500.000 VNĐ")`, { label: "quote total updated" });
    await evaluate(cdp, `(() => { const btns = document.querySelectorAll("#shipTabBody .quote-del-btn"); btns[btns.length - 1].click(); return true; })()`);
    await confirmOk();
    await sleep(120);
    assert.strictEqual(await count("#shipTabBody .quote-item-row"), 4, "expected 4 quote rows after delete");
    // customs: save declaration number, keep draft status for the approval test
    await click('.ship-tab[data-ship-tab="customs"]');
    await sleep(120);
    await evaluate(cdp, `(() => { document.querySelector("#csDeclNo").value = "306999999999"; document.querySelector("#csOffice").value = "Hải quan kiểm thử"; document.querySelector("#csStatus").value = "draft"; document.querySelector("#btnSaveCustoms").click(); return true; })()`);
    await sleep(150);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#csDeclNo").value`), "306999999999", "customs declaration not saved");
    // tasks & approvals: add task, toggle it, approve pending customs request -> customs becomes submitted
    await click('.ship-tab[data-ship-tab="tasks"]');
    await sleep(120);
    await evaluate(cdp, `(() => { document.querySelector("#newTaskTitle").value = "Việc kiểm thử"; document.querySelector("#newTaskAssignee").value = "Lê Thị Mai"; document.querySelector("#newTaskDue").value = "12/12/2026"; document.querySelector("#btnAddTask").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#shipTabBody .ship-task-list").innerText.includes("Việc kiểm thử")`, { label: "task added" });
    const taskCountBefore = await count("#shipTabBody .ship-task-toggle");
    await evaluate(cdp, `(() => { const cbs = document.querySelectorAll("#shipTabBody .ship-task-toggle"); const cb = cbs[cbs.length - 1]; cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(150);
    assert.strictEqual(await count("#shipTabBody .ship-task-toggle"), taskCountBefore, "task toggle re-render count changed unexpectedly");
    const pendingApproval = await evaluate(cdp, `(() => { const b = document.querySelector('.ship-approval-btn[data-decision="approved"]'); if (!b) throw new Error("pending approval button missing"); const wrap = b.closest(".ship-approval"); const title = wrap ? wrap.innerText : ""; b.click(); return title; })()`);
    await sleep(150);
    assert.ok(pendingApproval.includes("Duyệt tờ khai xuất khẩu SHP-261204"), "pending customs approval not found: " + pendingApproval);
    assert.ok((await text("#shipTabBody .ship-approval-list")).includes("Đã duyệt"), "approval did not switch to approved");
    await click('.ship-tab[data-ship-tab="customs"]');
    await sleep(120);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#csStatus").value`), "submitted", "approving customs request should set customs status to submitted");
    // invoice: issue & pay in full
    await click('.ship-tab[data-ship-tab="invoice"]');
    await sleep(120);
    await evaluate(cdp, `(() => { document.querySelector("#ivNo").value = "INV-TEST-204"; document.querySelector("#ivIssuedAt").value = "10/12/2026"; document.querySelector("#ivDueDate").value = "25/12/2026"; document.querySelector("#ivAmount").value = "230000000"; document.querySelector("#btnSaveInvoice").click(); return true; })()`);
    await sleep(150);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#ivNo").value`), "INV-TEST-204", "invoice number not saved");
    await click("#btnPayFull");
    await waitFor(cdp, `document.querySelector("#shipTabBody").innerText.includes("Đã thanh toán")`, { label: "invoice fully paid" });
    assert.ok((await text("#shipTabBody .doc-input-actions")).includes("Còn lại 0 VNĐ"), "remaining amount should be 0 after full payment");
  });

  await check("phase 1.16: shipment documents tab — upload, checklist, replace, delete & undo, links", async () => {
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261201"]');
    await waitFor(cdp, `document.querySelector("#shipDetailCard").innerText.includes("SHP-261201")`, { label: "SHP-261201 detail for docs" });
    await click('.ship-tab[data-ship-tab="docs"]');
    await waitFor(cdp, `!!document.querySelector("#shipDocDropzone") && !!document.querySelector("#shipDocChecklist")`, { label: "documents tab" });
    assert.strictEqual(await count("#shipDocList .uploaded-item"), 0, "seeded shipment should start without documents");
    const chkText = await text("#shipDocCheckResult");
    assert.ok(chkText.includes("Còn thiếu") && chkText.includes("Điện tử"), "auto cargo checklist missing: " + chkText.slice(0, 160));
    await evaluate(cdp, `(() => { const dt = new DataTransfer(); dt.items.add(new File(["COMMERCIAL INVOICE TEST"], "commercial-invoice-test.txt", { type: "text/plain" })); dt.items.add(new File(["PACKING LIST TEST"], "packing-list-test.txt", { type: "text/plain" })); const inp = document.querySelector("#shipDocFileInput"); inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelectorAll("#shipDocList .uploaded-item").length === 2`, { label: "ship docs uploaded" });
    const docList = await text("#shipDocList");
    assert.ok(docList.includes("commercial-invoice-test.txt") && docList.includes("packing-list-test.txt"), "uploaded ship doc names missing");
    assert.ok(docList.includes("Khớp checklist"), "uploaded docs should match checklist");
    assert.strictEqual(await evaluate(cdp, `(() => { const el = document.querySelector('.ship-doc-check[data-doc-key="invoice"]'); return !!(el && el.checked && el.disabled); })()`), true, "invoice should be auto-detected from docs");
    await evaluate(cdp, `(() => { const el = document.querySelector('.ship-doc-check[data-doc-key="co"]'); if (!el || el.disabled) throw new Error("CO checkbox not tickable"); el.checked = true; el.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelector(".ship-doc-check[data-doc-key='co']").checked === true && document.querySelector("#shipDocCheckResult").innerText.includes("Đã đánh dấu")`, { label: "manual checklist tick" });
    await click("#btnShipDocCheck");
    await sleep(200);
    assert.ok((await text("#toastContainer")).includes("Đối chiếu lô"), "doc check toast missing");
    assert.ok((await text("#shipDocCheckResult")).includes("Đối chiếu lần cuối"), "last check timestamp missing");
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#shipDocList .uploaded-item")).find((el) => el.innerText.includes("commercial-invoice-test.txt")); row.querySelector(".ship-doc-preview-btn").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("commercial-invoice-test.txt")`, { label: "ship doc preview" });
    await click("#closeModalBtn");
    await sleep(120);
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#shipDocList .uploaded-item")).find((el) => el.innerText.includes("commercial-invoice-test.txt")); row.querySelector(".ship-doc-replace-btn").click(); return true; })()`);
    await sleep(80);
    await evaluate(cdp, `(() => { const dt = new DataTransfer(); dt.items.add(new File(["COMMERCIAL INVOICE V2"], "commercial-invoice-v2.txt", { type: "text/plain" })); const inp = document.querySelector("#shipDocReplaceInput"); inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelector("#shipDocList").innerText.includes("commercial-invoice-v2.txt") && document.querySelector("#shipDocList").innerText.includes("v2")`, { label: "ship doc replaced" });
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#shipDocList .uploaded-item")).find((el) => el.innerText.includes("commercial-invoice-v2.txt")); row.querySelector(".ship-doc-remove-btn").click(); return true; })()`);
    await confirmOk();
    await waitFor(cdp, `document.querySelectorAll("#shipDocList .uploaded-item").length === 1`, { label: "ship doc deleted" });
    await waitFor(cdp, `!!document.querySelector("#toastContainer .toast-undo-btn")`, { label: "undo toast button" });
    await evaluate(cdp, `(() => { const btns = document.querySelectorAll("#toastContainer .toast-undo-btn"); btns[btns.length - 1].click(); return true; })()`);
    await waitFor(cdp, `document.querySelectorAll("#shipDocList .uploaded-item").length === 2 && document.querySelector("#shipDocList").innerText.includes("commercial-invoice-v2.txt")`, { label: "ship doc restored by undo" });
    const links = await text("#shipLinksPanel");
    assert.ok(links.includes("Khớp booking ↔ phân bổ"), "booking-allocation link status missing: " + links.slice(0, 200));
    assert.ok(links.includes("Maersk Stralsund") && links.includes("461S"), "tracking link missing vessel/voyage");
    assert.ok(links.includes("CFS") && links.includes("SI"), "cut-off link missing");
    assert.ok(links.includes("Thiếu"), "compliance link status missing");
    await click('[data-ship-link-action="allocation"]');
    await waitFor(cdp, `!!document.querySelector("#allocCard") && document.querySelector("#allocShipmentSelect").value === "SHP-261201"`, { label: "allocation card link" });
    await click('.nav-item[data-view="shipments"]');
    await sleep(150);
    await waitFor(cdp, `!!document.querySelector("#shipDocDropzone")`, { label: "docs tab restored after link" });
    await click('[data-ship-link-action="track"]');
    await waitFor(cdp, `!!document.querySelector("#vesselTrackResult .vessel-result") && document.querySelector("#vesselTrackInput").value.includes("Maersk Stralsund")`, { label: "tracking link result" });
    await click('.nav-item[data-view="shipments"]');
    await sleep(150);
    await click('[data-ship-link-action="cutoff"]');
    await waitFor(cdp, `!!document.querySelector("#cutOffCard") && document.querySelector("#opsSelect").value === "ops-export"`, { label: "cut-off link" });
    await click('.nav-item[data-view="shipments"]');
    await sleep(150);
    await click('[data-ship-link-action="compliance"]');
    await waitFor(cdp, `!!document.querySelector("#complianceCard")`, { label: "compliance link" });
    await click('.nav-item[data-view="shipments"]');
    await sleep(150);
    const remaining = await count("#shipDocList .uploaded-item");
    for (let i = 0; i < remaining; i++) {
      await evaluate(cdp, `document.querySelector("#shipDocList .ship-doc-remove-btn").click(); true`);
      await confirmOk();
      await sleep(100);
    }
    await waitFor(cdp, `document.querySelectorAll("#shipDocList .uploaded-item").length === 0`, { label: "ship docs cleaned" });
  });

  await check("phase 1.16: dirty-guard, cross-field validation & soft-delete undo", async () => {
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261204"]');
    await waitFor(cdp, `document.querySelector("#shipDetailCard").innerText.includes("SHP-261204")`, { label: "SHP-261204 detail" });
    await click('.ship-tab[data-ship-tab="quote"]');
    await sleep(150);
    await evaluate(cdp, `(() => { const n = document.querySelector("#qtNote"); n.value = (n.value || "") + " [dirty]"; return true; })()`);
    await click('.ship-tab[data-ship-tab="booking"]');
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("thay đổi chưa lưu")`, { label: "dirty guard confirm" });
    await click("#btnConfirmCancel");
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#qtNote")`, { label: "dirty guard canceled stays on tab" });
    await click('.ship-tab[data-ship-tab="booking"]');
    await waitFor(cdp, `!!document.querySelector("#btnConfirmOk") && document.querySelector("#actionModal").classList.contains("open")`, { label: "dirty guard confirm again" });
    await click("#btnConfirmOk");
    await waitFor(cdp, `!!document.querySelector("#bkNo") && !document.querySelector("#actionModal").classList.contains("open")`, { label: "left quote tab after confirm" });
    await click("#btnAddShipment");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#shipmentForm")`, { label: "add shipment modal" });
    await evaluate(cdp, `(() => { document.querySelector("#sfCustomer").value = "Dirty test"; document.querySelector("#btnCancelShipForm").click(); return true; })()`);
    await waitFor(cdp, `!!document.querySelector(".dirty-guard-bar")`, { label: "inline dirty guard bar" });
    await click("#btnDirtyStay");
    await sleep(80);
    assert.strictEqual(await evaluate(cdp, `!!document.querySelector(".dirty-guard-bar") && document.querySelector("#actionModal").classList.contains("open")`), false, "dirty guard stay should keep modal open and remove bar");
    await click("#btnCancelShipForm");
    await waitFor(cdp, `!!document.querySelector("#btnDirtyLeave")`, { label: "dirty guard leave button" });
    await click("#btnDirtyLeave");
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open")`, { label: "modal closed after leaving" });
    await click("#btnAddShipment");
    await waitFor(cdp, `!!document.querySelector("#shipmentForm")`, { label: "shipment form for date validation" });
    await evaluate(cdp, `(() => { const set = (id, v) => { document.querySelector("#" + id).value = v; }; set("sfCustomer", "Validate Co"); set("sfRoute", "A → B"); set("sfEtd", "20/12/2026"); set("sfEta", "19/12/2026"); document.querySelector("#btnSaveShipForm").click(); return true; })()`);
    await sleep(120);
    assert.ok((await evaluate(cdp, `document.querySelector("#sfError").innerText`)).includes("ETA"), "cross-date ETA<ETD error missing");
    await click("#btnCancelShipForm");
    await waitFor(cdp, `!!document.querySelector("#btnDirtyLeave")`, { label: "leave dirty new shipment form" });
    await click("#btnDirtyLeave");
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open")`, { label: "date form closed" });
    await click('.ship-tab[data-ship-tab="booking"]');
    await sleep(150);
    const origBkNo = await evaluate(cdp, `document.querySelector("#bkNo").value`);
    await evaluate(cdp, `(() => { document.querySelector("#bkNo").value = "MAEU-BKG-8821401"; document.querySelector("#btnSaveBooking").click(); return true; })()`);
    await sleep(150);
    assert.ok((await text("#toastContainer")).includes("không được trùng số chứng từ"), "duplicate booking number should be rejected");
    await evaluate(cdp, `(() => { document.querySelector("#bkNo").value = ${JSON.stringify(origBkNo)}; return true; })()`);
    await click('.ship-tab[data-ship-tab="customs"]');
    await sleep(150);
    const origCs = await evaluate(cdp, `({ no: document.querySelector("#csDeclNo").value, sub: document.querySelector("#csSubmittedAt").value, clr: document.querySelector("#csClearedAt").value })`);
    await evaluate(cdp, `(() => { document.querySelector("#csDeclNo").value = "306123456789"; document.querySelector("#btnSaveCustoms").click(); return true; })()`);
    await sleep(150);
    assert.ok((await text("#toastContainer")).includes("không được trùng số chứng từ"), "duplicate customs number should be rejected");
    await evaluate(cdp, `(() => { const set = (id, v) => { document.querySelector("#" + id).value = v; }; set("csDeclNo", ${JSON.stringify(origCs.no)}); set("csSubmittedAt", "10/12/2026"); set("csClearedAt", "09/12/2026"); document.querySelector("#btnSaveCustoms").click(); return true; })()`);
    await sleep(150);
    assert.ok((await text("#toastContainer")).includes("Ngày thông quan không được sớm hơn"), "cross-date customs error missing");
    await evaluate(cdp, `(() => { const set = (id, v) => { document.querySelector("#" + id).value = v; }; set("csDeclNo", ${JSON.stringify(origCs.no)}); set("csSubmittedAt", ${JSON.stringify(origCs.sub)}); set("csClearedAt", ${JSON.stringify(origCs.clr)}); return true; })()`);
    await click('.ship-tab[data-ship-tab="invoice"]');
    await sleep(150);
    const origInv = await evaluate(cdp, `({ no: document.querySelector("#ivNo").value, issued: document.querySelector("#ivIssuedAt").value, due: document.querySelector("#ivDueDate").value })`);
    await evaluate(cdp, `(() => { const set = (id, v) => { document.querySelector("#" + id).value = v; }; set("ivNo", "INV-2612-001"); document.querySelector("#btnSaveInvoice").click(); return true; })()`);
    await sleep(150);
    assert.ok((await text("#toastContainer")).includes("không được trùng số chứng từ"), "duplicate invoice number should be rejected");
    await evaluate(cdp, `(() => { const set = (id, v) => { document.querySelector("#" + id).value = v; }; set("ivNo", ${JSON.stringify(origInv.no)}); set("ivIssuedAt", "10/12/2026"); set("ivDueDate", "09/12/2026"); document.querySelector("#btnSaveInvoice").click(); return true; })()`);
    await sleep(150);
    assert.ok((await text("#toastContainer")).includes("Hạn thanh toán không được sớm hơn"), "invoice due<issued error missing");
    await evaluate(cdp, `(() => { const set = (id, v) => { document.querySelector("#" + id).value = v; }; set("ivIssuedAt", ${JSON.stringify(origInv.issued)}); set("ivDueDate", ${JSON.stringify(origInv.due)}); set("payAmount", "1000"); document.querySelector("#btnAddPayment").click(); return true; })()`);
    await sleep(150);
    assert.ok((await text("#toastContainer")).includes("vượt quá số còn phải thu"), "overpayment validation missing");
    await evaluate(cdp, `(() => { document.querySelector("#payAmount").value = ""; return true; })()`);
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#pageContent .ship-core-table tbody tr")).find((tr) => tr.innerText.includes("SHP-261204")); row.querySelector(".ship-delete-btn").click(); return true; })()`);
    await confirmOk();
    await waitFor(cdp, `document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 4`, { label: "shipment soft-deleted" });
    await waitFor(cdp, `!!document.querySelector("#toastContainer .toast-undo-btn")`, { label: "shipment undo button" });
    await evaluate(cdp, `(() => { const btns = document.querySelectorAll("#toastContainer .toast-undo-btn"); btns[btns.length - 1].click(); return true; })()`);
    await waitFor(cdp, `document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 5 && document.querySelector("#pageContent .ship-core-table tbody").innerText.includes("SHP-261204")`, { label: "shipment restored by undo" });
    assert.strictEqual((await text("#navShipmentCount")).trim(), "5", "nav shipment count should be 5 after undo");
  });

  await check("phase 1.18: table tools — sort, bulk export/delete + undo, select-all", async () => {
    await go("shipments");
    assert.ok((await count("[data-ship-sort]")) >= 6, "shipment sort buttons missing");
    assert.strictEqual(await count("#pageContent .ship-core-table tbody tr"), 5, "default shipment page should show 5 rows");
    const firstDefault = await evaluate(cdp, `document.querySelector("#pageContent .ship-core-table tbody tr .cell-main.mono").innerText.trim()`);
    await click('[data-ship-sort="id"]');
    await sleep(150);
    const firstAsc = await evaluate(cdp, `document.querySelector("#pageContent .ship-core-table tbody tr .cell-main.mono").innerText.trim()`);
    assert.notStrictEqual(firstDefault, firstAsc, "sorting by id should change row order");
    assert.ok(await evaluate(cdp, `document.querySelector('th[aria-sort="ascending"]') !== null`), "aria-sort should update to ascending");
    await click('[data-ship-sort="id"]');
    await sleep(150);
    const firstDesc = await evaluate(cdp, `document.querySelector("#pageContent .ship-core-table tbody tr .cell-main.mono").innerText.trim()`);
    assert.notStrictEqual(firstDesc, firstAsc, "second click should toggle sort direction");
    assert.ok(await evaluate(cdp, `document.querySelector('th[aria-sort="descending"]') !== null`), "aria-sort should update to descending");
    await click('[data-ship-sort="id"]');
    await sleep(150);
    const firstBack = await evaluate(cdp, `document.querySelector("#pageContent .ship-core-table tbody tr .cell-main.mono").innerText.trim()`);
    assert.strictEqual(firstBack, firstDefault, "third click should restore default order");
    assert.ok(await evaluate(cdp, `document.querySelector('th[aria-sort="ascending"]') === null && document.querySelector('th[aria-sort="descending"]') === null`), "default order should have no active aria-sort");
    await evaluate(cdp, `(() => { const cb = document.querySelector('.ship-select[data-ship-id="IMP-261198"]'); cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(120);
    await evaluate(cdp, `(() => { const cb = document.querySelector('.ship-select[data-ship-id="IMP-261205"]'); cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `!!document.querySelector("#shipBulkBar") && document.querySelector("#shipBulkCount").innerText.trim() === "2"`, { label: "bulk bar with 2 selected" });
    await evaluate(cdp, `document.querySelector("#toastContainer").innerHTML = ""; true`);
    await click("#btnBulkExportShips");
    await sleep(200);
    assert.ok((await text("#toastContainer")).includes("Excel"), "bulk shipments Excel export toast missing");
    await click("#btnBulkDeleteShips");
    await confirmOk();
    await waitFor(cdp, `document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 3`, { label: "2 shipments bulk deleted" });
    assert.strictEqual((await text("#navShipmentCount")).trim(), "3", "nav shipment count should be 3 after bulk delete");
    await waitFor(cdp, `!!document.querySelector("#toastContainer .toast-undo-btn")`, { label: "bulk undo button" });
    await evaluate(cdp, `(() => { const btns = document.querySelectorAll("#toastContainer .toast-undo-btn"); btns[btns.length - 1].click(); return true; })()`);
    await waitFor(cdp, `document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 5 && document.querySelector("#pageContent .ship-core-table tbody").innerText.includes("IMP-261198") && document.querySelector("#pageContent .ship-core-table tbody").innerText.includes("IMP-261205")`, { label: "bulk deleted shipments restored by undo" });
    assert.strictEqual((await text("#navShipmentCount")).trim(), "5", "nav shipment count should be 5 after bulk undo");
    await click("#shipSelectAll");
    await waitFor(cdp, `document.querySelector("#shipBulkCount").innerText.trim() === "5"`, { label: "select all page rows" });
    await click("#btnBulkClearShips");
    await sleep(120);
    assert.strictEqual(await count("#shipBulkBar"), 0, "bulk bar should hide after clear");
  });

  await check("phase 1.18: contacts table — pagination, sort, bulk + Excel export", async () => {
    await go("contacts");
    assert.strictEqual(await count("#pageContent .contact-table tbody tr"), 17, "default contacts page should show all 17 rows");
    await evaluate(cdp, `(() => { const s = document.querySelector("#contactPageSize"); s.value = "10"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelectorAll("#pageContent .contact-table tbody tr").length === 10 && (document.querySelector("#contactPageInfo")||{}).innerText.includes("1/2")`, { label: "contacts page 1 of 2" });
    await click("#contactNextPage");
    await waitFor(cdp, `document.querySelectorAll("#pageContent .contact-table tbody tr").length === 7 && (document.querySelector("#contactPageInfo")||{}).innerText.includes("2/2")`, { label: "contacts page 2 of 2" });
    await click("#contactPrevPage");
    await sleep(120);
    assert.strictEqual(await count("#pageContent .contact-table tbody tr"), 10, "back to page 1 with 10 rows");
    const firstBefore = await evaluate(cdp, `document.querySelector("#pageContent .contact-table tbody tr .cell-main").innerText.trim()`);
    await click('[data-contact-sort="name"]');
    await sleep(150);
    const firstAfter = await evaluate(cdp, `document.querySelector("#pageContent .contact-table tbody tr .cell-main").innerText.trim()`);
    assert.notStrictEqual(firstBefore, firstAfter, "contact sort by name should reorder rows");
    await click('[data-contact-sort="name"]');
    await sleep(150);
    await evaluate(cdp, `document.querySelector("#toastContainer").innerHTML = ""; true`);
    await click("#btnExportContactsExcel");
    await sleep(200);
    assert.ok((await text("#toastContainer")).includes("Excel"), "contacts Excel export toast missing");
    await evaluate(cdp, `(() => { const cb = document.querySelector(".contact-select"); cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(120);
    await evaluate(cdp, `(() => { const cb = document.querySelector(".contact-select:not(:checked)"); cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `!!document.querySelector("#contactBulkBar") && document.querySelector("#contactBulkCount").innerText.trim() === "2"`, { label: "contact bulk bar with 2 selected" });
    await click("#btnContactBulkExport");
    await sleep(200);
    assert.ok((await text("#toastContainer")).includes("Excel"), "bulk contacts Excel toast missing");
    await click("#btnContactBulkDelete");
    await confirmOk();
    await waitFor(cdp, `(document.querySelector("#contactResultCount")||{}).innerText.trim().startsWith("15/")`, { label: "2 contacts bulk deleted" });
    await waitFor(cdp, `!!document.querySelector("#toastContainer .toast-undo-btn")`, { label: "contact bulk undo button" });
    await evaluate(cdp, `(() => { const btns = document.querySelectorAll("#toastContainer .toast-undo-btn"); btns[btns.length - 1].click(); return true; })()`);
    await waitFor(cdp, `(document.querySelector("#contactResultCount")||{}).innerText.trim().startsWith("17/")`, { label: "bulk deleted contacts restored" });
    await evaluate(cdp, `(() => { const s = document.querySelector("#contactPageSize"); s.value = "20"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(120);
    assert.strictEqual(await count("#pageContent .contact-table tbody tr"), 17, "contacts page size restored to 20");
  });

  await check("phase 1.18: global search palette (Ctrl+K), keyboard nav & result routing", async () => {
    await go("dashboard");
    await evaluate(cdp, `document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })); true`);
    await waitFor(cdp, `!document.querySelector("#globalSearchOverlay").hidden && document.activeElement && document.activeElement.id === "globalSearchInput"`, { label: "global search opened by Ctrl+K" });
    await evaluate(cdp, `(() => { const i = document.querySelector("#globalSearchInput"); i.value = "maersk"; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelectorAll("#globalSearchResults .gsearch-item").length >= 2`, { label: "global search results for maersk" });
    const activeBefore = await evaluate(cdp, `(document.querySelector("#globalSearchResults .gsearch-item.is-active") || {}).id`);
    await evaluate(cdp, `(() => { const i = document.querySelector("#globalSearchInput"); i.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); return true; })()`);
    await sleep(120);
    const activeAfter = await evaluate(cdp, `(document.querySelector("#globalSearchResults .gsearch-item.is-active") || {}).id`);
    assert.notStrictEqual(activeBefore, activeAfter, "ArrowDown should move active search result");
    await evaluate(cdp, `(() => { const i = document.querySelector("#globalSearchInput"); i.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true; })()`);
    await sleep(120);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#globalSearchOverlay").hidden`), true, "Escape should close global search");
    await click("#btnGlobalSearch");
    await waitFor(cdp, `document.activeElement && document.activeElement.id === "globalSearchInput"`, { label: "global search reopened by topbar button" });
    await evaluate(cdp, `(() => { const i = document.querySelector("#globalSearchInput"); i.value = "SHP-261204"; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `Array.from(document.querySelectorAll("#globalSearchResults .gsearch-item")).some((el) => el.innerText.includes("SHP-261204"))`, { label: "shipment result in global search" });
    await evaluate(cdp, `(() => { const i = document.querySelector("#globalSearchInput"); i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelector("#globalSearchOverlay").hidden && document.querySelector("#shipDetailCard").innerText.includes("SHP-261204") && !!document.querySelector(".nav-item[data-view='shipments'].active")`, { label: "global search opened shipment" });
    await click("#btnGlobalSearch");
    await evaluate(cdp, `(() => { const i = document.querySelector("#globalSearchInput"); i.value = "Minh Thư"; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `Array.from(document.querySelectorAll("#globalSearchResults .gsearch-item")).some((el) => el.innerText.includes("Liên hệ"))`, { label: "contact result in global search" });
    await evaluate(cdp, `(() => { const el = Array.from(document.querySelectorAll("#globalSearchResults .gsearch-item")).find((x) => x.innerText.includes("Liên hệ")); el.click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("Chi tiết liên hệ")`, { label: "global search opened contact detail" });
    await click("#closeModalBtn");
    await sleep(120);
    await click("#btnGlobalSearch");
    await evaluate(cdp, `(() => { const i = document.querySelector("#globalSearchInput"); i.value = "zzz-khong-ton-tai-118"; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelector("#globalSearchResults .gsearch-empty") !== null`, { label: "global search empty state" });
    await click("#btnCloseGlobalSearch");
    await waitFor(cdp, `document.querySelector("#globalSearchOverlay").hidden`, { label: "global search closed by button" });
  });

  await check("phase 1.18: shipment report print + modal focus trap/ARIA", async () => {
    await go("shipments");
    await click("#btnPrintShipReport");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#printArea") && document.querySelector("#modalTitle").innerText.includes("In báo cáo")`, { label: "ship report print preview" });
    const reportText = await text("#modalBody");
    const reportLower = reportText.toLowerCase();
    assert.ok(reportLower.includes("báo cáo tổng hợp lô hàng") && reportLower.includes("tổng lô (theo bộ lọc)"), "report content missing");
    await click("#btnClosePrint");
    await sleep(120);
    await click("#btnAddShipment");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#shipmentForm")`, { label: "modal for focus trap" });
    const trapForward = await evaluate(cdp, `(() => { const modal = document.querySelector("#actionModal"); const box = modal.querySelector(".modal-box"); const items = Array.from(box.querySelectorAll('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href]')).filter((el) => !el.closest(".sr-only") && el.getBoundingClientRect().width > 0); items[items.length - 1].focus(); modal.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })); return document.activeElement === items[0]; })()`);
    assert.strictEqual(trapForward, true, "Tab from last focusable should wrap to first inside modal");
    const trapBackward = await evaluate(cdp, `(() => { const modal = document.querySelector("#actionModal"); const box = modal.querySelector(".modal-box"); const items = Array.from(box.querySelectorAll('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href]')).filter((el) => !el.closest(".sr-only") && el.getBoundingClientRect().width > 0); items[0].focus(); modal.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true })); return document.activeElement === items[items.length - 1]; })()`);
    assert.strictEqual(trapBackward, true, "Shift+Tab from first focusable should wrap to last inside modal");
    await click("#btnCancelShipForm");
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open")`, { label: "focus trap modal closed" });
  });

  await check("core shipment workflow: stage guards and order-to-cash progression (RAM)", async () => {
    await go("shipments");
    // guard: SHP-261211 is at booking with status requested -> blocked from -> docs
    await click('.ship-open-btn[data-ship-id="SHP-261211"]');
    await waitFor(cdp, `document.querySelector("#shipDetailCard").innerText.includes("SHP-261211")`, { label: "SHP-261211 detail" });
    await evaluate(cdp, `document.querySelector("#toastContainer").innerHTML = ""; true`);
    await click("#btnShipMoveNext");
    await sleep(150);
    assert.ok((await text("#toastContainer")).toLowerCase().includes("booking chưa được hãng tàu xác nhận"), "booking guard toast missing");
    let cur = await text("#shipDetailCard .ship-step.is-current");
    assert.ok(cur.toLowerCase().includes("booking"), "stage should stay at Booking after blocked advance: " + cur);
    // create a clean shipment for the happy path
    await click("#btnAddShipment");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#shipmentForm")`, { label: "happy path form" });
    await evaluate(cdp, `(() => {
      const set = (id, v) => { const el = document.querySelector("#" + id); el.value = v; };
      set("sfOps", "ops-import"); set("sfCustomer", "Công ty Happy Path"); set("sfRoute", "Tokyo → Hải Phòng");
      set("sfMode", "FCL 20'DC"); set("sfService", "FCL import"); set("sfIncoterm", "FOB"); set("sfOwner", "Vũ Thị Lan");
      set("sfEtd", "22/12/2026"); set("sfEta", "28/12/2026"); set("sfCargo", "Hàng happy path"); set("sfHs", "1234.56.78");
      set("sfCartons", "5"); set("sfGross", "300"); set("sfCbm", "1.2"); set("sfNote", "Kiểm thử luồng");
      document.querySelector("#btnSaveShipForm").click(); return true;
    })()`);
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#shipDetailCard").innerText.includes("Công ty Happy Path")`, { label: "happy shipment created" });
    const shipped = await evaluate(cdp, `({ id: (document.querySelector("#shipDetailCard .card-title") || {}).innerText || "" })`);
    assert.ok(/IMP-2612\d\d/.test(shipped.id), "new import shipment id not shown: " + shipped.id);
    // new -> booking
    await click("#btnShipMoveNext");
    await sleep(150);
    assert.ok((await text("#shipDetailCard .ship-step.is-current")).toLowerCase().includes("booking"), "new -> booking failed");
    // confirm booking
    await click('.ship-tab[data-ship-tab="booking"]');
    await sleep(120);
    await evaluate(cdp, `(() => { document.querySelector("#bkStatus").value = "confirmed"; document.querySelector("#bkCarrier").value = "Test Carrier"; document.querySelector("#bkNo").value = "TEST-BKG-01"; document.querySelector("#bkVessel").value = "Test Vessel"; document.querySelector("#bkVoyage").value = "001N"; document.querySelector("#btnSaveBooking").click(); return true; })()`);
    await sleep(150);
    // booking -> docs is allowed now
    await click("#btnShipMoveNext");
    await sleep(150);
    assert.ok((await text("#shipDetailCard .ship-step.is-current")).toLowerCase().includes("chuẩn bị chứng từ"), "booking(confirmed) -> docs failed");
    // docs -> customs blocked without declaration number
    await evaluate(cdp, `document.querySelector("#toastContainer").innerHTML = ""; true`);
    await click("#btnShipMoveNext");
    await sleep(150);
    assert.ok((await text("#toastContainer")).toLowerCase().includes("chưa nhập số tờ khai hải quan"), "declaration guard toast missing");
    assert.ok((await text("#shipDetailCard .ship-step.is-current")).toLowerCase().includes("chuẩn bị chứng từ"), "stage should stay at docs");
    // fill customs + cleared -> docs -> customs -> transit -> delivered
    await click('.ship-tab[data-ship-tab="customs"]');
    await sleep(120);
    await evaluate(cdp, `(() => { document.querySelector("#csDeclNo").value = "306777777777"; document.querySelector("#csStatus").value = "cleared"; document.querySelector("#btnSaveCustoms").click(); return true; })()`);
    await sleep(150);
    await click("#btnShipMoveNext"); await sleep(150);
    assert.ok((await text("#shipDetailCard .ship-step.is-current")).toLowerCase().includes("hải quan"), "docs -> customs failed");
    await click("#btnShipMoveNext"); await sleep(150);
    assert.ok((await text("#shipDetailCard .ship-step.is-current")).toLowerCase().includes("đang vận chuyển"), "customs(cleared) -> transit failed");
    await click("#btnShipMoveNext"); await sleep(150);
    assert.ok((await text("#shipDetailCard .ship-step.is-current")).toLowerCase().includes("đã giao hàng"), "transit -> delivered failed");
    // delivered -> billed blocked without invoice
    await evaluate(cdp, `document.querySelector("#toastContainer").innerHTML = ""; true`);
    await click("#btnShipMoveNext"); await sleep(150);
    assert.ok((await text("#toastContainer")).toLowerCase().includes("chưa phát hành hóa đơn"), "invoice guard toast missing");
    // issue invoice & amount -> billed
    await click('.ship-tab[data-ship-tab="invoice"]');
    await sleep(120);
    await evaluate(cdp, `(() => { document.querySelector("#ivNo").value = "INV-HAPPY-001"; document.querySelector("#ivAmount").value = "10000000"; document.querySelector("#btnSaveInvoice").click(); return true; })()`);
    await sleep(150);
    await click("#btnShipMoveNext"); await sleep(150);
    assert.ok((await text("#shipDetailCard .ship-step.is-current")).toLowerCase().includes("đã xuất hóa đơn"), "delivered(invoice) -> billed failed");
    // billed -> closed blocked until paid
    await evaluate(cdp, `document.querySelector("#toastContainer").innerHTML = ""; true`);
    await click("#btnShipMoveNext"); await sleep(150);
    assert.ok((await text("#toastContainer")).toLowerCase().includes("chưa được thanh toán đủ"), "payment guard toast missing");
    await click('.ship-tab[data-ship-tab="invoice"]');
    await sleep(120);
    await click("#btnPayFull");
    await sleep(150);
    await click("#btnShipMoveNext"); await sleep(150);
    assert.ok((await text("#shipDetailCard .ship-step.is-current")).toLowerCase().includes("đã đóng lô"), "billed(paid) -> closed failed");
    // cleanup: delete the happy path shipment
    const happyId = await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#pageContent .ship-core-table tbody tr")).find((tr) => tr.innerText.includes("Công ty Happy Path")); if (!row) return null; const id = row.innerText.match(/(IMP-\\d+)/); row.querySelector(".ship-delete-btn").click(); return id ? id[1] : "deleted"; })()`);
    assert.ok(happyId && happyId !== null, "cleanup delete button missing");
    await confirmOk();
    await waitFor(cdp, `document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 5`, { label: "happy path shipment cleaned up" });
  });

  await check("shipment automation: auto document numbers + audit history", async () => {
    await go("shipments");
    await click("#btnAddShipment");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#shipmentForm")`, { label: "automation shipment form" });
    await evaluate(cdp, `(() => {
      const set = (id, v) => { const el = document.querySelector("#" + id); el.value = v; };
      set("sfOps", "ops-export"); set("sfCustomer", "Công ty Tự Động"); set("sfRoute", "Hải Phòng → Tokyo");
      set("sfEtd", "20/12/2026"); set("sfEta", "26/12/2026"); set("sfOwner", "Nguyễn Thu Hà");
      document.querySelector("#btnSaveShipForm").click(); return true;
    })()`);
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#shipDetailCard").innerText.includes("Công ty Tự Động")`, { label: "automation shipment created" });
    const newId = await evaluate(cdp, `((document.querySelector("#shipDetailCard .card-title") || {}).innerText || "").match(/SHP-2612\\d\\d/)?.[0] || ""`);
    assert.ok(/SHP-2612\d\d/.test(newId), "auto new shipment id missing: " + newId);
    // history tab shows creation log with current user
    await click('.ship-tab[data-ship-tab="history"]');
    await sleep(120);
    const hist0 = await text("#shipTabBody .ship-history-list");
    assert.ok(hist0.includes("Tạo lô hàng") && hist0.includes("Trần Minh Quân"), "creation audit entry missing: " + hist0.slice(0, 220));
    // booking auto number
    await click('.ship-tab[data-ship-tab="booking"]');
    await sleep(120);
    await evaluate(cdp, `(() => { document.querySelector("#bkStatus").value = "confirmed"; document.querySelector("#bkCarrier").value = "Test Line"; document.querySelector("#btnSaveBooking").click(); return true; })()`);
    await sleep(150);
    const bkNo = await evaluate(cdp, `document.querySelector("#bkNo").value`);
    assert.ok(/^BKG-2612-\d{3}$/.test(bkNo), "booking number not auto-generated: " + bkNo);
    // quote auto number
    await click('.ship-tab[data-ship-tab="quote"]');
    await sleep(120);
    await click("#btnAddQuoteItem");
    await sleep(120);
    await evaluate(cdp, `(() => { const rows = Array.from(document.querySelectorAll("#shipTabBody .quote-item-row")); const row = rows[rows.length - 1]; const set = (f, v) => { row.querySelector('[data-qi-field="' + f + '"]').value = v; }; set("desc", "Ocean freight"); set("qty", "1"); set("unit", "lô"); set("unitPrice", "1000000"); document.querySelector("#btnSaveQuote").click(); return true; })()`);
    await sleep(150);
    const qtNo = await evaluate(cdp, `document.querySelector("#qtNo").value`);
    assert.ok(/^QT-2612-\d{3}$/.test(qtNo), "quote number not auto-generated: " + qtNo);
    // customs auto number
    await click('.ship-tab[data-ship-tab="customs"]');
    await sleep(120);
    await click("#btnSaveCustoms");
    await sleep(150);
    const tkNo = await evaluate(cdp, `document.querySelector("#csDeclNo").value`);
    assert.ok(/^TK-2612-\d{3}$/.test(tkNo), "declaration number not auto-generated: " + tkNo);
    // invoice auto number (only when amount > 0)
    await click('.ship-tab[data-ship-tab="invoice"]');
    await sleep(120);
    await evaluate(cdp, `(() => { document.querySelector("#ivAmount").value = "1000000"; document.querySelector("#btnSaveInvoice").click(); return true; })()`);
    await sleep(150);
    const invNo = await evaluate(cdp, `document.querySelector("#ivNo").value`);
    assert.ok(/^INV-2612-\d{3}$/.test(invNo), "invoice number not auto-generated: " + invNo);
    // history records all saves
    await click('.ship-tab[data-ship-tab="history"]');
    await sleep(120);
    const hist = await text("#shipTabBody .ship-history-list");
    ["Lưu booking", "Lưu báo giá", "Lưu tờ khai hải quan", "Lưu hóa đơn"].forEach((action) => {
      assert.ok(hist.includes(action), "audit entry missing: " + action + " in " + hist.slice(0, 260));
    });
    assert.ok(hist.includes(bkNo) || hist.includes(qtNo), "auto numbers should appear in history");
    // cleanup
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#pageContent .ship-core-table tbody tr")).find((tr) => tr.innerText.includes("Công ty Tự Động")); if (!row) throw new Error("automation row missing"); row.querySelector(".ship-delete-btn").click(); return true; })()`);
    await confirmOk();
    await waitFor(cdp, `document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 5`, { label: "automation shipment cleaned up" });
  });

  await check("shipment output: quote/invoice print preview + CSV export", async () => {
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261201"]');
    await waitFor(cdp, `document.querySelector("#shipDetailCard").innerText.includes("SHP-261201")`, { label: "print source shipment" });
    await click('.ship-tab[data-ship-tab="quote"]');
    await sleep(120);
    await click("#btnPrintQuote");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#printArea") && document.querySelector("#modalTitle").innerText.includes("In báo giá")`, { label: "quote print preview" });
    const qtPrint = await text("#printArea");
    assert.ok(qtPrint.includes("BÁO GIÁ VẬN CHUYỂN") && qtPrint.includes("QT-2612-001") && qtPrint.includes("Ocean freight HPH → LAX") && qtPrint.includes("101.500.000 VNĐ") && qtPrint.includes("SHP-261201") && qtPrint.includes("Bản mô phỏng"), "quote print content missing: " + qtPrint.slice(0, 220));
    await evaluate(cdp, `window.__printed = false; window.print = () => { window.__printed = true; }; true`);
    await click("#btnDoPrint");
    await sleep(150);
    assert.ok(await evaluate(cdp, `window.__printed === true`), "print() was not invoked");
    await click("#btnClosePrint");
    await sleep(120);
    // invoice print
    await click('.ship-tab[data-ship-tab="invoice"]');
    await sleep(120);
    await click("#btnPrintInvoice");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#printArea") && document.querySelector("#modalTitle").innerText.includes("In hóa đơn")`, { label: "invoice print preview" });
    const invPrint = await text("#printArea");
    const invPrintLower = invPrint.toLowerCase();
    assert.ok(invPrintLower.includes("hóa đơn thanh toán") && invPrint.includes("INV-2612-001") && invPrint.includes("101.500.000 VNĐ") && invPrintLower.includes("còn lại") && invPrint.includes("SHP-261201"), "invoice print content missing: " + invPrint.slice(0, 220));
    await click("#btnClosePrint");
    await sleep(120);
    // CSV export (capture generated blob)
    await go("shipments");
    await evaluate(cdp, `document.querySelector("#toastContainer").innerHTML = ""; true`);
    await evaluate(cdp, `(() => { const orig = URL.createObjectURL.bind(URL); window.__csvBlob = null; URL.createObjectURL = (b) => { window.__csvBlob = b; return orig(b); }; window.__restoreCreate = () => { URL.createObjectURL = orig; }; return true; })()`);
    await click("#btnExportShipments");
    await sleep(250);
    assert.ok((await text("#toastContainer")).includes("CSV"), "CSV export toast missing");
    const csvInfo = await evaluate(cdp, `(async () => { const t = window.__csvBlob ? await window.__csvBlob.text() : ""; if (window.__restoreCreate) window.__restoreCreate(); return { len: t.length, head: t.slice(0, 180), hasHeader: t.includes("Mã lô"), hasSHP: t.includes("SHP-261201"), hasIMP: t.includes("IMP-261198") }; })()`);
    assert.ok(csvInfo.hasHeader && csvInfo.hasSHP && csvInfo.hasIMP && csvInfo.len > 300, "CSV content missing: " + JSON.stringify(csvInfo));
  });

  await check("shipment CSV import: template download, valid rows imported, invalid rows reported", async () => {
    await go("shipments");
    // template download
    await evaluate(cdp, `(() => { const orig = URL.createObjectURL.bind(URL); window.__csvBlob = null; URL.createObjectURL = (b) => { window.__csvBlob = b; return orig(b); }; window.__restoreCreate = () => { URL.createObjectURL = orig; }; return true; })()`);
    await click("#btnTemplateShipments");
    await sleep(200);
    const tpl = await evaluate(cdp, `(async () => { const t = window.__csvBlob ? await window.__csvBlob.text() : ""; if (window.__restoreCreate) window.__restoreCreate(); return { len: t.length, hasHeader: t.includes("Mã lô") && t.includes("Khách hàng") && t.includes("ETD") && t.includes("Gross kg") }; })()`);
    assert.ok(tpl.hasHeader && tpl.len > 150, "CSV template content missing: " + JSON.stringify(tpl));
    // import mixed valid/invalid CSV
    const csvContent = [
      ["Mã lô", "Mảng", "Khách hàng", "Tuyến", "Phương thức", "Dịch vụ", "Incoterm", "ETD", "ETA", "Người phụ trách", "Hàng hoá", "HS Code", "Số kiện", "Gross kg", "CBM", "Ghi chú"].join(","),
      ',Xuất khẩu US / EU (Sea & Air),"Công ty CSV A",Hải Phòng → Los Angeles,FCL 2×40\'HC,FCL export,FOB,20/12/2026,26/12/2026,Nguyễn Thu Hà,"Hàng điện tử, mẫu",85176299,100,2000,15.5,"Dòng hợp lệ 1"',
      'SHP-261398,ops-import,Công ty CSV B,Busan → Hải Phòng,LCL,LCL consol,CIF,21/12/2026,28/12/2026,Vũ Thị Lan,"Hàng mẫu",85176299,50,800,4.2,"Dòng hợp lệ 2"',
      ',ops-export,Công ty CSV Lỗi,Hải Phòng → LAX,FCL 2×40\'HC,FCL export,FOB,32/13/2026,26/12/2026,Nguyễn Thu Hà,"Hàng lỗi",85176299,10,100,1,"Ngày sai"',
      ',ops-export,,Hải Phòng → LAX,FCL 2×40\'HC,FCL export,FOB,20/12/2026,26/12/2026,Nguyễn Thu Hà,"Hàng lỗi",85176299,10,100,1,"Thiếu khách"',
      'SHP-261201,ops-export,Trùng mã,Hải Phòng → LAX,FCL 2×40\'HC,FCL export,FOB,20/12/2026,26/12/2026,Nguyễn Thu Hà,"Hàng lỗi",85176299,10,100,1,"Trùng mã"'
    ].join("\r\n");
    await evaluate(cdp, `(() => {
      const file = new File([${JSON.stringify(csvContent)}], "lo-hang-test.csv", { type: "text/csv" });
      const dt = new DataTransfer(); dt.items.add(file);
      const input = document.querySelector("#shipCsvInput");
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`);
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("Kết quả nhập CSV")`, { timeout: 4000, label: "import result modal" });
    const resultText = await text("#modalBody");
    assert.ok(resultText.includes("Đã nhập 2") || resultText.includes("2 lô"), "import success summary missing: " + resultText.slice(0, 220));
    assert.ok(resultText.includes("Dòng lỗi / bỏ qua (3)"), "import error count missing: " + resultText.slice(0, 300));
    assert.ok(resultText.includes("ETD phải theo định dạng dd/mm/yyyy") && resultText.includes("thiếu Khách hàng") && resultText.includes("đã tồn tại"), "import row error details missing: " + resultText.slice(0, 420));
    await click("#btnCloseImportResult");
    await sleep(150);
    await waitFor(cdp, `document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 7`, { label: "imported rows in table" });
    assert.strictEqual((await text("#navShipmentCount")).trim(), "7", "nav shipment count should be 7 after import");
    assert.ok((await text("#shipDetailCard")).includes("Công ty CSV A"), "first imported shipment should be selected");
    // cleanup imported rows
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#pageContent .ship-core-table tbody tr")).find((tr) => tr.innerText.includes("Công ty CSV A")); if (!row) throw new Error("CSV A row missing"); row.querySelector(".ship-delete-btn").click(); return true; })()`);
    await confirmOk();
    await waitFor(cdp, `document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 6`, { label: "CSV A removed" });
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#pageContent .ship-core-table tbody tr")).find((tr) => tr.innerText.includes("Công ty CSV B")); if (!row) throw new Error("CSV B row missing"); row.querySelector(".ship-delete-btn").click(); return true; })()`);
    await confirmOk();
    await waitFor(cdp, `document.querySelectorAll("#pageContent .ship-core-table tbody tr").length === 5`, { label: "CSV B removed" });
    assert.strictEqual((await text("#navShipmentCount")).trim(), "5", "nav shipment count should return to 5");
  });

  await check("shipment rate card quote suggestion & history CSV export", async () => {
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261211"]');
    await waitFor(cdp, `document.querySelector("#shipDetailCard").innerText.includes("SHP-261211")`, { label: "rate card shipment" });
    await click('.ship-tab[data-ship-tab="quote"]');
    await sleep(120);
    const beforeQuote = await evaluate(cdp, `({ btn: document.querySelector("#btnQuoteFromRateCard") ? !document.querySelector("#btnQuoteFromRateCard").disabled : false, total: (document.querySelector(".quote-total-row") || {}).innerText || "", hasNote: document.querySelector("#shipTabBody").innerText.includes("rate card") })`);
    assert.ok(beforeQuote.btn && beforeQuote.hasNote && beforeQuote.total.includes("237.500.000"), "expected initial quote total 237.500.000 with rate card button: " + JSON.stringify(beforeQuote));
    await click("#btnQuoteFromRateCard");
    await confirmOk();
    await sleep(180);
    const afterQuote = await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#shipTabBody .quote-item-row"))[0]; return { total: (document.querySelector(".quote-total-row") || {}).innerText || "", note: (document.querySelector("#qtNote") || {}).value || "", firstDesc: row ? row.querySelector('[data-qi-field="desc"]').value : "", firstPrice: row ? row.querySelector('[data-qi-field="unitPrice"]').value : "" }; })()`);
    assert.ok(afterQuote.total.includes("225.500.000"), "rate card quote total should become 225.500.000: " + JSON.stringify(afterQuote));
    assert.ok(afterQuote.note.includes("Sinh từ rate card"), "rate card note missing: " + afterQuote.note);
    assert.strictEqual(afterQuote.firstPrice, "52000000", "4x40 rate card ocean unit price should be 52.000.000");
    await click('.ship-tab[data-ship-tab="history"]');
    await sleep(120);
    const histText = await text("#shipTabBody .ship-history-list");
    assert.ok(histText.includes("Điền báo giá từ rate card"), "rate card action missing in history");
    // history CSV export
    await evaluate(cdp, `document.querySelector("#toastContainer").innerHTML = ""; true`);
    await evaluate(cdp, `(() => { const orig = URL.createObjectURL.bind(URL); window.__csvBlob = null; URL.createObjectURL = (b) => { window.__csvBlob = b; return orig(b); }; window.__restoreCreate = () => { URL.createObjectURL = orig; }; return true; })()`);
    await click("#btnExportShipHistory");
    await sleep(250);
    assert.ok((await text("#toastContainer")).includes("CSV"), "history CSV toast missing");
    const histCsv = await evaluate(cdp, `(async () => { const t = window.__csvBlob ? await window.__csvBlob.text() : ""; if (window.__restoreCreate) window.__restoreCreate(); return { len: t.length, header: t.includes("Thời gian") && t.includes("Hành động"), seed: t.includes("Gửi yêu cầu duyệt"), id: t.includes("SHP-261211") }; })()`);
    assert.ok(histCsv.header && histCsv.seed && histCsv.id && histCsv.len > 150, "history CSV content missing: " + JSON.stringify(histCsv));
  });

  await check("RBAC: admin vs staff — role switch locks/unlocks actions across modules", async () => {
    // default role is admin
    await go("shipments");
    assert.strictEqual((await text("#authRoleBadge")).trim(), "Quản trị", "default role should be admin");
    assert.strictEqual(await count("#pageContent .ship-delete-btn:disabled"), 0, "admin delete buttons should be enabled");
    // permission matrix modal
    await click("#btnAuthInfo");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("Phân quyền")`, { label: "permission matrix" });
    const matrix = await text("#modalBody");
    const matrixLower = matrix.toLowerCase();
    assert.ok(matrixLower.includes("quản trị") && matrixLower.includes("nhân viên") && matrix.includes("Xoá lô hàng") && matrix.includes("Duyệt / từ chối yêu cầu"), "permission matrix content missing");
    await click("#btnClosePermInfo");
    await sleep(120);
    // switch to staff
    await evaluate(cdp, `(() => { const s = document.querySelector("#authUserSelect"); s.value = "u-staff-ha"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(200);
    assert.strictEqual((await text("#authRoleBadge")).trim(), "Nhân viên", "role badge should show Nhân viên");
    assert.ok((await text("#authPermNote")).length > 20, "role note missing");
    // shipments list: delete disabled, edit enabled
    assert.strictEqual(await count("#pageContent .ship-core-table tbody tr"), 5, "shipments list should still show 5");
    assert.strictEqual(await count("#pageContent .ship-delete-btn:disabled"), 5, "staff should have 5 disabled delete buttons");
    assert.strictEqual(await count("#pageContent .ship-edit-btn:disabled"), 0, "staff should still edit shipments");
    // open SHP-261204: booking/quote/customs editable, invoice read-only, approvals locked
    await click('.ship-open-btn[data-ship-id="SHP-261204"]');
    await waitFor(cdp, `document.querySelector("#shipDetailCard").innerText.includes("SHP-261204")`, { label: "staff detail" });
    await click('.ship-tab[data-ship-tab="booking"]');
    await sleep(120);
    assert.strictEqual(await count("#btnSaveBooking:disabled"), 0, "staff should still edit booking");
    await click('.ship-tab[data-ship-tab="quote"]');
    await sleep(120);
    assert.strictEqual(await count("#btnSaveQuote:disabled"), 0, "staff should still edit quotes");
    await click('.ship-tab[data-ship-tab="customs"]');
    await sleep(120);
    assert.strictEqual(await count("#btnSaveCustoms:disabled"), 0, "staff should still edit customs");
    await click('.ship-tab[data-ship-tab="invoice"]');
    await sleep(120);
    const invLock = await evaluate(cdp, `({ noDisabled: document.querySelector("#ivNo").disabled, saveDisabled: document.querySelector("#btnSaveInvoice").disabled, payDisabled: document.querySelector("#btnAddPayment").disabled, fullDisabled: document.querySelector("#btnPayFull").disabled, note: document.querySelector("#shipTabBody").innerText })`);
    assert.ok(invLock.noDisabled && invLock.saveDisabled && invLock.payDisabled && invLock.fullDisabled, "staff invoice controls should be disabled: " + JSON.stringify(invLock));
    assert.ok(invLock.note.includes("Chỉ Quản trị được sửa hóa đơn"), "staff invoice notice missing");
    await click('.ship-tab[data-ship-tab="tasks"]');
    await sleep(120);
    // staff can still add a task (permitted)
    await evaluate(cdp, `(() => { document.querySelector("#newTaskTitle").value = "Việc nhân viên"; document.querySelector("#btnAddTask").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#shipTabBody .ship-task-list").innerText.includes("Việc nhân viên")`, { label: "staff task added" });
    // SHP-261211 still has a pending approval → staff sees it locked
    await click('.ship-open-btn[data-ship-id="SHP-261211"]');
    await waitFor(cdp, `document.querySelector("#shipDetailCard").innerText.includes("SHP-261211")`, { label: "staff detail 211" });
    await click('.ship-tab[data-ship-tab="tasks"]');
    await sleep(120);
    assert.ok((await text("#shipTabBody .ship-approval-list")).includes("Chỉ Quản trị được duyệt"), "staff approval buttons should be locked");
    assert.strictEqual(await count("#shipTabBody .ship-approval-btn:not(:disabled)"), 0, "staff should not have enabled approval buttons");
    // contacts: delete disabled, add enabled
    await go("contacts");
    assert.strictEqual(await count(".contact-delete-btn:disabled"), 17, "staff should have contact delete disabled");
    assert.strictEqual(await count("#btnAddContact:disabled"), 0, "staff should still add contacts");
    // containers: delete disabled, edit enabled
    await go("docs");
    assert.ok((await count(".alloc-delete-btn:disabled")) >= 1, "staff should not delete containers");
    assert.strictEqual(await count(".alloc-edit-btn:disabled"), 0, "staff can still edit containers");
    // workflows: toggles disabled, run enabled
    await go("workflows");
    assert.strictEqual(await count(".wf-toggle:disabled"), 6, "staff should not toggle workflows");
    assert.strictEqual(await count(".wf-run-btn:disabled"), 0, "staff can still run workflow test");
    // debit: run audit as staff (allowed), approve must be disabled
    await go("audit");
    await evaluate(cdp, `(() => { const cards = Array.from(document.querySelectorAll(".dn-select-card")); const card = cards.find((c) => c.innerText.includes("Chờ đối soát")) || cards[0]; if (card) card.click(); return true; })()`);
    await sleep(200);
    const canRun = await evaluate(cdp, `!!document.querySelector("#btnRunDnAudit")`);
    if (canRun) {
      await click("#btnRunDnAudit");
      await waitFor(cdp, `!!document.querySelector("#btnApproveDn") || !!document.querySelector("#dnAuditBody .kpi-grid")`, { timeout: 5000, label: "staff audit run" });
      await sleep(150);
    }
    const approveState = await evaluate(cdp, `(() => { const b = document.querySelector("#btnApproveDn"); return b ? { disabled: b.disabled, title: b.title } : null; })()`);
    if (approveState) {
      assert.ok(approveState.disabled, "staff debit approve button should be disabled");
      assert.ok((approveState.title || "").includes("Quản trị"), "staff debit approve title should mention Quản trị");
    }
    // switch back to admin
    await evaluate(cdp, `(() => { const s = document.querySelector("#authUserSelect"); s.value = "u-admin"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(200);
    assert.strictEqual((await text("#authRoleBadge")).trim(), "Quản trị", "role badge should return to Quản trị");
    await go("shipments");
    assert.strictEqual(await count("#pageContent .ship-delete-btn:disabled"), 0, "admin delete buttons should re-enable");
    await go("workflows");
    assert.strictEqual(await count(".wf-toggle:disabled"), 0, "admin workflow toggles should re-enable");
    // reload so later checks start from clean sample state (the audit run above marked a DN as audited)
    await navigate(cdp, pageUrl);
    await sleep(300);
    assert.strictEqual((await text("#authRoleBadge")).trim(), "Quản trị", "role should reset to admin after reload");
  });

  await check("contacts: list, search, group filters, empty state and detail modal", async () => {
    await go("contacts");
    assert.strictEqual(await count("#pageContent .contact-table tbody tr"), 17, "expected 17 contact rows");
    assert.strictEqual((await text("#navContactCount")).trim(), "17");
    // search by company name
    await evaluate(cdp, `(() => { const i = document.querySelector("#contactSearchInput"); i.value = "maersk"; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await sleep(200);
    assert.strictEqual(await count("#pageContent .contact-table tbody tr"), 1, "search did not narrow to 1");
    assert.ok((await text("#pageContent .contact-table tbody")).includes("Maersk Line Vietnam"));
    await evaluate(cdp, `(() => { const i = document.querySelector("#contactSearchInput"); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await sleep(200);
    assert.strictEqual(await count("#pageContent .contact-table tbody tr"), 17);
    // group filter counts
    for (const [filter, expected] of [["customer", 6], ["transport", 6], ["service", 2], ["internal", 3], ["all", 17]]) {
      await evaluate(cdp, `(() => { const b = Array.from(document.querySelectorAll(".contact-filter-btn")).find((el) => el.dataset.filter === ${JSON.stringify(filter)}); b.click(); return true; })()`);
      await sleep(150);
      assert.strictEqual(await count("#pageContent .contact-table tbody tr"), expected, `filter ${filter} row count`);
    }
    // no-result state + clear filter button
    await evaluate(cdp, `(() => { const i = document.querySelector("#contactSearchInput"); i.value = "zzz-khong-co"; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelector("#pageContent .contact-table tbody").innerText.toLowerCase().includes("không tìm thấy")`, { label: "contact empty state" });
    await click("#btnClearContactFilter");
    await waitFor(cdp, `document.querySelectorAll("#pageContent .contact-table tbody tr").length === 17`, { label: "contact filter cleared" });
    // detail modal (open on the Maersk row specifically)
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#pageContent .contact-table tbody tr")).find((tr) => tr.innerText.toLowerCase().includes("maersk line vietnam")); if (!row) throw new Error("maersk row missing"); row.querySelector(".contact-view-btn").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.toLowerCase().includes("chi tiết liên hệ")`, { label: "contact detail modal" });
    const detail = await text("#modalBody");
    assert.ok(detail.toLowerCase().includes("nguyễn minh thư") && detail.includes("0908 441 220"), "detail modal content missing");
    await click("#modalFooter .btn-outline");
    await sleep(120);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#actionModal").classList.contains("open")`), false, "detail modal did not close");
  });

  await check("contacts: validation, add, edit, CSV export and delete", async () => {
    await go("contacts");
    await click("#btnAddContact");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#contactForm")`, { label: "contact form" });
    // empty submit -> inline error, modal stays open
    await click("#btnSaveContact");
    await sleep(120);
    const err1 = await evaluate(cdp, `({ hidden: document.querySelector("#cfError").hidden, text: document.querySelector("#cfError").innerText, open: document.querySelector("#actionModal").classList.contains("open") })`);
    assert.strictEqual(err1.hidden, false, "empty form should show inline error");
    assert.ok(err1.text.includes("tên"), "error text missing");
    assert.ok(err1.open, "modal closed on validation error");
    // name only -> still error (needs phone or email)
    await evaluate(cdp, `(() => { document.querySelector("#cfName").value = "Liên hệ Test Demo"; document.querySelector("#btnSaveContact").click(); return true; })()`);
    await sleep(120);
    assert.ok((await evaluate(cdp, `document.querySelector("#cfError").innerText`)).includes("điện thoại hoặc email"), "contact-method validation missing");
    // fill required + optional fields, save
    await evaluate(cdp, `(() => { document.querySelector("#cfPhone").value = "0900 999 000"; document.querySelector("#cfEmail").value = "test@demo.vn"; document.querySelector("#cfGroup").value = "logistics"; document.querySelector("#cfTitle").value = "Điều phối test"; document.querySelector("#cfTags").value = "Test, Demo"; document.querySelector("#btnSaveContact").click(); return true; })()`);
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open") && document.querySelectorAll("#pageContent .contact-table tbody tr").length === 18`, { label: "contact added" });
    assert.strictEqual((await text("#navContactCount")).trim(), "18");
    assert.ok((await text("#pageContent .contact-table tbody")).includes("Liên hệ Test Demo"));
    // edit the new contact
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#pageContent .contact-table tbody tr")).find((tr) => tr.innerText.includes("Liên hệ Test Demo")); if (!row) throw new Error("new row missing"); row.querySelector(".contact-edit-btn").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#cfName") && document.querySelector("#cfName").value === "Liên hệ Test Demo"`, { label: "edit form prefilled" });
    await evaluate(cdp, `(() => { document.querySelector("#cfTitle").value = "Chức danh đã sửa"; document.querySelector("#btnSaveContact").click(); return true; })()`);
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#pageContent .contact-table tbody").innerText.includes("Chức danh đã sửa")`, { label: "contact edited" });
    // CSV export (Blob download; we assert UI feedback)
    await click("#btnExportContacts");
    await sleep(300);
    assert.ok((await text("#toastContainer")).includes("CSV"), "CSV export toast missing");
    // delete the test contact
    await evaluate(cdp, `(() => { const row = Array.from(document.querySelectorAll("#pageContent .contact-table tbody tr")).find((tr) => tr.innerText.includes("Liên hệ Test Demo")); row.querySelector(".contact-delete-btn").click(); return true; })()`);
    await confirmOk();
    await waitFor(cdp, `document.querySelectorAll("#pageContent .contact-table tbody tr").length === 17`, { label: "contact deleted" });
    assert.strictEqual((await text("#navContactCount")).trim(), "17");
  });

  await check("debit note audit + approval modal are labelled as simulation", async () => {
    await go("audit");
    await click("#btnRunDnAudit");
    await waitFor(cdp, `document.querySelector("#dnAuditBody").innerText.toLowerCase().includes("giá trị xác nhận đúng rate card")`, { label: "audit result" });
    assert.ok((await count("#dnAuditBody tr.row-bad")) >= 1, "expected highlighted discrepancy rows");
    await click("#btnApproveDn");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open")`, { label: "approval modal" });
    const modal = await evaluate(cdp, `({ hidden: document.querySelector("#actionModal").getAttribute("aria-hidden"), note: (document.querySelector("#modalFooter .modal-sim-note") || {}).innerText || "", btn: (document.querySelector("#modalFooter .btn-primary") || {}).innerText || "" })`);
    assert.strictEqual(modal.hidden, "false");
    assert.ok(modal.note.toLowerCase().includes("không gửi email/zalo thật"), "modal simulation note missing");
    assert.ok(modal.btn.toLowerCase().includes("mô phỏng"), "modal send button not labelled simulation: " + modal.btn);
    await click("#modalFooter .btn-primary");
    await sleep(200);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#actionModal").classList.contains("open")`), false, "modal did not close");
    assert.ok((await text("#toastContainer")).includes("[Mô phỏng]"), "toast missing simulation prefix");
  });

  await check("carrier search, filter, drawer and SLA email modal", async () => {
    await go("carriers");
    assert.strictEqual(await count("#pageContent tbody tr"), 7);
    await evaluate(cdp, `(() => { const i = document.querySelector("#carSearchInput"); i.value = "Maersk"; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await sleep(150);
    assert.strictEqual(await count("#pageContent tbody tr"), 1, "search filter did not narrow to 1");
    await evaluate(cdp, `(() => { const i = document.querySelector("#carSearchInput"); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await sleep(150);
    assert.strictEqual(await count("#pageContent tbody tr"), 7);
    await click(".open-car-drawer");
    await waitFor(cdp, `document.querySelector("#carrierDrawer").classList.contains("open")`, { label: "drawer open" });
    const drawer = await evaluate(cdp, `({ title: document.querySelector("#drawerTitle").innerText, hidden: document.querySelector("#carrierDrawer").getAttribute("aria-hidden"), score: !!document.querySelector("#drawerBody .drawer-score-value") })`);
    assert.strictEqual(drawer.title.toLowerCase(), "maersk line vietnam");
    assert.strictEqual(drawer.hidden, "false");
    assert.ok(drawer.score, "drawer score block missing");
    await click("#btnDraftSlaDrawer");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open")`, { label: "SLA modal" });
    assert.ok((await text("#modalTitle")).toLowerCase().includes("email soạn sẵn"));
    assert.ok((await text("#modalFooter")).toLowerCase().includes("mô phỏng"));
    await click("#closeModalBtn");
    await sleep(120);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#actionModal").classList.contains("open")`), false);
    // Escape closes drawer
    await click(".open-car-drawer");
    await waitFor(cdp, `document.querySelector("#carrierDrawer").classList.contains("open")`, { label: "drawer reopen" });
    await evaluate(cdp, `document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); true`);
    await sleep(120);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#carrierDrawer").classList.contains("open")`), false, "Escape did not close drawer");
  });

  await check("vision rescan and claim closing", async () => {
    await go("vision");
    await click("#btnRescanVision");
    await sleep(150);
    assert.ok((await text("#toastContainer")).includes("Đang quét"));
    const before = await count(".close-claim-btn");
    assert.ok(before >= 2);
    await click(".close-claim-btn");
    await sleep(200);
    assert.strictEqual(await count(".close-claim-btn"), before - 1, "claim was not closed");
  });

  await check("workflow test run, toggle state and badges", async () => {
    await go("workflows");
    const badgeBefore = await evaluate(cdp, `document.querySelector(".page-header .badge-success").innerText`);
    assert.ok(badgeBefore.includes("5/6"), "expected 5/6 active workflows, got " + badgeBefore);
    await click(".wf-run-btn");
    await waitFor(cdp, `Array.from(document.querySelectorAll(".wf-log-console")).some((el) => el.innerText.includes("Pipeline hoàn tất"))`, { timeout: 6000, label: "workflow run complete" });
    const runState = await evaluate(cdp, `({ disabled: document.querySelector(".wf-run-btn").disabled, lines: document.querySelectorAll(".wf-log-console .wf-log-line").length })`);
    assert.strictEqual(runState.disabled, false, "run button still disabled");
    assert.ok(runState.lines >= 2, "expected workflow log lines");
    await evaluate(cdp, `(() => { const c = document.querySelector(".wf-toggle"); c.checked = false; c.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(200);
    assert.ok((await evaluate(cdp, `document.querySelector(".page-header .badge-success").innerText`)).includes("4/6"), "toggle off did not update count");
    assert.strictEqual((await text(".sidebar-footer")).toLowerCase().includes("4/6 quy trình đang bật"), true, "sidebar counter not updated");
    await evaluate(cdp, `(() => { const c = document.querySelector(".wf-toggle"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(200);
    assert.ok((await evaluate(cdp, `document.querySelector(".page-header .badge-success").innerText`)).includes("5/6"), "toggle on did not restore count");
  });

  await check("copilot opens, answers a Debit Note question, closes", async () => {
    await click("#copilotFab");
    await waitFor(cdp, `document.querySelector("#copilotWindow").classList.contains("open")`, { label: "copilot open" });
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#copilotWindow").getAttribute("aria-hidden")`), "false");
    await evaluate(cdp, `(() => { const i = document.querySelector("#copilotInput"); i.value = "Tổng hợp sai lệch Debit Note"; document.querySelector("#copilotForm").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); return true; })()`);
    await waitFor(cdp, `document.querySelectorAll("#copilotMessages .chat-msg").length >= 3 && document.querySelector("#copilotMessages").innerText.includes("Sai lệch Debit Note")`, { timeout: 3000, label: "copilot reply" });
    await click("#closeCopilotBtn");
    await sleep(100);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#copilotWindow").classList.contains("open")`), false);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#copilotWindow").getAttribute("aria-hidden")`), "true");
  });

  await check("theme toggle: light/dark/system, persistence, print stays white", async () => {
    await go("dashboard");
    const initial = await evaluate(cdp, `({ theme: document.documentElement.getAttribute("data-theme"), mode: document.documentElement.getAttribute("data-theme-mode"), label: document.querySelector("#btnThemeToggle").getAttribute("aria-label"), menuHidden: document.querySelector("#themeMenu").hidden })`);
    assert.strictEqual(initial.theme, "light", "default theme should be light");
    assert.ok(initial.label.includes("Sáng"), "default label should mention Sáng: " + initial.label);
    assert.strictEqual(initial.menuHidden, true, "theme menu should start hidden");
    await click("#btnThemeToggle");
    await sleep(120);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#themeMenu").hidden`), false, "theme menu should open");
    assert.strictEqual(await count("#themeMenu .theme-option"), 3, "theme menu should have 3 options");
    await click('.theme-option[data-theme-mode="dark"]');
    await sleep(150);
    const dark = await evaluate(cdp, `({ theme: document.documentElement.getAttribute("data-theme"), mode: document.documentElement.getAttribute("data-theme-mode"), stored: localStorage.getItem("logiai-theme"), label: document.querySelector("#btnThemeToggle").getAttribute("aria-label"), expanded: document.querySelector("#btnThemeToggle").getAttribute("aria-expanded"), menuHidden: document.querySelector("#themeMenu").hidden, cardBg: getComputedStyle(document.querySelector(".card")).backgroundColor, bodyBgColor: getComputedStyle(document.body).backgroundColor })`);
    assert.strictEqual(dark.theme, "dark");
    assert.strictEqual(dark.mode, "dark");
    assert.strictEqual(dark.stored, "dark", "dark should persist to localStorage");
    assert.ok(dark.label.includes("Tối"), "dark label should mention Tối: " + dark.label);
    assert.strictEqual(dark.expanded, "false");
    assert.strictEqual(dark.menuHidden, true);
    assert.strictEqual(dark.cardBg, "rgb(20, 26, 33)", "dark card bg (ops theme): " + dark.cardBg);
    assert.strictEqual(dark.bodyBgColor, "rgb(15, 19, 24)", "dark body bg (ops theme): " + dark.bodyBgColor);
    // reload keeps dark
    await navigate(cdp, pageUrl);
    await sleep(300);
    const afterReload = await evaluate(cdp, `({ theme: document.documentElement.getAttribute("data-theme"), stored: localStorage.getItem("logiai-theme"), label: document.querySelector("#btnThemeToggle").getAttribute("aria-label") })`);
    assert.strictEqual(afterReload.theme, "dark", "dark theme should persist after reload");
    assert.ok(afterReload.label.includes("Tối"));
    // dark print preview keeps white paper
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261201"]');
    await waitFor(cdp, `document.querySelector("#shipDetailCard").innerText.includes("SHP-261201")`, { label: "theme test shipment" });
    await click('.ship-tab[data-ship-tab="quote"]');
    await sleep(120);
    await click("#btnPrintQuote");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#printArea")`, { label: "dark print preview" });
    const paper = await evaluate(cdp, `(() => { const p = document.querySelector("#printArea"); const cs = getComputedStyle(p); return { bg: cs.backgroundColor, color: cs.color }; })()`);
    assert.strictEqual(paper.bg, "rgb(255, 255, 255)", "print paper should stay white in dark: " + JSON.stringify(paper));
    await click("#btnClosePrint");
    await sleep(120);
    // system mode follows OS preference
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
    await click("#btnThemeToggle");
    await sleep(100);
    await click('.theme-option[data-theme-mode="system"]');
    await sleep(150);
    const sysDark = await evaluate(cdp, `({ theme: document.documentElement.getAttribute("data-theme"), mode: document.documentElement.getAttribute("data-theme-mode"), stored: localStorage.getItem("logiai-theme"), label: document.querySelector("#btnThemeToggle").getAttribute("aria-label") })`);
    assert.strictEqual(sysDark.stored, "system", "system mode persisted");
    assert.strictEqual(sysDark.mode, "system");
    assert.strictEqual(sysDark.theme, "dark", "system mode should follow emulated dark OS");
    assert.ok(sysDark.label.includes("Theo hệ thống"), "system label should mention Theo hệ thống: " + sysDark.label);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
    await sleep(250);
    let sysLightTheme = await evaluate(cdp, `document.documentElement.getAttribute("data-theme")`);
    if (sysLightTheme !== "light") {
      await click("#btnThemeToggle");
      await sleep(100);
      await click('.theme-option[data-theme-mode="system"]');
      await sleep(150);
      sysLightTheme = await evaluate(cdp, `document.documentElement.getAttribute("data-theme")`);
    }
    assert.strictEqual(sysLightTheme, "light", "system mode should follow emulated light OS");
    await cdp.send("Emulation.setEmulatedMedia", { features: [] });
    await click("#btnThemeToggle");
    await sleep(100);
    await click('.theme-option[data-theme-mode="light"]');
    await sleep(150);
    const back = await evaluate(cdp, `({ theme: document.documentElement.getAttribute("data-theme"), mode: document.documentElement.getAttribute("data-theme-mode"), stored: localStorage.getItem("logiai-theme"), label: document.querySelector("#btnThemeToggle").getAttribute("aria-label"), menuHidden: document.querySelector("#themeMenu").hidden })`);
    assert.strictEqual(back.theme, "light");
    assert.strictEqual(back.mode, "light");
    assert.strictEqual(back.stored, "light");
    assert.ok(back.label.includes("Sáng"));
    assert.strictEqual(back.menuHidden, true);
    await navigate(cdp, pageUrl);
    await sleep(250);
  });

  await check("notifications: unread badge, panel, mark-all read, click opens shipment tab", async () => {
    await navigate(cdp, pageUrl);
    await sleep(300);
    const initial = await evaluate(cdp, `({ badge: (document.querySelector("#notifBadge") || {}).textContent, hidden: document.querySelector("#notifBadge").hidden, label: document.querySelector("#btnNotifications").getAttribute("aria-label"), panelHidden: document.querySelector("#notifPanel").hidden })`);
    assert.ok(initial.panelHidden && initial.hidden === false && Number(initial.badge) >= 1, "notifications should start with unread items: " + JSON.stringify(initial));
    const unread0 = Number(initial.badge);
    await click("#btnNotifications");
    await waitFor(cdp, `!document.querySelector("#notifPanel").hidden`, { label: "notification panel" });
    const items = await count(".notif-item");
    assert.ok(items >= 4, "expected at least 4 notifications, got " + items);
    assert.ok((await text("#notifSummary")).includes("chưa đọc"), "notification summary missing");
    const firstText = await text(".notif-item");
    assert.ok(firstText.includes("Duyệt thanh toán") && firstText.includes("SHP-261201"), "first notification should be 2-level payment approval: " + firstText.slice(0, 140));
    await click(".notif-item");
    await waitFor(cdp, `document.querySelector("#pageContent h2") && document.querySelector("#pageContent h2").innerText.includes("Lô hàng") && document.querySelector(".ship-tab.active") && document.querySelector(".ship-tab.active").innerText.includes("Công việc")`, { label: "notification deep link to tasks" });
    const after = await evaluate(cdp, `({ panelHidden: document.querySelector("#notifPanel").hidden, badge: document.querySelector("#notifBadge").textContent, detail: document.querySelector("#shipDetailCard .card-title").innerText, hash: location.hash })`);
    assert.ok(after.panelHidden, "panel should close after click");
    assert.ok(after.detail.includes("SHP-261201"), "should select SHP-261201: " + after.detail);
    assert.strictEqual(after.hash, "#/shipments/SHP-261201/tasks", "hash should reflect shipment tasks deep link: " + after.hash);
    assert.strictEqual(Number(after.badge), unread0 - 1, "unread badge should decrease by 1");
    await click("#btnNotifications");
    await waitFor(cdp, `!document.querySelector("#notifPanel").hidden`, { label: "notification panel reopen" });
    await click("#btnMarkAllNotifs");
    await sleep(200);
    const marked = await evaluate(cdp, `({ badgeHidden: document.querySelector("#notifBadge").hidden, summary: document.querySelector("#notifSummary").textContent, readCount: document.querySelectorAll(".notif-item.is-read").length, total: document.querySelectorAll(".notif-item").length })`);
    assert.ok(marked.badgeHidden && marked.summary.includes("0 chưa đọc") && marked.readCount === marked.total, "mark all read failed: " + JSON.stringify(marked));
    await evaluate(cdp, `document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); true`);
    await sleep(120);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#notifPanel").hidden`), true, "Escape should close notification panel");
  });

  await check("approvals: 2-level payment, comment, history, withdraw request", async () => {
    const cardSel = '.ship-approval[data-approval-id="ap-201-2"]';
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261201"]');
    await sleep(180);
    await click('.ship-tab[data-ship-tab="tasks"]');
    await sleep(150);
    const before = await evaluate(cdp, `(() => { const c = document.querySelector('${cardSel}'); return { text: c.innerText, buttons: Array.from(c.querySelectorAll('.ship-approval-btn')).map((b) => b.innerText) }; })()`);
    assert.ok(before.text.includes("Chờ duyệt cấp 1/2"), "2-level status missing: " + before.text.slice(0, 140));
    assert.ok(before.buttons.some((x) => x.includes("Duyệt cấp 1/2")), "level-1 approve button missing: " + JSON.stringify(before.buttons));
    await evaluate(cdp, `document.querySelector('${cardSel} .ship-approval-btn[data-decision="approved"]').click(); true`);
    await waitFor(cdp, `document.querySelector('${cardSel}').innerText.includes("Chờ duyệt cấp 2/2")`, { label: "approval level 1 done" });
    const lvl1 = await evaluate(cdp, `Array.from(document.querySelectorAll('${cardSel} .ship-approval-btn')).map((b) => b.innerText)`);
    assert.ok(lvl1.some((x) => x.includes("Duyệt cấp 2/2")), "level-2 approve button missing: " + JSON.stringify(lvl1));
    await evaluate(cdp, `(() => { const i = document.querySelector('.approval-comment-input[data-approval-id="ap-201-2"]'); i.value = "Đã kiểm tra số tiền, đồng ý cấp 1."; document.querySelector('.approval-comment-btn[data-approval-id="ap-201-2"]').click(); return true; })()`);
    await waitFor(cdp, `document.querySelector('${cardSel}').innerText.includes("Đã kiểm tra số tiền")`, { label: "approval comment added" });
    await evaluate(cdp, `Array.from(document.querySelectorAll('${cardSel} .ship-approval-btn')).find((b) => b.dataset.decision === "approved").click(); true`);
    await waitFor(cdp, `document.querySelector('${cardSel}').innerText.includes("Đã duyệt") && document.querySelector('${cardSel}').innerText.includes("Cấp 2")`, { label: "approval final level 2" });
    const done = await evaluate(cdp, `(() => { const c = document.querySelector('${cardSel}'); return { buttons: c.querySelectorAll('.ship-approval-btn').length, text: c.innerText }; })()`);
    assert.strictEqual(done.buttons, 0, "pending buttons should disappear after final approval");
    assert.ok(done.text.includes("Đã kiểm tra số tiền"), "comment should remain visible after approval");
    await click('.ship-tab[data-ship-tab="history"]');
    await sleep(150);
    const hist = await text("#shipTabBody .ship-history-list");
    assert.ok(hist.includes("Duyệt cấp 1/2") && hist.includes("Duyệt yêu cầu"), "approval history entries missing: " + hist.slice(0, 220));
    // withdraw pending approval on SHP-261204
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261204"]');
    await sleep(180);
    await click('.ship-tab[data-ship-tab="tasks"]');
    await sleep(150);
    const ap204 = '.ship-approval[data-approval-id="ap-204-1"]';
    assert.ok(await evaluate(cdp, `!!document.querySelector('${ap204} .ship-approval-btn[data-decision="withdrawn"]')`), "withdraw button missing on pending approval");
    await evaluate(cdp, `document.querySelector('${ap204} .ship-approval-btn[data-decision="withdrawn"]').click(); true`);
    await waitFor(cdp, `document.querySelector('${ap204}').innerText.includes("Đã rút")`, { label: "approval withdrawn" });
    assert.strictEqual(await evaluate(cdp, `document.querySelectorAll('${ap204} .ship-approval-btn').length`), 0, "buttons should disappear after withdraw");
    const ap204Text = await text(ap204);
    assert.ok(ap204Text.includes("Đã rút") && ap204Text.includes("Xử lý: Trần Minh Quân"), "withdraw should record actor: " + ap204Text.slice(0, 180));
    assert.ok(ap204Text.includes("Nhờ anh duyệt sớm"), "seed comment should stay visible");
  });

  await check("hash deep-links: view, shipment/tab, ops, contact filters + hashchange", async () => {
    await navigate(cdp, pageUrl + "#/shipments/SHP-261211/quote");
    await sleep(450);
    const deep1 = await evaluate(cdp, `({ tab: (document.querySelector(".ship-tab.active") || {}).innerText, detail: (document.querySelector("#shipDetailCard .card-title") || {}).innerText, hash: location.hash })`);
    assert.ok(deep1.detail.includes("SHP-261211"), "deep-link shipment not selected: " + JSON.stringify(deep1));
    assert.ok((deep1.tab || "").includes("Báo giá"), "deep-link tab not applied: " + JSON.stringify(deep1));
    assert.ok(deep1.hash.includes("/shipments/SHP-261211/quote"), "hash mismatch: " + deep1.hash);
    await evaluate(cdp, `location.hash = "#/shipments/SHP-261204/tasks"; true`);
    await waitFor(cdp, `document.querySelector("#shipDetailCard") && document.querySelector("#shipDetailCard .card-title").innerText.includes("SHP-261204") && document.querySelector(".ship-tab.active").innerText.includes("Công việc")`, { label: "hashchange shipment/tab" });
    await evaluate(cdp, `location.hash = "#/docs?ops=ops-import"; true`);
    await waitFor(cdp, `document.querySelector("#opsSelect").value === "ops-import" && document.querySelector("#pageContent h2") && document.querySelector("#pageContent h2").innerText.includes("Chứng từ")`, { label: "hashchange ops view" });
    await evaluate(cdp, `location.hash = "#/contacts?q=Maersk"; true`);
    await waitFor(cdp, `document.querySelector("#contactSearchInput") && document.querySelector("#contactSearchInput").value === "Maersk"`, { label: "contacts hash search" });
    const contactInfo = await evaluate(cdp, `({ rows: document.querySelectorAll(".contact-table tbody tr").length, text: document.querySelector("#pageContent").innerText, hash: location.hash })`);
    assert.ok(contactInfo.rows >= 1 && contactInfo.rows < 17 && contactInfo.text.toLowerCase().includes("maersk"), "contacts hash search not applied: " + JSON.stringify(contactInfo).slice(0, 220));
    await evaluate(cdp, `location.hash = "#/contacts?group=internal"; true`);
    await sleep(350);
    const grp = await evaluate(cdp, `({ search: document.querySelector("#contactSearchInput") ? document.querySelector("#contactSearchInput").value : null, rows: document.querySelectorAll(".contact-table tbody tr").length, text: document.querySelector("#pageContent").innerText })`);
    assert.strictEqual(grp.search, "", "group-only hash should clear search");
    assert.ok(grp.rows >= 1 && grp.rows < 17 && grp.text.includes("Nội bộ"), "contacts group hash not applied: " + JSON.stringify(grp).slice(0, 220));
    await evaluate(cdp, `location.hash = "#/khong-ton-tai"; true`);
    await sleep(300);
    assert.ok(await evaluate(cdp, `document.querySelector("#pageContent").innerText.length > 100`), "invalid hash should not blank the app");
    await navigate(cdp, pageUrl);
    await sleep(300);
  });

  await check("settings: display info + export/import JSON backup", async () => {
    await go("dashboard");
    await click("#btnSettings");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("Cài đặt")`, { label: "settings modal" });
    const body = await text("#modalBody");
    assert.ok(body.includes("Tiếng Việt (VI)") && body.includes("dd/mm/yyyy") && body.includes("VND") && body.includes("Tự lưu dữ liệu demo"), "settings content missing: " + body.slice(0, 220));
    await evaluate(cdp, `(() => { const orig = URL.createObjectURL.bind(URL); window.__jsonBlob = null; URL.createObjectURL = (b) => { window.__jsonBlob = b; return orig(b); }; window.__restoreCreate = () => { URL.createObjectURL = orig; }; return true; })()`);
    await click("#btnExportState");
    await sleep(250);
    const exportInfo = await evaluate(cdp, `(async () => { const t = window.__jsonBlob ? await window.__jsonBlob.text() : ""; if (window.__restoreCreate) window.__restoreCreate(); return { len: t.length, json: t }; })()`);
    assert.ok(exportInfo.len > 500 && exportInfo.json.includes('"version": 1'), "export JSON missing: len=" + exportInfo.len);
    await click("#btnCloseSettings");
    await sleep(120);
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261201"]');
    await sleep(150);
    await click('.ship-tab[data-ship-tab="tasks"]');
    await sleep(150);
    await evaluate(cdp, `(() => { const i = document.querySelector("#newTaskTitle"); i.value = "Việc cần bỏ khi import"; document.querySelector("#btnAddTask").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#shipTabBody .ship-task-list").innerText.includes("Việc cần bỏ khi import")`, { label: "pre-import extra task" });
    await click("#btnSettings");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("Cài đặt")`, { label: "settings reopen for import" });
    await evaluate(cdp, `(() => { const file = new File([${JSON.stringify(exportInfo.json)}], "backup.json", { type: "application/json" }); const dt = new DataTransfer(); dt.items.add(file); const input = document.querySelector("#importStateInput"); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `!document.querySelector("#actionModal").classList.contains("open")`, { timeout: 4000, label: "import JSON applies and closes modal" });
    await sleep(250);
    await evaluate(cdp, `(() => { if (location.hash !== "#/shipments/SHP-261201/tasks") location.hash = "#/shipments/SHP-261201/tasks"; return true; })()`);
    await sleep(350);
    const taskText = await text("#shipTabBody .ship-task-list");
    assert.ok(!taskText.includes("Việc cần bỏ khi import"), "import should restore exported state (added task removed)");
    assert.ok(taskText.includes("Xác nhận phương án roll tàu"), "imported seed task missing: " + taskText.slice(0, 160));
    await navigate(cdp, pageUrl);
    await sleep(300);
  });

  await check("settings: localStorage persistence + reset demo data", async () => {
    await go("dashboard");
    await click("#btnSettings");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#prefPersistState")`, { label: "settings persist toggle" });
    await evaluate(cdp, `(() => { const c = document.querySelector("#prefPersistState"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(250);
    const pref1 = await evaluate(cdp, `({ saved: !!localStorage.getItem("logiai-state-v1"), pref: JSON.parse(localStorage.getItem("logiai-prefs-v1") || "{}").persistState })`);
    assert.ok(pref1.saved && pref1.pref === true, "persistState should save snapshot + prefs: " + JSON.stringify(pref1));
    await click("#btnCloseSettings");
    await sleep(120);
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261201"]');
    await sleep(150);
    await click('.ship-tab[data-ship-tab="tasks"]');
    await sleep(150);
    await evaluate(cdp, `(() => { const i = document.querySelector("#newTaskTitle"); i.value = "Việc lưu localStorage"; document.querySelector("#btnAddTask").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#shipTabBody .ship-task-list").innerText.includes("Việc lưu localStorage")`, { label: "persist task added" });
    await sleep(200);
    await navigate(cdp, pageUrl + "#/shipments/SHP-261201/tasks");
    await sleep(500);
    const restored = await evaluate(cdp, `({ hasTask: (document.querySelector("#shipTabBody .ship-task-list") || {}).innerText ? document.querySelector("#shipTabBody .ship-task-list").innerText.includes("Việc lưu localStorage") : false, activeTab: (document.querySelector(".ship-tab.active") || {}).innerText || "", pref: JSON.parse(localStorage.getItem("logiai-prefs-v1") || "{}").persistState })`);
    assert.ok(restored.hasTask && restored.activeTab.includes("Công việc"), "persisted state should restore task + deep-link tab: " + JSON.stringify(restored));
    await click("#btnSettings");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#prefPersistState")`, { label: "settings reopen for reset" });
    await evaluate(cdp, `(() => { const c = document.querySelector("#prefPersistState"); c.checked = false; c.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(200);
    const off = await evaluate(cdp, `({ saved: !!localStorage.getItem("logiai-state-v1"), pref: JSON.parse(localStorage.getItem("logiai-prefs-v1") || "{}").persistState })`);
    assert.ok(!off.saved && off.pref === false, "disabling persistence should clear saved state: " + JSON.stringify(off));
    await click("#btnResetDemoState");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("Khôi phục dữ liệu mẫu")`, { label: "reset confirm modal" });
    await click("#btnConfirmOk");
    await waitFor(cdp, `document.querySelector("#pageContent h2") && document.querySelector("#pageContent h2").innerText.includes("Vận hành")`, { label: "reset returns to dashboard" });
    const afterReset = await evaluate(cdp, `({ hash: location.hash, contacts: document.querySelector("#navContactCount").innerText.trim(), shipments: document.querySelector("#navShipmentCount").innerText.trim(), savedKey: !!localStorage.getItem("logiai-state-v1"), pref: JSON.parse(localStorage.getItem("logiai-prefs-v1") || "{}").persistState })`);
    assert.strictEqual(afterReset.hash, "#/dashboard", "reset should update hash to dashboard: " + afterReset.hash);
    assert.strictEqual(afterReset.shipments, "5", "reset should restore 5 sample shipments");
    assert.strictEqual(afterReset.contacts, "17", "reset should restore 17 contacts");
    assert.ok(!afterReset.savedKey && afterReset.pref === false, "reset with persistence off should clear saved state: " + JSON.stringify(afterReset));
  });

  await check("simulated login/logout: overlay, account switch, role badge", async () => {
    await click("#btnLogout");
    await waitFor(cdp, `!document.querySelector("#loginOverlay").hidden`, { label: "login overlay after logout" });
    const out = await evaluate(cdp, `({ overlay: !document.querySelector("#loginOverlay").hidden, options: document.querySelectorAll("#loginUserSelect option").length, logoutLabel: document.querySelector("#btnLogout").innerText, title: document.querySelector("#loginTitle").innerText })`);
    assert.ok(out.overlay && out.options >= 3 && out.logoutLabel === "Đăng nhập" && out.title.includes("Đăng nhập"), "logout overlay state wrong: " + JSON.stringify(out));
    await evaluate(cdp, `(() => { const s = document.querySelector("#loginUserSelect"); s.value = "u-staff-ha"; document.querySelector("#btnLoginSubmit").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#loginOverlay").hidden && document.querySelector("#authRoleBadge").innerText.includes("Nhân viên")`, { label: "login as staff" });
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#authUserSelect").value`), "u-staff-ha", "auth select should follow login");
    await click("#btnLogout");
    await waitFor(cdp, `!document.querySelector("#loginOverlay").hidden`, { label: "logout again" });
    await evaluate(cdp, `(() => { const s = document.querySelector("#loginUserSelect"); s.value = "u-admin"; document.querySelector("#btnLoginSubmit").click(); return true; })()`);
    await waitFor(cdp, `document.querySelector("#loginOverlay").hidden && document.querySelector("#authRoleBadge").innerText.includes("Quản trị")`, { label: "login as admin" });
    await navigate(cdp, pageUrl);
    await sleep(300);
  });

  await check("notifications: persistent read state + resolved history tab", async () => {
    await evaluate(cdp, `(() => { localStorage.removeItem("logiai-notif-store-v1"); return true; })()`);
    await navigate(cdp, pageUrl);
    await sleep(350);
    const initial = await evaluate(cdp, `({ badge: Number(document.querySelector("#notifBadge").textContent), hidden: document.querySelector("#notifBadge").hidden })`);
    assert.ok(!initial.hidden && initial.badge >= 4, "expected unread notifications: " + JSON.stringify(initial));
    await click("#btnNotifications");
    await waitFor(cdp, `!document.querySelector("#notifPanel").hidden`, { label: "notif panel for persistence" });
    assert.strictEqual(await count(".notif-tab-btn"), 2, "notification tabs missing");
    const firstText = await text(".notif-item");
    assert.ok(firstText.includes("Duyệt thanh toán") && firstText.includes("SHP-261201"), "first notification should be 2-level payment approval: " + firstText.slice(0, 120));
    await click(".notif-item");
    await waitFor(cdp, `document.querySelector("#notifPanel").hidden`, { label: "notif panel closes after click" });
    await sleep(150);
    const afterClick = await evaluate(cdp, `({ badge: Number(document.querySelector("#notifBadge").textContent), hidden: document.querySelector("#notifBadge").hidden })`);
    assert.strictEqual(afterClick.badge, initial.badge - 1, "badge should decrease after reading one notification");
    await navigate(cdp, pageUrl);
    await sleep(350);
    const reloaded = await evaluate(cdp, `({ badge: Number(document.querySelector("#notifBadge").textContent), hidden: document.querySelector("#notifBadge").hidden })`);
    assert.strictEqual(reloaded.badge, initial.badge - 1, "read state should persist across reload: " + JSON.stringify(reloaded));
    // resolve a notification: approve pending customs SHP-261204
    await evaluate(cdp, `location.hash = "#/shipments/SHP-261204/tasks"; true`);
    await waitFor(cdp, `!!document.querySelector('.ship-approval-btn[data-approval-id="ap-204-1"][data-decision="approved"]')`, { label: "pending customs approval button" });
    await evaluate(cdp, `document.querySelector('.ship-approval-btn[data-approval-id="ap-204-1"][data-decision="approved"]').click(); true`);
    await sleep(300);
    await click("#btnNotifications");
    await waitFor(cdp, `!document.querySelector("#notifPanel").hidden`, { label: "notif panel history open" });
    await click("#notifTabHistory");
    await sleep(220);
    const histInfo = await evaluate(cdp, `({ tab: document.querySelector("#notifTabHistory").innerText, summary: document.querySelector("#notifSummary").innerText, text: document.querySelector("#notifList").innerText })`);
    assert.ok(histInfo.tab.startsWith("Lịch sử"), "history tab label should include Lịch sử: " + histInfo.tab);
    assert.ok(histInfo.text.includes("Duyệt tờ khai xuất khẩu SHP-261204") && histInfo.text.includes("Đã xử lý"), "resolved notification should appear in history as processed: " + histInfo.text.slice(0, 400));
    assert.ok(/Đã xử lý\s*•/.test(histInfo.text), "history entries should show resolution time");
    await evaluate(cdp, `(() => { const items = Array.from(document.querySelectorAll(".notif-item")); const it = items.find((x) => x.innerText.includes("Duyệt tờ khai xuất khẩu SHP-261204")); if (it) it.click(); return true; })()`);
    await sleep(320);
    const nav = await evaluate(cdp, `({ detail: (document.querySelector("#shipDetailCard .card-title") || {}).innerText || "", hash: location.hash })`);
    assert.ok(nav.detail.includes("SHP-261204") && nav.hash.includes("SHP-261204"), "history click should navigate to existing shipment: " + JSON.stringify(nav));
    await evaluate(cdp, `localStorage.removeItem("logiai-notif-store-v1"); true`);
    await navigate(cdp, pageUrl);
    await sleep(300);
  });

  await check("preferences: locale/date/currency/timezone + theme per account", async () => {
    await evaluate(cdp, `(() => { localStorage.removeItem("logiai-account-prefs-v1"); localStorage.removeItem("logiai-theme"); localStorage.removeItem("logiai-prefs-v1"); localStorage.removeItem("logiai-state-v1"); return true; })()`);
    await navigate(cdp, pageUrl);
    await sleep(350);
    await click("#btnSettings");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#prefLocale")`, { label: "settings preference controls" });
    const before = await evaluate(cdp, `({ preview: document.querySelector("#prefsNowPreview").innerText, locale: document.querySelector("#prefLocale").value, date: document.querySelector("#prefDateFormat").value, cur: document.querySelector("#prefCurrency").value, tz: document.querySelector("#prefTimezone").value, lang: document.documentElement.lang })`);
    assert.strictEqual(before.locale, "vi");
    assert.strictEqual(before.date, "dd/mm/yyyy");
    assert.strictEqual(before.cur, "VND");
    assert.strictEqual(before.tz, "Asia/Ho_Chi_Minh");
    assert.ok(before.preview.includes("VNĐ") && before.preview.includes("Asia/Ho_Chi_Minh"), "preview should show VND + default timezone: " + before.preview);
    await evaluate(cdp, `(() => { const set = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); }; set("#prefLocale", "en"); set("#prefDateFormat", "mm/dd/yyyy"); set("#prefCurrency", "USD"); set("#prefTimezone", "UTC"); return true; })()`);
    await sleep(380);
    const changed = await evaluate(cdp, `({ lang: document.documentElement.lang, preview: document.querySelector("#prefsNowPreview").innerText, stored: JSON.parse(localStorage.getItem("logiai-account-prefs-v1") || "{}").accounts["u-admin"] })`);
    assert.strictEqual(changed.lang, "en", "html lang should switch to en");
    assert.ok(changed.preview.includes("UTC") && changed.preview.includes("$") && /\d{2}\/\d{2}\/\d{4}/.test(changed.preview), "preview should reflect mm/dd/yyyy + UTC + USD: " + changed.preview);
    assert.ok(changed.stored && changed.stored.locale === "en" && changed.stored.dateFormat === "mm/dd/yyyy" && changed.stored.currency === "USD" && changed.stored.timezone === "UTC", "account prefs not stored: " + JSON.stringify(changed.stored));
    await click("#btnCloseSettings");
    await sleep(150);
    const navInfo = await evaluate(cdp, `({ nav: document.querySelector('.nav-item[data-view="dashboard"]').innerText.trim(), settingsLabel: document.querySelector('#btnSettings').innerText.trim() })`);
    assert.ok(navInfo.nav.includes("Overview"), "navigation should be translated (Overview): " + JSON.stringify(navInfo));
    assert.ok(navInfo.settingsLabel.includes("Settings"), "sidebar settings link should be translated: " + navInfo.settingsLabel);
    await evaluate(cdp, `location.hash = "#/shipments"; true`);
    await sleep(350);
    const rowText = await evaluate(cdp, `(document.querySelector(".ship-core-table tbody tr") || { innerText: "" }).innerText`);
    assert.ok(rowText.includes("ETD 12/14/2026") && rowText.includes("ETA 01/06/2027"), "shipment dates should render mm/dd/yyyy: " + rowText.slice(0, 220));
    assert.ok(rowText.includes("$4,027.78"), "quote total should render USD: " + rowText.slice(0, 300));
    await click("#btnThemeToggle");
    await sleep(120);
    await click('.theme-option[data-theme-mode="dark"]');
    await sleep(200);
    assert.strictEqual(await evaluate(cdp, `document.documentElement.getAttribute("data-theme")`), "dark", "admin theme should be dark");
    await evaluate(cdp, `(() => { const s = document.querySelector("#authUserSelect"); s.value = "u-staff-ha"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(380);
    const staff = await evaluate(cdp, `({ lang: document.documentElement.lang, theme: document.documentElement.getAttribute("data-theme"), nav: document.querySelector('.nav-item[data-view="dashboard"]').innerText.trim(), badge: document.querySelector("#authRoleBadge").innerText })`);
    assert.ok(staff.lang === "vi" && staff.theme === "light" && staff.nav.includes("Tổng quan") && staff.badge.includes("Nhân viên"), "staff prefs should be isolated defaults: " + JSON.stringify(staff));
    await evaluate(cdp, `(() => { const s = document.querySelector("#authUserSelect"); s.value = "u-admin"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(380);
    const adminBack = await evaluate(cdp, `({ lang: document.documentElement.lang, theme: document.documentElement.getAttribute("data-theme"), nav: document.querySelector('.nav-item[data-view="dashboard"]').innerText.trim() })`);
    assert.ok(adminBack.lang === "en" && adminBack.theme === "dark" && adminBack.nav.includes("Overview"), "admin prefs should restore on switching back: " + JSON.stringify(adminBack));
    await navigate(cdp, pageUrl + "#/shipments");
    await sleep(450);
    const reloaded = await evaluate(cdp, `({ lang: document.documentElement.lang, theme: document.documentElement.getAttribute("data-theme"), rowText: (document.querySelector(".ship-core-table tbody tr") || { innerText: "" }).innerText })`);
    assert.ok(reloaded.lang === "en" && reloaded.theme === "dark" && reloaded.rowText.includes("ETD 12/14/2026"), "prefs should persist after reload: " + JSON.stringify(reloaded).slice(0, 240));
    await evaluate(cdp, `(() => { localStorage.removeItem("logiai-account-prefs-v1"); localStorage.removeItem("logiai-theme"); localStorage.removeItem("logiai-prefs-v1"); localStorage.removeItem("logiai-state-v1"); localStorage.removeItem("logiai-notif-store-v1"); return true; })()`);
    await navigate(cdp, pageUrl);
    await sleep(350);
    const cleaned = await evaluate(cdp, `({ lang: document.documentElement.lang, theme: document.documentElement.getAttribute("data-theme") })`);
    assert.ok(cleaned.lang === "vi" && cleaned.theme === "light", "cleanup should restore defaults: " + JSON.stringify(cleaned));
  });

  await check("phase 1.19: browser Back/Forward (pushState/popstate) + dirty guard", async () => {
    await navigate(cdp, pageUrl);
    await sleep(300);
    await go("docs");
    await go("contacts");
    assert.ok((await evaluate(cdp, `location.hash`)).includes("/contacts"), "hash should reflect contacts after nav");
    await evaluate(cdp, `history.back(); true`);
    await waitFor(cdp, `location.hash.includes("/docs") && !!document.querySelector(".nav-item[data-view='docs'].active")`, { label: "history back to docs" });
    await evaluate(cdp, `history.forward(); true`);
    await waitFor(cdp, `location.hash.includes("/contacts") && !!document.querySelector(".nav-item[data-view='contacts'].active")`, { label: "history forward to contacts" });
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261204"]');
    await sleep(200);
    await click('.ship-tab[data-ship-tab="quote"]');
    await waitFor(cdp, `location.hash.includes("/shipments/SHP-261204/quote") && !!document.querySelector(".ship-tab.active[data-ship-tab='quote']")`, { label: "quote tab hash pushed" });
    await evaluate(cdp, `history.back(); true`);
    await waitFor(cdp, `location.hash.includes("/shipments/SHP-261204") && !location.hash.includes("/quote") && !!document.querySelector(".ship-tab.active[data-ship-tab='overview']")`, { label: "history back to shipment overview" });
    await evaluate(cdp, `history.forward(); true`);
    await waitFor(cdp, `location.hash.includes("/quote") && !!document.querySelector(".ship-tab.active[data-ship-tab='quote']")`, { label: "history forward to quote tab" });
    await evaluate(cdp, `(() => { const el = document.querySelector("#qtNote"); el.value += " [dirty-history]"; return true; })()`);
    await evaluate(cdp, `history.back(); true`);
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("thay đổi chưa lưu")`, { label: "dirty guard on history back" });
    await click("#btnConfirmCancel");
    await sleep(200);
    assert.strictEqual(await evaluate(cdp, `document.querySelector("#actionModal").classList.contains("open")`), false, "stay should close confirm");
    assert.ok((await evaluate(cdp, `location.hash`)).includes("/quote"), "stay should keep quote hash");
    assert.ok((await evaluate(cdp, `(document.querySelector("#qtNote")||{}).value || ""`)).includes("dirty-history"), "stay should keep unsaved edit");
    await click('.ship-tab[data-ship-tab="history"]');
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#btnConfirmOk")`, { label: "dirty guard tab confirm" });
    await click("#btnConfirmOk");
    await waitFor(cdp, `!!document.querySelector(".ship-tab.active[data-ship-tab='history']") && location.hash.includes("/history")`, { label: "tab history pushed after leave" });
    await navigate(cdp, pageUrl);
    await sleep(300);
  });

  await check("phase 1.19: IndexedDB file persistence (global + shipment docs) + settings file controls", async () => {
    await navigate(cdp, pageUrl);
    await sleep(300);
    await click("#btnSettings");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#prefPersistState")`, { label: "settings for idb" });
    await evaluate(cdp, `(() => { const c = document.querySelector("#prefPersistState"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(350);
    const countEl = await text("#idbFileCount");
    assert.ok(countEl.includes("IndexedDB"), "settings IDB count label missing: " + countEl);
    await click("#btnCloseSettings");
    await sleep(150);
    await go("docs");
    await evaluate(cdp, `(() => { const dt = new DataTransfer(); dt.items.add(new File(["COMMERCIAL INVOICE IDB TEST"], "idb-invoice-test.txt", { type: "text/plain" })); const inp = document.querySelector("#docFileInput"); inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelectorAll("#uploadedDocsList .uploaded-item").length === 1`, { label: "global doc uploaded for idb" });
    await sleep(350);
    const idbCount1 = await evaluate(cdp, `new Promise((res) => { const rq = indexedDB.open("logiai-files-v1"); rq.onsuccess = () => { const db = rq.result; const c = db.transaction("files", "readonly").objectStore("files").count(); c.onsuccess = () => { db.close(); res(c.result); }; c.onerror = () => res(-1); }; rq.onerror = () => res(-2); })`);
    assert.ok(idbCount1 >= 1, "global doc should be saved to IndexedDB: " + idbCount1);
    await go("shipments");
    await click('.ship-open-btn[data-ship-id="SHP-261201"]');
    await sleep(180);
    await click('.ship-tab[data-ship-tab="docs"]');
    await waitFor(cdp, `!!document.querySelector("#shipDocFileInput")`, { label: "ship docs tab for idb" });
    await evaluate(cdp, `(() => { const dt = new DataTransfer(); dt.items.add(new File(["PACKING LIST IDB"], "packing-list-idb.txt", { type: "text/plain" })); const inp = document.querySelector("#shipDocFileInput"); inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await waitFor(cdp, `document.querySelectorAll("#shipDocList .uploaded-item").length === 1`, { label: "ship doc uploaded for idb" });
    await sleep(350);
    await navigate(cdp, pageUrl + "#/shipments/SHP-261201/docs");
    await waitFor(cdp, `document.querySelectorAll("#shipDocList .uploaded-item").length === 1 && document.querySelector("#shipDocList").innerText.includes("packing-list-idb.txt")`, { label: "ship doc restored from IndexedDB after reload" });
    await evaluate(cdp, `document.querySelector("#shipDocList .ship-doc-preview-btn").click(); true`);
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && document.querySelector("#modalTitle").innerText.includes("packing-list-idb.txt")`, { label: "restored ship doc preview" });
    await waitFor(cdp, `document.querySelector("#docTextPreview") && document.querySelector("#docTextPreview").innerText.includes("PACKING LIST IDB")`, { label: "restored ship doc text content" });
    await click("#closeModalBtn");
    await sleep(150);
    await go("docs");
    await waitFor(cdp, `document.querySelectorAll("#uploadedDocsList .uploaded-item").length === 1 && document.querySelector("#uploadedDocsList").innerText.includes("idb-invoice-test.txt")`, { label: "global doc restored from IndexedDB after reload" });
    await click("#btnSettings");
    await waitFor(cdp, `document.querySelector("#actionModal").classList.contains("open") && !!document.querySelector("#idbFileCount")`, { label: "settings idb count" });
    await waitFor(cdp, `/Tệp đã lưu trên máy \\(IndexedDB\\): [1-9]/.test(document.querySelector("#idbFileCount").innerText)`, { label: "settings idb count updated" });
    await click("#btnClearIdbFiles");
    await waitFor(cdp, `document.querySelector("#idbFileCount").innerText.includes(": 0")`, { label: "settings idb count zero after clear" });
    const idbAfterClear = await evaluate(cdp, `new Promise((res) => { const rq = indexedDB.open("logiai-files-v1"); rq.onsuccess = () => { const db = rq.result; const c = db.transaction("files", "readonly").objectStore("files").count(); c.onsuccess = () => { db.close(); res(c.result); }; c.onerror = () => res(-1); }; rq.onerror = () => res(-2); })`);
    assert.strictEqual(idbAfterClear, 0, "IDB should be empty after clear button");
    await evaluate(cdp, `(() => { const c = document.querySelector("#prefPersistState"); c.checked = false; c.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(250);
    await click("#btnCloseSettings");
    await sleep(120);
    await evaluate(cdp, `(() => { localStorage.removeItem("logiai-prefs-v1"); localStorage.removeItem("logiai-theme"); localStorage.removeItem("logiai-account-prefs-v1"); localStorage.removeItem("logiai-notif-store-v1"); localStorage.removeItem("logiai-state-v1"); return true; })()`);
    await navigate(cdp, pageUrl);
    await sleep(300);
  });

  await check("phase 1.20: theme B (ops.css) + cut-off timeline C + new icons", async () => {
    await navigate(cdp, pageUrl);
    await sleep(300);
    const info = await evaluate(cdp, `(() => {
      const link = document.querySelector('link[href="ops.css"]');
      const glass = document.querySelector('link[href="glass.css"]');
      const side = getComputedStyle(document.querySelector('.sidebar')).backgroundColor;
      const card = getComputedStyle(document.querySelector('.card')).backgroundColor;
      const rad = getComputedStyle(document.querySelector('.card')).borderRadius;
      const blur = getComputedStyle(document.querySelector('.card')).backdropFilter;
      return { ops: !!link, glass: !!glass, side, card, rad, blur };
    })()`);
    assert.ok(info.ops && !info.glass, "ops.css should be loaded instead of glass.css");
    assert.strictEqual(info.side, "rgb(30, 38, 50)", "dark sidebar background");
    assert.strictEqual(info.card, "rgb(255, 255, 255)", "light card background");
    assert.strictEqual(info.rad, "4px", "card radius should be 4px");
    assert.ok(!info.blur || info.blur === "none" || info.blur === "none", "card should not use backdrop blur: " + info.blur);
    assert.ok(await evaluate(cdp, `!!document.querySelector("#cutoffTimelineCard") && document.querySelectorAll("#cutoffTimeline .ot-row").length === 3`), "timeline C should render 3 cut-off rows for ops-export");
    assert.strictEqual(await evaluate(cdp, `document.querySelectorAll("#cutoffTimeline .mark.cfs").length`), 3, "timeline should render 3 CFS markers");
    assert.strictEqual(await evaluate(cdp, `document.querySelectorAll("#cutoffTimeline .mark.si").length`), 3, "timeline should render 3 SI markers");
    assert.strictEqual(await evaluate(cdp, `document.querySelectorAll("#cutoffTimeline .ot-tick").length`), 7, "timeline axis should have 7 ticks (06..24)");
    assert.ok(await evaluate(cdp, `document.querySelectorAll("#sidebarNav .nav-item svg").length === 8`), "8 lightweight nav icons should exist");
    await evaluate(cdp, `(() => { const s = document.querySelector("#opsSelect"); s.value = "ops-import"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(220);
    assert.strictEqual(await evaluate(cdp, `document.querySelectorAll("#cutoffTimeline .ot-row").length`), 2, "timeline should refresh for ops-import (2 cut-off rows)");
    await evaluate(cdp, `(() => { const s = document.querySelector("#opsSelect"); s.value = "ops-export"; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await sleep(150);
    await navigate(cdp, pageUrl);
    await sleep(250);
  });

  console.log("== Desktop 1280x800 ==");
  await setViewport(cdp, 1280, 800, false);
  await navigate(cdp, pageUrl);
  await check("dashboard queue table fits at 1280 (no clipped column)", async () => {
    const fit = await evaluate(cdp, `(() => { const t = document.querySelector(".shipment-table"); const w = t.closest(".table-wrap"); return { tableW: Math.round(t.getBoundingClientRect().width), wrapW: Math.round(w.getBoundingClientRect().width), sw: document.documentElement.scrollWidth, iw: window.innerWidth }; })()`);
    assert.ok(fit.tableW <= fit.wrapW + 1, `table ${fit.tableW}px wider than wrapper ${fit.wrapW}px`);
    assert.ok(fit.sw <= fit.iw + 1, "document overflow at 1280");
  });

  console.log("== Mobile 390x844 ==");
  await setViewport(cdp, 390, 844, true);
  await navigate(cdp, pageUrl);

  await check("mobile: no document overflow, menu button visible, demo badge visible", async () => {
    await noHorizontalDocOverflow();
    const info = await evaluate(cdp, `({ menu: (() => { const r = document.querySelector("#btnMenu").getBoundingClientRect(); return r.width > 0 && r.height > 0; })(), demo: document.querySelector("#demoBadge").getBoundingClientRect().width > 0, sidebarLeft: Math.round(document.querySelector(".sidebar").getBoundingClientRect().left) })`);
    assert.ok(info.menu, "menu button not visible");
    assert.ok(info.demo, "demo badge not visible on mobile");
    assert.ok(info.sidebarLeft < 0, "sidebar should be off-canvas on mobile, left=" + info.sidebarLeft);
  });

  await check("mobile: hamburger opens sidebar, nav click switches view and closes it", async () => {
    await click("#btnMenu");
    await sleep(400);
    const opened = await evaluate(cdp, `(() => { const s = document.querySelector(".sidebar").getBoundingClientRect(); const bd = document.querySelector("#sidebarBackdrop"); return { left: Math.round(s.left), right: Math.round(s.right), expanded: document.querySelector("#btnMenu").getAttribute("aria-expanded"), backdropHidden: bd.hidden, shellOpen: document.querySelector(".app-shell").classList.contains("sidebar-open") }; })()`);
    assert.ok(opened.shellOpen && opened.left >= -1 && opened.right > 100, "sidebar did not slide in: " + JSON.stringify(opened));
    assert.strictEqual(opened.expanded, "true");
    assert.strictEqual(opened.backdropHidden, false, "backdrop still hidden");
    await click('.nav-item[data-view="docs"]');
    await sleep(400);
    const closed = await evaluate(cdp, `({ shellOpen: document.querySelector(".app-shell").classList.contains("sidebar-open"), backdropHidden: document.querySelector("#sidebarBackdrop").hidden, expanded: document.querySelector("#btnMenu").getAttribute("aria-expanded"), heading: document.querySelector("#pageContent h2.page-title").innerText })`);
    assert.strictEqual(closed.shellOpen, false, "sidebar stayed open after nav");
    assert.strictEqual(closed.backdropHidden, true);
    assert.strictEqual(closed.expanded, "false");
    assert.ok(closed.heading.toLowerCase().includes("chứng từ xnk"), "view did not switch: " + closed.heading);
    await noHorizontalDocOverflow();
  });

  await check("mobile: all 8 views render without horizontal page overflow or AI copy", async () => {
    for (const view of VIEWS) {
      await evaluate(cdp, `(() => { const b = document.querySelector('.nav-item[data-view="${view}"]'); b.click(); return true; })()`);
      await sleep(200);
      const info = await evaluate(cdp, `({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, text: document.querySelector("#pageContent").innerText })`);
      assert.ok(info.sw <= info.iw + 1, `mobile horizontal overflow on ${view}: ${info.sw} > ${info.iw}`);
      assert.ok(!/\bAI\b/.test(info.text), `AI copy on mobile ${view}`);
    }
  });

  await check("mobile: vessel tracking result fits viewport", async () => {
    await evaluate(cdp, `(() => { const b = document.querySelector('.nav-item[data-view="docs"]'); b.click(); return true; })()`);
    await sleep(250);
    await evaluate(cdp, `(() => { const i = document.querySelector("#vesselTrackInput"); i.value = "461S"; document.querySelector("#btnTrackVessel").click(); return true; })()`);
    await waitFor(cdp, `!!document.querySelector("#vesselTrackResult .vessel-result")`, { label: "mobile tracking result" });
    const info = await evaluate(cdp, `(() => { const r = document.querySelector("#vesselTrackResult .vessel-result"); const b = r.getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, right: Math.round(b.right), left: Math.round(b.left) }; })()`);
    assert.ok(info.sw <= info.iw + 1, `mobile doc overflow after tracking: ${info.sw} > ${info.iw}`);
    assert.ok(info.left >= 0 && info.right <= info.iw + 1, "tracking result overflows viewport: " + JSON.stringify(info));
    await evaluate(cdp, `(() => { document.querySelector('.nav-item[data-view="dashboard"]').click(); return true; })()`);
    await sleep(150);
  });

  await check("mobile: copilot window fits inside viewport", async () => {
    await click("#copilotFab");
    await sleep(200);
    const info = await evaluate(cdp, `(() => { const w = document.querySelector("#copilotWindow"); const r = w.getBoundingClientRect(); return { open: w.classList.contains("open"), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), iw: window.innerWidth, ih: window.innerHeight }; })()`);
    assert.ok(info.open, "copilot did not open");
    assert.ok(info.left >= 0 && info.right <= info.iw + 1, "copilot overflows horizontally: " + JSON.stringify(info));
    assert.ok(info.top >= 0 && info.bottom <= info.ih + 1, "copilot overflows vertically: " + JSON.stringify(info));
    await click("#closeCopilotBtn");
  });

  await check("no console errors or exceptions during the session", async () => {
    assert.deepStrictEqual(consoleIssues, []);
  });

  console.log(`\n${failed === 0 ? "PASS" : "FAIL"}: ${results.length - failed}/${results.length} checks passed`);
  await session.close();
  process.exitCode = failed === 0 ? 0 : 1;
})().catch((e) => { console.error("e2e test crashed:", e); process.exit(1); });
