// DYGNSTABELLERNA UR HINKEN (kort #722, DECISIONS #1124). `trend_kandidater` och `radar_precip` raderas ur databasen efter fjorton dygn
// (sql/053, DECISIONS #740), och varje dygn ligger då i hinken. Här bor det grindarnas tillfälliga databas behöver för att läsa in dem
// igen: vilka tabeller som får läsas in dygn för dygn, och filens väg till rader. Ren modul utan egen körning, så att proven kan ladda den.
import { DYGNTABELLER } from "../supabase/functions/arkivdump/delar.ts";

/** Tabellerna som raderas efter fjorton dygn och bär tiden i `observed_at`. */
const DYGNSVIS = ["trend_kandidater", "radar_precip"];

/** Tabellerna ur --dygnstabeller, utan dubbletter. Allt annat avvisas: namnen går in i SQL. */
export function dygnstabellerna(arg: string | undefined): string[] {
  const ut = [...new Set((arg ?? "").split(",").map((s) => s.trim()).filter(Boolean))];
  for (const t of ut) if (!DYGNSVIS.includes(t) || !DYGNTABELLER.has(t)) throw new Error(`ogiltig dygnstabell: ${t}`);
  return ut;
}

/** En dygnsfil (arkiv2_dygn: rubrikrad och en JSON-lista per rad) till rader i tabellen. Värdena går genom jsonb i databasen, som i
 *  sql/042, så att ett tal behåller sina decimaler. Returnerar antalet inlästa rader; en rad som redan finns räknas inte. */
export async function aterlasDygn(q: (sql: string, p: unknown[]) => Promise<any[]>, tabell: string, text: string): Promise<number> {
  const [t] = dygnstabellerna(tabell);
  const [r] = await q(`WITH fil AS MATERIALIZED (SELECT x::json AS x, n FROM regexp_split_to_table($1, E'\\n') WITH ORDINALITY AS s(x, n) WHERE x <> ''),
      hdr AS MATERIALIZED (SELECT k, i FROM fil, json_array_elements_text(fil.x) WITH ORDINALITY AS h(k, i) WHERE n = 1),
      rader AS (SELECT n, jsonb_object_agg(h.k, v.v) AS o FROM fil, json_array_elements(fil.x) WITH ORDINALITY AS v(v, i) JOIN hdr h USING (i) WHERE n > 1 GROUP BY n),
      inn AS (INSERT INTO ${t} SELECT (jsonb_populate_record(NULL::${t}, o)).* FROM rader ON CONFLICT DO NOTHING RETURNING 1)
    SELECT count(*)::int AS n FROM inn`, [text]);
  return Number(r.n);
}
