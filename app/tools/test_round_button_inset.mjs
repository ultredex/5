// dex362: standalone Directory round map buttons sit 8px from the right
// edge, matching the v4 Vote tab, on mobile and desktop. ?embed=1 already
// uses that inset on the top-row buttons and stays unchanged. Top bars stay
// 49 / 50 with a 7px gap. The standalone bottom place bar stays 50px.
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
assert.match(css, /html:not\(\.udx-embed\) \{\n  --udx-inset: calc\(8px \+ var\(--sar, 0px\)\);/);
assert.match(css, /html:not\(\.udx-embed\) body\.d096 \{\n  --fabRight: calc\(8px \+ var\(--sar\)\);/);
assert.equal(css.includes("html.udx-embed {\n  --udx-inset: calc(8px + var(--sar, 0px));"), false, "embed --udx-inset stays unchanged");
assert.match(app, /--udx-inset:calc\(10px \+ var\(--sar, 0px\)\)/);

const MEASURE = `(() => {
  const btn = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || r.width < 1 || r.height < 1) return null;
    return {
      x: Math.round(r.x * 10) / 10,
      y: Math.round(r.y * 10) / 10,
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      right: Math.round(r.right * 10) / 10,
      inset: Math.round((innerWidth - r.right) * 10) / 10,
      bg: s.backgroundColor,
    };
  };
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
    bottom: box("barBottom"),
    gap: search && second ? Math.round((second.y - search.bottom) * 10) / 10 : null,
    sil: !!(svg && svg.getBoundingClientRect().width > 0),
    fill,
    buttons: {
      bSearch: btn("bSearch"),
      bInst: btn("bInst"),
      bGlobe: btn("bGlobe"),
      bLyr: btn("bLyr"),
    },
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

function assertInset(btn, want, label) {
  assert.ok(btn, label + " missing");
  assert.equal(btn.inset, want, label + " right inset " + JSON.stringify(btn));
}

function assertSnap(snap, embed, label) {
  assert.equal(snap.search.h, embed ? 49 : 49, label + " top bar height " + JSON.stringify(snap.search));
  assert.equal(snap.second.h, 50, label + " second bar height " + JSON.stringify(snap.second));
  assert.equal(snap.gap, 7, label + " gap " + snap.gap);
  assert.equal(snap.bottom.h, 50, label + " bottom place bar height " + JSON.stringify(snap.bottom));
  if (embed) {
    assertInset(snap.buttons.bSearch, 8, label + " #bSearch");
    assertInset(snap.buttons.bInst, 8, label + " #bInst");
    assertInset(snap.buttons.bGlobe, 8, label + " #bGlobe");
    assertInset(snap.buttons.bLyr, 8, label + " #bLyr");
  } else {
    for (const id of ["bSearch", "bInst", "bGlobe", "bLyr"]) {
      assertInset(snap.buttons[id], 8, label + " #" + id);
    }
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
        const ids = ["bSearch", "bInst", "bGlobe", "bLyr"];
        const insets = ids.map((id) => id + "=" + snap.buttons[id].inset).join(" ");
        console.log(`${label}: ${insets}; top h=${snap.search.h}; second h=${snap.second.h} gap=${snap.gap}; bottom h=${snap.bottom.h}`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 round button right inset ok");
} finally {
  await browser.close();
  await server.close();
}
