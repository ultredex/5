#!/usr/bin/env python3
"""Turn a Census TIGER/Line ZCTA5 shapefile into three GeoJSON shards.

Each feature keeps only the id the Directory map looks up: postal:us:<ZCTA5>.
Shards follow app/src/web/postal.ts: first digit 0-3, 4-6, and 7-9.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

SHARDS = (
    ("0-3", set("0123")),
    ("4-6", set("456")),
    ("7-9", set("789")),
)


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: zcta_shp_to_geojson.py <tl_*_us_zcta520.shp> <out-dir>", file=sys.stderr)
        return 2
    shp = Path(sys.argv[1])
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    if not shp.is_file():
        print(f"missing shapefile: {shp}", file=sys.stderr)
        return 1

    raw = out / "zcta-all.geojsonl"
    sql = f"SELECT ZCTA5CE20 AS zcta FROM {shp.stem}"
    subprocess.check_call(
        [
            "ogr2ogr",
            "-f",
            "GeoJSONSeq",
            "-t_srs",
            "EPSG:4326",
            "-lco",
            "RS=NO",
            "-sql",
            sql,
            str(raw),
            str(shp),
        ]
    )

    handles = {name: open(out / f"us-zcta5-2024-{name}.geojsonl", "w", encoding="utf-8") for name, _ in SHARDS}
    counts = {name: 0 for name, _ in SHARDS}
    seen = set()
    try:
        with raw.open(encoding="utf-8") as src:
            for line in src:
                if not line.strip():
                    continue
                feat = json.loads(line)
                props = feat.get("properties") or {}
                zcta = str(props.get("zcta") or "")
                if len(zcta) != 5 or not zcta.isdigit():
                    raise SystemExit(f"bad ZCTA id: {zcta!r}")
                if zcta in seen:
                    raise SystemExit(f"duplicate ZCTA {zcta}")
                seen.add(zcta)
                feat["properties"] = {"id": f"postal:us:{zcta}", "zcta": zcta}
                digit = zcta[0]
                for name, digits in SHARDS:
                    if digit in digits:
                        handles[name].write(json.dumps(feat, separators=(",", ":")) + "\n")
                        counts[name] += 1
                        break
                else:
                    raise SystemExit(f"ZCTA {zcta} did not match a shard")
    finally:
        for fh in handles.values():
            fh.close()
        raw.unlink(missing_ok=True)

    total = sum(counts.values())
    if total != 33791:
        raise SystemExit(f"expected 33791 ZCTAs, wrote {total}")
    for name, n in counts.items():
        print(f"shard {name}: {n}")
    print(f"total {total}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
