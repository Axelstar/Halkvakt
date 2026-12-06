-- 161: RÖSTENS REGEL SOM ANDRA KÄLLA FÖR KOMMUNVARNINGARNA (DECISIONS #1067; Axel 6/12: samma regel som rösten, fönstren
-- 05.30–08.00 och 14.30–17.00, högst en per telefon och dygn, och både rösten och SMHI). Idempotent. Kräver sql/156 och sql/157.
--
-- Funktionen kommunvarning (supabase/functions/kommunvarning, var tionde minut) läser live.json, samma fil som telefonerna, och
-- skriver i kommun_rostfara vilka kommuner som just nu har en fara som rösten varnar för: halka (en sträcka som talar) eller
-- frysrisk (en station som uppfyller röstens regel). Regeln är engine/src/kommunfara.ts. Tabellen skrivs om vid varje körning.
-- kommunvarning_kandidater tar med de kommunerna som en egen varning per kommun och fönster: warning_id är negativt,
-- -(ÅÅÅÅMMDD * 10 + fönstret), 1 morgon och 2 eftermiddag, nivån 1 och ordet halka eller frysrisk. Bara inom fönstren och bara
-- när raden är högst 30 minuter gammal, så att en stoppad funktion aldrig ger en gammal varning. Torrkörningen ur arkivet tar
-- inte med rösten (live.json arkiveras inte). Dygnstaket i kommunvarning_mottagare gäller båda källorna: SMHI:s gula varning
-- och röstens har samma nivå, så en telefon får en av dem per dygn; SMHI:s orange eller röda går fram också efter en röstvarning.

CREATE TABLE IF NOT EXISTS kommun_rostfara (
  kommun text PRIMARY KEY CHECK (kommun ~ '^[0-9]{4}$'),
  halka boolean NOT NULL,
  frys boolean NOT NULL,
  uppdaterad timestamptz NOT NULL
);
ALTER TABLE kommun_rostfara ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE kommun_rostfara FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE kommun_rostfara FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE kommun_rostfara FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN GRANT ALL ON TABLE kommun_rostfara TO service_role; END IF;
END $$;

-- Fönstret vid t: 1 morgon (05.30–08.00), 2 eftermiddag (14.30–17.00) svensk tid, annars NULL. Samma som regler.ts i funktionen.
CREATE OR REPLACE FUNCTION kommunvarning_rost_fonster(t timestamptz) RETURNS smallint LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN (t AT TIME ZONE 'Europe/Stockholm')::time >= time '05:30' AND (t AT TIME ZONE 'Europe/Stockholm')::time < time '08:00' THEN 1
    WHEN (t AT TIME ZONE 'Europe/Stockholm')::time >= time '14:30' AND (t AT TIME ZONE 'Europe/Stockholm')::time < time '17:00' THEN 2
  END::smallint
$$;

-- Notisens två rader för rösten. Säger aldrig mer än datan: halka är Trafikverkets väglag på en sträcka, frysrisken stationernas
-- mätning. Samma ord som notis() i regler.ts.
CREATE OR REPLACE FUNCTION kommunvarning_rost_rubrik(namn text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT left('Risk för halka i ' || namn, 60)
$$;
CREATE OR REPLACE FUNCTION kommunvarning_rost_text(ord text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN ord = 'halka'
    THEN 'Trafikverket rapporterar halt eller besvärligt väglag på vägar i kommunen. Starta vakten innan du kör, så säger Halkvakt till var.'
    ELSE 'Vägytan är nära noll och fuktig vid mätstationer i kommunen. Starta vakten innan du kör, så säger Halkvakt till var.' END
$$;

-- SMHI:s kommuner som i sql/157, och rösten när p_arkiv är falskt.
CREATE OR REPLACE FUNCTION kommunvarning_kandidater(p_nu timestamptz, p_arkiv boolean)
RETURNS TABLE (warning_id bigint, kommun text, namn text, niva smallint, ord text, fran timestamptz, till timestamptz, andel double precision)
LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
DECLARE
  min_andel constant double precision := 0.25;
  f smallint := kommunvarning_rost_fonster(p_nu);
BEGIN
  RETURN QUERY
  SELECT x.warning_id, x.kommun, x.namn, max(x.niva), min(x.ord), min(x.fran), max(x.till), max(x.andel)
  FROM (
    SELECT y.warning_id, k.kommun, k.namn, y.niva, y.ord, y.fran, y.till, ST_Area(ST_Intersection(k.geom, y.geom)) / k.yta AS andel
    FROM kommunvarning_ytor(p_nu, p_arkiv) y JOIN kommun_yta k ON k.geom && y.geom AND ST_Intersects(k.geom, y.geom)
  ) x
  WHERE x.andel >= min_andel
  GROUP BY x.warning_id, x.kommun, x.namn;
  IF NOT p_arkiv AND f IS NOT NULL THEN
    RETURN QUERY
    SELECT -(to_char(p_nu AT TIME ZONE 'Europe/Stockholm', 'YYYYMMDD')::bigint * 10 + f), r.kommun, k.namn, 1::smallint,
        CASE WHEN r.halka THEN 'halka' ELSE 'frysrisk' END, NULL::timestamptz, NULL::timestamptz, 1.0::double precision
    FROM kommun_rostfara r JOIN kommun_yta k ON k.kommun = r.kommun
    WHERE (r.halka OR r.frys) AND r.uppdaterad > p_nu - interval '30 minutes' AND r.uppdaterad <= p_nu + interval '1 minute';
  END IF;
END $$;

-- Steget som i sql/157, med röstens rubrik och text för en rad med negativt warning_id.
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
        rubrik = CASE WHEN r.warning_id < 0 THEN kommunvarning_rost_rubrik(k.namn) ELSE kommunvarning_rubrik(r.niva, r.ord, k.namn) END,
        text = CASE WHEN r.warning_id < 0 THEN kommunvarning_rost_text(r.ord) ELSE kommunvarning_text(k.fran, k.till, k.andel, p_nu) END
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

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['kommunvarning_kandidater(timestamptz, boolean)', 'kommunvarningar_steg(timestamptz, text, boolean)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM anon'; END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM authenticated'; END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO service_role'; END IF;
  END LOOP;
END $$;

-- Funktionen var tionde minut på :09, :19 … så att SQL-jobbet på :01, :11 … (sql/157) läser en färsk tabell. Kommandot kopieras ur
-- skuggmotorns jobb, så att nyckeln aldrig står i en fil (som sql/047, sql/157). Funktionen gör ingenting utanför fönstren och när
-- brytaren är av.
DO $$
DECLARE k text; mal text := '/functions/v1/skuggmotor''';
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    SELECT command INTO k FROM cron.job WHERE jobname = 'halkvakt-skuggmotor';
    IF k IS NULL OR (length(k) - length(replace(k, mal, ''))) / length(mal) <> 1 THEN
      RAISE EXCEPTION 'sql/161: skuggmotorns jobbkommando har inte väntad form (en adress till skuggmotorn) — jobbet skapas inte';
    END IF;
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'halkvakt-kommunvarning-rosten';
    PERFORM cron.schedule('halkvakt-kommunvarning-rosten', '9-59/10 * * * *', replace(k, mal, '/functions/v1/kommunvarning'''));
  END IF;
END $$;
