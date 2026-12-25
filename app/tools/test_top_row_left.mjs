// dex362: Directory top-row left side matches the v4 Vote tab.
// Grid icon in the 30px slot, closed label "All" at 16px / 600 /
// rgb(28, 25, 23) / x=52, on standalone and ?embed=1, mobile and desktop.
// Clicking the label focuses the inline Institution input. The search button still opens #q.
// Second-row geo label starts at x=52, matching Vote. Bar heights stay 49 / 50.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
const css = readFileSync(join(here, "../public/app.css"), "utf8");

assert.match(app, /Qo="dex362"/);
assert.match(html, /<!-- dex362 -->/);
assert.match(app, /n\.innerHTML="All"/);
assert.match(app, /udx-grid/);
assert.match(app, /f\("vtitle"\)\.addEventListener\("click"/);
assert.match(app, /e\.placeholder=t\?"\[search people\]":"Search"/);
assert.match(css, /html body\.d096:not\(\.srchfs\) #barSearch > #vtitle \{\n  font-size: 16px !important;\n  font-weight: 600 !important;\n  color: rgb\(28, 25, 23\) !important;/);
assert.match(css, /html:not\(\.udx-embed\) body\.d096:not\(\.srchfs\) #barSearch > #th1 \{\n  margin-right: 10px !important;/);

const MEASURE = `(() => {
  const textX = (el) => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n = w.nextNode();
    while (n && !String(n.textContent).trim()) n = w.nextNode();
    if (!n) return null;
    const r = document.createRange();
    r.setStart(n, 0);
    r.setEnd(n, Math.min(1, n.textContent.length));
    return Math.round(r.getBoundingClientRect().x * 10) / 10;
  };
  const vt = document.querySelector("#vtitle .udxBarLab") || document.getElementById("vtitle");
  const th1 = document.getElementById("th1");
  const svg = th1 && th1.querySelector("svg.udx-grid");
  const icon = svg && svg.getBoundingClientRect();
  const slot = th1 && th1.getBoundingClientRect();
  const vs = getComputedStyle(vt);
  const inst = document.getElementById("instLbl");
  const instText = document.getElementById("instSum");
  const q = document.getElementById("q");
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    text: (vt.textContent || "").trim(),
    textX: textX(vt),
    fontSize: vs.fontSize,
    fontWeight: vs.fontWeight,
    color: vs.color,
    slot: slot ? { x: Math.round(slot.x * 10) / 10, w: Math.round(slot.width * 10) / 10, h: Math.round(slot.height * 10) / 10 } : null,
    icon: icon ? { x: Math.round(icon.x * 10) / 10, w: Math.round(icon.width * 10) / 10, h: Math.round(icon.height * 10) / 10 } : null,
    grid: !!(svg && svg.querySelectorAll("rect").length === 4),
    instX: instText ? textX(instText) : (inst ? textX(inst) : null),
    inst: (instText && instText.textContent || "").trim(),
    qHidden: !document.body.classList.contains("srchfs"),
    qPlaceholder: q ? q.placeholder : "",
    searchH: Math.round(document.getElementById("barSearch").getBoundingClientRect().height),
  };
})()`;

async function waitReady(page) {
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1", null, { timeout: 20000 });
  await page.waitForFunction(() => {
    const vt = document.querySelector("#vtitle .udxBarLab") || document.getElementById("vtitle");
    const svg = document.querySelector("#th1 svg.udx-grid");
    return vt && vt.textContent.trim() === "All" && svg && svg.getBoundingClientRect().width > 1;
  }, null, { timeout: 10000 });
}

function assertLeft(snap, embed, label) {
  assert.equal(snap.embed, embed, label + " embed class");
  assert.equal(snap.text, "All", label + " closed label " + snap.text);
  assert.equal(snap.fontSize, "16px", label + " size " + snap.fontSize);
  assert.equal(snap.fontWeight, "600", label + " weight " + snap.fontWeight);
  assert.equal(snap.color, "rgb(28, 25, 23)", label + " color " + snap.color);
  assert.ok(Math.abs(snap.textX - 52) <= 1, label + " text x " + snap.textX);
  assert.equal(snap.grid, true, label + " grid icon");
  assert.equal(snap.slot.x, 12, label + " slot x " + JSON.stringify(snap.slot));
  assert.equal(snap.slot.w, 30, label + " slot w " + JSON.stringify(snap.slot));
  assert.equal(snap.slot.h, 30, label + " slot h " + JSON.stringify(snap.slot));
  assert.equal(snap.icon.w, 24, label + " icon w " + JSON.stringify(snap.icon));
  assert.equal(snap.icon.h, 24, label + " icon h " + JSON.stringify(snap.icon));
  assert.equal(snap.searchH, embed ? 49 : 49, label + " top bar height " + snap.searchH);
  assert.equal(snap.inst, "United States", label + " second row geo label " + snap.inst);
  assert.ok(Math.abs(snap.instX - 52) <= 1.5, label + " second row x " + snap.instX);
}

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  args: ["--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
});
const views = [
  { w: 390, h: 844, name: "mobile 390x844" },
  { w: 1440, h: 900, name: "desktop 1440x900" },
];
try {
  for (const view of views) {
    for (const embed of [false, true]) {
      const label = `${view.name} ${embed ? "embed" : "standalone"}`;
      const page = await browser.newPage({ viewport: { width: view.w, height: view.h } });
      try {
        await page.goto(`http://127.0.0.1:${server.port}/${embed ? "?embed=1" : ""}`, { waitUntil: "commit" });
        await waitReady(page);
        const snap = await page.evaluate(MEASURE);
        assertLeft(snap, embed, label);

        await page.click("#vtitle");
        await page.waitForFunction(() => document.activeElement?.id === "iq" && document.getElementById("iq").value === "", null, { timeout: 5000 });
        assert.equal(await page.evaluate(() => document.body.classList.contains("srchfs")), false, label + " institution tap opened directory search");
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => (document.querySelector("#vtitle .udxBarLab")?.textContent || document.getElementById("vtitle").textContent || "").trim() === "All", null, { timeout: 4000 });

        await page.click("#bSearch");
        await page.waitForFunction(() => document.body.classList.contains("srchfs"), null, { timeout: 5000 });
        const q = page.locator("#q");
        await q.waitFor({ state: "visible", timeout: 5000 });
        assert.equal(await q.getAttribute("placeholder"), "Search", label + " open search placeholder");
        await q.fill("starbucks");
        await page.waitForFunction(() => {
          const rows = [...document.querySelectorAll("#list li[data-id]")];
          return rows.some((li) => /starbucks/i.test(li.textContent || ""));
        }, null, { timeout: 15000 });
        const typed = await page.evaluate(() => ({
          value: document.getElementById("q").value,
          n: document.querySelectorAll("#list li[data-id]").length,
        }));
        assert.equal(typed.value, "starbucks", label + " field accepted input");
        assert.ok(typed.n > 0, label + " typing searched the directory");

        await page.click("#bSearch");
        await page.waitForFunction(() => !document.body.classList.contains("srchfs"), null, { timeout: 5000 });
        const closed = await page.evaluate(MEASURE);
        assert.equal(closed.text, "All", label + " closed label returns");
        console.log(`${label}: "${closed.text}" x=${snap.textX} ${snap.fontSize}/${snap.fontWeight} ${snap.color}; icon ${snap.icon.w}x${snap.icon.h} at ${snap.icon.x}; slot x=${snap.slot.x}; search typed ${typed.n} rows`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 top row left side ok");
} finally {
  await browser.close();
  await server.close();
}
