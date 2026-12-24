-- check_us_disincorporated_cdps.sql (read-only).
-- Counts the 6 verified disincorporated places that are NOT closed with their
-- official Census BAS valid_to. Expect before: 6. Expect after: 0.
WITH t (entity_id, valid_to) AS (VALUES
  ('muni:place:2981430', DATE '2016-09-12'),  -- Zalma CDP, MO
  ('muni:place:2920566', DATE '2018-03-15'),  -- Dutchtown CDP, MO
  ('muni:place:3010375', DATE '2018-04-16'),  -- Browning CDP, MT
  ('muni:place:3968196', DATE '2022-03-23'),  -- Rome CDP, OH
  ('muni:place:3626880', DATE '2023-12-31'),  -- Fort Johnson CDP, NY
  ('muni:place:1965550', DATE '2024-06-14'))  -- Randalia CDP, IA
SELECT
  count(*) AS targets_found,
  count(*) FILTER (WHERE o.valid_to IS DISTINCT FROM t.valid_to) AS not_closed_with_official_date,
  count(*) FILTER (WHERE o.valid_to = t.valid_to) AS closed_with_official_date,
  (SELECT count(*) FROM dex.org o2 JOIN dex.kind k ON k.kid = o2.kid
    WHERE k.kind = 'municipality' AND o2.country = 'us' AND o2.valid_to IS NOT NULL) AS us_municipalities_closed_total
FROM t LEFT JOIN dex.org o ON o.entity_id = t.entity_id;
