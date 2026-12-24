// Veckokopians delar i Supabase-hinken `arkiv` (kort #312, DECISIONS #495). Ren logik, utan Deno eller nätverk, så att den
// prövas i test/arkivdump.test.ts.
//
// Kopian lämnar GitHub-releaserna, som blir publika med ett publikt repo (kort #311): de bär hela public-schemat, också
// testarnas svar och missar. I hinken delas dumpen i delar under gratisnivåns 50 MB per fil, och de fyra senaste kopiorna
// behålls (hinken delas med kamerafacit och arkivexporten inom 1 GB).

/** Dumpens filnamn, som arkivbackup.yml skriver det. Allt annat avvisas, så att funktionen aldrig skriver eller raderar utanför. */
export const NAMN = /^halkvakt-arkiv-\d{4}-\d{2}-\d{2}T\d{4}Z\.dump$/;
export const MAPP = "dump";
export const MAX_DELAR = 20;
export const BEHALL = 4;

/** Sökvägen till del i (0, 1, …) av en dump: dump/<namn>.del00, .del01 — samma ordning som `split -d -a 2`. */
export function delnamn(namn: string, i: number): string {
  if (!NAMN.test(namn)) throw new Error(`ogiltigt dumpnamn: ${namn}`);
  if (!Number.isInteger(i) || i < 0 || i >= MAX_DELAR) throw new Error(`ogiltig del: ${i}`);
  return `${MAPP}/${namn}.del${String(i).padStart(2, "0")}`;
}

/** Dumpens namn ur en dels filnamn i mappen, eller null om filen inte är en del. */
export function dumpAv(fil: string): string | null {
  const m = /^(.+\.dump)\.del\d{2}$/.exec(fil);
  return m && NAMN.test(m[1]) ? m[1] : null;
}

/** Kuvösens filer som inte får ligga i en publik release (kort #311, DECISIONS #499): Trafikverkets leverans, som #438 lade i en
 *  privat release. Namnet är `<release>/<fil>`, och filen hamnar i `kuvos/<release>/<fil>`; gallringen rör aldrig mappen. Sedan 16/10
 *  också `trv-<ärende>/<fil>`: Trafikverkets utlämnanden, som Axel lägger i hinken via panelen (TRV 2026/111808, kuvos/trv-111808-leverans.json). */
export const KUVOSFIL = /^(kuvos|trv)-[a-z0-9-]+\/[A-Za-z0-9][A-Za-z0-9_.-]*$/;
export const KUVOSMAPP = "kuvos";

export function kuvosnamn(fil: string): string {
  if (!KUVOSFIL.test(fil) || fil.includes("..")) throw new Error(`ogiltigt kuvösnamn: ${fil}`);
  return `${KUVOSMAPP}/${fil}`;
}

/** Arkivexportens dygnsfiler (sql/034), som grindarnas tillfälliga databas läser tillbaka (kort #323): bara hämtning, aldrig
 *  uppladdning eller radering. Ett riktigt kalenderdatum blir `weather_observations/ÅÅÅÅ-MM-DD.ndjson.gz`; allt annat avvisas.
 *  Sedan 5/11 också radarn (sql/063) och den nya kandidatens stationslogg (sql/083), som kuvösens daggpunktsprov läser när raderna
 *  är borta ur databasen (`tabell`); sedan 2/12 också den frysta kandidatens stationslogg (sql/057), som säkerhetsläsningen läser
 *  (DECISIONS #1017); sedan 5/12 också kandidatens domlogg (sql/083), som raderas ur databasen efter 15 dygn och som läsningarna
 *  av regeln behöver för hela sin period (DECISIONS #1061); sedan 14/12 också trendens kandidater (sql/017, sql/053), som efterhalkans
 *  dom i januari läser för hela vintern (DECISIONS #1124); sedan 24/12 också storstädernas fuktskugga och stadslogg med deras
 *  körningsloggar (sql/125, sql/127), som mellanläsningen av svartis och rimfrost 15/1 läser för hela sitt fönster (halkvakt-kuvos
 *  BESLUT F119; Bengt 24/12); ingen annan tabell. */
export const DYGNMAPP = "weather_observations";
export const DYGNTABELLER = new Set([DYGNMAPP, "radar_precip", "ny_kandidat_station", "kandidat_station", "ny_kandidat_skugga", "trend_kandidater",
  "ny_kandidat_fuktskugga_stad", "ny_kandidat_fuktskugga_stad_korning", "ny_kandidat_skugga_stad", "ny_kandidat_skugga_stad_korning"]);
export const MAX_DYGN = 70;

export function dygnnamn(dag: string, tabell: string = DYGNMAPP): string {
  if (!DYGNTABELLER.has(tabell)) throw new Error(`ogiltig tabell: ${tabell}`);
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dag);
  if (!d || new Date(`${dag}T00:00:00Z`).toISOString().slice(0, 10) !== dag) throw new Error(`ogiltigt dygn: ${dag}`);
  return `${tabell}/${dag}.ndjson.gz`;
}

/** Vilka filer i mappen som ska bort: delarna av alla kopior utom de `behall` senaste. Namnen bär UTC-tiden och sorteras
 *  därför i tidsordning. Filer som inte är delar rörs aldrig. */
export function attGallra(filer: string[], behall = BEHALL): string[] {
  if (!Number.isInteger(behall) || behall < 1) throw new Error(`behall måste vara minst 1: ${behall}`);
  const dumpar = [...new Set(filer.map(dumpAv).filter((d): d is string => d !== null))].sort();
  const kvar = new Set(dumpar.slice(-behall));
  return filer.filter((f) => { const d = dumpAv(f); return d !== null && !kvar.has(d); }).map((f) => `${MAPP}/${f}`);
}
