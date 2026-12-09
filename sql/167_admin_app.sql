-- 167: sidan App i adminpanelen (DECISIONS #1081; 9/12). Idempotent.
-- play_dag: Google Plays installationer per dygn ur Play Consoles rapporthink, skriven av marknadsforing/annonsdata.mjs som
-- appstore_dag (sql/102). Bara Googles eget aggregat per dygn: ingen användare, ingen position.
-- admin_app(fran, till): det sidan App behöver, i ett anrop, bakom menyvalet statistik i edge-funktionen admin.
-- - nedladdningar per dygn och app: iPhone ur Apples försäljningsrapport (första nedladdningar, produkttyp 1*), Android ur play_dag;
-- - aktiva telefoner per dygn och app: aktiv_dag, som räknas en gång per telefon och dygn som vakten gick (#787);
-- - varningar per dygn och app: varning, varje gång rösten talade;
-- - valen per dygn och app ur räknarens gamla händelser (onboarding_klar, behorighet, notiser), som finns sedan 1/11;
-- - introduktionen per dygn, app och introversion: intro_steg och intro_val (#1081), som kommer med appversionerna efter 0.4.3.
-- Allt är redan summor per dygn utan id (#772); här summeras det bara vidare.
CREATE TABLE IF NOT EXISTS play_dag (
  dag date PRIMARY KEY,
  installationer integer NOT NULL DEFAULT 0,
  hamtad timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE play_dag ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE play_dag FROM PUBLIC;

CREATE OR REPLACE FUNCTION admin_app(p_fran date, p_till date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  ut jsonb;
BEGIN
  IF p_fran IS NULL OR p_till IS NULL OR p_till < p_fran OR p_till - p_fran > 400 THEN
    RAISE EXCEPTION 'admin_app: fel datum';
  END IF;
  WITH r AS (
    SELECT dag, app, handelse, varde, sum(antal)::integer AS n
    FROM public.app_raknare WHERE dag BETWEEN p_fran AND p_till
      AND handelse IN ('aktiv_dag', 'varning', 'onboarding_klar', 'behorighet', 'notiser', 'intro_steg', 'intro_val')
    GROUP BY dag, app, handelse, varde
  ), ned AS (
    SELECT dag, 'ios' AS app, sum(enheter)::integer AS n FROM public.appstore_dag
    WHERE dag BETWEEN p_fran AND p_till AND produkttyp LIKE '1%' GROUP BY dag
    UNION ALL
    SELECT dag, 'android', installationer FROM public.play_dag WHERE dag BETWEEN p_fran AND p_till
  )
  SELECT jsonb_build_object(
    'fran', p_fran, 'till', p_till,
    'hamtad', jsonb_build_object('appstore', (SELECT max(hamtad) FROM public.appstore_dag),
                                 'play', (SELECT max(hamtad) FROM public.play_dag),
                                 'play_sista_dygn', (SELECT max(dag) FROM public.play_dag)),
    'nedladdningar', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'app', app, 'n', n) ORDER BY dag, app) FROM ned), '[]'::jsonb),
    'aktiva', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'app', app, 'n', n) ORDER BY dag, app) FROM (
        SELECT dag, app, sum(n)::integer AS n FROM r WHERE handelse = 'aktiv_dag' GROUP BY dag, app) x), '[]'::jsonb),
    'varningar', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'app', app, 'n', n) ORDER BY dag, app) FROM (
        SELECT dag, app, sum(n)::integer AS n FROM r WHERE handelse = 'varning' GROUP BY dag, app) x), '[]'::jsonb),
    'val', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'app', app, 'h', handelse, 'v', varde, 'n', n) ORDER BY dag) FROM r
        WHERE handelse IN ('onboarding_klar', 'behorighet', 'notiser')), '[]'::jsonb),
    'intro', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'app', app, 'h', handelse,
        'iv', split_part(varde, ':', 1), 'v', split_part(varde, ':', 2), 'n', n) ORDER BY dag) FROM r
        WHERE handelse IN ('intro_steg', 'intro_val')), '[]'::jsonb)
  ) INTO ut;
  RETURN ut;
END $$;
REVOKE ALL ON FUNCTION public.admin_app(date, date) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE play_dag FROM anon;
    REVOKE ALL ON FUNCTION public.admin_app(date, date) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE play_dag FROM authenticated;
    REVOKE ALL ON FUNCTION public.admin_app(date, date) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE play_dag TO service_role;
    GRANT EXECUTE ON FUNCTION public.admin_app(date, date) TO service_role;
  END IF;
END $$;
