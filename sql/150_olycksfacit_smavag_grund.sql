-- 150: SMÅVÄGSRÖSTENS GRUNDNIVÅ VID OLYCKORNA (DECISIONS #1004). Bengt 30/11: "axel och jag godkänner att driften sparar grundnivån
-- framåt".
--
-- Olycksfacits lager smavag (sql/110 del 3) säger om rösten talade vid den närmaste småvägspunkten när olyckan började. Det säger inte
-- om rösten pekade ut platsen eller talade överallt i trakten. En kall morgon kan rösten tala vid nästan varje punkt, och då får nästan
-- varje olycka en varning utan att regeln skiljer ut något.
--
-- Den här filen sparar därför grundnivån vid varje olycka: av småvägspunkterna inom 15 km från olyckan, hur många rösten talade vid
-- när olyckan började. Summan av talar/punkter över olyckorna är det antal varnade olyckor som slumpen ger, och sidan Olyckor i admin
-- ställer det bredvid det faktiska antalet.
--
-- Regeln räknas som i sql/110 vid starten, inte nu:
--   * timmen är den lagret valde (detalj.timme);
--   * en punkt talar när den har en rad i timmen, har den strängare N3 eller radarn i sin bit de 60 minuterna före starten, och har
--     gruppens brytare på;
--   * utan timme ('ingen timme') talar ingen punkt.
-- Olyckor utan småvägspunkt inom 0,5 km, och olyckor vars timme hunnit gallras, får ingen rad.
--
-- smavag_live gallras efter sex timmar (sql/105). Raden måste därför skrivas inom sex timmar från fångsten, och jobbet går en minut
-- efter lagrets jobb. Det ser samma timme och samma radar som lagret såg. radar_smavag gallras efter två timmar, och en olycka som
-- fångades sent har därför samma svaghet här som i lagret.
--
-- Inga tal ur kuvösen sparas: bara antalet punkter och antalet som talade. Varningarna står redan i lägesfilen.
--
-- Ingen förardata. Ingenting raderas. Idempotent; pg_cron bara där tillägget finns. service_role får sina rättigheter i samma fil
-- (DECISIONS #653).
-- ORDNINGEN: efter sql/110. TILLBAKA: cron.unschedule('halkvakt-olycksfacit-smavag-grund'), DROP FUNCTION olycksfacit_smavag_grund();
-- tabellen kan stå.

CREATE TABLE IF NOT EXISTS olycksfacit_smavag_grund (
  deviation_id  text PRIMARY KEY REFERENCES olycksfacit (deviation_id) ON DELETE CASCADE,
  punkter       integer NOT NULL CHECK (punkter >= 1),                      -- småvägspunkterna inom 15 km från olyckan
  talar         integer NOT NULL CHECK (talar >= 0 AND talar <= punkter),   -- de av dem där rösten talade vid starten
  skriven_at    timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION olycksfacit_smavag_grund() RETURNS int
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE
  o record; n int := 0; v_punkter int; v_talar int;
BEGIN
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
             AND CASE WHEN NOT (l.ned OR coalesce(r.mmh, 0) >= 0.1) THEN 'torr'                                     -- RADAR_MMH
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
COMMENT ON FUNCTION olycksfacit_smavag_grund() IS 'Småvägsröstens grundnivå vid olyckan (sql/150, DECISIONS #1004): av småvägspunkterna inom 15 km, hur många rösten talade vid när olyckan började, med lagrets timme och sql/110:s regel. En gång per olycka. Bara service-rollen.';

-- Låst dubbelt (CLAUDE.md): RLS utan policy och REVOKE, vaktat på rollerna (CI:s PostGIS har dem inte).
ALTER TABLE olycksfacit_smavag_grund ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE olycksfacit_smavag_grund FROM PUBLIC;
REVOKE ALL ON FUNCTION olycksfacit_smavag_grund() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE olycksfacit_smavag_grund FROM anon;
    REVOKE ALL ON FUNCTION olycksfacit_smavag_grund() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE olycksfacit_smavag_grund FROM authenticated;
    REVOKE ALL ON FUNCTION olycksfacit_smavag_grund() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE olycksfacit_smavag_grund TO service_role;
    GRANT EXECUTE ON FUNCTION olycksfacit_smavag_grund() TO service_role;
  END IF;
END $$;

-- Jobbet: en minut efter lagrets (halkvakt-olycksfacit-smavag, 2-59/15), bara SQL, ingen funktion och ingen nyckel.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'halkvakt-olycksfacit-smavag-grund';
    PERFORM cron.schedule('halkvakt-olycksfacit-smavag-grund', '3-59/15 * * * *', 'SELECT olycksfacit_smavag_grund()');
  END IF;
END $$;
