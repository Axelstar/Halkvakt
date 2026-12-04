// STRÅKVAKTEN (DECISIONS #1036): vakthunden läser publiceringens not om stråkdelar som saknas i dagens väglag
// (lsStrakSaknas i publish/lanssidor.ts). Ett pendlarstråk hoppar tyst över en del som inte finns, så när Trafikverket byter namn
// eller gräns på en sträcka försvinner raden ur rutan och länssidorna utan ett ord — Sveg–Ytterhogdal 3/12, i omkring 17 timmar.
// Noten skrivs bara i kartrundorna (:00 och :30). Ren logik utan Deno eller databas, prövad i test/strakvakt.test.ts.

/** Noten börjar så; samma ord som STRAK_NOT i publish/lanssidor.ts (provet i test/strakvakt.test.ts läser den ena med den andra). */
export const STRAK_NOT = "stråk saknar del: ";
/** Så många kartrundor i rad (en var trettionde minut, alltså en halvtimme) som en del ska saknas innan vakten larmar. */
export const STRAK_I_RAD = 2;

/** Stråknoterna ur ett svar från publicera, eller null om svaret inte bar en kartrunda (`karta` saknas eller är null, ett fel,
 *  inte JSON). En tom lista är en kartrunda där varje stråkdel fanns. */
export function strakNoter(content: string | null): string[] | null {
  try {
    const d = JSON.parse(content ?? "");
    return d && Array.isArray(d.notes) && "segments" in d && d.karta
      ? d.notes.map(String).filter((n: string) => n.startsWith(STRAK_NOT)) : null;
  } catch {
    return null;
  }
}

/** Delen en not gäller, utan förslagen: förslagen får ändras mellan rundorna utan att delen räknas som ny. */
const delen = (not: string) => not.split(" — förslag")[0];

/** Noterna för de delar som saknats i var och en av de STRAK_I_RAD senaste kartrundorna (nyast först), med den nyaste rundans
 *  förslag. Färre rundor än så larmar aldrig. */
export function strakLarm(rundor: string[][]): string[] {
  if (rundor.length < STRAK_I_RAD) return [];
  return rundor[0].filter((n) => rundor.slice(1, STRAK_I_RAD).every((r) => r.some((m) => delen(m) === delen(n))));
}

/** Vakthundens rad. */
export function strakRad(larm: string[], rundor: string[][]): string {
  if (!rundor.length) return "stråkvakten: ingen kartrunda de senaste två timmarna";
  const nu = rundor[0].length;
  return `stråkvakten: ${nu ? `${nu} stråkdel(ar) saknas i den senaste kartrundan` : "alla stråkdelar finns i den senaste kartrundan"}` +
    (larm.length ? `, ${larm.length} i ${STRAK_I_RAD} rundor i rad` : "");
}
