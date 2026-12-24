#!/usr/bin/env python3
"""Add past-year state house and state senate geo plans to an Ultredex deploy stage.

ge0r9b/v4 already publishes the shared lines under
v3/app/public/state-house/<Y>/<ST>-lines.json and
v3/app/public/state-senate/<Y>/<ST>-lines.json. The line files are not
committed. data/sld/v4-sld-lines.json pins sha256 and length for each file at
ge0r9b/v4 commit a043463a4ba5e30d972104d34e9f84b852241a3b. This fetches those
files into gitignored data/sld/cache, resolves polysIn to the polygons stored
in the named year, decodes the v4 topo-3 rings, and writes snapshot packs:

  geo/us-sldl-<Y>/<fips>.<sha8>.json.gz
  geo/us-sldu-<Y>/<fips>.<sha8>.json.gz

in the same FeatureCollection shape as us-sldl-2024 and us-sldu-2024
(properties k, n). Years written: house 2016-2023 and 2025, senate 2016-2023.
2024 stays the existing udx046 plans. 2008-2015 are not invented. The default
drawn plans are not repointed. Derived packs and the rewritten manifest stay
on the stage. A second run changes nothing.

Fetch order, each body accepted only when it matches the pin:
  1. data/sld/cache, when the cached bytes already match
  2. gh api of ge0r9b/v4 at the pinned commit, when that account can read it
  3. the public line files on v4a.ge0r9b.workers.dev, then v3.ge0r9b.workers.dev
A body that does not match the pin is rejected. The stage build stops if a
file cannot be obtained.

  python3 app/tools/patch_sld_years.py <stage-dir>
"""
import gzip
import hashlib
import json
import subprocess
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PIN = ROOT / "data" / "sld" / "v4-sld-lines.json"
CACHE = ROOT / "data" / "sld" / "cache"
SOURCE_REPO = "ge0r9b/v4"
SOURCE_COMMIT = "a043463a4ba5e30d972104d34e9f84b852241a3b"
PUBLIC_HOSTS = (
    "https://v4a.ge0r9b.workers.dev/",
    "https://v3.ge0r9b.workers.dev/",
)
PIN_COUNT = 456

FIPS = {
    "AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08",
    "CT": "09", "DE": "10", "DC": "11", "FL": "12", "GA": "13", "HI": "15",
    "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21",
    "LA": "22", "ME": "23", "MD": "24", "MA": "25", "MI": "26", "MN": "27",
    "MS": "28", "MO": "29", "MT": "30", "NE": "31", "NV": "32", "NH": "33",
    "NJ": "34", "NM": "35", "NY": "36", "NC": "37", "ND": "38", "OH": "39",
    "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45", "SD": "46",
    "TN": "47", "TX": "48", "UT": "49", "VT": "50", "VA": "51", "WA": "53",
    "WV": "54", "WI": "55", "WY": "56",
}

# Years imported into Ultredex. 2024 source files are kept only so polysIn can
# resolve; they are not written over us-sldl-2024 / us-sldu-2024.
IMPORT = {
    "house": (2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2025),
    "senate": (2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023),
}
PLAN = {"house": "us-sldl", "senate": "us-sldu"}
KEEP = ("us-sldl-2024", "us-sldu-2024", "us-cd-119")

# State counts verified against ge0r9b/v4 main at SOURCE_COMMIT.
EXPECT_STATES = {
    ("house", 2016): 43, ("house", 2017): 2, ("house", 2018): 45, ("house", 2019): 4,
    ("house", 2020): 43, ("house", 2021): 2, ("house", 2022): 45, ("house", 2023): 4,
    ("house", 2025): 2,
    ("senate", 2016): 43, ("senate", 2017): 1, ("senate", 2018): 42, ("senate", 2019): 3,
    ("senate", 2020): 43, ("senate", 2021): 1, ("senate", 2022): 43, ("senate", 2023): 4,
}


def sha(data, n):
    return hashlib.sha256(data).hexdigest()[:n]


def dump(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()


def public_rel(name):
    chamber, year, filename = name.split("/")
    folder = "state-house" if chamber == "house" else "state-senate"
    return f"{folder}/{year}/{filename}"


def repo_path(name):
    return "v3/app/public/" + public_rel(name)


def load_pins():
    if not PIN.is_file():
        raise SystemExit(f"missing sld line pins: {PIN}")
    doc = json.loads(PIN.read_text(encoding="utf-8"))
    files = doc.get("files")
    if doc.get("v") != 1 or doc.get("repo") != SOURCE_REPO or doc.get("commit") != SOURCE_COMMIT:
        raise SystemExit("sld line pins are not the reviewed ge0r9b/v4 commit")
    if not isinstance(files, dict) or doc.get("n") != PIN_COUNT or len(files) != PIN_COUNT:
        raise SystemExit(f"sld line pins count {0 if not isinstance(files, dict) else len(files)} != {PIN_COUNT}")
    keys = list(files)
    if keys != sorted(keys):
        raise SystemExit("sld line pin paths are not sorted")
    total = 0
    for name, pin in files.items():
        parts = name.split("/")
        if len(parts) != 3 or parts[0] not in PLAN or not parts[2].endswith("-lines.json"):
            raise SystemExit(f"unexpected sld line pin {name}")
        if not isinstance(pin, list) or len(pin) != 2:
            raise SystemExit(f"bad sld line pin {name}")
        digest, size = pin
        if not isinstance(digest, str) or len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest):
            raise SystemExit(f"bad sld line sha256 {name}")
        if not isinstance(size, int) or size < 1:
            raise SystemExit(f"bad sld line length {name}")
        total += size
    if doc.get("bytes") != total:
        raise SystemExit(f"sld line pin bytes {doc.get('bytes')} != {total}")
    return files


def pin_ok(raw, pin):
    return len(raw) == pin[1] and hashlib.sha256(raw).hexdigest() == pin[0]


def read_cache(name, pin):
    path = CACHE / name
    if not path.is_file():
        return None
    raw = path.read_bytes()
    return raw if pin_ok(raw, pin) else None


def write_cache(name, raw):
    path = CACHE / name
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(raw)
    tmp.replace(path)


_gh_state = {"ok": None}


def gh_fetch(name):
    if _gh_state["ok"] is False:
        return None
    endpoint = f"repos/{SOURCE_REPO}/contents/{repo_path(name)}?ref={SOURCE_COMMIT}"
    proc = subprocess.run(
        ["gh", "api", endpoint, "-H", "Accept: application/vnd.github.raw"],
        capture_output=True,
    )
    if proc.returncode != 0 or not proc.stdout:
        _gh_state["ok"] = False
        return None
    _gh_state["ok"] = True
    return proc.stdout


def http_fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "ultredex-sld-lines"})
    last = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=40) as resp:
                return resp.read()
        except (urllib.error.URLError, TimeoutError, OSError) as err:
            last = err
            time.sleep(1 + attempt)
    raise SystemExit(f"could not fetch {url}: {last}")


def fetch_one(name, pin):
    cached = read_cache(name, pin)
    if cached is not None:
        return cached
    errors = []
    raw = gh_fetch(name)
    if raw is not None:
        if pin_ok(raw, pin):
            write_cache(name, raw)
            return raw
        errors.append(f"gh {SOURCE_REPO}@{SOURCE_COMMIT} sha256 mismatch")
    rel = public_rel(name)
    for host in PUBLIC_HOSTS:
        url = host + rel
        try:
            raw = http_fetch(url)
        except SystemExit as err:
            errors.append(str(err))
            continue
        if pin_ok(raw, pin):
            write_cache(name, raw)
            return raw
        got = hashlib.sha256(raw).hexdigest()
        errors.append(f"{url} sha256 {got} size {len(raw)} != pin {pin[0]} {pin[1]}")
    detail = "; ".join(errors) if errors else "no source returned the pinned bytes"
    raise SystemExit(f"sld lines {name} did not match the pin: {detail}")


def load_sources():
    pins = load_pins()
    raw_by_name = {}
    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = {pool.submit(fetch_one, name, pin): name for name, pin in pins.items()}
        for fut in as_completed(futures):
            name = futures[fut]
            raw_by_name[name] = fut.result()
    files = {}
    for name, raw in raw_by_name.items():
        chamber, year, filename = name.split("/")
        files[(chamber, int(year), filename[:2])] = json.loads(raw)
    return files


def decode_ring(pieces, arcs, scale):
    flat = []
    lx = 0
    ly = 0
    for pi, piece in enumerate(pieces):
        if isinstance(piece, (int, float)) and not isinstance(piece, bool):
            rev = piece < 0
            arc = arcs[len(arcs) - 1 - ((~int(piece)) if rev else int(piece))]
            n = len(arc) // 2
            start = 0 if pi == 0 else 1
            for j in range(start, n):
                q = n - 1 - j if rev else j
                x = arc[2 * q]
                y = arc[2 * q + 1]
                flat.extend((x - lx, y - ly))
                lx, ly = x, y
            continue
        defin = isinstance(piece, list) and len(piece) == 1 and not isinstance(piece[0], (int, float))
        body = piece[0] if defin else piece
        rec = ([] if pi == 0 else [lx, ly]) if defin else None
        for i in range(0, len(body), 2):
            flat.extend((body[i], body[i + 1]))
            lx += body[i]
            ly += body[i + 1]
            if rec is not None:
                rec.extend((lx, ly))
        if rec is not None:
            arcs.append(rec)
    ring = []
    x = 0
    y = 0
    for i in range(0, len(flat), 2):
        x += flat[i]
        y += flat[i + 1]
        ring.append([round(x / scale, 4), round(y / scale, 4)])
    if ring and ring[0] != ring[-1]:
        ring.append(list(ring[0]))
    return ring


def decode_doc(doc):
    if doc.get("topo") != 3:
        return doc
    scale = doc.get("scale") or 100000
    arcs = []
    rows = []
    for row in doc["rows"]:
        if not row.get("polys"):
            rows.append(row)
            continue
        polys = []
        for poly in row["polys"]:
            rings = [decode_ring(piece, arcs, scale) for piece in poly]
            rings = [ring for ring in rings if len(ring) >= 4]
            if rings:
                polys.append(rings)
        out = dict(row)
        out["polys"] = polys
        rows.append(out)
    decoded = dict(doc)
    decoded["rows"] = rows
    decoded.pop("topo", None)
    decoded.pop("scale", None)
    return decoded


def resolve_rows(chamber, year, st, files, cache, stack):
    key = (chamber, year, st)
    if key in cache:
        return cache[key]
    if key in stack:
        raise SystemExit(f"polysIn cycle at {chamber} {year} {st}")
    doc = files.get(key)
    if doc is None:
        raise SystemExit(f"missing {chamber} {year} {st} lines")
    stack.add(key)
    decoded = decode_doc(doc)
    by_nm = {str(row["nm"]): row for row in decoded["rows"]}
    rows = []
    for row in decoded["rows"]:
        if row.get("polys"):
            rows.append(row)
            continue
        src_year = row.get("polysIn")
        if src_year is None:
            raise SystemExit(f"{chamber} {year} {st} district {row.get('nm')} has no polygons")
        src_chamber = chamber
        if row.get("polysAt") == "state-house":
            src_chamber = "house"
        elif row.get("polysAt") == "state-senate":
            src_chamber = "senate"
        src_rows = resolve_rows(src_chamber, int(src_year), st, files, cache, stack)
        match = next((item for item in src_rows if str(item["nm"]) == str(row["nm"])), None)
        if not match or not match.get("polys"):
            raise SystemExit(
                f"{chamber} {year} {st} district {row.get('nm')} polysIn {src_year} did not resolve"
            )
        copied = dict(row)
        copied["polys"] = match["polys"]
        copied.pop("polysIn", None)
        copied.pop("polysAt", None)
        rows.append(copied)
    stack.remove(key)
    cache[key] = rows
    return rows


def geoid(fips, nm, chamber):
    nm = str(nm)
    if nm.isdigit():
        return fips + nm.zfill(3)
    if fips == "02" and chamber == "senate" and len(nm) == 1 and nm.isalpha():
        return fips + "00" + nm
    return fips + nm


def lon_interval(lons):
    xs = sorted(set(((x + 180.0) % 360.0) - 180.0 if (x < -180 or x > 180) else x for x in lons))
    lo, hi = xs[0], xs[-1]
    gap, idx = max(((xs[j + 1] - xs[j], j) for j in range(len(xs) - 1)), default=(0.0, 0))
    if max(gap, 360 - (hi - lo)) < 10:
        return -180.0, 180.0, 0
    if gap <= 360 - (hi - lo):
        return lo, hi, 0
    west, east = xs[idx + 1], xs[idx] + 360
    if (west + east) / 2 > 180:
        return west - 360, east - 360, -360
    return west, east, 360


def unwrap(geom):
    lons = []

    def walk(coords):
        if isinstance(coords[0], (int, float)):
            lons.append(coords[0])
            return
        for item in coords:
            walk(item)

    walk(geom["coordinates"])
    _w, _e, shift = lon_interval(lons)
    if not shift:
        return geom
    if shift < 0:
        cut = _w + 360
        move = lambda x: x - 360 if x >= cut else x
    else:
        cut = _e - 360
        move = lambda x: x + 360 if x <= cut else x

    def shift_coords(coords):
        if isinstance(coords[0], (int, float)):
            return [move(coords[0]), coords[1]]
        return [shift_coords(item) for item in coords]

    return {"type": geom["type"], "coordinates": shift_coords(geom["coordinates"])}


def geometry(polys):
    if not polys:
        raise SystemExit("district with no ring")
    if len(polys) == 1:
        geom = {"type": "Polygon", "coordinates": polys[0]}
    else:
        geom = {"type": "MultiPolygon", "coordinates": polys}
    return unwrap(geom)


def feature_collection(chamber, year, st, files, cache):
    fips = FIPS.get(st)
    if not fips:
        raise SystemExit(f"no fips for {st}")
    rows = resolve_rows(chamber, year, st, files, cache, set())
    feats = []
    for row in rows:
        feats.append({
            "type": "Feature",
            "properties": {"k": geoid(fips, row["nm"], chamber), "n": row.get("label") or str(row["nm"])},
            "geometry": geometry(row["polys"]),
        })
    if not feats:
        raise SystemExit(f"{chamber} {year} {st} resolved to no districts")
    return {"type": "FeatureCollection", "features": feats}


def patch(stage):
    stage = Path(stage)
    files = load_sources()
    cache = {}
    current_path, index_path = stage / "current.json", stage / "index.html"
    current = json.loads(current_path.read_text(encoding="utf-8"))
    rel = str(current.get("manifest") or "").lstrip("/")
    if not rel.startswith("snap/") or not rel.endswith(".json"):
        raise SystemExit(f"current.json manifest is not a snapshot path: {current.get('manifest')}")
    manifest_path = stage / rel
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if dump(manifest) != manifest_path.read_bytes():
        raise SystemExit("manifest JSON does not round-trip; not rewriting it")
    snap = manifest_path.parent
    geo = manifest["geo"]
    before_keep = {key: geo[key] for key in geo if key.split("/")[0] in KEEP}

    payloads, updates = {}, {}
    counts = {}
    for chamber, years in IMPORT.items():
        for year in years:
            states = sorted(st for (ch, y, st) in files if ch == chamber and y == year)
            expect = EXPECT_STATES[(chamber, year)]
            if len(states) != expect:
                raise SystemExit(f"{chamber} {year} has {len(states)} states, expected {expect}")
            counts[(chamber, year)] = states
            plan = f"{PLAN[chamber]}-{year}"
            for st in states:
                fips = FIPS[st]
                raw = dump(feature_collection(chamber, year, st, files, cache))
                new_rel = f"geo/{plan}/{fips}.{sha(raw, 8)}.json.gz"
                key = f"{plan}/{fips}"
                if geo.get(key) == new_rel and (snap / new_rel).is_file():
                    continue
                payloads[new_rel] = raw
                updates[key] = new_rel

    for key, old in before_keep.items():
        if geo.get(key) != old:
            raise SystemExit(f"default plan key moved: {key}")

    if not updates:
        return {"changed": False, "counts": counts}
    geo.update(updates)
    manifest_raw = dump(manifest)
    manifest_name = f"manifest.{sha(manifest_raw, 32)}.json"
    for new_rel, raw in payloads.items():
        (snap / new_rel).parent.mkdir(parents=True, exist_ok=True)
        (snap / new_rel).write_bytes(gzip.compress(raw, 9, mtime=0))
    (snap / manifest_name).write_bytes(manifest_raw)
    old_base = Path(rel).name
    if old_base != manifest_name:
        index = index_path.read_text(encoding="utf-8")
        if old_base not in index:
            raise SystemExit(f"index.html does not name {old_base}")
        index_path.write_text(index.replace(old_base, manifest_name), encoding="utf-8")
        ct = current_path.read_text(encoding="utf-8")
        if old_base not in ct:
            raise SystemExit(f"current.json does not name {old_base}")
        current_path.write_text(ct.replace(old_base, manifest_name), encoding="utf-8")
        manifest_path.unlink()
    return {"changed": True, "manifest": manifest_name, "keys": updates, "counts": counts}


def main(argv):
    if len(argv) != 2:
        raise SystemExit("usage: patch_sld_years.py <stage-dir>")
    result = patch(Path(argv[1]))
    if result["changed"]:
        print("sld years: manifest " + result["manifest"])
    else:
        print("sld years: already present")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
