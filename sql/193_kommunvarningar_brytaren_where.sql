-- 193: BRYTAREN FÖR KOMMUNVARNINGARNA, DET ANDRA FELET (kort #702, DECISIONS #1066, #1067). Idempotent. Kräver sql/157 och sql/192.
--
-- Efter sql/192 svarade adminsidan fortfarande "kunde inte byta läge" (14/12 21.10 UTC). Brytartabellen har en enda rad, och funktionen
-- uppdaterade den utan WHERE. Supabase laddar tillägget safeupdate för rollen authenticator, som varje anrop genom API:et går in med, och
-- det nekar en UPDATE eller DELETE utan WHERE i hela anslutningen, också i en funktion med ägarens rättigheter. DB-knappen och
-- testdatabasen går inte genom API:et och ser aldrig felet.
--
-- Samma funktion som i sql/157 med två skillnader: WHERE en (radens nyckel, alltid sann) och SECURITY DEFINER från sql/192. Rättigheterna
-- från sql/192 står kvar vid CREATE OR REPLACE. Läget ändras inte här.
CREATE OR REPLACE FUNCTION kommunvarningar_lage(p_lage text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE j bigint;
BEGIN
  IF p_lage NOT IN ('av', 'skugga', 'skarp') THEN RAISE EXCEPTION 'kommunvarningar_lage: av, skugga eller skarp (fick %)', p_lage; END IF;
  UPDATE kommunvarning_brytare SET lage = p_lage, andrad = now() WHERE en;
  PERFORM kommunvarningar_stoppa(CASE WHEN p_lage = 'av' THEN NULL ELSE p_lage END);
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    EXECUTE 'SELECT jobid FROM cron.job WHERE jobname = ''halkvakt-app-push''' INTO j;
    IF j IS NULL AND p_lage = 'skarp' THEN RAISE EXCEPTION 'kommunvarningar_lage: jobbet halkvakt-app-push saknas (sql/157)'; END IF;
    IF j IS NOT NULL THEN EXECUTE 'SELECT cron.alter_job($1, active := $2)' USING j, p_lage = 'skarp'; END IF;
  END IF;
  RETURN 'kommunvarningar: ' || p_lage;
END $$;
