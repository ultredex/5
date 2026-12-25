// dex362: a ZIP in #q sets a temporary state filter. A later non-ZIP query
// leaves that ZIP state even when a few local rows match. An explicit
// California pick in #gq still scopes the later query to California.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const server = await startServer();
const browser = await chromium.launch();

function num(count) {
  const m = String(count).match(/([\d,]+)/);
  return m ? Number(m[1].replace(/,/g, "")) : 0;
}

async function read(page) {
  return page.evaluate(() => ({
    q: (document.getElementById("q") || {}).value || "",
    count: (document.getElementById("count") || {}).textContent || "",
    crumbs: ((document.getElementById("crumbs") || {}).innerText || "").replace(/\s+/g, " "),
    rows: [...document.querySelectorAll("#list li[data-id]")].slice(0, 8).map((li) => (li.innerText || "").replace(/\s+/g, " ").trim()),
  }));
}

async function fresh(page) {
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
}

async function enterZip(page, zip) {
  await page.evaluate(async (zip) => {
    const q = document.getElementById("q");
    q.focus();
    q.value = zip;
    q.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: zip }));
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      if (document.querySelector("#list li[data-id^='postal:']")) break;
      await new Promise((r) => setTimeout(r, 80));
    }
    q.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  }, zip);
}

async function typeQuery(page, text) {
  await page.evaluate((text) => {
    const q = document.getElementById("q");
    q.focus();
    q.value = text;
    q.dispatchEvent(new InputEvent("input", { bubbles: true, data: text, inputType: "insertText" }));
  }, text);
}

async function waitCount(page, pattern, label, extra = "") {
  const start = Date.now();
  let prev = "";
  let same = 0;
  let last = null;
  while (Date.now() - start < 20000) {
    last = await read(page);
    const rows = last.rows.join("\n");
    const ok = new RegExp(pattern).test(last.count) && !/Loading/.test(last.count) && (!extra || new RegExp(extra).test(rows));
    if (ok && last.count === prev) same++;
    else same = 0;
    prev = ok ? last.count : "";
    if (ok && same >= 2) return last;
    await page.waitForTimeout(150);
  }
  throw new Error(label + " " + JSON.stringify(last));
}

async function pickCalifornia(page) {
  await page.evaluate(async () => {
    const gq = document.getElementById("gq");
    gq.focus();
    gq.value = "California";
    gq.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "California" }));
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      const row = [...document.querySelectorAll("#geoMenu .mi, #geofsList .mi")].find((el) => el.dataset.k === "06");
      if (row) {
        row.click();
        return;
      }
      await new Promise((r) => setTimeout(r, 80));
    }
    throw new Error("California geo row missing");
  });
  await waitCount(page, "California", "pick California");
}

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await fresh(page);
  await enterZip(page, "90210");
  await waitCount(page, "California", "90210");
  await typeQuery(page, "chicago");
  let view = await waitCount(page, "6[0-9] entries · United States", "90210 then chicago", "Chicago city");
  assert.match(view.count, /United States/, view.count);
  assert.doesNotMatch(view.count, /California/, view.count);
  assert.ok(num(view.count) >= 50, "national chicago count " + view.count);
  assert.ok(view.rows.some((row) => /Chicago city/.test(row)), "Chicago city missing " + JSON.stringify(view.rows));

  await fresh(page);
  await enterZip(page, "10001");
  await waitCount(page, "New York", "10001");
  await typeQuery(page, "harvard");
  view = await waitCount(page, "United States", "10001 then harvard", "Harvard University");
  assert.match(view.count, /United States/, view.count);
  assert.ok(view.rows.some((row) => /Harvard University/.test(row)), JSON.stringify(view.rows));

  await fresh(page);
  await enterZip(page, "10001");
  await waitCount(page, "New York", "10001 again");
  await typeQuery(page, "chicago");
  view = await waitCount(page, "6[0-9] entries · United States", "10001 then chicago", "Chicago city");
  assert.match(view.count, /United States/, view.count);
  assert.ok(num(view.count) >= 50, "national chicago count " + view.count);

  await fresh(page);
  await pickCalifornia(page);
  await typeQuery(page, "chicago");
  view = await waitCount(page, "California", "explicit California then chicago");
  assert.match(view.count, /California/, view.count);
  assert.doesNotMatch(view.count, /United States/, view.count);
  assert.ok(num(view.count) > 0 && num(view.count) < 20, "California chicago stayed local " + view.count);

  assert.deepEqual(errors, [], "page errors: " + errors.join(" | "));
  console.log("dex362 zip escape: 90210 chicago national, 10001 harvard/chicago national, explicit California stays");
  await page.close();
} finally {
  await browser.close();
  await server.close();
}
