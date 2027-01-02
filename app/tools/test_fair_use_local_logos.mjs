// The 14 committed fair-use brand logos whose snapshot thumbs are still null
// resolve through _udxLocalLogo to the local /img/logos file. InterContinental
// is not in the search index, and Starbucks, McDonald's, and Wawa stay as they are.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
assert.match(app, /Qo="dex362"/);

const BRANDS = [
  ["wikidata:Q113152195", "/img/logos/quality-inn-logo.b1dc573c.svg", "Quality Inn"],
  ["wikidata:Q2504643", "/img/logos/doubletree-logo.27948a85.webp", "DoubleTree by Hilton"],
  ["wikidata:Q5333330", "/img/logos/econo-lodge-logo.c242b23c.svg", "Econo Lodge"],
  ["wikidata:Q5032010", "/img/logos/candlewood-suites-logo.fefd99cc.svg", "Candlewood Suites"],
  ["wikidata:Q69588194", "/img/logos/sleep-inn-logo.e41f6d71.svg", "Sleep Inn"],
  ["wikidata:Q136125302", "/img/logos/garner-hotels-logo.7f9e8a9e.webp", "Garner Hotels"],
  ["wikidata:Q16981107", "/img/logos/food-city-logo.76dc0696.svg", "Food City"],
  ["wikidata:Q1067636", "/img/logos/jw-marriott-logo.78c63e98.svg", "JW Marriott Hotels"],
  ["wikidata:Q782200", "/img/logos/ritz-carlton-logo.52a90a0d.svg", "Ritz-Carlton"],
  ["wikidata:Q113152349", "/img/logos/comfort-inn-logo.abb79a26.svg", "Comfort Inn"],
  ["wikidata:Q55525150", "/img/logos/comfort-suites-logo.bb2369a1.svg", "Comfort Suites"],
  ["wikidata:Q113152464", "/img/logos/ascend-logo.d829e771.svg", "Ascend Hotel Collection"],
  ["wikidata:Q113152432", "/img/logos/mainstay-suites-logo.b6c89e06.svg", "MainStay Suites"],
  ["wikidata:Q113152401", "/img/logos/suburban-studios-logo.e4ae29ff.svg", "Suburban Studios"],
];

const local = app.match(/function _udxLocalLogo\(t\)\{let e=(\{.*?\});/);
assert.ok(local, "local logo map missing");
const map = JSON.parse(local[1]);
assert.equal(Object.keys(map).length, 46, "local logo map size");
assert.equal(map["wikidata:Q153417"], "/img/logos/kroger-logo.4ccd9067.png");
assert.equal(map["wikidata:Q16846423"], "/img/logos/kroger-wireless-logo.b0b2895d.png");
assert.equal(map["wikidata:Q7240"], "/img/logos/lockheed-martin-logo.7103bb3a.svg");
assert.equal(map["county:24043"], "/img/logos/washington-county-md-seal.f3c8d634.png");
assert.equal(map["county:51013"], "/img/logos/arlington-county-va-logo.027f3897.png");
assert.equal(map["county:51127"], "/img/logos/new-kent-county-va-seal.b4f799c2.jpg");
assert.equal(map["county:53053"], "/img/logos/pierce-county-wa-seal.650ff4a5.png");
assert.equal(map["county:72054"], "/img/logos/florida-municipio-pr-seal.f4d534af.svg");
assert.equal(map["wikidata:Q37158"], "/img/logos/starbucks-siren.svg");
assert.equal(map["wikidata:Q38076"], "/img/logos/mcdonalds-golden-arches.svg");
assert.equal(map["wikidata:Q5936320"], "/img/logos/wawa-logo.6f7bd93d.svg");
assert.equal(map["wikidata:Q1825730"], undefined, "InterContinental is not in the index");

for (const [id, logo] of BRANDS) {
  assert.equal(map[id], logo, id);
  assert.equal(app.includes(`"${id}":"${logo}"`), true, id + " mapping");
  const file = join(pub, logo.slice(1));
  assert.equal(existsSync(file), true, logo + " missing");
  assert.ok(readFileSync(file).length > 0, logo + " empty");
}

const SPOTS = BRANDS.filter(([id]) => ["wikidata:Q2504643", "wikidata:Q782200", "wikidata:Q16981107", "wikidata:Q113152195"].includes(id));

const server = await startServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const external = [];
page.on("request", (req) => {
  const url = req.url();
  if (url.startsWith(`http://127.0.0.1:${server.port}/`)) return;
  if (/\.(svg|webp|png|jpg)(\?|$)/i.test(url) || /wikimedia\.org|wikipedia\.org|hilton\.com|choicehotels\.com|marriott\.com/i.test(url)) external.push(url);
});

try {
  for (const [, logo] of BRANDS) {
    const res = await page.request.get(`http://127.0.0.1:${server.port}${logo}`);
    assert.equal(res.status(), 200, logo);
    const type = res.headers()["content-type"] || "";
    if (logo.endsWith(".svg")) assert.match(type, /image\/svg\+xml/, logo + " " + type);
    else assert.match(type, /image\/webp/, logo + " " + type);
  }

  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
  await page.waitForTimeout(300);
  external.length = 0;

  for (const [id, logo, name] of SPOTS) {
    await page.evaluate((name) => {
      const q = document.getElementById("q");
      q.focus();
      q.value = name;
      q.dispatchEvent(new InputEvent("input", { bubbles: true, data: name, inputType: "insertText" }));
    }, name);
    await page.waitForFunction(({ id, logo }) => {
      const li = document.querySelector(`#list li[data-id="${id}"]`);
      const img = li && li.querySelector("img");
      const src = img && (img.getAttribute("src") || img.getAttribute("data-src") || "");
      return src === logo;
    }, { id, logo }, { timeout: 15000 });

    const hash = "#s=" + Buffer.from(JSON.stringify({ open: id })).toString("base64url");
    await page.evaluate((hash) => {
      history.pushState(null, "", hash);
      dispatchEvent(new PopStateEvent("popstate"));
    }, hash);
    await page.waitForFunction((logo) => {
      const src = (sel) => {
        const img = document.querySelector(sel);
        return img ? (img.getAttribute("src") || img.getAttribute("data-src") || "") : "";
      };
      const profile = document.getElementById("profile");
      return profile && profile.hidden === false
        && !!document.querySelector("#th1 svg.udx-grid")
        && src("#profile .th.org.logo img") === logo;
    }, logo, { timeout: 15000 });

    const selHash = "#s=" + Buffer.from(JSON.stringify({ dex: id, q: name })).toString("base64url");
    await page.evaluate((selHash) => {
      history.pushState(null, "", selHash);
      dispatchEvent(new PopStateEvent("popstate"));
    }, selHash);
    await page.waitForFunction((logo) => {
      const img = document.querySelector("#th2 img");
      const src = img ? (img.getAttribute("src") || img.getAttribute("data-src") || "") : "";
      return !!document.querySelector("#th1 svg.udx-grid") && src === logo;
    }, logo, { timeout: 15000 });
    await page.evaluate(() => {
      history.pushState(null, "", "#s=" + btoa(JSON.stringify({ q: "DoubleTree" })));
      dispatchEvent(new PopStateEvent("popstate"));
    });
  }

  assert.deepEqual(external, [], "external logo requests: " + external.join(" "));
  console.log("fair-use local logos: " + BRANDS.length + " mappings, spot-checked " + SPOTS.map((row) => row[2]).join(", "));
} finally {
  await browser.close();
  await server.close();
}
