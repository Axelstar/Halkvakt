// Besöken på viltsidorna (sql/209, kort #687): adminens del vilt kräver menyvalet statistik och ett rimligt datumspann, och
// vilt_besok() räknar hela landets sida, rådsidan och kommunerna för sig. Alla adresser och tal här är påhittade.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import pg from "pg";

registerHooks({
  resolve: (spec, ctx, next) =>
    spec.startsWith("https://") ? { url: "data:text/javascript,export default function postgres() {}", shortCircuit: true } : next(spec, ctx),
});

let hantera: (req: Request) => Promise<Response> = () => { throw new Error("Deno.serve anropades inte"); };
(globalThis as Record<string, unknown>).Deno = {
  env: { get: (k: string) => ({ SUPABASE_URL: "http://localhost:54321", SUPABASE_SERVICE_ROLE_KEY: "nyckel" } as Record<string, string>)[k] },
  serve: (h: typeof hantera) => { hantera = h; },
};
let menyval: string[] = [];
let anrop: { url: string; kropp?: string }[] = [];
const riktigFetch = globalThis.fetch;

test("adminens del vilt kräver statistik och ett giltigt spann", async () => {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/auth/v1/user")) return Response.json({ id: "00000000-0000-4000-8000-000000000001" });
    if (url.includes("/rest/v1/admin_behorighet")) return Response.json([{ epost: "bengt@exempel.se", menyval }]);
    anrop.push({ url, kropp: typeof init?.body === "string" ? init.body : undefined });
    return Response.json({ riket: null, kommuner: [] });
  }) as typeof fetch;
  try {
    await import("../supabase/functions/admin/index.ts");
    const fraga = async (q: string) => {
      anrop = [];
      return (await hantera(new Request(`https://x/functions/v1/admin?${q}`, { headers: { authorization: "Bearer a.b.c", origin: "https://admin.halkvakt.se" } }))).status;
    };
    menyval = ["olyckor"];
    assert.equal(await fraga("del=vilt&fran=2026-12-01&till=2026-12-21"), 403);
    assert.deepEqual(anrop, [], "inget läses utan behörighet");
    menyval = ["statistik"];
    assert.equal(await fraga("del=vilt&fran=2026-12-01&till=2026-12-21"), 200);
    assert.ok(anrop[0].url.endsWith("/rest/v1/rpc/vilt_besok"));
    assert.deepEqual(JSON.parse(anrop[0].kropp!), { p_fran: "2026-12-01", p_till: "2026-12-21" });
    for (const q of ["del=vilt", "del=vilt&fran=2026-12-21&till=2026-12-01", "del=vilt&fran=2025-01-01&till=2026-12-21"]) {
      assert.equal(await fraga(q), 400, q);
      assert.deepEqual(anrop, []);
    }
  } finally { globalThis.fetch = riktigFetch; }
});

// The function runs in a schema of its own, so that the other test files, which run at the same time, never meet its rows.
const URL_ = process.env.TEST_DATABASE_URL;
test("vilt_besok räknar landet, råden och kommunerna, i svenska dygn", { skip: !URL_ && "TEST_DATABASE_URL saknas" }, async () => {
  const c = new pg.Client({ connectionString: URL_ });
  await c.connect();
  try {
    await c.query("DROP SCHEMA IF EXISTS vilt_prov CASCADE; CREATE SCHEMA vilt_prov; SET search_path = vilt_prov, public");
    await c.query(`CREATE TABLE besok (ts timestamptz NOT NULL, sida text NOT NULL, kalla text NOT NULL DEFAULT '', typ text NOT NULL DEFAULT 'visning',
      besokare text NOT NULL DEFAULT '', oss boolean NOT NULL DEFAULT false)`);
    const fil = readFileSync(new URL("../sql/209_vilt_besok.sql", import.meta.url), "utf8").replace(/\bpublic\./g, "vilt_prov.").replace(/FUNCTION vilt_besok/g, "FUNCTION vilt_prov.vilt_besok");
    await c.query(fil);
    await c.query(fil);   // idempotent
    const rad = (ts: string, sida: string, besokare: string, o: { kalla?: string; typ?: string; oss?: boolean } = {}) =>
      c.query("INSERT INTO besok VALUES ($1, $2, $3, $4, $5, $6)", [ts, sida, o.kalla ?? "", o.typ ?? "visning", besokare, o.oss ?? false]);
    await rad("2027-01-10T10:00:00Z", "/vilt/", "a");
    await rad("2027-01-10T10:01:00Z", "/vilt/exempelby/", "a", { kalla: "(intern)" });
    await rad("2027-01-10T10:02:00Z", "/vilt/exempelby/index.html", "a", { kalla: "(intern)" });
    await rad("2027-01-10T10:03:00Z", "/vilt/exempelby/", "a", { kalla: "(intern)", typ: "appklick" });
    await rad("2027-01-10T23:30:00Z", "/vilt/exempelby/", "b", { kalla: "www.google.com" });   // 11 January in Sweden
    await rad("2027-01-11T09:00:00Z", "/vilt/provstad/", "b");
    await rad("2027-01-11T09:00:00Z", "/vilt/olycka/", "c");
    await rad("2027-01-11T09:00:00Z", "/vilt/provstad/", "d", { oss: true });
    await rad("2027-01-11T09:00:00Z", "/ort/provstad/", "e");
    await rad("2027-01-12T09:00:00Z", "/vilt/", "f");
    const las = async (fran: string, till: string) => (await c.query("SELECT vilt_besok($1::date, $2::date) AS j", [fran, till])).rows[0].j;
    const j = await las("2027-01-10", "2027-01-11");
    const v = (visningar: number, besokare: number, ingangar: number, appklick: number) => ({ visningar, besokare, ingangar, appklick });
    assert.deepEqual(j.riket, v(1, 1, 1, 0));
    assert.deepEqual(j.olycka, v(1, 1, 1, 0));
    assert.deepEqual(j.kommuner, [{ slug: "exempelby", ...v(3, 2, 1, 1) }, { slug: "provstad", ...v(1, 1, 1, 0) }]);
    assert.deepEqual(j.totalt, v(6, 3, 4, 1));
    assert.deepEqual(j.per_dag, [{ dag: "2027-01-10", riket: 1, kommuner: 2 }, { dag: "2027-01-11", riket: 0, kommuner: 2 }]);
    const tom = await las("2026-01-01", "2026-01-02");
    assert.deepEqual([tom.riket, tom.kommuner, tom.per_dag], [null, [], []]);
    await assert.rejects(las("2027-01-11", "2027-01-10"), /fel datum/);
  } finally {
    await c.query("DROP SCHEMA IF EXISTS vilt_prov CASCADE");
    await c.end();
  }
});
