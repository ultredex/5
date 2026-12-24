// Switching companies must recolor county fills on the default map layer.
// McDonald's is yellow and Starbucks is green, on desktop and mobile.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startServer } from "./udx_page.mjs";

const require = createRequire(new URL("../qa/package.json", import.meta.url));
const { chromium } = require("playwright");

const BRANDS = {
  mcdonalds: { q: "mcdonald's", id: "wikidata:Q38076", name: "McDonald's", fill: "#ffcc00" },
  starbucks: { q: "starbucks", id: "wikidata:Q37158", name: "Starbucks", fill: "#00754a" },
  wawa: { q: "wawa", id: "wikidata:Q5936320", name: "Wawa", fill: "#e31837" },
};

const server = await startServer();
const browser = await chromium.launch();

async function fills(page) {
  return page.evaluate(() => {
    const counts = {};
    let filled = 0;
    for (const p of document.querySelectorAll(".leaflet-overlay-pane path")) {
      const op = parseFloat(p.getAttribute("fill-opacity") || "0");
      const fill = (p.getAttribute("fill") || "").toLowerCase();
      if (op > 0.15 && fill && fill !== "none") {
        filled++;
        counts[fill] = (counts[fill] || 0) + 1;
      }
    }
    return {
      inst: (document.getElementById("instSum") || {}).textContent || "",
      legend: ((document.getElementById("dexHeatLeg") || {}).innerText || "").split("\n")[0] || "",
      filled,
      counts,
    };
  });
}

async function pick(page, brand) {
  await page.evaluate(() => {
    const clear = document.getElementById("dexX");
    if (clear && !clear.hidden) clear.click();
  });
  await page.evaluate((q) => {
    const box = document.getElementById("q");
    box.focus();
    box.value = q;
    box.dispatchEvent(new InputEvent("input", { bubbles: true, data: q, inputType: "insertText" }));
  }, brand.q);
  await page.waitForFunction((id) => document.querySelector(`#list li[data-id="${id}"]`), brand.id, { timeout: 15000 });
  await page.locator(`#list li[data-id="${brand.id}"]`).click();
  await page.waitForFunction((name) => ((document.getElementById("instSum") || {}).textContent || "").includes(name), brand.name, { timeout: 15000 });
}

async function expectFill(page, brand, label) {
  await page.waitForFunction((fill) => {
    let n = 0;
    let other = 0;
    for (const p of document.querySelectorAll(".leaflet-overlay-pane path")) {
      const op = parseFloat(p.getAttribute("fill-opacity") || "0");
      const got = (p.getAttribute("fill") || "").toLowerCase();
      if (op > 0.15 && got && got !== "none") {
        if (got === fill) n++;
        else other++;
      }
    }
    return n > 10 && other === 0;
  }, brand.fill, { timeout: 15000 }).catch(async () => {
    const got = await fills(page);
    assert.fail(label + " fills stayed " + JSON.stringify(got) + " expected " + brand.fill);
  });
  const got = await fills(page);
  assert.match(got.inst, new RegExp(brand.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(got.counts[brand.fill] > 10, true, label + " " + JSON.stringify(got));
  assert.equal(Object.keys(got.counts).every((fill) => fill === brand.fill), true, label + " mixed fills " + JSON.stringify(got));
}

async function run(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });
  await page.evaluate(() => window.__map.setView([39.8, -98.5], 5, { animate: false }));

  const sequence = [BRANDS.mcdonalds, BRANDS.starbucks, BRANDS.mcdonalds, BRANDS.wawa, BRANDS.starbucks];
  for (const brand of sequence) {
    await pick(page, brand);
    await expectFill(page, brand, width + " " + brand.name);
  }
  await page.close();
  return sequence.map((b) => b.name).join(" -> ");
}

try {
  const desk = await run(1280, 800);
  const phone = await run(390, 844);
  console.log("company switch recolor: desktop " + desk + "; mobile " + phone);
} finally {
  await browser.close();
  await server.close();
}
