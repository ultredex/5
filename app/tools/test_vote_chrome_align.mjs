// dex361: Directory chrome matches the v5 Vote tab at 390x844.
// Standalone and ?embed=1 inside a v5-style host: geo bar flush on the
// bottom nav, Vote button gaps (3px globe to Boundaries, 8px Boundaries to
// layer), unclipped filter circle, and a full-width hairline.
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const shots = process.env.UDX_SHOTS || "/tmp/udx-dex361-align";
mkdirSync(shots, { recursive: true });

const MEASURE = `(() => {
  const box = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return {
      x: Math.round(r.x * 10) / 10,
      y: Math.round(r.y * 10) / 10,
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      bottom: Math.round(r.bottom * 10) / 10,
      right: Math.round(r.right * 10) / 10,
      overflow: s.overflow,
    };
  };
  const search = box("barSearch");
  const geo = box("barGeo");
  const hairY = geo.y + 0.5;
  const dividerHits = [8, 120, 240, 360, 382].map((x) => {
    const el = document.elementFromPoint(x, hairY);
    return el ? (el.id || (el.closest && el.closest("button") && el.closest("button").id) || el.tagName) : "";
  });
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    slot: document.documentElement.classList.contains("udx-embed-slot"),
    search,
    geo,
    bottom: box("barBottom"),
    nav: box("navTabs"),
    globe: box("bGlobe"),
    lyr: box("bLyr"),
    cf: box("bCf"),
    lyrBtn: box("dexLyrBtn"),
    inst: box("bInst"),
    bSearch: box("bSearch"),
    dividerHits,
    vh: innerHeight,
    vw: innerWidth,
  };
})()`;

async function waitReady(frame) {
  await frame.waitForFunction(() => document.body && document.body.dataset.ready === "1", null, { timeout: 25000 });
  await frame.waitForFunction(() => {
    const bottom = document.getElementById("barBottom");
    const lyr = document.getElementById("bLyr");
    const btn = document.getElementById("dexLyrBtn");
    const inst = document.getElementById("bInst");
    return bottom && lyr && btn && inst
      && bottom.getBoundingClientRect().height > 1
      && lyr.getBoundingClientRect().width > 1
      && btn.getBoundingClientRect().width > 1
      && inst.getBoundingClientRect().width > 1;
  }, null, { timeout: 15000 });
  await frame.waitForTimeout(400);
}

function assertAlign(snap, mode, label) {
  assert.equal(snap.vw, 390, label + " width");
  assert.equal(snap.bottom.h, 50, label + " geo bar height " + JSON.stringify(snap.bottom));
  if (mode === "standalone") {
    assert.ok(snap.nav && snap.nav.h > 1, label + " standalone nav");
    assert.equal(snap.bottom.bottom, snap.nav.y, label + " geo bar flush on nav " + JSON.stringify({ bar: snap.bottom, nav: snap.nav }));
    assert.equal(snap.search.h, 49, label + " top bar height " + JSON.stringify(snap.search));
    assert.equal(snap.geo.y, 56, label + " second row y " + JSON.stringify(snap.geo));
    assert.equal(snap.inst.y, 57, label + " filter y " + JSON.stringify(snap.inst));
    assert.equal(snap.bSearch.y, 0, label + " search button y " + JSON.stringify(snap.bSearch));
  } else {
    assert.equal(snap.slot, true, label + " slot class");
    assert.equal(snap.vh, 796, label + " iframe height " + snap.vh);
    assert.equal(snap.bottom.bottom, snap.vh, label + " geo bar flush on iframe floor " + JSON.stringify(snap.bottom));
    assert.equal(snap.search.h, 49, label + " embed top bar " + JSON.stringify(snap.search));
    assert.equal(snap.geo.y, 56, label + " embed second row y " + JSON.stringify(snap.geo));
    assert.equal(snap.inst.y, 57, label + " embed filter y " + JSON.stringify(snap.inst));
    assert.equal(snap.inst.y >= 55, true, label + " filter top is below the v5 clip");
  }
  assert.equal(snap.globe.y - snap.lyr.bottom, 3, label + " globe to Boundaries gap");
  assert.ok(snap.cf, label + " constituent button");
  assert.equal(snap.lyr.y - snap.cf.bottom, 3, label + " Boundaries to constituent gap");
  assert.equal(snap.cf.y - snap.lyrBtn.bottom, 8, label + " constituent to layer gap");
  assert.equal(snap.inst.overflow, "visible", label + " filter overflow " + snap.inst.overflow);
  assert.equal(snap.inst.w, 48, label + " filter width");
  assert.equal(snap.inst.h, 48, label + " filter height");
  assert.equal(snap.inst.y + 1 >= snap.geo.y, true, label + " filter stays on the second row " + JSON.stringify(snap.inst));
  for (const hit of snap.dividerHits) {
    assert.equal(["barGeo", "barCat", "th2", "instLbl", "instSum", "gqRow", "bInst"].includes(hit), true, label + " hairline stays on the second-row edge at " + JSON.stringify(snap.dividerHits));
  }
  assert.equal(snap.search.right, 390, label + " top bar is full width");
  assert.equal(snap.geo.w, 390, label + " second row is full width");
}

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  args: ["--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
});
try {
  for (const mode of ["standalone", "embed"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    try {
      let frame;
      if (mode === "embed") {
        await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff">
          <div id="v4-dex" style="position:absolute;left:0;right:0;top:0;bottom:48px;overflow:hidden">
            <iframe id="slot" src="http://127.0.0.1:${server.port}/?embed=1" style="position:absolute;inset:0;width:100%;height:100%;border:0;clip-path:polygon(0 0,calc(100% - 68px) 0,calc(100% - 68px) 55px,100% 55px,100% 100%,0 100%)"></iframe>
          </div>
          <button id="hostSearch" aria-label="Search" style="position:absolute;z-index:44;top:4px;right:8px;width:48px;height:48px;border-radius:50%;border:3px solid #fff;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.24)"></button>
          <nav id="v4nav" style="position:fixed;left:0;right:0;bottom:0;height:48px;background:#000"></nav>
        </body></html>`);
        const handle = await page.waitForSelector("#slot");
        frame = await handle.contentFrame();
      } else {
        await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "commit" });
        frame = page.mainFrame();
      }
      await waitReady(frame);
      const snap = await frame.evaluate(MEASURE);
      assertAlign(snap, mode, mode);
      await page.screenshot({ path: join(shots, mode + "-390x844.png") });
      console.log(`${mode}: bar bottom=${snap.bottom.bottom} floor gap=${mode === "standalone" ? snap.nav.y - snap.bottom.bottom : snap.vh - snap.bottom.bottom}; gaps ${snap.globe.y - snap.lyr.bottom}/${snap.lyr.y - snap.cf.bottom}/${snap.cf.y - snap.lyrBtn.bottom}; filter y=${snap.inst.y} overflow=${snap.inst.overflow}; search h=${snap.search.h}; hair ${snap.dividerHits.join(",")}`);
    } finally {
      await page.close();
    }
  }
  console.log("dex361 vote chrome align ok");
} finally {
  await browser.close();
  await server.close();
}
