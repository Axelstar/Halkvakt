import { test } from "node:test";
import assert from "node:assert/strict";
import { byggRost, forenkla, MELLANRUM_M, MIN_STRACKA_M } from "../publish/viltrosten-fil.ts";
import { tillSweref, tillWgs, type Hotspot, type Lank, type P } from "../publish/vilt-strackor.ts";
import { viltstrackHazards } from "../engine/src/viltstrackfil.ts";

// The wildlife voice's stretch file (docs/TROSKLAR-VILT.md §2, DECISIONS #1190). Every road below is made up: straight roads on a
// plane, in metres from a point in Uppland, written in WGS84 as scripts/vilt-strackfil.ts writes them.
const O: P = [650_000, 6_600_000];
const wgs = (l: P[]): P[] => l.map(([x, y]) => tillWgs(O[0] + x, O[1] + y));
const vag = (nr: string, p: P[], o: { typ?: string; k?: string } = {}): Lank => ({
  k: o.k ?? "0188", vag: nr, typ: o.typ ?? "Landsväg", n: 5, frek: 1,
  langd: Math.round(p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0)), g: [wgs(p)],
});
const het = (p: P[]) => ({ g: [wgs(p)] }) as unknown as Hotspot;
const bygg = (l: Lank[], h: Hotspot[]) => byggRost(l, h, [2020, 2024]);
/** The two ends of a stretch in metres from O, and what they are called. */
const andar = (r: ReturnType<typeof bygg>) => viltstrackHazards(r.fil).map((h) => {
  const e = [h.line[0], h.line[h.line.length - 1]].map(([lon, lat]) => tillSweref(lon, lat)).map(([x, y]) => [Math.round((x - O[0]) / 10) * 10 + 0, Math.round((y - O[1]) / 10) * 10 + 0]);
  return { id: h.id, vag: h.road, fran: e[0], till: e[1] };
});

test("viltröstens fil: två utmärkta sträckor med under fem kilometer emellan blir en, och mellanrummet ingår", () => {
  const l = [vag("276", [[0, 0], [0, 3000]]), vag("276", [[0, 3000], [0, 7900]]), vag("276", [[0, 7900], [0, 11000]])];
  const r = bygg(l, [het([[0, 0], [0, 3000]]), het([[0, 7900], [0, 11000]])]);
  assert.deepEqual(r.utfall.langder, [11000]);
  const [s] = andar(r);
  assert.deepEqual([s.id, s.vag], ["vst:276-01-1", "276"]);
  assert.deepEqual([s.fran, s.till].sort((a, b) => a[1] - b[1]), [[0, 0], [0, 11000]]);
});

test("viltröstens fil: med över fem kilometer emellan är de två", () => {
  const l = [vag("276", [[0, 0], [0, 3000]]), vag("276", [[0, 3000], [0, 8100]]), vag("276", [[0, 8100], [0, 11000]])];
  const r = bygg(l, [het([[0, 0], [0, 3000]]), het([[0, 8100], [0, 11000]])]);
  assert.deepEqual([...r.utfall.langder].sort(), [2900, 3000]);
  assert.deepEqual(r.fil.strackor.map((s) => s.id), ["276-01-1", "276-01-2"]);   // north to south
  assert.equal(MELLANRUM_M, 5000);
});

test("viltröstens fil: en bit utan vägnummer får vara mellanrum, en annan väg får det inte", () => {
  const heta = [het([[0, 0], [0, 3000]]), het([[0, 5000], [0, 8000]])];
  const med = (nr: string) => bygg([vag("E22", [[0, 0], [0, 3000]]), vag(nr, [[0, 3000], [0, 5000]]), vag("E22", [[0, 5000], [0, 8000]])], heta);
  assert.deepEqual(med("").utfall.langder, [8000]);
  assert.deepEqual(med("125").utfall.langder, [3000, 3000]);
});

test("viltröstens fil: under två kilometer utelämnas, och en väg utan nummer har ingen sträcka", () => {
  const l = [vag("276", [[0, 0], [0, 1900]]), vag("", [[5000, 0], [5000, 4000]]), vag("280", [[9000, 0], [9000, 2100]])];
  const r = bygg(l, [het([[0, 0], [0, 1900]]), het([[5000, 0], [5000, 4000]]), het([[9000, 0], [9000, 2100]])]);
  assert.deepEqual(r.fil.strackor.map((s) => s.vag), ["280"]);
  assert.deepEqual([r.utfall.hopslagna, r.utfall.korta], [2, 1]);
  assert.equal(MIN_STRACKA_M, 2000);
});

test("viltröstens fil: bara det som ligger på en utmärkt linje är med", () => {
  // Two of five points on the hotspot are too few, three are enough; a hotspot 40 m beside the road is another road's.
  const l = [vag("276", [[0, 0], [0, 10000]])];
  assert.equal(bygg(l, [het([[0, 0], [0, 4000]])]).fil.strackor.length, 0);
  assert.equal(bygg(l, [het([[0, 0], [0, 6000]])]).fil.strackor.length, 1);
  assert.equal(bygg(l, [het([[40, 0], [40, 10000]])]).fil.strackor.length, 0);
});

test("viltröstens fil: nummer från 500 och uppåt är olika vägar i olika län, lägre nummer är samma", () => {
  const h = [het([[0, 0], [0, 3000]]), het([[0, 3000], [0, 6000]])];
  const par = (nr: string) => bygg([vag(nr, [[0, 0], [0, 3000]], { k: "0188" }), vag(nr, [[0, 3000], [0, 6000]], { k: "0380" })], h);
  assert.deepEqual(par("1052").fil.strackor.map((s) => s.id), ["1052-01-1", "1052-03-1"]);
  assert.deepEqual(par("77").utfall.langder, [6000]);
});

test("viltröstens fil: motorvägens två körbanor är en sträcka, och linjen följer en av dem", () => {
  const typ = "Motorväg", syd: P[] = [[0, 0], [30, 400], [30, 5600], [0, 6000]], nord: P[] = [[0, 0], [-30, 400], [-30, 5600], [0, 6000]];
  const r = bygg([vag("E4", syd, { typ }), vag("E4", nord, { typ })], [het(syd), het(nord)]);
  assert.equal(r.fil.strackor.length, 1);
  assert.ok(Math.abs(r.utfall.langder[0] - 6002) <= 2, String(r.utfall.langder[0]));
});

test("viltröstens fil: ett avbrott i kartan på under 300 meter delar inte en sträcka", () => {
  const h = [het([[0, 0], [0, 3000]]), het([[0, 3200], [0, 6200]])];
  const r = bygg([vag("276", [[0, 0], [0, 3000]]), vag("276", [[0, 3200], [0, 6200]])], h);
  assert.deepEqual(r.utfall.langder, [6260]);   // the break counts 1.3 times its straight length
});

test("viltröstens fil: samma fil vilken ordning raderna än kommer i", () => {
  const l = [vag("276", [[0, 0], [0, 3000]]), vag("276", [[0, 3000], [0, 7900]]), vag("276", [[0, 7900], [0, 11000]]), vag("1052", [[4000, 0], [4000, 5000]])];
  const h = [het([[0, 0], [0, 3000]]), het([[0, 7900], [0, 11000]]), het([[4000, 0], [4000, 5000]])];
  const a = bygg(l, h).fil.strackor, b = bygg([...l].reverse(), [...h].reverse()).fil.strackor;
  assert.deepEqual(a.map((s) => [s.id, s.vag]), b.map((s) => [s.id, s.vag]));
});

test("viltröstens fil: linjen förenklas men ligger inom tio meter från vägen", () => {
  const kurva: P[] = Array.from({ length: 401 }, (_, i) => [3000 * Math.cos(i / 200), 3000 * Math.sin(i / 200)]);
  const enkel = forenkla(kurva, 10);
  assert.ok(enkel.length < 40 && enkel.length > 5, String(enkel.length));
  for (const p of kurva) {
    const d = Math.min(...enkel.slice(1).map((b, i) => {
      const a = enkel[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
    }));
    assert.ok(d <= 10, `${d} m`);
  }
  const r = bygg([vag("276", kurva)], [het(kurva)]);
  assert.ok(r.utfall.storstaFelM < 20, `${r.utfall.storstaFelM} m på ${r.utfall.langder[0]} m`);
});

test("viltröstens fil: vägarna intill en sträcka är med som linjer utan nummer (#1197)", () => {
  // Road 276 is a stretch from south to north. In metres east of it: an old road at 100 m for 4 km that then turns away, a road at
  // 400 m, the unnumbered road that crosses, and 276 itself beyond the end of the hotspot.
  const l = [
    vag("276", [[0, 0], [0, 10000]]), vag("276", [[0, 10000], [0, 14000]]),
    vag("832", [[100, 1000], [100, 5000], [3000, 5000]]), vag("833", [[400, 0], [400, 10000]]), vag("", [[-2000, 7000], [2000, 7000]]),
  ];
  const r = bygg(l, [het([[0, 0], [0, 10000]])]), faror = viltstrackHazards(r.fil);
  assert.deepEqual(faror.map((h) => h.road), ["276", "", ""]);
  const m = faror.slice(1).map((h) => h.line.map(([lon, lat]) => tillSweref(lon, lat)).map(([x, y]) => [Math.round((x - O[0]) / 50) * 50 + 0, Math.round((y - O[1]) / 50) * 50 + 0]));
  assert.deepEqual(m.map((x) => x.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])), [[[-150, 7000], [150, 7000]], [[100, 1000], [100, 5000], [150, 5000]]]);
  assert.ok(Math.abs(r.utfall.tystaKm - 4.35) < 0.1, String(r.utfall.tystaKm));
  assert.deepEqual(bygg([...l].reverse(), [het([[0, 0], [0, 10000]])]).fil.tysta.length, 2);
});

test("viltröstens fil: en bit utan nummer som ingår i sträckan är inte en väg intill", () => {
  const l = [vag("E22", [[0, 0], [0, 3000]]), vag("", [[0, 3000], [0, 5000]]), vag("E22", [[0, 5000], [0, 8000]])];
  const r = bygg(l, [het([[0, 0], [0, 3000]]), het([[0, 5000], [0, 8000]])]);
  assert.deepEqual([r.utfall.langder, r.fil.tysta], [[8000], []]);
});
