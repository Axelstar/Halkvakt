// NYCKELVAKTEN (Bengt 1/12 2026: "det måste finnas en påminnelse för det"; DECISIONS #1010, kort #684, körlistan B19).
//
// Kuvösens två nycklar, KUVOS_SKRIVNYCKEL och KUVOS_LASNYCKEL, är GitHub-hemligheter som vakthundens nyckelkalender (Supabase, kort
// #86) inte når. KUVOS_SKRIVNYCKEL gällde sju dygn och dog 28/11 14.49 UTC utan att någon varnades: varannan körning av stationsfukten
// föll i tre dygn, 36 stickprov gick förlorade och veckorapporten uteblev (körlistan B18). Det här flödet prövar varje dygn att
// nycklarna fungerar mot halkvakt-kuvos, att skrivnyckeln får skriva där och hur länge de gäller. Utgången läses ur GitHubs svarshuvud
// (github-authentication-token-expiration), som nyckelkalendern läser PAT:ens: en ny nyckel flyttar datumet av sig självt.
// Ett ärende med etiketten nyckelkalender, tilldelat Bengt, öppnas när en nyckel saknas, inte fungerar, inte får skriva eller går ut
// inom VARSEL_DYGN. Det kommenteras varje dygn så länge något är fel och stängs när allt är i ordning. Nycklarna skrivs aldrig ut:
// loggen och ärendet bär bara om de fungerar och deras datum.
//
//   node --experimental-strip-types scripts/nyckelvakten.ts              SKRIV, LAS och GITHUB_TOKEN i miljön
//   node --experimental-strip-types scripts/nyckelvakten.ts --sjalvtest   bara bedömningen, på påhittade svar
import { pathToFileURL } from "node:url";

export const VARSEL_DYGN = 14;   // som vakthundens NYCKEL_VARSEL_DYGN (kontraktsgrinden)
const KUVOS = "Axelstar/halkvakt-kuvos";
const REPO = "Axelstar/Halkvakt";
const MARK = "<!-- nyckelvakten -->";

/** Svaret för en nyckel. status 0: hemligheten saknas. push: om nyckeln får skriva i kuvösen. utgar: ÅÅÅÅ-MM-DD eller null. */
export type Prov = { namn: string; skriva: boolean; status: number; push: boolean | null; utgar: string | null };

const dygnKvar = (utgar: string, nu: number) => Math.floor((Date.parse(utgar) - nu) / 86_400_000);

/** Larmraden för en nyckel, eller null när den är i ordning. */
export function bedom(p: Prov, nu: number): string | null {
  if (p.status === 0) return `❌ **${p.namn} saknas** som hemlighet i GitHub.`;
  if (p.status !== 200)
    return `❌ **${p.namn} fungerar inte** (GitHub svarade ${p.status}). Flödena som ${p.skriva ? "skriver i" : "läser"} halkvakt-kuvos faller tills den är bytt.`;
  if (p.skriva && p.push !== true) return `❌ **${p.namn} får inte skriva** i halkvakt-kuvos.`;
  if (p.utgar !== null && dygnKvar(p.utgar, nu) <= VARSEL_DYGN)
    return `❌ **${p.namn} går ut ${p.utgar}, om ${dygnKvar(p.utgar, nu)} dygn.** Skapa en ny och spara den med gh secret set; ` +
      "bytt är den först när ett kuvösflöde har gått grönt med den.";
  return null;
}

/** En rad om läget, utan nyckeln. */
export function lage(p: Prov, nu: number): string {
  if (p.status === 0) return `${p.namn}: saknas`;
  if (p.status !== 200) return `${p.namn}: fungerar inte (${p.status})`;
  const skriv = p.skriva ? (p.push === true ? ", får skriva" : ", får INTE skriva") : "";
  const datum = p.utgar !== null ? `går ut ${p.utgar} (${dygnKvar(p.utgar, nu)} dygn)` : "inget utgångsdatum i svaret";
  return `${p.namn}: fungerar${skriv}, ${datum}`;
}

async function prova(namn: string, nyckel: string | undefined, skriva: boolean): Promise<Prov> {
  if (!nyckel) return { namn, skriva, status: 0, push: null, utgar: null };
  const r = await fetch(`https://api.github.com/repos/${KUVOS}`, {
    headers: { Authorization: `Bearer ${nyckel}`, Accept: "application/vnd.github+json" } });
  const j = r.ok ? (await r.json()) as { permissions?: { push?: boolean } } : (await r.text(), {} as { permissions?: { push?: boolean } });
  const utgar = (r.headers.get("github-authentication-token-expiration") ?? "").match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
  return { namn, skriva, status: r.status, push: j.permissions?.push ?? null, utgar };
}

async function gh(sti: string, metod = "GET", kropp?: unknown): Promise<any> {
  const r = await fetch(`https://api.github.com/repos/${REPO}${sti}`, { method: metod, body: kropp === undefined ? undefined : JSON.stringify(kropp),
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" } });
  if (!r.ok) throw new Error(`GitHub ${metod} ${sti} svarade ${r.status}`);
  return r.status === 204 ? null : r.json();
}

async function huvud(): Promise<void> {
  if (!process.env.GITHUB_TOKEN) throw new Error("GITHUB_TOKEN krävs");
  const nu = Date.now();
  const prov = [await prova("KUVOS_SKRIVNYCKEL", process.env.SKRIV, true), await prova("KUVOS_LASNYCKEL", process.env.LAS, false)];
  for (const p of prov) console.log(lage(p, nu));
  const larm = prov.map((p) => bedom(p, nu)).filter((x): x is string => x !== null);
  // Provet av larmvägen (knappen med prov): en påhittad rad öppnar ärendet, och nästa körning utan prov stänger det, som vakthundens
  // nyckelprov (kort #86).
  if (process.env.PROV === "1") larm.push("❌ **PROV** — påhittad rad för att bevisa nyckelvaktens larmväg. Försvinner vid nästa körning utan prov.");
  const oppna = (await gh("/issues?state=open&labels=nyckelkalender&per_page=50")) as { number: number; body: string | null; pull_request?: unknown }[];
  const mitt = oppna.find((i) => !i.pull_request && (i.body ?? "").includes(MARK));
  const kropp = `${MARK}\n**Nyckelvakten ${new Date(nu).toISOString()}**\n\n` +
    (larm.length ? larm.map((l) => `- ${l}`).join("\n") : "- ✅ båda nycklarna fungerar, och ingen går ut inom varslet") +
    `\n\n${prov.map((p) => `- ${lage(p, nu)}`).join("\n")}\n\n` +
    `Varsel ${VARSEL_DYGN} dygn. Datumet läses ur GitHubs svar varje dygn, så en ny nyckel flyttar det av sig självt (körlistan B19, DECISIONS #1010).`;
  if (larm.length) {
    if (mitt) await gh(`/issues/${mitt.number}/comments`, "POST", { body: kropp });
    else await gh("/issues", "POST", { title: `🔑 Nyckelvakten: en av kuvösens nycklar fungerar inte eller går ut inom ${VARSEL_DYGN} dygn — byt och bevisa (körlistan B19)`,
      body: kropp, labels: ["nyckelkalender"], assignees: ["895845"] });
    console.log(`larm: ${larm.length}, ärende ${mitt ? "kommenterat" : "öppnat"}`);
  } else if (mitt) {
    await gh(`/issues/${mitt.number}/comments`, "POST", { body: `${kropp}\n\nStänger: allt är i ordning.` });
    await gh(`/issues/${mitt.number}`, "PATCH", { state: "closed" });
    console.log("allt i ordning, ärendet stängt");
  } else console.log("allt i ordning");
}

/** Självtestet: påhittade svar, inga nycklar. */
export function sjalvtest(): void {
  const nu = Date.parse("2026-12-01T12:00:00Z");
  const ok: Prov = { namn: "S", skriva: true, status: 200, push: true, utgar: "2027-03-01" };
  const fall: [Prov, boolean][] = [
    [ok, false],
    [{ ...ok, utgar: null }, false],                       // ingen utgång i svaret: inget larm på datumet
    [{ ...ok, utgar: "2026-12-17" }, false],              // 15 dygn: utanför varslet
    [{ ...ok, utgar: "2026-12-16" }, true],               // 14 dygn: inom varslet (14 eller färre, som vakthunden)
    [{ ...ok, utgar: "2026-11-28" }, true],               // redan utgången
    [{ ...ok, status: 401 }, true],                       // fungerar inte
    [{ ...ok, status: 0 }, true],                         // saknas
    [{ ...ok, push: false }, true],                       // får inte skriva
    [{ ...ok, skriva: false, push: null }, false],        // läsnyckeln behöver inte skriva
  ];
  for (const [p, larm] of fall) {
    if ((bedom(p, nu) !== null) !== larm) throw new Error(`självtestet: fel bedömning för ${JSON.stringify(p)}`);
    if (lage(p, nu).includes("ghp_")) throw new Error("självtestet: läget får aldrig bära en nyckel");
  }
  console.log(`självtestet: ${fall.length} fall rätt`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (process.argv.includes("--sjalvtest")) sjalvtest();
  else huvud().catch((e) => { console.error(`nyckelvakten: ${(e as Error).message}`); process.exit(1); });
}
