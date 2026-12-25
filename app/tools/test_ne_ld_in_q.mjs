// dex350: #q finds Nebraska legislative districts by the same LD aliases #gq
// already resolves. Visible district labels stay NE State Senate District N
// in the directory and NE SD-N in geo search.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "./udx_page.mjs";

const require = createRequire(new URL("../qa/package.json", import.meta.url));
const { chromium } = require("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex350"/);
assert.match(html, /<!-- dex350 -->/);
assert.match(app, /function udxNeLdAlias\(/);
assert.equal(app.includes('g=t==="sldu"?"SD":"HD"'), true);

const qCases = [
  ["NE LD-01", "sldu:31001", /District 1(?!\d)/],
  ["NE LD-1", "sldu:31001", /District 1(?!\d)/],
  ["legislative district 5", "sldu:31005", /District 5(?!\d)/],
  ["Nebraska legislative district 5", "sldu:31005", /District 5(?!\d)/],
  ["NE LD 12", "sldu:31012", /District 12(?!\d)/],
  ["LD-1", "sldu:31001", /District 1(?!\d)/],
];

const gqCases = [
  ["LD-1", "sldu:31001", "NE SD-01"],
  ["NE LD-01", "sldu:31001", "NE SD-01"],
  ["legislative district 5", "sldu:31005", "NE SD-05"],
];

const server = await startServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("pageerror", (err) => errors.push(String(err && err.message || err)));
page.on("console", (msg) => {
  if (msg.type() === "error" && !/^Failed to load resource:/.test(msg.text())) errors.push(msg.text());
});
page.on("response", (res) => {
  if (res.status() < 400) return;
  const path = new URL(res.url()).pathname;
  if (res.status() === 404 && (path.startsWith("/img/shapes/") || path === "/img/cand/fallback.json")) return;
  errors.push(res.status() + " " + path);
});

try {
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });

  for (const [q, id, label] of qCases) {
    const hit = await page.evaluate(async ({ q, id }) => {
      const b = document.getElementById("bSearch");
      if (b) b.click();
      const box = document.getElementById("q");
      box.focus();
      box.value = q;
      box.dispatchEvent(new InputEvent("input", { bubbles: true, data: q, inputType: "insertText" }));
      const t0 = Date.now();
      let rows = [];
      while (Date.now() - t0 < 15000) {
        rows = [...document.querySelectorAll("#list li")].map((el) => ({
          id: el.dataset.id || "",
          t: (el.innerText || "").replace(/\s+/g, " ").trim(),
        }));
        if (rows.some((r) => r.id === id)) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      return {
        q: box.value,
        count: (document.getElementById("count") || {}).textContent || "",
        rows,
      };
    }, { q, id });
    const row = hit.rows.find((r) => r.id === id);
    assert.ok(row, q + " missing " + id + " " + JSON.stringify({ count: hit.count, rows: hit.rows.slice(0, 8) }));
    assert.equal(hit.q, q, q + " query edited");
    assert.match(row.t, label, q + " label " + row.t);
    assert.doesNotMatch(row.t, /NE LD/);
    if (q === "LD-1") {
      assert.ok(hit.rows.some((r) => r.id.startsWith("postal:gb:LD1")), "LD-1 postal rows missing " + JSON.stringify(hit.rows.slice(0, 6)));
    }
  }

  for (const [q, id, label] of gqCases) {
    const hit = await page.evaluate(async ({ q, id }) => {
      const gq = document.getElementById("gq");
      gq.focus();
      gq.value = q;
      gq.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: q }));
      const t0 = Date.now();
      let rows = [];
      while (Date.now() - t0 < 15000) {
        rows = [...document.querySelectorAll("#geoMenu .mi, #geofsList .mi")].map((el) => ({
          k: el.dataset.k || "",
          t: (el.innerText || "").replace(/\s+/g, " ").trim(),
        }));
        if (rows.some((r) => r.k === id)) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      return { q: gq.value, rows };
    }, { q, id });
    const row = hit.rows.find((r) => r.k === id);
    assert.ok(row, "#gq " + q + " missing " + id + " " + JSON.stringify(hit.rows.slice(0, 6)));
    assert.equal(hit.q, q);
    assert.match(row.t, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.doesNotMatch(row.t, /NE LD/);
  }

  assert.deepEqual(errors, [], "page errors " + JSON.stringify(errors));
  console.log("dex350 NE LD in #q: " + qCases.map(([q, id]) => q + "→" + id).join(" | "));
} finally {
  await browser.close();
  await server.close();
}
