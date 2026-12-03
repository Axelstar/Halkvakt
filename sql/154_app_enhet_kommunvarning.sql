-- 154: reglaget Varningar inom kommunen (DECISIONS #1032; Malin 3/12, Axel 3/12). Idempotent.
-- Föraren kan stänga notiserna om kommunen och ändå dela kommunen. Valet står på raden per installation (sql/130), och
-- app-push skickar inget utskick som riktas efter kommun eller län till en rad där det är falskt.
-- Sant från början: en rad från ett bygge utan reglaget kom av förarens ja till varningen före resan.
ALTER TABLE app_enhet ADD COLUMN IF NOT EXISTS kommunvarning boolean NOT NULL DEFAULT true;
