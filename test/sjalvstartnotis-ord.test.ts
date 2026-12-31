import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// DECISIONS #1185, #1204: the counter words of the two notices about the self-start stand in two places, the app
// (SjalvstartNotis.kt and HandstartFraga.kt) and app-raknare's whitelist. A word the server does not know is answered 400 and
// thrown away by the app, and nothing says so.
test("app-raknare knows every word the two self-start notices count, and no other", () => {
  const ord = (fil: string) => [...readFileSync(new URL(`../android/app/src/main/kotlin/se/halkvakt/app/${fil}`, import.meta.url), "utf8")
    .matchAll(/const val ORD_[A-Z_]+ = "([a-z_]+)"/g)].map((m) => m[1]);
  const vit = readFileSync(new URL("../supabase/functions/app-raknare/index.ts", import.meta.url), "utf8");
  const uppdatering = ord("SjalvstartNotis.kt");
  const resa = ord("HandstartFraga.kt");
  const server = (JSON.parse(vit.match(/sjalvstart_notis: new Set\((\[[^\]]*\])\)/)![1]) as string[]).sort();
  assert.equal(uppdatering.length, 3);
  assert.equal(resa.length, 3);
  assert.ok(resa.every((o) => o.startsWith("resa_")), "the question after a trip counts under words of its own");
  assert.deepEqual([...uppdatering, ...resa].sort(), server);
});

test("the app sends the words under the event name the server knows", () => {
  const kt = readFileSync(new URL("../android/app/src/main/kotlin/se/halkvakt/app/Raknare.kt", import.meta.url), "utf8");
  assert.match(kt, /fun sjalvstartNotis\(ctx: Context, v: String\) = lagg\(ctx, "sjalvstart_notis", v\)/);
});
