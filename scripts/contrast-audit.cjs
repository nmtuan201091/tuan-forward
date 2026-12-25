#!/usr/bin/env node
/**
 * Approximate WCAG contrast audit for visible text in redesigned/index.html.
 * Samples the actual rendered background behind each text element from a full-page
 * screenshot (canvas), composites the CSS text colour over it and computes contrast.
 * Prints elements below AA (4.5:1 normal, 3:1 large) and a summary per view.
 * Run: node scripts/contrast-audit.cjs [--min 3]
 */
const path = require("path");
const { launch, evaluate, navigate, sleep } = require("./cdp-utils.cjs");

const pageUrl = "file://" + path.join(__dirname, "..", "redesigned", "index.html");
const VIEWS = ["dashboard", "shipments", "docs", "audit", "carriers", "contacts", "vision", "workflows"];
const argMin = process.argv.indexOf("--min");
const minReport = argMin >= 0 ? parseFloat(process.argv[argMin + 1]) : 0;
const themeArg = process.argv.indexOf("--theme");
const THEME = themeArg >= 0 && process.argv[themeArg + 1] === "dark" ? "dark" : "light";

async function captureFull(cdp) {
  const m = await cdp.send("Page.getLayoutMetrics");
  const cs = m.cssContentSize || m.contentSize;
  const res = await cdp.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.min(9000, Math.ceil(cs.height)), scale: 1 }
  });
  return res.data;
}

const auditExpr = (b64) => `(async () => {
  const img = new Image();
  img.src = "data:image/png;base64," + ${JSON.stringify(b64)};
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const W = c.width, H = c.height;
  const sampleBg = (x, y, w, h) => {
    const buckets = new Map();
    const cols = Math.max(2, Math.min(8, Math.round(w / 8)));
    const rows = Math.max(2, Math.min(8, Math.round(h / 8)));
    for (let iy = 0; iy < rows; iy++) {
      for (let ix = 0; ix < cols; ix++) {
        const px = Math.min(W - 1, Math.max(0, Math.round(x + ((ix + 0.5) * w) / cols)));
        const py = Math.min(H - 1, Math.max(0, Math.round(y + ((iy + 0.5) * h) / rows)));
        const idx = (py * W + px) * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const key = (r >> 4) + "," + (g >> 4) + "," + (b >> 4);
        let e = buckets.get(key);
        if (!e) { e = { n: 0, r: 0, g: 0, b: 0 }; buckets.set(key, e); }
        e.n++; e.r += r; e.g += g; e.b += b;
      }
    }
    let best = null;
    for (const e of buckets.values()) if (!best || e.n > best.n) best = e;
    return { r: best.r / best.n, g: best.g / best.n, b: best.b / best.n };
  };
  const parseColor = (s) => {
    const m = String(s).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(",").map(parseFloat);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (cc) => 0.2126 * lin(cc.r) + 0.7152 * lin(cc.g) + 0.0722 * lin(cc.b);
  const contrast = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const label = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\\s+/).slice(0, 2).join(".") : "");
  const els = Array.from(document.querySelectorAll("body *")).filter((el) => {
    if (["SCRIPT", "STYLE", "LINK", "META", "TITLE", "HEAD", "CANVAS", "IMG", "SVG", "PATH", "OPTION"].includes(el.tagName)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    if (el.closest(".sr-only")) return false;
    const hasText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!hasText) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 4 && r.height >= 4;
  });
  const out = [];
  const surfaceOf = (el) => {
    let s = el;
    while (s && s !== document.body && s !== document.documentElement) {
      const cs = getComputedStyle(s);
      const hasOwnBg = cs.backgroundColor !== "rgba(0, 0, 0, 0)" || cs.backgroundImage !== "none";
      const r = s.getBoundingClientRect();
      if (hasOwnBg && r.width * r.height >= 250) return s;
      if (r.width * r.height >= 6000) return s;
      s = s.parentElement;
    }
    return document.body;
  };
  for (const el of els) {
    const cs = getComputedStyle(el);
    const fgRaw = parseColor(cs.color);
    if (!fgRaw || fgRaw.a === 0) continue;
    const surf = surfaceOf(el);
    const sr = surf.getBoundingClientRect();
    const x = Math.max(0, Math.round(sr.left + window.scrollX));
    const y = Math.max(0, Math.round(sr.top + window.scrollY));
    const w = Math.min(W - x, Math.round(sr.width));
    const h = Math.min(H - y, Math.round(sr.height));
    if (w < 4 || h < 4) continue;
    const bg = sampleBg(x, y, w, h);
    const fg = { r: fgRaw.r * fgRaw.a + bg.r * (1 - fgRaw.a), g: fgRaw.g * fgRaw.a + bg.g * (1 - fgRaw.a), b: fgRaw.b * fgRaw.a + bg.b * (1 - fgRaw.a) };
    let ratio = contrast(fg, bg);
    let finalBg = bg;
    if (ratio < 1.5 && surf === el) {
      // Bold/long glyphs can dominate the sampled buckets of the element's own box.
      // Fall back to the nearest ancestor/body background in that case.
      let alt = document.body;
      let p = el.parentElement;
      while (p && p !== document.body) {
        const pcs = getComputedStyle(p);
        if (pcs.backgroundColor !== "rgba(0, 0, 0, 0)" || pcs.backgroundImage !== "none") { alt = p; break; }
        p = p.parentElement;
      }
      const ar = alt.getBoundingClientRect();
      const ax = Math.max(0, Math.round(ar.left + window.scrollX));
      const ay = Math.max(0, Math.round(ar.top + window.scrollY));
      const aw = Math.min(W - ax, Math.round(ar.width));
      const ah = Math.min(H - ay, Math.round(ar.height));
      if (aw >= 4 && ah >= 4) {
        const bg2 = sampleBg(ax, ay, aw, ah);
        const fg2 = { r: fgRaw.r * fgRaw.a + bg2.r * (1 - fgRaw.a), g: fgRaw.g * fgRaw.a + bg2.g * (1 - fgRaw.a), b: fgRaw.b * fgRaw.a + bg2.b * (1 - fgRaw.a) };
        ratio = contrast(fg2, bg2);
        finalBg = bg2;
      }
    }
    const fs = parseFloat(cs.fontSize);
    const fw = parseInt(cs.fontWeight, 10) || 400;
    const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const need = large ? 3 : 4.5;
    const text = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").slice(0, 48);
    out.push({
      label: label(el), text, ratio: +ratio.toFixed(2), fs, fw, large, need,
      fg: cs.color,
      bg: "rgb(" + Math.round(finalBg.r) + ", " + Math.round(finalBg.g) + ", " + Math.round(finalBg.b) + ")"
    });
  }
  out.sort((a, b) => a.ratio - b.ratio);
  return out;
})()`;

(async () => {
  const session = await launch({ width: 1440, height: 900 });
  const { cdp } = session;
  await navigate(cdp, pageUrl);
  if (THEME === "dark") {
    await evaluate(cdp, `(() => { localStorage.setItem("logiai-theme", "dark"); return true; })()`);
    await navigate(cdp, pageUrl);
    await sleep(300);
  }
  console.log(`\n=== Contrast audit — theme: ${THEME} ===`);
  const all = [];
  for (const view of VIEWS) {
    await evaluate(cdp, `(() => { const b = document.querySelector('.nav-item[data-view="${view}"]'); b.click(); return true; })()`);
    await sleep(300);
    await evaluate(cdp, "window.scrollTo(0, 0); true");
    await sleep(150);
    const shot = await captureFull(cdp);
    const rows = await evaluate(cdp, auditExpr(shot));
    const fails = rows.filter((r) => r.ratio < r.need);
    const below3 = rows.filter((r) => r.ratio < 3);
    console.log(`\n[${view}] text elements=${rows.length} belowAA=${fails.length} below3=${below3.length} worst=${rows.slice(0, 4).map((r) => r.ratio).join(", ")}`);
    const printed = fails.filter((r) => r.ratio >= minReport).slice(0, 12);
    for (const r of printed) {
      console.log(`  ${r.ratio.toFixed(2)}:1  ${r.fs}px/${r.fw}  ${r.label}  "${r.text}"  fg=${r.fg} bg=${r.bg}`);
    }
    all.push(...fails.map((r) => Object.assign({ view }, r)));
  }
  console.log(`\nTOTAL below AA: ${all.length}`);
  const worst = all.slice().sort((a, b) => a.ratio - b.ratio).slice(0, 25);
  console.log("Worst across views:");
  for (const r of worst) console.log(`  ${r.ratio.toFixed(2)}:1 [${r.view}] ${r.fs}px/${r.fw} ${r.label} "${r.text}" fg=${r.fg} bg=${r.bg}`);
  await session.close();
})().catch((e) => { console.error("contrast audit crashed:", e); process.exit(1); });
