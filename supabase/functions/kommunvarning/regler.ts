// KOMMUNVARNING, reglerna (Axel 6/12, DECISIONS #1067). Ren kod utan import, så att den prövas i test/kommunvarning.test.ts.
// Dagens delar: morgon 05.30–14.30, eftermiddag 14.30–17.00 och kväll 17.00–21.00 svensk tid. Aldrig på natten. Sedan notisflödet
// (sql/183, DECISIONS #1116) går notiserna hela dagtiden, och delarna märker bara historiken i kommun_halkdag, som skrivs i varje
// körning under dagtid (05.30–21.00).
export type Fonster = "morgon" | "eftermiddag" | "kvall";

const STHLM = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function fonster(nu: Date): Fonster | null {
  const p = Object.fromEntries(STHLM.formatToParts(nu).map((x) => [x.type, x.value]));
  const min = Number(p.hour) * 60 + Number(p.minute);
  if (min >= 5 * 60 + 30 && min < 14 * 60 + 30) return "morgon";
  if (min >= 14 * 60 + 30 && min < 17 * 60) return "eftermiddag";
  if (min >= 17 * 60 && min < 21 * 60) return "kvall";
  return null;
}

export const FONSTER_NR: Record<Fonster, number> = { morgon: 1, eftermiddag: 2, kvall: 3 };

export function dagtid(nu: Date): boolean {
  const p = Object.fromEntries(STHLM.formatToParts(nu).map((x) => [x.type, x.value]));
  const min = Number(p.hour) * 60 + Number(p.minute);
  return min >= 5 * 60 + 30 && min < 21 * 60;
}

// Lägesfilen får vara högst 90 minuter gammal. Äldre än så kan notisen säga något som inte längre gäller: då tiger den.
export const MAX_ALDER_MIN = 90;
export function farsk(generatedAt: string | undefined, nu: Date): boolean {
  const t = generatedAt ? Date.parse(generatedAt) : NaN;
  return Number.isFinite(t) && nu.getTime() - t <= MAX_ALDER_MIN * 60_000 && t <= nu.getTime() + 60_000;
}
