// ═══ GENERERAD av scripts/bundle-favoriter.ts — ÄNDRA INTE HÄR ═══
// Källor: engine/src/{types,geo,segment,texts,engine,rutfilter,snapshot}.ts + publish/rapport-core.ts + supabase/functions/favoriter/main.ts

// ═══ engine/src/types.ts ═══
// Alert engine v0 — pure, deterministic, platform-free (PLAN §1, §2).
// This module must never import: clocks, randomness, network, DB, Node APIs.
// The Kotlin (and later Swift) port must pass the identical vectors in engine/vectors/.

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


// ═══ engine/src/geo.ts ═══
// Minimal geodesy for the alert engine. WGS84 throughout, metres out.
// Haversine is accurate to ~0.5 % — far inside our tolerances (alerts are 100s of metres).

const R = 6_371_000; // mean Earth radius, metres
const D2R = Math.PI / 180;

export interface LonLat { lon: number; lat: number; }

export function haversineM(a: LonLat, b: LonLat): number {
  const dLat = (b.lat - a.lat) * D2R;
  const dLon = (b.lon - a.lon) * D2R;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Initial great-circle bearing a→b, degrees [0, 360). */
export function bearingDeg(a: LonLat, b: LonLat): number {
  const φ1 = a.lat * D2R, φ2 = b.lat * D2R, dλ = (b.lon - a.lon) * D2R;
  const y = Math.sin(dλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ);
  const θ = Math.atan2(y, x) / D2R;
  return (θ + 360) % 360;
}

/** Metres from p to the straight segment a–b, in a flat plane around p (equirectangular, the Earth radius above). Exact enough for
 *  the small roads' road test (DECISIONS #844), whose lines are at most a few kilometres and whose margin is 80 m. The same
 *  arithmetic in Engine.kt and Engine.swift, step for step. */
export function distToSegmentM(p: LonLat, a: LonLat, b: LonLat): number {
  const kx = R * D2R * Math.cos(p.lat * D2R), ky = R * D2R;
  const ax = (a.lon - p.lon) * kx, ay = (a.lat - p.lat) * ky;
  const dx = (b.lon - a.lon) * kx, dy = (b.lat - a.lat) * ky;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** How far along the segment a–b the point nearest p lies, 0 at a and 1 at b: distToSegmentM's t. */
export function andelLangs(p: LonLat, a: LonLat, b: LonLat): number {
  const kx = R * D2R * Math.cos(p.lat * D2R), ky = R * D2R;
  const ax = (a.lon - p.lon) * kx, ay = (a.lat - p.lat) * ky;
  const dx = (b.lon - a.lon) * kx, dy = (b.lat - a.lat) * ky;
  const l2 = dx * dx + dy * dy;
  return l2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
}

/** Absolute angular difference, degrees [0, 180]. */
export function angDiffDeg(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/**
 * Is point p inside the forward corridor from `pos` along `headingDeg`?
 * Very-near points (< nearM) count as ahead: bearing is numerically unstable there,
 * and something 20 m away is on top of us regardless of angle.
 */
export function isAhead(
  pos: LonLat, headingDeg_: number, p: LonLat, halfAngleDeg: number, nearM = 30,
): { ahead: boolean; distM: number } {
  const distM = haversineM(pos, p);
  if (distM < nearM) return { ahead: true, distM };
  const ahead = angDiffDeg(bearingDeg(pos, p), headingDeg_) <= halfAngleDeg;
  return { ahead, distM };
}

export interface Box { minLon: number; maxLon: number; minLat: number; maxLat: number; }

/** The smallest lon/lat box around the points (an empty list gives an infinitely distant box). */
export function boxOf(pts: LonLat[]): Box {
  const b = { minLon: Infinity, maxLon: -Infinity, minLat: Infinity, maxLat: -Infinity };
  for (const p of pts) {
    if (p.lon < b.minLon) b.minLon = p.lon;
    if (p.lon > b.maxLon) b.maxLon = p.lon;
    if (p.lat < b.minLat) b.minLat = p.lat;
    if (p.lat > b.maxLat) b.maxLat = p.lat;
  }
  return b;
}

/**
 * A lower bound on haversineM(p, q) for every q in the box — never more than the true distance (kort #375). The larger of two
 * bounds: the latitude gap alone (s ≥ sin²(Δφ/2)), and the longitude gap at the most poleward latitude involved
 * (s ≥ cos φ₁ cos φ₂ sin²(Δλ/2) ≥ cos² φmax sin²(Δλ/2)).
 */
export function minDistToBoxM(p: LonLat, b: Box): number {
  const dLat = p.lat < b.minLat ? b.minLat - p.lat : p.lat > b.maxLat ? p.lat - b.maxLat : 0;
  const dLon = p.lon < b.minLon ? b.minLon - p.lon : p.lon > b.maxLon ? p.lon - b.maxLon : 0;
  const latMax = Math.max(Math.abs(p.lat), Math.abs(b.minLat), Math.abs(b.maxLat));
  const lonM = 2 * R * Math.asin(Math.min(1, Math.cos(latMax * D2R) * Math.sin(Math.min(Math.PI, dLon * D2R) / 2)));
  return Math.max(R * dLat * D2R, lonM);
}

/**
 * Half-widths in degrees of a lat/lon window around the points that holds every position within distM of one of them — the
 * engine's grid (DECISIONS #795). Exact for a position with latitude in [−90, 90] and longitude in [−180, 180], from the haversine
 * sum s = sin²(Δφ/2) + cos φ₁ cos φ₂ sin²(Δλ/2) and d = 2R·asin √s with d ≤ distM < πR:
 *   · s ≥ sin²(Δφ/2) gives d ≥ R|Δφ|, so |Δφ| ≤ distM / R = dLat;
 *   · both latitudes then lie in the window, where cos φ ≥ cos φmax > 0, so |sin(Δλ/2)| ≤ sin(distM / 2R) / cos φmax = k;
 *   · k < 1 leaves |Δλ| ≤ 2·asin k = dLon or |Δλ| ≥ 360° − dLon, and the second needs a longitude outside [−180, 180] when every
 *     point's |lon| + dLon < 180 (no way round the back of the antimeridian).
 * null when no window proves anything — distM not in [0, πR), the window reaching a pole (φmax ≥ 90° or k ≥ 1) or the
 * antimeridian, or no finite point — and the caller must then treat the points as reachable from everywhere. A point with a
 * non-finite coordinate is skipped: haversineM is NaN for it, and NaN is never within a distance.
 */
export function reachWindow(pts: LonLat[], distM: number): { dLat: number; dLon: number } | null {
  if (!(distM >= 0 && distM < Math.PI * R)) return null;
  let minLat = Infinity, maxLat = -Infinity, maxAbsLon = -Infinity;
  for (const p of pts) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (Math.abs(p.lon) > maxAbsLon) maxAbsLon = Math.abs(p.lon);
  }
  const dLat = distM / R / D2R;
  const latMax = Math.max(Math.abs(minLat - dLat), Math.abs(maxLat + dLat));
  if (!(latMax < 90)) return null;
  const k = Math.sin(distM / (2 * R)) / Math.cos(latMax * D2R);
  if (!(k < 1)) return null;
  const dLon = (2 * Math.asin(k)) / D2R;
  if (!(maxAbsLon + dLon < 180)) return null;
  return { dLat, dLon };
}

/** Resample a polyline to points at most stepM apart (vertices always included). */
export function samplePolyline(line: [number, number][], stepM: number): LonLat[] {
  const out: LonLat[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = { lon: line[i][0], lat: line[i][1] };
    out.push(a);
    if (i === line.length - 1) break;
    const b = { lon: line[i + 1][0], lat: line[i + 1][1] };
    const segLen = haversineM(a, b);
    const n = Math.floor(segLen / stepM);
    for (let k = 1; k <= n; k++) {
      const f = (k * stepM) / segLen;
      if (f >= 1) break;
      // Linear interpolation in lon/lat — fine at ≤100 m steps in Sweden.
      out.push({ lon: a.lon + (b.lon - a.lon) * f, lat: a.lat + (b.lat - a.lat) * f });
    }
  }
  return out;
}


// ═══ engine/src/segment.ts ═══
// Segmentprognosen — vad vägytan är MELLAN stationerna (kort #38b steg 4, DECISIONS #322/#324/#325).
//
// Rå avståndsviktning, ingen offset: vägpunktsgrinden 23/9 (DECISIONS #324) visade att grannarnas yttemperatur
// viktad 1/km, upp till fem ankare inom 50 km, klarar grind A:s mått utan målets historik (A1 0,71 °C, A2 3,8 %,
// A3 0,0 %) — lika bra som den lärda offseten. Ankarna är grind A:s population (#75, radvakten, karantänen), som
// skuggmotorn hämtar ur databasen (sql/032 vagpunkt_ankare). Rent och plattformsfritt som resten av motorn;
// skuggmotorn buntar filen (scripts/bundle-skuggmotor.ts). Telefonen kör den inte — prognosen är loggad, aldrig
// hörd, tills domen i mars 2027 (TROSKLAR-SKUGGAN §4: karta och förstärkare, aldrig röst ensam).
//
// Utdata per provpunkt var STEG_KM längs rutten, kompakt för databasens skull:
//   [km, yta, narm, n, status, frys, spr]
//   km     läge längs rutten (km)
//   yta    skattad yttemperatur (°C, en decimal) eller null när inget ankare når
//   narm   avstånd till närmaste bidragande ankare (km, en decimal) eller null
//   n      antal bidragande ankare (0–5)
//   status 2 = uppmätt (ankare inom UPPMATT_KM, facitradien i §2) · 1 = modellerat · 0 = okänt (inget ankare inom MAX_KM)
//   frys   1 när yta ≤ FRYS_C (A3:s klassgräns), annars 0 — "prognosen flaggade segmentet" i §2:s mening
//   spr    ankarnas spridning: störst minus minst bidragande ankares yta (°C, en decimal), 0 med ett ankare, null utan
//          ankare — spridningsgrindens underlag (TROSKLAR-SKUGGAN §3, DECISIONS #474). Loggas rå: status och frys bär
//          INTE grinden, domen räknar (DECISIONS #196). Rader loggade före spridningen har sex fält.
// Tidsdelen (risk vid beräknad ankomsttid, §1) är INTE med: grinden bevisade den rumsliga delen, inget har prövat
// den tidsliga. Kolumnen loggar nuläget per segment; tiden väntar på trendregeln (kort #88).

export type Ankare = { id: string; lon: number; lat: number; yta: number };
export type Provpunkt = [number, number | null, number | null, number, 0 | 1 | 2, 0 | 1, number | null];
export type Prognos = { steg_km: number; p: Provpunkt[] };

export const STEG_KM = 2;        // provpunkt var annan kilometer — facit matchas inom 2 km (§2)
const K_NEIGHBOURS = 5;          // som grind A (publish/grind-a.ts) — kontraktsgrinden vaktar
export const MAX_KM = 50;        // bortom det är en station väder, inte ankare — som grind A (rutfiltret läser den, #360)
export const UPPMATT_KM = 2;     // §2:s facitradie: ett ankare så nära är en mätning, inte en modell
export const FRYS_C = 1;         // A3:s klassgräns (TROSKLAR-SKUGGAN §3)

/** Provpunkter var stegKm längs linjen, med läget i km. Sista brytpunkten alltid med. */
export function provpunkter(line: [number, number][], stegKm = STEG_KM): { km: number; lon: number; lat: number }[] {
  const ut: { km: number; lon: number; lat: number }[] = [];
  let kum = 0, nasta = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = { lon: line[i][0], lat: line[i][1] }, b = { lon: line[i + 1][0], lat: line[i + 1][1] };
    const seg = haversineM(a, b) / 1000;
    while (seg > 0 && nasta <= kum + seg) {
      const f = (nasta - kum) / seg;
      ut.push({ km: nasta, lon: a.lon + (b.lon - a.lon) * f, lat: a.lat + (b.lat - a.lat) * f });
      nasta += stegKm;
    }
    kum += seg;
  }
  if (line.length && (!ut.length || ut[ut.length - 1].km < kum)) {
    const s = line[line.length - 1];
    ut.push({ km: Math.round(kum * 10) / 10, lon: s[0], lat: s[1] });
  }
  return ut;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

/** En provpunkt: de K närmaste ankarna inom MAX_KM, viktade 1/max(km, 1) — grind A:s grannvikt, ordagrant. Spridningen är
 *  störst minus minst av samma ankares yta, som grind A:s `spridning` utan offset (kuvösens L1 för RÅ, DECISIONS #471). */
export function skatta(p: { lon: number; lat: number }, ankare: Ankare[]): { yta: number | null; narm: number | null; n: number; spr: number | null } {
  const nara: { km: number; yta: number }[] = [];
  for (const a of ankare) {
    const km = haversineM(p, a) / 1000;
    if (km <= MAX_KM) nara.push({ km, yta: a.yta });
  }
  nara.sort((x, y) => x.km - y.km);
  const k = nara.slice(0, K_NEIGHBOURS);
  if (!k.length) return { yta: null, narm: null, n: 0, spr: null };
  let w = 0, s = 0, hi = -Infinity, lo = Infinity;
  for (const a of k) { const v = 1 / Math.max(a.km, 1); w += v; s += v * a.yta; if (a.yta > hi) hi = a.yta; if (a.yta < lo) lo = a.yta; }
  return { yta: s / w, narm: k[0].km, n: k.length, spr: hi - lo };
}

export type Holdout = [number, string, number, number | null, number | null, number, number | null];

/** Närmaste punkt på linjen: avstånd (km) och läge längs linjen (km), i en lokal planprojektion per delsträcka. */
export function narmastLangs(p: { lon: number; lat: number }, line: [number, number][]): { km: number; vid: number } {
  let best = Infinity, vid = 0, kum = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1];
    const c = Math.cos(((ay + by) / 2) * Math.PI / 180);
    const X = (x: number, y: number): [number, number] => [(x - ax) * c * 111.32, (y - ay) * 110.57];
    const B = X(bx, by), P = X(p.lon, p.lat);
    const l2 = B[0] ** 2 + B[1] ** 2;
    const t = l2 > 0 ? Math.max(0, Math.min(1, (P[0] * B[0] + P[1] * B[1]) / l2)) : 0;
    const d = Math.hypot(P[0] - t * B[0], P[1] - t * B[1]);
    const seg = haversineM({ lon: ax, lat: ay }, { lon: bx, lat: by }) / 1000;
    if (d < best) { best = d; vid = kum + t * seg; }
    kum += seg;
  }
  return { km: best, vid };
}

/** HOLDOUT (kort #38b 4c, DECISIONS #326): varje ankare inom UPPMATT_KM av rutten skattas ur de ÖVRIGA ankarna — samma
 *  leave-one-out som grind A, varje varv — och loggas med sin egen mätning. Inget tas bort ur prognosen ovan: stationen
 *  bär prognosen för alla andra punkter och är facit för sin egen (TROSKLAR-SKUGGAN §2: stationen får fälla).
 *  Rad: [km längs rutten, id, mätt yta, skattad yta, avstånd till närmaste övriga ankare, antal ankare, de övrigas spridning]. */
export function holdoutRader(line: [number, number][], ankare: Ankare[]): Holdout[] {
  const ut: Holdout[] = [];
  for (const a of ankare) {
    const n = narmastLangs(a, line);
    if (n.km > UPPMATT_KM) continue;
    const s = skatta(a, ankare.filter((o) => o.id !== a.id));
    ut.push([r1(n.vid), a.id, a.yta, s.yta === null ? null : r1(s.yta), s.narm === null ? null : r1(s.narm), s.n,
             s.spr === null ? null : r1(s.spr)]);
  }
  ut.sort((x, y) => x[0] - y[0]);
  return ut;
}

/** Hela rutten: en rad per provpunkt. Flaggan sätts på den oavrundade skattningen. */
export function segmentPrognos(line: [number, number][], ankare: Ankare[], stegKm = STEG_KM): Prognos {
  const p: Provpunkt[] = provpunkter(line, stegKm).map((pp) => {
    const s = skatta(pp, ankare);
    const status: 0 | 1 | 2 = s.narm === null ? 0 : s.narm <= UPPMATT_KM ? 2 : 1;
    const frys: 0 | 1 = s.yta !== null && s.yta <= FRYS_C ? 1 : 0;
    return [pp.km, s.yta === null ? null : r1(s.yta), s.narm === null ? null : r1(s.narm), s.n, status, frys,
            s.spr === null ? null : r1(s.spr)];
  });
  return { steg_km: stegKm, p };
}

// KANDIDATENS TAKT (DECISIONS #573, NIVA2-LIVE steg 7). Skuggan loggar de sträckor där kandidatens regel (sql/056
// kandidat_regel) varnar och som rutten passerar — en gång per sträcka och körning, i körordning — så att takten kan läsas
// innan rösten byggs (DECISIONS #200: taket kommer ur mätningen). En sträcka räknas när en av dess varnande vägpunkter ligger
// inom UPPMATT_KM av rutten, samma 2 km som §2 matchar facit med; rutterna är raka linjer mellan stationer, inte vägarna, så
// takten är en uppskattning. Tiden är läget längs rutten vid traceAlong:s fart.
//   Rad: [t (s från rutens start), sträcka, km längs rutten, avstånd till rutten (km), antal varnande punkter inom 2 km]
export type KandidatPassage = [number, string, number, number, number];

export function kandidatLangsRutten(punkter: { segment_id: string; lon: number; lat: number }[], line: [number, number][],
  kmh = 80): KandidatPassage[] {
  const bast = new Map<string, { vid: number; km: number; n: number }>();
  for (const p of punkter) {
    const n = narmastLangs(p, line);
    if (n.km > UPPMATT_KM) continue;
    const b = bast.get(p.segment_id);
    if (!b) bast.set(p.segment_id, { vid: n.vid, km: n.km, n: 1 });
    else { b.n++; if (n.km < b.km) { b.km = n.km; b.vid = n.vid; } }
  }
  return [...bast].map(([seg, b]): KandidatPassage => [Math.round(b.vid / kmh * 3600), seg, r1(b.vid), r1(b.km), b.n])
    .sort((x, y) => x[0] - y[0]);
}


// ═══ engine/src/texts.ts ═══
// Spoken Swedish copy (PLAN §1 taxonomy). Phrasing rule, hard:
// segment sources may claim "på vägen framför dig"; point sources only "framöver".

/**
 * Which utterance of a serious accident this is (DECISIONS #28, "Olyckslyftet").
 *   "early"    — the first call, made far out while exits still remain. Carries the
 *                routing decision ("Överväg annan väg") because this is the only
 *                moment the driver can still act on it.
 *   "reminder" — the second call at close range, AFTER an early call was spoken.
 *                Short by design: the decision is already made, this is just speed.
 *   "late"     — close range with NO early call (driver joined the road inside the
 *                early horizon). Must still say WHAT it is — otherwise this driver
 *                gets strictly less information than one who came from further away.
 * Mild accidents and every other hazard kind ignore this.
 */
export type AccidentStep = "early" | "reminder" | "late";

/** " på E18" / " på väg 25" / "" — tomt när vägnumret saknas. */
export function roadPhrase(road?: string | null): string {
  const r = (road ?? "").trim();
  if (!r) return "";
  return /^[A-Za-zÅÄÖåäö]/.test(r) ? ` på ${r}` : ` på väg ${r}`;
}

/** S3, efterhalkan som märkt beta (DECISIONS #222, #524, TROSKLAR-KOMBINATIONEN §7). "Halkvakt tror" säger att det är en
 *  gissning ur regn och fall, inte en uppmätt frysning; punktkälla ⇒ "framöver". */
export const EFTERHALKA_TEXT = "Halkvakt tror: frysrisk framöver.";

/** K, kandidatens betavarning (DECISIONS #562, #573: texten godkänd av Bengt 15/10). Modellerad, aldrig uppmätt — därför
 *  "Halkvakt tror" och "framöver", aldrig ett avstånd. */
export const KANDIDAT_TEXT = "Halkvakt tror: halka framöver.";

/** S, småvägsröstens betavarning (DECISIONS #828: texten beställd av Bengt och signerad med Axel 10/11; utan "Betavarning:" sedan
 *  Bengt 25/11, DECISIONS #966). Modellerad på vägar utan
 *  mätning, en punktkälla — därför "framöver" och aldrig ett avstånd. */
export const SMAVAG_TEXT = "Risk för halka på småvägarna framöver.";

/** A1 when the report names no ice, snow, frost, slush or slipperiness: Trafikverket's class 2 is "Besvärligt (risk för)", and
 *  "halka rapporterad" overstated a wet road (Axel 24/11). Which line a stretch gets is halkaRapporterad in engine.ts. Segment
 *  source ⇒ "på vägen framför dig". */
export const HALKRISK_TEXT = "Risk för halka på vägen framför dig.";

/** A1 and S with the road's number when the data has one (Bengt 25/11, DECISIONS #965; kort #660, #661): "Varning: halka rapporterad
 *  på väg 40 framför dig.", "Risk för halka på E4 framför dig.", "Risk för halka på väg 1052 framöver." Without a number
 *  the lines are the ones above. */
export function halkaText(rapporterad: boolean, road?: string | null): string {
  const on = roadPhrase(road);
  if (!on) return rapporterad ? "Varning: halka rapporterad på vägen framför dig." : HALKRISK_TEXT;
  return rapporterad ? `Varning: halka rapporterad${on} framför dig.` : `Risk för halka${on} framför dig.`;
}
export function smavagText(road?: string | null): string {
  const on = roadPhrase(road);
  return on ? `Risk för halka${on} framöver.` : SMAVAG_TEXT;
}

/** V, the wildlife stretches (docs/TROSKLAR-VILT.md §1, DECISIONS #1190; Axel's text). A line source knows its own length, so it
 *  may say it: the whole kilometres left in the driving direction. "Många viltolyckor", never a raised risk: the stretches are
 *  chosen by accidents per kilometre of road, not per car (DECISIONS #1131). */
export function viltstrackaText(road: string, kvarM: number): string {
  return `Många viltolyckor${roadPhrase(road)} de närmaste ${Math.round(kvarM / 1000)} kilometerna.`;
}

export function alertText(
  kind: HazardKind,
  distanceM: number,
  hazard?: PointHazard,
  step?: AccidentStep,
): string {
  switch (kind) {
    case "accident": {
      const km = Math.max(1, Math.round(distanceM / 1000));
      // VAR, inte bara hur långt (Bengt+Axel 2/9). "E18" läses "E arton" av talsyntesen,
      // men ett blott nummer blir "olycka på 25" — därför "väg 25" när numret saknar bokstav.
      const on = roadPhrase(hazard?.meta?.road);
      switch (step) {
        case "early": {
          const clearedAt = hazard?.meta?.endTimeLocal;
          const base =
            `Allvarlig olycka${on} ${km} kilometer framför dig — stor påverkan på trafiken. ` +
            `Överväg annan väg.`;
          return clearedAt ? `${base} Beräknas röjd vid ${clearedAt}.` : base;
        }
        case "reminder":
          return "Sakta ner — olycksplats strax framför dig.";
        case "late":
          return `Allvarlig olycka${on} ${km} kilometer framför dig — stor påverkan. Sakta ner.`;
        default:
          return `Olycka rapporterad${on} ${km} kilometer framför dig.`;
      }
    }
    case "slippery_segment":
      return "Varning: halka rapporterad på vägen framför dig.";
    case "icing_point":
      if (hazard?.meta?.bridge) {
        // Bridge (#38): say WHAT and roughly WHERE — the driver looks for the bridge.
        const m = Math.max(100, Math.round(distanceM / 100) * 100);
        return `Frysrisk framöver — bro om ${m} meter.`;
      }
      return "Isrisk framöver — vägbanan nära noll grader.";
    case "wildlife": {
      // An animal reported right now (DECISIONS #318), by its name when the report has one (Axel, DECISIONS #1190; before that
      // "Viltrisk framöver.", #266). Point source ⇒ "framöver".
      const art = (hazard?.meta?.art ?? "").trim() || "djur";
      return `${art[0].toUpperCase()}${art.slice(1)} vid vägen framöver.`;
    }
    case "camera": {
      const limit = hazard?.meta?.speedLimitKmh;
      return limit != null
        ? `Fartkamera om 500 meter. Gränsen är ${limit}.`
        : "Fartkamera om 500 meter.";
    }
    case "kandidat":
      return KANDIDAT_TEXT;
    case "smavag":
      return SMAVAG_TEXT;
    case "viltstracka":
      return "";   // needs the road and what is left: viltstrackaText, called by the engine
  }
}


// ═══ engine/src/engine.ts ═══
// Halkvakt alert engine v0 — the module that decides when to speak and when to stay silent.
// Deterministic by construction: no clocks, no randomness, no I/O. Time comes from fixes.
// Discipline rules (PLAN §1) are hard requirements, encoded here and proven by engine/vectors/.
//
//   1. Within 10 s of an utterance only a MORE important hazard may speak (priority-aware
//      cooldown, globalCooldownS; kort #127, v23 — replaced the blind 45 s). Priority
//      accident > slippery > icing > wildlife > camera > kandidat (the beta candidate: #577) > smavag (the small roads: #828) >
//      viltstracka (the wildlife stretches: #1190).
//      Losers are DROPPED, not queued. No exceptions, not even for accidents (logged in
//      DECISIONS — revisit only on beta evidence).
//   2. Same hazard never repeats until BOTH 10 min have passed AND 5 km been driven. Slippery stretches whose lines lie
//      within halkZonM of each other are one hazard for this rule (the halka zone, kort #360, DECISIONS #621, #624).
//      SINGLE EXCEPTION (DECISIONS #28): a serious accident speaks twice by design —
//      once early (10 km, while exits remain) and once close (2 km, "slow down").
//      These are two different messages about one hazard, not a repeat of one message,
//      and they are held apart by two distinct alert keys rather than by weakening rule 2.
//   3. Point sources say "framöver"; only segment sources may say "på vägen framför dig"
//      (enforced in texts.ts).
//   4. Silence is the default. No hazard in corridor ⇒ no sound. Ever.


interface FiredState { t: number; odometerM: number; }

/**
 * `alertKey` is what the repeat rules remember — normally the hazard id, but a SERIOUS
 * accident owns two independent voice slots ("<id>#early" and "<id>#near") so the 2 km
 * reminder is not swallowed by the 10-min/5-km suppression that follows the 10 km call.
 * This is the "step-aware warning id" of DECISIONS #28. The key stays internal: the
 * emitted Alert keeps its hazardId. Since DECISIONS #443 the Alert also carries `step`
 * (serious accidents only) so the warning card can show which call it is.
 */
interface Candidate {
  hazard: Hazard; kind: HazardKind; distM: number;
  alertKey: string;
  step?: AccidentStep;
  /** S3: the frost-risk call came from the post-rain beta rule (DECISIONS #524). */
  beta?: true;
}

// Swedish word-start boundary: "Isfläckar"/"Svår halka" match; "fläckvis Våt" must NOT
// (the substring 'is' inside "fläckvis" produced 8 false halka-segments on real August
// data — see test "fläckvis is not halka").
// Slush since 20/11 (Bengt: "lägg till ordet modd", DECISIONS #915): Trafikverket writes "Moddig vägbana" and "Moddsträngar",
// with or without "fläckvis", and none of them matched. Word start, like the others; vectors v61–v63 lock it in three ports.
// Exported only so that the value guard's word list is checked against the engine's own answer (test/halkorden.test.ts).
export const SLIPPERY_INFO = /(?<![a-zåäö])(is|halka|halkrisk|halkig|halt|mycket besvärligt|modd)/i;
// Snow and frost count INSIDE compounds too (kort #97, Bengt 16/9): the word-start rule above made
// "Nysnö", "Rimfrost", "Blötsnö" and "Nattfrost" silent on code 1 — the operator wrote the word, so
// it speaks. "halk" is NOT a stem: "Halkbekämpning" and "Halkskydd" are countermeasures, not hazards,
// so only halka/halkrisk/halkig are listed above. Vector v24 locks all of it in three ports.
export const SLIPPERY_STAM = /(snö|frost)/i;
// Which A1 line a stretch that speaks gets (Axel 24/11; vectors v72–v75). Reported — "halka rapporterad" — when a ConditionInfo word
// is one of the words above, or the class is 3 (Mycket besvärligt) or 4 (Is- och snövägbana). Otherwise, which for a stretch that
// speaks is class 2 (Besvärligt (risk för)) with no such word, the line says risk (HALKRISK_TEXT). Whether the stretch speaks is
// not decided here. Samma tal i Engine.kt och Engine.swift (kontraktsgrinden).
export const HALKA_RAPPORTERAD_KOD = 3;
export function halkaRapporterad(meta: SegmentHazard["meta"]): boolean {
  return (meta?.code != null && meta.code >= HALKA_RAPPORTERAD_KOD) ||
    (meta?.info ?? []).some((i) => SLIPPERY_INFO.test(i) || SLIPPERY_STAM.test(i));
}

// THE GRID (DECISIONS #795). Until 5/11 every fix evaluated every hazard; 16 000 more kandidat points made step() seven times
// slower. Every candidate needs its distance within a reach the configuration bounds (reachOf below), so a hazard is listed in
// every grid cell that holds a position within that reach of one of its points (reachWindow in geo.ts), and a fix evaluates only
// its own cell's lists. A hazard left out would have returned null in the full scan, and the lists keep the hazards' order, so
// the candidates — and everything after them — are the full scan's, byte for byte. The halka zone's loop over all stretches
// (#360) is a rule, not a scan, and is untouched.
/** Cell size in degrees, latitude and longitude alike (5.6 km north–south, 2.8 km east–west at 60° N). Only speed depends on it.
 *  Samma tal i Engine.kt och Engine.swift (kontraktsgrinden). */
const GRID_CELL_DEG = 0.05;
/** Metres added to every reach before its window is drawn: rounding in reachWindow and haversineM is far below a millimetre.
 *  Samma tal i Engine.kt och Engine.swift (kontraktsgrinden). */
const GRID_MARGIN_M = 100;
/** A window wider than this many cells per point (near a pole, or an odd configuration's reach) is not listed: the hazard goes to
 *  the always-list instead, which is exact and keeps the build small. Samma tal i Engine.kt och Engine.swift (kontraktsgrinden). */
const GRID_MAX_CELLS = 4096;

/** The hazards of one list (points, stretches or kandidat stretches) by grid cell, each list ascending as the hazards came. */
class HazardGrid {
  /** Every hazard, ascending: what a fix outside the grid, and the test's full scan, evaluate. */
  readonly all: number[] = [];
  private readonly cells = new Map<number, number[]>();
  /** Hazards no window bounds (reachWindow gave null): evaluated on every fix, as before the grid. */
  private readonly always: number[] = [];

  /** Hazard i — added in ascending order — produces a candidate only within reachM of one of pts. */
  add(i: number, pts: LonLat[], reachM: number): void {
    this.all.push(i);
    const w = reachWindow(pts, reachM + GRID_MARGIN_M);
    if (w === null || (2 * w.dLat / GRID_CELL_DEG + 2) * (2 * w.dLon / GRID_CELL_DEG + 2) > GRID_MAX_CELLS) {
      this.always.push(i);
      return;
    }
    let r0p = NaN, r1p = NaN, c0p = NaN, c1p = NaN;
    for (const p of pts) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;   // never within reach (reachWindow)
      const r0 = Math.floor((p.lat - w.dLat) / GRID_CELL_DEG), r1 = Math.floor((p.lat + w.dLat) / GRID_CELL_DEG);
      const c0 = Math.floor((p.lon - w.dLon) / GRID_CELL_DEG), c1 = Math.floor((p.lon + w.dLon) / GRID_CELL_DEG);
      if (r0 === r0p && r1 === r1p && c0 === c0p && c1 === c1p) continue;   // same cells as the previous point
      r0p = r0; r1p = r1; c0p = c0; c1p = c1;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const key = cellKey(r, c);
          const list = this.cells.get(key);
          if (list === undefined) this.cells.set(key, [i]);
          else if (list[list.length - 1] !== i) list.push(i);
        }
      }
    }
  }

  /** The hazards that can produce a candidate at the fix, ascending. A fix outside [−90, 90] × [−180, 180] gets all of them:
   *  reachWindow's bound holds only inside. */
  near(fix: LonLat): readonly number[] {
    if (!(Math.abs(fix.lat) <= 90 && Math.abs(fix.lon) <= 180)) return this.all;
    const cell = this.cells.get(cellKey(Math.floor(fix.lat / GRID_CELL_DEG), Math.floor(fix.lon / GRID_CELL_DEG)));
    if (this.always.length === 0) return cell ?? this.always;
    if (cell === undefined) return this.always;
    const out: number[] = [];   // two ascending lists without common members (a hazard is in cells or in always)
    let a = 0, b = 0;
    while (a < cell.length || b < this.always.length) {
      out.push(b >= this.always.length || (a < cell.length && cell[a] < this.always[b]) ? cell[a++] : this.always[b++]);
    }
    return out;
  }
}

/** One number per cell: rows and columns stay within ±3 600 at 0.05°, so 65 536 keeps them apart (a clash would only add). */
function cellKey(r: number, c: number): number { return r * 65536 + c; }

export class AlertEngine {
  private readonly cfg: EngineConfig;
  private points: PointHazard[] = [];
  private segments: { h: SegmentHazard; samples: LonLat[]; box: Box; pa: LonLat[] }[] = [];
  private kandidater: { h: KandidatHazard; samples: LonLat[] }[] = [];
  private pointGrid = new HazardGrid();
  private segmentGrid = new HazardGrid();
  private kandidatGrid = new HazardGrid();
  /** S (DECISIONS #844): the small roads, each with its points and whether the line to the previous point exists (neighbours at
   *  most smavagKordaMaxM apart), listed in the grid by the line's samples so that a fix within the road test's reach finds them. */
  private smavagar: { h: SmavagHazard; pts: LonLat[]; linje: boolean[] }[] = [];
  private smavagGrid = new HazardGrid();
  private smavagById = new Map<string, number>();
  /** V (DECISIONS #1190): the wildlife stretches, each with the metres along its line up to every point, in the grid as the small roads. */
  private viltstrackor: { h: ViltstrackaHazard; pts: LonLat[]; langs: number[] }[] = [];
  private viltGrid = new HazardGrid();
  /** Test only (DECISIONS #795): evaluate every hazard on every fix, as before the grid. The differential test runs both paths
   *  side by side; their answers are the same by construction, so nothing else sets it. */
  bruteForce = false;

  private prevFix: Fix | null = null;
  private lastHeadingDeg: number | null = null;
  private odometerM = 0;
  private lastSpokenT: number | null = null;
  /** Vad som senast sades — spärren får bara tysta något som INTE är viktigare (#127). */
  private lastSpokenKind: HazardKind | null = null;
  /** V: when another kind of warning last spoke — the wildlife stretches wait viltVantaS after it. */
  private lastAnnatT: number | null = null;
  /** V: the line the car follows now, marked or not, and the odometer when it came onto it (DECISIONS #1197). */
  private viltVid: string | null = null;
  private viltVidOdoM = 0;
  /** När kandidaten senast talade — taket räknas därifrån, oavsett sträcka (DECISIONS #606). */
  private lastKandidatT: number | null = null;
  /** S, the road test (DECISIONS #844): the road the car followed on the last fixes and for how many fixes in a row. Kept by id,
   *  so a fresh snapshot does not restart it. */
  private smavagVag: string | null = null;
  private smavagFixar = 0;
  /** S: when and where the small-roads voice last spoke — its silence runs from there, whatever the road (DECISIONS #828). */
  private lastSmavagT: number | null = null;
  private lastSmavagOdoM = 0;
  /** Bridges, villkor 3 (DECISIONS #1101): when a bridge last spoke — the safety net runs from there, whatever the station. */
  private lastBroT: number | null = null;
  /** Bridges, villkor 4: the road-test lines per bridge id (each line drawn straight on at both ends, as A1's). */
  private broPa = new Map<string, LonLat[][]>();
  /** Bridges, villkor 5: whether a bridge lies within halkZonM of a stretch, per bridge and stretch id; geometry does not change. */
  private broHalka = new Map<string, boolean>();
  /** Skuggmotorn lyssnar här (#127 a): vad spärren kastar syns annars ingenstans. */
  onSuppressed?: (c: { kind: HazardKind; hazardId: string; distM: number; by: HazardKind; sinceS: number; zon?: string }) => void;
  /** Halkans vägtest (DECISIONS #963, #967): skuggmotorn lyssnar här, för vad vägtestet stoppar syns annars ingenstans. Called for a
   *  stretch that would have been a candidate (slippery, ahead, within the lead) but failed the road test: distM ahead, and the
   *  nearest of its lines from the fix (linjeM) with the course's difference from that line's direction (vinkel). Utan krok är
   *  motorn byte för byte densamma, och kroken ändrar inget utfall — vektorerna rörs inte. */
  onVagtestStopp?: (c: { hazardId: string; t: number; distM: number; linjeM: number; vinkel: number }) => void;
  /** FÖRSPRÅNGET (kort #153 beslut 1, docs/TROSKLAR-FORSPRANG.md §4): valfri krok som ger förvarningsavståndet per fara. Utan
   *  krok är motorn byte för byte densamma — vektorerna rörs inte. Svaret klämms till leadMinM och MOTORNS leadMaxM (3 000 m),
   *  inte till appens reglage (kort #275 väg (a)). Bara skuggan sätter den i vinter; portarna får den först vid steg 7, efter domen. */
  leadFor?: (h: Hazard, leadM: number, speedMps: number) => number;
  private fired = new Map<string, FiredState>();
  /** Halkzonen (#360): whether two stretches are neighbours, per sorted id pair — the geometry is the same in every snapshot. */
  private zonGrannar = new Map<string, boolean>();
  /** A zone silencing is reported once per stretch and neighbour warning, not on every fix inside the lead distance. */
  private zonRapporterad = new Set<string>();

  constructor(hazards: Hazard[], cfg: Partial<EngineConfig> = {}) {
    this.cfg = { ...DEFAULT_CONFIG, ...cfg };
    this.ingest(hazards);
  }

  private ingest(hazards: Hazard[]): void {
    this.points = [];
    this.segments = [];
    this.kandidater = [];
    this.pointGrid = new HazardGrid();
    this.segmentGrid = new HazardGrid();
    this.kandidatGrid = new HazardGrid();
    this.smavagar = [];
    this.smavagGrid = new HazardGrid();
    this.smavagById = new Map();
    this.viltstrackor = [];
    this.viltGrid = new HazardGrid();
    this.broPa = new Map();
    for (const h of hazards) {
      if (h.kind === "slippery_segment") {
        const samples = samplePolyline(h.line, this.cfg.segmentSampleM);
        this.segmentGrid.add(this.segments.length, samples, this.reachOf(h.kind));
        this.segments.push({ h, samples, box: boxOf(samples), pa: this.paLinje(h.line) });
      } else if (h.kind === "kandidat") {
        const samples = h.points.map(([lon, lat]) => ({ lon, lat }));
        this.kandidatGrid.add(this.kandidater.length, samples, this.reachOf(h.kind));
        this.kandidater.push({ h, samples });
      } else if (h.kind === "smavag") {
        const pts = h.points.map(([lon, lat]) => ({ lon, lat }));
        const linje = pts.map((p, k) => k > 0 && haversineM(pts[k - 1], p) <= this.cfg.smavagKordaMaxM);
        this.smavagGrid.add(this.smavagar.length, samplePolyline(h.points, this.cfg.segmentSampleM), this.reachOf(h.kind));
        this.smavagById.set(h.id, this.smavagar.length);
        this.smavagar.push({ h, pts, linje });
      } else if (h.kind === "viltstracka") {
        const pts = h.line.map(([lon, lat]) => ({ lon, lat })), langs = [0];
        for (let k = 1; k < pts.length; k++) langs.push(langs[k - 1] + haversineM(pts[k - 1], pts[k]));
        this.viltGrid.add(this.viltstrackor.length, samplePolyline(h.line, this.cfg.segmentSampleM), this.reachOf(h.kind));
        this.viltstrackor.push({ h, pts, langs });
      } else {
        this.pointGrid.add(this.points.length, [h], this.reachOf(h.kind));
        this.points.push(h);
        if (h.kind === "icing_point" && h.meta?.bridge && h.meta.station != null) {
          this.broPa.set(h.id, (h.meta.lines ?? []).map((l) => this.paLinje(l)));
        }
      }
    }
  }

  /**
   * A1, the road test: the stretch's break points without repeats, with one point added before the first and one after the last,
   * straight on along the first and the last line as far as the longest lead. A car coming along the same road is then on the
   * line before it reaches the stretch, and the warning still comes ahead of the ice. Fewer than two different points give no
   * line, and such a stretch never speaks.
   */
  private paLinje(line: [number, number][]): LonLat[] {
    const pts: LonLat[] = [];
    for (const [lon, lat] of line) {
      const f = pts[pts.length - 1];
      if (f === undefined || f.lon !== lon || f.lat !== lat) pts.push({ lon, lat });
    }
    if (pts.length < 2) return [];
    const ut = (a: LonLat, b: LonLat): LonLat => {
      const k = this.reachOf("slippery_segment") / haversineM(a, b);
      return { lon: a.lon + (a.lon - b.lon) * k, lat: a.lat + (a.lat - b.lat) * k };
    };
    return [ut(pts[0], pts[1]), ...pts, ut(pts[pts.length - 1], pts[pts.length - 2])];
  }

  /**
   * The grid's reach (DECISIONS #795): no candidate of this kind lies farther from the fix than this. Read off the evaluators:
   * a camera needs distM ≤ cameraTriggerM, an accident distM ≤ accidentMaxAheadM, and icing, wildlife, a stretch's nearest sample
   * and a kandidat's nearest point distM ≤ the lead — at most cfg.leadMaxM, and DEFAULT_CONFIG.leadMaxM under leadFor (TS only;
   * the ports keep the same bound so the three stay one algorithm), or NaN, which step() handles. The 30 m near zone of isAhead
   * only widens the angle, never a distance. NaN (Math.max keeps it), ∞ and an unknown kind give a reach no window bounds: always
   * evaluated.
   */
  private reachOf(kind: HazardKind): number {
    switch (kind) {
      case "camera": return this.cfg.cameraTriggerM;
      case "accident": return this.cfg.accidentMaxAheadM;
      case "icing_point": case "wildlife": case "slippery_segment": case "kandidat":
        return Math.max(this.cfg.leadMaxM, DEFAULT_CONFIG.leadMaxM);
      // S: the road test needs a line within smavagPaM, and every point of a line lies within half a sample step of a sample.
      case "smavag": return this.cfg.smavagPaM + this.cfg.segmentSampleM;
      case "viltstracka": return this.cfg.viltPaM + this.cfg.segmentSampleM;   // V: the same
      default: return Infinity;
    }
  }

  /**
   * Swap the hazard set mid-drive (fresh snapshot arrived) WITHOUT losing memory:
   * odometer, heading, cooldown clock and the per-hazard fired-map survive, so the
   * guard never re-announces something it just said. Hazard ids are stable across
   * snapshots (source ids), which is what makes the fired-map carry over meaningful.
   * Entries for ids no longer present are kept on purpose: a hazard that flickers
   * out of one snapshot and back into the next must still obey the repeat rules.
   */
  updateHazards(hazards: Hazard[]): void {
    this.ingest(hazards);
  }

  /** Feed one GPS fix. Returns the spoken alert, or null (the normal case: silence). */
  step(fix: Fix): Alert | null {
    // GPS-kvalitet: a position this uncertain is not a car's GPS position (wifi or cell mast, indoors or in a pocket). Dropped
    // before anything is remembered, so its jump is neither a speed, a heading nor a driven distance for the next fix.
    if ((fix.accuracyM ?? 0) > this.cfg.maxAccuracyM) return null;
    const { speedKmh, headingDeg } = this.kinematics(fix);
    if (this.prevFix) this.odometerM += haversineM(this.prevFix, fix);
    this.prevFix = fix;
    if (headingDeg !== null) this.lastHeadingDeg = headingDeg;

    if (speedKmh === null || speedKmh < this.cfg.minSpeedKmh) return null;
    // Ej bil: faster than any car on a Swedish road, or higher than any Swedish road ⇒ a plane or a fast train. Silent, like the
    // floor above: the odometer and the heading are kept, nothing is evaluated and nothing is remembered as said.
    if (speedKmh > this.cfg.maxSpeedKmh || (fix.altitudeM ?? 0) > this.cfg.maxAltitudeM) return null;
    const heading = this.lastHeadingDeg;
    if (heading === null) return null;

    const speedMps = (speedKmh * 1000) / 3600;
    const leadM = Math.min(this.cfg.leadMaxM, Math.max(this.cfg.leadMinM, speedMps * this.cfg.warnLeadS));

    // Kort #275 väg (a) (Bengt 26/9, DECISIONS #419): försprånget kläms till MOTORNS tak, aldrig till cfg.leadMaxM — i apparna
    // är det reglaget Längsta förvarning (400–1 200 m, #259), som bara tar grundvarningen. Med reglagets tak räckte 90 s bara
    // till 48 km/h. Skuggan kör motorns standard, så där är talet detsamma.
    const lead = (h: Hazard) => this.leadFor
      ? Math.min(DEFAULT_CONFIG.leadMaxM, Math.max(this.cfg.leadMinM, this.leadFor(h, leadM, speedMps)))
      : leadM;
    // The grid (DECISIONS #795): only the hazards whose reach holds the fix, in the full scan's order. A stretch (segment or
    // kandidat) tests `best > lead`, so a NaN lead lets it speak at ANY distance — the points test `distM <= lead` and stay silent.
    // The reach bounds a number only: with a NaN lead (a NaN speed or setting), or leadFor's lead per hazard, the stretches take
    // the full scan.
    const points = this.bruteForce ? this.pointGrid.all : this.pointGrid.near(fix);
    const allStretches = this.bruteForce || this.leadFor !== undefined || Number.isNaN(leadM);
    const stretches = (g: HazardGrid) => allStretches ? g.all : g.near(fix);
    // S, the road test (DECISIONS #844): which small road the car follows, before any of its warning points may speak.
    this.smavagPa(fix, heading);
    const candidates: Candidate[] = [];
    for (const i of points) {
      const p = this.points[i];
      const c = this.evaluatePoint(fix, heading, p, lead(p));
      if (c) candidates.push(c);
    }
    for (const i of stretches(this.segmentGrid)) {
      const s = this.segments[i];
      const c = this.evaluateSegment(fix, heading, s, lead(s.h));
      if (c) candidates.push(c);
    }
    for (const i of stretches(this.kandidatGrid)) {
      const k = this.kandidater[i];
      const c = this.evaluateKandidat(fix, heading, k, lead(k.h));
      if (c) candidates.push(c);
    }
    const sv = this.evaluateSmavag(fix, heading, lead);
    if (sv) candidates.push(sv);
    const vs = this.evaluateViltstracka(fix, heading);
    if (vs) candidates.push(vs);
    if (candidates.length === 0) return null;

    // Rule 2: per-hazard repeat suppression (both time AND distance must have elapsed).
    const rearmed = (f: FiredState) =>
      fix.t - f.t >= this.cfg.repeatMinS && this.odometerM - f.odometerM >= this.cfg.repeatMinM;
    const eligible = candidates.filter((c) => {
      const f = this.fired.get(c.alertKey);
      if (f && !rearmed(f)) return false;
      // Bridges, villkor 3: one hazard per station, silent for broStationTystS as well as the repeat rule.
      if (f && c.alertKey.startsWith("bro@") && fix.t - f.t < this.cfg.broStationTystS) return false;
      // The halka zone (kort #360): a neighbour stretch within halkZonM spoke and is not re-armed ⇒ this one is the same zone.
      if (c.kind === "slippery_segment") {
        for (const s of this.segments) {
          if (s.h.id === c.hazard.id) continue;
          const g = this.fired.get(s.h.id);
          if (!g || rearmed(g) || !this.grannar(c.hazard as SegmentHazard, s.h)) continue;
          const nyckel = `${c.hazard.id}|${s.h.id}|${g.t}`;
          if (!this.zonRapporterad.has(nyckel)) {
            this.zonRapporterad.add(nyckel);
            this.onSuppressed?.({ kind: c.kind, hazardId: c.hazard.id, distM: c.distM, by: "slippery_segment", sinceS: fix.t - g.t, zon: s.h.id });
          }
          return false;
        }
      }
      return true;
    });
    if (eligible.length === 0) return null;

    // Rule 1a: priority selects the single winner; everything else is dropped.
    eligible.sort((a, b) => {
      const pa = PRIORITY.indexOf(a.kind), pb = PRIORITY.indexOf(b.kind);
      if (pa !== pb) return pa - pb;
      if (a.distM !== b.distM) return a.distM - b.distM;
      return a.alertKey < b.alertKey ? -1 : 1; // total order ⇒ determinism
    });
    const win = eligible[0];

    // Rule 1b: PRIORITETSMEDVETEN global spärr (#127, Bengt 13/9). Den gamla spärren var
    // blind: den tystade allt inom 45 s oavsett vad som just sagts. Faror som kvalificerar
    // EFTER varandra i stället för samtidigt fick då inverterad prioritet — kameran talade,
    // isen 20 s senare kastades, och när spärren öppnade var isen 61 m bort (v23).
    // Nu: spärren får bara kasta en vinnare vars prioritet inte är HÖGRE än det som senast
    // sades. En kamera kan aldrig avbryta is; is får avbryta en kamera. Golvet 10 s är
    // härlett ur kamerornas minimidistans (520 m i samma riktning ⇒ 15,6 s vid 120 km/h),
    // så en fartkamera kan aldrig tystas av det. Upprepningsregeln (regel 2) är orörd.
    if (this.lastSpokenT !== null && fix.t - this.lastSpokenT < this.cfg.globalCooldownS) {
      const winP = PRIORITY.indexOf(win.kind);
      const lastP = this.lastSpokenKind === null ? Infinity : PRIORITY.indexOf(this.lastSpokenKind);
      if (winP >= lastP) {   // inte viktigare än det senaste ⇒ kastas, som förr
        this.onSuppressed?.({ kind: win.kind, hazardId: win.hazard.id, distM: win.distM,
                              by: this.lastSpokenKind!, sinceS: fix.t - this.lastSpokenT });
        return null;
      }
      // viktigare ⇒ släpps igenom trots spärren
    }

    this.lastSpokenT = fix.t;
    this.lastSpokenKind = win.kind;
    if (win.kind !== "viltstracka") this.lastAnnatT = fix.t;
    if (win.kind === "kandidat") this.lastKandidatT = fix.t;
    if (win.alertKey.startsWith("bro@")) this.lastBroT = fix.t;
    if (win.kind === "smavag") { this.lastSmavagT = fix.t; this.lastSmavagOdoM = this.odometerM; }
    this.fired.set(win.alertKey, { t: fix.t, odometerM: this.odometerM });
    const pointHazard = win.hazard.kind === "slippery_segment" || win.hazard.kind === "kandidat" || win.hazard.kind === "smavag" ||
      win.hazard.kind === "viltstracka" ? undefined : (win.hazard as PointHazard);
    return {
      t: fix.t,
      hazardId: win.hazard.id,
      kind: win.kind,
      distanceM: Math.round(win.distM),
      text: win.beta && win.kind === "icing_point" ? EFTERHALKA_TEXT
        : win.hazard.kind === "slippery_segment" ? halkaText(halkaRapporterad(win.hazard.meta), win.hazard.meta?.road)
        : win.hazard.kind === "smavag" ? smavagText(win.hazard.road)
        : win.hazard.kind === "viltstracka" ? viltstrackaText(win.hazard.road, win.distM)
        : alertText(win.kind, win.distM, pointHazard, win.step),
      ...(win.step ? { step: win.step } : {}),
      ...(win.beta ? { beta: true as const } : {}),
    };
  }

  /** Halkzonen (#360): the two stretches' lines lie within halkZonM — measured line to line by the route filter (break points both
   *  ways, a crossing is 0), the same function in all three languages. Cached per pair; stretch geometry does not change. */
  private grannar(a: SegmentHazard, b: SegmentHazard): boolean {
    const nyckel = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    let v = this.zonGrannar.get(nyckel);
    if (v === undefined) {
      v = farorLangsRutten([b], a.line, this.cfg.halkZonM).length > 0;
      this.zonGrannar.set(nyckel, v);
    }
    return v;
  }

  /** Run a whole trace. Convenience for replay/tests. */
  run(trace: Fix[]): Alert[] {
    const out: Alert[] = [];
    for (const f of trace) {
      const a = this.step(f);
      if (a) out.push(a);
    }
    return out;
  }

  // ---------- internals ----------

  private kinematics(fix: Fix): { speedKmh: number | null; headingDeg: number | null } {
    let speedKmh = fix.speedKmh ?? null;
    let headingDeg = fix.headingDeg ?? null;
    if (this.prevFix) {
      const dt = fix.t - this.prevFix.t;
      const dM = haversineM(this.prevFix, fix);
      if (speedKmh === null && dt > 0) speedKmh = (dM / dt) * 3.6;
      if (headingDeg === null && dM >= 5) headingDeg = bearingDeg(this.prevFix, fix);
    }
    return { speedKmh, headingDeg };
  }

  private evaluatePoint(fix: Fix, heading: number, p: PointHazard, leadM: number): Candidate | null {
    const { ahead, distM } = isAhead(fix, heading, p, this.cfg.corridorHalfAngleDeg);
    if (!ahead) return null;

    switch (p.kind) {
      case "camera": {
        if (distM > this.cfg.cameraTriggerM) return null;
        // Trafikverkets Bearing = riktningen kameran TITTAR, alltså rakt MOT trafiken den
        // fotograferar (mätplats för norrgående trafik har bäring ~158°, sydsydost). Den
        // övervakade färdriktningen är därför bearing + 180°. Bengt mätte felet på E4 2/9:
        // med rå jämförelse tystnade kameran på hans sida och den mötande varnade.
        if (p.bearing != null &&
            angDiffDeg((p.bearing + 180) % 360, heading) > this.cfg.cameraBearingToleranceDeg) {
          return null; // camera watches the opposite direction — stay silent
        }
        return { hazard: p, kind: p.kind, distM, alertKey: p.id };
      }
      case "accident":
        return this.evaluateAccident(p, distM);
      case "icing_point": {
        if (p.meta?.bridge && p.meta.station != null) return this.evaluateBro(fix, heading, p, distM, leadM);
        const t = p.meta?.surfaceTempC;
        // Bridges (#38): the deck freezes before the road — nearest station at +3 is enough.
        const threshold = p.meta?.bridge ? 3 : 1;
        const icy = t != null && t <= threshold && p.meta?.moisture === true;
        if (icy) return distM <= leadM ? { hazard: p, kind: p.kind, distM, alertKey: p.id } : null;
        // S3 — efterhalkan som märkt beta (DECISIONS #222, #524): the surface is still above the freezing rule but within
        // +1…+3 °C, has fallen fast after rain, and the gauge saw rain within 2 h. Stations only — bridges keep their +3 rule.
        const rainH = p.meta?.rainH, fall30 = p.meta?.fall30C;
        const beta = !p.meta?.bridge && t != null && rainH != null && fall30 != null &&
          t >= this.cfg.efterhalkaYtaMinC && t <= this.cfg.efterhalkaYtaMaxC &&
          fall30 >= this.cfg.efterhalkaFall30C && rainH <= this.cfg.efterhalkaRegnH;
        return beta && distM <= leadM ? { hazard: p, kind: p.kind, distM, alertKey: p.id, beta: true } : null;
      }
      case "wildlife": {
        const active = p.meta?.active !== false;
        return active && distM <= leadM ? { hazard: p, kind: p.kind, distM, alertKey: p.id } : null;
      }
    }
  }

  /**
   * A3 grading (DECISIONS #28, "Olyckslyftet"). Trafikverket's SeverityCode decides
   * whether this is one utterance or two:
   *
   *   mild / unclassified  → today's single line, unchanged behaviour.
   *   serious (>= cfg)     → EARLY call at the 10 km horizon carrying the routing
   *                          decision, then a REMINDER inside 2 km carrying only speed.
   *
   * A driver who joins the road already inside 2 km never heard the early call, so the
   * near slot speaks "late" copy instead: same facts, no "överväg annan väg" — there is
   * no exit left to take, and telling someone to reroute when they cannot is noise.
   */
  private evaluateAccident(p: PointHazard, distM: number): Candidate | null {
    if (distM > this.cfg.accidentMaxAheadM) return null;

    const sev = p.meta?.severityCode;
    const serious = sev != null && sev >= this.cfg.accidentSeriousMinSeverity;
    if (!serious) return { hazard: p, kind: "accident", distM, alertKey: p.id };

    if (distM <= this.cfg.accidentNearM) {
      const earlySpoken = this.fired.has(`${p.id}#early`);
      return {
        hazard: p, kind: "accident", distM,
        alertKey: `${p.id}#near`,
        step: earlySpoken ? "reminder" : "late",
      };
    }
    // The early call is ONE-SHOT per hazard (#211, 20/9). Rule 2 re-arms a key after 10 min AND
    // 5 km — and a slow approach (≤ 45 km/h over the 8 km between the horizons) passes both
    // before 2 km, so "Överväg annan väg" spoke twice and the reminder made three. DECISIONS
    // #28 says exactly two; the early slot therefore never re-arms. Vector v25 locks it.
    if (this.fired.has(`${p.id}#early`)) return null;
    return { hazard: p, kind: "accident", distM, alertKey: `${p.id}#early`, step: "early" };
  }

  private evaluateSegment(
    fix: Fix, heading: number, s: { h: SegmentHazard; samples: LonLat[]; box: Box; pa: LonLat[] }, leadM: number,
  ): Candidate | null {
    if (!this.halkig(s.h.meta)) return null; // "Normalt"/"Våt" segments make no sound — silence is default
    // Kort #375: a stretch whose box lies farther away than the lead holds no sample within it, and only a sample within the lead
    // can speak (best > leadM ⇒ null below), so the samples are not walked. Exact: the bound never exceeds the true distance, and
    // 1 m covers rounding. Walking every sample of long stretches at every fix ran the skugga's försprång out of compute (546).
    if (minDistToBoxM(fix, s.box) > leadM + 1) return null;

    let best: number | null = null;
    for (const pt of s.samples) {
      const { ahead, distM } = isAhead(fix, heading, pt, this.cfg.corridorHalfAngleDeg);
      if (ahead && (best === null || distM < best)) best = distM;
    }
    if (best === null || best > leadM) return null;
    if (!this.paHalkan(fix, heading, s.pa)) {
      if (this.onVagtestStopp) this.onVagtestStopp({ hazardId: s.h.id, t: fix.t, distM: best, ...this.narmastPa(fix, heading, s.pa) });
      return null;
    }
    return { hazard: s.h, kind: "slippery_segment", distM: best, alertKey: s.h.id };
  }

  /** Whether a stretch reports halka and so may speak (A1): class 2 or worse, or a halka word in its info. Evaluated per stretch and
   *  by villkor 5, which needs the stretches the halka zone silences. */
  private halkig(meta: SegmentHazard["meta"]): boolean {
    const m = meta ?? {};
    return (m.code != null && m.code >= 2) || (m.info ?? []).some((i) => SLIPPERY_INFO.test(i) || SLIPPERY_STAM.test(i));
  }

  /** For the shadow only (onVagtestStopp): the nearest of the road test's lines and the course's difference from its direction. */
  private narmastPa(fix: Fix, heading: number, pa: LonLat[]): { linjeM: number; vinkel: number } {
    let linjeM = Infinity;
    let vinkel = 180;
    for (let k = 1; k < pa.length; k++) {
      const m = distToSegmentM(fix, pa[k - 1], pa[k]);
      if (!(m < linjeM)) continue;
      const r = bearingDeg(pa[k - 1], pa[k]);
      linjeM = m;
      vinkel = Math.min(angDiffDeg(r, heading), angDiffDeg((r + 180) % 360, heading));
    }
    return { linjeM, vinkel };
  }

  /**
   * A1, the road test: the text says "på vägen framför dig", so the car must be on the stretch's road — within halkaPaM of one of
   * its lines (paLinje: the stretch and its two ends drawn straight on) and at most halkaPaGrader from that line's direction,
   * either way along the road. The corridor alone let a stretch on another road speak when it began ahead of the car (Skeppsbron
   * 24/11: väg 222 begins at Slussen). The small roads' test (smavagPa, DECISIONS #844) on the stretch's own line, one fix at a time.
   */
  private paHalkan(fix: Fix, heading: number, pa: LonLat[]): boolean {
    for (let k = 1; k < pa.length; k++) {
      if (!(distToSegmentM(fix, pa[k - 1], pa[k]) <= this.cfg.halkaPaM)) continue;
      const r = bearingDeg(pa[k - 1], pa[k]);
      if (Math.min(angDiffDeg(r, heading), angDiffDeg((r + 180) % 360, heading)) <= this.cfg.halkaPaGrader) return true;
    }
    return false;
  }

  /**
   * Bridges, the new rule (DECISIONS #1101, #1106, #1107). The publisher has decided that the bridge speaks (villkor 1 and 2), so
   * the engine adds no threshold, only:
   *   4. the road test on the bridge's line drawn straight on (broPaM, broPaGrader), so a bridge on a crossing road stays silent;
   *   3. the safety net, at most one bridge call per broTakS, and one alert key per station (the repeat rule, step());
   *   5. silence while a stretch the voice counts as warned lies within halkZonM of the bridge's line: one whose halka warning spoke
   *      and is not re-armed, or a slippery stretch the halka zone silences with it (kort #360) — the zone never marks those as
   *      spoken, so a bridge in the middle of a long slippery road would otherwise speak once it is 500 m past the first stretch.
   */
  private evaluateBro(fix: Fix, heading: number, p: PointHazard, distM: number, leadM: number): Candidate | null {
    if (!(distM <= leadM)) return null;
    let pa4 = false;
    for (const pa of this.broPa.get(p.id) ?? []) {
      for (let k = 1; k < pa.length && !pa4; k++) {
        if (!(distToSegmentM(fix, pa[k - 1], pa[k]) <= this.cfg.broPaM)) continue;
        const r = bearingDeg(pa[k - 1], pa[k]);
        pa4 = Math.min(angDiffDeg(r, heading), angDiffDeg((r + 180) % 360, heading)) <= this.cfg.broPaGrader;
      }
    }
    if (!pa4) return null;
    if (this.lastBroT !== null && fix.t - this.lastBroT < this.cfg.broTakS) return null;
    const varnade = this.segments.filter((s) => {
      const g = this.fired.get(s.h.id);
      return g !== undefined && !(fix.t - g.t >= this.cfg.repeatMinS && this.odometerM - g.odometerM >= this.cfg.repeatMinM);
    });
    if (varnade.length > 0) {
      // The bridge against the stretch first: the bridge's line is short, so that test is cheap, and the neighbour test (a warned
      // stretch's line against this one's, every slippery stretch in the file) then runs only for the stretches by the bridge.
      // Asked the other way round, the first test of a bridge after a new halka warning took ~200 ms (Fable 11/12); same outcome.
      for (const s of this.segments) {
        const sjalv = varnade.includes(s);
        if (!sjalv && !this.halkig(s.h.meta)) continue;
        const nyckel = `${p.id}|${s.h.id}`;
        let nara = this.broHalka.get(nyckel);
        if (nara === undefined) {
          nara = (p.meta?.lines ?? []).some((l) => l.length > 1 && farorLangsRutten([s.h], l, this.cfg.halkZonM).length > 0);
          this.broHalka.set(nyckel, nara);
        }
        if (nara && (sjalv || varnade.some((v) => this.grannar(s.h, v.h)))) return null;
      }
    }
    return { hazard: p, kind: "icing_point", distM, alertKey: `bro@${p.meta?.station}` };
  }

  /**
   * K — kandidatens betavarning (DECISIONS #562, #577). The rule lives in the database (kandidat_regel, #576): every point
   * published is one where it says `varnar`, so the engine adds no threshold — only the corridor and the lead, like a
   * segment, over the stretch's points. One alert key per stretch: the repeat rule holds per stretch, not per point.
   */
  private evaluateKandidat(
    fix: Fix, heading: number, k: { h: KandidatHazard; samples: LonLat[] }, leadM: number,
  ): Candidate | null {
    let best: number | null = null;
    for (const pt of k.samples) {
      const { ahead, distM } = isAhead(fix, heading, pt, this.cfg.corridorHalfAngleDeg);
      if (ahead && (best === null || distM < best)) best = distM;
    }
    if (best === null || best > leadM) return null;
    // (c), DECISIONS #581: tyst i kandidatEfterHalkaS efter att samma sträckas halkvarning (A1) talat.
    const a1 = k.h.segmentHazardId ? this.fired.get(k.h.segmentHazardId) : undefined;
    if (a1 && fix.t - a1.t < this.cfg.kandidatEfterHalkaS) return null;
    // Taket, DECISIONS #606: högst en kandidat per kandidatTakS, vilken sträcka det än gäller.
    if (this.lastKandidatT !== null && fix.t - this.lastKandidatT < this.cfg.kandidatTakS) return null;
    return { hazard: k.h, kind: "kandidat", distM: best, alertKey: k.h.id, beta: true };
  }

  /**
   * S, the road test (DECISIONS #844): the nearest straight line between two neighbouring points of any small road within
   * smavagPaM of the fix and within smavagPaGrader of its direction, either way along the road. The same road on consecutive
   * fixes counts up; another road, or none, starts over. Lines in ascending road and point order, and a strictly nearer line
   * wins, so the three ports pick the same road.
   */
  private smavagPa(fix: Fix, heading: number): void {
    let bestId: string | null = null, bestD = Infinity;
    for (const i of this.bruteForce ? this.smavagGrid.all : this.smavagGrid.near(fix)) {
      const v = this.smavagar[i];
      for (let k = 1; k < v.pts.length; k++) {
        if (!v.linje[k]) continue;
        const d = distToSegmentM(fix, v.pts[k - 1], v.pts[k]);
        if (!(d <= this.cfg.smavagPaM) || !(d < bestD)) continue;
        const r = bearingDeg(v.pts[k - 1], v.pts[k]);
        if (Math.min(angDiffDeg(r, heading), angDiffDeg((r + 180) % 360, heading)) > this.cfg.smavagPaGrader) continue;
        bestId = v.h.id; bestD = d;
      }
    }
    if (bestId !== null && bestId === this.smavagVag) this.smavagFixar++;
    else { this.smavagVag = bestId; this.smavagFixar = bestId === null ? 0 : 1; }
  }

  /**
   * S — småvägsröstens betavarning (DECISIONS #828, #844). The rule lives in the database (smavag_regel, sql/105): every warning
   * point is one where it says `varnar`. Only the road the car follows (smavagPaFixar fixes in a row) may speak, with K's corridor
   * and lead over its warning points; then one call per slippery area: silent until both smavagTystS and smavagTystM have passed.
   */
  private evaluateSmavag(fix: Fix, heading: number, lead: (h: Hazard) => number): Candidate | null {
    if (this.smavagVag === null || this.smavagFixar < this.cfg.smavagPaFixar) return null;
    if (this.lastSmavagT !== null &&
        (fix.t - this.lastSmavagT < this.cfg.smavagTystS || this.odometerM - this.lastSmavagOdoM < this.cfg.smavagTystM)) return null;
    const i = this.smavagById.get(this.smavagVag);
    if (i === undefined) return null;
    const v = this.smavagar[i];
    const leadM = lead(v.h);
    let best: number | null = null;
    for (const j of v.h.warn) {
      const p = v.pts[j];
      if (p === undefined) continue;
      const { ahead, distM } = isAhead(fix, heading, p, this.cfg.corridorHalfAngleDeg);
      if (ahead && distM <= leadM && (best === null || distM < best)) best = distM;
    }
    if (best === null) return null;
    return { hazard: v.h, kind: "smavag", distM: best, alertKey: v.h.id, beta: true };
  }

  /**
   * V — viltrösten (docs/TROSKLAR-VILT.md, DECISIONS #1190): many wildlife accidents on the stretch the car is on, while the sun is
   * down. The car's road is the one with the nearest line that passes the road test (viltPaM, viltPaGrader), so only one road can
   * speak at a time, and a road without a number, one beside a stretch, never does. The car must have followed the stretch for
   * viltFoljtM: a road that crosses at a small angle is near for a few hundred metres (DECISIONS #1197). What is left runs along the
   * line in the driving direction, and the call is made while at least viltMinKvarM is left. The call is not lost when it has to
   * wait: the car is still on the stretch at the next fix.
   */
  private evaluateViltstracka(fix: Fix, heading: number): Candidate | null {
    let best: { h: ViltstrackaHazard; kvarM: number } | null = null, bestD = Infinity;
    for (const i of this.bruteForce ? this.viltGrid.all : this.viltGrid.near(fix)) {
      const { h, pts, langs } = this.viltstrackor[i];
      for (let k = 1; k < pts.length; k++) {
        const d = distToSegmentM(fix, pts[k - 1], pts[k]);
        if (!(d <= this.cfg.viltPaM) || !(d < bestD)) continue;
        const r = bearingDeg(pts[k - 1], pts[k]), framat = angDiffDeg(r, heading) <= this.cfg.viltPaGrader;
        if (!framat && angDiffDeg((r + 180) % 360, heading) > this.cfg.viltPaGrader) continue;
        const vid = langs[k - 1] + andelLangs(fix, pts[k - 1], pts[k]) * (langs[k] - langs[k - 1]);
        best = { h, kvarM: framat ? langs[langs.length - 1] - vid : vid };
        bestD = d;
      }
    }
    const vid = best === null ? null : best.h.id;
    if (vid !== this.viltVid) { this.viltVid = vid; this.viltVidOdoM = this.odometerM; }
    if (best === null || best.h.road === "" || this.odometerM - this.viltVidOdoM < this.cfg.viltFoljtM || best.kvarM < this.cfg.viltMinKvarM) return null;
    if (fix.utcS === undefined || (this.lastAnnatT !== null && fix.t - this.lastAnnatT < this.cfg.viltVantaS)) return null;
    const f = this.fired.get(best.h.id);
    if (f && (fix.t - f.t < this.cfg.viltUpprepaS || best.kvarM < this.cfg.viltUpprepaKvarM)) return null;
    if (!(solhojdDeg(fix.utcS, fix.lon, fix.lat) < this.cfg.viltSolGrader)) return null;
    return { hazard: best.h, kind: "viltstracka", distM: best.kvarM, alertKey: best.h.id };
  }
}


// ═══ engine/src/rutfilter.ts ═══
// Rutfiltret (kort #244, DECISIONS #360). Ren logik, inget I/O.
//
// Skuggmotorns huvudvarv slog i datorkraftens tak (546 kl 04:32 och 05:02Z 25/9, på :02/:32 — flytten från :00/:30 löste det inte).
// Arbetet låg i två loopar som prövade HELA Sverige för varje rutt: motorn prövar varje fara i varje fix (tusentals kameror, olyckor
// och stationer, några tusen fixar per rutt), och segmentprognosen mäter avståndet från varje provpunkt till alla ankare. En fara
// längre från rutten än motorns längsta räckvidd kan aldrig tala, och ett ankare längre bort än MAX_KM kan aldrig väga in. Filtret
// tar bort bara sådana, så utfallet är detsamma byte för byte — test/rutfilter.test.ts låser det.

/** Motorns längsta räckvidd (olyckornas tidiga rop, 10 km) plus fem km slack — härledd, aldrig skriven för hand. */
export const FARA_MARGINAL_KM =
  Math.max(DEFAULT_CONFIG.accidentMaxAheadM, DEFAULT_CONFIG.leadMaxM, DEFAULT_CONFIG.cameraTriggerM) / 1000 + 5;
/** Prognosens grannradie plus holdoutens avstånd till rutten plus tre km slack. */
export const ANKARE_MARGINAL_KM = MAX_KM + UPPMATT_KM + 3;

export type Ruta = { x0: number; x1: number; y0: number; y1: number };

/** Rutans ruta, vidgad med `marginalKm` åt alla håll. Försiktig: longitudgraden räknas vid den nordligaste punkten, där den är
 *  kortast i km, och latitudgraden som 110 km — rutan blir hellre för stor än för liten. */
export function rutaKring(line: [number, number][], marginalKm: number): Ruta {
  const lons = line.map((p) => p[0]), lats = line.map((p) => p[1]);
  const nord = Math.max(...lats.map((y) => Math.abs(y)));
  const dLat = marginalKm / 110, dLon = marginalKm / (111.32 * Math.cos((nord * Math.PI) / 180));
  return { x0: Math.min(...lons) - dLon, x1: Math.max(...lons) + dLon, y0: Math.min(...lats) - dLat, y1: Math.max(...lats) + dLat };
}

const iRutan = (x: number, y: number, r: Ruta) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

/** Farorna som kan tala på rutten. En punkt ska ligga i rutan; ett segment räcker att dess egen ruta skär rutans — ett långt
 *  segment kan korsa rutten utan att någon av dess brytpunkter ligger nära. Skuggans förfilter till 12/10; sedan dess
 *  farorVidLinjen nedan (DECISIONS #535). */
export function farorNaraRutten(hazards: Hazard[], line: [number, number][], marginalKm = FARA_MARGINAL_KM): Hazard[] {
  const r = rutaKring(line, marginalKm);
  return hazards.filter((h) => {
    if (h.kind === "kandidat") return false;   // K (DECISIONS #577): utanför urvalet, som i farorLangsRutten nedan
    if (h.kind === "smavag" || h.kind === "viltstracka") return false;   // S (DECISIONS #828) och V (#1190): utanför urvalet, som kandidaten
    if (h.kind === "slippery_segment") {
      const xs = h.line.map((p) => p[0]), ys = h.line.map((p) => p[1]);
      return Math.max(...xs) >= r.x0 && Math.min(...xs) <= r.x1 && Math.max(...ys) >= r.y0 && Math.min(...ys) <= r.y1;
    }
    return iRutan((h as { lon: number }).lon, (h as { lat: number }).lat, r);
  });
}

/** Ankarna som kan väga in i prognosen eller holdouten längs rutten. */
export function ankareNaraRutten<T extends { lon: number; lat: number }>(ankare: T[], line: [number, number][],
  marginalKm = ANKARE_MARGINAL_KM): T[] {
  const r = rutaKring(line, marginalKm);
  return ankare.filter((a) => iRutan(a.lon, a.lat, r));
}

// LÄNGS RUTTEN (favoriterna, DECISIONS #528). Rektangeln ovan tar allt inom rutans ruta plus marginalen — för en diagonal rutt en stor
// del av landet. Urvalet nedan tar det som ligger inom `marginalM` från själva linjen, och säger var längs den, så att en rapport kan
// ordna farorna i körordning. Samma räkning i android/engine/…/RouteFilter.kt och HalkvaktEngine/RouteFilter.swift, prövad mot
// engine/fixtures/langsrutten.json i alla tre.
//
// Avståndet är plant i en lokal projektion kring punkten (x = R·Δλ·cos φ, y = R·Δφ, R som haversineM), punkt mot sträcka utan
// sampling — billigt och lika i alla tre språk. Ett segment mäts brytpunkt mot linjen, linjens brytpunkter mot segmentet, och två
// sträckor som korsar varandra ger 0. Platsen längs rutten är längden fram till närmaste sträcka (haversine per sträcka) plus andelen
// av den.

/** En fara längs rutten: kortaste avståndet till linjen och platsen längs den, båda i meter. */
export type LangsRutten = { hazard: Hazard; avstandM: number; langsM: number };

const R_M = 6_371_000;
const RAD = Math.PI / 180;

/** Kortaste plana avståndet från p till sträckan a–b, och andelen t ∈ [0, 1] längs sträckan där det nås. */
function tillStracka(p: [number, number], a: [number, number], b: [number, number]): { d: number; t: number } {
  const k = Math.cos(p[1] * RAD) * R_M * RAD, m = R_M * RAD;
  const ax = (a[0] - p[0]) * k, ay = (a[1] - p[1]) * m, bx = (b[0] - p[0]) * k, by = (b[1] - p[1]) * m;
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L));
  return { d: Math.hypot(ax + t * dx, ay + t * dy), t };
}

/** Var sträckan p1–p2 korsar q1–q2, som andel t ∈ (0, 1) längs p1–p2, eller null. Plant i grader, räcker för att avgöra korsning. */
function korsning(p1: [number, number], p2: [number, number], q1: [number, number], q2: [number, number]): number | null {
  const rx = p2[0] - p1[0], ry = p2[1] - p1[1], sx = q2[0] - q1[0], sy = q2[1] - q1[1];
  const den = rx * sy - ry * sx;
  if (den === 0) return null;
  const t = ((q1[0] - p1[0]) * sy - (q1[1] - p1[1]) * sx) / den, u = ((q1[0] - p1[0]) * ry - (q1[1] - p1[1]) * rx) / den;
  return t > 0 && t < 1 && u > 0 && u < 1 ? t : null;
}

/** Farorna inom `marginalM` från linjen, i körordning (plats längs rutten, sedan id). En linje med en punkt duger inte. */
export function farorLangsRutten(hazards: Hazard[], line: [number, number][], marginalM: number): LangsRutten[] {
  if (line.length < 2) return [];
  const kum = [0];
  for (let i = 1; i < line.length; i++) kum.push(kum[i - 1] + haversineM({ lon: line[i - 1][0], lat: line[i - 1][1] }, { lon: line[i][0], lat: line[i][1] }));
  // Närmast linjen för en punkt: kortaste avståndet och platsen längs rutten där det nås.
  const narmast = (p: [number, number]) => {
    let d = Infinity, langs = 0;
    for (let i = 0; i < line.length - 1; i++) {
      const s = tillStracka(p, line[i], line[i + 1]);
      if (s.d < d) { d = s.d; langs = kum[i] + s.t * (kum[i + 1] - kum[i]); }
    }
    return { d, langs };
  };
  const ut: LangsRutten[] = [];
  for (const h of hazards) {
    // K (DECISIONS #577): kandidaten hör inte till urvalet längs rutten (favoriterna, skuggans förfilter) — hoppas över
    // uttryckligen, så att den inte faller bort som NaN. Kandidatens egen takt räknas av kandidatLangsRutten (segment.ts).
    if (h.kind === "kandidat") continue;
    if (h.kind === "smavag" || h.kind === "viltstracka") continue;   // S (DECISIONS #828) och V (#1190): utanför urvalet, som kandidaten
    let d: number, langs: number;
    if (h.kind === "slippery_segment") {
      ({ d, langs } = narmast(h.line[0]));
      for (const p of h.line.slice(1)) { const n = narmast(p); if (n.d < d) ({ d, langs } = n); }
      // Linjens brytpunkter mot segmentet: ett segment kan gå nära linjen mellan sina egna brytpunkter.
      for (let i = 0; i < line.length; i++) for (let j = 0; j < h.line.length - 1; j++) {
        const s = tillStracka(line[i], h.line[j], h.line[j + 1]);
        if (s.d < d) { d = s.d; langs = kum[i]; }
      }
      for (let i = 0; i < line.length - 1 && d > 0; i++) for (let j = 0; j < h.line.length - 1; j++) {
        const t = korsning(line[i], line[i + 1], h.line[j], h.line[j + 1]);
        if (t !== null) { d = 0; langs = kum[i] + t * (kum[i + 1] - kum[i]); break; }
      }
    } else {
      ({ d, langs } = narmast([h.lon, h.lat]));
    }
    if (d <= marginalM) ut.push({ hazard: h, avstandM: d, langsM: langs });
  }
  return ut.sort((a, b) => a.langsM - b.langsM || (a.hazard.id < b.hazard.id ? -1 : a.hazard.id > b.hazard.id ? 1 : 0));
}

/** Skuggans förfilter sedan 12/10 (Bengt, DECISIONS #535): farorna inom motorns längsta räckvidd från själva linjen, i stället för
 *  rektangeln runt hela rutten. Motorn räknar på farorna i den ordning de kommer, så snapshotens ordning behålls och urvalets
 *  körordning kastas. Samma varningar och samma undanträngda som utan filter (test/rutfilter.test.ts); mätt 11/10 och 12/10 på
 *  skuggans 30 rutter: 54–55 % av rektangelns faror och halva motorns tid (#528). */
export function farorVidLinjen(hazards: Hazard[], line: [number, number][]): Hazard[] {
  const valda = new Set(farorLangsRutten(hazards, line, FARA_MARGINAL_KM * 1000).map((x) => x.hazard));
  return hazards.filter((h) => valda.has(h));
}

/** Punkten `langsM` meter längs linjen (den sista punkten om linjen är kortare). */
export function punktLangs(line: [number, number][], langsM: number): [number, number] {
  let kvar = langsM;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const d = haversineM({ lon: a[0], lat: a[1] }, { lon: b[0], lat: b[1] });
    if (kvar <= d || i === line.length - 2) {
      const f = d === 0 ? 0 : Math.min(1, kvar / d);
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    kvar -= d;
  }
  return line[line.length - 1];
}

/** RÄCKVIDDEN SOM EN FARA — en SKUGGA, aldrig appens regel (Bengt 21/11: *"på 2 gör vi ny skugga"*, *"bygg in"*; DECISIONS #949,
 *  #950). Väderstationerna som kan tala som A2 (yta <= +1 °C och fukt, inte broar) inom `rackviddM` från rutten läggs på rutten, och
 *  en kedja där nästa ligger högst `zonM` längre fram är EN fara, på den första stationens punkt och med dess id: motorns regel om
 *  samma fara (10 min / 5 km) gäller då hela kedjan, som halkzonen (DECISIONS #624) för sträckorna. Stationer som inte kan tala, broar
 *  och alla andra faror står kvar som de är. Bara i TypeScript: skuggmotorn och `scripts/fuktskuggan-takt.ts`. */
export function stationerSomEnFara(hazards: Hazard[], line: [number, number][], rackviddM = 15_000, zonM = 15_000): Hazard[] {
  const talar = (h: Hazard) => h.kind === "icing_point" && !h.meta?.bridge && h.meta?.surfaceTempC != null &&
    h.meta.surfaceTempC <= 1 && h.meta?.moisture === true;
  const zoner: Hazard[] = [];
  let forra = -Infinity;
  for (const x of farorLangsRutten(hazards.filter(talar), line, rackviddM)) {
    if (x.langsM - forra > zonM) { const [lon, lat] = punktLangs(line, x.langsM); zoner.push({ ...x.hazard, lon, lat } as Hazard); }
    forra = x.langsM;
  }
  return [...hazards.filter((h) => !talar(h)), ...zoner];
}

/** En hal sträcka som halkans vägtest stoppade i en skuggkörning (DECISIONS #967). */
export interface VagtestRad {
  id: string;
  /** Sträckans vägnummer ur lägesfilen, eller null. */
  vag: string | null;
  /** Hur många GPS-lägen vägtestet stoppade sträckan på, före dess första varning i körningen. */
  n: number;
  /** Första stoppet: körningens sekund och hur långt fram sträckan låg då, i meter. */
  forstaT: number;
  forstaM: number;
  /** Närmast bilen kom sträckans linjer bland stoppen, i meter, och kursens vinkel mot linjen där, i grader (0–90). */
  linjeM: number;
  vinkel: number;
  /** När och hur långt fram sträckan talade senare i samma körning, eller null: vägtestet tystade den hela vägen. */
  talade: { t: number; distanceM: number } | null;
}

/** HALKANS VÄGTEST I SKUGGAN (Bengt 26/11: *"Sätt igång en mätning av den"*; DECISIONS #963, #967). Motorns krok `onVagtestStopp`
 *  ger ett stopp per GPS-läge; här blir de en rad per sträcka. Bara stoppen FÖRE sträckans första varning räknas: efter den har sträckan
 *  redan talat, och ett stopp när bilen lämnat vägen säger inget om vad testet kostar. En rad med `talade: null` är en varning som den
 *  gamla motorn sannolikt hade sagt (spärren och halkzonen kunde ha tystat den ändå); en rad med `talade` är en varning som kom senare,
 *  och `forstaM - talade.distanceM` är ungefär den förvarning som gick förlorad. Bara i TypeScript: skuggmotorn. */
export function vagtestRader(
  stopp: { hazardId: string; t: number; distM: number; linjeM: number; vinkel: number }[],
  alerts: { t: number; hazardId: string; distanceM: number }[],
  vag: (id: string) => string | null,
): VagtestRad[] {
  const forstaVarning = new Map<string, { t: number; distanceM: number }>();
  for (const a of alerts) if (!forstaVarning.has(a.hazardId)) forstaVarning.set(a.hazardId, { t: a.t, distanceM: a.distanceM });
  const rader = new Map<string, VagtestRad>();
  for (const s of stopp) {
    const talade = forstaVarning.get(s.hazardId) ?? null;
    if (talade && s.t >= talade.t) continue;
    const r = rader.get(s.hazardId);
    const linjeM = Math.round(s.linjeM), vinkel = Math.round(s.vinkel);
    if (!r) {
      rader.set(s.hazardId, { id: s.hazardId, vag: vag(s.hazardId), n: 1, forstaT: s.t, forstaM: Math.round(s.distM), linjeM, vinkel,
        talade: talade ? { t: talade.t, distanceM: talade.distanceM } : null });
    } else {
      r.n++;
      if (linjeM < r.linjeM) { r.linjeM = linjeM; r.vinkel = vinkel; }
    }
  }
  return [...rader.values()];
}


// ═══ engine/src/snapshot.ts ═══
// Snapshot → Hazard adapter. THE reference mapping from the published app files
// (data/app/v1/{static,live}.json) into the engine's hazard vocabulary. The Kotlin
// port must mirror this file 1:1 — it is deliberately boring.

export interface StaticDoc {
  schema: number;
  cameras: { id: string; lon: number; lat: number; bearing: number | null; road: string | null }[];
  /** Bridges' lines (DECISIONS #1110 punkt 6), read by id from the live `broar`. They do not change, so they travel with static.json,
   *  not with every live.json. Absent = no lines: every bridge fails the road test (villkor 4) and stays silent. */
  broar?: { id: string; linjer: [number, number][][] }[];
}

export interface LiveDoc {
  schema: number;
  generated_at: string;
  segments: { id: string; line: [number, number][]; code: number | null; info: string[]; road: string | null }[];
  weather: { id: string; lon: number; lat: number; yta: number | null; fukt: boolean;
             /** S3 (#524): timmar sedan regn och ytans fall på 30 min, positivt = faller (snapshot-core.ts). */
             regn_h?: number | null; lutning30?: number | null }[];
  deviations: {
    id: string; lon: number; lat: number; typ: string | null; road: string | null;
    /** Trafikverket SeverityCode, present only for real accidents (#28). */
    sev?: number | null;
    /** Clearance time as "HH:MM" Swedish wall clock, pre-formatted by the publisher. */
    slut?: string | null;
  }[];
  smhi: unknown[]; // not consumed by the engine v1 (map/UI layer)
  wildlife?: { id: string; lon: number; lat: number; art: string | null }[];
  /** #318 — Trafikverkets djur på vägen (AnimalPresenceObstruction). Ersätter `wildlife`, som publiceras tom. */
  djur?: { id: string; lon: number; lat: number; art: string | null; slut?: string | null }[];
  /** #38 — bridges whose nearest station is near freezing. Publisher pre-filters; engine re-checks. */
  bridges?: { id: string; lon: number; lat: number; road: string | null; yta: number | null; fukt: boolean }[];
  /** Bridges, the new rule (DECISIONS #1101): the bridges that speak now, each with the station it reads; the lines are in
   *  static.json. Old apps read only `bridges`, which stays empty, so they never hear a bridge without villkor 3–5. Absent or
   *  empty = no bridge. */
  broar?: { id: string; s: string; road: string | null; lon: number; lat: number }[];
  /** #576 — the candidate's warning stretches: the database rule's `varnar` points per stretch. Absent = switched off (#562
   *  punkt 5), empty = the rule is silent; both mean no candidate hazard. `tid` is the rule's hour; the engine does not read it. */
  kandidat?: { id: string; tid: string; punkter: [number, number][] }[];
}

export function snapshotToHazards(staticDoc: StaticDoc, liveDoc: LiveDoc): Hazard[] {
  const out: Hazard[] = [];
  for (const c of staticDoc.cameras) {
    out.push({ id: `cam:${c.id}`, kind: "camera", lon: c.lon, lat: c.lat, bearing: c.bearing });
  }
  for (const s of liveDoc.segments) {
    out.push({ id: `seg:${s.id}`, kind: "slippery_segment", line: s.line, meta: { code: s.code, info: s.info, road: s.road ?? null } });
  }
  for (const w of liveDoc.weather) {
    out.push({ id: `wx:${w.id}`, kind: "icing_point", lon: w.lon, lat: w.lat,
               meta: { surfaceTempC: w.yta, moisture: w.fukt, rainH: w.regn_h ?? null, fall30C: w.lutning30 ?? null } });
  }
  for (const d of liveDoc.deviations) {
    out.push({
      id: `dev:${d.id}`, kind: "accident", lon: d.lon, lat: d.lat,
      meta: { severityCode: d.sev ?? null, endTimeLocal: d.slut ?? null, road: d.road ?? null },
    });
  }
  for (const v of liveDoc.wildlife ?? []) {
    out.push({ id: `vilt:${v.id}`, kind: "wildlife", lon: v.lon, lat: v.lat });
  }
  for (const v of liveDoc.djur ?? []) {
    out.push({ id: `djur:${v.id}`, kind: "wildlife", lon: v.lon, lat: v.lat, meta: { art: v.art ?? null } });
  }
  for (const b of liveDoc.bridges ?? []) {
    out.push({ id: `bro:${b.id}`, kind: "icing_point", lon: b.lon, lat: b.lat,
               meta: { surfaceTempC: b.yta, moisture: b.fukt, bridge: true } });
  }
  const broLinjer = new Map((staticDoc.broar ?? []).map((b) => [b.id, b.linjer]));
  for (const b of liveDoc.broar ?? []) {
    out.push({ id: `bro:${b.id}`, kind: "icing_point", lon: b.lon, lat: b.lat,
               meta: { surfaceTempC: null, moisture: true, bridge: true, road: b.road, station: b.s, lines: broLinjer.get(b.id) ?? [] } });
  }
  for (const k of liveDoc.kandidat ?? []) {
    out.push({ id: `kand:${k.id}`, kind: "kandidat", points: k.punkter, segmentHazardId: `seg:${k.id}` });
  }
  return out;
}


// ═══ publish/rapport-core.ts ═══
// RAPPORTFILEN OCH FAVORITPROVET (favoriterna, DECISIONS #529). Ren logik, inget I/O — Deno-kopplingen bor i
// supabase/functions/favoritprov/main.ts (testmiljön) och supabase/functions/favoriter/main.ts (appens fil, DECISIONS #617), och
// index.ts där är genererade av scripts/bundle-favoritprov.ts och scripts/bundle-favoriter.ts.
//
// 1. byggRapport: det lägesfilen saknar, ur Trafikverkets öppna API när filen byggs (ingen ny tabell, docs/FAVORITER.html §7):
//    stationernas namn och lufttemperatur, olyckornas och djurens text, hinder, kömeddelanden, vägarbeten, hastigheter, omledningar,
//    restider och färjor. Delad i en SNABB del (statusar, punkter, texter) och en LÅNGSAM (linjerna), så att linjerna bara skrivs när
//    de ändras (§7: annars ~17 MB om dygnet i en historik).
// 2. favoritRapport: det fliken skulle visa för en sparad rutt, ur lägesfilen och rapportfilen, i favoritsidans viktordning (§3).
//    Urvalet längs rutten är motorns farorLangsRutten (#528). Avstånden per slag är PROVMILJÖNS parametrar (MARGINALER nedan), inte
//    appens trösklar: de hör till Axels form och skrivs som trösklar först då.
// Allt är Trafikverkets och SMHI:s öppna data. Ingen rutt för en verklig förare finns här — provets rutter är skuggans.

/** En halksträckas text när rapporten saknar ord (DECISIONS #964): halka för kod 3 och 4, risk för kod 2. */
export const UTAN_ORD_HALKA = "halka rapporterad på sträckan";
export const UTAN_ORD_RISK = "risk för halka rapporterad på sträckan";

export type Linje = [number, number][];
export type Slag = "frysrisk" | "halka" | "olycka" | "hinder" | "vilt" | "ko" | "restid" | "vagarbete" | "hastighet" | "omledning"
  | "farja" | "kamera" | "smhi";
/** Favoritsidans viktordning (docs/FAVORITER.html §3, punkt 3): halka och frysrisk först, SMHI sist. */
export const ORDNING: Slag[] = ["halka", "frysrisk", "olycka", "hinder", "vilt", "ko", "restid", "vagarbete", "hastighet", "omledning",
  "farja", "kamera", "smhi"];
export const RUBRIK: Record<Slag, string> = { halka: "halt väglag på sträckorna", frysrisk: "frysrisk vid stationerna", olycka: "olyckor",
  hinder: "hinder", vilt: "vilt", ko: "köer", restid: "restider", vagarbete: "vägarbeten", hastighet: "hastighet",
  omledning: "omledningar", farja: "färjor", kamera: "fartkameror", smhi: "SMHI-varningar" };

/** Provmiljöns avstånd till rutten per slag, i meter, när rutten följer vägen (OSRM på OpenStreetMap, kort #338, DECISIONS #531):
 *  linjer och kameror 100 m (Trafikverkets och OpenStreetMaps vägmitt skiljer några tiotal meter, och en motorvägs körbanor ligger
 *  isär), olyckor, hinder och djur 150 m, stationer och färjor 500 m (en station står vid vägen, en färjeled är en punkt mitt i
 *  överfarten). Sedan DECISIONS #637 är de också appens trösklar, i Swift och Kotlin, och kontraktsgrinden vaktar kopiorna. */
export const MARGINALER: Record<Slag, number> = { halka: 100, frysrisk: 500, olycka: 150, hinder: 150, vilt: 150, ko: 100,
  restid: 100, vagarbete: 100, hastighet: 100, omledning: 100, farja: 500, kamera: 100, smhi: 0 };
/** Avstånden för raka rutter, som skuggans brytpunkter (DECISIONS #529): 1,5 km, 2 km för stationer och färjor. */
export const MARGINALER_RAKA: Record<Slag, number> = { halka: 1500, frysrisk: 2000, olycka: 1500, hinder: 1500, vilt: 1500, ko: 1500,
  restid: 1500, vagarbete: 1500, hastighet: 1500, omledning: 1500, farja: 2000, kamera: 1500, smhi: 0 };
/** En LINJE ligger längs rutten först när minst LANGS_ANDEL av den, eller LANGS_MINST_M, ligger inom marginalen — en väg som bara
 *  korsar rutten är 0 m från den i korsningen, och då hade varje vägarbete och restidssträcka på en tvärväg kommit med (#531). */
export const LANGS_ANDEL = 0.5, LANGS_MINST_M = 500, LANGS_STEG_M = 100;

/** En post i rapportfilens snabba del (schema 2, #530). `t` är Trafikverkets egen rubrik; körfält, gräns, slut och restid är fält,
 *  och den läsbara texten sätts ihop av visning() — som appen skulle göra. `p` en punkt, `l` id för en linje i den långsamma delen. */
export type Post = { id: string; slag: Slag; rubrik: string; t?: string; p?: [number, number]; l?: string; vag?: string | null;
  start?: string | null; slut?: string | null; korfalt?: number; grans?: number; sev?: number | null; tid?: number; normal?: number;
  status?: string | null; text?: string; [k: string]: unknown };
export type Rapport = { schema: 2; generated_at: string; poster: Post[]; noter: string[];
  stationer: Record<string, { namn: string; luft: number | null }> };
export type Linjer = { schema: 2; generated_at: string; linjer: Record<string, Linje[]> };

// ── Trafikverkets geometri ──────────────────────────────────────────────────────────────────────────────────────────────────
// Fyra decimaler, ungefär 11 m — nog för att jämföra med en rutt, och en sjättedel av punkternas vikt (#530).
const tal = (s: string) => Math.round(Number(s) * 1e4) / 1e4;
export function punktUr(wkt: unknown): [number, number] | null {
  const m = /POINT\s*Z?\s*\(\s*([-\d.]+)\s+([-\d.]+)/.exec(String(wkt ?? ""));
  return m ? [tal(m[1]), tal(m[2])] : null;
}
/** LINESTRING och MULTILINESTRING (även med Z) till en lista av linjer. */
export function linjerUr(wkt: unknown): Linje[] {
  const s = String(wkt ?? "");
  if (!/LINESTRING/.test(s)) return [];
  return [...s.matchAll(/\(([^()]+)\)/g)].map((m) => glesa(m[1].split(",").map((par) => {
    const [x, y] = par.trim().split(/\s+/); return [tal(x), tal(y)] as [number, number];
  }))).filter((l) => l.length >= 2);
}
/** Stryker brytpunkter närmare än GLES_M den förra som behölls; den sista behålls alltid, så linjen slutar där den slutade (#530). */
export const GLES_M = 20;
export function glesa(l: Linje): Linje {
  if (l.length <= 2) return l;
  const ut: Linje = [l[0]];
  for (let i = 1; i < l.length - 1; i++) {
    const [x0, y0] = ut[ut.length - 1], [x, y] = l[i];
    if (Math.hypot((x - x0) * 111_320 * Math.cos((y0 * Math.PI) / 180), (y - y0) * 110_574) >= GLES_M) ut.push(l[i]);
  }
  ut.push(l[l.length - 1]);
  return ut;
}

const ren = (s: unknown, n = 140) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
// Formaterarna skapas EN gång: toLocale…String med tidszon bygger en ny vid varje anrop, och rutterna tog 1 895 ms i stället för
// 152 när visning() anropades för varje post (torrkörningen 38138648357).
const FMT_KLOCKA = new Intl.DateTimeFormat("sv-SE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" });
const FMT_DATUM = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" });
const FMT_ISO = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" });
const klocka = (iso: unknown) => {
  const t = Date.parse(String(iso ?? "")); if (!Number.isFinite(t)) return null;
  return FMT_KLOCKA.format(t);
};
const datum = (iso: unknown) => {
  const t = Date.parse(String(iso ?? "")); if (!Number.isFinite(t)) return null;
  return FMT_DATUM.format(t);
};
/** Svenskt datum som ÅÅÅÅ-MM-DD (sv-SE skriver så). */
const datumIso = (iso: unknown) => {
  const v = Date.parse(String(iso ?? "")); if (!Number.isFinite(v)) return null;
  return FMT_ISO.format(v);
};
/** Trafikverkets påverkan (SeverityCode; 3 förekommer inte, CLAUDE.md) i texten för meddelandena, som skissen i FAVORITER §3
 *  (*liten påverkan*): en avstängning med *ingen påverkan* är inte en väg som är stängd för föraren (DECISIONS #641). */
export const PAVERKAN: Record<number, string> = { 1: "ingen påverkan", 2: "liten påverkan", 4: "stor påverkan", 5: "mycket stor påverkan" };
const MED_PAVERKAN: Slag[] = ["vagarbete", "olycka", "hinder"];
/** Den läsbara texten för en post, ur fälten — som appen skulle sätta ihop den (#530). */
export function visning(p: Post): string {
  if (p.text) return p.text;   // färjorna bär sin text färdig
  if (p.slag === "restid" || (p.slag === "ko" && p.id.startsWith("tt:")))
    return p.tid != null ? `${p.tid} minuter, normalt ${p.normal ?? "–"}` : "restid saknas";
  const slut = p.slut === "tv" ? "tills vidare" : p.slut ? `till ${datum(p.slut + "T12:00:00Z")}` : "";
  const paverkan = p.sev != null && PAVERKAN[p.sev] && MED_PAVERKAN.includes(p.slag) ? `${PAVERKAN[p.sev]} enligt Trafikverket` : "";
  return [p.t ?? "", p.korfalt ? `${p.korfalt} körfält avstängda` : "", p.grans ? `${p.grans} km/h förbi vägarbetet` : "", paverkan, slut,
    p.slag === "olycka" || p.slag === "hinder" || p.slag === "ko" ? `rapporterad ${klocka(p.start) ?? "–"}` : ""].filter(Boolean).join(" · ");
}
/** Vägnamnen skrivna lika, så att sammanslagningen per väg träffar: E-vägar som "E22", övriga som "väg 17" — Trafikverket skriver
 *  "17", "Väg 17" och "väg 17" om vartannat (kamerornas *17* i visningen). Inget namn blir null. */
export function vagNamn(v: unknown): string | null {
  const s = String(v ?? "").trim(); if (!s) return null;
  const e = /^e\s*(\d+)$/i.exec(s); if (e) return `E${e[1]}`;
  const n = /^(?:väg|rv|riksväg|länsväg)?\s*(\d+)$/i.exec(s); if (n) return `väg ${n[1]}`;
  return s.slice(0, 20);
}
const VAGARBETE = new Set(["MaintenanceWorks", "RoadOrCarriagewayOrLaneManagement"]);
const HINDER = new Set(["obstructionOnTheRoad", "objectOnTheRoad", "brokenDownVehicle"]);
const HASTIGHET = /hastighet|speedRestriction/i, OMLEDNING = /omled|divers|detour/i;   // som mätningen #528, efter rättelsen

/** Vilket slag en aktiv avvikelse är, eller null. Olyckor och djur finns redan i lägesfilen; här får de text och plats. */
export function slagFor(d: any): Slag | null {
  const kod = `${d.MessageCode ?? ""} ${d.MessageCodeValue ?? ""}`;
  if (d.MessageTypeValue === "Accident") return "olycka";
  if (d.MessageTypeValue === "AnimalPresenceObstruction" || d.MessageCodeValue === "animalsOnTheRoad") return "vilt";
  if (d.MessageTypeValue === "AbnormalTraffic") return "ko";
  if (HINDER.has(d.MessageCodeValue)) return "hinder";
  if (OMLEDNING.test(kod) || OMLEDNING.test(String(d.TemporaryLimit ?? ""))) return "omledning";
  if (HASTIGHET.test(String(d.TemporaryLimit ?? "")) || HASTIGHET.test(kod)) return "hastighet";
  if (VAGARBETE.has(d.MessageTypeValue)) return "vagarbete";
  return null;
}

export type In = {
  nu: number;
  situationer: any[];                       // Situation 1.6
  restider: any[];                          // TravelTimeRoute 1.6
  restidsfel?: string;                      // restidsfrågans fel, när den föll (restiderSakert)
  farjor: any[];                            // FerryAnnouncement 1.2, de närmaste 24 timmarna
  farjeleder: any[];                        // FerryRoute 1.2
  stationer: { id: string; namn: string; luft: number | null }[];   // weather_latest
};

/** Den äldsta mättid en restidssträcka får ha för att stå i rapporten, i minuter (DECISIONS #1042). Trafikverket slutar uppdatera
 *  TravelTimeRoute 1/2 2027, och en fryst restid får inte stå som färsk. En sträcka utan läsbar mättid tas inte heller med. */
export const RESTID_MAX_MIN = 30;
/** Noten när restidsfrågan föll. Vakthunden larmar på den (supabase/functions/vakthund/index.ts bär samma text). */
export const RESTIDSFEL = "restiderna kunde inte hämtas: ";
/** Restidsfrågan får falla utan att rapporten faller (#1042): utan restider, med felet, som byggRapport skriver som not. */
export function restiderSakert<T extends { rader: any[]; byte: number }>(svar: Promise<T>): Promise<{ rader: any[]; byte: number; fel?: string }> {
  return svar.then((s) => s, (e) => ({ rader: [], byte: 0, fel: String(e).slice(0, 160) }));
}

/** En fråga till Trafikverkets öppna API. */
export type Fraga = { objecttype: string; version: string; ns: string; filter: string; include: string[] };
/** Frågorna bakom rapportfilen, i ordningen situationer, restider, färjor, färjeleder. Delade av favoritprovet och favoriter (appens
 *  fil, DECISIONS #617), så att testmiljön och appens fil aldrig ställer olika frågor. Bara de slag rapporten bär, bara aktiva, och
 *  bara fälten den läser — svaret för hela Situation är stort. */
export function rapportFragor(nu: number): Fraga[] {
  const fran = new Date(nu).toISOString(), till = new Date(nu + 24 * 3_600_000).toISOString();
  const TYPER = "Accident,AnimalPresenceObstruction,AbnormalTraffic,MaintenanceWorks,RoadOrCarriagewayOrLaneManagement,VehicleObstruction,GeneralObstruction";
  // Deviation.Deleted finns inte (torrkörningen 38135721921: "Invalid query attribute"); Situation.Deleted gör det.
  const DEV = ["Id", "Suspended", "StartTime", "EndTime", "CreationTime", "ValidUntilFurtherNotice", "MessageTypeValue", "MessageCode",
    "MessageCodeValue", "Header", "Message", "RoadNumber", "LocationDescriptor", "SeverityCode", "SeverityText", "NumberOfLanesRestricted",
    "TemporaryLimit", "TrafficRestrictionType", "Geometry.Point.WGS84", "Geometry.Line.WGS84"].map((f) => `Deviation.${f}`);
  return [
    // Inget tidsfilter här: avvikelser utan sluttid (vägarbeten tills vidare) skulle falla bort. byggRapport avgör vad som är aktivt.
    { objecttype: "Situation", version: "1.6", ns: "road.trafficinfo", filter: `<IN name="Deviation.MessageTypeValue" value="${TYPER}"/>`, include: ["Id", "Deleted", ...DEV] },
    { objecttype: "TravelTimeRoute", version: "1.6", ns: "road.trafficinfo", filter: "",
      include: ["Id", "Name", "TravelTime", "FreeFlowTravelTime", "TrafficStatus", "MeasureTime", "Geometry.WGS84"] },
    { objecttype: "FerryAnnouncement", version: "1.2", ns: "ferry.trafficinfo", filter: `<AND><GTE name="DepartureTime" value="${fran}"/><LT name="DepartureTime" value="${till}"/></AND>`, include: [] },
    { objecttype: "FerryRoute", version: "1.2", ns: "ferry.trafficinfo", filter: "", include: [] },
  ];
}

/** Stationerna rapporten bär: bara de i lägesfilens weather[] (ytan högst +3 °C), de enda som kan stå som frysrisk — namnen för alla
 *  855 vägde 8,8 kB (#530). `latest` är raderna ur weather_latest. */
export function kallaStationer(live: Pick<LiveDoc, "weather">, latest: { station_id: unknown; name: unknown; air_temp_c: unknown }[]): In["stationer"] {
  const kalla = new Set((live.weather as any[]).map((w) => String(w.id)));
  return latest.filter((w) => kalla.has(String(w.station_id)))
    .map((w) => ({ id: String(w.station_id), namn: String(w.name ?? ""), luft: w.air_temp_c == null ? null : Number(w.air_temp_c) }));
}

/** Rapportfilens två delar ur Trafikverkets svar. Rena data; texten är Trafikverkets egen, bara kortad. */
export function byggRapport(x: In): { snabb: Rapport; lang: Linjer } {
  const iso = new Date(x.nu).toISOString();
  const poster: Post[] = [], linjer: Record<string, Linje[]> = {}, noter: string[] = [];
  let lagda = 0, sammanslagna = 0;
  for (const s of x.situationer) {
    if (s.Deleted) continue;
    const egna: Post[] = [], granser: number[] = [];
    for (const d of s.Deviation ?? []) {
      if (d.Suspended) continue;
      const start = d.StartTime ? Date.parse(d.StartTime) : -Infinity, slut = d.EndTime ? Date.parse(d.EndTime) : Infinity;
      if (!(start <= x.nu && x.nu < slut)) continue;
      const slag = slagFor(d); if (!slag) continue;
      const p = punktUr(d.Geometry?.Point?.WGS84), l = linjerUr(d.Geometry?.Line?.WGS84);
      if (!p && !l.length) continue;
      const id = `dev:${d.Id}`;
      const kmh = Number(/(\d+)\s*km\/h/i.exec(String(d.TemporaryLimit ?? ""))?.[1]);
      const post: Post = { id, slag, rubrik: slag === "hastighet" ? (Number.isFinite(kmh) ? `${kmh} km/h` : "Tillfälligt nedsatt hastighet")
        : slag === "omledning" ? "Omledning"
        // Trafikverkets *Vägen avstängd* som rubrik fick det att låta som att förarens väg var stängd, också för en tunnel med
        // nattarbete och *ingen påverkan* (Bengt 18/10, DECISIONS #641). Rubriken är vår egen; Trafikverkets mening står i texten.
        : ren(d.MessageCode, 60) === "Vägen avstängd" ? "Avstängning" : ren(d.MessageCode, 60) || RUBRIK[slag],
        t: ren(d.Header ?? d.Message, 100) || ren(d.LocationDescriptor, 100) || undefined,
        ...(p ? { p } : {}), ...(l.length ? { l: id } : {}), vag: vagNamn(d.RoadNumber),
        ...(slag === "vagarbete" || slag === "olycka" || slag === "hinder" || slag === "ko" ? { start: d.StartTime ?? d.CreationTime ?? null } : {}),
        ...(slag !== "olycka" ? { slut: d.ValidUntilFurtherNotice ? "tv" : d.EndTime ? datumIso(d.EndTime) : null } : {}),
        ...(d.NumberOfLanesRestricted ? { korfalt: Number(d.NumberOfLanesRestricted) } : {}), sev: d.SeverityCode ?? null };
      if (l.length) linjer[id] = l;
      if (slag === "hastighet" && Number.isFinite(kmh)) granser.push(kmh);
      egna.push(post);
    }
    // Hastigheten vid ett vägarbete är vägarbetets (795 av 841 låg inom 100 m av ett, #530): den lägsta gränsen läggs på situationens
    // vägarbete, och hastighetsposterna stryks. En hastighet utan vägarbete i samma situation står kvar för sig.
    // Och en situation är ETT vägarbete: Trafikverket skriver ofta samma arbete som både *Vägarbete* och *Körfältsavstängningar*
    // (visningen mot första körningen, "Vägarbete söder om Vä" två gånger). De slås ihop i den första: flest avstängda körfält,
    // högsta påverkan, första texten och geometrin; de andras linjer stryks.
    const va = egna.filter((q) => q.slag === "vagarbete");
    const forsta = va[0];
    for (const q of egna) {
      if (q.slag === "hastighet" && va.length && granser.length) { lagda++; delete linjer[q.id]; continue; }
      if (q.slag === "vagarbete" && q !== forsta) {
        if (q.korfalt && (!forsta.korfalt || q.korfalt > forsta.korfalt)) forsta.korfalt = q.korfalt;
        if (q.sev != null && (forsta.sev == null || q.sev > forsta.sev)) forsta.sev = q.sev;
        if (!forsta.t && q.t) forsta.t = q.t;
        if (!forsta.p && !forsta.l) { forsta.p = q.p; forsta.l = q.l; } else if (q.l && q.l !== forsta.l) delete linjer[q.l];
        sammanslagna++; continue;
      }
      if (q === forsta && granser.length) q.grans = Math.min(...granser);
      poster.push(q);
    }
  }
  if (lagda) noter.push(`${lagda} hastigheter lagda på sitt vägarbete`);
  if (sammanslagna) noter.push(`${sammanslagna} avvikelser sammanslagna med sitt vägarbete i samma situation`);
  let gamla = 0;
  for (const r of x.restider) {
    if (!(x.nu - Date.parse(r.MeasureTime) <= RESTID_MAX_MIN * 60_000)) { gamla++; continue; }   // saknad tid ger NaN: tas inte med
    const l = linjerUr(r.Geometry?.WGS84); if (!l.length) continue;
    const id = `tt:${r.Id}`; linjer[id] = l;
    const tid = Number(r.TravelTime), normal = Number(r.FreeFlowTravelTime);
    const min = (s: number) => Math.round(s / 60);
    const extra = Number.isFinite(tid) && Number.isFinite(normal) ? min(tid) - min(normal) : null;
    poster.push({ id, slag: extra !== null && extra >= 2 ? "ko" : "restid", rubrik: ren(r.Name, 80) || "Restidssträcka", l: id,
      ...(Number.isFinite(tid) ? { tid: min(tid) } : {}), ...(Number.isFinite(normal) ? { normal: min(normal) } : {}), status: r.TrafficStatus ?? null });
  }
  if (gamla) noter.push(`${gamla} restidssträckor äldre än ${RESTID_MAX_MIN} min eller utan mättid utelämnade`);
  if (x.restidsfel) noter.push(RESTIDSFEL + x.restidsfel);
  const ledLinje = new Map<string, string>();
  // FerryRoute bär en PUNKT för leden, inte en linje (torrkörningen 38135721921). Överfarterna är korta, så punkten mäts mot rutten
  // med färjans marginal; en led med linje mäts som linje.
  const ledPunkt = new Map<string, [number, number]>();
  for (const f of x.farjeleder) {
    const l = linjerUr(f.Geometry?.WGS84), p = punktUr(f.Geometry?.WGS84);
    if (l.length) { const id = `led:${f.Id}`; linjer[id] = l; ledLinje.set(String(f.Id), id); } else if (p) ledPunkt.set(String(f.Id), p);
  }
  if (x.farjeleder.length && !ledLinje.size && !ledPunkt.size) noter.push(`färjelederna saknar geometri (${Object.keys(x.farjeleder[0] ?? {}).join(", ")})`);
  const perLed = new Map<string, any[]>();
  for (const a of x.farjor) {
    if (a.Deleted) continue;
    const led = String(a.Route?.Id ?? ""); const l = perLed.get(led) ?? []; l.push(a); perLed.set(led, l);
  }
  for (const [led, avg] of perLed) {
    const lid = ledLinje.get(led), lp = ledPunkt.get(led); if (!lid && !lp) continue;
    avg.sort((a, b) => Date.parse(a.DepartureTime) - Date.parse(b.DepartureTime));
    const nasta = avg.slice(0, 3).map((a) => `${klocka(a.DepartureTime)} från ${ren(a.FromHarbor?.Name, 40)}`);
    poster.push({ id: `farja:${led}`, slag: "farja", rubrik: ren(avg[0].Route?.Name, 60) || "Färja", text: `nästa ${nasta.join(", ")}`,
      ...(lid ? { l: lid } : { p: lp }), avgangar24h: avg.length });
  }
  const stationer = Object.fromEntries(x.stationer.map((s) => [s.id, { namn: s.namn, luft: s.luft }]));
  return { snabb: { schema: 2, generated_at: iso, poster, noter, stationer }, lang: { schema: 2, generated_at: iso, linjer } };
}

// ── Favoritprovet: det fliken skulle visa för en rutt ───────────────────────────────────────────────────────────────────────
export type Rad = { id: string; slag: Slag; rubrik: string; text: string; avstandM: number; langsM: number;
  /** Vägnumret när källan säger det, och starttiden för avvikelser — sammanslagningen och notisregeln läser dem (#530). */
  vag: string | null; start: string | null };

const grader = (v: number | null | undefined) => v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1).replace(".", ",")} °C`;
/** Punkt i polygon (GeoJSON-ringar, jämn–udda), för SMHI:s områden. */
function iRing(x: number, y: number, ring: number[][]): boolean {
  let inne = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inne = !inne;
  }
  return inne;
}
function polygonTraffar(geom: any, rutt: Linje): boolean {
  const polys: number[][][][] = geom?.type === "Polygon" ? [geom.coordinates] : geom?.type === "MultiPolygon" ? geom.coordinates : [];
  // Rutten provas var 0,02:e grad (~1–2 km): räcker för ett länsstort område.
  for (let i = 0; i < rutt.length - 1; i++) {
    const [ax, ay] = rutt[i], [bx, by] = rutt[i + 1]; const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.02));
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n;
      if (polys.some((poly) => iRing(x, y, poly[0]) && !poly.slice(1).some((hal) => iRing(x, y, hal)))) return true;
    }
  }
  return false;
}

/** Rutnätet längs rutten: rutor om RUTA_GRAD grader, och i varje ruta indexen för ruttens sträckor som — vidgade med marginM — når in
 *  i den. Svaret för en kandidat (punkt eller linjens rektangel) är det första och sista sträckindexet i dess rutor, eller null om
 *  ingen sträcka ligger nära. Kandidaten behöver då bara mätas mot den biten av rutten: en sträcka utanför rutorna ligger längre bort
 *  än marginalen (#531; rutterna längs vägen har 200–1 460 punkter, och varje linje mot hela rutten tog sekunder). Försiktigt: hellre
 *  en ruta för mycket än en för lite. */
export const RUTA_GRAD = 0.05;
export function rutnat(rutt: Linje, marginM: number): (geo: Hazard[]) => [number, number] | null {
  const rutor = new Map<string, number[]>();
  const nord = Math.max(...rutt.map((p) => Math.abs(p[1])));
  const dy = marginM / 110_000, dx = marginM / (111_320 * Math.cos((nord * Math.PI) / 180));
  const cell = (v: number) => Math.floor(v / RUTA_GRAD);
  for (let i = 0; i < rutt.length - 1; i++) {
    const [ax, ay] = rutt[i], [bx, by] = rutt[i + 1];
    for (let cx = cell(Math.min(ax, bx) - dx); cx <= cell(Math.max(ax, bx) + dx); cx++)
      for (let cy = cell(Math.min(ay, by) - dy); cy <= cell(Math.max(ay, by) + dy); cy++) {
        const k = `${cx},${cy}`; const l = rutor.get(k); if (l) l.push(i); else rutor.set(k, [i]);
      }
  }
  return (geo) => {
    let i0 = Infinity, i1 = -Infinity;
    for (const h of geo) {
      const ps: number[][] = h.kind === "slippery_segment" ? h.line : [[(h as any).lon, (h as any).lat]];
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y] of ps) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      for (let cx = cell(x0); cx <= cell(x1); cx++) for (let cy = cell(y0); cy <= cell(y1); cy++) {
        const l = rutor.get(`${cx},${cy}`);
        if (l) for (const s of l) { if (s < i0) i0 = s; if (s > i1) i1 = s; }
      }
    }
    return i0 === Infinity ? null : [i0, i1];
  };
}

/** Ligger linjen längs rutten och inte bara tvärs över den? Linjen provas var LANGS_STEG_M:e meter. */
export function langsVagen(geo: Hazard[], rutt: Linje, marginalM: number): boolean {
  const prov = geo.flatMap((h) => h.kind === "slippery_segment" ? samplePolyline(h.line, LANGS_STEG_M) : [])
    .map((q, i) => ({ id: `s${i}`, kind: "accident", lon: q.lon, lat: q.lat } as Hazard));
  if (!prov.length) return true;
  const inom = farorLangsRutten(prov, rutt, marginalM).length;
  return inom / prov.length >= LANGS_ANDEL || inom * LANGS_STEG_M >= LANGS_MINST_M;
}

/** Det fliken skulle visa för rutten: rader i viktordning, inom slagets ordning i körordning. */
export function favoritRapport(rutt: Linje, live: LiveDoc, stat: StaticDoc, snabb: Rapport, lang: Linjer,
  marginal: Record<Slag, number> = MARGINALER): Rad[] {
  // Varje kandidat har en eller flera geometrier: en punkt, eller linjens delar var för sig (en multilinje sammanfogad till en linje
  // skulle få en falsk sträcka mellan delarna, som kan korsa rutten). Den närmaste delen räknas.
  const kand: { id: string; slag: Slag; rubrik: string; text: string; geo: Hazard[]; vag?: string | null; start?: string | null; post?: Post }[] = [];
  const pkt = (id: string, lon: number, lat: number) => [{ id, kind: "accident", lon, lat } as Hazard];
  const lin = (id: string, delar: Linje[]) => delar.filter((l) => l.length >= 2).map((line, i) => ({ id: `${id}#${i}`, kind: "slippery_segment", line } as Hazard));
  const st = snabb.stationer;
  const cfg = DEFAULT_CONFIG;
  // Risk eller halka, som rösten (DECISIONS #963, #964): kod 2 utan halkord säger risk, ett halkord eller kod 3 och 4 säger halka.
  for (const s of live.segments) {
    const risk = !halkaRapporterad({ code: s.code, info: s.info });
    kand.push({ id: `seg:${s.id}`, slag: "halka", rubrik: `${risk ? "Halkrisk" : "Halt väglag"}${vagNamn(s.road) ? ` på ${vagNamn(s.road)}` : ""}`,
      text: s.info.join(", ") || (risk ? UTAN_ORD_RISK : UTAN_ORD_HALKA), geo: lin(`seg:${s.id}`, [s.line]), vag: vagNamn(s.road) });
  }
  for (const w of live.weather) {
    const t = w.yta, frys = t != null && t <= 1 && w.fukt;
    // S3 (#524): samma villkor som motorn, med motorns startvärden.
    const beta = !frys && t != null && w.regn_h != null && w.lutning30 != null && t >= cfg.efterhalkaYtaMinC && t <= cfg.efterhalkaYtaMaxC
      && w.lutning30 >= cfg.efterhalkaFall30C && w.regn_h <= cfg.efterhalkaRegnH;
    if (!frys && !beta) continue;
    const namn = st[w.id]?.namn;
    kand.push({ id: `wx:${w.id}`, slag: "frysrisk", rubrik: `Frysrisk vid stationen${namn ? ` i ${namn}` : ""}${beta ? " (beta)" : ""}`,
      text: `Vägytan ${grader(t)}, luften ${grader(st[w.id]?.luft)}${w.fukt ? ", fukt på vägbanan" : ""}${beta ? ", efter regnet" : ""}`,
      geo: pkt(`wx:${w.id}`, w.lon, w.lat) });
  }
  for (const b of live.bridges ?? []) if (b.yta != null && b.yta <= 3 && b.fukt) kand.push({ id: `bro:${b.id}`, slag: "frysrisk",
    rubrik: `Frysrisk på bron${vagNamn(b.road) ? ` på ${vagNamn(b.road)}` : ""}`, text: `närmaste station ${grader(b.yta)}`, geo: pkt(`bro:${b.id}`, b.lon, b.lat), vag: b.road });
  for (const c of stat.cameras) kand.push({ id: `cam:${c.id}`, slag: "kamera", rubrik: "Fartkamera", text: vagNamn(c.road) ?? "",
    geo: pkt(`cam:${c.id}`, c.lon, c.lat), vag: vagNamn(c.road) });
  for (const p of snabb.poster) {
    const geo = p.l ? lin(p.id, lang.linjer[p.l] ?? []) : p.p ? pkt(p.id, p.p[0], p.p[1]) : [];
    // Texten sätts ihop först för det som träffar rutten (nedan): visning() för varje post på varje rutt kostade mest av tiden.
    if (geo.length) kand.push({ id: p.id, slag: p.slag, rubrik: p.rubrik, text: "", post: p, geo, vag: (p.vag as string | null) ?? null,
      start: (p.start as string | null) ?? null });
  }
  // Grovt förfilter per rutt: ett RUTNÄT längs vägen (#531). Varje ruta som en av ruttens sträckor — vidgad med den största marginalen
  // och lite till — når in i markeras; en kandidat mäts mot linjen bara om dess egen ruta når in i en markerad ruta. Rektangeln runt
  // hela rutten (rutaKring) släppte igenom en stor del av landet för en diagonal rutt på 300 km. Utfallet är detsamma —
  // farorLangsRutten tar ändå bara det inom marginalen — men arbetet en bråkdel.
  const skar = rutnat(rutt, Math.max(...Object.values(marginal)) + 200);
  const rader: Rad[] = [];
  // Platsen längs rutten räknas som i farorLangsRutten (haversine per sträcka), så att biten plus avståndet fram till den ger samma tal.
  const kum = [0];
  for (let i = 1; i < rutt.length; i++) kum.push(kum[i - 1] + haversineM({ lon: rutt[i - 1][0], lat: rutt[i - 1][1] }, { lon: rutt[i][0], lat: rutt[i][1] }));
  for (const k of kand) {
    const nara = skar(k.geo); if (!nara) continue;
    const bit = rutt.slice(nara[0], nara[1] + 2), fore = kum[nara[0]];
    const traff = farorLangsRutten(k.geo, bit, marginal[k.slag]).sort((a, b) => a.avstandM - b.avstandM)[0];
    if (traff && k.geo[0].kind === "slippery_segment" && !langsVagen(k.geo, bit, marginal[k.slag])) continue;
    if (traff) rader.push({ id: k.id, slag: k.slag, rubrik: k.rubrik, text: k.post ? visning(k.post) : k.text, avstandM: Math.round(traff.avstandM), langsM: Math.round(fore + traff.langsM),
      vag: k.vag ?? null, start: k.start ?? null });
  }
  for (const w of live.smhi as any[]) if (polygonTraffar(w.geom, rutt)) rader.push({ id: `smhi:${w.id}:${w.event}`, slag: "smhi",
    rubrik: `SMHI: ${w.event ?? "varning"}`, text: smhiNiva(w.niva), avstandM: 0, langsM: 0, vag: null, start: null });
  return rader.sort((a, b) => ORDNING.indexOf(a.slag) - ORDNING.indexOf(b.slag) || a.langsM - b.langsM || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** SMHI:s nivåkod i klartext (DECISIONS #701): "nivå YELLOW" stod i rapporten 24/10. Okänd kod ⇒ bara "Varning". */
export function smhiNiva(kod: string | null | undefined): string {
  return kod === "YELLOW" ? "Gul varning" : kod === "ORANGE" ? "Orange varning" : kod === "RED" ? "Röd varning" : "Varning";
}

/** Det som är nytt sedan förra kollen: id som inte fanns då. Första kollen har inget nytt. */
export function nyttSedan(fore: Rad[] | null, nu: Rad[]): string[] {
  if (!fore) return [];
  const fanns = new Set(fore.map((r) => r.id));
  return nu.filter((r) => !fanns.has(r.id)).map((r) => r.id);
}

/** Det tomma på en rad (§3, punkt 4): slagen utan något, i viktordning. Köerna mäts bara där en restidssträcka går längs rutten. */
export function tomma(rader: Rad[]): { inget: Slag[]; koerMatsInte: boolean } {
  const finns = new Set(rader.map((r) => r.slag));
  return { inget: ORDNING.filter((s) => !finns.has(s) && s !== "restid"), koerMatsInte: !rader.some((r) => r.id.startsWith("tt:")) };
}

// ── Sammanslagningen och notisen (DECISIONS #530) ────────────────────────────────────────────────────────────────────────────
/** En rad på skärmen: en enskild sak, eller flera av samma slag på samma väg. `ids` är raderna den står för. */
export type Grupp = { id: string; slag: Slag; rubrik: string; text: string; antal: number; ids: string[]; langsM: number };

/** Det som alltid står för sig: det viktiga och det sällsynta. Resten slås samman per väg från GRUPP_FRAN av samma slag. */
const ENSKILD = new Set<Slag>(["halka", "frysrisk", "olycka", "hinder", "vilt", "ko", "farja", "smhi"]);
export const GRUPP_FRAN = 3;
const ORD: Partial<Record<Slag, [string, string]>> = { kamera: ["fartkamera", "fartkameror"], vagarbete: ["vägarbete", "vägarbeten"],
  hastighet: ["hastighetsbegränsning", "hastighetsbegränsningar"], omledning: ["omledning", "omledningar"], restid: ["restidssträcka", "restidssträckor"] };
const TAL = ["noll", "en", "två", "tre", "fyra", "fem", "sex", "sju", "åtta", "nio", "tio", "elva", "tolv"];
const kmText = (m: number) => `${(m / 1000).toLocaleString("sv-SE", { maximumFractionDigits: 0 })} km`;

/** Raderna sammanslagna för skärmen (favoritsidan §3: "Tre fartkameror"; en rapport som går att läsa på några sekunder). Kameror och
 *  restider i normal trafik slås alltid samman, vägarbeten, hastigheter och omledningar per väg från GRUPP_FRAN. Ordningen är rapportens. */
export function grupperade(rader: Rad[]): Grupp[] {
  const ut: Grupp[] = [], hinkar = new Map<string, Rad[]>();
  for (const r of rader) {
    if (ENSKILD.has(r.slag)) { ut.push({ id: r.id, slag: r.slag, rubrik: r.rubrik, text: r.text, antal: 1, ids: [r.id], langsM: r.langsM }); continue; }
    const nyckel = r.slag === "restid" ? "restid" : `${r.slag}|${r.vag ?? ""}`;
    const l = hinkar.get(nyckel) ?? []; l.push(r); hinkar.set(nyckel, l);
  }
  for (const [nyckel, l] of hinkar) {
    const slag = l[0].slag, vag = l[0].vag;
    const samman = slag === "kamera" || slag === "restid" || l.length >= GRUPP_FRAN;
    if (!samman) { for (const r of l) ut.push({ id: r.id, slag, rubrik: r.rubrik, text: r.text, antal: 1, ids: [r.id], langsM: r.langsM }); continue; }
    const [en, flera] = ORD[slag]!;
    const n = l.length, tal = n < TAL.length ? TAL[n] : String(n);
    const rubrik = `${tal[0].toUpperCase()}${tal.slice(1)} ${n === 1 ? en : flera}${slag !== "restid" && vag ? ` på ${vag}` : ""}`;
    const fran = Math.min(...l.map((r) => r.langsM)), till = Math.max(...l.map((r) => r.langsM));
    const text = slag === "kamera" ? "Rösten säger till före varje kamera."
      : slag === "restid" ? "Normal trafik på sträckorna längs rutten."
      : `${n === 1 ? "" : `Mellan ${kmText(fran)} och ${kmText(till)} in på rutten. `}Närmast: ${l.sort((a, b) => a.langsM - b.langsM)[0].text || l[0].rubrik}`;
    ut.push({ id: `grupp:${nyckel}`, slag, rubrik, text, antal: n, ids: l.map((r) => r.id), langsM: fran });
  }
  return ut.sort((a, b) => ORDNING.indexOf(a.slag) - ORDNING.indexOf(b.slag) || a.langsM - b.langsM || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Vad som ger en notis (favoritsidan §5): ny halka eller frysrisk, en olycka, ett hinder eller djur på vägen, och ett NYTT vägarbete
 *  — ett som började inom NYTT_VAGARBETE_H timmar. Aldrig: vägarbeten som pågått länge, det som stod i förra kollen, prognosen och
 *  SMHI:s varningar (T6). En inställd färja står också i §5, men Trafikverkets fält säger inte inställd (DeviationId bär ett värde på
 *  varje avgång, #528) — den regeln väntar. */
export const NYTT_VAGARBETE_H = 24;
const NOTIS = new Set<Slag>(["halka", "frysrisk", "olycka", "hinder", "vilt"]);
export function notis(rader: Rad[], nytt: string[], nu: number): { ja: boolean; ids: string[] } {
  const ny = new Set(nytt);
  const ids = rader.filter((r) => ny.has(r.id) && (NOTIS.has(r.slag) ||
    (r.slag === "vagarbete" && r.start != null && nu - Date.parse(r.start) <= NYTT_VAGARBETE_H * 3_600_000))).map((r) => r.id);
  return { ja: ids.length > 0, ids };
}


// ═══ supabase/functions/favoriter/main.ts ═══
// FAVORITER — appens rapportfil (favoriterna version 1, kort #357; DECISIONS #541, #616, #617). Bygger rapportfilen var tionde minut
// (:x6, sql/061) med samma frågor och samma kärna som favoritprovet (publish/rapport-core.ts: rapportFragor, kallaStationer,
// byggRapport) och skriver den till den publika hinken `favoriter` i Supabase Storage, där appen hämtar den (Bengts val a 17/10, #617):
// rapport-snabb.json, rapport-lang.json (bara när linjerna ändrats) och sist manifest.json med sha256 för båda, så att manifestet aldrig
// pekar på en fil som inte är skriven. Appen hämtar manifestet, och filerna bara när kontrollsumman ändrats; en fil vars sha256 inte
// stämmer förkastas och den förra behålls (CLAUDE.md). Filerna skrivs över, så ingen historik växer. Inga rutter och inga förare här:
// matchningen mot förarens rutt sker i telefonen. Favoritprovet (testmiljön, #529) står kvar och rörs inte av den här funktionen.
//
// index.ts är GENERERAD av scripts/bundle-favoriter.ts ur engine/src, publish/rapport-core.ts och den här filen — ändra aldrig i
// index.ts. Svaret bär tiden per steg, minnet och storlekarna, så att marginalen mot resursfelen (546, #344, #360) går att läsa ur
// net._http_response.
const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TRV = Deno.env.get("TRAFIKVERKET_API_KEY")!;
// Lägesfilen ur hinken som publicera skriver varannan minut, inte kartans tiominutersfil (DECISIONS #741, tillägget 30/10).
const LAGESFIL = `${SB}/storage/v1/object/app/v1/live.json`;
const HINK = "favoriter";
const HISTORIK = 144;   // ett dygn med sex körningar i timmen
const mb = (b: number) => Math.round(b / 1e5) / 10;
function minnesmatare() {
  let rss = 0, heap = 0, ok = false;
  const mat = () => { try { const m = Deno.memoryUsage(); rss = Math.max(rss, m.rss); heap = Math.max(heap, m.heapUsed); ok = true; } catch { /* API:t saknas */ } };
  return { mat, varde: () => (ok ? { heap: mb(heap), rss: mb(rss) } : null) };
}

async function trv({ objecttype: objekt, version, ns, filter, include }: Fraga, limit = 20000): Promise<{ rader: any[]; byte: number }> {
  const inc = include.map((f) => `<INCLUDE>${f}</INCLUDE>`).join("");
  const q = `<REQUEST><LOGIN authenticationkey="${TRV}"/><QUERY objecttype="${objekt}" schemaversion="${version}" namespace="${ns}" limit="${limit}">` +
    `${filter ? `<FILTER>${filter}</FILTER>` : ""}${inc}</QUERY></REQUEST>`;
  const r = await fetch("https://api.trafikinfo.trafikverket.se/v2/data.json", { method: "POST", headers: { "Content-Type": "text/xml" }, body: q });
  const text = await r.text();
  // Felet bär svarskroppen (CLAUDE.md: "TRV 400" utan kropp kostade ett diagnosvarv).
  if (!r.ok) throw new Error(`${objekt} ${r.status}: ${text.slice(0, 300)}`);
  const rader = JSON.parse(text)?.RESPONSE?.RESULT?.[0]?.[objekt] ?? [];
  if (rader.length >= limit) throw new Error(`${objekt}: taket ${limit} nått — svaret är ofullständigt`);
  return { rader, byte: text.length };
}

const hinkUrl = (namn: string) => `${SB}/storage/v1/object/${HINK}/${namn}`;
async function lasHink(namn: string): Promise<any | null> {
  const r = await fetch(hinkUrl(namn), { headers: { Authorization: `Bearer ${SRK}`, apikey: SRK } });
  return r.ok ? r.json() : null;
}
async function skrivHink(namn: string, json: string) {
  const r = await fetch(hinkUrl(namn), { method: "POST", body: json, headers: { Authorization: `Bearer ${SRK}`, apikey: SRK,
    "Content-Type": "application/json", "x-upsert": "true", "cache-control": "max-age=60" } });
  if (!r.ok) throw new Error(`hinken ${namn} ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
async function sha256(s: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Storleken i byte som filen ligger i hinken (UTF-8), inte i tecken: å, ä och ö är två byte (17/10: 386 171 byte mot 380 188 tecken).
const utf8Byte = (s: string) => new TextEncoder().encode(s).length;
async function gzBytes(s: string): Promise<number> {
  const cs = new CompressionStream("gzip"); const w = cs.writable.getWriter(); w.write(new TextEncoder().encode(s)); w.close();
  return (await new Response(cs.readable).arrayBuffer()).byteLength;
}

import { nyckelGiltig } from "../_shared/nyckel.ts";
Deno.serve(async (req) => {
  if (!(await nyckelGiltig(req))) return new Response("forbidden", { status: 403 });  // nyckeln i databasen, DECISIONS #571
  const minne = minnesmatare(); minne.mat();
  const t0 = performance.now(); const ms: Record<string, number> = {}; const steg = (n: string, t: number) => { ms[n] = Math.round(performance.now() - t); minne.mat(); };
  try {
    const nu = Date.now();
    let t = performance.now();
    const [qSit, qTt, qFa, qFr] = rapportFragor(nu);
    const [sit, tt, fa, fr, lv, wl] = await Promise.all([
      trv(qSit), restiderSakert(trv(qTt)), trv(qFa), trv(qFr),   // restiderna får falla utan rapporten (DECISIONS #1042)
      fetch(LAGESFIL, { headers: { Authorization: `Bearer ${SRK}`, apikey: SRK } }).then(async (r) => {
        if (!r.ok) throw new Error(`lägesfilen ${r.status}: ${(await r.text()).slice(0, 200)}`);
        return r.json();
      }),
      fetch(`${SB}/rest/v1/weather_latest?select=station_id,name,air_temp_c`, { headers: { Authorization: `Bearer ${SRK}`, apikey: SRK } }).then((r) => r.json()),
    ]);
    steg("hamtning", t);
    t = performance.now();
    const { snabb, lang } = byggRapport({ nu, situationer: sit.rader, restider: tt.rader, restidsfel: tt.fel, farjor: fa.rader, farjeleder: fr.rader,
      stationer: kallaStationer(lv, wl) });
    steg("rapport", t);
    t = performance.now();
    const sSnabb = JSON.stringify(snabb), sLang = JSON.stringify(lang);
    const fore = await lasHink("manifest.json");
    // Den långsamma delen skrivs bara när linjerna ändrats (docs/FAVORITER.html §7) — generated_at räknas inte.
    const innehall = await sha256(JSON.stringify(lang.linjer));
    const nyLang = !fore?.lang || fore.lang.innehall !== innehall;
    const manifest = { schema: 1, generated_at: snabb.generated_at, lagesfil: lv.generated_at,
      snabb: { fil: "rapport-snabb.json", sha256: await sha256(sSnabb), byte: utf8Byte(sSnabb), gz_byte: await gzBytes(sSnabb) },
      lang: nyLang ? { fil: "rapport-lang.json", sha256: await sha256(sLang), innehall, byte: utf8Byte(sLang), gz_byte: await gzBytes(sLang), skriven: snabb.generated_at }
        : fore.lang };
    await skrivHink("rapport-snabb.json", sSnabb);
    if (nyLang) await skrivHink("rapport-lang.json", sLang);
    await skrivHink("manifest.json", JSON.stringify(manifest));   // sist: manifestet pekar bara på skrivna filer
    steg("skrivning", t);
    const hist = (await lasHink("historik.json"))?.korningar ?? [];
    hist.push({ t: snabb.generated_at, ms: Math.round(performance.now() - t0), minne_mb: minne.varde(), poster: snabb.poster.length,
      snabb_gz: manifest.snabb.gz_byte, lang_gz: manifest.lang.gz_byte, ny_lang: nyLang });
    await skrivHink("historik.json", JSON.stringify({ schema: 1, korningar: hist.slice(-HISTORIK) }));
    return new Response(JSON.stringify({ ok: true, generated_at: snabb.generated_at, poster: snabb.poster.length, noter: snabb.noter,
      svar_byte: { situation: sit.byte, restider: tt.byte, farjor: fa.byte, farjeleder: fr.byte }, manifest, ny_lang: nyLang,
      ms: { ...ms, totalt: Math.round(performance.now() - t0) }, minne_mb: minne.varde() }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    minne.mat();
    return new Response(JSON.stringify({ ok: false, error: String(e), ms, minne_mb: minne.varde() }), { status: 500 });
  }
});
