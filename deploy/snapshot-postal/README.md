US ZIP search files for snap/udx047/postal.
Built from Census 2024 ZCTA internal points and GeoNames US postal place names.
Copy points/ and NOTICE into the deploy stage at snap/udx047/postal/.

ZIP outlines are the three PMTiles archives
`postal/tiles/us-zcta5-2024-{0-3,4-6,7-9}.pmtiles`. They are not committed.
Build them from Census TIGER/Line 2024 ZCTA5 with
`tools/postal/build_us_zcta_pmtiles.sh` and copy the archives into
`snap/<dv>/postal/tiles/` on the deploy stage. The Directory already looks
up `postal:us:<ZIP>` in those files and fits the outline. Without the
archives a ZIP search stays on the Census internal point.
