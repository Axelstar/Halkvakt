// APP-ENHET — platsdelningen (DECISIONS #917; Axel och Bengt 20/11). Tabellerna och gallringen: sql/130, sql/153 och sql/154.
//
// POST   {id, app, kommun, token?, erbj?, kommuner?, varn?}  skriver eller skriver över installationens rad (senaste läget). Med
//        kommuner (DECISIONS #1031) förs också listan över kommuner telefonen varit i: de som inte står i listan tas bort, den
//        senaste får dagens datum, och övriga behåller sitt. Utan fältet rörs ingen lista. varn (DECISIONS #1032) är reglaget
//        Varningar inom kommunen: falskt stänger notiserna om kommunen (app-push), och utan fältet är det sant.
// DELETE {id}                              raderar raden och listan (Radera min data i appen). Finns den inte är svaret detsamma.
// Appen anropar först när föraren godkänt platsdelningen. Ingen exakt position, ingen resa, inget namn tas emot, och ingen IP
// sparas eller loggas. id är slumpat i appen och är det enda som knyter en rad till en telefon.
//
// ÖPPEN ENDPOINT MED FLIT, som app-raknare: appen kan inte bära en hemlighet (CLAUDE.md). Skyddet är formen (regler.ts),
// storleksgränsen och taket för antalet rader. Tabellen är dubbellåst (sql/130), och inget läses tillbaka härifrån.
import postgres from "https://deno.land/x/postgresjs@v3.4.4/mod.js";
import { lasEnhet, lasId, MAX_BYTES } from "./regler.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
const TAK_RADER = 500000;   // mot flod, inte mot förare

const svar = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST" && req.method !== "DELETE") return svar(405, { fel: "bara POST och DELETE" });
  const text = await req.text();
  if (text.length > MAX_BYTES) return svar(413, { fel: `mer än ${MAX_BYTES} byte` });
  let d: unknown;
  try { d = JSON.parse(text); } catch { return svar(400, { fel: "ogiltig JSON" }); }
  try {
    if (req.method === "DELETE") {
      const id = lasId(d);
      if (!id) return svar(400, { fel: "id krävs" });
      await sql`DELETE FROM app_enhet WHERE id = ${id}`;
      return new Response(null, { status: 204 });
    }
    const e = lasEnhet(d);
    if (!e) return svar(400, { fel: "id, app (android|ios) och kommun (fyra siffror) krävs; token, erbj, kommuner och varn är valfria" });
    const [n] = await sql`SELECT count(*)::int AS n FROM app_enhet`;
    if (n.n >= TAK_RADER) return svar(429, { fel: "taket nått" });
    await sql.begin(async (t) => {
      await t`INSERT INTO app_enhet (id, app, pushtoken, kommun, erbjudanden, kommunvarning) VALUES (${e.id}, ${e.app}, ${e.token}, ${e.kommun}, ${e.erbj}, ${e.varn})
        ON CONFLICT (id) DO UPDATE SET app = excluded.app, pushtoken = excluded.pushtoken, kommun = excluded.kommun,
          erbjudanden = excluded.erbjudanden, kommunvarning = excluded.kommunvarning, uppdaterad = now(),
          -- När kommunen byts: den förra och tiden, för notisen vid ny kommun (sql/180, DECISIONS #1105). Serverns klocka.
          kommun_fore = CASE WHEN app_enhet.kommun IS DISTINCT FROM excluded.kommun THEN app_enhet.kommun ELSE app_enhet.kommun_fore END,
          kommun_sedan = CASE WHEN app_enhet.kommun IS DISTINCT FROM excluded.kommun THEN now() ELSE app_enhet.kommun_sedan END`;
      if (!e.kommuner) return;
      // Dagen räknas här i UTC, aldrig av appen. dagar ökar högst en gång per dag.
      await t`DELETE FROM app_enhet_kommun WHERE id = ${e.id} AND kommun NOT IN ${t(e.kommuner)}`;
      await t`INSERT INTO app_enhet_kommun (id, kommun) VALUES (${e.id}, ${e.kommun})
        ON CONFLICT (id, kommun) DO UPDATE SET
          dagar = app_enhet_kommun.dagar + (app_enhet_kommun.sedd < (now() AT TIME ZONE 'UTC')::date)::int,
          sedd = (now() AT TIME ZONE 'UTC')::date`;
      for (const k of e.kommuner) {
        if (k !== e.kommun) await t`INSERT INTO app_enhet_kommun (id, kommun) VALUES (${e.id}, ${k}) ON CONFLICT DO NOTHING`;
      }
    });
    return new Response(null, { status: 204 });
  } catch (e) {
    return svar(500, { fel: String(e).slice(0, 120) });
  }
});
