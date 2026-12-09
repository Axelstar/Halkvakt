// admin-mcp (DECISIONS #1060): Claude-kopplingen till adminpanelen. Hela inloggningen körs här mot en liten PostgREST i minnet:
// metadatan, registreringen (bara Claudes och localhosts adresser), godkännandet på admin.halkvakt.se, PKCE, att en kod bara
// gäller en gång, förnyelsen som byter nyckel, och att en person som tas bort under Användare tappar åtkomsten direkt. Sedan
// verktygen: de syns och fungerar bara med rätt menyval, och en ändring på tavlan loggas med vem som gjorde den.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { KOMMUNNAMN } from "../supabase/functions/_shared/kommunnamn.ts";
import { rensaKort } from "../supabase/functions/_shared/admin-data.ts";

const SB = "http://localhost:54321";
type Rad = Record<string, unknown>;
const db: Record<string, Rad[]> = { admin_behorighet: [], admin_mcp_klient: [], admin_mcp_kod: [], admin_mcp_nyckel: [], admin_kort: [], admin_logg: [], social_tips: [], social_installning: [], social_konton: [], social_trender: [] };
const anvandare: Record<string, string> = {};   // Supabase-nyckel från sidan → användarens id
let oversiktSvar: Rad = {};
let detaljSvar: Rad = {};
let nastaKort = 1;

function filtrera(rader: Rad[], q: URLSearchParams) {
  return rader.filter((r) => [...q.entries()].every(([k, v]) => {
    if (["select", "order", "on_conflict"].includes(k)) return true;
    const [op, ...rest] = v.split("."); const val = rest.join(".");
    if (op === "eq") return String(r[k]) === val;
    if (op === "gt") return String(r[k]) > val;
    if (v === "not.is.null") return r[k] != null;
    return true;
  }));
}

(globalThis as Record<string, unknown>).Deno = {
  env: { get: (k: string) => ({ SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: "tjanstenyckel" } as Record<string, string>)[k] },
  serve: (h: (r: Request) => Promise<Response>) => { hantera = h; },
};
let hantera: (r: Request) => Promise<Response> = () => { throw new Error("Deno.serve anropades inte"); };

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(String(input)), metod = init?.method ?? "GET";
  if (url.pathname === "/auth/v1/user") {
    const t = String((init?.headers as Record<string, string>)?.Authorization ?? "").replace("Bearer ", "");
    return anvandare[t] ? Response.json({ id: anvandare[t] }) : new Response("{}", { status: 401 });
  }
  if (url.pathname === "/rest/v1/rpc/admin_oversikt") return Response.json(oversiktSvar);
  if (url.pathname === "/rest/v1/rpc/admin_detaljer") return Response.json(detaljSvar);
  const tabell = url.pathname.replace("/rest/v1/", "");
  const rader = db[tabell];
  if (!rader) return new Response("{}", { status: 404 });
  const kropp = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  if (metod === "GET") {
    let ut = filtrera(rader, url.searchParams);
    if ((url.searchParams.get("select") ?? "").includes("admin_mcp_klient(")) {
      ut = ut.map((r) => ({ ...r, admin_mcp_klient: { namn: db.admin_mcp_klient.find((k) => k.id === r.klient)?.namn } }));
    }
    return Response.json(ut);
  }
  if (metod === "POST") {
    const nya = (Array.isArray(kropp) ? kropp : [kropp]).map((r: Rad) => {
      if (tabell === "admin_kort") return { id: nastaKort++, text: "", kolumn: "nasta", omrade: "", agare: "", ordning: 0, ...r };
      if (tabell === "social_tips") return { id: rader.length + 1, underrad: "", status: "forslag", ...r };
      return { ...r };
    });
    rader.push(...nya);
    return Response.json(nya, { status: 201 });
  }
  const traff = filtrera(rader, url.searchParams);
  if (metod === "DELETE") {
    db[tabell] = rader.filter((r) => !traff.includes(r));
    return Response.json(traff);
  }
  if (metod === "PATCH") { traff.forEach((r) => Object.assign(r, kropp)); return Response.json(traff); }
  return new Response("{}", { status: 405 });
}) as typeof fetch;

const { PUBLIK } = await import("../supabase/functions/admin-mcp/index.ts");
const BAS = "http://localhost:54321/functions/v1/admin-mcp";
const anrop = (vag: string, init: RequestInit = {}) => hantera(new Request(BAS + vag, init));
const post = (vag: string, kropp: unknown, h: Record<string, string> = {}) =>
  anrop(vag, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(kropp) });
const form = (vag: string, f: Record<string, string>) =>
  anrop(vag, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(f).toString() });
const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const verifierare = "en-hemlig-verifierare-som-ar-langre-an-fyrtiotre-tecken-ja";
const utmaning = b64url(createHash("sha256").update(verifierare).digest());
const AXEL = "00000000-0000-4000-8000-0000000000a1";
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";

db.admin_behorighet.push({ anvandare: AXEL, epost: "axel@exempel.se", menyval: ["statistik"] });
anvandare["sidnyckel-axel"] = AXEL;
anvandare["sidnyckel-okand"] = "00000000-0000-4000-8000-0000000000ff";   // ett Auth-konto utan rad i admin_behorighet

async function kopplaIn(): Promise<{ klient: string; access: string; refresh: string }> {
  const reg = await (await post("/register", { redirect_uris: [CALLBACK], client_name: "Claude" })).json();
  const g = await post("/godkann", { client_id: reg.client_id, redirect_uri: CALLBACK, code_challenge: utmaning, code_challenge_method: "S256", state: "s1" },
    { Authorization: "Bearer sidnyckel-axel" });
  const kod = new URL((await g.json()).till).searchParams.get("code")!;
  const t = await (await form("/token", { grant_type: "authorization_code", code: kod, code_verifier: verifierare, client_id: reg.client_id, redirect_uri: CALLBACK })).json();
  return { klient: reg.client_id, access: t.access_token, refresh: t.refresh_token };
}
const rpc = (access: string, method: string, params: Rad = {}, id = 1) =>
  post("", { jsonrpc: "2.0", id, method, params }, { Authorization: `Bearer ${access}` });

test("metadatan pekar på admin.halkvakt.se och kräver PKCE, och filen på sidan är samma", async () => {
  const pr = await (await anrop("/.well-known/oauth-protected-resource")).json();
  assert.equal(pr.resource, PUBLIK);
  assert.deepEqual(pr.authorization_servers, ["https://admin.halkvakt.se"]);
  const as = await (await anrop("/.well-known/oauth-authorization-server")).json();
  assert.equal(as.issuer, "https://admin.halkvakt.se");
  assert.equal(as.authorization_endpoint, "https://admin.halkvakt.se/claude.html");
  assert.deepEqual(as.code_challenge_methods_supported, ["S256"]);
  assert.equal(as.token_endpoint, `${PUBLIK}/token`);
  const fil = JSON.parse(readFileSync("supabase/functions/admin-mcp/oauth-authorization-server.json", "utf8"));
  assert.deepEqual(fil, as, "kopiera metadatan till halkvakt-admin/.well-known/oauth-authorization-server (och filen här)");
});

test("utan nyckel svarar MCP 401 med vägen till metadatan", async () => {
  const r = await post("", { jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  assert.equal(r.status, 401);
  assert.match(r.headers.get("www-authenticate") ?? "", /resource_metadata="[^"]+\/admin-mcp\/\.well-known\/oauth-protected-resource"/);
  assert.equal((await rpc("pahittad-nyckel-som-ar-lang-nog-1234", "initialize")).status, 401);
});

test("registreringen godtar bara Claudes och localhosts återvändsadresser", async () => {
  assert.equal((await post("/register", { redirect_uris: ["https://ond.example.com/callback"] })).status, 400);
  assert.equal((await post("/register", { redirect_uris: ["https://claude.ai.ond.example.com/api/mcp/auth_callback"] })).status, 400);
  assert.equal((await post("/register", { redirect_uris: [] })).status, 400);
  assert.equal((await post("/register", { redirect_uris: ["http://localhost:6274/oauth/callback"] })).status, 201);
  const r = await post("/register", { redirect_uris: [CALLBACK, "https://claude.com/api/mcp/auth_callback"] });
  assert.equal(r.status, 201);
  assert.match((await r.json()).client_id, /^[A-Za-z0-9_-]{16,64}$/);
});

test("godkännandet kräver en inloggad adminanvändare, rätt adress och PKCE", async () => {
  const reg = await (await post("/register", { redirect_uris: [CALLBACK] })).json();
  const bas = { client_id: reg.client_id, redirect_uri: CALLBACK, code_challenge: utmaning, code_challenge_method: "S256" };
  assert.equal((await post("/godkann", bas)).status, 401);
  assert.equal((await post("/godkann", bas, { Authorization: "Bearer sidnyckel-okand" })).status, 401, "ett eget Auth-konto utan behörighet");
  assert.equal((await post("/godkann", { ...bas, redirect_uri: "https://claude.com/api/mcp/auth_callback" }, { Authorization: "Bearer sidnyckel-axel" })).status, 400);
  assert.equal((await post("/godkann", { ...bas, code_challenge_method: "plain" }, { Authorization: "Bearer sidnyckel-axel" })).status, 400);
  const k = await (await anrop(`/klient?client_id=${reg.client_id}`)).json();
  assert.deepEqual(k.omdirigering, ["claude.ai"]);
  const g = await post("/godkann", { ...bas, state: "abc" }, { Authorization: "Bearer sidnyckel-axel" });
  assert.equal(g.status, 200);
  assert.equal(g.headers.get("access-control-allow-origin"), "https://admin.halkvakt.se");
  const till = new URL((await g.json()).till);
  assert.equal(till.origin + till.pathname, CALLBACK);
  assert.equal(till.searchParams.get("state"), "abc");
  assert.ok(db.admin_mcp_kod.every((r) => String(r.hash).length === 64 && r.hash !== till.searchParams.get("code")), "koden sparas som sha256");
});

test("koden gäller en gång, bara med rätt verifierare, och nycklarna sparas som sha256", async () => {
  const reg = await (await post("/register", { redirect_uris: [CALLBACK] })).json();
  const ny = async () => new URL((await (await post("/godkann", { client_id: reg.client_id, redirect_uri: CALLBACK, code_challenge: utmaning, code_challenge_method: "S256" },
    { Authorization: "Bearer sidnyckel-axel" })).json()).till).searchParams.get("code")!;
  const k1 = await ny();
  const fel = await (await form("/token", { grant_type: "authorization_code", code: k1, code_verifier: "x".repeat(43), client_id: reg.client_id, redirect_uri: CALLBACK })).json();
  assert.equal(fel.error, "invalid_grant");
  const k2 = await ny();
  const ok = await (await form("/token", { grant_type: "authorization_code", code: k2, code_verifier: verifierare, client_id: reg.client_id, redirect_uri: CALLBACK })).json();
  assert.equal(ok.token_type, "Bearer");
  assert.equal(ok.expires_in, 3600);
  assert.ok(db.admin_mcp_nyckel.every((r) => r.hash !== ok.access_token && r.hash !== ok.refresh_token));
  const igen = await (await form("/token", { grant_type: "authorization_code", code: k2, code_verifier: verifierare, client_id: reg.client_id, redirect_uri: CALLBACK })).json();
  assert.equal(igen.error, "invalid_grant", "en kod används bara en gång");
});

test("verktygen följer menyvalen, och en ändring på tavlan loggas med vem", async () => {
  const { access } = await kopplaIn();
  const init = await (await rpc(access, "initialize", { protocolVersion: "2025-06-18" })).json();
  assert.equal(init.result.protocolVersion, "2025-06-18");
  assert.match(init.result.instructions, /axel@exempel\.se/);
  let namn = (await (await rpc(access, "tools/list")).json()).result.tools.map((t: Rad) => t.name);
  assert.deepEqual(namn, ["oversikt", "kommuner", "notiser", "varningar", "appversioner", "samtycken", "motorn"]);
  const nej = (await (await rpc(access, "tools/call", { name: "skapa_kort", arguments: { rubrik: "X" } })).json()).result;
  assert.equal(nej.isError, true);
  assert.equal(db.admin_kort.length, 0);

  db.admin_behorighet[0].menyval = ["statistik", "prioriteringar"];   // läses om vid nästa anrop
  namn = (await (await rpc(access, "tools/list")).json()).result.tools.map((t: Rad) => t.name);
  assert.ok(namn.includes("skapa_kort") && namn.includes("andra_kort") && namn.includes("tavlan"));
  const skapat = (await (await rpc(access, "tools/call", { name: "skapa_kort", arguments: { rubrik: "CarPlay ut", kolumn: "nu", agare: "Axel" } })).json()).result;
  assert.match(skapat.content[0].text, /#1 "CarPlay ut" ligger nu i Nu/);
  const flyttat = (await (await rpc(access, "tools/call", { name: "andra_kort", arguments: { id: 1, kolumn: "klart" } })).json()).result;
  assert.match(flyttat.content[0].text, /ligger i Klart/);
  assert.equal(db.admin_kort[0].andrad_av, "axel@exempel.se");
  assert.deepEqual(db.admin_logg.filter((l) => l.kanal === "claude").map((l) => l.gor), ["skapa_kort", "andra_kort"]);
  const saknas = (await (await rpc(access, "tools/call", { name: "andra_kort", arguments: { id: 99, kolumn: "nu" } })).json()).result;
  assert.equal(saknas.isError, true);
  const tomt = (await (await rpc(access, "tools/call", { name: "andra_kort", arguments: { id: 1 } })).json()).result;
  assert.equal(tomt.isError, true);
  db.admin_behorighet[0].menyval = ["statistik"];
});

test("översikten och kommunerna: summor, och bara det funktionen lämnar per kommun", async () => {
  const { access } = await kopplaIn();
  oversiktSvar = {
    idag: "2026-12-05", dagar_fonster: 7,
    nu: { vaktdagar: 14980, varningar: 9870, intro: 312, alltid: 197, nar: 61, nekad: 23, notiser_pa: 149, notiser_nekad: 40 },
    fore: { vaktdagar: 12700, varningar: 7560, intro: 271 },
    enheter: { delar: 1486, ios: 1010, android: 476, kommunvarning: 1122, erbjudanden: 300 },
    kommuner: [{ kommun: "0180", antal: 210 }, { kommun: "1280", antal: 130 }], utskick: [],
  };
  const o = (await (await rpc(access, "tools/call", { name: "oversikt", arguments: { dagar: 7 } })).json()).result;
  assert.match(o.content[0].text, /vakten igång: 2 140 per dag i snitt \(\+18 %\)/);
  assert.match(o.content[0].text, /delar kommunen just nu: 1 486/);
  const k = (await (await rpc(access, "tools/call", { name: "kommuner", arguments: { lan: "Skåne" } })).json()).result;
  assert.match(k.content[0].text, /Malmö \(Skåne län\): 130/);
  assert.doesNotMatch(k.content[0].text, /Stockholm/);
  assert.match(k.content[0].text, /minst 20 telefoner/);
  const n = (await (await rpc(access, "tools/call", { name: "notiser", arguments: {} })).json()).result;
  assert.match(n.content[0].text, /Inga notiser/);
});

test("förnyelsen byter nyckel, och den som tas bort under Användare kommer inte in längre", async () => {
  const { klient, access, refresh } = await kopplaIn();
  const ny = await (await form("/token", { grant_type: "refresh_token", refresh_token: refresh, client_id: klient })).json();
  assert.ok(ny.access_token && ny.refresh_token && ny.refresh_token !== refresh);
  assert.equal((await (await form("/token", { grant_type: "refresh_token", refresh_token: refresh, client_id: klient })).json()).error, "invalid_grant");
  assert.equal((await rpc(ny.access_token, "ping")).status, 200);
  const sparad = db.admin_behorighet.splice(0, 1);
  assert.equal((await rpc(access, "ping")).status, 401);
  assert.equal((await rpc(ny.access_token, "ping")).status, 401);
  assert.equal((await form("/token", { grant_type: "refresh_token", refresh_token: ny.refresh_token, client_id: klient })).status, 400);
  db.admin_behorighet.push(...sparad);
});

test("Koppla bort på sidan tar bort alla personens nycklar", async () => {
  const { access } = await kopplaIn();
  const lista = await (await anrop("/kopplingar", { headers: { Authorization: "Bearer sidnyckel-axel" } })).json();
  assert.ok(lista.length >= 1 && lista[0].namn === "Claude");
  assert.equal((await post("/kopplingar", {}, { Authorization: "Bearer sidnyckel-axel" })).status, 200);
  assert.equal((await rpc(access, "ping")).status, 401);
  assert.equal(db.admin_mcp_nyckel.filter((r) => r.anvandare === AXEL).length, 0);
});

test("korten prövas innan de sparas", () => {
  assert.ok("fel" in rensaKort({}, true));
  assert.ok("fel" in rensaKort({ rubrik: "x", kolumn: "senare" }, true));
  assert.ok("fel" in rensaKort({ rubrik: "x".repeat(121) }, true));
  assert.deepEqual(rensaKort({ rubrik: " Ny sida ", kolumn: "nu" }, true), { kort: { rubrik: "Ny sida", kolumn: "nu" } });
});

test("kommunnamnen är de 290 i registret", () => {
  const k = JSON.parse(readFileSync("data/kommuner/kommuner.json", "utf8")).kommuner as { k: string; n: string }[];
  assert.deepEqual(KOMMUNNAMN, Object.fromEntries(k.map((x) => [x.k, x.n]).sort()));
});

test("varningarna, appversionerna, samtyckena och motorn", async () => {
  const { access } = await kopplaIn();
  detaljSvar = {
    idag: "2026-12-05",
    versioner: [{ app: "ios", version: "0.4.2", vaktdagar: 932, senaste_dygnet: 130 }, { app: "android", version: "0.4.3", vaktdagar: 18, senaste_dygnet: 3 }],
    fel_per_version: [{ app: "ios", version: "0.4.2", fel: "plats_borta", antal: 12 }],
    varningar: [{ fara: "camera", nu: 400, fore: 200 }, { fara: "slippery_segment", nu: 300, fore: 300 }],
    avstand: [{ avstand: "under400", antal: 350 }, { avstand: "400-800", antal: 350 }],
    banner: { visad: 500, tyst: 200 }, ersatta: 7, val_per_dag: [],
    motorn: { kallor: [{ kalla: "road_conditions", senast: new Date(Date.now() - 5 * 60000).toISOString() }],
      senaste_matning: new Date(Date.now() - 10 * 60000).toISOString(),
      jobb: [{ namn: "halkvakt-publicera", aktiv: true, senast: null, status: "succeeded", fel_dygn: 0 }, { namn: "halkvakt-gallring", aktiv: true, senast: null, status: "failed", fel_dygn: 2 }] },
  };
  const anropa = async (name: string) => (await (await rpc(access, "tools/call", { name, arguments: { dagar: 7 } })).json()).result.content[0].text as string;
  const v = await anropa("varningar");
  assert.match(v, /Röstvarningar de senaste 7 dagarna: 700 \(\+40 %\)/);
  assert.match(v, /Fartkamera: 400 \(\+100 %\)/);
  assert.match(v, /Halka: 300 \(oförändrat\)/);
  assert.match(v, /under 400 m 50 %/);
  const a = await anropa("appversioner");
  assert.match(a, /iPhone 0\.4\.2: 932 \(98 %\), i går 130/);
  assert.match(a, /plats_borta 12/);
  const s = await anropa("samtycken");
  assert.match(s, /bara i appversioner från 0\.4\.3/);
  const m = await anropa("motorn");
  assert.match(m, /road_conditions: 5 min sedan/);
  assert.match(m, /halkvakt-gallring \(2\)/);
});

// Tipsen i sociala medier (DECISIONS #1082): Claude föreslår och läser, men kan aldrig godkänna.
test("Claude föreslår inlägg med menyvalet social, och förslaget väntar på en människa", async () => {
  const { access } = await kopplaIn();
  let namn = (await (await rpc(access, "tools/list")).json()).result.tools.map((t: Rad) => t.name);
  assert.ok(!namn.includes("foresla_inlagg"));
  db.admin_behorighet[0].menyval = ["social"];
  namn = (await (await rpc(access, "tools/list")).json()).result.tools.map((t: Rad) => t.name);
  assert.deepEqual(namn, ["social_tips", "foresla_inlagg", "social_trender"]);
  const fel = (await (await rpc(access, "tools/call", { name: "foresla_inlagg", arguments: { kategori: "reklam", rubrik: "X", text: "a", text_ig: "b" } })).json()).result;
  assert.equal(fel.isError, true);
  const ok = (await (await rpc(access, "tools/call", { name: "foresla_inlagg",
    arguments: { kategori: "sakerhet", rubrik: "Bron fryser först", underrad: "Kort.", text: "FB #halkvakt", text_ig: "IG #halkvakt", status: "godkand" } })).json()).result;
  assert.match(ok.content[0].text, /#1 "Bron fryser först" väntar/);
  assert.equal(db.social_tips[0].status, "forslag", "ett förslag från Claude är aldrig godkänt");
  assert.equal(db.social_tips[0].foreslagen_av, "Claude (axel@exempel.se)");
  assert.ok(db.admin_logg.some((l) => l.gor === "foresla_inlagg"));
  const lista = (await (await rpc(access, "tools/call", { name: "social_tips", arguments: {} })).json()).result;
  assert.match(lista.content[0].text, /avstängda/);
  assert.match(lista.content[0].text, /Förslag \(1\)[\s\S]*Bron fryser först/);
  db.admin_behorighet[0].menyval = ["statistik"];
});

// Trendar (DECISIONS #1083): Claude läser de trendande inläggen och föreslår med inspirationen angiven.
test("Claude läser trenderna och anger inspirationen i förslaget", async () => {
  const { access } = await kopplaIn();
  db.admin_behorighet[0].menyval = ["social"];
  const tom = (await (await rpc(access, "tools/call", { name: "social_trender", arguments: {} })).json()).result;
  assert.match(tom.content[0].text, /Inga trender än/);
  db.social_konton.push({ anvandarnamn: "ntf_sverige", status: "ok" });
  db.social_trender.push({ id: "1790001", konto: "ntf_sverige", tid: new Date().toISOString(), text: "Reflexen syns  på 125 meter", gilla: 900, kommentarer: 40, poang: "2.4" });
  const lista = (await (await rpc(access, "tools/call", { name: "social_trender", arguments: {} })).json()).result;
  assert.match(lista.content[0].text, /id 1790001 · @ntf_sverige .* poäng 2\.4/);
  assert.match(lista.content[0].text, /Reflexen syns på 125 meter/);
  assert.match(lista.content[0].text, /kopiera inte/);
  const fel = (await (await rpc(access, "tools/call", { name: "foresla_inlagg",
    arguments: { kategori: "sakerhet", rubrik: "Syns du?", text: "FB", text_ig: "IG", inspiration: "https://x" } })).json()).result;
  assert.equal(fel.isError, true);
  await rpc(access, "tools/call", { name: "foresla_inlagg", arguments: { kategori: "sakerhet", rubrik: "Syns du?", text: "FB", text_ig: "IG", inspiration: "1790001" } });
  assert.equal(db.social_tips.at(-1)!.inspiration, "1790001");
  const igen = (await (await rpc(access, "tools/call", { name: "social_trender", arguments: {} })).json()).result;
  assert.match(igen.content[0].text, /har redan ett Halkvakt-förslag/);
  db.admin_behorighet[0].menyval = ["statistik"];
});
