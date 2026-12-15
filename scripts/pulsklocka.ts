// Pulsklockan (DECISIONS #26) breddad till de tre svältande jobben — FI, DK, regn-30
// (Bengt + Axel 4/9, efter healthcheck-larmet och eftermätningen på kort #44).
// Sedan ingest-no (kort #35) och — kort #50, Bengts "kör push healthcheck" 4/9 kväll —
// healthchecken själv: vakthunden var det sista tidskritiska jobbet på naken GitHub-cron
// och levererade 40 % av bokad takt (20 av ~49 avfyrningar på 99 h, värsta hål 6 h 44,
// noll mellanrum inom de bokade 2 h). En vakthund som inte vaktas mäter tur, inte tystnad.
//
// HEMLIGHETSREGELN STYR FORMEN: pulsjobbens kommandon bär en GitHub-token. Skriptet
// LÄSER därför aldrig ut ett kommando i klartext och SKRIVER aldrig ett nytt från
// grunden — det KOPIERAR malljobbets kommando och byter bara workflow-filnamnet.
// Token följer med utan att någonsin passera en logg eller den här filen.
//
// --inventering: visar cron-jobben maskerat (jobid, namn, schema, vilken workflow-fil
//   kommandot pekar på, om Authorization-header finns) — formatet bevisas före bygget.
// skarpt: skapar/uppdaterar pulsjobben i NYA ur mallen och läser tillbaka som bevis.
// --nyckel (kort #86/#160, Bengt 18/9): byter nyckeln i ALLA pulsjobb mot NY_NYCKEL (GitHub-hemligheten
//   PUBLISH_TOKEN) — rotationens fjärde ställe som en knapp i stället för SQL för hand. Provar först att den nya
//   nyckeln får starta ett flöde, skriver den sedan och läser tillbaka fingeravtrycken. Nyckeln går som parameter
//   in i SQL:en och skrivs aldrig ut; bara åtta tecken av dess md5 syns.
//
// Run: DATABASE_URL=... node --experimental-strip-types scripts/pulsklocka.ts [--inventering | --nyckel]

const NYA: { namn: string; schema: string; fil: string }[] = [
  // Kort #53: FI+DK+NO i ETT jobb. EN gång i timmen (Bengt + Axel 8/9, DECISIONS #82:s
  // rättelse 2): glesare hade tystat gränsstationerna — givarvakten (#75) släpper bara
  // mätningar yngre än 3 h. Tätare kostar 3 debiterade minuter per körning i onödan.
  { namn: "puls-ingest-grannar", schema: "24 * * * *", fil: "ingest-grannar.yml" },
  // Kort #80: svenska GitHub-ingesten tillbaka EN gång i timmen — med --skip=weather,deviations
  // i ingest.yml bär den bara det livemotorn inte gör (kamerorna, moaten, polisen, SMHI).
  { namn: "puls-ingest", schema: "11 * * * *", fil: "ingest.yml" },
  // Storstädernas radar var 15:e minut (DECISIONS #804, #805, kort #378): bara radar_stad, så att stadspunkternas fukt inte faller bort
  // mellan timmens kompositer. :01, :16, :31 och :46: inte på den snabba kandidatens minuter (:04, :09 …, sql/079) eller klockans andra.
  { namn: "puls-radar-stad", schema: "1,16,31,46 * * * *", fil: "radar-stad.yml" },
  // Kort #50 (Bengts beslut 9/9 "gör den som en bro", DECISIONS #91): puls-healthcheck tillbaka.
  // Axel stängde den 8/9 när vakthunden i Supabase tog över, men vakthunden ser bara livekedjan
  // och manifestet — healthchecken är ensam om grannländerna, gränsstationerna, kamerorna,
  // kartlagren och arkivvakten, och naken GitHub-cron gav 40 % och fyrtimmarshål. BRO: 12 min/dygn
  // Kontrollerna flyttade in i vakthunden 14/9 (kort #87, DECISIONS #175) — men filen blev
  // KVAR på Bengts beslut samma dag: den är den enda kontroll som körs utanför det den vaktar.
  // Bron är alltså inte längre en bro utan ett andra spår, och pulsen behövs permanent.
  { namn: "puls-healthcheck", schema: "23 */2 * * *", fil: "healthcheck.yml" },
  // Kort #200 (Bengt + Axel 17/9, DECISIONS #226): marknadsföringens morgonutkast ska nå pendlingen. GitHub-cronen
  // var bokad 04:45 UTC men levererade 08:49–10:07 (10–16/9). ~20 s per körning.
  { namn: "puls-marknadsforing", schema: "45 4 * * *", fil: "marknadsforing.yml" },
  // Kort #281 (Axel 16/10, DECISIONS #600): Halkvakt live postar högst tre gånger om dygnet — morgon, lunch och kväll.
  // Tre jobb och inte ett schema med en timlista: vakthundens kadensTimmar läser inga listor (#558). ~1 min per körning.
  { namn: "puls-live-morgon", schema: "50 4 * * *", fil: "halkvakt-live.yml" },
  { namn: "puls-live-lunch", schema: "50 10 * * *", fil: "halkvakt-live.yml" },
  { namn: "puls-live-kvall", schema: "50 15 * * *", fil: "halkvakt-live.yml" },
  // DECISIONS #937: dagslägets inlägg ritas 30 min före passet och väntar som utkast, som admin.halkvakt.se kan
  // ändra eller slänga; passen ovan postar det. ~1 min per körning.
  { namn: "puls-live-utkast-morgon", schema: "20 4 * * *", fil: "halkvakt-utkast.yml" },
  { namn: "puls-live-utkast-lunch", schema: "20 10 * * *", fil: "halkvakt-utkast.yml" },
  { namn: "puls-live-utkast-kvall", schema: "20 15 * * *", fil: "halkvakt-utkast.yml" },
  // Kort #281 (Axel 17/10, DECISIONS #627): larmen — SMHI-varning och höstens första — när det händer, inte vid nästa pass.
  // :07 och :37, sju minuter efter publicera (:00/:30) som skriver lan.json; minuterna är lediga i databasens klocka.
  // Inget larm ⇒ körningen slutar efter koll-steget (~20 s), inget installeras eller committas.
  { namn: "puls-live-larm", schema: "7,37 * * * *", fil: "halkvakt-larm.yml" },
  // Kort #160 (Bengt 18/9): måndagsseriens sju mätningar, 20 min isär eftersom de bygger på varandra. GitHub-cronen
  // levererade dem 5–7 h sent 14/9 och 40 % av bokad takt i #70; pulsklockan ligger på sekunden.
  { namn: "puls-grind-a", schema: "40 5 * * 1", fil: "grind-a.yml" },
  { namn: "puls-smhi-prov", schema: "0 6 * * 1", fil: "smhi-prov.yml" },
  { namn: "puls-cell-matning-v3", schema: "20 6 * * 1", fil: "cell-matning-v3.yml" },
  { namn: "puls-trv-bevakning", schema: "40 6 * * 1", fil: "trv-bevakning.yml" },
  { namn: "puls-hojd-prov", schema: "0 7 * * 1", fil: "hojd-prov.yml" },
  { namn: "puls-grind-v-a", schema: "20 7 * * 1", fil: "grind-v-a.yml" },
  { namn: "puls-grind-v-b", schema: "40 7 * * 1", fil: "grind-v-b.yml" },
  // DECISIONS #688 (Bengt 23/10): värdevakten efter måndagsserien. GitHub-cronen som lades till 20/10 (b3d72112) avfyrades
  // aldrig den första måndagen, och mätvakten larmade 22/10 (#1161) — kort #160:s läxa gäller också den. ~1 min per körning.
  { namn: "puls-vardevakten", schema: "0 8 * * 1", fil: "vardevakten.yml" },
  // Kort #340 (DECISIONS #534, Bengts plan via Axel 11/10): synkprovets bil tio minuter efter favoritprovet (:08/:38). Motorn längs de
  // 30 vägrutterna tar 5–9 s och föll på Supabases resurstak; i Actions är det gratis för det publika repot. ~1 min per körning.
  { namn: "puls-favoritprov-synk", schema: "18,48 * * * *", fil: "favoritprov-synk.yml" },
  // Kort #343 (DECISIONS #556, #558): kandidaten NIVÅ 2+BLANDNING räknas levande i Actions, eftersom edge-funktionerna inte kör
  // Python. TAKTEN FÖLJER +6 h-KLASSEN (#519): del A på :13 efter 00, 06, 12 och 18 UTC, när körningen just blivit sex timmar
  // gammal, och skriver då precis de sex timmar som följer (R+6…R+11 = 06–11 för körningen 00Z). Täckningen blir därmed
  // obruten dygnet runt. Del B på :43 varje timme, en halvtimme efter del A, när PH för timmen finns.
  // Minuterna :13 och :43 är lediga i databasens klocka (publicera :x0, grannarna :05/:35, skuggmotorn :02/:32, :12/:42,
  // :15/:45, :20/:50, :22/:52, :25/:55, favoritprovet :08/:38 och synken :18/:48, ingesten :11).
  // Uppmätt 14/10: del A 19,5 min första gången (två dygns analys), därefter bara de nya timmarna; del B under en minut.
  // `*/6` och inte listan `0,6,12,18` — samma avfyrningar, men vakthundens mätvakt (kadensTimmar) läser inga listor och
  // var blind för del A i sex timmar 14/10 (DECISIONS #558, tillägg). Ett nytt schema prövas mot den funktionen först.
  { namn: "puls-kandidat-fysik", schema: "13 */6 * * *", fil: "kandidat-fysik.yml" },
  { namn: "puls-kandidat-timme", schema: "43 * * * *", fil: "kandidat-timme.yml" },
  // DECISIONS #706 (Bengt 24/10): den nya kandidaten (sex vintrar, #702–#704) loggar bredvid den låsta i sina egna tabeller (sql/068);
  // den låsta talar. Samma takt som den låstas: del A på :28, en kvart efter den låstas :13 (ny-kandidat-fysik.yml väntar ändå tills
  // den låstas del A inte kör, MET:s villkor), och del B på :47, tre minuter före den låstas logg :50. Minuterna är lediga i
  // databasens klocka. `*/6` av samma skäl som ovan.
  { namn: "puls-ny-kandidat-fysik", schema: "28 */6 * * *", fil: "ny-kandidat-fysik.yml" },
  { namn: "puls-ny-kandidat-timme", schema: "47 * * * *", fil: "ny-kandidat-timme.yml" },
  // DECISIONS #734 (Bengt 27/10): kodgrinden varje dygn tills C är avgjord; domlarmet säger till när C:s utfall ändras, också
  // till SPÄRRAD (#649). 09:16, efter morgonavbrottens fönster (03:28–07:39), och inget annat pulsjobb startar på :16 (databasens
  // egna halkvakt-ingest-live och halkvakt-favoriter går ändå då, rättat 27/10). ~16 s per körning.
  { namn: "puls-kodgrinden", schema: "16 9 * * *", fil: "kodgrinden.yml" },
  // DECISIONS #735 (Axel 27/10): Meta-annonserna per län. Natten lägger upp dagens annonser så att Metas granskning hinner före
  // visningen 06:30 svensk tid; gryningen och morgonen tar med nya hala län och byter reservannonsen mot dagens när den är godkänd.
  // Tre jobb och inte ett schema med en timlista (kadensTimmar, #558). :01 och :31 är lediga i databasens klocka. ~1 min per körning.
  { namn: "puls-meta-natt", schema: "1 2 * * *", fil: "meta-annonser.yml" },
  { namn: "puls-meta-gry", schema: "31 4 * * *", fil: "meta-annonser.yml" },
  { namn: "puls-meta-morgon", schema: "1 6 * * *", fil: "meta-annonser.yml" },
  // DECISIONS #746 (Axel 29/10): eftermiddagen får en egen annons för hemresan. 12:01 lägger upp den så att Metas granskning hinner
  // före visningen 14:00 svensk tid (flyttad en timme 30/10, DECISIONS #749), 13:31 tar med nya hala län och byter reservannonsen
  // mot den godkända. Vintertid (UTC+1).
  { namn: "puls-meta-middag", schema: "1 11 * * *", fil: "meta-annonser.yml" },
  { namn: "puls-meta-eftermiddag", schema: "31 12 * * *", fil: "meta-annonser.yml" },
  // Reels (DECISIONS #780): en nationell reel per kväll, 19:50 UTC (20:50 vintertid, 21:50 sommartid).
  { namn: "puls-reels", schema: "50 19 * * *", fil: "reels.yml" },
  // Morgonens reel (DECISIONS #806): 05:45 UTC (06:45 vintertid, 07:45 sommartid).
  { namn: "puls-reels-morgon", schema: "45 5 * * *", fil: "reels.yml" },
  // Småvägsröstens kedja (DECISIONS #849, kort #647): MET:s körning R finns i katalogen 26–28 minuter efter R (mätt 10–12/11), och
  // kedjan räknar den vid R + 51 minuter, långt före blocket R+6 … R+11. Förut startade den efter kuvos-stad vid R+7 till R+8 och
  // tappade blockets första timmar. :51 är ledig i databasens klocka och bland pulsjobben. `*/6` för kadensTimmar (#558).
  { namn: "puls-kuvos-smavag", schema: "51 */6 * * *", fil: "kuvos-smavag.yml" },
  // Småvägsröstens dagliga kontroller (DECISIONS #883, kort #662): GitHub-cronen startade dem 6–8 timmar sent (15/11: 06.37 gick
  // 14.15 UTC), så ett dåligt dygn syntes först nästa kväll. Vakten och avbrottet prövar förra UTC-dygnet på morgonen, och
  // uppföljningen går när P-II:s dygnsfil finns. Minuterna :19, :39 och :36 är lediga bland pulsjobben.
  // Kort #685: "körningen 06" är kuvos-stad för MET:s analys 06Z, som startar omkring 12.40 UTC och är klar omkring 13.00 (mätt
  // 17–30/11), inte klockan 06. Uppföljningen gick 08.36, före filen, och ingen dygnsrapport 15–30/11 bar driftkontrollen.
  { namn: "puls-smavag-vakt", schema: "19 6 * * *", fil: "smavag-vakt.yml" },
  { namn: "puls-smavag-avbrott", schema: "39 6 * * *", fil: "kuvos-smavag-avbrott.yml" },
  { namn: "puls-smavag-uppfoljning", schema: "36 13 * * *", fil: "kuvos-smavag-uppfoljning.yml" },
  // Reserven för timkörningen (DECISIONS #971, Bengt 26/11: "ja bygg"): 25/11 15:47 gick startsignalen ut men ingen körning
  // startade, och småvägsrösten saknade timmen. :54 startar timkörningen om den saknas, :58 försöker igen och larmar. Två jobb och
  // inte en lista (kadensTimmar, #558). :54 och :58 är lediga i databasens klocka och bland pulsjobben. ~15 s per körning.
  { namn: "puls-timme-reserv-1", schema: "54 * * * *", fil: "timme-reserv.yml" },
  { namn: "puls-timme-reserv-2", schema: "58 * * * *", fil: "timme-reserv.yml" },
  // Fuktskuggan's weekly measurement and the daily facit for småvägsrösten at the accidents (DECISIONS #1135, Bengt 15/12): GitHub's
  // own schedule started them up to 20 hours late in December. The weekly measurement counts its window from the start day, so the
  // start 15/12 02:33 UTC instead of 14/12 06:40 moved the week one day and 7/12 fell out of the series. The accident flow runs at
  // 18:53: a day is complete 18 hours after its UTC midnight, so yesterday is written the same evening. Pulsklockan presses the
  // button without inputs, so the buttons' defaults are the scheduled run. :53 is free in the database's clock and among the pulse jobs.
  { namn: "puls-fuktskuggan-takt", schema: "53 6 * * 1", fil: "fuktskuggan-takt.yml" },
  { namn: "puls-smavag-olyckor", schema: "53 18 * * *", fil: "kuvos-smavag-olyckor.yml" },
];

// Vakthundens check 6a bär samma tal som golv (kort #222, DECISIONS #255): ett puls-jobb som
// avaktiveras eller raderas ska larma, inte tyst falla ur bevakningslistan. Vakthunden kör i Deno
// hos Supabase och kan inte importera den här filen, så talet är en KOPIA — kontraktsgrinden vaktar
// att kopiorna bär samma värde, och raden under vaktar att värdet stämmer med listan ovan.
const ANTAL_NYA = 41;
if (NYA.length !== ANTAL_NYA) {
  console.error(`NYA har ${NYA.length} jobb men ANTAL_NYA säger ${ANTAL_NYA} — uppdatera båda, och vakthundens PULS_GOLV.`);
  process.exit(1);
}

// AVVECKLAS (kort #53): de tre grannjobben ersätts av ett. Utan borttagning skulle de
// gamla fortsätta fyra mot de gamla filerna och besparingen bli noll — pulsklockan kunde
// bara SKAPA, aldrig ta bort, och det hålet var osynligt tills merget krävde det.
// Bara namn i den här listan rörs; inget mönster, ingen slasktratt.
// Kort #79/#85 (Axel + Bengt 9/9, DECISIONS #89): puls-regn-30 avvecklas. Sedan ingest-live
// deployades 9/9 skriver livemotorn rain_sum_mm varje minut; regn-30 kom bara in i en restnisch
// (raden var redan låst med NULL, ON CONFLICT DO NOTHING) och kostade 24 debiterade min/dygn.
const AVVECKLA: string[] = ["puls-ingest-fi", "puls-ingest-dk", "puls-ingest-no", "puls-regn-30"];
// Mallen var puls-ingest (ingest.yml, avstängd av Axel 8/9), sedan puls-regn-30 (avvecklas nu).
// puls-ingest-grannar är det pulsjobb som fyrar varje timme och bär token — mallvakten nedan
// bevisar det innan något kopieras. Byt mall INNAN dess föregångare avvecklas, aldrig efter.
const MALLFIL = "ingest-grannar.yml";
const INVENTERING = process.argv.includes("--inventering");
const NYCKEL = process.argv.includes("--nyckel");

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL not set"); process.exit(1); }
const pg = (await import("pg")).default;
const pool = new pg.Pool({ connectionString: url, max: 1, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });

// Maskerad vy: allt utom det vi behöver se. Kommandot självt lämnar aldrig databasen.
const VY = `SELECT jobid, jobname, schedule, active,
  substring(command from 'workflows/([A-Za-z0-9._-]+)/dispatches') AS workflow_fil,
  (command ILIKE '%authorization%') AS har_token,
  length(command) AS kommandolangd
  FROM cron.job ORDER BY jobid`;

const fore = await pool.query(VY);
console.log(`Pulsklockan — ${fore.rows.length} cron-jobb (kommandon aldrig utskrivna):`);
for (const r of fore.rows)
  console.log(`  #${r.jobid} ${String(r.jobname).padEnd(20)} ${String(r.schedule).padEnd(15)} aktiv=${r.active} workflow=${r.workflow_fil ?? "—"} token=${r.har_token} len=${r.kommandolangd}`);

const mall = fore.rows.find((r: any) => r.workflow_fil === MALLFIL);
if (!mall) {
  console.error(`MALLVAKT: hittade inget pulsjobb som pekar på ${MALLFIL} — pulsklockan ser inte ut som antaget, bygg inget på gissningar.`);
  await pool.end(); process.exit(1);
}
console.log(`\nMall: jobb #${mall.jobid} (${mall.jobname}) → ${MALLFIL}, token=${mall.har_token}`);
if (!mall.har_token) { console.error("MALLVAKT: malljobbet saknar Authorization — fel jobb, avbryter."); await pool.end(); process.exit(1); }

if (NYCKEL) {
  const ny = process.env.NY_NYCKEL ?? "";
  if (!/^[A-Za-z0-9_]{20,}$/.test(ny)) { console.error("NYCKELVAKT: NY_NYCKEL saknas eller har fel form — inget bytt."); await pool.end(); process.exit(1); }
  const AVTRYCK = `left(md5(substring(command from '(?:Bearer|token) +([A-Za-z0-9_]+)')), 8)`;
  const lasAvtryck = async () =>
    (await pool.query(`SELECT jobname, ${AVTRYCK} AS avtryck FROM cron.job WHERE jobname LIKE 'puls-%' ORDER BY jobname`)).rows;
  const nytt = (await pool.query(`SELECT left(md5($1), 8) AS a`, [ny])).rows[0].a;
  const fore = await lasAvtryck();
  console.log(`\nNyckelbyte — ${fore.length} pulsjobb, ny nyckel ${nytt}:`);
  for (const r of fore) console.log(`  ${String(r.jobname).padEnd(22)} ${r.avtryck}${r.avtryck === nytt ? " (redan den nya)" : ""}`);
  // Prov FÖRE bytet: får den nya nyckeln starta ett flöde? Inventeringsläget läser bara. Utan det provet kunde
  // en nyckel utan Actions-behörighet tysta ingest, grannar och healthcheck i samma ögonblick.
  const prov = await fetch("https://api.github.com/repos/Axelstar/Halkvakt/actions/workflows/pulsklocka.yml/dispatches", {
    method: "POST",
    headers: { Authorization: `Bearer ${ny}`, Accept: "application/vnd.github+json", "User-Agent": "halkvakt-pulsklocka" },
    body: JSON.stringify({ ref: "main", inputs: { lage: "inventering" } }),
  });
  if (prov.status !== 204) {
    console.error(`NYCKELVAKT: den nya nyckeln fick inte starta ett flöde (HTTP ${prov.status}) — inget bytt.`);
    await pool.end(); process.exit(1);
  }
  console.log("Prov: den nya nyckeln startade pulsklocka.yml i inventeringsläget (HTTP 204).");
  await pool.query(`SELECT cron.alter_job(jobid, command := regexp_replace(command, '(Bearer|token) +[A-Za-z0-9_]+', 'Bearer ' || $1))
    FROM cron.job WHERE jobname LIKE 'puls-%'`, [ny]);
  const efter = await lasAvtryck();
  let ok = efter.length === fore.length;
  for (const r of efter) {
    console.log(`  ${r.avtryck === nytt ? "OK " : "FEL"} ${r.jobname}: ${r.avtryck}`);
    if (r.avtryck !== nytt) ok = false;
  }
  await pool.end();
  if (!ok) { console.error("BEVISVAKT: minst ett pulsjobb bär inte den nya nyckeln."); process.exit(1); }
  console.log(`\nAlla ${efter.length} pulsjobb bär nyckeln ${nytt}. Bytt är den först när nästa pulskörning startat med den (kort #86).`);
  process.exit(0);
}

if (INVENTERING) {
  console.log(`\nINVENTERING — inget skrivet. Skulle skapa:`);
  for (const n of NYA) console.log(`  ${n.namn.padEnd(22)} ${n.schema.padEnd(15)} → ${n.fil}`);
  const finns = new Set(fore.rows.map((r: any) => r.jobname));
  console.log(`\nSkulle AVVECKLA:`);
  for (const namn of AVVECKLA)
    console.log(`  ${namn.padEnd(22)} ${finns.has(namn) ? "finns → tas bort" : "finns inte redan — inget att göra"}`);
  await pool.end(); process.exit(0);
}

// Skarpt: kopiera mallens kommando, byt bara filnamnet. replace() sker I DATABASEN.
for (const n of NYA) {
  await pool.query(
    `SELECT cron.schedule($1, $2, (SELECT replace(command, $3, $4) FROM cron.job WHERE jobid = $5))`,
    [n.namn, n.schema, MALLFIL, n.fil, mall.jobid]);
  console.log(`schemalagt: ${n.namn} (${n.schema}) → ${n.fil}`);
}

// Avveckling SIST, aldrig före: ersättaren ska finnas innan föregångaren tas bort, annars
// uppstår ett glapp där ingen hämtar. cron.unschedule tål inte ett namn som saknas, så
// varje borttagning vaktas mot den lästa listan.
const fanns = new Set(fore.rows.map((r: any) => r.jobname));
for (const namn of AVVECKLA) {
  if (!fanns.has(namn)) { console.log(`avvecklat redan: ${namn} (fanns inte)`); continue; }
  await pool.query(`SELECT cron.unschedule($1)`, [namn]);
  console.log(`avvecklat: ${namn}`);
}

// Bevis: läs tillbaka och kräv att varje nytt jobb pekar rätt och bär token.
const efter = await pool.query(VY);
console.log(`\nEfter (${efter.rows.length} jobb):`);
let ok = true;
for (const n of NYA) {
  const r = efter.rows.find((x: any) => x.jobname === n.namn);
  const bra = r && r.active && r.workflow_fil === n.fil && r.har_token && r.schedule === n.schema;
  console.log(`  ${bra ? "OK " : "FEL"} ${n.namn}: workflow=${r?.workflow_fil ?? "—"} schema=${r?.schedule ?? "—"} aktiv=${r?.active ?? "—"} token=${r?.har_token ?? "—"}`);
  if (!bra) ok = false;
}
for (const namn of AVVECKLA) {
  const kvar = efter.rows.some((x: any) => x.jobname === namn);
  console.log(`  ${kvar ? "FEL" : "OK "} ${namn}: ${kvar ? "FINNS KVAR — dubbelkörning och dubbel kostnad" : "borta"}`);
  if (kvar) ok = false;
}
await pool.end();
if (!ok) { console.error("BEVISVAKT: minst ett pulsjobb blev inte som beställt."); process.exit(1); }
console.log(`\nAlla ${NYA.length} pulsjobben på plats. Bevis kommer från jobbens EGNA körningar: healthcheckens egna mellanrum (kort #50: inget över 2 h 30), FI/DK-stalheten och regn-tackningens 2/2-andel — inte från den här raden.`);
