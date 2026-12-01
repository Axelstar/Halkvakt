// Värdevakten (DECISIONS #133; Bengt 1/12, väntelägen får en gräns): a flagged field is a hinder, and a hinder nobody hears about is no
// hinder. The run of 30/11 (46378014002) flagged five fields and exited 0 with no issue, and its header claimed a 30-day window while
// the drift database keeps the weather rows for 14 (sql/044). The flagged list now becomes ONE open issue, and every table states the
// days it actually covered.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as V from "../scripts/vardevakten.ts";

const las = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
type Hinder = { namn: string; utfall: string; varfor: string };
// The five fields of 30/11, as the guard printed them.
const H30: Hinder[] = [
  { namn: "radar_precip.rate_max_mmh", utfall: "UTANFÖR SPANN", varfor: "max 205.05 > 200 mm/h" },
  { namn: "weather_latest.visibility_m", utfall: "SENTINEL?", varfor: "TAKVÄRDET 20000 tar 89.4 % av 79 distinkta" },
  { namn: "weather_observations.wind_gust_ms", utfall: "UTANFÖR SPANN", varfor: "max 89.5 > 60 m/s" },
  { namn: "weather_observations.visibility_m", utfall: "SENTINEL?", varfor: "TAKVÄRDET 20000 tar 82.3 % av 19925 distinkta" },
  { namn: "weather_observations.surface_grip", utfall: "SENTINEL?", varfor: "TAKVÄRDET 0.82 tar 62.7 % av 73 distinkta" },
];
const K = "https://github.com/Axelstar/Halkvakt/actions/runs/1";

test("värdevakten: täckningen är dygnen med data, aldrig det begärda fönstret", () => {
  const kort = V.tackning(30, { forsta: "2026-11-16", sista: "2026-11-30", dygn: 15 });
  assert.equal(kort, "2026-11-16…2026-11-30, 15 dygn med data — färre än de 30 begärda");
  assert.equal(V.tackning(30, { forsta: "2026-10-31", sista: "2026-11-30", dygn: 31 }), "2026-10-31…2026-11-30, 31 dygn med data");
  assert.equal(V.tackning(30, { forsta: null, sista: null, dygn: 0 }), "inga rader de senaste 30 dygnen");
  assert.equal(V.tackning(30, null), "hela tabellen, ingen tidskolumn");
});

test("värdevakten: rubriken påstår inget fönster, och varje tabell skriver sin täckning", () => {
  const vakt = las("scripts/vardevakten.ts");
  assert.doesNotMatch(vakt, /\$\{DAGAR\} dygns fönster/, "the header claimed the window it asked for");
  assert.match(vakt, /console\.log\(`  \$\{t\.padEnd\(36\)\} \$\{tackning\(DAGAR, tk\)\}`\)/, "each table prints its coverage");
  assert.match(vakt, /SET TimeZone = 'UTC'/, "the days are UTC days");
});

test("värdevakten: flaggade fält utan öppet ärende blir ett ärende med varje fält", () => {
  const a = V.arendet(H30, null, K);
  assert.equal(a.typ, "skapa");
  for (const h of H30) assert.ok(a.body.includes(`\`${h.namn}\` — ${h.utfall}`), h.namn);
  assert.ok(a.body.includes(K), "the run");
  assert.match(a.body, /<!-- vardevakten: radar_precip\.rate_max_mmh · UTANFÖR SPANN; .* -->$/u, "the list as the marker, last");
  assert.equal(V.arendet([], null, K).typ, "inget", "nothing flagged and no issue: silent");
});

test("värdevakten: ett öppet ärende kommenteras bara när listan ändras", () => {
  const forst = V.arendet(H30, null, K) as { body: string };
  const oppet = { number: 7, texter: [forst.body] };
  assert.equal(V.arendet(H30, oppet, K).typ, "inget", "the same list: silent");
  const nyaTal = H30.map((h) => ({ ...h, varfor: h.varfor.replace(/\d/g, "9") }));
  assert.equal(V.arendet(nyaTal, oppet, K).typ, "inget", "the same fields with new numbers: silent");
  const fler = V.arendet([...H30, { namn: "road_conditions.ny_kod", utfall: "OBESIKTIGAT", varfor: "inget deklarerat spann" }], oppet, K);
  assert.equal(fler.typ, "kommentera");
  assert.match((fler as { body: string }).body, /Nya: road_conditions\.ny_kod · OBESIKTIGAT/);
  const farre = V.arendet(H30.slice(1), oppet, K) as { typ: string; number: number; body: string };
  assert.equal(farre.typ, "kommentera");
  assert.equal(farre.number, 7);
  assert.match(farre.body, /Borta: radar_precip\.rate_max_mmh · UTANFÖR SPANN/);
  // The latest list is the latest comment's, not the body's.
  assert.equal(V.arendet(H30.slice(1), { number: 7, texter: [forst.body, farre.body] }, K).typ, "inget", "the comment's list counts");
  const tomt = V.arendet([], oppet, K) as { typ: string; body: string };
  assert.equal(tomt.typ, "kommentera", "the list became empty: said once");
  assert.equal(V.arendet([], { number: 7, texter: [forst.body, tomt.body] }, K).typ, "inget", "and then silent");
});

test("värdevakten: flödet larmar, och ärendet bär inga tal ur tabellerna utan tal (#768)", () => {
  const yml = las(".github/workflows/vardevakten.yml");
  assert.match(yml, /scripts\/vardevakten\.ts "\$\{\{ inputs\.dagar \|\| '30' \}\}" --larma \| tee/, "the run passes --larma");
  assert.match(yml, /GITHUB_TOKEN: "\$\{\{ secrets\.GITHUB_TOKEN \}\}"/);
  assert.match(yml, /permissions:\n  contents: read\n  issues: write\n/);
  assert.match(las("scripts/vardevakten.ts"), /arendet\(hinder\.map\(\(\{ f, d \}\) => \(\{ namn: `\$\{f\.tabell\}\.\$\{f\.kolumn\}`, utfall: d\.utfall, varfor: UTAN_TAL\.has\(f\.tabell\) \? utanTal\(d\) : d\.varfor \}\)\)/,
    "the issue's reasons go through utanTal() for the tables without numbers");
});
