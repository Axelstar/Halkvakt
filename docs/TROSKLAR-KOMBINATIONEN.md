# TROSKLAR-KOMBINATIONEN

**Kort:** #197 — bedömningens **S10**, kartans **§8 C och D** och **§13.2**. Tre saker i ett dokument:
**C** grinden för kombinationen, **D** regeln för gemensam kalibrering, **T** tröskelregeln i Axels lydelse.
**Status:** ✅ **C och D: FASTSTÄLLDA 17/9** — Bengt (#225), kontrasignerat av Axel (#226). Utkast 16/9, skrivet av Claude på Bengts order *"kör grepp 2"* (DECISIONS #217).
✅ **T: FASTSTÄLLD 16/9** (Bengt; Axel håller med om lydelsen — DECISIONS #220).
**Inget här gäller förrän det är fastställt:** C och D fastställs av Bengt (mätningen är hans) och kontrasigneras av
Axel (samma form som DECISIONS #61/#68). **T** ändrar ett dokument Bengt fastställt, i Axels ordalydelse, och kräver
därför båda.

**Ändrat 16/9 efter Axels läsning** (DECISIONS #219): V1 flytt i tid · V5 betan är facitinsamling och får stängas av ·
§3 strykningen beslutad, med sitt pris · KB-D3 följden · §5 vilken regel skyddar vilken dom · §7 utfallet i januari och
testförarnas information.

**Ändrat 16/9 igen** (DECISIONS #220, #222): §6 tätad i tre punkter och T fastställd · §1 och §10 samma
tätning · §7 och §9 betans startvärden.

**Ändrat 17/9** (DECISIONS #223): radarn stryks inte — betan och kalibreringen utan radar, radarn prövas i mars ur
arkivet (§3, §4 KB-A, §7, §9). Samma dag: startbandet och SMHI-förlängningen prövade (#224, §3). Bengts ja på rekommendationerna (#225): strukna
inställningar prövas i mars, kopplingen 5 km, startvärdena, förslagen i C och D. **Fastställt 17/9 (#226):** C och D med
Axels kontrasignatur · D-raden i tio tröskeldokument · uppspelningen ur arkiven med skuggloggen som kontroll (§3, §4).

**Ändrat 20/9** (DECISIONS #245, Bengt): §4 KB-B — **räckvidden för kombinationens facit är 5 km från stationen.** Skrivet före
första utfallsläsningen; §10 tillåter justering med en rad i DECISIONS fram till betans första natt. **Samma dag (#246):**
episoden definierad — stationens första ögonblick per natt, middag till middag UTC.

**Ändrat 14/12** (DECISIONS #1122, Bengt och Axel): §3 efterhalkans utvärderingsvärden · §4 KB-A ett smalare startband läst bredvid i mars ·
§4 KB-B vad *inom räckvidd* betyder i tid. Före första utfallsläsningen på vintern 2026/27. Inget golv och inget tak ändras.
**Samma dag** (DECISIONS #1123, Bengt och Axel): §4 KB-A varianten *med snö*, läst bredvid i januari och prövad i mars. Domen i januari är oförändrad.
**Samma dag** (DECISIONS #1124): räknesätten som §4 lämnar öppna är skrivna och verktyget är byggt (`scripts/efterhalkans-dom.ts`), före första läsningen.

**Varför ett eget dokument.** Integrationskartan är fryst (DECISIONS #186) och säger själv att *"C och D är dokument
och kan skrivas före frosten"*. Tröskelregeln var låst bakom N1: den saknade vittne (kartan §13.2). N1 är klar sedan
15/9 — kamerafacit har objekt (DECISIONS #189, #196). Alla tre kan alltså skrivas nu, och de måste stå klara
**före** första frostnatten, eftersom efterhalkan går ut som märkt beta i november (DECISIONS #186) och är den första
kombination som når en förare.

Husreglerna som gäller: tröskeldokument före kod · skuggkolumn före röst · punktkällor säger "framöver" · tystnad är
en funktion · trösklar gissas inte, de faller ur mätning · trösklarna är daterade FÖRE mätningen och skrivs inte om
när talen kommit (§10).

---

## 1. Vad som döms — och vad som INTE döms

**En kombination** är en regel där minst två delar ur olika lager (kartan §2: L2 tillstånd, L3 utveckling, L4
räckvidd, L5 allvar) måste tala **samtidigt** för att något ska hända. Den första är efterhalkan som märkt beta
(bedömningens S3, DECISIONS #186):

```
frysrisk framöver  =  yta i frysbandet
                      OCH blöt   (L2: regn inom N h, #89 — TROSKLAR-OVERGANGAR)
                      OCH faller (L3: lutning över fönstret, #88 — TROSKLAR-TRENDEN)
```

Det är Axels *"En sak kan gå till röst i vinter"* (kartan §13.4). Senare kombinationer är allvar som
försprång (#153), SMHI som räckviddsknapp (#95) och kallplatslagret (#91).

**Problemet dokumentet löser** står i kartan och är två:

1. **Varje grind dömer sin del ensam** (§7.3). En del kan vara svag ensam och avgörande i kombination — och vi har
   redan underkänt en del på fel fråga: SMHI mättes som ankare, när dess roll var räckviddsknapp.
2. **Trösklarna fryses per del** (§7.4). En kombination behöver kalibreras gemensamt, och ingen text säger hur. Som
   reglerna står får den inte det alls.

**Det här dokumentet dömer INTE:**

| Sak | Var den döms |
| :-- | :-- |
| En dels egna trösklar | i delens eget tröskeldokument — de ändras aldrig av en kombination (D1) |
| Rösten, texten, prioriteten | Axels. Betans text är beslutad: *"Halkvakt tror: frysrisk framöver"* (DECISIONS #186) |
| Om något ska bli ett nytt farslag | kartan §7.8, kriteriet Bengt fastställde 15/9 |
| Interpolation mellan två eniga stationer | #153 beslut 2 — och den måste klara regel T som allt annat. Tills dess **förbjuden som utlösare** (T5, tätat 16/9) |


### 1.1 Friktionen som facit för halka (FASTSTÄLLD 12/10 — Bengt, kontrasignerad av Axel via Bengt; DECISIONS #540, kort #324)

Vid stationerna med Trafikverkets beröringsfria ytstatusgivare (Vaisala DSC211, omkring 50 stationer) räknas ytstatusens friktion
(`surface_grip`, Vaisalas grip, skala 0,09–0,82) som facit för halka, avläsning för avläsning:

| Klass | Villkor i samma avläsning |
| :-- | :-- |
| **Halt** | grip under 0,30 och vägytan på eller under +1 °C |
| **Mycket halt** | grip under 0,25 och vägytan på eller under +1 °C |
| Ingen halka enligt friktionen | allt annat |

- **Gränserna är Trafikverkets.** 0,30 är startkriteriet för friktion på körfält vid nederbörd och 0,25 kravet på vägren och på
  körfält under −12 °C (*Standardbeskrivning basunderhåll väg*, 2025-09-30, 81.121). 0,82 är givarens tak, torr väg.
- **Temperaturen skiljer is från vatten.** Låg grip på varmare väg är en vattenhinna och räknas inte här.
- **Is- och snöflaggan räknas inte** (DECISIONS #537): den markerar inte is.
- **Förbehållet:** grip är Vaisalas räknade värde och friktionstalet Trafikverkets mätta. Att skalorna motsvarar varandra prövas vid
  den första riktiga halkan vid en friktionsstation; en avvikelse bokförs och leder till ett nytt beslut, aldrig en tyst ändring.
- **Ändring** bara med ett nytt beslut i DECISIONS med båda signaturerna, och aldrig lättnad efter att ett utfall den dömer är sett.

---

## 2. Villkor varje kombination måste uppfylla — före grinden

Villkoren nedan är inga mått. De är krav på **hur** en kombination får vara byggd. En kombination som bryter mot dem
döms inte, den skickas tillbaka.

| # | Villkor | Skäl |
| :-- | :-- | :-- |
| V1 | **Additiv.** Kombinationen får lägga till en varning, aldrig tysta en som dagens motor ger. En kombination som tystar är en egen fråga med egen grind. **Flytt i tid** (försprång, #153): ett längre försprång räknas som tillägg bara om spärrloggen (`suppressed`) inte visar att den flyttade varningen trängt undan en annan — 10-sekundersspärren och upprepningsspärren (10 min / 5 km) kan tysta utan att någon regel gör det. Ett kortare försprång räknas aldrig som tillägg: det tar tid från föraren | samma princip som TROSKLAR-OVERGANGAR §4: utvidgningen är en strikt superset. Flytt i tid efter Axels fråga 16/9 |
| V2 | **Graciös degradering.** Saknar en del åsikt — ingen station, ingen radar, för få mätningar i fönstret — gäller det som gäller utan kombinationen. Aldrig tystnad och aldrig larm på saknade data | täckningen multipliceras och krymper: station 18,5 %, radar 13,1 %, båda **8,2 %** (kartan §6.2). En kombination som kräver alla delar tiger annars nästan överallt |
| V3 | **Delarnas vakter ärvs.** Givarvakten (#75) på varje yttemperatur, värdevakten på varje fält, kontraktsgrinden på varje kopierad tröskel | en kombination av vaktade delar är inte vaktad om den läser fältet på ett nytt sätt |
| V4 | **Varje del bär sitt eget vittne** (regel T, §6) | annars kan kombinationen inte motbevisas, bara dess delar |
| V5 | **Skugga före röst.** Undantaget är betan, som Bengt beslutat släppa före grinden (DECISIONS #186) — och som därför döms i januari, inte mars. **Betan samlar in facit, den är inte produkten:** startvärdena är gissade (D2), och en dålig december är designen, inte ett fel. **D3 förbjuder finjustering — inte att stänga av betan.** Pratar den för mycket får Bengt och Axel stänga av den; det är ett produktbeslut, ingen kalibrering | husregeln |

---

## 3. Parametrar — kombinationen uppfinner inga nya

Kombinationens parametrar är **delarnas redan fastställda svep**. Inget värde utanför dem får prövas (D1).

**Efterhalkan, räknat ur de fastställda svepen:**

| Parameter | Del | Svep | Punkter |
| :-- | :-- | :-- | --: |
| N | #89 (TROSKLAR-OVERGANGAR §2) | 1 · 2 · 3 · 4 h | 4 |
| Minsta regn | #89 | > 0 · ≥ 0,2 · ≥ 0,5 mm/30 min | 3 |
| r (radarproxy, `rate_mean_mmh`) | #89 | 0,1 · 0,5 · 2 mm/h | 3 |
| Fönster | #88 (TROSKLAR-TRENDEN §2) | 15 · 30 · 60 min | 3 |
| Lutningströskel | #88 | 0,4 · 0,6 · 0,8 · 1,2 °C per fönster | 4 |
| Startband | #88 | +1…+3 · +1…+4 · +1…+6 °C | 3 |
| **Rutnätet** | | | **1 296** |
| *med N_varning (av · 2 · 4 · 6 h)* | #89 §2.3 | | *5 184* |

**Den siffran är skälet till regel D.** En dels tröskel väljs i dag där nytta och pris korsar varandra på en kurva
med 3–4 punkter (TROSKLAR-OVERGANGAR Ö-B, TROSKLAR-TRENDEN T-B). Det går, eftersom golven skyddar mot brus på en enda
dimension. Väljer man den bästa av **1 296** punkter på samma nätter som man sedan dömer på finns alltid en vinnare,
även i rent brus. Gemensam kalibrering på samma data är därför inte en lättare variant av delarnas metod — det är en
annan och farligare metod, och den behöver egna regler.

*Utvärderingsparametrarna — nära-miss-band och utfallsfönster (TROSKLAR-TRENDEN §2) — är inte kombinationens
parametrar. De väljs i T-A och ärvs.*

**Efterhalkans utvärderingsvärden, fastställda 14/12 2026 av Bengt och Axel (DECISIONS #1122, kort #296):** utfallsfönster **90 min** och
nära-miss-band **0,5 °C**, i januari och i mars, också för varianterna som KB-A jämför med. T-A satte dem inte (TROSKLAR-TRENDEN §2).
Talen är de som T-B:s definition har burit sedan 11/9 och som uppspelningen har som standardvärden (`sql/028`). De andra värdena i svepet
redovisas bredvid, utan dom. Svepet 60 · 120 · 180 min i TROSKLAR-OVERGANGAR §2 gäller bara om den regeln döms ensam.

**Vad som går att spela upp i dag — och vad som inte går.** Kombinationen och dess varianter (KB-A) ska räknas ur S1:s
råa logg (`efterhalka`, DECISIONS #198), inte ur nya skuggkolumner. **Ändrat 17/9 (DECISIONS #226): uppspelningen räknas ur arkiven** — väderarkivet,
radararkivet och trend-tabellen — **med S1:s logg som kontroll** av att arkivet räknar som telefonen såg. Loggen bär `yta`, `fukt`, `regn_h`,
`lutning15/30/60` och om motorn larmade — men läst i koden 16/9 har den tre gränser:

| Parameter | Går att spela upp? | Varför |
| :-- | :-- | :-- |
| N · fönster · lutningströskel | **ja** | `regn_h` är timmar sedan regn (48 h bakåt), lutningen finns per fönster |
| Minsta regn | **ur loggen bara > 0 — ur arkivet alla tre** | `regn_h` räknar varje mätning med `rain_sum_mm > 0`; mängden loggas inte, men arkivet sparar den. Omräkning 17/9 (#223): loggens `regn_h` återskapades i 4 av 5 station-ögonblick, 5 av 5 inom en halvtimme efter simulerad gallring. **Prövas i mars som variant** (Bengt 17/9, #225) |
| r (radarproxyn) | **i efterhand, ur arkivet** | inte ur loggen — radarn finns i `rain_segments`, inte i loggens stationsrader. Men radararkivet (`radar_precip`) gallras aldrig och kan kopplas till loggens stationer; kopplingen kördes 17/9 på loggens 5 station-ögonblick (#223). *Rättat 17/9 — stod "nej"* |
| Startband | **ur loggen bara upp till +3 °C — ur trend-tabellen alla tre** | `weather[]` bär bara stationer med yta ≤ 3 °C. Men `trend_kandidater` (sql/017; *rättat 14/12: databasen sparar fjorton dygn, äldre dygn ligger i hinken, DECISIONS #740*) sparar fallande ytor i hela bandet +1…+6 °C med fallen färdigräknade — prov 17/9 (#224): 3 062 ögonblick vid 3–4 °C och 3 354 vid 4–6 °C sedan 8/9. **Prövas i mars som variant** (Bengt 17/9, #225) |
| N_varning | **först när vintervarningar finns** | arkivet bär giltighetstid för varningar efter 12/9 (gula 13 av 13) och kopplingen station × aktiv varning går att köra, men arkivet har ännu inga vintervarningar, och en varning som dras tillbaka i förtid syns inte (#224). Står på av i betan (#222); prövas i mars som variant när vintervarningar finns (Bengt 17/9, #225) |

**Av rutnätets 1 296 punkter kan 48 spelas upp ur S1:s logg** (N 4 × fönster 3 × lutning 4, med minsta regn > 0 och startband
+1…+3). **Beslut (Bengt 16/9, DECISIONS #219): de övriga 1 248 punkterna stryks för kombinationen i
vinter.** Loggen byggs inte ut. **Radarn undantagen 17/9 (DECISIONS #223):** betan och kalibreringen står kvar på de
48 punkterna utan radar, men radarn prövas i mars som egen variant (§4 KB-A), räknad ur radararkivet. Strykningen är
ett val med ett pris, och priset står här:

| Struket | Vad det kostar |
| :-- | :-- |
| Radarn som tecken på blöt väg — **i betan** | betan vet "blöt" bara där stationen har regnmätare. **Mätt 16/9 (DECISIONS #218): högst ~13 % av de blöta kalla timmarna (15 av 115) var kända bara av radarn**, ingen för att mätare saknades — alla 160 kalla stationer har mätare. September är regn; mätningen körs om inom första frostmånaden (snö). **Radarn själv är inte struken** (17/9, #223): den prövas i mars |
| Minsta regn ≥ 0,2 och ≥ 0,5 mm | "blöt" betyder allt regn över 0 — ingen gräns mot enstaka droppar. **Mätt 17/9 (#223): två tredjedelar av regnraderna vid kalla stationer är under 0,2 mm** (96 av 145, minsta värde 0,1 mm) |
| Startband över +3 °C | fallet syns först under +3 °C — kortare försprång än ett band till +4 eller +6 hade gett. Går att pröva i efterhand ur trend-tabellen (#224) |

**Att rutnätet är litet är inte skyddet.** 48 punkter prövade på samma tunna januaridata överanpassas också; det som
skyddar är att nätterna skiljs åt (D3). Men 48 punkter går att kalibrera ärligt på, 1 296 gör det inte (Axel 16/9).

## 4. Grindarna (C)

### KB-A — Bär varje del sin roll i kombinationen? (döms i mars)

**Frågan är kartans §7.3 och §9 omsatt i ett mått:** inte "klarar delen sig ensam", utan "blir kombinationen sämre
utan den".

För varje del P körs en **utan P-variant** på samma nätter, där P ersätts av det som gäller utan den (V2). För
efterhalkan är varianterna:

| Variant | Är samma sak som | Döms för sig i |
| :-- | :-- | :-- |
| kombinationen | blöt × faller × frysband | — (betan, S3) |
| utan *faller* | efterhalkan (a), regn inom N h | Ö-B (TROSKLAR-OVERGANGAR) |
| utan *blöt* | fallande trend i startbandet | T-B (TROSKLAR-TRENDEN) |
| utan båda | dagens `icing_point` | motorn själv |
| **med radarn** (r = 0,1 · 0,5 · 2 mm/h, i den kalibrerade punkten) | kombinationen där *blöt* också får komma från radarn på vägar nära stationen | radarproxyn i Ö-B (TROSKLAR-OVERGANGAR §4) — tillagd 17/9 (#223) |
| **med regnmängd** (≥ 0,2 · ≥ 0,5 mm) | kombinationen där *blöt* kräver mer än enstaka droppar | Ö-B (TROSKLAR-OVERGANGAR) — tillagd 17/9 (#225) |
| **med bredare startband** (+1…+4 · +1…+6 °C) | kombinationen som får starta på varmare ytor | T-B (TROSKLAR-TRENDEN) — tillagd 17/9 (#225) |
| **med SMHI-förlängningen** (N_varning 2 · 4 · 6 h, där längre än N) | kombinationen där *blöt* varar längre under en aktiv vintervarning | Ö-B §2.3 — tillagd 17/9 (#225), bara om vintervarningar finns |
| **med smalare startband** (+1…+2 °C) | kombinationen som bara får starta nära frysrisken | ingen egen grind: läses bredvid i mars, **utan dom**, och bara om KB-B i januari inte föll. Bandet ligger utanför svepet i §3 (D1), och valet är gjort efter sett utfall (L3). En dom kräver egen text skriven före vintern 2027/28 — tillagd 14/12 (#1122, kort #721) |
| **med snö** (snö eller snöblandat regn på en yta över 0 °C räknas som väta, bredvid regnet) | kombinationen där *blöt* också får komma från snö som smält | ingen egen grind: läses bredvid i januari **utan dom**, och prövas här i mars. Den exakta definitionen står i DECISIONS #1123 och ändras inte efter läsningen i januari — tillagd 14/12 (#1123, kort #722) |

Ingen av dem kräver en egen skuggkolumn. **Alla räknas ur arkiven** (DECISIONS #226).
**Varianterna för de strukna inställningarna räknas ur arkiven** — radarn (#223), regnmängden, startbandet och
SMHI-förlängningen (#225) — och de jämförs mot kombinationen räknad **ur
samma arkiv**, inte mot loggen: arkivet får data efter publiceringen och skilde sig från loggen i 1 av 5
station-ögonblick 17/9, så en jämförelse mellan källorna hade mätt källan och inte inställningen. **S1:s logg är kontrollen:** överensstämmelsen
mellan logg och arkiv mäts vid första frosten och redovisas i varje dom (#226).

**Måttet** är B3-paret (TROSKLAR-TYSTNADSFEL §4–§5), räknat för kombinationen och för varje utan P-variant:

| Utfall för P | Villkor |
| :-- | :-- |
| **BÄR** | utan P ger **lägre nettonytt eller högre pris** än kombinationen, utanför marginalvakten (±1,96 SE, TROSKLAR-SKUGGAN §3) |
| **BÄR INTE** | ingen skillnad utanför marginalvakten — kombinationen är en omväg till den enklare regeln, och den enklare regeln döms i sitt eget dokument |
| **OAVGJORT** | marginalvakten, eller KB-C:s underlag saknas |

**En del som föll i sin egen grind får BÄRA här** — det är hela poängen med §7.3. Bromsen från kartan §9 gäller:
rollen i kombinationen är en **ny fråga**, och det här dokumentet är den skrivna frågan. Ingen del återinförs på
hopp, bara genom en grind som stod i repot före mätningen.

### KB-B — Räddar kombinationen mer än den kostar? (döms i januari och i mars)

Kombinationen mot **dagens motor** — inte mot delarna — med B3-paret och golv som står i kombinationens styrande
dokument **före** mätningen.

**Efterhalkan:** golven är TROSKLAR-OVERGANGAR Ö-B, fastställda av Bengt 12/9 och oförändrade (bedömningens S6):

| # | Mått | Golv |
| :-- | :-- | :-- |
| KB-B1 | **Nettonytt:** facit-halttillfällen inom räckvidd som kombinationen räddar och dagens regel missade | **≥ 5 %** (Ö-B1) |
| KB-B2 | **Priset:** tillkomna falsklarm | **≤ 25 %** av tillkomna fyrningar (Ö-B2) |

**Två räkneregler, båda ärvda:**

- **Risk är inte är.** Kombinationen innehåller L3 och säger *risk*. En fyrning där ytan kom inom nära-miss-bandet av
  tröskeln inom utfallsfönstret är **risk som inte föll ut**, inte falsklarm (TROSKLAR-TRENDEN T-B).
- **Räckviddsvillkoret.** En miss räknas bara där systemet hade en chans att tala (TROSKLAR-TYSTNADSFEL §6).
  **För kombinationen är räckvidden 5 km från stationen** (Bengt 20/9, DECISIONS #245): ett facittillfälle — omklassning,
  kamerabild, olycka — hör till en station när det ligger inom 5 km från den. Samma koppling station↔väg som radarn fick
  17/9 (#225), så att det finns EN koppling. Tystnadsfelets §6 säger *"t.ex. inom ankaravståndet"*, och ankaravståndet är
  ett svep (15 · 20 · 50 km), inget tal — därför står talet här. **Priset, utskrivet:** en snäv radie ger färre
  facittillfällen mot KB-C2:s golv på 40; räcker de inte blir domen OAVGJORD, inte mjukare. Gäller kombinationens domar
  (januari, mars) och uppspelningen — inte tystnadsfelsmåttet i övrigt.
  **I tid** (Bengt och Axel 14/12, DECISIONS #1122): stationen mätte regn inom N timmar plus utfallsfönstret före tillfället, för
  efterhalkan 2 h och 90 min, alltså inom 3 h 30 min. Definitionen och skälet står i TROSKLAR-OVERGANGAR §4 under Ö-B1.
  I läsningen av varianten *med snö* räknas båda reglerna mot en vidare räckvidd, där snön också är väta (DECISIONS #1123). Domens räckvidd är oförändrad.
- **Episoden.** Utfall räknas per episod, aldrig per rad (kartan §10.2). **En episod är stationens första ögonblick per
  natt, och en natt går från middag till middag i svensk tid** *(UTC till 25/9, DECISIONS #366)* — tiden skiftas 12 h, samma räknesätt som T-A
  (`scripts/grind-t-a.ts`), så att en natt inte delas av midnatt (Bengt 20/9, DECISIONS #246). Skälet är mätt: räknat per
  UTC-dygn delades 159 av 454 stationsnätter i två, eftersom 66 % av fallen ligger 21–03 UTC (#245) — och varje delad
  natt hade gett två utfall och blåst upp antalen mot golven i KB-C2 och KB-D4. Tolvtimmarsgränsen vaktas av
  kontraktsgrinden över T-A, R-A och uppspelningen.

**Tidsvinst redovisas bredvid, men räknas aldrig som nettonytt** (TROSKLAR-TRENDEN T-B): en kombination som bara är
tidigare än punktregeln på tillfällen den ändå fångar klarar inte KB-B1.

### KB-C — Domens giltighet (utan C fälls ingen dom alls)

**Den strängaste delens underlagskrav gäller, vart och ett för sig.** För efterhalkan betyder det både Ö-C och T-C:

| # | Villkor | Ärvt från |
| :-- | :-- | :-- |
| KB-C1 | ≥ 30 nätter med regn följt av frost, ≥ 20 stationer, båda halvorna av perioden | Ö-C1–C3 |
| KB-C2 | ≥ 40 facit-halttillfällen inom räckvidd, ≥ 15 frostnätter, ≥ 3 län, ingen station > 25 % av underlaget | T-C |
| KB-C3 | **Fysikkontrollen:** träffarna toppar efter midnatt och är vanligast klara, vindstilla nätter. Klarhetsdelen kräver att molntäckningen är mätt (TROSKLAR-TRENDEN T-A) — tills dess döms bara timfördelningen | Ö-C4, T-A |
| KB-C4 | **Täckningen utskriven före tabellen:** andel segmenttimmar där alla delar hade åsikt, och där kombinationen föll tillbaka (V2) | kartan §6.2 |
| KB-C5 | **Marginalvakten:** ett mått inom ±1,96 SE från sitt golv ⇒ OAVGJORT, aldrig KLARAR eller FALLER | TROSKLAR-SKUGGAN §3 |
| KB-C6 | **Läsfönstret:** minutberoende avläsningar inom sju dygn, tills vinterdatan exporteras (grepp 3, #83 steg 2) | Ö-D |

### KB-D — Förarfacit: en ny källa, och hur den får räknas

Förarnas *Stämde* / *Stämde inte* (S4, `driver_facit`) finns inte i någon av de fastställda facitstackarna. Den ska
in, för den är betans enda snabba facit — men den har två svagheter som måste stå skrivna före första svaret:

1. **Urvalet går inte att mäta.** Servern ser bara svaren, aldrig vilka varningar som hördes utan svar — och ska inte
   göra det (produktinvarianten). En förare som blev överraskad svarar troligen oftare än en som inte blev det.
2. **Svartis syns inte heller för en förare.** *Stämde inte* kan betyda att vägen var torr — eller att isen inte märktes.

Därför:

| # | Regel |
| :-- | :-- |
| KB-D1 | *Stämde* **bekräftar** en träff |
| KB-D2 | *Stämde inte* **fäller** en fyrning som falsklarm bara om ingen annan facitkälla bekräftar halka inom utfallsfönstret **och** ytan inte kom inom nära-miss-bandet |
| KB-D3 | **Förarfacit ensamt fäller eller friar ingen dom.** KB-B redovisas två gånger, med och utan förarfacit. Pekar de åt olika håll är utfallet OAVGJORT. **Följden ska man vara beredd på:** förblir omklassningarna tomma blir januari OAVGJORT även om hundratals förare svarat *Stämde* |
| KB-D4 | **Underlag (fastställt 17/9, #225/#226):** ≥ 30 svar på kombinationens varningar, från ≥ 5 förare, och ingen förare står för mer än 25 % · *22/10 (Bengt, DECISIONS #678, B4-82): svaren bär ingen identitet (#378), så ≥ 5 förare räknas som testarna i gruppen, och domen skriver ut att 25 %-villkoret inte kan prövas.* |
| KB-D5 | **Trafiklärarnas svar redovisas separat** (Skyltfonden AP3, DECISIONS #216) — som expertfacit, aldrig viktade in i samma tal |
| KB-D6 | **Provrader räknas aldrig** — de två som finns i dag är prov (kort #196) |

**Kamerabilden, och en motsägelse i facitstackarna som rättas här.** Tre fastställda dokument säger olika saker:

| Dokument | Kamerabild får fälla falsklarm? |
| :-- | :-- |
| TROSKLAR-SKUGGAN §2 | **nej** — svartis syns inte i bild |
| TROSKLAR-VATTENPLANING §2 | **ja**, när bilden visar torr vägbana — torr väg motbevisar stående vatten |
| TROSKLAR-OVERGANGAR §8 | **ja**, utan förbehåll |

**För kombinationer gäller (fastställt 17/9, #225/#226):** en kamerabild får fälla kombinationens **premiss** — *vägen är blöt* — när
den visar torr vägbana. Den får **aldrig** fälla **utfallet** *det blev is*. Det är VATTENPLANING:s regel och
SKUGGANS asymmetri på en gång, och skillnaden mot OVERGANGAR §8:s "ja" är att premiss och utfall hålls isär. Ändras
OVERGANGAR §8 ska det ske som ett eget beslut vid fastställandet — inte som en glidning. **Gjort 17/9:** regeln står för
kombinationer i OVERGANGAR §8; (a):s egen rad är orörd — att ändra den vore en lättnad av (a):s grind.

---

## 5. Regel D — gemensam kalibrering

**Tillägg till ändringsparagrafen i varje tröskeldokument (§8/§9/§10 beroende på dokument).** Gäller bara parametrar
som verkar i en kombination. En dels ensamma tröskel följer delens eget dokument, som i dag.

| # | Regel |
| :-- | :-- |
| **D1** | **Delarnas trösklar ändras aldrig av en kombination.** Kombinationen har egna parametrar, och de får bara ta värden ur delarnas skrivna svep. En gemensam kalibrering väljer — den uppfinner inte |
| **D2** | **Startvärden före första natten.** Kombinationens parametrar sätts innan dess första skuggkörning — för betan: innan den släpps — ur svepen, **utan facitutfall**, och skrivs i DECISIONS med datum och skäl |
| **D3** | **Kalibrering och dom på skilda nätter.** En gemensam kalibrering görs högst en gång per säsong, vid en tidpunkt som står i DECISIONS innan den inträffar, och bara på data före den tidpunkten. Kombinationen döms därefter bara på data efter den. Samma natt får aldrig både välja parametrar och döma dem |
| **D4** | **Målet skrivs före kalibreringen:** största nettonytt med priset under kombinationens tak (efterhalkan: Ö-B2, ≤ 25 %). Vinnaren ska hålla i **båda halvorna** av kalibreringsperioden (T-A:s tidsdelningskrav) — annars behålls startvärdena |
| **D5** | **Alla prövade punkter redovisas,** inte bara vinnaren. Antalet står bredvid vinnarens tal. En vinnare ur 1 296 punkter och en ur fyra är inte samma påstående |
| **D6** | **Frysning innan domdata läses:** värden, antal prövade punkter och datum i DECISIONS. Därefter gäller delarnas ändringsregim för kombinationen: ingen tröskel ändras, skärpning med en rad från Bengt, **lättnad utesluten när utfallet är sett** (TROSKLAR-SKUGGAN §5) |
| **D7** | **En andra kalibrering är en ny fråga** (kartan §9): ny text skriven före mätning, nytt domfönster, egen grind. Aldrig två kalibreringar på samma domfönster |

**Varför D3 är nödvändig och inte byråkrati:** se §3. Med 1 296 punkter hittar en kalibrering alltid något som ser
bra ut. Det enda som skiljer ett fynd från en slump är att det håller på nätter som inte var med när det valdes.

**DELGRINDARNAS KÖRNINGAR OCH D3** (tillagt 20/9, kort #216, DECISIONS #265 — Axels val, Bengts ja).
D3 säger att samma nätter aldrig får både välja parametrar och döma dem. Skyddet är poröst om en DELGRIND trycker
sitt svep rangordnat på träffandel innan kombinationen kalibrerats: T-A:s svep är **fönster · lutning · startband**,
alltså tre av kombinationens sex dimensioner, och `grind-t-a.ts` körs inom sju dygn efter varje frostnatt — genom hela
kalibreringsfönstret. Vore rangordningen tryckt varje gång hade de tre dimensionernas utfall varit avläst och loggat i
CI långt före 1/2.

**Regeln:** en delgrind får räkna sitt svep när som helst — instrumentet ska vara prövat — men **rangordningen trycks först när delgrindens egen domspärr släpper**. Underlag, täckning och fysikkontroll skrivs som förut; det är
ordningsföljden mellan punkterna som hålls tillbaka. Byggt i `grind-t-a.ts` 20/9.

**Vilken regel skyddar vilken dom.** D2 skyddar **januari-domen**: utan startvärden satta före utfallet döms betan på
värden som redan anpassats efter det den döms på. D3 skyddar **mars-domen** på samma sätt för kalibreringen. D4:s krav
på båda halvorna är ett andra, billigare skydd inuti kalibreringen. D5 är redovisning, inget skydd.

**ÄNDRING 1/10 2026 — kalibreringen görs i kuvösen på vintern 2024/25** (DECISIONS #425; Bengt 1/10 *"vi kör både riktningsprov och
kalibreringsdata"*, Axel samma dag via Bengt: ok). Säsongens enda gemensamma kalibrering (D3) görs på en gången vinter, ur Trafikverkets
historiska uttag (kort #232), i stället för 1 februari 2027 på data från november–januari. **D1–D7 gäller oförändrade:** tidpunkten skrivs
i DECISIONS innan kalibreringen görs (D3) · målet skrivs före, och vinnaren ska hålla i båda halvorna av vintern 2024/25, annars behålls
startvärdena (D4) · alla prövade punkter redovisas (D5) · värdena fryses innan årets domdata läses (D6) · det blir ingen andra kalibrering
1 februari (D7). Riktningsprovet (DECISIONS #424) körs först och väljer ingenting.
**Följden för domarna:** dom 2 i mars får hela vintern 2026/27 som domdata, inte bara tiden efter 1 februari. **Dom 1 i januari rörs
inte:** betan släpps och döms på startvärdena från 16/9 (D2, *"Ingen kalibrering före"*). Ska betan i stället starta på kalibrerade
värden är det ett eget beslut av Bengt och Axel, taget innan den släpps.
**Förbehåll, sagt före körningen:** kuvösens facit är stationens egen yta efter varningen — *det blev kallt*, inte omklassningar, bilder
eller förarsvar. D4:s mål räknas alltså på ett tunnare facit än årets. Ändringen lutar sig inte mot något utfall: inget ur vintern
2024/25 är läst när den skrivs.

**ÄNDRING 1/10 2026 — vilka värden betan hörs på** (DECISIONS #427, #428). **Bengts ja 1/10; Axels godkännande samma kväll, via Bengt
(*"axel godkänner"*) — ändringen gäller.** Betan (efterhalkan) släpps i november på **de värden kuvösens kalibrering fryser, om vinnaren håller i båda
halvorna av vintern 2024/25 (D4) — annars på startvärdena från 16/9**. Det andra värdeparet följs i skuggan på samma nätter (#427), och
dom 1 i januari dömer betan som den släpptes, alltså det värdepar som hördes. Raden *Ingen kalibrering före* i §7 betyder därmed: ingen
kalibrering på årets vinter. D2 läses så: värdena sätts före betans första natt och utan facitutfall **från vintern de döms på**; de
kalibrerade vilar på facit från 2024/25. D3 och D7 gäller oförändrade — en kalibrering, på andra nätter än domens.
**Valet är gjort innan kalibreringens resultat finns** (kuvösen har inte fått datan 1/10), så rösten väljs inte efter utfallet. Hinner
kalibreringen inte bli klar och frysas före betans första natt gäller startvärdena. Förbehållet ovan står: kuvösens facit är *det blev
kallt*, och D4:s krav på båda halvorna är det som ska hindra att ett tunt facit väljer fel.
**UTFALL 6/10 2026 (DECISIONS #468, förregistrerad samma dag före körningen):** 48 punkter, 32 räknebara; ingen under taket 25 % (lägst 40,4 %, startvärdena 45,1 %). **Startvärdena frysta (D6)** med Bengts ord; betan hörs på dem (#428). Ingen tröskel rörd.

---

## 5b. Regel L — ändring efter att utfallet är sett

**Införd 15/10 2026** (Bengt för båda: *"ja enligt lydelsen L1-4 från nu"*, DECISIONS #564; förslaget
`docs/FORSLAG-ANDRINGSREGELN-2026-10-02.md`, kort #282). Gemensam för alla tretton tröskeldokument. Den ersätter meningen
*"lättnad är utesluten så snart utfallet är sett"* och dess varianter. Regeln ska hindra att **samma data både lär oss tröskeln och
godkänner den**, inte att vi lär oss av ett utfall.

**Lättnadsvägen används inte (22/10 2026, Bengt: *"vi förklarar ingenting och kringgår regel L"*, DECISIONS #678, B4-87).**
Skyltfondsansökan (skickad 30/9, bilaga 1 och 7) säger *"En tröskel får skärpas men aldrig lättas när utfallet väl är sett"*. Den
meningen hålls: ingen tröskel i de tretton dokumenten lättas efter sett utfall enligt L2 och L4. L1 och L3 gäller som förut, och
texten nedan står kvar. En lättnad efter sett utfall kräver ett nytt beslut, och då är frågan om fonden ska få veta öppen igen.

| # | Regel |
| :-- | :-- |
| **L1** | **Domen på lästa data står som den föll.** Den skrivs aldrig om, och en senare ändring gör inte en fallen grind klarad. |
| **L2** | **En lättnad gäller bara data som ingen i projektet har läst utfallet på.** För en pågående vinter: data efter postens datum. Posten bär nytt datum och skriver ut det tal som var sett när den skrevs. |
| **L3** | **En ändring som flyttar ett redan sett tal mot godkänt är en lättnad,** också när tröskelns tal står kvar: annan population, annan kandidat, annan indelning, annan underlagsspärr. Frågan besvaras skriftligt i posten: *hade ändringen föreslagits om talet redan hade klarat sig?* |
| **L4** | **Skälet får inte vara utfallet.** En lättnad ska antingen (a) härleda den nya gränsen ur följden för föraren, alltså vad felet kostar, med härledningen utskriven, eller (b) minska anspråket, så att resultatet får bära mindre än förut (stärka i stället för utlösa, karta i stället för röst). *"Modellen klarade inte gränsen"* är inget skäl. |

**De sju strängare dokumenten.** Sju dokument tillåter ingen ändring alls efter första läsningen, inte heller en skärpning. Regel L
rör inte det. Där blir en lättnad i praktiken det NEDERBORDSTYPEN redan säger: en ny prövning, med egen text och eget domfönster.

**Formkrav.** En lättnad kräver båda signaturerna, före det att de nya data läses, och en DECISIONS-post med fyra saker: det sedda
talet, skälet enligt L4, vilka data den gäller enligt L2 och svaret på frågan i L3. En skärpning kräver som förut en rad från Bengt.

**Det här ändras inte:**

- **De absoluta undantagen står kvar, oavsett signaturer:** V1 och KB-D3 (§10), taket för farliga fel K-A2 och §1:s avgränsning
  (TROSKLAR-FRYSKLASSNINGEN §7), givarvakten (TROSKLAR-RIMFROST), §1.1:s tak (TROSKLAR-SMHI-FORSTARKAREN) och undantagen i
  TROSKLAR-VAGLAGETS-ALDER. De får skärpas men aldrig mjukas upp. **Regel T står inte längre bland dem** — låset hävdes samma dag
  (DECISIONS #563), och den ändras som tröskeldokumenten.
- **Regel D** (D1–D7, §5) gäller som förut. L2 är samma tanke som D3 och D7: lärande och dom på skilda data.
- **Blindningen** och rätten att justera fritt *före* första läsningen.
- **Allt som redan är dömt.** Regeln gäller framåt, från 15/10 2026.

## 6. Regel T — tröskelregeln i Axels lydelse

### 6.1 Lydelsen

> **En storhet som inte kan motbevisas av en mätning får inte utlösa en varning. Extrapolation faller. Minne av
> mätningar består.**
> — Axel, 14/9 (kartan §13.2, DECISIONS #184)

**Fastställd 16/9** (Bengt; Axel håller med om lydelsen — DECISIONS #220), införd i TROSKLAR-FRYSKLASSNINGEN §1 och §7.
Den ersätter den gamla meningen *"en modellerad storhet får aldrig vara en avtryckare"* (TROSKLAR-FRYSKLASSNINGEN §1
och §7). Kartan §13.2 sade redan att Axels lydelse är bättre. Den gamla förbjöd bokstavligen varje integrerad
storhet — också minne av mätningar, som aldrig var det regeln skrevs mot.

*Ändrat 15/10 (DECISIONS #563, Bengt och Axel): regeln ändras sedan dess med båda signaturerna (§10), och ett tidsbegränsat
undantag gäller kandidaten NIVÅ 2+BLANDNING (TROSKLAR-SKUGGAN §4(d)).*

### 6.2 Vad orden betyder, så att de går att tillämpa

| # | Precisering |
| :-- | :-- |
| **T1** | **Motbevisbar prövas per tillstånd, inte på varningens utfall.** Varje tillstånd som utlösningsvillkoret vilar på (*vägen är blöt*, *ytan faller*) ska ha en namngiven mätning som, på varningens plats och inom utfallsfönstret, kan visa att tillståndet inte rådde när varningen gavs — och som inte själv är härledd ur samma indata som påståendet. **Att utfallet (*det blev is*) kan kontrolleras efteråt räcker inte:** varje prognos kan fällas i efterhand, och prövades regeln där skulle den inte stänga något *(tätat 16/9)* |
| **T2** | **Vittnet ska finnas.** Varje utlösande storhet namnger sitt vittne i sitt tröskeldokument, och vittnet är bevisat med innehåll — minst ett objekt, inte en tom tabell — innan storheten når rösten. **En regel vars vittne är tomt är skriven men inte i kraft** |
| **T3** | **Extrapolation** är ett värde för en plats där ingen mätt, som ingen mätning på platsen kan fälla — offsetmodellens temperatur långt från ankare. Den får inte utlösa. Den får fortsatt stärka eller försvaga en varning som vilar på en mätning (E1, TROSKLAR-SMHI-FORSTARKAREN §1.2) |
| **T4** | **Minne av mätningar** är ett aggregat av uppmätta värden med känd kedja — regn inom N h, lutning över ett fönster. Det får utlösa, under sina egna grindar |
| **T5** | **Interpolation** mellan två eniga stationer (#153 beslut 2 b) är ett värde där ingen mätt och faller under T3: **förbjuden som utlösare.** #153 beslut 2 är **ingen öppning** i regeln — det fattas som eget beslut och får bara bära utlösning där ett vittne **på platsen** kan fälla värdet (T1–T2); då är det inte längre extrapolation i T3:s mening. **Frysklassningen (#103) förblir en konfidenshöjare** — K-A2:s tak och "ingen egen avtryckare" för klassningen står orörda *(tätat 16/9 — utkastet sade "varken tillåten eller förbjuden", fast T3:s definition omfattar den)* |
| **T6** | **Prognoser och modellprodukter** — SMHI:s varningar och prognoser, frysklassningen, en trend räknad framåt i tiden (till skillnad från den uppmätta lutningen, T4) — är varken mätning eller minne av mätningar. De får **stärka, försvaga eller förlänga** en varning som vilar på en mätning (N_varning förlänger N, TROSKLAR-OVERGANGAR §2.3; E1 förlänger försprånget, TROSKLAR-SMHI-FORSTARKAREN §1.2) — **aldrig ensamma utlösa.** Att en prognos kan kontrolleras i efterhand gör den inte motbevisbar i T1:s mening *(tillagd 16/9)* |

### 6.3 Vittnena i dag, 16/9

| Påstående | Vittne som kan fälla det | Läge |
| :-- | :-- | :-- |
| *vägen är blöt* (regn inom N h) | kamerabild som visar torr vägbana | ✅ kamerafacit har objekt — 26 vid Axels räkning 16/9 (DECISIONS #196) |
| | operatörens klassning (torr/Våt) | ⚠️ 0 omklassningar på 30 dygn (DECISIONS #189) — tom i september |
| *ytan faller* (lutning) | stationens egna mätningar efter fyrningen | ✅ minutdata på 848 stationer sedan 9/9 |
| *det blev is* (utfallet) | omklassning till halka/is | ⚠️ tom i september |
| | olycka i `situation_archive` (får bekräfta, aldrig fälla) | ✅ 3 122 olyckor på 30 dygn (DECISIONS #189) |
| | förarfacit | ⚠️ 0 riktiga svar — två provrader (kort #196) |
| *modellerad yta långt från station* | ingen | ⛔ faller som utlösare (T3) |
| *interpolerad yta mellan två eniga stationer* | ingen på platsen | ⛔ faller som utlösare (T5) |
| *SMHI-varning, frysklassning* | utfallet — men bara i efterhand | ⛔ utlöser aldrig ensam, får förlänga (T6) |

**Betans två premisser har alltså var sitt levande vittne i dag.** Utfallet har bara ett levande som får bekräfta
och inget levande som får fälla — de fylls när vintern kommer. T2 stoppar därför inte betan, men en dom i januari
utan fällande vittne blir OAVGJORT enligt KB-C och KB-D3, inte KLARAR.

### 6.4 Är det här en lättnad? — frågan som måste besvaras uttryckligen

TROSKLAR-FRYSKLASSNINGEN §7 säger att *"ett modellerat värde får aldrig bli en avtryckare … får skärpas men aldrig
mjukas upp — oavsett signaturer"*. En ny lydelse som tillåter något den gamla förbjöd vore just en sådan uppmjukning.

**Mitt svar är nej, av ett skäl som går att pröva:** den nya lydelsen öppnar ingen utlösare som den gamla skrevs för
att stoppa. Den gamla skrevs mot en **modellerad temperatur där ingen mätt** — grind A:s extrapolation — och den är
fortsatt förbjuden (T3). Det lydelsen gör är att säga högt att minne av mätningar aldrig var "modellerat" i regelns
mening (T4). **Om Bengt eller Axel läser det som en uppmjukning får ändringen inte göras.** Det ska avgöras som ett
beslut med den här paragrafen framför sig, inte som en glidning när betan närmar sig.

**Avgjort 16/9 — Bengt: ta Axels lydelse (DECISIONS #220).** Inte en uppmjukning, **på villkor att tre hål i utkastet
täts** — och de är tätade:

| Hål i utkastet | Varför det hade varit en uppmjukning | Tätat |
| :-- | :-- | :-- |
| T1 prövade *påståendet* inom utfallsfönstret | en prognos (*"det fryser framöver"*) kan alltid fällas i efterhand — då hade varje prognos klarat regeln | T1 prövar varje **tillstånd** villkoret vilar på, på varningens plats |
| T5 lät interpolation vara "varken tillåten eller förbjuden" | den gamla meningen förbjöd ett värde där ingen mätt; tystnad hade öppnat det | T5: förbjuden som utlösare, och #153 beslut 2 får ingen egen öppning |
| Prognoser stod inte nämnda | SMHI-varningen och frysklassningen hade kunnat läsas som "motbevisbara" | T6: stärka, försvaga, förlänga — aldrig ensamma utlösa |

**Axel håller med om den otätade lydelsen** (Bengt 16/9). Tätningarna ändrar inte hans tre meningar, bara
preciseringarna, och alla tre är skärpningar; han ska ändå ha läst dem. **Skyddet följer med:** den gamla meningen fick
aldrig mjukas upp oavsett signaturer (TROSKLAR-FRYSKLASSNINGEN §7), och regel T i sin helhet har nu samma skydd (§10).
Ett smalare skydd hade i sig varit en uppmjukning — och av samma skäl fick #153 beslut 2 ingen förbehållen öppning.
*Hävt 15/10 (DECISIONS #563, Bengt och Axel): regel T ändras sedan dess med båda signaturerna, och kandidaten NIVÅ 2+BLANDNING
har ett tidsbegränsat undantag (§10, TROSKLAR-SKUGGAN §4(d)). Stycket ovan beskriver läget 16/9.*

---

## 7. Första tillämpningen: efterhalkan som märkt beta

| Steg | Vad | Regel |
| :-- | :-- | :-- |
| Före första frostnatten | Betans startvärden ur §3:s svep, utan utfall, i DECISIONS (bedömningens S3). ✅ **Skrivna 16/9 (DECISIONS #222):** N 2 h · fönster 30 min · fall ≥ 0,8 °C per fönster · minsta regn > 0 · startband +1…+3 °C · radar av · N_varning av | D2 |
| November | Betan i drift, *"Halkvakt tror: frysrisk framöver"*. S1:s råa logg går bredvid, så att KB-A:s varianter kan spelas upp (§3). Testförarna — också trafiklärarna — får veta att värdena är gissade fram till februari (betaplanen, S5) | V1–V5 |
| **Januari** | **KB-B** på betan som den släpptes, under KB-C och KB-D. Ingen kalibrering före *(1/10, DECISIONS #428, Bengt och Axel: ingen kalibrering på årets vinter — betan kan ha släppts på värden kalibrerade i kuvösen på 2024/25, se §5)*. **Utfall (fastställt 17/9, #225/#226):** KLARAR eller OAVGJORT ⇒ betan fortsätter oförändrad till mars · FALLER ⇒ grenen tas bort | Ö-B:s golv |
| ~~**1 februari** (fastställt 17/9, #225/#226)~~ **I kuvösen, efter riktningsprovet** (ändrat 1/10, DECISIONS #425) | Den enda gemensamma kalibreringen, på vintern 2024/25 i stället för på data november–januari; tidpunkten skrivs i DECISIONS före. ✅ **Gjord 6/10 (DECISIONS #468): ingen punkt under taket, startvärdena frysta** | D3–D6 |
| **Mars** | **KB-A och KB-B** på data efter kalibreringens tidpunkt (1/10, #425: i praktiken hela vintern 2026/27; förut *efter 1 februari*) — KB-A med varianterna för radar, regnmängd, startband och SMHI-förlängning ur arkiven (§4, #223, #225). Mars-domen dömer alltså riktig, okalibrerad vinterdata (DECISIONS #186) | — |

---

## 8. Vad som skulle fälla kombinationen

Skrivet före mätningen (DECISIONS #71):

1. **KB-B1 under golvet eller KB-B2 över taket.** Kombinationen har inte rätt att tala. För betan betyder det att
   grenen inte har stöd i mätning efter januari — beslutet om att ta ut den är Bengts och Axels.
2. **Varje del BÄR INTE (KB-A).** Kombinationen är en omväg till en enklare regel. Den enklare regeln döms i sitt eget
   dokument.
3. **Fysikkontrollen faller (KB-C3).** Kombinationen är rätt av fel skäl, vilket inte är rätt.
4. **Domen ändrar riktning när givarvakten slås på.** Då satt den i bruset (samma kontroll som
   TROSKLAR-FRYSKLASSNINGEN §5 punkt 4).
5. **Kalibreringens vinnare håller inte i båda halvorna (D4).** Inte en fällning av kombinationen, men
   startvärdena står, och det ska stå i domen.

---

## 9. Ordning — vad görs när

| Steg | Vad | När | Vem |
| :-- | :-- | :-- | :-- |
| 1 | **Detta dokument** | ✅ utkast 16/9 | Claude |
| 2 | Fastställande av C och D | ✅ **17/9** — Bengt (#225), Axel kontrasignerade (#226) | Bengt, Axel kontrasignerar |
| 3 | Fastställande av T | ✅ **16/9, före 2**, på Bengts order (DECISIONS #220) | Bengt; Axel håller med om lydelsen (§6.4) |
| 4 | ✅ **I samma commit som 2 (17/9):** D-raden i ändringsparagrafen i tio tröskeldokument · kamerabildens regel för kombinationer i TROSKLAR-OVERGANGAR §8. T:s lydelse in i TROSKLAR-FRYSKLASSNINGEN §1 och §7 (16/9) | vid fastställandet | Claude |
| 4b | ~~Vidga S1:s logg eller stryk~~ **Strykt — beslutat 16/9** (§3, DECISIONS #219), **radarn undantagen 17/9** (#223). Kopplingen station↔väg: **5 km** (Bengt 17/9, #225 — som mätningen #218). Före januari: uppspelningen ur arkivet provkörs. Mätningen av radarns bidrag körs om inom första frostmånaden. Radar- och väderarkivet måste finnas kvar till mars (grepp 3, #83 steg 2) | före januari-domen | Claude; kopplingen Bengt |
| 5 | Betans startvärden (D2) | ✅ **skrivna 16/9, Bengt ja 17/9** (DECISIONS #222, #225, §7) | S3: Bengt (värden), Axel (motorn) |
| 6 | KB-B | januari | Claude mäter, Axel dömer |
| 7 | Kalibreringen (D3–D6) | ~~1 februari (förslag)~~ i kuvösen på vintern 2024/25, efter riktningsprovet (ändrat 1/10, DECISIONS #425) ✅ **6/10 (#468): startvärdena frysta** | Claude, Bengt fryser |
| 8 | KB-A och KB-B | mars | Claude mäter, Axel dömer |

---

## 10. Ändring

Fram till kombinationens första skuggkörning — för efterhalkan: betans första natt — får §2–§4 justeras av vem som
helst av oss med en rad i DECISIONS. **Därefter gäller D6:** ingen tröskel ändras, skärpning med en rad från Bengt,
lättnad utesluten när utfallet är sett. *Sedan 15/10 prövas en lättnad efter sett utfall enligt regel L (§5b, DECISIONS #564).*

**Undantagen från all lättnad:** V1 (additiv) och KB-D3 (förarfacit ensamt fäller ingen dom). De får skärpas men aldrig
mjukas upp — **oavsett signaturer**.

**Regel T** (§6) ändras sedan 15/10 som tröskeldokumenten: genom en daterad DECISIONS-post med båda signaturerna, aldrig som en
lättnad efter att utfallet är sett (DECISIONS #563, Bengt och Axel). Låset *"oavsett signaturer"* från 16/9 (#220) är hävt.
Lydelsen och T1–T6 står kvar som huvudregel, och ett beslut som vill låta något utlösa prövas mot T1–T3 eller fattas som ett
uttryckligt undantag. **Gällande undantag:** kandidaten NIVÅ 2+BLANDNING, till domen i mars 2027 (TROSKLAR-SKUGGAN §4(d)).

---

*Källor: docs/INTEGRATIONSKARTAN.md §2, §6.2, §7.2–§7.4, §8, §9, §13.2, §13.4; docs/BEDOMNING-2026-09-15.md S1–S6,
S10; docs/TROSKLAR-OVERGANGAR.md §2, §4 (Ö-B, Ö-C, Ö-D), §8; docs/TROSKLAR-TRENDEN.md §2, §4 (T-A, T-B, T-C);
docs/TROSKLAR-TYSTNADSFEL.md §4–§6; docs/TROSKLAR-SKUGGAN.md §2, §3 (marginalvakten), §5;
docs/TROSKLAR-VATTENPLANING.md §2; docs/TROSKLAR-FRYSKLASSNINGEN.md §1, §5, §7;
docs/TROSKLAR-SMHI-FORSTARKAREN.md §1.2; TAVLA.md #153 (beslut 2), #196; DECISIONS #61, #68, #71, #184, #186,
#189, #196, #198, #201, #216.*
