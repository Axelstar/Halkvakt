// Domlarmet (DECISIONS #649; Bengt 1/12, väntelägen får en gräns): a verdict that waits (SPÄRRAD, OAVGJORT) becomes an issue that asks
// for a frist, and an outcome that comes back after another one alarms again, while the same outcome restated stays silent even after
// its issue was closed. Kodgrinden C stood SPÄRRAD for 35 days with no issue and no frist; a FALLER that returned after a KLARAR was
// silenced by its old, closed issue.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as D from "../scripts/domlarm.ts";

type Dom = { grind: string; utfall: "KLARAR" | "FALLER" | "LÄS" | "OAVGJORT" | "SPÄRRAD"; text: string };
const dom = (grind: string, utfall: Dom["utfall"], text = "t"): Dom => ({ grind, utfall, text });
const arende = (d: Dom) => `Grinden skrev …\n\n${D.MARK(d)}`;
const valda = (domar: Dom[], texter: string[]) => D.attLarma(domar, texter).map((d: Dom) => `${d.grind}:${d.utfall}`);

test("domlarmet: SPÄRRAD och OAVGJORT blir ärenden första gången", () => {
  assert.deepEqual(valda([dom("Kodgrinden C", "SPÄRRAD"), dom("NT", "OAVGJORT")], []), ["Kodgrinden C:SPÄRRAD", "NT:OAVGJORT"]);
});

test("domlarmet: samma utfall igen tiger, också efter att ärendet stängts", () => {
  assert.deepEqual(valda([dom("V-C", "FALLER"), dom("V-C", "FALLER")], [arende(dom("V-C", "FALLER"))]), []);
  assert.deepEqual(valda([dom("V-C", "FALLER"), dom("V-C", "FALLER")], []), ["V-C:FALLER"], "en gång i samma körning");
});

test("domlarmet: ett utfall som kommer tillbaka efter ett annat larmar igen", () => {
  // Newest first: FALLER (closed), then KLARAR, and now FALLER again.
  assert.deepEqual(valda([dom("V-C", "FALLER")], [arende(dom("V-C", "KLARAR")), arende(dom("V-C", "FALLER"))]), ["V-C:FALLER"]);
  // The newest issue is the grind's latest outcome: KLARAR after FALLER is silent when KLARAR is the newest.
  assert.deepEqual(valda([dom("V-C", "KLARAR")], [arende(dom("V-C", "KLARAR")), arende(dom("V-C", "FALLER"))]), []);
});

test("domlarmet: den bokförda domen är utgångsläget för en grind utan ärende", () => {
  assert.deepEqual(valda([dom("V-B", "FALLER")], []), [], "den bokförda domen igen tiger");
  assert.deepEqual(valda([dom("V-B", "SPÄRRAD")], []), ["V-B:SPÄRRAD"], "ett annat utfall än det bokförda larmar");
  assert.deepEqual(valda([dom("K-A", "FALLER")], [arende(dom("K-A", "FALLER"))]), [], "ärendet går före den bokförda domen (K-A KLARAR, sedan #1261 FALLER)");
});

test("domlarmet: en väntande dom ber om en frist, en fälld om bokföring", () => {
  for (const u of ["SPÄRRAD", "OAVGJORT"] as const) {
    const b = D.brodtext(dom("Kodgrinden C", u, "underlagsspärren"), "https://x/runs/1");
    assert.match(b, /docs\/fristerna\.json/, `${u}: fristen`);
    assert.match(b, /Stäng ärendet när fristen står i listan/);
    assert.ok(b.endsWith(D.MARK(dom("Kodgrinden C", u))), `${u}: markören sist`);
  }
  const f = D.brodtext(dom("V-C", "FALLER"), "https://x/runs/1");
  assert.doesNotMatch(f, /fristerna/);
  assert.match(f, /Bokför domen i DECISIONS/);
});

test("domlarmet: dagens grindar ger tre ärenden, alla spärrade", () => {
  // The latest DOMRAD of every grind flow (runs 26/11–1/12) and the three dom issues there are (#1176, #1261, #1384).
  const idag = [dom("Grind A", "KLARAR"), dom("K-A", "FALLER"), dom("R-A", "LÄS"), dom("R-B", "LÄS"), dom("T-A", "LÄS"), dom("V-A", "FALLER"),
    dom("V-B", "FALLER"), dom("Vägpunktsgrinden", "FALLER"), dom("Kodgrinden C", "SPÄRRAD"), dom("W-A B1", "SPÄRRAD"), dom("W-A B2", "SPÄRRAD"),
    dom("W-A sikt 2024/25 (olyckorna)", "FALLER")];
  const finns = [arende(dom("R-B", "LÄS")), arende(dom("K-A", "FALLER")), arende(dom("W-A sikt 2024/25 (olyckorna)", "FALLER"))];
  assert.deepEqual(valda(idag, finns), ["Kodgrinden C:SPÄRRAD", "W-A B1:SPÄRRAD", "W-A B2:SPÄRRAD"]);
});
