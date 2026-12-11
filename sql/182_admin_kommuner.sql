-- 182: sidan Förare och kommuner visar exakta tal per kommun, bara internt (DECISIONS #1111; Axel 11/12). Idempotent.
-- admin_kommuner(): antal telefoner per kommun (den senaste kommunen ur app_enhet) och per kommunpar (ur app_enhet_kommun),
-- exakt och utan gränsen 20, för adminsidan bakom menyvalet statistik i edge-funktionen admin. Bara summor per kommun och par:
-- ingen rad per telefon, inget id, ingen tid. Statistik som visas utanför Halkvakt går fortfarande bara genom
-- app_enhet_kommun_stat() och app_enhet_kommunpar_stat() (sql/148, sql/153), avrundat och aldrig under tjugo telefoner.
-- Integritetspolicyn säger samma sak från samma dag som funktionen körs i driften.
CREATE OR REPLACE FUNCTION admin_kommuner() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
BEGIN
  RETURN jsonb_build_object(
    'kommuner', coalesce((SELECT jsonb_agg(jsonb_build_object('kommun', kommun, 'antal', n) ORDER BY n DESC, kommun)
      FROM (SELECT kommun, count(*)::integer AS n FROM public.app_enhet WHERE kommun IS NOT NULL GROUP BY kommun) x), '[]'::jsonb),
    'par', coalesce((SELECT jsonb_agg(jsonb_build_object('a', a, 'b', b, 'antal', n) ORDER BY n DESC, a, b)
      FROM (SELECT a.kommun AS a, b.kommun AS b, count(*)::integer AS n
            FROM public.app_enhet_kommun a JOIN public.app_enhet_kommun b ON b.id = a.id AND b.kommun > a.kommun
            GROUP BY a.kommun, b.kommun ORDER BY count(*) DESC, a.kommun, b.kommun LIMIT 50) y), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.admin_kommuner() FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.admin_kommuner() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.admin_kommuner() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.admin_kommuner() TO service_role;
  END IF;
END $$;
