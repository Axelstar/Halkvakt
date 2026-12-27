// Generates engine/vectors/*.json — one scenario per discipline rule (PLAN §1).
// Workflow (documented so future-me does not bless outputs blindly):
//   1. Scenarios are constructed from first principles (positions, speeds, geometry).
//   2. The engine computes the alert log; this script prints an audit table.
//   3. A human (Claude) checks the numbers against hand calculation, THEN freezes.
//   DESIGN RULE (learned from the Swift port): never place an eligibility boundary
//   within ~1 m of an integer-second fix position — sub-cm margins are decided by
//   platform libm rounding, not by engine semantics. Keep margins ≥ 5 m.
//   4. test/engine.test.ts locks the frozen logs + independent invariants forever.
// Regenerate only on a deliberate spec change: node --experimental-strip-types engine/gen-vectors.ts

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { AlertEngine } from "./src/engine.ts";
import type { Fix, Hazard } from "./src/types.ts";

const M_PER_DEG_LAT = 111_320;
const LON0 = 15.0;
const LAT0 = 58.0;

/** Straight due-north drive: 1 Hz fixes, constant speed. Position = metres north of LAT0. */
function northTrace(seconds: number, kmh: number, startNorthM = 0): Fix[] {
  const mps = (kmh * 1000) / 3600;
  const out: Fix[] = [];
  for (let t = 0; t <= seconds; t++) {
    out.push({ t, lon: LON0, lat: LAT0 + (startNorthM + t * mps) / M_PER_DEG_LAT });
  }
  return out;
}
const northOf = (m: number) => LAT0 + m / M_PER_DEG_LAT;
const eastOf = (m: number) => LON0 + m / (M_PER_DEG_LAT * Math.cos((LAT0 * Math.PI) / 180));
/** A1: a stretch along the drive's own road, from fromM to toM north of the start. Until the road test (Skeppsbron 24/11) the
 *  halka vectors drew the stretch as a line ACROSS the road; that is a crossing road, which the road test keeps silent. */
const langsVagen = (fromM: number, toM: number): [number, number][] => [[LON0, northOf(fromM)], [LON0, northOf(toM)]];
/** Straight due-south drive from startNorthM: 1 Hz fixes, constant speed (S, v59). */
function southTrace(seconds: number, kmh: number, startNorthM: number): Fix[] {
  const mps = (kmh * 1000) / 3600;
  const out: Fix[] = [];
  for (let t = 0; t <= seconds; t++) out.push({ t, lon: LON0, lat: LAT0 + (startNorthM - t * mps) / M_PER_DEG_LAT });
  return out;
}
/** S: a small road due north eastM east of the drive, points every 900 m from fromM to toM plus the warning positions that fall
 *  between, in order; warn = those positions' indices, or every point. */
function smavag(id: string, eastM: number, fromM: number, toM: number, warn: number[] | "alla"): Hazard {
  const ys = new Set<number>();
  for (let y = fromM; y <= toM; y += 900) ys.add(y);
  if (warn !== "alla") for (const y of warn) ys.add(y);
  const ordnade = [...ys].sort((a, b) => a - b);
  return {
    id, kind: "smavag",
    points: ordnade.map((y) => [eastOf(eastM), northOf(y)] as [number, number]),
    warn: warn === "alla" ? ordnade.map((_, i) => i) : ordnade.flatMap((y, i) => (warn.includes(y) ? [i] : [])),
  };
}
/** Bridges, the new rule (DECISIONS #1101): a 200 m bridge along a road eastM east of the drive, its middle atM north of the start,
 *  read from `station`. The publisher has decided that it speaks; the engine adds villkor 3–5. */
function bro(id: string, station: string, atM: number, eastM = 0): Hazard {
  const x = eastOf(eastM);
  return { id, kind: "icing_point", lon: x, lat: northOf(atM),
    meta: { surfaceTempC: null, moisture: true, bridge: true, station, lines: [[[x, northOf(atM - 100)], [x, northOf(atM + 100)]]] } };
}
/** A 200 m bridge across the drive at atM: a crossing road (villkor 4). */
function broTvars(id: string, station: string, atM: number): Hazard {
  return { id, kind: "icing_point", lon: LON0, lat: northOf(atM),
    meta: { surfaceTempC: null, moisture: true, bridge: true, station, lines: [[[eastOf(-100), northOf(atM)], [eastOf(100), northOf(atM)]]] } };
}
/** V (docs/TROSKLAR-VILT.md, DECISIONS #1190): a wildlife stretch due north, eastM east of the drive, fromM to toM north of the start. */
const viltstracka = (id: string, road: string, fromM: number, toM: number, eastM = 0): Hazard =>
  ({ id, kind: "viltstracka", road, line: [[eastOf(eastM), northOf(fromM)], [eastOf(eastM), northOf(toM)]] });
/** V: the same drive with the clock on, utc0 at t = 0. */
const medTid = (trace: Fix[], utc0: number): Fix[] => trace.map((f) => ({ ...f, utcS: utc0 + f.t }));
/** V: 26 December 2026. The sun is down at 20.00 UTC and up at 11.00 UTC, and passes −0.833° at 14.14.48 UTC 4.4 km up the drive. */
const KVALL = Date.UTC(2026, 11, 26, 20) / 1000, DAG = Date.UTC(2026, 11, 26, 11) / 1000, SOLNED = Date.UTC(2026, 11, 26, 14, 14, 48) / 1000;
/** V: due east on another road for 45 s, up to the drive's road atM north of the start, then due north on it. */
function svangTrace(seconds: number, kmh: number, atM: number): Fix[] {
  const mps = (kmh * 1000) / 3600;
  return Array.from({ length: seconds + 1 }, (_, t) => (t < 45
    ? { t, lon: eastOf((t - 45) * mps), lat: northOf(atM) } : { t, lon: LON0, lat: northOf(atM + (t - 45) * mps) }));
}
// v05:s kamera B och hela v23 byggdes 13/9 för hand med 111 000 m per latitudgrad (v23 med nio decimaler), inte med
// northOf:s 111 320. De återskapas exakt så: en frusen vektor ändras inte för att generatorn ska se prydligare ut (#195).
const n9 = (m: number) => +(LAT0 + m / 111_000).toFixed(9);

interface Scenario {
  file: string; name: string; description: string;
  hazards: Hazard[]; trace: Fix[];
  updates?: { atT: number; hazards: Hazard[] }[];
}

const scenarios: Scenario[] = [
  {
    file: "v01_camera_simple", name: "Kamera rakt fram",
    description:
      "80 km/h norrut, kamera 3 km fram (bearing 0 = fotar vår riktning). Exakt EN varning ~500 m före. " +
      "RIKTNING 2/9: bearing 180 = kameran tittar söderut ⇒ fotar norrgående = vår riktning.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 180 }],
    trace: northTrace(180, 80),
  },
  {
    file: "v02_camera_behind", name: "Kamera bakom oss",
    description:
      "Kameran passerades innan start. Tystnad. Kamerornas bearing vänd 180° 2/9: Trafikverkets värde är " +
      "riktningen kameran TITTAR, färdriktningen den fotar är motsatt.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(-300), bearing: 180 }],
    trace: northTrace(60, 80),
  },
  {
    file: "v03_camera_side", name: "Kamera på annan väg",
    description:
      "Kamera 2 km öster om vår väg — utanför korridoren. Tystnad. Kamerornas bearing vänd 180° 2/9: " +
      "Trafikverkets värde är riktningen kameran TITTAR, färdriktningen den fotar är motsatt.",
    hazards: [{ id: "cam1", kind: "camera", lon: eastOf(2000), lat: northOf(1500), bearing: 180 }],
    trace: northTrace(120, 80),
  },
  {
    file: "v04_priority_drop", name: "Prioritet: olycka vinner, kamera SLÄPPS",
    description:
      "Olycka 5 km fram + kamera 450 m fram blir kvalificerade samtidigt. Olyckan talar; kameran släpps (köas " +
      "ej) och hinner passeras under 45 s-fönstret. Halksegment vid 2 km talar när fönstret öppnat. Kamerornas " +
      "bearing vänd 180° 2/9: Trafikverkets värde är riktningen kameran TITTAR, färdriktningen den fotar är " +
      "motsatt. UPPDATERAD 13/9 (#127): spärren är nu prioritetsmedveten med 10 s golv. Olyckan talar t=1; " +
      "kameran (lägre prioritet) tystas i 10 s och talar sedan t=11 — den är sann och aktuell. Halksegmentet " +
      "t=61 som förr. VÄGTESTET (Skeppsbron 24/11): sträckan låg som en linje tvärs över vägen 2 000 m fram, alltså en korsande " +
      "väg, som vägtestet tystar. Nu ligger den längs bilens väg från 2 011 m (som v07): samma fix, 655 m i stället för 644.",
    hazards: [
      { id: "acc1", kind: "accident", lon: LON0, lat: northOf(5000) },
      { id: "cam1", kind: "camera", lon: LON0, lat: northOf(450), bearing: 180 },
      { id: "seg1", kind: "slippery_segment", line: langsVagen(2011, 4000), meta: { code: 2, info: ["Is"] } },
    ],
    trace: northTrace(180, 80),
  },
  {
    file: "v05_throttle_floor_10s", name: "Golvet: andra kameran väntar 10 s, kastas inte (#127)",
    description:
      "OMSKRIVEN 13/9 (#127). Två kameror 200 m isär i 80 km/h = 9 s. camA talar t=113. camB kvalificerar t=122 " +
      "(9 s senare, under golvet) och KASTAS den sekunden — men motorn omprövar varje sekund och camB är " +
      "fortfarande kandidat, så vid t=123 (10 s) är golvet passerat och camB talar. Låser TVÅ saker: att golvet " +
      "finns (t=123, inte t=122) och att en kamera aldrig tystas permanent av det — Bengts mätning: minsta " +
      "avstånd 520 m i samma riktning ⇒ 15,6 s vid 120 km/h, alltid över golvet. Bearing 180 = fotar " +
      "norrgående.",
    hazards: [
      { id: "camA", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 180 },
      { id: "camB", kind: "camera", lon: LON0, lat: LAT0 + 3200 / 111_000, bearing: 180 },
    ],
    trace: northTrace(240, 80),
  },
  {
    file: "v06_no_repeat", name: "Ingen repris inom 10 min / 5 km",
    description: "Passera kameran, vänd, passera igen efter ~3 min. Andra passagen: tystnad (kameran saknar riktning så bara repris-regeln skyddar).",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(1000), bearing: null }],
    trace: (() => {
      const up = northTrace(90, 80);            // 0 → 2000 m norr
      const mps = (80 * 1000) / 3600;
      const top = up[up.length - 1].lat;
      const down: Fix[] = [];
      for (let t = 1; t <= 90; t++) {
        down.push({ t: 90 + t, lon: LON0, lat: top - (t * mps) / M_PER_DEG_LAT });
      }
      return [...up, ...down];
    })(),
  },
  {
    file: "v07_segment_halka", name: "Halksegment (A1)",
    description:
      "Klassat halksegment (code 2, Is) börjar 2 011 m fram på bilens väg och fortsätter längs den. Varnar ~30 s före inträde med " +
      "segment-frasen, vid t=61 (655 m; t=60 låg 677 m, förvarningen är 666 m). VÄGTESTET (Skeppsbron 24/11): till dess låg " +
      "sträckan som en linje tvärs över vägen 2 000 m fram — en korsande väg, som vägtestet tystar — och gränsen låg 0,07 m från " +
      "fixen t=60 (5-metersregeln). Nu ligger den längs vägen, 11 m längre fram: samma fix, 655 m i stället för 644.",
    hazards: [{ id: "seg1", kind: "slippery_segment", line: langsVagen(2011, 4000), meta: { code: 2, info: ["Is"] } }],
    trace: northTrace(120, 80),
  },
  {
    file: "v08_icing_point", name: "Isrisk vid mätstation (A2)",
    description: "Station 1,9 km fram: yttemp 0.4 °C + fukt. Varnar med punkt-frasen 'framöver'. (1900 m, inte 2000: designregeln — gränsen får inte tangera en fixposition.)",
    hazards: [{ id: "wx1", kind: "icing_point", lon: LON0, lat: northOf(1900), meta: { surfaceTempC: 0.4, moisture: true } }],
    trace: northTrace(120, 80),
  },
  {
    file: "v09_icing_warm", name: "Varm station = tystnad",
    description: "Samma station men yttemp 4 °C. Ingen isrisk, inget ljud.",
    hazards: [{ id: "wx1", kind: "icing_point", lon: LON0, lat: northOf(2000), meta: { surfaceTempC: 4.0, moisture: true } }],
    trace: northTrace(120, 80),
  },
  {
    file: "v10_accident_distance", name: "Olycka med avstånd i klartext",
    description: "Olycka 8 km fram. Talar direkt: 'Olycka rapporterad 8 kilometer framför dig.'",
    hazards: [{ id: "acc1", kind: "accident", lon: LON0, lat: northOf(8000) }],
    trace: northTrace(60, 80),
  },
  {
    file: "v11_silent_drive", name: "TYSTNADEN — viktigaste vektorn",
    description:
      "Faror finns i världen men inte i vår korridor (20 km bort, bakom, avsides, varm station). En hel körning " +
      "utan ett enda ljud. Kamerornas bearing vänd 180° 2/9: Trafikverkets värde är riktningen kameran TITTAR, " +
      "färdriktningen den fotar är motsatt.",
    hazards: [
      { id: "cam_far", kind: "camera", lon: LON0, lat: northOf(20_000), bearing: 180 },
      { id: "acc_far", kind: "accident", lon: LON0, lat: northOf(15_000) },
      { id: "cam_side", kind: "camera", lon: eastOf(3000), lat: northOf(1000), bearing: 180 },
      { id: "wx_warm", kind: "icing_point", lon: LON0, lat: northOf(800), meta: { surfaceTempC: 12, moisture: false } },
      // Along the road since the road test (Skeppsbron 24/11), so that the words keep them silent and not the geometry.
      { id: "seg_normal", kind: "slippery_segment", line: langsVagen(600, 800), meta: { code: 1, info: ["Våt"] } },
      { id: "seg_flackvis", kind: "slippery_segment", line: langsVagen(900, 1100), meta: { code: 1, info: ["fläckvis Våt", "fläckvis Torrt"] } },
    ],
    trace: northTrace(120, 80),
  },
  {
    file: "v12_stationary_jitter", name: "Parkerad med GPS-brus",
    description:
      "Stillastående; positionen hoppar ±3 m men telefonens dopplerfart är ~0 (KONTRAKT: appen skickar alltid " +
      "med speedKmh när den finns — härledd fart ur jitter kan se ut som 20 km/h). Kamera 100 m bort. " +
      "Fartspärren håller tyst. Kamerornas bearing vänd 180° 2/9: Trafikverkets värde är riktningen kameran " +
      "TITTAR, färdriktningen den fotar är motsatt.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(100), bearing: 180 }],
    trace: Array.from({ length: 61 }, (_, t) => ({
      t, lon: LON0 + ((t % 3) - 1) * 0.00003, lat: LAT0 + ((t % 2) - 0.5) * 0.00005,
      speedKmh: t % 3, // 0–2 km/h — vad en parkerad telefon faktiskt rapporterar
    })),
  },
  {
    file: "v13_wildlife_beats_camera", name: "Vilt slår kamera i prioritet",
    description:
      "Aktiv viltzon 600 m fram + kamera 480 m fram, kvalificerade samtidigt. Viltet talar; kameran släpps och " +
      "passeras. EN varning. Kamerans bearing 180 = tittar söderut ⇒ fotar vår norrgående riktning " +
      "(riktningsvändningen 2/9). UPPDATERAD 13/9 (#127): viltet talar t=1; kameran tystas 10 s (lägre " +
      "prioritet) och talar t=11. Två varningar nu, båda sanna — en andra, annan, aktuell varning får plats.",
    hazards: [
      { id: "wild1", kind: "wildlife", lon: LON0, lat: northOf(600), meta: { active: true } },
      { id: "cam1", kind: "camera", lon: LON0, lat: northOf(480), bearing: 180 },
    ],
    trace: northTrace(120, 80),
  },
  {
    file: "v14_snapshot_swap", name: "Databyte mitt i körning — minnet överlever (#9)",
    description:
      "cam1 500 m fram fyrar t=1. Vid t=20 byts snapshoten (samma cam1 + ny cam2 2511 m fram). Minnet MÅSTE " +
      "överleva bytet: cam1 får inte upprepas (repris-reglerna gäller via fired-kartan), cam2 fyrar först inom " +
      "500 m vid t=91. En motor som byggs om vid bytet fyrar cam1 igen vid t=20 — exakt det felet den här " +
      "vektorn dödar. (2511, inte 2500: designregeln om gränsmarginal.). Kamerornas bearing vänd 180° 2/9: " +
      "Trafikverkets värde är riktningen kameran TITTAR, färdriktningen den fotar är motsatt.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(500), bearing: 180 }],
    updates: [{
      atT: 20,
      hazards: [
        { id: "cam1", kind: "camera", lon: LON0, lat: northOf(500), bearing: 180 },
        { id: "cam2", kind: "camera", lon: LON0, lat: northOf(2511), bearing: 180 },
      ],
    }],
    trace: northTrace(120, 80),
  },
  // ---- Olyckslyftet (#28, DECISIONS #28). Boundary placement follows the design rule
  // above: the accident sits at 11 019 m so that neither the 10 km horizon nor the 2 km
  // reminder line falls within ~1 m of an integer-second fix (margins here are ~13 m).
  {
    file: "v15_accident_serious_twostep", name: "Allvarlig olycka: tidigt rop + påminnelse",
    description:
      "90 km/h norrut, allvarlig olycka (severity 5, Mycket stor påverkan) 11 019 m fram med röjningstid 14:20. " +
      "Två repliker: det tidiga ropet när 10 km-horisonten passeras (bär omvägsbeslutet) och påminnelsen " +
      "innanför 2 km (bär bara farten). Samma hazardId, två varningsplatser. Vägnummer E4 i rösten (2/9).",
    hazards: [{ id: "acc1", kind: "accident", lon: LON0, lat: northOf(11_019), meta: { severityCode: 5, endTimeLocal: "14:20", road: "E4" } }],
    trace: northTrace(380, 90),
  },
  {
    file: "v16_accident_serious_late_join", name: "Allvarlig olycka: påhoppad innanför 2 km",
    description:
      "Föraren svänger ut 1 900 m före en allvarlig olycka och hörde aldrig det tidiga ropet. Påminnelsetexten " +
      "vore ofullständig här, så nära-platsen talar late-repliken i stället: samma fakta, utan " +
      "överväg-annan-väg — det finns ingen avfart kvar att ta. Vägnummer E4 i rösten (2/9).",
    hazards: [{ id: "acc1", kind: "accident", lon: LON0, lat: northOf(1900), meta: { severityCode: 5, road: "E4" } }],
    trace: northTrace(60, 90),
  },
  {
    file: "v17_accident_mild_unchanged", name: "Olycka under tröskeln: oförändrad, talar EN gång",
    description:
      "Samma geometri som v15 men severity 4 (Stor påverkan) — precis UNDER tröskeln 5. Tröskeln är ett " +
      "ägarbeslut (DECISIONS #30a): vid 4 blev tvåsteget normalfallet för två tredjedelar av alla olyckor. Den " +
      "här vektorn låser att 4 ger gamla repliken, en gång. Vägnummer 25 i rösten (2/9).",
    hazards: [{ id: "acc1", kind: "accident", lon: LON0, lat: northOf(11_019), meta: { severityCode: 4, road: "25" } }],
    trace: northTrace(380, 90),
  },
  {
    file: "v18_bridge_near_freezing", name: "Bro nära frysande station (#38, A2-bro)",
    description:
      "Bro 1,9 km fram. Närmaste station: yttemp +2,5 °C + fukt. Vägen själv skulle tiga (tröskel +1), men " +
      "brobanan fryser först — tröskel +3 ⇒ varnar med bro-frasen. Samma trace som v08.",
    hazards: [{ id: "bro1", kind: "icing_point", lon: LON0, lat: northOf(1900), meta: { surfaceTempC: 2.5, moisture: true, bridge: true } }],
    trace: northTrace(120, 80),
  },
  {
    file: "v19_bridge_warm_silent", name: "Bro vid varm station — tyst (#38)",
    description:
      "Samma bro, station +4,0 °C + fukt. Över brotröskeln +3 ⇒ tystnad. Låser att broregeln inte är 'alltid " +
      "varna vid bro'.",
    hazards: [{ id: "bro1", kind: "icing_point", lon: LON0, lat: northOf(1900), meta: { surfaceTempC: 4, moisture: true, bridge: true } }],
    trace: northTrace(120, 80),
  },
  {
    file: "v20_camera_opposite_silent", name: "Kamera i motsatt riktning — tyst (Bengt, E4 1/9)",
    description:
      "80 km/h norrut (kurs 0°), kamera 3 km fram men bearing 175° — den bevakar MÖTANDE trafik. Ska vara HELT " +
      "tyst. Låser toleransen: med det gamla värdet 100° (fönster 200°) släpptes mötande kameror igenom så fort " +
      "vägen svängde; 60° stänger dem ute. Mätt på publicerad data: 382 av 388 kamerapar inom 300 m pekar isär " +
      ">135°. RIKTNING 2/9: bearing 0 = kameran tittar norrut ⇒ fotar SÖDERgående = mötande.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 0 }],
    trace: northTrace(180, 80),
  },
  {
    file: "v21_camera_curve_still_speaks", name: "Kamera i egen riktning trots kurva — varnar (Bengt 1/9)",
    description:
      "Samma resa, kamera bearing 40° medan vi kör kurs 0°. Vägen svänger — kameran bevakar VÅR riktning och " +
      "ska varna. Låser att 60° inte blev för snävt: en kamera 40° från vår kurs måste fortfarande höras. " +
      "RIKTNING 2/9: bearing 220 ⇒ fotar färdriktning 40°, inom 60° från vår kurs 0°.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 220 }],
    trace: northTrace(180, 80),
  },
  {
    file: "v22_accident_no_road", name: "Olycka utan vägnummer — frasen oförändrad (2/9)",
    description:
      "Samma olycka men Trafikverket saknar vägnummer. Låser att rösten inte säger 'på null' eller tappar " +
      "meningen: utan väg är frasen exakt som före 2/9.",
    hazards: [{ id: "acc1", kind: "accident", lon: LON0, lat: northOf(8000) }],
    trace: northTrace(60, 80),
  },
  {
    file: "v23_sequence_ice_after_camera", name: "Sekvensfallet: is efter kamera, spärren får inte tysta isen (#127)",
    description:
      "Bengts fynd 13/9. 50 km/h norrut. Fartkamera 3 000 m fram, ishalka 200 m bakom kameran. Kameran " +
      "kvalificerar först (cameraTriggerM 500 fast), isen 283 m senare (leadM 417). Med den gamla " +
      "prioritetsblinda 45-sekundersspärren talade kameran, isen kastades (20 s < 45) och när spärren öppnade " +
      "var föraren 75 m från isen: 30 s framförhållning blev 5. Rätt: isen har HÖGRE prioritet än det som " +
      "senast sades, så spärren får inte kasta den. Kameran först, isen strax efter, båda sanna. Låser att " +
      "spärren är prioritetsmedveten och att golvet (10 s) inte hindrar en högre fara.",
    hazards: [
      { id: "cam1", kind: "camera", lon: LON0, lat: n9(3000), bearing: 180 },
      { id: "is1", kind: "icing_point", lon: LON0, lat: n9(3200), meta: { surfaceTempC: -1, moisture: true } },
    ],
    trace: Array.from({ length: 300 }, (_, t) => ({ t, lon: LON0, lat: n9(t * ((50 * 1000) / 3600)) })),
  },
  {
    file: "v24_vinterord_kod1", name: "Vinterord på kod 1 — sammansättningarna talar, motåtgärderna tiger",
    description:
      "Sju kod 1-segment (Trafikverket: Normalt), var och ett med ett ConditionInfo-ord, 1 km isär så varken " +
      "spärren eller reprisregeln griper in. S8 (#52 före #45): 'Packad snö' på kod 1 MÅSTE larma. Kort #97 " +
      "(Bengt 16/9): 'Rimfrost', 'Nysnö', 'Halkrisk' och 'Halt' tystnade av ordbörjansregeln och ska tala. " +
      "'Halkbekämpning' är en motåtgärd och 'fläckvis Våt' augustis falsklarm — båda tiger. Avstånden är " +
      "förskjutna 11 m: på jämna kilometer låg gränsen 0,65 m från en fix (5-metersregeln), nu 10,3 m. VÄGTESTET (Skeppsbron " +
      "24/11): varje sträcka låg som en linje tvärs över vägen; nu ligger den 300 m längs bilens väg från samma avstånd (700 m " +
      "till nästa, över halkzonens 500 m), så att orden och inte geometrin avgör. Samma varningar vid samma fixar.",
    hazards: ([
      ["w1_packad_sno", "Packad snö", 2011], ["w2_rimfrost", "Rimfrost", 3011], ["w3_halkbekampning", "Halkbekämpning", 4011],
      ["w4_nysno", "Nysnö", 5011], ["w5_flackvis", "fläckvis Våt", 6011], ["w6_halkrisk", "Halkrisk", 7011], ["w7_halt", "Halt", 8011],
    ] as [string, string, number][]).map(([id, info, m]): Hazard => ({
      id, kind: "slippery_segment", line: langsVagen(m, m + 300), meta: { code: 1, info: [info] },
    })),
    trace: northTrace(380, 80),
  },
  {
    file: "v25_accident_serious_slow_approach", name: "Allvarlig olycka i låg fart — exakt två repliker (#211)",
    description:
      "Genomlysningen 20/9: under ~48 km/h tar de 8 km mellan horisonterna mer än 600 s, så reprisregeln (600 s OCH " +
      "5 km) hann återarma det tidiga ropet medan mer än 2 km återstod — 'Överväg annan väg' sades TVÅ gånger före " +
      "påminnelsen, tre repliker mot DECISIONS #28:s två. Nu är det tidiga ropet engångs per fara. 44,5 km/h " +
      "(12,36 m/s) och olyckan 10 945 m fram (severity 5): de enda värdena i 30–47 km/h där BÅDA horisonterna får " +
      "≥ 5 m marginal till närmaste fix (5-metersregeln, uppmätt med motorns haversine 20/9): 10 km-horisonten " +
      "6,7 m före / 5,7 m efter fixen t=76, 2 km-horisonten 5,7 / 6,7 m kring t=724. Exakt två: t=76 tidigt, t=724 " +
      "påminnelse. Motorn före fixen gav tre — det tidiga ropet igen vid t=676 med ~2 590 m kvar.",
    hazards: [{ id: "acc1", kind: "accident", lon: LON0, lat: northOf(10_945), meta: { severityCode: 5, road: "E6" } }],
    trace: northTrace(760, 44.5),
  },
  {
    file: "v26_accident_road_null", name: "Olycka med road: null — rösten säger ingen väg (#210)",
    description:
      "Publiceraren skriver `road: null` när Trafikverket saknar vägnummer (38 av 732 olyckor på 30 dygn, 20/9). v22 " +
      "låser bara FRÅNVARANDE road; den här låser JSON-null i alla tre vektorläsarna och motorerna: severity 5 så " +
      "det är det tidiga ropet som prövas — exakt den replik som sade 'på väg <null>' i iOS-appen.",
    hazards: [{ id: "acc1", kind: "accident", lon: LON0, lat: northOf(8000), meta: { severityCode: 5, road: null } }],
    trace: northTrace(60, 80),
  },
  {
    file: "v27_priority_breakthrough", name: "Prioritetsgenombrottet: is 6 s efter kamera talar ändå (#127)",
    description:
      "Genomlysningen 20/9: minsta avstånd mellan två varningar i sviten var exakt 10 s, så grenen 'viktigare släpps " +
      "igenom spärren' kördes aldrig (v23:s is kom 20 s efter kameran). 80 km/h norrut = 22,2 m/s. Kamera 3 000 m " +
      "(bearing 180 = fotar vår riktning) kvalificerar vid 500 m: t=113. Isstation 3 300 m, leadM 667 m ⇒ " +
      "kvalificerar när 2 633 m passerats: t=119 (marginal 11 m åt båda hållen), 6 s efter kameran. Is är viktigare " +
      "än kamera, så spärren får inte kasta den: två varningar 6 s isär. Ett motorfel som gör spärren blind igen " +
      "ger isen först t=123.",
    hazards: [
      { id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 180 },
      { id: "is1", kind: "icing_point", lon: LON0, lat: northOf(3300), meta: { surfaceTempC: -1, moisture: true } },
    ],
    trace: northTrace(180, 80),
  },
  // ── Trösklarna (kort #212, genomlysningen 20/9): känslighetsanalysen visade att korridorvinkeln kunde vara
  // 5°–90°, reprisavståndet 0–50 000 m, bäringstoleransen 60°–150°, lägsta farten 5–50 och kortaste förvarningen
  // 0–400 m utan att en enda vektor reagerade. Varje par nedan låser ett värde från båda hållen; marginalerna
  // är uppmätta med scripts/matningar/vektorkanslighet-2026-09-20.ts, inte valda.
  {
    file: "v28_corridor_33deg_speaks", name: "Korridoren: 33° från kursen är framför oss (#212)",
    description:
      "80 km/h norrut. Olycka 3 000 m fram och 1 948 m österut = bäring 33,0° vid start, 33,2° vid t=1 — innanför " +
      "korridorens 35°. Talar t=1. Bäringen växer sedan (39,8° vid t=30) men olyckan är redan sagd. Låser " +
      "korridorhalvvinkeln underifrån: under 33,2° blir vektorn tyst.",
    hazards: [{ id: "acc1", kind: "accident", lon: eastOf(1948), lat: northOf(3000) }],
    trace: northTrace(60, 80),
  },
  {
    file: "v29_corridor_37deg_silent", name: "Korridoren: 37° från kursen är INTE framför oss (#212)",
    description:
      "Samma resa, olyckan 2 261 m österut = bäring 37,0° vid start, 37,2° vid t=1 — utanför 35°, och bäringen " +
      "växer bara när vi kör förbi. Helt tyst. Låser korridoren ovanifrån: från 37,2° skulle den tala.",
    hazards: [{ id: "acc1", kind: "accident", lon: eastOf(2261), lat: northOf(3000) }],
    trace: northTrace(120, 80),
  },
  {
    file: "v30_repeat_needs_5km", name: "Reprisregeln: 10 minuter räcker inte, 5 km krävs också (#212)",
    description:
      "Kamera utan riktning 1 000 m norrut (bara reprisregeln skyddar, som v06). 80 km/h norr till 2 000 m, " +
      "STÅR STILL 600 s (fart 0 — inget utvärderas, klockan går, vägmätaren står), söder till 0, norr till 2 000, " +
      "söder till 0. Kameran talar t=23. Söderut t≈713: 690 s har gått men bara 2 000 m körts ⇒ tyst. Norrut " +
      "t≈803: 4 000 m ⇒ tyst. Söderut t≈893: 6 000 m OCH 870 s ⇒ talar igen. Låser reprisavståndet mellan " +
      "4 000 och 6 000 m; v06 låste bara att 3 minuter/4 km är tyst.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(1000), bearing: null }],
    trace: (() => {
      const mps = (80 * 1000) / 3600;
      const out: Fix[] = [];
      let t = 0;
      const leg = (fromM: number, toM: number) => {
        const n = Math.round(Math.abs(toM - fromM) / mps);
        for (let k = 1; k <= n; k++) out.push({ t: ++t, lon: LON0, lat: northOf(fromM + ((toM - fromM) * k) / n) });
      };
      out.push({ t: 0, lon: LON0, lat: northOf(0) });
      leg(0, 2000);
      const stopLat = out[out.length - 1].lat;
      for (let k = 0; k < 600; k++) out.push({ t: ++t, lon: LON0, lat: stopLat, speedKmh: 0 });
      leg(2000, 0); leg(0, 2000); leg(2000, 0);
      return out;
    })(),
  },
  {
    file: "v31_repeat_needs_10min", name: "Reprisregeln: 5 km räcker inte, 10 minuter krävs också (#212)",
    description:
      "Samma kamera (1 017 m, utan riktning), 120 km/h fram och tillbaka över 4 km, sex vändor. Talar t=16. Sedan " +
      "passeras kameran var 120:e sekund med tusentals meter på mätaren, men tyst tills 600 s gått: t≈195 (179 s), " +
      "t≈256, t≈435, t≈496 tysta; t≈675 (659 s, 21 km körda) talar. Låser reprisTIDEN mellan 496 och 659 s.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(1017), bearing: null }],
    trace: (() => {
      const mps = (120 * 1000) / 3600;
      const out: Fix[] = [{ t: 0, lon: LON0, lat: northOf(0) }];
      let t = 0;
      const leg = (fromM: number, toM: number) => {
        const n = Math.round(Math.abs(toM - fromM) / mps);
        for (let k = 1; k <= n; k++) out.push({ t: ++t, lon: LON0, lat: northOf(fromM + ((toM - fromM) * k) / n) });
      };
      for (let i = 0; i < 3; i++) { leg(0, 4000); leg(4000, 0); }
      return out;
    })(),
  },
  {
    file: "v32_camera_bearing_55deg_speaks", name: "Bäringstoleransen: 55° från kursen bevakar oss (#212)",
    description:
      "Som v21 men kameran bevakar färdriktning 55° (bearing 235 ⇒ fotar 55°). Inom 60° ⇒ talar t=113. v21:s " +
      "40° låg 20° från gränsen; det här låser toleransen underifrån med 5° marginal.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 235 }],
    trace: northTrace(180, 80),
  },
  {
    file: "v33_camera_bearing_65deg_silent", name: "Bäringstoleransen: 65° från kursen är en annan väg (#212)",
    description:
      "Kameran bevakar färdriktning 65° (bearing 245). Utanför 60° ⇒ tyst hela resan. v20:s 175° låg 115° från " +
      "gränsen — det förkastade 100° passerade. Låser toleransen ovanifrån med 5° marginal.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 245 }],
    trace: northTrace(180, 80),
  },
  {
    file: "v34_min_speed_14_silent", name: "Fartspärren: 14 km/h utvärderas inte (#212)",
    description:
      "Telefonen rapporterar 14 km/h och kurs 0 (KONTRAKT: speedKmh skickas alltid när den finns). Kamera 300 m " +
      "rakt fram. Under 15 ⇒ tyst. v12 låste bara 0–2 km/h.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(300), bearing: 180 }],
    trace: Array.from({ length: 61 }, (_, t) => ({ t, lon: LON0, lat: northOf(t * (14 * 1000) / 3600), speedKmh: 14, headingDeg: 0 })),
  },
  {
    file: "v35_min_speed_16_speaks", name: "Fartspärren: 16 km/h utvärderas (#212)",
    description: "Samma som v34 i 16 km/h. Över 15 ⇒ kameran talar t=0. Låser lägsta farten mellan 14 och 16.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(300), bearing: 180 }],
    trace: Array.from({ length: 61 }, (_, t) => ({ t, lon: LON0, lat: northOf(t * (16 * 1000) / 3600), speedKmh: 16, headingDeg: 0 })),
  },
  {
    file: "v76_ej_bil_fart_165_tiger", name: "Ej bil: 165 km/h utvärderas inte",
    description:
      "Telefonen rapporterar 165 km/h och kurs 0. Kamera 1 500 m rakt fram, och bilen passerar den. Över 160 ⇒ tyst: " +
      "så fort kör ingen bil på en svensk väg (högsta gränsen är 120), men ett snabbtåg och ett flygplan gör det.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(1500), bearing: 180 }],
    trace: Array.from({ length: 61 }, (_, t) => ({ t, lon: LON0, lat: northOf(t * (165 * 1000) / 3600), speedKmh: 165, headingDeg: 0 })),
  },
  {
    file: "v77_ej_bil_fart_155_talar", name: "Ej bil: 155 km/h utvärderas",
    description:
      "Samma som v76 i 155 km/h. Under 160 ⇒ kameran talar t=24 vid 466 m (t=23 låg 509 m — marginal 9,2 m före / " +
      "33,9 m efter gränsen 500 m, uppmätt). Låser högsta farten mellan 155 och 165.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(1500), bearing: 180 }],
    trace: Array.from({ length: 61 }, (_, t) => ({ t, lon: LON0, lat: northOf(t * (155 * 1000) / 3600), speedKmh: 155, headingDeg: 0 })),
  },
  {
    file: "v78_ej_bil_flygfart_utan_fartvarde_tiger", name: "Ej bil: flygfart utan fartvärde tiger",
    description:
      "250 km/h norrut (ett trafikflygplans fart vid start och landning) UTAN fartvärde, kurs och höjd från telefonen: " +
      "motorn räknar farten ur två fixar (69,4 m/s ⇒ 250 km/h, 90 över gränsen). Kamera 1 500 m och isstation 4 000 m " +
      "rakt fram, båda passeras. Tyst hela vägen: gränsen gäller också den uträknade farten.",
    hazards: [
      { id: "cam1", kind: "camera", lon: LON0, lat: northOf(1500), bearing: 180 },
      { id: "wx1", kind: "icing_point", lon: LON0, lat: northOf(4000), meta: { surfaceTempC: -1, moisture: true } },
    ],
    trace: northTrace(90, 250),
  },
  {
    file: "v79_ej_bil_hojd_1600_tiger", name: "Ej bil: 1 600 m över havet utvärderas inte",
    description:
      "v01:s körning (80 km/h, kamera 3 km fram) med höjden 1 600 m i varje fix. Över 1 500 m ⇒ tyst: Sveriges högsta " +
      "allmänna väg ligger under 1 000 m. Farten är en bils, så det är höjden ensam som tystar.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 180 }],
    trace: northTrace(180, 80).map((f) => ({ ...f, altitudeM: 1600 })),
  },
  {
    file: "v80_ej_bil_hojd_1400_talar", name: "Ej bil: 1 400 m över havet utvärderas",
    description:
      "Samma som v79 på 1 400 m. Under 1 500 ⇒ kameran talar som i v01: t=113 vid 488 m (t=112 låg 511 m — marginal " +
      "10,5 m före / 11,7 m efter gränsen 500 m, uppmätt). Låser högsta höjden mellan " +
      "1 400 och 1 600. En fix utan höjd utvärderas alltid: det är alla andra vektorer.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 180 }],
    trace: northTrace(180, 80).map((f) => ({ ...f, altitudeM: 1400 })),
  },
  {
    file: "v84_gps_noggrannhet_65_tiger", name: "GPS-kvalitet: 65 m noggrannhet utvärderas inte",
    description:
      "v01:s körning (80 km/h, kamera 3 km fram) där varje fix bär noggrannheten 65 m — det värde en iPhone anger för ett " +
      "läge ur wifi. Sämre än 50 m ⇒ tyst hela vägen: läget är inte en bils GPS-läge.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 180 }],
    trace: northTrace(180, 80).map((f) => ({ ...f, accuracyM: 65 })),
  },
  {
    file: "v85_gps_noggrannhet_40_talar", name: "GPS-kvalitet: 40 m noggrannhet utvärderas",
    description:
      "Samma som v84 med 40 m. Bättre än 50 ⇒ kameran talar som i v01: t=113 vid 488 m (t=112 låg 511 m — marginal " +
      "10,5 m före / 11,7 m efter gränsen 500 m, uppmätt). Låser gränsen mellan 40 och 65. En fix utan noggrannhet " +
      "utvärderas alltid: det är alla andra vektorer.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 180 }],
    trace: northTrace(180, 80).map((f) => ({ ...f, accuracyM: 40 })),
  },
  {
    file: "v86_gps_daligt_lage_lamnar_inget_spar", name: "GPS-kvalitet: ett dåligt läge lämnar inget spår i motorn",
    description:
      "v01:s körning med 10 m noggrannhet, utom fixen t=112: den ligger 600 m österut med 300 m noggrannhet (ett läge ur " +
      "mobilmasten mitt i körningen). Fixen kastas innan motorn rör sitt minne, så t=113 räknar fart och kurs ur t=111 " +
      "(44,4 m på 2 s ⇒ 80 km/h, kurs 0) och kameran talar t=113 vid 488 m, som i v01. Hade det dåliga läget fått bli " +
      "förra fixen hade t=113 räknat 600 m på en sekund, rakt västerut.",
    hazards: [{ id: "cam1", kind: "camera", lon: LON0, lat: northOf(3000), bearing: 180 }],
    trace: northTrace(180, 80).map((f) => (f.t === 112 ? { ...f, lon: eastOf(600), accuracyM: 300 } : { ...f, accuracyM: 10 })),
  },
  {
    file: "v87_gps_hopp_inomhus_halka_tiger", name: "GPS-kvalitet: hopp inomhus väcker ingen halkvarning",
    description:
      "Telefonen ligger stilla inomhus. Lägena kommer ur wifi var femte sekund, utan fart och kurs, med 65 m noggrannhet, " +
      "och hoppar 150 m norrut och tillbaka. Motorn hade räknat hoppet som 108 km/h rakt norrut, och isstationen ligger " +
      "400 m norr om telefonen: utan noggrannheten i fixen talar halkvarningen t=5 vid 250 m (uppmätt med fältet " +
      "borttaget). Med den ⇒ tyst.",
    hazards: [{ id: "wx1", kind: "icing_point", lon: LON0, lat: northOf(400), meta: { surfaceTempC: -1, moisture: true } }],
    trace: Array.from({ length: 13 }, (_, i) => ({ t: i * 5, lon: LON0, lat: northOf(i % 2 === 1 ? 150 : 0), accuracyM: 65 })),
  },
  {
    file: "v36_lead_min_400m", name: "Kortaste förvarningen: 400 m även i låg fart (#212)",
    description:
      "40 km/h (11,1 m/s ⇒ 30 s = 333 m) mot isstation 1 017 m fram. Förvarningen klampas till golvet 400 m: " +
      "talar t=56 vid 394 m (marginal 5,4 m före / 5,7 m efter fixen, uppmätt). Med golvet 333 eller lägre " +
      "hade den talat t=62; med golvet 411 eller högre t=55. Låser leadMinM.",
    hazards: [{ id: "wx1", kind: "icing_point", lon: LON0, lat: northOf(1017), meta: { surfaceTempC: -1, moisture: true } }],
    trace: northTrace(120, 40),
  },
  {
    file: "v37_djur_trafikverket", name: "Djur på vägen (Trafikverket): framför talar, bakom tiger (#318)",
    description:
      "Två djur ur live.json:s nyckel `djur` (DECISIONS #318), 80 km/h norrut. djur:A1 1 500 m fram talar när det " +
      "kommer inom förvarningen 667 m (30 s): t=38 vid 656 m (t=37 låg 678 m — marginal 11 m åt båda håll). " +
      "Texten säger djuret i rapporten: \"Älg vid vägen framöver.\" (#1190; punktkälla ⇒ \"framöver\"). djur:A2 300 m BAKOM bilen " +
      "tiger hela vägen — ett djur man redan passerat är ingen varning.",
    hazards: [
      { id: "djur:A1", kind: "wildlife", lon: LON0, lat: northOf(1500), meta: { art: "älg" } },
      { id: "djur:A2", kind: "wildlife", lon: LON0, lat: northOf(-300), meta: { art: "ren" } },
    ],
    trace: northTrace(120, 80),
  },
  // S3 — EFTERHALKAN SOM MÄRKT BETA (DECISIONS #222, #524, TROSKLAR-KOMBINATIONEN §7). Samma station och trace som v08, så
  // tidpunkten (t=56 vid 655 m) och marginalen är v08:s. Värdena ligger långt från gränserna (+1…+3 °C, fall ≥ 0,8, regn ≤ 2 h)
  // så att ingen port kan välja annorlunda på avrundning.
  {
    file: "v38_efterhalka_beta_speaks", name: "Efterhalkan som beta: regn och snabbt fall talar (S3)",
    description:
      "Station 1,9 km fram: ytan +2,0 °C utan fukt — dagens regel tiger. Men regnet slutade för 0,5 h sedan och ytan har " +
      "fallit 1,0 °C på 30 minuter, så betan talar som v08 (t=56) med 'Halkvakt tror: frysrisk framöver.' och beta=true.",
    hazards: [{ id: "wx1", kind: "icing_point", lon: LON0, lat: northOf(1900), meta: { surfaceTempC: 2.0, moisture: false, rainH: 0.5, fall30C: 1.0 } }],
    trace: northTrace(120, 80),
  },
  {
    file: "v39_efterhalka_no_rain_silent", name: "Efterhalkan: inget regn de senaste 2 timmarna — tyst",
    description: "Samma station och fall som v38, men regnet slutade för 3,5 h sedan. Utanför N = 2 h ⇒ tystnad.",
    hazards: [{ id: "wx1", kind: "icing_point", lon: LON0, lat: northOf(1900), meta: { surfaceTempC: 2.0, moisture: false, rainH: 3.5, fall30C: 1.0 } }],
    trace: northTrace(120, 80),
  },
  {
    file: "v40_efterhalka_slow_fall_silent", name: "Efterhalkan: för långsamt fall — tyst",
    description: "Samma station och regn som v38, men ytan har bara fallit 0,4 °C på 30 minuter. Under 0,8 ⇒ tystnad.",
    hazards: [{ id: "wx1", kind: "icing_point", lon: LON0, lat: northOf(1900), meta: { surfaceTempC: 2.0, moisture: false, rainH: 0.5, fall30C: 0.4 } }],
    trace: northTrace(120, 80),
  },
  {
    file: "v41_efterhalka_standard_first", name: "Frysrisken före betan: fukt under +1 talar med dagens fras",
    description:
      "Ytan +0,4 °C med fukt, regn för 0,5 h sedan och fall 1,0 °C. Dagens regel gäller och går först: dagens fras " +
      "'Isrisk framöver …' utan beta — betan tar bara det dagens regel tiger om.",
    hazards: [{ id: "wx1", kind: "icing_point", lon: LON0, lat: northOf(1900), meta: { surfaceTempC: 0.4, moisture: true, rainH: 0.5, fall30C: 1.0 } }],
    trace: northTrace(120, 80),
  },
  // K — KANDIDATENS BETAVARNING (DECISIONS #562, #576, #577). Regeln bor i databasen; motorn får bara de varnande punkterna per
  // sträcka och lägger korridoren och förvarningen på dem som på ett segment. Sist i prioriteten. 80 km/h ger förvarningen
  // 667 m; punkten 1 500 m fram kommer inom den vid t=38 (655 m; t=37 låg 677 m — marginal 10 m åt båda håll, som v37).
  {
    file: "v42_kandidat_en_gang_per_stracka", name: "Kandidaten talar en gång per sträcka, inte per punkt (K)",
    description:
      "Sträckan S1 har tre varnande punkter 1 500, 3 500 och 5 500 m fram; S2 en punkt 4 500 m fram; S0 en punkt 300 m BAKOM. " +
      "S1 talar vid t=38 med 'Halkvakt tror: halka framöver.' och beta=true, och dess två senare punkter tiger — samma " +
      "sträcka, upprepningsregeln (10 min och 5 km) gäller sträckan. S2 är en ny sträcka; dess punkt kommer inom " +
      "förvarningen vid t=173, 135 s efter S1, och tiger under taket (en kandidat per 10 min, DECISIONS #606). S0 bakom tiger.",
    hazards: [
      { id: "kand:S1", kind: "kandidat", points: [[LON0, northOf(1500)], [LON0, northOf(3500)], [LON0, northOf(5500)]] },
      { id: "kand:S2", kind: "kandidat", points: [[LON0, northOf(4500)]] },
      { id: "kand:S0", kind: "kandidat", points: [[LON0, northOf(-300)]] },
    ],
    trace: northTrace(300, 80),
  },
  {
    file: "v43_kandidat_viker_for_kameran", name: "Kandidaten viker: kameran talade nyss, kandidaten väntar spärren ut (K)",
    description:
      "Kameran 1 310 m fram talar vid t=37 (487 m; t=36 låg 509 m). Kandidatens punkt 1 500 m fram kommer inom förvarningen " +
      "vid t=38, men inom 10 s efter kameran och lägre i prioriteten ⇒ kastad. När spärren släpper (t=47) är punkten fortfarande " +
      "framför och kandidaten talar.",
    hazards: [
      { id: "cam1", kind: "camera", lon: LON0, lat: northOf(1310), bearing: 180 },
      { id: "kand:S1", kind: "kandidat", points: [[LON0, northOf(1500)]] },
    ],
    trace: northTrace(120, 80),
  },
  {
    file: "v44_kandidat_tystar_aldrig_kameran", name: "Kandidaten tystar aldrig en annan varning: kameran talar 3 s efter (K)",
    description:
      "Kandidatens punkt 1 500 m fram talar vid t=38. Kameran 1 400 m fram kommer inom 500 m vid t=41 (488 m; t=40 låg 510 m) — " +
      "inom 10 s efter kandidaten, men kameran är viktigare och talar direkt. Hade kandidaten legat över kameran hade kameran " +
      "kastats och talat först vid t=48. Det är skälet till platsen sist: ingen annan varning ändras av kandidaten.",
    hazards: [
      { id: "kand:S1", kind: "kandidat", points: [[LON0, northOf(1500)]] },
      { id: "cam1", kind: "camera", lon: LON0, lat: northOf(1400), bearing: 180 },
    ],
    trace: northTrace(120, 80),
  },
  // (c), DECISIONS #581 (Bengt 16/10: "bygg c"): kandidaten tiger i 120 s efter att SAMMA sträckas halkvarning (A1) talat. A1:s
  // linje börjar 1 010 m fram, så A1 talar när början kommer inom förvarningen 667 m. Utan regeln hade kandidaten talat 10–22 s
  // efter — den dubbla rösten. Den sena punkten långt in på sträckan får tala.
  {
    file: "v45_kandidat_tiger_efter_samma_strackas_halka", name: "Kandidaten tiger i 2 min efter samma sträckas halkvarning, men talar långt in (K)",
    description:
      "Sträckan S1 är halkklassad (kod 2) från 1 010 m fram till 20 km. A1 talar när sträckans början kommer inom 667 m. " +
      "Kandidatens punkt 1 500 m fram på samma sträcka (segmentHazardId seg:S1) kommer inom förvarningen 22 s senare — inom 120 s " +
      "efter A1 ⇒ tyst; utan regeln hade den talat då. Punkten 9 010 m fram kommer inom förvarningen långt efter 120 s och talar.",
    hazards: [
      { id: "seg:S1", kind: "slippery_segment", line: [[LON0, northOf(1010)], [LON0, northOf(20000)]], meta: { code: 2, info: [] } },
      { id: "kand:S1", kind: "kandidat", points: [[LON0, northOf(1500)], [LON0, northOf(9010)]], segmentHazardId: "seg:S1" },
    ],
    trace: northTrace(450, 80),
  },
  {
    file: "v46_kandidat_annan_stracka_talar", name: "Kandidaten tiger bara efter SAMMA sträckas halkvarning — en annan sträcka hindrar den inte (K)",
    description:
      "Samma geometri som v45, men halkvarningen gäller sträckan S2 och kandidaten S1. Kandidaten väntar bara ut spärren och talar " +
      "när punkten 1 500 m fram är inom förvarningen och 10 s gått sedan A1.",
    hazards: [
      { id: "seg:S2", kind: "slippery_segment", line: [[LON0, northOf(1010)], [LON0, northOf(20000)]], meta: { code: 2, info: [] } },
      { id: "kand:S1", kind: "kandidat", points: [[LON0, northOf(1500)]], segmentHazardId: "seg:S1" },
    ],
    trace: northTrace(120, 80),
  },
  // Taket, DECISIONS #584, #606: högst en kandidat per 600 s, vilken sträcka det än gäller — motorns gräns för att upprepa en och
  // samma fara. Punkterna ligger mitt emellan två fixar (marginal 11 m åt båda håll, som v42).
  {
    file: "v47_kandidat_taket_en_per_tio_minuter", name: "Kandidaten talar högst en gång per 10 minuter, vilken sträcka det än gäller (K)",
    description:
      "S1 1 500 m fram talar vid t=38. S2 8 189 m fram kommer inom förvarningen vid t=339 (656 m; t=338 låg 678 m), 301 s efter " +
      "S1 ⇒ tyst under taket, och den är passerad innan taket släpper. S3 16 234 m fram kommer inom förvarningen vid t=701 " +
      "(656 m; t=700 låg 678 m), 663 s efter S1 ⇒ talar. Utan taket hade S2 talat vid t=339.",
    hazards: [
      { id: "kand:S1", kind: "kandidat", points: [[LON0, northOf(1500)]] },
      { id: "kand:S2", kind: "kandidat", points: [[LON0, northOf(8189)]] },
      { id: "kand:S3", kind: "kandidat", points: [[LON0, northOf(16234)]] },
    ],
    trace: northTrace(720, 80),
  },
  // Halkzonen, kort #360, DECISIONS #621, #624: sträckor vars linjer ligger inom halkZonM (500 m) är en zon för reprisregeln. Alla
  // avstånd ligger långt från 500 m (15–18 m eller 2 km), och varje förvarningsgräns minst 10 m från en hel sekunds fix.
  {
    file: "v48_halkzon_korsning_en_varning", name: "Tre halksträckor i en korsning talar en gång (halkzonen, #360)",
    description:
      "Som vid Vittangi i soffprovet 17/10 (#619): A 1 010–3 000 m norrut, fortsättningen B från 3 015 m (15 m efter A:s slut) och en " +
      "avtagsväg C som börjar 18 m från A:s slut och viker av 30° österut. A talar vid t=16 (654 m; t=15 låg 677 m). B och C ligger " +
      "inom 500 m från A och är samma zon, så de tiger så länge A inte är fri enligt reprisregeln. Utan zonen hade C talat vid t=106 " +
      "och B vid t=116: tre halka på 100 s.",
    hazards: [
      { id: "seg:A", kind: "slippery_segment", line: [[LON0, northOf(1010)], [LON0, northOf(3000)]], meta: { code: 2, info: [] } },
      { id: "seg:B", kind: "slippery_segment", line: [[LON0, northOf(3015)], [LON0, northOf(6000)]], meta: { code: 2, info: [] } },
      { id: "seg:C", kind: "slippery_segment", line: [[eastOf(15), northOf(3010)], [eastOf(2515), northOf(7340)]], meta: { code: 2, info: [] } },
    ],
    trace: northTrace(200, 80),
  },
  {
    file: "v49_halkzon_lang_zon_upprepas", name: "En lång halkzon upprepas som en lång sträcka (halkzonen, #360, #103)",
    description:
      "A 1 010–20 000 m och B från 20 015 m (15 m efter A:s slut). A talar vid t=16 och igen vid t=616, när reprisregeln släpper " +
      "(10 min och 5 km). B kommer inom förvarningen vid t=871, men A talade för 255 s sedan, så zonen tiger. B talar först vid " +
      "t=1216, 600 s efter A:s andra varning. Utan zonen hade B talat redan vid t=871. B:s avstånd vid t=1216 är 0,65 m oavrundat " +
      "(1 m i vektorn), 15 cm från avrundningsgränsen — långt över skillnaderna mellan språkens flyttal.",
    hazards: [
      { id: "seg:A", kind: "slippery_segment", line: [[LON0, northOf(1010)], [LON0, northOf(20000)]], meta: { code: 2, info: [] } },
      { id: "seg:B", kind: "slippery_segment", line: [[LON0, northOf(20015)], [LON0, northOf(40000)]], meta: { code: 2, info: [] } },
    ],
    trace: northTrace(1260, 80),
  },
  {
    file: "v50_halkzon_langt_isar_talar", name: "Två halksträckor 2 km isär är inte en zon — båda talar (halkzonen, #360)",
    description:
      "A 1 010–3 000 m och B 5 010–8 000 m, 2 010 m efter A:s slut, långt utanför 500 m. A talar vid t=16, B vid t=196 (654 m; " +
      "t=195 låg 677 m).",
    hazards: [
      { id: "seg:A", kind: "slippery_segment", line: [[LON0, northOf(1010)], [LON0, northOf(3000)]], meta: { code: 2, info: [] } },
      { id: "seg:B", kind: "slippery_segment", line: [[LON0, northOf(5010)], [LON0, northOf(8000)]], meta: { code: 2, info: [] } },
    ],
    trace: northTrace(240, 80),
  },
  // S — SMÅVÄGSRÖSTEN (DECISIONS #828, #844). Regeln bor i databasen; motorn får varje småväg med sina punkter i ordning och vilka som
  // varnar. Bilen måste först följa en vägs räta linje mellan två punkter (inom 80 m och 30°, tre fixar i rad); sedan talar vägens
  // varnande punkter framför bilen med K:s korridor och förvarning, och därefter tystnad i 10 min och 5 km. Sist i prioriteten.
  // 80 km/h ger förvarningen 667 m; en punkt 4 500 m fram kommer inom den vid t=173 (655 m; t=172 låg 677 m — marginal 11 m åt
  // båda håll). Vägens punkter ligger var 900:e m, från 1 800 m bakom starten, så att bilen följer vägen från första fixen.
  {
    file: "v51_smavag_talar_pa_vagen", name: "Småvägsrösten talar när bilen följer småvägen (S)",
    description:
      "Småvägen v1 går norrut längs bilens väg med punkter var 900:e m; punkten 4 500 m fram varnar. Bilen känns igen på vägen vid " +
      "t=3 (tredje fixen inom 80 m och 30° från linjen) och punkten talar vid t=173 med 'Risk för halka på småvägarna " +
      "framöver.' och beta=true. De andra punkterna varnar inte och tiger.",
    hazards: [smavag("smv:v1", 0, -1800, 9000, [4500])],
    trace: northTrace(240, 80),
  },
  {
    file: "v52_smavag_parallell_stor_vag_tiger", name: "En småväg 150 m bredvid bilens väg tiger, fast alla punkter varnar (S)",
    description:
      "Samma väg som v51 men 150 m österut, och varje punkt varnar. Bilen följer en egen väg rakt norrut och kommer aldrig inom 80 m " +
      "från småvägens linje, så småvägen tiger hela vägen. Med K:s korridor ensam hade punkterna talat (12,7° från färdriktningen " +
      "vid 667 m): det är falsklarmet från en stor väg som vägtestet tar bort (mätt 12/11 i kuvösen).",
    hazards: [smavag("smv:v1", 150, -1800, 9000, "alla")],
    trace: northTrace(240, 80),
  },
  {
    file: "v53_smavag_marginalen_inifran", name: "Vägtestet håller 80 m: en småväg 70 m bredvid räknas som bilens väg (S)",
    description:
      "Som v51 men vägen ligger 70 m österut (marginal 10 m innanför 80). Bilen känns igen på vägen och punkten 4 500 m fram talar " +
      "vid t=173. Låser marginalen inifrån.",
    hazards: [smavag("smv:v1", 70, -1800, 9000, [4500])],
    trace: northTrace(240, 80),
  },
  {
    file: "v54_smavag_marginalen_utifran", name: "Vägtestet håller 80 m: en småväg 90 m bredvid tiger (S)",
    description:
      "Som v53 men 90 m österut (marginal 10 m utanför 80), och varje punkt varnar. Bilen känns aldrig igen på vägen ⇒ tystnad. " +
      "Låser marginalen utifrån.",
    hazards: [smavag("smv:v1", 90, -1800, 9000, "alla")],
    trace: northTrace(240, 80),
  },
  {
    file: "v55_smavag_korsande_vag_tiger", name: "En korsande småväg tiger, också med en varnande punkt mitt i korsningen (S)",
    description:
      "Småvägen v2 går öster–väster 2 000 m norr om starten, med punkter var 900:e m från 2 700 m väster till 2 700 m öster; varje " +
      "punkt varnar, också den i korsningen. Bilen passerar linjen men kör 90° från dess riktning (gränsen 30°), så den känns aldrig " +
      "igen på vägen ⇒ tystnad. K:s korridor ensam hade talat för korsningens punkt.",
    hazards: [{
      id: "smv:v2", kind: "smavag",
      points: [-2700, -1800, -900, 0, 900, 1800, 2700].map((x) => [eastOf(x), northOf(2000)] as [number, number]),
      warn: [0, 1, 2, 3, 4, 5, 6],
    }],
    trace: northTrace(180, 80),
  },
  {
    file: "v56_smavag_tystnad_trettio_minuter_tjugo_km", name: "Ett besked per halkområde: tyst i 30 min och 20 km, vilken punkt det än gäller (S)",
    description:
      "Taket valt 14/11 (DECISIONS #863). Två vägar i följd längs bilens väg: v1 till 5 400 m med P1 1 500 m fram, och v2 från " +
      "5 700 m med P2 30 233 och P3 41 789 m fram. P1 talar vid t=38 (655 m; t=37 låg 677 m). P2 kommer inom förvarningen vid " +
      "t=1331 (654 m; t=1330 låg 677 m), 1 293 s och 28,7 km efter P1 ⇒ tyst: 20 km har körts men inte 30 min. P2 ligger på en " +
      "annan väg, så det är tystnaden som håller den, inte upprepningsregeln. P3 kommer inom den vid t=1851 (655 m; t=1850 låg " +
      "677 m), 1 813 s och 40,2 km efter P1 ⇒ talar. Förvarningen är 666 m; varje gräns har minst 10 m marginal.",
    hazards: [smavag("smv:v1", 0, -1800, 5400, [1500]), smavag("smv:v2", 0, 5700, 42900, [30233, 41789])],
    trace: northTrace(1880, 80),
  },
  {
    file: "v57_smavag_sist_i_prioriteten", name: "Småvägsrösten är sist: kameran vinner samma fix, och småvägen väntar ut spärren (S)",
    description:
      "Kameran 1 333 m fram och småvägens varnande punkt 1 500 m fram kommer båda in vid t=38 (kameran 488 m, t=37 låg 510 m; " +
      "punkten 655 m, t=37 låg 677 m). Kameran är viktigare och talar; småvägen kastas, inte köad. Under spärren (10 s) är småvägen " +
      "inte viktigare än kameran ⇒ kastad; vid t=48 talar den, 433 m före punkten.",
    hazards: [
      { id: "cam1", kind: "camera", lon: LON0, lat: northOf(1333), bearing: 180 },
      smavag("smv:v1", 0, -1800, 9000, [1500]),
    ],
    trace: northTrace(120, 80),
  },
  {
    file: "v60_smavag_efter_kandidaten", name: "Småvägsrösten kommer efter K: kandidaten vinner samma fix, och småvägen väntar ut spärren (S)",
    description:
      "Kandidatens punkt och småvägens varnande punkt ligger båda 1 500 m fram och kommer in vid t=38 (655 m; t=37 låg 677 m). K är " +
      "viktigare och talar; småvägen kastas. Under spärren (10 s) är småvägen inte viktigare än K ⇒ kastad; vid t=48 talar den, 433 m " +
      "före punkten.",
    hazards: [
      { id: "kand:S1", kind: "kandidat", points: [[LON0, northOf(1500)]] },
      smavag("smv:v1", 0, -1800, 9000, [1500]),
    ],
    trace: northTrace(120, 80),
  },
  {
    file: "v58_smavag_punkt_direkt_efter_avfarten_tiger", name: "En varnande punkt 25 m efter starten hinns inte: vägen känns igen först vid tredje fixen (S)",
    description:
      "Punkten ligger 25 m norr om starten. Vid t=3 är bilen känd på vägen, men punkten ligger då 42 m bakom (utanför 30 m-zonen " +
      "som räknas som framför) ⇒ tystnad. Det är priset för vägtestet: missarna är punkter direkt efter avfarten (mätt 12/11 " +
      "i kuvösen). K:s korridor hade talat vid t=1.",
    hazards: [smavag("smv:v1", 0, -1800, 9000, [25])],
    trace: northTrace(60, 80),
  },
  {
    file: "v59_smavag_motsatt_riktning", name: "Vägtestet gäller åt båda håll längs vägen: söderut talar punkten framför (S)",
    description:
      "Bilen kör söderut från 9 000 m norr om starten längs samma väg som v51. Linjen gäller åt båda håll, så bilen känns igen vid " +
      "t=3, och punkten vid 4 500 m talar vid t=173 (655 m; t=172 låg 677 m).",
    hazards: [smavag("smv:v1", 0, -1800, 10800, [4500])],
    trace: southTrace(240, 80, 9000),
  },
  {
    file: "v61_modd_moddstrangar_kod1", name: "Moddsträngar på kod 1 talar: modden är halka (#915)",
    description:
      "Bengt 20/11: 'lägg till ordet modd'. Ett kod 1-segment (Trafikverket: Normalt) vars enda ConditionInfo-ord är " +
      "'Moddsträngar', som Trafikverket skrev i drift 20/11 och som inget halkord fångade. Ordbörjan modd ⇒ halka på vägen " +
      "framför vid t=61 (655 m). Samma geometri som v24:s w1, 2 011 m fram: förvarningen är 665,9 m, närmaste provpunkt " +
      "framför låg 677,0 m bort vid t=60 och 654,8 m vid t=61, alltså 11,1 m på var sida (5-metersregeln, uppmätt med motorns " +
      "haversine och provpunkter 20/11). VÄGTESTET (Skeppsbron 24/11): sträckan ligger längs bilens väg från 2 011 m, inte tvärs " +
      "över den; samma varning vid samma fix.",
    hazards: [{
      id: "m1_moddstrangar", kind: "slippery_segment", line: langsVagen(2011, 2311),
      meta: { code: 1, info: ["Moddsträngar"] },
    }],
    trace: northTrace(100, 80),
  },
  {
    file: "v62_modd_flackvis_moddig_vagbana_kod1", name: "fläckvis Moddig vägbana på kod 1 talar (#915)",
    description:
      "Som v61 med 'fläckvis Moddig vägbana', också det läst ur driften 20/11. Modd står efter ett mellanslag, så ordbörjan " +
      "håller efter fläckvis, och 'is' inuti 'fläckvis' är fortfarande inget halkord (v24). Halka vid t=61 (655 m), samma " +
      "marginaler som v61. Längs bilens väg sedan vägtestet, som v61.",
    hazards: [{
      id: "m2_flackvis_moddig", kind: "slippery_segment", line: langsVagen(2011, 2311),
      meta: { code: 1, info: ["fläckvis Moddig vägbana"] },
    }],
    trace: northTrace(100, 80),
  },
  {
    file: "v63_modd_inte_halt_kod1_tiger", name: "Väglagsorden som inte är halt tiger på kod 1 (#915)",
    description:
      "Fyra kod 1-segment med de fyra väglagsord som värdevakten (scripts/vardevakten.ts) klassar som inte halt: Torrt, Våt, " +
      "fläckvis Torrt och fläckvis Våt, 1 km isär. Inget bär modd eller ett annat halkord, och 'is' inuti 'fläckvis' fångas " +
      "inte ⇒ tystnad. Den skarpa fällan för modd vore 'modd' inuti ett ord, men Trafikverket har inget sådant ord: ordbörjan " +
      "är densamma för alla halkord och prövas här av fläckvis-orden. Sträckorna ligger 300 m längs bilens väg sedan vägtestet " +
      "(Skeppsbron 24/11), så att orden och inte geometrin håller dem tysta.",
    hazards: ([
      ["n1_torrt", "Torrt", 2011], ["n2_vat", "Våt", 3011], ["n3_flackvis_torrt", "fläckvis Torrt", 4011], ["n4_flackvis_vat", "fläckvis Våt", 5011],
    ] as [string, string, number][]).map(([id, info, m]): Hazard => ({
      id, kind: "slippery_segment", line: langsVagen(m, m + 300), meta: { code: 1, info: [info] },
    })),
    trace: northTrace(260, 80),
  },
  {
    file: "v64_vagtest_annan_vag_borjar_framfor_tiger", name: "En hal sträcka på en annan väg som börjar framför bilen tiger (A1, vägtestet)",
    description:
      "Skeppsbron 24/11: bilen körde på en gata som pekar mot början av väg 222, 650 m fram, och fick 'halka på vägen framför " +
      "dig' för en väg den inte körde på. Här börjar sträckan 1 500 m rakt fram och går därifrån åt ostnordost (80° från bilens " +
      "kurs). Korridoren ensam talade vid t=38 (655 m). Vägtestet: bilen kommer inom 80 m från sträckans linje och dess " +
      "förlängning, men 80° från dess riktning (gränsen 30°) ⇒ tystnad hela vägen, också förbi sträckans början.",
    hazards: [{ id: "seg:annan", kind: "slippery_segment", line: [[LON0, northOf(1500)], [eastOf(3000), northOf(2030)]], meta: { code: 2, info: ["Is"] } }],
    trace: northTrace(120, 80),
  },
  {
    file: "v65_vagtest_samma_vag_talar_fore_strackan", name: "Samma väg: sträckan börjar 1 500 m fram och varnar 30 s före, som förut (A1, vägtestet)",
    description:
      "Sträckan börjar 1 500 m fram på bilens väg och fortsätter rakt längs den. Bilen är inte inne på sträckan, men på dess " +
      "första linje dragen rakt bakåt (0 m från den, samma riktning) ⇒ halka vid t=38, 655 m före (t=37 låg 677 m, förvarningen " +
      "är 666 m). Samma varning vid samma fix som utan vägtestet.",
    hazards: [{ id: "seg:samma", kind: "slippery_segment", line: langsVagen(1500, 5000), meta: { code: 2, info: ["Is"] } }],
    trace: northTrace(120, 80),
  },
  {
    file: "v66_vagtest_parallell_vag_tiger", name: "En hal sträcka på en parallell väg 150 m bredvid tiger (A1, vägtestet)",
    description:
      "Sträckan går rakt norrut 150 m öster om bilens väg, från 1 500 m fram till 8 000 m. Korridoren ensam talade vid t=39 " +
      "(650 m till sträckans början; t=38 låg 672 m, förvarningen är 666 m). Vägtestet: 150 m " +
      "från linjen och från dess förlängning (gränsen 80 m) ⇒ tystnad, både före sträckan och bredvid den.",
    hazards: [{ id: "seg:par", kind: "slippery_segment", line: [[eastOf(150), northOf(1500)], [eastOf(150), northOf(8000)]], meta: { code: 2, info: ["Is"] } }],
    trace: northTrace(240, 80),
  },
  {
    file: "v67_vagtest_marginalen_inifran", name: "Vägtestet håller 80 m: en sträcka 70 m bredvid räknas som bilens väg (A1)",
    description:
      "Som v66 men 70 m österut (10 m innanför 80). Linjerna i live.json är förenklade med upp till 0,0005° och bilens läge har " +
      "sitt eget fel, så en sträcka så nära är bilens väg ⇒ halka. Låser marginalen inifrån — och visar gränsen: en parallell " +
      "gata närmare än 80 m går inte att skilja från vägen.",
    hazards: [{ id: "seg:par", kind: "slippery_segment", line: [[eastOf(70), northOf(1500)], [eastOf(70), northOf(8000)]], meta: { code: 2, info: ["Is"] } }],
    trace: northTrace(240, 80),
  },
  {
    file: "v68_vagtest_marginalen_utifran", name: "Vägtestet håller 80 m: en sträcka 90 m bredvid tiger (A1)",
    description: "Som v67 men 90 m österut (10 m utanför 80) ⇒ tystnad. Låser marginalen utifrån.",
    hazards: [{ id: "seg:par", kind: "slippery_segment", line: [[eastOf(90), northOf(1500)], [eastOf(90), northOf(8000)]], meta: { code: 2, info: ["Is"] } }],
    trace: northTrace(240, 80),
  },
  {
    file: "v69_vagtest_pafart_25_grader_talar", name: "En påfart som löper in i den hala vägen i 25° talar när bilen når vägen (A1, vägtestet)",
    description:
      "Den hala vägen korsar bilens kurs 2 010 m fram i 25° vinkel (5° innanför 30), som en påfart som löper in i en motorväg. " +
      "100 km/h. Korridoren ensam talade redan vid förvarningen (t=12, 824 m). Vägtestet väntar tills bilen är inom 80 m från " +
      "linjen: den är då på väg in på den hala vägen ⇒ halka vid t=66 (86,3 m från linjen vid t=65, 74,6 m vid t=66; närmaste " +
      "provpunkt framför 98 m bort, 24,6° från kursen). Låser vinkeln inifrån.",
    hazards: [{ id: "seg:mv", kind: "slippery_segment", line: [[eastOf(-1268), northOf(-709)], [eastOf(1268), northOf(4729)]], meta: { code: 2, info: ["Is"] } }],
    trace: northTrace(120, 100),
  },
  {
    file: "v70_vagtest_korsning_35_grader_tiger", name: "En hal väg som korsas i 35° tiger (A1, vägtestet)",
    description:
      "Som v69 men vägen korsar i 35° (5° utanför 30): bilen korsar den hala vägen och kör inte in på den ⇒ tystnad. Låser " +
      "vinkeln utifrån.",
    hazards: [{ id: "seg:mv", kind: "slippery_segment", line: [[eastOf(-1721), northOf(-447)], [eastOf(1721), northOf(4467)]], meta: { code: 2, info: ["Is"] } }],
    trace: northTrace(120, 100),
  },
  {
    file: "v71_vagtest_krok_fore_strackan_varnar_senare", name: "Vägen kröker 20° där sträckan börjar: varningen kommer senare, inte aldrig (A1, vägtestet)",
    description:
      "120 km/h. Sträckan börjar 1 516 m fram och går därifrån 20° åt höger. Dess första linje dragen rakt bakåt ligger då snett " +
      "mot bilens väg, och bilen är inom 80 m från den först nära sträckans början. Korridoren ensam talade vid t=16 (982 m, " +
      "förvarningen är 999 m). Vägtestet talar vid t=39, 216 m före (85,2 m från linjen vid t=38, 73,8 m vid t=39). Det är " +
      "vägtestets pris: live.json bär bara de hala sträckorna, inte vägen fram till dem.",
    hazards: [{ id: "seg:krok", kind: "slippery_segment", line: [[LON0, northOf(1516)], [eastOf(1092), northOf(4516)]], meta: { code: 2, info: ["Is"] } }],
    trace: northTrace(120, 120),
  },
  {
    file: "v72_halkrisk_kod2_vat", name: "Besvärligt (risk för) med bara Våt säger risk, inte rapporterad halka",
    description:
      "Axel 24/11: rösten sa 'halka rapporterad' för en sträcka som Trafikverket klassade Besvärligt (risk för), kod 2, med bara " +
      "ordet Våt. Rapporten nämner varken is, snö, frost, modd eller halka, så raden är 'Risk för halka på vägen framför dig.' " +
      "Sträckan talar som förut (kod 2): bara orden ändras. Samma geometri som v61, 2 011 m fram: t=61, 655 m, 11,1 m marginal " +
      "på var sida. VÄGTESTET (Skeppsbron 24/11): sträckan ligger längs bilens väg från 2 011 m, som v61, inte tvärs över den; " +
      "samma varning vid samma fix (uppmätt 25/11: t=61 håller när sträckan flyttas 11 m åt vardera hållet).",
    hazards: [{
      id: "r1_kod2_vat", kind: "slippery_segment", line: langsVagen(2011, 2311),
      meta: { code: 2, info: ["Våt"] },
    }],
    trace: northTrace(100, 80),
  },
  {
    file: "v73_halka_rapporterad_kod2_flackvis_is", name: "Besvärligt med ett isord säger halka rapporterad",
    description:
      "Som v72, men rapporten bär också 'fläckvis Is'. Ett halkord i ConditionInfo, vilket som helst av dem, räcker: rapporten " +
      "nämner is, och raden är 'Varning: halka rapporterad på vägen framför dig.' Ordet står sist i listan, så varje ord prövas.",
    hazards: [{
      id: "r2_kod2_flackvis_is", kind: "slippery_segment", line: langsVagen(2011, 2311),
      meta: { code: 2, info: ["Våt", "fläckvis Is"] },
    }],
    trace: northTrace(100, 80),
  },
  {
    file: "v74_halkrisk_kod2_flackvis_vat", name: "fläckvis Våt på kod 2 är risk: 'is' inuti fläckvis är inget isord",
    description:
      "Fällan från v11 och v24, nu för ordvalet: 'fläckvis Våt' på kod 2. Sträckan talar på klassen, men 'is' inuti 'fläckvis' " +
      "är inget halkord (ordbörjan), så raden är risk. En port som söker delsträngen säger 'halka rapporterad' här.",
    hazards: [{
      id: "r3_kod2_flackvis_vat", kind: "slippery_segment", line: langsVagen(2011, 2311),
      meta: { code: 2, info: ["fläckvis Våt"] },
    }],
    trace: northTrace(100, 80),
  },
  {
    file: "v75_halka_rapporterad_kod3_kod4_utan_ord", name: "Mycket besvärligt och Is- och snövägbana säger halka rapporterad utan ord",
    description:
      "Kod 3 (Mycket besvärligt) och kod 4 (Is- och snövägbana) utan något ConditionInfo-ord: klassen själv är rapporten, så " +
      "raden är 'Varning: halka rapporterad på vägen framför dig.' Bara kod 2 utan halkord är risk. Kod 3 ligger 2 011 m fram " +
      "(t=61, 655 m, som v61) och kod 4 6 000 m längre fram, utanför halkzonen (500 m) och bortom reprisens 5 km. 6 000 m är " +
      "270 s vid 80 km/h, alltså samma fas mot fixarna som den första: t=331, 655 m (uppmätt 25/11 med motorns haversine: " +
      "676,9 m vid t=330, 654,7 m vid t=331, förvarningen omkring 666 m, alltså drygt 10 m på var sida). VÄGTESTET (Skeppsbron " +
      "24/11): båda sträckorna ligger längs bilens väg, 300 m vardera, inte tvärs över den; samma varningar vid samma fixar " +
      "(uppmätt 25/11: t=331 håller när den andra sträckan flyttas 11 m åt vardera hållet).",
    hazards: [
      { id: "r4_kod3", kind: "slippery_segment", line: langsVagen(2011, 2311), meta: { code: 3, info: [] } },
      { id: "r5_kod4", kind: "slippery_segment", line: langsVagen(8011, 8311), meta: { code: 4, info: [] } },
    ],
    trace: northTrace(400, 80),
  },
  // VÄGNUMRET I RÖSTEN (Bengt 25/11, DECISIONS #965): samma sträckor och väg som v73, v72 och v51, nu med vägens nummer. Bara orden
  // ändras, inte när eller om rösten talar.
  {
    file: "v81_halka_rapporterad_med_vagnummer", name: "Halka rapporterad på en sträcka med vägnummer säger numret",
    description:
      "Bengt 25/11 (DECISIONS #965): rösten säger vägnumret när lägesfilen har det. Samma sträcka och geometri som v73 (kod 2 med " +
      "fläckvis Is, halka rapporterad), nu med road 'E4': 'Varning: halka rapporterad på E4 framför dig.' En E-väg sägs som den " +
      "skrivs (E4), ett blankt nummer som 'väg 40' (v82). Samma fix som v73, t=61, 655 m.",
    hazards: [{
      id: "r2_kod2_flackvis_is", kind: "slippery_segment", line: langsVagen(2011, 2311),
      meta: { code: 2, info: ["Våt", "fläckvis Is"], road: "E4" },
    }],
    trace: northTrace(100, 80),
  },
  {
    file: "v82_halkrisk_med_vagnummer", name: "Risk för halka på en sträcka med vägnummer säger numret",
    description:
      "Bengt 25/11 (DECISIONS #965): samma sträcka och geometri som v72 (kod 2 med bara Våt, risk för halka), nu med road '40': " +
      "'Risk för halka på väg 40 framför dig.' Ett blankt nummer får 'väg' före sig, som olyckans rad. Samma fix som v72, t=61, 655 m.",
    hazards: [{
      id: "r1_kod2_vat", kind: "slippery_segment", line: langsVagen(2011, 2311),
      meta: { code: 2, info: ["Våt"], road: "40" },
    }],
    trace: northTrace(100, 80),
  },
  {
    file: "v83_smavag_med_vagnummer", name: "Småvägsrösten säger vägnumret när punktfilen har det",
    description:
      "Bengt 25/11 (DECISIONS #965, kort #661): samma väg och geometri som v51, nu med road '1052' ur punktfilens nummer: " +
      "'Risk för halka på väg 1052 framöver.' Utan nummer är raden som i v51. Samma fix som v51.",
    hazards: [{ ...smavag("smv:v1", 0, -1800, 9000, [4500]), road: "1052" }],
    trace: northTrace(240, 80),
  },
  // BROARNAS NYA REGEL (DECISIONS #1101, #1106, #1107): publiceringen har avgjort att bron talar (villkor 1 och 2), och motorn
  // lägger till villkor 3–5. Varje bro är 200 m lång och har sitt mitt atM norr om start; förvarningen vid 80 km/h är 666,7 m,
  // så en bro talar vid första fixen 650 m före mitten (16,7 m marginal), i samma fas som halkans vektorer.
  {
    file: "v88_bro_en_fara_per_station", name: "Broar som läser samma station är en fara: nästa först efter 30 minuter",
    description:
      "Villkor 3 (DECISIONS #1101, #1107). Tre broar längs vägen läser samma station S1. A (2 050 m) talar vid t=63. B (16 050 m) " +
      "når förvarningen vid t=693, 630 s efter A: skyddsnätets 10 minuter har gått, men stationens 30 minuter inte, så B tiger. " +
      "C (43 050 m) talar vid t=1908, 1 845 s efter A och 41 km längre fram: både 30 minuter och upprepningsregelns 10 min och 5 km " +
      "har gått. Nyckeln är stationen, inte bron.",
    hazards: [bro("bro:a", "S1", 2050), bro("bro:b", "S1", 16050), bro("bro:c", "S1", 43050)],
    trace: northTrace(2000, 80),
  },
  {
    file: "v89_bro_skyddsnatet_tio_minuter", name: "Högst ett brorop per 10 minuter, vilken station det än gäller",
    description:
      "Villkor 3, skyddsnätet (DECISIONS #1101, #1107). A (S1, 2 050 m) talar vid t=63. B (S2, 6 050 m) når förvarningen vid " +
      "t=243, 180 s efter A, och tiger fast stationen är en annan. C (S3, 16 050 m) talar vid t=693, 630 s efter A.",
    hazards: [bro("bro:a", "S1", 2050), bro("bro:b", "S2", 6050), bro("bro:c", "S3", 16050)],
    trace: northTrace(800, 80),
  },
  {
    file: "v90_bro_bara_din_vag", name: "En bro talar bara när bilen kör på brons väg: inom 40 m och 30 grader",
    description:
      "Villkor 4 (DECISIONS #1101, #1107), halkans vägtest med brons tal. X (S1, 2 050 m) går tvärs över vägen, en korsande väg, " +
      "och tiger: bilen korsar linjen i 90 grader. Y (S2, 6 050 m) ligger längs vägen och talar vid t=243. Z (S3, 20 050 m) ligger " +
      "längs en parallell väg 60 m öster om bilen och tiger, 20 m utanför de 40. W (S4, 35 050 m) ligger 30 m öster om bilen, 10 m " +
      "innanför, och talar vid t=1548. Z och W ligger mer än 10 minuter efter Y, så skyddsnätet avgör inget.",
    hazards: [broTvars("bro:x", "S1", 2050), bro("bro:y", "S2", 6050), bro("bro:z", "S3", 20050, 60), bro("bro:w", "S4", 35050, 30)],
    trace: northTrace(1700, 80),
  },
  {
    file: "v91_bro_tiger_efter_halka", name: "En bro inom 500 m från en sträcka som just fått en halkvarning tiger",
    description:
      "Villkor 5 (DECISIONS #1106). Halka rapporterad på vägen 2 011–2 311 m talar vid t=61 (som v75). Bron N (S1, 2 650–2 850 m) " +
      "ligger 339 m efter sträckans slut, inom halkzonens 500 m, och tiger när den når förvarningen vid t=94, 33 s efter halkan: " +
      "spärrens 10 s har gått, så det är villkor 5 som tystar den. Bron F (S2, 8 950–9 150 m) ligger 6,6 km bort och talar vid t=378.",
    hazards: [
      { id: "h_kod3", kind: "slippery_segment", line: langsVagen(2011, 2311), meta: { code: 3, info: [] } },
      bro("bro:n", "S1", 2750), bro("bro:f", "S2", 9050),
    ],
    trace: northTrace(500, 80),
  },
  {
    file: "v92_bro_tiger_i_halkzonen", name: "En bro på en hal sträcka som halkzonen har tystat tiger",
    description:
      "Villkor 5 (DECISIONS #1106) med halkzonen (kort #360). Halka rapporterad på vägen 2 011–5 011 m (A) talar vid t=61. Sträckan " +
      "efter, 5 011–10 011 m (B), är också hal men tystas av halkzonen, och zonen skriver den inte som sagd. Bron X (S1, 7 950–8 150 m) " +
      "ligger mitt på B, 2 939 m efter A:s slut, och tiger när den når förvarningen vid t=333: B räknas som varnad så länge A inte har " +
      "släppts. Utan zonen i villkor 5 talade X vid t=333. Bron Y (S2, 12 445–12 645 m) ligger 2 434 m efter B:s slut och talar vid " +
      "t=535, medan A ännu inte har släppts (t=661): det är avståndet till de varnade sträckorna som tystar, inte tiden. Fällan: " +
      "sträckan C (5 011–15 011 m) är rapporterad normal och rör A:s slut, så zonen når den, och Y ligger på C. Bara en hal sträcka " +
      "räknas som varnad; räknades C hade Y tigit.",
    hazards: [
      { id: "h_a", kind: "slippery_segment", line: langsVagen(2011, 5011), meta: { code: 3, info: [] } },
      { id: "h_b", kind: "slippery_segment", line: langsVagen(5011, 10011), meta: { code: 3, info: [] } },
      { id: "h_c_normal", kind: "slippery_segment", line: langsVagen(5011, 15011), meta: { code: 1, info: [] } },
      bro("bro:x", "S1", 8050), bro("bro:y", "S2", 12545),
    ],
    trace: northTrace(600, 80),
  },
  // VILTRÖSTEN (docs/TROSKLAR-VILT.md, DECISIONS #1190): många viltolyckor på sträckan bilen är på, medan solen är nere. Bilen kör
  // norrut i 80 km/h (22,2 m per fix). En sträcka som börjar mitt framför talar vid första fixen inom 80 m från början, och varje
  // början är lagd så att gränsen faller 11 m från närmaste fix. De sagda kilometrarna ligger minst 100 m från en avrundningsgräns.
  {
    file: "v93_vilt_borjan_av_strackan", name: "Viltrösten talar när bilen kommer in på sträckan och säger hur lång den är",
    description:
      "TROSKLAR-VILT §1 och §3. Sträckan på väg 276 börjar 1 491 m fram och är 17 209 m lång. Solen är nere (26 december kl. 20 UTC). " +
      "Vid t=64 är bilen 69 m från början och på sträckan. Vid t=86 har den följt den i 489 m och tiger, vid t=87 i 511 m, och rösten " +
      "säger vad som är kvar: 16 767 m, 17 kilometer (#1197). Sedan tiger den: ingen upprepning inom 20 minuter och inget talat slut.",
    hazards: [viltstracka("vst:276-1", "276", 1491, 18700)],
    trace: medTid(northTrace(300, 80), KVALL),
  },
  {
    file: "v94_vilt_svanger_in_mitt_pa", name: "Den som svänger in mitt på sträckan får höra vad som är kvar därifrån",
    description:
      "TROSKLAR-VILT §1.1 (Bengt 26/12). Bilen kör österut på en annan väg och svänger norrut på väg 276 vid t=45, 5 000 m in på en " +
      "sträcka som är 17 209 m. Före svängen är den inom 80 m från linjen men 90 grader från dess riktning. Den följer " +
      "sträckan från t=46, och vid t=69 är 11 676 m kvar och rösten säger 12 kilometer.",
    hazards: [viltstracka("vst:276-1", "276", 1000, 18209)],
    trace: medTid(svangTrace(200, 80, 6000), KVALL),
  },
  {
    file: "v95_vilt_motsatt_hall", name: "Åt andra hållet räknas kilometrarna till sträckans andra ände",
    description:
      "TROSKLAR-VILT §1.1. En sträcka på väg 276 som är 17 209 m, men bilen kör söderut och kommer in från norr. Linjen ligger i den andra " +
      "körbanan, 60 m västerut, på andra sidan en gräns i motorns rutnät. Vid t=79 är bilen 73 m från sträckans norra ände och på den, " +
      "och vid t=102 säger rösten 17 kilometer. En port som alltid räknar till linjens slut säger 0 här och tiger.",
    hazards: [viltstracka("vst:276-1", "276", 1000, 18209, -60)],
    trace: medTid(southTrace(300, 80, 20006), KVALL),
  },
  {
    file: "v96_vilt_bara_din_vag", name: "Viltrösten talar bara om vägen bilen är på: inom 80 m, inom 30 grader och den närmaste",
    description:
      "TROSKLAR-VILT §3.2. Väg 84 går tvärs över bilens väg och tiger (90 grader). Väg 225 ligger längs bilens väg 100 m österut och " +
      "tiger (20 m utanför de 80). Väg 276 är bilens egen, börjar 6 758 m fram och talar vid t=324 med 10 kilometer. Väg 900 ligger " +
      "längs den 60 m österut, inom de 80, och tiger: bara den närmaste sträckan som klarar vägtestet får tala.",
    hazards: [
      { id: "vst:84-1", kind: "viltstracka", road: "84", line: [[eastOf(-5000), northOf(2050)], [eastOf(5000), northOf(2050)]] },
      viltstracka("vst:225-1", "225", 1000, 12000, 100),
      viltstracka("vst:900-1", "900", 7500, 18000, 60),
      viltstracka("vst:276-1", "276", 6758, 16967),
    ],
    trace: medTid(northTrace(500, 80), KVALL),
  },
  {
    file: "v97_vilt_dagsljus", name: "I dagsljus tiger viltrösten",
    description: "TROSKLAR-VILT §3.1. Samma väg och sträcka som i v93, men klockan är 11 UTC och solen är uppe. Tystnad hela vägen.",
    hazards: [viltstracka("vst:276-1", "276", 1491, 18700)],
    trace: medTid(northTrace(300, 80), DAG),
  },
  {
    file: "v98_vilt_solen_gar_ned", name: "Går solen ned medan bilen är på sträckan kommer ropet då, med det som är kvar",
    description:
      "TROSKLAR-VILT §3. Bilen är på sträckan från t=64 i dagsljus och tiger. Solhöjden passerar −0,833 grader mellan t=199 " +
      "och t=200, och vid t=200 säger rösten vad som är kvar: 14 256 m, 14 kilometer. Solen sjunker 0,0015 grader per fix, långt över " +
      "det som skiljer plattformarnas räkning (uppmätt: −0,8318 vid t=199 och −0,8333 vid t=200).",
    hazards: [viltstracka("vst:276-1", "276", 1491, 18700)],
    trace: medTid(northTrace(400, 80), SOLNED - 200),
  },
  {
    file: "v99_vilt_varje_stracka_sitt_rop", name: "En ny sträcka på samma väg får sitt rop, fast den förra nyss har sagts",
    description:
      "TROSKLAR-VILT §2.3 och §3 (Bengt 26/12: varje ny sträcka får sitt rop). Två sträckor på väg 276 med 6 013 m emellan, över de " +
      "5 km som gör två till en. Den första talar vid t=87 med 4 kilometer, den andra vid t=547 med 7, knappt 8 minuter senare.",
    hazards: [viltstracka("vst:276-1", "276", 1491, 5700), viltstracka("vst:276-2", "276", 11713, 18922)],
    trace: medTid(northTrace(700, 80), KVALL),
  },
  {
    file: "v100_vilt_en_och_en_halv_kilometer", name: "Med mindre än en och en halv kilometer kvar tiger viltrösten",
    description:
      "TROSKLAR-VILT §2.4 (#1197). Bilen börjar på en lång sträcka, och när den har följt den i 500 m är 1 389 m kvar: tystnad. Den andra " +
      "sträckan är 2 209 m och börjar 5 024 m fram. Bilen är på den från t=223, och vid t=246 är 1 766 m kvar och rösten säger 2 kilometer.",
    hazards: [viltstracka("vst:276-1", "276", -10000, 1900), viltstracka("vst:276-2", "276", 5024, 7233)],
    trace: medTid(northTrace(400, 80), KVALL),
  },
  {
    file: "v101_vilt_upprepningen", name: "Efter 20 minuter på sträckan kommer ropet igen, om minst fem kilometer är kvar",
    description:
      "TROSKLAR-VILT §4. En sträcka på 57 209 m. Ropet kommer vid t=87 med 57 kilometer och igen vid t=1287, 20 minuter senare, med 30. " +
      "Vid t=2487 har 20 minuter gått igen, men bara 3 433 m är kvar, och rösten tiger.",
    hazards: [viltstracka("vst:276-1", "276", 1491, 58700)],
    trace: medTid(northTrace(2640, 80), KVALL),
  },
  {
    file: "v102_vilt_vantar_pa_en_viktigare", name: "En annan varning går före, och viltropet kommer en minut senare med rätt kilometer",
    description:
      "TROSKLAR-VILT §5. En fartkamera når 500 m vid t=64, samma fix som bilen kommer in på sträckan. Kameran talar. Viltrösten har " +
      "följt sträckan i 500 m vid t=87 men väntar 60 sekunder efter kameran och talar vid t=124 med det som är kvar då: 15 944 m, 16 kilometer. Ropet försvinner inte.",
    hazards: [viltstracka("vst:276-1", "276", 1491, 18700), { id: "cam:a", kind: "camera", lon: LON0, lat: northOf(1911) }],
    trace: medTid(northTrace(300, 80), KVALL),
  },
  {
    file: "v103_vilt_fordrojer_inget", name: "En varning tre sekunder efter viltropet kommer i tid",
    description:
      "TROSKLAR-VILT §5.1. Viltrösten talar vid t=87. En fartkamera når 500 m vid t=90, inom spärrens 10 sekunder, och talar då: " +
      "viltrösten står sist i ordningen och kan aldrig tysta eller försena en annan varning.",
    hazards: [viltstracka("vst:276-1", "276", 1491, 18700), { id: "cam:a", kind: "camera", lon: LON0, lat: northOf(2489) }],
    trace: medTid(northTrace(300, 80), KVALL),
  },
  {
    file: "v104_vilt_utan_klockslag", name: "Utan klockslag vet telefonen inte om solen är nere, och viltrösten tiger",
    description: "Samma väg och sträcka som i v93, men fixarna bär inget klockslag (utcS). Tystnad: osäkert är tyst.",
    hazards: [viltstracka("vst:276-1", "276", 1491, 18700)],
    trace: northTrace(300, 80),
  },
  {
    file: "v105_vilt_vagen_intill", name: "En väg intill sträckan är inte sträckan: den närmaste vägen vinner, också när den inte är märkt",
    description:
      "TROSKLAR-VILT §3.2 (#1197). Bilen kör på en väg som inte är märkt, och väg 832 går 40 m öster om den i 9 000 m, som en gammal " +
      "landsväg bredvid en motorväg. Den omärkta vägen har inget nummer i filen: den vinner, och rösten tiger. Från 12 000 m är bilens " +
      "egen väg en sträcka på väg 276. Den ligger närmast från t=538, och rösten säger 8 kilometer vid t=561. En port utan de omärkta vägarna säger väg 832.",
    hazards: [viltstracka("vst:832-1", "832", 1000, 10000, 40), viltstracka("tyst:0", "", -1000, 11900), viltstracka("vst:276-1", "276", 12000, 20200)],
    trace: medTid(northTrace(700, 80), KVALL),
  },
  {
    file: "v106_vilt_korsar_snett", name: "En väg som korsar snett följs inte i 500 meter, och viltrösten tiger om den",
    description:
      "TROSKLAR-VILT §3.2 (#1197). Väg 205 korsar bilens väg i 25 graders vinkel 3 000 m fram, inom vägtestets 30. Bilen är inom 80 m från den " +
      "från t=127 till t=143, 356 m, och rösten tiger. Bilens egen sträcka på väg 276 börjar 5 000 m fram och talar vid t=245 med 10 " +
      "kilometer. En port som inte väntar på att sträckan har följts säger väg 205.",
    hazards: [
      { id: "vst:205-1", kind: "viltstracka", road: "205", line: [[eastOf(-1690), northOf(-625)], [eastOf(1690), northOf(6625)]] },
      viltstracka("vst:276-1", "276", 5000, 15000),
    ],
    trace: medTid(northTrace(400, 80), KVALL),
  },
];

/** Canonical replay-with-updates — the reference all three test runners mirror. */
function runWithUpdates(s: (typeof scenarios)[number]): Alert[] {
  const engine = new AlertEngine(s.hazards);
  const updates = s.updates ?? [];
  let u = 0;
  const alerts: Alert[] = [];
  for (const fix of s.trace) {
    while (u < updates.length && fix.t >= updates[u].atT) {
      engine.updateHazards(updates[u].hazards);
      u++;
    }
    const a = engine.step(fix);
    if (a) alerts.push(a);
  }
  return alerts;
}

mkdirSync(new URL("./vectors/", import.meta.url), { recursive: true });
// Regenerera EN vektor: node --experimental-strip-types engine/gen-vectors.ts v24_vinterord_kod1
// Listan ovan återskapar hela vectors/ (kort #195, 18/9): en fullkörning ska lämna `git status engine/vectors/` tom.
// Ändras en vektorfil för hand ska dess scenario här ändras i samma commit — annars glider de isär igen.
const ONLY = process.argv[2];
for (const s of scenarios) {
  if (ONLY && s.file !== ONLY) continue;
  const alerts = runWithUpdates(s);
  const out = {
    name: s.name, description: s.description,
    hazards: s.hazards, ...(s.updates ? { updates: s.updates } : {}), trace: s.trace, expected: alerts,
  };
  // Skriv bara när INNEHÅLLET ändrats (kort #195): arton filer skrevs om utanför generatorn och bär andra byte för
  // samma värden — inget radslut sist, och v19:s 4.0 som JSON.stringify skriver 4. Samma tolkade JSON ⇒ filen orörd.
  const fil = new URL(`./vectors/${s.file}.json`, import.meta.url);
  const json = JSON.stringify(out, null, 1);
  const orord = existsSync(fil) && JSON.stringify(JSON.parse(readFileSync(fil, "utf8")), null, 1) === json;
  if (!orord) writeFileSync(fil, json + "\n");
  console.log(`\n=== ${s.file}: ${s.name} === ${orord ? "(oförändrad)" : "(SKRIVEN)"}`);
  if (alerts.length === 0) console.log("  (tystnad)");
  for (const a of alerts) {
    console.log(`  t=${a.t}s  ${a.kind}  ${a.distanceM} m  "${a.text}"`);
  }
}
// Kort #202: en vektorfil utan scenario här (som v18–v23 före #195) syns inte i `git status` efter en fullkörning,
// så generatorn fäller själv när den körs utan filnamn.
if (!ONLY) {
  const kanda = new Set(scenarios.map((s) => `${s.file}.json`));
  const utan = readdirSync(new URL("./vectors/", import.meta.url)).filter((f) => f.endsWith(".json") && !kanda.has(f));
  if (utan.length) {
    console.error(`Vektorfiler utan scenario i generatorn: ${utan.join(", ")} — för in dem i scenarios (kort #202).`);
    process.exit(1);
  }
}
