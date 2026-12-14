// Releaser på admin.halkvakt.se (DECISIONS #1126, #1129): förslag och släpp per plattform, under Teamet med menyvalet prioriteringar.
// Funktionen körs här med Deno och fetch utbytta, och provet läser vad den skulle ha frågat databasen.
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

const ID = "11111111-1111-4111-8111-111111111111", SAKNAS = "22222222-2222-4222-8222-222222222222";
let menyval: string[] = [], status = "forslag";
let anrop: { url: string; metod: string; kropp?: string }[] = [];
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input), metod = init?.method ?? "GET";
  if (url.includes("/auth/v1/user")) return Response.json({ id: "00000000-0000-4000-8000-000000000001" });
  if (url.includes("/rest/v1/admin_behorighet")) return Response.json([{ epost: "prov@halkvakt.se", menyval }]);
  anrop.push({ url: decodeURIComponent(url), metod, kropp: typeof init?.body === "string" ? init.body : undefined });
  if (metod === "GET" && url.includes("admin_releaser?select=status")) return Response.json(url.includes(SAKNAS) ? [] : [{ status }]);
  if (metod === "GET") return Response.json([]);
  if (url.includes("admin_logg")) return new Response(null, { status: 201 });
  if (metod === "DELETE") return Response.json(url.includes(SAKNAS) ? [] : [{ id: ID }]);
  return Response.json([{ id: ID }], { status: metod === "POST" ? 201 : 200 });
}) as typeof fetch;

await import("../supabase/functions/admin/index.ts");

const AUTH = { Authorization: "Bearer prov" };
const hamta = (fraga: string) => hantera(new Request(`http://localhost:54321/functions/v1/admin?${fraga}`, { headers: AUTH }));
const skicka = (kropp: unknown) =>
  hantera(new Request("http://localhost:54321/functions/v1/admin", { method: "POST", headers: AUTH, body: JSON.stringify(kropp) }));
const forsok = async (val: string[], f: () => Promise<Response>) => { menyval = val; anrop = []; const r = await f(); return { status: r.status, anrop }; };

const rel = (a: { url: string }[]) => a.filter((x) => x.url.includes("admin_releaser"));

test("releaser kräver prioriteringar", async () => {
  assert.equal((await forsok(["statistik"], () => hamta("del=releaser"))).status, 403);
  const r = await forsok(["prioriteringar"], () => hamta("del=releaser"));
  assert.equal(r.status, 200);
  assert.match(rel(r.anrop)[0].url, /order=datum\.desc\.nullsfirst/);
});

test("ett släpp sparas med fälten rensade, och ändringen loggas med vem", async () => {
  const r = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "spara", status: "slappt", plattform: "iphone",
    version: " 0.4.4 (101) ", datum: "2026-12-11", rubrik: "iPhone 0.4.4", overblick: "Röstens volym.", artifakt: "https://claude.ai/artifact/x", beskrivning: "" }));
  assert.equal(r.status, 200);
  const [ny] = rel(r.anrop);
  assert.equal(ny.metod, "POST");
  const k = JSON.parse(ny.kropp!);
  assert.equal(k.version, "0.4.4 (101)");
  assert.equal(k.artifakt, "https://claude.ai/artifact/x");
  assert.equal(k.beskrivning, null);
  assert.equal(k.andrad_av, "prov@halkvakt.se");
  assert.equal(JSON.parse(r.anrop.find((a) => a.url.includes("admin_logg"))!.kropp!).gor, "ny_release");
});

test("releaser prövar fälten: plattform, rubrik, datum för ett släpp och https-länkar", async () => {
  const bas = { del: "releaser", gor: "spara", status: "forslag", plattform: "android", rubrik: "Android 0.4.5" };
  for (const [fel, andring] of [["plattform", { plattform: "windows" }], ["rubrik", { rubrik: " " }], ["datum", { status: "slappt" }],
    ["länk", { artifakt: "http:fel-utan-https" }], ["länk", { beskrivning: "javascript:alert(1)" }]] as const) {
    const r = await forsok(["prioriteringar"], () => skicka({ ...bas, ...andring }));
    assert.equal(r.status, 400, fel);
    assert.equal(rel(r.anrop).length, 0, fel);
  }
  const r = await forsok(["prioriteringar"], () => skicka(bas));
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(rel(r.anrop)[0].kropp!).datum, null);
});

test("en ändring och en borttagning går på id, och ett okänt id ger 404", async () => {
  const r = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "spara", id: ID, plattform: "webb", rubrik: "Webben" }));
  assert.equal(rel(r.anrop)[0].metod, "PATCH");
  assert.match(rel(r.anrop)[0].url, new RegExp(`id=eq.${ID}`));
  assert.equal((await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "tabort", id: ID }))).status, 200);
  assert.equal((await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "tabort", id: SAKNAS }))).status, 404);
  assert.equal((await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "tabort", id: "1; drop" }))).status, 400);
});

test("en ny release får PRD-mallen ifylld, och en egen beskrivning skrivs över den", async () => {
  const r = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "spara", plattform: "bada", version: "0.4.4", rubrik: "Kommunnotiserna", overblick: "Notis vid halka." }));
  const prd = JSON.parse(rel(r.anrop)[0].kropp!).prd as string;
  assert.match(prd, /^# Kommunnotiserna\n/);
  assert.match(prd, /\*\*Release:\*\* iPhone och Android 0\.4\.4/);
  for (const h of ["Problemet", "Mål", "Utanför releasen", "Användarberättelser", "Krav", "Hur vi vet att det fungerar", "Öppna frågor", "Tidplan och beroenden"])
    assert.match(prd, new RegExp(`\\n## ${h}\\n`), h);
  assert.match(prd, /> Notis vid halka\./);
  const egen = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "spara", plattform: "webb", rubrik: "Webben", prd: "# Egen" }));
  assert.equal(JSON.parse(rel(egen.anrop)[0].kropp!).prd, "# Egen");
  const andra = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "spara", id: ID, plattform: "webb", rubrik: "Webben" }));
  assert.equal("prd" in JSON.parse(rel(andra.anrop)[0].kropp!), false, "en ändring utan prd rör inte beskrivningen");
});

test("en release läses med sina kommentarer, och ett okänt id avvisas", async () => {
  const r = await forsok(["prioriteringar"], () => hamta(`del=releaser&id=${ID}`));
  assert.equal(r.status, 404);   // the stub has no row; the two reads are what matters
  assert.ok(rel(r.anrop).some((a) => a.url.includes(`admin_releaser_kommentar?select=id,text,av,skapad,citat,forekomst,stangd,stangd_av&release=eq.${ID}`)));
  assert.equal((await forsok(["prioriteringar"], () => hamta("del=releaser&id=x"))).status, 400);
});

test("kommentarer går bara på ett förslag, loggas, och bara ens egen tas bort", async () => {
  status = "forslag";
  const r = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "kommentera", id: ID, text: " Ser bra ut " }));
  assert.equal(r.status, 200);
  const k = rel(r.anrop).find((a) => a.url.includes("admin_releaser_kommentar") && a.metod === "POST")!;
  assert.deepEqual(JSON.parse(k.kropp!), { release: ID, text: "Ser bra ut", av: "prov@halkvakt.se" });
  assert.equal(JSON.parse(r.anrop.find((a) => a.url.includes("admin_logg"))!.kropp!).gor, "kommentera_release");
  status = "slappt";
  assert.equal((await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "kommentera", id: ID, text: "Sent" }))).status, 409);
  status = "forslag";
  assert.equal((await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "kommentera", id: SAKNAS, text: "x" }))).status, 404);
  assert.equal((await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "kommentera", id: ID, text: " " }))).status, 400);
  const bort = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "tabortkommentar", kommentar: ID }));
  assert.equal(bort.status, 200);
  assert.match(rel(bort.anrop)[0].url, /av=eq\.prov@halkvakt\.se/);
});

test("en kommentar i texten bär citatet och förekomsten, och kan stängas och öppnas igen av vem som helst", async () => {
  status = "forslag";
  const r = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "kommentera", id: ID, text: "Stämmer det?", citat: " högst en notis per kommun ", forekomst: 1 }));
  assert.equal(r.status, 200);
  const k = rel(r.anrop).find((a) => a.url.includes("admin_releaser_kommentar") && a.metod === "POST")!;
  assert.deepEqual(JSON.parse(k.kropp!), { release: ID, text: "Stämmer det?", av: "prov@halkvakt.se", citat: "högst en notis per kommun", forekomst: 1 });
  const utan = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "kommentera", id: ID, text: "Allmänt", forekomst: 3 }));
  assert.equal("citat" in JSON.parse(rel(utan.anrop).find((a) => a.metod === "POST")!.kropp!), false, "utan citat ingen förekomst");
  const st = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "stang", kommentar: ID }));
  assert.equal(st.status, 200);
  const patch = JSON.parse(rel(st.anrop).find((a) => a.metod === "PATCH")!.kropp!);
  assert.equal(patch.stangd_av, "prov@halkvakt.se");
  assert.ok(patch.stangd);
  const op = await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "oppna", kommentar: ID }));
  assert.deepEqual(JSON.parse(rel(op.anrop).find((a) => a.metod === "PATCH")!.kropp!), { stangd: null, stangd_av: null });
  assert.equal((await forsok(["prioriteringar"], () => skicka({ del: "releaser", gor: "stang", kommentar: "x" }))).status, 400);
});
