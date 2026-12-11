-- 181: BROARNA MED EN STATION PÅ BRON — tabellen som publiceringen läser (DECISIONS #1101 steg 2; halkvakt-kuvos F107, F108).
-- Bengt 11/12: listan läses ur kuvösen, inte ur det publika repot.
--
-- bro_egen_station bär de av appens broar (data/bridges.geojson, OSM-vägens id) som har en väderstation på bron, med stationen
-- och dess huvudstation (samma id, eller för en fjärryta id:t utan 100). Raderna laddas av ingest/brostationer-db.ts ur kuvösens
-- kuvos/brostationer-drift-2026-12.json genom överlägget; inga rader står i den här filen. Publiceringen läser tabellen för
-- broarnas skugga (publish/snapshot-core.ts, broarnasSkugga): en bro på listan läser sin egen brobana (E), de andra grannen (R).
-- En tom eller saknad tabell ger bara R. Ingen förardata. Idempotent. service_role får sina rättigheter i samma fil (DECISIONS #653).
CREATE TABLE IF NOT EXISTS bro_egen_station (
  bro      text PRIMARY KEY CHECK (bro ~ '^[0-9]+$'),
  station  text NOT NULL CHECK (station ~ '^[0-9]+$'),
  huvud    text NOT NULL CHECK (huvud ~ '^[0-9]+$'),
  CHECK (huvud = station OR station = huvud || '100')
);

ALTER TABLE bro_egen_station ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bro_egen_station FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE bro_egen_station FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE bro_egen_station FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE bro_egen_station TO service_role;
  END IF;
END $$;
