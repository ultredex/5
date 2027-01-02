// Directory public figures join the existing candidates/people pipeline.
// dex5 has no mayor-candidates.json. The local catalog is the fallback;
// the v5a share is preferred when it loads, and remote portraits rewrite
// to the local 120x150 copies. A blocked share does not fail the page.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { loadPins } from "./fetch_cand_photos.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const pub = join(root, "app/public");
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const doc = read(join(pub, "public-figures.json"));
const base = read(join(pub, "candidates.json"));
const { man } = loadPins(pub);
const js = readFileSync(join(pub, "app.js"), "utf8");

assert.equal(doc.v, 1);
assert.equal(doc.people, 46);
assert.equal(doc.rows.length, 46);
assert.equal(doc.with_thumb, 46);
assert.equal(existsSync(join(pub, "mayor-candidates.json")), false);
const ids = new Set();
for (const r of doc.rows) {
  assert.ok(!ids.has(r.id), r.id);
  ids.add(r.id);
  assert.ok(r.n && r.title && r.institution && r.location && r.line, r.id);
  assert.match(r.line, new RegExp(r.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(r.line, new RegExp(r.institution.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(r.line, new RegExp(r.location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(r.th, "/img/people/public/" + r.id.slice(3) + ".webp");
  assert.ok(r.lic && r.credit && r.psrc && r.src, r.id);
  assert.ok(Array.isArray(r.al) && Array.isArray(r.o) && r.srcn, r.id);
  assert.equal(existsSync(join(pub, r.th.slice(1))), true, r.th);
}
for (const name of [
  "Marco Rubio",
  "John G. Roberts, Jr.",
  "Kevin Warsh",
  "Philip N. Jefferson",
  "Michelle W. Bowman",
  "Christopher J. Waller",
  "Lisa D. Cook",
  "Michael S. Barr",
  "Stephen Miller",
  "Mike Waltz",
  "Dan Caine",
  "Christopher J. Mahoney",
  "Christopher C. LaNeve",
  "Daryl Caudle",
  "Kenneth S. Wilsbach",
  "Eric M. Smith",
  "Douglas A. Schiess",
  "Steven S. Nordhaus",
]) {
  assert.ok(doc.rows.some((r) => r.n === name), name);
}
assert.equal(doc.rows.find((r) => r.n === "Kevin Warsh").title, "Chairman");
assert.ok(doc.rows.find((r) => r.n === "John G. Roberts, Jr.").al.includes("John Roberts"));
assert.equal(doc.rows.find((r) => r.n === "Christopher C. LaNeve").title, "Acting Chief of Staff of the Army");
assert.equal(base.rows.some((r) => r.n === "Marco Rubio"), true, "existing Marco Rubio candidate stays");
assert.equal(js.includes('A("/mayor-candidates.json")'), false);

assert.match(js, /A\("\/public-figures.json"\)/);
assert.match(js, /https:\/\/v5a\.ge0r9b\.workers\.dev\/ultredex-share\/public-figures\.json/);
assert.match(js, /function udxPeopleHtml\(\)\{if\(!document\.body\.classList\.contains\("fltfs"\)/);
assert.equal(js.includes('function udxPeopleHtml(){return"";'), false);
const peopleStart=js.indexOf("function udxPeopleHtml()");
const peopleEnd=js.indexOf("function udxPaintPeople()",peopleStart);
assert.ok(peopleStart>=0 && peopleEnd>peopleStart);
const input={value:"Kevin Warsh"};
const filterBox={
 document:{body:{classList:{contains:()=>true}}},
 i:{view:"dex",dex:""},I:s=>String(s||"").toLowerCase(),f:()=>input,
 gt:true,Pt:[{n:"Kevin Warsh",al:[]}],
 Ar:p=>p.n,
};
vm.createContext(filterBox);
vm.runInContext(js.slice(peopleStart,peopleEnd),filterBox);
assert.equal(filterBox.udxPeopleHtml(),"", "typing in the institution filter does not list people");
assert.equal(/People top-filter|tPeopleFilter|peopleFilter/.test(js), false);

const start = js.indexOf("var uvDoc=null");
const end = js.indexOf("var ut=[],Z,T=new Map", start);
assert.ok(start >= 0 && end > start);
const files = {
  "/candidates.json": base,
  "/cand-photos.json": man,
  "/img/cand/fallback.json": [],
  "/public-figures.json": doc,
};
function context(data, extra = {}) {
  const box = {
    Pt: [], gt: true, Br: null, i: { view: "people", q: "", open: "" },
    k: null, To: false, R: [],
    I: (s) => String(s || "").toLowerCase(),
    A: async (u) => { if (!(u in data)) throw new Error("missing " + u); return structuredClone(data[u]); },
    fetch: async () => ({ ok: false }),
    console: { warn() {} },
    document: { body: { classList: { contains: () => false } } },
    ...extra,
  };
  vm.createContext(box);
  vm.runInContext(js.slice(start, end), box);
  return box;
}

const box = context(files);
await box.uvCands(true);
assert.equal(box.Pt.length, base.rows.length + doc.rows.length);
box.uvApply();
assert.equal(box.Pt.length, base.rows.length + doc.rows.length, "applying twice does not duplicate rows");

for (const r of doc.rows) {
  const row = box.Pt.find((p) => p.i === r.id);
  assert.ok(row, r.id);
  assert.equal(row.n, r.n);
  assert.equal(row.th, r.th);
  assert.equal(row.r, r.line);
  assert.equal(row.inst, r.institution);
  assert.deepEqual(row.al, r.al);
  assert.deepEqual(row.o, r.o);
  const profile = await box.uvProf(r.id);
  assert.equal(profile.name, r.n);
  assert.equal(profile.dir, r.line);
  assert.equal(profile.thumb.url, r.th);
  assert.equal(profile.thumb.license, r.lic);
  assert.equal(profile.thumb.attribution, r.credit);
  assert.equal(profile.roles[0].title, r.title);
  assert.equal(profile.sources[0].name, r.srcn);
}

const rubio = box.Pt.find((p) => p.i === "pf:marco-rubio");
assert.match(rubio.r, /Secretary of State/);
assert.match(rubio.r, /U\.S\. Department of State/);
assert.match(rubio.r, /Washington, DC/);
assert.equal(box.Pt.some((p) => p.i === "bioguide:R000595"), true, "Marco Rubio senator row stays");
assert.equal(box.Pt.find((p) => p.i === "pf:kevin-warsh").title, "Chairman");
assert.ok(box.Pt.find((p) => p.i === "pf:john-g-roberts-jr").al.includes("John Roberts"));

const remote = {
  ...doc,
  rows: doc.rows.map((r) => {
    const { al, o, srcn, ...rest } = r;
    return { ...rest, th: "https://v5a.ge0r9b.workers.dev" + r.th };
  }),
};
const shared = context(files, {
  fetch: async () => ({ ok: true, json: async () => structuredClone(remote) }),
});
await shared.uvCands(true);
assert.equal(shared.Pt.find((p) => p.i === "pf:kevin-warsh").th, "/img/people/public/kevin-warsh.webp");
assert.equal(shared.uvDoc.rows.filter((r) => String(r.id).startsWith("pf:")).length, 46);
assert.ok(shared.Pt.find((p) => p.i === "pf:john-g-roberts-jr").al.includes("John Roberts"), "local aliases fill a share that omits al");

const stale = {
  v: 1,
  rows: doc.rows.slice(0, 31).map((r) => ({ ...r, th: "https://v5a.ge0r9b.workers.dev" + r.th })),
};
const merged = context(files, {
  fetch: async () => ({ ok: true, json: async () => structuredClone(stale) }),
});
await merged.uvCands(true);
assert.equal(merged.uvDoc.rows.filter((r) => String(r.id).startsWith("pf:")).length, 46, "a 31-row live share keeps the local wider set");
assert.ok(merged.Pt.some((p) => p.i === "pf:mike-waltz"));

const blocked = context(files, {
  fetch: async () => { throw new Error("blocked"); },
});
await blocked.uvCands(true);
assert.equal(blocked.Pt.filter((p) => String(p.i).startsWith("pf:")).length, 46, "a blocked share keeps the local catalog");

const missingLocal = context({
  "/candidates.json": base,
  "/cand-photos.json": man,
  "/img/cand/fallback.json": [],
}, {
  fetch: async () => { throw new Error("blocked"); },
});
await missingLocal.uvCands(true);
assert.equal(missingLocal.Pt.length, base.rows.length, "missing catalog and blocked share still load candidates");

box.uvPfInstEnsure();
const scotus = box.R.find((r) => r.n === "Supreme Court of the United States");
assert.ok(scotus, "Supreme Court institution stub is listed");
assert.equal(scotus.f, "government");
const justices = box.Pt.filter((p) => box.uvPfAt(scotus, p));
assert.equal(justices.length, 9);
assert.ok(justices.every((p) => /Supreme Court/.test(p.r)));
const state = box.R.find((r) => r.n === "U.S. Department of State");
assert.equal(box.Pt.filter((p) => box.uvPfAt(state, p)).map((p) => p.n).includes("Marco Rubio"), true);
const fed = box.R.find((r) => /Federal Reserve/.test(r.n));
const fedPeople = box.Pt.filter((p) => box.uvPfAt(fed, p)).map((p) => p.n);
assert.equal(fedPeople.includes("Kevin Warsh"), true);
assert.equal(fedPeople.includes("Philip N. Jefferson"), true);
const jcs = box.R.find((r) => r.n === "Joint Chiefs of Staff");
assert.ok(jcs, "Joint Chiefs institution stub is listed");
assert.equal(box.Pt.filter((p) => box.uvPfAt(jcs, p)).map((p) => p.n).includes("Dan Caine"), true);

const prepare = readFileSync(join(root, "deploy/prepare-worker-assets.sh"), "utf8");
assert.match(prepare, /public-figures\.json/);
assert.match(prepare, /img\/people\/public/);
const headers = readFileSync(join(pub, "_headers"), "utf8");
assert.match(headers, /\/public-figures\.json/);
assert.match(headers, /\/img\/people\/public\/\*/);
console.log("public figures: " + doc.rows.length + " people, " + doc.with_thumb + " photos");
