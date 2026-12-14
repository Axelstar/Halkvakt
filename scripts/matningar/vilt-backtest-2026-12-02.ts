// Viltsträckans backtest mot tidigare år (kort #657, DECISIONS #1023 och #1024, Bengt 2/12 2026).
//
// FÖRREGISTRERAT i DECISIONS #1024 innan rådata öppnades (origin 947339f4, 2/12 19.16 UTC). Skriptet räknar det som står där:
//   1 underlaget   en olycka = ett OlycksID per år; bara väg; älg, rådjur, vildsvin, dovhjort, kronhjort; med koordinater; 2015–2025
//   2 nätet        Trafikverkets länklager för klövvilt 2020–2024, en rad per länk-id; olyckan knyts till närmaste länk inom 100 m
//   3 avstämningen olyckorna 2020–2024 per län mot Trafikverkets antal i samma lager; medianen av kvoten utanför 0,8–1,25 stoppar
//   4 var (b)      provår 2020–2025: heta länkar väljs på de fem åren före (längre än 250 m, över 1 olycka per km och år);
//                  lyftet = andelen av provårets olyckor på de heta / de hetas andel av nätets längd; (b) håller om lyftet
//                  är minst 2 i minst fem av de sex provåren
//   5 när          tiden mot solens upp- och nedgång i halvtimmar; fönstret väljs på 2015–2019 (tätast först, minst hälften
//                  av olyckorna) och prövas på 2020–2025
//   6 var och när  andelen på het länk inom fönstret, mot de hetas andel av längden gånger fönstrets andel av tiden
//   7 takten       rop per 40 km längs skuggrutterna per trappsteg, med sträckorna valda på 2021–2025
// Nivån är BAKÅTRÄKNAT: ingen skugga och ingen drift. Rådata (Nationella viltolycksrådet, www.viltolycka.se) ligger utanför repot.
//
// Tillägg efter förregistreringen, för värdenas skull: klockslaget 00.00 prövas som kod för okänd tid (se okandTid nedan).
// Hjälpfunktionerna för geometrin och takten är kopierade ur vilt-steg0-2026-11-13.ts, som kör sitt main vid import.
//
//   node --experimental-strip-types scripts/matningar/vilt-backtest-2026-12-02.ts sjalvtest
//   node --experimental-strip-types scripts/matningar/vilt-backtest-2026-12-02.ts kor <fil.gpkg> <lager> <mapp med nvr_radata_<år>.csv>
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { domrad } from "../domrad.ts";

export type P = [number, number];                                           // [E, N] i SWEREF99 TM, meter
export const STEG = [0.5, 1, 2, 3];                                  // olyckor per km och år (trappan)
export const MIN_LANGD_M = 250, KNYT_M = 100, SOK_M = 250;           // Trafikverkets minsta längd; knytningen; känslighetens yttersta
export const KORRIDOR_M = 5000, ZON_M = 500, TAK_M = 80 / 3.6 * 600; // som i steg 0
export const LYFT_MIN = 2, AR_MIN = 5;                               // (b): lyft minst 2 i minst fem av sex provår
export const PROVAR = [2020, 2021, 2022, 2023, 2024, 2025], FORSTA = 2015, VALAR = [2015, 2019];
export const ARTER = ["Älg", "Rådjur", "Vildsvin", "Dovhjort", "Kronhjort"];
export const NORRLAND = ["Gävleborgs län", "Västernorrlands län", "Jämtlands län", "Västerbottens län", "Norrbottens län"];
export const SVEALAND = ["Stockholms län", "Uppsala län", "Södermanlands län", "Västmanlands län", "Örebro län", "Värmlands län", "Dalarnas län"];

const rad = (s: string) => console.log(`mätt: ${s}`);
const cit = (s: string) => `"${s.replace(/"/g, '""')}"`;
const pct = (a: number, b: number) => b > 0 ? `${(100 * a / b).toFixed(1)} %` : "–";
const avst = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const siffror = (s: string) => /\d+/.exec(s)?.[0] ?? "";
export const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };

export function sweref99tm(lon: number, lat: number): P {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, lon0 = 15, FE = 500000;
  const e2 = f * (2 - f), n = f / (2 - f), A = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
  const φ = lat * Math.PI / 180, λ = (lon - lon0) * Math.PI / 180;
  const e = Math.sqrt(e2), conf = Math.atanh(Math.sin(φ)) - e * Math.atanh(e * Math.sin(φ));
  const t = Math.sinh(conf), ξ0 = Math.atan2(t, Math.cos(λ)), η0 = Math.atanh(Math.sin(λ) / Math.sqrt(1 + t * t));
  const α = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
  let ξ = ξ0, η = η0;
  α.forEach((c, i) => { const j = 2 * (i + 1); ξ += c * Math.sin(j * ξ0) * Math.cosh(j * η0); η += c * Math.cos(j * ξ0) * Math.sinh(j * η0); });
  return [FE + k0 * A * η, k0 * A * ξ];
}

/** GeoPackage-geometrin (huvud + WKB) som linjens delar. Annat än LineString och MultiLineString ger en tom lista. */
export function delar(b: Uint8Array): P[][] {
  if (b.length < 8 || b[0] !== 0x47 || b[1] !== 0x50) return [];
  const env = [0, 32, 48, 48, 64][(b[3] >> 1) & 7];
  if (env === undefined) return [];
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let o = 8 + env;
  const las = (): P[][] => {
    const le = dv.getUint8(o) === 1; o += 1;
    let typ = dv.getUint32(o, le); o += 4;
    let dim = 2;
    if (typ >= 0x20000000) { if (typ & 0x20000000) o += 4; if (typ & 0x80000000) dim++; if (typ & 0x40000000) dim++; typ &= 0xff; }
    else if (typ >= 1000) { dim += typ >= 3000 ? 2 : 1; typ %= 1000; }
    if (typ === 2) {
      const n = dv.getUint32(o, le); o += 4;
      const ut: P[] = [];
      for (let i = 0; i < n; i++) { ut.push([dv.getFloat64(o, le), dv.getFloat64(o + 8, le)]); o += 8 * dim; }
      return [ut];
    }
    if (typ === 5) { const n = dv.getUint32(o, le); o += 4; const ut: P[][] = []; for (let i = 0; i < n; i++) ut.push(...las()); return ut; }
    return [];
  };
  try { return las(); } catch { return []; }
}

function mitten(d: P[][]): P | null {
  let langd = 0;
  for (const del of d) for (let i = 1; i < del.length; i++) langd += avst(del[i - 1], del[i]);
  if (!d.length || !d[0].length) return null;
  let kvar = langd / 2;
  for (const del of d) for (let i = 1; i < del.length; i++) {
    const s = avst(del[i - 1], del[i]);
    if (s >= kvar && s > 0) { const t = kvar / s; return [del[i - 1][0] + t * (del[i][0] - del[i - 1][0]), del[i - 1][1] + t * (del[i][1] - del[i - 1][1])]; }
    kvar -= s;
  }
  return d[0][0];
}

export function langsLinjen(p: P, linje: P[]): { d: number; s: number } {
  let bast = { d: Infinity, s: 0 }, fore = 0;
  for (let i = 1; i < linje.length; i++) {
    const a = linje[i - 1], b = linje[i], L = avst(a, b);
    const t = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L))) : 0;
    const d = avst(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    if (d < bast.d) bast = { d, s: fore + t * L };
    fore += L;
  }
  return bast;
}

export type Lank = { id: string; vagnr: string; lan: string; langd: number; trv: number; mitt: P | null; delar: P[][] };

/** Takten längs en rutt (som i steg 0): heta länkar med vägnumret inom korridoren, sträckor och rop på ett varv med taket. */
export function takt(lankar: Lank[], frekvens: Float64Array, linje: P[], vagnr: string, steg: number): { kopplade: number; rop: number; ruttM: number } {
  let ruttM = 0;
  for (let i = 1; i < linje.length; i++) ruttM += avst(linje[i - 1], linje[i]);
  const h: { fran: number; till: number }[] = []; let kopplade = 0;
  lankar.forEach((l, i) => {
    if (!l.mitt || siffror(l.vagnr) !== vagnr) return;
    const x = langsLinjen(l.mitt, linje);
    if (x.d > KORRIDOR_M) return;
    kopplade++;
    if (l.langd > MIN_LANGD_M && frekvens[i] > steg) h.push({ fran: x.s - l.langd / 2, till: x.s + l.langd / 2 });
  });
  h.sort((a, b) => a.fran - b.fran);
  const str: { fran: number; till: number }[] = [];
  for (const x of h) { const sist = str[str.length - 1]; if (sist && x.fran - sist.till <= ZON_M) sist.till = Math.max(sist.till, x.till); else str.push({ ...x }); }
  let rop = 0, senast = -Infinity;
  for (const x of str) if (x.fran - senast >= TAK_M) { rop++; senast = x.fran; }
  return { kopplade, rop, ruttM };
}

export function rutter(): Record<string, [number, number][]> {
  const src = readFileSync("supabase/functions/skuggmotor/main.ts", "utf8");
  const start = src.indexOf("const ROUTES: Record<string, [number, number][]> = {");
  const slut = src.indexOf("\n};", start);
  if (start < 0 || slut < 0) throw new Error("ROUTES hittades inte i skuggmotor/main.ts");
  return new Function(`return ${src.slice(src.indexOf("{", start), slut + 2)}`)();
}

// ── solen och klockan ──
const dagnr = (y: number, m: number, d: number) => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;

/** Solens upp- och nedgång i minuter UTC från datumets midnatt (NOAA:s formler), eller null när solen inte går upp eller ned. */
export function sol(lat: number, lon: number, y: number, m: number, d: number): { upp: number; ned: number } | null {
  const g = 2 * Math.PI / 365 * (dagnr(y, m, d) - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dek = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const φ = lat * Math.PI / 180;
  const cosH = Math.cos(90.833 * Math.PI / 180) / (Math.cos(φ) * Math.cos(dek)) - Math.tan(φ) * Math.tan(dek);
  if (cosH > 1 || cosH < -1) return null;
  const H = Math.acos(cosH) * 180 / Math.PI;
  return { upp: 720 - 4 * (lon + H) - eq, ned: 720 - 4 * (lon - H) - eq };
}

/** Svensk tid före UTC i minuter: sommartid från sista söndagen i mars 02.00 till sista söndagen i oktober 03.00, lokal tid. */
export function svenskForskjutning(y: number, m: number, d: number, minut: number): number {
  const sistaSondag = (man: number) => { const sista = new Date(Date.UTC(y, man, 0)); return sista.getUTCDate() - sista.getUTCDay(); };
  const nu = m * 1e6 + d * 1e4 + minut;
  return nu >= 3 * 1e6 + sistaSondag(3) * 1e4 + 120 && nu < 10 * 1e6 + sistaSondag(10) * 1e4 + 180 ? 120 : 60;
}

/** Facket: närmaste av upp- och nedgång, och halvtimmen från den. Under 200 är uppgång, från 200 nedgång; -1 utan sol. */
export function fack(utcMin: number, s: { upp: number; ned: number } | null): number {
  if (!s) return -1;
  const v = (x: number) => ((x + 720) % 1440 + 1440) % 1440 - 720;
  const u = v(utcMin - s.upp), n = v(utcMin - s.ned);
  return Math.abs(u) <= Math.abs(n) ? Math.floor(u / 30) + 50 : 250 + Math.floor(n / 30);
}
const fackText = (W: Set<number>) => {
  const del = (bas: number, namn: string) => {
    const ix = [...W].filter((k) => k >= bas - 50 && k < bas + 50 && k >= 0).map((k) => k - bas).sort((a, b) => a - b);
    const lopp: string[] = [];
    for (let i = 0; i < ix.length; i++) {
      let j = i; while (j + 1 < ix.length && ix[j + 1] === ix[j] + 1) j++;
      const t = (h: number) => `${h > 0 ? "+" : h < 0 ? "−" : ""}${Math.abs(h).toFixed(1).replace(".", ",")} h`;
      lopp.push(`${t(ix[i] / 2)} till ${t((ix[j] + 1) / 2)}`); i = j;
    }
    return lopp.length ? `${namn} ${lopp.join(" och ")}` : "";
  };
  return [del(50, "uppgången"), del(250, "nedgången")].filter(Boolean).join("; ");
};

/** Hur stor del av tiden varje fack upptar, per plats och dag (5-minuterssteg ett år), vägt med platsernas vikter. */
export function tidPerFack(platser: { lat: number; lon: number; vikt: number }[]): { alla: Map<number, number>; manad: Map<number, number>[] } {
  const alla = new Map<number, number>(), manad = Array.from({ length: 12 }, () => new Map<number, number>());
  const summa = platser.reduce((a, p) => a + p.vikt, 0);
  for (const p of platser) for (let m = 1; m <= 12; m++) {
    const dagar = new Date(Date.UTC(2023, m, 0)).getUTCDate();
    for (let d = 1; d <= dagar; d++) {
      const s = sol(p.lat, p.lon, 2023, m, d);
      for (let t = 0; t < 1440; t += 5) {
        const k = fack(t, s), w = p.vikt / summa / 288;
        alla.set(k, (alla.get(k) ?? 0) + w / 365); manad[m - 1].set(k, (manad[m - 1].get(k) ?? 0) + w / dagar);
      }
    }
  }
  return { alla, manad };
}

/** Fönstret: facken tätast först (olyckor per tid) tills de bär minst hälften av olyckorna. */
export function valjFonster(antal: Map<number, number>, tid: Map<number, number>, andel = 0.5): Set<number> {
  const tot = [...antal.values()].reduce((a, b) => a + b, 0);
  const ordn = [...antal].filter(([k]) => k >= 0 && (tid.get(k) ?? 0) > 0).sort((a, b) => b[1] / tid.get(b[0])! - a[1] / tid.get(a[0])!);
  const W = new Set<number>(); let sum = 0;
  for (const [k, n] of ordn) { if (sum >= andel * tot) break; W.add(k); sum += n; }
  return W;
}

// ── nätet och knytningen ──
export function lasNatet(db: DatabaseSync, lager: string): { lankar: Lank[]; dubbla: number } {
  const geo = db.prepare("select column_name from gpkg_geometry_columns where table_name = ?").get(lager) as any;
  if (!geo) throw new Error(`lagret ${lager} har ingen geometri`);
  const lankar: Lank[] = []; const sedda = new Set<string>(); let dubbla = 0;
  for (const r of db.prepare(`select Vaglank_ID as id, Langd as langd, Olyckor_inom_vaglank as trv, Vagnummer as vagnr, Lansnamn as lan,
      ${cit(geo.column_name)} as geom from ${cit(lager)}`).iterate() as Iterable<any>) {
    const id = String(r.id);
    if (sedda.has(id)) { dubbla++; continue; }
    sedda.add(id);
    const d = r.geom instanceof Uint8Array ? delar(r.geom) : [];
    lankar.push({ id, vagnr: String(r.vagnr ?? ""), lan: String(r.lan ?? ""), langd: Number(r.langd ?? 0), trv: Number(r.trv ?? 0), mitt: mitten(d), delar: d });
  }
  return { lankar, dubbla };
}

/** Rutnät över länkarnas segment; narmast ger länkens index och avståndet, eller [-1, ∞] utanför sökavståndet. */
export function rutnat(lankar: { delar: P[][] }[], cell = 500, sok = SOK_M): (p: P) => [number, number] {
  const x1: number[] = [], y1: number[] = [], x2: number[] = [], y2: number[] = [], lk: number[] = [];
  const celler = new Map<number, number[]>();
  const nyckel = (cx: number, cy: number) => cx * 100000 + cy;
  lankar.forEach((l, li) => { for (const del of l.delar) for (let i = 1; i < del.length; i++) {
    const a = del[i - 1], b = del[i], si = lk.length;
    x1.push(a[0]); y1.push(a[1]); x2.push(b[0]); y2.push(b[1]); lk.push(li);
    for (let cx = Math.floor((Math.min(a[0], b[0]) - sok) / cell); cx <= Math.floor((Math.max(a[0], b[0]) + sok) / cell); cx++)
      for (let cy = Math.floor((Math.min(a[1], b[1]) - sok) / cell); cy <= Math.floor((Math.max(a[1], b[1]) + sok) / cell); cy++) {
        const k = nyckel(cx, cy); const v = celler.get(k); if (v) v.push(si); else celler.set(k, [si]);
      }
  } });
  return (p: P) => {
    const v = celler.get(nyckel(Math.floor(p[0] / cell), Math.floor(p[1] / cell)));
    let bast = Infinity, bl = -1;
    if (v) for (const si of v) {
      const dx = x2[si] - x1[si], dy = y2[si] - y1[si], L2 = dx * dx + dy * dy;
      const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - x1[si]) * dx + (p[1] - y1[si]) * dy) / L2)) : 0;
      const d = Math.hypot(p[0] - x1[si] - t * dx, p[1] - y1[si] - t * dy);
      if (d < bast) { bast = d; bl = lk[si]; }
    }
    return bast <= sok ? [bl, bast] : [-1, Infinity];
  };
}

export type Olycka = { ar: number; man: number; lan: string; art: number; lank: number; d: number; fack: number; minut: number };

/** Lyftet: andelen av provårets olyckor på de heta länkarna, delad med de hetas andel av nätets längd. */
export function lyft(heta: boolean[], langd: number[], provar: Int32Array): { andelOl: number; andelKm: number; lyft: number } {
  let hk = 0, km = 0, ho = 0, ol = 0;
  for (let i = 0; i < langd.length; i++) { km += langd[i]; ol += provar[i]; if (heta[i]) { hk += langd[i]; ho += provar[i]; } }
  const andelOl = ol > 0 ? ho / ol : 0, andelKm = km > 0 ? hk / km : 0;
  return { andelOl, andelKm, lyft: andelKm > 0 ? andelOl / andelKm : 0 };
}

/** Underlaget (punkt 1 och 2): nätet och olyckorna knutna till närmaste länk. Delas med omläsningen med trafikflödet (DECISIONS #1130). */
export function lasUnderlaget(gpkg: string, lager: string, mapp: string) {
  const db = new DatabaseSync(gpkg, { readOnly: true });
  const { lankar, dubbla } = lasNatet(db, lager);
  const narmast = rutnat(lankar);

  // (1) underlaget
  const ol: Olycka[] = []; const sedda = new Set<string>();
  const n = { rader: 0, vag: 0, art: 0, utanKoord: 0, flerDjur: 0, annatAr: 0 }; const klock = new Map<string, number>();
  const lanSum = new Map<string, { lat: number; lon: number; n: number }>();
  for (let ar = FORSTA; ar <= PROVAR[PROVAR.length - 1]; ar++) {
    const text = new TextDecoder("windows-1252").decode(readFileSync(`${mapp}/nvr_radata_${ar}.csv`));
    const rader = text.split(/\r?\n/); const huvud = rader[0].split(";").map((h) => h.trim());
    const kol = (namn: string) => { const i = huvud.indexOf(namn); if (i < 0) throw new Error(`kolumnen ${namn} saknas i ${ar}`); return i; };
    const [iO, iT, iD, iL, iV, iLat, iLon] = ["OlycksID", "Typ av olycka", "Datum", "Län", "Viltslag", "Lat WGS84", "Long WGS84"].map(kol);
    for (let r = 1; r < rader.length; r++) {
      if (!rader[r]) continue;
      const f = rader[r].split(";"); n.rader++;
      if (f[iT] !== "Väg") continue; n.vag++;
      const art = ARTER.indexOf(f[iV]); if (art < 0) continue; n.art++;
      const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/.exec(f[iD]);
      if (!m || Math.abs(Number(m[1]) - ar) > 1) throw new Error(`oväntat datum i ${ar}: ${f[iD]}`);
      const y = Number(m[1]);                                        // årsfilen bär också nästa års första minut: året tas ur datumet
      if (y !== ar) n.annatAr++;
      if (y < FORSTA || y > PROVAR[PROVAR.length - 1]) continue;
      const nyckel = `${y}:${f[iO]}`; if (sedda.has(nyckel)) { n.flerDjur++; continue; } sedda.add(nyckel);
      const lat = Number(f[iLat].replace(",", ".")), lon = Number(f[iLon].replace(",", "."));
      if (!(lat > 55 && lat < 69.2 && lon > 10.5 && lon < 24.3)) { n.utanKoord++; continue; }
      const man = Number(m[2]), dag = Number(m[3]), minut = Number(m[4]) * 60 + Number(m[5]);
      klock.set(`${m[4]}.${m[5]}`, (klock.get(`${m[4]}.${m[5]}`) ?? 0) + 1);
      const [lank, d] = narmast(sweref99tm(lon, lat));
      const k = fack(minut - svenskForskjutning(y, man, dag, minut), sol(lat, lon, y, man, dag));
      ol.push({ ar: y, man, lan: f[iL], art, lank, d, fack: k, minut });
      const s = lanSum.get(f[iL]) ?? { lat: 0, lon: 0, n: 0 }; s.lat += lat; s.lon += lon; s.n++; lanSum.set(f[iL], s);
    }
  }
  return { lankar, dubbla, ol, n, klock, lanSum };
}

function kor(gpkg: string, lager: string, mapp: string): number {
  const { lankar, dubbla, ol, n, klock, lanSum } = lasUnderlaget(gpkg, lager, mapp);
  const km = lankar.reduce((a, l) => a + l.langd, 0) / 1000;
  rad(`(2) nätet: ${lankar.length} länkar, ${Math.round(km)} km; ${dubbla} rader med ett id som redan var läst är inte räknade`);
  rad(`(1) underlaget ${FORSTA}–${PROVAR[PROVAR.length - 1]}: ${n.rader} rader, ${n.vag} på väg, ${n.art} med de fem arterna; ${n.flerDjur} rader är fler djur i en redan räknad olycka eller samma rad i två årsfiler (${n.annatAr} rader bär ett annat år än filens); ${n.utanKoord} olyckor saknar koordinater i Sverige; kvar ${ol.length} olyckor`);
  rad(`    per år: ${Array.from({ length: PROVAR[PROVAR.length - 1] - FORSTA + 1 }, (_, i) => `${FORSTA + i} ${ol.filter((o) => o.ar === FORSTA + i).length}`).join(" · ")}`);
  const inom = (m: number) => ol.filter((o) => o.d <= m).length;
  rad(`    knutna till en länk: inom 50 m ${pct(inom(50), ol.length)}, inom ${KNYT_M} m ${pct(inom(KNYT_M), ol.length)}, inom 250 m ${pct(inom(250), ol.length)}`);
  const AR0 = FORSTA, NAR = PROVAR[PROVAR.length - 1] - FORSTA + 1;
  const perAr = Array.from({ length: NAR }, () => new Int32Array(lankar.length));
  for (const o of ol) if (o.d <= KNYT_M) perAr[o.ar - AR0][o.lank]++;
  const summa = (fran: number, till: number) => { const s = new Int32Array(lankar.length); for (let a = fran; a <= till; a++) for (let i = 0; i < s.length; i++) s[i] += perAr[a - AR0][i]; return s; };

  // (3) avstämningen mot Trafikverkets antal 2020–2024
  const mina = summa(2020, 2024); const perLan = new Map<string, [number, number]>();
  lankar.forEach((l, i) => { const v = perLan.get(l.lan) ?? [0, 0]; v[0] += mina[i]; v[1] += l.trv; perLan.set(l.lan, v); });
  const kvoter = [...perLan].filter(([, v]) => v[1] > 0).map(([lan, v]) => ({ lan, k: v[0] / v[1] })).sort((a, b) => a.k - b.k);
  const mk = median(kvoter.map((x) => x.k)), sm = mina.reduce((a, b) => a + b, 0), st = lankar.reduce((a, l) => a + l.trv, 0);
  let sxy = 0, sxx = 0, syy = 0; const mx = sm / lankar.length, my = st / lankar.length;
  lankar.forEach((l, i) => { sxy += (mina[i] - mx) * (l.trv - my); sxx += (mina[i] - mx) ** 2; syy += (l.trv - my) ** 2; });
  rad(`(3) avstämningen 2020–2024: rådata ger ${sm} olyckor på nätet, Trafikverkets lager ${st} (kvot ${(sm / st).toFixed(2)}); kvoten per län: median ${mk.toFixed(2)}, lägst ${kvoter[0].lan} ${kvoter[0].k.toFixed(2)}, högst ${kvoter[kvoter.length - 1].lan} ${kvoter[kvoter.length - 1].k.toFixed(2)}; samband per länk r = ${(sxy / Math.sqrt(sxx * syy)).toFixed(3)}`);
  if (!(mk >= 0.8 && mk <= 1.25)) { rad(`    STOPP: medianen av kvoten per län ligger utanför 0,8–1,25. Skillnaden reds ut innan något annat läses.`); return 3; }

  // (4) var: lyftet per provår och trappsteg
  const langd = lankar.map((l) => l.langd / 1000);
  const hetaFor = (antal: Int32Array, steg: number) => lankar.map((l, i) => l.langd > MIN_LANGD_M && antal[i] / (l.langd / 1000) / 5 > steg);
  rad(`(4) var: heta länkar valda på de fem åren före provåret (längre än ${MIN_LANGD_M} m), prövade på provårets olyckor`);
  const lyften: number[] = [];
  for (const steg of STEG) for (const y of PROVAR) {
    const heta = hetaFor(summa(y - 5, y - 1), steg), r = lyft(heta, langd, perAr[y - AR0]);
    const alla = ol.filter((o) => o.ar === y).length, hetaOl = Math.round(r.andelOl * perAr[y - AR0].reduce((a, b) => a + b, 0));
    if (steg === 1) lyften.push(r.lyft);
    rad(`    över ${steg}, provår ${y}: ${(100 * r.andelKm).toFixed(1)} % av nätet, ${(100 * r.andelOl).toFixed(1)} % av årets olyckor på nätet (${pct(hetaOl, alla)} av alla årets olyckor), lyft ${r.lyft.toFixed(2)}`);
  }
  const klarar = lyften.filter((v) => v >= LYFT_MIN).length;
  rad(`    (b) på Trafikverkets gräns: lyftet är minst ${LYFT_MIN} i ${klarar} av ${PROVAR.length} provår (${lyften.map((v) => v.toFixed(2)).join(" · ")}); kravet är minst ${AR_MIN}`);
  domrad("vilt-b", klarar >= AR_MIN ? "KLARAR" : "FALLER", `stabiliteten (DECISIONS #1024): lyft minst ${LYFT_MIN} i ${klarar} av ${PROVAR.length} provår, lägst ${Math.min(...lyften).toFixed(2)}, bakåträknat`);

  // värdena: är 00.00 en kod för okänd tid?
  const kl = (s: string) => klock.get(s) ?? 0, hel = [...klock].filter(([k]) => k.endsWith(".00")).reduce((a, [, v]) => a + v, 0);
  const okandTid = kl("00.00") > 2 * Math.max(kl("23.00"), kl("01.00"));
  rad(`    klockslagen: ${pct(hel, ol.length)} står på hel timme; 00.00 har ${kl("00.00")} olyckor mot 23.00 ${kl("23.00")} och 01.00 ${kl("01.00")}${okandTid ? " — 00.00 räknas som okänd tid och tas inte med i tiden" : ""}; vanligast: ${[...klock].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  const medTid = (o: Olycka) => !(okandTid && o.minut === 0);

  // (5) när: fönstret väljs på 2015–2019 och prövas på provåren
  const platser = (urval: Olycka[]) => { const c = new Map<string, number>(); for (const o of urval) c.set(o.lan, (c.get(o.lan) ?? 0) + 1);
    return [...c].map(([lan, vikt]) => { const s = lanSum.get(lan)!; return { lat: s.lat / s.n, lon: s.lon / s.n, vikt }; }); };
  const val = ol.filter((o) => o.ar >= VALAR[0] && o.ar <= VALAR[1] && medTid(o)), prov = ol.filter((o) => o.ar >= PROVAR[0] && medTid(o));
  const rakna = (u: Olycka[]) => { const c = new Map<number, number>(); for (const o of u) c.set(o.fack, (c.get(o.fack) ?? 0) + 1); return c; };
  const W = valjFonster(rakna(val), tidPerFack(platser(val)).alla);
  const tidProv = tidPerFack(platser(prov));
  const iW = (m: Map<number, number>) => [...m].filter(([k]) => W.has(k)).reduce((a, [, v]) => a + v, 0);
  const andelTid = iW(tidProv.alla), andelVal = val.filter((o) => W.has(o.fack)).length / val.length, andelProv = prov.filter((o) => W.has(o.fack)).length / prov.length;
  rad(`(5) när: fönstret valt på ${VALAR[0]}–${VALAR[1]} (${val.length} olyckor): ${fackText(W)}; det bar ${(100 * andelVal).toFixed(1)} % av olyckorna då`);
  rad(`    prövat på ${PROVAR[0]}–${PROVAR[PROVAR.length - 1]} (${prov.length} olyckor): ${(100 * andelProv).toFixed(1)} % av olyckorna inom fönstret, som är öppet ${(100 * andelTid).toFixed(1)} % av årets tid (${(24 * andelTid).toFixed(1)} h per dygn i medel); lyft ${(andelProv / andelTid).toFixed(2)}; utan upp- eller nedgång: ${prov.filter((o) => o.fack < 0).length} olyckor`);
  rad(`    per art: ${ARTER.map((a, i) => { const u = prov.filter((o) => o.art === i); return `${a} ${pct(u.filter((o) => W.has(o.fack)).length, u.length)} av ${u.length}`; }).join(" · ")}`);
  const del = (lan: string) => NORRLAND.includes(lan) ? "Norrland" : SVEALAND.includes(lan) ? "Svealand" : "Götaland";
  rad(`    per landsdel: ${["Götaland", "Svealand", "Norrland"].map((d) => { const u = prov.filter((o) => del(o.lan) === d); return `${d} ${pct(u.filter((o) => W.has(o.fack)).length, u.length)} av ${u.length}`; }).join(" · ")}`);
  rad(`    per månad, andel av olyckorna inom fönstret / fönstret öppet h per dygn / andel av årets olyckor: ${Array.from({ length: 12 }, (_, m) => { const u = prov.filter((o) => o.man === m + 1);
    return `${m + 1}: ${pct(u.filter((o) => W.has(o.fack)).length, u.length)} / ${(24 * iW(tidProv.manad[m])).toFixed(1)} / ${pct(u.length, prov.length)}`; }).join(" · ")}`);

  // (6) var och när ihop
  rad(`(6) var och när ihop: olyckor på het länk inom fönstret, mot de hetas andel av längden gånger fönstrets andel av tiden (${(100 * andelTid).toFixed(1)} %)`);
  for (const steg of STEG) {
    const delar6: string[] = []; const ly: number[] = [];
    for (const y of PROVAR) {
      const heta = hetaFor(summa(y - 5, y - 1), steg), r = lyft(heta, langd, perAr[y - AR0]);
      const u = ol.filter((o) => o.ar === y && o.d <= KNYT_M && medTid(o)), tr = u.filter((o) => heta[o.lank] && W.has(o.fack)).length;
      const l6 = (tr / u.length) / (r.andelKm * andelTid); ly.push(l6);
      delar6.push(`${y} ${pct(tr, u.length)}, lyft ${l6.toFixed(1)}`);
    }
    rad(`    över ${steg}: ${delar6.join(" · ")} · median ${median(ly).toFixed(1)}`);
  }

  // (7) takten längs skuggrutterna, sträckorna valda på 2021–2025
  const sista = summa(2021, 2025), frekvens = Float64Array.from(lankar.map((l, i) => l.langd > 0 ? sista[i] / (l.langd / 1000) / 5 : 0));
  const R = rutter();
  rad(`(7) takten längs skuggrutterna, sträckorna valda på 2021–2025 (korridor ${KORRIDOR_M / 1000} km, zon ${ZON_M} m, tak ett rop per ${(TAK_M / 1000).toFixed(1)} km), före tidsfönstret:`);
  for (const steg of STEG) {
    const per: { namn: string; v: number }[] = [];
    for (const [namn, wgs] of Object.entries(R)) {
      const t = takt(lankar, frekvens, wgs.map(([lon, lat]) => sweref99tm(lon, lat)), siffror(namn), steg);
      if (t.kopplade) per.push({ namn, v: t.rop / (t.ruttM / 40000) });
    }
    per.sort((a, b) => b.v - a.v);
    rad(`    över ${steg}: ${per.length} rutter · rop per 40 km: median ${median(per.map((x) => x.v)).toFixed(2)}, högst ${per[0].namn} ${per[0].v.toFixed(2)}, lägst ${per[per.length - 1].namn} ${per[per.length - 1].v.toFixed(2)} · rutter över 1: ${per.filter((x) => x.v > 1).length}`);
  }
  return 0;
}

function sjalvtest(): number {
  let fel = 0;
  const ok = (v: boolean, vad: string) => { if (!v) { fel++; console.error(`✗ ${vad}`); } };
  const sth = sol(59.33, 18.07, 2024, 3, 20)!;                       // Stockholm vid vårdagjämningen: upp 05.51 och ned 18.03 svensk tid
  ok(Math.abs(sth.upp - (4 * 60 + 51)) <= 6 && Math.abs(sth.ned - (17 * 60 + 3)) <= 6, `solen i Stockholm 20/3: ${sth.upp.toFixed(0)} och ${sth.ned.toFixed(0)}`);
  ok(sol(67.86, 20.23, 2024, 6, 21) === null && sol(67.86, 20.23, 2024, 12, 21) === null, "Kiruna vid solstånden har ingen upp- eller nedgång");
  ok(svenskForskjutning(2024, 3, 30, 720) === 60 && svenskForskjutning(2024, 3, 31, 210) === 120 && svenskForskjutning(2024, 10, 27, 90) === 120
    && svenskForskjutning(2024, 10, 27, 720) === 60 && svenskForskjutning(2024, 7, 1, 0) === 120, "sommartiden byter sista söndagen i mars och oktober");
  const s = { upp: 300, ned: 1000 };
  ok(fack(300, s) === 50 && fack(299, s) === 49 && fack(1000, s) === 250 && fack(1045, s) === 251 && fack(0, null) === -1, "facken: uppgång från 50, nedgång från 250");
  ok(fack(1300, s) === 250 + 10 && fack(100, s) === 50 - 7, "facket följer den närmaste av upp- och nedgång, även över midnatt");
  const W = valjFonster(new Map([[50, 10], [250, 60], [251, 20], [60, 10]]), new Map([[50, 1], [250, 1], [251, 1], [60, 5]]));
  ok(W.size === 1 && W.has(250), "fönstret tar det tätaste facket först och slutar vid hälften");
  ok(fackText(new Set([249, 250, 251, 49])) === "uppgången −0,5 h till 0,0 h; nedgången −0,5 h till +1,0 h", `fönstrets text: ${fackText(new Set([249, 250, 251, 49]))}`);
  const tp = tidPerFack([{ lat: 59, lon: 15, vikt: 1 }]);
  ok(Math.abs([...tp.alla.values()].reduce((a, b) => a + b, 0) - 1) < 1e-9 && Math.abs([...tp.manad[5].values()].reduce((a, b) => a + b, 0) - 1) < 1e-9, "tiden per fack summerar till ett");
  const L = (id: string, x: number, langd: number): Lank => ({ id, vagnr: "E4", lan: "X", langd, trv: 0, mitt: [x + langd / 2, 0], delar: [[[x, 0], [x + langd, 0]]] });
  const lankar = [L("a", 0, 1000), L("b", 1000, 1000), L("c", 5000, 200)];
  const nar = rutnat(lankar);
  ok(nar([500, 60])[0] === 0 && Math.abs(nar([500, 60])[1] - 60) < 1e-9 && nar([1500, -240])[0] === 1 && nar([500, 260])[0] === -1, "olyckan knyts till närmaste länk inom sökavståndet");
  const r = lyft([true, false, false], [1, 1, 0.2], Int32Array.from([6, 2, 2]));
  ok(Math.abs(r.andelOl - 0.6) < 1e-9 && Math.abs(r.andelKm - 1 / 2.2) < 1e-9 && Math.abs(r.lyft - 1.32) < 1e-9, "lyftet är andelen olyckor delad med andelen längd");
  const t = takt(lankar, Float64Array.from([2, 0, 9]), [[0, 0], [20000, 0]], "4", 1);
  ok(t.kopplade === 3 && t.rop === 1 && t.ruttM === 20000, "takten räknar heta länkar längre än 250 m som sträckor och rop");
  console.log(fel ? `✗ ${fel} fel` : "✓ viltbacktestets självtest: solen, sommartiden, facken, fönstret, knytningen, lyftet och takten");
  return fel ? 1 : 0;
}

if (/vilt-backtest-2026-12-02\.ts$/.test(process.argv[1] ?? "")) {  // bara när filen körs själv: omläsningen (#1130) importerar funktionerna
  const a = process.argv.slice(2);
  process.exit(a[0] === "sjalvtest" ? sjalvtest() : a[0] === "kor" && a.length === 4 ? kor(a[1], a[2], a[3])
    : (console.error("använd: sjalvtest | kor <fil.gpkg> <lager> <mapp med nvr_radata_<år>.csv>"), 2));
}
