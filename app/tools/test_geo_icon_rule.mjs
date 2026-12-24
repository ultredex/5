// dex326: bottom Geo surfaces use solid black silhouettes, a yellow star for a
// county or city, and a globe when no outline exists. Institution surfaces keep
// government flags and company logos.
import assert from "node:assert/strict";
import { chromium } from "../node_modules/playwright/index.mjs";
import { startServer } from "./udx_page.mjs";

const FLAG = /stateflags|\/img\/flags\/|flagcdn|data:image\/png|[\u{1F1E6}-\u{1F1FF}]/u;

function scan(html) {
  return {
    html: html || "",
    flag: FLAG.test(html || ""),
    image: /<image[\s>]/.test(html || ""),
    img: /<img[\s>]/.test(html || ""),
    fill: /fill="#111"/.test(html || ""),
    star: /polygon[^>]*fill="#facc15"/.test(html || ""),
    globe: /<circle[\s>]/.test(html || ""),
  };
}

async function geoEnter(page, q) {
  const box = page.locator("#gq");
  await box.click();
  await box.fill(q);
  await page.waitForFunction(() => document.querySelector("#geoMenu .mi, #geofsList .mi"), null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  await box.press("Enter");
  await page.waitForTimeout(1000);
}

async function surfaces(page) {
  return page.evaluate(() => ({
    th3: document.getElementById("th3")?.innerHTML || "",
    crumbs: document.getElementById("crumbs")?.innerHTML || "",
    th2: document.getElementById("th2")?.innerHTML || "",
    ph: document.getElementById("gq")?.placeholder || "",
  }));
}

async function menu(page, q) {
  const box = page.locator("#gq");
  await box.click();
  await box.fill(q);
  await page.waitForFunction(() => document.querySelector("#geoMenu .mi, #geofsList .mi"), null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  return page.evaluate(() => [...document.querySelectorAll("#geoMenu .mi, #geofsList .mi")].slice(0, 8).map((li) => ({
    k: li.dataset.k || "",
    t: (li.innerText || "").replace(/\s+/g, " ").trim(),
    html: li.querySelector(".oic")?.innerHTML || "",
  })));
}

function assertGeo(label, html, want) {
  const got = scan(html);
  assert.equal(got.flag || got.img || got.image, false, label + " flag " + got.html.slice(0, 180));
  if (want === "silhouette") {
    assert.equal(got.fill, true, label + " silhouette " + got.html.slice(0, 180));
    assert.equal(got.star, false, label + " unexpected star");
    assert.equal(got.globe, false, label + " unexpected globe");
  } else if (want === "star") {
    assert.equal(got.fill, true, label + " state silhouette " + got.html.slice(0, 180));
    assert.equal(got.star, true, label + " yellow star " + got.html.slice(0, 180));
  } else if (want === "globe") {
    assert.equal(got.globe, true, label + " globe " + got.html.slice(0, 180));
  }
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
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (err) => errors.push(String(err)));

  async function fresh() {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });
    await page.waitForFunction(() => document.querySelector("#th3 path"), null, { timeout: 20000 });
  }

  await fresh();
  let view = await surfaces(page);
  assert.equal(view.ph, "United States");
  assertGeo(width + " boot geo", view.th3, "silhouette");
  assertGeo(width + " boot crumbs", view.crumbs, "silhouette");

  await fresh();
  const ilMenu = await menu(page, "Illinois");
  assert.ok(ilMenu.some((row) => row.k === "17"), width + " Illinois row " + JSON.stringify(ilMenu));
  for (const row of ilMenu) {
    if (/^org:|^school:/.test(row.k)) continue;
    assert.equal(scan(row.html).flag || scan(row.html).img || scan(row.html).image, false, width + " Illinois menu " + JSON.stringify(row));
  }
  assertGeo(width + " Illinois menu state", ilMenu.find((row) => row.k === "17").html, "silhouette");
  await page.locator("#gq").press("Enter");
  await page.waitForTimeout(900);
  view = await surfaces(page);
  assert.match(view.ph, /Illinois/);
  assertGeo(width + " Illinois geo", view.th3, "silhouette");
  assertGeo(width + " Illinois crumbs", view.crumbs, "silhouette");

  await fresh();
  const chiMenu = await menu(page, "Chicago");
  const chicago = chiMenu.find((row) => /1714000/.test(row.k));
  assert.ok(chicago, width + " Chicago row " + JSON.stringify(chiMenu));
  assertGeo(width + " Chicago menu", chicago.html, "star");
  for (const row of chiMenu) {
    if (/^org:|^school:/.test(row.k)) continue;
    assert.equal(scan(row.html).flag || scan(row.html).img || scan(row.html).image, false, width + " Chicago menu " + JSON.stringify(row));
  }
  await page.locator("#gq").press("Enter");
  await page.waitForTimeout(900);
  view = await surfaces(page);
  assertGeo(width + " Chicago geo", view.th3, "star");
  assertGeo(width + " Chicago crumbs", view.crumbs, "star");

  await fresh();
  await page.evaluate(() => window.__udxEt("17031"));
  await page.waitForTimeout(900);
  view = await surfaces(page);
  assertGeo(width + " Cook County geo", view.th3, "star");
  assertGeo(width + " Cook County crumbs", view.crumbs, "star");

  await fresh();
  const frMenu = await menu(page, "France");
  const france = frMenu.find((row) => row.k === "x:country:fr");
  assert.ok(france, width + " France row " + JSON.stringify(frMenu));
  assertGeo(width + " France menu", france.html, "globe");
  for (const row of frMenu) {
    if (/^org:|^school:/.test(row.k)) continue;
    assert.equal(scan(row.html).flag || scan(row.html).img || scan(row.html).image, false, width + " France menu " + JSON.stringify(row));
  }
  await page.locator("#gq").press("Enter");
  await page.waitForTimeout(900);
  view = await surfaces(page);
  assert.match(view.ph, /France/);
  assertGeo(width + " France geo", view.th3, "globe");
  assertGeo(width + " France crumbs", view.crumbs, "globe");

  await fresh();
  await page.evaluate(() => window.__udxEt("world"));
  await page.waitForTimeout(700);
  view = await surfaces(page);
  assertGeo(width + " World geo", view.th3, "globe");

  await fresh();
  await page.evaluate(() => window.__udxRe("state:17"));
  await page.waitForTimeout(500);
  view = await surfaces(page);
  assert.match(view.th2, /stateflags\/Illinois\.png/, width + " Illinois institution flag " + view.th2.slice(0, 180));
  await page.evaluate(() => window.__udxRe("country:us"));
  await page.waitForTimeout(500);
  view = await surfaces(page);
  assert.match(view.th2, /<img[\s>]/, width + " United States institution flag " + view.th2.slice(0, 180));
  assert.equal(scan(view.th3).flag || scan(view.th3).img, false, width + " United States geo stayed a silhouette");
  await page.evaluate(() => window.__udxRe("wikidata:Q38076"));
  await page.waitForTimeout(700);
  view = await surfaces(page);
  assert.match(view.th2, /mcdonalds-golden-arches/, width + " McDonald's logo " + view.th2.slice(0, 180));
  await page.evaluate(() => window.__udxRe("wikidata:Q5936320"));
  await page.waitForTimeout(700);
  view = await surfaces(page);
  assert.match(view.th2, /wawa-logo/, width + " Wawa logo " + view.th2.slice(0, 180));

  await fresh();
  await page.locator("#bSearch").click();
  await page.locator("#q").fill("France");
  await page.waitForTimeout(1200);
  const dir = await page.evaluate(() => [...document.querySelectorAll("#list li")].slice(0, 12).map((li) => ({
    t: (li.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40),
    html: li.innerHTML || "",
  })));
  assert.ok(dir.some((row) => /\/img\/flags\/|<image[\s>]/.test(row.html)), width + " directory government flag " + JSON.stringify(dir));

  assert.deepEqual(errors, [], width + " console/page errors");
  await context.close();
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
  await run(browser, server.port, 1440, 900, false);
  await run(browser, server.port, 390, 844, true);
  console.log("dex326 geo icon rule: black silhouettes, city stars, globes, institution flags and logos; desktop and mobile");
} finally {
  await browser.close();
  await server.close();
}
