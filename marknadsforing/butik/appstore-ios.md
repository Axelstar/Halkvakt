# App Store — butikstext och granskarens anteckningar (iOS)

*Skriven 1/10 2026 kväll mot koden i 0.3.9 (19) och DECISIONS #320 (iOS först, inte näringsidkare, kontakt), #378/#379 (missarna),
#432 (bara Sverige). Play-texten i `butikstext.md` är förlagan; skillnaderna: Polisen är struken som källa (#318/#320), autostarten
beskrivs som iPhone gör den (vaknar själv), och missarna står med i integritetsstycket. Allt under rubrikerna är klart att klistra in.*

*Granskad 19/10 mot koden i 0.3.13 (32) (e83e56c), avsnitt för avsnitt (Bengt: "kan du förbereda vårt inskick till apple så att det blir
rätt"). Rättat: provkortets text i granskarens anteckningar, en intern rad som stod inne i den engelska texten, länkarna till halkvakt.se
och två punkter i nyheterna. Stegen för inskicket står sist.*

## Namn (30 tecken)
Halkvakt

## Undertext (30 tecken)
Rösten som varnar på vägen

## Kampanjtext (170 tecken, kan ändras utan nytt bygge)
Halka, olyckor, vilt, frysrisk och fartkameror — uppläst i bilen innan du är där. Trafikverkets data, din telefon. Din position skickas aldrig till Halkvakt av sig själv.

## Beskrivning (4 000 tecken)
Halkvakt är passageraren som läser Trafikverkets data om vägen framför dig — och säger till med rösten innan du är där.

Starta vakten, lås skärmen och kör. När något väntar på din väg hör du det i bilens högtalare: rapporterad halka, en olycka längre fram, djur på vägen, en vägväderstation som mäter frysrisk, eller en fartkamera. Inga knappar under körning. Halkvakt talar bara när den har något att säga. Att den är tyst betyder inte att vägen är fri från halka.

SÅ FUNGERAR DET
• Bygger på Trafikverkets öppna data om väglag, olyckor, djur, vägväder och fartkameror — uppdaterat dygnet runt.
• Rösten talar genom telefonens högtalare eller bilens Bluetooth. Ingen skärm behövs under körning; kör du med Kartor eller Google Maps framme visas en kort banner över kartan.
• Vakten vaknar själv när du börjar köra (med platsen Alltid) och stoppar sig själv när bilen stått still en kvart. Vill du starta direkt: tryck på knappen eller säg "Hej Siri, starta Halkvakt".
• Välj själv vilka varningar du vill höra. Fartkameror har egen av/på-knapp.
• Spara vägar du kör ofta som favoriter efter en resa, och se läget längs dem innan du kör: halka, frysrisk, olyckor, köer åt ditt håll där Trafikverket mäter dem och vägarbeten — dit och hem, med det som är nytt sedan du sist tittade. Brytaren är av tills du slår på den.

DIN INTEGRITET, PÅ RIKTIGT
Din position skickas aldrig till Halkvakt av sig själv. All matchning mot vägdata sker lokalt i appen. Kartan på startsidan och sökningen i Planera resa kommer från Apple. Inga konton, ingen inloggning, inga annonser. Sparar du resor som favoriter stannar de i telefonen och följer inte med i säkerhetskopian. Läget längs dem räknas i telefonen: appen hämtar samma fil som alla andra, utan att fråga om din väg.

Appen räknar anonymt hur många som går igenom introduktionen, vilka behörigheter som väljs, hur ofta och ungefär hur länge vakten är på, vilka varningar som sägs, vilka inställningar som ändras och vad som går fel. Ett ord per händelse, med appens version. Aldrig var du är, hur långt du kör eller vem du är. Betatestet, där testare efter resan kan svara om varningarna stämde, finns bara i testversionen i TestFlight och inte i App Store-versionen.

GRATIS, UTAN FÖRBEHÅLL
Halkvakt är gratis och byggd på öppna svenska data. Vägen är redan betald med dina skattepengar — vi ser bara till att den får tala.

Halkvakt varnar för halka på de omkring 800 vägsträckor där Trafikverket rapporterar väglaget — europavägar, riksvägar och större länsvägar — och för isrisk vid omkring 800 vägväderstationer. På de flesta mindre vägar och gator varnar den inte för halka. Halkvakt är ett stöd, inte en garanti. Kör alltid efter väglaget. Datakällor: Trafikverket (CC0), SMHI, MET Norway (CC BY 4.0; prognoserna räknas ur deras data), Statens vegvesen (NLOD), Fintraffic (CC BY 4.0), broar © OpenStreetMap-bidragsgivare (ODbL). Halkvakt är fristående och har ingen koppling till myndigheterna.

## Nyckelord (100 tecken, kommaseparerade)
halka,halkvarning,väglag,vinterväg,fartkamera,viltvarning,olycka,trafikverket,bilkörning,röst

## Länkar
- Support-URL: https://halkvakt.se/support.html
- Marknadsförings-URL: https://halkvakt.se/
- Integritetspolicy: https://halkvakt.se/integritet.html *(gäller från 2026-10-19, med sparade resor; halkvakt-karta#8)*

*De gamla adresserna på axelstar.github.io skickar vidare med 301 till samma sidor (läst 19/10), så de fungerar också, men butiken bör
peka direkt på halkvakt.se.*

## Kategori, ålder, pris, länder
- Primär kategori: Navigation. Sekundär: Resor.
- Åldersfrågorna: inget av det som räknas upp ⇒ 4+.
- Pris: gratis. Inga köp i appen.
- Tillgänglighet: **bara Sverige** (DECISIONS #432).
- Upphovsrätt: © 2026 Lagerlöf Labs.
- EU:s näringsidkarstatus: inte näringsidkare (DECISIONS #320).

## App Privacy (frågeformuläret) — ur DECISIONS #320, stämmer med manifestet i (19)
- Samlar in data: **Ja**, bara om användaren slår på betatestet.
- *Location → Coarse Location*: används för App Functionality och Analytics; **inte** kopplad till användarens identitet; **inte** för spårning.
- *Usage Data → Product Interaction*: samma svar.
- Inget annat. Ingen spårning (tracking) ⇒ ingen ATT-fråga.

## Nyheter i 0.3.13 (What's New in This Version) — utkast 18/10, Axel godkänner (DECISIONS #634)
Versionen i butiken är 0.3.9; listan gäller allt som kommit sedan dess (PRODUKTBOK, *Versionerna*).

• Nytt utseende: Redo., körläget och varningskortet i helskärm är omgjorda.
• Favoriter, en ny flik: spara vägar du kör ofta efter en resa, och se läget längs dem innan du kör — dit och hem, med det som är nytt sedan du sist tittade. Vägarna stannar i telefonen och följer inte med i säkerhetskopian. Av från början.
• Halkvakt tror, märkt beta: rösten kan varna för halka som Halkvakt räknat fram ur väder och vägyta. Följer reglaget Halt väglag.
• Där flera hala vägsträckor möts säger rösten halka en gång, inte en gång per sträcka.
• Vakten stoppar sig själv när bilen stått still en kvart — en promenad efter resan håller den inte längre igång.
• Vakten tappar inte längre positionen om du startar den medan den själv provar om du kör.
• Musiken går tillbaka till full volym när rösten har sagt sitt, i CarPlay och över Bluetooth.
• Ett kort nätavbrott ger inte längre raden om gammal väglagsdata.

## Nyheter i 0.3.15 (What's New in This Version) — utkast 1/11, Axel godkänner (DECISIONS #772)
Versionen i butiken är 0.3.13 (34); listan gäller allt som kommit sedan dess (PRODUKTBOK, *Versionerna*: (35), (36), (37)).

• Väglaget kommer snabbare: appen hämtar läget direkt ur källan och kollar strax efter varje ny publicering.
• Favoriternas rapport visar när den togs fram, och en kolla som inte gick fram skriver inte över den förra.
• Appen räknar anonymt hur många som går igenom introduktionen, väljer platsbehörighet, startar vakten och får en första varning — ett ord per händelse, aldrig var du är eller vem du är. Det står i Integritet och i integritetspolicyn.

*App Review Information → Notes:* behåll texten nedan och lägg till stycket NEW IN 0.3.15 efter NEW IN 0.3.13.

> NEW IN 0.3.15: an anonymous counter. The app sends one word per event — onboarding completed, location permission became always / when in use / denied, guard started by hand or by itself, first warning spoken — to our own server, which keeps one row per day, app, event and value. No identifier, no version, no timestamp, no position and no IP address are sent or stored; the app's privacy screen and the privacy policy (halkvakt.se/integritet.html) say so. This is the Product Interaction entry already declared in App Privacy (not linked to the user, not used for tracking). Nothing else changed in what the app sends.

*App Privacy:* oförändrat — *Coarse Location* och *Product Interaction*, inte kopplade, ingen spårning; räknaren är det som posten *Product Interaction* nu faktiskt bär.

## Nästa version: räknarens sex områden (DECISIONS #787, utkast 3/11, Axel och Bengt)

*What's New:* • Appen räknar anonymt lite mer om hur den används: hur ofta och ungefär hur länge vakten är på, vilka varningar som sägs, vilka inställningar som ändras och vad som går fel. Ett ord per händelse, med appens version. Aldrig var du är, hur långt du kör eller vem du är.

> NEW IN THIS VERSION: the anonymous counter covers six areas instead of four events: the way in (onboarding, location and notification permission, first start, first warning), active days, each guard session (start method, length in four buckets, how it ended; never distance or place), each warning (hazard type and distance to it in buckets, whether the card was replaced, whether the banner was allowed), settings changed, and errors (location lost, stale road data, failed download). Each event also carries the app version and whether the install is new or existing. No identifier, no timestamp finer than the day, no position and no IP address are sent or stored.

*App Privacy:* lägg till *Diagnostics → Other Diagnostic Data* (Analytics, inte kopplad, ingen spårning), som manifestet i bygget.

## Inför inskicket 0.4.3 (85): UTKAST 29/11, inte inskickat

Bygget 0.4.3 (85) laddades upp till TestFlight natten till 29/11 (flödet 46210072805, main f906a4ab). Texterna nedan är utkast
av Claude och väntar på Axel. Inskicket är Axels.

**What's New (utkast, 790 tecken):**

• Resor, en ny flik: sök en adress och se läget längs vägen innan du åker. Åker du senare kan du få en påminnelse en kvart innan. En sökt resa går att spara, också åt båda hållen, till exempel hem och jobbet.
• Ny introduktion: tre korta bilder som visar hur Halkvakt varnar.
• Lugnare startsida som följer hur du har ställt in platsen: Alltid, När appen används eller av.
• Halkvakt syns på bilens skärm med CarPlay. Varningen visas som en banner över kartan.
• Bättre skydd mot varningar när telefonen inte är i en bil, till exempel i ett flygplan eller på en flygbana.

När du söker slår Apple upp adressen och räknar ut vägen. Halkvakt får inte veta var du är eller vart du ska.

Halkvakt återger vad Trafikverket och vägväderstationerna rapporterar. Appen är ett stöd, inte en garanti.

**Att avgöra före inskicket (Axel, och Harald för orden):**

1. *integritet.html* (kartrepot) ska ha meningarna om att spara och öppna en sparad sökt resa innan bygget går till butiken
   (DECISIONS #985, #986). Utkastet finns hos Claude; sidan är inte ändrad.
2. *Granskarens anteckningar* säger i dag *No CarPlay in this build* och att notiserna bara visar en varning. De ska skrivas
   om: CarPlay är med (Driving Task), påminnelsen före en planerad resa är en ny lokal notis, och Planera resa söker hos Apple.
3. *Spärren för testbyggen* (`Platsord.testbygge`) känner igen TestFlight på kvittots namn. Det är inte prövat om Apples
   granskare kör bygget med ett sådant kvitto. Gör de det ser de frågan om varningen före resan, Betatest och Provkörning, fast
   butikens användare inte gör det. En rad i anteckningarna bör säga det.
4. *Integritetsmanifestet* i bygget anger enhets-id och ungefärlig plats som kopplad, vilket bara gäller testbyggen.
   Uppgifterna i App Store Connect har tre poster, ingen kopplad. Antingen ändras uppgifterna eller manifestet.
5. DECISIONS #978 säger att 0.4.3 släpper spärren. Bygget har den kvar: butiksbygget frågar inte om varningen före resan och
   skickar inget till `app-enhet`. Ska frågan med krävs texterna från Harald först.

## Inskicket 0.4.0 (49) — 13/11 (DECISIONS #851, #858, kort #651)

**Inskickat av Axel 13/11 11:15** (App Store Connect: *1 Item Submitted*, versionen *0.4.0 Waiting for Review*). I butiken låg
0.3.17 (*Ready for Distribution*). Bygget 0.4.0 (49) laddades upp av TestFlight-flödet 43406203371 (main db50832, 13/11 10.07
UTC): nya introduktionen, och CarPlay avslaget i bygget (#858).

**What's New:**

• Ny introduktion: appen visar allt den varnar för, säger vilken knapp du ska välja i telefonens frågor om plats och notiser, och visar vad varje val innebär.
• Favoriter: frågan om att spara resan kommer som en notis efter resan, dagens resor visas i fliken och en sparad resa kan byta namn.
• Tipsa en vän, Tyck till och Betygsätt finns i Inställningar.
• En krasch vid tryck på en notis är rättad.

**Kampanjtexten** (fältet var tomt): *Halka, olyckor, vilt, frysrisk och fartkameror, uppläst i bilen innan du är där.
Trafikverkets data, din telefon. Din position skickas aldrig till Halkvakt av sig själv.*

**Granskarens anteckningar** (hela fältet, 3 426 av 4 000 tecken; ersätter texten från 0.3.17):

> NEW IN 0.4.0
> - A new six-step introduction. It lists the five warning types, shows a sample warning, and before each system prompt tells the user which button to choose. Each answer has its own follow-up screen: with "Always" the guard starts itself when driving; with "While Using" the user starts it with one tap; if location is denied the app explains why and links to Settings. The button before each system prompt reads "Fortsätt" (Continue).
> - Favoriter: when "Erbjud att spara resor" is on, the question whether to save a trip arrives as a local notification after the trip. A saved trip can be renamed. Nothing is sent to a server; no push notifications.
> - Settings has three new rows: recommend the app (share sheet), send feedback (e-mail), rate the app (system review prompt).
> - A crash when tapping a notification is fixed.
> - No new permissions, no account, no sign-in. No CarPlay in this build: the entitlement is not in the binary.
>
> ABOUT: Halkvakt is a Swedish road-safety app. It reads Trafikverket's (Swedish Transport Administration) open data on slippery roads, accidents, wildlife, freezing risk and speed cameras, matches the phone's position against it locally, and speaks a warning through the car speakers before the driver reaches the hazard.
>
> BACKGROUND LOCATION (2.5.4, 5.1.1): warnings must work with the screen locked while driving. Nothing about the user's position leaves the device automatically; matching happens on the phone against a downloaded data file. "Always" is only requested so the guard can start itself when driving begins; "When In Use" is enough for warnings.
>
> NOTIFICATIONS: optional and local only. They show a spoken warning as a banner. Warnings are spoken whether or not notifications are allowed.
>
> HOW TO SEE A WARNING WITHOUT DRIVING: go through the introduction: tap "Visa mig", "Nästa", "Nästa", "Fortsätt" (answer the location prompts), "Fortsätt" (answer the notification prompt), "Klar". Tap "Starta vakten". Press and hold "PÅ VAKT" at the top for half a second: a sample warning card ("Halka", "FRAMFÖR DIG") fills the screen for eight seconds, without sound. Real warnings are spoken. Tap "Avsluta vakten" to stop.
>
> BACKGROUND AUDIO (2.5.4): keeps the voice speaking with the screen locked. To hear it: Settings → Rösten → "Testa i bakgrunden (talar om 5 s)", then go to the Home Screen; the voice speaks five seconds later.
>
> ANONYMOUS COUNTER (since 0.3.15, unchanged): one word per event, stored as one row per day, app version, event and value. No identifier, no time finer than the day, no position. Declared in App Privacy and described in halkvakt.se/integritet.html.
>
> The "Betatest" switch is shown only in TestFlight builds; in the App Store version it is hidden and nothing is sent by it.
>
> EARLIER FEATURES (unchanged): (1) "Halkvakt tror" (beta): a modelled slippery-road warning, spoken only when the modelled road surface is at or below 0 °C and moisture is measured nearby; it cannot appear in Cupertino. (2) Favoriter tab: "Erbjud att spara resor" is off by default. Saved routes are stored only on the device, excluded from iCloud backup, never transmitted, and deleted with one tap. A route's report downloads one public file of Trafikverket's current situations (the same for every user, no route or position in the request) and matches it on the device.
>
> The app is in Swedish and released in Sweden only. Contact: Axel Lagerlöf, hej@halkvakt.se.

**App Privacy:** oförändrat. Tre poster, inte kopplade: *Coarse Location*, *Product Interaction* och *Other Diagnostic Data*.
Den sista står som *App Functionality*, inte *Analytics* som avsnittet om räknaren säger; inte ändrat.

**Skärmbilderna:** butikens gamla, ur (19). Introduktionen syns inte i dem.

**Före inskicket** spelade Axel in tre vägar i (48): Alltid, När appen används och Tillåt inte. Efter (49) svarade han
*"Ser bra ut!"* på proven av Alltid-vägen och av *Starta vakten* med platsen nekad; inga inspelningar av (49) finns.
Inte sett: *Tillåt en gång*, och iOS rutor på en svensk telefon.

Beviset är `appstore:0.4.0:WAITING_FOR_REVIEW` i byggsignalerna.

## Inskicket 0.3.17 (39) — 7/11 (DECISIONS #816, kort #378)

0.3.17 (39) innehåller motorns rutnät (#795). Det behövs innan storstädernas punkter slås på. I butiken finns 0.3.15 (37), godkänd och
släppt 2/11 (`appstore:0.3.15:READY_FOR_DISTRIBUTION`). 0.3.16 (38) skickades aldrig in, så inskicket tar också med räknarens sex
områden ur avsnittet ovan.

Bygget laddades upp av TestFlight-flödet 42355683754 (main 3c21f4d1, 7/11 08.33 UTC). Stegen är desamma som för 0.3.15, med fyra
skillnader:
- **(a) Versionsposten:** *+* vid iOS-appen → **0.3.17** → bygge **39**.
- **(b) What's New:**
  - *• Varningsmotorn arbetar snålare: appen prövar bara varningarna i din närhet, med samma varningar som förut.*
  - räknarens rad ur avsnittet ovan.
- **(c) Granskarens anteckningar:** stycket ovan, med rubriken *NEW IN 0.3.17*, och sist meningen *The warning engine now only checks
  the hazards near the car (a spatial grid); the warnings themselves are unchanged.*
- **(d) App Privacy:** *Diagnostics → Other Diagnostic Data*, som avsnittet ovan säger.

Skärmbilderna och inspelningarna är desamma som för 0.3.15.

**Släppet är automatiskt den här gången** (Bengt 7/11: *"Ja, automatiskt"*): *Automatically release this version*, så att versionen
kommer ut så fort Apple har godkänt den, före måndagsrusningen om det hinns.

Beviset är `appstore:0.3.17:WAITING_FOR_REVIEW` i byggsignalerna. Android: AAB:n ur android-flödet 42355685674 (`betatest=false`, main
3c21f4d1) går till Play Consoles interna test.

## Granskarens anteckningar (App Review Information → Notes)
Klistra in på engelska — granskarna läser engelska. Stycket om nyheterna i 0.3.13 är ett utkast 18/10 som Axel godkänner; meningarna om
inspelningarna gäller först när de är bifogade (steg 2 nedan).

> Halkvakt is a Swedish road-safety app. It reads Trafikverket's (the Swedish Transport Administration's) open data about slippery roads, accidents, wildlife, freezing risk and speed cameras, matches the phone's position against it locally, and speaks a warning through the car speakers before the driver reaches the hazard. There is no account and no sign-in.
>
> BACKGROUND LOCATION (2.5.4): the warnings must work with the screen locked while driving, which is why the app uses background location. Nothing about the user's position ever leaves the device automatically; matching happens on the phone against a downloaded data file. "Always" is only requested so the guard can start itself when the user begins driving; "When In Use" is enough for the warnings.
>
> HOW TO SEE A WARNING WITHOUT DRIVING: open the app, allow location, tap "Starta vakten" (Start the guard). The driving screen appears. Press and hold the label "PÅ VAKT" at the top for half a second: a sample warning card ("Halka", "FRAMFÖR DIG", with the spoken line "Varning: halka rapporterad på vägen framför dig.") fills the screen for eight seconds, without sound. Real warnings are spoken aloud. Tap "Avsluta vakten" to stop.
>
> The optional "Betatest" switch (off by default) is shown only in TestFlight builds; in the App Store version it is hidden and nothing is sent. In a test build it lets a tester send a one-tap answer after a trip about whether a warning was correct; the data sent is described in the app and in the privacy policy (hazard id, timestamp, answer, app version).
>
> NEW IN 0.3.13: two optional additions. (1) "Halkvakt tror" (beta): a modelled warning for slippery roads, spoken only when the modelled road surface is at or below 0 °C and moisture is measured nearby — it cannot appear in Cupertino. The card is marked BETA, and the warning follows the "Halt väglag" switch in Settings → Varna för. A second beta rule, freezing risk after rain, speaks only in TestFlight builds with "Betatest" on. (2) Favoriter, a new middle tab: the switch "Erbjud att spara resor" is off by default. When it is on, the home screen asks after a trip of at least 2 km and 5 minutes whether to save the route that was driven. Saved routes are stored only on the device, excluded from iCloud backup, never transmitted, and deleted with one tap in the tab. No map is loaded behind them. Each saved route has a report ("Dit / Hem", out and back): the app downloads one public file of Trafikverket's current situations — the same file for every user, with no route, position or query in the request — and matches it against the saved route on the device. Because saving a route needs a real drive, the tab is empty on a fresh install; the attached screen recording from a real iPhone shows the Favoriter tab with a saved route and its report.
>
> BACKGROUND AUDIO (2.5.4): the "audio" background mode keeps the voice speaking with the screen locked while driving. To hear it: Settings → Rösten → "Testa i bakgrunden (talar om 5 s)", then go to the Home Screen; the voice speaks five seconds later. A screen recording from a real iPhone is attached.
>
> The app is in Swedish and is released in Sweden only. Contact: Axel Lagerlöf, ‹Axels e-postadress›.

Kontaktuppgifter i formuläret: Axel Lagerlöf, +46 (ditt nummer), ‹Axels e-postadress›. *Sign-in required:* **Nej**.

## Skärmbilder
Bilderna i butiken sedan 0.3.9 kommer ur `appstore/alf/` (skriptet `alf.py`): 1284 × 2778, Apples 6,5-tumsfack, det App Store Connect
visade för Halkvakt 1/10; 0.3.9 godkändes med dem 12/10. Råbilderna tas på Axels iPhone 14 (1170 × 2532, för små för facket) och ramas
in av skriptet, med statusraden (översta 150 px) ersatt av skärmens färg. `appstore/` har en reservserie i 1320 × 2868 (6,9 tum,
`rama.py`) om App Store Connect kräver det facket. Nya bilder tas ur bygget som skickas in, 0.3.13 (32) (DECISIONS #643): de nuvarande
är ur (19), före designen v2 och fliken Favoriter (2.3.3). Ordningen i butiken är filnamnens ordning.

## Inskicket 0.3.15 (37) — 1/11

**1/11 18:33: 0.3.15 (37) inskickat** (Axel; manuellt släpp). Versionsposten skapad med bygge 37, kampanjtexten *Nu kommer halkan …*,
nyheterna och de omskrivna granskaranteckningarna nedan (räknaren som NEW IN 0.3.15, inspelningarna hänvisade till det godkända
inskicket av (34)), filmen `halkvakt-0.3.13-app-review.mp4` från 24/10 som bilaga ändå, och Apples nya åldersfrågor besvarade
(alla None/No ⇒ 4+) — utan dem gick *Add for Review* inte att trycka. Beviset är `appstore:0.3.15:WAITING_FOR_REVIEW` i byggsignalerna.
Bygge 37 laddades upp av TestFlight-flödet 41329579362 (main 00c3407, 1/11 kväll); beviset att Apple läst in det är `bygge:37 … VALID` i
byggsignalerna. Stegen är desamma som för (33)/(34) nedan, med tre skillnader: **(a)** versionsposten: *+* vid iOS-appen → **0.3.15** →
bygge **37**; **(b)** *What's New* och granskarens tillägg ur avsnittet *Nyheter i 0.3.15* ovan; **(c)** skärmbilder och inspelningar
är desamma som för (34) — inget på skärmen är nytt utom Integritet-texten. App Privacy oförändrat. Släpp manuellt, som förut.
Beviset: `appstore:0.3.15:WAITING_FOR_REVIEW` i byggsignalerna inom en timme.
Android: AAB:n ur android-flödet (betatest=false, main 00c3407) laddas upp till Play Consoles interna test som (36).

## Inskicket steg för steg — 0.3.13 (32)

**24/10 15:06: 0.3.13 (34) inskickat** (Axel; submission 58fe37b5-13a8-4af7-bb58-f71a37a69a8d, *Waiting for Review*, manuellt släpp; DECISIONS #701).
App Store Connect visar nu facket *iPhone with Dynamic Island (medium display)*, 1206 × 2622: de åtta bilderna är alf-looken
nedskalad dit. Texterna klistrades in utan långa tankstreck, och anteckningarna säger 2 km och 5 minuter. De två inspelningarna
bifogades som en film med titelrutor, eftersom fältet tar en fil.

**22/10: inskicket görs med (33), inte (32)** (Bengt, DECISIONS #681). (32) har efterhalkan utan spärr och raden om gammal data.
Byt 32 mot 33 i stegen nedan. Beskrivningen, nyheterna och anteckningarna ovan är rättade för (33).
Läget 19/10: bygge 32 är uppladdat och inläst hos Apple (byggsignalerna, issue #706: `bygge:32 … READY_FOR_BETA_SUBMISSION`), men ingen
har installerat det än. Versionen i butiken är 0.3.9. Versionsposten som väntar i App Store Connect heter **0.3.10** och står i
*Prepare for Submission* (`appstore:0.3.10:PREPARE_FOR_SUBMISSION`); den skapades efter avslaget 5/10 (#460).

Läget 23/10: **(33) är uppladdat** (TestFlight-flödet 39905409183 på d240c1b, läget ladda-upp från main) och ersätter 32 i inskicket
(DECISIONS #681). Stegen nedan gäller (33).

1. **Provet på 33** (Bengt och Axel, #640 punkt 4, #643, #686): spara en resa, se fliken och rapporten *Dit / Hem*, kör samma väg tillbaka
   (frågan ska inte komma igen), *Nytt sedan förra kollen*, och rulla i Favoriter och Inställningar: klockan ska stå på mörk botten.
2. **Skärminspelningen för bakgrundsljudet** (Apples 2.5.4, avslaget 5/10): på en riktig iPhone med 33, starta skärminspelningen,
   öppna *Inställningar → Rösten → Testa i bakgrunden (talar om 5 s)*, gå till hemskärmen och vänta tills rösten hörs. Den bifogas
   under *App Review Information* (Attachment). Utan den säger anteckningarna något som inte stämmer.
   Spela också in **favoriterna** (DECISIONS #686): fliken Favoriter med en sparad resa och rapporten *Dit / Hem*, så att
   granskaren ser dem utan att köra 1 km. Även den bifogas.
3. **Råbilder ur 33** på Axels iPhone 14, i stående läge, till Claude, som ramar in dem med `alf.py` i 6,5-tumsfacket (1284 × 2778):
   varningskortet (håll på *PÅ VAKT* i körläget), körläget, *Redo.*, fliken Favoriter med en sparad resa, rapporten för en resa,
   *Inställningar → Varna för*, notisen över kartappen och onboardingens platssida. Bilderna i butiken är ur (19), före designen v2
   och fliken Favoriter (2.3.3).
4. **Versionsposten:** byt versionsnumret i posten från 0.3.10 till **0.3.13**, och välj **bygge 33** under *Build*. App Store Connect
   visar bara byggen vars version stämmer med postens nummer.
5. **Texterna** ur den här filen: *What's New* (nyheterna ovan), beskrivningen, kampanjtexten, nyckelorden och länkarna till halkvakt.se.
6. **Skärmbilderna:** ersätt de sju gamla med de nya, i filnamnens ordning.
7. **App Review Information:** anteckningarna på engelska, kontaktuppgifterna, *Sign-in required: Nej*, och de två inspelningarna ur steg 2.
8. **App Privacy:** inget nytt skickas i 0.3.13; sparade resor stannar i telefonen. Kontrollera att det publicerade svaret är
   *Coarse Location* och *Product Interaction*, inte kopplade till identitet och inte för spårning, som manifestet i bygget
   (`PrivacyInfo.xcprivacy`). Exportfrågan ställs inte (`ITSAppUsesNonExemptEncryption = false`).
9. **Kategori, ålder, pris, länder och upphovsrätt** som ovan. Upphovsrättsfältet sparades 2/10 som *Copyright: © 2026 Lagerlöf Labs*;
   ta bort ordet *Copyright:* så att det står *© 2026 Lagerlöf Labs* (#433). Släpp manuellt, som 0.3.9 (#433).
10. **Submit for Review.** Beviset är `appstore:0.3.13:WAITING_FOR_REVIEW` i byggsignalerna inom en timme.

**Kontrollerat i koden 19/10 (0.3.13 (32), e83e56c):**
- Avslagets 5.1.1(iv): knapparna före platsfrågorna heter *Fortsätt*, inte *Tillåt* (OnboardingView rad 124–136).
- Granskningsläget: långtrycket på *PÅ VAKT* är 0,5 s och visar kortet i 8 s utan röst (KorlageView rad 38–43). *Starta vakten* och
  *Avsluta vakten* heter så.
- *Testa i bakgrunden (talar om 5 s)* finns under Rösten.
- Kandidatens *Halkvakt tror: halka framöver.* märks BETA och följer reglaget *Halt väglag*. Efterhalkans *frysrisk framöver* (S3)
  följer *Frysrisk* och talar bara med Betatest på, som bara finns i TestFlight (#677, #681; rättat 22/10, B4-58). Brytaren *Erbjud att spara resor* är av från början, och en resa tas
  bort med *Ta bort* i fliken.
- Rapporten hämtar `favoriter/`-filerna utan fråga om rutt eller position. Bakgrundslägena är `location` och `audio`. Integritetsmanifestet
  har CoarseLocation och ProductInteraction samt UserDefaults (CA92.1), och inga andra API:er med krav på skäl används.
- Datakällorna i beskrivningen är desamma som i appens text.

## Inskicket 0.4.1 (73) — 24/11 (DECISIONS #958, kort #647)

**Inskickat av Axel 24/11 00:05** (App Store Connect: *1 Item Submitted*). I butiken låg 0.4.0 (*Ready for Distribution*). Bygget
0.4.1 (73) laddades upp av TestFlight-flödet 45282486530 från grenen `release/0.4.1-smavag` (89f0c17, 23/11 22.58 UTC): butiksbygget
0.4.0 (49) med småvägsröstens tak (#863) och inget annat. Automatiskt släpp, alla användare direkt, betyget behålls.

**What's New:** *Mindre förbättringar av halkvarningarna inför vintern.*

**Granskarens anteckningar:** texten från 0.4.0 med ett nytt första stycke, *NEW IN 0.4.1*: inga ändringar i skärmar, flöden,
behörigheter eller data; ett tidsvärde i motorn, så att betavarningen på statliga vägar utan väglagsmätning upprepas högst en gång per
30 minuter och 20 km (förut 10 minuter och 5 km); ingen CarPlay i bygget. Stycket *NEW IN 0.4.0* står kvar förkortat som
*UNCHANGED SINCE 0.4.0*. Övriga fält och App Privacy är oförändrade.
