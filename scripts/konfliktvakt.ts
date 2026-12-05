// Konfliktvakten (Bengt 5/12, DECISIONS #1059): en krock som checkats in olöst stoppas. När två grenar ändrar samma rader och git inte
// kan välja, skriver git båda versionerna i filen mellan markörer (<<<<<<< HEAD, =======, >>>>>>> origin/main). 4/12 checkade en session
// in körlistan med markörerna kvar (419c540f), och PR #2084 förde dem till main: B25 och B26 stod mellan markörerna, i Del B och i §9.
// Kod med markörer fäller kompilatorn, men en .md-fil med markörer är fortfarande giltig text, så varken ci eller md-vakt såg något, och
// synk-ihop slår ihop bokföringen utan att någon läser den (#731, #834). Hittat av en slump 4/12, rättat i PR #2092.
// Vakten läser bara raderna som läggs till sedan basen, i alla filer, och räknar en rad som börjar med sju < eller > (eller sju |, som
// git skriver med diff3) följt av blanktecken eller radslut, som git själv gör. ======= ensam räknas inte: den kan vara riktig markdown.
//   node --experimental-strip-types scripts/konfliktvakt.ts --bas <sha>   prövar raderna som lagts till sedan <sha> (md-vakt.yml)
//   node --experimental-strip-types scripts/konfliktvakt.ts --sjalvtest
import { execFileSync } from "node:child_process";

const MARKOR = /^(<{7}|>{7}|\|{7})(?:[ \t]|$)/;

/** Markörerna bland de tillagda raderna i en diff utan sammanhang (git diff -U0), som "fil:rad: början av raden". Hunkens rubrik
 *  säger hur många rader som tas bort och läggs till, så en tillagd rad som börjar med "++ " tas inte för en filrubrik. */
export function markorer(diff: string): string[] {
  const fynd: string[] = [];
  let fil = "", rad = 0, plus = 0, minus = 0;
  for (const l of diff.replace(/\r\n/g, "\n").split("\n")) {
    if (plus === 0 && minus === 0) {
      if (l.startsWith("+++ ")) { fil = l.slice(4).replace(/^b\//, ""); continue; }
      const h = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
      if (h) { minus = h[1] === undefined ? 1 : +h[1]; rad = +h[2]; plus = h[3] === undefined ? 1 : +h[3]; }
      continue;
    }
    if (l.startsWith("-")) { minus--; continue; }
    if (l.startsWith("+")) {
      if (MARKOR.test(l.slice(1))) fynd.push(`${fil}:${rad}: ${l.slice(1, 60)}`);
      rad++; plus--;
    }
  }
  return fynd;
}

function sjalvtest(): void {
  const diff = ["diff --git a/docs/KORLISTAN.md b/docs/KORLISTAN.md", "--- a/docs/KORLISTAN.md", "+++ b/docs/KORLISTAN.md",
    "@@ -104,0 +105,5 @@ text", "+<<<<<<< HEAD", "+| B25 | en |", "+=======", "+| B26 | två |", "+>>>>>>> origin/main",
    "@@ -200 +205,2 @@", "-<<<<<<< borttagen rad räknas inte", "+|||||||\r", "+<<<<<<<< åtta tecken räknas inte",
    "\\ No newline at end of file",
    "diff --git a/STATUS.md b/STATUS.md", "--- a/STATUS.md", "+++ b/STATUS.md", "@@ -0,0 +1,5 @@", "+=======",
    "+ <<<<<<< indragen räknas inte", "+text <<<<<<< mitt i raden räknas inte", "+++ två plus är text, ingen filrubrik",
    "+>>>>>>> origin/main"].join("\n");
  const f = markorer(diff).map((x) => x.split(": ")[0]);
  const ok = JSON.stringify(f) === JSON.stringify(["docs/KORLISTAN.md:105", "docs/KORLISTAN.md:109", "docs/KORLISTAN.md:205", "STATUS.md:5"]);
  if (!ok) { console.error("✗ konfliktvaktens självtest", f); process.exit(1); }
  console.log("✓ konfliktvaktens självtest: fyra markörer på rätt rader, åtta tillagda rader och en borttagen som inte är markörer släppta");
}

function main(): void {
  const arg = process.argv.slice(2);
  if (arg.includes("--sjalvtest")) return sjalvtest();
  const i = arg.indexOf("--bas");
  const bas = i >= 0 ? arg[i + 1] : "";
  if (!bas) { console.error("✗ ange --bas <sha> eller --sjalvtest"); process.exit(2); }
  if (/^0+$/.test(bas)) { console.log("⚠ ingen bas (ny gren) — konfliktvakten hoppar över"); return; }
  // Ett git-fel (basen saknas) kastar och fäller steget: en vakt som inte kunde läsa får aldrig se grön ut.
  const diff = execFileSync("git", ["-c", "core.quotePath=false", "diff", "-U0", "--no-color", "--no-ext-diff", bas, "HEAD"],
    { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const fynd = markorer(diff);
  for (const f of fynd) console.error("✗ konfliktmarkör " + f);
  if (fynd.length) {
    console.error(`✗ ${fynd.length} konfliktmarkörer: en krock är incheckad olöst. Välj det som ska stå kvar, ta bort markörerna och checka in igen (DECISIONS #1059)`);
    process.exit(1);
  }
  console.log(`✓ konfliktvakten: inga konfliktmarkörer bland raderna som lagts till sedan ${bas.slice(0, 7)}`);
}

const direkt = (process.argv[1] ?? "").replace(/\\/g, "/").endsWith("scripts/konfliktvakt.ts");
if (direkt) main();
