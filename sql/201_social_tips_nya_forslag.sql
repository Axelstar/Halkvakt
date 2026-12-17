-- 201: designytans nya förslag och ändringar i admin (Malin 17/12, DECISIONS #1148). Idempotent. Allt nytt är förslag: inget postas
-- förrän någon har godkänt det i admin.
ALTER TABLE social_tips DROP CONSTRAINT IF EXISTS social_tips_film_check;
ALTER TABLE social_tips ADD CONSTRAINT social_tips_film_check CHECK (film IN ('rosten', 'varningar', 'planera', 'kommun', 'i1', 'm1r', 'm2r', 'm3r', 'r2', 'j1'));

-- Tyck till! har ett nytt foto, och Inget konto, ingen inloggning är slängt på ytan. Bara förslag ändras.
UPDATE social_tips SET bakgrund = 'https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/tyck-till.jpg', bakgrund_av = 'RDNE Stock project / Pexels (redigerat)', tema = NULL, visa_bild = true
WHERE id = 4 AND rubrik = 'Tyck till!' AND status = 'forslag';
UPDATE social_tips SET status = 'slangd' WHERE id = 14 AND rubrik = 'Inget konto, ingen inloggning' AND status = 'forslag';

INSERT INTO social_tips (kategori, rubrik, text, text_ig, bakgrund, bakgrund_av, film, kalla, kalla_url, foreslagen_av)
SELECT v.*, 'Malin' FROM (VALUES
  ($t$appen$t$, $t$Kolla Halkvakt innan du åker hem till jul$t$, $t$Ska du köra hem till jul? Kolla Halkvakt innan du åker. Sök upp platsen där du ska fira i Planera resa, så ser du halka och andra varningar som är rapporterade längs vägen. Starta sedan vakten, så säger rösten till medan du kör.
Ge dig gott om tid och kom fram säkert till julen.
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#jul #halka #väglag #halkvakt$t$, $t$Ska du köra hem till jul? Kolla Halkvakt innan du åker. Sök upp platsen där du ska fira i Planera resa, så ser du halka och andra varningar som är rapporterade längs vägen. Starta sedan vakten, så säger rösten till medan du kör.
Ge dig gott om tid och kom fram säkert till julen. Gratis för iPhone och Android, länken finns i profilen.
#jul #halka #väglag #halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/j1-fardig.jpg$t$, $t$Erik Mclean / Pexels$t$, $t$j1$t$, NULL, NULL),
  ($t$dela$t$, $t$Vem vill du ska komma hem säkert?$t$, $t$Vem vill du ska komma hem säkert? Tänk på någon som kör mycket i vinter och dela det här med den personen.
Halkvakt säger till om halka och andra varningar längs vägen.
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halka #väglag #vinterväg #halkvakt$t$, $t$Vem vill du ska komma hem säkert? Tänk på någon som kör mycket i vinter och dela det här med den personen.
Halkvakt säger till om halka och andra varningar längs vägen. Gratis för iPhone och Android, länken finns i profilen.
#halka #väglag #vinterväg #halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/n2-fardig.jpg$t$, $t$Thirdman / Pexels$t$, NULL, NULL, NULL),
  ($t$dela$t$, $t$En gratis julklapp till någon du bryr dig om$t$, $t$Saknar du en julklapp till någon du bryr dig om? Tipsa om Halkvakt. Appen är gratis och säger till med rösten när det finns halka, frysrisk, olyckor, vilt eller fartkameror på vägen framför.
Skicka det här inlägget till den som ska köra i jul.
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#jul #halkvakt$t$, $t$Saknar du en julklapp till någon du bryr dig om? Tipsa om Halkvakt. Appen är gratis och säger till med rösten när det finns halka, frysrisk, olyckor, vilt eller fartkameror på vägen framför.
Skicka det här inlägget till den som ska köra i jul. Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#jul #halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/n3-fardig.jpg$t$, $t$Maxim Shklyaev / Pexels$t$, NULL, NULL, NULL),
  ($t$sakerhet$t$, $t$Nästan 3 000 skadas varje jul- och nyårshelg$t$, $t$Mellan den 20 december och 12 januari skadas nästan 3 000 personer i trafiken och i genomsnitt 10 omkommer. Många olyckor sker på isiga eller snöiga vägar, och en stor del av de skadade är fotgängare som har halkat.
Kolla läget i Halkvakt innan du åker och låt rösten säga till längs vägen.
Källa: https://www.transportstyrelsen.se/sv/om-oss/pressrum/nyhetsarkiv/2025/ta-det-lugnt-i-jul--och-nyarstrafiken/
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$Mellan den 20 december och 12 januari skadas nästan 3 000 personer i trafiken och i genomsnitt 10 omkommer. Många olyckor sker på isiga eller snöiga vägar, och en stor del av de skadade är fotgängare som har halkat.
Kolla läget i Halkvakt innan du åker och låt rösten säga till längs vägen.
Källa: Transportstyrelsen
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/s2-fardig.jpg$t$, NULL, NULL, $t$Transportstyrelsen$t$, $t$https://www.transportstyrelsen.se/sv/om-oss/pressrum/nyhetsarkiv/2025/ta-det-lugnt-i-jul--och-nyarstrafiken/$t$),
  ($t$sakerhet$t$, $t$På is behöver du minst tre gånger så lång sträcka$t$, $t$Du kör i 50 och bromsar. På torr asfalt stannar bilen på ungefär 12 meter. På is behöver nya vinterdäck mellan 39 och 74 meter, beroende på däck. Därtill kommer sträckan du hinner köra innan du reagerar.
Halkvakt säger till med rösten innan du är framme vid halkan, så att du hinner sänka farten.
Källor: https://www.dackavisen.se/vinterdacken-har-blivit-battre-de-senaste-fem-aren-visar-granskning-av-folksam/ https://vti.diva-portal.org/smash/get/diva2:799982/FULLTEXT02.pdf
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$Du kör i 50 och bromsar. På torr asfalt stannar bilen på ungefär 12 meter. På is behöver nya vinterdäck mellan 39 och 74 meter, beroende på däck. Därtill kommer sträckan du hinner köra innan du reagerar.
Halkvakt säger till med rösten innan du är framme vid halkan, så att du hinner sänka farten.
Källor: Folksam och VTI
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/s1-fardig.jpg$t$, NULL, NULL, $t$Folksam och VTI$t$, $t$https://www.dackavisen.se/vinterdacken-har-blivit-battre-de-senaste-fem-aren-visar-granskning-av-folksam/$t$),
  ($t$sakerhet$t$, $t$Reel: Du kör i 50 och bromsar. Var stannar bilen?$t$, $t$Du kör i 50 och bromsar. På torr asfalt stannar bilen på ungefär 12 meter. På is behöver nya vinterdäck mellan 39 och 74 meter.
Halkvakt säger till med rösten innan du är framme vid halkan, så att du hinner sänka farten.
Källor: https://www.dackavisen.se/vinterdacken-har-blivit-battre-de-senaste-fem-aren-visar-granskning-av-folksam/ https://vti.diva-portal.org/smash/get/diva2:799982/FULLTEXT02.pdf
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$Du kör i 50 och bromsar. På torr asfalt stannar bilen på ungefär 12 meter. På is behöver nya vinterdäck mellan 39 och 74 meter.
Halkvakt säger till med rösten innan du är framme vid halkan, så att du hinner sänka farten.
Källor: Folksam och VTI
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/r2-fardig.jpg$t$, NULL, $t$r2$t$, $t$Folksam och VTI$t$, $t$https://www.dackavisen.se/vinterdacken-har-blivit-battre-de-senaste-fem-aren-visar-granskning-av-folksam/$t$),
  ($t$sakerhet$t$, $t$Reel: Kan det bli halt fast det är plusgrader?$t$, $t$Kan det bli halt fast det är plusgrader? Ja. Fukt på vägbanan kan frysa till is fast det är plusgrader i luften.

Fyra sorters halka:
• Frosthalka: vanligast tidigt på morgonen efter en kall och klar natt, eller när det är dimma.
• Ishalka, även kallad blixthalka eller svarthalka: kommer snabbt, ofta efter regn när det klarnar upp. Vägen ser våt ut, inte hal.
• Fläckvis halka: pölar som har frusit under natten, eller rester av gammal is och packad snö.
• Packad snö: kan bli ett hårt lager av is.

Det här kan du göra själv:
• Sänk farten, det är viktigast av allt.
• Ha vinterdäck på både bilen och cykeln, men kör försiktigt ändå.
• Håll extra långt avstånd när det snöar eller regnar och är kallt.
• Se upp när temperaturen faller under resan.
• Fick du skrapa rutan? Provbromsa på ett säkert ställe.
• Glimmar det på buskar eller i vägkanten kan vägen också vara hal.

Halkvakt säger till med rösten innan du är framme vid halkan, så att du hinner sänka farten.

Källa: Trafikverket, https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$Kan det bli halt fast det är plusgrader? Ja. Fukt på vägbanan kan frysa till is fast det är plusgrader i luften.

Fyra sorters halka:
• Frosthalka: vanligast tidigt på morgonen efter en kall och klar natt, eller när det är dimma.
• Ishalka, även kallad blixthalka eller svarthalka: kommer snabbt, ofta efter regn när det klarnar upp. Vägen ser våt ut, inte hal.
• Fläckvis halka: pölar som har frusit under natten, eller rester av gammal is och packad snö.
• Packad snö: kan bli ett hårt lager av is.

Det här kan du göra själv:
• Sänk farten, det är viktigast av allt.
• Ha vinterdäck på både bilen och cykeln, men kör försiktigt ändå.
• Håll extra långt avstånd när det snöar eller regnar och är kallt.
• Se upp när temperaturen faller under resan.
• Fick du skrapa rutan? Provbromsa på ett säkert ställe.
• Glimmar det på buskar eller i vägkanten kan vägen också vara hal.

Halkvakt säger till med rösten innan du är framme vid halkan, så att du hinner sänka farten.

Källa: Trafikverket
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/i1-fardig.jpg$t$, $t$Marco Trinidad / Pexels$t$, $t$i1$t$, $t$Trafikverket$t$, $t$https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/$t$),
  ($t$sakerhet$t$, $t$Myt: Med fyrhjulsdrift är jag säkrare på is$t$, $t$Fyrhjulsdriften hjälper dig i väg när det är halt, men den hjälper dig inte att stanna.

Folksam har studerat cirka 35 000 polisrapporterade olyckor och jämfört samma bilar med och utan fyrhjulsdrift. Det här kom de fram till:
• På is och snö ökade personskadeolyckorna med 20–30 procent med fyrhjulsdrift.
• På torr och våt väg var olycksrisken densamma.
• Fyrhjulsdrivna bilar krockade i upp till 10 procent högre hastighet på vinterväglag.
• På blankis tar sig bilen fram upp till tre gånger bättre, men bromssträckan blir inte kortare.

Förklaringen är att fyrhjulsdriften döljer hur halt det är. Bilen får fäste när du gasar, så du märker halkan först när du ska bromsa eller svänga. Då är det farten och däcken som avgör, inte drivningen.

Halkvakt säger till med rösten innan du är framme vid halkan, så att du hinner sänka farten i tid.

Läs mer hos Folksam: https://www.folksam.se/forsakringar/bilforsakring/trafikforskning/bilsakerhet
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$Fyrhjulsdriften hjälper dig i väg när det är halt, men den hjälper dig inte att stanna.

Folksam har studerat cirka 35 000 polisrapporterade olyckor och jämfört samma bilar med och utan fyrhjulsdrift. Det här kom de fram till:
• På is och snö ökade personskadeolyckorna med 20–30 procent med fyrhjulsdrift.
• På torr och våt väg var olycksrisken densamma.
• Fyrhjulsdrivna bilar krockade i upp till 10 procent högre hastighet på vinterväglag.
• På blankis tar sig bilen fram upp till tre gånger bättre, men bromssträckan blir inte kortare.

Förklaringen är att fyrhjulsdriften döljer hur halt det är. Bilen får fäste när du gasar, så du märker halkan först när du ska bromsa eller svänga. Då är det farten och däcken som avgör, inte drivningen.

Halkvakt säger till med rösten innan du är framme vid halkan, så att du hinner sänka farten i tid.

Källa: Folksam
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/m1-fardig.jpg$t$, $t$Chalta Phirta / Pexels$t$, NULL, $t$Folksam$t$, $t$https://www.folksam.se/forsakringar/bilforsakring/trafikforskning/bilsakerhet$t$),
  ($t$sakerhet$t$, $t$Reel, myt: Med fyrhjulsdrift är jag säkrare på is$t$, $t$Fyrhjulsdriften hjälper dig i väg när det är halt. Den gör däremot inte bromssträckan kortare. Folksam har jämfört samma bilar med och utan fyrhjulsdrift, och på is och snö ökade personskadeolyckorna med 20–30 procent. En förklaring är att det är svårare att känna att vägen är hal.
Halkvakt säger till med rösten innan du är framme vid halkan.
Känner du någon som kör mycket? Tipsa den personen om att ladda ner Halkvakt, för en säkrare körning.
Källa: https://www.folksam.se/forsakringar/bilforsakring/trafikforskning/bilsakerhet
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$Fyrhjulsdriften hjälper dig i väg när det är halt. Den gör däremot inte bromssträckan kortare. Folksam har jämfört samma bilar med och utan fyrhjulsdrift, och på is och snö ökade personskadeolyckorna med 20–30 procent. En förklaring är att det är svårare att känna att vägen är hal.
Halkvakt säger till med rösten innan du är framme vid halkan.
Känner du någon som kör mycket? Tipsa den personen om att ladda ner Halkvakt, för en säkrare körning.
Källa: Folksam
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/m1r-fardig.jpg$t$, $t$Chalta Phirta / Pexels$t$, $t$m1r$t$, $t$Folksam$t$, $t$https://www.folksam.se/forsakringar/bilforsakring/trafikforskning/bilsakerhet$t$),
  ($t$sakerhet$t$, $t$Myt: Det är plusgrader, då är det inte halt$t$, $t$Termometern i bilen mäter luften, inte vägen. Fukt på vägbanan kan frysa till is fast det är plusgrader i luften, och då kan vägen se våt ut i stället för hal.
Halkvakt bygger på vägväderstationernas mätningar och Trafikverkets rapporter om väglaget, och säger till med rösten innan du är där.
Källa: https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$Termometern i bilen mäter luften, inte vägen. Fukt på vägbanan kan frysa till is fast det är plusgrader i luften, och då kan vägen se våt ut i stället för hal.
Halkvakt bygger på vägväderstationernas mätningar och Trafikverkets rapporter om väglaget, och säger till med rösten innan du är där.
Källa: Trafikverket
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/m2-fardig.jpg$t$, $t$Marco Trinidad / Pexels$t$, NULL, $t$Trafikverket$t$, $t$https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/$t$),
  ($t$sakerhet$t$, $t$Reel, myt: Det är plusgrader, då är det inte halt$t$, $t$Termometern i bilen mäter luften, inte vägen. Fukt på vägbanan kan frysa till is fast det är plusgrader i luften, och då kan vägen se våt ut i stället för hal.
Halkvakt bygger på vägväderstationernas mätningar och Trafikverkets rapporter om väglaget, och säger till med rösten innan du är där.
Känner du någon som kör mycket? Tipsa den personen om att ladda ner Halkvakt, för en säkrare körning.
Källa: https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$Termometern i bilen mäter luften, inte vägen. Fukt på vägbanan kan frysa till is fast det är plusgrader i luften, och då kan vägen se våt ut i stället för hal.
Halkvakt bygger på vägväderstationernas mätningar och Trafikverkets rapporter om väglaget, och säger till med rösten innan du är där.
Känner du någon som kör mycket? Tipsa den personen om att ladda ner Halkvakt, för en säkrare körning.
Källa: Trafikverket
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/m2r-fardig.jpg$t$, $t$Marco Trinidad / Pexels$t$, $t$m2r$t$, $t$Trafikverket$t$, $t$https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/$t$),
  ($t$sakerhet$t$, $t$Myt: Vägen är saltad, så det är lugnt$t$, $t$Saltet sänker vattnets fryspunkt, men bara till en viss gräns. Vid 6–10 minusgrader verkar det inte längre. Vägar med färre än 1 500 fordon per dygn saltas inte alls, enligt Trafikverket.
Halkvakt säger till med rösten om halka som är rapporterad på vägen framför dig.
Källor: https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/ https://www.svevia.se/i-fokus/branschspaning/artiklar/2024-12-05-salt-pa-fler-vagar-i-norr-nar-klimatet-forandras
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$Saltet sänker vattnets fryspunkt, men bara till en viss gräns. Vid 6–10 minusgrader verkar det inte längre. Vägar med färre än 1 500 fordon per dygn saltas inte alls, enligt Trafikverket.
Halkvakt säger till med rösten om halka som är rapporterad på vägen framför dig.
Källor: Trafikverket
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/m3-fardig.jpg$t$, $t$Nikola Johnny Mirkovic / Unsplash$t$, NULL, $t$Trafikverket$t$, $t$https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/$t$),
  ($t$sakerhet$t$, $t$Reel, myt: Vägen är saltad, så det är lugnt$t$, $t$Saltet sänker vattnets fryspunkt, men bara till en viss gräns. Vid 6–10 minusgrader verkar det inte längre. Vägar med färre än 1 500 fordon per dygn saltas inte alls, enligt Trafikverket.
Halkvakt säger till med rösten om halka som är rapporterad på vägen framför dig.
Känner du någon som kör mycket? Tipsa den personen om att ladda ner Halkvakt, för en säkrare körning.
Källor: https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/ https://www.svevia.se/i-fokus/branschspaning/artiklar/2024-12-05-salt-pa-fler-vagar-i-norr-nar-klimatet-forandras
Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app
#halkvakt$t$, $t$Saltet sänker vattnets fryspunkt, men bara till en viss gräns. Vid 6–10 minusgrader verkar det inte längre. Vägar med färre än 1 500 fordon per dygn saltas inte alls, enligt Trafikverket.
Halkvakt säger till med rösten om halka som är rapporterad på vägen framför dig.
Känner du någon som kör mycket? Tipsa den personen om att ladda ner Halkvakt, för en säkrare körning.
Källor: Trafikverket
Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.
#halkvakt$t$, $t$https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/m3r-fardig.jpg$t$, $t$Nikola Johnny Mirkovic / Unsplash$t$, $t$m3r$t$, $t$Trafikverket$t$, $t$https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/$t$)
) AS v (kategori, rubrik, text, text_ig, bakgrund, bakgrund_av, film, kalla, kalla_url)
WHERE NOT EXISTS (SELECT 1 FROM social_tips t WHERE t.bakgrund = v.bakgrund);
