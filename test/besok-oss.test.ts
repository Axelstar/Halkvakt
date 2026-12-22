// Våra egna besök räknas bort hela dygnet (sql/210, DECISIONS #1174): en märkt rad märker dagsbesökarens tidigare och senare rader,
// ett tomt besokare sprider inget, och det som redan stod märks när filen körs. Alla besökare här är påhittade.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";

// The trigger runs in a schema of its own, so that the other test files, which run at the same time, never meet its rows.
const URL_ = process.env.TEST_DATABASE_URL;
test("en märkt visning märker dagsbesökarens hela dygn", { skip: !URL_ && "TEST_DATABASE_URL saknas" }, async () => {
  const c = new pg.Client({ connectionString: URL_ });
  await c.connect();
  try {
    await c.query("DROP SCHEMA IF EXISTS oss_prov CASCADE; CREATE SCHEMA oss_prov; SET search_path = oss_prov, public");
    await c.query(`CREATE TABLE besok (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ts timestamptz NOT NULL DEFAULT now(),
      sida text NOT NULL, besokare text NOT NULL DEFAULT '', oss boolean NOT NULL DEFAULT false)`);
    const rad = (namn: string, besokare: string, oss = false, ts = "now()") =>
      c.query(`INSERT INTO besok (ts, sida, besokare, oss) VALUES (${ts}, $1, $2, $3)`, [`/${namn}/`, besokare, oss]);
    await rad("c1", "c", true);   // stood before the file: marked
    await rad("c2", "c");         // stood before the file: not marked
    const fil = readFileSync(new URL("../sql/210_besok_oss_dygnet.sql", import.meta.url), "utf8").replace(/\bpublic\./g, "oss_prov.");
    await c.query(fil);
    await c.query(fil);   // idempotent
    await rad("a1", "a");
    await rad("a2", "a");
    await rad("a-gammal", "a", false, "now() - interval '3 days'");
    await rad("b1", "b");
    await rad("e1", "");
    await rad("a3", "a", true);
    await rad("a4", "a");
    await rad("b2", "b");
    await rad("e2", "", true);
    await rad("e3", "");
    await rad("c3", "c");
    const { rows } = await c.query("SELECT trim(both '/' from sida) AS namn, oss FROM besok ORDER BY id");
    assert.deepEqual(Object.fromEntries(rows.map((r) => [r.namn, r.oss])), {
      c1: true, c2: true, c3: true,
      a1: true, a2: true, "a-gammal": false, a3: true, a4: true,
      b1: false, b2: false,
      e1: false, e2: true, e3: false,
    });
  } finally {
    await c.query("DROP SCHEMA IF EXISTS oss_prov CASCADE").catch(() => {});
    await c.end();
  }
});
