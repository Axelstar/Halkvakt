-- RESERVE HOURS: THE RESERVE ROWS AND THE MARK (DECISIONS #1133; halkvakt-kuvos F109). MET Nordic is the only forecast source of the
-- model (K), the city points and the small-road voice. When MET's server does not answer, an hour is computed from the reserve: the later
-- hours R+12 … R+29 of an earlier run, which the chains store in every run that succeeds (ny_kandidat_ph_reserv below for K and the
-- cities, a file of its own in the private bucket for the small roads). The values of such an hour are written where every hour is
-- written (ny_kandidat_live, the logs, smavag_live), so the app and the rules read them as any hour.
--
-- No existing table, function or switch is changed. ORDER: before the workflows that use the tables are merged; until they exist no
-- reserve is stored and no hour is computed from one, and the ordinary hours go as before. BACK: drop the two tables. Idempotent.

-- THE RESERVE ROWS of the model and the city points: PH for the hours R+12 … R+29 of every run, written by ny-kandidat-reserv.yml
-- (ny-kandidat-db.ts skriv-ph-reserv, stadskedjan.ts ph-reserv). A TABLE OF ITS OWN, never ny_kandidat_ph: the candidate on a quarter
-- (kandidat_snabb_rakna) reads ny_kandidat_ph by the hour without asking for the run, and would have computed from a reserve row at the
-- start of every block, with MET answering and with no mark. Only the hourly job reads this table (ny-kandidat-db.ts ph-timme), and it
-- uses a group's reserve rows only when the group has no row in ny_kandidat_ph for the hour. A row is never replaced by one from an
-- older run (the statement's WHERE). The writer deletes the hours that have passed before it writes; no other job thins the table.
CREATE TABLE IF NOT EXISTS ny_kandidat_ph_reserv (
  korning timestamptz NOT NULL,          -- the run R the hour was computed from
  tid     timestamptz NOT NULL,          -- the hour (UTC), R+12 … R+29
  punkt   text NOT NULL,
  ph      real,                          -- the physics + the correction (°C), as ny_kandidat_ph.ph
  PRIMARY KEY (tid, punkt)
);
COMMENT ON TABLE ny_kandidat_ph_reserv IS 'The reserve rows (sql/194, DECISIONS #1133): PH for the later hours R+12 … R+29 of each MET Nordic run, for the model''s points and the city points. Read only by the hourly job, and only for an hour whose ordinary run is missing in ny_kandidat_ph.';
-- Autovacuum as ny_kandidat_ph (sql/068): the table is rewritten four times a day.
ALTER TABLE ny_kandidat_ph_reserv SET (autovacuum_vacuum_scale_factor = 0.02, autovacuum_vacuum_threshold = 1000,
                                       autovacuum_analyze_scale_factor = 0.02, autovacuum_analyze_threshold = 1000);

-- THE MARK says which hours were computed from the reserve: one row per chain and hour, written by the hourly jobs
-- (ingest/reservtimme.ts) BEFORE the hour's values: if the mark cannot be written, the hour is not computed from the reserve, so no
-- reserve hour stands unmarked in a measurement. A measurement that must keep the ordinary hours apart joins on it. When a later round
-- computes the same hour from its ordinary run, the row gets ersatt_at and stays: the first round's values may already stand in a log
-- that keeps its first row (ny_kandidat_logga() writes a hour once). Rows are never deleted: a few hundred per winter at most. Nothing
-- reads the table in the rules or in the publication.
CREATE TABLE IF NOT EXISTS reservtimme (
  kedja          text NOT NULL CHECK (kedja IN ('k', 'stad', 'smavag')),   -- k: the stations and road points; stad: the city points B and C; smavag: the small-road voice
  tid            timestamptz NOT NULL,                  -- the hour (UTC)
  korning        timestamptz NOT NULL,                  -- the newest MET Nordic run among the hour's reserve rows
  korning_aldst  timestamptz NOT NULL,                  -- the oldest; the same as korning unless an earlier reserve write was cut short
  reserv_punkter integer NOT NULL CHECK (reserv_punkter > 0),   -- the points computed from the reserve that hour
  skriven_at     timestamptz NOT NULL DEFAULT now(),    -- when the hour was first computed from the reserve
  ersatt_at      timestamptz,                           -- when a later round computed the hour from its ordinary run; NULL = the reserve's values stand
  PRIMARY KEY (kedja, tid),
  CHECK (korning_aldst <= korning AND korning < tid)
);
COMMENT ON TABLE reservtimme IS 'The hours the model (k), the city points (stad) and the small-road voice (smavag) computed from the reserve, MET Nordic''s earlier run, because the ordinary run was missing (sql/194, DECISIONS #1133). A mark for measurements; read by no rule.';

-- Locked twice (CLAUDE.md, DECISIONS #653): RLS without a policy; only the service role gets the tables.
ALTER TABLE ny_kandidat_ph_reserv ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservtimme ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE ny_kandidat_ph_reserv FROM PUBLIC;
REVOKE ALL ON TABLE reservtimme FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE ny_kandidat_ph_reserv FROM anon;
    REVOKE ALL ON TABLE reservtimme FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE ny_kandidat_ph_reserv FROM authenticated;
    REVOKE ALL ON TABLE reservtimme FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE ny_kandidat_ph_reserv TO service_role;
    GRANT ALL ON TABLE reservtimme TO service_role;
  END IF;
END $$;
