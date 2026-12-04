-- 157: KOMMUNVARNINGARNA AUTOMATISKT, I SKUGGA FÖRST (DECISIONS #1054; Axel 4/12 19.30: "Detta måste vara automatiskt."). Idempotent.
--
-- Källan är SMHI:s egna varningar för plötslig ishalka (event BLACK_ICE: "Plötslig ishalka" gul, "Plötslig ishalka och
-- isbeläggning" orange; ingest var timme till smhi_warnings, sql/001). Snöfall (SNOW) och vind tas inte med: SMHI kallar dem inte
-- halka, och texten får inte säga mer än källan. Varje varningsyta läggs mot kommunernas ytor (sql/156), och en kommun räknas
-- när minst en fjärdedel av dess yta ligger i varningsytan (min_andel i kommunvarning_kandidater; DECISIONS #1054 bär talen bakom valet).
--
-- Reglerna (en rad i kommunvarning per varning, kommun och nivå):
--   * Ny rad bara för en NY varning i kommunen eller en HÖJD nivå. Samma eller lägre nivå ger ingenting (UNIQUE och NOT EXISTS).
--   * Tyst 22–06 svensk tid: ett beslut då väntar till 06.00 och går bara om varningen gäller då (finns i flödet, slutet inte nått).
--   * En varning vars giltighet har gått ut skickas aldrig.
--   * Högst en kommunvarning per telefon och svenskt dygn, utom när nivån är högre än den telefonen redan fått (kommunvarning_mottagare).
--   * Brytaren kommunvarning_brytare: av (inget alls, köade utskick stängs), skugga (skriver vad som skulle gå, skickar inget),
--     skarp (lägger utskick i push_utskick, som app-push skickar). Från början skugga. Skarpt är Axels beslut:
--       SELECT kommunvarningar_lage('skarp');
-- Ingen rad per telefon sparas: telefoner är ett antal. Mottagarna räknas ur app_enhet med samma urval som app-push.

CREATE TABLE IF NOT EXISTS kommunvarning_brytare (
  en boolean PRIMARY KEY DEFAULT true CHECK (en),
  lage text NOT NULL CHECK (lage IN ('av', 'skugga', 'skarp')),
  andrad timestamptz NOT NULL DEFAULT now()
);
INSERT INTO kommunvarning_brytare (en, lage) VALUES (true, 'skugga') ON CONFLICT (en) DO NOTHING;

CREATE TABLE IF NOT EXISTS kommunvarning (
  nr bigserial PRIMARY KEY,
  lage text NOT NULL CHECK (lage IN ('skugga', 'skarp', 'torr')),   -- torr = torrkörningen ur arkivet
  warning_id bigint NOT NULL,                                       -- SMHI:s varnings-id
  kommun text NOT NULL CHECK (kommun ~ '^[0-9]{4}$'),
  niva smallint NOT NULL CHECK (niva BETWEEN 1 AND 3),               -- 1 gul, 2 orange, 3 röd
  ord text NOT NULL,
  beslutad timestamptz NOT NULL,
  skickas timestamptz NOT NULL,                                      -- tidigast; efter tysta timmar 06.00
  status text NOT NULL DEFAULT 'väntar'
    CHECK (status IN ('väntar', 'skugga', 'skickad', 'ingen', 'förföll', 'ersatt', 'stoppad')),
  ordning bigint,                                                    -- i vilken ordning raderna gick ut, för dygnstaket
  skickad timestamptz,
  rubrik text CHECK (length(rubrik) BETWEEN 1 AND 60),
  text text CHECK (length(text) BETWEEN 1 AND 180),
  telefoner integer CHECK (telefoner >= 0),
  utskick bigint REFERENCES push_utskick (id),
  UNIQUE (lage, warning_id, kommun, niva)
);
CREATE SEQUENCE IF NOT EXISTS kommunvarning_ordning_seq;
CREATE INDEX IF NOT EXISTS kommunvarning_status_idx ON kommunvarning (lage, status);
CREATE INDEX IF NOT EXISTS kommunvarning_utskick_idx ON kommunvarning (utskick);

ALTER TABLE kommunvarning_brytare ENABLE ROW LEVEL SECURITY;
ALTER TABLE kommunvarning ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE kommunvarning_brytare, kommunvarning FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE kommunvarning_brytare, kommunvarning FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE kommunvarning_brytare, kommunvarning FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE kommunvarning_brytare TO service_role;
    GRANT ALL ON TABLE kommunvarning TO service_role;
    GRANT USAGE, SELECT, UPDATE ON SEQUENCE kommunvarning_nr_seq TO service_role;
    GRANT USAGE, SELECT, UPDATE ON SEQUENCE kommunvarning_ordning_seq TO service_role;
  END IF;
END $$;

-- SMHI:s nivå som tal. MESSAGE och okänt är NULL och tas aldrig med.
CREATE OR REPLACE FUNCTION kommunvarning_niva(level_code text) RETURNS smallint LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE level_code WHEN 'YELLOW' THEN 1 WHEN 'ORANGE' THEN 2 WHEN 'RED' THEN 3 END::smallint
$$;
-- Händelsen i notisens ord. Bara SMHI:s halka; allt annat är NULL och tas inte med.
CREATE OR REPLACE FUNCTION kommunvarning_ord(event_code text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE event_code WHEN 'BLACK_ICE' THEN 'blixthalka' END
$$;
-- Tysta timmar 22–06 svensk tid: tiden då ett beslut fattat vid t tidigast får gå.
CREATE OR REPLACE FUNCTION kommunvarning_tyst_till(t timestamptz) RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN extract(hour FROM t AT TIME ZONE 'Europe/Stockholm') >= 22
      THEN ((t AT TIME ZONE 'Europe/Stockholm')::date + 1 + time '06:00') AT TIME ZONE 'Europe/Stockholm'
    WHEN extract(hour FROM t AT TIME ZONE 'Europe/Stockholm') < 6
      THEN ((t AT TIME ZONE 'Europe/Stockholm')::date + time '06:00') AT TIME ZONE 'Europe/Stockholm'
    ELSE t END
$$;

-- Notisens två rader. Rubriken: "<Gul|Orange|Röd> varning för <ord> i <kommun>". Texten säger när, så som SMHI anger det
-- (ungefärliga tider, avrundade till hel timme) och att det gäller delar av kommunen när varningsytan inte täcker den.
CREATE OR REPLACE FUNCTION kommunvarning_rubrik(niva smallint, ord text, namn text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT (ARRAY['Gul', 'Orange', 'Röd'])[niva] || ' varning för ' || ord || ' i ' || namn
$$;
CREATE OR REPLACE FUNCTION kommunvarning_text(fran timestamptz, till timestamptz, andel double precision, nu timestamptz)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
DECLARE
  f timestamp := date_trunc('hour', (fran + interval '30 minutes') AT TIME ZONE 'Europe/Stockholm');
  s timestamp := date_trunc('hour', (till + interval '30 minutes') AT TIME ZONE 'Europe/Stockholm');
  dagar text[] := ARRAY['mån', 'tis', 'ons', 'tors', 'fre', 'lör', 'sön'];
  delar text := CASE WHEN andel < 0.9 THEN 'Delar av kommunen. ' ELSE '' END;
  fd text := dagar[extract(isodow FROM f)] || ' ' || extract(day FROM f) || '/' || extract(month FROM f);
  sd text := dagar[extract(isodow FROM s)] || ' ' || extract(day FROM s) || '/' || extract(month FROM s);
BEGIN
  IF fran IS NULL OR fran <= nu THEN
    IF till IS NULL THEN RETURN delar || 'Gäller nu, enligt SMHI.'; END IF;
    RETURN delar || 'Gäller nu och till omkring ' || sd || ' kl. ' || to_char(s, 'HH24') || ', enligt SMHI.';
  END IF;
  IF till IS NULL THEN RETURN delar || 'Från omkring ' || fd || ' kl. ' || to_char(f, 'HH24') || ', enligt SMHI.'; END IF;
  RETURN delar || 'Från omkring ' || fd || ' kl. ' || to_char(f, 'HH24') || ' till omkring '
    || CASE WHEN s::date = f::date THEN '' ELSE sd || ' ' END || 'kl. ' || to_char(s, 'HH24') || ', enligt SMHI.';
END $$;

-- Varningsytorna som gäller vid p_nu. Driften läser flödet (smhi_warnings, ersätts vid varje synk). Torrkörningen läser arkivet:
-- en publicering gäller från sin tid tills nästa synk efter den sista där den sågs (senast_sedd, sql/024).
CREATE OR REPLACE FUNCTION kommunvarning_ytor(p_nu timestamptz, p_arkiv boolean)
RETURNS TABLE (warning_id bigint, niva smallint, ord text, fran timestamptz, till timestamptz, geom geometry)
LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
BEGIN
  IF NOT p_arkiv THEN
    RETURN QUERY SELECT w.warning_id, kommunvarning_niva(w.level_code), kommunvarning_ord(w.event_code), w.approx_start, w.approx_end,
        ST_MakeValid(w.geom)
      FROM smhi_warnings w
      WHERE kommunvarning_ord(w.event_code) IS NOT NULL AND kommunvarning_niva(w.level_code) IS NOT NULL AND w.geom IS NOT NULL
        AND (w.approx_end IS NULL OR w.approx_end > p_nu);
  ELSE
    RETURN QUERY SELECT DISTINCT ON (h.area_id) h.warning_id, kommunvarning_niva(h.level_code), kommunvarning_ord(h.event_code),
        h.approx_start, h.approx_end, ST_MakeValid(h.geom)
      FROM smhi_warnings_history h
      WHERE h.published <= p_nu AND h.senast_sedd IS NOT NULL
        AND p_nu < coalesce((SELECT min(s.synkad_at) FROM smhi_synk s WHERE s.synkad_at > h.senast_sedd), h.senast_sedd + interval '1 hour')
        AND kommunvarning_ord(h.event_code) IS NOT NULL AND kommunvarning_niva(h.level_code) IS NOT NULL AND h.geom IS NOT NULL
        AND (h.approx_end IS NULL OR h.approx_end > p_nu)
      ORDER BY h.area_id, h.published DESC;
  END IF;
END $$;

-- Kommunerna i varningarna: minst min_andel (en fjärdedel) av kommunens yta i en varningsyta. Högsta nivån per varning och kommun.
CREATE OR REPLACE FUNCTION kommunvarning_kandidater(p_nu timestamptz, p_arkiv boolean)
RETURNS TABLE (warning_id bigint, kommun text, namn text, niva smallint, ord text, fran timestamptz, till timestamptz, andel double precision)
LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
DECLARE
  min_andel constant double precision := 0.25;
BEGIN
  RETURN QUERY
  SELECT x.warning_id, x.kommun, x.namn, max(x.niva), min(x.ord), min(x.fran), max(x.till), max(x.andel)
  FROM (
    SELECT y.warning_id, k.kommun, k.namn, y.niva, y.ord, y.fran, y.till, ST_Area(ST_Intersection(k.geom, y.geom)) / k.yta AS andel
    FROM kommunvarning_ytor(p_nu, p_arkiv) y JOIN kommun_yta k ON k.geom && y.geom AND ST_Intersects(k.geom, y.geom)
  ) x
  WHERE x.andel >= min_andel
  GROUP BY x.warning_id, x.kommun, x.namn;
END $$;

-- Telefonerna som får rad p_nr: samma urval som app-push (notisadress, reglaget Varningar inom kommunen, kommunen senast eller
-- minst två dagar i listan; sql/153, sql/154), utom de som redan samma svenska dygn fått en kommunvarning i samma läge med lika hög
-- eller högre nivå, före den här raden. Ingen rad per telefon sparas: urvalet räknas om ur dagens rader och telefonernas läge nu.
CREATE OR REPLACE FUNCTION kommunvarning_mottagare(p_nr bigint) RETURNS TABLE (id uuid)
LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
BEGIN
  RETURN QUERY
  SELECT e.id FROM app_enhet e, kommunvarning v
  WHERE v.nr = p_nr AND e.pushtoken IS NOT NULL AND e.kommunvarning
    AND (e.kommun = v.kommun OR EXISTS (SELECT 1 FROM app_enhet_kommun k WHERE k.id = e.id AND k.kommun = v.kommun AND k.dagar >= 2))
    AND NOT EXISTS (
      SELECT 1 FROM kommunvarning f
      WHERE f.lage = v.lage AND f.status IN ('skugga', 'skickad') AND f.ordning < v.ordning AND f.niva >= v.niva
        AND (f.skickad AT TIME ZONE 'Europe/Stockholm')::date = (v.skickad AT TIME ZONE 'Europe/Stockholm')::date
        AND (e.kommun = f.kommun OR EXISTS (SELECT 1 FROM app_enhet_kommun k WHERE k.id = e.id AND k.kommun = f.kommun AND k.dagar >= 2)));
END $$;
-- Samma, för app-push: mottagarna av den kommunvarning som bär utskicket. Tomt när utskicket inte är en kommunvarning.
CREATE OR REPLACE FUNCTION kommunvarning_mottagare_utskick(p_utskick bigint) RETURNS TABLE (id uuid)
LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
BEGIN
  RETURN QUERY SELECT m.id FROM kommunvarning v, kommunvarning_mottagare(v.nr) m WHERE v.utskick = p_utskick;
END $$;

-- Ett steg: nya beslut, sedan de som får gå nu. p_lage skugga eller skarp i driften, torr i torrkörningen ur arkivet.
CREATE OR REPLACE FUNCTION kommunvarningar_steg(p_nu timestamptz, p_lage text, p_arkiv boolean) RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE
  r record;
  k record;
  n integer := 0;
  t integer;
  u bigint;
BEGIN
  DROP TABLE IF EXISTS pg_temp.kv_kand;
  CREATE TEMP TABLE kv_kand AS SELECT * FROM kommunvarning_kandidater(p_nu, p_arkiv);

  -- Nya beslut: en ny varning i kommunen, eller en högre nivå än den som redan beslutats. Aldrig samma eller lägre.
  INSERT INTO kommunvarning (lage, warning_id, kommun, niva, ord, beslutad, skickas)
  SELECT p_lage, c.warning_id, c.kommun, c.niva, c.ord, p_nu, kommunvarning_tyst_till(p_nu)
  FROM kv_kand c
  WHERE NOT EXISTS (SELECT 1 FROM kommunvarning v WHERE v.lage = p_lage AND v.warning_id = c.warning_id AND v.kommun = c.kommun
                    AND v.niva >= c.niva)
  ON CONFLICT (lage, warning_id, kommun, niva) DO NOTHING;

  -- En väntande rad vars varning redan gått ut med högre nivå behövs inte.
  UPDATE kommunvarning v SET status = 'ersatt'
  WHERE v.lage = p_lage AND v.status = 'väntar' AND v.skickas <= p_nu
    AND EXISTS (SELECT 1 FROM kommunvarning h WHERE h.lage = v.lage AND h.warning_id = v.warning_id AND h.kommun = v.kommun
                AND h.niva > v.niva AND h.status IN ('skugga', 'skickad', 'ingen'));

  FOR r IN SELECT * FROM kommunvarning WHERE lage = p_lage AND status = 'väntar' AND skickas <= p_nu ORDER BY niva DESC, nr LOOP
    SELECT * INTO k FROM kv_kand c WHERE c.warning_id = r.warning_id AND c.kommun = r.kommun AND c.niva >= r.niva;
    IF NOT FOUND THEN
      -- Varningen gäller inte längre (borta ur flödet, sänkt, eller giltigheten slut): den går aldrig.
      UPDATE kommunvarning SET status = 'förföll' WHERE nr = r.nr;
      CONTINUE;
    END IF;
    UPDATE kommunvarning SET ordning = nextval('kommunvarning_ordning_seq'), skickad = p_nu,
        rubrik = kommunvarning_rubrik(r.niva, r.ord, k.namn), text = kommunvarning_text(k.fran, k.till, k.andel, p_nu)
      WHERE nr = r.nr;
    SELECT count(*) INTO t FROM kommunvarning_mottagare(r.nr);
    IF p_lage = 'skarp' AND t > 0 THEN
      INSERT INTO push_utskick (slag, kommun, rubrik, text)
        SELECT 'varning', v.kommun, v.rubrik, v.text FROM kommunvarning v WHERE v.nr = r.nr RETURNING id INTO u;
      UPDATE kommunvarning SET status = 'skickad', telefoner = t, utskick = u WHERE nr = r.nr;
    ELSE
      UPDATE kommunvarning SET status = CASE WHEN p_lage = 'skarp' THEN 'ingen' ELSE 'skugga' END, telefoner = t WHERE nr = r.nr;
    END IF;
    n := n + 1;
  END LOOP;
  DROP TABLE IF EXISTS pg_temp.kv_kand;
  RETURN n;
END $$;

-- Stoppar allt som väntar utanför läget p_behall (NULL = allt) och stänger köade utskick som inte gått, så att app-push inte tar dem.
CREATE OR REPLACE FUNCTION kommunvarningar_stoppa(p_behall text) RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE n integer;
BEGIN
  UPDATE kommunvarning SET status = 'stoppad' WHERE status = 'väntar' AND lage <> 'torr' AND lage IS DISTINCT FROM p_behall;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF p_behall IS DISTINCT FROM 'skarp' THEN
    UPDATE push_utskick p SET klar = now(), skickade = 0, fallna = 0, fel = 'stoppad av kommunvarningarnas brytare'
    WHERE p.klar IS NULL AND p.id IN (SELECT v.utskick FROM kommunvarning v WHERE v.utskick IS NOT NULL);
    UPDATE kommunvarning v SET status = 'stoppad'
    WHERE v.status = 'skickad' AND v.utskick IN (SELECT p.id FROM push_utskick p WHERE p.fel = 'stoppad av kommunvarningarnas brytare');
  END IF;
  RETURN n;
END $$;

-- Jobbet var tionde minut (pg_cron nedan).
CREATE OR REPLACE FUNCTION kommunvarningar_korning() RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE l text;
BEGIN
  SELECT lage INTO l FROM kommunvarning_brytare;
  IF l IS NULL OR l = 'av' THEN PERFORM kommunvarningar_stoppa(NULL); RETURN 0; END IF;
  RETURN kommunvarningar_steg(now(), l, false);
END $$;

-- Brytaren. av = inget, skugga = bara skuggan, skarp = riktiga utskick (Axels beslut). Slår också på eller av jobbet som anropar
-- app-push varje minut, så att köade kommunvarningar går ut utan ett handgrepp.
CREATE OR REPLACE FUNCTION kommunvarningar_lage(p_lage text) RETURNS text
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE j bigint;
BEGIN
  IF p_lage NOT IN ('av', 'skugga', 'skarp') THEN RAISE EXCEPTION 'kommunvarningar_lage: av, skugga eller skarp (fick %)', p_lage; END IF;
  UPDATE kommunvarning_brytare SET lage = p_lage, andrad = now();
  PERFORM kommunvarningar_stoppa(CASE WHEN p_lage = 'av' THEN NULL ELSE p_lage END);
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    EXECUTE 'SELECT jobid FROM cron.job WHERE jobname = ''halkvakt-app-push''' INTO j;
    IF j IS NULL AND p_lage = 'skarp' THEN RAISE EXCEPTION 'kommunvarningar_lage: jobbet halkvakt-app-push saknas (sql/157)'; END IF;
    IF j IS NOT NULL THEN EXECUTE 'SELECT cron.alter_job($1, active := $2)' USING j, p_lage = 'skarp'; END IF;
  END IF;
  RETURN 'kommunvarningar: ' || p_lage;
END $$;

-- Torrkörningen: kör stegen var tionde minut genom ett fönster i arkivet, i läget torr, med dagens telefoner. Skriver om läget torr.
CREATE OR REPLACE FUNCTION kommunvarningar_torrkorning(p_fran timestamptz, p_till timestamptz) RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE t timestamptz; n integer := 0;
BEGIN
  DELETE FROM kommunvarning WHERE lage = 'torr';
  FOR t IN SELECT generate_series(p_fran, p_till, interval '10 minutes') LOOP
    n := n + kommunvarningar_steg(t, 'torr', true);
  END LOOP;
  RETURN n;
END $$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['kommunvarning_text(timestamptz, timestamptz, double precision, timestamptz)',
    'kommunvarning_ytor(timestamptz, boolean)', 'kommunvarning_kandidater(timestamptz, boolean)', 'kommunvarning_mottagare(bigint)',
    'kommunvarning_mottagare_utskick(bigint)', 'kommunvarningar_steg(timestamptz, text, boolean)', 'kommunvarningar_stoppa(text)',
    'kommunvarningar_korning()', 'kommunvarningar_lage(text)', 'kommunvarningar_torrkorning(timestamptz, timestamptz)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM anon'; END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM authenticated'; END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO service_role'; END IF;
  END LOOP;
END $$;

-- pg_cron finns bara i Supabase (som i 130). Jobbet körs alltid: i skugga skriver det bara skuggan. Jobbet som anropar app-push
-- byggs ur skuggmotorns kommando (som sql/142) och läggs AVSTÄNGT: kommunvarningar_lage('skarp') slår på det.
DO $$
DECLARE k text; mal text := '/functions/v1/skuggmotor'''; j bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'halkvakt-kommunvarningar';
    PERFORM cron.schedule('halkvakt-kommunvarningar', '1-59/10 * * * *', 'SELECT kommunvarningar_korning()');
    SELECT command INTO k FROM cron.job WHERE jobname = 'halkvakt-skuggmotor';
    IF k IS NULL OR (length(k) - length(replace(k, mal, ''))) / length(mal) <> 1 THEN
      RAISE EXCEPTION 'sql/157: skuggmotorns jobbkommando har inte väntad form (en adress till skuggmotorn) — jobbet skapas inte';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'halkvakt-app-push') THEN
      SELECT cron.schedule('halkvakt-app-push', '* * * * *', replace(k, mal, '/functions/v1/app-push''')) INTO j;
      PERFORM cron.alter_job(j, active := (SELECT lage = 'skarp' FROM kommunvarning_brytare));
    END IF;
  END IF;
END $$;
