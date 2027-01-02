import test from "node:test";
import assert from "node:assert/strict";
import {
  SEVEN_ELEVEN_ID,
  SEVEN_ELEVEN_PTS_47,
  buildLpIndex,
  classifyMetaVsLive,
  collectLiveManifestRefs,
  decodePtsPack,
  encodePtsPack,
  extractOrgPointsFromLpState,
  multisetDiffPoints,
} from "./recover_udx047_snapshot.mjs";

test("encodePtsPack / decodePtsPack round-trips exact 100000-scale coordinates with Python float scale", () => {
  const pts = [[-8162147, 2853834], [-8158636, 2854000], [-12241942, 3777493]];
  const raw = encodePtsPack(SEVEN_ELEVEN_ID, pts, 100000);
  assert.match(raw, /"scale":100000\.0,/);
  const decoded = decodePtsPack(JSON.parse(raw));
  assert.deepEqual(decoded, pts);
});

test("extractOrgPointsFromLpState and multisetDiffPoints recover added stores preserving duplicates", () => {
  const lp46 = {
    o: ["other:1", SEVEN_ELEVEN_ID, "other:2"],
    n: [1, 2, 1],
    dx: [100, 50, 10, 200],
    dy: [200, 20, 5, 300],
  };
  const lp47 = {
    o: ["other:1", SEVEN_ELEVEN_ID, "other:2"],
    n: [1, 4, 1],
    dx: [100, 50, 10, 0, 25, 175],
    dy: [200, 20, 5, 0, 15, 285],
  };
  const p46 = extractOrgPointsFromLpState(lp46, SEVEN_ELEVEN_ID);
  const p47 = extractOrgPointsFromLpState(lp47, SEVEN_ELEVEN_ID);
  assert.deepEqual(p46, [[150, 220], [160, 225]]);
  assert.deepEqual(p47, [[150, 220], [160, 225], [160, 225], [185, 240]]);
  const added = multisetDiffPoints(p47, p46);
  assert.deepEqual(added, [[160, 225], [185, 240]]);
});

test("buildLpIndex produces valid lp/35e4df14/index.json structure", () => {
  const idx = buildLpIndex({ b: "lp/35e4df14/", st: "06 01 48", v: "udx.055" });
  assert.equal(idx.build, "udx.055");
  assert.equal(idx.nat, "nat.json");
  assert.equal(idx.cd119, "cd119.json");
  assert.deepEqual(idx.states, { "01": "s01.json", "06": "s06.json", "48": "s48.json" });
});

test("classifyMetaVsLive separates stale meta hashes from live manifest and gxIndex refs", () => {
  const manifest = {
    meta: "meta.e461aa1d.json",
    geo: { "us-school-unified-2024/42": "geo/us-school-unified-2024/42.bd7aaaf3.json.gz" },
    gx: { index: "gx/index.c1a69cd0.json" },
    lp: { b: "lp/35e4df14/", st: "01 06", v: "udx.055" },
  };
  const gxIndex = {
    b: ["gx/00.f263314f.json"],
    px: { "000": "px/000.11111111.json" },
  };
  const metaSha = {
    "px/000.cfc452b4.json": "aaa",
    "gx/00.832ef610.json": "bbb",
    "gx/index.bd0d108b.json": "ccc",
    "geo/us-school-unified-2024/42.0cc08bfa.json.gz": "ddd",
    "geo/us-cousub-2024-c/79daab27/01001.json.gz": "eee",
    "lp/35e4df14/index.json": "fff",
    [SEVEN_ELEVEN_PTS_47]: "321125d3",
    "lpa/35e4df14.b0855253/s01.json": "ggg",
  };

  const c = classifyMetaVsLive(metaSha, manifest, gxIndex);
  assert.deepEqual(c.stalePx, ["px/000.cfc452b4.json"]);
  assert.deepEqual(c.staleGx, ["gx/00.832ef610.json", "gx/index.bd0d108b.json"]);
  assert.deepEqual(c.staleSchool42, ["geo/us-school-unified-2024/42.0cc08bfa.json.gz"]);
  assert.deepEqual(c.cousubPacks, ["geo/us-cousub-2024-c/79daab27/01001.json.gz"]);
  assert.deepEqual(c.lpIndex, ["lp/35e4df14/index.json"]);
  assert.deepEqual(c.sevenElevenPts, [SEVEN_ELEVEN_PTS_47]);

  const refs = collectLiveManifestRefs(manifest, gxIndex, metaSha);
  assert.ok(refs.includes("gx/00.f263314f.json"));
  assert.ok(refs.includes("px/000.11111111.json"));
  assert.ok(refs.includes("geo/us-school-unified-2024/42.bd7aaaf3.json.gz"));
  assert.ok(refs.includes("lpa/35e4df14.b0855253/s01.json"));
  assert.ok(!refs.includes("px/000.cfc452b4.json"));
});
