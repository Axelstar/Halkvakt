import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { otackt, type Signaler } from "../scripts/tystnadsfelet.ts";

// The drift database deletes exported weather days after 14 days (sql/044), and radar and trends after 14 (sql/072). Measurements
// that read further back read their window from the temporary database the gates use (DECISIONS #513) and print the days that are
// still missing (kort #252) — never a 60-day label on 14 days of data.
const las = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const MATNINGAR = ["smhi-prov", "cell-matning", "anomalin", "smhi-forstarkaren-steg0", "tystnadsfelet", "vindsikt-steg0", "grind-s-b"];
/** Modules whose SQL a measurement runs besides its own script. */
const KALLOR: Record<string, string[]> = { tystnadsfelet: ["publish/skuggfacit.ts"], "grind-s-b": ["publish/skuggfacit.ts"] };
/** A measurement's own script, where it is not scripts/<name>.ts. */
const SKRIPT: Record<string, string> = { "grind-s-b": "publish/grind-s-b.ts" };
const skriptet = (namn: string) => SKRIPT[namn] ?? `scripts/${namn}.ts`;
/** What the temporary database always carries (scripts/tillfalliga-arkivet.ts: the weather archive and ALLTID). */
const ALLTID = new Set(["weather_observations", "givarfel_dygn", "arkiv_export"]);

const TABELLER = new Set<string>();
for (const f of readdirSync(new URL("../sql/", import.meta.url)))
  if (f.endsWith(".sql"))
    for (const m of las(`sql/${f}`).matchAll(/(?:CREATE TABLE(?: IF NOT EXISTS)?|ALTER TABLE(?: IF EXISTS)?(?: ONLY)?)\s+(?:public\.)?([a-z_][a-z0-9_]*)(?![.\w])/gi))
      TABELLER.add(m[1]);

/** The tables a measurement's SQL reads: names after FROM/JOIN that are tables in sql/ (CTE aliases are not). */
function lasta(namn: string): string[] {
  const kod = [skriptet(namn), ...(KALLOR[namn] ?? [])].map(las).join("\n");
  return [...new Set([...kod.matchAll(/\b(?:FROM|JOIN)\s+([a-z_][a-z0-9_]*)\b/g)].map((m) => m[1]).filter((t) => TABELLER.has(t)))];
}

/** The step (from its "- " line to the next one) that contains index `i`. */
function steget(y: string, i: number): string {
  const fran = y.lastIndexOf("\n      - ", i), till = y.indexOf("\n      - ", i);
  return y.slice(fran, till < 0 ? y.length : till);
}

for (const namn of MATNINGAR) {
  test(`${namn}: the window comes from the temporary database, with every table the measurement reads`, () => {
    const y = las(`.github/workflows/${namn}.yml`);
    const akt = y.indexOf("uses: ./.github/actions/tillfalliga-arkivet");
    const korning = y.search(new RegExp(`${skriptet(namn).replace(".", "\\.")} "`));
    assert.ok(akt > 0, "the flow builds the temporary database");
    assert.ok(korning > akt, "before the measurement runs");
    const aktion = steget(y, akt), matning = steget(y, korning);
    const dagar = aktion.match(/dagar: ("[^"]+")/)?.[1];
    assert.ok(dagar && matning.includes(dagar), `the database holds the measurement's own window (${dagar})`);
    assert.match(matning, /DATABASE_URL: "\$\{\{ env\.TILLFALLIG_URL \}\}"/, "the measurement reads the temporary database");
    assert.ok(!matning.includes("secrets.DATABASE_URL"), "not the drift database, which keeps 14 days");
    const medTabeller = new Set((aktion.match(/tabeller: "([^"]*)"/)?.[1] ?? "").split(",").map((t) => t.trim()).filter(Boolean));
    const saknas = lasta(namn).filter((t) => !ALLTID.has(t) && !medTabeller.has(t));
    assert.deepEqual(saknas, [], "a table left out would be empty in the temporary database and count as zero");
  });

  test(`${namn}: the days the window lacks are printed (kort #252)`, () => {
    const kod = las(skriptet(namn));
    assert.match(kod, /skrivSaknade\(/);
    assert.match(kod, /saknadeDygn\(.*"weather_observations"/);
  });
}

// Tystnadsfelet: a silent miss whose class rests on something the archive lacks is uncovered, not "okänd" (§3: okänd = no source saw).
const ingen: Signaler = { daggpunktsgapSlots: false, trendenPekade: false, stationenVisadeRisk: false, regnInomN: false, stationNaraKm: 1, ytaNara: false };
const t = new Date("2026-11-20T12:00:00Z");
const nov1 = new Date("2026-11-01T00:00:00Z"), nov21 = new Date("2026-11-21T00:00:00Z");

test("tystnadsfelet: a deleted weather day makes the miss uncovered, a station without rows on a kept day is truly unknown", () => {
  assert.equal(otackt(null, t, new Set(["2026-11-20"]), nov1), true);
  assert.equal(otackt(null, t, new Set(), null), false, "without station data the radar cannot change the class");
});

test("tystnadsfelet: without a signal, a miss before the radar's first row is uncovered; inside it, it is tested", () => {
  assert.equal(otackt(ingen, t, new Set(), nov21), true);
  assert.equal(otackt(ingen, t, new Set(), null), true, "an empty radar table covers nothing");
  assert.equal(otackt(ingen, t, new Set(), nov1), false);
  assert.equal(otackt(ingen, t, new Set(), new Date("2026-11-20T11:00:00Z")), false, "the radar window starts one hour before");
  assert.equal(otackt(ingen, t, new Set(), new Date("2026-11-20T11:00:01Z")), true);
});

test("tystnadsfelet: a signal in what is covered decides the class, whatever the radar lacks", () => {
  assert.equal(otackt({ ...ingen, regnInomN: true }, t, new Set(), null), false);
  assert.equal(otackt({ ...ingen, ytaNara: true }, t, new Set(["2026-11-19"]), null), false);
});

test("tystnadsfelet: the rain window reaches the day before", () => {
  assert.equal(otackt(ingen, new Date("2026-11-20T02:00:00Z"), new Set(["2026-11-19"]), nov1), true);
  assert.equal(otackt(ingen, new Date("2026-11-20T05:00:00Z"), new Set(["2026-11-19"]), nov1), false);
});

test("tystnadsfelet: an uncovered window gives no pair and no price in dom mode (OAVGJORT)", () => {
  const kod = las("scripts/tystnadsfelet.ts");
  const vakt = kod.indexOf("} else if (saknade.length || otackta) {"), paret = kod.indexOf("PARET (§4, gap");
  assert.ok(vakt > 0 && paret > vakt, "the guard stands before the pair");
  assert.match(kod.slice(vakt, paret), /OAVGJORT/);
});
