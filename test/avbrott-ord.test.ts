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

test("app-raknare knows every reason the app counts and every time it was gone, and no other", () => {
  const rad = las("supabase/functions/app-raknare/index.ts").match(/\n  avbrott: new Set\(kors\((\[[^\]]*\]),\s*(\[[^\]]*\])\)\)/);
  assert.ok(rad, "avbrott saknas i app-raknare");
  assert.deepEqual([...ord].sort(), (JSON.parse(rad[1]) as string[]).sort());
  assert.equal(new Set(ord).size, 17);
  // DECISIONS #1211: the groups in borta(), and okand when there is no death to count from
  const regel = kt.match(/fun borta\([^)]*\): String = when \{([^}]*)\}/);
  assert.ok(regel, "borta saknas i appen");
  const tider = [...[...regel[1].matchAll(/-> "([^"]+)"/g)].map((m) => m[1]), "okand"];
  assert.match(regel[1], /-> OKAND/);
  assert.deepEqual(tider, ["under1", "1-5", "5-30", "over30", "okand"]);
  assert.deepEqual(JSON.parse(rad[2]), tider);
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
  assert.match(raknare, /lagg\(ctx, "resa_slut", "\$\{pass\.substringBefore\('\|'\)\}:okand:avbruten"\)\n\s+lagg\(ctx, "avbrott", "\$skal:\$borta"\)/);
  assert.equal(raknare.match(/okand:avbruten/g)?.length, 1);
  assert.equal(raknare.match(/lagg\(ctx, "avbrott"/g)?.length, 1);
});

// DECISIONS #1210: one word per phone and day for how many of its passes were interrupted.
test("app-raknare knows the four groups the app counts, and no other", () => {
  const regel = las(`${APP}Raknare.kt`).match(/fun avbrottHink\(n: Int\): String = when \{([^}]*)\}/);
  assert.ok(regel, "avbrottHink saknas i appen");
  const appens = [...regel[1].matchAll(/-> "([^"]+)"/g)].map((m) => m[1]);
  const rad = las("supabase/functions/app-raknare/index.ts").match(/\n  avbrott_dygn: new Set\((\[[^\]]*\])\)/);
  assert.ok(rad, "avbrott_dygn saknas i app-raknare");
  assert.deepEqual(appens, ["1", "2-4", "5-9", "over9"]);
  assert.deepEqual(JSON.parse(rad[1]), appens);
});

test("the number is kept outside the queue, and becomes a word only when the queue is sent", () => {
  const raknare = las(`${APP}Raknare.kt`);
  const avbrutet = raknare.slice(raknare.indexOf("private suspend fun avbrutet("), raknare.indexOf("suspend fun vaktStoppad("));
  assert.match(avbrutet, /Prefs\.raknareAvbrottTill\(ctx, svensktDygn\(/);
  const flush = raknare.slice(raknare.indexOf("suspend fun flush("), raknare.indexOf("private fun posta("));
  assert.ok(flush.indexOf("avbrottsdygnen(ctx") > 0 && flush.indexOf("avbrottsdygnen(ctx") < flush.indexOf("Prefs.raknareKo(ctx)"),
    "dygnets ord läggs i kön innan den läses, annars går det först nästa gång");
  assert.equal(raknare.match(/lagg\(ctx, "avbrott_dygn"/g)?.length, 1);
});
