import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { APP_BRYTARE, APP_RAKNARORD } from "../publish/snapshot-core.ts";

// DECISIONS #1168: the switches' names and defaults stand in two places, the server (publish/snapshot-core.ts) and the app
// (Brytare.kt). A name in one and not the other is a switch that does nothing, or a function without its switch.
const KT = readFileSync(new URL("../android/app/src/main/kotlin/se/halkvakt/app/Brytare.kt", import.meta.url), "utf8");

test("Brytare.kt and APP_BRYTARE carry the same names and defaults", () => {
  const app = Object.fromEntries([...KT.matchAll(/"([a-z_]+)" to (true|false)/g)].map((m) => [m[1], m[2] === "true"]));
  assert.deepEqual(app, APP_BRYTARE);
});

test("the counter words that can be switched off exist in app-raknare's whitelist", () => {
  const vit = readFileSync(new URL("../supabase/functions/app-raknare/index.ts", import.meta.url), "utf8");
  for (const o of APP_RAKNARORD) assert.match(vit, new RegExp(`\\b${o}\\b`), o);
});
