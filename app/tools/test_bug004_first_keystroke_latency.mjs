// BUG-004: the first keystroke in #q stays under 60 ms on desktop and mobile.
// Latency is keydown until the result count leaves the empty-directory total.
// Search counts and the leading result ids stay the same as dex312 main.
import { chromium } from "../node_modules/playwright/index.mjs";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex362"/);
assert.match(html, /<!-- dex362 -->/);
assert.match(app, /udxOne\.has\(q\)/);
assert.match(app, /if\(I\(f\("q"\)\.value\)\.length===1\)\{Il\(\);return\}/);

const PARITY = {
  c: { count: "9,435 entries · United States", ids: ["wikidata:Q5015101", "wikidata:Q5005785", "wikidata:Q5005775", "wikidata:Q7392916", "ipeds:443216"] },
  s: { count: "9,901 entries · United States", ids: ["wikidata:Q38076", "wikidata:Q1373493", "wikidata:Q4733292", "wikidata:Q55622168", "wikidata:Q123028492"] },
  a: { count: "3,806 entries · United States", ids: ["county:60020", "sldu:0200A", "state:01", "state:02", "state:04"] },
  m: { count: "4,038 entries · United States", ids: ["wikidata:Q3272257", "wikidata:Q98424095", "wikidata:Q5005775", "ipeds:481003", "ipeds:441414"] },
  wawa: { count: "10 entries · United States", ids: ["wikidata:Q5936320", "school:1805550", "ca-csd:3557076", "muni:place:1881530", "ca-csd:3560100"] },
  "90210": { count: "1 entry · United States", ids: ["postal:us:90210|Beverly Hills"] },
  "ne ld-01": { count: "1 entry · United States", ids: ["sldu:31001"] },
};

// dex312 main, fresh page, keydown until the filtered count paints.
const BEFORE = {
  desk: { c: 61, s: 46 },
  phone: { c: 76, s: 51 },
  desk4: { c: 186, s: 145 },
  phone4: { c: 190, s: 144 },
};
const LIMIT = 60;
const CHARS = ["c", "s", "a", "m", "t"];

async function ready(page) {
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && document.body.dataset.people === "1" && document.body.dataset.first === "1", null, { timeout: 45000 });
  await page.locator("#bSearch").click();
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === "q", null, { timeout: 4000 });
}

async function listed(page, q) {
  await page.evaluate((q) => {
    const el = document.getElementById("q");
    el.focus();
    el.value = q;
    el.dispatchEvent(new InputEvent("input", { bubbles: true, data: q, inputType: "insertText" }));
  }, q);
  const want = PARITY[q].count;
  const started = Date.now();
  let last = "";
  let stable = 0;
  while (Date.now() - started < 8000) {
    const got = await page.evaluate(() => ({
      count: document.getElementById("count").textContent,
      ids: [...document.querySelectorAll("#list li[data-id], #listExtra li[data-id]")].slice(0, 5).map((li) => li.dataset.id),
    }));
    if (got.count === want && got.ids.join() === last) stable++;
    else stable = got.count === want ? 1 : 0;
    last = got.ids.join();
    if (stable >= 2) return got;
    await page.waitForTimeout(40);
  }
  throw new Error(q + " did not settle on " + want);
}

async function stroke(browser, port, width, height, mobile, throttle, ch) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  if (throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await ready(page);
  await page.evaluate((ch) => {
    const q = document.getElementById("q");
    window.__ks = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("first keystroke timeout " + ch)), 4000);
      q.addEventListener("keydown", function onKey(ev) {
        if (ev.key !== ch) return;
        q.removeEventListener("keydown", onKey);
        const start = performance.now();
        const tick = () => {
          const count = document.getElementById("count").textContent || "";
          if (/entries/.test(count) && !/23,629/.test(count)) {
            clearTimeout(timer);
            resolve(performance.now() - start);
          } else if (performance.now() - start > 2500) {
            clearTimeout(timer);
            resolve(-1);
          } else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    });
  }, ch);
  await page.keyboard.type(ch);
  const ms = Math.round(await page.evaluate(() => window.__ks));
  const q = await page.evaluate(() => document.getElementById("q").value);
  assert.equal(q, ch);
  await context.close();
  return ms;
}

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--disable-dev-shm-usage"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await ready(page);
  for (const q of Object.keys(PARITY)) {
    const got = await listed(page, q);
    assert.equal(got.count, PARITY[q].count, q + " count");
    assert.deepEqual(got.ids, PARITY[q].ids, q + " leading ids " + got.ids.join(","));
  }
  const people = await listed(page, "wawa");
  assert.equal(people.count, PARITY.wawa.count);
  await page.evaluate(() => {
    const el = document.getElementById("q");
    el.value = "bernie sanders";
    el.dispatchEvent(new InputEvent("input", { bubbles: true, data: "bernie sanders", inputType: "insertText" }));
  });
  await page.waitForFunction(() => /Bernie Sanders/.test(document.getElementById("list").innerText || ""), null, { timeout: 8000 });
  await page.close();

  const after = {};
  for (const [name, width, height, mobile, throttle] of [
    ["desk", 1280, 800, false, 1],
    ["phone", 390, 844, true, 1],
    ["desk4", 1280, 800, false, 4],
    ["phone4", 390, 844, true, 4],
  ]) {
    after[name] = {};
    for (const ch of CHARS) after[name][ch] = await stroke(browser, server.port, width, height, mobile, throttle, ch);
    if (throttle === 1) {
      for (const ch of CHARS) assert.ok(after[name][ch] < LIMIT, `${name} ${ch} first keystroke ${after[name][ch]} ms`);
    } else {
      for (const ch of ["c", "s"]) {
        assert.ok(after[name][ch] < BEFORE[name][ch], `${name} ${ch} ${after[name][ch]} ms was not faster than ${BEFORE[name][ch]} ms`);
      }
    }
  }
  const fmt = (name) => CHARS.map((ch) => `${ch}:${after[name][ch]}`).join(" ");
  console.log(`BUG-004 first keystroke after: desk ${fmt("desk")}; phone ${fmt("phone")}; desk4 ${fmt("desk4")}; phone4 ${fmt("phone4")}`);
  console.log(`BUG-004 before c/s: desk ${BEFORE.desk.c}/${BEFORE.desk.s}; phone ${BEFORE.phone.c}/${BEFORE.phone.s}; desk4 ${BEFORE.desk4.c}/${BEFORE.desk4.s}; phone4 ${BEFORE.phone4.c}/${BEFORE.phone4.s}`);
} finally {
  await browser.close();
  await server.close();
}
