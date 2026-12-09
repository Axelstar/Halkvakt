-- 173: tipsens texter knyts till Halkvakt, bilden går att slå av, rubriken får vara tom, och ett tips om de stora resdagarna
-- (Malin 9/12, DECISIONS #1086). Idempotent.
-- 1. visa_bild: av ritar den mörka bilden men behåller fotot. Rubriken får vara tom (bildens text och talet bär då bilden).
ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS visa_bild boolean NOT NULL DEFAULT true;
ALTER TABLE social_tips ALTER COLUMN rubrik SET DEFAULT '';
ALTER TABLE social_tips DROP CONSTRAINT IF EXISTS social_tips_rubrik_check;
ALTER TABLE social_tips ADD CONSTRAINT social_tips_rubrik_check CHECK (length(rubrik) <= 60);

-- 2. De stora resdagarna (texten skrivs i steg 4), ur Transportstyrelsens jul- och nyårsstatistik (publicerad 9/12 2025) och Trafikverkets råd.
INSERT INTO social_tips (kategori, rubrik, underrad, text, text_ig, foreslagen_av, stat, stat_text, kalla, kalla_url)
SELECT 'sakerhet', 'De stora resdagarna i jul', 'Planera i god tid, välj mötesfria vägar och anpassa farten efter väglaget.', '-', '-',
  'Claude (Malin 9/12)', '21–22 dec', 'och 27 dec och 4–5 jan: stora resdagar med många olyckor', 'Transportstyrelsen', 'https://www.transportstyrelsen.se/sv/om-oss/pressrum/nyhetsarkiv/2025/ta-det-lugnt-i-jul--och-nyarstrafiken/'
WHERE NOT EXISTS (SELECT 1 FROM social_tips WHERE rubrik = 'De stora resdagarna i jul');

-- 3. Talet om jul och nyår, med Transportstyrelsens senaste medeltal (2020–2025) i stället för 2015–2024.
UPDATE social_tips SET stat = '10', stat_text = 'omkommer i snitt i trafiken mellan 20 december och 12 januari', kalla = 'Transportstyrelsen',
  kalla_url = 'https://www.transportstyrelsen.se/sv/om-oss/pressrum/nyhetsarkiv/2025/ta-det-lugnt-i-jul--och-nyarstrafiken/'
WHERE rubrik = 'Håll längre avstånd' AND status = 'forslag' AND (andrad IS NULL OR andrad_av = 'sql/173');

-- 4. Texterna: ämnet, hur Halkvakt hjälper (rösten och notisen, så att föraren kan fokusera på körningen) och att varningarna
--    bygger på Trafikverket och vägväderstationerna. Bara förslag som ingen har ändrat för hand: ett tips som någon ändrat eller
--    godkänt behåller sin text (vid driftsättningen 9/12 18.40: #8, ändrat av Malin, och #20, godkänt och på tur 19.07).
UPDATE social_tips s SET text = v.t, text_ig = v.ti, andrad = now(), andrad_av = 'sql/173'
FROM (VALUES
  ($t$Nu finns Halkvakt för Android$t$, $t$Halkvakt finns för både iPhone och Android, med samma röst och samma varningar.

Appen startar när du kör och säger till med rösten, och med en notis på skärmen, när det finns halka, frysrisk, en olycka, vilt eller en fartkamera på vägen framför dig. Du kan hålla fokus på körningen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt finns för både iPhone och Android, med samma röst och samma varningar.

Appen startar när du kör och säger till med rösten, och med en notis på skärmen, när det finns halka, frysrisk, en olycka, vilt eller en fartkamera på vägen framför dig. Du kan hålla fokus på körningen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Spara vägarna du kör ofta$t$, $t$Kör du samma väg varje dag? Slå på Erbjud att spara resor i Halkvakt, så frågar appen efter resan om du vill spara den. Resorna sparas bara i din telefon.

Sedan ser du läget längs vägen, åt båda hållen, innan du sätter dig i bilen: halka, olyckor, vilt och köer. Och under resan säger rösten till, med en notis på skärmen, om något har ändrats. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Kör du samma väg varje dag? Slå på Erbjud att spara resor i Halkvakt, så frågar appen efter resan om du vill spara den. Resorna sparas bara i din telefon.

Sedan ser du läget längs vägen, åt båda hållen, innan du sätter dig i bilen: halka, olyckor, vilt och köer. Och under resan säger rösten till, med en notis på skärmen, om något har ändrats. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Tipsa en vän direkt i appen$t$, $t$Längst ned under Inställningar i Halkvakt finns Tipsa en vän. Den öppnar telefonens vanliga delning med en kort text och en länk. Du skickar bara länken, inget om dig.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Längst ned under Inställningar i Halkvakt finns Tipsa en vän. Den öppnar telefonens vanliga delning med en kort text och en länk. Du skickar bara länken, inget om dig.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Säg vad du tycker$t$, $t$Saknar du något i Halkvakt, eller sa rösten något konstigt? Tryck på Tyck till under Inställningar, så öppnas ett mejl till oss. Vi läser allt som kommer in.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Saknar du något i Halkvakt, eller sa rösten något konstigt? Tryck på Tyck till under Inställningar, så öppnas ett mejl till oss. Vi läser allt som kommer in.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Bron fryser först$t$, $t$En bro kyls från både ovan och under och fryser ofta före vägen runt omkring. Vägen kan kännas torr ända fram till bron, och sedan är den hal. Släpp på gasen före bron när det är runt noll.

Halkvakt känner till broarna på riks- och europavägarna och säger till med rösten, och med en notis, när närmaste vägväderstation visar nära noll och vått: frysrisk framöver, bro om sjuhundra meter. Så kan du hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$En bro kyls från både ovan och under och fryser ofta före vägen runt omkring. Vägen kan kännas torr ända fram till bron, och sedan är den hal. Släpp på gasen före bron när det är runt noll.

Halkvakt känner till broarna på riks- och europavägarna och säger till med rösten, och med en notis, när närmaste vägväderstation visar nära noll och vått: frysrisk framöver, bro om sjuhundra meter. Så kan du hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Runt noll är farligast$t$, $t$Det halaste väglaget kommer ofta när vägbanan ligger strax under eller kring noll grader. Då kan isen ha ett tunt lager vatten ovanpå. Kör efter väglaget, inte efter vanan.

Vägväderstationerna mäter vägbanans temperatur, och när den ligger kring noll och det är vått säger Halkvakt till om frysrisk innan du är där, med rösten och en notis. Så kan du hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Det halaste väglaget kommer ofta när vägbanan ligger strax under eller kring noll grader. Då kan isen ha ett tunt lager vatten ovanpå. Kör efter väglaget, inte efter vanan.

Vägväderstationerna mäter vägbanans temperatur, och när den ligger kring noll och det är vått säger Halkvakt till om frysrisk innan du är där, med rösten och en notis. Så kan du hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Klar natt, hal morgon$t$, $t$Efter en klar och kall natt kan vägen vara hal, även om det inte har regnat eller snöat. Frosten syns dåligt och ligger kvar längst i skuggan. Räkna med mer tid på morgonen.

Halkvakt säger till när Trafikverket rapporterar halka på vägen framför dig eller när en vägväderstation visar frysrisk, med rösten och en notis, så att du inte behöver gissa. Så kan du hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Efter en klar och kall natt kan vägen vara hal, även om det inte har regnat eller snöat. Frosten syns dåligt och ligger kvar längst i skuggan. Räkna med mer tid på morgonen.

Halkvakt säger till när Trafikverket rapporterar halka på vägen framför dig eller när en vägväderstation visar frysrisk, med rösten och en notis, så att du inte behöver gissa. Så kan du hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Håll längre avstånd$t$, $t$På is och packad snö blir bromssträckan flera gånger längre än på torr asfalt. Öka avståndet till bilen framför, mer än du tror att du behöver.

Mellan 20 december och 12 januari omkommer i snitt 10 personer i trafiken och nästan 3 000 skadas (medeltal 2020–2025). Källa: Transportstyrelsen.

Halkvakt säger till med rösten och en notis innan du kommer fram till en hal sträcka, så att du hinner öka avståndet i tid och kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$På is och packad snö blir bromssträckan flera gånger längre än på torr asfalt. Öka avståndet till bilen framför, mer än du tror att du behöver.

Mellan 20 december och 12 januari omkommer i snitt 10 personer i trafiken och nästan 3 000 skadas (medeltal 2020–2025). Källa: Transportstyrelsen.

Halkvakt säger till med rösten och en notis innan du kommer fram till en hal sträcka, så att du hinner öka avståndet i tid och kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Vinterdäck från 1 december$t$, $t$Från 1 december till 31 mars ska bilen ha vinterdäck när det är vinterväglag. Kolla mönsterdjupet: vinterdäck ska ha minst 3 millimeter. Bättre däck ger kortare bromssträcka, oavsett vad lagen kräver.

Åretruntdäck bromsar i snitt drygt 30 procent längre på is än nordiska vinterdäck. Källa: VTI.

Även med bra däck behöver du veta var det är halt. Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Från 1 december till 31 mars ska bilen ha vinterdäck när det är vinterväglag. Kolla mönsterdjupet: vinterdäck ska ha minst 3 millimeter. Bättre däck ger kortare bromssträcka, oavsett vad lagen kräver.

Åretruntdäck bromsar i snitt drygt 30 procent längre på is än nordiska vinterdäck. Källa: VTI.

Även med bra däck behöver du veta var det är halt. Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Skrapa hela rutan$t$, $t$Ta några minuter extra och skrapa alla rutor, backspeglarna och lamporna. I mörker och lågt vintersolsken behöver du se hela vägen, också åt sidorna.

Och låt Halkvakt hålla koll på det du inte ser. Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Ta några minuter extra och skrapa alla rutor, backspeglarna och lamporna. I mörker och lågt vintersolsken behöver du se hela vägen, också åt sidorna.

Och låt Halkvakt hålla koll på det du inte ser. Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Mörkt, halt och vilt$t$, $t$Vintern har långa mörka timmar i gryning och skymning, när vilt rör sig mest. På hal väg har du dessutom kortare marginal. Sänk farten där det står viltvarning, och håll utkik längs dikeskanten.

Under 2025 rapporterades 72 320 viltolyckor på svenska vägar, nästan 200 om dygnet. Källa: Nationella viltolycksrådet.

Halkvakt säger till med rösten, och med en notis, när Trafikverket rapporterar djur på vägen framför dig. Så kan du hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Vintern har långa mörka timmar i gryning och skymning, när vilt rör sig mest. På hal väg har du dessutom kortare marginal. Sänk farten där det står viltvarning, och håll utkik längs dikeskanten.

Under 2025 rapporterades 72 320 viltolyckor på svenska vägar, nästan 200 om dygnet. Källa: Nationella viltolycksrådet.

Halkvakt säger till med rösten, och med en notis, när Trafikverket rapporterar djur på vägen framför dig. Så kan du hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Rösten säger till innan du är där$t$, $t$Halkvakt säger till med rösten, i telefonen eller bilens högtalare, och med en notis på skärmen när något finns på vägen framför dig: halka, frysrisk, olyckor, vilt och fartkameror.

Du behöver inte titta på telefonen, och du kan hålla fokus på körningen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt säger till med rösten, i telefonen eller bilens högtalare, och med en notis på skärmen när något finns på vägen framför dig: halka, frysrisk, olyckor, vilt och fartkameror.

Du behöver inte titta på telefonen, och du kan hålla fokus på körningen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Tyst när det är lugnt$t$, $t$Halkvakt är byggd för att vara tyst. Ingen varning om fria vägar, och inte samma varning om och om igen.

När rösten och notisen väl säger något är det värt att lyssna: halka, frysrisk, en olycka, vilt eller en fartkamera på vägen framför dig. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt är byggd för att vara tyst. Ingen varning om fria vägar, och inte samma varning om och om igen.

När rösten och notisen väl säger något är det värt att lyssna: halka, frysrisk, en olycka, vilt eller en fartkamera på vägen framför dig. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Inget konto, ingen inloggning$t$, $t$Halkvakt har inget konto och ingen inloggning. Du laddar ner appen, och den kan starta av sig själv när du kör. Din position skickas aldrig till Halkvakt av sig själv.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt har inget konto och ingen inloggning. Du laddar ner appen, och den kan starta av sig själv när du kör. Din position skickas aldrig till Halkvakt av sig själv.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Se läget i ditt län$t$, $t$På halkvakt.se/lan ser du läget i varje län: hur många vägavsnitt som har halka, hur många stationer som visar minusgrader och var det är kallast. Sidan uppdateras var 30:e minut, med siffror från Trafikverket.

I bilen säger appen till om det som gäller just din väg. Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$På halkvakt.se/lan ser du läget i varje län: hur många vägavsnitt som har halka, hur många stationer som visar minusgrader och var det är kallast. Sidan uppdateras var 30:e minut, med siffror från Trafikverket.

I bilen säger appen till om det som gäller just din väg. Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Färskt väglag under hela resan$t$, $t$Halkvakt hämtar Trafikverkets senaste väglag var 30:e minut, också medan du kör. Varningen gäller läget nu, inte läget när du startade.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt hämtar Trafikverkets senaste väglag var 30:e minut, också medan du kör. Varningen gäller läget nu, inte läget när du startade.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Någon du känner som kör tidigt?$t$, $t$Känner du någon som kör till jobbet tidigt på morgonen, när halkan ofta är som värst? Tipsa om Halkvakt.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Känner du någon som kör till jobbet tidigt på morgonen, när halkan ofta är som värst? Tipsa om Halkvakt.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Långt att köra i jul?$t$, $t$Ska familjen köra långt i jul? Tipsa dem om Halkvakt innan de åker.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Ska familjen köra långt i jul? Tipsa dem om Halkvakt innan de åker.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Nytt körkort i familjen?$t$, $t$Har någon i familjen nyss tagit körkort? Den första vintern bakom ratten är en ny sorts körning.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Har någon i familjen nyss tagit körkort? Den första vintern bakom ratten är en ny sorts körning.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Dela med dem du vill ska komma hem$t$, $t$Dela det här inlägget med någon som kör mycket i vinter. Halkvakt är gratis.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Dela det här inlägget med någon som kör mycket i vinter. Halkvakt är gratis.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Kolla Halkvakt innan du åker$t$, $t$Innan du ger dig iväg: sök upp målet under Planera resa i Halkvakt. Du ser hela vägen på kartan, och längs den om det är risk för halka och allt annat som är rapporterat, som olyckor, köer, vilt och vägarbeten. Är något på väg att hända kan du åka tidigare, senare eller välja en annan väg.

När du sedan kör säger rösten till, med en notis på skärmen, om något nytt dyker upp. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Innan du ger dig iväg: sök upp målet under Planera resa i Halkvakt. Du ser hela vägen på kartan, och längs den om det är risk för halka och allt annat som är rapporterat, som olyckor, köer, vilt och vägarbeten. Är något på väg att hända kan du åka tidigare, senare eller välja en annan väg.

När du sedan kör säger rösten till, med en notis på skärmen, om något nytt dyker upp. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Du väljer vad Halkvakt varnar för$t$, $t$Halkvakt varnar för fem saker: halt väglag, frysrisk, olyckor och hinder, vilt och fartkameror. Under Inställningar → Varna för slår du av och på var och en. Under Förvarning väljer du hur tidigt rösten säger till: 400 meter, 800 meter eller 1,2 kilometer före. Allt är på från början.

Varningen kommer med rösten och en notis på skärmen, så att du kan hålla fokus på körningen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt varnar för fem saker: halt väglag, frysrisk, olyckor och hinder, vilt och fartkameror. Under Inställningar → Varna för slår du av och på var och en. Under Förvarning väljer du hur tidigt rösten säger till: 400 meter, 800 meter eller 1,2 kilometer före. Allt är på från början.

Varningen kommer med rösten och en notis på skärmen, så att du kan hålla fokus på körningen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Nu varnar Halkvakt innan du kör$t$, $t$Hittills har Halkvakt varnat när appen är igång och du kör. Nu kan Halkvakt också skicka en notis när det är risk för halka i din kommun, innan du sätter dig i bilen.

Då hinner du förbereda dig, ge dig av i tid och säga till familj och vänner innan de kör. Se till att de också har Halkvakt, så får de varningen själva. Slå på Varningar inom kommunen i appen.

Under körningen säger rösten till som förut. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Hittills har Halkvakt varnat när appen är igång och du kör. Nu kan Halkvakt också skicka en notis när det är risk för halka i din kommun, innan du sätter dig i bilen.

Då hinner du förbereda dig, ge dig av i tid och säga till familj och vänner innan de kör. Se till att de också har Halkvakt, så får de varningen själva. Slå på Varningar inom kommunen i appen.

Under körningen säger rösten till som förut. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$Fokusera på vägen, Halkvakt håller koll$t$, $t$Med Halkvakt behöver du inte titta på telefonen när du kör. Appen kan starta av sig själv när du sätter dig i bilen, och när det finns halka, frysrisk, en olycka, vilt eller en fartkamera på vägen framför dig säger rösten till, i telefonen eller bilens högtalare. En notis visar samma varning på skärmen.

Du kör, Halkvakt håller koll. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Med Halkvakt behöver du inte titta på telefonen när du kör. Appen kan starta av sig själv när du sätter dig i bilen, och när det finns halka, frysrisk, en olycka, vilt eller en fartkamera på vägen framför dig säger rösten till, i telefonen eller bilens högtalare. En notis visar samma varning på skärmen.

Du kör, Halkvakt håller koll. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$De stora resdagarna i jul$t$, $t$De stora resdagarna kring jul och nyår är också dagarna med många olyckor: 21–22 december, 27 december och 4–5 januari. Planera resan i god tid, välj mötesfria vägar när du kan och anpassa hastighet och avstånd efter vinterväglaget. Ska du gå: broddar och reflex.

Källa: Transportstyrelsen och Trafikverket.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$De stora resdagarna kring jul och nyår är också dagarna med många olyckor: 21–22 december, 27 december och 4–5 januari. Planera resan i god tid, välj mötesfria vägar när du kan och anpassa hastighet och avstånd efter vinterväglaget. Ska du gå: broddar och reflex.

Källa: Transportstyrelsen och Trafikverket.

Halkvakt varnar för halka, frysrisk, olyckor, vilt och fartkameror på vägen framför dig, med rösten och en notis på skärmen, så att du kan hålla blicken på vägen. Varningarna bygger på Trafikverkets rapporter om väglag och olyckor och på vägväderstationernas mätningar.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$)
) AS v (r, t, ti)
WHERE s.rubrik = v.r AND s.status = 'forslag' AND s.andrad IS NULL AND s.text IS DISTINCT FROM v.t;

-- 5. Ett foto till varje tips som saknar ett, ur samma sju vinterfoton som #1084 (Unsplash), i tur och ordning.
UPDATE social_tips s SET bakgrund = f.url, bakgrund_av = f.av
FROM (VALUES
  (0, 'https://images.unsplash.com/photo-1544278410-77df0fd482fb?w=1080&h=1350&fit=crop&q=80', 'Igor Oliyarnik / Unsplash'),
  (1, 'https://images.unsplash.com/photo-1518203441944-e9578e4b1635?w=1080&h=1350&fit=crop&q=80', 'Kristaps Grundsteins / Unsplash'),
  (2, 'https://images.unsplash.com/photo-1773398348532-0a1de5110a00?w=1080&h=1350&fit=crop&q=80', 'Krists Luhaers / Unsplash'),
  (3, 'https://images.unsplash.com/photo-1517690623533-ca77a9a4b402?w=1080&h=1350&fit=crop&q=80', 'Federico Beccari / Unsplash'),
  (4, 'https://images.unsplash.com/photo-1608913289308-cf0ac2eaefe8?w=1080&h=1350&fit=crop&q=80', 'Marcel Strauß / Unsplash'),
  (5, 'https://images.unsplash.com/photo-1614587396292-8e7aefcee7f6?w=1080&h=1350&fit=crop&q=80', 'Nikola Johnny Mirkovic / Unsplash'),
  (6, 'https://images.unsplash.com/photo-1773398348702-500c3d26a6c1?w=1080&h=1350&fit=crop&q=80', 'Krists Luhaers / Unsplash')
) AS f (nr, url, av)
WHERE s.bakgrund IS NULL AND s.status = 'forslag' AND f.nr = s.id % 7;   -- ett godkänt tips ser ut som när det godkändes
