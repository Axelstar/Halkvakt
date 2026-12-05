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
  logg(vem: string, kanal: "admin" | "claude", gor: string, detalj: Record<string, unknown>): Promise<void>;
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

const KORTFALT = "id,rubrik,text,kolumn,omrade,agare,ordning,skapad,andrad,andrad_av";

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
    async logg(vem, kanal, gor, detalj) {
      await f(`${sb}/rest/v1/admin_logg`, {
        method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ vem, kanal, gor, detalj }),
      }).catch(() => undefined);
    },
  };
}
