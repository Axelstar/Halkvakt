-- 168: egna inlägg i sociala medier och bildernas ord (DECISIONS #1082). Idempotent.
-- 1. social_tips: tips och nyheter om appen (nyhet, sakerhet, appen, dela). Claude föreslår (admin-mcp, verktyget foresla_inlagg,
--    eller startbanken nedan), en människa ändrar och godkänner på admin.halkvakt.se (Sociala medier → Tips). Bara status godkand
--    postas, av posta.mjs tips i halkvakt-larm.yml, ett i taget i den ordning de godkändes. En ändrad text måste godkännas igen.
--    status: forslag → godkand → postad, eller forslag/godkand → slangd (och tillbaka till forslag).
-- 2. social_installning: inställningarna för Halkvakt live som ändras i admin. Nyckeln tips bär {takt, kl} (takt dag, varannan eller
--    av); nycklarna bildtext:<nyckel> bär ett ord i bilderna som ersätter standardordet i marknadsforing/bildmall.mjs BILDTEXTER.
--    Utan rad gäller standardordet, så en bild som ritas utan databasen är densamma som före förslaget.
CREATE TABLE IF NOT EXISTS social_tips (
  id bigserial PRIMARY KEY,
  kategori text NOT NULL CHECK (kategori IN ('nyhet', 'sakerhet', 'appen', 'dela')),
  rubrik text NOT NULL CHECK (length(rubrik) BETWEEN 1 AND 60),
  underrad text NOT NULL DEFAULT '' CHECK (length(underrad) <= 160),
  text text NOT NULL CHECK (length(text) BETWEEN 1 AND 2200),
  text_ig text NOT NULL CHECK (length(text_ig) BETWEEN 1 AND 2200),
  status text NOT NULL DEFAULT 'forslag' CHECK (status IN ('forslag', 'godkand', 'postad', 'slangd')),
  foreslagen_av text NOT NULL DEFAULT '',
  skapad timestamptz NOT NULL DEFAULT now(),
  andrad timestamptz,
  andrad_av text,
  godkand timestamptz,
  godkand_av text,
  postad timestamptz,
  namn text,
  CHECK (status NOT IN ('godkand', 'postad') OR godkand IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS social_tips_status_idx ON social_tips (status, godkand);

CREATE TABLE IF NOT EXISTS social_installning (
  nyckel text PRIMARY KEY CHECK (nyckel = 'tips' OR nyckel LIKE 'bildtext:%'),
  varde jsonb NOT NULL,
  andrad timestamptz NOT NULL DEFAULT now(),
  andrad_av text NOT NULL DEFAULT ''
);

ALTER TABLE social_tips ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_installning ENABLE ROW LEVEL SECURITY;

-- Låst dubbelt: RLS utan policy och REVOKE. Bara service_role (admin och admin-mcp) och flödets egen anslutning når tabellerna.
REVOKE ALL ON TABLE social_tips, social_installning FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE social_tips, social_installning FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE social_tips, social_installning FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE social_tips TO service_role;
    GRANT ALL ON TABLE social_installning TO service_role;
    GRANT USAGE, SELECT, UPDATE ON SEQUENCE social_tips_id_seq TO service_role;
  END IF;
END $$;

-- Tipsen står av tills någon väljer takt och klockslag i admin: driftsättningen postar ingenting av sig själv.
INSERT INTO social_installning (nyckel, varde, andrad_av) VALUES ('tips', '{"takt": "av", "kl": "18:00"}', 'sql/168')
ON CONFLICT (nyckel) DO NOTHING;

-- Startbanken: 20 förslag, skrivna av Claude 9/12 ur produktboken. Alla väntar på att någon läser, ändrar och godkänner dem.
-- Nyheterna gäller det som finns i App Store och Google Play i dag; en nyhet om en version som inte är ute godkänns inte.
INSERT INTO social_tips (kategori, rubrik, underrad, text, text_ig, foreslagen_av)
SELECT k, r, u, t, ti, 'startbanken' FROM (VALUES
  ($t$nyhet$t$, $t$Nu finns Halkvakt för Android$t$, $t$Samma röst, samma varningar, nu också på Android.$t$, $t$Halkvakt finns nu för Android, inte bara iPhone.

Appen säger till med rösten när det finns halka, en olycka, frysrisk, vilt eller en fartkamera på vägen framför dig. Du startar den när du sätter dig i bilen och lägger undan telefonen.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt finns nu för Android, inte bara iPhone.

Appen säger till med rösten när det finns halka, en olycka, frysrisk, vilt eller en fartkamera på vägen framför dig. Du startar den när du sätter dig i bilen och lägger undan telefonen.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$nyhet$t$, $t$Spara vägarna du kör ofta$t$, $t$Se läget längs jobbvägen innan du åker.$t$, $t$Kör du samma väg varje dag? Slå på Erbjud att spara resor i Halkvakt, så frågar appen efter resan om du vill spara den.

Sedan ser du läget längs vägen, åt båda hållen, innan du sätter dig i bilen. Resorna sparas bara i din telefon.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Kör du samma väg varje dag? Slå på Erbjud att spara resor i Halkvakt, så frågar appen efter resan om du vill spara den.

Sedan ser du läget längs vägen, åt båda hållen, innan du sätter dig i bilen. Resorna sparas bara i din telefon.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$nyhet$t$, $t$Tipsa en vän direkt i appen$t$, $t$Under Inställningar. Du skickar bara en länk, inget om dig.$t$, $t$Längst ned under Inställningar i Halkvakt finns Tipsa en vän. Den öppnar telefonens vanliga delning med en kort text och en länk.

Du skickar bara länken, inget om dig.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Längst ned under Inställningar i Halkvakt finns Tipsa en vän. Den öppnar telefonens vanliga delning med en kort text och en länk.

Du skickar bara länken, inget om dig.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$nyhet$t$, $t$Säg vad du tycker$t$, $t$Tyck till under Inställningar går direkt till oss.$t$, $t$Saknar du något i Halkvakt, eller sa rösten något konstigt? Tryck på Tyck till under Inställningar, så öppnas ett mejl till oss.

Vi läser allt som kommer in.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Saknar du något i Halkvakt, eller sa rösten något konstigt? Tryck på Tyck till under Inställningar, så öppnas ett mejl till oss.

Vi läser allt som kommer in.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$sakerhet$t$, $t$Bron fryser först$t$, $t$Vägbanan på en bro kan vara hal fast vägen före är torr.$t$, $t$En bro kyls från både ovan och under och fryser ofta före vägen runt omkring. Vägen kan kännas torr ända fram till bron, och sedan är den hal.

Släpp på gasen före bron när det är runt noll.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halka #väglag #halkvakt$t$, $t$En bro kyls från både ovan och under och fryser ofta före vägen runt omkring. Vägen kan kännas torr ända fram till bron, och sedan är den hal.

Släpp på gasen före bron när det är runt noll.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halka #väglag #halkvakt$t$),
  ($t$sakerhet$t$, $t$Runt noll är farligast$t$, $t$Is som smälter i ytan är halare än kall is.$t$, $t$Det halaste väglaget kommer ofta när vägbanan ligger strax under eller kring noll grader. Då kan isen ha ett tunt lager vatten ovanpå.

Kör efter väglaget, inte efter vanan.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halka #väglag #halkvakt$t$, $t$Det halaste väglaget kommer ofta när vägbanan ligger strax under eller kring noll grader. Då kan isen ha ett tunt lager vatten ovanpå.

Kör efter väglaget, inte efter vanan.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halka #väglag #halkvakt$t$),
  ($t$sakerhet$t$, $t$Klar natt, hal morgon$t$, $t$Rimfrost bildas när vägbanan kyls under en stjärnklar natt.$t$, $t$Efter en klar och kall natt kan vägen ha rimfrost, även om det inte har regnat eller snöat. Den syns dåligt och ligger kvar längst i skuggan.

Räkna med mer tid på morgonen.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halka #väglag #halkvakt$t$, $t$Efter en klar och kall natt kan vägen ha rimfrost, även om det inte har regnat eller snöat. Den syns dåligt och ligger kvar längst i skuggan.

Räkna med mer tid på morgonen.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halka #väglag #halkvakt$t$),
  ($t$sakerhet$t$, $t$Håll längre avstånd$t$, $t$Bromssträckan blir flera gånger längre på is.$t$, $t$På is och packad snö blir bromssträckan flera gånger längre än på torr asfalt. Öka avståndet till bilen framför, mer än du tror att du behöver.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halka #väglag #halkvakt$t$, $t$På is och packad snö blir bromssträckan flera gånger längre än på torr asfalt. Öka avståndet till bilen framför, mer än du tror att du behöver.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halka #väglag #halkvakt$t$),
  ($t$sakerhet$t$, $t$Vinterdäck från 1 december$t$, $t$Vid vinterväglag gäller vinterdäck 1 december–31 mars.$t$, $t$Från 1 december till 31 mars ska bilen ha vinterdäck när det är vinterväglag. Kolla mönsterdjupet: vinterdäck ska ha minst 3 millimeter.

Bättre däck ger kortare bromssträcka, oavsett vad lagen kräver.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#vinterdäck #väglag #halkvakt$t$, $t$Från 1 december till 31 mars ska bilen ha vinterdäck när det är vinterväglag. Kolla mönsterdjupet: vinterdäck ska ha minst 3 millimeter.

Bättre däck ger kortare bromssträcka, oavsett vad lagen kräver.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#vinterdäck #väglag #halkvakt$t$),
  ($t$sakerhet$t$, $t$Skrapa hela rutan$t$, $t$En titthål-ruta är inte nog i mörker och motljus.$t$, $t$Ta några minuter extra och skrapa alla rutor, backspeglarna och lamporna. I mörker och lågt vintersolsken behöver du se hela vägen, också åt sidorna.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#vinter #väglag #halkvakt$t$, $t$Ta några minuter extra och skrapa alla rutor, backspeglarna och lamporna. I mörker och lågt vintersolsken behöver du se hela vägen, också åt sidorna.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#vinter #väglag #halkvakt$t$),
  ($t$sakerhet$t$, $t$Mörkt, halt och vilt$t$, $t$Vilt rör sig mest i gryning och skymning, och det är mörkt länge nu.$t$, $t$Vintern har långa mörka timmar i gryning och skymning, när vilt rör sig mest. På hal väg har du dessutom kortare marginal.

Sänk farten där det står viltvarning, och håll utkik längs dikeskanten.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#vilt #väglag #halkvakt$t$, $t$Vintern har långa mörka timmar i gryning och skymning, när vilt rör sig mest. På hal väg har du dessutom kortare marginal.

Sänk farten där det står viltvarning, och håll utkik längs dikeskanten.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#vilt #väglag #halkvakt$t$),
  ($t$appen$t$, $t$Rösten säger till innan du är där$t$, $t$Halka, olyckor, frysrisk, vilt och fartkameror, i bilens högtalare.$t$, $t$Halkvakt läser Trafikverkets väglag och mätstationer och säger till med rösten när något finns på vägen framför dig.

Du behöver inte titta på skärmen. Pratar den, betyder det något.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt läser Trafikverkets väglag och mätstationer och säger till med rösten när något finns på vägen framför dig.

Du behöver inte titta på skärmen. Pratar den, betyder det något.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$appen$t$, $t$Tyst när det är lugnt$t$, $t$Halkvakt pratar bara när det finns något att säga.$t$, $t$Halkvakt är byggd för att vara tyst. Ingen varning om fria vägar, och inte samma varning om och om igen. När rösten väl säger något är det värt att lyssna.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt är byggd för att vara tyst. Ingen varning om fria vägar, och inte samma varning om och om igen. När rösten väl säger något är det värt att lyssna.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$appen$t$, $t$Inget konto, ingen inloggning$t$, $t$Ladda ner, starta, kör.$t$, $t$Halkvakt har inget konto och ingen inloggning. Du laddar ner appen, startar den när du sätter dig i bilen och lägger undan telefonen.

Din position skickas aldrig till Halkvakt av sig själv.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt har inget konto och ingen inloggning. Du laddar ner appen, startar den när du sätter dig i bilen och lägger undan telefonen.

Din position skickas aldrig till Halkvakt av sig själv.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$appen$t$, $t$Se läget i ditt län$t$, $t$halkvakt.se/lan uppdateras var 30:e minut.$t$, $t$På halkvakt.se/lan ser du läget i varje län: hur många vägavsnitt som har halka, hur många stationer som visar minusgrader och var det är kallast.

Sidan uppdateras var 30:e minut, med siffror från Trafikverket.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halka #väglag #halkvakt$t$, $t$På halkvakt.se/lan ser du läget i varje län: hur många vägavsnitt som har halka, hur många stationer som visar minusgrader och var det är kallast.

Sidan uppdateras var 30:e minut, med siffror från Trafikverket.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halka #väglag #halkvakt$t$),
  ($t$appen$t$, $t$Färskt väglag under hela resan$t$, $t$Appen hämtar nytt läge var 30:e minut medan du kör.$t$, $t$Halkvakt hämtar Trafikverkets senaste väglag var 30:e minut, också medan du kör. Varningen gäller läget nu, inte läget när du startade.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#väglag #halkvakt$t$, $t$Halkvakt hämtar Trafikverkets senaste väglag var 30:e minut, också medan du kör. Varningen gäller läget nu, inte läget när du startade.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#väglag #halkvakt$t$),
  ($t$dela$t$, $t$Någon du känner som kör tidigt?$t$, $t$Tipsa den som är ute på vägarna innan plogbilen.$t$, $t$Känner du någon som kör till jobbet tidigt på morgonen, när halkan är som värst? Tipsa om Halkvakt. Rösten säger till innan de är där.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Känner du någon som kör till jobbet tidigt på morgonen, när halkan är som värst? Tipsa om Halkvakt. Rösten säger till innan de är där.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$dela$t$, $t$Långt att köra i jul?$t$, $t$Tipsa dem du ska fira med.$t$, $t$Ska familjen köra långt i jul? Tipsa dem om Halkvakt innan de åker. Appen säger till med rösten om halka, olyckor och vilt på vägen framför.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt #julresan$t$, $t$Ska familjen köra långt i jul? Tipsa dem om Halkvakt innan de åker. Appen säger till med rösten om halka, olyckor och vilt på vägen framför.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt #julresan$t$),
  ($t$dela$t$, $t$Nytt körkort i familjen?$t$, $t$Den första vintern bakom ratten är den svåraste.$t$, $t$Har någon i familjen nyss tagit körkort? Den första vintern är en ny sorts körning. Halkvakt säger till med rösten när det är halt på vägen framför, så att ögonen kan stanna på vägen.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Har någon i familjen nyss tagit körkort? Den första vintern är en ny sorts körning. Halkvakt säger till med rösten när det är halt på vägen framför, så att ögonen kan stanna på vägen.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$dela$t$, $t$Dela med dem du vill ska komma hem$t$, $t$Skicka länken till någon som kör mycket i vinter.$t$, $t$Dela det här inlägget med någon som kör mycket i vinter. Halkvakt är gratis och säger till med rösten innan det blir halt på vägen framför.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Dela det här inlägget med någon som kör mycket i vinter. Halkvakt är gratis och säger till med rösten innan det blir halt på vägen framför.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$)
) AS v (k, r, u, t, ti)
WHERE NOT EXISTS (SELECT 1 FROM social_tips WHERE foreslagen_av = 'startbanken');
