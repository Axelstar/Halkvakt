-- 171: Halkvakts egna bilder som bakgrund i tipsen, bredvid Unsplash och Pexels (FÖRSLAG DECISIONS #1085). Idempotent.
-- Malin 9/12: tipset *Bron fryser först* får den svartvita bron ur designen *Sociala medier utkast* i stället för bildbankens foto.
-- De egna bilderna ligger i marknadsforing/bakgrunder/ på main och hämtas därifrån när bilden ritas.
ALTER TABLE social_tips DROP CONSTRAINT IF EXISTS social_tips_bakgrund_check;
ALTER TABLE social_tips ADD CONSTRAINT social_tips_bakgrund_check CHECK (
  bakgrund ~ '^https://images\.(unsplash|pexels)\.com/'
  OR bakgrund ~ '^https://raw\.githubusercontent\.com/Axelstar/halkvakt/main/marknadsforing/bakgrunder/[A-Za-z0-9._-]+$');

-- Bara medan tipset inte är postat; en ändring av ett godkänt tips tar inte bort godkännandet här, eftersom Malin bad om bilden.
UPDATE social_tips SET bakgrund = 'https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/bakgrunder/bron-svartvit.jpg', bakgrund_av = 'Halkvakt'
  WHERE rubrik = 'Bron fryser först' AND status IN ('forslag', 'godkand')
    AND bakgrund IS DISTINCT FROM 'https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/bakgrunder/bron-svartvit.jpg';
