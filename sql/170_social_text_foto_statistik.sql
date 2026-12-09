-- 170: inläggens fasta textrader, foto som bakgrund och statistik med källa i tipsen (FÖRSLAG DECISIONS #1084). Idempotent.
-- 1. social_installning tar också nycklarna text:<nyckel>: en fast rad i inläggens text (marknadsforing/textmallar.mjs
--    TEXTMALLAR), ändrad i admin (Sociala medier → Mallar). Utan rad gäller standardraden.
-- 2. social_tips får bakgrund (ett foto från images.unsplash.com eller images.pexels.com, vars licenser tillåter kommersiellt
--    bruk) med bakgrund_av (fotografen), och stat, stat_text, kalla och kalla_url (ett tal med sin källa). Bilden visar talet
--    stort och källan i foten (bildmall.mjs tipsHtml).
-- 3. Startbankens förslag om säker körning som ingen har ändrat får foton, och tre av dem ett kontrollerat tal med källa.
ALTER TABLE social_installning DROP CONSTRAINT IF EXISTS social_installning_nyckel_check;
ALTER TABLE social_installning ADD CONSTRAINT social_installning_nyckel_check
  CHECK (nyckel = 'tips' OR nyckel LIKE 'bildtext:%' OR nyckel LIKE 'text:%');

ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS bakgrund text CHECK (bakgrund ~ '^https://images\.(unsplash|pexels)\.com/');
ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS bakgrund_av text CHECK (length(bakgrund_av) <= 80);
ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS stat text CHECK (length(stat) <= 12);
ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS stat_text text CHECK (length(stat_text) <= 90);
ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS kalla text CHECK (length(kalla) <= 80);
ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS kalla_url text CHECK (kalla_url ~ '^https://');

-- Fotona (Unsplash, fotografen i foten). Bara förslag från startbanken som ingen har ändrat och som saknar foto.
UPDATE social_tips SET bakgrund = 'https://images.unsplash.com/photo-' || v.foto || '?w=1080&h=1350&fit=crop&q=80', bakgrund_av = v.av || ' / Unsplash'
FROM (VALUES
  ('Bron fryser först', '1544278410-77df0fd482fb', 'Igor Oliyarnik'),
  ('Runt noll är farligast', '1518203441944-e9578e4b1635', 'Kristaps Grundsteins'),
  ('Klar natt, hal morgon', '1773398348532-0a1de5110a00', 'Krists Luhaers'),
  ('Håll längre avstånd', '1517690623533-ca77a9a4b402', 'Federico Beccari'),
  ('Vinterdäck från 1 december', '1608913289308-cf0ac2eaefe8', 'Marcel Strauß'),
  ('Skrapa hela rutan', '1614587396292-8e7aefcee7f6', 'Nikola Johnny Mirkovic'),
  ('Mörkt, halt och vilt', '1773398348702-500c3d26a6c1', 'Krists Luhaers')
) AS v (rubrik, foto, av)
WHERE social_tips.rubrik = v.rubrik AND social_tips.foreslagen_av = 'startbanken' AND social_tips.status = 'forslag'
  AND social_tips.andrad IS NULL AND social_tips.bakgrund IS NULL;

-- Talen, lästa 9/12 hos källan: Transportstyrelsen (medeltal 2015–2024 för 20 december–12 januari), VTI:s test av åretruntdäck
-- (bromssträckan på is i snitt drygt 30 procent längre än nordiska vinterdäck) och Nationella viltolycksrådet (72 320
-- viltolyckor på väg 2025, sammanställt av If). Meningen med talet läggs före länkraden i båda texterna.
UPDATE social_tips SET stat = v.stat, stat_text = v.stat_text, kalla = v.kalla, kalla_url = v.url,
  text = replace(text, E'\n\nLadda ner Halkvakt gratis:', E'\n\n' || v.mening || E'\n\nLadda ner Halkvakt gratis:'),
  text_ig = replace(text_ig, E'\n\nHalkvakt är gratis för iPhone och Android.', E'\n\n' || v.mening || E'\n\nHalkvakt är gratis för iPhone och Android.')
FROM (VALUES
  ('Håll längre avstånd', '13', 'omkommer i snitt i trafiken mellan 20 december och 12 januari', 'Transportstyrelsen',
   'https://www.transportstyrelsen.se/sv/om-oss/pressrum/nyhetsarkiv/2024/ta-det-lugnt-i-jul--och-nyarstrafiken/',
   'Mellan 20 december och 12 januari omkommer i snitt 13 personer i trafiken, och nästan hälften av olyckorna sker på isigt eller snöigt väglag. Källa: Transportstyrelsen.'),
  ('Vinterdäck från 1 december', '30 %', 'längre bromssträcka på is med åretruntdäck än med nordiska vinterdäck, i snitt', 'VTI',
   'https://via.tt.se/pressmeddelande/3383644/vti-avrader-fran-aretruntdack-inte-trafiksakra',
   'Åretruntdäck bromsar i snitt drygt 30 procent längre på is än nordiska vinterdäck. Källa: VTI.'),
  ('Mörkt, halt och vilt', '72 320', 'viltolyckor på svenska vägar 2025, nästan 200 om dygnet', 'Nationella viltolycksrådet',
   'https://via.tt.se/pressmeddelande/4560494/viltolyckorna-blir-allt-vanligare-och-dyrare',
   'Under 2025 rapporterades 72 320 viltolyckor på svenska vägar, nästan 200 om dygnet. Källa: Nationella viltolycksrådet.')
) AS v (rubrik, stat, stat_text, kalla, url, mening)
WHERE social_tips.rubrik = v.rubrik AND social_tips.foreslagen_av = 'startbanken' AND social_tips.status = 'forslag'
  AND social_tips.andrad IS NULL AND social_tips.stat IS NULL;
