// Datavakterna (kort #292, DECISIONS #452): vakthundens läsning av publiceringens noter. Noterna har den form
// publish/snapshot-core.ts skriver dem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { I_RAD, INGEST_I_RAD, datavakter, ingestLarm, ingestRad, ingestSvar, noter, olasbar, rad, tystade } from "../supabase/functions/vakthund/datavakter.ts";

const KARANTAN = "karantän: 2 station(er) tysta efter brott mot #75: 1106, 2135";
const LANGSAM = "långsam vakt: 1 station(er) tysta, ytan ≥ 6 ° under luften ett helt dygn: 1722";
const KARANTAN_FEL = "karantän: weather_observations ej läsbar (timeout) — ingen station i karantän";
const RADAR_FEL = "radar: radar_precip ej läsbar (relation saknas) — regn blir null på varje segment";

test("noter: bara publiceras huvudsvar räknas, inte grannländerna eller ett fel", () => {
  assert.deepEqual(noter(JSON.stringify({ ok: true, segments: 818, notes: [KARANTAN] })), [KARANTAN]);
  assert.equal(noter(JSON.stringify({ ok: true, land: "grannar", fi: {} })), null);
  assert.equal(noter(JSON.stringify({ ok: false, error: "x" })), null);
  assert.equal(noter("inte json"), null);
  assert.equal(noter(null), null);
});

test("olasbar och tystade läser notens form", () => {
  assert.equal(olasbar(KARANTAN_FEL), "karantän");
  assert.equal(olasbar(RADAR_FEL), "radar");
  assert.equal(olasbar(KARANTAN), null);
  assert.deepEqual(tystade(KARANTAN), { vakt: "karantän", antal: 2, stationer: ["1106", "2135"] });
  assert.deepEqual(tystade(LANGSAM), { vakt: "långsam vakt", antal: 1, stationer: ["1722"] });
  assert.equal(tystade(KARANTAN_FEL), null);
});

test(`datavakter: en enstaka oläsbar publicering larmar inte, ${I_RAD} i rad gör det`, () => {
  const en = datavakter([[KARANTAN_FEL], [KARANTAN], [KARANTAN]]);
  assert.deepEqual([en.olasbara, en.ihallande], [["karantän"], []], "en miss är fail-soft");
  // I_RAD publiceringar, nyast först: radarn oläsbar bara i den nyaste, karantänen i alla (#741 punkt 3: 15 = en halvtimme).
  const iRad = Array.from({ length: I_RAD }, (_, i) => (i === 0 ? [KARANTAN_FEL, RADAR_FEL] : i === I_RAD - 1 ? [KARANTAN_FEL, LANGSAM] : [KARANTAN_FEL]));
  assert.deepEqual(datavakter(iRad).ihallande, ["karantän"], `karantänen ${I_RAD} i rad larmar; radarn bara i den nyaste`);
  assert.deepEqual(datavakter(iRad.slice(0, I_RAD - 1)).ihallande, [], "färre publiceringar än I_RAD larmar aldrig");
});

test("rad: de tystade stationerna per vakt, och det som inte gick att läsa nu", () => {
  assert.equal(rad(datavakter([[KARANTAN, LANGSAM]]), 1), "datavakterna: karantän 2 (1106, 2135) · långsam vakt 1 (1722)");
  assert.equal(rad(datavakter([[RADAR_FEL]]), 1), "datavakterna: inga stationer tystade · oläsbart nu: radar");
  assert.equal(rad(datavakter([]), 0), "datavakterna: inget svar från publiceringen den senaste timmen");
});

// INGEST-LIVES RÄKNINGAR: trenden och den långsamma vakten svarar "FEL: …" i ett ok-svar (supabase/functions/ingest-live/index.ts),
// och sopningen i sql/051 tar bort lyckade anrop. Svaren har den form ingest-live skriver dem.
const INGEST = (o: Record<string, unknown> = {}) => JSON.stringify({ ok: true, situations: 0, roadconditions: 3, vaglagsfalt: "inget nytt väglag",
  weather: 812, arkivpolicy: "", leverans: null, trend: "2 nya, 0 utfall", langsam_vakt: "4 stationsdygn", ...o });
const FEL = "FEL: PostgresError: function langsam_vakt(interval) does not exist";

test("ingestSvar: bara ingest-lives ok-svar räknas, inte publiceringen, ett 500-svar eller skräp", () => {
  assert.equal(ingestSvar(INGEST())?.trend, "2 nya, 0 utfall");
  assert.equal(ingestSvar(JSON.stringify({ ok: true, segments: 818, notes: [] })), null);
  assert.equal(ingestSvar(JSON.stringify({ ok: false, error: "TV Situation: 500" })), null);
  assert.equal(ingestSvar("forbidden"), null);
  assert.equal(ingestSvar(null), null);
});

test(`ingestLarm: en räkning som svarar FEL i ett ok-svar larmar efter ${INGEST_I_RAD} svar i rad, inte förr`, () => {
  const svar = (n: number, o: Record<string, unknown>) => Array.from({ length: n }, () => ingestSvar(INGEST(o))!);
  assert.deepEqual(ingestLarm(svar(INGEST_I_RAD * 2, {})), [], "allt räknat");
  assert.deepEqual(ingestLarm(svar(INGEST_I_RAD - 1, { langsam_vakt: FEL })), [], "färre svar än INGEST_I_RAD larmar aldrig");
  const ett = [...svar(INGEST_I_RAD - 1, { langsam_vakt: FEL }), ...svar(1, {})];
  assert.deepEqual(ingestLarm(ett), [], "ett lyckat svar bland de senaste bryter raden: fail-soft med flit");
  const larm = ingestLarm(svar(INGEST_I_RAD, { langsam_vakt: FEL }));
  assert.equal(larm.length, 1, "den långsamma vakten larmar, trenden gick");
  assert.match(larm[0], /^\*\*Ingest-live: den långsamma vakten räknas inte\*\*/);
  assert.ok(larm[0].includes(FEL), "felet står i larmet");
  assert.match(larm[0], /givarfel_dygn skrivs inte/);
  const trend = ingestLarm(svar(INGEST_I_RAD, { trend: "FEL: timeout" }));
  assert.equal(trend.length, 1);
  assert.match(trend[0], /trenden räknas inte.*efterhalkans betavarning tiger/);
  const borta = ingestLarm(svar(INGEST_I_RAD, { trend: undefined, langsam_vakt: undefined }));
  assert.equal(borta.length, 2, "ett fält som försvunnit ur svaret är en räkning som inte går");
  assert.match(borta[0], /\(senast: saknas\)/);
});

test("ingestRad: det nyaste svarets ord om båda räkningarna", () => {
  assert.equal(ingestRad([ingestSvar(INGEST())!]), "ingest-live (1 svar senaste timmen): trenden 2 nya, 0 utfall · den långsamma vakten 4 stationsdygn");
  assert.equal(ingestRad([]), "ingest-live: inget svar den senaste timmen");
});

test("vakthunden läser ingest-lives svar ur net._http_response och larmar i driftlarmet", () => {
  const k = readFileSync(new URL("../supabase/functions/vakthund/index.ts", import.meta.url), "utf8");
  const drift = k.slice(k.indexOf("// 2. Sparar vi?"), k.indexOf("// 3. Når det APPEN?"));
  assert.match(drift, /FROM net\._http_response WHERE created > now\(\) - interval '1 hour'\s+AND content LIKE '%"roadconditions"%'/);
  assert.match(drift, /LIMIT \$\{INGEST_I_RAD \* 2\}/, "minst INGEST_I_RAD svar ryms");
  assert.match(drift, /\.map\(\(r: any\) => ingestSvar\(r\.content\)\)/);
  assert.match(drift, /problem\.push\(\.\.\.ingestLarm\(svar\)\)/, "larmet färgar driftlarmet, som datavakterna");
  assert.match(drift, /catch \(e\) \{ problem\.push\(/, "en blind läsning larmar också");
});
