// Viltsträckans backtest med trafikflödet (kort #688, DECISIONS #1130, Bengt 14/12 2026).
//
// FÖRREGISTRERAT i DECISIONS #1130 innan flödet knöts till olyckorna. Skriptet räknar det som står där:
//   1 underlaget   det i #1024, läst av samma funktion; lyftet per provår ska bli det i #1025, annars stannar läsningen
//   2 flödet       punkter med högst 50 m mellan sig längs länken tar närmaste trafikrad inom 15 m; en syskonrad bär sin
//                  riktnings flöde och räknas gånger två; en rad under 10 fordon per dygn räknas inte; en länk har flöde
//                  när minst 80 % av punkterna har det
//   3 lyftet per fordonskilometer per provår och trappsteg, med läsregeln för orden förhöjd risk
//   4 sträckor valda på risken (minst tre olyckor, olyckor per miljon fordonskilometer), vid samma trafikarbete som urvalet per km
//   5 de två definitionerna av sträcka: Trafikverkets hotspotlager (T) mot de egna heta länkarna (E), 2025 framåt och 2015–2019 bakåt
//   6 det förenklade tidsfönstret (#1026), och olyckor per fordonskilometer per dygnsband
//   7 två nivåer: andelen av olyckorna på het länk inom och utanför fönstret
//   8 takten längs skuggrutterna för urvalet per km, urvalet på risk och T
// Nivån är BAKÅTRÄKNAT: ingen skugga och ingen drift. Ingen grind och ingen dom. Rådata (Nationella viltolycksrådet,
// www.viltolycka.se) och trafikfilen (NVDB:s dataprodukt Trafik, Lastkajen 14/12 2026, CC0) ligger utanför repot.
// Utskriften bär bara summor för hela landet.
//
//   node --experimental-strip-types scripts/matningar/vilt-backtest-trafik-2026-12-14.ts sjalvtest
//   node --experimental-strip-types scripts/matningar/vilt-backtest-trafik-2026-12-14.ts kor <viltkartan.gpkg> <mapp med nvr_radata_<år>.csv> <trafik.gpkg>
import { DatabaseSync } from "node:sqlite";
import { STEG, MIN_LANGD_M, KNYT_M, KORRIDOR_M, ZON_M, TAK_M, PROVAR, FORSTA, ARTER, NORRLAND, SVEALAND, sweref99tm, delar, fack, tidPerFack,
  lasUnderlaget, rutnat, lyft, takt, langsLinjen, rutter, median, siffror } from "./vilt-backtest-2026-12-02.ts";
import type { Lank, P } from "./vilt-backtest-2026-12-02.ts";

export const PUNKT_M = 50, FLODE_M = 15, FLODE_MIN = 10, TACK_MIN = 0.8;  // punkt 2: punkternas lucka, knytningen, minsta flöde, täckningen
export const T_MIN = 0.5, RISK_MIN_OLYCKOR = 3;                           // punkt 5: andelen av länken på en hotspot; punkt 4: minst tre olyckor
/** Det förenklade fönstret i #1026 i backtestets halvtimmesfack: −1 h till +0,5 h kring soluppgången och 0 till +4 h efter solnedgången. */
export const FONSTER = new Set([48, 49, 50, 250, 251, 252, 253, 254, 255, 256, 257]);
const VANTAT_LYFT = [4.00, 3.78, 3.76, 3.68, 3.67, 3.57], VANTAT_TAKT = [1.56, 1.28, 0.70, 0.32];   // DECISIONS #1025
const LAGER = "Olycksfrekvens_per_väglänk_klövvilt", HOTSPOTS = "Hotspots_för_olyckor_med_klövvilt", TRAFIK = "TRAFIK_DK_O_105_Trafik";
const BANDNAMN = ["kl. 06–18", "kl. 18–22", "kl. 22–06"];

const rad = (s: string) => console.log(`mätt: ${s}`);
const cit = (s: string) => `"${s.replace(/"/g, '""')}"`;
const pc = (x: number) => `${(100 * x).toFixed(1)} %`;
const tal = (x: number, d = 2) => Number.isFinite(x) ? x.toFixed(d) : "–";
const avst = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sum = (v: ArrayLike<number>) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i]; return s; };
const kvantil = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; };
/** Dygnsbandet för ett klockslag i svensk tid (minuter efter midnatt): 0 = kl. 06–18, 1 = kl. 18–22, 2 = kl. 22–06. */
export const bandAv = (minut: number) => minut >= 360 && minut < 1080 ? 0 : minut >= 1080 && minut < 1320 ? 1 : 2;

/** Punkter längs linjens delar med högst `steg` meter mellan sig: varje del delas i lika långa bitar, och punkten är bitens mitt. */
export function punkterLangs(d: P[][], steg = PUNKT_M): P[] {
  const ut: P[] = [];
  for (const del of d) {
    let L = 0;
    for (let i = 1; i < del.length; i++) L += avst(del[i - 1], del[i]);
    if (!(L > 0)) continue;
    const n = Math.max(1, Math.ceil(L / steg));
    let i = 1, fore = 0;
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) * L / n;
      while (i < del.length - 1 && fore + avst(del[i - 1], del[i]) < s) { fore += avst(del[i - 1], del[i]); i++; }
      const seg = avst(del[i - 1], del[i]), t = seg > 0 ? Math.max(0, Math.min(1, (s - fore) / seg)) : 0;
      ut.push([del[i - 1][0] + t * (del[i][0] - del[i - 1][0]), del[i - 1][1] + t * (del[i][1] - del[i - 1][1])]);
    }
  }
  return ut;
}

export type Trafikrad = { adt: number; syskon: boolean; matt: boolean; band: number[] | null; delar: P[][] };
/** Flödet per länk: fordon per dygn i båda riktningarna (NaN utan flöde), de tre dygnsbanden (null utan band) och andelen mätt flöde. */
export type Flode = { adt: number; band: number[] | null; matt: number };

function lasTrafiken(db: DatabaseSync, lager: string): Trafikrad[] {
  const geo = db.prepare("select column_name from gpkg_geometry_columns where table_name = ?").get(lager) as any;
  if (!geo) throw new Error(`lagret ${lager} har ingen geometri`);
  const band = (x: string) => ["latta", "medeltunga", "tunga"].map((k) => `coalesce(Adt_${k}_fordon_${x}, 0)`).join(" + ");
  const ut: Trafikrad[] = [];
  for (const r of db.prepare(`select ${cit(geo.column_name)} as geom, Adt_samtliga_fordon as adt, ROLE as roll, Matmetod as metod,
      Adt_latta_fordon_06_18 as harband, ${band("06_18")} as b0, ${band("18_22")} as b1, ${band("22_06")} as b2 from ${cit(lager)}`).iterate() as Iterable<any>) {
    ut.push({ adt: r.adt === null ? NaN : Number(r.adt), syskon: String(r.roll ?? "").startsWith("Syskon"),
      matt: r.metod === "Stickprovsmätning" || r.metod === "Helårsmätning",
      band: r.harband === null ? null : [Number(r.b0), Number(r.b1), Number(r.b2)], delar: r.geom instanceof Uint8Array ? delar(r.geom) : [] });
  }
  return ut;
}

/** Punkt 2: flödet per länk ur trafikraderna. */
export function flodePerLank(lankar: { delar: P[][] }[], rader: Trafikrad[]): Flode[] {
  const narmast = rutnat(rader, 100, FLODE_M);
  return lankar.map((l) => {
    const pts = punkterLangs(l.delar);
    let n = 0, s = 0, nm = 0, nb = 0; const sb = [0, 0, 0];
    for (const p of pts) {
      const [ri] = narmast(p);
      if (ri < 0) continue;
      const r = rader[ri];
      if (!(r.adt >= FLODE_MIN)) continue;                             // platshållaren 1, bedömda småvärden och tomma rader
      const f = r.syskon ? 2 : 1;                                      // en syskonrad bär sin riktnings flöde
      n++; s += f * r.adt; if (r.matt) nm++;
      if (r.band) { nb++; for (let b = 0; b < 3; b++) sb[b] += f * r.band[b]; }
    }
    const har = pts.length > 0 && n / pts.length >= TACK_MIN;
    return { adt: har ? s / n : NaN, band: pts.length > 0 && nb / pts.length >= TACK_MIN ? sb.map((x) => x / nb) : null, matt: n ? nm / n : 0 };
  });
}

/** Länkar som följer en linje i `linjer`: andelen av länkens punkter inom FLODE_M från en linje är minst `andel` (punkt 5, T). */
export function foljer(lankar: { delar: P[][] }[], linjer: { delar: P[][] }[], andel = T_MIN): boolean[] {
  const nar = rutnat(linjer, 100, FLODE_M);
  return lankar.map((l) => { const p = punkterLangs(l.delar); let n = 0; for (const q of p) if (nar(q)[0] >= 0) n++; return p.length > 0 && n / p.length >= andel; });
}

/** Urvalets andel av olyckorna och av vikten (trafikarbete eller längd) bland länkarna i `med`, och lyftet: den första delad med den andra. */
export function andelar(urval: boolean[], med: boolean[], vikt: number[], olyckor: ArrayLike<number>): { ol: number; vikt: number; lyft: number } {
  let uo = 0, to = 0, uv = 0, tv = 0;
  for (let i = 0; i < vikt.length; i++) if (med[i]) { to += olyckor[i]; tv += vikt[i]; if (urval[i]) { uo += olyckor[i]; uv += vikt[i]; } }
  const ol = to > 0 ? uo / to : 0, v = tv > 0 ? uv / tv : 0;
  return { ol, vikt: v, lyft: v > 0 ? ol / v : 0 };
}

/** Punkt 4: kandidater med minst tre olyckor under de fem urvalsåren, högst risk först, tills de bär målets trafikarbete.
 *  `fkm` är fordonskilometer per dygn och risken olyckor per miljon fordonskilometer; `snitt` är risken hos den sist valda. */
export function riskurval(antal: ArrayLike<number>, fkm: number[], kandidat: boolean[], mal: number): { urval: boolean[]; snitt: number; racker: boolean } {
  const risk = (i: number) => antal[i] / (fkm[i] * 365 * 5) * 1e6;
  const ix: number[] = [];
  for (let i = 0; i < fkm.length; i++) if (kandidat[i] && antal[i] >= RISK_MIN_OLYCKOR && fkm[i] > 0) ix.push(i);
  ix.sort((a, b) => risk(b) - risk(a));
  const urval = fkm.map(() => false); let s = 0, snitt = NaN;
  for (const i of ix) { if (s >= mal) break; urval[i] = true; s += fkm[i]; snitt = risk(i); }
  return { urval, snitt, racker: s >= mal };
}

/** Takten för ett färdigt urval av länkar (som takt i backtestet, där urvalet är ett trappsteg), med sträckornas längd i meter. */
export function taktUrval(lankar: Lank[], het: boolean[], linje: P[], vagnr: string): { kopplade: number; rop: number; ruttM: number; strackor: number[] } {
  let ruttM = 0;
  for (let i = 1; i < linje.length; i++) ruttM += avst(linje[i - 1], linje[i]);
  const h: { fran: number; till: number }[] = []; let kopplade = 0;
  lankar.forEach((l, i) => {
    if (!l.mitt || siffror(l.vagnr) !== vagnr) return;
    const x = langsLinjen(l.mitt, linje);
    if (x.d > KORRIDOR_M) return;
    kopplade++;
    if (het[i]) h.push({ fran: x.s - l.langd / 2, till: x.s + l.langd / 2 });
  });
  h.sort((a, b) => a.fran - b.fran);
  const str: { fran: number; till: number }[] = [];
  for (const x of h) { const sist = str[str.length - 1]; if (sist && x.fran - sist.till <= ZON_M) sist.till = Math.max(sist.till, x.till); else str.push({ ...x }); }
  let rop = 0, senast = -Infinity;
  for (const x of str) if (x.fran - senast >= TAK_M) { rop++; senast = x.fran; }
  return { kopplade, rop, ruttM, strackor: str.map((x) => x.till - x.fran) };
}

function kor(vilt: string, mapp: string, trafik: string): number {
  const { lankar, ol, klock, lanSum } = lasUnderlaget(vilt, LAGER, mapp);
  const N = lankar.length, AR0 = FORSTA, SISTA = PROVAR[PROVAR.length - 1];
  const perAr = Array.from({ length: SISTA - FORSTA + 1 }, () => new Int32Array(N));
  for (const o of ol) if (o.d <= KNYT_M) perAr[o.ar - AR0][o.lank]++;
  const summa = (fran: number, till: number) => { const s = new Int32Array(N); for (let a = fran; a <= till; a++) for (let i = 0; i < N; i++) s[i] += perAr[a - AR0][i]; return s; };
  const km = lankar.map((l) => l.langd / 1000), alla = lankar.map(() => true);
  const hetaFor = (antal: Int32Array, steg: number) => lankar.map((l, i) => l.langd > MIN_LANGD_M && antal[i] / km[i] / 5 > steg);
  const urvalsar = new Map<number, Int32Array>();
  const fore = (y: number) => { let s = urvalsar.get(y); if (!s) { s = summa(y - 5, y - 1); urvalsar.set(y, s); } return s; };

  // (1) underlaget: samma lyft som i #1025, annars stannar läsningen
  const lyften = PROVAR.map((y) => lyft(hetaFor(fore(y), 1), km, perAr[y - AR0]).lyft);
  const samma = lyften.every((v, i) => Math.abs(v - VANTAT_LYFT[i]) <= 0.01);
  rad(`(1) underlaget som i #1024: ${N} länkar, ${Math.round(sum(km))} km och ${ol.length} olyckor ${FORSTA}–${SISTA}; lyftet per km på Trafikverkets gräns per provår: ${lyften.map((v) => v.toFixed(2)).join(" · ")} — ${samma ? "samma som i #1025" : "INTE samma som i #1025"}`);
  if (!samma) { rad(`    STOPP: lyftet per provår avviker från #1025 (${VANTAT_LYFT.map((v) => v.toFixed(2)).join(" · ")}). Skillnaden reds ut innan något annat läses.`); return 3; }

  // (2) flödet per länk
  const rader = lasTrafiken(new DatabaseSync(trafik, { readOnly: true }), TRAFIK);
  const flode = flodePerLank(lankar, rader);
  const F = flode.map((f) => f.adt > 0), B = flode.map((f) => f.band !== null);
  const fkm = flode.map((f, i) => F[i] ? f.adt * km[i] : 0);          // fordonskilometer per dygn
  const sumFkm = sum(fkm), totKm = sum(km), n2024 = summa(2020, 2024);
  const mF = andelar(F, alla, km, n2024), mB = andelar(B, alla, km, n2024);
  const adtF = flode.filter((f) => f.adt > 0).map((f) => f.adt);
  rad(`(2) flödet: ${rader.length} trafikrader; ${F.filter(Boolean).length} av ${N} länkar har flöde: ${pc(mF.vikt)} av nätets längd och ${pc(mF.ol)} av olyckorna på nätet 2020–2024; trafikarbetet på dem är ${(sumFkm / 1e6).toFixed(1)} miljoner fordonskilometer per dygn, varav ${pc(sum(fkm.map((v, i) => v * flode[i].matt)) / sumFkm)} mätt och resten bedömt`);
  rad(`    flödet per länk, fordon per dygn i båda riktningarna: lägst ${tal(Math.min(...adtF), 0)}, p10 ${tal(kvantil(adtF, 0.1), 0)}, median ${tal(kvantil(adtF, 0.5), 0)}, p90 ${tal(kvantil(adtF, 0.9), 0)}, högst ${tal(Math.max(...adtF), 0)}; dygnsband har ${pc(mB.vikt)} av nätets längd, ${pc(mB.ol)} av olyckorna och ${pc(sum(fkm.filter((_, i) => B[i])) / sumFkm)} av trafikarbetet`);

  // (3) lyftet per fordonskilometer
  rad(`(3) lyftet per fordonskilometer, bland länkar med flöde: heta länkar valda på olyckor per km och år de fem åren före provåret`);
  const lyftFkm: number[] = [];
  for (const steg of STEG) for (const y of PROVAR) {
    const heta = hetaFor(fore(y), steg), o = perAr[y - AR0];
    const a = andelar(heta, F, fkm, o), b = andelar(heta, F, km, o), olF = sum(o.filter((_, i) => F[i]));
    if (steg === 1) lyftFkm.push(a.lyft);
    rad(`    över ${steg}, provår ${y}: ${pc(a.vikt)} av trafikarbetet och ${pc(b.vikt)} av längden bär ${pc(a.ol)} av årets olyckor; lyft per fordonskilometer ${a.lyft.toFixed(2)}, per km ${b.lyft.toFixed(2)}; olyckor per miljon fordonskilometer: ${tal(a.ol * olF / (a.vikt * sumFkm * 365) * 1e6)} på de heta mot ${tal(olF / (sumFkm * 365) * 1e6)} på alla länkar med flöde`);
  }
  const minst2 = lyftFkm.filter((v) => v >= 2).length;
  rad(`    läsregeln (#1130 punkt 3), Trafikverkets gräns: lyftet per fordonskilometer är minst 2 i ${minst2} av ${PROVAR.length} provår (${lyftFkm.map((v) => v.toFixed(2)).join(" · ")}): ${minst2 >= 5 ? "datan bär orden förhöjd risk för sträckorna" : PROVAR.length - minst2 >= 5 ? "många viltolyckor står kvar för sträckor valda på olyckor per km" : "oavgjort"}`);

  // (4) sträckor valda på risken, vid samma trafikarbete som urvalet per km
  rad(`(4) sträckor valda på risken: länkar med flöde, längre än ${MIN_LANGD_M} m och med minst ${RISK_MIN_OLYCKOR} olyckor under urvalsåren, högst risk först, tills de bär samma trafikarbete som urvalet per km`);
  const kand = lankar.map((l, i) => F[i] && l.langd > MIN_LANGD_M);
  const medelflode = (u: boolean[]) => { let f = 0, k = 0; for (let i = 0; i < N; i++) if (u[i] && F[i]) { f += fkm[i]; k += km[i]; } return k > 0 ? f / k : NaN; };
  let battre = 0;
  for (const steg of STEG) for (const y of PROVAR) {
    const heta = hetaFor(fore(y), steg), o = perAr[y - AR0];
    const r = riskurval(fore(y), fkm, kand, sum(fkm.filter((_, i) => heta[i])));
    const aK = andelar(heta, F, fkm, o), aR = andelar(r.urval, F, fkm, o), kK = andelar(heta, F, km, o), kR = andelar(r.urval, F, km, o);
    let bada = 0, hk = 0;
    for (let i = 0; i < N; i++) if (heta[i] && F[i]) { hk += km[i]; if (r.urval[i]) bada += km[i]; }
    if (steg === 1 && aR.ol > aK.ol) battre++;
    rad(`    över ${steg}, provår ${y}: trafikarbete per km ${pc(aK.vikt)}, på risk ${pc(aR.vikt)}; andel av årets olyckor: per km ${pc(aK.ol)}, på risk ${pc(aR.ol)}; andel av längden: per km ${pc(kK.vikt)}, på risk ${pc(kR.vikt)}; lyft per fordonskilometer: per km ${aK.lyft.toFixed(2)}, på risk ${aR.lyft.toFixed(2)}; snittet ${tal(r.snitt)} olyckor per miljon fordonskilometer; medelflöde ${tal(medelflode(heta), 0)} mot ${tal(medelflode(r.urval), 0)} fordon per dygn; ${pc(hk > 0 ? bada / hk : 0)} av urvalet per km är också valt på risken${r.racker ? "" : "; länkarna med minst tre olyckor räcker inte till andelen"}`);
  }
  rad(`    läsregeln (#1130 punkt 4), Trafikverkets gräns: urvalet på risk bär en större andel av provårets olyckor än urvalet per km i ${battre} av ${PROVAR.length} provår: ${battre >= 5 ? "urvalet på risk är det bättre för rösten" : "urvalet på risk är inte det bättre för rösten"}`);

  // (5) de två definitionerna av sträcka
  const vdb = new DatabaseSync(vilt, { readOnly: true });
  const hgeo = vdb.prepare("select column_name from gpkg_geometry_columns where table_name = ?").get(HOTSPOTS) as any;
  if (!hgeo) throw new Error(`lagret ${HOTSPOTS} har ingen geometri`);
  const hrader = [...vdb.prepare(`select ${cit(hgeo.column_name)} as geom, Hotspot_ID as id, Langd as langd from ${cit(HOTSPOTS)}`).iterate() as Iterable<any>];
  const T = foljer(lankar, hrader.map((r) => ({ delar: r.geom instanceof Uint8Array ? delar(r.geom) : [] })));
  const perId = new Map<string, number>();
  for (const r of hrader) perId.set(String(r.id), (perId.get(String(r.id)) ?? 0) + Number(r.langd ?? 0));
  const hl = [...perId.values()].map((m) => m / 1000);
  const R = rutter();
  const taktRutter = (het: boolean[]) => {
    const per: number[] = [], str: number[] = [];
    for (const [namn, wgs] of Object.entries(R)) {
      const t = taktUrval(lankar, het, wgs.map(([lon, lat]) => sweref99tm(lon, lat)), siffror(namn));
      if (t.kopplade) { per.push(t.rop / (t.ruttM / 40000)); str.push(...t.strackor.map((m) => m / 1000)); }
    }
    return `rop per 40 km i median ${tal(median(per))}, ${per.filter((v) => v > 1).length} av ${per.length} rutter över 1; ${str.length} sträckor på rutterna, i medel ${tal(str.length ? sum(str) / str.length : NaN, 1)} km (median ${tal(kvantil(str, 0.5), 1)})`;
  };
  const o2025 = perAr[2025 - AR0], oBak = summa(2015, 2019);
  rad(`(5) två definitioner av sträcka, båda byggda på 2020–2024. T: Trafikverkets hotspotlager, ${perId.size} hotspots i ${hrader.length} rader, ${Math.round(sum(hl))} km, längd per hotspot median ${tal(kvantil(hl, 0.5), 1)} km (p10 ${tal(kvantil(hl, 0.1), 1)}, p90 ${tal(kvantil(hl, 0.9), 1)}). E: egna heta länkar på olyckor per km`);
  const def: [string, boolean[]][] = [["T", T], ["E över 1", hetaFor(n2024, 1)], ["E över 2", hetaFor(n2024, 2)]];
  for (const [namn, S] of def) {
    const inne = andelar(S, alla, km, n2024), fram = andelar(S, alla, km, o2025), bak = andelar(S, alla, km, oBak);
    const framF = andelar(S, F, fkm, o2025), bakF = andelar(S, F, fkm, oBak);
    rad(`    ${namn}: ${S.filter(Boolean).length} länkar, ${pc(inne.vikt)} av nätets längd och ${pc(framF.vikt)} av trafikarbetet; urvalsåren 2020–2024 ${pc(inne.ol)} av olyckorna; provåret 2025 ${pc(fram.ol)}, lyft per km ${fram.lyft.toFixed(2)} och per fordonskilometer ${framF.lyft.toFixed(2)}; bakåt 2015–2019 ${pc(bak.ol)}, lyft per km ${bak.lyft.toFixed(2)} och per fordonskilometer ${bakF.lyft.toFixed(2)}`);
    rad(`      längs skuggrutterna: ${taktRutter(S)}`);
  }
  for (const [namn, S] of def.slice(1)) {
    let t = 0, s = 0, b = 0;
    for (let i = 0; i < N; i++) { if (T[i]) t += km[i]; if (S[i]) s += km[i]; if (T[i] && S[i]) b += km[i]; }
    rad(`    T och ${namn}: ${pc(t > 0 ? b / t : 0)} av T:s längd ligger också i ${namn}, och ${pc(s > 0 ? b / s : 0)} av dess längd ligger i T`);
  }

  // (6) det förenklade tidsfönstret
  const kl = (s: string) => klock.get(s) ?? 0;
  const okandTid = kl("00.00") > 2 * Math.max(kl("23.00"), kl("01.00"));  // som i #1025: 00.00 var ingen kod för okänd tid
  const medTid = (o: { minut: number }) => !(okandTid && o.minut === 0);
  const prov = ol.filter((o) => o.ar >= PROVAR[0] && medTid(o));
  const antalPerLan = new Map<string, number>();
  for (const o of prov) antalPerLan.set(o.lan, (antalPerLan.get(o.lan) ?? 0) + 1);
  const tid = tidPerFack([...antalPerLan].map(([lan, vikt]) => { const s = lanSum.get(lan)!; return { lat: s.lat / s.n, lon: s.lon / s.n, vikt }; }));
  const iW = (m: Map<number, number>) => [...m].filter(([k]) => FONSTER.has(k)).reduce((a, [, v]) => a + v, 0);
  const andelTid = iW(tid.alla), iF = (u: { fack: number }[]) => u.filter((o) => FONSTER.has(o.fack)).length;
  rad(`(6) det förenklade fönstret (en timme före soluppgången till en halvtimme efter, och solnedgången till fyra timmar efter), prövat på ${PROVAR[0]}–${SISTA} (${prov.length} olyckor): ${pc(iF(prov) / prov.length)} av olyckorna inom fönstret, som är öppet ${pc(andelTid)} av årets tid (${(24 * andelTid).toFixed(1)} h per dygn i medel); lyft ${(iF(prov) / prov.length / andelTid).toFixed(2)}${okandTid ? "; 00.00 räknas som okänd tid" : ""}`);
  rad(`    per art: ${ARTER.map((a, i) => { const u = prov.filter((o) => o.art === i); return `${a} ${pc(iF(u) / u.length)}`; }).join(" · ")}`);
  const del = (lan: string) => NORRLAND.includes(lan) ? "Norrland" : SVEALAND.includes(lan) ? "Svealand" : "Götaland";
  rad(`    per landsdel: ${["Götaland", "Svealand", "Norrland"].map((d) => { const u = prov.filter((o) => del(o.lan) === d); return `${d} ${pc(iF(u) / u.length)}`; }).join(" · ")}`);
  rad(`    per månad, andel av olyckorna inom fönstret / fönstret öppet h per dygn / andel av årets olyckor: ${Array.from({ length: 12 }, (_, m) => { const u = prov.filter((o) => o.man === m + 1);
    return `${m + 1}: ${pc(iF(u) / u.length)} / ${(24 * iW(tid.manad[m])).toFixed(1)} / ${pc(u.length / prov.length)}`; }).join(" · ")}`);

  // olyckorna per provår och länk, inom och utanför fönstret och per dygnsband (bara olyckor knutna till nätet, med tid)
  const y0 = PROVAR[0], NP = PROVAR.length;
  const inne = Array.from({ length: NP }, () => new Int32Array(N)), ute = Array.from({ length: NP }, () => new Int32Array(N));
  const perBand = Array.from({ length: NP }, () => [0, 1, 2].map(() => new Int32Array(N)));
  const paNatet = new Array(NP).fill(0), allaMedTid = new Array(NP).fill(0);
  for (const o of prov) {
    allaMedTid[o.ar - y0]++;
    if (o.d > KNYT_M) continue;
    paNatet[o.ar - y0]++;
    (FONSTER.has(o.fack) ? inne : ute)[o.ar - y0][o.lank]++;
    perBand[o.ar - y0][bandAv(o.minut)][o.lank]++;
  }
  const over = (v: Int32Array, u: boolean[]) => { let s = 0; for (let i = 0; i < N; i++) if (u[i]) s += v[i]; return s; };

  rad(`    var och när ihop: olyckor på het länk inom fönstret, mot de hetas andel av längden gånger fönstrets andel av tiden (${pc(andelTid)})`);
  for (const steg of STEG) {
    const ly = PROVAR.map((y, j) => { const heta = hetaFor(fore(y), steg); return over(inne[j], heta) / paNatet[j] / (lyft(heta, km, perAr[y - AR0]).andelKm * andelTid); });
    rad(`      över ${steg}: lyft per provår ${ly.map((v) => v.toFixed(1)).join(" · ")} · median ${median(ly).toFixed(1)}`);
  }

  // olyckor per fordonskilometer per dygnsband, mot dygnets snitt på hela nätet med band
  const bkm = flode.map((f, i) => f.band ? f.band.map((x) => x * km[i]) : [0, 0, 0]);
  const bandrad = (urval: (j: number) => boolean[]) => {
    const ob = [0, 0, 0], vb = [0, 0, 0];
    PROVAR.forEach((_, j) => { const u = urval(j); for (let i = 0; i < N; i++) if (u[i] && B[i]) for (let b = 0; b < 3; b++) { ob[b] += perBand[j][b][i]; vb[b] += bkm[i][b]; } });
    return { ob, vb };
  };
  const nat = bandrad(() => alla), snitt = sum(nat.ob) / sum(nat.vb);
  const bandtext = (x: { ob: number[]; vb: number[] }) => BANDNAMN.map((namn, b) => `${namn} ${pc(x.ob[b] / sum(x.ob))} av olyckorna på ${pc(x.vb[b] / sum(x.vb))} av trafikarbetet, ${tal(x.ob[b] / x.vb[b] / snitt)} gånger nätets dygnssnitt`).join(" · ");
  rad(`    olyckor per fordonskilometer per dygnsband ${y0}–${SISTA}, länkar med band (nätets dygnssnitt är ${tal(snitt / 365 * 1e6)} olyckor per miljon fordonskilometer)`);
  rad(`      hela nätet: ${bandtext(nat)}`);
  for (const steg of STEG) { const x = bandrad((j) => hetaFor(fore(PROVAR[j]), steg)); rad(`      heta över ${steg}: ${bandtext(x)}; hela dygnet ${tal(sum(x.ob) / sum(x.vb) / snitt)} gånger`); }

  // (7) två nivåer
  rad(`(7) två nivåer: andelen av provårets olyckor på en het länk inom och utanför fönstret, median över provåren (av olyckorna på nätet / av alla olyckor)`);
  for (const steg of STEG) {
    const a = PROVAR.map((y, j) => { const heta = hetaFor(fore(y), steg); return [over(inne[j], heta), over(ute[j], heta)]; });
    const m = (f: (x: number[], j: number) => number) => pc(median(a.map(f)));
    rad(`    över ${steg}: inom fönstret ${m((x, j) => x[0] / paNatet[j])} / ${m((x, j) => x[0] / allaMedTid[j])} · utanför ${m((x, j) => x[1] / paNatet[j])} / ${m((x, j) => x[1] / allaMedTid[j])} · hela dygnet ${m((x, j) => (x[0] + x[1]) / paNatet[j])} / ${m((x, j) => (x[0] + x[1]) / allaMedTid[j])}`);
  }

  // (8) takten längs skuggrutterna, sträckorna valda på 2021–2025
  const sista = summa(2021, 2025), frekvens = Float64Array.from(lankar.map((l, i) => l.langd > 0 ? sista[i] / km[i] / 5 : 0));
  rad(`(8) takten längs skuggrutterna före tidsfönstret (korridor ${KORRIDOR_M / 1000} km, zon ${ZON_M} m, tak ett rop per ${(TAK_M / 1000).toFixed(1)} km), sträckorna valda på 2021–2025`);
  STEG.forEach((steg, k) => {
    const per: number[] = [];
    for (const [namn, wgs] of Object.entries(R)) { const t = takt(lankar, frekvens, wgs.map(([lon, lat]) => sweref99tm(lon, lat)), siffror(namn), steg); if (t.kopplade) per.push(t.rop / (t.ruttM / 40000)); }
    const heta = hetaFor(sista, steg);
    rad(`    per km över ${steg}: ${taktRutter(heta)}${Math.abs(median(per) - VANTAT_TAKT[k]) <= 0.01 ? " — medianen är den i #1025" : ` — medianen i #1025 var ${VANTAT_TAKT[k].toFixed(2)}`}`);
    if (steg === 1 || steg === 2) {
      const r = riskurval(sista, fkm, kand, sum(fkm.filter((_, i) => heta[i])));
      rad(`    på risk, samma trafikarbete som över ${steg}: ${taktRutter(r.urval)}`);
    }
  });
  rad(`    T (byggt på 2020–2024): ${taktRutter(T)}`);
  return 0;
}

function sjalvtest(): number {
  let fel = 0;
  const ok = (v: boolean, vad: string) => { if (!v) { fel++; console.error(`✗ ${vad}`); } };
  const nara = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  const p = punkterLangs([[[0, 0], [120, 0]]]);
  ok(p.length === 3 && nara(p[0][0], 20) && nara(p[1][0], 60) && nara(p[2][0], 100), "punkterna ligger mitt i lika långa bitar om högst 50 m");
  ok(punkterLangs([[[0, 0], [30, 0], [30, 40]]]).length === 2 && punkterLangs([[[0, 0], [0, 0]]]).length === 0, "punkterna följer linjens hörn, och en linje utan längd ger inga");
  ok(bandAv(359) === 2 && bandAv(360) === 0 && bandAv(1079) === 0 && bandAv(1080) === 1 && bandAv(1319) === 1 && bandAv(1320) === 2 && bandAv(0) === 2, "dygnsbanden byter kl. 06, 18 och 22");
  const s = { upp: 300, ned: 1000 };
  ok(FONSTER.has(fack(300 - 59, s)) && !FONSTER.has(fack(300 - 61, s)) && FONSTER.has(fack(329, s)) && !FONSTER.has(fack(331, s))
    && FONSTER.has(fack(1000, s)) && !FONSTER.has(fack(999, s)) && FONSTER.has(fack(1239, s)) && !FONSTER.has(fack(1241, s)), "fönstret är −1 h till +0,5 h kring uppgången och 0 till +4 h efter nedgången");
  // flödet: en vanlig rad 0–600 m, en syskonrad 600–1000 m fem meter vid sidan, och en platshållare vid länk c
  const T0 = (x1: number, x2: number, y: number, adt: number, syskon = false, band: number[] | null = null, matt = true): Trafikrad => ({ adt, syskon, matt, band, delar: [[[x1, y], [x2, y]]] });
  const rader = [T0(0, 600, 0, 1000, false, [700, 200, 100]), T0(600, 1000, 5, 300, true, [200, 60, 40], false), T0(2000, 3000, 0, 1), T0(4000, 4500, 0, 800), T0(6000, 7000, 30, 5000)];
  const lk = (x1: number, x2: number) => ({ delar: [[[x1, 0], [x2, 0]]] as P[][] });
  const f = flodePerLank([lk(0, 1000), lk(2000, 3000), lk(4000, 5000), lk(6000, 7000)], rader);
  ok(nara(f[0].adt, (12 * 1000 + 8 * 600) / 20) && nara(f[0].matt, 0.6), `syskonraden räknas gånger två och flödet vägs efter längden: ${f[0].adt}`);
  ok(!!f[0].band && nara(f[0].band![0], (12 * 700 + 8 * 400) / 20) && nara(f[0].band![2], (12 * 100 + 8 * 80) / 20), "dygnsbanden knyts som flödet");
  ok(Number.isNaN(f[1].adt), "en rad under 10 fordon per dygn ger inget flöde");
  ok(Number.isNaN(f[2].adt) && f[2].band === null, "en länk med flöde på hälften av punkterna har inget flöde");
  ok(Number.isNaN(f[3].adt), "en trafikrad längre bort än 15 m knyts inte");
  ok(foljer([lk(0, 1000), lk(500, 1500), lk(700, 1700), lk(900, 1900)], [lk(0, 1000)]).join() === "true,true,false,false", "en länk hör till T när minst hälften av den ligger på en hotspot");
  const a = andelar([true, false, true], [true, true, false], [10, 30, 99], [6, 2, 99]);
  ok(nara(a.ol, 0.75) && nara(a.vikt, 0.25) && nara(a.lyft, 3), "andelarna och lyftet räknas bara bland länkarna som är med");
  // risken: olyckor per miljon fordonskilometer. b har högst risk men bara två olyckor, d är ingen kandidat.
  const r = riskurval([10, 2, 5, 50, 3], [1000, 10, 100, 100, 200], [true, true, true, false, true], 250);
  ok(r.urval.join() === "false,false,true,false,true" && r.racker && nara(r.snitt, 3 / (200 * 365 * 5) * 1e6), `urvalet på risk tar högst risk först bland länkar med minst tre olyckor, tills trafikarbetet räcker: ${r.urval.join()}`);
  ok(!riskurval([10, 2, 5], [1000, 10, 100], [true, true, true], 5000).racker, "urvalet säger till när länkarna inte räcker");
  const L = (id: string, x: number, langd: number): Lank => ({ id, vagnr: "E4", lan: "X", langd, trv: 0, mitt: [x + langd / 2, 0], delar: [[[x, 0], [x + langd, 0]]] });
  const lankar = [L("a", 0, 1000), L("b", 1300, 1000), L("c", 5000, 200), L("d", 16000, 600), L("e", 8000, 600)];
  const linje: P[] = [[0, 0], [20000, 0]], frek = Float64Array.from([2, 3, 9, 4, 4]);
  const gammal = takt(lankar, frek, linje, "4", 1), ny = taktUrval(lankar, lankar.map((l, i) => l.langd > MIN_LANGD_M && frek[i] > 1), linje, "4");
  ok(gammal.rop === ny.rop && gammal.kopplade === ny.kopplade && ny.rop === 2 && ny.strackor.map(Math.round).join() === "2300,600,600", `takten för ett färdigt urval är backtestets takt, med taket mellan ropen: ${ny.rop} rop, sträckor ${ny.strackor.join()}`);
  console.log(fel ? `✗ ${fel} fel` : "✓ självtestet för viltbacktestet med trafikflödet: punkterna, banden, fönstret, flödet, T, andelarna, urvalet på risk och takten");
  return fel ? 1 : 0;
}

const arg = process.argv.slice(2);
process.exit(arg[0] === "sjalvtest" ? sjalvtest() : arg[0] === "kor" && arg.length === 4 ? kor(arg[1], arg[2], arg[3])
  : (console.error("använd: sjalvtest | kor <viltkartan.gpkg> <mapp med nvr_radata_<år>.csv> <trafik.gpkg>"), 2));
