#!/usr/bin/env python3
"""patch_sld_years.py adds year-named state legislative packs and leaves 2024 alone."""
import gzip
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import patch_sld_years as p


def square(k, name):
    return {
        "type": "Feature",
        "properties": {"k": k, "n": name},
        "geometry": {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 0]]]},
    }


def build_stage(root):
    snap = root / "snap" / "udx046"
    geo = {}
    for plan, fips, key, name in (
        ("us-sldl-2024", "42", "42001", "State House District 1"),
        ("us-sldu-2024", "42", "42001", "State Senate District 1"),
        ("us-cd-119", "42", "4201", "Congressional District 1"),
    ):
        raw = p.dump({"type": "FeatureCollection", "features": [square(key, name)]})
        rel = f"geo/{plan}/{fips}.{p.sha(raw, 8)}.json.gz"
        (snap / rel).parent.mkdir(parents=True, exist_ok=True)
        (snap / rel).write_bytes(gzip.compress(raw, 9, mtime=0))
        geo[f"{plan}/{fips}"] = rel
    mraw = p.dump({"dataset_version": "udx046", "geo": geo})
    name = f"manifest.{p.sha(mraw, 32)}.json"
    (snap / name).write_bytes(mraw)
    (root / "current.json").write_text(json.dumps({"v": 1, "dv": "udx046", "manifest": f"/snap/udx046/{name}"}))
    (root / "index.html").write_text(f'<link rel="preload" href="/snap/udx046/{name}">\n')
    return geo


def manifest(root):
    cur = json.loads((root / "current.json").read_text())
    return cur["manifest"], json.loads((root / cur["manifest"].lstrip("/")).read_text())


def main():
    assert not (p.ROOT / "data" / "sld" / "v4-sld-lines.tar.gz").exists()
    assert p.PIN == p.ROOT / "data" / "sld" / "v4-sld-lines.json"
    assert p.PIN.is_file()
    assert p.PIN.stat().st_size < 250_000
    assert p.SOURCE_COMMIT == "a043463a4ba5e30d972104d34e9f84b852241a3b"
    assert p.SOURCE_REPO == "ge0r9b/v4"
    pins = p.load_pins()
    assert len(pins) == p.PIN_COUNT
    files = p.load_sources()
    assert len(files) == p.PIN_COUNT
    cache = {}
    # Alaska 2016 house stores polysIn 2020; the resolved ring must be closed lon/lat.
    ak = p.resolve_rows("house", 2016, "AK", files, cache, set())
    assert len(ak) == 40
    ring = ak[0]["polys"][0][0]
    assert ring[0] == ring[-1]
    assert -180 <= ring[0][0] <= 180 or ring[0][0] < -180
    # Pennsylvania 2024 house is the shared copy used only for polysIn, not imported.
    pa = p.feature_collection("house", 2024, "PA", files, cache)
    assert len(pa["features"]) == 203
    d55 = next(f for f in pa["features"] if f["properties"]["k"] == "42055")
    xs = [c[0] for c in d55["geometry"]["coordinates"][0]]
    ys = [c[1] for c in d55["geometry"]["coordinates"][0]]
    assert (round(min(xs), 4), round(min(ys), 4), round(max(xs), 4), round(max(ys), 4)) == (
        -79.7748, 40.3494, -79.2694, 40.5989
    )

    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        before = build_stage(root)
        result = p.patch(root)
        assert result["changed"], "first run adds nothing"
        rel, man = manifest(root)
        assert Path(rel).name in (root / "index.html").read_text(), "index.html not repointed"
        for key, old in before.items():
            assert man["geo"][key] == old, f"default plan moved: {key}"
        assert "us-sldl-2024/02" not in man["geo"]
        assert "us-sldl-2008/42" not in man["geo"]
        assert "us-sldu-2025/34" not in man["geo"]
        for (chamber, year), states in result["counts"].items():
            plan = f"{p.PLAN[chamber]}-{year}"
            assert len(states) == p.EXPECT_STATES[(chamber, year)]
            for st in states:
                fips = p.FIPS[st]
                packed = man["geo"][f"{plan}/{fips}"]
                raw = gzip.decompress((root / "snap" / "udx046" / packed).read_bytes())
                assert p.sha(raw, 8) == packed.split(".")[1]
                fc = json.loads(raw)
                assert fc["features"], f"{plan}/{fips} empty"
                for feat in fc["features"]:
                    assert set(feat["properties"]) == {"k", "n"}
                    assert feat["properties"]["k"].startswith(fips)
                    geom = feat["geometry"]
                    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
                    for poly in polys:
                        for ring in poly:
                            assert ring[0] == ring[-1], "open ring"
        # 2025 house is NJ and VA only. 2017 senate is NJ only.
        assert "us-sldl-2025/34" in man["geo"] and "us-sldl-2025/51" in man["geo"]
        assert "us-sldl-2025/42" not in man["geo"]
        assert "us-sldu-2017/34" in man["geo"] and "us-sldu-2017/42" not in man["geo"]
        snap1 = sorted(str(x) for x in root.rglob("*"))
        assert not p.patch(root)["changed"], "second run changed the stage"
        assert sorted(str(x) for x in root.rglob("*")) == snap1
    print("test_sld_years ok")


if __name__ == "__main__":
    main()
