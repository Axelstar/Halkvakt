// Mätvakten (vakthund 6a) watched only flows with a cron line or a pulsklockan job. kuvos-stad starts when ny-kandidat-fysik completes
// (workflow_run), and kuvos-smavag-timme when ny-kandidat-timme does, so a red run or a run that stopped coming was seen by nobody:
// stadsmiljön's PH, P-II's files and småvägsröstens hour could be missing for days. A workflow_run flow without a schedule of its own
// now inherits the schedule of the flow it follows (supabase/functions/vakthund/schemat.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { scheman, startarEfter } from "../supabase/functions/vakthund/schemat.ts";

const las = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("startarEfter reads the flows under workflow_run, and nothing else", () => {
  const y = (on: string) => `name: x\non:\n${on}\njobs:\n  a:\n    if: \${{ github.event.workflow_run.conclusion == 'success' }}\n`;
  assert.deepEqual(startarEfter(y("  workflow_run:\n    workflows: [ny-kandidat-fysik]\n    types: [completed]\n  workflow_dispatch:")),
    ["ny-kandidat-fysik"]);
  assert.deepEqual(startarEfter(y("  workflow_run:\n    types: [completed]\n    workflows: [ci, \"md-vakt\"]")), ["ci", "md-vakt"]);
  assert.deepEqual(startarEfter(y("  workflow_dispatch:\n# kedjan startar (workflow_run: efter fysiken)")), []);
  assert.deepEqual(startarEfter(y("  schedule:\n    - cron: \"25 */2 * * *\"")), []);
});

/** The repo's own flows, as vakthunden reads them from GitHub, and pulsklockan's jobs, as they stand in cron.job. */
const floden = readdirSync(new URL("../.github/workflows/", import.meta.url)).filter((f) => f.endsWith(".yml")).map((f) => {
  const yaml = las(`.github/workflows/${f}`);
  return { w: { name: yaml.match(/^name:\s*(.+?)\s*$/m)?.[1] ?? f, path: `.github/workflows/${f}` }, yaml };
});
const puls = [...las("scripts/pulsklocka.ts").matchAll(/\{ namn: "puls-[^"]+", schema: "([^"]+)", fil: "([^"]+)" \}/g)]
  .map((m) => ({ schedule: m[1], fil: m[2] }));
const schema = (namn: string) => scheman(floden, puls).find((x) => x.w.name === namn);

test("mätvakten watches kuvos-stad and kuvos-smavag-timme on the schedule of the flow each follows", () => {
  assert.ok(puls.length > 30, "pulsklockan's jobs are read");
  assert.deepEqual(schema("kuvos-stad"), { w: { name: "kuvos-stad", path: ".github/workflows/kuvos-stad.yml" },
    crons: ["28 */6 * * *"], efter: ["ny-kandidat-fysik"] }, "kuvos-stad: every six hours, after ny-kandidat-fysik");
  assert.deepEqual(schema("kuvos-smavag-timme")?.crons, ["47 * * * *"], "kuvos-smavag-timme: every hour, after ny-kandidat-timme");
});

test("a flow with a schedule of its own keeps it, and a flow that follows unscheduled flows stays unwatched", () => {
  // kuvos-smavag-stationsfukt had both 27/11–7/12; it is started by hand since its stickprov were done, so the case is a fixture here.
  const bada = { w: { name: "bada", path: ".github/workflows/bada.yml" },
    yaml: "name: bada\non:\n  schedule:\n    - cron: \"25 */2 * * *\"\n  workflow_run:\n    workflows: [ny-kandidat-timme]\n    types: [completed]\n" };
  assert.deepEqual(scheman([...floden, bada], puls).find((x) => x.w.name === "bada"), { w: bada.w, crons: ["25 */2 * * *"], efter: [] });
  assert.equal(schema("synk-ihop"), undefined, "synk-ihop follows ci and md-vakt, which run on pushes, not on a schedule");
  // Every flow watched before keeps exactly its own schedule.
  for (const { w, yaml } of floden) {
    const egna = [...[...yaml.matchAll(/^\s*-\s*cron:\s*["']([^"']+)["']/gm)].map((m) => m[1]),
      ...puls.filter((p) => w.path.endsWith(`/${p.fil}`)).map((p) => p.schedule)];
    if (egna.length) assert.deepEqual(schema(w.name)?.crons, egna, `${w.name} keeps its own schedule`);
  }
});

test("every workflow_run flow in the repo is read, and follows flows that exist", () => {
  const namn = new Set(floden.map((f) => f.w.name));
  const efter = floden.filter((f) => /^\s+workflow_run:\s*$/m.test(f.yaml));
  assert.ok(efter.length >= 3, "the repo's workflow_run flows are found");
  for (const f of efter) {
    const e = startarEfter(f.yaml);
    assert.ok(e.length && e.every((n) => namn.has(n)), `${f.w.name}: ${JSON.stringify(e)} names existing flows`);
  }
});

test("vakthund 6a takes its watch list from scheman()", () => {
  const k = las("supabase/functions/vakthund/index.ts");
  const matvakt = k.slice(k.indexOf("// 6a. GÅR MÄTNINGSKÖRNINGARNA?"), k.indexOf("// 6b. VÄXER KÄLLORNA?"));
  assert.match(k, /^import \{[^}]*\bscheman\b[^}]*\} from "\.\/schemat\.ts";$/m);
  assert.match(matvakt, /const schemalagda = scheman\(filer, puls\);/, "mätvakten's list comes from scheman()");
  assert.doesNotMatch(matvakt, /yaml\.matchAll\(/, "the old inline reading saw only cron lines and pulse jobs");
});
