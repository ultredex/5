// dex362: the 51 state flag images stay off the network until state outlines
// paint. After that they load with a non-zero naturalWidth and no page errors.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex362"/);
assert.match(html, /<!-- dex362 -->/);
assert.match(app, /udxAfterOutlines\(udxPromote\)/);
assert.match(app, /\/img\/stateflags\//);

async function ink(page) {
  return page.evaluate(() => {
    let n = 0;
    for (const c of document.querySelectorAll("#map canvas.leaflet-tile")) {
      const g = c.getContext("2d");
      if (!g || !c.width) continue;
      const d = g.getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 16) if (d[i]) { n++; break; }
    }
    return n;
  });
}

const server = await startServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
const flags = [];
let outlinesAt = 0;
page.on("pageerror", (err) => errors.push(String(err && err.message || err)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("request", (req) => {
  if (req.url().includes("/img/stateflags/")) flags.push({ url: req.url(), at: Date.now(), outlines: outlinesAt });
});
page.on("response", (res) => {
  if (res.url().includes("/img/stateflags/") && res.status() >= 400) errors.push(res.status() + " " + res.url());
});

try {
  await page.route("**/states_2024.*.pmtiles**", async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.continue();
  });
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1" && window.__map, null, { timeout: 30000 });

  const earlyFlags = flags.length;
  assert.equal(earlyFlags, 0, "state flags requested before outlines paint: " + flags.map((f) => f.url).join(" "));

  for (let i = 0; i < 50; i++) {
    if (await ink(page) > 0) {
      outlinesAt = Date.now();
      break;
    }
    await page.waitForTimeout(100);
  }
  assert.ok(outlinesAt > 0, "state outlines did not paint");
  const before = flags.filter((f) => f.at < outlinesAt);
  assert.equal(before.length, 0, "state flag requests started before outlines paint: " + before.map((f) => f.url).join(" "));

  await page.waitForFunction(() => {
    const imgs = [...document.querySelectorAll("#list img")].filter((img) => (img.currentSrc || img.src || img.dataset.src || "").includes("/img/stateflags/"));
    return imgs.length >= 51 && imgs.every((img) => img.naturalWidth > 0);
  }, null, { timeout: 20000 });

  const loaded = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll("#list img")].filter((img) => (img.currentSrc || img.src || "").includes("/img/stateflags/"));
    return {
      n: imgs.length,
      broken: imgs.filter((img) => !(img.naturalWidth > 0)).length,
      pending: [...document.querySelectorAll("#list img[data-src]")].filter((img) => (img.dataset.src || "").includes("/img/stateflags/")).length,
    };
  });
  assert.ok(flags.length >= 51, "expected 51 state flag requests, got " + flags.length);
  assert.ok(flags.every((f) => f.at >= outlinesAt), "a state flag request started before outlines paint");
  assert.equal(loaded.n >= 51, true, "state flags in the list " + JSON.stringify(loaded));
  assert.equal(loaded.broken, 0, "broken state flags " + JSON.stringify(loaded));
  assert.equal(loaded.pending, 0, "state flags still deferred " + JSON.stringify(loaded));
  assert.deepEqual(errors, [], "page errors " + JSON.stringify(errors));
  console.log("state flags after outlines: " + flags.length + " requests, " + loaded.n + " images, 0 before paint");
} finally {
  await browser.close();
  await server.close();
}
