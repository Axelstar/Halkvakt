// The wildlife stretch file → ViltstrackaHazard (docs/TROSKLAR-VILT.md, DECISIONS #1190). THE reference for the apps' readers
// (ViltstrackFil.kt and ViltstrackFil.swift); all three are held to engine/fixtures/viltstrackprov.json.
// The file is written by scripts/viltrosten-fil.ts from Trafikverket's wildlife accident map and changes only when the map does.
//
// Silence is a feature: an unknown schema, a name used twice, a road number the voice cannot say, or a line that is not whole
// numbers inside Sweden gives no stretches at all, never a guess.
import type { ViltstrackaHazard } from "./types.ts";
import { VAGNUMMER } from "./smavagfil.ts";

/** `linje` is [lon, lat] of the first point and then the step to each next one, in whole 1e-5 degrees (about a metre). */
export interface ViltstrackFil { schema: number; strackor: { id: string; vag: string; linje: number[] }[] }

/** The declared range of the coordinates, in 1e-5 degrees: Sweden with a margin. */
export const VILT_LON: readonly [number, number] = [1_000_000, 2_500_000];
export const VILT_LAT: readonly [number, number] = [5_500_000, 7_000_000];

export function viltstrackHazards(fil: ViltstrackFil | null | undefined): ViltstrackaHazard[] {
  if (!fil || fil.schema !== 1 || !Array.isArray(fil.strackor)) return [];
  const ut: ViltstrackaHazard[] = [], namn = new Set<string>();
  for (const s of fil.strackor) {
    if (!s || typeof s.id !== "string" || !s.id || namn.has(s.id) || typeof s.vag !== "string" || !VAGNUMMER.test(s.vag)) return [];
    if (!Array.isArray(s.linje) || s.linje.length < 4 || s.linje.length % 2 !== 0) return [];
    namn.add(s.id);
    const line: [number, number][] = [];
    let x = 0, y = 0;
    for (let i = 0; i < s.linje.length; i += 2) {
      if (!Number.isInteger(s.linje[i]) || !Number.isInteger(s.linje[i + 1])) return [];
      x += s.linje[i]; y += s.linje[i + 1];
      if (x < VILT_LON[0] || x > VILT_LON[1] || y < VILT_LAT[0] || y > VILT_LAT[1]) return [];
      line.push([x / 1e5, y / 1e5]);
    }
    ut.push({ id: `vst:${s.id}`, kind: "viltstracka", road: s.vag, line });
  }
  return ut;
}
