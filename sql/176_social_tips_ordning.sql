-- 176: förslagen under Tips går att ordna för hand (Malin 9/12, FÖRSLAG DECISIONS #1090). Idempotent.
-- ordning sätts av admin när Malin drar ett förslag; utan ordning visas de redigerade först och sedan de nyaste. Ordningen gäller
-- bara listan över förslag: kön av godkända tips postas som förut i den ordning de godkändes.
ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS ordning integer;
