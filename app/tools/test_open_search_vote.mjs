// dex349: Directory open search field matches the v4 Vote tab.
// Vote's bordered field is (12, 10) 310x44 on mobile 390x844 and
// (12, 10) 1360x44 on desktop 1440x900. Standalone, full-height
// ?embed=1, and the Directory slot all use that box on mobile and
// desktop. Closed search button, top row, Institution row, Boundaries,
// globe, bottom Geo bar, and Bubbles stay. Vote-counting buttons
// (Time, Winning margin, %) are not copied.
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

assert.match(app, /Qo="dex349"/);
assert.match(html, /<!-- dex349 -->/);
assert.match(css, /\/\* dex348: Directory open search field matches the v4 Vote tab\./);
assert.match(css, /html body\.d096\.srchfs #barSearch > #qWrap \{\n  position: absolute !important;\n  left: calc\(12px \+ var\(--sal\)\) !important;\n  top: 10px !important;/);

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
  const th3 = document.getElementById("th3");
  const svg = th3 && th3.querySelector("svg");
  const path = svg && svg.querySelector("path");
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    slot: document.documentElement.classList.contains("udx-embed-slot"),
    open: document.body.classList.contains("srchfs"),
    q: box(document.getElementById("q")),
    placeholder: (document.getElementById("q") || {}).placeholder || "",
    outline: (() => {
      const el = document.getElementById("q");
      if (!el) return "";
      const cs = getComputedStyle(el);
      return cs.outlineStyle + " " + cs.outlineWidth + " " + cs.outlineColor;
    })(),
    focused: document.activeElement && document.activeElement.id === "q",
    wrap: box(document.getElementById("qWrap")),
    search: box(document.getElementById("bSearch")),
    inst: box(document.getElementById("bInst")),
    lyr: box(document.getElementById("bLyr")),
    bottom: box(document.getElementById("barBottom")),
    globe: box(document.getElementById("bGlobe")),
    fill: path ? getComputedStyle(path).fill : "",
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
    const btn = document.getElementById("bSearch");
    return btn && btn.getBoundingClientRect().width > 1;
  }, null, { timeout: 10000 });
}

function assertClosed(snap, view, mode, label) {
  const wantX = view.w === 390 ? 334 : 1384;
  const fullEmbed = mode === "embed";
  const wantBarY = fullEmbed ? view.h - 50 : (view.h === 844 ? 742 : 798);
  assert.equal(snap.search.x, wantX, label + " closed search x " + JSON.stringify(snap.search));
  assert.equal(snap.search.y, 4, label + " closed search y " + JSON.stringify(snap.search));
  assert.equal(snap.search.w, 48, label + " closed search w " + JSON.stringify(snap.search));
  assert.equal(snap.search.h, 48, label + " closed search h " + JSON.stringify(snap.search));
  assert.equal(snap.inst.y, 57, label + " Institution row y stayed " + JSON.stringify(snap.inst));
  assert.equal(snap.lyr.y, wantBarY - 50, label + " Boundaries y stayed " + JSON.stringify(snap.lyr));
  assert.equal(snap.bottom.y, wantBarY, label + " place bar y stayed " + JSON.stringify(snap.bottom));
  assert.equal(snap.bottom.h, 50, label + " place bar h stayed " + JSON.stringify(snap.bottom));
  assert.equal(snap.globe.y, wantBarY + 1, label + " globe y stayed " + JSON.stringify(snap.globe));
}

function assertOpen(snap, view, label) {
  const wantW = view.w === 390 ? 310 : 1360;
  const wantX = view.w === 390 ? 334 : 1384;
  assert.equal(snap.open, true, label + " search is open");
  assert.equal(snap.q.x, 12, label + " open search x " + JSON.stringify(snap.q));
  assert.equal(snap.q.y, 10, label + " open search y " + JSON.stringify(snap.q));
  assert.equal(snap.q.w, wantW, label + " open search w " + JSON.stringify(snap.q));
  assert.equal(snap.q.h, 44, label + " open search h " + JSON.stringify(snap.q));
  assert.equal(snap.wrap.x, 12, label + " open wrap x " + JSON.stringify(snap.wrap));
  assert.equal(snap.wrap.y, 10, label + " open wrap y " + JSON.stringify(snap.wrap));
  assert.equal(snap.wrap.w, wantW, label + " open wrap w " + JSON.stringify(snap.wrap));
  assert.equal(snap.wrap.h, 44, label + " open wrap h " + JSON.stringify(snap.wrap));
  assert.equal(snap.search.x, wantX, label + " open search button x stayed " + JSON.stringify(snap.search));
  assert.equal(snap.search.y, 4, label + " open search button y stayed " + JSON.stringify(snap.search));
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
        const closed = await frame.evaluate(MEASURE);
        assert.equal(closed.embed, mode !== "standalone", label + " embed class");
        if (mode === "slot") assert.equal(closed.slot, true, label + " slot class");
        assertClosed(closed, view, mode, label);
        await frame.locator("#bSearch").click();
        await frame.waitForFunction(() => document.body.classList.contains("srchfs"), null, { timeout: 8000 });
        await frame.locator("#q").focus();
        const opened = await frame.evaluate(MEASURE);
        assert.equal(opened.placeholder, "Search", label + " placeholder " + opened.placeholder);
        assert.equal(opened.focused, true, label + " open search is focused");
        assert.match(opened.outline, /^auto 1px rgb\(16, 16, 16\)$/, label + " focused outline " + opened.outline);
        assertOpen(opened, view, label);
        console.log(`${label}: open search (${opened.q.x}, ${opened.q.y}) ${opened.q.w}x${opened.q.h}; closed button (${closed.search.x}, ${closed.search.y})`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex349 open search vote align ok");
} finally {
  await browser.close();
  await server.close();
}
