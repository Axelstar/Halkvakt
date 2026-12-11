// Buntar supabase/functions/_shared/vagnamn.ts + publish/snapshot-core.ts + publish/lanssidor.ts + publish/map-core.ts + data/bridges.geojson + publicera/main.ts
// → supabase/functions/publicera/index.ts. Samma mönster som bundle-skuggmotor (#34-läxan):
// index.ts är en GENERERAD fil — ändra i källorna och kör:
//   node --experimental-strip-types scripts/bundle-publicera.ts
// CI (ci.yml) kör --check och fallerar om index.ts inte matchar källorna.
//
// Broarna (#38) bäddas in som en kompakt lista (id, lon, lat, väg) så att Supabase-
// funktionen inte behöver nå repot: ~2 500 broar med linjer ≈ 400 kB (#1107). Ändras data/bridges.geojson
// (bridges.yml, en gång i månaden) ändras index.ts, och CI säger till.
import { readFileSync, writeFileSync } from "node:fs";
import { bridgesFromGeoJSON } from "../publish/snapshot-core.ts";

const strip = (src: string) => src.replace(/^import\b[\s\S]*?from\s+"[^"]+";[ \t]*\n/gm, "");
const vagnamn = strip(readFileSync(new URL("../supabase/functions/_shared/vagnamn.ts", import.meta.url), "utf8"));   // vägbeteckningarna (#882) först
const tillstand = strip(readFileSync(new URL("../publish/tillstand.ts", import.meta.url), "utf8"));   // skattaren (#245) före kärnan som använder den
const core = strip(readFileSync(new URL("../publish/snapshot-core.ts", import.meta.url), "utf8"));
const lanssidor = strip(readFileSync(new URL("../publish/lanssidor.ts", import.meta.url), "utf8"));   // länssidorna (#458) före kartkärnan som använder dem
const mapCore = strip(readFileSync(new URL("../publish/map-core.ts", import.meta.url), "utf8"));
const bridges = bridgesFromGeoJSON(JSON.parse(readFileSync(new URL("../data/bridges.geojson", import.meta.url), "utf8")));
const main = readFileSync(new URL("../supabase/functions/publicera/main.ts", import.meta.url), "utf8");

const out = `// ═══ GENERERAD av scripts/bundle-publicera.ts — ÄNDRA INTE HÄR ═══\n` +
  `// Källor: supabase/functions/_shared/vagnamn.ts + publish/tillstand.ts + publish/snapshot-core.ts + publish/lanssidor.ts + publish/map-core.ts + data/bridges.geojson + supabase/functions/publicera/main.ts\n\n` +
  `// ═══ supabase/functions/_shared/vagnamn.ts ═══\n${vagnamn}\n\n` +
  `// ═══ publish/tillstand.ts ═══\n${tillstand}\n\n` +
  `// ═══ publish/snapshot-core.ts ═══\n${core}\n\n` +
  `// ═══ publish/lanssidor.ts ═══\n${lanssidor}\n\n` +
  `// ═══ publish/map-core.ts ═══\n${mapCore}\n\n` +
  `// ═══ data/bridges.geojson (${bridges.length} broar, #38) ═══\n` +
  `const BRIDGES: Bridge[] = ${JSON.stringify(bridges)};\n\n` +
  `// ═══ supabase/functions/publicera/main.ts ═══\n${main}`;

const target = new URL("../supabase/functions/publicera/index.ts", import.meta.url);
if (process.argv.includes("--check")) {
  const cur = readFileSync(target, "utf8");
  if (cur !== out) { console.error("publicera/index.ts matchar inte källorna — kör bundle-publicera"); process.exit(1); }
  console.log("publicera/index.ts i synk");
} else {
  writeFileSync(target, out);
  console.log(`skrev ${out.length} tecken till publicera/index.ts (${bridges.length} broar inbäddade)`);
}
