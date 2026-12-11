// KOMMUNVARNING — röstens regel som källa för kommunvarningarna (Axel 6/12, DECISIONS #1067; sql/161; nya regler sql/178, DECISIONS #1102).
// Körs var tionde minut (:09, :19 …). Gör ingenting när kommunvarningarnas brytare är av (sql/157) eller utanför dagtiden
// 05.30–21.00. Annars läser den live.json ur appens hink, samma fil som telefonerna, och frågar kommunfara.ts vilka kommuner som
// har en fara som rösten varnar för. Svaret skrivs om i kommun_rostfara, och i fönstren (05.30–08.00, 14.30–17.00, 17.00–21.00)
// också i historiken kommun_halkdag. Resten gör SQL-jobbet halkvakt-kommunvarningar (:01, :11 …): skuggan eller utskicket,
// dygnstaket, notisen vid ny kommun (sql/180) och brytaren, som för SMHI:s varningar.
// En lägesfil äldre än 90 minuter ger en tom tabell: då tiger rösten hellre än varnar för något som kanske inte gäller.
//
// index.ts är GENERERAD av scripts/bundle-kommunvarning.ts ur engine/src, data/kommuner/kommuner.json, regler.ts och den här filen.
// Ändra aldrig i index.ts.
import postgres from "https://deno.land/x/postgresjs@v3.4.4/mod.js";

const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
const APP = `${SB}/storage/v1/object/app/v1/`;

const svar = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return svar(405, { fel: "bara POST" });
  try {
    const nu = new Date();
    const b = await sql`SELECT lage FROM kommunvarning_brytare`;
    if (!b[0] || b[0].lage === "av") return svar(200, { brytare: "av" });
    if (!dagtid(nu)) return svar(200, { fonster: null });
    const f = fonster(nu);
    const r = await fetch(APP + "live.json", { headers: { Authorization: `Bearer ${SRK}`, apikey: SRK } });
    if (!r.ok) throw new Error(`live.json ${r.status}`);
    const live = await r.json() as LiveDoc;
    const faror = farsk(live.generated_at, nu)
      ? kommunerMedFara(snapshotToHazards({ schema: 1, cameras: [] }, live), KOMMUNER)
      : new Map<string, KommunFara>();
    const rader = [...faror].map(([kommun, x]) => ({ kommun, halka: x.halka, frys: x.frys, uppdaterad: nu }));
    await sql.begin(async (t: typeof sql) => {
      await t`DELETE FROM kommun_rostfara`;
      if (rader.length) await t`INSERT INTO kommun_rostfara ${t(rader, "kommun", "halka", "frys", "uppdaterad")}`;
      // Historiken för de nya reglerna (sql/178, DECISIONS #1102): vilka kommuner som haft halka eller frysrisk i vilket fönster.
      const dag = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(nu);
      // Bara i fönstren; mellan dem skrivs bara kommun_rostfara, för notisen vid ny kommun (sql/180, DECISIONS #1105).
      const hist = f ? rader.map((x) => ({ kommun: x.kommun, dag, fonster: FONSTER_NR[f], halka: x.halka, frys: x.frys })) : [];
      if (hist.length) {
        await t`INSERT INTO kommun_halkdag ${t(hist, "kommun", "dag", "fonster", "halka", "frys")}
          ON CONFLICT (kommun, dag, fonster) DO UPDATE
          SET halka = kommun_halkdag.halka OR EXCLUDED.halka, frys = kommun_halkdag.frys OR EXCLUDED.frys`;
      }
    });
    return svar(200, { fonster: f, lage: b[0].lage, generated_at: live.generated_at ?? null, kommuner: rader.length,
      halka: rader.filter((x) => x.halka).length, frys: rader.filter((x) => x.frys && !x.halka).length });
  } catch (e) {
    return svar(500, { fel: String(e).slice(0, 160) });
  }
});
