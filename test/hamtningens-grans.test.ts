// DECISIONS #1199 (card #734): git stood still in actions/checkout until the job was cancelled, and småvägsrösten lost two hours
// (28/12 15 and 29/12 04 UTC). The three flows now carry git's own limit. The first test reads the flows, the second proves that git
// on the machine running the tests obeys the values when a server accepts the connection and never answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { spawn } from "node:child_process";

const las = (fil: string) => readFileSync(new URL(`../.github/workflows/${fil}`, import.meta.url), "utf8");
const FLODEN = ["ny-kandidat-timme.yml", "kuvos-smavag-timme.yml", "radar-stad.yml"];
const FORSOK = 3, PAUS_S = 20;        // actions/checkout@v4 tries a fetch three times and waits 10-20 seconds between them

/** The workflow's own env block (no indentation), which reaches every job and every fetch, the private repo's too. */
function miljo(yaml: string): Record<string, string> {
  const block = yaml.match(/^env:\n((?:  .*\n)+)/m)?.[1] ?? "";
  return Object.fromEntries([...block.matchAll(/^  ([A-Z_]+): "?([^"\n]*)"?$/gm)].map((m) => [m[1], m[2]]));
}

test("#1199 de tre flödena bär samma gräns, för alla jobb, och hinner försöka tre gånger inom jobbets gräns", () => {
  for (const fil of FLODEN) {
    const yaml = las(fil), m = miljo(yaml);
    assert.equal(m.GIT_HTTP_LOW_SPEED_LIMIT, "1000", `${fil}: byte per sekund`);
    assert.equal(m.GIT_HTTP_LOW_SPEED_TIME, "30", `${fil}: sekunder`);
    assert.equal(yaml.match(/GIT_HTTP_LOW_SPEED_/g)?.length, 2, `${fil}: inget jobb eller steg skriver över gränsen`);
    const varst = FORSOK * Number(m.GIT_HTTP_LOW_SPEED_TIME) + (FORSOK - 1) * PAUS_S;
    for (const [, min] of yaml.matchAll(/^    timeout-minutes: (\d+)/gm))
      assert.ok(varst < Number(min) * 60, `${fil}: tre försök (${varst} s) ryms i jobbets ${min} minuter`);
  }
});

test("#1199 git ger upp mot en server som tar emot men aldrig svarar, och står kvar utan gränsen", async () => {
  const oppna: Socket[] = [];
  const server = createServer((s) => { s.on("error", () => {}); oppna.push(s); });
  await new Promise<void>((klar) => server.listen(0, "127.0.0.1", klar));
  const adress = `http://127.0.0.1:${(server.address() as AddressInfo).port}/x.git`;
  const utan = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_HTTP_LOW_SPEED")));
  const hamta = (extra: Record<string, string>, tak: number) => new Promise<{ kod: number | null; fel: string }>((klar) => {
    let fel = "";
    const git = spawn("git", ["ls-remote", adress], { env: { ...utan, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C", ...extra }, stdio: ["ignore", "ignore", "pipe"] });
    const klocka = setTimeout(() => { git.kill("SIGKILL"); oppna.forEach((s) => s.destroy()); klar({ kod: null, fel: "hängde" }); }, tak * 1000);
    git.stderr.on("data", (b) => { fel += b; });
    git.on("close", (kod) => { clearTimeout(klocka); klar({ kod, fel }); });
  });
  try {
    // The flow's own byte limit; the time is shortened from 30 to 2 seconds so that the test is quick.
    const med = await hamta({ GIT_HTTP_LOW_SPEED_LIMIT: miljo(las(FLODEN[0])).GIT_HTTP_LOW_SPEED_LIMIT, GIT_HTTP_LOW_SPEED_TIME: "2" }, 20);
    assert.equal(med.kod, 128, `git gav upp av sig själv: ${med.fel}`);
    assert.match(med.fel, /too slow/i, "av gränsen, inte av något annat");
    assert.equal((await hamta({}, 6)).kod, null, "utan gränsen står git kvar");
  } finally {
    oppna.forEach((s) => s.destroy()); server.close();
  }
});
