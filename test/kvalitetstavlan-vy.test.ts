// Månadsuppföljningen på admin.halkvakt.se (kort #682, DECISIONS #973 och #990): den relativa risken med minsta antalet och
// intervallen (TROSKLAR-KVALITETSTAVLAN §6, §7), perioderna säsong och månad, och att inget annat mått följer med i svaret.
import { test } from "node:test";
import assert from "node:assert/strict";
import { type KvRad, LAGER, kvalitetVy, period } from "../supabase/functions/admin/kvalitetsvy.ts";

const r = (dag: string, lager: string, kalla: string, matt: string, n: number, k: number): KvRad => ({ dag, lager, kalla, matt, n, k });
const dagar = (fran: string, antal: number) => Array.from({ length: antal }, (_, i) => new Date(Date.parse(fran + "T00:00:00Z") + i * 864e5).toISOString().slice(0, 10));

test("period: den relativa risken är takten under varning delad med takten utan, och kräver 20 olyckor under varning", () => {
  const rader = dagar("2026-11-02", 10).flatMap((d) => [
    r(d, "HV", "OL", "risk_varn", 1e5, 2), r(d, "HV", "OL", "risk_utan", 1e6, 1),
    r(d, "A1", "OL", "risk_varn", 1e5, 1), r(d, "A1", "OL", "risk_utan", 1e6, 1)]);
  const p = period("t", "t", rader);
  assert.ok(Math.abs(p.risk.HV.varde! - 20) < 1e-9);
  // Alla dygn är lika, så varje dragning ger samma tal och intervallet saknar bredd.
  assert.ok(Math.abs(p.risk.HV.lo! - 20) < 1e-9 && Math.abs(p.risk.HV.hi! - 20) < 1e-9);
  assert.deepEqual([p.risk.HV.kV, p.risk.HV.nV, p.risk.HV.kU, p.risk.HV.nU], [20, 1e6, 10, 1e7]);
  assert.equal(p.risk.A1.kV, 10);
  assert.equal(p.risk.A1.varde, null);
  assert.equal(p.risk.A1.lo, null);
});

test("period: varje lager har en rad, också utan underlag, och svaret bär varken färg eller de borttagna måtten", () => {
  const rader = dagar("2026-11-02", 3).flatMap((d) => [
    r(d, "HV", "OL", "risk_varn", 1e5, 9), r(d, "HV", "OL", "risk_utan", 1e6, 3),
    r(d, "HV", "FR", "tackning", 10, 9), r(d, "-", "FR", "bas", 100, 5), r(d, "A2", "FR", "traff", 10, 3)]);
  const p = period("t", "t", rader);
  assert.deepEqual(Object.keys(p.risk), LAGER);
  assert.deepEqual(p.risk.R, { nV: 0, kV: 0, nU: 0, kU: 0, varde: null, lo: null, hi: null });
  assert.deepEqual(Object.keys(p).sort(), ["dygn", "fran", "id", "namn", "risk", "till", "underlag"]);
  assert.deepEqual(Object.keys(p.risk.HV).sort(), ["hi", "kU", "kV", "lo", "nU", "nV", "varde"]);
  // De andra måtten ligger kvar i tabellen men ändrar inte risken.
  assert.ok(Math.abs(p.risk.HV.varde! - 30) < 1e-9);
});

test("period: underlaget räknar lägesfilens versioner och dygnen utan fil", () => {
  const [d1, d2, d3] = dagar("2026-11-02", 3);
  const p = period("t", "t", [r(d1, "-", "LF", "underlag", 144, 0), r(d2, "HV", "OL", "risk_utan", 1e6, 1), r(d3, "-", "LF", "underlag", 140, 0)]);
  assert.equal(p.dygn, 3);
  assert.deepEqual(p.underlag, { versioner: 284, dygnUtanFil: 1 });
});

test("kvalitetVy: säsongen och varje månad med den senaste först, utan veckor, och samma rader ger samma intervall", () => {
  const rader = dagar("2026-10-25", 14).flatMap((d, i) => [r(d, "HV", "OL", "risk_varn", 1e5, i % 3 ? 4 : 1), r(d, "HV", "OL", "risk_utan", 1e6, 2)]);
  const a = kvalitetVy(rader), b = kvalitetVy(rader);
  assert.deepEqual(a.perioder.map((p) => [p.id, p.namn]), [["sasong", "Säsongen"], ["2026-11", "November 2026"], ["2026-10", "Oktober 2026"]]);
  assert.deepEqual([a.fran, a.till], ["2026-10-25", "2026-11-07"]);
  assert.deepEqual([a.perioder[0].dygn, a.perioder[1].dygn, a.perioder[2].dygn], [14, 7, 7]);
  assert.deepEqual([a.perioder[1].fran, a.perioder[1].till], ["2026-11-01", "2026-11-07"]);
  assert.equal(a.perioder[0].risk.HV.kV, a.perioder[1].risk.HV.kV + a.perioder[2].risk.HV.kV);
  assert.deepEqual(a.perioder[0].risk.HV, b.perioder[0].risk.HV);
  assert.deepEqual(kvalitetVy([]), { fran: null, till: null, perioder: [] });
});
