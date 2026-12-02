// Förslag utbyggnad på admin.halkvakt.se (DECISIONS #1029): ett eget menyval, dokumenten hålls isär från Mallar och rutiner med
// slug-prefixet utb-, och ett dokument med inbakade bilder (upp till MAX_UTB tecken) sparas helt. Funktionen körs här med Deno
// och fetch utbytta, och provet läser vad den skulle ha frågat databasen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The functions import postgres from deno.land; only the documents are tried here, so a stub is enough.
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
  const url = String(input), metod = init?.method ?? "GET";
  if (url.includes("/auth/v1/user")) return Response.json({ id: "00000000-0000-4000-8000-000000000001" });
  if (url.includes("/rest/v1/admin_behorighet")) return Response.json([{ epost: "prov@halkvakt.se", menyval }]);
  anrop.push({ url: decodeURIComponent(url), metod, kropp: typeof init?.body === "string" ? init.body : undefined });
  if (metod === "GET") return Response.json(url.includes("slug=eq.") ? [{ slug: "x", rubrik: "x", text: "" }] : []);
  return new Response(null, { status: 201 });
}) as typeof fetch;

await import("../supabase/functions/admin/index.ts");

const AUTH = { Authorization: "Bearer prov" };
const hamta = (fraga: string) => hantera(new Request(`http://localhost:54321/functions/v1/admin?${fraga}`, { headers: AUTH }));
const skicka = (kropp: unknown) =>
  hantera(new Request("http://localhost:54321/functions/v1/admin", { method: "POST", headers: AUTH, body: JSON.stringify(kropp) }));
const forsok = async (val: string[], f: () => Promise<Response>) => { menyval = val; anrop = []; const r = await f(); return { status: r.status, anrop }; };

test("utbyggnad är ett eget menyval: mallar räcker inte", async () => {
  const r = await forsok(["mallar"], () => hamta("del=utbyggnad"));
  assert.equal(r.status, 403);
  assert.equal(r.anrop.length, 0);
});

test("listorna hålls isär med prefixet utb-", async () => {
  const m = await forsok(["mallar"], () => hamta("del=mallar"));
  assert.equal(m.status, 200);
  assert.match(m.anrop[0].url, /admin_dokument\?select=slug,grupp,rubrik,ordning,andrad,andrad_av&slug=not\.like\.utb-\*&/);
  const u = await forsok(["utbyggnad"], () => hamta("del=utbyggnad"));
  assert.equal(u.status, 200);
  assert.match(u.anrop[0].url, /admin_dokument\?select=slug,grupp,rubrik,ordning,andrad,andrad_av&slug=like\.utb-\*&/);
});

test("Mallar kan inte läsa, ändra eller ta bort ett utb-dokument, och tvärtom", async () => {
  const alla = ["mallar", "utbyggnad"];
  for (const f of [
    () => hamta("del=mallar&slug=utb-viltolyckor"),
    () => skicka({ del: "mallar", gor: "spara", slug: "utb-viltolyckor", grupp: "g", rubrik: "r", text: "t" }),
    () => skicka({ del: "mallar", gor: "tabort", slug: "utb-viltolyckor" }),
    () => hamta("del=utbyggnad&slug=postningsrutinen"),
    () => skicka({ del: "utbyggnad", gor: "spara", slug: "postningsrutinen", grupp: "g", rubrik: "r", text: "t" }),
    () => skicka({ del: "utbyggnad", gor: "tabort", slug: "postningsrutinen" }),
  ]) {
    const r = await forsok(alla, f);
    assert.equal(r.status, 400);
    assert.equal(r.anrop.length, 0, "inget anrop till admin_dokument");
  }
  const ratt = await forsok(alla, () => hamta("del=utbyggnad&slug=utb-viltolyckor"));
  assert.equal(ratt.status, 200);
  assert.match(ratt.anrop[0].url, /slug=eq\.utb-viltolyckor$/);
});

test("ett dokument med bilder sparas helt upp till MAX_UTB, ett större avvisas", async () => {
  const bild = "![Kartan](data:image/jpeg;base64," + "A".repeat(1_200_000) + ")";
  const text = "## Kartan\n\n" + bild + "\n";
  const r = await forsok(["utbyggnad"], () => skicka({ del: "utbyggnad", gor: "spara", slug: "utb-viltolyckor", grupp: "Förslag utbyggnad", rubrik: "Viltolyckor", text }));
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(r.anrop[0].kropp!).text, text);
  const stor = await forsok(["utbyggnad"], () => skicka({ del: "utbyggnad", gor: "spara", slug: "utb-viltolyckor", grupp: "g", rubrik: "r", text: "x".repeat(3_000_001) }));
  assert.equal(stor.status, 413);
  assert.equal(stor.anrop.length, 0);
});

test("Mallar och rutiner sparar som förut: texten kortas till 60 000 tecken", async () => {
  const r = await forsok(["mallar"], () => skicka({ del: "mallar", gor: "spara", slug: "postningsrutinen", grupp: "g", rubrik: "r", text: "x".repeat(70_000) }));
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(r.anrop[0].kropp!).text.length, 60_000);
});
