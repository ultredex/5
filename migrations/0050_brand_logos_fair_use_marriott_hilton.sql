-- 0050_brand_logos_fair_use_marriott_hilton.sql
-- Logos for 11 Marriott and Hilton brands that have no logo image in production: City Express, Gaylord Hotels,
-- Marriott Vacation Club International, The Luxury Collection, Tribute Portfolio, Graduate by Hilton, LXR Hotels & Resorts,
-- Motto by Hilton, Signia by Hilton, Tempo by Hilton and Waldorf Astoria Hotels and Resorts. Batch 7 of the brand-logo pass,
-- under the 2026-12-02 policy: Ultredex treats a brand's current logo, shown to identify that brand, as fair use.
-- George, 2026-12-24: no logos should be missing for companies this common.
--
-- Not in this migration (they already have a public Commons logo in production; see the report):
--   Marriott Hotels & Resorts (11), Element Hotels (17), Fairfield by Marriott (18), Four Points by Sheraton (19),
--   Le Meridien (22), Residence Inn by Marriott (28), W Hotels (35) and the parent company "Marriott" (195321).
--   Their logo rows exist and pass the exporter join on main; the live udx046 snapshot (built 2026-11-10) does not show
--   the seven brands. Nothing is overwritten here.
--
-- DEPENDS ON (as 0029 and 0030):
--   (a) migrations/0028_fair_use_logo_public.sql: checked below (image_check1 definition, dex_api.v1_image exclusion,
--       rolled-back trial insert). Production does not have 0028 yet, so this migration refuses there until 0028 is applied.
--   (b) the logo files under app/public/img/logos/ in this patch, deployed before this migration, or the new thumbs 404.
--   (c) the exporter change that lets fair-use rows through (open draft PR #175). Without it the new thumbs stay empty
--       in the snapshot.
--   Graduate by Hilton and Waldorf Astoria are also targets of 0025 (Commons files, not applied on production). Both
--   migrations only touch brands with no thumb and no logo image, so whichever runs second leaves them alone.
--
-- Format as 0029/0030: one dex.image row per logo, url = absolute live-origin URL of the repo asset, file NULL, sha256 of
-- the stored file (sha8 in the name), license_id fair-use, is_trademark true, public true, retrieved_at 2026-12-24; then
-- dex.org.thumb_image_id. Ledger dex.change: one insert per image, one update per thumb; source
-- official-brand-logos-fair-use-2026-12 (shared with 0029/0030, ON CONFLICT DO NOTHING). source_url = the official file.
--
-- Sourcing (retrieved 2026-12-24): hilton.com brand asset SVGs (GU, OL, UA, SA, PO, WA), gaylordhotels.com SVG, the Tribute
-- Portfolio site header SVG, the Marriott Vacation Club site PNG (margin cropped, 240 px WebP), and for City Express and
-- The Luxury Collection the glyph outlines of Marriott's own brand-logo icon font (marriott.com draws brand logos from it).
-- Nothing redrawn, traced or generated. Nobody was contacted.
--
-- Matching: entity_id + wikidata_q + kind brand. Only orgs with no thumb and no logo image. Re-run is a no-op.

\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes) VALUES
 ('official-brand-logos-fair-use-2026-12',
  'Current official brand logos used under fair use to identify the brand (the brand''s own file, or the English Wikipedia or Commons file page that cites it)',
  'Brand owners', NULL, '2026-12-02', 'fair-use',
  'Brand page or file page in dex.image.source_url and dex.change.citation_url; files in app/public/img/logos; full table in data/brand-logos/README.md')
ON CONFLICT (source_id) DO NOTHING;

CREATE TEMP TABLE bl (entity_id text, qid int, brand text, url text, sha256 text, license_id text, license_raw text,
  attribution text, source_url text, is_trademark boolean, nid int, image_id int) ON COMMIT DROP;
INSERT INTO bl (entity_id, qid, brand, url, sha256, license_id, license_raw, attribution, source_url, is_trademark) VALUES
  ('wikidata:Q109329542', 109329542, 'City Express', 'https://ultredex.ultredex.workers.dev/img/logos/city-express-logo.22560c6d.svg', '22560c6d9485976907debffd76f2fddef17523d5cf08e8844b979ce4161911e7', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); glyph City_Express_New of the Marriott brand-logo icon font served by marriott.com, converted to SVG (outline unchanged, viewBox fitted); same mark as the City Express tile on marriott.com/brands.mi', '© Marriott International, Inc.; trademark of Marriott International, Inc.', 'https://cache.marriott.com/aka-fonts/mi-brand-logo-icons/mi-brand-logo-icons.svg', true),
  ('wikidata:Q3099664', 3099664, 'Gaylord Hotels', 'https://ultredex.ultredex.workers.dev/img/logos/gaylord-hotels-logo.11f7156a.svg', '11f7156a315db902ee1c6154c54f25c6a0b396e9b3d02724cf8882cf6d7b33a9', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); SVG from the official Gaylord Hotels site, stored unchanged', '© Marriott International, Inc.; trademark of Marriott International, Inc.', 'https://www.gaylordhotels.com/resourcefiles/svg-icons/gaylord-hotel-logo.svg', true),
  ('wikidata:Q6772996', 6772996, 'Marriott Vacation Club International', 'https://ultredex.ultredex.workers.dev/img/logos/marriott-vacation-club-logo.1bf15fb2.webp', '1bf15fb21b82301ddcdac2a21b8bfa7fb2e3bc0142f1e68355ce8778391c89e7', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); PNG from the official Marriott Vacation Club site, transparent margin cropped, scaled to 240 px wide, stored as WebP', '© Marriott Vacations Worldwide Corporation; trademark of Marriott Vacations Worldwide Corporation', 'https://www.marriottvacationclubs.com/content/dam/tmvcs/Images/Logos/MVC_logo_black_16_9.png', true),
  ('wikidata:Q2412604', 2412604, 'The Luxury Collection', 'https://ultredex.ultredex.workers.dev/img/logos/luxury-collection-logo.ea987b03.svg', 'ea987b03baf0b2d0c51d596b9e7b49a34829e44b32efd03fa78dcee74b008cbe', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); glyph TLC_black of the Marriott brand-logo icon font served by marriott.com (the logo the-luxury-collection.marriott.com draws as brand-logo-LC), converted to SVG (outline unchanged, viewBox fitted)', '© Marriott International, Inc.; trademark of Marriott International, Inc.', 'https://cache.marriott.com/aka-fonts/mi-brand-logo-icons/mi-brand-logo-icons.svg', true),
  ('wikidata:Q92021343', 92021343, 'Tribute Portfolio', 'https://ultredex.ultredex.workers.dev/img/logos/tribute-portfolio-logo.bf2282f3.svg', 'bf2282f3ee3d2807a39e3af775813fcabefc44f0e791ed679b333f51dcfe3e61', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); SVG header logo (alt "Tribute brand logo black") from the official Tribute Portfolio site, stored unchanged', '© Marriott International, Inc.; trademark of Marriott International, Inc.', 'https://tribute-portfolio.marriott.com/wp-content/themes/tribute/assets/img/tribute-black.svg', true),
  ('wikidata:Q85846030', 85846030, 'Graduate by Hilton', 'https://ultredex.ultredex.workers.dev/img/logos/graduate-by-hilton-logo.7f6d23bc.svg', '7f6d23bc1d3cd9d604647039eb49a3fa49d3651294895428197893e3395a0805', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); official SVG from hilton.com brand assets, stored unchanged', '© Hilton Worldwide Holdings Inc.; trademark of Hilton Worldwide Holdings Inc.', 'https://www.hilton.com/modules/assets/svgs/logos/GU.svg', true),
  ('wikidata:Q64605184', 64605184, 'LXR Hotels & Resorts', 'https://ultredex.ultredex.workers.dev/img/logos/lxr-hotels-logo.5122fcc3.svg', '5122fcc3924fbf4ccdd6a79bc9c71f5ddf90c29994c635f2c0f0689c682f4faa', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); official SVG from hilton.com brand assets, stored unchanged', '© Hilton Worldwide Holdings Inc.; trademark of Hilton Worldwide Holdings Inc.', 'https://www.hilton.com/modules/assets/svgs/logos/OL.svg', true),
  ('wikidata:Q112144350', 112144350, 'Motto by Hilton', 'https://ultredex.ultredex.workers.dev/img/logos/motto-by-hilton-logo.4919be50.svg', '4919be508aa490e2ba3c61a5a40b653e743902609b8776580c159f6497903758', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); official SVG from hilton.com brand assets, stored unchanged', '© Hilton Worldwide Holdings Inc.; trademark of Hilton Worldwide Holdings Inc.', 'https://www.hilton.com/modules/assets/svgs/logos/UA.svg', true),
  ('wikidata:Q112144335', 112144335, 'Signia by Hilton', 'https://ultredex.ultredex.workers.dev/img/logos/signia-by-hilton-logo.eb0615fe.svg', 'eb0615fed718b64fdbfc8dfd1be1e47aa26122f3685dac3b30fd5d17b1911678', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); official SVG from hilton.com brand assets, stored unchanged', '© Hilton Worldwide Holdings Inc.; trademark of Hilton Worldwide Holdings Inc.', 'https://www.hilton.com/modules/assets/svgs/logos/SA.svg', true),
  ('wikidata:Q112144357', 112144357, 'Tempo by Hilton', 'https://ultredex.ultredex.workers.dev/img/logos/tempo-by-hilton-logo.912f0208.svg', '912f0208dd19235c22e88a3326892503d3561f6a08cb7987bf4da3866afdf59c', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); official SVG from hilton.com brand assets, stored unchanged', '© Hilton Worldwide Holdings Inc.; trademark of Hilton Worldwide Holdings Inc.', 'https://www.hilton.com/modules/assets/svgs/logos/PO.svg', true),
  ('wikidata:Q3239392', 3239392, 'Waldorf Astoria Hotels and Resorts', 'https://ultredex.ultredex.workers.dev/img/logos/waldorf-astoria-logo.605c51ac.svg', '605c51acdefc4b8f6fdddc342c0fca6a4add663592be9bea6cada1a4a263dd49', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); official SVG from hilton.com brand assets, stored unchanged', '© Hilton Worldwide Holdings Inc.; trademark of Hilton Worldwide Holdings Inc.', 'https://www.hilton.com/modules/assets/svgs/logos/WA.svg', true);

UPDATE bl SET nid = o.nid
  FROM dex.org_x o WHERE o.entity_id = bl.entity_id AND o.wikidata_q = bl.qid AND o.kind = 'brand';

DO $$
DECLARE n_rows int; n_match int; n_bad int; v_nid int; v_def text; v_con text;
  -- 0028's new image_check1 definition, verbatim (pg_get_constraintdef form)
  v_new_def constant text := $new$CHECK (((public = false) OR (license_id IS DISTINCT FROM 'fair-use'::text) OR (is_trademark AND (role = 'logo'::dex.image_role) AND COALESCE(starts_with(url, 'https://'::text), false))))$new$;
BEGIN
  SELECT count(*), count(nid), count(*) FILTER (WHERE license_id <> 'fair-use' OR license_id NOT IN (SELECT license_id FROM dex.license)
           OR url !~ '^https://ultredex\.ultredex\.workers\.dev/img/logos/[a-z0-9-]+\.[0-9a-f]{8}\.(svg|webp)$'
           OR sha256 !~ '^[0-9a-f]{64}$' OR substring(url from '\.([0-9a-f]{8})\.[a-z]+$') IS DISTINCT FROM left(sha256, 8)
           OR source_url !~ '^https://(www\.hilton\.com/modules/assets/svgs/logos/[A-Z]{2}\.svg|www\.gaylordhotels\.com/resourcefiles/svg-icons/gaylord-hotel-logo\.svg|www\.marriottvacationclubs\.com/content/dam/tmvcs/Images/Logos/MVC_logo_black_16_9\.png|tribute-portfolio\.marriott\.com/wp-content/themes/tribute/assets/img/tribute-black\.svg|cache\.marriott\.com/aka-fonts/mi-brand-logo-icons/mi-brand-logo-icons\.svg)$' OR attribution NOT LIKE '© %; trademark of %' OR NOT is_trademark)
    INTO n_rows, n_match, n_bad FROM bl;
  IF n_rows <> 11 OR n_bad <> 0 THEN
    RAISE EXCEPTION '0050: expected 11 clean rows, found % (% bad)', n_rows, n_bad;
  END IF;
  IF n_match < 9 THEN
    RAISE EXCEPTION '0050: only % of 11 brands matched by entity_id + wikidata_q + kind brand; wrong database?', n_match;
  END IF;

  -- dependency (a): migrations/0028_fair_use_logo_public.sql must be applied. Same constraint name, same predicate.
  SELECT pg_get_constraintdef(c.oid) INTO v_def
    FROM pg_constraint c WHERE c.conname = 'image_check1' AND c.conrelid = 'dex.image'::regclass AND c.contype = 'c';
  IF v_def IS DISTINCT FROM v_new_def THEN
    RAISE EXCEPTION '0050: migrations/0028_fair_use_logo_public.sql is not applied: dex.image image_check1 is %', coalesce(v_def, '<missing>');
  END IF;
  IF pg_get_viewdef('dex_api.v1_image'::regclass) NOT LIKE '%''fair-use''%' THEN
    RAISE EXCEPTION '0050: migrations/0028_fair_use_logo_public.sql is not applied: dex_api.v1_image does not exclude fair-use';
  END IF;
  -- and behaviour: a public fair-use trademark logo with an https url is not rejected by image_check1. Trial insert, rolled back.
  SELECT nid INTO v_nid FROM bl WHERE nid IS NOT NULL ORDER BY nid LIMIT 1;
  BEGIN
    INSERT INTO dex.image (nid, role, url, license_id, public, is_trademark)
    VALUES (v_nid, 'logo'::dex.image_role, 'https://ultredex.ultredex.workers.dev/img/logos/probe', 'fair-use', true, true);
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = '0050-probe-ok';
  EXCEPTION
    WHEN check_violation THEN
      GET STACKED DIAGNOSTICS v_con = CONSTRAINT_NAME;
      IF v_con = 'image_check1' THEN
        RAISE EXCEPTION '0050: image_check1 still refuses a public fair-use trademark logo; apply migrations/0028_fair_use_logo_public.sql first';
      END IF;
      RAISE;
    WHEN raise_exception THEN
      IF SQLERRM <> '0050-probe-ok' THEN RAISE; END IF;
  END;
END $$;

-- brands to change: matched, no thumb, no logo image yet
DELETE FROM bl WHERE nid IS NULL
   OR EXISTS (SELECT 1 FROM dex.org o WHERE o.nid = bl.nid AND o.thumb_image_id IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dex.image i WHERE i.nid = bl.nid AND i.role = 'logo');

DO $$
DECLARE n_org int; n_img int; n_thumb int; n_chg int; n_chg2 int; v_src text := 'official-brand-logos-fair-use-2026-12';
BEGIN
  SELECT count(*) INTO n_org FROM bl;
  IF n_org = 0 THEN
    RAISE NOTICE '0050: 0 brands left without a logo; no-op';
    RETURN;
  END IF;

  WITH ins AS (
    INSERT INTO dex.image (nid, role, url, file, license_id, license_raw, attribution, source_url, sha256, public, is_trademark, retrieved_at)
    SELECT nid, 'logo'::dex.image_role, url, NULL, license_id, license_raw, attribution, source_url, sha256, true, is_trademark, DATE '2026-12-24'
      FROM bl ORDER BY nid
    RETURNING image_id, nid)
  UPDATE bl SET image_id = ins.image_id FROM ins WHERE ins.nid = bl.nid;
  GET DIAGNOSTICS n_img = ROW_COUNT;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'image', bl.image_id::text, 'insert', NULL,
         jsonb_build_object('entity_id', bl.entity_id, 'role', 'logo', 'url', bl.url, 'sha256', bl.sha256, 'license_id', bl.license_id,
                            'license_raw', bl.license_raw, 'attribution', bl.attribution, 'source_url', bl.source_url,
                            'is_trademark', bl.is_trademark),
         v_src, bl.source_url, 'Brand logo batch 7 (' || bl.brand || '): current official mark, fair use for identification, retrieved 2026-12-24'
    FROM bl ORDER BY bl.nid;
  GET DIAGNOSTICS n_chg = ROW_COUNT;

  WITH upd AS (
    UPDATE dex.org o SET thumb_image_id = bl.image_id FROM bl
     WHERE o.nid = bl.nid AND o.thumb_image_id IS NULL
    RETURNING o.nid, o.entity_id, o.thumb_image_id)
  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', u.entity_id, 'update', jsonb_build_object('thumb_image_id', NULL),
         jsonb_build_object('thumb_image_id', u.thumb_image_id, 'url', bl.url),
         v_src, bl.source_url, 'Brand logo batch 7 (' || bl.brand || '): thumb set to the new logo image'
    FROM upd u JOIN bl USING (nid) ORDER BY u.nid;
  GET DIAGNOSTICS n_chg2 = ROW_COUNT;
  SELECT count(*) INTO n_thumb FROM dex.org o JOIN bl USING (nid) WHERE o.thumb_image_id = bl.image_id;

  IF n_thumb <> n_org OR n_img <> n_org OR n_chg <> n_org OR n_chg2 <> n_org OR EXISTS (SELECT 1 FROM bl WHERE image_id IS NULL) THEN
    RAISE EXCEPTION '0050: % brands, % thumbs set, % images, % image ledger rows, % thumb ledger rows', n_org, n_thumb, n_img, n_chg, n_chg2;
  END IF;
  -- every new thumb must pass the exporter's filter (the line-717 condition with fair-use allowed for own-origin trademark logos)
  IF EXISTS (SELECT 1 FROM bl JOIN dex.org o USING (nid) LEFT JOIN dex.image_x i ON i.image_id = o.thumb_image_id
              WHERE i.image_id IS NULL OR NOT i.public OR i.license_id IS NULL OR i.url_full !~ '^https://'
                 OR (i.license_id = 'fair-use' AND NOT (i.is_trademark AND i.role = 'logo'
                                                      AND i.url ~ '^https://ultredex\.ultredex\.workers\.dev/img/logos/'))) THEN
    RAISE EXCEPTION '0050 after-check: a new thumb would not export';
  END IF;
  RAISE NOTICE '0050: % brands got a logo thumb, % images inserted, % change rows (batch brand-logos-batch7)', n_thumb, n_img, n_chg + n_chg2;
END $$;

COMMIT;
