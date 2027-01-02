#!/usr/bin/env node
/**
 * Reproducible audit and recovery tool for the live udx047 snapshot
 * (served by ultredex-v4a.ge0r9b.workers.dev) using ONLY public HTTP reads
 * from live ultredex-v4a (udx047) and public dex4a (udx046).
 *
 * No Neon, no Cloudflare secrets, no rollback to udx046.
 *
 * Background:
 *   udx047 was built 2026-12-27T20:39:05-05:00 on top of udx046 as an additive
 *   7-Eleven US store refresh (+2,424 stores: 54,073 -> 56,497) plus a restore
 *   of lp/35e4df14/cd119.json. Of the 1,394 keys previously flagged as missing
 *   by auditing meta.e461aa1d.json:
 *     - 1,281 are stale/superseded hashes left in meta.e461aa1d.json (all 1,024
 *       px/, all 256 gx/, and geo/us-school-unified-2024/42.0cc08bfa.json.gz).
 *       Their actual live replacements referenced by manifest + gx/index all
 *       return 200 on live ultredex-v4a.
 *     - 111 are geo/us-cousub-2024-c/79daab27/*.json.gz (unused by udx047's
 *       manifest since m.cc is unset, and deterministically regenerable from
 *       live geo/us-cousub-2024/<st> + geo/us-county-2024/<st>).
 *     - 1 is lp/35e4df14/index.json (not fetched by the browser; reconstructible
 *       from live lp/35e4df14/ state files).
 *     - 1 is pts/6f2290646a46.321125d3.json (the updated 7-Eleven 56,497-point
 *       pack; 100% of its exact 100,000-scale integer coordinates are recovered
 *       from dex4a's 54,073-point udx046 pack plus the 2,424 added US stores
 *       computed as the multiset diff of live udx047 lp/35e4df14/s*.json minus
 *       dex4a udx046 lp/35e4df14/s*.json).
 *   Additionally, all 74 unchanged pts/*.json packs return 200 on dex4a with
 *   SHA-256 matching meta.e461aa1d.json.
 *
 * Usage:
 *   node app/tools/recover_udx047_snapshot.mjs --audit-only
 *   node app/tools/recover_udx047_snapshot.mjs --recover-missing <out-dir>
 *   node app/tools/recover_udx047_snapshot.mjs --stage <stage-dir>
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_LIVE_ORIGIN = "https://ultredex-v4a.ge0r9b.workers.dev";
export const DEFAULT_BASE46_ORIGIN = "https://dex4a.ultredex.workers.dev";
export const SEVEN_ELEVEN_ID = "wikidata:Q259340";
export const SEVEN_ELEVEN_PTS_46 = "pts/6f2290646a46.fea2549d.json";
export const SEVEN_ELEVEN_PTS_47 = "pts/6f2290646a46.321125d3.json";

export function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/** Decode delta-encoded integer coordinates from a pts/*.json pack. */
export function decodePtsPack(pack) {
  if (!pack || !Array.isArray(pack.dx) || !Array.isArray(pack.dy) || pack.dx.length !== pack.dy.length) {
    throw new Error("Invalid pts pack: expected equal-length dx and dy arrays");
  }
  const pts = new Array(pack.dx.length);
  let x = 0;
  let y = 0;
  for (let i = 0; i < pack.dx.length; i++) {
    x += pack.dx[i];
    y += pack.dy[i];
    pts[i] = [x, y];
  }
  return pts;
}

/** Encode integer coordinates [x, y] into a udx pts/*.json pack string (scale 100000.0). */
export function encodePtsPack(id, pts, scale = 100000) {
  const dx = new Array(pts.length);
  const dy = new Array(pts.length);
  let px = 0;
  let py = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    dx[i] = x - px;
    dy[i] = y - py;
    px = x;
    py = y;
  }
  const obj = { id, scale, n: pts.length, dx, dy };
  // Preserve Python float formatting ("scale":100000.0) used by export_snapshot.py
  return JSON.stringify(obj).replace(`"scale":${scale},`, `"scale":${scale}.0,`);
}

/** Extract all [x, y] integer coordinates for a single org id from an lp/35e4df14/s<st>.json file. */
export function extractOrgPointsFromLpState(lpState, orgId) {
  const idx = lpState.o.indexOf(orgId);
  if (idx < 0) return [];
  let offset = 0;
  for (let i = 0; i < idx; i++) offset += lpState.n[i];
  const count = lpState.n[idx];
  let x = 0;
  let y = 0;
  const out = [];
  for (let i = 0; i < offset + count; i++) {
    x += lpState.dx[i];
    y += lpState.dy[i];
    if (i >= offset) out.push([x, y]);
  }
  return out;
}

/** Multiset difference (after - before) preserving order of elements in after. */
export function multisetDiffPoints(afterPts, beforePts) {
  const counts = new Map();
  for (const [x, y] of beforePts) {
    const k = `${x},${y}`;
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const added = [];
  for (const [x, y] of afterPts) {
    const k = `${x},${y}`;
    const rem = counts.get(k) || 0;
    if (rem > 0) counts.set(k, rem - 1);
    else added.push([x, y]);
  }
  return added;
}

/** Build a valid lp/35e4df14/index.json object from manifest.lp and state file list. */
export function buildLpIndex(manifestLp) {
  const stCodes = String(manifestLp?.st || "").split(/\s+/).filter(Boolean).sort();
  const states = {};
  for (const st of stCodes) states[st] = `s${st}.json`;
  return {
    build: manifestLp?.v || "udx.055",
    states,
    nat: "nat.json",
    cd119: "cd119.json",
    source: "reconstructed from live udx047 lp/35e4df14/ state packs",
  };
}

/** Collect every snapshot-relative asset path referenced by manifest + gx/index + lp + lpa. */
export function collectLiveManifestRefs(manifest, gxIndex, metaSha256 = {}) {
  const refs = new Set();
  const add = (v) => {
    if (typeof v === "string" && v && !v.startsWith("http")) refs.add(v.replace(/^\/+/, ""));
  };
  for (const k of ["files", "files_lazy", "geo", "shards", "members", "tiles", "postal"]) {
    const o = manifest[k];
    if (!o) continue;
    if (typeof o === "string") add(o);
    else if (Array.isArray(o)) o.forEach(add);
    else if (typeof o === "object") {
      for (const v of Object.values(o)) {
        if (typeof v === "string") add(v);
        else if (v && typeof v === "object") {
          for (const vv of Object.values(v)) {
            if (typeof vv === "string") add(vv);
            else if (Array.isArray(vv)) vv.forEach(add);
          }
        }
      }
    }
  }
  if (manifest.meta) add(manifest.meta);
  if (manifest.gx?.index) add(manifest.gx.index);
  for (const p of gxIndex?.b || []) add(p);
  for (const p of Object.values(gxIndex?.px || {})) add(p);
  if (manifest.lp?.b && manifest.lp?.st) {
    add(manifest.lp.b + "nat.json");
    add(manifest.lp.b + "cd119.json");
    for (const st of manifest.lp.st.split(/\s+/).filter(Boolean)) add(manifest.lp.b + "s" + st + ".json");
  }
  for (const k of Object.keys(metaSha256)) {
    if (k.startsWith("lpa/")) add(k);
  }
  return [...refs].sort();
}

/**
 * Classify stale meta.sha256 entries whose live replacements exist in manifest + gxIndex.
 * Returns { stalePx, staleGx, staleSchool42, cousubPacks, lpIndex, sevenElevenPts }.
 */
export function classifyMetaVsLive(metaSha256, manifest, gxIndex) {
  const liveGx = new Set(gxIndex?.b || []);
  const livePx = new Set(Object.values(gxIndex?.px || {}));
  const liveSchool42 = manifest.geo?.["us-school-unified-2024/42"] || null;

  const stalePx = [];
  const staleGx = [];
  const staleSchool42 = [];
  const cousubPacks = [];
  const lpIndex = [];
  const sevenElevenPts = [];

  for (const k of Object.keys(metaSha256)) {
    if (k.startsWith("px/") && !livePx.has(k)) stalePx.push(k);
    else if (k.startsWith("gx/") && k !== manifest.gx?.index && !liveGx.has(k)) staleGx.push(k);
    else if (k.startsWith("geo/us-school-unified-2024/42.") && k !== liveSchool42) staleSchool42.push(k);
    else if (k.startsWith("geo/us-cousub-2024-c/79daab27/")) cousubPacks.push(k);
    else if (k === "lp/35e4df14/index.json") lpIndex.push(k);
    else if (k === SEVEN_ELEVEN_PTS_47) sevenElevenPts.push(k);
  }
  return { stalePx, staleGx, staleSchool42, cousubPacks, lpIndex, sevenElevenPts };
}

async function fetchWithRetry(url, opts = {}, retries = 3) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, opts);
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function fetchJson(url) {
  const res = await fetchWithRetry(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.json();
}

async function fetchBuffer(url) {
  const res = await fetchWithRetry(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

async function mapPool(items, concurrency, fn) {
  const out = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return out;
}

export async function reconstructSevenElevenPts({ liveOrigin = DEFAULT_LIVE_ORIGIN, base46Origin = DEFAULT_BASE46_ORIGIN, meta47 }) {
  const base47 = `${liveOrigin}/snap/udx047/`;
  const base46 = `${base46Origin}/snap/udx046/`;

  const pts46 = await fetchJson(base46 + SEVEN_ELEVEN_PTS_46);
  const oldPts = decodePtsPack(pts46);

  const expectedByState = meta47?.seven_eleven_refresh?.by_state || {};
  const states = Object.keys(expectedByState).sort();
  const addedAll = [];
  const gotByState = {};

  for (const st of states) {
    const [s47, s46] = await Promise.all([
      fetchJson(`${base47}lp/35e4df14/s${st}.json`),
      fetchJson(`${base46}lp/35e4df14/s${st}.json`),
    ]);
    const p47 = extractOrgPointsFromLpState(s47, SEVEN_ELEVEN_ID);
    const p46 = extractOrgPointsFromLpState(s46, SEVEN_ELEVEN_ID);
    const added = multisetDiffPoints(p47, p46);
    gotByState[st] = added.length;
    if (added.length !== expectedByState[st]) {
      throw new Error(`7-Eleven state ${st} added count mismatch: got ${added.length}, expected ${expectedByState[st]}`);
    }
    for (const pt of added) addedAll.push(pt);
  }

  const combined = [...oldPts, ...addedAll];
  const expectedTotal = meta47?.seven_eleven_refresh?.after_total ?? 56497;
  if (combined.length !== expectedTotal) {
    throw new Error(`7-Eleven total point count mismatch: got ${combined.length}, expected ${expectedTotal}`);
  }

  const raw = encodePtsPack(SEVEN_ELEVEN_ID, combined, 100000);
  // Round-trip sanity check
  const rt = decodePtsPack(JSON.parse(raw));
  if (rt.length !== combined.length) throw new Error("Round-trip point count mismatch");

  const gotSha = sha256Hex(raw);
  const wantSha = meta47?.sha256?.[SEVEN_ELEVEN_PTS_47];
  if (wantSha && gotSha !== wantSha) {
    throw new Error(`7-Eleven pts SHA-256 mismatch: got ${gotSha}, expected ${wantSha}`);
  }
  return {
    raw,
    sha256: gotSha,
    beforeTotal: oldPts.length,
    addedTotal: addedAll.length,
    afterTotal: combined.length,
    statesVerified: states.length,
  };
}

function writeOut(baseDir, relPath, content) {
  const dst = path.join(baseDir, relPath);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, content);
  return dst;
}

async function main() {
  const args = process.argv.slice(2);
  let mode = null;
  let outDir = null;
  let liveOrigin = DEFAULT_LIVE_ORIGIN;
  let base46Origin = DEFAULT_BASE46_ORIGIN;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--audit-only") mode = "audit";
    else if (args[i] === "--recover-missing") { mode = "recover"; outDir = args[++i]; }
    else if (args[i] === "--stage") { mode = "stage"; outDir = args[++i]; }
    else if (args[i] === "--live") liveOrigin = args[++i].replace(/\/+$/, "");
    else if (args[i] === "--base46") base46Origin = args[++i].replace(/\/+$/, "");
    else {
      console.error(`Unknown argument: ${args[i]}`);
      process.exit(2);
    }
  }
  if (!mode || ((mode === "recover" || mode === "stage") && !outDir)) {
    console.error("Usage: recover_udx047_snapshot.mjs (--audit-only | --recover-missing <dir> | --stage <dir>) [--live <url>] [--base46 <url>]");
    process.exit(2);
  }

  const base47 = `${liveOrigin}/snap/udx047/`;
  const base46 = `${base46Origin}/snap/udx046/`;

  const current = await fetchJson(`${liveOrigin}/current.json`);
  if (current.dv !== "udx047") {
    throw new Error(`Refusing to run: live current.json dv is ${current.dv}, expected udx047`);
  }
  const manifestRel = current.manifest.replace(/^\/snap\/udx047\//, "");
  const manifest = await fetchJson(base47 + manifestRel);
  const meta47 = await fetchJson(base47 + manifest.meta);
  const gxIndex = await fetchJson(base47 + manifest.gx.index);

  const liveRefs = collectLiveManifestRefs(manifest, gxIndex, meta47.sha256);
  const classified = classifyMetaVsLive(meta47.sha256, manifest, gxIndex);
  const otherPts = Object.keys(meta47.sha256).filter((k) => k.startsWith("pts/") && k !== SEVEN_ELEVEN_PTS_47).sort();

  console.log(`[udx047] live manifest: ${manifestRel}`);
  console.log(`[udx047] live manifest + gx/px + lp + lpa refs: ${liveRefs.length}`);
  console.log(`[udx047] stale meta.sha256 hashes (live replacements exist): px=${classified.stalePx.length}, gx=${classified.staleGx.length}, school42=${classified.staleSchool42.length}`);
  console.log(`[udx047] unchanged pts/ packs from dex4a udx046: ${otherPts.length}`);

  if (mode === "audit") {
    const liveStatuses = await mapPool(liveRefs, 16, async (rel) => {
      const r = await fetchWithRetry(base47 + rel, { method: "HEAD" });
      return { rel, status: r.status };
    });
    const liveMiss = liveStatuses.filter((x) => x.status !== 200);
    const ptsStatuses = await mapPool(otherPts, 16, async (rel) => {
      const r = await fetchWithRetry(base46 + rel, { method: "HEAD" });
      return { rel, status: r.status };
    });
    const ptsMiss = ptsStatuses.filter((x) => x.status !== 200);
    console.log(`[audit] live ultredex-v4a refs: 200=${liveRefs.length - liveMiss.length}, miss=${liveMiss.length}`);
    console.log(`[audit] dex4a unchanged pts/: 200=${otherPts.length - ptsMiss.length}, miss=${ptsMiss.length}`);
    if (liveMiss.length || ptsMiss.length) process.exit(1);
    return;
  }

  const snapRoot = mode === "stage" ? path.join(outDir, "snap", "udx047") : outDir;
  fs.mkdirSync(snapRoot, { recursive: true });

  // 1. Reconstruct 7-Eleven udx047 pts pack
  const sevenEleven = await reconstructSevenElevenPts({ liveOrigin, base46Origin, meta47 });
  writeOut(snapRoot, SEVEN_ELEVEN_PTS_47, sevenEleven.raw);
  console.log(`[recover] wrote ${SEVEN_ELEVEN_PTS_47}: n=${sevenEleven.afterTotal} (${sevenEleven.beforeTotal} + ${sevenEleven.addedTotal} across ${sevenEleven.statesVerified} states), sha256=${sevenEleven.sha256.slice(0, 12)}`);

  // 2. Reconstruct lp/35e4df14/index.json
  const lpIdxObj = buildLpIndex(manifest.lp);
  writeOut(snapRoot, "lp/35e4df14/index.json", JSON.stringify(lpIdxObj, null, 1) + "\n");
  console.log(`[recover] wrote lp/35e4df14/index.json (${Object.keys(lpIdxObj.states).length} states)`);

  // 3. Download & SHA-256 verify all 74 unchanged pts/*.json from dex4a
  let verifiedPts = 0;
  await mapPool(otherPts, 12, async (rel) => {
    const buf = await fetchBuffer(base46 + rel);
    const got = sha256Hex(buf);
    const want = meta47.sha256[rel];
    if (want && got !== want) {
      throw new Error(`SHA-256 mismatch on ${rel}: got ${got}, expected ${want}`);
    }
    writeOut(snapRoot, rel, buf);
    verifiedPts++;
  });
  console.log(`[recover] verified and wrote ${verifiedPts}/${otherPts.length} unchanged pts/ packs from dex4a`);

  if (mode === "stage") {
    // Write current.json, manifest, and all live udx047 assets
    writeOut(outDir, "current.json", JSON.stringify(current));
    writeOut(snapRoot, manifestRel, JSON.stringify(manifest));
    let fetched = 0;
    await mapPool(liveRefs, 12, async (rel) => {
      const buf = await fetchBuffer(base47 + rel);
      writeOut(snapRoot, rel, buf);
      fetched++;
      if (fetched % 500 === 0 || fetched === liveRefs.length) {
        console.log(`[stage] fetched ${fetched}/${liveRefs.length} live udx047 assets`);
      }
    });
    console.log(`[stage] complete in ${outDir}. Next: run tools/postal/build_us_zcta_pmtiles.sh ${path.join(snapRoot, "postal", "tiles")} and deploy/prepare-worker-assets.sh ${outDir}`);
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
