// Stråkvakten (DECISIONS #1036, kort #695): publiceringens not om stråkdelar som saknas i dagens väglag (publish/lanssidor.ts) och
// vakthundens läsning av den (supabase/functions/vakthund/strakvakt.ts). Fallet är Sveg 3/12: Trafikverket bytte namn och gräns,
// och stråket hoppade tyst över delen. Kvittot (4/12): en kartrunda utan noter betydde både "varje del fanns" och "kontrollen
// kördes inte"; nu bär kartrundan alltid ett kvitto, och vakthunden larmar när det saknas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LAN, STRAK, STRAK_KVITTO as KVITTO_PUBLICERA, STRAK_NOT as NOT_PUBLICERA, lsStrakSaknas, type LanSegment } from "../publish/lanssidor.ts";
import { STRAK_I_RAD, STRAK_KVITTO, STRAK_NOT, strakHel, strakLarm, strakNoter, strakOprovad, strakRad } from "../supabase/functions/vakthund/strakvakt.ts";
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
const kvitto = (saknas: number) => `${STRAK_KVITTO}${alla().length} delar, ${saknas} saknas`;

test("varje stråkdel finns: bara kvittot, med varje del räknad en gång", () => {
  assert.deepEqual(lsStrakSaknas(alla()), [kvitto(0)]);
  assert.ok(alla().length > 20, "STRAK har fler delar än så");
});

test("Trafikverket byter namn: en not per del, med stråken som använder den och förslag samma väg först", () => {
  const v = alla().filter((x) => !(x.road === "E 45" && x.plats === "Ytterhogdal - Älvros"));
  v.push(seg("jamtland", "E 45", "Ytterhogdal - Nyby"), seg("jamtland", "Väg 999", "Ytterhogdal - Tallåsen"));
  const n = lsStrakSaknas(v);
  assert.equal(n.length, 2, "delen bär flera stråk men ger en not, och kvittot står sist");
  assert.equal(n[1], kvitto(1));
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
  assert.deepEqual(lsStrakSaknas(v), [kvitto(0)]);
  const fel = alla().map((x) => x.road === "E 45" && x.plats === "Ytterhogdal - Älvros" ? { ...x, lan: 22 } : x);
  assert.equal(lsStrakSaknas(fel).length, 2);
});

test("noten och kvittot är inga oläsbara källor för datavakterna, och båda sidor börjar dem med samma ord", () => {
  assert.equal(NOT_PUBLICERA, STRAK_NOT);
  assert.equal(KVITTO_PUBLICERA, STRAK_KVITTO);
  const v = alla().filter((x) => x.plats !== "Hede - Sveg");
  for (const n of lsStrakSaknas(v)) assert.equal(olasbar(n), null);
});

test("vakten läser bara kartrundor, och en kartrunda utan kvitto är tom", () => {
  assert.equal(strakNoter(svar(["karantän: 0 station(er)"], null)), null, "karta null = ingen kartrunda");
  assert.equal(strakNoter("inte json"), null);
  assert.equal(strakNoter(JSON.stringify({ notes: [] })), null, "ett annat svar");
  assert.deepEqual(strakNoter(svar(["karantän: 0 station(er)"])), [], "kartrunda där kontrollen inte kördes");
  assert.deepEqual(strakNoter(svar(["karantän: 0 station(er)", kvitto(0)])), [kvitto(0)], "kartrunda utan saknade delar");
  const not = `${STRAK_NOT}E 45 'A - B' (jamtland; sveg: Sveg–A) — förslag: inga`;
  assert.deepEqual(strakNoter(svar(["radar: ok", not, kvitto(1)])), [not, kvitto(1)]);
});

test("publiceringens not hela vägen till larmet: två kartrundor i rad", () => {
  const v = alla().filter((x) => x.plats !== "Hede - Sveg");
  const runda = strakNoter(svar(["radar: ok", ...lsStrakSaknas(v)]))!;
  assert.equal(runda.length, 2);
  const del = runda.filter((n) => n.startsWith(STRAK_NOT));
  assert.equal(STRAK_I_RAD, 2);
  assert.deepEqual(strakLarm([runda]), [], "en runda larmar inte");
  assert.deepEqual(strakLarm([runda, runda]), del, "kvittot är inget larm");
  assert.deepEqual(strakLarm([runda, [kvitto(0)]]), [], "delen saknades inte i rundan före");
  assert.deepEqual(strakLarm([[kvitto(0)], runda]), [], "delen finns igen");
  assert.equal(strakHel(runda), false, "ärendet stängs inte medan delen saknas");
});

test("förslagen får ändras mellan rundorna utan att delen räknas som ny", () => {
  const a = `${STRAK_NOT}E 45 'A - B' (jamtland; sveg: Sveg–A) — förslag: inga`;
  const b = `${STRAK_NOT}E 45 'A - B' (jamtland; sveg: Sveg–A) — förslag: E 45 'A - C'`;
  assert.deepEqual(strakLarm([[b], [a]]), [b], "den nyaste rundans förslag");
});

test("utan kvitto frikänner tystnaden ingenting: vakten larmar efter två rundor och stänger inte ärendet", () => {
  const gammal = strakNoter(svar(["radar: ok"]))!;
  const ny = strakNoter(svar(["radar: ok", ...lsStrakSaknas(alla())]))!;
  assert.equal(strakOprovad([gammal, gammal]), true);
  assert.equal(strakOprovad([gammal]), false, "en runda larmar inte");
  assert.equal(strakOprovad([ny, gammal]), false, "den nyaste rundan bar kvittot");
  assert.equal(strakOprovad([gammal, ny]), false, "rundan före bar kvittot");
  assert.equal(strakHel(gammal), false, "en runda utan kvitto stänger inget ärende");
  assert.equal(strakHel(ny), true);
});

test("raden", () => {
  const n = `${STRAK_NOT}E 45 'A - B' (jamtland; sveg: Sveg–A) — förslag: inga`;
  const d = alla().length;
  assert.equal(strakRad([], []), "stråkvakten: ingen kartrunda de senaste två timmarna");
  assert.equal(strakRad([], [[kvitto(0)]]), `stråkvakten: alla ${d} stråkdelar finns i den senaste kartrundan`);
  assert.equal(strakRad([n], [[n, kvitto(1)], [n, kvitto(1)]]),
    `stråkvakten: 1 av ${d} stråkdel(ar) saknas i den senaste kartrundan, 1 i 2 rundor i rad`);
  assert.equal(strakRad([], [[]]), "stråkvakten: den senaste kartrundan bär inget kvitto från stråkkontrollen");
  assert.equal(strakRad([], [[], []]), "stråkvakten: den senaste kartrundan bär inget kvitto från stråkkontrollen, 2 rundor i rad");
});
