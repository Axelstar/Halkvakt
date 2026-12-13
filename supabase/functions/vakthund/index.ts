// VAKTHUNDEN — självövervakning som INTE kräver GitHub Actions (#73, 8/9 2026).
//
// Bakgrund: healthcheck.yml låg i Actions. När minuterna tog slut 5/9 tystnade vakthunden
// samtidigt som kedjan gick sönder, och att live.json var 66 timmar gammal upptäcktes bara
// för att en människa råkade titta. En vakthund som dör med det den vaktar är ingen vakthund.
//
// Kollar tre led, i den ordning de kan gå sönder:
//   1. Hämtar vi?      sync_state per källa
//   2. Sparar vi?      nyaste väderobservationen
//   3. Når det appen?  live.json i hinken (appens väg) och på Pages (reserven) — det led som faktiskt fallerade
// Larmar via GitHub-issue (API-anrop, inga Actions-minuter). En issue åt gången: öppnas när
// något är fel, kommenteras när fyndet FÖRÄNDRAS, stängs när allt är grönt igen. (Förut
// kommenterades den varje varv medan felet bestod — se mätvakten, 28/9, DECISIONS #384.)
//
// Därtill TVÅ händelsevakter som inte är felkontroller. De säger inte att något är trasigt
// utan att något äntligen går att mäta — egen etikett, egen issue, en enda gång var:
//   4. Första vinterordet i väglagsarkivet (kort #52). Prov: ?vinterprov=1
//   5. Frosten är här (kort #89, Bengts order 11/9). Prov: ?frostprov=1
// Provet bär egen etikett, så att ett prov aldrig förbrukar det riktiga engångslarmet.
//
// Och EN vakt över mätningarna själva (6, kort #101 + #106, Bengts order 12/9). Två halvor i
// samma larm, för de svarar på samma fråga — är mätapparaten frisk?
//   6a. KÖRNINGARNA: går de schemalagda mätjobben, och i tid?
//   6b. KÄLLORNA: växer tabellerna som domarna ska vila på?
// Prov: ?matvaktprov=1
// Den har egen etikett och egen öppna/uppdatera/stäng-cykel — INTE engångslarm, för ett schemafel
// kan upprepas — och den färgar aldrig driftvakthunden röd. Skälet: rött ska betyda "kedjan till
// appen är bruten NU". En mätning som missade en måndag är inte det, och låg den i samma issue
// skulle den hålla vakthunden röd i en vecka och dränka ett riktigt driftlarm.
//
// Och EN vakt över KASSAN (8, kort #152, Bengts order 13/9):
//   8. ACTIONS-TAKET: närmar vi oss den gräns som har hårt stopp?
// Prov: ?kassaprov=1
// Samma egen etikett och egen cykel, samma regel om att aldrig färga driftvakthunden röd.
//
// Och EN vakt över att NÅGON LÄSER larmen (7, kort #31 + #149, Bengts order 12/9):
//   7. KÄLLÄNDRINGARNA: ligger ett nyhetslarm oläst över sin frist?
// Prov: ?paminnelseprov=1
// Källvakten hade EN larmväg — ett issue tilldelat Bengt — och inget golv under den. Samma
// egen etikett och egen cykel, samma regel om att aldrig färga driftvakthunden röd.
//
// Och EN vakt över NYCKLARNA (10, kort #86, bedömning v3 N3, Bengts order 15/9):
//   10. NYCKELKALENDERN: går PAT:en eller Supabase-tokenen ut inom 14 dygn?
// Prov: ?nyckelprov=1
// PAT:ens datum läses LIVE ur GitHubs svarshuvud; Supabase-tokenens står i koden. Egen etikett,
// egen cykel, skrivs en gång om dygnet.
//
// Och DATAVAKTERNA (kort #292, DECISIONS #452): publiceringens noter om karantänen, den långsamma vakten och de andra källorna —
// en rad om vilka stationer som tystas, och ett driftlarm när samma källa varit oläsbar tre publiceringar i rad. Prov: ?datavaktprov=1
//
// Och STRÅKVAKTEN (DECISIONS #1036, kort #695): publiceringens not om pendlarstråkens delar som saknas i dagens väglag — Trafikverket
// bytte namn och gräns på sträckorna kring Sveg 3/12, och raden Sveg–Ytterhogdal försvann tyst. Egen etikett och egen cykel, som
// mätvakten, och aldrig driftvakthunden röd. Prov: ?strakprov=1 (öppnar ärendet; nästa varv stänger det).
//
// Och STRÄCKVAKTEN (DECISIONS #1119, kort #718): ligger kandidatens punkter kvar på sin sträcka när Trafikverket delat om vägen? Egen
// etikett och egen cykel. Prov: ?strackprov=1 (öppnar ärendet; nästa varv stänger det).
import postgres from "https://deno.land/x/postgresjs@v3.4.4/mod.js";
import { skaTrycka, senasteTryck, FROSTTRYCK_MARK, GALLRING_DYGN, TRYCK_INTERVALL_D } from "./frosttryck.ts";
import { I_RAD, INGEST_I_RAD, datavakter, ingestLarm, ingestRad, ingestSvar, noter, rad as datavaktRad } from "./datavakter.ts";
import { STRAK_I_RAD, STRAK_KVITTO, STRAK_NOT, strakHel, strakLarm, strakNoter, strakOprovad, strakRad } from "./strakvakt.ts";
import { fyndrader as strackFynd, strackKropp, strackRad, STRACKVAKT, type Avvikelse } from "./strackvakt.ts";
import { medOmprov, shaOrd, OMPROV_S } from "./omprov.ts";
import { byggeLarm, byggeRad, type ByggeLage } from "./bygge.ts";
import { cronLage, kadensTimmar, type CronJobb } from "./cronjobb.ts";
import { fallnaSteg, harFortsattVidFel, scheman } from "./schemat.ts";
import { nyckelGiltig } from "../_shared/nyckel.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
const REPO = "Axelstar/Halkvakt";
const token = Deno.env.get("PUBLISH_TOKEN")!;
// Appens lägesfil (DECISIONS #752): appen läser hinken först och Pages bara när hinken inte svarar (SnapshotRepo), så hinken prövas
// som appens väg, med samma publika adress som appen, och Pages som reserven och kartsajtens källa.
const HINK_APP = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/app/v1/`;
const CDN = "https://axelstar.github.io/halkvakt-karta/data/app/v1/";
/** Hinkens manifest får vara högst så här många minuter gammalt (DECISIONS #752). publicera skriver varannan minut, så tio minuter
 *  är fyra uteblivna körningar i rad; vakthunden kör :07, och appens åldersspärr tystar appen efter 45 minuter. */
const HINK_MAX_MIN = 10;
/** Pages skrivs var tionde minut (#741 punkt 3); gränsen är den gamla. */
const RESERV_MAX_MIN = 45;
const MARK = "<!-- vakthund -->";   // hittar vår egen issue igen
// Veckodumpen (arkivbackup.yml) kör söndagar; 8 dygn = en missad söndag + ett dygns marginal (kort #223).
const ARKIVBACKUP_MAX_DYGN = 8;
// Supabase Pro (köpt 19/10, DECISIONS #644; planen bekräftad 20/10 i ärende #1099): prislistans 8 GB databas och 100 GB
// fillagring, inte lästa i panelen. Larm vid 90 % (#652); visar panelen en annan kvot rättas talen här.
const DB_KVOT_MB = 8 * 1024;
const LAGRING_KVOT_MB = 100 * 1024;
const KVOT_LARM_ANDEL = 0.9;   // eget namn: hanteraren har en egen LARM_ANDEL (kassan, 0.70), som annars skuggar den här

async function gh(path: string, method = "GET", body?: unknown): Promise<any> {
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status}`);
  return r.json();
}

/** FROSTTRIGGERN (DECISIONS #338, Bengts ja 24/9; omtryckningen #352, 25/9): mätningarna som frostnätterna ger trycks av
 *  vakthunden själv — kl 09 UTC, efter morgonen, ett dygn då frosten når tröskeln, och sedan högst var TRYCK_INTERVALL_D:e
 *  dygn så länge den varar (frosttryck.ts; varannan dag sedan #511, och kvar så när gallringen fick sju dygn igen, #740). Före 25/9 trycktes de EN gång, mitt i första frostnatten, och stod sedan stilla. I stället för
 *  en veckoklocka i Actions (regeln 22/9) och i stället för att hänga på att någon läser issuen. Dispatch svarar 204 utan kropp, därför egen fetch.
 *  Utfallet per flöde skrivs i issuen: ett nekat anrop (PAT:en saknar actions:write) ska synas, inte tiga. */
const FROSTFLODEN: { fil: string; inputs: Record<string, string> }[] = [
  { fil: "overgangar-steg0.yml", inputs: { dagar: String(GALLRING_DYGN) } },   // #89 0c
  { fil: "grind-t-a.yml", inputs: { dagar: String(GALLRING_DYGN) } },          // #88 trenden, inom gallringens dygn
  { fil: "grind-r-a.yml", inputs: { dagar: "30", land: "se" } }, // #46 rimfrosten, svensk körning (R-A4 molnkontrollen)
  // grind-k-a (#103) trycks inte längre: K-A fälld 29/10 och frysklassningen lagd ned (DECISIONS #743).
  // vindsikt-steg0 (#90 W-A) trycks inte längre: underlaget räckte 2/12 med 60 dygn ur hinken, och byvinden läses en gång
  // till 31/1 på nya dygn (DECISIONS #1019). Senare körningar på samma dygn ändrar inte domen (#662).
];
async function utlos(floden: { fil: string; inputs: Record<string, string> }[]): Promise<string[]> {
  const ut: string[] = [];
  for (const f of floden) {
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${f.fil}/dispatches`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
        body: JSON.stringify({ ref: "main", inputs: f.inputs }) });
      ut.push(`${r.status === 204 ? "✅" : "❌"} ${f.fil} ${JSON.stringify(f.inputs)} → ${r.status}${r.ok ? "" : ` ${(await r.text()).slice(0, 120)}`}`);
    } catch (e) { ut.push(`❌ ${f.fil} → ${String(e).slice(0, 120)}`); }
  }
  return ut;
}

/** EN öppen issue per etikett (kort #190, DECISIONS #195). 15/9 14:07Z gav listanropet en tom lista
 *  medan #224 stod öppen med rätt etikett och markör; mätvakten skapade #268 och kommenterade sedan
 *  alltid i den nyaste — #224 stod övergiven i sju timmar. Orsaken syntes inte, för sökningen loggades
 *  inte. Därför: (a) ett tomt svar frågas om EN gång innan något skapas, (b) finns fler än en öppen
 *  stängs de äldre som dubbletter, (c) antalet träffar går till `rad` så att nästa gång syns.
 *  Samma fälla som kassavaktens 1 000-tak: ett list-API som svarar tunt utan felkod ser ut som sanning. */
async function enOppen(etikett: string, mark: string, rad: string[]): Promise<any | undefined> {
  const lista = async () => ((await gh(`/issues?state=open&labels=${etikett}`)) as any[]).filter((i) => (i.body ?? "").includes(mark));
  let traffar = await lista();
  if (!traffar.length) traffar = await lista();
  rad.push(`issue ${etikett}: ${traffar.length} öppna`);
  const [nyast, ...aldre] = traffar;   // GitHub listar nyast först
  for (const d of aldre) {
    await gh(`/issues/${d.number}/comments`, "POST", { body: `${mark}\nDubblett av #${nyast.number} — stängs av vakthunden (kort #190).` });
    await gh(`/issues/${d.number}`, "PATCH", { state: "closed" });
  }
  return nyast;
}

Deno.serve(async (req) => {
  if (!(await nyckelGiltig(req))) return new Response("forbidden", { status: 403 });  // nyckeln i databasen, DECISIONS #571

  const problem: string[] = [];
  if (new URL(req.url).searchParams.get("larmprov") === "1") problem.push("**LARMPROV** — medvetet framkallat fel för att bevisa larmvägen. Ska stängas automatiskt vid nästa gröna körning.");
  // UTLÖSARPROVET (DECISIONS #338): bevisar att PAT:en får trycka ett flöde, innan frosten kommer och det inte går att ta om.
  // Trycker bara ett billigt flöde (vindsikt-steg0, ett dygn) och svarar med utfallet — skriver ingen issue.
  if (new URL(req.url).searchParams.get("utlosarprov") === "1") {
    const ut = await utlos([{ fil: "vindsikt-steg0.yml", inputs: { dagar: "1" } }]);
    return new Response(JSON.stringify({ ok: ut.every((x) => x.startsWith("✅")), utlosarprov: ut }), { headers: { "Content-Type": "application/json" } });
  }
  const rad: string[] = [];
  try {
    // 1. Hämtar vi? Livemotorns källor har hård tröskel, GitHub-flödets mjuk (de väntar
    //    på kvotnollställningen 1/10 och SKA inte larma under september).
    const HÅRD: Record<string, number> = { deviations: 15, road_conditions: 15, weather: 60 };
    for (const r of await sql`SELECT source, synced_at FROM sync_state ORDER BY source`) {
      const min = (Date.now() - new Date(r.synced_at).getTime()) / 60000;
      const gräns = HÅRD[r.source];
      rad.push(`${r.source}: ${min.toFixed(0)} min${gräns ? ` (gräns ${gräns})` : " (GitHub-flödet, vilar)"}`);
      if (gräns && min > gräns) problem.push(`**${r.source}** hämtas inte: ${min.toFixed(0)} min sedan (gräns ${gräns})`);
    }
    // 1b. RÖR SIG KURSORN? (kort #222) Raden ovan mäter `synced_at`, som sätts vid varje LYCKAT
    //     ANROP — en fastfrusen `last_change_id` ser därför kärnfrisk ut. `road_conditions` och
    //     `road_conditions_arkiv` är SAMMA ström med två kursorer: livemotorns (varje minut) och
    //     GitHub-ingestens (varje timme). Faller den snabba bakom den långsamma har livemotorns
    //     kursor slutat röra sig — och det syns utan att någon historik sparas.
    //     Jämförelsen görs i SQL: changeid är 19 siffror och spräcker JavaScripts heltal.
    const [kurs] = await sql`SELECT
      (SELECT last_change_id FROM sync_state WHERE source = 'road_conditions') AS live,
      (SELECT last_change_id FROM sync_state WHERE source = 'road_conditions_arkiv') AS arkiv,
      (SELECT last_change_id FROM sync_state WHERE source = 'road_conditions')::numeric
        < (SELECT last_change_id FROM sync_state WHERE source = 'road_conditions_arkiv')::numeric AS efter`;
    if (kurs?.live && kurs?.arkiv) {
      rad.push(`kursorer road_conditions: live ${String(kurs.live).slice(-6)} · arkiv ${String(kurs.arkiv).slice(-6)}`);
      if (kurs.efter) problem.push(`**Livemotorns kursor står still**: \`road_conditions\` ligger BAKOM arkivkursorn — synced_at är färsk men changeid rör sig inte (kort #222)`);
    }

    // 2. Sparar vi?
    const [w] = await sql`SELECT max(sample_time) t FROM weather_observations`;
    const wMin = w.t ? (Date.now() - new Date(w.t).getTime()) / 60000 : Infinity;
    rad.push(`nyaste väderobservation: ${wMin.toFixed(0)} min`);
    if (wMin > 90) problem.push(`**Väderdatan står stilla**: nyaste mätning ${wMin.toFixed(0)} min gammal`);
    // 2b. RÄKNAR LIVEMOTORN? Trenden och den långsamma vakten svarar FEL i ett ok-svar (./datavakter.ts), och det svaret finns bara i
    //     net._http_response. Larm när samma räkning stått still i INGEST_I_RAD svar i rad, långt före publiceringens frist.
    try {
      const svar = (await sql`SELECT content FROM net._http_response WHERE created > now() - interval '1 hour'
        AND content LIKE '%"roadconditions"%' ORDER BY created DESC LIMIT ${INGEST_I_RAD * 2}`)
        .map((r: any) => ingestSvar(r.content)).filter((s: Record<string, unknown> | null): s is Record<string, unknown> => s !== null);
      rad.push(ingestRad(svar));
      problem.push(...ingestLarm(svar));
    } catch (e) { problem.push(`**Ingest-lives räkningar gick inte att läsa**: ${String(e).slice(0, 120)}`); }

    // 3. Når det APPEN? Inte "ligger filen på CDN" — apparna hämtar manifest.json och
    //    FÖRKASTAR en fil vars sha256 inte stämmer, och behåller den förra. 8/9 skrev den
    //    första publicera-versionen ingen manifest.json alls: CDN såg färsk ut, telefonerna
    //    stod kvar på 5/9-snapshoten, och en vakthund som bara mätte live.json:s ålder sa
    //    grönt. Bengts granskning fångade det (#76). Mät det appen faktiskt gör.
    //    Sedan fas 1 två källor (DECISIONS #752): hinken, som appen läser, och Pages, som appen tar när hinken inte svarar.
    //    Bevisbäraren prövas i hinkens fil.
    //    OMPROVET (DECISIONS #889, omprov.ts): CDN byter de två filerna omkring en sekund isär vid varje publicering, och en hämtning
    //    i den sekunden ser ett manifest som inte stämmer. Paret hämtas därför om innan vakthunden larmar. Ett svar som inte är 200
    //    prövas inte om: det larmar direkt, som förut.
    const prova = async (kalla: string, bas: string, maxMin: number, rubrik: string, takt: string, utanSvar: string): Promise<Response | null> => {
      type Par = { mRes: Response; lRes: Response; manifest: any; sum: string };
      const hamtaPar = async (): Promise<Par> => {
        const [mRes, lRes] = await Promise.all([
          fetch(bas + "manifest.json", { cache: "no-store" }),
          fetch(bas + "live.json", { cache: "no-store" }),
        ]);
        if (!mRes.ok || !lRes.ok) return { mRes, lRes, manifest: null, sum: "" };
        const manifest = await mRes.json();
        const rå = new Uint8Array(await lRes.clone().arrayBuffer());
        const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", rå))]
          .map((b) => b.toString(16).padStart(2, "0")).join("");
        return { mRes, lRes, manifest, sum };
      };
      const { svar: { mRes, lRes, manifest, sum }, omprov } = await medOmprov(hamtaPar,
        (p) => !p.mRes.ok || !p.lRes.ok || p.sum === p.manifest?.files?.live?.sha256,
        () => new Promise<void>((klar) => setTimeout(klar, OMPROV_S * 1000)));
      if (!mRes.ok) { problem.push(`**${kalla}: manifest.json svarar ${mRes.status}** — ${utanSvar}`); return null; }
      if (!lRes.ok) { problem.push(`**${kalla}: live.json svarar ${lRes.status}** — ${utanSvar}`); return null; }
      const väntad = manifest?.files?.live?.sha256;
      const min = (Date.now() - new Date(manifest.generated_at).getTime()) / 60000;
      rad.push(`${kalla}: manifest ${min.toFixed(0)} min | sha ${shaOrd(sum === väntad, omprov)}`);
      if (sum !== väntad)
        problem.push(`**${kalla}: manifestets sha256 stämmer inte med live.json** — apparna förkastar filen och kör vidare på förra snapshoten. Det här är felet som INTE syns på CDN. Felet står kvar efter ${omprov} omprov med ${OMPROV_S} s emellan.`);
      if (min > maxMin) problem.push(`**${rubrik}**: manifestet i ${kalla} ${min.toFixed(0)} min gammalt (${takt})`);
      return lRes;
    };
    const lRes = await prova("hinken", HINK_APP, HINK_MAX_MIN, "Appen får gammal data",
      "publiceras varannan minut; appen tystnar efter 45 min", "appen går på reserven, som skrivs var tionde minut");
    await prova("reserven (Pages)", CDN, RESERV_MAX_MIN, "Reserven får gammal data", "publiceras var tionde minut", "appen har ingen reserv");
    if (lRes) {
      // BEVISBÄRAREN (kort #245, DECISIONS #342): bär varje väderpunkt fältet bredvid fukt? Noll punkter (varm dag) är inget
      // att mäta — raden säger det i stället för att tiga. Larm bara när punkter finns och någon saknar fältet.
      try {
        const wx: any[] = (await lRes.json())?.weather ?? [];
        const med = wx.filter((w) => w && typeof w.bevis === "object" && w.bevis !== null).length;
        const vata = wx.filter((w) => (w?.bevis?.vata ?? 0) > 0).length;
        rad.push(`bevis: ${med} av ${wx.length} väderpunkter${wx.length ? ` · väta > 0 hos ${vata}` : " (inga kalla stationer — inget att mäta)"}`);
        if (wx.length && med < wx.length) problem.push(`**Bevisbäraren saknas på ${wx.length - med} av ${wx.length} väderpunkter** i live.json (kort #245)`);
      } catch (e) { problem.push(`**Kunde inte läsa bevisbäraren i live.json**: ${String(e).slice(0, 120)}`); }
    }
    // 3b. FAVORITERNA (DECISIONS #617, #686 punkt 2): appens rapportfil i hinken `favoriter`, var tionde minut (:x6, sql/061). Appen
    //     läser den sedan (34), så ett stopp här är ett driftfel, som lägesfilen. Åldern ur manifestets generated_at, och båda delarnas
    //     sha256 prövas mot filerna som de ligger i hinken: appen förkastar en fil vars sha256 inte stämmer och behåller den förra. Den
    //     långa delen skrivs bara när linjerna ändrats, och manifestet bär då den förra delens post. Larm efter 25 min, alltså två
    //     uteblivna körningar.
    //     Restiderna (DECISIONS #1042): restidsfrågan får falla utan att rapporten faller, och då står noten RESTIDSFEL i den snabba
    //     delen. Den larmar här, och raden bär antalet restidssträckor. Prov: ?restidsprov=1 lägger noten i läsningen, inte i filen.
    try {
      const RESTIDSFEL = "restiderna kunde inte hämtas: ";   // = RESTIDSFEL i publish/rapport-core.ts
      const bas = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/favoriter/`;
      const hamta = async (fil: string) => {
        const r = await fetch(`${bas}${fil}?t=${Date.now()}`, { cache: "no-store" });
        if (!r.ok) throw new Error(`${fil} svarar ${r.status}`);
        return r;
      };
      const hex = async (b: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))]
        .map((x) => x.toString(16).padStart(2, "0")).join("");
      const sha = async (fil: string) => hex(await (await hamta(fil)).arrayBuffer());
      const m = await (await hamta("manifest.json")).json();
      const min = (Date.now() - new Date(m?.generated_at).getTime()) / 60000;
      const snabbBytes = await (await hamta(m?.snabb?.fil ?? "rapport-snabb.json")).arrayBuffer();
      const snabbOk = (await hex(snabbBytes)) === m?.snabb?.sha256;
      const langOk = (await sha(m?.lang?.fil ?? "rapport-lang.json")) === m?.lang?.sha256;
      const snabb = JSON.parse(new TextDecoder().decode(snabbBytes));
      const noter: string[] = [...(snabb?.noter ?? []), ...(new URL(req.url).searchParams.get("restidsprov") === "1" ? [`${RESTIDSFEL}prov`] : [])];
      const restider = (snabb?.poster ?? []).filter((p: { id?: string }) => String(p.id).startsWith("tt:")).length;
      const gamla = noter.find((n) => n.includes("restidssträckor äldre än"));
      const restidsfel = noter.find((n) => n.startsWith(RESTIDSFEL));
      rad.push(`favoriter: manifest ${min.toFixed(0)} min | sha snabb ${snabbOk ? "stämmer" : "MISMATCH"} · lång ${langOk ? "stämmer" : "MISMATCH"} | ` +
        `restidssträckor ${restider}${gamla ? ` (${gamla})` : ""}`);
      if (restidsfel)
        problem.push(`**favoriter: ${restidsfel.slice(0, 200)}** — appens rapport saknar köerna och restiderna ur TravelTimeRoute. Trafikverket slutar uppdatera datamängden 1/2 2027 och tar sedan bort den (DECISIONS #1042, fristen restider-avvecklas-2027-02-01): ta då bort restidsfrågan ur rapportFragor`);
      if (!(min <= 25))
        problem.push(`**favoriter: manifestet ${min.toFixed(0)} min gammalt** (skrivs :x6, var tionde minut) — appens rapport står still; funktionens svar med felet ligger i public.anrop (halkvakt-favoriter)`);
      if (!snabbOk) problem.push("**favoriter: manifestets sha256 stämmer inte med rapport-snabb.json** — appen förkastar filen och behåller den förra");
      if (!langOk) problem.push("**favoriter: manifestets sha256 stämmer inte med rapport-lang.json** — appen förkastar filen och behåller den förra");
    } catch (e) { problem.push(`**favoriter: hinken gick inte att läsa**: ${String(e).slice(0, 120)}`); }
    // 3c. STORSTÄDERNA (DECISIONS #903, kort #378): talar kandidaten i storstäderna? 19/11 tystade påslaget av den snabba kandidaten
    //     storstädernas punkter i 34 minuter utan att något larmade (sql/123). storstader_tyst() (sql/124) jämför den talande regelns
    //     rader vid stadspunkterna med timvärdets regel för samma talare: noll i den talande när timvärdet har rader är ett driftfel,
    //     och noll i båda (en varm dag, brytarna av) är inget att mäta.
    try {
      const [s] = await sql`SELECT talare, stad_talande, stad_timvarde FROM storstader_tyst()`;
      const t = Number(s?.stad_talande ?? 0), h = Number(s?.stad_timvarde ?? 0);
      rad.push(`storstäderna: ${t} rader i den talande regeln (${s?.talare ?? "?"}) · ${h} i timvärdets`);
      if (h > 0 && t === 0)
        problem.push(`**Storstäderna är tysta**: den talande regeln (${s?.talare}) har inga rader vid stadspunkterna, fast timvärdets regel har ${h} — förarna i storstäderna får inga kandidatvarningar (sql/124, DECISIONS #903)`);
    } catch (e) { problem.push(`**Storstäderna gick inte att läsa**: ${String(e).slice(0, 120)}`); }
    // 3d. KOMMUNVARNINGEN (Axel 11/12, DECISIONS #1104): räknar funktionen kommunvarning i sina fönster? 11/12 föll varje körning
    //     05.39–08.09 på Supabases CPU-tak (546), utan att något larmade, och morgonens skugga blev tom. När brytaren inte är av och
    //     klockan i Stockholm är från 20 minuter in i dagtiden (05.30–21.00, sql/180) till 15 minuter efter den, ska minst ett
    //     lyckat svar som räknat kommunerna (`"kommuner":`) ha kommit de senaste 25 minuterna, alltså av två körningar.
    try {
      const [k] = await sql`SELECT (SELECT lage FROM kommunvarning_brytare) AS lage,
        (now() AT TIME ZONE 'Europe/Stockholm')::time AS kl,
        (SELECT count(*) FROM net._http_response WHERE created > now() - interval '25 minutes' AND status_code = 200
           AND content LIKE '%"kommuner":%') AS lyckade,
        (SELECT count(*) FROM net._http_response WHERE created > now() - interval '25 minutes' AND status_code = 546) AS resursfel`;
      const kl = String(k?.kl ?? "");
      const iFonster = kl >= "05:50" && kl <= "21:15";
      rad.push(`kommunvarningen: brytaren ${k?.lage ?? "?"} · ${iFonster ? `${k?.lyckade} lyckade körningar senaste 25 min` : "utanför fönstren"}`);
      if (k?.lage && k.lage !== "av" && iFonster && Number(k.lyckade) === 0)
        problem.push(`**Kommunvarningen räknar inte**: inget lyckat svar från funktionen kommunvarning de senaste 25 minuterna under dagtiden` +
          `${Number(k.resursfel) ? ` (${k.resursfel} svar 546 från funktioner samma tid)` : ""} — kommunernas halka och frysrisk saknas, och notiserna (eller skuggan) blir tomma. Felet står i public.anrop (halkvakt-kommunvarning-rosten).`);
    } catch (e) { problem.push(`**Kommunvarningen gick inte att läsa**: ${String(e).slice(0, 120)}`); }
  } catch (e) {
    problem.push(`Vakthunden kunde inte slutföra kontrollen: ${String(e)}`);
  }

  // 4. HAR VINTERN KOMMIT I VÄGLAGSDATAN? Inte en felkontroll — en HÄNDELSE, och därför
  //    egen issue med egen etikett. Den får ALDRIG färga vakthunden röd: inget är brutet.
  //    Varför den finns: kodgrindens mätning (kort #52) kan inte falsifiera sin premiss
  //    förrän arkivet bär vinterord. 11/9 var hela ordförrådet fyra neutrala strängar
  //    (Torrt 799, Våt 25, fläckvis 14) och senaste omklassningen 25/8. Alternativet var
  //    ett schemalagt veckojobb som mäter ingenting tills det snöar — kort #85:s minutdiet
  //    säger nej. Utlösaren ska vara första vinterordet, inte en kalender.
  //    INTE samma sak som marknadsföringens snolarm: det fyrar på `code !== 1` ur CDN-
  //    snapshoten (säsongens första VERKLIGA halka, per län, ett säljtillfälle). Det här
  //    fyrar på ordförrådet i ARKIVET oavsett kod — och den intressanta cellen för #52 är
  //    just kod 1, som snölarmet per konstruktion hoppar över.
  //    EN gång: etiketten letas i state=all, så en stängd issue inte ger ett nytt larm.
  try {
    const [v] = await sql`SELECT EXISTS (
      SELECT 1 FROM road_condition_history h, unnest(h.condition_info) i
      WHERE i ~* '(^|[^a-zåäö])(is|halka|halkrisk|halkig|halt)|snö|frost') AS finns`;
    rad.push(`vinterord i väglagsarkivet: ${v.finns ? "JA" : "nej"}`);
    const prov = new URL(req.url).searchParams.get("vinterprov") === "1";
    if (v.finns || prov) {
      // Provet bär egen etikett, annars skulle ett prov förbruka det riktiga engångslarmet.
      const etikett = prov && !v.finns ? "vinterord-prov" : "vinterord";
      const tidigare = await gh(`/issues?state=all&labels=${etikett}&per_page=1`);
      if (!tidigare.length) {
        const brott = await sql`
          SELECT h.condition_code AS kod, i AS ord, count(*)::int AS n
          FROM road_condition_history h, unnest(h.condition_info) i
          WHERE i ~* '(^|[^a-zåäö])(is|halka|halkrisk|halkig|halt)|snö|frost'
          GROUP BY 1, 2 ORDER BY 1, 3 DESC LIMIT 40`;
        const tabell = brott.length
          ? brott.map((b: any) => `| ${b.kod} | ${b.ord} | ${b.n} |`).join("\n")
          : "| — | (inga rader; detta är ett prov) | 0 |";
        await gh(`/issues`, "POST", {
          title: `❄️ Första vinterordet i väglagsarkivet — kodgrinden kan mätas (kort #52)${prov && !v.finns ? " [PROV]" : ""}`,
          labels: [etikett],
          body: `Trafikverket har börjat skriva vinterord i \`condition_info\`. Kodgrindens mätning ` +
            `kunde inte falsifiera sin premiss så länge arkivet bara bar Torrt och Våt; nu kan den.\n\n` +
            `| kod | ord | förekomster |\n|---|---|---|\n${tabell}\n\n` +
            `**Att göra:** kör knappen \`kodgrinden\` i Actions och läs C-raden.\n\n` +
            `**Varför det brådskar:** står det ett farlighetsord (is/halka/frost) på **kod 1** i tabellen ovan ` +
            `faller förslaget om nivådelning, och den regionala gränsen (län 21–25 eller 17+20–25) blir ` +
            `alternativet. Står där bara ytord på kod 1 håller premissen och nivådelningen kan beslutas.\n\n` +
            `Beslutet är Bengts och Axels. Ingen motorändring görs på eget bevåg — den rör engine/vectors ` +
            `och tre körtider.\n\nEngångslarm: den här issuen skapas aldrig igen, öppen eller stängd.`,
        });
      }
    }
  } catch (e) {
    // Tappat signal ÄR ett vakthundsfel: vinterordet får inte passera obemärkt.
    problem.push(`**Vinterkollen (kort #52) kunde inte larma**: ${String(e)}`);
  }

  // 5. HAR FROSTEN KOMMIT? Samma sort som 4: en HÄNDELSE, egen etikett, egen issue, EN gång,
  //    och den får aldrig färga vakthunden röd. Bengts order 11/9 efter steg 0 (kort #89).
  //    Varför den måste larma i stället för att stå i en issue: steg 0:s frysfråga (0c) gav
  //    3–4 fall och behöver ~30, och avläsningen har en HÅRD deadline på GALLRING_DYGN (sju; tre 10/10–28/10, #511, #740) dygn — gallringen
  //    (#83, sql/044) tunnar allt äldre än så till en rad per halvtimme, och då kan arkivet
  //    inte längre säga NÄR regnet slutade (DECISIONS #97). En passiv påminnelse som ingen
  //    läser på tio dagar är i praktiken ingen påminnelse.
  //    SNUBBELTRÅD, INTE MÄTNING. Den räknar stationer med frusen yta — inte regnstopp följda
  //    av frost, som är 0c:s fråga. Att bygga om steg 0:s klassning här hade gett en andra
  //    implementation av samma regel, och det är precis vad driftvakten i steg 0 finns för att
  //    förhindra. Tråden säger "gå och titta"; knappen mäter.
  //    TRÖSKELN ÄR ETT GOLV MOT BRUS, ingen mätt gräns (trendens mening, TROSKLAR-TRENDEN §2):
  //    enstaka fjällstationer under noll i september ska inte väcka någon. Raden skrivs varje
  //    timme, så talet går att följa och tröskeln att ändra mot verkligheten.
  const FROST_STATIONER = 50;
  try {
    //    GIVARVAKTEN GÄLLER HÄR OCKSÅ (#75). Första provet 11/9 rapporterade "kallast −49,9 °C"
    //    — ingen vägyta, en trasig givare, samma sort som Storvik 2135 som stod på −10,7 °C i
    //    september och var appens enda halkpunkt. Snapshoten filtrerar bort dem med WX_SANE;
    //    den här frågan gjorde det inte, och en snubbeltråd som räknar trasiga givare kan väcka
    //    folk mitt i sommaren. Kravet är strängare än snapshotens: lufttemperaturen måste FINNAS,
    //    så att rimligheten går att pröva alls. En station vi inte kan kontrollera får inte väcka
    //    någon — "silence is a feature" gäller vakthunden med.
    const [f] = await sql`SELECT count(DISTINCT station_id)::int AS n, min(surface_temp_c) AS kallast
      FROM weather_observations
      WHERE sample_time > now() - interval '24 hours' AND surface_temp_c <= 0
        AND air_temp_c IS NOT NULL AND surface_temp_c >= air_temp_c - 12`;
    rad.push(`frost: ${f.n} stationer med yta <= 0 °C senaste dygnet (larm vid ${FROST_STATIONER})`);
    const prov = new URL(req.url).searchParams.get("frostprov") === "1";
    if (f.n >= FROST_STATIONER || prov) {
      // Provet bär egen etikett, annars förbrukar det det riktiga engångslarmet.
      const etikett = prov && f.n < FROST_STATIONER ? "frostlarm-prov" : "frostlarm";
      const tidigare = await gh(`/issues?state=all&labels=${etikett}&per_page=1`);
      const nu = new Date();
      if (!tidigare.length) {
        // Frosttriggern (DECISIONS #338, #352): bara vid det RIKTIGA larmet och bara kl 09 UTC — annars trycker nästa
        // 09-varv via grenen nedan. Provet trycker inga flöden (det gör ?utlosarprov=1).
        const tryckt = etikett === "frostlarm" && skaTrycka(nu, null) ? await utlos(FROSTFLODEN) : [];
        await gh(`/issues`, "POST", {
          title: `🥶 Frosten är här — kör steg 0 inom ${GALLRING_DYGN} dygn (kort #89)${prov && f.n < FROST_STATIONER ? " [PROV]" : ""}`,
          labels: [etikett],
          assignees: ["895845"],
          body: `${f.n} stationer har haft vägyta ≤ 0 °C det senaste dygnet` +
            `${f.kallast != null ? ` (kallast ${Number(f.kallast).toFixed(1)} °C)` : ""}. Tröskeln är ${FROST_STATIONER}.\n\n` +
            (tryckt.length ? `${FROSTTRYCK_MARK}\n**Vakthunden har tryckt mätningarna själv (DECISIONS #338):**\n${tryckt.map((t) => `- ${t}`).join("\n")}\n\n` +
              `Står något ❌ ovan: tryck det flödet för hand i Actions med samma värden.\n\n` : "") +
            `**Tryckningarna (DECISIONS #352, #511):** vakthunden trycker de fem mätningarna kl 09 UTC och sedan högst var ${TRYCK_INTERVALL_D}:a dygn så ` +
            `länge frosten varar; varje tryckning blir en kommentar här. **Att göra nu:** ${tryckt.length ? "inget, om allt står ✅ ovan" : "inget — första tryckningen kommer kl 09 UTC"}.\n\n` +
            `**Varför det brådskar — ${GALLRING_DYGN} dygn, inte "när det passar":** gallringen (kort #83, sql/044) ` +
            `tunnar allt äldre än ${GALLRING_DYGN} dygn till EN rad per station och halvtimme. Steg 0:s gap-vakt kastar ` +
            `varje omslag med mer än 20 minuters lucka, så gallrade dygn är obrukbara per konstruktion. ` +
            `Mätt 11/9 (DECISIONS #97): ogallrad vecka 157 användbara omslag av 1 971, gallrad vecka 32 av ` +
            `5 175. Läses frostnätterna för sent finns raderna kvar — men de kan inte längre säga NÄR ` +
            `regnet slutade, och 0a/0b/0c blir OAVGJORT.\n\n` +
            `**Vad som faktiskt ändras:** bara 0c. Avläsningen 11/9 gav 3–4 regnstopp följda av yta ≤ 1 °C; ` +
            `grinden behöver ~30. 0a (76 %, median 35 min), 0b, 0d och 0f ger samma svar som då.\n\n` +
            `**FYRA MÄTNINGAR VÄNTAR PÅ SAMMA NÄTTER, och ingen av dem kan ta dem ikapp:**\n` +
            `1. \`overgangar-steg0\` med \`dagar = ${GALLRING_DYGN}\` — kort #89, 0c (ovan)\n` +
            `2. \`grind-t-a\` — trenden (#88), kräver >= 30 frostnätter på >= 20 stationer\n` +
            `3. \`grind-r-a\` med \`land = se\` — rimfrosten (#46). Svensk körning är den ENDA som kan ` +
            `köra R-A4, molnkontrollen: SMHI:s molnstationer är svenska. Finsk körning är förhandsbesked.\n` +
            `4. \`grind-k-a\` — frysklassningen (#103), vars septembervakt kräver >= 100 punkter med ` +
            `UPPMÄTT frys. Den har hittills haft noll.\n\n` +
            `Bakgrund: #127, \`docs/OVERGANGAR-ANALYS.md\` §9, DECISIONS #96 och #97, kort #89.\n\n` +
            `Engångslarm: den här issuen skapas aldrig igen, öppen eller stängd.`,
        });
      } else if (etikett === "frostlarm" && skaTrycka(nu, null)) {
        // Omtryckningen (DECISIONS #352, #511): kl 09 UTC, högst var TRYCK_INTERVALL_D:e dygn, medan frosten når tröskeln. Klockan är den senaste
        // markerade tryckningen på issuen; `since` håller listan kort så att den nyaste alltid kommer med.
        const issue = tidigare[0];
        const kommentarer = await gh(`/issues/${issue.number}/comments?per_page=100&since=${new Date(+nu - 8 * 86_400_000).toISOString()}`);
        if (skaTrycka(nu, senasteTryck(issue, kommentarer))) {
          const tryckt = await utlos(FROSTFLODEN);
          await gh(`/issues/${issue.number}/comments`, "POST", {
            body: `${FROSTTRYCK_MARK}\n🔁 **Frosten varar — mätningarna tryckta igen** (${f.n} stationer med vägyta ≤ 0 °C senaste dygnet, ` +
              `DECISIONS #352):\n${tryckt.map((x) => `- ${x}`).join("\n")}\n\nStår något ❌: tryck det flödet för hand i Actions med ` +
              `samma värden. Nästa tryckning tidigast om ${TRYCK_INTERVALL_D} dygn, kl 09 UTC.`,
          });
          rad.push(`frost: ${tryckt.filter((x) => x.startsWith("✅")).length} av ${tryckt.length} frostflöden tryckta igen`);
        }
      }
    }
  } catch (e) {
    // Tappad signal ÄR ett vakthundsfel: frosten kommer en gång per år och kan inte tas om.
    problem.push(`**Frostvakten (kort #89) kunde inte larma**: ${String(e)}`);
  }

  // 6a. GÅR MÄTNINGSKÖRNINGARNA? (kort #101, Bengts order 12/9.)
  //    BAKGRUNDEN: grind V-A:s måndagskörning 7/9 fallerade i minutkrisens svallvågor, ingen
  //    larmade, och den omkörning DECISIONS #69 uttryckligen krävde uteblev i åtta dygn. Samma
  //    sak hade hänt cellmätningen, vars enda skarpa körning låg nio dygn gammal två dygn före
  //    radardomen. Två domar vilade på fel underlag utan att någon visste. Kort #81 regel 5 säger
  //    att varje nytt led ska få en rad i vakthunden innan det går skarpt — den regeln gällde
  //    drift, inte mätningar, och det här täpper hålet.
  //
  //    TVÅ VILLKOR, och det andra är det viktigare: (a) senaste körningen fallerade, (b) det var
  //    för länge sedan den kördes alls. (a) fångade V-A, men det farligare fallet är att
  //    GitHub-cronen helt enkelt INTE LEVERERAR — #70 mätte att den levererade 40 % av bokad takt.
  //    Då finns ingen körning att sätta en flagga på, och bara ålderskontrollen ser det.
  //
  //    SCHEMAT LÄSES DÄR DET BOR, inte ur en lista här: flödenas cron-rader OCH pulsklockans jobb i
  //    pg_cron (kort #160, 18/9). När #200 flyttade marknadsföringen till pulsklockan försvann dess
  //    cron-rad och vakten slutade bevaka den utan ett ord; ingest och grannar hade aldrig bevakats av
  //    samma skäl. Ett nytt schemalagt flöde bevakas därför från första timmen, var schemat än står.
  //    FRISTEN ÄR FAST, kadens + 3 h (kort #160 b): med × 1,5 fick ett veckojobb 10,5 dygn innan en
  //    utebliven måndag syntes — ju sällsyntare mätningen, desto viktigare är varje körning.
  const MATVAKT = "<!-- matvakt -->";
  const MATVAKT_FRIST_H = 3;
  try {
    const wfs = ((await gh(`/actions/workflows?per_page=100`)).workflows ?? [])
      .filter((w: any) => w.state === "active");
    // Filerna hämtas parallellt: ~20 anrop i ETT varv i stället för i följd (vakthunden har en
    // vägg-klocka att hålla sig inom).
    const filer = await Promise.all(wfs.map((w: any) =>
      gh(`/contents/${w.path}`)
        .then((f: any) => ({ w, yaml: atob(String(f.content).replace(/\n/g, "")) }))
        .catch(() => ({ w, yaml: "" }))));
    const puls = await sql`SELECT schedule, substring(command from 'workflows/([A-Za-z0-9._-]+)/dispatches') AS fil
      FROM cron.job WHERE jobname LIKE 'puls-%' AND active`;
    // Own cron lines and pulse jobs; a flow without either that starts after another flow (workflow_run, e.g. kuvos-stad) inherits
    // that flow's schedule (schemat.ts, 1/12).
    const schemalagda = scheman(filer, puls);
    const viaPuls = schemalagda.filter(({ w }) => puls.some((p) => String(w.path).endsWith(`/${p.fil}`))).length;
    const viaFlode = schemalagda.filter((x) => x.efter.length).length;
    // Kort #222: ett puls-jobb som avaktiveras eller raderas föll TYST ur bevakningslistan — vakten
    // såg en sen körning, aldrig ett försvunnet schema. Golvet är pulsklockans egen NYA-lista
    // (scripts/pulsklocka.ts); kontraktsgrinden vaktar att de två talen inte glider isär.
    const PULS_GOLV = 39;   // 39 sedan timkörningens reserv (DECISIONS #971); 37 sedan utkasten i Halkvakt live (DECISIONS #937); 34 sedan småvägsröstens dagliga kontroller (DECISIONS #883); 31 sedan småvägsröstens kedja (DECISIONS #849); 30 sedan morgonens reel (DECISIONS #806); 29 sedan storstädernas radar (DECISIONS #805); 28 sedan kvällens reel (DECISIONS #780); 27 sedan Meta-annonsernas eftermiddag (DECISIONS #746); 25 sedan Meta-annonserna (DECISIONS #735); 22 sedan kodgrinden (DECISIONS #734); 21 sedan den nya kandidatens kedja (DECISIONS #706); 19 sedan värdevakten (#1161, DECISIONS #688); 18 sedan larmen i Halkvakt live (kort #281, DECISIONS #627); 17 sedan Halkvakt live (kort #281, DECISIONS #600); 14 sedan kandidaten live (kort #343, DECISIONS #558); 12 sedan puls-favoritprov-synk (#534)
    rad.push(`pulsjobb: ${puls.length} aktiva (golv ${PULS_GOLV})`);
    if (puls.length < PULS_GOLV) problem.push(
      `**Pulsklockan har tappat jobb**: ${puls.length} aktiva av ${PULS_GOLV} — ett schema har avaktiverats eller raderats och faller tyst ur bevakningslistan (kort #222)`);
    const yamlAv = new Map(filer.map(({ w, yaml }) => [w.id, yaml]));
    const lagen = await Promise.all(schemalagda.map(async ({ w, crons }) => {
      const timmar = Math.min(...crons.map(kadensTimmar).filter((t): t is number => t !== null));
      const r = ((await gh(`/actions/workflows/${w.id}/runs?per_page=1`)).workflow_runs ?? [])[0];
      // STEG SOM FÖLL I EN GRÖN KÖRNING (Bengt 1/12, DECISIONS #1015 d; ./schemat.ts): bara felnivåns annoteringar bär dem.
      // -1 = gick inte att läsa, och det syns också.
      let fallna = 0;
      if (r?.conclusion === "success" && harFortsattVidFel(yamlAv.get(w.id) ?? "")) {
        try {
          const jobb = (await gh(`/actions/runs/${r.id}/jobs?per_page=100`)).jobs;
          if (!Array.isArray(jobb)) throw new Error("jobben saknas i svaret");
          for (const j of jobb) {
            const a = await gh(`/check-runs/${j.id}/annotations?per_page=100`);
            if (!Array.isArray(a)) throw new Error("annoteringarna saknas i svaret");
            fallna += fallnaSteg(a);
          }
        } catch { fallna = -1; }
      }
      return { namn: String(w.name), timmar, r, fallna };
    }));
    const sena: string[] = [];
    for (const { namn, timmar, r, fallna } of lagen) {
      // Fyndraden bär inga tal och ingen tid: mätvakten kommenterar bara när raderna ändras (#384).
      if (fallna > 0) sena.push(`**${namn}**: senaste körningen är grön, men ett steg med continue-on-error föll — läs körningens varningar`);
      else if (fallna < 0) sena.push(`**${namn}**: stegen i den senaste gröna körningen gick inte att läsa — ett steg som föll syns inte`);
      if (!Number.isFinite(timmar)) { sena.push(`**${namn}**: cron-uttrycket går inte att tolka — kadensen okänd, vakten blind`); continue; }
      if (!r) { sena.push(`**${namn}**: schemalagd men har ALDRIG kört`); continue; }
      const alderH = (Date.now() - new Date(r.created_at).getTime()) / 3600000;
      if (r.conclusion && r.conclusion !== "success" && r.conclusion !== "skipped")
        sena.push(`**${namn}**: senaste körningen ${r.conclusion} (${String(r.created_at).slice(0, 16)})`);
      // Kort #222: en HÄNGANDE körning (inget utfall än) passerade förut båda testen — den är varken
      // misslyckad eller gammal, eftersom klockan nollställdes när den startade.
      else if (!r.conclusion && alderH > timmar + MATVAKT_FRIST_H)
        sena.push(`**${namn}**: körningen hänger — startad ${alderH.toFixed(0)} h sedan utan utfall (kadens ${timmar} h)`);
      else if (alderH > timmar + MATVAKT_FRIST_H)
        sena.push(`**${namn}**: ${alderH.toFixed(0)} h sedan senaste körning, kadens ${timmar} h (frist ${MATVAKT_FRIST_H} h)`);
    }
    // SUPABASES EGNA JOBB (./cronjobb.ts): varje aktivt halkvakt-* i pg_cron mot sitt schema, fångstjobben mot halva horisonten. Den
    // senaste körningen efter runid (en körning som just startar har ingen starttid än) och den senaste starttiden. Aldrig command:
    // varken cron.job:s eller körningens, de bär nyckeln.
    try {
      const jobb = await sql`SELECT j.jobname, j.schedule, d.status, d.start_time
        FROM cron.job j LEFT JOIN (
          SELECT DISTINCT ON (r.jobid) r.jobid, r.status, max(r.start_time) OVER (PARTITION BY r.jobid) AS start_time
          FROM cron.job_run_details r WHERE r.jobid IN (SELECT jobid FROM cron.job WHERE jobname LIKE 'halkvakt-%')
          ORDER BY r.jobid, r.runid DESC) d ON d.jobid = j.jobid
        WHERE j.jobname LIKE 'halkvakt-%' AND j.active ORDER BY j.jobname`;
      const l = cronLage(jobb as unknown as CronJobb[], Date.now(), MATVAKT_FRIST_H);
      sena.push(...l.sena);
      rad.push(l.rad);
    } catch (e) { sena.push(`**pg_cron-jobben** gick inte att läsa — vakten blind: ${String(e).slice(0, 120)}`); }
    if (new URL(req.url).searchParams.get("matvaktprov") === "1")
      sena.push("**PROV** — påhittad rad för att bevisa mätvaktens larmväg. Försvinner vid nästa gröna körning.");
    rad.push(`mätvakten: ${schemalagda.length} schemalagda flöden (${viaPuls} via pulsklockan, ${viaFlode} efter ett annat flöde), ${sena.length} med problem`);

    // 6b. VÄXER KÄLLORNA? (kort #106, källkollen 12/9.) Tre tabeller bär varje dom vi ska
    //     fälla i vinter och ingen av dem hade en vakt: radarn är vattenplaningens enda
    //     kvarvarande trigger sedan grind V-A föll (#104), situation_archive är facit för
    //     varenda grind, och shadow_log är skuggans utdata.
    //
    //     EN TABELL SOM SLUTAR VÄXA I DAG SYNS INTE I APPEN FÖRRÄN I MARS, när underlaget
    //     skulle ha dömts. Det är därför den här frågan är en annan än healthcheckens, som
    //     har timmars tidshorisont och frågar om kedjan till appen är hel.
    //
    //     RADARN TESTAS MED KORSKONTROLL, inte med ren färskhet. radar_precip är
    //     händelsefiltrerad (sql/009: rad bara vid regn ≥ 0,1 mm/h), så en tyst tabell kan
    //     betyda rikstorrt väder — en färskhetsvakt hade larmat på solsken. Larmet går därför
    //     bara när radarn tigit MEDAN stationerna rapporterat nederbörd. Det fångar precis den
    //     fara som oroar: ingest.yml kör radar.ts med continue-on-error, så ett stående
    //     SMHI-fel lämnar jobbet grönt och ingen får veta.
    //
    //     polisen_events och smhi_warnings vaktas INTE här med flit: deras luckor är världens,
    //     inte vårt systems. Att ingen viltolycka rapporterats på ett dygn är inte ett fel. Att
    //     INGESTEN slutat hämta är det, och den frågan ställer check 1 via sync_state — för SMHI,
    //     som inte har någon kursor där, ställer 9c (b) den via smhi_synk (20/10).
    const alderH = (t: unknown) => t ? (Date.now() - new Date(t as string).getTime()) / 3600000 : null;
    const [sl] = await sql`SELECT max(run_at) t FROM shadow_log`;
    const [sa] = await sql`SELECT max(last_seen) t FROM situation_archive`;
    const [rp] = await sql`SELECT max(observed_at) t FROM radar_precip`;
    const [vatt] = await sql`SELECT count(*)::int AS n FROM weather_observations
      WHERE sample_time > now() - interval '3 hours' AND (rain OR snow OR rain_sum_mm > 0)`;
    // S7 (Bengt 18/9): KAMERAFACIT — bilderna som ska döma betan i mars (kort #157). Skuggmotorn sparar en bild per
    // kamera och tretimmarsperiod när ett svenskt larm med position ligger inom 15 km från en kamera. Bucketen stod tom
    // i sexton dygn utan att någon såg det; därför korskontroll som radarn: larm bara när skuggan haft minst 10 svenska
    // larm de senaste 12 h men inte en bild kommit in — ett lugnt dygn är inget fel. Prov: ?facitprov=1 låtsas att
    // senaste bilden är 99 h gammal.
    const facitprov = new URL(req.url).searchParams.get("facitprov") === "1";
    const [fc] = await sql`SELECT max(created_at) t FROM storage.objects WHERE bucket_id = 'facit'`;
    // V1 (Bengts ja 26/9, DECISIONS #380): fartkameralarm ger ingen facitbild längre — de var 94 % av larmen. Räknas de med här larmar
    // kontrollen på varje lugnt dygn. Bara larm med plats som INTE är fartkameror räknas; V2/V3:s bilder räknas i hinken som förut.
    const [sl12] = await sql`SELECT count(*)::int AS n FROM shadow_log s, jsonb_array_elements(s.alerts::jsonb) a
      WHERE s.run_at > now() - interval '12 hours' AND s.land = 'SE' AND a ->> 'geo' = 'punkt' AND a ->> 'kind' <> 'camera'`;
    // S4 (DECISIONS #201): förarfacit — betatestarnas svar. En rad, ingen dom; tom tills betan går i november.
    // Kort #196 (sql/025): provrader räknas aldrig som svar, men antalet syns; klockslaget skrivs i UTC.
    try {
      const [df] = await sql`SELECT count(*) FILTER (WHERE NOT prov)::int AS n, count(*) FILTER (WHERE prov)::int AS prov,
        max(received_at) FILTER (WHERE NOT prov) AS senast FROM driver_facit`;
      const senast = df.senast ? ` (senast ${new Date(df.senast).toISOString().slice(0, 16).replace("T", " ")}Z)` : "";
      rad.push(`förarfacit: ${df.n} svar${senast}${df.prov ? ` · ${df.prov} prov uteslutna` : ""}`);
    } catch { rad.push("förarfacit: tabellen saknas — hoppar"); }
    // Grepp 3 (DECISIONS #231/#232): databasens storlek. Gratisnivån skrivskyddade databasen vid 500 MB och larmet stod vid
    // 450 (#512); sedan Pro (#644, #652) larmar vakthunden vid 90 % av Pro-kvoten — över den kostar det extra eller stryps.
    // Prov: ?databasprov=1 sänker gränsen till 0 MB så att larmvägen syns.
    // Summan över alla databaser, som Supabase räknar kvoten (deras sida Database size): mallarna template0/template1 bar
    // 15 MB som den gamla frågan (bara current_database) inte såg — 469 mot 483 MB 15/10 (DECISIONS #569).
    try {
      const [db] = await sql`SELECT coalesce(sum(pg_database_size(datname)), 0)::bigint AS b FROM pg_database
        WHERE has_database_privilege(datname, 'CONNECT')`;
      const mb = Math.round(Number(db.b) / 1048576);
      const grans = new URL(req.url).searchParams.get("databasprov") === "1" ? 0 : Math.round(DB_KVOT_MB * KVOT_LARM_ANDEL);
      rad.push(`databas: ${mb} MB av ${DB_KVOT_MB / 1024} GB (larm vid ${grans} MB)`);
      if (mb >= grans) problem.push(`**DATABASEN ÄR ${mb} MB** — 90 % av Pro-kvoten ${DB_KVOT_MB / 1024} GB; över kvoten kostar det extra eller stryps, läs panelen (grepp 3, docs/GREPP3-ARKIVEN.md, DECISIONS #652)`);
    } catch { rad.push("databas: storleken kunde inte läsas"); }
    // Lagringen (Bengts ja 26/9, DECISIONS #380): facit-hinkens bilder och arkivexporten delar fillagringen, och bilderna ska ligga
    // kvar till mars (blindningen). Kamerafacit V2/V3 räknades till högst ≈ 760 MB till 1 mars. Gratisnivån hade 1 GB och larmet
    // stod vid 800 MB; sedan Pro larmar vakthunden vid 90 % av Pro-kvoten (#652).
    // Prov: ?lagringsprov=1 sänker gränsen till 0 MB så att larmvägen syns.
    try {
      const [st] = await sql`SELECT coalesce(sum((metadata->>'size')::bigint), 0)::bigint AS b FROM storage.objects`;
      const mb = Math.round(Number(st.b) / 1048576);
      const grans = new URL(req.url).searchParams.get("lagringsprov") === "1" ? 0 : Math.round(LAGRING_KVOT_MB * KVOT_LARM_ANDEL);
      rad.push(`lagring: ${mb} MB av ${LAGRING_KVOT_MB / 1024} GB (larm vid ${grans} MB)`);
      if (mb >= grans) problem.push(`**LAGRINGEN ÄR ${mb} MB** — 90 % av Pro-kvoten ${LAGRING_KVOT_MB / 1024} GB, och facit-hinkens bilder ska ligga kvar till mars (DECISIONS #380, #652, docs/UTREDNING-FARTKAMEROR-2026-09-26.md §7)`);
    } catch { rad.push("lagring: storleken kunde inte läsas"); }
    // DATAVAKTERNA (kort #292, DECISIONS #452): vad publiceringen säger om sina vakter (./datavakter.ts). Raden visar vilka stationer
    // karantänen och den långsamma vakten tystar; larmet kommer när samma källa varit oläsbar i I_RAD publiceringar i rad — då
    // tystas ingen trasig givare längre, och snapshoten går ut ändå. Prov: ?datavaktprov=1 låtsas att karantänen inte kunnat läsa.
    try {
      const svar = await sql`SELECT content FROM net._http_response WHERE created > now() - interval '1 hour'
        AND content LIKE '%"notes"%' AND content LIKE '%"segments"%' ORDER BY created DESC LIMIT ${I_RAD * 2}`;
      const pub = svar.map((r: any) => noter(r.content)).filter((n: string[] | null): n is string[] => n !== null);
      if (new URL(req.url).searchParams.get("datavaktprov") === "1")
        for (let i = 0; i < I_RAD; i++) pub[i] = [...(pub[i] ?? []), "karantän: weather_observations ej läsbar (DATAVAKTPROV) — ingen station i karantän"];
      const l = datavakter(pub);
      rad.push(datavaktRad(l, pub.length));
      if (l.ihallande.length) problem.push(`**Datavakterna kan inte läsa**: ${l.ihallande.join(", ")} — ${I_RAD} publiceringar i rad. ` +
        "Publiceringen går ut ändå (fail-soft), så en trasig givare kan tala igen (kort #292).");
    } catch (e) { rad.push(`datavakterna: publiceringens svar kunde inte läsas (${String(e).slice(0, 80)})`); }
    // STRÅKVAKTEN (DECISIONS #1036, kort #695, ./strakvakt.ts): larmar när en stråkdel saknats i STRAK_I_RAD kartrundor i rad, med
    // förslag på sträckor som kan ha ersatt den, och stänger när den senaste kartrundan hittar alla delar. Larmar vid förändring,
    // inte vid tillstånd (DECISIONS #384), som mätvakten. Aldrig problem.push() för en saknad del: ett namnbyte hos Trafikverket är
    // inget driftfel. Ett kvitto som saknas i STRAK_I_RAD kartrundor i rad är det (4/12): då kördes kontrollen inte, och tystnaden
    // betyder ingenting. ?strakprov=kvitto tar bort kvittot ur rundorna och prövar den vägen.
    try {
      const STRAKVAKT = "<!-- strakvakt -->";
      const svar = await sql`SELECT content FROM net._http_response WHERE created > now() - interval '2 hours'
        AND content LIKE '%"karta"%' AND content LIKE '%"segments"%' ORDER BY created DESC LIMIT 80`;
      const rundor = svar.map((r: any) => strakNoter(r.content)).filter((n: string[] | null): n is string[] => n !== null);
      const sprov = new URL(req.url).searchParams.get("strakprov");
      if (sprov === "1")
        for (let i = 0; i < STRAK_I_RAD; i++) rundor[i] = [...(rundor[i] ?? []), `${STRAK_NOT}E 45 'Prov - Prov' (jamtland; strakprov) — förslag: inga`];
      if (sprov === "kvitto")
        for (let i = 0; i < STRAK_I_RAD; i++) rundor[i] = (rundor[i] ?? []).filter((n) => !n.startsWith(STRAK_KVITTO));
      const larm = strakLarm(rundor);
      rad.push(strakRad(larm, rundor));
      if (strakOprovad(rundor)) problem.push(`**Stråkvakten är blind**: de ${STRAK_I_RAD} senaste kartrundorna bär inget kvitto från ` +
        "stråkkontrollen (`lsStrakSaknas` i `publish/lanssidor.ts`). Kontrollen kördes alltså inte, och en stråkdel som saknas larmar inte " +
        "förrän kvittot är tillbaka.");
      const sKropp = `${STRAKVAKT}` + "\n" + `**Stråkvakten ${new Date().toISOString()}**` + "\n" + "\n" +
        larm.map((n) => `- ❌ ${n.slice(STRAK_NOT.length)}`).join("\n") + "\n" + "\n" +
        "Trafikverket har bytt namn eller gräns på en sträcka, och stråket räknas utan delen: en resa som bara går på den försvinner ur " +
        "rutan och länssidorna. Rätta stråket i båda kopiorna, `STRAK` i `publish/lanssidor.ts` (bunta om och driftsätt `publicera`) och " +
        "`ruta.html` i halkvakt-karta. Förslagen är sträckor i samma län som delar ett ortnamn med den saknade, samma väg först; välj med " +
        "kartan (Sveg 3/12: gränsen flyttade och en bit hamnade på en annan väg, halkvakt-karta PR #53 och PR #2064). Rutans fem egna " +
        "stråk (Älvängen, Åre, Lidköping, Lysekil, Skillingaryd) finns inte i Halkvakts kopia och prövas inte här.";
      const minS = await enOppen("strakvakt", STRAKVAKT, rad);
      const fyndrader = (kropp: string) => kropp.split("\n").filter((l) => l.startsWith("- ")).join("\n");
      if (larm.length) {
        if (minS) {
          const tidigare = await gh(`/issues/${minS.number}/comments?per_page=100`);
          const forra = tidigare.length ? tidigare[tidigare.length - 1].body : minS.body;
          if (fyndrader(String(forra ?? "")) !== fyndrader(sKropp)) await gh(`/issues/${minS.number}/comments`, "POST", { body: sKropp });
        }
        else await gh(`/issues`, "POST", { title: "🛣️ Stråkvakten: en stråkdel saknas i dagens väglag", body: sKropp, labels: ["strakvakt"], assignees: ["895845"] });
      } else if (minS && rundor.length && strakHel(rundor[0])) {
        await gh(`/issues/${minS.number}/comments`, "POST", { body: `${STRAKVAKT}` + "\n" + "Stänger — den senaste kartrundan hittade varje stråkdel." });
        await gh(`/issues/${minS.number}`, "PATCH", { state: "closed" });
      }
    } catch (e) { rad.push(`stråkvakten: kunde inte köras (${String(e).slice(0, 80)})`); }
    // STRÄCKVAKTEN (DECISIONS #1119, kort #718, ./strackvakt.ts): ligger kandidatens punkter kvar på sin sträcka? Trafikverkets
    // omdelning 3/12 gav 114 punkter en annan vägs väta i tio dygn. vagpunkt_avvikelser() (sql/186) läses varje timme. Eget ärende,
    // larm vid förändring (DECISIONS #384), stängs när varje punkt ligger rätt. Att vakten inte går att läsa är ett driftfel: då
    // betyder tystnaden ingenting. Prov: ?strackprov=1 (öppnar ärendet; nästa varv stänger det).
    let avvikelser: Avvikelse[] | null = null;
    try {
      avvikelser = [...await sql`SELECT fran, till, count(*)::int AS punkter, round(max(egen_m))::int AS langst_m
        FROM vagpunkt_avvikelser() GROUP BY 1, 2 ORDER BY 3 DESC, 1, 2`] as unknown as Avvikelse[];
    } catch (e) { problem.push(`**Sträckvakten gick inte att läsa**: ${String(e).slice(0, 120)}`); }
    if (avvikelser) try {
      const fynd: Avvikelse[] = new URL(req.url).searchParams.get("strackprov") === "1"
        ? [...avvikelser, { fran: "strackprov", till: "strackprov", punkter: 1, langst_m: 1000 }] : avvikelser;
      rad.push(strackRad(fynd));
      const minK = await enOppen("strackvakt", STRACKVAKT, rad);
      if (fynd.length) {
        const kropp = strackKropp(fynd, new Date().toISOString());
        if (minK) {
          const tidigare = await gh(`/issues/${minK.number}/comments?per_page=100`);
          const forra = tidigare.length ? tidigare[tidigare.length - 1].body : minK.body;
          if (strackFynd(String(forra ?? "")) !== strackFynd(kropp)) await gh(`/issues/${minK.number}/comments`, "POST", { body: kropp });
        }
        else await gh(`/issues`, "POST", { title: "🧭 Sträckvakten: prognosens punkter ligger på fel sträcka", body: kropp, labels: ["strackvakt"], assignees: ["895845"] });
      } else if (minK) {
        await gh(`/issues/${minK.number}/comments`, "POST", { body: `${STRACKVAKT}` + "\n" + "Stänger — varje punkt ligger på sin sträcka." });
        await gh(`/issues/${minK.number}`, "PATCH", { state: "closed" });
      }
    } catch (e) { rad.push(`sträckvakten: ärendet kunde inte skrivas (${String(e).slice(0, 80)})`); }
    // 6c. VÄGLAGSARKIVET (#124, 12/9): samma korskontroll som radarn. En operatörsklassning
    //     står tills den ändras, så ren ålder säger inget — men står arkivet stilla MEDAN
    //     en väsentlig andel stationer ligger under noll är antingen ingesten trasig eller
    //     Trafikverket tyst. Tröskel: ≥ 10 % av stationerna med yta ≤ 0 senaste 3 h (Bengt:
    //     "alla 848 visar minus" inträffar aldrig och skulle aldrig fyra). Tystar INGET.
    const [rc] = await sql`SELECT max(modified_time) t FROM road_conditions WHERE NOT deleted`;
    const [kallt] = await sql`SELECT count(DISTINCT station_id)::int AS n,
        (SELECT count(DISTINCT station_id) FROM weather_observations WHERE sample_time > now() - interval '3 hours')::int AS alla
      FROM weather_observations WHERE sample_time > now() - interval '3 hours' AND surface_temp_c <= 0`;
    const aRc = alderH(rc.t);
    const kallAndel = kallt.alla ? kallt.n / kallt.alla : 0;
    const aSl = alderH(sl.t), aSa = alderH(sa.t), aRp = alderH(rp.t);
    const aFc = facitprov ? 99 : alderH(fc.t);
    const visa = (a: number | null) => a === null ? "tom" : a < 1 ? `${(a * 60).toFixed(0)} min` : `${a.toFixed(1)} h`;
    // FAVORITPROVET (DECISIONS #529, #532): favoriternas provmiljö skriver manifest.json i hinken `favoritprov` var 30:e min
    // (:08/:38, sql/047). Åldern läses ur filens egen generated_at, inte ur att den svarar 200. Larm först efter 75 min, alltså
    // två uteblivna körningar i rad vid :07: ett enstaka fel hos Trafikverket är provets sak, inte ett stopp. Oläsbar fil = tom.
    let aFp: number | null = null;
    try {
      const m = await (await fetch(`${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/favoritprov/manifest.json?t=${Date.now()}`, { cache: "no-store" })).json();
      aFp = alderH(m?.generated_at);
    } catch { /* aFp förblir null */ }
    // FAVORITER: appens rapportfil prövas i driftlarmet (3b) sedan (34), DECISIONS #686 punkt 2.
    // MCP-SERVERN (DECISIONS #630): den publika servern ska svara på tools/list med fyra verktyg. Den läser samma CDN-filer som
    // sajten, så ett stopp här är servern själv (deploy, gateway), inte datan.
    let mcpOk: boolean | null = null;
    try {
      const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/mcp`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
      mcpOk = r.ok && ((await r.json())?.result?.tools?.length ?? 0) === 4;
    } catch { mcpOk = false; }
    rad.push(`källor: skuggloggen ${visa(aSl)} · olycksarkivet ${visa(aSa)} · radarn ${visa(aRp)} (stationsnederbörd 3 h: ${vatt.n}) · väglaget ${visa(aRc)} (kalla stationer 3 h: ${kallt.n}/${kallt.alla}) · kamerafacit ${visa(aFc)} (skuggans svenska larm 12 h: ${sl12.n}) · favoritprovet ${visa(aFp)} · mcp${mcpOk ? "svarar" : "svarar inte"}`);

    const torra: string[] = [];
    if (mcpOk === false)
      torra.push("**MCP-servern** svarar inte på tools/list med fyra verktyg — AI-assistenter som kopplat in Halkvakt får inga svar (DECISIONS #630)");
    if (aSl === null || aSl > 2)
      torra.push(`**shadow_log** har inte växt på ${visa(aSl)} (skrivs var 30:e min) — skuggans utdata bär B3, V-B och upprepningen`);
    if (aSa === null || aSa > 3)
      torra.push(`**situation_archive** har inte växt på ${visa(aSa)} (~240 rader/dygn normalt) — facit för varenda grind`);
    if ((aRp === null || aRp > 3) && vatt.n > 0)
      torra.push(`**radar_precip** tyst i ${visa(aRp)} MEDAN ${vatt.n} stationsmätningar visat nederbörd de senaste 3 h — radarsteget i ingest.yml kör med continue-on-error och fäller inte jobbet`);
    if ((aFc === null || aFc > 12) && sl12.n >= 10)
      torra.push(`**kamerafacit** (bucketen \`facit\`) har inte fått en bild på ${visa(aFc)} MEDAN skuggan gett ${sl12.n} svenska larm med plats (fartkameror oräknade) de senaste 12 h — bilderna ska döma betan i mars; skuggmotorns svar bär skälen (\`facitSkal\`)${facitprov ? " — PROV, försvinner nästa timme" : ""}`);
    if ((aRc === null || aRc > 48) && kallAndel >= 0.10)
      torra.push(`**road_conditions** står stilla sedan ${visa(aRc)} MEDAN ${kallt.n} av ${kallt.alla} stationer (${(kallAndel * 100).toFixed(0)} %) legat på eller under noll de senaste 3 h — operatören borde klassa om; antingen ingest-live:s roadconditions() eller Trafikverket är tyst (#124)`);
    if (aFp === null || aFp > 1.25)
      torra.push(`**favoritprovet** (hinken \`favoritprov\`) har inte skrivit manifest.json på ${visa(aFp)} (körs :08/:38) — favoriternas provmiljö står still; funktionens svar med felet ligger i net._http_response`);

    // Egen livscykel, egen etikett. Aldrig problem.push() — se huvudkommentaren.
    const allt = [...sena.map((x) => `- ❌ KÖRNING · ${x}`), ...torra.map((x) => `- ❌ KÄLLA · ${x}`)];
    const mKropp = `${MATVAKT}` + "\n" + `**Mätvakten ${new Date().toISOString()}**` + "\n" + "\n" +
      (allt.length ? allt.join("\n") : "- ✅ alla schemalagda mätningar går och alla källor växer") +
      "\n" + "\n" + `Bevakade flöden: ${schemalagda.map((x) => String(x.w.name)).join(", ")}` +
      "\n" + "\n" + `En mätning som inte gick betyder att en DOM kan vila på gammalt underlag. Kolla vad ` +
      `flödet matar innan du kvitterar — det var så grind V-A låg åtta dygn på tre dygns regn.` +
      "\n" + "\n" + `Och en källa som slutat växa märks inte i appen förrän domen ska fällas i vinter.`;
    const minM = await enOppen("matvakt", MATVAKT, rad);
    // LARMA VID FÖRÄNDRING, INTE VID TILLSTÅND (Bengts order 28/9, DECISIONS #384). Den öppna issuen
    // ÄR det stående tillståndet; kommentarerna är förändringsloggen. Förut kommenterade vakten varje
    // timme så länge fyndet stod kvar — och trv-bevakning är ett VECKOJOBB: 28/9 gav det NIO identiska
    // kommentarer på issue #640 på nio timmar, och hade blivit ~168 innan nästa måndagskörning kunde
    // rensa flaggan. En vakt som ropar 168 gånger för en händelse lär sin läsare att skumma, och då
    // går det första äkta larmet förbi — samma mekanism som gravstenarna.
    // Jämförelsen görs på FYNDRADERNA, inte på hela kroppen: tidsstämpeln ändras varje varv.
    const fyndrader = (kropp: string) => kropp.split("\n").filter((l) => l.startsWith("- ")).join("\n");
    if (allt.length) {
      if (minM) {
        // per_page=100 räcker och taket är ofarligt: efter den här ändringen växer kommentarerna
        // bara vid förändring, så en mätvaktsissue når aldrig hundra av sig själv.
        const tidigare = await gh(`/issues/${minM.number}/comments?per_page=100`);
        const forra = tidigare.length ? tidigare[tidigare.length - 1].body : minM.body;
        if (fyndrader(String(forra ?? "")) !== fyndrader(mKropp))
          await gh(`/issues/${minM.number}/comments`, "POST", { body: mKropp });
      }
      else await gh(`/issues`, "POST", { title: "🔕 Mätvakten: en mätning går inte eller en källa har slutat växa", body: mKropp, labels: ["matvakt"], assignees: ["895845"] });
    } else if (minM) {
      await gh(`/issues/${minM.number}/comments`, "POST", { body: mKropp + "\n" + "\n" + "Stänger — mätningarna går och källorna växer igen." });
      await gh(`/issues/${minM.number}`, "PATCH", { state: "closed" });
    }
  } catch (e) {
    // Tappad signal ÄR ett vakthundsfel: en blind mätvakt är värre än ingen (#76-läxan).
    problem.push(`**Mätvakten (kort #101/#106) kunde inte köras**: ${String(e)}`);
  }

  // 7. LIGGER EN KÄLLÄNDRING OLÄST? (kort #31 + #149, Bengts order 12/9.)
  //
  //    Källvakten skapar ett issue när en källa ändrats, tilldelat Bengt, och GitHub skickar
  //    notisen. Det ÄR hela vägen från källa till människa — och den hade inget golv under sig:
  //    ingenting påminde om ett oläst larm. Uppmätt 12/9: issue #165 (met-api) låg öppet i elva
  //    timmar utan att något höjt rösten, och källvaktens enda schemalagda körning någonsin
  //    (7/9) dog i spending-limit-stoppet utan att någon märkte det på fem dygn.
  //
  //    En larmväg som fungerar EN gång är inte en larmväg. Den här checken är golvet.
  //
  //    DOMEN LÄSES UR RUBRIKEN, som källvakten sätter efter nyhetsbedömningen (#149):
  //      [RÖR OSS]        ⇒ 24 h. Ett beroende vi hämtar från har annonserat något.
  //      [VET INTE]       ⇒ 72 h. Måste läsas av en människa, men brådskar inte lika.
  //      (ingen dom)      ⇒ 72 h. Issues skapade FÖRE #149 bär ingen dom — de är inte vita.
  //      [RÖR OSS INTE]   ⇒ larmar ALDRIG. Bedömningen har redan svarat; att det ligger öppet
  //                          är städning, inte risk. Ett larm som aldrig kan tystna blir
  //                          ignorerat, och då dör de riktiga med det.
  //
  //    Egen etikett, egen livscykel, aldrig problem.push() — samma skäl som mätvakten: rött på
  //    driftvakthunden ska betyda att kedjan till appen är bruten NU. Ett oläst nyhetslarm är
  //    allvarligt, men det är inte det.
  const PAMINNELSE = "<!-- kallvaktspaminnelse -->";
  const FRIST: Record<string, number> = { "RÖR OSS": 24, "VET INTE": 72, "OBEDÖMD": 72 };
  try {
    const nyheter = (await gh(`/issues?state=open&labels=trv-nyhet&per_page=50`))
      .filter((i: any) => !i.pull_request);
    const forsenade: string[] = [];
    for (const i of nyheter) {
      const m = String(i.title).match(/\[(RÖR OSS INTE|RÖR OSS|VET INTE)\]/);
      const dom = m ? m[1] : "OBEDÖMD";
      const frist = FRIST[dom];
      if (frist === undefined) continue;                  // RÖR OSS INTE — se kommentaren ovan
      const alderH = (Date.now() - new Date(i.created_at).getTime()) / 3600000;
      if (alderH <= frist) continue;
      // Bedömningens egna rader ligger i kroppen. Att lyfta dem hit gör påminnelsen läsbar
      // utan att man öppnar issuet — det är skillnaden mellan en notis och en åtgärd.
      const brister = String(i.body ?? "").split("\n").filter((r) => r.includes("**Brister:**")).slice(0, 3);
      forsenade.push(`- ❌ **[${dom}]** #${i.number} öppet i ${(alderH / 24).toFixed(1)} dygn (frist ${frist} h): ${String(i.title).replace(/^[^ ]+ /, "").slice(0, 90)}`
        + (brister.length ? "\n" + brister.map((b) => `  ${b.trim()}`).join("\n") : ""));
    }
    if (new URL(req.url).searchParams.get("paminnelseprov") === "1")
      forsenade.push("- ❌ **PROV** — påhittad rad för att bevisa påminnelsens larmväg. Försvinner vid nästa körning utan prov.");
    rad.push(`källvaktspåminnelsen: ${nyheter.length} öppna källändringar, ${forsenade.length} över frist`);

    const pKropp = `${PAMINNELSE}` + "\n" + `**Källvaktspåminnelsen ${new Date().toISOString()}**` + "\n" + "\n" +
      (forsenade.length ? forsenade.join("\n") : "- ✅ ingen källändring ligger över sin frist") +
      "\n" + "\n" + `Frister: **RÖR OSS 24 h** · **VET INTE 72 h** · obedömda (före #149) 72 h. ` +
      `**RÖR OSS INTE larmar aldrig** — bedömningen har svarat, att det ligger öppet är städning.` +
      "\n" + "\n" + `Stäng nyhetsissuet när du läst det, så stängs den här av sig själv. ` +
      `Kräver posten kod: lägg ett kort på tavlan och skriv kortnumret i nyhetsissuet innan du stänger det.` +
      "\n" + "\n" + `Skälet att den här vakten finns: källvakten hade EN larmväg och inget golv. ` +
      `Issue #165 låg elva timmar utan att något höjt rösten, och den enda schemalagda körningen ` +
      `någonsin föll 7/9 utan att det märktes på fem dygn.`;
    const minP = await enOppen("kallvaktspaminnelse", PAMINNELSE, rad);
    if (forsenade.length) {
      if (minP) await gh(`/issues/${minP.number}/comments`, "POST", { body: pKropp });
      else await gh(`/issues`, "POST", { title: "🔔 Källvakten: en källändring ligger oläst över sin frist", body: pKropp, labels: ["kallvaktspaminnelse"], assignees: ["895845"] });
    } else if (minP) {
      await gh(`/issues/${minP.number}/comments`, "POST", { body: pKropp + "\n" + "\n" + "Stänger — inget ligger över frist längre." });
      await gh(`/issues/${minP.number}`, "PATCH", { state: "closed" });
    }
  } catch (e) {
    // Samma regel som mätvakten: en blind påminnelse är värre än ingen.
    problem.push(`**Källvaktspåminnelsen (kort #31/#149) kunde inte köras**: ${String(e)}`);
  }

  // 8. NÄRMAR VI OSS ACTIONS-TAKET? (kort #152, Bengts order 13/9: "Kan man ha någon mätning
  //    på taket så man vet när man närmar sig gränsen. Automatisk alltså".)
  //
  //    BAKGRUNDEN: 5/9 tog minuterna slut mitt i drift. Pipelinen stannade, appen serverade
  //    66 timmar gammal data, och det upptäcktes bara för att en människa råkade titta. Taket
  //    har HÅRT STOPP (Axels 35 USD, DECISIONS #81/#82) — det är inte en långsam försämring
  //    utan en vägg. 12/9 mättes takten till 202 min/dygn, vilket pekar mot 31–40 USD till 1/10.
  //
  //    VARFÖR VI RÄKNAR SJÄLVA i stället för att läsa fakturan: Billing-API:t kräver en nyckel
  //    med KONTObehörighet och PUBLISH_TOKEN har bara repo-behörigheter. Att skaffa den nyckeln
  //    är Axels handgrepp; den här vakten är byggd för att fungera utan den. Priset är två fel
  //    som vi känner till och därför skriver ut i varje larm i stället för att dölja:
  //      · TAKET ÄR KONTOOMFATTANDE, vi ser ETT repo. Bränner ett annat repo under samma konto
  //        minuter räknar vi för lågt. Vår siffra är ett GOLV för förbrukningen, aldrig ett facit.
  //      · GitHub avrundar per JOBB, vi per KÖRNING. Alla våra flöden har ett jobb utom
  //        android.yml som har två — där räknar vi en minut för lite per körning.
  //    Ett golv duger för frågan som ställdes, nämligen "närmar vi oss".
  //
  //    GRATISPOTTEN DRAS BORT FÖRST, och det är den lätta att missa: 2 000 minuter ingår per
  //    månad och nollställs den 1:a. En räknare som glömmer det rapporterar tjugo dollar den
  //    1 oktober när verkligheten är noll.
  //
  //    DET ANVÄNDBARA TALET ÄR PROGNOSEN, inte procenten. "I dagens takt slår taket i den 27:e"
  //    går att agera på; "62 % förbrukat" gör det inte.
  //
  //    TVÅ TAKTER, OCH BÅDA STÅR I LARMET (Bengts order 13/9). Förbrukningen läses ur
  //    månad-till-datum; PROGNOSEN räknas på en SLÄPANDE takt över de två senaste kompletta
  //    dygnen. Skälet är mätt och inte teoretiskt: 13/9 sa månadssnittet 311 min/dygn och pekade
  //    på 21 september, men i snittet låg fem flöden som slutade köra vid konsolideringen 8–9/9
  //    (ingest-fi, -no, -dk, publish-map, regn-30 — kort #53/#79/#85). Senaste dygnet var 232 och
  //    de två senaste 180. Ett snitt som räknar in nedlagda flöden svarar på fel fråga.
  //    Priset åt andra hållet: den släpande takten är känslig för en enskild byggskur. Därför
  //    skrivs BÅDA ut, och avviker de mer än 25 % säger larmet uttryckligen att marken rör sig.
  //
  //    KÖRS FYRA GÅNGER PER DYGN, inte varje timme: en räkning är ~30 API-anrop och budgeten
  //    rör sig 1–2 USD per dygn. Att lösa ett slöserifel med slöseri vore fel medicin.
  //
  //    FÄRGAR ALDRIG DRIFTVAKTHUNDEN RÖD — samma regel och samma skäl som mätvakten: rött ska
  //    betyda "kedjan till appen är bruten NU". Ett tak vi når om nio dygn är inte det, och låg
  //    det i samma issue skulle det hålla vakthunden röd i en vecka och dränka ett driftlarm.
  const KASSA = "<!-- kassavakt -->";
  const TAK_USD = 35;          // Axels spending limit (DECISIONS #81/#82) — hårt stopp vid gränsen
  const PRIS_PER_MIN = 0.008;  // USD, standard 2-core Linux
  const GRATIS_MIN = 2000;     // ingår per månad, nollställs den 1:a
  const LARM_ANDEL = 0.70;     // larma när FAKTISK förbrukning passerat denna andel av taket
  const SIDTAK = 10;           // max 10 sidor à 100 körningar PER DYGN — GitHub paginerar ändå bara till 1 000
  const KASSA_SAMTIDIGA = 6;   // dygn som hämtas samtidigt (kort #201) — lågt nog för GitHubs gräns för samtidiga anrop
  // PUBLIKT REPO (9/10, DECISIONS #501/#503): standardrunners i ett publikt repo debiteras inte. Är repot publikt räknas bara
  // körningar som startade före bytet, och prognosen räknar framåt med takten noll — annars larmar vakten om ett tak som inte
  // längre kan nås, och kort #311:s Verify ("0 USD debiterat månaden efter") kan aldrig bli sann. Tiden är repots updated_at
  // efter bytet (API 9/10), på minuten när; går repot tillbaka till privat räknas allt som förut.
  const PUBLIKT_FRAN = Date.parse("2026-10-09T09:45:00Z");
  try {
    const nu = new Date();
    const kassaprov = new URL(req.url).searchParams.get("kassaprov") === "1";
    if (nu.getUTCHours() % 6 !== 5 && !kassaprov) {
      rad.push(`kassan: räknas 05/11/17/23 UTC (nu ${String(nu.getUTCHours()).padStart(2, "0")})`);
    } else {
      const start = new Date(Date.UTC(nu.getUTCFullYear(), nu.getUTCMonth(), 1));
      const sedan = start.toISOString().slice(0, 10);
      const publikt = (await gh("")).private === false;
      // ETT DYGN I TAGET, inte hela månaden på en gång. GitHubs runs-endpoint paginerar bara
      // fram till 1 000 träffar och säger det inte: första bygget 13/9 räknade exakt 1 000
      // körningar, rapporterade 94 min/dygn och såg fullt rimligt ut — mot 202 som mätts
      // oberoende samma dygn. En vakt som tyst halverar sitt eget tal är värre än ingen vakt,
      // för den ger lugn på fel grund. Ett dygn rymmer långt under 1 000 körningar, och
      // dygnsvakten nedan larmar ändå om något dygn skulle slå i taket.
      let minuter = 0, korningar = 0, avkortad = false;
      // Dygnssummorna sparas medan vi ändå går igenom dygnen — den släpande takten nedan
      // kostar därför INGA extra API-anrop.
      const perDag = new Map<string, number>();
      // DYGNEN HÄMTAS PARALLELLT, KASSA_SAMTIDIGA åt gången (kort #201, 18/9). I följd växte tiden med månaden —
      // cirka 75 s dag 17 — och vakthunden hann inte svara inom pg_nets 120 s i kassavaktens timmar. Gratisnivån
      // stoppar funktionen vid 150 s, och det hade drabbat sista septemberveckan, när taket är som trängst.
      // Sidorna inom ett dygn hämtas fortfarande i följd: nästa sida behövs bara om den förra var full.
      const dagar: string[] = [];
      for (let d = new Date(start); d <= nu; d.setUTCDate(d.getUTCDate() + 1)) dagar.push(d.toISOString().slice(0, 10));
      const raknaDag = async (dag: string) => {
        let dagMin = 0, dagKorningar = 0, dagAvkortad = false;
        for (let sida = 1; sida <= SIDTAK; sida++) {
          const k = ((await gh(`/actions/runs?per_page=100&page=${sida}&created=${dag}`)).workflow_runs ?? []);
          for (const r of k) {
            // Pågående körningar räknas nästa varv — en halvfärdig körning har ingen sluttid.
            if (r.status !== "completed" || !r.run_started_at) continue;
            if (publikt && new Date(r.created_at).getTime() >= PUBLIKT_FRAN) continue;   // efter bytet: debiteras inte
            const sek = (new Date(r.updated_at).getTime() - new Date(r.run_started_at).getTime()) / 1000;
            dagMin += Math.max(1, Math.ceil(sek / 60));
            dagKorningar++;
          }
          if (k.length < 100) break;
          if (sida === SIDTAK) dagAvkortad = true;   // ett dygn med > 1 000 körningar: säg det
        }
        return { dag, dagMin, dagKorningar, dagAvkortad };
      };
      for (let i = 0; i < dagar.length; i += KASSA_SAMTIDIGA) {
        for (const x of await Promise.all(dagar.slice(i, i + KASSA_SAMTIDIGA).map(raknaDag))) {
          perDag.set(x.dag, x.dagMin);
          minuter += x.dagMin;
          korningar += x.dagKorningar;
          if (x.dagAvkortad) avkortad = true;
        }
      }
      const debiterat = Math.max(0, minuter - GRATIS_MIN);
      const kostnad = debiterat * PRIS_PER_MIN;
      const dygnIn = Math.max(1 / 24, (nu.getTime() - start.getTime()) / 86400000);
      const takt = minuter / dygnIn;
      const dygnIManaden = new Date(Date.UTC(nu.getUTCFullYear(), nu.getUTCMonth() + 1, 0)).getUTCDate();

      // SLÄPANDE TAKT (Bengts order 13/9, kort #152). Månadssnittet är rätt för frågan "vad har
      // vi förbrukat" men FEL för frågan "när tar det slut", eftersom det låser fast en takt som
      // kan ha upphört att gälla. Mätt 13/9: snittet sa 311 min/dygn och pekade på 21 september,
      // men i det snittet låg fem flöden som slutade köra 8–9/9 vid konsolideringen (ingest-fi,
      // ingest-no, ingest-dk, publish-map, regn-30, kort #53/#79/#85). Senaste dygnet var 232 och
      // de två senaste 180 — skillnaden mellan "agera i dag" och "vi har en vecka till".
      //
      // TVÅ KOMPLETTA DYGN, inte ett: ett enda dygn domineras av en byggskur. Och inte det
      // pågående dygnet, som alltid är delvis och därför räknar för lågt.
      // FALLBACK till månadssnittet den 1:a och 2:a, när inget komplett dygn finns än.
      const idag = nu.toISOString().slice(0, 10);
      const kompletta = [...perDag.keys()].filter((d) => d < idag).sort().slice(-2);
      const slapande = kompletta.length
        ? kompletta.reduce((s, d) => s + (perDag.get(d) ?? 0), 0) / kompletta.length : takt;
      // Avviker takterna mycket står marken och gungar under prognosen, och då ska det SÄGAS
      // i stället för att en av siffrorna tyst vinner.
      const gungar = !publikt && takt > 0 && Math.abs(slapande - takt) / takt > 0.25;
      const framat = publikt ? 0 : slapande;   // det som kan debiteras framåt

      // PROGNOSEN RÄKNAS PÅ DEN SLÄPANDE TAKTEN, och räknas framåt FRÅN NU i stället för från
      // månadens början — samma tal när takten är konstant, men rätt när den inte är det.
      const prognosUsd = Math.max(0, minuter + framat * (dygnIManaden - dygnIn) - GRATIS_MIN) * PRIS_PER_MIN;
      const takMin = GRATIS_MIN + TAK_USD / PRIS_PER_MIN;
      const dygnTillTak = framat > 0 ? (takMin - minuter) / framat : Infinity;
      const takDatum = dygnTillTak >= 0 && dygnIn + dygnTillTak <= dygnIManaden
        ? new Date(nu.getTime() + dygnTillTak * 86400000).toISOString().slice(0, 10) : null;
      rad.push(`kassan: ${minuter} min sedan ${sedan} (${korningar} körningar) · debiterat ${debiterat} min ` +
        `= ${kostnad.toFixed(2)} av ${TAK_USD} USD · takt ${takt.toFixed(0)} månad / ${slapande.toFixed(0)} släpande ` +
        `min per dygn · prognos ${prognosUsd.toFixed(0)} USD` +
        `${takDatum ? ` · TAKET SLÅR I ${takDatum}` : ""}${gungar ? " · TAKTEN ÄNDRAS" : ""}${avkortad ? " · AVKORTAD" : ""}` +
        `${publikt ? " · PUBLIKT sedan 2026-10-09 09:45 UTC: körningar därefter debiteras inte" : ""}`);

      const skal: string[] = [];
      if (kostnad >= TAK_USD * LARM_ANDEL)
        skal.push(`**${((kostnad / TAK_USD) * 100).toFixed(0)} % av taket förbrukat** — ${kostnad.toFixed(2)} av ${TAK_USD} USD.`);
      if (takDatum)
        skal.push(`**I den släpande takten (${slapande.toFixed(0)} min/dygn, snitt över ${kompletta.length || "—"} kompletta dygn) ` +
          `slår taket i den ${takDatum}**, alltså före månadsskiftet.`);
      if (gungar)
        skal.push(`**Takten ändras:** släpande ${slapande.toFixed(0)} mot månadssnittet ${takt.toFixed(0)} min/dygn. ` +
          `Prognosen räknas på den släpande — men den vilar alltså på mark som rör sig, och en byggskur ` +
          `eller ett nedlagt flöde slår igenom direkt. Läs båda talen innan du agerar på datumet.`);
      if (avkortad)
        skal.push(`Ett dygn hade fler än ${SIDTAK * 100} körningar och räkningen avkortades — talet är för lågt även för det här repot.`);
      if (kassaprov)
        skal.push("**PROV** — påhittad rad för att bevisa kassavaktens larmväg. Försvinner vid nästa körning under gränsen.");

      const kKropp = `${KASSA}` + "\n" + `**Kassavakten ${new Date().toISOString()}**` + "\n" + "\n" +
        (skal.length ? skal.map((s) => `- ⚠️ ${s}`).join("\n") : "- ✅ god marginal till taket") + "\n" + "\n" +
        `Förbrukat sedan ${sedan}: **${minuter} min** över ${korningar} körningar. Gratispotten ${GRATIS_MIN} min ` +
        `dras bort först ⇒ debiterat **${debiterat} min = ${kostnad.toFixed(2)} USD** av taket ${TAK_USD}. ` +
        `Takt: **${takt.toFixed(0)} min/dygn** månad-till-datum, **${slapande.toFixed(0)} min/dygn** släpande ` +
        `(${kompletta.length} kompletta dygn). Prognos för månaden **${prognosUsd.toFixed(0)} USD**.` + "\n" + "\n" +
        (publikt ? `**Repot är publikt sedan 2026-10-09 09:45 UTC** (DECISIONS #503): standardrunners debiteras inte, så bara ` +
          `körningarna före bytet räknas, och prognosen räknar framåt med takten noll.` + "\n" + "\n" : "") +
        `**Förbrukningen läses ur månadstalet, prognosen ur det släpande.** Månadssnittet låser fast ` +
        `en takt som kan ha upphört att gälla — 13/9 innehöll det fem flöden som lades ner 8–9/9 och ` +
        `pekade därför nio dygn fel. Det släpande talet är i gengäld känsligt för en enskild byggskur. ` +
        `Båda står här med flit; ingen av dem är sann ensam.` + "\n" + "\n" +
        `Slår taket i blir det HÅRT STOPP: grannar, ingest och healthcheck tystnar som 5/9. ` +
        `Livemotorn i Supabase påverkas inte — den kostar inga Actions-minuter.` + "\n" + "\n" +
        `**Talet är ett GOLV, inte fakturan.** Taket är kontoomfattande men vi ser bara ${REPO}; ` +
        `och GitHub avrundar per jobb medan vi avrundar per körning (android.yml har två jobb). ` +
        `Den exakta siffran kräver en nyckel med kontobehörighet och ligger hos Axel.`;
      const minK = await enOppen("kassavakt", KASSA, rad);
      if (skal.length) {
        if (minK) await gh(`/issues/${minK.number}/comments`, "POST", { body: kKropp });
        else await gh(`/issues`, "POST", { title: "💸 Kassavakten: Actions-taket närmar sig", body: kKropp, labels: ["kassavakt"] });
      } else if (minK) {
        await gh(`/issues/${minK.number}/comments`, "POST", { body: kKropp + "\n" + "\n" + "Stänger — god marginal igen." });
        await gh(`/issues/${minK.number}`, "PATCH", { state: "closed" });
      }
    }
  } catch (e) {
    // Samma regel som mätvakten och påminnelsen: en blind vakt är värre än ingen.
    problem.push(`**Kassavakten (kort #152) kunde inte köras**: ${String(e)}`);
  }

  // 9. HEALTHCHECKENS KONTROLLER (kort #87, Bengts order 14/9).
  //
  //    VARFÖR: `healthcheck.yml` kostar 12 Actions-minuter per dygn — 360 i månaden, vilket
  //    kassavakten (check 8) räknar mot ett tak som slår i slutet av september. Allt den gör är
  //    SQL eller en GET, och inget av det kräver Actions. Här kostar det noll.
  //
  //    KORTET SA FEM KONTROLLER. FILEN INNEHÅLLER TIO, och det upptäcktes när de skulle flyttas.
  //    Hade bara de fem porterats och healthcheck.yml sedan raderats hade fem kontroller
  //    försvunnit TYST — precis den sortens fel huset redan betalat för flera gånger. Därför
  //    flyttas alla tio, och kortets lista rättas i samma varv.
  //
  //    DE HÖR TILL DEN OPERATIVA VAKTEN, inte till en egen etikett som 6/7/8. Skälet: de mäter
  //    om kedjan är trasig här och nu — ett arkiv som står stilla, en gränssnapshot som tunnats
  //    ut, en kartfil som frusit. Det är samma sorts fel som check 1–3, och en trasig kedja ska
  //    inte behöva två ställen att synas på.
  //
  //    HEALTHCHECK.YML RADERAS INTE HÄR. Kortets Verify kräver en vecka där vakthunden larmat på
  //    ett FRAMKALLAT fel i var och en — `?larmprov` räcker inte. Tills dess kör båda parallellt,
  //    och kontraktsgrinden vaktar att trösklarna är identiska i de två implementationerna.
  try {
    const KARTA = "https://axelstar.github.io/halkvakt-karta/data";

    // 9a. Grannländernas skuggarkiv (kort #48). Schema-vaktat: CI:s PostGIS saknar fi/dk/no.
    for (const land of ["fi", "dk", "no"]) {
      try {
        const r = await sql.unsafe(`SELECT synced_at FROM ${land}.sync_state ORDER BY synced_at DESC LIMIT 1`);
        if (!r.length) continue;
        const min = (Date.now() - new Date(r[0].synced_at).getTime()) / 60000;
        rad.push(`${land}-arkivet: ${min.toFixed(0)} min (gräns 120)`);
        if (min > 120) problem.push(`**${land}-arkivet står stilla**: ${min.toFixed(0)} min sedan synk (gräns 120) — ingest-${land}?`);
      } catch { rad.push(`${land}-arkivet: schemat saknas — hoppar`); }
    }

    // 9b. Gränssnapshoten (kort #49). Golven är MÄTTA, inte valda: FI 16–20, NO 42 vid mätningen.
    //     Vägindexet först, som publiceringen (DECISIONS #742, #781): lådan 1,17° (BORDER_DEG i publish/snapshot-core.ts,
    //     1,163°, avrundad uppåt) sållar vägarna, och samma ST_DWithin avgör. Med ST_Collect tog räkningen 20–23 s per land.
    for (const [land, golv] of [["fi", 10], ["no", 20]] as [string, number][]) {
      try {
        const r = await sql.unsafe(`
          SELECT count(*)::int AS n FROM ${land}.weather_latest f
          WHERE f.sample_time > now() - interval '3 hours'
            AND EXISTS (SELECT 1 FROM road_conditions r
                        WHERE NOT r.deleted AND r.geom IS NOT NULL AND r.geom && ST_Expand(f.geom, 1.17)
                          AND ST_DWithin(f.geom::geography, r.geom::geography, 40000))`);
        const n = Number(r[0].n);
        rad.push(`gräns-wx ${land.toUpperCase()}: ${n} nåbara inom 40 km (golv ${golv})`);
        if (n < golv) problem.push(`**Gränssnapshoten tunn**: bara ${n} ${land.toUpperCase()}-stationer nåbara (golv ${golv}) — ${land}-ingest eller gränslogiken?`);
      } catch { rad.push(`gräns-wx ${land}: schemat saknas — hoppar`); }
    }

    // 9c. De VILANDE källorna. Check 1 ovan ger dem ingen gräns alls ("GitHub-flödet, vilar") —
    //     healthchecken hade 150 min, och utan den raden kan en kamerakursor frysa osett.
    //     RÄTTAT 20/9 (kort #222): villkoret var `kallor.length < 4`, men det finns FEM källor och
    //     rader raderas aldrig — det kunde alltså aldrig bli sant. Nu en NAMNGIVEN lista, så att
    //     bortfallet av en enskild kursor larmar med sitt namn i stället för att döljas av antalet.
    const VANTADE_KALLOR = ["cameras", "deviations", "road_conditions", "road_conditions_arkiv", "weather"];
    const kallor = await sql`SELECT source, synced_at FROM sync_state ORDER BY source`;
    const saknade = VANTADE_KALLOR.filter((s) => !kallor.some((r: any) => r.source === s));
    rad.push(`sync_state: ${kallor.length} källor (väntade ${VANTADE_KALLOR.length})`);
    if (saknade.length) problem.push(`**sync_state saknar ${saknade.join(", ")}** — en kursor har fallit bort (kort #222)`);
    for (const r of kallor) {
      if (["deviations", "road_conditions", "weather"].includes(r.source)) continue;   // hårda i check 1
      const min = (Date.now() - new Date(r.synced_at).getTime()) / 60000;
      rad.push(`${r.source}: ${min.toFixed(0)} min (mjuk gräns 150)`);
      if (min > 150) problem.push(`**${r.source} står stilla**: ${min.toFixed(0)} min (gräns 150)`);
    }
    // 9c (b). SMHI:s varningssynk (Källornas genomgång 20/10). Synken går med ingest.yml varje timme och lämnar en rad i
    //     smhi_synk även när flödet är tomt (sql/024). Förut gav ett SMHI-fel en tom lista som tömde nuläget och skrevs som
    //     "0 varningar"; sedan 20/10 hoppas blocket över vid fel, så att en rad som uteblir betyder att synken inte gått.
    //     Gränsen 150 min som de vilande källorna ovan: en missad timme är ingen olycka, två är det.
    try {
      const [ss] = await sql`SELECT round(extract(epoch FROM now() - max(synkad_at)) / 60) AS min FROM smhi_synk`;
      rad.push(`smhi_synk: ${ss?.min ?? "aldrig"} min (mjuk gräns 150)`);
      if (ss?.min === null || ss?.min === undefined || Number(ss.min) > 150)
        problem.push(`**SMHI:s varningssynk står stilla**: senaste synk för ${ss?.min ?? "aldrig"} min sedan (gräns 150) — fel hos SMHI eller i ingest.yml`);
    } catch { rad.push("smhi_synk: tabellen saknas — hoppar"); }

    // 9d. Livemotorns egen cron-puls. Tål att job_run_details inte är läsbar.
    //     ⚠️ VAD DEN INTE BEVISAR (kort #222): pg_net är ASYNKRONT, så `succeeded` betyder att anropet
    //     LADES I KÖ — inte att ingest-live svarade. Ett 500-svar syns aldrig här. Därför mäts också
    //     EFFEKTEN nedan: rör sig arkivet? Det är det enda som bevisar att jobbet gjorde något.
    try {
      const c = await sql`SELECT status, end_time FROM cron.job_run_details
        WHERE jobid = (SELECT jobid FROM cron.job WHERE jobname = 'halkvakt-ingest-live')
        ORDER BY end_time DESC LIMIT 1`;
      if (c.length) {
        rad.push(`livemotorns cron: ${c[0].status}`);
        if (c[0].status === "failed") problem.push(`**Livemotorns senaste cron-körning FAILED** @ ${c[0].end_time}`);
      }
    } catch { rad.push("livemotorns cron: job_run_details ej läsbar — hoppar"); }
    //     9d (b). EFFEKTEN. Står situation_archive still kör cron men anropet når inte fram.
    //     GRÄNSEN 3 h, inte 30 min (kort #243, DECISIONS #343, Bengts ja 24/9): arkivet rörs bara när Trafikverket ÄNDRAR en
    //     avvikelse, inte varje minut som kommentaren här förut sa. Mätt 24/9: 32 gluggar > 30 min på sju dygn, medel 54 min,
    //     största 128 min — issue #528 (24/9 03:07Z) var ett sådant falsklarm, medan livemotorn svarade varje minut. Tre timmar
    //     ger 52 minuters marginal mot den största uppmätta gluggen och fångar ett riktigt stopp (kort #222) inom tre timmar.
    const LIVEMOTOR_EFFEKT_MIN = 180;
    const [eff] = await sql`SELECT round(extract(epoch FROM now() - max(last_seen)) / 60) AS min FROM situation_archive`;
    rad.push(`livemotorns effekt: situation_archive rörd för ${eff?.min ?? "aldrig"} min sedan (gräns ${LIVEMOTOR_EFFEKT_MIN})`);
    if (eff?.min === null || eff?.min === undefined || Number(eff.min) > LIVEMOTOR_EFFEKT_MIN) problem.push(
      `**Livemotorn kör men arkivet rör sig inte**: situation_archive ${eff?.min ?? "aldrig"} min gammal (gräns ${LIVEMOTOR_EFFEKT_MIN}) — cron säger succeeded, men pg_net köar bara anropet (kort #222)`);

    // 9e. Fältgolvet (kort #48). EXISTS-vaktat: larma aldrig på ett fält som aldrig funnits —
    //     en fail-soft-gren för något ofött är ett tyst ALDRIG åt andra hållet.
    try {
      const [f] = await sql`SELECT
        (SELECT count(*) FROM weather_latest WHERE wind_speed_ms IS NOT NULL)::int AS vind_nu,
        (SELECT EXISTS (SELECT 1 FROM weather_observations WHERE wind_speed_ms IS NOT NULL)) AS vind_fott,
        (SELECT count(*) FROM weather_latest WHERE visibility_m IS NOT NULL)::int AS sikt_nu,
        (SELECT EXISTS (SELECT 1 FROM weather_observations WHERE visibility_m IS NOT NULL)) AS sikt_fott`;
      rad.push(`fältgolv: vind ${f.vind_nu} (golv 100), sikt ${f.sikt_nu} (golv 30)`);
      if (f.vind_fott && Number(f.vind_nu) < 100) problem.push(`**Vindfältet dött**: ${f.vind_nu} stationer (golv 100) trots tidigare skörd`);
      if (f.sikt_fott && Number(f.sikt_nu) < 30) problem.push(`**Siktfältet dött**: ${f.sikt_nu} stationer (golv 30) trots tidigare skörd`);
    } catch { rad.push("fältgolv: kolumnerna inte födda — hoppar"); }

    // 9f. Arkivvakten (kort #51, DECISIONS #71). Frågar inte "växte arkivet" — i september är
    //     tystnad korrekt. Frågar: finns ett NUVARANDE tillstånd som borde hunnit arkiveras?
    //     Ingesten går varje timme, så 3 h betyder tre passerade körningar: förlorat, inte försenat.
    try {
      const [a] = await sql`SELECT
        (SELECT count(*) FROM road_conditions c
           WHERE NOT c.deleted AND c.modified_time IS NOT NULL
             AND c.modified_time < now() - interval '3 hours'
             AND NOT EXISTS (SELECT 1 FROM road_condition_history h
                             WHERE h.segment_id = c.segment_id AND h.modified_time = c.modified_time))::int AS saknade,
        (SELECT count(*) FROM road_conditions WHERE NOT deleted AND modified_time IS NOT NULL
           AND modified_time < now() - interval '3 hours')::int AS provade`;
      rad.push(`arkivvakt: ${a.saknade} oarkiverade av ${a.provade} prövade (>3 h)`);
      if (Number(a.saknade) > 0) problem.push(`**Arkivläcka**: ${a.saknade} nuvarande tillstånd saknas i road_condition_history trots >3 h — vinterarkivet tappar rader (kort #51)`);
    } catch { rad.push("arkivvakt: road_condition_history saknas — hoppar"); }

    // 9g. Räknarna: en halv synk ser inte trasig ut, den ser bara mindre ut.
    const [n] = await sql`SELECT
      (SELECT count(*) FROM cameras WHERE NOT deleted)::int AS kameror,
      (SELECT count(*) FROM road_conditions WHERE NOT deleted)::int AS segment`;
    rad.push(`räknare: ${n.kameror} kameror (golv 2000), ${n.segment} segment (golv 400)`);
    if (Number(n.kameror) < 2000) problem.push(`**Kamerorna tunnats ut**: ${n.kameror} (golv 2000) — trasig synk?`);
    if (Number(n.segment) < 400) problem.push(`**Segmenten tunnats ut**: ${n.segment} (golv 400) — trasig synk?`);

    // 9h. Kartans meta.json. Check 3 mäter APPENS manifest; det här är kartsajten, en annan fil
    //     med en annan publiceringsväg. Att de båda är "publicera" gör dem inte till samma led.
    try {
      const m = await (await fetch(`${KARTA}/meta.json?t=${Date.now()}`, { cache: "no-store" })).json();
      const min = (Date.now() - new Date(m.generated_at).getTime()) / 60000;
      rad.push(`kartans meta.json: ${min.toFixed(0)} min (gräns 90)`);
      if (min > 90) problem.push(`**Kartans meta.json ${min.toFixed(0)} min gammal** (gräns 90) — publicera står stilla?`);
    } catch (e) { problem.push(`**Kunde inte läsa kartans meta.json**: ${String(e)}`); }

    // 9i. Kameralagret (#38b). Publiceringen är fail-soft, så ett permanent TRV-fel lämnar annars
    //     en gammal fil kvar på CDN i tysthet — exakt kameror-vaglag-läxan. Gränsen är generös
    //     med flit: kamerorna ändras sällan, vakten är mot "trasigt för evigt".
    try {
      const k = await (await fetch(`${KARTA}/kameror-vaglag.geojson?t=${Date.now()}`, { cache: "no-store" })).json();
      const antal = k?.features?.length ?? 0;
      const dygn = k?.generated_at ? (Date.now() - new Date(k.generated_at).getTime()) / 86_400_000 : null;
      rad.push(`kameror-vaglag: ${antal} st (golv 500)${dygn === null ? ", ingen stämpel" : `, ${dygn.toFixed(1)} dygn (gräns 7)`}`);
      if (antal < 500) problem.push(`**Kameralagret tunt**: ${antal} kameror (golv 500)`);
      if (dygn !== null && dygn > 7) problem.push(`**Kameralagret ${dygn.toFixed(1)} dygn gammalt** (gräns 7) — TRV-steget i publiceringen fallerar permanent?`);
    } catch (e) { problem.push(`**Kunde inte läsa kameror-vaglag.geojson**: ${String(e)}`); }

    // 9j. ARKIVBACKUPEN (kort #223, 20/9). Veckodumpen av arkivet (arkivbackup.yml, kort #213) kör i
    //     Actions — och Actions dog tyst 5/9. Då tystnar dumpen och healthchecken samtidigt, och den
    //     här vakten är den enda som kör utanför. Sedan 9/10 ligger dumpen i hinken `arkiv` i Supabase, i delar
    //     `dump/<namn>.dump.delNN` (arkivdump, DECISIONS #495), inte som GitHub-release: vakten räknar dumparna och läser den
    //     nyaste delens tid ur storage.objects. Ingen alls, eller äldre än gränsen ⇒ larm. Prov: ?arkivprov=1 låtsas att den är 99 dygn.
    try {
      const [ab] = await sql`SELECT count(DISTINCT split_part(name, '.del', 1))::int AS n, max(created_at) AS t
        FROM storage.objects WHERE bucket_id = 'arkiv' AND name LIKE 'dump/%.dump.del%'`;
      const arkivprov = new URL(req.url).searchParams.get("arkivprov") === "1";
      const aDygn = arkivprov ? 99 : ab.t ? (Date.now() - new Date(ab.t).getTime()) / 86_400_000 : null;
      rad.push(`arkivbackup: ${ab.n} dumpar i hinken, senaste ${aDygn === null ? "saknas" : `${aDygn.toFixed(1)} dygn`} (gräns ${ARKIVBACKUP_MAX_DYGN})${arkivprov ? " — PROV" : ""}`);
      if (aDygn === null || aDygn > ARKIVBACKUP_MAX_DYGN)
        problem.push(`**Arkivet saknar färsk backup**: senaste dump ${aDygn === null ? "finns inte" : `${aDygn.toFixed(1)} dygn gammal`} (gräns ${ARKIVBACKUP_MAX_DYGN}) — kör arkivbackup.yml med knappen; står Actions stilla är arkivet oskyddat (kort #213/#223)${arkivprov ? " — PROV, försvinner nästa timme" : ""}`);
    } catch (e) { problem.push(`**Kunde inte läsa arkivbackupens hink**: ${String(e)}`); }
    // 9k. ARKIVEXPORTEN (kort #83 steg 2a, DECISIONS #334). Exporten får ligga efter medan den beta av eftersläpningen, men
    //     inte STÅ STILLA: färdiga dygn som inte exporterats OCH ingen export på tre timmar ⇒ larm. Står exporten stilla
    //     raderas heller ingenting (bara bokförda dygn får tas), så databasvakten (90 % av Pro-kvoten, #652) är den andra vakten.
    try {
      const [x] = await sql`SELECT arkiv_efterslap() AS efter, (SELECT count(*)::int FROM arkiv_export) AS dygn,
        (SELECT max(dag)::text FROM arkiv_export) AS senast_dag,
        (SELECT round(extract(epoch FROM now() - max(exporterad)) / 3600, 1) FROM arkiv_export) AS timmar,
        (SELECT count(*)::int FROM arkiv_export WHERE raderad IS NOT NULL) AS raderade`;
      rad.push(`arkivexport: ${x.dygn} dygn exporterade (senast ${x.senast_dag ?? "–"}, ${x.timmar ?? "–"} h sedan), ${x.efter} väntar, ${x.raderade} raderade ur databasen`);
      if (x.efter > 3 && (x.timmar === null || Number(x.timmar) > 3))
        problem.push(`**Arkivexporten står still**: ${x.efter} färdiga dygn väntar och ingen export på ${x.timmar ?? "–"} h — läs net._http_response för arkivexport (kort #83, DECISIONS #334)`);
      // Trendtabellerna och radarn (kort #347, DECISIONS #569, sql/053): samma rad och samma larm, räknat i tabelldygn.
      // Gränsen är antalet tabeller (DECISIONS #608): vid midnatt UTC blir ett dygn per tabell färdigt och exporten tar dem
      // :40, så först mer än ett dygn per tabell är stillastående. Talet 3 var antalet före sql/057 och larmade i glappet.
      const [y] = await sql`SELECT arkiv2_efterslap() AS efter, (SELECT count(*)::int FROM arkiv_export_tabell) AS dygn,
        (SELECT count(DISTINCT tabell)::int FROM arkiv_export_tabell) AS tabeller,
        (SELECT round(extract(epoch FROM now() - max(exporterad)) / 3600, 1) FROM arkiv_export_tabell) AS timmar,
        (SELECT count(*)::int FROM arkiv_export_tabell WHERE raderad IS NOT NULL) AS raderade`;
      rad.push(`arkivexport, trendtabellerna och radarn: ${y.dygn} tabelldygn exporterade (${y.timmar ?? "–"} h sedan), ${y.efter} väntar (gräns ${y.tabeller}), ${y.raderade} raderade ur databasen`);
      if (y.efter > y.tabeller && (y.timmar === null || Number(y.timmar) > 3))
        problem.push(`**Arkivexporten av trendtabellerna och radarn står still**: ${y.efter} färdiga tabelldygn väntar och ingen export på ${y.timmar ?? "–"} h — läs net._http_response för arkivexport (kort #347, DECISIONS #569)`);
    } catch (e) { problem.push(`**Kunde inte läsa arkivexporten**: ${String(e).slice(0, 160)}`); }
    // 9l. PUBLICERINGENS BYGGE (körlistan B6, DECISIONS #896). Avbrottsvillkoret i #833 kräver medianen för bygget veckan före
    //     påslaget, men svaren finns bara kvar i pg_net i omkring sex timmar. Vakten samlar därför byggtiden varje timme (sql/115)
    //     och larmar när brytarna är på och två körningar i rad tog mer än det dubbla av referensen. Orden står i bygge.ts.
    try {
      const [{ n: nya }] = await sql`SELECT publicera_bygge_samla() AS n`;
      const [b] = await sql`SELECT * FROM publicera_bygge_lage()`;
      rad.push(byggeRad(b as unknown as ByggeLage, Number(nya)));
      const larm = byggeLarm(b as unknown as ByggeLage);
      if (larm) problem.push(larm);
    } catch (e) { problem.push(`**Kunde inte läsa publiceringens byggtid**: ${String(e).slice(0, 160)}`); }
  } catch (e) {
    // Samma regel som de andra: en blind vakt är värre än ingen.
    problem.push(`**Healthcheckens kontroller (kort #87) kunde inte köras**: ${String(e)}`);
  }

  // 10. NYCKELKALENDERN (kort #86, bedömning v3 N3, DECISIONS #190 — Bengts order 15/9).
  //     Två nycklar går ut mitt i säsongen, och båda dör TYST: publicera får 401 ⇒ CDN fryser ⇒
  //     appens åldersspärr tystnar vakten (5/9-läget), och den här vakthundens larmväg går på samma
  //     PAT. Därför läses PAT:ens utgång LIVE ur GitHubs svarshuvud
  //     (github-authentication-token-expiration): roterar Axel nyckeln flyttas datumet av sig självt,
  //     och en rotation som INTE nått Supabase-hemligheten syns som ett datum som inte flyttat sig.
  //     Supabase-tokenen (deploy-knappen) har inget sådant huvud och bär sitt datum här.
  //     Egen etikett, egen cykel, aldrig problem.push() — samma regel som mätvakten. Issuen skrivs
  //     en gång om dygnet (06 UTC), inte varje timme: ett datum ändras inte på en timme.
  //     Varsel 14 dygn: rotationsläxan (CLAUDE.md) kräver ett BEVIS efter bytet, och det tar dagar
  //     att få en publicering, en deploy och ett larm igenom med den nya nyckeln. Prov: ?nyckelprov=1
  const NYCKEL_VARSEL_DYGN = 14;
  const SUPABASE_TOKEN_UTGAR = "2026-12-08";   // GitHub Secret SUPABASE_ACCESS_TOKEN — flyttas när den roterats
  try {
    const nyckelprov = new URL(req.url).searchParams.get("nyckelprov") === "1";
    const svar = await fetch(`https://api.github.com/repos/${REPO}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" } });
    await svar.text();   // kroppen används inte, men lämnas inte oläst
    const pat = (svar.headers.get("github-authentication-token-expiration") ?? "").match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
    // Pulsklockans nyckel (kort #160, 18/9): pulsjobben i pg_cron bär en GitHub-nyckel i sina kommandon —
    // rotationens fjärde ställe, som kort #86 inte räknade. Den läses i databasen och används bara för att fråga
    // GitHub om sin utgång; den skrivs aldrig ut. Flera olika nycklar i pulsjobben är ett larm: då har ett byte
    // bara nått en del av dem. Byts med pulsklocka.yml i läget nyckel.
    const pn = await sql`SELECT DISTINCT substring(command from '(?:Bearer|token) +([A-Za-z0-9_]+)') AS n
      FROM cron.job WHERE jobname LIKE 'puls-%'`;
    let pulsDatum: string | null = null;
    if (pn.length === 1 && pn[0].n) {
      const ps = await fetch(`https://api.github.com/repos/${REPO}`, {
        headers: { Authorization: `Bearer ${pn[0].n}`, Accept: "application/vnd.github+json" } });
      await ps.text();
      pulsDatum = (ps.headers.get("github-authentication-token-expiration") ?? "").match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
    }
    rad.push(`nyckel pulsklockan: ${pn.length} olika i pulsjobben · samma som PAT: ${pn.length === 1 && pn[0].n === token ? "ja" : "nej"}`);
    const nycklar = [
      { namn: "PAT (publicera + vakthundens larmväg)", datum: pat },
      { namn: "Pulsklockans nyckel (pg_cron)", datum: pulsDatum },
      { namn: "Supabase-token (deploy-knappen)", datum: SUPABASE_TOKEN_UTGAR },
    ];
    const sena: string[] = [];
    const rader: string[] = [];
    if (pn.length !== 1)
      sena.push(`- ❌ **Pulsjobben bär ${pn.length} olika nycklar** — ett byte har bara nått en del av dem. Kör pulsklocka.yml i läget nyckel.`);
    for (const n of nycklar) {
      if (!n.datum) { rad.push(`nyckel ${n.namn}: utgång okänd (inget svarshuvud)`); rader.push(`- ${n.namn}: GitHub gav inget utgångsdatum — läs det i Settings`); continue; }
      const dygn = Math.floor((new Date(n.datum).getTime() - Date.now()) / 86_400_000);
      rad.push(`nyckel ${n.namn}: går ut ${n.datum} (${dygn} dygn, varsel ${NYCKEL_VARSEL_DYGN})`);
      rader.push(`- ${n.namn}: går ut **${n.datum}** (${dygn} dygn)`);
      if (dygn <= NYCKEL_VARSEL_DYGN) sena.push(`- ❌ **${n.namn} går ut ${n.datum} — om ${dygn} dygn.** Rotera nu; bytt är den först när en publicering gått igenom med den.`);
    }
    if (nyckelprov) sena.push("- ❌ **PROV** — påhittad rad för att bevisa nyckelkalenderns larmväg. Försvinner vid nästa 06 UTC-körning utan prov.");
    const nuN = new Date();
    if (nyckelprov || nuN.getUTCHours() === 6) {
      const nKropp = `<!-- nyckelkalender -->\n**Nyckelkalendern ${nuN.toISOString()}**\n\n` +
        (sena.length ? sena.join("\n") : "- ✅ ingen nyckel inom varsel") + `\n\n${rader.join("\n")}\n\n` +
        `Varsel ${NYCKEL_VARSEL_DYGN} dygn. PAT:ens och pulsnyckelns datum läses ur GitHubs svarshuvud vid varje körning; Supabase-tokenens står i vakthundens kod (kort #86). ` +
        `Pulsjobben får en ny nyckel med pulsklocka.yml i läget nyckel, efter att PUBLISH_TOKEN bytts i GitHub Secrets.`;
      const minN = await enOppen("nyckelkalender", "<!-- nyckelkalender -->", rad);
      if (sena.length) {
        if (minN) await gh(`/issues/${minN.number}/comments`, "POST", { body: nKropp });
        else await gh(`/issues`, "POST", { title: `🔑 Nyckelkalendern: en nyckel går ut inom ${NYCKEL_VARSEL_DYGN} dygn — rotera och bevisa (kort #86)`, body: nKropp, labels: ["nyckelkalender"], assignees: ["895845"] });
      } else if (minN) {
        await gh(`/issues/${minN.number}/comments`, "POST", { body: nKropp + "\n" + "\n" + "Stänger — ingen nyckel inom varsel." });
        await gh(`/issues/${minN.number}`, "PATCH", { state: "closed" });
      }
    }
  } catch (e) {
    problem.push(`**Nyckelkalendern (kort #86) kunde inte köras**: ${String(e)}`);
  }

  const kropp = `${MARK}\n**Kontroll ${new Date().toISOString()}**\n\n` +
    (problem.length ? problem.map((p) => `- ❌ ${p}`).join("\n") : "- ✅ allt grönt") +
    `\n\n<details><summary>mätvärden</summary>\n\n\`\`\`\n${rad.join("\n")}\n\`\`\`\n</details>`;

  // Larmvägen får ALDRIG fälla vakthunden. 8/9: PAT:en saknade Issues:Write, så första
  // larmprovet gav 500 i stället för ett larm — en vakthund som bara klarar av att säga
  // "allt bra" är värdelös. Nu fångas felet och rapporteras i svaret, så pulsen ser det.
  let larmvag = "ok";
  try {
    const min = await enOppen("vakthund", MARK, rad);
    if (problem.length) {
      if (min) await gh(`/issues/${min.number}/comments`, "POST", { body: kropp });
      else await gh(`/issues`, "POST", { title: "🔴 Vakthunden: kedjan är bruten", body: kropp, labels: ["vakthund"] });
    } else if (min) {
      await gh(`/issues/${min.number}/comments`, "POST", { body: `${kropp}\n\nStänger — allt grönt igen.` });
      await gh(`/issues/${min.number}`, "PATCH", { state: "closed" });
    }
  } catch (e) {
    larmvag = `TRASIG: ${String(e)}`;
  }
  return new Response(JSON.stringify({ ok: problem.length === 0 && larmvag === "ok", problem, larmvag, rad }),
    { headers: { "Content-Type": "application/json" } });
});
