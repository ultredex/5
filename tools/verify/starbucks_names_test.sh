#!/bin/bash
# Local-only check for migrations/0032_starbucks_store_names.sql and app/tools/starbucks_lpa_names.py.
# Schema: tools/verify/local_schema.sql plus a minimal dex.org_location. Fixtures are synthetic (three of the ledger's
# location keys with their cut names, an edited one, an unrelated store). Never reads DATABASE_URL, never connects out.
# Override the client with PSQL="psql -h /tmp -p 5436 -U box -v ON_ERROR_STOP=1 -X".
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGOPTIONS DATABASE_URL NEON_DATABASE_URL || true
cd "$(dirname "$0")/../.."
read -r -a PSQL <<< "${PSQL:-sudo -u postgres psql -h /var/run/postgresql -p 5432 -v ON_ERROR_STOP=1 -X}"
DB=starbucks_names_test
M=migrations/0032_starbucks_store_names.sql
L=fixes/starbucks-store-names-20261211.tsv
q() { "${PSQL[@]}" -d "$DB" -Atc "$1"; }
run() { LAST=$("${PSQL[@]}" -d "$DB" -f "$M" 2>&1) || { echo "$LAST"; return 1; }; }
# three ledger rows: key, old, new
mapfile -t KEYS < <(awk -F'\t' 'NR>1 && NR<=4 {print $1}' "$L")
mapfile -t OLDS < <(awk -F'\t' 'NR>1 && NR<=4 {print $6}' "$L")
mapfile -t NEWS < <(awk -F'\t' 'NR>1 && NR<=4 {print $7}' "$L")
sqlq() { printf "%s" "$1" | sed "s/'/''/g"; }
fresh() {
  "${PSQL[@]}" -d postgres -qc "DROP DATABASE IF EXISTS $DB;" -c "CREATE DATABASE $DB;"
  "${PSQL[@]}" -d "$DB" -q -f tools/verify/local_schema.sql
  "${PSQL[@]}" -d "$DB" -q -o /dev/null <<SQL
BEGIN;
INSERT INTO dex.source (source_id, title, retrieved_at) VALUES ('test-local', 'Synthetic test source', DATE '2026-12-11');
INSERT INTO dex.kind (kind, family, label) VALUES ('brand', 'company', 'Brand');
INSERT INTO dex.org (entity_id, name, country, wikidata_q, kid, src) VALUES ('wikidata:Q37158', 'Starbucks', 'us', 37158, 1, 1);
CREATE TABLE dex.org_location (loc_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, location_key text NOT NULL UNIQUE,
  nid integer NOT NULL REFERENCES dex.org (nid), role text NOT NULL, name text, address text, retracted boolean NOT NULL DEFAULT false);
INSERT INTO dex.org_location (location_key, nid, role, name, address) VALUES
  ('$(sqlq "${KEYS[0]}")', 1, 'establishment_at', '$(sqlq "${OLDS[0]}")', 'a'),
  ('$(sqlq "${KEYS[1]}")', 1, 'establishment_at', '$(sqlq "${OLDS[1]}")', 'b'),
  ('$(sqlq "${KEYS[2]}")', 1, 'establishment_at', 'Starbucks edited since the pack was cut', 'c'),
  ('starbucks:us-unrelated', 1, 'establishment_at', 'Starbucks Somewhere Else, Not In The Ledger', 'd');
COMMIT;
SQL
}
echo '-- ledger and migration agree (137 rows, same keys, names and urls)'
python3 - "$L" "$M" <<'PY'
import csv, re, sys
rows = list(csv.DictReader(open(sys.argv[1], encoding="utf-8", newline=""), delimiter="\t"))
sql = open(sys.argv[2], encoding="utf-8").read()
vals = re.findall(r"^  \('((?:[^']|'')*)', '((?:[^']|'')*)', '((?:[^']|'')*)', '((?:[^']|'')*)', '((?:[^']|'')*)'\)[,;]$", sql, re.M)
vals = [tuple(x.replace("''", "'") for x in v) for v in vals]
want = [(r["location_key"], r["store_id"], r["old_name"], r["new_name"], r["citation_url"]) for r in rows]
assert vals == want, (len(vals), len(want))
assert len(rows) == 137 and len({r["location_key"] for r in rows}) == 137
for r in rows:
    assert len(r["old_name"]) == 40 and r["new_name"].startswith("Starbucks ") and len(r["new_name"]) > 40 - 1
    assert r["citation_url"].startswith("https://www.starbucks.com/apiproxy/v1/locations?lat=") and r["retrieved_at"] == "2026-12-11"
print("ok", len(rows))
PY

echo '-- wrong database (no Starbucks org): refuses before writing'
fresh
q "DELETE FROM dex.org_location; DELETE FROM dex.org" >/dev/null
if out=$("${PSQL[@]}" -d "$DB" -f "$M" 2>&1); then echo "expected a refusal"; exit 1; fi
echo "$out" | grep -q '0032: no Starbucks org'
test "$(q "select (select count(*) from dex.source)=1 and (select count(*) from dex.change)=0")" = t

echo '-- not an Ultredex schema: refuses before writing'
fresh
q "ALTER TABLE dex.org_location RENAME TO org_location_x" >/dev/null
if out=$("${PSQL[@]}" -d "$DB" -f "$M" 2>&1); then echo "expected a refusal"; exit 1; fi
echo "$out" | grep -q '0032: not an Ultredex dex schema'
test "$(q "select (select count(*) from dex.source)=1 and (select count(*) from dex.change)=0")" = t

echo '-- apply: 137 ledger rows, rows renamed only where they still hold the cut name'
fresh
BEFORE=$(q "select count(*) from dex.org")"/"$(q "select count(*) from dex.org_location")
run
echo "$LAST" | grep -q '0032: 137 ledger rows, 137 new dex.change rows, 2 dex.org_location rows renamed'
test "$(q "select name from dex.org_location where location_key='${KEYS[0]//\'/\'\'}'")" = "${NEWS[0]}"
test "$(q "select name from dex.org_location where location_key='${KEYS[1]//\'/\'\'}'")" = "${NEWS[1]}"
test "$(q "select name from dex.org_location where location_key='${KEYS[2]//\'/\'\'}'")" = 'Starbucks edited since the pack was cut'
test "$(q "select name from dex.org_location where location_key='starbucks:us-unrelated'")" = 'Starbucks Somewhere Else, Not In The Ledger'
test "$(q "select count(*) from dex.change where source_id='starbucks-store-locator-2026-12-11' and table_name='org_location' and action='update'")" = 137
test "$(q "select count(*) from dex.change where citation_url like 'https://www.starbucks.com/apiproxy/v1/locations?lat=%' and before ? 'name' and after ? 'name' and after ? 'store_id'")" = 137
test "$(q "select retrieved_at::text||publisher||coalesce(license_id,'-') from dex.source where source_id='starbucks-store-locator-2026-12-11'")" = '2026-12-11Starbucks Corporation-'
test "$(q "select count(*) from dex.org")/$(q "select count(*) from dex.org_location")" = "$BEFORE"
test "$(q "select count(*) from dex.org_location where location_key not in ('starbucks:us-unrelated','${KEYS[0]//\'/\'\'}','${KEYS[1]//\'/\'\'}','${KEYS[2]//\'/\'\'}')")" = 0

echo '-- rerun: no new rows, nothing renamed'
SNAP=$(q "select md5(string_agg(location_key||name, '|' order by location_key)) from dex.org_location")
run
echo "$LAST" | grep -q '0032: 137 ledger rows, 0 new dex.change rows, 0 dex.org_location rows renamed'
test "$(q "select count(*) from dex.change")" = 137
test "$(q "select count(*) from dex.source where source_id='starbucks-store-locator-2026-12-11'")" = 1
test "$(q "select md5(string_agg(location_key||name, '|' order by location_key)) from dex.org_location")" = "$SNAP"

echo '-- the lpa tool: apply, rerun, refuse a pack of another build'
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
python3 - "$L" "$TMP" <<'PY'
import csv, json, os, sys
rows = list(csv.DictReader(open(sys.argv[1], encoding="utf-8", newline=""), delimiter="\t"))
by = {}
for r in rows:
    by.setdefault(r["state_fips"], []).append(r)
os.makedirs(sys.argv[2] + "/in")
for st, rs in by.items():
    n = max(int(r["pack_index"]) for r in rs) + 3
    name = [None] * n; addr = [None] * n
    for r in rs:
        name[int(r["pack_index"])] = r["old_name"]; addr[int(r["pack_index"])] = r["address"]
    name[0] = name[0] or "Starbucks Other One"; addr[0] = addr[0] or "1 Main St, X, YY"
    json.dump({"v": 1, "lp": "35e4df14", "st": st, "name": name, "address": addr}, open(f"{sys.argv[2]}/in/s{st}.json", "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False)
print(len(by), "states")
PY
OUT1=$(python3 app/tools/starbucks_lpa_names.py --in "$TMP/in" --ledger "$L" --out "$TMP/out1")
echo "$OUT1" | grep -q '^137 applied, 0 already fixed, 137 ledger rows -> '
D1=$(ls -d "$TMP"/out1/35e4df14.*)
OUT2=$(python3 app/tools/starbucks_lpa_names.py --in "$D1" --ledger "$L" --out "$TMP/out2")
echo "$OUT2" | grep -q '^0 applied, 137 already fixed, 137 ledger rows -> '
test "$(ls -d "$TMP"/out2/35e4df14.*)" = "${D1/out1/out2}"
python3 - "$L" "$D1" <<'PY'
import csv, json, sys
for r in csv.DictReader(open(sys.argv[1], encoding="utf-8", newline=""), delimiter="\t"):
    assert json.load(open(f"{sys.argv[2]}/s{r['state_fips']}.json", encoding="utf-8"))["name"][int(r["pack_index"])] == r["new_name"]
PY
python3 - "$TMP/in/s04.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1], encoding="utf-8")); i = next(i for i, n in enumerate(d["name"]) if n and len(n) == 40); d["name"][i] = "Starbucks changed in another build"
json.dump(d, open(sys.argv[1], "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False)
PY
if python3 app/tools/starbucks_lpa_names.py --in "$TMP/in" --ledger "$L" --out "$TMP/out3" 2>"$TMP/err"; then echo "expected a refusal"; exit 1; fi
grep -q "ledger expects" "$TMP/err"
test ! -e "$TMP/out3"
echo 'starbucks names: ok'
