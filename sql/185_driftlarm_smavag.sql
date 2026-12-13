-- 185: DRIFTLARMET BEVAKAR SMÅVÄGSRÖSTEN (DECISIONS #1118, TROSKLAR-OLYCKSFACIT §18; kort #717).
-- 12/12 stod småvägsrösten still i flera timmar när MET:s temperatur saknades. Tre missar den dagen låg vid en väg med en röst,
-- och driftlarmet (sql/108) skrev ingenting om dem: det prövar kandidaten, A2 och appens lägesfil men inte småvägsrösten.
-- olycksfacit_driftlarm() skapas om ur sql/108 ord för ord, med en feltyp till:
--   'Småvägsrösten ingen timme'  småvägsröstens lager (sql/164) sa ingen timme vid starten, med brytaren på för punktens grupp, och
--                                olyckan kan gälla halka (samma prov som förut). sedan är den senaste timmen som var skriven före starten.
-- VÄNTAN: en olycka prövas en enda gång (driftlarm_at), och småvägsröstens rad skrivs av ett eget jobb tre minuter före. Saknas raden
-- väntar olyckan till nästa varv, en kvart senare, högst en timme från fångsten. Utan väntan hade en sen rad gett en tyst miss.
-- Feltypen får göra ärenden: listan bor i supabase/functions/olycksfacit/drift.ts (DRIFT_FELTYPER), som sql/142 säger.
-- Olyckor som redan är prövade rörs inte, så inga gamla olyckor blir ärenden. Returtypen är densamma, så rättigheterna och jobbet
-- (halkvakt-olycksfacit-drift, sql/108) står kvar. Ingen förardata. Ingenting raderas. Idempotent.
-- ORDNINGEN: efter sql/108, sql/110, sql/142 och sql/164, och före funktionen olycksfacit.
-- TILLBAKA: olycksfacit_driftlarm() ur sql/108 i en egen fil. Hela sql/108 får inte köras om: den skapar också om
-- olycksfacit_efterkontroll(), som sql/110 och senare har ändrat. CHECK får stå kvar, eftersom rader med den nya feltypen då finns.

ALTER TABLE olycksfacit_driftlarm DROP CONSTRAINT IF EXISTS olycksfacit_driftlarm_feltyp_check;
ALTER TABLE olycksfacit_driftlarm ADD CONSTRAINT olycksfacit_driftlarm_feltyp_check
  CHECK (feltyp IN ('K ingen timme', 'K gallrad', 'Småvägsrösten ingen timme', 'A2 tyst', 'appen stilla', 'appen okänd'));

-- Fast sökväg i definitionen (DECISIONS #784).
CREATE OR REPLACE FUNCTION olycksfacit_driftlarm() RETURNS int
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE
  o record; n int := 0; r int; har_net boolean; halkord boolean; ytan boolean; halka text;
  k_orsak text; k_detalj jsonb; a2_orsak text; a2_detalj jsonb;
  k_fel text; a2_fel text; a2_sedan timestamptz; a2_st jsonb; app_fel text; app_detalj jsonb; svar_nar boolean; pub timestamptz;
  s_orsak text; s_detalj jsonb; s_fel text; s_sedan timestamptz;                            -- småvägsrösten (sql/185)
BEGIN
  -- pg_net finns i Supabase men inte i CI:s PostGIS. Frågorna mot den körs med EXECUTE, så att funktionen fungerar utan net-schemat.
  har_net := to_regclass('net._http_response') IS NOT NULL;
  FOR o IN
    SELECT f.deviation_id, f.start_time AS t, f.message, f.geom, f.dubblett_av, f.fangad_at FROM olycksfacit f
    WHERE f.driftlarm_at IS NULL AND f.fangad_at > now() - interval '6 hours'
    ORDER BY f.start_time, f.deviation_id
  LOOP
    s_orsak := NULL; s_detalj := NULL; s_fel := NULL; s_sedan := NULL;
    SELECT l.orsak, l.detalj INTO s_orsak, s_detalj FROM olycksfacit_lager l WHERE l.deviation_id = o.deviation_id AND l.lager = 'smavag';
    -- Småvägsröstens rad skrivs tre minuter före (sql/110). Saknas den väntar olyckan till nästa varv, men högst en timme från
    -- fångsten: står det jobbet still ska kandidaten, A2 och appen ändå prövas (vakthunden larmar om jobbet).
    CONTINUE WHEN s_orsak IS NULL AND o.fangad_at > now() - interval '1 hour';                         -- VANTA_SMAVAG
    UPDATE olycksfacit SET driftlarm_at = now() WHERE deviation_id = o.deviation_id;
    CONTINUE WHEN o.dubblett_av IS NOT NULL;
    -- Varje varv börjar tomt: inget värde från förra olyckan följer med.
    k_orsak := NULL; k_detalj := NULL; a2_orsak := NULL; a2_detalj := NULL; k_fel := NULL; a2_fel := NULL; a2_sedan := NULL;
    a2_st := NULL; app_fel := NULL; app_detalj := NULL; svar_nar := NULL; pub := NULL;
    SELECT l.orsak, l.detalj INTO k_orsak, k_detalj FROM olycksfacit_lager l WHERE l.deviation_id = o.deviation_id AND l.lager = 'K';
    SELECT l.orsak, l.detalj INTO a2_orsak, a2_detalj FROM olycksfacit_lager l WHERE l.deviation_id = o.deviation_id AND l.lager = 'A2';

    -- (1) Kan olyckan gälla halka?
    halkord := coalesce(o.message, '') ~* '(^|[^a-zåäö])(hal|halt|halk[a-zåäö]*|is|isen|isig[a-zåäö]*|ishalk[a-zåäö]*|sladd[a-zåäö]*|glashal[a-zåäö]*|blixthalk[a-zåäö]*)([^a-zåäö]|$)';
    ytan := coalesce((a2_detalj->'stationer'->0->>'yta')::real <= 1, false);   -- HALKYTA, som klassningens TYDLIG
    CONTINUE WHEN NOT (halkord OR ytan);
    halka := CASE WHEN halkord AND ytan THEN 'halkord och yta' WHEN halkord THEN 'halkord' ELSE 'yta' END;

    -- (2) K: kedjans timme saknades, eller kandidatens tal hann gallras.
    IF k_orsak IN ('ingen timme', 'gallrad') THEN k_fel := 'K ' || k_orsak; END IF;

    -- (2) Småvägsrösten: en punkt inom 0,5 km med brytaren på, men ingen hel timme som var högst två timmar gammal (sql/164).
    IF s_orsak = 'ingen timme' AND coalesce((s_detalj->>'brytaren')::boolean, false) THEN
      s_fel := 'Småvägsrösten ingen timme';
      SELECT max(k.tid) INTO s_sedan FROM smavag_korning k WHERE k.tid <= o.t AND k.skriven_at <= o.t;
    END IF;

    -- (2) A2: en station finns inom 5 km, men ingen av dem hade en yta den sista timmen före starten.
    IF a2_orsak = 'ingen station inom 5 km' THEN
      WITH nara AS (
        SELECT w.station_id, round((ST_Distance(w.geom::geography, o.geom::geography) / 1000)::numeric, 1) AS km,
               (SELECT max(x.sample_time) FROM weather_observations x
                WHERE x.station_id = w.station_id AND x.sample_time <= o.t AND x.surface_temp_c IS NOT NULL) AS senast
        FROM weather_latest w WHERE ST_DWithin(w.geom::geography, o.geom::geography, 5000)     -- A2:s räckvidd (DECISIONS #245)
      )
      SELECT jsonb_agg(jsonb_build_object('station', nara.station_id, 'km', nara.km, 'senast', nara.senast)
                       ORDER BY nara.km, nara.station_id), max(nara.senast)
        INTO a2_st, a2_sedan FROM nara;
      -- A2 läser värdena den sista timmen före starten (sql/084): tyst är när ingen station inom 5 km hade en yta i den timmen.
      IF a2_st IS NOT NULL AND (a2_sedan IS NULL OR a2_sedan < o.t - interval '1 hour') THEN a2_fel := 'A2 tyst'; END IF;
    END IF;

    -- (2) Appen: den senaste lyckade publiceringen före starten, ur pg_nets svar.
    IF NOT har_net THEN
      app_fel := 'appen okänd'; app_detalj := jsonb_build_object('skal', 'pg_net saknas');
    ELSE
      EXECUTE $q$SELECT EXISTS (SELECT 1 FROM net._http_response r WHERE r.created <= $1 - interval '15 minutes'),
                        (SELECT max(r.created) FROM net._http_response r WHERE r.created <= $1
                           AND r.content LIKE '{"ok":true,"sha"%' AND r.content LIKE '%"hinken":"ok"%')$q$
        INTO svar_nar, pub USING o.t;
      IF pub IS NULL OR pub < o.t - interval '15 minutes' THEN
        IF svar_nar THEN
          app_fel := 'appen stilla'; app_detalj := jsonb_build_object('senaste_publicering', pub);
        ELSE
          app_fel := 'appen okänd'; app_detalj := jsonb_build_object('skal', 'pg_nets svar når inte 15 minuter före starten');
        END IF;
      END IF;
    END IF;

    INSERT INTO olycksfacit_driftlarm (deviation_id, feltyp, halka, sedan, detalj)
    SELECT o.deviation_id, x.feltyp, halka, x.sedan, x.detalj
    FROM (VALUES
      (k_fel, coalesce(k_detalj->>'timme', k_detalj->'stad'->>'timme')::timestamptz,
       jsonb_build_object('orsak', k_orsak, 'punkt', k_detalj->>'punkt', 'stadspunkt', k_detalj->'stad'->>'punkt',
                          'korning', coalesce(k_detalj->>'korning', k_detalj->'stad'->>'korning'))),
      (s_fel, s_sedan, jsonb_build_object('punkt', s_detalj->>'punkt', 'km', s_detalj->'km')),
      (a2_fel, a2_sedan, jsonb_build_object('stationer', a2_st)),
      (app_fel, pub, coalesce(app_detalj, '{}'::jsonb))
    ) AS x(feltyp, sedan, detalj)
    WHERE x.feltyp IS NOT NULL
    ON CONFLICT (deviation_id, feltyp) DO NOTHING;
    GET DIAGNOSTICS r = ROW_COUNT;
    n := n + r;
  END LOOP;
  RETURN n;
END $$;
