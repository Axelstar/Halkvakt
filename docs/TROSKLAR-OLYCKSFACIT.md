# TROSKLAR-OLYCKSFACIT

**Kort:** #376 OLYCKSFACIT — vilka olyckor hör ihop med halka? **Status:** ✅ **FASTSTÄLLT 2026-11-06 av Bengt och Axel** (DECISIONS #798;
skrivet i #797). Texten som signerades är filen på main 947d180f, sha256 `e2558045706e48ce525e03dc74a33a609750b05110738ac0ddf98b9b8323a3e3`.

Reglerna i §4 är skrivna innan någon olycka har klassats, och ingen av dem kommer ur ett utfall. Efterkontrollen (`sql/085`) migreras
först när dokumentet är signerat.

**§9 (steg 4: bedömningen per olycka, veckan och säsongen) tillades 6/11, före den första klassningen, och FASTSTÄLLDES samma dag av
Bengt och Axel** (DECISIONS #802, #803), med valen i §9.8 som rekommenderat. §1–§8 gäller som de signerades.

**§10 (klassningen efter sex timmar) tillades och FASTSTÄLLDES 11/11 av Bengt och Axel** (DECISIONS #841, #842). Det ändrar §2, §3, §5 och
§9.5; varje ändrat stycke säger det och bär den gamla lydelsen. Klasserna i §4 och allt annat gäller som förut.

**§11 (det nya upplägget: olycksarten, fönstret fram till starten, kollisionerna, småvägsröstens lager, förifyllda åtgärder, läsningen i
veckans ärende och nämnaren) tillades 13/11** (DECISIONS #852). Det ändrar §3, §4, §5, §9.1, §9.2 och §9.5, och varje ändrat stycke säger
det och bär den gamla lydelsen. ✅ **FASTSTÄLLT 2026-11-13 av Bengt och Axel** (DECISIONS #852, #853).

**§12 (K-lagret följer den kandidat som talade) tillades och FASTSTÄLLDES 13/11 av Bengt och Axel** (DECISIONS #856). Det ändrar §9.1.

**§14 (missarna mot facit som inte bygger på stationen) förregistrerades 21/11 på Bengts ord** (DECISIONS #946, kort #676). Det ändrar §9.5
med en punkt 9, och ingen klass.

**Varifrån det kommer.** Bengt 6/11: *"Analys av olyckor är ett av de mest effektiva metoderna för att se om varningssystemen fungerar.
Olyckan fungerar som facit."*
- Steg 1 (DECISIONS #796) fryser vad varje varningslager sa när olyckan började.
- Steg 2 är det här dokumentet. Det avgör vilka tysta olyckor som hör ihop med halka och därför ska ha en åtgärd.

**Husreglerna som gäller:**
- tröskeldokument före kod;
- tystnad är en funktion;
- trösklarna är daterade före mätningen och skrivs inte om när talen har kommit (§7);
- inget fält bär en tröskel förrän det har passerat värdevakten.

---

## 1. Vad klassningen är, och vad den inte är

- **Olyckan är facit för varningssystemen, inte för vägen** (DECISIONS #247). Att en olycka hände visar inte att det var halt.
- **Klassningen avgör bara två saker:** vilka tysta olyckor som ska ha en åtgärd i dagens ärende (§5), och vad som räknas i veckans sammanställning (steg 4).
- **Den dömer ingen grind och ändrar ingen tröskel** i appen eller i kandidaten.
- **En tyst olycka som är TYDLIG eller TROLIG är ett skäl att läsa, inte ett bevis** på att appen hade fel.

## 2. Populationen

- Populationen är varje olycka av typen `Accident` i `situation_archive` som `olycksfacit_fanga()` (sql/084, sql/085) har fångat, med start från 6/11 2026.
- **Dubbletter** är en tidigare rad inom 300 m och 30 minuter. De klassas, men ärendet räknar dem inte.
- **En olycka klassas en gång**, när den är minst sex timmar gammal och händelsen inte har setts i flödet den senaste timmen, och klassen
  ändras aldrig efteråt. (Ändrat 11/11, §10. Förut: *när den är minst 24 timmar gammal*.)

## 3. Måtten: vad efterkontrollen läser

| Fält | Källa | Fönster |
| :-- | :-- | :-- |
| `text_efter` | `situation_archive.message` vid kontrollen. Klassningen läser den tillsammans med texten vid fångsten | vid kontrollen: minst sex timmar efter starten, när händelsen har lämnat flödet (§2). (Ändrat 11/11, §10. Förut: *ett dygn efter starten*.) |
| `yta_min`, `dagg_min` | den **närmaste vaktade stationen inom 15 km**: dess lägsta yta och daggpunkt | 2 timmar före till starten. (Ändrat 13/11, §11, D1. Förut: *2 timmar före till 2 timmar efter starten*.) |
| `fukt_efter` | samma station: regn, snö, eller nederbörd som inte är `no`/`Dry` (snapshotkärnans fukt) | samma |
| `rimfrost_efter` | samma station: yta ≤ 0 °C och under daggpunkten | samma |
| `halka_efter` | A1:s sträcka (inom 100 m vid fångsten): satte Trafikverket kod ≥ 2 eller ett halkord? **Bokförs, klassar inte** | 6 timmar efter starten |

**Vakterna är driftens**, som snapshoten och grind A har dem:
- #75: ytan högst 12 °C under luften;
- radvakten: vid luft ≥ 10 °C högst 8 °C gap;
- karantänen: tre brott mot #75 under de sju dygnen före starten;
- den långsamma vakten: `givarfel_dygn`, senaste ögonblick i felet inom tre timmar före starten.

Kontraktsgrinden vaktar talen. Fälten `surface_temp_c`, `air_temp_c` och `dewpoint_c` har spann i `scripts/vardevakten.ts`, och
`precipitation` läses som ordlista, aldrig som sanningsvärde.

## 4. Klasserna, i ordning

Den första regeln som stämmer gäller. "Texten" är texten vid fångsten och texten efteråt tillsammans, läst utan hänsyn till stora
och små bokstäver. Ett ord räknas bara som eget ord, inte inuti ett annat.

| # | Klass | Regel |
| :-- | :-- | :-- |
| 1 | **INTE** (vilt) | Texten nämner vilt, älg, rådjur, hjort, vildsvin, ren eller djur |
| 2 | **TYDLIG** | Texten har ett halkord (*hal, halt, halk…, is, isen, isig…, ishalk…, sladd…, glashal…, blixthalk…*) **och** `yta_min` ≤ +1 °C |
| 3 | **TROLIG** | Olycksarten är *ett fordon* eller *flera fordon* (§11.2) **och** `yta_min` ≤ 0 °C **och** fukt eller rimfrost. Skälet för *flera fordon* är *kollision*. (Ändrat 13/11, §11, D3 och D2. Förut: *Texten säger singel…*.) |
| 3b | **TROLIG, väglaget** | `halka_efter` (Trafikverket satte halka på A1:s sträcka inom sex timmar efter starten, §3) **och** `yta_min` ≤ +1 °C eller okänd. Skälet börjar med *väglaget efteråt*. (Tillagt 21/11, §13.) |
| 4 | **INTE** (varmt) | `yta_min` > +3 °C |
| 5 | **OKLAR** | Allt annat, också när ingen vaktad station finns inom 15 km |

Utan station är ytan okänd. Då kan bara regel 1, regel 3b och regel 5 ge en klass. Reglerna står ordagrant i `sql/085_olycksfacit_klassning.sql`
(`olycksfacit_efterkontroll`), och integrationsprovet #797 prövar varje regel och varje vakt med en fälla. Sedan 13/11 står de i
`sql/110_olycksfacit_upplagg.sql`, med olycksarten i `olycksart()`; integrationsproven #852 prövar ändringarna med ett motprov var.

## 5. Vad som följer

- **Dagens ärende** med etiketten `olycka` (steg 3, funktionen `olycksfacit`, varje morgon 05:17 UTC) skrivs för det svenska dygnet i går.
  (Ändrat 11/11, §10. Förut: *i förrgår*.)
  - Det bär en tabell per klass och utfall, och orsakerna till tystnaden.
  - Under *Att åtgärda* listar det varje olycka som är TYDLIG eller TROLIG och där appen teg (täckt eller otäckt), utom kollisionerna
    (§11, D2).
  - Ärendet är publikt och bär bara väg, tid, läge, koder och antal, aldrig kandidatens tal.
- **Stängningsregeln:** dagens ärende stängs av funktionen. En rad som passar ett känt mönster (§11.3) har en förifylld åtgärd, och de övriga
  läses i veckans ärende, som stängs först när varje rad har en åtgärd: ett kort på tavlan eller *ingen åtgärd* med skälet. (Ändrat 13/11,
  §11, A och B. Förut: *ärendet stängs först när varje rad under Att åtgärda har en åtgärd … Ett dygn utan sådana olyckor får ett ärende som
  stängs direkt.*)
  - Ett öppet ärende påminns var sjunde dygn.
  - Öppna `olycka`-ärenden tas upp med Bengt först i varje session, som `frist` och `dom` (CLAUDE.md).
- **Veckans sammanställning** (steg 4) gör återkommande orsaker till kort och frågor. Reglerna står i §9 (tillagt 6/11).

## 6. Valen

Claude rekommenderar. Bengt och Axel väljer, och valen förs in här före signeringen.

**Sett före skrivningen:** handanalysen av morgonens olyckor 6/11 (`Desktop/Olyckorna_2026-11-06`) och den första fångsten 6/11
07:45 UTC (23 olyckor). **Ingen olycka är klassad.**

| # | Val | Claudes rekommendation | Alternativet | Valt |
| :-- | :-- | :-- | :-- | :-- |
| 1 | *Hindersfri* som INTE (förslaget §2 B) | **Stryks.** Trafikverket skriver över texten med *"Vägen är hindersfri"* när vägen är röjd. Väg 700 vid Kinnared 6/11 bar redan den texten vid fångsten, tre timmar efter olyckan. Regeln hade gjort de flesta olyckor till INTE | Behåll den | Som rekommenderat |
| 2 | Stationens räckvidd | **15 km.** Kisa och E4 vid Linköping 6/11 hade ingen station inom 5 km | 5 km, A2:s räckvidd (DECISIONS #245) | Som rekommenderat |
| 3 | Utan station inom 15 km | **OKLAR.** Texten ensam räcker inte för TYDLIG | TYDLIG på halkordet ensamt | Som rekommenderat |
| 4 | Radarn | **Bokförs i fångsten, klassar inte** | Radarregn räknas som nederbörd i TROLIG | Som rekommenderat |
| 5 | Väglaget efteråt | **Bokförs (`halka_efter`), klassar inte.** Trafikverkets klassning efter olyckan kan vara en följd av olyckan | Halka efteråt räcker för TYDLIG | Som rekommenderat |

## 7. Ordning och ändring

1. Dokumentet fastställs av **Bengt och Axel**. Båda signerar.
2. **Efter signeringen:**
   - funktionen `olycksfacit` deployas (deploy-supabase);
   - `sql/085` migreras med DB-knappen;
   - beviset är den första klassningen (`klass` på rader i `olycksfacit`) och det första ärendet med etiketten `olycka`.
3. **Fram till den första klassningen** får §4 och §6 ändras av Bengt eller Axel, med en rad i DECISIONS. Därefter gäller regel L.

**Ändring efter sett utfall: regel L** (införd 15/10 2026, TROSKLAR-KOMBINATIONEN §5b, DECISIONS #564).
- En lättnad efter att utfallet är sett prövas enligt L1–L4:
  - L1: domen på lästa data står;
  - L2: lättnaden gäller bara data som ingen har läst;
  - L3: en ändring som flyttar ett sett tal mot godkänt är en lättnad;
  - L4: skälet får inte vara utfallet.
- Lättnaden kräver båda signaturerna och en post med det sedda talet.
- Här betyder lättnad en regel som gör färre olyckor TYDLIG eller TROLIG, alltså färre rader att åtgärda.

**Undantag från all lättnad:** §1:s avgränsning (klassningen dömer ingen grind) och regel 1 (viltet). De får skärpas men aldrig mjukas upp.

## 8. Signaturer

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 2026-11-06 | i chatten: *"när det gäller olyckorna så signerar axel och jag 1,2 och 3"*, på listan där steg 1 var signeringen med Claudes fem rekommendationer i §6 |
| Axel | 2026-11-06 | via Bengt i chatten, samma rad |

## 9. Steg 4: bedömningen per olycka, veckan och säsongen (tillagt 6/11 2026)

**Status:** ✅ **FASTSTÄLLT 2026-11-06 av Bengt och Axel** (DECISIONS #803). Texten som signerades är filen på grenen
`claude/olycksfacit-steg4` vid 62c58f4a, sha256 `4ad7dc7783ee25388a7d058dccb552e9ffd596019b2c56a52d38fe7f262c8c0f` med radsluten som LF. Skrivet före den första klassningen
(6/11 21:07 UTC): ingen olycka är klassad, och ingen regel här kommer ur ett utfall. Bengt 6/11: *"bygg steg 4"*, och *"en bedömning om halkvakt hade varnat vid olycka (för att
ev visa vid diskussion med försäkringsbolag o liknande i ett sälj) o alternativt varför halkvakt inte varnade och om det behövs någon
förbättring i systemet"*.

### 9.1 Vad *varnade* betyder

- Fångsten (`sql/084`, `sql/085`) fryser vad lagren sa **när olyckan började**:
  - A1: väglaget som gällde vid starten;
  - K: den timme kandidaten talade med vid starten, med den kandidat som talade (§12, tillagt 13/11). Det är domloggens senaste körning före starten, räknad och högst två timmar
    gammal, som regelns färskhet. Saknas sträckan i den timmen hade den ingen kall punkt (*yta över 0*). Var körningen tyst, eller
    är timmen äldre, är skälet *ingen timme*. (Ändrat 7/11, DECISIONS #814. Förut: *kandidatens senaste timme som var skriven före
    starten*, utan åldersgräns. Den regeln räknade in varningar som var släckta sedan flera timmar.)
    **Storstädernas punkter (B och C, DECISIONS #815; signerat av Bengt och Axel 7/11):** K omfattar också närmaste
    stadspunkt inom 2 km, när dess brytare var på vid timmen. Den läses ur stadsloggen med samma timregel. Med brytaren av gäller K som
    för vägpunkterna, och stadspunkten bokförs med *brytaren av*.
  - A2: stationernas värden timmen före starten.
  - Småvägsrösten (lagret `smavag`, §11.4): närmaste punkt i småvägsröstens punktfil inom 0,5 km och vad rösten hade sagt vid starten. Den
    räknas som en varning bara när brytaren för punktens grupp var på. Med brytarna av bokförs den, som skuggans facit. (Tillagt 13/11, §11, C.)
- **VARNADE** betyder att minst ett av appens lager hade en aktiv varning på platsen när olyckan började.
- Det säger inte att någon förare med appen var där, och inte att olyckan hade undvikits. Ingen förardata läses (förslaget §4).

### 9.2 Bedömningen per olycka

Varje klassad olycka utom dubbletterna får en bedömning. Den första raden som stämmer gäller.

| Bedömning | Villkor | Vad den betyder |
| :-- | :-- | :-- |
| **RÄTT VARNING** | VARNADE, och TYDLIG eller TROLIG | Halkvakt hade en varning på platsen när en olycka med koppling till halka började |
| **VARNING, HALKA INTE BEKRÄFTAD** | VARNADE, och OKLAR eller INTE | Bokförs. Ingen slutsats |
| **MISS** | Tyst (täckt eller otäckt), och TYDLIG eller TROLIG | Ska ha en åtgärd (§5) och får ett förbättringsområde (§9.3). En kollision (§11, D2) räknas som miss men får varken åtgärd eller område. (Ändrat 13/11.) |
| **OKLAR TYSTNAD** | Tyst, och OKLAR | Ingen slutsats |
| **RÄTT TYSTNAD** | Tyst, och INTE | Tystnaden är en funktion |

### 9.3 Förbättringsområdet för en miss

Området läses ur fångstens orsaker. Den första raden som stämmer gäller.

| # | Område | Villkor |
| :-- | :-- | :-- |
| 1 | **Småvägsröstens drift** | Otäckt, eller *K: ingen vägpunkt*; och småvägsröstens lager (§11.4) sa *ingen timme* med brytaren på |
| 2 | **Småvägsröstens regel** | Otäckt, eller *K: ingen vägpunkt*; och lagret sa *torr* eller *fryser inte* med brytaren på |
| 3 | **Täckningen** | Otäckt, eller *K: ingen vägpunkt* |
| 4 | **Spridningsspärren** | *K: spridningsspärren* |
| 5 | **Vetot** | *K: veto* |
| 6 | **Ytan i modellen** | *K: yta över 0* |
| 7 | **Rimfrosten** | *K: fukt saknades*, och rimfrost vid stationen |
| 8 | **Fukten syntes inte** | *K: fukt saknades* |
| 9 | **Kandidatens drift** | *K: ingen timme* eller *K: inget värde* |
| 10 | **Övrigt** | Allt annat. En människa läser fallet |

Raderna 1 och 2 tillkom 13/12 (§18). Raderna 3–10 var förut 1–8 och är oförändrade.

- K står i villkoren eftersom kandidaten är det lager Halkvakt själv bygger.
- A1:s och A2:s orsaker följer med i raden, men de styr inte området.

### 9.4 Dagens ärende

Två tillägg i ärendet från §5:
- Varje rad under *Att åtgärda* bär missens förbättringsområde.
- En lista *Rätt varning* tar upp varje RÄTT VARNING med tid, väg, läge, klass och lagren som varnade.

### 9.5 Veckans ärende

- **Rubriken** är *Olycksfacit vecka ÅÅÅÅ-Vnn*. Veckan är ISO-veckan, måndag till söndag i svensk tid, och etiketten är `olycka`.
- **Det skrivs** av samma funktion och samma jobb som dagens ärende (05:17 UTC). Det görs den första morgonen då veckans söndag ligger minst ett dygn bort och alla veckans olyckor är kontrollerade, normalt på måndagen. (Ändrat 11/11, §10. Förut: *minst två dygn bort … normalt på tisdagen*.)
- **Den första veckan** är 2026-V45, från 6/11.
- **Ärendet bär:**
  1. bedömningarna i §9.2, med antal;
  2. vid de halkkopplade olyckorna (TYDLIG och TROLIG): hur många gånger A1, K och A2 varnade;
  3. missarna per förbättringsområde;
  4. veckans RÄTT VARNING fall för fall: tid, väg, läge, klass och lager;
  5. säsongen sedan 6/11: halkkopplade olyckor, RÄTT VARNING i antal och andel, och missarna per område; andelen står också utan
     klassen TROLIG, rimfrost (tillagt 24/12, DECISIONS #1183);
  6. nämnaren: per klass hur ofta Halkvakt varnade, med INTE delad på viltet och ytan över +3 °C och TROLIG på ett fordon och kollision
     (tillagt 13/11, §11, E), och TROLIG på rimfrost på egen rad, lyft ur ett fordon (tillagt 24/12, DECISIONS #1183);
  7. veckans missar utan förifylld åtgärd, en rad var att åtgärda (tillagt 13/11, §11, B);
  8. lagren tillsammans vid de halkkopplade olyckorna, för veckan och säsongen: både A1 och K, bara A1, bara K, varken A1 eller K men
     ett annat lager, och inget lager. Raderna utesluter varandra och summerar till de halkkopplade. *Bara K* är där kandidaten varnade
     och väglaget inte. Det är redovisning och ändrar ingen klassning, bedömning eller regel (tillagt 20/11, DECISIONS #925).
  9. veckans och säsongens missar delade på facit som inte bygger på stationen och facit bara på stationen (tillagt 21/11, §14).
  10. topplistorna per vägbit för säsongen, halkolyckorna (TYDLIG och TROLIG) för sig och alla olyckor, med veckans antal och hur
      många där Halkvakt varnade (tillagt 23/11, §15).
  11. missarna per åtgärd, för veckan och säsongen (tillagt 8/12, §16).
- **Förslagen.** Ett område med minst en miss under veckan och minst **två** under säsongen, veckan medräknad, är återkommande. Det står som en rad att åtgärda, med ett kort på tavlan, en fråga i bedömningens §4.2 eller *ingen åtgärd* med skälet. (Ändrat 8/12, §16. Förut: *minst **två** missar under veckan*.)
- **Stängning.** Ärendet stängs när varje rad har sin åtgärd. Utan ett återkommande område och utan en miss att läsa stängs det direkt. Ett öppet ärende påminns var sjunde dygn, som dagens. (Ändrat 13/11, §11. Förut: *Utan ett återkommande område stängs det direkt*.)
- **Publikt.** Som i §5 bär ärendet bara väg, tid, läge, koder och antal.

### 9.6 Säljregeln: vad som får sägas utåt

- **Bara RÄTT VARNING** får anföras som att Halkvakt varnade, med orden *"Halkvakt hade en aktiv varning på platsen när olyckan
  började"*. Lagret skrivs ut: Trafikverkets väglag (A1), stationerna (A2) eller kandidatens betavarning (K).
- **Aldrig** att en förare varnades eller att en olycka hade undvikits.
- **Aldrig ett enskilt fall utan säsongens andel bredvid**: RÄTT VARNING av de halkkopplade olyckorna.
- Missarna redovisas lika öppet, eftersom ärendena är publika.

### 9.7 Säsongsfacit för vinterläsningarna

- Förslagets säsongsfacit är andelen missar vägd på olyckor per variant: spridningsspärren, daggpunktsvägen och P1.
- Det byggs inte nu. Varje variant måste räknas om per olycka, och den räkningen skrivs som ett eget tillägg före marsdomen.
- Veckans säsongstal (§9.5 punkt 5) är grunden.

### 9.8 Valen

Claude rekommenderar. Bengt och Axel väljer, och valen förs in här före signeringen.

| # | Val | Claudes rekommendation | Alternativet | Valt |
| :-- | :-- | :-- | :-- | :-- |
| 6 | När ett område är återkommande | **Två missar samma vecka.** Varje miss har redan en åtgärd i dagens ärende, så veckan söker mönster, och två är det minsta mönstret | Tre i veckan, eller räknat över säsongen | Som rekommenderat; ändrat 8/12 till räknat över säsongen (§16) |
| 7 | Säljregelns ord | **Som §9.6**: *"aktiv varning på platsen när olyckan började"*, med lagret och säsongens andel | Kortare: *"Halkvakt varnade"* | Som rekommenderat |
| 8 | Trafikverkets olyckstext i ärendena | **Nej.** Ärendet bär bara koder (§5). Texten hämtas ur databasen när ett fall ska visas utåt | Ja, för RÄTT VARNING | Som rekommenderat |
| 9 | Säsongsfacit per variant (§9.7) | **Inför marsdomen**, som eget tillägg | Nu | Som rekommenderat |

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 2026-11-06 | i chatten: *"Vi signerar"*, på frågan om §9 med valen 6–9 som rekommenderat |
| Axel | 2026-11-06 | via Bengt i chatten, samma rad |
| Bengt | 2026-11-07 | §9.1, K-lagrets timme (DECISIONS #814): i chatten *"Ja, vi signerar"*, på frågan om ändringen till två timmar med omräkning bakåt |
| Axel | 2026-11-07 | via Bengt i chatten, samma rad |
| Bengt | 2026-11-07 | §9.1, storstädernas punkter i K-lagret (DECISIONS #815): i chatten *"ja till alla fem. Axel och jag signerar"* |
| Axel | 2026-11-07 | via Bengt i chatten, samma rad |

## 10. Tillägg 11/11 2026: klassningen efter sex timmar (DECISIONS #841, #842)

**Status:** ✅ **FASTSTÄLLT 2026-11-11 av Bengt och Axel.** Förslaget är `docs/FORSLAG-OLYCKSFACIT-DRIFTLARM-2026-11-08.md` §6. Bengt 8/11:
*"Jag vill gärna att vi inte ligger 24 timmar efter med olycksfacit"*.

### 10.1 Vad som ändras

| § | Förut | Nu |
| :-- | :-- | :-- |
| 2 | En olycka klassas när den är minst 24 timmar gammal | när den är minst sex timmar gammal **och** händelsen inte har setts i flödet den senaste timmen |
| 3 | `text_efter`: ett dygn efter starten | vid kontrollen, alltså enligt §2 |
| 5 | Dagens ärende gäller dygnet i förrgår | dygnet i går |
| 9.5 | Veckans ärende när söndagen ligger minst två dygn bort, normalt på tisdagen | minst ett dygn bort, normalt på måndagen |

- **Flödet** läses ur arkivet: den senaste timmen räknas bakåt från den händelse som `situation_archive` såg senast, inte från klockan. Står
  inläsningen still väntar kontrollen, i stället för att läsa en text som ännu kan ändras. Villkoret läser alltså data, inte ett
  klockslag, och en händelse som lever länge väntar tills den har lämnat flödet.
- **Oförändrat:** klasserna och deras ordning (§4), vakterna och stationens fönster (§3: två timmar före till två timmar efter starten),
  `halka_efter` (sex timmar efter starten, bokförs och klassar inte), dubbletterna, att en olycka klassas en gång, och §9:s bedömning.
- Byggt i `sql/108_olycksfacit_driftlarm.sql`: `olycksfacit_efterkontroll()` är `sql/085` ord för ord utom urvalet, och dagens och veckans
  dag i `supabase/functions/olycksfacit` (`DYGN_EFTER`). Integrationsprovet #842 prövar de båda villkoren och flödet när inläsningen står
  still, med ett motprov per villkor.
- **Fördröjningen** från olyckan till ärendet blir 6–30 timmar, i stället för 29–53.

### 10.2 Regel L

Ändringen kommer efter den första klassningen (6/11), så §7:s regel L gäller om den är en lättnad. Den ändrar inte vilka ord eller ytor som
ger en klass, bara när texten läses. Den kan bara göra färre olyckor TYDLIG eller TROLIG om Trafikverket skriver ett halkord eller *singel*
i texten efter kontrollen. Villkoret om flödet ska hindra det: texten läses först när händelsen har lämnat flödet.
- **L1:** de olyckor som redan är klassade rörs inte; en olycka klassas en gång (§2).
- **L2:** ändringen gäller bara olyckor som inte är kontrollerade när `sql/108` migreras.
- **L3, det sedda talet** (förslaget §6, mätt 8/11 i driften på 120 olyckor utan dubbletter sedan 6/11, varav 72 klassade):
  - ingen händelse syntes i flödet mer än 4 h 21 min efter starten; 2 över 3 h, ingen över 6 h;
  - texten efteråt var ändrad jämfört med fångsten i 27 av 72;
  - halkord bara i texten efteråt: 0; *singel* bara efteråt: 1, som blev TROLIG; vilt bara efteråt: 0.

  En kontroll sex timmar efter starten, med villkoret om flödet, hade läst samma text som kontrollen efter ett dygn för alla 120 och gett
  samma klass. Ändringen flyttar alltså inget sett tal.
- **L4:** skälet är fördröjningen till ärendet, inte utfallet.

### 10.3 Signaturer

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 2026-11-11 | i chatten: *"Ja, alla fyra"*, på förslagets fyra frågor, där fråga 4 var klassningen efter sex timmar (DECISIONS #841) |
| Axel | 2026-11-11 | via Bengt i chatten: *"axel signerar 641"* (DECISIONS #842) |

## 11. Tillägg 13/11 2026: det nya upplägget (DECISIONS #852)

**Status:** ✅ **FASTSTÄLLT 2026-11-13 av Bengt och Axel** (DECISIONS #852, #853). Texten som signerades är filen på grenen
`claude/olycksfacit-upplagg` vid 7da12b3d, sha256 `a0b9c37055e512c4f64866fb51f3195ffb325b54c78df6ca9728b0b449c69b86` med radsluten som LF. Förslaget mättes på veckan 6–12/11, med SELECT i
Supabase-panelen 13/11; det ligger privat på Bengts dator. Bengt 13/11, på frågan om singelkravet: *"är det verkligen rätt behandling att
kräva singelolyckor"*, och på förslaget: *"bygg allt"*. Byggt i `sql/110_olycksfacit_upplagg.sql` och `supabase/functions/olycksfacit`.

### 11.1 Vad som ändras

| Del | § | Förut | Nu |
| :-- | :-- | :-- | :-- |
| D1 | 3 | stationens fönster två timmar före till två timmar efter starten | två timmar före till starten: halka som kom efter starten orsakade inte olyckan |
| D3 | 4, regel 3 | TROLIG kräver ordet *singel* i texten | TROLIG kräver olycksarten *ett fordon* (§11.2): förloppet, inte ett ord |
| D2 | 4, regel 3; 9.2 | en kollision kan aldrig bli TROLIG | arten *flera fordon* med samma yta och fukt blir TROLIG med skälet *kollision*; den räknas i statistiken men får ingen åtgärdsrad och inget område |
| C | 9.1 | lagren A1, K och A2 | också småvägsröstens lager (§11.4) |
| A | 5 | varje miss läses av en människa | en miss som passar ett känt mönster får en förifylld åtgärd (§11.3) |
| B | 5, 9.5 | dagens ärende står öppet tills varje rad har en åtgärd | dagens ärende stängs av funktionen; missarna utan förifylld åtgärd läses i veckans ärende |
| E | 9.5 | – | veckans ärende bär nämnaren: per klass hur ofta Halkvakt varnade |

Oförändrat: populationen och dubbletterna (§2), vakterna (§3), regel 1 (viltet), TYDLIG, INTE (varmt) och klassernas ordning (§4),
`halka_efter`, att en olycka klassas en gång, fångsten av A1, K och A2, driftlarmet (§10) och säljregeln (§9.6). D1 gäller alla klasser
som läser ytan, alltså också TYDLIG och INTE (varmt).

### 11.2 Olycksarten

Arten läses ur texten vid fångsten och texten efteråt, utan hänsyn till stora och små bokstäver. Ett ord räknas från sin början, inte
inuti ett annat. Den första raden som stämmer gäller; orden står ordagrant i `olycksart()` i `sql/110`.

| # | Art | Ord (urval) |
| --: | :-- | :-- |
| 1 | vilt | regel 1:s ord, tecken för tecken |
| 2 | oskyddad | fotgängare, cykel, cyklist, moped, motorcykel, mc |
| 3 | ett fordon | *singel…* |
| 4 | flera fordon | flera, två eller tre fordon, kollision, krock, personbilar, lastbilar, bilar, mötande, frontal, upphinnande, bakifrån, *mellan en personbil och …*, *personbil och lastbil*, *påkörd av en lastbil* |
| 5 | ett fordon | dike och vägdike, kört av, voltat, vält, på taket, tvärs, refug, räcke, stolpe, träd, bergvägg, omkull, i skogen, ställt sig |
| 6 | ett fordon, svag | bara ett fordon nämns (personbil, lastbil, buss, skåpbil, traktor, fordon, bil) |
| 7 | okänd | inget av ovanstående |

- *Svag* klassar inte: texten säger inget om förloppet, och olyckan blir OKLAR som förut.
- Trafikverkets texter har stavfel. Mönstret för personbil tål *pesonbil*.
- Ett ortnamn efter *mellan* är ingen kollision. *Buss i diket mellan Rättvik och Leksand* är ett fordon.

### 11.3 De förifyllda åtgärderna (A)

| Mönster | Villkor | Åtgärd |
| :-- | :-- | :-- |
| M1 småväg | tyst och otäckt, och en punkt i småvägsröstens punktfil inom 0,5 km (§11.4); sedan 13/12 inte när M4 gäller (§18) | kort #647 |
| M2 rimfrost | tyst och täckt, TROLIG på rimfrost utan fukt | kort #727, rimfrostuppföljningen (ändrat 24/12, DECISIONS #1183; förut kort #710, rimfrostdiagnosen, från 8/12, §16, och kort #46, stängt 29/11) |
| M3 fläckvis Våt | tyst och täckt, K:s sträcka hade *fläckvis Våt* i A1:s text, och K räknade sträckan torr | kort #645 |
| M4 småvägsröstens drift | området är *Småvägsröstens drift* (§9.3 rad 1; tillagt 13/12, §18) | *driftlarmet*: orsaken läses i driftlarmets ärende |

En förifylld rad räknas som åtgärdad och kan skrivas om. Det som inte passar ett mönster läses av en människa i veckans ärende.

### 11.4 Småvägsröstens lager (C)

- Fångas en gång per olycka, inom sex timmar från fångsten, eftersom kedjans timmar gallras efter sex timmar.
- **Punkten:** närmaste punkt i småvägsröstens punktfil inom 0,5 km.
- **Timmen:** småvägsröstens regel räknad vid starten. Det är den senaste timmen som var skriven före starten, högst två timmar gammal och
  med minst 95 % av punkterna, som `smavag_timme()`.
- **Utfallet:**
  - *varnar*: regeln säger fryser, och den strängare N3 eller radarn i punktens bit de 60 minuterna före starten visar nederbörd;
  - *torr*;
  - *fryser inte*;
  - *ingen timme*;
  - *gallrad*;
  - *ingen småvägspunkt*.
- Lagret talar bara när brytaren för punktens grupp är på. Då varnade appen, och olyckan blir VARNADE. Med brytarna av är lagret skuggans
  facit, och utfallet rörs inte.
- Ärendet säger bara vad rösten hade gjort, i ord. Inga tal ur kuvösen sparas eller skrivs (#768).

### 11.5 Regel L

Tillägget kommer efter den första klassningen (6/11), så §7:s regel L gäller.
- **D1 är en lättnad:** veckans TROLIG går från 29 till 18.
- **D3 och D2 är skärpningar:** TROLIG går upp.
- **Tillsammans** blir raderna att åtgärda färre, så tillägget prövas som en lättnad med båda signaturerna.

- **L1:** de olyckor som redan är klassade rörs inte; en olycka klassas en gång (§2).
- **L2:** ändringen gäller bara olyckor som inte är kontrollerade när `sql/110` migreras.
- **L3, de sedda talen** (veckan 6–12/11, 362 olyckor utan dubbletter, förslagets mätning; vakterna är inte tillämpade på fönstret före
  starten, så en omklassning kan skilja sig något):

  | Veckan 6–12/11 | Förut | D1 + D3 | D1 + D2 + D3 |
  | :-- | --: | --: | --: |
  | TROLIG | 29 | 24 | 33 (varav 9 kollisioner) |
  | — varnade | 12 | 15 | 21 |
  | — tysta | 17 | 9 | 12 (varav 3 kollisioner utan rad) |
  | Rader att åtgärda, med TYDLIG | 18 | 10 | 10 |
  | Andelen varnade bland TYDLIG och TROLIG | 40 % (12 av 30) | 60 % (15 av 25) | 62 % (21 av 34) |

  Ordlistan i `olycksart()` gav 13/11, körd med SELECT på samma vecka, samma tal i fönstret före starten som provet. I hela veckan
  flyttade fyra olyckor mellan arterna.

- **L4, skälen:**
  - D1: värden efter starten kan inte ha orsakat olyckan. Elva av veckans 29 TROLIG faller bort med fönstret fram till starten, bland
    dem väg 631 11/11 (regnet 1,5 timmar efter) och väg 1885 12/11 (ytan 0,0 °C två timmar efter). Skälet syntes alltså i utfallet, och
    därför krävs båda signaturerna.
  - D3: ordet *singel* är ett ord, inte förloppet. Bengts fråga kom före talen.
  - D2: kollisioner på frusen väg räknades aldrig.

### 11.6 Signaturer

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 2026-11-13 | i chatten: *"bygg allt och axel signerar del 6"*, på förslaget där D-delarna krävde båda signaturerna |
| Axel | 2026-11-13 | via Bengt i chatten: *"Ja, Axel signerar"*, på frågan om Axel också signerar §11. Bengts första ord, *"axel signerar del 6"*, gällde §10, som Axel signerade 11/11 (DECISIONS #853) |

## 12. Tillägg 13/11 2026: K-lagret följer den kandidat som talade (DECISIONS #856)

**Status:** ✅ **FASTSTÄLLT 2026-11-13 av Bengt och Axel.** Bengts fråga 13/11: *"borde man ha en koppling av olycksfacit mot den frysta
kandidaten också"*. Byggt i `sql/112_olycksfacit_k_talande.sql`.

### 12.1 Vad som ändras

§9.1 säger att K är vad appen sa vid starten. Fram till nu läste fångsten bara den nya kandidatens domlogg. Appen talar med den nya när
beslutet säger *ny* och den nyas timme är färsk, och annars med den frysta (bytet, `sql/070`, `talande_timme()`, FORREGISTRERING-2026-27
§12 f). K-lagret räknas nu på samma sätt vid starten:

1. **Beslutet** är den senaste raden i `kandidat_talar` som var skriven vid starten, annars *fryst*.
2. **Den nya:** säger beslutet *ny* och har den nya en timme enligt §9.1:s timregel, gäller den nyas besked, med talaren *ny*.
3. **Den frysta:** annars gäller den frystas besked, räknat med samma timregel ur den frystas domlogg, med talaren *fryst*.
4. **Ingen:** har ingen av dem en timme gäller *ingen timme*, med talaren *ingen*.

(Ändrat 13/11, §12. Förut: *K: den timme kandidaten talade med vid starten. Det är domloggens senaste körning före starten* — den nya
kandidatens domlogg, också när appen talade med den frysta.)

### 12.2 Det sedda talet

Läst 13/11: sedan 6/11 hade 10 av omkring 490 olyckor K *ingen timme*. Vid 2 av dem, båda 12/11, hade den frysta en färsk timme, så appen
talade med den. Ingen av de två var halkkopplad. Ändringen kan göra fler olyckor VARNADE, men ingen färre, och den ändrar ingen klass.
Redan fångade olyckor rörs inte.

### 12.3 Avgränsning

Storstädernas punkter (§9.1, DECISIONS #815) läses som förut ur den nya kandidatens stadslogg. Den frysta saknar en sådan logg. När den
frysta talar räknas därför stadspunkterna inte, och fångsten bokför dem som förut.

### 12.4 Signaturer

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 2026-11-13 | i chatten: *"vi signerar gör 1,2,3"*, där punkt 1 var tillägget till §9.1 för Bengts och Axels signatur |
| Axel | 2026-11-13 | via Bengt i chatten, samma rad |

---

*Källor:*
- `sql/084_olycksfacit.sql` (steg 1), `sql/085_olycksfacit_klassning.sql` (steg 2 och 3), `sql/108_olycksfacit_driftlarm.sql` (§10) och
  `sql/110_olycksfacit_upplagg.sql` (§11) och `sql/112_olycksfacit_k_talande.sql` (§12);
- `supabase/functions/olycksfacit/`;
- förslaget `Desktop/Olyckorna_2026-11-06/OLYCKSFACIT_RUTINEN_FORSLAG_2026-11-06.md` (Bengt 6/11: *"Bygg olycksfacit"*, *"Ja, bygg steg 2 och 3"*);
- förslaget `docs/FORSLAG-OLYCKSFACIT-DRIFTLARM-2026-11-08.md` (§10);
- DECISIONS #247, #245, #564, #649, #784, #796, #797, #841 och #842;
- `publish/snapshot-core.ts`: vakterna och fukten.

## 13. Tillägg 21/11 2026: TROLIG, väglaget (DECISIONS #942)

Förslaget `docs/FORSLAG-OLYCKSFACIT-OKLARA-2026-11-21.md`, signerat 21/11 av Bengt för båda (*"Vi signerar 1770 också"*).

### 13.1 Vad som ändras

- **Regel 3b i §4.** En olycka som annars blir OKLAR blir *TROLIG, väglaget* när `halka_efter` är sant och ytan är högst +1 °C eller
  okänd. I tabellen står den som `klass` TROLIG med ett skäl som börjar med *väglaget efteråt*, så att den är halkkopplad överallt där
  TROLIG räknas: i nämnaren, i missarna och i bedömningen (§9.2). En tyst olycka i klassen är en miss och får en åtgärdsrad. En
  kollision får ingen, som för all TROLIG (D2, §11).
- **Rätt varning i klassen redovisas för sig**, med lagret som varnade. Den får inte anföras utåt (§9.6): facit och A1 läser samma
  källa, Trafikverkets väglag.
- **Radarn klassar inte**, och **ytan +1 till +3 °C och torrt** prövas först när en hel vinter är läst (förslaget §4 B och C).

### 13.2 Säsongen

Olyckorna sedan 6/11 räknas om på de mått som sparades vid kontrollen, som `sql/137`: bara OKLAR rörs, och bara till den nya klassen.

### 13.3 Signaturer

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 21/11 2026 | *"Vi signerar 1770 också"* |
| Axel | 21/11 2026 | Signerad av Bengt för båda, inte av Axel själv |

## 14. Tillägg 21/11 2026: missarna mot facit som inte bygger på stationen (DECISIONS #946)

**Status:** FÖRREGISTRERAT 21/11 på Bengts ord (*"förregistrera rättelse och 676 veckosammanställning ska räkna..."*), före det första
veckoärendet som bär raden (2026-V47, som skrivs måndagen 23/11) och före varje beslut om A2:s fuktregel (kort #676).

### 14.1 Varför

TROLIG (regel 3) läser ytan, fukten och rimfrosten vid den närmaste vaktade stationen inom 15 km (§3, §4). A2 och kandidaten läser
stationerna också. En miss som bara TROLIG på stationen bär kan därför fångas av en regeländring som läser samma station, utan att
något mer om vägen är känt: samma station både varnar och avgör facit. Underlaget för fuktregeln 21/11
(`docs/FORSLAG-FUKTREGELN-2026-11-21.md` §5 och §5c) visade det: förslag 2 fångade 52 av 56 missar, men bara sju av de 56 var missar också
med halkordet eller väglaget efteråt, och förslaget fångade sex av dem.

### 14.2 Vad som räknas

- **Facit som inte bygger på stationen** är halkordet i texten (TYDLIG, regel 2) eller Trafikverkets väglag efteråt: `halka_efter` är
  sant (§3), vilket också gäller TROLIG, väglaget (regel 3b, §13).
- **Facit bara på stationen** är varje annan miss: TROLIG på ett fordon eller kollision utan väglaget efteråt.
- Missarna är bedömningen MISS i §9.2, utan dubbletter. Veckans ärende (§9.5 punkt 9) visar båda raderna för veckan och för
  säsongen sedan 6/11.

### 14.3 Vad det används till

- **En ändring av ett lager som läser stationen** (A2, kandidaten K, småvägsrösten) prövas på missarna med facit som inte bygger på
  stationen. Missarna bara på stationen redovisas bredvid men bär inte ett beslut.
- **Ingen klass ändras.** Raden är redovisning, som punkt 8: TYDLIG, TROLIG och OKLAR klassas som förut, och åtgärdsraderna i dagens
  och veckans ärende är desamma.
- *Väglaget efteråt* är inte oberoende av A1, som läser samma väglag (§13). För en ändring av A1 är bara halkordet oberoende.

### 14.4 Det sedda talet

Säsongen 6–21/11, läst i underlaget före förregistreringen (`fuktskuggan-larmtid`, körning 44905288117): 56 missar, varav 7 med facit
som inte bygger på stationen (1 TYDLIG och 6 TROLIG med väglaget efteråt). Talet räknades före regel 3b (§13), så veckoärendets säsong
kan visa fler: OKLAR med väglaget efteråt är nu TROLIG, väglaget.

### 14.5 Signaturer

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 21/11 2026 | *"förregistrera rättelse och 676 veckosammanställning ska räkna..."* |
| Axel | — | inte signerat |

## 15. Tillägg 23/11 2026: vägbitarna med flest olyckor (DECISIONS #957)

**Status:** INFÖRT 23/11 på Bengts ord (*"jamen sätt igång"*), på förslaget om en topplista per vägbit i veckans ärende. Det är
redovisning, som §9.5 punkt 8 och 9.

### 15.1 Varför

Bengt 23/11: statistik över vilka vägar som drabbas mest av olyckor, löpande, så att samband kan tas fram senare. Veckans ärende bär
redan väg och läge per olycka. Listan samlar dem per vägbit, så att en vägbit som återkommer syns utan att någon räknar för hand.

### 15.2 Vad som räknas

- **En vägbit** är en väg inom en fast ruta om ungefär 10 × 10 km. Banden är 0,09 grader latitud, och varje band delas i längdgrad så
  att rutan blir 10 km bred i bandets mitt. Vägen läses med vägbeteckningarna (DECISIONS #882), så *Väg 40* och *40* är samma väg, och
  en olycka utan väg hamnar på *okänd väg*. Vägbiten heter efter vägen och rutans mitt. Rutan är fast, så samma vägbit har samma namn
  varje vecka och kan jämföras med en annan vinter.
- **Två listor:** halkolyckorna (TYDLIG och TROLIG) och alla olyckor, utan dubbletter. Varje lista visar de 10 vägbitarna med flest
  olyckor under säsongen sedan 6/11, och bara vägbitar med minst två. Kolumnerna är säsongen, veckan och hur många av säsongens olyckor
  där Halkvakt varnade (§9.1).
- **Bara summor.** Listan bär inga enskilda olyckor och ingen text ur Trafikverkets meddelanden (§5).

### 15.3 Vad det inte är

- **Ingen risk.** Antalet följer trafiken och väglängden i rutan, och en vägbit med mycket trafik har fler olyckor utan att vara farligare.
  Risk per fordon och per halktimme kräver trafikflödet och halktimmarna och är ett senare steg.
- **Inte i varningarna.** Listan ändrar ingen klass, bedömning, regel eller varning. Ett samband som ska användas i en varning prövas
  först med en förregistrering.
- Rutan delar ibland en verklig fläck i två. Det godtas, eftersom en fast ruta behövs för att jämföra veckor och vintrar.

### 15.4 Signaturer

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 23/11 2026 | *"jamen sätt igång"*, på förslaget om topplistan per vägbit i veckans ärende |
| Axel | — | inte signerat |

## 16. Tillägg 8/12 2026: åtgärderna och säsongen (DECISIONS #1072)

**Status:** INFÖRT 8/12 på Bengts ord (*"ja för 710 och ja till en regel och ja till punkterna 2 och 3 ovan"*), efter hans fråga om olycksfacit samlar de missade olyckorna per typ och åtgärd så att
erfarenheten går att räkna. Det gäller från det första veckoärende som funktionen skriver efter driftsättningen (PR #2146). Det är
åtgärdsrader och redovisning, som §9.5 punkt 8–10.

### 16.1 Varför

- Kort #46 stängdes 29/11 när R-B föll (DECISIONS #993), men M2 förifyllde det på varje rimfrostmiss nio dygn till. En förifylld rad
  räknas som åtgärdad och läses inte av någon (§11.3), så missarna samlades på ett stängt kort.
- Veckans ärende räknade missarna per område men inte per åtgärd, så det gick inte att se hur många missar ett kort hade samlat.
- Ett område var återkommande först vid två missar samma vecka. Ett område som kom en gång i veckan fick aldrig en rad att åtgärda.

### 16.2 Vad som ändras

| Del | § | Förut | Nu |
| :-- | :-- | :-- | :-- |
| M2 | 11.3 | kort #46 | kort #710, rimfrostdiagnosen. När den är läst 22/12 får M2 ett nytt kort efter utfallet, i samma varv som kort #710 stängs |
| Per åtgärd | 9.5 | – | punkt 11: missarna per åtgärd, för veckan och säsongen (16.3) |
| Återkommande | 9.5, 9.8 val 6 | två missar samma vecka | minst en miss i veckan och minst två under säsongen, veckan medräknad |
| Kortvakten | – | – | kortkartans kontroll fäller en förifylld åtgärd som pekar på ett kort som inte är öppet på tavlan |

### 16.3 Hur åtgärden räknas

- En förifylld miss räknas på sitt mönsters kort, som funktionen räknar ut när ärendet skrivs.
- Veckans övriga missar står som *läses i det här ärendet*.
- De tidigare övriga läses ur raderna i dygnens ärenden före veckoläsningen (§11, B) och i de tidigare veckornas ärenden: korten före
  första tankstrecket, annars *ingen åtgärd*, *fråga i §4.2* eller *annat*. En rad utan kryss är *ingen åtgärd än*.
- En rad som nämner två kort räknas vid båda, så kolumnerna summerar inte till missarna. Områdesraderna räknas inte.

### 16.4 Vad det inte är

- Ingen klass, bedömning, regel eller varning ändras. Rimfrostdiagnosen läser klassningen, inte åtgärden (DECISIONS #1063).
- Fler rader att åtgärda är ingen lättnad enligt regel L (§7).

### 16.5 Signaturer

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 8/12 2026 | *"ja för 710 och ja till en regel och ja till punkterna 2 och 3 ovan"* |
| Axel | — | inte signerat |

## 17. Tillägg 8/12 2026: stationsfukten i småvägsröstens lager (DECISIONS #1079)

**Status:** BYGGT 8/12 på Bengts ord, för sig och Axel (*"bygg på men vi slår inte på förrän bakåttestet kommit"*), inte i drift. Det
gäller först när `sql/164` är migrerad och brytaren `smavag_stationsbrytare` är på. Tills dess räknar lagret som i §11.4.

### 17.1 Varför

- Småvägsröstens regel får stationernas nederbörd som en tredje fukt, bakom en egen brytare (DECISIONS #1079). Lagret ska säga vad
  rösten hade sagt vid starten, så det räknar samma villkor.

### 17.2 Vad som ändras

| Del | § | Förut | Nu |
| :-- | :-- | :-- | :-- |
| *varnar* | 11.4 | regeln säger fryser, och N3 eller radarn visar nederbörd | med brytaren på också när en Trafikverket-station inom 15 km från punkten har haft regn eller snö över 0 de sex timmarna före starten |
| Grundnivån | – (DECISIONS #1004) | punkterna inom 15 km där rösten talade, med N3 eller radarn | samma tillägg, med samma brytare |

### 17.3 Vad det inte är

- Brytaren läses när raden skrivs. En rad som redan är skriven räknas inte om när brytaren slås på eller av.
- Punkten, timmen och de övriga utfallen står som i §11.4, och lagret talar fortfarande bara när brytaren för punktens grupp är på.
- Ingen klass ändras, så regel L (§7) rörs inte: lagret följer vad rösten säger, som i §11.4.

### 17.4 Signaturer

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 8/12 2026 | *"bygg på men vi slår inte på förrän bakåttestet kommit"* |
| Axel | 8/12 2026 | genom Bengt: *"Axel och jag säger ja"* |

## 18. Tillägg 13/12 2026: missarna där småvägsrösten finns (DECISIONS #1118)

**Status:** ✅ **FASTSTÄLLT 2026-12-13 av Bengt och Axel.** Det gäller när `sql/185` är migrerad och funktionerna `olycksfacit` och `admin` är
driftsatta. Det är områden, åtgärdsrader och driftlarm, som §16: ingen klass, bedömning eller varning ändras.

### 18.1 Varför

- §9.3 skrevs 6/11, före småvägsrösten. Rösten slogs på 25/11 kl. 21.24, men regeln frågade inte efter den. En miss på en småväg hamnade
  därför under *Täckningen* också där vägen hade en röst.
- 12/12 saknades MET:s temperatur, och rösten stod still i flera timmar. Dygnets tre missar vid småvägspunkter fick området *Täckningen* och
  kort #647, som om vägen var orsaken. Driftlarmet skrev ingenting, eftersom det inte bevakade rösten.

### 18.2 Vad som ändras

| Del | § | Förut | Nu |
| :-- | :-- | :-- | :-- |
| Områdena | 9.3 | *Täckningen* för varje otäckt miss | *Småvägsröstens drift* när rösten saknade en timme, *Småvägsröstens regel* när den hade en timme och teg |
| M4 | 11.3 | – | området *Småvägsröstens drift* får åtgärden *driftlarmet* i stället för kort #647 |
| Driftlarmet | 10 | kandidaten, A2 och appens lägesfil | också *Småvägsrösten ingen timme*: lagret sa *ingen timme* med brytaren på, och olyckan kan gälla halka. Den får göra ärenden, som kandidatens |
| Väntan | 10 | en olycka prövas i driftlarmets första varv | den väntar på småvägsröstens rad, högst en timme från fångsten, och prövas sedan utan den |

- **Brytaren** är den för punktens grupp, som lagret skrev den. Med brytaren av kunde rösten inte ha talat, så missen står kvar under
  *Täckningen*. Det gäller alla missar före påslaget 25/11.
- **Där kandidaten hade en vägpunkt** avgör kandidatens orsak området, som förut.
- ***Gallrad*** står kvar under *Täckningen*, eftersom det inte går att säga vad rösten sa.

### 18.3 Det sedda talet

Räknat i dygnens publika ärenden 26/11–12/12, utan kollisioner: 12 missar under *Täckningen*. Tre hade *ingen timme*, alla 12/12. Nio
hade en timme och teg, *torrt*. Ingen saknade småvägspunkt.

### 18.4 Vad det inte är

- **Ingen lättnad enligt regel L (§7).** Ingen olycka byter klass, och varje miss räknas fortfarande. Bara fördelningen på områden ändras.
- Rösten blir inte tåligare. Samma avbrott hos MET tystar den igen, men då syns det.
- Områdena räknas när ärendet skrivs eller sidan läses, så säsongens tal flyttas vid driftsättningen. Ärenden som redan är skrivna ändras inte.
- En miss kan få åtgärden *driftlarmet* utan en rad i driftlarmet, till exempel när stationens yta var över +1 °C vid starten och sjönk efteråt.

### 18.5 Signaturer

| Vem | Datum | Hur |
| :-- | :-- | :-- |
| Bengt | 13/12 2026 | *"Jag o Axel säger ja"*, på utkastets tre frågor |
| Axel | 13/12 2026 | genom Bengt, samma ord |
