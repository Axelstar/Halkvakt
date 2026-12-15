// RESERVE HOURS (DECISIONS #1133; halkvakt-kuvos F109). MET Nordic is the only forecast source of the model's two chains. When MET's
// server does not answer, the chains have nothing to compute the coming hours from, and the model and the small-road voice go silent
// (as 12–14/12). The later hours R+12 … R+29 of every run R are therefore stored too (the reserve), by flows of their own after the
// ordinary ones (ny-kandidat-reserv.yml for the model and the cities, a last step in kuvos-smavag.yml for the small roads), and an
// hour whose ordinary run is missing is computed from them.
//
// WHERE THE RESERVE LIVES. The model's and the cities' reserve rows have a table of their own, ny_kandidat_ph_reserv (sql/194), never
// ny_kandidat_ph: the candidate on a quarter reads ny_kandidat_ph by the hour without asking for the run, and must never meet a reserve
// row. `valj` picks the rows an hour is computed from, per group (k: the stations and the road points; stad: the city points B and C):
// the rows of ny_kandidat_ph when the group has at least one, otherwise the reserve rows, and for the cities only in an hour the model
// itself is on the reserve. An hour never mixes the two within a group, so with the ordinary run present the file is byte for byte what
// `ny-kandidat-db.ts ph` writes. THE ORDINARY RUN of an hour is the one whose block R+6 … R+11 holds the hour (metnordic-live.ts
// korningFor); a mark is refused for it.
//
// THE MARK. An hour computed from the reserve is written to the table reservtimme (sql/194), one row per chain and hour, so that every
// measurement can keep those hours apart. When a later round computes the same hour from the ordinary run, the row gets ersatt_at.
// The row is never deleted. The log lines carry the run's time only: no point, no count and no value (DECISIONS #768).
//   node --experimental-strip-types ingest/reservtimme.ts bokfor <kedja> <tid> <ph.csv.kalla>   the mark from ny-kandidat-db.ts ph-timme:
//       reserv → the row is written; ordinarie → an earlier row for the hour gets ersatt_at; saknas → nothing
//   node --experimental-strip-types ingest/reservtimme.ts markera <kedja> <tid> <korning> <punkter>
//   node --experimental-strip-types ingest/reservtimme.ts ersatt <kedja> <tid>
//   node --experimental-strip-types ingest/reservtimme.ts las <kedja> <tid>     the run of the hour's standing mark; code 3 when there is none
//   node --experimental-strip-types ingest/reservtimme.ts --sjalvtest
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export type Kedja = "k" | "stad" | "smavag";
export const KEDJOR: readonly Kedja[] = ["k", "stad", "smavag"];
export type Kalla = { kalla: "ordinarie" | "reserv" | "saknas"; korning: string; korning_aldst: string; punkter: number };
export type PhRad = { punkt: string; ph: number; korning: string; reserv: boolean };   // reserv: the row came from ny_kandidat_ph_reserv

const BLOCK_MS = 6 * 3600_000;
/** The last lead time the reserve holds: R+29 (metnordic-live.ts STEG_RESERV - 1, held together by that file's self-test). */
export const RESERV_SISTA_LEDTID = 29;
const iso = (ms: number) => new Date(ms).toISOString().replace(".000", "");
const TID = /^\d{4}-\d\d-\d\dT\d\d:00:00Z$/u;
const STAD = /^[BC][0-9]{5}$/u;

/** The ordinary run of the hour: the latest of 00/06/12/18 UTC whose block R+6 … R+11 holds it (metnordic-live.ts korningFor). */
export function ordinarieKorning(tidIso: string): string {
  const t = Date.parse(tidIso);
  if (!Number.isFinite(t)) throw new Error(`inte en tid: ${tidIso}`);
  return iso(Math.floor(t / BLOCK_MS) * BLOCK_MS - BLOCK_MS);
}

/** The run's stamp in file names, as metnordic-live.ts writes it: 2026-10-14T06:00:00Z → 20261014T06Z. */
export const stampel = (korningIso: string) => `${korningIso.slice(0, 13).replace(/-/gu, "")}Z`;

/** The rows the hour is computed from, in the order they came, and where each group's rows come from. THE CITIES FOLLOW THE MODEL: their
 *  reserve rows are chosen only in an hour the model itself is computed from the reserve, because only then is MET's run missing. A city
 *  chain that is merely late, or has failed on its own, leaves the hour without the cities, as before the reserve. */
export function valj(rader: PhRad[]): { rader: PhRad[]; kalla: { k: Kalla; stad: Kalla } } {
  const valda = new Set<PhRad>();
  const grupp = (stad: boolean, reservFar: boolean): Kalla => {
    const g = rader.filter((r) => STAD.test(r.punkt) === stad);
    const ordinarie = g.filter((r) => !r.reserv);
    const v = ordinarie.length ? ordinarie : reservFar ? g : [];
    if (!v.length) return { kalla: "saknas", korning: "", korning_aldst: "", punkter: 0 };
    let min = Infinity, max = -Infinity;
    for (const r of v) { valda.add(r); const ms = Date.parse(r.korning); if (ms < min) min = ms; if (ms > max) max = ms; }
    return { kalla: ordinarie.length ? "ordinarie" : "reserv", korning: iso(max), korning_aldst: iso(min), punkter: v.length };
  };
  const k = grupp(false, true);
  const kalla = { k, stad: grupp(true, k.kalla === "reserv") };
  return { rader: rader.filter((r) => valda.has(r)), kalla };
}

/** The source file beside ph.csv: one line per group, kedja, kalla, korning, korning_aldst and punkter, tab separated. */
export function skrivKalla(fil: string, kalla: { k: Kalla; stad: Kalla }) {
  writeFileSync(fil, (["k", "stad"] as const).map((n) => [n, kalla[n].kalla, kalla[n].korning, kalla[n].korning_aldst, kalla[n].punkter].join("\t")).join("\n") + "\n");
}
export function lasKalla(fil: string, kedja: string): Kalla {
  const rad = readFileSync(fil, "utf8").split(/\r?\n/u).map((r) => r.split("\t")).find((c) => c[0] === kedja);
  if (!rad || !["ordinarie", "reserv", "saknas"].includes(rad[1])) throw new Error(`källfilen saknar raden för ${kedja}`);
  return { kalla: rad[1] as Kalla["kalla"], korning: rad[2], korning_aldst: rad[3], punkter: Number(rad[4]) };
}

/** The statements. The mark keeps its first skriven_at; a new mark for the hour takes ersatt_at away again. */
export const SATS = {
  markera: `INSERT INTO reservtimme (kedja, tid, korning, korning_aldst, reserv_punkter)
    VALUES ($1, $2::timestamptz, $3::timestamptz, $4::timestamptz, $5::int)
    ON CONFLICT (kedja, tid) DO UPDATE SET korning = EXCLUDED.korning, korning_aldst = EXCLUDED.korning_aldst, reserv_punkter = EXCLUDED.reserv_punkter, ersatt_at = NULL`,
  ersatt: `UPDATE reservtimme SET ersatt_at = now() WHERE kedja = $1 AND tid = $2::timestamptz AND ersatt_at IS NULL`,
  las: `SELECT korning, korning_aldst FROM reservtimme WHERE kedja = $1 AND tid = $2::timestamptz AND ersatt_at IS NULL`,
};

async function pool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL saknas");
  const pg = (await import("pg")).default;
  return new pg.Pool({ connectionString: url, max: 1, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });
}

function provaArg(kedja: string, tid: string) {
  if (!(KEDJOR as readonly string[]).includes(kedja)) throw new Error(`okänd kedja: ${kedja}`);
  if (!TID.test(tid)) throw new Error(`inte en hel timme: ${tid}`);
}

/** Writes the mark of an hour computed from the reserve. */
export async function markera(kedja: string, tid: string, korning: string, korningAldst: string, punkter: number) {
  provaArg(kedja, tid);
  if (!TID.test(korning) || !TID.test(korningAldst) || Date.parse(korningAldst) > Date.parse(korning)) throw new Error("körningen är ingen hel timme");
  if (Date.parse(korning) >= Date.parse(ordinarieKorning(tid))) throw new Error("körningen är timmens ordinarie, ingen reserv");
  if (!Number.isInteger(punkter) || punkter < 1) throw new Error("antalet punkter är inget positivt heltal");
  const p = await pool();
  try { await p.query(SATS.markera, [kedja, tid, korning, korningAldst, punkter]); } finally { await p.end(); }
}

/** The hour was computed from the ordinary run: a standing mark for it gets ersatt_at. Returns how many marks it closed (0 or 1). */
export async function ersatt(kedja: string, tid: string): Promise<number> {
  provaArg(kedja, tid);
  const p = await pool();
  try { return (await p.query(SATS.ersatt, [kedja, tid])).rowCount ?? 0; } finally { await p.end(); }
}

/** The run of the hour's standing mark, or null. A mark over rows from more than one run gives null: there is no single run to pair with. */
export async function las(kedja: string, tid: string): Promise<string | null> {
  provaArg(kedja, tid);
  const p = await pool();
  try {
    const r = (await p.query(SATS.las, [kedja, tid])).rows[0];
    if (!r) return null;
    const a = new Date(r.korning).getTime(), b = new Date(r.korning_aldst).getTime();
    return a === b ? iso(a) : null;
  } finally { await p.end(); }
}

function sjalvtest(): number {
  const fel: string[] = [], k = (ok: boolean, namn: string) => { if (!ok) fel.push(namn); };
  k(ordinarieKorning("2026-10-14T14:00:00Z") === "2026-10-14T06:00:00Z" && ordinarieKorning("2026-10-14T12:00:00Z") === "2026-10-14T06:00:00Z"
    && ordinarieKorning("2026-10-14T11:00:00Z") === "2026-10-14T00:00:00Z" && ordinarieKorning("2026-10-14T05:00:00Z") === "2026-10-13T18:00:00Z",
    "the ordinary run of the hour");
  k(stampel("2026-10-14T06:00:00Z") === "20261014T06Z" && stampel("2026-12-31T18:00:00Z") === "20261231T18Z", "the stamp of a run");
  const ORD = "2026-10-14T06:00:00Z", R1 = "2026-10-14T00:00:00Z", R2 = "2026-10-13T18:00:00Z";
  const rad = (punkt: string, korning: string, reserv = false): PhRad => ({ punkt, ph: 1, korning, reserv });
  // The ordinary rows present: only they, in the order they came, also when a reserve row stands for another point.
  const a = valj([rad("1001", ORD), rad("B00001", ORD), rad("v00001", R1, true), rad("v00002", ORD)]);
  k(a.rader.map((r) => r.punkt).join() === "1001,B00001,v00002" && a.kalla.k.kalla === "ordinarie" && a.kalla.k.punkter === 2 && a.kalla.k.korning === ORD
    && a.kalla.stad.kalla === "ordinarie" && a.kalla.stad.punkter === 1, `the ordinary run's rows only: ${JSON.stringify(a)}`);
  // No ordinary row: the reserve rows, with the newest and the oldest run.
  const b = valj([rad("1001", R1, true), rad("v00001", R2, true), rad("B00001", R1, true)]);
  k(b.rader.length === 3 && b.kalla.k.kalla === "reserv" && b.kalla.k.korning === R1 && b.kalla.k.korning_aldst === R2 && b.kalla.k.punkter === 2
    && b.kalla.stad.kalla === "reserv" && b.kalla.stad.korning === R1 && b.kalla.stad.korning_aldst === R1, `the reserve rows: ${JSON.stringify(b.kalla)}`);
  // The cities follow the model. The model ordinary and the cities only in the reserve (their chain is late or has failed on its own):
  // the hour goes without the cities, as before. The model on the reserve: the cities take their ordinary rows, or the reserve's.
  const c = valj([rad("1001", ORD), rad("B00001", R1, true), rad("C00002", R1, true)]);
  k(c.rader.map((r) => r.punkt).join() === "1001" && c.kalla.k.kalla === "ordinarie" && c.kalla.stad.kalla === "saknas" && c.kalla.stad.punkter === 0,
    `the cities never take the reserve while the model is ordinary: ${JSON.stringify(c.kalla)}`);
  const f = valj([rad("1001", R1, true), rad("B00001", ORD), rad("B00001", R1, true)]);
  k(f.rader.length === 2 && f.kalla.k.kalla === "reserv" && f.kalla.stad.kalla === "ordinarie" && f.kalla.stad.korning === ORD, `the model on the reserve, the cities ordinary: ${JSON.stringify(f.kalla)}`);
  const d = valj([rad("B00001", ORD)]);
  k(d.rader.length === 1 && d.kalla.k.kalla === "saknas" && d.kalla.k.punkter === 0 && d.kalla.stad.kalla === "ordinarie" && valj([]).kalla.stad.kalla === "saknas", "a group without rows");
  // The table decides, not the run: a row of ny_kandidat_ph is ordinary whatever its run, and a point with both rows gives the ordinary one.
  const e = valj([rad("1001", R2), rad("1001", R1, true), rad("B00001", ORD), rad("B00001", R1, true)]);
  k(e.rader.length === 2 && e.rader.every((r) => !r.reserv) && e.kalla.k.kalla === "ordinarie" && e.kalla.k.korning === R2 && e.kalla.stad.kalla === "ordinarie",
    `the table decides: ${JSON.stringify(e.kalla)}`);
  const dir = mkdtempSync(join(tmpdir(), "reservtimme-")), fil = join(dir, "ph.csv.kalla");
  skrivKalla(fil, b.kalla);
  k(JSON.stringify(lasKalla(fil, "k")) === JSON.stringify(b.kalla.k) && JSON.stringify(lasKalla(fil, "stad")) === JSON.stringify(b.kalla.stad), "the source file read back");
  skrivKalla(fil, d.kalla);
  k(lasKalla(fil, "k").kalla === "saknas" && lasKalla(fil, "k").punkter === 0, "the source file with a missing group");
  let kast = ""; try { lasKalla(fil, "smavag"); } catch (e) { kast = String(e); }
  k(kast.includes("saknar raden"), "a chain the source file does not hold is refused");
  // The statements: only the mark's table; the update and the read name the chain and the hour (the database refuses an UPDATE without WHERE).
  k(Object.values(SATS).every((s) => /\breservtimme\b/u.test(s) && !/kandidat|smavag_|brytare/u.test(s)), "the statements touch only reservtimme");
  k(/WHERE kedja = \$1 AND tid = \$2::timestamptz AND ersatt_at IS NULL$/u.test(SATS.ersatt) && /ON CONFLICT \(kedja, tid\) DO UPDATE/u.test(SATS.markera)
    && !/skriven_at/u.test(SATS.markera), "the mark is keyed on chain and hour and keeps its first time");
  for (const f of fel) console.error(`✗ självtest: ${f}`);
  if (!fel.length) console.log("✓ självtest: reservtimmens ordinarie körning, urvalet per grupp, källfilen och satserna");
  return fel.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [kmd, a, b, c, d] = process.argv.slice(2);
  const fel = (e: unknown) => { console.error(`reservtimme: ${String((e as Error)?.message ?? e).slice(0, 200)}`); process.exit(1); };
  try {
    if (kmd === "--sjalvtest") process.exit(sjalvtest());
    else if (kmd === "bokfor" && a && b && c) {
      const k = lasKalla(c, a);
      if (k.kalla === "reserv") { await markera(a, b, k.korning, k.korning_aldst, k.punkter); console.log(`reservtimme: ${a} ${b} antecknad, körningen ${k.korning}`); }
      else if (k.kalla === "ordinarie") console.log((await ersatt(a, b)) ? `reservtimme: ${a} ${b} räknad om på den ordinarie körningen` : `reservtimme: ${a} ${b} är ordinarie`);
      else console.log(`reservtimme: ${a} ${b} har inga rader`);
    } else if (kmd === "markera" && a && b && c && /^\d+$/u.test(d ?? "")) { await markera(a, b, c, c, Number(d)); console.log(`reservtimme: ${a} ${b} antecknad, körningen ${c}`); }
    else if (kmd === "ersatt" && a && b) console.log((await ersatt(a, b)) ? `reservtimme: ${a} ${b} räknad om på den ordinarie körningen` : `reservtimme: ${a} ${b} är ordinarie`);
    else if (kmd === "las" && a && b) { const r = await las(a, b); if (!r) process.exit(3); console.log(r); }
    else { console.error("kör: reservtimme.ts bokfor <kedja> <tid> <källfil> | markera <kedja> <tid> <körning> <punkter> | ersatt <kedja> <tid> | las <kedja> <tid> | --sjalvtest"); process.exit(2); }
  } catch (e) { fel(e); }
}
