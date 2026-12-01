-- 151: TRAFIKVERKETS VÅT RÄKNAS SOM FUKT EFTER NEDERBÖRD I RADARN ELLER VID EN STATION (V8; DECISIONS #1009, kort #683).
-- Bengt 1/12: "ja jag och axel säger byt till v8 nu i alla system och förregistrea en kontrollläsning 22/12".
-- kandidat_regel() och ny_kandidat_regel() skapas om ur sql/146 ord för ord, med en ändring i båda: CTE:n regn tar också sträckorna
-- där en väderstation inom 15 km från någon av sträckans vägpunkter har haft regn eller snö (rain_sum_mm eller snow_wateq_mm över 0)
-- de senaste sex timmarna. Radarns sex timmar (#972) och radarvägen på 60 minuter står kvar, och storstäderna, som bara har radarn,
-- rörs inte. Utfallet 'uppehåll' är detsamma: Våt utan nederbörd i radarn och vid stationerna.
-- SKÄLET (läsningen av varianterna 1/12, DECISIONS #1008; Claudes rekommendation i bedömningen §4.2). Radarn ser inte lätt snö: 26/11
-- hade stationerna 1 561 stationstimmar med snö och radarn 16 våta sträckor. I de nya dagarna 27/11–1/12 tystade sql/146 alla 12
-- singelolyckor på Normalt, Våt under den gamla regeln. I A och B ihop fångade V8 26 av 39 mot 13, och den del V8 tystar låg på
-- 0,131 per miljon fordonskm mot basen 0,115.
-- PAREN (vat_stationspar). Varje sträcka och varje station inom 15 km från någon av sträckans vägpunkter, med avståndet till den
-- närmaste. vat_stationspar_bygg() bygger dem ur vagpunkt och weather_latest här, och när filen körs om. Läsningen 1/12 sållade först
-- med en ruta på 0,3 längdgrader, som norr om omkring 63° tappade par 12–15 km rakt i öster eller väster; här är rutan 0,6 grader, så
-- att 15 km gäller i hela landet. En ny station eller sträcka kommer med först när filen körs om.
-- DEN SNABBA REGELN (sql/080) härleds ur den här texten, och raderna den byter ut är orörda. Regeln ändras, så den snabba tiger
-- tills sql/080 och sql/081 körts om, och under tiden talar timvärdet (sql/121).
-- Kuvösens facitläsning (kuvos/facit-trv.ts, DECISIONS #593) räknar fortfarande Våt utan villkor. Skillnaden är #972 och det här beslutet.
-- ORDNINGEN: sql/151, sql/080 och sql/081 med DB-knappen (atgard=migrera), i den ordningen. TILLBAKA: kör om sql/146, sedan sql/080
-- och sql/081 (tabellen står kvar och läses inte). Returtypen är densamma, så CREATE OR REPLACE räcker och rättigheterna står kvar.
-- Idempotent.

CREATE TABLE IF NOT EXISTS vat_stationspar (
  segment_id  text NOT NULL,                              -- road_conditions / vagpunkt
  station_id  text NOT NULL,                              -- weather_latest
  km          real NOT NULL,                              -- to the nearest waypoint of the stretch
  PRIMARY KEY (segment_id, station_id)
);
CREATE INDEX IF NOT EXISTS vat_stationspar_station_idx ON vat_stationspar (station_id);

CREATE OR REPLACE FUNCTION vat_stationspar_bygg() RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE n integer;
BEGIN
  DELETE FROM vat_stationspar;
  INSERT INTO vat_stationspar (segment_id, station_id, km)
  SELECT v.segment_id, w.station_id, (min(ST_DistanceSphere(v.geom, w.geom)) / 1000)::real
  FROM vagpunkt v JOIN weather_latest w
    ON abs(ST_Y(w.geom) - v.lat) < 0.14 AND abs(ST_X(w.geom) - v.lon) < 0.6
   AND ST_DistanceSphere(v.geom, w.geom) <= 15000                                                  -- VAT_STATION_M
  GROUP BY v.segment_id, w.station_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
SELECT vat_stationspar_bygg();

CREATE OR REPLACE FUNCTION kandidat_regel()
RETURNS TABLE (punkt text, segment_id text, lon double precision, lat double precision, tid timestamptz, pb real,
               vat boolean, flackvis_vat boolean, radar_mmh numeric,
               veto_station text, veto_km real, veto_yta numeric, n_ank smallint, spr real, utfall text)
LANGUAGE sql STABLE AS $$
  WITH kall AS (
    SELECT l.punkt, v.segment_id, v.lon, v.lat, l.tid, l.pb, l.n_ank, l.spr, l.frys_min, v.geom
    FROM kandidat_live l JOIN vagpunkt v ON v.punkt = l.punkt
    WHERE l.tid = kandidat_timme() AND l.pb <= 0                                                     -- YTA_GRANS_C
    UNION ALL
    -- Storstädernas punkter (sql/089, DECISIONS #804): gruppen i segment_id, bara där brytaren för området och lagret är på, och
    -- tysta i marsfönstret (F33, regel B).
    SELECT l.punkt, s.grupp, s.lon, s.lat, l.tid, l.pb, l.n_ank, l.spr, l.frys_min, s.geom
    FROM kandidat_live l JOIN stadspunkt s ON s.punkt = l.punkt
    JOIN stadsbrytare b ON b.omrade = s.omrade AND b.lager = s.lager AND b.pa
    WHERE l.tid = (SELECT kandidat_timme())                                            -- en gång per körning (#813)
      AND l.pb <= 0                                                                                  -- YTA_GRANS_C
      AND NOT (s.lat < 62                                                                            -- STAD_MARS_LAT
               AND extract(month FROM l.tid AT TIME ZONE 'Europe/Stockholm') = 3                     -- STAD_MARS_MANAD
               AND extract(hour FROM l.tid AT TIME ZONE 'Europe/Stockholm') >= 10                    -- STAD_MARS_FRAN
               AND extract(hour FROM l.tid AT TIME ZONE 'Europe/Stockholm') < 16)                    -- STAD_MARS_TILL
  ),
  vaglag AS (
    SELECT rc.segment_id, 'Våt' = ANY (rc.condition_info) AS vat, 'fläckvis Våt' = ANY (rc.condition_info) AS flackvis
    FROM road_conditions rc WHERE NOT rc.deleted
  ),
  radar AS (
    SELECT r.segment_id, max(r.rate_mean_mmh) AS mmh FROM radar_precip r
    WHERE r.observed_at > now() - interval '60 minutes' GROUP BY r.segment_id                        -- RADAR_FONSTER_MIN
    UNION ALL
    -- Storstädernas grupper (sql/090): radarn är deras enda fukt.
    SELECT r.grupp, max(r.rate_mean_mmh) FROM radar_stad r
    WHERE r.observed_at > now() - interval '60 minutes' GROUP BY r.grupp                             -- RADAR_FONSTER_MIN
  ),
  -- Trafikverkets Våt räknas som fukt bara när radarn har visat nederbörd på sträckan de senaste sex timmarna (DECISIONS #972), eller
  -- när en väderstation inom 15 km från sträckan har haft regn eller snö lika länge (V8, DECISIONS #1009).
  regn AS (
    SELECT r.segment_id FROM radar_precip r
    WHERE r.observed_at > now() - interval '6 hours' AND r.rate_mean_mmh >= 0.1                     -- VAT_REGN_TIMMAR, RADAR_MMH
    GROUP BY r.segment_id
    UNION
    SELECT p.segment_id FROM vat_stationspar p
    WHERE p.station_id IN (SELECT w.station_id FROM weather_observations w
                           WHERE w.sample_time > now() - interval '6 hours' AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0))  -- VAT_STATION_TIMMAR
  ),
  karantan AS (
    SELECT w.station_id FROM weather_observations w
    WHERE w.sample_time > now() - interval '7 days' AND w.air_temp_c IS NOT NULL AND w.surface_temp_c < w.air_temp_c - 12
    GROUP BY w.station_id HAVING count(*) >= 3
  ),
  langsam AS (SELECT g.station_id FROM givarfel_dygn g WHERE g.senast > now() - interval '3 hours'),
  -- MATERIALIZED: läses inne i den laterala frågan nedan och ska räknas en gång, inte en gång per vägpunkt (läxan i #567).
  varma AS MATERIALIZED (
    SELECT DISTINCT ON (w.station_id) w.station_id, w.geom, w.surface_temp_c
    FROM weather_observations w
    WHERE w.sample_time > now() - interval '45 minutes' AND w.surface_temp_c > 2                    -- VETO_MIN, VETO_YTA_C
      AND (w.air_temp_c IS NULL OR w.surface_temp_c >= w.air_temp_c - 12)
      AND (w.air_temp_c IS NULL OR w.air_temp_c < 10 OR w.air_temp_c - w.surface_temp_c < 8)
      AND w.station_id NOT IN (SELECT station_id FROM karantan)
      AND w.station_id NOT IN (SELECT station_id FROM langsam)
    ORDER BY w.station_id, w.surface_temp_c DESC
  )
  SELECT k.punkt, k.segment_id, k.lon, k.lat, k.tid, k.pb,
         coalesce(g.vat, false), coalesce(g.flackvis, false), r.mmh,
         ve.station_id, ve.km, ve.yta, k.n_ank, k.spr,
         CASE WHEN ve.station_id IS NOT NULL THEN 'veto'
              WHEN NOT (coalesce(g.vat, false) OR coalesce(r.mmh, 0) >= 0.1) THEN 'torr'                -- RADAR_MMH
              WHEN coalesce(k.n_ank, 0) >= 2 AND k.frys_min >= 0.45 THEN 'spridning'                     -- FRYS_MINORITET_Y (#800)
              WHEN coalesce(r.mmh, 0) < 0.1 AND rg.segment_id IS NULL THEN 'uppehåll'                    -- RADAR_MMH, Våt utan regn (#972)
              ELSE 'varnar' END
  FROM kall k
  LEFT JOIN vaglag g ON g.segment_id = k.segment_id
  LEFT JOIN radar r ON r.segment_id = k.segment_id
  LEFT JOIN regn rg ON rg.segment_id = k.segment_id
  LEFT JOIN LATERAL (
    SELECT s.station_id, (ST_Distance(s.geom::geography, k.geom::geography) / 1000)::real AS km, s.surface_temp_c AS yta
    FROM varma s WHERE ST_DWithin(s.geom::geography, k.geom::geography, 15000)                      -- VETO_KM
    ORDER BY ST_Distance(s.geom::geography, k.geom::geography) LIMIT 1
  ) ve ON true
$$;
COMMENT ON FUNCTION kandidat_regel() IS 'Kandidatens regel (DECISIONS #562–#575, R #725): yta ≤ 0, fukt (radar ≥ 0,1 mm/h på 60 min, eller Våt med radar ≥ 0,1 mm/h på sträckan eller regn eller snö vid en station inom 15 km de senaste 6 h, sql/146 och sql/151, #972 och #1009; Våt utan det heter uppehåll), veto inom 15 km över +2 °C på 45 min, spridningsspärren F1 (minoritetens viktandel kring noll ≥ 0,45 där minst två ankare bidrar, #800), färsk och fullständig. Storstädernas punkter (sql/091, #804) med påslagen brytare, gruppen som sträcka, radarn ur radar_stad som enda fukt och tysta kl. 10–16 svensk tid i mars söder om 62°. Bara service-rollen.';

CREATE OR REPLACE FUNCTION ny_kandidat_regel()
RETURNS TABLE (punkt text, segment_id text, lon double precision, lat double precision, tid timestamptz, pb real,
               vat boolean, flackvis_vat boolean, radar_mmh numeric,
               veto_station text, veto_km real, veto_yta numeric, n_ank smallint, spr real, utfall text)
LANGUAGE sql STABLE AS $$
  WITH kall AS (
    SELECT l.punkt, v.segment_id, v.lon, v.lat, l.tid, l.pb, l.n_ank, l.spr, l.frys_min, v.geom
    FROM ny_kandidat_live l JOIN vagpunkt v ON v.punkt = l.punkt
    WHERE l.tid = ny_kandidat_timme() AND l.pb <= 0                                                     -- YTA_GRANS_C
    UNION ALL
    -- Storstädernas punkter (sql/089, DECISIONS #804): gruppen i segment_id, bara där brytaren för området och lagret är på, och
    -- tysta i marsfönstret (F33, regel B).
    SELECT l.punkt, s.grupp, s.lon, s.lat, l.tid, l.pb, l.n_ank, l.spr, l.frys_min, s.geom
    FROM ny_kandidat_live l JOIN stadspunkt s ON s.punkt = l.punkt
    JOIN stadsbrytare b ON b.omrade = s.omrade AND b.lager = s.lager AND b.pa
    WHERE l.tid = (SELECT ny_kandidat_timme())                                            -- en gång per körning (#813)
      AND l.pb <= 0                                                                                  -- YTA_GRANS_C
      AND NOT (s.lat < 62                                                                            -- STAD_MARS_LAT
               AND extract(month FROM l.tid AT TIME ZONE 'Europe/Stockholm') = 3                     -- STAD_MARS_MANAD
               AND extract(hour FROM l.tid AT TIME ZONE 'Europe/Stockholm') >= 10                    -- STAD_MARS_FRAN
               AND extract(hour FROM l.tid AT TIME ZONE 'Europe/Stockholm') < 16)                    -- STAD_MARS_TILL
  ),
  vaglag AS (
    SELECT rc.segment_id, 'Våt' = ANY (rc.condition_info) AS vat, 'fläckvis Våt' = ANY (rc.condition_info) AS flackvis
    FROM road_conditions rc WHERE NOT rc.deleted
  ),
  radar AS (
    SELECT r.segment_id, max(r.rate_mean_mmh) AS mmh FROM radar_precip r
    WHERE r.observed_at > now() - interval '60 minutes' GROUP BY r.segment_id                        -- RADAR_FONSTER_MIN
    UNION ALL
    -- Storstädernas grupper (sql/090): radarn är deras enda fukt.
    SELECT r.grupp, max(r.rate_mean_mmh) FROM radar_stad r
    WHERE r.observed_at > now() - interval '60 minutes' GROUP BY r.grupp                             -- RADAR_FONSTER_MIN
  ),
  -- Trafikverkets Våt räknas som fukt bara när radarn har visat nederbörd på sträckan de senaste sex timmarna (DECISIONS #972), eller
  -- när en väderstation inom 15 km från sträckan har haft regn eller snö lika länge (V8, DECISIONS #1009).
  regn AS (
    SELECT r.segment_id FROM radar_precip r
    WHERE r.observed_at > now() - interval '6 hours' AND r.rate_mean_mmh >= 0.1                     -- VAT_REGN_TIMMAR, RADAR_MMH
    GROUP BY r.segment_id
    UNION
    SELECT p.segment_id FROM vat_stationspar p
    WHERE p.station_id IN (SELECT w.station_id FROM weather_observations w
                           WHERE w.sample_time > now() - interval '6 hours' AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0))  -- VAT_STATION_TIMMAR
  ),
  karantan AS (
    SELECT w.station_id FROM weather_observations w
    WHERE w.sample_time > now() - interval '7 days' AND w.air_temp_c IS NOT NULL AND w.surface_temp_c < w.air_temp_c - 12
    GROUP BY w.station_id HAVING count(*) >= 3
  ),
  langsam AS (SELECT g.station_id FROM givarfel_dygn g WHERE g.senast > now() - interval '3 hours'),
  -- MATERIALIZED: läses inne i den laterala frågan nedan och ska räknas en gång, inte en gång per vägpunkt (läxan i #567).
  varma AS MATERIALIZED (
    SELECT DISTINCT ON (w.station_id) w.station_id, w.geom, w.surface_temp_c
    FROM weather_observations w
    WHERE w.sample_time > now() - interval '45 minutes' AND w.surface_temp_c > 2                    -- VETO_MIN, VETO_YTA_C
      AND (w.air_temp_c IS NULL OR w.surface_temp_c >= w.air_temp_c - 12)
      AND (w.air_temp_c IS NULL OR w.air_temp_c < 10 OR w.air_temp_c - w.surface_temp_c < 8)
      AND w.station_id NOT IN (SELECT station_id FROM karantan)
      AND w.station_id NOT IN (SELECT station_id FROM langsam)
    ORDER BY w.station_id, w.surface_temp_c DESC
  )
  SELECT k.punkt, k.segment_id, k.lon, k.lat, k.tid, k.pb,
         coalesce(g.vat, false), coalesce(g.flackvis, false), r.mmh,
         ve.station_id, ve.km, ve.yta, k.n_ank, k.spr,
         CASE WHEN ve.station_id IS NOT NULL THEN 'veto'
              WHEN NOT (coalesce(g.vat, false) OR coalesce(r.mmh, 0) >= 0.1) THEN 'torr'                -- RADAR_MMH
              WHEN coalesce(k.n_ank, 0) >= 2 AND k.frys_min >= 0.45 THEN 'spridning'                     -- FRYS_MINORITET_Y (#800)
              WHEN coalesce(r.mmh, 0) < 0.1 AND rg.segment_id IS NULL THEN 'uppehåll'                    -- RADAR_MMH, Våt utan regn (#972)
              ELSE 'varnar' END
  FROM kall k
  LEFT JOIN vaglag g ON g.segment_id = k.segment_id
  LEFT JOIN radar r ON r.segment_id = k.segment_id
  LEFT JOIN regn rg ON rg.segment_id = k.segment_id
  LEFT JOIN LATERAL (
    SELECT s.station_id, (ST_Distance(s.geom::geography, k.geom::geography) / 1000)::real AS km, s.surface_temp_c AS yta
    FROM varma s WHERE ST_DWithin(s.geom::geography, k.geom::geography, 15000)                      -- VETO_KM
    ORDER BY ST_Distance(s.geom::geography, k.geom::geography) LIMIT 1
  ) ve ON true
$$;
COMMENT ON FUNCTION ny_kandidat_regel() IS 'Den nya kandidatens regel (sql/068, ersättningsregeln §4): den frystas regel i sql/151 ord för ord på ny_kandidat_live, med storstädernas punkter (#804). Talar genom talande_regel() (sql/070). Bara service-rollen.';

-- Rättigheterna för tabellen och byggfunktionen. Låst dubbelt (CLAUDE.md): RLS utan policy och REVOKE, vaktat på rollerna (CI:s
-- PostGIS har dem inte). Regelfunktionerna behåller sina rättigheter (CREATE OR REPLACE).
ALTER TABLE vat_stationspar ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE vat_stationspar FROM PUBLIC;
REVOKE ALL ON FUNCTION vat_stationspar_bygg() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE vat_stationspar FROM anon;
    REVOKE ALL ON FUNCTION vat_stationspar_bygg() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE vat_stationspar FROM authenticated;
    REVOKE ALL ON FUNCTION vat_stationspar_bygg() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE vat_stationspar TO service_role;
    GRANT EXECUTE ON FUNCTION vat_stationspar_bygg() TO service_role;
  END IF;
END $$;
