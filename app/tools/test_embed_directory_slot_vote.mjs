// dex362: ?embed=1 inside Ultrevote's Directory slot matches the Vote tab.
// The slot frame is calc(100vh - 48px): mobile 796, desktop 852. Boundaries
// closed and open sit at mobile y=692 and desktop y=748. Place bar top is
// mobile 742 and desktop 798, height 50. Globe is mobile y=743 and desktop
// y=799. Standalone stays on those same Vote y values with the 52px strip.
// Full-height ?embed=1 opened directly seats the bar on the page floor.
// Top controls stay. Boundaries still opens and is clickable. The bottom
// Geo icon stays a solid black silhouette.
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
assert.match(html, /udx-embed-slot/);
assert.match(css, /\/\* dex345: \?embed=1 inside Ultrevote's Directory slot matches the Vote tab\./);
assert.match(css, /html\.udx-embed\.udx-embed-slot body\.d096 #barBottom,\nhtml\.udx-embed\.udx-embed-slot body\.d096\.listv\.sheeton:not\(\.locopen\):not\(\.fltfs\):not\(\.srchfs\):not\(\.geofs\) #barBottom \{\n  bottom: calc\(var\(--sab\) \+ 4px\) !important;/);
assert.match(css, /html\.udx-embed\.udx-embed-slot body\.d096\.d096 #rail2,\nhtml\.udx-embed\.udx-embed-slot body\.d096\.d096 #rail2:has\(#lyrRow:not\(\[hidden\]\)\) \{\n  bottom: calc\(var\(--sab\) \+ 56px\) !important;/);
assert.match(css, /bottom: calc\(var\(--sab\) \+ 52px\) !important;/);
assert.match(css, /\/\* dex348: full-height \?embed=1 opened directly seats the bottom Geo bar/);
assert.match(css, /html\.udx-embed:not\(\.udx-embed-slot\) body\.d096 #barBottom,\nhtml\.udx-embed:not\(\.udx-embed-slot\) body\.d096\.listv\.sheeton:not\(\.locopen\):not\(\.fltfs\):not\(\.srchfs\):not\(\.geofs\) #barBottom \{\n  bottom: var\(--sab\) !important;/);
assert.match(css, /html\.udx-embed:not\(\.udx-embed-slot\) body\.d096\.d096 #rail2,\nhtml\.udx-embed:not\(\.udx-embed-slot\) body\.d096\.d096 #rail2:has\(#lyrRow:not\(\[hidden\]\)\) \{\n  bottom: calc\(var\(--sab\) \+ 52px\) !important;/);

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
  const hit = (id) => {
    const el = document.getElementById(id);
    if (!el) return "";
    const r = el.getBoundingClientRect();
    const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!t) return "";
    const btn = t.closest("button");
    return (btn && btn.id) || t.id || t.tagName;
  };
  const row = document.getElementById("lyrRow");
  const types = row && !row.hidden ? [...row.querySelectorAll(".lbtn")].filter((b) => !b.hidden && b.getBoundingClientRect().width > 8) : [];
  const th3 = document.getElementById("th3");
  const svg = th3 && th3.querySelector("svg");
  const path = svg && svg.querySelector("path");
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    slot: document.documentElement.classList.contains("udx-embed-slot"),
    search: box("bSearch"),
    inst: box("bInst"),
    lyr: box("bLyr"),
    lyrHit: hit("bLyr"),
    open: !!(row && !row.hidden),
    openY: types[0] ? Math.round(types[0].getBoundingClientRect().y * 10) / 10 : null,
    openN: types.length,
    openHit: types[0] ? (() => {
      const r = types[0].getBoundingClientRect();
      const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const btn = t && t.closest && t.closest("button");
      return !!(btn && btn.classList.contains("lbtn"));
    })() : false,
    bottom: box("barBottom"),
    globe: box("bGlobe"),
    sil: !!(svg && svg.getBoundingClientRect().width > 0),
    fill: path ? getComputedStyle(path).fill : "",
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
    return bottom && globe && lyr && bottom.getBoundingClientRect().height > 1 && globe.getBoundingClientRect().width > 1 && lyr.getBoundingClientRect().width > 1 && svg && svg.getBoundingClientRect().width > 0;
  }, null, { timeout: 10000 });
}

function assertVote(snap, view, label, slot) {
  const fullEmbed = snap.embed && !slot;
  const wantBarY = fullEmbed ? view.h - 50 : (view.h === 844 ? 746 : 802);
  const wantGlobeY = wantBarY + 1;
  const wantLyrY = wantBarY - 50;
  const wantX = view.w === 390 ? 334 : 1384;
  assert.equal(snap.search.x, wantX, label + " search x " + JSON.stringify(snap.search));
  assert.equal(snap.search.y, 0, label + " search y " + JSON.stringify(snap.search));
  assert.equal(snap.inst.y, snap.embed ? 57 : 57, label + " second-row y " + JSON.stringify(snap.inst));
  assert.equal(snap.lyr.x, wantX, label + " Boundaries x " + JSON.stringify(snap.lyr));
  assert.equal(snap.lyr.y, wantLyrY, label + " Boundaries y " + JSON.stringify(snap.lyr));
  assert.equal(snap.lyrHit, "bLyr", label + " Boundaries hit " + snap.lyrHit);
  assert.equal(snap.bottom.y, wantBarY, label + " place bar y " + JSON.stringify(snap.bottom));
  assert.equal(snap.bottom.h, 50, label + " place bar h " + JSON.stringify(snap.bottom));
  assert.equal(snap.globe.x, wantX, label + " globe x " + JSON.stringify(snap.globe));
  assert.equal(snap.globe.y, wantGlobeY, label + " globe y " + JSON.stringify(snap.globe));
  if (slot) {
    assert.equal(snap.slot, true, label + " slot class");
    assert.equal(snap.vh, view.h - 48, label + " slot frame height " + snap.vh);
    assert.equal(snap.bottom.bottom, snap.vh, label + " Directory slot geo bar sits on the iframe floor " + JSON.stringify(snap.bottom));
  } else if (snap.embed) {
    assert.equal(snap.slot, false, label + " full-height embed is not the Directory slot");
    assert.equal(snap.bottom.bottom, view.h, label + " full-height embed seats the bar on the page floor " + JSON.stringify(snap.bottom));
  } else {
    assert.equal(snap.bottom.bottom, view.h - 48, label + " standalone geo bar sits on the nav " + JSON.stringify(snap.bottom));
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
        assert.equal(closed.embed, mode !== "standalone", label + " embed class");
        assertVote(closed, view, label, mode === "slot");

        await frame.click("#bLyr");
        await frame.waitForFunction(() => {
          const row = document.getElementById("lyrRow");
          return row && !row.hidden && [...row.querySelectorAll(".lbtn")].filter((b) => !b.hidden && b.getBoundingClientRect().width > 8).length === 6;
        }, null, { timeout: 5000 });
        const opened = await frame.evaluate(MEASURE);
        assert.equal(opened.open, true, label + " Boundaries opens");
        assert.equal(opened.openN, 6, label + " six boundary types");
        const wantOpenY = mode === "embed" ? (view.h === 844 ? 744 : 800) : (view.h === 844 ? 696 : 752);
        assert.equal(opened.openY, wantOpenY, label + " open row y " + opened.openY);
        assert.equal(opened.openY, closed.lyr.y, label + " open row stays on the closed Boundaries y");
        assert.equal(opened.openHit, true, label + " open boundary type is clickable");
        console.log(`${label}: Boundaries y=${closed.lyr.y}; open y=${opened.openY}; bar y=${closed.bottom.y} h=${closed.bottom.h} bottom=${closed.bottom.bottom}; globe (${closed.globe.x}, ${closed.globe.y}); slot=${closed.slot}`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 embed Directory slot vote align ok");
} finally {
  await browser.close();
  await server.close();
}
