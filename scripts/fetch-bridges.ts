// #38 Broarna — hämtar alla broar på motorväg/riksväg/primärväg i Sverige ur OpenStreetMap
// (Overpass) till data/bridges.geojson. Statisk fil i repot: broar flyttar inte. Körs bara
// på knapp (bridges.yml, alltid --force) sedan kort #82 — 30-dagarsspärren nedan gäller lokalt;
// i CI har filen alltid ålder noll. Provar tre speglar.
// Licens: ODbL — "© OpenStreetMap-bidragsgivare" måste anges där broarna syns.
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from "node:fs";

const OUT = new URL("../data/bridges.geojson", import.meta.url);
// data/ finns inte i ett färskt checkout (git spårar inte tomma kataloger) — utan denna
// rad kraschade skrivningen på ENOENT i varje körning så fort Overpass väl svarade (4/9).
mkdirSync(new URL("../data/", import.meta.url), { recursive: true });
const MAX_AGE_DAYS = 30;
if (existsSync(OUT) && (Date.now() - statSync(OUT).mtimeMs) / 86400e3 < MAX_AGE_DAYS && !process.argv.includes("--force")) {
  console.log("bridges.geojson är färsk — hoppar över"); process.exit(0);
}
const QL = `[out:json][timeout:240];
area["ISO3166-1"="SE"]->.se;
way(area.se)["bridge"="yes"]["highway"~"^(motorway|trunk|primary)$"];
out tags geom;`;
const MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
                 "https://overpass.private.coffee/api/interpreter"];

let data: any = null;
for (const url of MIRRORS) {
  try {
    const r = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(QL),
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Halkvakt/0.3 (axelstar.github.io/halkvakt-karta)" } });
    if (!r.ok) { console.log(`${url}: HTTP ${r.status}`); continue; }
    data = await r.json(); if (Array.isArray(data.elements)) break;
  } catch (e) { console.log(`${url}: ${e}`); }
}
if (!data) { console.log("Overpass svarade inte på någon spegel — försöker igen nästa körning"); process.exit(0); }

// En bro = ett OSM-way med centrum. Motorvägar har två separata banor ⇒ två ways nära varandra;
// slå ihop inom 60 m så rösten inte säger "bro" två gånger.
// Centrum är boxens mitt, som Overpass `out center` (DECISIONS #1107: `out geom` ger linjen och boxen men inget centrum), och varje
// way behåller sin linje i `linjer`, också den sammanslagnas: motorns vägtest prövar bilen mot brons linjer (villkor 4), och en bil på
// den andra banan ska klara det.
const mitt = (a: number, b: number) => +((a + b) / 2).toFixed(7);
const raw = data.elements.filter((e: any) => e.bounds && e.geometry?.length >= 2).map((e: any) => ({
  id: String(e.id), lon: mitt(e.bounds.minlon, e.bounds.maxlon), lat: mitt(e.bounds.minlat, e.bounds.maxlat),
  road: (e.tags?.ref ?? null)?.split(";")[0] ?? null, name: e.tags?.name ?? null, highway: e.tags?.highway,
  linjer: [e.geometry.map((p: any) => [p.lon, p.lat] as [number, number])],
}));
const nara = (a: { lon: number; lat: number }, b: { lon: number; lat: number }) =>
  Math.hypot((a.lon - b.lon) * 55_000, (a.lat - b.lat) * 111_000) < 60;
const kept: typeof raw = [];
// --linjer (DECISIONS #1107): behåll filens broar med samma id och plats, som mätningen (halkvakt-kuvos F107) och listan över broar
// med egen station läste, och ge varje bro linjerna från dagens ways inom 60 m från dess centrum, sammanslagningens avstånd.
// En bro vars way inte längre finns får inga linjer och tiger i motorns vägtest. Utan flaggan hämtas mängden på nytt.
if (process.argv.includes("--linjer")) {
  const gammal = JSON.parse(readFileSync(OUT, "utf8")) as { features: any[] };
  for (const f of gammal.features) {
    const [lon, lat] = f.geometry.coordinates;
    kept.push({ id: f.properties.id, lon, lat, road: f.properties.road, name: f.properties.name, highway: f.properties.highway,
      linjer: raw.filter((b) => nara(b, { lon, lat })).flatMap((b) => b.linjer) });
  }
} else {
  for (const b of raw) {
    const dup = kept.find((k) => nara(k, b));
    if (dup) dup.linjer.push(...b.linjer);
    else kept.push(b);
  }
}
const fc = { type: "FeatureCollection", generated_at: new Date().toISOString(), source: "OpenStreetMap (ODbL)",
  features: kept.map((b) => ({ type: "Feature", geometry: { type: "Point", coordinates: [b.lon, b.lat] },
    properties: { id: b.id, road: b.road, name: b.name, highway: b.highway, linjer: b.linjer } })) };
writeFileSync(OUT, JSON.stringify(fc));
console.log(`broar: ${raw.length} OSM-ways → ${kept.length} broar efter sammanslagning`);
