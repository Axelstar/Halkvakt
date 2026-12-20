// Snapshotkärnan (#74/#75): EN källa till appens filer, körtidsneutral. Testas mot en
// låtsasdatabas som svarar per fråga, så formatet, olycksgaten, brokopplingen, givarvakten
// och manifestet bevisas utan Postgres. Givarvaktens SQL bevisas mot riktig PostGIS i
// integration.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { BROAR_TALAR, broarnasLage, broarnasLinjer, broSkuggaSql, buildSnapshot, manifestFor, smavagBitar, bridgesFromGeoJSON, WX_SANE, WX_SANE_GRANS, BORDER_M, BORDER_DEG, REGN_UTLOSARE_MMH, GIVARFEL_LUFT_MIN_C, GIVARFEL_GAP_C, KARANTAN_DYGN, KARANTAN_BROTT, RADVAKT_SQL, brottSql, karantanSql, givarfelSql, LANGSAM_FRIST_H, buildGrannSnapshot, GRANNAR, type Q,
  broarnasSkugga, BRO_SKUGGA_SQL, type BroStationLage } from "../publish/snapshot-core.ts";
import { snapshotToHazards } from "../engine/src/snapshot.ts";

/** Låtsasdatabas: svarar på frågorna efter vilken tabell de läser, och loggar frågetexten. */
function fakeDb(rows: Partial<Record<string, any[]>>) {
  const asked: string[] = [];
  const anyParams: unknown[] = [];   // parametrarna till regnsegmentens geometrifråga (#154)
  const q: Q = async (text, params) => {
    asked.push(text);
    if (text.includes("broarnas skugga (#1101")) return rows.broLage ?? [];   // broarnas skugga: arkivets halvtimmar (#1101 steg 2)
    if (text.includes("FROM bro_egen_station")) {   // broarna med en station på bron (sql/181)
      if (rows.broEgnaKastar) throw new Error("relation \"bro_egen_station\" does not exist");
      return rows.broEgna ?? [];
    }
    if (text.includes("FROM cameras")) return rows.cameras ?? [];
    if (text.includes("FROM smavagsbrytare")) {   // småvägsröstens brytare (#828), av som standard
      if (rows.smavagKastar) throw new Error("relation \"smavagsbrytare\" does not exist");
      return rows.smavagBrytare ?? [{ pa: false }];
    }
    if (text.includes("FROM smavag_punktfil")) return rows.smavagPunktfil ?? [];
    if (text.includes("JOIN smavag_talar()")) return rows.smavagTalar ?? [];
    if (text.includes("app_brytare_lage()")) {   // #1168: appens brytare, inga tryck som standard
      if (rows.appBrytareKastar) throw new Error("function app_brytare_lage() does not exist");
      return [{ l: rows.appBrytare ?? {} }];
    }
    if (text.includes("kandidat_pa()")) {   // #578: brytaren, på som standard
      if (rows.brytareKastar) throw new Error("relation \"kandidat_brytare\" does not exist");
      return rows.brytare ?? [{ pa: true }];
    }
    if (text.includes("talande_timme()")) {   // bytet (sql/070, #723): den frysta talar om inget annat sägs
      if (rows.bytetFel) throw new Error("function talande_timme() does not exist");
      return (rows.kandidatTimme ?? [{ t: "2026-10-15T08:00:00Z" }]).map((x) => ({ ...x, talare: rows.talare?.[0] ?? "fryst" }));
    }
    if (text.includes("kandidat_timme()")) return rows.kandidatTimme ?? [{ t: "2026-10-15T08:00:00Z" }];   // #576
    if (text.includes("FROM kandidat_regel()") || text.includes("FROM talande_regel()")) return rows.kandidat ?? [];
    if (text.includes("AS radar_mmh")) return rows.radarStation ?? [];   // radarn per station (#459), före weather_latest-frågorna
    if (text.includes("= ANY($1::text[])")) { anyParams.push(params); return rows.regnSegs ?? []; }
    if (text.includes("weather_latest f")) {
      if (rows.borderThrows) throw new Error(`schema "${text.includes("fi.") ? "fi" : "no"}" does not exist`);
      assert.deepEqual(params, [BORDER_M, BORDER_DEG]);
      return text.includes("fi.") ? rows.fi ?? [] : rows.no ?? [];
    }
    if (text.includes("FROM deviations d")) return rows.deviations ?? [];   // olyckorna: vägnumret ur närmaste sträcka (3/11)
    if (text.includes("road_number IS NOT NULL")) {   // kandidatens vägnummer (#739), samma tabell som väglaget
      if (rows.vagarKastar) throw new Error("canceling statement due to statement timeout");
      return rows.segments ?? [];
    }
    if (text.includes("FROM road_conditions")) return rows.segments ?? [];
    if (text.includes("FROM radar_precip")) return rows.radar ?? [];
    if (text.includes("FROM weather_latest") && text.includes("surface_temp_c <= 3")) return rows.wx ?? [];
    if (text.includes("FROM weather_latest")) return rows.allWx ?? [];
    if (text.includes("AnimalPresenceObstruction")) return rows.djur ?? [];   // #318 — före olycksfrågan
    if (text.includes("FROM deviations")) return rows.deviations ?? [];
    if (text.includes("FROM smhi_warnings")) return rows.smhi ?? [];
    if (text.includes("FROM weather_observations") && text.includes("HAVING count(*)")) return rows.karantan ?? [];
    if (text.includes("FROM givarfel_dygn")) return rows.langsam ?? [];
    if (text.includes("FROM weather_observations")) return rows.regnH ?? [];
    if (text.includes("FROM trend_kandidater")) return rows.lutning ?? [];
    throw new Error("okänd fråga: " + text.slice(0, 60));
  };
  return { q, asked, anyParams };
}

const NOW = new Date("2026-11-20T06:30:00Z");

test("#74 format: olyckans gradering är gated på Accident, SMHI/vilt/kamera i motorns vokabulär", async () => {
  const { q, asked } = fakeDb({
    cameras: [{ camera_id: "TV1", road_number: "E4", bearing: "180", lon: 15, lat: 58.02 }],
    segments: [{ segment_id: "S1", condition_code: 2, condition_info: ["Is"], road_number: "E4", g: { coordinates: [[14.99, 58.08], [15.01, 58.08]] } }],
    // pg levererar numeric som STRÄNG — kärnan ska ge tal ut.
    wx: [{ station_id: "W1", surface_temp_c: "-1.2", rain: false, snow: true, precipitation: "snow", lon: 15, lat: 58.05 }],
    deviations: [
      { deviation_id: "D1", message_type: "Olycka", message_type_value: "Accident", road_number: "E4",
        severity_code: "4", end_time: "2026-11-20T08:15:00Z", lon: 15, lat: 58.1 },
      // Vägarbete med severity 4: får ALDRIG graderas — texten säger "olycka" högt (#28).
      { deviation_id: "D2", message_type: "Vägarbete", message_type_value: "Roadworks", road_number: "E4",
        severity_code: "4", end_time: "2026-11-20T08:15:00Z", lon: 15, lat: 58.2 },
    ],
    djur: [{ deviation_id: "A1", message: "Älgar rör sig i vägområdet söder om Älmhult.", end_time: "2026-11-20T08:15:00Z", lon: 14.9, lat: 56.5 },
           { deviation_id: "A2", message: "Lösa kor på vägen.", end_time: "2026-11-20T07:00:00Z", lon: 15.1, lat: 57.0 }],
    smhi: [{ area_id: "25", event_sv: "Snöfall", level_code: "YELLOW", g: { type: "Polygon", coordinates: [] } }],
  });
  const { staticDoc, liveDoc } = await buildSnapshot(q, [], NOW);
  const olycksfragan = asked.find((t) => t.includes("FROM deviations") && !t.includes("AnimalPresenceObstruction"));
  assert.match(olycksfragan!, /message_type_value = 'Accident'/, "#318: ett djur i deviations får aldrig bli en olycka");
  // 3/11: saknas Trafikverkets vägnummer tas det ur närmaste väglagssträcka, men bara inom 25 m (97 % rätt väg i 60 dygns olyckor).
  assert.match(olycksfragan!, /COALESCE\(NULLIF\(d\.road_number, ''\), \(/, "Trafikverkets vägnummer går först");
  assert.match(olycksfragan!, /ST_DWithin\(rc\.geom::geography, .*::geography, 25\)/, "sträckans väg bara inom 25 m");

  assert.equal(liveDoc.generated_at, "2026-11-20T06:30:00.000Z");
  assert.deepEqual(staticDoc.cameras, [{ id: "TV1", lon: 15, lat: 58.02, bearing: 180, road: "E4" }]);
  assert.deepEqual(liveDoc.weather, [{ id: "W1", lon: 15, lat: 58.05, yta: -1.2, fukt: true, regn_h: null, lutning15: null, lutning30: null, lutning60: null,
    bevis: { vata: 0, mangd: null, radar: null } }]);
  assert.deepEqual(liveDoc.deviations[0], { id: "D1", lon: 15, lat: 58.1, typ: "Olycka", road: "E4", sev: 4, slut: "09:15" }); // 08:15Z = 09:15 CET
  assert.deepEqual(liveDoc.deviations[1], { id: "D2", lon: 15, lat: 58.2, typ: "Vägarbete", road: "E4", sev: null, slut: null });
  assert.deepEqual(liveDoc.smhi, [{ id: 25, event: "Snöfall", niva: "YELLOW", geom: { type: "Polygon", coordinates: [] } }]);
  assert.deepEqual(liveDoc.wildlife, [], "#318: polisens länspunkter bort");
  assert.deepEqual(liveDoc.djur, [
    { id: "A1", lon: 14.9, lat: 56.5, art: "älg", slut: "09:15" },
    { id: "A2", lon: 15.1, lat: 57, art: null, slut: "08:00" },
  ]);
  assert.deepEqual(liveDoc.segments[0].code, 2);

  // Och motorn läser det rakt av: exakt de hazards vi förväntar oss.
  const kinds = snapshotToHazards(staticDoc, liveDoc).map((h) => h.kind).sort();
  assert.deepEqual(kinds, ["accident", "accident", "camera", "icing_point", "slippery_segment", "wildlife", "wildlife"]);
});

test("#38 broarna: bara broar med en kall+våt station inom 15 km, med stationens yta", async () => {
  const { q } = fakeDb({
    allWx: [
      { surface_temp_c: "0.5", rain: true, snow: false, precipitation: "rain", lon: 15.0, lat: 58.05 }, // kall + våt
      { surface_temp_c: "-4",  rain: false, snow: false, precipitation: "no", lon: 15.0, lat: 58.30 }, // kall men TORR ⇒ räknas inte
    ],
  });
  const bridges = bridgesFromGeoJSON({ features: [
    { geometry: { coordinates: [15.0, 58.06] }, properties: { id: "B1", road: "E4" } },   // ~1,1 km från den våta
    { geometry: { coordinates: [15.0, 58.31] }, properties: { id: "B2", road: "E45" } },  // ~1 km från den torra, 29 km från den våta
  ] });
  const { liveDoc } = await buildSnapshot(q, bridges, NOW, true);
  assert.deepEqual(liveDoc.bridges, [{ id: "B1", lon: 15, lat: 58.06, road: "E4", yta: 0.5, fukt: true }]);
  // Motorn ser bron som icing_point med bridge-flaggan.
  const bro = snapshotToHazards({ schema: 1, cameras: [] }, liveDoc).find((h) => h.id === "bro:B1");
  assert.equal(bro?.kind, "icing_point");
  assert.equal((bro as any).meta.bridge, true);
});

test("#75 givarvakten sitter i VARJE väderfråga: svensk, gräns (fi/no) och bro", async () => {
  const { q, asked } = fakeDb({ fi: [{ station_id: "FI1", surface_temp_c: "-2", rain: false, snow: false, precipitation: null, lon: 24.1, lat: 65.9 }] });
  const { liveDoc, border } = await buildSnapshot(q, [{ id: "B", lon: 15, lat: 58, road: null }], NOW, true);
  // Kort #203 (A): stationslistan i static.json läser bara id och position — inga mätvärden, alltså ingen väderfråga och ingen
  // givarvakt. Undantaget är namngivet och smalt: läser en fråga mot weather_latest EN ENDA mätkolumn räknas den som väderfråga.
  // Andra undantaget (DECISIONS #459): radarn per station läser stationens position och radarns regn, aldrig stationens mätvärden;
  // radarnivån hamnar bara på väderpunkter som redan klarat givarvakten.
  const positioner = asked.filter((t) => t.includes("weather_latest") && !/surface_temp|air_temp|precipitation|rain|snow/.test(t));
  assert.equal(positioner.length, 2, "stationslistan och radarn per station — positioner, inga mätvärden");
  assert.equal(positioner.filter((t) => t.includes("AS radar_mmh")).length, 1, "det andra undantaget är radarfrågan och ingen annan");
  const wxQueries = asked.filter((t) => t.includes("weather_latest") && !positioner.includes(t));
  assert.equal(wxQueries.length, 4, "svensk + fi + no + bro");
  // Färskheten (DECISIONS #751): svenska stationer och broarnas källor 60 minuter, grannländerna tre timmar (en hämtning i timmen, #83).
  const grans = wxQueries.filter((t) => /\b(fi|no)\.weather_latest/.test(t));
  assert.equal(grans.length, 2, "fi + no");
  for (const t of wxQueries) assert.ok(t.includes(grans.includes(t) ? WX_SANE_GRANS : WX_SANE), "givarvakten saknas i: " + t.slice(0, 80));
  assert.ok(WX_SANE.includes("interval '60 minutes'"), "färskhetskravet för svenska stationer");
  assert.ok(WX_SANE_GRANS.includes("interval '3 hours'"), "grannländernas färskhet");
  assert.ok(WX_SANE.includes("surface_temp_c >= air_temp_c - 12"), "rimlighetskravet");
  // Gränsstationen hamnar bland väderpunkterna, källmärkt i border-räkningen.
  assert.deepEqual(liveDoc.weather.map((w) => w.id), ["FI1"]);
  assert.deepEqual(border, { fi: { reach: 1, cold: 1 }, no: { reach: 0, cold: 0 } });
});

// ── #234 GIVARFELEN SOM SLANK FÖRBI #75 (DECISIONS #298) ────────────────────────────────────
// Ö Ljungby 1106 visade yta +1…+3 °C vid luft +13 °C och regn — ~12 ° fel, precis kring #75:s gräns — och 24 broar på
// E4 fick frysrisk. Två tillägg, och talet 12 står orört: RADVAKTEN (varm luft + stort gap = givarfel) och KARANTÄNEN
// (en station som nyligen brutit grovt mot #75 får inte tala). SQL:en bevisas mot riktig PostGIS i integration.test.ts.
test("#234 radvakten sitter i WX_SANE, bredvid #75 — och släpper rader utan lufttemperatur", () => {
  assert.equal(GIVARFEL_LUFT_MIN_C, 10, "DECISIONS #298: bara varm luft — blixthalkan (luft under +10) får tala");
  assert.equal(GIVARFEL_GAP_C, 8);
  assert.ok(WX_SANE.includes("surface_temp_c >= air_temp_c - 12"), "#75 står kvar, orörd");
  assert.ok(WX_SANE.includes("(air_temp_c IS NULL OR air_temp_c < 10 OR air_temp_c - surface_temp_c < 8)"),
    "radvakten, nollsäker: okänd luft fäller aldrig (samma nollpolitik som #75)");
});

test("#234 karantänen: en station med brott mot #75 tystas — som väderpunkt OCH som broarnas källa", async () => {
  const { q, asked } = fakeDb({
    wx: [
      { station_id: "FRISK", surface_temp_c: "0.5", rain: true, snow: false, precipitation: "rain", lon: 15.0, lat: 58.05 },
      { station_id: "TRASIG", surface_temp_c: "0.2", rain: true, snow: false, precipitation: "rain", lon: 13.0, lat: 56.18 },
    ],
    allWx: [
      { station_id: "FRISK", surface_temp_c: "0.5", rain: true, snow: false, precipitation: "rain", lon: 15.0, lat: 58.05 },
      { station_id: "TRASIG", surface_temp_c: "0.2", rain: true, snow: false, precipitation: "rain", lon: 13.0, lat: 56.18 },
    ],
    karantan: [{ station_id: "TRASIG" }],
  });
  const bridges = bridgesFromGeoJSON({ features: [
    { geometry: { coordinates: [15.0, 58.06] }, properties: { id: "B-FRISK", road: "E4" } },
    { geometry: { coordinates: [13.0, 56.19] }, properties: { id: "B-TRASIG", road: "E4" } },   // ~1 km från den trasiga
  ] });
  const { liveDoc, notes } = await buildSnapshot(q, bridges, NOW, true);
  assert.deepEqual(liveDoc.weather.map((w) => w.id), ["FRISK"]);
  assert.deepEqual(liveDoc.bridges.map((b) => b.id), ["B-FRISK"], "bron vid den trasiga givaren får ingen frysrisk");
  assert.ok(notes.some((n) => n.startsWith("karantän:") && n.includes("TRASIG")), "vem som tystats ska stå i noterna");
  const f = asked.find((t) => t.includes("HAVING count(*)"))!;
  assert.ok(f.includes(`interval '${KARANTAN_DYGN} days'`) && f.includes(`HAVING count(*) >= ${KARANTAN_BROTT}`));
  assert.ok(f.includes("surface_temp_c < air_temp_c - 12"), "brottet ÄR #75:s gräns — inget nytt tal");
});

test("#234 gränsstationer rörs inte av karantänen — id:n kan krocka mellan länderna", async () => {
  const { q } = fakeDb({
    fi: [{ station_id: "1106", surface_temp_c: "-2", rain: false, snow: false, precipitation: null, lon: 24.1, lat: 65.9 }],
    karantan: [{ station_id: "1106" }],
  });
  const { liveDoc } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.weather.map((w) => w.id), ["1106"], "den finska 1106 är inte Ö Ljungby");
});

test("#234 en oläsbar historik fäller inte snapshoten — ingen karantän, och det noteras", async () => {
  const q: Q = async (text) => {
    if (text.includes("HAVING count(*)")) throw new Error("saknas");
    if (text.includes("FROM weather_latest") && text.includes("surface_temp_c <= 3"))
      return [{ station_id: "W1", surface_temp_c: "-1", rain: true, snow: false, precipitation: "rain", lon: 15, lat: 58 }];
    return [];
  };
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.weather.map((w) => w.id), ["W1"]);
  assert.ok(notes.some((n) => n.startsWith("karantän:") && n.includes("ej läsbar")));
});

test("#75 fukt: \"no\" och \"Dry\" är torrt — bara regn, snö eller en våt klass ger fukt", async () => {
  const { q } = fakeDb({ wx: [
    { station_id: "TORR",   surface_temp_c: "-3", rain: false, snow: false, precipitation: "no",   lon: 15, lat: 58 },
    { station_id: "DRY",    surface_temp_c: "-3", rain: false, snow: false, precipitation: "Dry",  lon: 15, lat: 58 },
    { station_id: "TOM",    surface_temp_c: "-3", rain: false, snow: false, precipitation: null,   lon: 15, lat: 58 },
    { station_id: "REGN",   surface_temp_c: "-3", rain: false, snow: false, precipitation: "rain", lon: 15, lat: 58 },
    { station_id: "FLAGGA", surface_temp_c: "-3", rain: true,  snow: false, precipitation: "no",   lon: 15, lat: 58 },
    { station_id: "OKAND",  surface_temp_c: "-3", rain: false, snow: false, precipitation: "sleet", lon: 15, lat: 58 },
  ] });
  const { liveDoc } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(Object.fromEntries(liveDoc.weather.map((w) => [w.id, w.fukt])),
    { TORR: false, DRY: false, TOM: false, REGN: true, FLAGGA: true, OKAND: true });
});

test("#741 weather_oldest_at: den äldsta mättiden bland de publicerade svenska stationerna, null utan tider", async () => {
  const { q } = fakeDb({ wx: [
    { station_id: "NY",     surface_temp_c: "-1", rain: false, snow: true, precipitation: "snow", sample_time: "2026-11-20T06:20:00Z", lon: 15, lat: 58 },
    { station_id: "GAMMAL", surface_temp_c: "-2", rain: false, snow: true, precipitation: "snow", sample_time: new Date("2026-11-20T06:05:00Z"), lon: 15.1, lat: 58 },
    { station_id: "UTAN",   surface_temp_c: "-2", rain: false, snow: true, precipitation: "snow", sample_time: null, lon: 15.2, lat: 58 },
  ] });
  assert.equal((await buildSnapshot(q, [], NOW)).liveDoc.weather_oldest_at, "2026-11-20T06:05:00.000Z");
  const { q: utan } = fakeDb({ wx: [{ station_id: "UTAN", surface_temp_c: "-2", rain: false, snow: true, precipitation: "snow", lon: 15, lat: 58 }] });
  assert.equal((await buildSnapshot(utan, [], NOW)).liveDoc.weather_oldest_at, null);
});

test("#49 saknat grannschema fäller inte snapshoten — noteras och hoppas", async () => {
  const { q } = fakeDb({ borderThrows: [true], wx: [{ station_id: "W1", surface_temp_c: "-1", rain: true, snow: false, precipitation: "rain", lon: 15, lat: 58 }] });
  const { liveDoc, notes, border } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.weather.map((w) => w.id), ["W1"]);
  assert.deepEqual(border, {});
  assert.equal(notes.length, 2);
  assert.match(notes[0], /^gräns-wx: fi-schemat ej läsbart/);
});

test("manifest.json: sha256 och bytes stämmer med filerna apparna verifierar", async () => {
  const files = { static: JSON.stringify({ schema: 1, cameras: Array.from({ length: 50 }, (_, i) => ({ id: `TV${i}`, lon: 15 + i / 100, lat: 58, bearing: 180, road: "E4" })) }), live: JSON.stringify({ schema: 1, generated_at: "x", segments: [], weather: [], deviations: [], smhi: [], wildlife: [], bridges: [], pad: "å".repeat(2000) }) };
  const m = await manifestFor("2026-11-20T06:30:00.000Z", files);
  assert.equal(m.schema, 1);
  assert.equal(m.generated_at, "2026-11-20T06:30:00.000Z");
  for (const name of ["static", "live"] as const) {
    const f = m.files[name];
    assert.equal(f.path, `app/v1/${name}.json`);
    assert.equal(f.sha256, createHash("sha256").update(files[name]).digest("hex"));
    assert.equal(f.bytes, Buffer.byteLength(files[name]));
    assert.ok(f.gz_bytes > 0 && f.gz_bytes < f.bytes, `gzip krymper ${name}`);
  }
});

// ── RADARN I SNAPSHOTEN (kort #81 steg C, DECISIONS #153–#156) ───────────────────────────
// Tre saker prövas, och den tredje är den som betyder något: att frånvaro av radar blir NULL
// och inte noll. radar_precip skrivs bara vid eko ≥ 0,1 mm/h inom täckning, så en saknad rad
// kan betyda torrt ELLER utanför täckning — och en nolla hade påstått det första.
test("radarn skrivs om till stationens skala: divideras med 0,65, aldrig multipliceras", async () => {
  const { q } = fakeDb({
    segments: [{ segment_id: "S1", condition_code: 3, condition_info: ["Is"], road_number: "E4",
                 g: { coordinates: [[15, 60], [15.1, 60.1]] } }],
    radar: [{ segment_id: "S1", rate_mean_mmh: "2.0" }],
  });
  const { liveDoc } = await buildSnapshot(q, [], NOW);
  // 2,0 råradar ⇒ 2,0 / 0,65 ≈ 3,1 i stationens skala. Multiplikation hade gett 1,3.
  assert.equal(liveDoc.segments[0].regn, 3.1);
  assert.notEqual(liveDoc.segments[0].regn, 1.3, "faktorn får inte multipliceras — då halveras värdet");
});

test("ett segment utan radarrad får null, ALDRIG noll", async () => {
  const { q } = fakeDb({
    segments: [{ segment_id: "S1", condition_code: 3, condition_info: ["Is"], road_number: null,
                 g: { coordinates: [[15, 60], [15.1, 60.1]] } }],
    radar: [],
  });
  const { liveDoc } = await buildSnapshot(q, [], NOW);
  assert.equal(liveDoc.segments[0].regn, null);
  assert.notEqual(liveDoc.segments[0].regn, 0, "noll vore ett påstående om torrhet vi inte mätt");
});

test("bara det segment radarn sett får ett värde", async () => {
  const { q } = fakeDb({
    segments: [
      { segment_id: "S1", condition_code: 3, condition_info: ["Is"], road_number: null, g: { coordinates: [[15, 60], [15.1, 60.1]] } },
      { segment_id: "S2", condition_code: 4, condition_info: ["Snö"], road_number: null, g: { coordinates: [[16, 61], [16.1, 61.1]] } },
    ],
    radar: [{ segment_id: "S2", rate_mean_mmh: "0.65" }],
  });
  const { liveDoc } = await buildSnapshot(q, [], NOW);
  assert.equal(liveDoc.segments[0].regn, null);
  assert.equal(liveDoc.segments[1].regn, 1);   // 0,65 / 0,65 = 1,0 exakt
});

test("giltighetsfönstret står i frågan — radarn är tyst när den är för gammal", async () => {
  const { q, asked } = fakeDb({ radar: [] });
  await buildSnapshot(q, [], NOW);
  const f = asked.find((t) => t.includes("FROM radar_precip"));
  assert.ok(f, "radarfrågan ska ställas");
  assert.match(f!, /70 minutes/, "#81 regel 7: äldre än 70 min är radarn tyst");
  assert.match(f!, /rate_mean_mmh/, "faktorn är mätt på rate_mean — rate_max är spärrat (#134)");
  assert.ok(!f!.includes("rate_max"), "rate_max får inte användas här");
});

test("en otillgänglig radartabell fäller INTE snapshoten — men den noteras", async () => {
  // publicera bygger snapshoten för alla fem varningsslag. Att döda halka, is, olyckor, vilt och
  // kameror för att ett valfritt fält saknas vore oproportionerligt. Men tystnad vore värre:
  // en fail-soft-gren utan spår är ett tyst ALDRIG.
  const rows: any = {
    segments: [{ segment_id: "S1", condition_code: 3, condition_info: ["Is"], road_number: null,
                 g: { coordinates: [[15, 60], [15.1, 60.1]] } }],
  };
  const q: Q = async (text) => {
    if (text.includes("FROM radar_precip")) throw new Error('relation "radar_precip" does not exist');
    if (text.includes("FROM road_conditions")) return rows.segments;
    return [];
  };
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.equal(liveDoc.segments.length, 1, "snapshoten byggs ändå");
  assert.equal(liveDoc.segments[0].regn, null);
  assert.ok(notes.some((n) => n.includes("radar_precip ej läsbar")), "felet ska stå i noterna, inte försvinna");
});

// ── REGNSEGMENTEN (kort #154, bedömning v3 N2, DECISIONS #187) ──────────────────────────────
// Radarns regn nådde bara halkklassade segment. Normalklassade segment med råradar ≥ utlösaren får
// nu en EGEN nyckel — aldrig `segments`, för varje rad där blir en varning i tre portar.
test("#154 regnsegmenten: normalklassat segment över utlösaren hamnar i rain_segments, inte i segments", async () => {
  const { q, anyParams } = fakeDb({
    segments: [{ segment_id: "S1", condition_code: 3, condition_info: ["Is"], road_number: "E4", g: { coordinates: [[15, 60], [15.1, 60.1]] } }],
    radar: [
      { segment_id: "S1", rate_mean_mmh: "2.0" },   // halkklassat: får regn i segments, aldrig dubbelt
      { segment_id: "S2", rate_mean_mmh: "2.5" },   // normalklassat över 2,0 ⇒ regnsegment
      { segment_id: "S3", rate_mean_mmh: "1.9" },   // under utlösaren ⇒ frågas aldrig efter
    ],
    regnSegs: [{ segment_id: "S2", condition_code: 1, condition_info: [], road_number: "E18", g: { coordinates: [[16, 59], [16.1, 59.1]] } }],
  });
  const { staticDoc, liveDoc } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(anyParams, [[["S2"]]], "bara S2 frågas efter: S1 finns redan, S3 ligger under 2,0");
  assert.deepEqual(liveDoc.rain_segments, [{ id: "S2", line: [[16, 59], [16.1, 59.1]], code: 1, info: [], road: "E18", regn: 3.8 }]);
  assert.deepEqual(liveDoc.segments.map((s) => s.id), ["S1"], "väglagsfrågan är orörd");
  assert.equal(liveDoc.segments[0].regn, 3.1);
  // Motorn ser fortfarande EN slippery_segment — nyckeln når ingen port.
  const seg = snapshotToHazards(staticDoc, liveDoc).filter((h) => h.kind === "slippery_segment");
  assert.deepEqual(seg.map((h) => h.id), ["seg:S1"]);
});

test("#154 utan råradar över utlösaren ställs ingen geometrifråga och rain_segments är tom", async () => {
  const { q, anyParams } = fakeDb({ radar: [{ segment_id: "S9", rate_mean_mmh: "1.99" }] });
  const { liveDoc } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.rain_segments, []);
  assert.equal(anyParams.length, 0);
  assert.equal(REGN_UTLOSARE_MMH, 2.0, "DECISIONS #155/#156: utlösaren är 2,0 mm/h råradar");
});

test("#154 en fallen geometrifråga fäller inte snapshoten — rain_segments tom och noterad", async () => {
  const q: Q = async (text) => {
    if (text.includes("= ANY($1::text[])")) throw new Error("boom");
    if (text.includes("FROM radar_precip")) return [{ segment_id: "S2", rate_mean_mmh: "3" }];
    return [];
  };
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.rain_segments, []);
  assert.ok(notes.some((n) => n.startsWith("regnsegment:")), "felet ska stå i noterna");
});

// ── KANDIDATENS NYCKEL (kort #343, NIVA2-LIVE steg 6, DECISIONS #576) ─────────────────────────
// Regeln bor i databasen (kandidat_regel); publiceringen tar utfallet `varnar` och inget annat, i en egen nyckel.
test("#576 kandidaten: regelns varnande punkter blir en rad per sträcka i en egen nyckel — motorn får bara kandidatens faror till (#577)", async () => {
  const T = new Date("2026-10-15T08:00:00Z");
  const { q, asked } = fakeDb({
    segments: [{ segment_id: "S1", condition_code: 3, condition_info: ["Is"], road_number: "E4", g: { coordinates: [[15, 60], [15.1, 60.1]] } }],
    kandidatTimme: [{ t: T }],
    kandidat: [
      { segment_id: "S1", lon: 20.123456, lat: 67.654321, tid: T },
      { segment_id: "S1", lon: 20.2, lat: 67.7, tid: T },
      { segment_id: "S7", lon: 21, lat: 66.5, tid: "2026-10-15T08:00:00.000Z" },
    ],
  });
  const { staticDoc, liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.kandidat, [
    { id: "S1", tid: "2026-10-15T08:00:00.000Z", punkter: [[20.12346, 67.65432], [20.2, 67.7]], vag: "E4" },
    { id: "S7", tid: "2026-10-15T08:00:00.000Z", punkter: [[21, 66.5]], vag: null },
  ], "vägnumret ur road_conditions (#739); null där sträckan inte har något");
  assert.match(asked.find((t) => t.includes("FROM talande_regel()"))!, /WHERE utfall = 'varnar' ORDER BY segment_id, punkt/,
    "bara utfallet varnar — inga egna tal i publiceringen");
  assert.ok(!notes.some((n) => n.startsWith("kandidat:")));
  assert.deepEqual(liveDoc.segments.map((s) => s.id), ["S1"], "väglaget är orört");
  // LÄGG TILL, ERSÄTT ALDRIG: sedan steg 10 (#577) läser motorn nyckeln, men den lägger bara till kandidatens faror — en per
  // sträcka — och alla andra faror är desamma som utan den.
  const med = snapshotToHazards(staticDoc, liveDoc), utan = snapshotToHazards(staticDoc, { ...liveDoc, kandidat: [] });
  assert.deepEqual(med.filter((h) => h.kind !== "kandidat"), utan);
  assert.deepEqual(med.filter((h) => h.kind === "kandidat"), [
    { id: "kand:S1", kind: "kandidat", points: [[20.12346, 67.65432], [20.2, 67.7]], segmentHazardId: "seg:S1" },
    { id: "kand:S7", kind: "kandidat", points: [[21, 66.5]], segmentHazardId: "seg:S7" },
  ]);
});

test("#576 tiger regeln är kandidat tom och noterad, och regeln frågas inte", async () => {
  const { q, asked } = fakeDb({ kandidatTimme: [{ t: null }], kandidat: [{ segment_id: "S1", lon: 20, lat: 67, tid: "2026-10-15T05:00:00Z" }] });
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.kandidat, []);
  assert.ok(!asked.some((t) => t.includes("kandidat_regel")));
  assert.ok(notes.some((n) => n.startsWith("kandidat: regeln tiger")), "en tyst timme ska inte se ut som en timme utan varningar");
});

test("#576 en fallen regelfråga fäller inte snapshoten — kandidat tom och noterad", async () => {
  const q: Q = async (text) => {
    if (text.includes("kandidat_pa()")) return [{ pa: true }];
    if (text.includes("kandidat_timme()")) return [{ t: "2026-10-15T08:00:00Z" }];
    if (text.includes("kandidat_regel()")) throw new Error("permission denied for function kandidat_regel");
    return [];
  };
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.kandidat, []);
  assert.ok(notes.some((n) => n.startsWith("kandidat: regeln ej läsbar")), "felet ska stå i noterna");
});

// ── BRYTAREN (NIVA2-LIVE steg 13, DECISIONS #562 punkt 5, #578) ─────────────────────────────────────────────────────────
test("#578 brytaren av: nyckeln kandidat saknas helt — inte tom — regeln frågas inte, och noten säger det", async () => {
  const { q, asked } = fakeDb({ brytare: [{ pa: false }], kandidat: [{ segment_id: "S1", lon: 20, lat: 67, tid: "2026-10-15T08:00:00Z" }] });
  const { staticDoc, liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.ok(!("kandidat" in liveDoc), "avstängd = nyckeln borta ur lägesfilen (#562 punkt 5)");
  assert.ok(!asked.some((t) => t.includes("kandidat_regel") || t.includes("kandidat_timme")));
  assert.ok(notes.some((n) => n.startsWith("kandidat: avstängd med brytaren")));
  assert.ok(!snapshotToHazards(staticDoc, liveDoc).some((h) => h.kind === "kandidat"), "motorn får ingen kandidat");
  assert.ok(Array.isArray(liveDoc.segments) && Array.isArray(liveDoc.rain_segments), "resten av publiceringen står kvar");
});

test("#578 brytaren oläsbar: nyckeln utelämnas — tyst är det säkra hållet — och felet står i noten", async () => {
  const { q } = fakeDb({ brytareKastar: true, kandidat: [{ segment_id: "S1", lon: 20, lat: 67, tid: "2026-10-15T08:00:00Z" }] });
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.ok(!("kandidat" in liveDoc));
  assert.ok(notes.some((n) => n.startsWith("kandidat: brytaren ej läsbar")));
});

test("#578 brytaren på: nyckeln finns som förut", async () => {
  const { q } = fakeDb({ brytare: [{ pa: true }], kandidat: [{ segment_id: "S1", lon: 20, lat: 67, tid: "2026-10-15T08:00:00Z" }] });
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.kandidat, [{ id: "S1", tid: "2026-10-15T08:00:00.000Z", punkter: [[20, 67]], vag: null }]);
  assert.ok(!notes.some((n) => n.startsWith("kandidat:")));
});

test("#739 en fallen fråga om vägnumren tystar inte kandidaten — vag blir null och noten säger det", async () => {
  const { q } = fakeDb({
    vagarKastar: true,
    segments: [{ segment_id: "S1", condition_code: 3, condition_info: ["Is"], road_number: "E4", g: { coordinates: [[15, 60], [15.1, 60.1]] } }],
    kandidat: [{ segment_id: "S1", lon: 20, lat: 67, tid: "2026-10-15T08:00:00Z" }],
  });
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.kandidat, [{ id: "S1", tid: "2026-10-15T08:00:00.000Z", punkter: [[20, 67]], vag: null }]);
  assert.ok(notes.some((n) => n.startsWith("kandidat: vägnumren ej läsbara")));
  assert.ok(!notes.some((n) => n.startsWith("kandidat: regeln")), "regeln och nyckeln står kvar");
});

// ── F1: SKATTARENS RÅA INDATA (kort #187, bedömning v3 N4, DECISIONS #188) ─────────────────
test("#187 regn_h och lutning läggs bredvid fukt — null när fönstret är tomt, aldrig noll", async () => {
  const { q, asked } = fakeDb({
    wx: [
      { station_id: "W1", surface_temp_c: "1.0", rain: false, snow: false, precipitation: "no", lon: 15, lat: 58 },
      { station_id: "W2", surface_temp_c: "0.5", rain: false, snow: false, precipitation: "no", lon: 16, lat: 59 },
    ],
    regnH: [{ station_id: "W1", regn_h: "3.49" }],                                            // pg: numeric som sträng
    lutning: [{ station_id: "W1", lutning15_c: "0.4", lutning30_c: null, lutning60_c: "1.2" }],
  });
  const { liveDoc } = await buildSnapshot(q, [], NOW);
  const [w1, w2] = liveDoc.weather;
  assert.deepEqual(w1, { id: "W1", lon: 15, lat: 58, yta: 1, fukt: false, regn_h: 3.5, lutning15: 0.4, lutning30: null, lutning60: 1.2,
    bevis: { vata: 1, mangd: null, radar: null } });
  assert.deepEqual(w2, { id: "W2", lon: 16, lat: 59, yta: 0.5, fukt: false, regn_h: null, lutning15: null, lutning30: null, lutning60: null,
    bevis: { vata: 0, mangd: null, radar: null } });
  const rh = asked.find((t) => t.includes("FROM weather_observations") && !t.includes("HAVING count(*)"))!;   // inte karantänfrågan (#234)
  assert.match(rh, /rain_sum_mm > 0/); assert.match(rh, /48 hours/);
  const tk = asked.find((t) => t.includes("FROM trend_kandidater"))!;
  assert.match(tk, /60 minutes/); assert.match(tk, /DISTINCT ON \(station_id\)/);
  // S3 (DECISIONS #524): motorn läser regn_h och lutning30 — inget annat av det nya (lutning15/60 och beviset står utanför).
  const wx = snapshotToHazards({ schema: 1, cameras: [] }, liveDoc).find((h) => h.id === "wx:W1") as any;
  assert.deepEqual(wx.meta, { surfaceTempC: 1, moisture: false, rainH: 3.5, fall30C: null });
});

test("#187 otillgängliga arkiv fäller inte snapshoten — regn_h/lutning blir null och noteras", async () => {
  const q: Q = async (text) => {
    if (text.includes("FROM weather_observations") || text.includes("FROM trend_kandidater")) throw new Error("saknas");
    if (text.includes("FROM weather_latest") && text.includes("surface_temp_c <= 3"))
      return [{ station_id: "W1", surface_temp_c: "-1", rain: true, snow: false, precipitation: "rain", lon: 15, lat: 58 }];
    return [];
  };
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.equal(liveDoc.weather[0].regn_h, null);
  assert.equal(liveDoc.weather[0].lutning60, null);
  assert.ok(notes.some((n) => n.startsWith("regn_h:")) && notes.some((n) => n.startsWith("lutning:")), "båda felen ska stå i noterna");
});

test("#234 fragmenten för mätningarna (DECISIONS #299): radvakten är WX_SANE:s, karantänen räknas från radens egen tid", () => {
  assert.ok(WX_SANE.endsWith(` AND ${RADVAKT_SQL}`), "driften och mätningarna bär SAMMA radvakt — en sträng, inte två");
  assert.equal(RADVAKT_SQL, `(air_temp_c IS NULL OR air_temp_c < ${GIVARFEL_LUFT_MIN_C} OR air_temp_c - surface_temp_c < ${GIVARFEL_GAP_C})`);
  const k = karantanSql("w");
  assert.ok(k.startsWith(`${brottSql("w")} < ${KARANTAN_BROTT}`), "karantänen = brotten under gränsen");
  assert.ok(k.includes("k.station_id = w.station_id") && k.includes("k.sample_time <= w.sample_time"), "radens egen station och tid");
  assert.ok(k.includes(`w.sample_time - interval '${KARANTAN_DYGN} days'`), "fönstret räknas bakåt från raden, inte från nu");
  assert.ok(k.includes("k.surface_temp_c < k.air_temp_c - 12"), "brottet ÄR #75:s gräns — inget nytt tal");
  assert.ok(karantanSql("r", "fi.weather_observations").includes("FROM fi.weather_observations k WHERE k.station_id = r.station_id"), "det finska arkivet");
});

test("#236 den långsamma vakten: en station med ett färskt dygn i felet tystas — väderpunkt och bro — utan att regeln står här", async () => {
  const { q, asked } = fakeDb({
    wx: [
      { station_id: "FRISK", surface_temp_c: "0.5", rain: true, snow: false, precipitation: "rain", lon: 15.0, lat: 58.05 },
      { station_id: "LJUNGBY", surface_temp_c: "-1.0", rain: true, snow: false, precipitation: "rain", lon: 13.0, lat: 56.18 },
    ],
    allWx: [
      { station_id: "FRISK", surface_temp_c: "0.5", rain: true, snow: false, precipitation: "rain", lon: 15.0, lat: 58.05 },
      { station_id: "LJUNGBY", surface_temp_c: "-1.0", rain: true, snow: false, precipitation: "rain", lon: 13.0, lat: 56.18 },
    ],
    langsam: [{ station_id: "LJUNGBY" }],
  });
  const bridges = bridgesFromGeoJSON({ features: [
    { geometry: { coordinates: [15.0, 58.06] }, properties: { id: "B-FRISK", road: "E4" } },
    { geometry: { coordinates: [13.0, 56.19] }, properties: { id: "B-LJUNGBY", road: "E4" } },
  ] });
  const { liveDoc, notes } = await buildSnapshot(q, bridges, NOW, true);
  assert.deepEqual(liveDoc.weather.map((w) => w.id), ["FRISK"], "gap under 12 och sval luft: bara den långsamma vakten tar den");
  assert.deepEqual(liveDoc.bridges.map((b) => b.id), ["B-FRISK"], "broarna vid den trasiga givaren får ingen frysrisk");
  assert.ok(notes.some((n) => n.startsWith("långsam vakt:") && n.includes("LJUNGBY")), "vem som tystats ska stå i noterna");
  const f = asked.find((t) => t.includes("FROM givarfel_dygn"))!;
  assert.ok(f.includes(`senast > now() - interval '${LANGSAM_FRIST_H} hours'`), "snapshoten läser tabellen med fristen");
  assert.ok(!f.includes(">= 6") && !f.includes("0.9"), "regeln själv står i sql/030, inte här");
});

test("#236 en oläsbar givarfel_dygn fäller inte snapshoten — stationen talar, och det noteras", async () => {
  const q: Q = async (text) => {
    if (text.includes("FROM givarfel_dygn")) throw new Error("finns inte");
    if (text.includes("FROM weather_latest") && text.includes("surface_temp_c <= 3"))
      return [{ station_id: "W1", surface_temp_c: "-1", rain: true, snow: false, precipitation: "rain", lon: 15, lat: 58 }];
    return [];
  };
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(liveDoc.weather.map((w) => w.id), ["W1"]);
  assert.ok(notes.some((n) => n.startsWith("långsam vakt:") && n.includes("ej läsbar")));
});

test("#236 fragmenten: karantanSql bär dygnsflaggan för det svenska arkivet, inte för det finska", () => {
  assert.equal(LANGSAM_FRIST_H, 3);
  const g = givarfelSql("w");
  assert.ok(g.startsWith("EXISTS (SELECT 1 FROM givarfel_dygn g WHERE g.station_id = w.station_id") && g.includes("(w.sample_time AT TIME ZONE 'UTC')::date"));
  assert.ok(karantanSql("w").endsWith(` AND NOT ${g}`), "det svenska arkivet: karantänen OCH dygnet i felet");
  assert.ok(!karantanSql("w", "fi.weather_observations").includes("givarfel_dygn"), "det finska arkivet: id:n kan krocka, tabellen gäller inte där");
});

test("grannländernas snapshot byggs i Supabase (kort #238): väder ≤ 3 °C eller snö, bara olyckor, samma form som Sverige", async () => {
  const asked: string[] = [];
  const q: Q = async (text) => {
    asked.push(text);
    if (text.includes("weather_latest")) return [{ station_id: "N1", surface_temp_c: "-1.5", rain: true, snow: false, lon: 10.5, lat: 60.1 }];
    if (text.includes("deviations")) return [{ deviation_id: "NO:1", message_type: "Olycka", message_type_value: "Accident", road_number: "E6", severity_code: 4, lon: 10.6, lat: 60.2 }];
    return [];
  };
  const { staticDoc, liveDoc } = await buildGrannSnapshot(q, "no", new Date("2026-09-22T10:00:00Z"));
  assert.deepEqual(staticDoc, { schema: 1, cameras: [] });
  assert.equal(liveDoc.generated_at, "2026-09-22T10:00:00.000Z");
  assert.deepEqual(liveDoc.weather, [{ id: "N1", lon: 10.5, lat: 60.1, yta: -1.5, fukt: true }]);
  assert.deepEqual(liveDoc.deviations, [{ id: "NO:1", lon: 10.6, lat: 60.2, typ: "Olycka", road: "E6", sev: 4, slut: null }]);
  assert.deepEqual(liveDoc.segments, []); assert.deepEqual(liveDoc.smhi, []); assert.deepEqual(liveDoc.wildlife, []);
  assert.ok(asked.some((s) => s.includes("FROM no.weather_latest") && s.includes("surface_temp_c <= 3 OR snow")), "landets schema, snapshotens tröskel");
  assert.ok(asked.some((s) => s.includes("FROM no.deviations") && s.includes("message_type_value = 'Accident'")), "rösten säger olycka bara om det ÄR en (#32)");
  assert.deepEqual([...GRANNAR], ["fi", "no", "dk"]);
  const m = await manifestFor(liveDoc.generated_at, { static: JSON.stringify(staticDoc), live: JSON.stringify(liveDoc) }, "app/no/v1");
  assert.equal(m.files.live.path, "app/no/v1/live.json");
  assert.equal((await manifestFor("x", { static: "{}", live: "{}" })).files.static.path, "app/v1/static.json", "Sveriges manifest oförändrat");
});

test("#156 snapshotens halkfilter är ett superset av motorns halkord: allt motorn kan varna för når telefonen", () => {
  const motor = readFileSync(new URL("../engine/src/engine.ts", import.meta.url), "utf8");
  const snap = readFileSync(new URL("../publish/snapshot-core.ts", import.meta.url), "utf8");
  const info = motor.match(/const SLIPPERY_INFO = \/\(\?<!\[a-zåäö\]\)\(([^)]+)\)\/i/)?.[1].split("|");
  const stam = motor.match(/const SLIPPERY_STAM = \/\(([^)]+)\)\/i/)?.[1].split("|");
  const m = snap.match(/i ~\* '\(\^\|\[\^a-zåäö\]\)\(([^)]+)\)\|([^']+)'/);
  assert.ok(info && stam && m, "formerna har ändrats — provet måste läsa om dem, inte tystna");
  const ord = m[1].split("|"), stammar = m[2].split("|");
  for (const w of info) assert.ok(ord.includes(w), `motorns ord "${w}" saknas i snapshotens filter — ett sådant segment med kod 1 når aldrig motorn`);
  for (const s of stam) assert.ok(stammar.includes(s), `motorns stam "${s}" saknas i snapshotens filter`);
});

// Kort #245 (DECISIONS #342): bevisbäraren. Nivåerna ur skattaren (S2), bredvid fukt; motorns adapter ser samma hazard.
test("#245 bevisbäraren: väta och mängd ur skattaren bredvid fukt, radarn i sitt eget fält, adaptern orörd", async () => {
  const { q, asked } = fakeDb({
    wx: [
      { station_id: "B1", surface_temp_c: "0.4", rain: true, snow: false, precipitation: "rain", lon: 15, lat: 58 },
      { station_id: "B2", surface_temp_c: "2.0", rain: false, snow: false, precipitation: "no", lon: 16, lat: 59 },
      { station_id: "B3", surface_temp_c: "1.5", rain: false, snow: false, precipitation: "no", lon: 17, lat: 60 },
      { station_id: "B4", surface_temp_c: "1.0", rain: false, snow: false, precipitation: "no", lon: 18, lat: 61 },
    ],
    regnH: [{ station_id: "B1", regn_h: "0.4", mm: "0.3" }, { station_id: "B2", regn_h: "2.9", mm: "0.1" }],
    // Radarn per station (#459): pg ger numeric som sträng. B3 har radar men inget stationsregn.
    radarStation: [{ station_id: "B1", radar_mmh: "0.6" }, { station_id: "B2", radar_mmh: "2.4" }, { station_id: "B3", radar_mmh: "0.1" }],
  });
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  const by = Object.fromEntries(liveDoc.weather.map((w: any) => [w.id, w]));
  assert.deepEqual(by.B1.bevis, { vata: 4, mangd: 2, radar: 2 }, "regn för 0,4 h sedan, 0,3 mm; radar 0,6 klarar 0,1 och 0,5");
  assert.deepEqual(by.B2.bevis, { vata: 2, mangd: 1, radar: 3 }, "regn för 2,9 h sedan, 0,1 mm; radar 2,4 klarar alla tre");
  assert.deepEqual(by.B3.bevis, { vata: 0, mangd: null, radar: 1 },
    "radarn ensam höjer INTE vätan — försprångets A2 räknar bara stationen (TROSKLAR-FORSPRANG §7)");
  assert.deepEqual(by.B4.bevis, { vata: 0, mangd: null, radar: null }, "ingen radarrad: null, aldrig noll — frånvaro är inte torrt");
  assert.ok(!notes.some((n) => n.startsWith("radar per station")));
  const f = asked.find((t) => t.includes("AS radar_mmh"))!;
  assert.match(f, /5 \* 1000\)/, "kopplingen station–väg är 5 km (#225)");
  assert.match(f, /interval '4 hours'/, "fönstret är svepets längsta N, samma som vätan");
  assert.match(f, /rate_mean_mmh/);
  assert.ok(!f.includes("rate_max"), "rate_max är spärrat (#134)");
  assert.equal(by.B1.fukt, true, "fukt orört — lägg till, ersätt aldrig");
  const hz = snapshotToHazards({ schema: 1, cameras: [] }, liveDoc).find((h) => h.id === "wx:B1") as any;
  assert.deepEqual(hz.meta, { surfaceTempC: 0.4, moisture: true, rainH: 0.4, fall30C: null },
    "motorns adapter läser inte bevis — bara regn_h och lutning30 sedan S3 (#524)");
});

// ── BYTET (FORREGISTRERING-2026-27 §12, sql/070, DECISIONS #723) ─────────────────────────────────────────────
test("#723 bytet: beslutet säger ny och den nyas timme är färsk — den nyas regel publiceras, och noten säger det", async () => {
  const { q, asked } = fakeDb({ talare: ["ny"], kandidat: [{ segment_id: "S1", lon: 20, lat: 67, tid: "2026-10-15T08:00:00Z" }] });
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.equal(liveDoc.kandidat?.length, 1);
  assert.ok(asked.some((t) => t.includes("FROM talande_regel()")) && !asked.some((t) => t.includes("FROM kandidat_regel()")));
  assert.ok(notes.some((n) => n.startsWith("kandidat: den nya kandidaten talar")));
});

test("#723 bytet går inte att läsa (före migrationen): den frysta talar som förut, och noten säger det", async () => {
  const { q, asked } = fakeDb({ bytetFel: [true], kandidat: [{ segment_id: "S1", lon: 20, lat: 67, tid: "2026-10-15T08:00:00Z" }] });
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.equal(liveDoc.kandidat?.length, 1);
  assert.ok(asked.some((t) => t.includes("SELECT kandidat_timme() AS t")) && asked.some((t) => t.includes("FROM kandidat_regel()")));
  assert.ok(notes.some((n) => n.startsWith("kandidat: bytet ej läsbart")));
});

test("#723 utan beslut talar den frysta: talande_regel() frågas och ingen not om den nya", async () => {
  const { q, asked } = fakeDb({ kandidat: [{ segment_id: "S1", lon: 20, lat: 67, tid: "2026-10-15T08:00:00Z" }] });
  const { liveDoc, notes } = await buildSnapshot(q, [], NOW);
  assert.equal(liveDoc.kandidat?.length, 1);
  assert.ok(asked.some((t) => t.includes("FROM talande_regel()")));
  assert.ok(!notes.some((n) => n.includes("den nya kandidaten talar") || n.includes("bytet ej läsbart")));
});

// ── TIDEN PER AVSNITT (DECISIONS #741 punkt 1) ─────────────────────────────────────────────────────────────────────────
// Broarna frågar bara när det finns broar, så de står inte med här.
test("#741 bygget räknar sin tid per avsnitt: varje fråga på sitt avsnitt, och bara tal", async () => {
  const { q } = fakeDb({});
  const { delar } = await buildSnapshot(q, [], NOW);
  for (const a of ["static", "vaglag", "radar", "kandidat", "karantan", "langsam", "vader", "skattaren", "avvikelser", "radar_station"])
    assert.ok(a in delar, `avsnittet ${a} finns`);
  assert.ok(Object.values(delar).every((ms) => Number.isInteger(ms) && ms >= 0), JSON.stringify(delar));
});

test("broarna pausade (DECISIONS #788): standardläget skickar inga broar och säger det i noterna", async () => {
  const q: Q = async (text) => /FROM weather_latest/.test(text)
    ? [{ station_id: "S1", surface_temp_c: "2.0", rain: true, snow: false, precipitation: "rain", lon: 13.0, lat: 55.45 }] : [];
  const bridges = bridgesFromGeoJSON({ features: [{ geometry: { coordinates: [13.0, 55.55] }, properties: { id: "B1", road: "E 20" } }] });
  const { liveDoc, notes } = await buildSnapshot(q, bridges, NOW);
  assert.deepEqual(liveDoc.bridges, []);
  assert.ok(notes.some((n) => n.includes("broarna pausade")));
});

// SMÅVÄGSRÖSTENS BESKED (DECISIONS #828, byggsteg 5b): en bit per punkt i punktfilens ordning, mot punktfilens sha.
test("#828 smavag: bitarna, nyckeln bara med en brytare på, och punktfilen i manifestet", async () => {
  // Bit i är punkt i; åtta per byte, den första i den lägsta biten.
  assert.equal(smavagBitar([0, 9], 10), "AQI=");
  assert.equal(smavagBitar([], 3), "AA==");
  assert.equal(atob(smavagBitar([7, 8], 16)).split("").map((x) => x.charCodeAt(0)).join(), "128,1");
  assert.throws(() => smavagBitar([10], 10), /utanför/);
  assert.equal(smavagBitar(Array.from({ length: 88335 }, (_, i) => i), 88335).length, 14724, "alla punkter varnar: 11 042 byte, 14 724 tecken");
  // Brytarna av (standard): nyckeln saknas och ingen not.
  const av = await buildSnapshot(fakeDb({}).q, [], NOW);
  assert.ok(!("smavag" in av.liveDoc));
  assert.ok(!av.notes.some((n) => n.startsWith("smavag")));
  // En brytare på: bitarna mot punktfilens sha.
  const sha = "a".repeat(64);
  const pa = await buildSnapshot(fakeDb({ smavagBrytare: [{ pa: true }], smavagPunktfil: [{ sha256: sha, punkter: 10, n: "10" }],
    smavagTalar: [{ i: 0 }, { i: 9 }] }).q, [], NOW);
  assert.deepEqual((pa.liveDoc as any).smavag, { fil: sha, n: 10, bitar: "AQI=" });
  // Punktfilen saknas, eller går isär med punkterna: nyckeln saknas, och noten säger varför.
  const utan = await buildSnapshot(fakeDb({ smavagBrytare: [{ pa: true }] }).q, [], NOW);
  assert.ok(!("smavag" in utan.liveDoc) && utan.notes.some((n) => n.startsWith("smavag: punktfilen saknas")));
  const isar = await buildSnapshot(fakeDb({ smavagBrytare: [{ pa: true }], smavagPunktfil: [{ sha256: sha, punkter: 10, n: "11" }] }).q, [], NOW);
  assert.ok(!("smavag" in isar.liveDoc) && isar.notes.some((n) => n.includes("går isär")));
  // Ett fel (före sql/103): nyckeln saknas och resten av lägesfilen byggs.
  const fel = await buildSnapshot(fakeDb({ smavagKastar: [true] }).q, [], NOW);
  assert.ok(!("smavag" in fel.liveDoc) && fel.notes.some((n) => n.startsWith("smavag: ej läsbar")) && Array.isArray(fel.liveDoc.segments));
  // Manifestet: punktfilen som en egen post, static och live oförändrade.
  const m = await manifestFor("x", { static: "{}", live: "{}" }, "app/v1", { smavag: { sha256: sha, bytes: 5, gz_bytes: 3 } });
  assert.deepEqual((m.files as any).smavag, { path: "app/v1/smavag.json", sha256: sha, bytes: 5, gz_bytes: 3 });
  assert.deepEqual(Object.keys(m.files), ["static", "live", "smavag"]);
  assert.deepEqual(Object.keys((await manifestFor("x", { static: "{}", live: "{}" })).files), ["static", "live"]);
});

// ── BROARNAS NYA REGEL I SKUGGAN (DECISIONS #1101 steg 2) ──────────────────────────────────────────
test("#1101 broarnas skugga: eget fält bredvid de pausade broarna, och appens `bridges` förblir tomt", async () => {
  const { q, asked } = fakeDb({
    broLage: [{ station_id: "S1", ned: true, yta: "0.5", luft: "2.0", dagg: "-1.0", farsk: true }],
    allWx: [{ station_id: "S1", name: "Stationen på bron", lon: 15.0, lat: 58.0 }],
    broEgna: [{ bro: "B1", station: "S1", huvud: "S1" }],
  });
  const bridges = bridgesFromGeoJSON({ features: [
    { geometry: { coordinates: [15.05, 58.0] }, properties: { id: "B1", road: "E 4" } },
    { geometry: { coordinates: [15.02, 58.0] }, properties: { id: "B2", road: "E 4" } },
  ] });
  const { liveDoc, notes, broarSkugga } = await buildSnapshot(q, bridges, NOW);
  assert.deepEqual(liveDoc.bridges, [], "broarna är pausade (#788): appen får inget");
  assert.deepEqual(broarSkugga, [{ s: "S1", k: "E", b: ["B1"] }], "B2 saknar egen station och grannen är av (förslaget 11/12)");
  assert.ok(!("broar_skugga" in liveDoc) && !JSON.stringify(liveDoc).includes("S1"),
    "skuggan står inte i den publika lägesfilen, och stationen på bron syns inte (DECISIONS #1113 punkt 4)");
  assert.ok(notes.some((n) => n.startsWith("broarnas skugga (#1101): 1 broar skulle tala (R 0, E 1) vid 1 stationer")), notes.join("\n"));
  assert.ok(asked.some((t) => t.includes("weather_observations") && t.includes("broarnas skugga")), "arkivet läses");
});

test("förslaget 11/12, villkor 6: en E-bro tiger när dess station eller huvudstation själv ger A2 nu", async () => {
  const skugga = async (wx: Record<string, unknown>[]) => (await buildSnapshot(fakeDb({
    broLage: [{ station_id: "215100", ned: true, yta: "0.5", luft: null, dagg: null, farsk: true },
      { station_id: "215", ned: true, yta: "1.5", luft: "2.0", dagg: "-3.0", farsk: true }],
    allWx: [{ station_id: "215100", name: "215 Farsta Fjärryta", lon: 15.0, lat: 58.0 }, { station_id: "215", name: "215 Farsta", lon: 15.001, lat: 58.0 }],
    broEgna: [{ bro: "B1", station: "215100", huvud: "215" }],
    wx,
  }).q, bridgesFromGeoJSON({ features: [{ geometry: { coordinates: [15.0, 58.0] }, properties: { id: "B1", road: "E 4" } }] }), NOW)).broarSkugga;
  const rad = (id: string, yta: string, o: Record<string, unknown> = {}) =>
    ({ station_id: id, surface_temp_c: yta, rain: true, snow: false, precipitation: null, lon: 15.0, lat: 58.0, ...o });
  assert.deepEqual(await skugga([]), [{ s: "215100", k: "E", b: ["B1"] }], "ingen station ger A2: bron talar");
  assert.deepEqual(await skugga([rad("215100", "0.5")]), [], "stationen på bron ger A2");
  assert.deepEqual(await skugga([rad("215", "1.0")]), [], "huvudstationen ger A2 (+1 °C ingår)");
  assert.deepEqual(await skugga([rad("215", "1.1")]), [{ s: "215100", k: "E", b: ["B1"] }], "huvudstationen över +1 °C: ingen A2");
  assert.deepEqual(await skugga([rad("215", "0.5", { rain: false, precipitation: "Dry" })]), [{ s: "215100", k: "E", b: ["B1"] }],
    "huvudstationen torr: ingen A2");
  assert.deepEqual(await skugga([rad("999", "0.5")]), [{ s: "215100", k: "E", b: ["B1"] }], "en annan station ger A2: bron talar");
});

test("#1101 steg 5: fältet `broar` finns inte förrän broarna slås på, skuggan och lägesfilen bär samma broar, och linjerna står i static.json", async () => {
  const { q } = fakeDb({
    broLage: [{ station_id: "S1", ned: true, yta: "0.5", luft: "2.0", dagg: "-1.0", farsk: true }],
    allWx: [{ station_id: "S1", name: "Stationen på bron", lon: 15.0, lat: 58.0 }],
    broEgna: [{ bro: "B1", station: "S1", huvud: "S1" }],
  });
  const linje: [number, number][] = [[15.05, 57.999], [15.05, 58.001]];
  const bridges = bridgesFromGeoJSON({ features: [{ geometry: { coordinates: [15.05, 58.0] }, properties: { id: "B1", road: "E 4", linjer: [linje] } }] });
  const { staticDoc, liveDoc, broarSkugga } = await buildSnapshot(q, bridges, NOW);
  assert.equal(BROAR_TALAR, false, "broarna är inte påslagna (#1101 steg 5 väntar på Bengts och Axels ord)");
  assert.ok(!("broar" in liveDoc), "utan påslaget skickas inga broar till de nya apparna");
  assert.ok(!("broar" in staticDoc), "utan påslaget skickas inga linjer heller (#1110 punkt 6)");
  assert.deepEqual(broarnasLage(broarSkugga, bridges), [{ id: "B1", s: "S1", road: "E4", lon: 15.05, lat: 58.0 }],
    "lägesfilen bär stationen men inga linjer (#1110 punkt 6)");
  assert.deepEqual(broarnasLage([{ s: "S1", k: "R", b: ["OKAND"] }], bridges), [], "en bro som inte finns i brofilen faller bort");
  const utanLinjer = bridgesFromGeoJSON({ features: [{ geometry: { coordinates: [16, 59] }, properties: { id: "B2", road: null } }] });
  assert.deepEqual(broarnasLinjer([...bridges, ...utanLinjer]), [{ id: "B1", linjer: [linje] }],
    "static.json bär varje bros linjer per id, och en bro utan linjer står inte med");
  const bro = snapshotToHazards({ schema: 1, cameras: [], broar: broarnasLinjer(bridges) },
    { schema: 1, generated_at: "", segments: [], weather: [], deviations: [], smhi: [], broar: broarnasLage(broarSkugga, bridges) });
  assert.deepEqual(bro.map((h) => [h.id, (h as { meta?: { lines?: unknown } }).meta?.lines]), [["bro:B1", [linje]]],
    "läsaren hämtar linjerna ur static.json");
  assert.deepEqual(bridgesFromGeoJSON({ features: [{ geometry: { coordinates: [1, 2] }, properties: { id: "X", road: null } }] })[0].linjer, [],
    "en gammal brofil utan linjer ger inga linjer, och bron tiger i vägtestet");
});

test("#1101 steg 4: arkivfrågan vid en given tid läser bara rader fram till den, och uppspelningen lägger sina vakter till", () => {
  assert.equal(BRO_SKUGGA_SQL, broSkuggaSql("now()"), "publiceringen frågar vid now()");
  const t = broSkuggaSql("$1::timestamptz", " AND VAKT");
  assert.ok(t.includes("extract(epoch FROM $1::timestamptz)") && t.includes("sample_time <= $1::timestamptz"), "fönstret slutar vid tiden");
  assert.ok(t.includes("max(sample_time) > $1::timestamptz - interval '60 minutes' AS farsk"), "färsk räknas från tiden, inte från nu");
  assert.ok(t.includes(`${RADVAKT_SQL} AND VAKT`), "uppspelningens vakter läggs efter driftens");
});

test("#1101 broarnas skugga: utan broar ställs ingen fråga, och fältet är tomt", async () => {
  const { q, asked } = fakeDb({});
  const { broarSkugga } = await buildSnapshot(q, [], NOW);
  assert.deepEqual(broarSkugga, []);
  assert.ok(!asked.some((t) => t.includes("broarnas skugga")));
});

test("#1101 broarnas skugga: ett arkiv som inte går att läsa ger ett tomt fält och en not, inget annat stannar", async () => {
  const { q: q0 } = fakeDb({});
  const q: Q = async (t, p) => { if (t.includes("broarnas skugga (#1101")) throw new Error("statement timeout"); return q0(t, p); };
  const bridges = bridgesFromGeoJSON({ features: [{ geometry: { coordinates: [15.05, 58.0] }, properties: { id: "B1", road: "E 4" } }] });
  const { liveDoc, notes, broarSkugga } = await buildSnapshot(q, bridges, NOW);
  assert.deepEqual(broarSkugga, []);
  assert.ok(notes.some((n) => n.startsWith("broarnas skugga: arkivet ej läsbart")));
});

// Regeln själv, utan databas (talen ur halkvakt-kuvos F107: R med X = 3 °C och N = 12 h, d = 0; E med y = 1 °C).
const sl = (id: string, lon: number, over: Partial<BroStationLage> = {}): BroStationLage =>
  ({ id, namn: id, lon, lat: 58.0, farsk: true, yta: 0, luft: 2, dagg: -5, ned: true, ...over });
const bro = (id: string, lon = 15.0) => ({ id, lon, lat: 58.0, road: "E4" });
// #1101:s regel (R och E, utan villkor 6) är kvar i funktionen: uppspelningen räknar den bredvid den stramare (#1112).
const RE = { grannen: true, a2: null };
const tal = (b: ReturnType<typeof bro>[], s: BroStationLage[], egna: { bro: string; station: string; huvud: string }[] = [],
  regel: { grannen: boolean; a2: ReadonlySet<string> | null } = RE) =>
  broarnasSkugga(b, s, egna, regel).flatMap((g) => g.b.map((x) => `${x}:${g.k}:${g.s}`));

test("förslaget 11/12: utan grannen talar bara broarna med egen station, och villkor 6 tystar dem när stationen själv ger A2", () => {
  const egna = [{ bro: "B", station: "215100", huvud: "215" }];
  const s = [sl("215100", 15.0, { namn: "215 Farsta Fjärryta", luft: null, dagg: null, ned: false, yta: 1 }),
    sl("215", 15.001, { luft: 2, ned: true }), sl("S", 15.01)];
  const utan = (a2: ReadonlySet<string> | null) => ({ grannen: false, a2 });
  assert.deepEqual(tal([bro("B"), bro("ANNAN")], s, egna, utan(null)), ["B:E:215100"], "bron utan egen station tiger, fast grannen är kall och våt");
  assert.deepEqual(tal([bro("B")], s, egna, utan(new Set(["215"]))), [], "huvudstationen ger A2");
  assert.deepEqual(tal([bro("B")], s, egna, utan(new Set(["215100"]))), [], "stationen på bron ger A2");
  assert.deepEqual(tal([bro("B")], s, egna, utan(new Set(["S"]))), ["B:E:215100"], "en annan station ger A2");
  assert.deepEqual(tal([bro("B")], [{ ...s[0], farsk: false }, s[1], s[2]], egna, utan(null)), [], "inget färskt värde på bron: bron tiger");
});

test("#1101 R: luften högst +3 °C och nederbörd inom tolv timmar; gränsen ingår", () => {
  assert.deepEqual(tal([bro("B")], [sl("S", 15.01, { luft: 3 })]), ["B:R:S"]);
  assert.deepEqual(tal([bro("B")], [sl("S", 15.01, { luft: 3.1 })]), [], "luften över +3 °C");
  assert.deepEqual(tal([bro("B")], [sl("S", 15.01, { ned: false })]), [], "torrt och ingen rimfrost");
});

test("#1101 R: rimfrosten med d = 0 kräver daggpunkt minst lika hög som luften och luft högst 0", () => {
  assert.deepEqual(tal([bro("B")], [sl("S", 15.01, { ned: false, luft: -1, dagg: -1 })]), ["B:R:S"]);
  assert.deepEqual(tal([bro("B")], [sl("S", 15.01, { ned: false, luft: -1, dagg: -1.1 })]), [], "daggpunkten under luften");
  assert.deepEqual(tal([bro("B")], [sl("S", 15.01, { ned: false, luft: 0.5, dagg: 1 })]), [], "luften över 0");
  assert.deepEqual(tal([bro("B")], [sl("S", 15.01, { ned: false, luft: -1, dagg: null })]), [], "ingen daggpunkt");
});

test("#1101 villkor 1: bara närmaste station, inom 15 km; en torr, gammal eller tystad granne lånar inte en annan", () => {
  const blot = sl("LANGRE", 15.1);   // ~5,9 km bort, kall och blöt
  assert.deepEqual(tal([bro("B")], [sl("NARA", 15.01, { ned: false }), blot]), [], "närmaste är torr");
  assert.deepEqual(tal([bro("B")], [sl("NARA", 15.01, { farsk: false }), blot]), [], "närmaste är gammal eller tystad");
  assert.deepEqual(tal([bro("B")], [sl("NARA", 15.01, { luft: null }), blot]), [], "närmaste saknar luft");
  assert.deepEqual(tal([bro("B")], [sl("LANGT", 15.26)]), [], "~15,3 km bort");
  assert.deepEqual(tal([bro("B")], [sl("NARA", 15.25)]), ["B:R:NARA"], "~14,7 km bort");
});

test("#1101 villkor 1: en fjärryta och en station på en bro är aldrig grannen", () => {
  const egna = [{ bro: "ANNAN", station: "PABRO", huvud: "PABRO" }];
  assert.deepEqual(tal([bro("B")], [sl("215100", 15.001, { namn: "215 Farsta Fjärryta", ned: false }), sl("S", 15.01)]), ["B:R:S"]);
  assert.deepEqual(tal([bro("B")], [sl("PABRO", 15.001, { ned: false }), sl("S", 15.01)], egna), ["B:R:S"]);
});

test("#1101 E: en bro med egen station läser sin brobana, med nederbörden vid stationen eller huvudstationen", () => {
  const egna = [{ bro: "B", station: "215100", huvud: "215" }];
  const fjarr = (over: Partial<BroStationLage> = {}) =>
    sl("215100", 15.0, { namn: "215 Farsta Fjärryta", luft: null, dagg: null, ned: false, yta: 1, ...over });
  const huvud = (over: Partial<BroStationLage> = {}) => sl("215", 15.001, { luft: 2, dagg: -5, ned: true, ...over });
  const granne = sl("S", 15.01);   // kall och blöt: R skulle tala
  assert.deepEqual(tal([bro("B")], [fjarr(), huvud(), granne], egna), ["B:E:215100"], "ytan +1 °C ingår, nederbörden vid huvudstationen");
  assert.deepEqual(tal([bro("B")], [fjarr({ yta: 1.1 }), huvud(), granne], egna), [], "ytan över +1: brobanan avgör, grannen frågas inte");
  assert.deepEqual(tal([bro("B")], [fjarr(), huvud({ ned: false }), granne], egna), [], "torrt vid båda och ingen rimfrost");
  assert.deepEqual(tal([bro("B")], [fjarr({ yta: -0.5 }), huvud({ ned: false, dagg: -0.4 }), granne], egna), ["B:E:215100"],
    "rimfrost: ytan högst huvudstationens daggpunkt");
});

test("#1101 E: utan färskt värde på bron, eller med #75 brutet mot huvudstationens luft, läser bron grannen", () => {
  const egna = [{ bro: "B", station: "215100", huvud: "215" }];
  const huvud = sl("215", 15.001, { luft: 2, ned: true });
  const granne = sl("S", 15.01);
  const fjarr = (over: Partial<BroStationLage>) => sl("215100", 15.0, { namn: "215 Farsta Fjärryta", luft: null, ned: true, ...over });
  // Grannen är huvudstationen, närmast och ingen fjärryta (som i kuvösens lista: "samma plats").
  assert.deepEqual(tal([bro("B")], [fjarr({ farsk: false }), huvud, granne], egna), ["B:R:215"]);
  assert.deepEqual(tal([bro("B")], [fjarr({ yta: null }), huvud, granne], egna), ["B:R:215"]);
  assert.deepEqual(tal([bro("B")], [fjarr({ yta: -10.5 }), huvud, granne], egna), ["B:R:215"], "ytan 12,5 ° under huvudstationens luft");
  assert.deepEqual(tal([bro("B")], [fjarr({ yta: -9.9 }), huvud, granne], egna), ["B:E:215100"], "11,9 ° under: klarar #75");
});

test("#1101 skuggans form: broarna grupperade per station och läsning, sorterade", () => {
  const ut = broarnasSkugga([bro("B2", 15.0), bro("B1", 15.0), bro("B3", 16.0)], [sl("S1", 15.01), sl("S2", 16.01)], [], RE);
  assert.deepEqual(ut, [{ s: "S1", k: "R", b: ["B1", "B2"] }, { s: "S2", k: "R", b: ["B3"] }]);
});

test("#1101 frågan läser arkivet med mätningens vakter och nederbörd i tolv timmar", () => {
  assert.ok(BRO_SKUGGA_SQL.includes("FROM weather_observations"));
  assert.ok(BRO_SKUGGA_SQL.includes(RADVAKT_SQL), "radvakten (#234)");
  assert.ok(BRO_SKUGGA_SQL.includes("surface_temp_c >= air_temp_c - 12"), "givarvakten (#75)");
  assert.ok(BRO_SKUGGA_SQL.includes("coalesce(rain_sum_mm, 0) > 0 OR coalesce(snow_wateq_mm, 0) > 0"));
  assert.ok(BRO_SKUGGA_SQL.includes("- 23) * 1800"), "24 halvtimmar: den pågående och de 23 före");
});

test("#1101 broarnas skugga: en bro i bro_egen_station läser sin egen brobana, de andra grannen", async () => {
  const { q } = fakeDb({
    broLage: [
      { station_id: "215100", ned: false, yta: "0.5", luft: null, dagg: null, farsk: true },
      { station_id: "215", ned: true, yta: "1.5", luft: "2.0", dagg: "-3.0", farsk: true },
    ],
    allWx: [
      { station_id: "215100", name: "215 Farsta Fjärryta", lon: 15.0, lat: 58.0 },
      { station_id: "215", name: "215 Farsta", lon: 15.001, lat: 58.0 },
    ],
    broEgna: [{ bro: "B1", station: "215100", huvud: "215" }],
  });
  const bridges = bridgesFromGeoJSON({ features: [
    { geometry: { coordinates: [15.0, 58.0] }, properties: { id: "B1", road: "E 4" } },
    { geometry: { coordinates: [15.02, 58.0] }, properties: { id: "B2", road: "E 4" } },
  ] });
  const { liveDoc, notes, broarSkugga } = await buildSnapshot(q, bridges, NOW);
  assert.deepEqual(broarSkugga, [{ s: "215100", k: "E", b: ["B1"] }], "B2 läser inte grannen (förslaget 11/12)");
  assert.ok(notes.some((n) => n.includes("(R 0, E 1)") && n.endsWith("1 broar med egen station i listan")), notes.join("\n"));
});

test("#1101 broarnas skugga: utan tabellen bro_egen_station talar ingen bro (grannen är av), och noterna säger det", async () => {
  const { q } = fakeDb({
    broLage: [{ station_id: "215100", ned: true, yta: "0.5", luft: null, dagg: null, farsk: true },
      { station_id: "215", ned: true, yta: "1.5", luft: "2.0", dagg: "-3.0", farsk: true }],
    allWx: [{ station_id: "215100", name: "215 Farsta Fjärryta", lon: 15.0, lat: 58.0 }, { station_id: "215", name: "215 Farsta", lon: 15.001, lat: 58.0 }],
    broEgnaKastar: true,
  });
  const bridges = bridgesFromGeoJSON({ features: [{ geometry: { coordinates: [15.0, 58.0] }, properties: { id: "B1", road: "E 4" } }] });
  const { liveDoc, notes, broarSkugga } = await buildSnapshot(q, bridges, NOW);
  assert.deepEqual(broarSkugga, []);
  assert.ok(notes.some((n) => n.startsWith("broarnas skugga: bro_egen_station ej läsbar") && n.endsWith("ingen bro talar")), notes.join("\n"));
});

test("#1168 appens brytare: standardlägena i lägesfilen, ett tryck vinner, och en oläslig tabell utelämnar nyckeln", async () => {
  const pa = await buildSnapshot(fakeDb({}).q, [], NOW);
  assert.equal(pa.liveDoc.android?.ring, true);
  assert.deepEqual(pa.liveDoc.android?.raknare_av, []);
  const av = await buildSnapshot(fakeDb({ appBrytare: { ring: false, raknare_av_vila: true } }).q, [], NOW);
  assert.equal(av.liveDoc.android?.ring, false);
  assert.equal(av.liveDoc.android?.avlasning, true);
  assert.deepEqual(av.liveDoc.android?.raknare_av, ["vila"]);
  const fel = await buildSnapshot(fakeDb({ appBrytareKastar: true }).q, [], NOW);
  assert.ok(!("android" in fel.liveDoc));
  assert.ok(fel.notes.some((n) => n.startsWith("android: brytarna ej läsbara")));
});
