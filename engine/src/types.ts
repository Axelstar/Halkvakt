// Alert engine v0 — pure, deterministic, platform-free (PLAN §1, §2).
// This module must never import: clocks, randomness, network, DB, Node APIs.
// The Kotlin (and later Swift) port must pass the identical vectors in engine/vectors/.
import type { AccidentStep } from "./texts.ts";

export type HazardKind =
  | "accident"          // A3 — Trafikverket Situation/Deviation
  | "slippery_segment"  // A1 — Trafikverket RoadCondition (operator-classified)
  | "icing_point"       // A2 — WeatherMeasurepoint showing icing conditions
  | "wildlife"          // A4 — historical hotspot / fresh polisen event
  | "camera"            // A5 — TrafficSafetyCamera
  | "kandidat"          // K — kandidatens betavarning: modellerad halka per sträcka (NIVÅ 2+BLANDNING, DECISIONS #562, #577)
  | "smavag"            // S — småvägsröstens betavarning på statliga vägar utan väglagsmätning (DECISIONS #828, #844)
  | "viltstracka";      // V — viltrösten: många viltolyckor på sträckan, medan solen är nere (docs/TROSKLAR-VILT.md, DECISIONS #1190)

/** Spoken priority, highest first. Lower priority candidates are DROPPED, never queued. */
export const PRIORITY: readonly HazardKind[] = [
  "accident",
  "slippery_segment",
  "icing_point",
  "wildlife",
  "camera",
  // LAST on purpose (DECISIONS #577): every other kind outranks it, so the priority-aware cooldown can never drop or delay
  // another warning because the candidate spoke — the other kinds behave exactly as without it, and the shadow's
  // pre-registered measurements still describe what the app says about them.
  "kandidat",
  // After K (DECISIONS #828): the small-roads voice never silences or delays another warning, the candidate included.
  "smavag",
  // Last of all (TROSKLAR-VILT §5, DECISIONS #1190): it speaks of accidents in past years, and every other kind of something now.
  "viltstracka",
] as const;

export interface PointHazard {
  id: string;
  kind: Exclude<HazardKind, "slippery_segment" | "kandidat" | "viltstracka">;
  lon: number;
  lat: number;
  /** Camera: monitored direction of travel (deg). Warn only when roughly co-directional. */
  bearing?: number | null;
  meta?: {
    /** accident — vägnummer ur Trafikverket ("E18", "25"). Rösten säger VAR (Bengt+Axel 2/9). */
    road?: string | null;
    /** icing_point */
    surfaceTempC?: number | null;
    moisture?: boolean; // rain/snow/wet surface at the station
    /** icing_point — S3, efterhalkan som märkt beta (DECISIONS #222, #524): hours since the station's gauge last saw
     *  rain (`regn_h`) and the surface's fall over 30 min, positive = falling (`lutning30`). null = unknown ⇒ silent. */
    rainH?: number | null;
    fall30C?: number | null;
    /** icing_point — this point is a BRIDGE (#38): surfaceTempC/moisture come from the
     *  nearest road weather station; bridges freeze first, so the threshold is +3 °C. */
    bridge?: boolean;
    /** icing_point bridge, the new rule (DECISIONS #1101, #1106, #1107): the publisher has decided that the bridge speaks, so the
     *  engine adds no threshold. `station` is the station the bridge reads, one hazard per station in the repeat rule (villkor 3);
     *  `lines` are the bridge's lines, one per OpenStreetMap way (a motorway bridge has one per carriageway), for the road test
     *  (villkor 4) and the silence near a halka warning (villkor 5). */
    station?: string;
    lines?: [number, number][][];
    /** wildlife */
    active?: boolean;   // precomputed by data layer (season × hour); default true
    /** wildlife — the animal in Trafikverket's report ("älg", live.json `djur`), or null when it names none. The voice says it
     *  (DECISIONS #1190). */
    art?: string | null;
    /** camera */
    speedLimitKmh?: number | null;
    /** accident — Trafikverket SeverityCode. Measured range in our archive:
     *  1 Ingen påverkan, 2 Liten påverkan, 4 Stor påverkan, 5 Mycket stor påverkan.
     *  (Code 3 has never appeared.) null = unclassified ⇒ treated as mild. */
    severityCode?: number | null;
    /** accident — Trafikverket EndTime pre-formatted as "HH:MM" Europe/Stockholm by the
     *  data layer. The engine reads no clocks and knows no timezones (see header), so the
     *  string arrives ready to speak or not at all. */
    endTimeLocal?: string | null;
  };
}

export interface SegmentHazard {
  id: string;
  kind: "slippery_segment";
  /** WGS84 [lon, lat] polyline. */
  line: [number, number][];
  meta?: {
    /** Trafikverket ConditionCode: 1 Normalt, 2 Besvärligt, 3 Mycket besvärligt, 4 Extremt. */
    code?: number | null;
    /** ConditionInfo strings, e.g. ["Is", "Snöfläckar"]. */
    info?: string[];
    /** The stretch's road, "E4" or "40" (live.json `road`, DECISIONS #882); the voice says it (DECISIONS #965). */
    road?: string | null;
  };
}

/** K — one road stretch where the candidate's rule says `varnar` (live.json `kandidat`, DECISIONS #576). The threshold lives
 *  in the database rule; the engine only gets the warning points. One hazard per stretch, so the repeat rule holds per stretch,
 *  not per point (the points sit about every 2 km). */
export interface KandidatHazard {
  id: string;
  kind: "kandidat";
  /** WGS84 [lon, lat] of the stretch's warning points. */
  points: [number, number][];
  /** The A1 hazard on the same stretch (`seg:<id>`). The candidate stays silent for kandidatEfterHalkaS after that one spoke
   *  (DECISIONS #581). */
  segmentHazardId?: string;
}

/** S — one state road without road-condition measurement (DECISIONS #828, #844): its points in order along the road (the point
 *  file's road and order) and the indices of those the database rule says varnar. The roads WITHOUT a warning point belong here
 *  too: the engine first decides which road the car is on, among all of them, and only then lets that road's warning points ahead
 *  speak — so a car on a main road 100 m from a small road is not warned for it (measured 12/11 in halkvakt-kuvos: with K's corridor
 *  alone most small-road warnings on main-road drives were for another road). */
export interface SmavagHazard {
  id: string;
  kind: "smavag";
  /** WGS84 [lon, lat] of the road's points, in order along the road. */
  points: [number, number][];
  /** Indices into points that warn, ascending. */
  warn: number[];
  /** The road's number, "E4" or "1052" (the point file's `nummer`, DECISIONS #965); the voice says it. */
  road?: string | null;
}

/** V — one stretch of a state road with many wildlife accidents (docs/TROSKLAR-VILT.md §2, DECISIONS #1190), read from the
 *  stretch file (viltstrackfil.ts). It warns while the car is ON it, not ahead of it, and says how much of it is left. */
export interface ViltstrackaHazard {
  id: string;
  kind: "viltstracka";
  /** The road's number, "E22" or "276"; the voice says it. "" is a state road beside a stretch that is not one itself: never
   *  spoken, only there so that the road nearest the car wins (DECISIONS #1197). */
  road: string;
  /** WGS84 [lon, lat] polyline along the road from one end of the stretch to the other, the gaps included. */
  line: [number, number][];
}

export type Hazard = PointHazard | SegmentHazard | KandidatHazard | SmavagHazard | ViltstrackaHazard;

export interface Fix {
  /** Seconds. Any epoch; only deltas matter. Engine reads no clocks. */
  t: number;
  lon: number;
  lat: number;
  /** Optional; derived from consecutive fixes when absent. */
  speedKmh?: number;
  headingDeg?: number;
  /** Optional: metres above sea level, sent only when the platform says the value is valid (iOS verticalAccuracy > 0, Android
   *  hasAltitude()). Used for one thing: a phone above maxAltitudeM is not in a car. */
  altitudeM?: number;
  /** Optional: the radius of uncertainty of the position in metres, as the phone reports it (iOS horizontalAccuracy, Android
   *  accuracy). A fix worse than maxAccuracyM is not a car's GPS position and is dropped. The apps always send it; the shadow
   *  engine and the vectors without it are evaluated as before. */
  accuracyM?: number;
  /** Optional: Unix seconds. Used for one thing, the height of the sun at the car (V). t may count from anything, so it cannot be
   *  used for that; without utcS the wildlife stretches are silent. */
  utcS?: number;
}

export interface Alert {
  t: number;
  hazardId: string;
  kind: HazardKind;
  /** Great-circle metres to the hazard at the moment of speaking, rounded. V: metres left of the stretch in the driving direction,
   *  since the car is on it. */
  distanceM: number;
  text: string;
  /** Serious accidents only: which of the two-step calls this is (DECISIONS #28). Absent for
   *  every other alert, so the log shape of all other vectors is unchanged. The warning card
   *  shows it as a stage chip (design handoff 2/10, DECISIONS #443). */
  step?: AccidentStep;
  /** S3: the frost-risk call came from the post-rain beta rule, not from surface + moisture (DECISIONS #524). K: always —
   *  the candidate is a beta warning (DECISIONS #562). Absent otherwise, so the log shape of every other vector is unchanged.
   *  The warning card marks it as beta. */
  beta?: true;
}

export interface EngineConfig {
  corridorHalfAngleDeg: number; // how far off-heading a hazard may sit and still count as "ahead"
  minSpeedKmh: number;          // below this we do not evaluate (parking-lot jitter guard)
  /** Ej bil: above this speed, or above this altitude when the fix carries one, the phone cannot be in a car on a Swedish road
   *  (a plane, a fast train) and the step is silent. Proposed start values, not yet a decision: 160 km/h is the highest speed
   *  limit (120) plus a third; 1 500 m is the highest public road (just under 1 000 m) plus half, which also covers Android's
   *  altitude being measured from the ellipsoid (20–40 m above sea level in Sweden) and the error of a GPS altitude. */
  maxSpeedKmh: number;
  maxAltitudeM: number;
  /** GPS-kvalitet: a fix whose reported accuracy is worse than this is dropped before the engine touches its memory. Proposed
   *  start value, not yet a decision: 50 m lies below what a phone reports for a position from wifi (an iPhone says 65 m) or
   *  from the cell mast (hundreds of metres), and above a car's GPS in a city street (10–30 m). It is an eighth of the
   *  shortest lead (400 m). */
  maxAccuracyM: number;
  globalCooldownS: number;      // max 1 spoken alert per this window — hard, no exceptions
  repeatMinS: number;           // same hazard silent for at least this long ...
  repeatMinM: number;           // ... AND until this much further driven (both must have elapsed)
  cameraTriggerM: number;       // A5 fires at this distance
  accidentMaxAheadM: number;    // A3 eligibility horizon = the EARLY call for serious accidents
  /** A3 grading (DECISIONS #28). severityCode >= this ⇒ serious ⇒ two-step warning. */
  accidentSeriousMinSeverity: number;
  /** A3 second step: the reminder distance for serious accidents. */
  accidentNearM: number;
  warnLeadS: number;            // A1/A2/A4 lead time; distance = speed × this, clamped:
  leadMinM: number;
  leadMaxM: number;
  segmentSampleM: number;       // polyline sampling step for corridor tests
  cameraBearingToleranceDeg: number; // co-directionality gate for cameras with known bearing
  /** S3, efterhalkan som märkt beta (DECISIONS #222): surface within [min, max] °C, fallen at least fall30 °C in 30 min,
   *  and rain within regnH hours. Start values written before the frost, frozen by the calibration (#468). */
  efterhalkaYtaMinC: number;
  efterhalkaYtaMaxC: number;
  efterhalkaFall30C: number;
  efterhalkaRegnH: number;
  /** K (DECISIONS #581, Bengt 16/10 "bygg c"): seconds the candidate stays silent after the A1 warning for the same stretch spoke.
   *  Removes the back-to-back double (A1, then the candidate 10 s later); keeps the later call deep inside a long stretch. */
  kandidatEfterHalkaS: number;
  /** Taket (DECISIONS #584, #606): the candidate speaks at most once per kandidatTakS, whatever the stretch. Built ahead of the
   *  reading 2/11; merged only if more than 10 % of the follow-ups fall within 10 minutes, or the sample is too small. */
  kandidatTakS: number;
  /** Halkzonen (kort #360, DECISIONS #621, #624): two slippery stretches whose lines lie within halkZonM of each other count as one
   *  zone for the repeat rule. A new halka warning stays silent while a neighbour's warning is not yet re-armed (10 min AND 5 km),
   *  so three stretches meeting at a junction speak once, and a long zone still repeats like a long stretch (#103). */
  halkZonM: number;
  /** A1, the road test (Skeppsbron 24/11): a slippery stretch may speak only when the fix lies within halkaPaM of one of the straight
   *  lines of the stretch, or of its first or last line drawn straight on beyond the end, and the heading is at most
   *  halkaPaGrader from that line's direction either way. A stretch on a parallel or crossing road, or one that merely lies
   *  ahead in the corridor, stays silent. */
  halkaPaM: number;
  halkaPaGrader: number;
  /** S, the road test (DECISIONS #844, measured 12/11): the car is on a small road when its fix lies within smavagPaM of the straight
   *  line between two neighbouring points of the road, at most smavagPaGrader from the line's direction either way, for
   *  smavagPaFixar fixes in a row. Neighbours farther apart than smavagKordaMaxM have no line between them. */
  smavagPaM: number;
  smavagPaGrader: number;
  smavagPaFixar: number;
  smavagKordaMaxM: number;
  /** S, one call per slippery area and then silence (DECISIONS #828): after a small-roads call the voice stays silent until BOTH
   *  smavagTystS and smavagTystM have passed, whatever the road. The cap chosen from the backtest (DECISIONS #863,
   *  halkvakt-kuvos F60). */
  smavagTystS: number;
  smavagTystM: number;
  /** Bridges, villkor 4 (DECISIONS #1101, #1107): a bridge speaks only when the fix lies within broPaM of its line, or of its first
   *  or last line drawn straight on beyond the end, at most broPaGrader from that line's direction either way: the halka road
   *  test (#963) with the bridge's numbers. */
  broPaM: number;
  broPaGrader: number;
  /** Bridges, villkor 3 (DECISIONS #1101, #1107): every bridge that reads the same station is one hazard in the repeat rule, and
   *  it re-arms after broStationTystS as well as after the repeat rule's 10 min and 5 km. Whatever the station, at most one bridge
   *  call per broTakS, the safety net until the shadow's cadence gives the number (#200). */
  broStationTystS: number;
  broTakS: number;
  /** V, the wildlife stretches (docs/TROSKLAR-VILT.md §2–§5, DECISIONS #1190; a number changes only with a new decision by Bengt
   *  and Axel). The sun is down when its height at the car is below viltSolGrader. The car is on the stretch's road when the fix
   *  lies within viltPaM of its line and the heading within viltPaGrader of the line's direction, either way, and no other line is
   *  nearer. The voice speaks when the car has followed the stretch for viltFoljtM (#1197), only while at least viltMinKvarM is left, again after viltUpprepaS when at least viltUpprepaKvarM is left, and
   *  not until viltVantaS after another kind of warning. */
  viltSolGrader: number;
  viltPaM: number;
  viltPaGrader: number;
  viltFoljtM: number;
  viltMinKvarM: number;
  viltUpprepaS: number;
  viltUpprepaKvarM: number;
  viltVantaS: number;
}

export const DEFAULT_CONFIG: EngineConfig = {
  corridorHalfAngleDeg: 35,
  minSpeedKmh: 15,
  maxSpeedKmh: 160,
  maxAltitudeM: 1500,
  maxAccuracyM: 50,
  // 10 s (var 45 t.o.m. 13/9, #127): härlett ur kamerornas minimidistans i samma
  // riktning — 520 m ⇒ 15,6 s vid 120 km/h. Spärren är dessutom prioritetsmedveten nu.
  globalCooldownS: 10,
  repeatMinS: 600,   // 10 min ...
  repeatMinM: 5000,  // ... / 5 km (PLAN §1)
  cameraTriggerM: 500,
  accidentMaxAheadM: 10_000,
  accidentSeriousMinSeverity: 5, // "Mycket stor påverkan" only (Axel 31/8, DECISIONS #30a: 4 made two-step the norm)
  accidentNearM: 2_000,
  warnLeadS: 30,
  leadMinM: 400,
  leadMaxM: 3000,
  segmentSampleM: 100,
  // 60° (var 100° t.o.m. 1/9): 100 gav ett fönster på 200° — mer än en halvcirkel — så en
  // kamera som bevakar MÖTANDE trafik gled in så fort vägen svängde 30°. Bengt på E4:
  // "den mäter alltid mot kameran i motsatt färdriktning". Mätt på publicerad data: 382 av
  // 388 kamerapar inom 300 m pekar isär >135°, dvs. riktningen är tillförlitlig — grinden
  // var bara för vid. 60° släpper igenom egen riktning i kurvor och på ramper och stänger
  // ute mötande.
  cameraBearingToleranceDeg: 60,
  // S3 (DECISIONS #222, #524): betans startvärden — samma tal som sql/028 och uppspelningen (kontraktsgrinden).
  efterhalkaYtaMinC: 1.0,
  efterhalkaYtaMaxC: 3.0,
  efterhalkaFall30C: 0.8,
  efterhalkaRegnH: 2.0,
  // K (DECISIONS #581): 2 min — täcker spärrens 10 s med god marginal men inte de sena fallen långt in på en sträcka (22–44 min
  // i lägesfilen 04:40 16/10). Samma tal i Types.kt och Engine.swift (kontraktsgrinden).
  kandidatEfterHalkaS: 120,
  // Taket (DECISIONS #584, #606): 10 min — motorns gräns för att upprepa en och samma fara (repeatMinS). Samma tal i Types.kt och
  // Engine.swift (kontraktsgrinden).
  kandidatTakS: 600,
  // Halkzonen (DECISIONS #624): 500 m — all 17 close pairs in the shadow log lay within 451 m, and no pair at all between 500 m and
  // 2 km (#621). Samma tal i Types.kt och Engine.swift (kontraktsgrinden).
  halkZonM: 500,
  // A1, the road test: the small roads' numbers (DECISIONS #844), 80 m and 30°. The published lines are simplified by at most
  // 0.0005° (56 m north–south, 28 m east–west at 60° N; publicera), so 80 m leaves room for the car's own error. Samma tal i
  // Types.kt och Engine.swift (kontraktsgrinden).
  halkaPaM: 80,
  halkaPaGrader: 30,
  // S (DECISIONS #844): 80 m, chosen 12/11 from the measurement in halkvakt-kuvos on the real roads (Lastkajen) and on main-road
  // drives, between 50 and 120 m. Under the 100 m that separates group N's roads from the road-condition stretches (#828). Samma tal
  // i Types.kt och Engine.swift (kontraktsgrinden).
  smavagPaM: 80,
  smavagPaGrader: 30,
  smavagPaFixar: 3,
  smavagKordaMaxM: 3000,
  // S (DECISIONS #828, #844, #863): the cap, 30 min and 20 km, chosen by Bengt 14/11 from the backtest (halkvakt-kuvos F60).
  // Samma tal i Types.kt och Engine.swift (kontraktsgrinden).
  smavagTystS: 1800,
  smavagTystM: 20000,
  // Bridges (DECISIONS #1101, #1107; Axel's yes 11/12): about 40 m and 30° from the bridge's line, the next bridge from the same
  // station after 30 min, and at most one bridge call per 10 min. Samma tal i Types.kt och Engine.swift (kontraktsgrinden).
  broPaM: 40,
  broPaGrader: 30,
  broStationTystS: 1800,
  broTakS: 600,
  // V (docs/TROSKLAR-VILT.md, DECISIONS #1190, #1197). Samma tal i Types.kt och Engine.swift (kontraktsgrinden).
  viltSolGrader: -0.833,
  viltPaM: 80,
  viltPaGrader: 30,
  viltFoljtM: 500,
  viltMinKvarM: 1500,
  viltUpprepaS: 1200,
  viltUpprepaKvarM: 5000,
  viltVantaS: 60,
};
