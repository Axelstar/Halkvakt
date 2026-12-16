-- Releaser 16/12 (Malin): förslaget Kommunnotiserna 0.4.5 får bilder i jämförelsetabellen, en bild av hur det ser ut nu och en
-- av förslaget för varje punkt, och en kolumn som säger var ändringen görs. Bilderna ligger i halkvakt-admin, bilder/kommunnotiser-045/.
-- S2 är rättad: appen och servern säger redan rätt. Det är meningen i skärmarna som motsäger dem. Bara admindata. Skrivs bara om
-- ingen har ändrat förslaget sedan sql/197.
UPDATE admin_releaser
SET prd = $t$# Kommunnotiserna 0.4.5: det som återstår efter 0.4.4

> Det här förslaget tar bara upp skillnaden mellan det som är ute och det vi vill få ut. Grunden, med reglerna, skärmarna och personerna, står i förslaget *Kommunnotiserna: halka där du står*. ==Rött== är det som behöver ett beslut eller ska ses över före släppet.

## Det som är ute (16/12)

- **Servern** skickar kommunnotiser sedan 15/12 kl. 06.00 till alla som sagt ja till kommundata och tillåtit notiser. Reglerna följer #1116: notisen går till kommunen där telefonen står eller senast stod, mellan 06 och 21, högst en per kommun och dag, och med halkperioder. 15/12 gick 588 notiser i 462 utskick, och Apple nekade 249 av dem den morgonen (rättat, DECISIONS #1136). 16/12 hade 145 notiser gått när detta skrevs, och ingen hade nekats.
- **Appen 0.4.4** finns i App Store sedan 16/12 och i Google Play sedan 13/12. ==Om bygget är iPhone (104) eller senare och Android 101 öppnar notisen rutan, och Android håller notisen under körning. Bygget är inte bekräftat (Axel).==
- **Skärmarna** i Claude Design visar mer än appen gör: en gul ruta på alla nio notiser och en ny mening på N8.

## Det vi vill få ut

Punkterna är delade efter vad som krävs. Servertexterna kan ändras utan ett nytt appbygge, och apptexterna kräver 0.4.5.

Varje rad visar hur det ser ut nu och hur det ska se ut. Det som ändras är ==överstruket== i bilden *Nu* och gult i bilden *Förslag*. Klicka på en bild för att se den i full storlek. Bilderna är ritade ur texterna i koden (sql/183, Foreresanord.swift, Ord.kt), inte fotograferade, och förslagens texter är förslag.

### Bara servern (kan gå ut före 0.4.5)

| # | Nu | Förslag | Vad som ändras och var | Vem |
| --- | --- | --- | --- | --- |
| S1 | ![Nu: två notiser om Lund samma dag](/bilder/kommunnotiser-045/S1-nu.jpg) | ![Förslag: en notis](/bilder/kommunnotiser-045/S1-forslag.jpg) | ==Den som lämnar en kommun och kommer tillbaka samma dag får kommunens notis igen efter 10 minuter.== Ändras i `kommunvarning_ny_kommun` (sql/183): den ska också räkna morgonens notis till kommunen, inte bara notiser efter att telefonen kom dit. Kravet i #1116 är högst en per kommun och dag. | ==Axel== |
| S2 | ![Skärmarna: N8 med meningen som motsäger appen](/bilder/kommunnotiser-045/S2-skarmarna.jpg) | ![Appen och servern: N8 utan meningen](/bilder/kommunnotiser-045/S2-nu.jpg) | ==Bara skärmarna är fel.== Appen och servern säger redan att det kommer en notis direkt om något nytt händer. Meningen *Under halkperioder varnar vi endast en gång i veckan för att undvika brus*, som lades i N8 i Claude Design, motsäger det och N5. Ändras i skärmarna: ta bort meningen, eller skriv *en gång i veckan om inget nytt händer*. Inget i koden. | ==Malin== |
| S3 | ![Nu: Halka är ovanligt i Lund, 9 av 30](/bilder/kommunnotiser-045/S3-nu.jpg) | ![Förslag: bara antalet dagar](/bilder/kommunnotiser-045/S3-forslag.jpg) | ==*Halka är ovanligt* står upp till 9 halkdagar på 30.== Ändras i `kommunnotis_varfor` (sql/183), fallet `halka`: *Det har varit halt X av de senaste 30 dagarna i Y.* | ==Malin== |
| S4 | ![Nu: Android hopfälld, N2](/bilder/kommunnotiser-045/S4-nu.jpg) | ![Förslag: beskedet först](/bilder/kommunnotiser-045/S4-forslag.jpg) | ==På Android syns bara början av texten innan notisen dras ut, och det viktiga kommer sist.== Ändras i `kommunvarning_rost_text` (sql/183), fallet `period_start`: beskedet om påminnelsen i veckan först. | ==Malin== |

### Kräver appbygget 0.4.5

| # | Nu | Förslag | Vad som ändras och var | Vem |
| --- | --- | --- | --- | --- |
| A1 | ![Nu: bladet lovar varningar där du bor](/bilder/kommunnotiser-045/A1-nu.jpg) | ![Förslag: där telefonen står](/bilder/kommunnotiser-045/A1-forslag.jpg) | ==Bladet *Varningar inom din kommun* lovar varningar *där du bor och kör*, men sedan #1116 räknas bara kommunen där telefonen står.== Ändras i `Foreresanord.bladStycken` (iPhone), `Ord.BLAD_KOMMUN_STYCKEN` (Android) och introduktionens rad *Din kommun: Få veta när det är halt där du bor* (`Valkomstbilder.swift`, `Ord.kt` `MEST_KOMMUN`). | ==Axel och Malin== |
| A2 | ![Nu: reglaget säger större varningar](/bilder/kommunnotiser-045/A2-nu.jpg) | ![Förslag: säger vad som kommer](/bilder/kommunnotiser-045/A2-forslag.jpg) | ==Reglaget, introduktionen och bladen säger *större varningar*, men en notis kommer varje halkdag.== Ändras i `Foreresanord.reglagePa`, `OnboardingView.swift` och `Infoblad.swift` (iPhone), och i `Ord.kt` `REGLAGE_PA`, `KOMMUN_PA_TEXT`, `KOMMUN_AV_KOMMUN`, `BLAD_NOTISER_2`, `BLAD_SK_KOMMUN` och `DELA_TEXT` (Android). | ==Malin== |
| A3 | ![Nu: Androids blad, vad som sparas](/bilder/kommunnotiser-045/A3-nu.jpg) | ![Förslag: iPhones text](/bilder/kommunnotiser-045/A3-forslag.jpg) | ==Androids text om vad som sparas är fel sedan #1044.== Ändras i `Ord.BLAD_KOMMUN_STYCKEN` och `Ord.DELA_TEXT`, till samma text som `Foreresanord.sparas` på iPhone. | ==Axel== |
| A4 | ![Nu: rutan i appen](/bilder/kommunnotiser-045/A4-nu.jpg) | ![Förslag: rutan med den gula rutan](/bilder/kommunnotiser-045/A4-forslag.jpg) | ==Den gula rutan finns i skärmarna men inte i appen.== Byggs in i `KommunRuta.swift` och `KommunRuta.kt`, på alla nio notiser. | ==Ska den med? Malin== |
| A5 | ![Nu: notisen syns under körning på iPhone](/bilder/kommunnotiser-045/A5-nu.jpg) | ![Förslag: notisen hålls tills vakten stannar](/bilder/kommunnotiser-045/A5-forslag.jpg) | ==På iPhone visas notisen under körning när appen ligger i bakgrunden.== Android håller den redan. Ändras i iPhones notishantering (`EfterResanNotis.swift`), med en av de tre vägarna i kort #697. | ==Axel== |
| A6 | Ingen skärm: mätningen syns inte för föraren | | ==Det går inte att mäta om notisen visas, öppnas eller leder till att föraren startar vakten.== Räknarordet `kommunnotis` med `visad:<slag>`, `oppnad:<slag>`, `hallen` (Android) och `vakt_efter:<slag>`, och `installning` `kommunvarning:pa/av`, i appen och i `app-raknare`. ==Ändrar vad appen skickar, så det kräver Axels beslut och att CLAUDE.md, Play Data Safety, integritet.html och produktboken ändras i samma commit.== | ==Axel== |

### Följer med i samma bygge (redan på main)

- Räknarordet *aktiv_period*, som räknar olika telefoner per vecka och månad utan id (DECISIONS #1138).
- iPhone: musiken kommer tillbaka direkt efter repliken (fa495f4).

## Hur vi vet att det fungerar

| Mått | Läses i | I dag | Mål |
| --- | --- | --- | --- |
| Notiser per kommun och dag, och fallna | `push_utskick` | Ja | Högst en per kommun och dag, under 2 % fallna |
| Dubbla notiser vid återkomst (S1) | ==Inget per telefon. Prövas lokalt före släppet== | ==Nej== | 0 i provet |
| Visade, öppnade och hållna notiser | ==Räknaren efter A6== | ==Nej== | ==Förslag: 20 % av de visade öppnas== |
| Vaktstart efter en notis | ==Räknaren efter A6== | ==Nej== | ==Fler vaktstarter halkdagar än före 15/12== |
| Andel med *Varningar inom kommunen* av | `app_enhet.kommunvarning` | Ja, som läge | Under 10 % efter första månaden |

## Öppna frågor

- ==**Vilket bygge gick ut som 0.4.4?** Avgör om rutan och den hållna notisen är ute. *Axel.*==
- ==**Ska A6, mätningen, med i 0.4.5?** *Axel.*==
- ==**Ska den gula rutan (A4) med, och med vilken text?** *Malin.*==
- ==**Vilken väg för iPhone under körning (A5, kort #697)?** *Axel.*==
- ==**S1, S3 och S4 före appbygget?** Servertexterna kan gå ut när som helst, men skärmarna och beskrivningen ska då rättas samtidigt. *Malin och Axel.*==

## Tidplan

Servertexterna (S1, S3 och S4) kan gå ut så snart de är beslutade, och S2 rättas i skärmarna. 0.4.5 byggs när A1–A6 är beslutade, och iPhone och Android skickas in samtidigt.
$t$, overblick = $t$Det som återstår för kommunnotiserna efter 0.4.4, med bilder av hur det ser ut nu och hur det ska bli. Tre serverändringar som kan gå ut före appen (S1, S3, S4), en rättelse i skärmarna (S2) och sex ändringar i appen (A1–A6), bland dem löftet 'där du bor', iPhone under körning och mätningen av notisen.$t$, andrad = now(), andrad_av = 'sql/198'
WHERE rubrik = 'Kommunnotiserna 0.4.5: det som återstår efter 0.4.4' AND andrad_av = 'sql/197';
