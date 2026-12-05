// DOMLOGGEN UR HINKEN: BEVISET OCH LÄSARENS GRUND (DECISIONS #1061, kort #709, körlistan C19).
// Kandidatens domlogg ny_kandidat_skugga raderas ur databasen efter 15 dygn (#1008). Arkivexporten lägger varje dygn i hinken (sql/083),
// och sedan 5/12 lämnar arkivdumpen (dygn_hamta) ut dem. Skriptet gör de två prov som #1061 kräver och skriver ingenting:
//   1. DYGN SOM DATABASEN HAR RADERAT. Det äldsta och det yngsta bokförda dygnet som är äldre än 15 dygn och borta ur databasen hämtas
//      genom den deployade funktionen och prövas mot exportens bokföring (arkiv_export_tabell): radantalet och filens sha256.
//   2. ETT DYGN PÅ BÅDA STÄLLENA. Det yngsta bokförda dygnet som databasen ännu bär helt hämtas ur hinken och jämförs med databasen rad
//      för rad (sträcka och timme: punkter, varnar, veto, torr och spridning), och summorna står bredvid varandra.
// hamtaDomloggen() och tolkaDygn() är vägen läsningarna 22/12 (#1009, #1063) tar för dygnen som databasen har raderat.
// Loggen är publik (#498): bara dygn, antal och summor. Självprovet utan databas och utan nät: --sjalvprov.
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";

export const TABELL = "ny_kandidat_skugga";
const MAX_DYGN = 70;          // the archive dump's cap per call (supabase/functions/arkivdump/delar.ts)
const RADERAS_EFTER = 15;     // day D leaves the database at D+15 03.50 UTC (DECISIONS #1008)
const DYGN_MS = 86_400_000;

export type Rad = { seg: string; t: number; punkter: number; varnar: number; veto: number; torr: number; spridning: number };
export type Sum = { rader: number; timmar: number; punkter: number; varnar: number; veto: number; torr: number; spridning: number; g: number; v: number };
export type Bokfort = { dag: string; rader: number; sha256: string };
const FALT = ["segment_id", "observed_at", "punkter", "varnar", "veto", "torr", "spridning"];

/** A day file from the bucket (sql/063 arkiv2_dygn): the first line is a JSON list of the column names, then one JSON list per row. */
export function tolkaDygn(text: string): Rad[] {
  const rader = text.split("\n").filter((l) => l !== "");
  if (!rader.length) throw new Error("dygnsfilen saknar rubrikrad");
  const kol: string[] = JSON.parse(rader[0]);
  const i: Record<string, number> = {};
  for (const f of FALT) { i[f] = kol.indexOf(f); if (i[f] < 0) throw new Error(`dygnsfilen saknar kolumnen ${f}`); }
  return rader.slice(1).map((l) => {
    const r = JSON.parse(l);
    const t = Date.parse(String(r[i.observed_at]));
    if (!Number.isFinite(t)) throw new Error("dygnsfilen har en rad utan läsbar tid");
    return { seg: String(r[i.segment_id]), t, punkter: Number(r[i.punkter]), varnar: Number(r[i.varnar]), veto: Number(r[i.veto]), torr: Number(r[i.torr]), spridning: Number(r[i.spridning]) };
  });
}

/** The sums of a day. G is the stretch-hours under the old rule (punkter − veto − torr − spridning > 0, DECISIONS #972), V those that warn. */
export function summera(rader: Rad[]): Sum {
  const s: Sum = { rader: 0, timmar: 0, punkter: 0, varnar: 0, veto: 0, torr: 0, spridning: 0, g: 0, v: 0 };
  const timmar = new Set<number>();
  for (const r of rader) {
    s.rader++; timmar.add(r.t);
    s.punkter += r.punkter; s.varnar += r.varnar; s.veto += r.veto; s.torr += r.torr; s.spridning += r.spridning;
    if (r.punkter - r.veto - r.torr - r.spridning > 0) s.g++;
    if (r.varnar > 0) s.v++;
  }
  s.timmar = timmar.size;
  return s;
}

/** Row by row, keyed on stretch and hour: rows only in the file, only in the database, and rows whose numbers differ. */
export function jamfor(fil: Rad[], db: Rad[]): { lika: number; olika: number; baraFilen: number; baraDatabasen: number } {
  const varde = (r: Rad) => `${r.punkter},${r.varnar},${r.veto},${r.torr},${r.spridning}`;
  const d = new Map(db.map((r) => [`${r.seg}|${r.t}`, varde(r)]));
  const ut = { lika: 0, olika: 0, baraFilen: 0, baraDatabasen: 0 };
  const sedda = new Set<string>();
  for (const r of fil) {
    const k = `${r.seg}|${r.t}`; sedda.add(k);
    if (!d.has(k)) ut.baraFilen++; else if (d.get(k) === varde(r)) ut.lika++; else ut.olika++;
  }
  for (const k of d.keys()) if (!sedda.has(k)) ut.baraDatabasen++;
  return ut;
}

export const alder = (dag: string, idag: string): number => Math.round((Date.parse(`${idag}T00:00:00Z`) - Date.parse(`${dag}T00:00:00Z`)) / DYGN_MS);

/** Which days to test: the oldest and the youngest booked day that is older than 15 days and gone from the database, and the youngest
 *  booked day the database still carries in full. `iDb` is the database's row count per UTC day. */
export function valjDygn(bok: Bokfort[], iDb: Map<string, number>, idag: string): { raderade: Bokfort[]; bada: Bokfort | null } {
  const ordnad = [...bok].filter((b) => b.rader > 0).sort((a, b) => a.dag.localeCompare(b.dag));
  const borta = ordnad.filter((b) => !iDb.has(b.dag) && alder(b.dag, idag) > RADERAS_EFTER);
  const kvar = ordnad.filter((b) => iDb.get(b.dag) === b.rader);
  const raderade = borta.length > 1 ? [borta[0], borta[borta.length - 1]] : borta;
  return { raderade, bada: kvar.length ? kvar[kvar.length - 1] : null };
}

/** The day files through the archive dump (dygn_hamta with `tabell`): the file's bytes and its text per day. */
export async function hamtaDomloggen(dagar: string[], fn: string, key: string, tabell: string = TABELL): Promise<Map<string, { gz: Buffer; text: string }>> {
  const ut = new Map<string, { gz: Buffer; text: string }>();
  for (let i = 0; i < dagar.length; i += MAX_DYGN) {
    const r = await fetch(`${fn}?lage=dygn_hamta`, { method: "POST", headers: { "x-halkvakt-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ dagar: dagar.slice(i, i + MAX_DYGN), tabell }) });
    const j = await r.json().catch(() => ({})) as { filer?: { dag: string; url: string }[]; fel?: string };
    // The function's own words go in the log: "ogiltig tabell" here means that the deployed function is older than DECISIONS #1061.
    if (!r.ok || !j.filer) throw new Error(`arkivdumpen svarade ${r.status}: ${String(j.fel ?? "inget svar").slice(0, 120)}`);
    for (const f of j.filer) {
      const b = await fetch(f.url);
      if (!b.ok) throw new Error(`dygnsfilen ${f.dag} svarade ${b.status}`);
      const gz = Buffer.from(await b.arrayBuffer());
      ut.set(f.dag, { gz, text: gunzipSync(gz).toString() });
    }
  }
  return ut;
}

const tal = (n: number) => n.toLocaleString("sv-SE").replace(/ | /g, " ");
const rad = (s: Sum) => `${tal(s.rader)} rader, ${s.timmar} timmar, punkter ${tal(s.punkter)}, varnar ${tal(s.varnar)}, veto ${tal(s.veto)}, torr ${tal(s.torr)}, spridning ${tal(s.spridning)}, G ${tal(s.g)}, med varning ${tal(s.v)}`;

async function huvud(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL krävs");
  if (!process.env.FN || !process.env.KEY) throw new Error("arkivdumpen krävs (FN, KEY)");
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
  await db.query("SET TimeZone = 'UTC'");
  let ok = true;
  try {
    const bok: Bokfort[] = (await db.query("SELECT dag::text AS dag, rader, sha256 FROM arkiv_export_tabell WHERE tabell = $1 ORDER BY dag", [TABELL])).rows
      .map((r: any) => ({ dag: String(r.dag), rader: Number(r.rader), sha256: String(r.sha256) }));
    const iDb = new Map<string, number>((await db.query(`SELECT observed_at::date::text AS dag, count(*)::int AS n FROM ${TABELL} GROUP BY 1`)).rows
      .map((r: any) => [String(r.dag), Number(r.n)]));
    const idag = new Date().toISOString().slice(0, 10);
    const { raderade, bada } = valjDygn(bok, iDb, idag);
    const dbDagar = [...iDb.keys()].sort();
    console.log(`DOMLOGGEN UR HINKEN (DECISIONS #1061) — ${new Date().toISOString().slice(0, 16)}Z, bara läsning`);
    console.log(`Bokförda dygn i hinken: ${bok.length}${bok.length ? ` (${bok[0].dag} till ${bok[bok.length - 1].dag})` : ""}. I databasen: ${dbDagar.length} dygn${dbDagar.length ? ` (${dbDagar[0]} till ${dbDagar[dbDagar.length - 1]})` : ""}.`);
    if (!raderade.length) throw new Error("inget bokfört dygn äldre än 15 dygn som databasen har raderat");
    if (!bada) throw new Error("inget bokfört dygn som databasen ännu bär helt");
    const filer = await hamtaDomloggen([...raderade, bada].map((b) => b.dag), process.env.FN, process.env.KEY);

    console.log("\n1. Dygn som databasen har raderat, hämtade genom arkivdumpen");
    for (const b of raderade) {
      const f = filer.get(b.dag);
      if (!f) { ok = false; console.log(`   ${b.dag}: FEL, ingen fil i svaret`); continue; }
      const rader = tolkaDygn(f.text), sha = createHash("sha256").update(f.gz).digest("hex") === b.sha256, antal = rader.length === b.rader;
      if (!sha || !antal) ok = false;
      console.log(`   ${b.dag} (${alder(b.dag, idag)} dygn gammalt, 0 rader i databasen): ${sha && antal ? "ok" : "FEL"}; bokfört ${tal(b.rader)} rader, sha256 lika: ${sha ? "ja" : "nej"}`);
      console.log(`      filen: ${rad(summera(rader))}`);
    }

    console.log(`\n2. Ett dygn på båda ställena: ${bada.dag}`);
    const f = filer.get(bada.dag);
    if (!f) { ok = false; console.log("   FEL, ingen fil i svaret"); }
    else {
      const fil = tolkaDygn(f.text);
      const dbr: Rad[] = (await db.query(`SELECT segment_id, extract(epoch FROM observed_at) * 1000 AS t, punkter, varnar, veto, torr, spridning FROM ${TABELL}
        WHERE observed_at >= $1::date AND observed_at < $1::date + 1`, [bada.dag])).rows
        .map((r: any) => ({ seg: String(r.segment_id), t: Number(r.t), punkter: Number(r.punkter), varnar: Number(r.varnar), veto: Number(r.veto), torr: Number(r.torr), spridning: Number(r.spridning) }));
      const j = jamfor(fil, dbr), sha = createHash("sha256").update(f.gz).digest("hex") === bada.sha256;
      const lika = sha && j.olika === 0 && j.baraFilen === 0 && j.baraDatabasen === 0 && j.lika === bada.rader;
      if (!lika) ok = false;
      console.log(`   filen:     ${rad(summera(fil))}`);
      console.log(`   databasen: ${rad(summera(dbr))}`);
      console.log(`   rad för rad: ${tal(j.lika)} lika, ${j.olika} olika, ${j.baraFilen} bara i filen, ${j.baraDatabasen} bara i databasen; sha256 lika: ${sha ? "ja" : "nej"} — ${lika ? "ok" : "FEL"}`);
    }
    console.log(ok ? "\nKLART: arkivdumpen lämnar ut domloggen för raderade dygn, och filen bär samma tal som databasen." : "\nFEL: se raderna ovan.");
  } finally { await db.end(); }
  if (!ok) process.exit(1);
}

// ── Självprovet: påhittade data, inga tal ur driften ──────────────────────────────────────────────────────────────────
function sjalvprov(): boolean {
  let ok = true;
  const k = (namn: string, fick: unknown, vantat: unknown) => {
    const lika = JSON.stringify(fick) === JSON.stringify(vantat); if (!lika) ok = false;
    console.log(`  ${lika ? "ok" : "FEL"}: ${namn}${lika ? "" : ` — fick ${JSON.stringify(fick)}, väntat ${JSON.stringify(vantat)}`}`);
  };
  const kastar = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
  console.log("SJÄLVPROV — domloggen ur hinken (DECISIONS #1061)\n");
  const T = Date.parse("2026-11-18T03:00:00Z"), H = 3_600_000;
  // The columns in another order than FALT, with columns the reader does not use in between, as in the real table.
  const fil = '["segment_id","observed_at","skriven_at","punkter","varnar","veto","torr","vat","pb_min","spridning"]\n'
    + '["A","2026-11-18T03:00:00+00:00","2026-11-18T03:20:00+00:00",10,0,1,4,true,-1.5,2]\n'
    + '["B","2026-11-18T03:00:00+00:00","2026-11-18T03:20:00+00:00",5,3,0,2,false,-0.2,0]\n'
    + '["A","2026-11-18T04:00:00+00:00","2026-11-18T04:20:00+00:00",4,0,0,2,true,-0.1,2]\n'
    + '["C","2026-11-18T03:00:00+00:00","2026-11-18T03:20:00+00:00",3,0,3,0,true,-0.4,0]\n';
  const r = tolkaDygn(fil);
  k("dygnsfilen tolkas efter rubrikraden", r, [
    { seg: "A", t: T, punkter: 10, varnar: 0, veto: 1, torr: 4, spridning: 2 },
    { seg: "B", t: T, punkter: 5, varnar: 3, veto: 0, torr: 2, spridning: 0 },
    { seg: "A", t: T + H, punkter: 4, varnar: 0, veto: 0, torr: 2, spridning: 2 },
    { seg: "C", t: T, punkter: 3, varnar: 0, veto: 3, torr: 0, spridning: 0 }]);
  k("ett tomt dygn (bara rubrikraden) ger inga rader", tolkaDygn(fil.split("\n")[0] + "\n").length, 0);
  k("en fil utan rubrikrad fäller", kastar(() => tolkaDygn("")), true);
  k("en fil utan kolumnen varnar fäller", kastar(() => tolkaDygn('["segment_id","observed_at","punkter","veto","torr","spridning"]\n')), true);
  k("en rad utan läsbar tid fäller", kastar(() => tolkaDygn(fil.replace("2026-11-18T04:00:00+00:00", "i natt"))), true);
  // A at 03: 10 − 1 − 4 − 2 = 3 points left under the old rule (G) but none warns: the silenced kind. A at 04: 4 − 2 − 2 = 0, the spread block takes the last two, not G. C at 03: all three vetoed, not G.
  k("summorna: G är varnar eller uppehåll, V är varnar", summera(r), { rader: 4, timmar: 2, punkter: 22, varnar: 3, veto: 4, torr: 8, spridning: 4, g: 2, v: 1 });
  k("jämförelsen: samma rader i annan ordning är lika", jamfor(r, [r[2], r[0], r[3], r[1]]), { lika: 4, olika: 0, baraFilen: 0, baraDatabasen: 0 });
  k("jämförelsen: ett tal skiljer, en rad saknas i databasen, en finns bara där",
    jamfor(r, [{ ...r[0], varnar: 1 }, r[1], { ...r[2], seg: "D" }, r[3]]), { lika: 2, olika: 1, baraFilen: 1, baraDatabasen: 1 });
  k("åldern i dygn", [alder("2026-11-19", "2026-12-05"), alder("2026-11-20", "2026-12-05")], [16, 15]);
  const bok: Bokfort[] = ["2026-11-06", "2026-11-12", "2026-11-19", "2026-11-20", "2026-12-02", "2026-12-03", "2026-12-04"].map((dag) => ({ dag, rader: 100, sha256: "x" }));
  bok.push({ dag: "2026-11-05", rader: 0, sha256: "x" });
  // 20/11 is exactly 15 days old and already gone: not older than 15 days. 4/12 is still being written: the database has more rows.
  const iDb = new Map([["2026-12-02", 100], ["2026-12-03", 100], ["2026-12-04", 130], ["2026-12-05", 40]]);
  const v = valjDygn(bok, iDb, "2026-12-05");
  k("valet: det äldsta och det yngsta raderade dygnet över 15 dygn, och det yngsta som databasen bär helt",
    [v.raderade.map((b) => b.dag), v.bada?.dag], [["2026-11-06", "2026-11-19"], "2026-12-03"]);
  k("valet: ett dygn som databasen ännu bär räknas inte som raderat, hur gammalt det än är",
    valjDygn(bok, new Map([["2026-11-06", 100]]), "2026-12-05").raderade.map((b) => b.dag), ["2026-11-12", "2026-11-19"]);
  k("valet: inget att pröva ger tomt", [valjDygn([], new Map(), "2026-12-05").raderade.length, valjDygn([], new Map(), "2026-12-05").bada], [0, null]);
  k("talen skrivs med mellanslag", tal(13842), "13 842");
  console.log(ok ? "\nSJÄLVPROVET OK" : "\nSJÄLVPROVET FÄLLER");
  return ok;
}

if (process.argv.includes("--sjalvprov")) process.exit(sjalvprov() ? 0 : 1);
else if (import.meta.url === `file://${process.argv[1]}`) huvud().catch((e) => { console.error(`fel: ${e instanceof Error ? e.message.split("\n")[0] : "okänt"}`); process.exit(1); });
