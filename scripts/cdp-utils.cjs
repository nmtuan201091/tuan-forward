#!/usr/bin/env node
/**
 * Minimal Chrome DevTools Protocol helpers for headless Chromium (no npm deps).
 * Shared by scripts/e2e-test.cjs and other local checks.
 */
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");
const http = require("http");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function httpJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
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

async function launch({ width = 1440, height = 900 } = {}) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-qa-"));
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
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 1, mobile: false
  });

  return {
    cdp,
    async close() {
      try { cdp.ws.close(); } catch {}
      try { chromium.kill("SIGTERM"); } catch {}
      await sleep(250);
      try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {}
    }
  };
}

async function evaluate(cdp, expression) {
  const res = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error("eval failed: " + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
  }
  return res.result.value;
}

async function waitFor(cdp, predicate, { timeout = 5000, interval = 100, label = "condition" } = {}) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await evaluate(cdp, predicate).catch((e) => Symbol.for(e.message));
    if (last === true) return true;
    await sleep(interval);
  }
  throw new Error(`timeout waiting for ${label} (last=${String(last)})`);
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

async function navigate(cdp, url) {
  await cdp.send("Page.navigate", { url });
  await sleep(250);
  await waitReady(cdp);
  await sleep(200);
}

async function setViewport(cdp, width, height, mobile = false) {
  await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
}

module.exports = { CDP, launch, evaluate, waitFor, waitReady, navigate, setViewport, sleep };
