// The wildlife pages' week layer (kort #687; Bengt 22/12 2026): the accidents of the seven days up to the day before yesterday per
// municipality, in squares of about a kilometre, and the country's count per year. Pure: no files, no clock, no network.
// scripts/vilt-vecka.ts fetches the council's year files and writes the result; the website's own flow (halkvakt-karta,
// vilt-vecka.yml) publishes it every night as /data/vilt-vecka.json, and the pages draw it in the browser.
//
// Why those seven days (Bengt 22/12: nightly instead of weekly): the council's statistics are updated every night, but reports come
// in late. Of an accident day's reports, about a third are in the next day and about three in five after two days, so the window
// ends the day before yesterday: as complete as the weekly file was on its Tuesday, and never more than two days old.
//
// Never a single accident: each is counted in its square, as the letter to the council of 3/12 promised (summaries only, squares
// on a map). The selection and the municipality are the pages' own (publish/vilt-aggregat.ts, DECISIONS #1025, #1093).
import { kommunkarta, type Kommun, type Olycka } from "./vilt-aggregat.ts";

/** The squares: 0.01° north–south (1.1 km) by 0.02° east–west (1.3 km in Skåne, 0.8 km in the far north). Square [i, j] has its
 *  south-west corner at lon i·RUTA.lon, lat j·RUTA.lat. The pages read these two numbers from here. */
export const RUTA = { lat: 0.01, lon: 0.02 } as const;

/** The pages hide the layer when the file is older than this (a night's schedule, one missed run, and a day's slack). */
export const VECKA_MAX_DYGN = 3;

export interface Veckofil {
  schema: 1;
  kalla: "Nationella viltolycksrådet";
  /** When the year files were fetched (UTC, ISO 8601). */
  hamtad: string;
  /** The last accident date in the data. Reports can come in up to two months late, so the last days are thin. */
  till: string;
  /** The seven days that end two days before the run (`sjuDygn`). */
  vecka: { fran: string; till: string };
  /** The whole country per year, unplaced accidents included (the same count as the aggregate's riket.per_ar). */
  per_ar: Record<string, number>;
  /** Municipality code → the week's accidents and squares [i, j, n]. Only municipalities with any. */
  kommuner: Record<string, { n: number; r: [number, number, number][] }>;
  /** Per year file: data rows and sha256, for the next run's guard. */
  filer: Record<string, { rader: number; sha256: string }>;
}

const DAG_MS = 86_400_000;
const dag = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The seven days the pages show, for a run on `idag` (the Swedish date): from eight days before to the day before yesterday. */
export function sjuDygn(idag: string): { fran: string; till: string } {
  const t = dag(idag);
  return { fran: iso(t - 8 * DAG_MS), till: iso(t - 2 * DAG_MS) };
}

/** `idag` is the Swedish date of the run. A date after it is a typing error in the data: it is counted in its year but does not
 *  move `till`, which the guard compares from night to night. */
export function veckan(olyckor: Olycka[], kommuner: Kommun[], hamtad: string, filer: Veckofil["filer"], idag: string): Veckofil {
  let till = "";
  const per_ar: Record<string, number> = {};
  for (const o of olyckor) {
    if (o.datum > till && o.datum <= idag) till = o.datum;
    per_ar[o.ar] = (per_ar[o.ar] ?? 0) + 1;
  }
  if (!till) throw new Error("urvalet är tomt");
  const vecka = sjuDygn(idag), hitta = kommunkarta(kommuner);
  const per = new Map<string, { n: number; rutor: Map<string, number> }>();
  for (const o of olyckor) {
    if (o.datum < vecka.fran || o.datum > vecka.till || o.lon === null || o.lat === null) continue;
    const svar = hitta(o.lon, o.lat);
    if (!svar) continue;
    const k = per.get(svar.kommun.k) ?? { n: 0, rutor: new Map() };
    k.n++;
    const ruta = `${Math.floor(o.lon / RUTA.lon)},${Math.floor(o.lat / RUTA.lat)}`;
    k.rutor.set(ruta, (k.rutor.get(ruta) ?? 0) + 1);
    per.set(svar.kommun.k, k);
  }
  const ut: Veckofil["kommuner"] = {};
  for (const [kod, k] of [...per].sort((a, b) => a[0].localeCompare(b[0]))) {
    ut[kod] = {
      n: k.n,
      r: [...k.rutor].map(([s, n]) => [...s.split(",").map(Number), n] as [number, number, number])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    };
  }
  return { schema: 1, kalla: "Nationella viltolycksrådet", hamtad, till, vecka, per_ar, kommuner: ut, filer };
}

/** The guard before a new file replaces the old one. Returns what is wrong; an empty list means the file may be written. */
export function prova(ny: Veckofil, gammal: Veckofil | null): string[] {
  const fel: string[] = [];
  // The data must reach the seven days' last day, or that day would show as one without accidents.
  if (ny.till < ny.vecka.till) fel.push(`uppgifterna slutar ${ny.till}, före de sju dygnens sista dag ${ny.vecka.till}: rådet har inte lagt in något nytt, eller filen är fel`);
  if (!gammal) return fel;
  if (ny.till < gammal.till) fel.push(`uppgifterna slutar ${ny.till}, före förra filens ${gammal.till}`);
  for (const [ar, f] of Object.entries(ny.filer)) {
    const g = gammal.filer[ar];
    if (g && f.rader < g.rader * 0.95) fel.push(`årsfilen ${ar} har ${f.rader} rader mot ${g.rader} förra gången: den har krympt`);
  }
  return fel;
}

/** The hidden fields of the council's form (ASP.NET): they go back with the button, or the server refuses. */
export function doldaFalt(sida: string): Record<string, string> {
  const ut: Record<string, string> = {};
  const avkoda = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  for (const m of sida.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const namn = /name="([^"]*)"/.exec(m[0]), varde = /value="([^"]*)"/.exec(m[0]);
    if (namn) ut[avkoda(namn[1])] = varde ? avkoda(varde[1]) : "";
  }
  return ut;
}
