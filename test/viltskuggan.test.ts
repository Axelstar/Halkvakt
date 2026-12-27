import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { AlertEngine } from "../engine/src/engine.ts";
import { solhojdDeg } from "../engine/src/sol.ts";
import type { Alert, Fix, Hazard, ViltstrackaHazard } from "../engine/src/types.ts";
import { korLangs } from "../publish/synk-core.ts";
import { lasRutterOsrm } from "../scripts/favoritprov-synk.ts";
import { GRANS, kvarLangsRutten, las, naraRutten, resa, skillnad, spencerDeg, vagFacit, type Resa, type Rop, type Rutt } from "../scripts/matningar/viltskuggan-2026-12-27.ts";

// Viltröstens tysta prov (grind V-A, docs/TROSKLAR-VILT.md §7): facit och läsningen mot gränserna.
type P = [number, number];
const KVALL = Date.UTC(2026, 11, 26, 20) / 1000, DAG = Date.UTC(2026, 11, 26, 11) / 1000;
/** Rakt norrut längs 15° från 58°; m är meter norr om starten. */
const p = (m: number, ost = 0): P => [15 + ost / 59_000, 58 + m / 111_195];
const kor = (l: P[]) => korLangs(l);
const rutt = (linje: P[], strackor: ViltstrackaHazard[], vag: string): Rutt => { const { fixar, langs } = kor(linje); return { namn: "Prov", hall: 0, fixar, langs, strackor, vagar: fixar.map(() => vag), kvar: new Map() }; };
const s276: ViltstrackaHazard = { id: "vst:276-1", kind: "viltstracka", road: "276", line: [p(2_000), p(19_000)] };

test("solen: Spencers formel och motorns skiljer sig högst toleransens 0,4 grader i hela landet, hela året", () => {
  let storst = 0;
  for (let d = 0; d < 365; d += 3) for (let h = 0; h < 24; h++) for (const [lon, lat] of [[13, 55.6], [18, 59.3], [20.2, 67.9]]) {
    const t = Date.UTC(2027, 0, 1 + d, h) / 1000;
    storst = Math.max(storst, Math.abs(spencerDeg(t, lon, lat) - solhojdDeg(t, lon, lat)));
  }
  assert.ok(storst <= 0.4, `störst ${storst.toFixed(3)}`);
});

test("vägen: närmaste länk åt samma håll, inte den korsande, och det vanligaste numret i fönstret", () => {
  const { fixar } = kor([p(0), p(10_000)]);
  const facit = vagFacit([
    { vag: "276", g: [[p(-500, 5), p(6_000, 5)]] },
    { vag: "", g: [[p(6_000, 5), p(10_500, 5)]] },
    { vag: "1130", g: [[p(3_000, -2_000), p(3_000, 2_000)]] },       // korsar
    { vag: "888.1", g: [[p(-500, 45), p(10_500, 45)]] },             // går bredvid, 40 m längre bort
  ], [fixar, fixar])[1];
  assert.equal(facit[27], "276", "vid korsningen");
  assert.equal(facit[10], "276");
  assert.equal(facit[80], "", "en väg utan nummer");
  assert.deepEqual(vagFacit([{ vag: "888.1", g: [[p(-500, 45), p(10_500, 45)]] }], [fixar])[0][40], "888", "numret efter punkten hör inte till vägen");
  assert.equal(vagFacit([], [fixar])[0][5], "?");
});

test("kilometrarna: vägen som är kvar mäts längs rutten, åt båda hållen, och saknas när rutten svänger av", () => {
  const dit = kor([p(0), p(25_000)]), hem = kor([p(25_000), p(0)]), av = kor([p(0), p(10_000), p(10_000, 9_000)]);
  /** Vägen kvar från läget närmast efter m meter, och den väntade: rutten till `slut` meter från starten. Lägena ligger 111 m isär. */
  const nara = (r: typeof dit, m: number, slut: number) => { const i = r.langs.findIndex((x) => x >= m), v = kvarLangsRutten(s276.line, r.fixar, r.langs, i); return v !== null && Math.abs(v - (slut - r.langs[i])) < 120; };
  assert.ok(nara(dit, 4_000, 19_000)); assert.ok(nara(hem, 10_000, 23_000));
  assert.equal(kvarLangsRutten(s276.line, av.fixar, av.langs, 36), null);
  // Vägen svänger mer än sträckfilens linje: facit är rutten, inte linjen.
  const krok = kor([p(0), p(8_000), p(8_000, 150), p(12_000, 150), p(12_000), p(25_000)]);
  assert.ok(nara(krok, 4_000, 19_300) && !nara(krok, 4_000, 19_000));
});

test("resan: ett rop i mörker med rätt väg och kilometer, inget i dagsljus, och kilometrarna i mörker räknas", () => {
  const r = rutt([p(0), p(25_000)], [s276], "276"), natt = resa(r, [], KVALL), dag = resa(r, [], DAG);
  assert.equal(natt.rop.length, 1);
  // The stretch is 17 km, and the voice waits until 500 m of it has been followed (#1197); the fixes lie 111 m apart.
  assert.equal(natt.rop[0].vag, "276"); assert.equal(natt.rop[0].km, 16); assert.ok(Math.abs(natt.rop[0].verkligM! - 16_450) < 200);
  assert.ok(natt.rop[0].sol < -20 && Math.abs(natt.morkM - 25_000) < 200 && natt.ljusM === 0);
  assert.equal(dag.rop.length, 0); assert.ok(dag.morkM === 0 && Math.abs(dag.ljusM - 25_000) < 200);
});

test("andra varningar: en skillnad i tid, ord eller antal syns, och viltropen räknas inte", () => {
  const a = (t: number, kind = "camera", text = "x") => ({ t, hazardId: `h${t}`, kind, distanceM: 1, text }) as Alert;
  assert.deepEqual(skillnad([a(1), a(2)], [a(1), a(5, "viltstracka"), a(2)]), []);
  assert.equal(skillnad([a(1), a(2)], [a(1)]).length, 1, "uteblev");
  assert.equal(skillnad([a(1)], [a(6)]).length, 2, "flyttades");
  assert.equal(skillnad([a(1)], [a(1, "camera", "y")]).length, 2, "andra ord");
  assert.deepEqual(skillnad([a(1), a(2)], [a(2), a(1)]), ["ordningen"]);
});

test("urvalet längs rutten ger samma varningar som alla faror", () => {
  // Skåneresans faror, och samma faror flyttade längre och längre bort: de som kan höras ska vara kvar.
  const v = JSON.parse(readFileSync(new URL("../engine/fixtures/skane_vag108.json", import.meta.url), "utf8")) as { hazards: Hazard[]; trace: Fix[] };
  const nara = naraRutten(v.hazards, v.trace);
  assert.ok(nara.length > 0);
  assert.deepEqual(new AlertEngine(nara).run(v.trace), new AlertEngine(v.hazards).run(v.trace));
  for (const f of readdirSync(new URL("../engine/vectors/", import.meta.url)).filter((x) => x.endsWith(".json"))) {
    const w = JSON.parse(readFileSync(new URL(`../engine/vectors/${f}`, import.meta.url), "utf8")) as { hazards: Hazard[]; trace: Fix[]; config?: Record<string, number> };
    assert.deepEqual(new AlertEngine(naraRutten(w.hazards, w.trace), w.config).run(w.trace), new AlertEngine(w.hazards, w.config).run(w.trace), f);
  }
  const langt: Hazard = { id: "seg:x", kind: "slippery_segment", line: [p(0, -40_000), p(0, 40_000)], meta: { code: 4, info: [] } };
  assert.deepEqual(naraRutten([langt], [{ t: 0, lon: 15, lat: 58, speedKmh: 80 }]), [langt], "en lång linje utan punkt i närheten");
});

test("läsningen: varje gräns i §7 fäller för sig, och ett prov utan underlag är oavgjort", () => {
  const namn = Object.keys(lasRutterOsrm());
  const rop = (o: Partial<Rop> = {}): Rop => ({ sek: 60, id: "vst:276-1", vag: "276", km: 17, verkligM: 17_300, facitVag: "276", sol: -20, ...o });
  const bygg = (o: Partial<Rop>[] = [], n = 4, resan: Partial<Resa> = {}): Resa[] => namn.map((x, i) =>
    ({ rutt: x, hall: 0, start: KVALL, morkM: 100_000, ljusM: 0, andra: { camera: 3 }, skillnader: [], rop: Array.from({ length: n }, (_, k) => rop(i === 0 ? o[k] : {})), ...(i === 0 ? resan : {}) }));
  const utfall = (r: Resa[]) => { const l = las(r); return [l.utfall, l.halls.a, l.halls.b, l.halls.c, l.halls.d]; };
  assert.deepEqual(utfall(bygg()), ["KLARAR", true, true, true, true]);
  assert.deepEqual(utfall(bygg([], 6)), ["FALLER", false, true, true, true], "takten 6 per 100 km");
  assert.deepEqual(utfall(bygg([], 4, { skillnader: ["en"] })), ["FALLER", true, false, true, true]);
  assert.deepEqual(utfall(bygg().map((r, i) => (i < 8 ? { ...r, rop: r.rop.map((x) => ({ ...x, verkligM: 18_100 })) } : r))), ["FALLER", true, true, false, true]);
  assert.deepEqual(utfall(bygg([{ sol: 3 }])), ["FALLER", true, true, true, false], "ett rop i dagsljus");
  assert.deepEqual(utfall(bygg([{ facitVag: "E4" }])), ["FALLER", true, true, true, false], "ett rop på fel väg");
  assert.equal(utfall(bygg().map((r) => ({ ...r, rop: r.rop.map((x) => ({ ...x, verkligM: null })) })))[0], "FALLER", "inget facit alls är inget godkänt");
  assert.equal(utfall(bygg().map((r) => ({ ...r, rop: r.rop.map((x, k) => (k ? { ...x, verkligM: null } : x)) })))[0], "OAVGJORT", "de flesta utan facit");
  assert.equal(utfall(bygg().map((r) => ({ ...r, andra: {} })))[0], "OAVGJORT", "inga andra varningar att störa");
  assert.equal(utfall(bygg().slice(0, 12))[0], "OAVGJORT", "för få rutter");
  // Medianen är huvudrutternas: C-rutterna får inte dra ner den.
  const c = bygg([], 6).map((r) => (r.rutt.startsWith("C ") ? { ...r, rop: [] } : r));
  assert.equal(las(c).a, 6);
});

test("gränserna är de som står i det signerade dokumentet", () => {
  const d = readFileSync(new URL("../docs/TROSKLAR-VILT.md", import.meta.url), "utf8");
  assert.match(d, /Rop per 100 km i mörker, medianen av skuggrutterna \| högst 5 \|/); assert.equal(GRANS.taktPer100, 5);
  assert.match(d, /Andra varningar som uteblir, flyttas eller ändras[^|]*\| 0 \|/); assert.equal(GRANS.andradeAndra, 0);
  assert.match(d, /Rop där det sagda kilometertalet är högst 1 km från det verkliga \| minst 95 % \|/); assert.equal(GRANS.kmFelM, 1000); assert.equal(GRANS.kmAndel, 0.95);
  assert.match(d, /Rop i dagsljus, eller på en annan väg än den sagda \| 0 \|/); assert.equal(GRANS.dagEllerFelVag, 0);
});
