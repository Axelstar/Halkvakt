// Halkvakt live — inlägg till Facebook-sidan och Instagram (kort #281; DECISIONS #598, #599, #600).
// Körs i halkvakt-live.yml två gånger om dygnet (morgonrapporten 05:50 och händelserna 11:30, DECISIONS #1142) och i halkvakt-larm.yml var 30:e minut (DECISIONS #627):
//   node marknadsforing/posta.mjs bild    → väljer händelsen, skriver inlagg/DATUM-PASS.jpg + .json och live-historik.json,
//                                           och lägger utkastet i social_utkast (DECISIONS #937): bild körs 30 min före passet
//   node marknadsforing/posta.mjs koll    → finns ett larm att posta? (har=ja|nej i GITHUB_OUTPUT; ritar och skriver inget)
//   node marknadsforing/posta.mjs bild --live → ritar larmet till inlagg/DATUM-live-HHMM.jpg + .json (ingen historik)
//   node marknadsforing/posta.mjs skicka  → postar bilden och texten (bilden måste vara pushad: Meta hämtar den via raw-URL);
//                                           X får bilden ur arbetsträdet och textX(), när X_API_KEY m.fl. finns (DECISIONS #645);
//   node marknadsforing/posta.mjs ikapp-x → lägger HV_NAMN på X, för ett inlägg som redan nått Facebook (rör inget annat)
//   node marknadsforing/posta.mjs manuell-x → postar en handgjord HV_NAMN.jpg med textX ur HV_NAMN.json, bara på X
//   node marknadsforing/posta.mjs matning-x → veckans siffror för våra egna X-inlägg till x-matning.json (måndag morgon)
//   node marknadsforing/posta.mjs tips-koll → är det dags för ett godkänt tips? (har=ja|nej; DECISIONS #1082)
//   node marknadsforing/posta.mjs tips    → ritar det äldsta godkända tipset till inlagg/DATUM-tips.jpg + .json
//                                           HV_NAMN väljer filerna, annars dagens pass
// Utan META_PAGE_ID/META_PAGE_TOKEN är "skicka" en torrkörning: texten skrivs ut, inget postas.
// Med DATABASE_URL läser "skicka" dagslägets utkast i social_utkast: slängt i admin ⇒ inget postas, ändrad text ⇒ den postas.
// HV_NU=<ISO-tid> låter en torrkörning låtsas att klockan är en annan.
//
// Urvalet är larmdisciplinen i appen överförd till flödet: EN vinnare per körning, i prioritetsordning.
// LARMEN (gula, DECISIONS #627): SMHI-varning > höstens första. De prövas var 30:e minut av halkvakt-larm.yml
// (`bild --live`), postas när det händer och räknas inte mot dagslägets inlägg; högst fyra larm per dygn.
// DAGSLÄGET (DECISIONS #1142): 05:50 morgonrapporten, om något län har rapporterad halka. 11:30 en händelse, bara när det finns
// en: stor förändring > höstens kallaste > veckan (söndagar). Högst ett inlägg per pass. Samma sorts inlägg för samma län (eller samma varning) högst en gång per 20 timmar, larm som dagsläge.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHmac, randomBytes } from "node:crypto";
import { vagText, stracka } from "./annonsstyrning.mjs";
import { lanskarta } from "./lanskarta.mjs";
import { html, tipsHtml, egenBild, bildtexter, BILDTEXT, MAX_LAN, LARMTYPER, minus, veckodag } from "./bildmall.mjs";
import { TEXT, textmallar, fyll } from "./textmallar.mjs";
import { instagram as reelInstagram, facebook as reelFacebook } from "./reels.mjs";
import { FILMER } from "./filmer.mjs";
import { smhiHtml, langdSmhi, stillTid, MAX_VARNINGAR } from "./smhifilm.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = process.env.HV_LAN_URL ?? "https://halkvakt.se/data/lan.json";
const META = process.env.HV_META_URL ?? "https://halkvakt.se/data/meta.json";
const STRACKOR = process.env.HV_STRACKOR_URL ?? "https://halkvakt.se/data/strackor.json";
const VAGLAG = process.env.HV_VAGLAG_URL ?? "https://halkvakt.se/data/vaglag.geojson";
const SVEPMALL = join(HERE, "svep-mall", "halkvakt-svep.html");
const RAW = "https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/inlagg";
const GRAPH = "https://graph.facebook.com/v23.0";

// Ett län tas med när Trafikverket rapporterar halka på minst ett vägavsnitt eller minst tre
// stationer visar vägbana på 0 °C eller kallare.
const MIN_HALT = 1, MIN_KALLA = 3;
// Spärrarna (DECISIONS #600). 20 h och inte 24 h för samma nyckel: pulsklockans morgon får inte fastna en minut för tidigt.
const SAMMA_NYCKEL_H = 20;
// Larmen (DECISIONS #627): utanför dagslägets inlägg, men högst fyra per dygn — en stormdag med tio SMHI-varningar ska inte
// bli tio inlägg i rad. Varje SMHI-inlägg räknar redan upp varningarna som inte fick eget inlägg.
const MAX_LARM_PER_DYGN = 4;
// Stor förändring mot samma tid i går: halkan minst fördubblad och minst +10 vägavsnitt, eller minst två nya län.
const FORANDRING_FAKTOR = 2, FORANDRING_MIN = 10, NYA_LAN_MIN = 2;
// Höstens kallaste: minst 0,5 °C under säsongens lägsta och högst −3 °C.
const REKORD_STEG = 0.5, REKORD_TAK = -3;
const HISTORIK_DYGN = 14;
// SMHI-varningar som rör väglaget. Vind till havs och liknande tas inte med.
const SMHI_VAG = /snö|underkyl|isbel|ishalk|halk/i;

const TZ = "Europe/Stockholm";
const tid = iso => new Date(iso).toLocaleTimeString("sv-SE", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dag = iso => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ });
const timme = iso => Number(new Date(iso).toLocaleTimeString("sv-SE", { timeZone: TZ, hour: "2-digit" }));
const datumText = iso => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const timmarMellan = (a, b) => (Date.parse(b) - Date.parse(a)) / 36e5;
const lista = ord => ord.length < 2 ? ord.join("") : ord.slice(0, -1).join(", ") + " och " + ord.at(-1);

export function pass(iso) {
  const h = timme(iso);
  return h < 10 ? "morgon" : h < 15 ? "lunch" : "kvall";
}

export function sasong(iso) {
  const [y, m] = dag(iso).split("-").map(Number);
  return m >= 9 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
}

export const raknas = l => l.halt >= MIN_HALT || l.kalla >= MIN_KALLA;

export function valjLan(lan) {
  return lan.filter(raknas).sort((a, b) => b.halt - a.halt || b.kalla - a.kalla);
}

export function rad(l) {
  const delar = [];
  if (l.halt) delar.push(`halka på ${l.halt} av ${l.vagavsnitt} vägavsnitt`);
  if (l.kalla) delar.push(`${l.kalla} ${l.kalla === 1 ? "station" : "stationer"} under noll`);
  if (l.kallast) delar.push(`kallast ${minus(l.kallast.yta)} °C vid ${l.kallast.namn}`);
  if (l.olyckor) delar.push(`${l.olyckor} ${l.olyckor === 1 ? "olycka" : "olyckor"}`);
  return `${l.kort}: ${delar.join(", ")}.`;
}

// Inläggens fasta rader står i textmallar.mjs och kan ändras i admin (FÖRSLAG DECISIONS #1084): länkraden (Facebook klickbar,
// Instagram pekar på profilen), appraden med båda butikerna (DECISIONS #601, #944), oberoende-raden (#610) och taggarna (#622).
// Standardraderna tills bild() eller tips() har läst admins rader ur databasen.
let X = TEXT;
const mallrad = (nyckel, v) => fyll(X[nyckel], v);
const lanTagg = l => "#" + l.kort.replace(/s? län$/, "").replace(/\s+/g, "");

// Gemensam svans för alla inlägg: länk, app, källa och taggar.
function svans(kanal, kalla, lanen) {
  // #halkvakt sist i varje inlägg, så att inläggen samlas under vårt namn (Axel 17/10, DECISIONS #622).
  const ord = nyckel => mallrad(nyckel).split(" ").filter(Boolean);
  const taggar = [...ord("taggar.forst"), ...lanen.map(lanTagg), ...ord("taggar.sist")];
  // Bengts förslag 17/10 (DECISIONS #610): säg att vi är oberoende, så att ingen tror att inlägget kommer från Trafikverket.
  return ["", mallrad(`lank.${kanal}`), mallrad(`app.${kanal}`), "", mallrad("oberoende", { kalla }), "", [...new Set(taggar)].join(" ")];
}

export function bildtext(alla, generatedAt, kanal = "facebook", forsta = `Halkläget kl. ${tid(generatedAt)}, ${datumText(generatedAt)}.`) {
  const valda = alla.slice(0, MAX_LAN), fler = alla.length - valda.length;
  return [
    forsta,
    "",
    ...valda.map(rad),
    ...(fler ? [mallrad("fler", { antal: fler })] : []),
    ...svans(kanal, "Trafikverkets öppna data", valda),
  ].join("\n");
}

// ---------- Historiken ----------

function kallastNu(lan, iso) {
  const k = lan.filter(l => l.kallast).sort((a, b) => a.kallast.yta - b.kallast.yta)[0];
  return k ? { yta: k.kallast.yta, namn: k.kallast.namn, kort: k.kort, tid: iso } : null;
}

// The coldest road surface in a saved snapshot; `lan` gives the county its name.
function kallastI(b, lan) {
  const [kod, l] = Object.entries(b.lan).filter(([, l]) => l.y !== null).sort((x, y) => x[1].y - y[1].y)[0] ?? [];
  return l ? { yta: l.y, namn: l.n, kort: lan.find(x => String(x.kod) === kod)?.kort ?? "", tid: b.matt ?? b.tid } : null;
}

export function nyHistorik(iso, state, lan) {
  // Län som redan haft halka i höst (generatorns state.json) eller som räknas i dag är redan "sedda":
  // första körningen får aldrig påstå en första gång den inte själv har sett.
  const forsta = {};
  if (state?.season === sasong(iso)) for (const [kod, d] of Object.entries(state.lan ?? {})) forsta[kod] = d;
  for (const l of lan) if (raknas(l) && !forsta[l.kod]) forsta[l.kod] = dag(iso);
  return { sasong: sasong(iso), forsta, kallaste: kallastNu(lan, iso), bilder: [] };
}

export function lagg(historik, iso, lan) {
  const bild = { tid: iso, lan: Object.fromEntries(lan.map(l => [l.kod, { h: l.halt, k: l.kalla, y: l.kallast?.yta ?? null, n: l.kallast?.namn ?? null }])), matt: lan.generatedAt };
  const bilder = [...historik.bilder, bild].filter(b => timmarMellan(b.tid, iso) <= HISTORIK_DYGN * 24);
  const forsta = { ...historik.forsta };
  for (const l of lan) if (raknas(l) && !forsta[l.kod]) forsta[l.kod] = dag(iso);
  // The morning's coldest waits for the event pass at 11:30, which compares it with the record before today (kallaste()).
  const matt = pass(iso) === "morgon" ? [] : [...bilder.map(b => kallastI(b, lan)), kallastNu(lan, iso)];
  const kallaste = [historik.kallaste, ...matt].filter(Boolean).sort((a, b) => a.yta - b.yta)[0] ?? null;
  return { ...historik, forsta, kallaste, bilder };
}

// Ögonblicksbilden närmast 24 h före, men bara inom 20–28 h — annars finns inget "samma tid i går".
function igar(historik, iso) {
  return historik.bilder
    .map(b => ({ b, d: Math.abs(timmarMellan(b.tid, iso) - 24) }))
    .filter(x => x.d <= 4)
    .sort((a, b) => a.d - b.d)[0]?.b ?? null;
}

// ---------- Spärrarna ----------

const somLista = v => Array.isArray(v) ? v : [{ ...v, typ: "lista", nyckel: "lista" }];   // 16/10 skrevs ett enda kvitto per dag

export function inlaggIdag(postat, iso) {
  return postat[dag(iso)] ? somLista(postat[dag(iso)]) : [];
}

const allaInlagg = postat => Object.values(postat).flatMap(somLista);

export function sparr(postat, iso, larm = false) {
  // Ett inlägg om flera läns första gång har en kopia per län; kopiorna är inga egna inlägg.
  // Larmen och dagsläget har var sin räkning: ett larm tar aldrig en av dagslägets platser (DECISIONS #627).
  // Tipsen (DECISIONS #1082) har sin egen räkning, tipsDags(), och tar ingen av dagslägets eller larmens platser.
  const egna = p => !p.kopia && p.typ !== "tips" && LARMTYPER.has(p.typ) === larm;
  if (larm) return inlaggIdag(postat, iso).filter(egna).length >= MAX_LARM_PER_DYGN ? `redan ${MAX_LARM_PER_DYGN} larm i dag` : null;
  return inlaggIdag(postat, iso).filter(egna).some(p => (p.pass ?? pass(p.tid)) === pass(iso)) ? `redan ett inlägg i passet ${pass(iso)} i dag` : null;
}

const nyligen = (postat, iso, nyckel) =>
  allaInlagg(postat).some(p => p.nyckel === nyckel && timmarMellan(p.tid, iso) < SAMMA_NYCKEL_H);

// ---------- Händelserna, i prioritetsordning ----------

// Bildens fasta ord (bildmall.mjs BILDTEXTER). Standardorden tills bild() eller tips() har läst admins texter ur databasen.
let T = BILDTEXT;

function smhi(nu, lan, meta, historik, postat) {
  const varningar = (meta?.smhi_vinter ?? []).filter(v => SMHI_VAG.test(v.event) && !/havs?\b/i.test(v.omrade));
  const nyckel = v => `smhi:${v.event}:${v.omrade}:${v.niva_kod}`;
  const ny = varningar.find(v => !nyligen(postat, nu, nyckel(v)));
  if (!ny) return null;
  // The reel shows every warning in force, the new one first, so a receipt is written for each of them (DECISIONS #1147).
  const visade = [ny, ...varningar.filter(v => v !== ny)].slice(0, MAX_VARNINGAR);
  const valda = valjLan(lan);
  const fler = varningar.length - 1;
  const forsta = mallrad("smhi.forsta", { niva: ny.niva.toLowerCase(), handelse: ny.event.toLowerCase(), omrade: ny.omrade }) +
    (fler ? " " + mallrad("smhi.fler", { varningar: `${fler} varning${fler === 1 ? "" : "ar"}` }) : "");
  const text = kanal => [
    forsta,
    ...(valda.length ? ["", mallrad("smhi.lage", { tid: tid(lan.generatedAt) }), ...valda.slice(0, MAX_LAN).map(rad)] : []),
    ...svans(kanal, "SMHI och Trafikverkets öppna data", valda.slice(0, MAX_LAN)),
  ].join("\n");
  return {
    typ: "smhi", nyckel: nyckel(ny), alla: visade.map(nyckel), film: "smhi", varningar: visade,
    rubrik: `${ny.niva} varning: ${ny.event}`, underrad: ny.omrade + (fler ? ` och ${fler} till` : ""),
    lan: valda, text: text("facebook"), textIg: text("instagram"),
  };
}

function forstaGangen(nu, lan, meta, historik, postat) {
  // The history is written twice a day since DECISIONS #1142, so the receipts also say which counties have had their first this season.
  const larmade = new Set(allaInlagg(postat).filter(p => p.typ === "forsta" && sasong(p.tid) === sasong(nu)).map(p => p.nyckel));
  const nya = valjLan(lan).filter(l => !historik.forsta[l.kod] && !larmade.has(`forsta:${l.kod}`));
  if (!nya.length) return null;
  const nar = { morgon: "I natt", lunch: "I dag", kvall: "I kväll" }[pass(nu)];
  const vad = nya.every(l => l.halt) ? "halka" : nya.every(l => !l.halt) ? "minusgrader på vägbanan" : "halka och minusgrader";
  const text = kanal => [
    mallrad("forsta.forsta", { nar, vad, lan: lista(nya.map(l => l.kort)) }),
    "",
    ...nya.slice(0, MAX_LAN).map(rad),
    "",
    mallrad("forsta.uppmaning"),
    ...svans(kanal, "Trafikverkets öppna data", nya.slice(0, MAX_LAN)),
  ].join("\n");
  const ett = nya.length === 1;
  return {
    typ: "forsta", nyckel: `forsta:${nya[0].kod}`, alla: nya.map(l => `forsta:${l.kod}`),
    ikon: vad === "minusgrader på vägbanan" ? "frys" : "halka",   // en ikon per fara (guiden, avsnitt 05)
    etikett: T["forsta.etikett"],
    rubrik: ett ? `Första ${vad === "halka" ? "halkan" : "minusgraderna"} i ${nya[0].kort}` : `Höstens första ${vad}`,
    underrad: `${nar.toLowerCase()} · ${datumText(nu)}`,
    lyft: ett ? { stort: nya[0].halt ? String(nya[0].halt) : String(nya[0].kalla), liten: nya[0].halt
      ? `av ${nya[0].vagavsnitt} vägavsnitt med halka`
      : "stationer med vägbanan under noll", fot: [
        nya[0].halt && nya[0].kalla ? `${nya[0].kalla} stationer under noll` : "",
        nya[0].kallast ? `kallast ${minus(nya[0].kallast.yta)} °C vid ${nya[0].kallast.namn}` : "",
      ].filter(Boolean).join(" · ") } : null,
    lan: ett ? [] : nya, text: text("facebook"), textIg: text("instagram"),
  };
}

function forandring(nu, lan, meta, historik, postat) {
  const forr = igar(historik, nu);
  if (!forr || nyligen(postat, nu, "forandring")) return null;
  const summa = lan.reduce((s, l) => s + l.halt, 0);
  const summaForr = Object.values(forr.lan).reduce((s, l) => s + l.h, 0);
  const nyaLan = lan.filter(l => l.halt >= MIN_HALT && !(forr.lan[l.kod]?.h >= MIN_HALT));
  const vaxt = summa >= FORANDRING_FAKTOR * summaForr && summa - summaForr >= FORANDRING_MIN;
  if (!vaxt && nyaLan.length < NYA_LAN_MIN) return null;
  const valda = valjLan(lan);
  const text = kanal => [
    mallrad("forandring.forsta", { nu: summa, igar: summaForr }),
    ...(nyaLan.length ? [mallrad("forandring.nya", { lan: lista(nyaLan.map(l => l.kort)) })] : []),
    "",
    ...valda.slice(0, MAX_LAN).map(rad),
    ...(valda.length > MAX_LAN ? [mallrad("fler", { antal: valda.length - MAX_LAN })] : []),
    ...svans(kanal, "Trafikverkets öppna data", valda.slice(0, MAX_LAN)),
  ].join("\n");
  return {
    typ: "forandring", nyckel: "forandring",
    etikett: T["forandring.etikett"], rubrik: T["forandring.rubrik"], underrad: T["forandring.underrad"],
    lyft: { stort: `${summaForr} → ${summa}`, liten: nyaLan.length ? `ny halka i ${lista(nyaLan.map(l => l.kort))}` : "" },
    lan: valda, text: text("facebook"), textIg: text("instagram"),
  };
}

function kallaste(nu, lan, meta, historik, postat) {
  // The night's coldest is measured by the morning pass, so today's snapshots count too, against the record before today.
  const idag = historik.bilder.filter(b => dag(b.tid) === dag(nu)).map(b => kallastI(b, lan));
  const tidigare = historik.bilder.filter(b => dag(b.tid) !== dag(nu)).map(b => kallastI(b, lan));
  const lagst = alla => alla.filter(Boolean).sort((a, b) => a.yta - b.yta)[0];
  const nuKall = kallastNu(lan, lan.generatedAt), k = lagst([nuKall, ...idag]), forr = historik.kallaste && lagst([historik.kallaste, ...tidigare]);
  if (!k || !forr || k.yta > REKORD_TAK || k.yta > forr.yta - REKORD_STEG || nyligen(postat, nu, "kallaste")) return null;
  const l = lan.find(x => x.kort === k.kort);
  // En punktkälla: stationen och länet, aldrig ett avstånd (CLAUDE.md).
  const text = kanal => [
    mallrad("kallaste.forsta", { yta: minus(k.yta), station: k.namn, lan: k.kort, tid: tid(k.tid) }),
    mallrad("kallaste.andra", { forra: minus(forr.yta), forra_station: forr.namn }),
    "",
    ...(k === nuKall ? [] : [mallrad("smhi.lage", { tid: tid(lan.generatedAt) })]),   // the county's line is the situation now
    rad(l),
    ...svans(kanal, "Trafikverkets öppna data", [l]),
  ].join("\n");
  return {
    typ: "kallaste", nyckel: "kallaste",
    etikett: T["kallaste.etikett"], rubrik: T["kallaste.rubrik"], underrad: `${k.namn}, ${k.kort} · kl. ${tid(k.tid)}`,
    lyft: { stort: `${minus(k.yta)}°`, liten: "på vägbanan", fot: `Förra lägsta: ${minus(forr.yta)} °C vid ${forr.namn}` },
    lan: k === nuKall ? [l] : [], text: text("facebook"), textIg: text("instagram"),
  };
}

export function veckan(historik, nu) {
  const dagar = new Map();
  for (const b of historik.bilder.filter(b => timmarMellan(b.tid, nu) < 7 * 24)) {
    const d = dag(b.tid), v = dagar.get(d) ?? { dag: d, halt: 0, kallast: null };
    v.halt = Math.max(v.halt, Object.values(b.lan).reduce((s, l) => s + l.h, 0));
    for (const [kod, l] of Object.entries(b.lan))
      if (l.y !== null && (!v.kallast || l.y < v.kallast.yta)) v.kallast = { yta: l.y, namn: l.n, kod };
    dagar.set(d, v);
  }
  return [...dagar.values()].sort((a, b) => a.dag.localeCompare(b.dag)).slice(-7);
}

function vecka(nu, lan, meta, historik, postat) {
  const sondag = new Date(nu).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short" }) === "Sun";
  if (!sondag || nyligen(postat, nu, "vecka")) return null;
  const dagar = veckan(historik, nu);
  if (dagar.length < 5) return null;
  const halka = dagar.filter(d => d.halt > 0);
  const kall = dagar.filter(d => d.kallast).sort((a, b) => a.kallast.yta - b.kallast.yta)[0];
  if (!halka.length && !(kall?.kallast.yta <= 0)) return null;   // en vecka utan halka och minusgrader är ingen nyhet
  const topp = [...dagar].sort((a, b) => b.halt - a.halt)[0];
  const nar = d => d === dag(nu) ? "i dag" : `i ${veckodag(d)}s`;
  const namnPa = kod => lan.find(l => String(l.kod) === String(kod))?.kort ?? "";
  const text = kanal => [
    mallrad("vecka.forsta", { halka: halka.length, dagar: dagar.length }),
    ...(topp.halt ? [mallrad("vecka.topp", { nar: nar(topp.dag), antal: topp.halt })] : []),
    ...(kall ? [mallrad("vecka.kallast", { yta: minus(kall.kallast.yta), station: kall.kallast.namn, lan: namnPa(kall.kallast.kod), nar: nar(kall.dag) })] : []),
    ...svans(kanal, "Trafikverkets öppna data", []),
  ].join("\n");
  return {
    typ: "vecka", nyckel: "vecka",
    etikett: T["vecka.etikett"], rubrik: T["vecka.rubrik"], underrad: `${halka.length} av ${dagar.length} dagar med halka`,
    staplar: dagar, lan: [], text: text("facebook"), textIg: text("instagram"),
  };
}

// Morgonrapporten (Malin 17/12, DECISIONS #1142, D5 på designytan): ett svepinlägg, 05:50, i stället för svepinlägget
// i tre pass (#777). Bara län där Trafikverket rapporterar halka räknas, i bokstavsordning, och antalet avgör formen (svepBilder):
// ett län ⇒ länet på omslaget; 2–8 ⇒ en bild per län; fler ⇒ tre län per bild. Alltid högst 10 bilder, taket för en karusell.
const MAX_SVEP = 8, PER_BILD = 3;
function svep(nu, lan) {
  const hala = valjLan(lan).filter(l => l.halt);   // most slippery first, as the text lists them
  if (!hala.length) return null;
  const halt = hala.reduce((s, l) => s + l.halt, 0), visas = hala.slice(0, MAX_SVEP), fler = hala.length - visas.length;
  const ett = hala.length === 1;
  const lage = `halka på ${halt} vägavsnitt i ${ett ? hala[0].kort : `${hala.length} län`}`;
  const text = kanal => [
    mallrad(ett ? "svep.ett" : "svep.forsta", { tid: tid(lan.generatedAt), datum: datumText(nu), lage }),
    "",
    ...visas.map(rad),
    ...(fler ? [mallrad("svep.fler", { antal: fler })] : []),
    ...svans(kanal, "Trafikverkets öppna data", visas.slice(0, MAX_LAN)),
  ].join("\n");
  return {
    typ: "svep", nyckel: "svep:morgon",
    etikett: T["rapport.etikett"], rubrik: T["rapport.rubrik"], underrad: lage.charAt(0).toUpperCase() + lage.slice(1) + ".",
    lan: [...hala].sort((a, b) => a.kort.localeCompare(b.kort, "sv")), text: text("facebook"), textIg: text("instagram"),
  };
}

const LARM = [smhi, forstaGangen];
// The morning is always the morning report; the events have their own pass at 11:30 (DECISIONS #1142).
const ORDNING = { morgon: [svep], lunch: [forandring, kallaste, vecka], kvall: [] };

/** Ren funktion: körningens vinnare eller null. `lan` bär `generatedAt` som egenskap. `larm` prövar bara larmen (#627). */
export function valjHandelse(nu, lan, meta, historik, postat, larm = false) {
  if (sparr(postat, nu, larm)) return null;
  for (const f of larm ? LARM : ORDNING[pass(nu)]) {
    const h = f(nu, lan, meta, historik, postat);
    if (h) return { ...h, pass: larm ? "live" : pass(nu) };
  }
  return null;
}

// ---------- Bilden ----------
// html() och tipsHtml() bor i bildmall.mjs, så att admin.halkvakt.se ritar samma bild (DECISIONS #626).
export { html, tipsHtml };

// ---------- Utkasten (DECISIONS #937) ----------
// Dagslägets inlägg ritas 30 minuter före passet och väntar i social_utkast, där admin.halkvakt.se kan ändra texten eller
// slänga det. Bilden ändras inte. Larmen väntar inte: ett larm är bara värt något när det är färskt.
// Går databasen inte att nå postas inlägget som det ritades, som före #937: ett utkast som ingen rört ska inte tappas.

/** Texterna att posta ur utkastets rad, eller null när utkastet är slängt. Utan rad gäller filens texter. */
export function attPosta(inlagg, rad) {
  if (rad?.status === "slangd") return null;
  return rad ? { text: rad.text, textIg: rad.text_ig } : { text: inlagg.text, textIg: inlagg.textIg ?? inlagg.text };
}

// Passet går i samma timme som bild (pulsklockan): morgonen ritas :20 och postas :50, händelserna ritas :03 och postas :30.
export const postasKl = nu => { const d = new Date(nu); d.setUTCMinutes(pass(nu) === "morgon" ? 50 : 30, 0, 0); return d.toISOString(); };

async function databas(fn) {
  if (!process.env.DATABASE_URL) return undefined;
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try { return await fn(db); } finally { await db.end(); }
}

/** Admin's words for the images ("bildtext:<nyckel>") and lines for the texts ("text:<nyckel>") in social_installning,
 *  or the defaults without a database. */
async function lasOrd() {
  const rader = await databas(async db => (await db.query("SELECT nyckel, varde FROM social_installning WHERE nyckel LIKE 'bildtext:%' OR nyckel LIKE 'text:%'")).rows)
    .catch(e => { console.log(`Bildtexterna och textraderna gick inte att läsa (${e.message}); standardorden gäller.`); return []; }) ?? [];
  const med = prefix => Object.fromEntries(rader.filter(r => r.nyckel.startsWith(prefix)).map(r => [r.nyckel.slice(prefix.length), r.varde]));
  return { T: bildtexter(med("bildtext:")), X: textmallar(med("text:")) };
}

// ---------- Tips och nyheter (DECISIONS #1082) ----------
// Egna inlägg om appen: nyheter, säker körning, vad appen gör och att tipsa någon. Claude föreslår, en människa ändrar och
// godkänner i admin.halkvakt.se (Sociala medier → Tips), och bara ett godkänt tips postas, ett i taget i köns ordning: först de Malin har ordnat i admin, sedan de
// övriga i den ordning de godkändes (DECISIONS #1128).
// Takten (varje dag, varannan dag eller av) och klockslaget ställs in där. Larmflödet frågar var 30:e minut (halkvakt-larm.yml).
const TIPS_SIST_H = 22;   // no tips is posted from 22.00 Swedish time: a missed slot waits for the next day instead

/** Ren funktion: null när ett tips får postas nu, annars skälet. `inst` är {takt: "dag" | "varannan" | "av", kl: "HH:MM"}. */
export function tipsDags(nu, inst, postat) {
  if (!inst || !["dag", "varannan"].includes(inst.takt) || !/^\d{2}:\d{2}$/.test(inst.kl ?? "")) return "tipsen är avstängda";
  const [h, m] = tid(nu).split(":").map(Number), [kh, km] = inst.kl.split(":").map(Number);
  if (h * 60 + m < kh * 60 + km) return `före ${inst.kl}`;
  if (h >= TIPS_SIST_H) return `efter ${TIPS_SIST_H}.00`;
  const tips = iso => inlaggIdag(postat, iso).some(p => p.typ === "tips");
  if (tips(nu)) return "redan ett tips i dag";
  if (inst.takt === "varannan" && tips(new Date(Date.parse(nu) - 864e5).toISOString())) return "tips i går, takten är varannan dag";
  return null;
}

/** X for a tip: the Instagram text whole if it fits, otherwise whole lines that fit and #halkvakt last. */
export function textXTips(textIg) {
  const hel = textIg.trim(), langd = s => Array.from(s).length;
  if (langd(hel) <= X_MAX) return hel;
  const svans = "\n\n#halkvakt", kropp = [];
  for (const r of hel.split("\n")) {
    if (langd([...kropp, r].join("\n").trim() + svans) > X_MAX) break;
    kropp.push(r);
  }
  return kropp.join("\n").trim() + svans;
}

async function tips(bara_koll) {
  const nu = process.env.HV_NU || new Date().toISOString();
  const postat = lasJson(postatPath, {});
  if (!process.env.DATABASE_URL) { utdata("har", "nej"); return console.log("Tips: ingen DATABASE_URL, inget att läsa."); }
  const { inst, rad } = await databas(async db => ({
    inst: (await db.query("SELECT varde FROM social_installning WHERE nyckel = 'tips'")).rows[0]?.varde ?? null,
    rad: (await db.query("SELECT id, kategori, rubrik, underrad, text, text_ig, bakgrund, bakgrund_av, visa_bild, stat, stat_text, kalla, kalla_url, film, tema FROM social_tips WHERE status = 'godkand' ORDER BY ordning NULLS LAST, godkand, id LIMIT 1")).rows[0] ?? null,
  }));
  const stopp = tipsDags(nu, inst, postat) ?? (rad ? null : "inget godkänt tips väntar");
  utdata("har", stopp ? "nej" : "ja");
  if (stopp) return console.log(`Tips ${dag(nu)}: inget inlägg (${stopp}).`);
  if (bara_koll) return console.log(`Tips att posta: #${rad.id} ${rad.rubrik || rad.underrad}`);
  ({ T, X } = await lasOrd());
  // The photo bank (sql/175, DECISIONS #1088): a tip with a theme gets the theme's active photo used longest ago, or never, and the
  // photo is marked as used now, so that the same photo does not come back until the others in the theme have had their turn.
  if (rad.tema && rad.visa_bild !== false && !egenBild(rad)) await databas(async db => {
    const b = (await db.query("SELECT id, url, fotograf FROM social_bilder WHERE tema = $1 AND aktiv ORDER BY senast_anvand NULLS FIRST, id LIMIT 1", [rad.tema])).rows[0];
    if (!b) return console.log(`Temat ${rad.tema} har inget aktivt foto; tipset behåller sitt eget.`);
    await db.query("UPDATE social_bilder SET senast_anvand = now() WHERE id = $1", [b.id]);
    await db.query("UPDATE social_tips SET bakgrund = $2, bakgrund_av = $3 WHERE id = $1", [rad.id, b.url, b.fotograf]);
    Object.assign(rad, { bakgrund: b.url, bakgrund_av: b.fotograf });
    console.log(`Fotot ur temat ${rad.tema}: ${b.fotograf}.`);
  });
  const { chromium } = await import("playwright");
  const browser = await chromium.launch(process.env.HV_CHROMIUM ? { executablePath: process.env.HV_CHROMIUM } : {});
  mkdirSync(dir, { recursive: true });
  const namn = `${dag(nu)}-tips`;
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  await page.setContent(tipsHtml(rad, T), { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(dir, `${namn}.jpg`), type: "jpeg", quality: 90 });
  await browser.close();
  // A tip with a film (DECISIONS #1087) posts the film as a reel on Instagram and Facebook; X and the receipt keep the picture.
  // The film is not committed: it is made in this job and posted by the next step on the same machine.
  const svep = FILMER[rad.film]?.bilder;   // a swipe post instead of a film (DECISIONS #1148)
  svep?.forEach((b, i) => copyFileSync(join(HERE, "foton", b), join(dir, `${svepNamn(namn, i)}.jpg`)));
  if (rad.film && !svep) await (await import("./tipsfilm.mjs")).filma(rad.film, filmFil(namn));
  writeFileSync(join(dir, `${namn}.json`), JSON.stringify({ typ: "tips", film: svep ? null : rad.film ?? null, ...(svep ? { antal: svep.length, xBild: namn } : {}), nyckel: `tips:${rad.id}`, pass: "tips", tips: Number(rad.id),
    kategori: rad.kategori, rubrik: rad.rubrik, underrad: rad.underrad, bakgrund: rad.bakgrund, bakgrund_av: rad.bakgrund_av, visa_bild: rad.visa_bild,
    stat: rad.stat, stat_text: rad.stat_text, kalla: rad.kalla, kalla_url: rad.kalla_url, text: rad.text, textIg: rad.text_ig, datum: dag(nu) }, null, 2) + "\n");
  utdata("namn", namn);
  console.log(`Tips ${namn} (#${rad.id}):\n\n${rad.text}`);
}

// ---------- Stegen ----------

const dir = join(HERE, "inlagg");
const filmFil = namn => join(process.env.RUNNER_TEMP || tmpdir(), `${namn}.mp4`);
const postatPath = join(HERE, "postat.json");
const historikPath = join(HERE, "live-historik.json");
const lasJson = (p, annars) => existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : annars;

// Namnet på inläggets filer: larmen får klockslaget, eftersom flera larm kan komma samma dag.
const filnamn = (nu, larm) => larm ? `${dag(nu)}-live-${tid(nu).replace(":", "")}` : `${dag(nu)}-${pass(nu)}`;
// Steget efter läser namnet ur GITHUB_OUTPUT (HV_NAMN), så att det postar exakt den bild som ritades.
const utdata = (nyckel, varde) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${nyckel}=${varde}\n`); };

// The swipe post's images, numbered 01, 02 … after the post's name.
export const svepNamn = (namn, i) => `${namn}-${String(i + 1).padStart(2, "0")}`;
const bildNamn = (namn, inlagg) => inlagg.antal ? Array.from({ length: inlagg.antal }, (_, i) => svepNamn(namn, i)) : [namn];

const lanNamn = l => l.kort.replace(/s? län$/, "");
const vagNr = v => Number(/\d+/.exec(v)?.[0] ?? Infinity);

// The section's name as the image has room for it: without the note in brackets and stray quotes in Trafikverket's text.
const platsnamn = p => stracka(p).replace(/\s*\([^)]*\)/g, "").replace(/["”]/g, "").trim();

/** A county's three roads: the E roads first, then the lowest road numbers, one slippery section per road (the shortest name). */
export function treVagar(sl) {
  return (sl?.vagar ?? []).map(v => ({ vag: vagText(v.vag), plats: v.strackor.filter(s => s.halt).map(s => platsnamn(s.plats)).sort((a, b) => a.length - b.length)[0] }))
    .filter(v => v.plats)
    .sort((a, b) => /^E\d/.test(b.vag) - /^E\d/.test(a.vag) || vagNr(a.vag) - vagNr(b.vag))
    .filter((v, i, alla) => alla.findIndex(x => x.vag === v.vag) === i)
    .slice(0, 3).map(v => ({ road: v.vag.charAt(0).toUpperCase() + v.vag.slice(1), stretch: v.plats }));
}

/** Groups of at most three, as even as possible, so that no image has a single county (10 ⇒ 3, 3, 2, 2). */
export function grupper(lista, per = PER_BILD) {
  const n = Math.ceil(lista.length / per), ut = [];
  for (let i = 0, fran = 0; i < n; i++) { const antal = Math.ceil((lista.length - fran) / (n - i)); ut.push(lista.slice(fran, fran += antal)); }
  return ut;
}

/** The morning report's images (D5): the cover, the counties one by one or three by three, the app last. */
export function svepBilder(h, lan, str, vaglag, konturer, nu) {
  const gemensamt = { tid: tid(lan.generatedAt), date: dag(nu) };
  const kort = (l, b, hojd) => ({ namn: lanNamn(l), kort: l.kort, halt: l.halt, vagavsnitt: l.vagavsnitt,
    roads: treVagar(str.lan.find(x => x.slug === l.slug)), karta: lanskarta(l.kod, konturer, vaglag, b, hojd) });
  const ett = h.lan.length === 1;
  const inne = ett ? [] : h.lan.length <= MAX_SVEP ? h.lan.map(l => ({ bild: "lan", ...kort(l, 540, 338) }))
    : grupper(h.lan).map(g => ({ bild: "trelan", lan: g.map(l => kort(l, 300, g.length === 3 ? 238 : 350)) }));
  const bilder = [
    { bild: "omslag", lan: ett ? [kort(h.lan[0], 510, 386)] : h.lan.map(l => ({ namn: lanNamn(l), halt: l.halt, vagavsnitt: l.vagavsnitt })) },
    ...inne, { bild: "appen" },
  ];
  return bilder.map((b, i) => ({ ...b, ...gemensamt, nr: i + 1, av: bilder.length }));
}

/** SMHI's road warnings in force now, with their area and times, which meta.json does not carry (nor more than three of them). */
async function lasVarningar(nu) {
  const rader = await databas(async db => (await db.query(
    `SELECT event_sv AS event, level_sv AS niva, level_code AS niva_kod, area_name AS omrade, approx_start AS start, approx_end AS slut,
       ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom, 0.005), 3)::json AS geo
     FROM smhi_warnings WHERE level_code IN ('RED', 'ORANGE', 'YELLOW') AND (approx_end IS NULL OR approx_end > $1)
     ORDER BY array_position(ARRAY['RED', 'ORANGE', 'YELLOW'], level_code), approx_start NULLS FIRST, area_id`, [nu])).rows);
  if (!rader) throw new Error("SMHI-reelen kräver DATABASE_URL: området och tiderna står bara i databasen");
  return rader.map(r => ({ ...r, start: r.start?.toISOString() ?? null, slut: r.slut?.toISOString() ?? null }));
}

async function bild(larm, bara_koll) {
  const nu = process.env.HV_NU || new Date().toISOString();
  const postat = lasJson(postatPath, {});
  const d = await (await fetch(DATA, { cache: "no-store" })).json();
  const alder = timmarMellan(d.generated_at, nu);
  if (alder > 2) throw new Error(`lan.json är ${alder.toFixed(1)} h gammal (${d.generated_at}) — postar inte på gammal data`);
  const meta = await fetch(META, { cache: "no-store" }).then(r => r.json()).catch(() => null);
  const lan = Object.assign([...d.lan], { generatedAt: d.generated_at });

  if (!bara_koll) ({ T, X } = await lasOrd());
  let historik = lasJson(historikPath, null);
  // Första körningen (eller ny säsong) sår historiken; då kan bara det som inte kräver historik vinna.
  if (!historik || historik.sasong !== sasong(nu)) historik = nyHistorik(nu, lasJson(join(HERE, "state.json"), null), lan);
  let h = valjHandelse(nu, lan, meta, historik, postat, larm);
  // Historiken är en ögonblicksbild per dagslägespass; larmkollen var 30:e minut skriver ingen (den skulle bli 48 om dygnet).
  if (!larm) writeFileSync(historikPath, JSON.stringify(lagg(historik, nu, lan)) + "\n");

  utdata("har", h ? "ja" : "nej");
  if (!h) return console.log(`${larm ? "larm" : pass(nu)} ${dag(nu)}: inget inlägg (${sparr(postat, nu, larm) ?? "ingen händelse"}).`);
  if (bara_koll) return console.log(`Larm att posta: ${h.typ} (${h.nyckel}).`);
  if (h.typ === "smhi") {
    h = smhi(nu, lan, { smhi_vinter: await lasVarningar(nu) }, historik, postat);
    if (h) h.pass = "live";
    else return console.log("SMHI-varningen gäller inte längre, eller är redan postad: inget inlägg.");
  }
  const { chromium } = await import("playwright");
  const browser = await chromium.launch(process.env.HV_CHROMIUM ? { executablePath: process.env.HV_CHROMIUM } : {});
  mkdirSync(dir, { recursive: true });
  const namn = filnamn(nu, larm);
  utdata("namn", namn);
  if (h.typ === "svep") {
    const [str, vaglag] = await Promise.all([STRACKOR, VAGLAG].map(async u => (await fetch(u, { cache: "no-store" })).json()));
    h.bilder = svepBilder(h, lan, str, vaglag, lasJson(join(HERE, "svep-mall", "lanskonturer.json")), nu);
    for (const [i, data] of h.bilder.entries()) {
      const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
      await page.addInitScript(x => { window.HALKVAKT_SVEP = x; }, { ...data, texter: T });
      await page.goto(pathToFileURL(SVEPMALL).href);
      await page.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 30000 });
      await page.locator("#bild").screenshot({ path: join(dir, `${svepNamn(namn, i)}.jpg`), type: "jpeg", quality: 85 });
      await page.close();
    }
  } else if (h.typ === "smhi") {
    // The film for Facebook and Instagram, and a still per warning for X, which also stand in if the film is gone (ikapp).
    const n = h.varningar.length, konturer = lasJson(join(HERE, "svep-mall", "lanskonturer.json"));
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.setContent(smhiHtml(h.varningar, konturer, T), { waitUntil: "networkidle" });
    await page.evaluate(() => window.redo);
    await (await import("./tipsfilm.mjs")).spelaIn(page, langdSmhi(n), stillTid(n, 0), filmFil(namn));
    if (n > 1) h.antal = n;
    await page.setViewportSize({ width: 1200, height: 1920 });   // a yellow margin, so that the still is 4:5 as Instagram requires
    for (const [i, fil] of bildNamn(namn, h).entries()) {
      await page.evaluate(t => window.seek(t), stillTid(n, i));
      await page.screenshot({ path: join(dir, `${fil}.jpg`), type: "jpeg", quality: 90, clip: { x: 0, y: 141, width: 1200, height: 1500 } });
    }
  } else {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
    await page.setContent(html(h, T), { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(dir, `${namn}.jpg`), type: "jpeg", quality: 90 });
  }
  await browser.close();
  const { lan: valda, staplar, bilder, varningar, ...resten } = h;
  writeFileSync(join(dir, `${namn}.json`), JSON.stringify({ ...resten, ...(bilder ? { antal: bilder.length } : {}),
    datum: dag(nu), generated_at: d.generated_at, lan: valda.map(l => l.slug) }, null, 2) + "\n");
  if (!larm) {
    // Ett nytt utkast ersätter ett som ingen rört; ett som någon redan ändrat eller slängt för samma pass står kvar.
    await databas(db => db.query(
      `INSERT INTO social_utkast (namn, typ, pass, postas, antal, text, text_ig) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (namn) DO UPDATE SET typ = EXCLUDED.typ, postas = EXCLUDED.postas, antal = EXCLUDED.antal, text = EXCLUDED.text,
         text_ig = EXCLUDED.text_ig, skapad = now() WHERE social_utkast.andrad IS NULL AND social_utkast.status = 'vantar'`,
      [namn, h.typ, h.pass, postasKl(nu), bilder?.length ?? null, h.text, h.textIg]));
    console.log(`Utkast ${namn} väntar till ${tid(postasKl(nu))}${process.env.DATABASE_URL ? "" : " (ingen DATABASE_URL: inget utkast i databasen)"}.`);
  }
  console.log(`Inlägg ${namn} (${h.typ}):\n\n${h.text}`);
}

async function graph(path, params) {
  const r = await fetch(`${GRAPH}/${path}`, { method: "POST", body: new URLSearchParams(params) });
  const body = await r.json();
  if (!r.ok || body.error) throw new Error(`${path}: ${r.status} ${JSON.stringify(body)}`);
  return body;
}

// Instagram bearbetar bilden efter att behållaren skapats; publiceras den för tidigt svarar Meta 9007 "media not ready"
// (larmet 17/10 19:37). Vänta tills behållaren är FINISHED, högst en minut.
async function vantaPaIg(id, token) {
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${GRAPH}/${id}?fields=status_code&access_token=${token}`).then(r => r.json());
    if (r.status_code === "FINISHED") return;
    if (r.status_code === "ERROR" || r.status_code === "EXPIRED") throw new Error(`Instagram-behållaren ${id}: ${r.status_code}`);
    await new Promise(ok => setTimeout(ok, 3000));
  }
  throw new Error(`Instagram-behållaren ${id} blev inte klar på en minut`);
}

// ---------- X (DECISIONS #645) ----------
// X charges per post, and a post with a link costs about thirteen times one without, so the X text carries no address:
// the Instagram text up to its link line, cut by whole lines to fit 280 characters, and a short tail.
const X_MAX = 280;
export function textX(textIg) {
  // The link line and the source as the templates write them now, or as they were by default (a post drawn before a change).
  const rader = textIg.split("\n"), slut = [X["lank.instagram"], TEXT["lank.instagram"]].map(r => rader.indexOf(r)).find(i => i >= 0) ?? -1;
  // The source is read from the sentence around {kalla} in the independence line, as the old fixed pattern read "Siffrorna kommer från …".
  const kallaRe = mall => {
    const esc = s => s.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, ".*");
    const [fore, efter = ""] = mall.split("{kalla}"), punkt = fore.lastIndexOf(". ");
    return new RegExp(esc(punkt < 0 ? fore : fore.slice(punkt + 2)) + "(.+)" + esc(efter));
  };
  const kalla = [X.oberoende, TEXT.oberoende].map(m => textIg.match(kallaRe(m))?.[1]).find(Boolean) ?? "Trafikverkets öppna data";
  const svansX = "\n\n" + mallrad("x.svans", { kalla });
  const kropp = [];
  for (const r of rader.slice(0, slut < 0 ? rader.length : slut)) {
    if ([...[...kropp, r].join("\n").trim() + svansX].length > X_MAX) break;
    kropp.push(r);
  }
  return kropp.join("\n").trim() + svansX;
}

// OAuth 1.0a user context (the four keys from the X console). A JSON body is not part of the signature.
const pct = s => encodeURIComponent(s).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
export function signatur(method, url, params, consumerSecret, tokenSecret) {
  const bas = [method, pct(url), pct(Object.keys(params).sort().map(n => `${pct(n)}=${pct(params[n])}`).join("&"))].join("&");
  return createHmac("sha1", `${pct(consumerSecret)}&${pct(tokenSecret)}`).update(bas).digest("base64");
}
function oauth(method, url, k, query = {}) {
  const p = {
    oauth_consumer_key: k.X_API_KEY, oauth_nonce: randomBytes(16).toString("hex"), oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(Math.floor(Date.now() / 1000)), oauth_token: k.X_ACCESS_TOKEN, oauth_version: "1.0",
  };
  p.oauth_signature = signatur(method, url, { ...query, ...p }, k.X_API_SECRET, k.X_ACCESS_SECRET);
  return "OAuth " + Object.keys(p).sort().map(n => `${pct(n)}="${pct(p[n])}"`).join(", ");
}
async function xApi(url, body, k) {
  const r = await fetch(url, { method: "POST", headers: { Authorization: oauth("POST", url, k), "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const svar = await r.json().catch(() => ({}));
  if (!r.ok || !svar.data) throw new Error(`${url}: ${r.status} ${JSON.stringify(svar)}`);
  return svar.data;
}
async function xHamta(url, query, k) {
  const r = await fetch(`${url}?${new URLSearchParams(query)}`, { headers: { Authorization: oauth("GET", url, k, query) } });
  const svar = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${url}: ${r.status} ${JSON.stringify(svar)}`);
  return svar;
}

// The weekly measurement for the one-month review of X (DECISIONS #645, #646): our own posts of the last seven days with
// their metrics, one row per week in x-matning.json. Own-timeline reads are X's cheapest kind (about 0.001 USD per post).
const matningPath = join(HERE, "x-matning.json");
export function veckorad(nu, poster) {
  const summa = f => poster.reduce((s, p) => s + (p.public_metrics?.[f] ?? 0), 0);
  const basta = [...poster].sort((a, b) => (b.public_metrics?.impression_count ?? 0) - (a.public_metrics?.impression_count ?? 0))[0];
  return {
    tid: nu, inlagg: poster.length, visningar: summa("impression_count"), gillningar: summa("like_count"),
    delningar: summa("retweet_count") + summa("quote_count"), svar: summa("reply_count"),
    basta: basta ? { id: basta.id, visningar: basta.public_metrics?.impression_count ?? 0, text: basta.text.split("\n")[0] } : null,
  };
}
async function matningX() {
  const k = process.env;
  if (!["X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_SECRET"].every(n => k[n])) return console.log("TORRKÖRNING (X-nycklarna saknas).");
  const nu = process.env.HV_NU || new Date().toISOString();
  const m = lasJson(matningPath, { veckor: [] });
  m.anvandare ??= (await xHamta("https://api.x.com/2/users/me", {}, k)).data.id;
  const start = new Date(Date.parse(nu) - 7 * 864e5).toISOString().replace(/\.\d+Z$/, "Z");
  const svar = await xHamta(`https://api.x.com/2/users/${m.anvandare}/tweets`, { max_results: "100", start_time: start, "tweet.fields": "created_at,public_metrics" }, k);
  const rad = veckorad(nu, svar.data ?? []);
  m.veckor.push(rad);
  writeFileSync(matningPath, JSON.stringify(m, null, 2) + "\n");
  console.log(`X vecka till ${dag(nu)}: ${rad.inlagg} inlägg, ${rad.visningar} visningar, ${rad.gillningar} gillningar, ${rad.delningar} delningar, ${rad.svar} svar.`);
}

// X takes at most four images: the swipe post's cover and its first three counties.
async function postaX(jpgs, text, k) {
  const ids = [];
  for (const jpg of [].concat(jpgs).slice(0, 4))
    ids.push((await xApi("https://api.x.com/2/media/upload", { media: readFileSync(jpg).toString("base64"), media_category: "tweet_image" }, k)).id);
  const ut = await xApi("https://api.x.com/2/tweets", { text, media: { media_ids: ids } }, k);
  console.log(`X: ${ut.id}`);
  return ut.id;
}

async function postaIg(ig, url, caption, token) {
  const media = await graph(`${ig}/media`, { image_url: url, caption, access_token: token });
  await vantaPaIg(media.id, token);
  const ut = await graph(`${ig}/media_publish`, { creation_id: media.id, access_token: token });
  console.log(`Instagram: ${ut.id}`);
  return ut.id;
}

// Svepinlägget på Instagram: en behållare per bild, sedan karusellen med dem som barn (DECISIONS #777).
async function postaIgSvep(ig, urls, caption, token) {
  const barn = [];
  for (const url of urls) {
    const m = await graph(`${ig}/media`, { image_url: url, is_carousel_item: "true", access_token: token });
    await vantaPaIg(m.id, token);
    barn.push(m.id);
  }
  const k = await graph(`${ig}/media`, { media_type: "CAROUSEL", children: barn.join(","), caption, access_token: token });
  await vantaPaIg(k.id, token);
  const ut = await graph(`${ig}/media_publish`, { creation_id: k.id, access_token: token });
  console.log(`Instagram: ${ut.id}`);
  return ut.id;
}

// Svepinlägget på Facebook: bilderna laddas upp opublicerade och fästs vid ett inlägg i flödet.
async function postaFbSvep(page, urls, text, token) {
  const ids = [];
  for (const url of urls) ids.push((await graph(`${page}/photos`, { url, published: "false", access_token: token })).id);
  const p = { message: text, access_token: token };
  ids.forEach((id, i) => { p[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
  return (await graph(`${page}/feed`, p)).id;
}

// Ta igen Instagram för ett inlägg som nådde Facebook men inte Instagram (larmet 17/10 19:37). Facebook rörs inte.
async function ikapp() {
  const namn = process.env.HV_NAMN;
  const postat = lasJson(postatPath, {});
  const kvitton = allaInlagg(postat).filter(p => p.namn === namn);
  const huvud = kvitton.find(p => !p.kopia);
  if (!huvud?.facebook) throw new Error(`Inget Facebook-kvitto för ${namn}; ikapp tar bara igen Instagram.`);
  if (huvud.instagram) return console.log(`${namn} finns redan på Instagram: ${huvud.instagram}.`);
  const { META_PAGE_TOKEN: token, META_IG_ID: ig } = process.env;
  if (!token || !ig) return console.log(`TORRKÖRNING (META_PAGE_TOKEN/META_IG_ID saknas). Skulle posta ${huvud.bild} på Instagram.`);
  const inlagg = JSON.parse(readFileSync(join(dir, `${namn}.json`), "utf8"));
  // A tip with a film goes up as a reel, with the same film and cover as skicka posts (Instagram failed on tip 29, 26/12).
  const film = inlagg.film && inlagg.film !== "smhi" ? readFileSync(await (await import("./tipsfilm.mjs")).filma(inlagg.film, filmFil(namn))) : null;
  if (inlagg.film && !film) throw new Error(`${namn} har filmen ${inlagg.film}, som ikapp inte kan spela in.`);
  const id = film ? await reelInstagram(ig, token, film, inlagg.textIg ?? inlagg.text, Math.round((FILMER[inlagg.film]?.omslagTid ?? 0) * 1000))
    : inlagg.antal ? await postaIgSvep(ig, bildNamn(namn, inlagg).map(n => `${RAW}/${n}.jpg`), inlagg.textIg ?? inlagg.text, token)
    : await postaIg(ig, huvud.bild, inlagg.textIg ?? inlagg.text, token);
  for (const k of kvitton) k.instagram = id;
  writeFileSync(postatPath, JSON.stringify(postat, null, 2) + "\n");
}

// Put a post that already reached Facebook on X as well (the first X post 20/10, or X falling after Instagram). Nothing else is touched.
async function ikappX() {
  const namn = process.env.HV_NAMN;
  const postat = lasJson(postatPath, {});
  const kvitton = allaInlagg(postat).filter(p => p.namn === namn);
  const huvud = kvitton.find(p => !p.kopia);
  if (!huvud?.facebook) throw new Error(`Inget Facebook-kvitto för ${namn}; ikapp-x tar bara igen X.`);
  if (huvud.x) return console.log(`${namn} finns redan på X: ${huvud.x}.`);
  const inlagg = JSON.parse(readFileSync(join(dir, `${namn}.json`), "utf8"));
  const text = (inlagg.pass === "tips" ? textXTips : textX)(inlagg.textIg ?? inlagg.text);
  if (!["X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_SECRET"].every(n => process.env[n])) return console.log(`TORRKÖRNING (X-nycklarna saknas). Skulle posta:\n\n${text}`);
  const id = await postaX((inlagg.xBild ? [inlagg.xBild] : bildNamn(namn, inlagg)).map(n => join(dir, `${n}.jpg`)), text, process.env);
  for (const k of kvitton) k.x = id;
  writeFileSync(postatPath, JSON.stringify(postat, null, 2) + "\n");
}

// Post a hand-made image and text on X only (the pinned intro post 20/10). The receipt is written into the post's own
// .json, not postat.json, so it never counts against the day's posts or their spacing.
async function manuellX() {
  const namn = process.env.HV_NAMN, fil = join(dir, `${namn}.json`);
  const inlagg = JSON.parse(readFileSync(fil, "utf8"));
  if (!inlagg.textX) throw new Error(`${namn}.json saknar textX.`);
  if (inlagg.x) return console.log(`${namn} finns redan på X: ${inlagg.x}.`);
  if (!["X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_SECRET"].every(n => process.env[n])) return console.log(`TORRKÖRNING (X-nycklarna saknas). Skulle posta:\n\n${inlagg.textX}`);
  inlagg.x = await postaX(join(dir, `${namn}.jpg`), inlagg.textX, process.env);
  writeFileSync(fil, JSON.stringify(inlagg, null, 2) + "\n");
}

async function skicka() {
  const nu = process.env.HV_NU || new Date().toISOString();
  const postat = lasJson(postatPath, {});
  const namn = process.env.HV_NAMN || filnamn(nu, false);
  const fil = join(dir, `${namn}.json`);
  if (!existsSync(fil)) return console.log(`Inget inlägg ${namn}.`);
  const inlagg = JSON.parse(readFileSync(fil, "utf8"));
  const larm = inlagg.pass === "live", ettTips = inlagg.pass === "tips";
  if (inlaggIdag(postat, nu).some(p => p.namn ? p.namn === namn : !larm && p.pass === inlagg.pass)) return console.log(`Redan postat ${namn}.`);
  const stopp = ettTips ? null : sparr(postat, nu, larm);
  if (stopp) return console.log(`Postar inte ${namn}: ${stopp}.`);
  let rad = null;
  if (!larm && !ettTips) rad = await databas(async db => (await db.query("SELECT status, text, text_ig, andrad, andrad_av FROM social_utkast WHERE namn = $1", [namn])).rows[0] ?? null)
    .catch(e => { console.log(`Utkastet gick inte att läsa (${e.message}); postar som det ritades.`); return null; });
  const ut = attPosta(inlagg, rad);
  if (!ut) return console.log(`Postar inte ${namn}: slängt i admin av ${rad.andrad_av ?? "okänd"} ${rad.andrad ? tid(rad.andrad) : ""}.`);
  if (rad?.andrad) console.log(`Texten ändrad i admin av ${rad.andrad_av} kl. ${tid(rad.andrad)}.`);
  inlagg.text = ut.text; inlagg.textIg = ut.textIg;
  const namnen = bildNamn(namn, inlagg), urls = namnen.map(n => `${RAW}/${n}.jpg`), url = urls[0];
  const { META_PAGE_ID: page, META_PAGE_TOKEN: token, META_IG_ID: ig } = process.env;
  if (!page || !token) return console.log(`TORRKÖRNING (META_PAGE_ID/META_PAGE_TOKEN saknas). Skulle posta ${urls.join(", ")}:\n\n${inlagg.text}`);

  const kvitto = { pass: inlagg.pass, namn, typ: inlagg.typ, nyckel: inlagg.nyckel, tid: new Date().toISOString(), bild: url };
  const film = inlagg.film && existsSync(filmFil(namn)) ? readFileSync(filmFil(namn)) : null;
  const omslag = film && existsSync(filmFil(namn).replace(/\.mp4$/, "-omslag.jpg")) ? readFileSync(filmFil(namn).replace(/\.mp4$/, "-omslag.jpg")) : null;
  if (film) { kvitto.film = inlagg.film; kvitto.facebook = await reelFacebook(page, token, film, inlagg.text, omslag); }
  else if (inlagg.antal) kvitto.facebook = await postaFbSvep(page, urls, inlagg.text, token);
  else { const fb = await graph(`${page}/photos`, { url, caption: inlagg.text, access_token: token }); kvitto.facebook = fb.post_id ?? fb.id; }
  console.log(`Facebook: ${kvitto.facebook}`);
  // Kvittot skrivs så fort Facebook har inlägget: faller Instagram sedan får nästa körning inte posta Facebook en gång till.
  const spara = () => {
    // Ett inlägg om flera läns första gång spärrar alla de länen, inte bara det första.
    const kvitton = (inlagg.alla ?? [inlagg.nyckel]).map((nyckel, i) => i ? { ...kvitto, nyckel, kopia: true } : kvitto);
    postat[dag(nu)] = [...inlaggIdag(postat, nu), ...kvitton];
    writeFileSync(postatPath, JSON.stringify(postat, null, 2) + "\n");
  };
  const x = ["X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_SECRET"].every(n => process.env[n]);
  try {
    if (ig) kvitto.instagram = film ? await reelInstagram(ig, token, film, inlagg.textIg ?? inlagg.text, Math.round((inlagg.film === "smhi" ? stillTid(inlagg.antal ?? 1, 0) : FILMER[inlagg.film]?.omslagTid ?? 0) * 1000))
      : inlagg.antal ? await postaIgSvep(ig, urls, inlagg.textIg ?? inlagg.text, token)
      : await postaIg(ig, url, inlagg.textIg ?? inlagg.text, token);
    const tx = ettTips ? textXTips(inlagg.textIg ?? inlagg.text) : textX(inlagg.textIg ?? inlagg.text);
    if (x) kvitto.x = await postaX((inlagg.xBild ? [inlagg.xBild] : namnen).map(n => join(dir, `${n}.jpg`)), tx, process.env);
  } finally {
    spara();
    if (ettTips) await databas(db => db.query("UPDATE social_tips SET status = 'postad', postad = now(), namn = $2 WHERE id = $1", [inlagg.tips, namn]))
      .catch(e => console.log(`Tipset #${inlagg.tips} blev inte markerat som postat: ${e.message}`));
    if (rad) await databas(db => db.query("UPDATE social_utkast SET status = 'postad' WHERE namn = $1", [namn])).catch(e => console.log(`Utkastet ${namn} blev inte markerat som postat: ${e.message}`));
  }
}

const steg = process.argv[2], larm = process.argv.includes("--live");
if (steg === "bild") await bild(larm, false);
else if (steg === "koll") await bild(true, true);
else if (steg === "skicka") await skicka();
else if (steg === "ikapp") await ikapp();
else if (steg === "ikapp-x") await ikappX();
else if (steg === "manuell-x") await manuellX();
else if (steg === "matning-x") await matningX();
else if (steg === "tips-koll") await tips(true);
else if (steg === "tips") await tips(false);
else if (steg) { console.error(`Okänt steg "${steg}" — använd bild [--live], koll, skicka, ikapp, ikapp-x, manuell-x, matning-x, tips-koll eller tips.`); process.exit(1); }
