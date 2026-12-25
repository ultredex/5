// Directory Institution (top row) and Geo (second row) type inline.
// Tap puts a real cursor in that bar, clears the current label, opens the
// matching menu underneath, and an empty blur restores the prior value.
// Mobile 390x844 and desktop 1280x900, standalone and ?embed=1.
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const shots = process.env.INLINE_SHOT_DIR || "/opt/cursor/artifacts";
mkdirSync(shots, { recursive: true });

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  args: ["--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
});

async function boot(page, embed) {
  await page.goto(`http://127.0.0.1:${server.port}/${embed ? "?embed=1" : ""}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body?.dataset.full === "1" && document.getElementById("iq") && document.getElementById("gqRow"), null, { timeout: 40000 });
  await page.evaluate(() => {
    document.getElementById("navDir")?.click();
    const g = document.getElementById("bGlobe");
    if (g && !g.classList.contains("on")) g.click();
  });
  await page.waitForTimeout(250);
}

async function labels(page) {
  return page.evaluate(() => ({
    inst: (document.querySelector("#vtitle .udxBarLab") || document.getElementById("vtitle") || {}).textContent?.trim() || "",
    geo: (document.querySelector("#instSum .lbl") || document.getElementById("instSum") || {}).textContent?.trim() || "",
    active: document.activeElement?.id || "",
    iq: document.getElementById("iq")?.value || "",
    gqRow: document.getElementById("gqRow")?.value || "",
    iqSize: getComputedStyle(document.getElementById("iq")).fontSize,
    geoSize: getComputedStyle(document.getElementById("gqRow")).fontSize,
    vSelect: getComputedStyle(document.getElementById("vtitle")).userSelect,
    geoSelect: getComputedStyle(document.getElementById("instSum")).userSelect,
  }));
}

async function check(view, embed) {
  const label = `${view.w}x${view.h} ${embed ? "embed" : "standalone"}`;
  const page = await browser.newPage({
    viewport: { width: view.w, height: view.h },
    isMobile: view.w < 500,
    hasTouch: view.w < 500,
  });
  try {
    await boot(page, embed);
    const idle = await labels(page);
    assert.equal(idle.inst, "All", label + " idle institution " + idle.inst);
    assert.equal(idle.geo, "United States", label + " idle geo " + idle.geo);
    assert.equal(idle.iqSize, "16px", label + " institution input size " + idle.iqSize);
    assert.equal(idle.geoSize, "16px", label + " geo input size " + idle.geoSize);
    assert.equal(idle.vSelect, "none", label + " institution label stays unselectable");
    assert.equal(idle.geoSelect, "none", label + " geo label stays unselectable");

    await page.locator("#iq").click({ force: true });
    await page.waitForFunction(() => document.activeElement?.id === "iq" && document.getElementById("iq").value === "", null, { timeout: 5000 });
    const instFocus = await labels(page);
    assert.equal(instFocus.active, "iq", label + " institution cursor " + instFocus.active);
    assert.equal(instFocus.iq, "", label + " institution cleared " + instFocus.iq);
    await page.waitForFunction(() => [...document.querySelectorAll("#catMenu .mi")].some((el) => /^All\b/.test((el.innerText || "").trim()) && getComputedStyle(el).display !== "none"), null, { timeout: 5000 });
    const menu = await page.evaluate(() => {
      const bar = document.getElementById("barSearch").getBoundingClientRect();
      const rows = [...document.querySelectorAll("#catMenu .mi")].filter((el) => getComputedStyle(el).display !== "none").map((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(Math.min(r.left + 24, r.right - 4), r.top + r.height / 2);
        return {
          t: (el.innerText || "").replace(/\s+/g, " ").trim(),
          top: r.top,
          visible: r.height > 8 && r.bottom > bar.bottom && !!(hit && (hit === el || el.contains(hit))),
        };
      });
      return { barBottom: bar.bottom, rows };
    });
    assert.equal(menu.rows.some((row) => /^All\b/.test(row.t) && row.visible && row.top >= menu.barBottom - 2), true, label + " All missing under the institution bar " + JSON.stringify(menu));
    assert.equal(menu.rows.some((row) => /^Companies\b/.test(row.t) && row.visible), true, label + " Companies missing " + JSON.stringify(menu));
    await page.screenshot({ path: join(shots, `inline-inst-empty-${view.w}-${embed ? "embed" : "standalone"}.png`) });

    await page.locator("#iq").pressSequentially("Marriott", { delay: 15 });
    await page.waitForFunction(() => document.getElementById("iq")?.value === "Marriott", null, { timeout: 4000 });
    await page.waitForFunction(() => {
      const names = [...document.querySelectorAll("#list li[data-id] .nm")].map((el) => (el.textContent || "").trim());
      return names.includes("Marriott") && names.includes("Courtyard by Marriott");
    }, null, { timeout: 8000 });
    const typed = await page.evaluate(() => {
      const bar = document.getElementById("barSearch").getBoundingClientRect();
      const row = [...document.querySelectorAll("#list li[data-id]")].find((el) => ((el.querySelector(".nm") || {}).textContent || "").trim() === "Marriott");
      const r = row ? row.getBoundingClientRect() : null;
      const hit = r ? document.elementFromPoint(Math.min(r.left + 40, r.right - 4), r.top + r.height / 2) : null;
      return {
        active: document.activeElement?.id || "",
        headers: [...document.querySelectorAll("#list .mh")].map((el) => (el.textContent || "").trim()),
        geoLeak: document.getElementById("gqRow")?.value || "",
        brand: /\bBrand\b/.test(document.getElementById("list")?.innerText || ""),
        rowTop: r ? r.top : -1,
        barBottom: bar.bottom,
        rowVisible: !!(row && r && r.height > 8 && r.top >= bar.bottom - 2 && hit && (hit === row || row.contains(hit))),
        catHidden: !!document.getElementById("catMenu")?.hidden,
      };
    });
    assert.equal(typed.active, "iq", label + " typing left the institution input");
    assert.equal(typed.headers.includes("All"), true, label + " hierarchy " + JSON.stringify(typed.headers));
    assert.equal(typed.headers.includes("Companies"), true, label + " hierarchy " + JSON.stringify(typed.headers));
    assert.equal(typed.geoLeak, "", label + " institution typing leaked into geo");
    assert.equal(typed.brand, false, label + " Brand is on screen");
    assert.equal(typed.catHidden, true, label + " category menu stayed over the typed results");
    assert.equal(typed.rowVisible, true, label + " Marriott row is not visible under the institution bar " + JSON.stringify(typed));
    await page.screenshot({ path: join(shots, `inline-inst-marriott-${view.w}-${embed ? "embed" : "standalone"}.png`) });

    await page.locator("#iq").press("Escape");
    await page.waitForFunction(() => (document.querySelector("#vtitle .udxBarLab")?.textContent || "").trim() === "All", null, { timeout: 4000 });
    const instBack = await labels(page);
    assert.equal(instBack.inst, "All", label + " institution revert " + instBack.inst);
    assert.equal(instBack.geo, "United States", label + " geo stayed " + instBack.geo);

    await page.locator("#gqRow").click({ force: true });
    await page.waitForFunction(() => document.activeElement?.id === "gqRow" && document.getElementById("gqRow").value === "", null, { timeout: 5000 });
    const geoFocus = await labels(page);
    assert.equal(geoFocus.active, "gqRow", label + " geo cursor " + geoFocus.active);
    assert.equal(geoFocus.gqRow, "", label + " geo cleared " + geoFocus.gqRow);
    await page.waitForFunction(() => {
      const menu = document.getElementById("geoMenu");
      const bar = document.getElementById("barGeo");
      return menu && !menu.hidden && menu.querySelector(".mi") && Math.abs(menu.getBoundingClientRect().top - bar.getBoundingClientRect().bottom) <= 2;
    }, null, { timeout: 8000 });

    await page.locator("#gqRow").pressSequentially("Penn", { delay: 15 });
    await page.waitForFunction(() => [...document.querySelectorAll("#geoMenu .mi")].some((el) => /Pennsylvania/.test(el.innerText || "")), null, { timeout: 8000 });
    const geoTyped = await page.evaluate(() => {
      const bar = document.getElementById("barGeo").getBoundingClientRect();
      const row = [...document.querySelectorAll("#geoMenu .mi")].find((el) => /Pennsylvania/.test(el.innerText || ""));
      const r = row ? row.getBoundingClientRect() : null;
      const hit = r ? document.elementFromPoint(Math.min(r.left + 40, r.right - 4), r.top + Math.min(20, r.height / 2)) : null;
      return {
        active: document.activeElement?.id || "",
        companies: [...document.querySelectorAll("#geoMenu .mi")].some((el) => /^org:/.test(el.dataset.k || "")),
        iq: document.getElementById("iq")?.value || "",
        rowVisible: !!(row && r && r.height > 8 && r.top >= bar.bottom - 2 && hit && (hit === row || row.contains(hit))),
      };
    });
    assert.equal(geoTyped.active, "gqRow", label + " geo typing left the geo input");
    assert.equal(geoTyped.companies, false, label + " geo menu listed institutions");
    assert.equal(geoTyped.iq, "", label + " geo typing leaked into institution");
    assert.equal(geoTyped.rowVisible, true, label + " Pennsylvania row is not visible under the geo bar " + JSON.stringify(geoTyped));
    await page.screenshot({ path: join(shots, `inline-geo-penn-${view.w}-${embed ? "embed" : "standalone"}.png`) });

    await page.evaluate(() => {
      const row = [...document.querySelectorAll("#geoMenu .mi")].find((el) => /Pennsylvania/.test(el.innerText || ""));
      row?.click();
    });
    await page.waitForFunction(() => /Pennsylvania/.test(document.querySelector("#instSum .lbl")?.textContent || document.getElementById("gq")?.placeholder || ""), null, { timeout: 8000 });

    await page.locator("#gqRow").click({ force: true });
    await page.waitForFunction(() => document.activeElement?.id === "gqRow" && document.getElementById("gqRow").value === "", null, { timeout: 5000 });
    await page.locator("#vtitle").click({ force: true });
    await page.waitForTimeout(250);
    const geoBack = await labels(page);
    assert.match(geoBack.geo, /Pennsylvania/, label + " empty geo blur restored " + geoBack.geo);

    await page.locator("#iq").click({ force: true });
    await page.locator("#iq").pressSequentially("Marriott", { delay: 10 });
    await page.waitForFunction(() => [...document.querySelectorAll("#list li[data-id] .nm")].some((el) => (el.textContent || "").trim() === "Marriott"), null, { timeout: 8000 });
    await page.evaluate(() => {
      const row = [...document.querySelectorAll("#list li[data-id]")].find((el) => ((el.querySelector(".nm") || {}).textContent || "").trim() === "Marriott");
      row?.click();
    });
    await page.waitForFunction(() => /Marriott/.test(document.querySelector("#vtitle .udxBarLab")?.textContent || "") && !document.body.classList.contains("udx-iq-on"), null, { timeout: 8000 });
    await page.locator("#iq").click({ force: true });
    await page.waitForFunction(() => document.activeElement?.id === "iq" && document.getElementById("iq")?.value === "", null, { timeout: 4000 });
    await page.locator("#iq").press("Escape");
    await page.waitForFunction(() => /Marriott/.test(document.querySelector("#vtitle .udxBarLab")?.textContent || "") && /Pennsylvania/.test(document.querySelector("#instSum .lbl")?.textContent || "") && !document.body.classList.contains("udx-iq-on"), null, { timeout: 8000 });
    const kept = await labels(page);
    assert.match(kept.inst, /Marriott/, label + " empty institution blur restored " + kept.inst);
    assert.match(kept.geo, /Pennsylvania/, label + " geo selection stayed " + kept.geo);
    console.log(label + ": inline institution and geo cursor, clear, menu, and empty revert");
  } finally {
    await page.close();
  }
}

try {
  for (const view of [{ w: 390, h: 844 }, { w: 1280, h: 900 }]) {
    await check(view, false);
    await check(view, true);
  }
  console.log("inline Directory filter bars ok");
} finally {
  await browser.close();
  await server.close();
}
