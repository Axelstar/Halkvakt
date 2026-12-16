-- Releaser 16/12 (Malin): 0.4.3 och 0.4.4 är ute och läggs in som släppta. 0.4.4 får en beskrivning med huvudgrupper som går att
-- öppna (+++ i md.js), var och en med hur det var, hur det är och varför. Ett nytt förslag, Kommunnotiserna 0.4.5, tar bara upp
-- skillnaden mellan det som är ute och det vi vill få ut. Det gamla förslaget får en rad överst som pekar dit. Bara admindata.
-- Datumen: Apples uppgift för iPhone 0.4.4 (16/12), Google Plays sida för Android 0.4.4 (13/12) och den anonyma räknaren för 0.4.3.
INSERT INTO admin_releaser (status, plattform, version, datum, rubrik, overblick, andrad_av)
SELECT 'slappt', 'bada', 'iPhone ~9/12 · Android ~7/12', DATE '2026-12-09', '0.4.3 i App Store och Google Play', $t$CarPlay, Planera resa med sökta resor och svenska orter först, den nya introduktionen (variant 2) med frågan om kommundata, varningen före resan, kommunlistan i 12 månader och betatestet borttaget (DECISIONS #1031–#1054). Android: vakten hela resan, startsidans lägen och karta, självstarten och uppdateringsfrågan. Datumen är uppskattade ur den anonyma räknaren, där 0.4.3 tar över: Android omkring 7/12, iPhone omkring 9/12. Vilka byggen som skickades in står inte i repot.$t$, 'sql/197'
WHERE NOT EXISTS (SELECT 1 FROM admin_releaser WHERE rubrik = '0.4.3 i App Store och Google Play');

INSERT INTO admin_releaser (status, plattform, version, datum, rubrik, overblick, artifakt, prd, andrad_av)
SELECT 'slappt', 'bada', '0.4.4 · iPhone 16/12 · Android 13/12', DATE '2026-12-16',
  '0.4.4: rösten hörs, förvarningen förklaras och kommunnotisernas ruta', $t$Rösten hörs: appen säger till när volymen är låg och har ett volymreglage i panelen Rösten under Inställningar. Förvarningen har fått en förklarande text, introduktionens steg räknas anonymt, och kommunnotiserna öppnar en ruta med Varför och Vad händer sen. iPhone i App Store 16/12 (Apples uppgift), Android i Google Play 13/12. Bygget är inte bekräftat, se beskrivningen.$t$,
  'https://claude.ai/artifact/Wf7XuRyBV2Qg1PSdjWCoNP', $t$# 0.4.4: rösten hörs, förvarningen förklaras och kommunnotisernas ruta

> ==**Vilket bygge?** App Store visar 0.4.4 sedan 16/12 kl. 11.45 och Google Play uppdaterades 13/12. Vilket bygge som skickades in står inte i repot. De sista som laddades upp är iPhone (105) och Android 101, och med dem följer kommunnotisernas ruta (grupp 5). Axel bekräftar i App Store Connect och Play Console.==

**Ute:** iPhone i App Store 16/12 (Apples uppgift), Android i Google Play 13/12. Räknaren ser 0.4.4 hos 234 Android-telefoner 16/12, men ännu bara hos ett fåtal iPhones, eftersom den gick ut samma dag.

**I korthet:** 0.4.4 handlar om att rösten ska höras. 7/12 fick Bengt och Malin bannern om en fartkamera men ingen röst, för att volymen stod lågt. Nu säger appen till och låter föraren ställa volymen där den behövs. Förvarningen fick en text som förklarar vad valet betyder. Kommunnotiserna öppnar en ruta som säger varför notisen kom och vad som händer sen.

Varje grupp nedan går att öppna. Den säger hur det var i 0.4.3, hur det är nu och varför.

+++ 1. Rösten hörs: appen säger till när volymen är låg
**Tidigare (0.4.3).** Rösten spelades på telefonens mediavolym, och på iPhone på navigationsröstens egen volym. Appen läste aldrig av volymen. Stod den lågt kom bannern men ingen röst, och föraren märkte det inte förrän en varning gick förlorad.

**Nu.**
- **När vakten startar.** På iPhone kommer notisen *Volymen är låg* när röstens volym är under 30 % och appen ligger i bakgrunden, högst en gång per pass och tre gånger per dag. Apple låter ingen app ändra volymen. Android höjer mediavolymen till 70 % om ingen musik spelar, och säger det med en notis.
- **När en varning läses upp** läses volymen först, med samma regel.
- **Startsidan** visar panelen *Volymen är låg* med ett reglage tills föraren dragit upp volymen. Därefter visas *Volymen är bra* i 2,5 sekunder innan panelen försvinner.
- **Introduktionens sista sida (iPhone)** visar *Volymen är låg* med reglaget, eller *Volymen är bra* med en bock.
- **På iPhone ställer reglaget röstens egen volym**, som är skild från musikens. Det gör att rösten hörs över musiken i bilen.

**Varför.** Volymen var skälet till att rösten inte hördes 7/12, och den ändras flera gånger om dagen. Ögonblicket då volymen spelar roll är när en varning läses upp, så det är då appen kontrollerar den.

Källor: DECISIONS #1071, #1097, #1100, kort #712.
+++

+++ 2. Inställningar: panelen Rösten
**Tidigare (0.4.3).** Raden *Rösten* i Inställningar ledde till en undersida med *Testa rösten*. Det fanns ingen volym att ställa i appen.

**Nu.** Direkt under Inställningars första panel finns panelen *Rösten*. Den har ett volymreglage, en gul rad *Låg volym. Du hör kanske inte varningarna.* under 30 %, en grå knapp *Testa rösten* och länken *Fler val →*. När reglaget släpps spelas en provreplik. Undersidan visar bara valet av röst och, på iPhone, *Testa i bakgrunden*.

**Varför.** På en undersida hittar föraren volymen bara om hen redan letar efter den. Axel valde förslag C av tre, eftersom det samlar allt som behövs för att höra rösten på ett ställe.

Källor: DECISIONS #1092, #1095.
+++

+++ 3. Förvarningen förklaras
**Tidigare (0.4.3).** Sidan *Inställningar → Förvarning* sa: *Rösten varnar ungefär 30 sekunder före. Du kan korta det, aldrig förlänga.*

**Nu, på båda plattformarna.** *Justera när du vill att rösten ska varna i förhållande till registrerad varning. Som referens: Förvarningsinställning med 1,2km, förvarnar ungefär 30 sekunder innan en varning, med en hastighet 110km/h. Gäller från nästa start av vakten.* Valen är desamma som förut: 400 m, 800 m och 1,2 km.

**Varför.** Malins beställning 10/12. Den gamla texten sa inte vad avståndet betyder i tid. Bara texten är ändrad, inte logiken.

Källa: PR #2196.
+++

+++ 4. Det appen räknar anonymt: introduktionens steg
**Tidigare (0.4.3).** Räknaren visste hur många som slutfört introduktionen, men inte var de hoppade av. Ett nej till kommundata räknades inte.

**Nu.** Två nya ord i den anonyma räknaren. *intro_steg* räknas när ett steg i introduktionen visas, och *intro_val* räknas med valen när introduktionen gås igenom första gången: platsen, notiserna och ja eller nej till kommundata. Varje ord bär introduktionens version, så att två versioner kan jämföras. Räknaren skickar inget id, ingen tid och ingen position.

**Varför.** Sidan *App* i admin ska visa var förare hoppar av i introduktionen och vad de väljer.

Källa: DECISIONS #1081.
+++

+++ 5. Kommunnotiserna: rutan, och notiserna går på riktigt
==Den här gruppen gäller bara om bygget är iPhone (104) eller senare och Android 101. Se rutan överst.==

**Tidigare (0.4.3).** Inga automatiska kommunnotiser gick till förarna, eftersom servern räknade i skugga. Admins egna kommunutskick gick som förut. En notis öppnade bara appen.

**Nu.**
- **Servern skickar sedan 15/12 kl. 06.00** till alla som sagt ja till kommundata och tillåtit notiser, oavsett appversion. Brytaren slogs om till skarpt läge 14/12. Notiser går till telefoner i den kommun där telefonen står eller senast stod, mellan 06 och 21, högst en per kommun och dag, och med halkperioder.
- **Rutan.** Trycker föraren på notisen öppnas en ruta med *Varför du fick den* och *Vad händer sen*. Det gäller i 0.4.4. I äldre appar öppnar notisen bara appen.
- **Android håller notisen** medan vakten går och visar den när vakten stannar. På iPhone visas den när appen ligger i bakgrunden (kort #697).
- **Första morgonen** nekade Apple 234 av 575 notiser, eftersom `app-push` bytte nyckel varje minut. Det rättades samma dag (DECISIONS #1136), och 16/12 nekades inga.

**Varför.** Föraren ska få veta att det är halt där bilen står innan hen kör, och tystnad under en halkperiod ska gå att förstå.

Hela beskrivningen med skärmar och regler finns i förslaget *Kommunnotiserna: halka där du står*. Det som skiljer det släppta från förslaget, och det vi vill få ut härnäst, finns i förslaget *Kommunnotiserna 0.4.5*.

Källor: DECISIONS #1116, #1132, #1136.
+++

## Inte med i 0.4.4

- *Tipsa en vän efter en dag med många varningar* (DECISIONS #1056) är beslutat men inte byggt.
- Två ändringar på main efter bygget följer med nästa bygge: räknarordet *aktiv_period* (DECISIONS #1138) och att musiken på iPhone kommer tillbaka direkt efter repliken.
$t$, 'sql/197'
WHERE NOT EXISTS (SELECT 1 FROM admin_releaser WHERE rubrik = '0.4.4: rösten hörs, förvarningen förklaras och kommunnotisernas ruta');

INSERT INTO admin_releaser (status, plattform, version, datum, rubrik, overblick, artifakt, prd, andrad_av)
SELECT 'forslag', 'bada', '0.4.5 · servern före', NULL, 'Kommunnotiserna 0.4.5: det som återstår efter 0.4.4', $t$Det som återstår för kommunnotiserna efter 0.4.4: fyra servertexter och regler som kan gå ut före appen (S1–S4) och sex ändringar i appen (A1–A6), bland dem löftet 'där du bor', iPhone under körning och mätningen av notisen.$t$,
  'https://claude.ai/artifact/Wf7XuRyBV2Qg1PSdjWCoNP', $t$# Kommunnotiserna 0.4.5: det som återstår efter 0.4.4

> Det här förslaget tar bara upp skillnaden mellan det som är ute och det vi vill få ut. Grunden, med reglerna, skärmarna och personerna, står i förslaget *Kommunnotiserna: halka där du står*. ==Rött== är det som behöver ett beslut eller ska ses över före släppet.

## Det som är ute (16/12)

- **Servern** skickar kommunnotiser sedan 15/12 kl. 06.00 till alla som sagt ja till kommundata och tillåtit notiser. Reglerna följer #1116: notisen går till kommunen där telefonen står eller senast stod, mellan 06 och 21, högst en per kommun och dag, och med halkperioder. 15/12 gick 588 notiser i 462 utskick, och Apple nekade 249 av dem den morgonen (rättat, DECISIONS #1136). 16/12 hade 145 notiser gått när detta skrevs, och ingen hade nekats.
- **Appen 0.4.4** finns i App Store sedan 16/12 och i Google Play sedan 13/12. ==Om bygget är iPhone (104) eller senare och Android 101 öppnar notisen rutan, och Android håller notisen under körning. Bygget är inte bekräftat (Axel).==
- **Skärmarna** i Claude Design visar mer än appen gör: en gul ruta på alla nio notiser och en ny mening på N8.

## Det vi vill få ut

Punkterna är delade efter vad som krävs. Servertexterna kan ändras utan ett nytt appbygge. Apptexterna kräver 0.4.5.

### Bara servern (kan gå ut före 0.4.5)

| # | Det som är ute | Det vi vill ha | Varför |
| --- | --- | --- | --- |
| S1 | ==Den som lämnar en kommun och kommer tillbaka samma dag får kommunens notis igen efter 10 minuter== (`kommunvarning_ny_kommun`) | Högst en notis per telefon, kommun och dag, också vid återkomst | Kravet i #1116 är en per dag. Annars blir det brus för den som pendlar (Sara i personerna). ==Axel== |
| S2 | ==N8: rutan säger inget om att det kommer notiser när något nytt händer== | *Under halkperioder varnar vi en gång i veckan om inget nytt händer*, i `sql/183` | Skärmarnas mening *endast en gång i veckan* motsäger N5, där frysrisk ger en notis direkt. ==Malin och Axel== |
| S3 | ==*Halka är ovanligt i X* står upp till 9 halkdagar på 30== | En text som stämmer för 5–9 dagar, till exempel *Det har varit halt 7 av de senaste 30 dagarna* | 9 av 30 är inte ovanligt. ==Malin== |
| S4 | ==N2 på Android: hopfälld syns bara *Det har varit halt minst 10 av de senaste 30…*== | Beskedet först: *Nu får du en påminnelse i veckan i stället för varje dag: det har varit halt minst 10 av de senaste 30 dagarna.* | Det viktiga syns inte innan föraren drar ut notisen. ==Malin== |

### Kräver appbygget 0.4.5

| # | Det som är ute | Det vi vill ha | Varför |
| --- | --- | --- | --- |
| A1 | ==Bladet *Varningar inom din kommun* (iPhone), Androids blad och introduktionens rad *Din kommun* lovar notiser *där du bor*== | *Där telefonen står eller senast stod* | Sedan #1116 räknas bara kommunen där telefonen står. Löftet stämmer inte. ==Axel och Malin== |
| A2 | ==Reglaget, frågan och bladen säger *större varningar*, med SMHI som enda exempel== | Texten säger att vanlig halka också ger en notis, högst en per dag | Flödet skickar en notis varje halkdag. ==Malin== |
| A3 | ==Androids blad: *Kommun sparas när vakten startar, samt kommuner man kör mellan*== | iPhones text: kommunerna där telefonen har stått de senaste 12 månaderna | Androids text är fel sedan #1044. ==Axel== |
| A4 | ==Rutan saknar den gula rutan *Se till att Halkvakt är igång under körningar, så får du varningar längs vägen med röst och notiser.*== | Den gula rutan i KommunRuta, iPhone och Android | Finns i skärmarna, inte i appen. ==Ska den med? Malin== |
| A5 | ==På iPhone visas notisen under körning när appen ligger i bakgrunden== (kort #697) | Notisen hålls tills vakten stannar, som på Android | Ingen notis ska kräva uppmärksamhet under körning. Ingen av de tre vägarna i kort #697 är vald. ==Axel== |
| A6 | ==Ingen mätning av kommunnotisen== | Räknarordet `kommunnotis` med `visad:<slag>`, `oppnad:<slag>`, `hallen` (Android) och `vakt_efter:<slag>`, och `installning` `kommunvarning:pa/av` | Utan det går effekten inte att mäta: att notisen visas, öppnas eller leder till att föraren startar vakten. ==Ändrar vad appen skickar, så det kräver Axels beslut och att CLAUDE.md, Play Data Safety, integritet.html och produktboken ändras i samma commit.== |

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
- ==**S1–S4 före appbygget?** Servertexterna kan gå ut när som helst, men skärmarna och beskrivningen ska då rättas samtidigt. *Malin och Axel.*==

## Tidplan

Servertexterna (S1–S4) kan gå ut så snart de är beslutade. 0.4.5 byggs när A1–A6 är beslutade, och iPhone och Android skickas in samtidigt.
$t$, 'sql/197'
WHERE NOT EXISTS (SELECT 1 FROM admin_releaser WHERE rubrik = 'Kommunnotiserna 0.4.5: det som återstår efter 0.4.4');

UPDATE admin_releaser
SET prd = replace(prd, E'# Kommunnotiserna: halka där du står\n',
      E'# Kommunnotiserna: halka där du står\n\n> ==0.4.4 är ute sedan 16/12, och servern skickar notiserna sedan 15/12. Det som skiljer det släppta från det här förslaget, och det som återstår, står i förslaget *Kommunnotiserna 0.4.5*.==\n'),
    andrad = now(), andrad_av = 'sql/197'
WHERE rubrik = 'Kommunnotiserna: halka där du står' AND andrad_av = 'sql/191';
