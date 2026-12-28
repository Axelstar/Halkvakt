// The wildlife voice's stretches (kort #689; docs/TROSKLAR-VILT.md §2, DECISIONS #1190): the hotspots of Trafikverket's wildlife
// accident map, the ones the website shows (#1094), joined along their roads into the stretches the voice speaks about. Pure: no
// files, no clock, no network. scripts/viltrosten-fil.ts reads the links and hotspots that scripts/vilt-strackfil.ts wrote.
//
// The rule (TROSKLAR-VILT §2):
//   · a road link belongs to a hotspot when at least three of five points along it lie within NARA_HOTSPOT_M of one;
//   · links on the same road with at most MELLANRUM_M between them along the road are one stretch, and the gap is part of it. Links
//     without a road number may be gap (the map leaves the number out here and there, E22 at Kalmar), another road may not;
//   · a stretch is the way along the road between its two ends farthest apart; one shorter than MIN_STRACKA_M is left out;
//   · a road without a number has no stretch, since the voice says the number. Numbers from 500 up are unique only within a county.
//   · the other state roads within NARA_TYST_M of a stretch are in the file too, as lines without a number (DECISIONS #1197). The voice
//     never speaks about them; they are there so that the road nearest the car wins, also when it is not marked.
import { langd as linjeLangd, tillSweref, tillWgs, type Hotspot, type Lank, type P } from "./vilt-strackor.ts";

/** TROSKLAR-VILT §2.3 and §2.4. The engine needs 500 m followed and 1 500 m left (viltFoljtM, viltMinKvarM), so the shortest stretch in
 *  the file can still be heard by the one who drives all of it. */
export const MELLANRUM_M = 5_000;
export const MIN_STRACKA_M = 2000;
/** A link's points within this of a hotspot's line are on it: the two layers of the map share their geometry. */
export const NARA_HOTSPOT_M = 15;
/** Link ends this close are one junction. */
const KORSNING_M = 25;
/** A road this close to a stretch is beside it: twice the voice's 80 m (viltPaM). Roads are cut into pieces of at most BIT_M first. */
const NARA_TYST_M = 160, BIT_M = 50;
/** The map has no slip roads: the end of a motorway or a 2+1 road joins the three nearest junctions within AVFART_M, and parts of the
 *  network that do not touch join within SKARV_M. Such a joint is only ever a gap, and is OMVAG times its straight length. */
const AVFART_M = 1_500, SKARV_M = 300, OMVAG = 1.3;
const STORA = new Set(["Motorväg", "Motortrafikled", "Mötesfri väg"]);
/** How far the published line may lie from the road's own: an eighth of the voice's 80 m (viltPaM). */
const FORENKLA_M = 10;

/** One stretch as the phone gets it: the road's number, and its line from one end to the other as whole numbers in 1e-5 degrees,
 *  [lon, lat] for the first point and then the step to each next point (engine/src/viltstrackfil.ts reads it). */
export interface Roststracka { id: string; vag: string; linje: number[] }
export interface Rostfil { schema: 1; kalla: string; licens: string; period: [number, number]; strackor: Roststracka[]; tysta: number[][] }
/** langder: each stretch's length along the road in metres, in the file's order. storstaFelM: the largest difference between that
 *  and the length of the line in the file, which is what the phone counts the kilometres on. */
export interface Utfall { lankar: number; hopslagna: number; korta: number; strackor: number; km: number; vagar: number; langder: number[]; storstaFelM: number; tystaKm: number }

/** Points in squares of `ruta` metres, for the nearest-neighbour questions below. */
class Rutnat {
  private readonly rutor = new Map<number, number[]>();
  private readonly pts: P[];
  private readonly ruta: number;
  constructor(pts: P[], ruta: number, vilka?: Iterable<number>) {
    this.pts = pts;
    this.ruta = ruta;
    for (const i of vilka ?? pts.keys()) {
      const k = this.nyckel(Math.floor(pts[i][0] / ruta), Math.floor(pts[i][1] / ruta));
      const l = this.rutor.get(k);
      if (l) l.push(i); else this.rutor.set(k, [i]);
    }
  }
  private nyckel(x: number, y: number) { return x * 1_000_000 + y; }
  /** Every point within r (at most `ruta`) of p, nearest first. */
  inom(p: P, r: number): { i: number; d: number }[] {
    const x = Math.floor(p[0] / this.ruta), y = Math.floor(p[1] / this.ruta), ut: { i: number; d: number }[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const i of this.rutor.get(this.nyckel(x + dx, y + dy)) ?? []) {
        const d = Math.hypot(this.pts[i][0] - p[0], this.pts[i][1] - p[1]);
        if (d <= r) ut.push({ i, d });
      }
    }
    return ut.sort((a, b) => a.d - b.d || a.i - b.i);
  }
}

/** Which of n things belong together. */
class Grupper {
  private readonly far: number[];
  constructor(n: number) { this.far = Array.from({ length: n }, (_, i) => i); }
  rot(i: number): number {
    while (this.far[i] !== i) { this.far[i] = this.far[this.far[i]]; i = this.far[i]; }
    return i;
  }
  slaIhop(a: number, b: number) { const x = this.rot(a), y = this.rot(b); if (x !== y) this.far[Math.max(x, y)] = Math.min(x, y); }
}

/** A queue that gives the smallest first; equal lengths come in junction order, so the file is the same every time. */
class Ko {
  private readonly h: [number, number][] = [];
  get tom() { return this.h.length === 0; }
  private fore(a: number, b: number) { return this.h[a][0] - this.h[b][0] || this.h[a][1] - this.h[b][1]; }
  private byt(a: number, b: number) { [this.h[a], this.h[b]] = [this.h[b], this.h[a]]; }
  in(d: number, z: number) {
    let i = this.h.push([d, z]) - 1;
    while (i > 0 && this.fore(i, (i - 1) >> 1) < 0) { this.byt(i, (i - 1) >> 1); i = (i - 1) >> 1; }
  }
  ut(): [number, number] {
    const forst = this.h[0], sist = this.h.pop()!;
    if (this.h.length) {
      this.h[0] = sist;
      for (let i = 0; ;) {
        let m = i;
        for (const b of [2 * i + 1, 2 * i + 2]) if (b < this.h.length && this.fore(b, m) < 0) m = b;
        if (m === i) break;
        this.byt(i, m); i = m;
      }
    }
    return forst;
  }
}

const avstand = (p: P, a: P, b: P) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

/** Douglas–Peucker: the fewest of the points that keep the line within tol of all of them. */
export function forenkla(l: P[], tol: number): P[] {
  const kvar = new Uint8Array(l.length), delar: [number, number][] = [[0, l.length - 1]];
  kvar[0] = kvar[l.length - 1] = 1;
  while (delar.length) {
    const [a, b] = delar.pop()!;
    let max = tol, m = -1;
    for (let i = a + 1; i < b; i++) { const d = avstand(l[i], l[a], l[b]); if (d > max) { max = d; m = i; } }
    if (m > 0) { kvar[m] = 1; delar.push([a, m], [m, b]); }
  }
  return l.filter((_, i) => kvar[i]);
}

/** The point the share q of the way along the line. */
function punktVid(l: P[], q: number): P {
  let s = 0;
  for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
  let kvar = q * s;
  for (let i = 1; i < l.length; i++) {
    const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
    if (d > 0 && d >= kvar) return [l[i - 1][0] + (kvar / d) * (l[i][0] - l[i - 1][0]), l[i - 1][1] + (kvar / d) * (l[i][1] - l[i - 1][1])];
    kvar -= d;
  }
  return l[l.length - 1];
}

/** The question "which of the lines lie within `inom` metres of this point", as their places in the list. */
function linjerInom(linjer: P[][], inom: number): (p: P) => number[] {
  const RUTA = 200, rutor = new Map<number, [P, P, number][]>(), nyckel = (x: number, y: number) => x * 1_000_000 + y;
  for (const [nr, l] of linjer.entries()) for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]], r = (v: number) => Math.floor(v / RUTA);
    for (let x = r(Math.min(a[0], b[0]) - inom); x <= r(Math.max(a[0], b[0]) + inom); x++)
      for (let y = r(Math.min(a[1], b[1]) - inom); y <= r(Math.max(a[1], b[1]) + inom); y++) {
        const k = nyckel(x, y), lista = rutor.get(k);
        if (lista) lista.push([a, b, nr]); else rutor.set(k, [[a, b, nr]]);
      }
  }
  return (p) => (rutor.get(nyckel(Math.floor(p[0] / RUTA), Math.floor(p[1] / RUTA))) ?? []).filter(([a, b]) => avstand(p, a, b) <= inom).map(([, , nr]) => nr);
}

/** Which links belong to a hotspot. */
function paHotspot(linjer: P[][], hotspots: P[][]): boolean[] {
  const vid = linjerInom(hotspots, NARA_HOTSPOT_M);
  return linjer.map((l) => [0.1, 0.3, 0.5, 0.7, 0.9].filter((q) => vid(punktVid(l, q)).length > 0).length >= 3);
}

/** A line as whole numbers in 1e-5 degrees, [lon, lat] of the first point and then the step to each next one. */
function heltal(l: P[]): number[] {
  const alla = l.map(([e, nn]) => tillWgs(e, nn).map((v) => Math.round(v * 1e5)) as P);
  const punkter = alla.filter((p, i) => !i || p[0] !== alla[i - 1][0] || p[1] !== alla[i - 1][1]);
  return punkter.flatMap((p, i) => (i ? [p[0] - punkter[i - 1][0], p[1] - punkter[i - 1][1]] : p));
}

/** The parts of the road that are beside a stretch of another road and not beside one of its own. */
function bredvid(l: P[], vag: string, strackor: { vag: string }[], vid: (p: P) => number[]): P[][] {
  const ut: P[][] = [];
  let del: P[] = [];
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / BIT_M));
    const pa = (q: number): P => [a[0] + (q / n) * (b[0] - a[0]), a[1] + (q / n) * (b[1] - a[1])];
    for (let k = 0; k < n; k++) {
      const s = vid(pa(k + 0.5));
      if (s.length && !s.some((x) => strackor[x].vag === vag)) del.push(...(del.length ? [] : [pa(k)]), pa(k + 1));
      else if (del.length) { ut.push(del); del = []; }
    }
  }
  if (del.length) ut.push(del);
  return ut;
}

/** The way back from the end of a sweep, as link numbers from the start. */
interface Svep { d: Map<number, number>; fran: Map<number, { nod: number; lank: number }> }

export function byggRost(lankar: Lank[], hotspots: Hotspot[], period: [number, number]): { fil: Rostfil; utfall: Utfall } {
  const alla = lankar.map((l) => ({ ...l, linje: (l.g[0] ?? []).map(([lon, lat]) => tillSweref(lon, lat)) })).filter((l) => l.linje.length > 1);
  const n = alla.length;
  const het = paHotspot(alla.map((l) => l.linje), hotspots.flatMap((h) => h.g.map((d) => d.map(([lon, lat]) => tillSweref(lon, lat)))));

  // The junctions: link ends within KORSNING_M of each other are one, in the middle of them.
  const andar = [...alla.map((l) => l.linje[0]), ...alla.map((l) => l.linje[l.linje.length - 1])];
  const g = new Grupper(andar.length), nat = new Rutnat(andar, KORSNING_M);
  andar.forEach((p, i) => { for (const m of nat.inom(p, KORSNING_M)) if (m.i > i) g.slaIhop(i, m.i); });
  const nummer = new Map<number, number>(), summa: [number, number, number][] = [];
  const nod = andar.map((p, i) => {
    const r = g.rot(i);
    if (!nummer.has(r)) { nummer.set(r, summa.length); summa.push([0, 0, 0]); }
    const k = nummer.get(r)!;
    summa[k][0] += p[0]; summa[k][1] += p[1]; summa[k][2]++;
    return k;
  });
  const xy: P[] = summa.map(([x, y, k]) => [x / k, y / k]);
  const a = nod.slice(0, n), b = nod.slice(n), m = alla.map((l) => l.langd);

  // The joints: slip roads and breaks in the map.
  const hopa = (x: number, y: number, d: number) => { a.push(x); b.push(y); m.push(d * OMVAG); };
  const stora = new Set<number>(), andra = new Set<number>(), hel = new Grupper(xy.length);
  for (let i = 0; i < n; i++) { const s = STORA.has(alla[i].typ) ? stora : andra; s.add(a[i]).add(b[i]); hel.slaIhop(a[i], b[i]); }
  const natAndra = new Rutnat(xy, AVFART_M, [...andra].sort((x, y) => x - y)), natAlla = new Rutnat(xy, SKARV_M);
  for (const s of [...stora].sort((x, y) => x - y)) for (const v of natAndra.inom(xy[s], AVFART_M).slice(0, 3)) if (v.i !== s) hopa(s, v.i, v.d);
  xy.forEach((p, i) => { const v = natAlla.inom(p, SKARV_M).slice(0, 8).find((x) => hel.rot(x.i) !== hel.rot(i)); if (v) hopa(i, v.i, v.d); });

  const vagen = alla.map((l) => l.vag.replace(/\.\d+$/, "")), stor = (v: string) => v.startsWith("E") || Number(v) < 500;
  const perVag = new Map<string, number[]>(), mellan = new Map<number, number[]>();
  const mellanrum = (i: number) => { for (const z of [a[i], b[i]]) { const l = mellan.get(z); if (l) l.push(i); else mellan.set(z, [i]); } };
  for (let i = 0; i < a.length; i++) {
    if (i >= n || (!vagen[i] && !het[i])) { mellanrum(i); continue; }
    if (!vagen[i]) continue;
    const k = `${vagen[i]}|${stor(vagen[i]) ? "" : alla[i].k.slice(0, 2)}`, l = perVag.get(k);
    if (l) l.push(i); else perVag.set(k, [i]);
  }
  const andraAnden = (i: number, z: number) => (a[i] === z ? b[i] : a[i]);
  const laggTill = (k: Map<number, number[]>, i: number) => { for (const z of new Set([a[i], b[i]])) { const l = k.get(z); if (l) l.push(i); else k.set(z, [i]); } };

  const utfall: Utfall = { lankar: het.filter((h, i) => h && vagen[i]).length, hopslagna: 0, korta: 0, strackor: 0, km: 0, vagar: 0, langder: [], storstaFelM: 0, tystaKm: 0 };
  const strackor: (Roststracka & { langd: number; lan: string; enkel: P[] })[] = [], iStracka = new Set<number>();
  for (const [nyckel, ix] of perVag) {
    const heta = ix.filter((i) => het[i]);
    if (!heta.length) continue;
    const egna = new Map<number, number[]>();
    for (const i of ix) if (!het[i]) laggTill(egna, i);
    // From every end of a hotspot link at once, outwards along the road's other links and the gaps: two hotspots whose waves meet
    // within MELLANRUM_M are one stretch.
    const ihop = new Map<number, number>(), agare = new Map<number, number>(), d = new Map<number, number>(), ko = new Ko(), lankarna = new Set<number>();
    const rot = (i: number): number => { while (ihop.get(i) !== i) i = ihop.get(i)!; return i; };
    const slaIhop = (x: number, y: number) => { const p = rot(x), q = rot(y); if (p !== q) ihop.set(Math.max(p, q), Math.min(p, q)); };
    for (const i of heta) ihop.set(i, i);
    for (const i of heta) for (const z of [a[i], b[i]]) {
      if (agare.has(z)) slaIhop(i, agare.get(z)!); else { agare.set(z, i); d.set(z, 0); ko.in(0, z); }
    }
    while (!ko.tom) {
      const [s, z] = ko.ut();
      if (s > d.get(z)!) continue;
      for (const i of [...(egna.get(z) ?? []), ...(mellan.get(z) ?? [])]) {
        const w = andraAnden(i, z), t = s + m[i];
        if (t > MELLANRUM_M) continue;
        lankarna.add(i);
        if (t < (d.get(w) ?? Infinity)) { d.set(w, t); agare.set(w, agare.get(z)!); ko.in(t, w); }
      }
    }
    for (const i of lankarna) {
      const x = d.get(a[i]), y = d.get(b[i]);
      if (x !== undefined && y !== undefined && x + y + m[i] <= MELLANRUM_M) slaIhop(agare.get(a[i])!, agare.get(b[i])!);
    }
    const vid = new Map<number, number[]>();
    for (const i of [...heta, ...lankarna]) laggTill(vid, i);
    const svep = (s: number): Svep => {
      const dd = new Map([[s, 0]]), fran: Svep["fran"] = new Map(), k = new Ko();
      k.in(0, s);
      while (!k.tom) {
        const [t, z] = k.ut();
        if (t > dd.get(z)!) continue;
        for (const i of vid.get(z) ?? []) {
          const w = andraAnden(i, z);
          if (t + m[i] < (dd.get(w) ?? Infinity)) { dd.set(w, t + m[i]); fran.set(w, { nod: z, lank: i }); k.in(t + m[i], w); }
        }
      }
      return { d: dd, fran };
    };
    const delar = new Map<number, number[]>();
    for (const i of heta) { const r = rot(i), l = delar.get(r); if (l) l.push(i); else delar.set(r, [i]); }
    for (const del of delar.values()) {
      utfall.hopslagna++;
      // The two ends farthest apart along the road, found by a sweep from every junction of the hotspot links.
      let start = -1, slut = -1, langd = -1, sv: Svep | null = null;
      for (const z of [...new Set(del.flatMap((i) => [a[i], b[i]]))].sort((x, y) => x - y)) {
        const s = svep(z);
        for (const i of del) for (const w of [a[i], b[i]]) if ((s.d.get(w) ?? -1) > langd) { langd = s.d.get(w)!; start = z; slut = w; sv = s; }
      }
      if (langd < MIN_STRACKA_M) { utfall.korta++; continue; }
      const vag: { nod: number; lank: number }[] = [];
      for (let z = slut; z !== start; z = sv!.fran.get(z)!.nod) vag.push(sv!.fran.get(z)!);
      const linje: P[] = [];
      for (const { nod: z, lank: i } of vag.reverse()) {
        iStracka.add(i);
        const l = i >= n ? [xy[a[i]], xy[b[i]]] : alla[i].linje;
        linje.push(...(a[i] === z ? l : [...l].reverse()));
      }
      const km = new Map<string, number>();
      for (const i of del) km.set(alla[i].k.slice(0, 2), (km.get(alla[i].k.slice(0, 2)) ?? 0) + m[i]);
      const lan = [...km].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0][0];
      const enkel = forenkla(linje, FORENKLA_M);
      utfall.storstaFelM = Math.max(utfall.storstaFelM, Math.abs(linjeLangd([enkel]) - langd));
      strackor.push({ id: "", vag: nyckel.split("|")[0], langd: Math.round(langd), lan, enkel, linje: heltal(enkel) });
    }
  }
  // Names that say which stretch it is, in an order that does not depend on the order of the rows: road, county, north to south.
  strackor.sort((x, y) => x.vag.localeCompare(y.vag, "sv", { numeric: true }) || (x.lan < y.lan ? -1 : x.lan > y.lan ? 1 : 0) || y.linje[1] - x.linje[1] || x.linje[0] - y.linje[0]);
  const antal = new Map<string, number>();
  for (const s of strackor) { const k = `${s.vag}-${s.lan}`, i = (antal.get(k) ?? 0) + 1; antal.set(k, i); s.id = `${k}-${i}`; }
  // The roads beside the stretches, each as a line that is never spoken.
  const vid = linjerInom(strackor.map((s) => s.enkel), NARA_TYST_M), tysta: number[][] = [];
  for (let i = 0; i < n; i++) if (!iStracka.has(i)) for (const del of bredvid(alla[i].linje, vagen[i], strackor, vid)) {
    const linje = heltal(forenkla(del, FORENKLA_M));
    if (linje.length > 2) { tysta.push(linje); utfall.tystaKm += linjeLangd([del]) / 1000; }
  }
  tysta.sort((x, y) => y[1] - x[1] || x[0] - y[0] || x.length - y.length || x[3] - y[3] || x[2] - y[2]);
  utfall.strackor = strackor.length;
  utfall.langder = strackor.map((s) => s.langd);
  utfall.km = utfall.langder.reduce((s, x) => s + x, 0) / 1000;
  utfall.vagar = new Set(strackor.map((s) => (stor(s.vag) ? s.vag : `${s.vag}-${s.lan}`))).size;
  return {
    fil: { schema: 1, kalla: "Trafikverket, viltolyckskartor (klövvilt)", licens: "CC0", period, strackor: strackor.map(({ id, vag, linje }) => ({ id, vag, linje })), tysta },
    utfall,
  };
}
