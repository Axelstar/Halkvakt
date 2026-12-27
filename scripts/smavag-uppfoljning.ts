// SMÅVÄGSRÖSTENS UPPFÖLJNING MOT VERKLIGA DATA (DECISIONS #883, kort #662; Bengt 16/11: "bygg uppföljningen på alla fyra delar och
// implementera ett system som följer upp och rapporterar hur systemet förhåller sig till verkliga data").
// Varje dag 13.36 UTC, när P-II:s dygnsfil finns, skriver flödet kuvos-smavag-uppfoljning.yml en dygnsrapport för förra dygnet (kort
// #685: före 2/12 gick det 08.36, före filen, och ingen rapport bar driftkontrollen). Den här filen läser de tre delar som bor
// i databasen och sätter ihop rapporten:
//   räknaren     småvägsbeskeden i riktiga appar, per app och version, mot vaktpassen (app_raknare, svenskt dygn). Avbrottskontrollen
//                prövar bara skuggans påhittade resor vid taket 30 minuter och 20 km; här syns vad varje appversion faktiskt sa;
//   facitsvaren  testarnas Stämde och Stämde inte på småvägsrösten (driver_facit, alert_id smv:…, utan provsvaren);
//   olyckorna    olyckorna vid en småvägspunkt (olycksfacit med lagret smavag, sql/110): vad regeln sa vid starten och klassningen,
//                och andelen som började i halkaläge mot andelen av punkt-timmarna i halkaläge (ur radarkollen).
// Två delar räknas i det privata repot och läggs in som de är: radarkollen (prognosens nederbörd mot radarn) och driftkontrollen
// (röstens regel mot stationernas mätning, spärrad tills förregistreringens post är signerad).
// Allt räknat går bara till den privata hinken (#768, #498): uppfoljning_<dygn>.json och uppfoljning_<dygn>.md. Loggen säger bara
// vilka delar som är klara, och driftkontrollens ord per region.
//   node --experimental-strip-types scripts/smavag-uppfoljning.ts --sjalvtest
//   node --experimental-strip-types scripts/smavag-uppfoljning.ts db <dygn> <db.json>            DATABASE_URL
//   node --experimental-strip-types scripts/smavag-uppfoljning.ts rapport <dygn> <db.json> <radar.json|-> <stationer.json|-> <läge> <ut.json> <ut.md> [tidigare.json …]
//       läge: driftkontrollens läge när filen saknas: sparrad, vantar eller fel. tidigare: de sex föregående dygnens rapporter som finns.
//   node --experimental-strip-types scripts/smavag-uppfoljning.ts radarn <dygn> <ut.json.gz>    DATABASE_URL
//       radarn kring stationerna för ett färdigt UTC-dygn (sql/149, DECISIONS #992), till dygnsfilen som driftkontrollen läser.
//       Utgångskod 3 = dygnet är inte färdigt (väntar).
//   node --experimental-strip-types scripts/smavag-uppfoljning.ts larm <dygn> <status.txt> <rapport.json>
//       vad ärendet om driftkontrollen ska säga, som rader till GITHUB_ENV (kort #685): status.txt har en rad "<dygn> <kod>" per dygn
//       som driftkontrollen försökte räkna i körningen, over_<dygn>.txt i katalogen regionerna över larmgränsen och drift_<dygn>.log
//       driftkontrollens logg, där ordet för ett prov som föll står (halkvakt-kuvos F103).
//   node --experimental-strip-types scripts/smavag-uppfoljning.ts efterhand <status.txt>
//       samma rader för dygn som räknats i efterhand (flödets fält efterhand): varje dygn som inte gick att räkna larmar.
import { readFileSync, writeFileSync, existsSync, renameSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { MIN_RATE_MMH, STATION_RADIE_M } from "../ingest/radar-karna.ts";

export const FONSTER_DYGN = 7;
export const LANGDER = ["under3", "3-15", "15-45", "over45", "okand"] as const;
const BAND = ["under400", "400-800", "800-1200", "1200-3000", "over3000"] as const;
const ORSAKER = ["varnar", "torr", "fryser inte", "ingen timme", "gallrad", "ingen småvägspunkt"] as const;
const KLASSER = ["TYDLIG", "TROLIG", "OKLAR", "INTE", "ej klassad"] as const;
const MED_TIMME = new Set(["varnar", "torr", "fryser inte"]);
const HALKKOPPLAD = new Set(["TYDLIG", "TROLIG"]);

/** Frågorna. $1 är dygnet; fönstret är dygnet och de sex före. Anslutningen står i UTC (kor sätter TimeZone). */
export const SATS = {
  raknaren: `SELECT dag::text AS dag, app, version, handelse, varde, sum(antal)::int AS antal
    FROM app_raknare
    WHERE dag BETWEEN $1::date - 6 AND $1::date
      AND (handelse IN ('vakt_startad', 'resa_slut', 'aktiv_dag')
        OR (handelse IN ('varning', 'varning_ersatt') AND varde LIKE 'smavag%')
        OR (handelse = 'installning' AND varde LIKE 'slippery_segment:%'))
    GROUP BY 1, 2, 3, 4, 5`,
  facit: `SELECT alert_t::date::text AS dag, app, coalesce(version, '') AS version, svar, count(*)::int AS antal
    FROM driver_facit
    WHERE alert_id LIKE 'smv:%' AND NOT prov
      AND alert_t >= ($1::date - 6)::timestamptz AND alert_t < ($1::date + 1)::timestamptz
    GROUP BY 1, 2, 3, 4`,
  olyckor: `SELECT o.start_time::date::text AS dag, o.utfall, coalesce(o.klass, 'ej klassad') AS klass, l.orsak,
      coalesce(l.talar, false) AS talar, count(*)::int AS antal
    FROM olycksfacit o JOIN olycksfacit_lager l ON l.deviation_id = o.deviation_id AND l.lager = 'smavag'
    WHERE o.dubblett_av IS NULL
      AND o.start_time >= ($1::date - 6)::timestamptz AND o.start_time < ($1::date + 1)::timestamptz
    GROUP BY 1, 2, 3, 4, 5`,
  brytarna: `SELECT grupp, pa FROM smavagsbrytare ORDER BY grupp`,
};

/** RADARN VID STATIONERNA (sql/149, DECISIONS #992; halkvakt-kuvos F61 §12): ett UTC-dygns lästa kompositer och stationernas rader, till
 *  dygnsfilen radar_station_<dygn>.json.gz i den privata hinken. Driftkontrollen (det privata repot) läser filerna för fönstret och
 *  prövar att ytan och händelsegränsen är de signerade. $1 är dygnet; anslutningen står i UTC (lasRadarn sätter zonen). */
export const RADARN = {
  kompositer: `SELECT to_char(observed_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS t FROM radar_station_komposit
    WHERE observed_at >= $1::date AND observed_at < $1::date + 1 ORDER BY observed_at`,
  rader: `SELECT station_id AS sid, to_char(observed_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS t, rate_mean_mmh::float8 AS mn,
      rate_max_mmh::float8 AS mx
    FROM radar_station WHERE observed_at >= $1::date AND observed_at < $1::date + 1 ORDER BY observed_at, station_id`,
};
export type RadarnFil = { dygn: string; kalla: "radar_station"; radie_m: number; handelsgrans_mmh: number; kompositer: string[];
  rader: [string, string, number, number][] };

/** Dygnets fil ur databasen. Samma anslutning för båda frågorna, i UTC. */
export async function lasRadarn(q: (s: string, p?: unknown[]) => Promise<{ rows: any[] }>, dygn: string): Promise<RadarnFil> {
  await q("SET TimeZone = 'UTC'");
  const kompositer = (await q(RADARN.kompositer, [dygn])).rows.map((r) => String(r.t));
  const rader = (await q(RADARN.rader, [dygn])).rows.map((r) => [String(r.sid), String(r.t), Number(r.mn), Number(r.mx)] as [string, string, number, number]);
  return { dygn, kalla: "radar_station", radie_m: STATION_RADIE_M, handelsgrans_mmh: MIN_RATE_MMH, kompositer, rader };
}

/** Ett dygn är färdigt när det ligger före dagens UTC-dygn: en fil skrivs bara en gång, så ett pågående dygn får aldrig bli fil. */
export const dygnetFardigt = (dygn: string, nu = new Date()) => dygn < nu.toISOString().slice(0, 10);

export type RaknarRad = { dag: string; app: string; version: string; handelse: string; varde: string; antal: number };
export type FacitRad = { dag: string; app: string; version: string; svar: string; antal: number };
export type OlycksRad = { dag: string; utfall: string; klass: string; orsak: string | null; talar: boolean; antal: number };
export type Db = { dygn: string; brytarna: { grupp: string; pa: boolean }[]; raknaren: RaknarRad[]; facit: FacitRad[]; olyckor: OlycksRad[] };

const kvot = (t: number, n: number): number | null => (n > 0 ? t / n : null);
const noll = <K extends string>(nycklar: readonly K[]) => Object.fromEntries(nycklar.map((k) => [k, 0])) as Record<K, number>;

export type AppTal = { besked: number; band: Record<(typeof BAND)[number], number>; ersatta: number; vaktpass: number;
  resor: Record<(typeof LANGDER)[number], number>; aktiva_dagar: number; halt_vaglag_av: number; halt_vaglag_pa: number;
  besked_per_vaktpass: number | null };

/** Räknarens rader för ett urval dygn, per app och version ("ios 0.4.0"). Okända värden kastar: de ska inte räknas tyst som noll. */
export function raknaren(rader: RaknarRad[], dagar: Set<string>): Record<string, AppTal> {
  const ut: Record<string, AppTal> = {};
  for (const r of rader) {
    if (!dagar.has(r.dag)) continue;
    const a = (ut[`${r.app} ${r.version || "okänd version"}`] ??= { besked: 0, band: noll(BAND), ersatta: 0, vaktpass: 0, resor: noll(LANGDER),
      aktiva_dagar: 0, halt_vaglag_av: 0, halt_vaglag_pa: 0, besked_per_vaktpass: null });
    if (r.handelse === "varning") {
      const b = r.varde.split(":")[1] as (typeof BAND)[number];
      if (!r.varde.startsWith("smavag:") || !(b in a.band)) throw new Error(`räknaren: okänt värde för varning: ${r.varde}`);
      a.besked += r.antal; a.band[b] += r.antal;
    } else if (r.handelse === "varning_ersatt") a.ersatta += r.antal;
    else if (r.handelse === "vakt_startad") a.vaktpass += r.antal;
    else if (r.handelse === "aktiv_dag") a.aktiva_dagar += r.antal;
    else if (r.handelse === "resa_slut") {
      const l = r.varde.split(":")[1] as (typeof LANGDER)[number];
      if (!(l in a.resor)) throw new Error(`räknaren: okänd reslängd: ${r.varde}`);
      a.resor[l] += r.antal;
    } else if (r.handelse === "installning") {
      if (r.varde === "slippery_segment:av") a.halt_vaglag_av += r.antal;
      else if (r.varde === "slippery_segment:pa") a.halt_vaglag_pa += r.antal;
      else throw new Error(`räknaren: okänt värde för installning: ${r.varde}`);
    } else throw new Error(`räknaren: okänd händelse: ${r.handelse}`);
  }
  for (const a of Object.values(ut)) a.besked_per_vaktpass = kvot(a.besked, a.vaktpass);
  return ut;
}

export type FacitTal = { ja: number; nej: number; andel_ja: number | null };
/** Facitsvaren på småvägsrösten för ett urval dygn, per app och version och tillsammans. */
export function facit(rader: FacitRad[], dagar: Set<string>): { alla: FacitTal; per_app: Record<string, FacitTal> } {
  const alla: FacitTal = { ja: 0, nej: 0, andel_ja: null }, per: Record<string, FacitTal> = {};
  for (const r of rader) {
    if (!dagar.has(r.dag)) continue;
    if (r.svar !== "ja" && r.svar !== "nej") throw new Error(`facit: okänt svar: ${r.svar}`);
    const a = (per[`${r.app} ${r.version || "okänd version"}`] ??= { ja: 0, nej: 0, andel_ja: null });
    a[r.svar] += r.antal; alla[r.svar] += r.antal;
  }
  for (const a of [alla, ...Object.values(per)]) a.andel_ja = kvot(a.ja, a.ja + a.nej);
  return { alla, per_app: per };
}

export type OlycksTal = { olyckor: number; vid_punkt: number; med_timme: number; i_halkalage: number; talade: number; otackta_vid_punkt: number;
  halkkopplade: Record<(typeof ORSAKER)[number], number>; per_orsak: Record<(typeof ORSAKER)[number], Record<(typeof KLASSER)[number], number>>;
  andel_i_halkalage: number | null; halkalaget_andel_av_tiden: number | null; overrepresentation: number | null };

/** Olyckorna för ett urval dygn. halkalage: andelen av punkt-timmarna där regeln varnade under samma dygn (radarkollen), eller null.
 *  Överrepresentationen är andelen olyckor som började i halkaläge delad med den andelen: över 1 betyder att olyckorna oftare
 *  började där och när regeln varnade än tiden i halkaläge ensam förklarar. */
export function olyckor(rader: OlycksRad[], dagar: Set<string>, halkalage: number | null): OlycksTal {
  const per = Object.fromEntries(ORSAKER.map((o) => [o, noll(KLASSER)])) as OlycksTal["per_orsak"];
  const t: OlycksTal = { olyckor: 0, vid_punkt: 0, med_timme: 0, i_halkalage: 0, talade: 0, otackta_vid_punkt: 0, halkkopplade: noll(ORSAKER),
    per_orsak: per, andel_i_halkalage: null, halkalaget_andel_av_tiden: halkalage, overrepresentation: null };
  for (const r of rader) {
    if (!dagar.has(r.dag)) continue;
    const o = r.orsak as (typeof ORSAKER)[number], k = r.klass as (typeof KLASSER)[number];
    if (!(o in per) || !(k in per[o])) throw new Error(`olyckorna: okänd orsak eller klass: ${r.orsak}, ${r.klass}`);
    per[o][k] += r.antal; t.olyckor += r.antal;
    if (o !== "ingen småvägspunkt") { t.vid_punkt += r.antal; if (r.utfall === "TYST_OTACKT") t.otackta_vid_punkt += r.antal; }
    if (MED_TIMME.has(o)) t.med_timme += r.antal;
    if (o === "varnar") t.i_halkalage += r.antal;
    if (r.talar) t.talade += r.antal;
    if (HALKKOPPLAD.has(k)) t.halkkopplade[o] += r.antal;
  }
  t.andel_i_halkalage = kvot(t.i_halkalage, t.med_timme);
  t.overrepresentation = t.andel_i_halkalage !== null && halkalage ? t.andel_i_halkalage / halkalage : null;
  return t;
}

/** Dygnet och de sex före som ÅÅÅÅ-MM-DD, äldst först. */
export function fonster(dygn: string): string[] {
  const d0 = Date.parse(`${dygn}T00:00:00Z`);
  return Array.from({ length: FONSTER_DYGN }, (_, i) => new Date(d0 - (FONSTER_DYGN - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}
const dagarFore = (dygn: string, n: number) => new Date(Date.parse(`${dygn}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

type Radar = { dygn: string; timmar_med_underlag: number; regioner: Record<string, { andel_halkalage: number | null; [k: string]: unknown }> };
type Stationer = { dygn: string; utslag: Record<string, string>; [k: string]: unknown };
export type Lage = "sparrad" | "vantar" | "fel";
export type Rapport = { dygn: string; fonster: string[]; niva: string; brytarna: Db["brytarna"];
  raknaren: { dygnet: Record<string, AppTal>; sju_dygn: Record<string, AppTal> };
  facitsvaren: { dygnet: ReturnType<typeof facit>; sju_dygn: ReturnType<typeof facit> };
  olyckorna: { dygnet: OlycksTal; sju_dygn: OlycksTal };
  radarkollen: Radar | null; driftkontrollen: Stationer | { lage: Lage };
  /** Hur många dygn i rad, detta medräknat, driftkontrollen har väntat på P-II:s dygnsfil (kort #685). 0 när den inte väntar. */
  vantar_i_rad: number };

/** Så många dygn i rad som driftkontrollen får vänta innan ärendet går (kort #685). Ett dygn kan vänta när stadsflödet är sent, och
 *  räknas då ikapp nästa dag. Två i rad betyder att uppföljningen går före P-II:s dygnsfil (alla 16 dygnen 15–30/11) eller att en
 *  av dygnets körningar inte är räknad (MET:s 06Z 24–26/12, DECISIONS #1194). Ärendet säger vilket. */
export const VANTAR_LARM = 2;

/** Halkalägets andel av punkt-timmarna över fönstret: dygnens andelar vägda med timmarna med underlag. Null utan något dygn. */
export function halkalagetIFonstret(radar: (Radar | null)[]): number | null {
  let t = 0, n = 0;
  for (const r of radar) {
    const a = r?.regioner?.alla?.andel_halkalage;
    if (r && typeof a === "number" && r.timmar_med_underlag > 0) { t += a * r.timmar_med_underlag; n += r.timmar_med_underlag; }
  }
  return n ? t / n : null;
}

/** Dygnsrapporten. tidigare: de föregående dygnens rapporter som finns (för halkalägets andel över fönstret, och för hur länge
 *  driftkontrollen har väntat). */
export function rapport(db: Db, radar: Radar | null, stationer: Stationer | null, lage: Lage,
                        tidigare: (Pick<Rapport, "dygn" | "radarkollen"> & Partial<Pick<Rapport, "driftkontrollen">>)[]): Rapport {
  const f = fonster(db.dygn), idag = new Set([db.dygn]), sju = new Set(f);
  const radarPerDygn = new Map(tidigare.filter((t) => sju.has(t.dygn) && t.dygn !== db.dygn).map((t) => [t.dygn, t.radarkollen]));
  if (radar) radarPerDygn.set(db.dygn, radar);
  const pa = db.brytarna.some((b) => b.pa);
  // Dygnen före i rad, så långt rapporterna finns och driftkontrollen väntade i dem. Ett dygn utan rapport bryter raden.
  let vantar = !stationer && lage === "vantar" ? 1 : 0;
  for (let i = 1; vantar === i; i++) {
    const t = tidigare.find((x) => x.dygn === dagarFore(db.dygn, i));
    if ((t?.driftkontrollen as { lage?: Lage } | undefined)?.lage === "vantar") vantar++;
  }
  return {
    dygn: db.dygn, fonster: f, brytarna: db.brytarna,
    niva: pa ? "i drift: en brytare är på, och rösten kan ha talat" : "skugga: brytarna är av, och rösten har inte talat för någon förare",
    raknaren: { dygnet: raknaren(db.raknaren, idag), sju_dygn: raknaren(db.raknaren, sju) },
    facitsvaren: { dygnet: facit(db.facit, idag), sju_dygn: facit(db.facit, sju) },
    olyckorna: { dygnet: olyckor(db.olyckor, idag, radar?.regioner?.alla?.andel_halkalage ?? null),
      sju_dygn: olyckor(db.olyckor, sju, halkalagetIFonstret([...radarPerDygn.values()])) },
    radarkollen: radar, driftkontrollen: stationer ?? { lage }, vantar_i_rad: vantar,
  };
}

const ORD: Record<Lage, string> = { sparrad: "spärrad", vantar: "väntar", fel: "fel" };
const REGIONER = ["alla", "norr", "soder"] as const;
const regionOrd = (u: Record<string, string>) => REGIONER.map((k) => `${k === "soder" ? "söder" : k} ${u[k]}`).join(", ");
/** Radarn vid stationerna i driftkontrollens fil (posten 20/11 i det privata repots förregistrering, DECISIONS #992): "spärrad" före
 *  signaturen, "med" när larmet räknas på N3 eller radarn, och null i en fil från före radarn. */
export const radarnLage = (s: any): "spärrad" | "med" | null =>
  !s?.utslag_n3r ? null : REGIONER.every((k) => s.utslag_n3r[k] === "spärrad") ? "spärrad" : "med";
/** Loggens rad: vilka delar som är klara och driftkontrollens ord per region. Inga tal (#768). */
export function loggrad(r: Rapport): string {
  const s = r.driftkontrollen as Stationer & { lage?: Lage };
  const rl = radarnLage(s);
  const drift = !s.utslag ? ORD[s.lage!] + (r.vantar_i_rad >= VANTAR_LARM ? ", flera dygn i rad" : "") : rl === "med" ? `${regionOrd(s.utslag)} (med radarn); utan radarn ${regionOrd(s.utslag_n3 as Record<string, string>)}`
    : `${regionOrd(s.utslag)}${rl ? " (radarn spärrad)" : ""}`;
  return `uppföljningen ${r.dygn}: räknaren klart; facitsvaren klart; olyckorna klart; radarkollen ${r.radarkollen ? "klart" : "saknas"}; driftkontrollen ${drift}`;
}

const pct = (x: number | null | undefined) => (typeof x === "number" && Number.isFinite(x) ? `${(100 * x).toFixed(1).replace(".", ",")} %` : "–");
const tal = (x: number | null | undefined, d = 2) => (typeof x === "number" && Number.isFinite(x) ? x.toFixed(d).replace(".", ",") : "–");

/** Rapporten som text för Bengt och Axel. Går bara till den privata hinken. */
export function markdown(r: Rapport): string {
  const ut: string[] = [`# Småvägsrösten mot verkliga data, ${r.dygn}`, "",
    `Nivå: ${r.niva}. Fönstret är ${r.fonster[0]} till ${r.dygn}. Räknarens dygn är svenskt, de andra UTC.`, ""];
  ut.push("## 1. Räknaren: beskeden i riktiga appar", "", "| App och version | Besked i dygnet | Vaktpass | Besked per vaktpass | Sju dygn: besked | Vaktpass | Per vaktpass | Halt väglag avstängt (sju dygn) |",
    "|:--|--:|--:|--:|--:|--:|--:|--:|");
  const appar = [...new Set([...Object.keys(r.raknaren.sju_dygn), ...Object.keys(r.raknaren.dygnet)])].sort();
  for (const a of appar) {
    const d = r.raknaren.dygnet[a], s = r.raknaren.sju_dygn[a];
    ut.push(`| ${a} | ${d?.besked ?? 0} | ${d?.vaktpass ?? 0} | ${tal(d?.besked_per_vaktpass)} | ${s?.besked ?? 0} | ${s?.vaktpass ?? 0} | ${tal(s?.besked_per_vaktpass)} | ${s?.halt_vaglag_av ?? 0} |`);
  }
  if (!appar.length) ut.push("| inga rader | | | | | | | |");
  const fs = r.facitsvaren.sju_dygn.alla, fd = r.facitsvaren.dygnet.alla;
  ut.push("", "## 2. Facitsvaren på småvägsrösten", "", `Dygnet: ${fd.ja} stämde, ${fd.nej} stämde inte. Sju dygn: ${fs.ja} stämde, ${fs.nej} stämde inte (${pct(fs.andel_ja)} stämde).`, "");
  const o = r.olyckorna.sju_dygn, od = r.olyckorna.dygnet;
  ut.push("## 3. Olyckorna vid en småvägspunkt, sju dygn", "",
    `${o.olyckor} olyckor, ${o.vid_punkt} inom 0,5 km från en småvägspunkt (${o.otackta_vid_punkt} av dem utanför det mätta nätet), ${o.med_timme} med en räknad timme. I dygnet: ${od.vid_punkt} vid en punkt.`, "",
    "| Vad regeln sa vid starten | Olyckor | Varav tydligt eller troligt halkkopplade |", "|:--|--:|--:|");
  for (const k of ORSAKER) ut.push(`| ${k} | ${Object.values(o.per_orsak[k]).reduce((a, b) => a + b, 0)} | ${o.halkkopplade[k]} |`);
  ut.push("", `Började i halkaläge: ${o.i_halkalage} av ${o.med_timme} (${pct(o.andel_i_halkalage)}). Regeln var i halkaläge ${pct(o.halkalaget_andel_av_tiden)} av punkt-timmarna. Överrepresentation: ${tal(o.overrepresentation)}.`,
    "Platsen matchas på avstånd, inte på väg, och klassningen läser en station inom 15 km. Få fall: läs antalen före kvoten.", "");
  ut.push("## 4. Radarkollen: prognosens nederbörd mot radarn, dygnet", "");
  if (!r.radarkollen) ut.push("Inget underlag för dygnet.", "");
  else {
    ut.push(`${r.radarkollen.timmar_med_underlag} timmar med underlag.`, "", "| Region | Halkaläge av punkt-timmarna | Prognosen och radarn | Bara radarn | Bara stationen | Prognosen, radarn torr senaste timmen | Prognosen utan radarrad | N3-fönstret: bekräftad | Motsagd | Okänd | Motsagd av avgjorda |",
      "|:--|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|");
    for (const k of ["alla", "norr", "soder"]) {
      const x = r.radarkollen.regioner[k] as any; if (!x) continue;
      ut.push(`| ${k === "soder" ? "söder" : k} | ${pct(x.andel_halkalage)} | ${x.vackt_av.prognosen_och_radarn} | ${x.vackt_av.bara_radarn} | ${x.vackt_av.bara_stationen ?? 0} | ${x.vackt_av.prognosen_radarn_torr} | ${x.vackt_av.prognosen_utan_radarrad} | ${x.n3_fonstret.bekraftad} | ${x.n3_fonstret.motsagd} | ${x.n3_fonstret.okand} | ${pct(x.n3_fonstret.andel_motsagd_av_avgjorda)} |`);
    }
    ut.push("", "Radarn ser lätt snö dåligt och täcker inte allt. Motsagd betyder att radarn var torr i punktens bit i alla fyra timmarna. Bara stationen: varken prognosen eller radarn, bara stationsfukten (DECISIONS #1079); 0 med brytaren av och i underlag från före den.", "");
  }
  ut.push("## 5. Driftkontrollen: röstens regel mot stationernas mätning", "");
  const s = r.driftkontrollen as any;
  if (!s.utslag) ut.push(s.lage === "sparrad" ? "Spärrad: posten 16/11 i förregistreringen är inte signerad av Bengt och Axel. Ingenting är läst."
    : s.lage === "vantar" ? "Väntar: dygnets fil från P-II finns inte än. Dygnet räknas ikapp i nästa dags körning, och larmet prövar det då."
      + (r.vantar_i_rad >= VANTAR_LARM ? ` Driftkontrollen har väntat ${r.vantar_i_rad} dygn i rad, och Bengt har fått ett ärende som säger vad som saknas (kort #685).` : "")
    : "Fel: driftkontrollen gick inte att räkna. Se flödets logg.", "");
  else {
    const tabell = (kand: string, utslag: Record<string, string>) => {
      ut.push("| Region | Utslag | Sju dygn: regeln sa halka | Stationen hade halka | Träffandel | Falsklarmsandel | Lyft mot fryser | Dygnet: falsklarmsandel |", "|:--|:--|--:|--:|--:|--:|--:|--:|");
      for (const k of REGIONER) {
        const m = s.sju_dygn?.[k]?.[kand], d = s.dygnet?.[k]?.[kand];
        const iv = (q: any) => (q && typeof q.punkt === "number" ? `${pct(q.punkt)} (${pct(q.nedre)}–${pct(q.ovre)})` : "–");
        ut.push(`| ${k === "soder" ? "söder" : k} | ${utslag[k]} | ${m?.sa_giltiga ?? 0} | ${m?.halka_giltiga ?? 0} | ${iv(m?.traffandel)} | ${iv(m?.falsklarmsandel)} | ${tal(m?.lyft?.punkt)} (${tal(m?.lyft?.nedre)}–${tal(m?.lyft?.ovre)}) | ${pct(d?.falsklarmsandel?.punkt)} |`);
      }
    };
    const rl = radarnLage(s);
    if (rl === "med") {
      tabell("smavagsenheten_n3r", s.utslag);
      ut.push("", "Småvägsenheten med röstens hela fukt: strängare N3 ur driftens prognos, eller radarn kring stationen (posten 20/11). Larmet räknas på den.", "", "Utan radarn, bredvid:", "");
    }
    tabell("smavagsenheten", rl === "med" ? s.utslag_n3 : s.utslag);
    ut.push("", "Småvägsenheten, strängare N3 ur driftens prognos, utan radarn. Facit är stationens yta på noll eller kallare och fukt, med ytvattnet. Stationerna står på mätta vägar, inte på småvägarna.", "");
    if (rl === "spärrad") ut.push("Radarn vid stationerna: spärrad tills posten 20/11 i förregistreringen är signerad av Bengt och Axel. Ingen radarfil är läst.", "");
    if (rl === "med") {
      const dygn = Object.entries((s.radarn?.dygn ?? {}) as Record<string, { andel_kvartar?: number }>).sort(([a], [b]) => a.localeCompare(b));
      ut.push(`Radarn vid stationerna, andelen kvartar med en läst komposit: ${dygn.length ? dygn.map(([d, x]) => `${d} ${pct(x.andel_kvartar)}`).join(", ") : "inga dygn"}. En kvart utan komposit är torr i radarn, som för rösten i drift.`, "");
    }
  }
  return ut.join("\n");
}

/** Vad ärendet om driftkontrollen ska säga (kort #685). status: varje dygn som driftkontrollen försökte räkna i körningen, med
 *  utgångskoden (0 räknat, 3 väntar på P-II:s fil, annat: ett prov föll); over: regionerna över larmgränsen per räknat dygn; orsak:
 *  provets ord per dygn som föll, ur loggen. Flödet försöker med dygnet självt och räknar ikapp de två före som saknar sin fil, så ett
 *  dygn som inte gått att räkna när det är två dygn gammalt räknas inte av sig självt: tappat när P-II:s fil saknades, fallet när ett
 *  prov föll. Förut stod båda som en saknad fil, och 5–12/12 2026 föll i stället på en radarrad (halkvakt-kuvos F103). I efterhand
 *  (flödets fält efterhand) larmar varje angivet dygn som inte gick att räkna, och väntan larmar inte. Förut läste ärendet bara dygnet
 *  självt, som alltid väntade, och ett ikapp-räknat dygn över gränsen gav inget. */
export function larmet(dygn: string, status: { dag: string; kod: number }[], over: Record<string, string[]>, vantarIRad: number,
    orsak: Record<string, string> = {}, efterhand = false): { over: string; tappade: string; fallna: string; vantar: boolean } {
  const reg = (x: string) => (x === "soder" ? "söder" : x);
  const overDagar = status.filter((s) => s.kod === 0 && (over[s.dag] ?? []).length > 0).map((s) => s.dag).sort();
  const slut = status.filter((s) => s.kod !== 0 && (efterhand || s.dag === dagarFore(dygn, 2)));
  return {
    over: overDagar.map((d) => `${d}: ${over[d].map(reg).join(", ")}`).join("; "),
    tappade: slut.filter((s) => s.kod === 3).map((s) => s.dag).join(", "),
    fallna: slut.filter((s) => s.kod !== 3).map((s) => `${s.dag}: ${orsak[s.dag] ?? "orsaken står i körningens logg"}`).join("; "),
    vantar: !efterhand && vantarIRad >= VANTAR_LARM,
  };
}

/** Provets ord ur driftkontrollens logg för dygnet: texten efter tankstrecket på raden "ett prov föll" (rosten_drift.py), eller null.
 *  Raden står redan i körningens publika logg och bär bara ord och datum. */
export function provetsOrd(dag: string, logg: string): string | null {
  const start = `driftkontrollen ${dag}: ett prov föll, inget läses — `;
  const rad = logg.split("\n").filter((x) => x.startsWith(start)).pop();
  return rad ? rad.slice(start.length).trim().slice(0, 200) || null : null;
}

function sjalvtest(): number {
  const fel: string[] = [];
  const k = (v: boolean, t: string) => { if (!v) fel.push(t); };
  const D = "2026-11-20";
  k(JSON.stringify(fonster(D)) === JSON.stringify(["2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"]), "fönstret är dygnet och de sex före");
  const rr: RaknarRad[] = [
    { dag: D, app: "ios", version: "0.4.0", handelse: "varning", varde: "smavag:400-800", antal: 6 },
    { dag: D, app: "ios", version: "0.4.0", handelse: "vakt_startad", varde: "sjalv", antal: 3 },
    { dag: "2026-11-19", app: "ios", version: "0.4.0", handelse: "varning", varde: "smavag:under400", antal: 2 },
    { dag: "2026-11-19", app: "ios", version: "0.4.0", handelse: "vakt_startad", varde: "hand", antal: 1 },
    { dag: D, app: "android", version: "0.4.0", handelse: "varning", varde: "smavag:800-1200", antal: 1 },
    { dag: D, app: "android", version: "0.4.0", handelse: "vakt_startad", varde: "sjalv", antal: 4 },
    { dag: D, app: "android", version: "0.4.0", handelse: "resa_slut", varde: "sjalv:15-45:parkerad", antal: 4 },
    { dag: D, app: "android", version: "0.4.0", handelse: "installning", varde: "slippery_segment:av", antal: 1 },
    { dag: D, app: "android", version: "0.4.0", handelse: "varning_ersatt", varde: "smavag", antal: 2 },
    { dag: D, app: "android", version: "0.4.0", handelse: "aktiv_dag", varde: "1-7", antal: 5 },
    { dag: "2026-11-13", app: "ios", version: "0.4.0", handelse: "varning", varde: "smavag:under400", antal: 99 },
  ];
  const dygnet = raknaren(rr, new Set([D])), sju = raknaren(rr, new Set(fonster(D)));
  k(dygnet["ios 0.4.0"].besked === 6 && dygnet["ios 0.4.0"].besked_per_vaktpass === 2, "iPhone i dygnet: sex besked på tre vaktpass");
  k(sju["ios 0.4.0"].besked === 8 && sju["ios 0.4.0"].vaktpass === 4 && sju["ios 0.4.0"].band.under400 === 2, "sju dygn tar med gårdagen men inte dygnet före fönstret");
  const an = dygnet["android 0.4.0"];
  k(an.besked === 1 && an.besked_per_vaktpass === 0.25 && an.resor["15-45"] === 4 && an.halt_vaglag_av === 1 && an.ersatta === 2 && an.aktiva_dagar === 5, "Android: alla händelserna");
  k(raknaren([{ dag: D, app: "ios", version: "", handelse: "vakt_startad", varde: "hand", antal: 1 }], new Set([D]))["ios okänd version"].besked_per_vaktpass === 0, "utan version, och noll besked ger noll per vaktpass");
  for (const [h, v] of [["varning", "smavag:okant"], ["resa_slut", "sjalv:lang:parkerad"], ["installning", "slippery_segment:kanske"], ["annat", ""]]) {
    try { raknaren([{ dag: D, app: "ios", version: "1", handelse: h, varde: v, antal: 1 }], new Set([D])); fel.push(`släppte igenom ${h} ${v}`); } catch { /* väntat */ }
  }
  const ff = facit([{ dag: D, app: "ios", version: "0.4.1", svar: "ja", antal: 3 }, { dag: D, app: "ios", version: "0.4.1", svar: "nej", antal: 1 },
    { dag: "2026-11-01", app: "ios", version: "0.4.1", svar: "nej", antal: 9 }], new Set(fonster(D)));
  k(ff.alla.ja === 3 && ff.alla.nej === 1 && ff.alla.andel_ja === 0.75 && ff.per_app["ios 0.4.1"].ja === 3, "facitsvaren: tre av fyra stämde, dygnet utanför räknas inte");
  k(facit([], new Set([D])).alla.andel_ja === null, "inga svar: ingen andel");
  const oo: OlycksRad[] = [
    { dag: D, utfall: "TYST_OTACKT", klass: "TROLIG", orsak: "varnar", talar: false, antal: 3 },
    { dag: D, utfall: "TYST_TACKT", klass: "OKLAR", orsak: "varnar", talar: false, antal: 1 },
    { dag: D, utfall: "TYST_TACKT", klass: "INTE", orsak: "fryser inte", talar: false, antal: 10 },
    { dag: D, utfall: "TYST_OTACKT", klass: "TROLIG", orsak: "torr", talar: false, antal: 2 },
    { dag: D, utfall: "TYST_TACKT", klass: "ej klassad", orsak: "ingen timme", talar: false, antal: 4 },
    { dag: D, utfall: "TYST_TACKT", klass: "TROLIG", orsak: "ingen småvägspunkt", talar: false, antal: 30 },
    { dag: "2026-11-01", utfall: "VARNADE", klass: "TYDLIG", orsak: "varnar", talar: true, antal: 7 },
  ];
  const ot = olyckor(oo, new Set([D]), 0.125);
  k(ot.olyckor === 50 && ot.vid_punkt === 20 && ot.med_timme === 16 && ot.i_halkalage === 4 && ot.otackta_vid_punkt === 5, `olyckornas antal: ${ot.olyckor}, ${ot.vid_punkt}, ${ot.med_timme}, ${ot.i_halkalage}, ${ot.otackta_vid_punkt}`);
  k(ot.andel_i_halkalage === 0.25 && ot.overrepresentation === 2 && ot.talade === 0, "fyra av sexton i halkaläge mot 12,5 % av tiden: överrepresentation 2");
  k(ot.halkkopplade.varnar === 3 && ot.halkkopplade.torr === 2 && ot.halkkopplade["ingen småvägspunkt"] === 30 && ot.per_orsak["fryser inte"].INTE === 10, "halkkopplade per orsak");
  k(olyckor(oo, new Set([D]), null).overrepresentation === null && olyckor([], new Set([D]), 0.1).andel_i_halkalage === null, "utan halkalägets andel eller utan olyckor: ingen kvot");
  try { olyckor([{ dag: D, utfall: "X", klass: "TROLIG", orsak: "okänd", talar: false, antal: 1 }], new Set([D]), null); fel.push("släppte igenom en okänd orsak"); } catch { /* väntat */ }
  const radar = (dygn: string, andel: number, timmar: number) => ({ dygn, timmar_med_underlag: timmar,
    regioner: Object.fromEntries(["alla", "norr", "soder"].map((x) => [x, { andel_halkalage: andel, vackt_av: { prognosen_och_radarn: 1, bara_radarn: 2, prognosen_radarn_torr: 3, prognosen_utan_radarrad: 4 },
      n3_fonstret: { bekraftad: 5, motsagd: 6, okand: 7, andel_motsagd_av_avgjorda: 0.5 } }])) });
  k(halkalagetIFonstret([radar(D, 0.2, 24), radar("2026-11-19", 0.1, 12), null]) === (0.2 * 24 + 0.1 * 12) / 36, "halkaläget över fönstret vägs med timmarna");
  k(halkalagetIFonstret([null]) === null, "utan radarkoll: null");
  const db: Db = { dygn: D, brytarna: [{ grupp: "N", pa: false }, { grupp: "P1", pa: false }], raknaren: rr, facit: [], olyckor: oo };
  const tidigare = [{ dygn: "2026-11-19", radarkollen: radar("2026-11-19", 0.05, 24) }, { dygn: "2026-11-01", radarkollen: radar("2026-11-01", 0.9, 24) }];
  const r1 = rapport(db, radar(D, 0.125, 24), null, "sparrad", tidigare);
  k(r1.niva.startsWith("skugga") && r1.olyckorna.dygnet.overrepresentation === 2, "rapporten: nivån skugga med brytarna av");
  k(Math.abs(r1.olyckorna.sju_dygn.halkalaget_andel_av_tiden! - (0.125 + 0.05) / 2) < 1e-12, "fönstrets halkaläge tar bara dygnen i fönstret");
  const l1 = loggrad(r1);
  k(l1 === `uppföljningen ${D}: räknaren klart; facitsvaren klart; olyckorna klart; radarkollen klart; driftkontrollen spärrad`, `loggraden: ${l1}`);
  k(!/\d/u.test(l1.replace(D, "")), "loggraden bär inga tal");
  const st = { dygn: D, utslag: { alla: "under", norr: "för få", soder: "över" }, sju_dygn: { soder: { smavagsenheten: { sa_giltiga: 321, halka_giltiga: 100,
    traffandel: { punkt: 0.4, nedre: 0.3, ovre: 0.5 }, falsklarmsandel: { punkt: 0.61, nedre: 0.5, ovre: 0.7 }, lyft: { punkt: 0.9, nedre: 0.8, ovre: 1.1 } } } }, dygnet: {} };
  const r2 = rapport({ ...db, brytarna: [{ grupp: "N", pa: true }, { grupp: "P1", pa: false }] }, null, st, "fel", []);
  k(r2.niva.startsWith("i drift") && loggrad(r2).endsWith("radarkollen saknas; driftkontrollen alla under, norr för få, söder över"), `loggraden med utslag: ${loggrad(r2)}`);
  const md1 = markdown(r1), md2 = markdown(r2);
  k(md1.includes("Spärrad: posten 16/11") && md1.includes("| ios 0.4.0 | 6 | 3 | 2,00 | 8 | 4 | 2,00 | 0 |") && md1.includes("Överrepresentation: "), "texten med spärren och räknarens rad");
  k(md2.includes("| söder | över | 321 | 100 | 40,0 % (30,0 %–50,0 %) | 61,0 % (50,0 %–70,0 %) | 0,90 (0,80–1,10) |") && md2.includes("Inget underlag för dygnet."), "texten med driftkontrollens rad");
  k(markdown(rapport(db, null, null, "vantar", [])).includes("Väntar: dygnets fil från P-II finns inte än."), "texten när dygnets fil väntar");
  // Kort #685: hur länge driftkontrollen har väntat, och ärendet för varje dygn som räknas i körningen, också de ikapp-räknade.
  const v = (dygn: string, x: any) => ({ dygn, radarkollen: null, driftkontrollen: x });
  const rv = rapport(db, null, null, "vantar", [v("2026-11-19", { lage: "vantar" }), v("2026-11-18", { lage: "vantar" }), v("2026-11-17", st)]);
  k(rv.vantar_i_rad === 3, `tre dygn i rad väntar: ${rv.vantar_i_rad}`);
  k(rapport(db, null, null, "vantar", [v("2026-11-18", { lage: "vantar" })]).vantar_i_rad === 1, "ett dygn utan rapport bryter raden");
  k(rapport(db, null, null, "vantar", [v("2026-11-19", st)]).vantar_i_rad === 1 && rapport(db, null, st, "fel", [v("2026-11-19", { lage: "vantar" })]).vantar_i_rad === 0,
    "ett räknat dygn bryter raden, och ett räknat dygn väntar inte");
  k(loggrad(rv).endsWith("driftkontrollen väntar, flera dygn i rad") && !/\d/u.test(loggrad(rv).replace(D, "")), `loggraden när den väntat länge: ${loggrad(rv)}`);
  k(markdown(rv).includes("har väntat 3 dygn i rad") && !markdown(rapport(db, null, null, "vantar", [])).includes("i rad"), "texten säger hur länge, bara när larmet går");
  const L = larmet(D, [{ dag: "2026-11-18", kod: 0 }, { dag: "2026-11-19", kod: 0 }, { dag: D, kod: 3 }], { "2026-11-19": ["norr", "soder"] }, 1);
  k(L.over === "2026-11-19: norr, söder" && L.tappade === "" && !L.vantar, `ett ikapp-dygn över gränsen larmar, fast dygnet självt väntar: ${JSON.stringify(L)}`);
  k(larmet(D, [{ dag: D, kod: 0 }], { [D]: ["alla"] }, 0).over === `${D}: alla`, "dygnet självt över gränsen larmar som förut");
  k(larmet(D, [{ dag: D, kod: 3 }], { "2026-11-19": ["norr"] }, 1).over === "", "en över-fil för ett dygn som inte räknades i körningen larmar inte");
  k(larmet(D, [{ dag: "2026-11-18", kod: 3 }, { dag: "2026-11-19", kod: 3 }, { dag: D, kod: 3 }], {}, 1).tappade === "2026-11-18",
    "dygnet som väntar två dygn senare är tappat, de yngre inte");
  // F103: ett prov som föll är inte en saknad fil. Ärendet säger provets ord, och förut stod det som P-II:s fil (5–12/12 2026).
  const Lf = larmet(D, [{ dag: "2026-11-18", kod: 1 }, { dag: "2026-11-19", kod: 1 }], {}, 0, { "2026-11-18": "radarn 2026-11-18: x" });
  k(Lf.fallna === "2026-11-18: radarn 2026-11-18: x" && Lf.tappade === "", `ett fel två dygn senare är ett fallet dygn, inte ett tappat: ${JSON.stringify(Lf)}`);
  k(larmet(D, [{ dag: "2026-11-18", kod: 1 }], {}, 0).fallna === "2026-11-18: orsaken står i körningens logg", "utan provets ord: loggen");
  k(larmet(D, [], {}, VANTAR_LARM).vantar && !larmet(D, [], {}, VANTAR_LARM - 1).vantar, "väntan larmar från VANTAR_LARM dygn i rad");
  const Le = larmet(D, [{ dag: "2026-11-15", kod: 0 }, { dag: "2026-11-16", kod: 3 }, { dag: "2026-11-17", kod: 1 }], { "2026-11-15": ["norr"] },
    VANTAR_LARM, { "2026-11-17": "y" }, true);
  k(Le.over === "2026-11-15: norr" && Le.tappade === "2026-11-16" && Le.fallna === "2026-11-17: y" && !Le.vantar,
    `i efterhand larmar varje angivet dygn som inte gick att räkna, och väntan inte: ${JSON.stringify(Le)}`);
  const logg = `x\ndriftkontrollen ${D}: ett prov föll, inget läses — radarn ${D}: ett värde utanför spannet\n`;
  k(provetsOrd(D, logg) === `radarn ${D}: ett värde utanför spannet` && provetsOrd("2026-11-18", logg) === null
    && provetsOrd(D, `driftkontrollen ${D}: alla under, norr under, söder under (med radarn)`) === null, "provets ord ur loggen, bara för dygnet");
  // Radarn vid stationerna (DECISIONS #992): före posten 20/11 är radarn spärrad och larmet N3:s; efter den räknas larmet på N3 eller
  // radarn, med N3 bredvid. En fil från före radarn (st ovan) läses som förut.
  const n3 = { alla: "under", norr: "för få", soder: "över" }, alla = (x: string) => ({ alla: x, norr: x, soder: x });
  const mtal = (sa: number) => ({ sa_giltiga: sa, halka_giltiga: 100, traffandel: { punkt: 0.5, nedre: 0.4, ovre: 0.6 },
    falsklarmsandel: { punkt: 0.3, nedre: 0.2, ovre: 0.4 }, lyft: { punkt: 1.5, nedre: 1.2, ovre: 1.8 } });
  const sp = { ...st, utslag: n3, utslag_n3: n3, utslag_n3r: alla("spärrad"), radarn: { lage: "spärrad" } };
  const r3 = rapport(db, null, sp, "fel", []);
  k(radarnLage(st) === null && radarnLage(sp) === "spärrad", "radarns läge: ingen i en äldre fil, spärrad före posten");
  k(loggrad(r3).endsWith("driftkontrollen alla under, norr för få, söder över (radarn spärrad)"), `loggraden med radarn spärrad: ${loggrad(r3)}`);
  const md3 = markdown(r3);
  k(md3.includes("Radarn vid stationerna: spärrad tills posten 20/11") && !md3.includes("hela fukt") && md3.includes("| söder | över | 321 | 100 |"),
    "texten med radarn spärrad: bara N3:s tabell");
  const med = { dygn: D, utslag: { alla: "under", norr: "över", soder: "under" }, utslag_n3: n3, utslag_n3r: { alla: "under", norr: "över", soder: "under" },
    sju_dygn: { norr: { smavagsenheten: mtal(250), smavagsenheten_n3r: mtal(987) } }, dygnet: {},
    radarn: { lage: "klart", dygn: { "2026-11-20": { andel_kvartar: 0.9375 }, "2026-11-19": { andel_kvartar: 0 } } } };
  const r4 = rapport(db, null, med, "fel", []);
  const l4 = loggrad(r4);
  k(radarnLage(med) === "med" && l4.endsWith("driftkontrollen alla under, norr över, söder under (med radarn); utan radarn alla under, norr för få, söder över"),
    `loggraden med radarn: ${l4}`);
  k(!/\d/u.test(l4.replace(D, "")), "loggraden med radarn bär inga tal");
  const md4 = markdown(r4);
  const i987 = md4.indexOf("| norr | över | 987 |"), i250 = md4.indexOf("| norr | för få | 250 |");
  k(i987 > 0 && i250 > i987 && md4.includes("Utan radarn, bredvid:"), "texten med radarn: larmets tabell först och N3:s bredvid");
  k(md4.includes("andelen kvartar med en läst komposit: 2026-11-19 0,0 %, 2026-11-20 93,8 %"), "texten med radarns täckning per dygn");
  k(dygnetFardigt("2026-11-19", new Date("2026-11-20T00:00:00Z")) && !dygnetFardigt("2026-11-20", new Date("2026-11-20T23:59:59Z")),
    "radarns dygnsfil: bara ett dygn före i dag är färdigt");
  if (fel.length) { console.error(`självtestet föll:\n  ${fel.join("\n  ")}`); return 1; }
  console.log("självtestet: klart");
  return 0;
}

/** Databasens tre delar för dygnet och de sex före. q kör en fråga på EN anslutning: dygnens gränser räknas i UTC, inte i sessionens
 *  zon (CLAUDE.md, #439), så zonen sätts här och inte av den som anropar. */
export async function lasDb(q: (s: string, p?: unknown[]) => Promise<{ rows: any[] }>, dygn: string): Promise<Db> {
  await q("SET TimeZone = 'UTC'");
  const las = async <T>(s: string, p: unknown[] = [dygn]) => (await q(s, p)).rows as T[];
  return { dygn, brytarna: await las(SATS.brytarna, []), raknaren: await las(SATS.raknaren), facit: await las(SATS.facit), olyckor: await las(SATS.olyckor) };
}

async function hamta(dygn: string, ut: string): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL saknas");
  const pg = (await import("pg")).default;
  const pool = new pg.Pool({ connectionString: url, max: 1, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });
  try {
    writeFileSync(ut, JSON.stringify(await lasDb((s, p) => pool.query(s, p), dygn)));
    console.log(`uppföljningen ${dygn}: databasens delar lästa`);
  } finally { await pool.end(); }
}

/** Radarns dygnsfil (gzip:ad json), skriven atomiskt: tempfil och sedan namnbyte. */
async function radarn(dygn: string, ut: string): Promise<number> {
  if (!dygnetFardigt(dygn)) { console.log(`radarn vid stationerna ${dygn}: väntar, dygnet är inte färdigt`); return 3; }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL saknas");
  const pg = (await import("pg")).default;
  const pool = new pg.Pool({ connectionString: url, max: 1, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });
  try {
    const f = await lasRadarn((s, p) => pool.query(s, p), dygn);
    writeFileSync(`${ut}.tmp`, gzipSync(JSON.stringify(f))); renameSync(`${ut}.tmp`, ut);
    console.log(`radarn vid stationerna ${dygn}: klart`);
    return 0;
  } finally { await pool.end(); }
}

const lasJson = (f: string) => (f === "-" || !existsSync(f) ? null : JSON.parse(readFileSync(f, "utf8")));

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const a = process.argv.slice(2), dygnOk = /^\d{4}-\d\d-\d\d$/u.test(a[1] ?? "");
  if (a[0] === "--sjalvtest") process.exit(sjalvtest());
  else if (a[0] === "db" && dygnOk && a[2]) hamta(a[1], a[2]).catch((e) => { console.error(`smavag-uppfoljning: ${String(e?.message ?? e).slice(0, 200)}`); process.exit(1); });
  else if (a[0] === "radarn" && dygnOk && a[2]) radarn(a[1], a[2]).then((kod) => process.exit(kod), (e) => { console.error(`smavag-uppfoljning: ${String(e?.message ?? e).slice(0, 200)}`); process.exit(1); });
  else if (a[0] === "rapport" && dygnOk && a.length >= 8 && ["sparrad", "vantar", "fel"].includes(a[5])) {
    const db = lasJson(a[2]) as Db | null;
    if (!db || db.dygn !== a[1]) { console.error("smavag-uppfoljning: databasens del saknas eller gäller ett annat dygn"); process.exit(1); }
    const tidigare = a.slice(8).map(lasJson).filter((x): x is Rapport => !!x && typeof x.dygn === "string");
    const r = rapport(db!, lasJson(a[3]), lasJson(a[4]), a[5] as Lage, tidigare);
    writeFileSync(a[6], JSON.stringify(r)); writeFileSync(a[7], markdown(r));
    console.log(loggrad(r));
  } else if ((a[0] === "larm" && dygnOk && a[2] && a[3]) || (a[0] === "efterhand" && a[1])) {
    const fil = a[0] === "larm" ? a[2] : a[1];
    const status = (existsSync(fil) ? readFileSync(fil, "utf8") : "").split("\n").map((x) => x.trim().split(/\s+/u))
      .filter((x) => /^\d{4}-\d\d-\d\d$/u.test(x[0] ?? "") && /^\d+$/u.test(x[1] ?? "")).map(([dag, kod]) => ({ dag, kod: Number(kod) }));
    const over = Object.fromEntries(status.map((s) => [s.dag, existsSync(`over_${s.dag}.txt`) ? readFileSync(`over_${s.dag}.txt`, "utf8").split(/\s+/u).filter(Boolean) : []]));
    const orsak = Object.fromEntries(status.flatMap((s) => {
      const o = existsSync(`drift_${s.dag}.log`) ? provetsOrd(s.dag, readFileSync(`drift_${s.dag}.log`, "utf8")) : null;
      return o ? [[s.dag, o]] : [];
    }));
    let l: ReturnType<typeof larmet>;
    if (a[0] === "larm") {
      const r = lasJson(a[3]) as Rapport | null;
      if (!r || r.dygn !== a[1]) { console.error("smavag-uppfoljning: rapporten saknas eller gäller ett annat dygn"); process.exit(1); }
      l = larmet(a[1], status, over, r!.vantar_i_rad ?? 0, orsak);
    } else l = larmet(status.at(-1)?.dag ?? "1970-01-01", status, over, 0, orsak, true);
    console.log(`OVER=${l.over}\nTAPPADE=${l.tappade}\nFOLL=${l.fallna}\nVANTAR=${l.vantar ? "ja" : ""}`);
  } else { console.error("--sjalvtest | db <dygn> <db.json> | radarn <dygn> <ut.json.gz> | rapport <dygn> <db.json> <radar.json|-> <stationer.json|-> <sparrad|vantar|fel> <ut.json> <ut.md> [tidigare.json …] | larm <dygn> <status.txt> <rapport.json> | efterhand <status.txt>"); process.exit(2); }
}
