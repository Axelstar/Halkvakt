// admin — API:t bakom admin.halkvakt.se (DECISIONS #913). Sidorna ligger på GitHub Pages (Axelstar/halkvakt-admin);
// den här funktionen är det enda som lämnar ut något, och den prövar varje anrop.
// Inloggningen är Supabase Auth: sidan loggar in mot /auth/v1/token och skickar sin åtkomstnyckel som Authorization: Bearer.
// Funktionen frågar Auth vem nyckeln tillhör och läser användarens menyval ur admin_behorighet. Utan rad där: 403.
// Ett menyval som saknas ger 403 på delens data, så en dold meny är också stängd data.
//
// GET  ?del=jag                         → {epost, menyval}
// GET  ?del=statistik&fran=&till= | &dagar=   (menyval statistik) → samma svar som besok ger statistiksidan
// GET  ?del=app&fran=&till=             (menyval statistik) → sidan App ur admin_app() (sql/167, DECISIONS #1081)
// GET  ?del=olyckor                     (menyval olyckor) → sidan Olyckor, olycksfacit/vyn.ts (DECISIONS #936)
// GET  ?del=olyckor&vy=kvalitet         (menyval olyckor) → sidan Kvalitet, kvalitetstavlan ur kvalitet_dag (DECISIONS #973)
// GET  ?del=anvandare                   (menyval anvandare) → [{id, epost, menyval, skapad}]
// POST {del:"anvandare", gor:"skapa", epost, losen, menyval}
// POST {del:"anvandare", gor:"andra", id, menyval?, losen?}
// POST {del:"anvandare", gor:"tabort", id}
// GET  ?del=mallar                      (menyval mallar) → [{slug, grupp, rubrik, ordning, andrad, andrad_av}]
// GET  ?del=mallar&slug=…               → dokumentet med sin text
// POST {del:"mallar", gor:"spara", slug, grupp, rubrik, text}
// POST {del:"mallar", gor:"tabort", slug}
// GET  ?del=releaser                   (menyval prioriteringar) → [{id, status, plattform, version, datum, rubrik, overblick, artifakt,
//                                       beskrivning, prd, andrad, andrad_av}], nyast först (sql/187, DECISIONS #1128)
// GET  ?del=releaser&id=…               → {release, kommentarer: [{id, text, av, skapad, citat, forekomst, stangd, stangd_av}]}
// POST {del:"releaser", gor:"spara", id?, status, plattform, version, datum, rubrik, overblick, artifakt, beskrivning, prd?}
//                                       → ny eller ändrad; en ny utan prd får PRD-mallen ifylld
// POST {del:"releaser", gor:"tabort", id}
// POST {del:"releaser", gor:"kommentera", id, text, citat?, forekomst?} → bara så länge releasen är ett förslag; citat är det
//                                       markerade ordet eller raden i beskrivningen och forekomst vilken av dem (sql/188, DECISIONS #1129)
// POST {del:"releaser", gor:"stang" | "oppna", kommentar} → stänger eller öppnar en kommentar igen, vem som helst med menyvalet
// POST {del:"releaser", gor:"tabortkommentar", kommentar} → bara ens egen
// GET  ?del=utbyggnad                   (menyval utbyggnad) → som mallar, för dokumenten under Förslag utbyggnad (DECISIONS #1029)
// GET  ?del=utbyggnad&slug=utb-…        → dokumentet med sin text, där bilderna står som data:image/…;base64
// POST {del:"utbyggnad", gor:"spara" | "tabort", …} → som mallar; slug börjar med utb-, texten högst MAX_UTB tecken
// GET  ?del=social                    (menyval social) → [{namn, typ, pass, postas, antal, text, text_ig, status, andrad, andrad_av}]
//                                       utkasten som väntar eller är slängda och inte har postats (Halkvakt sql/134, DECISIONS #937)
// POST {del:"social", gor:"spara", namn, text, textIg} → ändrar texten i ett utkast som väntar
// POST {del:"social", gor:"slang" | "angra", namn}     → slänger utkastet, eller tar tillbaka det, fram till passet
// GET  ?del=tips                      (menyval social) → {tips: [...], installning: {takt, kl}} (sql/168, DECISIONS #1082)
// POST {del:"tips", gor:"ordning", ider, lista?} → förslagens ordning i listan, uppifrån (sql/176), eller med lista "kon" de
//      godkända tipsens ordning i kön, det översta postas först (DECISIONS #1128)
// POST {del:"tips", gor:"skapa", kategori, rubrik, underrad?, text, text_ig} → ett nytt förslag
// POST {del:"tips", gor:"spara", id, …fälten}   → ändrar ett förslag; ett godkänt tips blir förslag igen och godkänns på nytt
// POST {del:"tips", gor:"godkann", id, …fälten?} → godkänner, med texterna som de står; bara ett godkänt tips postas
// POST {del:"tips", gor:"slang" | "aterta", id} → slänger ett förslag, eller tar tillbaka det
// POST {del:"tips", gor:"installning", takt, kl} → takten (dag, varannan, av) och klockslaget för tipsen
// GET  ?del=bilder                    (menyval social) → [bild]: bildbanken, tio foton per tema (sql/175, DECISIONS #1088)
// POST {del:"bilder", gor:"lagg_till", tema, url, fotograf} | {del:"bilder", gor:"aktiv", id, aktiv}
// GET  ?del=santfalskt                (menyval social) → [påstående]: Sant eller falskt för stories
// POST {del:"santfalskt", gor:"skapa" | "spara" | "godkann" | "slang" | "aterta", ...} | {gor:"postad", id, bakgrund?}
//                                       postad markerar att storyn är postad för hand och fotot som använt
// GET  ?del=trender                   (menyval social) → {konton, trender, tips} (sql/169, DECISIONS #1083)
// POST {del:"trender", gor:"lagg_till" | "ta_bort", anvandarnamn} → bevakar ett Instagramkonto, eller slutar bevaka det
// GET  ?del=textmallar                (menyval social) → [{nyckel, text, andrad, andrad_av}]: inläggens fasta rader ändrade i admin
// POST {del:"textmallar", gor:"spara", nyckel, text} | {del:"textmallar", gor:"aterstall", nyckel} (sql/170, DECISIONS #1084)
//                                       posta.mjs tar bara en känd rad som ryms och bara har sina egna {fält} (textmallar.mjs)
// GET  ?del=bildtexter                 (menyval social) → [{nyckel, text, andrad, andrad_av}]: bildernas ord som ändrats i admin
// POST {del:"bildtexter", gor:"spara", nyckel, text} | {del:"bildtexter", gor:"aterstall", nyckel}
//                                       posta.mjs tar bara ett känt ord som ryms (bildmall.mjs BILDTEXTER); annars gäller standardordet
// GET  ?del=oversikt&dagar=1|7|30       (menyval statistik) → startsidans tal ur admin_oversikt() (sql/159, DECISIONS #1060)
// GET  ?del=detaljer&dagar=1|7|30       (menyval statistik) → detaljsidorna ur admin_detaljer() (sql/160, DECISIONS #1065)
// GET  ?del=kort                        (menyval prioriteringar) → teamets tavla under Projektkartan (sql/159, DECISIONS #1060)
// POST {del:"kort", gor:"skapa", rubrik, text?, kolumn?, omrade?, agare?}
// POST {del:"kort", gor:"andra", id, …fälten som ändras} | {del:"kort", gor:"tabort", id}
// GET  ?del=vilt&fran=&till=            (menyval statistik) → besöken på viltsidorna, hela landet och per kommun, ur vilt_besok() (sql/209, kort #687)
// GET  ?del=kommuner                   (menyval statistik) → exakta tal per kommun och par ur admin_kommuner() (sql/187, DECISIONS #1128)
// GET  ?del=kommunvarning              (menyval statistik) → {lage, andrad, rader}: brytaren och jobbets beslut i sju dygn (DECISIONS #1067)
// POST {del:"kommunvarning", lage}      (menyval statistik och anvandare) → byter läge: av, skugga eller skarp
// POST {del:"start", kod, epost, losen} → det första kontot, en gång, mot engångskoden i admin_start. Kräver ingen inloggning.
import { olycksfacitSvar } from "./olycksfacit.ts";
import { kvalitetSvar } from "./kvalitet.ts";
import { ANVANDARNAMN, detaljerMedNamn, FOTO, kommunerMedNamn, medNamn, rensaKort, rensaSantfalskt, rensaTips, supabaseData, TEMAN } from "../_shared/admin-data.ts";
import type { Tema } from "../_shared/admin-data.ts";

const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { Authorization: `Bearer ${SRK}`, apikey: SRK, "Content-Type": "application/json" };
const URSPRUNG = "https://admin.halkvakt.se";
const CORS = {
  "Access-Control-Allow-Origin": URSPRUNG,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Vary": "Origin",
};
const MENYVAL = ["statistik", "olyckor", "social", "mallar", "prioriteringar", "utbyggnad", "anvandare"];
const SLUG = /^[a-z0-9-]{1,60}$/;
// Förslag utbyggnad (DECISIONS #1029) keeps its documents in admin_dokument beside Mallar och rutiner. The slug prefix keeps
// them apart, so Mallar never lists, opens or changes them. Their pictures ride in the text, hence the larger limit.
const UTB = "utb-";
const MAX_UTB = 3_000_000;
const MINST_LOSEN = 12;

const svar = (kropp: unknown, status = 200) =>
  new Response(JSON.stringify(kropp), {
    status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
const fel = (text: string, status: number) => svar({ fel: text }, status);

async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EPOST = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const arDatum = (s: string) => DATUM.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) &&
  new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
const renaMenyval = (v: unknown) =>
  Array.isArray(v) ? MENYVAL.filter((m) => v.includes(m)) : null;

type Jag = { id: string; epost: string; menyval: string[] };

async function vemAr(req: Request): Promise<Jag | null> {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) return null;
  const ur = await fetch(`${SB}/auth/v1/user`, { headers: { Authorization: `Bearer ${m[1]}`, apikey: SRK } });
  if (!ur.ok) return null;
  const u = await ur.json();
  if (!u?.id || !UUID.test(u.id)) return null;
  const br = await fetch(`${SB}/rest/v1/admin_behorighet?select=epost,menyval&anvandare=eq.${u.id}`, { headers: H });
  if (!br.ok) return null;
  const [rad] = await br.json();
  if (!rad) return null;
  return { id: u.id, epost: rad.epost, menyval: rad.menyval ?? [] };
}

async function skapaKonto(epost: string, losen: string): Promise<{ id?: string; fel?: string }> {
  const r = await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST", headers: H, body: JSON.stringify({ email: epost, password: losen, email_confirm: true }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d?.id) return { fel: r.status === 422 ? "adressen finns redan" : "kontot kunde inte skapas" };
  return { id: d.id };
}

async function sattBehorighet(id: string, epost: string, menyval: string[]) {
  const r = await fetch(`${SB}/rest/v1/admin_behorighet`, {
    method: "POST",
    headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ anvandare: id, epost, menyval }),
  });
  return r.ok;
}

async function start(d: Record<string, unknown>) {
  const kod = typeof d.kod === "string" ? d.kod : "";
  const epost = typeof d.epost === "string" ? d.epost.trim().toLowerCase() : "";
  const losen = typeof d.losen === "string" ? d.losen : "";
  if (!kod || !EPOST.test(epost)) return fel("fel uppgifter", 400);
  if (losen.length < MINST_LOSEN) return fel(`lösenordet ska vara minst ${MINST_LOSEN} tecken`, 400);
  // The code is claimed by deleting its row; only one request can get the row back.
  const hash = await sha256(kod);
  const tr = await fetch(`${SB}/rest/v1/admin_start?id=eq.1&hash=eq.${hash}`, {
    method: "DELETE", headers: { ...H, Prefer: "return=representation" },
  });
  const tagna = tr.ok ? await tr.json() : [];
  if (!tagna.length) return fel("koden gäller inte", 401);
  const k = await skapaKonto(epost, losen);
  if (!k.id || !(await sattBehorighet(k.id, epost, MENYVAL))) {
    await fetch(`${SB}/rest/v1/admin_start`, {
      method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ id: 1, hash }),
    });
    return fel(k.fel ?? "kontot kunde inte skapas", 400);
  }
  return svar({ klart: true });
}

// Sidan App (DECISIONS #1081): nedladdningar, aktiva telefoner, varningar och introduktionen per dygn och app, sql/167.
async function appen(u: URL) {
  const fran = u.searchParams.get("fran") ?? "", till = u.searchParams.get("till") ?? "";
  const spann = (Date.parse(till + "T00:00:00Z") - Date.parse(fran + "T00:00:00Z")) / 86400000;
  if (!arDatum(fran) || !arDatum(till) || spann < 0 || spann > 400) return fel("fel datum", 400);
  const r = await fetch(`${SB}/rest/v1/rpc/admin_app`, { method: "POST", headers: H, body: JSON.stringify({ p_fran: fran, p_till: till }) });
  if (!r.ok) return fel("appens tal kunde inte läsas", 502);
  return svar(await r.json());
}

// Viltsidorna (kort #687): visningar, dagsbesökare, besök in och klick till appen för hela landets sida, rådsidan och varje kommun, sql/209.
async function viltet(u: URL) {
  const fran = u.searchParams.get("fran") ?? "", till = u.searchParams.get("till") ?? "";
  const spann = (Date.parse(till + "T00:00:00Z") - Date.parse(fran + "T00:00:00Z")) / 86400000;
  if (!arDatum(fran) || !arDatum(till) || spann < 0 || spann > 400) return fel("fel datum", 400);
  const r = await fetch(`${SB}/rest/v1/rpc/vilt_besok`, { method: "POST", headers: H, body: JSON.stringify({ p_fran: fran, p_till: till }) });
  if (!r.ok) return fel("viltsidornas besök kunde inte läsas", 502);
  return svar(await r.json());
}

async function statistik(u: URL) {
  const fran = u.searchParams.get("fran") ?? "";
  const till = u.searchParams.get("till") ?? "";
  let sr: Response;
  if (fran || till) {
    const spann = (Date.parse(till + "T00:00:00Z") - Date.parse(fran + "T00:00:00Z")) / 86400000;
    if (!arDatum(fran) || !arDatum(till) || spann < 0 || spann > 400) return fel("fel datum", 400);
    sr = await fetch(`${SB}/rest/v1/rpc/besok_stat_period`, { method: "POST", headers: H, body: JSON.stringify({ fran, till }) });
  } else {
    const dagar = Math.min(365, Math.max(1, Number(u.searchParams.get("dagar")) || 30));
    sr = await fetch(`${SB}/rest/v1/rpc/besok_stat`, { method: "POST", headers: H, body: JSON.stringify({ dagar }) });
  }
  return new Response(await sr.text(), {
    status: sr.status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function listaAnvandare() {
  const r = await fetch(`${SB}/rest/v1/admin_behorighet?select=id:anvandare,epost,menyval,skapad&order=skapad.asc`, { headers: H });
  return new Response(await r.text(), {
    status: r.status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function andraAnvandare(jag: Jag, d: Record<string, unknown>) {
  if (d.gor === "skapa") {
    const epost = typeof d.epost === "string" ? d.epost.trim().toLowerCase() : "";
    const losen = typeof d.losen === "string" ? d.losen : "";
    const menyval = renaMenyval(d.menyval);
    if (!EPOST.test(epost) || !menyval) return fel("fel uppgifter", 400);
    if (losen.length < MINST_LOSEN) return fel(`lösenordet ska vara minst ${MINST_LOSEN} tecken`, 400);
    const k = await skapaKonto(epost, losen);
    if (!k.id) return fel(k.fel ?? "kontot kunde inte skapas", 400);
    if (!(await sattBehorighet(k.id, epost, menyval))) {
      await fetch(`${SB}/auth/v1/admin/users/${k.id}`, { method: "DELETE", headers: H });
      return fel("behörigheten kunde inte sparas", 500);
    }
    return svar({ id: k.id });
  }
  const id = typeof d.id === "string" && UUID.test(d.id) ? d.id.toLowerCase() : "";
  if (!id) return fel("fel uppgifter", 400);
  const finns = await fetch(`${SB}/rest/v1/admin_behorighet?select=epost&anvandare=eq.${id}`, { headers: H });
  const [rad] = finns.ok ? await finns.json() : [];
  if (!rad) return fel("användaren finns inte", 404);
  const jagSjalv = id === jag.id.toLowerCase();

  if (d.gor === "andra") {
    if (d.menyval !== undefined) {
      const menyval = renaMenyval(d.menyval);
      if (!menyval) return fel("fel uppgifter", 400);
      // Nobody removes their own way in to this page, so there is always someone who can manage users.
      if (jagSjalv && !menyval.includes("anvandare")) return fel("du kan inte ta bort din egen rätt till Användare", 400);
      const r = await fetch(`${SB}/rest/v1/admin_behorighet?anvandare=eq.${id}`, {
        method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ menyval }),
      });
      if (!r.ok) return fel("behörigheten kunde inte sparas", 500);
    }
    if (d.losen !== undefined) {
      const losen = typeof d.losen === "string" ? d.losen : "";
      if (losen.length < MINST_LOSEN) return fel(`lösenordet ska vara minst ${MINST_LOSEN} tecken`, 400);
      const r = await fetch(`${SB}/auth/v1/admin/users/${id}`, { method: "PUT", headers: H, body: JSON.stringify({ password: losen }) });
      if (!r.ok) return fel("lösenordet kunde inte bytas", 500);
    }
    return svar({ klart: true });
  }
  if (d.gor === "tabort") {
    if (jagSjalv) return fel("du kan inte ta bort dig själv", 400);
    const r = await fetch(`${SB}/rest/v1/admin_behorighet?anvandare=eq.${id}`, { method: "DELETE", headers: { ...H, Prefer: "return=minimal" } });
    if (!r.ok) return fel("användaren kunde inte tas bort", 500);
    await fetch(`${SB}/auth/v1/admin/users/${id}`, { method: "DELETE", headers: H });
    return svar({ klart: true });
  }
  return fel("okänd åtgärd", 400);
}

async function lasMallar(u: URL, utb = false) {
  const slug = u.searchParams.get("slug") ?? "";
  if (slug && (!SLUG.test(slug) || slug.startsWith(UTB) !== utb)) return fel("fel uppgifter", 400);
  const q = slug
    ? `select=slug,grupp,rubrik,text,ordning,andrad,andrad_av&slug=eq.${slug}`
    : `select=slug,grupp,rubrik,ordning,andrad,andrad_av&slug=${utb ? "" : "not."}like.${UTB}*&order=grupp.asc,ordning.asc,rubrik.asc`;
  const r = await fetch(`${SB}/rest/v1/admin_dokument?${q}`, { headers: H });
  if (!r.ok) return fel("kunde inte läsa", 500);
  const rader = await r.json();
  if (!slug) return svar(rader);
  return rader[0] ? svar(rader[0]) : fel("dokumentet finns inte", 404);
}

async function andraMallar(jag: Jag, d: Record<string, unknown>, utb = false) {
  const slug = typeof d.slug === "string" && SLUG.test(d.slug) && d.slug.startsWith(UTB) === utb ? d.slug : "";
  if (!slug) return fel("fel uppgifter", 400);
  if (d.gor === "spara") {
    const grupp = typeof d.grupp === "string" ? d.grupp.trim().slice(0, 60) : "";
    const rubrik = typeof d.rubrik === "string" ? d.rubrik.trim().slice(0, 120) : "";
    if (utb && typeof d.text === "string" && d.text.length > MAX_UTB) return fel("dokumentet är för stort", 413);
    const text = typeof d.text === "string" ? d.text.slice(0, utb ? MAX_UTB : 60000) : "";
    if (!grupp || !rubrik) return fel("grupp och rubrik behövs", 400);
    const r = await fetch(`${SB}/rest/v1/admin_dokument`, {
      method: "POST",
      headers: { ...H, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ slug, grupp, rubrik, text, andrad: new Date().toISOString(), andrad_av: jag.epost }),
    });
    return r.ok ? svar({ klart: true }) : fel("kunde inte spara", 500);
  }
  if (d.gor === "tabort") {
    const r = await fetch(`${SB}/rest/v1/admin_dokument?slug=eq.${slug}`, { method: "DELETE", headers: { ...H, Prefer: "return=minimal" } });
    return r.ok ? svar({ klart: true }) : fel("kunde inte ta bort", 500);
  }
  return fel("okänd åtgärd", 400);
}

// Halkvakt live's day posts wait 30 minutes as drafts (Halkvakt sql/134, DECISIONS #937). Only a draft whose time has not
// come can change; once posta.mjs has posted it, the row says postad and is left alone.
const UTKASTNAMN = /^\d{4}-\d{2}-\d{2}-(morgon|lunch|kvall)$/;
const MAX_TEXT = 2200;   // Instagram's caption limit; Facebook takes more, but one limit for both keeps them comparable.

async function lasUtkast() {
  const r = await fetch(`${SB}/rest/v1/social_utkast?select=namn,typ,pass,postas,antal,text,text_ig,status,andrad,andrad_av&status=neq.postad&postas=gt.${new Date(Date.now() - 36e5).toISOString()}&order=postas.asc`, { headers: H });
  return r.ok ? svar(await r.json()) : fel("kunde inte läsa utkasten", 500);
}

async function andraUtkast(jag: Jag, d: Record<string, unknown>) {
  const namn = typeof d.namn === "string" && UTKASTNAMN.test(d.namn) ? d.namn : "";
  if (!namn) return fel("fel uppgifter", 400);
  const nu = new Date().toISOString();
  let andring: Record<string, unknown>, villkor: string;
  if (d.gor === "spara") {
    const text = typeof d.text === "string" ? d.text.trim() : "", textIg = typeof d.textIg === "string" ? d.textIg.trim() : "";
    if (!text || !textIg) return fel("båda texterna behövs", 400);
    if (text.length > MAX_TEXT || textIg.length > MAX_TEXT) return fel(`högst ${MAX_TEXT} tecken`, 400);
    andring = { text, text_ig: textIg }; villkor = "status=eq.vantar";
  } else if (d.gor === "slang") {
    andring = { status: "slangd" }; villkor = "status=eq.vantar";
  } else if (d.gor === "angra") {
    andring = { status: "vantar" }; villkor = "status=eq.slangd";
  } else return fel("okänd åtgärd", 400);
  const r = await fetch(`${SB}/rest/v1/social_utkast?namn=eq.${namn}&${villkor}&postas=gt.${nu}`, {
    method: "PATCH", headers: { ...H, Prefer: "return=representation" },
    body: JSON.stringify({ ...andring, andrad: nu, andrad_av: jag.epost }),
  });
  if (!r.ok) return fel("kunde inte spara", 500);
  const [rad] = await r.json();
  return rad ? svar({ klart: true }) : fel("utkastet går inte att ändra längre", 409);
}

// Kommunvarningarnas brytare (sql/157, DECISIONS #1066, #1067): av, skugga eller skarp, och vad jobbet beslutat de senaste sju
// dygnen. Att läsa kräver menyvalet statistik, som sidan Notiser. Att byta läge skickar notiser till förarna och kräver därför
// menyvalet anvandare. Bytet går genom kommunvarningar_lage, som också stoppar det som väntar och slår på eller av app-push jobb.
const LAGEN = ["av", "skugga", "skarp"];

async function lasKommunvarning() {
  const fran = new Date(Date.now() - 7 * 864e5).toISOString();
  const [b, v] = await Promise.all([
    fetch(`${SB}/rest/v1/kommunvarning_brytare?select=lage,andrad`, { headers: H }),
    fetch(`${SB}/rest/v1/kommunvarning?select=warning_id,kommun,niva,ord,status,telefoner,rubrik,skickad,lage` +
      `&lage=in.(skugga,skarp)&skickad=gt.${fran}&order=skickad.desc&limit=300`, { headers: H }),
  ]);
  if (!b.ok || !v.ok) return fel("kunde inte läsa kommunvarningarna", 500);
  const [brytare] = await b.json();
  const rader = (await v.json() as { warning_id: number }[]).map((r) => ({ ...r, kalla: r.warning_id < 0 ? "rosten" : "smhi" }));
  return svar({ lage: brytare?.lage ?? null, andrad: brytare?.andrad ?? null, rader });
}

async function andraKommunvarning(jag: Jag, d: Record<string, unknown>) {
  if (!jag.menyval.includes("anvandare")) return fel("bara den som har menyvalet Användare kan byta läge", 403);
  const lage = typeof d.lage === "string" && LAGEN.includes(d.lage) ? d.lage : "";
  if (!lage) return fel("läget är av, skugga eller skarp", 400);
  const r = await fetch(`${SB}/rest/v1/rpc/kommunvarningar_lage`, { method: "POST", headers: H, body: JSON.stringify({ p_lage: lage }) });
  if (!r.ok) return fel("kunde inte byta läge", 500);
  await data.logg(jag.epost, "admin", "kommunvarning_lage", { lage });
  return svar({ klart: true, lage });
}

// Teamets tavla (sql/159, DECISIONS #1060). Samma prövning som Claude-kopplingen (admin-mcp), och varje ändring loggas.
const data = supabaseData(SB, SRK);
async function andraKort(jag: Jag, d: Record<string, unknown>) {
  const id = Number(d.id);
  if (d.gor === "skapa") {
    const r = rensaKort(d, true);
    if ("fel" in r) return fel(r.fel, 400);
    const k = await data.skapaKort(r.kort, jag.epost);
    await data.logg(jag.epost, "admin", "skapa_kort", { id: k.id, ...r.kort });
    return svar(k);
  }
  if (!Number.isInteger(id) || id < 1) return fel("fel uppgifter", 400);
  if (d.gor === "andra") {
    const { id: _i, del: _d, gor: _g, ...falt } = d;
    const r = rensaKort(falt, false);
    if ("fel" in r) return fel(r.fel, 400);
    const k = await data.andraKort(id, r.kort, jag.epost);
    if (!k) return fel("kortet finns inte", 404);
    await data.logg(jag.epost, "admin", "andra_kort", { id, ...r.kort });
    return svar(k);
  }
  if (d.gor === "tabort") {
    if (!(await data.taBortKort(id))) return fel("kortet finns inte", 404);
    await data.logg(jag.epost, "admin", "tabort_kort", { id });
    return svar({ klart: true });
  }
  return fel("okänd åtgärd", 400);
}

// Tips och nyheter (sql/168, DECISIONS #1082). Ett tips ändras bara medan det är förslag eller godkänt; en ändring gör
// ett godkänt tips till förslag igen, så att det som postas alltid är just det som någon godkände.
const TAKTER = ["dag", "varannan", "av"];
const KLOCKSLAG = /^(0[6-9]|1\d|2[01]):(00|30)$/;   // 06.00–21.30; posta.mjs postar inget tips från 22.00

async function lasTips() {
  const [tips, inst] = await Promise.all([data.tipsen(), data.installningar()]);
  const t = inst.find((r) => r.nyckel === "tips");
  return svar({ tips, installning: t ? { ...(t.varde as object), andrad: t.andrad, andrad_av: t.andrad_av } : { takt: "av", kl: "18:00" } });
}

async function andraTips(jag: Jag, d: Record<string, unknown>) {
  if (d.gor === "installning") {
    const takt = typeof d.takt === "string" && TAKTER.includes(d.takt) ? d.takt : "";
    const kl = typeof d.kl === "string" && KLOCKSLAG.test(d.kl) ? d.kl : "";
    if (!takt || !kl) return fel("takten är dag, varannan eller av, och klockslaget hel eller halv timme 06.00–21.30", 400);
    await data.sparaInstallning("tips", { takt, kl }, jag.epost);
    await data.logg(jag.epost, "admin", "tips_installning", { takt, kl });
    return svar({ klart: true });
  }
  // The proposals' order in the list (sql/176, DECISIONS #1090), or the queue's (DECISIONS #1128): the ids from the top down.
  if (d.gor === "ordning") {
    const ider = Array.isArray(d.ider) ? d.ider.map(Number) : [];
    if (!ider.length || ider.length > 500 || !ider.every((i) => Number.isInteger(i) && i > 0) || new Set(ider).size !== ider.length)
      return fel("ordningen ska vara en lista med förslagens id", 400);
    if (d.lista !== undefined && d.lista !== "forslag" && d.lista !== "kon") return fel("listan är forslag eller kon", 400);
    const status = d.lista === "kon" ? "godkand" : "forslag";
    const n = await data.ordnaTips(ider, status);
    await data.logg(jag.epost, "admin", "ordna_tips", { antal: n, lista: status });
    return svar({ klart: true, ordnade: n });
  }
  if (d.gor === "skapa") {
    const r = rensaTips(d, true);
    if ("fel" in r) return fel(r.fel, 400);
    const t = await data.skapaTips(r.tips, jag.epost);
    await data.logg(jag.epost, "admin", "skapa_tips", { id: t.id });
    return svar(t);
  }
  const id = Number(d.id);
  if (!Number.isInteger(id) || id < 1) return fel("fel uppgifter", 400);
  const nu = new Date().toISOString();
  let andring: Record<string, unknown>, fran: ("forslag" | "godkand" | "slangd")[];
  if (d.gor === "spara" || d.gor === "godkann") {
    const { id: _i, del: _d, gor: _g, ...falt } = d;
    const r = Object.keys(falt).length ? rensaTips(falt, false) : { tips: {} };
    if ("fel" in r) return fel(r.fel, 400);
    // A newly approved tip goes last in the queue (DECISIONS #1128): its place among the proposals does not follow it.
    andring = { ...r.tips, andrad: nu, andrad_av: jag.epost, ...(d.gor === "godkann"
      ? { status: "godkand", godkand: nu, godkand_av: jag.epost, ordning: null } : { status: "forslag", godkand: null, godkand_av: null }) };
    fran = ["forslag", "godkand"];
  } else if (d.gor === "slang") {
    andring = { status: "slangd", godkand: null, godkand_av: null, andrad: nu, andrad_av: jag.epost }; fran = ["forslag", "godkand"];
  } else if (d.gor === "aterta") {
    andring = { status: "forslag", andrad: nu, andrad_av: jag.epost }; fran = ["slangd"];
  } else return fel("okänd åtgärd", 400);
  const t = await data.andraTips(id, andring, fran);
  if (!t) return fel("tipset går inte att ändra (postat redan, eller finns inte)", 409);
  await data.logg(jag.epost, "admin", `${d.gor}_tips`, { id });
  return svar(t);
}

// Bildernas ord (sql/168): en rad per ändrat ord. Nyckeln och längden prövas också av posta.mjs mot bildmall.mjs BILDTEXTER,
// som tar standardordet för en nyckel den inte känner och ett ord som inte ryms. Här stoppas bara det som aldrig kan vara ett ord.
const BILDNYCKEL = /^[a-z]+(\.[a-z]+)?$/;
// The text lines (sql/170, DECISIONS #1084) are stored the same way under text:<nyckel>, and may hold line breaks.
const PREFIX = { bildtexter: "bildtext:", textmallar: "text:" } as const;
async function lasBildtexter(del: keyof typeof PREFIX = "bildtexter") {
  const inst = await data.installningar(), p = PREFIX[del];
  return svar(inst.filter((r) => r.nyckel.startsWith(p))
    .map((r) => ({ nyckel: r.nyckel.slice(p.length), text: r.varde, andrad: r.andrad, andrad_av: r.andrad_av })));
}

async function andraBildtexter(jag: Jag, d: Record<string, unknown>, del: keyof typeof PREFIX = "bildtexter") {
  const nyckel = typeof d.nyckel === "string" && BILDNYCKEL.test(d.nyckel) ? d.nyckel : "";
  if (!nyckel) return fel("fel uppgifter", 400);
  const p = PREFIX[del], vad = del === "bildtexter" ? "bildtext" : "textmall";
  if (d.gor === "aterstall") {
    await data.taBortInstallning(`${p}${nyckel}`);
    await data.logg(jag.epost, "admin", `aterstall_${vad}`, { nyckel });
    return svar({ klart: true });
  }
  if (d.gor !== "spara") return fel("okänd åtgärd", 400);
  const text = typeof d.text !== "string" ? "" : del === "bildtexter" ? d.text.trim().replace(/\s+/g, " ") : d.text.trim();
  const max = del === "bildtexter" ? 120 : 400;
  if (!text || text.length > max) return fel(`texten ska vara 1–${max} tecken`, 400);
  await data.sparaInstallning(`${p}${nyckel}`, text, jag.epost);
  await data.logg(jag.epost, "admin", `spara_${vad}`, { nyckel, text });
  return svar({ klart: true });
}

// Bildbanken (sql/175): ett foto läggs till i ett tema eller stängs av; inget tas bort, så att historiken finns kvar.
async function andraBilder(jag: Jag, d: Record<string, unknown>) {
  if (d.gor === "lagg_till") {
    const tema = TEMAN.includes(d.tema as Tema) ? d.tema as Tema : null;
    const url = typeof d.url === "string" ? d.url.trim() : "", fotograf = typeof d.fotograf === "string" ? d.fotograf.trim() : "";
    if (!tema) return fel(`temat ska vara ett av ${TEMAN.join(", ")}`, 400);
    if (!FOTO.test(url)) return fel("fotot ska vara en bild från images.unsplash.com eller images.pexels.com", 400);
    if (!fotograf || fotograf.length > 80) return fel("fotografen ska vara 1–80 tecken", 400);
    const b = await data.laggTillBild({ tema, url, fotograf }, jag.epost);
    if (!b) return fel("fotot finns redan i temat", 409);
    await data.logg(jag.epost, "admin", "lagg_till_bild", { id: b.id, tema });
    return svar(b);
  }
  if (d.gor === "aktiv") {
    const id = Number(d.id);
    if (!Number.isInteger(id) || id < 1 || typeof d.aktiv !== "boolean") return fel("fel uppgifter", 400);
    const b = await data.andraBild(id, { aktiv: d.aktiv });
    if (!b) return fel("fotot finns inte", 404);
    await data.logg(jag.epost, "admin", d.aktiv ? "bild_pa" : "bild_av", { id });
    return svar(b);
  }
  return fel("okänd åtgärd", 400);
}

// Sant eller falskt (sql/175): samma gång som tipsen. Ett ändrat godkänt påstående blir förslag igen; postad sätts för hand.
async function andraSantfalskt(jag: Jag, d: Record<string, unknown>) {
  if (d.gor === "skapa") {
    const r = rensaSantfalskt(d, true);
    if ("fel" in r) return fel(r.fel, 400);
    const s = await data.skapaSantfalskt(r.s, jag.epost);
    await data.logg(jag.epost, "admin", "skapa_santfalskt", { id: s.id });
    return svar(s);
  }
  const id = Number(d.id);
  if (!Number.isInteger(id) || id < 1) return fel("fel uppgifter", 400);
  const nu = new Date().toISOString();
  let andring: Record<string, unknown>, fran: ("forslag" | "godkand" | "slangd")[];
  if (d.gor === "spara" || d.gor === "godkann") {
    const { id: _i, del: _d, gor: _g, ...falt } = d;
    const r = Object.keys(falt).length ? rensaSantfalskt(falt, false) : { s: {} };
    if ("fel" in r) return fel(r.fel, 400);
    andring = { ...r.s, andrad: nu, andrad_av: jag.epost, ...(d.gor === "godkann"
      ? { status: "godkand", godkand: nu, godkand_av: jag.epost } : { status: "forslag", godkand: null, godkand_av: null }) };
    fran = ["forslag", "godkand"];
  } else if (d.gor === "postad") {
    const bakgrund = typeof d.bakgrund === "string" && FOTO.test(d.bakgrund) ? d.bakgrund : null;
    andring = { status: "postad", postad: nu, postad_av: jag.epost, bakgrund }; fran = ["godkand"];
  } else if (d.gor === "slang") {
    andring = { status: "slangd", godkand: null, godkand_av: null, andrad: nu, andrad_av: jag.epost }; fran = ["forslag", "godkand"];
  } else if (d.gor === "aterta") {
    andring = { status: "forslag", andrad: nu, andrad_av: jag.epost }; fran = ["slangd"];
  } else return fel("okänd åtgärd", 400);
  const s = await data.andraSantfalskt(id, andring, fran);
  if (!s) return fel("påståendet går inte att ändra (postat redan, inte godkänt, eller finns inte)", 409);
  // The photo the story used counts as used, so that the theme's next story gets another one.
  if (d.gor === "postad" && s.bakgrund) {
    const b = (await data.bilder()).find((x) => x.url === s.bakgrund && x.tema === s.tema);
    if (b) await data.andraBild(b.id, { senast_anvand: nu });
  }
  await data.logg(jag.epost, "admin", `${d.gor}_santfalskt`, { id });
  return svar(s);
}

// Trendar (sql/169, DECISIONS #1083): kontona som bevakas. Ett namn skrivs som på Instagram, med eller utan @.
async function andraTrender(jag: Jag, d: Record<string, unknown>) {
  const namn = typeof d.anvandarnamn === "string" ? d.anvandarnamn.trim().replace(/^@/, "").toLowerCase() : "";
  if (!ANVANDARNAMN.test(namn)) return fel("användarnamnet ska vara 1–30 tecken: bokstäver a–z, siffror, punkt och understreck", 400);
  if (d.gor === "lagg_till") {
    await data.laggTillKonto(namn, jag.epost);
    await data.logg(jag.epost, "admin", "lagg_till_konto", { anvandarnamn: namn });
    return svar({ klart: true });
  }
  if (d.gor === "ta_bort") {
    if (!(await data.taBortKonto(namn))) return fel("kontot bevakas inte", 404);
    await data.logg(jag.epost, "admin", "ta_bort_konto", { anvandarnamn: namn });
    return svar({ klart: true });
  }
  return fel("okänd åtgärd", 400);
}

// Releases: proposals and what has shipped, per platform (sql/187, DECISIONS #1128).
const RELEASEFALT = "id,status,plattform,version,datum,rubrik,overblick,artifakt,beskrivning,prd,andrad,andrad_av";
const PLATTFORM: Record<string, string> = { iphone: "iPhone", android: "Android", bada: "iPhone och Android", webb: "Webben" };

async function lasReleaser(id: string) {
  if (!id) {
    const r = await fetch(`${SB}/rest/v1/admin_releaser?select=${RELEASEFALT}&order=datum.desc.nullsfirst,andrad.desc`, { headers: H });
    return r.ok ? svar(await r.json()) : fel("kunde inte läsa releaserna", 500);
  }
  if (!UUID.test(id)) return fel("fel uppgifter", 400);
  const [r, k] = await Promise.all([
    fetch(`${SB}/rest/v1/admin_releaser?select=${RELEASEFALT}&id=eq.${id}`, { headers: H }),
    fetch(`${SB}/rest/v1/admin_releaser_kommentar?select=id,text,av,skapad,citat,forekomst,stangd,stangd_av&release=eq.${id}&order=skapad.asc`, { headers: H }),
  ]);
  if (!r.ok || !k.ok) return fel("kunde inte läsa releasen", 500);
  const [release] = await r.json();
  return release ? svar({ release, kommentarer: await k.json() }) : fel("releasen finns inte", 404);
}

// The description every new release starts from: a PRD's sections (Malin 14/12), with what the release already says filled in.
function prdMall(r: { plattform: string; version: string; rubrik: string; overblick: string; status: string; datum: string | null }) {
  const rad = [`**Release:** ${PLATTFORM[r.plattform] ?? r.plattform}${r.version ? " " + r.version : ""}`,
    `**Status:** ${r.status === "slappt" ? `släppt ${r.datum ?? ""}`.trim() : "förslag, inte släppt"}`, "**Ansvarig:** ", "**Underlag:** "].join(" · ");
  const avsnitt: [string, string][] = [
    ["Problemet", "Vilket problem löser releasen, för vem, och vad händer om vi låter bli? Två eller tre meningar."],
    ["Mål", "Tre till fem mål, som utfall och inte som saker vi bygger. Hur vet vi att releasen lyckades?"],
    ["Utanför releasen", "Det som releasen inte gör, med skälet. Det håller releasen liten."],
    ["Användarberättelser", "Som [förare, admin …] vill jag [förmåga], så att [nytta]. Grupperade per användare, viktigast först."],
    ["Krav", "### Måste finnas (P0)\n\n| Krav | Klart när |\n| --- | --- |\n|  |  |\n\n### Bra att ha (P1)\n\n- \n\n### Senare (P2)\n\n- "],
    ["Hur vi vet att det fungerar", "| Mått | Var det läses | Mål |\n| --- | --- | --- |\n|  |  |  |"],
    ["Öppna frågor", "- Frågan, och vem som svarar. Det som blockerar släppet står först."],
    ["Tidplan och beroenden", "1. "],
  ];
  return [`# ${r.rubrik}`, "", rad, "", ...(r.overblick ? [`> ${r.overblick}`, ""] : []),
    ...avsnitt.flatMap(([h, t]) => [`## ${h}`, "", t, ""])].join("\n").trim();
}

async function andraReleaser(jag: Jag, d: Record<string, unknown>) {
  const id = typeof d.id === "string" && UUID.test(d.id) ? d.id : "";
  if (d.gor === "tabort") {
    if (!id) return fel("fel uppgifter", 400);
    const r = await fetch(`${SB}/rest/v1/admin_releaser?id=eq.${id}`, { method: "DELETE", headers: { ...H, Prefer: "return=representation" } });
    if (!r.ok) return fel("kunde inte ta bort", 500);
    if (!(await r.json()).length) return fel("releasen finns inte", 404);
    await data.logg(jag.epost, "admin", "ta_bort_release", { id });
    return svar({ klart: true });
  }
  if (d.gor === "kommentera") {
    const text = typeof d.text === "string" ? d.text.trim() : "";
    if (!id || !text) return fel("fel uppgifter", 400);
    if (text.length > 4000) return fel("högst 4000 tecken", 400);
    const r = await fetch(`${SB}/rest/v1/admin_releaser?select=status&id=eq.${id}`, { headers: H });
    const [rel] = r.ok ? await r.json() : [];
    if (!rel) return fel("releasen finns inte", 404);
    if (rel.status !== "forslag") return fel("releasen är släppt, och kommentarerna är stängda", 409);
    const citat = typeof d.citat === "string" && d.citat.trim() ? d.citat.trim().slice(0, 1000) : null;
    const forekomst = citat && Number.isInteger(d.forekomst) && (d.forekomst as number) >= 0 ? d.forekomst : null;
    const k = await fetch(`${SB}/rest/v1/admin_releaser_kommentar`, { method: "POST", headers: { ...H, Prefer: "return=representation" },
      body: JSON.stringify({ release: id, text, av: jag.epost, ...(citat ? { citat, forekomst } : {}) }) });
    if (!k.ok) return fel("kunde inte spara kommentaren", 500);
    const [ny] = await k.json();
    await data.logg(jag.epost, "admin", "kommentera_release", { id, kommentar: ny.id });
    return svar({ klart: true, id: ny.id });
  }
  if (d.gor === "stang" || d.gor === "oppna") {
    const kid = typeof d.kommentar === "string" && UUID.test(d.kommentar) ? d.kommentar : "";
    if (!kid) return fel("fel uppgifter", 400);
    const stang = d.gor === "stang";
    const r = await fetch(`${SB}/rest/v1/admin_releaser_kommentar?id=eq.${kid}`, { method: "PATCH", headers: { ...H, Prefer: "return=representation" },
      body: JSON.stringify(stang ? { stangd: new Date().toISOString(), stangd_av: jag.epost } : { stangd: null, stangd_av: null }) });
    if (!r.ok) return fel("kunde inte spara", 500);
    if (!(await r.json()).length) return fel("kommentaren finns inte", 404);
    await data.logg(jag.epost, "admin", stang ? "stang_kommentar" : "oppna_kommentar", { kommentar: kid });
    return svar({ klart: true });
  }
  if (d.gor === "tabortkommentar") {
    const kid = typeof d.kommentar === "string" && UUID.test(d.kommentar) ? d.kommentar : "";
    if (!kid) return fel("fel uppgifter", 400);
    const r = await fetch(`${SB}/rest/v1/admin_releaser_kommentar?id=eq.${kid}&av=eq.${encodeURIComponent(jag.epost)}`,
      { method: "DELETE", headers: { ...H, Prefer: "return=representation" } });
    if (!r.ok) return fel("kunde inte ta bort", 500);
    if (!(await r.json()).length) return fel("bara din egen kommentar kan tas bort", 403);
    return svar({ klart: true });
  }
  if (d.gor !== "spara") return fel("okänd åtgärd", 400);
  const str = (v: unknown, max: number) => typeof v === "string" ? v.trim().slice(0, max) : "";
  const lank = (v: unknown) => { const x = str(v, 500); return x && /^https:\/\//.test(x) ? x : null; };
  const rad = {
    status: d.status === "slappt" ? "slappt" : "forslag",
    plattform: Object.hasOwn(PLATTFORM, String(d.plattform)) ? String(d.plattform) : "",
    version: str(d.version, 40),
    datum: typeof d.datum === "string" && DATUM.test(d.datum) ? d.datum : null,
    rubrik: str(d.rubrik, 120),
    overblick: str(d.overblick, 4000),
    artifakt: lank(d.artifakt),
    beskrivning: lank(d.beskrivning),
    andrad: new Date().toISOString(),
    andrad_av: jag.epost,
  } as Record<string, unknown> & { plattform: string; status: string; version: string; rubrik: string; overblick: string; datum: string | null };
  if (typeof d.prd === "string") {
    if (d.prd.length > 50000) return fel("beskrivningen är för lång", 400);
    rad.prd = d.prd.trim();
  }
  if (!rad.plattform) return fel("välj plattform", 400);
  if (!id && !rad.prd) rad.prd = prdMall(rad);
  if (!rad.rubrik) return fel("rubriken saknas", 400);
  if (rad.status === "slappt" && !rad.datum) return fel("ett släpp behöver ett datum", 400);
  if ((str(d.artifakt, 500) && !rad.artifakt) || (str(d.beskrivning, 500) && !rad.beskrivning)) return fel("länkarna ska börja med https://", 400);
  const r = id
    ? await fetch(`${SB}/rest/v1/admin_releaser?id=eq.${id}`, { method: "PATCH", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify(rad) })
    : await fetch(`${SB}/rest/v1/admin_releaser`, { method: "POST", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify(rad) });
  if (!r.ok) return fel("kunde inte spara", 500);
  const [ny] = await r.json();
  if (!ny) return fel("releasen finns inte", 404);
  await data.logg(jag.epost, "admin", id ? "andra_release" : "ny_release", { id: ny.id, status: rad.status, plattform: rad.plattform, version: rad.version });
  return svar({ klart: true, id: ny.id });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const u = new URL(req.url);
    let d: Record<string, unknown> = {};
    if (req.method === "POST") {
      d = JSON.parse((await req.text()).slice(0, MAX_UTB + 200000) || "{}");
      if (d.del === "start") return await start(d);
    } else if (req.method !== "GET") {
      return fel("fel metod", 405);
    }
    const jag = await vemAr(req);
    if (!jag) return fel("inte inloggad", 401);
    const del = req.method === "POST" ? String(d.del ?? "") : (u.searchParams.get("del") ?? "");
    if (del === "jag" && req.method === "GET") return svar({ epost: jag.epost, menyval: jag.menyval });
    const meny = del === "oversikt" || del === "detaljer" || del === "kommunvarning" || del === "app" || del === "vilt" || del === "kommuner" ? "statistik"   // sql/159, DECISIONS #1060, #1067, #1081, #1111
      : del === "kort" || del === "releaser" ? "prioriteringar" : del === "tips" || del === "bildtexter" || del === "trender" || del === "textmallar" || del === "bilder" || del === "santfalskt" ? "social" : del;   // sql/168–175, #1082–#1088
    if (!MENYVAL.includes(meny)) return fel("okänd del", 400);
    if (!jag.menyval.includes(meny)) return fel("saknar behörighet", 403);
    if (del === "oversikt" && req.method === "GET") {
      const dagar = [1, 7, 30].includes(Number(u.searchParams.get("dagar"))) ? Number(u.searchParams.get("dagar")) : 7;
      return svar(medNamn(await data.oversikt(dagar)));
    }
    if (del === "detaljer" && req.method === "GET") {
      const dagar = [1, 7, 30].includes(Number(u.searchParams.get("dagar"))) ? Number(u.searchParams.get("dagar")) : 7;
      return svar(detaljerMedNamn(await data.detaljer(dagar)));
    }
    if (del === "kort") return req.method === "GET" ? svar(await data.tavlan()) : await andraKort(jag, d);
    if (del === "kommunvarning") return req.method === "GET" ? await lasKommunvarning() : await andraKommunvarning(jag, d);
    if (del === "statistik" && req.method === "GET") return await statistik(u);
    if (del === "app" && req.method === "GET") return await appen(u);
    if (del === "vilt" && req.method === "GET") return await viltet(u);
    if (del === "kommuner" && req.method === "GET") {   // bara internt, exakt (sql/187, DECISIONS #1128)
      const r = await fetch(`${SB}/rest/v1/rpc/admin_kommuner`, { method: "POST", headers: H, body: "{}" });
      if (!r.ok) return fel("kommunerna kunde inte läsas", 502);
      return svar(kommunerMedNamn(await r.json()));
    }
    if (del === "olyckor" && req.method === "GET") {   // menyvalet Olyckor (DECISIONS #936), och kvalitetstavlan under det (DECISIONS #973)
      return svar(u.searchParams.get("vy") === "kvalitet" ? await kvalitetSvar() : await olycksfacitSvar());
    }
    if (del === "anvandare") return req.method === "GET" ? await listaAnvandare() : await andraAnvandare(jag, d);
    if (del === "social") return req.method === "GET" ? await lasUtkast() : await andraUtkast(jag, d);
    if (del === "tips") return req.method === "GET" ? await lasTips() : await andraTips(jag, d);
    if (del === "bilder") return req.method === "GET" ? svar(await data.bilder()) : await andraBilder(jag, d);
    if (del === "santfalskt") return req.method === "GET" ? svar(await data.santfalskt()) : await andraSantfalskt(jag, d);
    if (del === "trender") return req.method === "GET" ? svar(await data.trender()) : await andraTrender(jag, d);
    if (del === "bildtexter") return req.method === "GET" ? await lasBildtexter() : await andraBildtexter(jag, d);
    if (del === "textmallar") return req.method === "GET" ? await lasBildtexter("textmallar") : await andraBildtexter(jag, d, "textmallar");
    if (del === "mallar") return req.method === "GET" ? await lasMallar(u) : await andraMallar(jag, d);
    if (del === "releaser") return req.method === "GET" ? await lasReleaser(u.searchParams.get("id") ?? "") : await andraReleaser(jag, d);
    if (del === "utbyggnad") return req.method === "GET" ? await lasMallar(u, true) : await andraMallar(jag, d, true);
    return fel("delen är inte byggd än", 404);
  } catch (_e) {
    return fel("internt fel", 500);
  }
});
