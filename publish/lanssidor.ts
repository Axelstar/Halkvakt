// LÄNSSIDORNA (kort #281, DECISIONS #458) — "Halt väglag i Skåne just nu?" för de 21 länen, och "Halt väglag på E4 just nu?" för
// de stora vägarna, skrivna av publicera i kartlagrens varv (var 30:e minut) till kartsajten. Allt här blir PUBLIKT och läses av Google, så sidan säger bara vad källorna säger:
// Trafikverkets väglagsrapport med deras egna ord, vägbanans temperatur vid de stationer som klarar appens vakter, och pågående
// olyckor. Sidan påstår aldrig själv att det är halt.
//
// Ren och körtidsneutral som kartkärnan: inga importer utom vägbeteckningarna (DECISIONS #882), för scripts/bundle-publicera.ts
// klistrar in filen i publicera efter dem. Namnen får därför inte krocka med snapshot-core.ts eller map-core.ts.
import { vagKod, vagText, vagForst } from "../supabase/functions/_shared/vagnamn.ts";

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

export const lsEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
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
// Appens ruta (Axel 8/12, DECISIONS #1075): direkt under svaret, före kartan (ortssidorna sedan 31/12, #1202, och länssidorna sedan
// 1/1 2027, #1209; från början stod den under kartan). Två knappar, App Store och
// Google Play (regeln 13/11). data-plattform säger åt assets/besok.js att knappen redan gäller en butik, annars gör skriptet
// ett par av App Store-knappen och Google Play står två gånger (8/12). Texten är Axels: läget i bilen i realtid, utan att behöva kolla sidan igen.
// Högerspalten på datorn (Axel 8/12, DECISIONS #1076): sidans kolumn är 760 px, och den tomma ytan till höger bär appens ruta,
// som står kvar när man scrollar. På mobilen syns den inte, och rutan under svaret står kvar.
const lsSidospalt = (ct: string) => `<aside class="sidospalt" aria-label="Appen Halkvakt"><p class="et">När du kör</p><b>Ladda ned appen och få väglaget i realtid i bilen.</b>
<ul><li>Rösten varnar för halka, olyckor, vilt och fartkameror</li><li>Planera resan och se läget längs vägen</li><li>Vakten vaknar själv när du kör</li></ul>
<p class="under">Gratis för iPhone och Android. Inget konto.</p>
<div class="butiker"><a class="knapp" data-plattform="ios" href="${lsApp(ct + "-sida")}">App Store</a><a class="knapp" data-plattform="android" href="${LS_PLAY}">Google Play</a></div></aside>
`;
// Kompakt (Axel 8/12, förslag A, DECISIONS #1077): en knapp för besökarens telefon och en liten länk till den andra butiken.
// HTML:en bär App Store; assets/besok.js byter till Google Play på Android, så sidan fungerar också utan skript.
const LS_APPIKON = `<svg viewBox="3 3 94 83" aria-hidden="true"><path fill-rule="evenodd" fill="#080B0D" d="M55.196 6 L96.196 77 A6 6 0 0 1 91 86 L9 86 A6 6 0 0 1 3.804 77 L44.804 6 A6 6 0 0 1 55.196 6 Z M46.4 32 L53.6 32 L52 58 L48 58 Z M45.6 68 A4.4 4.4 0 1 0 54.4 68 A4.4 4.4 0 1 0 45.6 68 Z"/></svg>`;
const lsAppRuta = (ct: string, rubrik = "Ladda ned appen och få väglaget i realtid i bilen.", liten = "Gratis · rösten varnar medan du kör") =>
  `<div class="approta appval"><div class="huvud"><span class="ikon">${LS_APPIKON}</span><div><p class="et">När du kör</p><b>${rubrik}</b></div></div>
<a class="knapp appval-knapp" data-plattform="ios" href="${lsApp(ct)}">Hämta i App Store</a>
<p class="liten">${liten}<br><a class="appval-annan" href="${LS_PLAY}">Har du Android? Google Play</a></p></div>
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
function lsJsonLd(o: { titel: string; beskrivning: string; adress: string; now?: Date; smhi?: boolean; grund?: unknown }): string {
  const d = { "@context": "https://schema.org", "@type": "WebPage", name: o.titel, description: o.beskrivning, url: o.adress, inLanguage: "sv-SE",
    ...(o.now ? { dateModified: o.now.toISOString() } : {}),
    // description och creator (29/10, Search Console): Google läser isBasedOn som en datamängd och kräver description, vill ha creator. Organization, inte GovernmentOrganization: Datasets godtar bara Person eller Organization (1/11).
    // grund (viltsidorna, kort #687): sidor som bygger på andra data än väglaget säger sina egna källor.
    isBasedOn: o.grund ?? (o.smhi ? [LS_TRV_DATA, LS_SMHI_DATA] : LS_TRV_DATA),
    publisher: { "@type": "Organization", name: "Halkvakt", url: `${SIDBAS}/` } };
  return `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>`;
}

// Kort #648 (DECISIONS #899): sidfoten börjar med ansvaret, och menyn länkar till ansvarssidan.
const LS_KALLOR = "Halkvakt är ett stöd, inte en garanti. Källa: Trafikverkets öppna data (CC0): väglag, vägväderstationer och olyckor. Sidan skrivs om var 30:e minut. Fristående från myndigheterna.";
/** Sidorna med karta (länet och orten) ritar prognosen, som räknas ur MET Nordic: CC BY 4.0 kräver källan och att bearbetningen anges
 *  (DECISIONS #898, kort #648). Länken till licensen står i sajtens sidfot. */
const LS_KALLOR_KARTA = "Halkvakt är ett stöd, inte en garanti. Källa: Trafikverkets öppna data (CC0): väglag, vägväderstationer och olyckor. Prognosen på kartan räknas ur data från MET Norway (CC BY 4.0). Sidan skrivs om var 30:e minut. Fristående från myndigheterna.";
export function lsSkal(o: { titel: string; beskrivning: string; adress: string; rot: string; innehall: string; ct: string; aktiv?: "lanen" | "vilt"; now?: Date; extra?: string;
  smhi?: boolean; grund?: unknown; kallor?: string; ladda?: { rubrik: string; text: string } }) {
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
      <a href="${o.rot}vilt/"${o.aktiv === "vilt" ? ' aria-current="page"' : ""}>Vilt</a>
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
/** Appens mening i ortssidornas beskrivning (1/1 2027, DECISIONS #1208): kort, så att den ryms före sökmotorns klipp. */
const LS_APP_MENING = "Appen varnar med rösten när du kör.";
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
    { fraga: "Kan jag få en varning medan jag kör?", svar: "Ja. Halkvakt för iPhone och Android säger till med rösten när halka är rapporterad på vägen framför dig. Appen är gratis, och din position skickas aldrig till Halkvakt av sig själv." },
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
export const ORTER: { namn: string; lan: number; lon: number; lat: number; tatort?: string; slug?: string; kommun?: string }[] = [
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
  // TÄTORTERNA (1/1 2027, Bengt: *"Bygg egna sidor för de 47 tätorter med minst 5000 invånare som saknar en"*, DECISIONS #1207): SCB:s
  // tätorter 2023 med minst 5 000 invånare (data/orter/tatorter.json) som varken är en kommuns sida eller dess centralort. Namnet är
  // SCB:s, och första delen där SCB skriver två orter ihop (Höllviken och Ljunghusen). Koordinaten är tätortens punkt i Wikidata
  // (P625, CC0, läst 1/1 2027), avrundad till tre decimaler. `kommun` är kommunen tätorten ligger i: viltsidorna finns per kommun, så
  // sidans viltlänk går dit (viltOrtAdress), och viltkartan ritar inte tätorten.
  { namn: "Bro", lan: 1, lon: 17.633, lat: 59.517, kommun: "Upplands-Bro" }, { namn: "Fisksätra", lan: 1, lon: 18.255, lat: 59.292, kommun: "Nacka" },
  { namn: "Järna", lan: 1, lon: 17.559, lat: 59.091, kommun: "Södertälje" }, { namn: "Rimbo", lan: 1, lon: 18.358, lat: 59.744, kommun: "Norrtälje" },
  { namn: "Saltsjöbaden", lan: 1, lon: 18.292, lat: 59.28, kommun: "Nacka" }, { namn: "Västerhaninge", lan: 1, lon: 18.07, lat: 59.115, kommun: "Haninge" },
  { namn: "Alsike", lan: 3, lon: 17.773, lat: 59.753, kommun: "Knivsta" }, { namn: "Storvreta", lan: 3, lon: 17.703, lat: 59.957, kommun: "Uppsala" },
  { namn: "Sävja", lan: 3, lon: 17.717, lat: 59.815, kommun: "Uppsala" }, { namn: "Torshälla", lan: 4, lon: 16.477, lat: 59.419, kommun: "Eskilstuna" },
  { namn: "Krokek", lan: 5, lon: 16.367, lat: 58.672, kommun: "Norrköping" }, { namn: "Lindö", lan: 5, lon: 16.256, lat: 58.607, kommun: "Norrköping" },
  { namn: "Ljungsbro", lan: 5, lon: 15.504, lat: 58.506, kommun: "Linköping" }, { namn: "Åby", lan: 5, lon: 16.175, lat: 58.665, kommun: "Norrköping" },
  { namn: "Anderstorp", lan: 6, lon: 13.634, lat: 57.28, kommun: "Gislaved" }, { namn: "Bankeryd", lan: 6, lon: 14.123, lat: 57.859, kommun: "Jönköping" },
  { namn: "Taberg", lan: 6, lon: 14.1, lat: 57.678, kommun: "Jönköping" }, { namn: "Färjestaden", lan: 8, lon: 16.48, lat: 56.647, kommun: "Mörbylånga" },
  { namn: "Lindsdal", lan: 8, lon: 16.296, lat: 56.732, kommun: "Kalmar" }, { namn: "Bjärred", lan: 12, lon: 13.028, lat: 55.722, kommun: "Lomma" },
  { namn: "Bunkeflostrand", lan: 12, lon: 12.924, lat: 55.545, kommun: "Malmö" }, { namn: "Dalby", lan: 12, lon: 13.356, lat: 55.664, kommun: "Lund" },
  { namn: "Hjärup", lan: 12, lon: 13.141, lat: 55.671, kommun: "Staffanstorp" }, { namn: "Höllviken", lan: 12, lon: 12.954, lat: 55.408, kommun: "Vellinge" },
  { namn: "Löddeköpinge", lan: 12, lon: 13.007, lat: 55.759, kommun: "Kävlinge" }, { namn: "Oxie", lan: 12, lon: 13.093, lat: 55.541, kommun: "Malmö" },
  { namn: "Påarp", lan: 12, lon: 12.817, lat: 56.029, kommun: "Helsingborg" }, { namn: "Rydebäck", lan: 12, lon: 12.772, lat: 55.965, kommun: "Helsingborg" },
  { namn: "Skanör med Falsterbo", lan: 12, lon: 12.855, lat: 55.395, kommun: "Vellinge" }, { namn: "Södra Sandby", lan: 12, lon: 13.345, lat: 55.718, kommun: "Lund" },
  { namn: "Veberöd", lan: 12, lon: 13.499, lat: 55.632, kommun: "Lund" }, { namn: "Viken", lan: 12, lon: 12.579, lat: 56.151, kommun: "Höganäs" },
  { namn: "Åhus", lan: 12, lon: 14.295, lat: 55.929, kommun: "Kristianstad" }, { namn: "Åkarp", lan: 12, lon: 13.111, lat: 55.654, kommun: "Burlöv" },
  { namn: "Ödåkra", lan: 12, lon: 12.753, lat: 56.102, kommun: "Helsingborg" }, { namn: "Onsala", lan: 13, lon: 12.034, lat: 57.426, kommun: "Kungsbacka" },
  { namn: "Åsa", lan: 13, lon: 12.118, lat: 57.349, kommun: "Kungsbacka" }, { namn: "Fristad", lan: 14, lon: 12.989, lat: 57.816, kommun: "Borås" },
  { namn: "Gråbo", lan: 14, lon: 12.297, lat: 57.838, kommun: "Lerum" }, { namn: "Landvetter", lan: 14, lon: 12.218, lat: 57.687, kommun: "Härryda" },
  { namn: "Nordöstra Göteborg", lan: 14, lon: 12.028, lat: 57.774, kommun: "Göteborg" }, { namn: "Surte", lan: 14, lon: 12.018, lat: 57.835, kommun: "Ale" },
  { namn: "Älvängen", lan: 14, lon: 12.117, lat: 57.954, kommun: "Ale" }, { namn: "Skåre", lan: 17, lon: 13.434, lat: 59.436, kommun: "Karlstad" },
  { namn: "Kvissleby", lan: 22, lon: 17.391, lat: 62.289, kommun: "Sundsvall" }, { namn: "Vi", lan: 22, lon: 17.167, lat: 62.3, kommun: "Sundsvall" },
  { namn: "Holmsund", lan: 24, lon: 20.353, lat: 63.7, kommun: "Umeå" },
];
export const ortSlug = (namn: string) => namn.toLowerCase().replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/\s+/g, "-");
/** Ortens adress under ort/: namnet som slug, eller `slug` där två namn annars krockar (9/11). */
export const ortAdress = (o: { namn: string; slug?: string }) => o.slug ?? ortSlug(o.namn);
/** Kommunens viltsida för orten, där adressen skiljer sig från ortens egen (viltAdresser i viltsidor.ts, kort #687). */
export const VILT_ORT: Record<string, string> = { visby: "gotland", habo: "habo-jonkoping", "habo-balsta": "habo-uppsala", salen: "malung-salen" };
/** Viltsidan orten länkar till: kommunens, också för en tätort som inte är en kommun (`kommun`, DECISIONS #1207). */
export const viltOrtAdress = (o: (typeof ORTER)[number]) => {
  const k = ORTER.find((x) => x.namn === o.kommun) ?? o;
  return VILT_ORT[ortAdress(k)] ?? ortAdress(k);
};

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
 *  avsnitten, "till och från" orten, och sedan 1/1 2027 också avsnitten inom LS_FORBI_KM som inte bär namnet. Annars avsnitten vars
 *  linje går inom LS_NARA_AVSNITT_KM från ortens punkt, närmast först och högst LS_NARA_AVSNITT_MAX, och de som bär namnet: "inom
 *  10 km från" orten. Finns inget avsnitt så nära är `narmast` det närmaste i landet, med avståndet, så att sidan ändå säger något
 *  sant om vägen närmast orten. Uppmätt 9/11 på kartans 818 avsnitt: 239 av de 244 nya kommunerna har ett avsnitt inom 5 km och
 *  242 inom 10. */
export const LS_NARA_AVSNITT_KM = 10, LS_NARA_AVSNITT_MAX = 8;
/** Namnregelns tillägg (1/1 2027, DECISIONS #1205): också avsnitten vars linje går inom LS_FORBI_KM från ortens punkt, fast de inte
 *  bär ortens namn. Uppmätt 1/1 på kartans 825 avsnitt: 36 av de 187 sidorna med namnregeln visade inte ett avsnitt inom 5 km
 *  (50 avsnitt), bland dem E18 förbi Örebro och E22 förbi Lund. */
export const LS_FORBI_KM = 5;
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
  if (!vaglag.some((s) => s.linje?.length)) return { avsnitt: namngivna, km, nara: false, narmast: null };
  // Sträckans ruta först: en sträcka vars ruta ligger längre bort än radien räknas inte i detalj (291 orter gånger alla sträckor).
  const kx = 111.32 * Math.cos((ort.lat * Math.PI) / 180), ky = 110.57;
  for (const s of vaglag) {
    const r = lsRuta(s);
    const dx = Math.max(r[0] - ort.lon, 0, ort.lon - r[2]) * kx, dy = Math.max(r[1] - ort.lat, 0, ort.lat - r[3]) * ky;
    if (Math.hypot(dx, dy) <= LS_NARA_AVSNITT_KM) km.set(s, lsAvsnittKm(ort, s));
  }
  if (namngivna.length >= 2 && !stor) {
    // Namnregeln, och avsnitten som går förbi orten utan att bära namnet (DECISIONS #1205), närmast först. `km` bär bara dem, så
    // att sidan skriver avståndet på just de raderna.
    const forbi = [...km.keys()].filter((s) => km.get(s)! <= LS_FORBI_KM && !namngivna.includes(s)).sort((a, b) => km.get(a)! - km.get(b)!);
    return { avsnitt: [...namngivna, ...forbi], km: new Map(forbi.map((s) => [s, km.get(s)!])), nara: false, narmast: null };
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
    ladda: { rubrik: "Ska du ut på vägarna?", text: "Appen säger till med rösten innan du är framme vid halkan. Samma data från Trafikverket. Gratis för iPhone och Android, och din position skickas aldrig till Halkvakt av sig själv." },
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
  // 1/1 2027 (DECISIONS #1205, #1208): sidorna som heter som kommunen bär centralortens namn först i rubriken, och punkten som
  // avstånden mäts från är centralortens. Varje avstånd i svaret, beskrivningen och styckena säger därför centralorten (inom
  // 10 km från Bålsta, inte från Håbo). Inte när kommunens namn redan bär ortens (Malung-Sälen, Dals-Ed). "Till och från" och
  // rubrikerna längre ned bär kommunens namn som förut: avsnitten kan bära det namnet (Sigtuna, Åre), som är en egen ort.
  const centralort = ort.tatort && !ort.namn.split(/[ -]/).includes(ort.tatort) ? ort.tatort : null;
  const plats = centralort ?? ort.namn, p = lsEsc(plats);
  // "till och från" när avsnitten bär ortens namn, "inom 10 km från" när de valts på avståndet (9/11).
  const varAv = avNara ? `inom ${LS_NARA_AVSNITT_KM} km från ${plats}` : `till och från ${ort.namn}`;
  const narmastVad = narmast ? `${lsVagNamn(narmast.s.road ?? "")} ${lsStracka(narmast.s)}`.trim() : "";
  const dl = lsDelning(halt, lanLage.tid), tid = lanLage.tid;
  // 1/1 2027 (DECISIONS #1208): när den senaste nya halkrisken kom, direkt efter lägesmeningen. Tiden är sträckans egen, samma som
  // på raden längre ned. Meningen säger aldrig "senast ändrat": när en sträcka slutar vara hal finns ingen tid för det.
  // Tiden räknas i hela minuter, som den skrivs: sträckor ur samma hämtning skiljer på millisekunder och kom samtidigt.
  const nyaTider = tid ? halt.filter((s) => s.ny === true).map((s) => ({ s, min: Math.floor(Date.parse(s.nySedan ?? s.sedan ?? "") / 60_000) })).filter((x) => !Number.isNaN(x.min)) : [];
  const sistMin = Math.max(...nyaTider.map((x) => x.min)), sist = nyaTider.filter((x) => x.min === sistMin), sistTid = new Date(sistMin * 60_000);
  const dag = (x: Date) => x.toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
  const nar = sist.length ? (dag(sistTid) === dag(now) ? `kl. ${lsTid(sistTid, false)}` : lsTid(sistTid)) : "";
  const senaste = !sist.length ? ""
    : dl!.ny > 1 && sist.length === dl!.ny ? ` Den nya halkrisken kom ${nar}.`
    : ` ${dl!.ny === 1 ? "Den" : "Den senaste"} kom ${nar}, på ${`${lsVagNamn(sist[0].s.road)} ${lsStracka(sist[0].s)}`.trim()}${sist.length > 1 ? ` och ${sist.length - 1} vägavsnitt till` : ""}.`;
  const trv = avsnitt.length
    ? `Kl. ${lsTid(now, false)} rapporterar Trafikverket ${dl
      ? dl.ny ? `ny halkrisk på ${dl.ny} av ${avsnitt.length} vägavsnitt ${varAv}${dl.vinter ? `, och vinterväglag på ${dl.vinter}` : ""}`
        : dl.vinter ? `ingen ny halkrisk det senaste dygnet, och vinterväglag på ${dl.vinter} av ${avsnitt.length} vägavsnitt ${varAv}`
        : `ingen halkrisk på ${avsnitt.length} vägavsnitt ${varAv}`
      : halt.length
      ? `halka eller vinterväglag på ${halt.length} av ${avsnitt.length} vägavsnitt ${varAv}`
      : `ingen halka på ${avsnitt.length} vägavsnitt ${varAv}`}.${senaste}`
    : narmast
      ? `Kl. ${lsTid(now, false)} rapporterar Trafikverket inget väglag för vägar inom ${LS_NARA_AVSNITT_KM} km från ${plats}. Närmast är ${narmastVad}, ${lsKmText(narmast.km)} bort: ${arHalt(narmast.s.code, narmast.s.info) ? (tid ? (narmast.s.ny === true ? "ny halkrisk" : "vinterväglag") : "halka eller vinterväglag") : tid ? "ingen halkrisk rapporterad" : "ingen halka rapporterad"}.`
      : `Kl. ${lsTid(now, false)} rapporterar Trafikverket inget väglag för vägarna vid ${plats}.`;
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
      ? `${halt.length ? "" : "Men "}${lsPlural(naraKalla.length, "vägväderstation", "vägväderstationer")} inom ${LS_NARA_KM} km från ${plats} visar vägbana på 0 °C eller kallare, kallast ${lsGrad(naraKalla[0].yta)} vid ${naraKalla[0].name}.`
      : nara.length === 1
        ? `Vägväderstationen inom ${LS_NARA_KM} km från ${plats}, ${nara[0].name}, visar vägbana på ${lsGrad(nara[0].yta)}.`
        : `Ingen av de ${nara.length} vägväderstationerna inom ${LS_NARA_KM} km från ${plats} visar vägbana på 0 °C eller kallare; den kallaste, ${nara[0].name}, visar ${lsGrad(nara[0].yta)}.`}`
    : narSt
      ? `${trv} Närmaste vägväderstation, ${narSt.s.name}, ligger ${lsKmText(narSt.km)} från ${plats} och visar vägbana på ${lsGrad(narSt.s.yta)}.`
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
    .map((s) => vagRad(s, km.get(s)! < Infinity ? km.get(s) : undefined)).join("\n");
  const vagLista = avsnitt.length
    ? `<ul class="vaglista">\n${rader}\n</ul>`
    : narmast
      ? `<p>Trafikverket rapporterar inget väglag för någon väg inom ${LS_NARA_AVSNITT_KM} km från ${p}. Det betyder inte att vägarna är fria från halka, bara att ingen sträcka här ingår i Trafikverkets väglagsrapporter just nu. Närmaste rapporterade sträcka:</p>\n<ul class="vaglista">\n${vagRad(narmast.s, narmast.km)}\n</ul>`
      : `<p>Trafikverket rapporterar inget väglag för vägarna vid ${p} just nu.</p>`;
  // Grannorterna (9/11): de tolv närmaste i länet, närmast först, när länet har tiotals kommuner.
  const grannar = ORTER.filter((o) => o.lan === ort.lan && o.namn !== ort.namn).sort((a, b) => lsKm(ort, a) - lsKm(ort, b)).slice(0, 12)
    .map((o) => `<a href="../${ortAdress(o)}/">${lsEsc(o.namn)}</a>`).join(" · ");
  const visas = ort.tatort ? `${n} (${lsEsc(ort.tatort)})` : n;
  // 1/1 2027 (DECISIONS #1205): sidorna som heter som kommunen bär centralortens namn först i titeln och rubriken. Folk söker på
  // orten (Tumba), och titeln sa bara kommunen (Botkyrka). Inte när kommunens namn redan bär ortens (Malung-Sälen, Dals-Ed).
  const rubrikNamn = centralort ? `${centralort} och ${ort.namn}` : ort.namn;
  // 31/12 (Bengt och Axel, DECISIONS #1202): appens ruta står före kartan på ortssidorna. Under kartan låg den nedanför skärmkanten på
  // en mobil. Länssidorna följde 1/1 2027 (#1209), och på datorn står appen i högerspalten (#1076).
  // 1/1 2027 (DECISIONS #1208): rutans rubrik säger vad appen gör. Den ska rymmas på två rader på en telefon, som den gamla: med
  // tre rader hamnar knappen under skärmkanten (mätt 1/1 på 390 × 664). Raden under knappen sa redan att rösten varnar och byts
  // mot det som står i högerspalten, så att rutan inte säger samma sak två gånger.
  const innehall = `<p class="dim">Uppdaterad ${lsTid(now)}</p>
<h1>Är det halt i ${lsEsc(rubrikNamn)} just nu?</h1>
<p class="svar">${lsEsc(svar)}</p>
${lsAppRuta("ort", "Appen varnar med rösten för halka.", "Gratis · inget konto")}
${lsOrtKarta(ort, lan)}
${lsVarnadRad(varn.filter((v) => v.lan.includes(ort.lan)), `i ${lsSoknamn(lan.kort)}`, "../../")}<p class="dim">Väglaget och trafikläget i ${visas} idag: vägarna ${avNara ? `runt ${ort.tatort ? "kommunens centralort" : "orten"}` : "till och från orten"} enligt Trafikverket, uppdaterat var 30:e minut.</p>
<h2>Vägarna ${avNara ? "runt" : "till och från"} ${n}</h2>
${vagLista}
<h2>Vägbanan runt ${n} just nu</h2>
${nara.length ? `<p>Vägbanans temperatur kl. ${lsTid(now, false)} vid Trafikverkets vägväderstationer inom ${LS_NARA_KM} km från ${p}, kallast först:</p>
<ul>\n${naraRader}\n</ul>${nara.length > 10 ? `\n<p class="dim">och ${nara.length - 10} stationer till.</p>` : ""}`
    : narSt
      ? `<p>Ingen av Trafikverkets vägväderstationer ligger inom ${LS_NARA_KM} km från ${p}. Närmast är ${lsEsc(narSt.s.name)}, ${lsKmText(narSt.km)} bort: ${lsGrad(narSt.s.yta)}${narSt.s.fukt ? ", nederbörd eller fukt rapporteras" : ""}.</p>`
      : `<p>Ingen av Trafikverkets vägväderstationer ligger inom ${LS_NARA_KM} km från ${p}. Länets stationer står under Hela ${lk}.</p>`}
<h2>Pågående olyckor</h2>
${olyckor.length ? `<ul>\n${olyckor.slice(0, 10).map((o) => `<li>${lsEsc(lsVagForst(o.road) || "Olycka")}${o.start ? `, sedan ${lsTid(new Date(o.start))}` : ""}${o.allvar ? ` (${lsEsc(o.allvar)})` : ""}</li>`).join("\n")}\n</ul>`
    : `<p>Trafikverket rapporterar ingen pågående olycka på vägarna ${avNara ? "runt" : "genom"} ${n} i ${lk}.</p>`}
<h2>Hela ${lk}</h2>
<p>${lsEsc(lsSvar(lanLage, "länets", "i länet", now))} Mer på <a href="../../lan/${lan.slug}/">halka och väglag i ${lk}</a>.</p>
<p>Undrar du när vägen blir hal? Läs <a href="../../nar-blir-det-halt.html">när det blir halt på vägarna</a>.</p>
<p>Djur på vägen? Se <a href="../../vilt/${viltOrtAdress(ort)}/">viltolyckor i ${ort.kommun ? lsEsc(ort.kommun) : n}: karta och tider</a>.</p>
<h2>Vanliga frågor</h2>
${lsFragorHtml(lsFragor(ort.namn))}
<nav>${grannar ? `<h2>Fler orter i ${lk}</h2><p>${grannar}</p>` : ""}<h2>Stora vägar</h2><p>${lsVagLankar("../../")}</p></nav>`;
  // Sökträffens beskrivning: halkan, och vägbanan vid den kallaste stationen inom LS_NARA_KM när någon ligger under noll (6/11).
  const avDel = avsnitt.length
    ? lsHaltDel(halt.length, avsnitt.length, dl, `vägavsnitt ${varAv}`)
    : `inget väglag rapporterat inom ${LS_NARA_AVSNITT_KM} km från ${plats}`;
  // 1/1 2027 (DECISIONS #1208): appens mening direkt efter läget. Google visade 135 tecken av beskrivningen (mätt 1/1), så det som
  // står sist syns aldrig; källornas mening står kvar efter, för förhandsvisningar som visar mer.
  const beskrivning = `Kl. ${lsTid(now, false)}: ${avDel}${naraKalla.length ? `, vägbanan ${lsGrad(naraKalla[0].yta)} vid ${naraKalla[0].name}` : ""}. ${LS_APP_MENING} ${LS_SLUT}`;
  return lsSkal({
    titel: `Halka i ${rubrikNamn} idag: väglag och trafikläget just nu | Halkvakt`,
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
  // 1/1 2027 (Bengt och Axel, DECISIONS #1209): appens ruta står direkt under svaret, som på ortssidorna (#1202). Under kartan låg den
  // nedanför skärmkanten på en mobil, och den delade kartan från listan över länets stora vägar. Spårkoden lan-karta är kvar.
  const innehall = `<p class="dim">Uppdaterad ${lsTid(now)}</p>
<h1>Är det halt i ${lsEsc(lan.kort)} just nu?</h1>
<p class="svar">${lsEsc(lsSvar(l, "länets", "i länet", now))}</p>
${lsAppRuta("lan-karta")}
${lsVarnadRad(varn.filter((v) => v.lan.includes(lan.kod)), "i länet", "../../")}<p class="dim">Väglaget och trafikläget i ${lsEsc(lsSoknamn(lan.kort))} idag: halka, vägbanans temperatur och pågående olyckor enligt Trafikverket, uppdaterat var 30:e minut.</p>
${lsLanKarta(lan, l)}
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
