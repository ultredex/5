// Wawa's map color is vivid red on the legend, bubbles, and heat fills.
// Desktop 1440x900 and mobile 390x844. Switching Heat and back to Bubbles
// keeps that red.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startServer } from "./udx_page.mjs";

const require = createRequire(new URL("../qa/package.json", import.meta.url));
const { chromium } = require("playwright");

const WAWA = { q: "wawa", id: "wikidata:Q5936320", name: "Wawa", fill: "#e31837" };
const RED = { r: 227, g: 24, b: 55 };
const OLD = { r: 171, g: 27, b: 44 };

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--disable-dev-shm-usage"],
});

function vividRed(r, g, b) {
  return r >= 200 && g <= 60 && b <= 90 && r > g + 120 && r > b + 100;
}

async function sample(page) {
  return page.evaluate(({ fill, red, old }) => {
    const fills = {};
    let filled = 0;
    for (const p of document.querySelectorAll(".leaflet-overlay-pane path")) {
      const op = parseFloat(p.getAttribute("fill-opacity") || "0");
      const got = (p.getAttribute("fill") || "").toLowerCase();
      if (op > 0.15 && got && got !== "none") {
        filled++;
        fills[got] = (fills[got] || 0) + 1;
      }
    }
    const leg = document.getElementById("dexHeatLeg");
    const swatches = [...document.querySelectorAll("#dexHeatLeg .bar i")].map((el) => {
      const bg = getComputedStyle(el).backgroundColor;
      const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(bg);
      return { bg, r: m ? +m[1] : -1, g: m ? +m[2] : -1, b: m ? +m[3] : -1 };
    });
    const canvas = document.querySelector("canvas.udx-pts");
    const bubble = { red: 0, old: 0, other: 0 };
    if (canvas) {
      const ctx = canvas.getContext("2d");
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < data.length; i += 16) {
        const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
        if (a < 40) continue;
        const near = Math.abs(r - red.r) <= 18 && Math.abs(g - red.g) <= 18 && Math.abs(b - red.b) <= 18;
        const maroon = Math.abs(r - old.r) <= 12 && Math.abs(g - old.g) <= 12 && Math.abs(b - old.b) <= 12;
        if (near) bubble.red++;
        else if (maroon) bubble.old++;
        else if (r > 80 && r > g + 30 && r > b + 30) bubble.other++;
      }
    }
    return {
      inst: (document.getElementById("instSum") || {}).textContent || "",
      layer: document.body.dataset.dexLayer || "",
      legendHidden: !leg || leg.hidden,
      legend: leg ? (leg.innerText || "").split("\n")[0] : "",
      filled,
      fills,
      fillOk: filled > 10 && Object.keys(fills).length === 1 && fills[fill] === filled,
      swatches,
      bubble,
      pane: (() => {
        const pane = document.querySelector(".leaflet-udxPts-pane");
        return pane ? getComputedStyle(pane).visibility : null;
      })(),
    };
  }, { fill: WAWA.fill, red: RED, old: OLD });
}

async function waitRedBubbles(page) {
  await page.waitForFunction(() => {
    const canvas = document.querySelector("canvas.udx-pts");
    if (!canvas || !canvas.width) return false;
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    let n = 0;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i + 3] < 40) continue;
      if (Math.abs(data[i] - 227) <= 18 && Math.abs(data[i + 1] - 24) <= 18 && Math.abs(data[i + 2] - 55) <= 18) n++;
    }
    return n > 40;
  }, null, { timeout: 15000 });
}

async function pickWawa(page, mobile) {
  if (mobile) await page.locator("#bSearch").tap();
  else await page.locator("#bSearch").click();
  await page.evaluate((q) => {
    const box = document.getElementById("q");
    box.focus();
    box.value = q;
    box.dispatchEvent(new InputEvent("input", { bubbles: true, data: q, inputType: "insertText" }));
  }, WAWA.q);
  await page.waitForFunction((id) => document.querySelector(`#list li[data-id="${id}"]`), WAWA.id, { timeout: 15000 });
  if (mobile) await page.locator(`#list li[data-id="${WAWA.id}"]`).tap();
  else await page.locator(`#list li[data-id="${WAWA.id}"]`).click();
  await page.waitForFunction((name) => ((document.getElementById("instSum") || {}).textContent || "").includes(name), WAWA.name, { timeout: 15000 });
  const sheet = await page.evaluate(() => document.body.classList.contains("sheeton") || document.body.classList.contains("listv"));
  if (sheet) {
    if (mobile) await page.locator("#bGlobe").tap();
    else await page.locator("#bGlobe").click();
  }
  await page.waitForFunction(() => {
    const leg = document.getElementById("dexHeatLeg");
    return leg && !leg.hidden && (leg.innerText || "").includes("Wawa");
  }, null, { timeout: 15000 });
}

async function choose(page, layer, mobile) {
  const open = await page.evaluate(() => document.getElementById("dexLyr")?.classList.contains("open"));
  if (!open) {
    if (mobile) await page.locator("#dexLyrBtn").tap();
    else await page.locator("#dexLyrBtn").click();
  }
  if (mobile) await page.locator(`#dexLyr .opt[data-ly="${layer}"]`).tap();
  else await page.locator(`#dexLyr .opt[data-ly="${layer}"]`).click();
  await page.waitForFunction((layer) => document.body.dataset.dexLayer === layer, layer, { timeout: 10000 });
  await page.waitForTimeout(400);
}

function assertLegend(got, label) {
  assert.equal(got.legendHidden, false, label + " legend hidden " + JSON.stringify(got));
  assert.equal(got.legend, "Wawa", label + " legend " + got.legend);
  assert.equal(got.swatches.length >= 3, true, label + " swatches " + JSON.stringify(got.swatches));
  for (const sw of got.swatches) {
    assert.equal(vividRed(sw.r, sw.g, sw.b), true, label + " legend swatch " + JSON.stringify(sw));
    assert.equal(sw.r === OLD.r && sw.g === OLD.g && sw.b === OLD.b, false, label + " legend stayed maroon " + JSON.stringify(sw));
  }
}

function assertFills(got, label) {
  assert.equal(got.fillOk, true, label + " fills " + JSON.stringify(got.fills));
  assert.equal(got.fills["#ab1b2c"] || 0, 0, label + " maroon fills " + JSON.stringify(got.fills));
}

function assertBubbles(got, label) {
  assert.equal(got.pane, "visible", label + " bubble pane " + got.pane);
  assert.equal(got.bubble.red > 40, true, label + " red bubbles " + JSON.stringify(got.bubble));
  assert.equal(got.bubble.old, 0, label + " maroon bubbles " + JSON.stringify(got.bubble));
}

async function run(width, height) {
  const mobile = width < 700;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
  const errors = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });

  await pickWawa(page, mobile);
  await page.evaluate(() => window.__map.setView([39.8, -98.5], 5, { animate: false }));
  await page.waitForFunction(() => {
    const leg = document.getElementById("dexHeatLeg");
    return leg && !leg.hidden && (leg.innerText || "").includes("Wawa");
  }, null, { timeout: 15000 });
  const overview = await sample(page);
  assertLegend(overview, width + " overview");
  assertFills(overview, width + " overview");

  // Zoom 5 on a 390px map stays over the plains, west of Wawa stores.
  await page.evaluate(() => window.__map.setView([40.2, -75.6], 7, { animate: false }));
  await page.waitForFunction(() => document.body.dataset.dexLayer === "bubbles" || !document.body.dataset.dexLayer, null, { timeout: 10000 });
  await waitRedBubbles(page);
  const bubbles = await sample(page);
  assertBubbles(bubbles, width + " bubbles");

  await page.evaluate(() => window.__map.setView([39.8, -98.5], 5, { animate: false }));
  await choose(page, "heat", mobile);
  await page.waitForFunction((fill) => {
    let n = 0;
    for (const p of document.querySelectorAll(".leaflet-overlay-pane path")) {
      const op = parseFloat(p.getAttribute("fill-opacity") || "0");
      const got = (p.getAttribute("fill") || "").toLowerCase();
      if (op > 0.15 && got === fill) n++;
    }
    const leg = document.getElementById("dexHeatLeg");
    return n > 10 && leg && !leg.hidden;
  }, WAWA.fill, { timeout: 15000 });
  const heat = await sample(page);
  assert.equal(heat.layer, "heat", width + " heat layer " + heat.layer);
  assertLegend(heat, width + " heat");
  assertFills(heat, width + " heat");

  await choose(page, "bubbles", mobile);
  await page.evaluate(() => window.__map.setView([40.2, -75.6], 7, { animate: false }));
  await waitRedBubbles(page);
  const back = await sample(page);
  assert.equal(back.layer, "bubbles", width + " bubbles layer " + back.layer);
  assertBubbles(back, width + " back to bubbles");
  await page.evaluate(() => window.__map.setView([39.8, -98.5], 5, { animate: false }));
  await page.waitForFunction(() => {
    const leg = document.getElementById("dexHeatLeg");
    return leg && !leg.hidden && (leg.innerText || "").includes("Wawa");
  }, null, { timeout: 15000 });
  const backOverview = await sample(page);
  assertLegend(backOverview, width + " back to bubbles");
  assertFills(backOverview, width + " back to bubbles");

  assert.deepEqual(errors, [], width + " console/page errors");
  await page.close();
  return { bubbles: bubbles.bubble.red, heat: heat.filled, back: back.bubble.red, legend: backOverview.swatches[0].bg };
}

try {
  const desk = await run(1440, 900);
  const phone = await run(390, 844);
  console.log("wawa map color red: desktop " + JSON.stringify(desk) + "; mobile " + JSON.stringify(phone));
} finally {
  await browser.close();
  await server.close();
}
