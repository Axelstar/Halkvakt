// The height of the sun, for the wildlife stretches (docs/TROSKLAR-VILT.md §3.1, DECISIONS #1190): they speak while the sun is
// down where the car is. Pure arithmetic, so it works without a network. The same steps in Engine.kt and Engine.swift.

const D2R = Math.PI / 180;

/** Degrees above the horizon of the sun's centre at the Unix time utcS, seen from (lon, lat): the Astronomical Almanac's
 *  low-precision formulas, good to about 0.01° until 2050. Sunrise and sunset are at −0.833°: half the sun's disc and the light's
 *  bending in the air. */
export function solhojdDeg(utcS: number, lon: number, lat: number): number {
  const n = utcS / 86_400 - 10_957.5;   // days since 1 January 2000, 12 UTC
  const g = (357.528 + 0.9856003 * n) * D2R;
  const l = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R;
  const e = (23.439 - 0.0000004 * n) * D2R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const dec = Math.asin(Math.sin(e) * Math.sin(l));
  const h = (280.46061837 + 360.98564736629 * n + lon) * D2R - ra;
  return Math.asin(Math.sin(lat * D2R) * Math.sin(dec) + Math.cos(lat * D2R) * Math.cos(dec) * Math.cos(h)) / D2R;
}
