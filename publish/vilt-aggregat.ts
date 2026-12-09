// Wildlife accidents per municipality (kort #687; DECISIONS #1023, #1026, #1093): the selection and the counting behind the
// wildlife pages on the website. Pure: no files, no clock, no network. The raw data (Nationella viltolycksrådet) never enters
// this repository; scripts/vilt-kommunaggregat.ts reads it from a folder outside it, and only the counts leave that folder.
//
// The selection is the backtest's (DECISIONS #1025): accidents on a road with one of five species, one per year and OlycksID,
// the year taken from the row's own date (a year file also carries all of 1 January of the next year).
// The municipality is the one the coordinates lie in, by the app's rule (Kommunkarta, DECISIONS #917), not the raw data's
// column: that column carries 291 names, not 290.

export const ARTER = ["älg", "rådjur", "vildsvin", "dovhjort", "kronhjort"] as const;
export type Art = (typeof ARTER)[number];

/** data/kommuner/kommuner.json: code, name, centre [lon, lat] and rings of [lon, lat]. */
export interface Kommun { k: string; n: string; c: number[]; p: number[][][] }

/** Declared ranges (the VÄRDEVAKT's rule for a new field): a coordinate outside is a code, not a place. The file's shortest
 *  latitude is "0". */
export const SPANN = { lat: [55.0, 69.2], lon: [10.5, 24.5] } as const;

/** The app's reserve (Kommunkarta.kt, Kommunkarta.swift): outside every area the nearest centre within this distance answers. */
export const RESERV_M = 15_000.0;

const KOLUMNER = ["OlycksID", "Typ av olycka", "Datum", "Kommun", "Viltslag", "Lat WGS84", "Long WGS84"] as const;

export interface Olycka {
  ar: number; manad: number; timme: number; helTimme: boolean; datum: string; art: Art;
  /** null when the coordinate is outside SPANN. */
  lon: number | null; lat: number | null;
  /** The raw data's own column, kept only to measure how often the two agree. */
  kommunKolumn: string;
}

export interface Urval {
  rader: number;
  olyckor: Olycka[];
  /** Rows left out, by the first reason that applied. */
  bortfall: { falt: number; jarnvag: number; annan_art: number; datum: number; dubblett: number };
  sedda: Set<string>;
}

export function nyttUrval(): Urval {
  return { rader: 0, olyckor: [], bortfall: { falt: 0, jarnvag: 0, annan_art: 0, datum: 0, dubblett: 0 }, sedda: new Set() };
}

/** One line of the file: semicolons, and double quotes around a field that carries one. */
export function falt(rad: string): string[] {
  if (!rad.includes('"')) return rad.split(";");
  const ut: string[] = [];
  let cur = "", citat = false;
  for (let i = 0; i < rad.length; i++) {
    const c = rad[i];
    if (citat) {
      if (c === '"' && rad[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') citat = false;
      else cur += c;
    } else if (c === '"') citat = true;
    else if (c === ";") { ut.push(cur); cur = ""; }
    else cur += c;
  }
  ut.push(cur);
  return ut;
}

function tal(s: string, spann: readonly [number, number]): number | null {
  const v = Number(s.trim().replace(",", "."));
  return Number.isFinite(v) && v >= spann[0] && v <= spann[1] ? v : null;
}

/** Adds one year file (already decoded text) to the selection. A file without one of the columns is not this file: it throws. */
export function lasFil(u: Urval, text: string): void {
  const rader = text.replace(/^﻿/, "").split("\n");
  const huvud = falt(rader[0].replace(/\r$/, "")).map((s) => s.trim());
  const ix = Object.fromEntries(KOLUMNER.map((k) => {
    const i = huvud.indexOf(k);
    if (i < 0) throw new Error(`kolumnen ${k} saknas i filens huvud`);
    return [k, i];
  })) as Record<(typeof KOLUMNER)[number], number>;
  const bredd = Math.max(...Object.values(ix));
  for (let n = 1; n < rader.length; n++) {
    const rad = rader[n].replace(/\r$/, "");
    if (!rad) continue;
    u.rader++;
    const f = falt(rad);
    if (f.length <= bredd) { u.bortfall.falt++; continue; }
    if (f[ix["Typ av olycka"]].trim().toLowerCase() !== "väg") { u.bortfall.jarnvag++; continue; }
    const art = f[ix.Viltslag].trim().toLowerCase();
    if (!(ARTER as readonly string[]).includes(art)) { u.bortfall.annan_art++; continue; }
    const d = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(f[ix.Datum].trim());
    const manad = d ? Number(d[2]) : 0, timme = d ? Number(d[4]) : -1;
    if (!d || manad < 1 || manad > 12 || timme > 23) { u.bortfall.datum++; continue; }
    const nyckel = `${d[1]}:${f[ix.OlycksID]}`;
    if (u.sedda.has(nyckel)) { u.bortfall.dubblett++; continue; }
    u.sedda.add(nyckel);
    u.olyckor.push({
      ar: Number(d[1]), manad, timme, helTimme: d[5] === "00", datum: `${d[1]}-${d[2]}-${d[3]}`, art: art as Art,
      lon: tal(f[ix["Long WGS84"]], SPANN.lon), lat: tal(f[ix["Lat WGS84"]], SPANN.lat),
      kommunKolumn: f[ix.Kommun].trim(),
    });
  }
}

/** Even-odd over all rings, so that islands and holes both work (the app's rule). */
export function innanfor(ringar: number[][][], x: number, y: number): boolean {
  let inne = false;
  for (const ring of ringar) {
    if (ring.length < 3) continue;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inne = !inne;
    }
  }
  return inne;
}

/** Metres on a flat earth: good enough at these distances (the app's formula). */
export function avstandM(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const kx = Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180) * 111_320;
  return Math.hypot((lon2 - lon1) * kx, (lat2 - lat1) * 110_540);
}

/** Which municipality a place lies in, and how it was found: inside an area, or by the reserve. null = no answer. */
export function kommunkarta(kommuner: Kommun[]): (lon: number, lat: number) => { kommun: Kommun; hur: "yta" | "reserv" } | null {
  const rutor = kommuner.map((k) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const ring of k.p) for (const [x, y] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return [x0, y0, x1, y1];
  });
  return (lon, lat) => {
    for (let i = 0; i < kommuner.length; i++) {
      const r = rutor[i];
      if (lon < r[0] || lon > r[2] || lat < r[1] || lat > r[3]) continue;
      if (innanfor(kommuner[i].p, lon, lat)) return { kommun: kommuner[i], hur: "yta" };
    }
    let narmast: Kommun | null = null, kortast = RESERV_M;
    for (const k of kommuner) {
      if (k.c.length !== 2) continue;
      const d = avstandM(lon, lat, k.c[0], k.c[1]);
      if (d <= kortast) { kortast = d; narmast = k; }
    }
    return narmast ? { kommun: narmast, hur: "reserv" } : null;
  };
}

/** The counts of one area. per_ar covers every year in the data; the rest covers the five-year window. */
export interface Tal {
  per_ar: Record<string, number>;
  antal: number;
  per_art: Record<Art, number>;
  per_manad: number[];
  /** Twelve months by twenty-four hours of the day. */
  rutnat: number[][];
  /** Accidents whose time is on the hour: the clock is partly an estimate. */
  hel_timme: number;
}

export interface Aggregat {
  schema: 1;
  kalla: string;
  /** The last date in the data. The council says reports can take up to two months to arrive. */
  sista_datum: string;
  fonster: [number, number];
  riket: Tal;
  kommuner: (Tal & { k: string; n: string })[];
  /** How the accidents were placed, all years: inside an area, by the reserve, with no municipality, with no usable coordinate. */
  placering: { yta: number; reserv: number; utan_kommun: number; utan_koordinat: number };
  /** Placed accidents whose municipality has the same name as the raw data's column, and those where it differs. */
  kolumnen: { lika: number; olika: number };
}

function tomt(): Tal {
  return {
    per_ar: {}, antal: 0, per_art: Object.fromEntries(ARTER.map((a) => [a, 0])) as Record<Art, number>,
    per_manad: Array(12).fill(0), rutnat: Array.from({ length: 12 }, () => Array(24).fill(0)), hel_timme: 0,
  };
}

function rakna(t: Tal, o: Olycka, iFonstret: boolean): void {
  t.per_ar[o.ar] = (t.per_ar[o.ar] ?? 0) + 1;
  if (!iFonstret) return;
  t.antal++;
  t.per_art[o.art]++;
  t.per_manad[o.manad - 1]++;
  t.rutnat[o.manad - 1][o.timme]++;
  if (o.helTimme) t.hel_timme++;
}

/** Counts the selection per municipality. The country's counts include the accidents that could not be placed. */
export function aggregera(olyckor: Olycka[], kommuner: Kommun[], fonster: [number, number]): Aggregat {
  const hitta = kommunkarta(kommuner);
  const per = new Map<string, Tal>(kommuner.map((k) => [k.k, tomt()]));
  const riket = tomt();
  const placering = { yta: 0, reserv: 0, utan_kommun: 0, utan_koordinat: 0 };
  const kolumnen = { lika: 0, olika: 0 };
  let sista = "";
  for (const o of olyckor) {
    const inne = o.ar >= fonster[0] && o.ar <= fonster[1];
    if (o.datum > sista) sista = o.datum;
    rakna(riket, o, inne);
    if (o.lon === null || o.lat === null) { placering.utan_koordinat++; continue; }
    const svar = hitta(o.lon, o.lat);
    if (!svar) { placering.utan_kommun++; continue; }
    placering[svar.hur]++;
    kolumnen[svar.kommun.n === o.kommunKolumn ? "lika" : "olika"]++;
    rakna(per.get(svar.kommun.k)!, o, inne);
  }
  return {
    schema: 1, kalla: "Nationella viltolycksrådet", sista_datum: sista, fonster, riket,
    kommuner: kommuner.map((k) => ({ k: k.k, n: k.n, ...per.get(k.k)! })), placering, kolumnen,
  };
}
