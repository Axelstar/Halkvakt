import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { frysriskGaller, kommunerMedFara, kommunFor, segmentTalar, type KommunYta } from "../engine/src/kommunfara.ts";
import { AlertEngine } from "../engine/src/engine.ts";
import type { Hazard } from "../engine/src/types.ts";
import { dagtid, farsk, fonster } from "../supabase/functions/kommunvarning/regler.ts";

const KOMMUNER = JSON.parse(readFileSync("data/kommuner/kommuner.json", "utf8")).kommuner as KommunYta[];
const namn = (k: string | undefined) => KOMMUNER.find((x) => x.k === k)?.n;

// DECISIONS #1067: kommunvarningen går på samma regel som rösten. En sträcka talar vid klassen Besvärligt eller sämre, eller ett
// halkord i ConditionInfo; Normalt och Våt tiger.
test("kommunfara: en sträcka talar på samma villkor som rösten", () => {
  assert.equal(segmentTalar({ code: 2, info: [] }), true);
  assert.equal(segmentTalar({ code: 4, info: [] }), true);
  assert.equal(segmentTalar({ code: 1, info: ["Rimfrost"] }), true);
  assert.equal(segmentTalar({ code: 1, info: ["Fläckvis Våt"] }), false);
  assert.equal(segmentTalar({ code: 1, info: ["Halkbekämpning"] }), false);
  assert.equal(segmentTalar({ code: null, info: [] }), false);
});

test("kommunfara: frysrisken är röstens regel, broar vid +3 och efterhalkan", () => {
  assert.equal(frysriskGaller({ surfaceTempC: 1, moisture: true }), true);
  assert.equal(frysriskGaller({ surfaceTempC: 1.1, moisture: true }), false);
  assert.equal(frysriskGaller({ surfaceTempC: -5, moisture: false }), false);
  assert.equal(frysriskGaller({ surfaceTempC: 3, moisture: true, bridge: true }), true);
  assert.equal(frysriskGaller({ surfaceTempC: 2, moisture: false, rainH: 1, fall30C: 1 }), true);
  assert.equal(frysriskGaller({ surfaceTempC: 2, moisture: false, rainH: 1, fall30C: 1, bridge: true }), false);
  // Broarna, den nya regeln (DECISIONS #1101): publiceringen skriver bara broar som talar, utan yta.
  assert.equal(frysriskGaller({ surfaceTempC: null, moisture: true, bridge: true, station: "215" }), true);
  assert.equal(frysriskGaller({ surfaceTempC: null, moisture: true, bridge: false, station: "215" }), false);
  assert.equal(frysriskGaller({ surfaceTempC: null, moisture: true }), false);
});

// Speglar motorn: en station som rösten talar om framför bilen är en station som frysriskGaller släpper igenom, och tvärtom.
test("kommunfara: frysriskGaller fattar samma beslut som motorn för en station rakt fram", () => {
  const fall: [number | null, boolean, number | null, number | null][] = [
    [1, true, null, null], [1.5, true, null, null], [0, false, null, null], [2, false, 1, 1], [2, false, 3, 1], [3.5, false, 1, 1],
  ];
  for (const [t, fukt, regn, f30] of fall) {
    // Spåret ur vektorn v09 (rakt norrut i 120 s mot en station 2 km bort), med stationens mätning utbytt.
    const v = JSON.parse(readFileSync("engine/vectors/v09_icing_warm.json", "utf8"));
    const h: Hazard = { ...v.hazards[0], meta: { surfaceTempC: t, moisture: fukt, rainH: regn, fall30C: f30 } };
    const talade = new AlertEngine([h]).run(v.trace).some((x) => x.kind === "icing_point");
    assert.equal(frysriskGaller(h.meta), talade, `yta ${t}, fukt ${fukt}, regn ${regn}, fall ${f30}`);
  }
});

test("kommunfara: punkten i rätt kommun, och en sträcka räknas i varje kommun den går genom", () => {
  assert.equal(namn(kommunFor(KOMMUNER, 13.0007, 55.6050)?.k), "Malmö");
  assert.equal(namn(kommunFor(KOMMUNER, 18.0686, 59.3293)?.k), "Stockholm");
  assert.equal(kommunFor(KOMMUNER, 2.35, 48.85), null, "utomlands: ingen kommun");
  // Malmö till Lund, en rak linje utan punkter emellan: båda kommunerna, och Burlöv som ligger mellan.
  const h: Hazard[] = [{ id: "seg:1", kind: "slippery_segment", line: [[13.0007, 55.6050], [13.1910, 55.7047]], meta: { code: 2, info: [] } }];
  const m = kommunerMedFara(h, KOMMUNER);
  const n = [...m.keys()].map(namn).sort();
  assert.ok(n.includes("Malmö") && n.includes("Lund"), n.join(", "));
  assert.ok([...m.values()].every((v) => v.halka && !v.frys));
  // Samma sträcka med Normalt: ingenting.
  assert.equal(kommunerMedFara([{ ...h[0], meta: { code: 1, info: [] } } as Hazard], KOMMUNER).size, 0);
});

test("kommunvarning: dagens delar 05.30–14.30, 14.30–17.00 och 17.00–21.00 svensk tid, vinter och sommar", () => {
  assert.equal(fonster(new Date("2026-12-07T04:29:00Z")), null);          // 05.29
  assert.equal(fonster(new Date("2026-12-07T04:30:00Z")), "morgon");      // 05.30
  assert.equal(fonster(new Date("2026-12-07T06:59:00Z")), "morgon");      // 07.59
  assert.equal(fonster(new Date("2026-12-07T07:00:00Z")), "morgon");      // 08.00 (DECISIONS #1116: hela dagtiden)
  assert.equal(fonster(new Date("2026-12-07T13:29:00Z")), "morgon");      // 14.29
  assert.equal(fonster(new Date("2026-12-07T13:30:00Z")), "eftermiddag"); // 14.30
  assert.equal(fonster(new Date("2026-12-07T15:59:00Z")), "eftermiddag"); // 16.59
  assert.equal(fonster(new Date("2026-12-07T16:00:00Z")), "kvall");       // 17.00 (DECISIONS #1105)
  assert.equal(fonster(new Date("2026-12-07T19:59:00Z")), "kvall");       // 20.59
  assert.equal(fonster(new Date("2026-12-07T20:00:00Z")), null);          // 21.00
  assert.equal(fonster(new Date("2026-12-07T09:00:00Z")), "morgon");      // 10.00
  assert.equal(dagtid(new Date("2026-12-07T09:00:00Z")), true);           // 10.00
  assert.equal(dagtid(new Date("2026-12-07T04:29:00Z")), false);          // 05.29
  assert.equal(dagtid(new Date("2026-12-07T20:00:00Z")), false);          // 21.00
  assert.equal(fonster(new Date("2026-04-07T03:30:00Z")), "morgon");      // 05.30 sommartid
  assert.equal(fonster(new Date("2026-12-07T22:00:00Z")), null);          // 23.00
});

test("kommunvarning: en lägesfil äldre än 90 minuter, eller utan tid, är inte färsk", () => {
  const nu = new Date("2026-12-07T05:00:00Z");
  assert.equal(farsk("2026-12-07T03:30:00Z", nu), true);
  assert.equal(farsk("2026-12-07T03:29:00Z", nu), false);
  assert.equal(farsk(undefined, nu), false);
  assert.equal(farsk("inte en tid", nu), false);
});

test("kommunvarning: index.ts är buntad ur källorna", async () => {
  const { execFileSync } = await import("node:child_process");
  execFileSync(process.execPath, ["--experimental-strip-types", "scripts/bundle-kommunvarning.ts", "--check"], { stdio: "pipe" });
});
