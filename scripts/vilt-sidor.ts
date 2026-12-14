// The wildlife pages for the whole country (kort #687; DECISIONS #1093, #1094): reads the counts per municipality and the file
// of road links and hotspots, both from OUTSIDE this repository, and writes the country's page, the advice page and one page
// per municipality to a folder outside it too. The pages are publish/viltsidor.ts. Nothing is fetched and nothing is sent. The printout carries totals only, never a
// municipality's.
//
//   node --experimental-strip-types scripts/vilt-sidor.ts <aggregat.json> <strackfil.json> <kommuner.json> <ut-mapp>
//
// <aggregat.json> is written by scripts/vilt-kommunaggregat.ts and <strackfil.json> by scripts/vilt-strackfil.ts.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { byggViltsidor, FA, RUTNAT_MIN, TOPP } from "../publish/viltsidor.ts";
import type { Aggregat, Kommun } from "../publish/vilt-aggregat.ts";
import type { Strackfil } from "../publish/vilt-strackor.ts";

const [aggregatfil, strackfil, kommunfil, ut] = process.argv.slice(2);
if (!aggregatfil || !strackfil || !kommunfil || !ut) {
  console.error("Kör: vilt-sidor.ts <aggregat.json> <strackfil.json> <kommuner.json> <ut-mapp>");
  process.exit(2);
}
// The pages carry the counts per municipality, which are not published yet (DECISIONS #1028), and this repository is public.
const repo = resolve(import.meta.dirname, "..") + sep;
if ((resolve(ut) + sep).toLowerCase().startsWith(repo.toLowerCase())) {
  console.error("Utmappen ligger i repot. Sidorna skrivs utanför det tills publiceringen är beslutad.");
  process.exit(2);
}

const las = <T,>(fil: string) => JSON.parse(readFileSync(fil, "utf8")) as T;
const aggregat = las<Aggregat>(aggregatfil), strackor = las<Strackfil>(strackfil), kommuner = las<{ kommuner: Kommun[] }>(kommunfil).kommuner;
const { sidor, utan } = byggViltsidor({ aggregat, strackor, kommuner });

let tecken = 0, storst = 0;
for (const [vag, html] of Object.entries(sidor)) {
  const fil = join(ut, vag);
  mkdirSync(dirname(fil), { recursive: true });
  writeFileSync(fil, html, "utf8");
  tecken += html.length;
  storst = Math.max(storst, html.length);
}

const n = (x: number) => Math.round(x).toLocaleString("sv-SE");
const med = aggregat.kommuner.filter((k) => k.antal > 0);
const medLankar = new Set(strackor.lankar.map((l) => l.k)), perKommun = new Map<string, number>();
for (const h of strackor.hotspots) perKommun.set(h.k, (perKommun.get(h.k) ?? 0) + 1);
console.log(`olyckorna: fönstret ${aggregat.fonster[0]}–${aggregat.fonster[1]}, till och med ${aggregat.sista_datum}; sträckorna: ${strackor.period[0]}–${strackor.period[1]}`);
console.log(`sidor: ${n(Object.keys(sidor).length)}: hela landet, rådsidan och ${n(med.length)} av ${n(aggregat.kommuner.length)} kommuner; utan olyckor i fönstret och utan sida: ${n(utan.length)}`);
console.log(`  med rutnätet för månad och timme (minst ${n(RUTNAT_MIN)} olyckor): ${n(med.filter((k) => k.antal >= RUTNAT_MIN).length)}`);
console.log(`  med månader och timmar var för sig (${n(FA)}–${n(RUTNAT_MIN - 1)}): ${n(med.filter((k) => k.antal >= FA && k.antal < RUTNAT_MIN).length)}`);
console.log(`  utan månader och timmar (under ${n(FA)}): ${n(med.filter((k) => k.antal < FA).length)}`);
console.log(`  utan karta (ingen väglänk i kommunen): ${n(med.filter((k) => !medLankar.has(k.k)).length)}; med färre än ${TOPP} sträckor: ${n(med.filter((k) => (perKommun.get(k.k) ?? 0) < TOPP).length)}`);
console.log(`storlek: ${n(tecken / 1e6)} MB tillsammans, största sidan ${n(storst / 1000)} kB`);
console.log(`skrivet: ${resolve(ut)}`);
