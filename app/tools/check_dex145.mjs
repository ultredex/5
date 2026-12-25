// dex350: the committed public frontend. Asset ids are blake3(base64(bytes) +
// extension) truncated to 32 hex chars (the same function as deploy/dex135/hash.mjs).
// SHA-256 locks those bytes without that dependency. app.js, app.css, and wadm.js
// stay the editable sources. The hashed names index.html loads are the minified
// boot copies written by tools/minify_boot.mjs.
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeBoot } from "./minify_boot.mjs";

const pub = join(dirname(fileURLToPath(import.meta.url)), "../public");

const files = {
  "app.js": {
    bytes: 466461,
    sha256: "d8072285d77b34827f57c12722df4813535f1fd0f67c261a9b9a270488d15779",
    blake3: "fe3485c4fcab35aa9f89e199ceee4d30",
  },
  "app.css": {
    bytes: 117387,
    sha256: "c5b76dc8dc71125538f1788474406c934e13180f367c50b2cfc14cc9e57102ea",
    blake3: "fb7b7cc21e016acd8508177e4d027cc5",
  },
  "index.html": {
    bytes: 7938,
    sha256: "13d46efd29ff0e08a37c1a304ac3a469b05f315f2987a20895738f5daa02d87e",
    blake3: "ef135a8b7609479cd5506752623b2a12",
  },
  "candidates.json": {
    bytes: 202642,
    sha256: "7e8591c3a023f98c83713d08fb84d5ac2385edb187311f8d991c1136e26c1913",
    blake3: "eb1e57fe3adac6c3d9c84ea0f4b4b6bd",
  },
  "gcities.json": {
    bytes: 15530,
    sha256: "23f23e9cbff49a89278200ff0782a2ff8ed684d5c72963dde21a56925fc49605",
    blake3: "e96a330f455dfd3e012eb2fd38bbe9c5",
  },
  "current.json": {
    bytes: 180,
    sha256: "cd54abceba979c7ff42d485806a00aee3070375fc80d2bd39c1f99904cdd6e9c",
    blake3: "ca287e6141919082adf559b6944758f0",
  },
};

const links = {
  "app.dex350.b3db0662509a9b97894c6dc1a434907e.js": {
    bytes: 408020,
    sha256: "c5291041f6b911bcdfddfbf3abd0d9dc045bb650daffc28f539c187e94dfc9e1",
  },
  "app.dex256.f7b7ab5d2f2c646056c76eec068d9181.css": {
    bytes: 87436,
    sha256: "89d09528b5e6fa1d641ff32d09579c3855484b1dc642c397463e6a1e661dd834",
  },
};

// Boot reads the page is allowed to keep. Everything else under these
// prefixes is a test hook and must not ship.
const BOOT_READS = new Set(["__udxPre", "__udxCur", "__udxLib", "__udxDir", "__udxChunk", "__udxChunkP", "__udxSide"]);

export function shippedHookHits(src) {
  const hits = [];
  const seen = new Set();
  function add(index, text) {
    const key = index + "\0" + text;
    if (seen.has(key)) return;
    seen.add(key);
    hits.push(text);
  }
  const dot = /(?:window|globalThis|self)\s*\.\s*(__(?:udx|dex|flush)[A-Za-z0-9_]*)/g;
  let m;
  while ((m = dot.exec(src))) {
    const name = m[1];
    const host = m[0].slice(0, m[0].indexOf(".")).trim();
    const after = src.slice(m.index + m[0].length);
    const assign = /^\s*=(?!=)/.test(after);
    if (host === "window" && BOOT_READS.has(name) && !assign) continue;
    add(m.index, m[0].replace(/\s+/g, "") + (assign ? "=" : ""));
  }
  const bracket = /(?:window|globalThis|self)\s*\[\s*(['"])(__(?:udx|dex|flush)[A-Za-z0-9_]*)\1\s*\]/g;
  while ((m = bracket.exec(src))) add(m.index, m[0].replace(/\s+/g, ""));
  const bare = /(?<![\w$.])(__(?:udx|dex|flush)[A-Za-z0-9_]*)\s*=(?!=)/g;
  while ((m = bare.exec(src))) add(m.index, m[0].replace(/\s+/g, ""));
  return hits;
}

let failed = 0;
function bad(msg) {
  failed++;
  console.error("FAIL", msg);
}

for (const [name, exp] of Object.entries(files)) {
  const buf = readFileSync(join(pub, name));
  const sha = createHash("sha256").update(buf).digest("hex");
  if (buf.length !== exp.bytes) bad(`${name} bytes ${buf.length} != ${exp.bytes}`);
  if (sha !== exp.sha256) bad(`${name} sha256 ${sha}`);
  else console.log(`ok ${name} ${exp.bytes} blake3:${exp.blake3}`);
}

const html = readFileSync(join(pub, "index.html"), "utf8");
for (const name of Object.keys(links)) {
  if (!html.includes("/" + name)) bad(`index.html missing /${name}`);
}
if (!html.includes("<!-- dex350 -->")) bad("index.html missing dex350 marker");
const wadmName = "wadm.dex279.60c70c1416c04b38e3629cbee270d44c.js";
const wadmBuf = readFileSync(join(pub, "wadm.js"));
const wadmMd5 = createHash("md5").update(wadmBuf).digest("hex");
if (wadmBuf.length !== 13248 || wadmMd5 !== "d1c525b2957c4a60e8a9cb7ba2002539") bad(`wadm.js md5 ${wadmMd5} bytes ${wadmBuf.length}`);
if (!html.includes("/" + wadmName)) bad("index.html missing wadm script");
if (!html.includes("/snap/udx046/manifest.efd95514142520be9c5b3ab2850c5d06.json")) bad("index.html missing udx046 manifest");
if (!html.includes("<!-- ctype-fix 2026-11-27 -->")) bad("index.html missing ctype-fix comment");

const cur = JSON.parse(readFileSync(join(pub, "current.json"), "utf8"));
if (cur.dv !== "udx046" || cur.v !== 1 || cur.manifest !== "/snap/udx046/manifest.efd95514142520be9c5b3ab2850c5d06.json" || cur.manifest_dex089_base !== "/snap/udx046/manifest.a063fee607125ef4b9bce0194e7ed945.json") {
  bad("current.json is not the udx046 record");
}
if (Object.keys(cur).length !== 4) bad("current.json has fields the live file does not");

const js = readFileSync(join(pub, "app.js"), "utf8");
if (!js.includes('Qo="dex350"')) bad("app.js build id is not dex350");
if (js.includes("window.__udxFind")) bad("app.js defines window.__udxFind");
for (const hit of shippedHookHits(js)) bad(`app.js has test hook ${hit}`);
if (!js.includes('A("/gcities.json")')) bad("app.js does not load gcities.json");
if (!js.includes('A("/candidates.json")')) bad("app.js does not load candidates.json");
if (html.includes("candidates.json")) bad("candidates.json is on the boot preload");

const stage = join(dirname(fileURLToPath(import.meta.url)), "../../deploy/stage");
function checkShip(dir, name, exp) {
  const path = join(dir, name);
  if (!existsSync(path)) { bad(`${dir} missing ${name}`); return; }
  const st = lstatSync(path);
  const buf = readFileSync(path);
  const sha = createHash("sha256").update(buf).digest("hex");
  if (!st.isFile() || st.isSymbolicLink()) bad(`${name} is not the minified boot file`);
  else if (buf.length !== exp.bytes || sha !== exp.sha256) bad(`${name} bytes ${buf.length} sha256 ${sha}`);
  else console.log(`ok shipped ${name} ${buf.length}`);
}
const shipDir = mkdtempSync(join(tmpdir(), "udx-boot-"));
const built = await writeBoot(shipDir, { rewriteIndex: false });
for (const [link, exp] of Object.entries(links)) checkShip(shipDir, link, exp);
checkShip(shipDir, wadmName, { bytes: 5748, sha256: "ef12c8a5406b54e8f8a436ec70cb39ae4513106520153255f6d7613358ffd541" });
if (built.app.name !== Object.keys(links)[0]) bad(`built app name ${built.app.name}`);
rmSync(shipDir, { recursive: true, force: true });
if (existsSync(join(stage, "index.html"))) {
  const staged = readFileSync(join(stage, "index.html"), "utf8");
  for (const name of [...Object.keys(links), wadmName]) {
    if (!staged.includes("/" + name)) bad(`stage index.html missing /${name}`);
  }
  for (const [link, exp] of Object.entries(links)) checkShip(stage, link, exp);
  checkShip(stage, wadmName, { bytes: 5748, sha256: "ef12c8a5406b54e8f8a436ec70cb39ae4513106520153255f6d7613358ffd541" });
}

if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
console.log("dex350 public frontend matches the hash lock");
