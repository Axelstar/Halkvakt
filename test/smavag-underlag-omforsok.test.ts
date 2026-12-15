// THE SECOND ATTEMPT WHEN THE UNDERLAG FALLS (DECISIONS #1137). The step that saves the hour's underlag runs here as it stands in the
// workflow file, up to the packing of the file, with node and sleep replaced by fakes: once per case.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

// On Windows a bare "bash" may be WSL's; the step runs on Linux in Actions, and locally with HV_BASH pointing at Git Bash.
const BASH = process.env.HV_BASH ?? "bash";
const hoppa = process.platform === "win32" && !process.env.HV_BASH;

function steget(): string {
  const rader = readFileSync(new URL("../.github/workflows/kuvos-smavag-timme.yml", import.meta.url), "utf8").split("\n");
  const i = rader.indexOf("      - name: Taktens underlag och resorna till hinken, kontrollerade");
  assert.ok(i >= 0, "steget finns");
  const j = rader.findIndex((r, n) => n > i && r === "        run: |");
  const ut: string[] = [];
  for (let n = j + 1; rader[n].startsWith("          ") || rader[n] === ""; n++) ut.push(rader[n].slice(10));
  const slut = ut.indexOf('gzip -n "$FIL"');
  assert.ok(slut > 0, "filen packas efter läsningen");
  return [...ut.slice(0, slut), "echo vidare"].join("\n");
}

/** koder: the exit code of each read, in order. A third read would be a fault in the step, and gets code 9. */
function kor(koder: number[]): { status: number | null; ut: string; lasningar: number; vantan: string[] } {
  const dir = mkdtempSync(join(tmpdir(), "hv-underlag-"));
  try {
    writeFileSync(join(dir, "koder"), koder.join("\n") + "\n");
    writeFileSync(join(dir, "anrop"), "");
    writeFileSync(join(dir, "steg.sh"), `
node() { echo node >> anrop; local n; n=$(grep -c node anrop); local k; k=$(sed -n "\${n}p" koder)
  [ "\${k:-9}" = 1 ] && echo "smavag-live-db: regeln: canceling statement due to statement timeout"; return "\${k:-9}"; }
sleep() { echo "sleep $1" >> anrop; }
${steget()}
`);
    const r = spawnSync(BASH, ["--noprofile", "--norc", "-eo", "pipefail", "steg.sh"], {
      cwd: dir, encoding: "utf8", env: { ...process.env, TID: "2026-12-15T07:00:00Z", GITHUB_STEP_SUMMARY: "summary" },
    });
    const anrop = readFileSync(join(dir, "anrop"), "utf8").trim().split("\n");
    return { status: r.status, ut: r.stdout + r.stderr, lasningar: anrop.filter((a) => a === "node").length, vantan: anrop.filter((a) => a.startsWith("sleep")) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("#1137 underlaget läses en gång till när det faller, och bara en gång", { skip: hoppa }, () => {
  const bra = kor([0]);
  assert.deepEqual([bra.status, bra.lasningar, bra.vantan.length], [0, 1, 0], "går läsningen görs inget omförsök");
  assert.match(bra.ut, /vidare/);
  assert.doesNotMatch(bra.ut, /::warning::|::error::/);

  const andra = kor([1, 0]);
  assert.deepEqual([andra.status, andra.lasningar, andra.vantan], [0, 2, ["sleep 60"]], "går det andra försöket är timmen räddad");
  assert.match(andra.ut, /::warning::underlaget föll \(försök 1 av 2\): .*regeln: canceling statement/, "första försökets fel syns, med satsens namn");
  assert.match(andra.ut, /vidare/);

  const tva = kor([1, 1]);
  assert.deepEqual([tva.status, tva.lasningar], [1, 2], "faller båda är steget rött, utan ett tredje försök");
  assert.match(tva.ut, /::error::underlaget föll: .*statement timeout/);
  assert.doesNotMatch(tva.ut, /vidare/);
});

test("#1137 en timme som inte är regelns får inget omförsök", { skip: hoppa }, () => {
  for (const [koder, lasningar] of [[[3], 1], [[1, 3], 2]] as [number[], number][]) {
    const r = kor(koder);
    assert.deepEqual([r.status, r.lasningar], [0, lasningar]);
    assert.match(r.ut, /timmen är inte regelns/);
    assert.doesNotMatch(r.ut, /vidare/, "utan underlag packas ingen fil");
  }
});
