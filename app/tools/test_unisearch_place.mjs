// dex362: unisearch understands nearest / within questions.
// Plain "marriott" still lists the Marriott brands. "nearest marriott hotel"
// lists Marriott locations. "all of the courtyard hotels within an area"
// lists Courtyard locations inside the current geo area.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /function udxParsePlaceQuery\(/);
assert.match(app, /function udxGeminiAssist\(/);
assert.match(app, /\/api\/unisearch-assist/);
assert.match(html, /<!-- dex362 -->/);
assert.match(app, /Qo="dex362"/);

const parseStart = app.indexOf("function udxPlaceNorm(");
const parseEnd = app.indexOf("function udxPlaceKey(");
assert.ok(parseStart > 0 && parseEnd > parseStart, "place parser is missing");
const parseApi = new Function(app.slice(parseStart, parseEnd) + "\nreturn { udxParsePlaceQuery, udxPlaceAddress };")();

assert.equal(parseApi.udxParsePlaceQuery("marriott"), null);
assert.equal(parseApi.udxParsePlaceQuery("courtyard"), null);
{
  const nearest = parseApi.udxParsePlaceQuery("nearest marriott hotel");
  assert.equal(nearest.institution, "marriott");
  assert.equal(nearest.mode, "nearest");
}
{
  const within = parseApi.udxParsePlaceQuery("all of the courtyard hotels within an area");
  assert.equal(within.institution, "courtyard");
  assert.equal(within.mode, "within");
  assert.equal(within.useCurrentArea, true);
}
{
  const addr = parseApi.udxParsePlaceQuery("nearest courtyard hotel to 945 Penn Avenue, Pittsburgh, PA");
  assert.equal(addr.institution, "courtyard");
  assert.equal(addr.mode, "nearest");
  assert.match(addr.address, /945 Penn Avenue/i);
}

function hashState(state) {
  const json = JSON.stringify(state);
  return "#s=" + Buffer.from(json, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function typeSearch(page, q) {
  await page.evaluate((q) => {
    const open = document.getElementById("bSearch");
    if (open && open.getAttribute("aria-pressed") !== "true") open.click();
    const input = document.getElementById("q");
    input.focus();
    input.value = q;
    input.dispatchEvent(new InputEvent("input", { bubbles: true, data: q, inputType: "insertText" }));
  }, q);
}

async function listText(page) {
  return page.evaluate(() => {
    const list = document.getElementById("list");
    const extra = document.getElementById("listExtra");
    const more = document.getElementById("listMore");
    return {
      text: ((list && list.innerText) || "") + "\n" + ((extra && extra.innerText) || ""),
      more: (more && more.textContent) || "",
      names: [...document.querySelectorAll("#list li .nm")].map((el) => el.textContent.trim()),
      subs: [...document.querySelectorAll("#list li .sub")].map((el) => el.textContent.trim()),
    };
  });
}

async function waitFor(page, pred, label, ms = 25000) {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < ms) {
    last = await listText(page);
    if (pred(last)) return last;
    await page.waitForTimeout(100);
  }
  throw new Error(label + "\n" + JSON.stringify(last).slice(0, 800));
}

const server = await startServer();
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/opt/google/chrome/chrome", args: ["--no-sandbox"] });
const origin = `http://127.0.0.1:${server.port}/`;

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(origin, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });

  await typeSearch(page, "marriott");
  const plain = await waitFor(page, (s) => s.names.some((n) => /Marriott Hotels/.test(n)) && s.names.some((n) => /Courtyard by Marriott/.test(n)), "plain marriott");
  assert.equal(plain.more.includes("Nothing matches"), false, plain.more);
  assert.ok(plain.names.filter((n) => /marriott/i.test(n)).length >= 6, plain.names.join(" | "));
  assert.equal(plain.names.some((n) => /^Courtyard by Marriott Pittsburgh/.test(n)), false, "plain marriott listed a hotel location");

  await typeSearch(page, "nearest marriott hotel");
  const nearest = await waitFor(
    page,
    (s) => s.names.length > 0 && s.subs.some((sub) => /\bmi\b/.test(sub)) && s.names.every((n) => /marriott|residence inn|courtyard|fairfield/i.test(n)) && !/Nothing matches/.test(s.more),
    "nearest marriott hotel",
  );
  assert.equal(/Nothing matches/.test(nearest.more + nearest.text), false, nearest.more);
  assert.ok(nearest.names.length >= 1, "nearest marriott hotel returned no locations");
  assert.ok(nearest.subs.some((s) => /mi\b/.test(s) || /,\s*[A-Z]{2}\b/.test(s)), nearest.subs.slice(0, 3).join(" | "));
  console.log("nearest marriott hotel:", nearest.names.slice(0, 5).join(" | "));

  await page.goto(origin + hashState({ view: "dex", gs: "42" }), { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
  await page.waitForFunction(() => /Pennsylvania|PA/.test(document.getElementById("crumbs")?.innerText || document.getElementById("gq")?.placeholder || ""), null, { timeout: 20000 }).catch(() => null);
  await typeSearch(page, "all of the courtyard hotels within an area");
  const area = await waitFor(
    page,
    (s) => s.names.length > 0 && s.names.every((n) => /courtyard/i.test(n)) && s.subs.every((sub) => /PA\b/.test(sub)) && !/Nothing matches/.test(s.more),
    "courtyard within an area",
  );
  assert.ok(area.names.length >= 1, "no Courtyard locations in the area");
  assert.ok(area.names.every((n) => /courtyard/i.test(n)), area.names.slice(0, 5).join(" | "));
  assert.ok(area.subs.every((s) => /PA\b/.test(s)), "a Courtyard row is outside Pennsylvania: " + area.subs.slice(0, 5).join(" | "));
  console.log("courtyard within Pennsylvania:", area.names.length, area.names.slice(0, 3).join(" | "));
  console.log("plain marriott brands:", plain.names.filter((n) => /marriott/i.test(n)).slice(0, 8).join(" | "));

  await page.goto(origin, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
  await typeSearch(page, "nearest courtyard hotel to 945 Penn Avenue, Pittsburgh, PA");
  const penn = await waitFor(
    page,
    (s) => s.names.length > 0 && s.names.every((n) => /courtyard/i.test(n)) && /Pittsburgh/i.test(s.names[0] || "") && s.subs.some((sub) => /\bmi\b/.test(sub)) && !/Nothing matches/.test(s.more),
    "nearest courtyard to 945 Penn Avenue",
    30000,
  );
  assert.match(penn.names[0], /Pittsburgh/i, penn.names.slice(0, 5).join(" | "));
  assert.equal(penn.names.some((n) => /Des Moines|Topeka|Emporia|Wichita/i.test(n)), false, penn.names.slice(0, 5).join(" | "));
  assert.ok(penn.subs.slice(0, 3).every((s) => /Pittsburgh|PA\b/.test(s) && /\bmi\b/.test(s)), penn.subs.slice(0, 3).join(" | "));
  const firstMi = Number((/^.*?([\d.]+)\s*mi/.exec(penn.subs[0] || "") || [])[1]);
  assert.ok(Number.isFinite(firstMi) && firstMi < 2, "first Pittsburgh Courtyard is not next to 945 Penn Avenue: " + penn.subs[0]);
  console.log("nearest courtyard to 945 Penn Avenue:", penn.names.slice(0, 3).join(" | "), penn.subs.slice(0, 3).join(" | "));
  await page.close();
} finally {
  await browser.close();
  await server.close();
}

console.log("unisearch place queries ok");
