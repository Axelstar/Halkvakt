// Villkor (c) i DECISIONS #1021: rop per 40 km (en halvtimme i 80 km/h) per skuggrutt, och medianen över rutterna.
// Läser ruttlinjerna ur skuggmotorn och ropen per rutt ur utskriften av `rakna`. Ingenting skrivs.
// Kör: node --experimental-strip-types scripts/matningar/vilt-takt-per-rutt-2026-12-02.ts supabase/functions/skuggmotor/main.ts <utskriften av rakna>
// Utskriften kommer ur scripts/matningar/vilt-steg0-2026-11-13.ts rakna, sparad i en fil.
import { readFileSync } from "node:fs";

const [motor, utskrift] = process.argv.slice(2);
const src = readFileSync(motor, "utf8");
const start = src.indexOf("const ROUTES: Record<string, [number, number][]> = {");
const slut = src.indexOf("\n};", start);
if (start < 0 || slut < 0) throw new Error("ROUTES hittades inte");
const R: Record<string, [number, number][]> = new Function(`return ${src.slice(src.indexOf("{", start), slut + 2)}`)();

const hav = ([lo1, la1]: [number, number], [lo2, la2]: [number, number]) => {
  const r = Math.PI / 180, a = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin((lo2 - lo1) * r / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(a));
};
const km = Object.fromEntries(Object.entries(R).map(([n, p]) => [n, p.slice(1).reduce((s, q, i) => s + hav(p[i], q), 0)]));
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

const rader = readFileSync(utskrift, "utf8").split("\n");
console.log(`${Object.keys(R).length} rutter, ${Math.round(Object.values(km).reduce((a, b) => a + b, 0))} km`);
for (let i = 0; i < rader.length; i++) {
  const m = /^mätt:\s+över ([\d.]+): \d+ sträckor/.exec(rader[i]);
  if (!m) continue;
  const per = rader[i + 1].replace(/^mätt:\s+sträckor\/rop per rutt: /, "").split(" · ").map((x) => {
    const t = /^(.*) (\d+)\/(\d+)$/.exec(x.trim());
    if (!t || !(t[1] in km)) throw new Error(`oläslig rutt: ${x}`);
    return { namn: t[1], strackor: +t[2], rop: +t[3], km: km[t[1]] };
  });
  const p40 = per.map((x) => x.rop / x.km * 40);
  console.log(`över ${m[1]}: ${per.length} rutter · rop per 40 km: median ${median(p40).toFixed(2)}, lägst ${Math.min(...p40).toFixed(2)}, högst ${Math.max(...p40).toFixed(2)} · rutter över 1 rop per 40 km: ${p40.filter((x) => x > 1).length}`);
  if (m[1] === "1") for (const x of [...per].sort((a, b) => b.rop / b.km - a.rop / a.km)) console.log(`    ${x.namn}: ${Math.round(x.km)} km, ${x.strackor} sträckor, ${x.rop} rop, ${(x.rop / x.km * 40).toFixed(2)} per 40 km`);
}
