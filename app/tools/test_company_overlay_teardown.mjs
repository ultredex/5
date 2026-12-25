// Closing a company, or switching to a brand with no Heat map, must clear
// the company legend, fills, and bubbles. Reopening McDonald's must paint
// McDonald's again on desktop and mobile.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startServer } from "./udx_page.mjs";

const require = createRequire(new URL("../qa/package.json", import.meta.url));
const { chromium } = require("playwright");

const BRANDS = {
  mcdonalds: { q: "mcdonald's", id: "wikidata:Q38076", name: "McDonald's", fill: "#ffcc00", legend: "McDonald's" },
  wawa: { q: "wawa", id: "wikidata:Q5936320", name: "Wawa", fill: "#e31837", legend: "Wawa" },
  walmart: { q: "walmart", id: "wikidata:Q483551", name: "Walmart", fill: "#0053e2", legend: "Walmart" },
  target: { q: "target", id: "wikidata:Q1046951", name: "Target", fill: "", legend: "" },
};

const server = await startServer();
const browser = await chromium.launch();

async function overlay(page) {
  return page.evaluate(() => {
    const counts = {};
    let filled = 0;
    let none = 0;
    for (const p of document.querySelectorAll(".leaflet-overlay-pane path")) {
      const op = parseFloat(p.getAttribute("fill-opacity") || "0");
      const fill = (p.getAttribute("fill") || "").toLowerCase();
      if (!fill || fill === "none" || op <= 0.15) none++;
      else {
        filled++;
        counts[fill] = (counts[fill] || 0) + 1;
      }
    }
    const leg = document.getElementById("dexHeatLeg");
    const pane = document.querySelector(".leaflet-udxPts-pane");
    const canvas = document.querySelector("canvas.udx-pts");
    const bubble = { red: 0, yellow: 0, blue: 0, dark: 0 };
    if (canvas) {
      const ctx = canvas.getContext("2d");
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < data.length; i += 16) {
        const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
        if (a < 40) continue;
        if (r > 140 && g < 80 && b < 80) bubble.red++;
        else if (r > 180 && g > 150 && b < 80) bubble.yellow++;
        else if (b > 140 && r < 80 && g < 120) bubble.blue++;
        else if (r < 40 && g < 40 && b < 40) bubble.dark++;
      }
    }
    return {
      inst: ((document.querySelector("#vtitle .udxBarLab") || document.getElementById("instSum") || {}).textContent || "").trim(),
      layer: document.body.dataset.dexLayer || "",
      legendHidden: !leg || leg.hidden,
      legend: leg ? (leg.innerText || "").replace(/\s+/g, " ").trim() : "",
      legendHtml: leg ? leg.innerHTML : "",
      filled,
      none,
      counts,
      bubble,
      paneStyle: pane ? pane.style.visibility : null,
      paneVis: pane ? getComputedStyle(pane).visibility : null,
    };
  });
}

async function pick(page, brand) {
  await page.evaluate(() => {
    const clear = document.getElementById("dexX");
    if (clear && !clear.hidden) clear.click();
    const search = document.getElementById("bSearch");
    if (search) search.click();
  });
  await page.evaluate((q) => {
    const box = document.getElementById("q");
    box.focus();
    box.value = q;
    box.dispatchEvent(new InputEvent("input", { bubbles: true, data: q, inputType: "insertText" }));
  }, brand.q);
  await page.waitForFunction((id) => document.querySelector(`#list li[data-id="${id}"]`), brand.id, { timeout: 15000 });
  await page.locator(`#list li[data-id="${brand.id}"]`).click();
  await page.waitForFunction((name) => ((document.querySelector("#vtitle .udxBarLab") || {}).textContent || "").includes(name), brand.name, { timeout: 15000 });
}

async function showMap(page, mobile) {
  const sheet = await page.evaluate(() => document.body.classList.contains("sheeton") || document.body.classList.contains("listv"));
  if (!sheet) return;
  if (mobile) await page.locator("#bGlobe").tap();
  else await page.evaluate(() => document.getElementById("bGlobe")?.click());
  await page.waitForTimeout(300);
}

async function setHeat(page, mobile) {
  await showMap(page);
  if (mobile) {
    await page.locator("#dexLyrBtn").tap();
    await page.waitForTimeout(250);
    await page.locator('#dexLyr .opt[data-ly="heat"]').tap();
  } else {
    await page.evaluate(() => {
      const root = document.getElementById("dexLyr");
      if (!root.classList.contains("open")) document.getElementById("dexLyrBtn").click();
      document.querySelector('#dexLyr .opt[data-ly="heat"]').click();
    });
  }
  await page.waitForFunction(() => document.body.dataset.dexLayer === "heat", null, { timeout: 10000 });
}

async function expectPane(page, visible, label) {
  await showMap(page);
  const got = await overlay(page);
  if (visible) {
    assert.notEqual(got.paneVis, "hidden", label + " pane computed " + JSON.stringify(got));
    assert.equal(got.paneVis, "visible", label + " pane computed " + JSON.stringify(got));
    assert.notEqual(got.paneStyle, "hidden", label + " pane style " + JSON.stringify(got));
  } else {
    assert.equal(got.paneVis, "hidden", label + " pane computed " + JSON.stringify(got));
    assert.equal(got.paneStyle, "hidden", label + " pane style " + JSON.stringify(got));
  }
  return got;
}

async function expectBrand(page, brand, label) {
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
    const leg = document.getElementById("dexHeatLeg");
    return n > 10 && other === 0 && leg && !leg.hidden;
  }, brand.fill, { timeout: 15000 }).catch(async () => {
    assert.fail(label + " " + JSON.stringify(await overlay(page)));
  });
  const got = await overlay(page);
  assert.match(got.inst, new RegExp(brand.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(got.legend, new RegExp(brand.legend.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(got.counts[brand.fill] > 10, true, label + " " + JSON.stringify(got));
  assert.equal(Object.keys(got.counts).every((fill) => fill === brand.fill), true, label + " mixed " + JSON.stringify(got));
  return got;
}

async function expectClear(page, label, stale) {
  await page.waitForFunction((staleName) => {
    const leg = document.getElementById("dexHeatLeg");
    const text = leg ? (leg.innerText || "") + (leg.innerHTML || "") : "";
    if (leg && (!leg.hidden || text.trim())) return false;
    if (staleName && text.includes(staleName)) return false;
    for (const p of document.querySelectorAll(".leaflet-overlay-pane path")) {
      const op = parseFloat(p.getAttribute("fill-opacity") || "0");
      const fill = (p.getAttribute("fill") || "").toLowerCase();
      if (op > 0.15 && fill && fill !== "none") return false;
    }
    return true;
  }, stale, { timeout: 15000 }).catch(async () => {
    assert.fail(label + " overlay stayed " + JSON.stringify(await overlay(page)));
  });
  const got = await overlay(page);
  assert.equal(got.legendHidden, true, label + " legend visible " + JSON.stringify(got));
  assert.equal(got.legend, "", label + " legend text " + JSON.stringify(got));
  assert.equal(got.legendHtml, "", label + " legend html " + JSON.stringify(got));
  assert.equal(got.filled, 0, label + " fills " + JSON.stringify(got));
  if (stale) assert.equal(got.legend.includes(stale) || got.legendHtml.includes(stale), false, label + " stale " + stale);
  return got;
}

async function goHome(page) {
  await page.goBack().catch(() => {});
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const qx = document.getElementById("qx");
    if (qx && !qx.hidden) qx.click();
    location.hash = "";
  });
  await page.waitForFunction(() => {
    const inst = ((document.querySelector("#vtitle .udxBarLab") || {}).textContent || "").trim();
    const hash = location.hash || "";
    let dex = "";
    const m = /#s=([A-Za-z0-9_-]+)/.exec(hash);
    if (m) {
      try {
        const b = m[1].replace(/-/g, "+").replace(/_/g, "/");
        dex = JSON.parse(decodeURIComponent(escape(atob(b)))).dex || "";
      } catch {}
    }
    return !dex && !/Wawa|McDonald|Walmart|Target/.test(inst);
  }, null, { timeout: 10000 });
}

async function run(width, height) {
  const mobile = width < 700;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });
  await page.evaluate(() => window.__map.setView([39.8, -98.5], 5, { animate: false }));

  await pick(page, BRANDS.wawa);
  const wawa = await expectBrand(page, BRANDS.wawa, width + " wawa");
  await goHome(page);
  const home = await expectClear(page, width + " home", "Wawa");
  await expectPane(page, true, width + " home");
  assert.equal(home.bubble.red, 0, width + " home kept Wawa bubbles " + JSON.stringify(home.bubble));

  await pick(page, BRANDS.mcdonalds);
  const reopen = await expectBrand(page, BRANDS.mcdonalds, width + " reopen mcdonalds");
  await expectPane(page, true, width + " reopen mcdonalds");
  assert.equal(reopen.legend.includes("Wawa"), false, width + " reopen kept Wawa legend");
  assert.equal(reopen.counts["#e31837"] || 0, 0, width + " reopen kept Wawa fills");
  assert.equal(reopen.bubble.red > reopen.bubble.yellow, false, width + " reopen kept Wawa bubbles " + JSON.stringify(reopen.bubble));

  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });
  await page.evaluate(() => window.__map.setView([39.8, -98.5], 5, { animate: false }));

  await pick(page, BRANDS.mcdonalds);
  await setHeat(page);
  await expectBrand(page, BRANDS.mcdonalds, width + " mcdonalds heat");
  await expectPane(page, false, width + " mcdonalds heat");
  await pick(page, BRANDS.wawa);
  if ((await page.evaluate(() => document.body.dataset.dexLayer)) !== "heat") await setHeat(page);
  await expectBrand(page, BRANDS.wawa, width + " wawa heat");
  await expectPane(page, false, width + " wawa heat");
  await pick(page, BRANDS.walmart);
  if ((await page.evaluate(() => document.body.dataset.dexLayer)) !== "heat") await setHeat(page);
  await expectBrand(page, BRANDS.walmart, width + " walmart heat");
  await expectPane(page, false, width + " walmart heat");
  await pick(page, BRANDS.target);
  const target = await expectClear(page, width + " target", "Walmart");
  assert.match(target.inst, /Target/);
  await expectPane(page, true, width + " target");
  await pick(page, BRANDS.mcdonalds);
  const back = await expectBrand(page, BRANDS.mcdonalds, width + " mcdonalds after target");
  await expectPane(page, true, width + " mcdonalds after target");
  assert.equal(back.legend.includes("Walmart"), false, width + " mcdonalds kept Walmart legend");
  assert.equal((back.counts["#ffcc00"] || 0) > 10, true, width + " mcdonalds fills " + JSON.stringify(back));

  await page.close();
  return { wawa: wawa.counts[BRANDS.wawa.fill], home: home.filled, reopen: reopen.counts[BRANDS.mcdonalds.fill], target: target.filled, back: back.counts[BRANDS.mcdonalds.fill] };
}

try {
  const desk = await run(1280, 800);
  const phone = await run(390, 844);
  console.log("company overlay teardown: desktop " + JSON.stringify(desk) + "; mobile " + JSON.stringify(phone));
} finally {
  await browser.close();
  await server.close();
}
