-- 200: tips 19, Nytt körkort i familjen?, får designytans foto (Malin 17/12, DECISIONS #1145). Idempotent.
-- Temat tas bort, annars väljer posta.mjs ett foto ur bildbanken i stället. Bara ett förslag ändras, aldrig ett godkänt tips.
UPDATE social_tips SET
  bakgrund = 'https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/ovningskor.jpg',
  bakgrund_av = 'Efrem Efre / Pexels · montage', tema = NULL, visa_bild = true
WHERE id = 19 AND rubrik = 'Nytt körkort i familjen?' AND status = 'forslag';
