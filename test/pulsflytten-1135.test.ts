// DECISIONS #1135: fuktskuggan-takt and kuvos-smavag-olyckor are started by pulsklockan, not by GitHub's own schedule, which ran
// them up to 20 hours late in December. Pulsklockan presses the button without inputs, so the button's defaults ARE the scheduled run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kadensTimmar } from "../supabase/functions/vakthund/cronjobb.ts";

const las = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const puls = [...las("scripts/pulsklocka.ts").matchAll(/\{ namn: "([^"]+)", schema: "([^"]+)", fil: "([^"]+)" \}/g)]
  .map((m) => ({ namn: m[1], schema: m[2], fil: m[3] }));
const FLODEN = [
  { fil: "fuktskuggan-takt.yml", schema: "53 6 * * 1", kadens: 168 },
  { fil: "kuvos-smavag-olyckor.yml", schema: "53 18 * * *", kadens: 24 },
];

test("#1135 pulsklockan startar de två flödena, en gång var, och GitHubs schema är borta ur filerna", () => {
  for (const f of FLODEN) {
    const jobb = puls.filter((p) => p.fil === f.fil);
    assert.equal(jobb.length, 1, `${f.fil}: ett pulsjobb`);
    assert.equal(jobb[0].schema, f.schema, `${f.fil}: schemat`);
    assert.equal(kadensTimmar(jobb[0].schema), f.kadens, `${f.fil}: mätvakten tolkar kadensen`);
    // Two starters would run the flow twice: the weekly measurement would get two windows a day apart.
    assert.doesNotMatch(las(`.github/workflows/${f.fil}`), /^\s*schedule:|^\s*- cron:/m, `${f.fil}: inget eget schema`);
    assert.match(las(`.github/workflows/${f.fil}`), /^\s*workflow_dispatch:/m, `${f.fil}: knappen finns`);
  }
  // No other pulse job starts on the same minute of the same hour.
  for (const f of FLODEN) assert.equal(puls.filter((p) => p.schema === f.schema).length, 1, `${f.schema}: bara ett pulsjobb`);
});

test("#1135 fuktskuggans takt: en start utan val räknar den gångna veckan", () => {
  const yaml = las(".github/workflows/fuktskuggan-takt.yml");
  const forval = (namn: string) => yaml.match(new RegExp(`^      ${namn}:\\n(?:        .*\\n)*?        default: "([^"]*)"`, "m"))?.[1];
  assert.equal(forval("fran"), "", "fran: tomt förval = sju dygn bakåt");
  assert.equal(forval("till"), "", "till: tomt förval = i går");
  assert.match(yaml, /\[ -n "\$FRAN" \] \|\| FRAN=\$\(date -u -d '7 days ago' \+%F\)/, "tomt fran ger sju dygn bakåt");
  assert.match(yaml, /\[ -n "\$TILL" \] \|\| TILL=\$\(date -u -d 'yesterday' \+%F\)/, "tomt till ger i går");
});
