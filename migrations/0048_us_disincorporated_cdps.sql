-- migrations/0048_us_disincorporated_cdps.sql
-- Dex: governments, 2026-12-19. One fix: close 6 former incorporated places that
-- disincorporated and are now Census Designated Places (CDPs), with the official
-- Census BAS legal effective date as valid_to.
--
--   muni:place:2981430  Zalma CDP, MO         Zalma village disincorporated       2016-09-12  BAS 2010-2019
--   muni:place:2920566  Dutchtown CDP, MO     Dutchtown village disincorporated  2018-03-15  BAS 2010-2019
--   muni:place:3010375  Browning CDP, MT      Browning town disincorporated      2018-04-16  BAS 2020-2029
--   muni:place:3968196  Rome CDP, OH          Rome (Stout) village disincorporated 2022-03-23 BAS 2020-2029
--   muni:place:3626880  Fort Johnson CDP, NY  Fort Johnson village disincorporated 2023-12-31 BAS 2020-2029
--   muni:place:1965550  Randalia CDP, IA      Randalia city disincorporated      2024-06-14  BAS 2020-2029
--
-- Sources (U.S. Census Bureau, Boundary and Annexation Survey):
--   BAS 2020-2029: https://www2.census.gov/geo/docs/partnerships/bas/2020-2029entitychanges.xlsx
--     already in dex.source as 'munis20261104-census-bas-entitychanges' (sid 543 on the copy branch); reused.
--   BAS 2010-2019: https://www2.census.gov/geo/docs/partnerships/bas/2010-2019entitychanges.xls
--     not yet in dex.source; added once as 'census-bas-entitychanges-2010-2019'.
--   Cross-check: Census boundary change notes
--     https://www2.census.gov/geo/docs/reference/bndrychange/national_gcn_2014_2020.txt (Zalma, Dutchtown, Browning)
--     https://www2.census.gov/geo/docs/reference/bndrychange/national_gcn_2022.txt (Rome)
--
-- Convention: follows the 17 US municipality rows already closed in dex.org
-- (for example Ranger CDP muni:place:1363560 valid_to 2023-05-03, Blackey CDP,
-- St. Charles CDP): valid_to = BAS effective date, the "CDP" name is kept, and
-- org.src is not changed. Nothing is deleted. No id changes, so no dex.redirect.
--
-- Writes:
--   dex.source       1 insert (BAS 2010-2019), only if missing
--   dex.org          6 updates (valid_to NULL -> official date)
--   dex.org_source   6 inserts (the BAS source that dates the closure, next free ord)
--   dex.change       ledger rows in the migrations/0005_change.sql shape
--
-- Guards (stop, change nothing): not exactly 6 target rows; any target with a
-- different name, kind, country, or valid_from; any target already closed with a
-- different date; the reused BAS 2020-2029 source missing or pointing elsewhere.
-- Idempotent: a second run finds all 6 closed with the official dates and writes nothing.
-- Apply on a local copy or the shared Neon copy branch only. Never production
-- br-sparkling-river-b445pvqb.

\set ON_ERROR_STOP 1
BEGIN;

DO $fix$
DECLARE
  bas_new  constant text := 'munis20261104-census-bas-entitychanges';
  bas_new_url constant text := 'https://www2.census.gov/geo/docs/partnerships/bas/2020-2029entitychanges.xlsx';
  bas_old  constant text := 'census-bas-entitychanges-2010-2019';
  bas_old_url constant text := 'https://www2.census.gov/geo/docs/partnerships/bas/2010-2019entitychanges.xls';
  n int;
  n_done int;
  n_upd int := 0;
  sid_new smallint;
  sid_old smallint;
  sid_use smallint;
  src_use text;
  next_ord smallint;
  r record;
BEGIN
  CREATE TEMP TABLE fix_targets (
    entity_id text PRIMARY KEY, name text NOT NULL, valid_to date NOT NULL,
    bas text NOT NULL, citation text NOT NULL, event text NOT NULL
  ) ON COMMIT DROP;
  INSERT INTO fix_targets VALUES
    ('muni:place:2981430', 'Zalma CDP',        '2016-09-12', 'old', bas_old_url, 'Zalma village (MO) disincorporated'),
    ('muni:place:2920566', 'Dutchtown CDP',    '2018-03-15', 'old', bas_old_url, 'Dutchtown village (MO) disincorporated'),
    ('muni:place:3010375', 'Browning CDP',     '2018-04-16', 'new', bas_new_url, 'Browning town (MT) disincorporated'),
    ('muni:place:3968196', 'Rome CDP',         '2022-03-23', 'new', bas_new_url, 'Rome (Stout) village (OH) disincorporated'),
    ('muni:place:3626880', 'Fort Johnson CDP', '2023-12-31', 'new', bas_new_url, 'Fort Johnson village (NY) disincorporated'),
    ('muni:place:1965550', 'Randalia CDP',     '2024-06-14', 'new', bas_new_url, 'Randalia city (IA) disincorporated');

  -- Guard 1: exactly the 6 target rows exist, as US municipalities with the expected names.
  SELECT count(*) INTO n
    FROM fix_targets t JOIN dex.org o ON o.entity_id = t.entity_id
    JOIN dex.kind k ON k.kid = o.kid
   WHERE k.kind = 'municipality' AND o.country = 'us' AND o.name = t.name;
  IF n <> 6 THEN
    RAISE EXCEPTION 'fix_us_disincorporated_cdps: expected 6 matching target rows, found %; stop', n;
  END IF;

  SELECT count(*) INTO n
    FROM fix_targets t JOIN dex.org o ON o.entity_id = t.entity_id
   WHERE o.valid_from IS NOT NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'fix_us_disincorporated_cdps: % target rows have valid_from set (unexpected); stop', n;
  END IF;

  -- Guard 2: no target closed with a different date.
  SELECT count(*) INTO n
    FROM fix_targets t JOIN dex.org o ON o.entity_id = t.entity_id
   WHERE o.valid_to IS NOT NULL AND o.valid_to <> t.valid_to;
  IF n > 0 THEN
    RAISE EXCEPTION 'fix_us_disincorporated_cdps: % target rows already closed with a different valid_to; stop', n;
  END IF;

  SELECT count(*) INTO n_done
    FROM fix_targets t JOIN dex.org o ON o.entity_id = t.entity_id
   WHERE o.valid_to = t.valid_to;
  IF n_done = 6 THEN
    RAISE NOTICE 'fix_us_disincorporated_cdps: all 6 already closed with the official dates; no-op';
    RETURN;
  END IF;

  -- Guard 3: the reused BAS 2020-2029 source is the expected one.
  SELECT sid INTO sid_new FROM dex.source WHERE source_id = bas_new;
  IF sid_new IS NULL THEN
    RAISE EXCEPTION 'fix_us_disincorporated_cdps: dex.source % missing; stop', bas_new;
  END IF;
  IF (SELECT url FROM dex.source WHERE sid = sid_new) IS DISTINCT FROM bas_new_url THEN
    RAISE EXCEPTION 'fix_us_disincorporated_cdps: dex.source % has an unexpected url; stop', bas_new;
  END IF;

  -- BAS 2010-2019 source: add once if missing.
  SELECT sid INTO sid_old FROM dex.source WHERE source_id = bas_old;
  IF sid_old IS NULL THEN
    INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes)
    VALUES (bas_old,
            'U.S. Census Bureau BAS New Incorporations, Mergers, Consolidations, and Disincorporations 2010-2019 (legal effective dates)',
            'U.S. Census Bureau', bas_old_url, DATE '2026-12-19', 'pd',
            'Used by migrations/0048_us_disincorporated_cdps.sql for Zalma village MO (2016-09-12) and Dutchtown village MO (2018-03-15).')
    RETURNING sid INTO sid_old;
    INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
    VALUES ('source', bas_old, 'insert', NULL,
            jsonb_build_object('source_id', bas_old, 'url', bas_old_url),
            bas_old, bas_old_url,
            'fix_us_disincorporated_cdps: add Census BAS 2010-2019 entity-changes source');
  ELSIF (SELECT url FROM dex.source WHERE sid = sid_old) IS DISTINCT FROM bas_old_url THEN
    RAISE EXCEPTION 'fix_us_disincorporated_cdps: dex.source % exists with an unexpected url; stop', bas_old;
  END IF;

  FOR r IN
    SELECT t.*, o.nid
      FROM fix_targets t JOIN dex.org o ON o.entity_id = t.entity_id
     WHERE o.valid_to IS NULL
     ORDER BY t.valid_to
  LOOP
    UPDATE dex.org SET valid_to = r.valid_to
     WHERE nid = r.nid AND valid_to IS NULL;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN
      RAISE EXCEPTION 'fix_us_disincorporated_cdps: % not updated; stop', r.entity_id;
    END IF;
    n_upd := n_upd + 1;

    IF r.bas = 'old' THEN sid_use := sid_old; src_use := bas_old;
    ELSE sid_use := sid_new; src_use := bas_new; END IF;

    INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
    VALUES ('org', r.entity_id, 'retire',
            jsonb_build_object('valid_to', NULL),
            jsonb_build_object('valid_to', r.valid_to),
            src_use, r.citation,
            'fix_us_disincorporated_cdps: ' || r.event || ', effective ' || r.valid_to || ' (Census BAS); row kept as ' || r.name);

    IF NOT EXISTS (SELECT 1 FROM dex.org_source WHERE nid = r.nid AND sid = sid_use) THEN
      SELECT coalesce(max(ord), 0) + 1 INTO next_ord FROM dex.org_source WHERE nid = r.nid;
      INSERT INTO dex.org_source (nid, sid, ord) VALUES (r.nid, sid_use, next_ord);
      INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
      VALUES ('org_source', r.entity_id, 'insert', NULL,
              jsonb_build_object('source_id', src_use, 'ord', next_ord),
              src_use, r.citation,
              'fix_us_disincorporated_cdps: cite the Census BAS source for the closure of ' || r.entity_id);
    END IF;
  END LOOP;

  IF n_upd + n_done <> 6 THEN
    RAISE EXCEPTION 'fix_us_disincorporated_cdps: closed % + already closed % <> 6; stop', n_upd, n_done;
  END IF;
  RAISE NOTICE 'fix_us_disincorporated_cdps: closed % rows (already closed %)', n_upd, n_done;
END
$fix$;

COMMIT;
