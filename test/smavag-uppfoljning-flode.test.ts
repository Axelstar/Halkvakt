// Kort #685: småvägsröstens uppföljning gick 08.36 UTC, före P-II:s dygnsfil, så ingen dygnsrapport 15–30/11 bar driftkontrollen, och
// ärendet läste bara dygnet som väntade. Provet håller flödet i den rättade formen: tiden efter filen, och larmet för varje räknat dygn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const las = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const flode = las(".github/workflows/kuvos-smavag-uppfoljning.yml");

test("#685 the follow-up starts after P-II's daily file, and no run writes a day before its file", () => {
  const puls = las("scripts/pulsklocka.ts").match(/namn: "puls-smavag-uppfoljning", schema: "(\d+) (\d+) \* \* \*"/u);
  assert.ok(puls, "the pulse job is in the list");
  const pulsMin = Number(puls[2]) * 60 + Number(puls[1]);
  // kuvos-stad's run for MET's 06Z analysis writes the file and finished 12.58–13.05 UTC on 17–30/11.
  assert.ok(pulsMin >= 13 * 60 + 30, `the pulse at ${puls[2]}:${puls[1]} UTC is before the file`);
  // The day is the one that ended at least 13.5 hours before the run, not "yesterday": GitHub's cron starts 8–13 hours late here,
  // often after midnight, and "yesterday" would then write the day that just ended before its file exists (2/12 sweep).
  const m = flode.match(/D="\$\{INDYGN:-\$\(date -u -d "-(\d+) hours -(\d+) minutes" \+%Y-%m-%d\)\}"/u);
  assert.ok(m, "the day is counted back from the run, not taken as yesterday");
  const bakat = (Number(m[1]) * 60 + Number(m[2])) * 60_000;
  const dygn = (t: string) => new Date(Date.parse(t) - bakat).toISOString().slice(0, 10);
  const hh = String(puls[2]).padStart(2, "0"), mm = String(puls[1]).padStart(2, "0");
  assert.equal(dygn(`2026-12-02T${hh}:${mm}:00Z`), "2026-12-01", "the pulse reports yesterday");
  for (const sen of ["2026-12-02T00:01:00Z", "2026-12-02T03:53:00Z", "2026-12-02T13:29:00Z"])
    assert.equal(dygn(sen), "2026-11-30", `a run at ${sen} must not report 1/12 before its file`);
  assert.equal(dygn("2026-12-02T22:41:00Z"), "2026-12-01", "a late reserve the same evening takes the day if the pulse failed");
  assert.doesNotMatch(flode, /date -u -d yesterday/u, "the old form took yesterday whatever the hour");
});

test("#685 the issue reads every day computed in the run, not only the day that waits", () => {
  assert.match(flode, /echo "\$DAG \$K" >> drift_status\.txt/u, "each computed day is recorded");
  assert.match(flode, /smavag-uppfoljning\.ts larm "\$D" drift_status\.txt "uppfoljning_\$D\.json"/u, "the alarm is decided by larmet()");
  assert.doesNotMatch(flode, /-s "over_\$D\.txt"/u, "the old form read only the day itself");
  assert.match(flode, /if: \$\{\{ env\.OVER != '' \|\| env\.TAPPADE != '' \|\| env\.VANTAR != '' \}\}/u, "the issue step fires on all three");
});
