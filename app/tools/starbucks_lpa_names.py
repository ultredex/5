#!/usr/bin/env python3
"""Apply fixes/starbucks-store-names-*.tsv to the shipped store-name pack (lpa/<lp>.<hash>/s<state>.json).

The Starbucks store names come from Starbucks' own store locator (https://www.starbucks.com/apiproxy/v1/locations),
whose store.name field is cut at 30 characters for most stores; the dex name is "Starbucks " + that field, so the
cut names are exactly 40 characters long. Store points are not in Postgres (migrations/0002_slim moved the
establishment_at rows to the static pack), so the corrected names reach the app through this pack.

  starbucks_lpa_names.py --in lpa/35e4df14.b0855253 --ledger fixes/starbucks-store-names-20261211.tsv --out lpa-new
  starbucks_lpa_names.py --report lpa/35e4df14.b0855253          (cap report only: names of exactly 40 characters)

Each ledger row is applied only if the pack still holds the ledger's old name at that index (and the ledger's address),
so a rerun on an already fixed pack changes nothing and a pack of another build is refused. Every state file is
written to <out>/<lp>.<hash8>/ (hash8 = sha1 over the sorted file names and bytes, as lp_extend / build_list_points
name their packs). The app reads the directory from the constant lpa:"lpa/<lp>.<hash8>/" in app/public/app.js, so a
new directory needs that constant (and the check_dex145 hash lock) bumped in a normal app build; this tool does not
touch app code.
"""
import argparse, collections, csv, hashlib, json, os, sys


def load_pack(d):
    pack = {}
    for fn in sorted(os.listdir(d)):
        if fn.startswith("s") and fn.endswith(".json"):
            pack[fn] = json.load(open(os.path.join(d, fn), encoding="utf-8"))
    return pack


def report(d):
    pack = load_pack(d)
    c = collections.Counter(len(n) for p in pack.values() for n in p["name"] if n)
    cut = c[40]
    print(f"{sum(c.values())} names, max length {max(c)}, exactly 40: {cut}, 39: {c[39]}, 38: {c[38]}")
    # a cap shows as a spike at one length with nothing above it (an uncapped field falls off smoothly)
    if cut > 2 * max(c[39], 1):
        print("WARNING: spike at 40 characters; the names are probably cut by an upstream field limit")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="src")
    ap.add_argument("--ledger")
    ap.add_argument("--out")
    ap.add_argument("--report")
    a = ap.parse_args()
    if a.report:
        return report(a.report)
    if not (a.src and a.ledger and a.out):
        ap.error("--in, --ledger and --out are required")
    pack = load_pack(a.src)
    rows = list(csv.DictReader(open(a.ledger, encoding="utf-8", newline=""), delimiter="\t"))
    applied = already = 0
    for r in rows:
        fn = f"s{r['state_fips']}.json"
        p = pack.get(fn)
        i = int(r["pack_index"])
        if p is None or i >= len(p["name"]):
            sys.exit(f"{r['location_key']}: no slot {i} in {fn}")
        if p["name"][i] == r["new_name"]:
            already += 1
            continue
        if p["name"][i] != r["old_name"]:
            sys.exit(f"{r['location_key']}: {fn}[{i}] is {p['name'][i]!r}, ledger expects {r['old_name']!r}")
        street = r["address"].split(",")[0].strip().lower()
        if not (p["address"][i] or "").lower().startswith(street):
            sys.exit(f"{r['location_key']}: address {p['address'][i]!r} does not match the ledger's {r['address']!r}")
        p["name"][i] = r["new_name"]
        applied += 1
    blobs = {fn: json.dumps(p, separators=(",", ":"), ensure_ascii=False).encode("utf-8") for fn, p in pack.items()}
    h = hashlib.sha1()
    for fn in sorted(blobs):
        h.update(fn.encode())
        h.update(blobs[fn])
    lp = next(iter(pack.values()))["lp"]
    out = os.path.join(a.out, f"{lp}.{h.hexdigest()[:8]}")
    os.makedirs(out, exist_ok=True)
    for fn, b in blobs.items():
        open(os.path.join(out, fn), "wb").write(b)
    print(f"{applied} applied, {already} already fixed, {len(rows)} ledger rows -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
