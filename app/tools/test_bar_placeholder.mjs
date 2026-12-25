// dex362: the search row never shows an institution logo. The 30px gutter
// holds the Vote grid icon, and the closed label is All. A selected
// logo is on #th2. The place bar (#th3) keeps a solid black geographic silhouette.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openPage, startServer } from "./udx_page.mjs";

const MCD = "/img/logos/mcdonalds-golden-arches.svg";
const HOUSE = "M3 21h18";
const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
assert.match(app, /Qo="dex362"/);

const server = await startServer();
const page = await openPage(server.port, { find: false });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function bars() {
  return page.evaluate(`(() => {
    const slot = (id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      const img = el.querySelector("img");
      const before = getComputedStyle(el, "::before").content;
      return {
        d: getComputedStyle(el).display,
        w: r.width,
        h: r.height,
        html: el.innerHTML,
        src: img ? img.getAttribute("src") : "",
        svg: !!el.querySelector("svg"),
        before,
      };
    };
    const x = (id) => document.getElementById(id).getBoundingClientRect().x;
    return {
      srch: document.body.classList.contains("srchfs"),
      list: document.body.classList.contains("listv"),
      search: document.getElementById("vtitle").textContent,
      ph: document.getElementById("dq").placeholder,
      place: document.getElementById("gq").placeholder,
      name: (document.querySelector("#vtitle .udxBarLab") || document.getElementById("instSum")).textContent,
      geo: document.getElementById("instSum").textContent,
      vx: x("vtitle"),
      ix: x("instLbl"),
      th1: slot("th1"),
      th2: slot("th2"),
      th3: slot("th3"),
    };
  })()`);
}

try {
  await page.evaluate(`document.getElementById("bBack").click()`);
  await sleep(50);
  const empty = await bars();
  assert.equal(empty.srch, false);
  assert.equal(empty.list, false);
  assert.equal(empty.search, "All");
  assert.equal(empty.ph, "[select institution]");
  assert.equal(empty.name, "All");
  assert.equal(empty.geo, "United States");
  assert.equal(empty.th1.svg, true);
  assert.equal(empty.th1.src, "");
  assert.equal(empty.th1.html.includes("udx-grid"), true);
  assert.equal(empty.th1.html.includes(HOUSE), false);
  assert.equal(empty.th1.before, "none");
  assert.equal(empty.th1.d, "flex");
  assert.equal(empty.th1.w, 30);
  assert.equal(empty.th2.svg, false);
  assert.equal(empty.th2.src, "/img/flags/US.png");
  assert.equal(empty.th2.html.includes(HOUSE), false);
  assert.equal(empty.th2.before, "none");
  assert.equal(empty.th2.d, "flex");
  assert.equal(empty.th2.w, 30);
  assert.ok(Math.abs(empty.vx - 52) < 1, `search label x ${empty.vx}`);
  assert.ok(Math.abs(empty.ix - 52) < 1, `institution label x ${empty.ix}`);
  assert.equal(empty.place, "United States");
  assert.ok(empty.th3.w > 0, "place bar keeps the United States icon");
  assert.equal(empty.th3.html.includes(HOUSE), false);
  assert.ok(empty.th3.svg || empty.th3.src.includes("/img/"), empty.th3.html.slice(0, 120));

  await page.evaluate(`__udxEt("42")`);
  let pa = null;
  for (let i = 0; i < 30; i++) {
    pa = await bars();
    if (pa.place === "Pennsylvania" && pa.th3.svg && !pa.th3.src) break;
    await sleep(100);
  }
  assert.equal(pa.place, "Pennsylvania");
  assert.equal(pa.th3.src, "");
  assert.equal(pa.th3.html.includes("stateflags") || pa.th3.html.includes("/img/flags/"), false);
  assert.ok(pa.th3.svg, "place bar shows the state silhouette");
  assert.ok(pa.th3.w > 0, "place bar shows the state silhouette");
  assert.equal(pa.th1.src, "");
  assert.equal(pa.th1.w, 30);

  await page.evaluate(`__udxRe("wikidata:Q38076")`);
  let picked = null;
  for (let i = 0; i < 50; i++) {
    picked = await bars();
    if (picked.name === "McDonald's" && picked.list && !picked.th1.src) break;
    await sleep(100);
  }
  assert.equal(picked.name, "McDonald's");
  assert.equal(picked.list, true, "directory list");
  assert.equal(picked.th1.src, "");
  assert.equal(picked.th1.html.includes("<img"), false, "search bar has no logo while the institution row shows it");
  await page.evaluate(`__udxSheet(false); document.getElementById("bBack").click()`);
  await sleep(80);
  const on = await bars();
  assert.equal(on.name, "McDonald's");
  assert.equal(on.geo, "Pennsylvania");
  assert.equal(on.srch, false);
  assert.equal(on.list, false);
  assert.equal(on.th1.src, "");
  assert.equal(on.th1.html.includes("<img"), false, "collapsed search row leaked the logo");
  assert.notEqual(on.th2.src, MCD, "collapsed geo row kept the institution logo");
  assert.equal(/stateflags|\/img\/flags\//.test(on.th2.src + on.th2.html), true, "collapsed geo row shows the place flag " + on.th2.src);
  assert.equal(on.th1.w, 30);
  assert.equal(on.th2.w, 30);

  console.log("dex362 bar slots: #th1 holds the grid icon; #th2 holds the logo; the place bar keeps the state silhouette");
} finally {
  await page.close();
  await server.close();
}
