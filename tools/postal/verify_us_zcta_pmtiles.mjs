#!/usr/bin/env node
// Check the three Directory ZCTA archives: PMTiles v3, gzip tiles, and the
// postal:us:<ZIP> ids postalBounds looks up for 10001, 46204, and 94107.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node tools/postal/verify_us_zcta_pmtiles.mjs <pmtiles-dir>");
  process.exit(2);
}

const SHARDS = {
  "0-3": "us-zcta5-2024-0-3.pmtiles",
  "4-6": "us-zcta5-2024-4-6.pmtiles",
  "7-9": "us-zcta5-2024-7-9.pmtiles",
};
const SPOTS = [
  { zip: "10001", shard: "0-3", lat: 40.7506, lon: -73.9972 },
  { zip: "46204", shard: "4-6", lat: 39.7684, lon: -86.1581 },
  { zip: "94107", shard: "7-9", lat: 37.768, lon: -122.393 },
];

function u64(buf, o) {
  return buf.readUInt32LE(o) + buf.readUInt32LE(o + 4) * 2 ** 32;
}
function varint(buf, pos) {
  let result = 0, shift = 0;
  while (pos < buf.length && shift <= 49) {
    const b = buf[pos++];
    result += (b & 0x7f) * 2 ** shift;
    if ((b & 0x80) === 0) return [result, pos];
    shift += 7;
  }
  throw new Error("varint");
}
function readDir(buf) {
  let pos = 0, v;
  [v, pos] = varint(buf, pos);
  const n = v, e = [];
  let last = 0;
  for (let i = 0; i < n; i++) { [v, pos] = varint(buf, pos); last += v; e.push({ tileId: last, runLength: 1, length: 0, offset: 0 }); }
  for (let i = 0; i < n; i++) { [v, pos] = varint(buf, pos); e[i].runLength = v; }
  for (let i = 0; i < n; i++) { [v, pos] = varint(buf, pos); e[i].length = v; }
  for (let i = 0; i < n; i++) { [v, pos] = varint(buf, pos); e[i].offset = v === 0 && i > 0 ? e[i - 1].offset + e[i - 1].length : v - 1; }
  return e;
}
function findEntry(entries, id) {
  let lo = 0, hi = entries.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, c = entries[mid].tileId;
    if (c < id) lo = mid + 1; else if (c > id) hi = mid - 1; else return entries[mid];
  }
  if (hi >= 0) {
    const e = entries[hi];
    if (e.runLength === 0) return e;
    if (id - e.tileId < e.runLength) return e;
  }
  return null;
}
function zxyToTileId(z, x, y) {
  let acc = 0;
  for (let t = 0; t < z; t++) acc += 4 ** t;
  const n = 2 ** z;
  let d = 0, xx = x, yy = y;
  for (let s = n / 2; s >= 1; s /= 2) {
    const rx = (xx & s) > 0 ? 1 : 0, ry = (yy & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) { if (rx === 1) { xx = n - 1 - xx; yy = n - 1 - yy; } const t = xx; xx = yy; yy = t; }
  }
  return acc + d;
}
function lonLatToTile(lon, lat, z) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return [x, y];
}

function openArchive(path) {
  const buf = readFileSync(path);
  if (buf[0] !== 0x50 || buf[1] !== 0x4d || buf[7] !== 3) throw new Error(`${path} is not PMTiles v3`);
  const rootAt = u64(buf, 8), rootLen = u64(buf, 16), leafAt = u64(buf, 40), leafLen = u64(buf, 48), tileAt = u64(buf, 56);
  const ic = buf[97], tc = buf[98], minZ = buf[100], maxZ = buf[101];
  let rootBuf = buf.subarray(rootAt, rootAt + rootLen);
  if (ic === 2) rootBuf = gunzipSync(rootBuf);
  return { buf, root: readDir(rootBuf), leafAt, leafLen, tileAt, ic, tc, minZ, maxZ };
}

function tileBytes(arc, z, x, y) {
  let dir = arc.root;
  let entry = findEntry(dir, zxyToTileId(z, x, y));
  for (let depth = 0; depth < 4 && entry && entry.runLength === 0; depth++) {
    let leaf = arc.buf.subarray(arc.leafAt + entry.offset, arc.leafAt + entry.offset + entry.length);
    if (arc.ic === 2) leaf = gunzipSync(leaf);
    dir = readDir(leaf);
    entry = findEntry(dir, zxyToTileId(z, x, y));
  }
  if (!entry || entry.runLength === 0) return null;
  let body = arc.buf.subarray(arc.tileAt + entry.offset, arc.tileAt + entry.offset + entry.length);
  if (arc.tc === 2) body = gunzipSync(body);
  return body;
}

function mvtIds(body) {
  // Minimal MVT scan: collect string values of the "id" key.
  const ids = new Set();
  let pos = 0;
  const layers = [];
  while (pos < body.length) {
    let key;
    [key, pos] = varint(body, pos);
    const field = key >> 3, wire = key & 7;
    if (field === 3 && wire === 2) {
      let len; [len, pos] = varint(body, pos);
      layers.push(body.subarray(pos, pos + len));
      pos += len;
    } else if (wire === 0) { [, pos] = varint(body, pos); }
    else if (wire === 2) { let len; [len, pos] = varint(body, pos); pos += len; }
    else if (wire === 5) pos += 4;
    else if (wire === 1) pos += 8;
    else throw new Error("mvt wire");
  }
  for (const layer of layers) {
    const keys = [], vals = [];
    let p = 0;
    const feats = [];
    while (p < layer.length) {
      let key; [key, p] = varint(layer, p);
      const field = key >> 3, wire = key & 7;
      if (wire === 2) {
        let len; [len, p] = varint(layer, p);
        const slice = layer.subarray(p, p + len);
        p += len;
        if (field === 3) keys.push(slice.toString("utf8"));
        else if (field === 4) {
          // value message: look for string field 1
          let vp = 0, str = "";
          while (vp < slice.length) {
            let vk; [vk, vp] = varint(slice, vp);
            const vf = vk >> 3, vw = vk & 7;
            if (vw === 2) {
              let vl; [vl, vp] = varint(slice, vp);
              if (vf === 1) str = slice.subarray(vp, vp + vl).toString("utf8");
              vp += vl;
            } else if (vw === 0) { [, vp] = varint(slice, vp); }
            else if (vw === 5) vp += 4;
            else if (vw === 1) vp += 8;
            else break;
          }
          vals.push(str);
        } else if (field === 2) feats.push(slice);
      } else if (wire === 0) { [, p] = varint(layer, p); }
      else if (wire === 5) p += 4;
      else if (wire === 1) p += 8;
      else throw new Error("layer wire");
    }
    const idKey = keys.indexOf("id");
    if (idKey < 0) continue;
    for (const feat of feats) {
      let fp = 0, tags = [];
      while (fp < feat.length) {
        let key; [key, fp] = varint(feat, fp);
        const field = key >> 3, wire = key & 7;
        if (field === 2 && wire === 2) {
          let len; [len, fp] = varint(feat, fp);
          const end = fp + len;
          while (fp < end) { let t; [t, fp] = varint(feat, fp); tags.push(t); }
        } else if (wire === 0) { [, fp] = varint(feat, fp); }
        else if (wire === 2) { let len; [len, fp] = varint(feat, fp); fp += len; }
        else if (wire === 5) fp += 4;
        else if (wire === 1) fp += 8;
        else break;
      }
      for (let i = 0; i + 1 < tags.length; i += 2) {
        if (tags[i] === idKey) ids.add(vals[tags[i + 1]]);
      }
    }
  }
  return ids;
}

let failed = 0;
for (const [shard, name] of Object.entries(SHARDS)) {
  const path = join(dir, name);
  const st = statSync(path);
  if (st.size > 25165823) {
    console.error(`${name} is ${st.size} bytes, over 24 MiB`);
    failed++;
  }
  const arc = openArchive(path);
  if (arc.minZ > 2 || arc.maxZ < 10) {
    console.error(`${name} zoom ${arc.minZ}-${arc.maxZ}, need at least 2-10`);
    failed++;
  }
  console.log(`${name}: ${st.size} bytes, zoom ${arc.minZ}-${arc.maxZ}`);
}

for (const spot of SPOTS) {
  const arc = openArchive(join(dir, SHARDS[spot.shard]));
  const want = `postal:us:${spot.zip}`;
  let found = false;
  for (const z of [10, 8, 6, 4, 2]) {
    const [x, y] = lonLatToTile(spot.lon, spot.lat, z);
    const body = tileBytes(arc, z, x, y);
    if (!body) continue;
    const ids = mvtIds(body);
    if (ids.has(want)) { found = true; console.log(`${want} in ${SHARDS[spot.shard]} z${z}/${x}/${y}`); break; }
  }
  if (!found) {
    console.error(`missing ${want} in ${SHARDS[spot.shard]}`);
    failed++;
  }
}

if (failed) process.exit(1);
console.log("ZCTA PMTiles: 10001, 46204, and 94107 present");
