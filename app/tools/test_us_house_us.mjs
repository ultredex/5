// dex362: US House follows v4. On the United States view, v4 draws
// congressional district lines. Ultredex keeps its per-state us-cd-119
// files, and those files load for every state in view even below zoom 7
// with 10 or more states on screen. School districts still load. State
// house now loads us-sldl-2024 the same way. State senate still collapses
// to the state outline at that view.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
assert.match(app, /Qo="dex362"/);
const start = app.indexOf("var bndCap=");
const end = app.indexOf("function ad(", start);
assert.ok(start > 0 && end > start, "viewport boundary loader missing");
const src = app.slice(start, end);
assert.match(src, /plan!=="us-cd-119"/);
assert.match(src, /plan!=="us-school-unified-2024"/);

const many = ["42", "36", "39", "34", "10", "11", "12", "13", "15", "16", "17", "18"];
const boxes = Object.fromEntries(many.map((k, i) => [k, [-90 + i, 30, -80 + i, 45]]));

const draws = [];
const calls = [];
let zoom = 4;
const box = { w: -125, s: 24, e: -67, n: 50 };

function fcFor(rel) {
  const st = /\/(\d{2})(?:\.|$)/.exec(rel);
  const k = st ? st[1] + "001" : "state";
  return {
    type: "FeatureCollection",
    features: [{ type: "Feature", properties: { k, n: rel }, geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } }],
  };
}

const sandbox = {
  boundsClear() {},
  draws, calls,
  i: { gs: "", gc: "", gd: "", gl: "", open: "" },
  C: { cur: "ushouse", on: true },
  Xb: { ushouse: "us-cd-119", statehouse: "us-sldl-2024", senate: "us-sldu-2024", schools: "us-school-unified-2024", towns: "us-place-2024", postal: "us-zcta-2024" },
  Mn: () => !sandbox.C.cur,
  T: new Map(),
  x: {
    getZoom: () => zoom,
    getBounds: () => ({ getWest: () => box.w, getSouth: () => box.s, getEast: () => box.e, getNorth: () => box.n }),
    removeLayer() {},
    createPane() { return { style: {} }; },
    getPane() { return { style: {} }; },
  },
  Ve: null,
  ue: null,
  pi: 0,
  Zr: new Map(),
  Kr: null,
  $: { geo: {}, cc: null },
  window: {},
  document: {
    getElementById() { return null; },
    createElement() { return { id: "", hidden: true, textContent: "", style: {} }; },
    head: { appendChild() {} },
    body: { dataset: {}, appendChild() {} },
  },
  L: {
    geoJSON(fc) {
      draws.push({ keys: fc.features.map((f) => f.properties.k), n: fc.features.length });
      return { _fc: fc, addTo() { return this; } };
    },
  },
  St: () => Promise.resolve(),
  setTimeout, clearTimeout,
  A(rel) {
    calls.push(rel);
    return Promise.resolve(fcFor(rel));
  },
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox);

function reset(states) {
  draws.length = 0;
  calls.length = 0;
  sandbox.bndCache.clear();
  sandbox.bndLayers.clear();
  sandbox.ue = null;
  sandbox.Ve = null;
  sandbox.i.gs = "";
  sandbox.i.gc = "";
  sandbox.i.gd = "";
  sandbox.i.gl = "";
  sandbox.i.open = "";
  zoom = 4;
  box.w = -125; box.s = 24; box.e = -67; box.n = 50;
  sandbox.T = new Map();
  sandbox.$.geo = { "us-state-2024/us": "geo/us-state-2024/us.json.gz" };
  for (const k of states) {
    sandbox.T.set(k, { k, b: boxes[k] });
    sandbox.$.geo["us-school-unified-2024/" + k] = "geo/us-school-unified-2024/" + k + ".json.gz";
    sandbox.$.geo["us-cd-119/" + k] = "geo/us-cd-119/" + k + ".json.gz";
    sandbox.$.geo["us-sldl-2024/" + k] = "geo/us-sldl-2024/" + k + ".json.gz";
    sandbox.$.geo["us-sldu-2024/" + k] = "geo/us-sldu-2024/" + k + ".json.gz";
  }
}

reset(many);
sandbox.C.cur = "ushouse";
await sandbox.rd();
assert.equal(calls.includes("geo/us-state-2024/us.json.gz"), false, "US House view does not swap in the state outline file");
assert.deepEqual(
  calls.filter((r) => r.includes("us-cd-119")).map((r) => r.match(/(\d{2})\.json/)[1]).sort(),
  many.slice().sort(),
  "US House view loads every state congressional file in view",
);
assert.equal(draws.length, many.length, "each visible state draws its congressional districts");
assert.ok(sandbox.ue && sandbox.ue.features.length >= many.length, "congressional features stay available after the US draw");

reset(many);
sandbox.C.cur = "schools";
await sandbox.rd();
assert.equal(calls.includes("geo/us-state-2024/us.json.gz"), false, "US school view does not swap in the state outline file");
assert.deepEqual(
  calls.filter((r) => r.includes("us-school-unified-2024")).map((r) => r.match(/(\d{2})\.json/)[1]).sort(),
  many.slice().sort(),
  "US school view still loads every state school file in view",
);

reset(many);
sandbox.C.cur = "statehouse";
await sandbox.rd();
assert.deepEqual(calls.slice().sort(), many.map((k) => "geo/us-sldl-2024/" + k + ".json.gz").sort(), "state house loads every state house file below zoom 7");

reset(many);
sandbox.C.cur = "senate";
await sandbox.rd();
assert.deepEqual(calls, ["geo/us-state-2024/us.json.gz"], "state senate still uses the state outline below zoom 7");

reset(["42"]);
sandbox.i.gs = "42";
zoom = 7;
sandbox.C.cur = "ushouse";
await sandbox.rd();
assert.deepEqual(calls, ["geo/us-cd-119/42.json.gz"], "one selected state still loads that state's congressional file");

console.log("dex362 US House: US view loads every state congressional file; school districts still load; state house loads state house files");
