-- 163: SMÅVÄGSRÖSTEN FÅR STATIONERNAS NEDERBÖRD SOM EN TREDJE FUKT, BAKOM EN EGEN BRYTARE SOM BYGGS AV (DECISIONS #1079, kort #714;
-- halkvakt-kuvos F95 och F101). Bengt 8/12, för sig och Axel: "jag vill att vi jobbar fram så att vi kan slå på den så fort som
-- möjligt", och "bygg på men vi slår inte på förrän bakåttestet kommit".
--
-- I DAG varnar en småvägspunkt när regel D säger fryser och det finns fukt: den strängare N3 (prognosens nederbörd) eller radarn i
-- punktens bit (sql/105). STATIONSFUKTEN är en tredje fukt med V8:s definition (sql/151, DECISIONS #1009): en väderstation inom 15 km
-- från punkten har haft regn eller snö (rain_sum_mm eller snow_wateq_mm över 0) de senaste sex timmarna.
-- BRYTAREN smavag_stationsbrytare har en rad och byggs AV. Med brytaren av ger smavag_stationsfukt() inga punkter, regeln räknar som
-- sql/105 och stationerna läses inte alls (villkoret på brytaren prövas en gång, före tabellerna). Den slås på med sql/165 och av
-- med sql/166, med DB-knappen på Bengts och Axels ord. Gruppernas brytare (smavagsbrytare, sql/103) rörs inte: de avgör fortfarande
-- om en punkt får tala, den här bara om stationerna räknas som fukt.
-- PAREN (smavag_stationspar). Varje småvägspunkt och varje station inom 15 km. smavag_stationspar_bygg() bygger dem ur smavagspunkt
-- och weather_latest här, när filen körs om, och när punktlistan laddas (ingest/smavagspunkter-db.ts). Rutan är V8:s, 0,6 längdgrader
-- och 0,14 latitudgrader, så att 15 km gäller i hela landet (sql/151); här väljer den med punkternas index. En ny station kommer med
-- först när paren byggs om.
-- smavag_stationsfukt(): punkterna med stationsfukt just nu, tom med brytaren av. Regeln läser den, och underlaget läser den bredvid
-- regeln, så att varje varnande punkt i underlaget bär vad som väckte den: prognosen (ned), radarn (radar_mmh) eller stationen.
-- smavag_regel() skapas om ur sql/105 ord för ord, med en ändring: punkten varnar också när den står i smavag_stationsfukt().
-- Returtypen är densamma, så CREATE OR REPLACE räcker och rättigheterna står kvar. smavag_talar() och smavag_timme() rörs inte.
-- Funktionerna anropas en gång per publicering eller skuggvarv, inte per rad i en stor sats. De är därför LANGUAGE sql utan SET
-- (CLAUDE.md, #783 och #784). Tidsåtgången prövas i full skala i integrationsprovet (#1079 SS7), med brytaren på och av.
-- Olycksfacits lager för småvägsrösten följer regeln i sql/164.
-- Ingen förardata. Ingenting raderas. Idempotent. service_role får sina rättigheter i samma fil (DECISIONS #653).
-- ORDNINGEN: efter sql/105 och sql/151; sedan sql/164. TILLBAKA: kör sql/166 (brytaren av), sedan sql/105 (regeln utan stationerna);
-- tabellerna och smavag_stationsfukt() kan stå.

CREATE TABLE IF NOT EXISTS smavag_stationspar (
  punkt       text NOT NULL,                              -- smavagspunkt
  station_id  text NOT NULL,                              -- weather_latest
  PRIMARY KEY (punkt, station_id)
);
CREATE INDEX IF NOT EXISTS smavag_stationspar_station_idx ON smavag_stationspar (station_id);

CREATE TABLE IF NOT EXISTS smavag_stationsbrytare (
  id         boolean PRIMARY KEY DEFAULT true CHECK (id),   -- one row
  pa         boolean NOT NULL DEFAULT false,
  andrad_at  timestamptz NOT NULL DEFAULT now(),
  skal       text NOT NULL DEFAULT 'byggt avstängt (DECISIONS #1079)'
);
INSERT INTO smavag_stationsbrytare (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION smavag_stationspar_bygg() RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE n integer;
BEGIN
  DELETE FROM smavag_stationspar;
  INSERT INTO smavag_stationspar (punkt, station_id)
  SELECT p.punkt, w.station_id
  FROM weather_latest w JOIN smavagspunkt p
    ON p.geom && ST_Expand(w.geom, 0.6, 0.14)                                                      -- VAT_STATION_RUTA
   AND ST_DistanceSphere(p.geom, w.geom) <= 15000;                                                 -- VAT_STATION_M
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
-- PERFORM, inte SELECT: antalet par ska inte skrivas i DB-knappens logg (punkterna är kuvösens, DECISIONS #768).
DO $$ BEGIN PERFORM smavag_stationspar_bygg(); END $$;
COMMENT ON FUNCTION smavag_stationspar_bygg() IS 'Bygger om småvägspunkternas stationspar (sql/163, DECISIONS #1079): varje punkt och varje väderstation inom 15 km. Körs när filen körs och när punktlistan laddas. Bara service-rollen.';

CREATE OR REPLACE FUNCTION smavag_stationsfukt()
RETURNS TABLE (punkt text)
LANGUAGE sql STABLE AS $$
  SELECT DISTINCT sp.punkt FROM smavag_stationspar sp
  WHERE (SELECT b.pa FROM smavag_stationsbrytare b)                                    -- once per run, before the tables are read
    AND sp.station_id IN (SELECT w.station_id FROM weather_observations w
                          WHERE w.sample_time > now() - interval '6 hours' AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0))  -- VAT_STATION_TIMMAR
$$;
COMMENT ON FUNCTION smavag_stationsfukt() IS 'Småvägspunkterna med stationsfukt (sql/163, DECISIONS #1079): en väderstation inom 15 km har haft regn eller snö de senaste 6 h. Tom med brytaren smavag_stationsbrytare av. Bara service-rollen.';

CREATE OR REPLACE FUNCTION smavag_regel()
RETURNS TABLE (punkt text, grupp text, vag text, ordning integer, lon double precision, lat double precision, tid timestamptz,
               ned boolean, radar_mmh numeric, pa boolean, utfall text)
LANGUAGE sql STABLE AS $$
  WITH radar AS (
    SELECT r.bit, max(r.rate_mean_mmh) AS mmh FROM radar_smavag r
    WHERE r.observed_at > now() - interval '60 minutes' GROUP BY r.bit                              -- RADAR_FONSTER_MIN
  )
  SELECT p.punkt, p.grupp, p.vag, p.ordning, p.lon, p.lat, l.tid, l.ned, r.mmh, b.pa,
         CASE WHEN NOT (l.ned OR s.punkt IS NOT NULL OR coalesce(r.mmh, 0) >= 0.1) THEN 'torr'             -- RADAR_MMH; s: sql/163
              ELSE 'varnar' END
  FROM smavag_live l
  JOIN smavagspunkt p ON p.punkt = l.punkt
  JOIN smavagsbrytare b ON b.grupp = p.grupp
  LEFT JOIN radar r ON r.bit = p.vag || '-' || (p.ordning / 5)                                         -- SMAVAG_BIT
  LEFT JOIN smavag_stationsfukt() s ON s.punkt = l.punkt
  WHERE l.tid = (SELECT smavag_timme())                                               -- en gång per körning (#813)
$$;
COMMENT ON FUNCTION smavag_regel() IS 'Småvägsröstens regel (sql/105, #828; stationsfukten sql/163, #1079): punkterna där regel D säger fryser i den senaste färska timmen, med N3, radarn i biten, brytaren och utfallet varnar eller torr. Stationernas nederbörd räknas som fukt bara med brytaren smavag_stationsbrytare på. Skuggan läser den oberoende av gruppernas brytare. Bara service-rollen.';

-- Låst dubbelt (CLAUDE.md): RLS utan policy och REVOKE, vaktat på rollerna (CI:s PostGIS har dem inte).
ALTER TABLE smavag_stationspar ENABLE ROW LEVEL SECURITY;
ALTER TABLE smavag_stationsbrytare ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE smavag_stationspar, smavag_stationsbrytare FROM PUBLIC;
REVOKE ALL ON FUNCTION smavag_stationspar_bygg(), smavag_stationsfukt() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE smavag_stationspar, smavag_stationsbrytare FROM anon;
    REVOKE ALL ON FUNCTION smavag_stationspar_bygg(), smavag_stationsfukt() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE smavag_stationspar, smavag_stationsbrytare FROM authenticated;
    REVOKE ALL ON FUNCTION smavag_stationspar_bygg(), smavag_stationsfukt() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE smavag_stationspar TO service_role;
    GRANT ALL ON TABLE smavag_stationsbrytare TO service_role;
    GRANT EXECUTE ON FUNCTION smavag_stationspar_bygg(), smavag_stationsfukt() TO service_role;
  END IF;
END $$;
