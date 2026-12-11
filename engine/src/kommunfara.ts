// Which municipalities have a hazard the voice warns about, without the distance (Axel 6/12, DECISIONS #1066): the automatic
// municipality notice goes out on the same rule as the voice, so it never promises what the app itself would not say.
// Pure: no clock, no network. The server function kommunvarning reads live.json through snapshotToHazards (snapshot.ts, the
// same mapping as the apps) and asks this file which municipalities have halka or frysrisk.
//   - halka: a slippery_segment that speaks — the class Besvärligt or worse, or a halkord in ConditionInfo (evaluateSegment in
//     engine.ts, the same SLIPPERY_INFO and SLIPPERY_STAM).
//   - frysrisk: an icing_point that meets the voice's rule (the icing_point branch in engine.ts; frysriskGaller in Engine.swift
//     and Types.kt, DECISIONS #922).
// A stretch counts in every municipality one of its points lies in, sampled every kilometre so that a long straight line
// between two vertices is not missed. The municipality lookup mirrors Kommunkarta (Kommunkarta.swift, Kommunkarta.kt):
// even-odd over all rings, and the nearest centre within 15 km when a point falls in a sliver outside every area.
import type { EngineConfig, Hazard, PointHazard, SegmentHazard } from "./types.ts";
import { DEFAULT_CONFIG } from "./types.ts";
import { SLIPPERY_INFO, SLIPPERY_STAM } from "./engine.ts";
import { samplePolyline } from "./geo.ts";

export type KommunYta = { k: string; n: string; c: number[]; p: number[][][] };
export type KommunFara = { halka: boolean; frys: boolean };

export const KOMMUN_RESERV_M = 15_000;
export const KOMMUN_STEG_M = 1_000;

export function segmentTalar(meta: SegmentHazard["meta"]): boolean {
  const m = meta ?? {};
  return (m.code != null && m.code >= 2) || (m.info ?? []).some((i) => SLIPPERY_INFO.test(i) || SLIPPERY_STAM.test(i));
}

export function frysriskGaller(meta: PointHazard["meta"], cfg: EngineConfig = DEFAULT_CONFIG): boolean {
  // Broarna, den nya regeln (DECISIONS #1101): publiceringen har redan avgjort att bron talar.
  if (meta?.bridge && meta.station != null) return true;
  const t = meta?.surfaceTempC;
  if (t == null) return false;
  if (t <= (meta?.bridge ? 3 : 1) && meta?.moisture === true) return true;
  const rainH = meta?.rainH, fall30 = meta?.fall30C;
  return !meta?.bridge && rainH != null && fall30 != null &&
    t >= cfg.efterhalkaYtaMinC && t <= cfg.efterhalkaYtaMaxC && fall30 >= cfg.efterhalkaFall30C && rainH <= cfg.efterhalkaRegnH;
}

export function innanfor(ringar: number[][][], x: number, y: number): boolean {
  let inne = false;
  for (const ring of ringar) {
    if (ring.length < 3) continue;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inne = !inne;
    }
  }
  return inne;
}

function avstandM(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const kx = Math.cos((lat1 + lat2) / 2 * Math.PI / 180) * 111_320;
  const dx = (lon2 - lon1) * kx, dy = (lat2 - lat1) * 110_540;
  return Math.sqrt(dx * dx + dy * dy);
}

// The bounding box of each municipality, computed once per list. The ring test runs only where the point lies inside the box:
// the morning of 11/12 the server function ran out of CPU time testing every sampled point against all 290 areas.
const RUTOR = new WeakMap<KommunYta[], number[][]>();
function rutor(kommuner: KommunYta[]): number[][] {
  let r = RUTOR.get(kommuner);
  if (!r) {
    r = kommuner.map((k) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const ring of k.p) for (const [x, y] of ring) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      return [x0, y0, x1, y1];
    });
    RUTOR.set(kommuner, r);
  }
  return r;
}

export function kommunFor(kommuner: KommunYta[], lon: number, lat: number): KommunYta | null {
  const r = rutor(kommuner);
  const inne = kommuner.find((k, i) =>
    lon >= r[i][0] && lon <= r[i][2] && lat >= r[i][1] && lat <= r[i][3] && innanfor(k.p, lon, lat));
  if (inne) return inne;
  let narmast: KommunYta | null = null, kortast = KOMMUN_RESERV_M;
  for (const k of kommuner) {
    if (k.c.length !== 2) continue;
    const d = avstandM(lon, lat, k.c[0], k.c[1]);
    if (d <= kortast) { kortast = d; narmast = k; }
  }
  return narmast;
}

export function kommunerMedFara(hazards: Hazard[], kommuner: KommunYta[], cfg: EngineConfig = DEFAULT_CONFIG): Map<string, KommunFara> {
  const ut = new Map<string, KommunFara>();
  const satt = (k: KommunYta | null, slag: keyof KommunFara) => {
    if (!k) return;
    const f = ut.get(k.k) ?? { halka: false, frys: false };
    f[slag] = true;
    ut.set(k.k, f);
  };
  for (const h of hazards) {
    if (h.kind === "slippery_segment") {
      if (!segmentTalar(h.meta)) continue;
      const sedda = new Set<string>();
      for (const p of samplePolyline(h.line, KOMMUN_STEG_M)) {
        const k = kommunFor(kommuner, p.lon, p.lat);
        if (k && !sedda.has(k.k)) { sedda.add(k.k); satt(k, "halka"); }
      }
    } else if (h.kind === "icing_point") {
      if (frysriskGaller(h.meta, cfg)) satt(kommunFor(kommuner, h.lon, h.lat), "frys");
    }
  }
  return ut;
}
