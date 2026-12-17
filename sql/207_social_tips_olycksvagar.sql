-- 207: reelen om vägarna med flest olyckor som förslag i admin (Malin 17/12, DECISIONS #1160). Idempotent. Inget postas förrän någon har godkänt.
ALTER TABLE social_tips DROP CONSTRAINT IF EXISTS social_tips_film_check;
ALTER TABLE social_tips ADD CONSTRAINT social_tips_film_check CHECK (film IN ('rosten', 'varningar', 'planera', 'kommun', 'i1', 'm1r', 'm2r', 'm3r', 'r2', 'j1', 'v'));

INSERT INTO social_tips (kategori, rubrik, text, text_ig, bakgrund, bakgrund_av, film, kalla, kalla_url, foreslagen_av)
SELECT v.*, 'Malin' FROM (VALUES
  ($t$sakerhet$t$, $t$Reel: Här sker flest olyckor i december och januari$t$, $t$E6 genom Göteborg är den vägsträcka där polisen rapporterat flest olyckor i december och januari: 46 på fem år. Sedan kommer väg 275 genom Stockholm med 41.
E4 genom Skellefteå, E18 och väg 56 genom Västerås har 29 var, E20 genom Stockholm 26, och E4 genom Örnsköldsvik och Nyköping 25 var.
Talen gäller alla slags olyckor. Kör du där i vinter: ge dig gott om tid och håll avstånd. Halkvakt säger till med rösten om halka, olyckor och hinder längs vägen.
Källa: Transportstyrelsen, sammanställt av If, https://via.tt.se/pressmeddelande/4190427/allt-farre-omkommer-i-jultrafiken-har-ar-sveriges-mest-olycksdrabbade-vagar?lang=sv
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$E6 genom Göteborg är den vägsträcka där polisen rapporterat flest olyckor i december och januari: 46 på fem år. Sedan kommer väg 275 genom Stockholm med 41.
E4 genom Skellefteå, E18 och väg 56 genom Västerås har 29 var, E20 genom Stockholm 26, och E4 genom Örnsköldsvik och Nyköping 25 var.
Talen gäller alla slags olyckor. Kör du där i vinter: ge dig gott om tid och håll avstånd. Halkvakt säger till med rösten om halka, olyckor och hinder längs vägen.
Källa: Transportstyrelsen, sammanställt av If
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/v-fardig.jpg$t$, $t$Thirdman / Pexels$t$, $t$v$t$, $t$Transportstyrelsen, sammanställt av If$t$, $t$https://via.tt.se/pressmeddelande/4190427/allt-farre-omkommer-i-jultrafiken-har-ar-sveriges-mest-olycksdrabbade-vagar?lang=sv$t$)
) AS v (kategori, rubrik, text, text_ig, bakgrund, bakgrund_av, film, kalla, kalla_url)
WHERE NOT EXISTS (SELECT 1 FROM social_tips t WHERE t.bakgrund = v.bakgrund);
