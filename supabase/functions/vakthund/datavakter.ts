// DATAVAKTERNA (kort #292, DECISIONS #452): vakthunden läser vad publiceringen säger om sina vakter. Givarvakten, radvakten,
// karantänen och den långsamma vakten tystar trasiga stationer i varje publicering (publish/snapshot-core.ts) och skriver det i
// svarets `notes`, som pg_net lägger i net._http_response. Kan en vakt inte läsa sin historik skriver den "… ej läsbar …" och
// publicerar ändå (fail-soft): då får en trasig givare tala igen, utan att något larmar. Ren logik utan Deno eller databas —
// prövad i test/datavakter.test.ts. En enstaka oläsbar publicering är fail-soft med flit; samma källa oläsbar i I_RAD
// publiceringar i rad är ett fel. Samma sak för ingest-lives räkningar, längst ned.

/** Så många publiceringar i rad (varannan minut sedan sql/074, DECISIONS #741 punkt 3, alltså en halvtimme som förut) innan en oläsbar
 *  källa larmar. */
export const I_RAD = 15;

export type Tystade = { vakt: string; antal: number; stationer: string[] };

/** Noterna ur ett svar från publiceras huvudsnapshot; null om svaret är något annat (grannländerna, ett fel, inte JSON). */
export function noter(content: string | null): string[] | null {
  try {
    const d = JSON.parse(content ?? "");
    return d && Array.isArray(d.notes) && "segments" in d ? d.notes.map(String) : null;
  } catch {
    return null;
  }
}

/** Källan en "ej läsbar"-not gäller — texten före första kolonet ("karantän", "långsam vakt", "radar" …) — eller null. */
export function olasbar(not: string): string | null {
  return /ej läsbar/u.test(not) ? not.split(":")[0].trim() : null;
}

/** De stationer karantänen eller den långsamma vakten tystade, ur dess not — eller null. */
export function tystade(not: string): Tystade | null {
  const m = not.match(/^(karantän|långsam vakt): (\d+) station\(er\) tysta[^:]*: (.+)$/u);
  return m ? { vakt: m[1], antal: Number(m[2]), stationer: m[3].split(", ").map((s) => s.trim()) } : null;
}

/** Läget ur de senaste publiceringarnas noter, nyast först: vilka stationer den nyaste tystade, vilka källor den inte kunde läsa,
 *  och vilka källor som varit oläsbara i ALLA de I_RAD senaste (färre publiceringar än så larmar aldrig). */
export function datavakter(publiceringar: string[][]): { tystade: Tystade[]; olasbara: string[]; ihallande: string[] } {
  const nyast = publiceringar[0] ?? [];
  const kallor = (n: string[]) => new Set(n.map(olasbar).filter((x): x is string => x !== null));
  const olasbara = [...kallor(nyast)];
  const ihallande = publiceringar.length < I_RAD ? []
    : olasbara.filter((k) => publiceringar.slice(0, I_RAD).every((p) => kallor(p).has(k)));
  return { tystade: nyast.map(tystade).filter((x): x is Tystade => x !== null), olasbara, ihallande };
}

/** Vakthundens rad: de tystade stationerna per vakt, och de källor den nyaste publiceringen inte kunde läsa. */
export function rad(l: ReturnType<typeof datavakter>, publiceringar: number): string {
  if (!publiceringar) return "datavakterna: inget svar från publiceringen den senaste timmen";
  const t = l.tystade.length ? l.tystade.map((x) => `${x.vakt} ${x.antal} (${x.stationer.join(", ")})`).join(" · ") : "inga stationer tystade";
  return `datavakterna: ${t}${l.olasbara.length ? ` · oläsbart nu: ${l.olasbara.join(", ")}` : ""}`;
}

// INGEST-LIVES RÄKNINGAR. Trenden (sql/018, kort #88) och den långsamma vakten (sql/030, DECISIONS #300) rider på livemotorns anrop
// och är fail-soft: ett fel skrivs "FEL: …" i sitt fält, och svaret är ändå ok med kod 200. Sopningen tar bort lyckade anrop ur
// public.anrop (sql/051), så felet står bara i svaret, som pg_net sparar i net._http_response. Står den långsamma vakten still skrivs
// givarfel_dygn inte längre, och efter publiceringens frist (LANGSAM_FRIST_H) tystas ingen trasig givare: Ö Ljungbys falska is- och
// brolarm kommer tillbaka. Står trenden still får trend_kandidater inga rader, lutningen blir null och efterhalkans betavarning tiger.
// En tom tabell ser ut som lugnt väder, så felet syns bara här.

/** Så många svar i rad från ingest-live (varje minut, alltså en halvtimme som publiceringens I_RAD) innan en räkning larmar. */
export const INGEST_I_RAD = 30;

/** Räkningarna i ingest-lives svar: fältet och vad som tiger när det står still. */
export const INGEST_RAKNINGAR: Record<string, { namn: string; foljd: string }> = {
  trend: { namn: "trenden", foljd: "trend_kandidater får inga rader, lutningen blir null och efterhalkans betavarning tiger (kort #88)" },
  langsam_vakt: { namn: "den långsamma vakten", foljd: "givarfel_dygn skrivs inte, och efter publiceringens frist tystas ingen trasig givare — falska is- och brolarm som Ö Ljungbys (DECISIONS #300)" },
};

/** Ett ok-svar från ingest-live, eller null (ett annat svar, ett fel, inte JSON). */
export function ingestSvar(content: string | null): Record<string, unknown> | null {
  try {
    const d = JSON.parse(content ?? "");
    return d && d.ok === true && "roadconditions" in d && "situations" in d ? d : null;
  } catch {
    return null;
  }
}

const gick = (s: Record<string, unknown>, falt: string) => typeof s[falt] === "string" && !String(s[falt]).startsWith("FEL");

/** Larmen: varje räkning som bar FEL, eller saknades, i ALLA de INGEST_I_RAD senaste svaren (nyast först). Färre svar larmar aldrig —
 *  att ingest-live inte svarar alls larmar kontrollen av sync_state. */
export function ingestLarm(svar: Record<string, unknown>[]): string[] {
  if (svar.length < INGEST_I_RAD) return [];
  return Object.entries(INGEST_RAKNINGAR)
    .filter(([falt]) => svar.slice(0, INGEST_I_RAD).every((s) => !gick(s, falt)))
    .map(([falt, r]) => `**Ingest-live: ${r.namn} räknas inte** — \`${falt}\` bär FEL eller saknas i ${INGEST_I_RAD} svar i rad ` +
      `(senast: ${String(svar[0][falt] ?? "saknas").slice(0, 120)}). Svaret är ändå ok, och public.anrop sparar bara misslyckade anrop ` +
      `(sql/051): ${r.foljd}`);
}

/** Vakthundens rad: det nyaste svarets ord om varje räkning. */
export function ingestRad(svar: Record<string, unknown>[]): string {
  if (!svar.length) return "ingest-live: inget svar den senaste timmen";
  return `ingest-live (${svar.length} svar senaste timmen): ` +
    Object.entries(INGEST_RAKNINGAR).map(([falt, r]) => `${r.namn} ${String(svar[0][falt] ?? "saknas").slice(0, 120)}`).join(" · ");
}
