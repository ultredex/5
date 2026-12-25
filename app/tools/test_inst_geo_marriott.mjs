// dex362: Institution typing stays in the Inst field, Geo stays geographic,
// and Marriott subsidiaries render in the hierarchical menu with local logos.
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "../node_modules/playwright/index.mjs";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const shots = process.env.INST_GEO_SHOT_DIR || "/opt/cursor/artifacts";
mkdirSync(shots, { recursive: true });

const LOCAL = {
  "Courtyard by Marriott": "/img/logos/courtyard-by-marriott-logo.d12c8293.svg",
  "Marriott Hotels & Resorts": "/img/logos/marriott-hotels-logo.b2f67807.svg",
  "Marriott Vacation Club International": "/img/logos/marriott-vacation-club-logo.1bf15fb2.webp",
  "Residence Inn by Marriott": "/img/logos/residence-inn-logo.ccc60e6a.svg",
  "Fairfield by Marriott": "/img/logos/fairfield-by-marriott-logo.6012d8fc.webp",
};

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  args: ["--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
});

async function boot(page, embed) {
  await page.goto(`http://127.0.0.1:${server.port}/${embed ? "?embed=1" : ""}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body?.dataset.full === "1", null, { timeout: 40000 });
  await page.evaluate(() => {
    document.getElementById("navDir")?.click();
    const g = document.getElementById("bGlobe");
    if (g && !g.classList.contains("on")) g.click();
  });
  await page.waitForTimeout(250);
}

async function checkMode(embed) {
  const label = embed ? "embed" : "standalone";
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  try {
    await boot(page, embed);

    await page.locator("#iq").click({ force: true });
    await page.waitForFunction(() => document.activeElement?.id === "iq" && document.getElementById("iq").value === "", null, { timeout: 5000 });
    const focused = await page.evaluate(() => ({
      active: document.activeElement?.id || "",
      inInst: document.getElementById("vtitle").contains(document.activeElement),
      gqActive: document.activeElement?.id === "gq" || document.activeElement?.id === "gqRow",
    }));
    assert.equal(focused.active, "iq", label + " active element " + focused.active);
    assert.equal(focused.inInst, true, label + " caret is not inside the Inst field");
    assert.equal(focused.gqActive, false, label + " Inst tap focused the Geo input");

    await page.keyboard.type("Marriott");
    await page.waitForFunction(() => document.getElementById("iq")?.value === "Marriott", null, { timeout: 4000 });
    const typed = await page.evaluate(() => ({
      dq: document.getElementById("iq").value,
      gq: document.getElementById("gq").value,
      gqRow: document.getElementById("gqRow").value,
      active: document.activeElement?.id || "",
    }));
    assert.equal(typed.dq, "Marriott", label + " Inst field " + typed.dq);
    assert.equal(typed.gq, "", label + " Inst typing leaked into Geo: " + typed.gq);
    assert.equal(typed.gqRow, "", label + " Inst typing leaked into the Geo bar: " + typed.gqRow);
    assert.equal(typed.active, "iq", label + " typing left the Inst field");
    await page.screenshot({ path: join(shots, `dex362-inst-marriott-${label}-390x844.png`) });

    await page.waitForFunction(() => {
      const names = [...document.querySelectorAll("#list li[data-id] .nm")].map((el) => (el.textContent || "").trim());
      return names.includes("Marriott") && names.includes("Courtyard by Marriott") && names.includes("Fairfield by Marriott");
    }, null, { timeout: 8000 });
    const menu = await page.evaluate(() => ({
      headers: [...document.querySelectorAll("#list .mh")].map((el) => (el.textContent || "").trim()),
      brand: /\bBrand\b/.test(document.body.innerText),
      rows: [...document.querySelectorAll("#list li[data-id]")].map((el) => ({
        id: el.dataset.id,
        name: ((el.querySelector(".nm") || {}).textContent || "").trim(),
        src: (el.querySelector("img") || {}).getAttribute?.("src") || (el.querySelector("img") || {}).getAttribute?.("data-src") || "",
        building: !el.querySelector("img"),
      })),
    }));
    assert.deepEqual(menu.headers.slice(0, 2), ["All", "Companies"], label + " hierarchy headers " + JSON.stringify(menu.headers));
    assert.equal(menu.rows[0]?.name, "Marriott", label + " parent row " + JSON.stringify(menu.rows[0]));
    assert.equal(menu.brand, false, label + " Brand is on screen");
    for (const [name, src] of Object.entries(LOCAL)) {
      const row = menu.rows.find((r) => r.name === name);
      assert.ok(row, label + " missing subsidiary " + name);
      assert.equal(row.src, src, label + " " + name + " logo " + row.src);
      assert.equal(row.building, false, label + " " + name + " still uses the building icon");
    }

    await page.evaluate(() => {
      if (document.body.classList.contains("fltfs")) document.getElementById("bInst")?.click();
    });
    await page.waitForFunction(() => !document.body.classList.contains("fltfs"), null, { timeout: 4000 });
    await page.locator("#gq").click();
    await page.locator("#gq").fill("Pennsylvania");
    await page.waitForTimeout(1400);
    await page.evaluate(() => {
      const row = [...document.querySelectorAll("#geoMenu .mi, #geofsList .mi")].find((el) => /Pennsylvania/.test(el.innerText || ""));
      row?.click();
    });
    await page.waitForFunction(() => /Pennsylvania/.test(document.getElementById("gq")?.placeholder || ""), null, { timeout: 8000 });

    await page.locator("#iq").click({ force: true });
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const iq = document.getElementById("iq");
      iq.focus();
      iq.value = "Marriott";
      iq.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "Marriott" }));
    });
    await page.waitForFunction(() => [...document.querySelectorAll("#list li[data-id] .nm")].some((el) => (el.textContent || "").trim() === "Courtyard by Marriott"), null, { timeout: 8000 });
    await page.evaluate(() => document.querySelector('#list li[data-id="wikidata:Q1053170"]')?.click());
    await page.waitForFunction(() => document.querySelectorAll("#locList .lrow").length > 0, null, { timeout: 15000 });
    const picked = await page.evaluate(() => ({
      inst: ((document.querySelector("#vtitle .udxBarLab") || {}).textContent || "").trim(),
      locN: document.querySelectorAll("#locList .lrow").length,
      locs: [...document.querySelectorAll("#locList .lrow")].slice(0, 6).map((el) => (el.innerText || "").replace(/\s+/g, " ").trim()),
      subN: document.getElementById("subN")?.textContent || "",
    }));
    const stacked = await page.evaluate(() => [...document.querySelectorAll("#instHier .udx-anc")].map((el) => (el.textContent || "").trim()));
    assert.equal(picked.inst === "Courtyard by Marriott" || stacked.includes("Courtyard by Marriott"), true, label + " selected " + picked.inst + " stack " + JSON.stringify(stacked));
    assert.ok(picked.locN > 0, label + " subsidiary locations missing");
    assert.equal(picked.locs.every((t) => /, PA$/.test(t)), true, label + " locations not filtered by PA " + JSON.stringify(picked.locs));
    assert.match(picked.subN, /in PA/, label + " count " + picked.subN);
    await page.screenshot({ path: join(shots, `dex362-courtyard-pa-${label}-390x844.png`) });

    await boot(page, embed);
    await page.locator("#gq").click();
    await page.locator("#gq").fill("Marriott");
    await page.waitForFunction(() => document.querySelector("#geoMenu .mi, #geofsList .mi"), null, { timeout: 20000 });
    await page.waitForTimeout(1200);
    const geo = await page.evaluate(() => ({
      headers: [...document.querySelectorAll("#geoMenu .mh, #geofsList .mh")].map((el) => (el.textContent || "").trim()),
      rows: [...document.querySelectorAll("#geoMenu .mi, #geofsList .mi")].map((el) => ({
        k: el.dataset.k || "",
        t: (el.innerText || "").replace(/\s+/g, " ").trim(),
      })),
    }));
    assert.equal(geo.headers.some((h) => /COMPANIES/i.test(h)), false, label + " Geo headers " + JSON.stringify(geo.headers));
    assert.equal(geo.rows.some((r) => /^org:/.test(r.k)), false, label + " Geo still lists institutions " + JSON.stringify(geo.rows));
    assert.ok(geo.rows.some((r) => /Marriott-Slaterville/.test(r.t)), label + " Marriott-Slaterville missing " + JSON.stringify(geo.rows));
    await page.screenshot({ path: join(shots, `dex362-geo-marriott-${label}-390x844.png`) });
    console.log(`dex362 ${label}: Inst Marriott stayed in #dq, Geo is Marriott-Slaterville only, Courtyard PA ${picked.locN} rows`);
  } finally {
    await page.close();
  }
}

try {
  await checkMode(false);
  await checkMode(true);
  console.log("dex362 Inst/Geo Marriott checks passed; screenshots in " + shots);
} finally {
  await browser.close();
  await server.close();
}
