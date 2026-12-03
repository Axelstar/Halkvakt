-- 153: platsdelningens kommunlista och gallringen efter 90 dygn (DECISIONS #1031; Axel 2/12). Idempotent.
-- Till raden per installation (sql/130) kommer en kort lista: de kommuner telefonen har varit i de senaste 90 dygnen, med
-- dagen den senast sågs där och hur många olika dagar. Ingen tid på dygnet, ingen ordning, ingen resa och ingen position.
-- Appen räknar kommunen i telefonen och skickar bara koderna, och bara när bilen står och efter förarens ja till just listan.
-- En rad från ett äldre bygge, där föraren sa ja till den senaste kommunen och inget mer, får ingen lista: funktionen
-- app-enhet skriver bara hit när appen skickar fältet kommuner.
-- sql/130 gav indexet på app_enhet (kommun) namnet app_enhet_kommun. Tabeller och index delar namn i Postgres, så
-- CREATE TABLE IF NOT EXISTS såg indexet och skapade ingen tabell, och nästa sats föll (dbknapp 47197561732, 3/12; allt rullades
-- tillbaka). Indexet byter namn först. Bara när namnet bär ett index: efter den här filen bär det tabellen.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relname = 'app_enhet_kommun' AND c.relkind = 'i') THEN
    ALTER INDEX public.app_enhet_kommun RENAME TO app_enhet_kommun_idx;
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS app_enhet_kommun (
  id uuid NOT NULL REFERENCES app_enhet (id) ON DELETE CASCADE,
  kommun text NOT NULL CHECK (kommun ~ '^[0-9]{4}$'),
  sedd date NOT NULL DEFAULT ((now() AT TIME ZONE 'UTC')::date),
  dagar integer NOT NULL DEFAULT 1 CHECK (dagar >= 1),
  PRIMARY KEY (id, kommun)
);
CREATE INDEX IF NOT EXISTS app_enhet_kommun_kommun ON app_enhet_kommun (kommun);
ALTER TABLE app_enhet_kommun ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE app_enhet_kommun FROM PUBLIC;

-- Gallringen (ersätter 130:s 30 dygn): en installation som inte hört av sig på 90 dygn tas bort, och med den dess lista.
-- En kommun i listan faller bort 90 dygn efter att telefonen senast var där. Samma jobb som förut, kl. 03.35 UTC.
CREATE OR REPLACE FUNCTION gallra_app_enhet() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  n integer;
BEGIN
  DELETE FROM public.app_enhet_kommun WHERE sedd < (now() AT TIME ZONE 'UTC')::date - 90;
  DELETE FROM public.app_enhet WHERE uppdaterad < now() - interval '90 days';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.gallra_app_enhet() FROM PUBLIC;

-- Statistiken över vilka kommuner som hänger ihop: antal telefoner som har båda kommunerna i sin lista, avrundat till närmaste
-- tiotal och aldrig för ett par med färre än tjugo telefoner (samma gräns som 148). Paret, aldrig en telefon och aldrig en
-- riktning eller en tid. Tillsammans med app_enhet_kommun_stat det enda som får läsas ut för statistik och partner.
CREATE OR REPLACE FUNCTION app_enhet_kommunpar_stat()
RETURNS TABLE (kommun_a text, kommun_b text, antal integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT a.kommun, b.kommun, (round(count(*) / 10.0) * 10)::integer
  FROM app_enhet_kommun a JOIN app_enhet_kommun b ON b.id = a.id AND b.kommun > a.kommun
  GROUP BY a.kommun, b.kommun HAVING count(*) >= 20 ORDER BY 1, 2;
$$;
REVOKE ALL ON FUNCTION public.app_enhet_kommunpar_stat() FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE app_enhet_kommun FROM anon;
    REVOKE ALL ON FUNCTION public.gallra_app_enhet() FROM anon; REVOKE ALL ON FUNCTION public.app_enhet_kommunpar_stat() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE app_enhet_kommun FROM authenticated;
    REVOKE ALL ON FUNCTION public.gallra_app_enhet() FROM authenticated; REVOKE ALL ON FUNCTION public.app_enhet_kommunpar_stat() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE app_enhet_kommun TO service_role;
  END IF;
END $$;
