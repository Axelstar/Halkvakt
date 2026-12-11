-- 182: Releaser i admin.halkvakt.se (DECISIONS #1111, FÖRSLAG). Idempotent.
-- admin_releaser: förslag på releaser och det som har släppts, per plattform (iphone, android, webb), med version, datum,
-- en kort överblick och länkar till artefakten och Claudes beskrivningssida. Sidan Teamet → Releaser skriver raderna
-- (edge-funktionen admin, delen releaser, under menyvalet prioriteringar).
-- status: forslag (datum = tänkt datum, får saknas) eller slappt (datum = när den gick ut).
CREATE TABLE IF NOT EXISTS admin_releaser (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'forslag' CHECK (status IN ('forslag', 'slappt')),
  plattform text NOT NULL CHECK (plattform IN ('iphone', 'android', 'webb')),
  version text NOT NULL DEFAULT '' CHECK (length(version) <= 40),
  datum date,
  rubrik text NOT NULL CHECK (length(rubrik) BETWEEN 1 AND 120),
  overblick text NOT NULL DEFAULT '' CHECK (length(overblick) <= 4000),
  artifakt text CHECK (artifakt IS NULL OR artifakt ~ '^https://'),
  beskrivning text CHECK (beskrivning IS NULL OR beskrivning ~ '^https://'),
  skapad timestamptz NOT NULL DEFAULT now(),
  andrad timestamptz NOT NULL DEFAULT now(),
  andrad_av text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS admin_releaser_datum_idx ON admin_releaser (datum DESC NULLS FIRST);
ALTER TABLE admin_releaser ENABLE ROW LEVEL SECURITY;

-- Låst dubbelt: RLS utan policy och REVOKE. Bara service_role (admin-funktionen) når tabellen.
REVOKE ALL ON TABLE admin_releaser FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE admin_releaser FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE admin_releaser FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE admin_releaser TO service_role;
  END IF;
END $$;

-- Det som redan har släppts, ur STATUS.md (raden står i overblick). Läggs bara in när tabellen är tom.
INSERT INTO admin_releaser (status, plattform, version, datum, rubrik, overblick, andrad_av)
SELECT * FROM (VALUES
  ('slappt', 'iphone', '0.4.0', DATE '2026-11-14', 'iPhone 0.4.0 i App Store', 'Godkänd av App Review enligt App Store Connects svar (STATUS 14/11).', 'sql/182'),
  ('slappt', 'android', '0.4.0 (49)', DATE '2026-11-14', 'Android 0.4.0 i Google Play', 'Publicerad i produktion, med introduktionen och nya butikssidan (STATUS 14/11, DECISIONS #862).', 'sql/182'),
  ('slappt', 'iphone', '0.4.1 (73)', DATE '2026-11-25', 'iPhone 0.4.1 i App Store', 'Ute i App Store enligt Bengt (STATUS 25/11).', 'sql/182'),
  ('slappt', 'iphone', '0.4.2 (76)', DATE '2026-11-27', 'iPhone 0.4.2 i App Store', 'Släppt av Axel (STATUS 27/11).', 'sql/182'),
  ('slappt', 'android', '0.4.2 (79)', DATE '2026-11-28', 'Android 0.4.2 i Google Play', 'Godkänd av Google och publicerad till alla 28/11 00.03, med självstarten rättad (STATUS 28/11, DECISIONS #974, #975).', 'sql/182')
) AS v(status, plattform, version, datum, rubrik, overblick, andrad_av)
WHERE NOT EXISTS (SELECT 1 FROM admin_releaser);
