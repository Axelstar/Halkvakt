// Wildlife accidents per municipality for the whole country (kort #687; DECISIONS #1093): reads the council's year files from a
// folder OUTSIDE this repository and writes the counts to a file outside it too. The counting is publish/vilt-aggregat.ts.
// Nothing is fetched and nothing is sent. The printout carries the country's totals only, never a municipality's.
//
//   node --experimental-strip-types scripts/vilt-kommunaggregat.ts <mapp med nvr_radata_<år>.csv> <kommuner.json> <ut.json> [från till]
//
// <från till> is the five-year window of the detailed counts; without it, the five last full years in the data.
import { readFileSync, readdirSync, writeFileSync, renameSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { aggregera, lasFil, nyttUrval, type Kommun } from "../publish/vilt-aggregat.ts";

const [mapp, kommunfil, ut, fran, till] = process.argv.slice(2);
if (!mapp || !kommunfil || !ut) {
  console.error("Kör: vilt-kommunaggregat.ts <mapp med nvr_radata_<år>.csv> <kommuner.json> <ut.json> [från till]");
  process.exit(2);
}
// The counts per municipality are not published yet (DECISIONS #1028), and this repository is public.
const repo = resolve(import.meta.dirname, "..") + sep;
if ((resolve(ut) + sep).toLowerCase().startsWith(repo.toLowerCase())) {
  console.error("Utfilen ligger i repot. Aggregatet skrivs utanför det tills publiceringen är beslutad.");
  process.exit(2);
}

const filer = readdirSync(mapp).filter((f) => /^nvr_radata_\d{4}\.csv$/.test(f)).sort();
if (!filer.length) { console.error(`Inga filer nvr_radata_<år>.csv i ${mapp}`); process.exit(1); }
const kodning = new TextDecoder("windows-1252");
const u = nyttUrval();
for (const f of filer) lasFil(u, kodning.decode(readFileSync(join(mapp, f))));

const kommuner = (JSON.parse(readFileSync(kommunfil, "utf8")) as { kommuner: Kommun[] }).kommuner;
// A loop, not Math.max(...): the selection is several hundred thousand rows, more than a call takes as arguments.
let sistaAr = 0;
for (const o of u.olyckor) if (o.ar > sistaAr) sistaAr = o.ar;
// The last full year: the newest year counts only when its data reach 31 December.
const hela = u.olyckor.some((o) => o.ar === sistaAr && o.datum === `${sistaAr}-12-31`) ? sistaAr : sistaAr - 1;
const fonster: [number, number] = fran && till ? [Number(fran), Number(till)] : [hela - 4, hela];
const a = aggregera(u.olyckor, kommuner, fonster);

writeFileSync(ut + ".tmp", JSON.stringify(a), "utf8");
renameSync(ut + ".tmp", ut);

const n = (x: number) => x.toLocaleString("sv-SE");
const pct = (x: number, av: number) => (av ? ((100 * x) / av).toFixed(1).replace(".", ",") : "–") + " %";
const b = u.bortfall, p = a.placering;
const placerade = p.yta + p.reserv;
const med = a.kommuner.map((k) => k.antal).sort((x, y) => x - y);
console.log(`filer: ${filer.length} (${filer[0]} … ${filer[filer.length - 1]}), rader: ${n(u.rader)}`);
console.log(`bortfall: järnväg ${n(b.jarnvag)}, annan art ${n(b.annan_art)}, dubblett ${n(b.dubblett)}, datum ${n(b.datum)}, för få fält ${n(b.falt)}`);
console.log(`olyckor i urvalet: ${n(u.olyckor.length)}, till och med ${a.sista_datum}`);
console.log(`fönstret ${fonster[0]}–${fonster[1]}: ${n(a.riket.antal)} i riket`);
console.log(`placering: i en yta ${n(p.yta)} (${pct(p.yta, u.olyckor.length)}), reserven ${n(p.reserv)} (${pct(p.reserv, u.olyckor.length)}), ` +
  `utan kommun ${n(p.utan_kommun)}, utan koordinat ${n(p.utan_koordinat)}`);
console.log(`mot rådatas kolumn Kommun: samma namn ${n(a.kolumnen.lika)} (${pct(a.kolumnen.lika, placerade)}), annat namn ${n(a.kolumnen.olika)}`);
console.log(`kommuner: ${a.kommuner.length}, utan olyckor i fönstret: ${med.filter((x) => x === 0).length}, median ${n(med[med.length >> 1])}`);
console.log(`skrivet: ${ut}`);
