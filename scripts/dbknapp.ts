// DB-knappen (kort #83/#78-läxan, 9/9): kör en SQL-fil ur repot mot databasen, eller
// vakthundens larmprov — utan SQL-editorn. Deploy-tokenen får inte röra databasen (#86), men
// DATABASE_URL i Actions-secrets får det redan (ingesten migrerar med den). Skillnaden mot
// auto-migrationen i ingest/db.ts: det här är ett MEDVETET TRYCK av en människa, inte nästa
// timkörning — ett cron-jobb ska skapas av någon som vet att det skapas (DECISIONS #87).
//
//   las --bevis "SQL"                läser: kör varje bevisrad i EN transaktion som är READ ONLY och
//                                    alltid rullas tillbaka. Knappens standard sedan 1/10 (kort #263):
//                                    en läsning får inte kunna ändra ett cron-jobb.
//   migrera <fil> [--bevis "SQL"]   kör filen i en transaktion, kör sedan varje bevisrad
//                                    (radbrutna SQL-satser) och skriver ut resultatraderna.
//   larmprov [flagga]                 läser vakthundens eget cron-kommando ur cron.job, lägger
//                                    prov-flaggan på URL:en och kör det — nyckeln passerar
//                                    aldrig en logg. Flaggor (vitlista): larmprov (standard,
//                                    framkallar ett fel ⇒ issue `vakthund`) och vinterprov
//                                    (framkallar vinterordslarmet, kort #52 ⇒ issue
//                                    `vinterord-prov`), frostprov (framkallar frostlarmet,
//                                    kort #89 ⇒ issue `frostlarm-prov`), matvaktprov (framkallar
//                                    mätvaktens larm, kort #101 ⇒ issue `matvakt`) och kassaprov
//                                    (framkallar kassavaktens larm, kort #152 ⇒ issue `kassavakt`) och databasprov
//                                    (framkallar databasvaktens larm, grepp 3 ⇒ issue `vakthund`).
//                                    Beviset är issuen, inte utskriften.
import pg from "pg";
import { readFileSync } from "node:fs";
import { testarvakt } from "./testarvakt.ts";
import { nyckelvakt } from "./nyckelvakt.ts";

/** Skriver ut svaret på en bevis- eller lässats — utom rader ur testartabellerna (kort #315, DECISIONS #498) och svar som
 *  bär en nyckel (DECISIONS #570). */
function skrivSvar(sats: string, r: pg.QueryResult): void {
  const vagrat = testarvakt(sats, r.fields ?? [], r.rows.length) ?? nyckelvakt(JSON.stringify(r.rows));
  if (vagrat) { console.log(`  ${vagrat}`); process.exitCode = 1; return; }
  for (const row of r.rows) console.log("  " + JSON.stringify(row));
  if (!r.rows.length) console.log("  (inga rader)");
}

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL not set"); process.exit(1); }
const [atgard, arg] = process.argv.slice(2);
const bevisIdx = process.argv.indexOf("--bevis");
const bevis = bevisIdx > 0 ? process.argv[bevisIdx + 1] ?? "" : "";
const pool = new pg.Pool({ connectionString: url, max: 1, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });

try {
  if (atgard === "migrera") {
    // fysik/live/*.sql är halkvakt-kuvos räkningar, ovanpå utcheckningen (DECISIONS #782): bara filens längd skrivs ut, och ett fel
    // visas med sin kod men utan meddelandet, som kan citera filen. Loggen här är publik.
    const privat = /^fysik\/live\/[a-z0-9_]+\.sql$/.test(arg ?? "");
    if (!arg || !(/^sql\/\d{3}_[a-z0-9_]+\.sql$/.test(arg) || privat)) { console.error(`migrera: ange en fil som sql/033_kamerafacit.sql eller fysik/live/kandidat_snabb.sql (fick "${arg ?? ""}") — ingen standardfil sedan 1/10 (kort #263)`); process.exit(1); }
    const text = readFileSync(new URL(`../${arg}`, import.meta.url), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(text);
      await client.query("COMMIT");
      console.log(`migrera: ${arg} körd (${text.length} tecken), transaktionen bekräftad`);
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      if (privat) { console.error(`migrera: ${arg} föll och rullades tillbaka (SQLSTATE ${(e as any)?.code ?? "okänd"}); meddelandet visas inte i den publika loggen`); process.exit(1); }
      throw e;
    } finally { client.release(); }
    for (const sats of bevis.split("\n").map((s) => s.trim()).filter(Boolean)) {
      const r = await pool.query(sats);
      console.log(`\nbevis: ${sats}`);
      skrivSvar(sats, r);
    }
  } else if (atgard === "las") {
    // Läsläge (kort #263, DECISIONS #412). Vakten är READ ONLY, inte rollbacken: Postgres vägrar
    // INSERT/UPDATE/DELETE/DDL — också inne i funktioner, så `cron.schedule` (skriver i cron.job)
    // faller redan när satsen körs. Rollbacken är hängslen för det READ ONLY inte täcker (TEMP-tabeller,
    // sekvenser). Skälet: knappens standardfil var sql/014_gallring.sql, som schemalägger om gallrings-
    // jobbet till gallra_vader — sant och ofarligt 13/9, en tyst avstängning av grannarkivens, gravstenarnas
    // och tidsvaktens gallring efter 026/031. En läsning ska inte kunna göra det.
    const satser = bevis.split("\n").map((x) => x.trim()).filter(Boolean);
    if (!satser.length) { console.error("las: ange bevisrader med --bevis (en SQL-sats per rad)"); process.exit(1); }
    const client = await pool.connect();
    try {
      await client.query("BEGIN READ ONLY");
      for (const sats of satser) {
        const r = await client.query(sats);
        console.log(`\nläs: ${sats}`);
        skrivSvar(sats, r);
      }
      console.log(`\nlas: ${satser.length} sats(er) lästa i en READ ONLY-transaktion som rullas tillbaka — inget skrivet`);
    } catch (e) {
      console.error(`\nlas: VÄGRAT — ${(e as Error).message}. Läsläget skriver inte; använd migrera med en fil om något ska ändras.`);
      process.exitCode = 1;
    } finally { await client.query("ROLLBACK").catch(() => {}); client.release(); }
  } else if (atgard === "larmprov") {
    // Vitlistan först, före FRÅGAN: en felstavad flagga ska falla på en rad, inte efter att ha
    // kört något mot databasen. (Rättat 12/9: kommentaren sa tidigare att den därmed gick att
    // prova helt utan DATABASE_URL — det stämmer inte, toppnivåvakten kräver den ändå.)
    const FLAGGOR: Record<string, string> = { larmprov: "larmprov=1", vinterprov: "vinterprov=1", frostprov: "frostprov=1", matvaktprov: "matvaktprov=1", paminnelseprov: "paminnelseprov=1", kassaprov: "kassaprov=1", databasprov: "databasprov=1", facitprov: "facitprov=1", nyckelprov: "nyckelprov=1", sparrprov: "sparrprov=1", arkivprov: "arkivprov=1", utlosarprov: "utlosarprov=1" , forsprangprov: "lage=forsprang&prov=1", lagringsprov: "lagringsprov=1", kamerafacitprov: "torrt=1", oljaprov: "oljaprov=1", aterlasprov: "aterlasprov=1", datavaktprov: "datavaktprov=1", strakprov: "strakprov=1", strakkvittoprov: "strakprov=kvitto", strackprov: "strackprov=1", restidsprov: "restidsprov=1" };
    // Vilken funktion provet går till. Vakthunden är standard; spärrprovet (kort #191) går till skuggmotorn.
    const FUNKTION: Record<string, string> = { sparrprov: "skuggmotor", forsprangprov: "skuggmotor", kamerafacitprov: "kamerafacit", oljaprov: "skuggmotor", aterlasprov: "arkivexport" };
    const flagga = FLAGGOR[arg ?? "larmprov"];
    if (!flagga) { console.error(`larmprov: okänd flagga "${arg}" — tillåtna: ${Object.keys(FLAGGOR).join(", ")}`); process.exit(1); }
    const fn = FUNKTION[arg ?? ""] ?? "vakthund";
    // Jobbet hittas på sin URL, inte på namnet: skuggmotorn har ett jobb per land, och det svenska är det
    // som saknar land=fi/no/dk. Exakt ETT jobb får matcha, annars avbryts provet högljutt.
    const j = await pool.query(`SELECT jobid, jobname, command FROM cron.job WHERE command LIKE $1 AND command !~ 'land=(fi|no|dk)|lage='`, [`%functions/v1/${fn}%`]);
    if (j.rows.length !== 1) { console.error(`larmprov: hittade ${j.rows.length} jobb för functions/v1/${fn} — avbryter`); process.exit(1); }
    const kommando: string = j.rows[0].command;
    const urlForm = new RegExp(`functions\\/v1\\/${fn}(?=['"?])`, "g");
    const traffar = kommando.match(urlForm) ?? [];
    if (traffar.length !== 1) { console.error(`larmprov: väntade exakt EN ${fn}-URL i kommandot, hittade ${traffar.length} — avbryter (kommandot skrivs aldrig ut)`); process.exit(1); }
    // Flaggan är vitlistad (ovan), aldrig fri text: den byggs in i ett SQL-kommando som körs
    // skarpt, och kommandot innehåller nyckeln.
    const prov = kommando.replace(new RegExp(`functions\\/v1\\/${fn}(?=['"?])`), `functions/v1/${fn}?${flagga}`);
    const r = await pool.query(prov);
    console.log(`larmprov: ${j.rows[0].jobname}s kommando (jobb #${j.rows[0].jobid}, ${kommando.length} tecken) kört med ?${flagga} → ${JSON.stringify(r.rows[0] ?? {})}`);
    // SVARET, inte bara request-id:t (15/9-läxan, DECISIONS #197): pg_net kör asynkront och lägger funktionens
    // svar i net._http_response. Förut skrevs bara id:t ut, så varje prov bevisades via sitt utfall (en issue)
    // och aldrig via det funktionen faktiskt svarade — vakthundens `rad` och spärrprovets `suppressed` var
    // oläsbara utifrån. Nu väntas svaret in (högst 90 s) och skrivs ut, kortat.
    const reqId = Number(Object.values(r.rows[0] ?? {})[0]);
    if (Number.isFinite(reqId)) {
      let svar: { status_code: number | null; content: string | null; error_msg: string | null } | null = null;
      for (let i = 0; i < 18 && !svar; i++) {
        await new Promise((res) => setTimeout(res, 5000));
        const s = await pool.query(`SELECT status_code, content, error_msg FROM net._http_response WHERE id = $1`, [reqId]).catch((e) => ({ rows: [], fel: String(e) } as any));
        if ((s as any).fel) { console.log(`svar: net._http_response ej läsbar (${String((s as any).fel).slice(0, 80)}) — beviset får läsas via utfallet`); break; }
        svar = s.rows[0] ?? null;
      }
      if (svar) {
        console.log(`svar (request ${reqId}): status ${svar.status_code}${svar.error_msg ? ` fel ${svar.error_msg}` : ""}`);
        try {
          const d = JSON.parse(svar.content ?? "");
          for (const nyckel of ["ok", "prov", "problem", "larmvag", "suppressed", "alerts", "facit", "facitSkal", "faror", "kalla_stationer", "v2", "v3", "utfall", "olja", "aktiva", "oljaSkal", "fel"]) if (nyckel in d) console.log(`  ${nyckel}: ${JSON.stringify(d[nyckel]).slice(0, 600)}`);
          if (Array.isArray(d.rad)) for (const x of d.rad) console.log(`  rad: ${x}`);
        } catch { console.log(`  ${String(svar.content ?? "").slice(0, 800)}`); }
      } else console.log(`svar (request ${reqId}): inget svar inom 90 s — funktionen kan fortfarande köra; läs beviset via utfallet`);
    }
    // Varje prov har sin EGEN etikett — annars går det inte att se vilket larm som bevisades.
    const BEVIS: Record<string, string> = {
      "vinterprov=1": "en issue med etiketten `vinterord-prov` ska finnas inom en minut. Den bär EGEN etikett, så provet inte förbrukar det riktiga engångslarmet.",
      "frostprov=1": "en issue med etiketten `frost-prov` ska finnas inom en minut, av samma skäl som vinterprovet.",
      "utlosarprov=1": "svaret ovan ska säga ✅ vindsikt-steg0 → 204, och en körning av vindsikt-steg0 ska synas i Actions inom en minut — beviset att frosttriggern får trycka flöden (DECISIONS #338).",
      "matvaktprov=1": "en issue med etiketten `matvakt` ska finnas inom en minut, och stängas av nästa gröna timkörning.",
      "paminnelseprov=1": "en issue med etiketten `kallvaktspaminnelse` ska finnas inom en minut, och stängas av nästa timkörning utan prov (#150).",
      "kassaprov=1": "en issue med etiketten `kassavakt` ska finnas inom en minut, och stängas av nästa körning 05/11/17/23 UTC som ligger under gränsen (#152).",
      "nyckelprov=1": "en issue med etiketten `nyckelkalender` ska finnas inom en minut, och stängas av nästa 06 UTC-körning utan prov (kort #86).",
      "facitprov=1": "mätvaktens issue (etikett `matvakt`) ska få raden KÄLLA · kamerafacit … PROV inom en minut, och stängas av nästa timkörning när bilderna är färska (S7).",
      "lage=forsprang&prov=1": "svaret ovan ska visa bas och variant: prov:niva1 talar på samma avstånd i båda, prov:niva2 talar tidigare i varianten (60 s mot 30 s, ungefär dubbla avståndet) — kroken i motorn och nivåerna i drift (kort #153 beslut 1). Inget skrivs i forsprang_log.",
      "torrt=1": "svaret ovan ska visa kamerafacitets urval — `faror`, `kalla_stationer`, `v2` och `v3` — utan att något hämtas eller sparas (`utfall` tomt; DECISIONS #380).",
      "oljaprov=1": "svaret ovan ska visa `olja` med EN rad (prov:olja, geo punkt) och `aktiva` = antalet aktiva händelser i arkivet just nu, med `oljaSkal` om de är noll — inget skrivs i shadow_log (kort #276, DECISIONS #421).",
      "aterlasprov=1": "svaret ovan ska visa `ok: true` och i `prov` det äldsta exporterade dygnet ur hinken: `sha_lika` true, `fil` lika med `bokforda_rader`, och `bara_i_filen` = `bara_i_databasen` = 0 — filen läses tillbaka kolumn för kolumn, inget skrivs (kort #291, DECISIONS #450).",
      "datavaktprov=1": "svaret ovan ska visa `problem` med **Datavakterna kan inte läsa**: karantän, och `rad` med raden `datavakterna: …` — och en issue med etiketten `vakthund` ska finnas inom en minut, som stängs av nästa gröna timkörning (kort #292, DECISIONS #452).",
      "strakprov=1": "svaret ovan ska visa `rad` med raden `stråkvakten: … 1 i 2 rundor i rad`, och en issue med etiketten `strakvakt` ska finnas inom en minut, som stängs av nästa timkörning (xx:07) när den senaste kartrundan hittar alla delar (kort #695, DECISIONS #1036).",
      "strakprov=kvitto": "svaret ovan ska visa `problem` med **Stråkvakten är blind** och `rad` med raden `stråkvakten: den senaste kartrundan bär inget kvitto från stråkkontrollen, 2 rundor i rad`, och en issue med etiketten `vakthund` ska finnas inom en minut, som stängs av nästa gröna timkörning (xx:07) när kvittot finns i kartrundorna (kort #696).",
      "strackprov=1": "svaret ovan ska visa `rad` med raden `sträckvakten: 1 av prognosens punkter ligger på fel sträcka`, och en issue med etiketten `strackvakt` ska finnas inom en minut, som stängs av nästa timkörning (xx:07) när varje punkt ligger på sin sträcka (kort #718, DECISIONS #1119).",
      "restidsprov=1": "svaret ovan ska visa `problem` med **favoriter: restiderna kunde inte hämtas: prov** och `rad` med raden `favoriter: … | restidssträckor N`, och en issue med etiketten `vakthund` ska finnas inom en minut, där problemet försvinner ur nästa timkörnings kommentar (xx:07) (kort #699, DECISIONS #1042).",
      "sparrprov=1": "svaret ovan ska visa `suppressed` med EN rad — kamera 2 tystad av kamera 1 inom spärrens 10 s (#127; kort #188/#191). Inget skrivs i shadow_log.",
    };
    const fallback = "en issue med etiketten vakthund ska finnas inom en minut, och stängas av nästa gröna timkörning (xx:07).";
    console.log(`Beviset är INTE den här raden: ${BEVIS[flagga] ?? fallback}`);
  } else {
    console.error("dbknapp: atgard måste vara las, migrera eller larmprov"); process.exit(1);
  }
} finally { await pool.end(); }
