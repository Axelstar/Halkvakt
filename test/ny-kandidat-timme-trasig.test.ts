// The new candidate's hour (ny-kandidat-timme.yml): when part A succeeded after the slot and PH is still missing, the reserve says
// TRASIG — the chain is broken, not late. The old form logged a warning and ended green, so no watcher saw it: mätvakten (vakthund 6a)
// reads only a run's conclusion. The frozen candidate's flow (kandidat-timme.yml) has always ended red in the same state.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const las = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

/** The text of one branch of the reserve's `case`, from its label to its `;;`. */
const gren = (y: string, etikett: string): string => {
  const i = y.indexOf(`${etikett})`, y.indexOf('case "$BESLUT" in'));
  assert.ok(i > 0, `the reserve has a branch ${etikett}`);
  return y.slice(i, y.indexOf(";;", i));
};

test("TRASIG in the new candidate's hour ends the run red, after the hour is logged as silent", () => {
  const y = las(".github/workflows/ny-kandidat-timme.yml");
  const trasig = gren(y, "trasig");
  assert.match(trasig, /\bexit 1\s*$/u, "the TRASIG branch exits non-zero, so the run is red");
  assert.match(trasig, /::error title=TRASIG::/u, "the TRASIG branch is an error, not a warning");
  assert.doesNotMatch(trasig, /::warning/u, "the old form only warned");
  // The hour is logged as silent before the reserve decides, so a red run never leaves the hour unlogged.
  const logga = y.indexOf("ny-kandidat-db.ts logga 2>&1"), reserv = y.indexOf('case "$BESLUT" in');
  assert.ok(logga > 0 && logga < reserv, "the hour is logged before the reserve's decision");
});

test("the reserve's other branches stay green: a late or restarted part A is not a broken chain", () => {
  const y = las(".github/workflows/ny-kandidat-timme.yml");
  for (const etikett of ["starta", "hoppa", "*"]) assert.doesNotMatch(gren(y, etikett), /\bexit [1-9]/u, `${etikett} does not fail the run`);
});

test("the frozen candidate's hour has the same rule, so the two flows agree", () => {
  assert.match(gren(las(".github/workflows/kandidat-timme.yml"), "trasig"), /\bexit 1\s*$/u);
});
