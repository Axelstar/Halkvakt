// Tavlan och översikten i admin-funktionen (sql/159, DECISIONS #1060): delen kort kräver menyvalet prioriteringar och delen
// oversikt menyvalet statistik, ett kort prövas innan det sparas, och varje ändring loggas med vem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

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
let anrop: { url: string; metod: string; kropp?: string }[] = [];
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = decodeURIComponent(String(input)), metod = init?.method ?? "GET";
  if (url.includes("/auth/v1/user")) return Response.json({ id: "00000000-0000-4000-8000-000000000001" });
  if (url.includes("/rest/v1/admin_behorighet")) return Response.json([{ epost: "bengt@exempel.se", menyval }]);
  anrop.push({ url, metod, kropp: typeof init?.body === "string" ? init.body : undefined });
  if (url.includes("rpc/admin_oversikt")) return Response.json({ idag: "2026-12-05" });
  if (url.includes("admin_kort_kommentar") && metod === "POST") {
    const k = JSON.parse(String(init?.body));
    return k.kort === 99 ? Response.json({ code: "23503" }, { status: 409 }) : Response.json([{ id: 3, ...k, skapad: "2026-12-10T10:00:00Z" }]);
  }
  if (url.includes("admin_kort") && metod === "PATCH" && url.includes("id=eq.99")) return Response.json([]);
  if (url.includes("admin_kort") && metod !== "GET") return Response.json([{ id: 7, rubrik: "Kort", kolumn: "nu" }]);
  return Response.json([]);
}) as typeof fetch;

await import("../supabase/functions/admin/index.ts");
const get = (q: string) => hantera(new Request(`http://x/admin?${q}`, { headers: { Authorization: "Bearer t" } }));
const post = (kropp: unknown) => hantera(new Request("http://x/admin", { method: "POST", headers: { Authorization: "Bearer t" }, body: JSON.stringify(kropp) }));

test("översikten kräver statistik och skickar fönstret vidare", async () => {
  menyval = ["prioriteringar"];
  assert.equal((await get("del=oversikt")).status, 403);
  menyval = ["statistik"];
  anrop = [];
  const r = await get("del=oversikt&dagar=30");
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(anrop[0].kropp!).p_dagar, 30);
  await get("del=oversikt&dagar=365");
  assert.equal(JSON.parse(anrop[1].kropp!).p_dagar, 7, "ett okänt fönster blir 7");
});

test("tavlan kräver prioriteringar, prövar fälten och loggar ändringen", async () => {
  menyval = ["statistik"];
  assert.equal((await get("del=kort")).status, 403);
  assert.equal((await post({ del: "kort", gor: "skapa", rubrik: "X" })).status, 403);
  menyval = ["prioriteringar"];
  assert.equal((await get("del=kort")).status, 200);
  anrop = [];
  assert.equal((await post({ del: "kort", gor: "skapa", rubrik: "" })).status, 400);
  assert.equal((await post({ del: "kort", gor: "skapa", rubrik: "Ny", kolumn: "senare" })).status, 400);
  assert.equal(anrop.length, 0, "inget sparas när fälten är fel");
  assert.equal((await post({ del: "kort", gor: "skapa", rubrik: "Ny", kolumn: "nu" })).status, 200);
  const logg = anrop.find((a) => a.url.includes("admin_logg"));
  assert.ok(logg);
  assert.deepEqual(JSON.parse(logg.kropp!), { vem: "bengt@exempel.se", kanal: "admin", gor: "skapa_kort", detalj: { id: 7, rubrik: "Ny", kolumn: "nu" } });
  assert.equal((await post({ del: "kort", gor: "andra", id: 7, kolumn: "klart" })).status, 200);
  assert.equal((await post({ del: "kort", gor: "andra", id: 99, kolumn: "klart" })).status, 404);
  assert.equal((await post({ del: "kort", gor: "andra", id: 7 })).status, 400, "inget att ändra");
  assert.equal((await post({ del: "kort", gor: "tabort", id: 7 })).status, 200);
});

test("kommentarerna kräver prioriteringar, sparar vem och loggar", async () => {
  menyval = ["statistik"];
  assert.equal((await get("del=kort&vy=kommentarer")).status, 403);
  assert.equal((await post({ del: "kort", gor: "kommentera", id: 7, text: "Hej" })).status, 403);
  menyval = ["prioriteringar"];
  anrop = [];
  assert.equal((await get("del=kort&vy=kommentarer")).status, 200);
  assert.ok(anrop[0].url.includes("/rest/v1/admin_kort_kommentar?"), "läser kommentarstabellen, inte tavlan");
  anrop = [];
  assert.equal((await post({ del: "kort", gor: "kommentera", id: 7, text: "   " })).status, 400);
  assert.equal((await post({ del: "kort", gor: "kommentera", id: 7, text: "x".repeat(2001) })).status, 400);
  assert.equal(anrop.length, 0, "inget sparas när texten är fel");
  const r = await post({ del: "kort", gor: "kommentera", id: 7, text: " Klart på iPhone. ", av: "nagon@annan.se" });
  assert.equal(r.status, 200);
  const k = await r.json();
  assert.equal(k.av, "bengt@exempel.se", "vem kommer från inloggningen, aldrig från anropet");
  assert.equal(k.text, "Klart på iPhone.");
  const logg = anrop.find((a) => a.url.includes("admin_logg"));
  assert.deepEqual(JSON.parse(logg!.kropp!), { vem: "bengt@exempel.se", kanal: "admin", gor: "kommentera_kort", detalj: { id: 7, kommentar: 3 } });
  assert.equal((await post({ del: "kort", gor: "kommentera", id: 99, text: "Hej" })).status, 404, "kortet är borttaget");
});
