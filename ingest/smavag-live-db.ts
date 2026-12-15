// SMÅVÄGSRÖSTEN — timmens rader till databasen (DECISIONS #828, kort #647; sql/105). kuvos-smavag-timme.yml kör den efter del B och
// kuvösens regel D (fysik/ny_kandidat/smavag_drift.py rader). En timme skrivs i en transaktion: timmens gamla rader bort, de nya in och
// körningens rad sist, så att regeln aldrig ser en halv timme (smavag_timme() kräver körningens rad). Rader äldre än sex timmar gallras.
// Laddaren rör aldrig brytarna. Loggen säger bara klart eller fel (DECISIONS #768: inga antal, lägen eller tal).
//   node --experimental-strip-types ingest/smavag-live-db.ts lagen <ut.csv>                  punkternas lägen, som del B:s punktfil
//   node --experimental-strip-types ingest/smavag-live-db.ts skriv <rader.csv> <tid> <antal>  rader.csv: punkt,ned
//   node --experimental-strip-types ingest/smavag-live-db.ts underlag <ut.csv> <tid>          taktens underlag (kuvösen F55, F50 §7 punkt 3):
//       regelns varnande punkter i timmen, med N3 och radarns medel i biten, så att takten kan räknas med och utan radarn sedan
//       radar_smavag gallrats. Är timmen inte regelns (smavag_timme()) skrivs ingenting, kod 3. Filen går bara till den privata hinken.
//       Sedan sql/163 (DECISIONS #1079) bär varje rad också `station`: 1 när punkten har stationsfukt, annars 0, och alltid 0 med
//       brytaren av. Raden säger då vad som väckte rösten: prognosen (ned), radarn (radar_mmh) eller stationen.
//       Regeln och stationsfukten läses var för sig och slås ihop här, i en ögonblicksbild (DECISIONS #1120).
//   node --experimental-strip-types ingest/smavag-live-db.ts jamfor <tid>                    regeln utanför databasen (smavag-regel.ts,
//       DECISIONS #843, kuvösen F57 §9 punkt 3) mot smavag_regel() för samma timme, i samma ögonblicksbild: lika (kod 0), olika (kod 1)
//       eller timmen är inte regelns (kod 3). Bara utfallet skrivs, inga punkter eller tal.
//   node --experimental-strip-types ingest/smavag-live-db.ts --sjalvtest
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { radarPerBit, stationsfukt, varnande, type Punkt } from "./smavag-regel.ts";

export type Rad = { punkt: string; ned: boolean };

/** Filens rader, prövade: driftens r-id, ned 0 eller 1, och inget id två gånger. Kastar vid första felet. */
export function lasRader(text: string): Rad[] {
  const [rubrik, ...rr] = text.trim().split(/\r?\n/u);
  if (rubrik !== "punkt,ned") throw new Error("rubriken är inte punkt,ned");
  const sedda = new Set<string>();
  return rr.map((r, i) => {
    const [punkt, ned] = r.split(",");
    if (!/^r\d{5,}$/u.test(punkt)) throw new Error(`rad ${i + 2}: id:t är inget r-id`);
    if (ned !== "0" && ned !== "1") throw new Error(`rad ${i + 2}: ned är inte 0 eller 1`);
    if (sedda.has(punkt)) throw new Error(`rad ${i + 2}: id:t står två gånger`);
    sedda.add(punkt);
    return { punkt, ned: ned === "1" };
  });
}

export const SATS = {
  lagen: `SELECT punkt, lat, lon FROM smavagspunkt ORDER BY punkt`,
  rensa: `DELETE FROM smavag_live WHERE tid = $1::timestamptz`,
  skriv: `INSERT INTO smavag_live (tid, punkt, ned) SELECT $1::timestamptz, u.p, u.n FROM unnest($2::text[], $3::boolean[]) AS u(p, n)`,
  korning: `INSERT INTO smavag_korning (tid, punkter, skriven_at) VALUES ($1::timestamptz, $2::int, now())
    ON CONFLICT (tid) DO UPDATE SET punkter = EXCLUDED.punkter, skriven_at = EXCLUDED.skriven_at`,
  gallra: `DELETE FROM smavag_live WHERE tid < now() - interval '6 hours'`,
  timmen: `SELECT coalesce(smavag_timme() = $1::timestamptz, false) AS ok`,
  // Utan timmen som villkor (#1137): regeln läser bara smavag_timme(), och satsen timmen ovan har prövat att den är $1 i samma
  // ögonblicksbild. Med $1 i satsen räknade databasen strax efter skrivningen med en rad i stället för hela timmen, eftersom statistiken
  // inte kände den, och kunde välja en slinga som läser om stationsfukten för varje punkt. Rösten (smavag_talar) läser regeln som här.
  underlag: `SELECT r.punkt, r.ned, r.radar_mmh FROM smavag_regel() r WHERE r.utfall = 'varnar' ORDER BY r.punkt COLLATE "C"`,
  // Stationsfukten (sql/163, DECISIONS #1079). Före migrationen finns funktionen inte, och då har ingen punkt station. Den kopplas
  // aldrig till regeln i samma sats (#1120): strax efter timmens skrivning känner databasens statistik inte timmen och räknar med en
  // rad, och då lästes hela stationsfukten om för varje varnande punkt. 9/12–13/12 föll omkring var tredje timme på två minuter.
  finnsStation: `SELECT to_regprocedure('smavag_stationsfukt()') IS NOT NULL AS ja`,
  station: `SELECT punkt FROM smavag_stationsfukt()`,
  // Jämförelsens råvaror, utan regelns gränser: timmens rader med punkternas väg och ordning, all radar som står kvar efter gallringen,
  // och transaktionens now(), som smavag_regel() räknar fönstret från. Brytarna läses inte (laddaren rör dem aldrig): sql/105 kräver
  // en brytare för punktens grupp, så en grupp utan brytare ger "olika", och det är ett fel värt att se.
  jamforRader: `SELECT l.punkt, l.ned, p.vag, p.ordning FROM smavag_live l JOIN smavagspunkt p ON p.punkt = l.punkt
    WHERE l.tid = $1::timestamptz`,
  jamforRadar: `SELECT bit, observed_at, rate_mean_mmh::text AS mmh FROM radar_smavag`,
  // Stationsfuktens råvaror (sql/163): brytaren, som här ändrar utfallet och därför läses (men aldrig skrivs), paren för timmens
  // punkter och varje stations senaste rad med regn eller snö. Dygnet är råvarans fönster, inte regelns: sex timmar räknar kopian.
  jamforBrytare: `SELECT pa FROM smavag_stationsbrytare`,
  jamforPar: `SELECT sp.punkt, sp.station_id FROM smavag_stationspar sp JOIN smavag_live l ON l.punkt = sp.punkt WHERE l.tid = $1::timestamptz`,
  jamforNederbord: `SELECT w.station_id, max(w.sample_time) AS senast FROM weather_observations w
    WHERE w.sample_time > now() - interval '24 hours' AND (w.rain_sum_mm > 0 OR w.snow_wateq_mm > 0) GROUP BY w.station_id`,
  nu: `SELECT now() AS nu`,
};

/** Underlagets fil: punkt, ned (1 eller 0), radarns medel i biten (tomt utan radarrad) och station (1 eller 0, sql/163). */
export function underlagCsv(rr: { punkt: string; ned: boolean; radar_mmh: string | number | null; station: boolean }[]): string {
  return "punkt,ned,radar_mmh,station\n" + rr.map((r) => `${r.punkt},${r.ned ? 1 : 0},${r.radar_mmh ?? ""},${r.station ? 1 : 0}\n`).join("");
}

type Klient = { query: (s: string, p?: unknown[]) => Promise<unknown> };

/** En timme i en transaktion, och sedan gallringen. Samma timme en gång till ersätter den. */
export async function skrivTimme(c: Klient, tid: string, rader: Rad[], punkter: number): Promise<void> {
  await c.query("BEGIN");
  try {
    await c.query(SATS.rensa, [tid]);
    await c.query(SATS.skriv, [tid, rader.map((r) => r.punkt), rader.map((r) => r.ned)]);
    await c.query(SATS.korning, [tid, punkter]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  }
  await c.query(SATS.gallra);
}

/** Regelns varnande punkter med stationsfukten bredvid. Anroparen håller transaktionen (samma now() och samma rader i båda) och har
 *  prövat att timmen är regelns. Faller en sats säger felet vilken. */
async function underlaget(c: Klient, finns: boolean): Promise<string> {
  const rows = (namn: string, s: string) => c.query(s).then((r: any) => r.rows as any[], (e) => { throw new Error(`${namn}: ${e?.message ?? e}`); });
  const varnar = await rows("regeln", SATS.underlag);
  const station = new Set<string>(finns ? (await rows("stationsfukten", SATS.station)).map((r) => r.punkt) : []);
  return underlagCsv(varnar.map((r) => ({ ...r, station: station.has(r.punkt) })));
}

/** Timmens underlag, eller null när timmen inte är regelns (för gammal, ofullständig eller en annan). I en ögonblicksbild
 *  (REPEATABLE READ), så att regeln och stationsfukten räknar på samma now() och samma mätningar. */
export async function underlag(c: Klient, tid: string): Promise<string | null> {
  await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    if (!((await c.query(SATS.timmen, [tid])) as any).rows[0].ok) return null;
    return await underlaget(c, ((await c.query(SATS.finnsStation)) as any).rows[0].ja);
  } finally {
    await c.query("COMMIT").catch(() => {});
  }
}

/** Regeln utanför databasen mot smavag_regel() för timmen, i en ögonblicksbild (REPEATABLE READ: samma now() och samma radar i båda).
 *  true när underlagen är lika, false när de skiljer, null när timmen inte är regelns. */
export async function jamfor(c: Klient, tid: string): Promise<boolean | null> {
  await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  try {
    const rows = async (s: string, p?: unknown[]) => ((await c.query(s, p)) as any).rows as any[];
    if (!(await rows(SATS.timmen, [tid]))[0].ok) return null;
    const finns = (await rows(SATS.finnsStation))[0].ja;
    const db = await underlaget(c, finns);
    const nu = new Date((await rows(SATS.nu))[0].nu);
    const rader = await rows(SATS.jamforRader, [tid]);
    const punkter = new Map<string, Punkt>(rader.map((r) => [r.punkt, { vag: r.vag, ordning: Number(r.ordning) }]));
    const radar = radarPerBit((await rows(SATS.jamforRadar)).map((r) => ({ bit: r.bit, observed_at: new Date(r.observed_at), rate_mean_mmh: Number(r.mmh) })), nu);
    // Stationsfukten räknas bara med brytaren på, som i sql/163; med den av är mängden tom och inget mer läses.
    const station = finns && (await rows(SATS.jamforBrytare))[0]?.pa
      ? stationsfukt(await rows(SATS.jamforPar, [tid]), (await rows(SATS.jamforNederbord)).map((r) => ({ station_id: r.station_id, senast: new Date(r.senast) })), nu)
      : new Set<string>();
    const egen = underlagCsv(varnande(rader.map((r) => ({ punkt: r.punkt, ned: r.ned })), punkter, radar, station));
    // Radarns medel jämförs som tal: databasen skriver numeric med sin egen decimalform, kopian med JavaScripts.
    const tal = (t: string) => t.split("\n").map((r) => r.split(",")).map(([p, n, m, s]) => [p, n, m === "" || m === undefined ? m : String(Number(m)), s].join(","));
    return JSON.stringify(tal(db)) === JSON.stringify(tal(egen));
  } finally {
    await c.query("COMMIT").catch(() => {});
  }
}

async function klient<T>(f: (c: any) => Promise<T>): Promise<T> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL saknas");
  const pg = (await import("pg")).default;
  const pool = new pg.Pool({ connectionString: url, max: 1, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });
  const c = await pool.connect();
  try { return await f(c); } finally { c.release(); await pool.end(); }
}

function sjalvtest(): number {
  const fel: string[] = [];
  const vagra = (t: string, namn: string) => { try { lasRader(t); fel.push(`släppte igenom: ${namn}`); } catch { /* väntat */ } };
  const r = lasRader("punkt,ned\nr00001,1\nr00002,0\n");
  if (r.length !== 2 || r[0].ned !== true || r[1].ned !== false || r[1].punkt !== "r00002") fel.push("två riktiga rader");
  if (lasRader("punkt,ned\n").length !== 0) fel.push("en timme utan rader är tillåten");
  vagra("sid,ned\nr00001,1\n", "fel rubrik");
  vagra("punkt,ned\nv00001,1\n", "ett v-id");
  vagra("punkt,ned\nB00001,1\n", "ett B-id");
  vagra("punkt,ned\nr00001,2\n", "ned 2");
  vagra("punkt,ned\nr00001,1\nr00001,0\n", "dubblett");
  // Stationsbrytaren läses i jämförelsen (den ändrar utfallet) men skrivs aldrig; gruppernas brytare rörs inte alls.
  const { jamforBrytare, ...ovriga } = SATS;
  if (!/smavag_live/.test(SATS.skriv) || !/smavag_korning/.test(SATS.korning) || /brytare|vagpunkt\b|ny_kandidat/.test(Object.values(ovriga).join(" ").replace(/smavagspunkt/g, ""))
      || jamforBrytare !== "SELECT pa FROM smavag_stationsbrytare")
    fel.push("satserna rör annat än småvägstabellerna");
  if (underlagCsv([{ punkt: "r00001", ned: true, radar_mmh: null, station: false }, { punkt: "r00002", ned: false, radar_mmh: "0.25", station: true }]) !==
      "punkt,ned,radar_mmh,station\nr00001,1,,0\nr00002,0,0.25,1\n") fel.push("underlagets rader");
  if (underlagCsv([]) !== "punkt,ned,radar_mmh,station\n") fel.push("ett underlag utan varnande punkter är bara rubriken");
  if (!/utfall = 'varnar'/.test(SATS.underlag) || /0[.,]1\b/.test(SATS.underlag)) fel.push("underlaget tar regelns utfall, utan egen radargräns");
  if (/\$1|\btid\b/.test(SATS.underlag)) fel.push("underlagets sats bär timmen som villkor (#1137)");
  if (SATS.station !== "SELECT punkt FROM smavag_stationsfukt()") fel.push("stationsfukten läses som den är, utan egna gränser");
  if (Object.values(SATS).some((x) => /smavag_regel\(\)/.test(x) && /smavag_stationsfukt\(\)/.test(x)))
    fel.push("regeln och stationsfukten står i samma sats (#1120)");
  if (/interval|0[.,]1\b|>=/.test(SATS.jamforRader + SATS.jamforRadar)) fel.push("jämförelsens råvaror bär ingen egen gräns eller eget fönster");
  if (/interval|>=|hours/.test(SATS.jamforPar) || !/interval '24 hours'/.test(SATS.jamforNederbord) || /'6 hours'/.test(SATS.jamforNederbord))
    fel.push("stationsfuktens råvaror: paren utan gräns, och nederbörden över ett dygn, inte regelns sex timmar");
  console.log(`självtest smavag-live-db: ${fel.length ? "FEL" : "klart"}`);
  for (const f of fel) console.log(`  ${f}`);
  return fel.length ? 1 : 0;
}

// Bara när filen körs, inte när integrationsprovet importerar satserna.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [kmd, a, b, n] = process.argv.slice(2);
  const fel = (e: any) => { console.error(`smavag-live-db: ${String(e?.message ?? e).slice(0, 200)}`); process.exit(1); };
  if (kmd === "--sjalvtest") process.exit(sjalvtest());
  else if (kmd === "lagen" && a) {
    klient(async (c) => {
      const r = await c.query(SATS.lagen);
      writeFileSync(a, "sid,lat,lon\n" + r.rows.map((x: any) => `${x.punkt},${x.lat},${x.lon}`).join("\n") + (r.rows.length ? "\n" : ""));
      console.log("småvägspunkternas lägen: klart");
    }).catch(fel);
  } else if (kmd === "skriv" && a && /^\d{4}-\d\d-\d\dT\d\d:00:00Z$/u.test(b ?? "") && /^\d+$/u.test(n ?? "")) {
    klient(async (c) => { await skrivTimme(c, b, lasRader(readFileSync(a, "utf8")), Number(n)); console.log("småvägsraderna: klart"); }).catch(fel);
  } else if (kmd === "underlag" && a && /^\d{4}-\d\d-\d\dT\d\d:00:00Z$/u.test(b ?? "")) {
    klient(async (c) => {
      const u = await underlag(c, b);
      if (u === null) { console.log("underlaget: timmen är inte regelns"); process.exit(3); }
      writeFileSync(a, u);
      console.log("underlaget: klart");
    }).catch(fel);
  } else if (kmd === "jamfor" && /^\d{4}-\d\d-\d\dT\d\d:00:00Z$/u.test(a ?? "")) {
    klient(async (c) => {
      const lika = await jamfor(c, a);
      if (lika === null) { console.log("jämförelsen: timmen är inte regelns"); process.exit(3); }
      console.log(`jämförelsen med databasens regel: ${lika ? "lika" : "OLIKA"}`);
      process.exit(lika ? 0 : 1);
    }).catch(fel);
  } else { console.error("lagen <ut.csv> | skriv <rader.csv> <tid> <antal> | underlag <ut.csv> <tid> | jamfor <tid> | --sjalvtest"); process.exit(2); }
}
