# Play Console — Data safety-formuläret (färdiga svar)

Syfte: den dag kontot är godkänt ska formuläret kunna fyllas i på fem minuter utan tankearbete.

> **4/12 2026 (Axel; DECISIONS #1044): betatestet är borttaget, och bygget med platsdelningen går till internt test.** Från
> Android 0.4.3 (93) skickar appen inga facitsvar och inga missar; sidan Betatest, Mätningen och notisen efter resan är borta.
> Kommunlistan gäller 12 månader i stället för 90 dagar. AAB:n till internt test är byggd med `-Phalkvakt.platsdelning=true`
> (Axel 4/12), så formuläret ska nu täcka platsdelningen och Firebase. **Formuläret som ska gälla:** *Ungefärlig plats* (kommunen
> och listan), *Exakt plats* och *Sökhistorik i appen* (Planera resa och kartan, till Google), *Enhets-id:n eller andra
> identifierare* (det slumpade numret, Firebase-adressen), *Interaktioner med appen* och *Diagnostik* (räknaren), och radering
> **Ja** (Radera min data). Steg för steg på svenska: den fil som lämnades med bygget (`play-datasakerhet-steg.md`). Raderna om
> facitsvaren nedan är historik. integritet.html ändras efter släppet (Axel 4/12); tills dess säger policyn och formuläret olika.
> **Samma dag för iPhone (DECISIONS #1041, Axel): betatestet är borttaget ur apparna, och kommunlistan sparas 12 månader.** Facitsvaren och
> missarna skickas inte längre från något bygge, och raderna om dem nedan är struken historik. Ett Android-bygge utan platsdelningen
> (`-Phalkvakt.platsdelning=false`) samlar **ingen plats** till Halkvakt; bygget till internt test har den på (#1044 ovan), så
> *Ungefärlig plats* står kvar i formuläret. Svaren som redan samlats in står kvar i `driver_facit` och `driver_miss` tills
> raderingen 31/5 2027 (`sql/120`). Platsdelningens lista gäller **12 månader (365 dagar)**. Skälet: halka är säsongsbunden. Med 90
> dagar töms listan under sommaren, och nästa vinter vet appen inte längre var du brukar köra. Med 12 månader följer listan med från
> en vinter till nästa.

> ⚠️ **OMSKRIVEN 20/9 2026 (kort #214, DECISIONS #264 — Axels beslut).** Den här filen svarade **"No"**
> på insamlingsfrågan fram till i dag. Det var sant när den skrevs 27/8 och **osant sedan 16/9**, då
> förarfacit (S4, DECISIONS #201) började POSTa varnings-id och klockslag. En osann deklaration är grund
> för avslag eller nedtagning — och den hade kommit mitt i vinterns enda facitfönster.
>
> **Produktinvariantens nya lydelse (Axel 20/9):** *ingen positionsdata lämnar telefonen automatiskt.
> Matchningen sker på telefonen mot nedladdade snapshots. Det enda som någonsin skickas är ett facitsvar
> som föraren själv trycker på — och det bär varnings-id och klockslag, alltså ungefär var och när.*

> **20/11 2026 (DECISIONS #917, #918): platsdelningen gäller inte Android än.** iPhone-appen skickar i TestFlight-byggen kommunen
> telefonen senast var i, med förarens ja. Android-appen skickar inget sådant, så svaren nedan står kvar. Den dag Android får
> platsdelningen skrivs formuläret om i samma commit: ungefärlig plats samlas in, kopplad till ett enhets-id, för appens funktion.
> **2/12 2026 (DECISIONS #1031):** på iPhone gäller ja:et nu också en lista över kommunerna telefonen stått i de senaste 90 dagarna
> (12 månader sedan 4/12, DECISIONS #1041).
> Android är fortfarande orört, så svaren nedan står kvar.
> **3/12 2026 (DECISIONS #1032):** iPhone skickar i TestFlight-byggen också läget på reglaget *Varningar inom kommunen* (sant eller
> falskt), med samma ja. Android skickar fortfarande inget av detta, så svaren nedan står kvar.

> **4/12 2026 kl. 19.30 (Axel, DECISIONS #1053): kommunfrågan är på i det publika släppet.** Från Android 0.4.3 (95) frågar och
> skickar varje release-bygge utan särskild flagga; bara ett bygge gjort med `-Phalkvakt.platsdelning=false` gör det inte, och ett
> debug-bygge skickar aldrig. Formuläret ska därför alltid täcka platsdelningen och Firebase (som i stegen för internt test), också
> för produktionsspåret. Stycket nedan om flaggan är historik.

> **3/12 2026 (DECISIONS #1033): platsdelningen är byggd på Android, bakom en byggflagga som är av i produktionens bygge.**
> Koden finns från bygget efter 0.4.3 (87) (`Platsdelning.kt`), men bara ett bygge gjort med `-Phalkvakt.platsdelning=true`
> frågar om kommunen, och bara ett sådant release-bygge skickar den. `android.yml` bygger produktionens AAB utan flaggan, så
> det bygge som laddas upp till produktionsspåret varken frågar eller skickar, och svaren nedan står kvar för det.
> **Innan ett bygge med flaggan på laddas upp till något spår i Play (också internt test) skrivs formuläret om:** Google
> kräver att formuläret täcker alla spår. Då gäller: *Location → Approximate location*: Collected ja, Shared nej, Optional
> (förarens ja på en egen skärm, och reglaget Dela min kommun under Integritet), Purposes App functionality och Analytics
> (varningen före resan och statistik per kommun), **Linked to the user's identity: ja i Googles mening** (kopplad till ett
> slumpat nummer som appen skapar, *Device or other IDs*, som också deklareras som insamlad), och *Do you provide a way for
> users to request that their data is deleted?* blir **Yes** (Radera min data i appen, och gallring efter 12 månader sedan DECISIONS #1044). Axel
> avgör orden; Harald läser texterna (DECISIONS #1031). **Firebase Cloud Messaging** följer med appen från samma bygge
> (biblioteket `firebase-messaging`, inget Analytics): notisadressen och Firebases installations-id är *Device or other IDs*,
> insamlade för App functionality, och delas med Google som behandlar dem åt Halkvakt. De hämtas först efter förarens ja,
> och bara i ett bygge med flaggan på; läs Googles egen text om FCM och Data safety innan formuläret fylls i.

## Vad appen faktiskt skickar (läst ur koden 20/9, inte ur minnet)

| Utgående anrop | När | Innehåll | Sker för |
| :-- | :-- | :-- | :-- |
| `GET` snapshot + `manifest.json` (GitHub Pages) | var tionde minut när vakten är på | inget — ingen query, ingen identifierare | alla |
| ~~`POST` facit-svar~~ | **borta från Android 0.4.3 (93) och iPhone 0.4.3 (94)** (DECISIONS #1044, #1041). Förut: varningens id, klockslag och svar, bara från betatestare | – | ingen |
| `POST` app-raknare (Supabase edge function) — **räknaren, 1/11 (DECISIONS #772), sex områden 3/11 (DECISIONS #787)** | (1) vägen in: introduktionen (iOS), platsbehörigheten, notisbehörigheten, första starten, första varningen, en gång per enhet och värde, och från versionen efter 0.4.3 (DECISIONS #1081, Axel 9/12) varje steg i introduktionen och valen när den gåtts igenom (platsen, notiserna, ja eller nej till kommundata), med introduktionens versionsnummer, och från versionen efter 0.4.4 (DECISIONS #1162) också att introduktionen hoppades över, att föraren kom tillbaka från telefonens inställningar, svaren om fysisk aktivitet och enheter i närheten och att självstarten är på, en gång per telefon; (2) en gång per dygn som vakten gick, och från versionen efter 0.4.4 (DECISIONS #1138, Axel 15/12) en gång per kalendervecka och en gång per kalendermånad som vakten gick, så att antalet olika telefoner går att räkna utan id; (3) varje vaktpass när det startar och slutar; (4) varje varning, ett kort som byts ut och om bannern kom fram; (5) en inställning som ändras; (6) positionen borta, gammal väglagsdata eller en misslyckad hämtning, en gång per pass, och på Android från bygget efter 0.4.3 (86) att telefonen nekade att starta vakten, en gång per försök (DECISIONS #999), och från versionen efter 0.4.4 (DECISIONS #1165) vilken väg som startade vakten när det inte var en ren handstart (rörelsen, avläsningen, bilens Bluetooth, startringen, en omstart av tjänsten eller ett tryck på notisen), varje nekat försök med väg och Androids skäl, och tiden från ett nej till nästa start i fyra hinkar; och (DECISIONS #1167) en gång per dygn vid den första självstarten om telefonen är en Samsung eller inte, hur många dygn sedan appen syntes på skärmen i fyra hinkar, och om Androids vila för oanvända appar är på; (7) från 0.4.5 (DECISIONS #1141) kommunnotisen: att den visades, öppnades, hölls medan vakten gick eller följdes av att vakten startade inom två timmar, med notisens slag men aldrig kommunen, och reglaget *Varningar inom kommunen* bland inställningarna; (8) på Android från versionen efter 0.4.6 (DECISIONS #1185) notisen om självstarten efter en uppdatering: att den visades, att föraren tryckte på den och att självstarten slogs på efter trycket, en gång per telefon och notis; (9) på Android från Android 0.4.8 (110) (DECISIONS #1193) vad självstartens sju första dygn gav, en gång per telefon: om vakten startade av sig själv, om telefonen bara märkte bilen eller om ingetdera hände, och om självstarten hade varit på tidigare; (10) på Android från versionen efter 0.4.8 (DECISIONS #1201) varför ett vaktpass avbröts, när appen dog under det: Androids eget skäl som ett av sjutton ord, till exempel att minnet behövdes till annat, att appen kraschade, att den tvångsstoppades eller att telefonen startades om, och i samma ord hur länge vakten var borta i fyra hinkar (under 1, 1–5, 5–30, över 30 minuter; DECISIONS #1211), aldrig Androids text om det och aldrig när det hände; (11) på Android från samma version (DECISIONS #1210) hur många av telefonens vaktpass som avbröts under ett dygn som är slut, ett ord per telefon och dygn i fyra grupper (1, 2–4, 5–9, 10 eller fler), och inget alls de dygn då inget avbröts; (1)–(9) samma datatyp, *App interactions*, och (10) och (11) *Diagnostics* som passet de hör till, så svaren i formuläret är desamma — skickas när appen är öppen eller bilen står stilla, aldrig när vakten går under körning, och för (9) en gång per telefon också med appen stängd, sju dygn efter att självstarten slogs på (ett jobb i `Sjalvstartsveckan.kt`, som då skickar hela kön) | `{h, v, app, ver, k}` — händelsens namn, dess värde, plattform, appversion och kohort (*ny* eller *befintlig* installation). Inget id, ingen tid, ingen position, ingen sträcka: ett vaktpass är bara startsätt, längd i fyra hinkar (under 3, 3–15, 15–45, över 45 min) och hur det slutade; en varning bara faran och avståndet till den i hinkar. Servern räknar upp **en rad per dygn, app, version, kohort, händelse och värde** (`sql/077`, `sql/082`) | **alla** — alltid på, står i integritetspolicyn och i appens Integritet (variant A, Axel och Bengt 1/11; utvidgad av Axel och Bengt 3/11) |
| ~~`POST` facit-svar — miss~~ | **borta från Android 0.4.3 (93) och iPhone 0.4.3 (94)** (DECISIONS #1044, #1041) | – | ingen |

| `POST` places.googleapis.com och routes.googleapis.com, och Googles kartbilder — **Planera resa, från 0.4.1 (72) (DECISIONS #941, #943)** | **bara** när föraren själv söker en adress i Planera resa: söktexten medan föraren skriver, vägen när föraren väljer ett förslag, kartbilderna när skärmen *Till {målet}* visar kartan | till **Google**, aldrig till Halkvakt: söktexten (utan position); förarens position och den valda platsens id; kartans utsnitt längs vägen. Därtill appens paketnamn, signeringsnyckelns fingeravtryck och kartnyckeln, som Google kräver | alla som använder Planera resa |

| `POST` och `DELETE` app-enhet (Supabase edge function) — **platsdelningen, från bygget efter 0.4.3 (87) (DECISIONS #1033), i varje release-bygge från 0.4.3 (95) (DECISIONS #1053)** | **bara** efter förarens ja på frågan *Få en varning innan du kör* eller i bladet *Varningar inom din kommun*, och bara när bilen står: appen öppnas, vakten stannar eller föraren svarar. Högst en gång per dygn om inget ändrats. `DELETE` när föraren trycker *Radera min data* eller stänger av *Dela min kommun* | `{id, app, kommun, erbj, kommuner, varn}` — ett slumpat nummer som appen skapar, plattformen, koden för kommunen telefonen senast stod i (räknad i telefonen ur `Kommunkarta`), `erbj` alltid falskt, koderna för högst tio kommuner från de senaste 12 månaderna (365 dagar, DECISIONS #1044), och `varn`: om reglaget *Varningar inom kommunen* är på, och `token`: notisadressen Google ger appen (Firebase Cloud Messaging), bara när föraren också har tillåtit notiser. **Aldrig koordinater, aldrig en resa, ingen tid.** Till **Google** går därtill det Firebase behöver för att ge appen en adress (ett installations-id som Firebase skapar, appens paketnamn och Firebase-projektets nycklar), först efter förarens ja; *Radera min data* tar bort adressen hos Google | **varje release-bygge från 0.4.3 (95)**, utom ett gjort med `-Phalkvakt.platsdelning=false`; ett debug-bygge frågar och visar skärmarna men skickar inget |

`FacitSender.swift` / `FacitSender.kt`, `Facit.body()`, `supabase/functions/facit-svar/index.ts`, `sql/022`;
räknaren: `Raknare.swift` / `Raknare.kt`, `supabase/functions/app-raknare/index.ts`, `sql/077`, `sql/082`.
**Ingen identitet, ingen kontonyckel, ingen resa, ingen koordinat.** Men ärligt: ett varnings-id pekar på en
fara med koordinat och `t` säger när — **ett svar är alltså ungefär en plats och en tid.** Det står ordagrant
i appens Om-avsnitt och i produktboken (Axels krav, DECISIONS #196), och knappen är AV tills testaren slår på
den själv.

**Betatestet borttaget (DECISIONS #1044 för Android från 0.4.3 (93), #1041 för iPhone från 0.4.3 (94), 4/12).** Stycket ovan och det här är historik. **Betatest bara för testare (DECISIONS #681, 22/10).** Från iOS 0.3.13 (33) syns Betatest och facitfrågan bara i TestFlight och i
utvecklarbyggen, och i ett App Store-bygge gäller inte en brytare som slagits på i en äldre version (`Prefs.betatestTillaten`).
Android har samma spärr sedan **PR #1159, sammanslagen 23/10** (b4f68bc6): en byggflagga (`-Phalkvakt.betatest`,
`BuildConfig.BETATEST_TILLATEN`), och `android.yml` bygger produktionens AAB med `betatest=false`. Där syns varken brytaren eller
raden i Integritet, och en påslagen brytare gäller inte (`Prefs.betatestPa`). Testbyggena har Betatest.

## Grundfrågorna

| Fråga | Svar | Motivering |
| :-- | :-- | :-- |
| Does your app collect or share any of the required user data types? | **Yes** | Räknaren (DECISIONS #772), Planera resa och kartan (till Google), och platsdelningen och Firebase: från 0.4.3 (93) i bygget till internt test, från 0.4.3 (95) i varje release-bygge (#1053). Facitsvaret är borta (#1044, #1041). |
| Is all of the user data collected by your app encrypted in transit? | **Yes** | HTTPS hela vägen (`…/app-raknare`, `…/app-enhet`, Google). |
| Do you provide a way for users to request that their data is deleted? | **Yes** från bygget med platsdelningen (0.4.3 (93)) | *Radera min data* under Integritet tar bort raden om telefonen och notisadressen. Förut **No** (DECISIONS #378): facitsvaren hade ingen identifierare. |

## Datatypen, rad för rad i formuläret (facitsvaret — historik sedan 4/12, DECISIONS #1044)

| Fält | Svar | Motivering |
| :-- | :-- | :-- |
| Data type | **Location → Approximate location** | Varnings-id + klockslag pekar ut ungefär var föraren var. Vi skickar ingen koordinat, men Googles fråga är vad som lämnar enheten och vad det säger — inte vilket format det har. **Precise location: Nej.** |
| Collected | **Ja** | Det lagras i `driver_facit` (svaren) och `driver_miss` (missarna, sedan 26/9 — samma uppgiftsklass: ungefär var och när). |
| Shared | **Nej** | Lämnar aldrig vår databas; tabellen är dubbellåst (RLS utan policy + REVOKE, `sql/022`) och läses aldrig via REST. |
| Processed ephemerally | **Nej** | Det sparas — det är hela poängen med facit. |
| Required or optional | **Optional** | Brytaren BETATEST är AV som standard; svaret kräver dessutom ett tryck per varning. |
| Purposes | **App functionality** + **Analytics** | Svaren mäter om varningarna stämde, och det är det enda de används till (regel T: facit utlöser ingenting, det bara mäter). |
| Linked to the user's identity | **Nej** | Ingen identifierare skickas eller lagras — ingen konto-id, ingen enhets-id, ingen IP. |
| Used for tracking | **Nej** | Ingen koppling till annonsering eller annan app. |

**App version** (`ver`) skickas också. Den är inte en av Googles obligatoriska datatyper i sig och deklareras
inte separat — den bär ingenting om användaren. Nämns här så att granskaren ser att den är känd, inte glömd.

## Uppdateringsfrågan (DECISIONS #998, 29/11) — ⚠ Axel avgör om formuläret ändras

Från bygget efter 0.4.3 (86) frågar Googles bibliotek Play In-App Updates Google Play om en nyare version finns, när appen
öppnas och vakten inte går. Enligt Googles egen beskrivning av biblioteket samlas enhetens metadata, appens version och listan
över installerade moduler in, för att avgöra om en uppdatering finns och hur stor den är; uppgifterna är krypterade och förs inte
vidare till tredje part. Ingenting går till Halkvakt. Google skriver att utvecklaren själv ansvarar för svaren i formuläret.
Claudes läsning, inte en jurists: uppgifterna går till Google Play för appens egen uppdatering och är inte en ny datatyp som
Halkvakt samlar in, men Axel bör läsa Googles text för biblioteket innan bygget släpps.
## Spara en sökt resa (DECISIONS #997, 29/11): formuläret ändras inte

Från bygget efter 0.4.3 (86) kan föraren spara en sökt resa. Det som lämnar telefonen är av samma slag som redan står nedan
(exakt plats och sökning, till Google, aldrig till Halkvakt), så svaren i formuläret är desamma:
- *När resan sparas:* förarens position går till telefonens egen adresstjänst (`android.location.Geocoder`, Googles på en
  telefon med Google Play) som svarar med gatuadressen. Ingen av Maps-plattformens tjänster anropas, och kartnyckeln används inte.
- *När en sparad resa öppnas:* förarens position och platsens id går till Routes API, som när föraren väljer ett förslag.
- *En resa sparad åt båda hållen, öppnad inom 500 m från målet:* därtill en fråga till Routes API med förarens position och den
  sparade adressen som text.
I telefonen sparas namnet, adressens text, platsens id och adressen resan sparades från. Aldrig koordinater och aldrig vägen.

## Kartan på startsidan (DECISIONS #1000, 29/11) — ⚠ Axel ser över formuläret

Från bygget efter 0.4.3 (86) visar startsidan Googles karta över området omkring föraren, när appen är öppen, platsen är
tillåten och vakten inte går. Kartan hämtar kartbilder från Google för utsnittet, utan att föraren trycker på något, så Google
får veta ungefär vilket område föraren är i. Förarens exakta position skickas inte av kartan (kartans egen positionsvisning är
inte påslagen), och ingenting går till Halkvakt. Formuläret anger redan plats till Google för Planera resa; skillnaden är att
det nu sker utan ett tryck, så svaret *Optional* för platsen behöver läsas om av Axel.

## Kartan på startsidan utan plats (DECISIONS #1045, 4/12): formuläret ändras inte

Från Android 0.4.3 (94) visar startsidan Googles karta också när platsen inte är tillåten: alltid samma fasta utsnitt över hela
Sverige, med halksträckorna som alla telefoner laddar ned. Kartan hämtar kartbilder från Google för det fasta utsnittet utan att
föraren trycker på något. Ingen position läses för den, och utsnittet räknas aldrig ur telefonen, så Google får inget som säger var
föraren är. Det är ingen ny datatyp och inget nytt syfte: **svaren i formuläret är desamma**, och stegen i
`play-datasakerhet-steg.md` ändras inte.

## Planera resa, rad för rad i formuläret (DECISIONS #943, 21/11) — ⚠ fylls i av Axel innan 0.4.1 (72) släpps

Google räknar det som lämnar enheten genom appen, också genom ett bibliotek som Googles karta. Förslag till svar:

| Fråga | Svar | Varför |
| :-- | :-- | :-- |
| Data type | **Location → Precise location** | Förarens position går till Google när vägen räknas ut. |
| Collected | **Ja** | Den lämnar enheten. Halkvakt tar inte emot den, men blanketten frågar om appen, inte om Halkvakts servrar. |
| Shared | **Nej** | Plays undantag: en överföring som användaren själv startar och väntar sig (föraren söker en väg, och det står bredvid sökrutan vart uppgifterna går). |
| Processed ephemerally | **Nej** | Vi vet inte hur länge Google sparar frågan, och svarar därför inte ja. |
| Required or optional | **Optional** | Appen fungerar utan Planera resa. |
| Purpose | **App functionality** | Att räkna ut vägen och visa den. |
| Data type | **App activity → In-app search history** | Söktexten går till Google. Samma svar som ovan: Collected ja, Shared nej, Optional, App functionality. |

Svaren är Claudes förslag efter Plays hjälptext som den mindes den 21/11; läs frågorna i formuläret när de fylls i, och ändra
här om formuläret säger något annat.

## Räknaren, rad för rad i formuläret (DECISIONS #772, 1/11; #787, 3/11)

| Fält | Svar | Motivering |
| :-- | :-- | :-- |
| Data type | **App activity → App interactions** och, sedan #787, **App info and performance → Diagnostics** | App interactions: vägen in, aktiva dygn, vaktpassets startsätt, längdhink och slut, varningarna och inställningarna. Diagnostics: positionen borta, gammal väglagsdata, misslyckad hämtning, ett pass som appen dog mitt i och, från versionen efter 0.4.8, telefonens skäl till det (DECISIONS #1201), hur länge vakten var borta (DECISIONS #1211) och hur många sådana pass telefonen hade under dygnet, i fyra grupper (DECISIONS #1210). Det är ord ur fasta listor, ingen kraschlogg. Ett ord per händelse, med appversion och kohort, inget mer. |
| Collected | **Ja** | Räknas upp i `app_raknare` — en rad per dygn, app, version, kohort, händelse och värde (`sql/077`, `sql/082`). Det finns ingen rad per användare att samla. |
| Shared | **Nej** | Lämnar aldrig vår databas; tabellen är dubbellåst (RLS utan policy + REVOKE, `sql/077`) och läses bara som sammanställning bakom statistiksidans nyckel. |
| Processed ephemerally | **Nej** | Dygnssumman sparas. |
| Required or optional | **Required** | Alltid på (variant A): ingen brytare, i stället en mening i integritetspolicyn och i appens Integritet. |
| Purposes | **Analytics** | Hur många som kommer igenom introduktionen, hur många som är aktiva, om vaktpassen är riktiga resor, om varningarna når fram och vilken version som går sönder — det enda talen används till. |
| Linked to the user's identity | **Nej** | Ingen identifierare skickas eller lagras — inget konto, inget enhets-id, ingen IP (funktionen läser den inte). |
| Used for tracking | **Nej** | Ingen koppling till annonsering eller annan app. |

iOS: samma sak ligger sedan 0.3.9 i `PrivacyInfo.xcprivacy` som *Product Interaction* (App Functionality + Analytics, inte kopplad,
ingen spårning) och i App Store Connects integritetsetikett (`marknadsforing/butik/appstore-ios.md`); räknaren är första gången
posten bär något för allmänheten. Sedan #787 också *Other Diagnostic Data* (Analytics, inte kopplad, ingen spårning) för område 6,
i manifestet och i etiketten, i samma version som räknaren byggs.

## ✅ Radering — besvarad 26/9: Nej (väg 1, DECISIONS #378)

Formuläret frågar om användaren kan begära radering av sin data. **Vi har ingen sådan väg, och vi kan inte ha
en i dag:** ingenting i ett facitsvar identifierar avsändaren, så det går inte att peka ut "mina rader".
Det är bra för integriteten och obekvämt för formuläret.

Tre vägar prövades (Bengt + Axel, före första uppladdningen) — **väg 1 vald 26/9** (Bengts *"gör 214"*):
1. **Svara "Nej"** och förklara i policyn varför: det finns ingen identifierare, alltså inget att peka på.
   Ärligt, och Google tillåter Nej. Testaren kan när som helst slå av BETATEST och sluta skicka.
2. **Radera allt på begäran** — en testare hör av sig, vi tömmer hela tabellen för den perioden. Trubbigt;
   det skulle förstöra facit för alla andra.
3. **Ge varje telefon ett slumpat facit-id** så att radering blir möjlig. Löser formuläret men **inför en
   identifierare där det i dag inte finns någon** — det gör appen sämre på det den är bäst på. Avråds.

**Vald: 1.** Det ska stå i policyn samtidigt som i formuläret. Policyn sade redan *"vi kan inte heller plocka fram just dina"*; den
ska säga vad det betyder för radering. **Gjort 1/10** (rättat här 22/10; raden sade att texten väntade på Axel): Claude förde in de tre
ändringarna nedan i `integritet.html` i karta-repot (commit b9626bf, DECISIONS #432), med datumraden *gäller från 2026-10-01*, dagen
den publicerades, i stället för utkastets 26/9. Texten som den skrevs 26/9:

- Byt meningen *"Svaren kan därför inte kopplas till dig, och vi kan inte heller plocka fram just dina."* mot:
  > Svaren kan därför inte kopplas till dig, och vi kan inte heller plocka fram just dina — alltså inte heller radera just dina på begäran. Du bestämmer ändå: slår du av <i>Betatest</i> slutar appen skicka direkt, och det som sparats i telefonen försvinner när du avinstallerar appen.
- **Missarna (kort #203 lager 2, DECISIONS #379)** — i listan under *"Då skickas:"*, efter punkten om svaret, en punkt till:
  > när du markerat att appen missade något och sedan valt vad det var: klockslaget, närmaste mätstation (och vägsträcka inom 2 km)
  > och ditt val. <b>Det säger också ungefär var du var och när.</b>
- Byt datumraden *"GÄLLER FRÅN 2026-09-23 · FÖREGÅENDE VERSION 2026-08-26"* mot *"GÄLLER FRÅN 2026-09-26 · FÖREGÅENDE VERSION
  2026-09-23"* — policyn lovar själv att datumet flyttas när den ändras.

## ✅ Integritetspolicyn — omskriven 23/9 (DECISIONS #320), raderingsmeningen införd 1/10 (#432)

*Rättat 22/10: stycket sade att policyn "fortfarande" lovar Ingenting och att texten väntar på Axel.* `integritet.html` i
`Axelstar/halkvakt-karta` (den URL Google kräver i butiksfältet) sade fram till 23/9:

- *"Kärnlöftet: din position lämnar aldrig telefonen."*
- *"Vad vi samlar in — **Ingenting.** … skickar aldrig din position, dina resor eller något annat om dig till
  oss eller någon annan."*

Den skrevs om 23/9 (karta-repot a2b7981, DECISIONS #320): ingen position lämnar telefonen av sig själv, och undantaget är
betatestets facitsvar, med vad det bär (varnings-id, klockslag, svar, plattform, version) och vad det inte bär. 1/10 kom
raderingsmeningen, missarna och datumraden ovan (b9626bf, #432), och 19/10 en punkt om sparade resor (halkvakt-karta#8, #635),
*gäller från 2026-10-19*.

**Google jämför formuläret mot policyn.** Står det olika saker i dem är det ett avslag som ser ut som slarv.

**Sparade resor (kort #357, 18/10).** En förare som slår på *Erbjud att spara resor* kan spara en körd väg. Den lagras bara i
telefonen (`noBackupFilesDir`, utesluten också vid flytt till en ny telefon) och lämnar den aldrig, så formuläret ändras inte:
Google räknar bara det som lämnar enheten. Deklarationen för bakgrundsposition sa att inget lagras och är rättad.

## Behörighetsdeklarationer (görs i samma veva)

- **Bakgrundsposition:** kräver videodeklaration + motivering. Text och manus: `docs/PLAY-BACKGROUND-LOCATION.md`.
  Kärnargument: förgrundstjänst med pågående notis, röstvarningar under körning med släckt skärm.
- **Foreground service (location):** deklareras med typ `location` — redan satt i manifestet.

## Butiksfältens integritetslänkar

- Privacy policy URL: `https://axelstar.github.io/halkvakt-karta/integritet.html`
  — samma adress som båda apparna länkar till (`android/app/src/main/kotlin/se/halkvakt/app/ui/Skinn.kt:586`,
  `ios/HalkvaktApp/Sources/HalkvaktApp.swift:178`; kontrollerat 22/10). Sedan 13/10 svarar github.io-adressen 301 till
  `https://halkvakt.se/integritet.html` (karta-repots egen domän, DECISIONS #559, tillägget 14/10), och App Store-texten anger
  halkvakt.se-adressen (`marknadsforing/butik/appstore-ios.md:48`). Båda når samma sida.

---

*Regel (den som brast 16/9): ändras appens utgående trafik måste **formuläret, policyn, produktboken och den
här filen** ändras i SAMMA commit. Det var inte en glömd fil — det var en ändring som passerade fyra
dokument utan att röra något av dem.*
