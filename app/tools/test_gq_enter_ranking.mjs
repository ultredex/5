// dex349: #gq + Enter opens the prominent place and keeps count, geo bar, and map in sync.
// Paris stays France even when gx or municipality files arrive late. US, United States, and usa stay on the United States.
import assert from "node:assert/strict";
import { chromium } from "../node_modules/playwright/index.mjs";
import { startServer } from "./udx_page.mjs";

const CASES = [
  { q: "springfield", h1: /Springfield city/, count: /Greene County, MO/, crumbs: /Missouri|›MO›/, deny: /United Kingdom|parish/i },
  { q: "miami", h1: /Miami city/, count: /Miami-Dade County, FL/, crumbs: /Florida|›FL›/, deny: /Miami County/ },
  { q: "washington", count: /Washington/, crumbs: /Washington|›WA/, deny: /United Kingdom/ },
  { q: "paris", h1: /^Paris$/, count: /France/, crumbs: /France/, deny: /Texas|School District/i },
  { q: "10001", count: /New York/, crumbs: /New York|›NY/, hash: /"gs":"36"/ },
  { q: "90210", count: /California/, crumbs: /California|›CA/, hash: /"gs":"06"/ },
  { q: "60611", count: /Illinois/, crumbs: /Illinois|›IL/, hash: /"gs":"17"/ },
  { q: "02138", count: /Massachusetts/, crumbs: /Massachusetts|›MA/, hash: /"gs":"25"/ },
  { q: "texas", count: /Texas/, crumbs: /Texas|›TX/, deny: /Texas County/ },
  { q: "france", h1: /^France$/, count: /France/, crumbs: /France/, deny: /United States/ },
];

function hashState(hash) {
  const m = /#s=([A-Za-z0-9_-]+)/.exec(hash || "");
  if (!m) return {};
  const pad = m[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(Buffer.from(pad + "=".repeat((4 - pad.length % 4) % 4), "base64").toString());
}

async function run(browser, port, width, height, mobile) {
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
  for (const cse of CASES) {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
    const box = page.locator("#gq");
    await box.click();
    await box.fill(cse.q);
    await page.waitForFunction(() => document.querySelector("#geoMenu .mi, #geofsList .mi"), null, { timeout: 20000 });
    await page.waitForTimeout(2800);
    const top = await page.evaluate(() => {
      const el = document.querySelector("#geoMenu .mi, #geofsList .mi");
      return { k: el?.dataset.k || "", t: (el?.innerText || "").replace(/\s+/g, " ").trim() };
    });
    await box.press("Enter");
    await page.waitForFunction((keepUs) => {
      const count = document.getElementById("count")?.textContent || "";
      if (!count) return false;
      return keepUs ? /23,629 entries · United States/.test(count) && /country:us|United States/.test(location.hash + (document.querySelector("#profile h1")?.textContent || "")) : !/23,629 entries · United States/.test(count);
    }, !!cse.keepUs, { timeout: 15000 });
    await page.waitForTimeout(800);
    const view = await page.evaluate(() => ({
      ph: document.getElementById("gq").placeholder,
      crumbs: (document.getElementById("crumbs")?.innerText || "").replace(/\s+/g, " ").trim(),
      count: document.getElementById("count")?.textContent || "",
      h1: document.querySelector("#profile h1")?.textContent?.trim() || "",
      hash: location.hash,
      fit: window.__fit || null,
    }));
    const label = `${width} ${cse.q}`;
    if (cse.h1) assert.match(view.h1, cse.h1, label + " title " + JSON.stringify(view));
    assert.match(view.count, cse.count, label + " count " + JSON.stringify(view));
    assert.match(view.crumbs, cse.crumbs, label + " crumbs " + JSON.stringify(view));
    assert.match(view.ph + " " + view.crumbs + " " + view.count, cse.count, label + " geo bar " + JSON.stringify(view));
    if (cse.deny) assert.doesNotMatch(top.t + " " + view.h1 + " " + view.crumbs + " " + view.count, cse.deny, label + " " + JSON.stringify({ top, view }));
    if (cse.hash) assert.match(JSON.stringify(hashState(view.hash)), cse.hash, label + " hash " + view.hash);
    if (/France|Greene|Miami-Dade|Washington|Texas|California|New York|Illinois|Massachusetts/.test(view.count)) {
      assert.equal(/United States/.test(view.count) && /France|United Kingdom/.test(view.crumbs), false, label + " scope split " + JSON.stringify(view));
    }
    if (cse.q === "paris" || cse.q === "france") assert.ok(view.fit, label + " map did not fit " + JSON.stringify(view));
  }
  for (const q of ["US", "United States", "usa"]) {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
    const box = page.locator("#gq");
    await box.click();
    await box.fill(q);
    await page.waitForTimeout(700);
    await box.press("Enter");
    await page.waitForFunction(() => /country:us|United States/.test(location.hash + (document.querySelector("#profile h1")?.textContent || "")), null, { timeout: 15000 });
    await page.waitForTimeout(600);
    const view = await page.evaluate(() => ({
      ph: document.getElementById("gq").placeholder,
      cap: document.getElementById("geoCap")?.textContent || "",
      crumbs: (document.getElementById("crumbs")?.innerText || "").replace(/\s+/g, " ").trim(),
      count: document.getElementById("count")?.textContent || "",
      hash: location.hash,
      flag: document.querySelector("#crumbs img")?.getAttribute("src") || "",
    }));
    const state = hashState(view.hash);
    assert.equal(state.open, "country:us", width + " " + q + " " + JSON.stringify(view));
    assert.equal(view.count, "23,629 entries · United States", width + " " + q);
    assert.equal(view.ph, "United States", width + " " + q + " placeholder");
    assert.equal(view.cap, "United States", width + " " + q + " geo bar");
    assert.match(view.crumbs, /^(United States|US)$/, width + " " + q + " crumbs " + view.crumbs);
    assert.doesNotMatch(view.ph + view.cap + view.crumbs + view.flag, /Alabama/, width + " " + q);
  }
  assert.deepEqual(errors, [], width + " console/page errors");
  assert.deepEqual(bad, [], width + " HTTP errors");
  await context.close();
}

async function parisRace(browser, port, width, height, mobile, delay) {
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
  if (delay === "gx") {
    await page.route("**/gx/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1600));
      await route.continue();
    });
    await page.route("**/gcities.json", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1600));
      await route.continue();
    });
  } else if (delay === "muni") {
    await page.route("**/muni/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1600));
      await route.continue();
    });
  }
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
  const box = page.locator("#gq");
  await box.click();
  await box.pressSequentially("paris", { delay: 30 });
  await page.waitForTimeout(700);
  await box.press("Enter");
  await page.waitForFunction(() => /France/.test(document.getElementById("count")?.textContent || ""), null, { timeout: 15000 });
  const view = await page.evaluate(() => ({
    ph: document.getElementById("gq").placeholder,
    count: document.getElementById("count")?.textContent || "",
    hash: location.hash,
  }));
  const state = hashState(view.hash);
  assert.equal(state.gs, "world", delay + " " + JSON.stringify(view));
  assert.equal(state.open, "municipality:fr-75056", delay + " " + JSON.stringify(view));
  assert.equal(view.count, "246 entries · France", delay + " " + JSON.stringify(view));
  assert.equal(view.ph, "France", delay + " " + JSON.stringify(view));
  assert.deepEqual(errors, [], delay + " console/page errors");
  assert.deepEqual(bad, [], delay + " HTTP errors");
  await context.close();
}

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--disable-dev-shm-usage"],
});
try {
  await run(browser, server.port, 1280, 800, false);
  await run(browser, server.port, 390, 844, true);
  for (const delay of ["", "gx", "muni"]) {
    for (let trial = 0; trial < 3; trial++) {
      await parisRace(browser, server.port, 1280, 800, false, delay);
      await parisRace(browser, server.port, 390, 844, true, delay);
    }
  }
  console.log("dex349 #gq Enter ranking: paris race, US aliases, springfield, miami, washington, ZIPs, texas, france; desktop and mobile");
} finally {
  await browser.close();
  await server.close();
}
