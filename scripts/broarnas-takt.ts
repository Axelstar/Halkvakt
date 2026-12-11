// BROARNAS TAKT — vad broarna skulle ha sagt längs skuggans rutter med den nya regeln (DECISIONS #1101 steg 4, #1108).
// EN SKUGGA, ALDRIG EN RÖST: skriptet läser arkivet och skriver bara aggregat. Ingen motor, ingen snapshot och ingen app ändras.
//
// FRÅGAN (#1108). Broarnas rop per 100 km får inte vara fler än A2:s (isrisken vid stationerna, utan broar) per 100 km på samma
// körningar. Bredvid gränsen: ropen per 100 km per dygn, andelen körningar med ett brorop, den tätaste följden och följderna inom
// 60 s (DECISIONS #200). Bokslutet (#1064) skrivs ur utskriften och bokförs på Bengts ord.
//
// DEN GAMLA REGELN BREDVID (#1064, #1108), utan egen gräns. Samma körningar en gång till med den gamla broregeln (#38, pausad med
// #788) i de nya brornas ställe: publiceringens egen funktion (gamlaBroarna) på A2:s stationer vid tiden, och motorns gamla väg
// (ytan högst +3 °C, utan villkor 3–5). Publiceringen läste weather_latest (högst 60 minuter gammal); här läses samma stationer som
// A2, den senaste vaktade raden de 45 minuterna före tiden, så att båda reglerna ser samma rader.
//
// UPPSPELNINGEN. Varje halvtimme (eller var N:e minut med --steg) i fönstret:
//   broarna  publiceringens egen kedja vid tiden: arkivfrågan (broSkuggaSql, med fuktskuggans vakter: #75, radvakten, karantänen och
//            den långsamma vakten), regeln (broarnasSkugga, villkor 1 och 2 och brons egen brobana ur bro_egen_station), lägesfilens
//            lista (broarnasLage) och appens läsare (snapshotToHazards). Villkor 3–5 prövar motorn.
//   A2       fuktskuggans BAS: varje stations senaste vaktade rad de 45 minuterna före tiden, yta <= +1 °C och fukt.
//   A1       sträckorna som rekonstruktionen ser dem vid tiden (segmentAt).
// Skuggans tjugo huvudrutter (#945) körs genom motorn med allt på en gång, 80 km/h och en fix var 5:e s, som i bilen.
//
// UTSKRIFTEN är aggregat per dygn och rutt. Ingen bro, ingen station och ingen tid finare än dygnet; repot är publikt.
//
// Run: DATABASE_URL=... node --experimental-strip-types scripts/broarnas-takt.ts <från ÅÅÅÅ-MM-DD> [till ÅÅÅÅ-MM-DD] [--steg minuter] [--json fil]
// Självtest utan databas: --sjalvtest
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { AlertEngine } from "../engine/src/engine.ts";
import { farorNaraRutten, farorVidLinjen } from "../engine/src/rutfilter.ts";
import { snapshotToHazards } from "../engine/src/snapshot.ts";
import { haversineM } from "../engine/src/geo.ts";
import type { Alert, Hazard } from "../engine/src/types.ts";
import {
  bridgesFromGeoJSON, broarnasLage, broarnasLinjer, broarnasSkugga, broSkuggaSql, gamlaBroarna, karantanSql,
  type Bridge, type BroStation, type BroStationLage,
} from "../publish/snapshot-core.ts";
import { segmentAt } from "../publish/rekonstruktion.ts";
import { a2Faror, huvudrutter, SLOT_S, STATIONER_SQL, traceAlong, type Station } from "./fuktskuggan-takt.ts";
import { domrad } from "./domrad.ts";

export type Rakning = { korningar: number; km: number; bro: number; a2: number; korningarMedBro: number;
  tatastFoljdS: number | null; foljderInom60s: number; alla: number;
  /** Samma körningar med den gamla broregeln: brorop, körningar med brorop och alla rop. */
  broGammal: number; korningarMedBroGammal: number; allaGammal: number };
export const tom = (): Rakning => ({ korningar: 0, km: 0, bro: 0, a2: 0, korningarMedBro: 0, tatastFoljdS: null, foljderInom60s: 0,
  alla: 0, broGammal: 0, korningarMedBroGammal: 0, allaGammal: 0 });
const arBro = (a: Alert) => a.hazardId.startsWith("bro:");

/** Lägger räkningen `b` till `a`. */
export function slaIhop(a: Rakning, b: Rakning): void {
  a.korningar += b.korningar; a.km += b.km; a.bro += b.bro; a.a2 += b.a2; a.korningarMedBro += b.korningarMedBro;
  a.foljderInom60s += b.foljderInom60s;
  a.alla += b.alla; a.broGammal += b.broGammal; a.korningarMedBroGammal += b.korningarMedBroGammal; a.allaGammal += b.allaGammal;
  if (b.tatastFoljdS !== null && (a.tatastFoljdS === null || b.tatastFoljdS < a.tatastFoljdS)) a.tatastFoljdS = b.tatastFoljdS;
}

/** Lägger en körnings yttranden till räkningen: broropen, A2:s rop (isrisk som inte är en bro) och takten över alla rop. */
export function rakna(r: Rakning, alerts: Alert[], km: number): void {
  r.korningar++;
  r.km += km;
  r.alla += alerts.length;
  const bro = alerts.filter(arBro).length;
  r.bro += bro;
  r.a2 += alerts.filter((a) => a.kind === "icing_point" && !arBro(a)).length;
  if (bro) r.korningarMedBro++;
  const ts = alerts.map((a) => a.t).sort((x, y) => x - y);
  for (let i = 1; i < ts.length; i++) {
    const d = ts[i] - ts[i - 1];
    if (r.tatastFoljdS === null || d < r.tatastFoljdS) r.tatastFoljdS = d;
    if (d <= 60) r.foljderInom60s++;
  }
}

/** Samma körning med den gamla broregeln: bara broropen och alla rop, ingen takt. */
export function raknaGammal(r: Rakning, alerts: Alert[]): void {
  const bro = alerts.filter(arBro).length;
  r.broGammal += bro;
  if (bro) r.korningarMedBroGammal++;
  r.allaGammal += alerts.length;
}

/** Den gamla regelns broar som faror, som de gamla apparna läste lägesfilens `bridges`. */
export function gamlaBroFaror(a2st: Station[], bridges: Bridge[]): Hazard[] {
  return snapshotToHazards({ schema: 1, cameras: [] },
    { schema: 1, generated_at: "", segments: [], weather: [], deviations: [], smhi: [], bridges: gamlaBroarna(a2st, bridges) });
}

/** Broarna som faror, som appen läser dem: publiceringens lista och static.json:s linjer genom appens läsare. */
export function broFaror(lagen: BroStationLage[], bridges: Bridge[], egna: BroStation[]): Hazard[] {
  return snapshotToHazards({ schema: 1, cameras: [], broar: broarnasLinjer(bridges) },
    { schema: 1, generated_at: "", segments: [], weather: [], deviations: [], smhi: [],
      broar: broarnasLage(broarnasSkugga(bridges, lagen, egna), bridges) });
}

const langdKm = (line: [number, number][]) =>
  line.slice(1).reduce((s, p, i) => s + haversineM({ lon: line[i][0], lat: line[i][1] }, { lon: p[0], lat: p[1] }), 0) / 1000;

/** En halvtimme: varje rutt genom motorn med A1, A2 och broarna på en gång, och en gång till med den gamla regelns broar i de nyas
 *  ställe; en räkning per rutt. */
export function korSlot(a2st: Station[], segment: Hazard[], broar: Hazard[], gamla: Hazard[],
  rutter: [string, [number, number][]][]): [string, Rakning][] {
  return rutter.map(([namn, line]) => {
    const bas = [...farorNaraRutten(segment, line), ...farorNaraRutten(a2Faror(a2st, "BAS", line), line)];
    const r = tom();
    rakna(r, new AlertEngine(farorVidLinjen([...bas, ...farorNaraRutten(broar, line)], line)).run(traceAlong(line)), langdKm(line));
    raknaGammal(r, new AlertEngine(farorVidLinjen([...bas, ...farorNaraRutten(gamla, line)], line)).run(traceAlong(line)));
    return [namn, r];
  });
}

const per100 = (n: number, km: number) => (km ? ((100 * n) / km).toFixed(3) : "–");
const procent = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)} %` : "–");
const HUVUD = "| | körningar | km | brorop | per 100 km | A2-rop | per 100 km | körningar med brorop | följder ≤ 60 s | tätaste följd s |\n" +
  "|---|---|---|---|---|---|---|---|---|---|";
const rad = (namn: string, r: Rakning) => `| ${namn} | ${r.korningar} | ${Math.round(r.km)} | ${r.bro} | ${per100(r.bro, r.km)} | ${r.a2} | ` +
  `${per100(r.a2, r.km)} | ${procent(r.korningarMedBro, r.korningar)} | ${r.foljderInom60s} | ${r.tatastFoljdS ?? "–"} |`;

const HUVUD_GAMMAL = "| | km | brorop ny | per 100 km | brorop gammal | per 100 km | körningar med brorop ny | gammal | alla rop ny per 100 km | " +
  "alla rop gammal per 100 km |\n|---|---|---|---|---|---|---|---|---|---|";
const radGammal = (namn: string, r: Rakning) => `| ${namn} | ${Math.round(r.km)} | ${r.bro} | ${per100(r.bro, r.km)} | ${r.broGammal} | ` +
  `${per100(r.broGammal, r.km)} | ${procent(r.korningarMedBro, r.korningar)} | ${procent(r.korningarMedBroGammal, r.korningar)} | ` +
  `${per100(r.alla, r.km)} | ${per100(r.allaGammal, r.km)} |`;

/** Gränsen (#1108): broarnas rop per 100 km högst A2:s på samma körningar. */
export const inomGransen = (r: Rakning) => r.bro <= r.a2;

const HUVUDSKRIPT = import.meta.url === pathToFileURL(process.argv[1]).href;

if (HUVUDSKRIPT && process.argv.includes("--sjalvtest")) {
  let ok = true;
  const k = (namn: string, fick: unknown, vantat: unknown) => {
    const lika = JSON.stringify(fick) === JSON.stringify(vantat);
    if (!lika) ok = false;
    console.log(`  ${lika ? "ok" : "FEL"}: ${namn}${lika ? "" : ` — fick ${JSON.stringify(fick)}, väntat ${JSON.stringify(vantat)}`}`);
  };
  console.log("SJÄLVTEST — broarnas takt\n");
  // En rak rutt österut längs 60° N, 100 km; 1° longitud ≈ 55,8 km där. Broarna ligger längs vägen med en linje på 200 m.
  const line: [number, number][] = [[15.0, 60.0], [16.8, 60.0]];
  const bro = (id: string, lon: number, lat = 60.0): Bridge =>
    ({ id, lon, lat, road: "E4", linjer: [[[lon - 0.0018, lat], [lon + 0.0018, lat]]] });
  const st = (id: string, lon: number, o: Partial<BroStationLage> = {}): BroStationLage =>
    ({ id, namn: "Station", lon, lat: 60.01, farsk: true, yta: 0, luft: 1, dagg: -5, ned: true, ...o });
  const kor = (a2st: Station[], broar: Hazard[], segment: Hazard[] = []) => {
    const [[, r]] = korSlot(a2st, segment, broar, [], [["prov", line]]);
    return [r.korningar, Math.round(r.km), r.bro, r.a2, r.korningarMedBro];
  };
  const korGammal = (a2st: Station[], bridges: Bridge[]) => {
    const [[, r]] = korSlot(a2st, [], [], gamlaBroFaror(a2st, bridges), [["prov", line]]);
    return [r.broGammal, r.korningarMedBroGammal, r.allaGammal, r.bro, r.alla];
  };
  k("rutten är 100 km", Math.round(langdKm(line)), 100);
  // Kall och våt granne: bron talar. Samma station: två broar 5 km isär är en fara (villkor 3).
  const tva = broFaror([st("S1", 15.4)], [bro("B1", 15.3), bro("B2", 15.39)], []);
  k("broarna läses som appen läser dem, med stationen och linjerna", tva.map((h) => h.kind === "icing_point" ? [h.id, h.meta?.station, h.meta?.lines?.length] : 0),
    [["bro:B1", "S1", 1], ["bro:B2", "S1", 1]]);
  k("två broar 5 km isär vid samma station: ett rop (villkor 3 och skyddsnätet)", kor([], tva), [1, 100, 1, 0, 1]);
  // Varm granne (luft +5 °C): ingen bro talar.
  k("varm granne: tyst", kor([], broFaror([st("S1", 15.4, { luft: 5 })], [bro("B1", 15.3)], [])), [1, 100, 0, 0, 0]);
  // En bro tvärs över vägen (linjen nord–syd): vägtestet tystar den (villkor 4).
  const tvars: Bridge = { id: "T", lon: 15.3, lat: 60.0, road: null, linjer: [[[15.3, 59.999], [15.3, 60.001]]] };
  k("en bro på en korsande väg: tyst (villkor 4)", kor([], broFaror([st("S1", 15.4)], [tvars], [])), [1, 100, 0, 0, 0]);
  // A2: en kall våt station på vägen räknas för sig, inte som bro.
  const a2: Station = { id: "A", lon: 16.0, lat: 60.0, yta: 0, fukt: true, dagg: false };
  k("A2 och bron på samma körning räknas var för sig", kor([a2], broFaror([st("S1", 15.4)], [bro("B1", 15.3)], [])), [1, 100, 1, 1, 1]);
  // En halksträcka längs vägen strax före bron: bron tiger (villkor 5).
  const halka: Hazard = { id: "seg:H", kind: "slippery_segment", line: [[15.28, 60.0], [15.295, 60.0]], meta: { code: 3, info: [] } };
  k("en bro 200 m efter en hal sträcka som just talat: tyst (villkor 5)", kor([], broFaror([st("S1", 15.4)], [bro("B1", 15.3)], []), [halka]), [1, 100, 0, 0, 0]);
  // Den gamla regeln: en kall (+2 °C, över A2:s +1) och våt station 6 km bort räcker, och den gamla vägen saknar villkor 3–5.
  const ljum: Station = { id: "G", lon: 15.4, lat: 60.01, yta: 2, fukt: true, dagg: false };
  k("gamla regeln: två broar vid samma station talar båda, den nya regeln räknas inte här, A2 tiger vid +2", korGammal([ljum], [bro("B1", 15.3), bro("B2", 15.39)]),
    [2, 1, 2, 0, 0]);
  k("gamla regeln: en bro på en korsande väg talar (inget vägtest)", korGammal([ljum], [tvars])[0], 1);
  k("gamla regeln: torr station eller ytan över +3 °C: tyst", [korGammal([{ ...ljum, fukt: false }], [bro("B1", 15.3)])[0],
    korGammal([{ ...ljum, yta: 3.2 }], [bro("B1", 15.3)])[0]], [0, 0]);
  k("gamla regeln: närmaste kalla station 16 km bort: tyst", korGammal([{ ...ljum, lon: 15.3, lat: 60.0 + 16 / 111 }], [bro("B1", 15.3)])[0], 0);
  const r = tom();
  rakna(r, [{ t: 0, hazardId: "bro:B1", kind: "icing_point", distanceM: 0, text: "" }, { t: 40, hazardId: "seg:1", kind: "slippery_segment", distanceM: 0, text: "" },
    { t: 200, hazardId: "wx:A", kind: "icing_point", distanceM: 0, text: "" }], 50);
  k("takten: brorop, A2-rop, tätaste följd och följder inom 60 s", [r.bro, r.a2, r.km, r.tatastFoljdS, r.foljderInom60s], [1, 1, 50, 40, 1]);
  k("alla rop räknas, och slaIhop lägger ihop den gamla regelns fält", (() => { const s = tom(); slaIhop(s, { ...r, broGammal: 2, allaGammal: 5 });
    slaIhop(s, { ...r, broGammal: 1, korningarMedBroGammal: 1, allaGammal: 1 }); return [s.alla, s.broGammal, s.korningarMedBroGammal, s.allaGammal]; })(),
    [6, 3, 1, 6]);
  k("gränsen: lika många brorop som A2-rop håller, ett till gör det inte", [inomGransen({ ...tom(), bro: 3, a2: 3 }), inomGransen({ ...tom(), bro: 4, a2: 3 })], [true, false]);
  console.log(ok ? "\nSJÄLVTEST OK" : "\nSJÄLVTEST FEL");
  process.exit(ok ? 0 : 1);
}

if (HUVUDSKRIPT && !process.argv.includes("--sjalvtest")) {
  const arg = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && all[i - 1] !== "--json" && all[i - 1] !== "--steg");
  const stegI = process.argv.indexOf("--steg");
  const STEG_S = stegI > 0 ? Number(process.argv[stegI + 1]) * 60 : SLOT_S;
  if (!(STEG_S >= SLOT_S && STEG_S % SLOT_S === 0)) throw new Error("--steg ska vara en multipel av 30 minuter");
  const jsonI = process.argv.indexOf("--json");
  const fran = arg[0], till = arg[1] ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fran ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(till)) throw new Error(`ogiltigt datum: ${fran} / ${till}`);
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL saknas");
  const pg = (await import("pg")).default;
  const pool = new pg.Pool({ connectionString: url, max: 1, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });
  await pool.query("SET TimeZone = 'UTC'");   // läxan 2/10 (DECISIONS #439)
  const fraga = async (sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows;
  const rutter = huvudrutter();
  const bridges = bridgesFromGeoJSON(JSON.parse(readFileSync(new URL("../data/bridges.geojson", import.meta.url), "utf8")));

  // Stationerna som publiceringen ser dem (namn och plats), och broarna med egen station; en saknad tabell ger grannen åt alla.
  const stns = await fraga(`SELECT station_id, name, ST_X(geom) AS lon, ST_Y(geom) AS lat FROM weather_latest ORDER BY station_id`);
  let egna: BroStation[] = [];
  try {
    egna = (await fraga(`SELECT bro, station, huvud FROM bro_egen_station`))
      .map((x: any) => ({ bro: String(x.bro), station: String(x.station), huvud: String(x.huvud) }));
  } catch {
    console.log("bro_egen_station saknas: alla broar läser grannen\n");
  }
  const lageSql = broSkuggaSql("$1::timestamptz", ` AND ${karantanSql("w")}`);

  const t0 = Math.ceil(Date.parse(new Date(`${fran}T00:00:00+01:00`).toISOString()) / 1000 / SLOT_S) * SLOT_S;
  const t1 = Math.min(Date.parse(`${till}T23:00:00Z`) / 1000 + 3600, Date.now() / 1000);
  const SVDAG = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" });
  const perDag = new Map<string, Rakning>(), perRutt = new Map<string, Rakning>(), summa = tom();
  const hamta = (m: Map<string, Rakning>, k: string) => { if (!m.has(k)) m.set(k, tom()); return m.get(k)!; };
  let tomma = 0, slots = 0;
  for (let t = t0; t < t1; t += STEG_S) {
    const tid = new Date(t * 1000);
    if (slots % 48 === 0) console.error(`${tid.toISOString()} · ${slots} tidpunkter`);
    slots++;
    const a2st: Station[] = (await fraga(STATIONER_SQL, [tid])).map((r: any) => ({ id: String(r.station_id), lon: +r.lon, lat: +r.lat,
      yta: +r.surface_temp_c, fukt: !!r.fukt, dagg: !!r.dagg }));
    if (!a2st.length) { tomma++; continue; }
    const lagen = new Map((await fraga(lageSql, [tid])).map((r: any) => [String(r.station_id), r]));
    const num = (v: unknown) => (v == null ? null : Number(v));
    const st: BroStationLage[] = stns.map((w: any) => {
      const id = String(w.station_id), l: any = lagen.get(id);
      return { id, namn: String(w.name ?? ""), lon: Number(w.lon), lat: Number(w.lat), farsk: !!l?.farsk,
        yta: num(l?.yta), luft: num(l?.luft), dagg: num(l?.dagg), ned: !!l?.ned };
    });
    const segment = await segmentAt(fraga, tid);
    const dag = SVDAG.format(tid);
    for (const [rutt, r] of korSlot(a2st, segment, broFaror(st, bridges, egna), gamlaBroFaror(a2st, bridges), rutter)) {
      for (const m of [hamta(perDag, dag), hamta(perRutt, rutt), summa]) slaIhop(m, r);
    }
  }
  await pool.end();

  console.log(`BROARNAS TAKT — ${fran} till ${till} (svensk tid), ${slots} tidpunkter var ${STEG_S / 60}:e minut, ${tomma} utan väderrader, ` +
    `${rutter.length} rutter, ${egna.length} broar med egen station\n`);
  console.log(`## Summa\n${HUVUD}\n${rad("alla", summa)}\n`);
  console.log(`## Per dygn\n${HUVUD}\n${[...perDag].sort().map(([d, r]) => rad(d, r)).join("\n")}\n`);
  console.log(`## Per rutt\n${HUVUD}\n${[...perRutt].sort().map(([n, r]) => rad(n, r)).join("\n")}\n`);
  console.log(`## Den gamla regeln bredvid (#1064, #1108), utan egen gräns\n${HUVUD_GAMMAL}\n${radGammal("alla", summa)}\n` +
    `${[...perDag].sort().map(([d, r]) => radGammal(d, r)).join("\n")}\n`);
  console.log(`GRÄNSEN (DECISIONS #1108): broarna ${per100(summa.bro, summa.km)} rop per 100 km, A2 ${per100(summa.a2, summa.km)} — ` +
    `${inomGransen(summa) ? "inom gränsen" : "ÖVER gränsen"}. Den gamla regeln, bredvid och utan gräns: ${per100(summa.broGammal, summa.km)} ` +
    `rop per 100 km. Bokslutet (#1064) läses och bokförs på Bengts ord.`);
  domrad("broarnas takt (#1108)", "LÄS", `${fran}–${till}: broarna ${inomGransen(summa) ? "inom" : "över"} gränsen mot A2 per 100 km`);
  if (jsonI > 0) {
    writeFileSync(process.argv[jsonI + 1], JSON.stringify({ fran, till, slots, tomma, rutter: rutter.length, egna: egna.length,
      summa, perDag: Object.fromEntries(perDag), perRutt: Object.fromEntries(perRutt) }, null, 1));
  }
}
