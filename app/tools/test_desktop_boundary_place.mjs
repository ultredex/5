// dex362: standalone Directory boundary controls sit where the v4 Vote tab
// puts them. Closed Boundaries and the open six-type row use mobile
// (334, 692) and desktop (1384, 748), 8px from the right, on standalone.
// Full-height ?embed=1 opened directly moves Boundaries down with the
// place bar. Types stay Postal, Municipal, School district, State House,
// State Senate, US House. Bar heights, insets, globe, and the bottom Geo
// silhouette stay. The standalone button stays above the globe.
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
assert.match(css, /\/\* dex345: standalone Directory boundary controls sit where the v4 Vote tab/);
assert.match(css, /html:not\(\.udx-embed\) body\.d096\.d096 #rail2,\nhtml:not\(\.udx-embed\) body\.d096\.d096 #rail2:has\(#lyrRow:not\(\[hidden\]\)\) \{\n  right: calc\(8px \+ var\(--sar, 0px\)\) !important;\n  bottom: calc\(var\(--sab\) \+ 104px\) !important;/);
assert.match(css, /html\.udx-embed body\.d096\.d096 #rail2,\nhtml\.udx-embed body\.d096\.d096 #rail2:has\(#lyrRow:not\(\[hidden\]\)\) \{\n  right: calc\(8px \+ var\(--sar, 0px\)\) !important;\n  bottom: calc\(var\(--sab\) \+ 104px\) !important;/);
assert.match(app, /udxCountryList/);
assert.match(app, /us-school-unified-2024/);
assert.match(app, /us-cd-119/);
assert.match(app, /us-sldl-2024/);

const WANT_OPEN = ["Postal", "Municipal", "School district", "State House", "State Senate", "US House"];

const MEASURE = `(() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (s.display === "none" || r.width < 1 || r.height < 1) return null;
    return {
      x: Math.round(r.x),
      y: Math.round(r.y),
      w: Math.round(r.width),
      h: Math.round(r.height),
      right: Math.round(r.right),
      bottom: Math.round(r.bottom),
      vis: s.visibility,
    };
  };
  const hit = (el) => {
    if (!el) return "";
    const r = el.getBoundingClientRect();
    const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!t) return "";
    const btn = t.closest("button");
    return (btn && btn.id) || t.id || t.tagName;
  };
  const row = document.getElementById("lyrRow");
  const types = row ? [...row.querySelectorAll(".lbtn")].filter((b) => !b.hidden && b.getBoundingClientRect().width > 8).map((b) => ({
    k: b.dataset.k || "",
    label: b.getAttribute("aria-label") || "",
    ...box(b),
  })).sort((a, b) => a.x - b.x) : [];
  const th3 = document.getElementById("th3");
  const svg = th3 && th3.querySelector("svg");
  const path = svg && svg.querySelector("path");
  const fill = path ? getComputedStyle(path).fill : "";
  const search = document.getElementById("barSearch").getBoundingClientRect();
  const geo = document.getElementById("barGeo");
  const cat = document.getElementById("barCat");
  const geoBox = geo && getComputedStyle(geo).display !== "none" && geo.getBoundingClientRect().height > 1 ? geo.getBoundingClientRect() : cat.getBoundingClientRect();
  const bottom = document.getElementById("barBottom").getBoundingClientRect();
  const lyr = document.getElementById("bLyr");
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    searchH: Math.round(search.height),
    secondH: Math.round(geoBox.height),
    gap: Math.round(geoBox.y - search.bottom),
    bottomH: Math.round(bottom.height),
    bottomY: Math.round(bottom.y),
    bSearch: box(document.getElementById("bSearch")),
    bLyr: box(lyr),
    bLyrHit: hit(lyr),
    bGlobe: box(document.getElementById("bGlobe")),
    rail2: box(document.getElementById("rail2")),
    open: !!(row && !row.hidden),
    types,
    sil: !!(svg && svg.getBoundingClientRect().width > 0),
    fill,
    vw: innerWidth,
    vh: innerHeight,
  };
})()`;

async function waitReady(page) {
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1", null, { timeout: 20000 });
  await page.waitForFunction(() => {
    const search = document.getElementById("barSearch");
    const globe = document.getElementById("bGlobe");
    const lyr = document.getElementById("bLyr");
    const svg = document.querySelector("#th3 svg");
    return search && globe && lyr && search.getBoundingClientRect().height > 1 && globe.getBoundingClientRect().width > 1 && lyr.getBoundingClientRect().width > 1 && svg && svg.getBoundingClientRect().width > 0;
  }, null, { timeout: 10000 });
}

function assertChrome(snap, embed, label) {
  assert.equal(snap.searchH, embed ? 49 : 49, label + " top bar height " + snap.searchH);
  assert.equal(snap.secondH, 50, label + " second bar height " + snap.secondH);
  assert.equal(snap.gap, 7, label + " gap " + snap.gap);
  assert.equal(snap.bottomH, 50, label + " bottom place bar height " + snap.bottomH);
  assert.equal(snap.sil, true, label + " bottom Geo field keeps the geographic silhouette");
  assert.match(snap.fill, /^rgb\((\d+), (\d+), (\d+)\)$/, label + " silhouette fill " + snap.fill);
  const rgb = snap.fill.match(/\d+/g).map(Number);
  assert.ok(rgb.every((n) => n <= 17), label + " silhouette stays solid black " + snap.fill);
}

function assertDesktopClosed(snap, embed, label) {
  assert.ok(snap.bLyr, label + " closed Boundaries missing");
  assert.ok(snap.bSearch, label + " Search missing");
  assert.ok(snap.bLyr.y > 700, label + " closed Boundaries stayed in the top bar " + JSON.stringify(snap.bLyr));
  assert.ok(snap.bGlobe && snap.bLyr.bottom <= snap.bGlobe.y, label + " closed Boundaries overlaps the globe " + JSON.stringify({ lyr: snap.bLyr, globe: snap.bGlobe }));
  assert.equal(snap.bLyrHit, "bLyr", label + " closed Boundaries is not the hit target " + snap.bLyrHit);
  assert.equal(snap.bSearch.y, 0, label + " Search stayed in the top bar " + JSON.stringify(snap.bSearch));
  const wantX = 1384;
  const wantY = embed ? 800 : 752;
  assert.equal(snap.bLyr.x, wantX, label + " closed Boundaries x " + snap.bLyr.x);
  assert.equal(snap.bLyr.y, wantY, label + " closed Boundaries y " + snap.bLyr.y);
  assert.ok(snap.bLyr.bottom <= snap.bottomY, label + " closed Boundaries overlaps the place bar " + JSON.stringify({ lyr: snap.bLyr, bottomY: snap.bottomY }));
}

function assertDesktopOpen(snap, embed, label) {
  assert.equal(snap.open, true, label + " boundary row open");
  assert.deepEqual(snap.types.map((t) => t.label), WANT_OPEN, label + " type order " + JSON.stringify(snap.types.map((t) => t.label)));
  assert.equal(snap.types.length, 6, label + " six types");
  const wantX = embed ? [1104, 1160, 1216, 1272, 1328, 1384] : [1104, 1160, 1216, 1272, 1328, 1384];
  for (let i = 0; i < 6; i++) {
    assert.equal(snap.types[i].x, wantX[i], label + " type x " + snap.types[i].label + " " + snap.types[i].x);
    assert.ok(snap.types[i].y > 700, label + " open type stayed in the top bar " + JSON.stringify(snap.types[i]));
    assert.equal(snap.types[i].y, snap.types[0].y, label + " open types share one row");
    assert.ok(snap.bGlobe && snap.types[i].bottom <= snap.bGlobe.y, label + " open type overlaps the globe " + JSON.stringify(snap.types[i]));
  }
  assert.equal(snap.types[0].y, embed ? 800 : 752, label + " open row y " + snap.types[0].y);
  assert.ok(snap.types[0].bottom <= snap.bottomY, label + " open row overlaps the place bar");
  assert.ok(snap.bSearch && snap.bSearch.y < 10, label + " Search remains in the top bar when types open");
}

function assertMobile(snap, embed, open, label) {
  const wantY = embed ? 744 : 696;
  const wantX = 334;
  if (!open) {
    assert.equal(snap.bLyr.x, wantX, label + " mobile closed x " + snap.bLyr.x);
    assert.equal(snap.bLyr.y, wantY, label + " mobile closed y " + snap.bLyr.y);
    assert.equal(snap.bLyrHit, "bLyr", label + " mobile closed hit " + snap.bLyrHit);
  } else {
    assert.equal(snap.open, true, label + " mobile row open");
    assert.deepEqual(snap.types.map((t) => t.label), WANT_OPEN, label + " mobile type order");
    const house = snap.types.find((t) => t.label === "US House");
    assert.ok(house, label + " mobile open US House missing " + JSON.stringify(snap.types));
    assert.equal(house.x, wantX, label + " mobile open anchor x " + house.x);
    assert.equal(snap.types[0].y, wantY, label + " mobile open y " + snap.types[0].y);
  }
}

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  args: ["--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
});
const views = [
  { w: 1440, h: 900, name: "desktop 1440x900", desktop: true },
  { w: 390, h: 844, name: "mobile 390x844", desktop: false },
];
try {
  for (const view of views) {
    for (const embed of [false, true]) {
      const label = `${view.name} ${embed ? "embed" : "standalone"}`;
      const page = await browser.newPage({ viewport: { width: view.w, height: view.h } });
      try {
        await page.goto(`http://127.0.0.1:${server.port}/${embed ? "?embed=1" : ""}`, { waitUntil: "commit" });
        await waitReady(page);
        const closed = await page.evaluate(MEASURE);
        assert.equal(closed.embed, embed, label + " embed class");
        assertChrome(closed, embed, label);
        if (view.desktop) assertDesktopClosed(closed, embed, label);
        else assertMobile(closed, embed, false, label);

        await page.click("#bLyr");
        await page.waitForFunction(() => {
          const row = document.getElementById("lyrRow");
          const house = row && row.querySelector('.lbtn[data-k="ushouse"]');
          return row && !row.hidden && house && house.getBoundingClientRect().width > 8 && [...row.querySelectorAll(".lbtn")].filter((b) => !b.hidden && b.getBoundingClientRect().width > 8).length === 6;
        }, null, { timeout: 5000 });
        await page.waitForTimeout(150);
        const opened = await page.evaluate(MEASURE);
        assertChrome(opened, embed, label + " open");
        if (view.desktop) assertDesktopOpen(opened, embed, label);
        else assertMobile(opened, embed, true, label);

        const closedPos = closed.bLyr ? `${closed.bLyr.x},${closed.bLyr.y}` : "missing";
        const openPos = opened.types.map((t) => `${t.label}@${t.x},${t.y}`).join(" ");
        console.log(`${label}: closed ${closedPos}; open ${openPos}; bottom h=${opened.bottomH}`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 standalone boundary vote placement ok");
} finally {
  await browser.close();
  await server.close();
}
