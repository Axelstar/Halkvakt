// Sträckvakten (DECISIONS #1119, kort #718): vakthundens läsning av vagpunkt_avvikelser() (sql/186). Fallet är 3/12, då Trafikverket
// delade väg 370 i tre och punkterna på de två nya bitarna läste väta och radar från den tredje. Databasens del prövas i
// test/integration.test.ts (#1119).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strackKropp, strackRad, STRACKVAKT, type Avvikelse } from "../supabase/functions/vakthund/strackvakt.ts";
import { fyndrader } from "../supabase/functions/vakthund/fyndrader.ts";

const v370: Avvikelse[] = [{ fran: "370000", till: "370010", punkter: 32, langst_m: 99151 }, { fran: "370000", till: "370005", punkter: 23, langst_m: 44312 }];

test("raden säger antalet punkter, och att allt ligger rätt när inget avviker", () => {
  assert.equal(strackRad(v370), "sträckvakten: 55 av prognosens punkter ligger på fel sträcka");
  assert.equal(strackRad([]), "sträckvakten: prognosens punkter ligger på sina sträckor");
});

test("ärendet har en rad per gammal och ny sträcka, säger hur långt bort och vad som ska göras", () => {
  const k = strackKropp([...v370, { fran: "1", till: "2", punkter: 4, langst_m: null }], "2026-12-13T12:07:00Z");
  assert.ok(k.startsWith(STRACKVAKT), "märket först, som enOppen letar efter");
  assert.equal(fyndrader(k), ["- ❌ 32 punkter på sträcka 370000 hör till 370010 (som längst 99,2 km bort)",
    "- ❌ 23 punkter på sträcka 370000 hör till 370005 (som längst 44,3 km bort)",
    "- ❌ 4 punkter på sträcka 1 hör till 2 (sträckan finns inte längre)"].join("\n"));
  assert.ok(k.includes("sql/186_prognospunkternas_stracka.sql"));
  assert.ok(readFileSync(new URL("../sql/186_prognospunkternas_stracka.sql", import.meta.url), "utf8").includes("SELECT vagpunkt_koppla();"), "filen ärendet pekar på gör jobbet");
});

test("samma fynd en timme senare ger ingen ny kommentar, ett ändrat fynd gör det", () => {
  const a = strackKropp(v370, "2026-12-13T12:07:00Z"), b = strackKropp(v370, "2026-12-13T13:07:00Z");
  assert.notEqual(a, b);
  assert.equal(fyndrader(a), fyndrader(b));
  assert.notEqual(fyndrader(a), fyndrader(strackKropp(v370.slice(1), "2026-12-13T13:07:00Z")));
});

test("vakthunden: ett läsfel är ett driftfel, och provet och etiketten finns", () => {
  const src = readFileSync(new URL("../supabase/functions/vakthund/index.ts", import.meta.url), "utf8");
  const del = src.slice(src.indexOf("    // STRÄCKVAKTEN (DECISIONS #1119"), src.indexOf("    // 6c. VÄGLAGSARKIVET"));
  assert.match(del, /FROM vagpunkt_avvikelser\(\) GROUP BY 1, 2/);
  assert.match(del, /catch \(e\) \{ problem\.push\(`\*\*Sträckvakten gick inte att läsa/u);
  assert.match(del, /labels: \["strackvakt"\], assignees: \["895845"\]/);
  assert.match(del, /searchParams\.get\("strackprov"\) === "1"/);
  const knapp = readFileSync(new URL("../scripts/dbknapp.ts", import.meta.url), "utf8"), yml = readFileSync(new URL("../.github/workflows/dbknapp.yml", import.meta.url), "utf8");
  assert.ok(knapp.includes('strackprov: "strackprov=1"') && knapp.includes('"strackprov=1": "svaret'), "DB-knappens flagga och bevis");
  assert.match(yml, /options: \[.*strackprov.*\]/);
});
