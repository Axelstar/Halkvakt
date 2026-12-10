-- 178: KOMMUNNOTISERNA SÄGER BARA DET MAN INTE REDAN VET (Axel 10/12, DECISIONS #1102). Idempotent. Kräver sql/157 och sql/161.
--
-- Röstens kandidater i kommunvarning_kandidater (sql/161) tog med varje kommun med halka eller frysrisk i varje fönster. I
-- Norrbotten blev det en notis varje vintermorgon. Nu gäller fyra regler, som sidan "Halkvakts kommunnotiser: så fungerar de"
-- förklarar för Malin och Bengt:
--   1. Bara när något har ändrats: frysrisk (omslaget: blött och nära noll) som inte fanns i går, halka efter minst tre dagar
--      utan, och SMHI:s varningar (oförändrade, sql/157).
--   2. Där halka är vanlig (minst 10 av de senaste 30 dagarna) gäller tredagarsregeln. Där den är ovanlig får varje halkmorgon
--      en notis, för där är folk mindre vana (Axel 10/12: "i Malmö hade jag velat få notisen båda dagarna").
--   3. Texten säger vad som är nytt.
--   4. Eftermiddagen bara om faran inte fanns i morgonens fönster.
-- Dygnstaket per telefon (sql/157) gäller som förut.
--
-- Historiken: kommun_halkdag, en rad per kommun, dag och fönster, skriven av funktionen kommunvarning vid varje körning inom
-- fönstren (main.ts). Den fylls i från röstens skuggrader i kommunvarning, så att de senaste dagarna räknas från start.

CREATE TABLE IF NOT EXISTS kommun_halkdag (
  kommun text NOT NULL CHECK (kommun ~ '^[0-9]{4}$'),
  dag date NOT NULL,
  fonster smallint NOT NULL CHECK (fonster IN (1, 2)),
  halka boolean NOT NULL DEFAULT false,
  frys boolean NOT NULL DEFAULT false,
  PRIMARY KEY (kommun, dag, fonster)
);
ALTER TABLE kommun_halkdag ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE kommun_halkdag FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE kommun_halkdag FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE kommun_halkdag FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN GRANT ALL ON TABLE kommun_halkdag TO service_role; END IF;
END $$;

-- Historiken ur röstens skuggrader: warning_id = -(ÅÅÅÅMMDD * 10 + fönstret).
INSERT INTO kommun_halkdag (kommun, dag, fonster, halka, frys)
SELECT v.kommun, to_date(((-v.warning_id) / 10)::text, 'YYYYMMDD'), ((-v.warning_id) % 10)::smallint,
       bool_or(v.ord = 'halka'), bool_or(v.ord = 'frysrisk')
FROM kommunvarning v
WHERE v.warning_id < 0 AND (-v.warning_id) % 10 IN (1, 2)
GROUP BY 1, 2, 3
ON CONFLICT (kommun, dag, fonster) DO UPDATE
  SET halka = kommun_halkdag.halka OR EXCLUDED.halka, frys = kommun_halkdag.frys OR EXCLUDED.frys;

-- Gränsen för vanlig halka: dagar med halka av de senaste 30, före i dag.
CREATE OR REPLACE FUNCTION kommunnotis_vanlig_halka() RETURNS integer LANGUAGE sql IMMUTABLE AS $$ SELECT 10 $$;

-- Ordet för röstens notis i kommunen just nu, eller NULL när den ska tiga. halka_ny: halka efter minst tre dagar utan i en kommun
-- där halka är vanlig. halka: halka i en kommun där den är ovanlig. frysrisk: frysrisk som inte fanns i går (omslaget).
CREATE OR REPLACE FUNCTION kommunnotis_ord(p_kommun text, p_halka boolean, p_frys boolean, p_nu timestamptz, p_fonster smallint)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
DECLARE
  d date := (p_nu AT TIME ZONE 'Europe/Stockholm')::date;
  morgon record;
  frys_igar boolean;
  dagar30 integer;
  halka3 boolean;
BEGIN
  IF p_fonster = 2 THEN
    SELECT halka, frys INTO morgon FROM kommun_halkdag WHERE kommun = p_kommun AND dag = d AND fonster = 1;
    IF FOUND THEN
      p_halka := p_halka AND NOT morgon.halka;
      p_frys := p_frys AND NOT morgon.frys AND NOT morgon.halka;
    END IF;
  END IF;
  IF p_frys THEN
    SELECT coalesce(bool_or(frys), false) INTO frys_igar FROM kommun_halkdag WHERE kommun = p_kommun AND dag = d - 1;
    IF NOT frys_igar THEN RETURN 'frysrisk'; END IF;
  END IF;
  IF p_halka THEN
    SELECT count(DISTINCT dag) INTO dagar30 FROM kommun_halkdag
      WHERE kommun = p_kommun AND halka AND dag >= d - 30 AND dag < d;
    IF dagar30 < kommunnotis_vanlig_halka() THEN RETURN 'halka'; END IF;
    SELECT EXISTS (SELECT 1 FROM kommun_halkdag WHERE kommun = p_kommun AND halka AND dag >= d - 3 AND dag < d) INTO halka3;
    IF NOT halka3 THEN RETURN 'halka_ny'; END IF;
  END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION kommunvarning_rost_rubrik(namn text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT left('Halka i ' || namn, 60)
$$;
CREATE OR REPLACE FUNCTION kommunvarning_rost_rubrik(ord text, namn text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT left(CASE WHEN ord = 'frysrisk' THEN 'Det kan frysa på i ' ELSE 'Halka i ' END || namn, 60)
$$;
-- Säger vad som är nytt (regel 3) och aldrig mer än datan: halka är Trafikverkets väglag på en sträcka, frysrisken stationernas
-- mätning av en blöt vägyta nära noll.
CREATE OR REPLACE FUNCTION kommunvarning_rost_text(ord text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE ord
    WHEN 'halka_ny' THEN 'Första halkan på flera dagar: Trafikverket rapporterar halt väglag på vägar i kommunen. Ta det lugnt, Halkvakt säger till var.'
    WHEN 'halka' THEN 'Trafikverket rapporterar halt väglag på vägar i kommunen i dag. Ta det lugnt, Halkvakt säger till var.'
    ELSE 'Vägen är blöt och nära noll vid mätstationer i kommunen, så det kan frysa på. Ta det lugnt, Halkvakt säger till var.' END
$$;

-- Som i sql/161, med röstens kandidater genom kommunnotis_ord.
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
    SELECT z.warning_id, z.kommun, z.namn, 1::smallint, z.ord, NULL::timestamptz, NULL::timestamptz, 1.0::double precision
    FROM (
      SELECT -(to_char(p_nu AT TIME ZONE 'Europe/Stockholm', 'YYYYMMDD')::bigint * 10 + f) AS warning_id, r.kommun, k.namn,
             kommunnotis_ord(r.kommun, r.halka, r.frys, p_nu, f) AS ord
      FROM kommun_rostfara r JOIN kommun_yta k ON k.kommun = r.kommun
      WHERE (r.halka OR r.frys) AND r.uppdaterad > p_nu - interval '30 minutes' AND r.uppdaterad <= p_nu + interval '1 minute'
    ) z
    WHERE z.ord IS NOT NULL;
  END IF;
END $$;

-- Steget som i sql/161; bara rubriken tar nu ordet med.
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

  INSERT INTO kommunvarning (lage, warning_id, kommun, niva, ord, beslutad, skickas)
  SELECT p_lage, c.warning_id, c.kommun, c.niva, c.ord, p_nu, kommunvarning_tyst_till(p_nu)
  FROM kv_kand c
  WHERE NOT EXISTS (SELECT 1 FROM kommunvarning v WHERE v.lage = p_lage AND v.warning_id = c.warning_id AND v.kommun = c.kommun
                    AND v.niva >= c.niva)
  ON CONFLICT (lage, warning_id, kommun, niva) DO NOTHING;

  UPDATE kommunvarning v SET status = 'ersatt'
  WHERE v.lage = p_lage AND v.status = 'väntar' AND v.skickas <= p_nu
    AND EXISTS (SELECT 1 FROM kommunvarning h WHERE h.lage = v.lage AND h.warning_id = v.warning_id AND h.kommun = v.kommun
                AND h.niva > v.niva AND h.status IN ('skugga', 'skickad', 'ingen'));

  FOR r IN SELECT * FROM kommunvarning WHERE lage = p_lage AND status = 'väntar' AND skickas <= p_nu ORDER BY niva DESC, nr LOOP
    SELECT * INTO k FROM kv_kand c WHERE c.warning_id = r.warning_id AND c.kommun = r.kommun AND c.niva >= r.niva;
    IF NOT FOUND THEN
      UPDATE kommunvarning SET status = 'förföll' WHERE nr = r.nr;
      CONTINUE;
    END IF;
    UPDATE kommunvarning SET ordning = nextval('kommunvarning_ordning_seq'), skickad = p_nu,
        rubrik = CASE WHEN r.warning_id < 0 THEN kommunvarning_rost_rubrik(r.ord, k.namn) ELSE kommunvarning_rubrik(r.niva, r.ord, k.namn) END,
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
  FOREACH f IN ARRAY ARRAY['kommunvarning_kandidater(timestamptz, boolean)', 'kommunvarningar_steg(timestamptz, text, boolean)',
                           'kommunnotis_ord(text, boolean, boolean, timestamptz, smallint)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM anon'; END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM authenticated'; END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO service_role'; END IF;
  END LOOP;
END $$;
