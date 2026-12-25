// dex350: Congress portraits never request unitedstates.github.io.
// A delayed cand-photos.json covers the in-flight race on a fresh search.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex350"/);
assert.match(html, /<!-- dex350 -->/);
assert.match(app, /unitedstates\.github\.io\/images\/congress\//);

const QUERIES = [
  { q: "nancy pelosi", name: /pelosi/i },
  { q: "chuck schumer", name: /schumer/i },
  { q: "bernie sanders", name: /sanders/i },
];

const server = await startServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const github = [];
const photos = [];
const errors = [];
page.on("request", (req) => {
  const url = req.url();
  if (url.includes("unitedstates.github.io")) github.push(url);
  if (url.includes("/img/cand/") && url.endsWith(".jpg")) photos.push(url);
});
page.on("pageerror", (err) => errors.push(String(err)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
await page.route("**/cand-photos.json", async (route) => {
  await new Promise((resolve) => setTimeout(resolve, 150));
  await route.continue();
});

try {
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 25000 });
  await page.locator("#bSearch").click();
  await page.locator("#q").click();

  for (const item of QUERIES) {
    await page.locator("#q").fill("");
    await page.keyboard.type(item.q);
    await page.waitForFunction((pattern) => {
      const re = new RegExp(pattern, "i");
      return [...document.querySelectorAll("#list li[data-id], #listExtra li[data-id]")].some((li) => {
        const name = ((li.querySelector(".nm") || {}).textContent || "");
        const img = li.querySelector("img");
        const src = img ? (img.getAttribute("src") || "") : "";
        return re.test(name) && src.startsWith("/img/cand/") && img.naturalWidth > 0;
      });
    }, item.name.source, { timeout: 15000 });

    const row = await page.evaluate((pattern) => {
      const re = new RegExp(pattern, "i");
      const li = [...document.querySelectorAll("#list li[data-id], #listExtra li[data-id]")].find((node) => re.test(((node.querySelector(".nm") || {}).textContent || "")));
      const img = li && li.querySelector("img");
      return {
        name: li ? ((li.querySelector(".nm") || {}).textContent || "") : "",
        src: img ? (img.getAttribute("src") || "") : "",
        width: img ? img.naturalWidth : 0,
        height: img ? img.naturalHeight : 0,
      };
    }, item.name.source);
    assert.match(row.src, /^\/img\/cand\/[0-9a-f]{64}\.jpg$/, item.q + " portrait src " + row.src);
    assert.ok(row.width > 0, item.q + " portrait naturalWidth " + row.width);
    const res = await page.request.get(`http://127.0.0.1:${server.port}${row.src}`);
    assert.equal(res.status(), 200, item.q + " portrait HTTP " + res.status());
  }

  const broken = await page.evaluate(() => [...document.querySelectorAll("img")].filter((img) => {
    const src = img.getAttribute("src") || "";
    return src && img.complete && img.naturalWidth === 0;
  }).map((img) => img.getAttribute("src")));
  assert.deepEqual(github, [], "unitedstates.github.io requests: " + github.join(" "));
  assert.deepEqual(broken, [], "broken images: " + broken.join(" "));
  assert.deepEqual(errors, [], "page errors: " + errors.join(" | "));
  assert.ok(photos.length >= 3, "pinned portraits requested " + photos.length);

  const profile = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  profile.on("request", (req) => {
    const url = req.url();
    if (url.includes("unitedstates.github.io")) github.push(url);
    if (url.includes("/img/cand/") && url.endsWith(".jpg")) photos.push(url);
  });
  profile.on("pageerror", (err) => errors.push(String(err)));
  profile.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await profile.route("**/cand-photos.json", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });
  await profile.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await profile.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 25000 });
  await profile.locator("#bSearch").click();
  await profile.locator("#q").click();

  for (const item of QUERIES) {
    await profile.locator("#q").fill("");
    await profile.keyboard.type(item.q);
    await profile.waitForFunction((pattern) => {
      const re = new RegExp(pattern, "i");
      return [...document.querySelectorAll("#list li[data-id], #listExtra li[data-id]")].some((li) => re.test(((li.querySelector(".nm") || {}).textContent || "")));
    }, item.name.source, { timeout: 15000 });
    await profile.locator("#list li[data-id], #listExtra li[data-id]").filter({ hasText: item.name }).first().click();
    await profile.waitForFunction(() => document.querySelector("#profile h1"), null, { timeout: 15000 });
    const inflight = await profile.evaluate(() => ["th1", "th2"].map((id) => {
      const img = document.querySelector("#" + id + " img");
      return img ? (img.getAttribute("src") || "") : "";
    }));
    assert.equal(inflight.some((src) => src.includes("unitedstates.github.io")), false, item.q + " header used github.io while photos load " + inflight.join(" "));
    await profile.waitForFunction(() => ["th1", "th2"].every((id) => {
      const img = document.querySelector("#" + id + " img");
      const src = img ? (img.getAttribute("src") || "") : "";
      return /^\/img\/cand\/[0-9a-f]{64}\.jpg$/.test(src) && img.naturalWidth > 0;
    }), null, { timeout: 15000 });
    const heads = await profile.evaluate(() => ["th1", "th2"].map((id) => {
      const img = document.querySelector("#" + id + " img");
      return { id, src: img ? (img.getAttribute("src") || "") : "", width: img ? img.naturalWidth : 0 };
    }));
    for (const head of heads) {
      assert.match(head.src, /^\/img\/cand\/[0-9a-f]{64}\.jpg$/, item.q + " " + head.id + " " + head.src);
      assert.ok(head.width > 0, item.q + " " + head.id + " naturalWidth " + head.width);
      const res = await profile.request.get(`http://127.0.0.1:${server.port}${head.src}`);
      assert.equal(res.status(), 200, item.q + " " + head.id + " HTTP " + res.status());
    }
    const back = profile.locator("#back");
    if (await back.count()) await back.click();
    else await profile.locator("#bSearch").click();
    if (!(await profile.locator("#q").isVisible())) await profile.locator("#bSearch").click();
  }

  const profileBroken = await profile.evaluate(() => [...document.querySelectorAll("img")].filter((img) => {
    const src = img.getAttribute("src") || "";
    return src && img.complete && img.naturalWidth === 0;
  }).map((img) => img.getAttribute("src")));
  await profile.close();
  assert.deepEqual(github, [], "unitedstates.github.io requests: " + github.join(" "));
  assert.deepEqual(broken.concat(profileBroken), [], "broken images: " + broken.concat(profileBroken).join(" "));
  assert.deepEqual(errors, [], "page errors: " + errors.join(" | "));
  console.log(`dex350 congress portraits: ${QUERIES.length} searches, ${QUERIES.length} profiles, ${photos.length} pinned photos, 0 github.io`);
} finally {
  await browser.close();
  await server.close();
}
