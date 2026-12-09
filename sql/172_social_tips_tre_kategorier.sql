-- 172: tipsen har tre kategorier, *Nytt i appen* går upp i *Om appen* (Malin 9/12, FÖRSLAG DECISIONS #1085). Idempotent.
-- Varje tips i nyhet, också postade och slängda, flyttas till appen innan nyhet tas bort ur listan.
UPDATE social_tips SET kategori = 'appen' WHERE kategori = 'nyhet';
ALTER TABLE social_tips DROP CONSTRAINT IF EXISTS social_tips_kategori_check;
ALTER TABLE social_tips ADD CONSTRAINT social_tips_kategori_check CHECK (kategori IN ('sakerhet', 'appen', 'dela'));
