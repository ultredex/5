// dex362: a selected institution's location list follows ZIP, municipality,
// and school-district geo picks. County filtering stays on the county pack.
import assert from "node:assert/strict";
import { chromium } from "../node_modules/playwright/index.mjs";
import { startServer } from "./udx_page.mjs";

function hash(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
}

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
});

async function snap() {
  return page.evaluate(() => ({
    cap: document.getElementById("geoCap")?.textContent || "",
    ph: document.getElementById("gq")?.placeholder || "",
    subN: document.getElementById("subN")?.textContent || "",
    locFoot: document.getElementById("locFoot")?.textContent || "",
    locN: document.querySelectorAll("#locList .lrow").length,
    locs: [...document.querySelectorAll("#locList .lrow")].map((el) => (el.innerText || "").replace(/\s+/g, " ").trim()),
    inst: (document.querySelector("#instSum .lbl") || {}).textContent || "",
  }));
}

async function pick(q, pred) {
  const width = await page.evaluate(() => document.getElementById("gq").getBoundingClientRect().width);
  if (width < 10) {
    await page.evaluate(() => document.getElementById("bInst")?.click());
    await page.waitForTimeout(250);
  }
  await page.locator("#gq").click();
  await page.evaluate((query) => {
    const gq = document.getElementById("gq");
    gq.focus();
    gq.value = query;
    gq.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: query }));
  }, q);
  await page.waitForFunction(() => document.querySelector("#geoMenu .mi, #geofsList .mi"), null, { timeout: 25000 });
  await page.waitForTimeout(1600);
  const rows = await page.evaluate(() => [...document.querySelectorAll("#geoMenu .mi, #geofsList .mi")].map((el) => ({
    k: el.dataset.k || "",
    t: (el.innerText || "").replace(/\s+/g, " ").trim(),
  })));
  const hit = rows.find(pred);
  assert.ok(hit, q + " missing geo row " + JSON.stringify(rows.slice(0, 8)));
  await page.evaluate((k) => {
    [...document.querySelectorAll("#geoMenu .mi, #geofsList .mi")].find((n) => n.dataset.k === k)?.click();
  }, hit.k);
  await page.waitForTimeout(2800);
}

async function instList(id) {
  await page.evaluate((dex) => { window.__udxSetParent(dex); }, id);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    if (!document.body.classList.contains("listv")) document.getElementById("bGlobe")?.click();
  });
  await page.waitForTimeout(1800);
}

async function fresh() {
  await page.goto(`http://127.0.0.1:${server.port}/?v=${Date.now()}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body?.dataset.full === "1", null, { timeout: 40000 });
}

try {
  await page.goto(`http://127.0.0.1:${server.port}/#s=${hash({ dex: "wikidata:Q1053170", gs: "42", gc: "42091" })}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body?.dataset.full === "1", null, { timeout: 40000 });
  await page.waitForFunction(() => /5 in Montgomery/.test(document.getElementById("subN")?.textContent || ""), null, { timeout: 20000 });
  const county = await snap();
  assert.equal(county.locN, 5, "county locations " + JSON.stringify(county));
  assert.match(county.cap + " " + county.ph, /Montgomery/, "county label " + JSON.stringify(county));

  await fresh();
  await pick("19103", (r) => String(r.k).startsWith("postal:"));
  await instList("wikidata:Q37158");
  await page.waitForFunction(() => document.getElementById("gq")?.placeholder === "19103", null, { timeout: 15000 });
  const zip = await snap();
  assert.equal(zip.ph, "19103", "zip label " + JSON.stringify(zip));
  assert.match(zip.subN, /in 19103/, "zip count " + JSON.stringify(zip));
  assert.ok(zip.locN > 0 && zip.locN < 15, "zip narrowed " + JSON.stringify(zip));
  assert.equal(zip.locs.every((t) => /Philadelphia, PA/.test(t)), true, "zip rows " + JSON.stringify(zip.locs));

  await fresh();
  await pick("19103", (r) => String(r.k).startsWith("postal:"));
  await instList("wikidata:Q1053170");
  await page.waitForFunction(() => /in 19103/.test(document.getElementById("subN")?.textContent || ""), null, { timeout: 15000 });
  const zipEmpty = await snap();
  assert.equal(zipEmpty.ph, "19103");
  assert.match(zipEmpty.subN, /^0 in 19103/);
  assert.match(zipEmpty.locFoot, /No Courtyard by Marriott locations in 19103/);
  assert.doesNotMatch(zipEmpty.locFoot, /Pennsylvania/);
  assert.equal(zipEmpty.locN, 0);

  await fresh();
  await instList("wikidata:Q37158");
  await pick("Norristown", (r) => r.k === "x:muni:place:4254656");
  await page.evaluate(() => {
    if (!document.body.classList.contains("listv")) document.getElementById("bGlobe")?.click();
  });
  await page.waitForFunction(() => /Norristown/.test(document.getElementById("gq")?.placeholder || ""), null, { timeout: 15000 });
  const muni = await snap();
  assert.match(muni.ph, /Norristown/, "muni label " + JSON.stringify(muni));
  assert.match(muni.subN, /Norristown/, "muni count " + JSON.stringify(muni));
  assert.equal(/462 in PA/.test(muni.subN), false, "muni fell back to Pennsylvania " + JSON.stringify(muni));

  await fresh();
  await pick("Norristown Area School District", (r) => String(r.k).startsWith("school:"));
  await instList("wikidata:Q37158");
  await page.waitForFunction(() => /Norristown Area School District/.test(document.getElementById("subN")?.textContent || ""), null, { timeout: 20000 });
  const school = await snap();
  assert.equal(school.ph, "Norristown Area School District");
  assert.match(school.subN, /1 in Norristown Area School District/);
  assert.equal(school.locN, 1);
  assert.match(school.locs[0], /East Norriton, PA/);

  console.log("geo inst area: county 5, zip 19103, Norristown borough, Norristown Area School District");
} finally {
  await browser.close();
  await server.close();
}
