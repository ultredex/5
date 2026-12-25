// After a company is selected, #dexLyrBtn must sit inside the viewport
// and accept a real click that switches Bubbles and Heat.
import assert from "node:assert/strict";
import { chromium } from "../node_modules/playwright/index.mjs";
import { startServer } from "./udx_page.mjs";

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

async function layout(page) {
  return page.evaluate(() => {
    const btn = document.getElementById("dexLyrBtn");
    const r = btn.getBoundingClientRect();
    const box = { x: r.x, y: r.y, w: r.width, h: r.height };
    const others = [];
    const ids = ["bSearch", "bGlobe", "bInst", "bLyr", "dexHeatLeg", "barSearch", "barGeo", "barBottom", "navTabs", "rail", "rail2"];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (!el || el.hidden) continue;
      const cs = getComputedStyle(el);
      const b = el.getBoundingClientRect();
      if (cs.display === "none" || cs.visibility === "hidden" || b.width < 1 || b.height < 1) continue;
      others.push({ id, x: b.x, y: b.y, w: b.width, h: b.height });
    }
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return {
      box,
      layer: document.body.dataset.dexLayer || "",
      hit: hit ? (hit.id || hit.closest("#dexLyrBtn")?.id || hit.tagName) : "",
      others,
      vw: innerWidth,
      vh: innerHeight,
    };
  });
}

async function pickMcDonalds(page) {
  await page.locator("#bSearch").click();
  const box = page.locator("#q");
  await box.click();
  await box.fill("mcdonald's");
  await page.waitForFunction(() => document.querySelector('#list li[data-id="wikidata:Q38076"]'), null, { timeout: 15000 });
  await page.locator('#list li[data-id="wikidata:Q38076"]').click();
  await page.waitForFunction(() => ((document.getElementById("instSum") || {}).textContent || "").includes("McDonald"), null, { timeout: 15000 });
  await page.locator("#bGlobe").click();
  await page.waitForFunction(() => {
    const btn = document.getElementById("dexLyrBtn");
    if (!btn) return false;
    const r = btn.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(btn).visibility !== "hidden";
  }, null, { timeout: 10000 });
  await page.waitForTimeout(300);
}

async function choose(page, layer) {
  const open = await page.evaluate(() => document.getElementById("dexLyr")?.classList.contains("open"));
  if (!open) await page.locator("#dexLyrBtn").click();
  await page.locator(`#dexLyr .opt[data-ly="${layer}"]`).click();
  await page.waitForFunction((layer) => document.body.dataset.dexLayer === layer, layer, { timeout: 10000 });
}

async function run(browser, port, width, height) {
  const mobile = width < 700;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  const page = await context.newPage();
  const errors = [];
  const bad = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("response", (res) => { if (res.status() >= 400) bad.push(res.status() + " " + res.url()); });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });
  await pickMcDonalds(page);

  const before = await layout(page);
  const label = width + "x" + height;
  assert.equal(before.box.w > 0 && before.box.h > 0, true, label + " empty box " + JSON.stringify(before.box));
  assert.equal(before.box.x >= 0, true, label + " x " + JSON.stringify(before.box));
  assert.equal(before.box.y >= 0, true, label + " y " + JSON.stringify(before.box));
  assert.equal(before.box.x + before.box.w <= before.vw, true, label + " right " + JSON.stringify(before));
  assert.equal(before.box.y + before.box.h <= before.vh, true, label + " bottom " + JSON.stringify(before));
  assert.equal(before.hit, "dexLyrBtn", label + " hit " + before.hit);
  for (const other of before.others) {
    assert.equal(overlaps(before.box, other), false, label + " overlaps " + other.id + " " + JSON.stringify({ btn: before.box, other }));
  }

  await choose(page, "heat");
  const heat = await layout(page);
  assert.equal(heat.layer, "heat", label + " heat " + heat.layer);
  await choose(page, "bubbles");
  const bubbles = await layout(page);
  assert.equal(bubbles.layer, "bubbles", label + " bubbles " + bubbles.layer);
  assert.equal(bubbles.box.y >= 0 && bubbles.box.y + bubbles.box.h <= bubbles.vh, true, label + " after toggle " + JSON.stringify(bubbles.box));

  assert.deepEqual(errors, [], label + " console/page errors");
  assert.deepEqual(bad, [], label + " HTTP errors");
  await context.close();
  return { x: Math.round(before.box.x), y: Math.round(before.box.y), w: Math.round(before.box.w), h: Math.round(before.box.h) };
}

const server = await startServer({
  overlays: {
    "/img/logos/starbucks-siren.svg": Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>'),
  },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--disable-dev-shm-usage"],
});
try {
  const a = await run(browser, server.port, 1280, 800);
  const b = await run(browser, server.port, 1440, 900);
  const c = await run(browser, server.port, 390, 844);
  console.log("dex350 layer button viewport: 1280 " + JSON.stringify(a) + "; 1440 " + JSON.stringify(b) + "; 390 " + JSON.stringify(c));
} finally {
  await browser.close();
  await server.close();
}
