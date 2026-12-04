-- 155: platsdelningens gallring efter 12 månader i stället för 90 dygn (DECISIONS #1041; Axel 4/12 12:42). Idempotent.
-- Skälet, som det står överallt där tiden står: Halka är säsongsbunden. Med 90 dagar töms listan under sommaren, och nästa vinter
-- vet appen inte längre var du brukar köra. Med 12 månader följer listan med från en vinter till nästa.
-- 12 månader räknas som 365 dygn, här och i appen (Platsdelning.dagar), så att telefonens lista och serverns aldrig skiljer sig
-- med en skottdag. Samma funktion som 153 skrev, med samma sökväg (CLAUDE.md, #784); cronjobbet halkvakt-gallring-app-enhet
-- (sql/130, 03.35 UTC) anropar funktionen och behöver inte röras.
-- Kommunparens statistik (app_enhet_kommunpar_stat, sql/153) och kommunstatistiken (sql/148) har inget eget tidsfönster: de räknar
-- det som står i tabellerna, alltså från och med nu besök under upp till ett år. app-push regel om minst två dagar i en kommun
-- (supabase/functions/app-push) står kvar, liksom taket på tio kommuner i appen (huvudsessionens beslut, #1041).
CREATE OR REPLACE FUNCTION gallra_app_enhet() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  n integer;
BEGIN
  DELETE FROM public.app_enhet_kommun WHERE sedd < (now() AT TIME ZONE 'UTC')::date - 365;
  DELETE FROM public.app_enhet WHERE uppdaterad < now() - interval '365 days';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.gallra_app_enhet() FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.gallra_app_enhet() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.gallra_app_enhet() FROM authenticated;
  END IF;
END $$;
