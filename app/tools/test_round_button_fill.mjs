// dex362: Directory round map buttons use the v4 Vote tab see-through
// white liquid glass fill on standalone and ?embed=1. Unselected buttons
// only; selected / on buttons stay solid black. Right inset stays 8px.
// Top bars stay 49 / 50 with a 7px gap. The standalone bottom place bar
// stays 50px. Embed bottom is 50px.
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
assert.match(css, /html:not\(\.udx-embed\) \{\n  --wlg-body: radial-gradient\(circle farthest-side at 50% 42%, rgba\(255,255,255,\.48\)/);
assert.match(css, /html:not\(\.udx-embed\) body\.d096 #bSearch:not\(\.on\),/);
assert.match(css, /html:not\(\.udx-embed\) body\.d096 #bInst:not\(\.on\),/);
assert.match(css, /html:not\(\.udx-embed\) body\.d096 #bLyr:not\(\.on\):not\(\.typed\),/);
assert.match(css, /html\.udx-embed \{\n  --wlg-body: radial-gradient\(circle farthest-side at 50% 42%, rgba\(255,255,255,\.48\)/);
assert.match(css, /html\.udx-embed body\.d096 #bSearch:not\(\.on\),/);
assert.match(css, /html\.udx-embed body\.d096 #bInst:not\(\.on\),/);
assert.match(css, /html\.udx-embed body\.d096 #bLyr:not\(\.on\):not\(\.typed\),/);
assert.match(css, /background: var\(--wlg-bg\) !important;/);

const WLG = "radial-gradient(circle farthest-side at 50% 42%";

const MEASURE = `(() => {
  const btn = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || r.width < 1 || r.height < 1) return null;
    return {
      on: el.classList.contains("on") || el.classList.contains("typed"),
      bg: s.backgroundColor,
      bgImage: s.backgroundImage,
      opacity: s.opacity,
      inset: Math.round((innerWidth - r.right) * 10) / 10,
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
      dexLyrBtn: btn("dexLyrBtn"),
    },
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

function isSeeThrough(btn) {
  return btn && btn.bg === "rgba(0, 0, 0, 0)" && btn.bgImage.includes(WLG) && btn.opacity === "1";
}

function isSolidWhite(btn) {
  return btn && btn.bg === "rgb(255, 255, 255)" && btn.bgImage === "none" && btn.opacity === "1";
}

function isSolidBlack(btn) {
  return btn && btn.bg === "rgb(0, 0, 0)" && btn.opacity === "1";
}

function assertSnap(snap, embed, label) {
  assert.equal(snap.search.h, embed ? 49 : 49, label + " top bar height " + JSON.stringify(snap.search));
  assert.equal(snap.second.h, 50, label + " second bar height " + JSON.stringify(snap.second));
  assert.equal(snap.gap, 7, label + " gap " + snap.gap);
  assert.equal(snap.bottom.h, 50, label + " bottom place bar height " + JSON.stringify(snap.bottom));
  for (const id of ["bSearch", "bInst", "bGlobe", "bLyr"]) {
    assert.ok(snap.buttons[id], label + " #" + id + " missing");
  }
  if (embed) {
    assert.equal(snap.buttons.bSearch.inset, 8, label + " #bSearch inset");
    assert.equal(snap.buttons.bInst.inset, 8, label + " #bInst inset");
  } else {
    for (const id of ["bSearch", "bInst", "bGlobe", "bLyr"]) {
      assert.equal(snap.buttons[id].inset, 8, label + " #" + id + " right inset " + snap.buttons[id].inset);
    }
  }
  assert.equal(isSeeThrough(snap.buttons.bSearch), true, label + " #bSearch see-through " + JSON.stringify(snap.buttons.bSearch));
  assert.equal(isSeeThrough(snap.buttons.bInst), true, label + " #bInst see-through " + JSON.stringify(snap.buttons.bInst));
  assert.equal(isSeeThrough(snap.buttons.bLyr), true, label + " #bLyr see-through " + JSON.stringify(snap.buttons.bLyr));
  if (snap.buttons.bGlobe.on) {
    assert.equal(isSolidBlack(snap.buttons.bGlobe), true, label + " #bGlobe.on stays black " + JSON.stringify(snap.buttons.bGlobe));
  } else {
    assert.equal(isSeeThrough(snap.buttons.bGlobe), true, label + " #bGlobe see-through " + JSON.stringify(snap.buttons.bGlobe));
  }
  if (snap.buttons.dexLyrBtn) {
    if (snap.buttons.dexLyrBtn.on) {
      assert.equal(isSolidBlack(snap.buttons.dexLyrBtn), true, label + " #dexLyrBtn.on stays black " + JSON.stringify(snap.buttons.dexLyrBtn));
    } else {
      assert.equal(isSeeThrough(snap.buttons.dexLyrBtn), true, label + " #dexLyrBtn see-through " + JSON.stringify(snap.buttons.dexLyrBtn));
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
        const fills = ids.map((id) => id + "=" + snap.buttons[id].bg + (snap.buttons[id].bgImage === "none" ? "" : " glass")).join(" ");
        console.log(`${label}: ${fills}; globe on=${snap.buttons.bGlobe.on}; top h=${snap.search.h}; second h=${snap.second.h} gap=${snap.gap}; bottom h=${snap.bottom.h}`);
      } finally {
        await page.close();
      }
    }
  }
  console.log("dex362 round button fill ok");
} finally {
  await browser.close();
  await server.close();
}
