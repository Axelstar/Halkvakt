-- 208: APPENS BRYTARE (DECISIONS #1168; Bengts förslag 20/12, Axel: alla tretton, allt på). Varje ny funktion i Android 0.4.5 och
-- 0.4.6 har en brytare som Bengt eller Axel trycker på i GitHub (scripts/appbrytaren.ts, .github/workflows/appbrytaren.yml). En logg,
-- inte en flagga: varje tryck är en rad med vem och när, och läget per brytare är det senaste trycket. Utan tryck gäller
-- standardläget i supabase/functions/publicera/appbrytare.ts (allt på). Publiceringen skriver läget i live.json under nyckeln
-- "android", som appen redan hämtar; går tabellen inte att läsa utelämnas nyckeln, och appen behåller det den sparat.

CREATE TABLE IF NOT EXISTS app_brytare (
  id bigserial PRIMARY KEY,
  tid timestamptz NOT NULL DEFAULT now(),
  namn text NOT NULL CHECK (namn ~ '^[a-z_]{2,40}$'),
  lage boolean NOT NULL,
  vem text NOT NULL CHECK (vem IN ('bengt', 'axel')),
  korning text
);
COMMENT ON TABLE app_brytare IS 'Appens brytare (DECISIONS #1168): ett tryck per rad. Läget per namn är det senaste trycket; utan tryck gäller standardläget i publicera.';

-- Det senaste trycket per namn som {namn: läge}. Ordningen räknas på id, inte på tid.
CREATE OR REPLACE FUNCTION app_brytare_lage() RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
BEGIN
  RETURN coalesce((SELECT jsonb_object_agg(namn, lage) FROM (
    SELECT DISTINCT ON (namn) namn, lage FROM app_brytare ORDER BY namn, id DESC) s), '{}'::jsonb);
END $$;
COMMENT ON FUNCTION app_brytare_lage() IS 'Appens brytare (DECISIONS #1168): det senaste trycket per namn. Bara service-rollen.';

-- Låst dubbelt (CLAUDE.md): RLS utan policy och REVOKE; service_role får sina rättigheter i samma fil (#653).
ALTER TABLE app_brytare ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE app_brytare FROM PUBLIC;
REVOKE ALL ON FUNCTION app_brytare_lage() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE app_brytare FROM anon; REVOKE ALL ON SEQUENCE app_brytare_id_seq FROM anon;
    REVOKE ALL ON FUNCTION app_brytare_lage() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE app_brytare FROM authenticated; REVOKE ALL ON SEQUENCE app_brytare_id_seq FROM authenticated;
    REVOKE ALL ON FUNCTION app_brytare_lage() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE app_brytare TO service_role;
    GRANT USAGE, SELECT, UPDATE ON SEQUENCE app_brytare_id_seq TO service_role;
    GRANT EXECUTE ON FUNCTION app_brytare_lage() TO service_role;
  END IF;
END $$;
