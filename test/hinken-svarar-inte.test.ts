// HINKEN SOM INTE SVARAR ÄR INTE EN FIL SOM SAKNAS (svepet efter väntelägen och tysta lägen, H7). ingest/hinken.ts gav kod 3 både
// när filen saknades och när hinken inte svarade (403, 500, timeout): avbrottsprovningen landade i "inga resor i hinken" med kod 0,
// timreserven trodde att timfilen saknades, och flödenas spärr "hinken svarade inte" gick aldrig att nå. Nu är en fil som saknas
// Storages not_found genom arkivdumpen (kod 3), och allt annat kod 4, som varje anropare gör rött.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const las = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const HINKEN = fileURLToPath(new URL("../ingest/hinken.ts", import.meta.url));
// What arkivdump returns when Storage refuses to sign a missing object: String(e) of storage()'s Error, wrapped in a 500.
const signerat = (status: number, kropp: string) =>
  JSON.stringify({ fel: String(new Error(`POST /object/sign/arkiv/kuvos/kuvos-x/a.csv.gz ${status}: ${kropp}`)).slice(0, 400) });
const NOT_FOUND = '{"statusCode":"404","code":"NoSuchKey","error":"not_found","message":"Object not found"}';

test("H7 the answer to kuvos_hamta: Storage's not_found is a missing file, everything else is a bucket that does not answer", async () => {
  const { svaret } = await import("../ingest/hinken.ts");
  assert.equal(typeof svaret, "function", "hinken.ts classifies the answer");
  assert.equal(svaret(200, '{"filer":[{"fil":"kuvos-x/a.csv.gz","url":"https://e/storage/v1/object/sign/arkiv/a?token=t"}]}'), "finns");
  assert.equal(svaret(500, signerat(400, NOT_FOUND)), "saknas", "Storage answers 400 with not_found in the body");
  assert.equal(svaret(500, signerat(404, NOT_FOUND)), "saknas", "and 404 where Storage gives the real status");
  assert.equal(svaret(500, signerat(400, '{"statusCode":"404","error":"not_found"}')), "saknas", "the error field alone");
  for (const [status, kropp, varfor] of [
    [403, "forbidden", "the key, or the database that checks it"],
    [500, signerat(400, '{"statusCode":"404","code":"NoSuchBucket","error":"Bucket not found","message":"Bucket not found"}'), "a missing bucket"],
    [500, signerat(503, '{"statusCode":"503","error":"Service Unavailable"}'), "Storage down"],
    [500, '{"fel":"Error: ogiltigt kuvösnamn: x"}', "another error in the function"],
    [404, '{"code":"NOT_FOUND","message":"Requested function was not found"}', "the function is not deployed"],
    [502, "<html>Bad Gateway</html>", "the gateway"],
    [504, "", "the gateway's timeout"],
    [546, '{"code":"WORKER_LIMIT"}', "the function's resource limit"],
    [301, '{"filer":[{"url":"https://e/x"}]}', "a redirect"],
    [200, "{}", "a 200 without the address (HTTP 200 is no catalogue)"],
    [200, "<html></html>", "a 200 that is not JSON"],
    [0, "", "no answer at all (curl's timeout or connection error)"],
  ] as const) assert.equal(svaret(status, kropp), "svarar inte", `${status}: ${varfor}`);
});

test("H7 the classification follows arkivdump's error form, which hinken.ts cannot see any other way", () => {
  const k = las("supabase/functions/arkivdump/index.ts");
  assert.match(k, /throw new Error\(`\$\{metod\} \$\{sokvag\.split\("\?"\)\[0\]\} \$\{r\.status\}: \$\{t\.slice\(0, 200\)\}`\)/u,
    "storage() throws with Storage's status and body");
  assert.match(k, /return svar\(\{ fel: String\(e\)\.slice\(0, 400\) \}, 500\);/u, "every error goes out as a 500 with fel");
  assert.match(k, /storage\(`\/object\/sign\/\$\{HINK\}\/\$\{sokvagar\[i\]\}`, "POST"/u, "kuvos_hamta signs each file");
});

// The script run as the flows run it, against a stand-in for arkivdump on this machine.
function server(): Promise<{ s: Server; bas: string }> {
  const s = createServer((req, res) => {
    const fall = (req.url ?? "").split("?")[0].split("/")[1];
    const svar = (status: number, kropp: string) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(kropp); };
    if (fall === "fil") return svar(200, "innehållet");
    if (fall === "finns") return svar(200, JSON.stringify({ filer: [{ fil: "kuvos-x/a.csv.gz", url: `http://127.0.0.1:${(s.address() as any).port}/fil` }] }));
    if (fall === "saknas") return svar(500, signerat(400, NOT_FOUND));
    if (fall === "nyckeln") return svar(403, "forbidden");
    return svar(503, '{"code":"SERVICE_UNAVAILABLE"}');
  });
  return new Promise((ok) => s.listen(0, "127.0.0.1", () => ok({ s, bas: `http://127.0.0.1:${(s.address() as any).port}` })));
}

function kor(fn: string, ...arg: string[]): Promise<number> {
  return new Promise((ok, fel) => {
    const p = spawn(process.execPath, ["--experimental-strip-types", HINKEN, ...arg], { env: { ...process.env, FN: fn, KEY: "k" }, stdio: "ignore" });
    p.on("error", fel);
    p.on("exit", (kod) => ok(kod ?? -1));
  });
}

test("H7 finns, hamta and ladda give 3 for a missing file and 4 for a bucket that does not answer", async () => {
  const { s, bas } = await server();
  const mapp = mkdtempSync(join(tmpdir(), "hinken-"));
  try {
    assert.equal(await kor(`${bas}/finns`, "finns", "kuvos-x/a.csv.gz"), 0, "finns: the file is there");
    assert.equal(await kor(`${bas}/saknas`, "finns", "kuvos-x/a.csv.gz"), 3, "finns: the file is missing");
    assert.equal(await kor(`${bas}/nere`, "finns", "kuvos-x/a.csv.gz"), 4, "finns: 503 is not a missing file");
    assert.equal(await kor(`${bas}/nyckeln`, "finns", "kuvos-x/a.csv.gz"), 4, "finns: 403 is not a missing file");
    const stangd = await server(); await new Promise((ok) => stangd.s.close(ok));
    assert.equal(await kor(`${stangd.bas}/finns`, "finns", "kuvos-x/a.csv.gz"), 4, "finns: no answer at all is not a missing file");
    const ut = join(mapp, "a.csv.gz");
    assert.equal(await kor(`${bas}/finns`, "hamta", "kuvos-x/a.csv.gz", ut), 0, "hamta: fetched");
    assert.equal(readFileSync(ut, "utf8"), "innehållet");
    assert.equal(await kor(`${bas}/saknas`, "hamta", "kuvos-x/b.csv.gz", join(mapp, "b")), 3, "hamta: the file is missing");
    assert.equal(await kor(`${bas}/nere`, "hamta", "kuvos-x/b.csv.gz", join(mapp, "b")), 4, "hamta: 503 is not a missing file");
    assert.equal(await kor(`${bas}/nere`, "ladda", ut, "kuvos-x/a.csv.gz", "--finns-ok"), 4, "ladda: stops before any upload");
    assert.deepEqual(readdirSync(mapp), ["a.csv.gz"], "nothing written for a missing file or a silent bucket");
  } finally {
    s.close();
    rmSync(mapp, { recursive: true, force: true });
  }
});

// Every flow that asks hinken.ts whether a file exists: 3 keeps its meaning, any other code is red.
const FLODEN = readdirSync(new URL("../.github/workflows/", import.meta.url)).map((f) => `.github/workflows/${f}`)
  .filter((f) => las(f).includes("ingest/hinken.ts"));

test("H7 no flow reads hinken.ts finns as a yes or no, so a bucket that does not answer is never a missing file", () => {
  assert.ok(FLODEN.length >= 8, `the callers are found (${FLODEN.length})`);
  let hjalpare = 0, fangade = 0;
  for (const f of FLODEN) {
    const y = las(f);
    const omslag = [...y.matchAll(/^\s*(\w+)\(\) \{ [^\n]*node --experimental-strip-types ingest\/hinken\.ts "\$@"/gmu)].map((m) => m[1]);
    for (const h of omslag) {
      assert.doesNotMatch(y, new RegExp(`\\bif ${h} finns\\b`, "u"), `${f}: "if ${h} finns" reads 4 as missing`);
      assert.doesNotMatch(y, new RegExp(`\\b${h} finns "[^"\\n]*"\\s*\\|\\|(?!\\s*K=\\$\\?)`, "u"), `${f}: "${h} finns … ||" reads 4 as missing`);
    }
    assert.doesNotMatch(y, /= 3 \] \|\| continue/u, `${f}: a code other than 3 must not skip silently`);
    for (const m of y.matchAll(/^\s*finns\(\) \{ ([^\n]*)$/gmu)) {
      hjalpare++;
      assert.match(m[1], /\[ "\$K" = 0 \] \|\| \[ "\$K" = 3 \] \|\| \{ echo "::error::hinken svarade inte"; exit 1; \}; return "\$K"; \}$/u,
        `${f}: the finns helper stops on anything but 0 and 3`);
    }
    // Every captured code from a wrapper's finns is checked against 3 on the next lines, and anything else is an error.
    for (const m of y.matchAll(/(\w+) finns "[^"\n]*"; (\w+)=\$\?; set -e\n((?:[^\n]*\n){1,2})/gu)) {
      fangade++;
      assert.match(m[3], new RegExp(`"\\$${m[2]}" (?:= 3 \\] \\|\\||!= 3 \\]; then) \\{? ?echo "::error::hinken svarade inte"; exit 1;`, "u"),
        `${f}: ${m[1]} finns → ${m[2]} must make anything but 0 and 3 red`);
    }
  }
  // smavag-vakt and the two chain steps in kuvos-smavag-bakat use the helper; the outage test and the follow-up capture the code.
  assert.ok(hjalpare >= 3 && fangade >= 4, `the checks reach the callers (${hjalpare} helpers, ${fangade} captured codes)`);
});

test("H7 the hour reserve is red when the bucket does not answer, and still starts nothing", () => {
  const y = las(".github/workflows/kuvos-smavag-timme.yml");
  const i = y.indexOf("ingest/hinken.ts finns");
  assert.ok(i > 0, "the reserve asks hinken.ts");
  const fall = y.slice(i, y.indexOf("esac", i));
  assert.match(fall, /0\) TIMFIL=ja ;;/u);
  assert.match(fall, /3\) TIMFIL=nej ;;/u);
  assert.match(fall, /\*\) [^\n]*\n[^\n]*echo "::error::reserven: hinken svarade inte[^\n]*ingenting startat"; exit 1 ;;/u,
    "anything but 0 and 3 is red, and nothing is started (DECISIONS #859)");
  assert.doesNotMatch(fall, /exit 0 ;;/u, "the old form was green: a bucket that stood looked like a quiet hour");
  assert.doesNotMatch(fall.split("\n")[0], /2>\/dev\/null/u, "the reason stays in the log");
});
