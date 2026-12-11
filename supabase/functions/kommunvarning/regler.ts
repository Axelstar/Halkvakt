// KOMMUNVARNING, reglerna (Axel 6/12, DECISIONS #1067). Ren kod utan import, så att den prövas i test/kommunvarning.test.ts.
// Fönstren: 05.30–08.00 och 14.30–17.00 svensk tid, före morgonens och eftermiddagens pendling, och sedan 11/12 kvällen
// 17.00–21.00 (Malin och Axel, DECISIONS #1105). Aldrig på natten. Samma fönster som kommunvarning_rost_fonster i sql/180.
// Mellan fönstren, 05.30–21.00 (dagtid), räknar funktionen ändå kommunernas faror, så att en telefon som kommer till en ny
// kommun under dagen kan få dagens notis därifrån (sql/180).
export type Fonster = "morgon" | "eftermiddag" | "kvall";

const STHLM = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function fonster(nu: Date): Fonster | null {
  const p = Object.fromEntries(STHLM.formatToParts(nu).map((x) => [x.type, x.value]));
  const min = Number(p.hour) * 60 + Number(p.minute);
  if (min >= 5 * 60 + 30 && min < 8 * 60) return "morgon";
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
