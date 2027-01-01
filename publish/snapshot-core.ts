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
import { skattaNiva, N_SVEP, K1_GRANS, K2_ZON } from "./tillstand.ts";
// Vägens kod i live.json och static.json (DECISIONS #882): "E4" eller siffrorna, så att appens röst och skylt säger "E4" och "väg 40".
import { vagKod } from "../supabase/functions/_shared/vagnamn.ts";

export type Q = (text: string, params?: unknown[]) => Promise<Record<string, any>[]>;

/** `linjer`: brons linjer, en per OSM-väg i sammanslagningen (en motorvägsbro har en per bana), för motorns vägtest (DECISIONS #1107). */
export interface Bridge { id: string; lon: number; lat: number; road: string | null; linjer?: [number, number][][] }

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
/** APPENS BRYTARE (DECISIONS #1168): namnen och standardlägena. Samma lista står i android/.../Brytare.kt (NAMN);
 *  test/appbrytare.test.ts fäller när de skiljer sig. Allt på (Axel 20/12: "slå på allt även cirkeln"). */
export const APP_BRYTARE: Record<string, boolean> = {
  bt_tre_min: true, bt_glom: true, intro_fortsatt: true, vippan_fragar: true, intro_vidare: true, enheter_ej_krav: true,
  sjalvstart_notis: true, alltid_fore_start: true, kor_du_bort: true, ring: true, avlasning: true, insomning_notis: true,
  fraga_efter_handstart: true,
};
/** Räknarens ord som kan stängas av (brytare nr 11). Ett ord här köas aldrig i appen (Raknare.lagg). */
export const APP_RAKNARORD = ["start_vag", "start_nej", "efter_nej", "ring", "oppnad_sedan", "vila"] as const;

/** Lägesfilens nyckel "android": standardlägena överskrivna av tabellens senaste tryck. Namnet raknare_av_<ord> i tabellen
 *  stänger av ett räknarord. Ett okänt namn i tabellen tas inte med. */
export function appBrytareLage(tryck: Record<string, unknown>): { [k: string]: boolean | string[] } {
  const ut: { [k: string]: boolean | string[] } = {};
  for (const [n, std] of Object.entries(APP_BRYTARE)) ut[n] = typeof tryck[n] === "boolean" ? (tryck[n] as boolean) : std;
  ut.raknare_av = APP_RAKNARORD.filter((o) => tryck[`raknare_av_${o}`] === true);
  return ut;
}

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
 *  Skuggan (`broarSkugga` i buildSnapshots svar) bär de broar som skulle tala nu, grupperade per station. Den står inte i lägesfilen
 *  (DECISIONS #1113 punkt 4): filen är publik, och med bara egna stationer vore skuggan kuvösens lista varje gång broarna är tända.
 *  Noterna bär antalen. Appen läser `bridges`, som är tomt så länge broarna är pausade, och uppspelningen (scripts/broarnas-takt.ts)
 *  räknar om regeln ur arkivet, så dess tal är bakåträknade. När broarna talar står de i `broar`, som K:s varningar (#804).
 *  Påslaget kräver villkor 3–5 i motorn, uppspelningen och bokslutet (#1064, #1108) och Bengts och Axels ord.
 *  - R, grannen (villkor 1 och 2): bron läser sin närmaste station inom 15 km (BRIDGE_M, som förut), utom fjärrytor och stationer som står på en bro.
 *    Den talar när stationens luft är högst BRO_LUFT_X_C och det har fallit regn eller snö där inom BRO_FUKT_N_H timmar, eller när
 *    det är rimfrost: daggpunkten minst lika hög som brobanans skattade temperatur (luften + BRO_AVVIKELSE_D_C), och den högst 0.
 *    Är närmaste station torr, varm, gammal eller tystad av vakterna tiger bron; den lånar aldrig en annan station.
 *  - E, brons egen brobana: en bro med en station på bron läser stationens yta. Den talar när ytan är högst BRO_EGEN_YTA_Y_C och det
 *    har fallit regn eller snö vid stationen eller dess huvudstation inom BRO_FUKT_N_H timmar, eller ytan är högst daggpunkten. Har
 *    stationen inget färskt värde läser bron grannen (R). Listan över broar med egen station läses ur tabellen bro_egen_station
 *    (sql/181), som laddas ur kuvösen (Bengt 11/12, halkvakt-kuvos F108); saknas tabellen eller är den tom läser alla broar grannen.
 *  Nederbörden räknas som i mätningen: den sista raden i varje halvtimme som klarar vakterna, i de 2N senaste halvtimmarna.
 *  DEN STRAMARE REGELN (förslaget 11/12 efter DECISIONS #1112, väntar på beslut): R och E spräckte gränsen i #1108, så grannen R är
 *  av (BRO_GRANNEN) och bara broarna med egen station talar; utan färskt värde på bron, eller utan tabellen, tiger bron. Villkor 6: en E-bro tiger när dess station eller huvudstation själv ger
 *  stationens frysvarning nu (A2: ytan högst +1 °C och fukt nu), så att föraren inte hör två rop om samma bro. */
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
/** Regelns två val: `grannen` slår på R för broar utan färsk egen station, och `a2` är stationerna som själva ger A2 nu (villkor 6;
 *  null = villkor 6 av). Publiceringen använder BRO_GRANNEN och väderpunkterna; uppspelningen räknar också #1112:s regel (R, inget
 *  villkor 6) bredvid. */
export type BroRegel = { grannen: boolean; a2: ReadonlySet<string> | null };
export const BRO_GRANNEN = false;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const FJARRYTA = /fjärryta$/i;

/** Vilka broar som skulle tala med den nya regeln, per station (R eller E). Ren funktion; frågorna står i buildSnapshot. */
export function broarnasSkugga(bridges: Bridge[], stationer: BroStationLage[], egna: BroStation[], regel: BroRegel): BroSkugga {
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
        const a2 = regel.a2 !== null && (regel.a2.has(egen.station) || regel.a2.has(egen.huvud));   // villkor 6
        if (r3(B.yta) <= BRO_EGEN_YTA_Y_C && (B.ned || !!H?.ned || rim) && !a2) lagg(egen.station, "E", br.id);
        continue;
      }
    }
    if (!regel.grannen) continue;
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
/** Broarnas arkivfråga vid tiden `tid` (ett SQL-uttryck): publiceringen frågar vid now(), uppspelningen (scripts/broarnas-takt.ts)
 *  vid varje halvtimme i fönstret och lägger då arkivets radvakter till (`vakt`, som fuktskuggan). */
export const broSkuggaSql = (tid: string, vakt = "") => `
  -- broarnas skugga (#1101 steg 2)
  WITH r AS (
    SELECT DISTINCT ON (station_id, b) station_id, b, sample_time, surface_temp_c, air_temp_c, dewpoint_c, ned
    FROM (SELECT station_id, floor(extract(epoch FROM sample_time) / ${HALVTIMME_S})::bigint AS b, sample_time,
                 surface_temp_c, air_temp_c, dewpoint_c,
                 (coalesce(rain, false) OR coalesce(snow, false) OR coalesce(rain_sum_mm, 0) > 0 OR coalesce(snow_wateq_mm, 0) > 0) AS ned
          FROM weather_observations w
          WHERE sample_time >= to_timestamp((floor(extract(epoch FROM ${tid}) / ${HALVTIMME_S}) - ${2 * BRO_FUKT_N_H - 1}) * ${HALVTIMME_S})
            AND sample_time <= ${tid}
            AND surface_temp_c IS NOT NULL AND (air_temp_c IS NULL OR surface_temp_c >= air_temp_c - 12) AND ${RADVAKT_SQL}${vakt}) x
    ORDER BY station_id, b, sample_time DESC)
  SELECT station_id, bool_or(ned) AS ned,
         (array_agg(surface_temp_c ORDER BY sample_time DESC))[1] AS yta,
         (array_agg(air_temp_c ORDER BY sample_time DESC))[1] AS luft,
         (array_agg(dewpoint_c ORDER BY sample_time DESC))[1] AS dagg,
         max(sample_time) > ${tid} - interval '60 minutes' AS farsk
  FROM r GROUP BY station_id`;
export const BRO_SKUGGA_SQL = broSkuggaSql("now()");

/** BROARNA TALAR (DECISIONS #1101 steg 5): lägesfilen bär fältet `broar` och static.json brons linjer, som de nya apparna läser och
 *  motorn prövar med villkor 3–5. Av tills Bengt och Axel slår på broarna efter skuggan och bokslutet (#1064, #1108); då ändras raden
 *  och publicera deployas. */
export const BROAR_TALAR = false;

/** Broarna som talar, som lägesfilens `broar`: varje bro i skuggans grupper med stationen den läser (motorns nyckel, villkor 3).
 *  Linjerna (vägtestet, villkor 4) står i static.json (broarnasLinjer, DECISIONS #1110 punkt 6). Uppspelningen läser samma lista, så
 *  att skuggan och appen hör samma broar. */
export function broarnasLage(skugga: BroSkugga, bridges: Bridge[]):
  { id: string; s: string; road: string | null; lon: number; lat: number }[] {
  const byId = new Map(bridges.map((b) => [b.id, b]));
  return skugga.flatMap((g) => g.b.flatMap((id) => {
    const b = byId.get(id);
    return b ? [{ id, s: g.s, road: b.road, lon: b.lon, lat: b.lat }] : [];
  }));
}

/** Brons linjer, som static.json:s `broar` (DECISIONS #1110 punkt 6): de ändras inte, så de laddas ner när static.json byts (några
 *  gånger i veckan) i stället för med varje lägesfil. En bro utan linjer står inte med; läsaren ger den inga linjer, och den tiger i
 *  vägtestet. */
export function broarnasLinjer(bridges: Bridge[]): { id: string; linjer: [number, number][][] }[] {
  return bridges.flatMap((b) => (b.linjer?.length ? [{ id: b.id, linjer: b.linjer }] : []));
}

/** Den gamla broregeln (#38, pausad med #788), lägesfilens `bridges`: varje bro vars närmaste kalla och våta station (ytan högst
 *  +3 °C och fukt) ligger högst 15 km bort, med den stationens yta. Uppspelningen räknar den bredvid den nya (#1064, #1108). */
export function gamlaBroarna(stationer: { lon: number; lat: number; yta: number; fukt: boolean }[], bridgesIn: Bridge[]) {
  const cold = stationer.filter((w) => w.yta <= 3 && w.fukt);
  const ut: { id: string; lon: number; lat: number; road: string | null; yta: number | null; fukt: boolean }[] = [];
  for (const b of bridgesIn) {
    let best: typeof cold[number] | null = null, bestD = Infinity;
    for (const w of cold) {
      const d = Math.hypot((w.lon - b.lon) * 111_320 * Math.cos(b.lat * Math.PI / 180), (w.lat - b.lat) * 111_000);
      if (d < bestD) { bestD = d; best = w; }
    }
    if (best && bestD <= BRIDGE_M) ut.push({ id: b.id, lon: b.lon, lat: b.lat, road: b.road, yta: best.yta, fukt: true });
  }
  return ut;
}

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
    lat: Number(f.geometry.coordinates[1]), road: vagKod(f.properties.road), linjer: f.properties.linjer ?? [],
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
    // Brons linjer för de nya apparna (DECISIONS #1110 punkt 6); fältet finns bara när broarna är påslagna.
    ...(BROAR_TALAR ? { broar: broarnasLinjer(bridgesIn) } : {}),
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
  // APPENS BRYTARE (DECISIONS #1168): går tabellen inte att läsa utelämnas nyckeln, och appen behåller det den sparat.
  let android: ReturnType<typeof appBrytareLage> | null = null;
  try {
    const [r] = await q(`SELECT app_brytare_lage() AS l`);
    android = appBrytareLage((r?.l ?? {}) as Record<string, unknown>);
  } catch (e) {
    notes.push(`android: brytarna ej läsbara (${String((e as Error).message).slice(0, 80)}) — nyckeln utelämnas`);
  }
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
    bridges.push(...gamlaBroarna(allWx
      .filter((r) => !karantan.has(String(r.station_id)))
      .map((r) => ({ lon: Number(r.lon), lat: Number(r.lat), yta: Number(r.surface_temp_c), fukt: fukt(r) })), bridgesIn));
  }

  // ---- broarnas nya regel i skuggan (DECISIONS #1101 steg 2): ett eget fält som bara skuggan läser ----
  avsnitt = "broar_skugga";
  // Fail-soft: går arkivet inte att läsa blir fältet tomt och noterna säger varför. Inget annat i filen påverkas.
  let broarSkugga: BroSkugga = [];
  if (bridgesIn.length) {
    // Broarna med en station på bron (sql/181). En saknad tabell stoppar inte skuggan: då talar ingen bro (grannen är av), och noterna
    // säger det.
    let egnaStationer: BroStation[] = [];
    try {
      egnaStationer = (await q(`SELECT bro, station, huvud FROM bro_egen_station`))
        .map((x) => ({ bro: String(x.bro), station: String(x.station), huvud: String(x.huvud) }));
    } catch (e) {
      notes.push(`broarnas skugga: bro_egen_station ej läsbar (${String((e as Error).message).slice(0, 80)}) — ` +
        (BRO_GRANNEN ? "alla broar läser grannen" : "ingen bro talar"));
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
      // Villkor 6: stationerna som själva ger A2 nu, ur samma väderpunkter som appen läser (motorns tröskel +1 °C och fukt).
      const a2Nu = new Set(wx.filter((r) => r.surface_temp_c != null && Number(r.surface_temp_c) <= 1 && fukt(r)).map((r) => String(r.station_id)));
      broarSkugga = broarnasSkugga(bridgesIn, st, egnaStationer, { grannen: BRO_GRANNEN, a2: a2Nu });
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
    // Appens brytare (#1168): läses av Android från 0.4.6 (108). Saknas när tabellen inte gick att läsa.
    ...(android ? { android } : {}),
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
    // tystnar för vilt; de nya läser `djur` och säger djuret, "Älg vid vägen framöver." (#1190).
    wildlife: [] as unknown[],
    djur: djurRader.map((r) => ({
      id: String(r.deviation_id), lon: Number(r.lon), lat: Number(r.lat),
      art: djurart(r.message), slut: hhmmStockholm(r.end_time),
    })),
    bridges,
    // De nya apparna läser `broar` (DECISIONS #1101 steg 5); fältet finns bara när broarna är påslagna. Skuggan står inte här (#1113).
    ...(BROAR_TALAR ? { broar: broarnasLage(broarSkugga, bridgesIn) } : {}),
  };
  return { staticDoc, liveDoc, border, notes, delar, broarSkugga };
}

/** Djurslaget ur Trafikverkets fritext ("Älg i vägområdet …"), grundform eller null. Samma artlista som
 *  ingest/sources/polisen.ts. Rösten säger den: "Älg vid vägen framöver." (DECISIONS #1190). */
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
