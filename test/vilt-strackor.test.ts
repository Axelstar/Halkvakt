import { test } from "node:test";
import assert from "node:assert/strict";
import { bygg, langd, linjer, mitt, tillSweref, tillWgs, NARA_M, type Hotrad, type Lankrad, type P } from "../publish/vilt-strackor.ts";
import type { Kommun } from "../publish/vilt-aggregat.ts";

// Kort #687, DECISIONS #1093 and #1094. Every row below is made up.

/** A GeoPackage geometry: the header, and the parts as a MultiLineString (or one LineString), in the ways a file can write them. */
function gp(delar: P[][], o: { enkel?: boolean; z?: "iso" | "ewkb"; be?: boolean; ruta?: boolean } = {}): Uint8Array {
  const le = !o.be, dim = o.z ? 3 : 2;
  const typ = (t: number) => (o.z === "iso" ? 1000 + t : o.z === "ewkb" ? (0x80000000 | t) >>> 0 : t);
  const b = new Uint8Array(8 + (o.ruta ? 32 : 0) + 9 + delar.reduce((s, d) => s + 9 + d.length * 8 * dim, 0));
  const dv = new DataView(b.buffer);
  b[0] = 0x47; b[1] = 0x50; b[3] = 1 | (o.ruta ? 2 : 0);
  dv.setInt32(4, 3006, true);
  let p = 8 + (o.ruta ? 32 : 0);
  const huvud = (t: number) => { dv.setUint8(p, le ? 1 : 0); dv.setUint32(p + 1, typ(t), le); p += 5; };
  if (!o.enkel) { huvud(5); dv.setUint32(p, delar.length, le); p += 4; }
  for (const d of delar) {
    huvud(2); dv.setUint32(p, d.length, le); p += 4;
    for (const [x, y] of d) { dv.setFloat64(p, x, le); dv.setFloat64(p + 8, y, le); if (o.z) dv.setFloat64(p + 16, 99, le); p += 8 * dim; }
  }
  return b.subarray(0, p);
}

test("viltsträckorna: SWEREF 99 TM och WGS84, åt båda hållen", () => {
  // The same to the millimetre as the measurement script's own implementation (scripts/matningar/vilt-steg0-2026-11-13.ts), 10/12.
  const [E1, N1] = tillSweref(12.75, 55);
  assert.ok(Math.abs(E1 - 356083.438) < 0.002 && Math.abs(N1 - 6097106.672) < 0.002, `${E1} ${N1}`);
  const [E2, N2] = tillSweref(21, 69);
  assert.ok(Math.abs(E2 - 739639.195) < 0.002 && Math.abs(N2 - 7666089.698) < 0.002, `${E2} ${N2}`);
  assert.ok(Math.abs(tillSweref(15, 60)[0] - 500_000) < 1e-6);   // on the central meridian
  for (const [lon, lat] of [[11.1, 55.4], [15, 60], [18.7033, 59.758], [24, 68.9]]) {
    const [lo, la] = tillWgs(...tillSweref(lon, lat));
    assert.ok(Math.abs(lo - lon) < 1e-9 && Math.abs(la - lat) < 1e-9, `${lon} ${lat} -> ${lo} ${la}`);
  }
});

test("viltsträckorna: geometrin läses som filen skriver den, och annat ger en tom lista", () => {
  const a: P[] = [[500000, 6600000], [500300, 6600400]], b: P[] = [[501000, 6601000], [501000, 6601100], [501000, 6601300]];
  assert.deepEqual(linjer(gp([a, b], { ruta: true })), [a, b]);       // as Trafikverket's file: an envelope, little endian, two dimensions
  assert.deepEqual(linjer(gp([a], { enkel: true })), [a]);
  assert.deepEqual(linjer(gp([a, b], { z: "iso" })), [a, b]);
  assert.deepEqual(linjer(gp([a, b], { z: "ewkb", be: true })), [a, b]);
  assert.deepEqual(linjer(gp([a, b]).subarray(0, 40)), []);            // ends too early
  assert.deepEqual(linjer(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])), []);
  const punkt = gp([a], { enkel: true });
  new DataView(punkt.buffer).setUint32(9, 1, true);                    // a Point, not a line
  assert.deepEqual(linjer(punkt), []);
});

test("viltsträckorna: mitten ligger halvvägs längs den längsta delen", () => {
  const kort: P[] = [[0, 0], [100, 0]], lang: P[] = [[1000, 0], [1000, 300], [1400, 300]];
  assert.equal(langd([kort, lang]), 800);
  assert.deepEqual(mitt([kort, lang]), [1050, 300]);
  assert.equal(mitt([[[5, 5]]]), null);
  assert.deepEqual(mitt([[[5, 5], [5, 5]]]), [5, 5]);
});

// Two counties side by side, with one municipality each. The border between them runs along longitude 17.
const A: Kommun = { k: "0199", n: "Aby", c: [16.9, 60.05], p: [[[16.5, 60], [17, 60], [17, 60.2], [16.5, 60.2], [16.5, 60]]] };
const B: Kommun = { k: "0399", n: "Bestad", c: [17.25, 60.1], p: [[[17, 60], [17.5, 60], [17.5, 60.2], [17, 60.2], [17, 60]]] };
/** A straight line in SWEREF between two places given in WGS84, with a point every 50 m or so. */
function linje(fran: P, till: P): P[] {
  const a = tillSweref(...fran), b = tillSweref(...till), n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 50));
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as P);
}
const lank = (id: number, lan: string, vag: string, l: P[], mer: Partial<Lankrad> = {}): Lankrad => {
  const m = langd([l]);
  return { id, n: 10, frek: 10 / ((m / 1000) * 5), langd: m, vag, typ: "Landsväg", lan, geom: gp([l], { ruta: true }), ...mer };
};
const hot = (id: number, lan: string, l: P[], mer: Partial<Hotrad> = {}): Hotrad =>
  ({ id, n: 12, nHot: 20, frek: 2.4, langd: langd([l]), rangRiket: 7, rangLan: 2, lan, arter: { "rådjur": 11, "älg": 1 }, geom: gp([l], { ruta: true }), ...mer });

test("viltsträckorna: länkarna placeras i sin kommun, inom länet som Trafikverket anger", () => {
  const iA = linje([16.7, 60.1], [16.72, 60.1]);
  const overGransen = linje([16.99, 60.05], [17.05, 60.05]);          // most of it in Bestad's area, but the row says Aby's county
  const langtBort = linje([14, 58], [14.01, 58]);
  const f = bygg([
    lank(1, "Stockholms län", "76", iA),
    lank(2, "Stockholms län", "E4", overGransen),
    lank(3, "Stockholms län", "E18", linje([16.9, 60.15], [17.4, 60.15])),   // crosses the county border: once per county in the file,
    lank(3, "Uppsala län", "E18", linje([16.9, 60.15], [17.4, 60.15])),      // and its middle lies in the second county's municipality
    lank(4, "Stockholms län", "", langtBort),                          // in the county by name, but far from its municipality
    lank(5, "Ingenstans län", "1", iA),
    lank(6, "Stockholms län", "2", iA, { langd: 0.5 }),                // shorter than the declared range
    lank(7, "Stockholms län", "3", iA, { geom: new Uint8Array([71, 80, 0, 1]) }),
    lank(8, "Stockholms län", "4", [[100, 100], [200, 200]]),          // coordinates that are not in Sweden
  ], [], [A, B], [2020, 2024]);
  assert.deepEqual(f.utfall.lankar, {
    rader: 9, dubbla: 1, utanfor_spann: 2, utan_geometri: 1, okant_lan: 1, yta: 2, reserv: 1, utan_kommun: 1, over_lansgrans: 1, langd_avviker: 0,
  });
  assert.deepEqual(f.lankar.map((l) => `${l.vag}:${l.k}`), ["76:0199", "E4:0199", "E18:0399", ":"]);
  const forsta = f.lankar[0];
  assert.equal(forsta.langd, Math.round(langd([iA])));
  assert.deepEqual(forsta.g[0][0], [16.7, 60.1]);                      // back in WGS84, five decimals
  assert.equal(forsta.frek, Math.round((10 / ((langd([iA]) / 1000) * 5)) * 1000) / 1000);
  assert.deepEqual([f.period, f.licens], [[2020, 2024], "CC0"]);
});

test("viltsträckorna: en hotspot får vägen från närmaste länk, om en ligger nära", () => {
  const vag76 = linje([16.7, 60.1], [16.76, 60.1]), vagE4 = linje([16.8, 60.02], [16.8, 60.08]);
  const langs76 = linje([16.71, 60.1001], [16.74, 60.1001]);           // some ten metres beside road 76
  const ensam = linje([16.6, 60.19], [16.61, 60.19]);                  // ten kilometres from both roads
  const f = bygg([lank(1, "Stockholms län", "76", vag76), lank(2, "Stockholms län", "E4", vagE4, { typ: "Motorväg" })], [
    hot(40, "Stockholms län", langs76),
    hot(40, "Stockholms län", linje([16.8, 60.03], [16.8, 60.05]), { n: 8 }),   // the same hotspot's other road
    hot(41, "Stockholms län", ensam),
    hot(42, "Stockholms län", langs76, { nHot: 9_999 }),               // more accidents than the declared range
  ], [A, B], [2020, 2024]);
  assert.deepEqual(f.hotspots.map((h) => `${h.id}:${h.vag}:${h.typ}:${h.k}`), ["40:76:Landsväg:0199", "40:E4:Motorväg:0199", "41:::0199"]);
  assert.equal(f.utfall.hotspots.utan_vag, 1);
  assert.equal(f.utfall.hotspots.utanfor_spann, 1);
  assert.deepEqual(f.hotspots[0].rang, { riket: 7, lan: 2 });
  assert.deepEqual(f.hotspots[0].arter, { "rådjur": 11, "älg": 1 });
  assert.equal(NARA_M, 1000);
});
