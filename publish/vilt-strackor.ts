// Wildlife accidents per road link and hotspot (kort #687; DECISIONS #1093, #1094): Trafikverket's wildlife accident maps
// (viltolyckskartor, Lastkajen, CC0) as the second part of the data layer behind the wildlife pages. Pure: no files, no clock,
// no network. scripts/vilt-strackfil.ts reads the GeoPackage and hands the rows here.
//
// The file carries two of Trafikverket's own layers as they are: the road links, with accidents per km and year, and the
// hotspots, one row per road in a hotspot. Which of them the site and the app call a stretch is not decided here
// (utredningens avsnitt 19.3.2): nothing below is named a stretch.
//
// The municipality is the one the middle of the line lies in, by the same rule as the accident counts (vilt-aggregat.ts), but
// only among the municipalities of the county Trafikverket gives for the row. The municipality borders are simplified, and
// without the county a road near a county border lands in the neighbour county's municipality.
import { kommunkarta, type Kommun } from "./vilt-aggregat.ts";
import { LAN } from "./lanssidor.ts";

/** A point: [E, N] in SWEREF 99 TM when read, [lon, lat] in WGS84 when written. */
export type P = [number, number];

/** Declared ranges (the VÄRDEVAKT's rule for a new field): a row with a value outside is not used, and is counted.
 *  Measured in the file for 2020–2024 on 10/12 2026: links 50.5 m–110 km, hotspots 30.7 m–47 km, at most 26.2 accidents per km
 *  and year, at most 1 525 accidents in a hotspot. */
export const SPANN = {
  E: [250_000, 950_000], N: [6_100_000, 7_700_000],
  langd: [1, 150_000], frek: [0, 50], n: [0, 5_000],
} as const;

/** The steps of the maps, in accidents per km and year: Trafikverket's own, and the ones the measurements count by. */
export const TRAPPA = [0.5, 1, 2, 3];

/** A hotspot's road is that of the nearest link, when one lies this close to the middle of the hotspot. */
export const NARA_M = 1_000;

// ── SWEREF 99 TM and WGS84: Krüger's series on GRS 80, as Lantmäteriet gives them ──────────────────────────────────────────
const A = 6378137, F = 1 / 298.257222101, K0 = 0.9996, LON0 = 15, FE = 500_000;
const E2 = F * (2 - F), NN = F / (2 - F), AH = (A / (1 + NN)) * (1 + NN ** 2 / 4 + NN ** 4 / 64);
const BETA = [NN / 2 - (2 * NN ** 2) / 3 + (5 * NN ** 3) / 16 + (41 * NN ** 4) / 180,
  (13 * NN ** 2) / 48 - (3 * NN ** 3) / 5 + (557 * NN ** 4) / 1440, (61 * NN ** 3) / 240 - (103 * NN ** 4) / 140, (49561 * NN ** 4) / 161280];
const DELTA = [NN / 2 - (2 * NN ** 2) / 3 + (37 * NN ** 3) / 96 - NN ** 4 / 360,
  NN ** 2 / 48 + NN ** 3 / 15 - (437 * NN ** 4) / 1440, (17 * NN ** 3) / 480 - (37 * NN ** 4) / 840, (4397 * NN ** 4) / 161280];
const RAD = Math.PI / 180;

export function tillSweref(lon: number, lat: number): P {
  const fi = lat * RAD, dl = (lon - LON0) * RAD, s = Math.sin(fi);
  const fs = fi - s * Math.cos(fi) * (E2 + ((5 * E2 ** 2 - E2 ** 3) / 6) * s ** 2 + ((104 * E2 ** 3 - 45 * E2 ** 4) / 120) * s ** 4 + ((1237 * E2 ** 4) / 1260) * s ** 6);
  const xi = Math.atan(Math.tan(fs) / Math.cos(dl)), eta = Math.atanh(Math.cos(fs) * Math.sin(dl));
  let n = xi, e = eta;
  BETA.forEach((b, i) => { n += b * Math.sin(2 * (i + 1) * xi) * Math.cosh(2 * (i + 1) * eta); e += b * Math.cos(2 * (i + 1) * xi) * Math.sinh(2 * (i + 1) * eta); });
  return [K0 * AH * e + FE, K0 * AH * n];
}

export function tillWgs(E: number, N: number): P {
  const xi = N / (K0 * AH), eta = (E - FE) / (K0 * AH);
  let x = xi, e = eta;
  DELTA.forEach((d, i) => { x -= d * Math.sin(2 * (i + 1) * xi) * Math.cosh(2 * (i + 1) * eta); e -= d * Math.cos(2 * (i + 1) * xi) * Math.sinh(2 * (i + 1) * eta); });
  const fs = Math.asin(Math.sin(x) / Math.cosh(e)), s = Math.sin(fs);
  const fi = fs + s * Math.cos(fs) * (E2 + E2 ** 2 + E2 ** 3 + E2 ** 4 - ((7 * E2 ** 2 + 17 * E2 ** 3 + 30 * E2 ** 4) / 6) * s ** 2
    + ((224 * E2 ** 3 + 889 * E2 ** 4) / 120) * s ** 4 - ((4279 * E2 ** 4) / 1260) * s ** 6);
  return [LON0 + Math.atan(Math.sinh(e) / Math.cos(x)) / RAD, fi / RAD];
}

// ── The geometry ───────────────────────────────────────────────────────────────────────────────────────────────────────────
/** A GeoPackage geometry (header and WKB) as the parts of a line. Anything but a LineString or a MultiLineString, or a blob
 *  that ends too early, gives an empty list. Z and M are read past, in both the ISO and the EWKB way of marking them. */
export function linjer(b: Uint8Array): P[][] {
  try {
    if (b[0] !== 0x47 || b[1] !== 0x50) return [];
    const env = [0, 32, 48, 48, 64][(b[3] >> 1) & 7];
    if (env === undefined) return [];
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let p = 8 + env;
    const huvud = () => {
      const le = dv.getUint8(p) === 1, rad = dv.getUint32(p + 1, le);
      p += 5;
      if (rad & 0x20000000) p += 4;
      const iso = Math.floor((rad & 0x0fffffff) / 1000);
      const dim = 2 + (rad & 0x80000000 ? 1 : 0) + (rad & 0x40000000 ? 1 : 0) + (iso === 3 ? 2 : iso ? 1 : 0);
      return { le, typ: (rad & 0x0fffffff) % 1000, dim };
    };
    const linje = (h: { le: boolean; dim: number }): P[] => {
      const n = dv.getUint32(p, h.le);
      p += 4;
      const ut: P[] = [];
      for (let i = 0; i < n; i++, p += 8 * h.dim) ut.push([dv.getFloat64(p, h.le), dv.getFloat64(p + 8, h.le)]);
      return ut;
    };
    const h = huvud();
    if (h.typ === 2) return [linje(h)];
    if (h.typ !== 5) return [];
    const ut: P[][] = [];
    let n = dv.getUint32(p, h.le);
    p += 4;
    for (; n > 0; n--) {
      const d = huvud();
      if (d.typ !== 2) return [];
      ut.push(linje(d));
    }
    return ut;
  } catch {
    return [];
  }
}

const langdAv = (l: P[]) => { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };

/** The length of all parts together, in the units of the coordinates. */
export const langd = (delar: P[][]) => delar.reduce((s, d) => s + langdAv(d), 0);

/** The point halfway along the longest part. null when no part has two points. */
export function mitt(delar: P[][]): P | null {
  let bast: P[] | null = null, max = -1;
  for (const d of delar) { const s = d.length > 1 ? langdAv(d) : -1; if (s > max) { max = s; bast = d; } }
  if (!bast) return null;
  let kvar = max / 2;
  for (let i = 1; i < bast.length; i++) {
    const s = Math.hypot(bast[i][0] - bast[i - 1][0], bast[i][1] - bast[i - 1][1]);
    if (s > 0 && s >= kvar) return [bast[i - 1][0] + (kvar / s) * (bast[i][0] - bast[i - 1][0]), bast[i - 1][1] + (kvar / s) * (bast[i][1] - bast[i - 1][1])];
    kvar -= s;
  }
  return bast[bast.length - 1];
}

function tillLinje(x: number, y: number, delar: P[][]): number {
  let b = Infinity;
  for (const l of delar) for (let i = 1; i < l.length; i++) {
    const dx = l[i][0] - l[i - 1][0], dy = l[i][1] - l[i - 1][1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - l[i - 1][0]) * dx + (y - l[i - 1][1]) * dy) / l2)) : 0;
    b = Math.min(b, Math.hypot(x - l[i - 1][0] - t * dx, y - l[i - 1][1] - t * dy));
  }
  return b;
}

// ── The rows in, the file out ──────────────────────────────────────────────────────────────────────────────────────────────
/** One row of the layer Olycksfrekvens_per_väglänk: id is Vaglank_ID, n the accidents in the period, frek accidents per km and year. */
export interface Lankrad { id: number; n: number; frek: number; langd: number; vag: string; typ: string; lan: string; geom: Uint8Array | null }
/** One row of the layer Hotspots: one road in a hotspot. nHot is the accidents in the whole hotspot. */
export interface Hotrad {
  id: number; n: number; nHot: number; frek: number; langd: number; rangRiket: number; rangLan: number; lan: string;
  arter: Record<string, number>; geom: Uint8Array | null;
}

export interface Lank { k: string; vag: string; typ: string; langd: number; n: number; frek: number; g: P[][] }
export interface Hotspot {
  k: string; id: number; vag: string; typ: string; langd: number; n: number; n_hot: number; frek: number;
  rang: { riket: number; lan: number }; arter: Record<string, number>; g: P[][];
}

/** How the rows of one layer fared. */
export interface Utfall {
  rader: number;
  /** A link that crosses a county border stands once per county: it is used once, with both counties. */
  dubbla: number;
  utanfor_spann: number; utan_geometri: number; okant_lan: number;
  /** Placed inside a municipality's area, by the reserve, or in no municipality of the row's county. */
  yta: number; reserv: number; utan_kommun: number;
  /** Used rows whose middle lies inside the area of a municipality in another county than Trafikverket gives: the simplified borders. */
  over_lansgrans: number;
  /** Used rows whose stated length differs from the geometry's by more than 2 % and more than 5 m. */
  langd_avviker: number;
}

export interface Strackfil {
  schema: 1;
  kalla: string; licens: string; period: [number, number];
  lankar: Lank[]; hotspots: Hotspot[];
  utfall: { lankar: Utfall; hotspots: Utfall & { utan_vag: number } };
}

const inom = (v: number, s: readonly [number, number]) => Number.isFinite(v) && v >= s[0] && v <= s[1];
const avrunda = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
const tomt = (): Utfall => ({ rader: 0, dubbla: 0, utanfor_spann: 0, utan_geometri: 0, okant_lan: 0, yta: 0, reserv: 0, utan_kommun: 0, over_lansgrans: 0, langd_avviker: 0 });

/** Places the links and the hotspots in their municipalities and writes the geometry in WGS84. period is the maps' own. */
export function bygg(lankrader: Lankrad[], hotrader: Hotrad[], kommuner: Kommun[], period: [number, number]): Strackfil {
  const lanskod = new Map(LAN.map((l) => [l.namn, String(l.kod).padStart(2, "0")]));
  const riket = kommunkarta(kommuner);
  const kartor = new Map<string, ReturnType<typeof kommunkarta>>();
  const kartaFor = (koder: string[]) => {
    const nyckel = koder.join(",");
    if (!kartor.has(nyckel)) kartor.set(nyckel, kommunkarta(kommuner.filter((k) => koder.includes(k.k.slice(0, 2)))));
    return kartor.get(nyckel)!;
  };
  /** The checks and the placing that links and hotspots share. null = the row is not used, and u says why. */
  const placera = (u: Utfall, r: { n: number; frek: number; langd: number; geom: Uint8Array | null }, lan: string[]) => {
    if (!inom(r.n, SPANN.n) || !inom(r.frek, SPANN.frek) || !inom(r.langd, SPANN.langd)) { u.utanfor_spann++; return null; }
    const delar = r.geom ? linjer(r.geom).filter((d) => d.length > 1) : [];
    const m = mitt(delar);
    if (!m) { u.utan_geometri++; return null; }
    if (!delar.every((d) => d.every(([e, n]) => inom(e, SPANN.E) && inom(n, SPANN.N)))) { u.utanfor_spann++; return null; }
    const koder = [...new Set(lan.map((l) => lanskod.get(l)))].sort();
    if (koder.some((k) => k === undefined)) { u.okant_lan++; return null; }
    const [lon, lat] = tillWgs(m[0], m[1]);
    const svar = kartaFor(koder as string[])(lon, lat);
    if (svar) u[svar.hur]++; else u.utan_kommun++;
    const fritt = riket(lon, lat);
    if (fritt?.hur === "yta" && !koder.includes(fritt.kommun.k.slice(0, 2))) u.over_lansgrans++;
    const geo = langd(delar);
    if (Math.abs(geo - r.langd) > Math.max(5, 0.02 * r.langd)) u.langd_avviker++;
    return { k: svar?.kommun.k ?? "", delar, m, g: delar.map((d) => d.map(([e, n]) => tillWgs(e, n).map((v) => avrunda(v, 5)) as P)) };
  };

  const ul = tomt();
  const perId = new Map<number, Lankrad & { lanen: string[] }>();
  for (const r of lankrader) {
    ul.rader++;
    const forr = perId.get(r.id);
    if (forr) { ul.dubbla++; if (!forr.lanen.includes(r.lan)) forr.lanen.push(r.lan); } else perId.set(r.id, { ...r, lanen: [r.lan] });
  }
  const lankar: Lank[] = [];
  // The links that are used, in a grid of NARA_M squares: each square lists the links with a segment whose box touches it.
  const rutnat = new Map<number, number[]>();
  const anvanda: { delar: P[][]; vag: string; typ: string }[] = [];
  const ruta = (x: number, y: number) => Math.floor(x / NARA_M) * 100_000 + Math.floor(y / NARA_M);
  for (const r of perId.values()) {
    const p = placera(ul, r, r.lanen);
    if (!p) continue;
    lankar.push({ k: p.k, vag: r.vag.trim(), typ: r.typ.trim(), langd: Math.round(r.langd), n: r.n, frek: avrunda(r.frek, 3), g: p.g });
    const nr = anvanda.push({ delar: p.delar, vag: r.vag.trim(), typ: r.typ.trim() }) - 1;
    for (const d of p.delar) for (let i = 1; i < d.length; i++) {
      const x0 = Math.floor(Math.min(d[i][0], d[i - 1][0]) / NARA_M), x1 = Math.floor(Math.max(d[i][0], d[i - 1][0]) / NARA_M);
      const y0 = Math.floor(Math.min(d[i][1], d[i - 1][1]) / NARA_M), y1 = Math.floor(Math.max(d[i][1], d[i - 1][1]) / NARA_M);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const lista = rutnat.get(x * 100_000 + y) ?? [];
        if (lista[lista.length - 1] !== nr) { lista.push(nr); rutnat.set(x * 100_000 + y, lista); }
      }
    }
  }

  const uh = { ...tomt(), utan_vag: 0 };
  const hotspots: Hotspot[] = [];
  for (const r of hotrader) {
    uh.rader++;
    if (!inom(r.nHot, SPANN.n)) { uh.utanfor_spann++; continue; }
    const p = placera(uh, r, [r.lan]);
    if (!p) continue;
    // Every link within NARA_M of the middle has a segment whose box touches one of the nine squares around it.
    let nara: (typeof anvanda)[number] | null = null, kortast = NARA_M;
    const sedda = new Set<number>();
    for (let dx = -NARA_M; dx <= NARA_M; dx += NARA_M) for (let dy = -NARA_M; dy <= NARA_M; dy += NARA_M) {
      for (const nr of rutnat.get(ruta(p.m[0] + dx, p.m[1] + dy)) ?? []) {
        if (sedda.has(nr)) continue;
        sedda.add(nr);
        const a = tillLinje(p.m[0], p.m[1], anvanda[nr].delar);
        if (a <= kortast) { kortast = a; nara = anvanda[nr]; }
      }
    }
    if (!nara) uh.utan_vag++;
    hotspots.push({
      k: p.k, id: r.id, vag: nara?.vag ?? "", typ: nara?.typ ?? "", langd: Math.round(r.langd), n: r.n, n_hot: r.nHot, frek: avrunda(r.frek, 3),
      rang: { riket: r.rangRiket, lan: r.rangLan }, arter: r.arter, g: p.g,
    });
  }
  return {
    schema: 1, kalla: "Trafikverket, viltolyckskartor (klövvilt)", licens: "CC0", period, lankar, hotspots,
    utfall: { lankar: ul, hotspots: uh },
  };
}
