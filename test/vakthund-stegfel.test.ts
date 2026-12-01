// A step with continue-on-error that fails leaves its run green, so mätvakten saw nothing: the cities' steps in ny-kandidat-fysik and
// ny-kandidat-timme warn and go on, and the reels measurement had fallen in every run since 4/11 without a word. Mätvakten now reads the
// failure-level annotations of the latest green run of every watched flow that has such a step (Bengt 1/12, DECISIONS #1015 d).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fallnaSteg, harFortsattVidFel } from "../supabase/functions/vakthund/schemat.ts";

const las = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("harFortsattVidFel finds continue-on-error: true on a step or a job, not false and not a comment", () => {
  assert.equal(harFortsattVidFel("      - name: x\n        continue-on-error: true\n        run: y"), true);
  assert.equal(harFortsattVidFel("  jobb:\n    continue-on-error: true\n    runs-on: ubuntu-latest"), true);
  assert.equal(harFortsattVidFel("      - name: x\n        continue-on-error: false"), false);
  assert.equal(harFortsattVidFel("      # continue-on-error: true betyder att steget aldrig stoppar"), false);
  // The flows the choice was about carry it; a flow without it is never read.
  assert.equal(harFortsattVidFel(las(".github/workflows/ny-kandidat-fysik.yml")), true);
  assert.equal(harFortsattVidFel(las(".github/workflows/ny-kandidat-timme.yml")), true);
  assert.equal(harFortsattVidFel(las(".github/workflows/smhi-prov.yml")), false);
});

test("fallnaSteg counts only failure-level annotations, as GitHub gave them for reels 46585272902", () => {
  const nod = { annotation_level: "warning", message: "Node.js 20 is deprecated. The following actions target Node.js 20 …" };
  const fall = { annotation_level: "failure", message: "Process completed with exit code 1." };
  assert.equal(fallnaSteg([nod, fall]), 1);
  assert.equal(fallnaSteg([nod, { annotation_level: "warning", message: "storstädernas punkter: dygnet gick inte att hämta" }]), 0);
  assert.equal(fallnaSteg([]), 0);
});

test("vakthund 6a reads the annotations of the latest green run, and its line carries no number or time", () => {
  const v = las("supabase/functions/vakthund/index.ts");
  assert.match(v, /import \{ fallnaSteg, harFortsattVidFel, scheman \} from "\.\/schemat\.ts"/u);
  assert.match(v, /r\?\.conclusion === "success" && harFortsattVidFel\(yamlAv\.get\(w\.id\)/u, "only green runs of flows with the key are read");
  assert.match(v, /\/check-runs\/\$\{j\.id\}\/annotations/u, "each job's annotations");
  // Mätvakten comments only when its finding lines change (#384): a count or a time in the line would comment every hour.
  assert.match(v, /sena\.push\(`\*\*\$\{namn\}\*\*: senaste körningen är grön, men ett steg med continue-on-error föll — läs körningens varningar`\)/u);
  assert.match(v, /else if \(fallna < 0\) sena\.push\(/u, "a read that failed is a finding too");
});
