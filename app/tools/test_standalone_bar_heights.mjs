// dex362: standalone Directory top rows match ?embed=1 and the v4 Vote tab.
// Search bar h=49, second row y=56 h=50, gap 7, on mobile and desktop.
// ?embed=1 already had those heights and stays unchanged. Standalone bottom
// place bar is 50px on standalone and ?embed=1.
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
assert.match(css, /html:not\(\.udx-embed\) body\.d096 #barSearch \{\n  height: 49px !important;/);
assert.match(css, /html:not\(\.udx-embed\) body\.d096 #barGeo,\nhtml:not\(\.udx-embed\) body\.d096 #barCat \{\n  height: 50px !important;/);
assert.match(css, /top: calc\(var\(--sat\) \+ 56px\) !important;/);
assert.match(css, /html\.udx-embed body\.d096 #barSearch \{\n  top: 0 !important;\n  height: calc\(49px \+ var\(--sat\)\) !important;/);
assert.match(css, /body\.d096\{--bar: 64px;--gap: 12px;/);
assert.equal(css.includes("html.udx-embed body.d096 #barSearch {\n  height: 49px !important;"), false, "embed search height rule stays the dex325 form");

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
  return {
    embed: document.documentElement.classList.contains("udx-embed"),
    search,
    second,
    geo,
    cat,
    bottom: box("barBottom"),
    gap: search && second ? Math.round((second.y - search.bottom) * 10) / 10 : null,
    sil: !!(svg && svg.getBoundingClientRect().width > 0),
    fill,
    sat: getComputedStyle(document.documentElement).getPropertyValue("--sat").trim(),
  };
})()`;

async function waitReady(page, label) {
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1", null, { timeout: 20000 });
  await page.waitForFunction(() => {
    const search = document.getElementById("barSearch");
    const geo = document.getElementById("barGeo");
    const svg = document.querySelector("#th3 svg");
    return search && geo && search.getBoundingClientRect().height > 1 && svg && svg.getBoundingClientRect().width > 0;
  }, null, { timeout: 10000 });
}

function assertBars(snap, label) {
  const embed = snap.embed;
  assert.equal(snap.search.h, embed ? 49 : 49, label + " top bar height " + JSON.stringify(snap.search));
  assert.equal(snap.search.y, 0, label + " top bar y " + JSON.stringify(snap.search));
  assert.equal(snap.second.h, 50, label + " second bar height " + JSON.stringify(snap.second));
  assert.equal(snap.second.y, embed ? 56 : 56, label + " second bar y " + JSON.stringify(snap.second));
  assert.equal(snap.second.bottom, 106, label + " second bar end " + JSON.stringify(snap.second));
  assert.equal(snap.gap, 7, label + " gap " + snap.gap);
  assert.equal(snap.bottom && snap.bottom.h, 50, label + " bottom bar height " + JSON.stringify(snap.bottom));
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
        await waitReady(page, label);
        const snap = await page.evaluate(MEASURE);
        assert.equal(snap.embed, embed, label + " embed class");
        assertBars(snap, label);
        console.log(`${label}: top y=${snap.search.y} h=${snap.search.h}; second y=${snap.second.y} h=${snap.second.h} end=${snap.second.bottom} gap=${snap.gap}; bottom h=${snap.bottom.h}`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 standalone bar heights ok");
} finally {
  await browser.close();
  await server.close();
}
