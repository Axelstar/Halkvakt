import { test } from "node:test";
import assert from "node:assert/strict";
import { attGallra, delnamn, dumpAv, dygnnamn, kuvosnamn, BEHALL, MAX_DYGN } from "../supabase/functions/arkivdump/delar.ts";

// Kort #312, DECISIONS #495: veckokopian i hinken arkiv, delad under 50 MB, de fyra senaste behålls.
const namn = (d: string) => `halkvakt-arkiv-${d}T0317Z.dump`;

test("delarnas namn följer split -d -a 2", () => {
  assert.equal(delnamn(namn("2026-10-11"), 0), "dump/halkvakt-arkiv-2026-10-11T0317Z.dump.del00");
  assert.equal(delnamn(namn("2026-10-11"), 12), "dump/halkvakt-arkiv-2026-10-11T0317Z.dump.del12");
});

test("ett namn utanför mönstret avvisas, så att funktionen aldrig skriver någon annanstans", () => {
  assert.throws(() => delnamn("../facit/bild.jpg", 0));
  assert.throws(() => delnamn("halkvakt-arkiv-2026-10-11T0317Z.dump/../../x", 0));
  assert.throws(() => delnamn(namn("2026-10-11"), 20));
  assert.equal(dumpAv("halkvakt-arkiv-2026-10-11T0317Z.dump.del03"), namn("2026-10-11"));
  assert.equal(dumpAv("annat.del01"), null);
});

test("gallringen behåller de fyra senaste kopiorna med alla deras delar och rör inget annat", () => {
  const dagar = ["2026-09-20", "2026-09-27", "2026-10-04", "2026-10-11", "2026-10-18", "2026-10-25"];
  const filer = dagar.flatMap((d) => [`${namn(d)}.del00`, `${namn(d)}.del01`]).concat(["readme.txt"]);
  const bort = attGallra(filer);
  assert.equal(BEHALL, 4);
  assert.deepEqual(bort, [`dump/${namn("2026-09-20")}.del00`, `dump/${namn("2026-09-20")}.del01`,
    `dump/${namn("2026-09-27")}.del00`, `dump/${namn("2026-09-27")}.del01`]);
  assert.ok(!bort.some((b) => b.includes("readme")));
});

test("färre kopior än fyra gallrar ingenting, och behall under 1 avvisas", () => {
  assert.deepEqual(attGallra([`${namn("2026-10-11")}.del00`]), []);
  assert.throws(() => attGallra([], 0));
});

// Kort #311, DECISIONS #499: Trafikverkets leverans lämnar den publika releasen för hinken, under kuvos/.
test("kuvösens filer hamnar under kuvos/<release>/, och inget annat namn släpps igenom", () => {
  assert.equal(kuvosnamn("kuvos-trv-2024-25/Halkvakt_2411.csv.gz"), "kuvos/kuvos-trv-2024-25/Halkvakt_2411.csv.gz");
  assert.equal(kuvosnamn("trv-2026-111808/RoadCondition24-25.xlsx"), "kuvos/trv-2026-111808/RoadCondition24-25.xlsx");   // utlämnandet 16/10
  for (const fel of ["kuvos-trv-2024-25/../dump/x", "kuvos-trv-2024-25/..", "kuvos-trv-2024-25/.dold", "dump/halkvakt-arkiv-2026-10-11T0317Z.dump",
    "../kuvos-trv-2024-25/a.csv", "kuvos-trv-2024-25/a/b.csv", "kuvos-trv-2024-25/", "facit/bild.jpg", "KUVOS-trv/a.csv",
    "trv-2026-111808/../dump/x", "trv-2026-111808/", "trvx-1/a.xlsx", "TRV-1/a.xlsx", "trv/a.xlsx"])
    assert.throws(() => kuvosnamn(fel), fel);
});

// Kort #323: grindarnas tillfälliga databas hämtar arkivexportens dygn (sql/034) — bara riktiga datum, bara den mappen.
test("dygnsfilerna hamnar under weather_observations/, och bara ett riktigt datum släpps igenom", () => {
  assert.equal(dygnnamn("2026-09-01"), "weather_observations/2026-09-01.ndjson.gz");
  assert.equal(MAX_DYGN, 70);
  for (const fel of ["2026-02-30", "2026-9-01", "2026-09-01/../../dump/x", "../2026-09-01", "2026-09-01.ndjson.gz", "", "kuvos-trv-2024-25/a.csv"])
    assert.throws(() => dygnnamn(fel), fel);
});

// 5/11: radarn och den nya kandidatens stationslogg hämtas samma väg för kuvösens daggpunktsprov — inga andra tabeller.
test("dygnsfilerna för radarn och stationsloggen, och en okänd tabell avvisas", () => {
  assert.equal(dygnnamn("2026-11-06", "radar_precip"), "radar_precip/2026-11-06.ndjson.gz");
  assert.equal(dygnnamn("2026-11-06", "ny_kandidat_station"), "ny_kandidat_station/2026-11-06.ndjson.gz");
  assert.equal(dygnnamn("2026-11-06", undefined), "weather_observations/2026-11-06.ndjson.gz");
  // 2/12: den frysta kandidatens stationslogg för säkerhetsläsningen (DECISIONS #1017); skuggorna fortfarande inte.
  assert.equal(dygnnamn("2026-11-06", "kandidat_station"), "kandidat_station/2026-11-06.ndjson.gz");
  // 5/12: kandidatens domlogg, som raderas ur databasen efter 15 dygn (DECISIONS #1061). Den frysta kandidatens skugga, stadsloggen
  // och körningsloggen lämnas fortfarande inte ut.
  assert.equal(dygnnamn("2026-11-18", "ny_kandidat_skugga"), "ny_kandidat_skugga/2026-11-18.ndjson.gz");
  // 14/12: trendens kandidater för efterhalkans dom (DECISIONS #1124). Den stigande halvan läses inte av någon och lämnas inte ut.
  assert.equal(dygnnamn("2026-11-18", "trend_kandidater"), "trend_kandidater/2026-11-18.ndjson.gz");
  // 24/12: storstädernas fuktskugga och stadslogg med körningsloggarna, för mellanläsningen av svartis och rimfrost 15/1
  // (halkvakt-kuvos BESLUT F119). Den frysta kandidatens skugga och den nya kandidatens körningslogg lämnas fortfarande inte ut.
  for (const t of ["ny_kandidat_fuktskugga_stad", "ny_kandidat_fuktskugga_stad_korning", "ny_kandidat_skugga_stad", "ny_kandidat_skugga_stad_korning"])
    assert.equal(dygnnamn("2026-12-20", t), `${t}/2026-12-20.ndjson.gz`);
  for (const fel of ["trend_stigande", "dump", "kuvos", "../weather_observations", "kandidat_skugga", "ny_kandidat_skugga_korning",
    "ny_kandidat_skugga_stad/..", "ny_kandidat_fuktskugga", "ny_kandidat_skugga/..", "radar_precip/..", ""])
    assert.throws(() => dygnnamn("2026-11-06", fel), fel);
});
