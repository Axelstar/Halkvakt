import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { PRIORITY } from "../engine/src/types.ts";

// DECISIONS #1190: a spoken warning is counted as one word, `<kind>:<distance>`. The word stands in the two apps and in
// app-raknare's whitelist. A word the server does not know is answered 400 and thrown away by the app, and nothing says so: the
// warning would be heard in the cars and never seen in admin.
const las = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const server = las("supabase/functions/app-raknare/index.ts");
const HANDELSER = new Function(stripTypeScriptTypes(server.slice(server.indexOf("const kors"), server.indexOf("const VERSION"))) +
  "\nreturn HANDELSER;")() as Record<string, Set<string>>;
const kotlin = las("android/app/src/main/kotlin/se/halkvakt/app/Raknare.kt");
const swift = las("ios/HalkvaktApp/Sources/Services/Raknare.swift");

test("app-raknare counts every kind of warning the engine can speak", () => {
  const talade = new Set([...HANDELSER.varning].map((v) => v.split(":")[0]));
  assert.deepEqual([...talade].sort(), [...PRIORITY].sort());
  assert.deepEqual([...HANDELSER.varning_ersatt].sort(), [...PRIORITY].sort());
});

test("the wildlife voice's word is the same in both apps and the server knows it", () => {
  const ord = "viltstracka:pa_strackan";
  for (const [app, kod] of [["Android", kotlin], ["iPhone", swift]]) assert.equal(kod.split(`"${ord}"`).length, 2, app);
  assert.ok(HANDELSER.varning.has(ord));
  assert.equal([...HANDELSER.varning].filter((v) => v.startsWith("viltstracka:")).length, 1, "no distance is counted for it");
});

test("the five switches' words are unchanged and the wildlife voice has its own", () => {
  const egna = [...HANDELSER.installning].filter((v) => /:(pa|av)$/.test(v)).map((v) => v.split(":")[0]);
  assert.deepEqual([...new Set(egna)].sort(),
    ["accident", "autostart", "camera", "icing_point", "kommunvarning", "slippery_segment", "viltstracka", "wildlife"]);
});

test("the reports have a name for every kind of warning", () => {
  for (const [fil, namn] of [["supabase/functions/admin-mcp/karna.ts", "FARA"], ["scripts/veckorapporten.ts", "FAROR"]]) {
    const block = las(fil).match(new RegExp(`const ${namn}: Record<string, string> = \\{([^}]*)\\}`))![1];
    for (const k of PRIORITY) assert.match(block, new RegExp(`\\b${k}: "`), `${fil}: ${k}`);
  }
});
