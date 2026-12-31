import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// DECISIONS #1201: the words for why a guard pass was interrupted stand in two places, the app (Avbrottsskal.kt) and app-raknare's
// whitelist. A word the server does not know is answered 400 and thrown away by the app, and nothing says so.
const las = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const APP = "android/app/src/main/kotlin/se/halkvakt/app/";
const kt = las(`${APP}Avbrottsskal.kt`);
const konstanter = [...kt.matchAll(/const val ([A-Z_]+) = "([a-z_]+)"/g)];
const ord = konstanter.map((m) => m[2]);

test("app-raknare knows every reason the app counts, and no other", () => {
  const rad = las("supabase/functions/app-raknare/index.ts").match(/\n  avbrott: new Set\((\[[^\]]*\])\)/);
  assert.ok(rad, "avbrott saknas i app-raknare");
  assert.deepEqual([...ord].sort(), (JSON.parse(rad[1]) as string[]).sort());
  assert.equal(new Set(ord).size, 17);
});

test("every word is explained at the top of the file, and used by the rules", () => {
  const regler = kt.slice(kt.indexOf("fun ord(")) + las(`${APP}Raknare.kt`);
  for (const [, namn, o] of konstanter) {
    assert.match(kt, new RegExp(`^//   ${o} {2,}\\S`, "m"), o);
    assert.match(regler, new RegExp(`\\b${namn}\\b`), namn);
  }
});

test("the reason is counted next to the interrupted pass, one for one", () => {
  const raknare = las(`${APP}Raknare.kt`);
  assert.match(raknare, /lagg\(ctx, "resa_slut", "\$\{pass\.substringBefore\('\|'\)\}:okand:avbruten"\)\n\s+lagg\(ctx, "avbrott", skal\)/);
  assert.equal(raknare.match(/okand:avbruten/g)?.length, 1);
  assert.equal(raknare.match(/lagg\(ctx, "avbrott"/g)?.length, 1);
});
