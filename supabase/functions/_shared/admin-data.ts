// Adminpanelens data, delad av edge-funktionerna admin (sidorna på admin.halkvakt.se) och admin-mcp (Claude), DECISIONS #1060.
// Allt går genom PostgREST med tjänstenyckeln mot tabellerna i sql/159; behörigheten prövas av den som anropar.
// Startsidans tal kommer ur admin_oversikt(), som bara lämnar summor och kommuner med minst 20 telefoner (sql/148, sql/159).

import { KOMMUNNAMN } from "./kommunnamn.ts";

/** Översikten med kommunernas namn bredvid koderna, för sidan. */
export function medNamn(o: Record<string, unknown>): Record<string, unknown> {
  const k = Array.isArray(o.kommuner) ? o.kommuner as { kommun: string }[] : [];
  const u = Array.isArray(o.utskick) ? o.utskick as { kommun: string | null }[] : [];
  return {
    ...o,
    kommuner: k.map((x) => ({ ...x, namn: KOMMUNNAMN[x.kommun] ?? x.kommun })),
    utskick: u.map((x) => ({ ...x, kommun_namn: x.kommun ? KOMMUNNAMN[x.kommun] ?? x.kommun : null })),
  };
}

/** Detaljsidorna (sql/160) med kommunernas namn i kommunparen. */
export function detaljerMedNamn(o: Record<string, unknown>): Record<string, unknown> {
  const par = Array.isArray(o.par) ? o.par as { a: string; b: string }[] : [];
  return { ...o, par: par.map((x) => ({ ...x, a_namn: KOMMUNNAMN[x.a] ?? x.a, b_namn: KOMMUNNAMN[x.b] ?? x.b })) };
}

export type Kort = {
  id: number; rubrik: string; text: string; kolumn: Kolumn; omrade: string; agare: string; ordning: number;
  skapad: string; andrad: string; andrad_av: string;
};
export type Kommentar = { id: number; kort: number; text: string; av: string; skapad: string };   // sql/178, DECISIONS #1098
export type Kolumn = "nu" | "nasta" | "sedan" | "klart";
export const KOLUMNER: Kolumn[] = ["nu", "nasta", "sedan", "klart"];
export const KOLUMNNAMN: Record<Kolumn, string> = { nu: "Nu", nasta: "Nästa", sedan: "Sedan", klart: "Klart" };

export type Data = {
  oversikt(dagar: number): Promise<Record<string, unknown>>;
  detaljer(dagar: number): Promise<Record<string, unknown>>;
  tavlan(): Promise<Kort[]>;
  skapaKort(k: KortIn, vem: string): Promise<Kort>;
  andraKort(id: number, k: KortIn, vem: string): Promise<Kort | null>;
  taBortKort(id: number): Promise<boolean>;
  kommentarer(): Promise<Kommentar[]>;
  kommentera(kort: number, text: string, vem: string): Promise<Kommentar | null>;
  logg(vem: string, kanal: "admin" | "claude", gor: string, detalj: Record<string, unknown>): Promise<void>;
  tipsen(): Promise<Tips[]>;
  skapaTips(t: TipsIn, vem: string): Promise<Tips>;
  ordnaTips(ider: number[]): Promise<number>;
  andraTips(id: number, andring: Record<string, unknown>, fran: TipsStatus[]): Promise<Tips | null>;
  installningar(): Promise<{ nyckel: string; varde: unknown; andrad: string; andrad_av: string }[]>;
  sparaInstallning(nyckel: string, varde: unknown, vem: string): Promise<void>;
  taBortInstallning(nyckel: string): Promise<void>;
  trender(): Promise<Trender>;
  laggTillKonto(anvandarnamn: string, vem: string): Promise<void>;
  taBortKonto(anvandarnamn: string): Promise<boolean>;
  bilder(): Promise<Bild[]>;
  laggTillBild(b: Pick<Bild, "tema" | "url" | "fotograf">, vem: string): Promise<Bild | null>;
  andraBild(id: number, andring: Partial<Pick<Bild, "aktiv" | "senast_anvand">>): Promise<Bild | null>;
  santfalskt(): Promise<SantFalskt[]>;
  skapaSantfalskt(s: SantFalsktIn, vem: string): Promise<SantFalskt>;
  andraSantfalskt(id: number, andring: Record<string, unknown>, fran: TipsStatus[]): Promise<SantFalskt | null>;
};
export type KortIn = Partial<Pick<Kort, "rubrik" | "text" | "kolumn" | "omrade" | "agare" | "ordning">>;

/** Prövar och rensar fälten för ett kort. Ger felet som text, eller fälten. `ny` kräver en rubrik. */
export function rensaKort(d: Record<string, unknown>, ny: boolean): { fel: string } | { kort: KortIn } {
  const k: KortIn = {};
  const str = (x: unknown) => typeof x === "string" ? x.trim() : undefined;
  const rubrik = str(d.rubrik);
  if (rubrik !== undefined) {
    if (!rubrik || rubrik.length > 120) return { fel: "rubriken ska vara 1–120 tecken" };
    k.rubrik = rubrik;
  } else if (ny) return { fel: "rubrik behövs" };
  const text = str(d.text);
  if (text !== undefined) { if (text.length > 2000) return { fel: "texten får vara högst 2000 tecken" }; k.text = text; }
  if (d.kolumn !== undefined) {
    if (!KOLUMNER.includes(d.kolumn as Kolumn)) return { fel: "kolumnen ska vara nu, nasta, sedan eller klart" };
    k.kolumn = d.kolumn as Kolumn;
  }
  const omrade = str(d.omrade);
  if (omrade !== undefined) { if (omrade.length > 30) return { fel: "området får vara högst 30 tecken" }; k.omrade = omrade; }
  const agare = str(d.agare);
  if (agare !== undefined) { if (agare.length > 40) return { fel: "ägaren får vara högst 40 tecken" }; k.agare = agare; }
  if (d.ordning !== undefined) {
    if (!Number.isInteger(d.ordning)) return { fel: "ordningen ska vara ett heltal" };
    k.ordning = d.ordning as number;
  }
  if (!ny && !Object.keys(k).length) return { fel: "inget att ändra" };
  return { kort: k };
}

// ---------- Tips och nyheter i sociala medier (sql/168, DECISIONS #1082) ----------
// Claude och admin föreslår, en människa godkänner på admin.halkvakt.se, och posta.mjs postar bara det som är godkänt.
// Claude-kopplingen kan föreslå och läsa, aldrig godkänna.
export type TipsStatus = "forslag" | "godkand" | "postad" | "slangd";
export type Kategori = "sakerhet" | "appen" | "dela";   // Nytt i appen gick upp i Om appen (sql/172, DECISIONS #1085)
export const KATEGORIER: Kategori[] = ["sakerhet", "appen", "dela"];
export const KATEGORINAMN: Record<Kategori, string> = { sakerhet: "Säker körning", appen: "Om appen", dela: "Tipsa någon" };
export type Tips = {
  id: number; kategori: Kategori; rubrik: string; underrad: string; text: string; text_ig: string; status: TipsStatus;
  foreslagen_av: string; skapad: string; andrad: string | null; andrad_av: string | null; godkand: string | null;
  godkand_av: string | null; postad: string | null; namn: string | null; inspiration: string | null;
  bakgrund: string | null; bakgrund_av: string | null; visa_bild: boolean; film: string | null; tema: Tema | null; ordning: number | null; stat: string | null; stat_text: string | null; kalla: string | null; kalla_url: string | null;
};
export type TipsIn = Partial<Pick<Tips, "kategori" | "rubrik" | "underrad" | "text" | "text_ig" | "inspiration" | "bakgrund" | "bakgrund_av" | "visa_bild" | "film" | "tema" | "stat" | "stat_text" | "kalla" | "kalla_url">>;

// ---------- Trendar (sql/169, DECISIONS #1083) ----------
// Instagramkonton om trafik och säkerhet, deras inlägg som går bättre än vanligt, och Halkvakts tips som tog inspiration av dem.
export type Konto = { anvandarnamn: string; namn: string | null; foljare: number | null; inlagg: number | null; profilbild: string | null;
  status: "ny" | "ok" | "saknas" | "fel"; fel: string | null; hamtad: string | null; aktiv: boolean; tillagd: string; tillagd_av: string };
export type Trend = { id: string; konto: string; tid: string; typ: string | null; text: string; lank: string | null; bild: string | null;
  gilla: number | null; kommentarer: number | null; visningar: number | null; poang: number };
export type Trender = { konton: Konto[]; trender: Trend[]; tips: Pick<Tips, "id" | "rubrik" | "status" | "inspiration">[] };
export const ANVANDARNAMN = /^[a-z0-9._]{1,30}$/;
const TIPSFALT = "id,kategori,rubrik,underrad,text,text_ig,status,foreslagen_av,skapad,andrad,andrad_av,godkand,godkand_av,postad,namn,inspiration," +
  "bakgrund,bakgrund_av,visa_bild,film,tema,ordning,stat,stat_text,kalla,kalla_url";
// A photo comes from Unsplash or Pexels, whose licences allow commercial use (sql/170, DECISIONS #1084).
// ---------- Bildbanken och Sant eller falskt (sql/175, DECISIONS #1088) ----------
// Tio foton per tema som turas om: posta.mjs tar det aktiva fotot som användes för längst sedan. Sant eller falskt ritas i admin
// som två storybilder, fråga och svar, och postas av en människa från telefonen med Instagrams omröstning.
export const TEMAN = ["vintervag", "natt", "bro", "vilt", "frost", "dack", "appen", "familj"] as const;
export type Tema = typeof TEMAN[number];
export type Bild = { id: number; tema: Tema; url: string; fotograf: string; aktiv: boolean; senast_anvand: string | null; skapad: string; tillagd_av: string };
export type SantFalskt = { id: number; pastaende: string; sant: boolean; forklaring: string; kalla: string; kalla_url: string | null; tema: Tema;
  visa_bild: boolean; bakgrund: string | null; status: TipsStatus; foreslagen_av: string; skapad: string; andrad: string | null; andrad_av: string | null;
  godkand: string | null; godkand_av: string | null; postad: string | null; postad_av: string | null };
export type SantFalsktIn = Partial<Pick<SantFalskt, "pastaende" | "sant" | "forklaring" | "kalla" | "kalla_url" | "tema" | "visa_bild">>;

/** Prövar och rensar ett Sant eller falskt. `ny` kräver påståendet, svaret, förklaringen och källan. Gränserna är tabellens. */
export function rensaSantfalskt(d: Record<string, unknown>, ny: boolean): { fel: string } | { s: SantFalsktIn } {
  const s: SantFalsktIn = {};
  for (const [k, max, namn] of [["pastaende", 140, "påståendet"], ["forklaring", 260, "förklaringen"], ["kalla", 80, "källan"]] as const) {
    const v = d[k];
    if (v === undefined) { if (ny) return { fel: `${namn} behövs` }; continue; }
    if (typeof v !== "string" || !v.trim() || v.trim().length > max) return { fel: `${namn} ska vara 1–${max} tecken` };
    s[k] = v.trim();
  }
  if (d.sant !== undefined) { if (typeof d.sant !== "boolean") return { fel: "svaret ska vara sant eller falskt" }; s.sant = d.sant; }
  else if (ny) return { fel: "svaret behövs" };
  if (d.kalla_url !== undefined) {
    if (d.kalla_url === null || d.kalla_url === "") s.kalla_url = null;
    else if (typeof d.kalla_url !== "string" || !/^https:\/\/\S+$/.test(d.kalla_url.trim())) return { fel: "källans länk ska börja med https://" };
    else s.kalla_url = d.kalla_url.trim();
  }
  if (d.tema !== undefined) { if (!TEMAN.includes(d.tema as Tema)) return { fel: `temat ska vara ett av ${TEMAN.join(", ")}` }; s.tema = d.tema as Tema; }
  if (d.visa_bild !== undefined) { if (typeof d.visa_bild !== "boolean") return { fel: "visa_bild ska vara sant eller falskt" }; s.visa_bild = d.visa_bild; }
  return { s };
}
const SFFALT = "id,pastaende,sant,forklaring,kalla,kalla_url,tema,visa_bild,bakgrund,status,foreslagen_av,skapad,andrad,andrad_av,godkand,godkand_av,postad,postad_av";

export const FILMER = ["rosten", "varningar", "planera", "kommun"];
export const FOTO = /^https:\/\/images\.(unsplash|pexels)\.com\/[^\s"'<>]+$/;

/** Prövar och rensar ett tips. `ny` kräver kategori, rubrik och båda texterna. Gränserna är tabellens (sql/168). */
export function rensaTips(d: Record<string, unknown>, ny: boolean): { fel: string } | { tips: TipsIn } {
  const t: TipsIn = {};
  const str = (x: unknown) => typeof x === "string" ? x.trim() : undefined;
  if (d.kategori !== undefined) {
    if (!KATEGORIER.includes(d.kategori as Kategori)) return { fel: "kategorin ska vara sakerhet, appen eller dela" };
    t.kategori = d.kategori as Kategori;
  } else if (ny) return { fel: "kategori behövs" };
  const falt: [keyof TipsIn, number, number, string][] = [
    ["rubrik", 0, 60, "rubriken"], ["underrad", 0, 160, "bildens text"], ["text", 1, 2200, "Facebook-texten"], ["text_ig", 1, 2200, "Instagram-texten"],
  ];
  for (const [k, min, max, namn] of falt) {
    const v = str(d[k]);
    if (v === undefined) { if (ny && min) return { fel: `${namn} behövs` }; continue; }
    if (v.length < min || v.length > max) return { fel: `${namn} ska vara ${min ? `${min}–` : "högst "}${max} tecken` };
    (t as Record<string, string>)[k] = v;
  }
  // The photo and the statistic with its source are optional; an empty value takes them away.
  const valfria: [keyof TipsIn, number, RegExp | null, string][] = [
    ["bakgrund", 500, FOTO, "fotot ska vara en bild från images.unsplash.com eller images.pexels.com"],
    ["bakgrund_av", 80, null, "fotografen får vara högst 80 tecken"], ["stat", 12, null, "talet får vara högst 12 tecken"],
    ["stat_text", 90, null, "texten till talet får vara högst 90 tecken"], ["kalla", 80, null, "källan får vara högst 80 tecken"],
    ["kalla_url", 500, /^https:\/\/\S+$/, "källans länk ska börja med https://"],
  ];
  for (const [k, max, re, fel] of valfria) {
    const v = d[k];
    if (v === undefined) continue;
    if (v === null || (typeof v === "string" && !v.trim())) { (t as Record<string, string | null>)[k] = null; continue; }
    if (typeof v !== "string" || v.trim().length > max || (re && !re.test(v.trim()))) return { fel };
    (t as Record<string, string>)[k] = v.trim();
  }
  // The photo can be switched off without losing it (DECISIONS #1086).
  // The films are those in marknadsforing/filmer.mjs (test/admin-tips.test.ts holds the two lists together, DECISIONS #1087).
  if (d.film !== undefined) {
    if (d.film !== null && d.film !== "" && !(typeof d.film === "string" && FILMER.includes(d.film))) return { fel: `filmen ska vara en av ${FILMER.join(", ")}` };
    t.film = d.film || null;
  }
  // A theme gives the tip the photo bank's photos in turn (sql/175); none keeps the tip's own photo.
  if (d.tema !== undefined) {
    if (d.tema !== null && d.tema !== "" && !TEMAN.includes(d.tema as Tema)) return { fel: `temat ska vara ett av ${TEMAN.join(", ")}` };
    t.tema = (d.tema || null) as Tema | null;
  }
  if (d.visa_bild !== undefined) {
    if (typeof d.visa_bild !== "boolean") return { fel: "visa_bild ska vara sant eller falskt" };
    t.visa_bild = d.visa_bild;
  }
  if (t.stat && (ny || d.kalla !== undefined) && !t.kalla) return { fel: "ett tal behöver sin källa" };
  if (d.inspiration !== undefined && d.inspiration !== null) {
    if (typeof d.inspiration !== "string" || !/^\d{1,40}$/.test(d.inspiration)) return { fel: "inspirationen ska vara ett inläggs id ur trenderna" };
    t.inspiration = d.inspiration;
  }
  if (!ny && !Object.keys(t).length) return { fel: "inget att ändra" };
  return { tips: t };
}

const KORTFALT = "id,rubrik,text,kolumn,omrade,agare,ordning,skapad,andrad,andrad_av";
const KOMMENTARFALT = "id,kort,text,av,skapad";

/** Datan mot Supabase. `sb` är projektets adress och `nyckel` tjänstenyckeln. */
export function supabaseData(sb: string, nyckel: string, f: typeof fetch = fetch): Data {
  const H = { Authorization: `Bearer ${nyckel}`, apikey: nyckel, "Content-Type": "application/json" };
  const las = async (r: Response, vad: string) => {
    if (!r.ok) throw new Error(`${vad}: ${r.status}`);
    return await r.json();
  };
  return {
    async oversikt(dagar) {
      return await las(await f(`${sb}/rest/v1/rpc/admin_oversikt`, { method: "POST", headers: H, body: JSON.stringify({ p_dagar: dagar }) }), "översikten");
    },
    async detaljer(dagar) {
      return await las(await f(`${sb}/rest/v1/rpc/admin_detaljer`, { method: "POST", headers: H, body: JSON.stringify({ p_dagar: dagar }) }), "detaljerna");
    },
    async tavlan() {
      return await las(await f(`${sb}/rest/v1/admin_kort?select=${KORTFALT}&order=kolumn.asc,ordning.asc,id.asc`, { headers: H }), "tavlan");
    },
    async skapaKort(k, vem) {
      const [rad] = await las(await f(`${sb}/rest/v1/admin_kort?select=${KORTFALT}`, {
        method: "POST", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify({ ...k, andrad_av: vem }),
      }), "kortet");
      return rad;
    },
    async andraKort(id, k, vem) {
      const rader = await las(await f(`${sb}/rest/v1/admin_kort?id=eq.${id}&select=${KORTFALT}`, {
        method: "PATCH", headers: { ...H, Prefer: "return=representation" },
        body: JSON.stringify({ ...k, andrad: new Date().toISOString(), andrad_av: vem }),
      }), "kortet");
      return rader[0] ?? null;
    },
    async taBortKort(id) {
      const rader = await las(await f(`${sb}/rest/v1/admin_kort?id=eq.${id}`, {
        method: "DELETE", headers: { ...H, Prefer: "return=representation" },
      }), "kortet");
      return rader.length > 0;
    },
    async kommentarer() {
      return await las(await f(`${sb}/rest/v1/admin_kort_kommentar?select=${KOMMENTARFALT}&order=kort.asc,skapad.asc,id.asc`, { headers: H }), "kommentarerna");
    },
    async kommentera(kort, text, vem) {
      // A card that is gone fails the foreign key (409); that is "the card does not exist", not an error.
      const r = await f(`${sb}/rest/v1/admin_kort_kommentar?select=${KOMMENTARFALT}`, {
        method: "POST", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify({ kort, text, av: vem }),
      });
      if (r.status === 409) return null;
      const [rad] = await las(r, "kommentaren");
      return rad;
    },
    async tipsen() {
      return await las(await f(`${sb}/rest/v1/social_tips?select=${TIPSFALT}&order=id.desc&limit=300`, { headers: H }), "tipsen");
    },
    async skapaTips(t, vem) {
      const [rad] = await las(await f(`${sb}/rest/v1/social_tips?select=${TIPSFALT}`, {
        method: "POST", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify({ ...t, foreslagen_av: vem }),
      }), "tipset");
      return rad;
    },
    async andraTips(id, andring, fran) {
      const rader = await las(await f(`${sb}/rest/v1/social_tips?id=eq.${id}&status=in.(${fran.join(",")})&select=${TIPSFALT}`, {
        method: "PATCH", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify(andring),
      }), "tipset");
      return rader[0] ?? null;
    },
    async ordnaTips(ider) {
      // One PATCH per proposal; only proposals move, so an approved or posted tip keeps its place in the queue.
      const svar = await Promise.all(ider.map((id, i) => f(`${sb}/rest/v1/social_tips?id=eq.${id}&status=eq.forslag`, {
        method: "PATCH", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify({ ordning: i + 1 }),
      }).then((r) => las(r, "ordningen"))));
      return svar.filter((r: unknown[]) => r.length).length;
    },
    async installningar() {
      return await las(await f(`${sb}/rest/v1/social_installning?select=nyckel,varde,andrad,andrad_av&order=nyckel.asc`, { headers: H }), "inställningarna");
    },
    async sparaInstallning(nyckel, varde, vem) {
      await las(await f(`${sb}/rest/v1/social_installning?on_conflict=nyckel`, {
        method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({ nyckel, varde, andrad: new Date().toISOString(), andrad_av: vem }),
      }), "inställningen");
    },
    async taBortInstallning(nyckel) {
      await las(await f(`${sb}/rest/v1/social_installning?nyckel=eq.${encodeURIComponent(nyckel)}`, {
        method: "DELETE", headers: { ...H, Prefer: "return=representation" },
      }), "inställningen");
    },
    async trender() {
      const fran = new Date(Date.now() - 30 * 864e5).toISOString();
      const [konton, trender, tips] = await Promise.all([
        las(await f(`${sb}/rest/v1/social_konton?select=*&order=anvandarnamn.asc`, { headers: H }), "kontona"),
        las(await f(`${sb}/rest/v1/social_trender?select=id,konto,tid,typ,text,lank,bild,gilla,kommentarer,visningar,poang&tid=gt.${fran}&order=poang.desc&limit=60`, { headers: H }), "trenderna"),
        las(await f(`${sb}/rest/v1/social_tips?select=id,rubrik,status,inspiration&inspiration=not.is.null&order=id.desc`, { headers: H }), "tipsen"),
      ]);
      return { konton, trender: trender.map((t: Trend) => ({ ...t, poang: Number(t.poang) })), tips };
    },
    async laggTillKonto(anvandarnamn, vem) {
      await las(await f(`${sb}/rest/v1/social_konton?on_conflict=anvandarnamn`, {
        method: "POST", headers: { ...H, Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({ anvandarnamn, aktiv: true, tillagd_av: vem }),
      }), "kontot");
    },
    async taBortKonto(anvandarnamn) {
      const rader = await las(await f(`${sb}/rest/v1/social_konton?anvandarnamn=eq.${encodeURIComponent(anvandarnamn)}`, {
        method: "DELETE", headers: { ...H, Prefer: "return=representation" },
      }), "kontot");
      return rader.length > 0;
    },
    async bilder() {
      return await las(await f(`${sb}/rest/v1/social_bilder?select=*&order=tema.asc,id.asc`, { headers: H }), "bilderna");
    },
    async laggTillBild(b, vem) {
      const rader = await las(await f(`${sb}/rest/v1/social_bilder?on_conflict=tema,url&select=*`, {
        method: "POST", headers: { ...H, Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({ ...b, tillagd_av: vem }),
      }), "bilden");
      return rader[0] ?? null;
    },
    async andraBild(id, andring) {
      const rader = await las(await f(`${sb}/rest/v1/social_bilder?id=eq.${id}&select=*`, {
        method: "PATCH", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify(andring),
      }), "bilden");
      return rader[0] ?? null;
    },
    async santfalskt() {
      return await las(await f(`${sb}/rest/v1/social_santfalskt?select=${SFFALT}&order=id.desc&limit=300`, { headers: H }), "påståendena");
    },
    async skapaSantfalskt(s, vem) {
      const [rad] = await las(await f(`${sb}/rest/v1/social_santfalskt?select=${SFFALT}`, {
        method: "POST", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify({ ...s, foreslagen_av: vem }),
      }), "påståendet");
      return rad;
    },
    async andraSantfalskt(id, andring, fran) {
      const rader = await las(await f(`${sb}/rest/v1/social_santfalskt?id=eq.${id}&status=in.(${fran.join(",")})&select=${SFFALT}`, {
        method: "PATCH", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify(andring),
      }), "påståendet");
      return rader[0] ?? null;
    },
    async logg(vem, kanal, gor, detalj) {
      await f(`${sb}/rest/v1/admin_logg`, {
        method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ vem, kanal, gor, detalj }),
      }).catch(() => undefined);
    },
  };
}
