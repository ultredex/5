// dex362: Directory bottom place bar matches the v4 Vote tab.
// #barBottom h=50 on mobile and desktop. Standalone keeps the bar 52px
// above the viewport floor, directly above the bottom nav. Full-height
// ?embed=1 opened directly seats the bar on the page floor. Top bars
// stay 49 / 50.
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
assert.match(css, /\/\* dex343: Directory bottom place bar and globe match the v4 Vote tab\./);
assert.match(css, /html body\.d096 #barBottom,\nhtml body\.d096\.listv\.sheeton:not\(\.locopen\):not\(\.fltfs\):not\(\.srchfs\):not\(\.geofs\) #barBottom \{\n  height: 50px !important;\n  min-height: 50px !important;\n  bottom: calc\(var\(--sab\) \+ 52px\) !important;/);
assert.match(css, /body\.d096\{--bar: 64px;--gap: 12px;/);

const MEASURE = `(() => {
  const box = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return {
      y: Math.round(r.y * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      bottom: Math.round(r.bottom * 10) / 10,
      display: s.display,
    };
  };
  const th3 = document.getElementById("th3");
  const svg = th3 && th3.querySelector("svg");
  const path = svg && svg.querySelector("path");
  const fill = path ? getComputedStyle(path).fill : "";
  const search = box("barSearch");
  const geo = box("barGeo");
  const cat = box("barCat");
  const second = geo && geo.display !== "none" && geo.h > 1 ? geo : cat;
  const bottom = box("barBottom");
  const nav = box("navTabs");
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    search,
    second,
    bottom,
    nav,
    gap: search && second ? Math.round((second.y - search.bottom) * 10) / 10 : null,
    sil: !!(svg && svg.getBoundingClientRect().width > 0),
    fill,
    vh: innerHeight,
  };
})()`;

async function waitReady(page) {
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1", null, { timeout: 20000 });
  await page.waitForFunction(() => {
    const search = document.getElementById("barSearch");
    const bottom = document.getElementById("barBottom");
    const svg = document.querySelector("#th3 svg");
    return search && bottom && search.getBoundingClientRect().height > 1 && bottom.getBoundingClientRect().height > 1 && svg && svg.getBoundingClientRect().width > 0;
  }, null, { timeout: 10000 });
}

function assertSnap(snap, embed, label) {
  const floor = embed ? 0 : 48;
  assert.equal(snap.search.h, embed ? 49 : 49, label + " top bar height " + JSON.stringify(snap.search));
  assert.equal(snap.second.h, 50, label + " second bar height " + JSON.stringify(snap.second));
  assert.equal(snap.gap, 7, label + " gap " + snap.gap);
  assert.equal(snap.bottom.h, 50, label + " bottom place bar height " + JSON.stringify(snap.bottom));
  assert.equal(snap.bottom.y, snap.vh - floor - 50, label + " bottom place bar top " + JSON.stringify(snap.bottom));
  assert.equal(snap.bottom.bottom, snap.vh - floor, label + " place bar floor " + JSON.stringify(snap.bottom));
  if (embed) {
    assert.equal(snap.nav, null, label + " embed has no bottom nav");
  } else {
    assert.ok(snap.nav && snap.nav.h > 1, label + " bottom nav present " + JSON.stringify(snap.nav));
  }
  assert.equal(snap.sil, true, label + " bottom Geo field keeps the geographic silhouette");
  assert.match(snap.fill, /^rgb\((\d+), (\d+), (\d+)\)$/, label + " silhouette fill " + snap.fill);
  const rgb = snap.fill.match(/\d+/g).map(Number);
  assert.ok(rgb.every((n) => n <= 17), label + " silhouette stays solid black " + snap.fill);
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
        assert.equal(snap.embed, embed, label + " embed class");
        assertSnap(snap, embed, label);
        console.log(`${label}: top h=${snap.search.h}; second h=${snap.second.h} gap=${snap.gap}; bottom h=${snap.bottom.h} bottom=${snap.bottom.bottom}; nav ${snap.nav ? "y=" + snap.nav.y + " h=" + snap.nav.h : "none"}`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 bottom place bar height ok");
} finally {
  await browser.close();
  await server.close();
}
