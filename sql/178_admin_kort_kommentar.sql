-- 178: kommentarer på korten i Projektkartan på admin.halkvakt.se (Axel 10/12, DECISIONS #1098).
-- En rad per kommentar, med vem (inloggningens e-post) och när. Tas kortet bort följer kommentarerna med.
-- Låst dubbelt som admin_kort (sql/159): RLS utan policy och REVOKE. Bara admin-funktionen når tabellen, med tjänstenyckeln.

CREATE TABLE IF NOT EXISTS admin_kort_kommentar (
  id bigserial PRIMARY KEY,
  kort bigint NOT NULL REFERENCES admin_kort (id) ON DELETE CASCADE,
  text text NOT NULL CHECK (length(text) BETWEEN 1 AND 2000),
  av text NOT NULL,
  skapad timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_kort_kommentar_kort_idx ON admin_kort_kommentar (kort, skapad);

ALTER TABLE admin_kort_kommentar ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE admin_kort_kommentar FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE admin_kort_kommentar FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE admin_kort_kommentar FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE admin_kort_kommentar TO service_role;
    GRANT USAGE, SELECT, UPDATE ON SEQUENCE admin_kort_kommentar_id_seq TO service_role;
  END IF;
END $$;
