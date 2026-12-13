// STRÄCKVAKTEN (DECISIONS #1119): ligger kandidatens punkter kvar på sin sträcka? Trafikverket delade om vägar 3/12, och 114 punkter
// läste väta och radar från en sträcka som låg upp till 99 km bort, i tio dygn, utan att något larmade. vagpunkt_avvikelser()
// (sql/186) ger punkterna som ligger mer än 300 m från sin sträckas linje och sträckan de hör till i dag. Ren logik utan Deno eller
// databas, prövad i test/strackvakt.test.ts.

/** En rad per gammal och ny sträcka: antalet punkter och det längsta avståndet till den gamla (null när den är borta). */
export type Avvikelse = { fran: string; till: string; punkter: number; langst_m: number | null };

export const STRACKVAKT = "<!-- strackvakt -->";

const antal = (r: Avvikelse[]) => r.reduce((n, x) => n + Number(x.punkter), 0);
const bort = (m: number | null) => m === null ? "sträckan finns inte längre" : `som längst ${(Number(m) / 1000).toFixed(1).replace(".", ",")} km bort`;

/** Vakthundens rad. */
export function strackRad(r: Avvikelse[]): string {
  return `sträckvakten: ${r.length ? `${antal(r)} av prognosens punkter ligger på fel sträcka` : "prognosens punkter ligger på sina sträckor"}`;
}

/** Ärendets text. Raderna som börjar med "- " är fynden: en ny kommentar skrivs bara när de ändras (DECISIONS #384). */
export function strackKropp(r: Avvikelse[], nu: string): string {
  return [STRACKVAKT, `**Sträckvakten ${nu}**`, "",
    ...r.map((x) => `- ❌ ${x.punkter} punkter på sträcka ${x.fran} hör till ${x.till} (${bort(x.langst_m)})`), "",
    "Trafikverket har delat om eller bytt id på en sträcka. Prognosens punkter bär kvar den gamla, och regeln läser väta och radar från " +
    "den: rösten kan varna på en torr väg och tiga på en blöt. Trafikverkets egna varningar är rätt. Rätta genom att köra om " +
    "`sql/186_prognospunkternas_stracka.sql` med DB-knappen (atgard=migrera). Den flyttar punkterna och bygger om stationsparen, och " +
    "vägrar om mer än 5 % av punkterna avviker."].join("\n");
}

/** Fyndraderna i en text, för jämförelsen med den förra. */
export const fyndrader = (kropp: string) => kropp.split("\n").filter((l) => l.startsWith("- ")).join("\n");
