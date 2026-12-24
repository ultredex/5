# Directory sort cache (dex318)

Branch `perf/sort-cache-dex318`, rebased onto `origin/main` `84ac71af` (dex317). Build label `dex318`.

Empty directory search sorted every row with `Ic`, and each `Be` comparison called `Oc()`, which built a new `Date` and ISO string. `Oc()` now keeps the UTC date until the UTC day changes. `Be()` keeps each row's dissolved flag until `valid-to`, the directory generation, or that date changes. An unchanged empty search reuses the previous sorted list and returns a copy.

Playwright Chromium on port 8868. Desktop is 1280×800 at 1× CPU. Mobile is 390×844 at 4× CPU. Times are milliseconds. RAF2 is the clear click or key to the second animation frame. Long task (LT) is the longest `PerformanceObserver` long task in that window.

## Before and after

dex316 numbers are the earlier local run on `c448684a`. dex317 is `84ac71af`, measured on this port after the rebase. dex318 is this commit.

| | dex316 | dex317 | dex318 |
|---|---:|---:|---:|
| Mobile boot TBT | 230 | 313 | 193 |
| Mobile boot max LT | 245 | 280 | 199 |
| Mobile clear RAF2 | 226 | 209 | 130 |
| Mobile clear LT | 142 | 142 | 72 |
| Mobile embed boot TBT | 225 | 240 | 181 |
| Mobile embed boot max LT | 245 | 254 | 199 |
| Mobile embed first input RAF2 | 159 | 171 | 141 |
| Mobile embed first input LT | 104 | 119 | 125 |
| Desktop boot TBT | 12 | 15 | 1 |
| Desktop boot max LT | 62 | 65 | 51 |
| Desktop clear RAF2 | 51 | 57 | 27 |
| Desktop embed first input RAF2 | 29 | 31 | 28 |

## Mobile typing medians

Five runs of `s` → `st` → `sta` → `star` → `starb`, RAF2 milliseconds.

| Key | dex317 | dex318 |
|---|---:|---:|
| s | 163 | 175 |
| st | 99 | 102 |
| sta | 190 | 168 |
| star | 80 | 76 |
| starb | 82 | 95 |

## Parity

Against dex317 on port 8868, list order matched item for item for boot, empty search, `s` through `starb`, backspace, clear, and `/?embed=1` boot, search, and clear. Dissolved rows matched: Buckinghamshire County Dissolved 2020, Cumbria County Dissolved 2023, and the Northamptonshire dissolved rows. The dex318 page rendered the `dex318` label, and the check recorded 0 console errors, 0 page errors, and 0 HTTP errors.

## Staged boot bytes

`node app/tools/minify_boot.mjs --stage` writes the minified boot files. Those files and the `.br` copies stay out of git. Sizes below are the 8-file boot set: `index.html`, minified `app.css`, minified `app.js`, minified `wadm.js`, manifest, dex-head, topics, and the geo boot index. Compressed sizes use `gzip -9 -n` and `brotli -q 11`.

| File | dex317 raw | dex317 gz-9 | dex317 br-11 | dex318 raw | dex318 gz-9 | dex318 br-11 |
|---|---:|---:|---:|---:|---:|---:|
| index.html | 7041 | 2560 | 2116 | 7041 | 2563 | 2114 |
| app.css | 72239 | 12353 | 11038 | 72239 | 12353 | 11038 |
| app.js | 395107 | 133932 | 106954 | 395467 | 134210 | 107254 |
| wadm.js | 5748 | 2765 | 2479 | 5748 | 2765 | 2479 |
| manifest | 70095 | 20674 | 14767 | 70095 | 20674 | 14767 |
| dex-head | 28509 | 2804 | 2111 | 28509 | 2804 | 2111 |
| topics | 5788 | 1186 | 958 | 5788 | 1186 | 958 |
| geo-index | 4871 | 2070 | 1613 | 4871 | 2070 | 1613 |
| Total | 589398 | 178344 | 142036 | 589758 | 178625 | 142334 |

The 8-file total grows by 360 raw bytes, 281 gzip bytes, and 298 brotli bytes. Staged `app.js` grows by 360 raw bytes, 278 gzip bytes, and 300 brotli bytes.
