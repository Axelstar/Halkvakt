// Buntar engine/src (det kommunfara.ts behöver), kommungränserna och supabase/functions/kommunvarning/{regler,main}.ts → index.ts
// (DECISIONS #1066). Samma mönster som bundle-favoritprov.ts: index.ts är genererad — ändra aldrig i den, ändra i källorna och kör:
//   node --experimental-strip-types scripts/bundle-kommunvarning.ts
// CI (ci.yml) och deploy-supabase.yml kör --check och fallerar om index.ts inte matchar källorna.
import { readFileSync, writeFileSync } from "node:fs";

const ORDER = ["types", "geo", "segment", "texts", "engine", "rutfilter", "snapshot", "kommunfara"];
const strip = (s: string) => s.replace(/^import\b[\s\S]*?from\s+"[^"]+";[ \t]*\n/gm, "");
const las = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
let out = `// ═══ GENERERAD av scripts/bundle-kommunvarning.ts — ÄNDRA INTE HÄR ═══\n` +
          `// Källor: engine/src/{${ORDER.join(",")}}.ts + data/kommuner/kommuner.json + supabase/functions/kommunvarning/{regler,main}.ts\n\n`;
for (const f of ORDER) out += `// ═══ engine/src/${f}.ts ═══\n${strip(las(`../engine/src/${f}.ts`))}\n\n`;
const kommuner = JSON.parse(las("../data/kommuner/kommuner.json")).kommuner;
out += `// ═══ data/kommuner/kommuner.json (${kommuner.length}) ═══\nconst KOMMUNER: KommunYta[] = ${JSON.stringify(kommuner)};\n\n`;
out += `// ═══ supabase/functions/kommunvarning/regler.ts ═══\n${strip(las("../supabase/functions/kommunvarning/regler.ts"))}\n\n`;
out += `// ═══ supabase/functions/kommunvarning/main.ts ═══\n` + las("../supabase/functions/kommunvarning/main.ts");
const target = new URL("../supabase/functions/kommunvarning/index.ts", import.meta.url);
if (process.argv.includes("--check")) {
  let cur = ""; try { cur = readFileSync(target, "utf8"); } catch { /* saknas */ }
  if (cur !== out) { console.error("kommunvarning/index.ts matchar inte källorna — kör bundle-kommunvarning"); process.exit(1); }
  console.log("kommunvarning/index.ts i synk");
} else {
  writeFileSync(target, out);
  console.log(`skrev ${out.length} tecken till kommunvarning/index.ts (${kommuner.length} kommuner)`);
}
