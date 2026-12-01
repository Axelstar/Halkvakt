// NYCKELVAKTEN (DECISIONS #1010, körlistan B19): bedömningen av kuvösens nycklar, på påhittade svar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bedom, lage, sjalvtest, VARSEL_DYGN, type Prov } from "../scripts/nyckelvakten.ts";

const NU = Date.parse("2026-12-01T12:00:00Z");
const OK: Prov = { namn: "KUVOS_SKRIVNYCKEL", skriva: true, status: 200, push: true, utgar: "2027-03-01" };

test("#1010 nyckelvakten: självtestet går igenom", () => sjalvtest());

test("#1010 nyckelvakten: larmar inom varslet, när nyckeln dör, saknas eller inte får skriva, och tiger annars", () => {
  assert.equal(VARSEL_DYGN, 14);
  assert.equal(bedom(OK, NU), null);
  assert.match(bedom({ ...OK, utgar: "2026-12-10" }, NU) ?? "", /går ut 2026-12-10, om 8 dygn/);
  assert.match(bedom({ ...OK, status: 401 }, NU) ?? "", /fungerar inte\*\* \(GitHub svarade 401\)/);
  assert.match(bedom({ ...OK, status: 0 }, NU) ?? "", /saknas/);
  assert.match(bedom({ ...OK, push: false }, NU) ?? "", /får inte skriva/);
  assert.equal(bedom({ ...OK, namn: "KUVOS_LASNYCKEL", skriva: false, push: false }, NU), null, "läsnyckeln behöver inte skriva");
});

test("#1010 nyckelvakten: läget bär datum och dygn, aldrig nyckeln", () => {
  assert.equal(lage(OK, NU), "KUVOS_SKRIVNYCKEL: fungerar, får skriva, går ut 2027-03-01 (89 dygn)");
  assert.equal(lage({ ...OK, utgar: null }, NU), "KUVOS_SKRIVNYCKEL: fungerar, får skriva, inget utgångsdatum i svaret");
  assert.equal(lage({ ...OK, status: 401 }, NU), "KUVOS_SKRIVNYCKEL: fungerar inte (401)");
});
