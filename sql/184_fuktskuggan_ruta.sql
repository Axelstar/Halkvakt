-- 184: FUKTSKUGGAN I STORSTÄDERNA RÄKNAR SNABBARE, MED SAMMA SVAR (DECISIONS #1117).
-- Bengt 13/12 sa ja till förslaget samma dag.
-- ny_kandidat_logga_fuktskugga() skapas om ur sql/152 ord för ord, med tre ändringar som inte rör något villkor:
--   1. den närmaste giltiga stationen (K1) och S6 prövar först att stationen ligger inom 0,14 latitudgrader och 0,6 longitudgrader från
--      punkten, och räknar avståndet på jordellipsoiden bara för dem. Det är rutan i sql/158 (DECISIONS #1057), som rymmer 15 km i hela
--      landet;
--   2. de tre frågorna per punkt mot väglaget (finns en sträcka, Våt, Våt med V8) blir en, med ett plant avstånd genom indexet först;
--   3. delfrågorna dagg, regn och v8 blir MATERIALIZED, så att de räknas en gång vilken plan databasen än väljer (läxan i #567).
-- SKÄLET. Steget i ny-kandidat-timme har fallit på databasens tidsgräns sedan 3/12, också med 270 s (PR #2233), och en timme som faller
-- kan inte räknas i efterhand (sql/152). Planen läst i drift 13/12 (DB-knappen, bara läsning, 49080001755): 47 s, varav den närmaste
-- stationen 27 s och väglagets tre frågor 13 s. Varför samma fråga ibland tar över 270 s är inte bekräftat.
-- EN SKUGGA, ALDRIG EN RÖST: ingen regelfunktion ändras, bara skuggans egna två tabeller skrivs, och förregistreringens varianter
-- (halkvakt-kuvos) är desamma.
-- ORDNINGEN: efter sql/152. TILLBAKA: kör om sql/152. Returtypen är densamma, så CREATE OR REPLACE räcker och rättigheterna står kvar.
-- Idempotent.

CREATE OR REPLACE FUNCTION ny_kandidat_logga_fuktskugga() RETURNS text
LANGUAGE plpgsql SET search_path = public, extensions SET TimeZone = 'UTC' AS $$
DECLARE t timestamptz; b text[]; n int := 0;
BEGIN
  SELECT coalesce(array_agg(x.omrade || '/' || x.lager ORDER BY x.omrade, x.lager) FILTER (WHERE x.pa), '{}') INTO b FROM stadsbrytare x;
  t := ny_kandidat_timme();
  IF cardinality(b) = 0 THEN
    INSERT INTO ny_kandidat_fuktskugga_stad_korning (observed_at, status, brytare) VALUES (t, 'av', b);
    RETURN 'brytarna av';
  END IF;
  IF t IS NULL THEN
    INSERT INTO ny_kandidat_fuktskugga_stad_korning (observed_at, status, brytare)
      VALUES ((SELECT max(l.tid) FROM ny_kandidat_live l WHERE l.tid <= now()), 'tyst', b);
    RETURN 'tyst';
  END IF;
  WITH r AS (
    -- The rule's city rows at e, as the city log reads them (sql/096), without veto. F1 again for every row, the dry ones too.
    SELECT x.punkt, x.segment_id AS grupp, x.tid, s.omrade, s.lager, s.geom,
           coalesce(x.radar_mmh, 0) >= 0.1 AS r0,                                                       -- RADAR_MMH
           (coalesce(x.n_ank, 0) >= 2 AND l.frys_min >= 0.45) IS TRUE AS f1                             -- FRYS_MINORITET_Y (#800)
    FROM ny_kandidat_regel() x
    JOIN stadspunkt s ON s.punkt = x.punkt
    LEFT JOIN ny_kandidat_live l ON l.tid = x.tid AND l.punkt = x.punkt
    WHERE x.punkt ~ '^[BC][0-9]{5}$' AND x.utfall <> 'veto'                                             -- the city points (sql/089)
  ),
  -- Grind A's population at e: each station's latest valid row in (e - 30 min, e]. MATERIALIZED: read in the lateral below and
  -- counted once, not once per point (the lesson in #567).
  giltiga AS MATERIALIZED (
    SELECT DISTINCT ON (w.station_id) w.station_id, w.geom, ST_X(w.geom) AS lon, ST_Y(w.geom) AS lat,
           w.surface_temp_c AS yta, w.dewpoint_c AS dagg,
           w.dewpoint_c BETWEEN -50 AND 30                                                              -- DAGG_SPANN
             AS dagg_i_spann
    FROM weather_observations w
    WHERE w.sample_time > now() - interval '30 minutes' AND w.sample_time <= now()
      AND w.station_id !~ '^\d{3,4}100$'                                                                -- FJARRYTA
      AND w.air_temp_c IS NOT NULL
      AND w.surface_temp_c BETWEEN -60 AND 60                                                           -- SPANN surface_temp_c
      AND w.surface_temp_c >= w.air_temp_c - 12
      AND (w.air_temp_c < 10 OR w.air_temp_c - w.surface_temp_c < 8)
      AND (SELECT count(*) FROM weather_observations k WHERE k.station_id = w.station_id
             AND k.sample_time <= w.sample_time AND k.sample_time > w.sample_time - interval '7 days'
             AND k.air_temp_c IS NOT NULL AND k.surface_temp_c < k.air_temp_c - 12) < 3
      AND NOT EXISTS (SELECT 1 FROM givarfel_dygn g WHERE g.station_id = w.station_id
                        AND g.dag = (w.sample_time AT TIME ZONE 'UTC')::date)
    ORDER BY w.station_id, w.sample_time DESC
  ),
  -- M-dagg (#908; F75 §2.5 point 4): MET's rows of the U hours up to the candidate's hour, each with the candidate's value of the same
  -- hour (ny_kandidat_live holds the rule's value of the hour, sql/094). A point has a value only when every one of the U hours has
  -- both, and MET's humidity of the candidate's hour decides with them. Read once for all points, by the tables' keys.
  dagg AS MATERIALIZED (
    SELECT m.punkt, h.tid, count(*) AS timmar,
           count(*) FILTER (WHERE l.pb <= m.met_td_c + 0) AS vid_dagg,                                    -- DAGG_M
           max(m.rh2m) FILTER (WHERE m.tid = h.tid) AS rh
    FROM (SELECT DISTINCT r.tid FROM r) h
    JOIN ny_kandidat_met_stad m ON m.tid > h.tid - interval '2 hours' AND m.tid <= h.tid                -- DAGG_U
    JOIN ny_kandidat_live l ON l.tid = m.tid AND l.punkt = m.punkt
    WHERE l.pb IS NOT NULL AND m.met_td_c IS NOT NULL AND m.rh2m IS NOT NULL
    GROUP BY m.punkt, h.tid
  ),
  -- S-1h … S-4h (#908; F75 §2.5 point 5): the group's radar at least 0.1 mm/h at some time in (e - N h, e]. radar_stad only has rows
  -- with rain (sql/090) and keeps two days, so a group without a row has had no rain in the windows.
  regn AS MATERIALIZED (
    SELECT rs.grupp,
           bool_or(rs.observed_at > now() - interval '1 hour') AS s1h,                                  -- S_TIMMAR
           bool_or(rs.observed_at > now() - interval '2 hours') AS s2h,                                 -- S_TIMMAR
           bool_or(rs.observed_at > now() - interval '3 hours') AS s3h,                                 -- S_TIMMAR
           bool_or(rs.observed_at > now() - interval '4 hours') AS s4h                                  -- S_TIMMAR
    FROM radar_stad rs
    WHERE rs.rate_mean_mmh >= 0.1 AND rs.observed_at <= now()                                           -- RADAR_MMH
    GROUP BY rs.grupp
  ),
  -- K2a-V8 (halkvakt-kuvos F95, förregistreringen §15 punkt 3): sträckorna där Våt räknas som fukt i kandidatens regel sedan 1/12
  -- (V8, sql/151): radarn på sträckan, eller en station inom 15 km från sträckan (vat_stationspar) med regn eller snö, de senaste sex
  -- timmarna. Raderna är sql/151:s, ord för ord.
  v8 AS MATERIALIZED (
    SELECT r.segment_id FROM radar_precip r
    WHERE r.observed_at > now() - interval '6 hours' AND r.rate_mean_mmh >= 0.1                     -- VAT_REGN_TIMMAR, RADAR_MMH
    GROUP BY r.segment_id
    UNION
    SELECT p.segment_id FROM vat_stationspar p
    WHERE p.station_id IN (SELECT w.station_id FROM weather_observations w
                           WHERE w.sample_time > now() - interval '6 hours' AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0))  -- VAT_STATION_TIMMAR
  ),
  -- S6 (F95, bredvid): stationerna med regn eller snö de senaste sex timmarna, med sitt läge. MATERIALIZED: läses i den laterala
  -- frågan per punkt och räknas en gång (läxan i #567).
  s6 AS MATERIALIZED (
    SELECT DISTINCT ON (w.station_id) w.station_id, w.geom, ST_X(w.geom) AS lon, ST_Y(w.geom) AS lat
    FROM weather_observations w
    WHERE w.sample_time > now() - interval '6 hours' AND w.sample_time <= now()                         -- S6_TIMMAR
      AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0)
    ORDER BY w.station_id, w.sample_time DESC
  ),
  k AS (
    SELECT p.grupp, p.tid, p.omrade, p.lager, p.r0,
           g.station_id IS NULL AS k1_utan,
           coalesce(g.yta <= 0 AND g.yta <= g.dagg AND g.dagg_i_spann
                    AND g.yta - g.dagg >= -5, false) AS k1_rim,                                         -- DAGG_VAKT_C
           -- G-rim (#908) is k1_rim. A valid neighbour whose row has no dew point inside the span gives no value (F75 §2.5 point 3).
           g.station_id IS NOT NULL AND g.dagg_i_spann IS NOT TRUE AS g_rim_utan,
           EXISTS (SELECT 1 FROM weather_observations w WHERE w.station_id = g.station_id
                     AND w.sample_time > now() - interval '60 minutes' AND w.sample_time <= now()
                     AND w.precipitation IN ('rain', 'freezing_rain', 'snow', 'sleet')) AS k1_nb,         -- NEDERBORD
           coalesce(vl.finns, false) AS k2a_finns, coalesce(vl.vat, false) AS k2a, coalesce(vl.vat_v8, false) AS k2a_v8,
           EXISTS (SELECT 1 FROM s6 x WHERE abs(x.lat - ST_Y(p.geom)) < 0.14 AND abs(x.lon - ST_X(p.geom)) < 0.6    -- rutan (sql/158)
                     AND ST_DWithin(x.geom::geography, p.geom::geography, 15000)) AS s6,                  -- VAT_STATION_M
           coalesce(d.timmar, 0) = 2 AS dagg_finns,                                                     -- DAGG_U
           coalesce(d.vid_dagg = d.timmar AND d.rh >= 0.9, false) AS dagg_under,                           -- DAGG_H
           coalesce(s.s1h, false) AS s1h, coalesce(s.s2h, false) AS s2h, coalesce(s.s3h, false) AS s3h, coalesce(s.s4h, false) AS s4h
    FROM r p
    LEFT JOIN dagg d ON d.punkt = p.punkt AND d.tid = p.tid
    LEFT JOIN regn s ON s.grupp = p.grupp
    LEFT JOIN LATERAL (
      SELECT x.station_id, x.yta, x.dagg, x.dagg_i_spann FROM giltiga x
      WHERE abs(x.lat - ST_Y(p.geom)) < 0.14 AND abs(x.lon - ST_X(p.geom)) < 0.6                          -- rutan (sql/158)
        AND ST_DWithin(x.geom::geography, p.geom::geography, 15 * 1000)                                 -- K1_KM
      ORDER BY ST_Distance(x.geom::geography, p.geom::geography), x.station_id
      LIMIT 1
    ) g ON true
    -- K2a and K2a-V8 in one pass over the stretches within 2 km. The flat distance goes first, through the index on geom: 2 km is at
    -- most 0.0504 degrees in Sweden (a degree of longitude at 69.1° N), so 0.06 only sorts out stretches that are too far away.
    LEFT JOIN LATERAL (
      SELECT true AS finns, bool_or('Våt' = ANY (rc.condition_info)) AS vat,
             bool_or('Våt' = ANY (rc.condition_info) AND rc.segment_id IN (SELECT v8.segment_id FROM v8)) AS vat_v8
      FROM road_conditions rc
      WHERE NOT rc.deleted AND ST_DWithin(rc.geom, p.geom, 0.06)
        AND ST_DWithin(rc.geom::geography, p.geom::geography, 2000)                                      -- PAR_M
      HAVING count(*) > 0
    ) vl ON true
    WHERE NOT p.f1
  ),
  f1 AS (SELECT r.grupp, r.tid, count(*) FILTER (WHERE r.r0) AS n FROM r WHERE r.f1 GROUP BY r.grupp, r.tid),
  ins AS (
    INSERT INTO ny_kandidat_fuktskugga_stad (grupp, observed_at, omrade, lager, p0_punkter, r0_punkter, r0_f1_punkter,
                                             k1_punkter, k1_nb_punkter, k1_rim_punkter, k1_utan_varde, k2a_punkter, k2a_utan_varde,
                                             g_rim_utan_varde, m_dagg_punkter, m_dagg_utan_varde,
                                             s1h_punkter, s2h_punkter, s3h_punkter, s4h_punkter, c7_alla_punkter,
                                             k2a_v8_punkter, s6_punkter)
    SELECT k.grupp, k.tid, k.omrade, k.lager, count(*), count(*) FILTER (WHERE k.r0), coalesce(max(f.n), 0),
           count(*) FILTER (WHERE k.r0 OR k.k1_nb OR k.k1_rim),
           count(*) FILTER (WHERE k.r0 OR k.k1_nb),
           count(*) FILTER (WHERE k.r0 OR k.k1_rim),
           count(*) FILTER (WHERE k.k1_utan),
           count(*) FILTER (WHERE k.r0 OR k.k2a),
           count(*) FILTER (WHERE NOT k.k2a_finns),
           count(*) FILTER (WHERE k.g_rim_utan),
           count(*) FILTER (WHERE k.r0 OR (k.dagg_finns AND k.dagg_under)),
           count(*) FILTER (WHERE NOT k.dagg_finns),
           count(*) FILTER (WHERE k.r0 OR k.s1h),
           count(*) FILTER (WHERE k.r0 OR k.s2h),
           count(*) FILTER (WHERE k.r0 OR k.s3h),
           count(*) FILTER (WHERE k.r0 OR k.s4h),
           count(*) FILTER (WHERE k.r0 OR k.k1_rim OR (k.dagg_finns AND k.dagg_under) OR k.s3h),
           count(*) FILTER (WHERE k.r0 OR k.k2a_v8),
           count(*) FILTER (WHERE k.r0 OR k.s6)
    FROM k LEFT JOIN f1 f ON f.grupp = k.grupp AND f.tid = k.tid
    GROUP BY k.grupp, k.tid, k.omrade, k.lager
    ON CONFLICT (grupp, observed_at) DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO n FROM ins;
  INSERT INTO ny_kandidat_fuktskugga_stad_korning (observed_at, status, brytare, p0_grupper) VALUES (t, 'räknad', b, n);
  DELETE FROM ny_kandidat_fuktskugga_stad WHERE observed_at < now() - interval '14 days';
  DELETE FROM ny_kandidat_fuktskugga_stad_korning WHERE korning < now() - interval '14 days';
  RETURN 'klart';
END $$;
COMMENT ON FUNCTION ny_kandidat_logga_fuktskugga() IS 'The moisture shadow in the cities (sql/127, sql/152 and sql/184, DECISIONS #907, #908, #1011 and #1117): reads the rule at its own now() and writes its two tables. Answers klart, tyst or brytarna av. Service role only.';

-- The rights stay with CREATE OR REPLACE: only the service role (sql/127).
