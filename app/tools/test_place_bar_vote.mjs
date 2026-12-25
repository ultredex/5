// dex362: Directory bottom place bar and globe match the v4 Vote tab.
// Vote's visible place bar is 50px tall, top y=742 mobile / 798 desktop.
// Globe is 48x48 at y=743 / 799, 8px from the right. Standalone keeps
// that slot above the bottom nav. Full-height ?embed=1 opened directly
// seats the bar on the page floor, and Boundaries and the globe move
// down with it. Search button, second row, and round-button fills stay.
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
assert.match(css, /html\.udx-embed body\.d096 #barBottom,\nhtml\.udx-embed body\.d096\.listv\.sheeton:not\(\.locopen\):not\(\.fltfs\):not\(\.srchfs\):not\(\.geofs\) #barBottom \{\n  padding-right: calc\(8px \+ var\(--sar, 0px\)\) !important;/);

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
  const th3 = document.getElementById("th3");
  const svg = th3 && th3.querySelector("svg");
  const path = svg && svg.querySelector("path");
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    bottom: box("barBottom"),
    globe: box("bGlobe"),
    search: box("bSearch"),
    inst: box("bInst"),
    lyr: box("bLyr"),
    nav: box("navTabs"),
    sil: !!(svg && svg.getBoundingClientRect().width > 0),
    fill: path ? getComputedStyle(path).fill : "",
    vw: innerWidth,
    vh: innerHeight,
  };
})()`;

async function waitReady(page) {
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1", null, { timeout: 20000 });
  await page.waitForFunction(() => {
    const bottom = document.getElementById("barBottom");
    const globe = document.getElementById("bGlobe");
    const svg = document.querySelector("#th3 svg");
    return bottom && globe && bottom.getBoundingClientRect().height > 1 && globe.getBoundingClientRect().width > 1 && svg && svg.getBoundingClientRect().width > 0;
  }, null, { timeout: 10000 });
}

function assertSnap(snap, view, embed, label) {
  const floor = embed ? 0 : 48;
  const wantBarY = view.h - floor - 50;
  const wantGlobeX = view.w === 390 ? 334 : 1384;
  const wantGlobeY = wantBarY + 1;
  const wantLyrY = wantBarY - 50;
  assert.equal(snap.bottom.y, wantBarY, label + " place bar y " + JSON.stringify(snap.bottom));
  assert.equal(snap.bottom.h, 50, label + " place bar h " + JSON.stringify(snap.bottom));
  assert.equal(snap.bottom.bottom, view.h - floor, label + " place bar floor " + JSON.stringify(snap.bottom));
  assert.equal(snap.globe.x, wantGlobeX, label + " globe x " + JSON.stringify(snap.globe));
  assert.equal(snap.globe.y, wantGlobeY, label + " globe y " + JSON.stringify(snap.globe));
  assert.equal(snap.globe.w, 48, label + " globe w " + JSON.stringify(snap.globe));
  assert.equal(snap.globe.h, 48, label + " globe h " + JSON.stringify(snap.globe));
  assert.equal(snap.globe.inset, 8, label + " globe inset " + JSON.stringify(snap.globe));
  assert.equal(snap.search.y, 0, label + " search y stayed " + JSON.stringify(snap.search));
  assert.equal(snap.search.inset, 8, label + " search inset stayed " + JSON.stringify(snap.search));
  assert.equal(snap.inst.y, embed ? 57 : 57, label + " second-row button y stayed " + JSON.stringify(snap.inst));
  if (embed) {
    assert.equal(snap.nav, null, label + " embed has no bottom nav");
    assert.equal(snap.lyr.inset, 8, label + " embed boundary inset " + JSON.stringify(snap.lyr));
    assert.equal(snap.lyr.y, wantLyrY, label + " embed boundary y " + JSON.stringify(snap.lyr));
  } else {
    assert.ok(snap.nav && snap.nav.h > 1, label + " standalone nav present");
    assert.equal(snap.lyr.inset, 8, label + " boundary inset stayed " + JSON.stringify(snap.lyr));
    assert.equal(snap.lyr.y, wantLyrY, label + " standalone boundary y " + JSON.stringify(snap.lyr));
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
        assertSnap(snap, view, embed, label);
        console.log(`${label}: bar y=${snap.bottom.y} h=${snap.bottom.h} bottom=${snap.bottom.bottom}; globe (${snap.globe.x}, ${snap.globe.y}) inset ${snap.globe.inset}; boundary y=${snap.lyr.y} inset ${snap.lyr.inset}`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 place bar vote align ok");
} finally {
  await browser.close();
  await server.close();
}
