// RIMFROSTDIAGNOSEN — läsknappen (DECISIONS #1063, där står förregistreringen; kort #710, körlistan C20). Bengt 5/12, för sig och
// Axel: "jag och axel är överens du kan göra 2,1,3, 4". Byggd 12/12 på Bengts ord: "Ja, bygg den".
//
// Frågan: är stationernas rimfrosttimmar farligare än andra kalla, torra timmar? Olycksfacits klass TROLIG, rimfrost bygger på
// stationens villkor (yta högst 0 °C och under daggpunkten), som föll i R-B (#993). Läsningen är en diagnos: ingen regel, ingen röst
// och ingen redovisning ändras av den.
//
// Stationernas rader (punkt 2): weather_observations ur arkivets dygnsfiler i hinken för de exporterade dygnen och annars ur driften,
// glesade till den sista raden per station och halvtimme. Halvtimmarna räknas från UTC som i gallringen (sql/044), som lämnar just den
// raden, så gallrade och ogallrade dygn ger samma rad. Ytan läses med olycksfacits vakter (sql/139): radvakten (givarvakten #75 och
// #234) och karantänen som mätningarna läser den (publish/snapshot-core.ts karantanSql): tre brott mot #75 de sju dygnen före raden,
// räknade på alla rader eftersom gallringen sparar brotten, eller ett UTC-dygn i givarfel_dygn. En rad som inte klarar vakterna har
// ingen yta.
// Halvtimmens klass (punkt 3), i den här ordningen:
//   Fukt           yta högst 0 °C och fukt (regn, snö eller ett nederbördsord som inte är no eller Dry, som olycksfacits fukt_efter)
//   Rimfrost       yta högst 0 °C, ingen fukt, ytan under daggpunkten
//   Kall och torr  yta högst 0 °C, ingen fukt, ytan på eller över daggpunkten
//   Varm           yta över 0 °C
//   okänd          ingen yta, eller kall utan fukt och utan daggpunkt; räknas inte
// Mått 1 (punkt 4): varje väglagssträcka får den närmaste stationen i vat_stationspar (högst 15 km, sql/151) som har minst en godkänd
// rad med yta i perioden. Sträckans timme har stationens klass: fukt om någon av timmens halvtimmar är fukt, annars rimfrost, annars
// kall och torr, annars varm. Trafiken är fordonskilometer ur ÅDT, natt och dag för sig (#972 punkt 3 och tillägg a). Facit är
// singelolyckorna utan dubbletter inom 100 m från sträckan, i sträckans klass i timmen då olyckan började. Utfallet är olyckor per
// miljon fordonskilometer med exakt 95 %-intervall, och kvoten rimfrost mot kall och torr (och mot varm) med exakt villkorat
// binomialintervall.
// Mått 2 (punkt 5): stationernas halvtimmar med friktion (surface_grip 0–1). Halt är friktion under 0,30 (#540). Andelen hala i
// rimfrost och i kall och torr, med antal halvtimmar, antal stationer och exakt 95 %-intervall.
// Bredvid (punkt 6): (a) rimfrosten efter nederbörd (stationen hade fukt någon halvtimme de 12 timmarna före) och utan, i båda måtten;
// (b) i mått 1 rimfrosten efter om sträckan hade Våt bland Trafikverkets följeord vid timmens början; (c) hur många av olyckorna i
// rimfrost som olycksfacit självt klassade TROLIG, rimfrost, och hur många något lager varnade för.
// Domslutet (punkt 7) skrivs sist. Bengt och Axel avgör följden.
//
// UPPFÖLJNINGEN (DECISIONS #1183, kort #727, körlistan C29). Diagnosen lästes 24/12 med domslutet BLANDAT (#1182), och Bengt 24/12:
// "vi gör 1-4 men uppföljningen får tätare läsning med första avläsning 15 januari". Samma räkning på nya dagar från 25/12 00.00 svensk
// tid, med två skillnader: huvudjämförelsen är rimfrost efter nederbörd mot kall och torr, och mått 2 räknas per station och natt (12.00
// till 12.00 svensk tid), eftersom halvtimmarna en natt vid samma station inte är oberoende. Sex läsningar (LASDAGAR), var och en på
// dagarna till läsdagens 00.00 svensk tid. De fem första är mellanläsningar som bara dömer till överrisk, och bara på 99,9 %
// (Haybittle–Peto), så att fler läsningar inte ger fler chanser till en falsk dom; slutläsningen 1/4 dömer på 95 %.
//
// Tre perioder:
//   las   förregistreringens, 6/11 00.00 till 21/12 24.00 svensk tid. Skriptet vägrar läsa den innan perioden är slut (punkt 9).
//   prov  24/10–5/11, före perioden: knappens generalrepetition mot driften och hinken. Skriver bara antal, inga olyckor per klass,
//         andelar, kvoter eller domslut, så att ingenting visar riktningen före läsningen.
//   uppfoljning  uppföljningens senaste läsdag som har kommit; vägrar före 15/1 2027.
// Skriptet skriver ingenting i databasen. Loggen är publik (#498): bara antal och summor per klass.
//
// Run (i Actions, rimfrostdiagnosen.yml):
//   DATABASE_URL=… FN=… KEY=… node --experimental-strip-types scripts/matningar/rimfrostdiagnosen-2026-12-22.ts --period prov
// Självprovet utan databas och utan nät: --rimfrostprov. Inte --sjalvprov, --sjalvtest eller --lasarprov: de namnen kör de
// importerade filernas egna prov.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { GIVARFEL_GAP_C, GIVARFEL_LUFT_MIN_C, KARANTAN_BROTT, KARANTAN_DYGN } from "../../publish/snapshot-core.ts";
import { GRIP_HAL, HT, dygnStart, svensk } from "../kvalitetstavlan.ts";
import { OLYCKA_KM, arNatt, fordonskmTimme, nattAndel, poissonIntervall } from "./stationssno-kandidaten-2026-11-30.ts";
import { binomIntervall, kvot, type Summa } from "./vat-v8-kontroll-2026-12-22.ts";

const H = 3_600_000, DYGN = 86_400_000;
export const FORE_MS = 12 * H;          // punkt 6 (a): fukt någon halvtimme de 12 timmarna före
export const MINST_RIMFROST = 10;       // punkt 7: färre singelolyckor i rimfrost är OAVGJORT
export const KLASSER = ["Fukt", "Rimfrost", "Kall och torr", "Varm"] as const;   // punkt 3 och 4: också timmens ordning
export type Klass = (typeof KLASSER)[number];
export const DELAR = ["Rimfrost efter nederbörd", "Rimfrost utan nederbörd på 12 h", "Rimfrost med Våt", "Rimfrost utan Våt",
  "Rimfrost, väglaget okänt"] as const;
export type Del = (typeof DELAR)[number];

export type Period = { fran: number; till: number; namn: string; tal: boolean };
export const PERIODER: Record<string, Period> = {
  las: { fran: Date.parse("2026-11-05T23:00:00Z"), till: Date.parse("2026-12-21T23:00:00Z"), tal: true,
         namn: "förregistreringens period (DECISIONS #1063 punkt 1)" },
  prov: { fran: Date.parse("2026-10-23T22:00:00Z"), till: Date.parse("2026-11-05T23:00:00Z"), tal: false,
          namn: "generalrepetitionen före perioden, bara antal" },
};
/** Punkt 1 och 9: förregistreringens period läses inte förrän den är slut. */
export const sparrad = (p: Period, nu: number): boolean => p.tal && nu < p.till;

// Uppföljningen (DECISIONS #1183): nya dagar från 25/12, sex läsdagar, och mellanläsningarnas nivå.
export const UPP_FRAN = "2026-12-25";
export const LASDAGAR = ["2027-01-15", "2027-02-01", "2027-02-15", "2027-03-01", "2027-03-15", "2027-04-01"] as const;
export const ALFA_MELLAN = 0.001;
export type Uppfoljning = Period & { lasdag: string; nr: number; slut: boolean };
/** Den senaste läsdagen som har kommit, på svensk dag; perioden slutar vid läsdagens 00.00 svensk tid. null före den första. */
export function uppfoljningen(nu: number): Uppfoljning | null {
  const i = LASDAGAR.filter((d) => d <= svensk(nu).dag).length - 1;
  if (i < 0) return null;
  return { fran: dygnStart(UPP_FRAN), till: dygnStart(LASDAGAR[i]), tal: true, lasdag: LASDAGAR[i], nr: i + 1, slut: i === LASDAGAR.length - 1,
           namn: `uppföljningens läsning ${i + 1} av ${LASDAGAR.length} (DECISIONS #1183), läsdagen ${LASDAGAR[i]}` };
}

// ── Raderna och vakterna ──────────────────────────────────────────────────────────────────────────────────────────────────────
export type Rad = { st: string; t: number; yta: number | null; luft: number | null; dagg: number | null; fukt: boolean; grip: number | null };
const tal = (x: unknown): number | null => (x == null ? null : Number(x));
const sann = (x: unknown): boolean => x === true || x === "t";

/** Punkt 3: fukt som olycksfacits fukt_efter (sql/139): regn, snö, eller ett nederbördsord som inte är no eller dry. */
export const arFukt = (rain: unknown, snow: unknown, ord: unknown): boolean =>
  sann(rain) || sann(snow) || (ord != null && !["no", "dry"].includes(String(ord).toLowerCase()));

export const tillRad = (st: unknown, t: unknown, yta: unknown, luft: unknown, dagg: unknown, rain: unknown, snow: unknown,
  ord: unknown, grip: unknown): Rad =>
  ({ st: String(st), t: typeof t === "number" ? t : Date.parse(String(t)), yta: tal(yta), luft: tal(luft), dagg: tal(dagg),
     fukt: arFukt(rain, snow, ord), grip: tal(grip) });

/** Olycksfacits radvakt (sql/139): ytan finns, givarvakten #75 och radvakten #234 (talen ur snapshot-core). */
export function radvakt(yta: number | null, luft: number | null): boolean {
  if (yta == null) return false;
  if (luft == null) return true;
  return yta >= luft - 12 && (luft < GIVARFEL_LUFT_MIN_C || luft - yta < GIVARFEL_GAP_C);
}
/** Ett brott mot #75, som karantänen räknar det (snapshot-core brottSql). */
export const arBrott = (yta: number | null, luft: number | null): boolean => yta != null && luft != null && yta < luft - 12;

/** Punkt 3: halvtimmens klass ur en yta som klarat vakterna; null är okänd. */
export function klassa(yta: number, dagg: number | null, fukt: boolean): Klass | null {
  if (yta > 0) return "Varm";
  if (fukt) return "Fukt";
  if (dagg == null) return null;
  return yta < dagg ? "Rimfrost" : "Kall och torr";
}

/** Första index i en sorterad lista vars värde är minst x, eller över x med `over`. */
export function index(l: number[], x: number, over = false): number {
  let lo = 0, hi = l.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (over ? l[m] > x : l[m] >= x) hi = m; else lo = m + 1; }
  return lo;
}

export type Station = { rader: Map<number, Rad>; brott: number[] };
export type Stationer = Map<string, Station>;
/** Punkt 2: den sista raden per station och halvtimme; brotten mot #75 sparas alla, för karantänen. */
export function samla(st: Stationer, r: Rad): void {
  let s = st.get(r.st); if (!s) st.set(r.st, (s = { rader: new Map(), brott: [] }));
  const b = Math.floor(r.t / HT), f = s.rader.get(b);
  if (!f || r.t >= f.t) s.rader.set(b, r);
  if (arBrott(r.yta, r.luft)) s.brott.push(r.t);
}

/** En halvtimme efter vakterna: godkänd när ytan klarar radvakten och stationen inte är i karantän. */
export type Halv = { godk: boolean; k: Klass | null; grip: number | null };
/** Per station: halvtimmarna (absolut index, `floor(t / HT)`) och början på varje halvtimme med fukt, sorterade. */
export type Klassade = Map<string, { halv: Map<number, Halv>; fukt: number[] }>;

export function klassaStationer(st: Stationer, givarfel: Set<string>): Klassade {
  const ut: Klassade = new Map();
  for (const [id, s] of st) {
    const brott = [...s.brott].sort((a, b) => a - b), halv = new Map<number, Halv>(), fukt: number[] = [];
    for (const [b, r] of s.rader) {
      const iKarantan = index(brott, r.t, true) - index(brott, r.t - KARANTAN_DYGN * DYGN, true) >= KARANTAN_BROTT
        || givarfel.has(`${id}|${new Date(r.t).toISOString().slice(0, 10)}`);
      const godk = radvakt(r.yta, r.luft) && !iKarantan;
      halv.set(b, { godk, k: godk ? klassa(r.yta as number, r.dagg, r.fukt) : null,
                    grip: r.grip != null && r.grip >= 0 && r.grip <= 1 ? r.grip : null });
      if (r.fukt) fukt.push(b * HT);
    }
    ut.set(id, { halv, fukt: fukt.sort((a, b) => a - b) });
  }
  return ut;
}

/** Punkt 4: timmens klass ur dess två halvtimmar, i ordningen fukt, rimfrost, kall och torr, varm; undefined när ingen är klassad. */
export function timKlass(halv: Map<number, Halv> | undefined, T: number): Klass | undefined {
  const b = Math.floor(T / HT), k = [halv?.get(b)?.k, halv?.get(b + 1)?.k];
  return KLASSER.find((x) => k.includes(x));
}
/** Punkt 6 (a): hade stationen fukt någon halvtimme som började under de 12 timmarna före t, [t − 12 h, t)? */
export function efterNederbord(fukt: number[], t: number): boolean {
  const i = index(fukt, t - FORE_MS); return i < fukt.length && fukt[i] < t;
}
/** Värdet vid t: den sista raden vid eller före t. Raderna är sorterade (som vaglagVid i V8-läsaren). */
export function vid<T>(iv: { fr: number; v: T }[] | undefined, t: number): T | undefined {
  if (!iv) return undefined;
  let lo = 0, hi = iv.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (iv[m].fr > t) hi = m; else lo = m + 1; }
  return lo ? iv[lo - 1].v : undefined;
}

// ── Måtten ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Stracka = { id: string; adt: number; natt: number; km: number; station: string };
export type Olycka = { seg: string; t: number; troligRimfrost: boolean; varnade: boolean };
export type Matt1 = { s: Record<Klass | Del, Summa>; trolig: number; varnade: number; utanStracka: number; utanKlass: number };
const nySumma = (): Summa => ({ sh: 0, fkm: 0, n: 0 });

export function matt1(x: { fran: number; till: number; strackor: Stracka[]; klassade: Klassade;
  vat: Map<string, { fr: number; v: boolean }[]>; olyckor: Olycka[] }): Matt1 {
  const s = Object.fromEntries([...KLASSER, ...DELAR].map((k) => [k, nySumma()])) as Record<Klass | Del, Summa>;
  const delar = (st: { fukt: number[] }, seg: string, T: number): Del[] => {
    const v = vid(x.vat.get(seg), T);
    return [efterNederbord(st.fukt, T) ? "Rimfrost efter nederbörd" : "Rimfrost utan nederbörd på 12 h",
            v === undefined ? "Rimfrost, väglaget okänt" : v ? "Rimfrost med Våt" : "Rimfrost utan Våt"];
  };
  for (const g of x.strackor) {
    const st = x.klassade.get(g.station);
    for (let T = x.fran; T < x.till; T += H) {
      const k = timKlass(st?.halv, T); if (!k) continue;
      const fkm = fordonskmTimme(g.adt, g.natt, g.km, arNatt(T));
      for (const d of [k, ...(k === "Rimfrost" && st ? delar(st, g.id, T) : [])]) { s[d].sh++; s[d].fkm += fkm; }
    }
  }
  const ut: Matt1 = { s, trolig: 0, varnade: 0, utanStracka: 0, utanKlass: 0 }, idx = new Map(x.strackor.map((g) => [g.id, g]));
  for (const o of x.olyckor) {
    const g = idx.get(o.seg), T = Math.floor(o.t / H) * H;
    if (!g || T < x.fran || T >= x.till) { ut.utanStracka++; continue; }
    const st = x.klassade.get(g.station), k = timKlass(st?.halv, T);
    if (!k) { ut.utanKlass++; continue; }
    for (const d of [k, ...(k === "Rimfrost" && st ? delar(st, g.id, T) : [])]) s[d].n++;
    if (k === "Rimfrost") { if (o.troligRimfrost) ut.trolig++; if (o.varnade) ut.varnade++; }
  }
  return ut;
}

export type Andel = { n: number; hala: number; stationer: number };
export const MATT2 = ["Rimfrost", "Kall och torr", "Rimfrost efter nederbörd", "Rimfrost utan nederbörd på 12 h"] as const;
export type Matt2 = Record<(typeof MATT2)[number], Andel>;
/** Punkt 5 och 6 (a): de godkända halvtimmarna med friktion i rimfrost och i kall och torr; halt är friktion under 0,30. */
export function matt2(klassade: Klassade, fran: number, till: number): Matt2 {
  const ut = Object.fromEntries(MATT2.map((k) => [k, { n: 0, hala: 0, stationer: 0 }])) as Matt2;
  for (const { halv, fukt } of klassade.values()) {
    const med = new Set<string>();
    for (const [b, h] of halv) {
      for (const k of matt2Nycklar(h, fukt, b * HT, fran, till)) { ut[k].n++; if (h.grip! < GRIP_HAL) ut[k].hala++; med.add(k); }
    }
    for (const k of med) ut[k as keyof Matt2].stationer++;
  }
  return ut;
}
/** Klasserna en halvtimme räknas i, i mått 2: ingen utanför perioden, utan godkänd yta, utan friktion eller utanför de två klasserna. */
function matt2Nycklar(h: Halv, fukt: number[], t: number, fran: number, till: number): (keyof Matt2)[] {
  if (t < fran || t >= till || !h.godk || h.grip == null || (h.k !== "Rimfrost" && h.k !== "Kall och torr")) return [];
  return h.k === "Rimfrost" ? ["Rimfrost", efterNederbord(fukt, t) ? "Rimfrost efter nederbörd" : "Rimfrost utan nederbörd på 12 h"] : [h.k];
}
/** Uppföljningens natt (DECISIONS #1183): från 12.00 till 12.00 svensk tid, uppkallad efter dagen den börjar. */
export const nattAv = (t: number): string => svensk(t - 12 * H).dag;
/** Uppföljningens mått 2: stationens natt i stället för halvtimmen. En natt är med i en klass när någon godkänd halvtimme med friktion
 *  har klassen, och hal när någon av dem har friktion under 0,30. */
export function matt2Natt(klassade: Klassade, fran: number, till: number): Matt2 {
  const ut = Object.fromEntries(MATT2.map((k) => [k, { n: 0, hala: 0, stationer: 0 }])) as Matt2;
  for (const { halv, fukt } of klassade.values()) {
    const natter = new Map<string, { k: keyof Matt2; hal: boolean }>();
    for (const [b, h] of halv) for (const k of matt2Nycklar(h, fukt, b * HT, fran, till)) {
      const id = `${k}|${nattAv(b * HT)}`, x = natter.get(id) ?? { k, hal: false };
      x.hal ||= h.grip! < GRIP_HAL; natter.set(id, x);
    }
    const med = new Set<keyof Matt2>();
    for (const { k, hal } of natter.values()) { ut[k].n++; if (hal) ut[k].hala++; med.add(k); }
    for (const k of med) ut[k].stationer++;
  }
  return ut;
}

/** Punkt 7. Mått 1 pekar på överrisk när kvotens nedre 95 %-gräns ligger över 1, mått 2 när andelen hala är högre i rimfrost och
 *  intervallen inte överlappar. */
export function domslut(m1: Matt1, m2: Matt2): { utfall: string; text: string } {
  const rim = m1.s.Rimfrost;
  if (rim.n < MINST_RIMFROST) return { utfall: "OAVGJORT", text: `${rim.n} singelolyckor i rimfrost, färre än ${MINST_RIMFROST}. En ny läsning sätts.` };
  const k = kvot(rim, m1.s["Kall och torr"]), p1 = k !== null && k.nedre > 1;
  const r = m2.Rimfrost, kt = m2["Kall och torr"];
  const p2 = r.n > 0 && kt.n > 0 && r.hala / r.n > kt.hala / kt.n && binomIntervall(r.hala, r.n)[0] > binomIntervall(kt.hala, kt.n)[1];
  const om = `mått 1 ${p1 ? "pekar" : "pekar inte"} på överrisk, mått 2 ${p2 ? "pekar" : "pekar inte"} på överrisk`;
  if (p1 && p2) return { utfall: "ÖVERRISK", text: `Båda måtten pekar på överrisk. Claude föreslår en förregistrering av en regel på nya dagar, som ingen har läst.` };
  if (!p1 && !p2) return { utfall: "INGEN BELAGD ÖVERRISK", text: `Inget av måtten pekar på överrisk. Claude föreslår att klassen redovisas för sig på sidan Olyckor och i veckans ärende, utanför andelen varnade halkolyckor.` };
  return { utfall: "BLANDAT", text: `Måtten pekar åt olika håll (${om}). Inget föreslås.` };
}

/** Uppföljningens dom (DECISIONS #1183). Rimfrost efter nederbörd mot kall och torr: mått 1 pekar på överrisk när kvotens nedre gräns
 *  ligger över 1, mått 2 (per natt) när andelen hala nätter är högre och intervallen inte överlappar. En mellanläsning dömer bara till
 *  överrisk, och bara på 99,9 %; slutläsningen dömer på 95 %. */
export function domslutUpp(m1: Matt1, m2: Matt2, slut: boolean): { utfall: string; text: string } {
  const g = m1.s["Rimfrost efter nederbörd"], alfa = slut ? 0.05 : ALFA_MELLAN, niva = slut ? "95 %" : "99,9 %";
  if (g.n < MINST_RIMFROST) return slut
    ? { utfall: "OAVGJORT", text: `${g.n} singelolyckor i rimfrost efter nederbörd, färre än ${MINST_RIMFROST}. Bengt och Axel avgör om uppföljningen går vidare.` }
    : { utfall: "MELLANLÄSNING", text: `${g.n} singelolyckor i rimfrost efter nederbörd, färre än ${MINST_RIMFROST}: ingen dom. Nästa läsning står.` };
  const k = kvot(g, m1.s["Kall och torr"], alfa), p1 = k !== null && k.nedre > 1;
  const r = m2["Rimfrost efter nederbörd"], kt = m2["Kall och torr"];
  const p2 = r.n > 0 && kt.n > 0 && r.hala / r.n > kt.hala / kt.n && binomIntervall(r.hala, r.n, alfa)[0] > binomIntervall(kt.hala, kt.n, alfa)[1];
  const om = `mått 1 ${p1 ? "pekar" : "pekar inte"} på överrisk, mått 2 ${p2 ? "pekar" : "pekar inte"} på överrisk, på ${niva}`;
  if (p1 && p2) return { utfall: "ÖVERRISK", text: `Rimfrost efter nederbörd: båda måtten pekar på överrisk, på ${niva}. Uppföljningen är klar, och Claude föreslår en förregistrering av en regel på nya dagar, som ingen har läst.` };
  if (!slut) return { utfall: "MELLANLÄSNING", text: `Ingen dom (${om}). En mellanläsning dömer bara till överrisk, på 99,9 %. Nästa läsning står.` };
  if (!p1 && !p2) return { utfall: "INGEN BELAGD ÖVERRISK", text: `Inget av måtten pekar på överrisk, på 95 %. Klassen står kvar för sig i olycksfacit, och uppföljningen är klar.` };
  return { utfall: "BLANDAT", text: `Måtten pekar åt olika håll (${om}). Bengt och Axel avgör.` };
}

const f = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d).replace(".", ",") : "∞");
export function tabell1(m: Matt1): string[] {
  const ut = ["Klass | sträcktimmar | miljoner fordonskm | singelolyckor | per miljon fordonskm | 95 %-intervall"];
  for (const k of [...KLASSER, ...DELAR]) {
    const { sh, fkm, n } = m.s[k], mk = fkm / 1e6, [a, b] = poissonIntervall(n);
    ut.push(`${k} | ${sh} | ${f(mk, 1)} | ${n} | ${mk > 0 ? f(n / mk) : "–"} | ${mk > 0 ? `${f(a / mk)}–${f(b / mk)}` : "–"}`);
  }
  ut.push("", "Kvot | olyckor per fordonskm | 95 %-intervall (exakt, villkorat binomialt)");
  for (const [namn, g, bas] of [["Rimfrost mot kall och torr", "Rimfrost", "Kall och torr"], ["Rimfrost mot varm", "Rimfrost", "Varm"],
    ["Rimfrost efter nederbörd mot kall och torr", "Rimfrost efter nederbörd", "Kall och torr"],
    ["Rimfrost utan nederbörd på 12 h mot kall och torr", "Rimfrost utan nederbörd på 12 h", "Kall och torr"]] as [string, Klass | Del, Klass][]) {
    const k = kvot(m.s[g], m.s[bas]);
    ut.push(`${namn} | ${k ? f(k.kvot, 2) : "–"} | ${k ? `${f(k.nedre, 2)}–${f(k.ovre, 2)}` : "–"}`);
  }
  return ut;
}
export function tabell2(m: Matt2, enhet = "halvtimmar med friktion"): string[] {
  const ut = [`Klass | ${enhet} | hala (under 0,30) | andel | 95 %-intervall | stationer`];
  for (const k of MATT2) {
    const { n, hala, stationer } = m[k], [a, b] = binomIntervall(hala, n);
    ut.push(`${k} | ${n} | ${hala} | ${n ? f(hala / n) : "–"} | ${n ? `${f(a)}–${f(b)}` : "–"} | ${stationer}`);
  }
  return ut;
}

/** Uppföljningens utskrift efter diagnosens tabeller: mått 2 per natt, mellanläsningens huvudjämförelse på 99,9 % och domen. */
export function uppfoljningsRader(m1: Matt1, m2n: Matt2, p: Uppfoljning): string[] {
  const ut = ["", "MÅTT 2 PER STATION OCH NATT, 12.00–12.00 svensk tid (uppföljningen, DECISIONS #1183):", ...tabell2(m2n, "nätter med friktion")];
  if (!p.slut) {
    const k = kvot(m1.s["Rimfrost efter nederbörd"], m1.s["Kall och torr"], ALFA_MELLAN), r = m2n["Rimfrost efter nederbörd"], kt = m2n["Kall och torr"];
    const iv = (x: Andel) => (x.n ? binomIntervall(x.hala, x.n, ALFA_MELLAN).map((v) => f(v)).join("–") : "–");
    ut.push("", `Huvudjämförelsen på 99,9 %: kvoten ${k ? `${f(k.kvot, 2)} (${f(k.nedre, 2)}–${f(k.ovre, 2)})` : "–"}; hala nätter efter nederbörd ${iv(r)}, i kall och torr ${iv(kt)}.`);
  }
  const d = domslutUpp(m1, m2n, p.slut);
  return [...ut, "", `UPPFÖLJNINGENS DOM, läsning ${p.nr} av ${LASDAGAR.length} (${p.slut ? "slutläsningen" : "mellanläsning"}): ${d.utfall}. ${d.text}`];
}

/** Arkivets dygnsfil (sql/034): en rubrikrad med kolumnerna, sedan en JSON-lista per rad. Saknas en kolumn fäller läsningen. */
export function lasArkivdygn(text: string, ut: (r: Rad) => void): number {
  const rader = text.split("\n"), hdr: string[] = JSON.parse(rader[0]);
  const namn = ["station_id", "sample_time", "surface_temp_c", "air_temp_c", "dewpoint_c", "rain", "snow", "precipitation", "surface_grip"];
  const i = namn.map((k) => hdr.indexOf(k));
  if (i.some((n) => n < 0)) throw new Error(`arkivets dygnsfil saknar kolumnen ${namn.filter((_, j) => i[j] < 0).join(", ")}`);
  let n = 0;
  for (let j = 1; j < rader.length; j++) {
    if (!rader[j]) continue;
    const r = JSON.parse(rader[j]);
    ut(tillRad(r[i[0]], r[i[1]], r[i[2]], r[i[3]], r[i[4]], r[i[5]], r[i[6]], r[i[7]], r[i[8]])); n++;
  }
  return n;
}

async function huvud(): Promise<void> {
  const namn = process.argv.includes("--period") ? process.argv[process.argv.indexOf("--period") + 1] : "";
  const p: Period | Uppfoljning | null = namn === "uppfoljning" ? uppfoljningen(Date.now()) : PERIODER[namn] ?? null;
  if (!p) throw new Error(namn === "uppfoljning" ? `uppföljningens första läsdag är ${LASDAGAR[0]} (DECISIONS #1183)` : "--period las, prov eller uppfoljning krävs");
  if (sparrad(p, Date.now())) throw new Error(`perioden slutar ${new Date(p.till).toISOString()}; förregistreringens period läses först när den är slut (DECISIONS #1063 punkt 1 och 9)`);
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL krävs");
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
  await db.query("SET TimeZone = 'UTC'");
  try {
    // Punkt 2: stationernas rader, från sju dygn och tolv timmar före perioden (karantänen och punkt 6 a) till periodens slut.
    const R0 = p.fran - FORE_MS - KARANTAN_DYGN * DYGN, st: Stationer = new Map();
    const in_ = (r: Rad) => { if (r.t >= R0 && r.t < p.till) samla(st, r); };
    const utcDagar: string[] = [];
    for (let t = Math.floor(R0 / DYGN) * DYGN; t < p.till; t += DYGN) utcDagar.push(new Date(t).toISOString().slice(0, 10));
    const exp = new Set((await db.query("SELECT dag::text AS d FROM arkiv_export")).rows.map((r: any) => r.d));
    const hink = utcDagar.filter((d) => exp.has(d)), drift = utcDagar.filter((d) => !exp.has(d));
    let nHink = 0, nDrift = 0;
    for (let i = 0; i < hink.length; i += 60) {
      if (!process.env.FN || !process.env.KEY) throw new Error("dygn i hinken men ingen arkivdump (FN, KEY)");
      const r = await fetch(`${process.env.FN}?lage=dygn_hamta`, { method: "POST", headers: { "x-halkvakt-key": process.env.KEY, "Content-Type": "application/json" }, body: JSON.stringify({ dagar: hink.slice(i, i + 60) }) });
      if (!r.ok) throw new Error(`arkivdumpen svarade ${r.status}`);
      for (const fil of (await r.json()).filer as { dag: string; url: string }[]) {
        const b = await fetch(fil.url); if (!b.ok) throw new Error(`dygnsfilen ${fil.dag} svarade ${b.status}`);
        nHink += lasArkivdygn(gunzipSync(Buffer.from(await b.arrayBuffer())).toString(), in_);
      }
    }
    for (const d of drift) {
      const r = await db.query(`SELECT station_id, extract(epoch FROM sample_time) * 1000 AS t, surface_temp_c, air_temp_c, dewpoint_c, rain, snow,
          precipitation, surface_grip FROM weather_observations WHERE sample_time >= $1::date AND sample_time < $1::date + 1`, [d]);
      for (const x of r.rows) in_(tillRad(x.station_id, Number(x.t), x.surface_temp_c, x.air_temp_c, x.dewpoint_c, x.rain, x.snow, x.precipitation, x.surface_grip));
      nDrift += r.rows.length;
    }
    const givarfel = new Set((await db.query("SELECT station_id, dag::text AS d FROM givarfel_dygn WHERE dag >= $1::date AND dag <= $2::date",
      [utcDagar[0], utcDagar[utcDagar.length - 1]])).rows.map((r: any) => `${r.station_id}|${r.d}`));
    const klassade = klassaStationer(st, givarfel);

    // Halvtimmarna i perioden, för utskriften, och stationerna med minst en godkänd rad med yta i perioden (punkt 4).
    const iPerioden = { alla: 0, utanYta: 0, okanda: 0, k: Object.fromEntries(KLASSER.map((k) => [k, 0])) as Record<Klass, number> };
    const medYta = new Set<string>();
    for (const [id, { halv }] of klassade) for (const [b, h] of halv) {
      if (b * HT < p.fran || b * HT >= p.till) continue;
      iPerioden.alla++;
      if (!h.godk) iPerioden.utanYta++; else { medYta.add(id); if (h.k) iPerioden.k[h.k]++; else iPerioden.okanda++; }
    }

    // Punkt 4: väglagssträckorna med längd och ÅDT, och den närmaste stationen i vat_stationspar med godkänd yta.
    const adt = new Map((JSON.parse(readFileSync(new URL("../../data/vagdata/segment.json", import.meta.url), "utf8")).rader as any[]).map((r) => [String(r.id), r]));
    const par = new Map<string, string[]>();
    for (const r of (await db.query("SELECT segment_id, station_id FROM vat_stationspar ORDER BY segment_id, km, station_id")).rows) {
      const l = par.get(String(r.segment_id)); if (l) l.push(String(r.station_id)); else par.set(String(r.segment_id), [String(r.station_id)]);
    }
    const langd = (await db.query("SELECT segment_id, ST_Length(geom::geography) / 1000.0 AS km FROM road_conditions WHERE geom IS NOT NULL AND NOT deleted")).rows;
    const strackor: Stracka[] = [];
    let utanAdt = 0, utanStation = 0;
    for (const r of langd) {
      const id = String(r.segment_id), a = adt.get(id), A = a?.adt_fordon ?? null, L = Number(r.km);
      if (!A || !(L > 0)) { utanAdt++; continue; }
      const station = par.get(id)?.find((x) => medYta.has(x));
      if (!station) { utanStation++; continue; }
      strackor.push({ id, adt: A, natt: nattAndel(A, a.adt_lastbilar ?? 0, a.adt_latta_22_06), km: L, station });
    }

    // Punkt 6 (b): Trafikverkets väglag per sträcka, Våt bland följeorden, från den sista raden före perioden.
    const vat = new Map<string, { fr: number; v: boolean }[]>();
    for (const r of (await db.query(`WITH seg AS (SELECT segment_id FROM road_conditions WHERE geom IS NOT NULL AND NOT deleted),
      c AS (SELECT h.segment_id, h.condition_info, h.modified_time FROM road_condition_history h
              WHERE NOT h.deleted AND h.modified_time > to_timestamp($1) AND h.modified_time < to_timestamp($2)
            UNION ALL
            SELECT b.* FROM seg CROSS JOIN LATERAL (SELECT h.segment_id, h.condition_info, h.modified_time FROM road_condition_history h
              WHERE h.segment_id = seg.segment_id AND NOT h.deleted AND h.modified_time <= to_timestamp($1)
              ORDER BY h.modified_time DESC LIMIT 1) b)
      SELECT c.segment_id, extract(epoch FROM c.modified_time) * 1000 AS fr, coalesce('Våt' = ANY (c.condition_info), false) AS v
      FROM c ORDER BY 1, 2`, [p.fran / 1000, p.till / 1000])).rows) {
      const l = vat.get(String(r.segment_id)), x = { fr: Number(r.fr), v: r.v === true };
      if (l) l.push(x); else vat.set(String(r.segment_id), [x]);
    }

    // Punkt 4 och 6 (c): singelolyckorna utan dubbletter, med A1:s sträcka och avstånd, klassen och om något lager varnade.
    const rader = (await db.query(`SELECT a.detalj->>'segment' AS seg, (a.detalj->>'km')::float8 AS km, extract(epoch FROM f.start_time) * 1000 AS t,
        coalesce(f.klass = 'TROLIG' AND f.klass_skal LIKE '%och rimfrost', false) AS rimfrost, f.utfall = 'VARNADE' AS varnade, f.klass IS NULL AS okontrollerad
      FROM olycksfacit f LEFT JOIN olycksfacit_lager a ON a.deviation_id = f.deviation_id AND a.lager = 'A1'
      WHERE f.dubblett_av IS NULL AND coalesce(f.art, olycksart(f.message)) = 'ett fordon'
        AND f.start_time >= to_timestamp($1) AND f.start_time < to_timestamp($2)`, [p.fran / 1000, p.till / 1000])).rows;
    const nara = rader.filter((r: any) => r.seg && r.km != null && Number(r.km) <= OLYCKA_KM);
    const olyckor: Olycka[] = nara.map((r: any) => ({ seg: String(r.seg), t: Number(r.t), troligRimfrost: r.rimfrost === true, varnade: r.varnade === true }));

    const m1 = matt1({ fran: p.fran, till: p.till, strackor, klassade, vat, olyckor }), m2 = matt2(klassade, p.fran, p.till);
    const raknade = KLASSER.reduce((a, k) => a + m1.s[k].n, 0);
    console.log(`Rimfrostdiagnosen (DECISIONS #1063), ${p.namn}: ${new Date(p.fran).toISOString()} – ${new Date(p.till).toISOString()}`);
    console.log(`Stationsrader: ${nHink} ur hinken (${hink.length} dygn) och ${nDrift} ur driften (${drift.length} dygn), ${st.size} stationer; ${givarfel.size} stationsdygn i givarfel_dygn.`);
    console.log(`Halvtimmar i perioden efter glesningen: ${iPerioden.alla}, varav ${iPerioden.utanYta} utan godkänd yta (vakterna) och ${iPerioden.okanda} okända (kall utan fukt och daggpunkt). Klassade: ${KLASSER.map((k) => `${k} ${iPerioden.k[k]}`).join(", ")}.`);
    console.log(`Sträckor: ${langd.length} väglagssträckor, ${utanAdt} utan ÅDT eller längd, ${utanStation} utan station med godkänd yta inom 15 km, ${strackor.length} räknade; ${vat.size} med väglagsrader.`);
    console.log(`Sträcktimmar med klass: ${KLASSER.map((k) => `${k} ${m1.s[k].sh}`).join(", ")}.`);
    console.log(`Singelolyckor: ${rader.length} utan dubbletter, ${nara.length} inom 100 m från en sträcka, ${nara.length - m1.utanStracka} på en räknad sträcka, ${raknade} i en timme med klass (${m1.utanKlass} utan); ${rader.filter((r: any) => r.okontrollerad).length} ännu utan olycksfacits klass.`);
    console.log(`Halvtimmar med friktion i rimfrost eller kall och torr: ${m2.Rimfrost.n + m2["Kall och torr"].n}.`);
    if (!p.tal) { console.log("\nGeneralrepetitionen skriver bara antal. Förregistreringens tal läses med --period las, tidigast 22/12."); return; }

    console.log("\nMÅTT 1, singelolyckor per miljon fordonskilometer (punkt 4, och punkt 6 a och b):");
    for (const l of tabell1(m1)) console.log(l);
    console.log(`\nPunkt 6 (c): av ${m1.s.Rimfrost.n} singelolyckor i rimfrost klassade olycksfacit ${m1.trolig} som TROLIG, rimfrost, och något lager varnade för ${m1.varnade}.`);
    console.log("\nMÅTT 2, friktionen vid stationerna (punkt 5 och 6 a):");
    for (const l of tabell2(m2)) console.log(l);
    if ("slut" in p) { for (const l of uppfoljningsRader(m1, matt2Natt(klassade, p.fran, p.till), p)) console.log(l); return; }
    const d = domslut(m1, m2);
    console.log(`\nDOMSLUT (punkt 7): ${d.utfall}. ${d.text} Bengt och Axel avgör.`);
  } finally { await db.end(); }
}

// ── Självprovet: påhittade data, inga tal ur driften ─────────────────────────────────────────────────────────────────────────
function rimfrostprov(): boolean {
  let ok = true;
  const k = (namn: string, fick: unknown, vantat: unknown) => {
    const lika = JSON.stringify(fick) === JSON.stringify(vantat); if (!lika) ok = false;
    console.log(`  ${lika ? "ok" : "FEL"}: ${namn}${lika ? "" : ` — fick ${JSON.stringify(fick)}, väntat ${JSON.stringify(vantat)}`}`);
  };
  console.log("SJÄLVPROV — rimfrostdiagnosens läsknapp (DECISIONS #1063)\n");
  const M = 60_000, T = Date.parse("2026-11-20T12:00:00Z");   // 13.00 svensk tid: dag
  const r = (st: string, t: number, yta: number | null, luft: number | null, dagg: number | null, fukt = false, grip: number | null = null): Rad => ({ st, t, yta, luft, dagg, fukt, grip });

  k("perioderna i svensk tid: 6/11 00, 22/12 00 och 24/10 00", [svensk(PERIODER.las.fran), svensk(PERIODER.las.till), svensk(PERIODER.prov.fran), PERIODER.prov.till === PERIODER.las.fran],
    [{ dag: "2026-11-06", timme: 0 }, { dag: "2026-12-22", timme: 0 }, { dag: "2026-10-24", timme: 0 }, true]);
  k("spärren: förregistreringens period före och vid sitt slut, provet alltid", [sparrad(PERIODER.las, PERIODER.las.till - 1), sparrad(PERIODER.las, PERIODER.las.till), sparrad(PERIODER.prov, 0)], [true, false, false]);
  k("fukten som sql/139: regn, snö, ord utom no och dry", [arFukt(true, null, "no"), arFukt(null, "t", null), arFukt(false, false, "Rain"), arFukt(false, false, "No"), arFukt(false, false, "Dry"), arFukt(null, null, null), arFukt(false, false, "")],
    [true, true, true, false, false, false, true]);
  k("radvakten: ytan saknas, luften saknas, #75 på gränsen och över, #234 vid +10 °C", [radvakt(null, 0), radvakt(-3, null), radvakt(-12, 0), radvakt(-12.1, 0), radvakt(2, 10), radvakt(2.5, 10), radvakt(0, 9.9)],
    [false, true, true, false, false, true, true]);
  k("klasserna i ordning", [klassa(0.1, 5, true), klassa(0, -5, true), klassa(-1, 0, false), klassa(-1, -1, false), klassa(-1, -2, false), klassa(-1, null, false)],
    ["Varm", "Fukt", "Rimfrost", "Kall och torr", "Kall och torr", null]);

  // Glesningen: den sista raden i varje halvtimme från UTC; brotten sparas alla.
  const st: Stationer = new Map();
  for (const x of [r("A", T + 5 * M, -1, 0, 0), r("A", T + 25 * M, -2, 0, -1), r("A", T + 30 * M, 1, 0, 0), r("A", T - 1, -20, 0, -1)]) samla(st, x);
  k("glesningen: sista raden per halvtimme, 12.30 börjar en ny", [...st.get("A")!.rader.entries()].sort((a, b) => a[0] - b[0]).map(([, x]) => x.t - T), [-1, 25 * M, 30 * M]);
  k("brotten mot #75 sparas alla", st.get("A")!.brott.map((t) => t - T), [-1]);

  // Karantänen: tre brott de sju dygnen före raden, raden inräknad; ett givarfelsdygn.
  const D = DYGN, kst: Stationer = new Map();
  for (const t of [T - 7 * D, T - 3 * D, T - D]) samla(kst, r("K", t, -20, 0, null));
  for (const t of [T - D + 10 * M, T]) samla(kst, r("K", t, -2, 0, -1));
  samla(kst, r("L", T, -2, 0, -1)); samla(kst, r("G", T, -2, 0, -1));
  const kl = klassaStationer(kst, new Set([`G|${new Date(T).toISOString().slice(0, 10)}`]));
  const hk = (s: string, t: number) => kl.get(s)!.halv.get(Math.floor(t / HT))!;
  k("karantänen: tre brott de sju dygnen före raden tystar", hk("K", T - D + 10 * M).godk, false);
  k("karantänen: brottet exakt sju dygn före räknas inte, två brott tystar inte", hk("K", T).godk, true);
  k("radvakten: brottsraden själv har ingen godkänd yta", hk("K", T - 3 * D).godk, false);
  k("karantänen: frisk station och givarfelsdygn", [hk("L", T).godk, hk("L", T).k, hk("G", T).godk], [true, "Rimfrost", false]);

  // Timmens klass och punkt 6 (a).
  const halv = (a?: Klass | null, b?: Klass | null) => new Map<number, Halv>([...(a !== undefined ? [[Math.floor(T / HT), { godk: true, k: a, grip: null }]] : []),
    ...(b !== undefined ? [[Math.floor(T / HT) + 1, { godk: true, k: b, grip: null }]] : [])] as [number, Halv][]);
  k("timmen: fukt, rimfrost, kall och torr, varm i ordning; okänd räknas inte", [timKlass(halv("Rimfrost", "Fukt"), T), timKlass(halv("Kall och torr", "Rimfrost"), T), timKlass(halv(null, "Varm"), T), timKlass(halv(null, null), T), timKlass(halv(), T), timKlass(halv("Varm"), T + H)],
    ["Fukt", "Rimfrost", "Varm", undefined, undefined, undefined]);
  k("punkt 6 a: fukt i [T − 12 h, T)", [efterNederbord([T - 12 * H], T), efterNederbord([T - 12 * H - 30 * M], T), efterNederbord([T], T), efterNederbord([], T)], [true, false, false, false]);
  const iv = [{ fr: T - 10 * H, v: true }, { fr: T + H, v: false }];
  k("väglaget: före första raden okänt, radens egen tid gäller", [vid(iv, T - 11 * H), vid(iv, T), vid(iv, T + H), vid(undefined, T)], [undefined, true, false, undefined]);

  // Mått 1: en sträcka, tre timmar: rimfrost efter nederbörd med Våt, kall och torr, och en utan klassad halvtimme.
  const kk: Klassade = new Map([["S", { halv: new Map<number, Halv>([
    [Math.floor(T / HT), { godk: true, k: "Rimfrost", grip: null }], [Math.floor(T / HT) + 1, { godk: true, k: "Kall och torr", grip: null }],
    [Math.floor((T + H) / HT), { godk: true, k: "Kall och torr", grip: null }], [Math.floor((T + 2 * H) / HT), { godk: false, k: null, grip: null }]]),
    fukt: [T - 5 * H] }]]);
  const m = matt1({ fran: T, till: T + 3 * H, strackor: [{ id: "A", adt: 1600, natt: 0.05, km: 2, station: "S" }], klassade: kk,
    vat: new Map([["A", [{ fr: T - 10 * H, v: true }]]]),
    olyckor: [{ seg: "A", t: T + 20 * M, troligRimfrost: true, varnade: false }, { seg: "A", t: T + H + 59 * M, troligRimfrost: false, varnade: true },
              { seg: "A", t: T + 2 * H, troligRimfrost: false, varnade: false }, { seg: "B", t: T, troligRimfrost: false, varnade: false },
              { seg: "A", t: T + 3 * H, troligRimfrost: false, varnade: false }] });
  k("mått 1: sträcktimmarna per klass", KLASSER.map((x) => m.s[x].sh), [0, 1, 1, 0]);
  k("mått 1: delarna av rimfrosten", DELAR.map((x) => m.s[x].sh), [1, 0, 1, 0, 0]);
  k("mått 1: fordonskm på dagen, 1 600 × 0,95 / 16 × 2", Math.round(m.s.Rimfrost.fkm), 190);
  k("mått 1: olyckorna per klass, okänd sträcka och timme utanför perioden faller bort", [KLASSER.map((x) => m.s[x].n), m.utanStracka, m.utanKlass], [[0, 1, 1, 0], 2, 1]);
  k("punkt 6 c: olycksfacits klass och varningen bland rimfrostens olyckor", [m.trolig, m.varnade, m.s["Rimfrost efter nederbörd"].n, m.s["Rimfrost med Våt"].n], [1, 0, 1, 1]);

  // Mått 2: halt är friktion under 0,30; ogiltig friktion, okänd yta och halvtimmar utanför perioden räknas inte.
  const b0 = Math.floor(T / HT);
  const k2: Klassade = new Map([
    ["P", { halv: new Map<number, Halv>([[b0, { godk: true, k: "Rimfrost", grip: 0.2 }], [b0 + 1, { godk: true, k: "Rimfrost", grip: 0.5 }],
      [b0 + 2, { godk: true, k: "Kall och torr", grip: 0.29 }], [b0 + 3, { godk: true, k: "Kall och torr", grip: 0.3 }],
      [b0 + 4, { godk: true, k: "Kall och torr", grip: null }], [b0 + 5, { godk: false, k: null, grip: 0.1 }], [b0 + 6, { godk: true, k: "Fukt", grip: 0.1 }],
      [b0 - 1, { godk: true, k: "Rimfrost", grip: 0.1 }]]), fukt: [T - H] }],
    ["Q", { halv: new Map<number, Halv>([[b0, { godk: true, k: "Kall och torr", grip: 0.9 }]]), fukt: [] }]]);
  const m2 = matt2(k2, T, T + 4 * H);
  k("mått 2: halvtimmar, hala och stationer", MATT2.map((x) => [m2[x].n, m2[x].hala, m2[x].stationer]), [[2, 1, 1], [3, 1, 2], [2, 1, 1], [0, 0, 0]]);

  // Intervallen och domslutet.
  const r2 = (x: number[]) => x.map((v) => Math.round(v * 100) / 100), r4 = (x: number[]) => x.map((v) => Math.round(v * 10_000) / 10_000);
  const kv = kvot({ sh: 1, fkm: 1e6, n: 10 }, { sh: 1, fkm: 1e6, n: 10 })!;
  k("kvoten 10 mot 10 på lika trafik: 1 (0,37–2,68)", r2([kv.kvot, kv.nedre, kv.ovre]), [1, 0.37, 2.68]);
  k("binomialintervallet 1 av 100: 0,0003–0,0545", r4(binomIntervall(1, 100)), [0.0003, 0.0545]);
  const s1 = (rim: number, kall: number): Matt1 => ({ s: { ...Object.fromEntries([...KLASSER, ...DELAR].map((x) => [x, nySumma()])),
    Rimfrost: { sh: 1, fkm: 1e6, n: rim }, "Kall och torr": { sh: 1, fkm: 1e6, n: kall } } as Record<Klass | Del, Summa>, trolig: 0, varnade: 0, utanStracka: 0, utanKlass: 0 });
  const s2 = (rim: number, kall: number): Matt2 => ({ Rimfrost: { n: 100, hala: rim, stationer: 1 }, "Kall och torr": { n: 100, hala: kall, stationer: 1 },
    "Rimfrost efter nederbörd": { n: 0, hala: 0, stationer: 0 }, "Rimfrost utan nederbörd på 12 h": { n: 0, hala: 0, stationer: 0 } });
  k("domslutet: färre än tio olyckor i rimfrost är oavgjort", [domslut(s1(9, 0), s2(50, 10)).utfall, domslut(s1(10, 0), s2(50, 10)).utfall], ["OAVGJORT", "ÖVERRISK"]);
  k("domslutet: överrisk, ingen belagd, blandat åt båda hållen", [domslut(s1(30, 5), s2(50, 10)).utfall, domslut(s1(10, 10), s2(10, 10)).utfall, domslut(s1(30, 5), s2(10, 10)).utfall, domslut(s1(10, 10), s2(50, 10)).utfall],
    ["ÖVERRISK", "INGEN BELAGD ÖVERRISK", "BLANDAT", "BLANDAT"]);
  k("domslutet: överlappande intervall pekar inte på överrisk", domslut(s1(10, 10), s2(15, 10)).utfall, "INGEN BELAGD ÖVERRISK");

  // Uppföljningen (DECISIONS #1183): läsdagarna, perioden, natten, nattmåttet, 99,9 % och domen.
  k("uppföljningen: läsdagarna börjar 00.00 svensk tid, också 1/4 efter sommartidens början", [LASDAGAR.every((d) => svensk(dygnStart(d)).dag === d && svensk(dygnStart(d)).timme === 0),
    new Date(dygnStart("2027-01-15")).toISOString(), new Date(dygnStart("2027-04-01")).toISOString(), new Date(dygnStart(UPP_FRAN)).toISOString()],
    [true, "2027-01-14T23:00:00.000Z", "2027-03-31T22:00:00.000Z", "2026-12-24T23:00:00.000Z"]);
  const up = (iso: string) => { const u = uppfoljningen(Date.parse(iso)); return u && [u.nr, u.slut, new Date(u.till).toISOString(), sparrad(u, Date.parse(iso))]; };
  k("uppföljningen: ingen läsning före 15/1, sedan den senaste läsdagen som har kommit", [up("2027-01-14T22:59:59Z"), up("2027-01-14T23:00:00Z"), up("2027-02-20T12:00:00Z"), up("2027-04-02T12:00:00Z")],
    [null, [1, false, "2027-01-14T23:00:00.000Z", false], [3, false, "2027-02-14T23:00:00.000Z", false], [6, true, "2027-03-31T22:00:00.000Z", false]]);
  k("natten: 12.00 till 12.00 svensk tid, uppkallad efter dagen den börjar", [nattAv(Date.parse("2027-01-10T02:00:00Z")), nattAv(Date.parse("2027-01-10T10:59:00Z")), nattAv(Date.parse("2027-01-10T11:00:00Z"))],
    ["2027-01-09", "2027-01-09", "2027-01-10"]);
  const N0 = Math.floor(Date.parse("2027-01-10T00:00:00Z") / HT);   // 01.00 svensk tid
  const kn: Klassade = new Map([
    ["P", { halv: new Map<number, Halv>([[N0, { godk: true, k: "Rimfrost", grip: 0.2 }], [N0 + 1, { godk: true, k: "Rimfrost", grip: 0.6 }],
      [N0 + 2, { godk: true, k: "Kall och torr", grip: 0.5 }], [N0 + 3, { godk: true, k: "Kall och torr", grip: 0.4 }],
      [N0 + 48, { godk: true, k: "Kall och torr", grip: 0.1 }], [N0 + 49, { godk: false, k: null, grip: 0.1 }]]), fukt: [] }],
    ["Q", { halv: new Map<number, Halv>([[N0, { godk: true, k: "Rimfrost", grip: 0.7 }]]), fukt: [N0 * HT - H] }]]);
  const mn = matt2Natt(kn, N0 * HT, (N0 + 96) * HT);
  k("mått 2 per natt: en hal halvtimme gör natten hal, två nätter vid samma station räknas för sig", MATT2.map((x) => [mn[x].n, mn[x].hala, mn[x].stationer]),
    [[2, 1, 2], [2, 1, 1], [1, 0, 1], [1, 1, 1]]);
  k("99,9 %: 0 av 100 ger 0–0,0732, vidare än 95 %", [r4(binomIntervall(0, 100, ALFA_MELLAN)), r4(binomIntervall(0, 100))], [[0, 0.0732], [0, 0.0362]]);
  const u1 = (efter: number, kall: number): Matt1 => ({ s: { ...Object.fromEntries([...KLASSER, ...DELAR].map((x) => [x, nySumma()])),
    "Rimfrost efter nederbörd": { sh: 1, fkm: 1e6, n: efter }, "Kall och torr": { sh: 1, fkm: 1e6, n: kall } } as Record<Klass | Del, Summa>, trolig: 0, varnade: 0, utanStracka: 0, utanKlass: 0 });
  const u2 = (efter: number, kall: number): Matt2 => ({ Rimfrost: { n: 0, hala: 0, stationer: 0 }, "Kall och torr": { n: 100, hala: kall, stationer: 1 },
    "Rimfrost efter nederbörd": { n: 100, hala: efter, stationer: 1 }, "Rimfrost utan nederbörd på 12 h": { n: 0, hala: 0, stationer: 0 } });
  k("uppföljningens dom: stark signal dömer redan i en mellanläsning", [domslutUpp(u1(60, 5), u2(50, 10), false).utfall, domslutUpp(u1(60, 5), u2(50, 10), true).utfall], ["ÖVERRISK", "ÖVERRISK"]);
  k("uppföljningens dom: klar på 95 % men inte på 99,9 % dömer bara i slutläsningen", [domslutUpp(u1(30, 10), u2(30, 10), false).utfall, domslutUpp(u1(30, 10), u2(30, 10), true).utfall],
    ["MELLANLÄSNING", "ÖVERRISK"]);
  k("uppföljningens dom: ingen belagd, blandat och för få bara i slutläsningen", [domslutUpp(u1(20, 10), u2(25, 10), true).utfall, domslutUpp(u1(30, 10), u2(25, 10), true).utfall,
    domslutUpp(u1(20, 10), u2(25, 10), false).utfall, domslutUpp(u1(9, 0), u2(50, 10), true).utfall, domslutUpp(u1(9, 0), u2(50, 10), false).utfall],
    ["INGEN BELAGD ÖVERRISK", "BLANDAT", "MELLANLÄSNING", "OAVGJORT", "MELLANLÄSNING"]);
  const ur = uppfoljningsRader(u1(30, 10), u2(30, 10), uppfoljningen(Date.parse("2027-01-20T12:00:00Z"))!);
  k("uppföljningens utskrift: nattabellen, 99,9 % i mellanläsningen och domen sist", [ur[1].startsWith("MÅTT 2 PER STATION OCH NATT"), ur[2].includes("nätter med friktion"),
    ur.some((l) => l.startsWith("Huvudjämförelsen på 99,9 %: kvoten 3,00 (0,93–12,61); hala nätter efter nederbörd 0,164–0,467")), ur[ur.length - 1].slice(0, 66)],
    [true, true, true, "UPPFÖLJNINGENS DOM, läsning 1 av 6 (mellanläsning): MELLANLÄSNING."]);

  // Arkivets dygnsfil.
  const fil = '["station_id","sample_time","air_temp_c","surface_temp_c","dewpoint_c","rain","snow","precipitation","surface_grip","lon","lat"]\n' +
    '["1","2026-11-20T11:00:00Z",0.5,-1.5,-1,false,false,"no",0.25,15,60]\n["1","2026-11-20T11:10:00Z",null,null,null,null,null,"Dry",null,15,60]\n';
  const lasta: Rad[] = []; lasArkivdygn(fil, (x) => lasta.push(x));
  k("arkivets dygnsfil läses med kolumnernas namn", lasta, [r("1", Date.parse("2026-11-20T11:00:00Z"), -1.5, 0.5, -1, false, 0.25), r("1", Date.parse("2026-11-20T11:10:00Z"), null, null, null, false, null)]);
  k("arkivets dygnsfil utan friktion fäller", (() => { try { lasArkivdygn('["station_id","sample_time","surface_temp_c","air_temp_c","dewpoint_c","rain","snow","precipitation"]\n', () => {}); return "läst"; } catch (e) { return (e as Error).message; } })(),
    "arkivets dygnsfil saknar kolumnen surface_grip");
  console.log(ok ? "\nSJÄLVPROVET OK" : "\nSJÄLVPROVET FÄLLER");
  return ok;
}

if (process.argv.includes("--rimfrostprov")) process.exit(rimfrostprov() ? 0 : 1);
else if (import.meta.url === `file://${process.argv[1]}`) huvud().catch((e) => { console.error(`fel: ${e instanceof Error ? e.message.split("\n")[0] : "okänt"}`); process.exit(1); });
