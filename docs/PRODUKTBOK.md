# 📖 PRODUKTBOKEN — Halkvakt genom användarens ögon

Levande dokument (regel i CLAUDE.md): **ändras något användaren ser, hör eller
gör, uppdateras den här boken i samma varv** — med färska skärmbilder från
fotostudion (CI fotar tre skärmar vid varje push). Teknikens djup bor i
SYSTEM.md; här bor upplevelsen.

*Uppdaterad 2026-09-24 · läst rad för rad mot koden (kort #217, DECISIONS #347). Speglar iOS 0.3.9 (14) på main och
Android ur main (CI-bygget 23/9; versionsnumret i takt med iOS sedan 26/9). Skärmbilderna är Android ur fotostudion 26/9.
Där plattformarna skiljer sig står det utskrivet — oftast bär iOS skinnet fullt ut och Android ligger efter.*

---

## Vad är Halkvakt? (30 sekunder)

En app du startar när du sätter dig i bilen — sedan lägger du undan telefonen.
Halkvakt lyssnar på Trafikverkets mätstationer och rapporterade väglag och
**säger till med rösten** (i högtalaren eller bilens Bluetooth) när något farligt
finns framför dig: halka, frysrisk, olyckor, vilt, fartkameror. Ingen skärm att
titta på, inget konto, och din position skickas aldrig till Halkvakt av sig själv. Halkvakt tar emot en anonym räkning
av hur appen används (betatestets facitsvar är borta sedan 4/12, DECISIONS #1041); på iPhone kommer kartan och sökningen
från Apple (DECISIONS #900). Tystnad är
grundläget — pratar den, betyder det något.

## Så ser den ut

> **4/12 2026 (DECISIONS #1041): betatestet är borttaget ur iPhone-appen från 0.4.3 (94)** — sidan *Betatest* med *Mätningen*,
> *Provkörning* och *Felsökning*, facitknapparna *Stämde*/*Stämde inte*, kortet och notisen *Efter resan*, *Appen missade något* och
> Siri-fraserna. Det som står om dem nedan är historik. Android tar bort dem i sin egen session. Bilderna av Inställningar och
> Integritet efter borttagningen står nedan.

| Frågan: 12 månader och skälet | Bladet *Varningar inom din kommun* | Inställningar utan Betatest |
|---|---|---|
| ![Frågan](produktbok/ios-1041-fragan.png) | ![Bladet](produktbok/ios-1041-kommunbladet.png) | ![Inställningar](produktbok/ios-1041-installningar.png) |

| Inställningar, längre ner | Integritet: *Ett undantag … platsdelningen* |
|---|---|
| ![Inställningar längre ner](produktbok/ios-1041-installningar-c.png) | ![Integritet](produktbok/ios-1041-integritet.png) |

*(iPhone 0.4.3 (94) i simulatorn, Maestro-körningen 47355997730, delen del2 (grenarna från 4b), 4/12.)*

| Redo — med betatestets *Efter resan* överst | Inställningar | Varna för |
|---|---|---|
| ![Vakten](produktbok/shot-1-vakten.png) | ![Inställningar](produktbok/shot-2-installningar.png) | ![Varna för](produktbok/shot-3-varna-for.png) |

| Förvarning | Betatest | Om Halkvakt |
|---|---|---|
| ![Förvarning](produktbok/shot-4-forvarning.png) | ![Betatest](produktbok/shot-6-betatest.png) | ![Om](produktbok/shot-7-om.png) |

*(Android i skinnet v4 ur fotostudion 2/10, android.yml 37044258124 på grenen `design-v2-skinn` (PR #698) — betatestet påslaget,
en påhittad resa med en varning och en miss, så *Redo* visar kortet *Efter resan* överst. iOS-bilderna kommer ur första bygget i
Xcode: inget CI-flöde kompilerar iOS app-målet.)*

### Facitknappen (betatestet, S4 — Android 16/9)

| Efter resan: en varning och en miss | Betatest-brytaren i Inställningar |
|---|---|
| ![Senast sagt](produktbok/shot-1-vakten.png) | ![Betatest](produktbok/shot-6-betatest.png) |

*(Fotostudion 26/9, en påhittad resa: varningen *"Fartkamera om femhundra meter"* och en miss markerad fem minuter tidigare. Knapparna syns bara när betatestet är påslaget och varningen bär ett id; missen skickas först när ett av de fem valen är gjort.)*

## Skinnet (v4 — designöverlämningen v2, 2/10, kort #284)

Ritat om 2/10 (DECISIONS #444) och byggt samma kväll på **båda plattformarna, lika** — avviker Android från iOS är
det en bugg. Mörkt, tyst, Instrument Sans för text och IBM Plex Mono i versaler för etiketter, tal och avstånd.
**Gult betyder bara två saker:** en knapp som gör något, och varningen. **Grönt betyder på:** vippor, bockar, *PÅ*, *REDO*.
Logotypen är triangeln med utropstecknet urstansat; *v3*:s skinn (31/8) och dess ikoner är ersatta.

**Toppraden** bär logotypen i mitten och läget till höger med ett ljus som andas: *LIVE* med gult ljus när vakten väntar,
*PÅ* med grönt när den kör. **Tre flikar** i en flytande kapsel längst ner — *Vakten*, *Favoriter* och *Inställningar*
(*Favoriter* i mitten sedan 18/10, kort #357; 104 punkter per flik, så att tre ryms på en smal telefon). Ingen flikrad medan
vakten kör.

**01 Redo.** En 3D-sockel med logotypen, ordet *"Redo."*, raden *"Vakten vaknar själv när du kör. Din position skickas
aldrig till Halkvakt av sig själv."* (första meningen bara när vakten kan vakna själv), källorna i mono
(*HALKA · VILT · OLYCKOR · FRYSRISK · KAMEROR* — en avslagen källa står inte med), den gula knappen ▶ *Starta vakten* och
under den *INGEN TUR ÄN*.

**Startsidan från 0.4.1 (55) (DECISIONS #873, #874; bara iPhone).** Rubriken är svaret om området: *"Halka 12,4 km bort"* (den närmaste
faran som inte är en fartkamera; förslag 25/11, från nästa bygge: *"Halkrisk 12,4 km bort"* när sträckans rapport är *Besvärligt (risk för)*
utan is, snö, frost, modd eller halka, och samma ord, *Halkrisk*, i listan, i kortet om en vald fara, i körlägets lista *På din väg* på
Android och i raden för en sagd varning efter resan; inga nya skärmbilder är tagna för förslaget) eller *"Inget rapporterat nära dig"*, och under den *"Vakten vaknar själv när du kör."* eller
*"Tryck Starta vakten innan du kör."* *"Redo."* står bara när platsen eller vägdatan saknas. Direkt under står ▶ *Starta
vakten* och *Planera resa* bredvid varandra (DECISIONS #874), sedan kartan och listan. Ett tryck på fliken *Vakten* går
alltid hem till startsidan, också från Planera resa. På kartan är fartkamerorna små grå prickar och förarens plats vit.
Från 0.4.1 (57) är kartan en stillbild av Apples karta i gråskala, med Halkvakts egna märken ovanpå (DECISIONS #876); så
är också kartan över en planerad resa.
Listan *NÄRA DIG JUST NU* visar inga fartkameror; de står som en rad under, *31 FARTKAMEROR INOM SEX MIL*. Källraden och
*"Din position skickas aldrig till Halkvakt av sig själv."* står längst ner. Stycket nedan beskriver delarna; ordningen är den här.

**Den planerade resan från 0.4.1 (55) (DECISIONS #874).** ▶ *Starta vakten* står direkt under kartan, före rapporten. Har
rapporten en olycka, ett hinder, halka, en kö eller en omledning står i gult: *"{Olycka} längs vägen. Se om det finns en annan
väg i din kartapp."* Under står länkarna *ÖPPNA I KARTOR* och *ÖPPNA I GOOGLE MAPS*, som öppnar resans mål i den appen.
Från 0.4.1 (56) startar vakten i samma tryck (DECISIONS #875), när platsen redan är tillåten, och under länkarna står då
*"Vakten startar när du öppnar kartappen."* Är platsen inte tillåten öppnas bara kartappen, och raden står inte.

**Nära dig och Planera en resa (14/11, kort #659, DECISIONS #870 och #872; bara iPhone, från 0.4.1, för alla).** På 01 Redo står
Apples karta där sockeln stod: det närmaste omkring föraren (från 0.4.1 (60), DECISIONS #919: en och en halv gång så långt som
den närmaste faran, minst en mil och högst sex; förut alltid sex mil), halkan som gula streck längs vägen och de andra farorna som gula
punkter, raden *KARTAN KOMMER FRÅN APPLE*, och under den (från 0.4.1 (63), DECISIONS #922: ett tryck på ett märke, ett streck eller en
rad i listan visar ett kort under kartan med vad det är, mätningen eller rapportens ord, avståndet som fågelvägen, källan och när
läget skrevs, och den valda faran får en vit kant; fartkamerorna går inte att trycka på; en frysrisk står bara när den uppfyller
röstens regel, +1 °C eller kallare med fukt, och förut stod varje station på +3 °C eller kallare; ingen ny skärmbild än) *NÄRA DIG JUST NU* med de tre närmaste (avstånd, fara, detalj) eller *"Inget rapporterat inom sex
mil."* Utan plats visar kartan hela landet med bara halkan, under *HALKAN I LANDET JUST NU*, och raden *"Slå på platsen
för att se vad som finns nära dig."* och länken *SLÅ PÅ PLATSEN* (iOS ruta första gången, annars appens sida i
Inställningar). **Från 0.4.3 (28/11, DECISIONS #981, byggt i grenen och inte släppt)** följer startsidans knappar platsvalet:
med *Alltid* och självstarten på visas bara *Planera resa*; annars *Starta vakten* och *Planera resa* bredvid varandra med länken
*LÅT VAKTEN STARTA SJÄLV* under (med *Alltid* slår den på självstarten, annars leder den till platsvalet; länken är borta från 0.4.3 (92), DECISIONS #1039); med nekad plats står
rubriken *"Vakten kan inte varna"*, *"Utan platsen vet Halkvakt inte vad som ligger framför dig."* och rutan *Platsen är avstängd
för Halkvakt* med *Öppna Inställningar*, utan de två knapparna. Lampan vid *LIVE* är grön när inget är rapporterat nära och gul
annars. Borta: *NÄRA DIG JUST NU* med *"Inget rapporterat inom sex mil."* när listan är tom, raden om antalet fartkameror, raden
*INGA VARNINGAR SENASTE TUREN* och raden med farornas namn. Kartans utsnitt är inte ändrat än. Under ▶ *Starta vakten* står knappen *Planera en resa*. Den öppnar **Vart ska du?**:
*"Se läget längs vägen innan du åker."*, sökrutan *Sök adress eller ort* och under den *DINA RESOR* med de sparade
resorna (ett tryck öppnar resans rapport, som i Favoriter). Medan föraren skriver visas upp till sex förslag från Apple.
Ett tryck på ett förslag räknar ut bilvägen dit från där föraren är (*"Räknar ut vägen …"*) och öppnar **Till {målet}**.
**Från 0.4.3 (28/11, kort #659, byggt i grenen och inte släppt):** Sök-tangenten väljer det första förslaget. Ger sökningen inga
förslag står *"Inga träffar. Prova en annan stavning eller en ort i närheten."*, och går den inte att göra *"Sökningen gick inte.
Kontrollera nätet och försök igen."* **Från 0.4.5 (106) (DECISIONS #1140, inte släppt):** den texten står bara när nätet är felet. Vid ett annat fel hos Apple står
*"Adresserna gick inte att hämta just nu. Försök igen om en stund."* Tätorterna ur appens egen lista står kvar under felet, och en tom
sökruta visar aldrig ett sökfel. Den som redan har en planerad resa ser under sökrutan *"Du har en planerad resa till {målet}.
En ny sökning ersätter den och tar bort påminnelsen."* Går påminnelsen inte att sätta slås reglaget *Påminn mig före avresan* av
igen, och felraden står kvar. Påminnelsen kommer med ljud; bannern under körning är tyst som förut.
**Från 0.4.3 (28/11, DECISIONS #983, byggt i grenen och inte släppt)** har resans skärm två lägen. Överst väljer föraren *Åker
nu* eller *Åker senare*. *Åker nu:* omdömet, ▶ *Starta vakten* och länkarna till kartapparna, som förut. *Åker senare:* raden *Jag
åker* med datum och tid, reglaget *Påminn mig en kvart innan* (*En notis som öppnar resan*), omdömet och raden *"Det här är läget
nu. Halkvakt hämtar det färskt när du öppnar påminnelsen eller appen."*; *Starta vakten* visas inte. Skärmen öppnas på *Åker nu*,
och på *Åker senare* när en avresetid väntar. Klocktiderna vid sträckorna räknas från nu eller från den valda tiden. Lugna sträckor
i följd står som en rad (*"Lugnt i 611 km. Inget halt rapporterat."*); en ensam lugn sträcka går att öppna som förut. Inuti en
sträcka visas inte restidssträckorna. *ÖVRIGT PÅ VÄGEN* är en mening (*"Också längs vägen: vägarbeten (21), fartkameror (92) och
vilt (1). Öppna en sträcka för att se vad det är."*) i stället för rader med antal, och vilt räknas för sig och inte som hinder.
*HALKVAKT TROR · BETA* visas bara när beräkningen varnar. Blocket *NÄR ÅKER DU?* längst ner finns inte längre. *Spara resan* är inte
byggd än, och raden *RESAN SPARAS INTE* står kvar.
**Från 0.4.1 (68) (DECISIONS #930, Axels ritning 20/11)** är skärmen ny: under rubriken *{längd} · CA {restid}*; kortet
*JUST NU* med *KOLLAT {tid}*, en rubrik (*Ingen halka längs vägen.* — förut *Lugnt hela vägen.*, DECISIONS #1046 —, *Halt från {ort}.*, *Frysrisk redan från start.*), en mening om var
det börjar, och när något är halt eller har frysrisk tre tal: *HALA STRÄCKOR*, *PLATSER MED FRYSRISK* och *SMHI-VARNINGAR*; ▶
*Starta vakten* och länkarna till kartapparna; *LÄNGS VÄGEN, I DEN ORDNING DU KÖR* med vägen ritad på Sveriges kontur (gult
streck *HALT*, gult prickat *FRYSRISK*, grått *LUGNT*) och sträckorna under, var och en med orten den börjar vid, hur långt in
på resan och klocktiden där, läget och det som räknats på sträckan, och ett tryck öppnar sträckans rader; *ÖVRIGT PÅ VÄGEN*
(*LÄNGS VÄGEN* när resan är lugn, och då visas varken konturen eller sträckorna); *HALKVAKT TROR · BETA* som förut; *NÄR ÅKER
DU?* som förut; och sist *RESAN SPARAS INTE* och *VÄGEN KOMMER FRÅN APPLE*. Klocktiderna säger när föraren är vid sträckan,
inte hur vägen är då: allt på skärmen är läget nu. Ur en lägesfil äldre än 45 minuter säger kortet *Väglaget är för gammalt.*
Från (69) (DECISIONS #931) börjar alla sträckor stängda, raderna under *ÖVRIGT PÅ VÄGEN* visar bara rubriken tills föraren
öppnar dem, och ett ortnamn på konturen som skulle hamna över ett annat skrivs inte. Från (70) (DECISIONS #932) visar *ÖVRIGT PÅ VÄGEN* bara antalet av varje slag (*VÄGARBETEN 9*, *FARTKAMEROR 4*) och SMHI:s
varningar när sträckorna visas, med raden *Vad det är står under varje sträcka.*; en lugn resa visar raderna som förut.
**Från (71) (Förslag A, DECISIONS #933):** kortet överst säger omdömet i en mening (*Halt på 11 ställen, först efter
Helsingborg.*) och *KOLLAT 22:44*, utan de tre talen. Kartan är Apples i gråskala med vägen grå, en gul prick per halksträcka
och en gul ring per plats med frysrisk; under den *HALKA · FRYSRISK · VÄGEN* och *KARTAN KOMMER FRÅN APPLE*. Sträckorna bryts
vid varje större ort och slås inte ihop: *Halt på 4 ställen* med etiketten *4 STÄLLEN* i gult och underraden *Fläckvis is och
moddsträngar. Frysrisk vid en mätstation.*; en lugn sträcka säger *Inget halt rapporterat.* Stapeln är grå. *ÖVRIGT PÅ VÄGEN*
har en rad per sort (*OLYCKOR*, *VÄGARBETEN*, *FARTKAMEROR*, *HINDER*, *TRAFIK*) med raden *Öppna en sträcka för att se vad
det är.* Innehållet slutar ovanför flikraden. Startsidans karta har samma märken (gul prick för halka, gul ring för frysrisk,
vit prick för föraren), teckenförklaringen *HALKA · FRYSRISK · DU* och inga fartkameror. Från nästa version (DECISIONS #964) heter en sträcka som bara är *risk för halka* (kod 2 utan halkord, som rösten, #963) *Halkrisk på 2 ställen*, en blandad *Halt på 1 ställe, halkrisk på 3 ställen*, och omdömet överst säger detsamma; utan ord står *Risk för halka rapporterad.* I favoriternas rapport heter raden *Halkrisk på {väg}* i stället för *Halt väglag på {väg}*. Skärmbilderna tas med versionen. Från (72) (DECISIONS #934) säger en sträcka
vars rader bara bär ordet vått *Vått. Besvärligt väglag enligt Trafikverket.*
Ingen skärmbild än. **Till och med (67):**
vägen som en gul linje på kartan, längden och *RESAN SPARAS INTE*, samma rapport som en sparad resa (*Läget från*,
*Rapporten från*, *LÄNGS VÄGEN JUST NU*, *HALKVAKT TROR · BETA*), sedan *NÄR ÅKER DU?* med vippan *Påminn mig före
avresan* (*En notis en kvart innan*) och en tid, och ▶ *Starta vakten*. Under vippan: *"Notisen säger inte vad som finns
längs vägen. Den öppnar Halkvakt, där läget hämtas färskt."* Notisen lyder *"Dags att se vägen till {målet}"*, *"Du åker om
en kvart. Öppna Halkvakt och se läget längs vägen."* (från 0.4.3 (82): *"{målet} om en kvart"*, *"Öppna Halkvakt och se läget
längs vägen."*, eftersom rubriken klipptes på låsskärmen) En resa med avresetid står överst på Redo som *PLANERAD RESA*,
*Till {målet}*, *Avresa {dag och tid}. Se läget längs vägen.*, tills sex timmar efter avresan, och *TA BORT RESAN* tar
bort den. Under sökrutan står *NÄR DU SÖKER*: *"Apple slår upp adressen och räknar ut vägen, och får då veta var du är och
vart du ska. Halkvakt får aldrig veta det. Resan sparas inte."* **Löftets rad på Redo är inte ändrad** (#872): vad Apple får veta
står under kartan, under sökrutan och på integritetssidan. Sockeln med logotypen visas inte längre på Redo. Skärmbilderna
är inte tagna.

**01b Redo efter tur.** Efter en tur med minst en varning byts sockeln mot ett **kvitto**: *SENASTE TUREN*, tiden och
sträckan (*16:58–17:34 · 36 MIN · 31 KM*) och en rad per varning — klockslag, ikon, rubrik och exakt vad rösten sa.
Under: *3 VARNINGAR · VISAS TILLS NÄSTA TUR*. En tur utan varningar ger tillbaka 01.
~~**Betatestare** ser dessutom kortet *Efter resan* överst~~ (borttaget 4/12, DECISIONS #1041), som förut (kort #203) — designen visar det inte, men det står kvar.
**Spara resan?** (0.4.0, 6/11, kort #379, DECISIONS #817 — ersätter panelen från 18/10). Frågan kommer som **notis** efter
resan, inte längre som panel på Redo: *Spara resan?* och *"34 km, 1 resa i dag. Dra ut notisen och skriv vad det var för resa."*
(Android: *Skriv vad det var för resa.*). På iPhone syns fältet när notisen dras ut eller hålls; *Spara* sparar utan att appen öppnas
och *Släng* raderar vägen. På Android står svarsfältet direkt i notisen. Kvittot *Sparad som Jobbet* — *"Du ser läget längs den under
Favoriter."*, och *"1 resa till i dag att spara."* om fler väntar — ersätter frågan. Högst en notis per dag; senare resor samlas tyst
under *Dagens resor*. Resan räknas som slut när bilens CarPlay eller Bluetooth kopplas bort, när bilen stått still i tio minuter eller
när vakten stannar, aldrig medan bilen rullar; minst två kilometer och fem minuter (DECISIONS #701). Hemresan samma väg samma dag slås
ihop med ditresan och ger ingen ny fråga. Redo visar *1 RESA ATT SPARA* · *"34 km. Ge den ett namn i Favoriter."*, som leder till fliken.
Med brytaren av, efter en resa på minst 10 km: *RESAN SLUTADE · 34 KM*, *"Kör du den här ofta? Slå på Spara resor."*, *"Den här resan
sparades inte, eftersom Spara resor var av. Nästa gång du kör frågar appen efteråt."*, knappen *Slå på Spara resor* och *INTE NU*, som
döljer raden i minst en vecka. *Skärmbilderna nedan är från 18/10 och byts när 0.4.0 fotograferas.*

**02 På vakt.** En panel med *● PÅ VAKT* i grönt, minuter och kilometer i stort, och tre räknare (varningar, halka,
vilt). Under den en streckad ruta: *"Tyst så länge — Inget rapporterat på din väg. Tyst betyder inte att vägen är fri från
halka."*, eller *Senast sagt · HH:MM* med repliken när rösten har talat. När väglaget är för gammalt (halkvarningarna är då
avstängda) står i stället *"Väglaget är gammalt — Väglaget är inte uppdaterat. Halkvakt varnar inte för halka just nu."*
(18/11, DECISIONS #899; förut försvann rutan utan ett ord). Sedan *PÅ DIN VÄG* med de tre närmaste farorna (ikon,
avstånd, fara, väg) och vägdatans klockslag till höger om rubriken. Längst ner ~~*APPEN MISSADE NÅGOT* (betatestare)~~ (borttaget 4/12, #1041) och
den neutrala knappen *Avsluta vakten*. Håll fingret på *PÅ VAKT* en halv sekund så visas kort B, halkkortet, med
motorns riktiga replik — så att granskaren ser ett varningskort utan att köra.

**Gammal väglagsdata.** När vägdatan är för gammal varnar appen inte för halka eller frysrisk på den. Sedan 20/10 säger
den inte heller något om det (DECISIONS #647): ingen röstrad, ingen mörk rad överst, inget kort. Det som skiljer är att
*Tyst så länge* inte visas, eftersom appen aldrig får tala lugnt på gammal data, och att väglagets klockslag står kvar
under *På din väg*. Ljuset förblir grönt; vakten är på.

**Varningskortet** — helgult i åtta sekunder medan rösten talar, sedan bort av sig självt. **Ingen knapp på någon
plattform** (Androids *Uppfattat* är borta). Samma ordning varje gång: *HALKVAKT VARNAR* och klockslaget, för allvarliga
olyckor en mörk lägesetikett (*ALLVARLIG · TIDIGT*, *PÅMINNELSE*, *ALLVARLIG · SENT*) och *BETA* för frysrisken efter regnet, farans ikon, rubriken, avståndet,
eventuellt en vägskylt (*E18*, *VÄG 25*; aldrig Trafikverkets råa *E 4*, sedan publiceringen skriver vägen som *E4* eller siffrorna, DECISIONS #882) och en hastighetsskylt (*80*), för allvarliga olyckor en mörk rådruta
(*Överväg annan väg* med *STOR PÅVERKAN · RÖJD CA 19:30*, eller *Sakta ner*), repliken ordagrant och en stapel som fylls.
**Kortet visar det rösten sa och inget mer:** under en kilometer i hela hundratal (*500 M*, *600 M*), annars hela
kilometer (*3 KM*), och för halka, vilt och väderstationer ord i stället för tal (*FRAMFÖR DIG*, *FRAMÖVER*). Talet står
still i åtta sekunder. Kommer en viktigare fara inom tio sekunder glider ett nytt kort upp och täcker det gamla, som
krymper och tonar bort; stapeln börjar om.

| Kort | Rubrik | Avstånd | Extra |
|---|---|---|---|
| Olycka | *Olycka* | *3 KM* | vägskylt när Trafikverket anger väg |
| Allvarlig olycka, tidigt rop | *Allvarlig olycka* | *8 KM* | *ALLVARLIG · TIDIGT*, vägskylt, *Överväg annan väg* (+ röjningstid) |
| Allvarlig olycka, påminnelse | *Sakta ner* — *Olycksplats strax framför dig* | *STRAX FRAMFÖR* | *PÅMINNELSE* |
| Allvarlig olycka, sent | *Allvarlig olycka* | *2 KM* | *ALLVARLIG · SENT*, vägskylt, *Sakta ner* |
| Halka | *Halka* | *FRAMFÖR DIG* | — |
| Halkrisk (förslag 25/11, från nästa bygge): rösten sa *"Risk för halka på vägen framför dig."* | *Halkrisk* | *FRAMFÖR DIG* | Samma kort och ikon som halkan; bara rubriken och repliken skiljer |
| Frysrisk vid station | *Frysrisk* — *Vägbanan nära noll grader* | *FRAMÖVER* | — |
| Frysrisk efter regnet (beta, S3) | *Frysrisk* — *Halkvakt tror — efter regnet* | *FRAMÖVER* | *BETA* |
| Halka enligt kandidaten (beta, nivå 2) | *Halka* — *Halkvakt tror — modellerat* | *FRAMÖVER* | *BETA*, halkans ikon |
| Halka på småvägarna (beta, S) | *Halka* — *Småvägarna — modellerat* | *FRAMÖVER* | *BETA*, halkans ikon |
| Frysrisk på bro (visas inte: broarna är avstängda sedan 4/11, DECISIONS #788, #1115) | *Frysrisk* — *Bro* | *600 M* (hundratal, som rösten) | egen ikon |
| Vilt | *Vilt* | *FRAMÖVER* | — |
| Fartkamera | *Fartkamera* | *500 M* | hastighetsskylt när gränsen är känd |

![Betakortet](produktbok/shot-8-betakortet.png)

*(Betakortet, frysrisken efter regnet (S3): Android ur fotostudion 11/10, android.yml 38123089310 på grenen `claude/granskning-fotostudio-525`, en påhittad varning 655 m bort, bara i debug-bygget (DECISIONS #525). iOS-kortet har samma rader (`WarningCardTests.testPostRainBetaIsMarked`), men ingen skärmbild.)*

![Kandidatens betakort](produktbok/shot-9-kandidatkortet.png)

*(Kandidatens betakort: Android ur fotostudion 16/10, android.yml 38852518205 på grenen `claude/kandidat-farotyp-577`, en påhittad varning
655 m bort, bara i debug-bygget (DECISIONS #577). iOS-kortet har samma rader (`WarningCardTests.testCandidateBetaIsMarked`), men ingen
skärmbild.)*

![Småvägsröstens betakort](produktbok/shot-13-smavagkortet.png)

*(Småvägsröstens betakort: Android ur fotostudion 14/11, android.yml 43613610625 på grenen `claude/produktbok-smavag`, en påhittad
varning 655 m bort, bara i debug-bygget (DECISIONS #828, #844). iOS-kortet har samma rader i `WarningCard.swift`, men inget eget prov
och ingen skärmbild.)*

Kortets innehåll räknas i motorpaketen (`WarningCard` i Swift och Kotlin) och prövas av CI med samma fall på båda
plattformarna; olycksläget kommer ur motorn (`Alert.step`, DECISIONS #443).

**Ikonerna:** sex, en linjetjocklek, rundade ändar: *olycka* (en avspärrningsbock), *halka* (bilen bakifrån med två
slirspår), *frysrisk* (en snöflinga), *bro* (en valvbro med en liten flinga — ny), *vilt* (en älg, den enda fyllda formen)
och *fartkamera* (en låda på stolpe med blixtlinjer). Svarta på kortet, ljusa i listorna.

**Inställningar i två nivåer.** Överst *"Inställningar — Allt är på från början."* och två paneler med rader som
öppnar en egen sida (som glider in från höger, med *← INSTÄLLNINGAR* för att gå tillbaka):
- *Varna för* (*5 AV 5*) — fem rutor, tryck var som helst för att slå av och på: grön prick *PÅ*, grå *AV*.
- *Förvarning* (*1,2 KM*) — tre val: *400 m Kortast*, *800 m Mellan*, *1,2 km Fullt — standard*. *"Justera när du vill att rösten ska varna i förhållande
  till registrerad varning. Som referens: Förvarningsinställning med 1,2km, förvarnar ungefär 30 sekunder innan en varning,
  med en hastighet 110km/h. Gäller från nästa start av vakten."* (Det steglösa reglaget är borta.)
- *Start* (*SJÄLV*) — vippan *Vaknar själv när du kör*, *ELLER SÄG "Hej Siri, starta Halkvakt"* och
  *STOPPAR SJÄLV EFTER 15 MIN PARKERAD*. På iOS dessutom *Starta med Genvägar (valfritt)* i två spår — med CarPlay eller
  Bluetooth, och utan (fokus *Kör*) — fyra steg vardera, knappen *Öppna Genvägar* och, när en automation har startat
  vakten, *FUNGERAR — STARTAD SENAST …*. (Den gamla guiden med frågan om bilkopplingen är borta.)
- *Start* är sista raden i första panelen; raden *Rösten* är borttagen 10/12 (DECISIONS #1095).
- Panelen *Rösten* (direkt under den första panelen, DECISIONS #1092, #1095) — ett volymreglage (iPhone: systemets eget, som ställer
  volymen för högtalaren, Bluetooth eller CarPlay; Android: mediavolymen, och provrepliken spelas när reglaget släpps), under det
  *"Låg volym. Du hör kanske inte varningarna."* i gult under 30 %, annars *"Samma volym som musik och media i telefonen. I bilen
  gäller bilens volym."*, sedan den grå knappen *Testa rösten* (en riktig motorreplik: *"Fartkamera om 500 meter. Gränsen är 80."*)
  och länken *FLER VAL →* till sidan Rösten.
- *Startsidan* (DECISIONS #1097): under 30 % mediavolym en panel med gul prick, *Volymen är låg*, *"Du hör inte varningarna. Dra
  uppåt, rösten spelas när du släpper."* och volymreglaget; den går bort när volymen höjs. *Introduktionens sista sida* (iPhone):
  raden *Volymen är låg* med reglaget, som blir *Volymen är bra* med bock över 30 %. *När en varning läses upp* med låg volym:
  iPhone-notisen *Volymen är låg* med repliken, högst en per pass; Android höjer till 70 % om inget annat spelas.
- Sidan *Rösten* (via *Fler val*) — var rösten byts i systemet; på iPhone rutan *Hörs rösten i bakgrunden?* och den gula knappen
  *Testa i bakgrunden*, som säger samma replik efter fem sekunder, så man hinner gå till hemskärmen (Apple 2.5.4, DECISIONS #460);
  på Android problemraderna om talmotorn saknas.
- ~~*Betatest*~~ (borttaget 4/12, DECISIONS #1041, med *Mätningen*) (*PÅ/AV*) — vippan *Svara på varningarna* och kvittot *VAD SKICKAS*: *Skickas* varningens id, klockslag,
  ditt svar · *Vid missad* klockslag, närmaste mätstation, vad det var · *Aldrig* konto, resa, position. *"Ett varnings-id
  pekar på en fara på kartan, så vi ser ungefär var du var just då. Appens namn och version följer med. Bara för
  betatestare."* Under kvittot avsnittet *Mätningen* (fas 2, DECISIONS #741 punkt 5): *"Hur färska varningarna var när de kom fram, och vad det
  kostade i batteri. Stannar i telefonen."* De tio senaste resorna, nyast först: datum och längd, kollar, nya filer och hur många
  som kom ur reserven, filens ålder vid ankomst (median och högst), det äldsta stationsvärdet och batteriet med %/h. Utan resor:
  *Inga resor mätta än.*

  ![Mätningen under Betatest](produktbok/shot-6b-matningen.png)

- *Integritet* — löftet: *"Din position skickas aldrig till Halkvakt av sig själv."* och *"All matchning mot vägdata sker lokalt
  i appen. Inget konto. Undantaget är betatestet — bara om du själv slår på det."* (i App Store-versionen från (33): *"Inget
  konto, och inget skickas."*, #681; från (37) *"Inget konto."* följt av räknarens mening: *"Appen räknar anonymt hur många som går
  igenom introduktionen, vilken platsbehörighet som väljs, att vakten startar och att en första varning sägs — ett ord per
  händelse, aldrig var du är eller vem du är."*, DECISIONS #772; från nästa version, DECISIONS #787: *"Appen räknar anonymt hur
  många som går igenom introduktionen, vilka behörigheter som väljs, hur ofta och ungefär hur länge vakten är på, vilka varningar som
  sägs, vilka inställningar som ändras och vad som går fel. Ett ord per händelse, med appens version. Aldrig var du är, hur långt du
  kör eller vem du är."*, på Android utan introduktionen; från 0.4.5 med *om notiserna om kommunen visas och öppnas* före *och vad
  som går fel*, DECISIONS #1141, och på Android från versionen efter 0.4.6 med *om notiserna om kommunen och om självstarten visas
  och öppnas*, DECISIONS #1185, och från Android 0.4.8 (110) med *om den startar av sig själv* efter *vakten är på*, DECISIONS #1193), sedan *"Slår du på Erbjud att spara
  resor under Favoriter sparas vägarna du väljer, bara i telefonen och aldrig i en säkerhetskopia. Du tar bort dem där."*
  (18/10; *"ingen spårning"* ströks, för en sparad resa är ett spår, även om det bara finns hos föraren, #616),
  raden till Betatest och Integritetspolicyn.

  ![Integritet på Android 0.4.8 med meningen om räknaren, ur introprovet 28/12](produktbok/android-integritet-1193.png)
- *Visa introduktionen igen* (iOS).
- *Om Halkvakt* — Livekartan, Om appen & vanliga frågor, *Ansvar och källor* (halkvakt.se/ansvar.html) och Press & material;
  sedan texten om var Halkvakt varnar och ansvaret (18/11, DECISIONS #899): omkring 800 vägsträckor där Trafikverket
  rapporterar väglaget, prognoserna som betavarningar, isrisk vid omkring 800 stationer, fler vägar runt Stockholm, Göteborg
  och Malmö och gatorna i Stockholms stad, att de flesta mindre vägar, kommunala gator och enskilda vägar saknas, att is utan
  regn eller snö bara varnas där den rapporterats eller mäts, och att tyst inte betyder säker väg; därefter källraden
  (#898) och versionen. Raden *mellan stationerna är vägen oövervakad* är borta.
  **Bara i testbyggen (TestFlight), från bygget efter 0.4.3 (94) när PR:en för DECISIONS #1049 är ihopslagen:** under versionen
  *SJÄLVSTARTEN* med texten *"Vad som väckte appen, om farten räckte och när vakten startade. Bara i testbyggen. Ingen position.
  Stannar i telefonen och skickas aldrig."*, självstartsloggen rad för rad (klockslag, till exempel *vaknade · staket*,
  *ingen bilfart · staket · prov 91 s · 60 lägen, 52 exakta, bästa rad 3*, *staket lagt · efter prov*, *startade · staket · prov 41 s*)
  och länken *KOPIERA LOGGEN*. Utan rader: *Inget ännu.* Ett App Store-bygge visar och sparar ingenting. Samma bygge lägger
  staketet om efter en väckning som inte startade vakten (kort #700); föraren ser det bara som en tidigare självstart.
  *Skärmbild saknas:* tas i simulatorn när macOS-löparna är lediga (Maestro).
- **Från bygget efter 0.4.3 (94), samma PR (DECISIONS #1049 punkt 5 och 6, Axel 4/12 19.04):** under *Inställningar → Start* står
  reglaget *Vaknar själv när du kör* av och låst när platsen inte är Alltid, med raden *Kräver platsen Alltid* och länken
  *ÖPPNA INSTÄLLNINGAR*, som öppnar iPhonens Inställningar för Halkvakt; raden Start säger *Manuell* (eller *Av*) samtidigt. Förut
  var reglaget grönt fast raden sa Manuell. Med Alltid är reglaget som förut, med förarens eget val. I rutan *För bästa upplevelse*
  på startsidan och i bladet bakom dess ⓘ heter länken *Öppna inställningar →* (bladet: knappen *Öppna inställningar*) och öppnar
  iPhonens Inställningar för Halkvakt när platsen Alltid saknas eller notiserna är nekade; saknas bara kommunen är länken
  *Godkänn kommundata* som förut, och har iOS aldrig frågat om notiserna leder *Gå till Inställningar* till appens flik. Avviker
  från Malins tavla Variant 2. Skärmbilder: Maestros delar del1–del4 (`*-start-undersida`, `*-ios-installningar`, `*-start`).
- **Samma bygge (DECISIONS #1049 punkt 7, Axel 4/12 19.27): frågan *Varning före resan?*** efter Malins nyare tavla. *STEG 2 AV 2*,
  rubriken *När det är halt i din kommun säger Halkvakt till*, *EXEMPEL PÅ NOTIS* (Halkvakt · 06.40 · *Gul varning för blixthalka i
  Göteborg*), rutan *"Vi sparar kommunerna där telefonen har stått de senaste 12 månaderna, kopplade till ett slumpat nummer. Halka
  är säsongsbunden, så listan följer med från en vinter till nästa. Aldrig din exakta position, och vi vet inte vem du är. Tas bort
  när du vill under Integritet."*, under den i liten text *"Vi sparar också en kod som gör att notisen hittar den här telefonen.
  Lagerlöf Labs HB ansvarar för uppgifterna."*, länken *Läs mer i vår integritetspolicy.* och knapparna *Ja, varna mig* och
  *INTE NU*. Raden om testbygget är borta. Bladet *Varningar inom din kommun* (*Det här sparar vi.*) och *Integritet → Dela min
  kommun* bär samma ord om vad som sparas. Skärmbilder: Maestros `*-2` och `*-2-b` (fragan.yaml) och `*-kommunblad`.
- **Samma bygge (DECISIONS #1054, Axel 4/12): frågan står också i App Store-bygget.** Den som laddar ner Halkvakt från App
  Store får skärm 2 och rutan *För bästa upplevelse* som TestFlight-testarna, och löftet *Din exakta position skickas aldrig till
  Halkvakt av sig själv.* står i alla byggen. Självstartsloggen under *Om Halkvakt* syns bara i TestFlight. Skärmbilderna nedan gäller
  båda byggena.

| Start utan Alltid | Start med Alltid | Rutan: Öppna inställningar | Frågan | Bladet |
| :-: | :-: | :-: | :-: | :-: |
| ![Start utan Alltid](produktbok/ios-1049-start-utan-alltid.png) | ![Start med Alltid](produktbok/ios-1049-start-med-alltid.png) | ![Rutan](produktbok/ios-1049-rutan-oppna-installningar.png) | ![Frågan](produktbok/ios-1049-fragan.png) | ![Bladet](produktbok/ios-1049-kommunbladet.png) |

*Bilderna ur Maestros del2–del4, körning 47403036187 (gröna).*

Under panelerna: *LÖFTET — Din position skickas aldrig till Halkvakt av sig själv.* Från 0.4.3 (92) står löftet inte här utan under Integritet (DECISIONS #1039).

**Planera resa på Android (21/11, kort #659, DECISIONS #943; från 0.4.1 (72)).** Under ▶ *Starta vakten* på Redo står knappen
*Planera resa*. Den öppnar **Vart ska du?**: *"Se läget längs vägen innan du åker."* och sökrutan *Sök adress eller ort*. Från 0.4.3 (28/11, inte släppt) frågas Google först när föraren har skrivit tre tecken.
Medan föraren skriver visas upp till sex förslag från Google, med raden *Google Maps* under. Ett tryck på ett förslag räknar
ut bilvägen dit från där föraren är (*"Räknar ut vägen …"*) och öppnar **Till {kommunen}**. Målet heter som kommunen det
ligger i, ur Halkvakts egen tabell, eftersom Googles namn på platsen inte får stå bredvid en karta. Skärmen är iPhones
(Förslag A): *{längd} · CA {restid}* och *KOLLA IGEN*; kortet *JUST NU* med *KOLLAT {tid}* och omdömet i en mening
(*Ingen halka längs vägen.* — förut *Lugnt hela vägen.*, DECISIONS #1046 —, *Halt på 3 ställen, först efter {ort}.*); ▶ *Starta vakten* och *ÖPPNA I GOOGLE MAPS*; när något är
halt eller har frysrisk *LÄNGS VÄGEN, I DEN ORDNING DU KÖR* med Googles karta i mörkt läge (vägen grå, en gul prick per
halksträcka, en gul ring per frysrisk), förklaringen, *KARTAN KOMMER FRÅN GOOGLE* och sträckorna, som öppnas med ett tryck;
*ÖVRIGT PÅ VÄGEN* med en rad per sort; *HALKVAKT TROR · BETA*; och sist *RESAN SPARAS INTE* och *VÄGEN KOMMER FRÅN GOOGLE*.
Under sökrutan står *NÄR DU SÖKER*: *"Det du skriver går till Google, som föreslår platser. När du väljer en plats får
Google veta var du är och vart du ska, för att räkna ut vägen. Halkvakt får inget av det: läget längs vägen räknas ut i
telefonen."* Android har inte påminnelsen före avresan, kartan Nära dig eller dra-för-att-uppdatera än. Inga skärmbilder
än: fotostudions byggen saknar kartnyckeln, och skärmarna är inte sedda på en telefon.

## Favoriter (18/10, kort #357 — steg 2 och 3)

**På iPhone från 0.4.3 (28/11, DECISIONS #982, byggt i grenen och inte släppt) heter fliken *Resor*,** och sökrutan från Planera
resa står överst i den. Överst *"Vart ska du?"* och *"Se läget längs vägen innan du åker."*, sökrutan *Sök adress eller ort* med
förslagen under, sedan *PLANERAD* (resan med avresetid, när det finns en), *DAGENS RESOR*, *DINA RESOR* och sist reglaget, som
heter *Fråga om jag vill spara resan* (*Efter en resa. Högst fem resor.*), texten *NÄR DU SÖKER* om vad Apple får veta, och
*BARA I TELEFONEN*. Utan sparade resor står *"Inga sparade resor än. …"*. Knappen *Planera resa* på startsidan byter till fliken
och ställer markören i sökrutan; raden *PLANERAD RESA* på startsidan öppnar resan i fliken; *← RESOR* leder tillbaka från en resa
och från en rapport. Skärmen *Vart ska du?* som egen sida finns inte längre. Texter som nämner fliken säger *Resor*: *"Ge den ett
namn under Resor."*, *"Du ser läget längs den under Resor."* Att spara en sökt resa och resans två lägen (DECISIONS #983) är inte
byggda än. Android har samma flik från bygget efter 0.4.3 (83) (28/11): *Resor* med sökrutan överst, den planerade resan som undersida och reglaget *Fråga om jag vill spara resan*; *Spara resan* för en sökt resa är inte byggd på Android än. Från nästa bygge (28/11, DECISIONS #983) har en planerad resa på Android de två lägena *Åker nu* och *Åker senare*, som på iPhone: i *Åker senare* väljs dag och klockslag med Androids egna väljare, reglaget *Påminn mig en kvart innan* lägger en notis (*"{målet} om en kvart"*, *"Öppna Halkvakt och se läget längs vägen."*) som öppnar resan, och raden *Planerad* under Resor och *Planerad resa* på startsidan visar resan till sex timmar efter avresan. Notisen kan komma några minuter efter tiden, eftersom Android inte får ett exakt larm utan en egen behörighet. *Ta bort resan* står längst ner. Listan är också kortad som på iPhone: lugna sträckor i följd står som en rad (*Lugnt i 42 km. Inget halt rapporterat.*), *Övrigt på vägen* är en mening (*Också längs vägen: vägarbeten (21) och fartkameror (3). Öppna en sträcka för att se vad det är.*), hinder och vilt räknas var för sig, och rutan *Halkvakt tror · beta* visas bara när beräkningen varnar. Resten av avsnittet beskriver fliken som den var till och med 0.4.2.

![Spara resan? på Redo.](produktbok/shot-10-spara-resan.png) ![Fliken Favoriter med resans läge](produktbok/shot-11-favoriter.png) ![Rapporten för en sparad resa](produktbok/shot-12-rapporten.png)

*Fotostudion (Android-emulatorn) med påhittade vägar ur kroken `fotostudio_favoriter`; läget och rapporten ur den riktiga rapportfilen och lägesfilen när bilden togs (android 39113957298). Klockslagen är emulatorns, i UTC.*

Den mittersta fliken. Överst *"Favoriter — Vägar du kör ofta. Båda hållen räknas som en."* (0.4.0) och vippan **Erbjud att spara resor**
(*Appen frågar efter resan*), **av från början**. Av: ingen väg samlas in och ingen fil skrivs — appen är som förut, och
texten säger *"Slå på, så frågar appen efter en resa om du vill spara vägen du körde. Högst fem resor."* På och inga resor:
*"Kör en resa, så frågar appen efteråt om du vill spara den."* Med resor: *DINA RESOR · 2 AV 5* och en rad per resa med
namnet och *34 KM · SPARAD 18/10*, länkarna *BYT NAMN* och *TA BORT* på varje rad (0.4.0) och *TA BORT ALLA* under, som frågar en
gång till. Med fem resor står *5 AV 5 · LISTAN ÄR FULL*. Överst, när resor väntar: *DAGENS RESOR · 2 ATT SPARA* och en panel per resa
med *34 KM · SLUTADE 07:58* (eller *DIT OCH HEM*), *SLÄNG*, fältet *t.ex. Jobbet* med *Spara*, *Förslag: Pendlingen* (väljer namnet,
sparar inte) och *"Tomt namn sparar som Resa 6/11."*; är listan full står *"Listan är full. Ta bort en resa nedan för att spara den
här."* i stället för fältet. Sist
*BARA I TELEFONEN — "Resorna sparas bara i telefonen och följer inte med i säkerhetskopian. De försvinner när du tar bort
dem eller appen."* Sparade resor står kvar i listan också om vippan slås av; den som vill bli av med dem tar bort dem.

**Hur det fungerar.** Under resan glesas positionerna till en punkt per 75 meter (motorns `Ruttinsamlare`, samma regel i
tre språk, `engine/fixtures/rutter.json`). När vakten stoppar läggs vägen i en tillfällig fil tills föraren svarat på
*Redo.* (se 01b ovan), högst ett dygn. Båda filerna ligger i telefonen och följer aldrig med i en säkerhetskopia: på iPhone under
Application Support, undantagna från iCloud-kopian; på Android i `noBackupFilesDir`, och en egen regel
(`res/xml/data_extraction_rules.xml`) stänger ute dem när appen flyttas till en ny telefon. Ingen kod som når nätet rör dem, och ingen karta ritas bakom vägen (ruttspärren i ci,
`scripts/rutterspar.ts`).

**Läget och rapporten (steg 3b på iPhone, 18/10; DECISIONS #636, #637).** Under namnet på varje rad står resans läge (FAVORITER §2): **Nytt** med ett gult märke — *2 NYA* — och det viktigaste av det nya, till exempel *Olycka på E4*; **Inget nytt** med det största som pågår — *Inget nytt · Halt väglag på E4*; eller **Lugnt** — *Inget rapporterat längs vägen just nu* (ordet *Lugnt* syns inte sedan 18/11, DECISIONS #899; läget heter så i
koden och i FAVORITER §2). Fartkamerorna och restidssträckorna i normal trafik räknas inte: de är inga händelser (en restid med fördröjning är en kö och räknas). Läget räknas om när fliken visas och när föraren drar nedåt. Ett tryck på raden öppnar **rapporten**: tillbakalänken *← FAVORITER*, resans namn och valet **Dit / Hem** — samma sparade väg åt två håll, där *Hem* är den vända, så att farorna kommer i körordning och köerna och restiderna gäller förarens håll. Sedan *JUST NU · KOLLAT 07:05* med *Läget från 07:04*, *Rapporten från 06:56* och *"Läget kan ändras under resan, och då säger rösten till."* — läget är lägesfilens tid (väglag, frysrisk och *Halkvakt tror*), rapporten rapportfilens (olyckor, vägarbeten, hinder, köer, restider och färjor), som skrivs var tionde minut (#686, B7-05); *NYTT SEDAN 16:20* (i gult, *i går 16:20* dagen efter) med det som tillkommit sedan rapporten senast öppnades; *LÄNGS VÄGEN JUST NU* med en rad per sak i viktordning, där fartkamerorna läggs samman per väg, restiderna i normal trafik till en rad och vägarbeten, hastigheter och omledningar per väg från tre; raden om det tomma — *"Inget rapporterat: vilt, färjor och SMHI-varningar."* och *"Köer mäts inte längs den här vägen."* där ingen restidssträcka går; *PROGNOSEN · KOMMER SENARE* med *"Prognosen längs vägen visas här tidigast efter domen i mars."*; och sist *Starta vakten*. Trafikverkets *Vägen avstängd* heter *Avstängning* i rapporten, med vägen när den finns (*Avstängning på E45*), och för vägarbeten, olyckor och hinder står Trafikverkets påverkan i texten — *"Drift- och underhållsarbete. Tunneln avstängd under arbetet. · ingen påverkan enligt Trafikverket · till 19 oktober"* (DECISIONS #641). Inga avstånd på raderna. Är lägesfilen 45 minuter eller äldre visas inte väglag och frysrisk, och är rapportfilen två timmar eller äldre visas inte olyckor och vilt — samma gränser som rösten — och rapporten säger det i gult. Med Betatest av, och alltid i App Store-versionen från (33), räknas frysrisken efter regn (S3) inte fram i rapporten, precis som rösten tiger om den (#679, #681).

Appen hämtar rapportfilen ur den publika hinken `favoriter` (samma fil för alla, utan fråga och utan plats; manifestets sha256 prövas, och en del som inte stämmer förkastas) och räknar rapporten i telefonen med motorns `ResansRapport`. Förra kollen per resa — när rapporten senast hämtades utan fel och vilka faror den visade — ligger i `kollen.json` bredvid rutterna, utanför säkerhetskopian, eftersom farornas id pekar på platser längs vägen. **Vägen hem känns igen:** ligger en ny resa längs en sparad, åt något håll (minst 80 % av varje inom 100 m av den andra), frågar appen inte *Spara resan?* en gång till. Misslyckas hämtningen står förra kollen kvar, så att *Nytt sedan* aldrig räknas från en kontroll som inte blev av (B7-24). **Android (steg 3c, 18/10)** gör samma sak med samma ord: rapporten öppnas en nivå ned, som inställningarnas undersidor, och tillbakaknappen leder till listan. I stället för att dra nedåt finns *KOLLA IGEN* bredvid *Dit / Hem* — appens Compose-version saknar dra-för-att-uppdatera — och läget räknas om varje gång fliken eller rapporten visas. Förra kollen ligger i `noBackupFilesDir` med rutterna.

## Tipsa en vän och Tyck till (10/11, kort #997)

*Skärmbilder följer ur fotostudion när 0.4.0 (42) är byggt. Designen: Claude Design-ytan* Tipsa en vän och Tyck till.

Sist i **Inställningar**, under etiketten *HALKVAKT*, tre rader:

- **Tipsa en vän** öppnar telefonens eget delningsark med texten *"Jag kör med Halkvakt. Den säger till med rösten om halka,
  olyckor och vilt på vägen framför mig, innan jag är där."* och länken `halkvakt.se/?r=dela`. Webbplatsen skickar vännen till
  App Store eller Google Play, och webbplatsens räknare räknar koden *dela*, så vi ser hur många som kommer via tips.
- **Tyck till** öppnar förarens egen mejlapp till **hej@halkvakt.se** med ämnet *Synpunkter på Halkvakt* och tre rader under
  en streckad linje: appens version och bygge, telefonens modell och systemets version, och *"Ingen plats och inga resor. Ta bort
  raderna om du vill."* Föraren ser allt och trycker själv på Skicka. Finns ingen mejlapp visas adressen med knappen *Kopiera adressen*.
- **Betygsätt Halkvakt** öppnar appens sida i App Store (skriv ett omdöme) eller Google Play.

På **Redo.**, efter det femte avslutade vaktpasset och bara när vakten inte kör, står kortet *FEM PASS MED VAKTEN* — *"Kör någon du
känner samma vägar?"* — *"Tipsa om Halkvakt. Du skickar bara en länk, inget om dig."* med knappen **Tipsa en vän** och länken
*INTE NU*. Båda döljer kortet för gott. Det visas aldrig samtidigt som ett kort om resorna. **Kortet visas inte just nu** (Axel
20/11, DECISIONS #920: felplacerat på startsidan), i iPhone från 0.4.1 (61) och i Android från nästa bygge. Raderna under
Inställningar står kvar.

Appen skickar ingenting själv: delningen går genom telefonens delningsark, mejlet genom förarens mejlapp och betyget genom
butiken. Integritetstexterna är oförändrade.

## Platsdelningen (iPhone, bara i TestFlight — 20/11, DECISIONS #917, #918)

Från 0.4.1 (59) frågar iPhone-appen i TestFlight om den får dela vilken kommun telefonen är i. Ett bygge från App Store frågar inte.
Skärmbilder saknas: fotostudion tar inte iPhones skärmar, och de här är inte prövade på en telefon än. Skisserna ligger på
Design-duken *Halkvakt: platsdelning och erbjudanden, skärmar*.

**Frågan** står i introduktionen från (62), som ett eget steg efter platsen (DECISIONS #921). Den som redan gått igenom
introduktionen får den som en egen skärm som täcker appen tills föraren svarat, bara med platsen på. Etiketten *Nytt i Halkvakt*, rubriken *Vill du ha en varning innan
du kör?* och texten *Då behöver vi veta vilken kommun du är i, så att vi kan säga till när det är halt där.* En panel säger vad som
gäller: *Vi sparar* din kommun, senaste läget · *Aldrig* var du kör, dina resor · *Kopplas till* ett slumpat nummer · *Tas bort* när
du vill, under Integritet. Under den: *Vi vet vilken kommun du är i, aldrig var du kör.* och *Säger du nej fungerar Halkvakt som i
dag. Testbygge: notiserna är inte påslagna än.* Knappen *Ja, dela min kommun*, och länken *Inte nu*.

**Valet om erbjudanden** kommer efter ett ja. Från (66) (DECISIONS #926): ett tryck på en varning från servern öppnar startsidan med kartan *Nära dig*, och varningen visas också med appen öppen. Ett tryck på ett erbjudande öppnar ett blad med *ERBJUDANDE FRÅN* och partnerns namn, notisens rubrik och text, raden *Halkvakt berättar inte för partnern vem du är eller var du är. Länken öppnas i din webbläsare. Du stänger av erbjudanden under Integritet.*, knappen *Visa erbjudandet* och länken *STÄNG*. Under körning öppnas inget erbjudande. Från (67) (DECISIONS #927) läggs ett erbjudande som kommer medan appen är öppen i notiscentret, utan banner; till och med (66) försvann det. Ingen skärmbild än. Från (65) (DECISIONS #924) skickar appen också notisadressen som Apple ger den, när föraren har tillåtit notiser, och *Din data* har raden *Notiser* med *Adress sparad* eller *Ingen adress sparad*. Inga notiser skickas till förare än, bara prov till en enda telefon. Från (64) (DECISIONS #923): rubriken *Vill du ha erbjudanden nära dig?*, raden *Rabatter och tips från våra partner, utvalda för där du bor.*, två rutor, *Ja tack* (*Aldrig när du kör.*) och *Nej tack* (*Bara varningar*), och under dem *Våra partner får aldrig veta vem eller var du är. Du kan ändra dig under Integritet.* Till och med (63) stod *för ditt län*, *Högst två i månaden* och en panel med tre rader. Ingen ruta är
förvald från (61) (DECISIONS #920; i (59) var *Nej tack* förvald) och *Fortsätt* väntar på valet, och en panel: *Från*
företag som betalar Halkvakt · *De får* aldrig veta vem eller var du är · *Ändra* när du vill, under Integritet. Knappen *Fortsätt*.
Först då skickas något.

**Från 0.4.3, efter (82) (DECISIONS #981 punkt 2): startsidans karta.** Kartans mitt flyttas en bit från föraren mot landets
mitt, så att Sverige fyller bilden, och föraren och den närmaste faran är kvar i bild. Kartan är högre när inget är rapporterat
nära och lägre när listan *Nära dig just nu* står under den. Ingen skärmbild än.
**Från bygget efter 0.4.3 (86), på Android (DECISIONS #997): Spara resan för en sökt resa.** Som på iPhone. På resans skärm
står knappen *Spara resan*; rutan har ett namnfält och knapparna *Spara åt båda hållen* och *Spara bara dit* (eller bara *Spara*
när telefonen inte kan ge adressen), med texten *Härifrån: {adress}. Adresserna sparas i telefonen. Vägen hämtas från Google
varje gång du öppnar resan.* Efteråt står *Sparad under Resor*. Under Resor står listan *Sökta resor · n av 5* med raderna *ÖPPNA
FÖR ATT SE LÄGET* eller *BÅDA HÅLLEN · ÖPPNA FÖR ATT SE LÄGET* och länken *Ta bort*. Med fem sparade: *Du har 5 sparade sökta
resor. Ta bort en under Resor för att spara fler.*
**Från bygget efter 0.4.3 (85), på Android (DECISIONS #995): startsidans tre lägen.** Som på iPhone. Utan plats: *Vakten
kan inte varna*, *Utan platsen vet Halkvakt inte vad som ligger framför dig.* och knappen *Öppna inställningar*. När vakten
startar själv: *Planera resa* och länken *Starta vakten nu*. Annars: *Starta vakten*, *Planera resa* och länken *Låt vakten
starta själv*. Rubriken säger det närmaste inom sex mil (*Halka 12 km bort* eller *Inget rapporterat nära dig*), och på ett
läge äldre än 45 minuter står *Gammalt läge* och *Läget kunde inte hämtas just nu. Halkvakt försöker igen.* Raden med farornas
namn och *Ingen tur än* är borta. Ingen karta på Android än.
**Från 0.4.3 (86) (DECISIONS #996), på iPhone: bannern i CarPlay.** Bannern över kartan på bilens skärm säger nu varningens
text (till exempel *Fartkamera om 500 meter.*) i stället för *Halkvakt*, och den kommer också när appen ligger öppen på
telefonen. På telefonen står varningens text som bannerns rubrik. Ingen skärmbild än.

**Från bygget efter 0.4.3 (86), på Android (DECISIONS #998): uppdateringsfrågan.** När en nyare version ligger i Google
Play visar Play sin egen ruta om att en uppdatering finns, när appen öppnas och vakten inte går. Säger föraren ja hämtas den i
bakgrunden och sätts in nästa gång appen öppnas. Rutan är Googles, inte Halkvakts. Ingen skärmbild.

**Från bygget efter 0.4.3 (86), på Android (DECISIONS #1000): kartan och Nära dig på startsidan.** Under knapparna står
Googles karta över det närmaste omkring föraren (gul prick för halka, gul ring för frysrisk, grå prick för olycka och vilt, vit
prick för föraren) med raden *Kartan kommer från Google*, och under den *Nära dig just nu* med de tre närmaste farorna och
avståndet. De visas när platsen är tillåten, läget är färskt och vakten inte går. Utan något nära står kartan ensam.

**Från bygget efter 0.4.3 (86), på Android (DECISIONS #1001): den nya introduktionen.** Som på iPhone. *Välkommen:* tre
bilder som byter av sig själva (*Varnad innan du är framme*, *En röst i bilen, inget att titta på*, *Vi varnar för*) och knappen
*Kom igång*. *Steg 1 av 2, platsen:* *Nu slår vi på vakten*, Androids platsruta, och direkt därefter skärmen *Bra. En sida till:
Alltid* (*Med Tillåt alltid startar vakten själv när du kör. Du behöver inte öppna appen före resan.*) med knappen *Fortsätt*
och länken *Inte nu, jag startar själv*; sist Androids rutor om fysisk aktivitet och enheter i närheten. Sedan *Platsen är klar*
eller *Du startar vakten själv*. *Steg 2 av 2, notiserna*, och slutskärmen *Vakten är redo*, *Redo när du startar* eller
*Nästan redo*. Under vippan *Vaknar själv när du kör* i Inställningar står *Kräver att platsen står på Tillåt alltid* när den
saknas. Skärmbilderna i introprovets artefakt; inga är inlagda i produktboken än.

**Från bygget efter 0.4.3 (86), på Android (DECISIONS #1003): notisen Kör du?** Notisen som visas när telefonen nekar en
självstart låter nu en gång i stället för var femte minut, syns på låsskärmen och försvinner tio minuter efter det senaste
försöket.

**Från nästa Android-version (DECISIONS #1162): introduktionen fortsätter där föraren slutade, och vippan frågar direkt.**
Stänger föraren appen efter platsfrågan, med *Tillåt alltid* eller bara *När du använder appen*, visas introduktionen igen
nästa gång på samma steg, i stället för att hoppas över med självstarten av. Är *Tillåt alltid* redan valt (också när Android
stängde appen medan sidan om platsen var öppen) frågar Android direkt om fysisk aktivitet och enheter i närheten, utan att
föraren trycker *Fortsätt* igen. Under *Inställningar → Start* och i rutan *För bästa upplevelse* heter knappen *Slå på
självstart* när platsen är *Alltid* men fysisk aktivitet saknas, och den visar Androids egen ruta. Telefonens inställningar
öppnas bara när Android inte längre visar rutan. *Enheter i närheten* är inget krav längre: vakten startar själv på rörelsen,
och bilens Bluetooth är en extra väg. Skärmbilderna följer med nästa körning av fotostudion.

**Från nästa Android-version (DECISIONS #1164): notisen om självstarten.** Efter uppdateringen får en telefon vars självstart är
av en notis en gång: *Halkvakt startar inte av sig själv hos dig. Tryck för att slå på.* Trycket öppnar *Inställningar → Start*.
Ingen notis när föraren själv har slagit av självstarten. Notisen *Kör du?* försvinner när vakten startar, och den visas i stället
för en start när platsen inte längre står på *Tillåt alltid*. Ingen skärmbild: notisen kommer bara efter en uppdatering.

**Från nästa Android-version efter 0.4.6 (108) (DECISIONS #1184): knappen Slå på självstart leder hela vägen.** Saknar telefonen något som
självstarten behöver heter knappen på sidan *Start*, länken i rutan *För bästa upplevelse* och knappen i bladet bakom ⓘ *Slå på självstart* så
länge Android själv frågar. Ett tryck visar Androids rutor om fysisk aktivitet och enheter i närheten, sedan förklaringen *Sista steget:
Tillåt alltid*, och *Fortsätt* öppnar Androids sida om platsen. Tillbaka i appen är vippan på. Ett nej till enheter i närheten går vidare.
Har föraren sagt nej två gånger heter knappen *Öppna Inställningar* eller *Gå till Inställningar* och öppnar telefonens sida för appen, som
förut; är allt givet där är vippan på när föraren är tillbaka i appen. Vippan *Vaknar själv när du kör* frågar om enheter i närheten högst en
gång. Notisen om självstarten visas en gång till efter den uppdateringen, också för den som fick den i 0.4.6.

**Från Android 0.4.8 (110) (DECISIONS #1198): sidan Start säger till när självstarten inte blev på.** Kommer föraren tillbaka från Androids
ruta eller sida utan det som behövs står ovanför knappen *Självstarten är inte på än. Tryck Slå på självstart igen och välj Tillåt alltid på
telefonens sida.* (eller *välj Tillåt när telefonen frågar*). Vippan *Vaknar själv när du kör* är av tills allt är givet men går att trycka
på, och leder samma väg som knappen; förut var den grå. När knappen heter *Öppna Inställningar* står stegen under den: *Tryck Öppna
Inställningar*, *Välj Behörigheter (rulla ned om det inte syns), sedan Plats*, *Välj Tillåt alltid* och *Gå tillbaka till Halkvakt*, med
*Slå på Använd exakt plats* och *Fysisk aktivitet* när de saknas. Skärmbilderna är ur introprovets rad E9, körning 52322782159 och, för
stegen, 52338726581.

![Start när föraren kom tillbaka utan att välja](produktbok/android-v2-start-inte-pa-an.png) ![Start med stegen under Öppna Inställningar](produktbok/android-v2-start-stegen.png)

**Från nästa Android-version efter 0.4.8 (110) (DECISIONS #1200): en sista notis till den som fastnat.** Tryckte föraren på notisen om
självstarten men fick den aldrig på, kommer en till efter nästa uppdatering, en gång: *Självstarten är inte på än. Tryck, så visar Halkvakt vad
som är kvar.* Trycket öppnar sidan *Start*. Den som lät den första notisen vara eller själv har slagit av självstarten får ingen.

![Den sista notisen](produktbok/android-v2-notisen-inte-pa-an.png)

**Från Android 0.4.6 (108) (DECISIONS #1169): appens vila.** När Android kan försätta appen i vila visas raden *Låt appen vara vaken.*
under *För bästa upplevelse* på startsidan och på sidan *Start*, med länken *Stäng av Pausa appaktivitet →* till Androids egen
inställning. På en Samsung visas *Samsung: låt appen vara vaken.* med *Öppna listan →* (Samsungs lista över appar som aldrig vilar)
och *Klart*, som tar bort raden. Efter en självstartad resa, när appen kan somna och föraren inte påmints på 60 dygn, kommer notisen
*Låt Halkvakt vara vaken. Annars kan telefonen söva appen, och då startar vakten inte själv. Tryck för att ändra.* Trycket öppnar
*Inställningar → Start*. Ingen skärmbild ännu: fotostudions emulator har ingen vila på, och raden syns bara där.

**Från Android 0.4.6 (108) (DECISIONS #1170): när bara reglaget är av.** Har telefonen gett allt och bara självstartens reglage är av
säger rutan på startsidan *Självstart på. Vakten startar själv.* (förut *Plats: Alltid.*), och raden *Start* i Inställningar
*Starta vakten i appen före varje körning, eller slå på självstarten så startar den själv.*

**Från Android 0.4.6 (108) (DECISIONS #1168): brytarna.** Bengt och Axel kan slå av varje ny funktion i självstarten utan ett nytt
bygge; föraren ser ingenting av brytarna. Allt är på.

**Från Android 0.4.3 (87) (DECISIONS #1005): självstarten hemma.** Vakten startar inte längre av sig själv när appen öppnas
efter en resa, och efter varje stopp, för hand eller inte, väntar självstarten fem minuter innan den får starta vakten igen.
Bilens Bluetooth startar den direkt som förut. Ingenting nytt syns på skärmen.

**Från 0.4.3 (85) (DECISIONS #991), på iPhone: rättningar efter granskningen.** Startsidan hämtar läget och platsen om när
appen kommer fram. På ett läge äldre än 45 minuter står *Gammalt läge* i stället för *Live*, rubriken *Redo.* och raden *Läget
kunde inte hämtas just nu. Halkvakt försöker igen.* Kartan *Nära dig* ritas inte medan vakten går. I läget där vakten startar
själv står länken *Starta vakten nu* under *Planera resa*. Läget *Vakten kan inte varna* syns så fort platsen är nekad. Öppnar
föraren en sparad sökt resa medan en planerad resa med påminnelse finns frågar appen först: *Du har en planerad resa. Öppnar du
den här resan tas den planerade resan och dess påminnelse bort.* Påminnelsen före avresan visas också med appen framme, och ett
tryck öppnar resan. I CarPlay säger översta raden *Vakten är på* under det närmaste, och *Stäng av vakten* är en egen rad sist.
Zonen kring en flygbana är 60 m (förut 300 m). Ingen skärmbild än.

**Från 0.4.3, efter (83) (DECISIONS #989), på iPhone: bilens skärm och provkörningen.** I CarPlay står överst det närmaste som
rubrik när vakten är på (*Frysrisk 33 km bort* eller *Inget rapporterat nära dig*) med raden *Vakten är på. Du får en varning
innan du är framme.*; ett tryck slår av eller på vakten. Under den står *Nära dig* med de tre närmaste farorna och avståndet,
*Senast sagt*, *Planerad resa* och *Dina resor*. Raden med antalet faror i filen är borta. Under Betatest (bara TestFlight) stod
*Provkörning* (borttagen 4/12, DECISIONS #1041): knappen *Provkör* spelar en påhittad resa på fem minuter förbi en halksträcka, en fartkamera och en frysrisk, med
den riktiga rösten och bannern, och visar vad som sagts. Ingenting räknas, sparas eller skickas. Ingen skärmbild än.

**Från 0.4.3, efter (82) (DECISIONS #988), på iPhone: på en flygbana talar vakten inte.** Inom 300 m från en flygbana på en
svensk flygplats med reguljär trafik säger rösten ingenting och vakten startar inte av sig själv. Inget syns på skärmen.

**Från 0.4.3, efter (82) (DECISIONS #987), på iPhone: vakten minns att telefonen inte är i en bil.** Efter två lägen i rad som
inte kan vara en bil (över 160 km/h, över 1 500 m, eller en förflyttning ingen bil hinner) tiger rösten tills telefonen har gett
två minuter av lägen som kan vara en bil. En replik som fått vänta mer än tio sekunder på ljudet sägs inte. Under Betatest stod
*Felsökning* (borttagen 4/12, DECISIONS #1041): för de tjugo senaste varningarna farten, höjden, noggrannheten, lägets ålder och hur länge rösten dröjde. Ingen
position, och inget skickas. Ingen skärmbild än.

**Från 0.4.3, på Android (DECISIONS #987, #988, #991): ej bil och flygbanorna.** Samma två regler som på
iPhone står framför motorn i Androids vakt: efter två lägen i rad som inte kan vara en bil tiger rösten tills telefonen gett två
minuter av lägen som kan vara det, och inom 60 m från en flygbanas mittlinje talar den inte. Självstarten på Android bygger på
telefonens aktivitetsigenkänning och rörs inte: ett taxande plan kan starta vakten, men den tiger på banan och i luften.
Ingenting syns på skärmen.

**Från 0.4.3, efter (81) (DECISIONS #985): en sökt resa går att spara.** Under en planerad resa står knappen *Spara resan*. Ett
tryck öppnar en ruta med namnet (adressen är förvald) och raden *Adressen sparas i telefonen. Vägen hämtas från Apple varje gång
du öppnar resan.* Sparad resa visar *Sparad under Resor*. I fliken *Resor* står listan *Sökta resor*, högst fem, med namnet och
raden *Öppna för att se läget*; ett tryck söker adressen igen och öppnar resan, och krysset tar bort den efter en fråga.
Från samma bygge (DECISIONS #986) slår appen upp adressen där föraren är när *Spara resan* trycks, och rutan har knapparna *Spara
åt båda hållen* och *Spara bara dit*. En resa åt båda hållen har raden *Båda hållen · Öppna för att se läget*, och den som står
vid målet får vägen tillbaka. Ett tryck på fliken *Resor* medan den visas går hem till listan. Avståndet på startsidan står utan
decimal från en mil (*Frysrisk 40 km bort*), i båda apparna. Texten
*När du söker* säger att Apple får veta var du är och vart du ska också när en sparad sökt resa öppnas. Ingen skärmbild än.

**Från 0.4.3, efter (81) (DECISIONS #979, #980): frågan till den som redan har appen är ett blad, och valet om erbjudanden är
borta.** Skärmen som täckte appen finns inte längre. Första gången appen öppnas efter uppdateringen, med platsen på, kommer ett
blad över startsidan med etiketten *Nytt i Halkvakt* och samma innehåll som introduktionens fråga: rubriken *Vill du ha en varning
innan du kör?*, ett exempel på notisen, tre rader om vad som sparas, knappen *Ja, varna mig* och länken *Inte nu*. Bladet kommer
av sig självt en gång. Den som har appen i bakgrunden och inte öppnar den får i stället en notis när en resa är slut, en gång:
*Nytt i Halkvakt. Vill du ha en varning innan du kör, när det är halt i din kommun? Tryck för att välja.* Ett tryck öppnar bladet.
Efter ett ja frågar iOS om notiser. Den som har nekat notiser får läget *Notiserna är avstängda* med knappen *Öppna
Inställningar*. Är varningen på säger bladet *Varningen före resan är på* och att den stängs av med *Radera min data*.
På startsidan står raden *Varning före resan* under knapparna, med läget *Nytt*, *På*, *Av* eller *Av · notiser avstängda*; ett
tryck öppnar bladet. Raden visas inte utan plats. Steget *Vill du ha erbjudanden nära dig?* och växlaren *Erbjudanden* under Din
data är borta, och ett ja till erbjudanden från ett tidigare testbygge nollas. Meningen under Din data är *Din exakta position
skickas inte till Halkvakt.* Allt detta gäller bara TestFlight; ett bygge från App Store frågar inte. Ingen skärmbild än.

**Från 0.4.3 (89) på iPhone (DECISIONS #1032, Malins tavla Variant 2; Axel 3/12: *"Detta är så vi vill att iOS ska se ut"*): varningarna
inom kommunen efter introduktionen.** Bara i TestFlight, som resten av platsdelningen. Tre saker hålls isär: om notiser är tillåtna
i telefonen, om kommunen delas, och reglaget *Varningar inom kommunen*. En varning om kommunen skickas bara när alla tre är på.
- **Startsidan** har rutan *FÖR BÄSTA UPPLEVELSE* mellan knapparna och kartan, med gul ram och ett ⓘ, i stället för raden *Varning
  före resan*. Den har en rad per sak som saknas: *Plats: Alltid. Vakten startar själv.*, *Notiser på. Varningar på skärmen.* och
  *Dela din kommun. Varningar inom kommunen.* Saknas bara kommunen heter länken *Godkänn kommundata →* och öppnar bladet nedan;
  annars heter den *Gå till Inställningar →* och byter till fliken Inställningar. Saknas inget visas ingen ruta. Raden om kommunen
  finns bara i TestFlight; rutan med platsen och notiserna finns i alla byggen. Under rubriken står *Vakten startar själv när du
  kör.* (förut *vaknar själv*).
- **Bladet *Varningar inom din kommun*** (bakom ⓘ och länken när bara kommunen saknas, bakom reglagen nedan, och en gång av sig
  självt för den som redan har appen): *Därför är det bra. Du får veta om större varningar där du bor och kör, till exempel gul
  varning för blixthalka i Göteborg, även när vakten inte är på.* · *Det här sparar vi.
  Kommun sparas när vakten startar, samt kommuner man kör mellan, kopplat till ett slumpat nummer. Aldrig din exakta position.* ·
  *Så skyddas det. Inget konto och inget namn. Uppgifterna raderas om du
  inte använder appen på 12 månader, och du kan radera dem själv under Integritet.* Under dem, i liten text och inte på tavlan:
  *Vi sparar kommunerna du varit i de senaste 12 månaderna och en kod som gör att notisen hittar den här telefonen. Halka är säsongsbunden. Med 90 dagar töms listan under sommaren, och nästa vinter vet appen inte längre var du brukar köra. Med 12 månader följer listan med från en vinter till nästa. Lagerlöf Labs
  HB ansvarar för uppgifterna.* Knappen *Godkänn kommundata* och länken *INTE NU*. Är notiserna inte tillåtna heter knappen *Godkänn och slå på notiser*: har iOS aldrig frågat visas iOS egen ruta, och
  är notiserna avstängda står *Nästa steg öppnar iPhonens Inställningar. Där slår du på notiser.* under knappen. Efter ett ja står
  kvittot *Klart. Varningar inom kommunen är på.* en kort stund ovanför flikraden (från (92), DECISIONS #1039; i (89) där rutan stod). *Inte nu* ändrar ingenting för den som redan svarat.
- **Utan plats** har startsidans ruta om den avstängda platsen ett ⓘ, som öppnar bladet *Därför behövs platsen*: *"Halkvakt jämför
  var du är med varningarna på vägen framför dig. Utan platsen vet appen inte vad som ligger framför dig och kan inte varna."* och
  *"Välj Alltid, så startar vakten dessutom själv när du kör. Din exakta position skickas aldrig till Halkvakt."* Under
  Inställningar står då *Start · AV* med *Platsen är avstängd för Halkvakt. Vakten kan inte varna.*, *Varningar inom kommunen* med
  *Kräver att platsen är på.* och *Under resans gång* med *Aktiveras när du delar platsen.*
- **Bladen bakom ⓘ när mer saknas:** *Vakten startar själv* (bara platsen Alltid saknas), *Självstart och notiser* (platsen och
  notiserna, med ett tredje stycke *Notiser inom kommunen* när kommunen också saknas), *Självstart och kommundata* (platsen och
  kommunen) och *Två sorters notiser* (självstarten är på och notiserna saknas: *1. Under resans gång* och *2. Inom din kommun*). Knappen *Gå till Inställningar* byter
  till fliken Inställningar, och länken *STÄNG* stänger.
- **Inställningar:** raden *Start* visar *AUTOMATISK* med texten *Vakten känner av när du kör och startar själv.*, eller *MANUELL*
  med gul text *Starta vakten i appen före varje körning. Välj Alltid för platsen så startar den själv.* Under etiketten *NOTISER*
  står två reglage. *Varningar inom kommunen*: på med *Notiser om större varningar inom kommunen.*; stängt av föraren med *Av. Din
  kommun delas fortfarande, ändra under Integritet.* (ett tryck slår på direkt); utan delad kommun med *Kräver att du delar din
  kommun. Tryck för att läsa mer och godkänna.* (ett tryck öppnar bladet, aldrig Integritet); med notiserna avstängda i telefonen
  med gul text *Av i iPhonens inställningar. Reglaget öppnar inställningar.* *Under resans gång*: *För alla aktiva varningar.*, eller
  samma gula text. iOS låter inte appen slå på eller av notiser, så det reglaget öppnar iPhonens Inställningar åt båda hållen; har
  iOS aldrig frågat visas iOS egen ruta. Raden *Integritet* har texten *Kommundata, vad som sparas och Radera min data.* och värdet
  *KOMMUNDATA PÅ* när kommunen delas.
- **Integritet:** under *KOMMUNDATA* står
  reglaget *Dela min kommun* med texten *Kommun sparas när vakten startar, samt kommuner man kör mellan, kopplat till
  ett slumpat nummer. Ger notiser om större varningar i din kommun.* På öppnar bladet; av raderar raden hos oss direkt, som *Radera
  min data*, och då släcks också *Varningar inom kommunen*. Länken *Visa frågan igen* under *Din data* är borta.
- Ingen skärmbild än: fotostudion tar inte iPhones skärmar, och Maestros flöde `fragan` tar bilder av rutan, bladet och reglagen.

**Din data** står under Inställningar → Integritet. För den som sagt ja: kommunen, när raden skickades, växlaren *Erbjudanden*, det
slumpade numret och knappen *Radera min data*. Går servern inte att nå står det *Det gick inte att nå servern. Inget är raderat.*
För den som sagt nej: *Du delar inte din kommun. Inget om den här telefonens plats är sparat hos oss.* och länken *Visa frågan igen*.

**Orden i testbygget:** på Redo, i introduktionen och under Integritet står *Din exakta position skickas aldrig till Halkvakt av sig
själv.* Under Integritet stod från (60) också *Två undantag, bara om du själv säger ja: betatestet, och platsdelningen, som sparar
vilken kommun du är i.* App Store-bygget och Android bär den gamla meningen tills platsdelningen släpps.

## Första gången — introduktionen (iOS)

> **4/12 2026 (DECISIONS #1046), från 0.4.3 (94):** välkomsten har **fyra** bilder; den fjärde, *Du kör, du bedömer väglaget*, bär
> ansvaret som stod under den första (*Halkvakt är ett stöd, inte en garanti. Den säger till när vi vet något om vägen framför dig.*,
> *Trafikverkets rapporter*, *Vägväderstationer*, *Tyst är inte samma som fritt*). Bilderna byts efter 6,5 s, och ett tryck på
> bildens vänstra tredjedel går tillbaka. Rutan *För bästa upplevelse* fälls ihop med ^ till en rad och öppnas med ett tryck på
> raden; valet sparas. Under kartan står raden *Du kör, du bedömer väglaget · Halkvakt är ett stöd, inte en garanti*. Planera resa
> säger *Ingen halka längs vägen.* och, med andra händelser längs vägen, *Andra händelser längs vägen står nedan.* Sökningen ställer
> förslag som börjar med det föraren skrev, med å, ä och ö, först (*Åre* före *Arendal*).
>
> **Från bygget efter 0.4.3 (94) (DECISIONS #1050, kort #701):** *Planera resa* visar först upp till tre svenska tätorter ur appens
> egen lista som börjar med det föraren skrev, med raden *{kommun} kommun, Sverige* under (*Åre* · *Åre kommun, Sverige*), och sedan
> Apples förslag. Bär frågan å, ä eller ö tas Apples förslag bort som bara liknar den vikta stavningen (*Arendal*, *Arezzo* för
> *Åre*). Apple söker bara i Sverige från iOS 18, och Apples rader står på svenska (*Sverige*, inte *Sweden*). Skärmbilder: Maestros
> del4, körning 47396690894: *Åre* ger Åre · *Åre kommun, Sverige* först, utan Arendal och Arezzo.
>
> | Åre | Örebro |
> | :-: | :-: |
> | ![Åre](produktbok/ios-1050-sok-are.png) | ![Örebro](produktbok/ios-1050-sok-orebro.png) |

| 0a | 0d | Rutan öppen (^) | Rutan hopfälld | Bladet bakom raden |
|---|---|---|---|---|
| ![0a](produktbok/ios-1046-valkomst-0a.png) | ![0d](produktbok/ios-1046-valkomst-0d.png) | ![Rutan](produktbok/ios-1046-startsidan-rutan.png) | ![Hopfälld](produktbok/ios-1046-rutan-hopfalld.png) | ![Bladet](produktbok/ios-1046-bedomer-bladet.png) |

*(0.4.3 (94) i simulatorn: Maestro 47369054063 del1 och 47382108369 del4, 4/12.)*

> Från 0.4.3 (94) (DECISIONS #1041) säger Integritet *Ett undantag, bara om du själv säger ja: platsdelningen, som sparar vilken
> kommun du är i.*, och frågan och bladet säger 12 månader med skälet: *Halka är säsongsbunden. Med 90 dagar töms listan under sommaren, och nästa vinter vet appen inte längre var du brukar köra. Med 12 månader följer listan med från en vinter till nästa.*

Ombyggd 13/11 (DECISIONS #851) och 28/11 (DECISIONS #979, byggd i grenen för 0.4.3, inte släppt): en välkomst i tre bilder,
platsen, notiserna och en slutskärm. Överst till höger står var du är: *VÄLKOMMEN*, *STEG 1 AV 2*, *STEG 2 AV 2* och *KLART*, med
gult ljus tills platsen är *Alltid*, sedan grönt. Varje steg har en knapp nederst, och ibland en länk under den. Före varje ruta
från iOS om platsen står vilken knapp du ska välja, och varje svar har sitt eget läge. Allt går att ändra senare i
Inställningar, och introduktionen kan visas igen därifrån.

**I TestFlight ett steg efter platsen (DECISIONS #921, #979):** frågan om varningen före resan, en skärm. *"Vill du ha en varning
innan du kör?"*, *"När det är halt där du brukar köra säger Halkvakt till före resan."*, under *EXEMPEL PÅ NOTIS* en notis som den ser
ut på låsskärmen (*"Risk för halka i din kommun i morse. Kör försiktigt."*) och tre rader med bock (från 0.4.3 (87), DECISIONS
#1031): *Vi sparar vilka kommuner du varit i de senaste 12 månaderna, ett slumpat nummer och en kod som gör att notisen hittar den här
telefonen*, *Din exakta position skickas aldrig till Halkvakt av sig själv. Vi vet inte vem du är* och
*Tas bort när du vill under Integritet, eller när du inte har använt appen på 12 månader*. Under dem *Testbygge: notiserna är inte
påslagna än.* och *"Lagerlöf Labs HB ansvarar för uppgifterna. De används till varningen före resan och till statistik per kommun.
Säger du nej fungerar Halkvakt som i dag."* med länken *Läs mer i vår integritetspolicy*. Den som sa ja i ett äldre testbygge får
frågan igen en gång, som ett blad över startsidan, eftersom den nu gäller en lista över kommuner. Under *Din data* står listan,
en rad per kommun med *Senast* och dagen. Knappen
*Ja, varna mig* sparar svaret och öppnar iOS ruta om notiser; länken *INTE NU* går till steget Notiserna. Steget om erbjudanden
finns inte längre i introduktionen. Orden är utkast tills Harald har läst dem. På slutskärmen står raden *Varning
före resan* med *PÅ* eller *AV*. Den som inte har platsen på får inte steget. Skärmen för den som redan har appen (under
*Platsdelningen* ovan) är inte ändrad än.

**Från 0.4.3 (87) på iPhone (DECISIONS #1031, Axels och Malins genomgång 2/12).** Stegen nedan gäller med de här ändringarna:
- *Välkommen* har tre nya bilder. *"Hör om halkan innan du är där"*: det gula kortet (*HALKVAKT VARNAR*, *OM 30 S*, *"Risk för halka
  på väg 40 framför dig."*) och tre numrerade rader, *Rösten och en notis*, *Du väljer vad vi varnar för* med de fem ikonerna, och
  *Ungefär 30 sekunder innan*. *"Planera resan, eller bara kör"*: *FÖRE RESAN, Planera resan* med ett kort *Till Umeå, 3 VARNINGAR*,
  och *NÄR DU KÖR, Vakten startar själv* med tre rutor, *Du sätter dig i bilen*, *Kör i bilfart en stund*, *Vakten är igång*.
  *"Så får du ut mest av Halkvakt"*: *Platsen: Alltid*, *Notiser*, *Din kommun* (bara där frågan om varningen före resan ställs)
  och *Ljudet på*.
- Under bilderna står rutan *Ett stöd, inte en garanti*: *"Varningarna bygger på Trafikverkets rapporter om väglag, olyckor och vilt,
  och på vägväderstationer som mäter hur kall vägbanan är. På mindre vägar och mellan stationerna kan Halkvakt vara tyst. Tyst
  betyder inte att vägen är fri från halka, så kör alltid efter väglaget."*
- *Platsen, inte frågad:* raden om sparade resor står inte längre här.
- *Platsen, När appen används:* *"Halkvakt varnar precis som vanligt, men kan inte starta av sig själv. Du måste komma ihåg att
  starta vakten före varje körning."* Under *FÖRE VARJE KÖRNING*: *Öppna Halkvakt* och *Tryck Starta vakten*. Under *VILL DU SLIPPA
  KOMMA IHÅG?*: *Ändra platsen till Alltid*.
- *Slutskärmen:* *Vakten är redo* (*"Du behöver inte göra något mer. Kör som vanligt, så säger Halkvakt till."*) eller *Redo när du
  startar* (*"Vakten startar inte av sig själv."*). Under *DET HÄR HAR DU NU* står det som är på: *Vakten startar själv*, *Varnar
  för allt på vägen* (bara med alla fem varningarna på, annars *Varnar för N av 5 slags faror*), *Säger till före resan* och *Syns
  och hörs*. Under *DET HÄR GÖR DU SJÄLV*: *Starta vakten före varje körning*. Under *DET HÄR ÄR AV* står det som är avslaget i en rad.
- Skärmbilderna nedan är från (86) tills fotostudion har kört på (87).

**Från 0.4.3 (92) på iPhone (DECISIONS #1039, felen Maestro visade mot tavlan 4/12 och Axels fyra svar).** Utöver ändringarna nedan:
- *Texten radbryts.* I (89) klipptes text med tre punkter på de flesta skärmar i introduktionen (*Få varningar under kör…*, *Se
  varningen på skärm…*, ingressen på *Nu slår vi på vakten*, raderna i den tredje välkomstbilden, *vilt och frysri…* på
  slutskärmen). Nu tar texten de rader den behöver, och sidan rullar när den inte ryms. Exemplets banner i notissteget får två rader.
- *Orden om iOS knappar* är de iOS 26 visar: raderna säger *Tillåt medan appen används* (*VÄLJ DEN*) och *Behåll Bara medan den
  används*; förut *Tillåt när appen används* och *Behåll Endast när appen används*.
- *Skärmen Platsen är klar är borta.* Efter *Ändra till Tillåt alltid* i iOS ruta kommer frågan om varningen före resan direkt,
  som på tavlan. Den som visar introduktionen igen med platsen redan på Alltid går från välkomsten direkt till nästa steg.
- *Bakom iOS ruta om Alltid* står *Bra. En ruta till: Alltid* kvar tills föraren har svarat. I (89) byttes sidan till *Du startar
  vakten* efter en och en halv sekund, bakom rutan.
- *Startsidan:* länken *LÅT VAKTEN STARTA SJÄLV* under knapparna är borta (ändrar DECISIONS #981); rutan *För bästa upplevelse*
  säger samma sak. *Kvittot* *Klart. Varningar inom kommunen är på.* står ovanför flikraden, inte där rutan stod. *Utan plats*
  är *Öppna Inställningar* en liten gul knapp, och kartans förklaring visar inte *DU* när ingen position finns.
- *Inställningar* har märket och *HALKVAKT* överst, som startsidan, och *LÖFTET* står inte längre sist på sidan; det står under
  Integritet. *Integritet* visas utan flikrad; länken *← INSTÄLLNINGAR* överst leder tillbaka.
- *Notiser från servern medan vakten går:* med appen framme visas ingen, som på Android. Med appen i bakgrunden visar iOS notisen
  själv; det går inte att ändra utan ett särskilt tillstånd från Apple (kort #697).
- Skärmbilderna är Maestros ur simulatorn (körningarna står i STATUS 4/12); fotostudion har inte kört på (92).

**Från 0.4.3 (89) på iPhone (DECISIONS #1032, Malins tavla Variant 2; Axel 3/12: *"Detta är så vi vill att iOS ska se ut"*): varningarna
inom kommunen efter introduktionen.** Bara i TestFlight, som resten av platsdelningen. Tre saker hålls isär: om notiser är tillåtna
i telefonen, om kommunen delas, och reglaget *Varningar inom kommunen*. En varning om kommunen skickas bara när alla tre är på.
- **Startsidan** har rutan *FÖR BÄSTA UPPLEVELSE* mellan knapparna och kartan, med gul ram och ett ⓘ, i stället för raden *Varning
  före resan*. Den har en rad per sak som saknas: *Plats: Alltid. Vakten startar själv.*, *Notiser på. Varningar på skärmen.* och
  *Dela din kommun. Varningar inom kommunen.* Saknas bara kommunen heter länken *Godkänn kommundata →* och öppnar bladet nedan;
  annars heter den *Gå till Inställningar →* och byter till fliken Inställningar. Saknas inget visas ingen ruta. Raden om kommunen
  finns bara i TestFlight; rutan med platsen och notiserna finns i alla byggen. Under rubriken står *Vakten startar själv när du
  kör.* (förut *vaknar själv*).
- **Bladet *Varningar inom din kommun*** (bakom ⓘ och länken när bara kommunen saknas, bakom reglagen nedan, och en gång av sig
  självt för den som redan har appen): *Därför är det bra. Du får veta om större varningar där du bor och kör, till exempel gul
  varning för blixthalka i Göteborg, även när vakten inte är på.* · *Det här sparar vi.
  Kommun sparas när vakten startar, samt kommuner man kör mellan, kopplat till ett slumpat nummer. Aldrig din exakta position.* ·
  *Så skyddas det. Inget konto och inget namn. Uppgifterna raderas om du
  inte använder appen på 12 månader, och du kan radera dem själv under Integritet.* Under dem, i liten text och inte på tavlan:
  *Vi sparar kommunerna du varit i de senaste 12 månaderna och en kod som gör att notisen hittar den här telefonen. Halka är säsongsbunden. Med 90 dagar töms listan under sommaren, och nästa vinter vet appen inte längre var du brukar köra. Med 12 månader följer listan med från en vinter till nästa. Lagerlöf Labs
  HB ansvarar för uppgifterna.* Knappen *Godkänn kommundata* och länken *INTE NU*. Är notiserna inte tillåtna heter knappen *Godkänn och slå på notiser*: har iOS aldrig frågat visas iOS egen ruta, och
  är notiserna avstängda står *Nästa steg öppnar iPhonens Inställningar. Där slår du på notiser.* under knappen. Efter ett ja står
  kvittot *Klart. Varningar inom kommunen är på.* en kort stund ovanför flikraden (från (92), DECISIONS #1039; i (89) där rutan stod). *Inte nu* ändrar ingenting för den som redan svarat.
- **Utan plats** har startsidans ruta om den avstängda platsen ett ⓘ, som öppnar bladet *Därför behövs platsen*: *"Halkvakt jämför
  var du är med varningarna på vägen framför dig. Utan platsen vet appen inte vad som ligger framför dig och kan inte varna."* och
  *"Välj Alltid, så startar vakten dessutom själv när du kör. Din exakta position skickas aldrig till Halkvakt."* Under
  Inställningar står då *Start · AV* med *Platsen är avstängd för Halkvakt. Vakten kan inte varna.*, *Varningar inom kommunen* med
  *Kräver att platsen är på.* och *Under resans gång* med *Aktiveras när du delar platsen.*
- **Bladen bakom ⓘ när mer saknas:** *Vakten startar själv* (bara platsen Alltid saknas), *Självstart och notiser* (platsen och
  notiserna, med ett tredje stycke *Notiser inom kommunen* när kommunen också saknas), *Självstart och kommundata* (platsen och
  kommunen) och *Två sorters notiser* (självstarten är på och notiserna saknas: *1. Under resans gång* och *2. Inom din kommun*). Knappen *Gå till Inställningar* byter
  till fliken Inställningar, och länken *STÄNG* stänger.
- **Inställningar:** raden *Start* visar *AUTOMATISK* med texten *Vakten känner av när du kör och startar själv.*, eller *MANUELL*
  med gul text *Starta vakten i appen före varje körning. Välj Alltid för platsen så startar den själv.* Under etiketten *NOTISER*
  står två reglage. *Varningar inom kommunen*: på med *Notiser om större varningar inom kommunen.*; stängt av föraren med *Av. Din
  kommun delas fortfarande, ändra under Integritet.* (ett tryck slår på direkt); utan delad kommun med *Kräver att du delar din
  kommun. Tryck för att läsa mer och godkänna.* (ett tryck öppnar bladet, aldrig Integritet); med notiserna avstängda i telefonen
  med gul text *Av i iPhonens inställningar. Reglaget öppnar inställningar.* *Under resans gång*: *För alla aktiva varningar.*, eller
  samma gula text. iOS låter inte appen slå på eller av notiser, så det reglaget öppnar iPhonens Inställningar åt båda hållen; har
  iOS aldrig frågat visas iOS egen ruta. Raden *Integritet* har texten *Kommundata, vad som sparas och Radera min data.* och värdet
  *KOMMUNDATA PÅ* när kommunen delas.
- **Integritet:** under *KOMMUNDATA* står
  reglaget *Dela min kommun* med texten *Kommun sparas när vakten startar, samt kommuner man kör mellan, kopplat till
  ett slumpat nummer. Ger notiser om större varningar i din kommun.* På öppnar bladet; av raderar raden hos oss direkt, som *Radera
  min data*, och då släcks också *Varningar inom kommunen*. Länken *Visa frågan igen* under *Din data* är borta.
- Ingen skärmbild än: fotostudion tar inte iPhones skärmar, och Maestros flöde `fragan` tar bilder av rutan, bladet och reglagen.

**Din data** står under Inställningar → Integritet. För den som sagt ja: kommunen, när raden skickades, växlaren *Erbjudanden*, det
slumpade numret och knappen *Radera min data*. Går servern inte att nå står det *Det gick inte att nå servern. Inget är raderat.*
För den som sagt nej: *Du delar inte din kommun. Inget om den här telefonens plats är sparat hos oss.* och länken *Visa frågan igen*.

**Orden i testbygget:** på Redo, i introduktionen och under Integritet står *Din exakta position skickas aldrig till Halkvakt av sig
själv.* Under Integritet stod från (60) också *Två undantag, bara om du själv säger ja: betatestet, och platsdelningen, som sparar
vilken kommun du är i.* App Store-bygget och Android bär den gamla meningen tills platsdelningen släpps.

## Första gången — introduktionen (iOS)

> Från 0.4.3 (94) (DECISIONS #1041) säger Integritet *Ett undantag, bara om du själv säger ja: platsdelningen, som sparar vilken
> kommun du är i.*, och frågan och bladet säger 12 månader med skälet: *Halka är säsongsbunden. Med 90 dagar töms listan under sommaren, och nästa vinter vet appen inte längre var du brukar köra. Med 12 månader följer listan med från en vinter till nästa.*

Ombyggd 13/11 (DECISIONS #851) och 28/11 (DECISIONS #979, byggd i grenen för 0.4.3, inte släppt): en välkomst i tre bilder,
platsen, notiserna och en slutskärm. Överst till höger står var du är: *VÄLKOMMEN*, *STEG 1 AV 2*, *STEG 2 AV 2* och *KLART*, med
gult ljus tills platsen är *Alltid*, sedan grönt. Varje steg har en knapp nederst, och ibland en länk under den. Före varje ruta
från iOS om platsen står vilken knapp du ska välja, och varje svar har sitt eget läge. Allt går att ändra senare i
Inställningar, och introduktionen kan visas igen därifrån.

**I TestFlight ett steg efter platsen (DECISIONS #921, #979):** frågan om varningen före resan, en skärm. *"Vill du ha en varning
innan du kör?"*, *"När det är halt där du brukar köra säger Halkvakt till före resan."*, under *EXEMPEL PÅ NOTIS* en notis som den ser
ut på låsskärmen (*"Risk för halka i din kommun i morse. Kör försiktigt."*) och tre rader med bock (från 0.4.3 (87), DECISIONS
#1031): *Vi sparar vilka kommuner du varit i de senaste 12 månaderna, ett slumpat nummer och en kod som gör att notisen hittar den här
telefonen*, *Din exakta position skickas aldrig till Halkvakt av sig själv. Vi vet inte vem du är* och
*Tas bort när du vill under Integritet, eller när du inte har använt appen på 12 månader*. Under dem *Testbygge: notiserna är inte
påslagna än.* och *"Lagerlöf Labs HB ansvarar för uppgifterna. De används till varningen före resan och till statistik per kommun.
Säger du nej fungerar Halkvakt som i dag."* med länken *Läs mer i vår integritetspolicy*. Den som sa ja i ett äldre testbygge får
frågan igen en gång, som ett blad över startsidan, eftersom den nu gäller en lista över kommuner. Under *Din data* står listan,
en rad per kommun med *Senast* och dagen. Knappen
*Ja, varna mig* sparar svaret och öppnar iOS ruta om notiser; länken *INTE NU* går till steget Notiserna. Steget om erbjudanden
finns inte längre i introduktionen. Orden är utkast tills Harald har läst dem. På slutskärmen står raden *Varning
före resan* med *PÅ* eller *AV*. Den som inte har platsen på får inte steget. Skärmen för den som redan har appen (under
*Platsdelningen* ovan) är inte ändrad än.

**Från 0.4.3 (87) på iPhone (DECISIONS #1031, Axels och Malins genomgång 2/12).** Stegen nedan gäller med de här ändringarna:
- *Välkommen* har tre nya bilder. *"Hör om halkan innan du är där"*: det gula kortet (*HALKVAKT VARNAR*, *OM 30 S*, *"Risk för halka
  på väg 40 framför dig."*) och tre numrerade rader, *Rösten och en notis*, *Du väljer vad vi varnar för* med de fem ikonerna, och
  *Ungefär 30 sekunder innan*. *"Planera resan, eller bara kör"*: *FÖRE RESAN, Planera resan* med ett kort *Till Umeå, 3 VARNINGAR*,
  och *NÄR DU KÖR, Vakten startar själv* med tre rutor, *Du sätter dig i bilen*, *Kör i bilfart en stund*, *Vakten är igång*.
  *"Så får du ut mest av Halkvakt"*: *Platsen: Alltid*, *Notiser*, *Din kommun* (bara där frågan om varningen före resan ställs)
  och *Ljudet på*.
- Under bilderna står rutan *Ett stöd, inte en garanti*: *"Varningarna bygger på Trafikverkets rapporter om väglag, olyckor och vilt,
  och på vägväderstationer som mäter hur kall vägbanan är. På mindre vägar och mellan stationerna kan Halkvakt vara tyst. Tyst
  betyder inte att vägen är fri från halka, så kör alltid efter väglaget."*
- *Platsen, inte frågad:* raden om sparade resor står inte längre här.
- *Platsen, När appen används:* *"Halkvakt varnar precis som vanligt, men kan inte starta av sig själv. Du måste komma ihåg att
  starta vakten före varje körning."* Under *FÖRE VARJE KÖRNING*: *Öppna Halkvakt* och *Tryck Starta vakten*. Under *VILL DU SLIPPA
  KOMMA IHÅG?*: *Ändra platsen till Alltid*.
- *Slutskärmen:* *Vakten är redo* (*"Du behöver inte göra något mer. Kör som vanligt, så säger Halkvakt till."*) eller *Redo när du
  startar* (*"Vakten startar inte av sig själv."*). Under *DET HÄR HAR DU NU* står det som är på: *Vakten startar själv*, *Varnar
  för allt på vägen* (bara med alla fem varningarna på, annars *Varnar för N av 5 slags faror*), *Säger till före resan* och *Syns
  och hörs*. Under *DET HÄR GÖR DU SJÄLV*: *Starta vakten före varje körning*. Under *DET HÄR ÄR AV* står det som är avslaget i en rad.
- Skärmbilderna nedan är från (86) tills fotostudion har kört på (87).

**Från 0.4.3 (90) på iPhone (DECISIONS #1039, felen Maestro visade mot tavlan 4/12).** Utöver ändringarna nedan:
- *Texten radbryts.* I (89) klipptes text med tre punkter på de flesta skärmar i introduktionen (*Få varningar under kör…*, *Se
  varningen på skärm…*, ingressen på *Nu slår vi på vakten*, raderna i den tredje välkomstbilden, *vilt och frysri…* på
  slutskärmen). Nu tar texten de rader den behöver, och sidan rullar när den inte ryms. Exemplets banner i notissteget får två rader.
- *Skärmen Platsen är klar är borta.* Efter *Ändra till Tillåt alltid* i iOS ruta kommer frågan om varningen före resan direkt,
  som på tavlan. Den som visar introduktionen igen med platsen redan på Alltid går från välkomsten direkt till nästa steg.
- *Bakom iOS ruta om Alltid* står *Bra. En ruta till: Alltid* kvar tills föraren har svarat. I (89) byttes sidan till *Du startar
  vakten* efter en och en halv sekund, bakom rutan.
- *Kvittot* *Klart. Varningar inom kommunen är på.* står ovanför flikraden på startsidan, inte där rutan stod.
- *Integritet* visas utan flikrad; länken *← INSTÄLLNINGAR* överst leder tillbaka.
- *Inställningar* har märket och *HALKVAKT* överst, som startsidan.
- *Startsidan utan plats:* *Öppna Inställningar* är en liten gul knapp, och kartans förklaring visar inte *DU* när ingen position finns.
- Inte ändrat, väntar på Axels ord: orden om iOS knappar (*Tillåt när appen används*, *Behåll Endast när appen används*; iOS 26
  säger *Tillåt medan appen används* och *Behåll Bara medan den används*), länken *LÅT VAKTEN STARTA SJÄLV*, *Löftet* sist under
  Inställningar, och om en notis från servern ska visas medan vakten går.
- Skärmbilderna är Maestros ur simulatorn (körningen står i STATUS 4/12); fotostudion har inte kört på (90).

**Från 0.4.3 (89) på iPhone (DECISIONS #1032, Malins tavla Variant 2).** Stegen gäller med de här ändringarna:
- *Välkommen:* rutan *Ett stöd, inte en garanti* står i den första bilden och inte under alla tre. Tredje raden där slutar
  *"…innan du är framme vid varningen."* I den andra bilden: *"Slipp tänka på att starta appen. Vakten startar av sig själv om du
  har platsdelning Alltid."* och rutorna *Du kör från parkeringen*, *Bilen når 30 km/h*, *Vakten startar själv*. I den tredje:
  *Din kommun*, *"Få veta när det är halt där du bor, innan du åker."*
- *Platsen, När appen används:* rubriken *Du startar vakten*, *"Halkvakt varnar precis som vanligt, men kan inte starta av sig
  själv. Du måste komma ihåg att öppna appen och starta vakten själv innan du börjar köra."*, och en ruta med gul kant: *Låt vakten
  starta själv*, *Ändra platsen till Alltid i iPhonens Inställningar:*, *Tryck Öppna Inställningar*, *Välj Plats*, *Välj Alltid
  och gå tillbaka*. Knappen *Öppna Inställningar* och länken *FORTSÄTT UTAN ALLTID*. Den som kommer tillbaka med Alltid går
  vidare till frågan.
- *Frågan:* rubriken *Få en varning innan du kör*, *"När det är halt i din kommun säger Halkvakt till före resan."*, notisen
  *"Gul varning för blixthalka i Göteborg"* och två rader: *Kommun sparas när vakten startar, samt kommuner man kör mellan, kopplat
  till ett slumpat nummer. Aldrig din exakta position, och vi vet inte vem du är.* och *Tas bort när du vill under Integritet,
  eller när du inte har använt appen på 12 månader*. Under dem *Testbygge: notiserna är inte påslagna än.*, en rad som inte står på
  tavlan (*Vi sparar kommunerna du varit i de senaste 12 månaderna och en kod som gör att notisen hittar den här telefonen. Halka är säsongsbunden. Med 90 dagar töms listan under sommaren, och nästa vinter vet appen inte längre var du brukar köra. Med 12 månader följer listan med från en vinter till nästa. Lagerlöf
  Labs HB ansvarar för uppgifterna.*) och länken *Läs mer i vår integritetspolicy.* Efter *Ja, varna mig* frågar iOS om notiser,
  om iOS inte redan har frågat. Med notiserna på kommer slutskärmen; efter *Tillåt inte* kommer notissteget.
- *Notiserna* har tre lägen. iOS har inte frågat: *Få varningar under körningen*, ett exempel på notisen (*Halkvakt · nu ·
  Fartkamera om 500 meter. Gränsen är 80.*), rutan *REKOMMENDERAS* (*Halkvakt fungerar bäst med notiser.* · *Många har telefonen
  på ljudlös eller låg volym. Då är det bannern som visar varningen.*), knappen *Slå på notiser* och länken *INTE NU, BARA RÖSTEN*.
  Föraren har nekat: samma skärm med knappen *Slå på i Inställningar*. Notiserna är på: *Se varningen på skärmen*, bannern, raden
  *Notiser · PÅ* och knappen *Fortsätt*. *Slå på notiser* följt av *Tillåt* går direkt till slutskärmen.
- *Utan plats:* *Vakten kan inte varna* som förut; den som trycker *Öppna Inställningar* och kommer tillbaka med Alltid går vidare
  till frågan. *Fortsätt utan plats* hoppar över frågan men visar notissteget. Slutskärmen *Nästan redo*: *"En sak saknas. Utan
  platsen vet Halkvakt inte vad som ligger framför dig och kan inte varna."*, raden *Platsen* (*Slå på den så kan vakten varna dig
  på vägen.*, *AV*), och under *DET HÄR FÅR DU NÄR PLATSEN ÄR PÅ* raderna *Varnar för allt på vägen* och *Varningar inom kommunen*.
- Knappen och länken står sist i det som rullar, inte fast i skärmens nederkant, och ljuset överst är grönt på frågan, på
  notissteget när notiserna är på och på slutskärmen när allt är på.
- *Slutskärmen* har fyra rader under *DET HÄR HAR DU NU*, med grön bock för det som är på och grå ring för det som är av, och en
  länk på varje rad som är av. Ljuset överst är grönt när allt är på, annars gult. Rubriken är *Vakten är redo* (platsen Alltid)
  eller *Redo när du startar* (utan text under). Med allt på: *"Du behöver inte göra något mer. Kör som vanligt, så säger Halkvakt till."* Med något
  av under *Vakten är redo*: *"Kör som vanligt, så säger Halkvakt till. En del är avstängt, tryck för att ändra."*
  1. *Vakten startar själv* (*När du kör iväg. Du behöver inte öppna appen.*), eller *Startar inte av sig själv* (*Starta vakten i
     appen före varje körning.*) med länken *Ändra till Alltid →*, som öppnar iPhonens Inställningar.
  2. *Varnar för allt på vägen* (*Halka, olyckor, fartkameror, vilt och frysrisk.*) med de fem ikonerna.
  3. Bara i TestFlight: *Varningar inom kommunen* (*Notiser om större varningar inom kommunen, inte bara när du kör.*), eller *Inga
     varningar inom kommunen* med en av länkarna *Slå på notiser →*, *Godkänn kommundata →* och *Godkänn och slå på notiser →*. De
     två sista öppnar frågan igen.
  4. *Pushnotiser under resans gång* (*För alla aktiva varningar.*), eller *Notiserna är av* (*Inga pushnotiser alls, varken under
     resans gång eller om varningar inom kommunen.*) med länken *Slå på notiser →*.
  Knappen *Klar*, och under den *ALLT GÅR ATT ÄNDRA I INSTÄLLNINGAR*. Rubrikerna *DET HÄR GÖR DU SJÄLV* och *DET HÄR ÄR AV* är borta.

1. **Välkommen** — tre bilder som byts av sig själva efter 5,5 sekunder och stannar på den sista; ett tryck byter bild, och tre
   streck överst visar vilken som syns. Med VoiceOver byts bilden bara av ett tryck, och med Minska rörelse står bilderna stilla.
   - *Kartan:* *"Varnad innan du är framme"*, *"Kör som vanligt. Halkvakt säger till i bilens högtalare."* En väg med en gul
     sträcka märkt *HALKA*, en prick märkt *DU KÖR* som rör sig mot den, och ett gult kort (*HALKVAKT VARNAR*, *"Risk för halka på
     väg 40 framför dig."*) som kommer innan pricken är framme.
   - *Rösten:* *"En röst i bilen, inget att titta på"*, *"Halkvakt säger till när något ligger framför dig. Sedan är den tyst."*
     Staplar som rör sig som ljud, och repliken *"Olycka rapporterad på E6 2 kilometer framför dig."* ord för ord.
   - *Ikonerna:* *"Vi varnar för"*, *"Fem slags varningar, alla påslagna från början."* Fem rader med appens ikoner: *Halka*
     (*Rapporterade hala vägsträckor*), *Fartkameror* (*500 meter innan, med hastighetsgränsen*), *Olyckor och hinder*
     (*Trafikverkets pågående lägen*), *Vilt* (*Djur på vägen*) och *Frysrisk* (*Vägbanan nära noll och vått*).

   Under bilderna står ansvaret, som förut: *"Halkvakt är ett stöd, inte en garanti. Den varnar för halka främst på de större
   vägarna där Trafikverket rapporterar väglaget, och är ofta tyst på mindre vägar och gator. Att den är tyst betyder inte att
   vägen är fri från halka. Kör alltid efter väglaget."* (DECISIONS #899) Knappen *Kom igång*. Stegen *Varningarna* och *Så märks
   en varning* och länken *HOPPA ÖVER* finns inte längre.
2. **Platsen** (steg 1 av 2) — fem lägen, efter vad iOS svarar:
   - *Inte frågad:* *"Nu slår vi på vakten"*, *"Telefonen ställer två frågor. Den första gäller platsen: vakten behöver veta
     var du är för att kunna varna."* Under *DIN PLATS*: *"Din position skickas aldrig till Halkvakt av sig själv. Appen hämtar samma vägdata till alla
     och jämför med var du är, i din telefon. Kartan på startsidan kommer från Apple, som får veta ungefär vilket område den visar. Inget konto behövs."* och *"Sparar du resor som favoriter stannar de också i
     telefonen."* Under *I NÄSTA RUTA FRÅN IOS* står rutans tre knappar, *Tillåt en gång*, *Tillåt när appen används* och
     *Tillåt inte*, med den mellersta förbockad och märkt *VÄLJ DEN*. *"Sedan frågar iOS en gång till. Vi visar vad du väljer
     då också."* Knappen *Fortsätt* öppnar iOS egen ruta (Apple 5.1.1(iv), DECISIONS #460).
   - *När appen används, före den andra rutan:* *"Bra. En ruta till: Alltid"*, *"Med Alltid startar vakten själv när du kör.
     Du behöver inte öppna appen före resan."* (Att man annars startar själv sägs först i läget efter, till den som valt det.) Rutans två knappar, *Behåll Endast när appen
     används* och *Ändra till Tillåt alltid*, med den andra förbockad och märkt *VÄLJ DEN*. *"Din position skickas aldrig till Halkvakt,
     även med Alltid."* Knappen *Fortsätt* öppnar iOS ruta om Alltid.
   - *Alltid:* ingen egen skärm från 0.4.3 (92) (DECISIONS #1039): nästa steg kommer direkt. Till och med (89): *"Platsen är klar"*,
     *"Du valde Alltid. Vakten startar själv när du kör."*, raderna *Platsen ALLTID* och *Självstart när du kör PÅ*, knappen *Fortsätt*.
   - *När appen används, efter den andra rutan:* *"Du startar vakten själv"*, *"Halkvakt varnar precis som vanligt. Du öppnar bara
     appen och trycker Starta vakten före varje resa."* Raderna *Alla varningar, när vakten är på* (bock, *Öppna Halkvakt och
     tryck Starta vakten före resan.*) och *Självstart när du kör* (*AV*, *Vill du slippa trycka? Ändra platsen till Alltid.*). Knappen *Fortsätt*, länken *ÄNDRA TILL ALLTID* (öppnar Inställningar). *Tillåt en gång* ger samma
     läge: iOS skiljer inte de två åt för appen.
   - *Nekad:* *PLATSEN ÄR AV*, *"Vakten kan inte varna"*, *"Utan platsen vet Halkvakt inte vad som ligger framför dig. iOS
     frågar inte igen, så det ändras i telefonens inställningar."* Fyra steg: *Tryck Öppna Inställningar*, *Tryck Plats*, *Välj
     Alltid eller När appen används*, *Kom tillbaka hit*. Knappen *Öppna Inställningar*, länken *FORTSÄTT UTAN PLATS*.

   **iOS egen ruta** säger (ordagrant, `project.yml`, DECISIONS #900 fråga 10): *"Halkvakt jämför din position med
   vägfaror i telefonen och varnar med rösten, även med släckt skärm under körning. Din position skickas aldrig till
   Halkvakt av sig själv. Kartan på startsidan och sökningen i Planera resa kommer från Apple, som får veta ungefär
   vilket område det gäller."* Och vid *Alltid*: *"Med "Alltid" startar vakten av sig själv när du börjar köra.
   Jämförelsen sker i telefonen, och din position skickas aldrig till Halkvakt av sig själv."*
3. **Notiserna** (steg 2 av 2) — *"Se varningen på skärmen"*, *"Rösten varnar alltid. Med notiser syns varningen också som en
   banner överst på skärmen, vilken app du än har framme."*, en svävande exempelbanner (*FARTKAMERA · 500 M — "Fartkamera om
   500 meter. Gränsen är 80."*) och under *HALKVAKT SKICKAR*: *Varningar medan du kör* och *En fråga efter resan, om du vill
   spara den*. Knappen *Fortsätt* öppnar iOS egen ruta, länken *INTE NU* hoppar över den. Påslagna: raden *Notiser PÅ*.
   Avslagna: bannern bleknar, *"Notiserna är avslagna. Rösten varnar ändå, bara utan banner."* och *SLÅ PÅ I INSTÄLLNINGAR*.
4. **Slutskärmen** — tre lägen:
   - *Alltid:* *"Vakten är redo"*, *"Nästa gång du kör säger rösten till om något ligger framför dig."* Under *DET HÄR HAR DU
     NU*: *Varningar 5 AV 5*, *Start SJÄLV NÄR DU KÖR* och *Banner på skärmen PÅ* (eller *AV* med *"Rösten varnar ändå."*).
     Under *SÅ FUNGERAR DET*: *Du kör iväg* (*Vakten startar själv.*), *Rösten säger till* (*Innan du är framme vid faran.*)
     och *Du parkerar* (*Vakten stänger av sig efter 15 minuter.*). Knappen *Klar*, och under den *ALLT GÅR ATT ÄNDRA I
     INSTÄLLNINGAR*.
   - *När appen används:* *"Redo när du startar"*, *"Vakten varnar så fort du tryckt Starta vakten. Den vaknar inte av sig
     själv."* *Start DU TRYCKER SJÄLV*, och första raden under *SÅ FUNGERAR DET* är *Öppna Halkvakt före resan* (*Tryck
     Starta vakten.*). Knappen *Klar*, länken *ÄNDRA TILL ALLTID*.
   - *Ingen plats:* *EN SAK KVAR* överst, *"Nästan redo"*, *"En sak saknas för att vakten ska kunna varna."* Under *DET HÄR
     SAKNAS*: *Platsen* (*AV*, *"Utan plats vet vakten inte vad som ligger framför dig."*). Knappen *Slå på platsen* går
     till steget Platsen om iOS inte har frågat, annars till Inställningar. Länken *GÖR DET SENARE* stänger introduktionen.

*Testa rösten* finns inte längre i introduktionen; den finns under Inställningar → Rösten.

Inga konton, ingen e-post, inga fler frågor.

## Variant 2 på Android: introduktionen, kommunvarningarna och Integritet (3/12, DECISIONS #1033)

Byggd 3/12 på grenen `claude/android-variant-2` (PR, inte sammanslagen: Androids släpp är inte godkänt). Facit är Malins tavla
*Variant 2 · varje val från början till slut* för iPhone; Android följer den med sina egna steg. **Det här avsnittet gäller
före avsnittet nedan där de säger olika.** Orden bor i `Ord.kt`, reglerna i `Intro.kt` och `Kommunvarning.kt`.
Skärmbilderna är ur fotostudion och introprovet i android-flödet på grenen (körning 47205149564, commit 44edad3; emulator,
inte en telefon). Bladets knapp är bredare i senare commits än i bilden *Varningar inom din kommun*. Introprovet gick alla
vägar utan saknade steg i körning 47208429338 (commit 4d652e3), där också testbyggets signerade APK byggdes med Firebases
inställningsfil ur hemligheten.

![Välkomstens första bild](produktbok/android-v2-valkommen.png) ![Sidan före Tillåt alltid](produktbok/android-v2-alltid.png) ![Du startar vakten](produktbok/android-v2-du-startar-vakten.png) ![Frågan om kommunen](produktbok/android-v2-fragan.png)

![Notissteget](produktbok/android-v2-notiserna.png) ![Vakten är redo](produktbok/android-v2-vakten-ar-redo.png) ![Redo när du startar](produktbok/android-v2-slutet.png) ![Slutskärmens nedre del](produktbok/android-v2-slutet-nedre.png) ![Nästan redo](produktbok/android-v2-nastan-redo.png)

![Startsidan med rutan För bästa upplevelse](produktbok/android-v2-startsidan-rutan.png) ![Bladet Självstart och notiser](produktbok/android-v2-bladet-sjalvstart-notiser.png) ![Bladet Varningar inom din kommun](produktbok/android-v2-bladet-kommun.png) ![Startsidan utan plats](produktbok/android-v2-startsidan-utan-plats.png)

![1e Vakten kan inte varna](produktbok/android-v2-1e-vakten-kan-inte-varna.png) ![1f Exakt plats behövs](produktbok/android-v2-1f-exakt-plats-behovs.png)

**Rättat 4/12 efter introprovet (DECISIONS #1043, byggt i grenen och inte släppt).** *Startsidan utan plats* har under rutan
*Platsen är avstängd för Halkvakt* avsnittet *Halkan i landet just nu* med *Slå på platsen för att se vad som finns nära dig.*
och länken *Slå på platsen* (appens sida i telefonens inställningar); kartan utan position, som brädan ritar, är inte byggd.
*Med ungefärlig plats* säger startsidan *Exakt plats behövs*, *Med ungefärlig plats vet Halkvakt inte vilken väg du kör på, och
kan inte varna.*, rutan *Platsen är ungefärlig* med *Vakten behöver din exakta position i telefonen för att kunna varna. Slå på
Plats → Använd exakt plats.* och *Öppna Inställningar*, utan *Starta vakten*. Telefonens översta rad (klockan, batteriet) har
ljusa tecken på varje skärm och mörka på det gula varningskortet. På notissteget med notiserna på har exempelbannern *6 s* och
ett streck som räknar ned. Under Integritet visas *Ditt nummer* som tolv tecken i tre grupper, till exempel *6E76-0155-9D7E*.
**Samma dag, Axels svar (DECISIONS #1040):** på Androids startsida med manuell start står *▶ Starta vakten* och *Planera resa*
bredvid varandra och länken *LÅT VAKTEN STARTA SJÄLV* är borta; rutan *För bästa upplevelse* under dem leder till
självstarten. Inställningar slutar med gruppen *Halkvakt*: blocket *LÖFTET* under den är borta, och löftet står på sidan
Integritet som förut.

**Android 0.4.3 (93) (DECISIONS #1044, Axel 4/12; byggt i grenen, till Google Plays interna test).** Kommunlistan sparas i
**12 månader**: frågan *Få en varning innan du kör* säger *"Tas bort när du vill under Integritet, eller när du inte har använt
appen på 12 månader"*, och under den står skälet: *"Halka är säsongsbunden. Med 90 dagar töms listan under sommaren, och nästa
vinter vet appen inte längre var du brukar köra. Med 12 månader följer listan med från en vinter till nästa."* Bladet *Varningar
inom din kommun* säger 12 månader under *Så skyddas det.* och har stycket *Därför 12 månader.* med samma skäl. **Betatestet är
borttaget:** ingen rad *Betatest* under Inställningar eller Integritet, ingen sida Betatest och ingen *Mätningen*, inget kort
*Efter resan* och inga knappar *Stämde* / *Stämde inte* på startsidan, ingen länk *Appen missade något* i körläget och ingen notis
efter resan; notiskanalen *Efter resan* försvinner ur telefonens inställningar. Löftet under Integritet: *"All matchning mot
vägdata sker lokalt i appen. Inget konto. Ett undantag, bara om du själv säger ja: platsdelningen, som sparar vilken kommun du
är i."* Efterhalkan (*Halkvakt tror: frysrisk framöver*) talar inte. Avsnitten om facitknappen, Efter resan och Betatest längre
ned beskriver Android före (93).

**Android 0.4.3 (94) (DECISIONS #1045, Axel 4/12; byggt i grenen, inte släppt): kartan på startsidan utan plats.** Under rutan
*Platsen är avstängd för Halkvakt* (eller *Platsen är ungefärlig*) står Googles karta över hela Sverige, alltid samma utsnitt,
med en gul prick för varje halksträcka och raden *Kartan kommer från Google*, och under den *Halkan i landet just nu* och länken
*Slå på platsen*. Ingen prick för föraren och ingen lista *Nära dig*: appen läser ingen position för kartan. Kartan visas bara
på en telefon med Google Play-tjänster. Ingen skärmbild än: provets emulator ritar ingen Google-karta (testbygget bär ingen
kartnyckel), så bilden tas på en telefon.

**Samma bygge (DECISIONS #1047, Axel och Malin 4/12).** Välkomsten har fyra bilder: *Hör om halkan innan du är där* (utan rutan
om ansvaret), *Planera resan, eller bara kör*, *Så får du ut mest av Halkvakt* och *Du kör, du bedömer väglaget* (*Halkvakt är
ett stöd, inte en garanti. Den säger till när vi vet något om vägen framför dig.*, *Trafikverkets rapporter*, *Vägväderstationer*,
*Tyst är inte samma som fritt*). De byts efter 6,5 s; ett tryck till vänster går tillbaka, annars framåt. Rutan *För bästa
upplevelse* har ^ till höger: den fälls ihop till en rad och står så också nästa gång appen öppnas, och ett tryck på raden öppnar
den igen. Under kartan står raden *Du kör, du bedömer väglaget · Halkvakt är ett stöd, inte en garanti*, med 0d:s innehåll i ett
blad. I Planera resa säger omdömet *Ingen halka längs vägen.* i stället för *Lugnt hela vägen.*, och *Andra händelser längs
vägen står nedan.* när annat står längs vägen.

![0d Du kör, du bedömer väglaget](produktbok/android-v2-0d-du-bedomer.png) ![Rutan ihopfälld, efter en omstart](produktbok/android-v2-rutan-ihopfalld.png) ![Bladet Du kör, du bedömer väglaget](produktbok/android-v2-bladet-du-bedomer.png)

(Välkomstens första bild, `android-v2-valkommen.png`, är bytt mot 0a utan rutan om ansvaret. Planera resas omdöme har ingen
skärmbild: provets emulator bär ingen kartnyckel och räknar ingen väg.)

**Efter 0.4.3 (94), på Android (DECISIONS #1051, #1052, Axel 4/12; byggt i grenen, inte släppt).** Skärm 2 heter *När det är
halt i din kommun säger Halkvakt till*, med *Exempel på notis*, rutan *Vi sparar kommunerna där telefonen har stått de senaste 12
månaderna, kopplade till ett slumpat nummer. Halka är säsongsbunden, så listan följer med från en vinter till nästa. Aldrig din
exakta position, och vi vet inte vem du är. Tas bort när du vill under Integritet.*, länken *Läs mer i vår integritetspolicy.* och
knapparna *Ja, varna mig* och *Inte nu*; raden om testbygget är borta. Under Inställningar → Start är vippan *Vaknar själv när du
kör* av och grå när telefonen saknar något som självstarten behöver, raden säger vad (*Plats: Tillåt alltid*, *Fysisk aktivitet*,
*Enheter i närheten*), och *Öppna Inställningar* öppnar telefonens sida för appen. Rutan *För bästa upplevelse* och bladet bakom ⓘ
öppnar samma sida när *Alltid* eller notiserna saknas; saknas bara kommundelningen öppnas bladet *Varningar inom din kommun*.

![Skärm 2, När det är halt i din kommun säger Halkvakt till](produktbok/android-v2-fragan.png) ![Start utan Tillåt alltid, Fysisk aktivitet och Enheter i närheten](produktbok/android-v2-start-sjalvstart-saknas.png)

**Android 0.4.3 (95) (DECISIONS #1053, Axel 4/12 19.30): kommunfrågan i det publika släppet.** Skärm 2, rutan *För bästa upplevelse*
med *Dela din kommun*, bladet *Varningar inom din kommun* och *Dela min kommun* under Integritet finns i varje bygge från Google
Play, inte bara i bygget till internt test.

**Android 0.4.3 (96) (DECISIONS #1055, 4/12 kväll): kommunvarningen syns.** I 95 kom notisen fram till telefonen men visades inte
(fyra prov till Bengts telefon). Från 96 glider varningen ner som en ruta överst på skärmen och syns på låsskärmen, som på iPhone,
med kategorin *Varningar inom kommunen* i telefonens inställningar för appen. Aldrig medan vakten går, som förut.

![Startsidan utan plats](produktbok/android-v2-startsidan-utan-plats.png) ![Startsidan med ungefärlig plats](produktbok/android-v2-startsidan-ungefarlig-plats.png)

![Inställningar med gruppen Notiser](produktbok/android-v2-installningar-notiser.png) ![Inställningar efter godkännandet](produktbok/android-v2-installningar-efterat.png) ![Integritet](produktbok/android-v2-integritet.png)

**Vad som frågas och skickas.** Bara ett testbygge frågar om kommunen (byggflaggan `halkvakt.platsdelning`); produktionens
bygge har varken frågan, raderna om kommunen eller avsnittet Kommundata. Efter förarens ja skickar ett testbygge ett slumpat
nummer och koderna för kommunerna telefonen stått i (högst tio, 90 dagar) till Halkvakt, när bilen står. Aldrig positionen.
Ett utvecklarbygge (debug) visar allt men skickar inget, och raden *Skickad* säger det. Har föraren också tillåtit notiser
hämtar testbygget en notisadress från Google (Firebase Cloud Messaging) och skickar den med raden; varningen kommer då som en
notis från servern, aldrig medan vakten går. Servern skickar inte till Android förrän `app-push` har fått sin väg över Google
(en egen PR), så frågan säger tills dess *Testbygge: notiserna är inte påslagna än.*

**Introduktionen, steg för steg.**
1. *Välkommen*: tre bilder som byts efter 5,5 sekunder eller ett tryck, och knappen *Kom igång* på alla tre. *Hör om halkan
   innan du är där* (kortet med repliken, tre rader och rutan *Ett stöd, inte en garanti*), *Planera resan, eller bara kör*
   och *Så får du ut mest av Halkvakt* (fyra rader; raden *Din kommun* bara i ett testbygge).
2. *Steg 1 av 2*, platsen: *Nu slår vi på vakten* och Androids ruta. Med exakt plats sidan *Bra. En sida till: Alltid* och
   Androids sida, sedan rutorna om fysisk aktivitet och enheter i närheten. Sidan *Platsen är klar* är borta: efter rutorna
   kommer frågan direkt. Den som backar utan att välja Tillåt alltid får *Du startar vakten* med rutan *Låt vakten starta
   själv*, knappen *Öppna Inställningar* och länken *Fortsätt utan Alltid*. Väljs Tillåt alltid i telefonens inställningar går
   introduktionen vidare av sig själv. Ungefärlig plats ger *Exakt plats behövs*, ingen plats *Vakten kan inte varna*.
   Båda har *Steg 1 av 2* i toppraden och säger vad som är fel i gult över rubriken (*Platsen är ungefärlig*, *Platsen är
   av*), fyra steg under *Så gör du* (det tredje utan plats: *Välj Tillåt alltid eller Tillåt bara när appen används*) och
   knappen *Öppna Inställningar*, som på brädan (rättat 4/12 efter introprovets första körning på hela brädan).
3. *Steg 2 av 2*, frågan (bara testbygge, bara med exakt plats): *Få en varning innan du kör*, ett exempel på notisen, vad
   som sparas, *Ja, varna mig* och *Inte nu*. Efter ett ja visar Android sin notisruta direkt (Android 13 och senare).
4. Notiserna: *Få varningar under körningen* med rutan *Rekommenderas* och knappen *Slå på notiser* (Androids ruta). Efter
   Tillåt inte heter knappen *Slå på i Inställningar* och öppnar telefonens inställningar. Är notiserna på: *Se varningen på
   skärmen* och *Fortsätt*. Länken *Inte nu, bara rösten*.
5. *Klart*: *Vakten är redo* eller *Redo när du startar*, med fyra rader under *Det här har du nu*: starten, *Varnar för
   allt på vägen* med de fem ikonerna, kommunen och notiserna. En rad som är av har en grå ring och en länk: *Ändra till
   Alltid →* (telefonens inställningar), *Slå på notiser →* (Androids ruta om den inte visats, annars telefonens
   inställningar), *Godkänn kommundata →* och *Godkänn och slå på notiser →* (frågan visas igen). Lampan är grön bara när
   alla rader är på. Utan plats: *Nästan redo* med *Slå på platsen* och *Gör det senare*.

**Startsidan** har rutan *För bästa upplevelse* mellan knapparna och kartan när något saknas, med en rad per sak (*Plats:
Alltid.*, *Notiser på.*, *Dela din kommun.*), ett ⓘ som öppnar ett blad och en länk: *Godkänn kommundata →* när bara kommunen
saknas, annars *Gå till Inställningar →* (appens flik). Bladen: *Varningar inom din kommun*, *Två sorters notiser*, *Vakten
startar själv*, *Självstart och notiser* (två eller tre stycken) och *Självstart och kommundata*. Efter ett ja i bladet är
rutan borta och kvittot *Klart. Varningar inom kommunen är på.* visas en stund.

**Inställningar.** *Start* säger *Automatisk* eller *Manuell* med en rad under. Ny grupp *Notiser* med två reglage.
*Varningar inom kommunen*: på med *Notiser om större varningar inom kommunen.*; avstängt av föraren *Av. Din kommun delas
fortfarande, ändra under Integritet.*; utan delad kommun *Kräver att du delar din kommun. Tryck för att läsa mer och
godkänna.* (ett tryck öppnar bladet, aldrig Integritet); med notiserna av i telefonen *Av i telefonens inställningar.
Reglaget öppnar inställningar.* *Under resans gång* följer telefonens notisinställning. Raden *Integritet* har texten
*Kommundata, vad som sparas och Radera min data.* och värdet *Kommundata på*.

**Reglerna** (Malins ja 3/12): ett tryck på *Godkänn* delar kommunen och slår på reglaget; reglaget kan stängas utan att
delningen stängs; stängs delningen slocknar varningarna och kräver nytt godkännande; *Inte nu* ändrar ingenting.

**Integritet.** Löftet säger *Din exakta position skickas aldrig till Halkvakt av sig själv.* i ett testbygge. Nytt avsnitt
*Kommundata* med reglaget *Dela min kommun*, och *Din data*: kommunerna, när raden skickades, numret och knappen *Radera min
data*. Att stänga av *Dela min kommun* är detsamma som *Radera min data*: raden tas bort på servern och allt om den i
telefonen. Utan delning står *Du delar inte din kommun. Inget om den här telefonens plats är sparat hos oss.*

## Första gången — introduktionen (Android)

Byggd 13/11 (kort #652, DECISIONS #862), från 0.4.0 (49). Samma upplägg och texter som på iPhone, ritad för Androids egna
rutor: fem steg i stället för fyra, eftersom självstarten är ett eget steg. Överst till höger står *VÄLKOMMEN*, *STEG 1 AV 5*
till *STEG 5 AV 5* och *KLART*. Introduktionen visas för en ny installation; den som redan gett appen platsen får den inte
påtvingad, men kan visa den från Inställningar (*Visa introduktionen igen*, sist i den andra panelen).

De tre första stegen är de iPhone hade före 28/11 (DECISIONS #979 är inte byggt på Android än):

1. **Välkommen** — *"Rösten som varnar innan du är där"*, *"Halkvakt säger till med rösten om faror på vägen framför dig."*
   Under *SÅ FUNGERAR DET*: *Du kör som vanligt* (*Med vilken kartapp du vill, eller ingen alls.*), *Halkvakt håller koll på
   vägen framför dig* (*Halka, fartkameror, olyckor, vilt och frysrisk.*) och *Rösten säger till innan du är framme* (*I bilens
   högtalare om telefonen är kopplad till bilen, annars i telefonens.*). Under *BRA ATT VETA*: *"Halkvakt är ett stöd, inte en
   garanti. Den varnar för halka främst på de större vägarna där Trafikverket rapporterar väglaget, och är ofta tyst på mindre
   vägar och gator. Att den är tyst betyder inte att vägen är fri från halka. Kör alltid efter väglaget."* (18/11, DECISIONS #899) Knappen *Visa mig*, länken *HOPPA ÖVER* (som
   går till sista steget). Först hur det fungerar, sedan vad man gör: platsen står i steget där den slås på (13/11).
2. **Varningarna** (steg 1 av 5) — *"Halka, fartkameror och mer"*, *"Fem slags varningar, alla påslagna från början."* Fem rader
   med ikon: *Halka* (*Rapporterade hala vägsträckor*), *Fartkameror* (*Fasta kameror på din väg, 500 meter innan och med
   hastighetsgränsen*), *Olyckor och hinder* (*Trafikverkets pågående lägen*), *Vilt* (*Djur på vägen*) och *Frysrisk*
   (*Vägbanan nära noll och vått, även på broar*; broarna är avstängda sedan 4/11, DECISIONS #788, och raden står kvar i appen, #1115). Under listan: *DU VÄLJER SJÄLV VILKA I INSTÄLLNINGAR*. Knappen *Nästa*.
3. **Så märks en varning** (steg 2 av 5) — *"Du hör den först"*, *"Rösten säger vad som ligger framför dig, ungefär 30 sekunder
   innan du är framme."* Ett litet varningskort i gult (*HALKVAKT VARNAR*, *Halka*, *FRAMFÖR DIG* och repliken *"Varning: halka
   rapporterad på vägen framför dig."*) och tre rader: *Rösten säger till* (*I bilens högtalare om telefonen är kopplad till bilen, annars i telefonens.*),
   *Gult kort i åtta sekunder* (*Syns på skärmen, vilken app du än har framme.*) och *Tyst annars* (*Vakten talar
   bara när det finns något att varna för.*). Knappen *Nästa*.
4. **Platsen** (steg 3 av 5) — fyra lägen:
   - *Inte frågad:* *"Nu slår vi på vakten"*, *"Först platsen: vakten behöver veta var du är för att kunna varna."* Under *DIN
     PLATS* samma text som på iPhone. Under *I NÄSTA RUTA FRÅN ANDROID* står rutans val, *Exakt*, *När du använder appen*, *Bara
     den här gången* och *Tillåt inte*, med de två första förbockade och märkta *VÄLJ DEN*. Knappen *Fortsätt* öppnar Androids
     ruta. Väljs exakt plats går introduktionen direkt till självstarten.
   - *Exakt, ändrad i telefonens inställningar:* *"Platsen är klar"*, raden *Platsen EXAKT*. Knappen *Fortsätt*.
   - *Ungefärlig:* *PLATSEN ÄR UNGEFÄRLIG*, *"Exakt plats behövs"*, *"Med ungefärlig plats vet Halkvakt inte vilken väg du kör
     på, och kan inte varna. Det ändras i telefonens inställningar."* Fyra steg: *Tryck Öppna inställningar*, *Tryck
     Behörigheter, sedan Plats*, *Slå på Använd exakt plats*, *Kom tillbaka hit*. Knappen *Öppna inställningar*, länken
     *FORTSÄTT UTAN EXAKT PLATS*.
   - *Nekad:* *PLATSEN ÄR AV*, *"Vakten kan inte varna"*, samma fyra steg med *Välj Tillåt bara när appen används* som tredje.
     Knappen *Öppna inställningar*, länken *FORTSÄTT UTAN PLATS*.
5. **Självstarten** (steg 4 av 5) — visas bara när platsen är exakt. Fyra lägen:
   - *Frågan:* *"Ska vakten starta själv?"*, *"Då vaknar den när du börjar köra. Du behöver inte öppna appen före resan."*
     Under *ANDROID FRÅGAR OM TRE SAKER*: *Fysisk aktivitet* (*Så ser telefonen att du åker bil.*), *Enheter i närheten* (*Så
     märker den när bilens Bluetooth kopplar upp.*) och *Platsen, alltid* (*Så kan vakten starta med appen stängd.*).
     *"Din position skickas aldrig till Halkvakt, även då. Välj Tillåt i de två första rutorna."* Knappen *Slå på självstart* öppnar
     rutorna om fysisk aktivitet och enheter i närheten. Länken *INTE NU, JAG STARTAR SJÄLV*.
   - *Alltid:* *"Sista frågan: Tillåt alltid"*, *"Android öppnar en sida i telefonens inställningar. Välj Tillåt alltid
     och tryck sedan bakåt för att komma tillbaka hit."* Under *PÅ NÄSTA SIDA FRÅN ANDROID* sidans fyra val med *Tillåt
     alltid* förbockat och märkt *VÄLJ DEN*, och redogörelsen: *"Halkvakt läser platsen även när appen är stängd eller skärmen
     släckt, så att vakten kan starta själv när du börjar köra. Platsen läses bara medan vakten är på och notisen Halkvakt
     vaktar syns. Den skickas aldrig av sig själv."* Knappen *Öppna sidan*.
   - *På:* *"Självstarten är på"*, raderna *Platsen ALLTID* och *Självstart när du kör PÅ* (*Vakten lär sig bilens
     Bluetooth vid nästa körning.*). Knappen *Fortsätt*.
   - *Föraren startar själv* (länken, ett nej i en ruta, eller något annat än *Tillåt alltid*): *"Du startar vakten
     själv"*, *"Halkvakt varnar precis som vanligt. Du öppnar bara appen och trycker Starta vakten före varje resa."* Knappen
     *Fortsätt*, länken *SLÅ PÅ SJÄLVSTART* (tillbaka till frågan).
6. **Notiserna** (steg 5 av 5) — som på iPhone, med en rad till under *HALKVAKT SKICKAR*: *Notisen Halkvakt vaktar* (*Visar
   att vakten är på.*; notisen själv säger *Halkvakt vaktar. Tyst betyder inte att vägen är fri från halka.*, DECISIONS #899). Före Android 13 frågar systemet inte, och steget visar *Notiser PÅ*. Avslagna: *"Notiserna är
   avslagna. Rösten varnar ändå, men varken bannern eller notisen Halkvakt vaktar syns."*, länken *SLÅ PÅ I INSTÄLLNINGAR*.
7. **Slutskärmen** — *"Vakten är redo"* (självstart på), *"Redo när du startar"* (länken *SLÅ PÅ SJÄLVSTART*) eller *"Nästan
   redo"* (platsen saknas eller är ungefärlig; knappen *Slå på platsen*, länken *GÖR DET SENARE*), med samma rader som på
   iPhone.

Vippan *Vaknar själv när du kör* under Inställningar → Start och första trycket på *Starta vakten* frågar som förut, med
sina egna förklaringar före varje ruta, för den som hoppat över introduktionen eller sagt nej i den.

Provat på emulator 13–14/11 (android-flödet 43520848549 och 43525445302): huvudvägen i demovideon, och de fyra sidovägarna i
`scripts/introprov.sh` på en svensk Android 14. Rutornas knappnamn är avlästa där: *När du använder appen* och *Tillåt alltid*
(introduktionen sa först *När appen används* och *Tillåt hela tiden*, som inte finns i rutorna). Andra Android-versioner och
tillverkare kan ha andra ord. Inte provat på en telefon. Skärmbilder ur fotostudion (`shot-20-intro` till `shot-26-intro`) förs in när bygget har körts.

## Exakt vad rösten säger

| När | Frasen |
|---|---|
| Lindrig olycka framför dig | "Olycka rapporterad **på väg 25** 3 kilometer framför dig." (utan kommatecken, som koden säger det; DECISIONS #882) |
| Bro nära frysande station (0.3.3; avstängd sedan 4/11, DECISIONS #788) | "Frysrisk framöver — bro om 700 meter." |
| **Allvarlig olycka — tidigt ropet, ca 10 km** | "Allvarlig olycka **på E18** 10 kilometer framför dig — stor påverkan på trafiken. Överväg annan väg. Beräknas röjd vid 14:20." |
| **Allvarlig olycka — påminnelsen, ca 2 km** | "Sakta ner — olycksplats strax framför dig." |
| **Allvarlig olycka du kom nära utan att höra det tidiga ropet** | "Allvarlig olycka 2 kilometer framför dig — stor påverkan. Sakta ner." |
| Rapporterad halka på din väg — kod 2 eller högre, eller kod 1 med is, snö, frost, halka, halt, halkrisk, halkig, *mycket besvärligt* eller modd (*mycket besvärligt* sedan 22/9, kort #156; modden, *Moddig vägbana* och *Moddsträngar*, sedan 20/11, DECISIONS #915, från nästa bygge; sedan 16/9 även i sammansättningar: *Rimfrost*, *Nysnö*, *Blötsnö*; motåtgärder som *Halkbekämpning* tiger) | "Varning: halka rapporterad på vägen framför dig." när rapporten själv nämner is, snö, frost, modd eller halka (ett av orden ovan), eller klassen är *Mycket besvärligt* (kod 3) eller *Is- och snövägbana* (kod 4). **Förslag 25/11, från nästa bygge, väntar på Bengts ord:** "Risk för halka på vägen framför dig." när klassen är *Besvärligt (risk för)* (kod 2) och inget av orden står i rapporten, till exempel bara *Våt*. Till och med bygget före sa rösten *halka rapporterad* också då (Axel 24/11). Om en sträcka talar är oförändrat; bara orden ändras. Vektorerna v72–v75 låser raden i tre språk. **Från nästa bygge (DECISIONS #965, Bengt 25/11):** har sträckan ett vägnummer i lägesfilen säger rösten det, *"Varning: halka rapporterad på E4 framför dig."* och *"Risk för halka på väg 40 framför dig."*; utan nummer som ovan (vektorerna v81 och v82). |
| Mätstation visar frysrisk | "Isrisk framöver — vägbanan nära noll grader." |
| **Efter regnet, märkt beta (S3):** ytan +1…+3 °C, fallit minst 0,8 °C på 30 minuter och regn inom 2 timmar — vägbanan är fortfarande över fryspunkten men på väg ned (DECISIONS #222, #524) | "Halkvakt tror: frysrisk framöver." |
| **Halka enligt kandidaten, märkt beta (nivå 2):** modellens vägyta 0 °C eller kallare och ett mätt fuktbesked — Trafikverkets *Våt* på sträckan eller nederbörd på radarn — ingen varm station inom 15 km och stationerna runt omkring överens; en gång per sträcka och högst en gång per 10 minuter (DECISIONS #562–#577, #606) | "Halkvakt tror: halka framöver." |
| **Halka på småvägarna, märkt beta (S):** på statliga vägar där Trafikverket inte mäter väglaget — småvägarna och vägarna nära väglagsnätet — när vädermodellen säger att vägbanan fryser och det faller nederbörd, i modellen eller på radarn, eller, på prov sedan 9/12, när en av Trafikverkets väderstationer inom 15 km har mätt regn eller snö de senaste sex timmarna (DECISIONS #1079, #1080); ett besked per halkområde, sedan tyst tills både 30 minuter och 20 km har gått (DECISIONS #828, #844, #863, #866) | "Betavarning: risk för halka på småvägarna framöver." **Från nästa bygge (DECISIONS #965, #966, Bengt 25/11):** utan ordet *Betavarning*: *"Risk för halka på småvägarna framöver."*, och har vägen ett nummer i punktfilen *"Risk för halka på väg 1052 framöver."* (vektorn v83). Kortet är fortfarande märkt BETA. |
| Djur på vägen enligt Trafikverket — älg, hjort, vildsvin, men också lösa kor och får (sedan 22/9, DECISIONS #318; polisens länspunkter är borta) | "Viltrisk framöver." **Från nästa bygge (DECISIONS #1190, Bengt och Axel 26/12):** djuret i stället för ordet *Viltrisk*: *"Älg vid vägen framöver."*, *"Ren vid vägen framöver."*, och *"Djur vid vägen framöver."* när rapporten inte säger vilket (vektorerna v13 och v37). |
| **Viltrösten, byggd men avstängd för alla (V):** på en statlig väg som Trafikverket har märkt ut som särskilt olycksdrabbad för klövvilt, när solen är nere, bilen har följt sträckan i 500 meter och minst 1,5 km är kvar (`docs/TROSKLAR-VILT.md`, DECISIONS #1190, #1195, #1197). Den hörs inte i någon app före testarna, och hos alla först efter Beslut B | "Många viltolyckor på väg 276 de närmaste 17 kilometerna." |
| Fartkamera (hastighetsgränsen sägs inte: Trafikverkets kameradata bär ingen) | "Fartkamera om 500 meter." |

**Frysrisken efter regnet är en beta.** *"Halkvakt tror"* säger att det är en gissning ur regnet och hur fort vägbanan kyls, inte
en uppmätt frysning. Värdena är satta före frosten och döms i januari på förarnas svar: håller de fortsätter betan till mars,
annars tas den bort (TROSKLAR-KOMBINATIONEN §7). Testförarna får veta att värdena är gissade.

**Halkan som kandidaten tror på är också en beta.** Den räknas ur en vädermodell vid punkter ungefär varannan kilometer längs
vägen, inte ur en mätning på platsen — därför *"Halkvakt tror"* och aldrig ett avstånd. Den talar efter alla andra varningar utom
småvägsrösten: allt annat går före, och den kan aldrig tysta en annan varning. Har Trafikverkets halkvarning för samma sträcka just hörts tiger den i två
minuter, så att samma besked inte kommer två gånger i rad, och den talar högst en gång per 10 minuter, vilken sträcka det än gäller (DECISIONS #606). Den följer reglaget *Halka* i *Varna för* och tystnar när väglagsdatan är äldre
än 45 minuter. När kandidaten på en kvart är påslagen räknas värdet för vägarna om var femte minut ur stationsmätningar som är
omkring 7–14 minuter gamla, i stället för en gång i timmen (DECISIONS #782). I storstäderna, och när den snabba räkningen inte är
färsk (en del av timmarna 00, 06, 12 och 18 UTC), talar timvärdet. Den slogs på 19/11 07.41 UTC, av igen 08.14 sedan den tystat
storstäderna, och på 09.14 med timvärdet i storstäderna (DECISIONS #903). Vädermodellens prognos hämtas ur MET Nordic fyra gånger per dygn. Går den färska körningen inte att hämta räknas timmen på MET:s förra körning, som är sex timmar äldre, i upp till arton timmar. Då talar timvärdet, eftersom den snabba räkningen aldrig räknar på den äldre körningen; rösten och texten är desamma, och de timmarna märks i mätningarna (DECISIONS #1133). Domen faller i mars (DECISIONS #547); den kan stängas av från servern utan ett nytt bygge, och det provas före App
Review (NIVA2-LIVE steg 13).

**Halkan på småvägarna är också en beta, och den tiger tills den slås på.** Den talar på statliga vägar där Trafikverket inte mäter
väglaget, och bara på den väg bilen följer: bilen ska ligga inom 80 meter från vägen och i dess riktning, tre GPS-punkter i rad. Den
räknas ur en vädermodell vid punkter längs vägarna, inte ur en mätning — därför *"Betavarning"* och *"framöver"*, och aldrig ett
avstånd. Den talar sist av alla varningar, efter kandidaten, och kan aldrig tysta en annan varning. Efter ett besked är den tyst tills
både 30 minuter och 20 km har gått, vilken väg det än gäller. Den följer reglaget *Halka* i *Varna för*, och den tiger när modellens
senaste timme är äldre än två timmar eller ofullständig. Saknas MET:s färska körning räknas timmen på den förra, som för kandidaten (DECISIONS #1133). Appen hämtar vägarnas punkter, omkring 3,5 MB, först när lägesfilen bär ett
besked, och ingenting skickas tillbaka. Två brytare på servern, en för småvägarna och en för vägarna nära väglagsnätet, är av tills
påslaget (DECISIONS #828). En kontroll varje dygn lyfter ett ärende om rösten under de sju senaste dygnen talat oftare än i
backtestens värsta vecka, och då slås brytarna av (#869).

**Allvarlig olycka — varför två gånger?** Trafikverket klassar varje olycka efter
hur mycket den påverkar trafiken. Är påverkan *mycket* stor — riktigt stopp — säger
Halkvakt till *tidigt*,
runt en mil innan, medan det fortfarande finns avfarter kvar att välja. Det är
hela poängen: du ska hinna bestämma dig innan du sitter fast. Sedan kommer en
kort påminnelse strax innan olycksplatsen, som bara handlar om farten.
Röjningstiden läses upp när Trafikverket angett en.

**Rösten säger VAR (2/9):** vägnumret följer med i olycksfrasen — *"på E18"*, eller *"på
väg 25"* när numret saknar bokstav, så talsyntesen inte säger "olycka på 25". Saknar
Trafikverket vägnummer är frasen som förr. Bara olyckor: halka och frysrisk gäller
sträckan du redan kör på, och där tillför "på E4" inget.
Halkvakt räknar **aldrig** ut omvägen åt dig — det gör din kartapp. Vi levererar
beslutet i tid, du väljer vägen. Inga knappar att trycka på under körning.

**Röstens uppförandekod:** samma fara upprepas först efter 10 minuter *och* 5 km (enda
undantaget är den allvarliga olyckans två steg ovan, som är två olika budskap); står två
faror samtidigt framför dig vinner den allvarligaste (olycka > halka > frysrisk > vilt >
kamera) och den andra **droppas** — köas aldrig upp till tjat. Under 15 km/h: tyst.

**Spärren mellan varningar (ändrad 13/9):** minst 10 sekunder mellan två varningar av
samma eller lägre tyngd — men **en viktigare fara får bryta spärren**. Förr var spärren
45 sekunder och blind: en fartkamera kunde tysta isen som kom 20 sekunder senare, och när
spärren öppnade var isen 61 meter bort. Nu får is avbryta en kamera; en kamera kan aldrig
avbryta is. Tio sekunder är räknat ur att två fartkameror i samma riktning aldrig ligger
närmare än 520 meter — så en kamera kan aldrig tystas av golvet.

**Och en sak Halkvakt medvetet INTE gör (Bengts fältdom 12/9):** dämpar inte sanna
varningar som upprepas. Kör du åtta mil på is säger rösten *"halka"* var tionde minut, för
det ÄR halt. "Cry wolf" handlar om falska varningar — det är falskheten som äter
förtroendet, inte upprepningen. Mot uppmärksamhetsförfall under två monotona timmar är
upprepning rätt design.

**Halkzonen (ändrad 17/10, DECISIONS #621, #624):** halksträckor som möts eller ligger tätt —
linjerna inom 500 meter från varandra — räknas som **en** zon för uppförandekoden. I en
korsning där tre sträckor med halka möts säger rösten *"halka"* en gång, inte tre gånger på
en och en halv minut (soffprovet vid Vittangi 17/10). Inne i zonen gäller samma regel som på
en lång sträcka: *"halka"* igen efter 10 minuter och 5 km, så åtta mil is fortfarande
påminner var tionde minut. Två sträckor med halka som ligger långt isär talar var för sig,
som förut. Rösttexten är densamma.

## Broarna (0.3.3, avstängda sedan 4/11)

**Vakten varnar inte för broar.** Brovarningen är avstängd i publiceringen sedan 4/11 (DECISIONS #788), och lägesfilen till
telefonen bär inga broar. Bengt lät broarna vila 12/12 (DECISIONS #1115): de väcks bara av ett nytt beslut av Bengt och Axel.

*Den gamla regeln* (0.3.3 till 4/11). Halkvakt kände till varje bro på riks- och europavägarna (2 476 broar ur OpenStreetMap,
ODbL) och sa till när en vägväderstation inom 15 km var +3 grader eller kallare och våt: *"Frysrisk framöver — bro om sjuhundra
meter."* Tröskeln var högre än vägens +1, för att brobanan kyls från två håll. Regeln talade för ofta, bland annat på regn vid
+2 grader i Malmö 4/11, och stängdes av.

*Den nya regeln* (i driften men tyst sedan 11/12, DECISIONS #1101, #1113). Bara en bro med en vägväderstation på själva bron talar,
när stationen visar högst +1 grad på brobanan efter regn, snö eller rimfrost det senaste halvdygnet, och bron tiger när stationen
själv redan ger frysvarningen. Broarna från samma station är en fara, och en bro talar bara när bilen kör längs dess linje.
Uppspelningen 6–30/11 gav den färre än en tjugondel av stationernas frysvarningar (DECISIONS #1114). Bokslutet mot olyckorna är
inte räknat. Rösttexten är densamma som förut, men kortet på iPhone och resans rapport i båda apparna säger fortfarande den gamla
regelns *närmaste station*, och de ändras före ett påslag.

## Flöde 1 — en körning

```mermaid
flowchart TD
    A[Du trycker Starta vakten] --> B[GPS börjar lyssna<br/>skärmen kan släckas]
    B --> C{Färsk vägdata?}
    C -- "äldre än 45 min" --> D["Halka och frysrisk filtreras bort<br/>ingen röstrad"]
    C -- färsk --> E[Motorn vakar tyst]
    D --> E
    E --> F{Fara i korridoren<br/>framför dig?}
    F -- nej --> E
    F -- ja --> G["🔊 Rösten talar<br/>+ varningskort 8 s i körläget"]
    G --> H[Minst 10 s spärr —<br/>bara en viktigare fara bryter den]
    H --> E
```

## Flöde 2 — datans väg till din högtalare

```mermaid
flowchart LR
    TV[Trafikverket<br/>väglag · stationer · olyckor · djur på vägen] --> I[Insamling<br/>varje minut/timme]
    SM[SMHI<br/>varningar — följer med,<br/>motorn läser dem inte] --> I
    I --> S[Snapshot byggs<br/>var 10:e minut]
    S --> T[Telefonen hämtar<br/>+ verifierar äkthet]
    T --> Å{Åldersvakten:<br/>är datat färskt?}
    Å -- ja --> M[Motorn i telefonen<br/>position möter faror]
    Å -- "gammalt väglag" --> M2[Gammalt filtreras bort]
    M2 --> M
    M --> R[🔊 Din högtalare]
```

Under resan hämtar telefonen ny vägdata var 30:e minut och prövar den mot åldersvakten igen. Utan nät gäller den senast
verifierade, och den åldras likadant: väglaget faller bort efter 45 minuter, olyckor och djur efter två timmar. Android har
gjort så från början; iPhone från 0.3.9 (16) — innan dess laddade den bara när vakten startade (kort #258).

Allt till höger om "Telefonen hämtar" sker **lokalt i din telefon** — därav
löftet: positionen möter faroläget hos dig, aldrig hos oss. SMHI:s varningar följer med i snapshoten
men motorn läser dem inte: rösten talar aldrig på en SMHI-varning. De mäts i skuggan (förstärkaren F nedan).

**Sedan 8/9 går hela kedjan utanför GitHub.** Insamling varje minut, snapshot var tionde,
kartsajt var trettionde — allt i Supabase. Det hände efter att appen serverat tre dygn
gammal data när en byggkvot tog slut. Åldersvakten höll: rösten sa *"Ingen färsk
väglagsdata"* i stället för att hitta på. Men den hade inget att säga. Nu finns dessutom en
vakthund som varje timme kontrollerar att datan faktiskt når telefonen — inte bara att den
ligger på servern. Skillnaden lät liten. Den var tre dygn.

**Fyra länder (31/8, Norge sedan 22/9):** Finland (Fintraffic), Norge (Vegvesen) och Danmark (DMI) hämtas
löpande. Kör du E8, E10, E12 eller E14 mot gränsen ser motorn de finska och norska stationerna inom 40 km
av svenska vägar — frysrisken slutar inte vid gränsen. De danska stationerna följer inte med: rösten säger
inget om frysrisk i Danmark ännu, det väntar på beslut.

## Hur vi vet att rösten har rätt — mätapparaten

Halkvakt gissar inte. Varje fara rösten talar om, och varje fara den *inte* talar om, ska
kunna bevisas mot verkligheten. Det är det som skiljer appen från en som säger "det kan
vara halt" när det är kallt. Här är hur det går till.

### Principen: trösklar före mätning, dom efter

```mermaid
flowchart LR
    F[Fråga<br/>"kan X bära en varning?"] --> T[Tröskeldokument<br/>vad som krävs för JA<br/>skrivs INNAN mätning]
    T --> S[Signaturer<br/>Bengt fastställer<br/>Axel kontrasignerar]
    S --> M[Mätning<br/>mot facit, i skugga<br/>rösten rörs inte]
    M --> D{Dom}
    D -- klarar --> R[Rösten får säga det<br/>nästa app-version]
    D -- faller --> N[Dokumenterat nej<br/>kortet stängs]
    D -- för lite data --> O[OAVGJORT<br/>väntar på vinter]
    style T fill:#FFC94A,color:#140F00
    style D fill:#1FB25A,color:#fff
```

Det viktiga är ordningen. **Trösklarna skrivs innan någon vet hur talen ser ut.** Det är det
enda som gör att en dom går att lita på — och det enda som gör att ett nej inte kan
förhandlas bort i efterhand. Grind A skrevs den 1 september på 57 mätpunkter och dömdes den 23 september
på 7 356 — klarad. Den 12 september såg den ut att falla, tills det visade sig att mätningen saknade vakterna
mot trasiga givare; med dem stod det INGEN DOM samma dag. Ingen flyttade målstolparna, för de var daterade.

En dom har tre utfall, aldrig två. **OAVGJORT** är ett riktigt svar: instrumentet vägrar
döma under ett minsta underlag (till exempel 500 punkter över 20 stationer) och skriver
det ut i stället för ett tal. Det skyddar mot att döma på urvalsfel — i september är
nästan alla kalla mätningar från samma tre stationer.

### Grindarna — vad som mäts, hur, och var det står

| Grind | Frågan | Måttet | Facit | Läge 24/9 |
|---|---|---|---|---|
| **A — Skuggmotorn** | Kan en stations yttemp förutsägas ur grannarnas? | MAE ≤ 1,0 °C · grova fel ≤ 5 % · frysklassfel ≤ 10 % | Stationen själv, leave-one-out | **KLARAD** 23/9: 0,71 °C, grova fel 3,5 %, frysklassfel 0,0 % på 7 356 punkter (DECISIONS #321). Vägpunkten utan egen historik: grinden öppen (#324) |
| **Frysklassningen** | Kan en modell dålig på grader ändå bära *vilken sida av noll*? | Egna trösklar, skrivna före mätning | Samma leave-one-out | Körd 24/9: **INGEN DOM** — ingen station har frusit vid nollgränsen på 60 dygn |
| **V — Vattenplaning** | Kan stationsregn förutsäga intensitet där du kör? | Träff ≥ 70 % · falsklarm ≤ 20 % | Radar + olyckor | **NEJ** (61 % på 3 594 punkter). Stationsspåret nedlagt. Radarspåret (V-B) mäts i skuggan sedan 15/9 och döms när V-C:s underlag räcker (DECISIONS #191, #350) |
| **Radardomen** | Duger radarn som segmentkälla för regn? | Bekräftelse mot station per intensitetsband | Stationerna | Prövas i mars ur arkivet; betan kör utan radar (DECISIONS #223) |
| **T — Trenden** | Varnar "ytan faller mot noll" i tid? | T-A fysik (klara nätter) · T-B träff/miss/falsklarm | Omklassning till halka, kameror | **OAVGJORT** — steg 0 körd 24/9: 47 frostnätter på 26 stationer, ingen separation än. Körs om av sig själv vid första frosten |
| **Ö — Övergångarna** | Fryser en blöt väg efter regnet som slutat? | B3-paret: räddade missar mot tillkomna falsklarm, per proxy | Omklassning, kameror, olyckor | Ö-A passerad (hålet finns: 35 min, inte 10). Skattaren med nivå och bevis byggd 24/9. Ö-B väntar på frost |
| **W — Vind och sikt** | Är byvind/sikt en egen fara, eller förvärrar de halka? | Två roller, dömda var för sig | Olyckor per exponeringsband | **OAVGJORT** — steg 0 körd 24/9, underlaget räcker inte än |
| **F — SMHI-förstärkaren** | Höjer en snövarning konfidensen? | Golv OCH tak (5–80 %) | Omklassning | **OAVGJORT** — 3 stationstimmar (13/9) |
| **Rimfrost** | Svartis utan nederbörd, yta under daggpunkt? | Andra gren i frysrisken, inte sjätte fara | Finska arkivet, Lapplands septemberfrost | Fastställd 12/9. Körd 24/9: 0 episoder, **OAVGJORT** |
| **Tystnadsfelet** | Hur ofta tiger rösten när den borde tala? | Oursäktlig miss (signal fanns) mot ursäktlig | Hela facitstacken | Instrumentet byggt 24/9 (DECISIONS #330); dom när halkperioderna finns |
| **Väglagets ålder** | Ska ett stående "Is och snö" tystas när vintern tagit slut? | Världen motsäger klassningen, inte ålder | Stationer mot segment | Fastställd 12/9. INGEN åldersgräns byggd |

Trösklarna ligger i `docs/TROSKLAR-*.md`, elva dokument. Tre kort stängdes som dokumenterade nej på de
första två veckorna: vattenplaningens stationsspår, dämpningen, och däcktyp. Ett nej som skrivs ner
är värt lika mycket som ett ja — det hindrar att samma idé kommer tillbaka om tre veckor.

### Instrumenten — vad som mäter vad

```mermaid
flowchart TB
    subgraph K[KONSISTENS — gör motorn vad vi sagt?]
        V[37 vektorer<br/>byte-för-byte i TS, Kotlin, Swift]
        B[Buntkontroll<br/>skuggmotorn = engine/src]
        MS[Manifest + sha256<br/>appen förkastar trasig snapshot]
        KG[Kodgrinden<br/>farlighetsord i kod]
    end
    subgraph S[SANNING — stämmer det med vägen?]
        SM[Skuggmotorn<br/>20 rutter per land, 3 per varv<br/>var 30:e min · loggar vad<br/>rösten SKULLE sagt]
        FH[Facit-hinken<br/>kamerabild vid skuggvarningarna<br/>en per station och 3 h]
        MI[Tystnadsfelet och grind S-B<br/>träffar och missar<br/>mot den delade facitlistan]
        SU[Spärrloggen<br/>vad rösten INTE fick säga<br/>ny 13/9]
    end
    subgraph V2[VAKTER — lever apparaten?]
        VH[Vakthunden, varje timme<br/>hämtar · sparar · når appen]
        MV[Mätvakten<br/>har schemalagda mätningar kört?]
        KV[Källvakten<br/>växer tabellerna domarna vilar på?]
        LP[Larmprov<br/>kan vakten larma?]
    end
    K --> S
    S --> V2
    SM --> FH
    SM --> SU
    MI --> FH
    style K fill:#0F1518,color:#E9EFF2,stroke:#FFC94A
    style S fill:#0F1518,color:#E9EFF2,stroke:#1FB25A
    style V2 fill:#0F1518,color:#E9EFF2,stroke:#6EC9E8
```

**Konsistensvakterna** svarar på om motorn gör vad vi sagt. De 37 vektorerna är den
viktigaste: en fil per scenario med spår, faror och exakt förväntad röstlogg, och alla
tre motorerna — TypeScript, Kotlin, Swift — måste ge samma svar byte för byte. Ändras en
regel måste vektorn ändras med, synligt, i samma commit. De kan köras i augusti.

**Sanningsvakterna** svarar på om det motorn säger stämmer med vägen. De kräver facit,
och facit finns bara på vintern. Skuggmotorn kör referensrutter var trettionde minut mot
riktig data och loggar vad rösten *skulle* ha sagt — utan att någon förare hör det.
Facit-hinken arkiverar en kamerabild från Trafikverkets väglagskameror vid
skuggvarningarna — en per station och tre timmar — så vi i mars kan öppna bilden och se: sa vi halka, och *var* det halt?

**Spärrloggen** är nyast. Det rösten inte fick säga — kastat av spärren — loggades
ingenstans förrän 13/9. Nu står det i skuggloggen: vad, tystat av vad, med vilken marginal.

**Vakterna** svarar på om apparaten själv lever. Vakthunden kollar varje timme att datan
hämtas, sparas *och når telefonen* — det sista ledet är det som gick sönder i tre dygn
utan att synas. Mätvakten kollar att de schemalagda mätningarna faktiskt kört; fyra låg
döda i fem dygn i september. Och larmprovet: en vakt som aldrig provats är ingen vakt.
Första gången vi provade kunde vakthunden bara säga "allt bra" — larmvägen gav 500.

### Vad mätningarna säger i dag

Det korta svaret: **motorn är bevisat konsekvent och oprövat sann.** Vektorerna bevisar
att den gör vad vi sagt. Ingen sanningsvakt har haft en enda vinterdag att mäta mot.
Grind A klarade sig på septemberdata 23/9 — men septemberdata är inte vinterdata. Trenden,
vinden, frysklassningen, rimfrosten och förstärkaren står alla på OAVGJORT av samma skäl:
för lite frost.

Det som gör oss lugna är att apparaten kunde säga nej till oss själva när den fick data.
Det som gör oss vaksamma är att tre gånger på två veckor verifierade vi att något *fanns*
i stället för att det *fungerade*. Instrumenten är byggda. Vintern är facit.

## Vad appen inte gör

Varnar inte för halka på de flesta mindre vägar, kommunala gator och enskilda vägar, och is utan regn eller snö bara där
Trafikverket rapporterat den eller en station mäter den (DECISIONS #899); ingen ködetektion ännu. Skickar ingenting om
dig — betatestets facitsvar är borta sedan 4/12 (DECISIONS #1041) — och, sedan 0.3.15 (37), räknaren (DECISIONS #772):
ett ord per händelse när introduktionen gått igenom, när platsbehörigheten blivit *Alltid*, *När appen används* eller nekad, när
vakten startar (för hand eller av sig själv) och vid enhetens första varning. Från nästa version (DECISIONS #787) sex områden: vägen
in (också notisbehörigheten och första starten), en gång per dygn som vakten gick (och från versionen efter 0.4.4 en gång per kalendervecka och -månad, DECISIONS #1138), varje vaktpass med startsätt, längd i fyra hinkar
och hur det slutade, varje varning med fara och avstånd i hinkar (viltrösten, som är avstängd, har ordet *pa_strackan* i stället för ett avstånd, DECISIONS #1195), ändrade inställningar och fel (positionen borta, gammal väglagsdata,
misslyckad hämtning). Från versionen efter 0.4.3 (DECISIONS #1081, Axel 9/12) också varje steg i introduktionen du når, och när du
gått igenom den första gången vad du valde om platsen, notiserna och kommundata, med introduktionens versionsnummer. Från 0.4.5 (DECISIONS #1141) också om en notis om kommunen visas, öppnas, hålls medan vakten går (Android) eller följs av att vakten startar inom två timmar, med notisens slag men aldrig vilken kommun, och när du ändrar reglaget *Varningar inom kommunen*. På Android från Android 0.4.8 (110) (DECISIONS #1193) också, en gång per telefon, vad självstartens sju första dygn gav: om vakten startade av sig själv, om telefonen bara märkte bilen eller om ingetdera hände. Det ordet skickas en vecka efter att självstarten slogs på, också om appen är stängd. Varje ord bär appens version och om installationen är ny eller fanns före räknaren. Servern räknar upp en rad per
dygn, version, kohort och händelse; inget id, ingen tid, ingen position och ingen sträcka — talen säger *hur många*, aldrig *vem*. Alltid på, och det står i Integritet och i
integritetspolicyn. Vägar du kört sparas bara om du slår på
det under Favoriter, och bara i telefonen. Hela ärliga
listan: [SYSTEM.md §4](SYSTEM.md).

## iOS-utgåvan (byggd 29/8 2026)

Samma tre flikar, samma röst, samma motor — skillnaderna står utskrivna ovan där de finns. Flikraden är
systemets egen (iOS 26 ritar den som svävande glas). Överst på Vakten och i körläget sitter varumärkesraden
**⚠ HALKVAKT** med statuspillen till höger: *Trafikverket live* i vila, *Vakten på* under körning.
Skärmbilder från iOS tas på Axels iPhone eller i simulatorn med fotostudio-kroken (CI:n fotar bara Android).

## Autostart i bilen

**Android:** slå på vippan *Vaknar själv när du kör* under Inställningar → *Start* (före skinnet v4, 2/10, var det brytaren *Autostart* på hemskärmen). Den ber om fyra behörigheter i tur och ordning:
plats, rörelseigenkänning, Bluetooth och plats *Tillåt hela tiden* (som Android 11 och senare bara ger i
inställningarna, kort #226). Sedan lär sig appen varje Bluetooth-enhet som kopplas medan vakten går — även
hörlurar — och startar vakten när en av dem kopplar upp igen. Rörelseigenkänningen startar vakten i bilar
utan Bluetooth. En vakt som startat av sig själv stannar när bilen kopplas från eller rörelseigenkänningen ser att du
lämnat bilen, och varje vakt stannar efter en kvart stilla, som på iPhone (kort #248, 24/9).
*Från bygget efter 0.4.3 (85) (DECISIONS #994):* rörelseigenkänningens *ut ur fordon* stänger inte längre vakten. Den kom vid
rödljus och i köer, och en resa blev många korta pass. Vakten stannar när bilen stått still en kvart, när den inlärda bilens
Bluetooth kopplas från, eller för hand.
*Från 0.4.2 (78), 27/11 (DECISIONS #974):* bara en enhet som säger sig vara en bil lärs in som bilens Bluetooth, inte hörlurar och
klockor. Appen frågar också telefonen var trettionde sekund vad föraren gör, och svaret *i ett fordon* startar vakten, utom den
första fem minuterna efter att föraren själv har stoppat den (från (79), DECISIONS #975; i (78) en halvtimme). Under vippan står om telefonen lyssnar och när den senast märkte ett
fordon, till exempel *Lyssnar sedan 27/11 17.41 · senaste fordonssignal 27/11 17.41*.

*Rättat 1/10 (kort #262 Å4):* brytarens undertext sa *"Startar när bilens Bluetooth kopplas"* — men rörelseigenkänningen är
huvudspåret och startar vakten i vilket fordon som helst, också som passagerare i en buss. Nu: *"Startar när telefonen märker att
du åker bil, direkt om bilens Bluetooth kopplas."* Beteendet är oförändrat; texten säger vad reglaget gör.

**Avsluta vakten från låsskärmen (1/10, kort #262 Å1):** den pågående notisen *Halkvakt aktiv* har knappen **Avsluta vakten** på
Android. Förut gick vakten bara att stoppa genom att öppna appen — Bengts fältrapport 27/9 visade en vakt som stod på i nästan tolv
timmar. Knappen gör samma sak som *Avsluta vakten* i appen, också för autostarten.

**iPhone — vakten vaknar själv (0.3.2):** ge Halkvakt platsen **Alltid**. Då ber appen iOS
väcka den när telefonen lämnar platsen där bilen senast stod (150 meter), följer farten i upp till en och en
halv minut och startar vakten när farten har varit minst 30 km/h i fem sekunder (från 0.4.2, DECISIONS #969; förut 15 km/h på ett enda
läge, som en cykel nådde). Första resan efter installation, när ingen parkering är känd,
väcks den i stället av iOS större platsbyten (Apple anger ungefär 500 meter). Kostar nästan inget batteri.
Inget mer att ställa in. Kan stängas av under Inställningar → *Vaknar själv när du kör*.

*(CarPlay var avslaget i byggena 0.4.0 (49) till 0.4.1 (61), DECISIONS #858. Det är påslaget igen från 0.4.1 (62), DECISIONS #921,
för prov i bil i TestFlight. Appen i App Store har det inte än.)*

**iPhone — vakten startar när Halkvakt öppnas i CarPlay (11/11, DECISIONS #840, kort #380):** öppnas Halkvakt på bilens skärm startar
vakten, om platsen redan är tillåten, *Alltid* eller *Vid användning*, eftersom CarPlay räknas som att appen är öppen. Ingen fråga om
platsen visas på telefonen under körningen. Vakten startar inte om du stoppat den för hand de senaste tio minuterna, och inte om
*Vaknar själv när du kör* är avslagen. Kommer med i nästa bygge efter 0.4.0 (44).

**Bevisat på pappas telefon 31/8** — vakten startade själv utan att han rörde telefonen,
och körläget visade fyra fartkameror sex kilometer fram. Sedan Malmö–Boden 1/9: 100 mil
med självväckningen som enda start.

**Resan håller ihop över pauser (0.3.3):** vakten somnar efter en kvart stilla och vaknar
när bilen rullar igen — men tid och sträcka nollas inte vid varje macka. Vaknar den inom
tre timmar fortsätter samma resa; pausen räknas bort från körtiden. Pappa hittade det: "vi
har kört 50 mil men mätaren står på 23,5." Den räknade rätt — bara sedan senaste pausen.

**Fartkamerorna varnar på rätt sida (0.3.5):** tre varv på samma bugg. Pappa: "den mäter
alltid mot kameran i motsatt färdriktning." Rotorsaken var att Trafikverkets riktning är
dit kameran *tittar* — rakt mot trafiken den fotograferar — inte åt vilket håll trafiken
kör. Vi läste den bakvänt sedan dag ett. Verifierat mot Öjersjö-kameran, ID 14102020:
"norrgående körriktning, bäring 158°". Nu vänd, och toleransen 60 grader.

**Vill du att den startar i första metern** finns två snabbare vägar: säg *"Hej Siri,
starta Halkvakt"*, eller bygg en automation i Genvägar en gång. Guiden — under Inställningar →
*Starta direkt (valfritt)* — ställer först **en fråga: hur kopplar du telefonen i bilen?** och
visar sedan bara de steg som gäller dig:

Knappen *Öppna Genvägar på Ny automation* kommer först och landar på listan över
utlösare. Sedan ett steg per skärm, med det du trycker på i fetstil:

- **CarPlay:** tryck *CarPlay* → bocka *Ansluts* → *Kör direkt* → skriv Halkvakt → *Starta
  vakten* → Klar. Startar när bilens skärm tänds.
- **Bluetooth:** tryck *Bluetooth* → din bil, *Är ansluten* → *Kör direkt* → skriv Halkvakt →
  *Starta vakten* → Klar. Startar när bilen vaknar, bara i din bil.
- **Inte alls:** två delar. Del 1 i Inställningar: *Fokus → Kör* (finns inte Kör i listan:
  *+ → Kör → Anpassa fokus*) → *Aktivera automatiskt → När du kör → Automatiskt*. Del 2 i Genvägar: tryck *Fokus → Kör* → bocka *Slås på* → *Kör direkt* → skriv
  Halkvakt → *Starta vakten* → Klar. Telefonen känner av körningen själv.

Knappen *Öppna Genvägar på Ny automation* i guiden landar direkt på rätt skärm. Går du
in i Genvägar själv: det är fliken **Automation längst ner i mitten** — inte + uppe till
höger på första fliken, det skapar en genväg, inte en automation. Utlösarna (CarPlay,
Bluetooth, Fokus, App) är en lista du scrollar i, inget man söker efter.

I alla tre: välj *Kör direkt* (inte *Fråga innan*). **Det räcker.** Vakten stoppar sig
själv när bilen stått still i en kvart. Svaret går att byta i Inställningar.

Ge Halkvakt platsen **"Alltid"** så startar vakten tyst i bakgrunden och kartan stannar
kvar på skärmen. Med "Vid användning" visas Halkvakt en kort stund vid starten och du
växlar tillbaka till kartan. Siri fungerar också: *"Starta Halkvakt"*. Appen lämnar
aldrig ifrån sig din position av sig själv — det gäller precis lika vid autostart.

## Kommunnotiserna: notisflödet (12/12, DECISIONS #1116; ersätter #1102 och #1105)

Brytaren står på skarp sedan 14/12 (DECISIONS #1132): notiserna går till förare som har sagt ja till dem. Flödet är Malins (11/12).
- **Vem:** bara telefonerna som står i kommunen eller senast stod där. Kommuner där telefonen brukar vara räknas inte längre.
- **När:** när som helst 06–21, direkt när halkan rapporteras. Det som rapporteras på natten går 06.00. Aldrig på natten.
- **Högst en halknotis per kommun och dag**, också för den som lämnar kommunen och kommer tillbaka. SMHI:s varningar går alltid ut, också samma
  dag som en halknotis och i en halkperiod; bara en lika hög eller högre varning från SMHI samma dag stoppar en ny (DECISIONS #1149).
- **Steg 1, enstaka halka** (halt färre än 10 av de senaste 30 dagarna): *Halka i Lund* varje halkdag, och *Det kan frysa på i Lund*
  vid frysrisk som inte fanns i går.
- **Steg 2, halkperiod** (den tionde halkdagen på 30 dagar): *Halkperioden har börjat i Lund*, med beskedet om påminnelsen i veckan först i texten. Sedan en påminnelse varje måndag från
  06.30, *Halka råder i Lund*, en notis vid frysrisk som inte fanns i går, och *Halkperioden är över i Lund* efter 7 dagar i rad utan
  halka. Ingen notis varje dag: det blir brus där halka är vanlig.
- **Steg 3, ny kommun:** har telefonen stått still minst 10 minuter i en kommun som fick dagens notis innan den kom dit, och faran
  gäller fortfarande, får den notisen. I en kommun med halkperiod får den *Halkperiod i Lund*, och rutan säger att halknotiserna då går en gång i veckan. En gång per kommun och dag.
- **Rutan:** ett tryck på notisen öppnar en ruta med rubriken, texten, *Varför du fick den* och *Vad händer sen* (till exempel att
  nästa påminnelse kommer måndag 21/12, och att ingen notis fram till dess betyder att halkan fortsätter som vanligt).

**Från 0.4.5 på iPhone och Android (DECISIONS #1152).** Orden om kommunnotiserna säger vad som kommer. De ersätter orden i
avsnitten ovan, och skärmbilderna visar de gamla orden tills versionen är byggd:
- **Bladet *Varningar inom din kommun*:** *Du får veta när det är halt i kommunen där telefonen står eller senast stod, även när vakten inte är på. Högst en notis om dagen, och när SMHI varnar.* *Det här sparar vi:* *Vi sparar kommunen där telefonen är när du öppnar appen och när vakten stannar, kopplat till ett slumpat nummer. Aldrig din exakta position. Halka är säsongsbunden, så kommunerna sparas från en vinter till nästa. Läs mer eller ta bort delning när du vill under Integritet.* Samma ord står i rutan på introduktionens fråga.
- **Reglaget *Varningar inom kommunen*, på:** *En notis när det är halt i kommunen, högst en om dagen, och vid varningar från SMHI.*
- **Introduktionen:** *Din kommun*: *Få veta när det är halt i kommunen där telefonen står, innan du åker.* Slutskärmen: *En notis när det är halt i kommunen, inte bara när du kör.* Utan kommundata: *Godkänn att vi använder din kommun, så får du en notis när det är halt där.*
- **Bladen bakom ⓘ:** *Högst en om dagen, och när SMHI varnar* i stället för *större varningar*.
- **Dela min kommun:** *Vi sparar kommunen där telefonen är när du öppnar appen och när vakten stannar, kopplat till ett slumpat nummer. Ger en notis när det är halt i din kommun och när SMHI varnar.*
- **Rutan som en kommunnotis öppnar** har sist en ruta med gul kant: *Se till att Halkvakt är igång under körningar, så får du varningar längs vägen med röst och notiser.*

**Från nästa Android-version efter 0.4.8 (110) (DECISIONS #1200): knappen i rutan.** Kan vakten inte starta själv har rutan som en kommunnotis
öppnar knappen *Låt vakten starta själv* över *Okej*. Trycket öppnar *Inställningar → Start* och Androids egna rutor över den, och sidan visar
om självstarten blev på eller vad som är kvar. Knappen syns inte när självstarten är på eller när föraren själv har slagit av den. iPhone berörs
inte. Texten om halkan på bilden är provets, inte serverns.

![Kommunnotisens ruta med knappen](produktbok/android-v2-kommunrutan-sjalvstart.png)

## Bannern över kartappen

Kör du med Google Maps eller Apple Kartor framme ligger Halkvakt i bakgrunden. När
rösten varnar visas då en kort banner högst upp — samma ord som rösten säger — i åtta
sekunder, sedan försvinner den själv. Ingen knapp, inget att trycka på, inget ljud
utöver rösten. Bannern är ögats kvitto; rösten är budskapet.

Har du Halkvakt framme visas i stället varningskortet i appen. På iPhone bryter bannern
igenom Fokus-läget "Kör"; på Android bryter den inte igenom Stör ej. Telefonen frågar om notiser får
visas — på iPhone i introduktionen eller vid första starten, på Android första gången du trycker Starta.
Säg ja, annars uteblir bannern (rösten talar ändå).

## Senast sagt

Sedan skinnet v4 (2/10) lika på båda plattformarna: under körning står *Senast sagt · HH:MM* med repliken i den streckade
rutan i *På vakt* (*Tyst så länge* innan rösten har talat), och efter turen står varje replik i kvittot på *Redo* (01b)
tills nästa tur. Den gamla raden under knappen och Androids *Senast sagt* på hemskärmen är borta.

*(Borttagen 4/12, DECISIONS #1041.)* **Facitknappen (betatestet, 16/9):** för betatestare på Redo, under den senast sagda repliken, två knappar, *Stämde* och *Stämde inte*.
Ingen fritext — inte i en bil. Svaret sparas i telefonen och skickas när bilen stått stilla en
halv minut, direkt om vakten är av, eller när appen öppnas; aldrig medan bilen rullar. Det som
skickas är varningens id, klockslaget, svaret och appens namn och version — inget annat. Knapparna
finns bara om du slagit på betatestet i Inställningar. Ändrar du dig ersätter det nya svaret det
gamla. (Facitet är beslutet i DECISIONS #186 — betatestare med samtycke i känd krets; löftet till
allmänheten är orört.)

*Rättat samtidigt:* kortet visade den äldsta sparade repliken, inte den senaste — synligt först
när knappen skulle sitta på rätt varning.

## Efter resan (20/9)

*(Borttaget ur iPhone-appen 4/12, DECISIONS #1041: kortet, notisen och missarna nedan är historik.)*

**Frågan kommer till dig — du letar aldrig.** När vakten stannar, antingen för att du avslutar den
eller för att bilen stått still en kvart, och resan lämnat varningar du inte svarat på, kommer en
notis: *"Resan klar — stämde alla 3 varningarna?"* Den bär knapparna i sig. **Ett tryck på "Ja, alla
stämde" räcker, direkt på låsskärmen — appen behöver aldrig öppnas.**

*"Något stämde inte"* öppnar appen i stället, för en avvikelse måste pekas ut på en rad. Överst på
*Redo.* ligger då ett kort med **resans varningar, en rad var med klockslag och text** (på iPhone bara
de obesvarade), och *Stämde* /
*Stämde inte* på varje. Kortet står kvar tills allt är besvarat, eller ett dygn — sedan tiger det. Ett
svar på en resa man inte minns är inte ett facit, det är en gissning.

**Svarar du inte skickas ingenting.** Tystnad räknas aldrig som ja. Det är hela skillnaden mot att
automatisera svaret: tystnad betyder lika ofta *"såg inte"*, *"kunde inte bedöma"* eller *"telefonen
låg i fickan"*.

Det som skickas är som förut och inget mer: varningens id, klockslaget, ditt svar och appens namn och
version. Notisen finns bara om du själv slagit på betatestet i Inställningar.

*Rättat 1/10 (kort #279, bygge 19):* på iPhone rullar *Redo.* och körläget när innehållet är högre än skärmen — ett kort med fyra
varningar klipptes förut till *"stämde alla 4 varning…"* och gick ut under status- och flikraden. Knapparna *Stämde* / *Stämde
inte* finns på ett ställe: raden under *Senaste tur* göms medan kortet visas. Kortet säger bara till när en sändning misslyckats
(*"Kunde inte skicka …"*); en besvarad varning försvinner ur kortet, en vald miss får ordet *Skickad*, och kvittot *"Skickat
13:48 (4 svar)"* står under *Senaste tur* när allt är besvarat — aldrig längre gårdagens kvitto under dagens varningar. Klockslag
och datum skrivs på svenska oavsett telefonens språk (*1 okt. 12:39*, inte *1 Oct at 12:39*). Skärmbilderna i det här avsnittet
byts när bygge (19) finns.

*Rättat 4/10 på Android (`docs/TILL-AXEL-BYGGE-19.md` Android 1):* samma regler som på iPhone. Kortet efter resan säger bara till
när en sändning under den här resan misslyckats, en vald miss får ordet *Skickad*, kvittot böjer *1 miss*, och under *Senast sagt*
står bara en sändning som är yngre än varningen — aldrig gårdagens kvitto. Spärren mot dubbeltryck väntar på Axels beslut (4a).

### När appen var tyst — missarna (26/9, kort #203 lager 2)

Det maskinen inte kan se är sina egna missar: det var halt och rösten teg. **I bilen räcker ett ord eller ett tryck.** På iPhone:
*"Hej Siri, appen missade i Halkvakt"* (eller *"halt här i Halkvakt"*). På båda plattformarna finns en stor knapp i körläget,
**Appen missade** — Androids väg, iPhones reserv. Appen sparar klockslaget, **närmaste mätstation** och närmaste halkavsnitt inom
2 km, som id:n; ingen koordinat. Stationerna finns i telefonen sedan 26/9 (alla 851, i samma anonyma hämtning som kamerorna).
Ett andra tryck, eller ett andra *"appen missade"*, inom en minut är samma miss: knappen svarar *"Redan markerat 08:52."* och Siri
*"Redan markerat."* En miss hör till en körning, så när vakten är av svarar Siri *"Vakten är inte igång. En miss markeras under
körningen."* (0.3.11, DECISIONS #461).

**Efter resan** står missen som en rad i kortet: *"08:52 · Du markerade: appen missade — vad?"* med **Halka / Vatten / Vilt /
Olycka / Annat**. Först när du valt skickas den — en omarkerad miss skickas aldrig. Bar resan bara missar frågar notisen *"Du
markerade att appen missade något — vad var det?"*, utan knappar: valet görs i appen.

Under resan kan du också säga *"Hej Siri, stämde inte i Halkvakt"* — svaret gäller den senaste varningen om den är yngre än tio
minuter, och Siri säger *"Tack."* Siri lyssnar, inte appen: ingen mikrofonbehörighet.

**Det som skickas för en miss:** klockslaget, ditt val, stationens och halkavsnittets id och appens namn och version. Brytarens
text säger det: *"Markerar du att appen missade något skickas också klockslaget och närmaste mätstation — det säger ungefär var
du var just då."* (Axels villkor för ja:et, DECISIONS #267.)

## Versionerna

| Version | Datum | Vad |
|---|---|---|
| 0.3.0 (3) | 31/8 | Första TestFlight. Rösten, Siri, körläget. |
| 0.3.1 (4) | 31/8 | Autostart, heads-up-banner, "Senast sagt", introduktionen. |
| 0.3.2 (5) | 31/8 | Självväckningen: parkeringsstaket 150 m + fartprov. Pappas Bodenversion. |
| 0.3.3 (6) | 2/9 | Skinnet v3, ikonsetet, Om-fliken bort, resan över pauser, broarna vilande. |
| 0.3.4 (7) | 2/9 | Kameratoleransen 60°, vägnumret i rösten. Byggd med rött kontrakt — *ogiltig*. |
| 0.3.5 (8) | 2/9 | Kamerariktningen vänd 180°. Första bygget med grönt kontrakt i alla tre motorer. |
| 0.3.6 (9) | 16/9 | Facitknappen *Stämde / Stämde inte* + betatest-brytaren i iOS (DECISIONS #203), Om-undantaget ordagrant, spärren 10 s (#127), fotostudio-kroken. TestFlight-uppladdning: Axel. |
| 0.3.7 (10) | 16/9 | Svaret skickas direkt när man trycker med vakten av (bilen står stilla) — förut väntade det på nästa appstart (DECISIONS #208). |
| 0.3.8 (11) | 18/9 | Nytt bygge med facitknapparna — 0.3.7 (10) i TestFlight saknade dem (DECISIONS #240). |
| 0.3.9 (12) | 20/9 | Rösten tystnar inte längre med släckt skärm för den som svarat "när appen används" (DECISIONS #273, #275). |
| 0.3.9 (13) | 23/9 | **Efter resan** (DECISIONS #277), rättad behörighetsruta, viltvarningen på Trafikverkets djur (#318), integritetsmanifestet. Uppladdad till Apple 23/9 — App Store-kandidaten. |
| 0.3.9 (14) | 23/9 | Gamla facitsvar stoppar inte kön längre; löftet i appen = integritetspolicyn. |
| 0.3.9 (15) | 24/9 | Undantagstexten nämner appens namn och version, körläget visar när repliken sades (DECISIONS #348). |
| 0.3.9 (16) | 26/9 | Vägdatan laddas om var 30:e minut under resan, också utan nät (kort #258, DECISIONS #371). |
| 0.3.9 (17) | 26/9 | Reglaget *Längsta förvarning* 400–1 200 m, körläget säger *som längst* (kort #259, DECISIONS #374). |
| 0.3.9 (18) | 26/9 | Missarna: *Appen missade* i körläget, Siri-fraserna *stämde inte* och *appen missade*, missraderna efter resan (kort #203 lager 2, DECISIONS #379). Aldrig arkiverad — (15)–(18) nådde en telefon först med (19); (14) var uppladdad 23/9 och i *Kompisarna* sedan Beta App Review 26/9. |
| 0.3.9 (19) | 1/10 | Skärmarna rullar, facitknapparna på ett ställe, statusraden bara vid fel, svenska klockslag, *lämnar inte telefonen av sig själv* (kort #279, DECISIONS #430) — plus allt i (14)–(18). **Uppladdad till Apple 1/10 22:25** ur 4f88513, **godkänd för *Kompisarna* 22:34** (samma versionsnummer som det granskade (14) ⇒ automatiskt); första bygget som bär #258, #259 och #203 lager 2. |
| 0.3.10 (22) | 2–3/10 | Skinnet v4 ur designöverlämningen v2: varningskortet i helskärm, *Redo.*, körläget, introduktionen och inställningarna (kort #284, DECISIONS #443/#444). Släppt av Axel 3/10. |
| 0.3.11 (23) | 4/10 | Självstoppet mäts på förflyttning, inte på ett mätvärde: en promenad efter resan håller inte längre vakten vid liv. På Android läser en stillastående telefon GPS glesare. Ett dubbeltryck på *Appen missade* blir en miss, och Siri markerar inga missar när vakten är av (kort #262 Å2/Å3, DECISIONS #461). |
| 0.3.12 (24) | 11/10 | **Frysrisken efter regnet, märkt beta (S3):** rösten säger *"Halkvakt tror: frysrisk framöver."* och kortet visar *BETA* och *Halkvakt tror — efter regnet* när vägbanan är +1…+3 °C, fallit minst 0,8 °C på 30 minuter och regnet slutat inom 2 timmar (DECISIONS #524, #526). |
| 0.3.13 (26) | 16/10 | **Halka enligt kandidaten, märkt beta (nivå 2):** rösten säger *"Halkvakt tror: halka framöver."* och kortet visar *BETA* och *Halkvakt tror — modellerat* när modellens vägyta är 0 °C eller kallare och ett mätt fuktbesked finns, en gång per sträcka; varningen talar sist av alla och följer reglaget *Halka* (DECISIONS #577). Kan stängas av från servern utan nytt bygge (#578), och tiger i två minuter efter Trafikverkets halkvarning för samma sträcka (#581). |
| 0.3.13 (27) | 17/10 | Kandidatens tak: högst en *"Halkvakt tror: halka framöver."* per 10 minuter (DECISIONS #606). Första bygget som TestFlight-flödet i Actions laddade upp (körning 38993725899; #582, #606). Android (27) låg i Play Console 17/10 men vägrades i internt test, eftersom den var inriktad på API 35 och Play kräver 36 (a874fbb1, #682). |
| 0.3.13 (28) | 17/10 | Fartkollen avslutas när vakten startas för hand, så att vakten inte tappar positionen (kort #359, DECISIONS #620). Android (28) ur Axels gren `claude/target-sdk-36` (targetSdk 36) låg i internt test på Axels Android 17/10, där rösten och notisen teg (3cd31a97; #681 punkt 2, #682). |
| 0.3.13 (29) | 18/10 | Halkzonen: hala sträckor inom 500 m från varandra är en zon för reprisregeln, så en korsning ger en *halka* i stället för tre (DECISIONS #621, #624, #632). |
| 0.3.13 (30) | 18/10 | Favoriternas steg 2 på iPhone och Android: brytaren *Erbjud att spara resor* i fliken *Favoriter* och frågan efter resan (DECISIONS #625, #633, #634). |
| 0.3.13 (31) | 18/10 | Favoriternas rapport längs resan, med *Dit / Hem* och igenkänningen (DECISIONS #637, #639, #640). Android versionCode 31 i takt. |
| 0.3.13 (32) | 19/10 | Trafikverkets påverkan i rapportens text (#641), rösten släpper musiken efter repliken (#642), och skärmens bakgrund bakom klockan så att texten inte rullar upp under statusfältet (#643). Bär också raden om gammal väglagsdata, som togs bort ur koden 20/10 (#647). Ingen av (27)–(32) är skickad till App Review; inskicket görs med (33) (#681). |
| 0.3.13 (33) | 23/10 | Spärren för efterhalkan (S3) också i favoriternas rapport (#677, #679), Betatest bara i testbyggen: i App Store-versionen syns varken brytaren eller frågan efter resan, och integritetsraden säger *"Inget konto, och inget skickas."* (#681), Android-lagningarna och targetSdk 36 (#1029). Uppladdat 23/10 (TestFlight-flödet 39905409183 på d240c1b); inskicket till App Review görs med (33) (#681). |
| 0.3.13 (34) | 24/10 | Rättelserna efter Axels prov på (33): SMHI-nivån i klartext (*Gul varning*), *Spara resan?* klipps inte, *INGA VARNINGAR SENASTE TUREN* efter en tur utan varningar (bara iPhone), flikraden göms bakom tangentbordet och minsta resa 2 km och 5 minuter (DECISIONS #701). Skickad till App Review 24/10 och godkänd enligt Bengt (#713). |
| 0.3.14 (35) | 29/10 | Fas 2 av kedjans takt: appen hämtar ur hinken med Pages som reserv, kollar strax efter varje väntad publicering och mäter varje resa under Betatest, avsnittet *Mätningen* (DECISIONS #741). Uppladdat 29/10 (TestFlight-flödet 40909018044). |
| 0.4.0 (41) | 6/11 | Favoriter 2a: frågan efter resan som notis med namnfält, dagens resor (högst tre, dit och hem som en), Byt namn, taket synligt och raderna på Redo i båda apparna; CarPlay på iPhone: listan på bilens skärm och varningsbannern i bilen; kraschen vid ett tryck på en notis rättad (DECISIONS #817). |
| 0.3.14 (36) | 30/10 | Favoriternas rapport: *Rapporten från HH:MM* under *Läget från*, och förra kollen sparas bara när hämtningen lyckades (åtgärdslistan B7-05 och B7-24, DECISIONS #686, PR #1279). Uppladdat 30/10 (TestFlight-flödet 41026622176). |
| 0.3.15 (37) | 1/11 | **Räknaren** (DECISIONS #772): appen räknar anonymt introduktionen, platsbehörigheten (*Alltid* / *När appen används* / nekad), vaktens starter och den första varningen — ett ord per händelse till `app-raknare`, en rad per dygn, inget om vem. Integritet säger det; *"inget skickas"* struken. Android versionCode 37 i takt. |
| 0.3.16 (38) | 4/11 | **Räknarens sex områden** (DECISIONS #787): version och kohort på varje ord, notiserna och första starten, aktiva dygn, vaktpasset (startsätt, längd i fyra hinkar, slut; ingen sträcka), varningarna, ändrade inställningar och fel. Integritet säger det med ny mening. Android versionCode 38 i takt. |
| 0.3.17 (39) | 7/11 | **Motorns rutnät** (DECISIONS #795, #816): varje GPS-punkt prövar bara farorna i sin egen ruta, med samma svar som hela svepet, och en hal sträcka hoppas över när dess ruta ligger längre bort än försprånget (#789). Inget som föraren ser eller hör ändras. Bygget behövs innan storstädernas punkter slås på (kort #378). |
| 0.4.0 (42) | 10/11 | **Tipsa en vän, Tyck till och Betygsätt** (DECISIONS #829): tre rader under etiketten *HALKVAKT* i Inställningar, och kortet *Kör någon du känner samma vägar?* på Redo. efter femte vaktpasset. Bygger på 0.4.0 (41). |
| 0.4.0 (43) | 10/11 | **Facitknapparna på Redo.** (kort #998): ordet syns i den valda knappen, och raden *SENAST SAGT · tid* med varningens text står ovanför *Stämde* och *Stämde inte*, så att det framgår vilken varning svaret gäller. |
| 0.4.0 (44) | 11/11 | **En besvarad varning frågas inte om igen** (kort #999): *Stämde / Stämde inte* står kvar med *Tack* medan startskärmen visas och är borta nästa gång den visas. Gäller båda apparna. |
| 0.4.0 (48) | 13/11 | **Nya introduktionen** (kort #651, DECISIONS #851): sex steg i stället för fyra sidor. Före varje ruta från iOS står vilken knapp som ska väljas, och varje svar har sitt eget läge. Alla fem varningarna visas, med fartkamerorna i rubriken. *Testa rösten* finns bara i Inställningar. Bara iPhone. Första iPhone-bygget med **småvägsrösten** i koden (DECISIONS #828, #844, #846); den tiger tills brytarna på servern slås på. |
| 0.4.0 (49) | 13/11 | **Utan CarPlay** (DECISIONS #858): bygget till granskningen har CarPlay avslaget. Rösten hörs som förut; varningen visas inte på bilens skärm, och vakten startar inte av att Halkvakt öppnas där. Dessutom står sidan om *Alltid* i introduktionen kvar bakom iOS ruta tills den är besvarad. |
| 0.4.3 (94) | 4/12 | **Betatestet bort och kommunlistan 12 månader** (DECISIONS #1041): sidan Betatest med Mätningen, Provkörning och Felsökning, facitknapparna, *Efter resan*, *Appen missade något* och Siri-fraserna *Stämde inte*, *Appen missade* och *Halt här* är borta; Integritet säger *Ett undantag … platsdelningen*; frågan och bladet säger 12 månader med skälet; efterhalkan (S3) av för alla. |
| Android 0.4.0 (49) | 13/11 | **Introduktionen i Android** (kort #652, DECISIONS #862): sju skärmar i fem steg, med självstarten som eget steg och ett läge per svar i Androids rutor. Raden *Visa introduktionen igen* i Inställningar. Räknaren säger `onboarding_klar` en gång, som iPhone. |
| Android (CI) | 16/9 → | Facitknappen och betatest-brytaren (S4, DECISIONS #202), Efter resan (20/9), viltvarningen på Trafikverkets djur (22/9), omladdningsloopen lagad och reglaget (26/9), missarna (26/9). **0.3.9 (18)**, samma nummer som iOS (DECISIONS #377). |

Android bar versionsnumret 0.3.1 (4) från 31/8 till 26/9, fast CI byggde den ur main med skinnet v3, facitknappen
och Efter resan; sedan 26/9 bär den 0.3.9 (17) som iOS, rättat före första Play-uppladdningen som låser spåret.

↪ **23/10 (DECISIONS #683):** (27) och (28) låg i Play Console 17/10, i internt test. (27) vägrades, eftersom den var inriktad
på API 35 och Play kräver 36 (a874fbb1). (28) kom ur Axels gren `claude/target-sdk-36` och låg i internt test på Axels Android,
där rösten och notisen teg (3cd31a97; #681 punkt 2, #682). Main byggde med targetSdk 35 tills Axels
PR #1029 slogs ihop 23/10 (df224bba). Från (33) är det 36 (rättat 23/10, #686). Ingen Android-version har gått ut i ett slutet test eller i produktion (kort #219).

## Vad vi lärde oss om oss själva (13/9)

Tre gånger på två veckor gjorde vi samma fel: verifierade att något *fanns* i stället
för att det *fungerade*. Manifestet låg på CDN men appen förkastade det. Vakthunden
larmade grönt men kunde inte larma rött. En check fanns i loggen och på tavlan men inte i
drift. Var gång fångades det av att någon — oftast pappa — krävde bevis i stället för
påstående. Läxan står i CLAUDE.md: *ligger filen på CDN är inte samma sak som appen tog
emot den.*

Och det bästa beslutet togs från förarsätet, inte från loggen: när mätningen sa att
rösten upprepade sig för mycket, sa pappa att det är halt hela tiden, och att någon säger
det är rätt. Han hade rätt.