#!/usr/bin/env node
/**
 * Glassmorphism style audit (dsh-design-skills/glassmorphism acceptance checks).
 * Opens the app in headless Chromium and inspects computed styles on all 7 views
 * plus modal / drawer / copilot states:
 *   - body has a gradient background (linear-gradient)
 *   - glass surfaces use backdrop-filter blur >= 15px
 *   - glass surfaces are translucent white rgba + light 1px border + rounded corners
 *   - cards use a soft (blurred, alpha) shadow
 *   - no pure-black text (rgb(0,0,0)), no opaque panels, no hard black borders
 *   - buttons and badges are rounded glass pills
 *   - glass coverage of the viewport stays restrained (<= 80% incl. cards)
 * Run: node scripts/glass-audit.cjs
 */
const path = require("path");
const { launch, evaluate, navigate, sleep } = require("./cdp-utils.cjs");

const pageUrl = "file://" + path.join(__dirname, "..", "redesigned", "index.html");
const themeArg = process.argv.indexOf("--theme");
const THEME = themeArg >= 0 && process.argv[themeArg + 1] === "dark" ? "dark" : "light";
const VIEWS = ["dashboard", "shipments", "docs", "audit", "carriers", "contacts", "vision", "workflows"];
const GLASS_CARD_SEL = [
  ".card", ".kpi-card", ".wf-card", ".dn-select-card", ".vision-card",
  ".vessel-result", ".drawer-score-box", ".drawer-trend-box", ".letter-paper",
  ".modal-box", ".drawer-panel", ".copilot-window", ".toast"
].join(", ");
const GLASS_SMALL_SEL = [
  ".uploaded-item", ".mail-item", ".risk-item", ".vessel-port", ".doc-input-box",
  ".vessel-meta-grid", ".vessel-position-box", ".upload-dropzone", ".doc-result-empty",
  ".ai-status-box", ".extracted-field", ".insight-box", ".audit-pending-box",
  ".drawer-diagnosis-box", ".doc-preview-box", ".doc-result-actions", ".vessel-track-empty",
  ".upload-empty", ".vessel-track-empty", ".calc-result", ".compliance-result"
].join(", ");
const ALL_GLASS_SEL = GLASS_CARD_SEL + ", " + GLASS_SMALL_SEL;

const AUDIT_EXPR = `(() => {
  const isVisible = (el) => {
    if (["SCRIPT", "STYLE", "LINK", "META", "TITLE", "HEAD"].includes(el.tagName)) return false;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && (r.width > 0 || r.height > 0);
  };
  const label = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\\s+/).slice(0, 3).join(".") : "");
  const els = Array.from(document.querySelectorAll("body *"));
  const visible = els.filter(isVisible);
  const glassSel = ${JSON.stringify(ALL_GLASS_SEL)};
  const cardSel = ${JSON.stringify(GLASS_CARD_SEL)};
  const glassEls = visible.filter((el) => el.matches(glassSel));
  const glass = glassEls.slice(0, 24).map((el) => {
    const cs = getComputedStyle(el);
    return {
      label: label(el),
      card: el.matches(cardSel),
      backdrop: cs.backdropFilter || cs.webkitBackdropFilter || "none",
      bg: cs.backgroundColor,
      borderW: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map((v) => parseFloat(v)),
      borderC: [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor],
      borderS: [cs.borderTopStyle, cs.borderRightStyle, cs.borderBottomStyle, cs.borderLeftStyle],
      radius: parseFloat(cs.borderTopLeftRadius),
      shadow: cs.boxShadow
    };
  });
  const buttons = visible.filter((el) => el.matches(".btn")).slice(0, 10).map((el) => {
    const cs = getComputedStyle(el);
    return { label: label(el), bg: cs.backgroundColor, color: cs.color, radius: parseFloat(cs.borderTopLeftRadius), backdrop: cs.backdropFilter || "none", borderC: cs.borderTopColor, borderW: parseFloat(cs.borderTopWidth) };
  });
  const badges = visible.filter((el) => el.matches(".badge")).slice(0, 10).map((el) => {
    const cs = getComputedStyle(el);
    return { label: label(el), bg: cs.backgroundColor, color: cs.color, radius: parseFloat(cs.borderTopLeftRadius), borderC: cs.borderTopColor, borderW: parseFloat(cs.borderTopWidth) };
  });
  const blackText = [];
  const opaquePanels = [];
  const hardBorders = [];
  for (const el of visible) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (el.classList.contains("sr-only")) continue;
    const hasText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (hasText && cs.color === "rgb(0, 0, 0)") blackText.push(label(el));
    const area = Math.min(r.width, window.innerWidth) * Math.min(r.height, window.innerHeight);
    if (el !== document.body && el !== document.documentElement && area > 24000) {
      const bg = cs.backgroundColor;
      if (/^rgb\\(/.test(bg) && el.tagName !== "INPUT" && el.tagName !== "SELECT" && el.tagName !== "TEXTAREA") opaquePanels.push(label(el) + "=" + bg + " area=" + Math.round(area));
    }
    for (const side of ["Top", "Right", "Bottom", "Left"]) {
      const w = parseFloat(cs["border" + side + "Width"]);
      const st = cs["border" + side + "Style"];
      const col = cs["border" + side + "Color"];
      if (st !== "none" && w >= 2 && col === "rgb(0, 0, 0)") hardBorders.push(label(el) + " " + side + "=" + w + "px " + col);
    }
  }
  // Sample the viewport on a coarse grid to estimate how much area glass cards cover.
  const glassRects = glassEls.map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
  let covered = 0, total = 0;
  const cols = 40, rows = 30;
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const x = ((ix + 0.5) / cols) * window.innerWidth;
      const y = ((iy + 0.5) / rows) * window.innerHeight;
      total++;
      if (glassRects.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) covered++;
    }
  }
  const title = document.querySelector(".page-title");
  const tcs = title ? getComputedStyle(title) : null;
  const bodyBg = getComputedStyle(document.body).backgroundImage;
  const sidebar = document.querySelector(".sidebar");
  const scs = sidebar ? getComputedStyle(sidebar) : null;
  const topbar = document.querySelector(".topbar");
  const tbcs = topbar ? getComputedStyle(topbar) : null;
  return {
    total: visible.length,
    bodyBg,
    sidebar: scs ? { bg: scs.backgroundColor, backdrop: scs.backdropFilter || "none", border: scs.borderRightColor } : null,
    topbar: tbcs ? { bg: tbcs.backgroundColor, backdrop: tbcs.backdropFilter || "none" } : null,
    glass,
    glassCount: glassEls.length,
    buttons,
    badges,
    blackText: [...new Set(blackText)].slice(0, 10),
    opaquePanels: [...new Set(opaquePanels)].slice(0, 10),
    hardBorders: [...new Set(hardBorders)].slice(0, 10),
    glassRatio: total ? covered / total : 0,
    title: tcs ? { text: (title.innerText || "").slice(0, 50), color: tcs.color, weight: tcs.fontWeight, size: tcs.fontSize, transform: tcs.textTransform } : null
  };
})()`;

function parseColor(c) {
  const m = String(c || "").match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(",").map((s) => parseFloat(s.trim()));
  return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
}
const isWhite = (c) => c && c.r === 255 && c.g === 255 && c.b === 255;
const isWhiteish = (c) => c && c.r >= 235 && c.g >= 235 && c.b >= 235;
const isBlack = (c) => c && c.r === 0 && c.g === 0 && c.b === 0 && c.a >= 0.6;
function blurPx(backdrop) {
  const s = String(backdrop || "");
  if (s === "none" || !s) return 0;
  const m = s.match(/blur\(([\d.]+)px\)/);
  return m ? parseFloat(m[1]) : 0;
}

function auditGlass(el, problems) {
  const b = blurPx(el.backdrop);
  const bg = parseColor(el.bg);
  if (b < 15) problems.push(`${el.label}: backdrop blur ${b}px < 15px`);
  if (!isWhite(bg) || bg.a <= 0.03 || bg.a >= 0.7) problems.push(`${el.label}: bg ${el.bg} is not translucent white`);
  if (el.card) {
    const sides = el.borderW.map((w, i) => ({ w, c: el.borderC[i], s: el.borderS[i] }));
    const lightBorder = sides.some((s) => s.w > 0 && s.w <= 1.5 && s.s !== "none" && isWhite(parseColor(s.c)));
    if (!lightBorder) problems.push(`${el.label}: missing 1px light border (${el.borderC.join(" / ")})`);
    if (!(el.radius >= 12)) problems.push(`${el.label}: radius ${el.radius}px < 12px`);
    const sh = String(el.shadow || "");
    if (sh !== "none") {
      const parts = sh.split(/,(?![^(]*\))/);
      const soft = parts.some((part) => {
        if (/inset/.test(part)) return false;
        const px = part.match(/-?[\d.]+px/g) || [];
        const col = parseColor(part);
        return px.length >= 3 && parseFloat(px[2]) > 0 && col && col.a < 1;
      });
      if (!soft) problems.push(`${el.label}: shadow not soft (${sh})`);
    }
  } else {
    const sides = el.borderW.map((w, i) => ({ w, c: el.borderC[i], s: el.borderS[i] }));
    const lightBorder = sides.some((s) => s.w > 0 && s.w <= 2 && s.s !== "none" && isWhite(parseColor(s.c)));
    if (!lightBorder) problems.push(`${el.label}: missing light border`);
    if (!(el.radius >= 8)) problems.push(`${el.label}: radius ${el.radius}px < 8px`);
  }
}

(async () => {
  const session = await launch({ width: 1440, height: 900 });
  const { cdp } = session;
  await navigate(cdp, pageUrl);
  if (THEME === "dark") {
    await evaluate(cdp, `(() => { localStorage.setItem("logiai-theme", "dark"); return true; })()`);
    await navigate(cdp, pageUrl);
    await sleep(250);
  }

  const states = [];
  for (const view of VIEWS) {
    await evaluate(cdp, `(() => { const b = document.querySelector('.nav-item[data-view="${view}"]'); b.click(); return true; })()`);
    await sleep(250);
    states.push({ name: "view:" + view, data: await evaluate(cdp, AUDIT_EXPR) });
  }
  await evaluate(cdp, `(() => { document.querySelector('.nav-item[data-view="contacts"]').click(); return true; })()`);
  await sleep(200);
  await evaluate(cdp, `(() => { document.querySelector("#btnAddContact").click(); return true; })()`);
  await sleep(200);
  states.push({ name: "state:modal", data: await evaluate(cdp, AUDIT_EXPR) });
  await evaluate(cdp, `(() => { const b = document.querySelector("#btnCancelContact"); if (b) b.click(); return true; })()`);
  await sleep(120);
  await evaluate(cdp, `(() => { document.querySelector('.nav-item[data-view="carriers"]').click(); return true; })()`);
  await sleep(200);
  await evaluate(cdp, `(() => { document.querySelector(".open-car-drawer").click(); return true; })()`);
  await sleep(200);
  states.push({ name: "state:drawer", data: await evaluate(cdp, AUDIT_EXPR) });
  await evaluate(cdp, `(() => { document.querySelector("#closeDrawerBtn").click(); return true; })()`);
  await sleep(120);
  await evaluate(cdp, `(() => { document.querySelector("#copilotFab").click(); return true; })()`);
  await sleep(200);
  states.push({ name: "state:copilot", data: await evaluate(cdp, AUDIT_EXPR) });
  await evaluate(cdp, `(() => { const b = document.querySelector("#closeCopilotBtn"); if (b) b.click(); return true; })()`);

  let violations = 0;
  for (const { name, data } of states) {
    const problems = [];
    if (!/linear-gradient/.test(data.bodyBg)) problems.push("body background is not a gradient: " + data.bodyBg);
    if (!data.glass.some((g) => blurPx(g.backdrop) >= 15)) problems.push("no glass surface with blur>=15px");
    for (const g of data.glass) auditGlass(g, problems);
    for (const b of data.buttons) {
      if (!(b.radius >= 10)) problems.push(`button ${b.label}: radius ${b.radius}px < 10px`);
      const c = parseColor(b.color);
      if (!isWhiteish(c)) problems.push(`button ${b.label}: text ${b.color} is not white-ish`);
    }
    for (const b of data.badges) {
      if (!(b.radius >= 10)) problems.push(`badge ${b.label}: radius ${b.radius}px < 10px`);
      const c = parseColor(b.color);
      if (!isWhiteish(c)) problems.push(`badge ${b.label}: text ${b.color} is not white-ish`);
    }
    if (data.blackText.length) problems.push("pure-black text: " + JSON.stringify(data.blackText));
    if (data.opaquePanels.length) problems.push("opaque panels: " + JSON.stringify(data.opaquePanels));
    if (data.hardBorders.length) problems.push("hard black borders: " + JSON.stringify(data.hardBorders));
    if (data.glassRatio > 0.8) problems.push(`glass coverage ${(data.glassRatio * 100).toFixed(0)}% > 80%`);
    if (problems.length) violations++;
    console.log(`\n[${name}] elements=${data.total} glass=${data.glassCount} coverage=${(data.glassRatio * 100).toFixed(0)}% title=${data.title ? data.title.color + " " + data.title.weight + "/" + data.title.size : "n/a"}`);
    console.log(problems.length ? "  FAIL " + [...new Set(problems)].slice(0, 12).join(" | ") + (problems.length > 12 ? ` (+${problems.length - 12} more)` : "") : "  PASS gradient/glass/blur/borders/type/colors clean");
  }
  console.log(`\nTheme: ${THEME} — ${violations === 0 ? "PASS" : "FAIL"}: ${states.length - violations}/${states.length} states clean (glassmorphism acceptance audit)`);
  await session.close();
  process.exitCode = violations === 0 ? 0 : 2;
})().catch((e) => { console.error("glass audit crashed:", e); process.exit(1); });
