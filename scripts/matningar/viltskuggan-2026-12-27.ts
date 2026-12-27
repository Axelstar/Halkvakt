// VILTRÖSTENS TYSTA PROV — grind V-A i docs/TROSKLAR-VILT.md §7 (kort #689, DECISIONS #1190; Bengt 27/12: "Ja, bygg det tysta provet").
//
// Skuggans rutter körs på de lägesfiler som gällde i drift, sparade i kartrepots historik var tionde minut. Varje resa körs två gånger
// med motorn i engine/src: utan viltsträckorna och med dem. Ingen hör något, inget skrivs i databasen och inget publiceras.
// Regeln är kartan gånger klockan, så en körning i efterhand på en sparad lägesfil ger samma utfall som en löpande skugga hade gett den
// timmen (#1023). Nivån är därför SPARADE LÄGEN: riktiga lägesfiler, räknade i efterhand.
//
// LÄSREGLERNA, skrivna innan den fulla körningen gjordes. Gränserna är §7:s och ändras inte här.
//   Rutterna   skuggans 20 huvudrutter längs vägnätet (data/favoritprov/rutter-osrm.json), åt båda hållen, 80 km/h, ett läge var 5:e
//              sekund, som skuggmotorn. De 10 C-rutterna körs också: de räknas i (b), (c) och (d), men taktens median är huvudrutternas.
//   Lägena     den första lägesfilen i var femte UTC-timme i perioden, så att resorna börjar på dygnets alla timmar inom fem dygn.
//              Resan börjar när filen skrevs, och filen står stilla under resan, som i skuggmotorn. Alla slag som appen har är med:
//              också kandidaten och småvägsrösten.
//   (a) takten rop per 100 km som körs med solen nere, per rutt med båda hållen ihop; medianen av de 20 huvudrutterna. Högst 5.
//              Den räknades en gång i förväg, för en enda kväll: 3,6. Därför valdes den population som ger det högsta talet.
//   (b) andra  varje annan varning ska vara densamma i båda körningarna: tid, fara, slag, avstånd och ord. Högst 0 skillnader.
//   (c) talet  kilometertalet i de sagda orden mot vägen som är kvar: rutten från bilen till sträckans slut, mätt på ruttens egen linje
//              (OpenStreetMap), inte på sträckfilen. Högst 1 km fel i minst 95 % av ropen. Lämnar rutten sträckan före slutet finns
//              inget oberoende facit, och ropet redovisas för sig; är de fler än hälften av ropen är (c) OAVGJORD.
//   (d) dagen  rop där solen är uppe enligt en annan formel (Spencer 1971) än motorns, med 0,4 graders tolerans, så mycket som de
//              två formlerna skiljer sig som mest under ett år (mätt på formlerna, inte på ropen); och
//       vägen  rop där den sagda vägen inte är vägen bilen kör på. Facit är Trafikverkets hela vägnät: vägnumret på den länk som ligger
//              närmast och går åt samma håll, det vanligaste inom 500 m längs rutten. Högst 0.
//
// ANDRA LÄSNINGEN (DECISIONS #1197, 27/12). Den första föll på vägen. Rättelsen ligger i motorn och i sträckfilen: vägarna intill
// sträckorna, 500 m följd och 1,5 km kvar. Läsreglerna, gränserna, rutterna och lägesfilerna ovan är desamma i båda läsningarna.
//
// Kör i delar samtidigt och läs sedan ihop dem:
//   node --experimental-strip-types scripts/matningar/viltskuggan-2026-12-27.ts --karta <halkvakt-karta> --strackor <viltstrackor.json>
//        --vagnat <vilt-strackor_2020-2024.json> --fran 2026-12-13 --till 2026-12-26 --del 0/4 --ut del0.json
//   node --experimental-strip-types scripts/matningar/viltskuggan-2026-12-27.ts --las del0.json del1.json del2.json del3.json
// Sträckfilen byggs av scripts/viltrosten-fil.ts och vägnätet av scripts/vilt-strackfil.ts, båda ur Trafikverkets karta (CC0).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { AlertEngine } from "../../engine/src/engine.ts";
import { angDiffDeg, bearingDeg, distToSegmentM, haversineM, type LonLat } from "../../engine/src/geo.ts";
import { smavagHazards } from "../../engine/src/smavagfil.ts";
import { snapshotToHazards } from "../../engine/src/snapshot.ts";
import { solhojdDeg } from "../../engine/src/sol.ts";
import type { Alert, Fix, Hazard, ViltstrackaHazard } from "../../engine/src/types.ts";
import { viltstrackHazards } from "../../engine/src/viltstrackfil.ts";
import { korLangs } from "../../publish/synk-core.ts";
import { domrad } from "../domrad.ts";
import { lasRutterOsrm } from "../favoritprov-synk.ts";

type P = [number, number];
export const GRANS = { taktPer100: 5, andradeAndra: 0, kmFelM: 1000, kmAndel: 0.95, dagEllerFelVag: 0, utanFacitAndel: 0.5 } as const;
const HORISONT = -0.833, SOLTOL = 0.4, VAG_M = 60, VAG_GRADER = 30, VAG_FONSTER = 5 /* lägen åt varje håll, 555 m */, SLUT_M = 200, VAR_TIMME = 5;

export interface Rop { sek: number; id: string; vag: string; km: number; verkligM: number | null; facitVag: string; sol: number }
export interface Resa { rutt: string; hall: 0 | 1; start: number; morkM: number; ljusM: number; rop: Rop[]; andra: Record<string, number>; skillnader: string[] }

// ── Facit ─────────────────────────────────────────────────────────────────
/** Solens höjd enligt Spencer (1971), en annan serie än motorns. Grader, god till några tiondelar. */
export function spencerDeg(utcS: number, lon: number, lat: number): number {
  const d = new Date(utcS * 1000), nyar = Date.UTC(d.getUTCFullYear(), 0, 1) / 1000, R = Math.PI / 180;
  const g = (2 * Math.PI * ((utcS - nyar) / 86_400 - 0.5)) / 365;
  const dek = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tidMin = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const h = ((((utcS % 86_400) / 60 + tidMin + 4 * lon) / 4) - 180) * R;
  return Math.asin(Math.sin(lat * R) * Math.sin(dek) + Math.cos(lat * R) * Math.cos(dek) * Math.cos(h)) / R;
}

export interface Lank { vag: string; g: P[][] }
/** Vägnumret bilen kör på vid varje läge längs varje rutt, ur hela vägnätet; "" = en väg utan nummer, "?" = ingen länk i närheten. */
export function vagFacit(lankar: Lank[], rutter: Fix[][]): string[][] {
  const C = 0.01, nyckel = (x: number, y: number) => x * 100_000 + y, cell = (v: number) => Math.floor(v / C);
  const lagen = rutter.flatMap((r) => r.map((f, i) => ({ f, kurs: i + 1 < r.length ? bearingDeg(f, r[i + 1]) : i ? bearingDeg(r[i - 1], f) : 0, d: Infinity, vag: "?" })));
  const rutor = new Map<number, typeof lagen>();
  for (const l of lagen) { const k = nyckel(cell(l.f.lon), cell(l.f.lat)), x = rutor.get(k); if (x) x.push(l); else rutor.set(k, [l]); }
  for (const lank of lankar) for (const del of lank.g) for (let k = 1; k < del.length; k++) {
    const [a, b] = [del[k - 1], del[k]], p = pt(a), q = pt(b);
    let r: number | null = null;
    for (let x = cell(Math.min(a[0], b[0])) - 1; x <= cell(Math.max(a[0], b[0])) + 1; x++) for (let y = cell(Math.min(a[1], b[1])) - 1; y <= cell(Math.max(a[1], b[1])) + 1; y++) {
      for (const l of rutor.get(nyckel(x, y)) ?? []) {
        const d = distToSegmentM(l.f, p, q);
        if (d > VAG_M || d >= l.d) continue;
        const v = angDiffDeg((r ??= bearingDeg(p, q)), l.kurs);
        if (Math.min(v, 180 - v) <= VAG_GRADER) { l.d = d; l.vag = lank.vag.replace(/\.\d+$/, ""); }
      }
    }
  }
  let fran = 0;
  return rutter.map((r) => {
    const egna = lagen.slice(fran, (fran += r.length)).map((l) => l.vag);
    return egna.map((v, i) => {
      const n = new Map<string, number>();
      for (const x of egna.slice(Math.max(0, i - VAG_FONSTER), i + VAG_FONSTER + 1)) n.set(x, (n.get(x) ?? 0) + 1);
      const flest = Math.max(...n.values());
      return n.get(v) === flest ? v : [...n].find(([, x]) => x === flest)![0];
    });
  });
}

const pt = (p: P): LonLat => ({ lon: p[0], lat: p[1] });
const tillLinjen = (f: LonLat, l: P[]) => { let b = Infinity; for (let k = 1; k < l.length; k++) b = Math.min(b, distToSegmentM(f, pt(l[k - 1]), pt(l[k]))); return b; };
/** Vägen som är kvar från läge i till sträckans slut i körriktningen, mätt längs rutten; null när rutten lämnar sträckan före slutet. */
export function kvarLangsRutten(linje: P[], fixar: Fix[], langs: number[], i: number): number | null {
  const kurs = i + 1 < fixar.length ? bearingDeg(fixar[i], fixar[i + 1]) : bearingDeg(fixar[i - 1], fixar[i]);
  let nara = Infinity, framat = true;
  for (let k = 1; k < linje.length; k++) {
    const d = distToSegmentM(fixar[i], pt(linje[k - 1]), pt(linje[k]));
    const v = angDiffDeg(bearingDeg(pt(linje[k - 1]), pt(linje[k])), kurs);
    if (d < nara && Math.min(v, 180 - v) <= VAG_GRADER) { nara = d; framat = v <= 90; }
  }
  const slut = pt(framat ? linje[linje.length - 1] : linje[0]);
  let b = Infinity, vid: number | null = null;
  for (let j = i; j < fixar.length; j++) {
    const d = haversineM(fixar[j], slut);
    if (d < b) { b = d; vid = langs[j] - langs[i]; }
    else if (b <= SLUT_M && d > b + 500) break;      // passerat slutet
    if (tillLinjen(fixar[j], linje) > SLUT_M) break; // lämnat sträckan
  }
  return b <= SLUT_M ? vid : null;
}

// ── En resa ───────────────────────────────────────────────────────────────
/** Rutor om `lat` × `lon` grader, och vilka rutor en fara täcker; en linje täcker rutorna runt varje delsträcka. */
class Rutor {
  private readonly lat: number; private readonly lon: number;
  private readonly sparat = new WeakMap<Hazard, number[]>();
  constructor(lat: number, lon: number) { this.lat = lat; this.lon = lon; }
  private ruta(x: number, y: number) { return x * 10_000 + y; }
  kring(fixar: Fix[]): Set<number> {
    const ut = new Set<number>();
    for (const f of fixar) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) ut.add(this.ruta(Math.floor(f.lon / this.lon) + a, Math.floor(f.lat / this.lat) + b));
    return ut;
  }
  faran(h: Hazard): number[] {
    let l = this.sparat.get(h);
    if (l) return l;
    const p: P[] = "line" in h ? h.line : "points" in h ? h.points : [[h.lon, h.lat]], ut = new Set<number>();
    for (let k = 0; k < p.length; k++) {
      const q = "line" in h && k ? p[k - 1] : p[k];
      for (let x = Math.floor(Math.min(p[k][0], q[0]) / this.lon); x <= Math.floor(Math.max(p[k][0], q[0]) / this.lon); x++)
        for (let y = Math.floor(Math.min(p[k][1], q[1]) / this.lat); y <= Math.floor(Math.max(p[k][1], q[1]) / this.lat); y++) ut.add(this.ruta(x, y));
    }
    this.sparat.set(h, (l = [...ut]));
    return l;
  }
}
// Punkterna kan sägas på upp till 10 km (olyckorna): rutor med minst 15 km runt rutten. Linjerna och punktraderna (halkan, kandidaten,
// småvägarna, viltsträckorna) sägs på högst leadMaxM = 3 km: rutor med minst 4 km, från 69 grader nord och söderut.
const VIDA = new Rutor(0.15, 0.4), NARA = new Rutor(0.05, 0.12);
/** Farorna som kan höras på rutten, i lägesfilens ordning. En övermängd, så varningarna blir desamma som med alla faror. */
export function naraRutten(faror: Hazard[], fixar: Fix[]): Hazard[] {
  const vida = VIDA.kring(fixar), nara = NARA.kring(fixar);
  return faror.filter((h) => ("line" in h || "points" in h ? NARA.faran(h).some((x) => nara.has(x)) : VIDA.faran(h).some((x) => vida.has(x))));
}
const ORD = /^Många viltolyckor på (?:väg )?(\S+) de närmaste (\d+) kilometerna\.$/;
/** Varje annan varning, till sista bokstaven. */
export function skillnad(utan: Alert[], med: Alert[]): string[] {
  const rad = (a: Alert) => JSON.stringify(a), u = utan.map(rad), m = med.filter((a) => a.kind !== "viltstracka").map(rad), ut: string[] = [];
  const iu = new Set(u), im = new Set(m);
  for (const x of u) if (!im.has(x)) ut.push(`bara utan: ${x}`);
  for (const x of m) if (!iu.has(x)) ut.push(`bara med: ${x}`);
  if (!ut.length && u.join() !== m.join()) ut.push("ordningen");
  return ut;
}

export interface Rutt { namn: string; hall: 0 | 1; fixar: Fix[]; langs: number[]; strackor: ViltstrackaHazard[]; vagar: string[]; kvar: Map<string, number | null> }
export function resa(r: Rutt, faror: Hazard[], start: number): Resa {
  const fixar = r.fixar.map((f) => ({ ...f, utcS: start + f.t })), nara = naraRutten(faror, r.fixar);
  const utan = new AlertEngine(nara).run(fixar), med = new AlertEngine([...nara, ...r.strackor]).run(fixar);
  const vid = new Map(fixar.map((f, i) => [f.t, i]));
  let morkM = 0, ljusM = 0;
  for (let i = 1; i < fixar.length; i++) {
    const m = r.langs[i] - r.langs[i - 1];
    if (solhojdDeg(fixar[i].utcS, fixar[i].lon, fixar[i].lat) < HORISONT) morkM += m; else ljusM += m;
  }
  const rop = med.filter((a) => a.kind === "viltstracka").map((a): Rop => {
    const i = vid.get(a.t)!, o = ORD.exec(a.text), s = r.strackor.find((x) => x.id === a.hazardId)!, k = `${a.hazardId}|${i}`;
    if (!o) throw new Error(`oväntade ord: ${a.text}`);
    if (!r.kvar.has(k)) r.kvar.set(k, kvarLangsRutten(s.line, r.fixar, r.langs, i));
    return { sek: a.t, id: a.hazardId, vag: o[1], km: Number(o[2]), verkligM: r.kvar.get(k)!, facitVag: r.vagar[i], sol: spencerDeg(fixar[i].utcS, fixar[i].lon, fixar[i].lat) };
  });
  const andra: Record<string, number> = {};
  for (const a of utan) andra[a.kind] = (andra[a.kind] ?? 0) + 1;
  return { rutt: r.namn, hall: r.hall, start, morkM, ljusM, rop, andra, skillnader: skillnad(utan, med) };
}

// ── Läsningen mot gränserna ───────────────────────────────────────────────
export const median = (x: number[]) => { const s = [...x].sort((a, b) => a - b), n = s.length; return !n ? NaN : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const cRutt = (n: string) => n.startsWith("C ");
export function las(resor: Resa[]) {
  const per = new Map<string, { rop: number; km: number }>();
  for (const r of resor) {
    const p = per.get(r.rutt) ?? { rop: 0, km: 0 };
    p.rop += r.rop.length; p.km += r.morkM / 1000; per.set(r.rutt, p);
  }
  const takt = [...per].map(([rutt, p]) => ({ rutt, per100: p.km ? (100 * p.rop) / p.km : NaN, km: p.km, rop: p.rop }));
  const huvud = takt.filter((t) => !cRutt(t.rutt) && t.km > 0).map((t) => t.per100);
  const rop = resor.flatMap((r) => r.rop.map((x) => ({ ...x, rutt: r.rutt, hall: r.hall, start: r.start })));
  const medFacit = rop.filter((x) => x.verkligM !== null), inom = medFacit.filter((x) => Math.abs(x.km * 1000 - x.verkligM!) <= GRANS.kmFelM);
  const dag = rop.filter((x) => x.sol > HORISONT + SOLTOL), felVag = rop.filter((x) => x.facitVag !== x.vag);
  const andra: Record<string, number> = {};
  for (const r of resor) for (const [k, n] of Object.entries(r.andra)) andra[k] = (andra[k] ?? 0) + n;
  const skillnader = resor.flatMap((r) => r.skillnader.map((s) => `${r.rutt} ${r.hall} ${new Date(r.start * 1000).toISOString()} ${s}`));
  const a = median(huvud), c = medFacit.length ? inom.length / medFacit.length : NaN;
  const oavgjord = !rop.length || !Object.keys(andra).length || medFacit.length < GRANS.utanFacitAndel * rop.length || huvud.length < 20;
  const halls = { a: a <= GRANS.taktPer100, b: skillnader.length <= GRANS.andradeAndra, c: c >= GRANS.kmAndel, d: dag.length + felVag.length <= GRANS.dagEllerFelVag };
  const utfall = !(halls.a && halls.b && halls.c && halls.d) ? "FALLER" as const : oavgjord ? "OAVGJORT" as const : "KLARAR" as const;
  return { takt, a, medianC: median(takt.filter((t) => cRutt(t.rutt) && t.km > 0).map((t) => t.per100)), rop, medFacit, inom, c, dag, felVag, andra, skillnader, halls, utfall };
}

function skrivUt(resor: Resa[]) {
  const l = las(resor), tal = (x: number, d = 0) => x.toLocaleString("sv-SE", { minimumFractionDigits: d, maximumFractionDigits: d });
  const s = (x: boolean) => (x ? "håller" : "FALLER"), summa = Object.values(l.andra).reduce((x, y) => x + y, 0);
  const starter = [...new Set(resor.map((r) => r.start))].sort((x, y) => x - y), kmMork = resor.reduce((x, r) => x + r.morkM, 0) / 1000, kmLjus = resor.reduce((x, r) => x + r.ljusM, 0) / 1000;
  console.log(`Lägen: ${starter.length}, ${new Date(starter[0] * 1000).toISOString()} – ${new Date(starter[starter.length - 1] * 1000).toISOString()}; resor: ${tal(resor.length)}, ${tal(kmMork)} km med solen nere och ${tal(kmLjus)} km med solen uppe`);
  console.log(`(a) rop per 100 km med solen nere, medianen av huvudrutterna: ${tal(l.a, 2)} (högst ${GRANS.taktPer100}) — ${s(l.halls.a)}; C-rutterna ${tal(l.medianC, 2)}`);
  for (const t of [...l.takt].sort((x, y) => y.per100 - x.per100)) console.log(`      ${tal(t.per100, 2).padStart(5)}  ${t.rutt} (${tal(t.rop)} rop)`);
  console.log(`(b) andra varningar som uteblir, flyttas eller ändras: ${l.skillnader.length} av ${tal(summa)} (högst 0) — ${s(l.halls.b)}; ${Object.entries(l.andra).map(([k, n]) => `${k} ${tal(n)}`).join(", ")}`);
  for (const x of l.skillnader.slice(0, 10)) console.log(`      ${x}`);
  console.log(`(c) kilometertalet högst 1 km från det verkliga: ${tal(100 * l.c, 1)} % av ${tal(l.medFacit.length)} rop (minst 95) — ${s(l.halls.c)}; ${tal(l.rop.length - l.medFacit.length)} rop utan facit, rutten lämnar sträckan före slutet`);
  const fel = l.medFacit.map((x) => Math.abs(x.km * 1000 - x.verkligM!));
  console.log(`      felets median ${tal(median(fel))} m, störst ${tal(fel.reduce((x, y) => Math.max(x, y), 0))} m`);
  const uniktKm = new Map<string, string>();
  for (const x of l.medFacit) if (Math.abs(x.km * 1000 - x.verkligM!) > GRANS.kmFelM) uniktKm.set(`${x.id}|${x.rutt}|${x.hall}`, `      ${x.rutt} (${x.hall ? "tillbaka" : "dit"}): väg ${x.vag}, sagt ${x.km} km, verkligt ${tal(x.verkligM! / 1000, 1)} km (${x.id})`);
  for (const x of [...uniktKm.values()].slice(0, 20)) console.log(x);
  console.log(`(d) rop med solen uppe: ${l.dag.length}; rop på en annan väg än den sagda: ${l.felVag.length} av ${tal(l.rop.length)} (högst 0) — ${s(l.halls.d)}`);
  const uniktVag = new Map<string, { n: number; x: (typeof l.felVag)[number] }>();
  for (const x of l.felVag) { const k = `${x.rutt}|${x.hall}|${x.id}|${x.facitVag}`, u = uniktVag.get(k); if (u) u.n++; else uniktVag.set(k, { n: 1, x }); }
  for (const { n, x } of [...uniktVag.values()].sort((p, q) => q.n - p.n).slice(0, 20)) console.log(`      ${n} rop: ${x.rutt} (${x.hall ? "tillbaka" : "dit"}): sagt ${x.vag}, facit ${x.facitVag || "väg utan nummer"}, ${x.sek} s in i resan (${x.id})`);
  domrad("Viltrösten V-A", l.utfall, `takt ${tal(l.a, 2)} per 100 km, ändrade ${l.skillnader.length} av ${summa}, kilometertalet ${tal(100 * l.c, 1)} %, dag ${l.dag.length}, fel väg ${l.felVag.length}; ${starter.length} sparade lägen`);
}

// ── Körningen ─────────────────────────────────────────────────────────────
const git = (karta: string, ...a: string[]) => execFileSync("git", ["-C", karta, ...a], { maxBuffer: 1 << 28 });
function huvud() {
  const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const iLas = process.argv.indexOf("--las");
  if (iLas > 0) return skrivUt(process.argv.slice(iLas + 1).flatMap((f) => JSON.parse(readFileSync(f, "utf8")) as Resa[]));
  const [karta, strackfil, vagnat, fran, till, ut] = ["--karta", "--strackor", "--vagnat", "--fran", "--till", "--ut"].map(arg), ref = arg("--ref") ?? "origin/main";
  if (!karta || !strackfil || !vagnat || !fran || !till || !ut) { console.error("Kör: se filens huvud"); process.exit(2); }
  const [del, delar] = (arg("--del") ?? "0/1").split("/").map(Number);

  const text = readFileSync(strackfil), strackor = viltstrackHazards(JSON.parse(text.toString()));
  if (!strackor.length) throw new Error("sträckfilen gav inga sträckor");
  const sagda = strackor.filter((s) => s.road).length;
  if (del === 0) console.log(`sträckfilen: ${sagda} sträckor och ${strackor.length - sagda} vägar intill, sha256 ${createHash("sha256").update(text).digest("hex")}`);
  const lankar = JSON.parse(readFileSync(vagnat, "utf8")).lankar as Lank[];
  const rutter = Object.entries(lasRutterOsrm()).flatMap(([namn, p]) => ([0, 1] as const).map((hall): Rutt => {
    const { fixar, langs } = korLangs(hall ? [...p].reverse() : p);
    return { namn, hall, fixar, langs, strackor: naraRutten(strackor, fixar) as ViltstrackaHazard[], vagar: [], kvar: new Map() };
  }));
  vagFacit(lankar, rutter.map((r) => r.fixar)).forEach((v, i) => { rutter[i].vagar = v; });

  // Den första lägesfilen i var femte timme, räknat från periodens början. En timme utan fil hoppas över.
  const borjan = Date.parse(`${fran}T00:00:00Z`) / 3_600_000;
  const rader = git(karta, "log", ref, "--reverse", "--format=%H %ct", `--since=${fran}T00:00:00Z`, `--until=${till}T23:59:59Z`, "--", "data/app/v1/live.json").toString().split("\n").filter(Boolean);
  const timmar = new Map<number, string>();
  for (const r of rader) { const [h, ct] = r.split(" "), t = Math.floor(Number(ct) / 3600); if ((t - borjan) % VAR_TIMME === 0 && !timmar.has(t)) timmar.set(t, h); }
  const valda = [...timmar.values()].filter((_, i) => i % delar === del);
  const sparat = new Map<string, any>();
  const lasFil = (h: string, namn: string) => {
    const blob = git(karta, "rev-parse", `${h}:data/app/v1/${namn}`).toString().trim();
    if (!sparat.has(blob)) { const b = git(karta, "cat-file", "blob", blob); sparat.set(blob, { doc: JSON.parse(b.toString()), sha: createHash("sha256").update(b).digest("hex") }); }
    return sparat.get(blob) as { doc: any; sha: string };
  };
  const resor: Resa[] = [];
  for (const h of valda) {
    const live = JSON.parse(git(karta, "show", `${h}:data/app/v1/live.json`).toString()), statisk = lasFil(h, "static.json").doc, smv = lasFil(h, "smavag.json");
    const faror: Hazard[] = [...snapshotToHazards(statisk, live), ...smavagHazards(smv.doc, live.smavag, smv.sha)];
    const start = Math.floor(Date.parse(live.generated_at) / 1000);
    for (const r of rutter) resor.push(resa(r, faror, start));
  }
  writeFileSync(ut + ".tmp", JSON.stringify(resor)); renameSync(ut + ".tmp", ut);
  console.log(`del ${del}/${delar}: ${valda.length} av ${timmar.size} lägen, ${resor.length} resor`);
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop()!)) huvud();
