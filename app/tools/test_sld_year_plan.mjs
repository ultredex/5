// State House and State Senate boundary plans follow the selected election
// year. A missing year uses the most recent earlier imported plan for that
// state. A later year, including 2024, is not substituted. With no earlier
// plan, that state draws no state legislative lines. The year comes from the
// query the page already reads, or from the parent query when the embed can
// see it. No year picker. Legislative load keys include the year so the
// search path and the loader agree, including the default 2024 case.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
assert.match(app, /Qo="dex350"/);
assert.equal(app.includes("function udxSldYear("), true, "year reader missing");
assert.equal(app.includes("function udxSldPlan("), true, "year plan picker missing");
assert.equal(app.includes("function udxLegKey("), true, "legislative cache key missing");
assert.equal(app.includes('udxLegLoad.has("sldu:"'), false, "search still looks up the old senate key");
assert.equal(app.includes('udxLegLoad.has("sldl:"'), false, "search still looks up the old house key");
assert.match(app, /udxLegLoad\.has\(udxLegKey\("sldu"/);
assert.match(app, /udxLegLoad\.has\(udxLegKey\("sldl"/);
assert.match(app, /udxSldPlan\(t==="sldu"\?"us-sldu-2024":"us-sldl-2024",e\)/);

const helperStart = app.indexOf("function udxLegKind(");
const helperEnd = app.indexOf("function udxSchIndex(", helperStart);
assert.ok(helperStart > 0 && helperEnd > helperStart, "year helpers missing");
const jobStart = app.indexOf("function bndJobs(");
const jobEnd = app.indexOf("async function bndDraw(", jobStart);
assert.ok(jobStart > 0 && jobEnd > jobStart, "bndJobs missing");

function load(search, parentSearch) {
  const sandbox = {
    location: { search },
    window: {},
    URLSearchParams,
    console,
    T: new Map([["42", { a: "PA", n: "Pennsylvania" }], ["34", { a: "NJ", n: "New Jersey" }], ["02", { a: "AK", n: "Alaska" }]]),
    udxOrdW: ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"],
    udxOrdSuf(n) { const t = n % 100, u = n % 10; return n + (t >= 11 && t <= 13 ? "th" : u === 1 ? "st" : u === 2 ? "nd" : u === 3 ? "rd" : "th"); },
    udxLegCat: new Map(),
    udxLegLoad: new Map(),
    bndFine() { return 0; },
    A(rel) {
      return Promise.resolve({
        type: "FeatureCollection",
        features: [{ type: "Feature", properties: { k: "001", n: rel }, geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } }],
      });
    },
    $: {
      geo: {
        "us-sldl-2024/42": "geo/us-sldl-2024/42.json.gz",
        "us-sldl-2024/34": "geo/us-sldl-2024/34.json.gz",
        "us-sldu-2024/42": "geo/us-sldu-2024/42.json.gz",
        "us-sldu-2024/34": "geo/us-sldu-2024/34.json.gz",
        "us-sldl-2020/42": "geo/us-sldl-2020/42.json.gz",
        "us-sldu-2020/42": "geo/us-sldu-2020/42.json.gz",
        "us-sldl-2017/34": "geo/us-sldl-2017/34.json.gz",
        "us-sldu-2017/34": "geo/us-sldu-2017/34.json.gz",
        "us-sldl-2025/34": "geo/us-sldl-2025/34.json.gz",
        "us-sldl-2016/02": "geo/us-sldl-2016/02.json.gz",
        "us-sldl-2020/02": "geo/us-sldl-2020/02.json.gz",
        "us-state-2024/us": "geo/us-state-2024/us.json.gz",
      },
    },
  };
  sandbox.window = sandbox;
  if (parentSearch != null) {
    sandbox.window.parent = { location: { search: parentSearch } };
  } else {
    sandbox.window.parent = sandbox.window;
  }
  vm.createContext(sandbox);
  vm.runInContext(app.slice(helperStart, helperEnd) + app.slice(jobStart, jobEnd), sandbox);
  return sandbox;
}

{
  const s = load("");
  assert.equal(s.udxSldYear(), 2024, "no query keeps 2024");
  assert.equal(s.udxLegKey("sldu", "42"), "sldu:42:2024", "default 2024 cache key includes the year");
  assert.equal(s.udxLegKey("sldl", "42"), "sldl:42:2024");
  assert.equal(s.udxLegPath("sldl", "42"), "us-sldl-2024/42");
  assert.equal(s.udxLegPath("sldu", "42"), "us-sldu-2024/42");
  assert.equal(
    s.bndJobs("us-sldl-2024", 7, ["42"]).jobs.map((j) => j.rel).join(","),
    "geo/us-sldl-2024/42.json.gz",
  );
}

{
  const s = load("?year=2020");
  assert.equal(s.udxSldYear(), 2020);
  assert.equal(s.udxLegKey("sldu", "42"), "sldu:42:2020");
  assert.equal(s.udxLegPath("sldl", "42"), "us-sldl-2020/42", "PA house uses the 2020 plan");
  assert.equal(s.udxLegPath("sldu", "42"), "us-sldu-2020/42", "PA senate uses the 2020 plan");
  assert.equal(s.udxLegPath("sldl", "34"), "us-sldl-2017/34", "NJ house carries the 2017 plan into 2020");
  assert.equal(s.udxLegPath("sldu", "34"), "us-sldu-2017/34", "NJ senate carries the 2017 plan into 2020");
  assert.equal(
    s.bndJobs("us-sldl-2024", 7, ["42", "34"]).jobs.map((j) => j.key).sort().join(","),
    "us-sldl-2017/34,us-sldl-2020/42",
  );
}

{
  const s = load("?time=2017");
  assert.equal(s.udxSldYear(), 2017, "v4 time query selects the year");
  assert.equal(s.udxLegPath("sldl", "34"), "us-sldl-2017/34");
  assert.equal(s.udxLegPath("sldu", "34"), "us-sldu-2017/34");
  assert.equal(s.udxSldPlan("us-sldl-2024", "42"), null, "PA 2017 house has no earlier imported plan");
  assert.equal(s.udxSldPlan("us-sldu-2024", "42"), null, "PA 2017 senate has no earlier imported plan");
  assert.equal(s.udxLegPath("sldl", "42"), "", "PA 2017 draws no house lines");
  assert.equal(s.udxLegPath("sldu", "42"), "", "PA 2017 draws no senate lines");
  assert.equal(
    s.bndJobs("us-sldl-2024", 7, ["42", "34"]).jobs.map((j) => j.key).join(","),
    "us-sldl-2017/34",
    "a state with no earlier plan is omitted",
  );
}

{
  const s = load("?year=2016");
  assert.equal(s.udxLegPath("sldl", "02"), "us-sldl-2016/02", "Alaska 2016 house uses the imported plan whose v4 source stores polysIn 2020");
  assert.equal(s.udxSldPlan("us-sldl-2024", "42"), null, "PA 2016 has no imported plan and no earlier plan");
}

{
  const s = load("?year=2025");
  assert.equal(s.udxLegPath("sldl", "34"), "us-sldl-2025/34", "NJ 2025 house uses the imported plan");
  assert.equal(s.udxLegPath("sldl", "42"), "us-sldl-2024/42", "PA 2025 house carries the earlier 2024 plan");
  assert.equal(s.udxLegPath("sldu", "34"), "us-sldu-2024/34", "2025 senate carries the earlier 2024 plan");
}

{
  const s = load("?year=2012");
  assert.equal(s.udxSldYear(), 2024, "2008-2015 are not selected");
  assert.equal(s.udxLegPath("sldl", "42"), "us-sldl-2024/42");
}

{
  const s = load("?embed=1", "?time=2020");
  assert.equal(s.udxSldYear(), 2020, "embed reads the parent year query");
  assert.equal(s.udxLegPath("sldl", "42"), "us-sldl-2020/42");
}

{
  const s = load("?year=2020-2024");
  assert.equal(s.udxSldYear(), 2024, "a year window is not a single election year");
}

{
  const s = load("?year=2020");
  assert.equal(s.udxSldYear(), 2020);
  s.location.search = "";
  assert.equal(s.udxSldYear(), 2020, "the year stays after the page rewrites the query off the URL");
  assert.equal(s.udxLegPath("sldl", "42"), "us-sldl-2020/42");
}

{
  const s = load("");
  await s.udxLoadLeg("sldu", "42");
  await s.udxLoadLeg("sldl", "42");
  assert.equal(s.udxLegLoad.has("sldu:42"), false, "the old senate key is not stored");
  assert.equal(s.udxLegLoad.has("sldl:42"), false, "the old house key is not stored");
  assert.equal(s.udxLegLoad.has(s.udxLegKey("sldu", "42")), true, "default 2024 senate load is visible to the search lookup");
  assert.equal(s.udxLegLoad.has(s.udxLegKey("sldl", "42")), true, "default 2024 house load is visible to the search lookup");
}

{
  const s = load("?year=2020");
  await s.udxLoadLeg("sldl", "34");
  assert.equal(s.udxLegLoad.has(s.udxLegKey("sldl", "34")), true, "carried 2017 NJ house load uses the 2020 cache key");
  assert.equal(s.udxLegCat.get("sldl:34:2020")?.length, 1);
}

{
  const s = load("?year=2017");
  const rows = await s.udxLoadLeg("sldl", "42");
  assert.equal(rows.length, 0, "PA 2017 house load returns no districts");
  assert.equal(s.udxLegLoad.has(s.udxLegKey("sldl", "42")), true, "a missing plan still records the load so search does not refresh forever");
}

console.log("sld year plans: query year selects imported house and senate files; missing years carry the latest earlier plan or draw none; cache keys agree");
