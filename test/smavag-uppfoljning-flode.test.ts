// Kort #685: småvägsröstens uppföljning gick 08.36 UTC, före P-II:s dygnsfil, så ingen dygnsrapport 15–30/11 bar driftkontrollen, och
// ärendet läste bara dygnet som väntade. Provet håller flödet i den rättade formen: tiden efter filen, och larmet för varje räknat dygn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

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
  assert.match(flode, /if: \$\{\{ env\.OVER != '' \|\| env\.TAPPADE != '' \|\| env\.FOLL != '' \|\| env\.VANTAR != '' \}\}/u, "the issue step fires on all four");
});

// halkvakt-kuvos F103: 5–12/12 2026 the issue said P-II's file was missing, but a radar row outside its span had failed the check.
test("F103 the issue tells a failed check from a missing file, and a day can be computed afterwards without rewriting the report", () => {
  assert.match(flode, /if \[ -n "\$FOLL" \]; then TEXT=.*inte P-II:s dygnsfil/u, "a failed check has its own words");
  assert.doesNotMatch(flode, /dygnet räknas aldrig/u, "the old words said the day is never computed");
  const efter = flode.slice(flode.indexOf('if [ -n "$EFTERHAND" ]; then'), flode.indexOf('set +e; h finns "$HINK/uppfoljning_$D.json"'));
  assert.ok(efter.length > 0 && efter.includes("exit 0"), "the afterwards branch ends before the daily report is looked at");
  assert.match(efter, /h finns "\$HINK\/rosten_drift_\$DAG\.json"/u, "a day with its file is skipped: the same day is never written twice");
  assert.doesNotMatch(efter, /uppfoljning_/u, "the daily report is not rewritten");
  assert.match(efter, /rosten_drift\.py --sparren/u, "the lock is tried before any file is read");
  assert.match(efter, /smavag-uppfoljning\.ts efterhand drift_status\.txt/u, "the alarm is decided by larmet()");
});

// DECISIONS #1194: 24–26/12 2026 the issue blamed the clock, but MET's 06Z run was missing from the live catalogue. The two pieces are
// run as they stand in the flow file, with the bucket and gh replaced.
const stycke = (fran: string, till: string) => {
  const i = flode.indexOf(fran), j = flode.indexOf(till, i);
  assert.ok(i > 0 && j > i, `the flow has the piece from "${fran.trim().slice(0, 50)}"`);
  return flode.slice(i, j).split("\n").map((r) => r.replace(/^ {10}/u, "")).join("\n");
};
const bash = (kod: string) => {
  const mapp = mkdtempSync(join(tmpdir(), "uppf-"));
  writeFileSync(join(mapp, "prov.sh"), `set -euo pipefail\n${kod}`);
  return spawnSync("bash", ["prov.sh"], { cwd: mapp, encoding: "utf8", env: { ...process.env, GITHUB_ENV: "miljo" } });
};
const saknar = (finns: string, lage = "vantar") => bash(`D=2026-12-24; P2=p2hink; LAGE=${lage}; : > miljo
h() { case "$2" in ${finns}) return 0 ;; *) return 3 ;; esac; }
${stycke('          if [ "$LAGE" = vantar ]; then\n            B0=', "          # 4. De sex")}
cat miljo`);

test("#1194 the flow names the runs that are missing from the bucket, for the day that waits", () => {
  const r = saknar(["20261223T18Z", "20261224T00Z", "20261224T12Z", "20261224T18Z"].map((x) => `p2hink/p2_ph_${x}.csv.gz`).join("|"));
  assert.equal(r.stdout, "SAKNAR=20261224T06Z\n", r.stderr);
  assert.equal(saknar("*20261223T18Z*|*20261224T00Z*").stdout, "SAKNAR=20261224T06Z, 20261224T12Z, 20261224T18Z\n");
  assert.equal(saknar("*").stdout, "SAKNAR=\n", "all five are there");
  assert.equal(saknar("*", "fel").stdout, "", "a day that does not wait is not looked at");
});

test("#1194 the issue names the missing run, and the clock only when every run is there", () => {
  const text = (saknas: string) => bash(`TEXT=""; DYGN=2026-12-24; VANTAR=ja; ${saknas}
${stycke('          if [ -n "$VANTAR" ]; then\n', "          NR=$(gh issue list")}
printf '%s' "$TEXT"`);
  const med = text('SAKNAR="20261224T06Z"');
  assert.ok(med.stdout.includes("det här saknas: 20261224T06Z.") && !/pulsklock|före filen/u.test(med.stdout), med.stdout + med.stderr);
  for (const utan of ['SAKNAR=""', ""]) {
    const t = text(utan).stdout;
    assert.ok(t.includes("Alla fem körningarna") && t.includes("puls-smavag-uppfoljning") && !t.includes("det här saknas"), t);
  }
});
