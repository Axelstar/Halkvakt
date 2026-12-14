-- 192: BRYTAREN FÖR KOMMUNVARNINGARNA FRÅN ADMINSIDAN (kort #702, DECISIONS #1066, #1067). Idempotent. Kräver sql/157.
--
-- Adminsidan Notiser byter läge genom kommunvarningar_lage som service_role. Funktionen slår också på eller av jobbet
-- halkvakt-app-push i pg_cron, och service_role har ingen rätt till schemat cron. 14/12 21.00 UTC svarade adminsidan därför "kunde
-- inte byta läge" när Skarp valdes, och läget stod kvar på skugga. Av och Skugga går samma väg, så nödstoppet föll på samma sätt.
-- Testdatabasen saknar pg_cron, så integrationstestet kunde inte se det.
--
-- Nu körs funktionen med ägarens rättigheter (postgres, som skapade jobbet). Sökvägen är redan fast (sql/157), argumentet prövas mot
-- tre värden, och bara service_role får anropa den. Läget ändras inte här.
ALTER FUNCTION public.kommunvarningar_lage(text) SECURITY DEFINER;

DO $$
DECLARE agare text := (SELECT pg_get_userbyid(proowner) FROM pg_proc WHERE oid = 'public.kommunvarningar_lage(text)'::regprocedure);
BEGIN
  REVOKE ALL ON FUNCTION public.kommunvarningar_lage(text) FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON FUNCTION public.kommunvarningar_lage(text) FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON FUNCTION public.kommunvarningar_lage(text) FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN GRANT EXECUTE ON FUNCTION public.kommunvarningar_lage(text) TO service_role; END IF;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') AND NOT has_schema_privilege(agare, 'cron', 'USAGE') THEN
    RAISE EXCEPTION 'sql/192: ägaren % har ingen rätt till schemat cron, så brytaren kan inte slå om jobbet', agare;
  END IF;
END $$;
