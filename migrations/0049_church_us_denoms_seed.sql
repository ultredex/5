-- church_us_denoms_seed.sql
-- Seed validated official US denominational jurisdictions for ELCA (75 rows),
-- UMC (58 rows), and PC(USA) (181 rows) — 314 rows total — into dex as kind `church`
-- (family `institution`).
--
-- Input: staging table dex_stage.church_jurisdiction, loaded by:
--   python3 stage_churches_us_denoms.py jurisdictions_us_denoms_validated.csv.gz | psql "$DATABASE_URL" -v ON_ERROR_STOP=1
--
-- Design & guardrails:
-- - NEVER uses government kind `parish` (kid=13, UK civil parishes). All rows use kind `church`
--   with meta.church_level in ('denomination','national_body','region','province','diocese').
-- - Lean-DB rule: per-row meta does NOT duplicate source_url or license (stored once in
--   dex.source and per-change in dex.change.citation_url).
-- - Public IDs are forever; zero Wikipedia/third-party sources; zero country='zz' rows;
--   zero duplicates; zero broken parents; zero cycles.
-- - 100% dex.org_source, dex.org_relation (for non-root rows), and dex.change (0005 ledger).
-- - Idempotent: safe to re-run (skips existing entity_id rows; 0 new rows on Run #2).
-- - TEST ON A NON-PROD NEON BRANCH ONLY. Never apply to production br-sparkling-river-b445pvqb
--   outside the normal Fixer/Sizer PR gate.

DO $m$
DECLARE
  v_kid int2;
  v_sid_elca int2;
  v_sid_umc int2;
  v_sid_pcusa int2;
  v_sid int2;
  v_src_id text;
  n_before int;
  n_after int;
  n_stage int;
  lvl text;
  r record;
  v_nid int4;
  v_parent int4;
BEGIN
  IF to_regclass('dex_stage.church_jurisdiction') IS NULL THEN
    RAISE EXCEPTION 'church_us_denoms_seed: dex_stage.church_jurisdiction is missing; run stage_churches_us_denoms.py first';
  END IF;

  INSERT INTO dex.kind (kind, family, label, id_prefix)
  SELECT 'church', 'institution', 'Church', 'church:'
   WHERE NOT EXISTS (SELECT 1 FROM dex.kind WHERE kind = 'church');
  SELECT kid INTO v_kid FROM dex.kind WHERE kind = 'church';

  INSERT INTO dex.topic (slug, parent_id, label, sort)
  SELECT 'institution/church', t.topic_id, 'Church', 60
    FROM dex.topic t
   WHERE t.slug = 'institution'
     AND NOT EXISTS (SELECT 1 FROM dex.topic x WHERE x.slug = 'institution/church');

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes)
  VALUES
    (
      'churches-elca-jurisdictions-2026-12-24',
      'ELCA Regions and Synods Directory (Bishops and Synods Map at a Glance, Sept 2026)',
      'Evangelical Lutheran Church in America (ELCA Synod Relations)',
      'https://cdn.elca.org/cdn/wp-content/uploads/Bishops_and_Synods_Map_a_Glance_Sept2026.pdf',
      DATE '2026-12-24',
      'attribution',
      'Validated 75 ELCA jurisdictions (1 churchwide denomination, 9 regions, 65 synods). Official ELCA PDF dated 2026-08-21, verified HTTP 200 on 2026-12-24.'
    ),
    (
      'churches-umc-jurisdictions-2026-12-24',
      'The United Methodist Church U.S. Regional Conference, Jurisdictions, and Annual Conferences Directory',
      'United Methodist Communications (UMC.org)',
      'https://www.umc.org/content/annual-conferences-directory-us',
      DATE '2026-12-24',
      'attribution',
      'Validated 58 UMC US jurisdictions (1 denomination, 1 US Regional Conference, 5 US jurisdictions, 51 US annual conferences including 2024 Horizon Texas Conference merger). Retrieved 2026-12-24.'
    ),
    (
      'churches-pcusa-jurisdictions-2026-12-24',
      'Presbyterian Church (U.S.A.) Synods and Presbyteries Directory (Church Trends Research Services)',
      'Presbyterian Church (U.S.A.) Research Services',
      'https://church-trends.pcusa.org/presbytery/search/',
      DATE '2026-12-24',
      'attribution',
      'Validated 181 PC(USA) jurisdictions (1 denomination, 16 synods, 164 active 2025 presbyteries; excludes 15 no-data inactive and 4 2025-merged predecessor presbyteries). Verified HTTP 200 on 2026-12-24.'
    )
  ON CONFLICT (source_id) DO NOTHING;

  SELECT sid INTO v_sid_elca  FROM dex.source WHERE source_id = 'churches-elca-jurisdictions-2026-12-24';
  SELECT sid INTO v_sid_umc   FROM dex.source WHERE source_id = 'churches-umc-jurisdictions-2026-12-24';
  SELECT sid INTO v_sid_pcusa FROM dex.source WHERE source_id = 'churches-pcusa-jurisdictions-2026-12-24';

  SELECT count(*) INTO n_before FROM dex.org WHERE kid = v_kid;
  SELECT count(*) INTO n_stage
    FROM dex_stage.church_jurisdiction s
   WHERE s.denomination IN ('elca', 'umc', 'pcusa')
     AND NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.church_id);

  FOREACH lvl IN ARRAY ARRAY['denomination','national_body','region','province','diocese'] LOOP
    FOR r IN
      SELECT s.*
        FROM dex_stage.church_jurisdiction s
       WHERE s.denomination IN ('elca', 'umc', 'pcusa')
         AND s.level = lvl
         AND NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.church_id)
       ORDER BY s.church_id
    LOOP
      IF r.denomination = 'elca' THEN
        v_sid := v_sid_elca;
        v_src_id := 'churches-elca-jurisdictions-2026-12-24';
      ELSIF r.denomination = 'umc' THEN
        v_sid := v_sid_umc;
        v_src_id := 'churches-umc-jurisdictions-2026-12-24';
      ELSE
        v_sid := v_sid_pcusa;
        v_src_id := 'churches-pcusa-jurisdictions-2026-12-24';
      END IF;

      v_parent := NULL;
      IF r.parent_id IS NOT NULL AND r.parent_id <> '' THEN
        SELECT nid INTO v_parent FROM dex.org WHERE entity_id = r.parent_id;
        IF v_parent IS NULL THEN
          RAISE EXCEPTION 'church_us_denoms_seed: missing parent_id % for %', r.parent_id, r.church_id;
        END IF;
      END IF;

      INSERT INTO dex.org (
        entity_id, kid, name, country, admin1, parent_nid, website,
        valid_from, valid_to, src, meta
      )
      VALUES (
        r.church_id,
        v_kid,
        r.name,
        lower(r.country),
        CASE WHEN coalesce(r.admin1, '') <> '' AND coalesce(r.country, '') <> ''
             THEN lower(r.country) || '-' || lower(r.admin1) END,
        v_parent,
        nullif(r.website, ''),
        r.valid_from,
        r.valid_to,
        v_sid,
        jsonb_strip_nulls(jsonb_build_object(
          'denomination', r.denomination,
          'jurisdiction_kind', coalesce(nullif(r.jurisdiction_kind, ''), r.level),
          'rite', nullif(r.rite, ''),
          'church_level', r.level,
          'office_address', nullif(r.address, ''),
          'as_of', to_char(r.as_of_date, 'YYYY-MM-DD'),
          'notes', nullif(r.notes, '')
        ))
      )
      RETURNING nid INTO v_nid;

      INSERT INTO dex.org_source (nid, sid, ord)
      VALUES (v_nid, v_sid, 1)
      ON CONFLICT DO NOTHING;

      IF v_parent IS NOT NULL THEN
        INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
        VALUES (v_nid, v_parent, 'parent', 'sourced', v_sid)
        ON CONFLICT DO NOTHING;
      END IF;

      IF r.lat IS NOT NULL AND r.lon IS NOT NULL THEN
        INSERT INTO dex.org_location (
          location_key, nid, role, address, lon, lat, country, retrieved_at, src
        )
        VALUES (
          r.church_id || ':office',
          v_nid,
          'hq_in',
          nullif(r.address, ''),
          round(r.lon * 100000)::int4,
          round(r.lat * 100000)::int4,
          lower(r.country),
          r.as_of_date,
          v_sid
        )
        ON CONFLICT (location_key) DO NOTHING;

        UPDATE dex.org
           SET n_points = 1,
               map_bbox_xmin = round(r.lon * 100000)::int4,
               map_bbox_ymin = round(r.lat * 100000)::int4,
               map_bbox_xmax = round(r.lon * 100000)::int4,
               map_bbox_ymax = round(r.lat * 100000)::int4
         WHERE nid = v_nid;
      END IF;

      INSERT INTO dex.change (
        table_name, record_id, action, before, after, source_id, citation_url, note
      )
      VALUES (
        'org',
        r.church_id,
        'insert',
        NULL,
        jsonb_build_object(
          'name', r.name,
          'kind', 'church',
          'denomination', r.denomination,
          'level', r.level,
          'parent', nullif(r.parent_id, ''),
          'as_of', to_char(r.as_of_date, 'YYYY-MM-DD')
        ),
        v_src_id,
        r.source_url,
        'church_us_denoms_seed: add validated US denominational jurisdiction'
      );
    END LOOP;
  END LOOP;

  SELECT count(*) INTO n_after FROM dex.org WHERE kid = v_kid;
  IF n_after - n_before <> n_stage THEN
    RAISE EXCEPTION 'church_us_denoms_seed after-check: inserted % rows, expected %', n_after - n_before, n_stage;
  END IF;
  IF EXISTS (
    SELECT 1 FROM dex_stage.church_jurisdiction s
    JOIN dex.org o ON o.entity_id = s.church_id
    WHERE s.denomination IN ('elca', 'umc', 'pcusa')
      AND coalesce(s.parent_id, '') <> '' AND o.parent_nid IS NULL
  ) THEN
    RAISE EXCEPTION 'church_us_denoms_seed after-check: a jurisdiction is missing its parent_nid';
  END IF;
  IF EXISTS (
    SELECT 1 FROM dex.org WHERE kid = v_kid AND (country IS NULL OR country = '' OR country = 'zz')
  ) THEN
    RAISE EXCEPTION 'church_us_denoms_seed after-check: found church row with blank/zz country';
  END IF;

  RAISE NOTICE 'church_us_denoms_seed: church orgs % -> % (inserted %)', n_before, n_after, n_after - n_before;
END
$m$;
