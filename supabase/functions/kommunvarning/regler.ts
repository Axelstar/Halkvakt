// KOMMUNVARNING, reglerna (Axel 6/12, DECISIONS #1067). Ren kod utan import, så att den prövas i test/kommunvarning.test.ts.
// Fönstren: 05.30–08.00 och 14.30–17.00 svensk tid, före morgonens och eftermiddagens pendling, aldrig på natten. Samma fönster
// som kommunvarning_rost_fonster i sql/161.
export type Fonster = "morgon" | "eftermiddag";

const STHLM = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function fonster(nu: Date): Fonster | null {
  const p = Object.fromEntries(STHLM.formatToParts(nu).map((x) => [x.type, x.value]));
  const min = Number(p.hour) * 60 + Number(p.minute);
  if (min >= 5 * 60 + 30 && min < 8 * 60) return "morgon";
  if (min >= 14 * 60 + 30 && min < 17 * 60) return "eftermiddag";
  return null;
}

// Lägesfilen får vara högst 90 minuter gammal. Äldre än så kan notisen säga något som inte längre gäller: då tiger den.
export const MAX_ALDER_MIN = 90;
export function farsk(generatedAt: string | undefined, nu: Date): boolean {
  const t = generatedAt ? Date.parse(generatedAt) : NaN;
  return Number.isFinite(t) && nu.getTime() - t <= MAX_ALDER_MIN * 60_000 && t <= nu.getTime() + 60_000;
}
