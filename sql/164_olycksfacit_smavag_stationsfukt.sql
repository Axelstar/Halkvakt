-- 164: OLYCKSFACITS LAGER FÖR SMÅVÄGSRÖSTEN FÖLJER STATIONSFUKTEN (DECISIONS #1079, kort #714; sql/163).
-- Lagret (sql/110) och grundnivån (sql/150) räknar småvägsröstens regel vid olyckans start, med egna kopior av regeln. När
-- stationsfukten slås på (sql/165) varnar rösten också där en väderstation inom 15 km från punkten har haft regn eller snö de sex
-- timmarna före. Utan den här filen hade en olycka där bara stationen väckte rösten bokförts som torr, alltså som en tystnad fast
-- rösten talade.
-- olycksfacit_smavag() och olycksfacit_smavag_grund() skapas om ur sql/110 och sql/150 ord för ord, med en ändring i båda:
-- punkten varnar också när brytaren smavag_stationsbrytare är på och en station i punktens par (smavag_stationspar) har en rad med
-- regn eller snö (rain_sum_mm eller snow_wateq_mm över 0) i de sex timmarna före starten. Lagrets detalj bär 'station': om
-- stationen sa fukt vid starten, så att det syns vad som väckte rösten.
-- BRYTAREN läses som den står när jobbet går, som gruppernas brytare i sql/110. En olycka som började strax före ett påslag kan
-- därför få stationsfukten räknad fast rösten inte hade den. Jobben går inom en kvart efter fångsten.
-- Med brytaren av räknar båda funktionerna som förut. Returtyperna är desamma, så CREATE OR REPLACE räcker, och rättigheterna och
-- jobben står kvar. weather_observations bär raderna hela i sju dygn, och jobben tar bara olyckor fångade de senaste sex timmarna.
-- Ingen förardata. Ingenting raderas. Idempotent.
-- ORDNINGEN: efter sql/163. TILLBAKA: kör om sql/110 och sql/150.

CREATE OR REPLACE FUNCTION olycksfacit_smavag() RETURNS int
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE
  o record; n int := 0; p_punkt text; p_grupp text; p_vag text; p_ordning int; p_km real;
  s_tid timestamptz; s_ned boolean; s_ut text; s_pa boolean; s_talar boolean; s_station boolean;
BEGIN
  FOR o IN
    SELECT f.deviation_id, f.start_time AS t, f.geom, f.utfall FROM olycksfacit f
    WHERE f.fangad_at > now() - interval '6 hours'                             -- smavag_live gallras efter sex timmar (sql/105)
      AND NOT EXISTS (SELECT 1 FROM olycksfacit_lager l WHERE l.deviation_id = f.deviation_id AND l.lager = 'smavag')
    ORDER BY f.start_time, f.deviation_id
  LOOP
    p_punkt := NULL; p_grupp := NULL; p_vag := NULL; p_ordning := NULL; p_km := NULL;
    s_tid := NULL; s_ned := NULL; s_ut := NULL; s_pa := NULL; s_station := NULL;

    -- Närmaste småvägspunkt inom 0,5 km. Rutan i grader väljer med indexet; 0,02° är minst 0,7 km öster–väster vid 70° N.
    SELECT s.punkt, s.grupp, s.vag, s.ordning, (ST_Distance(s.geom::geography, o.geom::geography) / 1000)::real
      INTO p_punkt, p_grupp, p_vag, p_ordning, p_km
    FROM smavagspunkt s
    WHERE s.geom && ST_Expand(o.geom, 0.02) AND ST_DWithin(s.geom::geography, o.geom::geography, 500)       -- SMAVAG_M
    ORDER BY ST_Distance(s.geom::geography, o.geom::geography), s.punkt LIMIT 1;

    IF p_punkt IS NULL THEN
      s_ut := 'ingen småvägspunkt';
    ELSE
      SELECT b.pa INTO s_pa FROM smavagsbrytare b WHERE b.grupp = p_grupp;
      -- Timmen som rösten hade talat med vid starten: smavag_timme() (sql/105) räknad vid starten, alltså bara timmar som var skrivna då.
      SELECT k.tid INTO s_tid FROM smavag_korning k
      WHERE k.tid = (SELECT max(x.tid) FROM smavag_korning x WHERE x.tid <= o.t AND x.skriven_at <= o.t)
        AND k.tid > o.t - interval '2 hours'                                                          -- FARSK_TIMMAR
        AND k.punkter >= 0.95 * (SELECT count(*) FROM smavagspunkt)                                      -- FULLSTANDIG_ANDEL
      ;
      IF s_tid IS NULL THEN
        s_ut := 'ingen timme';
      ELSE
        SELECT l.ned INTO s_ned FROM smavag_live l WHERE l.tid = s_tid AND l.punkt = p_punkt;
        IF s_ned IS NULL THEN
          -- Ingen rad för punkten: D säger att den inte fryser. Har timmen inga rader alls och är äldre än gallringen går det inte att avgöra.
          s_ut := CASE WHEN s_tid <= now() - interval '6 hours' AND NOT EXISTS (SELECT 1 FROM smavag_live g WHERE g.tid = s_tid)
                       THEN 'gallrad' ELSE 'fryser inte' END;
        ELSE
          -- Stationsfukten (sql/163, DECISIONS #1079), räknad vid starten och bara med brytaren på.
          s_station := coalesce((SELECT b.pa FROM smavag_stationsbrytare b), false) AND EXISTS (
            SELECT 1 FROM smavag_stationspar sp JOIN weather_observations w ON w.station_id = sp.station_id
            WHERE sp.punkt = p_punkt
              AND w.sample_time > o.t - interval '6 hours' AND w.sample_time <= o.t AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0));  -- VAT_STATION_TIMMAR
          SELECT CASE WHEN NOT (s_ned OR s_station OR coalesce(r.mmh, 0) >= 0.1) THEN 'torr' ELSE 'varnar' END INTO s_ut  -- RADAR_MMH
          FROM (SELECT max(r.rate_mean_mmh) AS mmh FROM radar_smavag r
                WHERE r.bit = p_vag || '-' || (p_ordning / 5)                                                     -- SMAVAG_BIT
                  AND r.observed_at > o.t - interval '60 minutes' AND r.observed_at <= o.t) r;                      -- RADAR_FONSTER_MIN
        END IF;
      END IF;
    END IF;

    s_talar := coalesce(s_pa, false) AND s_ut = 'varnar';
    INSERT INTO olycksfacit_lager (deviation_id, lager, talar, orsak, detalj)
    VALUES (o.deviation_id, 'smavag', s_talar, s_ut,
            jsonb_build_object('punkt', p_punkt, 'km', round(p_km::numeric, 2), 'timme', s_tid, 'brytaren', s_pa, 'station', s_station))
    ON CONFLICT (deviation_id, lager) DO NOTHING;
    -- Med brytaren på talade rösten: då varnade appen (TROSKLAR-OLYCKSFACIT §9.1), och tystnadens orsaker gäller inte.
    IF s_talar AND o.utfall <> 'VARNADE' THEN
      UPDATE olycksfacit SET utfall = 'VARNADE', orsaker = '{}' WHERE deviation_id = o.deviation_id;
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
COMMENT ON FUNCTION olycksfacit_smavag() IS 'Småvägsröstens lager i olycksfacit (sql/110, #852; stationsfukten sql/164, #1079): regeln räknad vid olyckans start för närmaste småvägspunkt inom 0,5 km. En gång per olycka. Bara service-rollen.';

CREATE OR REPLACE FUNCTION olycksfacit_smavag_grund() RETURNS int
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE
  o record; n int := 0; v_punkter int; v_talar int; v_station boolean;
BEGIN
  -- Stationsfukten (sql/163, DECISIONS #1079) räknas bara med brytaren på, som i lagret (sql/164).
  v_station := coalesce((SELECT sb.pa FROM smavag_stationsbrytare sb), false);
  FOR o IN
    SELECT f.deviation_id, f.start_time AS t, f.geom, (l.detalj->>'timme')::timestamptz AS timme
    FROM olycksfacit f JOIN olycksfacit_lager l ON l.deviation_id = f.deviation_id AND l.lager = 'smavag'
    WHERE f.fangad_at > now() - interval '6 hours'                             -- smavag_live gallras efter sex timmar (sql/105)
      AND l.orsak NOT IN ('ingen småvägspunkt', 'gallrad')
      AND NOT EXISTS (SELECT 1 FROM olycksfacit_smavag_grund g WHERE g.deviation_id = f.deviation_id)
    ORDER BY f.start_time, f.deviation_id
  LOOP
    -- Timmen har gallrats sedan lagret skrevs: grundnivån går inte att räkna, och olyckan får ingen rad (som 'gallrad' i sql/110).
    CONTINUE WHEN o.timme IS NOT NULL AND o.timme <= now() - interval '6 hours'
                  AND NOT EXISTS (SELECT 1 FROM smavag_live x WHERE x.tid = o.timme);

    -- Punkterna inom 15 km. Rutan i grader väljer med indexet; 0,4° är minst 15 km öster–väster vid 70° N.
    SELECT count(*)::int,
           (count(*) FILTER (WHERE b.pa AND l.punkt IS NOT NULL
             AND CASE WHEN NOT (l.ned
                                OR (v_station AND EXISTS (
                                      SELECT 1 FROM smavag_stationspar sp JOIN weather_observations w ON w.station_id = sp.station_id
                                      WHERE sp.punkt = p.punkt
                                        AND w.sample_time > o.t - interval '6 hours' AND w.sample_time <= o.t AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0)))  -- VAT_STATION_TIMMAR
                                OR coalesce(r.mmh, 0) >= 0.1) THEN 'torr'                                            -- RADAR_MMH
                      ELSE 'varnar' END = 'varnar'))::int
      INTO v_punkter, v_talar
    FROM smavagspunkt p
    JOIN smavagsbrytare b ON b.grupp = p.grupp
    LEFT JOIN smavag_live l ON l.tid = o.timme AND l.punkt = p.punkt
    LEFT JOIN LATERAL (SELECT max(r.rate_mean_mmh) AS mmh FROM radar_smavag r
                       WHERE r.bit = p.vag || '-' || (p.ordning / 5)                                                  -- SMAVAG_BIT
                         AND r.observed_at > o.t - interval '60 minutes' AND r.observed_at <= o.t) r ON true          -- RADAR_FONSTER_MIN
    WHERE p.geom && ST_Expand(o.geom, 0.4) AND ST_DWithin(p.geom::geography, o.geom::geography, 15000);               -- GRUND_M

    -- Lagrets punkt ligger inom 0,5 km, så det finns alltid minst en punkt. Saknas den har punkten tagits bort ur listan sedan dess.
    CONTINUE WHEN v_punkter = 0;
    INSERT INTO olycksfacit_smavag_grund (deviation_id, punkter, talar) VALUES (o.deviation_id, v_punkter, v_talar)
    ON CONFLICT (deviation_id) DO NOTHING;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
COMMENT ON FUNCTION olycksfacit_smavag_grund() IS 'Småvägsröstens grundnivå vid olyckan (sql/150, DECISIONS #1004; stationsfukten sql/164, #1079): av småvägspunkterna inom 15 km, hur många rösten talade vid när olyckan började, med lagrets timme och lagrets regel. En gång per olycka. Bara service-rollen.';
