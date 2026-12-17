-- 203: den finska vintern sparas hel (DECISIONS #1151, Bengts ord 17/12 2026: "Ja, förbered den", "Ja, spara vintern").
-- gallra_arkiv (sql/031, nattjobbet halkvakt-gallring i sql/072) raderade Finlands kalla rader efter 60 dygn, och ingen kopia finns
-- någon annanstans: fi.weather_observations exporteras inte till hinken. I mars hade november och december varit borta. Nu 270 dygn, så
-- att oktober finns kvar till i juli. Allt annat i funktionen är ordagrant sql/031: Finlands varma och ytlösa rader, Norge, Danmark,
-- epoknollorna, gravstenarna och körloggen gallras som förut.
-- Utrymmet (fullskaleprov 17/12, 2,3 miljoner påhittade rader): 263 byte per rad och 2,9 MB per vinterdygn, alltså omkring 580 MB för
-- 200 kalla dygn mot omkring 175 MB med 60 dygn. Databasen 14/12: 1,8 av 8 GB.
-- Det som redan är raderat (före 18/10 2026) kommer inte tillbaka. Idempotent; rättigheterna från sql/031 står kvar.
CREATE OR REPLACE FUNCTION gallra_arkiv(dagar int DEFAULT 7) RETURNS bigint
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE
  n bigint := 0;
  m bigint;
  t text;
BEGIN
  n := gallra_vader(dagar);
  IF to_regclass('fi.weather_observations') IS NOT NULL THEN
    DELETE FROM fi.weather_observations
     WHERE sample_time < now() - dagar * interval '1 day'
       AND sample_time >= now() - interval '60 days'
       AND (surface_temp_c IS NULL OR surface_temp_c > 3);
    GET DIAGNOSTICS m = ROW_COUNT; n := n + m;
    -- A whole winter (DECISIONS #1151): 270 days, 60 until then. The warm rows above still go after `dagar` days.
    DELETE FROM fi.weather_observations WHERE sample_time < now() - interval '270 days';
    GET DIAGNOSTICS m = ROW_COUNT; n := n + m;
  END IF;
  IF to_regclass('no.weather_observations') IS NOT NULL THEN
    DELETE FROM no.weather_observations WHERE sample_time < now() - dagar * interval '1 day';
    GET DIAGNOSTICS m = ROW_COUNT; n := n + m;
  END IF;
  -- Danmark (kort #240): Norges regel.
  IF to_regclass('dk.weather_observations') IS NOT NULL THEN
    DELETE FROM dk.weather_observations WHERE sample_time < now() - dagar * interval '1 day';
    GET DIAGNOSTICS m = ROW_COUNT; n := n + m;
  END IF;
  -- Tidsvakten (kort #240): före 2020 är ingen mätning.
  FOREACH t IN ARRAY ARRAY['weather_observations', 'fi.weather_observations', 'no.weather_observations', 'dk.weather_observations'] LOOP
    IF to_regclass(t) IS NOT NULL THEN
      EXECUTE format('DELETE FROM %s WHERE sample_time < %L', t, '2020-01-01');
      GET DIAGNOSTICS m = ROW_COUNT; n := n + m;
    END IF;
  END LOOP;
  -- Gravstenarna (kort #240): raderade i 30 dygn.
  FOREACH t IN ARRAY ARRAY['deviations', 'fi.deviations', 'no.deviations', 'dk.deviations'] LOOP
    IF to_regclass(t) IS NOT NULL THEN
      EXECUTE format('DELETE FROM %s WHERE deleted AND coalesce(modified_time, end_time, start_time) < now() - interval ''30 days''', t);
      GET DIAGNOSTICS m = ROW_COUNT; n := n + m;
    END IF;
  END LOOP;
  IF to_regclass('cron.job_run_details') IS NOT NULL THEN
    DELETE FROM cron.job_run_details WHERE end_time < now() - dagar * interval '1 day';
    GET DIAGNOSTICS m = ROW_COUNT; n := n + m;
  END IF;
  RETURN n;
END $$;
