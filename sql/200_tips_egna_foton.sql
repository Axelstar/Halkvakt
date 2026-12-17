-- 200: tipsens foton får också ligga i marknadsforing/foton här (Malin 17/12, DECISIONS #1146). Idempotent.
-- Tips 19, Nytt körkort i familjen?, får designytans foto.
ALTER TABLE social_tips DROP CONSTRAINT IF EXISTS social_tips_bakgrund_check;
ALTER TABLE social_tips ADD CONSTRAINT social_tips_bakgrund_check CHECK (bakgrund ~
  '^https://(images\.(unsplash|pexels)\.com|raw\.githubusercontent\.com/Axelstar/halkvakt/main/marknadsforing/foton)/');

-- Temat tas bort, annars väljer posta.mjs ett foto ur bildbanken i stället. Bara ett förslag ändras, aldrig ett godkänt tips.
UPDATE social_tips SET
  bakgrund = 'https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/ovningskor.jpg',
  bakgrund_av = 'Efrem Efre / Pexels · montage', tema = NULL, visa_bild = true
WHERE id = 19 AND rubrik = 'Nytt körkort i familjen?' AND status = 'forslag';
