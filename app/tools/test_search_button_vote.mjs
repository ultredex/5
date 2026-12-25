// dex362: Directory top-row search button matches the v4 Vote tab.
// Vote's visible search button sits at y=0, 48x48, 8px from the right,
// with a 22px icon. Standalone and ?embed=1 both use that slot on mobile
// and desktop. Second row stays. Place bar and globe now use the Vote slot.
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
assert.match(css, /\/\* dex342: Directory top-row search button matches the v4 Vote tab\./);
assert.match(css, /html body\.d096 #barSearch > #bSearch \{\n  position: relative !important;\n  top: 0 !important;\n  margin-top: 0 !important;\n  align-self: flex-start !important;/);
assert.match(css, /html body\.d096 #barSearch > #bSearch svg \{\n  width: 22px !important;\n  height: 22px !important;\n  max-width: 22px !important;\n  max-height: 22px !important;/);

const MEASURE = `(() => {
  const btn = document.getElementById("bSearch");
  const svg = btn && btn.querySelector("svg");
  const r = btn.getBoundingClientRect();
  const s = svg.getBoundingClientRect();
  const box = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return {
      x: Math.round(b.x * 10) / 10,
      y: Math.round(b.y * 10) / 10,
      w: Math.round(b.width * 10) / 10,
      h: Math.round(b.height * 10) / 10,
      inset: Math.round((innerWidth - b.right) * 10) / 10,
    };
  };
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    search: {
      x: Math.round(r.x * 10) / 10,
      y: Math.round(r.y * 10) / 10,
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      inset: Math.round((innerWidth - r.right) * 10) / 10,
      iconW: Math.round(s.width * 10) / 10,
      iconH: Math.round(s.height * 10) / 10,
    },
    inst: box("bInst"),
    globe: box("bGlobe"),
    lyr: box("bLyr"),
    bottom: box("barBottom"),
    searchBar: box("barSearch"),
  };
})()`;

async function waitReady(page) {
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1", null, { timeout: 20000 });
  await page.waitForFunction(() => {
    const btn = document.getElementById("bSearch");
    const svg = btn && btn.querySelector("svg");
    return btn && svg && btn.getBoundingClientRect().width > 1 && svg.getBoundingClientRect().width > 1;
  }, null, { timeout: 10000 });
}

function assertSearch(snap, view, embed, label) {
  const wantX = view.w === 390 ? 334 : 1384;
  assert.equal(snap.search.x, wantX, label + " search x " + JSON.stringify(snap.search));
  assert.equal(snap.search.y, 0, label + " search y " + JSON.stringify(snap.search));
  assert.equal(snap.search.w, 48, label + " search w " + JSON.stringify(snap.search));
  assert.equal(snap.search.h, 48, label + " search h " + JSON.stringify(snap.search));
  assert.equal(snap.search.inset, 8, label + " search inset " + JSON.stringify(snap.search));
  assert.equal(snap.search.iconW, 22, label + " search icon w " + JSON.stringify(snap.search));
  assert.equal(snap.search.iconH, 22, label + " search icon h " + JSON.stringify(snap.search));
  assert.equal(snap.searchBar.h, embed ? 49 : 49, label + " top bar height " + JSON.stringify(snap.searchBar));
  assert.equal(snap.inst.y, embed ? 57 : 57, label + " second-row button y stayed " + JSON.stringify(snap.inst));
  const floor = embed ? 0 : 48;
  const wantBarY = view.h - floor - 50;
  assert.equal(snap.globe.y, wantBarY + 1, label + " globe y " + JSON.stringify(snap.globe));
  assert.equal(snap.lyr.y, wantBarY - 50, label + " boundary y " + JSON.stringify(snap.lyr));
  assert.equal(snap.bottom.h, 50, label + " place bar height " + JSON.stringify(snap.bottom));
  assert.equal(snap.bottom.y, wantBarY, label + " place bar y " + JSON.stringify(snap.bottom));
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
        assertSearch(snap, view, embed, label);
        console.log(`${label}: search (${snap.search.x}, ${snap.search.y}) ${snap.search.w}x${snap.search.h} inset ${snap.search.inset} icon ${snap.search.iconW}`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 search button vote align ok");
} finally {
  await browser.close();
  await server.close();
}
