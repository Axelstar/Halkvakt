// APPENS BRYTARE (DECISIONS #1168, Bengts förslag 20/12). Knappen är .github/workflows/appbrytaren.yml.
//   node --experimental-strip-types scripts/appbrytaren.ts las|av|pa <namn>
//   node --experimental-strip-types scripts/appbrytaren.ts --sjalvtest
// Vem som trycker kommer ur AKTOR (github.actor): 895845 är Bengt och Axelstar är Axel, alla andra avvisas. Claude trycker med
// Bengts konto och räknas som Bengt, och trycker bara på Bengts eller Axels uttryckliga ord. Ett tryck är en rad i app_brytare
// (sql/208); läget per namn är det senaste trycket, utan tryck standardläget (APP_BRYTARE, allt på). Ändras läget körs
// publiceringen direkt, så att live.json bär det nya läget; appen läser det vid nästa hämtning. Kommandot skrivs aldrig ut.
import { APP_BRYTARE, APP_RAKNARORD, appBrytareLage } from "../publish/snapshot-core.ts";

export const AKTORER: Record<string, "bengt" | "axel"> = { "895845": "bengt", Axelstar: "axel" };
export const ATGARDER = ["las", "av", "pa"] as const;
/** Namnen som går att trycka: de tolv brytarna och räknarens ord (brytare nr 11). */
export const NAMN = [...Object.keys(APP_BRYTARE), ...APP_RAKNARORD.map((o) => `raknare_av_${o}`)];

/** Läget i tabellen för ett tryck: av och pa på en brytare är false och true; på ett räknarord stänger "av" ordet (true). */
export function tryckLage(namn: string, atgard: "av" | "pa"): boolean {
  return namn.startsWith("raknare_av_") ? atgard === "av" : atgard === "pa";
}

if (process.argv[2] === "--sjalvtest") {
  const fel: string[] = [];
  if (AKTORER["895845"] !== "bengt" || AKTORER["Axelstar"] !== "axel" || AKTORER["axelstar"] !== undefined) fel.push("kontona");
  if (NAMN.length !== 19 || Object.keys(APP_BRYTARE).length !== 13) fel.push(`namnen (${NAMN.length})`);
  if (!Object.values(APP_BRYTARE).every((v) => v === true)) fel.push("allt ska vara på som standard");
  const l = appBrytareLage({ ring: false, raknare_av_vila: true, okand: false });
  if (l.ring !== false || l.avlasning !== true || "okand" in l || JSON.stringify(l.raknare_av) !== '["vila"]') fel.push("läget");
  if (tryckLage("ring", "av") !== false || tryckLage("raknare_av_vila", "av") !== true) fel.push("tryckets läge");
  if (fel.length) { console.error(`appbrytaren: självtestet föll — ${fel.join("; ")}`); process.exit(1); }
  console.log("✓ appbrytaren: två konton, tretton brytare och sex räknarord, allt på som standard, okända namn utelämnas");
  process.exit(0);
}

const atgard = process.argv[2] as (typeof ATGARDER)[number];
const namn = process.argv[3] ?? "";
if (!ATGARDER.includes(atgard)) { console.error(`appbrytaren: okänd åtgärd "${atgard}" — tillåtna: ${ATGARDER.join(", ")}`); process.exit(1); }
if (atgard !== "las" && !NAMN.includes(namn)) { console.error(`appbrytaren: okänt namn "${namn}" — tillåtna: ${NAMN.join(", ")}`); process.exit(1); }
const vem = AKTORER[process.env.AKTOR ?? ""];
if (!vem) { console.error(`appbrytaren: kontot "${process.env.AKTOR}" får inte trycka — bara Bengt (895845) och Axel (Axelstar)`); process.exit(1); }
if (!process.env.DATABASE_URL) { console.error("appbrytaren: DATABASE_URL saknas"); process.exit(1); }

const { default: pg } = await import("pg");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
const lage = async () => appBrytareLage((await pool.query(`SELECT app_brytare_lage() AS l`)).rows[0].l ?? {});
try {
  const fore = await lage();
  if (atgard !== "las") {
    await pool.query(`INSERT INTO app_brytare (namn, lage, vem, korning) VALUES ($1, $2, $3, $4)`,
      [namn, tryckLage(namn, atgard), vem, process.env.GITHUB_RUN_ID ?? null]);
  }
  const efter = await lage();
  console.log(`appbrytaren: ${atgard}${namn ? ` ${namn}` : ""} av ${vem}`);
  for (const n of Object.keys(APP_BRYTARE)) console.log(`  ${efter[n] ? "PÅ" : "AV"}  ${n}`);
  console.log(`  räknarord avstängda: ${(efter.raknare_av as string[]).join(", ") || "inga"}`);
  if (JSON.stringify(efter) !== JSON.stringify(fore)) {
    const j = await pool.query(`SELECT jobname, command FROM cron.job WHERE command LIKE '%functions/v1/publicera%' AND command !~ 'land='`);
    if (j.rows.length !== 1) { console.error(`appbrytaren: hittade ${j.rows.length} publiceringsjobb — läget publiceras vid nästa tiominutersslag`); process.exitCode = 1; }
    else { await pool.query(j.rows[0].command); console.log(`publiceringen startad direkt (${j.rows[0].jobname}); kommandot skrivs aldrig ut`); }
  }
} finally {
  await pool.end();
}
