// The wildlife pages' week file (kort #687; publish/vilt-vecka.ts): fetches this year's and last year's file from the council's
// statistics site, checks them, and writes the week file. Runs once a week in halkvakt-karta (vilt-vecka.yml), which commits the
// file as data/vilt-vecka.json, and by hand. Both repositories and their logs are public: the printout carries sizes, checksums and
// klart or fel, and a failed guard the country's row counts, never a count per municipality (DECISIONS #1028).
//
//   node --experimental-strip-types scripts/vilt-vecka.ts --kommuner <kommuner.json> --ut <vilt-vecka.json> [--mapp <mapp>] [--spara <mapp>]
//
// --mapp reads nvr_radata_<år>.csv from a folder instead of fetching. --spara keeps the fetched files: by hand only, outside every
// repository (the raw data carries every accident with its place and time). The old file at --ut is the guard's reference: a new
// file that ends earlier, whose year file has shrunk, or whose data end more than ten days ago is not written, and the run fails.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { lasFil, nyttUrval, type Kommun } from "../publish/vilt-aggregat.ts";
import { doldaFalt, prova, veckan, type Veckofil } from "../publish/vilt-vecka.ts";

const SIDA = "https://statistik.viltolycka.se/statistik/excelrapport/";
const arg = (namn: string) => { const i = process.argv.indexOf(namn); return i > 0 ? process.argv[i + 1] : undefined; };
const kommunfil = arg("--kommuner"), ut = arg("--ut"), mapp = arg("--mapp"), spara = arg("--spara");
if (!kommunfil || !ut) {
  console.error("Kör: vilt-vecka.ts --kommuner <kommuner.json> --ut <vilt-vecka.json> [--mapp <mapp>] [--spara <mapp>]");
  process.exit(2);
}
// The counts per municipality never go into this repository; the website's repository publishes them.
const repo = resolve(import.meta.dirname, "..") + sep;
for (const p of [ut, spara]) {
  if (p && (resolve(p) + sep).toLowerCase().startsWith(repo.toLowerCase())) {
    console.error(`${p} ligger i Halkvakts repo. Veckofilen skrivs i webbplatsens repo, och rådata aldrig i ett repo.`);
    process.exit(2);
  }
}

/** One year file through the form: the page, its hidden fields and its cookie, then the button. Throws on anything but a csv.
 *  Null when the form does not offer the year yet: in the first days of January the new year is not in its list. */
async function hamta(ar: number): Promise<Uint8Array | null> {
  const huvud = { "User-Agent": "Mozilla/5.0 (statistikhamtning)", "Accept-Language": "sv" };
  const sida = await fetch(SIDA, { headers: huvud, signal: AbortSignal.timeout(120_000) });
  if (!sida.ok) throw new Error(`sidan svarade ${sida.status}`);
  const kaka = sida.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const html = await sida.text();
  if (!html.includes("lstYears")) throw new Error("formulärets årslista saknas: sidan har ändrats");
  if (!new RegExp(`<option[^>]*value="${ar}"`).test(html)) return null;
  const falt = doldaFalt(html);
  if (!("__VIEWSTATE" in falt) || !("__EVENTVALIDATION" in falt)) throw new Error("formulärets dolda fält saknas: sidan har ändrats");
  Object.assign(falt, { "ctl01$ctl11$radRange": "0", "ctl01$ctl11$lstYears": String(ar), "ctl01$ctl11$btnGetYearCSV": "Ladda ner CSV-fil" });
  const svar = await fetch(SIDA, {
    method: "POST", body: new URLSearchParams(falt), signal: AbortSignal.timeout(900_000),
    headers: { ...huvud, "Content-Type": "application/x-www-form-urlencoded", Referer: SIDA, ...(kaka ? { Cookie: kaka } : {}) },
  });
  const typ = svar.headers.get("content-type") ?? "";
  // A 200 is no proof: a changed form answers with an HTML page. Only a csv counts (CLAUDE.md, "HTTP 200 är ingen katalog").
  if (!svar.ok || !typ.includes("text/csv")) throw new Error(`år ${ar}: svaret är ${svar.status} ${typ || "utan typ"}, inte en csv-fil`);
  return new Uint8Array(await svar.arrayBuffer());
}

const idag = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(new Date());
const iAr = Number(idag.slice(0, 4)), ar = [iAr - 1, iAr];
const kodning = new TextDecoder("windows-1252");
const urval = nyttUrval(), filer: Veckofil["filer"] = {};
try {
  for (const a of ar) {
    const fil = mapp ? join(mapp, `nvr_radata_${a}.csv`) : null;
    if (fil && !existsSync(fil)) throw new Error(`${fil} saknas`);
    const t0 = Date.now();
    const data = fil ? new Uint8Array(readFileSync(fil)) : await hamta(a);
    if (!data) {
      // Only this year may be missing (early January); last year missing means the form is not what we think.
      if (a !== iAr) throw new Error(`år ${a} finns inte i formulärets lista`);
      console.log(`${a}: finns inte i formulärets lista ännu`);
      continue;
    }
    const fore = urval.rader;
    lasFil(urval, kodning.decode(data)); // throws when a column is missing: then it is not the council's file
    const sha = createHash("sha256").update(data).digest("hex");
    filer[a] = { rader: urval.rader - fore, sha256: sha };
    if (spara) writeFileSync(join(spara, `nvr_radata_${a}.csv`), data);
    console.log(`${a}: ${data.length} byte${fil ? "" : ` på ${((Date.now() - t0) / 1000).toFixed(0)} s`}, sha256 ${sha.slice(0, 16)}`);
  }
  const kommuner = (JSON.parse(readFileSync(kommunfil, "utf8")) as { kommuner: Kommun[] }).kommuner;
  const ny = veckan(urval.olyckor, kommuner, new Date().toISOString().replace(/\.\d+Z$/, "Z"), filer);
  const gammal = existsSync(ut) ? JSON.parse(readFileSync(ut, "utf8")) as Veckofil : null;
  const fel = prova(ny, gammal, idag);
  if (fel.length) throw new Error(fel.join("; "));
  writeFileSync(ut + ".tmp", JSON.stringify(ny), "utf8");
  renameSync(ut + ".tmp", ut);
  console.log(`veckan ${ny.vecka.fran}–${ny.vecka.till} (v. ${ny.vecka.nr}), uppgifterna till och med ${ny.till}: klart`);
} catch (e) {
  console.error(`fel: ${(e as Error).message}`);
  process.exit(1);
}
