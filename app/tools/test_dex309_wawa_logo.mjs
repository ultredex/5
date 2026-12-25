// dex350: Wawa uses the committed local logo in search rows, #th1, #th2,
// and the profile header. The logo is served locally.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const WAWA = "/img/logos/wawa-logo.6f7bd93d.svg";
const ID = "wikidata:Q5936320";
const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
assert.match(app, /Qo="dex350"/);
assert.match(app, /"wikidata:Q5936320":"\/img\/logos\/wawa-logo\.6f7bd93d\.svg"/);
assert.equal(readFileSync(join(here, "../public/img/logos/wawa-logo.6f7bd93d.svg")).length, 8119);

const server = await startServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const external = [];
page.on("request", (req) => {
  const url = req.url();
  if (url.startsWith(`http://127.0.0.1:${server.port}/`)) return;
  if (/wikimedia\.org|wawa\.com|wawa/i.test(url)) external.push(url);
});

function logoOf(sel) {
  const img = document.querySelector(sel);
  return img ? (img.getAttribute("src") || img.getAttribute("data-src") || "") : "";
}

try {
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
  await page.evaluate(() => {
    const q = document.getElementById("q");
    q.focus();
    q.value = "wawa";
    q.dispatchEvent(new InputEvent("input", { bubbles: true, data: "wawa", inputType: "insertText" }));
  });
  await page.waitForFunction((id) => {
    const li = document.querySelector(`#list li[data-id="${id}"]`);
    const img = li && li.querySelector("img");
    const src = img && (img.getAttribute("src") || img.getAttribute("data-src") || "");
    return src === "/img/logos/wawa-logo.6f7bd93d.svg";
  }, ID, { timeout: 15000 });
  const row = await page.evaluate((id) => {
    const li = document.querySelector(`#list li[data-id="${id}"]`);
    const img = li && li.querySelector("img");
    return {
      name: li ? ((li.querySelector(".nm") || {}).textContent || "") : "",
      src: img ? (img.getAttribute("src") || "") : "",
      data: img ? (img.getAttribute("data-src") || "") : "",
    };
  }, ID);
  assert.match(row.name, /Wawa/);
  assert.equal(row.src || row.data, WAWA);

  const res = await page.request.get(`http://127.0.0.1:${server.port}${WAWA}`);
  assert.equal(res.status(), 200);
  assert.match(res.headers()["content-type"] || "", /image\/svg\+xml/);

  const hash = "#s=" + Buffer.from(JSON.stringify({ open: ID })).toString("base64url");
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
      && src("#th1 img") === logo
      && src("#th2 img") === logo
      && src("#profile .th.org.logo img") === logo;
  }, WAWA, { timeout: 15000 });

  const slots = await page.evaluate(() => {
    const src = (sel) => {
      const img = document.querySelector(sel);
      return img ? (img.getAttribute("src") || img.getAttribute("data-src") || "") : "";
    };
    return { th1: src("#th1 img"), th2: src("#th2 img"), profile: src("#profile .th.org.logo img") };
  });
  assert.equal(slots.th1, WAWA);
  assert.equal(slots.th2, WAWA);
  assert.equal(slots.profile, WAWA);
  assert.deepEqual(external, [], "external Wawa requests: " + external.join(" "));
  console.log("dex350 Wawa logo: search row, #th1, #th2, and profile header use the local svg");
} finally {
  await browser.close();
  await server.close();
}
