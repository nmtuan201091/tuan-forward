#!/usr/bin/env node
/**
 * Theme B "Bàn điều phối" acceptance audit (replaces glass-audit for the default theme).
 * Opens the app in headless Chromium and checks computed styles on all 8 views:
 *   - ops.css is loaded (glass.css not loaded), no gradient / no backdrop blur
 *   - light canvas #eef1f5, dark canvas #0f1318; dark sidebar #1e2632 / #0b0f14
 *   - cards are flat white/dark panels with 1px border and 4px radius
 *   - buttons & badges use small radii (<= 6px / <= 4px), not pills
 *   - dashboard includes the cut-off timeline C (#cutoffTimelineCard, 7 axis ticks, 3 rows)
 *   - 8 thin-line nav icons in sidebar
 * Run: node scripts/ops-audit.cjs [--theme dark]
 */
const path = require("path");
const { launch, evaluate, navigate, sleep } = require("./cdp-utils.cjs");

const pageUrl = "file://" + path.join(__dirname, "..", "redesigned", "index.html");
const themeArg = process.argv.indexOf("--theme");
const THEME = themeArg >= 0 && process.argv[themeArg + 1] === "dark" ? "dark" : "light";
const VIEWS = ["dashboard", "shipments", "docs", "audit", "carriers", "contacts", "vision", "workflows"];

const EXPR = `(() => {
  const isVisible = (el) => {
    if (["SCRIPT", "STYLE", "LINK", "META", "TITLE", "HEAD"].includes(el.tagName)) return false;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && (r.width > 0 || r.height > 0);
  };
  const label = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\\s+/).slice(0, 2).join(".") : "");
  const visible = Array.from(document.querySelectorAll("body *")).filter(isVisible);
  const blur = visible.filter((el) => {
    const cs = getComputedStyle(el);
    const b = cs.backdropFilter || cs.webkitBackdropFilter || "none";
    return b !== "none" && !b.includes("none");
  }).slice(0, 8).map(label);
  const gradient = visible.filter((el) => {
    if (!["BODY", "HTML", "DIV", "BUTTON", "SECTION", "HEADER", "ASIDE"].includes(el.tagName)) return false;
    const cs = getComputedStyle(el);
    return /gradient/.test(cs.backgroundImage || "");
  }).slice(0, 8).map(label);
  const card = document.querySelector(".card:not(.dn-select-card):not(.kpi-card)") || document.querySelector(".card");
  const csCard = card ? getComputedStyle(card) : null;
  const side = document.querySelector(".sidebar");
  const csSide = side ? getComputedStyle(side) : null;
  const bodyCs = getComputedStyle(document.body);
  const btnRadii = visible.filter((el) => el.matches(".btn")).map((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius)).filter(Number.isFinite);
  const badgeRadii = visible.filter((el) => el.matches(".badge")).map((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius)).filter(Number.isFinite);
  return {
    opsLink: !!document.querySelector('link[href="ops.css"]'),
    glassLink: !!document.querySelector('link[href="glass.css"]'),
    bodyBg: bodyCs.backgroundColor,
    bodyImg: bodyCs.backgroundImage,
    sideBg: csSide ? csSide.backgroundColor : null,
    cardBg: csCard ? csCard.backgroundColor : null,
    cardRadius: csCard ? parseFloat(csCard.borderTopLeftRadius) : null,
    cardBorderW: csCard ? parseFloat(csCard.borderTopWidth) : null,
    cardBlur: csCard ? (csCard.backdropFilter || "none") : null,
    blur, gradient,
    maxBtnRadius: btnRadii.length ? Math.max(...btnRadii) : 0,
    maxBadgeRadius: badgeRadii.length ? Math.max(...badgeRadii) : 0,
    navIcons: document.querySelectorAll("#sidebarNav .nav-item svg").length,
    timeline: !!document.querySelector("#cutoffTimelineCard"),
    otRows: document.querySelectorAll("#cutoffTimeline .ot-row").length,
    otTicks: document.querySelectorAll("#cutoffTimeline .ot-tick").length
  };
})()`;

(async () => {
  const session = await launch({ width: 1440, height: 1000 });
  const { cdp } = session;
  await navigate(cdp, pageUrl);
  await sleep(350);
  if (THEME === "dark") {
    await evaluate(cdp, `(() => { localStorage.setItem("logiai-theme","dark"); return true; })()`);
    await navigate(cdp, pageUrl);
    await sleep(450);
  }
  const expect = THEME === "dark"
    ? { bodyBg: "rgb(15, 19, 24)", sideBg: "rgb(11, 15, 20)", cardBg: "rgb(20, 26, 33)" }
    : { bodyBg: "rgb(238, 241, 245)", sideBg: "rgb(30, 38, 50)", cardBg: "rgb(255, 255, 255)" };
  let failed = 0;
  const checks = [];
  const check = (name, ok, detail) => { checks.push({ name, ok, detail }); if (!ok) failed++; console.log((ok ? "  PASS " : "  FAIL ") + name + (ok || !detail ? "" : " — " + detail)); };

  for (const view of VIEWS) {
    await evaluate(cdp, `(() => { const b = document.querySelector('.nav-item[data-view="${view}"]'); if (b) b.click(); return true; })()`);
    await sleep(230);
    const r = await evaluate(cdp, EXPR);
    const issues = [];
    if (!r.opsLink) issues.push("ops.css not loaded");
    if (r.glassLink) issues.push("glass.css still loaded");
    if (r.bodyBg !== expect.bodyBg) issues.push("body bg " + r.bodyBg + " != " + expect.bodyBg);
    if (r.bodyImg !== "none") issues.push("body has background-image: " + r.bodyImg);
    if (r.sideBg !== expect.sideBg) issues.push("sidebar bg " + r.sideBg + " != " + expect.sideBg);
    if (r.cardBg && r.cardBg !== expect.cardBg) issues.push("card bg " + r.cardBg + " != " + expect.cardBg);
    if (r.cardRadius != null && r.cardRadius > 6) issues.push("card radius " + r.cardRadius);
    if (r.cardBorderW != null && r.cardBorderW > 1.5) issues.push("card border " + r.cardBorderW);
    if (r.blur.length) issues.push("backdrop blur on: " + r.blur.join(", "));
    if (r.gradient.length) issues.push("gradient on: " + r.gradient.join(", "));
    if (r.maxBtnRadius > 6) issues.push("button radius " + r.maxBtnRadius);
    if (r.maxBadgeRadius > 4) issues.push("badge radius " + r.maxBadgeRadius);
    if (r.navIcons !== 8) issues.push("nav icons " + r.navIcons);
    if (view === "dashboard") {
      if (!r.timeline) issues.push("cutoff timeline missing");
      if (r.otRows !== 3) issues.push("timeline rows " + r.otRows);
      if (r.otTicks !== 7) issues.push("timeline ticks " + r.otTicks);
    }
    check("[" + view + "] theme B checks", issues.length === 0, issues.join("; "));
  }
  console.log("Theme: " + THEME + " — " + (failed ? "FAIL: " + failed + " view(s) need fixes" : "PASS: 8/8 views clean (theme B audit)"));
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
