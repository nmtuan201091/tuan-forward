#!/usr/bin/env node
/**
 * QA contrast cho React app (xấp xỉ theo computed style, không cần screenshot):
 * mỗi phần tử có text trực tiếp: foreground vs background gần nhất có alpha >= 0.5 (đi ngược cây DOM).
 * Ngưỡng WCAG AA: 4.5:1 (text thường), 3:1 (text lớn >=24px hoặc >=18.66px bold). Bỏ qua aria-hidden/disabled.
 * Chạy khi frontend + backend đang chạy: BASE_URL=http://127.0.0.1:5173 node scripts/qa-contrast.cjs
 */
const path = require("path");
const { launch, evaluate, navigate, setViewport, sleep } = require(path.join(__dirname, "..", "..", "scripts", "cdp-utils.cjs"));

const BASE = process.env.BASE_URL || "http://127.0.0.1:5173";
const ROUTES = ["dashboard", "shipments", "docs", "vision", "audit", "carriers", "contacts", "workflows", "trash", "users"];

const AUDIT = `(() => {
  const parse = (s) => {
    const m = String(s).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(",").map((x) => parseFloat(x));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const bgOf = (el) => {
    let n = el;
    while (n && n !== document.documentElement) {
      const cs = getComputedStyle(n);
      const c = parse(cs.backgroundColor);
      if (c && c.a >= 0.5) return c;
      n = n.parentElement;
    }
    return parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
  };
  const visible = (el) => {
    if (["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName)) return false;
    if (el.closest("[aria-hidden='true'], [disabled], .sr-only")) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const fails = [];
  let checked = 0;
  for (const el of Array.from(document.querySelectorAll("body *"))) {
    if (!visible(el)) continue;
    const hasText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!hasText) continue;
    const cs = getComputedStyle(el);
    const fg = parse(cs.color);
    if (!fg || fg.a < 0.999) { if (!fg || fg.a === 0) continue; }
    const bg = bgOf(el);
    const r = ratio(fg, bg);
    const fs = parseFloat(cs.fontSize);
    const fw = parseInt(cs.fontWeight, 10) || 400;
    const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const need = large ? 3 : 4.5;
    checked++;
    if (r < need) {
      fails.push({ ratio: r, fs, fw, text: (el.textContent || "").trim().slice(0, 40), cls: (el.className && el.className.toString().slice(0, 50)) || el.tagName, fg: cs.color, bg: "rgb(" + Math.round(bg.r) + "," + Math.round(bg.g) + "," + Math.round(bg.b) + ")" });
    }
  }
  fails.sort((a, b) => a.ratio - b.ratio);
  return { checked, fails: fails.slice(0, 12), totalFails: fails.length };
})()`;

(async () => {
  const session = await launch({ width: 1440, height: 900 });
  const { cdp } = session;
  await setViewport(cdp, 1440, 900, false);
  let totalFails = 0;
  for (const theme of ["light", "dark"]) {
    await navigate(cdp, BASE + "/dashboard");
    await sleep(400);
    await evaluate(cdp, `(() => { localStorage.setItem("logiai-frontend-theme", ${JSON.stringify(theme)}); localStorage.setItem("logiai-frontend-dev-role", "admin"); localStorage.setItem("logiai-frontend-dev-token", "dev-admin"); return true; })()`);
    // Trang /login (chưa đăng nhập): theme + contrast
    await evaluate(cdp, `(() => { localStorage.removeItem("logiai-frontend-dev-token"); sessionStorage.removeItem("logiai-frontend-dev-token"); return true; })()`);
    await navigate(cdp, BASE + "/login");
    for (let i = 0; i < 40; i++) {
      if (await evaluate(cdp, `!!document.querySelector('.login-card')`)) break;
      await sleep(150);
    }
    await sleep(400);
    const loginRes = await evaluate(cdp, AUDIT);
    totalFails += loginRes.totalFails;
    console.log(`${loginRes.totalFails === 0 ? "PASS" : "FAIL"} [${theme}] login: checked=${loginRes.checked} belowAA=${loginRes.totalFails}`);
    for (const f of loginRes.fails) console.log(`   ${f.ratio.toFixed(2)}:1 ${f.fs}px/${f.fw} ${f.cls} "${f.text}" fg=${f.fg} bg=${f.bg}`);
    await evaluate(cdp, `(() => { localStorage.setItem("logiai-frontend-dev-token", "dev-admin"); localStorage.setItem("logiai-frontend-dev-role", "admin"); return true; })()`);
    for (const route of ROUTES) {
      await navigate(cdp, BASE + "/" + route);
      for (let i = 0; i < 40; i++) {
        if (await evaluate(cdp, `!!document.querySelector('.page-title')`)) break;
        await sleep(150);
      }
      await sleep(600);
      const res = await evaluate(cdp, AUDIT);
      totalFails += res.totalFails;
      console.log(`${res.totalFails === 0 ? "PASS" : "FAIL"} [${theme}] ${route}: checked=${res.checked} belowAA=${res.totalFails}`);
      for (const f of res.fails) console.log(`   ${f.ratio.toFixed(2)}:1 ${f.fs}px/${f.fw} ${f.cls} "${f.text}" fg=${f.fg} bg=${f.bg}`);
    }
  }
  console.log("\nRESULT:", totalFails === 0 ? "ALL PASS" : `TOTAL below AA: ${totalFails}`);
  await session.close();
  process.exit(totalFails === 0 ? 0 : 1);
})().catch((e) => { console.error("qa-contrast crash:", e.message || e); process.exit(1); });
