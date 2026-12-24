-- 0032_starbucks_store_names.sql
-- Full names for 137 Starbucks store names that the shipped store-name pack holds cut at 40 characters.
--
-- CAUSE (verified 2026-12-11): the cap is not in our code or in dex's column types. dex.org_location.name is text. The store
-- names come from Starbucks' own store locator (https://www.starbucks.com/apiproxy/v1/locations), read by All The Places
-- (spider starbucks_us, run 2026-10-10-13-32-41, CC0; the v3 load: data/companies build_locations.py, location_key
-- starbucks:us-<store id>). The locator's store.name is limited to 30 characters for most stores (1,859 of 16,708 US names are exactly
-- 30, none longer; Canada and the EU show the same wall), and Dex names a store "Starbucks " + that field, so the cut names are
-- exactly 10 + 30 = 40 characters. 1,862 of the 16,759 named Starbucks points in the shipped lpa pack are 40 characters long.
-- On 2026-12-11 the live locator returns a longer name for 137 of them (Starbucks has since lengthened or corrected the field);
-- for 1,716 it still returns the same 30 characters, 5 are no longer listed and 4 were renamed, so those stay as they are.
--
-- WHAT THIS DOES:
--   * source: 'starbucks-store-locator-2026-12-11' (Starbucks Corporation, the locator itself, retrieved 2026-12-11).
--   * ledger: one dex.change row per corrected store, table_name org_location, record_id = location_key, before/after = the
--     name, citation_url = the exact locator query that returned the store. Store points are not in Postgres
--     (migrations/0002_slim moved the establishment_at rows to the static pack), so on production this ledger is the DB's
--     record of the pack change; fixes/starbucks-store-names-20261211.tsv holds the same 137 rows and
--     app/tools/starbucks_lpa_names.py applies them to the pack (lpa/35e4df14.*/s<state>.json).
--   * rows: where a database does hold the store (the local master ultredex_main), dex.org_location.name is updated, only
--     where it still holds the old cut name.
--   Nothing is deleted, no id changes (location_key, nid, loc_id and every entity_id stay), nothing is written outside
--   dex.source, dex.change and (where present) dex.org_location.name. Re-run is a no-op.
--
-- NOT RESOLVED (left exactly as they are): 1,716 where the locator still returns the same 30 characters, 5 not listed by the
-- locator any more, 4 renamed upstream (not a longer form of the cut name). 13 of the 137 corrected names are 35
-- characters long, the next wall of the locator for some store kinds, so they may still be cut (e.g. "Starbucks University of
-- Tulsa McFarlin Librar"); they are the official string, longer than before, not a guess.
--
-- Local test: tools/verify/starbucks_names_test.sh.

\set ON_ERROR_STOP 1
BEGIN;

DO $$
BEGIN
  IF to_regclass('dex.source') IS NULL OR to_regclass('dex.change') IS NULL OR to_regclass('dex.org_location') IS NULL
     OR to_regclass('dex.org') IS NULL THEN
    RAISE EXCEPTION '0032: not an Ultredex dex schema';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM dex.org WHERE entity_id = 'wikidata:Q37158') THEN
    RAISE EXCEPTION '0032: no Starbucks org (wikidata:Q37158) in this database';
  END IF;
END $$;

INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes) VALUES
 ('starbucks-store-locator-2026-12-11',
  'Starbucks store locator: store name, address and coordinates per store (store.name field)',
  'Starbucks Corporation', 'https://www.starbucks.com/store-locator', '2026-12-11', NULL,
  'GET https://www.starbucks.com/apiproxy/v1/locations?lat=<lat>&lng=<lng>, the endpoint the store locator page itself calls; the exact query per store is in dex.change.citation_url and fixes/starbucks-store-names-20261211.tsv')
ON CONFLICT (source_id) DO NOTHING;

CREATE TEMP TABLE sn (location_key text PRIMARY KEY, store_id text NOT NULL, old_name text NOT NULL, new_name text NOT NULL,
  citation_url text NOT NULL) ON COMMIT DROP;
INSERT INTO sn (location_key, store_id, old_name, new_name, citation_url) VALUES
  ('starbucks:us-1025827', '1025827', 'Starbucks Swanson Ave. & Lake Havasu Ave', 'Starbucks Swanson Ave. & Lake Havasu Ave.', 'https://www.starbucks.com/apiproxy/v1/locations?lat=34.473&lng=-114.34252'),
  ('starbucks:us-17793', '17793', 'Starbucks Iron Springs & Gail Gardner Wa', 'Starbucks Iron Springs & Gail Gardner Way', 'https://www.starbucks.com/apiproxy/v1/locations?lat=34.56348&lng=-112.48778'),
  ('starbucks:us-15623', '15623', 'Starbucks Litchfield & McDowell, Goodyea', 'Starbucks Litchfield & McDowell, Goodyear', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.46221&lng=-112.35576'),
  ('starbucks:us-9605', '9605', 'Starbucks 99th Avenue & Camelback, Phoen', 'Starbucks 99th Avenue & Camelback, Phoenix', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.50802&lng=-112.27562'),
  ('starbucks:us-11511', '11511', 'Starbucks 101 Freeway & Union Hills Driv', 'Starbucks 101 Freeway & Union Hills Drive', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.65203&lng=-112.23352'),
  ('starbucks:us-8364', '8364', 'Starbucks Baseline & 51st. Avenue, Lavee', 'Starbucks Baseline & 51st. Avenue, Laveen', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.37793&lng=-112.17083'),
  ('starbucks:us-11189', '11189', 'Starbucks 43rd Avenue & Thunderbird, Pho', 'Starbucks 43rd Avenue & Thunderbird, Phoenix', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.61047&lng=-112.1475'),
  ('starbucks:us-14649', '14649', 'Starbucks 35th Ave & Bethany Home, Phoen', 'Starbucks 35th Ave & Bethany Home, Phoenix', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.5244&lng=-112.13103'),
  ('starbucks:us-1022798', '1022798', 'Starbucks Dove Valley & North Valley Pkw', 'Starbucks Dove Valley & North Valley Pkwy', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.78436&lng=-112.11822'),
  ('starbucks:us-14069', '14069', 'Starbucks 16th Street & Bethany Home, Ph', 'Starbucks 16th Street & Bethany Home, Phoenix', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.52344&lng=-112.04715'),
  ('starbucks:us-8731', '8731', 'Starbucks 40th Street & Greenway, Phoeni', 'Starbucks 40th Street & Greenway, Phoenix', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.62668&lng=-111.99575'),
  ('starbucks:us-1054430', '1054430', 'Starbucks Novus Place - Novus and Univer', 'Starbucks Novus Place - Novus and University', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.42407&lng=-111.92765'),
  ('starbucks:us-1018093', '1018093', 'Starbucks Scottsdale & Chauncey, Scottsd', 'Starbucks Scottsdale & Chauncey, Scottsdale', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.65217&lng=-111.92446'),
  ('starbucks:us-18189', '18189', 'Starbucks Hayden & Thompson Peak, Scotts', 'Starbucks Hayden & Thompson Peak, Scottsdale', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.67235&lng=-111.90572'),
  ('starbucks:us-14068', '14068', 'Starbucks Pima & Pinnacle Peak, Scottsda', 'Starbucks Pima & Pinnacle Peak, Scottsdale', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.69933&lng=-111.88829'),
  ('starbucks:us-1014360', '1014360', 'Starbucks Alma School & Baseline Rd, Mes', 'Starbucks Alma School & Baseline Rd, Mesa', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.37848&lng=-111.85927'),
  ('starbucks:us-14671', '14671', 'Starbucks Arizona Ave & Loop 202, Chandl', 'Starbucks Arizona Ave & Loop 202, Chandler', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.28527&lng=-111.84099'),
  ('starbucks:us-113850', '113850', 'Starbucks Arizona Ave & Ocotillo, Chandl', 'Starbucks Arizona Ave & Ocotillo, Chandler', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.25097&lng=-111.84078'),
  ('starbucks:us-1019780', '1019780', 'Starbucks Val Vista & Williams Field, Gi', 'Starbucks Val Vista & Williams Field, Gilbert', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.30774&lng=-111.75625'),
  ('starbucks:us-8943300', '8943300', 'Starbucks Target Casa Grande Promenade 2', 'Starbucks Target Casa Grande Promenade 2953', 'https://www.starbucks.com/apiproxy/v1/locations?lat=32.88085&lng=-111.68414'),
  ('starbucks:us-8871300', '8871300', 'Starbucks Target Queen Creek Gantzel 292', 'Starbucks Target Queen Creek Gantzel 2920', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.21719&lng=-111.56475'),
  ('starbucks:us-13793', '13793', 'Starbucks Arizona Pavilions Dr & Cortaro', 'Starbucks Arizona Pavilions Dr & Cortaro Rd', 'https://www.starbucks.com/apiproxy/v1/locations?lat=32.35542&lng=-111.09241'),
  ('starbucks:us-1009919', '1009919', 'Starbucks Kino & I-10, Tucson Marketplac', 'Starbucks Kino & I-10, Tucson Marketplace', 'https://www.starbucks.com/apiproxy/v1/locations?lat=32.18291&lng=-110.94788'),
  ('starbucks:us-1039635', '1039635', 'Starbucks Colossal Cave & Mary Ann Cleve', 'Starbucks Colossal Cave & Mary Ann Cleveland', 'https://www.starbucks.com/apiproxy/v1/locations?lat=32.05015&lng=-110.70657'),
  ('starbucks:us-1023460', '1023460', 'Starbucks White Mountain & Deuce of Club', 'Starbucks White Mountain & Deuce of Clubs', 'https://www.starbucks.com/apiproxy/v1/locations?lat=34.25343&lng=-110.02817'),
  ('starbucks:us-15576', '15576', 'Starbucks Stony Point & Yuba - Santa Ros', 'Starbucks Stony Point & Yuba - Santa Rosa', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.40761&lng=-122.74122'),
  ('starbucks:us-14460', '14460', 'Starbucks Green Valley Crossing - Fairfi', 'Starbucks Green Valley Crossing - Fairfield', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.21361&lng=-122.14392'),
  ('starbucks:us-1025244', '1025244', 'Starbucks El Camino & Mathilda  -Sunnyva', 'Starbucks El Camino & Mathilda -Sunnyvale', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.36859&lng=-122.03563'),
  ('starbucks:us-11612', '11612', 'Starbucks Manzanita & Fair Oaks - Carmic', 'Starbucks Manzanita & Fair Oaks - Carmichael', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.63724&lng=-121.32918'),
  ('starbucks:us-9895', '9895', 'Starbucks Morada Lane & Hwy 99 - Stockto', 'Starbucks Morada Lane & Hwy 99 - Stockton', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.03732&lng=-121.26075'),
  ('starbucks:us-8864100', '8864100', 'Starbucks Target Fresno Francher Creek 2', 'Starbucks Target Fresno Francher Creek 2922', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.74185&lng=-119.69689'),
  ('starbucks:us-11049', '11049', 'Starbucks Fair Oaks & Orange Grove, Pasa', 'Starbucks Fair Oaks & Orange Grove, Pasadena', 'https://www.starbucks.com/apiproxy/v1/locations?lat=34.15747&lng=-118.151'),
  ('starbucks:us-12164', '12164', 'Starbucks Camino De Los Mares & Calle Ag', 'Starbucks Camino De Los Mares & Calle Agua', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.45882&lng=-117.65137'),
  ('starbucks:us-1038442', '1038442', 'Starbucks Target Bradenton Northwest T-3', 'Starbucks Target Bradenton Northwest T-3396', 'https://www.starbucks.com/apiproxy/v1/locations?lat=27.498&lng=-82.63499'),
  ('starbucks:us-17563', '17563', 'Starbucks Dr Phillips Blvd & Sand Lake R', 'Starbucks Dr Phillips Blvd & Sand Lake Rd', 'https://www.starbucks.com/apiproxy/v1/locations?lat=28.45191&lng=-81.48939'),
  ('starbucks:us-88907', '88907', 'Starbucks Ponce De Leon at Glen Iris-Atl', 'Starbucks Ponce De Leon at Glen Iris-Atlanta', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.7736&lng=-84.36588'),
  ('starbucks:us-1039442', '1039442', 'Starbucks BASE ACCESS Ft Gordon Troop St', 'Starbucks BASE ACCESS Ft Gordon Troop Store', 'https://www.starbucks.com/apiproxy/v1/locations?lat=33.42518&lng=-82.15113'),
  ('starbucks:us-8575800', '8575800', 'Starbucks Edwardsville Rd & Bradley Smit', 'Starbucks Edwardsville Rd & Bradley Smith Dr', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.73267&lng=-89.90393'),
  ('starbucks:us-6422', '6422', 'Starbucks Willowbrook-Rte 83 & Plainfiel', 'Starbucks Willowbrook-Rte 83 & Plainfield', 'https://www.starbucks.com/apiproxy/v1/locations?lat=41.75918&lng=-87.94424'),
  ('starbucks:us-1054488', '1054488', 'Starbucks Target Chicago Portage Pk T344', 'Starbucks Target Chicago Portage Pk T3447', 'https://www.starbucks.com/apiproxy/v1/locations?lat=41.95399&lng=-87.74657'),
  ('starbucks:us-17114', '17114', 'Starbucks Lawrence & Pulaski - North May', 'Starbucks Lawrence & Pulaski - North Mayfair', 'https://www.starbucks.com/apiproxy/v1/locations?lat=41.96896&lng=-87.72903'),
  ('starbucks:us-18034', '18034', 'Starbucks Green Bay & Washington - Wilme', 'Starbucks Green Bay & Washington - Wilmette', 'https://www.starbucks.com/apiproxy/v1/locations?lat=42.07749&lng=-87.71025'),
  ('starbucks:us-8783000', '8783000', 'Starbucks NO PUBLIC ACCESS 23 S. Clark S', 'Starbucks NO PUBLIC ACCESS 23 S. Clark St.', 'https://www.starbucks.com/apiproxy/v1/locations?lat=41.88168&lng=-87.63'),
  ('starbucks:us-17718', '17718', 'Starbucks Merrillville-Rte 30 & Mississi', 'Starbucks Merrillville-Rte 30 & Mississippi', 'https://www.starbucks.com/apiproxy/v1/locations?lat=41.46899&lng=-87.31605'),
  ('starbucks:us-1020341', '1020341', 'Starbucks US-231 & US 52 - West Lafayett', 'Starbucks US-231 & US 52 - West Lafayette', 'https://www.starbucks.com/apiproxy/v1/locations?lat=40.46791&lng=-86.9573'),
  ('starbucks:us-9109100', '9109100', 'Starbucks Target Jefferson Pavilion T-15', 'Starbucks Target Jefferson Pavilion T-1513', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.14609&lng=-85.6731'),
  ('starbucks:us-7666', '7666', 'Starbucks N. Kentucky Univ. Student Unio', 'Starbucks N. Kentucky Univ. Student Union', 'https://www.starbucks.com/apiproxy/v1/locations?lat=39.03338&lng=-84.46632'),
  ('starbucks:us-1055862', '1055862', 'Starbucks University of Maine- Bear''s De', 'Starbucks University of Maine- Bear''s Den', 'https://www.starbucks.com/apiproxy/v1/locations?lat=44.89894&lng=-68.66831'),
  ('starbucks:us-8805900', '8805900', 'Starbucks Weis Markets Lake Linganore 09', 'Starbucks Weis Markets Lake Linganore 090', 'https://www.starbucks.com/apiproxy/v1/locations?lat=39.39067&lng=-77.31216'),
  ('starbucks:us-8589400', '8589400', 'Starbucks Double Tree By Hilton Silver S', 'Starbucks Double Tree By Hilton Silver Spring', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.99874&lng=-77.0303'),
  ('starbucks:us-1045411', '1045411', 'Starbucks JHH Weinberg Bldg - Secure Acc', 'Starbucks JHH Weinberg Bldg - Secure Access', 'https://www.starbucks.com/apiproxy/v1/locations?lat=39.29601&lng=-76.59289'),
  ('starbucks:us-1030167', '1030167', 'Starbucks Boston Logan Int. Airpt. Drive', 'Starbucks Boston Logan Int. Airpt. Drive-Thru', 'https://www.starbucks.com/apiproxy/v1/locations?lat=42.36608&lng=-71.02821'),
  ('starbucks:us-8876200', '8876200', 'Starbucks Corewell Health Blodgett Hospi', 'Starbucks Corewell Health Blodgett Hospital', 'https://www.starbucks.com/apiproxy/v1/locations?lat=42.95376&lng=-85.62362'),
  ('starbucks:us-13616', '13616', 'Starbucks 14 Mile & Novi Rd - Maples Pla', 'Starbucks 14 Mile & Novi Rd - Maples Plaza', 'https://www.starbucks.com/apiproxy/v1/locations?lat=42.52588&lng=-83.46548'),
  ('starbucks:us-1020064', '1020064', 'Starbucks St Anthony - 37th & Silver Lak', 'Starbucks St Anthony - 37th & Silver Lake Rd', 'https://www.starbucks.com/apiproxy/v1/locations?lat=45.03725&lng=-93.21905'),
  ('starbucks:us-1017287', '1017287', 'Starbucks RESTRICTED ACCESS Oracle Cerne', 'Starbucks RESTRICTED ACCESS Oracle Cerner', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.96092&lng=-94.51591'),
  ('starbucks:us-1009604', '1009604', 'Starbucks St. Louis University Clemens H', 'Starbucks St. Louis University Clemens Hall', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.63592&lng=-90.23483'),
  ('starbucks:us-10268', '10268', 'Starbucks College Pky & Retail Dr-Carson', 'Starbucks College Pky & Retail Dr-Carson Cty', 'https://www.starbucks.com/apiproxy/v1/locations?lat=39.18976&lng=-119.75812'),
  ('starbucks:us-9712', '9712', 'Starbucks Warm Springs & Julia, Henderso', 'Starbucks Warm Springs & Julia, Henderson', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.05579&lng=-115.04246'),
  ('starbucks:us-8927800', '8927800', 'Starbucks Target Jersey City Rte 440 T-2', 'Starbucks Target Jersey City Rte 440 T-2885', 'https://www.starbucks.com/apiproxy/v1/locations?lat=40.70886&lng=-74.10208'),
  ('starbucks:us-1026328', '1026328', 'Starbucks US 491 and W Jefferson Ave - G', 'Starbucks US 491 and W Jefferson Ave - Gallup', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.53446&lng=-108.75822'),
  ('starbucks:us-1043259', '1043259', 'Starbucks Triviz Drive & E University Av', 'Starbucks Triviz Drive & E University Ave', 'https://www.starbucks.com/apiproxy/v1/locations?lat=32.28695&lng=-106.74191'),
  ('starbucks:us-1020272', '1020272', 'Starbucks Golf Course and Paseo del Nort', 'Starbucks Golf Course and Paseo del Norte', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.17888&lng=-106.68815'),
  ('starbucks:us-1009966', '1009966', 'Starbucks ABQ - Coors Bypass and 7 Bar L', 'Starbucks ABQ - Coors Bypass and 7 Bar Loop', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.19697&lng=-106.66053'),
  ('starbucks:us-6437', '6437', 'Starbucks NM 528 and Rockaway, Rio Ranch', 'Starbucks NM 528 and Rockaway, Rio Rancho', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.26002&lng=-106.63795'),
  ('starbucks:us-14525', '14525', 'Starbucks Eubank & Candelaria, Albuquerq', 'Starbucks Eubank & Candelaria, Albuquerque', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.11461&lng=-106.53367'),
  ('starbucks:us-10503', '10503', 'Starbucks Academy and Tramway-Albuquerqu', 'Starbucks Academy and Tramway-Albuquerque', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.15266&lng=-106.49915'),
  ('starbucks:us-1039759', '1039759', 'Starbucks Tramway Blvd & Central Ave - A', 'Starbucks Tramway Blvd & Central Ave - ABQ', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.06632&lng=-106.49743'),
  ('starbucks:us-11829', '11829', 'Starbucks Trinity and Knecht - Los Alamo', 'Starbucks Trinity and Knecht - Los Alamos', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.87941&lng=-106.29719'),
  ('starbucks:us-1043239', '1043239', 'Starbucks US Hwy 285 & Viarrial St- Pojo', 'Starbucks US Hwy 285 & Viarrial St- Pojoaque', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.87949&lng=-106.0094'),
  ('starbucks:us-1025974', '1025974', 'Starbucks St Michaels Dr & Lorca - Santa', 'Starbucks St Michaels Dr & Lorca - Santa Fe', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.65904&lng=-105.96288'),
  ('starbucks:us-1043381', '1043381', 'Starbucks Paseo Del Pueblo Sur & Herdner', 'Starbucks Paseo Del Pueblo Sur & Herdner Rd', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.38978&lng=-105.58341'),
  ('starbucks:us-1030176', '1030176', 'Starbucks Target Brooklyn Bay Parkway 33', 'Starbucks Target Brooklyn Bay Parkway 3356', 'https://www.starbucks.com/apiproxy/v1/locations?lat=40.59389&lng=-74.00124'),
  ('starbucks:us-1044520', '1044520', 'Starbucks Target Brooklyn Kings Plaza T-', 'Starbucks Target Brooklyn Kings Plaza T-3429', 'https://www.starbucks.com/apiproxy/v1/locations?lat=40.60952&lng=-73.92087'),
  ('starbucks:us-1043472', '1043472', 'Starbucks Macy''s Green Acres Mall 1st Fl', 'Starbucks Macy''s Green Acres Mall 1st Floor', 'https://www.starbucks.com/apiproxy/v1/locations?lat=40.66296&lng=-73.72134'),
  ('starbucks:us-1017309', '1017309', 'Starbucks Battleground Ave at Edney Ridg', 'Starbucks Battleground Ave at Edney Ridge Rd', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.11473&lng=-79.83562'),
  ('starbucks:us-12857', '12857', 'Starbucks Weston Pkwy & Harrison Ave, Ex', 'Starbucks Weston Pkwy & Harrison Ave, Ext 287', 'https://www.starbucks.com/apiproxy/v1/locations?lat=35.82712&lng=-78.77081'),
  ('starbucks:us-1053049', '1053049', 'Starbucks PICKUP Miami Univ. OH - Bell T', 'Starbucks PICKUP Miami Univ. OH - Bell Tower', 'https://www.starbucks.com/apiproxy/v1/locations?lat=39.50964&lng=-84.73554'),
  ('starbucks:us-1014464', '1014464', 'Starbucks Miami University Shriver Cente', 'Starbucks Miami University Shriver Center', 'https://www.starbucks.com/apiproxy/v1/locations?lat=39.50664&lng=-84.73166'),
  ('starbucks:us-1045492', '1045492', 'Starbucks University of Tulsa McFarlin L', 'Starbucks University of Tulsa McFarlin Librar', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.15242&lng=-95.9461'),
  ('starbucks:us-18572', '18572', 'Starbucks Garden Valley & Goetz - Rosebu', 'Starbucks Garden Valley & Goetz - Roseburg', 'https://www.starbucks.com/apiproxy/v1/locations?lat=43.23081&lng=-123.37051'),
  ('starbucks:us-1052394', '1052394', 'Starbucks 3433 Simpson Ferry Rd, Camp Hi', 'Starbucks 3433 Simpson Ferry Rd, Camp Hill', 'https://www.starbucks.com/apiproxy/v1/locations?lat=40.22658&lng=-76.9396'),
  ('starbucks:us-1055497', '1055497', 'Starbucks 11th & Chestnut Jefferson Hosp', 'Starbucks 11th & Chestnut Jefferson Hospital', 'https://www.starbucks.com/apiproxy/v1/locations?lat=39.95004&lng=-75.15843'),
  ('starbucks:us-8957400', '8957400', 'Starbucks Residence Inn Downtown San Ant', 'Starbucks Residence Inn Downtown San Antonio', 'https://www.starbucks.com/apiproxy/v1/locations?lat=29.4251&lng=-98.49357'),
  ('starbucks:us-10651', '10651', 'Starbucks Texas State Univ. Student Cent', 'Starbucks Texas State Univ. Student Center', 'https://www.starbucks.com/apiproxy/v1/locations?lat=29.88938&lng=-97.94401'),
  ('starbucks:us-1028355', '1028355', 'Starbucks Texas State Univ. Alkek Librar', 'Starbucks Texas State Univ. Alkek Library', 'https://www.starbucks.com/apiproxy/v1/locations?lat=29.88896&lng=-97.94303'),
  ('starbucks:us-1055518', '1055518', 'Starbucks Gateway of Benbrook Travel Cen', 'Starbucks Gateway of Benbrook Travel Center', 'https://www.starbucks.com/apiproxy/v1/locations?lat=32.65074&lng=-97.50094'),
  ('starbucks:us-1054887', '1054887', 'Starbucks Target Portland Northshore 289', 'Starbucks Target Portland Northshore 2899', 'https://www.starbucks.com/apiproxy/v1/locations?lat=27.89135&lng=-97.31086'),
  ('starbucks:us-9114100', '9114100', 'Starbucks UTD Jindal School of Managemen', 'Starbucks UTD Jindal School of Management', 'https://www.starbucks.com/apiproxy/v1/locations?lat=32.98569&lng=-96.74689'),
  ('starbucks:us-1053992', '1053992', 'Starbucks HOU PRESECURITY Near Checkpoin', 'Starbucks HOU PRESECURITY Near Checkpoint', 'https://www.starbucks.com/apiproxy/v1/locations?lat=29.65435&lng=-95.27675'),
  ('starbucks:us-8792600', '8792600', 'Starbucks Fresh by Brookshire Longview 8', 'Starbucks Fresh by Brookshire Longview 803', 'https://www.starbucks.com/apiproxy/v1/locations?lat=32.55336&lng=-94.73287'),
  ('starbucks:us-8854400', '8854400', 'Starbucks Utah State Taggart Student Cen', 'Starbucks Utah State Taggart Student Center', 'https://www.starbucks.com/apiproxy/v1/locations?lat=41.74288&lng=-111.81356'),
  ('starbucks:us-1030547', '1030547', 'Starbucks I-81 & Roanoke St, Christiansb', 'Starbucks I-81 & Roanoke St, Christiansburg', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.13593&lng=-80.36229'),
  ('starbucks:us-1044481', '1044481', 'Starbucks I-81 and Plantation Road - Hol', 'Starbucks I-81 and Plantation Road - Hollins', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.35709&lng=-79.95591'),
  ('starbucks:us-1026632', '1026632', 'Starbucks Rt 457 and Liberty St- Martins', 'Starbucks Rt 457 and Liberty St- Martinsville', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.69509&lng=-79.8742'),
  ('starbucks:us-1040318', '1040318', 'Starbucks 1011 Piney Forest Rd - Danvill', 'Starbucks 1011 Piney Forest Rd - Danville', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.62186&lng=-79.40512'),
  ('starbucks:us-1040119', '1040119', 'Starbucks 4744 S Amherst Hwy -Madison He', 'Starbucks 4744 S Amherst Hwy -Madison Heights', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.44335&lng=-79.12027'),
  ('starbucks:us-1039695', '1039695', 'Starbucks 115 Lee Jackson Hwy - Staunton', 'Starbucks 115 Lee Jackson Hwy - Staunton, VA', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.12389&lng=-79.06589'),
  ('starbucks:us-1030441', '1030441', 'Starbucks I-81 & West Reservoir Rd, Wood', 'Starbucks I-81 & West Reservoir Rd, Woodstock', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.87315&lng=-78.53157'),
  ('starbucks:us-1031565', '1031565', 'Starbucks 29 S & Stoneridge, Ruckersvill', 'Starbucks 29 S & Stoneridge, Ruckersville', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.2386&lng=-78.36752'),
  ('starbucks:us-1024855', '1024855', 'Starbucks Stephens City - 131 Town Run L', 'Starbucks Stephens City - 131 Town Run Lane', 'https://www.starbucks.com/apiproxy/v1/locations?lat=39.08004&lng=-78.21457'),
  ('starbucks:us-1032473', '1032473', 'Starbucks I-64 & Route 15, Zion Crossroa', 'Starbucks I-64 & Route 15, Zion Crossroads', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.97972&lng=-78.2123'),
  ('starbucks:us-1031743', '1031743', 'Starbucks 200 Remount Road, Gateway Plaz', 'Starbucks 200 Remount Road, Gateway Plaza', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.90954&lng=-78.1845'),
  ('starbucks:us-1029615', '1029615', 'Starbucks Rutherford Crossing_Market Str', 'Starbucks Rutherford Crossing_Market Street', 'https://www.starbucks.com/apiproxy/v1/locations?lat=39.21907&lng=-78.13547'),
  ('starbucks:us-10074', '10074', 'Starbucks Winchester Gateway- Berryville', 'Starbucks Winchester Gateway- Berryville Pike', 'https://www.starbucks.com/apiproxy/v1/locations?lat=39.18612&lng=-78.13138'),
  ('starbucks:us-1040163', '1040163', 'Starbucks 2113 Anderson Highway - Powhat', 'Starbucks 2113 Anderson Highway - Powhatan', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.51423&lng=-77.79196'),
  ('starbucks:us-1043778', '1043778', 'Starbucks Hull and Otterdale - Cosby Vil', 'Starbucks Hull and Otterdale - Cosby Village', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.40087&lng=-77.70561'),
  ('starbucks:us-1026774', '1026774', 'Starbucks Midlothian & Winterfield Cross', 'Starbucks Midlothian & Winterfield Crossing', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.50669&lng=-77.66638'),
  ('starbucks:us-1028456', '1028456', 'Starbucks Hull & Mockingbird, Swift Cree', 'Starbucks Hull & Mockingbird, Swift Creek', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.41164&lng=-77.64663'),
  ('starbucks:us-1014244', '1014244', 'Starbucks Huguenot Village Shopping Cent', 'Starbucks Huguenot Village Shopping Center', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.52139&lng=-77.6123'),
  ('starbucks:us-1033053', '1033053', 'Starbucks Gaskins & Gayton, Gayton Cross', 'Starbucks Gaskins & Gayton, Gayton Crossing', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.60478&lng=-77.59136'),
  ('starbucks:us-8846700', '8846700', 'Starbucks Chippenham Hospital - HCA Virg', 'Starbucks Chippenham Hospital - HCA Virginia', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.51418&lng=-77.52632'),
  ('starbucks:us-1039493', '1039493', 'Starbucks 10693 Courthouse Rd, Breezewoo', 'Starbucks 10693 Courthouse Rd, Breezewood SC', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.24641&lng=-77.51512'),
  ('starbucks:us-1017894', '1017894', 'Starbucks I-95 & Mudd Tavern Rd, Thornbu', 'Starbucks I-95 & Mudd Tavern Rd, Thornburg', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.1321&lng=-77.51453'),
  ('starbucks:us-1029285', '1029285', 'Starbucks 64E & Staples Mill, Libbie Mil', 'Starbucks 64E & Staples Mill, Libbie Mill', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.59247&lng=-77.49354'),
  ('starbucks:us-1005704', '1005704', 'Starbucks East Gate Marketplace - Chanti', 'Starbucks East Gate Marketplace - Chantilly', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.91595&lng=-77.48768'),
  ('starbucks:us-1028707', '1028707', 'Starbucks Canterbury Village - Sudley Ro', 'Starbucks Canterbury Village - Sudley Road', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.76865&lng=-77.48544'),
  ('starbucks:us-1034272', '1034272', 'Starbucks I-95N & Courthouse, Burns Corn', 'Starbucks I-95N & Courthouse, Burns Corner', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.41806&lng=-77.41808'),
  ('starbucks:us-14332', '14332', 'Starbucks Stafford Marketplace Garrisonv', 'Starbucks Stafford Marketplace Garrisonville', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.4685&lng=-77.40982'),
  ('starbucks:us-1039972', '1039972', 'Starbucks Rutland @ I 295 and Chamberlay', 'Starbucks Rutland @ I 295 and Chamberlayne', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.65376&lng=-77.39485'),
  ('starbucks:us-1031168', '1031168', 'Starbucks I-64 & Laburnum, White Oak Vil', 'Starbucks I-64 & Laburnum, White Oak Village', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.52947&lng=-77.35635'),
  ('starbucks:us-91237', '91237', 'Starbucks Stonebridge at Potomac Town Ce', 'Starbucks Stonebridge at Potomac Town Center', 'https://www.starbucks.com/apiproxy/v1/locations?lat=38.62837&lng=-77.28779'),
  ('starbucks:us-113995', '113995', 'Starbucks Monticello Ave & Settlers Mrkt', 'Starbucks Monticello Ave & Settlers Mrkt Blvd', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.27617&lng=-76.74708'),
  ('starbucks:us-1038518', '1038518', 'Starbucks Jolliff Landing @ Portsmouth B', 'Starbucks Jolliff Landing @ Portsmouth Blvd', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.81642&lng=-76.44923'),
  ('starbucks:us-1021399', '1021399', 'Starbucks W Mercury Blvd and Jefferson A', 'Starbucks W Mercury Blvd and Jefferson Ave', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.02054&lng=-76.44356'),
  ('starbucks:us-1042980', '1042980', 'Starbucks GW Highway and Moses - Deep Cr', 'Starbucks GW Highway and Moses - Deep Creek', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.73993&lng=-76.34223'),
  ('starbucks:us-1039627', '1039627', 'Starbucks 264 & Frederick Blvd - Portsmo', 'Starbucks 264 & Frederick Blvd - Portsmouth', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.8241&lng=-76.33737'),
  ('starbucks:us-1035437', '1035437', 'Starbucks I-64E & Settlers Landing, Hamp', 'Starbucks I-64E & Settlers Landing, Hampton U', 'https://www.starbucks.com/apiproxy/v1/locations?lat=37.02541&lng=-76.33362'),
  ('starbucks:us-1031626', '1031626', 'Starbucks Norfolk Naval Base - Hampton B', 'Starbucks Norfolk Naval Base - Hampton Blvd', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.93032&lng=-76.31748'),
  ('starbucks:us-1019819', '1019819', 'Starbucks Hampton Blvd. & West Little Cr', 'Starbucks Hampton Blvd. & West Little Creek', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.91572&lng=-76.30753'),
  ('starbucks:us-1024935', '1024935', 'Starbucks Woodlake Dr and Battlefield Bl', 'Starbucks Woodlake Dr and Battlefield Blvd', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.77925&lng=-76.25637'),
  ('starbucks:us-1015456', '1015456', 'Starbucks Eden Way at Executive Boulevar', 'Starbucks Eden Way at Executive Boulevard', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.77303&lng=-76.23401'),
  ('starbucks:us-91242', '91242', 'Starbucks Providence & Kempsville-VA BEA', 'Starbucks Providence & Kempsville-VA BEACH', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.81419&lng=-76.16744'),
  ('starbucks:us-1032097', '1032097', 'Starbucks S. Witchduck & Princess Anne R', 'Starbucks S. Witchduck & Princess Anne Road', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.82682&lng=-76.16168'),
  ('starbucks:us-1029300', '1029300', 'Starbucks Princess Anne & Landstown Cent', 'Starbucks Princess Anne & Landstown Center', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.77254&lng=-76.08923'),
  ('starbucks:us-9644', '9644', 'Starbucks Phoenix Ave and Lynnhaven Park', 'Starbucks Phoenix Ave and Lynnhaven Parkway', 'https://www.starbucks.com/apiproxy/v1/locations?lat=36.82442&lng=-76.06778'),
  ('starbucks:us-9170600', '9170600', 'Starbucks SECURE ACCESS Swedish Orthoped', 'Starbucks SECURE ACCESS Swedish Orthopedic', 'https://www.starbucks.com/apiproxy/v1/locations?lat=47.60778&lng=-122.3211');

DO $$
DECLARE
  v_src text := 'starbucks-store-locator-2026-12-11';
  n_led int; n_new int; n_rows int; n_left int;
BEGIN
  SELECT count(*) INTO n_led FROM sn;
  IF n_led <> 137 THEN RAISE EXCEPTION '0032: % ledger rows, expected 137', n_led; END IF;
  -- a longer form of the cut name (the exporter collapses runs of spaces, so compare with them collapsed)
  IF EXISTS (SELECT 1 FROM sn WHERE length(old_name) <> 40 OR length(new_name) <= length(btrim(regexp_replace(old_name, '\s+', ' ', 'g')))
             OR NOT starts_with(new_name, btrim(regexp_replace(old_name, '\s+', ' ', 'g'))) OR NOT starts_with(new_name, 'Starbucks ')) THEN
    RAISE EXCEPTION '0032: a ledger row is not a longer form of a 40-character cut name';
  END IF;

  -- database rows that hold the store (none on Neon: the establishment points live in the static pack)
  UPDATE dex.org_location l SET name = sn.new_name FROM sn WHERE l.location_key = sn.location_key AND l.name = sn.old_name;
  GET DIAGNOSTICS n_rows = ROW_COUNT;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org_location', sn.location_key, 'update', jsonb_build_object('name', sn.old_name),
         jsonb_build_object('name', sn.new_name, 'store_id', sn.store_id), v_src, sn.citation_url,
         'Starbucks store name cut at 40 characters (locator name field limit); the locator now returns the longer official name, retrieved 2026-12-11'
    FROM sn
   WHERE NOT EXISTS (SELECT 1 FROM dex.change c WHERE c.table_name = 'org_location' AND c.record_id = sn.location_key
                        AND c.source_id = v_src AND c.after ->> 'name' = sn.new_name)
   ORDER BY sn.location_key;
  GET DIAGNOSTICS n_new = ROW_COUNT;

  SELECT count(*) INTO n_left FROM dex.org_location l JOIN sn ON sn.location_key = l.location_key AND l.name = sn.old_name;
  IF n_left <> 0 OR (SELECT count(*) FROM sn WHERE EXISTS (SELECT 1 FROM dex.change c WHERE c.table_name = 'org_location'
       AND c.record_id = sn.location_key AND c.source_id = v_src AND c.after ->> 'name' = sn.new_name)) <> n_led THEN
    RAISE EXCEPTION '0032: % ledger rows, % still on the old name, ledger incomplete', n_led, n_left;
  END IF;
  RAISE NOTICE '0032: % ledger rows, % new dex.change rows, % dex.org_location rows renamed', n_led, n_new, n_rows;
END $$;

COMMIT;
