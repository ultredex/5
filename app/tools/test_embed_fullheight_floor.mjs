// dex362: full-height ?embed=1 opened directly seats the bottom Geo bar
// on the page floor. The 52px map band under that bar is gone on mobile
// and desktop. Boundaries, the open boundary row, and the globe move
// down with the bar and keep the same spacing above it. Standalone
// keeps the bar directly above the bottom nav. The Directory-sized
// frame, calc(100vh - 48px), keeps Vote's place-bar top. dex346 Geo
// content stays: icon x=12, text x=52, 16px, solid black silhouette.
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
assert.match(css, /\/\* dex348: full-height \?embed=1 opened directly seats the bottom Geo bar/);
assert.match(css, /html\.udx-embed:not\(\.udx-embed-slot\) body\.d096 #barBottom,\nhtml\.udx-embed:not\(\.udx-embed-slot\) body\.d096\.listv\.sheeton:not\(\.locopen\):not\(\.fltfs\):not\(\.srchfs\):not\(\.geofs\) #barBottom \{\n  bottom: var\(--sab\) !important;/);
assert.match(css, /html\.udx-embed:not\(\.udx-embed-slot\) body\.d096\.d096 #rail2,\nhtml\.udx-embed:not\(\.udx-embed-slot\) body\.d096\.d096 #rail2:has\(#lyrRow:not\(\[hidden\]\)\) \{\n  bottom: calc\(var\(--sab\) \+ 52px\) !important;/);
assert.match(css, /html\.udx-embed\.udx-embed-slot body\.d096 #barBottom,\nhtml\.udx-embed\.udx-embed-slot body\.d096\.listv\.sheeton:not\(\.locopen\):not\(\.fltfs\):not\(\.srchfs\):not\(\.geofs\) #barBottom \{\n  bottom: calc\(var\(--sab\) \+ 4px\) !important;/);

const MEASURE = `(() => {
  const box = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.x * 10) / 10,
      y: Math.round(r.y * 10) / 10,
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      bottom: Math.round(r.bottom * 10) / 10,
      inset: Math.round((innerWidth - r.right) * 10) / 10,
    };
  };
  const textX = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return Math.round((r.x + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.paddingLeft) || 0)) * 10) / 10;
  };
  const th3 = document.getElementById("th3");
  const svg = th3 && th3.querySelector("svg");
  const path = svg && svg.querySelector("path");
  const gq = document.getElementById("gq");
  const cs = getComputedStyle(gq);
  const row = document.getElementById("lyrRow");
  const types = row && !row.hidden ? [...row.querySelectorAll(".lbtn")].filter((b) => !b.hidden && b.getBoundingClientRect().width > 8) : [];
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    slot: document.documentElement.classList.contains("udx-embed-slot"),
    bottom: box("barBottom"),
    globe: box("bGlobe"),
    lyr: box("bLyr"),
    nav: box("navTabs"),
    icon: svg ? (() => { const r = svg.getBoundingClientRect(); return { x: Math.round(r.x * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; })() : null,
    textX: textX(gq),
    fontSize: cs.fontSize,
    fill: path ? getComputedStyle(path).fill : "",
    open: !!(row && !row.hidden),
    openY: types[0] ? Math.round(types[0].getBoundingClientRect().y * 10) / 10 : null,
    time: !!document.getElementById("barTime") || !!document.querySelector("[aria-label='Time']"),
    margin: !!document.querySelector("[aria-label='Winning margin']"),
    pct: !!document.querySelector("[aria-label='%']"),
    vw: innerWidth,
    vh: innerHeight,
  };
})()`;

async function waitReady(frame) {
  await frame.waitForFunction(() => document.body && document.body.dataset.ready === "1", null, { timeout: 20000 });
  await frame.waitForFunction(() => {
    const bottom = document.getElementById("barBottom");
    const globe = document.getElementById("bGlobe");
    const lyr = document.getElementById("bLyr");
    const svg = document.querySelector("#th3 svg");
    const gq = document.getElementById("gq");
    return bottom && globe && lyr && bottom.getBoundingClientRect().height > 1 && globe.getBoundingClientRect().width > 1 && lyr.getBoundingClientRect().width > 1 && svg && svg.getBoundingClientRect().width > 0 && gq && gq.placeholder === "United States";
  }, null, { timeout: 10000 });
}

function assertGeo(snap, label) {
  assert.equal(snap.icon.x, 12, label + " Geo icon x " + JSON.stringify(snap.icon));
  assert.equal(snap.icon.w, 30, label + " Geo icon w " + JSON.stringify(snap.icon));
  assert.equal(snap.icon.h, 22, label + " Geo icon h " + JSON.stringify(snap.icon));
  assert.equal(snap.textX, 52, label + " Geo text x " + snap.textX);
  assert.equal(snap.fontSize, "16px", label + " Geo font " + snap.fontSize);
  assert.match(snap.fill, /^rgb\((\d+), (\d+), (\d+)\)$/, label + " silhouette fill " + snap.fill);
  const rgb = snap.fill.match(/\d+/g).map(Number);
  assert.ok(rgb.every((n) => n <= 17), label + " silhouette stays solid black " + snap.fill);
  assert.equal(snap.globe.w, 48, label + " globe w stayed " + JSON.stringify(snap.globe));
  assert.equal(snap.globe.h, 48, label + " globe h stayed " + JSON.stringify(snap.globe));
  assert.equal(snap.time, false, label + " Time button stays off Dex");
  assert.equal(snap.margin, false, label + " Winning margin stays off Dex");
  assert.equal(snap.pct, false, label + " % button stays off Dex");
}

function assertMode(snap, view, mode, label) {
  assertGeo(snap, label);
  assert.equal(snap.bottom.h, 50, label + " place bar h " + JSON.stringify(snap.bottom));
  if (mode === "embed") {
    assert.equal(snap.embed, true, label + " embed class");
    assert.equal(snap.slot, false, label + " full-height embed is not the Directory slot");
    assert.equal(snap.nav, null, label + " embed has no bottom nav");
    assert.equal(snap.vh, view.h, label + " full-height viewport " + snap.vh);
    assert.equal(snap.bottom.y, view.h - 50, label + " place bar sits on the page floor " + JSON.stringify(snap.bottom));
    assert.equal(snap.bottom.bottom, view.h, label + " no map band under the bar " + JSON.stringify(snap.bottom));
    assert.equal(snap.globe.y, view.h - 49, label + " globe moved with the bar " + JSON.stringify(snap.globe));
    assert.equal(snap.lyr.y, view.h - 100, label + " Boundaries moved with the bar " + JSON.stringify(snap.lyr));
    assert.equal(snap.globe.y - snap.lyr.bottom, 3, label + " Boundaries keep the Vote 3px gap above the globe");
  } else if (mode === "slot") {
    assert.equal(snap.slot, true, label + " slot class");
    assert.equal(snap.vh, view.h - 48, label + " slot frame height " + snap.vh);
    assert.equal(snap.bottom.y, view.h === 844 ? 746 : 802, label + " slot place bar y " + JSON.stringify(snap.bottom));
    assert.equal(snap.bottom.bottom, snap.vh, label + " slot geo bar sits on the iframe floor " + JSON.stringify(snap.bottom));
    assert.equal(snap.globe.y, view.h === 844 ? 747 : 803, label + " slot globe y " + JSON.stringify(snap.globe));
    assert.equal(snap.lyr.y, view.h === 844 ? 696 : 752, label + " slot Boundaries y " + JSON.stringify(snap.lyr));
  } else {
    assert.equal(snap.embed, false, label + " standalone");
    assert.ok(snap.nav && snap.nav.h > 1, label + " standalone nav present");
    assert.equal(snap.bottom.y, view.h === 844 ? 746 : 802, label + " standalone place bar y " + JSON.stringify(snap.bottom));
    assert.equal(snap.bottom.bottom, view.h - 48, label + " standalone bar sits on the nav " + JSON.stringify(snap.bottom));
    assert.equal(snap.globe.y, view.h === 844 ? 747 : 803, label + " standalone globe y " + JSON.stringify(snap.globe));
    assert.equal(snap.lyr.y, view.h === 844 ? 696 : 752, label + " standalone Boundaries y " + JSON.stringify(snap.lyr));
  }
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
        const closed = await frame.evaluate(MEASURE);
        assertMode(closed, view, mode, label);

        await frame.click("#bLyr");
        await frame.waitForFunction(() => {
          const row = document.getElementById("lyrRow");
          return row && !row.hidden && [...row.querySelectorAll(".lbtn")].filter((b) => !b.hidden && b.getBoundingClientRect().width > 8).length === 6;
        }, null, { timeout: 5000 });
        const opened = await frame.evaluate(MEASURE);
        assert.equal(opened.open, true, label + " Boundaries opens");
        assert.equal(opened.openY, closed.lyr.y, label + " open row stays on the closed Boundaries y");
        console.log(`${label}: bar y=${closed.bottom.y} bottom=${closed.bottom.bottom} vh=${closed.vh}; globe y=${closed.globe.y}; Boundaries y=${closed.lyr.y}; open y=${opened.openY}; icon x=${closed.icon.x}; text x=${closed.textX}`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 full-height embed Geo bar floor ok");
} finally {
  await browser.close();
  await server.close();
}
