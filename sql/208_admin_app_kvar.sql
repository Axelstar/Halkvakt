-- 208: sidan App visar hur stor andel av telefonerna som är igång ett vanligt dygn, efter hur länge de haft appen (DECISIONS #1163;
-- Malin 18/12). Idempotent. admin_app() som i sql/206, med ett tillägg ur räknarord som redan finns (#787):
-- 'kvar' {dag, app, v, a, m}: v = 1-7 | 8-30 | over30 dagar, a = aktiva telefoner (aktiv_dag med det värdet) och m = telefoner som startade
-- vakten första gången för så länge sedan (forsta_starten), båda summerade över sju hela dygn till och med dag. Andelen är a / m.
-- Rader med färre än 50 möjliga telefoner per dygn (350 på sju) lämnas ut. Dagens ofullständiga dygn är inte med.
-- Inget nytt lämnar telefonen. TILLBAKA: kör funktionen ur sql/206 igen.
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
    'kvar', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'app', app, 'v', v, 'a', a, 'm', m) ORDER BY dag, app, v) FROM (
        SELECT dag, app, v, sum(a) OVER w AS a, sum(m) OVER w AS m, count(*) OVER w AS dygn FROM (
          SELECT d.dag, x.app, h.v,
            (SELECT coalesce(sum(antal), 0) FROM public.app_raknare k WHERE k.handelse = 'aktiv_dag' AND k.app = x.app AND k.varde = h.v AND k.dag = d.dag) AS a,
            (SELECT coalesce(sum(antal), 0) FROM public.app_raknare k WHERE k.handelse = 'forsta_starten' AND k.app = x.app
              AND k.dag <= d.dag - h.minst AND k.dag >= d.dag - h.hogst) AS m
          FROM (SELECT g::date AS dag FROM generate_series(p_fran - 6, least(p_till, current_date - 1), interval '1 day') g) d
          CROSS JOIN (VALUES ('ios'), ('android')) x(app)
          CROSS JOIN (VALUES ('1-7', 1, 7), ('8-30', 8, 30), ('over30', 31, 100000)) h(v, minst, hogst)
        ) per_dygn WINDOW w AS (PARTITION BY app, v ORDER BY dag ROWS 6 PRECEDING)
      ) sju WHERE dygn = 7 AND dag >= p_fran AND m >= 350), '[]'::jsonb),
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
