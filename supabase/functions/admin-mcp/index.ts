// admin-mcp — Claude-kopplingen till adminpanelen (DECISIONS #1060; Axel 5/12). MCP över streamable HTTP, tillståndslös, med
// OAuth 2.1 och PKCE. Läggs in i Claude som en anpassad koppling med adressen PUBLIK nedan.
//
// Inloggningen:
// 1. Claude hämtar metadatan (/.well-known/…) och registrerar sig själv (/register). Bara Claudes egna återvändsadresser och
//    localhost (Claude Code) godtas.
// 2. Personen skickas till admin.halkvakt.se/claude.html, loggar in som på adminsidorna och trycker Godkänn. Sidan skickar sin
//    Supabase-nyckel till /godkann, som prövar personen mot admin_behorighet och lämnar en kod som gäller i fem minuter.
// 3. Claude byter koden mot nycklar (/token, med PKCE). Åtkomstnyckeln gäller en timme, förnyelsenyckeln 30 dagar och byts vid
//    varje förnyelse. Koder och nycklar sparas som sha256 (sql/159).
// 4. Vid varje MCP-anrop läses personens menyval om ur admin_behorighet. Tas personen bort på sidan Användare slutar nyckeln
//    fungera direkt, och /aterkalla tar bort alla personens nycklar.
// Ett konto som någon skapat själv i Supabase Auth har ingen rad i admin_behorighet och kommer därför aldrig in.
import { hantera } from "./karna.ts";
import { supabaseData } from "../_shared/admin-data.ts";

const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { Authorization: `Bearer ${SRK}`, apikey: SRK, "Content-Type": "application/json" };
export const PUBLIK = "https://xmpfztykhyvhmrzsnjrc.supabase.co/functions/v1/admin-mcp";
export const UTFARDARE = "https://admin.halkvakt.se";   // metadatan ligger också som fil där, under /.well-known/
const GODKANN_SIDA = `${UTFARDARE}/claude.html`;
const KOD_S = 300, ATKOMST_S = 3600, FORNYA_S = 30 * 86400;
const ATERVANDA = /^(https:\/\/(claude\.ai|claude\.com)\/api\/mcp\/auth_callback|http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?\/[^\s#]*)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID = /^[A-Za-z0-9_-]{16,64}$/;

export const SKYDDAD_RESURS = {
  resource: PUBLIK,
  authorization_servers: [UTFARDARE],
  bearer_methods_supported: ["header"],
  resource_name: "Halkvakt admin",
};
export const UTFARDARMETA = {
  issuer: UTFARDARE,
  authorization_endpoint: GODKANN_SIDA,
  token_endpoint: `${PUBLIK}/token`,
  registration_endpoint: `${PUBLIK}/register`,
  revocation_endpoint: `${PUBLIK}/revoke`,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  revocation_endpoint_auth_methods_supported: ["none"],
  scopes_supported: ["admin"],
};

const CORS_OPPEN = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, accept, mcp-protocol-version, mcp-session-id",
  "Access-Control-Expose-Headers": "www-authenticate",
};
const CORS_ADMIN = { ...CORS_OPPEN, "Access-Control-Allow-Origin": UTFARDARE, "Vary": "Origin" };

const json = (kropp: unknown, status = 200, cors: Record<string, string> = CORS_OPPEN, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(kropp), { status, headers: { ...cors, ...extra, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const oauthFel = (error: string, beskrivning: string, status = 400) => json({ error, error_description: beskrivning }, status);
const ejInloggad = (beskrivning = "Logga in genom kopplingen i Claude") => json(
  { jsonrpc: "2.0", id: null, error: { code: -32001, message: beskrivning } }, 401, CORS_OPPEN,
  { "WWW-Authenticate": `Bearer resource_metadata="${PUBLIK}/.well-known/oauth-protected-resource", scope="admin"` },
);

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const slump = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function sha256(s: string, form: "hex" | "b64url" = "hex") {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return form === "hex" ? [...b].map((x) => x.toString(16).padStart(2, "0")).join("") : b64url(b);
}

const rest = (vag: string, init: RequestInit = {}) => fetch(`${SB}/rest/v1/${vag}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } });

type Person = { id: string; epost: string; menyval: string[] };

async function behorighet(id: string): Promise<Person | null> {
  if (!UUID.test(id)) return null;
  const r = await rest(`admin_behorighet?select=epost,menyval&anvandare=eq.${id}`);
  if (!r.ok) return null;
  const [rad] = await r.json();
  return rad ? { id, epost: rad.epost, menyval: rad.menyval ?? [] } : null;
}

/** Personen bakom en Supabase-nyckel från adminsidorna (för /godkann och /aterkalla). */
async function inloggadPaSidan(req: Request): Promise<Person | null> {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) return null;
  const ur = await fetch(`${SB}/auth/v1/user`, { headers: { Authorization: `Bearer ${m[1]}`, apikey: SRK } });
  if (!ur.ok) return null;
  const u = await ur.json();
  return u?.id ? await behorighet(u.id) : null;
}

/** Personen bakom en åtkomstnyckel från Claude. */
async function nyckelnsPerson(req: Request): Promise<Person | null> {
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,100})$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) return null;
  const r = await rest(`admin_mcp_nyckel?select=anvandare&slag=eq.access&hash=eq.${await sha256(m[1])}&utgar=gt.${new Date().toISOString()}`);
  if (!r.ok) return null;
  const [rad] = await r.json();
  return rad ? await behorighet(rad.anvandare) : null;
}

async function lasKropp(req: Request): Promise<Record<string, unknown>> {
  const t = (await req.text()).slice(0, 20000);
  if ((req.headers.get("content-type") ?? "").includes("application/x-www-form-urlencoded")) return Object.fromEntries(new URLSearchParams(t));
  try { const d = JSON.parse(t || "{}"); return d && typeof d === "object" && !Array.isArray(d) ? d : {}; } catch { return {}; }
}

async function klienten(id: string): Promise<{ id: string; namn: string; omdirigering: string[] } | null> {
  if (!ID.test(id)) return null;
  const r = await rest(`admin_mcp_klient?select=id,namn,omdirigering&id=eq.${id}`);
  if (!r.ok) return null;
  const [rad] = await r.json();
  return rad ?? null;
}

async function registrera(req: Request) {
  const d = await lasKropp(req);
  const adresser = Array.isArray(d.redirect_uris) ? d.redirect_uris.filter((x): x is string => typeof x === "string") : [];
  if (!adresser.length || adresser.length > 5) return oauthFel("invalid_redirect_uri", "En till fem återvändsadresser behövs");
  const fel = adresser.find((a) => !ATERVANDA.test(a));
  if (fel) return oauthFel("invalid_redirect_uri", `Adressen godtas inte: ${fel}. Bara Claude och localhost kan kopplas hit.`);
  const namn = typeof d.client_name === "string" ? d.client_name.slice(0, 80) : "Claude";
  const id = slump(18);
  const r = await rest("admin_mcp_klient", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ id, namn, omdirigering: adresser }) });
  if (!r.ok) return oauthFel("server_error", "Registreringen gick inte att spara", 500);
  return json({
    client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: namn, redirect_uris: adresser,
    token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], scope: "admin",
  }, 201);
}

async function visaKlient(u: URL) {
  const k = await klienten(u.searchParams.get("client_id") ?? "");
  if (!k) return json({ fel: "okänd klient" }, 404, CORS_ADMIN);
  return json({ namn: k.namn, omdirigering: k.omdirigering.map((a) => new URL(a).host) }, 200, CORS_ADMIN);
}

async function godkann(req: Request) {
  const jag = await inloggadPaSidan(req);
  if (!jag) return json({ fel: "inte inloggad" }, 401, CORS_ADMIN);
  const d = await lasKropp(req);
  const k = await klienten(String(d.client_id ?? ""));
  const till = String(d.redirect_uri ?? "");
  const utmaning = String(d.code_challenge ?? "");
  if (!k || !k.omdirigering.includes(till)) return json({ fel: "okänd klient eller återvändsadress" }, 400, CORS_ADMIN);
  if (d.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(utmaning)) return json({ fel: "PKCE (S256) krävs" }, 400, CORS_ADMIN);
  const kod = slump();
  const r = await rest("admin_mcp_kod", {
    method: "POST", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ hash: await sha256(kod), klient: k.id, anvandare: jag.id, omdirigering: till, utmaning, utgar: new Date(Date.now() + KOD_S * 1000).toISOString() }),
  });
  if (!r.ok) return json({ fel: "koden gick inte att spara" }, 500, CORS_ADMIN);
  const ut = new URL(till);
  ut.searchParams.set("code", kod);
  if (typeof d.state === "string" && d.state) ut.searchParams.set("state", d.state);
  ut.searchParams.set("iss", UTFARDARE);
  await rest("admin_logg", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ vem: jag.epost, kanal: "admin", gor: "godkann_claude", detalj: { klient: k.namn, till: ut.host } }) });
  return json({ till: ut.toString() }, 200, CORS_ADMIN);
}

async function utfarda(klient: string, anvandare: string) {
  const atkomst = slump(), fornya = slump();
  const nu = Date.now();
  const r = await rest("admin_mcp_nyckel", {
    method: "POST", headers: { Prefer: "return=minimal" },
    body: JSON.stringify([
      { hash: await sha256(atkomst), slag: "access", klient, anvandare, utgar: new Date(nu + ATKOMST_S * 1000).toISOString() },
      { hash: await sha256(fornya), slag: "refresh", klient, anvandare, utgar: new Date(nu + FORNYA_S * 1000).toISOString() },
    ]),
  });
  if (!r.ok) return oauthFel("server_error", "Nycklarna gick inte att spara", 500);
  return json({ access_token: atkomst, token_type: "Bearer", expires_in: ATKOMST_S, refresh_token: fornya, scope: "admin" });
}

async function token(req: Request) {
  const d = await lasKropp(req);
  const klient = String(d.client_id ?? "");
  if (d.grant_type === "authorization_code") {
    const kod = String(d.code ?? ""), verifierare = String(d.code_verifier ?? "");
    if (!kod || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifierare)) return oauthFel("invalid_request", "code och code_verifier behövs");
    // The code is claimed by deleting its row, so it can be used once.
    const r = await rest(`admin_mcp_kod?hash=eq.${await sha256(kod)}`, { method: "DELETE", headers: { Prefer: "return=representation" } });
    const [rad] = r.ok ? await r.json() : [];
    if (!rad || new Date(rad.utgar).getTime() < Date.now()) return oauthFel("invalid_grant", "Koden gäller inte");
    if (rad.klient !== klient || rad.omdirigering !== String(d.redirect_uri ?? "")) return oauthFel("invalid_grant", "Koden hör till en annan klient eller adress");
    if (await sha256(verifierare, "b64url") !== rad.utmaning) return oauthFel("invalid_grant", "PKCE stämmer inte");
    if (!(await behorighet(rad.anvandare))) return oauthFel("invalid_grant", "Personen har inte längre åtkomst");
    return await utfarda(klient, rad.anvandare);
  }
  if (d.grant_type === "refresh_token") {
    const gammal = String(d.refresh_token ?? "");
    if (!gammal) return oauthFel("invalid_request", "refresh_token behövs");
    const r = await rest(`admin_mcp_nyckel?slag=eq.refresh&hash=eq.${await sha256(gammal)}`, { method: "DELETE", headers: { Prefer: "return=representation" } });
    const [rad] = r.ok ? await r.json() : [];
    if (!rad || new Date(rad.utgar).getTime() < Date.now() || (klient && rad.klient !== klient)) return oauthFel("invalid_grant", "Nyckeln gäller inte");
    if (!(await behorighet(rad.anvandare))) return oauthFel("invalid_grant", "Personen har inte längre åtkomst");
    return await utfarda(rad.klient, rad.anvandare);
  }
  return oauthFel("unsupported_grant_type", "Bara authorization_code och refresh_token");
}

async function revoke(req: Request) {
  const d = await lasKropp(req);
  const t = String(d.token ?? "");
  if (t) await rest(`admin_mcp_nyckel?hash=eq.${await sha256(t)}`, { method: "DELETE" });
  return new Response(null, { status: 200, headers: CORS_OPPEN });
}

async function kopplingar(req: Request) {
  const jag = await inloggadPaSidan(req);
  if (!jag) return json({ fel: "inte inloggad" }, 401, CORS_ADMIN);
  if (req.method === "POST") {   // Koppla bort: alla mina nycklar, i alla Claude-kopplingar
    const r = await rest(`admin_mcp_nyckel?anvandare=eq.${jag.id}`, { method: "DELETE" });
    if (!r.ok) return json({ fel: "gick inte" }, 500, CORS_ADMIN);
    await rest("admin_logg", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ vem: jag.epost, kanal: "admin", gor: "koppla_bort_claude", detalj: {} }) });
    return json({ klart: true }, 200, CORS_ADMIN);
  }
  const r = await rest(`admin_mcp_nyckel?select=klient,skapad,utgar,admin_mcp_klient(namn)&slag=eq.refresh&anvandare=eq.${jag.id}&utgar=gt.${new Date().toISOString()}&order=skapad.desc`);
  const rader = r.ok ? await r.json() : [];
  return json(rader.map((x: { skapad: string; utgar: string; admin_mcp_klient?: { namn: string } }) =>
    ({ namn: x.admin_mcp_klient?.namn ?? "Claude", senast: x.skapad, utgar: x.utgar })), 200, CORS_ADMIN);
}

const data = supabaseData(SB, SRK);

async function mcp(req: Request) {
  const jag = await nyckelnsPerson(req);
  if (!jag) return ejInloggad();
  let m: unknown;
  try { m = JSON.parse((await req.text()).slice(0, 100000)); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Kunde inte läsa JSON" } }, 400); }
  if (Array.isArray(m)) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Skicka ett meddelande i taget" } }, 400);
  const ut = await hantera(m as never, { epost: jag.epost, menyval: jag.menyval }, data);
  return ut === null ? new Response(null, { status: 202, headers: CORS_OPPEN }) : json(ut);
}

Deno.serve(async (req) => {
  const u = new URL(req.url);
  const vag = u.pathname.replace(/^.*?\/admin-mcp/, "").replace(/\/+$/, "") || "/";
  const admin = ["/godkann", "/klient", "/kopplingar"].includes(vag);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: admin ? CORS_ADMIN : CORS_OPPEN });
  try {
    if (req.method === "GET" && vag.startsWith("/.well-known/oauth-protected-resource")) return json(SKYDDAD_RESURS);
    if (req.method === "GET" && (vag.startsWith("/.well-known/oauth-authorization-server") || vag.startsWith("/.well-known/openid-configuration"))) return json(UTFARDARMETA);
    if (vag === "/register" && req.method === "POST") return await registrera(req);
    if (vag === "/token" && req.method === "POST") return await token(req);
    if (vag === "/revoke" && req.method === "POST") return await revoke(req);
    if (vag === "/klient" && req.method === "GET") return await visaKlient(u);
    if (vag === "/godkann" && req.method === "POST") return await godkann(req);
    if (vag === "/kopplingar") return await kopplingar(req);
    if (vag === "/" || vag === "/mcp") {
      if (req.method === "POST") return await mcp(req);
      if (!(await nyckelnsPerson(req))) return ejInloggad();
      return json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Använd POST med JSON-RPC. Den här servern har ingen SSE-ström." } }, 405, CORS_OPPEN, { Allow: "POST" });
    }
    return json({ fel: "finns inte" }, 404);
  } catch (_e) {
    return json({ fel: "internt fel" }, 500, admin ? CORS_ADMIN : CORS_OPPEN);
  }
});
