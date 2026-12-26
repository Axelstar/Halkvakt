import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { AlertEngine } from "../engine/src/engine.ts";
import { solhojdDeg } from "../engine/src/sol.ts";
import { viltstrackHazards } from "../engine/src/viltstrackfil.ts";
import type { Alert, Fix, Hazard } from "../engine/src/types.ts";

// Viltrösten i motorn (docs/TROSKLAR-VILT.md, DECISIONS #1190). Reglerna själva ligger fast i vektorerna v93–v104; här prövas läsaren,
// solen och att ingen annan varning ändras.
const KVALL = Date.UTC(2026, 11, 26, 20) / 1000;
interface Vektor { name: string; hazards: Hazard[]; trace: Fix[]; updates?: { atT: number; hazards: Hazard[] }[]; config?: Record<string, number> }
const las = (u: URL) => JSON.parse(readFileSync(u, "utf8"));

test("viltsträckprovet: TS-läsaren ger varje falls väntade sträckor", () => {
  const prov = las(new URL("../engine/fixtures/viltstrackprov.json", import.meta.url));
  assert.ok(prov.fall.length >= 12, "provfilen har sina fall");
  for (const f of prov.fall) {
    const faror = viltstrackHazards(f.fil);
    assert.ok(faror.every((h) => h.kind === "viltstracka"));
    assert.deepEqual(faror.map(({ id, road, line }) => ({ id, road, line })), f.vantat, `${f.namn}: ${f._varfor}`);
  }
  assert.deepEqual(viltstrackHazards(null), []);
});

test("solen: upp- och nedgångens minut stämmer med almanackans på fyra platser", () => {
  // Minutes of the day (UTC) when the sun passes −0.833°. The expected minutes come from another formula, Spencer's series, which the
  // back test of the voice used (26 December 2026): Stockholm 26 December 7.45 and 13.52, midsummer 1.31 and 20.08; Malmö at the
  // spring equinox 5.12 and 17.21.
  const passager = (lon: number, lat: number, dag: number) => {
    const ut: number[] = [];
    for (let m = 1; m <= 1440; m++) if ((solhojdDeg(dag + (m - 1) * 60, lon, lat) < -0.833) !== (solhojdDeg(dag + m * 60, lon, lat) < -0.833)) ut.push(m);
    return ut;
  };
  const nara = (fick: number[], vantat: number[]) => assert.ok(fick.length === vantat.length && fick.every((m, i) => Math.abs(m - vantat[i]) <= 2), `${fick} mot ${vantat}`);
  nara(passager(18.07, 59.33, Date.UTC(2026, 11, 26) / 1000), [465, 832]);
  nara(passager(18.07, 59.33, Date.UTC(2026, 5, 21) / 1000), [91, 1208]);
  nara(passager(13.0, 55.6, Date.UTC(2026, 2, 20) / 1000), [312, 1041]);
  // Kiruna: the sun is down all day at Christmas and up all night at midsummer.
  assert.deepEqual(passager(20.22, 67.86, Date.UTC(2026, 11, 26) / 1000), []);
  assert.ok(solhojdDeg(Date.UTC(2026, 11, 26, 11) / 1000, 20.22, 67.86) < -0.833);
  assert.deepEqual(passager(20.22, 67.86, Date.UTC(2026, 5, 21) / 1000), []);
  assert.ok(solhojdDeg(Date.UTC(2026, 5, 21, 23) / 1000, 20.22, 67.86) > -0.833);
});

test("viltrösten tystar, försenar eller ändrar ingen annan varning (§5.1, grind V-A)", () => {
  // Every shared vector and the Skåne drive, in the dark, with and without stretches that cover the whole drive. A stretch for every
  // twentieth fix, so that the voice also gets many calls: its own silences are switched off in half of the runs.
  const dir = new URL("../engine/vectors/", import.meta.url);
  const filer = readdirSync(dir).filter((f) => f.endsWith(".json") && !f.includes("_vilt_")).map((f) => new URL(f, dir));
  filer.push(new URL("../engine/fixtures/skane_vag108.json", import.meta.url));
  let rop = 0, andra = 0;
  for (const fil of filer) {
    const v: Vektor = las(fil), trace = v.trace.map((f) => ({ ...f, utcS: KVALL + f.t }));
    const strackor: Hazard[] = [];
    for (let i = 0; i + 1 < trace.length; i += 20) {
      const del = trace.slice(i, i + 41).filter((_, k) => k % 5 === 0).map((f) => [f.lon, f.lat] as [number, number]);
      if (del.length > 1) strackor.push({ id: `vst:${i}`, kind: "viltstracka", road: "276", line: del });
    }
    for (const cfg of [{}, { viltMinKvarM: 0, viltUpprepaKvarM: 0, viltUpprepaS: 0, viltVantaS: 0, viltPaGrader: 90 }]) {
      const kor = (extra: Hazard[]): Alert[] => {
        const e = new AlertEngine([...v.hazards, ...extra], { ...v.config, ...cfg }), ut: Alert[] = [], byten = [...(v.updates ?? [])];
        for (const f of trace) {
          while (byten.length && f.t >= byten[0].atT) e.updateHazards([...byten.shift()!.hazards, ...extra]);
          const a = e.step(f);
          if (a) ut.push(a);
        }
        return ut;
      };
      const utan = kor([]), med = kor(strackor);
      assert.deepEqual(med.filter((a) => a.kind !== "viltstracka"), utan, `${v.name}: en annan varning ändrades`);
      rop += med.length - utan.length; andra += utan.length;
    }
  }
  assert.ok(rop >= 100 && andra >= 100, `för få varningar att jämföra: ${rop} viltrop och ${andra} andra`);
});

/** Due north along longitude 15 at 80 km/h from latitude 58, in the dark; m is metres north of the start. */
const vid = (t: number, m: number, o: { ost?: number } = {}): Fix => ({ t, utcS: KVALL + t, lon: 15 + (o.ost ?? 0) / 59_000, lat: 58 + m / 111_320, speedKmh: 80, headingDeg: 0 });
const STRACKA: Hazard = { id: "vst:276-1", kind: "viltstracka", road: "276", line: [[15, 58], [15, 58 + 40_000 / 111_320]] };

test("den som lämnar vägen och kommer tillbaka får ropet igen först efter 20 minuter (§4)", () => {
  const kor = (borta: number) => {
    const e = new AlertEngine([STRACKA]), ut: Alert[] = [];
    // 6 km on the stretch, `borta` seconds on a road 2 km east of it, and back on it.
    for (let t = 0; t <= 270; t++) { const a = e.step(vid(t, t * 22.2)); if (a) ut.push(a); }
    for (let t = 271; t < 271 + borta; t++) { const a = e.step(vid(t, t * 22.2, { ost: 2000 })); if (a) ut.push(a); }
    for (let t = 271 + borta; t < 291 + borta; t++) { const a = e.step(vid(t, t * 22.2)); if (a) ut.push(a); }
    return ut.map((a) => a.t);
  };
  assert.deepEqual(kor(600), [0]);
  assert.deepEqual(kor(1000), [0, 1271]);
});

test("två lägesfiler i rad med samma sträcka ger inget nytt rop", () => {
  const e = new AlertEngine([STRACKA]), ut: Alert[] = [];
  for (let t = 0; t <= 600; t++) {
    if (t % 100 === 50) e.updateHazards([{ ...STRACKA }]);
    const a = e.step(vid(t, t * 22.2));
    if (a) ut.push(a);
  }
  assert.deepEqual(ut.map((a) => [a.t, a.text]), [[0, "Många viltolyckor på väg 276 de närmaste 40 kilometerna."]]);
});
