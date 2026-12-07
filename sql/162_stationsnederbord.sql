-- 162: STATIONSRADERNA MED REGN ELLER SNÖ SPARAS HELA (väg c; DECISIONS #1069, kort #683). Bengt 7/12: "Godkänn väg c".
-- V8 (sql/151) räknar Trafikverkets Våt som fukt när en station inom 15 km har haft en rad med regn eller snö de senaste sex timmarna.
-- Nattjobbet halkvakt-gallring (sql/044, sql/072) lämnar en rad per station och halvtimme av allt äldre än sju dygn, och hinkens dygn
-- exporteras gallrade. En räkning i efterhand ser då färre rader än driften såg (DECISIONS #1068; generalrepetitionerna 6/12 och 7/12).
-- Kontrolläsningen 22/12 (DECISIONS #1009 punkt 5) och en variant som räknas i efterhand på perioden (punkt 6, bokslutet i #1064)
-- behöver raderna hela, och det som gallrats går inte att få tillbaka.
-- TABELLEN vat_stationsnederbord bär stationen, tiden och de två mängderna för varje rad med regn eller snö, med V8:s eget villkor
-- (rain_sum_mm > 0 OR snow_wateq_mm > 0). Ingen varnande del läser den: den rör inte regeln, inte gallringen och inte exporten.
-- FUNKTIONEN spara_stationsnederbord() kopierar raderna från de senaste sju dygnen. Så unga rader är aldrig gallrade, för gallringen
-- tar bara det som är äldre än sju dygn. Varje rad kopieras därför sju nätter i rad innan gallringen når den, och ett jobb som stått
-- stilla kortare tid än sju dygn tar igen allt i nästa körning. Tabellen är hel från sin första rad så länge jobbet inte har stått
-- stilla längre än så. Omkörning ofarlig (ON CONFLICT DO NOTHING).
-- NATTJOBBET halkvakt-stationsnederbord går 02.43 UTC, före gallringen 03.15. Vakthunden läser det som de andra jobben (cronjobb.ts).
-- FÖRSTA KÖRNINGEN görs här, när filen körs, och den tar också det som är äldre än sju dygn men ännu ogallrat: allt från gallringens
-- gräns, som är sluttiden för halkvakt-gallrings senaste lyckade körning minus sju dygn, läst ur pg_crons körlogg som läsaren läser
-- den (DECISIONS #1068). Utan körlogg eller utan en lyckad körning tas bara de senaste sju dygnen. Kontrollperioden börjar 1/12
-- 08.30 UTC och läser sex timmar bakåt: körs filen före gallringen 8/12 03.15 UTC bär tabellen hela perioden, före 9/12 03.15 UTC
-- allt från 1/12 03.15 UTC (högst kontrollens första timme berörs), och sedan kostar varje natt ett dygn. Kör inte filen
-- medan gallringen går (03.15 UTC och några minuter framåt): gränsen läses då ur förra nattens körning.
-- INGEN RADERING. Raderna står kvar tills kontrolläsningen och dess följdfrågor är avgjorda; vad tabellen ska bli sedan har en egen
-- frist (docs/fristerna.json, stationsnederborden-2027-01-15).
-- TILLBAKA: cron.unschedule på jobbet och DROP TABLE vat_stationsnederbord. Inget annat än kontrolläsningens läsare läser den.
-- Idempotent; pg_cron bara där tillägget finns.

CREATE TABLE IF NOT EXISTS vat_stationsnederbord (
  station_id    text NOT NULL,                            -- weather_observations
  sample_time   timestamptz NOT NULL,
  rain_sum_mm   numeric,
  snow_wateq_mm numeric,
  PRIMARY KEY (station_id, sample_time)
);

CREATE OR REPLACE FUNCTION spara_stationsnederbord() RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE n integer;
BEGIN
  INSERT INTO vat_stationsnederbord (station_id, sample_time, rain_sum_mm, snow_wateq_mm)
  SELECT w.station_id, w.sample_time, w.rain_sum_mm, w.snow_wateq_mm
  FROM weather_observations w
  WHERE w.sample_time >= now() - interval '7 days'                                                 -- GALLRING_DYGN
    AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
COMMENT ON FUNCTION spara_stationsnederbord() IS 'Sparar väderstationernas rader med regn eller snö hela, innan gallringen når dem (sql/162, DECISIONS #1069). Kopierar de senaste sju dygnen; omkörning ofarlig. Bara service-rollen.';

-- Rättigheterna. Låst dubbelt (CLAUDE.md): RLS utan policy och REVOKE, vaktat på rollerna (CI:s PostGIS har dem inte).
ALTER TABLE vat_stationsnederbord ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE vat_stationsnederbord FROM PUBLIC;
REVOKE ALL ON FUNCTION spara_stationsnederbord() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE vat_stationsnederbord FROM anon;
    REVOKE ALL ON FUNCTION spara_stationsnederbord() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE vat_stationsnederbord FROM authenticated;
    REVOKE ALL ON FUNCTION spara_stationsnederbord() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE vat_stationsnederbord TO service_role;
    GRANT EXECUTE ON FUNCTION spara_stationsnederbord() TO service_role;
  END IF;
END $$;

-- Den första körningen: de senaste sju dygnen, och sedan allt från gallringens gräns. Bara här: nattjobbet tar sju dygn.
-- Vakten är to_regclass, som i sql/026, så att integrationsprovet kan spela körloggen med egna tabeller.
SELECT spara_stationsnederbord();
DO $$
DECLARE g timestamptz;
BEGIN
  IF to_regclass('cron.job') IS NOT NULL AND to_regclass('cron.job_run_details') IS NOT NULL THEN
    SELECT max(d.end_time) - interval '7 days' INTO g                                               -- GALLRING_DYGN
    FROM cron.job_run_details d JOIN cron.job j ON j.jobid = d.jobid
    WHERE j.jobname = 'halkvakt-gallring' AND d.status = 'succeeded';
    IF g IS NOT NULL THEN
      INSERT INTO vat_stationsnederbord (station_id, sample_time, rain_sum_mm, snow_wateq_mm)
      SELECT w.station_id, w.sample_time, w.rain_sum_mm, w.snow_wateq_mm
      FROM weather_observations w
      WHERE w.sample_time >= g
        AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;
END $$;

-- pg_cron finns bara i Supabase; CI:s PostGIS saknar den. Jobbnamnet ersätts vid omkörning.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'halkvakt-stationsnederbord';
    PERFORM cron.schedule('halkvakt-stationsnederbord', '43 2 * * *', 'SELECT spara_stationsnederbord()');
  END IF;
END $$;
