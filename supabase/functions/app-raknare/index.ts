// APP-RÄKNAREN — appens anonyma dagsräknare (DECISIONS #772; Axel och Bengt 1/11; sex områden DECISIONS #787, 3/11).
//
// Tar emot ETT ord per anrop: {h, v, app, ver, k}. h är händelsen, v värdet, app vilken app, ver appens version och k kohorten
// (ny | befintlig: installerad före eller efter räknaren). Inget annat — ingen position, inget enhets-id, ingen tid: raden räknas
// upp på dygnet den kommer in (svensk tid, sql/077, sql/082). Ett vaktpass syns bara som start, längd i fyra hinkar och hur det
// slutade; aldrig sträcka eller plats. Det som sparas är "i dag valde 14 iPhone-ägare Alltid", aldrig vem. 0.3.15 skickar inte
// ver och k; de raderna får '' i båda. Räknaren är alltid på och står i integritet.html (variant A).
//
// ÖPPEN ENDPOINT MED FLIT, som facit-svar: appen kan inte bära en hemlighet (CLAUDE.md). Skyddet är formen — fyra kända
// händelser med kända värden, storleksgräns, tak per dygn — och tabellen är dubbellåst (sql/077) så inget läses tillbaka
// annat än sammanställningen bakom statistik.html:s nyckel. Ingen IP sparas och ingen loggas; taket räknas globalt per dygn.
import postgres from "https://deno.land/x/postgresjs@v3.4.4/mod.js";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
// Taket är mot flod, inte mot förare. 20 000 nåddes av vanlig trafik 19/11 (18:51) och 20/11 (16:01) och räknaren stod
// still resten av dygnet; höjt till 100 000 den 20/11.
const TAK_PER_DYGN = 100000;
const MAX_BYTES = 192;   // ver och k gör anropet längre (#787); gränsen gäller fortfarande ett enda ord
const kors = (...delar: string[][]): string[] =>
  delar.reduce<string[]>((acc, d) => acc.flatMap((a) => d.map((b) => (a ? `${a}:${b}` : b))), [""]);
// smavag: småvägsrösten (DECISIONS #828, tillägg 15/11), sist så att installning:s fem egna reglage inte ändras
const FAROR = ["accident", "slippery_segment", "icing_point", "wildlife", "camera", "kandidat", "smavag"];
// Viltrösten (DECISIONS #1190): bilen är redan på sträckan, så den har ett eget ord i stället för ett avstånd. Reglaget är det egna.
const VILTSTRACKA = "viltstracka";
const INTROVERSIONER = Array.from({ length: 20 }, (_, i) => String(i + 1));
// Kommunnotisens slag (DECISIONS #1141), samma lista som NOTISORD i app-push/regler.ts.
const NOTISORD = ["halka", "frysrisk", "period_start", "paminnelse", "period_slut", "smhi", "ny_kommun"];
const HANDELSER: Record<string, Set<string>> = {
  // 1 · vägen in (en gång per enhet och värde)
  onboarding_klar: new Set([""]),
  behorighet: new Set(["alltid", "nar", "nekad"]),
  notiser: new Set(["pa", "nekad"]),
  forsta_starten: new Set([""]),
  forsta_varningen: new Set([""]),
  // självstarten på och allt den behöver givet, en gång per telefon, som Alltid (Android, DECISIONS #1162)
  sjalvstart_pa: new Set([""]),
  // introduktionen i steg (DECISIONS #1081): introversion:steg när steget visas, och introversion:val när den gås igenom första
  // gången — platsen, notiserna och svaret om kommundata just då. Introversionen är ett tal i appen som höjs när introduktionen
  // byggs om, så att två versioner kan jämföras.
  // Sedan DECISIONS #1162 (Android): hoppad (överhoppad för att platsen redan fanns), tillbaka (från telefonens inställningar)
  // och svaren i Androids rutor om fysisk aktivitet och enheter i närheten.
  intro_steg: new Set(kors(INTROVERSIONER, ["valkommen", "platsen", "fragan", "notiser", "klar", "hoppad", "tillbaka",
    "aktivitet_ja", "aktivitet_nej", "enheter_ja", "enheter_nej"])),
  intro_val: new Set(kors(INTROVERSIONER, ["plats_alltid", "plats_nar", "plats_ungefar", "plats_ingen", "notiser_pa", "notiser_av",
    "kommun_ja", "kommun_nej", "kommun_ingen"])),
  // 2 · aktiva förare: en gång per dygn som vakten gick, med dagar sedan telefonen började räkna
  aktiv_dag: new Set(["0", "1-7", "8-30", "over30"]),
  // och en gång per kalendervecka och -månad (svensk tid) som vakten gick, så att summan över veckan eller månaden är antalet olika
  // telefoner, utan id (DECISIONS #1138, Axel 15/12)
  aktiv_period: new Set(["vecka", "manad"]),
  // 3 · vaktpasset: varje start, och hur passet slutade (start:längd:slut)
  vakt_startad: new Set(["hand", "sjalv"]),
  // självstartens väg och nej (Android, DECISIONS #1165, Bengts utformning): vägen bakom en start som inte är en ren handstart,
  // ett nekat försök med väg och skäl, tiden från det första nejet till starten i fyra hinkar, och startringen
  start_vag: new Set(["overgang", "avlasning", "bluetooth", "ring", "omstart", "notis"]),
  start_nej: new Set(kors(["overgang", "avlasning", "bluetooth", "ring"], ["sparr", "plats", "annat"]).map((x) => x.replace(":", "_"))),
  efter_nej: new Set(["under1", "1-5", "5-30", "ingen"]),
  ring: new Set(["lagd", "kom", "fel"]),
  // vilan (Android, DECISIONS #1167): vid dygnets första självstart tillverkaren i två klasser och dygnen sedan appen syntes i fyra
  // hinkar, och om Androids vila är av, på eller inte går att läsa
  oppnad_sedan: new Set(kors(["samsung", "annan"], ["0-3", "4-16", "17-90", "over90"]).map((x) => x.replace(":", "_"))),
  vila: new Set(["av", "pa", "saknas"]),
  resa_slut: new Set(kors(["sjalv", "knapp", "intent"], ["under3", "3-15", "15-45", "over45", "okand"],
    ["parkerad", "sjalv", "hand", "avbruten"])),
  // varför ett pass blev avbrutet (Android, DECISIONS #1201): Androids eget skäl till att appen dog, ett ord per resa_slut ...:avbruten.
  // Efter skälet hur länge vakten var borta, i minuter (DECISIONS #1211). Orden och reglerna bor i Avbrottsskal.kt
  avbrott: new Set(kors(["minne", "minne_trolig", "signal", "krasch", "anr", "resurser", "tvangsstopp", "uppdaterad", "beroende",
    "behorighet", "frys", "system", "annat", "telefonen", "dubbelstart", "saknas", "okand"],
    ["under1", "1-5", "5-30", "over30", "okand"])),
  // hur många avbrutna pass en telefon hittade under ett dygn som är slut (Android, DECISIONS #1210): ett ord per telefon och dygn,
  // bokfört den dag det kommer in, inte den dag det gäller. Grupperna bor i Raknare.avbrottHink
  avbrott_dygn: new Set(["1", "2-4", "5-9", "over9"]),
  // 4 · varningarna: fara och avstånd när rösten talade, ett kort som ersattes, och om bannern kom fram
  varning: new Set([...kors(FAROR, ["under400", "400-800", "800-1200", "1200-3000", "over3000"]), `${VILTSTRACKA}:pa_strackan`]),
  varning_ersatt: new Set([...FAROR, VILTSTRACKA]),
  banner: new Set(["visad", "tyst"]),
  // 5 · inställningarna föraren ändrar
  installning: new Set([...kors([...FAROR.slice(0, 5), VILTSTRACKA], ["pa", "av"]), ...kors(["forvarning"], ["400", "800", "1200"]),
    ...kors(["autostart", "kommunvarning"], ["pa", "av"])]),
  // kommunnotisen (DECISIONS #1141): visad, öppnad (rutan visades), hållen medan vakten gick (Android), och vakten startad inom två
  // timmar efter att rutan öppnades. Bara slaget, aldrig kommunen.
  kommunnotis: new Set([...kors(["visad", "oppnad", "vakt_efter"], NOTISORD), "hallen"]),
  // notisen om självstarten efter en uppdatering (Android, DECISIONS #1185): visad, tryckt, och självstarten påslagen efter trycket
  sjalvstart_notis: new Set(["visad", "tryckt", "pa_efter"]),
  // självstartens första vecka (Android, DECISIONS #1193), en gång per telefon: slogs den på för första gången eller hade den varit på
  // tidigare, och startade vakten själv, märkte telefonen bara bilen eller hände ingetdera
  sjalvstart_vecka: new Set(kors(["ny", "tidigare"], ["startad", "signal", "ingen"]).map((x) => x.replace(":", "_"))),
  // 6 · det som går fel, en gång per vaktpass och sort; start_nekad (Android, DECISIONS #999) en gång per nekat startförsök
  fel: new Set(["plats_borta", "gammal_data", "hamtning_fel", "start_nekad"]),
};
const VERSION = /^\d{1,2}\.\d{1,2}\.\d{1,3}$/;
const KOHORTER = new Set(["ny", "befintlig"]);

const svar = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return svar(405, { fel: "bara POST" });
  const text = await req.text();
  if (text.length > MAX_BYTES) return svar(413, { fel: `mer än ${MAX_BYTES} byte` });
  let d: any;
  try { d = JSON.parse(text); } catch { return svar(400, { fel: "ogiltig JSON" }); }
  const h = typeof d?.h === "string" && Object.hasOwn(HANDELSER, d.h) ? d.h : null;   // hasOwn: "toString" är inte en händelse
  const v = typeof d?.v === "string" ? d.v : "";
  const app = d?.app === "android" || d?.app === "ios" ? d.app : null;
  const ver = typeof d?.ver === "string" && VERSION.test(d.ver) ? d.ver : "";
  const k = typeof d?.k === "string" && KOHORTER.has(d.k) ? d.k : "";
  if (!h || !app || !HANDELSER[h].has(v)) {
    return svar(400, { fel: "h (en känd händelse), v (värdet händelsen känner) och app (android|ios) krävs" });
  }
  try {
    const [n] = await sql`SELECT coalesce(sum(antal), 0)::int AS n FROM app_raknare WHERE dag = (now() at time zone 'Europe/Stockholm')::date`;
    if (n.n >= TAK_PER_DYGN) return svar(429, { fel: "dygnstaket nått" });
    await sql`SELECT app_raknare_okna(${app}, ${ver}, ${k}, ${h}, ${v})`;
    return new Response(null, { status: 204 });
  } catch (e) {
    return svar(500, { fel: String(e).slice(0, 120) });
  }
});
