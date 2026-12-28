import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// DECISIONS #1193: the self-start week's words stand in two places, the app (Sjalvstartsveckan.kt) and app-raknare's whitelist.
// A word the server does not know is answered 400 and thrown away by the app, and nothing says so.
const las = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const APP = "android/app/src/main/kotlin/se/halkvakt/app/";
const kt = las(`${APP}Sjalvstartsveckan.kt`);
const konstanter = (prefix: string) => [...kt.matchAll(new RegExp(`const val ${prefix}_[A-Z]+ = "([a-z]+)"`, "g"))].map((m) => m[1]);

test("app-raknare knows every word the self-start week counts, and no other", () => {
  const vit = las("supabase/functions/app-raknare/index.ts");
  const rad = vit.match(/sjalvstart_vecka: new Set\(kors\((\[[^\]]*\]), (\[[^\]]*\])\)/);
  assert.ok(rad, "sjalvstart_vecka saknas i app-raknare");
  assert.deepEqual(konstanter("SLAG").sort(), (JSON.parse(rad[1]) as string[]).sort());
  assert.deepEqual(konstanter("UTFALL").sort(), (JSON.parse(rad[2]) as string[]).sort());
  assert.equal(konstanter("SLAG").length * konstanter("UTFALL").length, 6);
});

test("the app sends the words under the event name the server knows", () => {
  assert.match(las(`${APP}Raknare.kt`), /fun sjalvstartsvecka\(ctx: Context, v: String\) = lagg\(ctx, "sjalvstart_vecka", v\)/);
});

test("the job may run: Android demands the bind permission, the boot permission and, from target 34, the network state", () => {
  const manifest = las("android/app/src/main/AndroidManifest.xml");
  assert.match(manifest, /<service android:name="\.SjalvstartsveckanJobb"[^>]*android\.permission\.BIND_JOB_SERVICE/);
  for (const p of ["RECEIVE_BOOT_COMPLETED", "ACCESS_NETWORK_STATE"]) assert.ok(manifest.includes(`android.permission.${p}"`), p);
});
