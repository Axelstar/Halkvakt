-- 200: tipsens foton får också ligga i marknadsforing/foton här (Malin 17/12, DECISIONS #1146). Idempotent.
-- Tips 19, Nytt körkort i familjen?, får designytans foto, och De stora resdagarna i jul läggs in igen med tomten, som ett förslag.
ALTER TABLE social_tips DROP CONSTRAINT IF EXISTS social_tips_bakgrund_check;
ALTER TABLE social_tips ADD CONSTRAINT social_tips_bakgrund_check CHECK (bakgrund ~
  '^https://(images\.(unsplash|pexels)\.com|raw\.githubusercontent\.com/Axelstar/halkvakt/main/marknadsforing/foton)/');

-- Temat tas bort, annars väljer posta.mjs ett foto ur bildbanken i stället. Bara ett förslag ändras, aldrig ett godkänt tips.
UPDATE social_tips SET
  bakgrund = 'https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/ovningskor.jpg',
  bakgrund_av = 'Efrem Efre / Pexels · montage', tema = NULL, visa_bild = true
WHERE id = 19 AND rubrik = 'Nytt körkort i familjen?' AND status = 'forslag';

-- Tips 25 postades 14/12 och ändras inte; texterna är dess egna.
INSERT INTO social_tips (kategori, rubrik, underrad, text, text_ig, stat, stat_text, kalla, kalla_url, bakgrund, bakgrund_av, foreslagen_av)
SELECT kategori, rubrik, underrad, text, text_ig, stat, stat_text, kalla, kalla_url,
  'https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/tomten-tonad.jpg', 'Robin Le Mee / Unsplash', 'Malin'
FROM social_tips g
WHERE g.id = 25 AND g.rubrik = 'De stora resdagarna i jul'
  AND NOT EXISTS (SELECT 1 FROM social_tips n WHERE n.bakgrund LIKE '%/marknadsforing/foton/tomten-tonad.jpg');
