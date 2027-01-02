#!/usr/bin/env bash
# Build the three US ZCTA5 PMTiles archives the Directory ZIP search reads.
#
# Source: Census TIGER/Line 2024 ZCTA5 (tl_2024_us_zcta520), public domain.
# Output (gitignored, same as the other snapshot PMTiles):
#   snap/<dv>/postal/tiles/us-zcta5-2024-0-3.pmtiles
#   snap/<dv>/postal/tiles/us-zcta5-2024-4-6.pmtiles
#   snap/<dv>/postal/tiles/us-zcta5-2024-7-9.pmtiles
#
# The Directory already draws a picked ZIP from these files (postalShape +
# postalBounds). A missing archive leaves the pin-only fallback.
#
#   tools/postal/build_us_zcta_pmtiles.sh [out-dir]
#
# Env:
#   UDX_ZCTA_ZIP   path to the Census zip (downloaded when missing)
#   UDX_ZCTA_URL   Census URL
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OUT=${1:-"$ROOT/data/postal/zcta-pmtiles"}
URL=${UDX_ZCTA_URL:-https://www2.census.gov/geo/tiger/TIGER2024/ZCTA520/tl_2024_us_zcta520.zip}
ZIP=${UDX_ZCTA_ZIP:-"$ROOT/data/postal/cache/tl_2024_us_zcta520.zip"}
PIN_SHA=d96229dd890f71ec0a534b4ead7fefa5e53916c0ae8779198f8f90787b400753
PIN_BYTES=528806468

need() { command -v "$1" >/dev/null || { echo "missing $1" >&2; exit 1; }; }
need curl
need unzip
need ogr2ogr
need tippecanoe
need python3
need sha256sum

mkdir -p "$(dirname "$ZIP")" "$OUT"
if [ ! -f "$ZIP" ]; then
  echo "downloading $URL"
  curl -L --fail --retry 4 --retry-delay 4 -A "Ultredex-ZCTA-builder" -o "$ZIP.part" "$URL"
  mv "$ZIP.part" "$ZIP"
fi
got_sha=$(sha256sum "$ZIP" | awk '{print $1}')
got_bytes=$(wc -c < "$ZIP" | tr -d ' ')
if [ "$got_sha" != "$PIN_SHA" ] || [ "$got_bytes" != "$PIN_BYTES" ]; then
  echo "Census zip pin mismatch: sha256 $got_sha bytes $got_bytes" >&2
  echo "expected sha256 $PIN_SHA bytes $PIN_BYTES" >&2
  exit 1
fi

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
unzip -q -o "$ZIP" -d "$WORK/shp"
SHP="$WORK/shp/tl_2024_us_zcta520.shp"
if [ ! -f "$SHP" ]; then
  echo "zip did not contain tl_2024_us_zcta520.shp" >&2
  exit 1
fi

python3 "$ROOT/tools/postal/zcta_shp_to_geojson.py" "$SHP" "$WORK/geo"

# postalBounds reads z10, then 8/6/4/2. Keep each archive under the 24 MiB
# Workers static-asset file cap used by deploy/prepare-worker-assets.sh.
for shard in 0-3 4-6 7-9; do
  src="$WORK/geo/us-zcta5-2024-${shard}.geojsonl"
  dst="$OUT/us-zcta5-2024-${shard}.pmtiles"
  tippecanoe -o "$dst" -l zcta -f \
    --minimum-zoom=2 --maximum-zoom=10 \
    --simplification=8 \
    --no-feature-limit --no-tile-size-limit \
    --extend-zooms-if-still-dropping \
    --attribution="U.S. Census Bureau TIGER/Line 2024 ZCTA5" \
    "$src"
  bytes=$(wc -c < "$dst" | tr -d ' ')
  echo "wrote $dst ($bytes bytes)"
  if [ "$bytes" -gt 25165823 ]; then
    echo "$dst is over 24 MiB" >&2
    exit 1
  fi
done

node "$ROOT/tools/postal/verify_us_zcta_pmtiles.mjs" "$OUT"
echo "ZCTA PMTiles ready in $OUT"
