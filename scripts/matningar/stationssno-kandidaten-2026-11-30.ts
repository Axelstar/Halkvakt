// STATIONSSNÖ SOM FUKT FÖR KANDIDATEN — en tyst läsning mot singelolyckorna per fordonskilometer (DECISIONS #1006, där står
// förregistreringen; metoden är #972:s). Bengt 30/11: "Följ rekommendationen" och "Ja, bygg A".
//
// Kandidatens sträcktimmar sedan 6/11 delas i fyra grupper, i den här ordningen (förregistreringen punkt 2):
//   K varnar       domloggen ny_kandidat_skugga har varnar > 0 för sträckan och timmen
//   Tillagd        varnar = 0 och torr > 0, och en vägväderstation inom 15 km från någon av sträckans vägpunkter hade snö de tre
//                  timmarna före kandidatens timme (snow sann, eller nederbördsordet snow eller sleet)
//   Torr utan snö  varnar = 0 och torr > 0, utan snö enligt samma villkor
//   Bas            resten
// Utfallet är singelolyckor per miljon fordonskilometer per grupp, med exakt 95 %-intervall.
// Läser driften och arkivet i hinken (stationernas rader äldre än sju dygn) och skriver ingenting. Utskriften är bara summor per grupp.
//
// Run (i Actions, stationssno-kandidaten.yml):
//   DATABASE_URL=… FN=… KEY=… node --experimental-strip-types scripts/matningar/stationssno-kandidaten-2026-11-30.ts
// Självprovet utan databas: --sjalvprov. Inte --sjalvtest: det namnet kör kvalitetstavlans eget prov, som den här filen importerar.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { NATT_SAKNAS, svensk } from "../kvalitetstavlan.ts";

export const FRAN = Date.parse("2026-11-05T23:00:00Z");   // punkt 1: 6/11 00.00 svensk tid
export const SNO_KM = 15;                                  // punkt 2: stationen inom 15 km från en av sträckans vägpunkter
export const SNO_FORE_MS = 3 * 3_600_000;                  // punkt 2: de tre timmarna före kandidatens timme
export const OLYCKA_KM = 0.1;                              // punkt 4: inom 100 m från väglagssträckan
export const GRUPPER = ["K varnar", "Tillagd", "Torr utan snö", "Bas"] as const;
export type Grupp = (typeof GRUPPER)[number];
type Pt = [number, number];

/** Punkt 2: snö är stationens snöflagga, eller nederbördsordet snow eller sleet (ordlistan i värdevakten). */
export const arSno = (snow: unknown, nederbord: unknown): boolean =>
  snow === true || snow === "t" || ["snow", "sleet"].includes(String(nederbord ?? "").trim().toLowerCase());

export function km(a: Pt, b: Pt): number {
  const kx = 111.32 * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 111.32);
}

/** Snö vid någon av stationerna i fönstret (T − 3 h, T]. Tiderna per station är sorterade. */
export function snoade(stationer: number[][], T: number): boolean {
  for (const tider of stationer) {
    let lo = 0, hi = tider.length;                         // första tiden > T − 3 h
    while (lo < hi) { const m = (lo + hi) >> 1; if (tider[m] > T - SNO_FORE_MS) hi = m; else lo = m + 1; }
    if (lo < tider.length && tider[lo] <= T) return true;
  }
  return false;
}

/** Punkt 2: gruppen för en sträcka och en timme. Snön prövas bara när den behövs. */
export function grupp(rad: { varnar: number; torr: number } | undefined, sno: () => boolean): Grupp {
  if (rad && rad.varnar > 0) return "K varnar";
  if (rad && rad.torr > 0) return sno() ? "Tillagd" : "Torr utan snö";
  return "Bas";
}

/** Punkt 3: nattens andel av ÅDT, som kvalitetstavlan.ts (DECISIONS #972, tillägg a), och fordonskilometer en timme. */
export function nattAndel(A: number | null, lb: number, n: number | null | undefined): number {
  return A && n != null && A > lb ? Math.min(1, (n * A) / (A - lb) / A) : NATT_SAKNAS;
}
export const fordonskmTimme = (adt: number, natt: number, langdKm: number, nattTimme: boolean): number =>
  (nattTimme ? (adt * natt) / 8 : (adt * (1 - natt)) / 16) * langdKm;
export const arNatt = (T: number): boolean => { const h = svensk(T).timme; return h >= 22 || h < 6; };

/** Punkt 5: exakt 95 %-intervall för ett Poissonantal, ur Poissonfördelningen med halvering. */
function poissonCdf(k: number, mu: number): number {
  if (k < 0) return 0;
  let term = Math.exp(-mu), s = term;
  for (let i = 1; i <= k; i++) { term *= mu / i; s += term; }
  return Math.min(1, s);
}
function halvera(f: (mu: number) => number, mal: number, hi: number): number {
  let lo = 0;
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (f(m) > mal) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
export function poissonIntervall(k: number): [number, number] {
  const hi = k + 20 + 10 * Math.sqrt(k + 1);
  const ovre = halvera((mu) => poissonCdf(k, mu), 0.025, hi);
  const nedre = k === 0 ? 0 : halvera((mu) => poissonCdf(k - 1, mu), 0.975, hi);
  return [nedre, ovre];
}

export type Summa = { timmar: number; fkm: number; olyckor: number };
const ny = (): Record<Grupp, Summa> => Object.fromEntries(GRUPPER.map((g) => [g, { timmar: 0, fkm: 0, olyckor: 0 }])) as Record<Grupp, Summa>;

/** Räkningen, ren: timmarna, domloggen, sträckorna med ÅDT och längd, stationerna inom 15 km per sträcka och olyckorna. */
export function rakna(x: {
  timmar: number[];
  dom: Map<string, { varnar: number; torr: number }>;                  // nyckel: sträcka|timme
  strackor: { id: string; adt: number; natt: number; langdKm: number; stationer: number[][] }[];
  olyckor: { seg: string; timme: number }[];
}): Record<Grupp, Summa> {
  const s = ny(), idx = new Map(x.strackor.map((g) => [g.id, g])), timSet = new Set(x.timmar);
  for (const g of x.strackor) for (const T of x.timmar) {
    const gr = grupp(x.dom.get(`${g.id}|${T}`), () => snoade(g.stationer, T));
    s[gr].timmar++; s[gr].fkm += fordonskmTimme(g.adt, g.natt, g.langdKm, arNatt(T));
  }
  for (const o of x.olyckor) {
    const g = idx.get(o.seg); if (!g || !timSet.has(o.timme)) continue;
    s[grupp(x.dom.get(`${o.seg}|${o.timme}`), () => snoade(g.stationer, o.timme))].olyckor++;
  }
  return s;
}

export function tabell(s: Record<Grupp, Summa>): string[] {
  const f = (x: number, d = 3) => x.toFixed(d).replace(".", ",");
  const ut = ["Grupp | sträcktimmar | miljoner fordonskm | singelolyckor | per miljon fordonskm | 95 %-intervall"];
  for (const g of GRUPPER) {
    const { timmar, fkm, olyckor } = s[g], m = fkm / 1e6, [a, b] = poissonIntervall(olyckor);
    ut.push(`${g} | ${timmar} | ${f(m, 1)} | ${olyckor} | ${m > 0 ? f(olyckor / m) : "–"} | ${m > 0 ? `${f(a / m)}–${f(b / m)}` : "–"}`);
  }
  return ut;
}

/** Arkivets dygnsfil: rubriken är en JSON-lista med kolumnerna, och varje rad en JSON-lista (som kvalitetstavlan.ts lasArkivdygn). */
export function lasArkivdygn(text: string, ut: (st: string, t: number, p: Pt, sno: boolean) => void): void {
  const rader = text.split("\n"), hdr: string[] = JSON.parse(rader[0]), i = (k: string) => hdr.indexOf(k);
  const [is, it, ix, iy, isn, inb] = [i("station_id"), i("sample_time"), i("lon"), i("lat"), i("snow"), i("precipitation")];
  if ([is, it, ix, iy, isn, inb].some((n) => n < 0)) throw new Error("arkivets dygnsfil saknar en kolumn (station_id, sample_time, lon, lat, snow, precipitation)");
  for (let n = 1; n < rader.length; n++) {
    if (!rader[n]) continue;
    const r = JSON.parse(rader[n]);
    ut(String(r[is]), Date.parse(r[it]), [Number(r[ix]), Number(r[iy])], arSno(r[isn], r[inb]));
  }
}

async function huvud(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL krävs");
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
  await db.query("SET TimeZone = 'UTC'");
  try {
    const fr = FRAN / 1000;
    const timmar: number[] = (await db.query(`SELECT DISTINCT extract(epoch FROM observed_at) * 1000 AS t FROM ny_kandidat_skugga_korning
      WHERE status = 'räknad' AND observed_at >= to_timestamp($1) AND observed_at < now() ORDER BY 1`, [fr])).rows.map((r: any) => Number(r.t));
    if (!timmar.length) throw new Error("inga räknade timmar sedan 6/11");
    const T1 = timmar[timmar.length - 1] + 3_600_000;
    const dom = new Map<string, { varnar: number; torr: number }>();
    for (const r of (await db.query(`SELECT segment_id, extract(epoch FROM observed_at) * 1000 AS t, varnar, torr FROM ny_kandidat_skugga
      WHERE observed_at >= to_timestamp($1) AND (varnar > 0 OR torr > 0)`, [fr])).rows) dom.set(`${r.segment_id}|${Number(r.t)}`, { varnar: Number(r.varnar), torr: Number(r.torr) });
    const vp = new Map<string, Pt[]>();
    for (const r of (await db.query("SELECT segment_id, lon, lat FROM vagpunkt")).rows) {
      const l = vp.get(String(r.segment_id)) ?? []; l.push([Number(r.lon), Number(r.lat)]); vp.set(String(r.segment_id), l);
    }
    const langd = new Map<string, number>((await db.query(`SELECT segment_id, ST_Length(geom::geography) / 1000 AS km FROM road_conditions
      WHERE geom IS NOT NULL`)).rows.map((r: any) => [String(r.segment_id), Number(r.km)]));

    // Stationerna: dygnen som är exporterade ur hinken, resten ur driften (som kvalitetstavlan.ts).
    const T0 = FRAN - SNO_FORE_MS, plats = new Map<string, Pt>(), sno = new Map<string, number[]>();
    const in_ = (st: string, t: number, p: Pt, s: boolean) => {
      if (t < T0 || t >= T1) return;
      if (!plats.has(st)) plats.set(st, p);
      if (s) { const l = sno.get(st) ?? []; l.push(t); sno.set(st, l); }
    };
    const utcDagar: string[] = [];
    for (let t = Math.floor(T0 / 86_400_000) * 86_400_000; t < T1; t += 86_400_000) utcDagar.push(new Date(t).toISOString().slice(0, 10));
    const exp = new Set((await db.query("SELECT dag::text AS d FROM arkiv_export")).rows.map((r: any) => r.d));
    const hink = utcDagar.filter((d) => exp.has(d));
    for (let i = 0; i < hink.length; i += 60) {
      if (!process.env.FN || !process.env.KEY) throw new Error("dygn i hinken men ingen arkivdump (FN, KEY)");
      const r = await fetch(`${process.env.FN}?lage=dygn_hamta`, { method: "POST", headers: { "x-halkvakt-key": process.env.KEY, "Content-Type": "application/json" }, body: JSON.stringify({ dagar: hink.slice(i, i + 60) }) });
      if (!r.ok) throw new Error(`arkivdumpen svarade ${r.status}`);
      for (const f of (await r.json()).filer as { dag: string; url: string }[]) {
        const b = await fetch(f.url); if (!b.ok) throw new Error(`dygnsfilen ${f.dag} svarade ${b.status}`);
        lasArkivdygn(gunzipSync(Buffer.from(await b.arrayBuffer())).toString(), in_);
      }
    }
    for (const d of utcDagar.filter((x) => !exp.has(x))) {
      const a = Math.max(T0, Date.parse(`${d}T00:00:00Z`)), b = Math.min(T1, Date.parse(`${d}T00:00:00Z`) + 86_400_000);
      const r = await db.query(`SELECT station_id, extract(epoch FROM sample_time) * 1000 AS t, ST_X(geom) AS x, ST_Y(geom) AS y, snow, precipitation
        FROM weather_observations WHERE sample_time >= to_timestamp($1 / 1000.0) AND sample_time < to_timestamp($2 / 1000.0)`, [a, b]);
      for (const x of r.rows) in_(String(x.station_id), Number(x.t), [Number(x.x), Number(x.y)], arSno(x.snow, x.precipitation));
    }
    for (const l of sno.values()) l.sort((a, b) => a - b);

    // Punkt 3: sträckorna med ÅDT och längd, och stationerna inom 15 km från någon av sträckans vägpunkter.
    const adt = new Map((JSON.parse(readFileSync(new URL("../../data/vagdata/segment.json", import.meta.url), "utf8")).rader as any[]).map((r) => [String(r.id), r]));
    const stationer = [...plats.entries()];
    const strackor = [];
    let utanAdt = 0;
    for (const [id, a] of adt) {
      const A = a.adt_fordon ?? null, L = langd.get(id), punkter = vp.get(id) ?? [];
      if (!A || !L || !punkter.length) { utanAdt++; continue; }
      const narhet = stationer.filter(([, p]) => punkter.some((q) => Math.abs(q[1] - p[1]) < 0.2 && km(q, p) <= SNO_KM)).map(([st]) => st);
      strackor.push({ id, adt: A, natt: nattAndel(A, a.adt_lastbilar ?? 0, a.adt_latta_22_06), langdKm: L,
                      stationer: narhet.map((st) => sno.get(st)).filter((l): l is number[] => !!l) });
    }

    // Punkt 4: singelolyckorna utan dubbletter, inom 100 m från en väglagssträcka, i K-lagrets timme.
    const rader = (await db.query(`SELECT a.detalj->>'segment' AS seg, (a.detalj->>'km')::float8 AS km,
        extract(epoch FROM (k.detalj->>'timme')::timestamptz) * 1000 AS timme
      FROM olycksfacit f
      LEFT JOIN olycksfacit_lager a ON a.deviation_id = f.deviation_id AND a.lager = 'A1'
      LEFT JOIN olycksfacit_lager k ON k.deviation_id = f.deviation_id AND k.lager = 'K'
      WHERE f.dubblett_av IS NULL AND coalesce(f.art, olycksart(f.message)) = 'ett fordon' AND f.start_time >= to_timestamp($1)`, [fr])).rows;
    const narSträcka = rader.filter((r: any) => r.seg && r.km != null && Number(r.km) <= OLYCKA_KM);
    const medTimme = narSträcka.filter((r: any) => r.timme != null);
    const olyckor = medTimme.map((r: any) => ({ seg: String(r.seg), timme: Number(r.timme) }));

    const s = rakna({ timmar, dom, strackor, olyckor });
    const raknade = GRUPPER.reduce((a, g) => a + s[g].olyckor, 0);
    console.log(`Stationssnö som fukt för kandidaten (DECISIONS #1006), ${new Date(FRAN).toISOString()} – ${new Date(T1).toISOString()}`);
    console.log(`${timmar.length} räknade timmar, ${strackor.length} sträckor med ÅDT, längd och vägpunkter (${utanAdt} utan), ${stationer.length} stationer, ${[...sno.values()].reduce((a, l) => a + l.length, 0)} stationsrader med snö`);
    console.log(`Singelolyckor: ${rader.length} utan dubbletter, ${narSträcka.length} inom 100 m från en sträcka, ${medTimme.length} med K-lagrets timme, ${raknade} på en räknad timme och en sträcka med ÅDT`);
    console.log("");
    for (const l of tabell(s)) console.log(l);
  } finally { await db.end(); }
}

// ── Självprovet: påhittade data, inga tal ur driften ─────────────────────────────────────────────────────────────────────────
function sjalvprov(): boolean {
  let ok = true;
  const k = (namn: string, fick: unknown, vantat: unknown) => {
    const lika = JSON.stringify(fick) === JSON.stringify(vantat); if (!lika) ok = false;
    console.log(`  ${lika ? "ok" : "FEL"}: ${namn}${lika ? "" : ` — fick ${JSON.stringify(fick)}, väntat ${JSON.stringify(vantat)}`}`);
  };
  console.log("SJÄLVPROV — stationssnö som fukt för kandidaten (DECISIONS #1006)\n");
  const H = 3_600_000, T = Date.parse("2026-11-20T12:00:00Z");
  k("snö: snöflaggan, snow och sleet, inte rain eller no", [arSno(true, "no"), arSno(false, "Snow"), arSno(false, "sleet"), arSno(false, "rain"), arSno(false, null)], [true, true, true, false, false]);
  k("fönstret: exakt 3 h före räknas inte, T räknas", [snoade([[T - 3 * H]], T), snoade([[T - 3 * H + 1]], T), snoade([[T]], T), snoade([[T + 1]], T)], [false, true, true, false]);
  k("fönstret: någon av stationerna räcker", snoade([[T - 10 * H], [T - H]], T), true);
  k("grupperna i ordning", [grupp({ varnar: 1, torr: 5 }, () => true), grupp({ varnar: 0, torr: 2 }, () => true), grupp({ varnar: 0, torr: 2 }, () => false), grupp(undefined, () => true), grupp({ varnar: 0, torr: 0 }, () => true)],
    ["K varnar", "Tillagd", "Torr utan snö", "Bas", "Bas"]);
  k("15 km: 0,2° norr är 22 km, 0,1° norr 11 km", [Math.round(km([15, 60], [15, 60.2])), Math.round(km([15, 60], [15, 60.1]))], [22, 11]);
  k("natten i svensk tid (UTC+1 i november)", [arNatt(Date.parse("2026-11-20T21:00:00Z")), arNatt(Date.parse("2026-11-20T20:59:00Z")), arNatt(Date.parse("2026-11-20T04:59:00Z")), arNatt(Date.parse("2026-11-20T05:00:00Z"))], [true, false, true, false]);
  k("fordonskm: natt och dag", [fordonskmTimme(1600, 0.05, 2, true), fordonskmTimme(1600, 0.05, 2, false)], [20, 190]);
  k("nattandelen utan NVDB-värde", nattAndel(1000, 100, null), NATT_SAKNAS);
  const r = (x: [number, number]) => x.map((v) => Math.round(v * 1000) / 1000);
  k("Poisson 0: 0–3,689", r(poissonIntervall(0)), [0, 3.689]);
  k("Poisson 10: 4,795–18,39", r(poissonIntervall(10)), [4.795, 18.39]);
  // En sträcka, två timmar: den första torr med snö 1 h före (Tillagd), den andra K varnar. En olycka i den första timmen.
  const s = rakna({ timmar: [T, T + H], dom: new Map([[`A|${T}`, { varnar: 0, torr: 3 }], [`A|${T + H}`, { varnar: 2, torr: 0 }]]),
    strackor: [{ id: "A", adt: 1600, natt: 0.05, langdKm: 2, stationer: [[T - H]] }], olyckor: [{ seg: "A", timme: T }, { seg: "B", timme: T }, { seg: "A", timme: T + 2 * H }] });
  k("räkningen: timmarna per grupp", GRUPPER.map((g) => s[g].timmar), [1, 1, 0, 0]);
  k("räkningen: olyckan i den tillagda timmen; okänd sträcka och oräknad timme faller bort", GRUPPER.map((g) => s[g].olyckor), [0, 1, 0, 0]);
  k("räkningen: fordonskm på dagen", Math.round(s["Tillagd"].fkm), 190);
  k("arkivets dygnsfil läses med snön", (() => { const u: boolean[] = []; lasArkivdygn('["station_id","sample_time","lon","lat","snow","precipitation"]\n["1","2026-11-20T11:00:00Z",15,60,false,"snow"]\n["1","2026-11-20T11:10:00Z",15,60,false,"no"]\n', (_s, _t, _p, x) => u.push(x)); return u; })(), [true, false]);
  console.log(ok ? "\nSJÄLVPROVET OK" : "\nSJÄLVPROVET FÄLLER");
  return ok;
}

if (process.argv.includes("--sjalvprov")) process.exit(sjalvprov() ? 0 : 1);
else if (import.meta.url === `file://${process.argv[1]}`) huvud().catch((e) => { console.error(`fel: ${e instanceof Error ? e.message.split("\n")[0] : "okänt"}`); process.exit(1); });
