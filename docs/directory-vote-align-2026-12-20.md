# Directory controls aligned to the Vote tab (dex325)

2026-12-20. CSS only, in `app/public/app.css`, scoped to `html.udx-embed`.

The branch includes main `d2f9bd40` (#382). The embed rule from that merge is unchanged:

```css
html.udx-embed #barBottom,
html.udx-embed body.d096 #barBottom { bottom: 0; }
```

The v4 Vote tab is the reference. Embedded Directory used the d096 64px bar and 12px gap, so the search row was 76px tall and the second row started at y=76. Vote uses a 49px search bar and a 50px geo bar starting at y=56. The Directory filter button sat at y=84; Vote's filter sits at y=57. Text started at x=54; Vote's "United States" label starts at x=52.

`--bar` stays 64px, so the bottom "United States" bar stays 76px tall. Its `bottom` stays the #382 value, `0`.

The status inset is not always the white header. With the old fixed white strip hidden, Chromium at 390×844 and `--sat: 47px` sampled:

| State | Color behind the status area | Header on screen |
| --- | --- | --- |
| Normal map | map, about (241, 239, 218) | white `#barSearch` |
| List (`listv`) | sheet gray (240, 240, 240) | white `#barSearch` |
| Search (`srchfs`) | body gray (221, 221, 221) | white `#barSearch` |
| Filter (`fltfs`) | sheet gray (240, 240, 240) | white `#barCat`, which the list-view rule had pushed to y=103 |
| Geography (`geofs`) | map, about (241, 239, 218) | white `#barSearch` |

The fixed `#fff` strip is removed. The header bar that is on screen starts at y=0 and pads by `--sat`, so the inset uses that bar's background. Filter view keeps `#barCat` at the top.

## Recheck after merging main

Measured on the local v4 shell, which frames this branch, in Chromium and WebKit.

At 390×844, safe-area 0:

| Control | Directory | Vote |
| --- | --- | --- |
| Search bar | y=0, h=49 | y=0, h=49 |
| Second row | y=56, h=50 | y=56, h=50 |
| Filter button | 48×48 at (334, 57) | 48×48 at (334, 57) |
| Second-row text | x=52 | x=52 |
| United States bar | y=720, h=76, bottom edge on the iframe floor | — |
| Visible search button (shell) | 52×52 at (330, 6) | 48×48 at (334, 0) |

At 390×844 with a simulated 47px top inset, Directory's search bar is y=0, h=96, matching Vote. The second row is y=103, the filter is at (334, 104), and the text starts at x=52 on both. The status-area sample is rgb(255, 255, 255) in normal, list, search, filter, and geography, in Chromium and WebKit, at 390×844 and 390×664. At 1440×900 the inset is 0 and the same sample is rgb(255, 255, 255).

The same row and filter match held at 390×664 and 1440×900.

With `--sab` set to 34px, `#barBottom` computed `bottom` stayed `0px`. On the standalone embed the bar's bottom edge was 844, the viewport floor. Inside the v4 iframe the bar's bottom edge matched the iframe floor (796). The gap was 0 in Chromium and 0.02px in WebKit.

## Still in the v4 shell

The visible Directory magnifier is the v4 shell button `#v4-unisearch-btn`. On the Directory tab the shell sets it to 52px at `top: sat+6` and `right: 8px` (390px: x=330). Vote uses 48px at `top: sat` (x=334). That button lives in `ge0r9b/v4` `v3/app/src/shell/nav.css`:

```css
html.v4-dex #v4-unisearch-btn {
  top: calc(var(--v4-sat, 0px) + 6px);
  width: 52px;
  height: 52px;
}
```

It should use the same box as Vote: `top: var(--v4-sat)`, `width/height: 48px`.

`#v4-dex-frame` clips the top-right corner down to `sat+76` so Directory's own magnifier stays hidden. After the Directory rows match Vote, that clip still covers the first row only if its height drops from 76px to about 50px. Those shell rules are outside this repo.

The safe-area inset is applied once. Directory bars use `top: var(--sat)` and the iframe starts at y=0. They do not add the inset a second time.
