-- 169: Trendar (DECISIONS #1083). Idempotent.
-- social_konton: Instagramkonton om trafik och säkerhet som Halkvakt bevakar, lagda till och borttagna på admin.halkvakt.se
--   (Sociala medier → Trendar). marknadsforing/trender.mjs (trender.yml, en gång om dygnet) läser varje aktivt konto med
--   Instagrams Business Discovery och skriver namnet, följarna, profilbilden och läget: ok, saknas (inget företags- eller
--   kreatörskonto med det namnet) eller fel.
-- social_trender: kontonas senaste inlägg (högst 30 dagar gamla, rader äldre än 60 dagar tas bort), med likes, kommentarer,
--   visningar och poang = engagemanget i förhållande till kontots eget median (1 = ett vanligt inlägg för kontot).
-- social_tips.inspiration: det inlägg i social_trender som ett tips tog inspiration av, när Claude föreslog det utifrån en trend.
-- Texterna och bilderna är andras och ligger bara här, aldrig i det publika repot.
CREATE TABLE IF NOT EXISTS social_konton (
  anvandarnamn text PRIMARY KEY CHECK (anvandarnamn ~ '^[a-z0-9._]{1,30}$'),
  namn text,
  foljare integer,
  inlagg integer,
  profilbild text,
  status text NOT NULL DEFAULT 'ny' CHECK (status IN ('ny', 'ok', 'saknas', 'fel')),
  fel text,
  hamtad timestamptz,
  aktiv boolean NOT NULL DEFAULT true,
  tillagd timestamptz NOT NULL DEFAULT now(),
  tillagd_av text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS social_trender (
  id text PRIMARY KEY,
  konto text NOT NULL REFERENCES social_konton (anvandarnamn) ON DELETE CASCADE,
  tid timestamptz NOT NULL,
  typ text,
  text text NOT NULL DEFAULT '',
  lank text,
  bild text,
  gilla integer,
  kommentarer integer,
  visningar integer,
  poang numeric NOT NULL,
  hamtad timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS social_trender_tid_idx ON social_trender (tid);

ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS inspiration text REFERENCES social_trender (id) ON DELETE SET NULL;

ALTER TABLE social_konton ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_trender ENABLE ROW LEVEL SECURITY;

-- Låst dubbelt: RLS utan policy och REVOKE. Bara service_role (admin och admin-mcp) och flödets egen anslutning når tabellerna.
REVOKE ALL ON TABLE social_konton, social_trender FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE social_konton, social_trender FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE social_konton, social_trender FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE social_konton TO service_role;
    GRANT ALL ON TABLE social_trender TO service_role;
  END IF;
END $$;

-- Startlistan: svenska konton om trafik, säkerhet och väder, valda 9/12 av Claude. Användarnamnen är inte prövade: den första
-- hämtningen markerar ett namn som inte finns som företags- eller kreatörskonto som "saknas", och admin rättar eller tar bort det.
INSERT INTO social_konton (anvandarnamn, tillagd_av) VALUES
  ('trafikverket', 'startlistan'), ('ntf_sverige', 'startlistan'), ('polisen_sverige', 'startlistan'),
  ('smhi', 'startlistan'), ('folksam', 'startlistan'), ('motormannen', 'startlistan'),
  ('vibilagare', 'startlistan'), ('teknikensvarld', 'startlistan')
ON CONFLICT (anvandarnamn) DO NOTHING;
