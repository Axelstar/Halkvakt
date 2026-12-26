// Beroendekartan som REN modul (DECISIONS #147, #149): vilka källor hänger vi på, vad går
// sönder om de ändras, och vilka ord i en nyhet betyder att den rör just oss?
//
// Varför modul och inte skript: kartan måste kunna LÄSAS av två andra saker — driftvakten
// (scripts/beroendekartan.ts) och nyhetsbedömningen (publish/nyhetsbedomning.ts). Låg den
// kvar i skriptet skulle en import köra hela skarpa körningen och avsluta processen.
//
// `nyckelord` är det som gör en maskinell bedömning möjlig: orden som, om de står i en nyhet,
// betyder att posten rör just den här källan. `frammande` sitter på SIGNALkällan och listar
// vad den kanalen ofta skriver om som INTE är vårt — utan den listan kan en bedömning aldrig
// säga "rör oss inte", bara "vet inte".

export type Roll =
  | "produktion"   // matar motorn, arkivet eller en grind — går den sönder märks det i appen
  | "verktyg"      // bara mätskript och rekognosering — går den sönder står en mätning still
  | "signal"       // bevakas för att den ANNONSERAR ändringar i ett produktionsberoende
  | "omvärld"      // bevakas för att veta vad andra gör; vi hämtar inga data därifrån
  | "bygg";        // byggkedjan, inte data

export type Beroende = {
  vard: string;
  roll: Roll;
  matar: string;        // vad det ger oss, på svenska
  brister: string;      // vad som går sönder om källan ändras eller försvinner
  bevakad: string;      // källvaktens namn på källan, eller "" om obevakad
  signal: string;       // var en ändring skulle synas — OKÄND = ingen har letat ännu
  nyckelord?: string[]; // ord i en nyhet som betyder att den rör DEN HÄR källan
  frammande?: string[]; // (signalkällor) ord som betyder att posten rör något vi inte hämtar
};

// Trafikverkets objekttyper är INTE gissade: de är lästa ur ingest/sources/*.ts, publish/
// map-core.ts och skuggmotorn 12/9, och restiderna och färjorna ur favoritprovet 11/10 (DECISIONS #532). scripts/beroendekartan.ts
// har en driftvakt som läser om dem ur koden och fäller om listan här slutar stämma. Vägnummer (NVDB, scripts/vagdata-vagnummer.ts,
// DECISIONS #553) kom till 13/10; vägdatalagrets sex NVDB-typer byggs ur en variabel i vagdata-hamta.ts och syns inte för vakten.
// Gatunamn (NVDB, scripts/stadsgator-hamta.ts, DECISIONS #935) kom till 21/11; samma skripts FunktionellVägklass och Vägtrafiknät byggs
// ur en variabel och syns inte för vakten.
export const TRV_OBJEKT = ["weathermeasurepoint", "roadcondition", "situation", "trafficsafetycamera", "camera",
  "traveltimeroute", "ferryannouncement", "ferryroute", "vägnummer", "gatunamn"];

export const KARTAN: Beroende[] = [
  // ── PRODUKTION ───────────────────────────────────────────────────────────────────────
  { vard: "api.trafikinfo.trafikverket.se", roll: "produktion",
    matar: "väder, väglag, kameror, situationer — motorns huvudkälla; restider och färjor till favoritprovet",
    brister: "allt: snapshoten, alla fem varningsslag, hela arkivet",
    bevakad: "trv-rss + trv-portal-news + trv-drift",
    signal: "bransch-RSS och portalens nyhetssida (bevisad väg, #31)",
    // "öppna data" stod här först och togs BORT 12/9: torrkörningen mot flödets 24 verkliga
    // poster gav två röda, och båda var falska — "webbinarie för användare av öppna data" och
    // "lättare att söka efter Trafikverkets Öppna data". Ett nyckelord som matchar kanalens
    // NAMN i stället för dess innehåll är en falsklarmsmaskin.
    nyckelord: [...TRV_OBJEKT, "väglag", "vädermätpunkt", "väderstation", "trafikinfo", "datacache", "schemaversion"] },
  { vard: "metadata.trafikverket.se", roll: "produktion",
    matar: "namnet och datumet på Trafikverkets viltolyckskarta — sträckorna på halkvakt.se/vilt (DECISIONS #1094, #1188)",
    brister: "viltsidornas sträckor och karta visar en äldre period tills den nya filen hämtats i Lastkajen och lästs in med scripts/vilt-strackfil.ts",
    bevakad: "trv-viltkarta",
    signal: "katalogposten 1575, namn och ändringsdatum (#1188)",
    nyckelord: ["viltolyckskartor"] },
  { vard: "opendata-download-warnings.smhi.se", roll: "produktion",
    matar: "SMHI:s vädervarningar (ingest/sources/smhi.ts)",
    brister: "varningsarkivet och grind F-A:s hela underlag",
    bevakad: "smhi-uppdateringar",
    signal: "www.smhi.se/rss/uppdateringar-oppna-data-fran-smhi — RSS, 7 poster, verifierad 12/9 (#148)",
    nyckelord: ["varning", "warning", "ibww", "vädervarning", "alert", "cap"] },
  { vard: "opendata-download-radar.smhi.se", roll: "produktion",
    matar: "radarn (ingest/radar.ts)",
    brister: "radardomen och en av tre proxies i #89 (a)",
    bevakad: "smhi-uppdateringar",
    signal: "samma RSS som SMHI-varningarna (#148)",
    nyckelord: ["radar", "nederbördsradar", "composite"] },
  { vard: "opendata-download-metobs.smhi.se", roll: "produktion",
    matar: "molnmängd parameter 16 (publish/moln.ts) — hämtas vid körning, lagras inte",
    brister: "grind R-A4 och grind T-A:s molnkontroll",
    bevakad: "smhi-uppdateringar",
    signal: "samma RSS som SMHI-varningarna (#148)",
    // Bara "observation" ströks 28/9 (kort #261): SMHI:s uppdateringsflöde bär HYDROLOGISKA och
    // oceanografiska observationer också, och 28/9 dömdes "Arkivdata-API för hydrologiska
    // observationer fungerar igen" 🔴 RÖR OSS på det ordet. Vi läser metobs, alltså meteorologiska.
    // De specifika orden står kvar, så en äkta metobs-post träffar fortfarande — och en post som
    // bara säger "observationer" blir VET INTE, vilket LARMAR. Inget tystas, en dom rättas.
    nyckelord: ["metobs", "meteorologiska observationer", "parameter 16", "molnmängd", "latest-months"] },
  { vard: "tie.digitraffic.fi", roll: "produktion",
    matar: "finska vägstationer och trafikmeddelanden (ingest/fi.ts): /weather/v2/stations och /stations/data, /traffic-message/v2/traffic-announcements (v2 sedan 4/11, ärende #1327)",
    brister: "gränssnapshoten mot Finland och grind R-A --land=fi",
    bevakad: "fi-digitraffic",
    signal: "www.digitraffic.fi/en/news/ — hash, 20 857 tecken, stabil. API-changes-sidan är JS-renderad och ger bara skal (#148)",
    nyckelord: ["weather", "road weather", "tiesää", "weathercam", "station", "traffic-message", "digitraffic-user", "tie.digitraffic"] },
  { vard: "datex-server-get-v3-1.atlas.vegvesen.no", roll: "produktion",
    matar: "norska vägstationer, DATEX v3.1 pullsnapshotdata (ingest/no.ts)",
    brister: "gränssnapshoten mot Norge",
    bevakad: "no-vegvesen",
    signal: "vegvesen.no …/hva-er-datex/informasjon-og-nyheter/ — hash, 1 364 tecken. Det var här v3.1 annonserades (#148)",
    nyckelord: ["datex", "målestasjon", "værstasjon", "pullsnapshot", "publikasjon", "measurement", "weather"] },
  { vard: "opendataapi.dmi.dk", roll: "produktion",
    matar: "danska stationer (ingest/dk.ts): /v2/metObs/collections, observation + station",
    brister: "dk-arkivet (medvetet utanför snapshoten — grästemp, #45)",
    bevakad: "dk-dmi-api + dk-dmi",
    signal: "opendataapi.dmi.dk/v2/metObs/collections, hash: samma adress som ingest/dk.ts hämtar, och den når GitHub (DECISIONS #737). Därtill www.dmi.dk/frie-data, hash, 3 980 tecken; adressen kommer ur DMI:s eget API-rotsvar; gamla opendatadocs.dmi.govcloud.dk svarar 404 på varje sökväg (#148). Webbplatsen spärrar GitHubs körmaskiner sedan oktober (403), vilket räknas som spärrad, inte som fel (#737)",
    nyckelord: ["metobs", "observation", "station", "opendataapi", "govcloud", "synop"] },
  { vard: "storage.googleapis.com", roll: "produktion",
    matar: "DMI:s utlagda filer (ingest/dk.ts)",
    brister: "samma som DMI",
    bevakad: "dk-dmi",
    signal: "täcks av DMI:s egen kanal — filerna är DMI:s, lagringen bara en hylla (#148)",
    nyckelord: ["bucket", "storage", "download"] },
  // Rättad 28/9 (DECISIONS #391, issue #638/#639): sedan 22/9 (#318) säger rösten vilt ur Trafikverkets djurdata och
  // snapshotens `wildlife` är tom med flit — Polisen når inte appen. "api", "händelse" och "öppna data" står i sidornas
  // RUBRIKER ("API över polisens händelser", "Regler för öppna data") och träffade vid varje ändring; i stället fälten vi läser.
  { vard: "polisen.se", roll: "produktion",
    matar: "vilthändelser till arkivet (ingest/sources/polisen.ts → polisen_events) och länsstatistiken på webbkartan (publish/map-core.ts) — inte appen sedan 22/9",
    brister: "viltstatistiken per län på webbkartan och polisen_events — INTE appens viltvarningar, som kommer från Trafikverket (#318)",
    bevakad: "polisen-regler + polisen-api",
    signal: "polisen.se regler-for-oppna-data (villkoren, user-agent-kravet) och api-over-polisens-handelser (fälten) — hash, båda stabila (#148)",
    nyckelord: ["events", "user-agent", "vilt", "trafikolycka", "gps", "datetime", "summary", "location"] },

  // ── VERKTYG ──────────────────────────────────────────────────────────────────────────
  { vard: "api.appstoreconnect.apple.com", roll: "verktyg",
    matar: "byggsignalerna: byggen, granskning, installationer per bygge och testarna (kort #288, DECISIONS #447)",
    brister: "kartsynken bockar inte iPhone-stegen; kartan säger att App Store Connect inte läses", bevakad: "", signal: "OKÄND" },
  // Apples tjänst för notiser (supabase/functions/app-push, DECISIONS #924). Bara prov till en telefon än.
  { vard: "api.push.apple.com", roll: "verktyg",
    matar: "utskicket av notiser till iPhone ur push_utskick (app-push, DECISIONS #924)",
    brister: "notiserna når inte telefonerna; raden i push_utskick får antalet fallna och Apples svar. Varningarna i appen påverkas inte",
    bevakad: "", signal: "OKÄND" },
  // Googles tjänst för notiser till Android (supabase/functions/app-push, DECISIONS #941, #1033): åtkomstnyckeln hämtas hos
  // oauth2.googleapis.com, utskicket går till fcm.googleapis.com, och www.googleapis.com står bara som namnet på rättigheten
  // (scope) i begäran om nyckeln och anropas aldrig.
  { vard: "fcm.googleapis.com", roll: "verktyg",
    matar: "utskicket av notiser till Android ur push_utskick (app-push, Firebase Cloud Messaging, DECISIONS #1033)",
    brister: "notiserna når inte Android-telefonerna; raden i push_utskick får antalet fallna och Googles svar. Varningarna i appen och utskicket till iPhone påverkas inte",
    bevakad: "", signal: "OKÄND" },
  { vard: "oauth2.googleapis.com", roll: "verktyg",
    matar: "åtkomstnyckeln för utskicket till Android, hämtad med tjänstekontots nyckel (app-push, DECISIONS #1033)",
    brister: "Android-telefonerna hoppas över i utskicket, och svaret från app-push bär Googles fel (googleFel); utskicket till iPhone går som vanligt",
    bevakad: "", signal: "OKÄND" },
  { vard: "www.googleapis.com", roll: "verktyg",
    matar: "namnet på rättigheten (scope) i begäran om Googles åtkomstnyckel; ingen hämtning görs härifrån (app-push)",
    brister: "ingenting: adressen är ett namn i begäran och anropas inte", bevakad: "", signal: "OKÄND" },
  // Maestros installationsskript (.github/workflows/maestro.yml, DECISIONS #984). Hämtas bara när flödet körs med knappen.
  { vard: "get.maestro.mobile.dev", roll: "verktyg",
    matar: "verktyget som kör appens flöden i en iPhone-simulator (maestro.yml, DECISIONS #984)",
    brister: "flödena körs inte och ger inga skärmbilder; appen och byggena påverkas inte", bevakad: "", signal: "OKÄND" },
  // Googles adressökning och ruttberäkning för Planera resa i Android-appen (Vagtjanst.kt, DECISIONS #870, #941). Anropas
  // bara när föraren själv söker; Halkvakts servrar är inte med.
  { vard: "places.googleapis.com", roll: "verktyg",
    matar: "adressökningen i Planera resa i Android-appen (Places API (New), DECISIONS #941)",
    brister: "inga förslag i söklistan; varningarna och de sparade resorna påverkas inte", bevakad: "", signal: "OKÄND" },
  { vard: "routes.googleapis.com", roll: "verktyg",
    matar: "bilvägen till en sökt adress i Planera resa i Android-appen (Routes API, DECISIONS #941)",
    brister: "vägen kan inte räknas ut; varningarna och de sparade resorna påverkas inte", bevakad: "", signal: "OKÄND" },
  { vard: "maps.googleapis.com", roll: "verktyg",
    matar: "kartbilderna på skärmen Planerad resa i Android-appen (Maps SDK for Android, DECISIONS #943); adressen är Googles och anropas av deras bibliotek",
    brister: "kartan visas tom; sträckorna under den och varningarna påverkas inte", bevakad: "", signal: "OKÄND" },
  { vard: "thredds.met.no", roll: "verktyg",
    matar: "MET Nordics arkiverade prognoser för kuvösens prognosläge (kuvos/metnordic-prognos.ts, DECISIONS #519) — hämtas en gång, inte i drift",
    brister: "hämtningen av kuvos-metnordic-prognos-2024-25 står still", bevakad: "", signal: "OKÄND" },
  { vard: "frost.met.no", roll: "verktyg",
    matar: "norska observationer för frost-provet",
    brister: "frost-prov och frost-rekognosering står still", bevakad: "", signal: "OKÄND" },
  { vard: "api.opentopodata.org", roll: "verktyg",
    matar: "höjddata för höjd-provet och anomalin",
    brister: "höjduppdelningen i anomalin", bevakad: "", signal: "OKÄND" },
  { vard: "router.project-osrm.org", roll: "verktyg",
    matar: "favoritprovets rutter på vägnätet, en beräkning (scripts/favoritprov-rutter-osrm.ts, kort #338, DECISIONS #531)",
    brister: "rutterna kan inte räknas om; filen data/favoritprov/rutter-osrm.json står kvar", bevakad: "", signal: "OKÄND" },
  { vard: "overpass-api.de", roll: "verktyg",
    matar: "broar ur OpenStreetMap (fetch-bridges)",
    brister: "brolistan kan inte byggas om", bevakad: "", signal: "OKÄND" },
  { vard: "overpass.kumi.systems", roll: "verktyg",
    matar: "reservspegel för Overpass", brister: "en av tre speglar", bevakad: "", signal: "OKÄND" },
  { vard: "overpass.private.coffee", roll: "verktyg",
    matar: "reservspegel för Overpass", brister: "en av tre speglar", bevakad: "", signal: "OKÄND" },
  { vard: "lastkajen.trafikverket.se", roll: "verktyg",
    matar: "NVDB-uttag, rekognosering", brister: "lastkajen-rekognoseringen", bevakad: "", signal: "OKÄND" },
  { vard: "api.vegvesen.no", roll: "verktyg",
    matar: "kandidat i kuvösens norska rekognosering (kort #232) — prövas, inte hämtas i drift",
    brister: "no-historik-rekognoseringens spår C tappar en kandidat", bevakad: "", signal: "OKÄND" },
  { vard: "datainn.vegvesen.no", roll: "verktyg",
    matar: "kandidat i kuvösens norska rekognosering (kort #232) — prövas, inte hämtas i drift",
    brister: "no-historik-rekognoseringens spår C tappar en kandidat", bevakad: "", signal: "OKÄND" },
  { vard: "www.trafikverket.se", roll: "verktyg",
    matar: "publika sidor i rekognosering och en testfixtur", brister: "inget i drift", bevakad: "", signal: "OKÄND" },

  // ── SIGNALKÄLLOR ─────────────────────────────────────────────────────────────────────
  { vard: "www.smhi.se", roll: "signal",
    matar: "inget — SMHI:s EGEN uppdateringskanal för öppna data, RSS. Det är HÄR ändringar i varnings-, radar- och metobs-API:erna annonseras",
    brister: "inget", bevakad: "smhi-uppdateringar", signal: "rss/uppdateringar-oppna-data-fran-smhi (#148)",
    // Kanalen skriver mest om sådant vi INTE hämtar. Listan är läst ur feedens sju poster 12/9:
    // PMP3, Mesan, brandrisk, vattenbrist — samtliga främmande för oss.
    frammande: ["pmp", "mesan", "prognos", "analys", "brandrisk", "vattenbrist", "oceanograf", "hydrolog", "klimatdata", "grid-point", "point-forecast"] },
  { vard: "www.digitraffic.fi", roll: "signal",
    matar: "inget — Fintraffics nyhetssida för Digitraffic",
    brister: "inget", bevakad: "fi-digitraffic", signal: "en/news/, hash (#148)",
    // Digitraffic täcker tåg, båt och flyg vid sidan av väg. Bara vägdelen är vår.
    frammande: ["rail", "train", "junat", "marine", "vessel", "meri", "aviation", "lento"] },
  { vard: "www.vegvesen.no", roll: "signal",
    matar: "inget — Vegvesens DATEX-sida för information och nyheter",
    brister: "inget", bevakad: "no-vegvesen", signal: "hva-er-datex/informasjon-og-nyheter/, hash (#148)",
    frammande: ["kjøretøy", "autosys", "førerkort", "bompeng"] },
  { vard: "www.dmi.dk", roll: "signal",
    matar: "inget — DMI:s frie data-sida, adressen kommer ur API:ets eget rotsvar",
    brister: "inget", bevakad: "dk-dmi", signal: "frie-data, hash (#148); spärrad från GitHubs körmaskiner sedan oktober (#737)",
    frammande: ["klimadata", "lightning", "oceanograf", "radar", "forecastedr", "grønland"] },
  { vard: "opendata.smhi.se", roll: "signal",
    matar: "inget — SMHI:s DOKUMENTATIONSsajt. Bevakas, men är inte en av de tre nedladdningsvärdar vi faktiskt hämtar från",
    brister: "inget", bevakad: "smhi-opendata", signal: "sitemap.xml, 238 sidor (#31)" },
  { vard: "bransch.trafikverket.se", roll: "signal",
    matar: "inget — nyhetsflödet för api.trafikinfo", brister: "inget", bevakad: "trv-rss",
    signal: "RSS (#31)",
    // Trafikverkets dataflöde täcker järnväg och färja lika mycket som väg. Färjan ströks som främmande 11/10 (#532): favoritprovet
    // hämtar FerryAnnouncement och FerryRoute, så en färjenyhet ska läsas, inte tystas.
    // NetInfo och Inspire är EGNA produkter som inte kan röra våra åtta objekttyper i Öppet
    // API. NVDB står medvetet INTE här: NVDB-data på väg IN i Öppet API vore i högsta grad
    // vår sak, och regel 2 säger att tveksamma fall ska läsas, inte tystas. Flödet domineras
    // av NVDB (uppmätt 12/9: 24 poster) — priset är gula larm, inte missade röda.
    frammande: ["baninfo", "järnväg", "tåg", "trainannouncement", "railway", "netinfo", "inspire"] },
  { vard: "data.trafikverket.se", roll: "signal",
    matar: "inget — portalens nyheter och driftinformation för api.trafikinfo",
    brister: "inget", bevakad: "trv-portal-news + trv-drift", signal: "CMS-GraphQL (#31)",
    // NetInfo och Inspire är EGNA produkter som inte kan röra våra åtta objekttyper i Öppet
    // API. NVDB står medvetet INTE här: NVDB-data på väg IN i Öppet API vore i högsta grad
    // vår sak, och regel 2 säger att tveksamma fall ska läsas, inte tystas. Flödet domineras
    // av NVDB (uppmätt 12/9: 24 poster) — priset är gula larm, inte missade röda.
    frammande: ["baninfo", "järnväg", "tåg", "trainannouncement", "railway", "netinfo", "inspire"] },

  // ── OMVÄRLD ──────────────────────────────────────────────────────────────────────────
  { vard: "api.met.no", roll: "omvärld",
    matar: "inget i drift — bevakas som omvärld, används i radar-rekognosering",
    brister: "inget", bevakad: "met-api", signal: "hash av framsidan (#31)" },
  { vard: "www.halkvarning.se", roll: "omvärld",
    matar: "inget — konkurrent/omvärld", brister: "inget", bevakad: "halkvarning",
    signal: "hash av framsidan, siffror strippade (#31)" },
  { vard: "www.klimator.se", roll: "omvärld",
    matar: "inget — konkurrent/omvärld", brister: "inget", bevakad: "klimator",
    signal: "hash av serverskalet — JS-tung sida, vakten ser inte innehållet (#31)" },

  // ── BYGG ─────────────────────────────────────────────────────────────────────────────
  { vard: "download.swift.org", roll: "bygg",
    matar: "Swift-verktygskedjan i ios-engine.yml",
    brister: "ios-engine slutar bygga", bevakad: "", signal: "OKÄND" },
  // Plist-formatets DTD-adress i exportinställningarna i testflight.yml (kort #333, DECISIONS #582). Inget hämtas därifrån;
  // uppladdningen går till App Store Connect genom xcodebuild, utan en adress i koden.
  { vard: "www.apple.com", roll: "bygg",
    matar: "DTD-adressen i testflight.yml:s exportinställningar; själva uppladdningen går till App Store Connect via xcodebuild",
    brister: "inget hämtas därifrån; är App Store Connect nere faller uppladdningen i körningen", bevakad: "", signal: "OKÄND" },
  { vard: "apt.postgresql.org", roll: "bygg",
    matar: "pg_dump/pg_restore i serverns version (17) till arkivbackup.yml (#213)",
    brister: "veckodumpen av arkivet slutar — larm-issue `arkivbackup` samma körning", bevakad: "", signal: "OKÄND" },
  { vard: "www.postgresql.org", roll: "bygg",
    matar: "signeringsnyckeln till apt.postgresql.org (arkivbackup.yml)",
    brister: "samma som apt.postgresql.org", bevakad: "", signal: "OKÄND" },
  // Dokumentationen, inte data: stomdokumentens och projektkartans adresser (docs/kortkartan.json) och typsnitten i
  // sidan som scripts/projektkartan.ts skriver (DECISIONS #446). Inget skript hämtar härifrån; läsarens webbläsare gör det.
  { vard: "claude.ai", roll: "bygg",
    matar: "adresserna till de publicerade stomdokumenten och projektkartan (länkar i docs/kortkartan.json)",
    brister: "länkarna i projektkartan slutar fungera; repokopiorna i docs/ står kvar", bevakad: "", signal: "OKÄND" },
  // Claude-kopplingen till adminpanelen (supabase/functions/admin-mcp, DECISIONS #1060): Claudes återvändsadresser för inloggningen.
  // Ingen hämtar därifrån; personens webbläsare skickas dit med koden efter Godkänn.
  { vard: "claude.com", roll: "bygg",
    matar: "återvändsadressen för Claude-kopplingen till adminpanelen (admin-mcp), som claude.ai",
    brister: "kopplingen från Claude går inte att godkänna; adminpanelen på admin.halkvakt.se fungerar som förut", bevakad: "", signal: "OKÄND" },
  { vard: "fonts.googleapis.com", roll: "bygg",
    matar: "typsnitten i projektkartans sida (Instrument Sans, Source Serif 4, JetBrains Mono)",
    brister: "sidan visas med reservtypsnitt; inget innehåll försvinner", bevakad: "", signal: "OKÄND" },
  { vard: "fonts.gstatic.com", roll: "bygg",
    matar: "typsnittsfilerna bakom fonts.googleapis.com",
    brister: "samma som fonts.googleapis.com", bevakad: "", signal: "OKÄND" },
  // Licensadressen i länssidornas strukturerade data (publish/lanssidor.ts, 17/10, DECISIONS #629): en adress i sidan, ingen hämtar därifrån.
  { vard: "creativecommons.org", roll: "bygg",
    matar: "licensadressen (CC0) i läns- och vägsidornas strukturerade data",
    brister: "inget: adressen är en identifierare, sidan visas som vanligt", bevakad: "", signal: "OKÄND" },
  // Länssidornas nedladdningsknapp (publish/lanssidor.ts, 16/10): en länk i sidan, inget skript hämtar därifrån.
  { vard: "apps.apple.com", roll: "bygg",
    matar: "länken till Halkvakt i App Store på läns- och vägsidorna",
    brister: "knappen leder till en död sida; sidorna visas ändå", bevakad: "", signal: "OKÄND" },
  // Androidappens rad Betygsätt Halkvakt (Tipsa.kt, 10/11, DECISIONS #829): reservlänken när Play-appen saknas, ingen hämtar därifrån.
  { vard: "play.google.com", roll: "bygg",
    matar: "länken till Halkvakt i Google Play från Androidappens rad Betygsätt Halkvakt",
    brister: "raden leder till en död sida; appen fungerar som vanligt", bevakad: "", signal: "OKÄND" },
  // iPhone-appens länkar vid en planerad resa (PlaneradResaView.swift, 14/11, DECISIONS #874): öppnar resans mål i förarens
  // kartapp. Ingen hämtar därifrån.
  { vard: "maps.apple.com", roll: "bygg",
    matar: "länken Öppna i Kartor vid en planerad resa i iPhone-appen",
    brister: "länken öppnar inte Kartor; rapporten och vakten fungerar som vanligt", bevakad: "", signal: "OKÄND" },
  { vard: "www.google.com", roll: "bygg",
    matar: "länken Öppna i Google Maps vid en planerad resa i iPhone-appen",
    brister: "länken öppnar inte Google Maps; rapporten och vakten fungerar som vanligt", bevakad: "", signal: "OKÄND" },
  // Säker körning-tipsens bakgrundsfoton (sql/170, FÖRSLAG DECISIONS #1084): bildjobbet hämtar fotot när tipset ritas.
  { vard: "images.unsplash.com", roll: "bygg",
    matar: "bakgrundsfotot i ett tips om säker körning på sociala medier",
    brister: "bilden ritas utan foto eller tipset postas inte; inga varningar berörs", bevakad: "", signal: "OKÄND" },
  { vard: "images.pexels.com", roll: "bygg",
    matar: "bakgrundsfotot i ett tips om säker körning på sociala medier, när det är valt från Pexels",
    brister: "bilden ritas utan foto eller tipset postas inte; inga varningar berörs", bevakad: "", signal: "OKÄND" },
  // Källorna till tipsens tal (sql/170): länkar i tipsen, ingen hämtar därifrån.
  { vard: "www.transportstyrelsen.se", roll: "bygg",
    matar: "källänken till talet om dödsolyckor i jul- och nyårshelgen i ett tips",
    brister: "länken leder till en död sida; tipset postas ändå", bevakad: "", signal: "OKÄND" },
  { vard: "via.tt.se", roll: "bygg",
    matar: "källänkarna till VTI:s, Nationella viltolycksrådets och Ifs tal i tre tips",
    brister: "länken leder till en död sida; tipset postas ändå", bevakad: "", signal: "OKÄND" },
  // Källorna till Sant eller falskt (sql/175, DECISIONS #1088): länkar i admin, ingen hämtar därifrån.
  { vard: "www.svt.se", roll: "bygg",
    matar: "källänken till två påståenden i Sant eller falskt (snö på taket, titthål i rutan)",
    brister: "länken leder till en död sida; storyn postas ändå", bevakad: "", signal: "OKÄND" },
  { vard: "www.vibilagare.se", roll: "bygg",
    matar: "källänken till Folksams forskning om fyrhjulsdrift i Sant eller falskt",
    brister: "länken leder till en död sida; storyn postas ändå", bevakad: "", signal: "OKÄND" },
  // Källorna till designytans förslag (sql/201, DECISIONS #1148): länkar i tipsen, ingen hämtar därifrån.
  { vard: "www.folksam.se", roll: "bygg",
    matar: "källänken till talen om fyrhjulsdrift på is i två tips",
    brister: "länken leder till en död sida; tipset postas ändå", bevakad: "", signal: "OKÄND" },
  { vard: "www.dackavisen.se", roll: "bygg",
    matar: "källänken till Folksams bromssträckor på is i två tips",
    brister: "länken leder till en död sida; tipset postas ändå", bevakad: "", signal: "OKÄND" },
  { vard: "vti.diva-portal.org", roll: "bygg",
    matar: "källänken till VTI:s rapport om bromssträckor i två tips",
    brister: "länken leder till en död sida; tipset postas ändå", bevakad: "", signal: "OKÄND" },
  { vard: "www.svevia.se", roll: "bygg",
    matar: "källänken till saltets gräns i kyla i två tips",
    brister: "länken leder till en död sida; tipset postas ändå", bevakad: "", signal: "OKÄND" },
  // Viltsidorna (publish/viltsidor.ts, kort #687): källraden länkar till rådets sajt, ingen hämtar därifrån.
  { vard: "www.viltolycka.se", roll: "bygg",
    matar: "källraden på viltsidorna: uppgifterna om olyckorna har hämtats från Nationella viltolycksrådet",
    brister: "länken leder till en död sida; sidorna visas ändå", bevakad: "", signal: "OKÄND" },
  // Viltsidornas veckolager (scripts/vilt-vecka.ts, kort #687): årsfilerna hämtas varje natt av flödet vilt-vecka i halkvakt-karta.
  { vard: "statistik.viltolycka.se", roll: "produktion",
    matar: "de senaste sju dygnens viltolyckor per kommun i rutor på kommunsidornas karta, och årets och förra årets tal på sidan för hela landet",
    brister: "nattflödet faller och behåller förra filen; efter tre dygn döljer sidorna veckan, och landets sida visar byggets tal",
    bevakad: "", signal: "OKÄND",
    nyckelord: ["viltolycka", "viltolyckor", "viltolycksrådet", "excelrapport", "rådata"] },
];

// Värdar som är vår EGEN infrastruktur eller allmän verktygsinfrastruktur — inte beroenden
// i den mening kartan handlar om, och ska inte kräva en rad. 895845.github.io är stomdokumentens sidor i Bengts repo
// 895845/halkvakt-sidor (DECISIONS #733).
export const EGEN = /github\.com|githubusercontent|axelstar\.github\.io|895845\.github\.io|halkvakt\.se|deno\.land|supabase\.co|npmjs|nodejs\.org|schemas?\.|w3\.org|json-schema|localhost|example\.com/i;

export type Granskning = { okanda: string[]; doda: string[]; obevakade: Beroende[] };

export function granska(kartan: Beroende[], vardarIKod: string[]): Granskning {
  const deklarerade = new Set(kartan.map((b) => b.vard));
  const iKod = new Set(vardarIKod.filter((h) => !EGEN.test(h)));
  return {
    okanda: [...iKod].filter((h) => !deklarerade.has(h)).sort(),
    doda: [...deklarerade].filter((h) => !iKod.has(h)).sort(),
    obevakade: kartan.filter((b) => b.roll === "produktion" && !b.bevakad),
  };
}

// Vilka rader täcks av en viss källvaktskälla? "polisen-regler + polisen-api" är två namn
// på samma rad, så jämförelsen görs per namn och inte på hela strängen.
export function raderForKalla(kartan: Beroende[], kallnamn: string): Beroende[] {
  return kartan.filter((b) => b.bevakad.split("+").map((s) => s.trim()).includes(kallnamn));
}
