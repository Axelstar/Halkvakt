-- UNIQUE PHONES PER WEEK AND MONTH ON THE OVERVIEW (DECISIONS #1138, Axel 15/12). The apps send the counter word aktiv_period
-- (vecka | manad) the first time the guard starts in a new calendar week or month (Stockholm time), so the sum over the week or the
-- month so far is the number of different phones, with no id leaving the phone. admin_oversikt() gets 'unika' {vecka, manad,
-- manad_namn}. The word lands on the day it arrives: a word queued over midnight between two weeks counts in the new week (rare).
--
-- Also fixes the comparison line in "Per dag, 30 dagar": the chart always draws 60 days, but the window read only 2 * d + 30 days,
-- so with I DAG the "30 dagarna innan" line was mostly empty (834 instead of 2 527 on 15/12). Now at least 60 days are read.
-- Same signature, so the grants from sql/159 stand. ORDER: any time; app-raknare must accept aktiv_period before the apps send it.
-- BACK: run the function from sql/159 again. Idempotent.
CREATE OR REPLACE FUNCTION admin_oversikt(p_dagar integer DEFAULT 7) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  d integer := least(90, greatest(1, coalesce(p_dagar, 7)));
  idag date := (now() AT TIME ZONE 'Europe/Stockholm')::date;
  ut jsonb;
BEGIN
  WITH r AS (
    SELECT dag, handelse, varde, sum(antal)::integer AS n
    FROM public.app_raknare
    WHERE dag > idag - greatest(2 * d, 60) AND dag <= idag
    GROUP BY dag, handelse, varde
  ),
  per AS (
    SELECT CASE WHEN dag > idag - d THEN 'nu' ELSE 'fore' END AS p, handelse, varde, sum(n)::integer AS n
    FROM r WHERE dag > idag - 2 * d GROUP BY 1, 2, 3
  ),
  tratt AS (
    SELECT p, jsonb_build_object(
      'intro', coalesce(sum(n) FILTER (WHERE handelse = 'onboarding_klar'), 0),
      'alltid', coalesce(sum(n) FILTER (WHERE handelse = 'behorighet' AND varde = 'alltid'), 0),
      'nar', coalesce(sum(n) FILTER (WHERE handelse = 'behorighet' AND varde = 'nar'), 0),
      'nekad', coalesce(sum(n) FILTER (WHERE handelse = 'behorighet' AND varde = 'nekad'), 0),
      'notiser_pa', coalesce(sum(n) FILTER (WHERE handelse = 'notiser' AND varde = 'pa'), 0),
      'notiser_nekad', coalesce(sum(n) FILTER (WHERE handelse = 'notiser' AND varde = 'nekad'), 0),
      'forsta_start', coalesce(sum(n) FILTER (WHERE handelse = 'forsta_starten'), 0),
      'forsta_varning', coalesce(sum(n) FILTER (WHERE handelse = 'forsta_varningen'), 0),
      'vaktdagar', coalesce(sum(n) FILTER (WHERE handelse = 'aktiv_dag'), 0),
      'varningar', coalesce(sum(n) FILTER (WHERE handelse = 'varning'), 0),
      'starter', coalesce(sum(n) FILTER (WHERE handelse = 'vakt_startad'), 0)
    ) AS v
    FROM per GROUP BY p
  ),
  dagar AS (
    SELECT jsonb_agg(jsonb_build_object('dag', dag, 'aktiva', aktiva, 'varningar', varningar, 'intro', intro) ORDER BY dag) AS v
    FROM (
      SELECT g::date AS dag,
        coalesce(sum(r.n) FILTER (WHERE r.handelse = 'aktiv_dag'), 0)::integer AS aktiva,
        coalesce(sum(r.n) FILTER (WHERE r.handelse = 'varning'), 0)::integer AS varningar,
        coalesce(sum(r.n) FILTER (WHERE r.handelse = 'onboarding_klar'), 0)::integer AS intro
      FROM generate_series(idag - 59, idag, interval '1 day') g
      LEFT JOIN r ON r.dag = g::date
      GROUP BY g
    ) x
  )
  SELECT jsonb_build_object(
    'idag', idag,
    'unika', (SELECT jsonb_build_object(
        'vecka', coalesce(sum(n) FILTER (WHERE varde = 'vecka' AND dag >= date_trunc('week', idag)::date), 0),
        'manad', coalesce(sum(n) FILTER (WHERE varde = 'manad' AND dag >= date_trunc('month', idag)::date), 0),
        'manad_namn', (ARRAY['januari','februari','mars','april','maj','juni','juli','augusti','september','oktober',
          'november','december'])[extract(month FROM idag)::int])
      FROM r WHERE handelse = 'aktiv_period'),
    'dagar_fonster', d,
    'nu', coalesce((SELECT v FROM tratt WHERE p = 'nu'), '{}'::jsonb),
    'fore', coalesce((SELECT v FROM tratt WHERE p = 'fore'), '{}'::jsonb),
    'per_dag', coalesce((SELECT v FROM dagar), '[]'::jsonb),
    'enheter', (SELECT jsonb_build_object(
        'delar', count(*),
        'ios', count(*) FILTER (WHERE app = 'ios'),
        'android', count(*) FILTER (WHERE app = 'android'),
        'notisadress', count(*) FILTER (WHERE pushtoken IS NOT NULL),
        'kommunvarning', count(*) FILTER (WHERE pushtoken IS NOT NULL AND kommunvarning),
        'erbjudanden', count(*) FILTER (WHERE erbjudanden),
        'med_lista', (SELECT count(DISTINCT id) FROM public.app_enhet_kommun),
        'nya', count(*) FILTER (WHERE uppdaterad > now() - make_interval(days => d)))
      FROM public.app_enhet),
    'kommuner', coalesce((SELECT jsonb_agg(jsonb_build_object('kommun', kommun, 'antal', antal) ORDER BY antal DESC, kommun)
      FROM public.app_enhet_kommun_stat()), '[]'::jsonb),
    'utskick', coalesce((SELECT jsonb_agg(u ORDER BY (u->>'skapad') DESC) FROM (
      SELECT jsonb_build_object('slag', slag, 'kommun', kommun, 'lan', lan, 'rubrik', rubrik, 'text', text,
        'skapad', skapad, 'klar', klar, 'skickade', skickade, 'fallna', fallna) AS u
      FROM public.push_utskick WHERE slag <> 'prov' AND skapad > now() - interval '14 days'
      ORDER BY skapad DESC LIMIT 20) z), '[]'::jsonb)
  ) INTO ut;
  RETURN ut;
END $$;
REVOKE ALL ON FUNCTION public.admin_oversikt(integer) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON FUNCTION public.admin_oversikt(integer) FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON FUNCTION public.admin_oversikt(integer) FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN GRANT EXECUTE ON FUNCTION public.admin_oversikt(integer) TO service_role; END IF;
END $$;
