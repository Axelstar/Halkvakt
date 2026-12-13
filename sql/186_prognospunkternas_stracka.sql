-- 186: PROGNOSPUNKTERNAS STRÄCKA (DECISIONS #1119, kort #718, körlistan B27).
-- Bengt 13/12: "Ja bygg rättning och vakt".
-- FELET. Kandidatens punkter (vagpunkt, sql/055) bär den sträcka de låg på när listan skrevs. Trafikverket delade om vägar 3/12, och
-- sträckornas id följde med den ena biten. Läst 13/12 (DB-knappen 49100629604 och 49101318639): 114 av 12 960 punkter låg mer än
-- 300 m från sin sträckas linje, som längst 99 km. Regeln läser Våt, radarn och stationerna per sträcka, så de punkterna fick väta
-- från en annan väg. Punktens yta räknas vid punktens eget läge och var aldrig fel.
-- VAD FILEN GÖR. vagpunkt_avvikelser() ger punkterna som ligger mer än 300 m från sin sträckas linje (eller vars sträcka är borta)
-- och sträckan de hör till i dag: den närmaste, men samma vägnummer går före inom 300 m, så att en korsande väg inte tar punkten.
-- 300 m är kartans gräns för att rita punktens bit (KANDIDAT_BITAR_SQL i publish/map-core.ts). vagpunkt_koppla() flyttar punkterna
-- dit och bygger om stationsparen (sql/151). Den vägrar när mer än 5 % av punkterna avviker: då är väglaget trasigt, inte punkterna.
-- VAKTEN. Vakthunden läser vagpunkt_avvikelser() varje timme och öppnar ett ärende med etiketten strackvakt. Åtgärden är att köra om
-- den här filen med DB-knappen (atgard=migrera).
-- TILLBAKA: kör om sql/055, som skriver listans sträckor, och sedan sql/151, sql/158, sql/080 och sql/081. Idempotent.

CREATE OR REPLACE FUNCTION vagpunkt_avvikelser()
RETURNS TABLE (punkt text, fran text, till text, egen_m double precision, ny_m double precision)
LANGUAGE sql STABLE AS $$
  SELECT v.punkt, v.segment_id, n.segment_id, ST_Distance(v.geom::geography, r.geom::geography), n.m
  FROM vagpunkt v
  LEFT JOIN road_conditions r ON r.segment_id = v.segment_id AND NOT r.deleted
  CROSS JOIN LATERAL (
    -- De tio närmaste i grader, sedan rätt avstånd: en longitudgrad är kortare än en latitudgrad.
    SELECT c.segment_id, c.m
    FROM (SELECT rc.segment_id, rc.road_number, ST_Distance(rc.geom::geography, v.geom::geography) AS m
          FROM road_conditions rc WHERE NOT rc.deleted AND rc.geom IS NOT NULL
          ORDER BY rc.geom <-> v.geom LIMIT 10) c
    ORDER BY (c.m <= 300 AND c.road_number IS NOT DISTINCT FROM r.road_number) DESC, c.m                 -- STRACKA_M
    LIMIT 1) n
  WHERE (r.geom IS NULL OR NOT ST_DWithin(v.geom::geography, r.geom::geography, 300))                  -- STRACKA_M
    AND n.segment_id <> v.segment_id
$$;
COMMENT ON FUNCTION vagpunkt_avvikelser() IS 'Kandidatens punkter som ligger mer än 300 m från sin sträckas linje, och sträckan de hör till i dag (DECISIONS #1119). Läses av vakthundens sträckvakt och vagpunkt_koppla(). Bara service-rollen.';

CREATE OR REPLACE FUNCTION vagpunkt_koppla() RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE
  n integer;
  alla integer;
BEGIN
  SELECT count(*) INTO alla FROM vagpunkt;
  SELECT count(*) INTO n FROM vagpunkt_avvikelser();
  IF n > 0.05 * alla THEN                                                                              -- KOPPLA_TAK
    RAISE EXCEPTION 'vagpunkt_koppla: % av % punkter avviker, mer än 5 %%. Väglagets sträckor ser trasiga ut, och inget är ändrat.', n, alla;
  END IF;
  IF n > 0 THEN
    UPDATE vagpunkt v SET segment_id = a.till FROM vagpunkt_avvikelser() a WHERE a.punkt = v.punkt;
    PERFORM vat_stationspar_bygg();
  END IF;
  RETURN n;
END $$;
COMMENT ON FUNCTION vagpunkt_koppla() IS 'Flyttar punkterna ur vagpunkt_avvikelser() till sin sträcka i dag och bygger om stationsparen (DECISIONS #1119). Ger antalet flyttade. Bara service-rollen.';

-- Låst som sql/151, vaktat på rollerna (CI:s PostGIS har dem inte).
REVOKE ALL ON FUNCTION vagpunkt_avvikelser() FROM PUBLIC;
REVOKE ALL ON FUNCTION vagpunkt_koppla() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION vagpunkt_avvikelser() FROM anon;
    REVOKE ALL ON FUNCTION vagpunkt_koppla() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION vagpunkt_avvikelser() FROM authenticated;
    REVOKE ALL ON FUNCTION vagpunkt_koppla() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION vagpunkt_avvikelser() TO service_role;
    GRANT EXECUTE ON FUNCTION vagpunkt_koppla() TO service_role;
  END IF;
END $$;

SELECT vagpunkt_koppla();
