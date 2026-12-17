// Halkvakt live, inläggens fasta textrader (DECISIONS #1084). Ren modul utan Node, så att admin.halkvakt.se visar och
// ändrar samma rader som posta.mjs skriver (Sociala medier → Mallar). Siffrorna, länen, klockslagen och länens rader skrivs
// alltid av Halkvakt: de står som {fält} i raden och fylls i när inlägget skapas.
// `mall` är bilden raden hör till på sidan Mallar ("alla" står i varje inlägg). `falt` är de fält raden får använda; en sparad
// rad med ett fält som inte står där tas inte, och standardraden gäller. Med standardraderna är varje inlägg som förut.
// `krav` är det en rad alltid måste säga, för att ett beslut kräver det (DECISIONS #610, #622); utan det gäller standardraden.
const INTE_TRV = { re: "inte en del av Trafikverket", vad: "måste säga att Halkvakt inte är en del av Trafikverket (DECISIONS #610)" };
export const TEXTMALLAR = [
  { nyckel: "lank.facebook", mall: "alla", namn: "Länkraden, Facebook", max: 200, falt: {},
    text: "Läget i ditt län uppdateras var 30:e minut: https://halkvakt.se/lan" },
  { nyckel: "lank.instagram", mall: "alla", namn: "Länkraden, Instagram (X-texten slutar före den här raden)", max: 200, falt: {},
    text: "Läget i ditt län uppdateras var 30:e minut. Länken finns i vår profil." },
  { nyckel: "app.facebook", mall: "alla", namn: "Appraden, Facebook (med länkarna till butikerna)", max: 400, falt: {},
    text: "I appen säger Halkvakt till direkt, med rösten, innan du är där. Gratis för iPhone och Android.\n" +
      "iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784\nAndroid: https://play.google.com/store/apps/details?id=se.halkvakt.app" },
  { nyckel: "app.instagram", mall: "alla", namn: "Appraden, Instagram", max: 300, falt: {},
    text: "I appen säger Halkvakt till direkt, med rösten, innan du är där. Gratis för iPhone och Android, länken finns i vår profil." },
  { nyckel: "oberoende", mall: "alla", namn: "Oberoende-raden (DECISIONS #610)", max: 300, falt: { kalla: "källan, t.ex. Trafikverkets öppna data" }, krav: INTE_TRV,
    text: "Halkvakt är en oberoende app och sajt, inte en del av Trafikverket. Siffrorna kommer från {kalla}." },
  { nyckel: "taggar.forst", mall: "alla", namn: "Taggarna först (länens taggar kommer efter)", max: 100, falt: {}, text: "#halka #väglag" },
  { nyckel: "taggar.sist", mall: "alla", namn: "Taggen sist (DECISIONS #622)", max: 60, falt: {}, krav: { re: "#halkvakt$", vad: "måste sluta med #halkvakt (DECISIONS #622)" }, text: "#halkvakt" },
  { nyckel: "fler", mall: "alla", namn: "Fler län än som får plats", max: 200, falt: { antal: "antalet län som inte visas" },
    text: "Halka eller minusgrader även i {antal} län till." },
  { nyckel: "x.svans", mall: "alla", namn: "Slutet på X-inlägget", max: 200, falt: { kalla: "källan" }, krav: { re: "inte en del av Trafikverket[\\s\\S]*#halkvakt$", vad: "måste säga att Halkvakt inte är en del av Trafikverket och sluta med #halkvakt (DECISIONS #610, #622)" },
    text: "Oberoende, inte en del av Trafikverket. Siffrorna från {kalla}. Appen och ditt län: länk i profilen.\n\n#halka #halkvakt" },

  { nyckel: "smhi.forsta", mall: "smhi", namn: "Första raden", max: 300, falt: { niva: "gul, orange eller röd", handelse: "t.ex. snöfall", omrade: "SMHI:s område" },
    text: "SMHI har utfärdat en {niva} varning för {handelse} i {omrade}." },
  { nyckel: "smhi.fler", mall: "smhi", namn: "Fler varningar (läggs efter första raden)", max: 200, falt: { varningar: "t.ex. 2 varningar" },
    text: "Det finns {varningar} till för snö eller halka." },
  { nyckel: "smhi.lage", mall: "smhi", namn: "Rubriken före länen", max: 100, falt: { tid: "klockslaget" }, text: "Halkläget kl. {tid}:" },
  { nyckel: "forsta.forsta", mall: "forsta", namn: "Första raden", max: 300,
    falt: { nar: "I natt, I dag eller I kväll", vad: "halka, minusgrader på vägbanan eller båda", lan: "länen" },
    text: "{nar} kom höstens första {vad} i {lan}." },
  { nyckel: "forsta.uppmaning", mall: "forsta", namn: "Uppmaningen", max: 200, falt: {}, text: "Kör efter väglaget, inte efter vanan." },
  { nyckel: "forandring.forsta", mall: "forandring", namn: "Första raden", max: 300, falt: { nu: "vägavsnitt med halka nu", igar: "samma tid i går" },
    text: "Trafikverket rapporterar halka på {nu} vägavsnitt, mot {igar} vid samma tid i går." },
  { nyckel: "forandring.nya", mall: "forandring", namn: "Nya län", max: 200, falt: { lan: "länen med ny halka" }, text: "Ny halka sedan i går: {lan}." },
  { nyckel: "kallaste.forsta", mall: "kallaste", namn: "Första raden", max: 300,
    falt: { yta: "t.ex. −12,4", station: "stationen", lan: "länet", tid: "klockslaget" },
    text: "{yta} °C på vägbanan vid {station} i {lan} kl. {tid}." },
  { nyckel: "kallaste.andra", mall: "kallaste", namn: "Andra raden", max: 300, falt: { forra: "förra lägsta, t.ex. −11,7", forra_station: "stationen" },
    text: "Det är höstens kallaste vägbana hittills i Halkvakts mätningar. Förra lägsta var {forra} °C vid {forra_station}." },
  { nyckel: "vecka.forsta", mall: "vecka", namn: "Första raden", max: 300, falt: { halka: "dagar med halka", dagar: "dagar med mätningar" },
    text: "Veckan på vägarna: halka rapporterades {halka} av {dagar} dagar." },
  { nyckel: "vecka.topp", mall: "vecka", namn: "Dagen med mest halka", max: 200, falt: { nar: "t.ex. i fredags", antal: "vägavsnitt" },
    text: "Mest halka {nar}: {antal} vägavsnitt." },
  { nyckel: "vecka.kallast", mall: "vecka", namn: "Kallaste vägbanan", max: 300,
    falt: { yta: "t.ex. −16,1", station: "stationen", lan: "länet", nar: "t.ex. i fredags" },
    text: "Kallast: {yta} °C på vägbanan vid {station} ({lan}) {nar}." },
  { nyckel: "svep.forsta", mall: "omslag", namn: "Första raden", max: 300, falt: { tid: "klockslaget", datum: "t.ex. fredag 20 november", lage: "t.ex. halka på 429 vägavsnitt i 16 län" },
    text: "Halkläget kl. {tid}, {datum}: {lage}. Svep för att se ditt län." },
  { nyckel: "svep.ett", mall: "omslag", namn: "Första raden när bara ett län har halka", max: 300, falt: { tid: "klockslaget", datum: "t.ex. fredag 20 november", lage: "t.ex. halka på 11 vägavsnitt i Norrbotten" },
    text: "Halkläget kl. {tid}, {datum}: {lage}. Inget annat län har rapporterad halka." },
  { nyckel: "svep.fler", mall: "omslag", namn: "Fler län än texten räknar upp", max: 200, falt: { antal: "antalet län som inte räknas upp" },
    text: "Halka även i {antal} län till." },
];
export const TEXT = Object.fromEntries(TEXTMALLAR.map(t => [t.nyckel, t.text]));

const FALT = /\{(\w+)\}/g;
/** The lines to write with: the defaults, with every saved line that is a known key, fits, and uses only its own fields. */
export function textmallar(sparade = {}) {
  const x = { ...TEXT };
  for (const t of TEXTMALLAR) {
    const s = sparade[t.nyckel];
    if (typeof s !== "string" || !s.trim() || s.length > t.max) continue;
    if ([...s.matchAll(FALT)].some(m => !(m[1] in t.falt))) continue;
    if (t.krav && !new RegExp(t.krav.re, "i").test(s.trim())) continue;
    x[t.nyckel] = s.trim();
  }
  return x;
}

/** One line with its fields filled in. A field without a value stays as written. */
export const fyll = (rad, v = {}) => rad.replace(FALT, (hel, k) => (k in v ? String(v[k]) : hel));
