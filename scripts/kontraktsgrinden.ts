// Kontraktsgrinden (Bengts order 12/9): bär de upprepade kontrakten samma värde överallt?
//
// PROBLEMET. Ett tröskelvärde som står på ETT ställe kan ändras. Ett som står på SJUTTON
// kan ändras på sexton. #75:s givarvakt — "yttemperaturen får inte ligga mer än 12 grader
// under lufttemperaturen" — är kopierad ordagrant till tolv filer, utan någon vakt alls.
// Ändras 12 till 10 i en av dem mäter grindarna olika populationer TYST: samma arkiv,
// olika svar, ingen som märker det. Samma sak gäller fuktdefinitionen, som dessutom lever
// i två språk — en TypeScript-mängd och en SQL-lista som måste bära samma ord.
//
// Det är ingen hypotes. CLAUDE.md:s TradingOS-avsnitt beskriver exakt den här fällan två
// gånger: en tröskeländring följdes inte av en fullständig grep, och FEM ytterligare
// ställen hittades först veckor senare. Skillnaden här är att varje kopia sitter i en
// mätning som lämnar en DOM. En drivande kopia förfalskar domen, inte bara en siffra.
//
// VAD GRINDEN GÖR. Den läser, den skriver ingenting. För varje deklarerat kontrakt letar
// den upp varje förekomst av en FORM (t.ex. "surface_temp_c >= air_temp_c - <tal>"),
// plockar ut VÄRDET ur fångstgruppen, och fäller om förekomsterna inte bär samma värde.
// Den fäller också om antalet kopior sjunkit under det uppmätta golvet — en kopia som
// TYST försvinner är lika farlig som en som tyst ändras.
//
// VAD DEN INTE GÖR, och det ska läsas innan någon litar på den:
//  · Den kan ingenting om semantik. Att tolv filer skriver samma tal betyder inte att de
//    menar samma sak — bara att talet är ett.
//  · Den ser bara det som deklarerats här. Ett nytt kontrakt vaktas först när någon för in
//    det. Grinden är ett skyddsnät MELLAN ändringstillfällena, inte en ersättning för en
//    fullständig grep när en tröskel faktiskt ändras.
//  · Den matchar per RAD. Bryts en form över flera rader slutar den matcha — då sjunker
//    antalet under golvet och grinden fäller, högljutt istället för tyst. Det är avsiktligt.
//
// TVÅ AVSIKTLIGA OLIKHETER som grinden inte ska "laga", och som står här för att de annars
// glöms bort:
//  1. NOLLPOLITIKEN kring #75 skiljer sig mellan motorn och grindarna. publish/snapshot-core.ts
//     och publicera skriver "(air_temp_c IS NULL OR surface_temp_c >= air_temp_c - 12)" —
//     rader utan lufttemperatur SLÄPPS IGENOM. Grindarna kräver "air_temp_c IS NOT NULL AND
//     ...". Motorn publicerar alltså en något större population än grindarna mäter. Talet 12
//     är kontraktet; nollpolitiken är ett medvetet val på varje sida och vaktas inte här.
//  2. MIN_SHARED vaktas INTE. scripts/cell-matning.ts kör 10 där grind A kör 20, och det är
//     rätt — cellmätningen räknar delade buckets per par i ett annat syfte än leave-one-out.
//     anomalin.ts och grind-k-a.ts vaktar redan sina egna mot grind A:s källa direkt.
//     Ett kontrakt med en legitim avvikare är inget kontrakt, och att låtsas annat vore att
//     bygga en vakt som ropar varg.
//
// Kör: node --experimental-strip-types scripts/kontraktsgrinden.ts
// Självtest mot känd sanning: scripts/kontraktsgrinden.ts --sjalvtest

export type Kontrakt = {
  namn: string;
  varfor: string;      // varför drift just här är farligt — en rad, för CI-loggens läsare
  former: RegExp[];    // varje form har EXAKT en fångstgrupp: värdet som inte får driva
  golv: number;        // uppmätt antal i dag; färre = en kopia har försvunnit
  lista?: boolean;     // värdet är en ordlista (normaliseras sorterad och gemen)
  filer?: RegExp;      // begränsa till filer vars sökväg matchar — se nedan

  // VARFÖR `filer` FINNS (tillagd 14/9, kort #156). Samma ordlista kan stå på flera ställen och
  // ändå svara på OLIKA frågor. Halkorden är exemplet: motorn frågar "vad får oss att tala",
  // snapshoten "vad får nå motorn", vakthunden "har vintern börjat synas", kodgrinden "kod 1
  // tillsammans med farlighetsord". Tre av de fyra listorna SKA skilja sig, och ett kontrakt som
  // buntar ihop dem hade tvingat fram en falsk enighet — eller, värre, sett grönt ut ända tills
  // någon rättade den ena och då fällt på fel grund.
  //
  // Utan avgränsningen går de inte att skilja, eftersom raderna ser likadana ut. MED den blir
  // varje fråga ett eget namngivet kontrakt, och skillnaden står som ett BESLUT i stället för
  // som slarv — precis vad grindens egen feltext föreskriver.
};

export type Fynd = { fil: string; rad: number; varde: string; utdrag: string };
export type Utfall = { k: Kontrakt; fynd: Fynd[]; varden: Map<string, Fynd[]>; brott: string[] };

// En ordlista jämförs som MÄNGD, inte som text: ["no","dry"] och ('dry','no') är samma
// kontrakt. Det är hela poängen med att vakta över språkgränsen.
export function normalisera(v: string, lista?: boolean): string {
  if (!lista) return v.trim();
  return (v.match(/['"]([^'"]*)['"]/g) ?? []).map((o) => o.slice(1, -1).toLowerCase()).sort().join("|");
}

export function granska(kontrakt: Kontrakt[], filer: { fil: string; text: string }[]): Utfall[] {
  return kontrakt.map((k) => {
    const fynd: Fynd[] = [];
    for (const f of filer) {
      if (k.filer && !k.filer.test(f.fil)) continue;
      const rader = f.text.split("\n");
      for (let i = 0; i < rader.length; i++) {
        for (const form of k.former) {
          const re = new RegExp(form.source, form.flags.includes("g") ? form.flags : form.flags + "g");
          let m: RegExpExecArray | null;
          while ((m = re.exec(rader[i])) !== null) {
            fynd.push({ fil: f.fil, rad: i + 1, varde: normalisera(m[1], k.lista), utdrag: m[0].slice(0, 90) });
            if (m[0] === "") re.lastIndex++;
          }
        }
      }
    }
    const varden = new Map<string, Fynd[]>();
    for (const x of fynd) varden.set(x.varde, [...(varden.get(x.varde) ?? []), x]);
    const brott: string[] = [];
    if (varden.size > 1) brott.push(`${varden.size} OLIKA VÄRDEN — kopiorna har drivit isär`);
    if (fynd.length < k.golv) brott.push(`${fynd.length} förekomster men golvet är ${k.golv} — en kopia har försvunnit eller skrivits om`);
    return { k, fynd, varden, brott };
  });
}

export function rapport(utfall: Utfall[]): boolean {
  let allaHaller = true;
  for (const x of utfall) {
    const ok = x.brott.length === 0;
    if (!ok) allaHaller = false;
    const filer = new Set(x.fynd.map((f) => f.fil));
    console.log(`\n${ok ? "✓" : "✗"} ${x.k.namn}`);
    console.log(`   ${x.k.varfor}`);
    console.log(`   ${x.fynd.length} förekomster i ${filer.size} filer (golv ${x.k.golv})`);
    if (ok) {
      // Håller kontraktet räcker inventeringen: VILKA filer bär det, inte varje rad.
      const per = new Map<string, number>();
      for (const f of x.fynd) per.set(f.fil, (per.get(f.fil) ?? 0) + 1);
      for (const [fil, n] of [...per].sort()) console.log(`     ${fil}${n > 1 ? ` (${n})` : ""}`);
      console.log(`   värde: ${[...x.varden.keys()][0] ?? "(ingen förekomst)"}`);
    } else {
      // Brister det ska varje rad stå där, grupperad per värde — avvikaren ska synas direkt.
      for (const [v, f] of [...x.varden].sort((a, b) => b[1].length - a[1].length)) {
        console.log(`   värde "${v}" — ${f.length} st:`);
        for (const y of f) console.log(`     ${y.fil}:${y.rad}  ${y.utdrag}`);
      }
      for (const b of x.brott) console.log(`   ⚠ ${b}`);
    }
  }
  return allaHaller;
}

// ── DE VAKTADE KONTRAKTEN ──────────────────────────────────────────────────────────────
// Resans rapport: källan, dess två buntar och telefonernas två tvillingar (favoriterna steg 3a).
const RAPPORTEN = /publish\/rapport-core\.ts$|functions\/favorit(?:er|prov)\/index\.ts$|HalkvaktEngine\/Rapport\.swift$|engine\/Rapport\.kt$/;
// Halkorden före modden (DECISIONS #915): facit som döms eller räknas på orden de skrevs med — efterhalkans uppspelning (sql/028 och dess
// mätfil), olycksfacit (084, 085, 095, 096, 108, 110) och säsongsfacit (099, veckorapportens falsklarm och lägesfilens A1 i 141, som räknar på samma F1) — och
// sql/117, vars funktion sql/129 ersätter. Varje annan kopia, också en ny, ska bära motorns ord.
const HALKORD_FORE_915 = /^(?:sql\/(?:028|084|085|095|096|099|108|110|117|139|141)_|scripts\/matningar\/uppspelning-varianter\.sql$|scripts\/veckorapporten\.ts$|scripts\/kvalitetstavlan\.ts$)/;

export const KONTRAKT: Kontrakt[] = [
  // ── HEALTHCHECKENS TRÖSKLAR (kort #87). PERMANENTA — läs den här raden innan du rör dem.
  // De skrevs 14/9 som tidsbegränsade, för planen var att healthcheck.yml skulle raderas när
  // kontrollerna flyttat in i vakthunden. BENGTS BESLUT SAMMA DAG: filen blir kvar. Skälet är
  // inte kostnaden (12 min/dygn) utan att den är den enda kontroll som KÖRS UTANFÖR det den
  // vaktar — vakthunden lever inuti Supabase, och tystnad efter grönt ser identiskt ut som
  // "allt väl". Samma dygn hittades en kedja som varit tyst trasig i sexton dygn (#177).
  // Dupliceringen är alltså permanent OCH avsiktlig, och de tolv nedan ska INTE tas bort.
  //
  // FORMEN ÄR MEDVETET ANNORLUNDA: talet är PINNAT i mönstret i stället för fritt fångat.
  // Ändras en kopia försvinner den ur räkningen och GOLVET fäller — vilket är rätt larm, och
  // det enda som fungerar när de två filerna skriver samma tröskel med olika variabelnamn.
  {
    namn: "Grannarkivens ålder — fi/dk/no",
    varfor: "Flyttad från healthcheck.yml till vakthunden (#87). Under parallellveckan kör båda; driver talet larmar den ena på ett läge den andra kallar friskt.",
    former: [/> (120)\b/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Gränsgolvet FI — nåbara stationer",
    varfor: "Golvet är MÄTT (16–20 vid mätningen), inte valt. Sänks en kopia tystnar gränsområdena i den ena implementationen.",
    former: [/\["fi", (\d+)\]/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Gränsgolvet NO — nåbara stationer",
    varfor: "Samma sak för Norge (mätt 42). Två kopior under parallellveckan.",
    former: [/\["no", (\d+)\]/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Gränsradien — hur nära svensk väg en grannstation räknas",
    varfor: "40 km är gränssnapshotens definition. Driver den mäter de två implementationerna olika populationer.",
    former: [/r\.geom::geography, (\d+)\)/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  // DECISIONS #781: de två räknas på vägindexet som publiceringen (#742). Lådan måste rymma 40 km; att den är minst
  // BORDER_DEG prövas i test/integration.test.ts.
  {
    namn: "Gränslådan — vägindexets låda runt grannstationen",
    varfor: "Krymper en kopia under BORDER_DEG tappar den stationer nära 40 km, och de två kontrollerna räknar olika populationer.",
    former: [/ST_Expand\(f\.geom, ([\d.]+)\)/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  // Grannstationernas färskhet (DECISIONS #751): publiceringen tar grannländernas stationer upp till tre timmar gamla, eftersom
  // de hämtas en gång i timmen (#83), och de två kontrollerna av nåbara grannstationer ska räkna samma population. De svenska
  // stationernas 60 minuter (WX_SANE) gäller inte här.
  {
    namn: "Grannstationernas färskhet — publiceringen och kontrollerna",
    varfor: "Sänks en kopia till de svenska 60 minuterna kallar kontrollen gränsen frisk medan publiceringen tystar den, eller tvärtom.",
    former: [/f\.sample_time > now\(\) - interval '([^']+)'/, /WX_SANE_GRANS = wxSane\("([^"]+)"\)/],
    filer: /healthcheck\.ts|functions\/vakthund\/index\.ts|publish\/snapshot-core\.ts|functions\/publicera\/index\.ts/,
    golv: 4,
  },
  // De svenska stationernas färskhet (DECISIONS #751, #752): kamerafacits V3 tar kalla stationer som är tysta i appen, och en
  // station äldre än publiceringens gräns är tyst därför att värdet saknas, inte därför att motorn valt tystnad.
  {
    namn: "Svenska stationers färskhet — publiceringen och kamerafacits tystnadsstickprov",
    varfor: "Driver de isär tar V3 stationer som appen aldrig såg, eller missar stationer som appen var tyst om.",
    former: [/WX_SANE = wxSane\("([^"]+)"\)/, /sample_time > now\(\) - interval '(\d[^']*)'`/],
    filer: /publish\/snapshot-core\.ts|functions\/publicera\/index\.ts|functions\/kamerafacit\/index\.ts/,
    golv: 3,
  },
  // Grind A:s trösklar och domspärr (TROSKLAR-SKUGGAN §3) fick en andra kopia 23/9 när vägpunkts-
  // grinden lades i hojd-prov.ts (DECISIONS #323). Två grindar som dömer mot OLIKA tal vore två
  // sanningar om samma dokument.
  {
    namn: "Grind A — A1 MAE-taket",
    varfor: "Vägpunktsgrinden (hojd-prov.ts) ska döma mot exakt grind A:s tal; driver kopian öppnar den på en lägre ribba.",
    former: [/A1_MAX_MAE = ([\d.]+)/],
    filer: /grind-a\.ts|hojd-prov\.ts|vagpunkt-premisser/,
    golv: 3,
  },
  {
    namn: "Grind A — A2 grova fel",
    varfor: "Samma sak för andelen grova fel.",
    former: [/A2_MAX_GROSS = ([\d.]+)/],
    filer: /grind-a\.ts|hojd-prov\.ts|vagpunkt-premisser/,
    golv: 3,
  },
  {
    namn: "Grind A — A3 frysklassfel",
    varfor: "Samma sak för frysklassningsfelet.",
    former: [/A3_MAX_FREEZE = ([\d.]+)/],
    filer: /grind-a\.ts|hojd-prov\.ts|vagpunkt-premisser/,
    golv: 3,
  },
  {
    namn: "Grind A — domspärrens punkter",
    varfor: "Minsta underlag (≥ 500 punkter) — en lägre spärr i ena grinden fäller eller friar på urvalsartefakter.",
    former: [/MIN_POINTS_FOR_VERDICT = (\d+)/],
    filer: /grind-a\.ts|hojd-prov\.ts|vagpunkt-premisser/,
    golv: 3,
  },
  {
    namn: "Grind A — domspärrens stationer",
    varfor: "Minsta spridning (≥ 20 stationer), samma skäl.",
    former: [/MIN_STATIONS_FOR_VERDICT = (\d+)/],
    filer: /grind-a\.ts|hojd-prov\.ts|vagpunkt-premisser/,
    golv: 3,
  },
  {
    namn: "Fältgolvet vind — stationer med vindfält",
    varfor: "Larmar bara om fältet NÅGONSIN skördats. Driver golvet dör fältet tyst i den ena.",
    former: [/vind_nu\) < (\d+)/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Fältgolvet sikt — stationer med siktfält",
    varfor: "Samma konstruktion som vindens.",
    former: [/sikt_nu\) < (\d+)/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Arkivvaktens fönster — hur länge ett tillstånd får vara oarkiverat",
    varfor: "Tre timmar = tre passerade ingestkörningar, alltså förlorat och inte försenat. Formen är bunden till modified_time-kontexten: en bredare form fångade elva orelaterade timintervall och lämnade ett hål där en ändring kunde passera under golvet.",
    former: [/modified_time < now\(\) - interval '(3) hours'/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 4,
  },
  {
    namn: "Kameraräknarens golv",
    varfor: "En halv synk ser inte trasig ut, den ser bara mindre ut.",
    former: [/(?:cameras|kameror)\) < (\d+)/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Segmenträknarens golv",
    varfor: "Samma sak för väglagssegmenten.",
    former: [/(?:segments|segment)\) < (\d+)/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Kartans meta.json — högsta ålder",
    varfor: "Kartsajtens fil, ett ANNAT led än appens manifest. Driver gränsen ser den ena en frusen karta som färsk.",
    former: [/> (90)\b/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Kameralagrets golv",
    varfor: "Publiceringen är fail-soft, så ett permanent TRV-fel lämnar annars en gammal fil kvar i tysthet.",
    former: [/(?:n|antal) < (500)\b/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Kameralagrets högsta ålder i dygn",
    varfor: "Generös med flit — vakten är mot 'trasigt för evigt', inte mot en sen körning.",
    former: [/(?:ageD|dygn) > (7)\b/],
    filer: /healthcheck\.ts|functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Snapshotens halkfilter — vilka ord släpper in ett segment till motorn",
    varfor: "publicera/index.ts är BUNTEN av snapshot-core.ts. Skiljer de sig kör driften en annan filtrering än proven.",
    former: [/i ~\* '\(\^\|\[\^a-zåäö\]\)\(([^)]+)\)\|snö\|frost'/],   // sedan 16/9 (kort #97): snö/frost även i sammansättningar
    filer: /snapshot-core\.ts|functions\/publicera\//,
    golv: 2,
  },
  {
    namn: "Vinterorden i vakthunden — har vintern börjat synas i arkivet?",
    varfor: "Vakthunden bär listan TVÅ gånger i samma fil (rad 137 och 148): statusraden och tabellen i larmet. Driver de isär larmar den på ett ordförråd och redovisar ett annat.",
    former: [/i ~\* '\(\^\|\[\^a-zåäö\]\)\(([^)]+)\)\|snö\|frost'/],   // sedan 16/9 (kort #97): snö/frost även i sammansättningar
    filer: /functions\/vakthund\//,
    golv: 2,
  },
  {
    namn: "Farlighetsorden i kodgrinden — kod 1 tillsammans med farlighetsord",
    varfor: "Bärs två gånger i samma fil (rad 198 och 201): urvalet och räkningen. Driver de isär räknar grinden andra rader än den visar.",
    former: [/i ~\* '\(\^\|\[\^a-zåäö\]\)\(([^)]+)\)\|frost'/],   // sedan 16/9 (kort #97): frost även i sammansättningar; snö är YTA
    filer: /kodgrinden\.ts/,
    golv: 2,
  },
  {
    namn: "Halkorden i MOTORN — vilka ConditionInfo-ord som får motorn att tala (ordbörjan)",
    varfor: "Skuggmotorn är genererad ur engine.ts, och tystnadsfelet dömer mot samma lista. Glider de isär mäter måttet något annat än motorn säger.",
    // Fjärde kopian 20/9 (kort #207): uppspelningen läser omklassningarna i SQL. Postgres saknar lookbehind, så
    // SQL-formen är tystnadsfelets — `(^|[^a-zåäö])(...)` — inte motorns `(?<![a-zåäö])(...)`. Orden ska ändå vara
    // desamma tecken för tecken; "fläckvis Våt" får aldrig matcha på delsträngen 'is'.
    former: [/SLIPPERY_INFO\s*=\s*\/\(\?<!\[a-zåäö\]\)\(([^)]+)\)/,
              /HALKORD\s*=\s*"([^"]+)"/,
              /~\* '\(\^\|\[\^a-zåäö\]\)\(([^)]+)\)'/,
              // Kotlin och Swift sedan 20/11 (#915): telefonernas motorer, som strängar. Vektorerna låser beteendet, formen orden.
              /"\(\?<!\[a-zåäö\]\)\(([^)]+)\)"/],
    // Länssidorna (#458) säger "halt" med motorns ord: publish/lanssidor.ts och publicera-bunten som bär den. Vägens hala tid läses
    // i sql/129, som ersätter sql/117:s definition (#915). Facit på orden före modden står i nästa kontrakt.
    filer: new RegExp(`^(?!${HALKORD_FORE_915.source.slice(1)})`),
    golv: 11,
  },
  {
    // DECISIONS #915: modden följde inte med hit. Facit som döms eller räknas på de ord de skrevs med ändras på Bengts ord (och
    // Axels för KB-B), i en ny migration, inte i förbifarten — och de ska fortfarande vara samma ord sinsemellan.
    namn: "Halkorden före modden — facit på orden de skrevs med, och sql/117",
    varfor: "Olycksfacit, säsongsfacit och efterhalkans uppspelning läser motorns ord som de var före #915. Driver en av dem räknar facit på olika ord.",
    former: [/~\* '\(\^\|\[\^a-zåäö\]\)\(([^)]+)\)'/],
    filer: HALKORD_FORE_915,
    golv: 17,   // sql/139 (DECISIONS #942) bär efterkontrollen ur sql/110 ord för ord; veckorapporten.ts och sql/141 (två) säsongsfacits F1 (#954, #955); kvalitetstavlan.ts samma F1 (#973)
  },
  {
    // Kort #97 (16/9): snö och frost räknas även INUTI sammansättningar ("Nysnö", "Rimfrost"). Egen lista,
    // eget kontrakt — tas en stam bort i en kopia tystnar sammansättningarna där utan att något annat syns.
    namn: "Halkstammarna i MOTORN — snö/frost räknas även inuti ord",
    varfor: "Samma tre kopior som ordbörjanslistan. Driver de isär larmar skuggan på Nysnö medan tystnadsfelet mäter som om den teg.",
    former: [/SLIPPERY_STAM\s*=\s*\/\(([^)]+)\)\/i/, /HALKSTAM\s*=\s*"([^"]+)"/, /OR i ~\* '\(([^)]+)\)'/],
    golv: 7,
  },
  // OLYCKSFACITS KLASSNING (TROSKLAR-OLYCKSFACIT §4) och driftlarmet som lånar den (sql/108, DECISIONS #842). Efterkontrollen står i
  // sql/085 och, ord för ord utom urvalet, i sql/108; driftlarmet prövar halka med TYDLIG-regelns ord och yta. Driver en kopia larmar
  // driften på andra olyckor än klassningen kallar halkkopplade, eller klassar 108 olyckorna efter andra ord än det signerade.
  {
    namn: "Olycksfacits halkord — klassningens TYDLIG och driftlarmet",
    varfor: "Klassningen (sql/085, sql/108) och driftlarmets villkor 1 (sql/108) ska läsa samma ord som halka (DECISIONS #797, #842).",
    former: [/~\* '\(\^\|\[\^a-zåäö\]\)\((hal\|[^)]+)\)\(\[\^a-zåäö\]\|\$\)'/],
    filer: /sql\/\d{3}_/,
    golv: 3,
  },
  {
    namn: "Olycksfacits halkyta — klassningens TYDLIG och driftlarmet, °C",
    varfor: "TYDLIG kräver ytan högst +1 °C, och driftlarmet larmar på samma yta (TROSKLAR-OLYCKSFACIT §4, förslaget §3).",
    former: [/AND y <= ([\d.]+) THEN 'TYDLIG'/, /::real <= ([\d.]+), false\);\s+-- HALKYTA/],
    filer: /sql\/\d{3}_/,
    golv: 3,
  },
  {
    namn: "Olycksfacits viltord — klassningens INTE (vilt)",
    varfor: "Regel 1 får skärpas men aldrig mjukas upp (TROSKLAR-OLYCKSFACIT §7); kopiorna i sql/085 och sql/108 ska bära samma ord.",
    former: [/\((vilt\[a-zåäö\]\*\|[^)]+)\)\(\[\^a-zåäö\]\|\$\)'/],
    filer: /sql\/\d{3}_/,
    golv: 4,
  },
  {
    namn: "Trendens minsta lutning — svepets lägsta steg (°C per fönster)",
    varfor: "Finns i TypeScript (T-A och knappen) och i SQL (drifträkningen). Driver den sparar driften andra kandidater än domen prövar.",
    former: [/LUTNING\s*=\s*\[(\d+(?:\.\d+)?)/, /medel\)?\s*>=\s*(0\.4)/, />=\s*(0\.4)\s*$/m],
    golv: 2,
  },
  {
    namn: "Trendens bredaste startband — övre gränsen i °C",
    varfor: "Utanför bandet kan ingen kombination fyra. Driver taket sparar drifträkningen bort rader T-B behöver.",
    former: [/STARTBAND[^=]*=\s*\[\[1,\s*3\],\s*\[1,\s*4\],\s*\[1,\s*(\d+)\]\]/,
              /r\.surface_temp_c\s*>=\s*1\s*AND\s*r\.surface_temp_c\s*<=\s*(\d+)/],
    golv: 2,
  },
  {
    // Den andra formen (`<`) är BROTTET mot samma gräns: karantänen i snapshotkärnan (kort #234, DECISIONS #298) räknar
    // hur ofta en station legat under den. Glider de två isär tystar karantänen stationer som vakten själv släpper fram.
    namn: "#75 givarvakten — yta får ligga högst N grader under luften",
    varfor: "61 % av arkivets frostrader faller på den. Driver talet mäter grindarna olika arkiv.",
    // Kvalificerade kopior (`r.surface_temp_c >= r.air_temp_c - 12` i sql/018 och sql/028) stod UTANFÖR formen till
    // 22/9 — sett när karantänens delfråga fick samma form (DECISIONS #299). Kvalificeraren är valfri sedan dess.
    former: [/surface_temp_c\s*>=\s*(?:\w+\.)?air_temp_c\s*-\s*(\d+(?:\.\d+)?)/, /surface_temp_c\s*<\s*(?:\w+\.)?air_temp_c\s*-\s*(\d+(?:\.\d+)?)/],
    golv: 29,   // uppmätt 22/9 utanför de daterade mätfilerna (55 med dem)
  },
  // KORT #234:S TVÅ TILLÄGG (DECISIONS #298/#299). Källan är publish/snapshot-core.ts, och mätskripten IMPORTERAR
  // fragmenten därifrån — så de literala kopiorna är SQL:ens: drifträkningen (sql/018), uppspelningen (sql/028) och
  // mätsatsen uppspelning-efterhalka.sql, som dbknapp bär. Bunten (publicera/index.ts) är TypeScript-konstantens kopia.
  {
    namn: "Radvakten — lufttemperaturen (°C) från vilken ett stort gap är givarfel, inte kyla",
    varfor: "Under gränsen får blixthalkan tala. Driver den tystar en kopia äkta halka, eller släpper igenom givarfel.",
    former: [/GIVARFEL_LUFT_MIN_C = (\d+)/, /air_temp_c < (\d+) OR (?:\w+\.)?air_temp_c - (?:\w+\.)?surface_temp_c < \d+\)/],
    golv: 6,
  },
  {
    namn: "Radvakten — gapet (°C) yta under luft som är givarfel vid varm luft",
    varfor: "Samma kopior. Driver gapet mäter grindarna och driften olika arkiv.",
    former: [/GIVARFEL_GAP_C = (\d+)/, /air_temp_c - (?:\w+\.)?surface_temp_c < (\d+)\)/],
    golv: 6,
  },
  {
    namn: "Karantänen — dygn bakåt som brotten räknas",
    varfor: "Snapshoten räknar från nu, mätningarna från raden. Olika fönster = olika stationer tysta.",
    // Formen är delfrågans egen (`k.sample_time <= rad.sample_time AND k.sample_time > rad.sample_time - …`): den daterade
    // mätfilen givarvakt-karantan-2026-09-21.sql sveper 3/7/14 dygn med ett annat alias och ska inte räknas.
    // Tredje formen (23/9): sql/032:s "från nu"-karantän för segmentprognosens ankare, märkt på raden (DECISIONS #325).
    former: [/KARANTAN_DYGN = (\d+)/, /k\.sample_time <= \w+\.sample_time AND k\.sample_time > \w+\.sample_time - interval '(\d+) days'/,
      /interval '(\d+) days'\s+-- KARANTAN_DYGN/],
    golv: 6,
  },
  {
    namn: "Karantänen — antal brott mot #75 som tystar stationen",
    varfor: "Tre, inte ett: en enstaka studs får inte tysta en frisk fjällstation. Driver talet tystas olika stationer.",
    former: [/KARANTAN_BROTT = (\d+)/, /surface_temp_c < (?:\w+\.)?air_temp_c - \d+\) < (\d+)/,
      /HAVING count\(\*\) >= (\d+)\s+-- KARANTAN_BROTT/],
    golv: 6,
  },
  {
    // Den långsamma vaktens regel (6 °, 90 %, 24 rader) bor bara i sql/030 och behöver inget kontrakt; fristen som
    // snapshoten läser tabellen med kopieras av bunten (kort #236).
    namn: "Den långsamma vaktens frist — timmar sedan stationens senaste ögonblick i felet",
    varfor: "Driver den talar en trasig station tidigare i bunten än i källan, eller tvärtom.",
    former: [/LANGSAM_FRIST_H = (\d+)/, /interval '(\d+) hours'\s+-- LANGSAM_FRIST_H/],   // andra formen: sql/032 (DECISIONS #325)
    golv: 2,
  },
  {
    namn: "Fukten — vilka nederbördsord som betyder UPPEHÅLL",
    varfor: "Definierad i TypeScript och i SQL. Glider de isär larmar motorn på annat än grindarna mäter.",
    former: [
      /DRY\s*=\s*new Set\(\[([^\]]*)\]\)/,
      /lower\(precipitation\)\s*NOT IN\s*\(([^)]*)\)/,
    ],
    golv: 6,
    lista: true,
  },
  {
    namn: "Takten — 30-minutershinken som delas med skuggmotorn",
    varfor: "Ändras hinken i en mätning jämförs stationer som inte längre står i samma tidsfönster.",
    former: [/const BUCKET_S\s*=\s*(\d+)/],
    golv: 7,
  },
  // Frysklassningens svep (TROSKLAR-FRYSKLASSNINGEN §2) fick en andra kopia 24/9 när skattarens nivå (S2, publish/tillstand.ts,
  // DECISIONS #341) byggdes på K2-zonen. Importen gick inte: grind-k-a.ts kör hela grinden vid import.
  {
    namn: "Frysklassningens klassgräns K1 — svepet",
    varfor: "Skattarens frys-nivå och grind K-A ska svepa samma gränser; driver kopian dömer K-A en annan skattare än den som byggs.",
    former: [/K1_GRANS = \[([^\]]*)\]/],
    filer: /grind-k-a\.ts|tillstand\.ts/,
    golv: 2,
    lista: true,
  },
  {
    namn: "Frysklassningens osäkerhetszon K2 — svepet",
    varfor: "Samma sak för zonen där skattaren får säga att den inte vet.",
    former: [/K2_ZON = \[([^\]]*)\]/],
    filer: /grind-k-a\.ts|tillstand\.ts/,
    golv: 2,
    lista: true,
  },
  {
    namn: "Ankarradien — hur långt bort en station får vara och ändå räknas",
    varfor: "Radien avgör vad som är granne och vad som bara är väder. Olika radie = olika population.",
    former: [/const MAX_KM\s*=\s*(\d+)/],
    // Golvet sänkt 5 → 4 den 24/9 (DECISIONS #330): tystnadsfelet bytte ankarradien mot en egen räckvidd (RACKVIDD_KM 7,
    // §6 "nära en VViS-station") — annan storhet, eget namn, precis som grind V-B:s DOMANDE_STATION_KM. Ingen kopia försvann i smyg.
    golv: 4,
  },
  {
    namn: "Grannantalet — hur många stationer en förutsägelse vilar på",
    varfor: "Grind A:s offsetmodell och varje prov som speglar den måste väga lika många grannar.",
    former: [/const K_NEIGHBOURS\s*=\s*(\d+)/],
    golv: 5,
  },
  {
    // Buntningen skapar den andra kopian av sig själv: snapshot-core.ts genereras in i
    // publicera/index.ts. Faktorn hamnade därför på två ställen i samma commit som den skrevs,
    // och husregeln i CLAUDE.md säger att den då förs in här direkt.
    namn: "Radarfaktorn — radarvärdet DIVIDERAS med detta för stationens skala",
    varfor: "Driver den isär läser motorn en annan intensitet än den kalibrerade (§3.4, DECISIONS #154).",
    former: [/const RADAR_FAKTOR\s*=\s*(\d+(?:\.\d+)?)/],
    golv: 2,
  },
  {
    namn: "Radarns giltighetsfönster — äldre än så är radarn tyst",
    varfor: "#81 regel 7. Glider fönstret talar ett gammalt eko som om det vore nu.",
    former: [/const RADAR_MAX_ALDER_MIN\s*=\s*(\d+)/],
    golv: 2,
  },
  {
    namn: "Regnutlösaren — råradar över detta öppnar ett segment för rain_segments",
    varfor: "Satt av Bengt, kontrasignerad av Axel (#155/#156). Driver den publiceras andra segment än tröskeldokumentet säger.",
    former: [/const REGN_UTLOSARE_MMH\s*=\s*(\d+(?:\.\d+)?)/],
    golv: 2,
  },
  {
    namn: "regn_h-fönstret — hur långt bakåt arkivet får svara på när det senast regnade",
    varfor: "Ett annat fönster i buntningen än i källan ger skuggan en annan regnstoppsbild än den motorn publicerar.",
    former: [/const REGN_H_FONSTER_H\s*=\s*(\d+)/],
    golv: 2,
  },
  {
    namn: "Lutningens giltighetsfönster — äldre än så säger lutningen inget om nu",
    varfor: "Samma skäl som radarns fönster: ett gammalt fall som talar som om det vore nu.",
    former: [/const LUTNING_MAX_ALDER_MIN\s*=\s*(\d+)/],
    golv: 2,
  },
  {
    // Samma tröskel under TVÅ NAMN — ruttberedskapen kallar den BY_TAK, W-A kallar den G_TAK
    // efter dokumentets §3.1. Namnen skiljer sig, värdet får inte göra det, och en regex per
    // namn hade missat den ena. Samma konstruktion som fuktkontraktet över språkgränsen.
    namn: "G_tak — byvind över detta är trasig givare, inte väder",
    varfor: "87,7 m/s ligger i arkivet. Driver taket isär mäter W-A och ruttberedskapen olika stormar.",
    // G_TAK definieras som svepets första steg, inte som en literal — kontraktet läser därför
    // svepets första tal. Att det steget ÄR det lägsta låses av vindsikt-steg0:s eget självtest.
    former: [/const BY_TAK\s*=\s*(\d+)/, /const G_TAK_SVEP\s*=\s*\[\s*(\d+)/],
    golv: 2,
  },
  // BETANS STARTVÄRDEN (DECISIONS #222/#225, fastställda 17/9). Källan i SQL är standardvärdena i
  // uppspelning_efterhalka() (sql/028); den äldre mätfilen bär samma tal i sin CTE `p`. Driver de isär räknar
  // uppspelningen och kontrollen mot skuggloggen på olika regler — och domen i januari vilar på båda. När S3 för in
  // talen i motorn ska motorns kopior in här (bedömningen §0b). De daterade engångsmätningarna 16–17/9 i
  // scripts/matningar/ är historik och ingår inte.
  {
    namn: "Betans startvärde N — regn inom så här lång tid räknas som blöt",
    varfor: "Uppspelningen (sql/028), kontrollen mot skuggloggen och S3 i motorns tre portar (DECISIONS #524) ska räkna samma regel; domen i januari vilar på dem.",
    former: [/interval '(\d+) hours?' AS n\b/, /p_n interval DEFAULT '(\d+) hours?'/, /efterhalkaRegnH(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?\b/],
    filer: /uppspelning-efterhalka\.sql|028_uppspelning_varianter\.sql|engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 7,
  },
  {
    namn: "Kandidatens tystnad efter samma sträckas halkvarning — sekunder",
    varfor: "Motorns tre portar ska tiga lika länge (DECISIONS #581); en port som tiger kortare säger den dubbla rösten som de andra tar bort.",
    former: [/kandidatEfterHalkaS(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?\b/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Kandidatens tak — högst en kandidat per så här många sekunder, vilken sträcka det än gäller",
    varfor: "Motorns tre portar ska tiga lika länge (DECISIONS #606); en port med kortare tak säger fler gissningar än de andra.",
    former: [/kandidatTakS(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?\b/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Halkzonen — två halksträckor inom så här många meter är en zon för reprisregeln",
    varfor: "Motorns tre portar ska slå ihop samma grannsträckor (DECISIONS #621, #624); en port med annat glapp säger fler eller färre halka i en korsning än de andra.",
    // `(?![\d.])`, inte `\b`: med `\b` lästes en kopia som blivit 500.5 som 500 och gick igenom (motprov 17/10).
    former: [/halkZonM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Ej bil — över så här många km/h tiger motorn",
    varfor: "Motorns tre portar ska tiga i samma fart; en port med högre gräns talar på ett snabbtåg eller i ett flygplan där de andra tiger.",
    former: [/\bmaxSpeedKmh(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Ej bil — över så här många meter över havet tiger motorn",
    varfor: "Motorns tre portar ska tiga på samma höjd; en port med högre gräns talar i ett flygplan där de andra tiger.",
    former: [/\bmaxAltitudeM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "GPS-kvalitet — sämre noggrannhet än så här många meter utvärderas inte",
    varfor: "Motorns tre portar ska kasta samma lägen; en port med högre gräns varnar på ett läge ur wifi eller mobilmasten där de andra tiger.",
    former: [/\bmaxAccuracyM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Halkans vägtest — så här många meter från den hala sträckans linje eller dess raka förlängning",
    varfor: "Motorns tre portar ska känna igen samma väg (Skeppsbron 24/11); en port med vidare marginal säger 'på vägen framför dig' om en väg bredvid den bilen kör på.",
    former: [/\bhalkaPaM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Halkans vägtest — så här många grader från linjens riktning",
    varfor: "Motorns tre portar ska skilja en korsande hal väg från den bilen följer lika (Skeppsbron 24/11).",
    former: [/\bhalkaPaGrader(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Halka rapporterad — från den här väglagsklassen säger rösten rapporterad halka också utan halkord",
    varfor: "Motorns tre portar ska välja samma rad, risk eller rapporterad halka (Axel 24/11, v72–v75); en port med annan klass säger mer eller mindre än rapporten bär.",
    former: [/halka_?rapporterad_?kod\s*=\s*(\d+)(?![\d.])/i],
    filer: /engine\/src\/engine\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Småvägsröstens vägtest — så här många meter från linjen mellan två grannpunkter",
    varfor: "Motorns tre portar ska känna igen samma småväg (DECISIONS #844); en port med vidare marginal varnar för vägar bredvid den bilen kör på.",
    former: [/\bsmavagPaM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Småvägsröstens vägtest — så här många grader från linjens riktning",
    varfor: "Motorns tre portar ska skilja en korsande småväg från den bilen följer lika (DECISIONS #844).",
    former: [/\bsmavagPaGrader(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Småvägsröstens vägtest — så här många fixar i rad på samma väg",
    varfor: "Motorns tre portar ska känna igen vägen lika snabbt (DECISIONS #844); färre fixar ger fler besked vid en korsning.",
    former: [/\bsmavagPaFixar(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Småvägsröstens vägtest — grannpunkter längre isär än så här har ingen linje",
    varfor: "Motorns tre portar ska dra samma linjer längs vägen (DECISIONS #844).",
    former: [/\bsmavagKordaMaxM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Småvägsröstens tystnad — så här många sekunder efter ett besked",
    varfor: "Motorns tre portar ska tiga lika länge efter ett besked (DECISIONS #828); en port med kortare tystnad säger fler gissningar.",
    former: [/\bsmavagTystS(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Småvägsröstens tystnad — så här många meter efter ett besked",
    varfor: "Motorns tre portar ska tiga lika långt efter ett besked (DECISIONS #828).",
    former: [/\bsmavagTystM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Viltröstens vägtest — så här många meter från sträckans linje",
    varfor: "Motorns tre portar ska känna igen samma väg (DECISIONS #1190); en port med vidare marginal säger en väg bilen inte kör på.",
    former: [/\bviltPaM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Viltröstens vägtest — så här många grader från linjens riktning",
    varfor: "Motorns tre portar ska skilja en korsande väg från den bilen följer lika (DECISIONS #1190).",
    former: [/\bviltPaGrader(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Viltröstens upprepning — tidigast så här många sekunder efter förra ropet",
    varfor: "Motorns tre portar ska upprepa lika sällan (DECISIONS #1190).",
    former: [/\bviltUpprepaS(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Viltröstens upprepning — så här många meter ska vara kvar",
    varfor: "Motorns tre portar ska upprepa på samma villkor (DECISIONS #1190).",
    former: [/\bviltUpprepaKvarM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Viltrösten väntar så här många sekunder efter en annan varning",
    varfor: "Motorns tre portar ska lämna samma lucka efter en viktigare varning (DECISIONS #1190).",
    former: [/\bviltVantaS(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Viltrösten talar när solen står lägre än så här många grader",
    varfor: "Motorns tre portar ska räkna samma mörker (DECISIONS #1190); talet är solens överkant vid horisonten.",
    former: [/\bviltSolGrader(?::\s*\w+)?\s*[:=]\s*(-?\d+(?:\.\d+)?)/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Viltrösten tiger när mindre än så här många meter av sträckan är kvar",
    varfor: "Motorns tre portar ska tiga om samma sträckor (DECISIONS #1190, #1197).",
    former: [/\bviltMinKvarM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Viltrösten talar först när bilen har följt sträckan i så här många meter",
    varfor: "Motorns tre portar ska vänta lika länge på att en korsande väg skiljer sig från bilens egen (DECISIONS #1197).",
    former: [/\bviltFoljtM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Broarnas vägtest — så här många meter från brons linje eller dess raka förlängning",
    varfor: "Motorns tre portar ska känna igen samma väg över bron (DECISIONS #1101, #1107, villkor 4); en port med vidare marginal säger 'bro' om en bro på vägen bredvid.",
    former: [/\bbroPaM(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Broarnas vägtest — så här många grader från brons riktning",
    varfor: "Motorns tre portar ska skilja en bro på en korsande väg från bron bilen kör över lika (DECISIONS #1107, villkor 4).",
    former: [/\bbroPaGrader(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Broarna — nästa bro från samma station först efter så här många sekunder",
    varfor: "Alla broar som läser samma station är en fara (DECISIONS #1101, #1107, villkor 3); en port med kortare tystnad ropar fler broar ur samma mätning.",
    former: [/\bbroStationTystS(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  {
    namn: "Broarna — högst ett brorop per så här många sekunder",
    varfor: "Skyddsnätet (DECISIONS #1101, #1107, villkor 3) ska vara lika i alla tre portar; det ändras bara ur skuggans takt (#200).",
    former: [/\bbroTakS(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 3,
  },
  // MOTORNS RUTNÄT (DECISIONS #795). Talen ändrar inget beteende i någon port — varje port är exakt för sig, och det differentiella
  // provet i alla tre visar det — men portarna ska vara en algoritm, och en port med annan ruta eller marginal mäter en annan takt
  // än de två andra. Bunten i skuggmotorn bär samma rader och vaktas av bundle-skuggmotor --check, så den räknas inte här.
  {
    namn: "Motorns rutnät — cellens storlek i grader",
    varfor: "Motorns tre portar ska bygga samma rutnät (DECISIONS #795); en port med annan cell gör samma urval på annan tid.",
    former: [/(?:GRID_CELL_DEG|static let cellDeg)\s*=\s*(\d+(?:\.\d+)?)(?![\d.])/],
    filer: /engine\/src\/engine\.ts$|engine\/Engine\.kt$|HalkvaktEngine\/Engine\.swift$/,
    golv: 3,
  },
  {
    namn: "Motorns rutnät — marginalen i meter på varje räckvidd",
    varfor: "Marginalen täcker avrundningen mellan fönstret och haversineM (DECISIONS #795); en port som krymper den kan tappa en varning vid gränsen.",
    former: [/(?:GRID_MARGIN_M|static let marginM)\s*=\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/engine\.ts$|engine\/Engine\.kt$|HalkvaktEngine\/Engine\.swift$/,
    golv: 3,
  },
  {
    namn: "Motorns rutnät — högst så här många celler per punkt, annars alltid prövad",
    varfor: "Taket håller bygget litet nära polerna (DECISIONS #795); olika tak ger olika bygg- och stegtider i portarna.",
    former: [/(?:GRID_MAX_CELLS|static let maxCells)\s*=\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/engine\.ts$|engine\/Engine\.kt$|HalkvaktEngine\/Engine\.swift$/,
    golv: 3,
  },
  {
    // Favoriterna steg 2 (kort #357, DECISIONS #616, #625): de sparade rutterna glesas lika i alla tre språk, och facit
    // engine/fixtures/rutter.json prövar utfallet. `(?![\d.])` gör att en kopia som blivit 75.5 faller på golvet i stället
    // för att läsas som 75.
    namn: "Sparade rutter — en punkt per så här många meter körning",
    varfor: "Glesar telefonerna olika blir samma resa olika rutter, och urvalet längs rutten ger olika faror på iPhone och Android.",
    former: [/(?:RUTT_STEG_M|stegM)\s*=\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/rutter\.ts|engine\/Rutter\.kt|HalkvaktEngine\/Rutter\.swift/,
    golv: 3,
  },
  {
    namn: "Sparade rutter — högst så här många",
    varfor: "Med olika tak nekar iPhone och Android den sjätte resan olika, och appens och integritetssidans tal blir fel på en av dem.",
    former: [/(?:MAX_RUTTER|static let max)\s*=\s*(\d+)(?![\d.])/],
    filer: /engine\/src\/rutter\.ts|engine\/Rutter\.kt|HalkvaktEngine\/Rutter\.swift/,
    golv: 3,
  },
  {
    // Favoriter 2a (DECISIONS #817): dagens resor, högst så här många i väntan på namn — lika i alla tre språk, prövat mot rutter.json.
    namn: "Dagens resor — högst så här många väntar på namn",
    varfor: "Med olika tak släpper iPhone och Android olika resor, och samma dag ser olika ut i de två apparna.",
    former: [/(?:VANTANDE_MAX|static let vantandeMax)\s*=\s*(\d+)(?![\d.])/],
    filer: /engine\/src\/rutter\.ts|engine\/Rutter\.kt|HalkvaktEngine\/Rutter\.swift/,
    golv: 3,
  },
  {
    // DECISIONS #829: kortet Tipsa en vän på Redo. visas efter så här många avslutade vaktpass — samma i båda apparna.
    namn: "Tipsa en vän — vaktpass före kortet på hemskärmen",
    varfor: "Med olika tal visar iPhone och Android kortet vid olika tillfällen, och produktboken stämmer på bara en av dem.",
    former: [/(?:PASS_FORE_KORTET|static let passForeKortet)\s*=\s*(\d+)(?![\d.])/],
    filer: /app\/Tipsa\.kt|Services\/Tipsa\.swift/,
    golv: 2,
  },
  {
    // DECISIONS #633: frågan Spara resan? kommer bara efter en resa på minst så här många km — samma i båda apparna.
    namn: "Sparade rutter — kortaste resa som erbjuds, km",
    varfor: "Med olika gräns frågar iPhone och Android efter olika resor, och produktbokens 'minst en kilometer' blir fel på en av dem.",
    former: [/(?:MINSTA_RESA_KM|minstaResaKm)\s*=\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /app\/Favoriter\.kt|Services\/Favoriter\.swift/,
    golv: 2,
  },
  {
    // DECISIONS #701: och minst så här många minuters körtid — samma i båda apparna.
    namn: "Sparade rutter — kortaste resa som erbjuds, minuter",
    varfor: "Med olika gräns frågar iPhone och Android efter olika resor; på tåget 24/10 kom frågan två gånger på en minut.",
    former: [/(?:MINSTA_RESA_MIN|minstaResaMin)\s*=\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /app\/Favoriter\.kt|Services\/Favoriter\.swift/,
    golv: 2,
  },
  {
    namn: "Sparade rutter — timmar som frågan och vägen står kvar",
    varfor: "Den tillfälliga filen med en körd väg ska raderas lika snabbt på båda plattformarna (FAVORITER §6: ett dygn). Sedan " +
      "Favoriter 2a (DECISIONS #817) bor dygnet i motorns dagens resor, i tre språk.",
    former: [/(?:VANTANDE_KVAR_S|vantandeKvarS)(?::\s*Double)?\s*=\s*(\d+)\s*\*\s*3600/],
    filer: /engine\/src\/rutter\.ts|engine\/Rutter\.kt|HalkvaktEngine\/Rutter\.swift/,
    golv: 3,
  },
  // Favoriterna steg 3a (kort #357, DECISIONS #637): provmiljöns avstånd per slag är appens trösklar, i TypeScript (rapport-core.ts
  // och dess två buntar), Swift och Kotlin. Facit engine/fixtures/rapport.json prövar utfallet i alla tre, men telefonernas prov körs
  // inte i en PR: grinden fäller kopian som driver innan dess. MARGINALER står på två rader i TypeScript, och MARGINALER_RAKA har samma
  // form med andra tal — andra raden känns därför igen på att den inte bär 1500. Blir ett avstånd 1500, eller ändras de raka, fäller
  // grinden högljutt (golvet eller två värden), aldrig tyst.
  ...["halka", "frysrisk", "olycka", "hinder", "vilt", "ko", "restid", "vagarbete", "hastighet", "omledning", "farja", "kamera", "smhi"]
    .map((slag, i): Kontrakt => ({
      namn: `Resans rapport — avståndet till resan för ${slag}, m`,
      varfor: "Med olika avstånd visar iPhone, Android och provmiljön olika faror för samma resa (DECISIONS #637).",
      former: [
        new RegExp(i < 6 ? `^export const MARGINALER: Record<Slag, number> = \\{.*\\b${slag}: (\\d+)(?![\\d.])`
          : `^  (?=restid: )(?!.*\\b1500\\b).*\\b${slag}: (\\d+)(?![\\d.])`),
        new RegExp(`\\.${slag}: (\\d+)(?:\\.0)?(?![\\d.])`),
        new RegExp(`RapportSlag\\.${slag.toUpperCase()} to (\\d+)(?:\\.0)?(?![\\d.])`),
      ],
      filer: RAPPORTEN,
      golv: 5,
    })),
  {
    namn: "Resans rapport — andel av en linje som ska ligga längs resan",
    varfor: "En väg som bara korsar resan ska sållas bort lika i telefonerna och i provmiljön (DECISIONS #531, #637).",
    former: [/(?:LANGS_ANDEL|langsAndel)\s*=\s*(\d+(?:\.\d+)?)(?![\d.])/],
    filer: RAPPORTEN,
    golv: 5,
  },
  {
    namn: "Resans rapport — meter av en linje som räcker för att ligga längs resan",
    varfor: "Samma som ovan, för långa linjer där andelen blir liten.",
    former: [/(?:LANGS_MINST_M|langsMinstM)\s*=\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: RAPPORTEN,
    golv: 5,
  },
  {
    namn: "Resans rapport — en provpunkt per så här många meter linje",
    varfor: "Linjerna provas lika tätt, annars ger andelen och riktningen olika svar på iPhone och Android.",
    former: [/(?:LANGS_STEG_M|langsStegM)\s*=\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: RAPPORTEN,
    golv: 5,
  },
  {
    namn: "Resans rapport — så här många av samma slag slås samman",
    varfor: "Med olika gräns visar telefonerna olika många rader för samma resa.",
    former: [/(?:GRUPP_FRAN|gruppFran)\s*=\s*(\d+)(?![\d.])/],
    filer: RAPPORTEN,
    golv: 5,
  },
  // Halkvakt tror (DECISIONS #739, kort #363): rutan räknas i rapport-app.ts (inte i serverns buntar), Swift och Kotlin.
  {
    namn: "Halkvakt tror — avståndet från resan för kandidatens punkter, m",
    varfor: "Med olika avstånd visar iPhone och Android olika sträckor i rutan för samma resa (DECISIONS #739 punkt 4).",
    former: [/(?:KANDIDAT_MARGINAL_M|kandidatMarginalM)\s*=\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /publish\/rapport-app\.ts$|HalkvaktEngine\/Rapport\.swift$|engine\/Rapport\.kt$/,
    golv: 3,
  },
  {
    namn: "Halkvakt tror — punkter inom avståndet som krävs för en sträcka",
    varfor: "Samma som ovan: kravet håller tvärvägarna borta, och med olika krav gör det det bara på den ena telefonen.",
    former: [/(?:KANDIDAT_MINST_PUNKTER|kandidatMinstPunkter)\s*=\s*(\d+)(?![\d.])/],
    filer: /publish\/rapport-app\.ts$|HalkvaktEngine\/Rapport\.swift$|engine\/Rapport\.kt$/,
    golv: 3,
  },
  {
    // DECISIONS #637: vägen hem känns igen som samma resa, så frågan Spara resan? kommer inte en gång till.
    namn: "Igenkänningen — meter mellan två resor som räknas som samma väg",
    varfor: "Med olika avstånd frågar iPhone och Android om olika resor, och en resa sparas två gånger på den ena.",
    former: [/(?:SAMMA_RESA_M|static let sammaM)\s*=\s*(\d+)(?:\.0)?(?![\d.])/],
    filer: /engine\/src\/rutter\.ts$|engine\/Rutter\.kt$|HalkvaktEngine\/Rutter\.swift$/,
    golv: 3,
  },
  {
    namn: "Igenkänningen — andel av varje resa som ska ligga nära den andra",
    varfor: "Samma som ovan.",
    former: [/(?:SAMMA_RESA_ANDEL|static let sammaAndel)\s*=\s*(\d+(?:\.\d+)?)(?![\d.])/],
    filer: /engine\/src\/rutter\.ts$|engine\/Rutter\.kt$|HalkvaktEngine\/Rutter\.swift$/,
    golv: 3,
  },
  {
    namn: "Betans startvärde fall — °C på trendfönstret",
    varfor: "Samma som ovan: ett fallkrav som driver ändrar vilka nätter som räknas som fyrningar.",
    former: [/([\d.]+)::numeric AS fall\b/, /p_fall numeric DEFAULT ([\d.]+)/, /efterhalkaFall30C(?::\s*\w+)?\s*[:=]\s*([\d.]+)/],
    filer: /uppspelning-efterhalka\.sql|028_uppspelning_varianter\.sql|engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 7,
  },
  {
    namn: "Betans startband, nedre gräns — °C",
    varfor: "Samma som ovan.",
    former: [/(\d+)(?:\.0)?::numeric AS lag\b/, /p_lag numeric DEFAULT (\d+)(?:\.0)?\b/, /efterhalkaYtaMinC(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?\b/],
    filer: /uppspelning-efterhalka\.sql|028_uppspelning_varianter\.sql|engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 7,
  },
  {
    namn: "Betans startband, övre gräns — °C",
    varfor: "Samma som ovan.",
    former: [/(\d+)(?:\.0)?::numeric AS hog\b/, /p_hog numeric DEFAULT (\d+)(?:\.0)?\b/, /efterhalkaYtaMaxC(?::\s*\w+)?\s*[:=]\s*(\d+)(?:\.0)?\b/],
    filer: /uppspelning-efterhalka\.sql|028_uppspelning_varianter\.sql|engine\/src\/types\.ts|engine\/Types\.kt|HalkvaktEngine\/Engine\.swift/,
    golv: 7,
  },
  {
    namn: "Kopplingen station–väg för radarn — km (Bengt 17/9, DECISIONS #225)",
    varfor: "Täckningssatsen ska mäta samma koppling som uppspelningen räknar på — annars friskförklarar den ett annat rör.",
    former: [/p_radar_km numeric DEFAULT (\d+)/, /p_radar_km <> (\d+) THEN/, /::geography, (\d+) \* 1000\)/],
    // Radarn per station i lägesfilens bevis (DECISIONS #459) kopplar med samma 5 km — och publicera-bunten bär den.
    filer: /uppspelning-varianter\.sql|028_uppspelning_varianter\.sql|publish\/snapshot-core\.ts|functions\/publicera\/index\.ts/,
    golv: 5,
  },
  {
    // Formen är bunden till `AS natt`: ett naket "12 hours" fångar också vakthundens tolvtimmarsfönster, som är något annat.
    namn: "Nattens gräns — timmar tiden skiftas så att en natt inte delas av midnatt (Bengt 20/9, DECISIONS #246)",
    varfor: "T-A, R-A och uppspelningens episoder ska mena samma natt. Med UTC-dygn delades 159 av 454 stationsnätter i två (#245).",
    // T-A räknar natten i TypeScript sedan kort #254 d (svensk tid, inte UTC) — konstanten är dess kopia.
    former: [/- interval '(\d+) hours?'\)[^\n]{0,40}AS natt\b/, /NATT_SKIFT_H = (\d+)/],
    // Kuvösens baslinje (DECISIONS #455) räknar sina episoder på samma natt, och ovanpå (#456) sina facittillfällen.
    filer: /grind-t-a\.ts|grind-r-a\.ts|028_uppspelning_varianter\.sql|kuvos\/baslinjen\.ts|kuvos\/ovanpa\.ts/,
    golv: 5,
  },
  {
    // Kort #256 (DECISIONS #366): talet 12 räckte inte. Uppspelningen skiftade natten i UTC medan T-A och R-A skiftade i svensk
    // tid — samma tolv timmar, två olika nätter, och kontraktet ovan såg inget. R-A:s form är den svenska grenen av dess val.
    namn: "Nattens zon — natten räknas i Sveriges tid",
    varfor: "T-A, R-A och uppspelningens episoder ska mena samma natt (#246). Samma skift i olika zoner delar natten på olika ställen.",
    former: [/const ZON = "([^"]+)"/, /const TZ = LAND === "fi" \? "[^"]+" : "([^"]+)"/,
              /AT TIME ZONE '([^']+)'\) - interval '\d+ hours?'\)::date AS natt/],
    filer: /grind-t-a\.ts|grind-r-a\.ts|028_uppspelning_varianter\.sql|kuvos\/baslinjen\.ts|kuvos\/ovanpa\.ts/,
    golv: 5,
  },
  {
    // Bengts ja 25/9 (DECISIONS #367). Den långsamma vakten SKRIVER givarfelets dygn (sql/030); snapshotkärnan, bunten,
    // trendberäkningen (sql/018) och uppspelningen (sql/028) SLÅR UPP det. Det är en parning på en dygnsetikett — räknar en sida
    // dygnet i en annan zon än skrivaren talar en trasig givare 1–2 timmar per dygn, och ingen annan vakt ser det.
    namn: "Givarfelsdygnets zon — skrivaren och läsarna räknar samma dygn",
    varfor: "givarfel_dygn paras på en dygnsetikett. Olika zoner på två sidor ger ett glapp vid midnatt där en trasig givare talar.",
    former: [/\(sample_time AT TIME ZONE '([^']+)'\)::date AS dag/, /g\.dag = \([^)]*sample_time AT TIME ZONE '([^']+)'\)::date/],
    golv: 5,
  },
  {
    // Fönstret är T-A:s (TROSKLAR-TRENDEN §2), inte kombinationens — men det finns nu i tre filer: arkivets skrivare,
    // dess rena hjälpfunktion, och uppspelningen som läser BÅDA facitkällorna över samma fönster (kort #207).
    namn: "Utfallsfönstret — minuter efter fyrningen som facit får komma",
    varfor: "Driver det isär mäter stationens egen facit ett fönster och omklassningarna ett annat, i samma tabellrad.",
    former: [/UTFALLSFONSTER_MIN\s*=\s*(\d+)/, /minuter = (\d+)\)/, /p_utfall interval DEFAULT '(\d+) minutes'/],
    // Kuvösens ovanpå (DECISIONS #456) mäter delens försprång mot facit i samma fönster.
    golv: 4,
  },
  {
    // T-B:s nära-miss-band (TROSKLAR-TRENDEN): uppspelningen klassar sina episoder med det, kuvösens ovanpå sina tillkomna (#456).
    namn: "Nära-miss-bandet — grader över K1 där en episod räknas som nära, inte uteblev",
    varfor: "Driver de isär räknar ovanpå och uppspelningen olika episoder som falsklarm, och priset i tabellen är ett annat än T-B:s.",
    former: [/p_band numeric DEFAULT ([\d.]+)/, /NARA_BAND_C = ([\d.]+)/],
    // Efterhalkans dom räknar KB-B2 med samma band (DECISIONS #1122, #1124).
    golv: 3,
  },
  {
    // Varianten med snö (DECISIONS #1123): uppspelningen avgör vilka ögonblick som får fyra, domen vilka halttillfällen som är inom räckvidd.
    namn: "Efterhalkans variant med snö — vad som räknas som väta (uppspelningen och domen)",
    varfor: "Driver de isär räknas varianten mot halttillfällen den aldrig kunde ha sett, eller missar dem den såg.",
    former: [/(w\.surface_temp_c > 0 AND \(w\.snow_wateq_mm > 0 OR w\.precipitation IN \('snow', 'sleet'\)\))/],
    golv: 2,
  },
  {
    // Meta-annonserna (DECISIONS #735) räknar ett län som Halkvakt live gör; annonsstyrningen kan inte importera posta.mjs.
    namn: "Länets halkregel — minsta antal hala vägavsnitt (Halkvakt live och Meta-annonserna)",
    varfor: "Driver de isär annonserar Meta ett län som inlägget samma morgon säger är fritt, eller tvärtom.",
    former: [/const MIN_HALT = (\d+)/],
    filer: /marknadsforing\//,
    golv: 2,
  },
  {
    namn: "Länets halkregel — minsta antal stationer under noll (Halkvakt live och Meta-annonserna)",
    varfor: "Driver de isär annonserar Meta ett län som inlägget samma morgon säger är fritt, eller tvärtom.",
    former: [/MIN_HALT = \d+, MIN_KALLA = (\d+)/],
    filer: /marknadsforing\//,
    golv: 2,
  },
  {
    // Reels (DECISIONS #780) tiger på samma gamla data som Meta-annonserna; reels.mjs kan inte importera annonsstyrningen
    // utan att dra in hela annonsflödet.
    namn: "Marknadsföringens åldersgräns för datan i timmar (Meta-annonserna och kvällens reel)",
    varfor: "Driver de isär visar kvällens reel ett läge som annonserna samma kväll redan kallat för gammalt.",
    former: [/const MAX_ALDER_H = (\d+)/],
    filer: /marknadsforing\//,
    golv: 2,
  },
  {
    // Vakthunden kan inte importera pulsklockans TypeScript — den kör i Deno hos Supabase. Talet är
    // därför en kopia, och en kopia som glider isär gör vakten blind för exakt det den ska se.
    namn: "Pulsjobbens antal — golvet i vakthunden mot pulsklockans egen lista (kort #222)",
    varfor: "Driver de isär larmar vakthunden aldrig på ett tappat jobb, eller larmar varje timme på ett som aldrig fanns.",
    former: [/const PULS_GOLV = (\d+)/, /const ANTAL_NYA = (\d+)/],
    filer: /vakthund\/index\.ts|pulsklocka\.ts/,
    golv: 2,
  },
  {
    // DECISIONS #859: reserven räknar sitt fönster (45–269 minuter) från pulsklockans slott för småvägskedjan.
    namn: "Småvägskedjans slott — minuten i pulsklockan och i kedjans reserv",
    varfor: "Driver de isär startar reserven kedjan medan slottens kedja kör, eller räknar fönstret från fel minut och missar körningen.",
    former: [/namn: "puls-kuvos-smavag", schema: "(\d+) \*\/6 \* \* \*"/, /export const SLOTT_MIN = (\d+);\s+\/\/ puls-kuvos-smavag/],
    filer: /pulsklocka\.ts|smavag-reserv\.ts/,
    golv: 2,
  },
  {
    namn: "Räckvidden för facit — km från stationen (Bengt 20/9, DECISIONS #245)",
    varfor: "Standardvärdet och vakten som avvisar andra tal måste bära samma km, annars släpper vakten igenom sitt eget fel.",
    former: [/p_facit_km numeric DEFAULT (\d+)/, /p_facit_km <> (\d+) THEN/, /const FACIT_KM = (\d+)/],   // tredje kopian: B-uppspelningarnas facitmodul (#510)
    golv: 3,
  },
  {
    // Kort #259 (Bengts ja 26/9, DECISIONS #374): reglaget var 400–3 000 på iOS och 500–5 000 på Android, och ovanför fart × 30 s
    // gjorde det ingenting. Nu samma tak på båda — och ett tak som bara står på en plattform är ett löfte som bara den andra bryter.
    namn: "Förvarningens tak — reglagets övre gräns på båda plattformarna",
    varfor: "Driver de isär lovar appen olika förvarning på iPhone och Android, och produktboken kan bara stämma med en av dem.",
    former: [/const val WARN_MAX_M = (\d+)f/, /static let leadRange: ClosedRange<Double> = \d+\.\.\.(\d+)/],
    golv: 2,
  },
  {
    // Kort #203 lager 2 (DECISIONS #379): driver_miss (sql/038) märker provrader som driver_facit (sql/027). Två ord, två kontrakt
    // — grinden jämför ett fångat värde per förekomst. Driver märkningen isär räknas prov som riktiga missar, eller tvärtom.
    namn: "Provmärkningen i förarfacit, första ordet — samma i svaren och missarna",
    varfor: "Ett prov som märks i den ena tabellen men inte den andra räknas som ett riktigt förarsvar (KB-D6).",
    former: [/GENERATED ALWAYS AS \(strpos\(lower\(\w+\), '(\w+)'\) > 0 OR strpos/],
    golv: 2,
  },
  {
    namn: "Provmärkningen i förarfacit, andra ordet — samma i svaren och missarna",
    varfor: "Fotostudions krok skickar riktiga anrop; utan ordet landar de som riktiga svar eller missar (#205).",
    former: [/> 0 OR strpos\(lower\(\w+\), '(\w+)'\) > 0\) STORED/],
    golv: 2,
  },
  {
    namn: "Förvarningens golv — reglagets undre gräns på båda plattformarna (motorns leadMinM)",
    varfor: "Under motorns leadMinM (400 m) kortar reglaget försprånget under det motorn själv tillåter.",
    former: [/const val WARN_MIN_M = (\d+)f/, /static let leadRange: ClosedRange<Double> = (\d+)\.\.\./],
    golv: 2,
  },
  {
    // Bengts ja 26/9 (DECISIONS #380): kamerafacitets V2 tar bilden vid kameran närmast varje fara i hela landet, skuggmotorn vid
    // larmpunkterna längs rutterna. Båda läggs i samma hink och döms av samma kontaktark i mars.
    namn: "Facitradien — kameran närmast faran, i skuggmotorn och i kamerafacitet",
    varfor: "Olika radie ger två bildpopulationer i samma hink; kontaktarket kan inte se vilken som gällde för en bild.",
    former: [/typeof cams\[0\]; let bd = ([\d_]+);/, /export const FARA_M = ([\d_]+);/],
    golv: 3,
  },
  {
    // DECISIONS #426: kuvösens röst körs med "samma fart och punkttäthet som skuggan". Kuvösen kan inte importera skuggmotorn (ett
    // Deno-skript), så spåret är en kopia. Bunten (index.ts) är genererad ur main.ts och räknas inte.
    namn: "Rösten längs en linje, farten — km/h i skuggmotorn och i kuvösens körflöde",
    varfor: "Driver farten isär mäter kuvösens röst en annan förare än skuggan, och vinterns jämförelse 2024/25 mot 2026/27 haltar.",
    former: [/function (?:traceAlong|spar)\(line: \[number, number\]\[\], kmh = (\d+), stepS = \d+\)/],
    filer: /skuggmotor\/main\.ts|kuvos\/korning\.ts/,
    golv: 2,
  },
  {
    namn: "Rösten längs en linje, punkttätheten — sekunder mellan fixarna",
    varfor: "Samma som ovan: glesare fixar ändrar när motorn hinner tala.",
    former: [/function (?:traceAlong|spar)\(line: \[number, number\]\[\], kmh = \d+, stepS = (\d+)\)/],
    filer: /skuggmotor\/main\.ts|kuvos\/korning\.ts/,
    golv: 2,
  },
  {
    // Kort #262 Å3, DECISIONS #461: självstoppet mäts på förflyttning, samma regel i Swift och Kotlin.
    namn: "Självstoppet — bilfarten (km/h i snitt över fönstret) som startar om klockan",
    varfor: "Driver talen isär stoppar iPhone och Android vakten efter olika regler, och fältrapporterna går inte att jämföra.",
    former: [/const val DRIVING_KMH = ([\d.]+)/, /static let drivingKmh = ([\d.]+)/],
    golv: 2,
  },
  {
    namn: "GPS-kvalitet — ett läge äldre än så här många sekunder utvärderas inte",
    varfor: "Driver talen isär varnar den ena appen på ett gammalt läge som den andra kastar.",
    former: [/const val MAX_FIX_AGE_MS = (\d+)_000L/, /static let maxFixAgeS: TimeInterval = (\d+)/],
    golv: 2,
  },
  {
    namn: "Självstoppet — fönstret i sekunder",
    varfor: "Samma som ovan.",
    former: [/const val WINDOW_MS = (\d+)_000L/, /static let windowS: TimeInterval = (\d+)/],
    golv: 2,
  },
  {
    namn: "Självstoppet — minuterna utan körning",
    varfor: "Samma som ovan; texten 'Stoppar själv efter 15 min' i appen bygger på talet.",
    former: [/const val AFTER_MS = (\d+) \* 60 \* 1000L/, /static let afterS: TimeInterval = (\d+) \* 60/],
    golv: 2,
  },
  // Missarnas spärr mot dubbeltryck (4a, DECISIONS #461) vaktades här tills betatestet togs bort ur iPhone-appen (DECISIONS #1041).
  {
    // Kort #322, DECISIONS #511 (10/10): gallringen tunnar efter tre dygn i stället för sju. Talet står i nattjobbet och i
    // de tre läsare som måste hinna före den. Gränsen stod som lös siffra i elva filer utan vakt till 10/10. sql/014 och
    // sql/026 bär det gamla jobbet (7) som historik och ingår inte. DECISIONS #740 (28/10): sju dygn igen efter Supabase Pro;
    // nattjobbet sätts nu av sql/072, och sql/044 (3) är historik som 014 och 026. DECISIONS #1069 (7/12): sql/162 sparar
    // stationsraderna med regn eller snö från lika många dygn bakåt. Längre bakåt än så kan raderna vara gallrade, och kortare
    // ger varje rad färre nätter på sig innan gallringen når den. Filens första körning räknar gallringens gräns med samma tal.
    namn: "Gallringens dygn — minutupplösningen finns bara så länge",
    varfor: "Läser trenden eller frostflödena längre bakåt än gallringen lämnar, räknar de på halvtimmesrader och blir OAVGJORT. Sparar sql/162 längre bakåt än gallringen lämnar, bär tabellen gallrade rader som om de vore hela.",
    former: [/GALLRING_DYGN = (\d+)/, /'SELECT gallra_arkiv\((\d+)\)'/, /w\.sample_time >= now\(\) - interval '(\d+) days'\s+-- GALLRING_DYGN/,
             /max\(d\.end_time\) - interval '(\d+) days' INTO g\s+-- GALLRING_DYGN/],
    filer: /frosttryck\.ts$|trendarkivet\.ts$|grind-t-a\.ts$|sql\/072_|sql\/162_/,
    golv: 6,
  },
  {
    // DECISIONS #741 punkt 3 (29/10): publicera går varannan minut och väljer GitHub och kartan på minuten med takten som fönster.
    namn: "Publiceringens takt — pg_cron:s schema och fönstret för GitHub och kartan",
    varfor: "Driver schemat från fönstret hoppar GitHub och kartan över körningar eller tar dem flera gånger, och Pages kan stå still utan ett fel.",
    former: [/const PUBLICERA_TAKT_MIN = (\d+);/, /schedule := '\*\/(\d+) \* \* \* \*'.*-- PUBLICERA_TAKT_MIN/],
    filer: /supabase\/functions\/publicera\/main\.ts$|sql\/074_/,
    golv: 2,
  },
  // DECISIONS #741 punkt 4 (fas 2, 29/10): appens kolltakt, samma regel i Swift (sekunder) och Kotlin (millisekunder). Publiceringen
  // (120 s) ska följa PUBLICERA_TAKT_MIN ovan; olika enheter, så den kopplingen vaktas inte här.
  ...([["publicering", "PUBLICERING"], ["marginal", "MARGINAL"], ["omkoll", "OMKOLL"], ["fel", "FEL"]] as const).map(([s, k]) => ({
    namn: `Appens kolltakt — ${s} i iOS och Android`,
    varfor: "Driver talen isär kollar iPhone och Android olika ofta, och mätningen i fas 3 jämför två olika appar.",
    former: [new RegExp(`static let ${s}S: TimeInterval = (\\d+)$`), new RegExp(`const val ${k}_MS = (\\d+)_000L`)],
    filer: /Kolltakten\.swift$|SnapshotSchedule\.kt$/,
    golv: 2,
  })),
  {
    namn: "Spridningsgrindens X — domen och kandidatens regel tiger vid samma spridning",
    varfor: "Driver X i regeln (sql/058) från X i domen (grind-s-b.ts) dömer domen andra varningar än appen gav (DECISIONS #475, #477, #575).",
    former: [/const SPRIDNING_X: number \| null = ([\d.]+);/, /k\.spr >= ([\d.]+) THEN 'spridning'/, /export const SPRIDNING_X_C = ([\d.]+);/],
    // Kuvösens facitläsning speglar regeln (DECISIONS #593): en tredje kopia sedan 16/10.
    filer: /grind-s-b\.ts$|sql\/058_|sql\/068_|sql\/069_|kuvos\/facit-trv\.ts$/,
    golv: 4,
  },
  {
    namn: "Spridningsspärrens F1 — minoritetens viktandel kring noll som tystar kandidaten",
    varfor: "Den frystas och den nyas regel ska tystas av samma gräns (sql/087, DECISIONS #800). Driver den talar appen olika i den frystas och den nyas timmar.",
    // sql/127 (#907): the moisture shadow counts F1 again for the city points, the dry ones too, and must block where the rule blocks.
    former: [/k\.frys_min >= ([\d.]+) THEN 'spridning'/, /l\.frys_min >= ([\d.]+)\) IS TRUE AS f1/],
    filer: /sql\/087_|sql\/091_|sql\/094_|sql\/127_|sql\/146_|sql\/151_|sql\/158_|sql\/152_|sql\/184_/,  // sql/091 (#804) skapar om båda regelfunktionerna med stadspunkterna; 146 (#972)
    golv: 15,
  },
  {
    // The anchors of F1 were copied without a contract in 087, 091 and 094; the moisture shadow (sql/127, #907) is the fourth file.
    namn: "Spridningsspärrens F1 — minsta antal ankare där spärren kan tysta",
    varfor: "Den frystas och den nyas regel och fuktskuggan ska spärra vid samma antal ankare. Driver det räknar skuggan andra punkter i P0 än regeln.",
    former: [/coalesce\(\w\.n_ank, 0\) >= (\d+) AND \w\.frys_min/],
    filer: /sql\/087_|sql\/091_|sql\/094_|sql\/127_|sql\/146_|sql\/151_|sql\/158_|sql\/152_|sql\/184_/,
    golv: 15,
  },
  // Den nya kandidatens skugga (sql/068, DECISIONS #692) bär regelns tal en gång till: samma regel på den nyas värden, så att domen i
  // ersättningsregeln §5 räknas likadant för båda. Den kopian vaktas här med de andra (golven höjda med ett).
  // KANDIDATENS REGEL I KUVÖSEN (DECISIONS #593). Facitläsningen räknar driftens regel (sql/058) vid stationerna vintern 2024/25,
  // och förregistreringen fryser den. Driver en kopia läser kuvösen en annan regel än den användaren hör; ändras driftens regel
  // efter signeringen fäller grinden, och skillnaden blir ett daterat beslut med båda signaturerna i stället för en tyst drift.
  // Våt (driftens 'Våt' i condition_info) och kod 20 (Trafikverkets kodbok) är olika ordlistor för samma sak och vaktas inte här.
  {
    namn: "Kandidatens kalla yta — regeln och facitläsningen",
    varfor: "Driver gränsen läser kuvösen andra kalla timmar än regeln varnar på (DECISIONS #562, #593).",
    former: [/l\.pb <= ([\d.]+)\s+-- YTA_GRANS_C/, /export const KALL_C = ([\d.]+);/],
    filer: /sql\/058_|sql\/068_|sql\/069_|sql\/091_|sql\/094_|sql\/146_|sql\/151_|sql\/158_|kuvos\/facit-trv\.ts$/,
    golv: 23,
  },
  {
    namn: "Kandidatens radargräns för fukt — regeln och facitläsningen",
    varfor: "Driver gränsen räknar kuvösen fukt där regeln ser torrt (DECISIONS #565, #593).",
    former: [/coalesce\(r\.mmh, 0\) >= ([\d.]+)\) THEN 'torr'/, /export const RADAR_MMH = ([\d.]+);/, /coalesce\(x\.radar_mmh, 0\) >= ([\d.]+) AS r0/,
      /rs\.rate_mean_mmh >= ([\d.]+) AND rs\.observed_at <= now\(\)/,
      // sql/146 (#972): Trafikverkets Våt räknas bara med radarn över samma gräns de senaste timmarna, och uppehållet tystar under den.
      /interval '\d+ hours' AND r\.rate_mean_mmh >= ([\d.]+)\s+-- VAT_REGN_TIMMAR/, /coalesce\(r\.mmh, 0\) < ([\d.]+) AND rg\.segment_id IS NULL/],
    // R = 0,1 sedan 26/10 (#725): 069 bär driftens gräns; 091 är driftens regel sedan #804; 105 är småvägsröstens (#828); 110 är
    // olycksfacits lager för småvägsrösten, regeln räknad vid olyckans start (#852); 127 is R0 in the moisture shadow (#907) and the
    // radar of S-1h … S-4h, the same threshold over longer windows (#908, halkvakt-kuvos F75 §2.4)
    filer: /sql\/069_|sql\/091_|sql\/094_|sql\/105_|sql\/110_|sql\/127_|sql\/146_|sql\/151_|sql\/158_|sql\/152_|sql\/184_|sql\/150_|sql\/163_|sql\/164_|kuvos\/facit-trv\.ts$|ingest\/smavag-regel\.ts$|scripts\/matningar\/vat-v8-kontroll-2026-12-22\.ts$/,  // smavag-regel.ts: sql/105 utanför databasen (#843); 150: grundnivån vid olyckan (#1004); vat-v8-kontroll: kontrolläsningens V4 och V8 i efterhand (#1009); 163 och 164: småvägsregeln med stationsfukten och olycksfacits två kopior av den (#1079)
    golv: 40,
  },
  {
    namn: "Kandidatens radarfönster — regeln och facitläsningen",
    varfor: "Driver fönstret läser kuvösen radarn längre eller kortare bakåt än regeln (DECISIONS #573, #593).",
    former: [/r\.observed_at > (?:now\(\)|o\.t) - interval '(\d+) minutes'/, /export const RADAR_MIN = (\d+);/],
    filer: /sql\/058_|sql\/068_|sql\/069_|sql\/091_|sql\/094_|sql\/105_|sql\/110_|sql\/146_|sql\/151_|sql\/158_|sql\/150_|sql\/163_|sql\/164_|kuvos\/facit-trv\.ts$|ingest\/smavag-regel\.ts$/,  // 105: småvägsröstens regel (#828); smavag-regel.ts dess kopia (#843); 110 vid olyckans start (o.t, #852); 150 grundnivån (#1004); 163 och 164: samma regel med stationsfukten (#1079)
    golv: 29,
  },
  {
    namn: "Kandidatens regn för Våt — hur många timmar bakåt radarn eller stationerna ska ha visat nederbörd",
    varfor: "Den frystas och den nyas regel ska räkna Trafikverkets Våt som fukt efter samma nederbörd (sql/146, DECISIONS #972), och stationerna lika långt bakåt som radarn (V8, sql/151, DECISIONS #1009). Driver de isär talar Prognos olika beroende på vilken kandidat som talar, eller väger radarn och stationerna olika.",
    former: [/interval '(\d+) hours' AND r\.rate_mean_mmh >= [\d.]+\s+-- VAT_REGN_TIMMAR/,
      /w\.sample_time > now\(\) - interval '(\d+) hours' AND \(w\.rain_sum_mm > 0 OR w\.snow_wateq_mm > 0\)\)\s+-- VAT_STATION_TIMMAR/,
      // S6 i fuktskuggan (sql/152, #1011): stationens sex timmar är V8:s.
      /w\.sample_time > now\(\) - interval '(\d+) hours' AND w\.sample_time <= now\(\)\s+-- S6_TIMMAR/,
      // Kontrolläsningen av V8 (#1009 punkt 5) räknar V4 och V8 i efterhand över samma fönster.
      /export const FUKT_TIMMAR = (\d+);/,
      // Småvägsröstens stationsfukt (sql/163, #1079) är V8:s sex timmar: regeln, dess kopia utanför databasen (smavag-regel.ts) och
      // olycksfacits två kopior (sql/164), som räknar fönstret från olyckans start (o.t).
      /w\.sample_time > o\.t - interval '(\d+) hours' AND w\.sample_time <= o\.t AND \(w\.rain_sum_mm > 0 OR w\.snow_wateq_mm > 0\)\)+;?\s+-- VAT_STATION_TIMMAR/,
      /export const STATION_TIMMAR = (\d+);/],
    filer: /sql\/146_|sql\/151_|sql\/158_|sql\/152_|sql\/184_|sql\/163_|sql\/164_|ingest\/smavag-regel\.ts$|scripts\/matningar\/vat-v8-kontroll-2026-12-22\.ts$/,
    golv: 21,
  },
  // KANDIDATENS TIMME (sql/056, 057, 068) och de som läser den: olycksfacit (095, 096, 100) och småvägsrösten (105, #828). En timme
  // är färsk högst två timmar och fullständig med minst 95 % av punkterna. Driver en kopia talar en regel på en timme som en annan
  // kallar gammal, eller bokför olycksfacit en tystnad som regeln aldrig hade.
  {
    namn: "Kandidatens färskhet — hur gammal timmen får vara",
    varfor: "Regeln, olycksfacit och småvägsrösten ska kalla samma timmar gamla (sql/068, DECISIONS #814, #828).",
    former: [/interval '(\d+) hours'(?: THEN)?\s+-- FARSK_TIMMAR/],
    filer: /sql\/\d{3}_|ingest\/smavag-olyckor-db\.ts$/,   // smavag-olyckor-db.ts: sql/110:s timme vid olyckan, för kuvösens facit (#867)
    golv: 9,
  },
  {
    namn: "Kandidatens fullständighet — andelen punkter som timmen måste bära",
    varfor: "Den frystas och den nyas timme och småvägsröstens ska kräva samma andel (sql/068, DECISIONS #828); backtestens kopia lika sql/105 (#848).",
    former: [/>= ([\d.]+) \* \(SELECT count\(\*\) FROM \w+\)\s+-- FULLSTANDIG_ANDEL/, /export const FULLSTANDIG_ANDEL = ([\d.]+);/],
    filer: /sql\/\d{3}_|ingest\/smavag-regel\.ts$|ingest\/smavag-olyckor-db\.ts$/,   // smavag-olyckor-db.ts: sql/110:s timme (#867)
    golv: 5,
  },
  {
    namn: "Småvägsröstens avstånd till olyckan — närmaste punkt",
    varfor: "Olycksfacits lager (sql/110) och kuvösens facit vid olyckorna (#867) ska välja samma punkt; driver avståndet räknar de olika olyckor som småvägsröstens.",
    former: [/ST_DWithin\(s\.geom::geography, \w+\.geom::geography, (\d+)\)\s+-- SMAVAG_M/],
    filer: /sql\/110_|sql\/164_|ingest\/smavag-olyckor-db\.ts$/,   // 164: sql/110:s funktion med stationsfukten (#1079)
    golv: 3,
  },
  {
    namn: "Småvägsröstens radarbit — punkter i följd längs vägen",
    varfor: "Radarn skriver per bit (radar-karna.ts) och regeln läser per bit (sql/105). Driver de isär läser regeln en annan bits regn än punktens (DECISIONS #828).",
    former: [/export const SMAVAG_BIT = (\d+);/, /\(p[._]ordning \/ (\d+)\)\s+-- SMAVAG_BIT/],
    filer: /ingest\/radar-karna\.ts$|sql\/105_|sql\/110_|sql\/150_|sql\/163_|sql\/164_/,   // 110: olycksfacits lager för småvägsrösten (#852); 150: grundnivån (#1004); 163 och 164: samma regel med stationsfukten (#1079)
    golv: 6,
  },
  {
    namn: "Småvägsröstens grundnivå — radien kring olyckan",
    varfor: "Grundnivån räknas inom radien (sql/150) och sidan Olyckor säger radien ur vyn (DECISIONS #1004). Driver de isär står en annan radie på sidan än den som räknades.",
    former: [/ST_DWithin\(p\.geom::geography, o\.geom::geography, (\d+)\);?\s+-- GRUND_M/, /export const GRUND_M = (\d+);/],
    filer: /sql\/150_|sql\/164_|supabase\/functions\/olycksfacit\/vyn\.ts$/,   // 164: sql/150:s funktion med stationsfukten (#1079)
    golv: 3,
  },
  {
    namn: "Kandidatens vetofönster — regeln och facitläsningen",
    varfor: "Driver fönstret vetar kuvösen andra timmar än regeln (DECISIONS #566, #593).",
    former: [/w\.sample_time > now\(\) - interval '(\d+) minutes' AND w\.surface_temp_c >/, /export const VETO_MIN = (\d+);/],
    filer: /sql\/058_|sql\/068_|sql\/069_|sql\/091_|sql\/094_|sql\/146_|sql\/151_|sql\/158_|kuvos\/facit-trv\.ts$/,
    golv: 13,
  },
  {
    namn: "Kandidatens vetoyta — regeln och facitläsningen",
    varfor: "Driver gränsen vetar kuvösen på andra stationer än regeln (DECISIONS #566, #593).",
    former: [/AND w\.surface_temp_c > (\d+)\s+-- VETO_MIN/, /export const VETO_YTA_C = (\d+);/],
    filer: /sql\/058_|sql\/068_|sql\/069_|sql\/091_|sql\/094_|sql\/146_|sql\/151_|sql\/158_|kuvos\/facit-trv\.ts$/,
    golv: 13,
  },
  {
    namn: "Kandidatens vetoavstånd i meter — regeln och facitläsningen",
    varfor: "Driver avståndet vetar kuvösen med fler eller färre stationer än regeln (DECISIONS #566, #593).",
    former: [/k\.geom::geography, (\d+)\)\s+-- VETO_KM/, /export const VETO_M = (\d+);/],
    filer: /sql\/058_|sql\/068_|sql\/069_|sql\/091_|sql\/094_|sql\/146_|sql\/151_|sql\/158_|kuvos\/facit-trv\.ts$/,
    golv: 13,
  },
  {
    namn: "Spridningsgrindens ankarantal — regeln och facitläsningen",
    varfor: "Med färre ankare grindar spridningen inte (#574); driver talet tystar kuvösen andra timmar än regeln (DECISIONS #593).",
    former: [/coalesce\(k\.n_ank, 0\) >= (\d+) AND k\.spr/, /ytor\.length >= (\d+) && Math\.round/],
    filer: /sql\/058_|sql\/068_|sql\/069_|kuvos\/facit-trv\.ts$/,
    golv: 3,
  },
  // STORSTÄDERNAS MARSFÖNSTER (sql/091, DECISIONS #804; halkvakt-kuvos F33, regel B): stadspunkterna tiger kl. 10–16 svensk tid i
  // mars söder om 62°. Två kopior, den frystas och den nyas regel. Kuvösens dom får sin kopia när regel B förs in där (före 1/3 2027).
  ...([["månaden", "MANAD"], ["första timmen", "FRAN"], ["timmen då fönstret slutar", "TILL"], ["breddgraden", "LAT"]] as const).map(([s, k]) => ({
    namn: `Storstädernas marsfönster — ${s}`,
    varfor: "Den frystas och den nyas regel ska tiga i samma timmar och på samma breddgrader. Driver de isär talar storstädernas K olika beroende på vilken kandidat som talar.",
    former: [new RegExp(`(\\d+)\\)?\\s+-- STAD_MARS_${k}\\b`)],
    // sql/094 (#813) skapar om båda regelfunktionerna med stadsgrenens timme som underfråga. sql/128 (#913) räknar marsfönstrets
    // timmar för sig i säsongsfacit för storstäderna (TROSKLAR-SASONGSFACIT §11.4): driver kopian där isär räknas tystnaden fel.
    filer: /sql\/091_|sql\/094_|sql\/128_|sql\/146_|sql\/151_|sql\/158_/,
    golv: 11,
  })),
  // SÄSONGSFACITS TID PÅ DYGNET (TROSKLAR-SASONGSFACIT §5): natt 22–05, morgonrusning 06–09, dag 10–15, kvällsrusning 16–18 och kväll
  // 19–21, i svensk tid. sql/099 delar K:s sträcktimmar och olyckorna, sql/128 (#913) storstädernas timmar. Driver de isär jämförs
  // storstädernas avsnitt med huvudtabellen på olika timmar.
  ...(["morgonrusning", "dag", "kvällsrusning", "kväll"] as const).map((del) => ({
    namn: `Säsongsfacits tid på dygnet — ${del}`,
    varfor: "Säsongsfacits huvudtabell och storstädernas avsnitt ska dela dygnet i samma timmar (§5). Driver kopiorna isär hamnar samma timme i olika delar.",
    former: [new RegExp(`BETWEEN (\\d+ AND \\d+) THEN '${del}'`)],
    filer: /sql\/099_|sql\/128_/,
    golv: 3,
  })),
  {
    namn: "Storstädernas säsong i säsongsfacit — sista dygnet",
    varfor: "Dygnsaggregatet och avsnittet i veckorapporten ska sluta samma dag (TROSKLAR-SASONGSFACIT §2, §11.2). Driver de isär räknar avsnittet dygn som aggregatet inte har, och stannar på ett fel.",
    former: [/DATE '(\d{4}-\d\d-\d\d)' THEN RETURN 'utanför perioden'; END IF;\s+-- SASONG_SLUT/, /SASONG_SLUT = "(\d{4}-\d\d-\d\d)";/],
    filer: /sql\/128_|scripts\/sasongsfacit-stad\.ts$/,
    golv: 2,
  },
  // THE MOISTURE SHADOW IN THE CITIES (sql/127, DECISIONS #907; halkvakt-kuvos F74 §2.3): K1 and K2a are read as the kuvös reading of the
  // friction reads them (its preciseringar 2, 9 and 10), so its constants are copied into the migration. The kuvös files lie over the
  // checkout in ci, as for kuvos/facit-trv.ts above; without them these contracts are under the floor. Drift means the shadow counts
  // another source than the one the preregistration names, and the reading's verdict rests on it.
  ...([
    ["K1:s grannradie i km", /export const K1_KM = (\d+)/, /::geography, (\d+) \* 1000\)\s+-- K1_KM/, /kuvos-fukten-staderna-2026-11\.ts$/, 4],
    ["K1:s fjärrytor — stationerna som aldrig är grannar", /const FJARRYTA = \/([^/\n]+)\/;/, /station_id !~ '([^']+)'\s+-- FJARRYTA/,
      /kuvos-fukten-staderna-2026-11\.ts$/, 4],
    ["K1:s daggpunkt — nedre gränsen i °C", /DAGG_SPANN: \[number, number\] = \[(-?\d+), -?\d+\]/, /BETWEEN (-?\d+) AND -?\d+\s+-- DAGG_SPANN/,
      /kuvos-friktionen-staderna-2026-12\.ts$/, 4],
    ["K1:s daggpunkt — övre gränsen i °C", /DAGG_SPANN: \[number, number\] = \[-?\d+, (-?\d+)\]/, /BETWEEN -?\d+ AND (-?\d+)\s+-- DAGG_SPANN/,
      /kuvos-friktionen-staderna-2026-12\.ts$/, 4],
    ["K1:s daggpunktsvakt — yta minus daggpunkt, °C", /export const DAGG_VAKT_C = (-?\d+);/, /dagg >= (-?\d+), false\) AS k1_rim,\s+-- DAGG_VAKT_C/,
      /kuvos\/daggpunktsvagen\.ts$/, 4],
    ["K1:s yta — värdevaktens nedre gräns i °C", /surface_temp_c: \[(-?\d+), -?\d+, "°C"\]/, /surface_temp_c BETWEEN (-?\d+) AND -?\d+\s+-- SPANN surface_temp_c/,
      /scripts\/vardevakten\.ts$/, 4],
    ["K1:s yta — värdevaktens övre gräns i °C", /surface_temp_c: \[-?\d+, (-?\d+), "°C"\]/, /surface_temp_c BETWEEN -?\d+ AND (-?\d+)\s+-- SPANN surface_temp_c/,
      /scripts\/vardevakten\.ts$/, 4],
    ["K2a:s avstånd till väglagssträckan i meter", /export const PAR_M = (\d+);/, /::geography, (\d+)\)(?:\) AS k2a\w*,?)?\s+-- PAR_M/,
      /kuvos\/facit-trv\.ts$/, 7],
  ] as const).map(([s, kuvos, sql, fil, golv]) => ({
    namn: `Fuktskuggan — ${s}`,
    varfor: "Skuggan ska räkna källan så som förregistreringen säger, alltså som kuvösens läsning av friktionen. Driver de isär läses en annan källa än den som är förregistrerad.",
    former: [kuvos, sql],
    filer: new RegExp(`${fil.source}|sql\\/127_|sql\\/152_|sql\\/184_`),
    golv,
  })),
  {
    namn: "Fuktskuggan — K1:s nederbördsord",
    varfor: "Skuggan ska räkna samma ord som nederbörd som kuvösens läsning av friktionen. yes, no och Dry är aldrig fukt (DECISIONS #907).",
    former: [/export const NEDERBORD = new Set\(\[([^\]]*)\]\)/, /precipitation IN \(([^)]*)\)\) AS k1_nb,\s+-- NEDERBORD/],
    filer: /kuvos-friktionen-staderna-2026-12\.ts$|sql\/127_|sql\/152_|sql\/184_/,
    golv: 4,
    lista: true,
  },
  // SVARTIS AND RIMFROST IN THE SAME SHADOW (sql/126, sql/127, DECISIONS #908; halkvakt-kuvos F75 §2.2 and §2.4). M-dagg is F15's
  // daggfukt with the combination AVGOR in kuvos/daggpunktsvagen.ts, so M, U and H are copied into the migration; the kuvös file lies
  // over the checkout in ci. Drift means the shadow counts another M-dagg than the preregistered one.
  ...([
    ["M-dagg:s marginal M över MET:s daggpunkt, °C", /export const AVGOR: Komb = \{ m: (-?[\d.]+), u: \d+, h: [\d.]+ \};/,
      [/count\(\*\) FILTER \(WHERE l\.pb <= m\.met_td_c \+ (-?[\d.]+)\) AS vid_dagg,\s+-- DAGG_M/], 4],
    ["M-dagg:s timmar i följd (U)", /export const AVGOR: Komb = \{ m: -?[\d.]+, u: (\d+), h: [\d.]+ \};/,
      [/m\.tid > h\.tid - interval '(\d+) hours' AND m\.tid <= h\.tid\s+-- DAGG_U/, /coalesce\(d\.timmar, 0\) = (\d+) AS dagg_finns,\s+-- DAGG_U/], 7],
    // H is a fraction in both, as MET's rh2m (scripts/vardevakten.ts SPANN rh2m): 0.9, never 90.
    ["M-dagg:s fuktighet (H), som andel", /export const AVGOR: Komb = \{ m: -?[\d.]+, u: \d+, h: ([\d.]+) \};/,
      [/d\.rh >= ([\d.]+), false\) AS dagg_under,\s+-- DAGG_H/], 4],
  ] as const).map(([s, kuvos, sql, golv]) => ({
    namn: `Fuktskuggan — ${s}`,
    varfor: "Skuggans M-dagg ska vara F15:s daggfukt med AVGOR, som förregistreringen säger (F75 §2.2). Driver de isär läses en annan variant än den förregistrerade.",
    former: [kuvos, ...sql],
    filer: /kuvos\/daggpunktsvagen\.ts$|sql\/127_|sql\/152_|sql\/184_/,
    golv,
  })),
  {
    namn: "MET:s fuktighet som andel — värdevaktens spann och Magnus klippning i kuvösen",
    varfor: "MET:s rh2m är en andel 0–1 i värdevakten, i Magnus formel och i skuggans H (DECISIONS #908, F75 §2.4). Som procent hade varje fuktighet räknats som mättad.",
    former: [/rh2m: \[0, (\d+), "andel/, /Math\.min\(Math\.max\(rh, [\d.]+\), (\d+)\)/],
    filer: /scripts\/vardevakten\.ts$|kuvos\/daggpunktsvagen\.ts$/,
    golv: 2,
  },
  ...([["nedre", /DAGG_SPANN: \[number, number\] = \[(-?\d+), -?\d+\]/, /met_td_c: \[(-?\d+), -?\d+, "/],
    ["övre", /DAGG_SPANN: \[number, number\] = \[-?\d+, (-?\d+)\]/, /met_td_c: \[-?\d+, (-?\d+), "/]] as const).map(([s, kuvos, vakt]) => ({
    namn: `MET:s daggpunkt vid stadspunkterna — värdevaktens ${s} gräns mot F38:s spann, °C`,
    varfor: "Förregistreringen ger MET:s daggpunkt F38:s spann (F75 §8). Driver de isär besiktigas fältet mot ett annat spann än läsningen prövar.",
    former: [kuvos, vakt],
    filer: /kuvos-friktionen-staderna-2026-12\.ts$|scripts\/vardevakten\.ts$/,
    golv: 2,
  })),
  // S-1h … S-4h (#908, F75 §2.2 and question 3 (a)): the column's name is its window, and the reading takes S-3h, the one that
  // decides, from the column's name. A window changed without its name fails here.
  ...[1, 2, 3, 4].map((n) => ({
    namn: `Fuktskuggan — S-${n}h:s fönster i timmar är kolumnens namn`,
    varfor: "Läsningen tar varianten ur kolumnens namn. Ett fönster som ändras utan namnet läses som en annan variant (DECISIONS #908).",
    former: [new RegExp(`bool_or\\(rs\\.observed_at > now\\(\\) - interval '(\\d+) hours?'\\) AS s${n}h,?\\s+-- S_TIMMAR`),
      new RegExp(`^\\s+s(${n})h_punkter\\s+int NOT NULL,`)],
    filer: /sql\/127_|sql\/152_|sql\/184_/,
    golv: 4,
  })),
  // NYCKELVARSLET (DECISIONS #190, #1010): vakthundens nyckelkalender (PAT, pulsnyckeln, Supabase-tokenen) och nyckelvakten (kuvösens
  // nycklar, körlistan B19) varnar lika många dygn före utgången. Driver de isär varnar den ena för sent för att hinna bevisa bytet.
  {
    namn: "Nyckelvarslet — dygn före utgången då en nyckel larmar",
    varfor: "Nyckelkalendern och nyckelvakten ska varna lika tidigt (DECISIONS #190, #1010). Driver de isär hinner en rotation inte bevisas före utgången.",
    former: [/const NYCKEL_VARSEL_DYGN = (\d+);/, /export const VARSEL_DYGN = (\d+);/],
    filer: /supabase\/functions\/vakthund\/index\.ts$|scripts\/nyckelvakten\.ts$/,
    golv: 2,
  },
  // RUTAN RUNT 15 KM (sql/151, sql/158 och sql/184, DECISIONS #1009, #1057 och #1117): V8:s par, kandidatens veto och fuktskuggan sållar med samma ruta innan
  // avståndet räknas. Rutan ska rymma 15 km i hela landet (integrationsprovet #1057 mäter kanterna); krymper en kopia tappar den par
  // eller veton tyst.
  {
    namn: "Rutan runt 15 km — latitudgrader",
    varfor: "V8:s par och kandidatens veto ska sålla med samma ruta, och rutan ska rymma 15 km (DECISIONS #1009, #1057). En mindre ruta tappar tyst par eller veton.",
    former: [/abs\(ST_Y\(\w\.geom\) - \w\.lat\) < ([\d.]+)/, /abs\(\w\.lat - ST_Y\(\w\.geom\)\) < ([\d.]+)/, /ST_Expand\(w\.geom, [\d.]+, ([\d.]+)\)\s+-- VAT_STATION_RUTA/],   // sql/163: småvägspunkternas stationer (#1079)
    filer: /sql\/151_|sql\/158_|sql\/163_|sql\/184_/,   // 184: fuktskuggans närmaste station och S6 (#1117)
    golv: 6,
  },
  {
    namn: "Rutan runt 15 km — longitudgrader",
    varfor: "V8:s par och kandidatens veto ska sålla med samma ruta, och rutan ska rymma 15 km också i norr (DECISIONS #1009, #1057). En mindre ruta tappar tyst par eller veton.",
    former: [/abs\(ST_X\(\w\.geom\) - \w\.lon\) < ([\d.]+)/, /abs\(\w\.lon - ST_X\(\w\.geom\)\) < ([\d.]+)/, /ST_Expand\(w\.geom, ([\d.]+), [\d.]+\)\s+-- VAT_STATION_RUTA/],   // sql/163: småvägspunkternas stationer (#1079)
    filer: /sql\/151_|sql\/158_|sql\/163_|sql\/184_/,   // 184: fuktskuggans närmaste station och S6 (#1117)
    golv: 6,
  },
  // V8:S STATIONSAVSTÅND (sql/151 och sql/152, DECISIONS #1009 och #1011): sträckans stationer i vat_stationspar och S6:s grannar i
  // fuktskuggan ligger inom samma 15 km. Driver de isär prövar skuggan ett annat V8 än det som talar.
  {
    namn: "V8:s stationsavstånd i meter",
    varfor: "Kandidatens V8 och fuktskuggans S6 ska räkna stationerna inom samma avstånd (DECISIONS #1009, #1011). Driver de isär prövar skuggan en annan regel än den i drift.",
    former: [/ST_DistanceSphere\(\w\.geom, w\.geom\) <= (\d+);?\s+-- VAT_STATION_M/, /p\.geom::geography, (\d+)\)\) AS s6,\s+-- VAT_STATION_M/],
    filer: /sql\/151_|sql\/152_|sql\/184_|sql\/163_/,   // 163: småvägspunkternas stationer, samma 15 km (#1079)
    golv: 4,
  },
  // FÅNGSTJOBBENS HORISONT (vakthundens cronjobb.ts): kandidatens tal gallras efter så många timmar (sql/052, sql/068), och olycksfacits
  // driftprövning och småvägslager tar bara olyckor fångade inom lika många (sql/108, sql/110, sql/150, sql/185). Vakthunden larmar på ett
  // stillastående fångstjobb efter halva horisonten.
  {
    namn: "Fångstjobbens horisont i timmar — gallringen av kandidatens tal och olycksfacits fönster mot vakthundens gräns",
    varfor: "Kortas horisonten utan vakthundens kopia kommer larmet om ett stillastående fångstjobb först när fallen redan är gallrade.",
    former: [/const FANGST_HORISONT_H = (\d+);/, /DELETE FROM (?:ny_)?kandidat_live WHERE tid < now\(\) - interval '(\d+) hours'/,
      /f\.fangad_at > now\(\) - interval '(\d+) hours'/],
    filer: /supabase\/functions\/vakthund\/cronjobb\.ts$|sql\/052_|sql\/068_|sql\/108_|sql\/110_|sql\/150_|sql\/164_|sql\/185_/,   // 164: sql/110:s och sql/150:s funktioner med stationsfukten (#1079); 185: sql/108:s driftlarm med småvägsrösten (#1118)
    golv: 9,
  },
  {
    // Viltaggregatet (kort #687) lägger en olycka i den kommun appen skulle säga för samma plats (Kommunkarta, DECISIONS #917).
    namn: "Kommunkartans reserv i meter — appens två kopior och viltaggregatets",
    varfor: "Driver de isär räknar viltsidan en olycka vid kusten eller gränsen till en annan kommun än den appen säger för samma plats.",
    former: [/const val RESERV_M = ([\d_.]+)/, /static let reservM = ([\d_.]+)/, /export const RESERV_M = ([\d_.]+);/],
    filer: /engine\/Kommunkarta\.kt$|HalkvaktEngine\/Kommunkarta\.swift$|publish\/vilt-aggregat\.ts$/,
    golv: 3,
  },
  {
    // Sträcklagret (kort #687) räknar länkarna över samma steg som steg 0 mätte kandidatens takt på (DECISIONS #1022).
    namn: "Viltkartornas trappa i olyckor per km och år — mätningens och sträcklagrets",
    varfor: "Driver de isär visar viltsidan sträckor över en annan gräns än den mätningarna och tröskeldokumentet räknar med.",
    former: [/export const STEG = \[([\d., ]+)\];/, /export const TRAPPA = \[([\d., ]+)\];/],
    filer: /scripts\/matningar\/vilt-steg0-2026-11-13\.ts$|publish\/vilt-strackor\.ts$/,
    golv: 2,
  },
  {
    // A2:s yta stod i tre motorer, rutfiltret och fuktskuggan utan kontrakt; broarnas villkor 6 (förslaget 11/12 efter #1112) läser
    // samma tröskel i publiceringen och uppspelningen. "1.0" i Kotlin läses som "1".
    namn: "A2:s yta i °C — motorerna, rutfiltret, fuktskuggan och broarnas villkor 6",
    varfor: "Driver de isär tystar villkor 6 en bro när stationen inte talar, eller låter bron tala ovanpå stationen om samma plats.",
    former: [/bridge \? \d+ : ([\d.]+?)(?:\.0)?(?![\d.])/, /bridge\) \d+\.0 else ([\d.]+?)(?:\.0)?(?![\d.])/,
      /surfaceTempC <= ([\d.]+?)(?:\.0)?(?![\d.]) && h\.meta\?\.moisture/, /s\.yta <= ([\d.]+?)(?:\.0)?(?![\d.]) && (?:fukt\(s\)|s\.fukt)/,
      /Number\(r\.surface_temp_c\) <= ([\d.]+?)(?:\.0)?(?![\d.]) && fukt\(r\)/],
    filer: /engine\/src\/(?:engine|kommunfara|rutfilter)\.ts$|halkvakt\/engine\/(?:Engine|Types)\.kt$|HalkvaktEngine\/Engine\.swift$|scripts\/(?:fuktskuggan|broarnas)-takt\.ts$|publish\/snapshot-core\.ts$/,
    golv: 10,
  },
  {
    namn: "Prognospunktens sträcka i meter — kartans bit, rättningen och sträckvakten",
    varfor: "Kartan ritar ingen bit för en punkt längre från sin sträcka än så, och vagpunkt_avvikelser() (sql/186, #1119) räknar den som felkopplad. Driver talet saknas punkter på kartan som sträckvakten kallar rätt.",
    former: [/ST_DWithin\(linje, pt, (\d+)\)/, /ST_DWithin\(v\.geom::geography, r\.geom::geography, (\d+)\)/, /\(c\.m <= (\d+) AND c\.road_number/],
    filer: /^publish\/map-core\.ts$|^sql\/186_/,
    golv: 3,
  },
];

// ── SJÄLVTEST mot känd sanning, utan disk ──────────────────────────────────────────────
if (process.argv.includes("--sjalvtest")) {
  console.log("SJÄLVTEST — kontraktsgrinden mot påhittade filer med känd sanning\n");
  let ok = true;
  const k = (namn: string, fick: unknown, vantat: unknown) => {
    if (fick !== vantat) { console.error(`  FEL: ${namn} = ${JSON.stringify(fick)}, väntat ${JSON.stringify(vantat)}`); ok = false; }
    else console.log(`  ok: ${namn} = ${JSON.stringify(fick)}`);
  };
  const tal = (golv: number): Kontrakt => ({ namn: "prov", varfor: "prov", former: [/air_temp_c\s*-\s*(\d+)/], golv });
  const ordlista: Kontrakt = {
    namn: "prov-lista", varfor: "prov", lista: true, golv: 2,
    former: [/DRY\s*=\s*new Set\(\[([^\]]*)\]\)/, /lower\(precipitation\)\s*NOT IN\s*\(([^)]*)\)/],
  };

  // FALL 1: tre kopior, samma tal ⇒ håller.
  const lika = granska([tal(3)], [
    { fil: "a.ts", text: "x AND surface_temp_c >= air_temp_c - 12" },
    { fil: "b.ts", text: "y\nz AND surface_temp_c >= air_temp_c - 12" },
    { fil: "c.ts", text: "AND surface_temp_c >= air_temp_c - 12 -- #75" },
  ])[0];
  k("FALL 1 antal", lika.fynd.length, 3);
  k("FALL 1 brott", lika.brott.length, 0);

  // FALL 2: en kopia har drivit ⇒ fäller, och rapporten ska kunna PEKA UT avvikaren.
  const drift = granska([tal(3)], [
    { fil: "a.ts", text: "AND surface_temp_c >= air_temp_c - 12" },
    { fil: "b.ts", text: "AND surface_temp_c >= air_temp_c - 12" },
    { fil: "avvikaren.ts", text: "AND surface_temp_c >= air_temp_c - 10" },
  ])[0];
  k("FALL 2 antal värden", drift.varden.size, 2);
  k("FALL 2 fäller", drift.brott.length > 0, true);
  k("FALL 2 pekar ut avvikaren", drift.varden.get("10")?.[0].fil, "avvikaren.ts");
  k("FALL 2 avvikaren är ensam", drift.varden.get("10")?.length, 1);

  // FALL 3: en kopia har försvunnit ⇒ fäller på golvet, trots att de kvarvarande är eniga.
  const borta = granska([tal(3)], [
    { fil: "a.ts", text: "AND surface_temp_c >= air_temp_c - 12" },
    { fil: "b.ts", text: "AND surface_temp_c >= air_temp_c - 12" },
  ])[0];
  k("FALL 3 antal värden", borta.varden.size, 1);
  k("FALL 3 fäller ändå", borta.brott.length, 1);
  k("FALL 3 skälet är golvet", borta.brott[0].includes("golvet"), true);

  // FALL 4: samma ordlista i två språk ⇒ håller. Det här är kontraktets egentliga prov.
  const tvarsprak = granska([ordlista], [
    { fil: "kod.ts", text: 'const DRY = new Set(["no", "dry"]);' },
    { fil: "fraga.ts", text: '" AND lower(precipitation) NOT IN (\'dry\',\'no\')))"' },
  ])[0];
  k("FALL 4 normaliserar lika", tvarsprak.varden.size, 1);
  k("FALL 4 värdet", [...tvarsprak.varden.keys()][0], "dry|no");
  k("FALL 4 brott", tvarsprak.brott.length, 0);

  // FALL 5: SQL-listan har tappat ett ord ⇒ fäller. Motorn och grinden skulle annars räkna
  // "Dry" som fukt i den ena och uppehåll i den andra, tyst.
  const glapp = granska([ordlista], [
    { fil: "kod.ts", text: 'const DRY = new Set(["no", "dry"]);' },
    { fil: "fraga.ts", text: '" AND lower(precipitation) NOT IN (\'no\')))"' },
  ])[0];
  k("FALL 5 fäller", glapp.brott.length > 0, true);
  k("FALL 5 två mängder", glapp.varden.size, 2);

  // Normaliseringen själv: ordning och versaler får inte spela roll, tal får inte röras.
  k("normalisera lista, omvänd ordning", normalisera("'dry','no'", true), "dry|no");
  k("normalisera lista, versaler", normalisera('"NO","Dry"', true), "dry|no");
  k("normalisera tal", normalisera(" 12 "), "12");

  // Rapporten ska gå att köra i båda lägena utan att kasta.
  rapport([lika]); rapport([drift]);
  if (!ok) { console.error("\nSJÄLVTEST FÄLLDE — grinden själv är trasig och får inte litas på.\n"); process.exit(1); }
  console.log("\nSJÄLVTEST OK: grinden hittar drift, pekar ut avvikaren, fäller på borttappad kopia\noch jämför ordlistor över språkgränsen.");
  process.exit(0);
}

// ── SKARPT: läser repots egna filer ────────────────────────────────────────────────────
// Fillistan läses ur git, inte ur en handskriven lista — samma husregel som mätvakten (#105)
// och ruttberedskapen (#124): listan som ska vara komplett läses från källan, inte från minnet.
const { execSync } = await import("node:child_process");
const { readFileSync, existsSync } = await import("node:fs");
const { fileURLToPath } = await import("node:url");

const SJALV = "scripts/kontraktsgrinden.ts";   // grinden bär formerna själv och räknar inte sig
const ANDELSER = /\.(ts|tsx|sql|kt|swift|mjs)$/;

// Roten läses ur git, inte ur process.cwd(): grinden ska ge samma svar oavsett varifrån den
// körs. Utan det fäller den falskt på "under golvet" så fort någon kör den ur scripts/.
// git körs ur skriptets EGEN katalog, så den hittar repot även när cwd står någon annanstans.
const har = { encoding: "utf-8" as const, cwd: fileURLToPath(new URL(".", import.meta.url)) };
const rot = execSync("git rev-parse --show-toplevel", har).trim();

// Kuvösens och fysikens filer ligger i det privata repot halkvakt-kuvos sedan 31/10 (DECISIONS #768) och läggs ovanpå utcheckningen
// i ci, ospårade. Därför läses också ospårade filer som inte är ignorerade: utan dem saknas kuvösens kopior av kontrakten.
if (!existsSync(`${rot}/kuvos`)) console.log("OBS: kuvos/ saknas — kör med halkvakt-kuvos ovanpå (se dess README), annars saknas kuvösens kopior.\n");
const spar = execSync("git ls-files --cached --others --exclude-standard", { ...har, cwd: rot }).split("\n")
  .map((s) => s.trim()).filter((s) => s && ANDELSER.test(s) && s !== SJALV && !s.startsWith("node_modules/"));

const filer = spar.map((fil) => ({ fil, text: readFileSync(`${rot}/${fil}`, "utf-8") }));

console.log(`Kontraktsgrinden — bär de upprepade kontrakten samma värde överallt?\n`);
console.log(`Läser ${filer.length} spårade filer ur git (${SJALV} räknar inte sig själv).`);

const utfall = granska(KONTRAKT, filer);
const haller = rapport(utfall);

console.log(`\n${"─".repeat(78)}`);
if (haller) {
  console.log(`ALLA ${KONTRAKT.length} KONTRAKT HÅLLER. Varje kopia bär samma värde och ingen har fallit bort.`);
  console.log(`Kom ihåg vad det INTE bevisar: bara de kontrakt som deklarerats i den här filen`);
  console.log(`är vaktade. Ändras en tröskel ska en fullständig grep fortfarande göras.`);
  process.exit(0);
}
console.log(`KONTRAKTSGRINDEN FÄLLER.`);
console.log(`  Olika värden ⇒ någon ändrade en kopia utan att ta de andra. Rätta ALLA, eller`);
console.log(`  dela kontraktet i två med var sitt namn om skillnaden är avsiktlig.`);
console.log(`  Under golvet ⇒ en kopia är borta eller omskriven. Är det avsiktligt: sänk golvet`);
console.log(`  i scripts/kontraktsgrinden.ts i samma commit, så att borttagningen blir ett beslut.`);
process.exit(1);
