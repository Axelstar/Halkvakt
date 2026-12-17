-- 199: KOMMUNNOTISERNA FÖRE 0.4.5 (Malin 17/12, S1-S4 i förslaget Kommunnotiserna 0.4.5, DECISIONS #1143). Idempotent. Kräver sql/183.
--
-- Skriver om sex funktioner ur sql/183; allt annat i dem är oförändrat:
--   S1  kommunnotis_ny får en rad också för den som fick kommunens notis när den gick, inte bara vid ny kommun. Den som lämnar
--       kommunen och kommer tillbaka samma dag får den därför inte igen. Samma tabell och samma uppgifter som förut (slumpat id,
--       dag, kommun), borttagna efter två dygn och med Radera min data.
--       SMHI:s varning går också till den som redan fått halknotisen samma dag, och i en halkperiod. Bara en lika hög eller högre
--       varning från SMHI samma dag stoppar den.
--   S2  Rutan vid ny kommun i halkperiod säger att halknotiserna går en gång i veckan, och vad som går direkt ändå. Rutan vid
--       frysrisk i en halkperiod säger samma sak (förut: bara en notis när något ändras).
--   S3  "Halka är ovanligt" är borta ur rutan.
--   S4  Beskedet om påminnelsen i veckan står först när halkperioden börjar (Android visar bara början av texten).

-- S4
CREATE OR REPLACE FUNCTION kommunvarning_rost_text(ord text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE ord
    WHEN 'frysrisk' THEN 'Vägen är blöt och nära noll vid mätstationer i kommunen, så det kan frysa på. Ta det lugnt, Halkvakt säger till var.'
    WHEN 'period_start' THEN 'Nu får du en påminnelse i veckan i stället för varje dag. Det har varit halt minst 10 av de senaste 30 dagarna.'
    WHEN 'paminnelse' THEN 'Halkperioden fortsätter. Kör säkert, Halkvakt varnar på vägen.'
    WHEN 'period_slut' THEN 'Ingen halka rapporterad på 7 dagar. Du får en notis nästa gång det blir halt.'
    WHEN 'period' THEN 'Det är halkperiod här. Kör säkert, Halkvakt varnar på vägen.'
    ELSE 'Trafikverket rapporterar halt väglag på vägar i kommunen i dag. Ta det lugnt, Halkvakt säger till var.' END
$$;

-- S2 och S3
CREATE OR REPLACE FUNCTION kommunnotis_varfor(ord text, namn text, h30 integer, i_period boolean) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE ord
    WHEN 'halka' THEN 'Det har varit halt ' || h30 || ' av de senaste 30 dagarna i ' || namn || '. Därför får du en notis varje dag det blir halt.'
    WHEN 'frysrisk' THEN CASE WHEN i_period
      THEN 'Det är halkperiod i ' || namn || ', så halknotiserna går en gång i veckan. Frysrisk som inte fanns i går får du ändå veta direkt.'
      ELSE 'Vägen är blöt och nära noll vid mätstationer i ' || namn || ', och i går fanns ingen frysrisk där.' END
    WHEN 'period_start' THEN 'Det har varit halt ' || h30 || ' av de senaste 30 dagarna i ' || namn || '. När halka är så vanlig blir en notis varje dag brus, så nu är det halkperiod.'
    WHEN 'paminnelse' THEN 'Det är halkperiod i ' || namn || ': halt ' || h30 || ' av de senaste 30 dagarna. Då får du en påminnelse i veckan i stället för en notis varje dag.'
    WHEN 'period_slut' THEN 'Trafikverket har inte rapporterat halka i ' || namn || ' på 7 dagar.'
    WHEN 'period' THEN 'Telefonen har stått still i ' || namn || ' en stund, och där är det halkperiod: halt ' || h30 || ' av de senaste 30 dagarna. Under en halkperiod skickar vi bara halknotiser en gång i veckan, för att undvika brus.'
    ELSE 'SMHI har utfärdat en varning för ' || namn || ', där telefonen står.' END
$$;

CREATE OR REPLACE FUNCTION kommunnotis_sen(ord text, i_period boolean, paminn date) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE ord
    WHEN 'halka' THEN 'Är det fortfarande halt i morgon får du en ny notis i morgon bitti. Blir det halt 10 av 30 dagar börjar en halkperiod, och då får du en påminnelse i veckan i stället.'
    WHEN 'frysrisk' THEN CASE WHEN i_period THEN 'Påminnelsen varje måndag fortsätter som vanligt.'
      ELSE 'Du får en ny notis om halka eller frysrisk kommer tillbaka en annan dag.' END
    WHEN 'period_start' THEN 'Du får en påminnelse varje måndag från 06:30 så länge perioden varar, och en notis direkt vid frysrisk eller en varning från SMHI. När det varit 7 dagar utan halka får du besked om att perioden är över.'
    WHEN 'paminnelse' THEN 'Nästa påminnelse kommer måndag ' || extract(day FROM paminn) || '/' || extract(month FROM paminn) || '. Ingen notis fram till dess betyder att halkan fortsätter som vanligt.'
    WHEN 'period_slut' THEN 'Påminnelserna slutar. Blir det halt igen får du en notis samma dag.'
    WHEN 'period' THEN 'Står telefonen kvar här får du påminnelsen varje måndag, och en notis direkt vid ny frysrisk eller en varning från SMHI.'
    ELSE 'Höjer SMHI nivån får du en ny notis.' END
$$;

-- S1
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
        AND NOT (v.warning_id > 0 AND (f.warning_id < 0 OR v.niva > f.niva)))
    AND NOT EXISTS (
      SELECT 1 FROM kommunnotis_ny n LEFT JOIN kommunvarning g ON g.nr = n.nr
      WHERE n.enhet = e.id AND n.lage = v.lage AND n.kommun = v.kommun AND n.dag = (v.skickad AT TIME ZONE 'Europe/Stockholm')::date
        AND n.nr <> v.nr
        AND NOT (v.warning_id > 0 AND (coalesce(g.warning_id, 0) <= 0 OR v.niva > g.niva)));
END $$;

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
    IF p_lage = 'torr' THEN
      SELECT count(*) INTO t FROM kommunvarning_mottagare(r.nr);
    ELSE
      -- Vem som fick kommunens notis i dag, så att den som lämnar kommunen och kommer tillbaka inte får den igen (DECISIONS #1143).
      INSERT INTO kommunnotis_ny (enhet, dag, lage, kommun, nr) SELECT m.id, d, p_lage, r.kommun, r.nr FROM kommunvarning_mottagare(r.nr) m
        ON CONFLICT (enhet, dag, lage, kommun) DO UPDATE SET nr = EXCLUDED.nr;
      GET DIAGNOSTICS t = ROW_COUNT;
    END IF;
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
      -- redan fått kommunens notis i dag, utom när det nu är SMHI:s varning och den inte fått den eller en lika hög
      AND NOT EXISTS (SELECT 1 FROM kommunnotis_ny x LEFT JOIN kommunvarning g ON g.nr = x.nr
                      WHERE x.enhet = e.id AND x.dag = d AND x.lage = p_lage AND x.kommun = e.kommun
                        AND NOT (coalesce(v.warning_id, 0) > 0 AND (coalesce(g.warning_id, 0) <= 0 OR v.niva > g.niva)))
      -- telefonen fick inte kommunens notis i dag när den gick (den stod inte där då)
      AND NOT EXISTS (SELECT 1 FROM kommunvarning f WHERE f.lage = p_lage AND f.kommun = e.kommun AND f.status = s
                      AND (f.skickad AT TIME ZONE 'Europe/Stockholm')::date = d AND f.skickad >= e.kommun_sedan)
    ORDER BY e.id, v.niva DESC NULLS LAST, (v.warning_id > 0) DESC NULLS LAST, v.skickad DESC NULLS LAST
  LOOP
    SELECT k.namn INTO namn FROM kommun_yta k WHERE k.kommun = r.kommun;
    h30 := kommunnotis_halkdagar(r.kommun, d);
    INSERT INTO kommunnotis_ny (enhet, dag, lage, kommun, nr) VALUES (r.enhet, d, p_lage, r.kommun, coalesce(r.nr, 0))
      ON CONFLICT (enhet, dag, lage, kommun) DO UPDATE SET nr = EXCLUDED.nr;
    IF p_lage = 'skarp' THEN
      -- I en halkperiod får den som kommer dit periodens ord, inte dagens rad (som kan säga att perioden började). SMHI:s går alltid.
      IF r.nr IS NOT NULL AND (NOT r.period OR r.warning_id > 0) THEN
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
