// dex239: 59 candidate thumbs are hosted on v3.ge0r9b.workers.dev. Their bytes
// are not committed. app/public/cand-photos.json pins sha256, length, and
// extension for each URL that the host still serves. A null pin is a URL the
// host did not return (kept on the original URL).
// dex UDX-004: 755 US Congress bioguide portraits are pinned the same way,
// under congress.files keyed by bioguide id. The preferred bytes are
// 225x275; 450x550 and original are used only when the smaller file is missing.
// This script fetches the pinned files into gitignored
// app/public/img/cand/<sha256>.<ext>. A failed fetch, or a body that does not
// match the pin, lists that URL (or bioguide id) in
// app/public/img/cand/fallback.json so the app keeps the original URL, and
// does not fail the run.
//
//   node app/tools/fetch_cand_photos.mjs            # deploy: fetch and verify
//   node app/tools/fetch_cand_photos.mjs --check    # no network
//   node app/tools/fetch_cand_photos.mjs --pin      # rewrite the pin file
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HOST = "https://v3.ge0r9b.workers.dev/";
const CONGRESS_HOST = "https://unitedstates.github.io/images/congress/";
export const CONGRESS_SIZES = ["225x275", "450x550", "original"];
export const CONGRESS_N = 755;
export const PEOPLE_URL = "https://ultredex.ultredex.workers.dev/snap/udx046/search/people.0b756bf2.json";
export const PHOTO_DIR = "img/cand";
const BIO = /^[A-Z]\d{6}$/;
const CONGRESS_URL = /^https:\/\/unitedstates\.github\.io\/images\/congress\/(225x275|450x550|original)\/([A-Z]\d{6})\.jpg$/;

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");

export function v3Thumbs(doc) {
  const urls = [];
  for (const row of doc.rows || []) {
    if (typeof row.th === "string" && row.th.startsWith(HOST)) urls.push(row.th);
  }
  urls.sort();
  return urls;
}

export function bioguideOf(url) {
  const m = CONGRESS_URL.exec(String(url || "").split("?")[0]);
  return m ? m[2] : "";
}

export function congressUrl(id, size = "225x275") {
  return `${CONGRESS_HOST}${size}/${id}.jpg`;
}

function thumbOf(row) {
  if (!row || typeof row !== "object") return "";
  if (typeof row.th === "string") return row.th;
  if (typeof row.thumb === "string") return row.thumb;
  if (row.thumb && typeof row.thumb.url === "string") return row.thumb.url;
  return "";
}

export function congressIds(candidates, people) {
  const ids = new Set();
  for (const row of candidates?.rows || []) {
    const id = bioguideOf(thumbOf(row));
    if (id) ids.add(id);
  }
  const rows = Array.isArray(people) ? people : people?.rows || [];
  for (const row of rows) {
    const id = bioguideOf(thumbOf(row));
    if (id) ids.add(id);
  }
  return [...ids].sort();
}

export function extOf(url) {
  const path = String(url).split("?")[0];
  const m = /\.(jpg|webp)$/i.exec(path);
  return m ? m[1].toLowerCase() : "";
}

export function magicOk(ext, body) {
  if (!body) return false;
  if (ext === "jpg") return body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff;
  if (ext === "webp") return body.length >= 12 && body.toString("ascii", 0, 4) === "RIFF" && body.toString("ascii", 8, 12) === "WEBP";
  return false;
}

// First available size wins: 225x275, then 450x550, then original.
export function pickCongress(bySize) {
  for (const size of CONGRESS_SIZES) {
    const body = bySize && bySize[size];
    if (body && magicOk("jpg", body)) return { size, body };
  }
  return null;
}

// Local path when body matches the pin, otherwise null (caller keeps the original URL).
export function localPhoto(pin, body) {
  if (!pin || !body) return null;
  const sha = pin[0];
  const bytes = pin[1];
  const ext = pin[2];
  if (typeof sha !== "string" || !/^[a-f0-9]{64}$/.test(sha)) return null;
  if (!Number.isInteger(bytes) || bytes < 1) return null;
  if (ext !== "jpg" && ext !== "webp") return null;
  if (body.length !== bytes) return null;
  if (createHash("sha256").update(body).digest("hex") !== sha) return null;
  if (!magicOk(ext, body)) return null;
  return `/${PHOTO_DIR}/${sha}.${ext}`;
}

function checkPin(pin, url, seen) {
  const ext = extOf(url);
  if (!Array.isArray(pin) || pin.length !== 3) throw new Error("bad pin " + url);
  if (pin[2] !== ext) throw new Error("pin extension does not match URL " + url);
  if (typeof pin[0] !== "string" || !/^[a-f0-9]{64}$/.test(pin[0])) throw new Error("bad sha256 " + url);
  if (!Number.isInteger(pin[1]) || pin[1] < 1) throw new Error("bad length " + url);
  if (seen.has(pin[0])) throw new Error("duplicate sha256 " + pin[0]);
  seen.add(pin[0]);
  return pin[1];
}

export function loadPins(dir = pub) {
  const text = readFileSync(join(dir, "cand-photos.json"), "utf8");
  const man = JSON.parse(text);
  const shard = JSON.parse(readFileSync(join(dir, "candidates.json"), "utf8"));
  const urls = v3Thumbs(shard);
  const files = man && man.files;
  if (!files || typeof files !== "object" || Array.isArray(files)) throw new Error("cand-photos.json has no files object");
  const keys = Object.keys(files).sort();
  if (man.v !== 1) throw new Error("cand-photos.json version is not 1");
  if (man.n !== urls.length || keys.length !== urls.length) throw new Error(`pin count ${keys.length} != ${urls.length} v3 thumbs`);
  if (keys.join("\n") !== urls.join("\n")) throw new Error("pin URLs do not match candidates.json v3 thumbs");
  let sum = 0;
  let ok = 0;
  const seen = new Set();
  for (const url of urls) {
    const pin = files[url];
    if (pin === null) continue;
    sum += checkPin(pin, url, seen);
    ok++;
  }
  if (man.bytes !== sum) throw new Error(`pin bytes ${man.bytes} != ${sum}`);
  if (man.ok !== ok) throw new Error(`pin ok ${man.ok} != ${ok}`);
  const congress = man.congress;
  if (!congress || typeof congress !== "object" || Array.isArray(congress)) throw new Error("cand-photos.json has no congress object");
  const cfiles = congress.files;
  if (!cfiles || typeof cfiles !== "object" || Array.isArray(cfiles)) throw new Error("congress files missing");
  const ids = Object.keys(cfiles);
  if (ids.join("\n") !== [...ids].sort().join("\n")) throw new Error("congress ids are not sorted");
  if (ids.length !== CONGRESS_N || congress.n !== CONGRESS_N) throw new Error(`congress pins ${ids.length} != ${CONGRESS_N}`);
  let csum = 0;
  let cok = 0;
  const sizes = new Set(CONGRESS_SIZES);
  for (const id of ids) {
    if (!BIO.test(id)) throw new Error("bad bioguide " + id);
    const pin = cfiles[id];
    if (pin === null) continue;
    if (!Array.isArray(pin) || pin.length !== 4) throw new Error("bad congress pin " + id);
    if (pin[2] !== "jpg") throw new Error("congress ext " + id);
    if (!sizes.has(pin[3])) throw new Error("congress size " + id);
    if (typeof pin[0] !== "string" || !/^[a-f0-9]{64}$/.test(pin[0])) throw new Error("bad sha256 " + id);
    if (!Number.isInteger(pin[1]) || pin[1] < 1) throw new Error("bad length " + id);
    if (seen.has(pin[0])) throw new Error("duplicate sha256 " + pin[0]);
    seen.add(pin[0]);
    csum += pin[1];
    cok++;
  }
  if (congress.bytes !== csum) throw new Error(`congress bytes ${congress.bytes} != ${csum}`);
  if (congress.ok !== cok) throw new Error(`congress ok ${congress.ok} != ${cok}`);
  for (const id of congressIds(shard, [])) {
    if (!Object.prototype.hasOwnProperty.call(cfiles, id)) throw new Error("missing congress pin " + id);
  }
  return { man, urls, sum, congress: { ids, sum: csum, ok: cok } };
}

function photoDir(dir) {
  return join(dir, PHOTO_DIR);
}

function sweep(dir, keep) {
  const folder = photoDir(dir);
  if (!existsSync(folder)) return;
  for (const name of readdirSync(folder)) {
    if (!keep.has(name)) unlinkSync(join(folder, name));
  }
}

function fileName(pin) {
  return pin ? `${pin[0]}.${pin[2]}` : "";
}

async function fetchBody(url) {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20000) });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  async function worker() {
    for (;;) {
      const k = i++;
      if (k >= items.length) return;
      out[k] = await fn(items[k], k);
    }
  }
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

function readCached(dir, pin) {
  const path = join(photoDir(dir), `${pin[0]}.${pin[2]}`);
  if (!existsSync(path)) return null;
  const body = readFileSync(path);
  return localPhoto(pin, body) ? body : null;
}

function keepNames(v3files, urls, cfiles, ids) {
  const names = ["fallback.json"];
  for (const url of urls) {
    const name = fileName(v3files[url]);
    if (name) names.push(name);
  }
  for (const id of ids) {
    const name = fileName(cfiles[id]);
    if (name) names.push(name);
  }
  return new Set(names);
}

async function deploy(dir) {
  const { man, urls, sum, congress } = loadPins(dir);
  mkdirSync(photoDir(dir), { recursive: true });
  const fallback = [];
  let wrote = 0;
  let cached = 0;
  await pool(urls, 6, async (url) => {
    const pin = man.files[url];
    if (pin === null) return;
    let body = readCached(dir, pin);
    if (body) cached++;
    else body = await fetchBody(url);
    const path = body && localPhoto(pin, body);
    if (!path) {
      fallback.push(url);
      const stale = join(photoDir(dir), `${pin[0]}.${pin[2]}`);
      if (existsSync(stale)) unlinkSync(stale);
      return;
    }
    if (!readCached(dir, pin)) {
      writeFileSync(join(photoDir(dir), `${pin[0]}.${pin[2]}`), body);
      wrote++;
    }
  });
  const ids = congress.ids;
  await pool(ids, 8, async (id) => {
    const pin = man.congress.files[id];
    if (pin === null) return;
    let body = readCached(dir, pin);
    if (body) cached++;
    else body = await fetchBody(congressUrl(id, pin[3]));
    const path = body && localPhoto(pin, body);
    if (!path) {
      fallback.push(id);
      const stale = join(photoDir(dir), `${pin[0]}.${pin[2]}`);
      if (existsSync(stale)) unlinkSync(stale);
      return;
    }
    if (!readCached(dir, pin)) {
      writeFileSync(join(photoDir(dir), `${pin[0]}.${pin[2]}`), body);
      wrote++;
    }
  });
  fallback.sort();
  writeFileSync(join(photoDir(dir), "fallback.json"), JSON.stringify(fallback) + "\n");
  sweep(dir, keepNames(man.files, urls, man.congress.files, ids));
  const report = { n: urls.length, bytes: sum, congress: congress.ok, congressBytes: congress.sum, wrote, cached, fallback: fallback.length };
  console.log(JSON.stringify(report));
  if (fallback.length) console.error("candidate photo fallback:\n" + fallback.join("\n"));
  return report;
}

async function fetchCongressBody(id) {
  const bySize = {};
  for (const size of CONGRESS_SIZES) {
    const url = congressUrl(id, size);
    let body = await fetchBody(url);
    if (!body) body = await fetchBody(url);
    if (body && magicOk("jpg", body)) {
      bySize[size] = body;
      break;
    }
  }
  return pickCongress(bySize);
}

async function loadPeopleDoc() {
  if (process.env.PEOPLE_JSON) return JSON.parse(readFileSync(process.env.PEOPLE_JSON, "utf8"));
  const res = await fetch(PEOPLE_URL, { redirect: "follow", signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error("people snapshot " + res.status);
  return res.json();
}

async function pin(dir) {
  const shard = JSON.parse(readFileSync(join(dir, "candidates.json"), "utf8"));
  const urls = v3Thumbs(shard);
  if (urls.length !== 59) throw new Error(`expected 59 v3 thumbs, found ${urls.length}`);
  const people = await loadPeopleDoc();
  const ids = congressIds(shard, people);
  if (ids.length !== CONGRESS_N) throw new Error(`expected ${CONGRESS_N} bioguide portraits, found ${ids.length}`);
  mkdirSync(photoDir(dir), { recursive: true });
  let existing = {};
  try {
    existing = JSON.parse(readFileSync(join(dir, "cand-photos.json"), "utf8")).files || {};
  } catch {
    existing = {};
  }
  const files = {};
  const need = [];
  for (const url of urls) {
    const prev = existing[url];
    const ext = extOf(url);
    if (prev === null || (Array.isArray(prev) && prev.length === 3 && prev[2] === ext && typeof prev[0] === "string")) files[url] = prev;
    else need.push(url);
  }
  const fetched = await pool(need, 6, async (url) => {
    let body = await fetchBody(url);
    if (!body) body = await fetchBody(url);
    return body;
  });
  let sum = 0;
  let ok = 0;
  const missed = [];
  for (const url of urls) {
    if (need.includes(url)) continue;
    const prev = files[url];
    if (prev === null) missed.push(url);
    else {
      sum += prev[1];
      ok++;
    }
  }
  for (let i = 0; i < need.length; i++) {
    const url = need[i];
    const body = fetched[i];
    const ext = extOf(url);
    if (!body || !ext || !magicOk(ext, body)) {
      files[url] = null;
      missed.push(url);
      continue;
    }
    const sha = createHash("sha256").update(body).digest("hex");
    const pinRow = [sha, body.length, ext];
    if (localPhoto(pinRow, body) !== `/${PHOTO_DIR}/${sha}.${ext}`) throw new Error("pin rejected " + url);
    files[url] = pinRow;
    sum += body.length;
    ok++;
    writeFileSync(join(photoDir(dir), `${sha}.${ext}`), body);
  }
  if (!ok) throw new Error("every candidate photo fetch failed");
  const portraits = await pool(ids, 8, async (id, k) => {
    const hit = await fetchCongressBody(id);
    if ((k + 1) % 50 === 0) console.error(`congress ${k + 1}/${ids.length}`);
    return hit;
  });
  const cfiles = {};
  let csum = 0;
  let cok = 0;
  let cnull = 0;
  const sizes = { "225x275": 0, "450x550": 0, original: 0 };
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const hit = portraits[i];
    if (!hit) {
      cfiles[id] = null;
      cnull++;
      continue;
    }
    const sha = createHash("sha256").update(hit.body).digest("hex");
    const pinRow = [sha, hit.body.length, "jpg", hit.size];
    if (localPhoto(pinRow, hit.body) !== `/${PHOTO_DIR}/${sha}.jpg`) throw new Error("pin rejected " + id);
    cfiles[id] = pinRow;
    csum += hit.body.length;
    cok++;
    sizes[hit.size]++;
    writeFileSync(join(photoDir(dir), `${sha}.jpg`), hit.body);
  }
  if (!cok) throw new Error("every congress portrait fetch failed");
  const man = {
    v: 1,
    n: urls.length,
    ok,
    bytes: sum,
    files,
    congress: { n: ids.length, ok: cok, bytes: csum, files: cfiles },
  };
  writeFileSync(join(dir, "cand-photos.json"), JSON.stringify(man) + "\n");
  writeFileSync(join(photoDir(dir), "fallback.json"), "[]\n");
  sweep(dir, keepNames(files, urls, cfiles, ids));
  console.log(JSON.stringify({ n: urls.length, ok, bytes: sum, congress: cok, congressNull: cnull, congressBytes: csum, sizes, fallback: missed, pinned: true }));
}

async function main() {
  const check = process.argv.includes("--check");
  const pinning = process.argv.includes("--pin");
  if (check && pinning) throw new Error("pass only one of --check or --pin");
  if (check) {
    const { urls, sum, congress } = loadPins(pub);
    console.log(JSON.stringify({ n: urls.length, bytes: sum, congress: congress.ok, congressBytes: congress.sum, check: true }));
    return;
  }
  if (pinning) {
    await pin(pub);
    return;
  }
  await deploy(pub);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
