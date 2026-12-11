// ═══ GENERERAD av scripts/bundle-publicera.ts — ÄNDRA INTE HÄR ═══
// Källor: supabase/functions/_shared/vagnamn.ts + publish/tillstand.ts + publish/snapshot-core.ts + publish/lanssidor.ts + publish/map-core.ts + data/bridges.geojson + supabase/functions/publicera/main.ts

// ═══ supabase/functions/_shared/vagnamn.ts ═══
// VÄGBETECKNINGARNA (DECISIONS #882, kort #660): en E-väg skrivs "E4", varje annat nummer "väg 40" ("Väg 40" först i en mening, en
// rubrik, en listrad eller en cell), ett gatunamn som Trafikverket skriver det, och utan väg skrivs texten utan väg. En källa för all
// TypeScript: publiceringen (snapshot-core.ts, lanssidor.ts, buntad av scripts/bundle-publicera.ts), MCP och olycksfacit.
// Inga importer, så att bunten kan klistra in filen som den är.

/** Vägens kod: "E4" för en E-väg, bara siffrorna för varje annat nummer, gatunamnet som det står, och null utan väg. Trafikverket
 *  skriver "E 4", "E4", "Väg 40", "40" och "Götaälvbron väg 570" om vartannat, och OpenStreetMap "E 4" och "50"; Trafikverkets
 *  löpnummer (".25") tas bort. Appens röst och skylt gör "på E4", "på väg 40", "E4" och "VÄG 40" av koden (roadPhrase, roadSign),
 *  så en kod i live.json når appen utan ett nytt bygge. */
export function vagKod(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const e = /^E\s*(\d+)/i.exec(s);
  if (e) return `E${Number(e[1])}`;
  const n = /^(?:(?:väg|rv|riksväg|länsväg|lv)\.?\s*)?(\d+)(?:\.\d+)?$/i.exec(s);
  if (n) return String(Number(n[1]));
  const namn = /(?:^|\s)väg\s+(\d+)(?:\s|$)/i.exec(s);
  return namn ? String(Number(namn[1])) : s;
}

/** Vägen i löpande text: "E4", "väg 40" eller gatunamnet, null utan väg. */
export function vagText(v: unknown): string | null {
  const k = vagKod(v);
  return k === null ? null : /^\d+$/.test(k) ? `väg ${k}` : k;
}

/** Vägen först i en mening, en rubrik, en listrad eller en cell: "E4", "Väg 40" eller gatunamnet, null utan väg. */
export function vagForst(v: unknown): string | null {
  const t = vagText(v);
  return t === null ? null : t.charAt(0).toUpperCase() + t.slice(1);
}


// ═══ publish/tillstand.ts ═══
// TILLSTÅNDSSKATTAREN — kort #89 steg 2 (TROSKLAR-OVERGANGAR §9, Bengts order 13/9).
//
// VAD DEN ÄR. Motorn minns RESAN men inte VÄGEN: prevFix, odometer, kurs, tystnadsklocka,
// fired-karta — noll minne om vad ytan var för en timme sedan (engine.ts:50–54, verifierat i
// förstudiens §1b). Fukthålet är ett SYMPTOM av det. Skattaren är det saknade minnet, byggt
// UTANFÖR motorn: ett skattat yttillstånd per segment och timme, räknat ur arkiven.
//
// VAD DEN INTE ÄR. Ingen tillståndsmaskin i motorn — det vore våning två före grunden. Den
// skriver inget, larmar inget och rör ingen röst. Den räknas fram ur `radar_precip` och
// `weather_observations`, båda arkiv som redan finns, och kan därför räknas om i efterhand för
// vilket fönster som helst. Det är hela poängen: skuggan behöver ingen skrivande kolumn så
// länge INGÅNGARNA är sparade, och då finns den också när frosten kommer.
//
// BARA BLÖT OCH TORR. Snö, slask, packad och is väntar på #45:s dom, precis som förstudien säger.
//
// TRÖSKLARNA ÄR INTE MINA. Svepen nedan är TROSKLAR-OVERGANGAR §2:s, ord för ord. Skattaren
// uppfinner ingen parameter; den läser dokumentets och skriver ut vad varje punkt ger.
//
// DEN VIKTIGASTE REGELN: FRÅNVARO ÄR INTE TORRT.
// `radar_precip` skriver bara rader när radarn SÅG nederbörd inom täckningen — en saknad rad
// betyder torrt ELLER utanför täckning, och tabellen kan inte skilja dem åt (DECISIONS #162).
// Radarn kan därför aldrig ensam säga "torr". Bara stationen kan, och bara när den faktiskt
// observerat genom fönstret. Utan observation blir svaret "okänt", aldrig "torr" — en tyst
// osanning om torrhet är precis vad värdevakten finns emot.

export type Tillstand = "blöt" | "torr" | "okänt";

/** TROSKLAR-OVERGANGAR §2, oförändrade. */
export const N_SVEP = [1, 2, 3, 4] as const;        // timmar efter sista regnet vägen räknas blöt
export const REGN_SVEP = [0, 0.2, 0.5] as const;    // mm/30 min vid stationen — "> 0" är första steget
export const R_SVEP = [0.1, 0.5, 2] as const;       // mm/h i rate_mean_mmh, RÅRADARSKALA (§2)

export type Underlag = {
  /** Timmar sedan stationens senaste kvalificerande regn. null = inget sådant regn i fönstret. */
  timmarSedanStationsregn: number | null;
  /** Timmar sedan radarns senaste eko ≥ r över segmentet. null = ingen sådan rad. */
  timmarSedanRadarregn: number | null;
  /** Har stationen observationer som täcker hela fönstret bakåt? Utan det går "torr" inte att påstå. */
  stationenTacker: boolean;
};

/** Skattar yttillståndet för ett segment vid en given timme. Ren funktion, inget I/O. */
export function skatta(u: Underlag, N: number): Tillstand {
  const inomN = (t: number | null) => t !== null && Number.isFinite(t) && t >= 0 && t <= N;
  if (inomN(u.timmarSedanStationsregn) || inomN(u.timmarSedanRadarregn)) return "blöt";
  return u.stationenTacker ? "torr" : "okänt";
}

// ── S2: NIVÅ OCH BEVIS (bedömning v3 S2, kort #89, DECISIONS #341; integrationskartan §7.5 och §8 E) ──────────────────
//
// VARFÖR. `skatta()` svarar blöt | torr | okänt och kastar bort HUR blött: regn för 20 minuter sedan med 2 mm och regn för
// fyra timmar sedan med 0,2 mm blir samma ord. Försprånget (#153, kartans §8 A) ska uttrycka allvar som TID, och tid kan
// bara sättas ur ett graderat mått — en tregradig enum ger tre försprång. S2 lägger därför till en funktion BREDVID
// `skatta()` (§5.3: lägg till, ersätt aldrig), vars `tillstand` alltid är exakt `skatta()`s svar.
//
// INGET NYTT TAL. Varje nivå är ANTALET STEG i ett svep som redan står i ett fastställt dokument:
//   väta   = hur många N i N_SVEP som ger blött          (TROSKLAR-OVERGANGAR §2) — hur nyligen
//   mängd  = hur många steg i REGN_SVEP stationens regn klarar (samma) — hur mycket
//   radar  = hur många steg i R_SVEP radarns intensitet klarar  (samma)
//   frys   = ytan mot klassgränsen K1 med osäkerhetszonen K2 (TROSKLAR-FRYSKLASSNINGEN §2): under · nära · över.
//            "nära" är frysklassningens idé: nära gränsen får skattaren säga att den inte vet.
// FRÅNVARO ÄR FORTFARANDE INTE TORRT, och inte heller noll: en okänd regnmängd är null, inte 0; ingen radarrad är null.
// Argumenten prövas mot svepen (D1, TROSKLAR-KOMBINATIONEN §5) — ett eget tal avvisas högljutt.

/** TROSKLAR-FRYSKLASSNINGEN §2, oförändrade — samma som scripts/grind-k-a.ts, vaktade av kontraktsgrinden. */
export const K1_GRANS = [0, 0.5, 1.0] as const;        // klassgränsen, °C
export const K2_ZON = [0, 0.5, 1.0] as const;          // osäkerhetszonen — skattaren får avstå

export type Bevis = Underlag & {
  /** Stationens senaste kvalificerande regnmängd, mm per 30 min. null/utelämnad = okänd (inte noll). */
  mmSenaste?: number | null;
  /** Radarns högsta rate_mean_mmh över segmentet i fönstret, råradarskala. null/utelämnad = ingen rad. */
  radarMmh?: number | null;
  /** Stationens yttemperatur nu, °C. null/utelämnad = ingen mätning. */
  yta?: number | null;
};
export type Frys = "under" | "nära" | "över";
export type Niva = {
  tillstand: Tillstand;              // exakt skatta(bevis, N) — kontraktet orört
  vata: number;                      // 0…N_SVEP.length
  mangd: number | null;              // 0…REGN_SVEP.length, null = okänd
  radar: number | null;              // 0…R_SVEP.length, null = ingen rad
  kallor: ("station" | "radar")[];   // vilka källor som bär vätan inom N
  frys: Frys | null;                 // null = ingen yta
  bevis: string;                     // läsbar rad för skuggloggen och rapporten
};

const giltig = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0;
const fmt = (x: number) => x.toFixed(1).replace(".", ",");

export function skattaNiva(b: Bevis, N: number, K1: number, K2: number): Niva {
  if (!(N_SVEP as readonly number[]).includes(N)) throw new Error(`skattaNiva: N=${N} står inte i N_SVEP (${N_SVEP.join(" · ")})`);
  if (!(K1_GRANS as readonly number[]).includes(K1)) throw new Error(`skattaNiva: K1=${K1} står inte i K1_GRANS (${K1_GRANS.join(" · ")})`);
  if (!(K2_ZON as readonly number[]).includes(K2)) throw new Error(`skattaNiva: K2=${K2} står inte i K2_ZON (${K2_ZON.join(" · ")})`);
  const tillstand = skatta(b, N);
  const vata = N_SVEP.filter((n) => skatta(b, n) === "blöt").length;
  const mangd = giltig(b.mmSenaste) ? REGN_SVEP.filter((m, i) => (i === 0 ? b.mmSenaste! > 0 : b.mmSenaste! >= m)).length : null;
  const radar = giltig(b.radarMmh) ? R_SVEP.filter((r) => b.radarMmh! >= r).length : null;
  const inomN = (t: number | null) => t !== null && Number.isFinite(t) && t >= 0 && t <= N;
  const kallor: ("station" | "radar")[] = [];
  if (inomN(b.timmarSedanStationsregn)) kallor.push("station");
  if (inomN(b.timmarSedanRadarregn)) kallor.push("radar");
  const yta = typeof b.yta === "number" && Number.isFinite(b.yta) ? b.yta : null;
  const frys: Frys | null = yta === null ? null : yta <= K1 - K2 ? "under" : yta > K1 + K2 ? "över" : "nära";
  const bevis = [
    tillstand,
    `väta ${vata}/${N_SVEP.length}`,
    `mängd ${mangd === null ? "okänd" : `${mangd}/${REGN_SVEP.length}`}`,
    `radar ${radar === null ? "ingen rad" : `${radar}/${R_SVEP.length}`}`,
    kallor.length ? `källor ${kallor.join("+")}` : "inga källor inom N",
    yta === null ? "yta okänd" : `yta ${fmt(yta)} °C ${frys} ${fmt(K1)} ±${fmt(K2)}`,
  ].join(" · ");
  return { tillstand, vata, mangd, radar, kallor, frys, bevis };
}

/** Enkel överenskommelse mellan två källor som BÅDA har en åsikt. null = ingen jämförelse möjlig. */
export function samstammiga(radar: boolean | null, station: boolean | null): boolean | null {
  return radar === null || station === null ? null : radar === station;
}


// ═══ publish/snapshot-core.ts ═══
// SNAPSHOTKÄRNAN — den enda källan till appens filer data/app/v1/{static,live,manifest}.json.
//
// Kort #74 (8/9 2026): två skrivare (publish/build-snapshot.ts i Actions och Supabase-
// funktionen publicera) skrev samma fil med olika innehåll — broarna 7 ↔ 0, SMHI-fälten
// med olika namn, olyckans severity gated i den ena och inte i den andra, och publicera
// skrev ingen manifest.json alls, så apparna förkastade varje ny live.json på checksumman.
// Nu bor frågorna och formatet HÄR, körtidsneutralt: Node (build-snapshot.ts) och Deno
// (publicera, buntad av scripts/bundle-publicera.ts) matar in en fråge-funktion och får
// samma dokument tillbaka. Ändra formatet här och ingen annanstans — engine/src/snapshot.ts
// och de två apparnas adaptrar läser exakt det här.
//
// Kort #75 (8/9 2026), GIVARVAKTEN: en väderpunkt publiceras bara om den är FÄRSK (≤ 3 h)
// och RIMLIG (ytan högst 12 ° under luften). Storvik 2135 stod på −10,7 °C i september och
// var appens enda halkpunkt. "Silence is a feature": en station vi inte litar på är tyst.
//
// Inga Node- eller Deno-importer här. Web Crypto (sha256) och CompressionStream (gzip)
// finns i båda körtiderna. Skattaren (./tillstand.ts) är ren TypeScript och buntas med (bundle-publicera).
// Vägens kod i live.json och static.json (DECISIONS #882): "E4" eller siffrorna, så att appens röst och skylt säger "E4" och "väg 40".

export type Q = (text: string, params?: unknown[]) => Promise<Record<string, any>[]>;

export interface Bridge { id: string; lon: number; lat: number; road: string | null }

/** RADVAKTEN (kort #234, DECISIONS #298): luft ≥ +10 °C och ytan ≥ 8 ° under luften = givarfel, inte kyla.
 *  Ö Ljungby 1106 visade yta +1…+3 °C vid luft +13 °C och regn, ~12 ° fel — precis kring #75:s gräns — och 24 broar på
 *  E4 fick frysrisk sex dygn i september. Mätt mot arkivet 21/9: varje rad med yta ≤ +3 °C och luft ≥ +8 °C var ett
 *  givarfel (773 rader, 7 stationer), ingen äkta.
 *  VARFÖR BARA VARM LUFT, och varför #75:s 12 inte sänks: varmfront med regn över frusen väg (yta −3, luft +4) ger ett
 *  ÄKTA gap på 7–10 °C — blixthalkan, det farligaste väglaget — och blankis i töväder håller ytan vid 0 °C medan luften
 *  är +8. Under +10 °C rör vakten därför ingenting, och en station den tystat talar igen så fort luften kyls av. */
export const GIVARFEL_LUFT_MIN_C = 10;
export const GIVARFEL_GAP_C = 8;
/** KARANTÄNEN (kort #234): en station med ≥ 3 brott mot #75 de senaste 7 dygnen får inte tala alls. De stationer som
 *  läcker förbi #75 är samma som andra stunder visar −46…−50 °C (urkopplad givare): de har själva bevisat att de är
 *  trasiga. Tre brott, inte ett — en enstaka studs (Vassijaure, 1 rad på 29 dygn) ska inte tysta en frisk fjällstation. */
export const KARANTAN_DYGN = 7;
export const KARANTAN_BROTT = 3;
/** DEN LÅNGSAMMA VAKTEN (kort #236, DECISIONS #300). Regeln — ytan ≥ 6 ° under luften i ≥ 90 % av det senaste dygnets rader,
 *  minst 24 — bor på ETT ställe: sql/030:s `langsam_vakt()`, som ingest-live kör varje varv och som skriver stationens dygn i
 *  felet till `givarfel_dygn`. Snapshoten läser bara tabellen: en station vars senaste ögonblick i felet är färskare än så
 *  här många timmar är tyst. Tre timmar täcker ingestens kadens och ett uteblivet varv; efter att givaren mäter rätt igen
 *  talar stationen några timmar senare, utan att någon gör något. Mätt 22/9 innan den byggdes: fem stationer i hela
 *  arkivet, alla bland de sju anmälda, ingen frisk (scripts/matningar/langsam-vakt-d-2026-09-22.sql). */
export const LANGSAM_FRIST_H = 3;

/** RADVAKTEN som SQL-led. WX_SANE bär den, och mätningarna importerar den härifrån (DECISIONS #299) — talen kopieras inte. */
export const RADVAKT_SQL =
  `(air_temp_c IS NULL OR air_temp_c < ${GIVARFEL_LUFT_MIN_C} OR air_temp_c - surface_temp_c < ${GIVARFEL_GAP_C})`;

/** KARANTÄNEN PER RAD, för mätningarna (DECISIONS #299). Snapshoten räknar brotten från NU (buildSnapshot nedan); en
 *  mätning över ett arkiv räknar dem från VARJE RADS EGEN TID, annars tystar tre studsar en vinter en frisk fjällstation
 *  för hela fönstret. `brottSql` är antalet brott mot #75 hos radens station de KARANTAN_DYGN dygnen före raden (raden
 *  inräknad); `karantanSql` är sann när raden får tala. `rad` är radens alias i frågan (tabellnamnet när FROM saknar
 *  alias), `tabell` arkivet — det finska har eget schema. Delfrågan bär sql/029:s delindex; utan det läser den varje
 *  rad hos stationen i sju dygn, för varje rad. */
export function brottSql(rad: string, tabell = "weather_observations"): string {
  return `(SELECT count(*) FROM ${tabell} k WHERE k.station_id = ${rad}.station_id` +
    ` AND k.sample_time <= ${rad}.sample_time AND k.sample_time > ${rad}.sample_time - interval '${KARANTAN_DYGN} days'` +
    ` AND k.air_temp_c IS NOT NULL AND k.surface_temp_c < k.air_temp_c - 12)`;
}
/** DEN LÅNGSAMMA VAKTEN i mätningarna (kort #236): sann när stationen hade ett dygn i felet (`givarfel_dygn`, sql/030) det
 *  UTC-dygn raden hör till. Dygnsupplösning med flit — tabellen bär dygn, och en trasig givare är trasig hela dagen. Bara det
 *  svenska arkivet: funktionen räknar bara det, och gränsstationernas id:n kan krocka. */
export function givarfelSql(rad: string): string {
  return `EXISTS (SELECT 1 FROM givarfel_dygn g WHERE g.station_id = ${rad}.station_id AND g.dag = (${rad}.sample_time AT TIME ZONE 'UTC')::date)`;
}
export function karantanSql(rad: string, tabell = "weather_observations"): string {
  return `${brottSql(rad, tabell)} < ${KARANTAN_BROTT}` + (tabell === "weather_observations" ? ` AND NOT ${givarfelSql(rad)}` : "");
}

/** Givarvakten (#75) och radvakten (#234). Gäller VARJE fråga mot weather_latest — svensk, gräns och bro. Färskheten skiljer
 *  sig: en svensk station får vara högst 60 minuter gammal (DECISIONS #751; tre timmar till 30/10), så att en station som
 *  stannat inte ger frysrisk på ett gammalt värde. Grannländernas har kvar tre timmar, eftersom de hämtas en gång i timmen
 *  (DECISIONS #83); hälsokontrollen och vakthunden räknar de nåbara grannstationerna med samma tre timmar. */
const wxSane = (farsk: string) =>
  "surface_temp_c IS NOT NULL" +
  ` AND sample_time > now() - interval '${farsk}'` +
  " AND (air_temp_c IS NULL OR surface_temp_c >= air_temp_c - 12)" +
  ` AND ${RADVAKT_SQL}`;
export const WX_SANE = wxSane("60 minutes");
export const WX_SANE_GRANS = wxSane("3 hours");

export const BORDER_M = 40_000;
/** Lådan runt grannstationen som gränsfrågan sållar vägarna med på vägindexet innan avståndet mäts (DECISIONS #742). Den
 *  måste rymma varje vägpunkt inom BORDER_M. En longitudgrad är 111,32 km × cos(latitud), och 72° N ligger norr om varje
 *  punkt inom 40 km från en svensk väg (de nordligaste går under 69,1° N), så lådan är 1,16° åt varje håll; latituden
 *  behöver bara 0,36°. */
export const BORDER_DEG = BORDER_M / (111_320 * Math.cos((72 * Math.PI) / 180));
const BORDER_LANDS = ["fi", "no"] as const;

/** RADARN I SNAPSHOTEN (kort #81 steg C, TROSKLAR-VATTENPLANING §3.4, DECISIONS #153–#156).
 *
 *  Fältet `regn` bär mm/h i STATIONENS SKALA — en enda skala i hela snapshoten, oavsett källa.
 *  Radarvärdet DIVIDERAS därför med faktorn; att multiplicera halverar i stället för att dubbla,
 *  och §3.4 skrev ut riktningen just för att den annars blir omvänd en gång.
 *
 *  Faktorn och fältet är mätta ihop: 0,65 gäller `rate_mean_mmh` och ingenting annat.
 *  `rate_max_mmh` är spärrat av värdevakten (727,54 mm/h, DECISIONS #134) och används inte här. */
export const RADAR_FAKTOR = 0.65;
/** #81 regel 7: utanför sin giltighet är radarn TYST, inte "ungefär rätt". */
export const RADAR_MAX_ALDER_MIN = 70;
/** UTLÖSAREN (TROSKLAR-VATTENPLANING §3.4, DECISIONS #155/#156): radarns RÅA `rate_mean_mmh`
 *  ≥ 2,0 mm/h öppnar ett segment för `rain_segments` nedan. Jämförs mot råvärdet, så som tröskeln
 *  sattes och kontrasignerades — inte mot det omskalade. */
export const REGN_UTLOSARE_MMH = 2.0;
/** F1 (kort #187): hur långt bakåt `regn_h` letar efter arkiverad nederbörd. Bortom detta är
 *  timmarna sedan regnet inte längre ett regnstopp utan bara torrt — fältet blir null. */
export const REGN_H_FONSTER_H = 48;
/** F1 (kort #187): en lutning äldre än sitt längsta fönster säger inget om nu. */
export const LUTNING_MAX_ALDER_MIN = 60;
const BRIDGE_M = 15_000;
/** BROARNA PAUSADE (DECISIONS #788, 4/11). Vellinge visade regn vid +2,0 °C kl. 08 och regeln "närmaste våta station ≤ +3 inom
 *  15 km" gjorde alla 30 broar i södra Malmö till frysrisk; Bengt fick fem rop på åtta minuter på Yttre Ringvägen. Snapshoten
 *  skickar inga broar förrän regeln är omgjord. Motorn och vektorerna är orörda: utan broar i filen finns inget att säga. */
export const BROAR_PAUSADE = true;

/** BROARNAS NYA REGEL, I SKUGGAN (DECISIONS #1101 steg 2: villkor 1 och 2, och brons egen brobana; talen ur halkvakt-kuvos F107).
 *  Fältet `broar_skugga` bär de broar som skulle tala nu, grupperade per station, och bara skuggan läser det; appen läser `bridges`,
 *  som är tomt så länge broarna är pausade. Påslaget kräver villkor 3–5 i motorn, skuggan och bokslutet (#1064, #1108) och Bengts
 *  och Axels ord.
 *  - R, grannen (villkor 1 och 2): bron läser sin närmaste station inom 15 km (BRIDGE_M, som förut), utom fjärrytor och stationer som står på en bro.
 *    Den talar när stationens luft är högst BRO_LUFT_X_C och det har fallit regn eller snö där inom BRO_FUKT_N_H timmar, eller när
 *    det är rimfrost: daggpunkten minst lika hög som brobanans skattade temperatur (luften + BRO_AVVIKELSE_D_C), och den högst 0.
 *    Är närmaste station torr, varm, gammal eller tystad av vakterna tiger bron; den lånar aldrig en annan station.
 *  - E, brons egen brobana: en bro med en station på bron läser stationens yta. Den talar när ytan är högst BRO_EGEN_YTA_Y_C och det
 *    har fallit regn eller snö vid stationen eller dess huvudstation inom BRO_FUKT_N_H timmar, eller ytan är högst daggpunkten. Har
 *    stationen inget färskt värde läser bron grannen (R). Listan över broar med egen station läses ur tabellen bro_egen_station
 *    (sql/181), som laddas ur kuvösen (Bengt 11/12, halkvakt-kuvos F108); saknas tabellen eller är den tom läser alla broar grannen.
 *  Nederbörden räknas som i mätningen: den sista raden i varje halvtimme som klarar vakterna, i de 2N senaste halvtimmarna. */
export const BRO_LUFT_X_C = 3;
export const BRO_FUKT_N_H = 12;
export const BRO_AVVIKELSE_D_C = 0;
export const BRO_EGEN_YTA_Y_C = 1;
const HALVTIMME_S = 1800;
/** En bro med en station på bron: appens bro-id (OSM-vägen), stationen på bron och dess huvudstation (samma id utom för fjärrytor). */
export interface BroStation { bro: string; station: string; huvud: string }
/** En svensk station för broarnas skugga. `farsk` är sann när senaste raden som klarar vakterna är högst 60 minuter gammal och
 *  stationen inte är tystad; yta, luft och dagg är från den raden. `ned` är nederbörd inom BRO_FUKT_N_H timmar. */
export interface BroStationLage {
  id: string; namn: string; lon: number; lat: number; farsk: boolean;
  yta: number | null; luft: number | null; dagg: number | null; ned: boolean;
}
export type BroSkugga = { s: string; k: "R" | "E"; b: string[] }[];
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const FJARRYTA = /fjärryta$/i;

/** Vilka broar som skulle tala med den nya regeln, per station (R eller E). Ren funktion; frågorna står i buildSnapshot. */
export function broarnasSkugga(bridges: Bridge[], stationer: BroStationLage[], egna: BroStation[]): BroSkugga {
  const perId = new Map(stationer.map((x) => [x.id, x]));
  const egenPerBro = new Map(egna.map((e) => [e.bro, e]));
  const paBro = new Set(egna.map((e) => e.station));
  const grannar = stationer.filter((x) => !FJARRYTA.test(x.namn) && !paBro.has(x.id));
  const grupper = new Map<string, { s: string; k: "R" | "E"; b: string[] }>();
  const lagg = (s: string, k: "R" | "E", b: string) => {
    const nyckel = `${k}:${s}`;
    const g = grupper.get(nyckel) ?? { s, k, b: [] };
    g.b.push(b);
    grupper.set(nyckel, g);
  };
  const DLAT = BRIDGE_M / 111_000;
  for (const br of bridges) {
    const egen = egenPerBro.get(br.id);
    const B = egen ? perId.get(egen.station) : undefined;
    if (egen && B && B.farsk && B.yta !== null) {
      const H = perId.get(egen.huvud);
      // #75 för fjärrytan, som saknar luft: huvudstationens luft i stället (mätningens läsning 1).
      const luft = B.luft ?? H?.luft ?? null;
      if (luft === null || r3(B.yta) >= r3(luft - 12)) {
        const dagg = B.dagg ?? H?.dagg ?? null;
        const rim = dagg !== null && r3(B.yta) <= r3(dagg);
        if (r3(B.yta) <= BRO_EGEN_YTA_Y_C && (B.ned || !!H?.ned || rim)) lagg(egen.station, "E", br.id);
        continue;
      }
    }
    let S: BroStationLage | null = null, bastD = Infinity;
    for (const x of grannar) {
      if (Math.abs(x.lat - br.lat) > DLAT) continue;
      const d = Math.hypot((x.lon - br.lon) * 111_320 * Math.cos(br.lat * Math.PI / 180), (x.lat - br.lat) * 111_000);
      if (d < bastD) { bastD = d; S = x; }
    }
    if (!S || bastD > BRIDGE_M || !S.farsk || S.luft === null || S.yta === null) continue;
    const skattad = r3(S.luft + BRO_AVVIKELSE_D_C);
    const rim = S.dagg !== null && r3(S.dagg) >= skattad && skattad <= 0;
    if (r3(S.luft) <= BRO_LUFT_X_C && (S.ned || rim)) lagg(S.id, "R", br.id);
  }
  return [...grupper.values()]
    .map((g) => ({ ...g, b: [...g.b].sort() }))
    .sort((a, b) => (a.s === b.s ? a.k.localeCompare(b.k) : a.s.localeCompare(b.s)));
}

/** Broarnas skugga: sista raden per station och halvtimme i de 2N senaste halvtimmarna, med givarvakten (#75) och radvakten (#234),
 *  som i mätningen. Bara svenska stationer: broarna är svenska, och grannländernas id:n kan krocka. */
export const BRO_SKUGGA_SQL = `
  -- broarnas skugga (#1101 steg 2)
  WITH r AS (
    SELECT DISTINCT ON (station_id, b) station_id, b, sample_time, surface_temp_c, air_temp_c, dewpoint_c, ned
    FROM (SELECT station_id, floor(extract(epoch FROM sample_time) / ${HALVTIMME_S})::bigint AS b, sample_time,
                 surface_temp_c, air_temp_c, dewpoint_c,
                 (coalesce(rain, false) OR coalesce(snow, false) OR coalesce(rain_sum_mm, 0) > 0 OR coalesce(snow_wateq_mm, 0) > 0) AS ned
          FROM weather_observations
          WHERE sample_time >= to_timestamp((floor(extract(epoch FROM now()) / ${HALVTIMME_S}) - ${2 * BRO_FUKT_N_H - 1}) * ${HALVTIMME_S})
            AND surface_temp_c IS NOT NULL AND (air_temp_c IS NULL OR surface_temp_c >= air_temp_c - 12) AND ${RADVAKT_SQL}) x
    ORDER BY station_id, b, sample_time DESC)
  SELECT station_id, bool_or(ned) AS ned,
         (array_agg(surface_temp_c ORDER BY sample_time DESC))[1] AS yta,
         (array_agg(air_temp_c ORDER BY sample_time DESC))[1] AS luft,
         (array_agg(dewpoint_c ORDER BY sample_time DESC))[1] AS dagg,
         max(sample_time) > now() - interval '60 minutes' AS farsk
  FROM r GROUP BY station_id`;

/** RADARN PER STATION (DECISIONS #459): radarns högsta RÅA `rate_mean_mmh` över väglagssträckorna inom 5 km från stationen
 *  (kopplingen station–väg, Bengt 17/9, DECISIONS #225 — samma som uppspelningens radarvariant) de senaste N timmarna, där N är
 *  svepets längsta (N_SVEP), samma fönster som bevisets väta. Råskala, eftersom R_SVEP är det. Bara stationer med en rad kommer
 *  med: ingen rad betyder torrt ELLER utanför täckningen, aldrig noll (DECISIONS #162). Förfiltret 0,15° i grader använder
 *  GiST-indexet och är bredare än 5 km på varje svensk breddgrad (vid 69° N är 5 km 0,125° i longitud). */
export const RADAR_PER_STATION_SQL = `
  SELECT w.station_id, max(rp.rate_mean_mmh) AS radar_mmh
  FROM weather_latest w
  JOIN road_conditions rc ON NOT rc.deleted AND rc.geom IS NOT NULL
    AND ST_DWithin(rc.geom, w.geom, 0.15) AND ST_DWithin(rc.geom::geography, w.geom::geography, 5 * 1000)
  JOIN radar_precip rp ON rp.segment_id = rc.segment_id AND rp.observed_at > now() - interval '${N_SVEP[N_SVEP.length - 1]} hours'
  GROUP BY w.station_id`;

const num = (x: unknown) => (x === null || x === undefined ? null : Number(x));

/** Fukt = regn, snö eller en nederbördsklass som INTE betyder torrt. Trafikverket skriver
 *  "no" för uppehåll (680 av 1 297 stationer 5/9) och de nordiska källorna "Dry" — båda
 *  gamla skrivarna gjorde `Boolean(precipitation)` och märkte alltså varje torr station som
 *  våt. Motorn larmar bara på kall OCH våt, så det var en falsklarmsmaskin i väntan på
 *  vintern (#75). Okänt värde räknas som vått: hellre ett larm för mycket än en okänd klass
 *  som tystar — men "no"/"Dry" är kända och betyder torrt. */
const DRY = new Set(["no", "dry"]);
const fukt = (r: { rain?: unknown; snow?: unknown; precipitation?: unknown }) =>
  Boolean(r.rain || r.snow || (r.precipitation && !DRY.has(String(r.precipitation).toLowerCase())));

/** Absolut tidpunkt → "HH:MM" svensk väggklocka, eller null. Förformateras HÄR: motorn
 *  läser ingen klocka och alla tre portarna ska säga exakt samma sträng (#28). */
export function hhmmStockholm(ts: Date | string | null): string | null {
  if (ts == null) return null;
  const d = ts instanceof Date ? ts : new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(d);
}

export function bridgesFromGeoJSON(fc: { features: any[] }): Bridge[] {
  return fc.features.map((f) => ({
    id: String(f.properties.id), lon: Number(f.geometry.coordinates[0]),
    lat: Number(f.geometry.coordinates[1]), road: vagKod(f.properties.road),
  }));
}

export async function buildSnapshot(qIn: Q, bridgesIn: Bridge[], now: Date = new Date(), broar = !BROAR_PAUSADE) {
  const notes: string[] = [];
  // Tiden per avsnitt (DECISIONS #741 punkt 1): bygget tog 40,9 s 28/10 18:00 utan att det syntes vilka frågor. Varje fråga räknas
  // på avsnittet den ställs i; det som inte är frågor (JSON, beräkningar) ingår inte. Publiceringen lägger talen i sitt svar.
  // performance.now() och inte väggklockan, som kuvösens klocka (test/kuvos.test.ts) förbjuder här; en tidmätning påverkar inte
  // lägesfilen.
  const delar: Record<string, number> = {};
  let avsnitt = "static";
  const q: Q = async (text, params) => {
    const t0 = performance.now();
    try { return await qIn(text, params); } finally { delar[avsnitt] = (delar[avsnitt] ?? 0) + Math.round(performance.now() - t0); }
  };

  // ---- static: kameror ----
  const cams = await q(`
    SELECT camera_id, road_number, bearing, ST_X(geom) AS lon, ST_Y(geom) AS lat
    FROM cameras WHERE NOT deleted`);
  // Kort #203 (A), Bengts ja 26/9 (DECISIONS #379): ALLA stationers id och position. Missknappen ("appen missade") bär närmaste
  // station som plats, och telefonen hade bara de stationer som för stunden var nära noll och våta. Referenspunkter, inga
  // mätvärden — det som varnar står fortfarande bara i live.json.
  // Namnet läses för broarnas skugga (#1101 steg 2), som känner igen fjärrytorna på det; static.json bär bara id och position.
  const stns = await q(`SELECT station_id, name, ST_X(geom) AS lon, ST_Y(geom) AS lat FROM weather_latest ORDER BY station_id`);
  const staticDoc = {
    schema: 1,
    cameras: cams.map((r) => ({
      id: String(r.camera_id), lon: Number(r.lon), lat: Number(r.lat),
      bearing: num(r.bearing), road: vagKod(r.road_number),
    })),
    stations: stns.map((r) => ({ id: String(r.station_id), lon: Number(r.lon), lat: Number(r.lat) })),
  };

  // ---- live: väglag ----
  avsnitt = "vaglag";
  const segs = await q(`
    SELECT segment_id, condition_code, condition_info, road_number,
           ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom, 0.0005))::json AS g
    FROM road_conditions
    WHERE NOT deleted AND geom IS NOT NULL
      -- Operatörens eget slut (#124, 12/9): avvikelser filtrerades redan på end_time,
      -- segmenten inte. INGEN åldersgräns utöver detta — en klassning står tills den ändras,
      -- så ålder ≠ inaktualitet (Bengts dämpningsdom #103: tysta aldrig en sann varning).
      -- OPRÖVAD tills Trafikverket satt en EndTime en gång: i dag har 0 av 818 segment det.
      AND (end_time IS NULL OR end_time > now())
      -- Kort #156 (Bengt 22/9): samma ord som motorns SLIPPERY_INFO, så att snapshoten är ett superset av motorn. Förut
      -- saknades "mycket besvärligt": ett segment med kod 1 och den texten nådde aldrig telefonen fast motorn räknar det som halt.
      -- Modd sedan 20/11 (DECISIONS #915), samma dag som i motorn: annars når "Moddsträngar" på kod 1 aldrig telefonen.
      AND (condition_code >= 2 OR EXISTS (
        SELECT 1 FROM unnest(condition_info) i WHERE i ~* '(^|[^a-zåäö])(is|halka|halkrisk|halkig|halt|mycket besvärligt|modd)|snö|frost'))`);

  // ---- live: radarns regn per segment (kort #81 steg C) ----
  avsnitt = "radar";
  // EN SKRIVARE: ingen annan sätter `regn`. Senaste raden per segment inom giltighetsfönstret.
  //
  // FRÅNVARO ÄR INTE TORRT, och det är hela finessen. radar_precip skrivs bara när ett segment
  // hade eko ≥ 0,1 mm/h OCH låg inom radartäckningen (ingest/radar.ts: nodata ⇒ punkten räknas
  // inte alls). En saknad rad kan alltså betyda "torrt" ELLER "utanför täckning", och tabellen
  // kan inte skilja dem åt. Därför skrivs `regn: null` — aldrig 0. Att skriva 0 vore att påstå
  // en torrhet vi inte mätt, och en sådan nolla är precis den sortens tysta osanning
  // värdevakten (#133) och septembervakten finns emot.
  //
  // OCH RADARN FÅR INTE FÄLLA HELA SNAPSHOTEN. Tabellen skapas av ingest/radar.ts vid varje
  // körning, så i drift finns den — men publicera bygger snapshoten för ALLA fem varningsslag,
  // och att döda halka, is, olyckor, vilt och kameror för att ett valfritt fält saknas vore
  // oproportionerligt. Samma avvägning som grannschemana redan har i den här funktionen.
  // MEN INTE TYST: felet noteras, för en fail-soft-gren utan spår är ett tyst ALDRIG
  // (CLAUDE.md-läxan från kameror-vaglag).
  const regnPerSegment = new Map<string, number>();
  const utlosta: string[] = [];
  try {
    const radar = await q(`
      SELECT DISTINCT ON (segment_id) segment_id, rate_mean_mmh
      FROM radar_precip
      WHERE observed_at > now() - interval '${RADAR_MAX_ALDER_MIN} minutes'
      ORDER BY segment_id, observed_at DESC`);
    for (const r of radar) {
      const raa = Number(r.rate_mean_mmh);
      if (!(Number.isFinite(raa) && raa >= 0)) continue;
      regnPerSegment.set(String(r.segment_id), Math.round((raa / RADAR_FAKTOR) * 10) / 10);
      if (raa >= REGN_UTLOSARE_MMH) utlosta.push(String(r.segment_id));
    }
  } catch (e) {
    notes.push(`radar: radar_precip ej läsbar (${String((e as Error).message).slice(0, 80)}) — regn blir null på varje segment`);
  }

  // ---- live: regnsegmenten (kort #154 → DECISIONS #187, bedömning v3 N2) ----
  avsnitt = "regnsegment";
  // Väglagsfrågan ovan släpper bara HALKKLASSADE segment, så radarns `regn` nådde aldrig de segment
  // vattenplaningen sitter på. De läggs INTE i `segments`: motorn och båda portarna gör varje rad
  // där till en slippery_segment-varning (engine/src/snapshot.ts, SnapshotRepo.kt/.swift), så en
  // vidgad WHERE hade fått apparna att säga "halka" på varje blöt normalväg i höstregn. Egen nyckel
  // i stället — ingen port läser den, skuggan kan (LÄGG TILL, ERSÄTT ALDRIG). Samma form som
  // `segments`, samma enda `regn`-skrivare. Fail-soft av samma skäl som radarn: tom + not, aldrig tyst.
  const segIds = new Set(segs.map((r) => String(r.segment_id)));
  const nya = utlosta.filter((id) => !segIds.has(id));
  let regnSegs: Record<string, any>[] = [];
  if (nya.length) {
    try {
      regnSegs = await q(`
        SELECT segment_id, condition_code, condition_info, road_number,
               ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom, 0.0005))::json AS g
        FROM road_conditions
        WHERE NOT deleted AND geom IS NOT NULL
          AND (end_time IS NULL OR end_time > now())
          AND segment_id = ANY($1::text[])`, [nya]);
    } catch (e) {
      notes.push(`regnsegment: geometrin ej läsbar (${String((e as Error).message).slice(0, 80)}) — rain_segments blir tom`);
    }
  }

  // ---- live: kandidatens varningar (kort #343, NIVA2-LIVE steg 6, DECISIONS #562 punkt 3, #576) ----
  avsnitt = "kandidat";
  // Regeln bor på ETT ställe, kandidat_regel() i databasen — samma funktion som domloggen (kandidat_logga) och skuggmotorns
  // takt läser, så det som publiceras är det som döms. Här står inga tal: publiceringen tar bara utfallet `varnar`. Egen nyckel,
  // aldrig `segments` — varje rad där blir en halkvarning i tre portar (LÄGG TILL, ERSÄTT ALDRIG, som rain_segments). En rad per
  // sträcka med dess varnande vägpunkter, samma punkter som skuggan räknar passager på (kandidatLangsRutten; skuggan hämtar dem
  // ur kandidat_regel, inte ur nyckeln). Motorn, kartan (kandidat.geojson) och apparna läser nyckeln
  // sedan 0.3.13 (25) (steg 10, #577). Fail-soft: tom + not. Tiger regeln (timmen gammal eller ofullständig) är nyckeln tom och noten säger det — en
  // tyst timme ska inte se ut som en timme utan varningar.
  // BRYTAREN (NIVA2-LIVE steg 13, DECISIONS #562 punkt 5, #578): är kandidaten avstängd utelämnas nyckeln helt — inte tom — och
  // regeln frågas inte. Går brytaren inte att läsa utelämnas nyckeln också: tyst är det säkra hållet. Apparna tystnar på båda.
  let kandidatPa = false;
  try {
    const [b] = await q(`SELECT kandidat_pa() AS pa`);
    kandidatPa = b?.pa === true;
    if (!kandidatPa) notes.push("kandidat: avstängd med brytaren (kandidat_brytare, #578) — nyckeln utelämnas");
  } catch (e) {
    notes.push(`kandidat: brytaren ej läsbar (${String((e as Error).message).slice(0, 80)}) — nyckeln utelämnas`);
  }
  // BYTET (FORREGISTRERING-2026-27 §12, sql/070, DECISIONS #723): talande_timme() och talande_regel() ger den nya kandidatens timme
  // och regel när Bengts och Axels beslut säger ny och den nyas timme är färsk, annars den frystas (§12 f). Utan beslut talar den
  // frysta, som förut. Går bytet inte att läsa (före migrationen) frågas kandidat_timme() och kandidat_regel() som förut.
  // `vag` (DECISIONS #739): sträckans vägnummer ur road_conditions, samma kolumn som halksträckornas `road`, så att rapporten i
  // Favoriter kan skriva "Halka på E4". Läggs till, ersätter inget; null när Trafikverket inte satt något nummer.
  const kandidat: { id: string; tid: string; punkter: [number, number][]; vag: string | null }[] = [];
  if (kandidatPa) try {
    let timme: Record<string, any> | undefined, regel = "kandidat_regel()";
    try {
      [timme] = await q(`SELECT tid AS t, talare FROM talande_timme()`);
      if (!timme) throw new Error("talande_timme() gav ingen rad");
      regel = "talande_regel()";
      if (timme?.talare === "ny") notes.push("kandidat: den nya kandidaten talar (FORREGISTRERING-2026-27 §12, talande_regel)");
    } catch (e) {
      notes.push(`kandidat: bytet ej läsbart (${String((e as Error).message).slice(0, 80)}) — den frysta talar`);
      [timme] = await q(`SELECT kandidat_timme() AS t`);
    }
    if (timme?.t == null) {
      notes.push("kandidat: regeln tiger — kandidatens timme är gammal eller ofullständig (kandidat_timme)");
    } else {
      const rader = await q(`
        SELECT segment_id, lon, lat, tid FROM ${regel}
        WHERE utfall = 'varnar' ORDER BY segment_id, punkt`);
      for (const r of rader) {
        const id = String(r.segment_id), sist = kandidat[kandidat.length - 1];
        const p: [number, number] = [Math.round(Number(r.lon) * 1e5) / 1e5, Math.round(Number(r.lat) * 1e5) / 1e5];
        if (sist?.id === id) sist.punkter.push(p);
        else kandidat.push({ id, tid: new Date(r.tid).toISOString(), punkter: [p], vag: null });
      }
    }
  } catch (e) {
    kandidat.length = 0;
    notes.push(`kandidat: regeln ej läsbar (${String((e as Error).message).slice(0, 80)}) — kandidat blir tom`);
  }
  // Vägnumren (DECISIONS #739) i en egen fråga: går de inte att läsa blir `vag` null och kandidaten står kvar som förut — en
  // trasig etikett får aldrig tysta rösten.
  if (kandidat.length) try {
    const vagar = new Map<string, string>();
    for (const r of await q(`SELECT segment_id, road_number FROM road_conditions WHERE road_number IS NOT NULL`))
      { const k = vagKod(r.road_number); if (k) vagar.set(String(r.segment_id), k); }
    for (const k of kandidat) k.vag = vagar.get(k.id) ?? null;
  } catch (e) {
    notes.push(`kandidat: vägnumren ej läsbara (${String((e as Error).message).slice(0, 80)}) — vag blir null`);
  }

  // ---- småvägsröstens besked (DECISIONS #828, sql/105–106, byggsteg 5b) ----
  // En bit per punkt i punktfilens ordning (smavagspunkt ORDER BY punkt COLLATE "C", som laddaren skriver smavag_punktfil), som
  // base64, med punktfilens sha så att appen bara läser bitarna mot den fil den har. Beskeden är smavag_talar(): regelns varnande
  // punkter där brytaren är på. Med båda brytarna av saknas nyckeln helt (byggplanens Verify). Fail-soft: går något inte att läsa,
  // eller stämmer punktfilen inte med punkterna, saknas nyckeln och noten säger varför — tyst är det säkra hållet.
  avsnitt = "smavag";
  let smavag: { fil: string; n: number; bitar: string } | null = null;
  try {
    const [b] = await q(`SELECT bool_or(pa) AS pa FROM smavagsbrytare`);
    if (b?.pa === true) {
      const [f] = await q(`SELECT sha256, punkter, (SELECT count(*) FROM smavagspunkt) AS n FROM smavag_punktfil WHERE id = 1`);
      if (!f) notes.push("smavag: punktfilen saknas (smavag_punktfil) — nyckeln utelämnas");
      else if (Number(f.n) !== Number(f.punkter)) notes.push("smavag: punktfilen och punkterna går isär — nyckeln utelämnas");
      else {
        const rader = await q(`
          SELECT p.i FROM (SELECT punkt, (row_number() OVER (ORDER BY punkt COLLATE "C") - 1)::int AS i FROM smavagspunkt) p
          JOIN smavag_talar() t ON t.punkt = p.punkt`);
        smavag = { fil: String(f.sha256), n: Number(f.punkter), bitar: smavagBitar(rader.map((r) => Number(r.i)), Number(f.punkter)) };
      }
    }
  } catch (e) {
    smavag = null;
    notes.push(`smavag: ej läsbar (${String((e as Error).message).slice(0, 80)}) — nyckeln utelämnas`);
  }

  // ---- karantänen (kort #234): svenska stationer som nyligen brutit grovt mot #75 ----
  avsnitt = "karantan";
  // Fail-soft som arkivfrågorna nedan: går historiken inte att läsa publiceras stationerna som förut, och det noteras.
  const karantan = new Set<string>();
  try {
    const k = await q(`
      SELECT station_id FROM weather_observations
      WHERE sample_time > now() - interval '${KARANTAN_DYGN} days'
        AND air_temp_c IS NOT NULL AND surface_temp_c < air_temp_c - 12
      GROUP BY station_id HAVING count(*) >= ${KARANTAN_BROTT}`);
    for (const r of k) karantan.add(String(r.station_id));
    if (karantan.size) notes.push(`karantän: ${karantan.size} station(er) tysta efter brott mot #75: ${[...karantan].sort().join(", ")}`);
  } catch (e) {
    notes.push(`karantän: weather_observations ej läsbar (${String((e as Error).message).slice(0, 80)}) — ingen station i karantän`);
  }
  // ---- den långsamma vakten (kort #236, DECISIONS #300): stationer med ett färskt dygn i felet, ur sql/030:s tabell ----
  avsnitt = "langsam";
  // Samma tystnad som karantänen (väderpunkt och broarnas källa), samma fail-soft. Regeln själv står inte här.
  try {
    const l = await q(`SELECT station_id FROM givarfel_dygn WHERE senast > now() - interval '${LANGSAM_FRIST_H} hours'`);
    const tysta = [...new Set(l.map((r) => String(r.station_id)))].sort();
    for (const s of tysta) karantan.add(s);
    if (tysta.length) notes.push(`långsam vakt: ${tysta.length} station(er) tysta, ytan ≥ 6 ° under luften ett helt dygn: ${tysta.join(", ")}`);
  } catch (e) {
    notes.push(`långsam vakt: givarfel_dygn ej läsbar (${String((e as Error).message).slice(0, 80)}) — ingen station tystad av den`);
  }

  // ---- live: väderpunkter (svenska), med givarvakten ----
  avsnitt = "vader";
  // Karantänen gäller bara de svenska raderna: gränsstationerna nedan har egna id-rymder som kan krocka.
  const wx = (await q(`
    SELECT station_id, surface_temp_c, rain, snow, precipitation, sample_time, ST_X(geom) AS lon, ST_Y(geom) AS lat
    FROM weather_latest
    WHERE ${WX_SANE} AND (surface_temp_c <= 3 OR snow)`)).filter((r) => !karantan.has(String(r.station_id)));

  // ---- #49 gränssnapshoten: grannländernas stationer inom 40 km av svenska vägar ----
  avsnitt = "grans";
  const border: Record<string, { reach: number; cold: number }> = {};
  for (const land of BORDER_LANDS) {
    try {
      // Vägindexet först (DECISIONS #742): lådan sållar bort vägarna som ligger för långt bort, och samma ST_DWithin som
      // förut avgör. Förut slogs alla vägar ihop med ST_Collect och mättes utan index: 37,9 av byggets 39,9 s 28/10.
      const b = await q(`
        SELECT f.station_id, f.surface_temp_c, f.rain, f.snow, f.precipitation,
               ST_X(f.geom) AS lon, ST_Y(f.geom) AS lat
        FROM ${land}.weather_latest f
        WHERE ${WX_SANE_GRANS}
          AND EXISTS (SELECT 1 FROM road_conditions r
                      WHERE NOT r.deleted AND r.geom IS NOT NULL AND r.geom && ST_Expand(f.geom, $2)
                        AND ST_DWithin(f.geom::geography, r.geom::geography, $1))`, [BORDER_M, BORDER_DEG]);
      const cold = b.filter((r) => Number(r.surface_temp_c) <= 3 || r.snow);
      border[land] = { reach: b.length, cold: cold.length };
      wx.push(...cold);
    } catch (e) {
      notes.push(`gräns-wx: ${land}-schemat ej läsbart (${String((e as Error).message).slice(0, 80)}) — hoppar`);
    }
  }

  // ---- live: skattarens råa indata per station (F1, kort #187, DECISIONS #188) ----
  avsnitt = "skattaren";
  // Bredvid `fukt`, utan tolkning: `regn_h` = timmar sedan arkivet senast såg regn på stationen,
  // `lutning15/30/60` = ytans fall per fönster ur trendkandidaterna (positivt = faller). Motorn
  // och apparna läser regn_h och lutning30 sedan S3 (DECISIONS #524); lutning15/60 läser bara skuggan.
  // Null betyder "inget i fönstret" eller "okänt", aldrig noll. Fail-soft som radarn.
  const regnH = new Map<string, number>();
  const regnMm = new Map<string, number>();
  try {
    const rh = await q(`
      SELECT station_id, EXTRACT(EPOCH FROM (now() - max(sample_time))) / 3600 AS regn_h,
             (array_agg(rain_sum_mm ORDER BY sample_time DESC))[1] AS mm
      FROM weather_observations
      WHERE rain_sum_mm > 0 AND sample_time > now() - interval '${REGN_H_FONSTER_H} hours'
      GROUP BY station_id`);
    for (const r of rh) {
      regnH.set(String(r.station_id), Math.round(Number(r.regn_h) * 10) / 10);
      if (r.mm != null) regnMm.set(String(r.station_id), Number(r.mm));   // mängden vid det senaste regnet (#245)
    }
  } catch (e) {
    notes.push(`regn_h: weather_observations ej läsbar (${String((e as Error).message).slice(0, 80)}) — regn_h blir null`);
  }
  const lutning = new Map<string, { l15: number | null; l30: number | null; l60: number | null }>();
  try {
    const tk = await q(`
      SELECT DISTINCT ON (station_id) station_id, lutning15_c, lutning30_c, lutning60_c
      FROM trend_kandidater
      WHERE observed_at > now() - interval '${LUTNING_MAX_ALDER_MIN} minutes'
      ORDER BY station_id, observed_at DESC`);
    for (const r of tk) lutning.set(String(r.station_id), { l15: num(r.lutning15_c), l30: num(r.lutning30_c), l60: num(r.lutning60_c) });
  } catch (e) {
    notes.push(`lutning: trend_kandidater ej läsbar (${String((e as Error).message).slice(0, 80)}) — lutning blir null`);
  }

  // ---- #38 broarna: OSM-broar vars närmaste kalla+våta station ligger ≤ 15 km bort ----
  avsnitt = "broar";
  // Motorn kollar regeln igen (tröskel +3 för bro); här förfiltreras så att inte
  // 3 000 broar skickas till varje telefon i juli. Samma givarvakt som ovan.
  const bridges: { id: string; lon: number; lat: number; road: string | null; yta: number | null; fukt: boolean }[] = [];
  if (!broar && bridgesIn.length) notes.push(`broarna pausade (DECISIONS #788): ${bridgesIn.length} broar skickas inte`);
  if (broar && bridgesIn.length) {
    const allWx = await q(`
      SELECT station_id, surface_temp_c, rain, snow, precipitation, ST_X(geom) AS lon, ST_Y(geom) AS lat
      FROM weather_latest WHERE ${WX_SANE}`);
    const cold = allWx
      .filter((r) => !karantan.has(String(r.station_id)))
      .map((r) => ({ lon: Number(r.lon), lat: Number(r.lat), yta: Number(r.surface_temp_c), fukt: fukt(r) }))
      .filter((w) => w.yta <= 3 && w.fukt);
    for (const b of bridgesIn) {
      let best: typeof cold[number] | null = null, bestD = Infinity;
      for (const w of cold) {
        const d = Math.hypot((w.lon - b.lon) * 111_320 * Math.cos(b.lat * Math.PI / 180), (w.lat - b.lat) * 111_000);
        if (d < bestD) { bestD = d; best = w; }
      }
      if (best && bestD <= BRIDGE_M) bridges.push({ id: b.id, lon: b.lon, lat: b.lat, road: b.road, yta: best.yta, fukt: true });
    }
  }

  // ---- broarnas nya regel i skuggan (DECISIONS #1101 steg 2): ett eget fält som bara skuggan läser ----
  avsnitt = "broar_skugga";
  // Fail-soft: går arkivet inte att läsa blir fältet tomt och noterna säger varför. Inget annat i filen påverkas.
  let broarSkugga: BroSkugga = [];
  if (bridgesIn.length) {
    // Broarna med en station på bron (sql/181). En saknad tabell stoppar inte skuggan: då läser alla broar grannen, och noterna säger det.
    let egnaStationer: BroStation[] = [];
    try {
      egnaStationer = (await q(`SELECT bro, station, huvud FROM bro_egen_station`))
        .map((x) => ({ bro: String(x.bro), station: String(x.station), huvud: String(x.huvud) }));
    } catch (e) {
      notes.push(`broarnas skugga: bro_egen_station ej läsbar (${String((e as Error).message).slice(0, 80)}) — alla broar läser grannen`);
    }
    try {
      const lagen = new Map((await q(BRO_SKUGGA_SQL)).map((r) => [String(r.station_id), r]));
      // Grannarna är alla svenska stationer i stationslistan, också de som tiger: en trasig närmaste station tystar bron.
      const st: BroStationLage[] = stns.map((w) => {
        const id = String(w.station_id), l = lagen.get(id);
        return {
          id, namn: String(w.name ?? ""), lon: Number(w.lon), lat: Number(w.lat),
          farsk: !!l?.farsk && !karantan.has(id),
          yta: num(l?.yta), luft: num(l?.luft), dagg: num(l?.dagg), ned: !!l?.ned,
        };
      });
      broarSkugga = broarnasSkugga(bridgesIn, st, egnaStationer);
      const n = (k: "R" | "E") => broarSkugga.filter((g) => g.k === k).reduce((a, g) => a + g.b.length, 0);
      notes.push(`broarnas skugga (#1101): ${n("R") + n("E")} broar skulle tala (R ${n("R")}, E ${n("E")}) vid ${broarSkugga.length} stationer; ${egnaStationer.length} broar med egen station i listan`);
    } catch (e) {
      notes.push(`broarnas skugga: arkivet ej läsbart (${String((e as Error).message).slice(0, 80)}) — fältet tomt`);
    }
  }

  // ---- live: avvikelser, vilt, SMHI ----
  avsnitt = "avvikelser";
  const devs = await q(`
    SELECT d.deviation_id, d.message_type, d.message_type_value, d.severity_code, d.end_time,
           -- Vägnumret när Trafikverket saknar det (3/11): närmaste väglagssträcka, bara inom 25 m. Mätt på 60 dygns olyckor
           -- med känd väg: inom 25 m bar sträckan samma väg i 1 758 av 1 813 fall (97 %), 25–50 m bara i 34 av 52.
           COALESCE(NULLIF(d.road_number, ''), (
             SELECT rc.road_number FROM road_conditions rc
             WHERE NOT rc.deleted AND rc.road_number IS NOT NULL AND rc.geom IS NOT NULL
               AND ST_DWithin(rc.geom::geography, COALESCE(d.geom, ST_Centroid(d.line_geom))::geography, 25)
             ORDER BY rc.geom <-> COALESCE(d.geom, ST_Centroid(d.line_geom)) LIMIT 1)) AS road_number,
           ST_X(COALESCE(d.geom, ST_Centroid(d.line_geom))) AS lon,
           ST_Y(COALESCE(d.geom, ST_Centroid(d.line_geom))) AS lat
    FROM deviations d
    WHERE NOT d.deleted AND (d.geom IS NOT NULL OR d.line_geom IS NOT NULL)
      AND (d.end_time IS NULL OR d.end_time > now())
      AND d.message_type_value = 'Accident'`);
  // Djur på vägen (kort #241, DECISIONS #318): Trafikverkets AnimalPresenceObstruction ersätter polisens
  // länspunkter. Samma tabell som olyckorna, så en radering släcker djuret. Olycksfrågan ovan får bara
  // Accident — utan den raden hade rösten sagt "olycka" om en älg.
  const djurRader = await q(`
    SELECT deviation_id, message, end_time,
           ST_X(COALESCE(geom, ST_Centroid(line_geom))) AS lon,
           ST_Y(COALESCE(geom, ST_Centroid(line_geom))) AS lat
    FROM deviations
    WHERE NOT deleted AND (geom IS NOT NULL OR line_geom IS NOT NULL)
      AND end_time > now()
      AND message_type_value = 'AnimalPresenceObstruction'`);
  const smhi = await q(`
    SELECT area_id, event_sv, level_code, ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom, 0.01))::json AS g
    FROM smhi_warnings
    WHERE geom IS NOT NULL AND event_code ~* 'SNOW|ICE|ICING|COLD|WIND'`);

  // BEVISBÄRAREN (kort #245, integrationskartan §8 B, DECISIONS #342): hur starkt varje lager talar, ur skattarens nivå
  // (S2, DECISIONS #341). BREDVID fukt, aldrig i stället (§5.3). Ingen port läser nyckeln — verifierat 24/9: Android
  // (SnapshotRepo.kt), iOS (SnapshotRepo.swift) och motorns adapter (engine/src/snapshot.ts) läser id, lon, lat, yta och fukt.
  // Tre nivåer, alla oberoende av N och av K1/K2, så inget startvärde kopieras hit: väta 0–4 (hur nyligen), mängd 0–3 (hur
  // mycket, null = okänd), radar 0–3 (null = ingen rad inom 5 km de senaste fyra timmarna, DECISIONS #459). Argumenten till
  // skattaNiva tas ur svepen själva; de påverkar inte de tre fälten.
  // VÄTAN RÄKNAR BARA STATIONEN, med flit: `timmarSedanRadarregn` står kvar som null. Försprångets A2 läser `vata`
  // (TROSKLAR-FORSPRANG §2, §7: "radarn … räknas inte"), och att låta radarn höja vätan vore att ändra en mätning medan den
  // pågår. Det kräver båda signaturerna (§8). Radarn syns i sitt eget fält, där ingen läser den än.
  avsnitt = "radar_station";
  const radarMmh = new Map<string, number>();
  try {
    for (const r of await q(RADAR_PER_STATION_SQL)) {
      const v = Number(r.radar_mmh);
      if (Number.isFinite(v) && v >= 0) radarMmh.set(String(r.station_id), v);
    }
  } catch (e) {
    notes.push(`radar per station: ej läsbar (${String((e as Error).message).slice(0, 80)}) — bevisets radar blir null`);
  }
  const bevisRad = (id: string, h: number | null, mm: number | null) => {
    const n = skattaNiva({ timmarSedanStationsregn: h, timmarSedanRadarregn: null, stationenTacker: false, mmSenaste: mm,
      radarMmh: radarMmh.get(id) ?? null }, N_SVEP[N_SVEP.length - 1], K1_GRANS[K1_GRANS.length - 1], K2_ZON[0]);
    return { vata: n.vata, mangd: n.mangd, radar: n.radar };
  };
  const segRow = (r: Record<string, any>) => ({
    id: String(r.segment_id), line: r.g.coordinates as [number, number][],
    code: num(r.condition_code), info: (r.condition_info ?? []) as string[], road: vagKod(r.road_number),
    // mm/h i stationens skala, eller null när radarn inte har något att säga om segmentet.
    regn: regnPerSegment.get(String(r.segment_id)) ?? null,
  });
  // Den äldsta mättiden bland de svenska väderpunkterna (DECISIONS #741 punkt 5): appens mätning räknar hur gammal den är vid
  // ankomsten. null när ingen station publiceras eller ingen bär en tid.
  const tider = wx.map((r) => (r.sample_time == null ? NaN : new Date(r.sample_time).getTime())).filter((t) => Number.isFinite(t));
  const liveDoc = {
    schema: 1,
    generated_at: now.toISOString(),
    weather_oldest_at: tider.length ? new Date(Math.min(...tider)).toISOString() : null,
    segments: segs.map(segRow),
    // Regnsegmenten (#154): normalklassade segment med råradar ≥ utlösaren. Ingen port läser nyckeln.
    rain_segments: regnSegs.map(segRow),
    // Kandidatens varnande sträckor (#576): punkterna med fem decimaler, regelns timme. Saknas när brytaren är av (#578).
    ...(kandidatPa ? { kandidat } : {}),
    // Småvägsröstens besked (#828, byggsteg 5b): bitarna mot punktfilen smavag.json. Saknas när båda brytarna är av.
    ...(smavag ? { smavag } : {}),
    weather: wx.map((r) => {
      const id = String(r.station_id), l = lutning.get(id);
      return {
        id, lon: Number(r.lon), lat: Number(r.lat), yta: num(r.surface_temp_c), fukt: fukt(r),
        // F1 (#187): råa indata bredvid fukt. Motorn läser regn_h och lutning30 (S3, #524); skuggan läser alla.
        regn_h: regnH.get(id) ?? null,
        lutning15: l?.l15 ?? null, lutning30: l?.l30 ?? null, lutning60: l?.l60 ?? null,
        bevis: bevisRad(id, regnH.get(id) ?? null, regnMm.get(id) ?? null),
      };
    }),
    deviations: devs.map((r) => ({
      id: String(r.deviation_id), lon: Number(r.lon), lat: Number(r.lat),
      typ: r.message_type ?? null, road: vagKod(r.road_number),
      // Olyckslyftet (#28): graderas på Trafikverkets SeverityCode, MEN bara när Trafikverket
      // själva klassat det som olycka — texten säger ordet "olycka" högt. Annan typ ⇒ null,
      // och motorn faller tillbaka på den mildare raden. Får aldrig lättas upp.
      sev: r.message_type_value === "Accident" && r.severity_code != null ? Number(r.severity_code) : null,
      slut: r.message_type_value === "Accident" ? hhmmStockholm(r.end_time) : null,
    })),
    smhi: smhi.map((r) => ({ id: Number(r.area_id), event: r.event_sv, niva: r.level_code, geom: r.g })),
    // Tom med flit (#318): polisens länspunkter bort (DECISIONS #13). Appar som bara läser `wildlife`
    // tystnar för vilt; de nya läser `djur` och säger "Viltrisk framöver." (#266).
    wildlife: [] as unknown[],
    djur: djurRader.map((r) => ({
      id: String(r.deviation_id), lon: Number(r.lon), lat: Number(r.lat),
      art: djurart(r.message), slut: hhmmStockholm(r.end_time),
    })),
    bridges,
    // Bara skuggan läser fältet (DECISIONS #1101 steg 2); appen läser `bridges`.
    broar_skugga: broarSkugga,
  };
  return { staticDoc, liveDoc, border, notes, delar };
}

/** Djurslaget ur Trafikverkets fritext ("Älg i vägområdet …"), grundform eller null. Samma artlista som
 *  ingest/sources/polisen.ts. Visas inte och sägs inte i dag — rösten säger #266 utan art (DECISIONS #318). */
const DJURART =
  /(?<![a-zåäö])(älg|rådjur|vildsvin|kronhjort|dovhjort|hjort|ren|björn|varg|lodjur|utter|mufflonfår)(?:ar|en|et|arna|na)?(?![a-zåäö])/i;
export function djurart(text: unknown): string | null {
  const m = typeof text === "string" ? text.match(DJURART) : null;
  return m ? m[1].toLowerCase() : null;
}

async function sha256Hex(s: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function gzipBytes(s: string): Promise<number> {
  const stream = new Blob([s]).stream().pipeThrough(new CompressionStream("gzip"));
  return (await new Response(stream).arrayBuffer()).byteLength;
}

/** manifest.json — apparna vägrar en fil vars sha256 inte stämmer och behåller den förra.
 *  Skrivs ALLTID ihop med static.json och live.json, aldrig separat. */
/** Småvägsröstens bitar (DECISIONS #828, byggsteg 5b): bit i är punkt i i punktfilens ordning, åtta punkter per byte med den första i
 *  den lägsta biten, som base64. 88 335 punkter blir 11 042 byte, 14 724 tecken. */
export function smavagBitar(index: number[], n: number): string {
  const b = new Uint8Array(Math.ceil(n / 8));
  for (const i of index) {
    if (!Number.isInteger(i) || i < 0 || i >= n) throw new Error(`smavag: index ${i} utanför 0–${n - 1}`);
    b[i >> 3] |= 1 << (i & 7);
  }
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}

/** ovriga: filer utöver static och live som manifestet ska bära (småvägsröstens punktfil, byggsteg 5b), med färdig sha och storlek.
 *  Apparna läser bara static och live, så en ny post bryter ingen installerad app. */
export async function manifestFor(generated_at: string, files: { static: string; live: string }, prefix = "app/v1",
                                  ovriga: Record<string, { sha256: string; bytes: number; gz_bytes: number }> = {}) {
  const entry = async (name: "static" | "live") => ({
    path: `${prefix}/${name}.json`,
    sha256: await sha256Hex(files[name]),
    bytes: new TextEncoder().encode(files[name]).byteLength,
    gz_bytes: await gzipBytes(files[name]),
  });
  const fler = Object.fromEntries(Object.entries(ovriga).map(([namn, x]) => [namn, { path: `${prefix}/${namn}.json`, ...x }]));
  return { schema: 1, generated_at, files: { static: await entry("static"), live: await entry("live"), ...fler } };
}

/** GRANNLÄNDERNAS SNAPSHOT (kort #238; Bengts princip 22/9: återkommande körningar bor i Supabase, inte i Actions).
 *  Samma form som Sverige, ur schema fi/no/dk: väderpunkter (yta ≤ 3 °C eller snö) och olyckor — bara Accident, samma regel
 *  som Sverige: rösten säger "olycka" bara om det ÄR en (#32). Inga kameror, ingen SMHI, inget vilt, inga broar, ingen
 *  radar och inga givarvakter utöver ytan: det är en skuggsnapshot som skuggmotorn läser oförändrad. Ersätter
 *  publish/build-snapshot-{fi,dk}.ts, som byggde samma sak i ett Actions-jobb varje timme. `publicera?land=no` bygger en,
 *  `?land=grannar` alla tre i en commit. */
export const GRANNAR = ["fi", "no", "dk"] as const;
export type Granne = (typeof GRANNAR)[number];
export async function buildGrannSnapshot(q: Q, land: Granne, now: Date = new Date()) {
  const num = (v: unknown) => (v == null ? null : Number(v));
  const wx = await q(`
    SELECT station_id, surface_temp_c, rain, snow, ST_X(geom) AS lon, ST_Y(geom) AS lat
    FROM ${land}.weather_latest
    WHERE surface_temp_c IS NOT NULL AND (surface_temp_c <= 3 OR snow)`);
  const devs = await q(`
    SELECT deviation_id, message_type, message_type_value, road_number, severity_code,
           ST_X(geom) AS lon, ST_Y(geom) AS lat
    FROM ${land}.deviations
    WHERE NOT deleted AND geom IS NOT NULL AND (end_time IS NULL OR end_time > now())
      AND message_type_value = 'Accident'`);
  const staticDoc = { schema: 1, cameras: [] as unknown[] };
  const liveDoc = {
    schema: 1,
    generated_at: now.toISOString(),
    segments: [] as unknown[],
    weather: wx.map((r) => ({ id: String(r.station_id), lon: Number(r.lon), lat: Number(r.lat), yta: num(r.surface_temp_c), fukt: Boolean(r.rain || r.snow) })),
    deviations: devs.map((r) => ({
      id: String(r.deviation_id), lon: Number(r.lon), lat: Number(r.lat), typ: r.message_type, road: r.road_number ?? null,
      sev: r.message_type_value === "Accident" && r.severity_code != null ? Number(r.severity_code) : null,
      slut: null,
    })),
    smhi: [] as unknown[],
    wildlife: [] as unknown[],
    djur: [] as unknown[],
  };
  return { staticDoc, liveDoc };
}


// ═══ publish/lanssidor.ts ═══
// LÄNSSIDORNA (kort #281, DECISIONS #458) — "Halt väglag i Skåne just nu?" för de 21 länen, och "Halt väglag på E4 just nu?" för
// de stora vägarna, skrivna av publicera i kartlagrens varv (var 30:e minut) till kartsajten. Allt här blir PUBLIKT och läses av Google, så sidan säger bara vad källorna säger:
// Trafikverkets väglagsrapport med deras egna ord, vägbanans temperatur vid de stationer som klarar appens vakter, och pågående
// olyckor. Sidan påstår aldrig själv att det är halt.
//
// Ren och körtidsneutral som kartkärnan: inga importer utom vägbeteckningarna (DECISIONS #882), för scripts/bundle-publicera.ts
// klistrar in filen i publicera efter dem. Namnen får därför inte krocka med snapshot-core.ts eller map-core.ts.

/** Kartsajtens adress: halkvakt.se sedan 13/10 (Pages skickar github.io vidare). Kanoniska adresser och sitemapen följer härifrån. */
export const SIDBAS = "https://halkvakt.se";

// Det som får MOTORN att tala om en sträcka (engine.ts, evaluateSegment): kod ≥ 2 eller ett halkord. En kopia, vaktad av
// kontraktsgrinden ("Halkorden i MOTORN", "Halkstammarna i MOTORN") — sidan och rösten ska mena samma sak med halt.
const SLIPPERY_INFO = /(?<![a-zåäö])(is|halka|halkrisk|halkig|halt|mycket besvärligt|modd)/i;
const SLIPPERY_STAM = /(snö|frost)/i;

export function arHalt(code: number | null, info: string[]): boolean {
  return (code != null && code >= 2) || info.some((i) => SLIPPERY_INFO.test(i) || SLIPPERY_STAM.test(i));
}

/** SCB:s länskoder, som Trafikverkets CountyNo. `kort` står i rubriken — så som folk söker. Stycket är skrivet för hand. */
export const LAN: { kod: number; namn: string; kort: string; slug: string; stycke: string }[] = [
  { kod: 1, namn: "Stockholms län", kort: "Stockholms län", slug: "stockholm",
    stycke: "I Stockholms län växlar vintern ofta kring noll grader. En klar natt kan vägbanan frysa före luften, och broar och påfarter på E4, E18 och E20 fryser först." },
  { kod: 3, namn: "Uppsala län", kort: "Uppsala län", slug: "uppsala",
    stycke: "Uppsala län har öppna slättvägar där blåst och snödrev kan göra väglaget sämre än temperaturen antyder. E4 och väg 55 går genom länet." },
  { kod: 4, namn: "Södermanlands län", kort: "Södermanland", slug: "sodermanland",
    stycke: "I Södermanland går E4 och E20 genom ett landskap med många sjöar, och fukten kan ge frost på vägbanan en kall morgon." },
  { kod: 5, namn: "Östergötlands län", kort: "Östergötland", slug: "ostergotland",
    stycke: "Östergötland har både slätten kring E4 och skogsbygden längre ut. Vägbanan kan frysa i sänkor och på broar före resten av vägen." },
  { kod: 6, namn: "Jönköpings län", kort: "Jönköpings län", slug: "jonkoping",
    stycke: "Jönköpings län ligger på det småländska höglandet, där vintern ofta kommer tidigare än vid kusten. E4 längs Vättern och väg 26, 27 och 40 korsar länet." },
  { kod: 7, namn: "Kronobergs län", kort: "Kronoberg", slug: "kronoberg",
    stycke: "Kronobergs län är skogsbygd med många mindre vägar, där isfläckar kan ligga kvar i skuggan länge efter att resten av vägen tinat." },
  { kod: 8, namn: "Kalmar län", kort: "Kalmar län", slug: "kalmar",
    stycke: "I Kalmar län går E22 längs kusten. Vintern är ofta mild där, men den växlar mellan regn och minusgrader, och då kan en blöt väg frysa." },
  { kod: 9, namn: "Gotlands län", kort: "Gotland", slug: "gotland",
    stycke: "Gotlands vintrar är milda, men öppna vägar och vind från havet kan ge snabba omslag mellan blött och fruset." },
  { kod: 10, namn: "Blekinge län", kort: "Blekinge", slug: "blekinge",
    stycke: "Blekinge har en mild kustvinter längs E22, där temperaturen ofta pendlar kring noll. En blöt väg kan frysa när det klarnar på kvällen." },
  { kod: 12, namn: "Skåne län", kort: "Skåne", slug: "skane",
    stycke: "Skånes vintrar är milda, och just därför pendlar temperaturen ofta kring noll grader. En blöt väg på E6, E22 eller väg 108 kan frysa på kort tid när det klarnar upp." },
  { kod: 13, namn: "Hallands län", kort: "Halland", slug: "halland",
    stycke: "Halland har milt kustklimat längs E6, men inåt landet stiger terrängen, och där kan vägen vara frusen medan kusten har plusgrader." },
  { kod: 14, namn: "Västra Götalands län", kort: "Västra Götaland", slug: "vastra-gotaland",
    stycke: "Västra Götaland är stort, och väglaget kan skilja sig mycket mellan kusten längs E6 och inlandet kring E20 och E45." },
  { kod: 17, namn: "Värmlands län", kort: "Värmland", slug: "varmland",
    stycke: "I Värmland kommer vintern tidigt i norr och i skogsbygden. E18, E45 och E16 går genom länet." },
  { kod: 18, namn: "Örebro län", kort: "Örebro län", slug: "orebro",
    stycke: "Örebro län har både slätten kring Örebro och skogsbygd i norr och väster, och väg 50, E18 och E20 kan ha olika väglag samma morgon." },
  { kod: 19, namn: "Västmanlands län", kort: "Västmanland", slug: "vastmanland",
    stycke: "Västmanland har slättbygd vid Mälaren och skogsbygd i norr. E18 och väg 56 och 70 går genom länet." },
  { kod: 20, namn: "Dalarnas län", kort: "Dalarna", slug: "dalarna",
    stycke: "Dalarna har lång vinter i fjällen och skogsbygden, och väg 70, E16 och E45 korsar länet. På höjderna och i dalgångarna kan vägbanan frysa tidigt på hösten." },
  { kod: 21, namn: "Gävleborgs län", kort: "Gävleborg", slug: "gavleborg",
    stycke: "I Gävleborg går E4 längs kusten och väg 83 och 84 inåt landet, där vintern ofta är kallare och kommer tidigare än vid kusten." },
  { kod: 22, namn: "Västernorrlands län", kort: "Västernorrland", slug: "vasternorrland",
    stycke: "Västernorrland har kuperad terräng längs E4 och Höga kusten, där backar och broar kan bli hala före resten av vägen." },
  { kod: 23, namn: "Jämtlands län", kort: "Jämtland", slug: "jamtland",
    stycke: "Jämtland har lång vinter och fjällvägar längs E14 och E45, där väglaget kan ändras snabbt med höjden." },
  { kod: 24, namn: "Västerbottens län", kort: "Västerbotten", slug: "vasterbotten",
    stycke: "Västerbotten sträcker sig från kusten vid E4 till fjällen längs E12. Vintern är lång, och omslagen kring noll grader på hösten och våren ger ofta halkan." },
  { kod: 25, namn: "Norrbottens län", kort: "Norrbotten", slug: "norrbotten",
    stycke: "Norrbotten har landets längsta vinter, med E4, E10 och E45 genom länet. Kylan är vanlig här, och halkan kommer ofta när det blir mildare och snön eller isen blir blöt." },
];

/** De stora vägarna (planens §6). Stycket är skrivet för hand och säger bara var vägen går. */
export const VAGAR: { nyckel: string; namn: string; rubrik: string; slug: string; stycke: string }[] = [
  { nyckel: "e4", namn: "E4", rubrik: "E4", slug: "e4",
    stycke: "E4 går från Helsingborg via Jönköping, Linköping, Stockholm, Gävle, Sundsvall, Umeå och Luleå till Haparanda, från mild kustvinter i söder till lång vinter i norr." },
  { nyckel: "e6", namn: "E6", rubrik: "E6", slug: "e6",
    stycke: "E6 går längs västkusten från Trelleborg via Malmö, Helsingborg, Halmstad och Göteborg till norska gränsen vid Svinesund." },
  { nyckel: "e18", namn: "E18", rubrik: "E18", slug: "e18",
    stycke: "E18 går från norska gränsen i Värmland via Karlstad, Örebro och Västerås till Stockholm och Kapellskär." },
  { nyckel: "e20", namn: "E20", rubrik: "E20", slug: "e20",
    stycke: "E20 går från Malmö via Göteborg, Skövde, Örebro och Eskilstuna till Stockholm." },
  { nyckel: "e22", namn: "E22", rubrik: "E22", slug: "e22",
    stycke: "E22 går längs sydostkusten från Trelleborg via Kristianstad, Karlskrona och Kalmar till Norrköping." },
  { nyckel: "40", namn: "Väg 40", rubrik: "väg 40", slug: "rv40",
    stycke: "Väg 40 går från Göteborg via Borås och Jönköping till Västervik." },
];

/** Pendlarstråken per län (25/10, DECISIONS #722). Skrivet för hand och säger bara var vägarna går och vilka orter de binder ihop;
 *  läget på vägarna står i listan ovanför, ur Trafikverkets rapport. */
export const PENDLING: Record<string, string> = {
  stockholm: "De stora pendlarstråken in mot Stockholm är E4 från Södertälje i söder och från Arlanda och Märsta i norr, E18 från Norrtälje och från Bålsta, E20 från Södertälje och Strängnäs, väg 73 från Nynäshamn och Haninge och väg 222 från Värmdö.",
  uppsala: "Från Uppsala pendlar många söderut på E4 mot Knivsta, Arlanda och Stockholm. Väg 55 går mot Enköping, väg 72 mot Sala och väg 288 mot Gimo och Östhammar. I söder går E18 förbi Bålsta mot Stockholm.",
  sodermanland: "E4 binder ihop Nyköping med Stockholm och Norrköping, och E20 går från Eskilstuna via Strängnäs mot Stockholm. Väg 53 går mellan Nyköping och Eskilstuna, och väg 55 och väg 52 går genom Katrineholm.",
  ostergotland: "E4 binder ihop Norrköping, Linköping och Mjölby. Väg 34 går från Linköping mot Motala, väg 50 från Mjölby mot Motala och Askersund, och väg 51 från Norrköping mot Finspång.",
  jonkoping: "E4 går genom Jönköping och Huskvarna, norrut mot Gränna och söderut mot Värnamo. Väg 40 går mot Borås i väster och mot Nässjö och Eksjö i öster, väg 26 mot Värnamo och Halmstad, och väg 47 mot Falköping.",
  kronoberg: "Från Växjö går väg 25 västerut mot Ljungby och österut mot Kalmar, väg 23 söderut mot Älmhult och Hässleholm, väg 27 mot Värnamo och Karlskrona, och väg 30 mot Jönköping. E4 går genom Ljungby.",
  kalmar: "E22 går längs kusten mellan Kalmar, Oskarshamn och Västervik. Väg 25 går från Kalmar via Nybro mot Växjö, och Ölandsbron förbinder Kalmar med Öland.",
  gotland: "På Gotland går de stora vägarna ut från Visby mot Slite, Hemse och Fårösund. Långa sträckor går över öppet land där blåsten kan göra väglaget sämre.",
  blekinge: "E22 binder ihop Karlskrona, Ronneby, Karlshamn och Sölvesborg. Väg 27 går från Karlskrona mot Växjö och väg 29 från Karlshamn mot Växjö.",
  skane: "E6 går mellan Malmö, Lund och Helsingborg, och E22 från Malmö och Lund via Hörby mot Kristianstad. E65 går mot Ystad, väg 11 mot Sjöbo och Tomelilla, väg 23 mot Höör och Hässleholm, och väg 21 mellan Helsingborg och Kristianstad.",
  halland: "E6 binder ihop Kungsbacka, Varberg, Falkenberg och Halmstad. Väg 41 går från Varberg mot Borås, väg 26 från Halmstad mot Jönköping och väg 25 från Halmstad mot Ljungby.",
  "vastra-gotaland": "Kring Göteborg går E6 norrut mot Kungälv och Uddevalla och söderut mot Kungsbacka. E20 går mot Alingsås och Skövde, väg 40 mot Borås och E45 mot Trollhättan och Vänersborg. Väg 44 går mellan Uddevalla, Trollhättan och Lidköping.",
  varmland: "E18 går genom Karlstad, österut mot Kristinehamn och västerut mot Grums och Årjäng. Väg 61 går mot Kil och Arvika, väg 62 norrut längs Klarälven och väg 63 mot Filipstad. E45 går genom Torsby.",
  orebro: "E18 och E20 går tillsammans från Örebro österut mot Arboga. E20 går söderut mot Hallsberg och E18 västerut mot Karlskoga. Väg 50 går norrut mot Lindesberg och väg 51 söderut mot Finspång.",
  vastmanland: "E18 går genom Västerås, österut mot Enköping och Stockholm och västerut mot Köping och Arboga. Väg 56 går mot Sala och väg 66 norrut.",
  dalarna: "E16 går mellan Falun och Borlänge och vidare mot Gävle och Malung. Väg 70 går från Borlänge mot Mora och söderut mot Avesta, och väg 50 går från Borlänge mot Ludvika.",
  gavleborg: "E4 binder ihop Gävle, Söderhamn och Hudiksvall. Väg 80 går från Gävle mot Sandviken och Falun, väg 83 från Bollnäs mot Ljusdal och väg 84 från Hudiksvall mot Ljusdal.",
  vasternorrland: "E4 binder ihop Sundsvall, Härnösand och Örnsköldsvik och går över Högakustenbron. E14 går från Sundsvall mot Östersund, och väg 90 går från Härnösand mot Kramfors och Sollefteå.",
  jamtland: "Från Östersund går E14 västerut mot Åre och österut mot Sundsvall, och E45 går söderut mot Svenstavik. Fjällvägarna kan ha vinterväglag långt in på våren.",
  vasterbotten: "E4 binder ihop Umeå och Skellefteå, och E12 går från Umeå inåt landet mot Lycksele.",
  norrbotten: "E4 binder ihop Luleå, Piteå och Kalix. E10 går från Luleå via Boden mot Gällivare och Kiruna, och väg 97 går från Boden mot Jokkmokk.",
};

/** Pendlarstråken (2/11: flyttade hit ur rutan, ruta.html i halkvakt-karta, så att Datawrapper-tabellerna kan räknas här; rutan
 *  har kvar sin kopia tills den läser data/strak.json). Nyckeln är länets slug (länets standard) eller ortens; `lan` när den inte är
 *  länets egen. Delarna är Trafikverkets sträckor med namnen som de står i strackor.json. */
export type Strak = { lan?: string; fran?: string; rubrik?: string; strak: { fran?: string; till: string; delar: [string, string][] }[] };
export const STRAK: Record<string, Strak> = {
  "varmland": {"fran":"Karlstad","strak":[{"till":"Kristinehamn","delar":[["E 18","Karlstad - Kristinehamn"]]},{"till":"Arvika","delar":[["Väg 61","Kil - Karlstad"],["Väg 61","Högboda - Kil"],["Väg 61","Arvika - Högboda"]]},{"till":"Säffle","delar":[["E 18","Grums - Karlstad"],["E 18","Segmon - Grums"],["E 45","Segmon - Säffle"]]},{"till":"Sunne och Torsby","delar":[["E 18","Grums - Karlstad"],["E 45","Fagerås - Grums"],["E 45","Sunne - Fagerås"],["E 45","Torsby - Sunne"]]},{"till":"Filipstad","delar":[["Väg 63","Molkom - Karlstad"],["Väg 63","Filipstad - Molkom"]]},{"till":"Årjäng","delar":[["E 18","Grums - Karlstad"],["E 18","Segmon - Grums"],["E 18","Långserud - Segmon"],["E 18","Årjäng - Långserud"]]}]},
  "halsingland": {"lan":"gavleborg","rubrik":"Stråken i Hälsingland just nu","strak":[{"fran":"Hudiksvall","till":"Söderhamn","delar":[["E 4","Hudiksvall - Enånger"],["E 4","Enånger - Söderhamn"]]},{"fran":"Söderhamn","till":"Gävle","delar":[["E 4","Söderhamn - Axmartavlan"],["E 4","Axmartavlan - Gävle"]]},{"fran":"Söderhamn","till":"Bollnäs","delar":[["Väg 50","Söderhamn - Bollnäs"]]},{"fran":"Bollnäs","till":"Ljusdal","delar":[["Väg 83","Undersvik - Bollnäs"],["Väg 83","Ljusdal - Undersvik"]]},{"fran":"Hudiksvall","till":"Ljusdal","delar":[["Väg 84","Delsbo - Hudiksvall"],["Väg 84","Ljusdal - Delsbo"]]},{"fran":"Bollnäs","till":"Alfta","delar":[["Väg 50","Bollnäs - Alfta"]]}]},
  "ljusnan": {"lan":"gavleborg","fran":"Bollnäs","strak":[{"till":"Söderhamn","delar":[["Väg 50","Söderhamn - Bollnäs"]]},{"till":"Alfta och Edsbyn","delar":[["Väg 50","Bollnäs - Alfta"],["Väg 50","Alfta - Lamborn"]]},{"till":"Ljusdal","delar":[["Väg 83","Undersvik - Bollnäs"],["Väg 83","Ljusdal - Undersvik"]]},{"till":"Tönnebro och E4","delar":[["Väg 83","Bollnäs - Tönnebro"]]}]},
  "soderhamn": {"lan":"gavleborg","fran":"Söderhamn","strak":[{"till":"Hudiksvall","delar":[["E 4","Enånger - Söderhamn"],["E 4","Hudiksvall - Enånger"]]},{"till":"Gävle","delar":[["E 4","Söderhamn - Axmartavlan"],["E 4","Axmartavlan - Gävle"]]},{"till":"Bollnäs","delar":[["Väg 50","Söderhamn - Bollnäs"]]}]},
  "ljusdal": {"lan":"gavleborg","fran":"Ljusdal","strak":[{"till":"Bollnäs","delar":[["Väg 83","Ljusdal - Undersvik"],["Väg 83","Undersvik - Bollnäs"]]},{"till":"Hudiksvall","delar":[["Väg 84","Ljusdal - Delsbo"],["Väg 84","Delsbo - Hudiksvall"]]},{"till":"Kårböle","delar":[["Väg 84","Korskrogen - Ljusdal"],["Väg 84","Kårböle - Korskrogen"]]},{"till":"Ramsjö","delar":[["Väg 83","Tallåsen - Ljusdal"],["Väg 83","Ramsjö - Tallåsen"]]}]},
  "vasteras": {"lan":"vastmanland","fran":"Västerås","strak":[{"till":"Köping","delar":[["E 18","Köping - Västerås"]]},{"till":"Arboga","delar":[["E 18","Köping - Västerås"],["E 18","Arboga - Köping"]]},{"till":"Sala","delar":[["Väg 56","Sala - Västerås"]]},{"till":"Fagersta","delar":[["Väg 66","Ramnäs - Västerås"],["Väg 66","Fagersta - Ramnäs"]]},{"till":"Enköping","delar":[["E 18","Västerås - Enköping"]]}]},
  "sala": {"lan":"vastmanland","fran":"Sala","strak":[{"till":"Västerås","delar":[["Väg 56","Sala - Västerås"]]},{"till":"Avesta","delar":[["Väg 70","Avesta - Sala"]]},{"till":"Fjärdhundra","delar":[["Väg 70","Sala - Fjärdhundra"]]},{"till":"Norberg","delar":[["Väg 256","Salbohed - Sala (Kolbäcksbro)"],["Väg 256","Norberg - Salbohed"]]}]},
  "orebro": {"lan":"orebro","fran":"Örebro","strak":[{"till":"Lindesberg","delar":[["Väg 50","Lindesberg - Örebro"]]},{"till":"Laxå","delar":[["E 20","Örebro - Laxå"]]},{"till":"Karlskoga","delar":[["E 18","Lekhyttan - Trafikplats Adolfsberg"]]},{"till":"Arboga","delar":[["E 18","Trafikplats Adolfsberg - Länsgräns Västmanland/Örebro län"]]},{"till":"Odensbacken","delar":[["Väg 207","Odensbacken - Örebro"]]}]},
  "falun": {"lan":"dalarna","fran":"Falun","strak":[{"till":"Borlänge","delar":[["E 16","Falun - Borlänge"]]},{"till":"Rättvik","delar":[["Väg 69","Rättvik - Falun"]]},{"till":"Hedemora","delar":[["Väg 69","Falun - Hedemora"]]},{"till":"Hofors","delar":[["E 16","Hofors - Falun"]]},{"till":"Enviken","delar":[["Väg 50","Enviken - Falun"]]}]},
  "gavle": {"lan":"gavleborg","fran":"Gävle","strak":[{"till":"Söderhamn","delar":[["E 4","Axmartavlan - Gävle"],["E 4","Söderhamn - Axmartavlan"]]},{"till":"Sandviken och Hofors","delar":[["E 16","Gävle - Hofors"]]},{"till":"Skutskär","delar":[["Väg 76","Gävle - Skutskär"]]},{"till":"Gysinge","delar":[["Väg 56","Valbo - Gysinge"]]},{"till":"Hyttön","delar":[["E 4","Gävle - Hyttön"]]}]},
  "eskilstuna": {"lan":"sodermanland","fran":"Eskilstuna","strak":[{"till":"Strängnäs","delar":[["E 20","Strängnäs - Eskilstuna"]]},{"till":"Kungsör","delar":[["E 20","Eskilstuna - Kungsör"]]},{"till":"Malmköping","delar":[["Väg 53","Eskilstuna - Malmköping"]]},{"till":"Kvicksund","delar":[["Väg 56","Kvicksund - Eskilstuna"]]},{"till":"Katrineholm","delar":[["Väg 230","Eskilstuna - Stora Sundby"],["Väg 56","Stora Sundby - Katrineholm"]]}]},
  "nykoping": {"lan":"sodermanland","fran":"Nyköping","strak":[{"till":"Kolmården","delar":[["E 4","Nyköping - Kolmården"]]},{"till":"Vagnhärad","delar":[["E 4","Vagnhärad - Nyköping"]]},{"till":"Oxelösund","delar":[["Väg 53","Nyköping - Oxelösund"]]},{"till":"Katrineholm","delar":[["Väg 52","Nyköping - Bettna"],["Väg 52","Bettna - Katrineholm"]]},{"till":"Malmköping","delar":[["Väg 53","Malmköping - Nyköping"]]}]},
  "uppsala": {"lan":"uppsala","fran":"Uppsala","strak":[{"till":"Enköping","delar":[["Väg 55","Uppsala - Enköping"]]},{"till":"Knivsta","delar":[["E 4","Uppsala - Knivsta"]]},{"till":"Björklinge","delar":[["E 4","Björklinge - Uppsala"]]},{"till":"Östhammar","delar":[["Väg 288","Gimo - Uppsala"],["Väg 288","Östhammar - Gimo"]]},{"till":"Sala","delar":[["Väg 72","Uppsala - Vittinge"],["Väg 72","Vittinge - Sala"]]}]},
  "enkoping": {"lan":"uppsala","fran":"Enköping","strak":[{"till":"Uppsala","delar":[["Väg 55","Uppsala - Enköping"]]},{"till":"Bålsta","delar":[["E 18","Enköping - Bålsta"]]},{"till":"Fjärdhundra","delar":[["Väg 70","Fjärdhundra - Enköping"]]},{"till":"Hjulstabron","delar":[["Väg 55","Enköping - Hjulstabron"]]}]},
  "lulea": {"lan":"norrbotten","fran":"Luleå","strak":[{"till":"Boden","delar":[["Väg 97","Boden - Luleå"]]},{"till":"Piteå","delar":[["E 4","Luleå - Rosvik"],["E 4","Rosvik - Piteå"]]},{"till":"Kalix","delar":[["E 4","Töre - Luleå"],["E 4","Kalix - Töre"]]}]},
  "pitea": {"lan":"norrbotten","fran":"Piteå","strak":[{"till":"Luleå","delar":[["E 4","Rosvik - Piteå"],["E 4","Luleå - Rosvik"]]},{"till":"Jävre","delar":[["E 4","Piteå - Jävre"]]},{"till":"Älvsbyn","delar":[["Väg 374","Älvsbyn - Piteå"]]}]},
  "haparanda": {"lan":"norrbotten","fran":"Haparanda","strak":[{"till":"Kalix","delar":[["E 4","Haparanda - Kalix"]]},{"till":"Övertorneå","delar":[["Väg 99","Hedenäset - Haparanda"],["Väg 99","Övertorneå - Hedenäset"]]},{"till":"Pajala","delar":[["Väg 99","Hedenäset - Haparanda"],["Väg 99","Övertorneå - Hedenäset"],["Väg 99","Pello - Övertorneå"],["Väg 99","Pajala - Pello"]]},{"till":"Luleå","delar":[["E 4","Haparanda - Kalix"],["E 4","Kalix - Töre"],["E 4","Töre - Luleå"]]}]},
  "umea": {"lan":"vasterbotten","fran":"Umeå","strak":[{"till":"Vännäs","delar":[["E 12","Vännäs - Umeå"]]},{"till":"Holmsund","delar":[["E 12","Umeå - Holmsund"]]},{"till":"Skellefteå","delar":[["E 4","Lövånger - Umeå"],["E 4","Skellefteå - Lövånger"]]},{"till":"Husum","delar":[["E 4","Umeå - Husum"]]},{"till":"Vindeln","delar":[["Väg 363","Långviksvallen - Umeå"],["Väg 363","Vindeln - Långviksvallen"]]}]},
  "skelleftea": {"lan":"vasterbotten","fran":"Skellefteå","strak":[{"till":"Umeå","delar":[["E 4","Skellefteå - Lövånger"],["E 4","Lövånger - Umeå"]]},{"till":"Jävre","delar":[["E 4","Jävre - Skellefteå"]]},{"till":"Boliden","delar":[["Väg 95","Boliden - Skellefteå"]]},{"till":"Burträsk","delar":[["Väg 364","Skellefteå - Burträsk"]]},{"till":"Skelleftehamn","delar":[["Väg 372","Skelleftehamn - Skellefteå"]]}]},
  "ostersund": {"lan":"jamtland","fran":"Östersund","strak":[{"till":"Krokom","delar":[["E 14","Krokom - Brunflo"]]},{"till":"Järpen","delar":[["E 14","Krokom - Brunflo"],["E 14","Järpen - Krokom"]]},{"till":"Bräcke","delar":[["E 14","Brunflo - Bräcke"]]},{"till":"Hallviken","delar":[["E 45","Hallviken - Östersund"]]},{"till":"Åsarna","delar":[["E 45","Brunflo - Åsarna"]]},{"till":"Stugun","delar":[["Väg 87","Östersund - Stugun"]]}]},
  "sveg": {"lan":"jamtland","fran":"Sveg","strak":[{"till":"Hede","delar":[["Väg 84","Hede - Sveg"]]},{"till":"Ytterhogdal","delar":[["Väg 84","Sveg - Kårböle"],["E 45","Ytterhogdal - Älvros"]]},{"till":"Kårböle","delar":[["Väg 84","Sveg - Kårböle"]]},{"till":"Åsarna","delar":[["Väg 84","Sveg - Kårböle"],["E 45","Ytterhogdal - Älvros"],["E 45","Åsarna - Ytterhogdal"]]}]},
  "sundsvall": {"lan":"vasternorrland","fran":"Sundsvall","strak":[{"till":"Härnösand","delar":[["E 4","Härnösand - Sundsvall"]]},{"till":"Gnarp","delar":[["E 4","Sundsvall Trafikplats Skönsmon - Gnarp"]]},{"till":"Ånge","delar":[["E 14","Matfors - Sundsvall"],["E 14","Stöde - Matfors"],["E 14","Ånge - Stöde"]]},{"till":"Indal","delar":[["Väg 86","Indal - Sundsvall"]]}]},
  "ornskoldsvik": {"lan":"vasternorrland","fran":"Örnsköldsvik","strak":[{"till":"Husum","delar":[["E 4","Husum - Örnsköldsvik"]]},{"till":"Härnösand","delar":[["E 4","Örnsköldsvik - Docksta"],["E 4","Docksta - Gallsäter"],["E 4","Gallsäter - Härnösand"]]},{"till":"Sollefteå","delar":[["Väg 335","Örnsköldsvik - Grillom"],["Väg 335","Grillom - Sollefteå"]]}]},
  "harnosand": {"lan":"vasternorrland","fran":"Härnösand","strak":[{"till":"Sundsvall","delar":[["E 4","Härnösand - Sundsvall"]]},{"till":"Gallsäter","delar":[["E 4","Gallsäter - Härnösand"]]},{"till":"Örnsköldsvik","delar":[["E 4","Gallsäter - Härnösand"],["E 4","Docksta - Gallsäter"],["E 4","Örnsköldsvik - Docksta"]]}]},
  "kalmar": {"lan":"kalmar","fran":"Kalmar","strak":[{"till":"Oskarshamn","delar":[["E 22","Ålem - Kalmar"],["E 22","Oskarshamn - Ålem"]]},{"till":"Nybro","delar":[["Väg 25","Kalmar - Nybro"]]},{"till":"Brömsebro","delar":[["E 22","Kalmar - Brömsebro"]]},{"till":"Färjestaden","delar":[["Väg 137","Färjestaden - Kalmar / Ölandsbron"]]},{"till":"Högsby","delar":[["E 22","Ålem - Kalmar"],["Väg 34","Högsby - Ålem"]]}]},
  "borgholm": {"lan":"kalmar","fran":"Borgholm","strak":[{"till":"Kalmar","delar":[["Väg 136","Borgholm - Färjestaden"],["Väg 137","Färjestaden - Kalmar / Ölandsbron"]]},{"till":"Mörbylånga","delar":[["Väg 136","Borgholm - Färjestaden"],["Väg 136","Färjestaden - Mörbylånga"]]},{"till":"Löttorp","delar":[["Väg 136","Löttorp - Borgholm"]]}]},
  "vaxjo": {"lan":"kronoberg","fran":"Växjö","strak":[{"till":"Alvesta","delar":[["Väg 25","Växjö - Alvesta"]]},{"till":"Ljungby","delar":[["Väg 25","Växjö - Alvesta"],["Väg 25","Alvesta - Ljungby"]]},{"till":"Lammhult","delar":[["Väg 30","Lammhult - Växjö"]]},{"till":"Eriksmåla","delar":[["Väg 25","Eriksmåla - Växjö"]]},{"till":"Eneryda","delar":[["Väg 23","Växjö Trafikplats Helgevärma - Eneryda"]]},{"till":"Djuramåla","delar":[["Väg 27","Växjö Fagrabäcksrondellen - Ingelstad"],["Väg 27","Ingelstad - Djuramåla"]]}]},
  "karlskrona": {"lan":"blekinge","fran":"Karlskrona","strak":[{"till":"Ronneby","delar":[["E 22","Karlskrona - Ronneby"]]},{"till":"Karlshamn","delar":[["E 22","Karlskrona - Ronneby"],["E 22","Ronneby - Karlshamn"]]},{"till":"Brömsebro","delar":[["E 22","Brömsebro - Karlskrona"]]},{"till":"Vissefjärda","delar":[["Väg 28","Vissefjärda - Karlskrona"]]}]},
  "karlshamn": {"lan":"blekinge","fran":"Karlshamn","strak":[{"till":"Ronneby","delar":[["E 22","Ronneby - Karlshamn"]]},{"till":"Karlskrona","delar":[["E 22","Ronneby - Karlshamn"],["E 22","Karlskrona - Ronneby"]]},{"till":"Bromölla","delar":[["E 22","Karlshamn - Bromölla"]]},{"till":"Tingsryd","delar":[["Väg 29","Tingsryd - Karlshamn"]]},{"till":"Olofström","delar":[["Väg 126","Fridafors - Karlshamn"],["Väg 116","Fridafors - Olofström"]]}]},
  "kristianstad": {"lan":"skane","fran":"Kristianstad","strak":[{"till":"Hässleholm","delar":[["Väg 21","Kristianstad - Hässleholm"]]},{"till":"Bromölla","delar":[["E 22","Bromölla - Kristianstad"]]},{"till":"Hörby","delar":[["E 22","Kristianstad - Tollarp"],["E 22","Tollarp - Hörby"]]},{"till":"Broby","delar":[["Väg 19","Broby - Kristianstad"]]}]},
  "ystad": {"lan":"skane","fran":"Ystad","strak":[{"till":"Malmö","delar":[["E 65","Ystad Ringvägen - Svedala"],["E 65","Svedala - Malmö"]]},{"till":"Simrishamn","delar":[["Väg 9","Simrishamn - Ystad"]]},{"till":"Tomelilla","delar":[["Väg 19","Tomelilla - Ystad"]]},{"till":"Sjöbo","delar":[["Väg 13","Sjöbo - Ystad"]]},{"till":"Trelleborg","delar":[["Väg 9","Ystad - Trelleborg"]]}]},
  "trelleborg": {"lan":"skane","fran":"Trelleborg","strak":[{"till":"Malmö","delar":[["E 6","Malmö Trafikplats Petersborg - Trelleborg"]]},{"till":"Svedala","delar":[["Väg 108","Svedala - Trelleborg"]]},{"till":"Ystad","delar":[["Väg 9","Ystad - Trelleborg"]]}]},
  "hassleholm": {"lan":"skane","fran":"Hässleholm","strak":[{"till":"Kristianstad","delar":[["Väg 21","Kristianstad - Hässleholm"]]},{"till":"Osby","delar":[["Väg 23","Osby - Hässleholm"]]},{"till":"Höör","delar":[["Väg 23","Hässleholm - Höör"]]},{"till":"Perstorp","delar":[["Väg 21","Hässleholm - Perstorp"]]},{"till":"Örkelljunga","delar":[["Väg 24","Hässleholm - Örkelljunga"]]},{"till":"Markaryd","delar":[["Väg 117","Markaryd - Hässleholm"]]}]},
  "boras": {"lan":"vastra-gotaland","fran":"Borås","strak":[{"till":"Göteborg","delar":[["Väg 40","Borås - Bollebygd"],["Väg 40","Bollebygd - Landvetter"],["Väg 40","Landvetter - Kallebäcksmotet Göteborg"]]},{"till":"Ulricehamn","delar":[["Väg 40","Getared - Borås"],["Väg 40","Ulricehamn - Getared"]]},{"till":"Kinna","delar":[["Väg 41","Borås - Kinna"]]},{"till":"Vårgårda","delar":[["Väg 42","Tämta - Borås"],["Väg 42","Vårgårda - Tämta"]]},{"till":"Kila","delar":[["Väg 27","Borås - Kila"]]}]},
  "ulricehamn": {"lan":"vastra-gotaland","fran":"Ulricehamn","strak":[{"till":"Borås","delar":[["Väg 40","Ulricehamn - Getared"],["Väg 40","Getared - Borås"]]},{"till":"Bottnaryd","delar":[["Väg 40","Bottnaryd - Ulricehamn"]]},{"till":"Falköping","delar":[["Väg 46","Åsarp - Ulricehamn"],["Väg 46","Falköping - Åsarp"]]},{"till":"Limmared","delar":[["Väg 157","Ulricehamn - Gällstad"],["Väg 157","Gällstad - Limmared"]]}]},
};

/** Vägnumret utan form: väglaget skriver "E 4" och "Väg 40", olyckorna "E4" och "Väg 274". */
export const vagNyckel = (s: string | null) => (s ?? "").toLowerCase().replace(/\s+/g, "").replace(/^väg/, "");

/** `linje` (9/11): sträckans geometri, [lon, lat] per linje, så att en ortssida kan välja avsnitten nära orten när inget bär dess namn. */
export type LanSegment = { code: number | null; text: string | null; info: string[]; road: string | null; plats: string | null; lan: number | null;
  linje?: [number, number][][];
  // Ny halkrisk och vinterväglag (DECISIONS #897, kort #668 steg R3), ur vaglag_hal_sedan() (sql/117) och Trafikverkets egna fält
  // (sql/116). `sedan` = när det hala läget började; `sedanKand` = om början är känd, annars är sträckan hal minst sedan dess;
  // `ny` = halt i mindre än ett dygn, eller höjd till Mycket besvärligt inom ett dygn; `nySedan` = händelsen som gjorde den ny.
  sedan?: string | null; sedanKand?: boolean; ny?: boolean; nySedan?: string | null;
  varning?: string[]; orsak?: string[]; atgard?: string[] };
export type LanStation = { name: string; yta: number; fukt: boolean; lan: number; vag?: string | null; lon?: number; lat?: number };
export type LanOlycka = { road: string | null; start: string | null; allvar: string | null; lan: number | null };

/** SMHI:s varning för ett område, som raden ligger i smhi_warnings (sql/001). */
export type SmhiRad = { event_sv: string; level_sv: string; level_code: string; description_sv?: string | null; area_name: string | null;
  affected_areas?: { id?: number; sv?: string }[] | null; approx_start?: string | Date | null; approx_end?: string | Date | null };
export type Vagvarning = { event: string; niva: string; nivaKod: string; text: string | null; omrade: string; lan: number[]; start: string | null; slut: string | null };

/** Vägvarningarna (1/11): samma ord som kvällsförvarningen, Halkvakt live och MCP-tjänsten (snö, underkylt regn, isbeläggning,
 *  ishalka, halka), bara gul, orange och röd nivå (ett meddelande är ingen varning), inget till havs. Länen ur områdets namn och
 *  SMHI:s berörda områden: "Värmlands län" och "Norrbottens fjäll" hör till sina län; ett område utan län visas för sig. */
export const SMHI_VAG = /snö|underkyl|isbel|ishalk|halk/i;
/** En varning till havs ("Medelvind till havs", "Isbeläggning till havs"): ordet står i händelsen eller i området. En regel för
 *  varningssidan och meta.json:s smhi_vinter (H2 1/12: havet ska bort innan meta.json behåller tre). */
export const tillHavs = (r: { event_sv?: string | null; area_name?: string | null }) => /havs?\b/i.test(`${r.event_sv ?? ""} ${r.area_name ?? ""}`);
const LS_NIVAER = ["RED", "ORANGE", "YELLOW"];
const lsLanStam = (namn: string) => namn.replace(/ län$/, "").replace(/s$/, "").toLowerCase();
const lsIso = (x: string | Date | null | undefined) => (x ? new Date(x).toISOString() : null);
export function vagvarningar(rader: SmhiRad[]): Vagvarning[] {
  return rader
    .filter((r) => SMHI_VAG.test(r.event_sv ?? "") && LS_NIVAER.includes(r.level_code) && !tillHavs(r))
    .map((r) => {
      const namn = [r.area_name ?? "", ...(r.affected_areas ?? []).map((a) => a?.sv ?? "")].filter(Boolean);
      const lan = LAN.filter((l) => namn.some((n) => n.toLowerCase().includes(lsLanStam(l.namn)))).map((l) => l.kod);
      return { event: r.event_sv, niva: r.level_sv, nivaKod: r.level_code, text: r.description_sv ?? null,
        omrade: r.area_name ?? namn.join(", "), lan, start: lsIso(r.approx_start), slut: lsIso(r.approx_end) };
    })
    .sort((a, b) => LS_NIVAER.indexOf(a.nivaKod) - LS_NIVAER.indexOf(b.nivaKod) || a.omrade.localeCompare(b.omrade, "sv"));
}

const lsEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lsGrad = (c: number) => `${c.toFixed(1).replace(".", ",").replace("-", "−")} °C`;
const lsTid = (d: Date, datum = true) => new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit", ...(datum ? { day: "numeric", month: "short" } : {}),
}).format(d);
const lsPlural = (n: number, en: string, flera: string) => `${n} ${n === 1 ? en : flera}`;

// Samma ram som resten av halkvakt.se (16/10): sajtens delade stil `assets/hv.css` i kartrepot plus det sidorna själva behöver.
const LS_STIL = `.dok{max-width:760px}.svar{font:500 19px/1.5 var(--sans);color:var(--text);background:var(--panel);border:1px solid var(--kant);border-radius:18px;padding:18px 22px;margin:18px 0 8px}
.dok nav p{line-height:2.1}.dok nav a{white-space:nowrap}.tabell{overflow-x:auto}.dok td+td,.dok th+th{white-space:nowrap;text-align:right}
.ladda{display:grid;gap:12px;background:var(--panel);border:1px solid var(--kant);border-radius:18px;padding:22px 24px;margin-top:44px}
.ladda b{font-size:19px}.ladda p{margin:0}
.dok a.knapp{color:var(--mark);text-decoration:none}
.lankarta{position:relative;display:block;height:min(62vw,440px);margin:22px 0 6px;background:var(--panel);border:1px solid var(--kant);border-radius:18px;overflow:hidden}
.kartforklaring{font-size:13px;margin:4px 0 0}.kartforklaring .gul{color:#FFC94A}.kartforklaring .prognos{color:#FF8F6B}.kartforklaring .grans{color:#C9D3D8;letter-spacing:-1px}
.ortlive iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.lankarta canvas{position:absolute;inset:0;width:100%;height:100%}.lankarta span{position:absolute;left:16px;bottom:12px;font:500 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--dampad)}
.vaglista{list-style:none;padding:0;margin:0}.vaglista li{padding:12px 0;border-top:1px dashed #253036}.vaglista li:first-child{border-top:0}
.vaglista b{font:600 13px var(--mono);letter-spacing:.08em;margin-right:10px}.vaglista .halt{color:var(--gul)}.vaglista small{display:block;color:var(--dampad);font-size:14px;margin-top:2px}
.fragor h3{font-size:17px;margin:20px 0 4px}.fragor p{margin:0}
.varnad{background:var(--panel);border:1px solid var(--kant);border-radius:14px;padding:12px 16px;margin:10px 0}
.approta{display:grid;gap:12px;max-width:560px;margin:18px 0 8px;padding:16px;background:var(--panel);border:1px solid var(--gul);border-radius:18px}
.approta .huvud{display:flex;gap:12px;align-items:center}.approta .ikon{flex:none;width:46px;height:46px;border-radius:12px;background:var(--gul);display:grid;place-items:center}
.approta .ikon svg{width:26px}.approta p{margin:0}.approta .et{font:500 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--gul)}
.approta b{display:block;font-size:17px;line-height:1.25;letter-spacing:-.01em}.dok .approta a.knapp{display:flex;justify-content:center;min-height:48px;color:var(--mark);text-decoration:none}
.approta .liten{font-size:13px;color:var(--dampad);text-align:center}.approta .liten a{color:var(--text2)}
.butiker{display:flex;flex-wrap:wrap;gap:10px}
.sidospalt{display:none}
@media (min-width:1100px){.sidmed{display:grid;grid-template-columns:minmax(0,760px) 340px;gap:56px;justify-content:space-between;align-items:start}
.sidmed .dok .approta{display:none}.sidospalt{display:grid;gap:14px;position:sticky;top:96px;margin-top:64px;padding:24px;background:var(--panel);border:1px solid var(--gul);border-radius:20px}
.sidospalt p{margin:0}.sidospalt .et{font:500 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--gul)}
.sidospalt b{font-size:22px;line-height:1.2;letter-spacing:-.01em}.sidospalt .under{color:var(--text2);font-size:15px}
.sidospalt ul{list-style:none;margin:0;padding:0;display:grid;gap:8px;font-size:15px}.sidospalt li{position:relative;padding-left:20px}
.sidospalt li::before{content:"";position:absolute;left:2px;top:8px;width:8px;height:8px;border-radius:50%;background:var(--gul)}
.sidospalt .butiker{display:grid}.sidospalt .butiker .knapp{justify-content:center;color:var(--mark);text-decoration:none}}.dok a.knapp.sek{background:transparent;color:var(--text);border:1px solid #34424A}`;
// App Store med kampanjkod per knapp (27/10, DECISIONS #732), samma som sajtens övriga sidor.
const lsApp = (ct: string) => `https://apps.apple.com/se/app/halkvakt/id6806939784?ct=${ct}`;
const LS_PLAY = "https://play.google.com/store/apps/details?id=se.halkvakt.app";
// Appens ruta (Axel 8/12, DECISIONS #1075): direkt under kartan, eller under svaret där sidan saknar karta. Två knappar, App Store och
// Google Play (regeln 13/11). data-plattform säger åt assets/besok.js att knappen redan gäller en butik, annars gör skriptet
// ett par av App Store-knappen och Google Play står två gånger (8/12). Texten är Axels: läget i bilen i realtid, utan att behöva kolla sidan igen.
// Högerspalten på datorn (Axel 8/12, DECISIONS #1076): sidans kolumn är 760 px, och den tomma ytan till höger bär appens ruta,
// som står kvar när man scrollar. På mobilen syns den inte, och rutan under kartan står kvar.
const lsSidospalt = (ct: string) => `<aside class="sidospalt" aria-label="Appen Halkvakt"><p class="et">När du kör</p><b>Ladda ned appen och få väglaget i realtid i bilen.</b>
<ul><li>Rösten varnar för halka, olyckor, vilt och fartkameror</li><li>Planera resan och se läget längs vägen</li><li>Vakten vaknar själv när du kör</li></ul>
<p class="under">Gratis för iPhone och Android. Inget konto.</p>
<div class="butiker"><a class="knapp" data-plattform="ios" href="${lsApp(ct + "-sida")}">App Store</a><a class="knapp" data-plattform="android" href="${LS_PLAY}">Google Play</a></div></aside>
`;
// Kompakt (Axel 8/12, förslag A, DECISIONS #1077): en knapp för besökarens telefon och en liten länk till den andra butiken.
// HTML:en bär App Store; assets/besok.js byter till Google Play på Android, så sidan fungerar också utan skript.
const LS_APPIKON = `<svg viewBox="3 3 94 83" aria-hidden="true"><path fill-rule="evenodd" fill="#080B0D" d="M55.196 6 L96.196 77 A6 6 0 0 1 91 86 L9 86 A6 6 0 0 1 3.804 77 L44.804 6 A6 6 0 0 1 55.196 6 Z M46.4 32 L53.6 32 L52 58 L48 58 Z M45.6 68 A4.4 4.4 0 1 0 54.4 68 A4.4 4.4 0 1 0 45.6 68 Z"/></svg>`;
const lsAppRuta = (ct: string) => `<div class="approta appval"><div class="huvud"><span class="ikon">${LS_APPIKON}</span><div><p class="et">När du kör</p><b>Ladda ned appen och få väglaget i realtid i bilen.</b></div></div>
<a class="knapp appval-knapp" data-plattform="ios" href="${lsApp(ct)}">Hämta i App Store</a>
<p class="liten">Gratis · rösten varnar medan du kör<br><a class="appval-annan" href="${LS_PLAY}">Har du Android? Google Play</a></p></div>
`;
const LS_MARKE = `<svg viewBox="3 3 94 83" aria-hidden="true"><path fill-rule="evenodd" fill="#FFC94A" d="M55.196 6 L96.196 77 A6 6 0 0 1 91 86 L9 86 A6 6 0 0 1 3.804 77 L44.804 6 A6 6 0 0 1 55.196 6 Z M46.4 32 L53.6 32 L52 58 L48 58 Z M45.6 68 A4.4 4.4 0 1 0 54.4 68 A4.4 4.4 0 1 0 45.6 68 Z"/></svg>`;

const LS_TRV_DATA = { "@type": "Dataset", name: "Trafikverkets öppna data: väglag, vägväderstationer och olyckor",
  description: "Trafikverkets öppna API: rapporterat väglag per vägavsnitt, vägbanans temperatur vid vägväderstationerna och pågående olyckor.",
  creator: { "@type": "Organization", name: "Trafikverket", url: "https://www.trafikverket.se/" },
  license: "https://creativecommons.org/publicdomain/zero/1.0/" };
const LS_SMHI_DATA = { "@type": "Dataset", name: "SMHI:s vädervarningar",
  description: "SMHI:s öppna data om gällande vädervarningar: händelse, nivå, område och ungefärlig giltighetstid.",
  creator: { "@type": "Organization", name: "SMHI", url: "https://www.smhi.se/" },
  // Search Console 4/11: "Missing field license". SMHI:s öppna data är CC BY 4.0 (smhi.se, Villkor för användning).
  license: "https://creativecommons.org/licenses/by/4.0/" };

// Strukturerad data (17/10, DECISIONS #629): vad sidan är, när den skrevs och vilken data den bygger på, så att sökmotorer och
// AI-tjänster kan läsa tiden och källan utan att tolka texten.
function lsJsonLd(o: { titel: string; beskrivning: string; adress: string; now?: Date; smhi?: boolean }): string {
  const d = { "@context": "https://schema.org", "@type": "WebPage", name: o.titel, description: o.beskrivning, url: o.adress, inLanguage: "sv-SE",
    ...(o.now ? { dateModified: o.now.toISOString() } : {}),
    // description och creator (29/10, Search Console): Google läser isBasedOn som en datamängd och kräver description, vill ha creator. Organization, inte GovernmentOrganization: Datasets godtar bara Person eller Organization (1/11).
    isBasedOn: o.smhi ? [LS_TRV_DATA, LS_SMHI_DATA] : LS_TRV_DATA,
    publisher: { "@type": "Organization", name: "Halkvakt", url: `${SIDBAS}/` } };
  return `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>`;
}

// Kort #648 (DECISIONS #899): sidfoten börjar med ansvaret, och menyn länkar till ansvarssidan.
const LS_KALLOR = "Halkvakt är ett stöd, inte en garanti. Källa: Trafikverkets öppna data (CC0): väglag, vägväderstationer och olyckor. Sidan skrivs om var 30:e minut. Fristående från myndigheterna.";
/** Sidorna med karta (länet och orten) ritar prognosen, som räknas ur MET Nordic: CC BY 4.0 kräver källan och att bearbetningen anges
 *  (DECISIONS #898, kort #648). Länken till licensen står i sajtens sidfot. */
const LS_KALLOR_KARTA = "Halkvakt är ett stöd, inte en garanti. Källa: Trafikverkets öppna data (CC0): väglag, vägväderstationer och olyckor. Prognosen på kartan räknas ur data från MET Norway (CC BY 4.0). Sidan skrivs om var 30:e minut. Fristående från myndigheterna.";
function lsSkal(o: { titel: string; beskrivning: string; adress: string; rot: string; innehall: string; ct: string; aktiv?: "lanen"; now?: Date; extra?: string;
  smhi?: boolean; kallor?: string; ladda?: { rubrik: string; text: string } }) {
  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${lsEsc(o.titel)}</title>
<meta name="description" content="${lsEsc(o.beskrivning)}">
<link rel="canonical" href="${o.adress}">
<meta property="og:title" content="${lsEsc(o.titel)}">
<meta property="og:description" content="${lsEsc(o.beskrivning)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${o.adress}">
<meta property="og:locale" content="sv_SE">
<meta property="og:image" content="${SIDBAS}/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="apple-itunes-app" content="app-id=6806939784">
<link rel="icon" type="image/png" href="${o.rot}favicon.png">
<link rel="stylesheet" href="${o.rot}assets/fonts/fonts.css">
<link rel="stylesheet" href="${o.rot}assets/hv.css?v=20261027">
<style>${LS_STIL}</style>
${lsJsonLd(o)}${o.extra ?? ""}
</head>
<body>
<header class="topp">
  <div class="wrap">
    <a class="logo" href="${o.rot}" aria-label="Halkvakt, till startsidan">${LS_MARKE}<b>HALKVAKT</b></a>
    <nav class="meny" aria-label="Huvudmeny">
      <a href="${o.rot}karta.html">Livekartan</a>
      <a href="${o.rot}#storstader">Storstäderna</a>
      <a href="${o.rot}lan/"${o.aktiv === "lanen" ? ' aria-current="page"' : ""}>Länen</a>
      <a href="${o.rot}#vagar">Vägar</a>
      <a href="${o.rot}#appen">Appen</a>
      <a href="${o.rot}om-halkvakt.html">Om Halkvakt</a>
    </nav>
    <a class="knapp" href="${lsApp("huvud")}">Hämta appen</a>
  </div>
</header>
<main class="wrap sidmed">
<div class="dok">
${o.innehall}
<div class="ladda"><b>${lsEsc(o.ladda?.rubrik ?? "Kör du här ofta?")}</b><p>${lsEsc(o.ladda?.text ?? "Appen säger till med rösten innan du är framme vid halkan. Samma data som på den här sidan. Gratis för iPhone och Android.")}</p><div class="butiker"><a class="knapp" data-plattform="ios" href="${lsApp(o.ct)}">App Store</a><a class="knapp" data-plattform="android" href="${LS_PLAY}">Google Play</a></div></div>
</div>
${lsSidospalt(o.ct)}</main>
<footer class="fot">
  <div class="wrap">
    <a class="logo" href="${o.rot}">${LS_MARKE}<b>HALKVAKT</b></a>
    <p class="kallor">${lsEsc(o.kallor ?? LS_KALLOR)}</p>
    <nav aria-label="Sidfot"><a href="${o.rot}lan/">Länen</a><a href="${o.rot}om-halkvakt.html">Om Halkvakt</a><a href="${o.rot}karta.html">Livekartan</a><a href="${o.rot}om.html">Vanliga frågor</a><a href="${o.rot}ansvar.html">Ansvar och källor</a><a href="${o.rot}lan/#vagar">Stora vägar</a><a href="${o.rot}varningar/">SMHI-varningar</a><a href="${o.rot}support.html">Hjälp och kontakt</a><a href="${o.rot}press.html">Press</a><a href="${o.rot}integritet.html">Integritet</a></nav>
  </div>
  <nav class="wrap lanrad" aria-label="Halka per län"><span>Halka i</span>${LAN.map((x) => `<a href="${o.rot}lan/${x.slug}/">${lsEsc(x.kort)}</a>`).join("")}</nav>
</footer>
<script src="/assets/besok.js" defer></script>
</body>
</html>
`;
}

// `tid` (kort #668 steg R5): om väglagets tid gick att läsa, så att sidorna kan skilja ny halkrisk från vinterväglag.
type LanLage = { halt: LanSegment[]; vagavsnitt: number; kalla: LanStation[]; olyckor: LanOlycka[]; tid?: boolean };

function lsLage(kod: number, d: { vaglag: LanSegment[]; stationer: LanStation[]; olyckor: LanOlycka[]; tid?: boolean }): LanLage {
  const segs = d.vaglag.filter((s) => s.lan === kod);
  return {
    tid: d.tid === true,
    halt: segs.filter((s) => arHalt(s.code, s.info)),
    vagavsnitt: segs.length,
    kalla: d.stationer.filter((s) => s.lan === kod && s.yta <= 0).sort((a, b) => a.yta - b.yta),
    olyckor: d.olyckor.filter((o) => o.lan === kod),
  };
}

/** Ny halkrisk och vinterväglag (DECISIONS #897, kort #668 steg R5), med rutans ord: ny halkrisk = sträckor som har blivit hala det
 *  senaste dygnet (databasens räkning, sql/117), vinterväglag = de andra hala. Regeln för halt är densamma (arHalt). Utan tiden
 *  (`tid` falskt) null, och sidan säger "halka eller vinterväglag" som förut, aldrig "ingen ny halkrisk" på grund av ett fel. */
const lsDelning = (halt: LanSegment[], tid?: boolean) =>
  tid ? { ny: halt.filter((s) => s.ny === true).length, vinter: halt.filter((s) => s.ny !== true).length } : null;
/** En vägs eller ett läns rad, som rutans flik Vägarna: "Ny halkrisk på 2, vinterväglag på 3 av 9 sträckor". */
const lsDeladText = (dl: { ny: number; vinter: number }, av: string) => dl.ny && dl.vinter ? `Ny halkrisk på ${dl.ny}, vinterväglag på ${dl.vinter} av ${av}`
  : dl.ny ? `Ny halkrisk på ${dl.ny} av ${av}` : dl.vinter ? `Vinterväglag på ${dl.vinter} av ${av}` : `Ingen halkrisk rapporterad på ${av}`;
/** Sträckans tid efter Trafikverkets ord, som rutans rad: " · ny halkrisk sedan 18 nov. 06:05" eller " · vinterväglag sedan minst …". */
const lsSedan = (s: LanSegment, tid?: boolean) => {
  if (!tid) return "";
  const t = s.ny === true ? s.nySedan ?? s.sedan : s.sedan;
  return ` · ${s.ny === true ? "ny halkrisk" : "vinterväglag"}${t ? ` sedan ${s.ny !== true && s.sedanKand === false ? "minst " : ""}${lsTid(new Date(t))}` : ""}`;
};
/** "halt" om ett vägavsnitt, "hala" om flera. */
const lsHala = (n: number) => (n === 1 ? "halt" : "hala");
/** De nya först, som i rutan; utan tiden ordningen som förut. */
const lsNyaForst = (halt: LanSegment[], tid?: boolean) => tid ? [...halt].sort((a, b) => Number(b.ny === true) - Number(a.ny === true)) : halt;

/** Svaret överst: vad källorna säger, med deras ord. `vems` = "länets" eller "E4:s", `var` = "i länet" eller "vid vägen". */
function lsSvar(l: LanLage, vems = "länets", var_ = "i länet", now?: Date): string {
  const dl = lsDelning(l.halt, l.tid), alla = `${vems} ${l.vagavsnitt} vägavsnitt`;
  const vad = dl
    ? dl.ny ? `ny halkrisk på ${dl.ny} av ${alla}, som har blivit ${lsHala(dl.ny)} det senaste dygnet${dl.vinter ? `, och vinterväglag på ${dl.vinter}, som har varit ${lsHala(dl.vinter)} längre än så` : ""}`
      : dl.vinter ? `ingen ny halkrisk det senaste dygnet, och vinterväglag på ${dl.vinter} av ${alla}, som har varit ${lsHala(dl.vinter)} längre än ett dygn`
      : `ingen halkrisk på ${alla} just nu`
    : l.halt.length
    ? `halka eller vinterväglag på ${l.halt.length} av ${alla}`
    : `ingen halka på ${alla} just nu`;
  // Med klockslaget först (17/10, DECISIONS #629): en mening som en AI-tjänst eller en reporter kan citera som den står.
  const vag = now ? `Kl. ${lsTid(now, false)} rapporterar Trafikverket ${vad}.` : `Trafikverket rapporterar ${vad}.`;
  const temp = l.kalla.length
    ? `${lsPlural(l.kalla.length, "mätstation visar", "mätstationer visar")} vägbana på 0 °C eller kallare, kallast ${lsGrad(l.kalla[0].yta)} vid ${l.kalla[0].name}.`
    : `Ingen mätstation ${var_} visar vägbana under noll.`;
  return `${vag} ${temp}`;
}

/** Vägens läge: dess sträckor i alla län, stationerna vars närmaste sträcka är vägen, och olyckorna på den. */
function lsVagLage(nyckel: string, d: { vaglag: LanSegment[]; stationer: LanStation[]; olyckor: LanOlycka[]; tid?: boolean }): LanLage {
  const segs = d.vaglag.filter((s) => vagNyckel(s.road) === nyckel);
  return {
    tid: d.tid === true,
    halt: segs.filter((s) => arHalt(s.code, s.info)),
    vagavsnitt: segs.length,
    kalla: d.stationer.filter((s) => vagNyckel(s.vag ?? null) === nyckel && s.yta <= 0).sort((a, b) => a.yta - b.yta),
    olyckor: d.olyckor.filter((o) => vagNyckel(o.road) === nyckel),
  };
}

/** Sökträffens beskrivning med dagens siffror (25/10): klockslaget, halkan och kallaste stationen, sedan vad sidan visar. */
const LS_SLUT = "Trafikverkets väglag, vägtemperatur och olyckor, uppdaterat var 30:e minut.";
const lsDeladKort = (dl: { ny: number; vinter: number }, av: string) => dl.ny && dl.vinter ? `ny halkrisk på ${dl.ny} och vinterväglag på ${dl.vinter} av ${av}`
  : dl.ny ? `ny halkrisk på ${dl.ny} av ${av}` : dl.vinter ? `ingen ny halkrisk, vinterväglag på ${dl.vinter} av ${av}` : `ingen halkrisk på ${av}`;
function lsBeskrivning(l: LanLage, plats: string, now: Date): string {
  const dl = lsDelning(l.halt, l.tid);
  const halt = dl ? lsDeladKort(dl, `${l.vagavsnitt} vägavsnitt ${plats}`) : l.halt.length
    ? `halka eller vinterväglag på ${l.halt.length} av ${l.vagavsnitt} vägavsnitt ${plats}`
    : `ingen halka på ${l.vagavsnitt} vägavsnitt ${plats}`;
  const kall = l.kalla.length ? `kallast ${lsGrad(l.kalla[0].yta)} vid ${l.kalla[0].name}` : "ingen mätstation under noll";
  return `Kl. ${lsTid(now, false)}: ${halt}, ${kall}. ${LS_SLUT}`;
}

const lsLanKort = (kod: number | null) => LAN.find((l) => l.kod === kod)?.kort ?? null;
const lsVagLankar = (rot: string) => VAGAR.map((v) => `<a href="${rot}vag/${v.slug}/">${lsEsc(v.namn)}</a>`).join(" · ");

/** Vägen län för län (29/10, Search Console: vägsidorna var tunnast, ~175 ord): varje län vägen går genom, med dess sträckor
 *  i Trafikverkets ord, halkan och kallaste stationen vid vägen, och orterna längs vägen. Bara rapporterat läge, inga påståenden. */
function lsVagLanForLan(vag: (typeof VAGAR)[number], d: { vaglag: LanSegment[]; stationer: LanStation[]; tid?: boolean }): string {
  const segs = d.vaglag.filter((s) => vagNyckel(s.road) === vag.nyckel);
  const rader = LAN.filter((lan) => segs.some((s) => s.lan === lan.kod)).map((lan) => {
    const sv = segs.filter((s) => s.lan === lan.kod);
    const halt = sv.filter((s) => arHalt(s.code, s.info));
    const st = d.stationer.filter((x) => x.lan === lan.kod && vagNyckel(x.vag ?? null) === vag.nyckel).sort((a, b) => a.yta - b.yta)[0];
    const dl = lsDelning(halt, d.tid);
    const lage = dl ? (dl.ny ? `<span class="halt">${lsDeladText(dl, lsPlural(sv.length, "sträcka", "sträckor"))}</span>` : lsDeladText(dl, lsPlural(sv.length, "sträcka", "sträckor")))
      : halt.length
      ? `<span class="halt">Halka eller vinterväglag på ${halt.length} av ${lsPlural(sv.length, "sträcka", "sträckor")}</span>`
      : `Ingen halka rapporterad på ${lsPlural(sv.length, "sträcka", "sträckor")}`;
    const temp = st ? ` · vägbanan ${lsGrad(st.yta)} vid ${lsEsc(st.name)}` : "";
    const namn = [...new Set((halt.length ? halt : sv).map(lsStracka).filter(Boolean))].slice(0, 6);
    return `<li><b><a href="../../lan/${lan.slug}/">${lsEsc(lan.kort)}</a></b>${lage}${temp}${namn.length ? `<small>${lsEsc(namn.join(" · "))}</small>` : ""}</li>`;
  });
  const orter = ORTER.filter((o) => lsOrtAvsnitt(o, segs).length).map((o) => `<a href="../../ort/${ortAdress(o)}/">${lsEsc(o.namn)}</a>`);
  return (rader.length ? `<h2>${lsEsc(vag.namn)} län för län</h2>\n<ul class="vaglista">\n${rader.join("\n")}\n</ul>` : "") +
    (orter.length ? `\n<h2>Orter längs ${lsEsc(vag.rubrik)}</h2>\n<p>${orter.join(" · ")}</p>` : "");
}

function lsVagsida(vag: (typeof VAGAR)[number], l: LanLage, now: Date, d: { vaglag: LanSegment[]; stationer: LanStation[]; tid?: boolean }, varn: Vagvarning[] = []): string {
  const langs = new Set(d.vaglag.filter((s) => vagNyckel(s.road) === vag.nyckel && s.lan !== null).map((s) => s.lan as number));
  const med = (lan: number | null, text: string) => { const k = lsLanKort(lan); return k ? `${lsEsc(k)}: ${text}` : text; };
  const halt = lsNyaForst(l.halt, l.tid).slice(0, 20).map((s) =>
    `<li>${med(s.lan, `${lsEsc(lsSegNamn(s))}: ${lsEsc([s.text, ...s.info].filter(Boolean).join(", "))}${lsEsc(lsSedan(s, l.tid))}`)}</li>`).join("\n");
  const kalla = l.kalla.slice(0, 8).map((s) =>
    `<li>${med(s.lan, `${lsEsc(s.name)}: ${lsGrad(s.yta)}${s.fukt ? ", nederbörd eller fukt rapporteras" : ""}`)}</li>`).join("\n");
  const olyckor = l.olyckor.slice(0, 10).map((o) =>
    `<li>${med(o.lan, `${o.start ? `sedan ${lsTid(new Date(o.start))}` : "pågår"}${o.allvar ? ` (${lsEsc(o.allvar)})` : ""}`)}</li>`).join("\n");
  const andra = VAGAR.filter((x) => x.slug !== vag.slug).map((x) => `<a href="../${x.slug}/">${lsEsc(x.namn)}</a>`).join(" · ");
  const innehall = `<p class="dim">Uppdaterad ${lsTid(now)}</p>
<h1>Är det halt på ${lsEsc(vag.rubrik)} just nu?</h1>
<p class="svar">${lsEsc(lsSvar(l, `${vag.rubrik}:s`, "vid vägen", now))}</p>
${lsAppRuta("vag")}
${lsVarnadRad(varn.filter((v) => v.lan.some((k) => langs.has(k))), "längs vägen", "../../", true)}<h2>Väglaget enligt Trafikverket</h2>
${l.halt.length ? `<ul>\n${halt}\n</ul>${l.halt.length > 20 ? `\n<p class="dim">och ${l.halt.length - 20} till.</p>` : ""}`
    : `<p>Inget av vägens ${l.vagavsnitt} vägavsnitt har halka eller vinterväglag i Trafikverkets rapport.</p>`}
<h2>Vägbanans temperatur</h2>
${l.kalla.length ? `<p>Kallast just nu, vid de vägväderstationer som ligger närmast ${lsEsc(vag.rubrik)}:</p>\n<ul>\n${kalla}\n</ul>`
    : "<p>Ingen av vägväderstationerna vid vägen visar vägbana på 0 °C eller kallare.</p>"}
<h2>Pågående olyckor</h2>
${l.olyckor.length ? `<ul>\n${olyckor}\n</ul>` : `<p>Trafikverket rapporterar ingen pågående olycka på ${lsEsc(vag.rubrik)}.</p>`}
${lsVagLanForLan(vag, d)}
<h2>Om vägen</h2>
<p>${lsEsc(vag.stycke)}</p>
<p>Se hela landet på <a href="../../karta.html">livekartan</a>, eller <a href="../../lan/">läget i alla län</a>. Undrar du när vägen blir hal? Läs <a href="../../nar-blir-det-halt.html">när det blir halt på vägarna</a>.</p>
<h2>Vanliga frågor</h2>
${lsFragorHtml(lsFragor(vag.namn, `på ${vag.rubrik}`))}
<nav><h2>Andra vägar</h2><p>${andra}</p></nav>`;
  return lsSkal({
    titel: `Väglag ${vag.rubrik} idag: halka och trafikläget just nu | Halkvakt`,
    beskrivning: lsBeskrivning(l, `på ${vag.rubrik}`, now),
    adress: `${SIDBAS}/vag/${vag.slug}/`, rot: "../../", innehall, now, ct: "vag", extra: lsFragorLd(lsFragor(vag.namn, `på ${vag.rubrik}`)),
  });
}


/** Vägen i löpande text (DECISIONS #882): "E 4" → "E4", "Väg 55" och "55" → "väg 55"; tomt utan väg. */
const lsVagNamn = (r: string | null) => vagText(r) ?? "";
/** Vägen först i en listrad eller en cell (#882): "E4", "Väg 55"; tomt utan väg. */
const lsVagForst = (r: string | null) => vagForst(r) ?? "";
/** Stor första bokstav i en cell som börjar med en väg: "E18/väg 61", "Väg 61/E18". */
const lsForstaVersal = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Sträckans namn utan vägnumret och Trafikverkets löpnummer: "E 4 .25 Knivsta - Arlanda" → "Knivsta–Arlanda". */
const lsStracka = (s: LanSegment) => (s.plats ?? "").replace(new RegExp("^" + (s.road ?? "").replace(/\s+/g, "\\s*") + "\\s*"), "")
  .replace(/^\.?\d+\s+/, "").replace(/\s+-\s+/g, "–").trim();
/** En väglagssträcka som rad (#882): "E4 Knivsta–Arlanda", aldrig Trafikverkets råa "E 4 .25 Knivsta - Arlanda". */
const lsSegNamn = (s: LanSegment) => [lsVagForst(s.road), lsStracka(s)].filter(Boolean).join(" ") || "Vägavsnitt";
const lsVagOrdning = (r: string) => { const m = /^(E?)(\d+)$/.exec(vagKod(r) ?? ""); return m ? (m[1] ? 0 : 1000) + Number(m[2]) : 9999; };

/** Länets stora vägar just nu (25/10, DECISIONS #722): E-vägarna och riksvägarna, och varje annan väg med halka. Raderna räknas
 *  här en gång och visas både som lista på länssidan och som Datawrapper-tabell (2/11, NWT), så att de aldrig säger olika saker. */
type VagRad = { vag: string; halt: number; strackor: number; namn: string[]; st: LanStation | undefined; ny: number | null };
function lsVagRader(kod: number, d: { vaglag: LanSegment[]; stationer: LanStation[]; tid?: boolean }): VagRad[] {
  const segs = d.vaglag.filter((x) => x.lan === kod && x.road);
  // Per vägkod (#882), så att Trafikverkets "E 18" och "E18" blir en rad och inte två.
  const vagar = [...new Set(segs.map((x) => vagKod(x.road) as string))].sort((a, b) => lsVagOrdning(a) - lsVagOrdning(b));
  return vagar.flatMap((vag) => {
    const sv = segs.filter((x) => vagKod(x.road) === vag);
    const halt = sv.filter((x) => arHalt(x.code, x.info));
    const stor = /^E\d/.test(vag) || lsVagOrdning(vag) < 1100;
    if (!stor && !halt.length) return [];
    const namn = [...new Set((halt.length ? halt : sv).map(lsStracka).filter(Boolean))].slice(0, 5);
    const st = d.stationer.filter((x) => x.lan === kod && vagNyckel(x.vag ?? null) === vagNyckel(vag)).sort((a, b) => a.yta - b.yta)[0];
    return [{ vag, halt: halt.length, strackor: sv.length, namn, st, ny: lsDelning(halt, d.tid)?.ny ?? null }];
  }).slice(0, 14);
}
const lsVagLageText = (r: VagRad) => r.ny !== null ? lsDeladText({ ny: r.ny, vinter: r.halt - r.ny }, lsPlural(r.strackor, "sträcka", "sträckor"))
  : r.halt
  ? `Halka eller vinterväglag på ${r.halt} av ${lsPlural(r.strackor, "sträcka", "sträckor")}`
  : `Ingen halka rapporterad på ${lsPlural(r.strackor, "sträcka", "sträckor")}`;

/** Text, så att orterna i sträckornas namn går att söka på. */
function lsVagarILanet(kod: number, d: { vaglag: LanSegment[]; stationer: LanStation[]; tid?: boolean }): string {
  const rader = lsVagRader(kod, d).map((r) => {
    // Gult bara på det nya (#897), när tiden finns.
    const lage = (r.ny ?? r.halt) ? `<span class="halt">${lsVagLageText(r)}</span>` : lsVagLageText(r);
    const temp = r.st ? ` · vägbanan ${lsGrad(r.st.yta)} vid ${lsEsc(r.st.name)}` : "";
    return `<li><b>${lsEsc(lsVagForst(r.vag))}</b>${lage}${temp}${r.namn.length ? `<small>${lsEsc(r.namn.join(" · "))}</small>` : ""}</li>`;
  });
  return rader.length ? `<ul class="vaglista">\n${rader.join("\n")}\n</ul>` : "<p>Trafikverket rapporterar inget väglag för länets stora vägar just nu.</p>";
}

/** Datawrapper-tabellen per län (2/11, NWT): Bonnier News Locals sajter bäddar bara in godkända tjänster, och Datawrapper är en av
 *  dem. Tabellen läser CSV:n som extern data och rubrik, ingress och källa ur JSON:en som extern metadata, så klockslaget följer med
 *  siffrorna. Samma rader och samma mening som länssidan; inget tal som inte står där. */
// Declarations are joined with "&#59" (a numeric reference to ";" that the browser decodes inside the attribute), never a raw
// semicolon: Datawrapper guesses the CSV delimiter from the file, and a row with more ";" than "," was read as one column
// (prov 2/11 kväll, the pendling table). The reference has no trailing ";" for the same reason.
const lsDwStil = (...d: string[]) => d.join("&#59");
const LS_DW_GUL = lsDwStil("background:#FFC94A", "color:#080B0D", "font-weight:600", "padding:2px 8px", "border-radius:10px", "white-space:nowrap");
const LS_DW_DAMPAD = lsDwStil("color:#6F7C83", "white-space:nowrap");
const lsCsvFalt = (s: string) => `"${s.replace(/"/g, '""')}"`;
const LS_DW_GRA = "color:#6F7C83";
const LS_DW_LITEN = lsDwStil("color:#8FA0A9", "font-size:12px");
const LS_DW_FET = lsDwStil("font-weight:600", "color:#181818");
const LS_DW_KNAPP = lsDwStil("display:flex", "justify-content:space-between", "align-items:center", "border:1px solid #C9CDD0",
  "border-radius:8px", "padding:8px 12px", "margin-top:10px", "cursor:pointer", "font-style:normal", "font-weight:600", "font-size:14px", "color:#181818");
const LS_DW_RAD = lsDwStil("display:flex", "flex-wrap:wrap", "gap:4px 10px", "align-items:center", "padding:8px 0",
  "border-bottom:1px solid #E5E7E8", "font-style:normal", "font-size:14px", "color:#181818");
const LS_DW_SEKTION = lsDwStil("display:block", "margin:16px 0 4px", "font-style:normal", "font-size:15px", "font-weight:600", "color:#181818");
const LS_DW_NORMAL = lsDwStil("display:block", "font-style:normal");
const lsDwEtikett = (h: number, n: number) => {
  const t = `${h} av ${lsPlural(n, "sträcka", "sträckor")}`;
  return `<span style="${h ? LS_DW_GUL : LS_DW_DAMPAD}">${t}</span>`;
};
const lsDwVag = (v: string) => lsVagForst(v);
// Bold when the road surface is at or below 0 °C (Axel 2/11: "mycket bättre"); the station name small and grey after the number.
const lsDwTemp = (st?: LanStation) => st
  ? `<span style="${st.yta <= 0 ? LS_DW_FET : LS_DW_GRA}">${lsGrad(st.yta)}</span> <span style="${LS_DW_LITEN}">${lsEsc(st.name)}</span>` : "";
const lsDwKnapp = (text: string, n: number, inne: string) => n
  ? `<details><summary style="${LS_DW_KNAPP}"><span>${text} <span style="${LS_DW_GRA}">(${n})</span></span><span style="${LS_DW_GRA}">▾</span></summary>${inne}</details>` : "";
const lsDwCsv = (rader: string[][]) => rader.map((f) => f.map(lsCsvFalt).join(",")).join("\n") + "\n";
const LS_DW_FOT_HALKA = "Halka eller vinterväglag enligt Trafikverkets rapport.";
const LS_DW_FOT_VAG = "Vägbanan: kallaste vägväderstationen längs vägen.";

/** Vägtabellen per län (data/datawrapper/<län>.csv): alla länets stora vägar, halkan först. */
function lsDatawrapperCsv(kod: number, d: { vaglag: LanSegment[]; stationer: LanStation[] }): string {
  // A table to read at a glance (Axel 2/11: "lite snyggare"): roads with ice first, the count as a yellow label (Datawrapper
  // renders inline-styled <span> in cells; the brand guide: yellow only where a hazard is live), the others muted, and stretch
  // names only where it is slippery. Same rows and counts as the county page.
  const vr = lsVagRader(kod, d);
  const rader = [...vr.filter((r) => r.halt), ...vr.filter((r) => !r.halt)]
    .map((r) => [lsDwVag(r.vag), lsDwEtikett(r.halt, r.strackor), lsDwTemp(r.st), r.halt ? lsEsc(r.namn.join(" · ")) : ""]);
  if (!rader.length) rader.push(["", "Trafikverket rapporterar inget väglag för länets stora vägar just nu.", "", ""]);
  return lsDwCsv([["Väg", "Halka", "Vägbanan", "Var"], ...rader]);
}
function lsDatawrapperMeta(lan: (typeof LAN)[number], l: LanLage, now: Date): string {
  return JSON.stringify({
    title: `Väglaget i ${lan.kort} just nu`,
    describe: { intro: lsSvar(l, "länets", "i länet", now), "source-name": "Trafikverket via Halkvakt", "source-url": `${SIDBAS}/lan/${lan.slug}/` },
    annotate: { notes: `${LS_DW_FOT_HALKA} ${LS_DW_FOT_VAG}` },
  });
}

/** Ett pendlarstråk just nu: samma regel som rutan (ruta.html), sträcka för sträcka, och bara de delar Trafikverket rapporterar. */
type StrakRad = { fran: string; till: string; vagar: string; halt: number; delar: number; var_: string[] };
const lsSegPlats = (x: LanSegment) => (x.plats ?? x.road ?? "").replace(new RegExp("^" + (x.road ?? "").replace(/\s+/g, "\\s*") + "\\s*"), "");
function lsStrakRader(p: Strak, kod: number, d: { vaglag: LanSegment[] }): StrakRad[] {
  const segs = d.vaglag.filter((x) => x.lan === kod && x.road);
  return p.strak.flatMap((s) => {
    const delar = s.delar.map(([vag, plats]) => segs.find((x) => x.road === vag && lsSegPlats(x) === plats)).filter((x): x is LanSegment => !!x);
    if (!delar.length) return [];
    const halt = delar.filter((x) => arHalt(x.code, x.info));
    return [{ fran: s.fran ?? p.fran ?? "", till: s.till, vagar: lsForstaVersal([...new Set(s.delar.map(([v]) => lsVagNamn(v)))].join("/")),
      halt: halt.length, delar: delar.length, var_: halt.map((x) => lsSegPlats(x).replace(/ - /g, "–")) }];
  });
}

/** Stråkvaktens not börjar så; vakthunden läser noten med samma ord (supabase/functions/vakthund/strakvakt.ts). */
export const STRAK_NOT = "stråk saknar del: ";
/** Stråkvaktens kvitto börjar så: "stråk prövade: 87 delar, 0 saknas". Vakthunden läser det med samma ord. */
export const STRAK_KVITTO = "stråk prövade: ";
/** STRÅKVAKTEN (DECISIONS #1036): en not för varje stråkdel som inte finns i dagens väglag, med samma uppslag som lsStrakRader.
 *  Stråket hoppar tyst över en sådan del, och så försvann Sveg–Ytterhogdal 3/12, när Trafikverket bytte namn och gräns på
 *  sträckorna kring Sveg. Vakthunden larmar på noten. Förslagen är upp till fyra sträckor i samma län som delar ett ortnamn med
 *  den saknade, samma väg först: en ledtråd till den som rättar, ingen lagning (Sveg-lagningen krävde kartan).
 *  Sist står alltid kvittot (4/12, Bengt: "laga stråkvaktens blinda fläck"): utan det kan vakthunden inte skilja en kartrunda där
 *  varje del fanns från en där kontrollen aldrig kördes, för båda saknar noter. */
export function lsStrakSaknas(vaglag: LanSegment[]): string[] {
  const finns = new Set(vaglag.filter((x) => x.road).map((x) => `${x.lan}|${x.road}|${lsSegPlats(x)}`));
  const saknas = new Map<string, { lan: string; kod: number | undefined; vag: string; plats: string; strak: string[] }>();
  const provade = new Set<string>();
  for (const [nyckel, p] of Object.entries(STRAK)) {
    const lan = p.lan ?? nyckel, kod = LAN.find((l) => l.slug === lan)?.kod;
    for (const s of p.strak) for (const [vag, plats] of s.delar) {
      provade.add(`${lan}|${vag}|${plats}`);
      if (finns.has(`${kod}|${vag}|${plats}`)) continue;
      const post = saknas.get(`${lan}|${vag}|${plats}`) ?? { lan, kod, vag, plats, strak: [] };
      post.strak.push(`${nyckel}: ${s.fran ?? p.fran ?? ""}–${s.till}`);
      saknas.set(`${lan}|${vag}|${plats}`, post);
    }
  }
  const andar = (plats: string) => plats.split(" - ").map((e) => e.trim());
  const ord = (plats: string) => andar(plats).map((e) => e.split(/\s+/)[0]);
  return [...[...saknas.values()].map((d) => {
    const mina = ord(d.plats);
    const forslag = [...finns].map((k) => k.split("|")).filter(([lan]) => lan === String(d.kod))
      .flatMap(([, vag, plats]) => ord(plats).some((w) => mina.includes(w))
        ? [{ t: `${vag} '${plats}'`, poang: (vag === d.vag ? 2 : 0) + (andar(plats).some((e) => andar(d.plats).includes(e)) ? 1 : 0) }] : [])
      .sort((a, b) => b.poang - a.poang).slice(0, 4).map((f) => f.t);
    return `${STRAK_NOT}${d.vag} '${d.plats}' (${d.lan}; ${d.strak.join(", ")}) — förslag: ${forslag.length ? forslag.join(", ") : "inga"}`;
  }), `${STRAK_KVITTO}${provade.size} delar, ${saknas.size} saknas`];
}
const lsStrakBas = (p: Strak) => p.rubrik ? p.rubrik.replace(/ just nu$/, "").replace(/^Stråken/, "stråken") : `pendlarvägarna från ${p.fran}`;
const lsStor = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const lsStrakNamn = (r: StrakRad) => `<span style="${LS_DW_GRA}">${lsEsc(r.fran)}–</span><b>${lsEsc(r.till)}</b>`;
function lsStrakCsv(rader: StrakRad[], bas: string): string {
  const hala = rader.filter((r) => r.halt);
  const ut = hala.map((r) => [lsStrakNamn(r), lsEsc(r.vagar), lsDwEtikett(r.halt, r.delar), lsEsc(r.var_.join(" · "))]);
  if (!ut.length) ut.push([`Ingen halka på ${bas} just nu.`, "", "", ""]);
  return lsDwCsv([["Stråk", "Väg", "Halka", "Var"], ...ut]);
}
const lsStrakRad = (r: StrakRad) => `<span style="${LS_DW_RAD}"><span style="flex:1 1 46%">${lsStrakNamn(r)}</span>`
  + `<span style="${lsDwStil("flex:0 0 18%", "color:#6F7C83")}">${lsEsc(r.vagar)}</span><span style="flex:1 1 26%">${lsDwEtikett(r.halt, r.delar)}</span></span>`;
const lsStrakKnapp = (rader: StrakRad[]) => {
  const ovr = rader.filter((r) => !r.halt);
  return lsDwKnapp(ovr.length < rader.length ? "Visa övriga stråk" : "Visa alla stråk", ovr.length, ovr.map(lsStrakRad).join(""));
};
const lsVagRadDw = (r: VagRad) => `<span style="${LS_DW_RAD}"><span style="flex:0 0 16%"><b>${lsEsc(lsDwVag(r.vag))}</b></span>`
  + `<span style="flex:0 0 30%">${lsDwEtikett(r.halt, r.strackor)}</span><span style="flex:1">${lsDwTemp(r.st)}</span>`
  + (r.halt && r.namn.length ? `<span style="${lsDwStil("flex:0 0 100%", "font-size:12px", "color:#6F7C83")}">${lsEsc(r.namn.join(" · "))}</span>` : "") + "</span>";
const lsVagKnapp = (vr: VagRad[]) => {
  const ovr = vr.filter((r) => !r.halt);
  return lsDwKnapp(ovr.length < vr.length ? "Visa övriga vägar" : "Visa alla vägar", ovr.length, ovr.map(lsVagRadDw).join(""));
};
/** Länets fyra tal på en rad (rutans flik Länet): halka, stationer på 0 °C eller kallare, kallast och pågående olyckor. */
function lsDwFakta(l: LanLage, now: Date): string {
  const halka = l.halt.length ? `<span style="${LS_DW_GUL}">halka på ${l.halt.length} av ${l.vagavsnitt} vägavsnitt</span>` : `ingen halka på länets ${l.vagavsnitt} vägavsnitt`;
  const kalla = l.kalla.length ? `<b>${lsPlural(l.kalla.length, "station", "stationer")}</b> på 0 °C eller kallare · kallast <b>${lsGrad(l.kalla[0].yta)}</b> vid ${lsEsc(l.kalla[0].name)}`
    : "ingen station på 0 °C eller kallare";
  const olyckor = l.olyckor.length ? lsPlural(l.olyckor.length, "olycka eller hinder pågår", "olyckor eller hinder pågår") : "inga pågående olyckor";
  return `Kl. ${lsTid(now, false)} enligt Trafikverket: ${halka} · ${kalla} · ${olyckor}`;
}
const lsDwMeta = (title: string, intro: string, notes: string, slug: string) => JSON.stringify({
  title, describe: { intro, "source-name": "Trafikverket via Halkvakt", "source-url": `${SIDBAS}/lan/${slug}/` }, annotate: { notes },
});
const lsDwFot = (vag: boolean) => `<br>${LS_DW_FOT_HALKA}${vag ? " " + LS_DW_FOT_VAG : ""}`;

/** Pendlingstabellen (data/datawrapper/pendling-<nyckel>.*, Axel 2/11): bara stråken med halka, de andra bakom en knapp. */
function lsPendlingDw(nyckel: string, d: { vaglag: LanSegment[]; now: Date }): Record<string, string> {
  const p = STRAK[nyckel], lan = LAN.find((l) => l.slug === (p.lan ?? nyckel))!, bas = lsStrakBas(p);
  const rader = lsStrakRader(p, lan.kod, d), halt = rader.some((r) => r.halt);
  return {
    [`data/datawrapper/pendling-${nyckel}.csv`]: lsStrakCsv(rader, bas),
    [`data/datawrapper/pendling-${nyckel}.json`]: lsDwMeta(halt ? `Halka på ${bas}` : `${lsStor(bas)} just nu`,
      `Kl. ${lsTid(d.now, false)} enligt Trafikverket.`, `<span style="${LS_DW_NORMAL}">${lsStrakKnapp(rader)}</span>${lsDwFot(false)}`, lan.slug),
  };
}
/** Hela läget (data/datawrapper/hela-<län>.*, Axel 2/11): länets tal i ingressen, pendlingen som tabell när länet har stråk, och
 *  vägarna som egen sektion; varje sektion visar bara det som är halt och fäller in resten. Utan stråk är vägarna tabellen. */
function lsHelaDw(lan: (typeof LAN)[number], l: LanLage, d: { vaglag: LanSegment[]; stationer: LanStation[]; now: Date }): Record<string, string> {
  const vr = lsVagRader(lan.kod, d), haltV = vr.filter((r) => r.halt);
  const vagRubrik = haltV.length ? "Halka på länets stora vägar" : "Länets stora vägar";
  const p = STRAK[lan.slug] && (STRAK[lan.slug].lan ?? lan.slug) === lan.slug ? STRAK[lan.slug] : null;
  const fakta = lsDwFakta(l, d.now), titel = `Väglaget i ${lan.kort} just nu`;
  let csv: string, intro: string, notes: string;
  if (p) {
    const bas = lsStrakBas(p), rader = lsStrakRader(p, lan.kod, d), halt = rader.some((r) => r.halt);
    csv = lsStrakCsv(rader, bas);
    intro = `${fakta}<br><b style="${LS_DW_SEKTION}">${halt ? `Halka på ${bas}` : lsStor(bas)}</b>`;
    notes = `<span style="${LS_DW_NORMAL}">${lsStrakKnapp(rader)}<b style="${LS_DW_SEKTION}">${vagRubrik}</b>`
      + (haltV.length ? haltV.map(lsVagRadDw).join("") : `<span style="${LS_DW_RAD}">Ingen halka på länets stora vägar just nu.</span>`)
      + `${lsVagKnapp(vr)}</span>${lsDwFot(true)}`;
  } else {
    const ut = haltV.map((r) => [lsDwVag(r.vag), lsDwEtikett(r.halt, r.strackor), lsDwTemp(r.st), lsEsc(r.namn.join(" · "))]);
    if (!ut.length) ut.push(["", "Ingen halka på länets stora vägar just nu.", "", ""]);
    csv = lsDwCsv([["Väg", "Halka", "Vägbanan", "Var"], ...ut]);
    intro = `${fakta}<br><b style="${LS_DW_SEKTION}">${vagRubrik}</b>`;
    notes = `<span style="${LS_DW_NORMAL}">${lsVagKnapp(vr)}</span>${lsDwFot(true)}`;
  }
  return { [`data/datawrapper/hela-${lan.slug}.csv`]: csv, [`data/datawrapper/hela-${lan.slug}.json`]: lsDwMeta(titel, intro, notes, lan.slug) };
}

/** Vanliga frågor (25/10, DECISIONS #722): synliga på sidan och som FAQPage. Svaren säger bara vad sidan och appen gör. */
function lsFragor(namn: string, var_ = `i ${namn}`): { fraga: string; svar: string }[] {
  return [
    { fraga: `Hur ofta uppdateras väglaget ${var_}?`, svar: "Sidan skrivs om var 30:e minut med Trafikverkets senaste väglagsrapport, vägbanans temperatur vid vägväderstationerna och pågående olyckor." },
    { fraga: "Vad räknas som halka på sidan?", svar: "En sträcka räknas som hal när Trafikverkets väglagsrapport anger besvärligt väglag eller nämner is, snö, modd, frost eller halka. Det är samma regel som får appen att varna. Ny halkrisk är en sträcka som har blivit hal det senaste dygnet, och vinterväglag en som har varit hal längre än så." },
    { fraga: "Var mäts vägbanans temperatur?", svar: "Vid Trafikverkets vägväderstationer längs de större vägarna. Mellan stationerna mäts ingenting, så vägen kan vara kallare eller varmare där." },
    { fraga: "Kan jag få en varning medan jag kör?", svar: "Ja. Halkvakt för iPhone säger till med rösten när halka är rapporterad på vägen framför dig. Appen är gratis, och din position skickas aldrig till Halkvakt av sig själv." },
  ];
}
const lsFragorHtml = (f: { fraga: string; svar: string }[]) =>
  `<div class="fragor">\n${f.map((x) => `<h3>${lsEsc(x.fraga)}</h3><p>${lsEsc(x.svar)}</p>`).join("\n")}\n</div>`;
const lsFragorLd = (f: { fraga: string; svar: string }[]) => `<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org", "@type": "FAQPage",
  mainEntity: f.map((x) => ({ "@type": "Question", name: x.fraga, acceptedAnswer: { "@type": "Answer", text: x.svar } })),
}).replace(/</g, "\\u003c")}</script>`;

/** Kartan över länet (25/10, DECISIONS #722): länets gräns, alla dess sträckor och de hala gula, ritad i webbläsaren ur sajtens egna
 *  filer. Prognos streckad i egen färg sedan 7/11 (DECISIONS #819): syns från början, tom när brytaren är av (#578). Vilka sträckor som är hala bestäms här (arHalt) och skickas med, så att kartan och texten aldrig är oense. */
/** Kartornas förklaring (8/11, Axel och Bengt: länsgränsen togs för halka). Gult är bara halka; länsgränsen är prickad grå och står med här. */
const LS_KARTFORKLARING_RAD = `<span class="gul">━</span> Halka rapporterad · <span>●</span> Vägbana 0 °C eller kallare · <span class="prognos">┅</span> Prognos, modellerad · <span class="grans">⋯</span> Länsgräns`;
const LS_KARTFORKLARING = `<p class="dim kartforklaring">${LS_KARTFORKLARING_RAD}</p>`;
function lsLanKarta(lan: { slug: string; kod: number; kort: string }, l: LanLage): string {
  const halt = JSON.stringify([...new Set(l.halt.map((s) => s.plats ?? s.road ?? ""))]).replace(/</g, "\\u003c");
  return `<a class="lankarta" href="../../karta.html?lan=${lan.slug}" aria-label="Öppna ${lsEsc(lan.kort)} på livekartan"><canvas id="lankarta" aria-hidden="true"></canvas><span>Öppna livekartan →</span></a>
<script>(function(){var SLUG=${JSON.stringify(lan.slug)},KOD=${lan.kod},HALT=new Set(${halt});
Promise.all([fetch('/assets/lan.geojson').then(function(r){return r.json()}),fetch('/data/vaglag.geojson').then(function(r){return r.json()}),fetch('/data/vader.geojson').then(function(r){return r.json()}),fetch('/data/kandidat.geojson').then(function(r){return r.json()}).catch(function(){return{features:[]}})]).then(function(d){
var lan=d[0].features,mitt=lan.filter(function(f){return f.properties.slug===SLUG})[0];if(!mitt)return;
var segs=d[1].features.filter(function(f){return f.properties.lan===KOD});
var ringar=function(g){return g.type==='MultiPolygon'?[].concat.apply([],g.coordinates):g.coordinates};
var b=[180,90,-180,-90];ringar(mitt.geometry).forEach(function(r){r.forEach(function(p){b[0]=Math.min(b[0],p[0]);b[1]=Math.min(b[1],p[1]);b[2]=Math.max(b[2],p[0]);b[3]=Math.max(b[3],p[1])})});
function rita(){var cv=document.getElementById('lankarta'),bx=cv.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);cv.width=bx.width*dpr;cv.height=bx.height*dpr;
var c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);var k=Math.cos((b[1]+b[3])/2*Math.PI/180),pad=28,w=(b[2]-b[0])*k,h=b[3]-b[1],s=Math.min((bx.width-pad*2)/w,(bx.height-pad*2)/h),
ox=(bx.width-w*s)/2,oy=(bx.height-h*s)/2,xy=function(p){return[ox+(p[0]-b[0])*k*s,oy+(b[3]-p[1])*s]};
var yta=function(g,fyll,kant,lw){c.fillStyle=fyll;c.strokeStyle=kant;c.lineWidth=lw;ringar(g).forEach(function(r){c.beginPath();r.forEach(function(p,i){var q=xy(p);i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1])});c.closePath();c.fill();c.stroke()})};
lan.forEach(function(f){if(f!==mitt)yta(f.geometry,'#0B1013','#1E282D',1)});c.lineCap='round';c.setLineDash([0.1,4.5]);yta(mitt.geometry,'#162024','rgba(201,211,216,.7)',1.6);c.setLineDash([]);
var linje=function(f){var g=f.geometry,L=g.type==='MultiLineString'?g.coordinates:[g.coordinates];L.forEach(function(l){c.beginPath();l.forEach(function(p,i){var q=xy(p);i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1])});c.stroke()})};
c.lineCap='round';c.lineJoin='round';c.strokeStyle='#4A5A63';c.lineWidth=1.6;segs.forEach(function(f){if(!HALT.has(f.properties.plats||f.properties.road||''))linje(f)});
c.strokeStyle='#FFC94A';c.lineWidth=3;c.shadowColor='rgba(255,201,74,.6)';c.shadowBlur=8;segs.forEach(function(f){if(HALT.has(f.properties.plats||f.properties.road||''))linje(f)});c.shadowBlur=0;
c.strokeStyle='#FF8F6B';c.lineWidth=2.4;c.setLineDash([5,4]);(d[3].features||[]).forEach(function(f){if(f.geometry)linje(f)});c.setLineDash([]);
d[2].features.forEach(function(f){var p=f.geometry.coordinates,y=f.properties.yta;if(f.properties.land!=='SE'||p[0]<b[0]||p[0]>b[2]||p[1]<b[1]||p[1]>b[3]||typeof y!=='number')return;var q=xy(p);c.fillStyle=y<0?'#E9EFF2':'#34424A';c.beginPath();c.arc(q[0],q[1],y<0?2.6:1.6,0,7);c.fill()})}
rita();addEventListener('resize',rita)}).catch(function(){var a=document.querySelector('.lankarta');if(a)a.style.display='none'})})();</script>
${LS_KARTFORKLARING}`;
}

/** Länet som folk skriver det i sökrutan (28/10, Search Console: "halka uppsala", "trafikläget örebro"): utan "län" och utan
 *  genitiv-s. "Uppsala län" -> "Uppsala", "Stockholms län" -> "Stockholm"; kortnamn utan "län" (Skåne, Värmland) lämnas orörda. */
function lsSoknamn(kort: string): string {
  return / län$/.test(kort) ? kort.replace(/ län$/, "").replace(/s$/, "") : kort;
}

/** Länets namn i titeln (29/10, Search Console): sökordet utan "län", utom när en ortssida bär samma namn ("Halka i Uppsala idag")
 *  — då heter länssidan "Uppsala län", så att de två sidorna inte tävlar om samma sökning med samma titel. */
const lsLanTitelnamn = (lan: (typeof LAN)[number]) =>
  ORTER.some((o) => o.namn === lsSoknamn(lan.kort)) ? lan.kort : lsSoknamn(lan.kort);

/** ORTSSIDORNA (28/10): de orter folk skriver i sökrutan ("halka karlstad", "väglag umeå"). En ort är med när minst två av
 *  Trafikverkets vägavsnitt i dess eget län bär ortens namn ("E 18 Karlstad - Kristinehamn"); sidan visar just de avsnitten, med
 *  Trafikverkets ord, och länets läge. Inget påstås om vägen mellan avsnitten. Uppmätt 28/10: 2–14 avsnitt per ort.
 *  Koordinaten (6/11, DECISIONS #807) är tätortens punkt i Wikidata (P625, CC0, läst 6/11 2026), avrundad till tre decimaler, och
 *  används bara till att välja vägväderstationerna inom LS_NARA_KM från orten — Borås 6/11: Trafikverkets sex sträckor sa normalt
 *  hela dagen medan alla 13 stationer inom 30 km låg under noll, och det var stationerna de som googlade Borås kom för. */
export const ORTER: { namn: string; lan: number; lon: number; lat: number; tatort?: string; slug?: string }[] = [
  { namn: "Stockholm", lan: 1, lon: 18.046, lat: 59.31 }, { namn: "Södertälje", lan: 1, lon: 17.599, lat: 59.194 },
  { namn: "Uppsala", lan: 3, lon: 17.639, lat: 59.85 }, { namn: "Eskilstuna", lan: 4, lon: 16.513, lat: 59.377 },
  { namn: "Nyköping", lan: 4, lon: 17.018, lat: 58.758 }, { namn: "Linköping", lan: 5, lon: 15.626, lat: 58.409 },
  { namn: "Norrköping", lan: 5, lon: 16.149, lat: 58.579 }, { namn: "Motala", lan: 5, lon: 15.037, lat: 58.544 },
  { namn: "Jönköping", lan: 6, lon: 14.167, lat: 57.783 }, { namn: "Växjö", lan: 7, lon: 14.803, lat: 56.889 },
  { namn: "Kalmar", lan: 8, lon: 16.366, lat: 56.664 }, { namn: "Visby", lan: 9, lon: 18.307, lat: 57.629 },
  { namn: "Karlskrona", lan: 10, lon: 15.631, lat: 56.192 }, { namn: "Malmö", lan: 12, lon: 13.0, lat: 55.583 },
  { namn: "Helsingborg", lan: 12, lon: 12.721, lat: 56.042 }, { namn: "Lund", lan: 12, lon: 13.199, lat: 55.708 },
  { namn: "Kristianstad", lan: 12, lon: 14.126, lat: 56.021 }, { namn: "Halmstad", lan: 13, lon: 12.857, lat: 56.674 },
  { namn: "Varberg", lan: 13, lon: 12.273, lat: 57.097 }, { namn: "Göteborg", lan: 14, lon: 11.967, lat: 57.708 },
  { namn: "Borås", lan: 14, lon: 12.946, lat: 57.717 }, { namn: "Trollhättan", lan: 14, lon: 12.289, lat: 58.283 },
  { namn: "Skövde", lan: 14, lon: 13.854, lat: 58.399 }, { namn: "Uddevalla", lan: 14, lon: 11.938, lat: 58.349 },
  { namn: "Karlstad", lan: 17, lon: 13.51, lat: 59.387 }, { namn: "Arvika", lan: 17, lon: 12.593, lat: 59.658 },
  { namn: "Örebro", lan: 18, lon: 15.197, lat: 59.267 }, { namn: "Västerås", lan: 19, lon: 16.542, lat: 59.617 },
  { namn: "Falun", lan: 20, lon: 15.656, lat: 60.603 }, { namn: "Borlänge", lan: 20, lon: 15.427, lat: 60.488 },
  { namn: "Mora", lan: 20, lon: 14.564, lat: 61.01 }, { namn: "Sälen", lan: 20, lon: 13.268, lat: 61.156 },
  { namn: "Älvdalen", lan: 20, lon: 14.044, lat: 61.225 }, { namn: "Gävle", lan: 21, lon: 17.144, lat: 60.675 },
  { namn: "Hudiksvall", lan: 21, lon: 17.112, lat: 61.729 }, { namn: "Sundsvall", lan: 22, lon: 17.286, lat: 62.396 },
  { namn: "Örnsköldsvik", lan: 22, lon: 18.676, lat: 63.265 }, { namn: "Härnösand", lan: 22, lon: 17.938, lat: 62.632 },
  { namn: "Sollefteå", lan: 22, lon: 17.267, lat: 63.16 }, { namn: "Östersund", lan: 23, lon: 14.636, lat: 63.179 },
  { namn: "Umeå", lan: 24, lon: 20.271, lat: 63.828 }, { namn: "Skellefteå", lan: 24, lon: 20.953, lat: 64.751 },
  { namn: "Lycksele", lan: 24, lon: 18.675, lat: 64.596 }, { namn: "Vilhelmina", lan: 24, lon: 16.659, lat: 64.626 },
  { namn: "Luleå", lan: 25, lon: 22.191, lat: 65.584 }, { namn: "Piteå", lan: 25, lon: 21.451, lat: 65.32 },
  { namn: "Kiruna", lan: 25, lon: 20.303, lat: 67.849 },
  // ALLA KOMMUNERNA (9/11, Axel: *"Gör en ortssida för alla 290 kommuner"*): de 244 kommuner som inte redan har en ort ovan, en sida var,
  // med kommunens namn utan genitiv-s. Koordinaten är centralortens punkt i Wikidata (P625 på kommunens P36, CC0, läst 9/11 2026),
  // avrundad till tre decimaler. `tatort` är centralorten när den heter något annat än kommunen: den står på sidan, räknas i
  // avsnittens namn och går att söka på. Region Gotland är Visby ovan; Sälen ovan är ingen kommun och står kvar. `slug` bara där två
  // namn annars ger samma adress (Håbo och Habo).
  { namn: "Botkyrka", lan: 1, lon: 17.823, lat: 59.194, tatort: "Tumba" },
  { namn: "Danderyd", lan: 1, lon: 18.087, lat: 59.397, tatort: "Djursholm" }, { namn: "Ekerö", lan: 1, lon: 17.8, lat: 59.274 },
  { namn: "Haninge", lan: 1, lon: 18.133, lat: 59.167, tatort: "Handen" }, { namn: "Huddinge", lan: 1, lon: 17.981, lat: 59.235 },
  { namn: "Järfälla", lan: 1, lon: 17.833, lat: 59.417, tatort: "Jakobsberg" }, { namn: "Lidingö", lan: 1, lon: 18.133, lat: 59.367 },
  { namn: "Nacka", lan: 1, lon: 18.164, lat: 59.31 }, { namn: "Norrtälje", lan: 1, lon: 18.705, lat: 59.758 },
  { namn: "Nykvarn", lan: 1, lon: 17.433, lat: 59.175 }, { namn: "Nynäshamn", lan: 1, lon: 17.945, lat: 58.908 },
  { namn: "Salem", lan: 1, lon: 17.767, lat: 59.2 }, { namn: "Sigtuna", lan: 1, lon: 17.839, lat: 59.623, tatort: "Märsta" },
  { namn: "Sollentuna", lan: 1, lon: 17.936, lat: 59.429 }, { namn: "Solna", lan: 1, lon: 18.001, lat: 59.36 },
  { namn: "Sundbyberg", lan: 1, lon: 17.972, lat: 59.361 }, { namn: "Tyresö", lan: 1, lon: 18.224, lat: 59.241 },
  { namn: "Täby", lan: 1, lon: 18.083, lat: 59.433 }, { namn: "Upplands Väsby", lan: 1, lon: 17.917, lat: 59.517 },
  { namn: "Upplands-Bro", lan: 1, lon: 17.736, lat: 59.483, tatort: "Kungsängen" },
  { namn: "Vallentuna", lan: 1, lon: 18.078, lat: 59.534 }, { namn: "Vaxholm", lan: 1, lon: 18.332, lat: 59.404 },
  { namn: "Värmdö", lan: 1, lon: 18.386, lat: 59.326, tatort: "Gustavsberg" },
  { namn: "Österåker", lan: 1, lon: 18.299, lat: 59.48, tatort: "Åkersberga" },
  { namn: "Enköping", lan: 3, lon: 17.073, lat: 59.64 }, { namn: "Heby", lan: 3, lon: 16.856, lat: 59.941 },
  { namn: "Håbo", lan: 3, lon: 17.504, lat: 59.551, tatort: "Bålsta", slug: "habo-balsta" },
  { namn: "Knivsta", lan: 3, lon: 17.794, lat: 59.725 }, { namn: "Tierp", lan: 3, lon: 17.517, lat: 60.348 },
  { namn: "Älvkarleby", lan: 3, lon: 17.405, lat: 60.634, tatort: "Skutskär" }, { namn: "Östhammar", lan: 3, lon: 18.363, lat: 60.259 },
  { namn: "Flen", lan: 4, lon: 16.592, lat: 59.058 }, { namn: "Gnesta", lan: 4, lon: 17.308, lat: 59.047 },
  { namn: "Katrineholm", lan: 4, lon: 16.201, lat: 58.992 }, { namn: "Oxelösund", lan: 4, lon: 17.114, lat: 58.67 },
  { namn: "Strängnäs", lan: 4, lon: 17.023, lat: 59.365 }, { namn: "Trosa", lan: 4, lon: 17.56, lat: 58.901 },
  { namn: "Vingåker", lan: 4, lon: 15.873, lat: 59.044 },
  { namn: "Boxholm", lan: 5, lon: 15.048, lat: 58.194 }, { namn: "Finspång", lan: 5, lon: 15.809, lat: 58.705 },
  { namn: "Kinda", lan: 5, lon: 15.63, lat: 57.986, tatort: "Kisa" }, { namn: "Mjölby", lan: 5, lon: 15.131, lat: 58.332 },
  { namn: "Söderköping", lan: 5, lon: 16.327, lat: 58.475 }, { namn: "Vadstena", lan: 5, lon: 14.897, lat: 58.445 },
  { namn: "Valdemarsvik", lan: 5, lon: 16.594, lat: 58.2 }, { namn: "Ydre", lan: 5, lon: 15.278, lat: 57.825, tatort: "Österbymo" },
  { namn: "Åtvidaberg", lan: 5, lon: 15.997, lat: 58.2 }, { namn: "Ödeshög", lan: 5, lon: 14.655, lat: 58.231 },
  { namn: "Aneby", lan: 6, lon: 14.809, lat: 57.835 }, { namn: "Eksjö", lan: 6, lon: 14.975, lat: 57.665 },
  { namn: "Gislaved", lan: 6, lon: 13.564, lat: 57.3 }, { namn: "Gnosjö", lan: 6, lon: 13.741, lat: 57.353 },
  { namn: "Habo", lan: 6, lon: 14.086, lat: 57.907 }, { namn: "Mullsjö", lan: 6, lon: 13.878, lat: 57.918 },
  { namn: "Nässjö", lan: 6, lon: 14.705, lat: 57.653 }, { namn: "Sävsjö", lan: 6, lon: 14.667, lat: 57.398 },
  { namn: "Tranås", lan: 6, lon: 14.975, lat: 58.032 }, { namn: "Vaggeryd", lan: 6, lon: 14.136, lat: 57.494 },
  { namn: "Vetlanda", lan: 6, lon: 15.078, lat: 57.422 }, { namn: "Värnamo", lan: 6, lon: 14.058, lat: 57.182 },
  { namn: "Alvesta", lan: 7, lon: 14.553, lat: 56.901 }, { namn: "Lessebo", lan: 7, lon: 15.272, lat: 56.753 },
  { namn: "Ljungby", lan: 7, lon: 13.941, lat: 56.835 }, { namn: "Markaryd", lan: 7, lon: 13.587, lat: 56.451 },
  { namn: "Tingsryd", lan: 7, lon: 14.975, lat: 56.528 }, { namn: "Uppvidinge", lan: 7, lon: 15.351, lat: 57.168, tatort: "Åseda" },
  { namn: "Älmhult", lan: 7, lon: 14.135, lat: 56.552 },
  { namn: "Borgholm", lan: 8, lon: 16.698, lat: 56.879 }, { namn: "Emmaboda", lan: 8, lon: 15.535, lat: 56.63 },
  { namn: "Hultsfred", lan: 8, lon: 15.842, lat: 57.496 }, { namn: "Högsby", lan: 8, lon: 16.032, lat: 57.165 },
  { namn: "Mönsterås", lan: 8, lon: 16.449, lat: 57.029 }, { namn: "Mörbylånga", lan: 8, lon: 16.388, lat: 56.522 },
  { namn: "Nybro", lan: 8, lon: 15.911, lat: 56.743 }, { namn: "Oskarshamn", lan: 8, lon: 16.447, lat: 57.262 },
  { namn: "Torsås", lan: 8, lon: 16.003, lat: 56.411 }, { namn: "Vimmerby", lan: 8, lon: 15.855, lat: 57.669 },
  { namn: "Västervik", lan: 8, lon: 16.632, lat: 57.756 },
  { namn: "Karlshamn", lan: 10, lon: 14.858, lat: 56.175 }, { namn: "Olofström", lan: 10, lon: 14.528, lat: 56.276 },
  { namn: "Ronneby", lan: 10, lon: 15.279, lat: 56.207 }, { namn: "Sölvesborg", lan: 10, lon: 14.574, lat: 56.03 },
  { namn: "Bjuv", lan: 12, lon: 12.942, lat: 56.073 }, { namn: "Bromölla", lan: 12, lon: 14.474, lat: 56.076 },
  { namn: "Burlöv", lan: 12, lon: 13.033, lat: 55.633, tatort: "Arlöv" }, { namn: "Båstad", lan: 12, lon: 12.879, lat: 56.429 },
  { namn: "Eslöv", lan: 12, lon: 13.3, lat: 55.839 }, { namn: "Hässleholm", lan: 12, lon: 13.778, lat: 56.159 },
  { namn: "Höganäs", lan: 12, lon: 12.577, lat: 56.196 }, { namn: "Hörby", lan: 12, lon: 13.664, lat: 55.851 },
  { namn: "Höör", lan: 12, lon: 13.547, lat: 55.91 }, { namn: "Klippan", lan: 12, lon: 13.147, lat: 56.135 },
  { namn: "Kävlinge", lan: 12, lon: 13.114, lat: 55.797 }, { namn: "Landskrona", lan: 12, lon: 12.837, lat: 55.879 },
  { namn: "Lomma", lan: 12, lon: 13.08, lat: 55.675 }, { namn: "Osby", lan: 12, lon: 13.995, lat: 56.38 },
  { namn: "Perstorp", lan: 12, lon: 13.391, lat: 56.137 }, { namn: "Simrishamn", lan: 12, lon: 14.348, lat: 55.551 },
  { namn: "Sjöbo", lan: 12, lon: 13.697, lat: 55.634 }, { namn: "Skurup", lan: 12, lon: 13.504, lat: 55.482 },
  { namn: "Staffanstorp", lan: 12, lon: 13.209, lat: 55.64 }, { namn: "Svalöv", lan: 12, lon: 13.104, lat: 55.914 },
  { namn: "Svedala", lan: 12, lon: 13.232, lat: 55.514 }, { namn: "Tomelilla", lan: 12, lon: 13.947, lat: 55.547 },
  { namn: "Trelleborg", lan: 12, lon: 13.181, lat: 55.372 }, { namn: "Vellinge", lan: 12, lon: 13.032, lat: 55.475 },
  { namn: "Ystad", lan: 12, lon: 13.825, lat: 55.435 }, { namn: "Ängelholm", lan: 12, lon: 12.86, lat: 56.24 },
  { namn: "Åstorp", lan: 12, lon: 12.934, lat: 56.131 }, { namn: "Örkelljunga", lan: 12, lon: 13.288, lat: 56.283 },
  { namn: "Östra Göinge", lan: 12, lon: 14.076, lat: 56.256, tatort: "Broby" },
  { namn: "Falkenberg", lan: 13, lon: 12.497, lat: 56.901 }, { namn: "Hylte", lan: 13, lon: 13.241, lat: 57.0, tatort: "Hyltebruk" },
  { namn: "Kungsbacka", lan: 13, lon: 12.076, lat: 57.487 }, { namn: "Laholm", lan: 13, lon: 13.039, lat: 56.504 },
  { namn: "Ale", lan: 14, lon: 12.108, lat: 57.922, tatort: "Nödinge-Nol" }, { namn: "Alingsås", lan: 14, lon: 12.531, lat: 57.93 },
  { namn: "Bengtsfors", lan: 14, lon: 12.233, lat: 59.026 }, { namn: "Bollebygd", lan: 14, lon: 12.571, lat: 57.672 },
  { namn: "Dals-Ed", lan: 14, lon: 11.94, lat: 58.91, tatort: "Ed" },
  { namn: "Essunga", lan: 14, lon: 12.723, lat: 58.187, tatort: "Nossebro" }, { namn: "Falköping", lan: 14, lon: 13.555, lat: 58.17 },
  { namn: "Färgelanda", lan: 14, lon: 11.994, lat: 58.57 }, { namn: "Grästorp", lan: 14, lon: 12.681, lat: 58.333 },
  { namn: "Gullspång", lan: 14, lon: 14.209, lat: 58.849, tatort: "Hova" }, { namn: "Götene", lan: 14, lon: 13.477, lat: 58.529 },
  { namn: "Herrljunga", lan: 14, lon: 13.024, lat: 58.075 }, { namn: "Hjo", lan: 14, lon: 14.279, lat: 58.304 },
  { namn: "Härryda", lan: 14, lon: 12.123, lat: 57.653, tatort: "Mölnlycke" }, { namn: "Karlsborg", lan: 14, lon: 14.523, lat: 58.527 },
  { namn: "Kungälv", lan: 14, lon: 11.976, lat: 57.872 }, { namn: "Lerum", lan: 14, lon: 12.266, lat: 57.769 },
  { namn: "Lidköping", lan: 14, lon: 13.15, lat: 58.498 }, { namn: "Lilla Edet", lan: 14, lon: 12.132, lat: 58.13 },
  { namn: "Lysekil", lan: 14, lon: 11.443, lat: 58.278 }, { namn: "Mariestad", lan: 14, lon: 13.825, lat: 58.702 },
  { namn: "Mark", lan: 14, lon: 12.68, lat: 57.495, tatort: "Kinna" }, { namn: "Mellerud", lan: 14, lon: 12.459, lat: 58.701 },
  { namn: "Munkedal", lan: 14, lon: 11.695, lat: 58.476 }, { namn: "Mölndal", lan: 14, lon: 12.014, lat: 57.654 },
  { namn: "Orust", lan: 14, lon: 11.679, lat: 58.237, tatort: "Henån" }, { namn: "Partille", lan: 14, lon: 12.103, lat: 57.739 },
  { namn: "Skara", lan: 14, lon: 13.435, lat: 58.384 }, { namn: "Sotenäs", lan: 14, lon: 11.256, lat: 58.361, tatort: "Kungshamn" },
  { namn: "Stenungsund", lan: 14, lon: 11.836, lat: 58.064 }, { namn: "Strömstad", lan: 14, lon: 11.186, lat: 58.944 },
  { namn: "Svenljunga", lan: 14, lon: 13.11, lat: 57.496 }, { namn: "Tanum", lan: 14, lon: 11.318, lat: 58.726, tatort: "Tanumshede" },
  { namn: "Tibro", lan: 14, lon: 14.158, lat: 58.419 }, { namn: "Tidaholm", lan: 14, lon: 13.96, lat: 58.179 },
  { namn: "Tjörn", lan: 14, lon: 11.557, lat: 57.985, tatort: "Skärhamn" }, { namn: "Tranemo", lan: 14, lon: 13.359, lat: 57.484 },
  { namn: "Töreboda", lan: 14, lon: 14.118, lat: 58.702 }, { namn: "Ulricehamn", lan: 14, lon: 13.419, lat: 57.792 },
  { namn: "Vara", lan: 14, lon: 12.96, lat: 58.262 }, { namn: "Vänersborg", lan: 14, lon: 12.325, lat: 58.365 },
  { namn: "Vårgårda", lan: 14, lon: 12.808, lat: 58.034 }, { namn: "Åmål", lan: 14, lon: 12.697, lat: 59.05 },
  { namn: "Öckerö", lan: 14, lon: 11.648, lat: 57.712 },
  { namn: "Eda", lan: 17, lon: 12.302, lat: 59.885, tatort: "Charlottenberg" }, { namn: "Filipstad", lan: 17, lon: 14.159, lat: 59.697 },
  { namn: "Forshaga", lan: 17, lon: 13.482, lat: 59.528 }, { namn: "Grums", lan: 17, lon: 13.108, lat: 59.349 },
  { namn: "Hagfors", lan: 17, lon: 13.705, lat: 60.04 }, { namn: "Hammarö", lan: 17, lon: 13.498, lat: 59.328, tatort: "Skoghall" },
  { namn: "Kil", lan: 17, lon: 13.315, lat: 59.505 }, { namn: "Kristinehamn", lan: 17, lon: 14.077, lat: 59.306 },
  { namn: "Munkfors", lan: 17, lon: 13.538, lat: 59.834 }, { namn: "Storfors", lan: 17, lon: 14.275, lat: 59.535 },
  { namn: "Sunne", lan: 17, lon: 13.142, lat: 59.841 }, { namn: "Säffle", lan: 17, lon: 12.921, lat: 59.133 },
  { namn: "Torsby", lan: 17, lon: 13.007, lat: 60.137 }, { namn: "Årjäng", lan: 17, lon: 12.133, lat: 59.387 },
  { namn: "Askersund", lan: 18, lon: 14.915, lat: 58.887 }, { namn: "Degerfors", lan: 18, lon: 14.43, lat: 59.241 },
  { namn: "Hallsberg", lan: 18, lon: 15.108, lat: 59.068 }, { namn: "Hällefors", lan: 18, lon: 14.53, lat: 59.785 },
  { namn: "Karlskoga", lan: 18, lon: 14.492, lat: 59.315 }, { namn: "Kumla", lan: 18, lon: 15.146, lat: 59.124 },
  { namn: "Laxå", lan: 18, lon: 14.621, lat: 58.985 }, { namn: "Lekeberg", lan: 18, lon: 14.871, lat: 59.176, tatort: "Fjugesta" },
  { namn: "Lindesberg", lan: 18, lon: 15.213, lat: 59.602 },
  { namn: "Ljusnarsberg", lan: 18, lon: 14.989, lat: 59.873, tatort: "Kopparberg" }, { namn: "Nora", lan: 18, lon: 15.026, lat: 59.517 },
  { namn: "Arboga", lan: 19, lon: 15.827, lat: 59.399 }, { namn: "Fagersta", lan: 19, lon: 15.823, lat: 59.992 },
  { namn: "Hallstahammar", lan: 19, lon: 16.231, lat: 59.615 }, { namn: "Kungsör", lan: 19, lon: 16.106, lat: 59.423 },
  { namn: "Köping", lan: 19, lon: 15.992, lat: 59.514 }, { namn: "Norberg", lan: 19, lon: 15.932, lat: 60.073 },
  { namn: "Sala", lan: 19, lon: 16.592, lat: 59.922 }, { namn: "Skinnskatteberg", lan: 19, lon: 15.694, lat: 59.827 },
  { namn: "Surahammar", lan: 19, lon: 16.229, lat: 59.706 },
  { namn: "Avesta", lan: 20, lon: 16.184, lat: 60.139 }, { namn: "Gagnef", lan: 20, lon: 15.134, lat: 60.559, tatort: "Djurås" },
  { namn: "Hedemora", lan: 20, lon: 15.98, lat: 60.28 }, { namn: "Leksand", lan: 20, lon: 14.999, lat: 60.731 },
  { namn: "Ludvika", lan: 20, lon: 15.171, lat: 60.12 }, { namn: "Malung-Sälen", lan: 20, lon: 13.723, lat: 60.654, tatort: "Malung" },
  { namn: "Orsa", lan: 20, lon: 14.629, lat: 61.09 }, { namn: "Rättvik", lan: 20, lon: 15.116, lat: 60.872 },
  { namn: "Smedjebacken", lan: 20, lon: 15.413, lat: 60.143 }, { namn: "Säter", lan: 20, lon: 15.759, lat: 60.343 },
  { namn: "Vansbro", lan: 20, lon: 14.227, lat: 60.51 },
  { namn: "Bollnäs", lan: 21, lon: 16.388, lat: 61.348 }, { namn: "Hofors", lan: 21, lon: 16.294, lat: 60.545 },
  { namn: "Ljusdal", lan: 21, lon: 16.093, lat: 61.831 }, { namn: "Nordanstig", lan: 21, lon: 17.062, lat: 61.983, tatort: "Bergsjö" },
  { namn: "Ockelbo", lan: 21, lon: 16.7, lat: 60.874 }, { namn: "Ovanåker", lan: 21, lon: 15.813, lat: 61.369, tatort: "Edsbyn" },
  { namn: "Sandviken", lan: 21, lon: 16.768, lat: 60.613 }, { namn: "Söderhamn", lan: 21, lon: 17.053, lat: 61.308 },
  { namn: "Kramfors", lan: 22, lon: 17.796, lat: 62.925 }, { namn: "Timrå", lan: 22, lon: 17.348, lat: 62.496 },
  { namn: "Ånge", lan: 22, lon: 15.646, lat: 62.518 },
  { namn: "Berg", lan: 23, lon: 14.431, lat: 62.766, tatort: "Svenstavik" }, { namn: "Bräcke", lan: 23, lon: 15.421, lat: 62.751 },
  { namn: "Härjedalen", lan: 23, lon: 14.365, lat: 62.035, tatort: "Sveg" }, { namn: "Krokom", lan: 23, lon: 14.449, lat: 63.331 },
  { namn: "Ragunda", lan: 23, lon: 16.349, lat: 63.106, tatort: "Hammarstrand" }, { namn: "Strömsund", lan: 23, lon: 15.567, lat: 63.854 },
  { namn: "Åre", lan: 23, lon: 13.462, lat: 63.349, tatort: "Järpen" },
  { namn: "Bjurholm", lan: 24, lon: 19.219, lat: 63.93 }, { namn: "Dorotea", lan: 24, lon: 16.412, lat: 64.262 },
  { namn: "Malå", lan: 24, lon: 18.742, lat: 65.187 }, { namn: "Nordmaling", lan: 24, lon: 19.501, lat: 63.569 },
  { namn: "Norsjö", lan: 24, lon: 19.481, lat: 64.913 }, { namn: "Robertsfors", lan: 24, lon: 20.85, lat: 64.192 },
  { namn: "Sorsele", lan: 24, lon: 17.53, lat: 65.528 }, { namn: "Storuman", lan: 24, lon: 17.108, lat: 65.091 },
  { namn: "Vindeln", lan: 24, lon: 19.719, lat: 64.201 }, { namn: "Vännäs", lan: 24, lon: 19.745, lat: 63.906 },
  { namn: "Åsele", lan: 24, lon: 17.357, lat: 64.16 },
  { namn: "Arjeplog", lan: 25, lon: 17.879, lat: 66.048 }, { namn: "Arvidsjaur", lan: 25, lon: 19.179, lat: 65.591 },
  { namn: "Boden", lan: 25, lon: 21.705, lat: 65.818 }, { namn: "Gällivare", lan: 25, lon: 20.65, lat: 67.133 },
  { namn: "Haparanda", lan: 25, lon: 24.117, lat: 65.834 }, { namn: "Jokkmokk", lan: 25, lon: 19.828, lat: 66.605 },
  { namn: "Kalix", lan: 25, lon: 23.178, lat: 65.849 }, { namn: "Pajala", lan: 25, lon: 23.367, lat: 67.212 },
  { namn: "Älvsbyn", lan: 25, lon: 21.001, lat: 65.677 }, { namn: "Överkalix", lan: 25, lon: 22.848, lat: 66.323 },
  { namn: "Övertorneå", lan: 25, lon: 23.644, lat: 66.388 },
];
export const ortSlug = (namn: string) => namn.toLowerCase().replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/\s+/g, "-");
/** Ortens adress under ort/: namnet som slug, eller `slug` där två namn annars krockar (9/11). */
export const ortAdress = (o: { namn: string; slug?: string }) => o.slug ?? ortSlug(o.namn);

/** Vägväderstationerna inom LS_NARA_KM från ortens punkt (6/11, DECISIONS #807), kallast först. Storcirkelavstånd; stationer utan
 *  koordinat (Node-vägen utan appVader) räknas inte. 30 km är avståndet Axel mätte Borås med 6/11. */
export const LS_NARA_KM = 30;
/** Storcirkelavståndet i km. */
function lsKm(a: { lon: number; lat: number }, b: { lon: number; lat: number }): number {
  const r = (g: number) => (g * Math.PI) / 180;
  const x = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(x));
}
export function lsNaraStationer(ort: { lon: number; lat: number }, stationer: LanStation[], km = LS_NARA_KM): LanStation[] {
  const nara = stationer.filter((s) => s.lon !== undefined && s.lat !== undefined && lsKm(ort, { lon: s.lon, lat: s.lat }) <= km);
  return nara.sort((a, b) => a.yta - b.yta || a.name.localeCompare(b.name, "sv"));
}
/** Närmaste station med koordinat och avståndet, för en ort utan station inom LS_NARA_KM (9/11). */
function lsNarmasteStation(ort: { lon: number; lat: number }, stationer: LanStation[]): { s: LanStation; km: number } | null {
  let bast: { s: LanStation; km: number } | null = null;
  for (const s of stationer) {
    if (s.lon === undefined || s.lat === undefined) continue;
    const km = lsKm(ort, { lon: s.lon, lat: s.lat });
    if (!bast || km < bast.km) bast = { s, km };
  }
  return bast;
}

/** Avsnitten som bär ortens (eller centralortens) namn, i ortens län. "Länsgräns Värmland/Örebro" är ett län, inte orten, och räknas inte. */
function lsOrtAvsnitt(ort: { namn: string; lan: number; tatort?: string }, vaglag: LanSegment[]): LanSegment[] {
  const namn = [ort.namn, ort.tatort].filter((n): n is string => !!n).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const rx = new RegExp(`(^|[^\\p{L}])(${namn})($|[^\\p{L}])`, "u");
  return vaglag.filter((s) => s.lan === ort.lan && rx.test((s.plats ?? "").replace(/Länsgräns[^-]*/g, "")));
}

/** Kortaste avståndet i km från punkten till sträckans linje (9/11). Plan projektion runt punkten, som räcker på några tiotal km;
 *  en sträcka utan linje (Node-vägen) är oändligt långt bort. */
export function lsAvsnittKm(p: { lon: number; lat: number }, s: LanSegment): number {
  const kx = 111.32 * Math.cos((p.lat * Math.PI) / 180), ky = 110.57;
  let bast = Infinity;
  for (const l of s.linje ?? []) {
    for (let i = 0; i < l.length; i++) {
      const ax = (l[i][0] - p.lon) * kx, ay = (l[i][1] - p.lat) * ky;
      const b = l[Math.min(i + 1, l.length - 1)], dx = (b[0] - p.lon) * kx - ax, dy = (b[1] - p.lat) * ky - ay;
      const len = dx * dx + dy * dy, t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
      bast = Math.min(bast, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return bast;
}

/** Vägarna på ortssidan (9/11, alla kommunerna). Bär minst två av Trafikverkets avsnitt ortens namn gäller regeln från 28/10: de
 *  avsnitten, "till och från" orten. Annars avsnitten vars linje går inom LS_NARA_AVSNITT_KM från ortens punkt, närmast först och
 *  högst LS_NARA_AVSNITT_MAX, och de som bär namnet: "inom 10 km från" orten. Finns inget avsnitt så nära är `narmast` det närmaste
 *  i landet, med avståndet, så att sidan ändå säger något sant om vägen närmast orten. Uppmätt 9/11 på kartans 818 avsnitt: 239 av de
 *  244 nya kommunerna har ett avsnitt inom 5 km och 242 inom 10. */
export const LS_NARA_AVSNITT_KM = 10, LS_NARA_AVSNITT_MAX = 8;
/** Storstäderna (3/12, DECISIONS #1030) väljer alltid på avståndet, och utan taket: gatorna inne i staden bär gatans namn och inte
 *  stadens, så namnregeln tappade dem (Göteborg 3/12: tio hala gator inom 5 km, bland dem Götaälvbron och Lillhagsvägen). Startsidans
 *  kort visar deras tal (lsStadRad). */
export const LS_STORSTADER = ["Stockholm", "Göteborg", "Malmö"];
export function lsOrtVagar(ort: { namn: string; lan: number; lon: number; lat: number; tatort?: string }, vaglag: LanSegment[]):
  { avsnitt: LanSegment[]; km: Map<LanSegment, number>; nara: boolean; narmast: { s: LanSegment; km: number } | null } {
  const namngivna = lsOrtAvsnitt(ort, vaglag);
  const km = new Map<LanSegment, number>();
  const stor = LS_STORSTADER.includes(ort.namn);
  // Utan geometri (Node-vägen, proven) gäller namnregeln som förut.
  if ((namngivna.length >= 2 && !stor) || !vaglag.some((s) => s.linje?.length)) return { avsnitt: namngivna, km, nara: false, narmast: null };
  // Sträckans ruta först: en sträcka vars ruta ligger längre bort än radien räknas inte i detalj (291 orter gånger alla sträckor).
  const kx = 111.32 * Math.cos((ort.lat * Math.PI) / 180), ky = 110.57;
  for (const s of vaglag) {
    const r = lsRuta(s);
    const dx = Math.max(r[0] - ort.lon, 0, ort.lon - r[2]) * kx, dy = Math.max(r[1] - ort.lat, 0, ort.lat - r[3]) * ky;
    if (Math.hypot(dx, dy) <= LS_NARA_AVSNITT_KM) km.set(s, lsAvsnittKm(ort, s));
  }
  const nara = [...km.keys()].filter((s) => km.get(s)! <= LS_NARA_AVSNITT_KM).sort((a, b) => km.get(a)! - km.get(b)!)
    .slice(0, stor ? undefined : LS_NARA_AVSNITT_MAX);
  const avsnitt = [...nara, ...namngivna.filter((s) => !nara.includes(s))];
  if (avsnitt.length) return { avsnitt, km, nara: true, narmast: null };
  for (const s of vaglag) km.set(s, lsAvsnittKm(ort, s));
  let narmast: { s: LanSegment; km: number } | null = null;
  for (const [s, d] of km) if (d < Infinity && (!narmast || d < narmast.km)) narmast = { s, km: d };
  return { avsnitt, km, nara: true, narmast };
}
const LS_RUTOR = new WeakMap<LanSegment, [number, number, number, number]>();
/** Sträckans ruta [västligast, sydligast, östligast, nordligast], räknad en gång per körning. */
function lsRuta(s: LanSegment): [number, number, number, number] {
  let r = LS_RUTOR.get(s);
  if (!r) {
    r = [Infinity, Infinity, -Infinity, -Infinity];
    for (const l of s.linje ?? []) for (const [x, y] of l) { r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y); }
    LS_RUTOR.set(s, r);
  }
  return r;
}
const lsKmText = (km: number) => (km < 1 ? "under 1 km" : `${Math.round(km)} km`);

/** Raden under svaret på läns-, orts- och vägsidorna när SMHI har en vägvarning där (1/11): SMHI:s nivå och händelse, och länken. */
function lsVarnadRad(v: Vagvarning[], var_: string, rot: string, medOmrade = false): string {
  if (!v.length) return "";
  const vad = [...new Set(v.map((x) => `${x.niva.toLowerCase()} varning, ${x.event.toLowerCase()}${medOmrade ? ` (${x.omrade})` : ""}`))].join("; ");
  return `<p class="varnad">SMHI varnar ${lsEsc(var_)}: ${lsEsc(vad)}. <a href="${rot}varningar/">Varningen och vägarna i de varnade länen</a></p>\n`;
}

const lsOch = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} och ${xs[xs.length - 1]}`);
const lsGaller = (v: Vagvarning) => v.start && v.slut ? `Gäller från ungefär ${lsTid(new Date(v.start))} till ungefär ${lsTid(new Date(v.slut))}, enligt SMHI.`
  : v.start ? `Gäller från ungefär ${lsTid(new Date(v.start))}, enligt SMHI.` : "";

const LS_VARN_STIL = `<style>.varnade{display:grid;gap:14px;margin:22px 0 0}.varn{background:var(--panel);border:1px solid var(--kant);border-radius:18px;padding:6px 20px}
.varn .smhi{font:600 19px/1.3 var(--sans);letter-spacing:-.01em;padding:16px 0 6px}.varn .smhi small{display:block;font:500 11px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--dampad);margin-bottom:6px}
.varn .smhitext{margin:0 0 10px;color:var(--text2)}.varn .rad{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:baseline;padding:13px 0;border-top:1px dashed var(--skilje)}
.varn .k{font:500 11px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--dampad);min-width:0}.varn .v{font:500 15px var(--mono);text-align:right;font-variant-numeric:tabular-nums}.varn .v.halt{color:var(--gul)}
.varn .lankar{padding:12px 0 14px;border-top:1px dashed var(--skilje);font-size:15px}.varn .lankar a{margin-right:18px}
.nivaer{list-style:none;padding:0;margin:0}.nivaer li{padding:12px 0;border-top:1px dashed var(--skilje)}.nivaer li:first-child{border-top:0}
.nivaer b{font:600 13px var(--mono);letter-spacing:.08em;margin-right:10px;text-transform:uppercase}</style>`;
const LS_VARN_FRAGOR = [
  { fraga: "Betyder en varning för snöfall att vägen är hal?", svar: "Inte alltid. SMHI varnar för vad vädret kan ställa till med i ett område under en period. Trafikverket rapporterar hur varje vägavsnitt är just nu. Därför visar sidan båda bredvid varandra." },
  { fraga: "Var ser jag om det är halt där SMHI varnar?", svar: "Här på sidan, län för län: halka eller vinterväglag enligt Trafikverket och vägbanans temperatur vid mätstationerna. Varje län har också en egen sida med vägarna en och en." },
  // 5/12 (Axel, Search Console 6/11–3/12: "måttlig varning för snöfall och is" 2 637 visningar, 4 klick): orden kommer från hur
  // appar och sökmotorer visar SMHI:s varningar, inte från SMHI, som säger gul, orange och röd.
  { fraga: "Vad betyder måttlig eller allvarlig varning för snöfall och is?", svar: "Så visas SMHI:s varningar ibland i väderappar och i sökresultat. Hos SMHI heter nivåerna gul, orange och röd varning, och röd är den allvarligaste. Redan en gul varning betyder att vädret kan få konsekvenser. Om vägen faktiskt är hal ser du län för län här på sidan, med Trafikverkets väglag." },
  { fraga: "Gör Halkvakt en egen prognos på den här sidan?", svar: "Nej. Varningen är SMHI:s, med SMHI:s ord, och vägläget är Trafikverkets. Sidan skrivs om var 30:e minut." },
];

/** SMHI:s vägvarningar med Trafikverkets läge i varje varnat län (1/11, Klart-genomlysningen och marknad/vagsokningar.md i
 *  projektet): varningen med SMHI:s ord, vägarna med Trafikverkets. Ingen egen prognos på sidan. */
function lsVarningssida(varn: Vagvarning[], lagen: Map<number, LanLage>, now: Date): string {
  const nar = `Kl. ${lsTid(now, false)}`;
  const lanen = [...new Set(varn.flatMap((v) => v.lan))].map((kod) => LAN.find((l) => l.kod === kod)!);
  const halt = lanen.reduce((n, l) => n + lagen.get(l.kod)!.halt.length, 0), avsnitt = lanen.reduce((n, l) => n + lagen.get(l.kod)!.vagavsnitt, 0);
  // Varje område med sin nivå och händelse, med SMHI:s ord; fler än tre områden sägs som ett antal (korten visar dem).
  const omraden = [...new Set(varn.map((v) => v.omrade))];
  const var_ = omraden.length > 3 ? `${omraden.length} områden` : lsOch(omraden);
  const vad = varn.length > 3 ? var_ : lsOch(varn.map((v) => `${v.omrade} (${v.niva.toLowerCase()} varning, ${v.event.toLowerCase()})`));
  const ilan = lanen.length === 1 ? lsSoknamn(lanen[0].kort) : `de ${lanen.length} länen`;
  const trv = !lanen.length ? "" : halt
    ? `Trafikverket rapporterar halka eller vinterväglag på ${halt} av ${avsnitt} vägavsnitt i ${ilan}.`
    : `Trafikverket rapporterar ingen halka på ${avsnitt} vägavsnitt i ${ilan} just nu.`;
  const hala = LAN.filter((l) => lagen.get(l.kod)!.halt.length);
  const svar = varn.length ? `${nar} varnar SMHI i ${vad}. ${trv}`.trim()
    : `${nar} har SMHI ingen varning för snöfall, underkylt regn eller is. ${hala.length
      ? `Trafikverket rapporterar halka eller vinterväglag i ${lsPlural(hala.length, "län", "län")}: ${hala.map((l) => l.kort).join(", ")}.`
      : "Trafikverket rapporterar ingen halka i något län just nu."}`;
  const beskrivning = varn.length
    ? `${nar}: SMHI varnar i ${var_}.${lanen.length ? ` Trafikverket: ${halt ? `halka eller vinterväglag på ${halt} av ${avsnitt}` : `ingen halka på ${avsnitt}`} vägavsnitt där.` : ""} Uppdaterat var 30:e minut.`
    : `${nar} har SMHI ingen varning för snöfall, underkylt regn eller is. Trafikverkets väglag län för län, uppdaterat var 30:e minut.`;
  const kort = varn.map((v) => {
    const huvud = `<div class="smhi"><small>SMHI · ${lsEsc(v.niva)} varning</small>${lsEsc(v.event)} · ${lsEsc(v.omrade)}</div>` +
      (v.text && v.text !== v.event ? `<p class="smhitext">${lsEsc(v.text)}</p>` : "") + (lsGaller(v) ? `<p class="smhitext">${lsEsc(lsGaller(v))}</p>` : "");
    const lan = v.lan.map((kod) => {
      const l = LAN.find((x) => x.kod === kod)!, g = lagen.get(kod)!, namn = lsEsc(lsSoknamn(l.kort));
      return `<div class="rad"><span class="k">${namn} · halka eller vinterväglag</span><span class="v${g.halt.length ? " halt" : ""}">${g.halt.length} av ${g.vagavsnitt} vägavsnitt</span></div>` +
        `<div class="rad"><span class="k">${namn} · mätstationer under noll</span><span class="v">${g.kalla.length ? `${g.kalla.length}, kallast ${lsGrad(g.kalla[0].yta)} ${lsEsc(g.kalla[0].name)}` : "0"}</span></div>` +
        `<div class="rad"><span class="k">${namn} · olyckor och hinder</span><span class="v">${g.olyckor.length}</span></div>` +
        `<div class="lankar"><a href="../lan/${l.slug}/">Vägarna i ${namn}</a><a href="../karta.html?lan=${l.slug}">På kartan</a></div>`;
    }).join("");
    return `<article class="varn">${huvud}${lan || '<div class="lankar"><a href="../lan/">Läget i alla län</a></div>'}</article>`;
  }).join("\n");
  const innehall = `<p class="dim">Uppdaterad ${lsTid(now)} · SMHI och Trafikverket</p>
<h1>Halkvarning just nu: varning för snöfall och is</h1>
<p class="svar">${lsEsc(svar)}</p>
<p class="dim">Varningen är SMHI:s, med SMHI:s ord. Vägläget och vägbanans temperatur är Trafikverkets. Halkvakt lägger inte till någon egen prognos här. Vägarna gäller hela länet.</p>
${kort ? `<div class="varnade">\n${kort}\n</div>\n` : ""}<h2>Varningen och vägen är två olika saker</h2>
<p>SMHI varnar för vad vädret kan ställa till med i ett område under en period, till exempel snöfall eller regn som fryser när det träffar marken. Trafikverket rapporterar något annat: hur varje vägavsnitt är just nu, och vägbanans egen temperatur vid vägväderstationerna.</p>
<p>En varning betyder alltså inte att varje väg i länet är hal, och en väg kan vara hal utan att någon varning gäller. Därför står de bredvid varandra här, län för län.</p>
<h2>Vad SMHI:s nivåer betyder</h2>
<ul class="nivaer">
<li><b>Gul</b>Vädret kan påverka samhället och innebära viss fara. Var uppmärksam och ta det försiktigt.</li>
<li><b>Orange</b>Vädret kan få allvarliga följder och större fara. Överväg att skjuta upp sådant som är riskfyllt.</li>
<li><b>Röd</b>Den allvarligaste nivån. Vädret kan få mycket allvarliga följder och stora störningar. Undvik det som är riskfyllt.</li>
</ul>
<p class="dim">Fritt efter SMHI:s beskrivning av varningsnivåerna. SMHI:s egen text står i varje varning på smhi.se.</p>
<h2>Innan du kör</h2>
<p>Titta på ditt län kvällen innan och samma morgon. Länssidan visar vägarna en och en, med Trafikverkets ord, och de kallaste mätstationerna. På <a href="../karta.html">livekartan</a> syns hela landet på en gång. Vill du veta när vägen brukar bli hal, läs <a href="../nar-blir-det-halt.html">när det blir halt på vägarna</a>.</p>
<h2>Vanliga frågor</h2>
${lsFragorHtml(LS_VARN_FRAGOR)}
<nav><h2>Länen</h2><p>${LAN.map((l) => `<a href="../lan/${l.slug}/">${lsEsc(l.kort)}</a>`).join(" · ")}</p></nav>`;
  return lsSkal({
    titel: "Halkvarning idag: varning för snöfall och is från SMHI, län för län | Halkvakt",
    beskrivning, adress: `${SIDBAS}/varningar/`, rot: "../", innehall, now, ct: "varningar", smhi: true,
    extra: LS_VARN_STIL + lsFragorLd(LS_VARN_FRAGOR),
    kallor: "Halkvakt är ett stöd, inte en garanti. Källor: SMHI:s öppna data om vädervarningar och Trafikverkets öppna data (CC0) om väglag, vägväderstationer och olyckor. Sidan skrivs om var 30:e minut. Fristående från myndigheterna.",
    ladda: { rubrik: "Ska du ut på vägarna?", text: "Appen säger till med rösten innan du är framme vid halkan. Samma data från Trafikverket. Gratis för iPhone, och din position skickas aldrig till Halkvakt av sig själv." },
  });
}

/** Kartan runt orten (7/11, Axel: *"Det är ingen karta i stockholm"*; DECISIONS #821): omkring 40 km åt varje håll, ritad i
 *  webbläsaren ur sajtens egna filer som länskartan. Hala sträckor med samma regel som startsidans skript (kod 2 eller ett halkord), stationerna
 *  vita på 0 °C eller kallare som sidans text, Prognos streckad (#819) och orten utmärkt.
 *  8/11 (Axel: storstäderna ska ha en livekarta, inte bara en bild): i stället för den ritade bilden ligger nu livekartan själv här,
 *  karta.html inbäddad (?punkt=lon,lat zoomar till orten), så att man kan dra, zooma och trycka på vägarna utan att gå till länet. */
function lsOrtKarta(ort: (typeof ORTER)[number], lan: { slug: string; kort: string }): string {
  const q = `lan=${lan.slug}&amp;punkt=${ort.lon},${ort.lat}&amp;namn=${encodeURIComponent(ort.namn)}`;
  return `<div class="lankarta ortlive"><iframe src="../../karta.html?${q}&amp;inbaddad=1" title="Livekartan runt ${lsEsc(ort.namn)}" loading="lazy"></iframe></div>
<p class="dim kartforklaring">${LS_KARTFORKLARING_RAD} · <a href="../../karta.html?${q}">Öppna i helskärm →</a></p>`;
}

/** "ny halkrisk på 3 av 12 vägavsnitt", eller utan tiden "halka eller vinterväglag på 3 av 12 vägavsnitt", med `av` efter talet.
 *  Ortssidans beskrivning och storstadskortet (#1030). */
const lsHaltDel = (halt: number, n: number, dl: { ny: number; vinter: number } | null, av: string) => dl ? lsDeladKort(dl, `${n} ${av}`)
  : `${halt ? `halka eller vinterväglag på ${halt} av ${n}` : `ingen halka på ${n}`} ${av}`;

/** Storstadskortets rad på startsidan och i data/lan.json (3/12, DECISIONS #1030): stadens avsnitt med samma urval och ord som
 *  stadssidans svar, och länets bredvid. Kortet bar förut bara länets tal under stadens namn. */
function lsStadRad(ort: (typeof ORTER)[number], lan: (typeof LAN)[number], l: LanLage, vaglag: LanSegment[]) {
  const { avsnitt, nara } = lsOrtVagar(ort, vaglag);
  const halt = avsnitt.filter((s) => arHalt(s.code, s.info));
  const var_ = nara ? `Inom ${LS_NARA_AVSNITT_KM} km från ${ort.namn}` : `Till och från ${ort.namn}`;
  const stad = avsnitt.length ? lsHaltDel(halt.length, avsnitt.length, lsDelning(halt, l.tid), "vägavsnitt") : "inget väglag rapporterat";
  return { slug: ortAdress(ort), namn: ort.namn, halt: halt.length, vagavsnitt: avsnitt.length,
    text: `${var_}: ${stad} · ${lan.kort}: ${lsHaltDel(l.halt.length, l.vagavsnitt, lsDelning(l.halt, l.tid), "vägavsnitt")}` };
}

function lsOrtsida(ort: (typeof ORTER)[number], lan: (typeof LAN)[number], lanLage: LanLage, now: Date,
  d: { vaglag: LanSegment[]; olyckor: LanOlycka[]; stationer: LanStation[] }, varn: Vagvarning[] = []): string {
  const { avsnitt, km, nara: avNara, narmast } = lsOrtVagar(ort, d.vaglag);
  const halt = avsnitt.filter((s) => arHalt(s.code, s.info));
  const vagar = new Set(avsnitt.map((s) => vagNyckel(s.road)));
  const avLan = new Set(avsnitt.map((s) => s.lan));
  const olyckor = d.olyckor.filter((o) => (o.lan === ort.lan || avLan.has(o.lan)) && vagar.has(vagNyckel(o.road)));
  const n = lsEsc(ort.namn), lk = lsEsc(lsSoknamn(lan.kort));
  // "till och från" när avsnitten bär ortens namn, "inom 10 km från" när de valts på avståndet (9/11).
  const varAv = avNara ? `inom ${LS_NARA_AVSNITT_KM} km från ${ort.namn}` : `till och från ${ort.namn}`;
  const narmastVad = narmast ? `${lsVagNamn(narmast.s.road ?? "")} ${lsStracka(narmast.s)}`.trim() : "";
  const dl = lsDelning(halt, lanLage.tid), tid = lanLage.tid;
  const trv = avsnitt.length
    ? `Kl. ${lsTid(now, false)} rapporterar Trafikverket ${dl
      ? dl.ny ? `ny halkrisk på ${dl.ny} av ${avsnitt.length} vägavsnitt ${varAv}${dl.vinter ? `, och vinterväglag på ${dl.vinter}` : ""}`
        : dl.vinter ? `ingen ny halkrisk det senaste dygnet, och vinterväglag på ${dl.vinter} av ${avsnitt.length} vägavsnitt ${varAv}`
        : `ingen halkrisk på ${avsnitt.length} vägavsnitt ${varAv}`
      : halt.length
      ? `halka eller vinterväglag på ${halt.length} av ${avsnitt.length} vägavsnitt ${varAv}`
      : `ingen halka på ${avsnitt.length} vägavsnitt ${varAv}`}.`
    : narmast
      ? `Kl. ${lsTid(now, false)} rapporterar Trafikverket inget väglag för vägar inom ${LS_NARA_AVSNITT_KM} km från ${ort.namn}. Närmast är ${narmastVad}, ${lsKmText(narmast.km)} bort: ${arHalt(narmast.s.code, narmast.s.info) ? (tid ? (narmast.s.ny === true ? "ny halkrisk" : "vinterväglag") : "halka eller vinterväglag") : tid ? "ingen halkrisk rapporterad" : "ingen halka rapporterad"}.`
      : `Kl. ${lsTid(now, false)} rapporterar Trafikverket inget väglag för vägarna vid ${ort.namn}.`;
  // Stationerna runt orten (6/11, DECISIONS #807): inom LS_NARA_KM, kallast först. Meningen säger vad stationerna visar, aldrig
  // vad vägen mellan dem är (punktkällor säger "vid", inte "på vägen"). Ingen inom radien: den närmaste med avståndet (9/11).
  const nara = lsNaraStationer(ort, d.stationer);
  const naraKalla = nara.filter((s) => s.yta <= 0);
  const narSt = nara.length ? null : lsNarmasteStation(ort, d.stationer);
  const lanTemp = lanLage.kalla.length
    ? `I ${lsSoknamn(lan.kort)} ${lanLage.kalla.length === 1 ? "visar 1 mätstation" : `visar ${lanLage.kalla.length} mätstationer`} vägbana på 0 °C eller kallare, kallast ${lsGrad(lanLage.kalla[0].yta)} vid ${lanLage.kalla[0].name}.`
    : `Ingen mätstation i ${lsSoknamn(lan.kort)} visar vägbana under noll.`;
  const svar = nara.length
    ? `${trv} ${naraKalla.length
      ? `${halt.length ? "" : "Men "}${lsPlural(naraKalla.length, "vägväderstation", "vägväderstationer")} inom ${LS_NARA_KM} km från ${ort.namn} visar vägbana på 0 °C eller kallare, kallast ${lsGrad(naraKalla[0].yta)} vid ${naraKalla[0].name}.`
      : nara.length === 1
        ? `Vägväderstationen inom ${LS_NARA_KM} km från ${ort.namn}, ${nara[0].name}, visar vägbana på ${lsGrad(nara[0].yta)}.`
        : `Ingen av de ${nara.length} vägväderstationerna inom ${LS_NARA_KM} km från ${ort.namn} visar vägbana på 0 °C eller kallare; den kallaste, ${nara[0].name}, visar ${lsGrad(nara[0].yta)}.`}`
    : narSt
      ? `${trv} Närmaste vägväderstation, ${narSt.s.name}, ligger ${lsKmText(narSt.km)} från ${ort.namn} och visar vägbana på ${lsGrad(narSt.s.yta)}.`
      : `${trv} ${lanTemp}`;
  const naraRader = nara.slice(0, 10).map((s) =>
    `<li>${lsEsc(s.name)}: ${lsGrad(s.yta)}${s.fukt ? ", nederbörd eller fukt rapporteras" : ""}</li>`).join("\n");
  const vagRad = (s: LanSegment, bort?: number) => {
    const h = arHalt(s.code, s.info);
    const vad = [s.text, ...s.info].filter(Boolean).join(", ");
    const lage = !h ? (tid ? "Ingen halkrisk rapporterad" : "Ingen halka rapporterad") : !tid ? '<span class="halt">Halka eller vinterväglag</span>'
      : s.ny === true ? '<span class="halt">Ny halkrisk</span>' : "Vinterväglag";
    return `<li><b>${lsEsc(lsVagForst(s.road))}</b>${lage}` +
      `<small>${lsEsc(lsStracka(s))}${bort !== undefined ? ` · ${lsKmText(bort)} bort` : ""}${vad ? ` · ${lsEsc(vad)}` : ""}${h ? lsEsc(lsSedan(s, tid)) : ""}</small></li>`;
  };
  const rader = [...avsnitt].sort((a, b) => Number(arHalt(b.code, b.info)) - Number(arHalt(a.code, a.info)) || (tid ? Number(b.ny === true) - Number(a.ny === true) : 0))
    .map((s) => vagRad(s, avNara && km.get(s)! < Infinity ? km.get(s) : undefined)).join("\n");
  const vagLista = avsnitt.length
    ? `<ul class="vaglista">\n${rader}\n</ul>`
    : narmast
      ? `<p>Trafikverket rapporterar inget väglag för någon väg inom ${LS_NARA_AVSNITT_KM} km från ${n}. Det betyder inte att vägarna är fria från halka, bara att ingen sträcka här ingår i Trafikverkets väglagsrapporter just nu. Närmaste rapporterade sträcka:</p>\n<ul class="vaglista">\n${vagRad(narmast.s, narmast.km)}\n</ul>`
      : `<p>Trafikverket rapporterar inget väglag för vägarna vid ${n} just nu.</p>`;
  // Grannorterna (9/11): de tolv närmaste i länet, närmast först, när länet har tiotals kommuner.
  const grannar = ORTER.filter((o) => o.lan === ort.lan && o.namn !== ort.namn).sort((a, b) => lsKm(ort, a) - lsKm(ort, b)).slice(0, 12)
    .map((o) => `<a href="../${ortAdress(o)}/">${lsEsc(o.namn)}</a>`).join(" · ");
  const visas = ort.tatort ? `${n} (${lsEsc(ort.tatort)})` : n;
  const innehall = `<p class="dim">Uppdaterad ${lsTid(now)}</p>
<h1>Är det halt i ${n} just nu?</h1>
<p class="svar">${lsEsc(svar)}</p>
${lsOrtKarta(ort, lan)}
${lsAppRuta("ort")}${lsVarnadRad(varn.filter((v) => v.lan.includes(ort.lan)), `i ${lsSoknamn(lan.kort)}`, "../../")}<p class="dim">Väglaget och trafikläget i ${visas} idag: vägarna ${avNara ? `runt ${ort.tatort ? "kommunens centralort" : "orten"}` : "till och från orten"} enligt Trafikverket, uppdaterat var 30:e minut.</p>
<h2>Vägarna ${avNara ? "runt" : "till och från"} ${n}</h2>
${vagLista}
<h2>Vägbanan runt ${n} just nu</h2>
${nara.length ? `<p>Vägbanans temperatur kl. ${lsTid(now, false)} vid Trafikverkets vägväderstationer inom ${LS_NARA_KM} km från ${n}, kallast först:</p>
<ul>\n${naraRader}\n</ul>${nara.length > 10 ? `\n<p class="dim">och ${nara.length - 10} stationer till.</p>` : ""}`
    : narSt
      ? `<p>Ingen av Trafikverkets vägväderstationer ligger inom ${LS_NARA_KM} km från ${n}. Närmast är ${lsEsc(narSt.s.name)}, ${lsKmText(narSt.km)} bort: ${lsGrad(narSt.s.yta)}${narSt.s.fukt ? ", nederbörd eller fukt rapporteras" : ""}.</p>`
      : `<p>Ingen av Trafikverkets vägväderstationer ligger inom ${LS_NARA_KM} km från ${n}. Länets stationer står under Hela ${lk}.</p>`}
<h2>Pågående olyckor</h2>
${olyckor.length ? `<ul>\n${olyckor.slice(0, 10).map((o) => `<li>${lsEsc(lsVagForst(o.road) || "Olycka")}${o.start ? `, sedan ${lsTid(new Date(o.start))}` : ""}${o.allvar ? ` (${lsEsc(o.allvar)})` : ""}</li>`).join("\n")}\n</ul>`
    : `<p>Trafikverket rapporterar ingen pågående olycka på vägarna ${avNara ? "runt" : "genom"} ${n} i ${lk}.</p>`}
<h2>Hela ${lk}</h2>
<p>${lsEsc(lsSvar(lanLage, "länets", "i länet", now))} Mer på <a href="../../lan/${lan.slug}/">halka och väglag i ${lk}</a>.</p>
<p>Undrar du när vägen blir hal? Läs <a href="../../nar-blir-det-halt.html">när det blir halt på vägarna</a>.</p>
<h2>Vanliga frågor</h2>
${lsFragorHtml(lsFragor(ort.namn))}
<nav>${grannar ? `<h2>Fler orter i ${lk}</h2><p>${grannar}</p>` : ""}<h2>Stora vägar</h2><p>${lsVagLankar("../../")}</p></nav>`;
  // Sökträffens beskrivning: halkan, och vägbanan vid den kallaste stationen inom LS_NARA_KM när någon ligger under noll (6/11).
  const avDel = avsnitt.length
    ? lsHaltDel(halt.length, avsnitt.length, dl, `vägavsnitt ${varAv}`)
    : `inget väglag rapporterat inom ${LS_NARA_AVSNITT_KM} km från ${ort.namn}`;
  const beskrivning = `Kl. ${lsTid(now, false)}: ${avDel}${naraKalla.length ? `, vägbanan ${lsGrad(naraKalla[0].yta)} vid ${naraKalla[0].name}` : ""}. ${LS_SLUT}`;
  return lsSkal({
    titel: `Halka i ${ort.namn} idag: väglag och trafikläget just nu | Halkvakt`,
    beskrivning, adress: `${SIDBAS}/ort/${ortAdress(ort)}/`, rot: "../../", innehall, now, ct: "ort", extra: lsFragorLd(lsFragor(ort.namn)), kallor: LS_KALLOR_KARTA,
  });
}

function lsLanssida(lan: (typeof LAN)[number], l: LanLage, now: Date, d: { vaglag: LanSegment[]; stationer: LanStation[]; tid?: boolean }, varn: Vagvarning[] = []): string {
  const halt = lsNyaForst(l.halt, l.tid).slice(0, 15).map((s) => {
    const vad = [s.text, ...s.info].filter(Boolean).join(", ");
    return `<li>${lsEsc(lsSegNamn(s))}: ${lsEsc(vad)}${lsEsc(lsSedan(s, l.tid))}</li>`;
  }).join("\n");
  const kalla = l.kalla.slice(0, 5).map((s) =>
    `<li>${lsEsc(s.name)}: ${lsGrad(s.yta)}${s.fukt ? ", nederbörd eller fukt rapporteras" : ""}</li>`).join("\n");
  const olyckor = l.olyckor.slice(0, 10).map((o) => `<li>${lsEsc(lsVagForst(o.road) || "Olycka")}${o.start ? `, sedan ${lsTid(new Date(o.start))}` : ""}` +
    `${o.allvar ? ` (${lsEsc(o.allvar)})` : ""}</li>`).join("\n");
  const andra = LAN.filter((x) => x.kod !== lan.kod).map((x) => `<a href="../${x.slug}/">${lsEsc(x.kort)}</a>`).join(" · ");
  const innehall = `<p class="dim">Uppdaterad ${lsTid(now)}</p>
<h1>Är det halt i ${lsEsc(lan.kort)} just nu?</h1>
<p class="svar">${lsEsc(lsSvar(l, "länets", "i länet", now))}</p>
${lsVarnadRad(varn.filter((v) => v.lan.includes(lan.kod)), "i länet", "../../")}<p class="dim">Väglaget och trafikläget i ${lsEsc(lsSoknamn(lan.kort))} idag: halka, vägbanans temperatur och pågående olyckor enligt Trafikverket, uppdaterat var 30:e minut.</p>
${lsLanKarta(lan, l)}
${lsAppRuta("lan-karta")}
<h2>Stora vägar i ${lsEsc(lan.kort)} just nu</h2>
${lsVagarILanet(lan.kod, d)}
<h2>Pendla i ${lsEsc(lan.kort)}</h2>
<p>${lsEsc(PENDLING[lan.slug] ?? "")}</p>
<h2>Väglaget enligt Trafikverket</h2>
${l.halt.length ? `<ul>\n${halt}\n</ul>${l.halt.length > 15 ? `\n<p class="dim">och ${l.halt.length - 15} till.</p>` : ""}`
    : `<p>Inget av länets ${l.vagavsnitt} vägavsnitt har halka eller vinterväglag i Trafikverkets rapport.</p>`}
<h2>Vägbanans temperatur</h2>
${l.kalla.length ? `<p>Kallast just nu, vid Trafikverkets vägväderstationer:</p>\n<ul>\n${kalla}\n</ul>`
    : "<p>Ingen av länets vägväderstationer visar vägbana på 0 °C eller kallare.</p>"}
<h2>Pågående olyckor</h2>
${l.olyckor.length ? `<ul>\n${olyckor}\n</ul>` : "<p>Trafikverket rapporterar ingen pågående olycka i länet.</p>"}
<h2>Vintern i ${lsEsc(lan.kort)}</h2>
<p>${lsEsc(lan.stycke)}</p>
<p>Hela landet på <a href="../../karta.html">livekartan</a>, eller <a href="../">läget i alla län</a>. Redaktioner kan <a href="../../press.html#redaktioner">bädda in läget i ${lsEsc(lan.kort)}</a> på sin egen sajt.</p>
<h2>Vanliga frågor</h2>
${lsFragorHtml(lsFragor(lan.namn))}
<p>Undrar du när vägen blir hal? Läs <a href="../../nar-blir-det-halt.html">när det blir halt på vägarna</a>.</p>
<nav>${ORTER.some((o) => o.lan === lan.kod) ? `<h2>Orter i ${lsEsc(lsSoknamn(lan.kort))}</h2><p>${ORTER.filter((o) => o.lan === lan.kod).map((o) => `<a href="../../ort/${ortAdress(o)}/">${lsEsc(o.namn)}</a>`).join(" · ")}</p>` : ""}<h2>Andra län</h2><p>${andra}</p><h2>Stora vägar</h2><p>${lsVagLankar("../../")}</p></nav>`;
  return lsSkal({
    titel: `Halka i ${lsLanTitelnamn(lan)} idag: väglag och trafikläget just nu | Halkvakt`,
    beskrivning: lsBeskrivning(l, `i ${lan.namn}`, now),
    adress: `${SIDBAS}/lan/${lan.slug}/`, rot: "../../", innehall, now, ct: "lan", aktiv: "lanen", extra: lsFragorLd(lsFragor(lan.namn)), kallor: LS_KALLOR_KARTA,
  });
}

function lsOversiktBeskrivning(lagen: Map<number, LanLage>, now: Date): string {
  const alla = [...lagen.values()];
  const halt = alla.filter((l) => l.halt.length).length;
  const kallast = alla.flatMap((l) => l.kalla.slice(0, 1)).sort((a, b) => a.yta - b.yta)[0];
  const kall = kallast ? `kallast ${lsGrad(kallast.yta)} vid ${kallast.name}` : "ingen mätstation under noll";
  const dl = alla.map((l) => lsDelning(l.halt, l.tid));
  if (dl.every(Boolean)) {
    const ny = dl.filter((x) => x!.ny).length, vinter = dl.filter((x) => x!.vinter).length;
    return `Kl. ${lsTid(now, false)}: ny halkrisk i ${ny} och vinterväglag i ${vinter} av ${alla.length} län, ${kall}. ${LS_SLUT}`;
  }
  return `Kl. ${lsTid(now, false)}: halka eller vinterväglag i ${halt} av ${alla.length} län, ${kall}. ${LS_SLUT}`;
}

function lsOversikt(lagen: Map<number, LanLage>, vagar: Map<string, LanLage>, now: Date): string {
  // Ny halkrisk och vinterväglag i var sin kolumn (#897, R5) när tiden finns; annars kolumnen Halka som förut.
  const delad = [...lagen.values()].every((l) => l.tid);
  const halka = (l: LanLage) => { const dl = lsDelning(l.halt, delad); return dl ? `<td>${dl.ny}</td><td>${dl.vinter} av ${l.vagavsnitt}</td>` : `<td>${l.halt.length} av ${l.vagavsnitt}</td>`; };
  const huvud = delad ? "<th>Ny halkrisk¹</th><th>Vinterväglag¹</th>" : "<th>Halka¹</th>";
  const rad = (href: string, namn: string, l: LanLage, karta?: string) =>
    `<tr><td><a href="${href}">${lsEsc(namn)}</a></td>${halka(l)}<td>${l.kalla.length}</td><td>${l.olyckor.length}</td>` +
    `${karta ? `<td><a class="lank-mono" href="${karta}">Karta →</a></td>` : "<td></td>"}</tr>`;
  const rader = LAN.map((lan) => rad(`${lan.slug}/`, lan.namn, lagen.get(lan.kod)!, `../karta.html?lan=${lan.slug}`)).join("\n");
  const vagrader = VAGAR.map((v) => rad(`../vag/${v.slug}/`, v.namn, vagar.get(v.slug)!)).join("\n");
  const innehall = `<p class="dim">Uppdaterad ${lsTid(now)}</p>
<h1>Är det halt i Sverige just nu? Läget per län</h1>
<p>Trafikverkets väglagsrapport, vägbanans temperatur vid vägväderstationerna och pågående olyckor, län för län.</p>
<div class="tabell"><table>
<thead><tr><th>Län</th>${huvud}<th>≤ 0 °C²</th><th>Olyckor</th><th>Just nu</th></tr></thead>
<tbody>
${rader}
</tbody>
</table></div>
<p class="dim">¹ ${delad ? "Vägavsnitt med halka eller vinterväglag i Trafikverkets rapport, delade på tid: ny halkrisk betyder att avsnittet har blivit halt det senaste dygnet, vinterväglag att det har varit halt längre än så. Vinterväglag står av länets alla." : "Vägavsnitt med halka eller vinterväglag i Trafikverkets rapport, av länets alla."} ² Vägväderstationer som visar vägbana på
0 °C eller kallare. Olyckor: pågående, enligt Trafikverket.</p>
<h2 id="vagar">Stora vägar</h2>
<div class="tabell"><table>
<thead><tr><th>Väg</th>${huvud}<th>≤ 0 °C²</th><th>Olyckor</th><th></th></tr></thead>
<tbody>
${vagrader}
</tbody>
</table></div>
<p>Se hela landet på <a href="../karta.html">livekartan</a>.</p>
<h2 id="orter">Län, orter och vägar</h2>
${lsLankar("../")}`;
  return lsSkal({
    titel: "Halka och väglag i Sverige just nu, län för län | Halkvakt",
    beskrivning: lsOversiktBeskrivning(lagen, now),
    adress: `${SIDBAS}/lan/`, rot: "../", innehall, now, ct: "lanen", aktiv: "lanen",
  });
}

/** Länkarna till varje län, ort och väg (3/11, treg-rapporten): en ortssida nåddes bara från sitt län. Står på /lan/ och, via
 *  publicera, mellan markörerna <!-- hv:lankar --> på startsidan. `rot` är vägen till sajtens rot från sidan. */
export function lsLankar(rot: string): string {
  const lan = LAN.map((l) => {
    // data-alias (9/11): centralorten när den heter något annat än kommunen, så att startsidans sökruta hittar Åkersberga.
    const orter = ORTER.filter((o) => o.lan === l.kod).map((o) =>
      `<a href="${rot}ort/${ortAdress(o)}/"${o.tatort ? ` data-alias="${lsEsc(o.tatort)}"` : ""}>${lsEsc(o.namn)}</a>`);
    return `<li><a href="${rot}lan/${l.slug}/"><b>${lsEsc(l.kort)}</b></a>${orter.length ? ` · ${orter.join(" · ")}` : ""}</li>`;
  }).join("\n");
  return `<ul class="hv-lankar">\n${lan}\n</ul>
<p class="hv-lankar-vagar"><b>Stora vägar:</b> ${lsVagLankar(rot)}</p>
<p class="hv-lankar-vagar"><a href="${rot}varningar/">Halkvarning idag: SMHI:s varningar</a> · <a href="${rot}nar-blir-det-halt.html">När blir det halt?</a> · <a href="${rot}app-som-varnar-for-halka.html">App som varnar för halka</a></p>`;
}

/** Byter innehållet mellan <!-- hv:namn --> och <!-- /hv:namn --> i en handskriven sida; null när markörerna saknas eller inget ändras. */
export function medBlock(html: string, namn: string, innehall: string): string | null {
  const start = `<!-- hv:${namn} -->`, slut = `<!-- /hv:${namn} -->`;
  const a = html.indexOf(start), b = html.indexOf(slut);
  if (a < 0 || b < a) return null;
  const ny = html.slice(0, a + start.length) + "\n" + innehall + "\n" + html.slice(b);
  return ny === html ? null : ny;
}

/** Byter innehållet i elementet med ett visst id i en handskriven sida (6/11, DECISIONS #807): samma element som sidans eget skript
 *  fyller med textContent, så att talen står i HTML:en redan när sidan hämtas. Elementet får inte rymma ett element av samma slag.
 *  null när id:t saknas eller inget ändras. */
export function medId(html: string, id: string, innehall: string): string | null {
  const m = new RegExp(`<([a-z]+)(?:\\s[^>]*?)?\\sid="${id}"[^>]*>`).exec(html);
  if (!m) return null;
  const a = m.index + m[0].length, b = html.indexOf(`</${m[1]}>`, a);
  if (b < 0) return null;
  const ny = html.slice(0, a) + innehall + html.slice(b);
  return ny === html ? null : ny;
}

/** STARTSIDANS OCH KARTANS TEXT I HTML (6/11, DECISIONS #807). Startsidan och karta.html räknar sina tal i webbläsaren ur
 *  data/vader.geojson, data/vaglag.geojson och data/lan.json, och HTML:en bär "–" tills skriptet gått: det är vad Google, ChatGPT och
 *  Perplexity läser, och de kör inte skriptet. Samma tal räknas här, med samma regler som skriptet (index.html: rimlig, yta < 0,
 *  arHalt; karta.html: kod över 1), och skrivs in i samma element, så att skriptet sedan bara skriver samma sak en gång till.
 *  Ändras en regel i sidan ändras den här, och provet i test/lanssidor.test.ts läser sidans skript. */
export type StartTal = { vader: { land: string; name: string; yta: number | null; luft: number | null }[];
  vaglag: { code: number | null; info: string[] }[]; lan: { kort: string; slug: string; halt: number; vagavsnitt: number }[];
  vag?: { slug: string; halt: number; vagavsnitt: number }[]; stader?: { slug: string; text: string }[]; now: Date };
export function lsStartsida(d: StartTal): Record<string, string> {
  const rimlig = (p: { yta: number | null; luft: number | null }) => p.yta != null && p.yta > -40 && p.yta < 60 && (p.luft == null || Math.abs(p.yta - p.luft) < 15);
  const ren = (n: string) => n.replace(/^\d+\s*/, "").replace(/\s+(Fjärryta|Yta|Vägyta)$/i, "").trim();
  const stat = d.vader.filter((p) => p.land === "SE" && rimlig(p)) as { name: string; yta: number }[];
  const kalla = stat.filter((p) => p.yta < 0);
  const kallast = stat.reduce<{ name: string; yta: number } | null>((a, p) => (!a || p.yta < a.yta ? p : a), null);
  const halt = d.vaglag.filter((s) => arHalt(s.code, s.info)).length;
  const plats = kallast ? ren(kallast.name) : "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", weekday: "long", day: "numeric",
    month: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d.now).map((x) => [x.type, x.value]));
  const MAN = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  const MANAD = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
  const tid = `${p.hour}:${p.minute}`;
  // Svarsmeningen (7/11, DECISIONS #820): datum och klockslag först, så att ett citat en annan dag inte ser ut som läget nu, och
  // temperaturen med, eftersom det är talet AI-svaren citerar. Länsnamnen står i raderna under kartan, inte i meningen.
  const nar = `${p.weekday.charAt(0).toUpperCase()}${p.weekday.slice(1)} ${p.day} ${MANAD[Number(p.month) - 1]} kl. ${tid}`;
  const hala = d.lan.filter((l) => l.halt > 0).sort((a, b) => b.halt - a.halt);
  const lugna = d.lan.filter((l) => !l.halt);
  const lanDel = hala.length
    ? `halka eller vinterväglag på ${hala.reduce((s, l) => s + l.halt, 0)} vägavsnitt i ${hala.length} län.`
    : "ingen halka på Sveriges vägar.";
  const stationer = !kallast ? "" : kalla.length
    ? `Vägbanan är under noll vid ${kalla.length} av ${stat.length} stationer, kallast ${lsGrad(kallast.yta)} vid ${plats}.`
    : `Ingen station visar vägbana under noll. Kallast ${lsGrad(kallast.yta)} vid ${plats}.`;
  // Länsraderna (DECISIONS #820): hala vägavsnitt av alla i länet, med stapel, och de lugna länen på en rad. Samma som sidans skript.
  const rad = (l: { kort: string; slug: string; halt: number; vagavsnitt: number }) =>
    `<a class="lan-halt" href="lan/${l.slug}/" title="Halka eller vinterväglag på ${l.halt} av ${l.vagavsnitt} vägavsnitt"><span>${lsEsc(l.kort)}</span><em>${l.halt} av ${l.vagavsnitt}</em><s><u style="width:${Math.max(3, Math.round(100 * l.halt / Math.max(1, l.vagavsnitt)))}%"></u></s></a>`;
  const lugnText = !lugna.length ? "" : hala.length
    ? `<p class="lugnt">Ingen halka rapporterad i ${lugna.map((l, i) => `<a href="lan/${l.slug}/">${lsEsc(l.kort)}</a>${i < lugna.length - 2 ? ", " : i === lugna.length - 2 ? " och " : "."}`).join("")}</p>`
    : '<p class="lugnt">Ingen halka rapporterad just nu i något län. </p>';
  const lista = hala.map(rad).join("") + lugnText + '<a class="lank-mono" href="lan/">Alla 21 län →</a>';
  // Storstadskorten (3/12, DECISIONS #1030): stadens rad ur lan.json, samma som stadssidans svar och sidans skript.
  const stader = Object.fromEntries((d.stader ?? []).map((s) => [`s-${s.slug}`, lsEsc(s.text)]));
  const vagar = Object.fromEntries((d.vag ?? []).map((v) => [`v-${v.slug}`, v.vagavsnitt ? `${v.halt} av ${v.vagavsnitt} hala` : "–"]));
  return {
    "h-tid": `Just nu · ${p.weekday} ${p.day} ${MAN[Number(p.month) - 1]} · ${tid}`,
    "k-tid": `Livekartan · uppdaterad ${tid}`,
    "t-tid": `Hela landet · ${tid}`,
    "l-mening": lsEsc([`${nar} rapporterar Trafikverket ${lanDel}`, stationer].filter(Boolean).join(" ")),
    "halt-lista": lista, ...stader, ...vagar,
    "t-halka": String(halt), "k-halka": String(halt),
    "t-kalla": String(kalla.length), "k-kalla": String(kalla.length),
    "t-av": `av ${stat.length} stationer`, "k-varma": String(stat.length - kalla.length),
    "t-kallast": kallast ? lsGrad(kallast.yta) : "–", "t-plats": kallast ? `vid ${lsEsc(plats)}` : "",
  };
}
/** karta.html: klockslaget och landets mening, som sidans eget skript skriver dem (halkMening med 'landets', kod över 1). */
export function lsKartsida(d: Pick<StartTal, "vaglag" | "now">): Record<string, string> {
  const alla = d.vaglag.length, hala = d.vaglag.filter((s) => (s.code ?? 0) > 1).length;
  return {
    tid: `Uppdaterad ${lsTid(d.now, false)}`,
    ...(alla ? { rader: hala ? `${hala} av ${alla} sträckor med halka eller vinterväglag.` : `Ingen av landets ${alla} sträckor har halka eller vinterväglag i Trafikverkets rapport.` } : {}),
  };
}

/** Alla sidor, nyckel = sökvägen i kartsajten. */
export function byggLanssidor(d: { vaglag: LanSegment[]; stationer: LanStation[]; olyckor: LanOlycka[]; now: Date; smhi?: SmhiRad[]; tid?: boolean }): Record<string, string> {
  const lagen = new Map(LAN.map((lan) => [lan.kod, lsLage(lan.kod, d)] as const));
  const varn = vagvarningar(d.smhi ?? []);
  const vagar = new Map(VAGAR.map((v) => [v.slug, lsVagLage(v.nyckel, d)] as const));
  const stader = LS_STORSTADER.map((namn) => {
    const o = ORTER.find((x) => x.namn === namn)!;
    return lsStadRad(o, LAN.find((l) => l.kod === o.lan)!, lagen.get(o.lan)!, d.vaglag);
  });
  const ut: Record<string, string> = { "lan/index.html": lsOversikt(lagen, vagar, d.now), "data/lan.json": lsLanJson(lagen, vagar, d.now, d.tid === true, stader),
    "data/strackor.json": lsStrackorJson(d) };
  for (const lan of LAN) {
    ut[`lan/${lan.slug}/index.html`] = lsLanssida(lan, lagen.get(lan.kod)!, d.now, d, varn);
    ut[`data/datawrapper/${lan.slug}.csv`] = lsDatawrapperCsv(lan.kod, d);
    ut[`data/datawrapper/${lan.slug}.json`] = lsDatawrapperMeta(lan, lagen.get(lan.kod)!, d.now);
    Object.assign(ut, lsHelaDw(lan, lagen.get(lan.kod)!, d));
  }
  for (const nyckel of Object.keys(STRAK)) Object.assign(ut, lsPendlingDw(nyckel, d));
  ut["data/strak.json"] = JSON.stringify(STRAK);
  for (const v of VAGAR) ut[`vag/${v.slug}/index.html`] = lsVagsida(v, vagar.get(v.slug)!, d.now, d, varn);
  for (const o of ORTER) ut[`ort/${ortAdress(o)}/index.html`] = lsOrtsida(o, LAN.find((l) => l.kod === o.lan)!, lagen.get(o.lan)!, d.now, d, varn);
  ut["varningar/index.html"] = lsVarningssida(varn, lagen, d.now);
  return ut;
}

const VECKA_MS = 7 * 86_400_000;

/** Ny halkrisk och vinterväglag i tal (DECISIONS #897, kort #668 steg R3). `ny` = hur många av de hala sträckorna som är nya,
 *  `ny_sedan` = när den första av dem blev ny, `vinter_vecka` = hur många av de övriga som stått som hala i minst en vecka.
 *  Vinterväglag är `halt` minus `ny`. Vad som är nytt avgörs i databasen (vaglag_hal_sedan, sql/117), inte här: gränsen ett dygn har
 *  en enda kopia. Nycklarna utelämnas när tiden inte gick att läsa (`tid` falskt): då visar rutan raden Halka som förut, och säger
 *  aldrig "ingen ny halkrisk" på grund av ett fel. */
export function lsNyTal(halt: LanSegment[], now: Date, tid: boolean): { ny?: number; ny_sedan?: string | null; vinter_vecka?: number } {
  if (!tid) return {};
  const nya = halt.filter((s) => s.ny === true);
  const tider = nya.map((s) => s.nySedan ?? s.sedan).filter((t): t is string => !!t).sort();
  return {
    ny: nya.length, ny_sedan: tider[0] ?? null,
    vinter_vecka: halt.filter((s) => s.ny !== true && !!s.sedan && now.getTime() - new Date(s.sedan).getTime() >= VECKA_MS).length,
  };
}

/** Widgetens och startsidans datafil (kort #281, widgeten): samma tal som sidorna, utan text. Kallast = kallaste stationen under noll.
 *  Undantaget är `stader`, storstadskortens färdiga rad (#1030), så att publicera och startsidans skript skriver samma ord. */
function lsLanJson(lagen: Map<number, LanLage>, vagar: Map<string, LanLage>, now: Date, tid = false,
  stader: ReturnType<typeof lsStadRad>[] = []): string {
  const tal = (l: LanLage) => ({ halt: l.halt.length, ...lsNyTal(l.halt, now, tid), vagavsnitt: l.vagavsnitt, kalla: l.kalla.length,
    kallast: l.kalla.length ? { namn: l.kalla[0].name, yta: l.kalla[0].yta } : null, olyckor: l.olyckor.length });
  return JSON.stringify({
    generated_at: now.toISOString(),
    lan: LAN.map((lan) => ({ kod: lan.kod, namn: lan.namn, kort: lan.kort, slug: lan.slug, ...tal(lagen.get(lan.kod)!) })),
    vag: VAGAR.map((v) => ({ namn: v.namn, slug: v.slug, ...tal(vagar.get(v.slug)!) })),
    stader,
  });
}

/** Vägrutans datafil (DECISIONS #611, NWT 17/10): varje läns vägar, sträcka för sträcka med Trafikverkets ord, och vägbanans
 *  temperatur vid de stationer vars närmaste sträcka är vägen. Halt = samma regel som sidorna och motorn (arHalt). Litet nog för en
 *  inbäddad ruta: rutan läser bara sitt läns del. */
function lsStrackorJson(d: { vaglag: LanSegment[]; stationer: LanStation[]; now: Date }): string {
  const ordning = (r: string) => { const m = /^(E|Väg)\s*(\d+)/.exec(r); return m ? (m[1] === "E" ? 0 : 1000) + Number(m[2]) : 9999; };
  const lan = LAN.map((l) => {
    const segs = d.vaglag.filter((x) => x.lan === l.kod && x.road);
    const vagar = [...new Set(segs.map((x) => x.road as string))].sort((a, b) => ordning(a) - ordning(b));
    return {
      slug: l.slug, kort: l.kort,
      vagar: vagar.map((vag) => {
        const st = d.stationer.filter((x) => x.lan === l.kod && vagNyckel(x.vag ?? null) === vagNyckel(vag)).sort((a, b) => a.yta - b.yta);
        return {
          vag,
          strackor: segs.filter((x) => x.road === vag).map((x) => {
            const halt = arHalt(x.code, x.info);
            return {
              plats: (x.plats ?? vag).replace(new RegExp("^" + vag.replace(/\s+/g, "\\s*") + "\\s*"), ""),
              halt, text: x.text, info: x.info,
              // Tiden bara på hala sträckor, och Trafikverkets fält bara där de bär något (DECISIONS #897): filen ska rymmas i en ruta.
              ...(halt && x.sedan ? { sedan: x.sedan, sedan_kand: x.sedanKand === true, ny: x.ny === true,
                ...(x.ny === true && x.nySedan ? { ny_sedan: x.nySedan } : {}) } : {}),
              ...(x.varning?.length ? { varning: x.varning } : {}),
              ...(x.orsak?.length ? { orsak: x.orsak } : {}),
              ...(x.atgard?.length ? { atgard: x.atgard } : {}),
            };
          }),
          kallast: st.length ? { namn: st[0].name, yta: st[0].yta } : null,
          kalla: st.filter((x) => x.yta <= 0).length,
        };
      }),
    };
  });
  return JSON.stringify({ generated_at: d.now.toISOString(), lan });
}

export const sidAdresser = () => [`${SIDBAS}/lan/`, `${SIDBAS}/varningar/`, ...LAN.map((l) => `${SIDBAS}/lan/${l.slug}/`),
  ...VAGAR.map((v) => `${SIDBAS}/vag/${v.slug}/`), ...ORTER.map((o) => `${SIDBAS}/ort/${ortAdress(o)}/`)];

export type SidAndring = { lage: string; andrad: string };

/** Sant lastmod (3/11, treg-rapporten): en genererad sidas datum flyttas bara när dess läge ändras, inte vid varje omskrivning var
 *  30:e minut. Läget är sökbeskrivningen utan klockslaget, alltså svarsmeningen: antalet hala avsnitt, kallaste stationen, varningen.
 *  `forra` är förra körningens läge per adress (data/sidor-andrade.json i kartrepot). Adresser utan byggd sida behåller sitt datum. */
export function sitemapDatum(xml: string, sidor: Record<string, string>, forra: Record<string, SidAndring>, now: Date):
  { xml: string; andrade: Record<string, SidAndring> } {
  const nu = now.toISOString().replace(/\.\d{3}Z$/, "+00:00");
  const andrade: Record<string, SidAndring> = { ...forra };
  for (const url of sidAdresser()) {
    const html = sidor[`${url.slice(SIDBAS.length + 1)}index.html`];
    const besk = html?.match(/<meta name="description" content="([^"]*)"/)?.[1];
    if (!besk) continue;
    const lage = besk.replace(/^Kl\. \d{1,2}:\d{2}:? ?/, "");
    const andrad = forra[url]?.lage === lage ? forra[url].andrad : nu;
    andrade[url] = { lage, andrad };
    const loc = `<loc>${url}</loc>`;
    xml = xml.replace(new RegExp(`<url>\\s*${loc.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}[\\s\\S]*?</url>`),
      (rad) => rad.replace(/<lastmod>[^<]*<\/lastmod>/, "").replace(loc, `${loc}<lastmod>${andrad}</lastmod>`));
  }
  return { xml, andrade };
}

/** Axels sitemap med de adresser som saknas infogade före </urlset>; null när inget saknas eller filen inte går att läsa. */
export function sitemapMed(xml: string, adresser: string[]): string | null {
  const slut = xml.lastIndexOf("</urlset>");
  if (slut < 0) return null;
  const nya = adresser.filter((a) => !xml.includes(`<loc>${a}</loc>`));
  if (!nya.length) return null;
  const rader = nya.map((a) => `  <url><loc>${a}</loc><changefreq>hourly</changefreq><priority>0.6</priority></url>\n`).join("");
  return xml.slice(0, slut) + rader + xml.slice(slut);
}


// ═══ publish/map-core.ts ═══
// KARTLAGERKÄRNAN — kartsajtens filer data/{vaglag,vader,olyckor,kameror,kameror-vaglag,kandidat}.geojson
// och data/meta.json, byggda ur databasen. Allt här blir PUBLIKT (bara CC0/CC BY-data).
//
// Kort #77 (8/9 2026): publish-map.yml hade kvar sin egen cron (*/30) och hade ensam ätit
// oktoberpotten på tre veckor (2 debiterade minuter × 48/dygn). Samma mönster som snapshot-
// kärnan: frågorna och formatet bor här, körtidsneutralt; Node (build-map-data.ts) och Deno
// (publicera, buntad) matar in en fråge-funktion. Kadensen är oförändrad — var 30:e minut
// (DECISIONS #22:s löfte om ≤ 35 min färsk webb, och issue #4:s halvtimmesserie av
// vaglag.geojson som segmentstabilitetsmått) — men den kostar noll Actions-minuter.
//
// Inga Node- eller Deno-importer. Namnen krockar inte med snapshot-core.ts: båda buntas
// in i SAMMA modul i publicera/index.ts.

const featureCollection = (features: unknown[]) => ({ type: "FeatureCollection", features });
const numOrNull = (x: unknown) => (x === null || x === undefined ? null : Number(x));

/** Varje svensk station med länet och vägnumret för den närmaste väglagssträckan inom 20 km (länssidorna och vägsidorna,
 *  #458). Stationerna saknar egen länskod i arkivet; sträckorna bär Trafikverkets CountyNo och RoadNumber. */
/** Tiden och Trafikverkets fält per sträcka (DECISIONS #897, kort #668 steg R3): när det hala läget började och om halkrisken är ny
 *  (vaglag_hal_sedan, sql/117), och varningen, orsaken och åtgärden (sql/116). `ny_sedan` är händelsen som gjorde sträckan ny: det
 *  hala lägets början, eller höjningen till Mycket besvärligt när den kom senare. Vad som är nytt avgörs i databasen. */
export const VAGLAG_TID_SQL = `
  SELECT rc.segment_id, h.hal_sedan, h.sedan_kand, h.ny, CASE WHEN h.ny THEN greatest(h.hal_sedan, h.hojd_sedan) END AS ny_sedan,
         rc.trv_varning, rc.trv_orsak, rc.trv_atgard
  FROM road_conditions rc LEFT JOIN vaglag_hal_sedan() h USING (segment_id)
  WHERE NOT rc.deleted AND rc.geom IS NOT NULL`;

export const STATION_LAN_SQL = `
  SELECT w.station_id, w.name, n.lan, n.vag
  FROM weather_latest w
  CROSS JOIN LATERAL (SELECT rc.county_nos[1] AS lan, rc.road_number AS vag, rc.geom FROM road_conditions rc
                      WHERE NOT rc.deleted AND rc.geom IS NOT NULL ORDER BY rc.geom <-> w.geom LIMIT 1) n
  WHERE n.lan IS NOT NULL AND ST_DWithin(n.geom::geography, w.geom::geography, 20000)`;

/** Storstädernas grupper i kandidatens segment_id (sql/089: grupp ~ '^[BC]-'). De ritas längs stadens gator (DECISIONS #935), och som
 *  prickar där en punkt saknar linje (DECISIONS #928). */
export const STADSGRUPP = /^[BC]-/;

/** Stadsbitens räckvidd om punkten, i meter, per lager (DECISIONS #935): halva grannavståndet, så att grannpunkternas bitar möts — som
 *  vägens bitar (punkterna ~2 km isär, 1 km åt vardera hållet). Halva medianen av grannavståndet längs nätet, till närmaste 50 m, ur
 *  provet med stadsgator.yml (körning 44841688891, 21/11). Läsningen och talen står i halkvakt-kuvos F79: de är räknade ur punkterna,
 *  som bor i kuvösen (CLAUDE.md, Bengt 21/11). */
export const STAD_HALV_M = { B: 600, C: 650 } as const;

/** Storstädernas bitar längs stadens gator (DECISIONS #935): $1 grupper, $2 lon, $3 lat — en rad per varnande stadspunkt. Varje punkt
 *  kopplas till sin stadspunkt (samma grupp, den närmaste, inom 5 m: lägesfilen har fem decimaler) och därmed till sitt elements linje i
 *  stadsgata (sql/135). Biten är elementets linje inom STAD_HALV_M från punkten, i SWEREF 99 TM (3006), och punkterna på samma element i
 *  samma grupp skärs ut en gång, ur föreningen av sina cirklar, så att överlappande bitar blir en. Inte ett intervall längs den närmaste
 *  linjen som vägens bitar (KANDIDAT_BITAR_SQL): C:s gator förgrenar sig (körbanor, gafflar, rondeller), och i läsningen av provets
 *  linjer (halkvakt-kuvos F79) tog intervallet bara median 68 % av gatan inom 550 m, under hälften för 1 402 av 3 219 gator. För B:s
 *  element och C:s rutter tog det lika mycket som cirkeln (median 1,00). En punkt utan element, utan linje eller mer än 300 m från den
 *  får ingen bit. Ut: en rad per grupp, med de ritade punkternas ordningsnummer i `ritade` (1 = första punkten i $1), så att resten
 *  kan ritas som prickar. Exporterad för integrationsprovet. */
export const STAD_BITAR_SQL = `
        WITH p AS (SELECT * FROM unnest($1::text[], $2::float8[], $3::float8[]) WITH ORDINALITY AS p(seg, lon, lat, i)),
        sp AS (
          SELECT p.seg, p.i, s.element_id, ST_Transform(ST_SetSRID(ST_MakePoint(p.lon, p.lat), 4326), 3006) AS pt
          FROM p CROSS JOIN LATERAL (
            SELECT s.element_id, s.geom FROM stadspunkt s WHERE s.grupp = p.seg
            ORDER BY s.geom <-> ST_SetSRID(ST_MakePoint(p.lon, p.lat), 4326) LIMIT 1) s
          WHERE s.element_id IS NOT NULL
            AND ST_DWithin(ST_Transform(s.geom, 3006), ST_Transform(ST_SetSRID(ST_MakePoint(p.lon, p.lat), 4326), 3006), 5)),
        narm AS (
          SELECT sp.seg, sp.i, sp.element_id, sp.pt, ST_Transform(ST_Force2D(g.geom), 3006) AS linje
          FROM sp JOIN stadsgata g ON g.element_id = sp.element_id
          WHERE ST_DWithin(ST_Transform(g.geom, 3006), sp.pt, 300)),
        bit AS (
          SELECT seg, count(*)::int AS punkter,
                 ST_CollectionExtract(ST_Intersection((array_agg(linje))[1],
                   ST_Union(ST_Buffer(pt, CASE left(seg, 1) WHEN 'B' THEN ${STAD_HALV_M.B} ELSE ${STAD_HALV_M.C} END, 16))), 2) AS g
          FROM narm GROUP BY seg, element_id)
        -- ST_Collect av MultiLineStrings blir en GeometryCollection, som ST_LineMerge lämnar orörd (CI 44843465306): linjerna plockas ut
        -- ur samlingen först.
        SELECT seg, sum(punkter)::int AS punkter, round((sum(ST_Length(g)) / 1000)::numeric, 2) AS km,
               (SELECT array_agg(n.i ORDER BY n.i) FROM narm n WHERE n.seg = bit.seg) AS ritade,
               ST_AsGeoJSON(ST_Transform(ST_SimplifyPreserveTopology(ST_LineMerge(ST_CollectionExtract(ST_Collect(g), 2)), 2), 4326), 5)::json AS g
        FROM bit GROUP BY seg ORDER BY seg`;

/** Kandidatens bitar av vägen (DECISIONS #579): $1 sträckor, $2 lon, $3 lat — en rad per punkt. Exporterad för integrationsprovet. */
export const KANDIDAT_BITAR_SQL = `
        WITH p AS (SELECT * FROM unnest($1::text[], $2::float8[], $3::float8[]) AS p(seg, lon, lat)),
        del AS (
          SELECT p.seg, p.lon, p.lat, d.path AS del, ST_Transform(d.geom, 3006) AS linje,
                 ST_Transform(ST_SetSRID(ST_MakePoint(p.lon, p.lat), 4326), 3006) AS pt
          FROM p JOIN road_conditions rc ON rc.segment_id = p.seg AND NOT rc.deleted AND rc.geom IS NOT NULL
          CROSS JOIN LATERAL ST_Dump(ST_LineMerge(ST_Force2D(rc.geom))) d),
        narm AS (
          SELECT DISTINCT ON (seg, lon, lat) seg, del, linje, pt FROM del
          WHERE ST_DWithin(linje, pt, 300) AND ST_Length(linje) > 0
          ORDER BY seg, lon, lat, ST_Distance(linje, pt)),
        -- Varje punkt blir ett intervall [a, b] längs sin linje (andelar), 1 000 m åt vardera hållet. Intervallen slås ihop där de
        -- överlappar (luckor och öar) och skärs ut EN gång per ö — ST_Union på bitarna kände inte igen överlappet när linjerna
        -- skilde sig på sista decimalen, och två punkter 1 km isär blev 4 km i stället för 3 (CI 38860931214, #579).
        iv AS (
          SELECT seg, del, linje, greatest(0, f - 1000 / ST_Length(linje)) AS a, least(1, f + 1000 / ST_Length(linje)) AS b
          FROM narm, LATERAL (SELECT ST_LineLocatePoint(linje, pt) AS f) x),
        ny AS (
          SELECT *, CASE WHEN a <= max(b) OVER (PARTITION BY seg, del ORDER BY a, b ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)
                         THEN 0 ELSE 1 END AS borjar
          FROM iv),
        oar AS (SELECT *, sum(borjar) OVER (PARTITION BY seg, del ORDER BY a, b) AS o FROM ny),
        bit AS (
          SELECT seg, count(*)::int AS punkter, ST_LineSubstring((array_agg(linje))[1], min(a), max(b)) AS g
          FROM oar GROUP BY seg, del, o)
        SELECT seg, sum(punkter)::int AS punkter, round((sum(ST_Length(g)) / 1000)::numeric, 1) AS km,
               ST_AsGeoJSON(ST_Transform(ST_SimplifyPreserveTopology(ST_LineMerge(ST_Collect(g)), 20), 4326), 5)::json AS g
        FROM bit GROUP BY seg ORDER BY seg`;

/** `appVader` = lägesfilens väderpunkter (de som klarar appens vakter). Med den skrivs länssidorna (#458); utan den hoppas de över.
 *  `appKandidat` = lägesfilens nyckel `kandidat` (#576), eller undefined när brytaren är av (#578) — kartan visar aldrig något annat
 *  än appen får. */
export async function buildMapData(q: Q, opts: {
  trvKey?: string; fetchFn?: typeof fetch; now?: Date; appVader?: { id: string; yta: number | null; fukt: boolean; lon?: number; lat?: number }[];
  appKandidat?: { id: string; tid: string; punkter: [number, number][] }[];
} = {}) {
  const now = opts.now ?? new Date();
  const notes: string[] = [];
  const files: Record<string, string> = {};
  const put = (name: string, obj: unknown) => { files[name] = JSON.stringify(obj); };

  const vaglag = await q(`
    SELECT segment_id, condition_code, condition_text, condition_info, road_number, location_text, modified_time, county_nos[1] AS lan,
           ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom, 0.001))::json AS g
    FROM road_conditions WHERE NOT deleted AND geom IS NOT NULL`);
  put("vaglag.geojson", featureCollection(vaglag.map((r) => ({
    type: "Feature", geometry: r.g,
    // segment_id (issue #4): halvtimmescommits i kartrepot = gratis tidsserie för segment-
    // stabilitet inför marsdomen. plats = LocationText (kort #48), fylls i takt med omklassningar.
    properties: { segment_id: r.segment_id, code: numOrNull(r.condition_code), text: r.condition_text,
                  info: r.condition_info, road: r.road_number, plats: r.location_text,
                  updated: r.modified_time, lan: numOrNull(r.lan) } }))));

  // Sverige (Trafikverket, CC0) + Finland (Fintraffic, CC BY 4.0, attribution på kartsidan)
  // + Danmark (#34/#44/#45). Kartan visar ALLA stationer, även de givarvakten (#75) döljer
  // för appen — kartan är ett lager att titta på, inte en röst som larmar.
  const vader = await q(`
    SELECT 'SE' AS land, station_id, name, sample_time, surface_temp_c, air_temp_c, precipitation, rain, snow,
           ST_AsGeoJSON(geom)::json AS g
    FROM weather_latest
    UNION ALL
    SELECT 'FI', station_id, name, sample_time, surface_temp_c, air_temp_c, precipitation, rain, snow,
           ST_AsGeoJSON(geom)::json
    FROM fi.weather_latest WHERE surface_temp_c IS NOT NULL
    UNION ALL
    SELECT 'DK', station_id, name, sample_time, surface_temp_c, air_temp_c, precipitation, rain, snow,
           ST_AsGeoJSON(geom)::json
    FROM dk.weather_latest WHERE surface_temp_c IS NOT NULL`);
  put("vader.geojson", featureCollection(vader.map((r) => ({
    type: "Feature", geometry: r.g,
    properties: { land: r.land, name: r.name, t: r.sample_time,
                  yta: numOrNull(r.surface_temp_c), luft: numOrNull(r.air_temp_c),
                  nbd: r.precipitation, sno: r.snow } }))));

  // Danmarks avvikelser publiceras inte (Bengt 16/10, DECISIONS #587, kort #352): de kommer ur Vejdirektoratets odokumenterade
  // trafikkort-flöde, vars licens är okänd. dk.deviations fylls som förut för skuggarkivet (ingest/dk.ts).
  const olyckor = await q(`
    SELECT 'SE' AS land, deviation_id, message_type, message, severity_text, road_number, start_time,
           ST_AsGeoJSON(COALESCE(geom, ST_Centroid(line_geom)))::json AS g, county_nos[1] AS lan
    FROM deviations
    WHERE NOT deleted AND (geom IS NOT NULL OR line_geom IS NOT NULL)
      AND (end_time IS NULL OR end_time > now())
      AND message_type_value = 'Accident'   -- #318: djuren ligger i samma tabell sedan 22/9
    UNION ALL
    SELECT 'FI', deviation_id, message_type, message, severity_text, road_number, start_time,
           ST_AsGeoJSON(geom)::json, NULL::int
    FROM fi.deviations
    WHERE NOT deleted AND geom IS NOT NULL AND (end_time IS NULL OR end_time > now())
      AND message_type_value = 'Accident'`);
  put("olyckor.geojson", featureCollection(olyckor.map((r) => ({
    type: "Feature", geometry: r.g,
    properties: { land: r.land, typ: r.message_type, msg: r.message, allvar: r.severity_text,
                  road: r.road_number, start: r.start_time } }))));

  const kameror = await q(`
    SELECT camera_id, name, road_number, bearing, ST_AsGeoJSON(geom)::json AS g
    FROM cameras WHERE NOT deleted`);
  put("kameror.geojson", featureCollection(kameror.map((r) => ({
    type: "Feature", geometry: r.g,
    properties: { name: r.name, road: r.road_number, bearing: numOrNull(r.bearing) } }))));

  // Väglagskamerornas koordinater (byggplan v3 punkt 1.5, kort #38b(2)): ankarfil för
  // ankarklippningen, samma Camera-fråga som skuggmotorn. Fail-soft: kamerorna ändras
  // sällan, så vid TRV-fel skrivs filen inte och den förra ligger kvar på CDN — men
  // det LOGGAS med API:ets svarskropp (läxan i CLAUDE.md: "TRV 400" utan kropp kostade
  // ett diagnosvarv), och meta.json bär frånvaron så healthcheck kan se den.
  let kamerorVaglag: number | null = null;
  if (!opts.trvKey) notes.push("kameror-vaglag HOPPAS ÖVER: TRAFIKVERKET_API_KEY saknas");
  else {
    try {
      const body = `<REQUEST><LOGIN authenticationkey="${opts.trvKey}"/><QUERY objecttype="Camera" schemaversion="1" limit="2500"><FILTER><EQ name="Type" value="Väglagskamera"/></FILTER><INCLUDE>Id</INCLUDE><INCLUDE>Name</INCLUDE><INCLUDE>PhotoUrl</INCLUDE><INCLUDE>Direction</INCLUDE><INCLUDE>Geometry.WGS84</INCLUDE></QUERY></REQUEST>`;
      const r = await (opts.fetchFn ?? fetch)("https://api.trafikinfo.trafikverket.se/v2/data.json", {
        method: "POST", headers: { "Content-Type": "text/xml" }, body });
      if (!r.ok) throw new Error(`TRV ${r.status}: ${(await r.text()).slice(0, 300)}`);
      const rows = (await r.json())?.RESPONSE?.RESULT?.[0]?.Camera ?? [];
      const feats = rows.flatMap((c: any) => {
        const m = /POINT \(([\d.]+) ([\d.]+)\)/.exec(c?.Geometry?.WGS84 ?? "");
        return m ? [{ type: "Feature",
          geometry: { type: "Point", coordinates: [+m[1], +m[2]] },
          properties: { id: String(c.Id), name: c.Name ?? null, photo: c.PhotoUrl ?? null,
                        dir: c.Direction ?? null } }] : [];
      });
      if (feats.length < 500) throw new Error(`bara ${feats.length} väglagskameror — trasigt svar?`);
      put("kameror-vaglag.geojson", { ...featureCollection(feats), generated_at: now.toISOString() });
      kamerorVaglag = feats.length;
    } catch (e) { notes.push(`kameror-vaglag HOPPAS ÖVER (förra filen kvar på CDN): ${String((e as Error).message)}`); }
  }

  // KANDIDATEN — BITAR AV VÄGEN (NIVA2-LIVE steg 9, DECISIONS #579; Bengt 16/10: "bygg bitar av vägen"). Varje varnande punkt får
  // vägen en kilometer åt vardera hållet längs sin sträckas linje, och bitarna slås ihop per sträcka — ungefär det punkterna står för
  // (de ligger cirka 2 km isär), aldrig hela sträckan: i morse 16/10 hade 807 km sträcka 232 km varnande väg. Metrarna räknas i
  // SWEREF 99 TM (3006), inte i grader, så att en bit blir 2 km oavsett vägens riktning. En punkt mer än 300 m från sin sträckas linje
  // ritas inte (räknas som utanför). Brytaren av ⇒ appKandidat saknas ⇒ tom fil och meta.kandidat.pa = false. Fail-soft med not.
  // STORSTÄDERNAS PUNKTER (DECISIONS #804, #928, #935; Bengt 21/11: "Bygg linjer"): en grupp (sql/089, B- eller C-) har ingen sträcka i
  // Trafikverkets väglag, så stadspunkterna går till en egen fråga (STAD_BITAR_SQL) och får en bit längs vägen eller gatan de ligger på
  // (stadsgata, sql/135). En stadspunkt utan linje, eller mer än 300 m från den, ritas som prick där den står (#928), och alla ritas som
  // prickar när frågan faller. meta: stad = stadspunkterna, stad_bitar = de som fick en bit, stad_prickar = de som ritas som prick.
  const kandidatMeta = { pa: opts.appKandidat !== undefined, strackor: 0, punkter: 0, ritade: 0, km: 0, stad: 0, stad_bitar: 0, stad_prickar: 0,
    tid: null as string | null };
  const alla = (opts.appKandidat ?? []).flatMap((k) => k.punkter.map(([lon, lat]) => ({ seg: k.id, lon, lat })));
  const stad = alla.filter((x) => STADSGRUPP.test(x.seg));
  const kp = alla.filter((x) => !STADSGRUPP.test(x.seg));
  let kandidatFeatures: unknown[] = [];
  kandidatMeta.strackor = opts.appKandidat?.length ?? 0;
  kandidatMeta.punkter = alla.length;
  kandidatMeta.stad = stad.length;
  kandidatMeta.tid = opts.appKandidat?.[0]?.tid ?? null;
  let stadBitar: unknown[] = [], prickar = stad, stadKm = 0;
  if (stad.length) {
    try {
      const bitar = await q(STAD_BITAR_SQL, [stad.map((x) => x.seg), stad.map((x) => x.lon), stad.map((x) => x.lat)]);
      const ritad = new Set(bitar.flatMap((r) => ((r.ritade ?? []) as unknown[]).map(Number)));
      stadBitar = bitar.map((r) => ({ type: "Feature", geometry: r.g,
        properties: { segment_id: r.seg, stad: true, punkter: Number(r.punkter), km: Number(r.km), tid: kandidatMeta.tid } }));
      prickar = stad.filter((_, i) => !ritad.has(i + 1));
      stadKm = bitar.reduce((n, r) => n + Number(r.km), 0);
      if (prickar.length) notes.push(`kandidat: ${prickar.length} av ${stad.length} stadspunkter ritas som prickar (utan linje, eller mer än 300 m från den)`);
    } catch (e) {
      notes.push(`kandidat: stadens bitar ej läsbara (${String((e as Error).message).slice(0, 80)}) — stadspunkterna ritas som prickar`);
    }
  }
  const stadFeatures = [...stadBitar, ...prickar.map((x) => ({ type: "Feature", geometry: { type: "Point", coordinates: [x.lon, x.lat] },
    properties: { segment_id: x.seg, stad: true, tid: kandidatMeta.tid } }))];
  kandidatMeta.stad_bitar = stad.length - prickar.length;
  kandidatMeta.stad_prickar = prickar.length;
  kandidatMeta.ritade = stad.length;
  kandidatMeta.km = Math.round(stadKm * 10) / 10;
  if (kp.length) {
    try {
      const bitar = await q(KANDIDAT_BITAR_SQL,
        [kp.map((x) => x.seg), kp.map((x) => x.lon), kp.map((x) => x.lat)]);
      kandidatFeatures = bitar.map((r) => ({ type: "Feature", geometry: r.g,
        properties: { segment_id: r.seg, punkter: Number(r.punkter), km: Number(r.km), tid: kandidatMeta.tid } }));
      kandidatMeta.ritade += bitar.reduce((n, r) => n + Number(r.punkter), 0);
      kandidatMeta.km = Math.round((stadKm + bitar.reduce((n, r) => n + Number(r.km), 0)) * 10) / 10;
      if (kandidatMeta.ritade < kandidatMeta.punkter) {
        notes.push(`kandidat: ${kandidatMeta.punkter - kandidatMeta.ritade} av ${kandidatMeta.punkter} punkter ritas inte (mer än 300 m från sin sträckas linje)`);
      }
    } catch (e) {
      notes.push(`kandidat: bitarna ej läsbara (${String((e as Error).message).slice(0, 80)}) — kartlagret blir tomt`);
    }
  }
  put("kandidat.geojson", featureCollection([...kandidatFeatures, ...stadFeatures]));

  // Vilt: BARA länsstatistik (polisens GPS = länscentrum, DECISIONS #13 — inga låtsaspunkter).
  const vilt = await q(`
    SELECT count(*) FILTER (WHERE datetime > now() - interval '24 hours') AS dygn,
           count(*) FILTER (WHERE datetime > now() - interval '7 days') AS vecka,
           (SELECT species FROM polisen_events
            WHERE datetime > now() - interval '7 days' AND species IS NOT NULL
            GROUP BY species ORDER BY count(*) DESC LIMIT 1) AS vanligast
    FROM polisen_events`);
  // Havet bort FÖRE gränsen på tre (H2 1/12): med LIMIT 3 i frågan fyllde tre "Medelvind till havs" meta.json, och vägvarningen
  // nådde aldrig halkvakt-larm, MCP eller webben, som alla sållar bort havet först efteråt.
  const smhiW = (await q(`
    SELECT event_sv, level_sv, level_code, area_name
    FROM smhi_warnings
    WHERE event_code ~* 'SNOW|ICE|ICING|COLD|WIND'
    ORDER BY array_position(ARRAY['RED','ORANGE','YELLOW','MESSAGE'], level_code)`)).filter((r) => !tillHavs(r)).slice(0, 3);
  // Väntelistans storlek — socialt bevis på startsidan (visas från 25+).
  const wl = await q(`SELECT count(*)::int AS n FROM waitlist`);

  // Rikstalen räknar bara Sverige (Bengt 14/11, DECISIONS #865): kartan visar dem under "Sveriges väglag just nu". Finlands och
  // Danmarks stationer och Finlands olyckor ritas på kartan men räknas inte här (14/11 09.31 UTC+1: 933 kalla stationer i filen, varav 259 finska).
  const seVader = vader.filter((r) => r.land === "SE");
  const stats = {
    generated_at: now.toISOString(),
    vaglag_total: vaglag.length,
    vaglag_ej_normalt: vaglag.filter((r) => Number(r.condition_code) > 1).length,
    stationer: seVader.length,
    kalla_stationer: seVader.filter((r) => r.surface_temp_c !== null && Number(r.surface_temp_c) <= 0).length,
    olyckor: olyckor.filter((r) => r.land === "SE").length,
    kameror: kameror.length,
    kameror_vaglag: kamerorVaglag,
    vilt_dygn: Number(vilt[0]?.dygn ?? 0),
    vilt_vecka: Number(vilt[0]?.vecka ?? 0),
    vilt_vanligast: vilt[0]?.vanligast ?? null,
    smhi_vinter: smhiW.map((r) => ({ event: r.event_sv, niva: r.level_sv, niva_kod: r.level_code, omrade: r.area_name })),
    waitlist_count: Number(wl[0]?.n ?? 0),
    // Kandidaten (#579): pa = brytaren, punkter i lägesfilen, ritade = de som syns (en bit, eller för en stadspunkt en prick), km = bitarnas
    // längd (vägens och stadens), stad = stadspunkterna, stad_bitar och stad_prickar = hur de ritades (#935).
    kandidat: kandidatMeta,
  };
  put("meta.json", stats);

  // Länssidorna (kort #281, DECISIONS #458). Stationerna saknar länskod i arkivet: varje station får länet för den närmaste
  // väglagssträckan inom 20 km. Bara de stationer appen själv talar om (appVader) räknas — en trasig givare blir aldrig
  // "minusgrader i länet".
  let sidor: Record<string, string> | null = null;
  let start: Record<string, string> | null = null, kartaText: Record<string, string> | null = null;
  if (opts.appVader) {
    const stLan = await q(STATION_LAN_SQL);
    const lanFor = new Map(stLan.map((r) => [String(r.station_id), { name: String(r.name), lan: Number(r.lan), vag: r.vag ?? null }]));
    // Appens stationer bär bara vägbana på 3 °C eller kallare (snapshotens förfilter), så sidorna räknade "stationerna inom 30 km"
    // bland de kalla och sa en natt med plusgrader att Malmös närmaste station låg 110 km bort (9/11, DECISIONS #826). De varmare
    // stationerna läggs till här med samma givarvakt, radvakt och karantän; en station över 3 °C kan aldrig ge minusgrader i länet.
    const varma = await q(`
      SELECT station_id, surface_temp_c, rain, snow, ST_X(geom) AS lon, ST_Y(geom) AS lat FROM weather_latest w
      WHERE ${WX_SANE} AND surface_temp_c > 3 AND station_id NOT IN (
        SELECT station_id FROM weather_observations WHERE sample_time > now() - interval '${KARANTAN_DYGN} days'
          AND air_temp_c IS NOT NULL AND surface_temp_c < air_temp_c - 12 GROUP BY station_id HAVING count(*) >= ${KARANTAN_BROTT})`);
    const appIds = new Set(opts.appVader.map((w) => w.id));
    const alla = [...opts.appVader, ...varma.filter((r) => !appIds.has(String(r.station_id))).map((r) => ({ id: String(r.station_id),
      yta: Number(r.surface_temp_c), fukt: Boolean(r.rain || r.snow), lon: Number(r.lon), lat: Number(r.lat) }))];
    const stationer: LanStation[] = alla.flatMap((w) => {
      const s = lanFor.get(w.id);
      return s && w.yta !== null ? [{ name: s.name, yta: w.yta, fukt: w.fukt, lan: s.lan, vag: s.vag, lon: w.lon, lat: w.lat }] : [];
    });
    // SMHI:s alla gällande varningar (1/11): varningssidan och raden på läns-, orts- och vägsidorna väljer själva vägvarningarna
    // (vagvarningar i lanssidor.ts), så att regeln bor på ett ställe och går att pröva.
    const smhi = await q(`SELECT event_sv, level_sv, level_code, description_sv, area_name, affected_areas, approx_start, approx_end FROM smhi_warnings`);
    // Tiden och Trafikverkets fält (DECISIONS #897, kort #668 steg R3), i en egen fråga: faller den skrivs sidorna och rutans filer
    // ändå, utan fälten, och noten säger varför. Rutan visar då raden Halka som förut.
    const iso = (t: unknown) => (t ? new Date(t as string).toISOString() : null);
    const tidFalt = new Map<string, Partial<LanSegment>>();
    let tid = false;
    try {
      for (const r of await q(VAGLAG_TID_SQL)) tidFalt.set(String(r.segment_id), {
        sedan: iso(r.hal_sedan), sedanKand: r.sedan_kand === true, ny: r.ny === true, nySedan: iso(r.ny_sedan),
        varning: (r.trv_varning ?? []) as string[], orsak: (r.trv_orsak ?? []) as string[], atgard: (r.trv_atgard ?? []) as string[] });
      tid = true;
    } catch (e) { notes.push(`väglagets tid och fält: ej läsbara (${String((e as Error).message).slice(0, 100)}) — rutans filer skrivs utan dem`); }
    const lsVaglag: LanSegment[] = vaglag.map((r) => ({ ...tidFalt.get(String(r.segment_id)),
      code: numOrNull(r.condition_code), text: r.condition_text ?? null, info: (r.condition_info ?? []) as string[],
      road: r.road_number ?? null, plats: r.location_text ?? null, lan: numOrNull(r.lan),
      // Linjen (9/11): ortssidorna väljer avsnitten nära en kommun vars namn inget avsnitt bär.
      linje: r.g?.type === "LineString" ? [r.g.coordinates] : r.g?.type === "MultiLineString" ? r.g.coordinates : undefined }));
    // Stråkvakten (DECISIONS #1036): en not per stråkdel som saknas i dagens väglag; vakthunden larmar när den står två kartrundor.
    // Sist kvittot att kontrollen kördes (4/12); vakthunden larmar när kvittot saknas två kartrundor i rad.
    notes.push(...lsStrakSaknas(lsVaglag));
    sidor = byggLanssidor({
      smhi: smhi as unknown as SmhiRad[], tid,
      vaglag: lsVaglag,
      stationer,
      olyckor: olyckor.filter((r) => r.land === "SE").map((r) => ({ road: r.road_number ?? null, start: r.start_time ? new Date(r.start_time).toISOString() : null,
        allvar: r.severity_text ?? null, lan: numOrNull(r.lan) })),
      now,
    });
    // Startsidans och kartans tal i HTML (6/11, DECISIONS #807): samma rader som lagren ovan och lan.json ur sidorna, räknade som
    // sidornas egna skript räknar dem. publicera skriver in dem i index.html och karta.html i kartrepot.
    const vaglagTal = vaglag.map((r) => ({ code: numOrNull(r.condition_code), info: (r.condition_info ?? []) as string[] }));
    start = lsStartsida({
      vader: vader.map((r) => ({ land: String(r.land), name: String(r.name ?? ""), yta: numOrNull(r.surface_temp_c), luft: numOrNull(r.air_temp_c) })),
      vaglag: vaglagTal, ...(JSON.parse(sidor["data/lan.json"]) as Pick<StartTal, "lan" | "vag" | "stader">), now,
    });
    kartaText = lsKartsida({ vaglag: vaglagTal, now });
  }
  return { files, stats, notes, sidor, start, kartaText };
}


// ═══ data/bridges.geojson (2476 broar, #38) ═══
const BRIDGES: Bridge[] = [{"id":"3992923","lon":13.1454826,"lat":58.491731,"road":"44"},{"id":"4007793","lon":12.2981904,"lat":58.3347469,"road":"E45"},{"id":"4007817","lon":12.6282081,"lat":58.3427338,"road":"44"},{"id":"4010205","lon":11.8194453,"lat":58.3510683,"road":"44"},{"id":"4025557","lon":13.4982652,"lat":58.1577372,"road":"47"},{"id":"4038626","lon":11.8844102,"lat":58.0610992,"road":"E6"},{"id":"4040629","lon":11.9998515,"lat":57.6897949,"road":"40"},{"id":"4137176","lon":13.8736353,"lat":58.3941845,"road":"26"},{"id":"4215436","lon":18.0418505,"lat":59.3830607,"road":"E18"},{"id":"4215438","lon":18.0410329,"lat":59.3821119,"road":"E18"},{"id":"4256375","lon":14.0719023,"lat":57.1652285,"road":"E4"},{"id":"4265633","lon":12.9386055,"lat":57.7267509,"road":"42"},{"id":"4270277","lon":12.2611756,"lat":58.3385431,"road":"44"},{"id":"4270279","lon":12.2644999,"lat":58.3385117,"road":"44"},{"id":"4270280","lon":12.2647276,"lat":58.3392064,"road":"E45"},{"id":"4276983","lon":12.2701787,"lat":58.4708561,"road":"E45"},{"id":"4296896","lon":16.9846114,"lat":58.7573129,"road":"E4"},{"id":"4303422","lon":11.9015601,"lat":57.6911561,"road":"E6"},{"id":"4303600","lon":12.2616603,"lat":58.3463798,"road":"E45"},{"id":"4303602","lon":12.2598905,"lat":58.3513483,"road":"E45"},{"id":"4320071","lon":17.8254088,"lat":59.7344042,"road":"E4"},{"id":"4330874","lon":11.9047413,"lat":57.6851508,"road":"E6"},{"id":"4332832","lon":13.9946569,"lat":56.9390143,"road":"E4"},{"id":"4339849","lon":16.1122698,"lat":58.5803242,"road":"E22"},{"id":"4343957","lon":13.4372893,"lat":58.3761195,"road":"E20"},{"id":"4343958","lon":13.4603415,"lat":58.3844211,"road":"E20"},{"id":"4343961","lon":13.463644,"lat":58.3921796,"road":"E20"},{"id":"4343962","lon":13.413284,"lat":58.3752837,"road":"E20"},{"id":"4350249","lon":11.9324337,"lat":57.6458983,"road":"158"},{"id":"4361564","lon":11.2493359,"lat":59.0775753,"road":"E6"},{"id":"4361949","lon":15.1316883,"lat":57.2828862,"road":"28"},{"id":"4362433","lon":15.840303,"lat":57.6660656,"road":"23"},{"id":"4362909","lon":14.220545,"lat":57.778295,"road":null},{"id":"4362910","lon":14.2216556,"lat":57.7785994,"road":"40"},{"id":"4363073","lon":14.9555776,"lat":57.6574293,"road":"32"},{"id":"4363196","lon":15.1497901,"lat":57.6405004,"road":"40"},{"id":"4363326","lon":16.3296048,"lat":57.7079472,"road":"40"},{"id":"4363416","lon":16.5575788,"lat":57.7636809,"road":"E22"},{"id":"4370335","lon":16.163247,"lat":58.6444145,"road":"55"},{"id":"4384899","lon":16.1597081,"lat":58.6174343,"road":null},{"id":"4388728","lon":15.2286542,"lat":59.2955854,"road":"E18"},{"id":"4400427","lon":12.7802935,"lat":56.0869759,"road":"E4"},{"id":"4423411","lon":13.5333546,"lat":59.3837821,"road":"236"},{"id":"4423413","lon":13.5331928,"lat":59.3858097,"road":"236"},{"id":"4423415","lon":13.5322153,"lat":59.3886268,"road":"236"},{"id":"4462692","lon":13.3970027,"lat":55.782188,"road":"E22"},{"id":"4464149","lon":14.0064723,"lat":56.290439,"road":"23"},{"id":"4475048","lon":13.8165182,"lat":58.6751062,"road":"26"},{"id":"4491212","lon":16.18954,"lat":58.9992051,"road":"52"},{"id":"4491633","lon":16.5218301,"lat":59.0409013,"road":"55"},{"id":"4520744","lon":18.0032758,"lat":59.325338,"road":"E4"},{"id":"4520745","lon":17.9990434,"lat":59.3233893,"road":"E4"},{"id":"4520746","lon":18.0061839,"lat":59.3266198,"road":"E4"},{"id":"4540813","lon":13.8550528,"lat":58.3680823,"road":"26"},{"id":"4540815","lon":13.8096923,"lat":58.3105443,"road":"26"},{"id":"4550756","lon":11.9538374,"lat":57.6003102,"road":"158"},{"id":"4568559","lon":17.5959682,"lat":59.8674677,"road":"55"},{"id":"4568680","lon":19.4626586,"lat":63.5778587,"road":"E4"},{"id":"4582091","lon":13.5096653,"lat":59.3674707,"road":"236"},{"id":"4588830","lon":16.3867964,"lat":57.8898669,"road":"E22"},{"id":"4590389","lon":11.8428058,"lat":58.3263664,"road":"E6"},{"id":"4590391","lon":11.8529536,"lat":58.3208508,"road":"E6"},{"id":"4590483","lon":15.9491484,"lat":58.4895686,"road":"E4"},{"id":"4631776","lon":18.6895536,"lat":59.741838,"road":"E18"},{"id":"4724459","lon":14.1000497,"lat":57.8287785,"road":"26"},{"id":"4725546","lon":12.9925394,"lat":59.2592537,"road":"E45"},{"id":"4732346","lon":17.6313185,"lat":59.5311209,"road":"E18"},{"id":"4773068","lon":11.903932,"lat":57.6869688,"road":"E6"},{"id":"4780162","lon":11.2713583,"lat":59.0965631,"road":"O 1040"},{"id":"4802609","lon":18.0654641,"lat":59.3245771,"road":"E4"},{"id":"4817722","lon":11.2522329,"lat":59.0910218,"road":"E6"},{"id":"4817723","lon":11.2513756,"lat":59.0954743,"road":"E6"},{"id":"4822011","lon":11.5812822,"lat":58.4893294,"road":"E6"},{"id":"4830965","lon":18.0603999,"lat":59.3281867,"road":"E4"},{"id":"4865151","lon":11.970798,"lat":57.8670939,"road":"E6"},{"id":"4865153","lon":11.9730893,"lat":57.8650111,"road":"E6"},{"id":"4891857","lon":17.7550619,"lat":59.8151766,"road":"E4"},{"id":"4892222","lon":17.9622289,"lat":59.7499148,"road":"77"},{"id":"4893319","lon":15.6640837,"lat":59.8805342,"road":"68"},{"id":"4904076","lon":11.6708956,"lat":58.9348906,"road":"884"},{"id":"4923344","lon":11.4744744,"lat":58.5649663,"road":"E6"},{"id":"4943173","lon":21.7312357,"lat":65.7966111,"road":"97"},{"id":"4947045","lon":16.9906433,"lat":58.7637949,"road":"E4"},{"id":"4957295","lon":14.5699287,"lat":61.0094825,"road":"E45"},{"id":"4957297","lon":14.5407387,"lat":61.0116684,"road":"70"},{"id":"4968456","lon":15.5960484,"lat":56.2114298,"road":"E22"},{"id":"4969756","lon":15.221449,"lat":59.63741,"road":"68"},{"id":"4969989","lon":15.1414988,"lat":59.74666,"road":"50"},{"id":"4971091","lon":14.2806235,"lat":59.5379233,"road":"26"},{"id":"4971096","lon":14.2564206,"lat":59.501468,"road":"26"},{"id":"4971762","lon":15.6415879,"lat":56.2061261,"road":"E22"},{"id":"4972957","lon":14.0968072,"lat":58.9892115,"road":"26"},{"id":"5007612","lon":14.8456667,"lat":56.1878895,"road":"E22"},{"id":"5007613","lon":14.8475713,"lat":56.1882869,"road":"E22"},{"id":"5051897","lon":13.0195582,"lat":58.2785598,"road":"47"},{"id":"5051903","lon":13.0692586,"lat":58.2565529,"road":"47"},{"id":"5108691","lon":17.6417868,"lat":59.1819118,"road":"E4"},{"id":"5113091","lon":17.3326643,"lat":59.0339965,"road":"57"},{"id":"5115937","lon":17.6335654,"lat":59.1763447,"road":"E20"},{"id":"5148674","lon":17.8710199,"lat":59.2004321,"road":"226"},{"id":"5155072","lon":12.6908416,"lat":58.3339012,"road":"47"},{"id":"5178978","lon":17.9951175,"lat":59.3334988,"road":"275"},{"id":"5184596","lon":18.567007,"lat":59.7321141,"road":"77"},{"id":"5187589","lon":15.1413061,"lat":59.2416922,"road":"E18"},{"id":"5191312","lon":17.6140809,"lat":59.1783459,"road":"E20"},{"id":"5191364","lon":17.0260198,"lat":59.0778399,"road":"57"},{"id":"5199387","lon":17.5977854,"lat":59.0862559,"road":"E4"},{"id":"5229491","lon":17.6431249,"lat":59.1774748,"road":"E4"},{"id":"5229578","lon":17.6387717,"lat":59.1765025,"road":"E20"},{"id":"5229754","lon":17.6424393,"lat":59.1831533,"road":"E4"},{"id":"5229777","lon":17.6430142,"lat":59.1855125,"road":"E4"},{"id":"5229992","lon":17.551923,"lat":59.0828611,"road":"57"},{"id":"5487004","lon":13.5601209,"lat":58.1320613,"road":"46"},{"id":"5575920","lon":13.8569071,"lat":57.9138442,"road":"26"},{"id":"5788349","lon":18.0683169,"lat":59.3209069,"road":"E4"},{"id":"5788351","lon":18.0674115,"lat":59.322153,"road":"E4"},{"id":"5835314","lon":13.5440493,"lat":57.3242936,"road":"27"},{"id":"6248517","lon":17.2414159,"lat":62.0106496,"road":"E4"},{"id":"6248518","lon":17.2660674,"lat":62.0607351,"road":"E4"},{"id":"7655489","lon":17.2571502,"lat":63.173698,"road":"90"},{"id":"7993295","lon":21.8475465,"lat":65.5488294,"road":"E4"},{"id":"8019494","lon":18.0184705,"lat":59.3043655,"road":"75"},{"id":"8035278","lon":14.740223,"lat":60.454907,"road":"66"},{"id":"8108305","lon":11.9995705,"lat":57.7307815,"road":"E45"},{"id":"8122943","lon":12.5381907,"lat":57.6648525,"road":"40"},{"id":"8134211","lon":12.5157669,"lat":56.931373,"road":"E6"},{"id":"8137642","lon":14.1624655,"lat":57.7587065,"road":"40"},{"id":"8417816","lon":15.1881343,"lat":57.0894939,"road":"23"},{"id":"8513540","lon":18.0574436,"lat":59.3288375,"road":"E4"},{"id":"9352488","lon":16.5229996,"lat":59.6218043,"road":"E18"},{"id":"9406003","lon":17.1383232,"lat":60.639297,"road":"E4"},{"id":"9406614","lon":17.1257773,"lat":60.6442723,"road":"E4"},{"id":"9416962","lon":17.093138,"lat":60.6714149,"road":"E4"},{"id":"9416967","lon":17.0943314,"lat":60.6709463,"road":"E4"},{"id":"9416984","lon":17.0900187,"lat":60.6748535,"road":"E4"},{"id":"9416995","lon":17.0869023,"lat":60.6826985,"road":"E4"},{"id":"9425656","lon":16.5159894,"lat":59.6190937,"road":"E18"},{"id":"9483243","lon":16.3480443,"lat":59.564863,"road":"56"},{"id":"9558770","lon":12.7985478,"lat":58.0423398,"road":"E20"},{"id":"9660513","lon":16.5479067,"lat":59.6242432,"road":null},{"id":"9923169","lon":20.0403893,"lat":65.0656492,"road":"95"},{"id":"10120137","lon":16.8021028,"lat":60.6316077,"road":"E16"},{"id":"10205422","lon":14.1151729,"lat":59.3248158,"road":"E18"},{"id":"10449336","lon":14.5665848,"lat":56.9218743,"road":"25"},{"id":"10453712","lon":17.3956706,"lat":60.4708505,"road":"E4"},{"id":"10527200","lon":17.4004925,"lat":60.6391247,"road":"76"},{"id":"10527202","lon":17.4497918,"lat":60.6028905,"road":"76"},{"id":"10598470","lon":12.0262081,"lat":57.6767098,"road":"40"},{"id":"10868281","lon":15.4639193,"lat":60.4856654,"road":"E16"},{"id":"10958440","lon":12.022829,"lat":57.6468069,"road":"E6"},{"id":"11972116","lon":17.4197602,"lat":59.0477793,"road":"57"},{"id":"12323089","lon":16.1993655,"lat":60.1476188,"road":"68"},{"id":"13856097","lon":14.1470461,"lat":64.4979489,"road":"342"},{"id":"13865741","lon":11.9903492,"lat":57.857401,"road":"E6"},{"id":"14191855","lon":16.9762761,"lat":61.0883674,"road":"E4"},{"id":"14359470","lon":17.5999841,"lat":59.8716962,"road":"55"},{"id":"14368492","lon":13.1267376,"lat":57.7866186,"road":"40"},{"id":"14368497","lon":13.1570574,"lat":57.7990363,"road":"40"},{"id":"14869710","lon":18.0776236,"lat":59.3036483,"road":"E4"},{"id":"14880001","lon":17.9877011,"lat":59.2424042,"road":"226"},{"id":"14923447","lon":12.0102543,"lat":57.7996617,"road":"E6"},{"id":"15093153","lon":17.7442194,"lat":59.4960821,"road":"E18"},{"id":"15111487","lon":14.5852208,"lat":57.1676346,"road":"30"},{"id":"15219595","lon":17.7488083,"lat":59.4921899,"road":"E18"},{"id":"15395289","lon":17.7944299,"lat":59.4773491,"road":"E18"},{"id":"15676996","lon":12.0151202,"lat":57.7881003,"road":"E6"},{"id":"15729153","lon":12.9520717,"lat":55.5513909,"road":"E20"},{"id":"15729157","lon":12.951573,"lat":55.5508633,"road":"E20"},{"id":"15878833","lon":14.8252347,"lat":56.9014231,"road":"25"},{"id":"16134063","lon":20.8893757,"lat":64.1301965,"road":"E4"},{"id":"16355090","lon":17.1110143,"lat":63.8030624,"road":"90"},{"id":"16885239","lon":18.014473,"lat":59.3059675,"road":"E4"},{"id":"16885256","lon":18.0191116,"lat":59.3030329,"road":"E4"},{"id":"16885391","lon":18.0049292,"lat":59.3128687,"road":"E4"},{"id":"17105363","lon":16.1547649,"lat":64.1066242,"road":"E45"},{"id":"17490373","lon":19.1286669,"lat":65.6150275,"road":"E45"},{"id":"18785241","lon":23.6835923,"lat":66.3794962,"road":"98"},{"id":"19826773","lon":13.8856963,"lat":58.4183101,"road":"26"},{"id":"19839160","lon":14.4635278,"lat":58.5029768,"road":"49"},{"id":"19839162","lon":14.2560099,"lat":58.4537482,"road":"49"},{"id":"19916210","lon":17.9165464,"lat":59.4741638,"road":"E4"},{"id":"20278673","lon":18.0619729,"lat":59.3271826,"road":"E4"},{"id":"20581096","lon":12.8804071,"lat":55.8655669,"road":"E6"},{"id":"20681753","lon":13.1794275,"lat":55.7197034,"road":"E6"},{"id":"20912072","lon":14.7196285,"lat":61.3187169,"road":"E45"},{"id":"22189853","lon":14.8419516,"lat":63.0689517,"road":"E45"},{"id":"22189862","lon":14.6774523,"lat":63.2028929,"road":"E45"},{"id":"22189865","lon":14.6902894,"lat":63.1802537,"road":null},{"id":"22189867","lon":14.6915489,"lat":63.1791484,"road":null},{"id":"22189893","lon":14.6372701,"lat":63.0005769,"road":"E45"},{"id":"22392963","lon":14.6562821,"lat":61.1499318,"road":"E45"},{"id":"22392965","lon":14.6571896,"lat":61.1487876,"road":"E45"},{"id":"22402129","lon":18.1018816,"lat":59.4446825,"road":"E18"},{"id":"22404081","lon":18.1219291,"lat":59.446433,"road":"E18"},{"id":"22407818","lon":14.3756107,"lat":62.0264768,"road":"E45"},{"id":"22407820","lon":14.4069858,"lat":62.0288239,"road":"E45"},{"id":"22408919","lon":14.2389575,"lat":60.5098859,"road":"26"},{"id":"22408925","lon":14.2372878,"lat":60.5113661,"road":"E16"},{"id":"22408929","lon":14.2385897,"lat":60.5120007,"road":"E16"},{"id":"22408932","lon":14.2233008,"lat":60.5220863,"road":"26"},{"id":"22415696","lon":18.1359289,"lat":59.4559402,"road":"264"},{"id":"22440526","lon":18.1644734,"lat":59.4971404,"road":"E18"},{"id":"22822596","lon":18.110546,"lat":59.3020563,"road":"75"},{"id":"22822972","lon":13.6578551,"lat":58.2284658,"road":"46"},{"id":"22823402","lon":13.2855637,"lat":58.3491805,"road":"E20"},{"id":"22951522","lon":14.6858136,"lat":57.6776519,"road":"31"},{"id":"23002292","lon":20.5288127,"lat":63.8935725,"road":"E4"},{"id":"23002299","lon":20.5437214,"lat":63.8958631,"road":"E4"},{"id":"23002302","lon":20.5536634,"lat":63.8968978,"road":"E4"},{"id":"23002482","lon":20.5643089,"lat":63.8990132,"road":"E4"},{"id":"23078696","lon":18.2922638,"lat":59.480524,"road":"276"},{"id":"23087445","lon":20.3077579,"lat":63.8018686,"road":"E4"},{"id":"23154384","lon":15.221984,"lat":58.3559949,"road":"E4"},{"id":"23156052","lon":15.082429,"lat":58.2466931,"road":"32"},{"id":"23164543","lon":14.1580723,"lat":57.7273543,"road":"E4"},{"id":"23165149","lon":14.2544403,"lat":57.7874318,"road":"E4"},{"id":"23165573","lon":14.2618696,"lat":57.7890039,"road":"E4"},{"id":"23170232","lon":15.8389302,"lat":57.6501178,"road":"23"},{"id":"23170234","lon":15.8376441,"lat":57.6511161,"road":"40"},{"id":"23176388","lon":15.6364408,"lat":56.2190228,"road":"28"},{"id":"23176551","lon":15.1112168,"lat":57.4195049,"road":"47"},{"id":"23188989","lon":17.5451674,"lat":59.0792883,"road":"57"},{"id":"23204850","lon":14.4752496,"lat":56.0627066,"road":"E22"},{"id":"23205096","lon":14.5659831,"lat":56.0651627,"road":"E22"},{"id":"23206009","lon":14.5284342,"lat":56.2591889,"road":"15"},{"id":"23207469","lon":15.550294,"lat":56.6276567,"road":"28"},{"id":"23220753","lon":15.6230501,"lat":58.4337151,"road":"E4"},{"id":"23221911","lon":15.6661805,"lat":58.2155291,"road":"23"},{"id":"23222675","lon":15.6522254,"lat":58.01964,"road":"23"},{"id":"23222807","lon":18.1143925,"lat":59.3621071,"road":"277"},{"id":"23223758","lon":15.6775039,"lat":58.168737,"road":"23"},{"id":"23224358","lon":15.664806,"lat":58.0546466,"road":"23"},{"id":"23239790","lon":15.1980068,"lat":59.2660145,"road":"E20"},{"id":"23239835","lon":15.1745122,"lat":59.2672127,"road":"E18"},{"id":"23239843","lon":15.2060574,"lat":59.2723254,"road":"E20"},{"id":"23240110","lon":15.1185557,"lat":59.1770221,"road":"E20"},{"id":"23240113","lon":15.1789516,"lat":59.1180559,"road":"52"},{"id":"23240131","lon":15.1320355,"lat":59.2145556,"road":"51"},{"id":"23240133","lon":15.1113816,"lat":59.1667192,"road":"E20"},{"id":"23240266","lon":15.9306404,"lat":59.4010581,"road":"E20"},{"id":"23240283","lon":15.8888859,"lat":59.3988682,"road":"E20"},{"id":"23240296","lon":16.0897714,"lat":59.4270216,"road":"250"},{"id":"23240392","lon":16.4645532,"lat":59.3934213,"road":"E20"},{"id":"23240395","lon":16.4655505,"lat":59.3931568,"road":"E20"},{"id":"23249184","lon":14.7466882,"lat":56.8852002,"road":"23"},{"id":"23249283","lon":14.5608847,"lat":56.9223676,"road":"25"},{"id":"23249375","lon":14.586186,"lat":56.7801021,"road":"23"},{"id":"23268870","lon":16.3400153,"lat":56.6823428,"road":"137"},{"id":"23268872","lon":16.3439142,"lat":56.682621,"road":"137"},{"id":"23278718","lon":16.1539725,"lat":58.5907653,"road":null},{"id":"23281732","lon":16.1513216,"lat":58.5875321,"road":null},{"id":"23281736","lon":16.1277244,"lat":58.5952454,"road":"E4"},{"id":"23283381","lon":16.21263,"lat":58.9960291,"road":"57"},{"id":"23284291","lon":15.2712898,"lat":58.5720286,"road":"34"},{"id":"23309114","lon":13.1983214,"lat":57.8088939,"road":"40"},{"id":"23315700","lon":12.917599,"lat":59.1357659,"road":"E45"},{"id":"23317603","lon":17.1043891,"lat":58.6683041,"road":"53"},{"id":"23318024","lon":13.0992437,"lat":55.6739192,"road":"E6"},{"id":"23319288","lon":17.3254907,"lat":58.9072107,"road":"E4"},{"id":"23319633","lon":16.2060664,"lat":58.6661655,"road":"E4"},{"id":"23329079","lon":14.1672167,"lat":63.3169022,"road":"E14"},{"id":"23330554","lon":13.1507996,"lat":55.7183753,"road":"E6"},{"id":"23333212","lon":14.8827773,"lat":63.3765216,"road":"E45"},{"id":"23333245","lon":14.867799,"lat":63.3148063,"road":"E45"},{"id":"23343205","lon":18.0342596,"lat":59.4096138,"road":"E18"},{"id":"23364295","lon":15.7308764,"lat":58.4470029,"road":"E4"},{"id":"23364482","lon":15.9297582,"lat":56.7405347,"road":"31"},{"id":"23364734","lon":15.0620153,"lat":59.1030787,"road":"E20"},{"id":"23364762","lon":15.1692722,"lat":59.2610943,"road":"E18"},{"id":"23401191","lon":14.6410659,"lat":63.2149062,"road":"E14"},{"id":"23401298","lon":13.0584182,"lat":55.6210403,"road":null},{"id":"23401609","lon":16.798429,"lat":64.4358132,"road":"E45"},{"id":"23427017","lon":18.1087022,"lat":59.3593625,"road":"277"},{"id":"23525998","lon":14.2791203,"lat":57.5148531,"road":"30"},{"id":"23575545","lon":18.1242846,"lat":59.2627478,"road":"229"},{"id":"23576859","lon":12.8594812,"lat":56.6723779,"road":"E6"},{"id":"23618726","lon":13.0487281,"lat":55.5743814,"road":null},{"id":"23624631","lon":12.9993535,"lat":56.502651,"road":"24"},{"id":"23625845","lon":14.5397658,"lat":57.1864261,"road":"30"},{"id":"23628679","lon":12.8988083,"lat":56.6739389,"road":"E6"},{"id":"23635835","lon":12.905191,"lat":56.6540856,"road":"E6"},{"id":"23635859","lon":12.9031005,"lat":56.6444707,"road":"E6"},{"id":"23731504","lon":18.1326555,"lat":59.1221504,"road":"73"},{"id":"23731513","lon":18.1244784,"lat":59.1072537,"road":"73"},{"id":"23731589","lon":18.1562886,"lat":59.1784943,"road":"73"},{"id":"23731613","lon":18.1398759,"lat":59.1932085,"road":"73"},{"id":"23738942","lon":14.1985382,"lat":57.6180918,"road":"30"},{"id":"23775309","lon":12.3068881,"lat":58.2834202,"road":"E45"},{"id":"23821270","lon":18.0499932,"lat":59.4217873,"road":"E18"},{"id":"23842882","lon":12.8923035,"lat":55.8550791,"road":"E6"},{"id":"23892126","lon":17.6622032,"lat":59.1988547,"road":"225"},{"id":"23947676","lon":12.7797624,"lat":55.999522,"road":"E6"},{"id":"23983044","lon":12.9056791,"lat":56.6362296,"road":"E6"},{"id":"23983050","lon":12.9097557,"lat":56.6520732,"road":"15"},{"id":"23988659","lon":13.0154556,"lat":55.4799911,"road":"E6"},{"id":"23997012","lon":18.0506115,"lat":59.3707838,"road":"E18"},{"id":"24003871","lon":14.0065714,"lat":56.962126,"road":"E4"},{"id":"24004981","lon":13.4345583,"lat":57.852751,"road":"46"},{"id":"24089181","lon":13.6150419,"lat":55.4810528,"road":"E65"},{"id":"24158010","lon":12.9233395,"lat":59.1363127,"road":"E45"},{"id":"24164861","lon":14.1840446,"lat":57.6264405,"road":"30"},{"id":"24210151","lon":12.6533089,"lat":58.9825279,"road":"E45"},{"id":"24261604","lon":17.9211424,"lat":59.3943991,"road":"E18"},{"id":"24280895","lon":13.0716378,"lat":58.2961384,"road":"E20"},{"id":"24288706","lon":19.7042347,"lat":63.910208,"road":"92"},{"id":"24323554","lon":18.0093532,"lat":59.3430636,"road":"E4"},{"id":"24323570","lon":18.01035,"lat":59.3360182,"road":"E4"},{"id":"24386880","lon":13.8042715,"lat":56.6491919,"road":"E4"},{"id":"24387027","lon":13.6524814,"lat":56.5032479,"road":"E4"},{"id":"24392405","lon":12.8303448,"lat":56.7626582,"road":"E6"},{"id":"24445994","lon":16.3177921,"lat":56.6708874,"road":"E22"},{"id":"24491474","lon":18.1350525,"lat":59.2181521,"road":"73"},{"id":"24495832","lon":13.9736624,"lat":56.8502324,"road":"25"},{"id":"24496384","lon":12.8984636,"lat":56.2342503,"road":"E6"},{"id":"24544548","lon":12.9677398,"lat":56.5322887,"road":"E6"},{"id":"24573652","lon":15.6342896,"lat":57.9882556,"road":"23"},{"id":"24585767","lon":13.9027312,"lat":56.8123832,"road":"25"},{"id":"24626688","lon":13.5091417,"lat":55.4943703,"road":"E65"},{"id":"24628291","lon":13.7716713,"lat":55.4271739,"road":"9"},{"id":"24676614","lon":14.2025549,"lat":57.0579543,"road":"27"},{"id":"24676863","lon":14.0488235,"lat":57.1679551,"road":"27"},{"id":"24733562","lon":14.9658443,"lat":57.6615081,"road":"40"},{"id":"24741612","lon":12.9595353,"lat":56.5043461,"road":"E6"},{"id":"24765261","lon":16.8987641,"lat":60.6249143,"road":"E16"},{"id":"24823524","lon":13.0975915,"lat":55.6979262,"road":"E6"},{"id":"24850075","lon":14.0918321,"lat":56.0404927,"road":"19"},{"id":"24868043","lon":13.1440601,"lat":56.7195931,"road":"25"},{"id":"24868047","lon":13.7758923,"lat":56.7607424,"road":"25"},{"id":"24868499","lon":14.7805747,"lat":56.8971754,"road":"23"},{"id":"24875950","lon":12.5711575,"lat":56.907714,"road":"E6"},{"id":"24898874","lon":18.1431891,"lat":59.2646058,"road":"229"},{"id":"24898878","lon":18.007315,"lat":59.2640143,"road":"226"},{"id":"24908540","lon":14.9284248,"lat":58.837482,"road":"50"},{"id":"24908605","lon":14.9337915,"lat":58.8126608,"road":"50"},{"id":"24928236","lon":12.9484522,"lat":56.5766812,"road":"E6"},{"id":"24928240","lon":13.0174874,"lat":56.5738664,"road":"15"},{"id":"24935249","lon":12.9500871,"lat":56.4234825,"road":"E6"},{"id":"24936411","lon":12.0736092,"lat":57.4645918,"road":"E6"},{"id":"24940721","lon":12.1571196,"lat":57.4303132,"road":"E6"},{"id":"24944683","lon":20.9615662,"lat":64.7532226,"road":"95"},{"id":"24944711","lon":20.9599641,"lat":64.7471532,"road":"E4"},{"id":"24944752","lon":20.927407,"lat":64.7576943,"road":"95"},{"id":"24944789","lon":20.9085749,"lat":64.7608757,"road":"95"},{"id":"24960394","lon":12.0813078,"lat":57.4600865,"road":"E6"},{"id":"24964844","lon":12.0484666,"lat":57.6757751,"road":"40"},{"id":"24964860","lon":12.0181718,"lat":57.6815798,"road":"40"},{"id":"24994506","lon":15.696408,"lat":60.5942874,"road":"E16"},{"id":"25026575","lon":15.4070449,"lat":62.7656822,"road":"E14"},{"id":"25028901","lon":16.899337,"lat":62.3720872,"road":"E14"},{"id":"25031742","lon":13.0773335,"lat":55.627338,"road":"E22"},{"id":"25044478","lon":13.0561893,"lat":55.5862921,"road":"E6"},{"id":"25046564","lon":12.9427583,"lat":55.5570748,"road":"E20"},{"id":"25101088","lon":15.5746526,"lat":56.45328,"road":"28"},{"id":"25101110","lon":15.6151797,"lat":56.1880558,"road":"E22"},{"id":"25111475","lon":15.2726415,"lat":56.2112511,"road":"E22"},{"id":"25117056","lon":15.5416946,"lat":56.2090763,"road":"E22"},{"id":"25117078","lon":15.3273561,"lat":56.207101,"road":"E22"},{"id":"25117080","lon":15.2672966,"lat":56.2283609,"road":"E22"},{"id":"25117082","lon":15.2611095,"lat":56.2296513,"road":"E22"},{"id":"25163507","lon":18.1807095,"lat":59.3090541,"road":null},{"id":"25163554","lon":18.1833262,"lat":59.303935,"road":null},{"id":"25307099","lon":11.6868071,"lat":58.4456523,"road":"E6"},{"id":"25307107","lon":11.6952668,"lat":58.4446267,"road":"E6"},{"id":"25476853","lon":14.157686,"lat":56.0180254,"road":"E22"},{"id":"25487014","lon":13.171517,"lat":55.5370207,"road":"E65"},{"id":"25508062","lon":13.4161627,"lat":59.4434742,"road":"62"},{"id":"25523401","lon":15.2872151,"lat":60.3031024,"road":"50"},{"id":"25563032","lon":15.6148399,"lat":56.1864202,"road":"E22"},{"id":"25574527","lon":13.3847333,"lat":55.9375012,"road":"13"},{"id":"25575312","lon":15.6048924,"lat":60.6278153,"road":"69"},{"id":"25577295","lon":15.5235312,"lat":57.6173668,"road":"40"},{"id":"25579071","lon":16.5198384,"lat":57.7279982,"road":"E22"},{"id":"25580531","lon":16.3988608,"lat":57.72443,"road":"40"},{"id":"25581339","lon":15.8657014,"lat":57.6560663,"road":"40"},{"id":"25581344","lon":15.7741677,"lat":57.7506769,"road":"23"},{"id":"25589903","lon":16.3045474,"lat":57.6996303,"road":"40"},{"id":"25628965","lon":12.1328997,"lat":59.3948272,"road":"E18"},{"id":"25637689","lon":14.0596351,"lat":58.7991336,"road":"E20"},{"id":"25687768","lon":15.5881579,"lat":56.1695492,"road":"28"},{"id":"25707296","lon":13.1870875,"lat":55.681076,"road":"E22"},{"id":"25731772","lon":12.7620472,"lat":56.0179544,"road":"E4"},{"id":"25731777","lon":12.7609098,"lat":56.0209391,"road":"111"},{"id":"25788998","lon":15.6025263,"lat":56.2112439,"road":"E22"},{"id":"25832640","lon":13.9313524,"lat":61.2773656,"road":"70"},{"id":"25837768","lon":13.4617056,"lat":58.3861589,"road":"E20"},{"id":"25869825","lon":12.7144074,"lat":62.4332498,"road":"84"},{"id":"25890265","lon":14.7604873,"lat":63.158229,"road":"E14"},{"id":"25964967","lon":11.9574536,"lat":57.7222907,"road":"E6"},{"id":"25964971","lon":11.956151,"lat":57.7208081,"road":"E6"},{"id":"26008753","lon":13.3182623,"lat":56.5134514,"road":"15"},{"id":"26151335","lon":20.2938969,"lat":63.7503401,"road":"E12"},{"id":"26151343","lon":20.3346739,"lat":63.7109399,"road":"E12"},{"id":"26151345","lon":20.3522961,"lat":63.7119308,"road":"E12"},{"id":"26151600","lon":20.2816321,"lat":63.7993237,"road":"E4"},{"id":"26190362","lon":14.9270819,"lat":56.1885667,"road":"E22"},{"id":"26203000","lon":15.0130682,"lat":56.2043118,"road":"E22"},{"id":"26241535","lon":16.7393363,"lat":64.5859374,"road":"E45"},{"id":"26291277","lon":12.7654433,"lat":56.0864746,"road":"E4"},{"id":"26317831","lon":13.6339597,"lat":56.4685042,"road":"15"},{"id":"26335886","lon":16.4057937,"lat":60.2838361,"road":"68"},{"id":"26339241","lon":16.4904596,"lat":60.5679062,"road":"68"},{"id":"26357321","lon":16.7509175,"lat":60.6284505,"road":"E16"},{"id":"26369183","lon":18.3439159,"lat":59.6399153,"road":"E18"},{"id":"26372491","lon":12.8984065,"lat":56.2521375,"road":"13"},{"id":"26380113","lon":13.6402944,"lat":55.8591945,"road":"13"},{"id":"26400878","lon":17.8397869,"lat":62.6724502,"road":"E4"},{"id":"26417868","lon":17.9690379,"lat":62.818719,"road":"E4"},{"id":"26418009","lon":17.9684492,"lat":62.827901,"road":"E4"},{"id":"26418518","lon":18.0266092,"lat":62.8601273,"road":"E4"},{"id":"26418771","lon":18.0604052,"lat":62.8759035,"road":"E4"},{"id":"26418779","lon":18.0928233,"lat":62.9085367,"road":"E4"},{"id":"26419758","lon":18.1928166,"lat":63.0126844,"road":"E4"},{"id":"26529370","lon":13.2537996,"lat":60.4193375,"road":"E45"},{"id":"26529451","lon":12.9922788,"lat":60.1325912,"road":"E45"},{"id":"26546923","lon":16.1565772,"lat":58.6266504,"road":"51"},{"id":"26546948","lon":16.1517796,"lat":58.6275821,"road":"51"},{"id":"26546969","lon":16.1587244,"lat":58.6264466,"road":"51"},{"id":"26556495","lon":12.9576155,"lat":61.7629535,"road":"70"},{"id":"26558177","lon":17.0068359,"lat":59.5296938,"road":"55"},{"id":"26558787","lon":13.7836643,"lat":56.1829782,"road":"21"},{"id":"26558799","lon":13.3409457,"lat":56.2839279,"road":"24"},{"id":"26558800","lon":13.3419746,"lat":56.2845938,"road":"24"},{"id":"26564974","lon":13.8226961,"lat":56.1613847,"road":"23"},{"id":"26564976","lon":13.8215569,"lat":56.1493538,"road":"21"},{"id":"26567573","lon":14.0104882,"lat":56.3474733,"road":"23"},{"id":"26579164","lon":14.0977434,"lat":56.1723525,"road":"19"},{"id":"26579168","lon":13.8741358,"lat":56.2132352,"road":"23"},{"id":"26579176","lon":13.692685,"lat":56.1772592,"road":"21"},{"id":"26598185","lon":14.4812403,"lat":59.3233288,"road":"E18"},{"id":"26609452","lon":13.8031309,"lat":56.1403371,"road":"23"},{"id":"26610194","lon":13.8111771,"lat":56.1529529,"road":"23"},{"id":"26614873","lon":14.2106363,"lat":56.0249103,"road":"E22"},{"id":"26786009","lon":13.8159441,"lat":56.1711595,"road":"21"},{"id":"26786353","lon":13.8833268,"lat":56.1004398,"road":"21"},{"id":"26786359","lon":14.1163706,"lat":56.0182695,"road":"E22"},{"id":"26792518","lon":13.6826465,"lat":56.0311037,"road":"23"},{"id":"26842101","lon":13.302581,"lat":56.2880197,"road":"24"},{"id":"26843595","lon":12.8984534,"lat":56.2512691,"road":"13"},{"id":"26922556","lon":13.7565462,"lat":56.1811299,"road":"21"},{"id":"26945303","lon":14.9548436,"lat":56.1905328,"road":"E22"},{"id":"26945484","lon":15.0309365,"lat":56.2048962,"road":"E22"},{"id":"26988535","lon":15.3245342,"lat":56.2085403,"road":"E22"},{"id":"27009518","lon":14.5448507,"lat":59.3306627,"road":"E18"},{"id":"27104245","lon":13.217315,"lat":55.6982717,"road":"102"},{"id":"27109319","lon":14.1412496,"lat":55.7709616,"road":"19"},{"id":"27298243","lon":18.0209581,"lat":59.3027575,"road":"75"},{"id":"27332168","lon":14.1017843,"lat":57.7885318,"road":"26"},{"id":"27368517","lon":18.0028455,"lat":59.2953733,"road":"E4"},{"id":"27404933","lon":13.0022385,"lat":55.5474612,"road":"E6"},{"id":"27405067","lon":13.1442169,"lat":55.5459396,"road":"E65"},{"id":"27423358","lon":18.0560614,"lat":59.3290464,"road":"E4"},{"id":"27437041","lon":15.2078516,"lat":59.2743025,"road":"E20"},{"id":"27444055","lon":18.3469929,"lat":59.3203708,"road":"222"},{"id":"27475272","lon":13.5797993,"lat":56.4717275,"road":"15"},{"id":"27496270","lon":14.1049304,"lat":57.7713625,"road":"26"},{"id":"27514121","lon":15.1353514,"lat":59.214304,"road":"51"},{"id":"27520330","lon":20.2866083,"lat":63.7998477,"road":"E4"},{"id":"27520861","lon":18.6870142,"lat":64.5903605,"road":"E12"},{"id":"27523733","lon":13.0150419,"lat":55.7496101,"road":"E6"},{"id":"27529681","lon":14.1398137,"lat":60.0868527,"road":"26"},{"id":"27531589","lon":14.205243,"lat":60.129463,"road":"26"},{"id":"27531618","lon":14.1060852,"lat":60.7213225,"road":"26"},{"id":"27646919","lon":13.0624093,"lat":55.6170395,"road":"E6"},{"id":"27646931","lon":13.0541182,"lat":55.5968206,"road":"E6"},{"id":"27647139","lon":13.0985198,"lat":55.6516452,"road":"E6"},{"id":"27776994","lon":13.3059943,"lat":55.7681159,"road":"E22"},{"id":"27777182","lon":13.0709399,"lat":55.7344475,"road":"E6"},{"id":"27777190","lon":13.2616034,"lat":55.7463764,"road":"E22"},{"id":"27777781","lon":13.3617803,"lat":55.7763659,"road":"E22"},{"id":"27810820","lon":17.9867204,"lat":59.3941794,"road":"E4"},{"id":"27851600","lon":14.2629045,"lat":59.6278583,"road":"26"},{"id":"27943509","lon":12.8784819,"lat":55.8752712,"road":"17"},{"id":"27946885","lon":11.5735555,"lat":58.4941743,"road":"E6"},{"id":"28055818","lon":12.9392321,"lat":57.7160377,"road":"40"},{"id":"28113363","lon":13.1043198,"lat":55.6409537,"road":"E22"},{"id":"28134341","lon":13.2647407,"lat":56.5218641,"road":"15"},{"id":"28208569","lon":14.1984568,"lat":58.8487409,"road":"E20"},{"id":"28231163","lon":17.1059744,"lat":65.0825315,"road":"E45"},{"id":"28247887","lon":13.8210325,"lat":57.1670201,"road":"27"},{"id":"28286967","lon":13.0783075,"lat":55.5600522,"road":"E65"},{"id":"28287277","lon":13.1138114,"lat":55.6138821,"road":"E6"},{"id":"28287284","lon":13.1145884,"lat":55.6123524,"road":"E6"},{"id":"28288222","lon":13.0679852,"lat":55.6032248,"road":"E6"},{"id":"28288769","lon":13.0859249,"lat":55.5654074,"road":"E6"},{"id":"28289473","lon":12.9816242,"lat":55.5466338,"road":"E20"},{"id":"28289474","lon":12.9818159,"lat":55.5473005,"road":"E20"},{"id":"28289483","lon":12.9205335,"lat":55.5649178,"road":"E20"},{"id":"28289490","lon":12.9207755,"lat":55.5654782,"road":"E20"},{"id":"28291799","lon":18.7940691,"lat":63.314994,"road":"E4"},{"id":"28354866","lon":15.2300094,"lat":59.326556,"road":"50"},{"id":"28406861","lon":17.3956812,"lat":59.6222523,"road":"E18"},{"id":"28438800","lon":19.9739821,"lat":64.101594,"road":"363"},{"id":"28458469","lon":19.8545084,"lat":63.9213842,"road":"E12"},{"id":"28458940","lon":19.704752,"lat":64.0081182,"road":"E12"},{"id":"28459020","lon":14.1439157,"lat":58.4279351,"road":"49"},{"id":"28463383","lon":17.3888813,"lat":65.0458788,"road":"E12"},{"id":"28534321","lon":19.8489661,"lat":63.9209854,"road":"E12"},{"id":"28569209","lon":11.9435365,"lat":57.7130689,"road":"E6"},{"id":"28600339","lon":12.1756481,"lat":57.6838695,"road":"40"},{"id":"28604059","lon":17.6688544,"lat":59.8883566,"road":"E4"},{"id":"28604065","lon":17.670544,"lat":59.8878664,"road":"E4"},{"id":"28612815","lon":13.1066491,"lat":55.5758036,"road":"E6"},{"id":"28637435","lon":13.0969834,"lat":55.3774156,"road":"E6"},{"id":"28665436","lon":13.0566058,"lat":55.584581,"road":"E6"},{"id":"28678544","lon":16.9212636,"lat":60.2918158,"road":"56"},{"id":"28694291","lon":21.0729892,"lat":64.90374,"road":"E4"},{"id":"28739167","lon":17.8533852,"lat":64.9119142,"road":"E12"},{"id":"28739169","lon":17.9019906,"lat":64.8796855,"road":"E12"},{"id":"28757715","lon":13.0502891,"lat":55.57619,"road":"E6"},{"id":"28757830","lon":13.0519046,"lat":55.5785643,"road":"E6"},{"id":"28765941","lon":13.0556575,"lat":55.588976,"road":"E6"},{"id":"28791977","lon":17.1455329,"lat":59.6475296,"road":"55"},{"id":"28841846","lon":13.050036,"lat":55.5497945,"road":"E6"},{"id":"28851524","lon":16.6364642,"lat":65.3274861,"road":"E12"},{"id":"28886478","lon":12.2271998,"lat":57.2307428,"road":"E6"},{"id":"28888764","lon":12.228065,"lat":57.229787,"road":"E6"},{"id":"28901551","lon":13.8337431,"lat":57.9806478,"road":"26"},{"id":"28909032","lon":14.156825,"lat":57.7583,"road":"E4"},{"id":"28945194","lon":13.0900491,"lat":55.5678316,"road":"E6"},{"id":"28960462","lon":15.3384972,"lat":60.1417746,"road":"66"},{"id":"28963829","lon":15.180684,"lat":60.146401,"road":"50"},{"id":"28966919","lon":14.1499634,"lat":59.3170852,"road":"E18"},{"id":"28971556","lon":15.5193387,"lat":60.0948132,"road":"66"},{"id":"28971627","lon":15.5783864,"lat":60.0405552,"road":"66"},{"id":"29049159","lon":22.0591562,"lat":65.624241,"road":"97"},{"id":"29062021","lon":14.9392354,"lat":63.0182131,"road":"E14"},{"id":"29062922","lon":15.243711,"lat":62.9180184,"road":"E14"},{"id":"29072483","lon":15.1838515,"lat":63.1915695,"road":"87"},{"id":"29072756","lon":16.2220607,"lat":63.1556634,"road":"87"},{"id":"29085075","lon":11.9825355,"lat":57.501384,"road":"158"},{"id":"29312676","lon":13.1045384,"lat":56.1241553,"road":"21"},{"id":"29318340","lon":15.5076652,"lat":65.654793,"road":"E12"},{"id":"29322619","lon":15.3395274,"lat":65.7169992,"road":"E12"},{"id":"29330967","lon":15.0891185,"lat":65.7427242,"road":"E12"},{"id":"29330975","lon":15.1119003,"lat":65.7814935,"road":"E12"},{"id":"29428314","lon":13.5361529,"lat":56.1464646,"road":"21"},{"id":"29592674","lon":15.0442586,"lat":65.8431188,"road":"E12"},{"id":"29639751","lon":15.0950735,"lat":66.0100689,"road":"E12"},{"id":"29654992","lon":13.2713452,"lat":61.1490701,"road":"66"},{"id":"29680423","lon":12.2800474,"lat":57.1690856,"road":"E6"},{"id":"29709786","lon":19.6647537,"lat":63.5871234,"road":"E4"},{"id":"29709788","lon":19.4252785,"lat":63.5591675,"road":"E4"},{"id":"29712583","lon":19.1163893,"lat":63.3431731,"road":"E4"},{"id":"29717228","lon":19.1691682,"lat":63.3571888,"road":"E4"},{"id":"29755462","lon":13.8233247,"lat":58.6759142,"road":"E20"},{"id":"29882320","lon":16.9808356,"lat":61.0923116,"road":"E4"},{"id":"29971891","lon":12.0060422,"lat":57.7225194,"road":"E20"},{"id":"29994310","lon":17.4271792,"lat":62.5179754,"road":"E4"},{"id":"29994318","lon":17.4565933,"lat":62.5168625,"road":"E4"},{"id":"29994320","lon":17.449691,"lat":62.5167243,"road":"E4"},{"id":"29995421","lon":17.9263496,"lat":62.6332724,"road":"E4"},{"id":"29996220","lon":17.9076891,"lat":62.7376398,"road":"E4"},{"id":"29996222","lon":17.9063984,"lat":62.7390244,"road":"E4"},{"id":"29996750","lon":17.9680607,"lat":62.8350956,"road":"E4"},{"id":"29996761","lon":18.0985291,"lat":62.9259157,"road":"E4"},{"id":"30009217","lon":13.0898664,"lat":55.7224629,"road":"E6"},{"id":"30010493","lon":19.674551,"lat":66.5053851,"road":"E45"},{"id":"30014604","lon":13.0797293,"lat":63.4008601,"road":"E14"},{"id":"30019378","lon":14.3860649,"lat":62.6157321,"road":"E45"},{"id":"30039838","lon":15.1490767,"lat":59.4945558,"road":"50"},{"id":"30050361","lon":15.0536416,"lat":66.0374321,"road":"E12"},{"id":"30051161","lon":14.7489441,"lat":59.0107488,"road":"E20"},{"id":"30067649","lon":23.6886682,"lat":66.3788316,"road":"98"},{"id":"30071151","lon":15.5328817,"lat":62.4999901,"road":"83"},{"id":"30104279","lon":14.6456717,"lat":66.1289802,"road":"E12"},{"id":"30104703","lon":12.7326814,"lat":56.0778691,"road":"111"},{"id":"30104716","lon":12.7341501,"lat":56.0766299,"road":"111"},{"id":"30104719","lon":12.7352696,"lat":56.0774873,"road":"111"},{"id":"30113281","lon":12.9426569,"lat":57.7156772,"road":"40"},{"id":"30113289","lon":12.9265809,"lat":57.7180603,"road":"40"},{"id":"30113291","lon":12.9242787,"lat":57.7177229,"road":"40"},{"id":"30116683","lon":12.2355039,"lat":57.6842475,"road":"40"},{"id":"30118685","lon":12.0010755,"lat":57.689024,"road":"40"},{"id":"30124281","lon":13.0274376,"lat":59.2036624,"road":"E45"},{"id":"30146347","lon":12.6203251,"lat":57.4774084,"road":"41"},{"id":"30152961","lon":12.5615402,"lat":57.660932,"road":"40"},{"id":"30174258","lon":12.4853771,"lat":57.6730699,"road":"40"},{"id":"30176160","lon":12.6770083,"lat":59.0526462,"road":"E45"},{"id":"30176163","lon":12.6880097,"lat":59.0185551,"road":"E45"},{"id":"30283860","lon":12.5050355,"lat":58.7789489,"road":"E45"},{"id":"30471477","lon":13.0114041,"lat":57.8051189,"road":"42"},{"id":"30607239","lon":13.8658318,"lat":58.4263402,"road":"26"},{"id":"30608023","lon":13.8826702,"lat":58.4197774,"road":"26"},{"id":"30608034","lon":13.8781808,"lat":58.4197579,"road":"26"},{"id":"30646917","lon":13.603246,"lat":59.9996529,"road":"62"},{"id":"30679142","lon":12.2902434,"lat":58.3889965,"road":"E45"},{"id":"30729139","lon":13.9214082,"lat":55.4355676,"road":"9"},{"id":"30732781","lon":13.4813313,"lat":55.4925807,"road":"E65"},{"id":"30755206","lon":18.1446591,"lat":59.1900395,"road":"73"},{"id":"30773419","lon":12.3036813,"lat":58.319086,"road":"E45"},{"id":"30773433","lon":12.3330986,"lat":58.2992745,"road":"E45"},{"id":"30773434","lon":12.3317146,"lat":58.2996533,"road":"E45"},{"id":"30809347","lon":13.4985542,"lat":55.8744377,"road":"23"},{"id":"30842541","lon":17.9929626,"lat":59.3335534,"road":"275"},{"id":"30850411","lon":19.8993777,"lat":66.8106407,"road":"E45"},{"id":"30907812","lon":13.0529752,"lat":56.1904794,"road":"E4"},{"id":"30907823","lon":12.8754601,"lat":56.1129549,"road":"E4"},{"id":"31000345","lon":13.3945401,"lat":60.2892602,"road":"62"},{"id":"31000349","lon":13.5514468,"lat":60.0613229,"road":"62"},{"id":"31000918","lon":13.5333037,"lat":59.828834,"road":"62"},{"id":"31001606","lon":13.5053118,"lat":59.3978939,"road":"E18"},{"id":"31006692","lon":12.1546938,"lat":58.2004703,"road":"E45"},{"id":"31052394","lon":15.4575612,"lat":60.7183433,"road":"69"},{"id":"31053285","lon":15.6148412,"lat":60.6206411,"road":"E16"},{"id":"31054511","lon":15.7224366,"lat":60.5900112,"road":"E16"},{"id":"31054512","lon":15.7344371,"lat":60.5919513,"road":"E16"},{"id":"31056241","lon":12.7345718,"lat":56.0193475,"road":"E4"},{"id":"31056258","lon":12.9807671,"lat":56.1382163,"road":"21"},{"id":"31072799","lon":12.7210905,"lat":56.8123612,"road":"E6"},{"id":"31072809","lon":12.8198739,"lat":56.7652759,"road":"E6"},{"id":"31105170","lon":18.0101462,"lat":59.3314043,"road":"E4"},{"id":"31105180","lon":18.0109352,"lat":59.3371324,"road":"E4"},{"id":"31110657","lon":14.5678541,"lat":56.92181,"road":"25"},{"id":"31184063","lon":17.0322277,"lat":61.2350127,"road":"E4"},{"id":"31184077","lon":17.0335322,"lat":61.2411194,"road":"E4"},{"id":"31184089","lon":16.9867164,"lat":61.4799409,"road":"E4"},{"id":"31266982","lon":13.2668181,"lat":61.1485926,"road":"66"},{"id":"31270726","lon":13.7403226,"lat":60.6629264,"road":"E16"},{"id":"31713923","lon":14.1579169,"lat":59.7136747,"road":"63"},{"id":"31744915","lon":18.1773477,"lat":65.583049,"road":"E45"},{"id":"31901633","lon":18.1662475,"lat":65.5837473,"road":"E45"},{"id":"32112754","lon":18.8687799,"lat":65.6002741,"road":"E45"},{"id":"32115900","lon":20.0483484,"lat":65.6875304,"road":"94"},{"id":"32121119","lon":16.911401,"lat":60.6264347,"road":"E16"},{"id":"32398805","lon":13.5222179,"lat":58.5350792,"road":"E20"},{"id":"32544465","lon":11.2322699,"lat":58.9979994,"road":"E6"},{"id":"32649972","lon":12.3261505,"lat":63.2879337,"road":"E14"},{"id":"32901420","lon":13.0480753,"lat":60.2888205,"road":"E45"},{"id":"32910010","lon":13.5135967,"lat":59.369885,"road":"236"},{"id":"32953261","lon":16.5770064,"lat":61.2220563,"road":"83"},{"id":"33082143","lon":16.2249158,"lat":57.7013057,"road":"40"},{"id":"33215839","lon":16.0678337,"lat":61.8339862,"road":"83"},{"id":"33280755","lon":16.0662034,"lat":61.8237385,"road":"83"},{"id":"33292994","lon":11.9314318,"lat":57.6441269,"road":"158"},{"id":"33293019","lon":11.9437893,"lat":57.6459202,"road":"E6"},{"id":"33441492","lon":16.4340499,"lat":57.2685964,"road":"E22"},{"id":"33442748","lon":17.3178507,"lat":62.4828206,"road":"E4"},{"id":"33443971","lon":16.4310174,"lat":57.2667596,"road":"E22"},{"id":"33628015","lon":17.0806304,"lat":60.7504293,"road":"E4"},{"id":"33775849","lon":13.2623592,"lat":56.0761968,"road":"13"},{"id":"33917258","lon":17.5441803,"lat":59.8435654,"road":"55"},{"id":"34033042","lon":13.6679463,"lat":55.4740379,"road":"E65"},{"id":"34080453","lon":13.7636114,"lat":57.1723901,"road":"27"},{"id":"34144791","lon":15.5100272,"lat":60.4374507,"road":"70"},{"id":"34356723","lon":13.5394143,"lat":59.4002139,"road":"E18"},{"id":"34356765","lon":13.5479771,"lat":59.401602,"road":"E18"},{"id":"34424846","lon":14.857092,"lat":56.8564554,"road":"27"},{"id":"34478401","lon":13.6522181,"lat":56.4986428,"road":"E4"},{"id":"34505965","lon":17.458802,"lat":58.959144,"road":"E4"},{"id":"34547688","lon":17.4209506,"lat":58.9351431,"road":"E4"},{"id":"34573060","lon":13.1617244,"lat":56.1194613,"road":"13"},{"id":"34744132","lon":15.4559417,"lat":60.4835594,"road":"E16"},{"id":"34996950","lon":13.6102796,"lat":56.4753165,"road":"15"},{"id":"35012463","lon":18.6776738,"lat":59.7443068,"road":"77"},{"id":"35089748","lon":13.6926272,"lat":55.647552,"road":"13"},{"id":"35147497","lon":15.3774918,"lat":60.5138084,"road":"E16"},{"id":"35317194","lon":12.0025736,"lat":57.7242811,"road":"E6"},{"id":"35447740","lon":18.1229786,"lat":59.2345581,"road":"73"},{"id":"35477774","lon":18.0592155,"lat":59.328796,"road":"E4"},{"id":"35539889","lon":15.1322061,"lat":59.1015271,"road":"52"},{"id":"35541318","lon":17.9228482,"lat":59.4955242,"road":"E4"},{"id":"35896572","lon":14.4308112,"lat":57.9917386,"road":"E4"},{"id":"35924682","lon":13.5328653,"lat":59.4186956,"road":"63"},{"id":"35957599","lon":16.3272208,"lat":56.6829589,"road":"137"},{"id":"35969167","lon":13.6043031,"lat":59.4010603,"road":"E18"},{"id":"35971209","lon":18.1353981,"lat":59.3103839,"road":"222"},{"id":"35976837","lon":15.0865977,"lat":60.6753618,"road":"70"},{"id":"36132613","lon":13.4254207,"lat":59.3821841,"road":"61"},{"id":"36334269","lon":16.8325391,"lat":59.9474896,"road":"56"},{"id":"36716210","lon":15.5370008,"lat":58.4256644,"road":"34"},{"id":"36825779","lon":12.5406036,"lat":57.9261049,"road":"E20"},{"id":"36834982","lon":12.1591739,"lat":57.7440659,"road":"E20"},{"id":"36865927","lon":20.9812106,"lat":64.726295,"road":"E4"},{"id":"36978473","lon":13.4779049,"lat":58.4755658,"road":"E20"},{"id":"36978477","lon":13.4842404,"lat":58.4865077,"road":"E20"},{"id":"36978482","lon":13.5412564,"lat":58.5434912,"road":"E20"},{"id":"37016051","lon":12.2603492,"lat":57.763211,"road":"E20"},{"id":"37016935","lon":12.3253875,"lat":57.7869183,"road":"E20"},{"id":"37074202","lon":17.9229809,"lat":62.6367824,"road":"E4"},{"id":"37074204","lon":17.9076036,"lat":62.6442404,"road":"E4"},{"id":"37266643","lon":16.3143382,"lat":58.4802574,"road":"E22"},{"id":"37374654","lon":13.5954653,"lat":55.4827438,"road":"E65"},{"id":"37385270","lon":17.1788249,"lat":59.2402668,"road":"E20"},{"id":"37388293","lon":19.2336927,"lat":68.3020852,"road":"E10"},{"id":"37776354","lon":15.2958214,"lat":58.3702109,"road":"E4"},{"id":"37878909","lon":13.2211389,"lat":55.7099006,"road":"E22"},{"id":"37901261","lon":15.4966859,"lat":58.4253083,"road":"E4"},{"id":"37930161","lon":12.9177423,"lat":57.7168214,"road":"40"},{"id":"37977697","lon":12.9364403,"lat":57.7313545,"road":"42"},{"id":"37994902","lon":12.9349221,"lat":56.1449947,"road":"E4"},{"id":"37995156","lon":12.787943,"lat":55.9755389,"road":"E6"},{"id":"37997800","lon":19.7448316,"lat":63.9227832,"road":"92"},{"id":"37997803","lon":19.7654443,"lat":63.9223366,"road":"92"},{"id":"38045489","lon":13.2051477,"lat":55.3679589,"road":"9"},{"id":"38072873","lon":15.9686906,"lat":59.5207554,"road":"250"},{"id":"38073427","lon":15.9280609,"lat":59.4975807,"road":"E18"},{"id":"38073432","lon":15.9332663,"lat":59.5005674,"road":"E18"},{"id":"38076350","lon":16.5044524,"lat":59.3888099,"road":"E20"},{"id":"38078474","lon":13.4787017,"lat":55.8093527,"road":"E22"},{"id":"38099547","lon":16.9803115,"lat":58.7753407,"road":"53"},{"id":"38099602","lon":16.9991863,"lat":58.7689936,"road":"E4"},{"id":"38107905","lon":15.22151,"lat":59.2954947,"road":"E18"},{"id":"38348769","lon":21.017614,"lat":64.7684066,"road":"E4"},{"id":"38389196","lon":15.9923649,"lat":58.5105563,"road":"E4"},{"id":"38675411","lon":16.8460127,"lat":59.0059816,"road":"53"},{"id":"38675416","lon":16.8326115,"lat":59.0807449,"road":"57"},{"id":"38805084","lon":12.3968409,"lat":57.8098924,"road":"E20"},{"id":"38817800","lon":12.0462919,"lat":57.4888834,"road":"158"},{"id":"38872363","lon":13.3836325,"lat":57.139809,"road":"26"},{"id":"38872388","lon":13.0971777,"lat":56.9607788,"road":"26"},{"id":"38964045","lon":12.6863741,"lat":56.8479325,"road":"E6"},{"id":"39089264","lon":14.3343823,"lat":55.5702251,"road":"9"},{"id":"39171744","lon":14.6342638,"lat":63.2166858,"road":"E14"},{"id":"39238255","lon":13.3628054,"lat":57.4918978,"road":"27"},{"id":"39313832","lon":12.0166271,"lat":57.7882083,"road":"E6"},{"id":"39313978","lon":12.0351443,"lat":57.7876318,"road":"E6"},{"id":"39320296","lon":18.0977107,"lat":59.5257682,"road":"264"},{"id":"39524752","lon":15.8854969,"lat":60.3967449,"road":"69"},{"id":"39530434","lon":17.7737618,"lat":62.9324521,"road":"90"},{"id":"39760870","lon":13.4539356,"lat":63.3442273,"road":"E14"},{"id":"39771836","lon":16.9382231,"lat":59.2397902,"road":"55"},{"id":"39807418","lon":14.8196823,"lat":58.2543859,"road":"E4"},{"id":"39813425","lon":17.7850258,"lat":62.9219655,"road":"90"},{"id":"39816989","lon":13.8635513,"lat":58.3614939,"road":"26"},{"id":"40069980","lon":12.6111031,"lat":56.8825235,"road":"E6"},{"id":"40070255","lon":12.6099579,"lat":56.8829063,"road":"E6"},{"id":"40082302","lon":12.2065388,"lat":57.3272277,"road":"E6"},{"id":"40124270","lon":19.8787722,"lat":67.9951694,"road":"E10"},{"id":"40127844","lon":12.1329389,"lat":57.4372214,"road":"E6"},{"id":"40131418","lon":12.3105773,"lat":57.6814735,"road":"40"},{"id":"40153712","lon":12.219428,"lat":57.2454263,"road":"E6"},{"id":"40312159","lon":14.9880875,"lat":59.8747929,"road":"63"},{"id":"40447049","lon":20.0356009,"lat":63.8838334,"road":"E12"},{"id":"40480996","lon":13.5696905,"lat":56.4707529,"road":"15"},{"id":"40481938","lon":13.616359,"lat":56.4743684,"road":"15"},{"id":"40647220","lon":18.1195087,"lat":59.2410467,"road":"73"},{"id":"40647236","lon":18.1248104,"lat":59.229692,"road":"73"},{"id":"40812827","lon":16.8775241,"lat":58.7515482,"road":"E4"},{"id":"40814687","lon":11.9955239,"lat":57.6976413,"road":"E6"},{"id":"40902032","lon":14.3688731,"lat":62.0315659,"road":"E45"},{"id":"40902035","lon":14.3736612,"lat":62.0283663,"road":"E45"},{"id":"41139070","lon":11.4349098,"lat":58.645575,"road":"E6"},{"id":"41186280","lon":20.4049997,"lat":67.8436744,"road":"E10"},{"id":"41357528","lon":17.9970646,"lat":59.3211332,"road":"E4"},{"id":"41361883","lon":13.6138147,"lat":55.4077176,"road":"9"},{"id":"41405199","lon":20.0842613,"lat":67.9231125,"road":"E10"},{"id":"41453506","lon":11.9968094,"lat":57.7240306,"road":"E20"},{"id":"41453516","lon":12.0072077,"lat":57.7234676,"road":"E6"},{"id":"41453518","lon":12.0090782,"lat":57.7231297,"road":"E20"},{"id":"41543796","lon":17.6874971,"lat":59.1838186,"road":"225"},{"id":"41615821","lon":12.8741823,"lat":57.6131981,"road":"41"},{"id":"41671637","lon":15.9931949,"lat":62.520685,"road":"E14"},{"id":"41677991","lon":16.8774997,"lat":62.3761836,"road":"E14"},{"id":"41734687","lon":15.3949785,"lat":60.4660847,"road":"50"},{"id":"41735995","lon":15.542547,"lat":60.5139252,"road":"E16"},{"id":"42325162","lon":17.715012,"lat":62.9744341,"road":"90"},{"id":"42567078","lon":18.0107841,"lat":59.3399022,"road":"E4"},{"id":"42920526","lon":17.3476187,"lat":62.2682736,"road":"E4"},{"id":"42920611","lon":17.3449936,"lat":62.2734289,"road":"E4"},{"id":"42934556","lon":15.5100685,"lat":58.4479223,"road":"34"},{"id":"42969237","lon":20.9654119,"lat":65.6681158,"road":"94"},{"id":"42972857","lon":21.036251,"lat":65.6665645,"road":"94"},{"id":"43022491","lon":16.513962,"lat":56.6714335,"road":"136"},{"id":"43048099","lon":11.8959024,"lat":57.698671,"road":"E6"},{"id":"43048109","lon":11.8899454,"lat":57.7054715,"road":"E6"},{"id":"43048111","lon":11.8898106,"lat":57.7040308,"road":"E6"},{"id":"43190090","lon":17.0170585,"lat":61.3520695,"road":"E4"},{"id":"43310644","lon":13.0190004,"lat":56.1808005,"road":"E4"},{"id":"43736386","lon":14.5388133,"lat":56.2422571,"road":"15"},{"id":"43946314","lon":14.0145152,"lat":56.0488364,"road":"21"},{"id":"44005504","lon":16.5163488,"lat":58.2737936,"road":"E22"},{"id":"44009160","lon":17.9195604,"lat":62.7853855,"road":"90"},{"id":"44128852","lon":11.9858518,"lat":57.8014611,"road":"E6"},{"id":"44539739","lon":18.028073,"lat":59.3452633,"road":"E4"},{"id":"45049310","lon":17.9988653,"lat":59.3183866,"road":"E4"},{"id":"45061537","lon":16.9874629,"lat":60.630464,"road":"E16"},{"id":"45075946","lon":17.0298161,"lat":61.3018763,"road":"E4"},{"id":"45075950","lon":17.0289403,"lat":61.3010464,"road":"E4"},{"id":"45178304","lon":12.9241609,"lat":56.1367721,"road":"E4"},{"id":"45491496","lon":15.2731701,"lat":56.2123514,"road":null},{"id":"45872609","lon":13.1988709,"lat":55.6869928,"road":"E22"},{"id":"45987051","lon":17.9523669,"lat":59.3969354,"road":"E18"},{"id":"46723871","lon":14.4152105,"lat":56.0415314,"road":"E22"},{"id":"46827848","lon":11.9913244,"lat":57.718885,"road":"E45"},{"id":"46827874","lon":11.9886642,"lat":57.718392,"road":"E45"},{"id":"46828069","lon":11.9950725,"lat":57.7208903,"road":"E45"},{"id":"47090508","lon":18.7013026,"lat":59.7405033,"road":"E18"},{"id":"47310760","lon":14.1102874,"lat":57.5123772,"road":"E4"},{"id":"47310762","lon":14.1197845,"lat":57.5279889,"road":"E4"},{"id":"47310764","lon":14.1538456,"lat":57.5885018,"road":"E4"},{"id":"47521440","lon":13.4714947,"lat":55.8075595,"road":"E22"},{"id":"47521694","lon":22.0178662,"lat":65.5873705,"road":"E4"},{"id":"47521696","lon":22.0524718,"lat":65.6062686,"road":"E4"},{"id":"47521701","lon":22.0577862,"lat":65.6204837,"road":"E4"},{"id":"47570103","lon":21.8046418,"lat":65.535872,"road":"E4"},{"id":"47972319","lon":21.4250357,"lat":65.320846,"road":"E4"},{"id":"48038188","lon":13.5369409,"lat":55.6410645,"road":"11"},{"id":"48174896","lon":14.4750357,"lat":57.3555758,"road":"30"},{"id":"48384920","lon":21.8163847,"lat":66.798989,"road":"E10"},{"id":"48389745","lon":21.493046,"lat":65.4068384,"road":"E4"},{"id":"48470687","lon":14.271327,"lat":57.8102923,"road":"E4"},{"id":"48470694","lon":14.2715721,"lat":57.8163019,"road":"E4"},{"id":"48487108","lon":21.7582739,"lat":65.5710153,"road":"94"},{"id":"48537945","lon":19.4144534,"lat":65.7493248,"road":"E45"},{"id":"48569668","lon":20.8703311,"lat":66.2316253,"road":"97"},{"id":"48655347","lon":17.8728945,"lat":66.0479342,"road":"95"},{"id":"48656070","lon":17.8862928,"lat":66.0504958,"road":"95"},{"id":"48674939","lon":16.3049257,"lat":59.4800495,"road":"56"},{"id":"48675095","lon":16.3200372,"lat":59.4518706,"road":"56"},{"id":"48839470","lon":14.2333294,"lat":55.5352887,"road":"11"},{"id":"48839472","lon":14.2267827,"lat":55.5367698,"road":"11"},{"id":"48839475","lon":14.27026,"lat":55.5320579,"road":"9"},{"id":"48839484","lon":14.2963776,"lat":55.5355565,"road":"9"},{"id":"48920358","lon":16.5249005,"lat":59.3863643,"road":"53"},{"id":"48920360","lon":16.5280176,"lat":59.3857665,"road":"53"},{"id":"48980274","lon":15.9757679,"lat":59.5259437,"road":"E18"},{"id":"48980331","lon":15.9931578,"lat":59.5081828,"road":"250"},{"id":"49090097","lon":22.3047965,"lat":65.8468403,"road":"E4"},{"id":"49169376","lon":21.9094723,"lat":65.6736637,"road":"97"},{"id":"49169392","lon":21.9381575,"lat":65.6673495,"road":"97"},{"id":"49169417","lon":22.0140054,"lat":65.6425889,"road":"97"},{"id":"49169418","lon":22.0479464,"lat":65.62783,"road":"97"},{"id":"49220345","lon":17.3709591,"lat":59.860266,"road":"72"},{"id":"49493690","lon":17.8689368,"lat":59.6844014,"road":"E4"},{"id":"50079612","lon":17.0713771,"lat":61.7387328,"road":"E4"},{"id":"50363142","lon":14.5463376,"lat":58.6336653,"road":"49"},{"id":"50589910","lon":11.9325605,"lat":58.3543227,"road":"44"},{"id":"50786502","lon":16.1559765,"lat":58.6318353,"road":"E4"},{"id":"50786506","lon":16.1656791,"lat":58.6426866,"road":null},{"id":"50786513","lon":16.1702198,"lat":58.6567309,"road":"55"},{"id":"51099462","lon":14.1488219,"lat":58.4305992,"road":"49"},{"id":"51426128","lon":15.0122028,"lat":60.2382663,"road":"66"},{"id":"52054348","lon":21.6689013,"lat":65.4460862,"road":"E4"},{"id":"52252951","lon":24.144276,"lat":65.8409971,"road":"E4"},{"id":"52308940","lon":13.0856372,"lat":55.8746056,"road":"17"},{"id":"52406412","lon":15.0456933,"lat":58.1931809,"road":"32"},{"id":"52438854","lon":13.2930372,"lat":56.0025902,"road":"13"},{"id":"52493445","lon":19.1967738,"lat":63.9307713,"road":"92"},{"id":"52907012","lon":13.902557,"lat":58.3984449,"road":"49"},{"id":"53061120","lon":20.6111683,"lat":65.692038,"road":"94"},{"id":"53184762","lon":22.4769706,"lat":68.4432772,"road":"959"},{"id":"53195388","lon":19.5223347,"lat":65.9529997,"road":"E45"},{"id":"53264882","lon":19.1419092,"lat":65.6416307,"road":"E45"},{"id":"53387536","lon":16.2615765,"lat":60.1361231,"road":"70"},{"id":"53483163","lon":18.6774969,"lat":59.7717643,"road":"76"},{"id":"55331606","lon":15.3138102,"lat":60.139147,"road":"66"},{"id":"55331614","lon":15.3185178,"lat":60.1392782,"road":"66"},{"id":"55409048","lon":11.8651224,"lat":57.7040491,"road":"155"},{"id":"55978863","lon":13.3007821,"lat":55.6537576,"road":"11"},{"id":"56045450","lon":13.9893285,"lat":58.8354451,"road":"26"},{"id":"56047057","lon":12.9309266,"lat":57.7175619,"road":"40"},{"id":"56047058","lon":12.9336046,"lat":57.7170029,"road":"40"},{"id":"56047063","lon":12.9453281,"lat":57.7145216,"road":"41"},{"id":"56224623","lon":16.228189,"lat":60.1459636,"road":"68"},{"id":"56255475","lon":14.9610203,"lat":60.9061538,"road":"70"},{"id":"57386594","lon":23.4987311,"lat":65.8571891,"road":"E4"},{"id":"57967687","lon":20.8968219,"lat":64.7610357,"road":"95"},{"id":"58109034","lon":14.7435319,"lat":56.8933896,"road":"25"},{"id":"58109071","lon":14.750397,"lat":56.8914212,"road":"25"},{"id":"58733229","lon":16.6208619,"lat":59.0637344,"road":"55"},{"id":"58733259","lon":16.5795081,"lat":59.037799,"road":"55"},{"id":"58834820","lon":11.8562109,"lat":58.3183181,"road":"E6"},{"id":"58839340","lon":16.988506,"lat":59.3867975,"road":"55"},{"id":"59195133","lon":12.9439268,"lat":56.1511816,"road":"E4"},{"id":"59432623","lon":16.2112633,"lat":58.5800622,"road":null},{"id":"59433830","lon":16.1496149,"lat":58.5846262,"road":"E22"},{"id":"59433832","lon":16.1481811,"lat":58.5838456,"road":null},{"id":"59973817","lon":14.9795155,"lat":60.2508776,"road":"66"},{"id":"60047343","lon":14.2021881,"lat":56.5924148,"road":"23"},{"id":"60086478","lon":21.339013,"lat":65.0325622,"road":"E4"},{"id":"60604719","lon":15.1903381,"lat":60.1547404,"road":"50"},{"id":"61129509","lon":22.8404687,"lat":66.364119,"road":"98"},{"id":"61129511","lon":22.8184185,"lat":66.3355934,"road":"98"},{"id":"61985643","lon":14.4741366,"lat":62.0448951,"road":"E45"},{"id":"62197730","lon":21.9539241,"lat":65.662771,"road":"97"},{"id":"62539890","lon":12.3212739,"lat":57.2417325,"road":"41"},{"id":"64033121","lon":11.8274166,"lat":58.337164,"road":"E6"},{"id":"65367412","lon":12.2580795,"lat":58.356817,"road":"E45"},{"id":"65918326","lon":17.5930947,"lat":59.8550099,"road":"55"},{"id":"66693734","lon":18.0363118,"lat":59.3543662,"road":"E4"},{"id":"66779725","lon":15.8364122,"lat":57.6728894,"road":"23"},{"id":"68290014","lon":11.2747975,"lat":58.8704358,"road":"E6"},{"id":"68301259","lon":11.2424959,"lat":59.0285542,"road":"E6"},{"id":"68301266","lon":11.2334735,"lat":59.0064943,"road":"E6"},{"id":"68301267","lon":11.2390211,"lat":59.0233161,"road":"E6"},{"id":"68497637","lon":18.0001138,"lat":59.3174527,"road":"E4"},{"id":"68581587","lon":15.5978917,"lat":63.1645573,"road":"87"},{"id":"69043681","lon":16.1718112,"lat":56.6229367,"road":"E22"},{"id":"69652224","lon":16.0288726,"lat":60.2398508,"road":"70"},{"id":"69652852","lon":16.1449871,"lat":56.6870538,"road":"25"},{"id":"69715695","lon":17.0802863,"lat":59.6550352,"road":"70"},{"id":"70922280","lon":14.0922543,"lat":56.1228871,"road":"19"},{"id":"71000086","lon":13.4047466,"lat":59.3811446,"road":"E18"},{"id":"71200546","lon":13.4907462,"lat":59.3537963,"road":"236"},{"id":"71388633","lon":12.2063537,"lat":62.5820158,"road":"84"},{"id":"71418595","lon":18.1307186,"lat":59.4497604,"road":"E18"},{"id":"71506811","lon":13.6319001,"lat":55.8769532,"road":"13"},{"id":"71506823","lon":13.6308625,"lat":55.8831106,"road":"13"},{"id":"71896215","lon":17.2341982,"lat":62.403166,"road":"86"},{"id":"71938233","lon":13.0788032,"lat":55.8752045,"road":"17"},{"id":"72042451","lon":15.8102906,"lat":57.382722,"road":"34"},{"id":"72051519","lon":16.476453,"lat":57.550359,"road":"E22"},{"id":"72051522","lon":16.4447005,"lat":57.6604431,"road":"E22"},{"id":"72428877","lon":15.8170748,"lat":62.0807374,"road":"83"},{"id":"72525127","lon":14.2357706,"lat":59.4421873,"road":"26"},{"id":"73015653","lon":15.0093664,"lat":56.2044011,"road":"E22"},{"id":"73016593","lon":14.7497977,"lat":56.1782592,"road":"E22"},{"id":"73043521","lon":16.9758026,"lat":58.7509872,"road":"53"},{"id":"74186454","lon":13.5441209,"lat":55.9256981,"road":"23"},{"id":"74431564","lon":16.4753366,"lat":59.6114212,"road":"E18"},{"id":"74592290","lon":13.5317631,"lat":59.4078429,"road":"63"},{"id":"74816518","lon":16.4371785,"lat":59.5997686,"road":"E18"},{"id":"74985940","lon":20.6700784,"lat":67.1281479,"road":"E45"},{"id":"75242510","lon":18.0137282,"lat":59.2995935,"road":"E4"},{"id":"75243586","lon":19.1871963,"lat":63.3685517,"road":"E4"},{"id":"75678993","lon":12.7395177,"lat":56.0738952,"road":"111"},{"id":"76618604","lon":17.2121882,"lat":63.298891,"road":"90"},{"id":"78570198","lon":17.008746,"lat":59.917695,"road":"72"},{"id":"79234767","lon":12.7880341,"lat":58.0228723,"road":"42"},{"id":"80776322","lon":13.8366359,"lat":56.1706997,"road":"23"},{"id":"81040789","lon":13.2300955,"lat":56.0875936,"road":"13"},{"id":"81204058","lon":15.8253665,"lat":57.3630494,"road":"34"},{"id":"81758584","lon":15.4249287,"lat":62.7445929,"road":"E14"},{"id":"81811808","lon":21.9754685,"lat":65.656098,"road":"97"},{"id":"82124488","lon":13.5326046,"lat":59.3913405,"road":"236"},{"id":"82471031","lon":21.4273173,"lat":65.3215469,"road":"E4"},{"id":"82471037","lon":21.4080652,"lat":65.3116198,"road":"E4"},{"id":"82471039","lon":21.4102984,"lat":65.3140724,"road":"E4"},{"id":"82471044","lon":21.4161496,"lat":65.3177207,"road":"E4"},{"id":"82489956","lon":15.8408583,"lat":57.5148724,"road":"23"},{"id":"82976211","lon":16.8695551,"lat":59.6369266,"road":"E18"},{"id":"83127264","lon":21.5037133,"lat":65.1445523,"road":"E4"},{"id":"83353207","lon":17.0525113,"lat":59.644981,"road":"E18"},{"id":"83376839","lon":13.4922032,"lat":59.3366915,"road":"236"},{"id":"83400125","lon":21.1932645,"lat":64.9521619,"road":"E4"},{"id":"83400167","lon":21.1978388,"lat":64.953432,"road":"E4"},{"id":"84194160","lon":14.4563131,"lat":63.3156712,"road":"E14"},{"id":"84233570","lon":21.1400831,"lat":64.6470763,"road":"E4"},{"id":"84335878","lon":21.1787437,"lat":64.6180239,"road":"E4"},{"id":"84486965","lon":21.6839973,"lat":65.82151,"road":"97"},{"id":"84969721","lon":15.1111832,"lat":58.3596897,"road":"50"},{"id":"85018799","lon":17.6457643,"lat":59.1579931,"road":"E4"},{"id":"85334045","lon":20.3847443,"lat":63.855098,"road":"E4"},{"id":"85527167","lon":15.1653482,"lat":59.2149997,"road":"51"},{"id":"85676298","lon":13.5333729,"lat":59.3989496,"road":"E18"},{"id":"85692294","lon":22.1575768,"lat":65.7328542,"road":"E4"},{"id":"85943839","lon":13.5576003,"lat":59.4006182,"road":"E18"},{"id":"85957522","lon":12.8113124,"lat":59.2480818,"road":"E18"},{"id":"86295915","lon":15.8107605,"lat":59.9844528,"road":"68"},{"id":"87023382","lon":14.5080169,"lat":59.3244701,"road":"E18"},{"id":"87023385","lon":14.1384738,"lat":59.3201398,"road":"E18"},{"id":"87783317","lon":12.9901665,"lat":59.6082198,"road":"61"},{"id":"87932731","lon":13.3465903,"lat":57.4994231,"road":"27"},{"id":"87990591","lon":13.2235182,"lat":55.7185915,"road":null},{"id":"87990595","lon":13.2239376,"lat":55.7196749,"road":null},{"id":"89546261","lon":13.4820643,"lat":59.5599785,"road":"62"},{"id":"90059428","lon":17.3625011,"lat":62.3753322,"road":"E4"},{"id":"90069310","lon":17.3605377,"lat":62.3476641,"road":"E4"},{"id":"90126577","lon":17.351525,"lat":62.3822205,"road":"E4"},{"id":"90126579","lon":17.3426921,"lat":62.3877831,"road":"E4"},{"id":"90126583","lon":17.3416841,"lat":62.3886055,"road":"E4"},{"id":"90126586","lon":17.3376372,"lat":62.3961238,"road":"E4"},{"id":"90127769","lon":17.3510851,"lat":62.3391983,"road":"E4"},{"id":"91787364","lon":21.0181332,"lat":64.7447839,"road":"372"},{"id":"92840550","lon":17.9155967,"lat":59.2763216,"road":"E4"},{"id":"92915266","lon":14.261355,"lat":59.622895,"road":"26"},{"id":"93902547","lon":21.6309901,"lat":67.6857243,"road":"E45"},{"id":"94011957","lon":16.3718157,"lat":59.4074204,"road":"E20"},{"id":"94011970","lon":16.9442982,"lat":60.341449,"road":"56"},{"id":"94121718","lon":17.4908278,"lat":62.5303895,"road":"E4"},{"id":"94121737","lon":17.4691992,"lat":62.5209325,"road":"E4"},{"id":"94228026","lon":19.4345197,"lat":63.5683757,"road":"E4"},{"id":"94238168","lon":15.6489335,"lat":62.5190958,"road":"83"},{"id":"95149637","lon":17.3415781,"lat":62.4340986,"road":"E4"},{"id":"95284206","lon":17.3875668,"lat":62.516228,"road":"E4"},{"id":"95284209","lon":17.3277913,"lat":62.4918652,"road":"E4"},{"id":"95284215","lon":17.361229,"lat":62.5090115,"road":"E4"},{"id":"95975865","lon":16.4250379,"lat":57.2472877,"road":"E22"},{"id":"95979606","lon":16.4281886,"lat":57.2647736,"road":"37"},{"id":"95990031","lon":17.9700544,"lat":62.8227221,"road":"E4"},{"id":"96063927","lon":15.5837898,"lat":62.3555482,"road":"83"},{"id":"96064066","lon":15.6147861,"lat":62.5196528,"road":"83"},{"id":"96095143","lon":17.9133021,"lat":58.9773184,"road":"225"},{"id":"96329088","lon":16.4440264,"lat":57.1661061,"road":"E22"},{"id":"96385363","lon":13.3708198,"lat":59.4658015,"road":"61"},{"id":"96385364","lon":13.371721,"lat":59.4588916,"road":"61"},{"id":"96389152","lon":19.2988038,"lat":65.5627635,"road":"94"},{"id":"96389159","lon":18.9748527,"lat":65.6130139,"road":"95"},{"id":"96421925","lon":13.3326702,"lat":59.4900301,"road":"61"},{"id":"96437198","lon":16.2137264,"lat":58.5743043,"road":"E22"},{"id":"96461101","lon":12.5180771,"lat":59.7231208,"road":"61"},{"id":"96647843","lon":16.4813969,"lat":57.3831028,"road":"E22"},{"id":"96740556","lon":13.2563271,"lat":59.5038052,"road":"61"},{"id":"96825215","lon":17.9042711,"lat":58.9591742,"road":"73"},{"id":"97014891","lon":17.8707968,"lat":59.2546052,"road":"E4"},{"id":"97749294","lon":16.1689157,"lat":58.6604042,"road":"55"},{"id":"98079059","lon":11.8151107,"lat":59.5064589,"road":"E18"},{"id":"98711358","lon":14.8048686,"lat":62.274105,"road":"E45"},{"id":"98713251","lon":14.9220511,"lat":62.174538,"road":"E45"},{"id":"98713253","lon":14.9444831,"lat":62.1735838,"road":"E45"},{"id":"98891531","lon":17.2513037,"lat":63.1715788,"road":"90"},{"id":"99197655","lon":11.9858461,"lat":58.3476168,"road":"44"},{"id":"99309040","lon":13.2141214,"lat":59.5104047,"road":"61"},{"id":"99355180","lon":13.1407003,"lat":59.3714228,"road":"E45"},{"id":"99506673","lon":15.7813086,"lat":58.7047816,"road":"51"},{"id":"99835940","lon":16.3909076,"lat":61.3470282,"road":"83"},{"id":"99836971","lon":17.0241068,"lat":61.2971561,"road":"50"},{"id":"99976684","lon":13.1841322,"lat":59.3739718,"road":"E18"},{"id":"100310705","lon":12.989261,"lat":59.6093162,"road":"61"},{"id":"100475874","lon":12.1357831,"lat":59.394193,"road":"E18"},{"id":"100615632","lon":13.9755414,"lat":63.3331564,"road":"E14"},{"id":"100711859","lon":16.1400997,"lat":58.5825814,"road":"E22"},{"id":"101621989","lon":18.6187467,"lat":63.2894167,"road":"E4"},{"id":"101622038","lon":18.620926,"lat":63.2903086,"road":"E4"},{"id":"102658973","lon":14.8207018,"lat":61.6083883,"road":"E45"},{"id":"102658978","lon":14.6716825,"lat":61.7367148,"road":"E45"},{"id":"102658991","lon":14.4535033,"lat":62.0238085,"road":"E45"},{"id":"102658996","lon":14.6741754,"lat":61.815737,"road":"E45"},{"id":"102658997","lon":14.8467814,"lat":61.4953,"road":"E45"},{"id":"102821658","lon":15.3546186,"lat":63.6012878,"road":"E45"},{"id":"103704887","lon":11.9046516,"lat":57.6821871,"road":"E45"},{"id":"103752299","lon":24.0973576,"lat":65.8351585,"road":"E4"},{"id":"104059155","lon":14.2637443,"lat":57.790677,"road":"E4"},{"id":"104685833","lon":17.2162982,"lat":61.9314962,"road":"E4"},{"id":"104693158","lon":17.0841941,"lat":61.7544472,"road":"E4"},{"id":"104707818","lon":17.0784759,"lat":61.746858,"road":"E4"},{"id":"104710011","lon":17.0488846,"lat":61.7142401,"road":"84"},{"id":"104717003","lon":17.0264761,"lat":61.6671854,"road":"E4"},{"id":"104774869","lon":17.000738,"lat":61.6004734,"road":"E4"},{"id":"104774871","lon":16.9979935,"lat":61.594606,"road":"E4"},{"id":"104868650","lon":17.0728991,"lat":61.7137673,"road":"84"},{"id":"105142692","lon":15.8473949,"lat":57.5894316,"road":"23"},{"id":"105437709","lon":17.8105561,"lat":59.4720356,"road":"267"},{"id":"106532364","lon":17.4145115,"lat":62.5173731,"road":"E4"},{"id":"106770596","lon":17.05449,"lat":59.6376103,"road":"55"},{"id":"106811566","lon":18.6506807,"lat":68.4343669,"road":"E10"},{"id":"107091915","lon":21.0100476,"lat":64.8306396,"road":"E4"},{"id":"107091923","lon":21.0083211,"lat":64.8316662,"road":"E4"},{"id":"108436352","lon":18.7668673,"lat":63.3059199,"road":"E4"},{"id":"108985488","lon":17.891578,"lat":59.6474317,"road":"E4"},{"id":"108989115","lon":17.8995083,"lat":59.6310988,"road":"E4"},{"id":"109090701","lon":12.3078052,"lat":58.2864193,"road":"E45"},{"id":"109710648","lon":18.0803661,"lat":59.3011915,"road":"E4"},{"id":"109974251","lon":22.4007178,"lat":67.4241834,"road":"395"},{"id":"110376464","lon":14.3676492,"lat":62.6359036,"road":"E45"},{"id":"110436568","lon":18.0919528,"lat":59.2792213,"road":"73"},{"id":"110463966","lon":19.8374409,"lat":68.0230644,"road":"E10"},{"id":"111283874","lon":15.1521677,"lat":59.2506439,"road":"E18"},{"id":"111598013","lon":15.8636808,"lat":58.7065298,"road":"51"},{"id":"112320644","lon":18.2136443,"lat":59.3145587,"road":"222"},{"id":"112498609","lon":13.6068349,"lat":57.2836348,"road":"27"},{"id":"112501333","lon":13.5519635,"lat":57.3206088,"road":"27"},{"id":"112894922","lon":15.7325836,"lat":58.4475417,"road":"E4"},{"id":"113511055","lon":17.474469,"lat":60.3607657,"road":"E4"},{"id":"113724698","lon":15.018617,"lat":58.5298334,"road":"50"},{"id":"114250765","lon":21.700294,"lat":65.8222795,"road":"97"},{"id":"114460599","lon":12.0795053,"lat":57.9268661,"road":"E45"},{"id":"115972111","lon":11.873658,"lat":57.7056791,"road":"E6"},{"id":"115972115","lon":11.8726531,"lat":57.706534,"road":"E6"},{"id":"116038680","lon":15.6138538,"lat":56.1858479,"road":"28"},{"id":"116038714","lon":15.625886,"lat":56.1921519,"road":"28"},{"id":"116352346","lon":11.9535411,"lat":57.7184309,"road":"E6"},{"id":"116352366","lon":11.9550662,"lat":57.7200056,"road":"E6"},{"id":"116936171","lon":14.1061401,"lat":55.7317338,"road":"19"},{"id":"117340314","lon":15.2356808,"lat":59.2958875,"road":"E18"},{"id":"117503603","lon":18.0077346,"lat":59.4744167,"road":"265"},{"id":"117503979","lon":19.8111641,"lat":66.0137568,"road":"E45"},{"id":"117535848","lon":18.0432088,"lat":59.3855357,"road":"E18"},{"id":"118372962","lon":14.4636323,"lat":63.3138117,"road":"E14"},{"id":"118591706","lon":16.4080147,"lat":60.3501634,"road":"68"},{"id":"118825137","lon":17.9613571,"lat":59.3414187,"road":"279"},{"id":"119253153","lon":12.944717,"lat":55.5547187,"road":"E20"},{"id":"120137170","lon":15.5329298,"lat":62.3798965,"road":"83"},{"id":"120721429","lon":15.0763362,"lat":60.68461,"road":"70"},{"id":"121379169","lon":15.3019032,"lat":58.568308,"road":"34"},{"id":"121486080","lon":18.0101401,"lat":59.3417307,"road":"E4"},{"id":"121830618","lon":13.8652805,"lat":58.3466588,"road":"26"},{"id":"121830620","lon":13.8651794,"lat":58.359358,"road":"26"},{"id":"121962542","lon":16.6334033,"lat":61.7849456,"road":"84"},{"id":"121968258","lon":16.5499574,"lat":61.2475968,"road":"83"},{"id":"121968302","lon":16.3940839,"lat":61.3558208,"road":"50"},{"id":"121991300","lon":17.0811774,"lat":60.7414586,"road":"E4"},{"id":"121995019","lon":15.7634515,"lat":59.9651112,"road":"66"},{"id":"121995023","lon":15.7195652,"lat":59.9011825,"road":"68"},{"id":"122029861","lon":15.6679298,"lat":56.202409,"road":"E22"},{"id":"122819727","lon":13.0203033,"lat":59.2124876,"road":"E45"},{"id":"123373900","lon":20.9041731,"lat":67.1158885,"road":"E10"},{"id":"123545016","lon":17.30464,"lat":59.7392504,"road":"55"},{"id":"124510292","lon":12.7848333,"lat":58.0276657,"road":"E20"},{"id":"124549400","lon":12.7122471,"lat":61.8530586,"road":"70"},{"id":"124744244","lon":12.8705188,"lat":57.7113253,"road":"27"},{"id":"124744246","lon":12.8679273,"lat":57.7112607,"road":"27"},{"id":"124845507","lon":12.9361005,"lat":57.7277285,"road":"42"},{"id":"125308978","lon":15.1181832,"lat":60.8805227,"road":"70"},{"id":"125361530","lon":22.4774338,"lat":68.4425405,"road":"E45"},{"id":"125963896","lon":14.5263683,"lat":62.9136422,"road":"E45"},{"id":"126826505","lon":15.2101754,"lat":59.6240729,"road":"68"},{"id":"128226190","lon":13.5208726,"lat":62.4227903,"road":"84"},{"id":"128915084","lon":14.3807298,"lat":57.717337,"road":"31"},{"id":"128915116","lon":14.2972025,"lat":57.7370041,"road":"31"},{"id":"128915117","lon":14.3140469,"lat":57.7331645,"road":"31"},{"id":"128915121","lon":14.2993408,"lat":57.7365582,"road":"31"},{"id":"129013377","lon":13.8698993,"lat":56.4327728,"road":"15"},{"id":"130584594","lon":13.8635639,"lat":60.8091339,"road":"E45"},{"id":"131393916","lon":18.1210268,"lat":59.4758625,"road":"264"},{"id":"132226410","lon":17.9813569,"lat":59.2405967,"road":"226"},{"id":"132236642","lon":16.9793104,"lat":61.5427853,"road":"E4"},{"id":"132262967","lon":17.0120211,"lat":61.6088147,"road":"E4"},{"id":"132264433","lon":17.0176255,"lat":61.6543711,"road":"E4"},{"id":"132266322","lon":17.0275461,"lat":61.6681796,"road":"E4"},{"id":"132319379","lon":14.5231227,"lat":58.6014486,"road":"49"},{"id":"134886005","lon":14.4539137,"lat":58.0016258,"road":"E4"},{"id":"135075643","lon":17.0224848,"lat":61.2906038,"road":"E4"},{"id":"135078820","lon":17.017816,"lat":61.335054,"road":"E4"},{"id":"135079330","lon":17.0163837,"lat":61.3534356,"road":"E4"},{"id":"135382829","lon":17.851625,"lat":59.4222263,"road":"E18"},{"id":"135382830","lon":17.8557736,"lat":59.4116603,"road":"E18"},{"id":"135743851","lon":18.0184232,"lat":59.302424,"road":"E4"},{"id":"135856103","lon":17.3090427,"lat":58.9026457,"road":"E4"},{"id":"135975924","lon":21.0472672,"lat":64.8862266,"road":"E4"},{"id":"136325302","lon":13.1132373,"lat":55.6180974,"road":"E6"},{"id":"136325308","lon":13.1125787,"lat":55.6193822,"road":"E6"},{"id":"136325660","lon":13.1225728,"lat":55.6158471,"road":"11"},{"id":"136528483","lon":15.881247,"lat":57.3293333,"road":"34"},{"id":"136528484","lon":15.8693902,"lat":57.3318145,"road":"34"},{"id":"136608802","lon":18.0147481,"lat":59.3000335,"road":"E4"},{"id":"136669148","lon":14.8353177,"lat":57.6006898,"road":"31"},{"id":"136708856","lon":17.7866117,"lat":59.4794806,"road":"E18"},{"id":"136764883","lon":13.9683842,"lat":60.4921454,"road":"E16"},{"id":"136769256","lon":13.7100956,"lat":60.6813883,"road":"E45"},{"id":"137655483","lon":14.7539869,"lat":56.8900196,"road":"23"},{"id":"138113318","lon":16.9733113,"lat":66.3797845,"road":"95"},{"id":"138232952","lon":14.7461078,"lat":56.8839272,"road":"23"},{"id":"139393826","lon":17.0883911,"lat":59.2994929,"road":"E20"},{"id":"140489918","lon":17.8508157,"lat":59.4256113,"road":"E18"},{"id":"141434980","lon":15.9155977,"lat":60.0680268,"road":"68"},{"id":"141720400","lon":17.9800285,"lat":59.3334396,"road":"275"},{"id":"141747427","lon":13.6813484,"lat":55.6336166,"road":"11"},{"id":"141784029","lon":17.9901569,"lat":59.3334504,"road":"275"},{"id":"142708006","lon":15.7558947,"lat":57.3880264,"road":"23"},{"id":"142717843","lon":15.5084028,"lat":57.4050274,"road":"47"},{"id":"142821357","lon":21.0534022,"lat":64.2750575,"road":"E4"},{"id":"142821358","lon":21.0468852,"lat":64.2699822,"road":"E4"},{"id":"143334979","lon":12.3117904,"lat":57.1300814,"road":"E6"},{"id":"143481905","lon":14.2506958,"lat":59.7545435,"road":"26"},{"id":"143613605","lon":14.11609,"lat":60.6963662,"road":"26"},{"id":"144834546","lon":20.4424887,"lat":63.8683075,"road":"E4"},{"id":"145612170","lon":16.7763272,"lat":59.3805412,"road":"E20"},{"id":"145774655","lon":13.0919406,"lat":56.9589603,"road":"26"},{"id":"146196149","lon":12.8052656,"lat":56.7784623,"road":"E6"},{"id":"146196150","lon":12.7522976,"lat":56.8044816,"road":"E6"},{"id":"146647095","lon":14.1850672,"lat":56.0210326,"road":"E22"},{"id":"146652987","lon":17.9060792,"lat":59.3984086,"road":"E18"},{"id":"147250740","lon":15.1080906,"lat":56.2155375,"road":"E22"},{"id":"147499277","lon":13.7217168,"lat":55.4274424,"road":"9"},{"id":"147776952","lon":12.0236054,"lat":57.4868271,"road":"158"},{"id":"148458153","lon":14.0728299,"lat":55.9373935,"road":"19"},{"id":"148500437","lon":12.8638085,"lat":55.5695053,"road":"E20"},{"id":"148735964","lon":16.0199347,"lat":57.2185549,"road":"34"},{"id":"149354336","lon":17.9356649,"lat":59.4168405,"road":"E4"},{"id":"149878064","lon":20.0739441,"lat":64.9202238,"road":"370"},{"id":"150242174","lon":14.8581552,"lat":56.9175715,"road":"23"},{"id":"150258122","lon":14.2285923,"lat":57.7662179,"road":"31"},{"id":"150837001","lon":14.7984513,"lat":56.9011072,"road":"23"},{"id":"150945245","lon":13.1325896,"lat":58.3259897,"road":"E20"},{"id":"152991368","lon":14.6378803,"lat":62.0520367,"road":"E45"},{"id":"153309159","lon":11.2553559,"lat":58.9289067,"road":"E6"},{"id":"153888388","lon":17.4864176,"lat":59.5921416,"road":"E18"},{"id":"154205219","lon":19.9177543,"lat":63.6397528,"road":"E4"},{"id":"154351946","lon":19.9990565,"lat":63.6807814,"road":"E4"},{"id":"154415216","lon":21.7572619,"lat":68.0449437,"road":"E45"},{"id":"154485266","lon":22.138045,"lat":68.3167649,"road":"E45"},{"id":"154526815","lon":18.181305,"lat":59.2450518,"road":"229"},{"id":"155039111","lon":16.8579374,"lat":61.7423474,"road":"84"},{"id":"155516572","lon":11.9291092,"lat":57.6460413,"road":null},{"id":"156888620","lon":18.005262,"lat":59.0555509,"road":"73"},{"id":"156888629","lon":17.9675868,"lat":59.0393059,"road":"73"},{"id":"156888654","lon":18.0402239,"lat":59.0623375,"road":"73"},{"id":"157088658","lon":18.0864144,"lat":59.0880363,"road":"73"},{"id":"157151435","lon":20.1882763,"lat":63.7763942,"road":"E4"},{"id":"157567011","lon":17.9429183,"lat":59.369563,"road":"279"},{"id":"157568740","lon":17.9446537,"lat":59.3673963,"road":"279"},{"id":"157742791","lon":12.346084,"lat":63.2884452,"road":"E14"},{"id":"157749053","lon":12.6338521,"lat":63.3632285,"road":"E14"},{"id":"157905308","lon":16.9431855,"lat":61.7336129,"road":"84"},{"id":"157922979","lon":20.9777712,"lat":67.6665906,"road":"E10"},{"id":"158292504","lon":12.2644336,"lat":57.1402162,"road":"41"},{"id":"158304528","lon":13.4073225,"lat":59.4299941,"road":"62"},{"id":"158304532","lon":13.4089072,"lat":59.4269688,"road":"62"},{"id":"158460429","lon":16.4332291,"lat":59.4000702,"road":"E20"},{"id":"158460433","lon":16.4073647,"lat":59.4064633,"road":"E20"},{"id":"158546358","lon":14.5062111,"lat":58.5392913,"road":"49"},{"id":"158583267","lon":17.1631834,"lat":63.8199567,"road":"90"},{"id":"158732431","lon":15.3217503,"lat":58.5540039,"road":"34"},{"id":"158787538","lon":13.5511045,"lat":58.0270922,"road":"46"},{"id":"158828567","lon":12.9375294,"lat":57.7162275,"road":"40"},{"id":"158874983","lon":17.6300226,"lat":60.5166383,"road":"76"},{"id":"158899062","lon":17.4360308,"lat":62.518209,"road":"E4"},{"id":"159011765","lon":18.037266,"lat":59.3989076,"road":"E18"},{"id":"159037280","lon":17.4123463,"lat":60.4637027,"road":"E4"},{"id":"159088368","lon":13.1148887,"lat":59.3461285,"road":"E18"},{"id":"159088373","lon":13.1119107,"lat":59.3451947,"road":"E18"},{"id":"159633563","lon":23.3868102,"lat":67.9317903,"road":"99"},{"id":"159633564","lon":23.3465989,"lat":67.9282017,"road":"99"},{"id":"159978885","lon":18.7976001,"lat":63.9909374,"road":"92"},{"id":"160338672","lon":17.9513536,"lat":58.9203132,"road":"73"},{"id":"160403694","lon":17.6441481,"lat":59.187125,"road":"E4"},{"id":"160403822","lon":17.6858384,"lat":59.1850699,"road":"225"},{"id":"160489663","lon":11.25199,"lat":59.0930716,"road":"E6"},{"id":"160511841","lon":21.1207049,"lat":67.4888348,"road":"E10"},{"id":"160584945","lon":17.3028921,"lat":59.7370021,"road":"55"},{"id":"160599408","lon":16.0118047,"lat":57.1702967,"road":"37"},{"id":"160599409","lon":16.0135049,"lat":57.1710991,"road":"37"},{"id":"160601565","lon":17.6560447,"lat":59.9484263,"road":"E4"},{"id":"161100451","lon":15.3533244,"lat":62.8146567,"road":"E14"},{"id":"161440566","lon":17.9573087,"lat":59.3989651,"road":"E18"},{"id":"162583635","lon":17.0956797,"lat":61.765864,"road":"E4"},{"id":"163989514","lon":13.6044086,"lat":55.8500764,"road":"E22"},{"id":"163989599","lon":13.6461301,"lat":55.8480386,"road":"13"},{"id":"164443974","lon":21.0590447,"lat":64.895332,"road":"E4"},{"id":"164824288","lon":18.5381474,"lat":59.7108118,"road":"E18"},{"id":"164825846","lon":18.5577966,"lat":59.7261704,"road":"E18"},{"id":"165087741","lon":16.43885,"lat":60.5168364,"road":"68"},{"id":"165337726","lon":17.3918406,"lat":59.6199651,"road":"E18"},{"id":"165343060","lon":17.6062939,"lat":60.0731306,"road":"E4"},{"id":"165451269","lon":13.2349195,"lat":55.8632007,"road":"17"},{"id":"165768718","lon":11.8964171,"lat":57.6980366,"road":"E6"},{"id":"165953234","lon":16.0330445,"lat":57.1593855,"road":"34"},{"id":"166097161","lon":13.0355592,"lat":61.6984261,"road":"70"},{"id":"166657336","lon":13.5623452,"lat":59.8563868,"road":"62"},{"id":"166663979","lon":14.5008773,"lat":59.7485889,"road":"63"},{"id":"166663980","lon":14.505924,"lat":59.7502026,"road":"63"},{"id":"166663982","lon":14.9913369,"lat":59.8723519,"road":"63"},{"id":"167772571","lon":17.6068068,"lat":59.8758478,"road":"55"},{"id":"168857305","lon":15.0935647,"lat":58.332465,"road":"50"},{"id":"169363229","lon":11.2774333,"lat":58.7852176,"road":"E6"},{"id":"169363230","lon":11.270877,"lat":58.8847095,"road":"E6"},{"id":"169363233","lon":11.2735475,"lat":58.7772363,"road":"E6"},{"id":"169363240","lon":11.278247,"lat":58.7612253,"road":"E6"},{"id":"169363245","lon":11.2831081,"lat":58.8071568,"road":"E6"},{"id":"169363250","lon":11.2777541,"lat":58.7959204,"road":"E6"},{"id":"170155177","lon":17.094338,"lat":65.0650114,"road":"E45"},{"id":"170275643","lon":14.7122255,"lat":60.4624155,"road":"E16"},{"id":"170571328","lon":15.601732,"lat":57.3351684,"road":"23"},{"id":"170656781","lon":19.9350025,"lat":64.140513,"road":"363"},{"id":"171137554","lon":14.7393279,"lat":60.4575548,"road":"66"},{"id":"171489283","lon":21.2377558,"lat":64.68271,"road":"372"},{"id":"171489284","lon":21.2516859,"lat":64.6755014,"road":"372"},{"id":"172042123","lon":14.0116946,"lat":55.444762,"road":"9"},{"id":"173657134","lon":13.2087258,"lat":55.691901,"road":"E22"},{"id":"174167786","lon":15.7455983,"lat":57.633566,"road":"40"},{"id":"174536361","lon":19.3455089,"lat":64.5344226,"road":"363"},{"id":"174849913","lon":15.6296911,"lat":56.2281611,"road":"28"},{"id":"174849919","lon":15.6178559,"lat":56.2519832,"road":"28"},{"id":"174959046","lon":14.5341316,"lat":59.3251915,"road":"E18"},{"id":"175489283","lon":16.2122053,"lat":56.6364833,"road":"E22"},{"id":"175656168","lon":20.1994593,"lat":63.8561753,"road":"92"},{"id":"175706588","lon":19.0687798,"lat":64.9445077,"road":"365"},{"id":"175759262","lon":16.4678553,"lat":58.7424908,"road":"E4"},{"id":"176837394","lon":14.1892506,"lat":59.7148195,"road":"26"},{"id":"178550779","lon":19.324726,"lat":64.9445912,"road":"365"},{"id":"179176246","lon":20.3324211,"lat":63.8319932,"road":"E4"},{"id":"179183423","lon":12.9494569,"lat":57.7080021,"road":"41"},{"id":"179279090","lon":15.3471414,"lat":57.6328549,"road":"40"},{"id":"179375720","lon":20.6637866,"lat":67.1468168,"road":"E45"},{"id":"179375721","lon":20.8038435,"lat":67.1487319,"road":"E45"},{"id":"179375722","lon":20.6680103,"lat":67.1258918,"road":"E45"},{"id":"180381544","lon":14.670073,"lat":60.4666976,"road":"E16"},{"id":"180758215","lon":12.8887628,"lat":56.7106137,"road":"E6"},{"id":"180758584","lon":12.891848,"lat":56.7125492,"road":"26"},{"id":"181070773","lon":13.089549,"lat":63.3966732,"road":"E14"},{"id":"181098400","lon":13.0769129,"lat":63.4017954,"road":"E14"},{"id":"181514027","lon":13.0344201,"lat":59.5596841,"road":"61"},{"id":"183001818","lon":11.874838,"lat":57.7518356,"road":"E6"},{"id":"184231555","lon":15.7590369,"lat":59.4063983,"road":"E18"},{"id":"184618016","lon":12.9083017,"lat":63.3957872,"road":"E14"},{"id":"185252614","lon":12.1278119,"lat":62.6271952,"road":"84"},{"id":"185584540","lon":17.536282,"lat":60.1592359,"road":"E4"},{"id":"185597998","lon":17.510725,"lat":60.3253017,"road":"E4"},{"id":"185762231","lon":17.6597873,"lat":59.9405393,"road":"E4"},{"id":"185762246","lon":17.6247439,"lat":60.0118763,"road":"E4"},{"id":"186821633","lon":15.5749089,"lat":57.6168426,"road":"40"},{"id":"187006280","lon":15.4209107,"lat":57.6348452,"road":"40"},{"id":"187636462","lon":17.8186967,"lat":59.7407945,"road":"E4"},{"id":"187715095","lon":17.8073545,"lat":59.7540761,"road":"E4"},{"id":"187715107","lon":17.7814897,"lat":59.7781649,"road":"E4"},{"id":"187715130","lon":17.7619628,"lat":59.8051495,"road":"E4"},{"id":"187717954","lon":12.1495226,"lat":57.968423,"road":"E45"},{"id":"187717955","lon":12.1557907,"lat":57.9729903,"road":"E45"},{"id":"187720379","lon":14.089097,"lat":55.9849537,"road":"E22"},{"id":"187725099","lon":17.9005819,"lat":59.6191961,"road":"E4"},{"id":"187922457","lon":12.1574041,"lat":58.0833858,"road":"E45"},{"id":"188664899","lon":15.9002332,"lat":59.444798,"road":"E18"},{"id":"189450668","lon":14.0315268,"lat":61.2553489,"road":"70"},{"id":"190303203","lon":15.0957974,"lat":58.4014582,"road":"50"},{"id":"190585770","lon":16.3905448,"lat":56.956548,"road":"E22"},{"id":"191110749","lon":14.8912315,"lat":63.3829081,"road":"E45"},{"id":"191254007","lon":15.1523609,"lat":59.8006511,"road":"50"},{"id":"191276492","lon":17.7631982,"lat":59.4843607,"road":"E18"},{"id":"191278118","lon":17.8049561,"lat":59.4742152,"road":"E18"},{"id":"191463737","lon":16.258454,"lat":58.9694192,"road":"55"},{"id":"191463752","lon":16.2329872,"lat":58.9602701,"road":"55"},{"id":"191567738","lon":13.073237,"lat":56.1978903,"road":"E4"},{"id":"191567775","lon":13.1135584,"lat":56.142533,"road":"13"},{"id":"191567776","lon":13.0376261,"lat":56.2122236,"road":"13"},{"id":"191619372","lon":14.0408726,"lat":57.0187815,"road":"E4"},{"id":"191640255","lon":12.961989,"lat":56.5042516,"road":"24"},{"id":"191640256","lon":13.1171393,"lat":56.4443451,"road":"24"},{"id":"191646743","lon":12.9158583,"lat":56.6205557,"road":"E6"},{"id":"192653582","lon":18.0469531,"lat":59.3755429,"road":"E18"},{"id":"192653583","lon":18.0456606,"lat":59.3766696,"road":"E18"},{"id":"193293092","lon":14.8621869,"lat":63.3205395,"road":"E45"},{"id":"193293096","lon":14.8615424,"lat":63.3212652,"road":"E45"},{"id":"193299608","lon":14.8694891,"lat":63.312298,"road":"E45"},{"id":"193558223","lon":17.0011753,"lat":64.9037292,"road":"E45"},{"id":"193558225","lon":17.0520075,"lat":64.9485838,"road":"E45"},{"id":"193558226","lon":17.0758079,"lat":64.9998271,"road":"E45"},{"id":"193614267","lon":18.2283684,"lat":59.2926563,"road":null},{"id":"193890840","lon":15.2290822,"lat":59.3617682,"road":"50"},{"id":"193957277","lon":15.1331012,"lat":59.4711875,"road":"50"},{"id":"194486183","lon":19.3572642,"lat":63.5115005,"road":"E4"},{"id":"194687739","lon":17.9988161,"lat":65.5658947,"road":"E45"},{"id":"195423205","lon":15.0179861,"lat":58.5332782,"road":"50"},{"id":"195430441","lon":12.1769513,"lat":58.0235876,"road":"E45"},{"id":"195459648","lon":15.0096071,"lat":59.2435659,"road":"E18"},{"id":"195530197","lon":23.9244374,"lat":66.0646125,"road":"99"},{"id":"195590155","lon":14.5139292,"lat":56.7482559,"road":"23"},{"id":"195999552","lon":17.9419599,"lat":59.3891371,"road":"E18"},{"id":"196179402","lon":12.1761493,"lat":58.0305433,"road":"E45"},{"id":"198178579","lon":17.5153172,"lat":58.9711918,"road":"E4"},{"id":"199096411","lon":13.1620055,"lat":58.3425111,"road":"E20"},{"id":"199098047","lon":18.1532125,"lat":60.3689198,"road":"76"},{"id":"199684903","lon":14.6906719,"lat":59.2813232,"road":"E18"},{"id":"200183473","lon":13.0020886,"lat":55.5657545,"road":null},{"id":"200183475","lon":13.0014024,"lat":55.5639818,"road":null},{"id":"200655719","lon":15.5042365,"lat":58.4529124,"road":"34"},{"id":"201201930","lon":15.016129,"lat":59.049488,"road":"50"},{"id":"202261320","lon":16.4127921,"lat":56.3454171,"road":"136"},{"id":"202594416","lon":18.3996574,"lat":60.1798944,"road":"76"},{"id":"202602717","lon":18.6062686,"lat":59.9586411,"road":"76"},{"id":"202637272","lon":13.4191652,"lat":57.809579,"road":"40"},{"id":"203233899","lon":17.8996638,"lat":62.6133804,"road":"E4"},{"id":"204002552","lon":12.6424772,"lat":60.8854129,"road":"62"},{"id":"204005523","lon":12.5133781,"lat":60.9277233,"road":"62"},{"id":"204025309","lon":13.2462787,"lat":60.4291924,"road":"62"},{"id":"204066378","lon":20.1840474,"lat":67.0619161,"road":"E45"},{"id":"204313307","lon":16.3705128,"lat":64.2562409,"road":"E45"},{"id":"204370037","lon":13.9489557,"lat":55.547657,"road":"11"},{"id":"204469816","lon":17.6333092,"lat":65.2079931,"road":"E45"},{"id":"204469818","lon":17.6355781,"lat":65.2088081,"road":"E45"},{"id":"204469826","lon":17.5809638,"lat":65.3436022,"road":"E45"},{"id":"204474776","lon":17.5399802,"lat":65.51203,"road":"E45"},{"id":"205889183","lon":18.0044017,"lat":59.3258677,"road":"E4"},{"id":"205889184","lon":17.9976753,"lat":59.3193153,"road":"E4"},{"id":"205889186","lon":18.0157785,"lat":59.3056116,"road":"E4"},{"id":"206009509","lon":18.2317689,"lat":59.5638012,"road":"E18"},{"id":"207101841","lon":15.1702536,"lat":59.1134675,"road":"52"},{"id":"207101844","lon":15.1750265,"lat":59.1165299,"road":"52"},{"id":"207107430","lon":15.1772673,"lat":59.1175831,"road":"52"},{"id":"208566601","lon":18.1827818,"lat":63.0053157,"road":"E4"},{"id":"208732302","lon":13.4211852,"lat":57.8092793,"road":"46"},{"id":"209069651","lon":14.5975972,"lat":56.0654074,"road":"E22"},{"id":"209069655","lon":14.4997398,"lat":56.0625928,"road":"E22"},{"id":"209268735","lon":14.6436847,"lat":56.1748489,"road":"15"},{"id":"209323455","lon":16.3493081,"lat":57.9636117,"road":"35"},{"id":"210224844","lon":17.9147241,"lat":59.396365,"road":"E18"},{"id":"210227267","lon":17.9493058,"lat":59.393392,"road":"E18"},{"id":"210641846","lon":12.8347794,"lat":63.4003065,"road":"E14"},{"id":"211687634","lon":13.0587763,"lat":55.5508285,"road":"E6"},{"id":"211946651","lon":12.8482183,"lat":61.2708573,"road":"66"},{"id":"212863812","lon":12.2230468,"lat":63.2648335,"road":"E14"},{"id":"213813725","lon":17.1722097,"lat":59.2439099,"road":"E20"},{"id":"213891910","lon":15.5836025,"lat":57.3176939,"road":"23"},{"id":"213894410","lon":13.226204,"lat":55.6352881,"road":"11"},{"id":"213894413","lon":13.2152278,"lat":55.6295878,"road":"11"},{"id":"214438415","lon":15.6107542,"lat":57.3452551,"road":"23"},{"id":"214784300","lon":18.1682375,"lat":68.4258528,"road":"E10"},{"id":"214806965","lon":15.8459162,"lat":57.585493,"road":"23"},{"id":"214809072","lon":18.7196349,"lat":68.3881611,"road":"E10"},{"id":"216186846","lon":17.5357553,"lat":58.9926666,"road":"E4"},{"id":"216650068","lon":13.1707417,"lat":55.6248138,"road":"11"},{"id":"216653127","lon":13.2757057,"lat":55.6467574,"road":"11"},{"id":"217353281","lon":15.3702019,"lat":63.5440822,"road":"E45"},{"id":"218367152","lon":13.1308215,"lat":62.4514676,"road":"84"},{"id":"218369527","lon":13.5487329,"lat":55.3867669,"road":"9"},{"id":"218369569","lon":13.4826632,"lat":55.382153,"road":"9"},{"id":"218381543","lon":12.9587953,"lat":62.4027086,"road":"84"},{"id":"218924960","lon":17.2843551,"lat":59.8779552,"road":"72"},{"id":"219090587","lon":14.0735869,"lat":55.8972126,"road":"19"},{"id":"219413418","lon":21.0691148,"lat":64.9016088,"road":"E4"},{"id":"219413419","lon":21.0205189,"lat":64.867834,"road":"E4"},{"id":"220232922","lon":13.6192031,"lat":57.2724655,"road":"27"},{"id":"220533699","lon":12.2081898,"lat":57.3213505,"road":"E6"},{"id":"220882957","lon":15.0094386,"lat":60.7283913,"road":"70"},{"id":"220882959","lon":15.0088468,"lat":60.7299795,"road":"70"},{"id":"221131563","lon":11.9984288,"lat":57.724501,"road":"E45"},{"id":"221131564","lon":11.9981266,"lat":57.7254851,"road":"E45"},{"id":"221189925","lon":22.5197401,"lat":68.429899,"road":"99"},{"id":"221327373","lon":21.044331,"lat":64.7352898,"road":"372"},{"id":"221397443","lon":14.7491379,"lat":56.8877686,"road":"23"},{"id":"222217362","lon":11.9827677,"lat":57.7287735,"road":"E6"},{"id":"222217400","lon":11.982997,"lat":57.7274237,"road":"E6"},{"id":"222762478","lon":18.0776356,"lat":62.8790191,"road":"E4"},{"id":"223678687","lon":17.0080043,"lat":59.532353,"road":"55"},{"id":"223678693","lon":16.998106,"lat":59.5126362,"road":"55"},{"id":"223717377","lon":15.6505687,"lat":58.4023663,"road":"35"},{"id":"224904440","lon":14.9013808,"lat":58.2924058,"road":"E4"},{"id":"225090931","lon":15.0131609,"lat":58.554511,"road":"34"},{"id":"226682552","lon":14.7038506,"lat":56.1753396,"road":"E22"},{"id":"227328019","lon":14.521707,"lat":56.274732,"road":"15"},{"id":"227763719","lon":12.8810031,"lat":55.8648617,"road":"E6"},{"id":"227921581","lon":23.167992,"lat":68.1304947,"road":"99"},{"id":"229199242","lon":20.9032748,"lat":67.1054728,"road":"E10"},{"id":"229822076","lon":16.700561,"lat":58.8583645,"road":"52"},{"id":"229888059","lon":14.453319,"lat":63.3164298,"road":"E14"},{"id":"231110545","lon":11.8778891,"lat":57.704597,"road":"E6"},{"id":"231110558","lon":11.8786853,"lat":57.7050841,"road":"155"},{"id":"231342779","lon":19.1334503,"lat":65.6362343,"road":"E45"},{"id":"231574620","lon":14.5775563,"lat":61.0096902,"road":"E45"},{"id":"233530386","lon":17.6456753,"lat":59.1742208,"road":"E4"},{"id":"233568418","lon":14.0201529,"lat":59.6658593,"road":"63"},{"id":"233853391","lon":18.1852266,"lat":68.4270053,"road":"E10"},{"id":"233853393","lon":18.1834256,"lat":68.4267305,"road":"E10"},{"id":"233908522","lon":14.2796693,"lat":59.5394053,"road":"26"},{"id":"233985357","lon":22.1709331,"lat":65.7498427,"road":"E4"},{"id":"234956587","lon":13.5249471,"lat":55.823846,"road":"E22"},{"id":"235479721","lon":12.9353527,"lat":57.6820747,"road":"27"},{"id":"235479722","lon":12.9057451,"lat":57.6989347,"road":"27"},{"id":"235943186","lon":14.8469013,"lat":66.101005,"road":"E12"},{"id":"235953600","lon":15.014469,"lat":58.521617,"road":"50"},{"id":"236109150","lon":18.529586,"lat":59.7371723,"road":"77"},{"id":"237102741","lon":16.3702176,"lat":56.6837335,"road":"137"},{"id":"237503577","lon":18.911709,"lat":63.30512,"road":"E4"},{"id":"237875208","lon":14.6924257,"lat":57.6754469,"road":"31"},{"id":"238413627","lon":17.4022886,"lat":59.0434369,"road":"57"},{"id":"238414968","lon":17.4064621,"lat":59.0443661,"road":"57"},{"id":"238570771","lon":17.1933042,"lat":59.0573658,"road":"57"},{"id":"239711043","lon":22.6318799,"lat":65.9065947,"road":"E4"},{"id":"240322665","lon":14.3556263,"lat":57.7226349,"road":"31"},{"id":"240618690","lon":17.1763288,"lat":59.0600424,"road":"57"},{"id":"241900876","lon":18.364246,"lat":59.6563645,"road":"E18"},{"id":"241916472","lon":15.0162006,"lat":58.524202,"road":"50"},{"id":"243326073","lon":14.5606034,"lat":58.113631,"road":"E4"},{"id":"248297610","lon":16.3656198,"lat":59.4229507,"road":"56"},{"id":"248488218","lon":12.0077429,"lat":59.4651213,"road":"E18"},{"id":"249806416","lon":15.1215078,"lat":59.7132101,"road":"50"},{"id":"250170131","lon":17.3500595,"lat":62.2907277,"road":"E4"},{"id":"250742169","lon":15.1238181,"lat":57.4236113,"road":"47"},{"id":"251733804","lon":17.3681486,"lat":62.2571358,"road":"E4"},{"id":"251841023","lon":17.3715964,"lat":62.2240937,"road":"E4"},{"id":"252031101","lon":11.840648,"lat":59.5074278,"road":"E18"},{"id":"252031104","lon":11.8384399,"lat":59.5073364,"road":"E18"},{"id":"252290606","lon":19.4795758,"lat":65.0961312,"road":"365"},{"id":"254037473","lon":20.8674712,"lat":65.6691235,"road":"94"},{"id":"254063373","lon":20.879759,"lat":65.6677892,"road":"94"},{"id":"254115691","lon":18.1042118,"lat":59.3574031,"road":"277"},{"id":"254229775","lon":17.2820799,"lat":63.9436092,"road":"90"},{"id":"254680315","lon":16.2674153,"lat":61.3288468,"road":"50"},{"id":"254742757","lon":16.7914421,"lat":64.4355176,"road":"E45"},{"id":"256099302","lon":16.4396412,"lat":61.3157297,"road":"83"},{"id":"256282647","lon":13.900597,"lat":55.5074579,"road":"19"},{"id":"256911415","lon":13.8346502,"lat":63.3060947,"road":"E14"},{"id":"257031189","lon":17.0566455,"lat":58.6873705,"road":"53"},{"id":"257584220","lon":15.8882559,"lat":59.4236287,"road":"E20"},{"id":"257584225","lon":15.8826113,"lat":59.4279869,"road":"E18"},{"id":"257838910","lon":13.9721617,"lat":59.3750535,"road":"E18"},{"id":"257838916","lon":13.8152701,"lat":59.3948811,"road":"E18"},{"id":"259656262","lon":19.9329059,"lat":66.0320941,"road":"E45"},{"id":"259734070","lon":11.2577744,"lat":59.0436473,"road":"E6"},{"id":"259734119","lon":11.2474279,"lat":59.07204,"road":"E6"},{"id":"259734132","lon":11.253798,"lat":59.050983,"road":"E6"},{"id":"262406005","lon":16.3070832,"lat":58.4927251,"road":"E22"},{"id":"262472319","lon":17.3851811,"lat":59.6221653,"road":"E18"},{"id":"262472320","lon":17.3835775,"lat":59.6252975,"road":"E18"},{"id":"263310928","lon":16.0861644,"lat":57.719384,"road":"40"},{"id":"263310929","lon":16.0779673,"lat":57.7195744,"road":"40"},{"id":"264026321","lon":18.035718,"lat":65.266585,"road":"363"},{"id":"264257118","lon":23.2585117,"lat":67.2561686,"road":"99"},{"id":"264302036","lon":15.432771,"lat":58.8971087,"road":"51"},{"id":"264466095","lon":22.5121436,"lat":65.8760264,"road":"E4"},{"id":"264940730","lon":12.6928903,"lat":57.5013914,"road":"41"},{"id":"265367950","lon":13.0428965,"lat":60.6139926,"road":"62"},{"id":"265437604","lon":13.1348824,"lat":60.5199333,"road":"62"},{"id":"265907532","lon":15.8926292,"lat":66.75859,"road":"95"},{"id":"265922205","lon":14.8933568,"lat":59.2542211,"road":"E18"},{"id":"266432411","lon":16.3374973,"lat":66.554004,"road":"95"},{"id":"268549465","lon":16.285036,"lat":66.5893449,"road":"95"},{"id":"268727955","lon":13.0455925,"lat":55.5701411,"road":null},{"id":"268727957","lon":13.0447975,"lat":55.5693607,"road":null},{"id":"271389762","lon":19.7784939,"lat":68.1502868,"road":"E10"},{"id":"274007885","lon":16.6150602,"lat":61.7862509,"road":"84"},{"id":"274921791","lon":14.8210918,"lat":56.1872198,"road":"E22"},{"id":"275359306","lon":13.5288372,"lat":62.4262364,"road":"84"},{"id":"277527991","lon":23.450396,"lat":67.4259892,"road":"99"},{"id":"277527993","lon":23.3051227,"lat":67.345166,"road":"99"},{"id":"277635831","lon":23.4748274,"lat":67.7364536,"road":"99"},{"id":"278010624","lon":18.6699584,"lat":64.7368359,"road":"365"},{"id":"278784724","lon":12.8444296,"lat":56.1483161,"road":"E6"},{"id":"278784725","lon":12.8261369,"lat":56.1263265,"road":"E6"},{"id":"279073004","lon":12.6271307,"lat":56.8756656,"road":"E6"},{"id":"279073006","lon":12.6597804,"lat":56.8641406,"road":"E6"},{"id":"279073007","lon":12.6670266,"lat":56.858784,"road":"E6"},{"id":"279073010","lon":12.644495,"lat":56.8691654,"road":"E6"},{"id":"279551810","lon":18.4250636,"lat":59.3107075,"road":"222"},{"id":"280310129","lon":19.4864877,"lat":64.9839295,"road":"370"},{"id":"280736566","lon":12.4704307,"lat":61.0292601,"road":"62"},{"id":"280780590","lon":12.2726657,"lat":59.9182441,"road":"61"},{"id":"280780591","lon":12.2849889,"lat":59.8822293,"road":"61"},{"id":"282629034","lon":18.6947083,"lat":68.402482,"road":"E10"},{"id":"282743865","lon":13.8527821,"lat":57.1622706,"road":"27"},{"id":"282788828","lon":12.1418761,"lat":59.3925938,"road":"E18"},{"id":"282788830","lon":12.1488103,"lat":59.3898108,"road":"E18"},{"id":"282788833","lon":12.6713929,"lat":59.2756762,"road":"E18"},{"id":"282976744","lon":16.9641911,"lat":61.072407,"road":"E4"},{"id":"283641452","lon":16.9405977,"lat":59.2550187,"road":"55"},{"id":"284395939","lon":11.8404991,"lat":57.9780571,"road":"E6"},{"id":"284395943","lon":11.8558879,"lat":57.945753,"road":"E6"},{"id":"284399988","lon":11.9701487,"lat":57.8676732,"road":"E6"},{"id":"284402509","lon":12.0007917,"lat":57.8502548,"road":"E6"},{"id":"285115145","lon":16.3875699,"lat":61.3484936,"road":"50"},{"id":"285211202","lon":16.4032227,"lat":61.3562832,"road":"50"},{"id":"285387087","lon":17.0467763,"lat":61.2088553,"road":"E4"},{"id":"285387090","lon":17.0465125,"lat":61.2098,"road":"E4"},{"id":"285585338","lon":11.9165027,"lat":58.2264737,"road":"E6"},{"id":"285585342","lon":11.9155912,"lat":58.2286283,"road":"E6"},{"id":"286429378","lon":19.4391906,"lat":64.9823005,"road":"365"},{"id":"286666228","lon":14.1513568,"lat":60.0198353,"road":"26"},{"id":"286678433","lon":18.6921153,"lat":64.9033666,"road":"363"},{"id":"287403637","lon":19.8974425,"lat":65.1488508,"road":"95"},{"id":"287403640","lon":20.04231,"lat":65.0649435,"road":"95"},{"id":"287572682","lon":14.585118,"lat":59.8018784,"road":"63"},{"id":"287663186","lon":19.7072451,"lat":65.6516863,"road":"94"},{"id":"287833532","lon":18.8883267,"lat":64.9005669,"road":"365"},{"id":"288468826","lon":11.571853,"lat":58.4964449,"road":"E6"},{"id":"288972704","lon":12.8057933,"lat":58.0227712,"road":"42"},{"id":"289023962","lon":14.0006647,"lat":56.3844321,"road":"15"},{"id":"290043856","lon":11.8799093,"lat":58.2822222,"road":"E6"},{"id":"290069106","lon":11.8970626,"lat":58.2622997,"road":"E6"},{"id":"290069110","lon":11.9114788,"lat":58.2078374,"road":"E6"},{"id":"290237910","lon":21.1061607,"lat":67.4095187,"road":"E10"},{"id":"291064441","lon":22.8169184,"lat":68.3008751,"road":"99"},{"id":"291483897","lon":14.7847688,"lat":64.3473123,"road":"342"},{"id":"291975563","lon":18.009932,"lat":59.3349554,"road":"E4"},{"id":"292422164","lon":23.6260892,"lat":66.3962935,"road":"98"},{"id":"292422166","lon":23.6245859,"lat":66.3975423,"road":"99"},{"id":"292425257","lon":15.0907231,"lat":57.4092853,"road":"28"},{"id":"292515117","lon":23.8984101,"lat":66.8023139,"road":"99"},{"id":"292650097","lon":16.7503513,"lat":62.7578402,"road":"86"},{"id":"293775281","lon":12.5235146,"lat":58.8150755,"road":"E45"},{"id":"294433501","lon":15.5288987,"lat":57.406455,"road":"47"},{"id":"294886596","lon":18.6820747,"lat":59.7691828,"road":"76"},{"id":"296354970","lon":13.3096854,"lat":59.493989,"road":"61"},{"id":"297042445","lon":12.4187828,"lat":57.819177,"road":"E20"},{"id":"297044504","lon":12.4675836,"lat":57.8462612,"road":"E20"},{"id":"297062482","lon":12.5259346,"lat":57.9225497,"road":"E20"},{"id":"297150428","lon":12.782273,"lat":58.0228471,"road":"E20"},{"id":"297167671","lon":12.8887548,"lat":58.1708287,"road":"E20"},{"id":"297429555","lon":15.0054708,"lat":59.0686799,"road":"50"},{"id":"297688812","lon":15.867522,"lat":59.4256003,"road":"E18"},{"id":"297769108","lon":16.0306236,"lat":59.5523724,"road":"E18"},{"id":"297769109","lon":15.9873424,"lat":59.5333245,"road":"E18"},{"id":"297784706","lon":16.1767578,"lat":59.5840889,"road":"E18"},{"id":"297786239","lon":16.2316571,"lat":59.5917563,"road":"E18"},{"id":"297808963","lon":16.2477198,"lat":59.5926867,"road":"E18"},{"id":"297862962","lon":15.1361802,"lat":59.2401964,"road":"E18"},{"id":"297871680","lon":15.3816861,"lat":59.3071851,"road":"E18"},{"id":"297876369","lon":15.4754967,"lat":59.3207149,"road":"E18"},{"id":"297937159","lon":16.8611674,"lat":59.6352221,"road":"E18"},{"id":"297940579","lon":17.0153429,"lat":59.6468401,"road":"E18"},{"id":"298135465","lon":17.2995741,"lat":59.7327751,"road":"55"},{"id":"298290100","lon":17.6474456,"lat":59.9601878,"road":"E4"},{"id":"298501361","lon":15.5184899,"lat":63.8042567,"road":"E45"},{"id":"298506199","lon":15.3659139,"lat":63.639141,"road":"E45"},{"id":"298566210","lon":15.3202958,"lat":61.9802257,"road":"84"},{"id":"299278643","lon":17.9836904,"lat":59.4700252,"road":"265"},{"id":"299605659","lon":14.1742323,"lat":55.7081142,"road":"9"},{"id":"299652398","lon":23.8536689,"lat":66.658388,"road":"99"},{"id":"299685447","lon":17.9249639,"lat":62.7897312,"road":"E4"},{"id":"299685462","lon":17.9180628,"lat":62.7739774,"road":"E4"},{"id":"299685473","lon":17.9192844,"lat":62.7774167,"road":"E4"},{"id":"299685499","lon":17.9390825,"lat":62.7984699,"road":"E4"},{"id":"299685501","lon":17.936892,"lat":62.7969822,"road":"E4"},{"id":"299848404","lon":17.9471561,"lat":62.8033036,"road":"E4"},{"id":"299848405","lon":17.9489073,"lat":62.8043851,"road":"E4"},{"id":"299850243","lon":17.9582318,"lat":62.8103365,"road":"E4"},{"id":"300066595","lon":18.4172888,"lat":63.1577854,"road":"E4"},{"id":"300120022","lon":18.4989967,"lat":63.2136072,"road":"E4"},{"id":"300183415","lon":18.002009,"lat":59.3249607,"road":"E4"},{"id":"300970571","lon":16.6231,"lat":59.9160473,"road":"56"},{"id":"301038952","lon":16.6967184,"lat":59.8339723,"road":"70"},{"id":"302259750","lon":14.2226953,"lat":59.4248881,"road":"26"},{"id":"303438882","lon":12.2801201,"lat":58.4973397,"road":"E45"},{"id":"303554390","lon":15.9223297,"lat":59.3992102,"road":"E20"},{"id":"304046421","lon":12.945374,"lat":57.7438197,"road":"42"},{"id":"304383859","lon":12.8139019,"lat":55.5780707,"road":"E20"},{"id":"304416658","lon":18.2401625,"lat":60.3286962,"road":"76"},{"id":"304416659","lon":18.2051808,"lat":60.3515751,"road":"76"},{"id":"304740188","lon":12.5159524,"lat":57.4115475,"road":"41"},{"id":"305191590","lon":16.0021823,"lat":56.2993501,"road":"E22"},{"id":"305402287","lon":16.5178685,"lat":58.077561,"road":"E22"},{"id":"305792496","lon":16.4221366,"lat":56.6746658,"road":"137"},{"id":"305911312","lon":12.4705782,"lat":58.7383686,"road":"E45"},{"id":"307145897","lon":13.4526564,"lat":59.5953792,"road":"62"},{"id":"307656554","lon":17.3499871,"lat":62.2936141,"road":"E4"},{"id":"307656557","lon":17.3495656,"lat":62.2898984,"road":"E4"},{"id":"309502203","lon":19.7064806,"lat":63.9109141,"road":"92"},{"id":"309635143","lon":12.3170512,"lat":58.3096577,"road":"E45"},{"id":"310111438","lon":12.4049582,"lat":58.5921351,"road":"E45"},{"id":"310403105","lon":16.8180398,"lat":59.0688128,"road":"53"},{"id":"311083165","lon":17.2026624,"lat":66.2539996,"road":"95"},{"id":"311088508","lon":11.999908,"lat":57.7253039,"road":"E45"},{"id":"311088512","lon":12.0036714,"lat":57.7240542,"road":"E45"},{"id":"311253826","lon":17.6428304,"lat":59.1844228,"road":"E4"},{"id":"311663641","lon":13.0836947,"lat":63.3994402,"road":"E14"},{"id":"313005627","lon":17.3458787,"lat":62.2703043,"road":"E4"},{"id":"313157338","lon":14.6481025,"lat":62.0465373,"road":"84"},{"id":"313425414","lon":17.2353546,"lat":58.876829,"road":"E4"},{"id":"313485910","lon":22.1453438,"lat":65.5912757,"road":"E4"},{"id":"313545970","lon":15.1965163,"lat":59.2654357,"road":"E20"},{"id":"315013563","lon":23.6290045,"lat":66.4582672,"road":"99"},{"id":"315013593","lon":23.9300422,"lat":65.811325,"road":"E4"},{"id":"317122290","lon":19.6876111,"lat":63.9029228,"road":"92"},{"id":"317122291","lon":18.1194601,"lat":64.1118804,"road":"92"},{"id":"317809566","lon":13.0229196,"lat":63.4041671,"road":"E14"},{"id":"317816425","lon":20.2993839,"lat":63.8012921,"road":"E4"},{"id":"317902187","lon":20.8417796,"lat":64.0335005,"road":"E4"},{"id":"318001964","lon":16.0563545,"lat":58.6475498,"road":"51"},{"id":"318081525","lon":21.2012428,"lat":64.6935637,"road":"372"},{"id":"318154444","lon":16.9663183,"lat":64.2058187,"road":"92"},{"id":"319129066","lon":12.917973,"lat":63.3956821,"road":"E14"},{"id":"320657519","lon":23.1133581,"lat":66.44815,"road":"98"},{"id":"320790219","lon":23.6456873,"lat":66.2839032,"road":"99"},{"id":"320970753","lon":18.0374763,"lat":59.3547745,"road":"E4"},{"id":"321550516","lon":21.018414,"lat":64.7822724,"road":"E4"},{"id":"322959398","lon":13.0113121,"lat":57.806299,"road":"42"},{"id":"323074601","lon":22.7113545,"lat":66.1250434,"road":"E10"},{"id":"323078790","lon":22.7433209,"lat":66.1328386,"road":"E10"},{"id":"323145424","lon":22.9256178,"lat":66.3854981,"road":"98"},{"id":"323293543","lon":23.3222403,"lat":66.4393951,"road":"98"},{"id":"323324567","lon":23.67074,"lat":66.3811604,"road":"98"},{"id":"323881156","lon":15.814395,"lat":59.6275713,"road":"250"},{"id":"324250808","lon":13.9684957,"lat":58.7954329,"road":"26"},{"id":"324262042","lon":15.0523486,"lat":60.9124265,"road":"70"},{"id":"324703901","lon":11.3183909,"lat":58.733988,"road":"E6"},{"id":"325008571","lon":18.3561961,"lat":64.511917,"road":"365"},{"id":"325045475","lon":19.8198217,"lat":66.6308219,"road":"E45"},{"id":"327126057","lon":15.7938348,"lat":61.0442922,"road":"50"},{"id":"327158695","lon":15.0148055,"lat":58.9430466,"road":"50"},{"id":"328825971","lon":15.0001717,"lat":58.9294733,"road":"50"},{"id":"329760709","lon":15.4688842,"lat":58.4131584,"road":"E4"},{"id":"330946727","lon":15.92954,"lat":61.8075952,"road":"84"},{"id":"331570449","lon":15.9994829,"lat":60.2296112,"road":"69"},{"id":"332115688","lon":23.6607927,"lat":66.3834451,"road":"98"},{"id":"332153792","lon":18.2086008,"lat":59.3156949,"road":"222"},{"id":"332883934","lon":21.1677531,"lat":66.0136282,"road":"97"},{"id":"334167402","lon":15.2264796,"lat":59.3634179,"road":"50"},{"id":"334199603","lon":17.2552342,"lat":60.6467616,"road":"76"},{"id":"335300696","lon":15.107643,"lat":58.3709236,"road":"50"},{"id":"336863837","lon":14.7989333,"lat":58.7782459,"road":"49"},{"id":"337993601","lon":14.8973647,"lat":58.8816808,"road":"50"},{"id":"337996672","lon":14.8967438,"lat":58.8719373,"road":"50"},{"id":"338476894","lon":22.5172198,"lat":66.4597978,"road":"E10"},{"id":"338594895","lon":16.3012693,"lat":60.543936,"road":"E16"},{"id":"339310241","lon":16.5061322,"lat":65.3827051,"road":"E12"},{"id":"339323464","lon":14.1657887,"lat":59.0958664,"road":"26"},{"id":"340453132","lon":13.3288649,"lat":55.9738113,"road":"13"},{"id":"341123437","lon":18.5198408,"lat":59.7082027,"road":"E18"},{"id":"343787140","lon":17.2633925,"lat":63.1613715,"road":"90"},{"id":"343787141","lon":17.2689446,"lat":63.1603571,"road":"90"},{"id":"343787142","lon":17.2805695,"lat":63.1593694,"road":"90"},{"id":"343795261","lon":17.2894031,"lat":63.1593307,"road":"90"},{"id":"345706182","lon":13.783288,"lat":56.622528,"road":"E4"},{"id":"345765969","lon":17.432306,"lat":58.9439044,"road":"E4"},{"id":"350181925","lon":15.8967015,"lat":56.7527703,"road":"31"},{"id":"350362087","lon":14.0995403,"lat":57.3209652,"road":"E4"},{"id":"354589865","lon":16.7982231,"lat":64.7920084,"road":"E45"},{"id":"356023782","lon":13.8546392,"lat":58.3701479,"road":"26"},{"id":"356686813","lon":13.698129,"lat":55.4240827,"road":"9"},{"id":"359946136","lon":16.0254929,"lat":59.0214915,"road":"52"},{"id":"360164713","lon":12.0047043,"lat":57.7612947,"road":"E45"},{"id":"361204262","lon":12.0204391,"lat":57.6507232,"road":"E6"},{"id":"361409966","lon":18.5918044,"lat":65.2364435,"road":"370"},{"id":"361834275","lon":11.8277021,"lat":59.5084947,"road":"E18"},{"id":"361987321","lon":14.0576288,"lat":58.7988541,"road":"E20"},{"id":"362159297","lon":14.093927,"lat":58.8042062,"road":"E20"},{"id":"362669439","lon":11.3719303,"lat":58.708443,"road":"E6"},{"id":"363483059","lon":12.0682737,"lat":57.9232346,"road":"E45"},{"id":"364256007","lon":12.4396046,"lat":59.758942,"road":"61"},{"id":"364585592","lon":16.480125,"lat":59.3901814,"road":"E20"},{"id":"365011423","lon":13.899649,"lat":55.5606346,"road":"11"},{"id":"365011432","lon":13.927259,"lat":55.5722524,"road":"19"},{"id":"366531859","lon":20.988335,"lat":64.8458439,"road":"E4"},{"id":"368458675","lon":14.9552276,"lat":57.6884687,"road":"32"},{"id":"370255938","lon":12.8269656,"lat":55.5751354,"road":"E20"},{"id":"370437535","lon":15.6684333,"lat":58.2107697,"road":"23"},{"id":"376948099","lon":13.239472,"lat":57.8096203,"road":"40"},{"id":"378389263","lon":15.4396763,"lat":59.7508352,"road":"68"},{"id":"378844128","lon":13.0032622,"lat":55.5653335,"road":null},{"id":"378943288","lon":17.597004,"lat":59.1810539,"road":"E20"},{"id":"379537001","lon":17.4378875,"lat":59.1938813,"road":"E20"},{"id":"380991372","lon":16.6416539,"lat":64.3387271,"road":"E45"},{"id":"381053214","lon":16.340532,"lat":59.5579822,"road":"56"},{"id":"381810973","lon":15.1817269,"lat":57.4287308,"road":"47"},{"id":"383582188","lon":12.912593,"lat":57.697349,"road":"27"},{"id":"385125472","lon":17.9195121,"lat":59.4793283,"road":"E4"},{"id":"385624383","lon":13.6068787,"lat":59.4013692,"road":"E18"},{"id":"397065131","lon":16.1998382,"lat":59.759933,"road":"66"},{"id":"397761647","lon":21.5830827,"lat":65.8494838,"road":"97"},{"id":"400512966","lon":15.7096936,"lat":60.9865716,"road":"50"},{"id":"401190412","lon":14.1510071,"lat":61.1467425,"road":"70"},{"id":"401632927","lon":19.1486818,"lat":63.3496793,"road":"E4"},{"id":"401681301","lon":15.513023,"lat":56.7373225,"road":"25"},{"id":"401681316","lon":15.5979244,"lat":56.4750217,"road":"28"},{"id":"401803934","lon":12.5370509,"lat":58.1190223,"road":"42"},{"id":"401850603","lon":14.5236817,"lat":56.3004696,"road":"15"},{"id":"402038914","lon":15.2762552,"lat":56.2241765,"road":"E22"},{"id":"402057777","lon":14.8427282,"lat":56.262771,"road":"29"},{"id":"402214089","lon":15.6150163,"lat":56.188721,"road":"E22"},{"id":"402334995","lon":14.8350751,"lat":56.1766988,"road":"29"},{"id":"402453318","lon":14.9788865,"lat":56.4414778,"road":"29"},{"id":"402453319","lon":14.8831897,"lat":56.3093164,"road":"29"},{"id":"403185217","lon":15.2171019,"lat":56.2232141,"road":"E22"},{"id":"403185671","lon":14.0821819,"lat":57.2531348,"road":"E4"},{"id":"403362740","lon":15.4991088,"lat":63.757313,"road":"E45"},{"id":"403362741","lon":16.4967887,"lat":64.2678373,"road":"E45"},{"id":"403362742","lon":16.507276,"lat":64.2849226,"road":"E45"},{"id":"403362744","lon":16.5099595,"lat":64.2861654,"road":"E45"},{"id":"403478996","lon":14.4194823,"lat":56.9213403,"road":"27"},{"id":"403527686","lon":14.0236956,"lat":57.8539237,"road":"26"},{"id":"403967006","lon":14.1275782,"lat":60.8283615,"road":"E45"},{"id":"404491025","lon":18.7937849,"lat":64.8230625,"road":"365"},{"id":"406139472","lon":15.125291,"lat":60.5583963,"road":"E16"},{"id":"411466474","lon":12.9369367,"lat":58.2980352,"road":"47"},{"id":"414247102","lon":14.0970384,"lat":57.7999098,"road":"26"},{"id":"416519091","lon":12.6257088,"lat":57.9490827,"road":"E20"},{"id":"416898542","lon":23.156757,"lat":67.246861,"road":"395"},{"id":"418390302","lon":16.2728015,"lat":60.1646238,"road":"68"},{"id":"420828793","lon":17.1620686,"lat":62.4581709,"road":"86"},{"id":"420863694","lon":16.2163858,"lat":61.3346234,"road":"50"},{"id":"421305998","lon":16.5277186,"lat":59.0395146,"road":"55"},{"id":"423133188","lon":15.0462831,"lat":58.1939528,"road":"32"},{"id":"423133190","lon":15.0649922,"lat":58.2064566,"road":"32"},{"id":"423849461","lon":14.0892209,"lat":56.0444195,"road":"19"},{"id":"425373012","lon":15.0275717,"lat":56.8644314,"road":"25"},{"id":"425550189","lon":12.6154587,"lat":60.203918,"road":"E16"},{"id":"425563835","lon":15.3239127,"lat":60.4225443,"road":"50"},{"id":"425614989","lon":17.739605,"lat":66.0627654,"road":"95"},{"id":"425628915","lon":13.015904,"lat":60.2134958,"road":"E45"},{"id":"425648077","lon":15.6282144,"lat":57.3520804,"road":"23"},{"id":"425653118","lon":13.1007106,"lat":59.7930248,"road":"E45"},{"id":"425863442","lon":18.1186972,"lat":68.4299202,"road":null},{"id":"426693664","lon":13.6607218,"lat":55.8278571,"road":"13"},{"id":"426733583","lon":13.0112075,"lat":60.2470519,"road":"E45"},{"id":"428689865","lon":12.7120012,"lat":57.5080185,"road":"41"},{"id":"432574180","lon":19.9757434,"lat":64.9325841,"road":"370"},{"id":"432599469","lon":15.8991497,"lat":59.052716,"road":"52"},{"id":"435217990","lon":16.1480904,"lat":61.6679539,"road":"83"},{"id":"435690080","lon":17.0075461,"lat":58.7169587,"road":"53"},{"id":"436109181","lon":13.6263649,"lat":56.2070901,"road":"24"},{"id":"439855713","lon":18.870879,"lat":65.6639167,"road":"95"},{"id":"439874760","lon":15.6363295,"lat":57.9829089,"road":"23"},{"id":"440062824","lon":15.0863697,"lat":65.8180692,"road":"E12"},{"id":"441000022","lon":14.7336205,"lat":56.8632056,"road":"23"},{"id":"441247657","lon":13.6035039,"lat":55.9096064,"road":"13"},{"id":"441252226","lon":14.0953044,"lat":55.8272977,"road":"19"},{"id":"442648563","lon":16.4842662,"lat":57.3380887,"road":"E22"},{"id":"442648564","lon":16.4438173,"lat":57.0596034,"road":"E22"},{"id":"443829823","lon":17.3001685,"lat":60.5085415,"road":"E4"},{"id":"443832771","lon":17.321674,"lat":60.4976045,"road":"E4"},{"id":"443834815","lon":17.3636397,"lat":60.4815639,"road":"E4"},{"id":"444291535","lon":16.6101818,"lat":58.9452172,"road":"221"},{"id":"444291536","lon":16.6077971,"lat":58.953986,"road":"221"},{"id":"444291539","lon":16.8096501,"lat":58.9108472,"road":"53"},{"id":"444800696","lon":16.250395,"lat":59.000418,"road":"52"},{"id":"445251229","lon":16.5537325,"lat":58.2201437,"road":"E22"},{"id":"448957159","lon":15.9887252,"lat":59.0321567,"road":"52"},{"id":"449069820","lon":16.7343755,"lat":59.1246197,"road":"53"},{"id":"449069821","lon":16.7571883,"lat":59.118149,"road":"53"},{"id":"449069822","lon":16.715676,"lat":59.1335406,"road":"53"},{"id":"454619368","lon":16.5435709,"lat":58.7528065,"road":"E4"},{"id":"455573892","lon":16.1015802,"lat":59.236437,"road":"56"},{"id":"455573894","lon":16.1049363,"lat":59.2472359,"road":"56"},{"id":"455573897","lon":16.103731,"lat":59.2458854,"road":"56"},{"id":"455838383","lon":17.0064044,"lat":59.0813393,"road":"57"},{"id":"456266324","lon":17.8021672,"lat":66.0554417,"road":"95"},{"id":"458909644","lon":13.6847075,"lat":56.7554495,"road":"25"},{"id":"460405963","lon":21.2063902,"lat":65.6752221,"road":"94"},{"id":"467531257","lon":15.8085534,"lat":57.3861045,"road":"34"},{"id":"469360942","lon":16.5902658,"lat":63.0326103,"road":"87"},{"id":"469360944","lon":16.5964105,"lat":63.0319388,"road":"87"},{"id":"472080128","lon":15.3880328,"lat":59.0138713,"road":"51"},{"id":"472346286","lon":15.5726061,"lat":58.7431108,"road":"51"},{"id":"472346314","lon":15.4126705,"lat":58.8629281,"road":"51"},{"id":"475311308","lon":16.3835224,"lat":57.9370994,"road":"35"},{"id":"475504672","lon":15.2481527,"lat":60.1554184,"road":"66"},{"id":"475545433","lon":18.1165035,"lat":59.3628638,"road":"277"},{"id":"475652123","lon":14.9489224,"lat":60.3024123,"road":"66"},{"id":"476408003","lon":15.7952632,"lat":61.045982,"road":"50"},{"id":"476408051","lon":15.7549292,"lat":60.8038291,"road":"50"},{"id":"476701797","lon":15.5474423,"lat":60.6627594,"road":"69"},{"id":"476747415","lon":11.2768932,"lat":58.8380262,"road":"E6"},{"id":"477223790","lon":12.286526,"lat":61.8381156,"road":"70"},{"id":"477245852","lon":14.413782,"lat":60.5415131,"road":"E16"},{"id":"477245858","lon":14.4573075,"lat":60.5120692,"road":"E16"},{"id":"477257610","lon":14.1367286,"lat":60.4939744,"road":"E16"},{"id":"477570076","lon":16.9154463,"lat":66.4149755,"road":"95"},{"id":"477570078","lon":16.8400494,"lat":66.438076,"road":"95"},{"id":"477570080","lon":16.5294496,"lat":66.4901343,"road":"95"},{"id":"477661486","lon":11.2323578,"lat":58.977515,"road":"E6"},{"id":"478848650","lon":13.8524038,"lat":56.7374887,"road":"E4"},{"id":"478919134","lon":13.4537687,"lat":56.7395586,"road":"25"},{"id":"479951759","lon":15.0194966,"lat":59.9881708,"road":"50"},{"id":"480019969","lon":15.2331478,"lat":59.6440261,"road":"68"},{"id":"481096773","lon":17.0138819,"lat":63.1202908,"road":"87"},{"id":"481268915","lon":12.3679253,"lat":59.7784251,"road":"61"},{"id":"484172317","lon":18.3528588,"lat":68.4261501,"road":"E10"},{"id":"484172319","lon":18.3004379,"lat":68.423866,"road":"E10"},{"id":"484314781","lon":18.5893411,"lat":68.4415075,"road":"E10"},{"id":"484315621","lon":18.7758947,"lat":68.3593217,"road":"E10"},{"id":"484324255","lon":19.2976394,"lat":68.2900723,"road":"E10"},{"id":"484324258","lon":18.9541238,"lat":68.3464901,"road":"E10"},{"id":"485429942","lon":16.8715332,"lat":63.6893664,"road":"90"},{"id":"485555890","lon":17.155449,"lat":62.4651039,"road":"86"},{"id":"491945936","lon":13.5778791,"lat":60.7285329,"road":"66"},{"id":"494034011","lon":13.9391481,"lat":56.8532079,"road":"E4"},{"id":"496334885","lon":16.0794948,"lat":64.0690777,"road":"E45"},{"id":"501363453","lon":15.5035039,"lat":58.4536211,"road":"34"},{"id":"504403959","lon":14.9157709,"lat":58.893538,"road":"50"},{"id":"506194332","lon":14.2090381,"lat":60.1576908,"road":"26"},{"id":"506194375","lon":14.2107953,"lat":60.1541216,"road":"26"},{"id":"506567036","lon":14.0066428,"lat":60.4907616,"road":"E16"},{"id":"506774431","lon":17.783944,"lat":60.4389254,"road":"76"},{"id":"507020708","lon":20.1116664,"lat":63.97147,"road":"363"},{"id":"508171389","lon":16.5295799,"lat":57.7315271,"road":"E22"},{"id":"508520422","lon":13.7245242,"lat":57.5849611,"road":"26"},{"id":"508520445","lon":13.8887256,"lat":57.7459779,"road":"26"},{"id":"511570362","lon":16.7743553,"lat":61.3211072,"road":"50"},{"id":"513130745","lon":15.6525651,"lat":62.1810443,"road":"83"},{"id":"513130774","lon":15.6575659,"lat":62.1875364,"road":"83"},{"id":"513141685","lon":15.9080449,"lat":62.0277402,"road":"83"},{"id":"513147703","lon":15.8738293,"lat":61.9304987,"road":"83"},{"id":"515058005","lon":15.4178807,"lat":61.9380959,"road":"84"},{"id":"515144112","lon":14.2139441,"lat":56.3813902,"road":"15"},{"id":"526250121","lon":12.6779874,"lat":59.0491429,"road":"E45"},{"id":"527745642","lon":13.5218052,"lat":59.8245488,"road":"62"},{"id":"528862632","lon":12.5939329,"lat":57.4635275,"road":"41"},{"id":"531330929","lon":19.9245455,"lat":67.9902803,"road":"E10"},{"id":"536145531","lon":13.5324522,"lat":57.9846946,"road":"46"},{"id":"537499657","lon":17.4352785,"lat":59.8541391,"road":"72"},{"id":"538973850","lon":17.654311,"lat":65.3091288,"road":"E45"},{"id":"539075227","lon":12.4090244,"lat":58.2545911,"road":"42"},{"id":"541744450","lon":15.5474311,"lat":63.8499937,"road":"E45"},{"id":"541764072","lon":16.3037771,"lat":64.1833066,"road":"E45"},{"id":"541764081","lon":16.281237,"lat":64.1671975,"road":"E45"},{"id":"541764087","lon":16.2755562,"lat":64.1649037,"road":"E45"},{"id":"541764373","lon":21.9848626,"lat":66.7099694,"road":"E10"},{"id":"545830847","lon":14.3101562,"lat":57.4800104,"road":"30"},{"id":"545830849","lon":14.3139649,"lat":57.4767643,"road":"30"},{"id":"545888247","lon":17.7153355,"lat":66.0635056,"road":"95"},{"id":"547146393","lon":16.7111696,"lat":58.7581974,"road":"E4"},{"id":"547146399","lon":16.7312492,"lat":58.7548113,"road":"E4"},{"id":"549959993","lon":13.1117641,"lat":57.7661808,"road":"40"},{"id":"552939140","lon":11.4513447,"lat":58.5838104,"road":"E6"},{"id":"552939706","lon":11.4521554,"lat":58.578365,"road":"E6"},{"id":"552940510","lon":11.4962643,"lat":58.5554859,"road":"E6"},{"id":"554687732","lon":17.9785974,"lat":59.4671003,"road":"265"},{"id":"555544425","lon":17.9706576,"lat":59.4636318,"road":"265"},{"id":"556220864","lon":17.3005828,"lat":63.1593079,"road":"90"},{"id":"556601072","lon":15.1608763,"lat":64.3348216,"road":"342"},{"id":"562043049","lon":13.277054,"lat":58.4847154,"road":"44"},{"id":"563737345","lon":12.7004756,"lat":59.0801003,"road":"E45"},{"id":"566101302","lon":14.1002381,"lat":57.7640596,"road":"26"},{"id":"568460271","lon":11.9294182,"lat":57.7916009,"road":"E6"},{"id":"569134987","lon":13.3223718,"lat":56.2877875,"road":"24"},{"id":"570793778","lon":16.7429013,"lat":64.4156291,"road":"E45"},{"id":"571203996","lon":11.7132837,"lat":58.4326857,"road":"E6"},{"id":"571218322","lon":11.8790068,"lat":58.1105904,"road":"E6"},{"id":"571410434","lon":11.2831152,"lat":58.8083086,"road":"E6"},{"id":"571410442","lon":11.271175,"lat":58.9028934,"road":"E6"},{"id":"571446813","lon":11.2551706,"lat":58.9471267,"road":"E6"},{"id":"571446822","lon":11.240785,"lat":58.957233,"road":"E6"},{"id":"571446828","lon":11.253741,"lat":59.0375509,"road":"E6"},{"id":"571446833","lon":11.2571676,"lat":59.0414784,"road":"E6"},{"id":"571453991","lon":11.2522678,"lat":59.0923393,"road":"E6"},{"id":"571552289","lon":13.0389685,"lat":57.7350488,"road":"40"},{"id":"572220157","lon":13.0571028,"lat":59.2900987,"road":"E18"},{"id":"572541273","lon":12.9544388,"lat":56.4414536,"road":"E6"},{"id":"572558597","lon":12.894903,"lat":56.6899927,"road":"E6"},{"id":"572726950","lon":16.026457,"lat":64.0475571,"road":"E45"},{"id":"577275589","lon":14.9356115,"lat":62.1739699,"road":"E45"},{"id":"584429322","lon":14.2274933,"lat":59.4320343,"road":"26"},{"id":"587886317","lon":12.9010134,"lat":61.8139206,"road":"70"},{"id":"587958359","lon":14.8600504,"lat":57.8174717,"road":"32"},{"id":"588124185","lon":13.9706293,"lat":56.8510225,"road":"25"},{"id":"589515341","lon":17.1528375,"lat":63.8141786,"road":"90"},{"id":"589515372","lon":17.2215473,"lat":63.9040956,"road":"90"},{"id":"591214354","lon":14.498571,"lat":64.3993193,"road":"342"},{"id":"591268177","lon":17.0064372,"lat":65.1979731,"road":"E12"},{"id":"592861229","lon":17.6820633,"lat":66.0650371,"road":"95"},{"id":"607801455","lon":13.6917587,"lat":55.6468267,"road":"13"},{"id":"612784927","lon":19.1796959,"lat":65.0064865,"road":"370"},{"id":"619721945","lon":11.9692901,"lat":57.8687476,"road":"E6"},{"id":"621296229","lon":14.2305187,"lat":58.8664866,"road":"E20"},{"id":"621570772","lon":12.4361345,"lat":61.8101915,"road":"70"},{"id":"623944071","lon":12.4648141,"lat":59.2856186,"road":"E18"},{"id":"624192469","lon":14.4410409,"lat":57.3664071,"road":"30"},{"id":"624192475","lon":14.5200527,"lat":57.3019811,"road":"30"},{"id":"624192477","lon":14.5230549,"lat":57.2748446,"road":"30"},{"id":"629232643","lon":16.5549424,"lat":57.7431101,"road":"E22"},{"id":"630022664","lon":13.2855107,"lat":57.8192887,"road":"40"},{"id":"630022683","lon":13.2948721,"lat":57.8186329,"road":"40"},{"id":"631973572","lon":14.3778821,"lat":57.7180057,"road":"31"},{"id":"637431762","lon":12.4197365,"lat":58.2497688,"road":"42"},{"id":"653032415","lon":17.2420232,"lat":62.3987025,"road":"E14"},{"id":"653032427","lon":17.2386545,"lat":62.3994632,"road":"E14"},{"id":"653639357","lon":18.0010854,"lat":59.3244997,"road":"E4"},{"id":"658141145","lon":18.0248785,"lat":59.3444985,"road":"E20"},{"id":"659016429","lon":17.1648175,"lat":62.3827766,"road":"E14"},{"id":"660967241","lon":13.215863,"lat":56.2574772,"road":"E4"},{"id":"661004225","lon":19.2387272,"lat":68.3015715,"road":"E10"},{"id":"662411117","lon":13.7448903,"lat":63.312165,"road":"E14"},{"id":"663010690","lon":12.7390594,"lat":60.7874314,"road":"62"},{"id":"666260586","lon":17.7015129,"lat":62.5603746,"road":"E4"},{"id":"666522431","lon":12.9412952,"lat":59.1413545,"road":"E45"},{"id":"671155808","lon":14.7992444,"lat":66.1196925,"road":"E12"},{"id":"675467449","lon":17.2651242,"lat":62.0433928,"road":"E4"},{"id":"675544134","lon":12.5953553,"lat":62.5198114,"road":"84"},{"id":"675551658","lon":13.1290282,"lat":62.4509029,"road":"84"},{"id":"682152295","lon":14.1415339,"lat":60.7537164,"road":"26"},{"id":"682163924","lon":13.9568278,"lat":60.8218387,"road":"E45"},{"id":"684029363","lon":13.1012097,"lat":59.3315823,"road":"E18"},{"id":"684542444","lon":13.0981693,"lat":55.6522588,"road":"E6"},{"id":"684542450","lon":13.0986901,"lat":55.6510768,"road":"E6"},{"id":"686475886","lon":20.237643,"lat":67.8663597,"road":"E10"},{"id":"686475888","lon":20.2472465,"lat":67.8638287,"road":"E10"},{"id":"688039065","lon":17.99689,"lat":59.3333697,"road":"275"},{"id":"688039068","lon":18.0110014,"lat":59.3388444,"road":"E4"},{"id":"688134907","lon":13.2784929,"lat":58.4857961,"road":"44"},{"id":"691177809","lon":11.9635622,"lat":57.5625567,"road":"158"},{"id":"697237896","lon":13.9972215,"lat":57.8610348,"road":"26"},{"id":"701284397","lon":15.5882287,"lat":56.5760042,"road":"28"},{"id":"702191016","lon":12.9026993,"lat":59.6664363,"road":"61"},{"id":"707286381","lon":13.2025189,"lat":59.4419939,"road":"E45"},{"id":"723560332","lon":13.8653036,"lat":58.34743,"road":"26"},{"id":"727734969","lon":12.4245447,"lat":58.2202794,"road":"42"},{"id":"730456611","lon":15.2703718,"lat":56.7484548,"road":"25"},{"id":"733266556","lon":16.2071292,"lat":64.1201447,"road":"E45"},{"id":"734235312","lon":18.1096176,"lat":59.4885572,"road":"264"},{"id":"738933451","lon":20.0733097,"lat":66.0627088,"road":"E45"},{"id":"739672911","lon":14.3057417,"lat":60.5448693,"road":"E16"},{"id":"740503987","lon":15.027813,"lat":65.935379,"road":"E12"},{"id":"740503991","lon":15.0322734,"lat":65.9435249,"road":"E12"},{"id":"740793931","lon":20.2680018,"lat":67.861408,"road":"E10"},{"id":"740793936","lon":20.2738771,"lat":67.8599124,"road":"E10"},{"id":"741227968","lon":13.1404318,"lat":57.6086278,"road":"27"},{"id":"749838880","lon":14.9788035,"lat":63.3972249,"road":"E45"},{"id":"755586408","lon":16.3834626,"lat":56.9539018,"road":"34"},{"id":"758576740","lon":18.0099693,"lat":59.3424792,"road":"E4"},{"id":"759534517","lon":21.6383236,"lat":67.6665682,"road":"395"},{"id":"759534519","lon":21.6726056,"lat":67.6673336,"road":"395"},{"id":"764204035","lon":14.8484498,"lat":62.2194873,"road":"E45"},{"id":"768248027","lon":15.3158784,"lat":59.0643442,"road":"51"},{"id":"771596485","lon":14.9715361,"lat":56.525383,"road":"27"},{"id":"772215717","lon":18.5901338,"lat":59.903077,"road":"76"},{"id":"774609763","lon":12.9021415,"lat":59.132715,"road":"E45"},{"id":"776349113","lon":17.3223817,"lat":64.0858006,"road":"90"},{"id":"792269061","lon":18.2486964,"lat":65.1733564,"road":"363"},{"id":"793077711","lon":18.7820203,"lat":65.161404,"road":"370"},{"id":"797704399","lon":13.3375443,"lat":56.2813183,"road":"E4"},{"id":"798460368","lon":13.7640514,"lat":56.6164515,"road":"E4"},{"id":"802194829","lon":17.087162,"lat":58.7933436,"road":"E4"},{"id":"803873923","lon":18.0128383,"lat":59.3067309,"road":"E4"},{"id":"804598821","lon":18.0423842,"lat":59.3838772,"road":"E18"},{"id":"806790031","lon":17.851169,"lat":64.1557123,"road":"92"},{"id":"806876696","lon":14.121592,"lat":62.1249186,"road":"84"},{"id":"810274734","lon":13.0287117,"lat":57.6687863,"road":"27"},{"id":"810858429","lon":12.8370619,"lat":57.5708835,"road":"41"},{"id":"820450156","lon":12.9455214,"lat":55.5550902,"road":"E20"},{"id":"822659557","lon":14.587297,"lat":59.3235382,"road":"E18"},{"id":"822910041","lon":15.1014247,"lat":59.2419551,"road":"E18"},{"id":"824453120","lon":14.5286636,"lat":56.2586233,"road":"15"},{"id":"832042233","lon":13.328071,"lat":58.5097947,"road":"44"},{"id":"832386357","lon":16.8770236,"lat":61.7397467,"road":"84"},{"id":"835437411","lon":20.0512088,"lat":63.9916465,"road":"363"},{"id":"835437413","lon":20.0389724,"lat":63.9936922,"road":"363"},{"id":"842797471","lon":17.3637655,"lat":64.1655818,"road":"92"},{"id":"842801859","lon":17.3734744,"lat":64.1497282,"road":"90"},{"id":"842839660","lon":13.4178283,"lat":60.4985939,"road":"E45"},{"id":"843226431","lon":19.9957956,"lat":66.0351533,"road":"E45"},{"id":"844079383","lon":15.5981779,"lat":65.5362879,"road":"E12"},{"id":"844807610","lon":18.9296327,"lat":59.7192832,"road":"E18"},{"id":"846420321","lon":17.2953218,"lat":65.168186,"road":"E45"},{"id":"848775682","lon":16.5280729,"lat":64.2489599,"road":"92"},{"id":"851396861","lon":21.0906533,"lat":67.3685432,"road":"E10"},{"id":"851558239","lon":16.5922062,"lat":62.4191183,"road":"E14"},{"id":"852696587","lon":21.1522758,"lat":64.7137747,"road":"372"},{"id":"856111490","lon":17.571909,"lat":62.5425113,"road":"E4"},{"id":"859227047","lon":17.6718308,"lat":62.9946618,"road":"90"},{"id":"868021842","lon":12.641974,"lat":58.3479532,"road":"44"},{"id":"870658075","lon":17.214193,"lat":65.0583677,"road":"E12"},{"id":"871999151","lon":13.6698556,"lat":55.8023302,"road":"13"},{"id":"877786119","lon":15.7545491,"lat":57.8075977,"road":"23"},{"id":"879800601","lon":16.3168675,"lat":61.5767748,"road":"83"},{"id":"879812557","lon":16.1607411,"lat":61.753383,"road":"83"},{"id":"888350674","lon":18.0136558,"lat":64.8307952,"road":"E12"},{"id":"903382251","lon":16.6842189,"lat":64.3545714,"road":"E45"},{"id":"904184090","lon":15.065985,"lat":65.9844607,"road":"E12"},{"id":"904184092","lon":15.08577,"lat":66.0232144,"road":"E12"},{"id":"904184094","lon":14.8488807,"lat":66.0998356,"road":"E12"},{"id":"904297247","lon":15.5329019,"lat":65.6021498,"road":"E12"},{"id":"904465381","lon":16.2734409,"lat":65.4295994,"road":"E12"},{"id":"904465391","lon":15.9519511,"lat":65.4855867,"road":"E12"},{"id":"904465394","lon":15.7795191,"lat":65.4979115,"road":"E12"},{"id":"905306008","lon":17.1171916,"lat":64.9766804,"road":"E45"},{"id":"905530037","lon":17.5741532,"lat":65.1855566,"road":"E45"},{"id":"905530041","lon":17.4613131,"lat":65.1848289,"road":"E45"},{"id":"906060738","lon":17.4604859,"lat":65.042305,"road":"E12"},{"id":"906784246","lon":14.3810873,"lat":60.8949923,"road":"E45"},{"id":"907086132","lon":16.9190187,"lat":64.8232353,"road":"E45"},{"id":"907261383","lon":17.0394506,"lat":64.3394434,"road":"90"},{"id":"907631960","lon":18.2097293,"lat":59.3154749,"road":"222"},{"id":"910748475","lon":18.2249364,"lat":64.7246302,"road":"E12"},{"id":"910918133","lon":18.6846666,"lat":64.5901006,"road":"E12"},{"id":"911114953","lon":18.5431669,"lat":64.9841892,"road":"363"},{"id":"911149073","lon":19.0400897,"lat":64.7679074,"road":"363"},{"id":"911149076","lon":19.2599776,"lat":64.6715978,"road":"363"},{"id":"911183920","lon":18.7538508,"lat":64.8152618,"road":"365"},{"id":"911183921","lon":18.7264613,"lat":64.772948,"road":"365"},{"id":"911201950","lon":18.9268901,"lat":64.80993,"road":"363"},{"id":"911201959","lon":18.7332034,"lat":64.878468,"road":"363"},{"id":"911249264","lon":18.1054167,"lat":64.4366277,"road":"365"},{"id":"911249269","lon":17.9718034,"lat":64.3731302,"road":"365"},{"id":"911257201","lon":18.5963273,"lat":64.5666401,"road":"365"},{"id":"911257203","lon":18.517978,"lat":64.5569865,"road":"365"},{"id":"911257205","lon":18.4454498,"lat":64.5257271,"road":"365"},{"id":"911257211","lon":18.3440663,"lat":64.5111562,"road":"365"},{"id":"911257215","lon":18.2516814,"lat":64.4817629,"road":"365"},{"id":"911257217","lon":18.18195,"lat":64.4710553,"road":"365"},{"id":"915067321","lon":23.9193714,"lat":66.8148719,"road":"99"},{"id":"916146046","lon":23.7857596,"lat":66.5473471,"road":"99"},{"id":"916304888","lon":23.7284595,"lat":66.5096713,"road":"99"},{"id":"917581826","lon":23.6227287,"lat":66.4029596,"road":"99"},{"id":"917581830","lon":23.6275097,"lat":66.4194361,"road":"99"},{"id":"921805777","lon":16.1284744,"lat":56.6876941,"road":"25"},{"id":"921805790","lon":16.0923575,"lat":56.7050756,"road":"25"},{"id":"922748455","lon":23.4761079,"lat":66.4057136,"road":"98"},{"id":"927746146","lon":13.8950311,"lat":55.9482333,"road":"E22"},{"id":"927746148","lon":13.9123516,"lat":55.9516099,"road":"E22"},{"id":"933028170","lon":12.6083571,"lat":56.8836776,"road":"E6"},{"id":"933797910","lon":14.2348612,"lat":60.4211967,"road":"26"},{"id":"939801421","lon":16.3200437,"lat":60.0887852,"road":"70"},{"id":"943496910","lon":17.0007412,"lat":58.7407195,"road":"53"},{"id":"945258679","lon":17.5570723,"lat":62.5388908,"road":"E4"},{"id":"946125874","lon":20.3729512,"lat":64.8970778,"road":"95"},{"id":"951423327","lon":14.2667395,"lat":60.8478074,"road":"E45"},{"id":"953170053","lon":18.2243637,"lat":59.3138106,"road":"222"},{"id":"954694151","lon":16.579544,"lat":60.5983091,"road":"E16"},{"id":"954694170","lon":16.6121733,"lat":60.6097408,"road":"E16"},{"id":"954724977","lon":16.5367604,"lat":60.5780426,"road":"E16"},{"id":"958436571","lon":17.9112918,"lat":58.9777157,"road":"225"},{"id":"958794493","lon":15.744657,"lat":60.5926721,"road":"E16"},{"id":"962921405","lon":13.5163376,"lat":59.8195726,"road":"62"},{"id":"968526456","lon":16.3097354,"lat":58.4888173,"road":"E22"},{"id":"968886099","lon":15.6616145,"lat":60.3839057,"road":"70"},{"id":"968940508","lon":12.3202098,"lat":57.2381377,"road":"41"},{"id":"969522415","lon":16.0146202,"lat":60.2596716,"road":"70"},{"id":"969579669","lon":16.2031326,"lat":60.152523,"road":"70"},{"id":"969935628","lon":13.4112311,"lat":58.5115076,"road":"44"},{"id":"970651764","lon":17.8989013,"lat":64.3524484,"road":"365"},{"id":"972656135","lon":15.9084376,"lat":59.479557,"road":"E18"},{"id":"972656139","lon":15.9197406,"lat":59.492025,"road":"E18"},{"id":"972656141","lon":15.9260563,"lat":59.4959889,"road":"E18"},{"id":"972656157","lon":15.8982145,"lat":59.4612343,"road":"E18"},{"id":"973282853","lon":20.2206276,"lat":63.8580755,"road":"92"},{"id":"974296375","lon":16.1820835,"lat":59.4161843,"road":"E20"},{"id":"974296537","lon":16.2674881,"lat":59.4044188,"road":"E20"},{"id":"974296574","lon":16.2514226,"lat":59.4059584,"road":"E20"},{"id":"974296585","lon":16.1377719,"lat":59.4131816,"road":"E20"},{"id":"974296616","lon":16.0802189,"lat":59.4231671,"road":"250"},{"id":"974374782","lon":17.1025612,"lat":65.0782258,"road":"E45"},{"id":"974925306","lon":15.8125722,"lat":59.6276751,"road":"250"},{"id":"974966740","lon":17.1227223,"lat":62.5551567,"road":"86"},{"id":"975166532","lon":15.8614312,"lat":59.5871771,"road":"250"},{"id":"976015893","lon":15.9149813,"lat":59.5500292,"road":"250"},{"id":"976015906","lon":15.9519544,"lat":59.536454,"road":"250"},{"id":"976016010","lon":15.9333565,"lat":59.542992,"road":"250"},{"id":"976092451","lon":15.9898159,"lat":59.4769755,"road":"250"},{"id":"976671282","lon":15.9546092,"lat":59.5155905,"road":"E18"},{"id":"977924246","lon":17.1025378,"lat":60.6673121,"road":"E4"},{"id":"978403901","lon":12.3070613,"lat":58.3165221,"road":"E45"},{"id":"980853784","lon":17.1876062,"lat":62.3905853,"road":"E14"},{"id":"981507448","lon":14.0989518,"lat":59.3301672,"road":"E18"},{"id":"982157465","lon":13.5462044,"lat":60.5622427,"road":"E45"},{"id":"983865095","lon":14.450582,"lat":62.5064252,"road":"E45"},{"id":"984261604","lon":15.7325729,"lat":62.5387475,"road":"83"},{"id":"984753612","lon":20.24305,"lat":63.8128547,"road":"E12"},{"id":"986287519","lon":15.5363298,"lat":59.7736838,"road":"68"},{"id":"986584540","lon":17.1535506,"lat":66.302495,"road":"95"},{"id":"986584553","lon":17.4450138,"lat":66.1156553,"road":"95"},{"id":"986584557","lon":17.6148059,"lat":66.0701028,"road":"95"},{"id":"987339047","lon":22.0278434,"lat":65.5905246,"road":"E4"},{"id":"987418017","lon":23.1294953,"lat":65.8523086,"road":"E4"},{"id":"987432638","lon":16.891376,"lat":63.0778759,"road":"87"},{"id":"987800029","lon":21.5947122,"lat":65.5974202,"road":"94"},{"id":"987912311","lon":21.9965149,"lat":65.582997,"road":"E4"},{"id":"988251699","lon":21.7332084,"lat":65.5751583,"road":"94"},{"id":"989680218","lon":16.2388987,"lat":59.719147,"road":"66"},{"id":"989680221","lon":16.2460621,"lat":59.7083106,"road":"66"},{"id":"989680291","lon":16.267259,"lat":59.6843547,"road":"66"},{"id":"990973148","lon":13.3779001,"lat":63.3254113,"road":"E14"},{"id":"991664083","lon":15.7852597,"lat":60.017697,"road":"68"},{"id":"991664094","lon":15.8023233,"lat":59.9990819,"road":"68"},{"id":"991664098","lon":15.7923475,"lat":60.0011956,"road":"68"},{"id":"991664099","lon":15.7889907,"lat":60.0041024,"road":"68"},{"id":"991707141","lon":17.9795664,"lat":62.8414722,"road":"E4"},{"id":"991778057","lon":18.0927775,"lat":62.8992468,"road":"E4"},{"id":"991853390","lon":18.0853747,"lat":62.8839247,"road":"E4"},{"id":"991876793","lon":18.0405602,"lat":62.8693651,"road":"E4"},{"id":"991922316","lon":15.8148314,"lat":59.9877709,"road":"68"},{"id":"992143643","lon":17.0954205,"lat":62.5743439,"road":"86"},{"id":"992679033","lon":22.2001782,"lat":65.8102797,"road":"E4"},{"id":"992712118","lon":15.8466282,"lat":59.9540042,"road":"66"},{"id":"993680661","lon":15.8833179,"lat":61.1566315,"road":"50"},{"id":"993680663","lon":15.8817511,"lat":61.160386,"road":"50"},{"id":"993680665","lon":15.8829673,"lat":61.1686876,"road":"50"},{"id":"994046440","lon":13.5831286,"lat":60.6030213,"road":"E45"},{"id":"994889355","lon":15.8146666,"lat":60.0373176,"road":"68"},{"id":"994938935","lon":14.1998415,"lat":55.5193177,"road":"9"},{"id":"995208959","lon":14.1350677,"lat":57.7555387,"road":"40"},{"id":"996879314","lon":15.9220029,"lat":60.0722995,"road":"68"},{"id":"997081214","lon":21.8558442,"lat":65.6820397,"road":"97"},{"id":"997732964","lon":15.6798127,"lat":58.1370358,"road":"23"},{"id":"998009962","lon":19.4694434,"lat":65.8872573,"road":"E45"},{"id":"998214593","lon":18.656373,"lat":65.6072963,"road":"E45"},{"id":"998228570","lon":17.195762,"lat":62.3941538,"road":"E14"},{"id":"998326123","lon":18.5923149,"lat":65.7457104,"road":"95"},{"id":"998565131","lon":19.3692492,"lat":65.5785772,"road":"94"},{"id":"999268908","lon":19.5349829,"lat":65.2476558,"road":"365"},{"id":"999535151","lon":16.5250212,"lat":59.9259699,"road":"70"},{"id":"999535152","lon":16.502518,"lat":59.946617,"road":"70"},{"id":"999535153","lon":16.4909874,"lat":59.9517173,"road":"70"},{"id":"1000538586","lon":16.4603061,"lat":59.9807816,"road":"70"},{"id":"1000538815","lon":16.7282471,"lat":59.9317677,"road":"56"},{"id":"1000538816","lon":16.7140519,"lat":59.9288106,"road":"56"},{"id":"1000752548","lon":20.294302,"lat":65.679466,"road":"94"},{"id":"1000905110","lon":21.1609352,"lat":65.672619,"road":"94"},{"id":"1001602756","lon":19.5697391,"lat":64.3174339,"road":"363"},{"id":"1001842759","lon":19.4044535,"lat":64.9873835,"road":"370"},{"id":"1001883868","lon":19.4074893,"lat":65.0270885,"road":"365"},{"id":"1002052465","lon":15.7538156,"lat":60.5924227,"road":"E16"},{"id":"1002052467","lon":15.7553092,"lat":60.5918023,"road":"E16"},{"id":"1002052469","lon":15.7562239,"lat":60.5913069,"road":"E16"},{"id":"1002184476","lon":13.6268921,"lat":60.6446014,"road":"E45"},{"id":"1002472728","lon":19.9557,"lat":66.5743008,"road":"97"},{"id":"1002472747","lon":23.6821426,"lat":67.0471974,"road":"99"},{"id":"1002472758","lon":19.863532,"lat":66.7660853,"road":"E45"},{"id":"1002793763","lon":16.5379524,"lat":59.8585513,"road":"56"},{"id":"1003399172","lon":13.1764451,"lat":56.3704923,"road":"24"},{"id":"1003548485","lon":16.7178888,"lat":59.8328807,"road":"70"},{"id":"1003548493","lon":16.633573,"lat":59.8601884,"road":"70"},{"id":"1004704760","lon":14.1757194,"lat":64.4774913,"road":"342"},{"id":"1004704772","lon":14.3141761,"lat":64.4324963,"road":"342"},{"id":"1004704779","lon":14.940365,"lat":64.3424842,"road":"342"},{"id":"1004704796","lon":14.5112007,"lat":64.3958022,"road":"342"},{"id":"1004792418","lon":15.7211396,"lat":60.9113023,"road":"50"},{"id":"1004792434","lon":15.697847,"lat":60.9788037,"road":"50"},{"id":"1005242657","lon":16.862598,"lat":63.4854556,"road":"90"},{"id":"1005243503","lon":16.5759728,"lat":59.6971815,"road":"56"},{"id":"1005243504","lon":16.5759486,"lat":59.6953582,"road":"56"},{"id":"1006236964","lon":16.3526275,"lat":59.6633405,"road":"66"},{"id":"1006792130","lon":12.6974427,"lat":58.3573583,"road":"47"},{"id":"1006792139","lon":12.6901112,"lat":58.3576516,"road":"44"},{"id":"1006854438","lon":15.1921968,"lat":56.2174802,"road":"E22"},{"id":"1006863751","lon":13.0816785,"lat":58.3010814,"road":"E20"},{"id":"1007114585","lon":16.3535095,"lat":59.5806216,"road":"56"},{"id":"1007229664","lon":17.0304387,"lat":62.3623051,"road":"E14"},{"id":"1007229668","lon":17.0211347,"lat":62.3617127,"road":"E14"},{"id":"1007229673","lon":16.9035286,"lat":62.3711855,"road":"E14"},{"id":"1007801702","lon":16.3161276,"lat":59.4585672,"road":"56"},{"id":"1008032532","lon":13.8762888,"lat":58.2076797,"road":"26"},{"id":"1008744327","lon":15.0527724,"lat":56.2084766,"road":"E22"},{"id":"1008919461","lon":14.6750491,"lat":56.167982,"road":"15"},{"id":"1008984497","lon":14.6596292,"lat":56.1166068,"road":"E22"},{"id":"1009618016","lon":16.44691,"lat":63.0926125,"road":"87"},{"id":"1009722111","lon":15.4490828,"lat":64.2451841,"road":"342"},{"id":"1009774016","lon":15.6827563,"lat":64.1434833,"road":"342"},{"id":"1010002554","lon":16.4214789,"lat":59.592343,"road":"E18"},{"id":"1010228511","lon":15.684363,"lat":63.1663374,"road":"87"},{"id":"1010228533","lon":15.8093644,"lat":63.1681291,"road":"87"},{"id":"1010228534","lon":15.8103921,"lat":63.1686425,"road":"87"},{"id":"1010421388","lon":12.4308536,"lat":58.2016944,"road":"42"},{"id":"1011021676","lon":11.2696224,"lat":58.9085488,"road":"E6"},{"id":"1011089955","lon":16.2939006,"lat":63.1493181,"road":"87"},{"id":"1011347126","lon":14.9984411,"lat":59.8323103,"road":"63"},{"id":"1011441850","lon":15.0001192,"lat":59.8338004,"road":"63"},{"id":"1011565517","lon":14.6978316,"lat":59.8067994,"road":"63"},{"id":"1014337555","lon":16.5057936,"lat":59.6165527,"road":"E18"},{"id":"1014631161","lon":16.0790642,"lat":56.4473661,"road":"E22"},{"id":"1014982186","lon":17.5970443,"lat":64.2770646,"road":"365"},{"id":"1015090167","lon":17.3368074,"lat":62.441634,"road":"E4"},{"id":"1015634373","lon":12.865099,"lat":58.1465867,"road":"E20"},{"id":"1017178752","lon":16.4836308,"lat":57.1264825,"road":"E22"},{"id":"1017634702","lon":16.4427279,"lat":57.8326866,"road":"E22"},{"id":"1017969261","lon":21.818515,"lat":65.7016488,"road":"97"},{"id":"1017986957","lon":16.8307742,"lat":59.0792459,"road":"57"},{"id":"1018551174","lon":16.5303935,"lat":59.6239754,"road":"E18"},{"id":"1019686339","lon":15.3544298,"lat":63.599983,"road":"E45"},{"id":"1020755941","lon":16.005379,"lat":58.2013113,"road":"35"},{"id":"1022919182","lon":11.9567259,"lat":57.7216078,"road":"E6"},{"id":"1022940101","lon":11.8740331,"lat":57.7502741,"road":"E6"},{"id":"1023361688","lon":11.998246,"lat":57.7239638,"road":"E45"},{"id":"1023361695","lon":12.0012199,"lat":57.7249965,"road":"E45"},{"id":"1023361697","lon":12.0047157,"lat":57.7236944,"road":"E6"},{"id":"1023578523","lon":11.9987789,"lat":57.6905387,"road":"40"},{"id":"1025814496","lon":16.6618999,"lat":59.620435,"road":"E18"},{"id":"1026399274","lon":14.7660939,"lat":59.7928036,"road":"63"},{"id":"1028510665","lon":17.9337137,"lat":58.9969346,"road":"73"},{"id":"1030634777","lon":15.5734108,"lat":60.5513956,"road":"E16"},{"id":"1030634786","lon":15.571401,"lat":60.5500524,"road":"E16"},{"id":"1035285390","lon":15.1938175,"lat":59.6182538,"road":"68"},{"id":"1035464699","lon":14.9168423,"lat":57.6390537,"road":"40"},{"id":"1038270268","lon":15.1416804,"lat":59.4430158,"road":"50"},{"id":"1038270311","lon":15.1777638,"lat":59.4227637,"road":"50"},{"id":"1038292309","lon":19.6839422,"lat":66.4290197,"road":"E45"},{"id":"1039990910","lon":15.5712637,"lat":59.3614604,"road":"E18"},{"id":"1039991033","lon":15.5913785,"lat":59.3730233,"road":"E18"},{"id":"1039991035","lon":15.4910746,"lat":59.3249823,"road":"E18"},{"id":"1039991036","lon":15.5182932,"lat":59.3305658,"road":"E18"},{"id":"1039991037","lon":15.5300117,"lat":59.3339431,"road":"E18"},{"id":"1040344702","lon":20.1435103,"lat":63.8297679,"road":"E12"},{"id":"1040588128","lon":15.4208413,"lat":59.3110133,"road":"E18"},{"id":"1040588130","lon":15.2878928,"lat":59.3076605,"road":"E18"},{"id":"1040737470","lon":17.373461,"lat":62.213662,"road":"E4"},{"id":"1040813406","lon":15.2072724,"lat":59.3932267,"road":"50"},{"id":"1041167817","lon":15.2364455,"lat":59.3526662,"road":"50"},{"id":"1043398295","lon":15.2296886,"lat":59.3165573,"road":"50"},{"id":"1043398297","lon":15.2292309,"lat":59.3001318,"road":"50"},{"id":"1043398298","lon":15.228831,"lat":59.3120358,"road":"50"},{"id":"1044355386","lon":15.2174053,"lat":59.2848652,"road":"E20"},{"id":"1044355387","lon":15.223253,"lat":59.2888651,"road":"E20"},{"id":"1044476243","lon":14.3347473,"lat":57.7290864,"road":"31"},{"id":"1044476259","lon":14.3659163,"lat":57.720723,"road":"31"},{"id":"1050509804","lon":15.2264236,"lat":59.2933191,"road":"E20"},{"id":"1050509832","lon":15.2140695,"lat":59.2950822,"road":"E18"},{"id":"1050509834","lon":15.2232566,"lat":59.2955538,"road":"E18"},{"id":"1054061051","lon":11.8610707,"lat":57.7146261,"road":"E6"},{"id":"1054061053","lon":11.8581238,"lat":57.7102495,"road":"E6"},{"id":"1054064617","lon":11.8590311,"lat":57.7053252,"road":"E6"},{"id":"1056369753","lon":15.1917445,"lat":59.2646488,"road":"E20"},{"id":"1056440903","lon":15.8765954,"lat":56.7327826,"road":"25"},{"id":"1056440928","lon":15.7515676,"lat":56.7075919,"road":"25"},{"id":"1064159290","lon":13.4742789,"lat":58.4592258,"road":"E20"},{"id":"1067331099","lon":11.9804191,"lat":57.7267456,"road":"E6"},{"id":"1067331147","lon":11.9845301,"lat":57.7278475,"road":"E6"},{"id":"1067652433","lon":14.9423056,"lat":59.2463599,"road":"E18"},{"id":"1067652434","lon":14.981505,"lat":59.2457811,"road":"E18"},{"id":"1068422633","lon":15.084175,"lat":59.2465117,"road":"E18"},{"id":"1068422636","lon":15.1202319,"lat":59.2394983,"road":"E18"},{"id":"1069386186","lon":15.1408106,"lat":59.227629,"road":"E20"},{"id":"1070205893","lon":21.762105,"lat":65.7620098,"road":"97"},{"id":"1070205916","lon":21.7649335,"lat":65.7526646,"road":"97"},{"id":"1071281471","lon":20.8354712,"lat":66.2629503,"road":"97"},{"id":"1072549796","lon":14.6359853,"lat":58.6728928,"road":"49"},{"id":"1074139061","lon":19.9011373,"lat":66.8115139,"road":"E45"},{"id":"1075860783","lon":19.8325347,"lat":66.3215304,"road":"E45"},{"id":"1076980299","lon":18.3380969,"lat":63.0571173,"road":"E4"},{"id":"1077769518","lon":15.0072092,"lat":58.9406026,"road":"50"},{"id":"1077769520","lon":15.0411925,"lat":58.9928442,"road":"50"},{"id":"1077769548","lon":15.042143,"lat":58.9970756,"road":"50"},{"id":"1078074220","lon":19.7357605,"lat":64.1755692,"road":"363"},{"id":"1078765232","lon":14.8904847,"lat":58.8262823,"road":"49"},{"id":"1078765236","lon":14.8546203,"lat":58.8133726,"road":"49"},{"id":"1078765237","lon":14.8824263,"lat":58.8219995,"road":"49"},{"id":"1079492666","lon":14.9132293,"lat":58.8511618,"road":"50"},{"id":"1080214946","lon":23.0414062,"lat":65.8700053,"road":"E4"},{"id":"1080635516","lon":14.9871319,"lat":58.7880671,"road":"50"},{"id":"1080700251","lon":23.3138279,"lat":65.8248454,"road":"E4"},{"id":"1081366977","lon":14.9844825,"lat":58.7340727,"road":"50"},{"id":"1081810558","lon":14.8151956,"lat":58.7900874,"road":"49"},{"id":"1082580661","lon":17.0287991,"lat":63.7799792,"road":"90"},{"id":"1082724195","lon":16.8370283,"lat":63.6829162,"road":"90"},{"id":"1086601701","lon":16.9965961,"lat":63.377695,"road":"90"},{"id":"1088257310","lon":17.2125805,"lat":63.2337115,"road":"90"},{"id":"1089801890","lon":17.200817,"lat":63.1686783,"road":"87"},{"id":"1090814479","lon":17.3027658,"lat":63.1593042,"road":"90"},{"id":"1090814611","lon":17.2484797,"lat":63.1661529,"road":"90"},{"id":"1091532454","lon":16.8706406,"lat":63.0681789,"road":"87"},{"id":"1091532456","lon":16.8192264,"lat":63.0592666,"road":"87"},{"id":"1093097095","lon":16.3853594,"lat":61.3917681,"road":"83"},{"id":"1093118020","lon":16.319102,"lat":59.4531433,"road":"56"},{"id":"1096309522","lon":17.8049599,"lat":59.1160141,"road":"225"},{"id":"1096349299","lon":17.3380027,"lat":62.3944212,"road":"E4"},{"id":"1096349302","lon":17.3383873,"lat":62.3932533,"road":"E4"},{"id":"1096349303","lon":17.3384601,"lat":62.3926704,"road":"E4"},{"id":"1096349304","lon":17.3455559,"lat":62.3853032,"road":"E4"},{"id":"1096349305","lon":17.3467243,"lat":62.3843911,"road":"E4"},{"id":"1096349310","lon":17.3480739,"lat":62.3836694,"road":"E4"},{"id":"1098294589","lon":13.1338801,"lat":59.7252288,"road":"E45"},{"id":"1098296199","lon":13.4402975,"lat":59.773618,"road":"62"},{"id":"1098350230","lon":17.7018776,"lat":62.9768506,"road":"90"},{"id":"1098557537","lon":14.953016,"lat":58.0536477,"road":"32"},{"id":"1098735354","lon":19.421627,"lat":63.9365898,"road":"92"},{"id":"1098819641","lon":14.6649059,"lat":61.7600052,"road":"E45"},{"id":"1099221865","lon":23.1026139,"lat":65.8573602,"road":"E4"},{"id":"1099282650","lon":16.9350479,"lat":64.208325,"road":"92"},{"id":"1099399282","lon":23.0084341,"lat":65.8761083,"road":"E4"},{"id":"1099399287","lon":22.9623902,"lat":65.8833832,"road":"E4"},{"id":"1100708893","lon":18.2221284,"lat":59.313772,"road":"222"},{"id":"1100715985","lon":18.2194861,"lat":59.3139046,"road":"222"},{"id":"1100889646","lon":17.9275233,"lat":62.7912185,"road":"E4"},{"id":"1100889835","lon":17.881233,"lat":62.7095638,"road":"E4"},{"id":"1100889836","lon":17.9223447,"lat":62.7245645,"road":"E4"},{"id":"1100905818","lon":23.144679,"lat":65.8537861,"road":"E4"},{"id":"1102365738","lon":22.8314558,"lat":66.357178,"road":"98"},{"id":"1105824625","lon":21.5053661,"lat":65.142939,"road":"E4"},{"id":"1106087700","lon":15.1055898,"lat":59.1594118,"road":"E20"},{"id":"1106087701","lon":15.0869069,"lat":59.1417527,"road":"E20"},{"id":"1106087702","lon":15.0793133,"lat":59.135251,"road":"E20"},{"id":"1106090667","lon":15.6710851,"lat":58.1118771,"road":"23"},{"id":"1106567233","lon":15.2603439,"lat":59.1344725,"road":"52"},{"id":"1108134371","lon":15.3371312,"lat":59.1335061,"road":"52"},{"id":"1110815033","lon":19.9481515,"lat":67.9784212,"road":"E10"},{"id":"1111813329","lon":17.3527999,"lat":62.2655957,"road":"E4"},{"id":"1111813335","lon":17.3486373,"lat":62.2675449,"road":"E4"},{"id":"1112135172","lon":15.0181798,"lat":59.0462464,"road":"50"},{"id":"1113706979","lon":17.8762959,"lat":60.4035435,"road":"76"},{"id":"1119608696","lon":15.5490586,"lat":62.5078258,"road":"83"},{"id":"1120078432","lon":15.8532299,"lat":62.5552225,"road":"E14"},{"id":"1121703566","lon":16.2680151,"lat":62.4904835,"road":"E14"},{"id":"1122901057","lon":16.3377943,"lat":62.4793786,"road":"E14"},{"id":"1124373878","lon":14.8236732,"lat":59.2528755,"road":"E18"},{"id":"1124373885","lon":14.7949974,"lat":59.2662879,"road":"E18"},{"id":"1126741922","lon":18.0756745,"lat":59.305914,"road":"E4"},{"id":"1130887557","lon":13.0114978,"lat":59.1810231,"road":"E45"},{"id":"1130916490","lon":18.5942333,"lat":59.9209175,"road":"76"},{"id":"1130918720","lon":14.9695197,"lat":57.5984889,"road":"32"},{"id":"1130921927","lon":14.8178076,"lat":60.3674553,"road":"66"},{"id":"1132218089","lon":16.1196755,"lat":59.279648,"road":"56"},{"id":"1132218245","lon":16.1189959,"lat":59.2653182,"road":"56"},{"id":"1134267331","lon":14.9508856,"lat":58.0336253,"road":"32"},{"id":"1134267341","lon":14.9476118,"lat":58.0411326,"road":"32"},{"id":"1139023320","lon":14.9449712,"lat":58.0228913,"road":"32"},{"id":"1139023361","lon":14.9200084,"lat":57.9961533,"road":"32"},{"id":"1139023382","lon":14.9159026,"lat":57.9878054,"road":"32"},{"id":"1149619776","lon":16.4666705,"lat":59.3930243,"road":"E20"},{"id":"1152245100","lon":16.0077145,"lat":58.2001183,"road":"35"},{"id":"1156274843","lon":17.9202056,"lat":59.4288335,"road":"265"},{"id":"1158158383","lon":17.3453599,"lat":62.334039,"road":"E4"},{"id":"1158158409","lon":17.3500573,"lat":62.2917918,"road":"E4"},{"id":"1160230625","lon":20.3402197,"lat":63.8448361,"road":"E4"},{"id":"1162292234","lon":13.6078184,"lat":61.3266096,"road":"70"},{"id":"1165943147","lon":13.1872657,"lat":61.1690427,"road":"66"},{"id":"1167430198","lon":17.3392823,"lat":62.3909383,"road":"E4"},{"id":"1167430200","lon":17.33894,"lat":62.3919306,"road":"E4"},{"id":"1168117555","lon":16.5851648,"lat":59.2593139,"road":"53"},{"id":"1179687602","lon":15.9793037,"lat":58.6708832,"road":"51"},{"id":"1180761248","lon":12.0694355,"lat":58.331787,"road":"44"},{"id":"1180761258","lon":12.1127082,"lat":58.3349842,"road":"44"},{"id":"1182099756","lon":14.8661228,"lat":57.8229369,"road":"32"},{"id":"1184822710","lon":22.1281435,"lat":67.448274,"road":"395"},{"id":"1186081494","lon":13.4755753,"lat":59.7839389,"road":"62"},{"id":"1187545625","lon":12.8333316,"lat":58.1080276,"road":"E20"},{"id":"1188185456","lon":13.4478377,"lat":59.5212578,"road":"62"},{"id":"1191354426","lon":16.1522857,"lat":58.6876123,"road":"55"},{"id":"1191357589","lon":16.151512,"lat":58.6753419,"road":"55"},{"id":"1191478970","lon":13.0705947,"lat":56.7084328,"road":"25"},{"id":"1192920086","lon":20.2256887,"lat":67.8683778,"road":"E10"},{"id":"1193091463","lon":16.1099246,"lat":59.1578298,"road":"56"},{"id":"1193629423","lon":12.8669169,"lat":62.402672,"road":"84"},{"id":"1193629432","lon":12.7490505,"lat":62.4245897,"road":"84"},{"id":"1193640860","lon":13.9434473,"lat":56.8578687,"road":"25"},{"id":"1197280559","lon":16.6643437,"lat":56.871809,"road":"136"},{"id":"1202625539","lon":11.2492158,"lat":59.0767617,"road":"E6"},{"id":"1203057551","lon":16.8698158,"lat":59.776402,"road":"70"},{"id":"1203869938","lon":16.5924777,"lat":59.8862386,"road":"56"},{"id":"1211582000","lon":18.3052109,"lat":64.0797346,"road":"92"},{"id":"1219548535","lon":14.4689724,"lat":59.7402541,"road":"63"},{"id":"1223482323","lon":16.201251,"lat":59.0072871,"road":"52"},{"id":"1225665101","lon":16.916601,"lat":60.0838983,"road":"56"},{"id":"1228047221","lon":13.6050657,"lat":56.4758017,"road":"15"},{"id":"1238872607","lon":15.2479356,"lat":59.1953269,"road":"51"},{"id":"1242472475","lon":15.1326581,"lat":59.4692344,"road":"50"},{"id":"1244911809","lon":17.2725173,"lat":64.2756493,"road":"90"},{"id":"1247270164","lon":15.5569906,"lat":60.6534951,"road":"69"},{"id":"1251180321","lon":15.6462981,"lat":60.6621351,"road":"50"},{"id":"1258371615","lon":16.9377792,"lat":61.2888673,"road":"50"},{"id":"1265458149","lon":14.7006735,"lat":59.0032657,"road":"E20"},{"id":"1266040972","lon":15.7081912,"lat":56.1893159,"road":"E22"},{"id":"1266040974","lon":15.7012317,"lat":56.1923756,"road":"E22"},{"id":"1267222732","lon":15.86228,"lat":56.2109625,"road":"E22"},{"id":"1268095194","lon":14.5382824,"lat":58.968492,"road":"E20"},{"id":"1268095223","lon":14.5670476,"lat":58.9757285,"road":"E20"},{"id":"1270362331","lon":16.0076326,"lat":58.6674149,"road":"51"},{"id":"1279729700","lon":12.8436421,"lat":56.1591975,"road":"E6"},{"id":"1279929383","lon":17.5056386,"lat":60.3291047,"road":"E4"},{"id":"1279929403","lon":17.5449763,"lat":60.1435731,"road":"E4"},{"id":"1280496247","lon":20.2118144,"lat":64.8842603,"road":"370"},{"id":"1280685517","lon":23.8266622,"lat":65.8178195,"road":"E4"},{"id":"1280685522","lon":23.6684883,"lat":65.842843,"road":"E4"},{"id":"1281079756","lon":24.060684,"lat":65.8229546,"road":"E4"},{"id":"1281079758","lon":24.0564279,"lat":65.8224509,"road":"E4"},{"id":"1282417640","lon":18.2949104,"lat":59.3229774,"road":"222"},{"id":"1282417642","lon":18.3034039,"lat":59.3264689,"road":"222"},{"id":"1303224933","lon":16.3315016,"lat":59.5474708,"road":"56"},{"id":"1305914283","lon":15.0141523,"lat":59.8920346,"road":"63"},{"id":"1305914295","lon":15.0201673,"lat":59.9027519,"road":"50"},{"id":"1305914316","lon":15.0175987,"lat":59.8920753,"road":"50"},{"id":"1310690586","lon":13.7549477,"lat":56.1807736,"road":"21"},{"id":"1310690589","lon":13.7590288,"lat":56.1816301,"road":"21"},{"id":"1311001395","lon":13.1066971,"lat":56.1262067,"road":"13"},{"id":"1322030244","lon":12.3918017,"lat":57.0208091,"road":"E6"},{"id":"1329411694","lon":14.2250517,"lat":55.642446,"road":"9"},{"id":"1330014951","lon":13.1007044,"lat":55.724935,"road":"E6"},{"id":"1331732250","lon":13.0038125,"lat":56.1356079,"road":"21"},{"id":"1331732270","lon":12.9373773,"lat":56.1441167,"road":"21"},{"id":"1331732274","lon":12.9297913,"lat":56.1408733,"road":"E4"},{"id":"1332497995","lon":20.2339933,"lat":63.8141071,"road":"E12"},{"id":"1332913784","lon":15.1577033,"lat":56.3528769,"road":"27"},{"id":"1332913786","lon":15.1633121,"lat":56.3463936,"road":"27"},{"id":"1333564424","lon":17.074718,"lat":65.0011092,"road":"E45"},{"id":"1333564426","lon":16.9130787,"lat":64.8217129,"road":"E45"},{"id":"1333585842","lon":13.9659532,"lat":60.8232302,"road":"E45"},{"id":"1333682357","lon":12.2850418,"lat":58.3829614,"road":"E45"},{"id":"1337589081","lon":12.9662825,"lat":56.8346595,"road":"26"},{"id":"1337838065","lon":13.0655405,"lat":56.9321941,"road":"26"},{"id":"1337991000","lon":20.1420536,"lat":63.8328742,"road":"E12"},{"id":"1339029270","lon":13.1645046,"lat":56.5351901,"road":"15"},{"id":"1339541040","lon":21.3001059,"lat":64.9972798,"road":"E4"},{"id":"1340638230","lon":15.1662334,"lat":56.3420107,"road":"27"},{"id":"1342114982","lon":15.597472,"lat":56.1742054,"road":"28"},{"id":"1342114989","lon":15.6077155,"lat":56.1780773,"road":"28"},{"id":"1342701184","lon":14.5491234,"lat":59.3307933,"road":"E18"},{"id":"1343882457","lon":13.0067453,"lat":56.251391,"road":"13"},{"id":"1346241489","lon":16.3949877,"lat":61.3666534,"road":"83"},{"id":"1348030420","lon":14.5059107,"lat":59.3238329,"road":"E18"},{"id":"1350646920","lon":15.8388671,"lat":56.2080186,"road":"E22"},{"id":"1350646922","lon":15.8432299,"lat":56.2089831,"road":"E22"},{"id":"1354309267","lon":15.8542711,"lat":56.2104603,"road":"E22"},{"id":"1354309279","lon":15.8263187,"lat":56.2044643,"road":"E22"},{"id":"1354309287","lon":15.8187568,"lat":56.2021534,"road":"E22"},{"id":"1370664557","lon":12.9046856,"lat":60.1278269,"road":"E16"},{"id":"1376099547","lon":17.4403924,"lat":64.180559,"road":"92"},{"id":"1380028891","lon":13.5621851,"lat":59.8574251,"road":"62"},{"id":"1383644431","lon":18.6731434,"lat":59.8545298,"road":"76"},{"id":"1411689477","lon":12.3118904,"lat":61.8211835,"road":"70"},{"id":"1415707169","lon":14.880951,"lat":57.634687,"road":"40"},{"id":"1415707175","lon":14.8472374,"lat":57.6360528,"road":"40"},{"id":"1415707178","lon":14.8261191,"lat":57.6364478,"road":"40"},{"id":"1417567341","lon":14.3101891,"lat":60.5468658,"road":"E16"},{"id":"1419168080","lon":14.4776701,"lat":56.9108567,"road":"25"},{"id":"1419168087","lon":14.4713307,"lat":56.9078073,"road":"25"},{"id":"1420376405","lon":13.663156,"lat":57.4795457,"road":"26"},{"id":"1421741359","lon":14.445839,"lat":56.9051326,"road":"25"},{"id":"1433607080","lon":15.9805152,"lat":58.4988395,"road":"E4"},{"id":"1448122559","lon":14.0725054,"lat":56.2208512,"road":"19"},{"id":"1448122575","lon":14.082037,"lat":56.1916722,"road":"19"},{"id":"1451156983","lon":19.1720862,"lat":68.3213999,"road":"E10"},{"id":"1451340421","lon":18.6965279,"lat":68.3979975,"road":"E10"},{"id":"1451750583","lon":20.1262158,"lat":67.8965702,"road":"E10"},{"id":"1451750592","lon":20.1941439,"lat":67.8756266,"road":"E10"},{"id":"1453046658","lon":13.7138774,"lat":58.2639525,"road":"46"},{"id":"1455235325","lon":14.9018632,"lat":56.7829382,"road":"27"},{"id":"1455592772","lon":13.4199085,"lat":59.3940423,"road":"61"},{"id":"1456417284","lon":16.8288587,"lat":61.1661077,"road":"83"},{"id":"1460373985","lon":15.6023946,"lat":57.4101625,"road":"47"},{"id":"1464374208","lon":15.9302979,"lat":56.7313329,"road":"25"},{"id":"1465114777","lon":15.8608099,"lat":56.7337791,"road":"25"},{"id":"1465363028","lon":15.8463613,"lat":56.7333466,"road":"25"},{"id":"1468421059","lon":14.3679537,"lat":56.038316,"road":"E22"},{"id":"1468839805","lon":17.8236823,"lat":59.4628951,"road":"E18"},{"id":"1480733237","lon":21.2984834,"lat":64.3940497,"road":"E4"},{"id":"1486440211","lon":13.2683843,"lat":56.3444609,"road":"24"},{"id":"1487298483","lon":12.913561,"lat":56.3188002,"road":"E6"},{"id":"1490518431","lon":23.9587387,"lat":66.03778,"road":"99"},{"id":"1496656135","lon":13.6414558,"lat":58.6023663,"road":"E20"},{"id":"1503939654","lon":13.5840026,"lat":58.5665223,"road":"E20"}];

// ═══ supabase/functions/publicera/main.ts ═══
// PUBLICERA — bygger appens snapshot och lägger den på CDN, helt utan GitHub Actions.
//
// Bakgrund (#72, 8/9 2026): Actions-minuterna tog slut 5/9 och publish-map dog med dem.
// Appen serverade 66 timmar gammal data; åldersspärren räddade oss från att ljuga, men
// vakten hade inget att säga. Den här funktionen är sista steget i kedjan
// Trafikverket → databas → CDN → app, och den kostar noll Actions-minuter.
//
// Kort #74: det här är den ENDA skrivaren av data/app/v1/. Frågorna och formatet bor i
// publish/snapshot-core.ts; den här filen är bara Deno-kopplingen (postgres.js, Git Data
// API, auth). index.ts är GENERERAD av scripts/bundle-publicera.ts ur kärnorna + broarna
// (data/bridges.geojson) + den här filen — ändra aldrig i index.ts, ändra här och bunta.
// Kort #77: kartsajtens lager (publish/map-core.ts) publiceras HÄRIFRÅN också, i samma
// commit, var 30:e minut (körningarna :00 och :30; `?karta=1` tvingar) — publish-map.yml
// hade kvar sin egen cron och hade ensam ätit oktoberpotten på tre veckor. Kadensen är
// DECISIONS #22:s löfte (≤ 35 min) och issue #4:s halvtimmesserie, oförändrad.
// CI kör --check. Efter varje ändring: bunta + `supabase functions deploy publicera`,
// och beviset är en färsk commit i kartrepot med ALLA TRE filerna, inte deploy-kvittot.
import postgres from "https://deno.land/x/postgresjs@v3.4.4/mod.js";
import { nyckelGiltig } from "../_shared/nyckel.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
const REPO = "Axelstar/halkvakt-karta";
const token = Deno.env.get("PUBLISH_TOKEN")!;
const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
/** pg_cron:s takt för halkvakt-publicera i minuter (sql/074, DECISIONS #741 punkt 3). GitHub och kartan väljs på minuten med den som
 *  fönster, så att de skrivs var tionde och var 30:e minut som förut; kontraktsgrinden vaktar att sql/074 bär samma tal. */
const PUBLICERA_TAKT_MIN = 2;

async function gh(path: string, method = "GET", body?: unknown): Promise<any> {
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

/** En commit med alla filerna via Git Data API — inget git, inga Actions-minuter. `inline` går som innehåll direkt i
 *  trädanropet (länssidorna, #458): alla sidor och deras data utan ett blob-anrop per fil. */
async function publicera(files: Record<string, string>, inline: Record<string, string> = {}) {
  const branch = await gh("/branches/main");
  const baseCommit = branch.commit.sha, baseTree = branch.commit.commit.tree.sha;
  const entries: Record<string, string>[] = [];
  for (const [path, content] of Object.entries(files)) {
    const blob = await gh("/git/blobs", "POST", { content: btoa(unescape(encodeURIComponent(content))), encoding: "base64" });
    entries.push({ path, mode: "100644", type: "blob", sha: blob.sha });
  }
  for (const [path, content] of Object.entries(inline)) entries.push({ path, mode: "100644", type: "blob", content });
  const tree = await gh("/git/trees", "POST", { base_tree: baseTree, tree: entries });
  if (tree.sha === baseTree) return null;              // inget nytt att säga
  const commit = await gh("/git/commits", "POST", {
    message: `data: ${new Date().toISOString()} (Supabase)`, tree: tree.sha, parents: [baseCommit] });
  await gh("/git/refs/heads/main", "PATCH", { sha: commit.sha });
  return commit.sha.slice(0, 7);
}

/** Appens tre filer i den publika hinken `app` (DECISIONS #741 punkt 2, sql/073): static och live först och manifestet sist, så att
 *  manifestet aldrig pekar på en fil som inte är skriven. `v1/…` i hinken ger manifestets `app/v1/…` under storage/v1/object/public/.
 *  no-cache: appen prövar filen mot manifestets sha256, och en fil som legat kvar i en cache från förra körningen fäller provet. */
async function skrivHinken(files: Record<string, string>) {
  const skriv = async (namn: string) => {
    const r = await fetch(`${SB}/storage/v1/object/app/v1/${namn}`, { method: "POST", body: files[`data/app/v1/${namn}`],
      headers: { Authorization: `Bearer ${SRK}`, apikey: SRK, "Content-Type": "application/json", "x-upsert": "true", "cache-control": "no-cache" } });
    if (!r.ok) throw new Error(`hinken ${namn} ${r.status}: ${(await r.text()).slice(0, 200)}`);
  };
  await Promise.all([skriv("static.json"), skriv("live.json")]);
  await skriv("manifest.json");
}

/** Småvägsröstens punktfil (sql/106, byggsteg 5b): laddaren skriver den i smavag_punktfil, och här laddas den upp bara när sha:n är ny
 *  (i_hinken, i_github). null före sql/106 eller utan punkter: då står den inte i manifestet. */
type Punktfil = { sha256: string; bytes: number; gz_bytes: number; i_hinken: string | null; i_github: string | null };
async function punktfilen(): Promise<Punktfil | null> {
  try {
    const [r] = await sql`SELECT sha256, bytes, gz_bytes, i_hinken, i_github FROM smavag_punktfil WHERE id = 1`;
    return r ? { sha256: r.sha256, bytes: Number(r.bytes), gz_bytes: Number(r.gz_bytes), i_hinken: r.i_hinken, i_github: r.i_github } : null;
  } catch { return null; }
}
const punktfilensText = async () => String((await sql`SELECT json FROM smavag_punktfil WHERE id = 1`)[0].json);

Deno.serve(async (req) => {
  if (!(await nyckelGiltig(req))) return new Response("forbidden", { status: 403 });  // nyckeln i databasen, DECISIONS #571
  const t0 = Date.now();
  try {
    // GRANNLÄNDERNA (kort #238; Bengts princip 22/9: återkommande körningar i Supabase, inte i Actions): ?land=fi|no|dk
    // bygger ett lands skuggsnapshot, ?land=grannar alla tre i EN commit. Samma skrivare som Sverige, noll Actions-minuter.
    const land = new URL(req.url).searchParams.get("land");
    if (land) {
      const lander = land === "grannar" ? [...GRANNAR] : [land as Granne];
      if (!lander.every((l) => (GRANNAR as readonly string[]).includes(l)))
        return new Response(JSON.stringify({ ok: false, error: `okänt land: ${land}` }), { status: 400 });
      const q: Q = (text, params) => sql.unsafe(text, (params ?? []) as any[]) as unknown as Promise<Record<string, any>[]>;
      const files: Record<string, string> = {};
      const ut: Record<string, unknown> = {};
      for (const l of lander) {
        const { staticDoc, liveDoc } = await buildGrannSnapshot(q, l);
        const sStatic = JSON.stringify(staticDoc), sLive = JSON.stringify(liveDoc);
        const manifest = await manifestFor(liveDoc.generated_at, { static: sStatic, live: sLive }, `app/${l}/v1`);
        files[`data/app/${l}/v1/static.json`] = sStatic;
        files[`data/app/${l}/v1/live.json`] = sLive;
        files[`data/app/${l}/v1/manifest.json`] = JSON.stringify(manifest);
        ut[l] = { generated_at: liveDoc.generated_at, weather: liveDoc.weather.length, deviations: liveDoc.deviations.length };
      }
      const sha = await publicera(files);
      return new Response(JSON.stringify({ ok: true, land, sha, ...ut, ms: Date.now() - t0 }), { headers: { "Content-Type": "application/json" } });
    }
    // Tiden per del (DECISIONS #741 punkt 1): bygget av lägesfilen, kartan och GitHub var för sig, så att det syns om en körning med
    // bara hinken ryms varannan minut. Svarets `ms` är summan som förut.
    const tider: Record<string, number> = {};
    let tDel = Date.now();
    const { staticDoc, liveDoc, border, notes, delar } = await buildSnapshot(
      (text, params) => sql.unsafe(text, (params ?? []) as any[]) as unknown as Promise<Record<string, any>[]>,
      BRIDGES);
    const sStatic = JSON.stringify(staticDoc), sLive = JSON.stringify(liveDoc);
    tider.bygget = Date.now() - tDel;
    // Lägesfilens historia (sql/141, DECISIONS #955): timmens hala sträckor och stationerna med yta högst +1 °C och fukt, bara id:n,
    // för A1:s täckning och A2:s leverans i säsongsfacit. Fail-soft: ett fel stoppar inte filen och står i noterna.
    try {
      await sql`SELECT lagesfil_spara(${new Date(t0).toISOString()}::timestamptz, ${liveDoc.segments.map((s) => s.id)}::text[],
        ${liveDoc.weather.filter((w) => w.yta !== null && w.yta <= 1 && w.fukt).map((w) => w.id)}::text[])`;
    } catch (e) { notes.push(`lägesfilens historia: ${String((e as Error).message ?? e).slice(0, 160)}`); }
    // Punktfilen först i hinken när den är ny, så att manifestet bara pekar på en fil som finns. Ett fel här stoppar inget annat: då
    // står punktfilen inte i manifestet den här körningen, och svaret säger varför.
    const minutNu = new Date(t0).getUTCMinutes();
    const githubNu = new URL(req.url).searchParams.get("karta") === "1" || minutNu % 30 < PUBLICERA_TAKT_MIN || minutNu % 10 < PUBLICERA_TAKT_MIN;
    const pf = await punktfilen();
    let smavagText: string | null = null, smavagLage = pf ? "oförändrad" : "ingen";
    let iHinken = !!pf && pf.i_hinken === pf.sha256;
    if (pf && (!iHinken || (githubNu && pf.i_github !== pf.sha256))) {
      try {
        smavagText = await punktfilensText();
        if (!iHinken) {
          const r = await fetch(`${SB}/storage/v1/object/app/v1/smavag.json`, { method: "POST", body: smavagText,
            headers: { Authorization: `Bearer ${SRK}`, apikey: SRK, "Content-Type": "application/json", "x-upsert": "true", "cache-control": "no-cache" } });
          if (!r.ok) throw new Error(`hinken smavag.json ${r.status}: ${(await r.text()).slice(0, 200)}`);
          await sql`UPDATE smavag_punktfil SET i_hinken = ${pf.sha256} WHERE id = 1 AND sha256 = ${pf.sha256}`;
          iHinken = true; smavagLage = "uppladdad";
        }
      } catch (e) { smavagLage = String((e as Error).message ?? e).slice(0, 200); smavagText = null; }
    }
    const manifest = await manifestFor(liveDoc.generated_at, { static: sStatic, live: sLive }, "app/v1",
      pf && iHinken ? { smavag: { sha256: pf.sha256, bytes: pf.bytes, gz_bytes: pf.gz_bytes } } : {});
    const files: Record<string, string> = {
      "data/app/v1/static.json": sStatic,
      "data/app/v1/live.json": sLive,
      "data/app/v1/manifest.json": JSON.stringify(manifest),
    };
    // Hinken före GitHub (#741 punkt 2), så att filerna ligger där så fort de är byggda. Ett fel stoppar inte GitHub, som kartan och de
    // installerade apparna läser; det står i svaret med Storage-svarets kropp.
    tDel = Date.now();
    let hinken = "ok";
    try { await skrivHinken(files); } catch (e) { hinken = String((e as Error).message ?? e); }
    tider.hinken = Date.now() - tDel;
    // Kartlagren var 30:e minut (#77) och GitHub var tionde (#741 punkt 3), ur minuten när körningen startade; pg_cron fyrar varannan
    // minut (:00, :02 …). Hinken ovan skrivs varje körning. `?karta=1` tvingar båda.
    const minut = minutNu;
    const karta = new URL(req.url).searchParams.get("karta") === "1" || minut % 30 < PUBLICERA_TAKT_MIN;
    const github = githubNu;
    // Kartrepot (reserven) får punktfilen i samma commit som manifestet som pekar på den, när den inte redan ligger där.
    const smavagTillGithub = github && !!pf && iHinken && pf.i_github !== pf.sha256 && smavagText !== null;
    if (smavagTillGithub) files["data/app/v1/smavag.json"] = smavagText!;
    let kartaStats: unknown = null;
    const inline: Record<string, string> = {};
    if (karta) {
      tDel = Date.now();
      const m = await buildMapData(
        (text, params) => sql.unsafe(text, (params ?? []) as any[]) as unknown as Promise<Record<string, any>[]>,
        { trvKey: Deno.env.get("TRAFIKVERKET_API_KEY"), appVader: liveDoc.weather, appKandidat: liveDoc.kandidat });
      for (const [name, json] of Object.entries(m.files)) files[`data/${name}`] = json;
      notes.push(...m.notes);
      kartaStats = m.stats;
      // Läns- och vägsidorna (#458) i sajtens rot, och Axels sitemap med de adresser som saknas. Fail-soft: går sitemapen inte att
      // läsa skrivs sidorna ändå, och noten säger varför.
      if (m.sidor) {
        Object.assign(inline, m.sidor);
        const las = async (fil: string) => new TextDecoder().decode(Uint8Array.from(atob(String((await gh(`/contents/${fil}`)).content)
          .replace(/\n/g, "")), (c) => c.charCodeAt(0)));
        try {
          const xml = await las("sitemap.xml");
          // Sant lastmod (3/11): förra körningens läge per sida; saknas filen (första gången) får alla sidor dagens datum.
          let forra: Record<string, SidAndring> = {};
          try { forra = JSON.parse(await las("data/sidor-andrade.json")); } catch { notes.push("sitemap: inget förra läge, alla sidor får dagens datum"); }
          const d = sitemapDatum(sitemapMed(xml, sidAdresser()) ?? xml, m.sidor, forra, new Date(t0));
          if (d.xml !== xml) inline["sitemap.xml"] = d.xml;
          const andrade = JSON.stringify(d.andrade, null, 1);
          if (andrade !== JSON.stringify(forra, null, 1)) inline["data/sidor-andrade.json"] = andrade;
        } catch (e) { notes.push(`sitemap: ej läsbar (${String((e as Error).message).slice(0, 120)}) — länssidorna skrivs ändå`); }
        // Startsidans länkar till varje län, ort och väg (3/11), mellan markörerna, och dagens tal i de element sidans skript fyller
        // (6/11, DECISIONS #807), så att HTML:en bär läget utan JavaScript. Samma för karta.html. Skrivs bara när något ändras.
        const handsida = async (fil: string, block: [string, string] | null, ids: Record<string, string> | null) => {
          try {
            const html = await las(fil);
            let ny = (block ? medBlock(html, block[0], block[1]) : null) ?? html;
            for (const [id, inner] of Object.entries(ids ?? {})) ny = medId(ny, id, inner) ?? ny;
            if (ny !== html) inline[fil] = ny;
          } catch (e) { notes.push(`${fil}: ej läsbar (${String((e as Error).message).slice(0, 120)})`); }
        };
        await handsida("index.html", ["lankar", lsLankar("")], m.start);
        await handsida("karta.html", null, m.kartaText);
      }
      tider.kartan = Date.now() - tDel;
    }
    let sha: string | null = null;
    if (github) {
      tDel = Date.now();
      sha = await publicera(files, inline);
      tider.github = Date.now() - tDel;
      if (smavagTillGithub) await sql`UPDATE smavag_punktfil SET i_github = ${pf!.sha256} WHERE id = 1 AND sha256 = ${pf!.sha256}`;
    }
    return new Response(JSON.stringify({ ok: true, sha, generated_at: liveDoc.generated_at,
      segments: liveDoc.segments.length, kandidat: liveDoc.kandidat?.length ?? null, weather: liveDoc.weather.length,
      deviations: liveDoc.deviations.length, wildlife: liveDoc.wildlife.length,
      bridges: liveDoc.bridges.length, smhi: liveDoc.smhi.length,
      cameras: staticDoc.cameras.length, border, notes,
      live_gz_bytes: manifest.files.live.gz_bytes,
      karta: kartaStats, lanssidor: Object.keys(inline).length, github, hinken, smavag: smavagLage, tider, bygget_delar: delar, ms: Date.now() - t0 }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 500 });
  }
});
