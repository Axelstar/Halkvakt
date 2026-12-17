-- 206: sidan App visar hur många telefoner som har använt Halkvakt (DECISIONS #1158; Malin 17/12). Idempotent.
-- admin_app() som i sql/204, med ett tillägg: 'anvant' {fran, ios, android}, summan av räknarordet forsta_starten (#787) sedan det
-- kom, oavsett vald period. Telefonen skickar ordet en gång, första gången vakten startar, så summan är olika telefoner. En
-- ominstallation räknas igen, och en telefon som slutade före ordet saknas. Inget nytt lämnar telefonen.
-- TILLBAKA: kör funktionen ur sql/204 igen.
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
      AND handelse IN ('aktiv_dag', 'vakt_startad', 'varning', 'onboarding_klar', 'behorighet', 'notiser', 'intro_steg', 'intro_val')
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
    'anvant', (SELECT jsonb_build_object('fran', min(dag), 'ios', coalesce(sum(antal) FILTER (WHERE app = 'ios'), 0),
                                         'android', coalesce(sum(antal) FILTER (WHERE app = 'android'), 0))
               FROM public.app_raknare WHERE handelse = 'forsta_starten'),
    'nedladdningar', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'app', app, 'n', n) ORDER BY dag, app) FROM ned), '[]'::jsonb),
    'aktiva', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'app', app, 'n', n) ORDER BY dag, app) FROM (
        SELECT dag, app, sum(n)::integer AS n FROM r WHERE handelse = 'aktiv_dag' GROUP BY dag, app) x), '[]'::jsonb),
    'starter', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'app', app, 'v', varde, 'n', n) ORDER BY dag, app, varde) FROM r
        WHERE handelse = 'vakt_startad'), '[]'::jsonb),
    'varningar', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'app', app, 'fara', fara, 'n', n) ORDER BY dag, app, fara) FROM (
        SELECT dag, app, split_part(varde, ':', 1) AS fara, sum(n)::integer AS n FROM r WHERE handelse = 'varning' GROUP BY 1, 2, 3) x), '[]'::jsonb),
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
    REVOKE ALL ON FUNCTION public.admin_app(date, date) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.admin_app(date, date) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.admin_app(date, date) TO service_role;
  END IF;
END $$;
