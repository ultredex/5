// dex350: constituent filter sits one slot above Boundaries and filters
// directory rows by real snapshot constituent attributes.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
const css = readFileSync(join(here, "../public/app.css"), "utf8");

assert.match(app, /Qo="dex350"/);
assert.match(html, /<!-- dex350 -->/);
assert.match(html, /id="bCf"/);
assert.match(html, /id="cfRow"/);
assert.match(app, /cf:""/);
assert.match(app, /function udxCfDex/);
assert.match(app, /function udxCfPerson/);
assert.match(css, /#bCf/);
assert.match(css, /#cfRow/);

const OPTIONS = [
  ["federal", "Sovereign / Federal"],
  ["state", "State"],
  ["local", "Local / Incorporated"],
  ["district", "Congressional / Legislative District"],
  ["church", "Churches / Denominations"],
  ["school", "Schools / Colleges"],
  ["company", "Companies / Employers"],
  ["party", "Political Parties"],
];
for (const [k, label] of OPTIONS) {
  assert.equal(app.includes(`k:"${k}"`), true, "missing option " + k);
  assert.equal(app.includes(label), true, "missing label " + label);
}

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const { port, close } = await startServer();
const dir = `/tmp/udx-cf-${port}`;
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--disable-dev-shm-usage", "--window-size=1440,900", "--remote-debugging-port=0",
  `--user-data-dir=${dir}`, "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
let stderr = "";
chrome.stderr.on("data", (b) => { stderr += b.toString(); });
const wsUrl = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-400))), 20000);
  chrome.stderr.on("data", () => {
    const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(timer); resolve(m[1]); }
  });
  chrome.on("exit", (code) => { clearTimeout(timer); reject(new Error("chrome exited " + code)); });
});
const browser = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });
let seq = 0;
const waiters = new Map();
browser.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
};
function call(method, params, sessionId) {
  const id = ++seq;
  browser.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve) => waiters.set(id, resolve));
}

async function open(url, w, h) {
  const created = await call("Target.createTarget", { url: "about:blank" });
  const attached = await call("Target.attachToTarget", { targetId: created.result.targetId, flatten: true });
  const sid = attached.result.sessionId;
  await call("Page.enable", {}, sid);
  await call("Runtime.enable", {}, sid);
  await call("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 }, sid);
  const errors = [];
  // Console and page errors are collected after navigation via Runtime.
  await call("Page.navigate", { url }, sid);
  async function evaluate(expression) {
    const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
    if (msg.result?.exceptionDetails) {
      throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
    }
    return msg.result?.result?.value;
  }
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body && document.body.dataset.ready === "1" && document.getElementById("bCf") && document.getElementById("bLyr")) { clearInterval(t); res(1); } else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("ready timeout")); } }, 30); })`);
  return { sid, evaluate, errors };
}

const MEASURE = `(() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom, display: s.display, hidden: el.hidden === true };
  };
  const cf = document.getElementById("bCf");
  const lyr = document.getElementById("bLyr");
  const rail = document.getElementById("rail2");
  return {
    cf: box(cf),
    lyr: box(lyr),
    rail: box(rail),
    cfOn: cf.classList.contains("on"),
    expanded: cf.getAttribute("aria-expanded"),
    label: cf.getAttribute("aria-label"),
    pressed: cf.getAttribute("aria-pressed"),
    rowHidden: document.getElementById("cfRow").hidden,
    lyrHidden: document.getElementById("lyrRow").hidden,
    listv: document.body.classList.contains("listv"),
    srchfs: document.body.classList.contains("srchfs"),
    railDisplay: getComputedStyle(rail).display,
    hash: location.hash,
    count: (document.getElementById("count") || {}).textContent || "",
    listN: document.querySelectorAll("#list li").length,
    options: [...document.querySelectorAll("#cfRow .lbtn")].map((b) => b.dataset.k),
  };
})()`;

function near(a, b, slack = 1.25) {
  return Math.abs(a - b) <= slack;
}

async function runView(label, path, w, h) {
  const page = await open(`http://127.0.0.1:${port}${path}`, w, h);
  const closed = await page.evaluate(MEASURE);
  assert.ok(closed.cf && closed.lyr, label + " buttons missing");
  assert.ok(near(closed.cf.w, closed.cf.h), label + " constituent button is not a circle " + JSON.stringify(closed.cf));
  assert.ok(near(closed.lyr.w, closed.lyr.h), label + " boundaries button is not a circle");
  assert.ok(near(closed.cf.w, closed.lyr.w), label + " constituent button size differs from Boundaries");
  assert.ok(near(closed.cf.right, closed.lyr.right), label + " right edges differ");
  const gap = closed.lyr.y - closed.cf.bottom;
  const align = await page.evaluate(`(() => {
    const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, w: r.width, h: r.height }; };
    const g = box("bGlobe"), l = box("bLyr"), search = box("bSearch"), inst = box("bInst"), bar = box("barBottom");
    const navEl = document.getElementById("navTabs");
    const nav = navEl ? navEl.getBoundingClientRect() : null;
    const after = getComputedStyle(document.getElementById("barBottom"), "::after");
    return { globeGap: g.top - l.bottom, search, inst, barBottom: bar.bottom, navTop: nav ? nav.top : null, afterH: parseFloat(after.height) || 0, afterBg: after.backgroundColor };
  })()`);
  assert.ok(near(gap, align.globeGap, 1.5), label + " constituent gap " + gap + " != globe gap " + align.globeGap);
  assert.ok(align.search.w > 40 && align.search.h > 40, label + " search circle missing");
  assert.ok(Math.abs(align.search.w - align.search.h) <= 1.25, label + " search circle deformed");
  assert.ok(Math.abs(align.inst.w - align.inst.h) <= 1.25, label + " filter circle deformed");
  assert.ok(align.inst.top >= 56, label + " filter circle clipped at top " + align.inst.top);
  if (path.includes("embed=1")) {
    assert.ok(Math.abs(align.barBottom - h) <= 1, label + " embed bar not flush to floor " + align.barBottom);
  } else {
    assert.ok(align.afterH + 0.5 >= (align.navTop - align.barBottom), label + " geo bar filler " + JSON.stringify(align));
    assert.match(align.afterBg, /rgb\(255,\s*255,\s*255\)/, label + " geo bar filler color " + align.afterBg);
  }
  assert.ok(closed.cf.bottom <= closed.lyr.y + 0.5, label + " constituent button is not above Boundaries");
  assert.equal(closed.railDisplay === "none", false, label + " rail2 hidden in map view");

  await page.evaluate(`document.getElementById("bCf").click()`);
  await page.evaluate(`new Promise((r) => setTimeout(r, 80))`);
  const openRow = await page.evaluate(MEASURE);
  assert.equal(openRow.rowHidden, false, label + " constituent row did not open");
  assert.equal(openRow.expanded, "true", label + " aria-expanded");
  assert.equal(openRow.lyrHidden, true, label + " boundaries row stayed open");
  const opts = await page.evaluate(`(() => [...document.querySelectorAll("#cfRow .lbtn")].map((b) => { const r = b.getBoundingClientRect(); return { k: b.dataset.k, x: r.x, y: r.y, w: r.width, h: r.height, right: r.right }; }))()`);
  assert.equal(opts.length, 8, label + " option count " + opts.length);
  for (const opt of opts) {
    assert.ok(near(opt.w, opt.h, 1.5), label + " option " + opt.k + " is not a circle");
    assert.ok(opt.x >= -1, label + " option " + opt.k + " clipped left " + opt.x);
    assert.ok(opt.right <= w + 1, label + " option " + opt.k + " clipped right " + opt.right);
  }
  const lyrBox = openRow.lyr;
  for (const opt of opts) {
    const overlap = !(opt.right <= lyrBox.x || opt.x >= lyrBox.right || opt.y + opt.h <= lyrBox.y || opt.y >= lyrBox.bottom);
    assert.equal(overlap, false, label + " option " + opt.k + " overlaps Boundaries");
  }

  await page.evaluate(`document.querySelector('#cfRow .lbtn[data-k="state"]').click()`);
  await page.evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const hash = location.hash; const count = ((document.getElementById("count")||{}).textContent||""); const names = [...document.querySelectorAll("#list li")].slice(0, 8).map((el) => el.textContent || ""); if (hash.includes("s=") && /234 entries/.test(count) && names.some((n) => /Alabama/.test(n))) { clearInterval(t); res(count); } else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("state filter timeout hash=" + hash + " count=" + count + " names=" + names.join("|"))); } }, 50); })`);
  const filtered = await page.evaluate(MEASURE);
  assert.equal(filtered.cfOn, true, label + " button not active after filter");
  assert.match(filtered.count, /234 entries/, label + " state filter count " + filtered.count);
  const hit = await page.evaluate(`(() => { const r = document.getElementById("bCf").getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return el && (el.id || (el.closest("button") && el.closest("button").id) || el.tagName); })()`);
  assert.equal(hit, "bCf", label + " constituent button hit " + hit);
  assert.equal(filtered.pressed, "true", label + " aria-pressed");
  assert.match(filtered.label, /State/, label + " aria-label " + filtered.label);
  assert.match(filtered.hash, /#s=/, label + " hash missing");

  await page.evaluate(`document.getElementById("bLyr").click()`);
  await page.evaluate(`new Promise((r) => setTimeout(r, 80))`);
  const swapped = await page.evaluate(MEASURE);
  assert.equal(swapped.rowHidden, true, label + " constituent row stayed open with Boundaries");
  assert.equal(swapped.lyrHidden, false, label + " boundaries row did not open");

  await page.evaluate(`document.getElementById("bCf").click()`);
  await page.evaluate(`new Promise((r) => setTimeout(r, 50))`);
  await page.evaluate(`document.querySelector('#cfRow .lbtn[data-k="state"]').click()`);
  await page.evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const btn = document.getElementById("bCf"); if (btn && !btn.classList.contains("on")) { clearInterval(t); res(1); } else if (Date.now() - t0 > 8000) { clearInterval(t); rej(new Error("clear timeout")); } }, 40); })`);
  const cleared = await page.evaluate(MEASURE);
  assert.equal(cleared.cfOn, false, label + " clear did not restore inactive state");
  console.log(label, "ok", { size: Math.round(closed.cf.w), gap: Math.round(gap * 10) / 10, filtered: filtered.listN, count: filtered.count });
}

try {
  await runView("desktop", "/", 1440, 900);
  await runView("mobile", "/", 390, 844);
  await runView("embed-desktop", "/?embed=1", 1440, 900);
  await runView("embed-mobile", "/?embed=1", 390, 844);

  const list = await open(`http://127.0.0.1:${port}/`, 390, 844);
  await list.evaluate(`document.getElementById("bGlobe").click()`);
  await list.evaluate(`new Promise((r) => setTimeout(r, 120))`);
  const listed = await list.evaluate(MEASURE);
  assert.equal(listed.railDisplay, "none", "list view still shows rail2");

  const search = await open(`http://127.0.0.1:${port}/`, 390, 844);
  await search.evaluate(`document.getElementById("bSearch").click()`);
  await search.evaluate(`new Promise((r) => setTimeout(r, 120))`);
  const searched = await search.evaluate(MEASURE);
  assert.equal(searched.railDisplay, "none", "search fullscreen still shows rail2");
  console.log("constituent filter checks passed");
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await close();
}
