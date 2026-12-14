-- Kommunnotisernas beskrivning i admin (Releaser), granskad 14/12 på Malins begäran: det som måste ses över före släppet är gult
-- (==text==, som sidan visar gulmarkerat), Notiserna följer skärmarna som de ser ut nu (den gula rutan, N8:s mening, N9 som
-- råkat bli en kopia av N8), krock 7 är omskriven och krock 8 är ny, och *Hur vi vet att det fungerar* säger vad som går att
-- mäta i dag och vad som inte gör det (räknaren har inget ord för kommunnotisen). Bara admindata. Skrivs bara om ingen ändrat
-- beskrivningen sedan sql/189.
UPDATE admin_releaser
SET prd = $prd$# Kommunnotiserna: halka där du står

**Release:** iPhone 0.4.4 och Android 0.4.4 · **I TestFlight:** iPhone 0.4.4 (105), Android versionCode 101 · **Status:** förslag, inte släppt
**Ansvarig:** Axel · **Underlag:** DECISIONS #1116 (notisflödet), #1105, #1032, #1053 och #1054 (kommunfrågan i de publika släppen), #1034 (Android genom Firebase)

> Beskrivningen är ett förslag som kommenteras här innan releasen går ut. Markera en rad för att kommentera just den. Det som står under *Öppna frågor* och *Krockar* ska vara besvarat före släppet.

**Skärmarna:** [Kommunnotiserna 0.4.4 – användarresor](https://claude.ai/artifact/Wf7XuRyBV2Qg1PSdjWCoNP) visar varje notis som den ser ut på låsskärmen och när föraren öppnar den, med de riktiga texterna ur servern och apparna, och fem personer genom en vecka.

> ==Gult== är det som måste ses över före släppet: krockar, öppna frågor, texter som bara finns i skärmarna och mått som inte går att mäta i dag. Stryk markeringen (`==`) i texten när punkten är löst.

## Problemet

En förare som inte har vakten igång får i dag ingen förvarning om att det är halt där bilen står. Halkvakt säger bara till under körning. Malin och Axel vill att appen säger till en gång när det blir halt i den kommun där telefonen står, men utan att bli brus: en förare som får en notis varje dag under en hel vinter slutar läsa dem, och en notis under körning stör.

## Så fungerar det

### Varifrån informationen kommer

1. **Trafikverket** rapporterar väglaget per vägavsnitt i sitt öppna API: en klass (Normalt, Besvärligt (risk för), Mycket besvärligt, Is- och snövägbana) och ibland ord som *Isfläckar* eller *Nysnö*. Vägväderstationerna mäter vägytans temperatur, fukt och nederbörd.
2. **SMHI** ger sina varningar, till exempel gul varning för blixthalka.
3. Allt samlas i **lägesfilen** (live.json), samma fil som telefonerna laddar ner för rösten i bilen.
4. **Var tionde minut** läser servern lägesfilen och frågar **samma regel som rösten**: ett vägavsnitt räknas som halka när klassen är Besvärligt eller värre, eller när ett halkord står i texten. En station ger frysrisk när vägytan är högst 1 °C och blöt. En sträcka räknas i varje kommun den går genom.
5. Resultatet är **kommunens läge just nu**: halka ja eller nej, frysrisk ja eller nej. Varje halkdag sparas, så att servern vet hur många av de senaste 30 dagarna som varit hala.
6. **Flödet** väljer vilken notis kommunen ska ha (se reglerna nedan), och till vilka telefoner: bara de som står i kommunen eller senast stod där, som sagt ja till kommunen och har reglaget på.
7. Notisen går genom **Apple** (iPhone) och **Google** (Android). På låsskärmen syns rubrik och text. Trycker föraren öppnas **rutan** med *Varför du fick den* och *Vad händer sen*.

Källa i koden: engine/src/kommunfara.ts (regeln), sql/161 (kommunens läge), sql/183 (flödet och texterna), sql/157 (SMHI).

### Så blir rapporten en notis

| Från Trafikverket eller SMHI | Regeln | Notisen (utan halkperiod) |
| --- | --- | --- |
| E22 i Lund, klass Besvärligt (risk för) | Klassen räcker | **Halka i Lund** · Trafikverket rapporterar halt väglag på vägar i kommunen i dag. Ta det lugnt, Halkvakt säger till var. |
| Väg 108 i Lund, klass Normalt, texten *Isfläckar* | Ordet *is* räcker | **Halka i Lund** |
| Väg 13 i Höör, klass Normalt, texten *Nysnö* | *Snö* räknas också inne i ett ord | **Halka i Höör** |
| Väg 11 i Sjöbo, texten *Halkbekämpning pågår* | En åtgärd, ingen fara | Ingen notis |
| Station i Hörby: 0,4 °C och blöt, ingen frysrisk i går | Frysrisk | **Det kan frysa på i Hörby** · Vägen är blöt och nära noll vid mätstationer i kommunen, så det kan frysa på. Ta det lugnt, Halkvakt säger till var. |
| En sträcka genom Lund och Staffanstorp, Besvärligt | Räknas i båda | **Halka i Lund** och **Halka i Staffanstorp** |
| SMHI: gul varning för blixthalka över Göteborg | SMHI:s egen | **Gul varning för blixthalka i Göteborg** · Gäller nu och till omkring tis 15/12 kl. 18, enligt SMHI. |
| Normalt väglag och torra stationer i Malmö | Inget talar | Ingen notis |

Vägnummer och platser är exempel. Texterna är de som servern skickar.

### Reglerna och vad de gör

| Läget i kommunen | Notisen | Varför du fick den (rutan) |
| --- | --- | --- |
| Halt i dag, färre än 10 halkdagar på 30 | **Halka i Lund**, en gång per dag | Halka är ovanligt i Lund: det har varit halt 4 av de senaste 30 dagarna. Därför får du en notis varje dag det blir halt. |
| Den tionde halkdagen på 30 | **Halkperioden har börjat i Lund** | Det har varit halt 10 av de senaste 30 dagarna i Lund. När halka är så vanlig blir en notis varje dag brus, så nu är det halkperiod. |
| Halkperiod, måndag från 06.30 | **Halka råder i Lund** | Det är halkperiod i Lund: halt 14 av de senaste 30 dagarna. Då får du en påminnelse i veckan i stället för en notis varje dag. |
| Halkperiod, andra dagar utan något nytt | Ingen notis | Påminnelsen sa: ingen notis betyder att halkan fortsätter. |
| Frysrisk som inte fanns i går | **Det kan frysa på i Lund** | Vägen är blöt och nära noll vid mätstationer i Lund, och i går fanns ingen frysrisk där. |
| 7 dagar i rad utan halka i en halkperiod | **Halkperioden är över i Lund** | Trafikverket har inte rapporterat halka i Lund på 7 dagar. |
| Telefonen kommer till en kommun som fått dagens notis och står still 10 minuter | Kommunens notis | Telefonen har stått still i Eslöv en stund, och Eslöv fick dagens notis innan du kom hit. Faran gäller fortfarande. |
| Telefonen kommer till en kommun med halkperiod | **Halkperiod i Eslöv** | Telefonen har stått still i Eslöv en stund, och där är det halkperiod: halt 12 av de senaste 30 dagarna. |
| SMHI-varning | **Gul varning för … i …** | SMHI har utfärdat en varning för Göteborg, där telefonen står. |
| Kl. 21–06, reglaget av, eller kommunen har redan fått dagens notis | Ingen notis | |

### Personerna

- **Anna i Lund, halka sällan** (4 av 30 dagar): en notis varje halkdag, en gång om dagen, och *Det kan frysa på* när frysrisken är ny. Dagar utan halka är tysta.
- **Erik i Kiruna, mycket halka** (22 av 30): halkperiod. En påminnelse på måndagar, annars tyst. SMHI:s varningar kommer ändå. När det varit 7 dagar utan halka får han *Halkperioden är över*.
- **Sara pendlar Lund–Malmö**: Lunds notis hemma på morgonen, ingen under körningen, Malmös när hon stått på jobbet i 10 minuter. Kommer hon hem till Lund samma dag får hon Lunds notis en gång till (se *Krockar*, punkt 6).
- **Johan kör Göteborg–Borås utan halka**: ingen notis på fyra dagar. En kväll med frysrisk i Borås medan han står där ger en notis; efter kl. 21 kommer ingen.
- **Lisa bor i Malmö men är i Åre**: *Halkperiod i Åre* när hon kommit dit, påminnelsen på måndag, och ingen notis om halkan hemma i Malmö.

Varje person finns som en tidslinje med notiserna på skärmarna.
## Notiserna

Varje notis som kan komma, med det som syns innan föraren trycker. Rubriken och texten är exempel för Lund, Eslöv och Göteborg ur sql/183 och sql/157. Bilden visar låsskärmen och rutan som öppnas när föraren trycker på notisen, samma som skärmarna i Claude Design.

Hur mycket som syns beror på telefonen och hur stor texten är, så kolumnerna är uppskattningar. På iPhone får rubriken en rad, ungefär 35 tecken, och texten upp till fyra rader, ungefär 150 tecken. På Android får en hopfälld notis en rad rubrik, ungefär 39 tecken, och en rad text, ungefär 43 tecken. Drar föraren ut notisen syns allt.

| Notisen | Rubrik (tecken) | Text (tecken) | Syns på iPhone | Syns på Android, hopfälld | Bild |
| --- | --- | --- | --- | --- | --- |
| N1 Halka, ingen halkperiod | Halka i Lund (12) | Trafikverket rapporterar halt väglag på vägar i kommunen i dag. Ta det lugnt, Halkvakt säger till var. (102) | Allt | **Halka i Lund** Trafikverket rapporterar halt väglag på… | [N1](https://admin.halkvakt.se/bilder/kommunnotiser/N1.jpg) |
| N2 Halkperioden börjar | Halkperioden har börjat i Lund (30) | Det har varit halt minst 10 av de senaste 30 dagarna. Från nu får du en påminnelse i veckan i stället för varje dag. (116) | Allt | ==**Halkperioden har börjat i Lund** Det har varit halt minst 10 av de senaste…== | [N2](https://admin.halkvakt.se/bilder/kommunnotiser/N2.jpg) |
| N3 Påminnelse på måndag | Halka råder i Lund (18) | Halkperioden fortsätter. Kör säkert, Halkvakt varnar på vägen. (62) | Allt | **Halka råder i Lund** Halkperioden fortsätter. Kör säkert… | [N3](https://admin.halkvakt.se/bilder/kommunnotiser/N3.jpg) |
| N4 Frysrisk, ingen halkperiod | Det kan frysa på i Lund (23) | Vägen är blöt och nära noll vid mätstationer i kommunen, så det kan frysa på. Ta det lugnt, Halkvakt säger till var. (116) | Allt | **Det kan frysa på i Lund** Vägen är blöt och nära noll vid… | [N4](https://admin.halkvakt.se/bilder/kommunnotiser/N4.jpg) |
| N5 Frysrisk i en halkperiod | Det kan frysa på i Lund (23) | Vägen är blöt och nära noll vid mätstationer i kommunen, så det kan frysa på. Ta det lugnt, Halkvakt säger till var. (116) | Allt | **Det kan frysa på i Lund** Vägen är blöt och nära noll vid… | [N5](https://admin.halkvakt.se/bilder/kommunnotiser/N5.jpg) |
| N6 Halkperioden är över | Halkperioden är över i Lund (27) | Ingen halka rapporterad på 7 dagar. Du får en notis nästa gång det blir halt. (77) | Allt | **Halkperioden är över i Lund** Ingen halka rapporterad på 7 dagar. Du får… | [N6](https://admin.halkvakt.se/bilder/kommunnotiser/N6.jpg) |
| N7 Ny kommun, efter dagens notis där | Halka i Eslöv (13) | Trafikverket rapporterar halt väglag på vägar i kommunen i dag. Ta det lugnt, Halkvakt säger till var. (102) | Allt | **Halka i Eslöv** Trafikverket rapporterar halt väglag på… | [N7](https://admin.halkvakt.se/bilder/kommunnotiser/N7.jpg) |
| N8 Ny kommun med halkperiod | Halkperiod i Eslöv (18) | Det är halkperiod här. Kör säkert, Halkvakt varnar på vägen. (60) | Allt | **Halkperiod i Eslöv** Det är halkperiod här. Kör säkert… | [N8](https://admin.halkvakt.se/bilder/kommunnotiser/N8.jpg) |
| N9 Varning från SMHI | Gul varning för blixthalka i Göteborg (37) | Gäller nu och till omkring tis 15/12 kl. 18, enligt SMHI. (57) | ==**Gul varning för blixthalka i…** Gäller nu och till omkring tis 15/12 kl. 18, enligt SMHI.== | **Gul varning för blixthalka i Göteborg** Gäller nu och till omkring tis 15/12 kl… | [N9](https://admin.halkvakt.se/bilder/kommunnotiser/N9.jpg) |

Det här betyder:

- **iPhone** visar hela notisen i åtta av nio. ==SMHI:s rubrik kan klippas redan i Göteborg (37 tecken), och med ett långt kommunnamn kan fler rubriker klippas, till exempel *Halkperioden har börjat i Upplands Väsby* (40 tecken).==
- **Android** klipper texten i alla nio, men rubriken bär oftast beskedet. ==Undantaget är **N2 Halkperioden har börjat**: det viktiga, att föraren från nu får en påminnelse i veckan i stället för varje dag, syns inte förrän notisen dras ut. *Att se över, Malin och Axel.*==
- ==I **rutan** står i skärmarna en gul ruta på alla nio: *Se till att Halkvakt är igång under körningar, så får du varningar längs vägen med röst och notiser.* Den finns inte i appen (sql/183, KommunRuta.swift, KommunRuta.kt) och måste byggas in på båda plattformarna om den ska med (krock 7).==
- ==**N8** säger i skärmarna *Under halkperioder varnar vi endast en gång i veckan för att undvika brus.* Det motsäger N5 och N8:s egen *Vad händer sen*, där en notis kommer direkt när något nytt händer. Förslag: *en gång i veckan om inget nytt händer*, och in i sql/183 (krock 7).==
- ==**N9** i skärmarna visar just nu samma kort som N8, inte SMHI-varningen. SMHI-kortet behöver läggas tillbaka; bilden N9 här är från den tidigare versionen.==

## Mål

1. **En notis när det betyder något:** föraren får veta när det blir halt i kommunen där telefonen står, ==högst en gång per kommun och dag (bryts av krock 6)==.
2. **Tystnad går att förstå:** under en halkperiod kommer en påminnelse varje måndag, och rutan säger att ingen notis betyder att halkan fortsätter.
3. **Ingen notis under körning:** en kommunnotis visas aldrig medan vakten går på Android. ==På iPhone visar iOS notisen när appen ligger i bakgrunden.==
4. **Ingenting mer om föraren lämnar telefonen:** releasen skickar inget nytt. Den använder bara det föraren redan har sagt ja till.

## Utanför releasen

- **Admins egna kommunutskick** ändras inte. De går som förut.
- **Kommuner där telefonen brukar vara** räknas inte längre för de automatiska notiserna, bara den där telefonen står eller senast stod. Att få notiser för hemkommunen när man är bortrest är ett senare beslut.
- **Malins dagliga variant** (*halka råder i kommunen, kör säkert* varje dag i en halkperiod) är inte valt, eftersom den blir brus (#1116).
- **Rösten vid start och kommunens läge på startsidan** står öppna i #1116 och byggs i egna steg.

## Användarberättelser

**Föraren som har sagt ja till kommunvarningar**
- Som förare vill jag få en notis när det blir halt i kommunen där bilen står, så att jag vet det innan jag sätter mig i bilen.
- Som förare vill jag få en notis när jag kommit till en ny kommun med halka och stått där en stund, så att jag vet vad som gäller där jag är nu.
- Som förare vill jag kunna trycka på notisen och se varför jag fick den och vad som händer sen, så att jag förstår varför appen säger till och när den tiger.
- Som förare vill jag kunna stänga av kommunvarningarna med reglaget *Varningar inom kommunen*, så att jag slipper dem om jag inte vill ha dem.

**Föraren som kör**
- Som förare på Android vill jag inte få en kommunnotis medan vakten går, så att jag inte störs under körning. Notisen visas när vakten stannar samma dag.

**Teamet i admin**
- Som admin vill jag se vilka notiser som gick ut och till hur många, så att jag kan följa att flödet gör det det ska.

## Krav

### Måste finnas (P0)

| Krav | Klart när |
| --- | --- |
| Bara telefonerna som står i kommunen, eller senast stod där, får dess notis | En telefon som bara brukar vara i kommunen får ingen notis (prövat lokalt 12/12) |
| Dagtid 06–21 | Det som rapporteras på natten går ut 06.00, och natten ger 0 notiser |
| Högst en notis per kommun och dag, utom när SMHI höjer nivån | En andra körning samma dag ger 0. Bryts för den som kommer tillbaka samma dag (Krockar, punkt 6) |
| Halkperioden: börjar på den tionde halkdagen på 30 dagar, påminnelse måndagar från 06.30, slut efter 7 dagar i rad utan halka | Lund (10 halkdagar) fick *Halkperioden har börjat*, Höör (8 dagar utan) *Halkperioden är över* i provet 12/12 |
| Ny kommun efter minst 10 minuters stillastående, en gång per telefon, kommun och dag | 5 minuter gav inget och 10 minuter en notis, en gång |
| Rutan med *Varför du fick den* och *Vad händer sen* när föraren trycker på notisen, i båda apparna | Provnotisen push_utskick 19 öppnade rutan i full höjd på Axels iPhone i 0.4.4 (105) |
| Reglaget *Varningar inom kommunen* av betyder inga notiser | Telefonen med reglaget av fick inget i provet 12/12 |
| Notisen kommer fram på Android | En kommunnotis syns på en Android-telefon med versionCode 101 *(öppet, se nedan)* |

### Bra att ha (P1)

- En Android-notis som kommer under körning hålls och visas när vakten stannar samma dag (byggt 12/12).
- Notisen *Det kan frysa på* vid frysrisk som inte fanns i går, både i och utanför en halkperiod.

### Senare (P2)

- Kommunens läge på startsidan och rösten vid start (#1116, öppet).
- Trösklarna (10 av 30 dagar, 7 dagar, måndag 06.30, 10 minuter) justeras när vi sett en vinter. De är Claudes förslag och kan ändras på Axels ord.

## Hur vi vet att det fungerar

Granskat mot koden 14/12. Servern vet vad den skickat, och appens anonyma räknare (`app-raknare`) vet vad föraren svarat i introduktionen. Men ingenting mäter om en kommunnotis visas, öppnas eller leder till något. Räknaren har inget ord för kommunnotisen, inte heller för reglaget *Varningar inom kommunen*, och den bär ingen kommun.

| Mått | Var det läses | Mäts i dag? | Förslag på mål |
| --- | --- | --- | --- |
| Notiser per kommun och dag | `push_utskick` (kommun, slag, skapad) | Ja | Aldrig mer än en per kommun och dag, utom SMHI-höjning |
| Notiser som Apple och Google tar emot | `push_utskick.skickade` och `fallna` | Ja | Under 2 % fallna |
| Andel nya förare som säger ja till kommundata | Räknaren: `intro_val` `kommun_ja` / `kommun_nej`, per introduktionens version | Ja, för nya installationer | Följs, inget mål än |
| Andel med *Varningar inom kommunen* av | `app_enhet.kommunvarning` för dem som sagt ja | Ja, som läge (inte när det ändras) | Under 10 % efter första månaden |
| ==Förare som slår av reglaget efter en notis== | ==Räknaren har inget sådant ord (`installning` bär bara faror, förvarning och autostart)== | ==Nej== | ==Under 10 % första månaden== |
| ==Notiser som visas på telefonen== | ==Bara i telefonens egen logg (Android) eller inte alls (iPhone)== | ==Nej== | ==Varje provnotis syns, på båda== |
| ==Notiser som öppnas (rutan visas)== | ==Inget== | ==Nej== | ==Förslag: 20 % av visade== |
| ==Notiser som hålls tills vakten stannar (Android)== | ==Inget== | ==Nej== | ==Följs== |
| ==Effekten: startar föraren vakten efter en notis?== | ==Inget. Räknaren ser vaktstarter per dygn i hela landet, utan kommun och utan koppling till notisen== | ==Nej, bara grovt: vaktstarter de dygn många notiser gått ut mot dygn utan== | ==Fler vaktstarter halkdagar än före släppet== |
| Notiser under körning | Felrapporter och teamets egna körningar | Delvis | Inga på Android |

==**För att mäta effekten behövs ett nytt ord i räknaren**, byggt i appen före släppet.== Förslag: `kommunnotis` med värdena `visad:<slag>`, `oppnad:<slag>`, `hallen` (Android) och `vakt_efter:<slag>` (vakten startad inom två timmar efter en öppnad notis), och `installning` `kommunvarning:pa` / `kommunvarning:av`. Som allt i räknaren: ett ord per händelse, räknat per dygn, utan id, plats eller kommun.

==Det ändrar vad appen skickar. Enligt projektets regel ändras då i samma commit raden om vad appen skickar, Play Data Safety, integritet.html och produktboken, och det kräver Axels beslut. 0.4.4 (105) i TestFlight har det inte, så ett nytt bygge behövs för att mäta från första dagen.==

Målen är förslag att diskutera här, inte beslutade.

## Krockar mellan beskrivningen, apparna och servern

Flaggat när skärmarna byggdes mot koden 14/12. ==Ska vara löst före släppet.==

1. ==**"Där du bor".** iPhone-bladet *Varningar inom din kommun*, Androids blad och introduktionens rad *Din kommun* (*Få veta när det är halt där du bor, innan du åker.*) lovar notiser där föraren bor. Sedan #1116 räknas bara kommunen där telefonen står eller senast stod. *Apparnas text eller beslutet behöver ändras. Axel och Malin.*==
2. ==**"Större varningar".** Reglaget, frågan och bladen säger *större varningar* och har SMHI:s gula varning som enda exempel. Flödet skickar en notis varje halkdag ur Trafikverkets rapporter. *Texten behöver säga att också vanlig halka ger en notis. Malin.*==
3. ==**Vad som sparas, Android.** Androids blad säger *Kommun sparas när vakten startar, samt kommuner man kör mellan*. iPhone och frågan säger *kommunerna där telefonen har stått de senaste 12 månaderna*. *Androids blad behöver iPhones text. Axel.*==
4. **Beskrivningen själv** sa *där hen bor*. Rättat till *där bilen står* 14/12.
5. ==**"Halka är ovanligt"** står i rutan upp till 9 halkdagar på 30. *Att se över, Malin.*==
6. ==**Två notiser för samma kommun.** Kravet säger högst en notis per kommun och dag. Den som lämnar en kommun och kommer tillbaka samma dag får kommunens notis igen efter 10 minuter, eftersom regeln för ny kommun inte minns att telefonen fick den på morgonen (sql/183, kommunvarning_ny_kommun). *Koden eller kravet behöver ändras. Axel.*==
7. ==**Rutans nya texter i skärmarna.** Den gula rutan på N1–N9 (*Se till att Halkvakt är igång under körningar, så får du varningar längs vägen med röst och notiser.*) finns bara i skärmarna, inte i sql/183 eller KommunRuta.swift och KommunRuta.kt. N8 säger *Under halkperioder varnar vi endast en gång i veckan för att undvika brus*, vilket motsäger N5 och N8:s egen *Vad händer sen*. De två meningarna från tidigare (*max en per dag per kommun*, *skickas inte under körning*) är borttagna. *Ska rutan med byggs den in i båda apparna, och N8:s mening blir "en gång i veckan om inget nytt händer". Axel och Malin.*==
8. ==**Mätningen.** Beskrivningens mått för visade och öppnade notiser och för reglaget går inte att läsa i dag (se *Hur vi vet att det fungerar*). Axel.==

## Öppna frågor

- ==**Kommer notisen fram på Android?** 4/12 gav fyra provnotiser till Bengts telefon (0.4.3 (95)) svar 200 från Google men ingen notis. *Axel, blockerar släppet på Android.*==
- ==**När slås brytaren om från skugga?** Serverdelen (sql/183) räknar i skugga tills Axel slår om. *Axel.*==
- ==**Gäller trösklarna** (10 av 30 dagar, 7 dagar, måndag 06.30, 10 minuter) till släppet? *Axel och Malin.*==
- ==**Är integritetstexten och butikernas uppgifter i fas** med att bara den kommun där telefonen står används för de automatiska notiserna? *Axel.*==
- ==**Ska räknaren få ordet `kommunnotis` före släppet**, så att effekten går att mäta från första dagen? *Axel.*==

## Tidplan och beroenden

1. Android: provnotisen syns på en telefon med versionCode 101.
2. Brytaren slås om från skugga när teamet sagt ja här.
3. iPhone 0.4.4 skickas till App Review och Android 0.4.4 till Google Play, efter att kommentarerna här är besvarade.$prd$,
    andrad = now(), andrad_av = 'sql/190'
WHERE rubrik = 'Kommunnotiserna: halka där du står' AND andrad_av = 'sql/189';
