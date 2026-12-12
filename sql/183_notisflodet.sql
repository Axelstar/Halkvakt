-- 183: NOTISFLÖDET (Malin 11/12, Axel 12/12: "vi bygger allt", DECISIONS #1116). Idempotent. Kräver sql/157, 161, 178, 180.
--
-- Ersätter tidsfönstren, regeln om kommuner man brukar vara i och taket per telefon med flödet i tre steg:
--   1. Enstaka halka (halt färre än 10 av de senaste 30 dagarna): en notis varje halkdag, och vid frysrisk som inte fanns i går.
--   2. Halkperiod (den tionde halkdagen på 30 dagar): en notis när perioden börjar, en påminnelse varje måndag från 06:30, en notis
--      vid frysrisk som inte fanns i går, och en notis när perioden är över efter 7 dagar i rad utan halka.
--   3. Ny kommun: telefonen har stått still minst 10 minuter i en kommun som fått dagens notis innan den kom dit, eller som har
--      halkperiod, och faran gäller fortfarande.
-- Gäller alla: bara telefoner som står i kommunen eller senast stod där; skickas 06–21 (det som rapporteras på natten går 06:00,
-- eftersom kandidaterna räknas om var tionde minut); högst en notis per kommun och dag, utom när SMHI höjer nivån.
-- Varje notis bär två rader till rutan som öppnas: varför den kom och vad som händer sen (varfor, sen).
-- SMHI:s varningar räknas som förut (sql/157) och får rutans rader här.

-- Kommunens halkperioder, per läge (skuggan och det skarpa har var sin). En öppen period har slut NULL.
CREATE TABLE IF NOT EXISTS kommun_period (
  lage text NOT NULL CHECK (lage IN ('skugga', 'skarp', 'torr')),
  kommun text NOT NULL CHECK (kommun ~ '^[0-9]{4}$'),
  start date NOT NULL,
  slut date,
  PRIMARY KEY (lage, kommun, start)
);
CREATE UNIQUE INDEX IF NOT EXISTS kommun_period_oppen_idx ON kommun_period (lage, kommun) WHERE slut IS NULL;
ALTER TABLE kommun_period ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE kommun_period FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE kommun_period FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE kommun_period FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN GRANT ALL ON TABLE kommun_period TO service_role; END IF;
END $$;

-- Rutans två rader följer med raden och utskicket.
ALTER TABLE kommunvarning ADD COLUMN IF NOT EXISTS varfor text CHECK (length(varfor) <= 400);
ALTER TABLE kommunvarning ADD COLUMN IF NOT EXISTS sen text CHECK (length(sen) <= 400);
ALTER TABLE push_utskick ADD COLUMN IF NOT EXISTS varfor text CHECK (length(varfor) <= 400);
ALTER TABLE push_utskick ADD COLUMN IF NOT EXISTS sen text CHECK (length(sen) <= 400);

-- En telefon kan få notisen vid ny kommun för flera kommuner samma dag, men bara en gång per kommun.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kommunnotis_ny_pkey'
             AND pg_get_constraintdef(oid) = 'PRIMARY KEY (enhet, dag, lage)') THEN
    ALTER TABLE kommunnotis_ny DROP CONSTRAINT kommunnotis_ny_pkey;
    ALTER TABLE kommunnotis_ny ADD PRIMARY KEY (enhet, dag, lage, kommun);
  END IF;
END $$;

-- Dagtid 06–21 i stället för de tre fönstren (namnet behålls: kandidaterna och historiken använder det). 1 = dagtid.
CREATE OR REPLACE FUNCTION kommunvarning_rost_fonster(t timestamptz) RETURNS smallint LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN (t AT TIME ZONE 'Europe/Stockholm')::time >= time '06:00'
               AND (t AT TIME ZONE 'Europe/Stockholm')::time < time '21:00' THEN 1 END::smallint
$$;

-- Halkdagar de senaste 30 dagarna, dagen d inräknad.
CREATE OR REPLACE FUNCTION kommunnotis_halkdagar(p_kommun text, d date) RETURNS integer
LANGUAGE sql STABLE SET search_path = public, extensions AS $$
  SELECT count(DISTINCT dag)::integer FROM kommun_halkdag WHERE kommun = p_kommun AND halka AND dag > d - 30 AND dag <= d
$$;

-- Vilken notis kommunen ska ha nu, eller NULL. p_halka och p_frys är läget nu (kommun_rostfara).
CREATE OR REPLACE FUNCTION kommunnotis_beslut(p_lage text, p_kommun text, p_halka boolean, p_frys boolean, p_nu timestamptz)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
DECLARE
  d date := (p_nu AT TIME ZONE 'Europe/Stockholm')::date;
  kl time := (p_nu AT TIME ZONE 'Europe/Stockholm')::time;
  per date;
  senast date;
  frys_igar boolean;
  h30 integer;
BEGIN
  SELECT start INTO per FROM kommun_period WHERE lage = p_lage AND kommun = p_kommun AND slut IS NULL;
  SELECT max(dag) INTO senast FROM kommun_halkdag WHERE kommun = p_kommun AND halka AND dag <= d;
  IF p_halka THEN senast := d; END IF;
  SELECT coalesce(bool_or(frys), false) INTO frys_igar FROM kommun_halkdag WHERE kommun = p_kommun AND dag = d - 1;
  IF per IS NOT NULL THEN
    IF senast IS NULL OR senast <= d - 7 THEN RETURN 'period_slut'; END IF;
    IF p_frys AND NOT frys_igar THEN RETURN 'frysrisk'; END IF;
    IF extract(isodow FROM d) = 1 AND kl >= time '06:30' AND d > per THEN RETURN 'paminnelse'; END IF;
    RETURN NULL;
  END IF;
  IF p_halka THEN
    h30 := kommunnotis_halkdagar(p_kommun, d) + CASE WHEN EXISTS (SELECT 1 FROM kommun_halkdag
             WHERE kommun = p_kommun AND dag = d AND halka) THEN 0 ELSE 1 END;
    RETURN CASE WHEN h30 >= kommunnotis_vanlig_halka() THEN 'period_start' ELSE 'halka' END;
  END IF;
  IF p_frys AND NOT frys_igar THEN RETURN 'frysrisk'; END IF;
  RETURN NULL;
END $$;

-- Notisens rubrik och text på låsskärmen.
CREATE OR REPLACE FUNCTION kommunvarning_rost_rubrik(ord text, namn text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT left(CASE ord
    WHEN 'frysrisk' THEN 'Det kan frysa på i ' || namn
    WHEN 'period_start' THEN 'Halkperioden har börjat i ' || namn
    WHEN 'paminnelse' THEN 'Halka råder i ' || namn
    WHEN 'period_slut' THEN 'Halkperioden är över i ' || namn
    WHEN 'period' THEN 'Halkperiod i ' || namn
    ELSE 'Halka i ' || namn END, 60)
$$;
CREATE OR REPLACE FUNCTION kommunvarning_rost_text(ord text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE ord
    WHEN 'frysrisk' THEN 'Vägen är blöt och nära noll vid mätstationer i kommunen, så det kan frysa på. Ta det lugnt, Halkvakt säger till var.'
    WHEN 'period_start' THEN 'Det har varit halt minst 10 av de senaste 30 dagarna. Från nu får du en påminnelse i veckan i stället för varje dag.'
    WHEN 'paminnelse' THEN 'Halkperioden fortsätter. Kör säkert, Halkvakt varnar på vägen.'
    WHEN 'period_slut' THEN 'Ingen halka rapporterad på 7 dagar. Du får en notis nästa gång det blir halt.'
    WHEN 'period' THEN 'Det är halkperiod här. Kör säkert, Halkvakt varnar på vägen.'
    ELSE 'Trafikverket rapporterar halt väglag på vägar i kommunen i dag. Ta det lugnt, Halkvakt säger till var.' END
$$;

-- Rutan: varför notisen kom. h30 = halkdagar de senaste 30 dagarna.
CREATE OR REPLACE FUNCTION kommunnotis_varfor(ord text, namn text, h30 integer, i_period boolean) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE ord
    WHEN 'halka' THEN 'Halka är ovanligt i ' || namn || ': det har varit halt ' || h30 || ' av de senaste 30 dagarna. Därför får du en notis varje dag det blir halt.'
    WHEN 'frysrisk' THEN CASE WHEN i_period
      THEN 'Det är halkperiod i ' || namn || ', så du får bara en notis när något ändras. Frysrisk som inte fanns i går är en sådan ändring.'
      ELSE 'Vägen är blöt och nära noll vid mätstationer i ' || namn || ', och i går fanns ingen frysrisk där.' END
    WHEN 'period_start' THEN 'Det har varit halt ' || h30 || ' av de senaste 30 dagarna i ' || namn || '. När halka är så vanlig blir en notis varje dag brus, så nu är det halkperiod.'
    WHEN 'paminnelse' THEN 'Det är halkperiod i ' || namn || ': halt ' || h30 || ' av de senaste 30 dagarna. Då får du en påminnelse i veckan i stället för en notis varje dag.'
    WHEN 'period_slut' THEN 'Trafikverket har inte rapporterat halka i ' || namn || ' på 7 dagar.'
    WHEN 'period' THEN 'Telefonen har stått still i ' || namn || ' en stund, och där är det halkperiod: halt ' || h30 || ' av de senaste 30 dagarna.'
    ELSE 'SMHI har utfärdat en varning för ' || namn || ', där telefonen står.' END
$$;

-- Rutan: vad som händer sen. paminn = nästa måndag.
CREATE OR REPLACE FUNCTION kommunnotis_sen(ord text, i_period boolean, paminn date) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE ord
    WHEN 'halka' THEN 'Är det fortfarande halt i morgon får du en ny notis i morgon bitti. Blir det halt 10 av 30 dagar börjar en halkperiod, och då får du en påminnelse i veckan i stället.'
    WHEN 'frysrisk' THEN CASE WHEN i_period THEN 'Påminnelsen varje måndag fortsätter som vanligt.'
      ELSE 'Du får en ny notis om halka eller frysrisk kommer tillbaka en annan dag.' END
    WHEN 'period_start' THEN 'Du får en påminnelse varje måndag från 06:30 så länge perioden varar, och en notis direkt vid frysrisk eller en varning från SMHI. När det varit 7 dagar utan halka får du besked om att perioden är över.'
    WHEN 'paminnelse' THEN 'Nästa påminnelse kommer måndag ' || extract(day FROM paminn) || '/' || extract(month FROM paminn) || '. Ingen notis fram till dess betyder att halkan fortsätter som vanligt.'
    WHEN 'period_slut' THEN 'Påminnelserna slutar. Blir det halt igen får du en notis samma dag.'
    WHEN 'period' THEN 'Står telefonen kvar här får du påminnelsen varje måndag, och en notis direkt om något nytt händer.'
    ELSE 'Höjer SMHI nivån får du en ny notis.' END
$$;

-- Kandidaterna: SMHI:s varningar som i sql/157, och röstens notis per kommun och dag (warning_id = -ÅÅÅÅMMDD) under dagtid.
-- Röstens kandidater är kommunerna med halka eller frysrisk nu och kommunerna med en öppen halkperiod (som kan få påminnelsen
-- eller sitt slut utan att något rapporteras). Läget som beslutet gäller ges av brytaren.
CREATE OR REPLACE FUNCTION kommunvarning_kandidater(p_nu timestamptz, p_arkiv boolean)
RETURNS TABLE (warning_id bigint, kommun text, namn text, niva smallint, ord text, fran timestamptz, till timestamptz, andel double precision)
LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
DECLARE
  min_andel constant double precision := 0.25;
  f smallint := kommunvarning_rost_fonster(p_nu);
  l text := (SELECT b.lage FROM kommunvarning_brytare b);
BEGIN
  RETURN QUERY
  SELECT x.warning_id, x.kommun, x.namn, max(x.niva), min(x.ord), min(x.fran), max(x.till), max(x.andel)
  FROM (
    SELECT y.warning_id, k.kommun, k.namn, y.niva, y.ord, y.fran, y.till, ST_Area(ST_Intersection(k.geom, y.geom)) / k.yta AS andel
    FROM kommunvarning_ytor(p_nu, p_arkiv) y JOIN kommun_yta k ON k.geom && y.geom AND ST_Intersects(k.geom, y.geom)
  ) x
  WHERE x.andel >= min_andel
  GROUP BY x.warning_id, x.kommun, x.namn;
  IF NOT p_arkiv AND f IS NOT NULL AND l IN ('skugga', 'skarp') THEN
    RETURN QUERY
    SELECT z.warning_id, z.kommun, z.namn, 1::smallint, z.ord, NULL::timestamptz, NULL::timestamptz, 1.0::double precision
    FROM (
      SELECT -(to_char(p_nu AT TIME ZONE 'Europe/Stockholm', 'YYYYMMDD')::bigint) AS warning_id, c.kommun, k.namn,
             kommunnotis_beslut(l, c.kommun, c.halka, c.frys, p_nu) AS ord
      FROM (
        SELECT r.kommun, r.halka, r.frys FROM kommun_rostfara r
        WHERE (r.halka OR r.frys) AND r.uppdaterad > p_nu - interval '30 minutes' AND r.uppdaterad <= p_nu + interval '1 minute'
        UNION
        SELECT p.kommun, false, false FROM kommun_period p
        WHERE p.lage = l AND p.slut IS NULL
          AND NOT EXISTS (SELECT 1 FROM kommun_rostfara r WHERE r.kommun = p.kommun AND (r.halka OR r.frys)
                          AND r.uppdaterad > p_nu - interval '30 minutes')
      ) c JOIN kommun_yta k ON k.kommun = c.kommun
    ) z
    WHERE z.ord IS NOT NULL;
  END IF;
END $$;

-- Mottagarna: telefoner som står i kommunen eller senast stod där (inte de som brukar vara där), med notisadress och reglaget på.
-- Högst en notis per kommun och dag: inte den som redan fått kommunens notis i dag (som ny kommun eller i en tidigare rad), utom
-- när SMHI höjer nivån.
CREATE OR REPLACE FUNCTION kommunvarning_mottagare(p_nr bigint) RETURNS TABLE (id uuid)
LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
BEGIN
  RETURN QUERY
  SELECT e.id FROM app_enhet e, kommunvarning v
  WHERE v.nr = p_nr AND e.pushtoken IS NOT NULL AND e.kommunvarning AND e.kommun = v.kommun
    AND NOT EXISTS (
      SELECT 1 FROM kommunvarning f
      WHERE f.lage = v.lage AND f.kommun = v.kommun AND f.status IN ('skugga', 'skickad') AND f.ordning < v.ordning
        AND (f.skickad AT TIME ZONE 'Europe/Stockholm')::date = (v.skickad AT TIME ZONE 'Europe/Stockholm')::date
        AND NOT (v.warning_id > 0 AND v.niva > f.niva))
    AND NOT EXISTS (
      SELECT 1 FROM kommunnotis_ny n
      WHERE n.enhet = e.id AND n.lage = v.lage AND n.kommun = v.kommun AND n.dag = (v.skickad AT TIME ZONE 'Europe/Stockholm')::date);
END $$;

-- Steget: som i sql/178, med rutans rader och halkperiodens början och slut.
CREATE OR REPLACE FUNCTION kommunvarningar_steg(p_nu timestamptz, p_lage text, p_arkiv boolean) RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE
  r record;
  k record;
  n integer := 0;
  t integer;
  u bigint;
  d date := (p_nu AT TIME ZONE 'Europe/Stockholm')::date;
  i_per boolean;
  h30 integer;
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
    -- Halkperiodens början och slut följer notisen som säger det.
    IF r.ord = 'period_start' THEN
      INSERT INTO kommun_period (lage, kommun, start) VALUES (p_lage, r.kommun, d) ON CONFLICT DO NOTHING;
    ELSIF r.ord = 'period_slut' THEN
      UPDATE kommun_period SET slut = d WHERE lage = p_lage AND kommun = r.kommun AND slut IS NULL;
    END IF;
    i_per := EXISTS (SELECT 1 FROM kommun_period p WHERE p.lage = p_lage AND p.kommun = r.kommun AND p.slut IS NULL);
    h30 := kommunnotis_halkdagar(r.kommun, d) + CASE WHEN r.ord IN ('halka', 'period_start') AND NOT EXISTS (
             SELECT 1 FROM kommun_halkdag h WHERE h.kommun = r.kommun AND h.dag = d AND h.halka) THEN 1 ELSE 0 END;
    UPDATE kommunvarning SET ordning = nextval('kommunvarning_ordning_seq'), skickad = p_nu,
        rubrik = CASE WHEN r.warning_id < 0 THEN kommunvarning_rost_rubrik(r.ord, k.namn) ELSE kommunvarning_rubrik(r.niva, r.ord, k.namn) END,
        text = CASE WHEN r.warning_id < 0 THEN kommunvarning_rost_text(r.ord) ELSE kommunvarning_text(k.fran, k.till, k.andel, p_nu) END,
        varfor = kommunnotis_varfor(CASE WHEN r.warning_id < 0 THEN r.ord ELSE 'smhi' END, k.namn, h30, i_per),
        sen = kommunnotis_sen(CASE WHEN r.warning_id < 0 THEN r.ord ELSE 'smhi' END, i_per, d + (8 - extract(isodow FROM d)::int))
      WHERE nr = r.nr;
    SELECT count(*) INTO t FROM kommunvarning_mottagare(r.nr);
    IF p_lage = 'skarp' AND t > 0 THEN
      INSERT INTO push_utskick (slag, kommun, rubrik, text, varfor, sen)
        SELECT 'varning', v.kommun, v.rubrik, v.text, v.varfor, v.sen FROM kommunvarning v WHERE v.nr = r.nr RETURNING id INTO u;
      UPDATE kommunvarning SET status = 'skickad', telefoner = t, utskick = u WHERE nr = r.nr;
    ELSE
      UPDATE kommunvarning SET status = CASE WHEN p_lage = 'skarp' THEN 'ingen' ELSE 'skugga' END, telefoner = t WHERE nr = r.nr;
    END IF;
    n := n + 1;
  END LOOP;
  DROP TABLE IF EXISTS pg_temp.kv_kand;
  RETURN n;
END $$;

-- Ny kommun: telefonen har stått still minst 10 minuter i kommunen (kommun_sedan, sql/180), 06–21, och kommunen fick dagens
-- notis innan telefonen kom dit, eller har halkperiod; faran gäller fortfarande. En gång per telefon, kommun och dag.
CREATE OR REPLACE FUNCTION kommunvarning_ny_kommun(p_nu timestamptz, p_lage text) RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE
  d date := (p_nu AT TIME ZONE 'Europe/Stockholm')::date;
  kl time := (p_nu AT TIME ZONE 'Europe/Stockholm')::time;
  s text := CASE WHEN p_lage = 'skarp' THEN 'skickad' ELSE 'skugga' END;
  r record;
  n integer := 0;
  namn text;
  h30 integer;
BEGIN
  DELETE FROM kommunnotis_ny WHERE dag < d - 2;
  IF kl < time '06:00' OR kl >= time '21:00' THEN RETURN 0; END IF;
  FOR r IN
    SELECT DISTINCT ON (e.id) e.id AS enhet, e.kommun, v.nr, v.rubrik, v.text, v.ord, v.warning_id,
           (p.kommun IS NOT NULL) AS period
    FROM app_enhet e
    LEFT JOIN kommunvarning v ON v.kommun = e.kommun AND v.lage = p_lage AND v.status = s
      AND (v.skickad AT TIME ZONE 'Europe/Stockholm')::date = d AND v.skickad < e.kommun_sedan
      AND v.ord IS DISTINCT FROM 'period_slut'
      AND CASE WHEN v.warning_id < 0
        THEN EXISTS (SELECT 1 FROM kommun_rostfara f WHERE f.kommun = v.kommun AND (f.halka OR f.frys)
                     AND f.uppdaterad > p_nu - interval '30 minutes')
        ELSE EXISTS (SELECT 1 FROM kommunvarning_ytor(p_nu, false) y WHERE y.warning_id = v.warning_id) END
    LEFT JOIN kommun_period p ON p.lage = p_lage AND p.kommun = e.kommun AND p.slut IS NULL
    WHERE e.pushtoken IS NOT NULL AND e.kommunvarning AND e.kommun IS NOT NULL
      AND (e.kommun_sedan AT TIME ZONE 'Europe/Stockholm')::date = d
      AND e.kommun_sedan <= p_nu - interval '10 minutes'
      AND (v.nr IS NOT NULL OR p.kommun IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM kommunnotis_ny x WHERE x.enhet = e.id AND x.dag = d AND x.lage = p_lage AND x.kommun = e.kommun)
      -- telefonen fick inte kommunens notis i dag när den gick (den stod inte där då)
      AND NOT EXISTS (SELECT 1 FROM kommunvarning f WHERE f.lage = p_lage AND f.kommun = e.kommun AND f.status = s
                      AND (f.skickad AT TIME ZONE 'Europe/Stockholm')::date = d AND f.skickad >= e.kommun_sedan)
    ORDER BY e.id, v.niva DESC NULLS LAST, v.skickad DESC NULLS LAST
  LOOP
    SELECT k.namn INTO namn FROM kommun_yta k WHERE k.kommun = r.kommun;
    h30 := kommunnotis_halkdagar(r.kommun, d);
    INSERT INTO kommunnotis_ny (enhet, dag, lage, kommun, nr) VALUES (r.enhet, d, p_lage, r.kommun, coalesce(r.nr, 0));
    IF p_lage = 'skarp' THEN
      -- I en halkperiod får den som kommer dit periodens ord, inte dagens rad (som kan säga att perioden började).
      IF r.nr IS NOT NULL AND NOT r.period THEN
        INSERT INTO push_utskick (slag, enhet, rubrik, text, varfor, sen) VALUES ('varning', r.enhet, r.rubrik, r.text,
          'Telefonen har stått still i ' || namn || ' en stund, och ' || namn || ' fick dagens notis innan du kom hit. Faran gäller fortfarande.',
          kommunnotis_sen(CASE WHEN r.warning_id < 0 THEN r.ord ELSE 'smhi' END, r.period, d + (8 - extract(isodow FROM d)::int)));
      ELSE
        INSERT INTO push_utskick (slag, enhet, rubrik, text, varfor, sen) VALUES ('varning', r.enhet,
          kommunvarning_rost_rubrik('period', namn), kommunvarning_rost_text('period'),
          kommunnotis_varfor('period', namn, h30, true), kommunnotis_sen('period', true, d + (8 - extract(isodow FROM d)::int)));
      END IF;
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['kommunnotis_halkdagar(text, date)', 'kommunnotis_beslut(text, text, boolean, boolean, timestamptz)',
    'kommunnotis_varfor(text, text, integer, boolean)', 'kommunnotis_sen(text, boolean, date)',
    'kommunvarning_kandidater(timestamptz, boolean)', 'kommunvarning_mottagare(bigint)',
    'kommunvarningar_steg(timestamptz, text, boolean)', 'kommunvarning_ny_kommun(timestamptz, text)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM anon'; END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM authenticated'; END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO service_role'; END IF;
  END LOOP;
END $$;
