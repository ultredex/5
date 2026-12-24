-- 0047_ccd_missing_regular_leas.sql
-- Add the missing NCES CCD 2024-25 regular open LEAs that are real school districts and
-- are not already stored: 131 of the 397 regular open LEAs (LEA_TYPE 1 or 2, SY_STATUS
-- Open or New) with no school:<LEAID> row. Each is added as school:<LEAID> with its
-- nces_leaid identifier (dex.org_ident sch 7) and a stub primary area, the same way the
-- 4 districts in 0041 were linked.
--
-- The other 266 are not added (see ccd-2024-25-missing-397-leas-audit-2026-12-19.csv):
--   174 Bureau of Indian Education school-level LEAs (state code BI)
--    58 California county offices of education
--    33 NYC geographic/special districts, components of NYC DOE (school:3620580)
--     1 Eagle Elementary District (4232), already stored as school:0402710 (Census GEOID)
--
-- Source: NCES CCD LEA Directory 2024-25 (v1a),
--   https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip (retrieved 2026-12-17),
--   dex.source nces-ccd-lea-2425. Name for 0905374 Regional School District 20 is the
--   Census 2026 unified school district gazetteer name (same as CCD).
--
-- Conventions: kind follows the Census gazetteer layer when the LEAID is a 2026 GEOID
-- (only 0905374), otherwise the CCD grade span: highest <= 8 elementary, lowest >= 7
-- secondary, else unified. geo_unit plan matches kind (2 elementary, 3 secondary,
-- 4 unified), unit_key = LEAID, has_geom=false. country us; admin1 us-<state>, territory
-- admin1 for AS/GU/MP/VI as for Puerto Rico. Name = CCD LEA_NAME, spaces collapsed, AZ
-- trailing " (nnnn)" code dropped, all-caps names title-cased. website = CCD WEBSITE with
-- https:// scheme; NULL when CCD has none. n_areas = 1. org.src and org_area.src = 1081.
--
-- Ledger: one 'insert' row per org, identifier, geo_unit and org_area (524 rows).
-- Adds rows only; nothing is deleted. Idempotent: when all 131 already exist it returns
-- without writing; a partial state raises.

\set ON_ERROR_STOP 1
BEGIN;

DO $$
DECLARE
  v_src text := 'nces-ccd-lea-2425';
  v_url text := 'https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip';
  v_sid smallint;
  v_sch smallint;
  n_exist int;
  n int;
  n_dist int;
BEGIN
  SELECT sid INTO v_sid FROM dex.source WHERE source_id = v_src;
  SELECT sch INTO v_sch FROM dex.id_scheme WHERE scheme = 'nces_leaid';
  IF v_sid IS NULL OR v_sch IS NULL THEN
    RAISE EXCEPTION '0047: source % or id_scheme nces_leaid is missing', v_src;
  END IF;
  IF (SELECT count(*) FROM dex.geo_plan WHERE (plan_id, slug) IN ((2,'us-school-elementary-2024'),(3,'us-school-secondary-2024'),(4,'us-school-unified-2024'))) <> 3 THEN
    RAISE EXCEPTION '0047: school district geo plans 2/3/4 are not as expected';
  END IF;

  CREATE TEMP TABLE newd (leaid text PRIMARY KEY, name text, kind text, admin1 text, website text) ON COMMIT DROP;
  INSERT INTO newd (leaid, name, kind, admin1, website) VALUES
('0100002','Alabama Youth Services','school_unified','us-al','https://www.dys.alabama.gov/school-district.html'),
('0400163','Coconino County Accommodation School District','school_unified','us-az','https://www.ccasdaz.org/'),
('0400315','Yavapai Accommodation School District','school_secondary','us-az','https://yavapaicountyhighschool.com/'),
('0400419','Gila County Regional School District','school_unified','us-az',NULL),
('0401015','Cochise County Accommodation School District','school_unified','us-az','https://www.newcrossroadsacademy.org/new-crossroads-academy'),
('0402480','Graham County Special Services','school_unified','us-az','https://www.graham.az.gov/204/Education-Service-Agency'),
('0402740','Mary C O''Brien Accommodation District','school_unified','us-az','https://www.pinalk12.org'),
('0403860','Maricopa County Regional School District','school_unified','us-az','https://www.mcrsd.org'),
('0405360','Pima County Accommodation School District','school_unified','us-az',NULL),
('0405500','Navajo County Accommodation District #99','school_secondary','us-az',NULL),
('0905371','Norwich Free Academy District','school_secondary','us-ct','https://www.nfaschool.org'),
('0905372','The Gilbert School District','school_secondary','us-ct','https://www.gilbertschool.org'),
('0905373','The Woodstock Academy District','school_secondary','us-ct','https://www.woodstockacademy.org'),
('0905374','Regional School District 20','school_unified','us-ct','https://www.rsd20.org'),
('1000750','POLYTECH School District','school_secondary','us-de','https://www.polytechpanthers.com/'),
('1001280','New Castle County Vocational-Technical School District','school_secondary','us-de','https://www.nccvt.k12.de.us/'),
('1001680','Sussex Technical School District','school_secondary','us-de','https://www.sussexvt.org'),
('1700099','ISU Laboratory Schools','school_unified','us-il',NULL),
('1700100','University of Ill Lab School','school_secondary','us-il',NULL),
('1700101','Il Mathematics & Science Academy','school_secondary','us-il',NULL),
('1701397','Paris Cooperative High School','school_secondary','us-il',NULL),
('1701433','B H R A Cooperative HS','school_secondary','us-il',NULL),
('1800009','Blue River Career Programs','school_unified','us-in','https://www.brcp.net'),
('2312100','Education in Unorganized Terr','school_unified','us-me','https://www.maine.gov/doe/schools/eut'),
('2314810','Portage Lake Public Schools','school_unified','us-me','https://www.sad32.org'),
('2500036','Ma Academy for Math and Science','school_secondary','us-ma','https://www.massacademy.org'),
('2500551','Greater Commonwealth Virtual District','school_unified','us-ma','https://www.gcvs.org'),
('2500554','Essex North Shore Agricultural and Technical School District','school_secondary','us-ma','https://essexnorthshore.org'),
('2500556','TEC Connections Academy Commonwealth Virtual School District','school_unified','us-ma','https://www.connectionsacademy.com/massachusetts-virtual-school/'),
('2502110','Assabet Valley Regional Vocational Technical','school_secondary','us-ma','https://www.assabet.org'),
('2502710','Blackstone Valley Regional Vocational Technical','school_secondary','us-ma','https://www.valleytech.k12.ma.us'),
('2502740','Blue Hills Regional Vocational Technical','school_secondary','us-ma','https://www.bluehills.org'),
('2503070','Bristol County Agricultural','school_secondary','us-ma','https://www.bristolaggie.org'),
('2503080','Bristol-Plymouth Regional Vocational Technical','school_secondary','us-ma','https://www.bptech.org'),
('2503310','Cape Cod Regional Vocational Technical','school_secondary','us-ma','https://capetech.us'),
('2505020','Franklin County Regional Vocational Technical','school_secondary','us-ma','https://www.fcts.us'),
('2505470','Greater Lawrence Regional Vocational Technical','school_secondary','us-ma','https://www.glts.net'),
('2505480','Greater Lowell Regional Vocational Technical','school_secondary','us-ma','https://www.gltech.org'),
('2505485','Greater Fall River Regional Vocational Technical','school_secondary','us-ma','https://www.dimanregional.org'),
('2507985','Minuteman Regional Vocational Technical','school_secondary','us-ma','https://www.minuteman.org'),
('2508050','Montachusett Regional Vocational Technical','school_secondary','us-ma','https://www.montytech.net'),
('2508320','Nashoba Valley Regional Vocational Technical','school_secondary','us-ma','https://www.nashobatech.net'),
('2508440','Greater New Bedford Regional Vocational Technical','school_secondary','us-ma','https://www.gnbvt.edu'),
('2508650','Norfolk County Agricultural','school_secondary','us-ma','https://www.norfolkaggie.org'),
('2508860','Northampton-Smith Vocational Agricultural','school_secondary','us-ma','https://www.smithtec.org'),
('2508950','Northern Berkshire Regional Vocational Technical','school_secondary','us-ma','https://www.mccanntech.org'),
('2508960','Northeast Metropolitan Regional Vocational Technical','school_secondary','us-ma','https://northeastmetrotech.com'),
('2509140','Old Colony Regional Vocational Technical','school_secondary','us-ma','https://www.oldcolony.us'),
('2509310','Pathfinder Regional Vocational Technical','school_secondary','us-ma','https://pathfindertech.org'),
('2510615','Shawsheen Valley Regional Vocational Technical','school_secondary','us-ma','https://www.shawsheentech.org/'),
('2510930','South Shore Regional Vocational Technical','school_secondary','us-ma','https://southshore.tech'),
('2511020','Southeastern Regional Vocational Technical','school_secondary','us-ma','https://www.sersd.org'),
('2511050','Southern Worcester County Regional Vocational School Distric','school_secondary','us-ma','https://www.baypath.net'),
('2511060','South Middlesex Regional Vocational Technical','school_secondary','us-ma','https://www.KeefeTech.org'),
('2511735','Tri-County Regional Vocational Technical','school_secondary','us-ma','https://www.tri-county.us'),
('2511800','Upper Cape Cod Regional Vocational Technical','school_secondary','us-ma','https://www.uppercapetech.com'),
('2512950','Whittier Regional Vocational Technical','school_secondary','us-ma','https://www.whittiertech.org'),
('2801510','Forrest County Agricultural High School','school_secondary','us-ms','https://www.forrestcountyahs.com'),
('2923780','Pemiscot Co. Spec. Sch. Dist.','school_unified','us-mo','https://pcssd.k12.mo.us'),
('2926760','Specl. Sch. Dst. St. Louis Co.','school_unified','us-mo','https://WWW.SSDMO.ORG'),
('3307330','Coe-Brown Northwood Academy School District','school_secondary','us-nh','https://www.coebrownacademy.com'),
('3307360','Pinkerton Academy School District','school_secondary','us-nh','https://www.pinkertonacademy.net'),
('3400005','Morris-Union Jointure Commission School District','school_unified','us-nj','https://www.mujc.org'),
('3400006','Atlantic County Special Services School District','school_unified','us-nj','https://www.acsssd.net'),
('3400007','South Bergen Jointure Commission School District','school_unified','us-nj','https://www.njsbjc.org'),
('3400069','Bayshore Jointure Commission School District','school_unified','us-nj','https://www.theshorecenter.org'),
('3400772','Mastery Schools of Camden Inc.','school_unified','us-nj','https://www.masterynj.org'),
('3400776','Camden Prep Inc.','school_unified','us-nj','https://www.camdenprep.uncommonschools.org'),
('3400777','KIPP: Cooper Norcross A New Jersey Nonprofit Corporation','school_unified','us-nj','https://www.kippnj.org'),
('3401450','Bergen County Special Services School District','school_unified','us-nj','https://bcss.bergen.org'),
('3402440','Burlington County Special Services School District','school_unified','us-nj','https://www.bcsssd.k12.nj.us'),
('3402740','Cape May County Special Services School District','school_unified','us-nj','https://www.cmcspecialservices.org'),
('3416400','Union County Educational Services Commission','school_unified','us-nj','https://www.ucesc.org'),
('3480180','Educational Services Commission of New Jersey','school_unified','us-nj','https://www.escnj.us'),
('3480200','Mercer County Special Services School District','school_unified','us-nj','https://www.mcsssd.info'),
('3480240','Monmouth-Ocean Educational Services Commission School Distri','school_unified','us-nj','https://www.moesc.org'),
('3480260','Educational Services Commission of Morris County','school_unified','us-nj','https://www.escmorris.com'),
('3480280','Somerset County Educational Services Commission School Distr','school_unified','us-nj','https://www.somersetcountyesc.org'),
('3480300','Essex Regional Educational Services Commission','school_unified','us-nj','https://www.eresc.org'),
('3480320','Sussex County Educational Services Commission','school_unified','us-nj','https://www.sussexesc.org'),
('3480360','Hunterdon County Educational Services Commission','school_unified','us-nj','https://www.hunterdonesc.org'),
('3480361','Salem County Special Services School District','school_unified','us-nj','https://scsssd.org'),
('3480363','Gloucester County Special Services School District','school_unified','us-nj','https://www.gcsssd.org'),
('3480364','Northern Region Educational Services Commission','school_unified','us-nj','https://www.nresc.org'),
('3607440','Randolph Academy Union Free School District','school_unified','us-ny','https://www.randolphacademy.org'),
('3608470','Mount Pleasant-Cottage Union Free School District','school_unified','us-ny','https://www.mpcsny.org'),
('3610140','Greenburgh Eleven Union Free School District','school_unified','us-ny','https://www.greenburgheleven.org'),
('3612400','Greenburgh-Graham Union Free School District','school_unified','us-ny','https://www.greenburghgraham.org'),
('3614070','Hawthorne-Cedar Knolls Union Free School District','school_unified','us-ny','https://www.hcks.org'),
('3615030','George Junior Republic Union Free School District','school_secondary','us-ny','https://www.georgejuniorrepublic.com'),
('3617400','Little Flower Union Free School District','school_unified','us-ny','https://www.littleflowerufsd.org'),
('3620170','Mount Pleasant-Blythedale Union Free School District','school_unified','us-ny','https://www.mpbschools.org'),
('3627980','Greenburgh-North Castle Union Free School District','school_unified','us-ny','https://www.gncufsd.org'),
('3700419','East Carolina Community School','school_elementary','us-nc',NULL),
('3700421','Catamount School','school_elementary','us-nc',NULL),
('3700427','Appalachian State U Academy Middle Fork','school_elementary','us-nc',NULL),
('3700429','D.C. Virgo Preparatory Academy','school_elementary','us-nc',NULL),
('3700443','Niner University Elementary School','school_elementary','us-nc','https://nue.charlotte.edu/'),
('3700487','Aggie Academy','school_elementary','us-nc','https://www.ncat.edu/aggieacademy/'),
('3700488','Carolina Community Academy','school_elementary','us-nc',NULL),
('3800051','Grand Forks Afb 140','school_unified','us-nd',NULL),
('3880780','Minot Afb 160','school_unified','us-nd','https://www.minot.k12.nd.us'),
('3901374','Dayton Regional STEM School','school_unified','us-oh','https://www.daytonstemschool.org'),
('3901490','Metro Early College High School','school_unified','us-oh','https://www.themetroschool.org'),
('3901512','Bio-Med Science Academy STEM School','school_unified','us-oh',NULL),
('3901535','Global Impact STEM Academy','school_secondary','us-oh','https://www.globalimpactacademy.org'),
('3901565','Valley STEM+ME2 Academy','school_secondary','us-oh',NULL),
('3901575','iSTEM','school_unified','us-oh','https://www.istemghs.org'),
('3901577','Tri-State STEM+M School','school_secondary','us-oh',NULL),
('3910046','Community STE(A)M Academy - Xenia','school_unified','us-oh','https://communitysteam.com/'),
('4100042','Malheur County SD 51','school_unified','us-or',NULL),
('4503903','SC Governor''s School for Agriculture at John de la Howe Scho','school_secondary','us-sc','https://delahowe.sc.gov/'),
('4503904','Governor''s School for the Arts and Humanities','school_secondary','us-sc','https://www.scgsah.org/'),
('4503907','Governor''s School for Science and Mathematics','school_secondary','us-sc','https://www.scgssm.org/'),
('4704551','University Schools','school_unified','us-tn','https://www.memphis.edu/universityschools/'),
('4800261','Harris County Dept of Ed','school_unified','us-tx','https://www.hcde-texas.org'),
('4800291','Windham School District','school_unified','us-tx','https://www.wsdtx.org'),
('4801473','University of Texas at Austin H S','school_secondary','us-tx','https://highschool.utexas.edu'),
('4801480','Texas Tech University K-12','school_unified','us-tx','https://www.k12.ttu.edu'),
('4837150','South Texas Isd','school_unified','us-tx','https://www.stisd.net'),
('5004960','Jay/Westfield Joint Elementary School District','school_elementary','us-vt',NULL),
('5009000','Westmore School District','school_elementary','us-vt',NULL),
('5009570','North Country Union Junior High School District','school_elementary','us-vt','https://ncujhs.ncsuvt.org/'),
('5300015','Washington Center for Deaf and Hard of Hearing Youth','school_unified','us-wa','https://cdhy.wa.gov'),
('5300318','Office of the Governor (Sch for Blind)','school_unified','us-wa','https://www.wssb.wa.gov'),
('5300328','Suquamish Tribal Education Department','school_unified','us-wa',NULL),
('6000030','American Samoa Department of Education','school_unified','us-as','https://www.amsamoadoe.com'),
('6600002','Guam Department of Education','school_unified','us-gu','https://www.gdoe.net'),
('6900002','Commonwealth of the Northern Mariana Islands Public School','school_unified','us-mp','https://www.cnmipss.org'),
('7800002','Saint Croix School District','school_unified','us-vi','https://www.vide.vi'),
('7800030','Saint Thomas - Saint John School District','school_unified','us-vi','https://www.vide.vi');
  SELECT count(*) INTO n FROM newd;
  IF n <> 131 THEN RAISE EXCEPTION '0047: expected 131 listed districts, found %', n; END IF;
  IF EXISTS (SELECT 1 FROM newd d LEFT JOIN dex.kind k ON k.kind = d.kind WHERE k.kid IS NULL) THEN
    RAISE EXCEPTION '0047: a listed kind does not exist';
  END IF;

  SELECT count(*) INTO n_exist FROM newd d WHERE EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = 'school:' || d.leaid);
  IF n_exist = 131 THEN
    RAISE NOTICE '0047: all 131 districts already present; no-op';
    RETURN;
  END IF;
  IF n_exist <> 0 THEN
    RAISE EXCEPTION '0047: % of the 131 districts already exist; partial state', n_exist;
  END IF;
  SELECT count(*) INTO n_dist FROM dex.org WHERE entity_id LIKE 'school:%';
  IF n_dist <> 13310 THEN
    RAISE EXCEPTION '0047: expected 13310 school districts before insert, found %', n_dist;
  END IF;
  IF EXISTS (SELECT 1 FROM newd d JOIN dex.org_ident i ON i.sch = v_sch AND i.value = d.leaid) THEN
    RAISE EXCEPTION '0047: an nces_leaid of the 131 is already attached to an org';
  END IF;
  IF EXISTS (SELECT 1 FROM newd d JOIN dex.geo_unit g ON g.unit_key = d.leaid AND g.plan_id IN (2,3,4)) THEN
    RAISE EXCEPTION '0047: a school geo_unit already exists for one of the 131 LEAIDs';
  END IF;
  IF EXISTS (SELECT 1 FROM newd d JOIN dex.org o
              ON regexp_replace(lower(o.name), '[^a-z0-9]', '', 'g') = regexp_replace(lower(d.name), '[^a-z0-9]', '', 'g')
             AND o.admin1 = d.admin1
              JOIN dex.kind k ON k.kid = o.kid AND k.kind LIKE 'school%') THEN
    RAISE EXCEPTION '0047: an existing district has the same name and state as one of the 131';
  END IF;

  INSERT INTO dex.org (entity_id, name, kid, country, admin1, website, n_areas, src)
  SELECT 'school:' || d.leaid, d.name, k.kid, 'us', d.admin1, d.website, 1, v_sid
    FROM newd d JOIN dex.kind k ON k.kind = d.kind
   ORDER BY d.leaid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 131 THEN RAISE EXCEPTION '0047: expected 131 org rows, inserted %', n; END IF;

  INSERT INTO dex.org_ident (sch, value, nid)
  SELECT v_sch, d.leaid, o.nid FROM newd d JOIN dex.org o ON o.entity_id = 'school:' || d.leaid
   ORDER BY d.leaid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 131 THEN RAISE EXCEPTION '0047: expected 131 org_ident rows, inserted %', n; END IF;

  CREATE TEMP TABLE made ON COMMIT DROP AS
  WITH ins AS (
    INSERT INTO dex.geo_unit (plan_id, unit_key, name, country, admin1, has_geom)
    SELECT CASE d.kind WHEN 'school_elementary' THEN 2 WHEN 'school_secondary' THEN 3 ELSE 4 END,
           d.leaid, d.name, 'us', d.admin1, false
      FROM newd d ORDER BY d.leaid
    RETURNING unit_id, plan_id, unit_key
  )
  SELECT i.unit_id, i.plan_id, i.unit_key, o.nid
    FROM ins i JOIN dex.org o ON o.entity_id = 'school:' || i.unit_key;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 131 THEN RAISE EXCEPTION '0047: expected 131 geo_unit rows, inserted %', n; END IF;

  INSERT INTO dex.org_area (nid, unit_id, role, src)
  SELECT nid, unit_id, 'primary', v_sid FROM made;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 131 THEN RAISE EXCEPTION '0047: expected 131 org_area rows, inserted %', n; END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', 'school:' || d.leaid, 'insert', NULL,
         jsonb_build_object('kind', d.kind, 'name', d.name, 'admin1', d.admin1, 'website', d.website),
         v_src, v_url, 'Missing CCD regular LEA (0047): CCD LEA 2024-25 LEAID ' || d.leaid || ', retrieved 2026-12-17'
    FROM newd d ORDER BY d.leaid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 131 THEN RAISE EXCEPTION '0047: expected 131 org ledger rows, inserted %', n; END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org_ident', 'school:' || d.leaid, 'insert', NULL,
         jsonb_build_object('scheme', 'nces_leaid', 'value', d.leaid),
         v_src, v_url, 'Missing CCD regular LEA (0047): nces_leaid from CCD LEA 2024-25'
    FROM newd d ORDER BY d.leaid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 131 THEN RAISE EXCEPTION '0047: expected 131 org_ident ledger rows, inserted %', n; END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'geo_unit', p.slug || ':' || m.unit_key, 'insert', NULL,
         jsonb_build_object('unit_id', m.unit_id, 'plan', p.slug, 'unit_key', m.unit_key, 'has_geom', false),
         v_src, v_url, 'Missing CCD regular LEA (0047): stub geo_unit for school:' || m.unit_key
    FROM made m JOIN dex.geo_plan p USING (plan_id);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 131 THEN RAISE EXCEPTION '0047: expected 131 geo_unit ledger rows, inserted %', n; END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org_area', 'school:' || m.unit_key, 'insert', NULL,
         jsonb_build_object('unit_id', m.unit_id, 'unit_key', m.unit_key, 'role', 'primary'),
         v_src, v_url, 'Missing CCD regular LEA (0047): primary area link'
    FROM made m;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 131 THEN RAISE EXCEPTION '0047: expected 131 org_area ledger rows, inserted %', n; END IF;

  SELECT count(*) INTO n_dist FROM dex.org WHERE entity_id LIKE 'school:%';
  IF n_dist <> 13441 THEN
    RAISE EXCEPTION '0047 after-check failed: % school districts, expected 13441', n_dist;
  END IF;
  IF EXISTS (SELECT 1 FROM newd d JOIN dex.org o ON o.entity_id = 'school:' || d.leaid
              WHERE NOT EXISTS (SELECT 1 FROM dex.org_ident i WHERE i.nid = o.nid AND i.sch = v_sch AND i.value = d.leaid)
                 OR NOT EXISTS (SELECT 1 FROM dex.org_area a WHERE a.nid = o.nid)) THEN
    RAISE EXCEPTION '0047 after-check failed: a new district lacks its identifier or area';
  END IF;
  IF EXISTS (SELECT 1 FROM dex.org_education WHERE icon_key IS NULL) THEN
    RAISE EXCEPTION '0047 after-check failed: NULL icon_key in dex.org_education';
  END IF;
END $$;

COMMIT;
