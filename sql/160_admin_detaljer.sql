-- 160: adminpanelens detaljsidor (DECISIONS #1065; Axel 5/12). Idempotent.
-- admin_detaljer(p_dagar) lämnar det som sidorna Motorn, Varningar, Samtycken, Appversioner och Förare och kommuner behöver,
-- i ett anrop, bakom menyvalet statistik i edge-funktionerna admin och admin-mcp. Samma regler som admin_oversikt() (sql/159):
-- - Appens räknare är redan summor per dygn utan id (#772); här summeras de bara vidare.
-- - Ur platsdelningen bara summor: kommunparen (telefoner som varit i båda kommunerna) visas bara för par med minst 20 telefoner,
--   avrundat till tiotal, som kommunerna i app_enhet_kommun_stat() (sql/148, #977). Ingen rad per telefon lämnar funktionen.
-- - Motorn: senaste hämtningen per källa (sync_state), senaste vädermätningen och de schemalagda jobbens senaste körning ur pg_cron.
CREATE OR REPLACE FUNCTION admin_detaljer(p_dagar integer DEFAULT 7) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  d integer := least(90, greatest(1, coalesce(p_dagar, 7)));
  idag date := (now() AT TIME ZONE 'Europe/Stockholm')::date;
  jobb jsonb := '[]'::jsonb;
  ut jsonb;
BEGIN
  -- pg_cron finns bara i Supabase (som i sql/130); utan den blir listan tom.
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    EXECUTE $q$
      SELECT coalesce(jsonb_agg(x ORDER BY x->>'namn'), '[]'::jsonb) FROM (
        SELECT jsonb_build_object(
          'namn', j.jobname, 'schema', j.schedule, 'aktiv', j.active,
          'senast', s.start_time, 'status', s.status,
          'fel_dygn', (SELECT count(*) FROM cron.job_run_details f WHERE f.jobid = j.jobid AND f.status = 'failed'
                         AND f.start_time > now() - interval '24 hours')) AS x
        FROM cron.job j
        LEFT JOIN LATERAL (SELECT r.start_time, r.status FROM cron.job_run_details r WHERE r.jobid = j.jobid
                           ORDER BY r.start_time DESC LIMIT 1) s ON true
        WHERE j.jobname LIKE 'halkvakt-%' OR j.jobname LIKE 'puls-%') y
    $q$ INTO jobb;
  END IF;

  WITH r AS (
    SELECT dag, app, version, handelse, varde, sum(antal)::integer AS n
    FROM public.app_raknare WHERE dag > idag - 60 AND dag <= idag
    GROUP BY dag, app, version, handelse, varde
  )
  SELECT jsonb_build_object(
    'idag', idag,
    'dagar_fonster', d,
    'versioner', coalesce((SELECT jsonb_agg(v ORDER BY (v->>'vaktdagar')::int DESC) FROM (
        SELECT jsonb_build_object('app', app, 'version', nullif(version, ''), 'vaktdagar', sum(n),
          'senaste_dygnet', coalesce(sum(n) FILTER (WHERE dag = idag - 1), 0)) AS v
        FROM r WHERE handelse = 'aktiv_dag' AND dag > idag - d GROUP BY app, version) x), '[]'::jsonb),
    'fel_per_version', coalesce((SELECT jsonb_agg(v) FROM (
        SELECT jsonb_build_object('app', app, 'version', nullif(version, ''), 'fel', varde, 'antal', sum(n)) AS v
        FROM r WHERE handelse = 'fel' AND dag > idag - d GROUP BY app, version, varde ORDER BY sum(n) DESC LIMIT 30) x), '[]'::jsonb),
    'versioner_per_dag', coalesce((SELECT jsonb_agg(v ORDER BY v->>'dag') FROM (
        SELECT jsonb_build_object('dag', dag, 'per', jsonb_object_agg(app || ' ' || coalesce(nullif(version, ''), '?'), n)) AS v
        FROM (SELECT dag, app, version, sum(n)::integer AS n FROM r WHERE handelse = 'aktiv_dag' AND dag > idag - 30
              GROUP BY dag, app, version) z GROUP BY dag) x), '[]'::jsonb),
    'val_per_dag', coalesce((SELECT jsonb_agg(v ORDER BY v->>'dag') FROM (
        SELECT jsonb_build_object('dag', dag,
          'intro', coalesce(sum(n) FILTER (WHERE handelse = 'onboarding_klar'), 0),
          'alltid', coalesce(sum(n) FILTER (WHERE handelse = 'behorighet' AND varde = 'alltid'), 0),
          'nar', coalesce(sum(n) FILTER (WHERE handelse = 'behorighet' AND varde = 'nar'), 0),
          'nekad', coalesce(sum(n) FILTER (WHERE handelse = 'behorighet' AND varde = 'nekad'), 0),
          'notiser_pa', coalesce(sum(n) FILTER (WHERE handelse = 'notiser' AND varde = 'pa'), 0),
          'notiser_nekad', coalesce(sum(n) FILTER (WHERE handelse = 'notiser' AND varde = 'nekad'), 0)) AS v
        FROM r WHERE dag > idag - 30 GROUP BY dag) x), '[]'::jsonb),
    'varningar', coalesce((SELECT jsonb_agg(v ORDER BY (v->>'nu')::int DESC) FROM (
        SELECT jsonb_build_object('fara', split_part(varde, ':', 1),
          'nu', coalesce(sum(n) FILTER (WHERE dag > idag - d), 0),
          'fore', coalesce(sum(n) FILTER (WHERE dag <= idag - d AND dag > idag - 2 * d), 0)) AS v
        FROM r WHERE handelse = 'varning' GROUP BY split_part(varde, ':', 1)) x), '[]'::jsonb),
    'avstand', coalesce((SELECT jsonb_agg(v) FROM (
        SELECT jsonb_build_object('avstand', split_part(varde, ':', 2), 'antal', sum(n)) AS v
        FROM r WHERE handelse = 'varning' AND dag > idag - d GROUP BY split_part(varde, ':', 2)) x), '[]'::jsonb),
    'varningar_per_dag', coalesce((SELECT jsonb_agg(v ORDER BY v->>'dag') FROM (
        SELECT jsonb_build_object('dag', dag, 'per', jsonb_object_agg(fara, n)) AS v
        FROM (SELECT dag, split_part(varde, ':', 1) AS fara, sum(n)::integer AS n FROM r
              WHERE handelse = 'varning' AND dag > idag - 30 GROUP BY 1, 2) z GROUP BY dag) x), '[]'::jsonb),
    'banner', (SELECT jsonb_build_object('visad', coalesce(sum(n) FILTER (WHERE varde = 'visad'), 0),
        'tyst', coalesce(sum(n) FILTER (WHERE varde = 'tyst'), 0)) FROM r WHERE handelse = 'banner' AND dag > idag - d),
    'ersatta', (SELECT coalesce(sum(n), 0) FROM r WHERE handelse = 'varning_ersatt' AND dag > idag - d),
    'par', coalesce((SELECT jsonb_agg(v ORDER BY (v->>'antal')::int DESC) FROM (
        SELECT jsonb_build_object('a', a.kommun, 'b', b.kommun, 'antal', (round(count(*) / 10.0) * 10)::integer) AS v
        FROM public.app_enhet_kommun a JOIN public.app_enhet_kommun b ON b.id = a.id AND b.kommun > a.kommun
        GROUP BY a.kommun, b.kommun HAVING count(*) >= 20 ORDER BY count(*) DESC LIMIT 30) x), '[]'::jsonb),
    'motorn', jsonb_build_object(
      'kallor', coalesce((SELECT jsonb_agg(jsonb_build_object('kalla', source, 'senast', synced_at) ORDER BY source) FROM public.sync_state), '[]'::jsonb),
      'senaste_matning', (SELECT max(sample_time) FROM public.weather_observations WHERE sample_time > now() - interval '2 days'),
      'jobb', jobb)
  ) INTO ut;
  RETURN ut;
END $$;
REVOKE ALL ON FUNCTION public.admin_detaljer(integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.admin_detaljer(integer) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.admin_detaljer(integer) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.admin_detaljer(integer) TO service_role;
  END IF;
END $$;
