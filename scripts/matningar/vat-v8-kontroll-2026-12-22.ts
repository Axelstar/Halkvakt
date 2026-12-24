// KONTROLLÄSNINGEN AV V8 — läsaren (DECISIONS #1009 punkt 1–8; domloggens äldre dygn ur hinken, #1061; kort #709, körlistan C19).
// V8 (sql/151, i drift 1/12) räknar Trafikverkets Våt som fukt efter nederbörd i radarn eller vid en station inom 15 km. Läsningen 22/12
// prövar den mot singelolyckorna per fordonskilometer på Normalt, Våt. Metoden är #972:s och #1008:s, rad för rad som den lästes 1/12
// (DB-knappen 46597496721 och 46597341657):
//   G          den gamla regelns sträcktimmar: punkter − veto − torr − spridning > 0 i domloggen ny_kandidat_skugga, i räknade timmar
//   behållen   G-timmar med varnar > 0 (regeln i drift); tystad är resten (uppehåll)
//   bredvid    V4 (radarn 6 h) och V8 (radarn eller en station inom 15 km, 6 h) räknade i efterhand på samma timmar, från loggens skrivtid
//   väglaget   Trafikverkets i timmen (road_condition_history): halka med säsongsfacits F1, annars Normalt, Våt, annars Normalt, övrigt
//   trafiken   fordonskilometer ur ÅDT (data/vagdata/segment.json); natten är 22–06 svensk tid, räknad på timmen efter observed_at
//   facit      singelolyckorna utan dubbletter, inom 100 m från en väglagssträcka, i K-lagrets timme och med väglaget vid starten
//   basen      Normalt utan G; Trafikverkets halka står bredvid
// Två perioder:
//   prov-a     27/11 00.00 svensk tid till och med timmen 1/12 06 UTC. Redan lästa dagar (#1008, period A): läsarens generalrepetition.
//              Regeln i drift var V4. Talen ska ligga nära de bokförda. Paren sträcka–station är driftens tabell vat_stationspar (#1009),
//              inte läsningens egna, och olycksfacit kan ha ändrats sedan 1/12.
//   kontroll   från den första timmen kandidaten räknade efter 1/12 08.30 UTC till 21/12 24.00 svensk tid (#1009 punkt 1). Skriptet
//              vägrar läsa den innan perioden är slut: ingenting av perioden läses i förväg.
// Dygn som arkivexporten har bokfört hämtas ur hinken (arkivdump dygn_hamta) och prövas mot bokföringen (radantal och sha256); resten
// läses i databasen. Domloggens dygn som finns på båda ställena jämförs rad för rad, och en skillnad fäller körningen (#1061, klart när 2).
// KONTROLLEN DELAD EFTER GALLRINGEN (DECISIONS #1068, Bengt 7/12). Punkt 5 räknar V8 i efterhand på stationsraderna, och nattjobbet
// halkvakt-gallring (sql/044, sql/072) lämnar en rad per station och halvtimme av allt äldre än GALLRING_DYGN dygn; hinkens dygn
// exporteras gallrade. Driften räknade på hela rader, så efterhandsräkningen på gallrade rader kan tiga där loggen varnar. En G-timme
// är ogallrad när hela dess sex timmar ligger efter gallringens gräns (jobbets senaste lyckade körning minus GALLRING_DYGN dygn, läst
// ur pg_crons körlogg), annars gallrad. Kontrollen skrivs hel, som förregistrerad, och delad på de två. Utfallet (punkt 2, 4 och 6)
// delas efter domloggens varnar > 0 och berörs inte.
// RADERNA SPARADE HELA (DECISIONS #1069, Bengt 7/12: "Godkänn väg c"). Nattjobbet halkvakt-stationsnederbord (sql/162) sparar varje
// stationsrad med regn eller snö i vat_stationsnederbord innan gallringen når den. Läsaren lägger de sparade raderna till stationernas,
// och samma rad från två håll räknas en gång. De sparade raderna är hela från sin första rad. Når de fram till gallringens gräns är
// raderna tillsammans hela från den första sparade raden, och delningen görs där; annars står gallringens gräns kvar. Läsaren skriver
// halvtimmarna med mer än en rad per dygn efter gränsen: ett dygn där de sparade raderna saknas syns som en låg andel.
// TILLÄGGET (DECISIONS #1070, Bengt 7/12: "ja, skriv in tillägget till läsningen 22/12"). V8:s behållna del innehåller V4:s. Läsaren
// skriver därför också (a) det V8 lägger till utöver V4 på Normalt, Våt mot basen, och (b) den varnade trafiken för den gamla regeln,
// regeln i drift, V8 och V4. Båda räknas i efterhand, så att V4:s behållna timmar alltid är V8:s. Ingen tröskel och ingen följd:
// punkt 6 avgör som förut.
// Skriptet skriver ingenting. Loggen är publik (#498): bara antal och summor.
//
// Run (i Actions, vat-v8-kontroll.yml):
//   DATABASE_URL=… FN=… KEY=… node --experimental-strip-types scripts/matningar/vat-v8-kontroll-2026-12-22.ts --period prov-a
// Självprovet utan databas och utan nät: --lasarprov. Inte --sjalvprov eller --sjalvtest: de namnen kör de importerade filernas egna prov.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { GALLRING_DYGN } from "../../supabase/functions/vakthund/frosttryck.ts";
import { F1_SQL, svensk } from "../kvalitetstavlan.ts";
import { hamtaDomloggen } from "./domloggen-ur-hinken-2026-12-05.ts";
import { nattAndel, poissonIntervall } from "./stationssno-kandidaten-2026-11-30.ts";

const H = 3_600_000, DYGN = 86_400_000;
export const RADAR_MMH = 0.1;          // the radar's limit for precipitation (sql/151: RADAR_MMH)
export const FUKT_TIMMAR = 6;          // V4 and V8: within six hours (sql/151: VAT_REGN_TIMMAR, VAT_STATION_TIMMAR)
export const SKRIVEN_EFTER_MS = 50 * 60_000;   // the log's write time where it is missing, as read 1/12
export const OLYCKA_KM = 0.1;          // #972 punkt 4: within 100 m of the stretch
export const MINST_TYSTADE = 10;       // #1009 punkt 6: fewer single accidents in the silenced part is OAVGJORT

export type Period = { fran: number; efter: number; till: number; drift: "V4" | "V8"; ord: string };
export const PERIODER: Record<string, Period> = {
  "prov-a": { fran: Date.parse("2026-11-26T23:00:00Z"), efter: 0, till: Date.parse("2026-12-01T07:00:00Z"), drift: "V4",
              ord: "redan lästa dagar (DECISIONS #1008, period A): läsarens generalrepetition" },
  // sql/151, sql/080 and sql/081 ran 1/12 08.24–08.29 UTC (STATUS 1/12). `efter` is asked of the run's own time, `fran` only bounds the query.
  kontroll: { fran: Date.parse("2026-12-01T07:00:00Z"), efter: Date.parse("2026-12-01T08:30:00Z"), till: Date.parse("2026-12-21T23:00:00Z"), drift: "V8",
              ord: "kontrolläsningen (DECISIONS #1009 punkt 1)" },
};

/** #1009 punkt 8: the control period is read 22/12, and nothing of it before the period has ended. */
export function farLasas(namn: string, nu: number): boolean {
  return namn !== "kontroll" || nu >= PERIODER.kontroll.till;
}

export type Trv = "halka" | "normalt_vat" | "normalt_ovrigt";
export type GRad = { sk: number; r60: boolean; varnar: boolean };
export type Stracka = { id: string; km: number; adt: number | null; natt: number };
export type Summa = { sh: number; fkm: number; n: number };
export const VARIANTER = ["drift", "v4", "v8"] as const;
export type Variant = (typeof VARIANTER)[number];
export type Grupp = "bas" | "halka" | "normalt_g" | "v8_utover_v4" | `${Variant}_beh` | `${Variant}_tyst`;
export const GRUPPER: Grupp[] = ["bas", "halka", "normalt_g", "v8_utover_v4", ...VARIANTER.flatMap((v) => [`${v}_beh`, `${v}_tyst`] as Grupp[])];

/** Any time in (t − ms, t]. The times are sorted. */
export function inom(tider: number[] | undefined, t: number, ms: number = FUKT_TIMMAR * H): boolean {
  if (!tider) return false;
  let lo = 0, hi = tider.length;                                   // the first time > t − ms
  while (lo < hi) { const m = (lo + hi) >> 1; if (tider[m] > t - ms) hi = m; else lo = m + 1; }
  return lo < tider.length && tider[lo] <= t;
}

/** #1068: the nightly thinning leaves one station row per half hour of everything older than GALLRING_DYGN days. Rows at or after this
 *  limit are whole. `klar` is when the job's last successful run ended, which is never before the `now()` the run counted from. */
export const gallringensGrans = (klar: number): number => klar - GALLRING_DYGN * DYGN;
export const DELAR = ["ogallrad", "gallrad"] as const;
export type Del = (typeof DELAR)[number];
/** A G hour is whole when all six hours before its write time lie at or after the thinning's limit. */
export const delAv = (sk: number, grans: number): Del => (sk - FUKT_TIMMAR * H >= grans ? "ogallrad" : "gallrad");
/** The stations' half hours with a rain or snow row, and those with more than one, on each side of the limit: [more than one, all].
 *  A thinned half hour has one row, so more than one before the limit means the limit is wrong (or a sensor row kept for #75). */
export function halvtimmar(fukt: Map<string, number[]>, grans: number): Record<Del, [number, number]> {
  const ut: Record<Del, [number, number]> = { ogallrad: [0, 0], gallrad: [0, 0] };
  for (const tider of fukt.values()) {
    const n = new Map<string, number>();
    for (const t of tider) { const k = `${t >= grans ? "ogallrad" : "gallrad"}|${Math.floor(t / (H / 2))}`; n.set(k, (n.get(k) ?? 0) + 1); }
    for (const [k, antal] of n) { const d = k.split("|")[0] as Del; ut[d][1]++; if (antal > 1) ut[d][0]++; }
  }
  return ut;
}

/** #1069: the same row read from two sources (the station rows and the saved rows) counts once. The times are sorted. */
export const unika = (tider: number[]): number[] => tider.filter((t, i) => i === 0 || t - tider[i - 1] >= 1000);
/** The first and the last of the saved rain and snow rows (vat_stationsnederbord, sql/162). */
export type Sparat = { fran: number; till: number };
/** #1069: the saved rows are whole from their first row, the station rows from the thinning's limit. Where the saved rows reach that
 *  limit, the two together are whole from the first saved row. */
export const helFran = (gallring: number, sparat: Sparat | null): number =>
  sparat !== null && sparat.till >= gallring ? Math.min(gallring, sparat.fran) : gallring;
/** Per UTC day, of the rows at or after the limit: [day, half hours with more than one rain or snow row, all]. A thinned half hour has
 *  one row, so a day the saved rows miss shows as a low share. */
export function dygnsHalvtimmar(fukt: Map<string, number[]>, grans: number): [string, number, number][] {
  const dygn = new Map<string, [number, number]>();
  for (const tider of fukt.values()) {
    const n = new Map<number, number>();
    for (const t of tider) if (t >= grans) { const h = Math.floor(t / (H / 2)); n.set(h, (n.get(h) ?? 0) + 1); }
    for (const [h, antal] of n) {
      const d = new Date(h * (H / 2)).toISOString().slice(0, 10), x = dygn.get(d) ?? [0, 0];
      x[1]++; if (antal > 1) x[0]++; dygn.set(d, x);
    }
  }
  return [...dygn].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, [flera, alla]]) => [d, flera, alla]);
}

/** Trafikverket's road condition at t: the last row at or before t. The rows are sorted. */
export function vaglagVid(iv: { fr: number; trv: Trv }[] | undefined, t: number): Trv | undefined {
  if (!iv) return undefined;
  let lo = 0, hi = iv.length;                                      // the first row > t
  while (lo < hi) { const m = (lo + hi) >> 1; if (iv[m].fr > t) hi = m; else lo = m + 1; }
  return lo ? iv[lo - 1].trv : undefined;
}

/** A row of the decision log, if it is a stretch-hour under the old rule (G). The write time falls back to 50 minutes past the hour. */
export function gRad(r: { t: number; sk: number | null; punkter: unknown; varnar: unknown; veto: unknown; torr: unknown; spridning: unknown; radar: unknown }): GRad | null {
  const n = (x: unknown) => Number(x ?? 0);
  if (!(n(r.punkter) - n(r.veto) - n(r.torr) - n(r.spridning) > 0)) return null;
  return { sk: r.sk ?? r.t + SKRIVEN_EFTER_MS, r60: n(r.radar) >= RADAR_MMH, varnar: n(r.varnar) > 0 };
}

/** #972 tillägg (a), as read 1/12: night is 22–06 Swedish time, asked of the hour after observed_at. */
export const arNatt = (T: number): boolean => { const h = svensk(T + H).timme; return h >= 22 || h < 6; };
export const fordonskm = (s: Stracka, T: number): number =>
  s.adt == null ? 0 : arNatt(T) ? (s.km * s.natt) / 8 : (s.km * (s.adt - s.natt)) / 16;

/** P(X ≤ k) for X ~ Bin(n, p), each term from its logarithm. */
function binomCdf(k: number, n: number, p: number): number {
  if (k < 0) return 0;
  if (k >= n || p <= 0) return 1;
  if (p >= 1) return 0;
  const lp = Math.log(p), lq = Math.log1p(-p);
  let lc = 0, s = 0;
  for (let i = 0; i <= k; i++) { s += Math.exp(lc + i * lp + (n - i) * lq); lc += Math.log((n - i) / (i + 1)); }
  return Math.min(1, s);
}
/** Exact (Clopper–Pearson) interval for a binomial share, by bisection: 95 %, or 1 − alfa (the rimfrost follow-up's interim readings,
 *  DECISIONS #1183, use 99,9 %). */
export function binomIntervall(x: number, n: number, alfa = 0.05): [number, number] {
  const los = (k: number, mal: number) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (binomCdf(k, n, m) > mal) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  return [x === 0 ? 0 : los(x - 1, 1 - alfa / 2), x === n ? 1 : los(x, alfa / 2)];
}
/** #1009 punkt 4: the rate ratio against the base with the exact conditional binomial interval. Given the total number of accidents, the
 *  group's share is binomial with p = R·e / (R·e + e_bas), where e is the vehicle kilometres. */
export function kvot(g: Summa, bas: Summa, alfa = 0.05): { kvot: number; nedre: number; ovre: number } | null {
  if (!(g.fkm > 0) || !(bas.fkm > 0) || g.n + bas.n === 0) return null;
  const [a, b] = binomIntervall(g.n, g.n + bas.n, alfa), R = (p: number) => (p >= 1 ? Infinity : (p / (1 - p)) * (bas.fkm / g.fkm));
  return { kvot: bas.n ? g.n / g.fkm / (bas.n / bas.fkm) : Infinity, nedre: R(a), ovre: R(b) };
}

/** #1009 punkt 6. "Klart över" is a ratio whose lower 95 % limit is above 1. */
export function utfall(beh: Summa, tyst: Summa, bas: Summa): string[] {
  if (tyst.n < MINST_TYSTADE) return [`OAVGJORT: ${tyst.n} singelolyckor i den tystade delen, färre än ${MINST_TYSTADE}. En ny läsning sätts.`];
  const klart = (g: Summa) => { const k = kvot(g, bas); return k !== null && k.nedre > 1; };
  const ut: string[] = [];
  if (klart(tyst)) ut.push("Den tystade delen ligger klart över basen: V8 tystar för mycket, och Claude föreslår en vidare variant.");
  if (!klart(beh)) ut.push("Den behållna delen ligger inte klart över basen: varningarna bär ingen förhöjd risk, och Claude föreslår en snävare variant.");
  if (!ut.length) ut.push("V8 står kvar: den tystade delen ligger inte klart över basen, och den behållna ligger klart över.");
  return ut;
}

export type Underlag = {
  timmar: number[];
  strackor: Stracka[];
  vaglag: Map<string, { fr: number; trv: Trv }[]>;   // per stretch, sorted
  g: Map<string, GRad>;                               // key stretch|hour, G rows only
  radar: Map<string, number[]>;                       // per stretch: sorted times with at least 0.1 mm/h
  par: Map<string, string[]>;                         // per stretch: the stations within 15 km (vat_stationspar)
  fukt: Map<string, number[]>;                        // per station: sorted times with rain or snow
  grans: number;                                      // the thinning's limit: station rows at or after it are whole (#1068)
  olyckor: { seg: string; timme: number; start: number }[];
};
export type Svar = { s: Record<Grupp, Summa>; g: number; oeniga: Record<"v4" | "v8", [number, number]>; okantVaglag: number; gOlyckor: number; tystadeOlyckor: Record<Variant, number>;
  gDel: Record<Del, number>; delad: Record<"v4" | "v8", Record<Del, [number, number]>> };   // #1068: the G hours and the control per part

/** The count, pure: the grid is every counted hour × every stretch with a road condition, as read 1/12. */
export function rakna(x: Underlag): Svar {
  const s = Object.fromEntries(GRUPPER.map((g) => [g, { sh: 0, fkm: 0, n: 0 }])) as Record<Grupp, Summa>;
  const svar: Svar = { s, g: 0, oeniga: { v4: [0, 0], v8: [0, 0] }, okantVaglag: 0, gOlyckor: 0, tystadeOlyckor: { drift: 0, v4: 0, v8: 0 },
    gDel: { ogallrad: 0, gallrad: 0 }, delad: { v4: { ogallrad: [0, 0], gallrad: [0, 0] }, v8: { ogallrad: [0, 0], gallrad: [0, 0] } } };
  const behalls = (seg: string, g: GRad): Record<Variant, boolean> => {
    const v4 = g.r60 || inom(x.radar.get(seg), g.sk);
    return { drift: g.varnar, v4, v8: v4 || (x.par.get(seg) ?? []).some((st) => inom(x.fukt.get(st), g.sk)) };
  };
  const del = (v: Variant, beh: boolean): Grupp => `${v}_${beh ? "beh" : "tyst"}`;
  for (const st of x.strackor) for (const T of x.timmar) {
    const trv = vaglagVid(x.vaglag.get(st.id), T);
    if (!trv) continue;
    const fkm = fordonskm(st, T), g = x.g.get(`${st.id}|${T}`);
    const in_ = (k: Grupp) => { s[k].sh++; s[k].fkm += fkm; };
    if (g) {
      const b = behalls(st.id, g), d = delAv(g.sk, x.grans);
      svar.g++; svar.gDel[d]++;
      for (const v of ["v4", "v8"] as const) if (b[v] !== g.varnar) { svar.oeniga[v][g.varnar ? 0 : 1]++; svar.delad[v][d][g.varnar ? 0 : 1]++; }
      if (trv === "normalt_vat") { for (const v of VARIANTER) in_(del(v, b[v])); if (b.v8 && !b.v4) in_("v8_utover_v4"); }   // #1070
    }
    in_(trv === "halka" ? "halka" : g ? "normalt_g" : "bas");
  }
  const kanda = new Set(x.strackor.map((st) => st.id)), raknade = new Set(x.timmar);
  for (const o of x.olyckor) {
    if (!kanda.has(o.seg) || !raknade.has(o.timme)) continue;
    const trv = vaglagVid(x.vaglag.get(o.seg), o.start), g = x.g.get(`${o.seg}|${o.timme}`);
    if (g) {
      const b = behalls(o.seg, g);
      svar.gOlyckor++;
      for (const v of VARIANTER) { if (!b[v]) svar.tystadeOlyckor[v]++; if (trv === "normalt_vat") s[del(v, b[v])].n++; }
      if (trv === "normalt_vat" && b.v8 && !b.v4) s.v8_utover_v4.n++;
    }
    if (!trv) svar.okantVaglag++; else s[trv === "halka" ? "halka" : g ? "normalt_g" : "bas"].n++;
  }
  return svar;
}

const f = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d).replace(".", ",") : "∞");
export function tabell(svar: Svar, drift: string): string[] {
  const rad = (namn: string, g: Summa, medKvot = true) => {
    const m = g.fkm / 1e6, [a, b] = poissonIntervall(g.n), k = medKvot ? kvot(g, svar.s.bas) : null;
    return `${namn} | ${g.sh} | ${f(m, 1)} | ${g.n} | ${m > 0 ? f(g.n / m) : "–"} | ${m > 0 ? `${f(a / m)}–${f(b / m)}` : "–"} | ${k ? `${f(k.kvot, 2)} (${f(k.nedre, 2)}–${f(k.ovre, 2)})` : "–"}`;
  };
  const namn: Record<Variant, string> = { drift: `Normalt, Våt i G, regeln i drift (${drift})`, v4: "Bredvid, V4 i efterhand", v8: "Bredvid, V8 i efterhand" };
  return ["Grupp | sträcktimmar | miljoner fordonskm | singelolyckor | per miljon fordonskm | 95 %-intervall | kvot mot basen (95 %-intervall)",
    rad("Normalt utan G (basen)", svar.s.bas, false), rad("Trafikverkets halka", svar.s.halka), rad("Normalt i G, alla följeord", svar.s.normalt_g),
    ...VARIANTER.flatMap((v) => [rad(`${namn[v]}: behållen`, svar.s[`${v}_beh`]), rad(`${namn[v]}: tystad`, svar.s[`${v}_tyst`])])];
}

/** DECISIONS #1070: whether what V8 adds beyond V4 lies clearly above the base, with #1009 punkt 6's own words for clearly and for too few.
 *  No threshold and no consequence: punkt 6 decides as before, on the rule in drift. */
export function tillaggsord(u: Summa, bas: Summa): string {
  if (u.n < MINST_TYSTADE) return `För få: ${u.n} singelolyckor i det tillagda, färre än ${MINST_TYSTADE}. Talen står utan slutsats.`;
  const k = kvot(u, bas);
  return k !== null && k.nedre > 1
    ? "Klart över basen: stationsvittnet bär egen förhöjd risk i perioden."
    : "Inte klart över basen: det är inte visat att det V8 lägger till utöver V4 bär förhöjd risk.";
}
/** DECISIONS #1070, written before the reading: (a) what V8 adds beyond V4 on Normalt, Våt, both counted afterwards, so that V4's kept
 *  hours are always among V8's, and (b) the warned traffic there. */
export function tillagg(s: Record<Grupp, Summa>): string[] {
  const m = (g: Summa) => g.fkm / 1e6, u = s.v8_utover_v4, [a, b] = poissonIntervall(u.n), q = kvot(u, s.bas);
  return [
    `(a) Det V8 lägger till utöver V4 på Normalt, Våt (V8 i efterhand behåller, V4 i efterhand tystar): ${u.sh} sträcktimmar, ${f(m(u), 1)} miljoner fordonskm, ${u.n} singelolyckor, ${m(u) > 0 ? `${f(u.n / m(u))} per miljon fordonskm (${f(a / m(u))}–${f(b / m(u))})` : "–"}, kvot mot basen ${q ? `${f(q.kvot, 2)} (${f(q.nedre, 2)}–${f(q.ovre, 2)})` : "–"}. ${tillaggsord(u, s.bas)}`,
    `(b) Varnad trafik på Normalt, Våt, miljoner fordonskm: den gamla regeln (hela G) ${f(m(s.drift_beh) + m(s.drift_tyst), 1)}, regeln i drift ${f(m(s.drift_beh), 1)}, V8 i efterhand ${f(m(s.v8_beh), 1)}, V4 i efterhand ${f(m(s.v4_beh), 1)}. V8 i efterhand varnar på ${s.v4_beh.fkm > 0 ? f(s.v8_beh.fkm / s.v4_beh.fkm, 1) : "–"} gånger V4:s trafik.`,
  ];
}

/** A day file from the bucket (sql/034, sql/063): the first line is the column names, then one JSON list per row. Returns the row count. */
export function lasDygn(text: string, falt: string[], ut: (v: any[]) => void): number {
  const rader = text.split("\n");
  if (!rader[0]) throw new Error("dygnsfilen saknar rubrikrad");
  const kol: string[] = JSON.parse(rader[0]);
  const i = falt.map((k) => { const n = kol.indexOf(k); if (n < 0) throw new Error(`dygnsfilen saknar kolumnen ${k}`); return n; });
  let antal = 0;
  for (let n = 1; n < rader.length; n++) {
    if (!rader[n]) continue;
    const r = JSON.parse(rader[n]);
    antal++; ut(i.map((k) => r[k]));
  }
  return antal;
}

export const utcDagar = (a: number, b: number): string[] => {
  const ut: string[] = [];
  for (let t = Math.floor(a / DYGN) * DYGN; t < b; t += DYGN) ut.push(new Date(t).toISOString().slice(0, 10));
  return ut;
};
const dagAv = (t: number) => new Date(t).toISOString().slice(0, 10);
const lagg = (m: Map<string, number[]>, k: string, t: number) => { const l = m.get(k); if (l) l.push(t); else m.set(k, [t]); };

async function huvud(): Promise<void> {
  const i = process.argv.indexOf("--period"), namn = i > 0 ? process.argv[i + 1] : "";
  if (!Object.hasOwn(PERIODER, namn)) throw new Error("ange --period prov-a eller --period kontroll");
  const P = PERIODER[namn];
  if (!farLasas(namn, Date.now())) throw new Error("perioden är inte slut: kontrolläsningen läses 22/12 (DECISIONS #1009 punkt 8), och ingenting av den läses i förväg");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL krävs");
  const FN = process.env.FN, KEY = process.env.KEY;
  if (!FN || !KEY) throw new Error("arkivdumpen krävs (FN, KEY)");
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
  await db.query("SET TimeZone = 'UTC'");
  try {
    const sek = (ms: number) => ms / 1000;
    const timmar: number[] = (await db.query(`SELECT extract(epoch FROM observed_at) * 1000 AS t FROM ny_kandidat_skugga_korning
      WHERE status = 'räknad' AND observed_at >= to_timestamp($1) AND observed_at < to_timestamp($2)
      GROUP BY observed_at HAVING min(korning) >= to_timestamp($3) ORDER BY 1`, [sek(P.fran), sek(P.till), sek(P.efter)])).rows.map((r: any) => Number(r.t));
    if (!timmar.length) throw new Error("inga räknade timmar i perioden");
    const T0 = timmar[0], T1 = timmar[timmar.length - 1] + H;

    // A booked day comes from the bucket, tested against the bookkeeping; the file's rows go to `ut`.
    const hamta = async (tabell: string, dag: string, bok: { rader: number; sha256: string }, falt: string[], ut: (v: any[]) => void) => {
      const fil = (await hamtaDomloggen([dag], FN, KEY, tabell)).get(dag);
      if (!fil) throw new Error(`${tabell} ${dag}: ingen fil i svaret`);
      if (createHash("sha256").update(fil.gz).digest("hex") !== bok.sha256) throw new Error(`${tabell} ${dag}: filens sha256 skiljer sig från bokföringen`);
      if (lasDygn(fil.text, falt, ut) !== bok.rader) throw new Error(`${tabell} ${dag}: filens radantal skiljer sig från bokföringen`);
    };
    const bokforda = async (tabell: string): Promise<Map<string, { rader: number; sha256: string }>> => new Map((tabell === "weather_observations"
      ? await db.query("SELECT dag::text AS dag, rader, sha256 FROM arkiv_export WHERE rader > 0")
      : await db.query("SELECT dag::text AS dag, rader, sha256 FROM arkiv_export_tabell WHERE tabell = $1 AND rader > 0", [tabell])).rows
      .map((r: any) => [String(r.dag), { rader: Number(r.rader), sha256: String(r.sha256) }]));

    // The decision log: the stretch-hours under the old rule (G).
    const domDagar = utcDagar(T0, T1), domBok = await bokforda("ny_kandidat_skugga");
    const iDb = new Map<string, number>((await db.query(`SELECT observed_at::date::text AS dag, count(*)::int AS n FROM ny_kandidat_skugga
      WHERE observed_at >= $1::date AND observed_at < $2::date + 1 GROUP BY 1`, [domDagar[0], domDagar[domDagar.length - 1]])).rows.map((r: any) => [String(r.dag), Number(r.n)]));
    const dbG = new Map<string, GRad>();
    for (const r of (await db.query(`SELECT segment_id, extract(epoch FROM observed_at) * 1000 AS t, extract(epoch FROM skriven_at) * 1000 AS sk,
        punkter, varnar, veto, torr, spridning, radar_mmh FROM ny_kandidat_skugga
      WHERE observed_at >= to_timestamp($1) AND observed_at < to_timestamp($2)
        AND coalesce(punkter, 0) - coalesce(veto, 0) - coalesce(torr, 0) - coalesce(spridning, 0) > 0`, [sek(T0), sek(T1)])).rows) {
      const t = Number(r.t), g = gRad({ t, sk: r.sk == null ? null : Number(r.sk), punkter: r.punkter, varnar: r.varnar, veto: r.veto, torr: r.torr, spridning: r.spridning, radar: r.radar_mmh });
      if (g) dbG.set(`${r.segment_id}|${t}`, g);
    }
    const g = new Map<string, GRad>(), urHinken = domDagar.filter((d) => domBok.has(d));
    for (const dag of urHinken) await hamta("ny_kandidat_skugga", dag, domBok.get(dag)!, ["segment_id", "observed_at", "skriven_at", "punkter", "varnar", "veto", "torr", "spridning", "radar_mmh"], (v) => {
      const t = Date.parse(String(v[1]));
      if (!Number.isFinite(t)) throw new Error("domloggens dygnsfil har en rad utan läsbar tid");
      if (t < T0 || t >= T1) return;
      const rad = gRad({ t, sk: v[2] == null ? null : Date.parse(String(v[2])), punkter: v[3], varnar: v[4], veto: v[5], torr: v[6], spridning: v[7], radar: v[8] });
      if (rad) g.set(`${v[0]}|${t}`, rad);
    });
    // Days in both places, row by row: the same G rows with the same warning, radar and write time.
    const bada = new Set(urHinken.filter((d) => iDb.get(d) === domBok.get(d)!.rader));
    const j = { lika: 0, olika: 0, baraFilen: 0, baraDatabasen: 0 };
    const samma = (a: GRad, b: GRad) => a.varnar === b.varnar && a.r60 === b.r60 && Math.abs(a.sk - b.sk) < 2;
    for (const [k, a] of g) { if (!bada.has(dagAv(Number(k.split("|")[1])))) continue; const b = dbG.get(k); if (!b) j.baraFilen++; else if (samma(a, b)) j.lika++; else j.olika++; }
    for (const k of dbG.keys()) if (bada.has(dagAv(Number(k.split("|")[1]))) && !g.has(k)) j.baraDatabasen++;
    const urDb = domDagar.filter((d) => !domBok.has(d));
    for (const [k, rad] of dbG) if (!domBok.has(dagAv(Number(k.split("|")[1])))) g.set(k, rad);
    const utanRader = domDagar.filter((d) => !domBok.has(d) && !iDb.has(d));

    // The radar and the stations: the six hours before the log's write time, so from six hours before the first hour.
    const A = T0 - FUKT_TIMMAR * H, B = Math.min(T1 + 3 * H, Date.now()), vaderDagar = utcDagar(A, B);
    const radar = new Map<string, number[]>(), fukt = new Map<string, number[]>();
    const kalla = async (tabell: string, falt: string[], tid: string, villkor: string, in_: (v: any[]) => void): Promise<[number, number]> => {
      const bok = await bokforda(tabell);
      let hink = 0, drift = 0;
      for (const dag of vaderDagar) {
        if (bok.has(dag)) { hink++; await hamta(tabell, dag, bok.get(dag)!, falt, in_); continue; }
        drift++;
        for (const r of (await db.query(`SELECT ${falt[0]} AS id, extract(epoch FROM ${tid}) * 1000 AS t FROM ${tabell}
          WHERE ${tid} >= $1::date AND ${tid} < $1::date + 1 AND ${villkor}`, [dag])).rows) in_([r.id, Number(r.t), true]);
      }
      return [hink, drift];
    };
    const inR = (m: Map<string, number[]>) => (id: unknown, t: number) => { if (t >= A && t < B) lagg(m, String(id), t); };
    const tidAv = (x: unknown) => (typeof x === "number" ? x : Date.parse(String(x)));
    const rKalla = await kalla("radar_precip", ["segment_id", "observed_at", "rate_mean_mmh"], "observed_at", `rate_mean_mmh >= ${RADAR_MMH}`,
      (v) => { if (v[2] === true || Number(v[2] ?? 0) >= RADAR_MMH) inR(radar)(v[0], tidAv(v[1])); });
    const sKalla = await kalla("weather_observations", ["station_id", "sample_time", "rain_sum_mm", "snow_wateq_mm"], "sample_time", "(rain_sum_mm > 0 OR snow_wateq_mm > 0)",
      (v) => { if (v[2] === true || Number(v[2] ?? 0) > 0 || Number(v[3] ?? 0) > 0) inR(fukt)(v[0], tidAv(v[1])); });
    // #1069: the rain and snow rows saved whole before the thinning reaches them (sql/162). The table is missing before the migration.
    let sparat: Sparat | null = null, sparade = 0;
    if ((await db.query("SELECT to_regclass('public.vat_stationsnederbord') AS t")).rows[0].t) {
      const o = (await db.query("SELECT extract(epoch FROM min(sample_time)) * 1000 AS fran, extract(epoch FROM max(sample_time)) * 1000 AS till FROM vat_stationsnederbord")).rows[0];
      if (o.fran != null) sparat = { fran: Number(o.fran), till: Number(o.till) };
      for (const r of (await db.query(`SELECT station_id, extract(epoch FROM sample_time) * 1000 AS t FROM vat_stationsnederbord
        WHERE sample_time >= to_timestamp($1) AND sample_time < to_timestamp($2)`, [sek(A), sek(B)])).rows) { sparade++; inR(fukt)(r.station_id, Number(r.t)); }
    }
    for (const l of radar.values()) l.sort((a, b) => a - b);
    for (const [st, l] of fukt) fukt.set(st, unika(l.sort((a, b) => a - b)));
    // #1068: the thinning's limit, read after the station rows, so that a run during the load can only make the whole part smaller.
    // Without a successful run in pg_cron's log the limit is unknown, and every G hour counts as thinned.
    const klar = (await db.query(`SELECT extract(epoch FROM max(d.end_time)) * 1000 AS t FROM cron.job_run_details d JOIN cron.job j ON j.jobid = d.jobid
      WHERE j.jobname = 'halkvakt-gallring' AND d.status = 'succeeded'`)).rows[0]?.t;
    const gallring = klar == null ? Infinity : gallringensGrans(Number(klar)), grans = helFran(gallring, sparat);
    const par = new Map<string, string[]>();
    for (const r of (await db.query("SELECT segment_id, station_id FROM vat_stationspar")).rows) { const l = par.get(String(r.segment_id)); if (l) l.push(String(r.station_id)); else par.set(String(r.segment_id), [String(r.station_id)]); }

    // Trafikverket's road condition: every row after the start, and the last row before it per stretch. F1 is the season facit's (kvalitetstavlan.ts).
    const vaglag = new Map<string, { fr: number; trv: Trv }[]>();
    for (const r of (await db.query(`WITH seg AS (SELECT segment_id FROM road_conditions WHERE geom IS NOT NULL AND NOT deleted),
      c AS (SELECT h.segment_id, h.condition_code, h.condition_info, h.modified_time, h.deleted FROM road_condition_history h
              WHERE NOT h.deleted AND h.modified_time > to_timestamp($1)
            UNION ALL
            SELECT b.* FROM seg CROSS JOIN LATERAL (SELECT h.segment_id, h.condition_code, h.condition_info, h.modified_time, h.deleted
              FROM road_condition_history h WHERE h.segment_id = seg.segment_id AND NOT h.deleted AND h.modified_time <= to_timestamp($1)
              ORDER BY h.modified_time DESC LIMIT 1) b)
      SELECT c.segment_id, extract(epoch FROM c.modified_time) * 1000 AS fr,
             CASE WHEN ${F1_SQL} THEN 'halka' WHEN 'Våt' = ANY (c.condition_info) THEN 'normalt_vat' ELSE 'normalt_ovrigt' END AS trv
      FROM c ORDER BY 1, 2`, [sek(T0)])).rows) { const l = vaglag.get(String(r.segment_id)), x = { fr: Number(r.fr), trv: r.trv as Trv }; if (l) l.push(x); else vaglag.set(String(r.segment_id), [x]); }

    // The stretches with length, and ÅDT where there is one. The night's traffic is a whole number, as read 1/12.
    const adt = new Map((JSON.parse(readFileSync(new URL("../../data/vagdata/segment.json", import.meta.url), "utf8")).rader as any[]).map((r) => [String(r.id), r]));
    const strackor: Stracka[] = (await db.query("SELECT segment_id, ST_Length(geom::geography) / 1000.0 AS km FROM road_conditions WHERE geom IS NOT NULL AND NOT deleted")).rows.map((r: any) => {
      const a = adt.get(String(r.segment_id)), A_ = a?.adt_fordon ?? null;
      return { id: String(r.segment_id), km: Number(r.km), adt: A_, natt: A_ ? Math.round(A_ * nattAndel(A_, a.adt_lastbilar ?? 0, a.adt_latta_22_06)) : 0 };
    });

    // The single accidents without duplicates, within 100 m of a stretch, in the K layer's hour.
    const rader = (await db.query(`SELECT a.detalj->>'segment' AS seg, (a.detalj->>'km')::float8 AS km, extract(epoch FROM f.start_time) * 1000 AS start,
        extract(epoch FROM date_trunc('hour', (k.detalj->>'timme')::timestamptz)) * 1000 AS timme
      FROM olycksfacit f
      LEFT JOIN olycksfacit_lager a ON a.deviation_id = f.deviation_id AND a.lager = 'A1'
      LEFT JOIN olycksfacit_lager k ON k.deviation_id = f.deviation_id AND k.lager = 'K'
      WHERE f.dubblett_av IS NULL AND coalesce(f.art, olycksart(f.message)) = 'ett fordon' AND f.start_time >= to_timestamp($1)`, [sek(P.fran)])).rows;
    const nara = rader.filter((r: any) => r.seg && r.km != null && Number(r.km) <= OLYCKA_KM), medTimme = nara.filter((r: any) => r.timme != null);
    const olyckor = medTimme.map((r: any) => ({ seg: String(r.seg), timme: Number(r.timme), start: Number(r.start) }));

    const svar = rakna({ timmar, strackor, vaglag, g, radar, par, fukt, grans, olyckor });
    const s = svar.s, antal = (l: Map<string, number[]>) => [...l.values()].reduce((a, x) => a + x.length, 0), pct = (a: number, b: number) => (b ? f((100 * a) / b, 1) : "–");
    console.log(`KONTROLLÄSNINGEN AV V8 (DECISIONS #1009) — perioden ${namn}: ${P.ord}`);
    console.log(`${new Date(T0).toISOString().slice(0, 16)}Z till ${new Date(T1).toISOString().slice(0, 16)}Z, ${timmar.length} räknade timmar. Regeln i drift: ${P.drift}. Bara läsning.`);
    console.log(`Domloggen: ${urHinken.length} dygn ur hinken (radantal och sha256 lika med bokföringen), ${urDb.length} ur databasen${utanRader.length ? `; utan rader på något ställe: ${utanRader.join(", ")}` : ""}. ${g.size} G-rader.`);
    console.log(`Dygn på båda ställena: ${bada.size}. Rad för rad: ${j.lika} lika, ${j.olika} olika, ${j.baraFilen} bara i filen, ${j.baraDatabasen} bara i databasen.`);
    console.log(`Radarn: ${rKalla[0]} dygn ur hinken, ${rKalla[1]} ur databasen, ${antal(radar)} rader med minst ${f(RADAR_MMH, 1)} mm/h. Stationerna: ${sKalla[0]} dygn ur hinken, ${sKalla[1]} ur databasen, ${antal(fukt)} rader med regn eller snö; ${par.size} sträckor med en station inom 15 km.`);
    console.log(`Sträckor: ${strackor.length}, varav ${strackor.filter((x) => x.adt == null).length} utan ÅDT (deras olyckor räknas, inte deras trafik). Väglagsrader från periodens start till nu: ${[...vaglag.values()].reduce((a, x) => a + x.length, 0)}.`);
    console.log(`Singelolyckor från periodens start till nu: ${rader.length} utan dubbletter, ${nara.length} inom 100 m från en sträcka, ${medTimme.length} med K-lagrets timme; väglaget okänt vid starten för ${svar.okantVaglag}.`);
    console.log("");
    for (const l of tabell(svar, P.drift)) console.log(l);
    console.log("");
    const nv = s.drift_beh.sh + s.drift_tyst.sh;
    console.log(`G: ${svar.g} sträcktimmar, ${nv} på Normalt, Våt. Behållna där: regeln i drift ${s.drift_beh.sh} (${pct(s.drift_beh.sh, nv)} %), V4 i efterhand ${s.v4_beh.sh} (${pct(s.v4_beh.sh, nv)} %), V8 i efterhand ${s.v8_beh.sh} (${pct(s.v8_beh.sh, nv)} %).`);
    console.log(`Singelolyckor under G, alla väglag: ${svar.gOlyckor}. Tystade: regeln i drift ${svar.tystadeOlyckor.drift}, V4 i efterhand ${svar.tystadeOlyckor.v4}, V8 i efterhand ${svar.tystadeOlyckor.v8}.`);
    const v = P.drift === "V8" ? "v8" : "v4", [a, b] = svar.oeniga[v];
    console.log(`Kontrollen (punkt 5): ${P.drift} räknad i efterhand och domloggens varnar > 0 är oeniga på ${a + b} av ${svar.g} G-timmar (${pct(a + b, svar.g)} %): ${a} där loggen varnar och efterhandsräkningen tiger, ${b} tvärtom.`);
    const ht = halvtimmar(fukt, grans), utc = (t: number) => `${new Date(t).toISOString().slice(0, 16)}Z`;
    console.log(Number.isFinite(gallring)
      ? `Delad efter gallringen (DECISIONS #1068): stationsrader äldre än ${GALLRING_DYGN} dygn gallrades senast ${utc(Number(klar))} till en rad per station och halvtimme, så raderna är hela från ${utc(gallring)}.`
      : "Delad efter gallringen (DECISIONS #1068): gallringens senaste lyckade körning står inte i körloggen, så alla G-timmar räknas som gallrade.");
    console.log(sparat === null
      ? "  Sparade rader (DECISIONS #1069): tabellen vat_stationsnederbord saknas eller är tom, så gallringens gräns gäller."
      : grans < gallring
        ? `  Sparade rader (DECISIONS #1069): raderna med regn eller snö är sparade hela från ${utc(sparat.fran)} till ${utc(sparat.till)}, ${sparade} rader i fönstret. Delningen görs vid ${utc(grans)}.`
        : `  Sparade rader (DECISIONS #1069): sparade från ${utc(sparat.fran)} till ${utc(sparat.till)}, ${sparade} rader i fönstret. De flyttar inte gränsen: ${!Number.isFinite(gallring) ? "gallringens gräns är okänd" : sparat.till >= gallring ? "de börjar efter gallringens gräns" : "de når inte fram till gallringens gräns"}.`);
    for (const d of DELAR) {
      const [c, e] = svar.delad[v][d], n = svar.gDel[d];
      console.log(`  ${d === "ogallrad" ? "Ogallrade (G-timmar vars sex timmar ligger efter gränsen)" : "Gallrade"}: oeniga på ${c + e} av ${n} G-timmar (${pct(c + e, n)} %): ${c} där loggen varnar och efterhandsräkningen tiger, ${e} tvärtom.`);
    }
    console.log(`  Stationernas halvtimmar med mer än en rad med regn eller snö: ${ht.ogallrad[0]} av ${ht.ogallrad[1]} efter gränsen, ${ht.gallrad[0]} av ${ht.gallrad[1]} före (en gallrad halvtimme har en rad, utom givarrader som sparas för #75).`);
    const pd = dygnsHalvtimmar(fukt, grans);
    if (pd.length) console.log(`  Per dygn efter gränsen, halvtimmar med mer än en rad av alla: ${pd.map(([d, a, b]) => `${d.slice(5)} ${pct(a, b)} % (${a}/${b})`).join(", ")}.`);
    console.log(P.drift === "V8"
      ? "  Förväntan, skriven 7/12 före läsningen: nära noll oeniga i den ogallrade delen, och i den gallrade bara åt ett håll (loggen varnar, efterhandsräkningen tiger)."
      : "  Regeln i drift var V4, som inte läser stationerna: båda delarna ska vara noll.");
    if (namn === "kontroll") { console.log("\nUtfallet enligt förregistreringens punkt 6:"); for (const l of utfall(s.drift_beh, s.drift_tyst, s.bas)) console.log(`  ${l}`); console.log("  Läsningen ändrar ingen regel. Bengt och Axel avgör."); }
    else console.log("\nBokfört 1/12 för samma period (DECISIONS #1008): 104 timmar; basen 0,163 (32 olyckor), Trafikverkets halka 0,196 (21); V4 behållen 0 (0) och tystad 0,197 (12); V8 behållen 0,298 (5) och tystad 0,149 (7); G på Normalt, Våt 14 646 sträcktimmar, V4 behöll 903; kontrollen 0 oeniga.");
    console.log("\nTillägget (DECISIONS #1070), skrivet 7/12 före läsningen. Ingen tröskel och ingen följd: punkt 6 avgör som förut.");
    for (const l of tillagg(s)) console.log(`  ${l}`);
    console.log(namn === "kontroll"
      ? "  Förväntan, skriven 7/12 före läsningen: kvoten för det tillagda omkring 1,5 och inte klart över basen, och V8 varnar på två till fyra gånger V4:s trafik."
      : "  Ur läsningen 1/12 för samma period (DB-knappen 46597496721): 5 singelolyckor på 14,0 miljoner fordonskm utöver V4, och V8 16,8 mot V4 2,8 miljoner fordonskm.");
    if (j.olika || j.baraFilen || j.baraDatabasen) throw new Error("domloggen i hinken och i databasen skiljer sig på ett dygn som finns på båda ställena");
  } finally { await db.end(); }
}

// ── Självprovet: påhittade data, inga tal ur driften ─────────────────────────────────────────────────────────────────────────
function lasarprov(): boolean {
  let ok = true;
  const k = (namn: string, fick: unknown, vantat: unknown) => {
    const lika = JSON.stringify(fick) === JSON.stringify(vantat); if (!lika) ok = false;
    console.log(`  ${lika ? "ok" : "FEL"}: ${namn}${lika ? "" : ` — fick ${JSON.stringify(fick)}, väntat ${JSON.stringify(vantat)}`}`);
  };
  console.log("LÄSARPROV — kontrolläsningen av V8 (DECISIONS #1009)\n");
  const M = 60_000, T = Date.parse("2026-12-10T10:00:00Z"), r3 = (x: number) => Math.round(x * 1000) / 1000;
  k("kontrollperioden läses inte före 21/12 24.00 svensk tid; provperioden får läsas", [farLasas("kontroll", Date.parse("2026-12-21T22:59:59Z")), farLasas("kontroll", Date.parse("2026-12-21T23:00:00Z")), farLasas("prov-a", 0)], [false, true, true]);
  k("provperioden är 104 timmar, och kontrollperioden slutar 21/12 24.00 svensk tid", [(PERIODER["prov-a"].till - PERIODER["prov-a"].fran) / H, new Date(PERIODER.kontroll.till).toISOString()], [104, "2026-12-21T23:00:00.000Z"]);
  k("fönstret: exakt 6 h före räknas inte, skrivtiden räknas, efter den inte", [inom([T - 6 * H], T), inom([T - 6 * H + 1], T), inom([T], T), inom([T + 1], T), inom(undefined, T)], [false, true, true, false, false]);
  const iv = [{ fr: T, trv: "normalt_vat" as Trv }, { fr: T + H, trv: "halka" as Trv }];
  k("väglaget: före första raden okänt, radens egen tid gäller, sista raden gäller framåt", [vaglagVid(iv, T - 1), vaglagVid(iv, T), vaglagVid(iv, T + H - 1), vaglagVid(iv, T + H), vaglagVid(iv, T + 9 * H), vaglagVid(undefined, T)].map((x) => x ?? "okänt"), ["okänt", "normalt_vat", "normalt_vat", "halka", "halka", "okänt"]);
  const rad = (o: object) => gRad({ t: T, sk: null, punkter: 3, varnar: 0, veto: 0, torr: 0, spridning: 0, radar: null, ...o });
  k("G: punkter − veto − torr − spridning > 0", [rad({ veto: 1, torr: 1, spridning: 1 }), rad({ veto: 1, torr: 1 }) !== null, rad({ veto: 3 }), rad({ torr: 3 }), rad({ spridning: 3 }), rad({ punkter: null })], [null, true, null, null, null, null]);
  k("G-raden: skrivtiden faller tillbaka på 50 minuter, radarn från 0,1 mm/h, varningen från varnar > 0", [rad({}), rad({ sk: T + 7, radar: "0.10", varnar: 2 }), rad({ radar: 0.09 })!.r60],
    [{ sk: T + 50 * M, r60: false, varnar: false }, { sk: T + 7, r60: true, varnar: true }, false]);
  k("natten frågas på timmen efter (UTC+1 i december)", [arNatt(Date.parse("2026-12-10T20:00:00Z")), arNatt(Date.parse("2026-12-10T19:00:00Z")), arNatt(Date.parse("2026-12-10T03:00:00Z")), arNatt(Date.parse("2026-12-10T04:00:00Z"))], [true, false, true, false]);
  const S: Stracka = { id: "A", km: 2, adt: 1600, natt: 80 };
  k("fordonskm: natt, dag och utan ÅDT", [fordonskm(S, Date.parse("2026-12-10T23:00:00Z")), fordonskm(S, T), fordonskm({ ...S, adt: null }, T)], [20, 190, 0]);
  k("binomialintervallet: 5 av 10, 0 av 10 och 10 av 10", [binomIntervall(5, 10), binomIntervall(0, 10), binomIntervall(10, 10)].map((x) => x.map(r3)), [[0.187, 0.813], [0, 0.308], [0.692, 1]]);
  const q = kvot({ sh: 0, fkm: 2e6, n: 5 }, { sh: 0, fkm: 4e6, n: 5 })!;
  k("kvoten mot basen: 5 på 2 miljoner fordonskm mot 5 på 4 miljoner", [q.kvot, r3(q.nedre), r3(q.ovre)], [2, 0.46, 8.69]);
  k("kvoten: ingen trafik eller inga olyckor ger ingen kvot", [kvot({ sh: 0, fkm: 0, n: 1 }, { sh: 0, fkm: 1, n: 1 }), kvot({ sh: 0, fkm: 1, n: 0 }, { sh: 0, fkm: 1, n: 0 })], [null, null]);
  const bas = { sh: 0, fkm: 100e6, n: 100 }, u = (b: number, t: number) => utfall({ sh: 0, fkm: 10e6, n: b }, { sh: 0, fkm: 10e6, n: t }, bas).map((x) => x.split(":")[0].split(" ").slice(0, 3).join(" "));
  k("utfallet: färre än 10 tystade är oavgjort", u(30, 9), ["OAVGJORT"]);
  k("utfallet: tystad nära basen och behållen klart över, V8 står kvar", u(30, 10), ["V8 står kvar"]);
  k("utfallet: tystad klart över basen", u(30, 30), ["Den tystade delen"]);
  k("utfallet: behållen inte klart över basen", u(12, 10), ["Den behållna delen"]);
  k("utfallet: båda samtidigt", u(12, 30), ["Den tystade delen", "Den behållna delen"]);
  const ut: unknown[] = [];
  k("dygnsfilen: rubriken väljer kolumnerna, tomma rader hoppas över, och antalet räknas", [lasDygn('["a","b","c"]\n[1,2,3]\n\n[4,5,6]\n', ["c", "a"], (v) => ut.push(v)), ut], [2, [[3, 1], [6, 4]]]);
  k("dygnsfilen: en saknad kolumn fäller", (() => { try { lasDygn('["a"]\n[1]\n', ["b"], () => {}); return "läst"; } catch (e) { return (e as Error).message; } })(), "dygnsfilen saknar kolumnen b");
  k("dygnen i UTC", utcDagar(Date.parse("2026-12-01T08:00:00Z"), Date.parse("2026-12-03T00:00:00Z")), ["2026-12-01", "2026-12-02"]);
  const G = Date.parse("2026-12-15T03:15:20Z"), hh = Date.parse("2026-12-15T03:00:00Z");
  k("gallringens gräns: sju dygn före jobbets slut", new Date(gallringensGrans(Date.parse("2026-12-22T03:15:20Z"))).toISOString(), "2026-12-15T03:15:20.000Z");
  k("delen: sex timmar efter gränsen är ogallrad, en millisekund tidigare gallrad, och en okänd gräns ger gallrad", [delAv(G + 6 * H, G), delAv(G + 6 * H - 1, G), delAv(G + 99 * DYGN, Infinity)], ["ogallrad", "gallrad", "gallrad"]);
  k("halvtimmarna: fler än en rad räknas per station och halvtimme, på var sin sida om gränsen, och två halvtimmar i samma timme är två",
    halvtimmar(new Map([["S1", [hh - 20 * M, hh - 10 * M, G - 1, G, G + M]], ["S2", [hh - 20 * M, hh + 20 * M, hh + 40 * M]]]), G), { ogallrad: [1, 3], gallrad: [1, 3] });
  k("samma rad från två håll räknas en gång, och rader en sekund isär är två (#1069)", unika([1000, 1000, 1000.4, 5000, 6000, 6000]), [1000, 5000, 6000]);
  k("hel från (#1069): utan sparade rader gäller gallringens gräns; når de sparade fram gäller deras första rad; når de inte fram, börjar de efter gränsen eller är gränsen okänd, står den kvar",
    [helFran(G, null), helFran(G, { fran: G - 5 * DYGN, till: G }), helFran(G, { fran: G - 5 * DYGN, till: G - 1 }), helFran(G, { fran: G + H, till: G + DYGN }), helFran(Infinity, { fran: 0, till: G })],
    [G, G - 5 * DYGN, G, G, Infinity]);
  const d16 = Date.parse("2026-12-16T10:00:00Z");
  k("per dygn efter gränsen (#1069): halvtimmar med fler än en rad av alla, per station och UTC-dygn, och rader före gränsen räknas inte",
    dygnsHalvtimmar(new Map([["S1", [hh - 20 * M, G, G + M, d16]], ["S2", [hh + 40 * M, d16, d16 + 10 * M, d16 + 2 * H]]]), G), [["2026-12-15", 1, 2], ["2026-12-16", 1, 3]]);

  // Four stretches and three hours in the day. A is Normalt, Våt and turns slippery in the third hour, B has no ÅDT, C is Normalt, Våt.
  const [T1, T2, T3] = [T, T + H, T + 2 * H], sk = (t: number) => t + 50 * M, nv = (fr: number): { fr: number; trv: Trv } => ({ fr, trv: "normalt_vat" });
  const svar = rakna({
    timmar: [T1, T2, T3],
    strackor: [S, { id: "B", km: 1, adt: null, natt: 0 }, { ...S, id: "C" }, { ...S, id: "E" }],   // E has no road condition and is not in the grid
    vaglag: new Map([["A", [nv(T1 - 10 * H), { fr: T3, trv: "halka" }]], ["B", [{ fr: T1 - 10 * H, trv: "normalt_ovrigt" }]], ["C", [nv(T1 - 10 * H)]], ["D", [nv(T1 - 10 * H)]]]),
    g: new Map([[`A|${T1}`, { sk: sk(T1), r60: true, varnar: true }],          // the radar within 60 minutes: kept by all
                [`A|${T2}`, { sk: sk(T2), r60: false, varnar: false }],        // only a station, five hours before: V8 keeps it, V4 and the log do not
                [`A|${T3}`, { sk: sk(T3), r60: false, varnar: true }],         // the same station row is now exactly six hours old: nobody keeps it afterwards
                [`C|${T1}`, { sk: sk(T1), r60: false, varnar: false }],        // the radar one hour before: V4 and V8 keep it, the log does not
                [`D|${T1}`, { sk: sk(T1), r60: true, varnar: true }]]),        // not a stretch of the grid
    radar: new Map([["A", [sk(T2) - 7 * H]], ["C", [sk(T1) - H]]]),
    par: new Map([["A", ["S1", "S2"]]]),
    fukt: new Map([["S1", [sk(T2) - 5 * H]]]),
    grans: sk(T2) - FUKT_TIMMAR * H,                           // the first hour's six hours reach back before the limit, the others' do not
    olyckor: [{ seg: "A", timme: T1, start: T1 + 10 * M },     // Normalt, Våt in G: kept by all
              { seg: "A", timme: T2, start: T2 + 5 * M },      // Normalt, Våt in G: silenced by the log and V4, kept by V8
              { seg: "B", timme: T1, start: T1 },              // the base, on a stretch without ÅDT
              { seg: "X", timme: T1, start: T1 },              // unknown stretch
              { seg: "A", timme: T1 - 5 * H, start: T1 },      // not a counted hour
              { seg: "A", timme: T3, start: T3 + 1 },          // slippery at the start
              { seg: "A", timme: T2, start: T3 + M },          // the K hour is T2, but the road is slippery at the start
              { seg: "C", timme: T1, start: T1 - 11 * H }],    // no road condition at the start
  });
  const sh = (gr: Grupp[]) => gr.map((x) => svar.s[x].sh), n = (gr: Grupp[]) => gr.map((x) => svar.s[x].n);
  k("räkningen: sträcktimmarna i basen, halkan och Normalt i G", sh(["bas", "halka", "normalt_g"]), [5, 1, 3]);
  k("räkningen: fordonskm i basen (sträckan utan ÅDT bär ingen trafik), halkan och Normalt i G", [svar.s.bas.fkm, svar.s.halka.fkm, svar.s.normalt_g.fkm], [380, 190, 570]);
  k("räkningen: behållen och tystad på Normalt, Våt per variant", sh(["drift_beh", "drift_tyst", "v4_beh", "v4_tyst", "v8_beh", "v8_tyst"]), [1, 2, 2, 1, 3, 0]);
  k("räkningen: olyckorna i basen, halkan och Normalt i G", n(["bas", "halka", "normalt_g"]), [1, 2, 2]);
  k("räkningen: olyckorna på Normalt, Våt per variant", n(["drift_beh", "drift_tyst", "v4_beh", "v4_tyst", "v8_beh", "v8_tyst"]), [1, 1, 1, 1, 2, 0]);
  k("räkningen: G-timmarna och kontrollen (loggen varnar men varianten tiger, och tvärtom)", [svar.g, svar.oeniga.v4, svar.oeniga.v8], [4, [1, 1], [1, 2]]);
  k("räkningen: G-timmarna och kontrollen per del (#1068)", [svar.gDel, svar.delad], [{ ogallrad: 2, gallrad: 2 }, { v4: { ogallrad: [1, 0], gallrad: [0, 1] }, v8: { ogallrad: [1, 1], gallrad: [0, 1] } }]);
  k("räkningen: olyckorna under G, de tystade per variant och väglaget okänt", [svar.gOlyckor, svar.tystadeOlyckor, svar.okantVaglag], [5, { drift: 3, v4: 3, v8: 1 }, 1]);

  // #1070: what V8 adds beyond V4. In the grid above, A's second hour is the only one V8 keeps and V4 silences, with one accident on Normalt, Våt.
  const tl = svar.s.v8_utover_v4, v4b = svar.s.v4_beh, v8b = svar.s.v8_beh;
  k("tillägget (#1070): det V8 lägger till utöver V4 är timmen med bara en station, med dess trafik och dess olycka", [tl.sh, tl.fkm, tl.n], [1, 190, 1]);
  k("tillägget (#1070): V4:s behållna och det tillagda är tillsammans V8:s behållna", [v4b.sh + tl.sh, v4b.fkm + tl.fkm, v4b.n + tl.n], [v8b.sh, v8b.fkm, v8b.n]);
  // Four stretches in G, each with an accident. Only a station keeps the first three: Normalt, Våt, slippery, and Normalt with other
  // words. The fourth is Normalt, Våt without a station, so V8 silences it too. Only the first counts.
  const fyra = ["N", "H", "O", "U"], lag: Trv[] = ["normalt_vat", "halka", "normalt_ovrigt", "normalt_vat"];
  const bara = rakna({
    timmar: [T1], strackor: fyra.map((id) => ({ ...S, id })), vaglag: new Map(fyra.map((id, i) => [id, [{ fr: T1 - H, trv: lag[i] }]])),
    g: new Map(fyra.map((id) => [`${id}|${T1}`, { sk: sk(T1), r60: false, varnar: true }])),
    radar: new Map(), par: new Map(fyra.slice(0, 3).map((id) => [id, ["S1"]])), fukt: new Map([["S1", [sk(T1) - H]]]), grans: 0,
    olyckor: fyra.map((id) => ({ seg: id, timme: T1, start: T1 })),
  }).s.v8_utover_v4;
  k("tillägget (#1070): bara Normalt, Våt som V8 behåller räknas: inte halka, inte Normalt med andra följeord och inte det som båda tystar", [bara.sh, bara.fkm, bara.n], [1, 190, 1]);
  const ord = (antal: number) => tillaggsord({ sh: 0, fkm: 10e6, n: antal }, bas).split(":")[0];
  k("tillägget (#1070): färre än 10 olyckor ger ingen slutsats, och klart över kräver att kvotens nedre gräns är över 1", [ord(9), ord(10), ord(12), ord(30)], ["För få", "Inte klart över basen", "Inte klart över basen", "Klart över basen"]);
  // The expected interval and ratio are counted outside this file: exact Poisson for 30, and the exact conditional binomial for 30 against 100.
  const sum = (a: number, fkm: number, antal: number): Summa => ({ sh: a, fkm, n: antal });
  const ts = { ...svar.s, bas, v8_utover_v4: sum(50, 10e6, 30), v4_beh: sum(20, 5e6, 9), v8_beh: sum(70, 15e6, 39), drift_beh: sum(68, 14e6, 38), drift_tyst: sum(100, 26e6, 20) };
  k("tillägget (#1070): raden (a) med antal, takt, intervall och kvot mot basen, och raden (b) med den varnade trafiken", tillagg(ts), [
    "(a) Det V8 lägger till utöver V4 på Normalt, Våt (V8 i efterhand behåller, V4 i efterhand tystar): 50 sträcktimmar, 10,0 miljoner fordonskm, 30 singelolyckor, 3,000 per miljon fordonskm (2,024–4,283), kvot mot basen 3,00 (1,93–4,55). Klart över basen: stationsvittnet bär egen förhöjd risk i perioden.",
    "(b) Varnad trafik på Normalt, Våt, miljoner fordonskm: den gamla regeln (hela G) 40,0, regeln i drift 14,0, V8 i efterhand 15,0, V4 i efterhand 5,0. V8 i efterhand varnar på 3,0 gånger V4:s trafik.",
  ]);
  const tom = tillagg({ ...ts, v8_utover_v4: sum(0, 0, 0), v4_beh: sum(0, 0, 0) });
  k("tillägget (#1070): utan trafik i det tillagda och utan V4 står streck", [tom[0].includes("0 singelolyckor, –, kvot mot basen –. För få"), tom[1].endsWith("varnar på – gånger V4:s trafik.")], [true, true]);

  // #1068: one stretch and one station with a row every ten minutes. Drift counted on whole rows. Afterwards the rows before the limit are
  // thinned as in sql/044: the last row of each half hour stays. R1 and R3 are not the last of their half hours and are lost, R3 less than
  // six hours before the limit. R2 is the last of its half hour and stays. R4 is after the limit and stays.
  const Gr = Date.parse("2026-12-15T03:15:00Z"), z = (s: string) => Date.parse(`2026-12-${s}:00Z`);
  const R = [z("14T17:10"), z("14T20:20"), z("15T02:10"), z("15T12:10")];
  const hela: number[] = []; for (let t = z("14T06:00"); t < z("15T20:00"); t += 10 * M) hela.push(t);
  const halv = (t: number) => Math.floor(t / (H / 2));
  const kvar = hela.filter((t, i) => t >= Gr || i === hela.length - 1 || hela[i + 1] >= Gr || halv(hela[i + 1]) !== halv(t));
  const timmar: number[] = []; for (let t = z("14T12:00"); t < z("15T20:00"); t += H) timmar.push(t);
  const efter = rakna({
    timmar, strackor: [{ ...S, id: "P" }], vaglag: new Map([["P", [nv(z("14T00:00"))]]]),
    g: new Map(timmar.map((t) => [`P|${t}`, { sk: sk(t), r60: false, varnar: inom(R, sk(t)) }])),
    radar: new Map(), par: new Map([["P", ["S"]]]), fukt: new Map([["S", R.filter((t) => kvar.includes(t))]]), grans: Gr, olyckor: [],
  });
  k("gallringen i provet: de två regnraderna som inte är sist i sin halvtimme före gränsen försvinner", R.map((t) => kvar.includes(t)), [false, true, false, true]);
  k("kontrollen efter gallringen: noll oeniga i den ogallrade delen, och i den gallrade bara där loggen varnar och efterhandsräkningen tiger",
    [efter.gDel, efter.delad.v8, efter.oeniga.v8], [{ ogallrad: 11, gallrad: 21 }, { ogallrad: [0, 0], gallrad: [9, 0] }, [9, 0]]);
  // #1069: the same stretch, with rain rows saved before the thinning. All four saved: they reach the limit, so the rows together are whole
  // from the first saved row, the split is made there, and the control is silent. Only the first two saved (the job stood still): they do not
  // reach the limit, the split stays at the thinning's limit, and R3, lost in the thinning and never saved, is the only disagreement left.
  const medSparade = (sparade: number[]) => {
    const sp: Sparat = { fran: sparade[0], till: sparade[sparade.length - 1] };
    return rakna({
      timmar, strackor: [{ ...S, id: "P" }], vaglag: new Map([["P", [nv(z("14T00:00"))]]]),
      g: new Map(timmar.map((t) => [`P|${t}`, { sk: sk(t), r60: false, varnar: inom(R, sk(t)) }])),
      radar: new Map(), par: new Map([["P", ["S"]]]), fukt: new Map([["S", unika([...R.filter((t) => kvar.includes(t)), ...sparade].sort((a, b) => a - b))]]),
      grans: helFran(Gr, sp), olyckor: [],
    });
  };
  const alla = medSparade(R), tva = medSparade(R.slice(0, 2));
  k("kontrollen med sparade rader (#1069): alla fyra sparade ger noll oeniga, och delningen flyttar till den första sparade raden",
    [alla.gDel, alla.delad.v8, alla.oeniga.v8], [{ ogallrad: 21, gallrad: 11 }, { ogallrad: [0, 0], gallrad: [0, 0] }, [0, 0]]);
  k("kontrollen med sparade rader (#1069): når de sparade inte fram till gallringens gräns står delningen kvar, och bara den förlorade raden skiljer",
    [tva.gDel, tva.delad.v8, tva.oeniga.v8], [{ ogallrad: 11, gallrad: 21 }, { ogallrad: [0, 0], gallrad: [6, 0] }, [6, 0]]);
  k("tabellen: en rubrik och nio rader, basen utan kvot", [tabell(svar, "V8").length, tabell(svar, "V8")[1].endsWith("| –"), tabell(svar, "V8")[4].startsWith("Normalt, Våt i G, regeln i drift (V8): behållen | 1 | ")], [10, true, true]);
  console.log(ok ? "\nLÄSARPROVET OK" : "\nLÄSARPROVET FÄLLER");
  return ok;
}

if (process.argv.includes("--lasarprov")) process.exit(lasarprov() ? 0 : 1);
else if (import.meta.url === `file://${process.argv[1]}`) huvud().catch((e) => { console.error(`fel: ${e instanceof Error ? e.message.split("\n")[0] : "okänt"}`); process.exit(1); });
