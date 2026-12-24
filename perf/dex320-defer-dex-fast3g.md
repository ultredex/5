# Defer dex.json until state outlines paint (dex320)

Branch `perf/defer-dex-fast3g-dex320`, from `origin/main` `90f9444b` (dex319). Build label `dex320`.

## Root cause

Cold home already waits for `udxAfterOutlines` before starting `search/dex.cd72a872.json`. The earlier 8,736 ms "outline" time was `document.body.dataset.full`, which flips only after `dex.json` finishes. On dex319 Fast-3G mobile, the states chunk finished at 1,480 ms, outline pixels appeared at 4,367 ms, and `dex.json` started at 4,351 ms.

The state layer `load` handler called `udxOutlinesDone` immediately. That released the deferred boot batch — `dex.json`, the people index, the county index, `valid-to.json`, `gcities.json`, `nat.json`, and `uv-usstates.js` — before the outline canvases had painted. The 45 s fallback was not the trigger. Focusing or typing in `#q` still starts `dex.json` immediately, which is required for early search.

## Change

The state layer `load` handler now waits for two animation frames before `udxOutlinesDone`. The 45 s fallback stays. A missing state layer still releases the gate. `dex-head` still paints the first directory. No visual change.

## Measurements

Port 8868, brotli responses, Fast-3G at 1.6 Mbps down, 750 Kbps up, 150 ms RTT. Mobile is 390×844 at 4× CPU. Desktop is 1280×800 at 1× CPU. Times are milliseconds. Outline time is the first non-empty state canvas. Pre-outline bytes are encoded response bytes for requests that started at or before that paint.

| | dex319 | dex320 |
|---|---:|---:|
| Fast-3G mobile FCP | 608 | 584 |
| Fast-3G states chunk finish | 1,480 | 1,473 |
| Fast-3G outlines visible | 4,367 | 4,345 |
| Fast-3G dex.json start / finish | 4,351 / 8,417 | 4,397 / 8,467 |
| Fast-3G TBT / max long task | 226 / 223 | 196 / 204 |
| Fast-3G pre-outline bytes | 1,042,515 | 274,590 |
| Mobile FCP | 80 | 88 |
| Mobile outlines visible | 740 | 622 |
| Mobile dex.json start / finish | 1,004 / 1,116 | 902 / 1,014 |
| Mobile TBT / max long task | 182 / 200 | 199 / 207 |
| Desktop FCP | 48 | 44 |
| Desktop outlines visible | 215 | 196 |
| Desktop dex.json start / finish | 231 / 359 | 243 / 357 |
| Desktop TBT / max long task | 1 / 51 | 1 / 51 |
| Desktop pre-outline bytes | 340,207 | 340,180 |
| Embed desktop outlines / TBT | 182 / 3 | 222 / 1 |
| Embed mobile outlines / TBT | 611 / 192 | 578 / 187 |

On dex319 Fast-3G, `dex.json` started 16 ms before outline pixels. On dex320 it started 52 ms after. The other deferred boot files moved with it, which is why pre-outline bytes fell from 1,042,515 to 274,590.

## Early typing

Typing `starbucks`, `wawa`, and `california` into `#q` right after FCP, before outlines, kept every character. Matching rows rendered after the index hydrated, with 0 console, page, and HTTP errors.

On dex320, the `dex.json` request started at 1,989 ms on Fast-3G mobile and 148 ms on desktop, while typing finished at 2,064 ms and 195 ms. Both requests started before outline paint.

## Staged boot bytes

`node app/tools/minify_boot.mjs --stage`. Derived minified bundles and `.br` files stay out of git. The 8-file boot set is `index.html`, minified `app.css`, minified `app.js`, minified `wadm.js`, manifest, dex-head, topics, and the geo boot index. Compressed sizes use `gzip -9 -n` and `brotli -q 11`.

| File | dex319 raw | dex319 gz-9 | dex319 br-11 | dex320 raw | dex320 gz-9 | dex320 br-11 |
|---|---:|---:|---:|---:|---:|---:|
| index.html | 7041 | 2561 | 2117 | 7041 | 2563 | 2116 |
| app.css | 72239 | 12353 | 11038 | 72239 | 12353 | 11038 |
| app.js | 395548 | 134240 | 107202 | 395604 | 134247 | 107278 |
| wadm.js | 5748 | 2765 | 2479 | 5748 | 2765 | 2479 |
| manifest | 70095 | 20674 | 14767 | 70095 | 20674 | 14767 |
| dex-head | 28509 | 2804 | 2111 | 28509 | 2804 | 2111 |
| topics | 5788 | 1186 | 958 | 5788 | 1186 | 958 |
| geo-index | 4871 | 2070 | 1613 | 4871 | 2070 | 1613 |
| Total | 589839 | 178653 | 142285 | 589895 | 178662 | 142360 |

The 8-file total grows by 56 raw bytes, 9 gzip bytes, and 75 brotli bytes. Staged `app.js` grows by 56 raw bytes, 7 gzip bytes, and 76 brotli bytes.
