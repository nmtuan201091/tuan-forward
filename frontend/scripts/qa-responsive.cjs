#!/usr/bin/env node
/**
 * QA responsive cho React app: mở 9 route × 2 theme × 3 viewport, kiểm tra không tràn ngang cấp trang.
 * Chạy khi frontend + backend đang chạy: BASE_URL=http://127.0.0.1:5173 node scripts/qa-responsive.cjs
 */
const path = require("path");
const { launch, evaluate, navigate, setViewport, sleep } = require(path.join(__dirname, "..", "..", "scripts", "cdp-utils.cjs"));

const BASE = process.env.BASE_URL || "http://127.0.0.1:5173";
const ROUTES = ["dashboard", "shipments", "docs", "vision", "audit", "carriers", "contacts", "workflows", "trash", "users"];
const VIEWPORTS = [
  { name: "1440", w: 1440, h: 900, mobile: false },
  { name: "1280", w: 1280, h: 800, mobile: false },
  { name: "390", w: 390, h: 844, mobile: true },
];

(async () => {
  const session = await launch({ width: 1440, height: 900 });
  const { cdp } = session;
  const errors = [];
  cdp.on((m, p) => {
    if (m === "Runtime.exceptionThrown") errors.push(p.exceptionDetails.exception && p.exceptionDetails.exception.description);
  });
  const issues = [];
  for (const theme of ["light", "dark"]) {
    await navigate(cdp, BASE + "/dashboard");
    await sleep(400);
    await evaluate(cdp, `(() => { localStorage.setItem("logiai-frontend-theme", ${JSON.stringify(theme)}); localStorage.setItem("logiai-frontend-dev-role", "admin"); localStorage.setItem("logiai-frontend-dev-token", "dev-admin"); return true; })()`);
    // Trang /login (chưa đăng nhập)
    await evaluate(cdp, `(() => { localStorage.removeItem("logiai-frontend-dev-token"); sessionStorage.removeItem("logiai-frontend-dev-token"); return true; })()`);
    await navigate(cdp, BASE + "/login");
    for (let i = 0; i < 40; i++) {
      if (await evaluate(cdp, `!!document.querySelector('.login-screen')`)) break;
      await sleep(150);
    }
    await sleep(300);
    for (const vp of VIEWPORTS) {
      await setViewport(cdp, vp.w, vp.h, vp.mobile);
      await sleep(300);
      const m = await evaluate(cdp, `({ iw: window.innerWidth, sw: document.documentElement.scrollWidth, title: document.querySelector('.login-card h2')?.textContent || '' })`);
      const ok = m.sw <= m.iw + 1 && m.title.includes("Đăng nhập");
      if (!ok) issues.push({ theme, route: "login", vp: vp.name, sw: m.sw, iw: m.iw });
      console.log(`${ok ? "PASS" : "FAIL"} [${theme}] login ${vp.name} sw=${m.sw}/${m.iw}`);
    }
    // Đăng nhập lại (token) cho các route sau
    await evaluate(cdp, `(() => { localStorage.setItem("logiai-frontend-dev-token", "dev-admin"); localStorage.setItem("logiai-frontend-dev-role", "admin"); return true; })()`);
    for (const route of ROUTES) {
      await navigate(cdp, BASE + "/" + route);
      try {
        // chờ trang render (title hoặc state card)
        for (let i = 0; i < 40; i++) {
          const ok = await evaluate(cdp, `!!document.querySelector('.page-title') || !!document.querySelector('.state-card')`);
          if (ok) break;
          await sleep(150);
        }
        await sleep(500);
      } catch {
        // continue
      }
      for (const vp of VIEWPORTS) {
        await setViewport(cdp, vp.w, vp.h, vp.mobile);
        await sleep(320);
        const m = await evaluate(cdp, `(() => {
          const iw = window.innerWidth;
          const sw = document.documentElement.scrollWidth;
          const offenders = [];
          if (sw > iw + 1) {
            for (const el of Array.from(document.querySelectorAll('body *'))) {
              const r = el.getBoundingClientRect();
              if (r.width > 0 && r.right > iw + 1 && !el.closest('.table-wrap, .vt-scroll, .ot-scroll')) {
                offenders.push((el.id ? '#' + el.id : el.tagName) + '.' + String(el.className || '').split(' ').slice(0, 2).join('.') + ' r=' + Math.round(r.right));
                if (offenders.length >= 4) break;
              }
            }
          }
          return { iw, sw, offenders, title: document.querySelector('.page-title')?.textContent || '' };
        })()`);
        const ok = m.sw <= m.iw + 1;
        if (!ok) issues.push({ theme, route, vp: vp.name, sw: m.sw, iw: m.iw, offenders: m.offenders });
        console.log(`${ok ? "PASS" : "FAIL"} [${theme}] ${route} ${vp.name} sw=${m.sw}/${m.iw}${m.offenders.length ? " :: " + m.offenders.join(" | ") : ""}`);
      }
    }
  }
  console.log("\nRESULT:", issues.length === 0 ? "ALL PASS" : `${issues.length} overflow issue(s)`);
  if (errors.length) console.log("Runtime errors:", errors.slice(0, 3));
  await session.close();
  process.exit(issues.length === 0 && errors.length === 0 ? 0 : 1);
})().catch((e) => { console.error("qa-responsive crash:", e.message || e); process.exit(1); });
