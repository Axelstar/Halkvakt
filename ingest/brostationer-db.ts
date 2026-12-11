// BROARNA MED EN STATION PÅ BRON — laddaren (DECISIONS #1101 steg 2; sql/181; halkvakt-kuvos F108). Läser kuvösens driftlista genom
// överlägget och håller tabellen bro_egen_station lika med den: nya och ändrade rader skrivs, rader som inte längre står i listan tas
// bort, allt i en transaktion. Bengt 11/12: listan läses ur kuvösen, inte ur det publika repot. Loggen säger bara klart eller fel:
// inga antal, broar eller stationer här.
//   node --experimental-strip-types ingest/brostationer-db.ts ladda [kuvos/brostationer-drift-2026-12.json]
//   node --experimental-strip-types ingest/brostationer-db.ts --sjalvtest
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

export const LISTA = fileURLToPath(new URL("../kuvos/brostationer-drift-2026-12.json", import.meta.url));

export type BroRad = { bro: string; station: string; huvud: string };

/** Listans rader, prövade: id:n är siffror, huvudstationen är stationen själv eller, för en fjärryta, id:t utan 100, och ingen bro
 *  står två gånger. Kastar vid första felet. Samma krav som tabellens CHECK i sql/181. */
export function rader(lista: { rader?: unknown }): BroRad[] {
  if (!Array.isArray(lista.rader) || !lista.rader.length) throw new Error("listan saknar rader");
  const sedda = new Set<string>();
  return lista.rader.map((x: any, i) => {
    const r = { bro: String(x?.bro), station: String(x?.station), huvud: String(x?.huvud) };
    const fel = (v: string) => { throw new Error(`rad ${i + 1}: ${v}`); };
    if (![r.bro, r.station, r.huvud].every((v) => /^[0-9]+$/.test(v))) fel("ett id är inte siffror");
    if (r.huvud !== r.station && r.station !== `${r.huvud}100`) fel("huvudstationen hör inte till stationen");
    if (sedda.has(r.bro)) fel("bron står två gånger");
    sedda.add(r.bro);
    return r;
  });
}

export const SATS = {
  skriv: `INSERT INTO bro_egen_station (bro, station, huvud)
    SELECT * FROM unnest($1::text[], $2::text[], $3::text[])
    ON CONFLICT (bro) DO UPDATE SET station = EXCLUDED.station, huvud = EXCLUDED.huvud
    WHERE (bro_egen_station.station, bro_egen_station.huvud) IS DISTINCT FROM (EXCLUDED.station, EXCLUDED.huvud)`,
  ta_bort: `DELETE FROM bro_egen_station WHERE NOT (bro = ANY($1::text[]))`,
};

async function ladda(fil: string) {
  const r = rader(JSON.parse(readFileSync(fil, "utf8")));
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL saknas");
  const pg = (await import("pg")).default;
  const pool = new pg.Pool({ connectionString: url, max: 1, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query(SATS.skriv, [r.map((x) => x.bro), r.map((x) => x.station), r.map((x) => x.huvud)]);
    await c.query(SATS.ta_bort, [r.map((x) => x.bro)]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
    await pool.end();
  }
  console.log("broarna med egen station: klart");
}

function sjalvtest(): number {
  const fel: string[] = [];
  const bra = { bro: "1001", station: "215100", huvud: "215" };
  try {
    const r = rader({ rader: [bra, { bro: "1002", station: "300", huvud: "300" }] });
    if (r.length !== 2 || r[0].huvud !== "215" || r[1].station !== "300") fel.push("två riktiga rader");
  } catch (e) { fel.push(`två riktiga rader föll: ${(e as Error).message}`); }
  for (const [namn, x] of [["bro utan siffror", { ...bra, bro: "way/1" }], ["huvudstation som inte hör till", { ...bra, huvud: "216" }],
    ["fjärryta utan 100", { ...bra, station: "215200" }], ["tomt id", { ...bra, station: "" }]] as const) {
    try { rader({ rader: [x] }); fel.push(`släppte igenom: ${namn}`); } catch { /* väntat */ }
  }
  try { rader({ rader: [bra, { ...bra, station: "400", huvud: "400" }] }); fel.push("släppte igenom: en bro två gånger"); } catch { /* väntat */ }
  try { rader({ rader: [] }); fel.push("släppte igenom: tom lista"); } catch { /* väntat */ }
  if (!SATS.skriv.includes("ON CONFLICT (bro)") || !SATS.ta_bort.startsWith("DELETE FROM bro_egen_station") ||
      /weather|stadspunkt|vagpunkt/.test(SATS.skriv + SATS.ta_bort))
    fel.push("satserna rör annat än bro_egen_station");
  console.log(`självtest brostationer-db: ${fel.length ? "FEL" : "klart"}`);
  for (const f of fel) console.log(`  ${f}`);
  return fel.length ? 1 : 0;
}

// Bara när filen körs, inte när integrationsprovet importerar satserna.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [kmd, fil] = process.argv.slice(2);
  if (kmd === "--sjalvtest") process.exit(sjalvtest());
  else if (kmd === "ladda") ladda(fil ?? LISTA).catch((e) => { console.error(`brostationer-db: ${String(e?.message ?? e).slice(0, 200)}`); process.exit(1); });
  else { console.error("ladda [fil] eller --sjalvtest"); process.exit(2); }
}
