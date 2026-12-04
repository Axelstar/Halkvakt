// Stråkvakten (DECISIONS #1036, kort #695): publiceringens not om stråkdelar som saknas i dagens väglag (publish/lanssidor.ts) och
// vakthundens läsning av den (supabase/functions/vakthund/strakvakt.ts). Fallet är Sveg 3/12: Trafikverket bytte namn och gräns,
// och stråket hoppade tyst över delen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LAN, STRAK, STRAK_NOT as NOT_PUBLICERA, lsStrakSaknas, type LanSegment } from "../publish/lanssidor.ts";
import { STRAK_I_RAD, STRAK_NOT, strakLarm, strakNoter, strakRad } from "../supabase/functions/vakthund/strakvakt.ts";
import { olasbar } from "../supabase/functions/vakthund/datavakter.ts";

const seg = (lan: string, road: string, plats: string): LanSegment =>
  ({ code: 1, text: null, info: [], road, plats, lan: LAN.find((l) => l.slug === lan)!.kod });
/** Dagens väglag med precis de delar STRAK använder. */
const alla = (): LanSegment[] => {
  const ut = new Map<string, LanSegment>();
  for (const [nyckel, p] of Object.entries(STRAK))
    for (const s of p.strak) for (const [vag, plats] of s.delar) ut.set(`${p.lan ?? nyckel}|${vag}|${plats}`, seg(p.lan ?? nyckel, vag, plats));
  return [...ut.values()];
};
const svar = (notes: string[], karta: unknown = { lager: 1 }) => JSON.stringify({ ok: true, segments: 10, notes, karta });

test("varje stråkdel finns: ingen not", () => {
  assert.deepEqual(lsStrakSaknas(alla()), []);
});

test("Trafikverket byter namn: en not per del, med stråken som använder den och förslag samma väg först", () => {
  const v = alla().filter((x) => !(x.road === "E 45" && x.plats === "Ytterhogdal - Älvros"));
  v.push(seg("jamtland", "E 45", "Ytterhogdal - Nyby"), seg("jamtland", "Väg 999", "Ytterhogdal - Tallåsen"));
  const n = lsStrakSaknas(v);
  assert.equal(n.length, 1, "delen bär flera stråk men ger en not");
  assert.ok(n[0].startsWith(`${STRAK_NOT}E 45 'Ytterhogdal - Älvros' (jamtland; `), n[0]);
  assert.match(n[0], /sveg: Sveg–Ytterhogdal/u);
  assert.match(n[0], /sveg: Sveg–Åsarna/u);
  const forslag = n[0].split(" — förslag: ")[1].split(", ");
  assert.equal(forslag[0].slice(0, 4), "E 45", "samma väg först");
  assert.ok(forslag.includes("E 45 'Ytterhogdal - Nyby'"), forslag.join(" | "));
  assert.ok(forslag.includes("Väg 999 'Ytterhogdal - Tallåsen'"), forslag.join(" | "));
  assert.ok(forslag.length <= 4);
});

test("uppslaget är stråkets: vägens namn framför platsen räknas bort, ett annat län räknas inte", () => {
  const v = alla().map((x) => x.road === "E 45" && x.plats === "Ytterhogdal - Älvros" ? { ...x, plats: "E 45 Ytterhogdal - Älvros" } : x);
  assert.deepEqual(lsStrakSaknas(v), []);
  const fel = alla().map((x) => x.road === "E 45" && x.plats === "Ytterhogdal - Älvros" ? { ...x, lan: 22 } : x);
  assert.equal(lsStrakSaknas(fel).length, 1);
});

test("noten är ingen oläsbar källa för datavakterna, och båda sidor börjar den med samma ord", () => {
  assert.equal(NOT_PUBLICERA, STRAK_NOT);
  const v = alla().filter((x) => x.plats !== "Hede - Sveg");
  for (const n of lsStrakSaknas(v)) assert.equal(olasbar(n), null);
});

test("vakten läser bara kartrundor", () => {
  assert.equal(strakNoter(svar(["karantän: 0 station(er)"], null)), null, "karta null = ingen kartrunda");
  assert.equal(strakNoter("inte json"), null);
  assert.equal(strakNoter(JSON.stringify({ notes: [] })), null, "ett annat svar");
  assert.deepEqual(strakNoter(svar(["karantän: 0 station(er)"])), [], "kartrunda utan saknade delar");
  const not = `${STRAK_NOT}E 45 'A - B' (jamtland; sveg: Sveg–A) — förslag: inga`;
  assert.deepEqual(strakNoter(svar(["radar: ok", not])), [not]);
});

test("publiceringens not hela vägen till larmet: två kartrundor i rad", () => {
  const v = alla().filter((x) => x.plats !== "Hede - Sveg");
  const runda = strakNoter(svar(["radar: ok", ...lsStrakSaknas(v)]))!;
  assert.equal(runda.length, 1);
  assert.equal(STRAK_I_RAD, 2);
  assert.deepEqual(strakLarm([runda]), [], "en runda larmar inte");
  assert.deepEqual(strakLarm([runda, runda]), runda);
  assert.deepEqual(strakLarm([runda, []]), [], "delen saknades inte i rundan före");
  assert.deepEqual(strakLarm([[], runda]), [], "delen finns igen");
});

test("förslagen får ändras mellan rundorna utan att delen räknas som ny", () => {
  const a = `${STRAK_NOT}E 45 'A - B' (jamtland; sveg: Sveg–A) — förslag: inga`;
  const b = `${STRAK_NOT}E 45 'A - B' (jamtland; sveg: Sveg–A) — förslag: E 45 'A - C'`;
  assert.deepEqual(strakLarm([[b], [a]]), [b], "den nyaste rundans förslag");
});

test("raden", () => {
  const n = `${STRAK_NOT}E 45 'A - B' (jamtland; sveg: Sveg–A) — förslag: inga`;
  assert.equal(strakRad([], []), "stråkvakten: ingen kartrunda de senaste två timmarna");
  assert.equal(strakRad([], [[]]), "stråkvakten: alla stråkdelar finns i den senaste kartrundan");
  assert.equal(strakRad([n], [[n], [n]]), "stråkvakten: 1 stråkdel(ar) saknas i den senaste kartrundan, 1 i 2 rundor i rad");
});
