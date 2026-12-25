#!/usr/bin/env node
/**
 * Visual QA runner for redesigned/index.html (no external dependencies).
 * Drives headless Chromium over the DevTools protocol:
 *   node scripts/visual-qa.cjs --tag after [--out assets/qa]
 * Produces full-page PNGs for all 6 views at 1440 / 1280 / 390 and reports
 * console errors, JS exceptions and horizontal overflow.
 */
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const root = path.join(__dirname, "..");
const pageUrl = "file://" + path.join(root, "redesigned", "index.html");
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf("--" + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const tag = opt("tag", "qa");
const theme = opt("theme", "light");
const themeSuffix = theme === "dark" ? "-dark" : "";
const outDir = path.resolve(root, opt("out", path.join("assets", "qa")));
fs.mkdirSync(outDir, { recursive: true });

const VIEWS = ["dashboard", "shipments", "docs", "audit", "carriers", "contacts", "vision", "workflows"];
const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900, mobile: false },
  { name: "1280", width: 1280, height: 800, mobile: false },
  { name: "390", width: 390, height: 844, mobile: true }
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function httpJson(url) {
  return new Promise((resolve, reject) => {
    require("http").get(url, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    }).on("error", reject);
  });
}

class CDP {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.nextId = 1; this.pending = new Map(); this.handlers = []; }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(typeof ev.data === "string" ? ev.data : Buffer.from(ev.data).toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.method + ": " + JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const h of this.handlers) h(msg.method, msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  on(fn) { this.handlers.push(fn); }
}

async function evaluate(cdp, expression, awaitPromise = true) {
  const res = await cdp.send("Runtime.evaluate", {
    expression, returnByValue: true, awaitPromise
  });
  if (res.exceptionDetails) {
    throw new Error("eval failed: " + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
  }
  return res.result.value;
}

async function waitReady(cdp, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const state = await evaluate(cdp, "document.readyState").catch(() => "");
    if (state === "complete") return;
    await sleep(100);
  }
  throw new Error("page did not reach readyState=complete");
}

async function main() {
  const port = 9400 + Math.floor(Math.random() * 400);
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "logiqa-"));
  const chromium = spawn("chromium", [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
    "--force-device-scale-factor=1", "--disable-extensions",
    "--remote-debugging-port=" + port, "--user-data-dir=" + userDir, "about:blank"
  ], { stdio: ["ignore", "ignore", "pipe"] });

  let info;
  for (let i = 0; i < 100; i++) {
    try { info = await httpJson(`http://127.0.0.1:${port}/json/version`); break; }
    catch { await sleep(100); }
  }
  if (!info) throw new Error("chromium did not expose DevTools");

  const targets = await httpJson(`http://127.0.0.1:${port}/json/list`);
  const pageTarget = targets.find((t) => t.type === "page");
  const cdp = new CDP(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");

  const issues = [];
  cdp.on((method, params) => {
    if (method === "Runtime.exceptionThrown") {
      issues.push({ kind: "exception", text: params.exceptionDetails.exception?.description || params.exceptionDetails.text });
    } else if (method === "Runtime.consoleAPICalled" && (params.type === "error" || params.type === "warning")) {
      issues.push({ kind: "console." + params.type, text: params.args.map((a) => a.value ?? a.description ?? "").join(" ") });
    } else if (method === "Log.entryAdded" && params.entry.level === "error") {
      issues.push({ kind: "log.error", text: params.entry.text + " " + (params.entry.url || "") });
    }
  });

  const report = { tag, theme, pageUrl, views: {}, issues };

  for (const vp of VIEWPORTS) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile
    });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: vp.mobile });
    await cdp.send("Page.navigate", { url: pageUrl });
    await sleep(300);
    await waitReady(cdp);
    if (theme === "dark") {
      await evaluate(cdp, `(() => { localStorage.setItem("logiai-theme", "dark"); return true; })()`);
      await cdp.send("Page.navigate", { url: pageUrl });
      await sleep(300);
      await waitReady(cdp);
    }

    // let inline transitions settle
    await sleep(250);
    const vpReport = { overflow: {}, title: await evaluate(cdp, "document.title") };

    for (const view of VIEWS) {
      // navigate via the visible nav on desktop; via JS click on mobile (sidebar is off-canvas)
      await evaluate(cdp, `(() => { const b = document.querySelector('.nav-item[data-view="${view}"]'); if (b) b.click(); return !!b; })()`);
      await sleep(350);
      const audit = await evaluate(cdp, `(() => {
        const vw = window.innerWidth;
        const sw = document.documentElement.scrollWidth;
        const over = [];
        for (const el of document.querySelectorAll('#pageContent *')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > vw + 1) {
            over.push({ cls: (el.className && el.className.toString().slice(0, 60)) || el.tagName, right: Math.round(r.right), w: Math.round(r.width) });
          }
        }
        return {
          docScrollWidth: sw, innerWidth: vw,
          horizontalOverflow: sw > vw + 1,
          overflowing: over.slice(0, 8),
          heading: (document.querySelector('#pageContent h2') || {}).textContent?.trim().slice(0, 120) || '',
          htmlLength: document.querySelector('#pageContent').innerHTML.length,
          sidebarVisible: (() => { const s = document.querySelector('.sidebar'); const r = s.getBoundingClientRect(); return r.right > 0 && r.left < vw; })()
        };
      })()`);
      vpReport.overflow[view] = audit;
      const metrics = await cdp.send("Page.getLayoutMetrics");
      const cs = metrics.cssContentSize || metrics.contentSize;
      const width = Math.max(1, Math.ceil(cs.width));
      const height = Math.min(9000, Math.max(1, Math.ceil(cs.height)));
      const shot = await cdp.send("Page.captureScreenshot", {
        format: "png", fromSurface: true, captureBeyondViewport: true,
        clip: { x: 0, y: 0, width, height, scale: 1 }
      });
      const file = path.join(outDir, `${tag}${themeSuffix}-${view}-${vp.name}.png`);
      fs.writeFileSync(file, Buffer.from(shot.data, "base64"));
      vpReport.overflow[view].screenshot = path.relative(root, file);
      vpReport.overflow[view].size = { width, height };
    }
    report.views[vp.name] = vpReport;

    // reset scroll state between viewports
    await evaluate(cdp, "window.scrollTo(0, 0)");
  }

  fs.writeFileSync(path.join(outDir, `qa-report-${tag}${themeSuffix}.json`), JSON.stringify(report, null, 2));

  // human-readable summary
  console.log(`QA tag: ${tag}${theme !== "light" ? " theme=" + theme : ""}`);
  for (const vpName of Object.keys(report.views)) {
    const vpr = report.views[vpName];
    console.log(`\n== viewport ${vpName} ==`);
    for (const view of VIEWS) {
      const a = vpr.overflow[view];
      console.log(`  ${view.padEnd(10)} overflow=${a.horizontalOverflow} docW=${a.docScrollWidth}/${a.innerWidth} html=${a.htmlLength} "${a.heading.slice(0, 60)}"`);
      if (a.overflowing.length) console.log("      overflowing:", JSON.stringify(a.overflowing));
    }
  }
  console.log("\nissues:", issues.length ? JSON.stringify(issues, null, 2) : "none");

  cdp.ws.close();
  chromium.kill("SIGTERM");
  await sleep(300);
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {}
  if (issues.length) process.exitCode = 2;
}

main().catch((e) => { console.error("visual-qa failed:", e); process.exit(1); });
