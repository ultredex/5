// dex362: Directory bottom Geo field matches the v4 Vote tab.
// Vote's United States silhouette is 30x22 at x=12. The place name
// starts at x=52, 16px, weight 400, rgb(17, 17, 17). Standalone,
// ?embed=1, and the Directory slot all use that slot on mobile and
// desktop. The icon stays a solid black geographic silhouette.
// Search, top row, Institution row, and Bubbles stay. Full-height
// ?embed=1 opened directly moves the place bar, globe, and Boundaries
// down together so the bar sits on the page floor. Standalone and the
// Directory slot keep Vote's place-bar top. Vote-counting buttons are
// not copied.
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
assert.match(css, /\/\* dex348: Directory bottom Geo field matches the v4 Vote tab\./);
assert.match(css, /html body\.d096 #barBottom \{\n  gap: 10px !important;/);
assert.match(css, /html body\.d096 #gq \{\n  padding-left: 0 !important;\n  font-size: 16px !important;/);

const MEASURE = `(() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.x * 10) / 10,
      y: Math.round(r.y * 10) / 10,
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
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
  const ph = getComputedStyle(gq, "::placeholder");
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    slot: document.documentElement.classList.contains("udx-embed-slot"),
    icon: box(svg),
    th3: box(th3),
    textX: textX(gq),
    placeholder: gq.placeholder,
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    color: cs.color,
    phWeight: ph.fontWeight,
    phColor: ph.color,
    fill: path ? getComputedStyle(path).fill : "",
    star: !!(svg && svg.querySelector("polygon")),
    globeIcon: !!(svg && svg.querySelector("circle") && !path),
    search: box(document.getElementById("bSearch")),
    inst: box(document.getElementById("bInst")),
    lyr: box(document.getElementById("bLyr")),
    bottom: box(document.getElementById("barBottom")),
    globe: box(document.getElementById("bGlobe")),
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
    const svg = document.querySelector("#th3 svg");
    const gq = document.getElementById("gq");
    return svg && svg.getBoundingClientRect().width > 0 && gq && gq.placeholder === "United States";
  }, null, { timeout: 10000 });
}

function assertVote(snap, view, label) {
  const wantX = view.w === 390 ? 334 : 1384;
  const fullEmbed = snap.embed && !snap.slot;
  const wantBarY = fullEmbed ? view.h - 50 : (view.h === 844 ? 746 : 802);
  const wantGlobeY = wantBarY + 1;
  const wantLyrY = wantBarY - 50;
  assert.equal(snap.placeholder, "United States", label + " placeholder " + snap.placeholder);
  assert.equal(snap.icon.x, 12, label + " Geo icon x " + JSON.stringify(snap.icon));
  assert.equal(snap.icon.w, 30, label + " Geo icon w " + JSON.stringify(snap.icon));
  assert.equal(snap.icon.h, 22, label + " Geo icon h " + JSON.stringify(snap.icon));
  assert.equal(snap.textX, 52, label + " Geo text x " + snap.textX);
  assert.equal(snap.fontSize, "16px", label + " Geo font " + snap.fontSize);
  assert.equal(snap.fontWeight, "400", label + " Geo weight " + snap.fontWeight);
  assert.equal(snap.color, "rgb(17, 17, 17)", label + " Geo color " + snap.color);
  assert.equal(snap.phWeight, "400", label + " placeholder weight " + snap.phWeight);
  assert.match(snap.fill, /^rgb\((\d+), (\d+), (\d+)\)$/, label + " silhouette fill " + snap.fill);
  const rgb = snap.fill.match(/\d+/g).map(Number);
  assert.ok(rgb.every((n) => n <= 17), label + " silhouette stays solid black " + snap.fill);
  assert.equal(snap.star, false, label + " United States icon has no star");
  assert.equal(snap.search.x, wantX, label + " search x stayed " + JSON.stringify(snap.search));
  assert.equal(snap.search.y, 0, label + " search y stayed " + JSON.stringify(snap.search));
  assert.equal(snap.inst.y, snap.embed ? 57 : 57, label + " Institution row y stayed " + JSON.stringify(snap.inst));
  assert.equal(snap.lyr.x, wantX, label + " Boundaries x stayed " + JSON.stringify(snap.lyr));
  assert.equal(snap.lyr.y, wantLyrY, label + " Boundaries y stayed " + JSON.stringify(snap.lyr));
  assert.equal(snap.bottom.y, wantBarY, label + " place bar y stayed " + JSON.stringify(snap.bottom));
  assert.equal(snap.bottom.h, 50, label + " place bar h stayed " + JSON.stringify(snap.bottom));
  assert.equal(snap.globe.x, wantX, label + " globe x stayed " + JSON.stringify(snap.globe));
  assert.equal(snap.globe.y, wantGlobeY, label + " globe y stayed " + JSON.stringify(snap.globe));
  assert.equal(snap.globe.w, 48, label + " globe w stayed " + JSON.stringify(snap.globe));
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
        console.log(`${label}: icon x=${snap.icon.x} ${snap.icon.w}x${snap.icon.h}; text x=${snap.textX} ${snap.fontSize}/${snap.fontWeight} ${snap.color}; fill ${snap.fill}; globe (${snap.globe.x}, ${snap.globe.y})`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 bottom Geo field vote align ok");
} finally {
  await browser.close();
  await server.close();
}
