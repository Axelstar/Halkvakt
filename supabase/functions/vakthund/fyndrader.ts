// LARMA VID FÖRÄNDRING, INTE VID TILLSTÅND (DECISIONS #384, #1125): har fynden ändrats sedan vakten skrev sist i sitt ärende?
// Mätvakten, stråkvakten och sträckvakten frågar här innan de kommenterar. Ren logik utan Deno, prövad i test/vakthund-fyndrader.test.ts.

/** Fyndraderna i en text: raderna som börjar med "- ". Tidsstämpeln i rubriken ändras varje varv och räknas inte. */
export const fyndrader = (kropp: string) => kropp.split("\n").filter((l) => l.startsWith("- ")).join("\n");

/** Mätvaktens rader utan tal: klockslaget för körningen och antalet timmar växer medan felet är detsamma. Namnet inom ** hålls helt
 *  (cell-matning-v3). Sträckvaktens tal är själva fyndet och jämförs därför med fyndrader. */
export const fyndUtanTal = (kropp: string) =>
  fyndrader(kropp).replace(/\*\*.*?\*\*|\d+(?:[.,]\d+)*/gu, (m) => m.startsWith("**") ? m : "#");

/** Skiljer sig fynden från dem vakten skrev senast? GitHub lämnar kommentarerna äldst först, hundra per sida, så den senaste står på
 *  SISTA sidan. Med bara första sidan jämfördes allt efter kommentar 100 med just den: ärende #1794 fick en kommentar i timmen från
 *  1/12 till 14/12. En människas kommentar i ärendet bär inte vaktens märke och hoppas över. */
export async function nyttFynd(
  gh: (path: string) => Promise<any>, arende: { number: number; comments: number; body: string | null }, mark: string, kropp: string,
  nyckel: (kropp: string) => string = fyndrader,
): Promise<boolean> {
  const sida = Math.max(1, Math.ceil(arende.comments / 100));
  const kommentarer = (await gh(`/issues/${arende.number}/comments?per_page=100&page=${sida}`)) as { body: string | null }[];
  const forra = kommentarer.filter((k) => (k.body ?? "").includes(mark)).at(-1)?.body ?? arende.body ?? "";
  return nyckel(forra) !== nyckel(kropp);
}
