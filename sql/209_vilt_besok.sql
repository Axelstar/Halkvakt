-- 209: besöken på viltsidorna, för hela landet och per kommun (kort #687, Bengt 21/12). Idempotent.
-- Sidorna laddar samma räknare som resten av halkvakt.se (assets/besok.js), så varje visning ligger redan i tabellen besok med sin
-- adress. Adminens statistik visar de fyrtio mest lästa sidorna, och där syns inte en kommuns sida. vilt_besok() räknar dem alla.
-- Inget nytt samlas in, och inget nytt lämnar besökarens webbläsare. besokare är dagsbesökare: samma person två dygn räknas två gånger.
-- ingangar är visningar där besökaren kom in till sajten på den sidan. appklick är klick vidare till App Store eller Google Play.
-- TILLBAKA: DROP FUNCTION vilt_besok(date, date);
CREATE OR REPLACE FUNCTION vilt_besok(p_fran date, p_till date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  ut jsonb;
BEGIN
  IF p_fran IS NULL OR p_till IS NULL OR p_till < p_fran OR p_till - p_fran > 400 THEN
    RAISE EXCEPTION 'vilt_besok: fel datum';
  END IF;
  WITH r AS (
    SELECT (ts AT TIME ZONE 'Europe/Stockholm')::date AS dag, split_part(regexp_replace(sida, 'index\.html$', ''), '/', 3) AS del,
           typ = 'visning' AS visning, kalla <> '(intern)' AS utifran, besokare
    FROM public.besok
    WHERE ts >= (p_fran::timestamp AT TIME ZONE 'Europe/Stockholm') AND ts < ((p_till + 1)::timestamp AT TIME ZONE 'Europe/Stockholm')
      AND sida LIKE '/vilt/%' AND NOT oss
  ), per AS (
    SELECT del, count(*) FILTER (WHERE visning)::integer AS visningar, count(*) FILTER (WHERE visning AND utifran)::integer AS ingangar,
           count(*) FILTER (WHERE NOT visning)::integer AS appklick,
           count(DISTINCT (dag, besokare)) FILTER (WHERE visning AND besokare <> '')::integer AS besokare
    FROM r GROUP BY GROUPING SETS ((del), ())
  ), rad AS (
    SELECT del, visningar, jsonb_build_object('visningar', visningar, 'besokare', besokare, 'ingangar', ingangar, 'appklick', appklick) AS j FROM per
  )
  SELECT jsonb_build_object(
    'fran', p_fran, 'till', p_till,
    'totalt', (SELECT j FROM rad WHERE del IS NULL),
    'riket', (SELECT j FROM rad WHERE del = ''),
    'olycka', (SELECT j FROM rad WHERE del = 'olycka'),
    'kommuner', coalesce((SELECT jsonb_agg(jsonb_build_object('slug', del) || j ORDER BY visningar DESC, del) FROM rad
      WHERE del NOT IN ('', 'olycka')), '[]'::jsonb),
    'per_dag', coalesce((SELECT jsonb_agg(jsonb_build_object('dag', dag, 'riket', riket, 'kommuner', kommuner) ORDER BY dag) FROM (
      SELECT dag, count(*) FILTER (WHERE del = '')::integer AS riket, count(*) FILTER (WHERE del NOT IN ('', 'olycka'))::integer AS kommuner
      FROM r WHERE visning GROUP BY dag) d), '[]'::jsonb)
  ) INTO ut;
  RETURN ut;
END $$;
REVOKE ALL ON FUNCTION public.vilt_besok(date, date) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.vilt_besok(date, date) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.vilt_besok(date, date) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.vilt_besok(date, date) TO service_role;
  END IF;
END $$;
