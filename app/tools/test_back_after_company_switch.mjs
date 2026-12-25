// Browser Back after switching companies must return to the previous
// company, not a leftover search that still filters by that company.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startServer } from "./udx_page.mjs";

const require = createRequire(new URL("../qa/package.json", import.meta.url));
const { chromium } = require("playwright");

const BRANDS = {
  mcdonalds: { q: "mcdonald's", id: "wikidata:Q38076", name: "McDonald's", fill: "#ffcc00", legend: "McDonald's" },
  wawa: { q: "wawa", id: "wikidata:Q5936320", name: "Wawa", fill: "#e31837", legend: "Wawa" },
  walmart: { q: "walmart", id: "wikidata:Q483551", name: "Walmart", fill: "#0053e2", legend: "Walmart" },
};

const server = await startServer();
const browser = await chromium.launch();

async function view(page) {
  return page.evaluate(() => {
    const counts = {};
    let filled = 0;
    for (const p of document.querySelectorAll(".leaflet-overlay-pane path")) {
      const op = parseFloat(p.getAttribute("fill-opacity") || "0");
      const fill = (p.getAttribute("fill") || "").toLowerCase();
      if (fill && fill !== "none" && op > 0.15) {
        filled++;
        counts[fill] = (counts[fill] || 0) + 1;
      }
    }
    const leg = document.getElementById("dexHeatLeg");
    const pane = document.querySelector(".leaflet-udxPts-pane");
    const canvas = document.querySelector("canvas.udx-pts");
    let painted = 0;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 3; i < data.length; i += 16) if (data[i] > 40) painted++;
    }
    const hash = (() => {
      const m = /#s=([A-Za-z0-9_-]+)/.exec(location.hash || "");
      if (!m) return {};
      try {
        const b = m[1].replace(/-/g, "+").replace(/_/g, "/");
        return JSON.parse(decodeURIComponent(escape(atob(b))));
      } catch {
        return {};
      }
    })();
    return {
      q: (document.getElementById("q") || {}).value || "",
      inst: ((document.querySelector("#vtitle .udxBarLab") || {}).textContent || "").trim(),
      count: (document.getElementById("count") || {}).textContent || "",
      legendHidden: !leg || leg.hidden,
      legend: leg ? (leg.innerText || "").replace(/\s+/g, " ").trim() : "",
      legendHtml: leg ? leg.innerHTML : "",
      filled,
      counts,
      painted,
      paneVis: pane ? getComputedStyle(pane).visibility : null,
      hash,
    };
  });
}

async function showMap(page, mobile) {
  const sheet = await page.evaluate(() => document.body.classList.contains("sheeton") || document.body.classList.contains("listv") || document.body.classList.contains("srchfs"));
  if (!sheet) return;
  if (mobile) await page.locator("#bGlobe").tap();
  else await page.evaluate(() => document.getElementById("bGlobe")?.click());
  await page.waitForTimeout(300);
}

async function pick(page, brand, mobile) {
  await page.evaluate(() => {
    if (!document.body.classList.contains("srchfs")) document.getElementById("bSearch")?.click();
  });
  await page.evaluate((q) => {
    const box = document.getElementById("q");
    box.focus();
    box.value = q;
    box.dispatchEvent(new InputEvent("input", { bubbles: true, data: q, inputType: "insertText" }));
  }, brand.q);
  const row = `#list li[data-id="${brand.id}"], #listExtra li[data-id="${brand.id}"]`;
  await page.waitForFunction((sel) => document.querySelector(sel), row, { timeout: 15000 });
  if (mobile) await page.locator(row).first().tap();
  else await page.locator(row).first().click();
  await page.waitForFunction((name) => ((document.querySelector("#vtitle .udxBarLab") || {}).textContent || "").includes(name), brand.name, { timeout: 15000 });
  await showMap(page, mobile);
}

async function expectCompany(page, brand, label) {
  await page.waitForFunction((name) => ((document.querySelector("#vtitle .udxBarLab") || {}).textContent || "").includes(name), brand.name, { timeout: 15000 });
  await page.waitForFunction((fill) => {
    let n = 0;
    for (const p of document.querySelectorAll(".leaflet-overlay-pane path")) {
      const op = parseFloat(p.getAttribute("fill-opacity") || "0");
      const got = (p.getAttribute("fill") || "").toLowerCase();
      if (op > 0.15 && got === fill) n++;
    }
    return n > 10;
  }, brand.fill, { timeout: 15000 }).catch(async () => {
    assert.fail(label + " fills " + JSON.stringify(await view(page)));
  });
  const got = await view(page);
  assert.equal(got.q, "", label + " query " + JSON.stringify(got));
  assert.equal(got.hash.q || "", "", label + " hash query " + JSON.stringify(got.hash));
  assert.equal(got.hash.dex, brand.id, label + " hash dex " + JSON.stringify(got.hash));
  assert.match(got.inst, new RegExp(brand.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(got.legendHidden, false, label + " legend hidden " + JSON.stringify(got));
  assert.equal(got.legend.includes(brand.legend), true, label + " legend " + JSON.stringify(got));
  assert.equal((got.counts[brand.fill] || 0) > 10, true, label + " fill count " + JSON.stringify(got.counts));
  assert.equal(/0 entries/.test(got.count), false, label + " empty list " + got.count);
  return got;
}

async function expectHome(page, label) {
  await page.waitForFunction(() => {
    const inst = ((document.querySelector("#vtitle .udxBarLab") || {}).textContent || "").trim();
    const leg = document.getElementById("dexHeatLeg");
    let filled = 0;
    for (const p of document.querySelectorAll(".leaflet-overlay-pane path")) {
      const op = parseFloat(p.getAttribute("fill-opacity") || "0");
      const fill = (p.getAttribute("fill") || "").toLowerCase();
      if (fill && fill !== "none" && op > 0.15) filled++;
    }
    return /All|select institution/.test(inst) && filled === 0 && (!leg || (leg.hidden && !(leg.innerHTML || "").trim()));
  }, null, { timeout: 15000 }).catch(async () => {
    assert.fail(label + " home stayed " + JSON.stringify(await view(page)));
  });
  const got = await view(page);
  assert.equal(got.hash.dex || "", "", label + " company hash " + JSON.stringify(got.hash));
  assert.equal(got.filled, 0, label + " fills " + JSON.stringify(got));
  assert.equal(got.legendHidden, true, label + " legend visible " + JSON.stringify(got));
  assert.equal(got.legendHtml, "", label + " legend html " + JSON.stringify(got));
  assert.equal(got.painted, 0, label + " bubbles " + got.painted);
  return got;
}

async function run(width, height) {
  const mobile = width < 700;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });
  await page.evaluate(() => window.__map.setView([39.8, -98.5], 5, { animate: false }));

  await pick(page, BRANDS.mcdonalds, mobile);
  await expectCompany(page, BRANDS.mcdonalds, width + " mcdonalds");
  await pick(page, BRANDS.wawa, mobile);
  await expectCompany(page, BRANDS.wawa, width + " wawa");
  await pick(page, BRANDS.walmart, mobile);
  await expectCompany(page, BRANDS.walmart, width + " walmart");

  await page.goBack();
  await showMap(page, mobile);
  const backWawa = await expectCompany(page, BRANDS.wawa, width + " back wawa");
  assert.equal(backWawa.legend.includes("Walmart"), false, width + " back kept Walmart legend");

  await page.goBack();
  await showMap(page, mobile);
  const backMcd = await expectCompany(page, BRANDS.mcdonalds, width + " back mcdonalds");
  assert.equal(backMcd.legend.includes("Wawa"), false, width + " back kept Wawa legend");

  await page.goBack();
  await showMap(page, mobile);
  await expectHome(page, width + " back home");

  await pick(page, BRANDS.mcdonalds, mobile);
  const reopen = await expectCompany(page, BRANDS.mcdonalds, width + " reopen mcdonalds");
  await showMap(page, mobile);
  const pane = await view(page);
  assert.notEqual(pane.paneVis, "hidden", width + " reopen pane " + JSON.stringify(pane));
  assert.equal(reopen.painted > 0, true, width + " reopen bubbles " + reopen.painted);

  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });
  await page.evaluate(() => window.__map.setView([39.8, -98.5], 5, { animate: false }));
  await pick(page, BRANDS.wawa, mobile);
  await expectCompany(page, BRANDS.wawa, width + " fresh wawa");
  await page.goBack();
  await page.waitForTimeout(400);
  const fresh = await view(page);
  assert.equal(fresh.hash.dex || "", "", width + " fresh back kept company " + JSON.stringify(fresh));
  assert.equal(fresh.legend.includes("Wawa"), false, width + " fresh back kept Wawa legend " + JSON.stringify(fresh));
  assert.equal(fresh.filled, 0, width + " fresh back kept fills " + JSON.stringify(fresh));

  await page.close();
  return { back: backWawa.counts[BRANDS.wawa.fill], home: 0, reopen: reopen.counts[BRANDS.mcdonalds.fill] };
}

try {
  const desk = await run(1280, 800);
  const phone = await run(390, 844);
  console.log("back after company switch: desktop " + JSON.stringify(desk) + "; mobile " + JSON.stringify(phone));
} finally {
  await browser.close();
  await server.close();
}
