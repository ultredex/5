// dex362: Enter in the geo picker goes to the top result, including a non-US
// place whose row is still loading. Tokyo is subdivision:jp-13. London and
// Chicago assert only that Enter opens the same id a click on the top row
// opens. That id changes when place ranking changes, so it is not pinned.
// Norristown + Enter opens Norristown borough, PA, not Norristown CDP in
// Emanuel County, GA.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openPage, startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
// Tokyo is in the shipped udx046 gx index. The older manifest.cde8f61f
// preload is no longer served, so this page uses the current manifest.
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(html, /manifest\.efd95514142520be9c5b3ab2850c5d06\.json/);

function opened(hash) {
  const m = /#s=([A-Za-z0-9_-]+)/.exec(hash || "");
  if (!m) return {};
  const pad = m[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(Buffer.from(pad, "base64").toString());
}

const server = await startServer({ overlays: { "/": Buffer.from(html) } });
const page = await openPage(server.port, { find: false });

async function snap() {
  return page.evaluate(`(() => {
    const items = [...document.querySelectorAll("#geofsList .mi, #geoMenu .mi")].slice(0, 6).map((el) => ({
      k: el.dataset.k || "",
      t: (el.innerText || "").replace(/\\s+/g, " ").trim(),
    }));
    return {
      items,
      ph: document.getElementById("gq").placeholder,
      val: document.getElementById("gq").value,
      h1: (document.querySelector("#profile h1") || {}).textContent || "",
      crumbs: (document.getElementById("crumbs").innerText || "").replace(/\\s+/g, " ").trim(),
      hash: location.hash,
      geofs: document.body.classList.contains("geofs"),
      wait: (document.getElementById("geoWait") || {}).textContent || "",
    };
  })()`);
}

async function reset() {
  // Et("us") clears the geo filter and leaves a previously opened profile in
  // the hash. Switching Dex/People drops that open id so the next pick is the
  // only id in the hash.
  await page.evaluate(`(() => {
    document.getElementById("tPeople").click();
    document.getElementById("tDex").click();
    window.__udxEt("us");
  })()`);
  await page.evaluate(`new Promise((r) => setTimeout(r, 50))`);
}

async function typeQuery(q) {
  await page.evaluate(`(() => {
    const gq = document.getElementById("gq");
    gq.focus();
    gq.value = ${JSON.stringify(q)};
    gq.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: ${JSON.stringify(q)} }));
  })()`);
}

async function pressEnter() {
  await page.evaluate(`(() => {
    const gq = document.getElementById("gq");
    gq.focus();
    gq.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true }));
  })()`);
}

async function until(pred, ms = 15000) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 < ms) {
    last = await snap();
    if (pred(last)) return last;
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error("timeout " + JSON.stringify(last));
}

function arrived(s) {
  return !s.geofs && !s.val && s.ph !== "ZIP, place, county or address" && s.ph !== "United States";
}

function placeId(hash) {
  const s = opened(hash);
  return s.open || s.gl || s.gc || s.gs || "";
}

async function stableTop() {
  let last = "";
  let same = 0;
  const t0 = Date.now();
  let snapLast;
  while (Date.now() - t0 < 15000) {
    const s = await snap();
    snapLast = s;
    const k = s.items[0] && s.items[0].k;
    if (k && !s.wait && k === last) {
      same++;
      if (same >= 3) return s;
    } else {
      same = 0;
      last = k || "";
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error("timeout " + JSON.stringify(snapLast));
}

async function enterMatchesClick(q) {
  await reset();
  await typeQuery(q);
  const rows = await stableTop();
  const top = rows.items[0].k;
  await pressEnter();
  const byEnter = await until(arrived);
  const enterId = placeId(byEnter.hash);
  assert.ok(enterId, q + " enter " + JSON.stringify(byEnter));

  await reset();
  await typeQuery(q);
  await until((s) => !s.wait && s.items[0] && s.items[0].k === top);
  await page.evaluate(`document.querySelector("#geofsList .mi, #geoMenu .mi").click()`);
  const byClick = await until(arrived);
  assert.equal(placeId(byClick.hash), enterId, q + " " + JSON.stringify({ top, enter: byEnter, click: byClick }));
  return { q, top, id: enterId };
}

try {
  await reset();
  await typeQuery("tokyo");
  await pressEnter();
  const tokyo = await until((s) => arrived(s) && /Tokyo/i.test(s.h1 + " " + s.ph + " " + s.crumbs));
  assert.equal(opened(tokyo.hash).open, "subdivision:jp-13", JSON.stringify(tokyo));
  assert.match(tokyo.h1 || tokyo.ph, /Tokyo/);

  const london = await enterMatchesClick("london");
  const chicago = await enterMatchesClick("chicago");

  await reset();
  await typeQuery("Norristown");
  const norrisRows = await until((s) => !s.wait && s.items.some((it) => it.k === "x:muni:place:4254656") && s.items.some((it) => it.k === "x:muni:place:1355944"));
  assert.match(norrisRows.items[0].t, /Norristown borough/i, "Norristown top " + JSON.stringify(norrisRows.items));
  assert.doesNotMatch(norrisRows.items[0].t, /CDP|Emanuel/i, "Norristown top " + JSON.stringify(norrisRows.items));
  await pressEnter();
  const norris = await until((s) => arrived(s) && /Norristown/i.test(s.h1 + " " + s.ph + " " + s.crumbs));
  const norrisId = placeId(norris.hash);
  assert.equal(norrisId, "muni:place:4254656", JSON.stringify(norris));
  assert.match(norris.h1 || norris.ph, /Norristown borough/);
  assert.doesNotMatch(norris.h1 + " " + norris.ph + " " + norris.crumbs, /Emanuel|Norristown CDP/i, JSON.stringify(norris));
  assert.match(norris.ph + " " + norris.crumbs + " " + norris.h1, /PA|Pennsylvania|Montgomery/i, JSON.stringify(norris));

  console.log(`geo enter: tokyo -> subdivision:jp-13; london Enter ${london.id} matches click on ${london.top}; chicago Enter ${chicago.id} matches click on ${chicago.top}; Norristown -> ${norrisId}`);
} finally {
  await page.close();
  await server.close();
}
