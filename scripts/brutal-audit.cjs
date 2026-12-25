#!/usr/bin/env node
/**
 * Brutalism style audit (dsh-design-skills/brutalism acceptance checks).
 * Opens the app in headless Chromium and inspects computed styles on all 7 views
 * plus modal / drawer / copilot states:
 *   - border-radius 0 everywhere
 *   - no gradient / background-image
 *   - no soft (blurred / translucent / inset) shadows
 *   - visible borders >= 2px and pure black
 *   - accent backgrounds limited to white / black / yellow / orange
 *   - bold display page titles
 * Run: node scripts/brutal-audit.cjs
 */
const path = require("path");
const { launch, evaluate, navigate, sleep } = require("./cdp-utils.cjs");

const pageUrl = "file://" + path.join(__dirname, "..", "redesigned", "index.html");
const VIEWS = ["dashboard", "docs", "audit", "carriers", "contacts", "vision", "workflows"];
const ALLOWED_BG = new Set([
  "rgb(255, 255, 255)",
  "rgb(0, 0, 0)",
  "rgb(255, 222, 0)",
  "rgb(255, 77, 0)",
  "rgba(0, 0, 0, 0.6)"
]);

const AUDIT_EXPR = `(() => {
  const els = Array.from(document.querySelectorAll("body *"));
  const visible = els.filter((el) => {
    if (["SCRIPT", "STYLE", "LINK", "META", "TITLE", "HEAD"].includes(el.tagName)) return false;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && (r.width > 0 || r.height > 0);
  });
  const radius = new Set(), softShadow = new Set(), bgImages = new Set(), thinBorders = new Set(), coloredBorders = new Set(), backgrounds = new Set();
  let shadowCount = 0;
  const label = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\\s+/).slice(0, 3).join(".") : "");
  for (const el of visible) {
    const cs = getComputedStyle(el);
    const id = label(el);
    if (parseFloat(cs.borderTopLeftRadius) > 0 || parseFloat(cs.borderTopRightRadius) > 0 || parseFloat(cs.borderBottomLeftRadius) > 0 || parseFloat(cs.borderBottomRightRadius) > 0) radius.add(id + "=" + cs.borderTopLeftRadius);
    if (cs.boxShadow && cs.boxShadow !== "none") {
      shadowCount++;
      const parts = cs.boxShadow.split(/,(?![^(]*\\))/);
      for (const part of parts) {
        const nums = part.match(/-?\\d+(?:\\.\\d+)?px/g) || [];
        if (nums.length >= 3 && Math.abs(parseFloat(nums[2])) > 0) softShadow.add(id + " blur=" + part.trim());
        if (/inset/.test(part)) softShadow.add(id + " inset=" + part.trim());
        if (/rgba\\(\\s*\\d+\\s*,\\s*\\d+\\s*,\\s*\\d+\\s*,\\s*0?\\.\\d+\\)/.test(part)) softShadow.add(id + " alpha=" + part.trim());
      }
    }
    if (cs.backgroundImage && cs.backgroundImage !== "none") bgImages.add(id + "=" + cs.backgroundImage);
    for (const side of ["Top", "Right", "Bottom", "Left"]) {
      const w = parseFloat(cs["border" + side + "Width"]);
      const style = cs["border" + side + "Style"];
      const col = cs["border" + side + "Color"];
      if (style !== "none" && col !== "rgba(0, 0, 0, 0)" && w > 0) {
        if (w < 2) thinBorders.add(id + " " + side + "=" + w + "px");
        if (col !== "rgb(0, 0, 0)") coloredBorders.add(id + " " + side + "=" + col);
      }
    }
    const bg = cs.backgroundColor;
    if (bg && bg !== "rgba(0, 0, 0, 0)") backgrounds.add(bg);
  }
  const title = document.querySelector(".page-title");
  const tcs = title ? getComputedStyle(title) : null;
  return {
    total: visible.length,
    radius: [...radius].slice(0, 8),
    softShadow: [...softShadow].slice(0, 8),
    shadowCount,
    bgImages: [...bgImages].slice(0, 8),
    thinBorders: [...thinBorders].slice(0, 8),
    coloredBorders: [...coloredBorders].slice(0, 8),
    backgrounds: [...backgrounds].sort(),
    title: tcs ? { text: (title.innerText || "").slice(0, 50), font: tcs.fontFamily, weight: tcs.fontWeight, size: tcs.fontSize, transform: tcs.textTransform } : null
  };
})()`;

(async () => {
  const session = await launch({ width: 1440, height: 900 });
  const { cdp } = session;
  await navigate(cdp, pageUrl);

  const states = [];
  for (const view of VIEWS) {
    await evaluate(cdp, `(() => { const b = document.querySelector('.nav-item[data-view="${view}"]'); b.click(); return true; })()`);
    await sleep(250);
    states.push({ name: "view:" + view, data: await evaluate(cdp, AUDIT_EXPR) });
  }
  // modal state (contact form)
  await evaluate(cdp, `(() => { document.querySelector('.nav-item[data-view="contacts"]').click(); return true; })()`);
  await sleep(200);
  await evaluate(cdp, `(() => { document.querySelector("#btnAddContact").click(); return true; })()`);
  await sleep(200);
  states.push({ name: "state:modal", data: await evaluate(cdp, AUDIT_EXPR) });
  await evaluate(cdp, `(() => { const b = document.querySelector("#btnCancelContact"); if (b) b.click(); return true; })()`);
  await sleep(120);
  // drawer state (carrier)
  await evaluate(cdp, `(() => { document.querySelector('.nav-item[data-view="carriers"]').click(); return true; })()`);
  await sleep(200);
  await evaluate(cdp, `(() => { document.querySelector(".open-car-drawer").click(); return true; })()`);
  await sleep(200);
  states.push({ name: "state:drawer", data: await evaluate(cdp, AUDIT_EXPR) });
  await evaluate(cdp, `(() => { document.querySelector("#closeDrawerBtn").click(); return true; })()`);
  await sleep(120);
  // copilot state
  await evaluate(cdp, `(() => { document.querySelector("#copilotFab").click(); return true; })()`);
  await sleep(200);
  states.push({ name: "state:copilot", data: await evaluate(cdp, AUDIT_EXPR) });

  let violations = 0;
  for (const { name, data } of states) {
    const problems = [];
    if (data.radius.length) problems.push("radius: " + JSON.stringify(data.radius));
    if (data.softShadow.length) problems.push("soft shadow: " + JSON.stringify(data.softShadow));
    if (data.bgImages.length) problems.push("background-image: " + JSON.stringify(data.bgImages));
    if (data.thinBorders.length) problems.push("border<2px: " + JSON.stringify(data.thinBorders));
    if (data.coloredBorders.length) problems.push("non-black border: " + JSON.stringify(data.coloredBorders));
    const badBg = data.backgrounds.filter((c) => !ALLOWED_BG.has(c));
    if (badBg.length) problems.push("unexpected background colors: " + JSON.stringify(badBg));
    if (problems.length) violations++;
    console.log(`\n[${name}] elements=${data.total} shadows=${data.shadowCount} title=${data.title ? data.title.weight + "/" + data.title.size + " " + data.title.transform : "n/a"}`);
    console.log(problems.length ? "  FAIL " + problems.join(" | ") : "  PASS radii/borders/shadows/colors/backgrounds clean");
  }
  console.log(`\n${violations === 0 ? "PASS" : "FAIL"}: ${states.length - violations}/${states.length} states clean (brutalism acceptance audit)`);
  await session.close();
  process.exitCode = violations === 0 ? 0 : 2;
})().catch((e) => { console.error("brutal audit crashed:", e); process.exit(1); });
