// EFTERHALKANS DOM, KB-B (TROSKLAR-KOMBINATIONEN §4, kort #722, DECISIONS #1122–#1124): räddar efterhalkan mer än den kostar, mot dagens
// regel? Döms i januari 2027. Skriptet räknar i grindarnas tillfälliga databas och skriver aldrig något i driften.
//
//   FYRNINGARNA     ögonblicken ur uppspelningens egen funktion (sql/028), härledda vid körning och aldrig kopierade. Episoden är stationens
//                   första ögonblick per natt, middag till middag i svensk tid (#246, #366).
//   DAGENS REGEL    icing_point ur stationens egen rad: yta ≤ 1 °C och fukt, genom givarvakterna.
//   TILLFÄLLENA     en station och en halvtimme med en omklassning till halka inom 5 km (#1123), med uppspelningens halkord. Inom räckvidd
//                   när stationen mätte regn inom N timmar och utfallsfönstret före, 3 h 30 min (#1122).
//   KB-B1 NETTONYTT tillfällen där efterhalkan talade inom 90 min före och dagens regel teg inom 90 min före och efter, delat med alla
//                   tillfällen inom räckvidd. Golv 5 %. Kom dagens regel mer än 30 min senare är det tidsvinst: bredvid, aldrig nettonytt.
//   KB-B2 PRISET    tillkomna episoder (dagens regel teg inom 90 min före och efter) där ytan aldrig kom inom 0,5 °C från +1 °C inom 90 min.
//                   Tak 25 % av de tillkomna episoder som har ett utfall. "Nära" är risk som inte föll ut, inte falsklarm.
//   KB-C            täckningen, underlaget och fysikkontrollen. KB-C5 är marginalvakten (publish/marginal.ts).
//   MED SNÖ         varianten i #1123 läses bredvid, utan dom: båda reglerna mot räckvidden där snö på en yta över noll också är väta.
//
// SPÄRREN. Utan --dom läses inget utfall: skriptet skriver räkningar på var sin sida (fyrningarna, tillfällena, underlaget) och kör domens
// räkning på facit som flyttats till andra stationer, så att hela vägen är provkörd i full skala utan att något tal skrivs ut. --dom vägras
// före 1/1 2027 (fristen januari-domar) och när underlaget inte räcker. Första läsningen låser räkneregeln (D6).
// Run: DATABASE_URL=… node --experimental-strip-types scripts/efterhalkans-dom.ts [--fran=2026-10-12] [--till=ÅÅÅÅ-MM-DD] [--dom]
// Självtest utan databas: --sjalvtest. Frågorna provas i test/integration.test.ts.
import { readFileSync } from "node:fs";
import { DEFAULT_CONFIG } from "../engine/src/types.ts";
import { andelSe, grindutfall, marginalPe, utfallGolv, utfallTak, type Utfall } from "../publish/marginal.ts";
import { KARANTAN_BROTT, RADVAKT_SQL, brottSql, givarfelSql } from "../publish/snapshot-core.ts";
import { domrad, type Utfall as Domutfall } from "./domrad.ts";
import { FACIT_KM, FUKT_SQL, PUNKT_YTA_C, SENARE_MIN, UTFALLSFONSTER_MIN, natt } from "./uppspelning-facit.ts";

const NARA_BAND_C = 0.5;                                  // #1122, samma som uppspelningens p_band (kontraktsgrinden)
const N_MIN = DEFAULT_CONFIG.efterhalkaRegnH * 60;        // efterhalkans N, motorns eget tal
const RACKVIDD_MIN = N_MIN + UTFALLSFONSTER_MIN;          // #1122: 3 h 30 min
const B1_GOLV = 0.05, B2_TAK = 0.25;                      // KB-B1 och KB-B2 (Ö-B1, Ö-B2)
const C1_NATTER = 30, C1_STATIONER = 20;                  // KB-C1
const C2_TILLFALLEN = 40, C2_FROSTNATTER = 15, C2_LAN = 3, C2_STORST = 0.25;   // KB-C2
const C3_EFTER_MIDNATT = 0.5;                             // KB-C3, räknesättet i #1124
const LUCKA_STATIONER = 3;                                 // ett dygn utan trendrader är en lucka bara när så många stationer visar fallet i väderarkivet
const FRAN = "2026-10-12";                                // natten efter att S3 lades in i bygget (#526)
const DOMEN_OPPNAR = "2027-01-01T00:00:00Z";
const FUNKTION = "efterhalkans_dom.ogonblick";

export type Fyrning = { s: string; t: number; y: number | null; rader: number | null };   // t i sekunder
export type Tillfalle = { s: string; t: number; lan: number | null; ny: boolean };
export type Tider = Map<string, number[]>;
export const tider = (xs: { s: string; t: number }[]): Tider => {
  const ut: Tider = new Map();
  for (const x of xs) { const a = ut.get(x.s); if (a) a.push(x.t); else ut.set(x.s, [x.t]); }
  for (const a of ut.values()) a.sort((p, q) => p - q);
  return ut;
};
/** Första tiden hos stationen i [från, till], eller null. */
export function forst(ix: Tider, s: string, fran: number, till: number): number | null {
  const a = ix.get(s) ?? [];
  let lo = 0, hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < fran) lo = m + 1; else hi = m; }
  return lo < a.length && a[lo] <= till ? a[lo] : null;
}
const TIMME = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", hourCycle: "h23" });
export const timme = (t: number) => Number(TIMME.format(new Date(t * 1000)));

export type Nytta = { tillfallen: number; fangade: number; nettonytt: number; tidsvinst: number; samtidigt: number; baraDagens: number; tysta: number; timmar: number[] };
/** KB-B1 per tillfälle T. Efterhalkan i [T − fönstret, T), som uppspelningens (t, t + fönstret]; dagens regel i [T − fönstret, T + fönstret]. */
export function nytta(tillf: Tillfalle[], regel: Tider, dagens: Tider, fonsterMin = UTFALLSFONSTER_MIN): Nytta {
  const F = fonsterMin * 60, ut: Nytta = { tillfallen: tillf.length, fangade: 0, nettonytt: 0, tidsvinst: 0, samtidigt: 0, baraDagens: 0, tysta: 0, timmar: Array(24).fill(0) };
  for (const x of tillf) {
    const k = forst(regel, x.s, x.t - F, x.t - 0.001), d = forst(dagens, x.s, x.t - F, x.t + F);
    if (k === null) { if (d === null) ut.tysta++; else ut.baraDagens++; continue; }
    ut.fangade++; ut.timmar[timme(x.t)]++;
    if (d === null) ut.nettonytt++; else if (d - k > SENARE_MIN * 60) ut.tidsvinst++; else ut.samtidigt++;
  }
  return ut;
}

/** Episoderna: stationens första ögonblick per natt. */
export function episoder(f: Fyrning[]): Fyrning[] {
  const ut = new Map<string, Fyrning>();
  for (const x of [...f].sort((a, b) => a.t - b.t)) { const k = `${x.s}|${natt(x.t)}`; if (!ut.has(k)) ut.set(k, x); }
  return [...ut.values()];
}
export type Pris = { episoder: number; tillkomna: number; medUtfall: number; follUt: number; nara: number; uteblev: number };
/** KB-B2. `helaNatten` räknar en episod som tillkommen bara om dagens regel teg hela natten (redovisas bredvid). */
export function pris(ep: Fyrning[], dagens: Tider, band = NARA_BAND_C, helaNatten = false): Pris {
  const F = UTFALLSFONSTER_MIN * 60;
  const natter = new Set(helaNatten ? [...dagens].flatMap(([s, a]) => a.map((t: number) => `${s}|${natt(t)}`)) : []);
  const till = ep.filter((x) => (helaNatten ? !natter.has(`${x.s}|${natt(x.t)}`) : forst(dagens, x.s, x.t - F, x.t + F) === null));
  const med = till.filter((x) => (x.rader ?? 0) > 0 && x.y !== null);
  const follUt = med.filter((x) => x.y! <= PUNKT_YTA_C).length, uteblev = med.filter((x) => x.y! > PUNKT_YTA_C + band).length;
  return { episoder: ep.length, tillkomna: till.length, medUtfall: med.length, follUt, nara: med.length - follUt - uteblev, uteblev };
}

export type Matt = { andel: number; se: number; utfall: Utfall };
const matt = (n: number, av: number, dom: (v: number, se: number) => Utfall): Matt => {
  if (!av) return { andel: 0, se: Infinity, utfall: "OAVGJORT" };
  const andel = n / av, se = andelSe(andel, av);
  return { andel, se, utfall: dom(andel, se) };
};
export const b1 = (n: Nytta): Matt => matt(n.nettonytt, n.tillfallen, (v, se) => utfallGolv(v, B1_GOLV, se));
export const b2 = (p: Pris): Matt => matt(p.uteblev, p.medUtfall, (v, se) => utfallTak(v, B2_TAK, se));
/** KB-C3, timfördelningen: de fångade tillfällena ska ligga oftare efter midnatt (00–12) än före. */
export const c3 = (n: Nytta): Matt => matt(n.timmar.slice(0, 12).reduce((a, b) => a + b, 0), n.fangade, (v, se) => utfallGolv(v, C3_EFTER_MIDNATT, se));

export type Underlag = { natter: number; stationer: number; forsta: number; andra: number; tillfallen: number; frostnatter: number; lan: number; storst: number; luckor: Record<string, string[]>; kalla: string[] };
/** Dygnen i följd som spann: "2026-10-12–2026-10-15, 2026-12-13". */
export function spann(dagar: string[]): string {
  const ut: string[][] = [];
  for (const d of [...dagar].sort()) {
    const s = ut.at(-1);
    if (s && Date.parse(d) - Date.parse(s.at(-1)!) === 864e5) s.push(d); else ut.push([d]);
  }
  return ut.map((s) => (s.length > 1 ? `${s[0]}–${s.at(-1)}` : s[0])).join(", ");
}
/** KB-C1, KB-C2 och luckorna: det som ska hålla innan något utfall läses. Tom lista = underlaget räcker. */
export function brister(u: Underlag): string[] {
  const ut: string[] = [];
  for (const [tabell, dagar] of Object.entries(u.luckor)) if (dagar.length) ut.push(`${tabell} saknar ${dagar.length} dygn (${spann(dagar)})`);
  if (u.natter < C1_NATTER) ut.push(`KB-C1 ${u.natter} nätter (krav ${C1_NATTER})`);
  if (u.stationer < C1_STATIONER) ut.push(`KB-C1 ${u.stationer} stationer (krav ${C1_STATIONER})`);
  if (!u.forsta || !u.andra) ut.push("KB-C1 inte i båda halvorna");
  if (u.tillfallen < C2_TILLFALLEN) ut.push(`KB-C2 ${u.tillfallen} tillfällen (krav ${C2_TILLFALLEN})`);
  if (u.frostnatter < C2_FROSTNATTER) ut.push(`KB-C2 ${u.frostnatter} frostnätter (krav ${C2_FROSTNATTER})`);
  if (u.lan < C2_LAN) ut.push(`KB-C2 ${u.lan} län (krav ${C2_LAN})`);
  if (u.storst > C2_STORST) ut.push(`KB-C2 en station bär ${pct(u.storst)} (högst ${pct(C2_STORST)})`);
  return ut;
}
/** Domen. Fysikkontrollen går först: utan KB-C fälls ingen dom, och faller den läser en människa (§8 punkt 3). */
export function domslut(m1: Matt, m2: Matt, m3: Matt): Domutfall {
  if (m3.utfall === "FALLER") return "LÄS";
  if (m3.utfall === "OAVGJORT") return "OAVGJORT";
  return grindutfall([m1.utfall, m2.utfall]);
}
export const domenOppen = (nu: number) => nu >= Date.parse(DOMEN_OPPNAR);

/** Ögonblicken ur uppspelningen: samma funktion som i sql/028 med namnet, returtypen och slutet utbytta, var och en exakt en gång. */
export function ogonblicksvariant(sql028: string): string {
  const start = sql028.indexOf("CREATE OR REPLACE FUNCTION uppspelning_efterhalka("), slut = sql028.indexOf("END $$;", start);
  if (start < 0 || slut < 0) throw new Error("sql/028: hittar inte uppspelning_efterhalka");
  let f = sql028.slice(start, slut + "END $$;".length);
  for (const [fran, till] of [
    [/FUNCTION uppspelning_efterhalka\(/g, `FUNCTION ${FUNKTION}(`],
    [/RETURNS TABLE \(dag date,[\s\S]*?med_olycka int\)/g, "RETURNS TABLE (sid text, t timestamptz, min_efter numeric, rader int)"],
    [/,\n {2}ep AS \(SELECT DISTINCT ON[\s\S]*?ORDER BY a\.d;/g, "\n  SELECT f.sid, f.t, f.min_efter, f.rader FROM f ORDER BY f.sid, f.t;"],
  ] as [RegExp, string][]) {
    const n = (f.match(fran) ?? []).length;
    if (n !== 1) throw new Error(`sql/028: ${fran} står ${n} gånger, väntat en — uppspelningen har ändrats, läs om efterhalkans dom (DECISIONS #1124)`);
    f = f.replace(fran, () => till);
  }
  return f;
}
/** Uppspelningens halkord, lästa ur filen: domen räknar på orden som efterhalkan mäts med, utan modd (DECISIONS #915). */
export function halkorden(sql028: string): string {
  const m = /WHERE (i ~\* '[^']+'\s*OR i ~\* '[^']+')\)\)\)::int AS omk/.exec(sql028);
  if (!m) throw new Error("sql/028: hittar inte halkorden");
  return m[1].replace(/\s+/g, " ");
}
/** Varianten med snö (#1123): snö eller snöblandat regn på en yta över noll. Samma villkor som p_sno i sql/028 (kontraktsgrinden). */
const SNO_SQL = "w.surface_temp_c > 0 AND (w.snow_wateq_mm > 0 OR w.precipitation IN ('snow', 'sleet'))";

type Q = (sql: string, p?: unknown[]) => Promise<any[]>;
export type Indata = {
  efterhalkan: Fyrning[]; medSno: Fyrning[]; dagens: Tider; domen: Tillfalle[]; vida: Tillfalle[]; baraSno: number;
  givarfel: Set<string>; underlag: Underlag; tackning: { timmar: number; alla: number; utanRegn: number };
};
const NATT = (t: string) => `((${t} AT TIME ZONE 'Europe/Stockholm') - interval '12 hours')::date`;
const MIDDAG = (d: string) => `((${d}::date + interval '12 hours') AT TIME ZONE 'Europe/Stockholm')`;

/** Läser in allt domen räknar på, för nätterna [från, till). Utan `utfall` hämtas aldrig lägsta ytan efter fyrningen. */
export async function lasIn(q: Q, fran: string, till: string, utfall: boolean): Promise<Indata> {
  const sql028 = readFileSync(new URL("../sql/028_uppspelning_varianter.sql", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  await q("SET TimeZone = 'UTC'");
  await q("CREATE SCHEMA IF NOT EXISTS efterhalkans_dom");
  await q(ogonblicksvariant(sql028));
  const p = [fran, till];
  const vakt = `w.air_temp_c IS NOT NULL AND w.surface_temp_c >= w.air_temp_c - 12 AND ${RADVAKT_SQL} AND ${brottSql("w", "brott")} < ${KARANTAN_BROTT} AND NOT ${givarfelSql("w")}`;
  for (const t of ["brott", "vata", "par", "tillf", "frostnatt"]) await q(`DROP TABLE IF EXISTS pg_temp.${t}`);
  await q(`CREATE TEMP TABLE brott AS SELECT station_id, sample_time, air_temp_c, surface_temp_c FROM weather_observations
    WHERE air_temp_c IS NOT NULL AND surface_temp_c < air_temp_c - 12`);
  await q("CREATE INDEX ON brott (station_id, sample_time)"); await q("ANALYZE brott");
  await q(`CREATE TEMP TABLE vata AS SELECT w.station_id, w.sample_time AS t, w.surface_temp_c AS y, coalesce(w.rain_sum_mm > 0, false) AS regn,
      (${SNO_SQL} AND ${vakt}) IS TRUE AS sno
    FROM weather_observations w WHERE w.sample_time >= ${MIDDAG("$1")} - interval '1 day' AND w.sample_time < ${MIDDAG("$2")}
      AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0 OR w.precipitation IN ('snow', 'sleet'))`, p);
  await q("DELETE FROM vata WHERE NOT regn AND NOT sno");
  await q("CREATE INDEX ON vata (station_id, t)"); await q("ANALYZE vata");

  // Tillfällena: omklassningarna till halka inom 5 km från en station. `ny` = sträckans förra rad var inte hal.
  await q(`CREATE TEMP TABLE par AS SELECT c.segment_id, wl.station_id, c.county_nos[1] AS lan FROM road_conditions c
    JOIN weather_latest wl ON wl.geom IS NOT NULL AND ST_DWithin(c.geom::geography, wl.geom::geography, ${FACIT_KM} * 1000) WHERE c.geom IS NOT NULL`);
  const inom = (slag: string) => `EXISTS (SELECT 1 FROM vata v WHERE v.station_id = p.station_id AND ${slag} AND v.t <= f.t AND v.t > f.t - ${RACKVIDD_MIN} * interval '1 minute')`;
  await q(`CREATE TEMP TABLE tillf AS
    WITH hist AS (SELECT segment_id, modified_time AS t, EXISTS (SELECT 1 FROM unnest(condition_info) i WHERE ${halkorden(sql028)}) AS halt
                  FROM road_condition_history WHERE NOT deleted),
      f AS (SELECT *, lag(halt) OVER (PARTITION BY segment_id ORDER BY t) AS fore FROM hist)
    SELECT p.station_id, floor(extract(epoch FROM f.t) / 1800)::bigint AS hink, f.t, p.lan, NOT coalesce(f.fore, false) AS ny,
      ${inom("v.regn")} AS regn, ${inom("v.sno")} AS sno
    FROM f JOIN par p USING (segment_id) WHERE f.halt AND f.t >= ${MIDDAG("$1")} AND f.t < ${MIDDAG("$2")}`, p);
  const tillfallen = async (villkor: string): Promise<Tillfalle[]> => (await q(`SELECT station_id, extract(epoch FROM min(t))::float8 AS t, min(lan) AS lan, bool_or(ny) AS ny
    FROM tillf WHERE ${villkor} GROUP BY station_id, hink`)).map((r) => ({ s: r.station_id, t: Number(r.t), lan: r.lan === null ? null : Number(r.lan), ny: r.ny }));
  const domen = await tillfallen("regn"), vida = await tillfallen("regn OR sno");

  // KB-C1: regn på en yta över +1 °C, och samma station på eller under +1 °C inom räckviddens tid.
  await q(`CREATE TEMP TABLE frostnatt AS SELECT DISTINCT w.station_id, ${NATT("w.sample_time")} AS natt FROM weather_observations w
    WHERE w.sample_time >= ${MIDDAG("$1")} AND w.sample_time < ${MIDDAG("$2")} AND w.surface_temp_c <= ${PUNKT_YTA_C}
      AND EXISTS (SELECT 1 FROM vata r WHERE r.station_id = w.station_id AND r.regn AND r.y > ${PUNKT_YTA_C} AND r.t < w.sample_time
                  AND r.t >= w.sample_time - ${RACKVIDD_MIN} * interval '1 minute') AND ${vakt}`, p);
  const [c] = await q(`SELECT count(DISTINCT natt)::int AS natter, count(DISTINCT station_id)::int AS st, count(DISTINCT natt) FILTER (WHERE natt < m)::int AS forsta,
    count(DISTINCT natt) FILTER (WHERE natt >= m)::int AS andra FROM frostnatt, (SELECT $1::date + ($2::date - $1::date) / 2 AS m) x`, p);
  // Luckorna. Trenden skriver bara fallande ytor mellan +1 och +6 °C, så ett dygn då hela landet är kallare har inga rader och är ingen
  // lucka (13/12 2026: medianytan −4,8 °C, en station över +1). Väderarkivet avgör: finns fallet efterhalkan kräver där, ska det stå i trenden.
  const utan = async (tabell: string, tid: string) => (await q(`SELECT d::date::text AS d FROM generate_series($1::date, $2::date, interval '1 day') d
    WHERE NOT EXISTS (SELECT 1 FROM ${tabell} WHERE ${tid} >= d AND ${tid} < d + interval '1 day')`, p)).map((r) => r.d as string);
  const tomma = await utan("trend_kandidater", "observed_at");
  const medFall = new Set((await q(`SELECT w.sample_time::date::text AS d FROM weather_observations w JOIN unnest($1::date[]) x(dag) ON w.sample_time >= x.dag AND w.sample_time < x.dag + 1
    WHERE w.surface_temp_c BETWEEN ${DEFAULT_CONFIG.efterhalkaYtaMinC} AND ${DEFAULT_CONFIG.efterhalkaYtaMaxC} AND EXISTS (SELECT 1 FROM weather_observations k WHERE k.station_id = w.station_id
      AND k.sample_time BETWEEN w.sample_time - interval '35 minutes' AND w.sample_time - interval '25 minutes' AND k.surface_temp_c - w.surface_temp_c >= ${DEFAULT_CONFIG.efterhalkaFall30C}) AND ${vakt}
    GROUP BY 1 HAVING count(DISTINCT w.station_id) >= ${LUCKA_STATIONER}`, [tomma])).map((r) => r.d as string));
  const luckor = { weather_observations: await utan("weather_observations", "sample_time"), trend_kandidater: tomma.filter((d) => medFall.has(d)) };
  const per = new Map<string, number>();
  for (const x of domen) per.set(x.s, (per.get(x.s) ?? 0) + 1);

  // KB-C4: stationstimmarna med ytan i startbandet, där efterhalkan kunde ha startat.
  const band = `w.surface_temp_c BETWEEN ${DEFAULT_CONFIG.efterhalkaYtaMinC} AND ${DEFAULT_CONFIG.efterhalkaYtaMaxC}`;
  const [k] = await q(`SELECT count(*)::int AS timmar, count(*) FILTER (WHERE alla)::int AS alla, count(*) FILTER (WHERE NOT regn)::int AS utan FROM (
      SELECT bool_or(w.air_temp_c IS NOT NULL AND w.dewpoint_c IS NOT NULL AND w.rain_sum_mm IS NOT NULL) AS alla, bool_or(w.rain_sum_mm IS NOT NULL) AS regn
      FROM weather_observations w WHERE w.sample_time >= ${MIDDAG("$1")} AND w.sample_time < ${MIDDAG("$2")} AND ${band}
      GROUP BY w.station_id, date_trunc('hour', w.sample_time)) x`, p);

  const fyrningar = async (sno: boolean): Promise<Fyrning[]> => (await q(`SELECT sid, extract(epoch FROM t)::float8 AS t, ${utfall ? "min_efter, rader" : "NULL::numeric AS min_efter, NULL::int AS rader"}
    FROM ${FUNKTION}(p_fonster := now() - ${MIDDAG("$1")}, p_sno := ${sno}) WHERE t < ${MIDDAG("$2")}`, p))
    .map((r) => ({ s: r.sid, t: Number(r.t), y: r.min_efter === null ? null : Number(r.min_efter), rader: r.rader === null ? null : Number(r.rader) }));
  const efterhalkan = await fyrningar(false), medSno = await fyrningar(true);

  // Dagens regel vid stationerna som bär en fyrning eller ett tillfälle.
  const stationer = [...new Set([...medSno, ...vida].map((x) => x.s))];
  const dagens = tider((await q(`SELECT w.station_id, extract(epoch FROM w.sample_time)::float8 AS t FROM weather_observations w
    WHERE w.station_id = ANY($3) AND w.sample_time >= ${MIDDAG("$1")} - interval '1 day' AND w.sample_time < ${MIDDAG("$2")} + interval '1 day'
      AND w.surface_temp_c <= ${PUNKT_YTA_C} AND ${FUKT_SQL} AND ${vakt}`, [...p, stationer])).map((r) => ({ s: r.station_id, t: Number(r.t) })));
  const givarfel = new Set((await q("SELECT station_id || '|' || dag::text AS k FROM givarfel_dygn")).map((r) => r.k as string));
  return {
    efterhalkan, medSno, dagens, domen, vida, baraSno: vida.length - domen.length, givarfel,
    underlag: { natter: c.natter, stationer: c.st, forsta: c.forsta, andra: c.andra, tillfallen: domen.length, frostnatter: c.natter,
      lan: new Set(domen.map((x) => x.lan).filter((x) => x !== null)).size, storst: domen.length ? Math.max(...per.values()) / domen.length : 0, luckor, kalla: tomma.filter((d) => !medFall.has(d)) },
    tackning: { timmar: k.timmar, alla: k.alla, utanRegn: k.utan },
  };
}

const pct = (x: number) => `${(100 * x).toFixed(1).replace(".", ",")} %`;
const visa = (m: Matt) => `${pct(m.andel)}${marginalPe(m.se).replace(".", ",")}`;
const antal = (f: Fyrning[]) => `${f.length} ögonblick, ${episoder(f).length} episoder, ${new Set(f.map((x) => x.s)).size} stationer, ${new Set(f.map((x) => natt(x.t))).size} nätter`;

/** Räkningarna på var sin sida. Ingen rad säger hur en fyrning och ett tillfälle hör ihop. */
export function skrivRakningar(d: Indata): string[] {
  const u = d.underlag, t = d.tackning;
  return [
    `KB-C4 täckningen: ${t.timmar} stationstimmar med ytan i startbandet. Alla delar mätte i ${pct(t.timmar ? t.alla / t.timmar : 0)}; regnmängden saknades i ${pct(t.timmar ? t.utanRegn / t.timmar : 0)}, där efterhalkan faller tillbaka på dagens regel.`,
    `KB-C1: ${u.natter} nätter med regn följt av frost (krav ${C1_NATTER}), ${u.stationer} stationer (${C1_STATIONER}), ${u.forsta} och ${u.andra} nätter i halvorna`,
    `KB-C2: ${u.tillfallen} halttillfällen inom räckvidd (krav ${C2_TILLFALLEN}), ${u.frostnatter} frostnätter (${C2_FROSTNATTER}), ${u.lan} län (${C2_LAN}), största stationen ${pct(u.storst)} (högst ${pct(C2_STORST)})`,
    `dygn utan trendrader där vädret inte heller visar fallet (ingen lucka): ${u.kalla.length}${u.kalla.length ? ` (${spann(u.kalla)})` : ""}`,
    `efterhalkans fyrningar: ${antal(d.efterhalkan)}`,
    `med snö: ${antal(d.medSno)}`,
    `halttillfällen i varianten med snö: ${d.vida.length}, varav ${d.baraSno} utanför domens räckvidd därför att nederbörden var snö`,
  ];
}

/** Domens tabell ur indata. Läser utfallet. */
export function skrivDomen(d: Indata): { rader: string[]; utfall: Domutfall; text: string } {
  const ix = tider(d.efterhalkan), ep = episoder(d.efterhalkan);
  const n = nytta(d.domen, ix, d.dagens), p = pris(ep, d.dagens), m1 = b1(n), m2 = b2(p), m3 = c3(n);
  const nyttorad = (namn: string, x: Nytta) => `  ${namn.padEnd(46)} ${String(x.tillfallen).padStart(6)} ${String(x.fangade).padStart(8)} ${String(x.nettonytt).padStart(10)} ${visa(b1(x)).padStart(18)} ${String(x.tidsvinst).padStart(10)}`;
  const prisrad = (namn: string, x: Pris) => `  ${namn.padEnd(46)} ${String(x.episoder).padStart(6)} ${String(x.tillkomna).padStart(10)} ${String(x.medUtfall).padStart(10)} ${String(x.follUt).padStart(8)} ${String(x.nara).padStart(6)} ${String(x.uteblev).padStart(8)} ${visa(b2(x)).padStart(18)}`;
  const nyttohuvud = `  ${"".padEnd(46)} tillf.  fångade  nettonytt              andel  tidsvinst`;
  const prishuvud = `  ${"".padEnd(46)}  epis.  tillkomna med utfall föll ut   nära  uteblev               pris`;
  const friska = ep.filter((x) => !d.givarfel.has(`${x.s}|${new Date(x.t * 1000).toISOString().slice(0, 10)}`));
  const sno = { ix: tider(d.medSno), ep: episoder(d.medSno) };
  const utfall = domslut(m1, m2, m3);
  return {
    utfall, text: `KB-B1 nettonytt ${visa(m1)} mot golvet ${pct(B1_GOLV)}: ${m1.utfall} · KB-B2 priset ${visa(m2)} mot taket ${pct(B2_TAK)}: ${m2.utfall} · KB-C3 ${visa(m3)} efter midnatt: ${m3.utfall}`,
    rader: [
      `KB-B1 · NETTONYTT, golv ${pct(B1_GOLV)} ⇒ ${m1.utfall}`, nyttohuvud, nyttorad("DOMEN: räckvidden i #1122, fönstret 90 min", n),
      nyttorad("bredvid: bara nyss ohalkad sträcka", nytta(d.domen.filter((x) => x.ny), ix, d.dagens)),
      ...[60, 120].map((f) => nyttorad(`bredvid: fönstret ${f} min`, nytta(d.domen, ix, d.dagens, f))),
      `  av ${n.tillfallen}: dagens regel ensam ${n.baraDagens}, ingen av dem ${n.tysta}, båda inom ${SENARE_MIN} min ${n.samtidigt}`, "",
      `KB-B2 · PRISET, tak ${pct(B2_TAK)} ⇒ ${m2.utfall}`, prishuvud, prisrad("DOMEN: tillkommen = dagens regel tyst ±90 min", p),
      prisrad("bredvid: dagens regel tyst hela natten", pris(ep, d.dagens, NARA_BAND_C, true)),
      ...[0.3, 1].map((b) => prisrad(`bredvid: nära-miss-bandet ${String(b).replace(".", ",")} °C`, pris(ep, d.dagens, b))),
      prisrad("bredvid: utan dygn med givarfel", pris(friska, d.dagens)), "",
      `KB-C3 · FYSIKKONTROLLEN, timfördelningen: ${visa(m3)} av de fångade tillfällena ligger efter midnatt (00–12 svensk tid) ⇒ ${m3.utfall}`,
      `  per timme från kl 12: ${Array.from({ length: 24 }, (_, i) => (i + 12) % 24).map((h) => `${h}:${n.timmar[h]}`).join(" ")}`, "",
      "MED SNÖ (DECISIONS #1123) — LÄST, INGEN DOM. Båda reglerna mot den vidare räckvidden.", nyttohuvud,
      nyttorad("efterhalkan som den släpptes", nytta(d.vida, ix, d.dagens)), nyttorad("efterhalkan med snö", nytta(d.vida, sno.ix, d.dagens)),
      prishuvud, prisrad("efterhalkan som den släpptes", p), prisrad("efterhalkan med snö", pris(sno.ep, d.dagens)), "",
      "KB-D: förarsvaren läses inte här. Inga nya har kommit sedan 4/12 (#1041), och frågan står i bedömningen §4.2.",
    ],
  };
}

/** Facit flyttat till andra stationer och ett påhittat utfall: domens räkning i full skala, utan att säga något om vintern. */
export function flyttat(d: Indata): Indata {
  const st = [...new Set([...d.vida, ...d.medSno].map((x) => x.s))].sort();
  const till = new Map(st.map((s, i) => [s, st[(i + Math.floor(st.length / 2)) % st.length]]));
  const t = (xs: Tillfalle[]) => xs.map((x) => ({ ...x, s: till.get(x.s)! }));
  const f = (xs: Fyrning[]) => xs.map((x, i) => ({ ...x, y: 0.5 + ((i * 7) % 20) / 10, rader: 3 }));
  return { ...d, domen: t(d.domen), vida: t(d.vida), efterhalkan: f(d.efterhalkan), medSno: f(d.medSno) };
}

const korsSjalv = !!process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop()!);
if (korsSjalv && process.argv.includes("--sjalvtest")) {
  const lika = (namn: string, fick: unknown, vantat: unknown) => {
    if (JSON.stringify(fick) !== JSON.stringify(vantat)) { console.error(`✗ ${namn}: fick ${JSON.stringify(fick)}, väntat ${JSON.stringify(vantat)}`); process.exit(1); }
  };
  const M = 60, T = Date.UTC(2026, 11, 2, 2, 0) / 1000;   // kl 03 svensk tid
  const tf = (s: string, t = T): Tillfalle => ({ s, t, lan: 1, ny: true });
  const fy = (s: string, min: number, y: number | null = null): Fyrning => ({ s, t: T + min * M, y, rader: y === null ? 0 : 3 });
  // A dagens tyst ⇒ nettonytt. B dagens 31 min senare ⇒ tidsvinst. C dagens 30 min senare ⇒ samtidigt. D bara dagens. E ingen.
  // F efterhalkan 91 min före ⇒ för tidigt. G efterhalkan i samma ögonblick ⇒ ingen förvarning. H 90 min före ⇒ räknas.
  const till = ["A", "B", "C", "D", "E", "F", "G", "H"].map((s) => tf(s));
  const regel = tider([fy("A", -60), fy("B", -60), fy("C", -60), fy("F", -91), fy("G", 0), fy("H", -90)]);
  const dag = tider([{ s: "B", t: T - 29 * M }, { s: "C", t: T - 30 * M }, { s: "D", t: T + 90 * M }, { s: "A", t: T + 91 * M }, { s: "E", t: T - 91 * M }]);
  const n = nytta(till, regel, dag);
  lika("KB-B1 per tillfälle", [n.tillfallen, n.fangade, n.nettonytt, n.tidsvinst, n.samtidigt, n.baraDagens, n.tysta], [8, 4, 2, 1, 1, 1, 3]);
  lika("timmen är svensk tid", n.timmar[3], 4);
  // Episoden är första ögonblicket per natt, middag till middag: 23.30 och 00.30 är en natt.
  const ep = episoder([fy("A", 30, 3), fy("A", -210, 0.9), fy("A", -150, 2)]);
  lika("episoden", ep.map((x) => x.y), [0.9]);
  // Priset: föll ut, exakt på +1, nära, exakt på bandet, uteblev, utan utfall, och en där dagens regel talar 90 min efter (inte tillkommen).
  const pe = [fy("P", 0, 0.2), fy("Q", 0, 1), fy("R", 0, 1.4), fy("S", 0, 1.5), fy("U", 0, 1.6), fy("V", 0), fy("X", 0, 2)];
  const px = pris(pe, tider([{ s: "X", t: T + 90 * M }, { s: "U", t: T + 91 * M }]));
  lika("KB-B2", [px.episoder, px.tillkomna, px.medUtfall, px.follUt, px.nara, px.uteblev], [7, 6, 5, 2, 2, 1]);
  const ph = pris(pe, tider([{ s: "X", t: T + 90 * M }, { s: "U", t: T + 91 * M }]), NARA_BAND_C, true);
  lika("tillkommen mot hela natten", [ph.tillkomna, ph.uteblev], [5, 0]);
  // Domslutet: marginalvakten, fysikkontrollen före golvet, och en fällning räcker.
  const N = (netto: number, av: number, natten = av): Nytta => ({ ...n, tillfallen: av, nettonytt: netto, fangade: natten, timmar: [natten, ...Array(23).fill(0)] });
  const P = (ute: number, av: number): Pris => ({ ...px, medUtfall: av, uteblev: ute });
  const dom = (a: Nytta, b: Pris) => domslut(b1(a), b2(b), c3(a));
  lika("klarar", dom(N(100, 800), P(10, 100)), "KLARAR");
  lika("nettonytt under golvet fäller", dom(N(10, 800), P(10, 100)), "FALLER");
  lika("priset över taket fäller", dom(N(100, 800), P(60, 100)), "FALLER");
  lika("marginalvakten: 5,5 % av 800 är oavgjort", dom(N(44, 800), P(10, 100)), "OAVGJORT");
  lika("inga tillkomna episoder med utfall ⇒ oavgjort", dom(N(100, 800), P(0, 0)), "OAVGJORT");
  lika("träffarna före midnatt ⇒ en människa läser", domslut(b1(N(100, 800)), b2(P(10, 100)), c3({ ...n, fangade: 100, timmar: Array.from({ length: 24 }, (_, h) => (h === 22 ? 90 : h === 3 ? 10 : 0)) })), "LÄS");
  lika("jämnt över dygnet ⇒ oavgjort", domslut(b1(N(10, 800)), b2(P(10, 100)), c3({ ...n, fangade: 100, timmar: Array.from({ length: 24 }, (_, h) => (h === 22 || h === 3 ? 50 : 0)) })), "OAVGJORT");
  const bra: Underlag = { natter: 30, stationer: 20, forsta: 1, andra: 1, tillfallen: 40, frostnatter: 15, lan: 3, storst: 0.25, luckor: { weather_observations: [] }, kalla: [] };
  lika("underlaget på gränsen räcker", brister(bra), []);
  lika("varje krav fäller för sig", [{ natter: 29 }, { stationer: 19 }, { forsta: 0 }, { andra: 0 }, { tillfallen: 39 }, { frostnatter: 14 }, { lan: 2 }, { storst: 0.26 }, { luckor: { trend_kandidater: ["2026-12-13"] } }]
    .map((x) => brister({ ...bra, ...x }).length), Array(9).fill(1));
  lika("dygnen som spann", spann(["2026-12-13", "2026-10-31", "2026-11-01", "2026-11-02"]), "2026-10-31–2026-11-02, 2026-12-13");
  lika("domen öppnar 1/1 2027", [Date.UTC(2026, 11, 31, 23, 59), Date.UTC(2027, 0, 1)].map(domenOppen), [false, true]);
  // Härledningen ur sql/028, och räkningarna utan domen.
  const sql028 = readFileSync(new URL("../sql/028_uppspelning_varianter.sql", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const f = ogonblicksvariant(sql028);
  lika("ögonblicksvarianten", [f.includes(`FUNCTION ${FUNKTION}(`), f.includes("p_sno boolean DEFAULT false"), f.includes("DISTINCT ON"), f.endsWith("END $$;")], [true, true, false, true]);
  lika("halkorden är uppspelningens, utan modd", [halkorden(sql028).includes("halkrisk"), halkorden(sql028).includes("modd"), halkorden(sql028).includes("(snö|frost)")], [true, false, true]);
  let kastade = false; try { ogonblicksvariant(sql028.replace("ep AS (SELECT DISTINCT ON", "ep AS (SELECT DISTINCT  ON")); } catch { kastade = true; }
  lika("en ändrad uppspelning fäller härledningen", kastade, true);
  const d: Indata = { efterhalkan: pe, medSno: pe, dagens: dag, domen: till, vida: till, baraSno: 0, givarfel: new Set(), underlag: bra, tackning: { timmar: 4, alla: 3, utanRegn: 1 } };
  lika("räkningarna nämner inget utfall", /nettonytt|fångade|uteblev|föll ut|pris/i.test(skrivRakningar(d).join("\n")), false);
  const g = skrivDomen(flyttat(d));
  lika("domens tabell går att skriva", [g.rader.some((r) => r.includes("LÄST, INGEN DOM")), g.text.includes("KB-B1")], [true, true]);
  console.log("✓ självtest: KB-B1 och KB-B2 per fall och gräns, episoden, fysikkontrollen, underlaget, domslutet, spärren och härledningen ur sql/028");
  process.exit(0);
}

if (korsSjalv) {
  const url = process.env.DATABASE_URL;
  if (!url) { console.error("DATABASE_URL not set"); process.exit(1); }
  if (!/localhost|127\.0\.0\.1/.test(url)) { console.error("DATABASE_URL ska vara den tillfälliga databasen på localhost: driften bär bara fjorton dygn av trenden"); process.exit(1); }
  const arg = (n: string) => { const v = process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3); if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { console.error(`ogiltigt datum: --${n}=${v}`); process.exit(1); } return v; };
  const DOM = process.argv.includes("--dom");
  if (DOM && !domenOppen(Date.now())) { console.error(`SPÄRRAD: utfallet läses inte före ${DOMEN_OPPNAR.slice(0, 10)} (fristen januari-domar).`); process.exit(1); }
  const pg = (await import("pg")).default;
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  const q: Q = async (sql, p = []) => (await db.query(sql, p)).rows as any[];
  await q("SET statement_timeout = '1800s'");
  const fran = arg("fran") ?? FRAN, till = arg("till") ?? (await q(`SELECT ${NATT("now()")}::text AS d`))[0].d as string;
  console.log(`EFTERHALKANS DOM, KB-B (kort #722, DECISIONS #1122–#1124): nätterna ${fran} till och med natten före ${till}, ${DOM ? "DOMLÄGE" : "SPÄRRAD: bara räkningar, inget utfall läst"}\n`);
  let t0 = Date.now();
  const d = await lasIn(q, fran, till, DOM);
  await db.end();
  console.log(skrivRakningar(d).join("\n"));
  console.log(`\ninläsningen tog ${Math.round((Date.now() - t0) / 1000)} s`);
  const b = brister(d.underlag);
  if (!DOM) {
    t0 = Date.now();
    const prov = skrivDomen(flyttat(d));
    console.log(`domens räkning provkörd på facit flyttat till andra stationer: ${prov.rader.length} rader på ${((Date.now() - t0) / 1000).toFixed(1)} s. Talen betyder inget och skrivs inte ut.`);
    const oppen = domenOppen(Date.now());
    domrad("KB-B", b.length || !oppen ? "SPÄRRAD" : "LÄS", b.length ? `underlaget räcker inte: ${b.join("; ")}` : oppen ? "underlaget räcker — kör domläget på Bengts ord" : `underlaget räcker; utfallet läses tidigast ${DOMEN_OPPNAR.slice(0, 10)}`);
    process.exit(0);
  }
  if (b.length) {
    console.log("\n⊘ OAVGJORT — underlaget räcker inte, och inget utfall skrivs ut (KB-C).");
    domrad("KB-B", "OAVGJORT", b.join("; "));
    process.exit(0);
  }
  const dom = skrivDomen(d);
  console.log(`\n${"─".repeat(100)}\n${dom.rader.join("\n")}\n`);
  console.log("KLARAR eller OAVGJORT: efterhalkan fortsätter oförändrad till mars. FALLER: grenen tas bort (§7). LÄS: fysikkontrollen höll inte, och domslutet är Bengts och Axels (§8 punkt 3).");
  domrad("KB-B", dom.utfall, dom.text);
}
