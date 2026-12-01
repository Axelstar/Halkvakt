// Kort #685: småvägsröstens uppföljning gick 08.36 UTC, före P-II:s dygnsfil, så ingen dygnsrapport 15–30/11 bar driftkontrollen, och
// ärendet läste bara dygnet som väntade. Provet håller flödet i den rättade formen: tiden efter filen, och larmet för varje räknat dygn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const las = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const flode = las(".github/workflows/kuvos-smavag-uppfoljning.yml");

test("#685 the follow-up starts after P-II's daily file, and the GitHub reserve after the pulse", () => {
  const puls = las("scripts/pulsklocka.ts").match(/namn: "puls-smavag-uppfoljning", schema: "(\d+) (\d+) \* \* \*"/u);
  assert.ok(puls, "the pulse job is in the list");
  const pulsMin = Number(puls[2]) * 60 + Number(puls[1]);
  // kuvos-stad's run for MET's 06Z analysis writes the file and finished 12.58–13.05 UTC on 17–30/11.
  assert.ok(pulsMin >= 13 * 60 + 30, `the pulse at ${puls[2]}:${puls[1]} UTC is before the file`);
  const cron = flode.match(/cron: "(\d+) (\d+) \* \* \*"/u);
  assert.ok(cron && Number(cron[2]) * 60 + Number(cron[1]) > pulsMin, "the GitHub cron would write the day before the pulse");
});

test("#685 the issue reads every day computed in the run, not only the day that waits", () => {
  assert.match(flode, /echo "\$DAG \$K" >> drift_status\.txt/u, "each computed day is recorded");
  assert.match(flode, /smavag-uppfoljning\.ts larm "\$D" drift_status\.txt "uppfoljning_\$D\.json"/u, "the alarm is decided by larmet()");
  assert.doesNotMatch(flode, /-s "over_\$D\.txt"/u, "the old form read only the day itself");
  assert.match(flode, /if: \$\{\{ env\.OVER != '' \|\| env\.TAPPADE != '' \|\| env\.VANTAR != '' \}\}/u, "the issue step fires on all three");
});
