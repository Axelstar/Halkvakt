import { test } from "node:test";
import assert from "node:assert/strict";
import { lasEnhet, lasId } from "../supabase/functions/app-enhet/regler.ts";

// DECISIONS #917: appen får skicka ett slumpat id, plattformen, kommunen, pushtoken och valet om erbjudanden. Inget annat.
const ID = "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90";
const bas = { id: ID, app: "ios", kommun: "1280" };

test("app-enhet: en riktig rad går igenom, och valet om erbjudanden är av om det inte sägs", () => {
  assert.deepEqual(lasEnhet(bas), { id: ID, app: "ios", kommun: "1280", token: null, erbj: false, kommuner: null, varn: true });
  assert.equal(lasEnhet({ ...bas, erbj: true, token: "a".repeat(64) })?.erbj, true);
  assert.equal(lasEnhet({ ...bas, id: ID.toUpperCase() })?.id, ID);
});

test("app-enhet: position, okända fält och fel form avvisas", () => {
  for (const d of [
    { ...bas, lat: 55.6, lon: 13.0 },          // en position får aldrig följa med
    { ...bas, kommun: "128" }, { ...bas, kommun: "0280" }, { ...bas, kommun: "1680" },   // tre siffror; län 02 och 16 finns inte
    { ...bas, kommun: 1280 }, { ...bas, app: "web" }, { ...bas, id: "inte-ett-id" },
    { ...bas, token: "kort" }, { ...bas, token: "a b".repeat(20) }, { ...bas, erbj: "ja" },
    null, [bas], "text",
  ]) assert.equal(lasEnhet(d), null, JSON.stringify(d));
});

test("app-enhet: raderingen kräver ett riktigt id", () => {
  assert.equal(lasId({ id: ID }), ID);
  assert.equal(lasId({ id: "1" }), null);
  assert.equal(lasId({}), null);
});

// DECISIONS #1031: listan över kommuner telefonen varit i. Bara koder, högst tio, och den senaste kommunen står alltid med.
test("app-enhet: kommunlistan tar bara koder, högst tio, och bär alltid den senaste kommunen", () => {
  assert.equal(lasEnhet(bas)?.kommuner, null);   // ett äldre bygge skickar inget fält, och får ingen lista
  assert.deepEqual(lasEnhet({ ...bas, kommuner: [] })?.kommuner, ["1280"]);
  assert.deepEqual(lasEnhet({ ...bas, kommuner: ["1281", "1280", "1281"] })?.kommuner, ["1280", "1281"]);
  const tio = ["0114", "0115", "0117", "0120", "0123", "0125", "0126", "0127", "0128", "0136"];
  assert.equal(lasEnhet({ ...bas, kommuner: tio })?.kommuner?.length, 10);
  for (const kommuner of [
    [...tio, "0138"],                                   // elva
    ["1681"], ["128"], [1280], "1280",                  // län 16 finns inte; tre siffror; ett tal; inte en lista
    [{ k: "1280", d: "2026-12-02" }],                   // en dag får aldrig följa med
    [["1280", "1281"]],                                 // ett par, alltså en resa
  ]) assert.equal(lasEnhet({ ...bas, kommuner }), null, JSON.stringify(kommuner));
});

// DECISIONS #1032: reglaget Varningar inom kommunen. Av bara när appen säger falskt; ett bygge utan reglaget skickar inte fältet.
test("app-enhet: reglaget för kommunvarningar är på om inget sägs, av när appen säger falskt, och tar bara sant eller falskt", () => {
  assert.equal(lasEnhet(bas)?.varn, true);
  assert.equal(lasEnhet({ ...bas, varn: true })?.varn, true);
  assert.equal(lasEnhet({ ...bas, varn: false })?.varn, false);
  for (const varn of ["nej", 0, null, []]) assert.equal(lasEnhet({ ...bas, varn }), null, JSON.stringify(varn));
});
