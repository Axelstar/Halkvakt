import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// DECISIONS #1185: the self-start notice's counter words stand in two places, the app (SjalvstartNotis.kt) and app-raknare's
// whitelist. A word the server does not know is answered 400 and thrown away by the app, and nothing says so.
test("app-raknare knows every word the self-start notice counts, and no other", () => {
  const kt = readFileSync(new URL("../android/app/src/main/kotlin/se/halkvakt/app/SjalvstartNotis.kt", import.meta.url), "utf8");
  const vit = readFileSync(new URL("../supabase/functions/app-raknare/index.ts", import.meta.url), "utf8");
  const app = [...kt.matchAll(/const val ORD_[A-Z_]+ = "([a-z_]+)"/g)].map((m) => m[1]).sort();
  const server = (JSON.parse(vit.match(/sjalvstart_notis: new Set\((\[[^\]]*\])\)/)![1]) as string[]).sort();
  assert.equal(app.length, 3);
  assert.deepEqual(app, server);
});

test("the app sends the words under the event name the server knows", () => {
  const kt = readFileSync(new URL("../android/app/src/main/kotlin/se/halkvakt/app/Raknare.kt", import.meta.url), "utf8");
  assert.match(kt, /fun sjalvstartNotis\(ctx: Context, v: String\) = lagg\(ctx, "sjalvstart_notis", v\)/);
});
