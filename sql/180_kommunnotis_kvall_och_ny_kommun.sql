-- 180: KVÄLLSFÖNSTRET OCH NOTISEN VID NY KOMMUN (Malin och Axel 11/12, DECISIONS #1105). Idempotent. Kräver sql/157, 161, 178.
--
-- Malin 11/12: en förare som varit i Malmö utan halka och kommer till Lund kl. 10, när Lunds notis redan gått, fick ingenting; och
-- halka som kommer efter 17 syntes först nästa morgon. Två tillägg, med samma regler som förut (sql/178: bara det som är nytt, högst
-- en notis per telefon och dygn, aldrig samma sak två gånger, tyst på natten):
--   1. Kvällsfönstret 17.00–21.00 (fönster 3). Som eftermiddagen: bara det som inte fanns i ett tidigare fönster samma dag.
--   2. Ny kommun: när en telefon under dagen (06–21) har kommit till en kommun som fått en notis i dag innan telefonen kom dit, och
--      faran där gäller fortfarande, får telefonen den notisen, om den inte redan fått en notis i dag. Inte i en kommun där telefonen
--      brukar vara (minst två dagar, sql/153): där fick den notisen när den gick.
-- Vad som sparas: app_enhet får kommunen före och när kommunen senast byttes (serverns klocka; telefonen skickar inget nytt), och
-- kommunnotis_ny en rad per telefon och dag som fått notisen vid ny kommun (slumpat id, dag, kommun), borttagen efter två dygn. Det
-- behövs för dygnstaket, eftersom inget annat utskick sparar mottagarna.

-- 1. Kvällsfönstret.
ALTER TABLE kommun_halkdag DROP CONSTRAINT IF EXISTS kommun_halkdag_fonster_check;
ALTER TABLE kommun_halkdag ADD CONSTRAINT kommun_halkdag_fonster_check CHECK (fonster IN (1, 2, 3));

CREATE OR REPLACE FUNCTION kommunvarning_rost_fonster(t timestamptz) RETURNS smallint LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN (t AT TIME ZONE 'Europe/Stockholm')::time >= time '05:30' AND (t AT TIME ZONE 'Europe/Stockholm')::time < time '08:00' THEN 1
    WHEN (t AT TIME ZONE 'Europe/Stockholm')::time >= time '14:30' AND (t AT TIME ZONE 'Europe/Stockholm')::time < time '17:00' THEN 2
    WHEN (t AT TIME ZONE 'Europe/Stockholm')::time >= time '17:00' AND (t AT TIME ZONE 'Europe/Stockholm')::time < time '21:00' THEN 3
  END::smallint
$$;

-- Som i sql/178; ett senare fönster räknar bara det som inte fanns i ett tidigare fönster samma dag.
CREATE OR REPLACE FUNCTION kommunnotis_ord(p_kommun text, p_halka boolean, p_frys boolean, p_nu timestamptz, p_fonster smallint)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = public, extensions AS $$
DECLARE
  d date := (p_nu AT TIME ZONE 'Europe/Stockholm')::date;
  tidig_halka boolean;
  tidig_frys boolean;
  frys_igar boolean;
  dagar30 integer;
  halka3 boolean;
BEGIN
  IF p_fonster > 1 THEN
    SELECT coalesce(bool_or(halka), false), coalesce(bool_or(frys), false) INTO tidig_halka, tidig_frys
      FROM kommun_halkdag WHERE kommun = p_kommun AND dag = d AND fonster < p_fonster;
    p_halka := p_halka AND NOT tidig_halka;
    p_frys := p_frys AND NOT tidig_frys AND NOT tidig_halka;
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

-- 2. Ny kommun.
ALTER TABLE app_enhet ADD COLUMN IF NOT EXISTS kommun_fore text CHECK (kommun_fore ~ '^[0-9]{4}$');
ALTER TABLE app_enhet ADD COLUMN IF NOT EXISTS kommun_sedan timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS kommunnotis_ny (
  enhet uuid NOT NULL REFERENCES app_enhet (id) ON DELETE CASCADE,   -- Radera min data tar raden med sig
  dag date NOT NULL,
  lage text NOT NULL CHECK (lage IN ('skugga', 'skarp')),
  kommun text NOT NULL CHECK (kommun ~ '^[0-9]{4}$'),
  nr bigint NOT NULL,                                -- kommunvarning-raden vars notis telefonen fick
  skapad timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (enhet, dag, lage)
);
ALTER TABLE kommunnotis_ny ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE kommunnotis_ny FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE kommunnotis_ny FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE kommunnotis_ny FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN GRANT ALL ON TABLE kommunnotis_ny TO service_role; END IF;
END $$;

-- Dygnstaket som i sql/157, och en telefon som fått notisen vid ny kommun i dag får ingen mer.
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
        AND (e.kommun = f.kommun OR EXISTS (SELECT 1 FROM app_enhet_kommun k WHERE k.id = e.id AND k.kommun = f.kommun AND k.dagar >= 2)))
    AND NOT EXISTS (
      SELECT 1 FROM kommunnotis_ny n
      WHERE n.enhet = e.id AND n.lage = v.lage AND n.dag = (v.skickad AT TIME ZONE 'Europe/Stockholm')::date);
END $$;

-- Telefonerna som kommit till en kommun efter dagens notis där, och notisen de ska få. Gäller bara 06–21.
CREATE OR REPLACE FUNCTION kommunvarning_ny_kommun(p_nu timestamptz, p_lage text) RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE
  d date := (p_nu AT TIME ZONE 'Europe/Stockholm')::date;
  kl time := (p_nu AT TIME ZONE 'Europe/Stockholm')::time;
  s text := CASE WHEN p_lage = 'skarp' THEN 'skickad' ELSE 'skugga' END;
  r record;
  n integer := 0;
BEGIN
  DELETE FROM kommunnotis_ny WHERE dag < d - 2;
  IF kl < time '06:00' OR kl >= time '21:00' THEN RETURN 0; END IF;
  FOR r IN
    SELECT DISTINCT ON (e.id) e.id AS enhet, v.nr, v.kommun, v.rubrik, v.text
    FROM app_enhet e
    JOIN kommunvarning v ON v.kommun = e.kommun AND v.lage = p_lage AND v.status = s
      AND (v.skickad AT TIME ZONE 'Europe/Stockholm')::date = d AND v.skickad < e.kommun_sedan
    WHERE e.pushtoken IS NOT NULL AND e.kommunvarning
      AND (e.kommun_sedan AT TIME ZONE 'Europe/Stockholm')::date = d
      -- där telefonen brukar vara fick den notisen när den gick
      AND NOT EXISTS (SELECT 1 FROM app_enhet_kommun k WHERE k.id = e.id AND k.kommun = e.kommun AND k.dagar >= 2)
      -- faran gäller fortfarande: rösten i kommun_rostfara (högst 30 minuter gammal), SMHI:s varning i flödet
      AND CASE WHEN v.warning_id < 0
        THEN EXISTS (SELECT 1 FROM kommun_rostfara f WHERE f.kommun = v.kommun AND (f.halka OR f.frys)
                     AND f.uppdaterad > p_nu - interval '30 minutes')
        ELSE EXISTS (SELECT 1 FROM kommunvarning_ytor(p_nu, false) y WHERE y.warning_id = v.warning_id) END
      -- dygnstaket: ingen notis vid ny kommun i dag, och ingen kommunnotis i dag där telefonen var eller brukar vara
      AND NOT EXISTS (SELECT 1 FROM kommunnotis_ny x WHERE x.enhet = e.id AND x.dag = d AND x.lage = p_lage)
      AND NOT EXISTS (
        SELECT 1 FROM kommunvarning f
        WHERE f.lage = p_lage AND f.status = s AND (f.skickad AT TIME ZONE 'Europe/Stockholm')::date = d
          AND ((f.kommun = e.kommun_fore AND f.skickad < e.kommun_sedan)
            OR (f.kommun = e.kommun AND f.skickad >= e.kommun_sedan)
            OR EXISTS (SELECT 1 FROM app_enhet_kommun k WHERE k.id = e.id AND k.kommun = f.kommun AND k.dagar >= 2)))
    ORDER BY e.id, v.niva DESC, v.skickad DESC
  LOOP
    INSERT INTO kommunnotis_ny (enhet, dag, lage, kommun, nr) VALUES (r.enhet, d, p_lage, r.kommun, r.nr);
    IF p_lage = 'skarp' THEN
      INSERT INTO push_utskick (slag, enhet, rubrik, text) VALUES ('varning', r.enhet, r.rubrik, r.text);
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION kommunvarningar_korning() RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE l text;
BEGIN
  SELECT lage INTO l FROM kommunvarning_brytare;
  IF l IS NULL OR l = 'av' THEN PERFORM kommunvarningar_stoppa(NULL); RETURN 0; END IF;
  RETURN kommunvarningar_steg(now(), l, false) + kommunvarning_ny_kommun(now(), l);
END $$;

-- Brytaren som i sql/157; stänger också köade notiser vid ny kommun.
CREATE OR REPLACE FUNCTION kommunvarningar_stoppa(p_behall text) RETURNS integer
LANGUAGE plpgsql SET search_path = public, extensions AS $$
DECLARE n integer;
BEGIN
  UPDATE kommunvarning SET status = 'stoppad' WHERE status = 'väntar' AND lage <> 'torr' AND lage IS DISTINCT FROM p_behall;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF p_behall IS DISTINCT FROM 'skarp' THEN
    UPDATE push_utskick p SET klar = now(), skickade = 0, fallna = 0, fel = 'stoppad av kommunvarningarnas brytare'
    WHERE p.klar IS NULL AND (p.id IN (SELECT v.utskick FROM kommunvarning v WHERE v.utskick IS NOT NULL)
      OR (p.slag = 'varning' AND p.enhet IN (SELECT x.enhet FROM kommunnotis_ny x WHERE x.lage = 'skarp')));
    UPDATE kommunvarning v SET status = 'stoppad'
    WHERE v.status = 'skickad' AND v.utskick IN (SELECT p.id FROM push_utskick p WHERE p.fel = 'stoppad av kommunvarningarnas brytare');
  END IF;
  RETURN n;
END $$;
