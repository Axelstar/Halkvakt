// FÖRSPRÅNGETS DOM (docs/TROSKLAR-FORSPRANG.md, kort #153 beslut 1, DECISIONS #359, #664, #1144): kan en varning som vilar på en
// mätning sägas tidigare när mätningen säger att faran är allvarligare? Döms i mars 2027. Läser bara, i en READ ONLY-transaktion.
//
//   UNDERLAGSLÄGET  standard. Bara de antal som §5:s blindning tillåter: rader, FS-C1:s enheter, FS-C2:s halkperioder och län, FS-A2:s
//                   sträckor. Frågorna hämtar inte resten: inga basvarningar, sekunder, saknade eller nya varningar lämnar databasen.
//   DOMLÄGET        --dom. Vägras före 1/3 2027 (fristen mars-domar). FS-A1 och FS-B1–B4 skrivs bara för svepvärden där FS-C är uppfyllt.
//
// RÄKNEREGELN ÄR FRYST. R1–R9 står i §5, och FRYST_SHA256 är kontrollsumman av §2–§5. Ändras texten vägrar skriptet, och ci fäller:
// en ändring kräver båda signaturerna (§8) och ett nytt beslut, och efter första lästa andel ändras inget före domen.
// Run: DATABASE_URL=… node --experimental-strip-types scripts/forsprangets-dom.ts [--dom]
// Självtest utan databas: --sjalvtest. Frågorna provas i test/integration.test.ts.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { A1_NIVA2_KODER, FORSPRANG_A_SLAG, FORSPRANG_SVEP_S } from "../engine/src/forsprang.ts";
import { STATION_LAN_SQL } from "../publish/map-core.ts";
import { andelSe } from "../publish/marginal.ts";
import { domrad } from "./domrad.ts";

export const FRYST_SHA256 = "a5da609d73079a8406f73d8c815239978b4fd004550e3caa66c019dc8be9a46f";
const T0 = "2026-10-22T11:12:00Z";                        // §4: första körningen på alla 30 rutter (#674)
const DOMEN_OPPNAR = "2027-03-01T00:00:00Z";
const EPISOD_GLAPP_S = 2 * 3600, PERIOD_GLAPP_S = 2 * 86400, FOLJD_S = 60;       // R1, R7, R8
const A1_MIN = 0.05, A1_MAX = 0.5;                        // FS-A1
const B1_VINST_S = 15, B2_TAK = 0.02, B3_TAK = 0.05, B4_TAK = 0.01;              // FS-B1–B4
const C1_ENHETER = 60, C2_PERIODER = 3, C2_LAN = 3;       // FS-C1, FS-C2

/** §2–§5 i tröskeldokumentet: nivåerna, svepet, populationen, kraven, räkneregeln och blindningen. */
export function fryst(dok: string): string {
  const d = dok.replace(/\r\n/g, "\n"), a = d.indexOf("\n## 2. "), b = d.indexOf("\n## 6. ");
  if (a < 0 || b < a) throw new Error("TROSKLAR-FORSPRANG: hittar inte §2–§5");
  return createHash("sha256").update(d.slice(a, b)).digest("hex");
}

/** En fara som talade i en körning (basen eller varianten), med sin nivå. `rad` är loggradens id, `t` körningens tid i sekunder. */
export type Talade = { rad: number; t: number; rutt: string; svep: number; fara: string; slag: string; niva: number; iVariant: boolean };
export type Underlag = { dygn: { dag: string; rader: number }[]; fore: number; efter: number; kod34: number; talade: Talade[]; lan: Map<string, number> };
export type Varning = { t: number; id: string; kind: string; niva: number | null };
export type Rad = { rad: number; svep: number; bas: Varning[]; variant: Varning[]; nytt: { id: string; kvarKm: number | null }[] };
export type Utfall = { rader: Rad[]; bas: Omit<Talade, "iVariant" | "svep">[] };

/** R1: samma fara på samma rutt med samma nivå, högst 2 h mellan körningarna. Längre glapp eller annan nivå börjar en ny episod. */
export function episoder<X extends { t: number; rutt: string; fara: string; niva: number }>(talade: X[]): X[][] {
  const ut: X[][] = [], ord = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  for (const x of [...talade].sort((a, b) => ord(a.rutt, b.rutt) || ord(a.fara, b.fara) || a.t - b.t)) {
    const f = ut.at(-1)?.at(-1);
    if (f && f.rutt === x.rutt && f.fara === x.fara && f.niva === x.niva && x.t - f.t <= EPISOD_GLAPP_S) ut.at(-1)!.push(x); else ut.push([x]);
  }
  return ut;
}
/** R2: en nivå 2-episod och ett svepvärde, representerad av episodens första körning med värdet. A1 räknas först när FS-A2 är uppfyllt. */
export function enheter(u: Underlag, svep: number): Talade[] {
  return episoder(u.talade).filter((e) => e[0].niva === 2 && (u.kod34 > 0 || e[0].slag !== "slippery_segment"))
    .flatMap((e) => e.find((x) => x.svep === svep) ?? []);
}
const perioderna = (tider: number[]) => [...tider].sort((a, b) => a - b).filter((t, i, a) => !i || t - a[i - 1] > PERIOD_GLAPP_S);
/** R7: först länsperioder (en enhet mer än 2 dygn efter föregående i länet), sedan samma regel på deras starter i hela landet. */
export function halkperioder(e: { t: number; lan: number | undefined }[]): number {
  const per = new Map<number, number[]>();
  for (const x of e) if (x.lan !== undefined) per.set(x.lan, [...(per.get(x.lan) ?? []), x.t]);
  return perioderna([...per.values()].flatMap(perioderna)).length;
}
export type Spridning = { svep: number; a1: number; a2: number; perioder: number; lan: number; utanLan: number; uppfyllt: boolean };
/** FS-C1 och FS-C2 per svepvärde (R5–R7). */
export function fsC(u: Underlag): Spridning[] {
  return FORSPRANG_SVEP_S.map((svep) => {
    const e = enheter(u, svep).filter((x) => x.iVariant).map((x) => ({ ...x, lan: u.lan.get(x.fara) }));
    const a1 = e.filter((x) => x.slag === "slippery_segment").length, perioder = halkperioder(e);
    const lan = new Set(e.flatMap((x) => x.lan ?? [])).size;
    return { svep, a1, a2: e.length - a1, perioder, lan, utanLan: e.filter((x) => x.lan === undefined).length,
      uppfyllt: e.length >= C1_ENHETER && perioder >= C2_PERIODER && lan >= C2_LAN };
  });
}

/** Dygnen i följd med samma antal på en rad. */
function dygnen(d: Underlag["dygn"]): string {
  const ut: { fran: string; till: string; n: number }[] = [];
  for (const x of d) { const s = ut.at(-1); if (s && s.n === x.rader && Date.parse(x.dag) - Date.parse(s.till) === 864e5) s.till = x.dag; else ut.push({ fran: x.dag, till: x.dag, n: x.rader }); }
  return ut.map((s) => `${s.fran}${s.till === s.fran ? "" : `–${s.till}`}: ${s.n}`).join(" · ");
}
/** Underlagslägets hela utskrift. Får bara bära det som §5:s blindning räknar upp. */
export function skrivUnderlag(u: Underlag): string[] {
  return [
    `rader från T0: ${u.efter} · före T0, utanför domen: ${u.fore}`,
    `rader per dygn (UTC): ${dygnen(u.dygn)}`,
    `FS-A2: ${u.kod34} sträckor med väglagskod ${A1_NIVA2_KODER.join(" eller ")} i arkivet (krav 1)`,
    `  svep   FS-C1 (krav ${C1_ENHETER})    A1    A2   halkperioder (krav ${C2_PERIODER})   län (krav ${C2_LAN})   utan län   FS-C`,
    ...fsC(u).map((c) => `  ${c.svep} s ${String(c.a1 + c.a2).padStart(16)} ${String(c.a1).padStart(5)} ${String(c.a2).padStart(5)} ${String(c.perioder).padStart(23)} ${String(c.lan).padStart(14)} ${String(c.utanLan).padStart(10)}   ${c.uppfyllt ? "uppfyllt" : "inte uppfyllt"}`),
  ];
}

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;      // 0,55 − 0,5 är mer än 0,05 i flyttal
export type Andel = { n: number; av: number; p: number; brus: number };
const andel = (n: number, av: number): Andel => { const p = av ? n / av : 0; return { n, av, p: r6(p), brus: 1.96 * andelSe(p, av) }; };
const median = (x: number[]) => { const s = [...x].sort((a, b) => a - b), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const antalPer = (v: Varning[]) => { const ut = new Map<string, number>(); for (const x of v) ut.set(x.id, (ut.get(x.id) ?? 0) + 1); return ut; };
const foljder = (v: Varning[]) => { const t = v.map((x) => x.t).sort((a, b) => a - b); return t.filter((x, i) => i > 0 && x - t[i - 1] <= FOLJD_S).length; };

/** R4: andelen av basens A1- och A2-episoder som har nivå 2. Broarna och efterhalkans betavarning sorteras i frågan. */
export function fsA1(u: Underlag, d: Utfall): Andel {
  const e = episoder(d.bas);
  return andel(e.filter((x) => x[0].niva === 2 && (u.kod34 > 0 || x[0].slag !== "slippery_segment")).length, e.length);
}
export type FsB = { svep: number; korningar: number; skilda: number; par: number; b1: number | null; b2: Andel; olyckor: number; taktBas: Andel; taktVariant: Andel; b3: number; b4: Andel; slut: number; klarar: { b1: boolean; b2: boolean; b3: boolean; b4: boolean } };
/** R3 och R8: FS-B1–B4 för ett svepvärde, på domkörningarna. */
export function fsB(u: Underlag, d: Utfall, svep: number): FsB {
  const e = enheter(u, svep), medEnhet = new Set(e.map((x) => x.rad));
  const niva2 = (r: Rad) => [...r.bas, ...r.variant].some((v) => v.niva === 2);
  const skilda = d.rader.filter((r) => r.svep === svep && !medEnhet.has(r.rad) && !niva2(r) && JSON.stringify(r.bas) !== JSON.stringify(r.variant));
  const enhetsrader = d.rader.filter((r) => medEnhet.has(r.rad)), dom = [...enhetsrader, ...skilda], per = new Map(dom.map((r) => [r.rad, r]));
  if (enhetsrader.length !== medEnhet.size) throw new Error(`svep ${svep}: ${medEnhet.size - enhetsrader.length} domkörningar saknas i utfallet`);
  const forst = (v: Varning[], id: string) => Math.min(...v.filter((x) => x.id === id).map((x) => x.t));
  const vinster = e.map((x) => forst(per.get(x.rad)!.bas, x.fara) - forst(per.get(x.rad)!.variant, x.fara)).filter(Number.isFinite);
  let saknade = 0, olyckor = 0;
  for (const r of dom) {
    const v = antalPer(r.variant);
    for (const [id, n] of antalPer(r.bas)) { const s = Math.max(0, n - (v.get(id) ?? 0)); saknade += s; if (r.bas.find((x) => x.id === id)!.kind === "accident") olyckor += s; }
  }
  const sum = (f: (r: Rad) => number) => dom.reduce((a, r) => a + f(r), 0);
  const slut = sum((r) => r.nytt.filter((x) => x.kvarKm === 0).length);
  const b1 = median(vinster), b2 = andel(saknade, sum((r) => r.bas.length));
  const taktBas = andel(sum((r) => foljder(r.bas)), b2.av), taktVariant = andel(sum((r) => foljder(r.variant)), sum((r) => r.variant.length));
  const b3 = r6(taktVariant.p - taktBas.p), b4 = andel(sum((r) => r.nytt.length) - slut, taktVariant.av - slut);
  return { svep, korningar: dom.length, skilda: skilda.length, par: vinster.length, b1, b2, olyckor, taktBas, taktVariant, b3, b4, slut,
    klarar: { b1: b1 !== null && b1 >= B1_VINST_S, b2: b2.p <= B2_TAK && olyckor === 0, b3: b3 <= B3_TAK, b4: b4.p <= B4_TAK } };
}

const pct = (x: number) => `${(100 * x).toFixed(1).replace(".", ",")} %`;
const visa = (a: Andel) => `${pct(a.p)} ± ${(100 * a.brus).toFixed(1).replace(".", ",")} (${a.n} av ${a.av})`;
const nara = (a: Andel, ...granser: number[]) => (granser.some((g) => Math.abs(a.p - g) < a.brus) ? " · inom bruset" : "");
const ord = (ok: boolean) => (ok ? "klarar" : "FALLER");
const visaB = (b: FsB): string[] => [
  `${b.svep} s · ${b.korningar} domkörningar, varav ${b.skilda} där körningarna skiljer sig utan nivå 2-varning`,
  `  FS-B1 vinsten: median ${b.b1 === null ? "saknas" : `${String(b.b1).replace(".", ",")} s`} på ${b.par} enheter där båda talar (krav ${B1_VINST_S} s) ⇒ ${ord(b.klarar.b1)}`,
  `  FS-B2 undanträngda: ${visa(b.b2)}, ${b.olyckor} olyckor (tak ${pct(B2_TAK)} och noll olyckor) ⇒ ${ord(b.klarar.b2)}${nara(b.b2, B2_TAK)}`,
  `  FS-B3 takten: basen ${visa(b.taktBas)}, varianten ${visa(b.taktVariant)}, ökning ${(100 * b.b3).toFixed(1).replace(".", ",")} procentenheter (tak ${100 * B3_TAK}) ⇒ ${ord(b.klarar.b3)}`,
  `  FS-B4 nya: ${visa(b.b4)} (tak ${pct(B4_TAK)}) ⇒ ${ord(b.klarar.b4)}${nara(b.b4, B4_TAK)} · utanför räkningen: ${b.slut} där basens spår tog slut`,
];
/** Domens tabell. Skriver bara svepvärden där FS-C är uppfyllt; tom när inget är det. */
export function skrivDomen(u: Underlag, d: Utfall): { rader: string[]; text: string } {
  const c = fsC(u), med = c.filter((x) => x.uppfyllt).map((x) => x.svep), utan = c.filter((x) => !x.uppfyllt).map((x) => x.svep);
  if (!med.length) return { rader: [], text: "" };
  const a = fsA1(u, d), aOk = a.p >= A1_MIN && a.p <= A1_MAX, b = med.map((s) => fsB(u, d, s));
  const val = aOk ? b.find((x) => Object.values(x.klarar).every(Boolean))?.svep : undefined;
  const rest = utan.length ? ` · för lite underlag för ${utan.join(" och ")} s` : "";
  return { text: `${val ? `talen klarar grindarna med ${val} s, det kortaste som gör det` : `inget svepvärde med underlag (${med.join(", ")} s) klarar grindarna`}${rest}`,
    rader: [`FS-A1 andelen nivå 2: ${visa(a)} (krav ${pct(A1_MIN)}–${pct(A1_MAX)}) ⇒ ${ord(aOk)}${nara(a, A1_MIN, A1_MAX)}`, ...b.flatMap(visaB),
      "FS-C3: varningar i samma körning hänger ihop, så bruset är snarare för smalt."] };
}

type Q = (sql: string, p?: unknown[]) => Promise<any[]>;
/** Underlaget ur loggen i [från, till). Hämtar bara farorna som någon gång hade nivå 2, aldrig när eller hur ofta de talade. */
export async function lasUnderlag(q: Q, fran: string, till: string): Promise<Underlag> {
  const p = [fran, till];
  const dygn = (await q("SELECT (run_at AT TIME ZONE 'UTC')::date::text AS dag, count(*)::int AS n FROM forsprang_log WHERE run_at >= $1 AND run_at < $2 GROUP BY 1 ORDER BY 1", p)).map((r) => ({ dag: r.dag, rader: r.n }));
  const [f] = await q("SELECT count(*)::int AS n FROM forsprang_log WHERE run_at < $1", [fran]);
  const [k] = await q("SELECT count(DISTINCT segment_id)::int AS n FROM road_condition_history WHERE NOT deleted AND condition_code = ANY($1)", [A1_NIVA2_KODER]);
  const talade = (await q(`
    WITH v AS (SELECT l.id AS rad, l.run_at, l.route, l.svep_s, a->>'id' AS fara, a->>'kind' AS slag, (a->>'niva')::int AS niva, x.variant
               FROM forsprang_log l CROSS JOIN LATERAL (VALUES (l.bas, false), (l.variant, true)) x(lista, variant)
               CROSS JOIN LATERAL jsonb_array_elements(x.lista) a WHERE l.run_at >= $1 AND l.run_at < $2 AND a->>'niva' IN ('1', '2'))
    SELECT rad::float8 AS rad, extract(epoch FROM run_at)::float8 AS t, route, svep_s, fara, min(slag) AS slag, niva, bool_or(variant) AS i_variant
    FROM v JOIN (SELECT DISTINCT route, fara FROM v WHERE niva = 2) tva USING (route, fara) GROUP BY rad, run_at, route, svep_s, fara, niva`, p))
    .map((r) => ({ rad: r.rad, t: r.t, rutt: r.route, svep: r.svep_s, fara: r.fara, slag: r.slag, niva: r.niva, iVariant: r.i_variant }));
  // R6: sträckans eget län, och stationens via närmaste sträcka inom 20 km.
  const lan = new Map<string, number>();
  for (const r of await q("SELECT segment_id, county_nos[1] AS lan FROM road_conditions WHERE 'seg:' || segment_id = ANY($1) AND county_nos[1] IS NOT NULL", [[...new Set(talade.map((x) => x.fara))]])) lan.set(`seg:${r.segment_id}`, Number(r.lan));
  for (const r of await q(STATION_LAN_SQL)) lan.set(`wx:${r.station_id}`, Number(r.lan));
  return { dygn, fore: f.n, efter: dygn.reduce((a, x) => a + x.rader, 0), kod34: k.n, talade, lan };
}
/** Utfallet: raderna med en nivå 2-fara i sin helhet, och basens A1- och A2-varningar i alla rader (R4). Bara i domläget. */
export async function lasUtfall(q: Q, fran: string, till: string): Promise<Utfall> {
  const p = [fran, till];
  const rader = (await q("SELECT id::float8 AS rad, svep_s AS svep, bas, variant, nytt FROM forsprang_log WHERE run_at >= $1 AND run_at < $2 AND niva2 > 0", p)) as Rad[];
  const bas = (await q(`SELECT l.id::float8 AS rad, extract(epoch FROM l.run_at)::float8 AS t, l.route AS rutt, a->>'id' AS fara, min(a->>'kind') AS slag,
      max(CASE WHEN a->>'id' LIKE 'bro:%' THEN 1 ELSE (a->>'niva')::int END) AS niva
    FROM forsprang_log l CROSS JOIN LATERAL jsonb_array_elements(l.bas) a
    WHERE l.run_at >= $1 AND l.run_at < $2 AND a->>'kind' = ANY($3) AND (a->>'beta') IS DISTINCT FROM 'true' GROUP BY l.id, l.run_at, l.route, a->>'id'`, [...p, FORSPRANG_A_SLAG])) as Utfall["bas"];
  return { rader, bas };
}
export const domenOppen = (nu: number) => nu >= Date.parse(DOMEN_OPPNAR);

const korsSjalv = !!process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop()!);
const dok = () => readFileSync(new URL("../docs/TROSKLAR-FORSPRANG.md", import.meta.url), "utf8");

if (korsSjalv && process.argv.includes("--sjalvtest")) {
  const lika = (namn: string, fick: unknown, vantat: unknown) => {
    if (JSON.stringify(fick) !== JSON.stringify(vantat)) { console.error(`✗ ${namn}: fick ${JSON.stringify(fick)}, väntat ${JSON.stringify(vantat)}`); process.exit(1); }
  };
  const T = Date.parse("2027-01-04T00:12:00Z") / 1000, H = 3600, D = 86400;
  lika("räkneregeln är den frysta: §2–§5 i TROSKLAR-FORSPRANG är oförändrad", fryst(dok()), FRYST_SHA256);
  lika("kontrollsumman bryr sig om §5 men inte om §6 eller radsluten", [fryst(dok().replace("**≥ 15 s**", "**≥ 14 s**")) === FRYST_SHA256,
    fryst(dok().replace("## 6. Domslutet", "## 6. Domen")) === FRYST_SHA256, fryst(dok().replace(/\r?\n/g, "\r\n")) === FRYST_SHA256], [false, true, true]);
  lika("domen öppnar 1/3 2027", [domenOppen(Date.parse("2027-02-28T23:59:59Z")), domenOppen(Date.parse("2027-03-01T00:00:00Z"))], [false, true]);

  const tal = (rad: number, t: number, svep: number, fara = "seg:1", niva = 2, iVariant = true, rutt = "r"): Talade =>
    ({ rad, t, rutt, svep, fara, slag: fara.startsWith("seg:") ? "slippery_segment" : "icing_point", niva, iVariant });
  // R1: exakt 2 h hör ihop, en sekund till gör det inte. En körning på nivå 1 emellan bryter episoden, och en annan rutt är en egen.
  lika("R1 episoden", episoder([tal(1, 0, 45), tal(2, 2 * H, 60), tal(3, 4 * H + 1, 90), tal(4, 4 * H + 1800, 45, "seg:1", 1), tal(5, 5 * H, 60), tal(6, 0, 45, "seg:1", 2, true, "s")])
    .map((e) => e.map((x) => x.rad)), [[1, 2], [3], [4], [5], [6]]);
  const u0 = (talade: Talade[], kod34 = 1): Underlag => ({ dygn: [], fore: 0, efter: 0, kod34, talade, lan: new Map() });
  // R2: episodens första körning med värdet, även när en senare körning är den som talade i varianten.
  const r2 = u0([tal(1, 0, 45, "seg:1", 2, false), tal(2, 1800, 60), tal(3, 3600, 90), tal(4, 5400, 45), tal(5, 5400, 45, "seg:2", 1)]);
  lika("R2 räkneenheten", FORSPRANG_SVEP_S.map((s) => enheter(r2, s).map((x) => x.rad)), [[1], [2], [3]]);
  lika("R5 bara enheter där varianten talade", fsC(r2).map((c) => c.a1 + c.a2), [0, 1, 1]);
  lika("FS-A2: utan kod 3 eller 4 i arkivet räknas inte A1:s nivå 2", enheter({ ...r2, kod34: 0 }, 60), []);
  // R7: länets perioder bryts efter mer än 2 dygn, och starterna 0, 5 och 6 dygn blir två perioder i landet. Utan län räknas inte.
  // Sist: ett läns enheter från dag 0 till 4,5 är en länsperiod som startar dag 0, så ett annat läns start dag 6 är en ny period.
  lika("R7 halkperioderna", [halkperioder([{ t: 0, lan: 1 }, { t: 1.9 * D, lan: 1 }, { t: 5 * D, lan: 1 }, { t: 6 * D, lan: 2 }, { t: 20 * D, lan: undefined }]),
    halkperioder([{ t: 0, lan: 1 }, { t: 2 * D, lan: 1 }]), halkperioder([{ t: 0, lan: 1 }, { t: 2 * D + 1, lan: 1 }]),
    halkperioder([0, 1.5, 3, 4.5].map((d, i) => ({ t: d * D, lan: i }))),
    halkperioder([0, 1.5, 3, 4.5, 6].map((d) => ({ t: d * D, lan: d === 6 ? 2 : 1 })))], [2, 1, 2, 1, 2]);

  // En påhittad vinter med känt svar. Svep 45: 60 enheter i tre perioder och tre län. Svep 60: 59 enheter. Svep 90: 60 enheter i två län.
  const v = (t: number, id: string, kind: string, niva: number | null = null): Varning => ({ t, id, kind, niva });
  const vinter = (): { u: Underlag; d: Utfall } => {
    const u: Underlag = { dygn: [{ dag: "2027-01-04", rader: 1440 }, { dag: "2027-01-05", rader: 1440 }, { dag: "2027-01-06", rader: 900 }], fore: 15, efter: 3780, kod34: 7, talade: [], lan: new Map() };
    const d: Utfall = { rader: [], bas: [] };
    for (const [svep, n, antalLan] of [[45, 60, 3], [60, 59, 3], [90, 60, 2]]) for (let i = 0; i < n; i++) {
      const rad = svep * 1000 + i, fara = i % 4 ? `seg:${rad}` : `wx:${rad}`, slag = i % 4 ? "slippery_segment" : "icing_point", t = T + (i % 3) * 3 * D + i;
      u.talade.push({ ...tal(rad, t, svep, fara), slag }); u.lan.set(fara, (i % antalLan) + 1);
      const rest = () => [v(130, `acc:${rad}`, "accident"), v(300, `cam:${rad}`, "camera")];
      d.rader.push({ rad, svep, bas: [v(100, fara, slag, 2), ...rest()], variant: [v(80, fara, slag, 2), ...rest()], nytt: [] });
      d.bas.push({ rad, t, rutt: "r", fara, slag, niva: 2 }, { rad, t, rutt: "r", fara: `seg:n${rad}`, slag: "slippery_segment", niva: 1 }, { rad, t, rutt: "r", fara: `bro:${rad}`, slag: "icing_point", niva: 1 });
    }
    return { u, d };
  };
  const w = vinter();
  lika("FS-C per svepvärde", fsC(w.u).map((c) => [c.a1, c.a2, c.perioder, c.lan, c.utanLan, c.uppfyllt]), [[45, 15, 3, 3, 0, true], [44, 15, 3, 3, 0, false], [45, 15, 3, 2, 0, false]]);
  const utanLan = vinter(); utanLan.u.lan.delete("wx:45000");
  lika("R6 en enhet utan län räknas i FS-C1 och inte i FS-C2", [fsC(utanLan.u)[0].a2, fsC(utanLan.u)[0].utanLan], [15, 1]);
  lika("R4 FS-A1", [fsA1(w.u, w.d).n, fsA1(w.u, w.d).av, fsA1(w.u, w.d).p], [179, 537, 0.333333]);
  const b = fsB(w.u, w.d, 45);
  lika("R8 när inget är undanträngt", [b.korningar, b.skilda, b.par, b.b1, b.b2.n, b.b2.av, b.taktBas.n, b.taktVariant.n, b.b3, b.b4.n, b.b4.av, b.klarar], [60, 0, 60, 20, 0, 180, 60, 60, 0, 0, 180, { b1: true, b2: true, b3: true, b4: true }]);
  lika("domen klarar, och bara svepvärdet med underlag skrivs", [skrivDomen(w.u, w.d).text, skrivDomen(w.u, w.d).rader.some((r) => /^(60|90) s/.test(r))],
    ["talen klarar grindarna med 45 s, det kortaste som gör det · för lite underlag för 60 och 90 s", false]);
  // Varje mått faller för sig, precis över sin gräns.
  const andra = (f: (r: Rad[]) => void) => { const x = vinter(); f(x.d.rader.filter((r) => r.svep === 45)); return fsB(x.u, x.d, 45); };
  const faller = (x: FsB) => Object.entries(x.klarar).flatMap(([k, ok]) => (ok ? [] : [k])).join();
  lika("FS-B1 faller på 14,5 s och klarar 15 s", [14.5, 15].map((s) => faller(andra((r) => r.forEach((x) => { x.variant[0].t = 100 - s; })))), ["b1", ""]);
  lika("FS-B1 räknar den första varningen i var och en", andra((r) => r.forEach((x) => { x.bas.push(v(900, x.bas[0].id, "slippery_segment", 2)); x.variant.push(v(900, x.bas[0].id, "slippery_segment", 2)); })).b1, 20);
  lika("FS-B2 3 av 180 klarar, 4 faller, en olycka faller", [andra((r) => r.slice(0, 3).forEach((x) => x.variant.pop())), andra((r) => r.slice(0, 4).forEach((x) => x.variant.pop())), andra((r) => { r[0].variant.splice(1, 1); })]
    .map((x) => [x.b2.n, x.olyckor, faller(x)]), [[3, 0, ""], [4, 0, "b2"], [1, 1, "b2"]]);
  lika("FS-B2 räknar per fara: en ny varning väger inte upp en saknad", andra((r) => { r[0].variant[2] = v(300, "cam:annan", "camera"); r[0].nytt.push({ id: "cam:annan", kvarKm: 4 }); }).b2.n, 1);
  lika("FS-B3 nio fler följder av 180 är 5,0 procentenheter och klarar, tio faller", [9, 10].map((n) => faller(andra((r) => r.slice(0, n).forEach((x) => { x.variant[2].t = 190; })))), ["", "b3"]);
  lika("FS-B4 spårets slut står utanför, en ny av 181 klarar och två faller", [andra((r) => { r[0].variant.push(v(900, "seg:ny", "slippery_segment", 1)); r[0].nytt.push({ id: "seg:ny", kvarKm: 0 }); }),
    ...[1, 2].map((n) => andra((r) => r.slice(0, n).forEach((x) => { x.variant.push(v(900, "seg:ny", "slippery_segment", 1)); x.nytt.push({ id: "seg:ny", kvarKm: 2 }); })))].map((x) => [x.b4.n, x.b4.av, x.slut, faller(x)]), [[0, 180, 1, ""], [1, 181, 0, ""], [2, 182, 0, "b4"]]);
  // R3: en rad utan nivå 2-varning räknas bara när körningarna skiljer sig; en senare körning i samma episod räknas aldrig.
  const r3 = vinter(), ny = (rad: number, bas: Varning[], variant: Varning[]) => r3.d.rader.push({ rad, svep: 45, bas, variant, nytt: [] });
  ny(1, [v(10, "cam:x", "camera")], [v(10, "cam:x", "camera")]); ny(2, [v(10, "cam:x", "camera")], []); ny(3, [v(10, "seg:45001", "slippery_segment", 2)], []);
  r3.u.talade.push({ ...tal(3, T + 3 * D + 1 + 1800, 45, "seg:45001"), iVariant: false });
  lika("R3 domkörningarna", [fsB(r3.u, r3.d, 45).korningar, fsB(r3.u, r3.d, 45).skilda, fsB(r3.u, r3.d, 45).b2.n], [61, 1, 1]);
  // Spärren: utan underlag skrivs ingenting, och underlagslägets utskrift bär bara det som §5 tillåter.
  lika("ingen dom utan underlag", skrivDomen({ ...w.u, lan: new Map() }, w.d), { rader: [], text: "" });
  lika("underlagsläget skriver inga andelar, sekunder eller utfall", /%|median|undanträngd|saknade|nya|följd|takt|vinst|yttrande|nivå 1|basen|domkörning|episod/i.test(skrivUnderlag(w.u).join("\n")), false);
  lika("underlagsläget skriver antalen", [skrivUnderlag(w.u)[1], skrivUnderlag(w.u)[4].trim().split(/\s{2,}/)], ["rader per dygn (UTC): 2027-01-04–2027-01-05: 1440 · 2027-01-06: 900", ["45 s", "60", "45", "15", "3", "3", "0", "uppfyllt"]]);
  console.log("✓ självtest: räkneregeln är den frysta, R1–R8 per fall och gräns, FS-C per svepvärde, valregeln, spärren och underlagslägets utskrift");
  process.exit(0);
}

if (korsSjalv) {
  if (fryst(dok()) !== FRYST_SHA256) { console.error("VÄGRAR: §2–§5 i TROSKLAR-FORSPRANG är inte den frysta texten (DECISIONS #1144). En ändring kräver båda signaturerna och ett nytt beslut."); process.exit(1); }
  const DOM = process.argv.includes("--dom"), oppen = domenOppen(Date.now());
  if (DOM && !oppen) { console.error(`SPÄRRAD: utfallet läses inte före ${DOMEN_OPPNAR.slice(0, 10)} (fristen mars-domar).`); process.exit(1); }
  const url = process.env.DATABASE_URL;
  if (!url) { console.error("DATABASE_URL not set"); process.exit(1); }
  const pg = (await import("pg")).default;
  const db = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false } });
  await db.connect();
  const q: Q = async (sql, p = []) => (await db.query(sql, p)).rows as any[];
  await q("BEGIN READ ONLY");
  await q("SET LOCAL statement_timeout = '300s'"); await q("SET LOCAL TimeZone = 'UTC'");
  const till = new Date().toISOString(), t0 = Date.now();
  console.log(`FÖRSPRÅNGETS DOM (TROSKLAR-FORSPRANG, DECISIONS #664, #1144): ${T0} till ${till}, ${DOM ? "DOMLÄGE" : "UNDERLAGSLÄGE: bara antal, inget utfall läst"}`);
  console.log(`räkneregeln: §2–§5, sha256 ${FRYST_SHA256}\n`);
  const u = await lasUnderlag(q, T0, till);
  console.log(`${skrivUnderlag(u).join("\n")}\n`);
  const c = fsC(u), med = c.filter((x) => x.uppfyllt), antal = c.map((x) => `${x.svep} s: ${x.a1 + x.a2} enheter, ${x.perioder} halkperioder, ${x.lan} län`).join("; ");
  if (!DOM) {
    domrad("Försprånget", oppen && med.length ? "LÄS" : "SPÄRRAD", `${antal}. ${med.length ? `Underlaget räcker för ${med.map((x) => x.svep).join(", ")} s` : "Underlaget räcker inte för något svepvärde"}${oppen ? "" : `; utfallet läses tidigast ${DOMEN_OPPNAR.slice(0, 10)}`}`);
  } else {
    const dom = med.length ? skrivDomen(u, await lasUtfall(q, T0, till)) : null;
    if (dom) {
      console.log(dom.rader.join("\n"));
      const uf = await lasUnderlag(q, "2026-01-01T00:00:00Z", T0), df = await lasUtfall(q, "2026-01-01T00:00:00Z", T0);
      console.log(`\nFÖRE T0 (§4), ${uf.efter} rader med samma regel, utanför domen:\n${FORSPRANG_SVEP_S.map((s) => fsB(uf, df, s)).map((x) => `  ${x.svep} s: ${x.korningar} domkörningar, vinsten median ${x.b1 ?? "–"} s på ${x.par}, undanträngda ${x.b2.n} av ${x.b2.av}, nya ${x.b4.n} av ${x.b4.av}`).join("\n")}\n`);
    } else console.log("⊘ FÖR LITE UNDERLAG: ingen andel skrivs ut, och skuggan fortsätter en vinter till (§6).");
    domrad("Försprånget", dom ? "LÄS" : "OAVGJORT", dom ? `${dom.text}. Axel fäller domslutet mot Bengts mätning (§6)` : `för lite underlag. ${antal}`);
  }
  await q("ROLLBACK");
  await db.end();
  console.log(`läsningen tog ${Math.round((Date.now() - t0) / 1000)} s`);
}
