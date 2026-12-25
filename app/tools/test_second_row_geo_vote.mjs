// dex362: Directory second-row geo field matches the v4 Vote tab.
// Vote's United States flag is 30x22 at (12, 70). The label "United States"
// starts at x=52. The 7px strip between the top row and the second row is
// white. Standalone, full-height ?embed=1, and the Directory slot all use
// that field on mobile and desktop. The bottom Geo icon stays a solid
// black geographic silhouette. Search, Institution top row, Boundaries,
// globe, and Bubbles stay. Vote-counting buttons are not copied.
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
assert.match(css, /\/\* dex349: Directory second-row geo field matches the v4 Vote tab\./);
assert.match(app, /function udxRowGeoFlag\(/);
assert.match(css, /html body\.d096:not\(\.srchfs\) #barSearch::after \{/);

const MEASURE = `(() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.x * 10) / 10,
      y: Math.round(r.y * 10) / 10,
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
    };
  };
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
  const th2 = document.getElementById("th2");
  const img = th2 && th2.querySelector("img");
  const lbl = document.querySelector("#instSum .lbl") || document.getElementById("instSum");
  const cs = lbl ? getComputedStyle(lbl) : null;
  const th3 = document.getElementById("th3");
  const svg = th3 && th3.querySelector("svg");
  const path = svg && svg.querySelector("path");
  const after = getComputedStyle(document.getElementById("barSearch"), "::after");
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    slot: document.documentElement.classList.contains("udx-embed-slot"),
    icon: box(img),
    src: img ? img.getAttribute("src") : "",
    label: (lbl && lbl.textContent || "").trim(),
    textX: lbl ? textX(lbl) : null,
    fontSize: cs ? cs.fontSize : "",
    fontWeight: cs ? cs.fontWeight : "",
    color: cs ? cs.color : "",
    search: box(document.getElementById("barSearch")),
    second: box(document.getElementById("barGeo")),
    afterH: after.height,
    afterBg: after.backgroundColor,
    topLabel: (document.getElementById("vtitle") || {}).textContent || "",
    th3Fill: path ? getComputedStyle(path).fill : "",
    th3Img: !!(th3 && th3.querySelector("img")),
    searchBtn: box(document.getElementById("bSearch")),
    instBtn: box(document.getElementById("bInst")),
    lyr: box(document.getElementById("bLyr")),
    bottom: box(document.getElementById("barBottom")),
    globe: box(document.getElementById("bGlobe")),
    time: !!document.getElementById("barTime") || !!document.querySelector("[aria-label='Time']"),
    margin: !!document.querySelector("[aria-label='Winning margin']"),
    pct: !!document.querySelector("[aria-label='%']"),
  };
})()`;

async function waitReady(frame) {
  await frame.waitForFunction(() => document.body && document.body.dataset.ready === "1", null, { timeout: 20000 });
  await frame.waitForFunction(() => {
    const img = document.querySelector("#th2 img");
    const lbl = document.querySelector("#instSum .lbl");
    const svg = document.querySelector("#th3 svg");
    return img && img.getBoundingClientRect().width > 0 && lbl && lbl.textContent.trim() === "United States" && svg;
  }, null, { timeout: 15000 });
}

function assertVote(snap, view, label) {
  const wantX = view.w === 390 ? 334 : 1384;
  const fullEmbed = snap.embed && !snap.slot;
  const embedChrome = snap.embed;
  const wantBarY = fullEmbed ? view.h - 50 : view.h - 48 - 50;
  const wantSearchH = 49;
  const wantSecondY = 56;
  const wantFlagY = 70;
  const wantInstY = 57;
  assert.equal(snap.src, "/img/flags/US.png", label + " flag src " + snap.src);
  assert.equal(snap.icon.x, 12, label + " flag x " + JSON.stringify(snap.icon));
  assert.equal(snap.icon.y, wantFlagY, label + " flag y " + JSON.stringify(snap.icon));
  assert.equal(snap.icon.w, 30, label + " flag w " + JSON.stringify(snap.icon));
  assert.equal(snap.icon.h, 22, label + " flag h " + JSON.stringify(snap.icon));
  assert.equal(snap.label, "United States", label + " label " + snap.label);
  assert.ok(Math.abs(snap.textX - 52) <= 1, label + " label x " + snap.textX);
  assert.equal(snap.fontSize, "16px", label + " font " + snap.fontSize);
  assert.equal(snap.fontWeight, "600", label + " weight " + snap.fontWeight);
  assert.equal(snap.color, "rgb(17, 17, 17)", label + " color " + snap.color);
  assert.equal(snap.search.h, wantSearchH, label + " top bar height " + JSON.stringify(snap.search));
  assert.equal(snap.second.y, wantSecondY, label + " second row y " + JSON.stringify(snap.second));
  assert.equal(snap.afterH, "7px", label + " gap cover " + snap.afterH);
  assert.equal(snap.afterBg, "rgb(255, 255, 255)", label + " gap white " + snap.afterBg);
  assert.equal(snap.topLabel.trim(), "All", label + " Institution top row stayed All");
  assert.equal(snap.th3Img, false, label + " bottom Geo stayed a silhouette");
  assert.match(snap.th3Fill, /^rgb\((\d+), (\d+), (\d+)\)$/, label + " silhouette fill " + snap.th3Fill);
  const rgb = snap.th3Fill.match(/\d+/g).map(Number);
  assert.ok(rgb.every((n) => n <= 17), label + " silhouette stays solid black " + snap.th3Fill);
  assert.equal(snap.searchBtn.x, wantX, label + " search x stayed " + JSON.stringify(snap.searchBtn));
  assert.equal(snap.searchBtn.y, 0, label + " search y stayed " + JSON.stringify(snap.searchBtn));
  assert.equal(snap.instBtn.y, wantInstY, label + " filter y stayed " + JSON.stringify(snap.instBtn));
  assert.equal(snap.bottom.y, wantBarY, label + " place bar y stayed " + JSON.stringify(snap.bottom));
  assert.equal(snap.bottom.h, 50, label + " place bar h stayed " + JSON.stringify(snap.bottom));
  assert.equal(snap.time, false, label + " Time button stays off Dex");
  assert.equal(snap.margin, false, label + " Winning margin stays off Dex");
  assert.equal(snap.pct, false, label + " % button stays off Dex");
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
    for (const mode of ["standalone", "embed", "slot"]) {
      const label = `${view.name} ${mode}`;
      const page = await browser.newPage({ viewport: { width: view.w, height: view.h } });
      try {
        let frame;
        if (mode === "slot") {
          await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "commit" });
          await page.setContent(`<!doctype html><html><body style="margin:0">
            <iframe id="slot" src="http://127.0.0.1:${server.port}/?embed=1" style="position:fixed;left:0;top:0;width:100%;height:calc(100vh - 48px);border:0"></iframe>
          </body></html>`);
          const handle = await page.waitForSelector("#slot");
          frame = await handle.contentFrame();
        } else {
          await page.goto(`http://127.0.0.1:${server.port}/${mode === "embed" ? "?embed=1" : ""}`, { waitUntil: "commit" });
          frame = page.mainFrame();
        }
        await waitReady(frame);
        const snap = await frame.evaluate(MEASURE);
        assert.equal(snap.embed, mode !== "standalone", label + " embed class");
        if (mode === "slot") assert.equal(snap.slot, true, label + " slot class");
        assertVote(snap, view, label);
        console.log(`${label}: flag ${snap.icon.w}x${snap.icon.h} at (${snap.icon.x}, ${snap.icon.y}); "${snap.label}" x=${snap.textX}; gap ${snap.afterH} ${snap.afterBg}`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 second-row geo field vote align ok");
} finally {
  await browser.close();
  await server.close();
}
