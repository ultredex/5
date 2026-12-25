// Directory → Saved/News → Directory must keep the active geo filter,
// including France, Chicago, and the Institutions button.
// France returns to the France directory list, not the country profile
// and not the world country list.
import assert from "node:assert/strict";
import { chromium } from "../node_modules/playwright/index.mjs";
import { startServer } from "./udx_page.mjs";

function hashState(hash) {
  const m = /#s=([A-Za-z0-9_-]+)/.exec(hash || "");
  if (!m) return {};
  const pad = m[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(Buffer.from(pad + "=".repeat((4 - pad.length % 4) % 4), "base64").toString());
}

async function read(page) {
  const view = await page.evaluate(() => ({
    hash: location.hash,
    count: document.getElementById("count")?.textContent || "",
    crumbs: (document.getElementById("crumbs")?.innerText || "").replace(/\s+/g, " ").trim(),
    ph: document.getElementById("gq")?.placeholder || "",
    cap: document.getElementById("geoCap")?.textContent || "",
    h1: document.querySelector("#profile h1")?.textContent?.trim() || "",
    instOn: document.getElementById("bInst")?.classList.contains("on") === true,
    listHidden: document.getElementById("listView")?.hidden === true,
    savedHidden: document.getElementById("savedView")?.hidden !== false,
    dirOn: document.getElementById("navDir")?.classList.contains("on") === true,
    profOn: document.getElementById("navProf")?.classList.contains("on") === true,
    first: [...document.querySelectorAll("#list li[data-id]")].slice(0, 8).map((li) => li.dataset.id || ""),
    names: [...document.querySelectorAll("#list li[data-id]")].slice(0, 8).map((li) => (li.innerText || "").replace(/\s+/g, " ").trim()),
  }));
  view.state = hashState(view.hash);
  return view;
}

async function chooseInstitutions(page) {
  await page.locator("#bInst").click();
  await page.locator('#catMenu button.mi[data-a="fam:institution"]').click();
  await page.waitForFunction(() => /Institutions/.test(document.getElementById("instSum")?.textContent || "") && /entries/.test(document.getElementById("count")?.textContent || ""), null, { timeout: 15000 });
  await page.locator("#bGlobe").click();
  await page.waitForTimeout(250);
}

async function geoEnter(page, q) {
  const box = page.locator("#gq");
  await box.click();
  await box.fill(q);
  await page.waitForFunction(() => document.querySelector("#geoMenu .mi, #geofsList .mi"), null, { timeout: 20000 });
  await page.waitForTimeout(1600);
  await box.press("Enter");
  await page.waitForFunction((q) => {
    const count = document.getElementById("count")?.textContent || "";
    return count && !/United States$/.test(count);
  }, q, { timeout: 15000 });
  await page.waitForTimeout(600);
}

async function roundTrip(page, tab) {
  await page.locator(tab).click();
  await page.waitForTimeout(300);
  if (tab === "#navSaved") {
    const saved = await read(page);
    assert.equal(saved.savedHidden, false, "Saved tab did not open");
  }
  await page.locator("#navDir").click();
  await page.waitForTimeout(700);
  return read(page);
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

  async function fresh() {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });
  }

  await fresh();
  await chooseInstitutions(page);
  await geoEnter(page, "chicago");
  const combinedBefore = await read(page);
  assert.equal(combinedBefore.state.gs, "17", width + " combined hash " + JSON.stringify(combinedBefore));
  assert.equal(combinedBefore.state.dex, "institution");
  assert.match(combinedBefore.count, /Illinois/);
  const combined = await roundTrip(page, "#navSaved");
  assert.equal(combined.state.dex, "institution", width + " institution dropped " + JSON.stringify(combined));
  assert.equal(combined.state.gs, "17", width + " combined geo dropped " + JSON.stringify(combined));
  assert.match(combined.count, /144 entries · Illinois/, width + " combined count " + combined.count);
  assert.match(combined.crumbs + " " + combined.ph, /Illinois/, width + " combined geo bar " + JSON.stringify(combined));
  assert.equal(combined.savedHidden, true, width + " saved stayed open " + JSON.stringify(combined));
  assert.match(combined.h1, /Chicago/, width + " combined chicago profile " + JSON.stringify(combined));

  const news = await roundTrip(page, "#navNews");
  assert.equal(news.state.gs, "17", width + " news geo dropped " + JSON.stringify(news));
  assert.equal(news.state.dex, "institution");
  assert.match(news.count, /Illinois/);

  await fresh();
  await geoEnter(page, "chicago");
  const plainBefore = await read(page);
  assert.equal(plainBefore.state.gs, "17", width + " plain chicago hash " + JSON.stringify(plainBefore));
  const plain = await roundTrip(page, "#navSaved");
  assert.equal(plain.state.gs, "17", width + " plain chicago geo dropped " + JSON.stringify(plain));
  assert.equal(plain.state.open, "muni:place:1714000", width + " chicago open dropped " + JSON.stringify(plain));
  assert.equal(plain.state.dex || "", "");
  assert.match(plain.count, /Illinois/, width + " plain chicago count " + plain.count);
  assert.match(plain.crumbs + " " + plain.ph, /Illinois/, width + " plain chicago geo bar " + JSON.stringify(plain));
  assert.match(plain.h1, /Chicago/, width + " chicago profile " + JSON.stringify(plain));

  await fresh();
  await geoEnter(page, "texas");
  const texasBefore = await read(page);
  assert.equal(texasBefore.state.gs, "48", width + " texas hash " + JSON.stringify(texasBefore));
  const texas = await roundTrip(page, "#navSaved");
  assert.equal(texas.state.gs, "48", width + " texas geo dropped " + JSON.stringify(texas));
  assert.match(texas.count, /Texas/, width + " texas count " + texas.count);

  function assertFranceList(view, label) {
    assert.equal(view.state.gs, "fr", width + " " + label + " hash " + JSON.stringify(view));
    assert.equal(view.state.open || "", "", width + " " + label + " profile stayed open " + JSON.stringify(view));
    assert.match(view.count, /France/, width + " " + label + " count " + view.count);
    assert.equal(/246 entries/.test(view.count), false, width + " " + label + " kept the world country count " + view.count);
    assert.equal(/United States$/.test(view.count), false, width + " " + label + " fell back to US " + view.count);
    assert.match(view.cap + " " + view.ph + " " + view.crumbs, /France/, width + " " + label + " geo bar " + JSON.stringify(view));
    assert.equal(view.cap, "France", width + " " + label + " bar " + view.cap);
    assert.equal(view.listHidden, false, width + " " + label + " hid the directory list " + JSON.stringify(view));
    assert.equal(view.dirOn, true, width + " " + label + " directory tab " + JSON.stringify(view));
    assert.equal(view.profOn, false, width + " " + label + " profile tab stayed active " + JSON.stringify(view));
    assert.equal(view.first.includes("country:af") || view.names.some((n) => /^Afghanistan/.test(n)), false, width + " " + label + " showed the world country list " + JSON.stringify(view));
    assert.ok(view.first.includes("country:fr") || view.names.some((n) => /France|Sanofi|Auchan/.test(n)), width + " " + label + " missing France entries " + JSON.stringify(view));
  }

  await fresh();
  await geoEnter(page, "france");
  const franceBefore = await read(page);
  assert.match(franceBefore.count, /France/);
  assert.equal(franceBefore.state.open, "country:fr", width + " france open " + JSON.stringify(franceBefore));
  const france = await roundTrip(page, "#navSaved");
  assertFranceList(france, "france saved");
  const franceNews = await roundTrip(page, "#navNews");
  assertFranceList(franceNews, "france news");

  await fresh();
  await geoEnter(page, "france");
  await page.locator("#navDir").click();
  await page.waitForTimeout(700);
  assertFranceList(await read(page), "france navDir");

  await fresh();
  await geoEnter(page, "france");
  await page.locator("#back").click();
  await page.waitForTimeout(700);
  assertFranceList(await read(page), "france back");

  await fresh();
  await geoEnter(page, "chicago");
  const instBox = await page.locator("#bInst").boundingBox();
  assert.ok(instBox, width + " institutions button missing");
  if (mobile) await page.touchscreen.tap(instBox.x + instBox.width / 2, instBox.y + instBox.height / 2);
  else await page.mouse.click(instBox.x + instBox.width / 2, instBox.y + instBox.height / 2);
  await page.waitForFunction(() => document.getElementById("bInst")?.classList.contains("on") && /Illinois/.test(document.getElementById("count")?.textContent || ""), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const inst = await read(page);
  assert.equal(page.url().startsWith("about:"), false, width + " institutions left the app " + page.url());
  assert.match(page.url(), /^http:\/\/127\.0\.0\.1:/, width + " institutions url " + page.url());
  assert.equal(inst.instOn, true, width + " institutions stayed off " + JSON.stringify(inst));
  assert.equal(inst.state.gs, "17", width + " institutions reset geo " + JSON.stringify(inst));
  assert.match(inst.count, /Illinois/, width + " institutions count " + inst.count);
  assert.equal(/United States$/.test(inst.count), false, width + " institutions fell back to US " + inst.count);
  assert.match(inst.cap + " " + inst.ph, /Illinois/, width + " institutions geo bar " + JSON.stringify(inst));
  const instSaved = await roundTrip(page, "#navSaved");
  assert.equal(instSaved.instOn, true, width + " saved dropped institutions " + JSON.stringify(instSaved));
  assert.equal(instSaved.state.gs, "17", width + " saved institutions geo " + JSON.stringify(instSaved));
  assert.match(instSaved.count, /Illinois/, width + " saved institutions count " + instSaved.count);
  assert.equal(/United States$/.test(instSaved.count), false, width + " saved institutions US " + instSaved.count);
  const instNews = await roundTrip(page, "#navNews");
  assert.equal(instNews.instOn, true, width + " news dropped institutions " + JSON.stringify(instNews));
  assert.equal(instNews.state.gs, "17", width + " news institutions geo " + JSON.stringify(instNews));
  assert.match(instNews.count, /Illinois/, width + " news institutions count " + instNews.count);
  assert.equal(page.url().startsWith("about:"), false, width + " news round trip left the app " + page.url());

  assert.deepEqual(errors, [], width + " console/page errors");
  assert.deepEqual(bad, [], width + " HTTP errors");
  await context.close();
}

// The siren is a stage-only file. Serve a stand-in so the page does not 404.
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
  await run(browser, server.port, 1440, 900, false);
  await run(browser, server.port, 390, 844, true);
  console.log("dex362 saved tab preserves geo: France list, Chicago, Illinois, Texas, institutions; desktop and mobile");
} finally {
  await browser.close();
  await server.close();
}
