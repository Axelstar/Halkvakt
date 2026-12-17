// Domlarmet (Bengts order 20/10, DECISIONS #649): en dom som fälls i en körning blir ett ärende. 19/10 skrev grind V-B
// "DOM: V-B FALLER" i måndagskörningen, och ingen bokförde den — dokumentsynken läser beslut och commits, inte utskrifter.
// Grindflödena skriver sin utskrift till en fil; det här skriptet läser raderna `DOMRAD:` (scripts/domrad.ts) och gör ett
// ärende med etiketten `dom`, tilldelat Bengt, när grindens utfall ändras: varje utfall, också SPÄRRAD och OAVGJORT, som skiljer
// sig från grindens senaste ärende (öppet eller stängt), eller från den bokförda domen när grinden inget ärende har. Samma utfall
// igen tiger, också efter att ärendet stängts. Stäng ärendet när domen är bokförd, eller för SPÄRRAD och OAVGJORT när domen har en
// frist i docs/fristerna.json. Skälet (Bengt 1/12, väntelägen får en gräns): Kodgrinden C stod SPÄRRAD i 35 dygn utan frist och
// utan att någon fick veta, och ett utfall som kom tillbaka efter ett annat tegs ihjäl av sitt gamla, stängda ärende.
//   node --experimental-strip-types scripts/domlarm.ts <utskrift.txt>          (GITHUB_TOKEN)
//   node --experimental-strip-types scripts/domlarm.ts --torr <utskrift.txt>
//   node --experimental-strip-types scripts/domlarm.ts --sjalvtest
import { existsSync, readFileSync } from "node:fs";
import { DOMRAD_RE, type Utfall } from "./domrad.ts";

export type Dom = { grind: string; utfall: Utfall; text: string };
const REPO = "Axelstar/Halkvakt";
/** Domar som var bokförda innan domlarmet fanns: grindens utgångsläge när den inget ärende har. */
export const BOKFORDA: Record<string, string> = {
  "Grind A:KLARAR": "DECISIONS #321", "Vägpunktsgrinden:FALLER": "DECISIONS #399", "V-A:FALLER": "DECISIONS #69, #104",
  "V-B:FALLER": "DECISIONS #648", "K-A:KLARAR": "DECISIONS #491", "R-A:LÄS": "DECISIONS #491", "T-A:LÄS": "DECISIONS #491, #492",
  "W-A B2:FALLER": "DECISIONS #491",
  // Efterhalkans dom väntar på fristen januari-domar (docs/fristerna.json): en provkörning före den ska inte göra ett ärende.
  "KB-B:SPÄRRAD": "DECISIONS #1124",
  // Försprångets dom väntar på fristen mars-domar: underlagskörningarna före den ska inte göra ett ärende.
  "Försprånget:SPÄRRAD": "DECISIONS #1144",
};
export const nyckel = (d: Dom) => `${d.grind}:${d.utfall}`;
export const MARK = (d: Dom) => `<!-- dom:${nyckel(d)} -->`;
const MARK_RE = /<!-- dom:(.+):(KLARAR|FALLER|LÄS|OAVGJORT|SPÄRRAD) -->/u;

export function las(text: string): Dom[] {
  const ut: Dom[] = [];
  for (const rad of text.split(/\r?\n/u)) {
    const m = DOMRAD_RE.exec(rad.trim());
    if (m) ut.push({ grind: m[1], utfall: m[2] as Utfall, text: m[3] });
  }
  return ut;
}

/** De domar som ska bli ärenden: de vars utfall skiljer sig från grindens senaste. `arendetexter` är dom-ärendenas texter, NYASTE
 *  FÖRST (som GitHub listar dem med sort=created&direction=desc); det nyaste ärendet med grindens markör är grindens senaste utfall,
 *  annars den bokförda domen. Ett stängt ärende räknas: en grind som säger FALLER varje måndag larmar en gång, inte varje vecka. */
export function attLarma(domar: Dom[], arendetexter: string[]): Dom[] {
  const senast = new Map<string, string>();
  for (const k of Object.keys(BOKFORDA)) senast.set(k.slice(0, k.lastIndexOf(":")), k.slice(k.lastIndexOf(":") + 1));
  for (const t of [...arendetexter].reverse()) {
    const m = MARK_RE.exec(t);
    if (m) senast.set(m[1], m[2]);
  }
  return domar.filter((d) => {
    if (senast.get(d.grind) === d.utfall) return false;
    senast.set(d.grind, d.utfall);
    return true;
  });
}

const ORD: Record<Utfall, string> = { KLARAR: "klarar", FALLER: "faller", "LÄS": "har ett utfall att läsa", OAVGJORT: "oavgjord", "SPÄRRAD": "spärrad" };
export const rubrik = (d: Dom) => `⚖️ ${d.grind} ${ORD[d.utfall]}: ${d.text}`.slice(0, 250);

/** Ärendets text. En dom som väntar (SPÄRRAD, OAVGJORT) har ingen gräns förrän den har en frist, så ärendet ber om en. */
export function brodtext(d: Dom, korning: string): string {
  const vantar = d.utfall === "SPÄRRAD" || d.utfall === "OAVGJORT";
  return [`Grinden **${d.grind}** skrev i körningen ${korning}:`, "", "```", `DOMRAD: ${d.grind} · ${d.utfall} · ${d.text}`, "```", "",
    d.utfall === "LÄS" ? "Spärren har släppt: läs utskriften och fäll domslutet, och bokför det i DECISIONS."
      : vantar ? "Domen väntar och har ingen gräns förrän den har en frist: skriv in i `docs/fristerna.json` datumet då spärren ska ha släppt " +
        "eller underlaget ska räcka, med *klart när* domen är fälld eller ett nytt datum satt. Fristvakten larmar på dagen."
      : "Bokför domen i DECISIONS på Bengts ord.",
    vantar ? "Stäng ärendet när fristen står i listan." : "Stäng ärendet när det är bokfört.",
    "Domlarmet (DECISIONS #649) larmar när grindens utfall ändras: samma utfall igen tiger, också efter att ärendet stängts, och ett annat utfall ger ett nytt ärende.",
    "", MARK(d)].join("\n");
}

function sjalvtest(): void {
  const fel = (s: string) => { console.error(`✗ självtest: ${s}`); process.exit(1); };
  const t = ["brus", "DOMRAD: V-C · FALLER · falsklarm 81 %", "  DOMRAD: R-B · LÄS · giltigt fönster  ", "DOMRAD: NT · SPÄRRAD · till 1/3",
    "DOMRAD: V-C · FALLER · samma igen", "DOMRAD: V-B · FALLER · bokförd", "DOMRAD: X · KANSKE · okänt ord", "DOMRAD: K-C · KLARAR · ny"].join("\n");
  const d = las(t);
  if (d.length !== 6) fel(`läste ${d.length} domrader, väntade 6 (okänt utfall ska inte läsas)`);
  if (d[1].grind !== "R-B" || d[1].utfall !== "LÄS") fel("en indragen rad lästes fel");
  const l = attLarma(d, []);
  if (l.map(nyckel).join() !== "V-C:FALLER,R-B:LÄS,NT:SPÄRRAD,K-C:KLARAR") fel(`fel urval: ${l.map(nyckel).join()} (spärrad larmar, bokförd tiger, samma utfall en gång)`);
  const vc = (utfall: Utfall) => MARK({ grind: "V-C", utfall, text: "" });
  if (attLarma(d, [`x ${vc("FALLER")}`]).some((x) => x.grind === "V-C")) fel("ett befintligt ärende larmade igen");
  if (!attLarma([{ grind: "V-C", utfall: "KLARAR", text: "" }], [`x ${vc("FALLER")}`]).length) fel("ett ändrat utfall larmade inte");
  if (!attLarma([{ grind: "V-C", utfall: "FALLER", text: "" }], [`x ${vc("KLARAR")}`, `x ${vc("FALLER")}`]).length) fel("ett utfall som kom tillbaka larmade inte");
  if (!attLarma([{ grind: "V-B", utfall: "SPÄRRAD", text: "" }], []).length) fel("en bokförd grind som ändrat utfall larmade inte");
  if (!brodtext(d[2], "x").includes("docs/fristerna.json")) fel("en spärrad dom bad inte om en frist");
  console.log("✓ domlarmet självtest: raderna läses, okända utfall tiger, bokförda tiger, spärrade larmar, samma utfall en gång, ändrat och återkommet utfall larmar, väntande dom ber om frist");
}

async function kor(fil: string, torr: boolean): Promise<void> {
  if (!fil || !existsSync(fil)) { console.log(`domlarmet: ingen utskrift (${fil || "ingen fil angiven"}) — inget att läsa.`); return; }
  const domar = las(readFileSync(fil, "utf8"));
  console.log(`domlarmet: ${domar.length} domrader${domar.length ? ": " + domar.map((d) => `${d.grind} ${d.utfall}`).join(" · ") : ""}`);
  if (!domar.length) return;
  const token = process.env.GITHUB_TOKEN;
  if (!token && !torr) { console.error("GITHUB_TOKEN saknas — kan inte larma."); process.exit(1); }
  const gh = async (path: string, method = "GET", payload?: unknown): Promise<any> => {
    const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, { method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), Accept: "application/vnd.github+json" },
      body: payload ? JSON.stringify(payload) : undefined });
    if (!r.ok) throw new Error(`${method} ${path} -> ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return r.json();
  };
  const texter: string[] = [];
  for (let sida = 1; ; sida++) {
    const del: any[] = await gh(`/issues?labels=dom&state=all&sort=created&direction=desc&per_page=100&page=${sida}`);
    texter.push(...del.map((i) => String(i.body ?? "")));
    if (del.length < 100) break;
  }
  const korning = process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : "(lokal körning)";
  for (const d of attLarma(domar, texter)) {
    console.log(`→ ärende: ${rubrik(d)}${torr ? " (torrt — skrivs inte)" : ""}`);
    if (!torr) { const i = await gh(`/issues`, "POST", { title: rubrik(d), body: brodtext(d, korning), labels: ["dom"], assignees: ["895845"] }); console.log(`  issue #${i.number}`); }
  }
}

const direkt = (process.argv[1] ?? "").replace(/\\/g, "/").endsWith("scripts/domlarm.ts");
if (direkt) {
  const a = process.argv.slice(2);
  if (a[0] === "--sjalvtest") sjalvtest();
  else if (a[0] === "--torr") await kor(a[1], true);
  else await kor(a[0], false);
}
