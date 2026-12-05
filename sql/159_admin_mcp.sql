-- 159: den nya adminpanelen och Claude-kopplingen till den (DECISIONS #1060; Axel 5/12). Idempotent.
-- Fyra delar, alla bakom edge-funktionerna admin och admin-mcp med tjänstenyckeln. Inget här läses av appen eller sajten.
--
-- 1. admin_kort: teamets tavla (Nu, Nästa, Sedan, Klart) under Projektkartan på admin.halkvakt.se. Bengts projektkarta
--    (docs/projektkartan.json) är byggets karta och ändras bara i repot; tavlan är teamets lista över vad som görs.
-- 2. admin_mcp_klient, admin_mcp_kod, admin_mcp_nyckel: inloggningen för Claude (OAuth 2.1 med PKCE). En klient registrerar sig
--    själv, men en kod får den bara när en inloggad adminanvändare har godkänt den på admin.halkvakt.se/claude.html, och
--    nyckeln bär bara den användarens menyval, som läses om vid varje anrop. Koder och nycklar sparas som sha256, aldrig i klartext.
-- 3. admin_logg: varje ändring som görs genom admin-mcp, med vem och vad. Ingen läsning loggas.
-- 4. admin_oversikt(): startsidans tal i ett anrop. Bara summor: app_raknare är redan räknad per dygn, och app_enhet räknas i
--    sin helhet. Per kommun läses bara app_enhet_kommun_stat() (minst 20 telefoner, avrundat, sql/148), aldrig en rad per telefon.

CREATE TABLE IF NOT EXISTS admin_kort (
  id bigserial PRIMARY KEY,
  rubrik text NOT NULL CHECK (length(rubrik) BETWEEN 1 AND 120),
  text text NOT NULL DEFAULT '' CHECK (length(text) <= 2000),
  kolumn text NOT NULL DEFAULT 'nasta' CHECK (kolumn IN ('nu', 'nasta', 'sedan', 'klart')),
  omrade text NOT NULL DEFAULT '' CHECK (length(omrade) <= 30),
  agare text NOT NULL DEFAULT '' CHECK (length(agare) <= 40),
  ordning integer NOT NULL DEFAULT 0,
  skapad timestamptz NOT NULL DEFAULT now(),
  andrad timestamptz NOT NULL DEFAULT now(),
  andrad_av text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS admin_kort_kolumn_idx ON admin_kort (kolumn, ordning);

CREATE TABLE IF NOT EXISTS admin_mcp_klient (
  id text PRIMARY KEY,
  namn text NOT NULL DEFAULT '',
  omdirigering text[] NOT NULL,
  skapad timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_mcp_kod (
  hash text PRIMARY KEY,
  klient text NOT NULL REFERENCES admin_mcp_klient (id) ON DELETE CASCADE,
  anvandare uuid NOT NULL,
  omdirigering text NOT NULL,
  utmaning text NOT NULL,
  utgar timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_mcp_nyckel (
  hash text PRIMARY KEY,
  slag text NOT NULL CHECK (slag IN ('access', 'refresh')),
  klient text NOT NULL REFERENCES admin_mcp_klient (id) ON DELETE CASCADE,
  anvandare uuid NOT NULL,
  utgar timestamptz NOT NULL,
  skapad timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_mcp_nyckel_anvandare_idx ON admin_mcp_nyckel (anvandare);

CREATE TABLE IF NOT EXISTS admin_logg (
  id bigserial PRIMARY KEY,
  tid timestamptz NOT NULL DEFAULT now(),
  vem text NOT NULL,
  kanal text NOT NULL CHECK (kanal IN ('admin', 'claude')),
  gor text NOT NULL,
  detalj jsonb NOT NULL DEFAULT '{}'
);

ALTER TABLE admin_kort ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_mcp_klient ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_mcp_kod ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_mcp_nyckel ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_logg ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE admin_kort, admin_mcp_klient, admin_mcp_kod, admin_mcp_nyckel, admin_logg FROM PUBLIC;

-- Gallringen: koder och nycklar som gått ut, och klienter som aldrig fick en nyckel på ett dygn. Kl. 03.40 UTC.
CREATE OR REPLACE FUNCTION gallra_admin_mcp() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  n integer;
BEGIN
  DELETE FROM public.admin_mcp_kod WHERE utgar < now();
  DELETE FROM public.admin_mcp_nyckel WHERE utgar < now();
  GET DIAGNOSTICS n = ROW_COUNT;
  DELETE FROM public.admin_mcp_klient k WHERE k.skapad < now() - interval '1 day'
    AND NOT EXISTS (SELECT 1 FROM public.admin_mcp_nyckel y WHERE y.klient = k.id);
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.gallra_admin_mcp() FROM PUBLIC;

-- Startsidans tal. p_dagar är fönstret (7 eller 30); jämförelsen är lika många dagar innan. Dygnen är svenska, som räknarens.
CREATE OR REPLACE FUNCTION admin_oversikt(p_dagar integer DEFAULT 7) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  d integer := least(90, greatest(1, coalesce(p_dagar, 7)));
  idag date := (now() AT TIME ZONE 'Europe/Stockholm')::date;
  ut jsonb;
BEGIN
  WITH r AS (
    SELECT dag, handelse, varde, sum(antal)::integer AS n
    FROM public.app_raknare
    WHERE dag > idag - 2 * d - 30 AND dag <= idag
    GROUP BY dag, handelse, varde
  ),
  per AS (
    SELECT CASE WHEN dag > idag - d THEN 'nu' ELSE 'fore' END AS p, handelse, varde, sum(n)::integer AS n
    FROM r WHERE dag > idag - 2 * d GROUP BY 1, 2, 3
  ),
  tratt AS (
    SELECT p, jsonb_build_object(
      'intro', coalesce(sum(n) FILTER (WHERE handelse = 'onboarding_klar'), 0),
      'alltid', coalesce(sum(n) FILTER (WHERE handelse = 'behorighet' AND varde = 'alltid'), 0),
      'nar', coalesce(sum(n) FILTER (WHERE handelse = 'behorighet' AND varde = 'nar'), 0),
      'nekad', coalesce(sum(n) FILTER (WHERE handelse = 'behorighet' AND varde = 'nekad'), 0),
      'notiser_pa', coalesce(sum(n) FILTER (WHERE handelse = 'notiser' AND varde = 'pa'), 0),
      'notiser_nekad', coalesce(sum(n) FILTER (WHERE handelse = 'notiser' AND varde = 'nekad'), 0),
      'forsta_start', coalesce(sum(n) FILTER (WHERE handelse = 'forsta_starten'), 0),
      'forsta_varning', coalesce(sum(n) FILTER (WHERE handelse = 'forsta_varningen'), 0),
      'vaktdagar', coalesce(sum(n) FILTER (WHERE handelse = 'aktiv_dag'), 0),
      'varningar', coalesce(sum(n) FILTER (WHERE handelse = 'varning'), 0),
      'starter', coalesce(sum(n) FILTER (WHERE handelse = 'vakt_startad'), 0)
    ) AS v
    FROM per GROUP BY p
  ),
  dagar AS (
    SELECT jsonb_agg(jsonb_build_object('dag', dag, 'aktiva', aktiva, 'varningar', varningar, 'intro', intro) ORDER BY dag) AS v
    FROM (
      SELECT g::date AS dag,
        coalesce(sum(r.n) FILTER (WHERE r.handelse = 'aktiv_dag'), 0)::integer AS aktiva,
        coalesce(sum(r.n) FILTER (WHERE r.handelse = 'varning'), 0)::integer AS varningar,
        coalesce(sum(r.n) FILTER (WHERE r.handelse = 'onboarding_klar'), 0)::integer AS intro
      FROM generate_series(idag - 59, idag, interval '1 day') g
      LEFT JOIN r ON r.dag = g::date
      GROUP BY g
    ) x
  )
  SELECT jsonb_build_object(
    'idag', idag,
    'dagar_fonster', d,
    'nu', coalesce((SELECT v FROM tratt WHERE p = 'nu'), '{}'::jsonb),
    'fore', coalesce((SELECT v FROM tratt WHERE p = 'fore'), '{}'::jsonb),
    'per_dag', coalesce((SELECT v FROM dagar), '[]'::jsonb),
    'enheter', (SELECT jsonb_build_object(
        'delar', count(*),
        'ios', count(*) FILTER (WHERE app = 'ios'),
        'android', count(*) FILTER (WHERE app = 'android'),
        'notisadress', count(*) FILTER (WHERE pushtoken IS NOT NULL),
        'kommunvarning', count(*) FILTER (WHERE pushtoken IS NOT NULL AND kommunvarning),
        'erbjudanden', count(*) FILTER (WHERE erbjudanden),
        'med_lista', (SELECT count(DISTINCT id) FROM public.app_enhet_kommun),
        'nya', count(*) FILTER (WHERE uppdaterad > now() - make_interval(days => d)))
      FROM public.app_enhet),
    'kommuner', coalesce((SELECT jsonb_agg(jsonb_build_object('kommun', kommun, 'antal', antal) ORDER BY antal DESC, kommun)
      FROM public.app_enhet_kommun_stat()), '[]'::jsonb),
    'utskick', coalesce((SELECT jsonb_agg(u ORDER BY (u->>'skapad') DESC) FROM (
      SELECT jsonb_build_object('slag', slag, 'kommun', kommun, 'lan', lan, 'rubrik', rubrik, 'text', text,
        'skapad', skapad, 'klar', klar, 'skickade', skickade, 'fallna', fallna) AS u
      FROM public.push_utskick WHERE slag <> 'prov' AND skapad > now() - interval '14 days'
      ORDER BY skapad DESC LIMIT 20) z), '[]'::jsonb)
  ) INTO ut;
  RETURN ut;
END $$;
REVOKE ALL ON FUNCTION public.admin_oversikt(integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE admin_kort, admin_mcp_klient, admin_mcp_kod, admin_mcp_nyckel, admin_logg FROM anon;
    REVOKE ALL ON FUNCTION public.gallra_admin_mcp() FROM anon;
    REVOKE ALL ON FUNCTION public.admin_oversikt(integer) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE admin_kort, admin_mcp_klient, admin_mcp_kod, admin_mcp_nyckel, admin_logg FROM authenticated;
    REVOKE ALL ON FUNCTION public.gallra_admin_mcp() FROM authenticated;
    REVOKE ALL ON FUNCTION public.admin_oversikt(integer) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE admin_kort TO service_role;
    GRANT ALL ON TABLE admin_mcp_klient TO service_role;
    GRANT ALL ON TABLE admin_mcp_kod TO service_role;
    GRANT ALL ON TABLE admin_mcp_nyckel TO service_role;
    GRANT ALL ON TABLE admin_logg TO service_role;
    GRANT USAGE, SELECT, UPDATE ON SEQUENCE admin_kort_id_seq TO service_role;
    GRANT USAGE, SELECT, UPDATE ON SEQUENCE admin_logg_id_seq TO service_role;
    GRANT EXECUTE ON FUNCTION public.admin_oversikt(integer) TO service_role;
  END IF;
END $$;

-- pg_cron finns bara i Supabase; CI:s PostGIS saknar den (som i 130). Jobbnamnet ersätts vid omkörning.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'halkvakt-gallring-admin-mcp';
    PERFORM cron.schedule('halkvakt-gallring-admin-mcp', '40 3 * * *', 'SELECT gallra_admin_mcp()');
  END IF;
END $$;
