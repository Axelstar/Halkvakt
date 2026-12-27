// admin-mcp, kärnan (DECISIONS #1060): JSON-RPC för Claude mot adminpanelen. Deno-fri och ren: den får meddelandet, vem som
// frågar (e-post och menyval, lästa om vid varje anrop) och datan, och lämnar svaret. index.ts sköter HTTP och inloggningen.
//
// Regler:
// - Ett verktyg kräver samma menyval som delen på admin.halkvakt.se. Saknas det svarar verktyget att det inte går, och
//   tools/list visar bara verktygen användaren får använda.
// - Bara summor om förarna: per kommun visas bara kommuner med minst 20 telefoner, avrundat till tiotal (sql/148).
// - Varje ändring loggas i admin_logg med vem som gjorde den. Inget verktyg skickar en notis eller tar bort något.

import { type Data, type Kort, type Tips, KATEGORIER, KATEGORINAMN, KOLUMNER, KOLUMNNAMN, rensaKort, rensaTips } from "../_shared/admin-data.ts";
import { KOMMUNNAMN } from "../_shared/kommunnamn.ts";

export const PROTOKOLL = ["2025-11-25", "2025-06-18", "2025-03-26"];
export type Jag = { epost: string; menyval: string[] };

const LAN: Record<string, string> = {
  "01": "Stockholms län", "03": "Uppsala län", "04": "Södermanlands län", "05": "Östergötlands län", "06": "Jönköpings län",
  "07": "Kronobergs län", "08": "Kalmar län", "09": "Gotlands län", "10": "Blekinge län", "12": "Skåne län", "13": "Hallands län",
  "14": "Västra Götalands län", "17": "Värmlands län", "18": "Örebro län", "19": "Västmanlands län", "20": "Dalarnas län",
  "21": "Gävleborgs län", "22": "Västernorrlands län", "23": "Jämtlands län", "24": "Västerbottens län", "25": "Norrbottens län",
};

const tal = (n: number) => new Intl.NumberFormat("sv-SE").format(n).replace(/ /g, " ");
const andring = (nu: number, fore: number) => {
  if (!fore) return nu ? "ny" : "oförändrat";
  const p = Math.round(((nu - fore) / fore) * 100);
  return p === 0 ? "oförändrat" : `${p > 0 ? "+" : "−"}${Math.abs(p)} %`;
};
const kl = (iso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
  .format(new Date(iso));
const text = (s: string, fel = false, struktur?: unknown) =>
  ({ content: [{ type: "text", text: s }], ...(struktur ? { structuredContent: struktur } : {}), ...(fel ? { isError: true } : {}) });

type Verktyg = { name: string; title: string; description: string; inputSchema: object; annotations: object; menyval: string };

const KORTFALT_SCHEMA = {
  rubrik: { type: "string", description: "Kortets rubrik, 1–120 tecken." },
  text: { type: "string", description: "Kort beskrivning, högst 2000 tecken." },
  kolumn: { type: "string", enum: KOLUMNER, description: "nu, nasta (Nästa), sedan eller klart." },
  omrade: { type: "string", description: "Område, t.ex. APPEN, WEBB, ADMIN, DATA, BOLAGET (högst 30 tecken)." },
  agare: { type: "string", description: "Vem som äger kortet, t.ex. Axel, Bengt, Malin eller Claude." },
};

export const VERKTYG: Verktyg[] = [
  {
    name: "oversikt", title: "Läget för Halkvakt", menyval: "statistik",
    description: "Startsidans tal på admin.halkvakt.se: telefoner med vakten igång per dag, röstvarningar, nya i introduktionen, hur många som delar kommunen och kan nås med notiser, jämfört med perioden innan.",
    inputSchema: { type: "object", properties: { dagar: { type: "integer", enum: [1, 7, 30], description: "Fönstret i dagar. Standard 7." } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "kommuner", title: "Förarna per kommun", menyval: "statistik",
    description: "Hur många telefoner som delar kommunen, per kommun. Bara kommuner med minst 20 telefoner visas, avrundat till tiotal.",
    inputSchema: { type: "object", properties: { lan: { type: "string", description: "Begränsa till ett län, t.ex. 'Skåne' eller länskoden '12'." } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "notiser", title: "Skickade notiser", menyval: "statistik",
    description: "Notiserna till förarna de senaste 14 dagarna: kommunvarningar och erbjudanden, med mottagare och hur många som gick fram. Prov till en enda telefon visas inte.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "varningar", title: "Röstvarningarna", menyval: "statistik",
    description: "Röstvarningarna som spelades i bilarna, per fara (halka, olycka, frysrisk, vilt, fartkamera, prognos, småvägar), jämfört med perioden innan, och på vilket avstånd.",
    inputSchema: { type: "object", properties: { dagar: { type: "integer", enum: [1, 7, 30], description: "Fönstret i dagar. Standard 7." } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "appversioner", title: "Appversionerna", menyval: "statistik",
    description: "Vilka appversioner förarna kör, per plattform, räknat i vaktdagar (telefoner med vakten igång per dygn), och felen per version.",
    inputSchema: { type: "object", properties: { dagar: { type: "integer", enum: [1, 7, 30], description: "Fönstret i dagar. Standard 7." } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "samtycken", title: "Samtyckena", menyval: "statistik",
    description: "Hur många telefoner som delar kommunen, har notiser och kommunvarningar på och sagt ja till erbjudanden, och platsvalen i introduktionen (Alltid, Medan appen används, Nej).",
    inputSchema: { type: "object", properties: { dagar: { type: "integer", enum: [1, 7, 30], description: "Fönstret i dagar. Standard 7." } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "motorn", title: "Motorn", menyval: "statistik",
    description: "Om kedjan mår bra: senaste hämtningen per källa, senaste vädermätningen och de schemalagda jobbens senaste körning och fel det senaste dygnet.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "tavlan", title: "Projektkartans tavla", menyval: "prioriteringar",
    description: "Teamets tavla på admin.halkvakt.se: korten i Nu, Nästa, Sedan och Klart med id, område och ägare.",
    inputSchema: { type: "object", properties: { kolumn: { type: "string", enum: KOLUMNER, description: "Visa bara en kolumn." } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "skapa_kort", title: "Nytt kort på tavlan", menyval: "prioriteringar",
    description: "Lägger ett nytt kort på tavlan. Hamnar i Nästa om ingen kolumn anges.",
    inputSchema: { type: "object", properties: KORTFALT_SCHEMA, required: ["rubrik"] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "andra_kort", title: "Ändra eller flytta ett kort", menyval: "prioriteringar",
    description: "Ändrar ett kort på tavlan, eller flyttar det till en annan kolumn (t.ex. kolumn: klart). Ange kortets id från tavlan och bara fälten som ska ändras.",
    inputSchema: { type: "object", properties: { id: { type: "integer", description: "Kortets id." }, ...KORTFALT_SCHEMA }, required: ["id"] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "social_tips", title: "Tipsen i sociala medier", menyval: "social",
    description: "Halkvakts egna inlägg i sociala medier (tips och nyheter om appen): förslagen som väntar, de godkända i kön, de postade och de slängda, med takten och klockslaget. Läs dem innan du föreslår nya, så att du inte upprepar något.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "foresla_inlagg", title: "Föreslå ett inlägg", menyval: "social",
    description: "Lägger ett nytt förslag till ett eget inlägg på Facebook, Instagram och X. Det postas aldrig av sig själv: en människa läser, ändrar och godkänner det på admin.halkvakt.se (Sociala medier → Tips). " +
      "Skriv på svenska, kort och sakligt, utan utropstecken och långa tankstreck. Påstå bara det appen gör i dag (produktboken), aldrig mer än datan säger, och en nyhet bara om en version som finns i App Store och Google Play. " +
      "Facebook-texten slutar med raden 'Ladda ner Halkvakt gratis:' och länkarna till båda butikerna; Instagram-texten med 'Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.' Båda slutar med taggarna, #halkvakt sist. " +
      "Börja aldrig en mening med Och. " +
      "Varje text knyter ämnet till hur Halkvakt hjälper: appen varnar för halka, frysrisk, olyckor, vilt och fartkameror med rösten och en notis, så att föraren kan fokusera på körningen, och varningarna bygger på Trafikverkets rapporter och vägväderstationernas mätningar. " +
      "Säker körning ska helst ha ett tal med källa (stat, stat_text, kalla, kalla_url) som du har läst hos källan, aldrig ur minnet, och ett foto som bakgrund.",
    inputSchema: {
      type: "object",
      properties: {
        kategori: { type: "string", enum: KATEGORIER, description: "sakerhet (säker körning), appen (om appen, också det som är nytt i appen) eller dela (tipsa någon)." },
        rubrik: { type: "string", description: "Bildens rubrik, högst 60 tecken. Får vara tom, då bär bildens text och talet bilden." },
        underrad: { type: "string", description: "Bildens korta text under rubriken, högst 160 tecken." },
        text: { type: "string", description: "Facebook-texten, högst 2200 tecken, med länkarna till butikerna." },
        text_ig: { type: "string", description: "Instagram-texten, högst 2200 tecken, utan länkar. X får den, kortad till 280 tecken." },
        inspiration: { type: "string", description: "Valfritt: id för det trendande inlägg (ur social_trender) som förslaget tog inspiration av." },
        bakgrund: { type: "string", description: "Valfritt, främst för sakerhet: ett foto som bakgrund, en direktlänk på images.unsplash.com eller images.pexels.com (fria licenser). Ange fotografen i bakgrund_av." },
        film: { type: "string", enum: ["rosten", "varningar", "planera", "kommun"], description: "Valfritt, för Om appen: en film av appens skärmar som postas som reel i stället för bilden. rosten: självstarten, rösten och notisen; varningar: vad appen varnar för och förvarningen; planera: Planera resa; kommun: varningar inom kommunen." },
        bakgrund_av: { type: "string", description: "Fotografen och bildbanken, t.ex. 'Kristaps Grundsteins / Unsplash'." },
        stat: { type: "string", description: "Valfritt, främst för sakerhet: ett tal som visas stort i bilden, högst 12 tecken, t.ex. '72 320' eller '30 %'. Kräver kalla." },
        stat_text: { type: "string", description: "Vad talet betyder, högst 90 tecken." },
        kalla: { type: "string", description: "Källan till talet: en myndighet, ett forskningsinstitut eller en organisation, t.ex. 'Transportstyrelsen'. Skriv också 'Källa: …' i texterna." },
        kalla_url: { type: "string", description: "Länken där talet står, som du har läst själv." },
      },
      required: ["kategori", "text", "text_ig"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "social_trender", title: "Trendande inlägg om trafik och säkerhet", menyval: "social",
    description: "Inlägg från bevakade Instagramkonton om trafik och säkerhet som går bättre än kontots vanliga, de senaste 30 dagarna, med text, siffror och id. " +
      "Använd dem som inspiration till Halkvakts egna tips (foresla_inlagg med inspiration = inläggets id): vilket ämne, vilken vinkel, vilken form som engagerar. " +
      "Kopiera aldrig text, bild eller formuleringar, nämn inte kontot och påstå inget om Halkvakt som inte stämmer.",
    inputSchema: { type: "object", properties: { antal: { type: "integer", description: "Hur många inlägg, 1–30. Standard 15." } } },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

const synliga = (jag: Jag) => VERKTYG.filter((v) => jag.menyval.includes(v.menyval))
  .map(({ menyval: _m, ...v }) => v);

// ---------- Verktygen ----------

type Oversikt = {
  idag: string; dagar_fonster: number;
  nu: Record<string, number>; fore: Record<string, number>;
  per_dag: { dag: string; aktiva: number; varningar: number; intro: number }[];
  enheter: Record<string, number>;
  kommuner: { kommun: string; antal: number }[];
  utskick: { slag: string; kommun: string | null; lan: string | null; rubrik: string; text: string; skapad: string; klar: string | null; skickade: number | null; fallna: number | null }[];
};

async function oversikt(arg: Record<string, unknown>, data: Data) {
  const dagar = [1, 7, 30].includes(Number(arg.dagar)) ? Number(arg.dagar) : 7;
  const o = await data.oversikt(dagar) as unknown as Oversikt;
  const nu = o.nu ?? {}, fore = o.fore ?? {}, e = o.enheter ?? {};
  const g = (k: string) => Number(nu[k] ?? 0), f = (k: string) => Number(fore[k] ?? 0);
  const snitt = Math.round(g("vaktdagar") / dagar), snittFore = Math.round(f("vaktdagar") / dagar);
  const fonster = dagar === 1 ? "i dag" : `de senaste ${dagar} dagarna`;
  const rader = [
    `Halkvakt ${fonster} (t.o.m. ${o.idag}), jämfört med ${dagar === 1 ? "i går" : `${dagar} dagarna innan`}:`,
    `- Telefoner med vakten igång: ${tal(snitt)} per dag i snitt (${andring(snitt, snittFore)}).`,
    `- Röstvarningar som spelades i bilen: ${tal(g("varningar"))} (${andring(g("varningar"), f("varningar"))}).`,
    `- Klara med introduktionen: ${tal(g("intro"))} (${andring(g("intro"), f("intro"))}). Plats Alltid: ${tal(g("alltid"))}, Medan appen används: ${tal(g("nar"))}, Nej: ${tal(g("nekad"))}. Notiser på: ${tal(g("notiser_pa"))}, nej: ${tal(g("notiser_nekad"))}.`,
    `- Telefoner som delar kommunen just nu: ${tal(e.delar ?? 0)} (iPhone ${tal(e.ios ?? 0)}, Android ${tal(e.android ?? 0)}). Kan nås med kommunvarning: ${tal(e.kommunvarning ?? 0)}. Ja till erbjudanden: ${tal(e.erbjudanden ?? 0)}.`,
    "Talen är räknade per dygn utan id: en telefon som kör två dagar räknas två gånger i vaktdagarna.",
  ];
  return text(rader.join("\n"), false, { dagar, nu, fore, enheter: e });
}

function lanKod(fritt: string): string | null {
  const q = fritt.trim().toLowerCase().replace(/s? län$/, "").replace(/ län$/, "");
  if (/^\d{1,2}$/.test(q)) return q.padStart(2, "0");
  const hit = Object.entries(LAN).find(([, n]) => n.toLowerCase().replace(/s? län$/, "").replace(/ län$/, "") === q);
  return hit ? hit[0] : null;
}

async function kommuner(arg: Record<string, unknown>, data: Data) {
  const o = await data.oversikt(7) as unknown as Oversikt;
  let lista = o.kommuner ?? [];
  let rubrik = "Telefoner som delar kommunen, per kommun";
  if (typeof arg.lan === "string" && arg.lan.trim()) {
    const kod = lanKod(arg.lan);
    if (!kod || !LAN[kod]) return text(`Hittar inget län som heter "${arg.lan}".`, true);
    lista = lista.filter((k) => k.kommun.startsWith(kod));
    rubrik += ` i ${LAN[kod]}`;
  }
  const rader = lista.map((k) => `- ${KOMMUNNAMN[k.kommun] ?? k.kommun} (${LAN[k.kommun.slice(0, 2)] ?? ""}): ${tal(k.antal)}`);
  return text([
    `${rubrik}:`,
    ...(rader.length ? rader : ["- Ingen kommun har 20 telefoner eller fler ännu."]),
    "Bara kommuner med minst 20 telefoner visas, avrundat till närmaste tiotal, så att ingen enskild förare syns.",
  ].join("\n"), false, { kommuner: lista.map((k) => ({ ...k, namn: KOMMUNNAMN[k.kommun] ?? null })) });
}

async function notiser(data: Data) {
  const o = await data.oversikt(7) as unknown as Oversikt;
  const u = o.utskick ?? [];
  if (!u.length) return text("Inga notiser till förarna de senaste 14 dagarna.");
  const mal = (x: Oversikt["utskick"][number]) => x.kommun ? (KOMMUNNAMN[x.kommun] ?? x.kommun) : x.lan ? (LAN[x.lan] ?? x.lan) : "okänt mål";
  return text([
    "Notiser till förarna, senaste 14 dagarna:",
    ...u.map((x) => `- ${kl(x.skapad)} · ${x.slag === "varning" ? "Kommunvarning" : "Erbjudande"} till ${mal(x)}: "${x.rubrik}" · ${x.klar ? `${tal(x.skickade ?? 0)} skickade${x.fallna ? `, ${tal(x.fallna)} föll` : ""}` : "inte skickad än"}`),
  ].join("\n"), false, { utskick: u });
}

const FARA: Record<string, string> = { accident: "Olycka", slippery_segment: "Halka", icing_point: "Frysrisk", wildlife: "Vilt",
  camera: "Fartkamera", kandidat: "Prognos", smavag: "Småvägar", viltstracka: "Viltsträcka" };
const AVSTAND: Record<string, string> = { pa_strackan: "redan på sträckan", under400: "under 400 m", "400-800": "400–800 m", "800-1200": "800–1 200 m", "1200-3000": "1,2–3 km", over3000: "över 3 km" };
type Detaljer = {
  idag: string; versioner: { app: string; version: string | null; vaktdagar: number; senaste_dygnet: number }[];
  fel_per_version: { app: string; version: string | null; fel: string; antal: number }[];
  varningar: { fara: string; nu: number; fore: number }[]; avstand: { avstand: string; antal: number }[];
  banner: { visad: number; tyst: number } | null; ersatta: number;
  val_per_dag: Record<string, number | string>[];
  motorn: { kallor: { kalla: string; senast: string }[]; senaste_matning: string | null; jobb: { namn: string; aktiv: boolean; senast: string | null; status: string | null; fel_dygn: number }[] };
};
const fonsterArg = (arg: Record<string, unknown>) => [1, 7, 30].includes(Number(arg.dagar)) ? Number(arg.dagar) : 7;
const sedan = (iso: string | null, nu: Date) => {
  if (!iso) return "aldrig";
  const min = Math.round((nu.getTime() - new Date(iso).getTime()) / 60000);
  return min < 60 ? `${min} min sedan` : min < 2880 ? `${Math.round(min / 60)} h sedan` : `${Math.round(min / 1440)} dygn sedan`;
};

async function varningar(arg: Record<string, unknown>, data: Data) {
  const dagar = fonsterArg(arg);
  const d = await data.detaljer(dagar) as unknown as Detaljer;
  const summa = d.varningar.reduce((s, x) => s + x.nu, 0), fore = d.varningar.reduce((s, x) => s + x.fore, 0);
  const totAv = d.avstand.reduce((s, x) => s + x.antal, 0) || 1;
  return text([
    `Röstvarningar ${dagar === 1 ? "i dag" : `de senaste ${dagar} dagarna`}: ${tal(summa)} (${andring(summa, fore)}).`,
    ...d.varningar.map((x) => `- ${FARA[x.fara] ?? x.fara}: ${tal(x.nu)} (${andring(x.nu, x.fore)})`),
    `Avstånd när rösten talade: ${d.avstand.map((x) => `${AVSTAND[x.avstand] ?? x.avstand} ${Math.round(100 * x.antal / totAv)} %`).join(", ")}.`,
    d.banner ? `Bannern visades ${tal(d.banner.visad)} gånger och var tyst ${tal(d.banner.tyst)}. Ersatta kort: ${tal(d.ersatta)}.` : "",
  ].filter(Boolean).join("\n"), false, { varningar: d.varningar, avstand: d.avstand });
}

async function appversioner(arg: Record<string, unknown>, data: Data) {
  const dagar = fonsterArg(arg);
  const d = await data.detaljer(dagar) as unknown as Detaljer;
  const tot = d.versioner.reduce((s, x) => s + x.vaktdagar, 0) || 1;
  return text([
    `Appversioner ${dagar === 1 ? "i dag" : `de senaste ${dagar} dagarna`}, i vaktdagar (telefoner med vakten igång per dygn):`,
    ...d.versioner.map((x) => `- ${x.app === "ios" ? "iPhone" : "Android"} ${x.version ?? "okänd"}: ${tal(x.vaktdagar)} (${Math.round(100 * x.vaktdagar / tot)} %), i går ${tal(x.senaste_dygnet)}`),
    d.fel_per_version.length ? `Fel: ${d.fel_per_version.slice(0, 8).map((x) => `${x.app} ${x.version ?? "?"} ${x.fel} ${tal(x.antal)}`).join(", ")}.` : "Inga fel räknade.",
  ].join("\n"), false, { versioner: d.versioner, fel: d.fel_per_version });
}

async function samtycken(arg: Record<string, unknown>, data: Data) {
  const dagar = fonsterArg(arg);
  const o = await data.oversikt(dagar) as unknown as Oversikt;
  const e = o.enheter ?? {}, nu = o.nu ?? {};
  return text([
    `Telefoner som delar kommunen: ${tal(e.delar ?? 0)} (iPhone ${tal(e.ios ?? 0)}, Android ${tal(e.android ?? 0)}), med notisadress ${tal(e.notisadress ?? 0)}, kommunvarningar på ${tal(e.kommunvarning ?? 0)}, ja till erbjudanden ${tal(e.erbjudanden ?? 0)}.`,
    "Obs: frågan om kommunen finns bara i appversioner från 0.4.3, så talen gäller de telefoner som kör en sådan version. Den som säger nej skickar ingenting och räknas inte.",
    `Platsvalen i introduktionen ${dagar === 1 ? "i dag" : `de senaste ${dagar} dagarna`}: Alltid ${tal(nu.alltid ?? 0)}, Medan appen används ${tal(nu.nar ?? 0)}, Nej ${tal(nu.nekad ?? 0)}. Notiser på ${tal(nu.notiser_pa ?? 0)}, nej ${tal(nu.notiser_nekad ?? 0)}.`,
  ].join("\n"), false, { enheter: e, val: nu });
}

async function motorn(data: Data, nu = new Date()) {
  const d = await data.detaljer(1) as unknown as Detaljer;
  const m = d.motorn;
  const felande = m.jobb.filter((j) => j.fel_dygn > 0 || j.status === "failed");
  return text([
    `Senaste vädermätningen: ${sedan(m.senaste_matning, nu)}.`,
    "Senaste hämtningen per källa:",
    ...m.kallor.map((k) => `- ${k.kalla}: ${sedan(k.senast, nu)}`),
    `Schemalagda jobb: ${m.jobb.length}, varav ${m.jobb.filter((j) => j.aktiv).length} aktiva. ${felande.length ? `Med fel senaste dygnet: ${felande.map((j) => `${j.namn} (${j.fel_dygn})`).join(", ")}.` : "Inga fel senaste dygnet."}`,
  ].join("\n"), false, m);
}

const kortRad = (k: Kort) => `- #${k.id} ${k.rubrik}${k.omrade ? ` [${k.omrade}]` : ""}${k.agare ? ` · ${k.agare}` : ""}${k.text ? `: ${k.text}` : ""}`;

async function tavlan(arg: Record<string, unknown>, data: Data) {
  const alla = await data.tavlan();
  const kol = KOLUMNER.filter((k) => !arg.kolumn || arg.kolumn === k);
  const delar = kol.map((k) => {
    const ks = alla.filter((x) => x.kolumn === k);
    return [`${KOLUMNNAMN[k]} (${ks.length})`, ...(ks.length ? ks.map(kortRad) : ["- (tomt)"])].join("\n");
  });
  return text(delar.join("\n\n"), false, { kort: alla.filter((x) => kol.includes(x.kolumn)) });
}

async function skapaKort(arg: Record<string, unknown>, data: Data, jag: Jag) {
  const r = rensaKort(arg, true);
  if ("fel" in r) return text(`Kortet skapades inte: ${r.fel}.`, true);
  const k = await data.skapaKort(r.kort, jag.epost);
  await data.logg(jag.epost, "claude", "skapa_kort", { id: k.id, ...r.kort });
  return text(`Kortet #${k.id} "${k.rubrik}" ligger nu i ${KOLUMNNAMN[k.kolumn]}.`, false, { kort: k });
}

async function andraKort(arg: Record<string, unknown>, data: Data, jag: Jag) {
  const id = Number(arg.id);
  if (!Number.isInteger(id) || id < 1) return text("Ange kortets id (ett heltal) från tavlan.", true);
  const { id: _id, ...falt } = arg;
  const r = rensaKort(falt, false);
  if ("fel" in r) return text(`Kortet ändrades inte: ${r.fel}.`, true);
  const k = await data.andraKort(id, r.kort, jag.epost);
  if (!k) return text(`Det finns inget kort #${id}.`, true);
  await data.logg(jag.epost, "claude", "andra_kort", { id, ...r.kort });
  return text(`Kortet #${k.id} "${k.rubrik}" är ändrat och ligger i ${KOLUMNNAMN[k.kolumn]}.`, false, { kort: k });
}

const STATUSNAMN: Record<Tips["status"], string> = { forslag: "Förslag", godkand: "Godkänt, i kön", postad: "Postat", slangd: "Slängt" };

async function socialTips(data: Data) {
  const [tips, inst] = await Promise.all([data.tipsen(), data.installningar()]);
  const t = (inst.find((r) => r.nyckel === "tips")?.varde ?? { takt: "av", kl: "18:00" }) as { takt: string; kl: string };
  const takt = t.takt === "dag" ? `varje dag från kl. ${t.kl}` : t.takt === "varannan" ? `varannan dag från kl. ${t.kl}` : "avstängda";
  const grupp = (s: Tips["status"]) => {
    const ts = tips.filter((x) => x.status === s);
    return [`${STATUSNAMN[s]} (${ts.length})`, ...(ts.length ? ts.slice(0, 40).map((x) =>
      `- #${x.id} [${KATEGORINAMN[x.kategori]}] ${x.rubrik}${x.underrad ? `: ${x.underrad}` : ""}${x.postad ? ` · postat ${kl(x.postad)}` : ""}`) : ["- (inga)"])].join("\n");
  };
  return text([`Tipsen postas ${takt}, ett i taget i den ordning de godkändes.`, "",
    ...(["forslag", "godkand", "postad", "slangd"] as const).map(grupp)].join("\n\n"), false, { installning: t, tips });
}

async function foreslaInlagg(arg: Record<string, unknown>, data: Data, jag: Jag) {
  const r = rensaTips(arg, true);
  if ("fel" in r) return text(`Förslaget lades inte: ${r.fel}.`, true);
  const t = await data.skapaTips(r.tips, `Claude (${jag.epost})`);
  await data.logg(jag.epost, "claude", "foresla_inlagg", { id: t.id, kategori: t.kategori, rubrik: t.rubrik });
  return text(`Förslaget #${t.id} "${t.rubrik}" väntar nu på att någon godkänner det på admin.halkvakt.se (Sociala medier → Tips).`, false, { tips: t });
}

async function socialTrender(arg: Record<string, unknown>, data: Data) {
  const antal = Number.isInteger(arg.antal) && (arg.antal as number) >= 1 && (arg.antal as number) <= 30 ? arg.antal as number : 15;
  const t = await data.trender();
  const lista = t.trender.slice(0, antal);
  if (!lista.length) return text("Inga trender än: kontona läses en gång om dygnet (trender.yml).");
  const tagna = new Set(t.tips.map((x) => x.inspiration));
  return text([
    "Trendande inlägg, starkast först (poäng = engagemang mot kontots eget median; 1 är ett vanligt inlägg):",
    ...lista.map((x) => `- id ${x.id} · @${x.konto} · ${kl(x.tid)} · poäng ${x.poang} · ${x.gilla ?? "?"} gilla, ${x.kommentarer ?? "?"} kommentarer` +
      `${tagna.has(x.id) ? " · har redan ett Halkvakt-förslag" : ""}\n  ${x.text.replace(/\s+/g, " ").slice(0, 300)}`),
    "Ta inspiration, kopiera inte. Ange inläggets id som inspiration i foresla_inlagg.",
  ].join("\n"), false, { trender: lista });
}

// ---------- JSON-RPC ----------

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const svar = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fel = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Ett JSON-RPC-meddelande in, svaret ut. Notiser (utan id) får null: HTTP-lagret svarar då 202 utan kropp. */
export async function hantera(m: Rpc, jag: Jag, data: Data): Promise<object | null> {
  if (!m || typeof m !== "object" || m.jsonrpc !== "2.0" || typeof m.method !== "string") return fel(m?.id, -32600, "Ogiltig förfrågan");
  if (m.id === undefined) return null;
  switch (m.method) {
    case "initialize": {
      const onskad = String(m.params?.protocolVersion ?? "");
      return svar(m.id, {
        protocolVersion: PROTOKOLL.includes(onskad) ? onskad : PROTOKOLL[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "halkvakt-admin", title: "Halkvakt admin", version: "1.0.0", websiteUrl: "https://admin.halkvakt.se" },
        instructions: `Halkvakts interna adminpanel, inloggad som ${jag.epost}. Läget för appen (summor, aldrig enskilda förare), teamets tavla och förslag till egna inlägg i sociala medier (som en människa godkänner). Skriv tal på svenska: mellanslag i tusental, decimalkomma. Ändringar på tavlan loggas med användarens namn.`,
      });
    }
    case "ping": return svar(m.id, {});
    case "tools/list": return svar(m.id, { tools: synliga(jag) });
    case "tools/call": {
      const namn = String(m.params?.name ?? "");
      const arg = (m.params?.arguments ?? {}) as Record<string, unknown>;
      const v = VERKTYG.find((x) => x.name === namn);
      if (!v) return fel(m.id, -32602, `Okänt verktyg: ${namn}`);
      if (!jag.menyval.includes(v.menyval)) return svar(m.id, text(`${jag.epost} har inte behörighet till ${v.title.toLowerCase()}. Axel ger behörighet under Åtkomst på admin.halkvakt.se.`, true));
      try {
        if (namn === "oversikt") return svar(m.id, await oversikt(arg, data));
        if (namn === "kommuner") return svar(m.id, await kommuner(arg, data));
        if (namn === "notiser") return svar(m.id, await notiser(data));
        if (namn === "varningar") return svar(m.id, await varningar(arg, data));
        if (namn === "appversioner") return svar(m.id, await appversioner(arg, data));
        if (namn === "samtycken") return svar(m.id, await samtycken(arg, data));
        if (namn === "motorn") return svar(m.id, await motorn(data));
        if (namn === "tavlan") return svar(m.id, await tavlan(arg, data));
        if (namn === "skapa_kort") return svar(m.id, await skapaKort(arg, data, jag));
        if (namn === "andra_kort") return svar(m.id, await andraKort(arg, data, jag));
        if (namn === "social_tips") return svar(m.id, await socialTips(data));
        if (namn === "social_trender") return svar(m.id, await socialTrender(arg, data));
        if (namn === "foresla_inlagg") return svar(m.id, await foreslaInlagg(arg, data, jag));
        return fel(m.id, -32602, `Okänt verktyg: ${namn}`);
      } catch {
        return svar(m.id, text("Datan gick inte att hämta just nu. Försök igen om en stund.", true));
      }
    }
    default: return fel(m.id, -32601, `Okänd metod: ${m.method}`);
  }
}
