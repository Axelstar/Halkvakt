// The links and hotspots of Trafikverket's wildlife accident maps, placed per municipality (kort #687; DECISIONS #1093, #1094).
// Reads the GeoPackage for klövvilt from Lastkajen and writes one JSON file. The placing is publish/vilt-strackor.ts.
// Nothing is fetched and nothing is sent.
//
//   node --experimental-strip-types scripts/vilt-strackfil.ts <Viltolyckskartor_klövvilt_<period>.gpkg> <kommuner.json> <ut.json>
//
// The period is read from the file's name: 202024 is 2020–2024.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, writeFileSync, renameSync, statSync } from "node:fs";
import { basename } from "node:path";
import { bygg, TRAPPA, type Hotrad, type Lankrad, type Utfall } from "../publish/vilt-strackor.ts";
import type { Kommun } from "../publish/vilt-aggregat.ts";

const [gpkg, kommunfil, ut] = process.argv.slice(2);
if (!gpkg || !kommunfil || !ut) {
  console.error("Kör: vilt-strackfil.ts <Viltolyckskartor_klövvilt_<period>.gpkg> <kommuner.json> <ut.json>");
  process.exit(2);
}
const per = /_(20\d\d)(\d\d)\.gpkg$/.exec(basename(gpkg));
if (!per) { console.error("Filens namn slutar inte på en period, som _202024.gpkg"); process.exit(2); }
const period: [number, number] = [Number(per[1]), 2000 + Number(per[2])];

const LANKAR = "Olycksfrekvens_per_väglänk_klövvilt", HOT = "Hotspots_för_olyckor_med_klövvilt";
const ARTER: Record<string, string> = {
  "älg": "Algolyckor_i_vaglank", "rådjur": "Radjur_i_vaglank", "vildsvin": "Vildsvin_i_vaglank",
  "dovhjort": "Dovhjort_i_vaglank", "kronhjort": "Kronhjort_i_vaglank", "ren": "Ren_i_vaglank",
};

const db = new DatabaseSync(gpkg, { readOnly: true });
/** A layer without one of the columns is not this file: say which, and what the layer has. */
function rader(lager: string, kolumner: string[]): Record<string, unknown>[] {
  const finns = (db.prepare(`pragma table_info("${lager}")`).all() as { name: string }[]).map((k) => k.name);
  if (!finns.length) throw new Error(`lagret ${lager} finns inte i filen`);
  const saknas = kolumner.filter((k) => !finns.includes(k));
  if (saknas.length) throw new Error(`lagret ${lager} saknar ${saknas.join(", ")}; det har ${finns.join(", ")}`);
  return db.prepare(`select ${kolumner.map((k) => `"${k}"`).join(", ")} from "${lager}" order by fid`).all() as Record<string, unknown>[];
}
const blob = (v: unknown) => (v instanceof Uint8Array ? v : null);

const lankrader: Lankrad[] = rader(LANKAR, ["Vaglank_ID", "Olyckor_inom_vaglank", "Olyckor_km_ar", "Langd", "Vagnummer", "Vagtyp", "Lansnamn", "geom"])
  .map((r) => ({
    id: Number(r.Vaglank_ID), n: Number(r.Olyckor_inom_vaglank), frek: Number(r.Olyckor_km_ar), langd: Number(r.Langd),
    vag: String(r.Vagnummer ?? ""), typ: String(r.Vagtyp ?? ""), lan: String(r.Lansnamn ?? ""), geom: blob(r.geom),
  }));
const hotrader: Hotrad[] = rader(HOT, ["Hotspot_ID", "Antal_olyckor_per_vag_i_hotspot", "Antal_olyckor_i_hotspot", "Olyckor_km_ar_per_vag_i_hotspot",
  "Langd", "Nationell_ranking", "Lansvis_ranking", "Lansnamn", "geom", ...Object.values(ARTER)])
  .map((r) => ({
    id: Number(r.Hotspot_ID), n: Number(r.Antal_olyckor_per_vag_i_hotspot), nHot: Number(r.Antal_olyckor_i_hotspot),
    frek: Number(r.Olyckor_km_ar_per_vag_i_hotspot), langd: Number(r.Langd), rangRiket: Number(r.Nationell_ranking), rangLan: Number(r.Lansvis_ranking),
    lan: String(r.Lansnamn ?? ""), geom: blob(r.geom),
    arter: Object.fromEntries(Object.entries(ARTER).map(([art, kol]) => [art, Number(r[kol] ?? 0)]).filter(([, v]) => v !== 0)),
  }));
db.close();

const kommuner = (JSON.parse(readFileSync(kommunfil, "utf8")) as { kommuner: Kommun[] }).kommuner;
const fil = bygg(lankrader, hotrader, kommuner, period);
writeFileSync(ut + ".tmp", JSON.stringify(fil), "utf8");
renameSync(ut + ".tmp", ut);

const n = (x: number) => Math.round(x).toLocaleString("sv-SE");
const rad = (namn: string, u: Utfall, anvanda: number) => {
  console.log(`${namn}: ${n(u.rader)} rader, ${n(anvanda)} använda`);
  console.log(`  inte använda: dubbla ${n(u.dubbla)}, utanför spannen ${n(u.utanfor_spann)}, utan geometri ${n(u.utan_geometri)}, okänt län ${n(u.okant_lan)}`);
  console.log(`  placering: i en kommuns yta ${n(u.yta)}, reserven ${n(u.reserv)}, utan kommun i sitt län ${n(u.utan_kommun)}`);
  console.log(`  mitten i en yta i ett annat län än Trafikverkets: ${n(u.over_lansgrans)}; längden skiljer sig från geometrin: ${n(u.langd_avviker)}`);
};
const sum = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);
console.log(`period: ${period[0]}–${period[1]}`);
rad("länkar", fil.utfall.lankar, fil.lankar.length);
console.log(`  ${n(sum(fil.lankar, (l) => l.langd) / 1000)} km, ${n(sum(fil.lankar, (l) => l.n))} olyckor; punkter i geometrin: ${n(sum(fil.lankar, (l) => sum(l.g, (d) => d.length)))}`);
for (const steg of TRAPPA) {
  const h = fil.lankar.filter((l) => l.frek > steg);
  console.log(`  över ${String(steg).replace(".", ",")} olyckor per km och år: ${n(h.length)} länkar, ${n(sum(h, (l) => l.langd) / 1000)} km, ${n(sum(h, (l) => l.n))} olyckor`);
}
rad("hotspots", fil.utfall.hotspots, fil.hotspots.length);
console.log(`  ${n(new Set(fil.hotspots.map((h) => h.id)).size)} hotspots, ${n(sum(fil.hotspots, (h) => h.langd) / 1000)} km, ${n(sum(fil.hotspots, (h) => h.n))} olyckor; utan länk inom 1 km: ${n(fil.utfall.hotspots.utan_vag)}`);
const kommunerMed = new Set(fil.lankar.map((l) => l.k).filter(Boolean));
console.log(`kommuner med minst en länk: ${kommunerMed.size} av ${kommuner.length}`);
console.log(`skrivet: ${ut} (${n(statSync(ut).size / 1e6)} MB)`);
