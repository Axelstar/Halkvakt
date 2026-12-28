// The wildlife stretch file → ViltstrackaHazard (docs/TROSKLAR-VILT.md, DECISIONS #1190). THE reference for the apps' readers
// (ViltstrackFil.kt and ViltstrackFil.swift); all three are held to engine/fixtures/viltstrackprov.json.
// The file is written by scripts/viltrosten-fil.ts from Trafikverket's wildlife accident map and changes only when the map does.
//
// Silence is a feature: an unknown schema, a name used twice, a road number the voice cannot say, or a line that is not whole
// numbers inside Sweden gives no stretches at all, never a guess. The same goes for a file without `tysta`, the roads beside the
// stretches: without them the voice can name a road the car is not on (DECISIONS #1197).
import type { ViltstrackaHazard } from "./types.ts";
import { VAGNUMMER } from "./smavagfil.ts";

/** `linje`, and each line in `tysta`, is [lon, lat] of the first point and then the step to each next one, in whole 1e-5 degrees
 *  (about a metre). A line in `tysta` becomes a stretch without a road number, which the engine never speaks about. */
export interface ViltstrackFil { schema: number; strackor: { id: string; vag: string; linje: number[] }[]; tysta: number[][] }

/** The declared range of the coordinates, in 1e-5 degrees: Sweden with a margin. */
export const VILT_LON: readonly [number, number] = [1_000_000, 2_500_000];
export const VILT_LAT: readonly [number, number] = [5_500_000, 7_000_000];

/** The points of one line, or null when it is not whole numbers inside Sweden. */
function punkter(linje: unknown): [number, number][] | null {
  if (!Array.isArray(linje) || linje.length < 4 || linje.length % 2 !== 0) return null;
  const line: [number, number][] = [];
  let x = 0, y = 0;
  for (let i = 0; i < linje.length; i += 2) {
    if (!Number.isInteger(linje[i]) || !Number.isInteger(linje[i + 1])) return null;
    x += linje[i]; y += linje[i + 1];
    if (x < VILT_LON[0] || x > VILT_LON[1] || y < VILT_LAT[0] || y > VILT_LAT[1]) return null;
    line.push([x / 1e5, y / 1e5]);
  }
  return line;
}

export function viltstrackHazards(fil: ViltstrackFil | null | undefined): ViltstrackaHazard[] {
  if (!fil || fil.schema !== 1 || !Array.isArray(fil.strackor) || !Array.isArray(fil.tysta)) return [];
  const ut: ViltstrackaHazard[] = [], namn = new Set<string>();
  for (const s of fil.strackor) {
    if (!s || typeof s.id !== "string" || !s.id || namn.has(s.id) || typeof s.vag !== "string" || !VAGNUMMER.test(s.vag)) return [];
    const line = punkter(s.linje);
    if (!line) return [];
    namn.add(s.id);
    ut.push({ id: `vst:${s.id}`, kind: "viltstracka", road: s.vag, line });
  }
  for (const [i, l] of fil.tysta.entries()) {
    const line = punkter(l);
    if (!line) return [];
    ut.push({ id: `tyst:${i}`, kind: "viltstracka", road: "", line });
  }
  return ut;
}
