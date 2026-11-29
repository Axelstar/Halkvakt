// admin, månadsuppföljningen (kort #682, DECISIONS #973 och #990): räknar sidan Uppföljning på admin.halkvakt.se ur tabellen
// kvalitet_dag (sql/147). Sedan #990 visar sidan bara den relativa risken (docs/TROSKLAR-KVALITETSTAVLAN.md §6 och §13), för säsongen
// och per månad, utan gränser och färger. De andra måtten räknas fortfarande varje dygn av scripts/kvalitetstavlan.ts och står kvar i
// tabellen. Ren kod utan databas, så att testet (test/kvalitetstavlan-vy.test.ts) kan köra den; kvalitet.ts läser raderna och anropar
// kvalitetVy.

export interface KvRad { dag: string; lager: string; kalla: string; matt: string; n: number; k: number }
// nV och nU är fordonskilometer med och utan varning (för R punkttimmar), kV och kU singelolyckorna.
export interface Risk { nV: number; kV: number; nU: number; kU: number; varde: number | null; lo: number | null; hi: number | null }
export interface Period {
  id: string; namn: string; fran: string; till: string; dygn: number;
  risk: Record<string, Risk>;                       // lager
  underlag: { versioner: number; dygnUtanFil: number };
}
export interface KvVy { fran: string | null; till: string | null; perioder: Period[] }

// Halkvakt först, sedan de två jämförelserna (Trafikverkets väglag ensamt och snöflingan), sedan de egna lagren.
export const LAGER = ["HV", "A1", "J1", "A2", "K", "R"];
// §7: den relativa risken visas bara med minst 20 singelolyckor under varning.
export const MINST = 20;
export const DRAGNINGAR = 1000;
const MANADER = ["Januari", "Februari", "Mars", "April", "Maj", "Juni", "Juli", "Augusti", "September", "Oktober", "November", "December"];

// Ett frö per period, så att samma rader ger samma intervall varje gång sidan öppnas.
function slump(fro: string) {
  let a = 2166136261;
  for (const c of fro) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const kvantil = (v: number[], q: number) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b), i = (s.length - 1) * q, l = Math.floor(i), h = Math.ceil(i);
  return s[l] + (s[h] - s[l]) * (i - l);
};

/** En period: olyckorna och trafiken per lager, och intervallen bootstrappade per dygn (§7). */
export function period(id: string, namn: string, rader: KvRad[]): Period {
  const dagar = [...new Set(rader.map((r) => r.dag))].sort();
  const di = new Map(dagar.map((d, i) => [d, i]));
  const D = dagar.length;
  // Bara det sidan visar: risken per lager och lägesfilens versioner. En kolumn per nyckel, en rad per dygn.
  const anvands = rader.filter((r) => (r.kalla === "OL" && (r.matt === "risk_varn" || r.matt === "risk_utan")) || (r.kalla === "LF" && r.matt === "underlag"));
  const nycklar = [...new Set(anvands.map((r) => `${r.lager}|${r.kalla}|${r.matt}`))];
  const ki = new Map(nycklar.map((x, i) => [x, i]));
  const K = nycklar.length;
  const N = new Float64Array(D * K), Kk = new Float64Array(D * K);
  for (const r of anvands) { const j = di.get(r.dag)! * K + ki.get(`${r.lager}|${r.kalla}|${r.matt}`)!; N[j] += r.n; Kk[j] += r.k; }

  // Summorna för hela perioden, och för varje dragning av dygnen.
  type Summa = { n: Float64Array; k: Float64Array };
  const summa = (vikt: Float64Array): Summa => {
    const n = new Float64Array(K), k = new Float64Array(K);
    for (let d = 0; d < D; d++) if (vikt[d]) for (let j = 0; j < K; j++) { n[j] += vikt[d] * N[d * K + j]; k[j] += vikt[d] * Kk[d * K + j]; }
    return { n, k };
  };
  const hel = summa(new Float64Array(D).fill(1));
  const r = slump(id), drag: Summa[] = [];
  if (D > 1) for (let b = 0; b < DRAGNINGAR; b++) {
    const vikt = new Float64Array(D);
    for (let d = 0; d < D; d++) vikt[Math.floor(r() * D)]++;
    drag.push(summa(vikt));
  }
  const nk = (s: Summa, x: string) => { const j = ki.get(x); return j == null ? { n: 0, k: 0 } : { n: s.n[j], k: s.k[j] }; };

  const risk: Period["risk"] = {};
  for (const L of LAGER) {
    const v = nk(hel, `${L}|OL|risk_varn`), u = nk(hel, `${L}|OL|risk_utan`);
    const rr = (s: Summa) => {
      const a = nk(s, `${L}|OL|risk_varn`), b = nk(s, `${L}|OL|risk_utan`);
      return a.n > 0 && b.n > 0 && b.k > 0 ? (a.k / a.n) / (b.k / b.n) : null;
    };
    const varde = v.k >= MINST ? rr(hel) : null;
    const iv = drag.map(rr).filter((x): x is number => x != null && Number.isFinite(x));
    risk[L] = { nV: v.n, kV: v.k, nU: u.n, kU: u.k, varde, lo: varde == null ? null : kvantil(iv, 0.025), hi: varde == null ? null : kvantil(iv, 0.975) };
  }
  const jLF = ki.get("-|LF|underlag");
  const utanFil = jLF == null ? D : dagar.filter((_, d) => !N[d * K + jLF]).length;
  return { id, namn, fran: dagar[0] ?? "", till: dagar[D - 1] ?? "", dygn: D, risk, underlag: { versioner: nk(hel, "-|LF|underlag").n, dygnUtanFil: utanFil } };
}

/** Säsongen och varje kalendermånad, den senaste först. Veckor visas inte: de följer vädret mer än varningarna (DECISIONS #990). */
export function kvalitetVy(rader: KvRad[]): KvVy {
  const dagar = [...new Set(rader.map((r) => r.dag))].sort();
  if (!dagar.length) return { fran: null, till: null, perioder: [] };
  const perioder = [period("sasong", "Säsongen", rader)];
  const manader = [...new Set(dagar.map((d) => d.slice(0, 7)))].sort().reverse();
  for (const m of manader) perioder.push(period(m, `${MANADER[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`, rader.filter((r) => r.dag.startsWith(m))));
  return { fran: dagar[0], till: dagar[dagar.length - 1], perioder };
}
