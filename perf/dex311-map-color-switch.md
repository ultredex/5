# Map color switch (dex311)

Branch `perf/map-color-switch`, rebased onto `origin/main` `51bac35d` (dex310). Build label `dex311`.

Company maps for Starbucks, McDonald's, Wawa, Walmart, and the Marriott and Hilton brands paint county fills in Bubbles and Heat map. Switching those two modes used to call Leaflet `setStyle` on every visible county path even though the fills were already correct.

Playwright Chromium on port 8866, cache disabled. Desktop is 1280×800. Mobile is 390×844. The map is set to `[39.5, -98.35]` at zoom 6. Times are milliseconds from the layer click until the path signature stays stable. `setStyle` counts wrap `L.Path.prototype.setStyle`.

## Map-color controls

The company map has no separate palette picker and no basemap switcher. The controls that change map color are:

- `#dexLyr`: Dots, Bubbles, Heat map
- `#bLyr`: US House, State Senate, State House, School district, Municipal, Postal, Boundaries
- the company picker, which changes the brand fill

The basemap stays the ArcGIS World Street Map tiles. This change only skips county restyles whose fill and stroke are already painted. The McDonald's to Starbucks recolor path is unchanged.

## Change

`udxHeatRestyle` records a paint key from the brand, tier, max count, county count, loaded points, zoom, and boundary keys. If that key matches the last paint, the county loop is skipped.

`udxHeatApplyLayer` walks each boundary layer and stores `__udxStyleKey` from fill color, fill opacity, stroke, weight, fill flag, and opacity. `setStyle` runs only when that key changes. Bubbles and Heat map share the same county style, so that switch makes 0 `setStyle` calls once the counties have settled.

## Bubbles to Heat map

| | Click ms | Paint ms | `setStyle` calls | Filled counties | Fill |
|---|---:|---:|---:|---:|---|
| Desktop Starbucks dex308 | 28.3 | 62.6 | 2412 | 982 | `#00754a` |
| Desktop Starbucks dex310 | 29.0 | 70.8 | 2412 | 982 | `#00754a` |
| Desktop Starbucks dex311 | 10.9 | 46.9 | 0 | 982 | `#00754a` |
| Desktop McDonald's dex308 | 34.6 | 81.5 | 2412 | 1692 | `#ffcc00` |
| Desktop McDonald's dex310 | 35.8 | 78.7 | 2412 | 1692 | `#ffcc00` |
| Desktop McDonald's dex311 | 18.4 | 58.0 | 0 | 1692 | `#ffcc00` |
| Mobile Starbucks dex308 | 7.9 | 61.4 | 1088 | 355 | `#00754a` |
| Mobile Starbucks dex310 | 8.0 | 62.9 | 1088 | 355 | `#00754a` |
| Mobile Starbucks dex311 | 2.5 | 63.9 | 0 | 355 | `#00754a` |
| Mobile McDonald's dex308 | 9.4 | 63.0 | 1088 | 621 | `#ffcc00` |
| Mobile McDonald's dex310 | 9.1 | 52.9 | 1088 | 621 | `#ffcc00` |
| Mobile McDonald's dex311 | 3.2 | 55.5 | 0 | 621 | `#ffcc00` |

dex308 is the earlier measurement on the pre-rebase branch. dex310 is `51bac35d`, measured on the same port after the rebase. dex311 is the shipped commit.

## Parity

Heat map to Dots clears the brand fills to 0 on every build above. Dots back to Heat map restores the same fill and the same filled-county count:

| | dex308 | dex310 | dex311 |
|---|---:|---:|---:|
| Desktop Starbucks `#00754a` | 982 | 982 | 982 |
| Desktop McDonald's `#ffcc00` | 1692 | 1692 | 1692 |
| Mobile Starbucks `#00754a` | 355 | 355 | 355 |
| Mobile McDonald's `#ffcc00` | 621 | 621 | 621 |

The dex311 run rendered the `dex311` label, recorded 0 console errors, 0 page errors, and 0 HTTP errors.

## Staged boot bytes

`node app/tools/minify_boot.mjs --stage` writes the minified boot files. Those files and the `.br` copies stay out of git. Sizes below are the 8-file boot set: `index.html`, minified `app.css`, minified `app.js`, minified `wadm.js`, manifest, dex-head, topics, and the geo boot index. Compressed sizes use `gzip -9 -n` and `brotli -q 11`.

| File | dex310 raw | dex310 gz-9 | dex310 br-11 | dex311 raw | dex311 gz-9 | dex311 br-11 |
|---|---:|---:|---:|---:|---:|---:|
| index.html | 7041 | 2558 | 2115 | 7041 | 2560 | 2113 |
| app.css | 72239 | 12353 | 11038 | 72239 | 12353 | 11038 |
| app.js | 391793 | 132777 | 106041 | 392397 | 132976 | 106343 |
| wadm.js | 5748 | 2765 | 2479 | 5748 | 2765 | 2479 |
| manifest | 70095 | 20674 | 14767 | 70095 | 20674 | 14767 |
| dex-head | 28509 | 2804 | 2111 | 28509 | 2804 | 2111 |
| topics | 5788 | 1186 | 958 | 5788 | 1186 | 958 |
| geo-index | 4871 | 2070 | 1613 | 4871 | 2070 | 1613 |
| Total | 586084 | 177187 | 141122 | 586688 | 177388 | 141422 |

The 8-file total grows by 604 raw bytes, 201 gzip bytes, and 300 brotli bytes. Staged `app.js` grows by 604 raw bytes, 199 gzip bytes, and 302 brotli bytes. Source `app.js` grows from 444371 bytes on dex310 to 445170 bytes on dex311.
