-- APNS KEY: THE SIGNED TOKEN app-push SHOWS APPLE (DECISIONS #1136). Apple refuses a provider token that is replaced more often than
-- once every 20 minutes (429 TooManyProviderTokenUpdates) and accepts one for up to 60 minutes. app-push signed a new token in every
-- call (every minute, and calls can overlap), so on the first morning with live municipality notices (15/12) 234 iPhone notices of 575
-- were refused 06.04–06.37. The token is kept here and reused for 40 minutes: one row, replaced only when it is older than that.
--
-- The token is not the key: it is a signed claim (team id, key id, time) that Apple accepts for an hour; the key stays in APNS_KEY_P8.
-- Only service_role reads the table. ORDER: before the new app-push is deployed (the old one does not read it). BACK: drop the table
-- and deploy the old app-push. Idempotent.
CREATE TABLE IF NOT EXISTS apns_nyckel (
  en    boolean PRIMARY KEY DEFAULT true CHECK (en),   -- one row
  token text NOT NULL,
  iat   timestamptz NOT NULL                           -- when the token was signed (its iat)
);
COMMENT ON TABLE apns_nyckel IS 'The APNs provider token app-push reuses for 40 minutes (sql/195, DECISIONS #1136). One row.';
ALTER TABLE apns_nyckel ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN GRANT ALL ON TABLE apns_nyckel TO service_role; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE apns_nyckel FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE apns_nyckel FROM authenticated; END IF;
END $$;
