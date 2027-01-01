// The wildlife pages (kort #687; DECISIONS #1093, #1094). Every number, road and municipality below is made up: the council's
// counts per municipality never enter this repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { viltIdag } from "../publish/vilt-idag.ts";
import { byggViltsidor, glesa, iKommun, GRANNAR, kartsteg, takt, toppen, viltAdresser, FA, KORT_M, RUTNAT_MIN, TOPP } from "../publish/viltsidor.ts";
import { ORTER, lsSkal, ortAdress, viltOrtAdress } from "../publish/lanssidor.ts";
import { ARTER, type Aggregat, type Kommun, type Tal } from "../publish/vilt-aggregat.ts";
import type { Hotspot, Lank, P, Strackfil } from "../publish/vilt-strackor.ts";

const NB = " ";
const ruta = (k: string, n: string, x: number, y: number): Kommun =>
  ({ k, n, c: [x + 0.1, y + 0.1], p: [[[x, y], [x + 0.2, y], [x + 0.2, y + 0.2], [x, y + 0.2], [x, y]]] });
// Four municipalities in Stockholms län and one in Uppsala län. Södertälje is one of the site's own places (ORTER) and lies
// inside the first one's square.
const KOMMUNER = [ruta("0191", "Södertälje", 17.5, 59.1), ruta("0192", "Rådjursnäs", 18.0, 59.5), ruta("0193", "Dovhjortsö", 18.4, 59.5),
  ruta("0194", "Kronvik", 18.8, 59.5), ruta("0195", "Tomtuna", 19.2, 59.5), ruta("0391", "Grannby", 17.5, 59.6)];

/** Counts that add up: every square of the grid holds `bas`, and November at 16 holds `topp` more. */
function talAv(k: string, n: string, bas: number, topp: number, art: Partial<Record<(typeof ARTER)[number], number>>, ar: Record<string, number>): Tal & { k: string; n: string } {
  const rutnat = Array.from({ length: 12 }, (_, m) => Array.from({ length: 24 }, (_, h) => bas + (m === 10 && h === 16 ? topp : 0)));
  const per_manad = rutnat.map((r) => r.reduce((s, x) => s + x, 0));
  return { k, n, per_ar: ar, antal: per_manad.reduce((s, x) => s + x, 0), per_art: Object.fromEntries(ARTER.map((a) => [a, art[a] ?? 0])) as Tal["per_art"],
    per_manad, rutnat, hel_timme: 0 };
}

const STOR = () => talAv("0191", "Södertälje", 3, 136, { "rådjur": 760, vildsvin: 160, "älg": 50, dovhjort: 27, kronhjort: 3 },
  { 2019: 150, 2020: 160, 2021: 180, 2022: 190, 2023: 200, 2024: 210, 2025: 220, 2026: 170 });
// 150 accidents: twelve months of twelve and six more in November at 16.
const MELLAN = () => {
  const t = talAv("0192", "Rådjursnäs", 0, 6, { "rådjur": 100, "älg": 50 }, { 2021: 30, 2022: 30, 2023: 30, 2024: 30, 2025: 30 });
  for (let m = 0; m < 12; m++) { t.rutnat[m][7] += 12; t.per_manad[m] += 12; }
  t.antal = 150;
  return t;
};
const LITEN = () => {
  const t = talAv("0193", "Dovhjortsö", 0, 30, { dovhjort: 30 }, { 2021: 6, 2022: 6, 2023: 6, 2024: 6, 2025: 6 });
  return t;
};
const EN = () => talAv("0194", "Kronvik", 0, 1, { kronhjort: 1 }, { 2024: 1 });
const INGEN = () => talAv("0195", "Tomtuna", 0, 0, {}, { 2019: 4 });

const aggregat = (kommuner: (Tal & { k: string; n: string })[], sista = "2026-12-01"): Aggregat => ({
  schema: 1, kalla: "Nationella viltolycksrådet", sista_datum: sista, fonster: [2021, 2025], riket: kommuner[0], kommuner,
  placering: { yta: 0, reserv: 0, utan_kommun: 0, utan_koordinat: 0 }, kolumnen: { lika: 0, olika: 0 },
});

const lank = (k: string, frek: number, langd: number, g: P[]): Lank => ({ k, vag: "76", typ: "Landsväg", langd, n: 5, frek, g: [g] });
const hot = (k: string, id: number, n: number, vag: string, g: P[]): Hotspot =>
  ({ k, id, vag, typ: "Landsväg", langd: 4_200, n, n_hot: n, frek: 2.4, rang: { riket: id, lan: id }, arter: { "rådjur": n - 3, "älg": 2, vildsvin: 1 }, g: [g] });
// Six links in Södertälje, one in each step and one short with a high rate, and twelve hotspot rows: ten are shown.
const LANKAR: Lank[] = [
  lank("0191", 0.3, 4_000, [[17.52, 59.12], [17.56, 59.12]]), lank("0191", 0.8, 4_000, [[17.56, 59.12], [17.60, 59.13]]),
  lank("0191", 1.5, 4_000, [[17.60, 59.13], [17.64, 59.15]]), lank("0191", 2.5, 4_000, [[17.64, 59.15], [17.66, 59.19]]),
  lank("0191", 3.5, 4_000, [[17.66, 59.19], [17.68, 59.28]]), lank("0191", 9, 100, [[17.53, 59.25], [17.531, 59.25]]),
  lank("0192", 1.2, 4_000, [[18.05, 59.55], [18.1, 59.6]]),
];
const HOTSPOTS: Hotspot[] = [
  ...Array.from({ length: 12 }, (_, i) => hot("0191", i + 1, 10 * (i + 1), i === 11 ? "E 4" : i === 10 ? "Gamla vägen <x>" : "76", [[17.52 + i * 0.01, 59.12], [17.53 + i * 0.01, 59.14]])),
  hot("0391", 99, 999, "55", [[17.55, 59.65], [17.6, 59.7]]),
  hot("0192", 50, 40, "276", [[18.05, 59.55], [18.1, 59.6]]),
];
const strackor = (lankar = LANKAR, hotspots = HOTSPOTS): Strackfil => ({ schema: 1, kalla: "Trafikverkets viltolyckskartor", licens: "CC0", period: [2020, 2024], lankar, hotspots } as Strackfil);
const bygg = (kommuner = [STOR(), MELLAN(), LITEN(), EN(), INGEN()], sista?: string) => byggViltsidor({ aggregat: aggregat(kommuner, sista), strackor: strackor(), kommuner: KOMMUNER });
const antal = (s: string, del: string) => s.split(del).length - 1;

test("viltsidorna: adressen är kommunens namn som sajten skriver en ort, och länet läggs till där två kommuner annars delar adress", () => {
  const riktiga = (JSON.parse(readFileSync(new URL("../data/kommuner/kommuner.json", import.meta.url), "utf8")) as { kommuner: Kommun[] }).kommuner;
  const a = viltAdresser(riktiga);
  assert.equal(a.size, 290);
  assert.equal(new Set(a.values()).size, 290, "ingen adress två gånger");
  for (const s of a.values()) assert.match(s, /^[a-z]+(-[a-z]+)*$/);
  const kod = (n: string) => riktiga.find((k) => k.n === n)!.k;
  assert.equal(a.get(kod("Håbo")), "habo-uppsala");
  assert.equal(a.get(kod("Habo")), "habo-jonkoping");
  assert.equal(a.get(kod("Norrtälje")), "norrtalje");
  assert.equal(a.get(kod("Upplands Väsby")), "upplands-vasby");
});

test("viltsidorna: takten sägs i den kortaste tid där minst två olyckor sker", () => {
  assert.equal(takt(5_500, 5), "ungefär tre om dygnet");
  assert.equal(takt(50_000, 5), "ungefär 27 om dygnet");
  assert.equal(takt(1_000, 5), "ungefär fyra i veckan");
  assert.equal(takt(120, 5), "ungefär två i månaden");
  assert.equal(takt(30, 5), "ungefär sex om året");
  assert.equal(takt(5, 5), null, "en om året sägs inte som en takt");
});

test("viltsidorna: kartans steg är Trafikverkets trappa, och en kort länk färgas aldrig", () => {
  assert.deepEqual([0.3, 0.5, 0.51, 1, 1.5, 2.5, 3, 3.01].map((frek) => kartsteg({ langd: 1_000, frek })), [0, 0, 1, 1, 2, 3, 3, 4]);
  assert.equal(kartsteg({ langd: KORT_M - 1, frek: 9 }), 0);
  assert.equal(kartsteg({ langd: KORT_M, frek: 9 }), 4);
});

test("viltsidorna: en kommun med många olyckor får svaret, kartan, de tio sträckorna, rutnätet, djuren och åren", () => {
  const { sidor, utan } = bygg();
  assert.deepEqual(Object.keys(sidor).sort(), ["vilt/dovhjortso/index.html", "vilt/index.html", "vilt/kronvik/index.html", "vilt/olycka/index.html", "vilt/radjursnas/index.html", "vilt/sodertalje/index.html"]);
  assert.deepEqual(utan, ["0195"], "kommunen utan olyckor i fönstret får ingen sida");
  const s = sidor["vilt/sodertalje/index.html"];
  assert.ok(s.includes('<link rel="canonical" href="https://halkvakt.se/vilt/sodertalje/">'));
  assert.ok(s.includes("<h1>Viltolyckor i Södertälje</h1>") && s.includes("kommun i Stockholms län"));
  assert.ok(s.includes(`I Södertälje anmäldes 1${NB}000 viltolyckor på väg åren 2021–2025, ungefär fyra i veckan.`), "svaret");
  assert.ok(s.includes(`76${NB}% gällde rådjur, och 35${NB}% skedde i oktober–december. 2025 anmäldes 220, fler än året före (210).`), "andelarna");

  // The map: one path per step, the short link in the lowest, and the site's own place name.
  for (const steg of [0, 1, 2, 3, 4]) assert.equal(antal(s, `class="v v${steg}"`), 1, `steg ${steg}`);
  const v0 = /class="v v0" d="([^"]+)"/.exec(s)![1];
  assert.equal(antal(v0, "M"), 2, "den korta länken med hög frekvens ritas i lägsta steget");
  assert.ok(s.includes('class="ort stad"') && s.includes(">Södertälje</text>"));
  assert.ok(s.includes("över 3 olyckor per km och år") && s.includes("högst 0,5") && s.includes("2–3"));

  // The stretches: the ten rows with most accidents, the largest first, and nothing from another municipality.
  assert.equal(antal(s, "<tr data-nr="), TOPP);
  assert.equal(antal(s, '<g class="nr"'), TOPP);
  assert.equal(antal(s, 'class="hs"'), TOPP);
  assert.ok(s.includes("<h2>Vägsträckorna i Södertälje med flest viltolyckor</h2>\n<p>Flest olyckor har skett på en sträcka av E4: 120 olyckor på 4,2 km. Därefter kommer Gamla vägen &lt;x&gt; och väg 76.</p>"), "sträckorna i ord");
  assert.ok(s.includes("<title>Viltolyckor i Södertälje: karta, vägar och tider | Halkvakt</title>") && s.includes("<h2>Karta över viltolyckor i Södertälje</h2>"));
  assert.match(s, /<tr data-nr="1" tabindex="0"><td><span class="nrtag">1<\/span><\/td><td>E4<\/td><td>4,2 km<\/td><td>120<\/td><td>2,4<\/td><td class="v-text">rådjur 117, älg 2, vildsvin 1<\/td>/);
  assert.ok(s.includes("<td>Gamla vägen &lt;x&gt;</td>") && !s.includes("<x>"), "Trafikverkets text escapas");
  assert.ok(s.includes("Sträcka 3, väg 76: 100 olyckor 2020–2024 på 4,2 km"));
  assert.ok(!s.includes("<td>999</td>") && !s.includes("<td>20</td>"), "grannkommunens sträcka och de två minsta är inte med");

  // When: the grid, and the month and hour with most.
  assert.equal(antal(s, 'class="rutnat"'), 1);
  assert.equal(antal(s.slice(s.indexOf('<svg class="rutnat"')).split("</svg>")[0], "<rect "), 288);
  assert.ok(s.includes(`I Södertälje sker flest i november, och då är det vanligast kl.${NB}16–17.`));
  assert.ok(s.includes(`data-tip="November kl.${NB}16–17: 139 olyckor 2021–2025"`) && s.includes('style="--v:1.000"'));
  assert.ok(s.includes("<span>139 olyckor</span>"));

  // The animals, most first, and a share under one per cent in words.
  const djur = [...s.matchAll(/<div class="rad" data-tip="([^:]+):/g)].map((m) => m[1]);
  assert.deepEqual(djur, ["Rådjur", "Vildsvin", "Älg", "Dovhjort", "Kronhjort"]);
  assert.ok(s.includes("<b>3</b><em>under 1 %</em>") && s.includes("<b>760</b><em>76 %</em>"));

  // Year by year: every full year in the data, and not the year the data end in.
  assert.ok(s.includes('data-tip="2019: 150 olyckor"') && s.includes('data-tip="2025: 220 olyckor"') && !s.includes("2026: "));
  assert.equal(antal(s.slice(s.indexOf("<details><summary>Visa talen som tabell")).split("</details>")[0], "<tr><td>"), 7);
  assert.ok(s.includes("Uppgifterna börjar 2019."));
});

test("viltsidorna: källan, datumet, appens ruta och sidans egna data står som de ska", () => {
  const s = bygg().sidor["vilt/sodertalje/index.html"];
  assert.ok(s.includes('Uppgifterna om olyckorna har hämtats från Nationella viltolycksrådet, <a href="https://www.viltolycka.se">www.viltolycka.se</a>.'));
  assert.ok(s.includes('<p class="kallor">Halkvakt är ett stöd, inte en garanti. Uppgifterna om olyckorna har hämtats från Nationella viltolycksrådet, www.viltolycka.se. Sträckorna: Trafikverkets viltolyckskartor 2020–2024 (CC0).'));
  assert.ok(s.includes("Uppgifterna är hämtade till och med 1 december 2026.</li>"), "fönstret är komplett: ingen reservation");
  assert.ok(s.includes("inte hur stor risken är för den som kör. Risken i mörker är räknad för sig, för hela landet") && s.includes("Många olyckor behöver inte betyda att vägen är farligare än andra."));
  assert.ok(s.includes("Hör varningen innan du är framme") && s.includes("djur som Trafikverket har rapporterat på vägen"));
  assert.ok(s.includes("?ct=vilt\"") && s.includes("?ct=vilt-sida\""), "egna spårkoder");
  // The page's structured data name the council and the wildlife maps, not the road conditions.
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(s)![1]);
  assert.deepEqual(ld.isBasedOn.map((d: { name: string }) => d.name), ["Nationella viltolycksrådets uppgifter om viltolyckor", "Trafikverkets viltolyckskartor 2020–2024"]);
  assert.ok(!s.includes("vägväderstationer"));
  assert.equal(ld.url, "https://halkvakt.se/vilt/sodertalje/");
  assert.ok(ld.description.endsWith("Se kartan, sträckorna med flest olyckor, dagens timmar och vilka djur det gäller."));
  // The source stands where the numbers begin too, with the day they reach (Bengt 21/12).
  assert.ok(s.includes('<p class="kalla">Källa: <a href="https://www.viltolycka.se">Nationella viltolycksrådet</a>, viltolycka.se. Uppgifterna når till och med <span class="kalla-till">1 december 2026</span>.</p>'));
  assert.ok(!/—|!</.test(s.slice(s.indexOf("<h1>"), s.indexOf('<div id="tip"'))), "inga långa tankstreck och inga utropstecken i sidans text");

  // Reports can arrive two months late: before 1 March the end of the window is said to be incomplete.
  const tidig = bygg(undefined, "2026-02-28").sidor["vilt/sodertalje/index.html"];
  assert.ok(tidig.includes("till och med 28 februari 2026. En anmälan kan komma in upp till två månader efter olyckan, så talen för slutet av 2025 kan öka."));
  assert.ok(!bygg(undefined, "2026-03-01").sidor["vilt/sodertalje/index.html"].includes("kan öka"));
});

test("viltsidorna: filen bakom Hämta talen bär det sidan visar, med källan", () => {
  const csvAv = (s: string) => decodeURIComponent(/href="data:text\/csv;charset=utf-8,([^"]+)"/.exec(s)![1]);
  const { sidor } = bygg();
  const stor = csvAv(sidor["vilt/sodertalje/index.html"]);
  assert.ok(stor.startsWith("﻿Viltolyckor i Södertälje\r\nUppgifterna om olyckorna har hämtats från Nationella viltolycksrådet, www.viltolycka.se\r\nTill och med 2026-12-01\r\n"));
  assert.ok(stor.includes("\r\n2019;150\r\n") && !stor.includes("2026;"));
  assert.ok(stor.includes("\r\nrådjur;760\r\n") && stor.includes("\r\nkronhjort;3\r\n"));
  const november = stor.split("\r\n").find((r) => r.startsWith("november;"))!.split(";");
  assert.equal(november.length, 25);
  assert.equal(november[17], "139");
  assert.ok(stor.includes("\r\n1;E 4;4,2;120;2,40\r\n"), "sträckorna som i tabellen");
  assert.ok(sidor["vilt/sodertalje/index.html"].includes('download="viltolyckor-sodertalje-2021-2025.csv"'));
  const mellan = csvAv(sidor["vilt/radjursnas/index.html"]);
  assert.ok(mellan.includes("Olyckor per månad 2021–2025\r\nMånad;Olyckor\r\njanuari;12\r\n") && mellan.includes("\r\n07;144\r\n") && !mellan.includes("månad och timme"));
  const liten = csvAv(sidor["vilt/dovhjortso/index.html"]);
  assert.ok(!liten.includes("per månad") && !liten.includes("per timme") && !liten.includes("Sträckorna"));
});

test("viltsidorna: få olyckor ger inget rutnät, och mycket få varken månader, timmar eller andelar", () => {
  assert.ok(MELLAN().antal >= FA && MELLAN().antal < RUTNAT_MIN && LITEN().antal < FA);
  const { sidor } = bygg();
  const mellan = sidor["vilt/radjursnas/index.html"];
  assert.ok(!mellan.includes('class="rutnat"') && mellan.includes("När sker flest viltolyckor i Rådjursnäs?"));
  assert.equal(antal(mellan, '<svg class="staplar"'), 3, "månaderna, timmarna och åren");
  assert.ok(mellan.includes(`I Rådjursnäs sker flest i november, och över hela året är det vanligast kl.${NB}7–8.`));
  assert.ok(mellan.includes(`data-tip="November: 18 olyckor 2021–2025"`) && mellan.includes(`data-tip="Kl.${NB}7–8: 144 olyckor 2021–2025"`));
  assert.ok(mellan.includes("åren 2021–2025, ungefär tre i månaden.") && mellan.includes(`67${NB}% gällde rådjur`));
  // One stretch: no ten, and the sentence under the map says one.
  assert.ok(mellan.includes("<h2>Vägsträckorna i Rådjursnäs med flest viltolyckor</h2>") && mellan.includes("på en sträcka av väg 276: 40 olyckor på 4,2 km.</p>") && mellan.includes("Siffran 1 är sträckan med flest olyckor."));

  const liten = sidor["vilt/dovhjortso/index.html"];
  assert.ok(liten.includes("I Dovhjortsö anmäldes 30 viltolyckor på väg åren 2021–2025, ungefär sex om året.</p>"));
  assert.ok(!liten.includes("När sker flest viltolyckor") && !liten.includes("% gällde") && !liten.includes("<svg class=\"rutnat\""));
  assert.ok(liten.includes("<b>30</b><em>100 %</em>") && liten.includes("<b>0</b><em>0 %</em>"));
  // No road link in the municipality: no map, no stretches, and neither the footer nor the description promises them.
  assert.ok(!liten.includes("Karta över viltolyckor") && !liten.includes("viltolyckskartor") && !liten.includes('class="karta"'));
  assert.ok(liten.includes('content="30 viltolyckor på väg anmäldes i Dovhjortsö 2021–2025. Se dagens timmar och vilka djur det gäller."'));

  const en = sidor["vilt/kronvik/index.html"];
  assert.ok(en.includes("I Kronvik anmäldes en viltolycka på väg åren 2021–2025.</p>") && en.includes("Kronhjort: 1 olycka 2021–2025"));
});

test("viltsidorna: tal som inte går ihop, eller en kommun som saknas i kommunfilen, stoppar bygget", () => {
  const fel = STOR();
  fel.per_manad[3] += 1;
  assert.throws(() => bygg([fel]), /kommunen 0191: talen i aggregatet går inte ihop/);
  const art = STOR();
  art.per_art["älg"] -= 1;
  assert.throws(() => bygg([art]), /går inte ihop/);
  const ar = STOR();
  ar.per_ar[2023] += 1;
  assert.throws(() => bygg([ar]), /går inte ihop/);
  // A half accident moved between two squares: every sum still fits, and only the check of whole numbers sees it.
  const ruta = STOR();
  ruta.rutnat[0][0] += 0.5;
  ruta.rutnat[0][1] -= 0.5;
  assert.throws(() => bygg([ruta]), /går inte ihop/);
  // One accident more in the total, the species and the years, but in no month: only the months disagree.
  const manad = STOR();
  manad.antal += 1;
  manad.per_art["rådjur"] += 1;
  manad.per_ar[2025] += 1;
  assert.throws(() => bygg([manad]), /går inte ihop/);
  assert.throws(() => bygg([{ ...STOR(), k: "0999" }]), /kommunen 0999, som inte finns i kommunfilen/);
  assert.throws(() => byggViltsidor({ aggregat: { ...aggregat([STOR()]), schema: 2 as 1 }, strackor: strackor(), kommuner: KOMMUNER }), /okänt schema/);
});

test("viltsidorna: sträckorna väljs på ett ställe, flest olyckor först", () => {
  const t = toppen(HOTSPOTS.filter((h) => h.k === "0191"));
  assert.deepEqual(t.map((h) => h.n), [120, 110, 100, 90, 80, 70, 60, 50, 40, 30]);
});

const ldAv = (s: string) => JSON.parse(s.split('<script type="application/ld+json">')[1].split("</script>")[0]);
const textAv = (s: string) => s.slice(s.indexOf("<h1>"), s.includes('<div id="tip"') ? s.indexOf('<div id="tip"') : s.indexOf("</main>"));

test("viltsidorna: sidan för hela landet bär svaret, månadens timmar, vägen till varje kommun och råden", () => {
  // The fixture's country is the first municipality's counts: 1 000 accidents, 208 of them in November.
  const s = bygg().sidor["vilt/index.html"];
  assert.ok(s.includes('<link rel="canonical" href="https://halkvakt.se/vilt/">') && s.includes("<h1>Viltolyckor i Sverige</h1>"));
  assert.ok(s.includes(`I Sverige anmäls omkring 200 viltolyckor på väg om året, ungefär fyra i veckan.`));
  assert.ok(s.includes(`76${NB}% gällde rådjur. Flest sker på hösten, och de är vanligast i gryningen och skymningen.`));

  // This month: twelve sentences, all hidden until the visitor's own calendar picks one. No sentence says a week or a day.
  assert.ok(s.includes('<section id="nu" hidden><h2>Den här månaden</h2>') && s.includes('id="nu-staplar"'));
  assert.equal(antal(s, '<p data-m="'), 12);
  assert.equal(antal(s, '" hidden>I '), 12);
  assert.ok(s.includes(`<p data-m="10" data-namn="November" hidden>I november sker flest viltolyckor kl.${NB}16–17 och kl.${NB}0–1. November har 21 % av årets olyckor.</p>`));
  assert.ok(s.includes("timeZone:'Europe/Stockholm',month:'numeric'"), "månaden är Sveriges, inte besökarens klocka");

  // The country's map: a square per municipality, a link only where there is a page, and the step after the number of accidents.
  const kartan = s.slice(s.indexOf('<svg class="rikskarta"')).split("</svg>")[0];
  assert.deepEqual([antal(kartan, "<path "), antal(kartan, "<a href=")], [KOMMUNER.length, 4]);
  assert.ok(kartan.includes(`<a href="sodertalje/" tabindex="-1" data-tip="Södertälje: 1${NB}000 olyckor 2021–2025"><path class="k2"`) && kartan.includes('data-tip="Kronvik: 1 olycka 2021–2025"><path class="k0"'));
  // The two questions people search for, each answered in the first line under its heading.
  assert.ok(s.includes("<h2>Hur många viltolyckor sker varje år?</h2>\n<p>I Sverige anmäls omkring 200 viltolyckor på väg om året. Det är snittet för 2021–2025, då de var 1 000 tillsammans. 2025 var de 220, det högsta antalet sedan 2019."));
  assert.ok(s.includes(`<h2>När sker flest viltolyckor?</h2>\n<p>Flest viltolyckor sker på hösten (september–november), 35${NB}% av årets, och minst på sommaren (juni–augusti), 22${NB}%.</p>`));

  // This year so far beside the last full year, with the source and the day the numbers reach.
  const aret = s.slice(s.indexOf('<section class="aret"')).split("</section>")[0];
  assert.ok(aret.includes("<span>Hittills 2026</span><b>170</b>") && aret.includes("<span>Hela 2025</span><b>220</b>"));
  assert.ok(aret.includes('från Nationella viltolycksrådet, till och med <span class="aret-till">1 december 2026</span>.') && aret.includes("växer i efterhand"));
  const helt = bygg(undefined, "2026-12-31").sidor["vilt/index.html"];
  assert.ok(helt.includes("<span>Hela 2026</span><b>170</b>") && !helt.includes("<span>Hittills"), "ett helt år heter inte hittills");

  // The grid of the whole country, the animals and the years.
  assert.equal(antal(s, 'class="rutnat"'), 1);
  assert.ok(s.includes(`I landet sker flest i november, och då är det vanligast kl.${NB}16–17.`));
  assert.ok(s.includes("<b>760</b><em>76 %</em>") && s.includes("Anmälda viltolyckor på väg per år i Sverige. Uppgifterna börjar 2019."));

  // Every municipality with a page, under its county and in the order of the alphabet, and none without accidents.
  assert.ok(s.includes('<li><b>Stockholms län</b> · <a href="dovhjortso/">Dovhjortsö</a> · <a href="kronvik/">Kronvik</a> · <a href="radjursnas/">Rådjursnäs</a> · <a href="sodertalje/">Södertälje</a></li>'));
  const lista = s.slice(s.indexOf('<ul class="hv-lankar" id="vkommuner">')).split("</ul>")[0];
  assert.ok(!s.includes("Tomtuna") && !lista.includes("Uppsala län") && antal(lista, "<li>") === 1, "ingen kommun utan sida och inget län utan kommun");
  assert.ok(s.includes('id="vsok"') && s.includes('id="vtraff" hidden'));
  // The list to choose from holds the same municipalities as the links, under their counties.
  const val = s.slice(s.indexOf('<select id="vvalj">')).split("</select>")[0];
  assert.deepEqual([...val.matchAll(/<option value="([a-z-]*)">/g)].map((m) => m[1]), ["", "dovhjortso", "kronvik", "radjursnas", "sodertalje"]);
  assert.equal(antal(val, "<optgroup "), 1);
  const tabell = s.slice(s.indexOf("<h2>Kommunerna med flest olyckor 2021–2025</h2>")).split("</table>")[0];
  assert.ok(tabell.includes(`<tbody><tr><td><a href="sodertalje/">Södertälje</a></td><td>Stockholms län</td><td>1${NB}000</td></tr><tr><td><a href="radjursnas/">Rådjursnäs</a></td>`));
  assert.ok(s.includes("Flest olyckor betyder inte störst risk."));

  // The advice in short, the source, the app's box and the page's own data.
  assert.ok(s.includes('<a href="olycka/">Så gör du vid en viltolycka, steg för steg</a>') && s.includes("Varna andra trafikanter, ring 112 och märk ut platsen."));
  assert.ok(s.includes('Uppgifterna om olyckorna har hämtats från Nationella viltolycksrådet, <a href="https://www.viltolycka.se">www.viltolycka.se</a>.'));
  assert.ok(s.includes("Uppgifterna är hämtade till och med 1 december 2026.</li>") && s.includes("Det säger inte hur stor risken är för den som kör"));
  assert.ok(s.includes("Hör varningen innan du är framme") && s.includes('?ct=vilt"') && s.includes('<h2 id="undvik">Så undviker du en viltolycka</h2>'));
  assert.deepEqual(ldAv(s).isBasedOn.map((d: { name: string }) => d.name), ["Nationella viltolycksrådets uppgifter om viltolyckor"]);
  assert.ok(!s.includes("vägväderstationer") && !s.includes("viltolyckskartor") && !s.includes('class="karta"'), "ingen karta och inget om väglaget");
  assert.ok(!/—|!</.test(textAv(s)), "inga långa tankstreck och inga utropstecken");
});

test("viltsidorna: landets tal ska också gå ihop", () => {
  const fel = STOR();
  fel.per_manad[3] += 1;
  assert.throws(() => byggViltsidor({ aggregat: { ...aggregat([STOR()]), riket: fel }, strackor: strackor(), kommuner: KOMMUNER }), /hela landet: talen i aggregatet går inte ihop/);
});

test("viltsidorna: rådsidan säger vad föraren ska göra, vilka djur som måste anmälas och var det står", () => {
  const s = bygg().sidor["vilt/olycka/index.html"];
  assert.ok(s.includes('<link rel="canonical" href="https://halkvakt.se/vilt/olycka/">') && s.includes("<h1>Har du kört på ett vilt djur?</h1>"));
  assert.ok(s.includes('<p class="svar">Varna andra trafikanter, ring 112 och märk ut platsen.'));
  assert.equal(antal(s.slice(s.indexOf('<ol class="steg">')).split("</ol>")[0], "<li>"), 6);
  assert.ok(s.includes("<b>Varna andra.</b> Ställ ut varningstriangeln") && s.includes("<b>Ring 112 och anmäl olyckan.</b>") && s.includes("<b>Märk ut platsen.</b>"));
  // The twelve animals of the hunting ordinance, as the council's page lists them.
  const lag = s.slice(s.indexOf("Enligt 40 § jaktförordningen")).split("</p>")[0];
  for (const djur of ["björn", "varg", "järv", "lodjur", "älg", "kronhjort", "dovhjort", "rådjur", "utter", "vildsvin", "mufflonfår", "örn"]) assert.ok(lag.includes(djur), djur);
  assert.ok(lag.includes("Det gäller också när djuret inte ser skadat ut.") && lag.includes("böter"));
  assert.ok(s.includes("ungefär 100 meter från olycksplatsen") && s.includes("Remsan är gratis"));
  // The source, the day it was read and that the text is ours.
  assert.ok(s.includes('Källa: Nationella viltolycksrådet, <a href="https://www.viltolycka.se/information/krock/">Så här gör du om du kolliderar med vilt</a> och\n<a href="https://www.viltolycka.se/information/hamta-markeringsremsor/">Skaffa viltolycksremsor</a>, lästa 14 december 2026.'));
  assert.ok(s.includes("Texten här är Halkvakts sammanfattning. Vid en olycka gäller det polisen säger."));
  assert.ok(s.includes('<a href="../">Viltolyckor</a> · om det händer'));
  assert.equal(ldAv(s).isBasedOn[0].url, "https://www.viltolycka.se/information/krock/");
  assert.ok(!s.includes("anmäldes") && !s.includes("vägväderstationer") && !s.includes('id="tip"'), "inga tal, inget väglag och inget skript för figurer");
  assert.ok(!/—|!</.test(textAv(s)), "inga långa tankstreck och inga utropstecken");
});

test("viltsidorna: raden Vilt står i menyn på alla sidor och markeras på viltsidorna, och kommunsidan länkar uppåt och till råden", () => {
  const { sidor } = bygg();
  assert.ok(sidor["vilt/index.html"].includes('<a href="../vilt/" aria-current="page">Vilt</a>'));
  for (const vag of ["vilt/olycka/index.html", "vilt/sodertalje/index.html"]) assert.ok(sidor[vag].includes('<a href="../../vilt/" aria-current="page">Vilt</a>'), vag);
  const annan = (aktiv?: "lanen") => lsSkal({ titel: "t", beskrivning: "b", adress: "https://halkvakt.se/x/", rot: "../", innehall: "<h1>x</h1>", ct: "lan", aktiv });
  for (const s of [annan(), annan("lanen")]) assert.ok(s.includes('<a href="../vilt/">Vilt</a>') && s.indexOf(">Vägar</a>") < s.indexOf(">Vilt</a>"));

  const s = sidor["vilt/sodertalje/index.html"];
  assert.ok(s.includes('<p class="etikett"><a href="../">Viltolyckor</a> · kommun i Stockholms län</p>'));
  assert.ok(s.includes('<a href="../olycka/">Så gör du vid en viltolycka, steg för steg</a>'));
  assert.ok(s.includes("så de går inte att jämföra med kommunens antal"));
});

test("viltsidorna: en andel sägs aldrig som 100 % om den inte är alla", () => {
  const ar = { 2021: 180, 2022: 190, 2023: 200, 2024: 210, 2025: 220 };
  const nastan = bygg([talAv("0191", "Södertälje", 3, 136, { "rådjur": 999, "älg": 1 }, ar)]).sidor["vilt/sodertalje/index.html"];
  assert.ok(nastan.includes(`Nästan alla gällde rådjur, och 35${NB}% skedde i oktober–december.`) && !nastan.includes(`100${NB}% gällde`));
  assert.ok(nastan.includes("<b>999</b><em>över 99 %</em>") && nastan.includes("<b>1</b><em>under 1 %</em>"));
  const alla = bygg([talAv("0191", "Södertälje", 3, 136, { "rådjur": 1_000 }, ar)]).sidor["vilt/sodertalje/index.html"];
  assert.ok(alla.includes("Alla gällde rådjur, och") && alla.includes("<b>1 000</b><em>100 %</em>".replace(" 000", `${NB}000`)));
});

test("viltsidorna: dagens ruta visar kommunens egna timmar från hundra olyckor i månaden och annars länets, och säger vilket", () => {
  const { sidor } = bygg();
  const D = (slug: string) => JSON.parse(/window\.HV_VILT=(\{.*?\});\n/.exec(sidor[`vilt/${slug}/index.html`])![1]) as { lat: number; lon: number; M: number[][]; E: number[]; lan: string; ar: string };
  // 72 accidents in every month but November, which has 208: only November is the municipality's own.
  const stor = D("sodertalje");
  assert.deepEqual(stor.E, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
  assert.deepEqual(stor.M[10], STOR().rutnat[10]);
  const alla = [STOR(), MELLAN(), LITEN(), EN(), INGEN()];
  assert.deepEqual(stor.M[0], Array.from({ length: 24 }, (_, h) => alla.reduce((s, k) => s + k.rutnat[0][h], 0)), "januari är länets summa");
  assert.deepEqual([stor.lan, stor.ar, stor.lat, stor.lon], ["Stockholms län", "2021–2025", 59.2, 17.6]);
  assert.deepEqual(D("dovhjortso").E, Array(12).fill(0));
  assert.deepEqual(D("dovhjortso").M, D("kronvik").M, "två små kommuner i samma län visar samma timmar");
  // Without the script the page shows the general sentence and no empty clock times.
  const s = sidor["vilt/sodertalje/index.html"];
  assert.ok(s.includes('<div class="idag-rutor" id="idag-rutor" hidden>') && s.includes('<div id="idag-fig" hidden>'));
  assert.ok(s.includes("Viltolyckor sker oftast runt soluppgången och de första timmarna efter solnedgången."));
  assert.ok(s.indexOf("anmäldes 1") < s.indexOf('class="idag"') && s.indexOf('id="idag-staplar"') < s.indexOf("getElementById('tip')"), "svaret först, och staplarna före skriptet som ger dem sin ruta");
  assert.ok(!sidor["vilt/index.html"].includes("HV_VILT") && !/provsid/i.test(Object.values(sidor).join("")));
});

test("viltsidorna: risken i mörker står under dagens timmar på varje kommunsida, och raden om hur vi räknat säger emot den ingenstans", () => {
  const { sidor } = bygg(), kommunsidor = Object.entries(sidor).filter(([, s]) => s.includes("HV_VILT"));
  assert.ok(kommunsidor.length > 1);
  for (const [vag, s] of kommunsidor) {
    assert.equal(antal(s, "ungefär sju gånger så hög som i dagsljus,"), 1, vag);
    // Under the share, or "de här timmarna" would seem to mean the dark ones, and above the bars.
    assert.ok(s.indexOf('id="idag-andel"') < s.indexOf('class="idag-morker"') && s.indexOf('class="idag-morker"') < s.indexOf('id="idag-staplar"'), vag);
    assert.ok(!s.includes("trafikmängden inte är inräknad") && !s.includes("kl. 22–06") && s.includes("Med mörker menas här att solen är nere. Då blir risken 6,9 gånger så hög som när solen är uppe"), vag);
  }
  // The country's page gives no risk per car, so its line stays as it was.
  assert.ok(sidor["vilt/index.html"].includes("trafikmängden inte är inräknad") && !sidor["vilt/index.html"].includes("sju gånger"));
});

test("viltsidorna: dagens tidsfönster följer solen, i svensk tid, över midnatt och där solen inte går upp", () => {
  const M = Array.from({ length: 12 }, () => Array.from({ length: 24 }, (_, h) => (h === 8 ? 30 : h === 16 ? 50 : h === 17 ? 20 : 0)));
  // Norrtälje, 21 December at 17.20: sunrise 08.45 and sunset 14.40.
  const vinter = viltIdag(M, 59.8, 18.6, Date.UTC(2026, 11, 21, 16, 20));
  assert.deepEqual(vinter.fonster, { morgon: "07.45–09.15", kvall: "14.40–18.40" });
  assert.deepEqual([vinter.nuMorgon, vinter.nuKvall, vinter.andel], [false, true, 100]);
  assert.deepEqual(vinter.inne.flatMap((x, h) => (x ? [h] : [])), [8, 15, 16, 17, 18]);
  // Midsummer: the evening's window runs past midnight, and at 00.30 it is yesterday's that is open.
  const natt = viltIdag(M, 59.8, 18.6, Date.UTC(2026, 5, 20, 22, 30));
  assert.match(natt.fonster!.kvall, /^22\.\d\d–02\.\d\d$/);
  assert.deepEqual([natt.manad, natt.nuKvall], [6, true]);
  // The change to summer time moves the clock an hour in one night.
  const fore = viltIdag(M, 59.8, 18.6, Date.UTC(2026, 2, 28, 12)).fonster!.morgon, efter = viltIdag(M, 59.8, 18.6, Date.UTC(2026, 2, 29, 12)).fonster!.morgon;
  assert.equal(Number(efter.slice(0, 2)) - Number(fore.slice(0, 2)), 1);
  // Kiruna at the winter solstice: no sunrise, so the month's two hours stand in for the windows.
  const kiruna = viltIdag(M, 67.9, 20.2, Date.UTC(2026, 11, 21, 12));
  assert.deepEqual([kiruna.fonster, kiruna.andel, kiruna.toppar], [null, null, [8, 16]]);
  assert.equal(viltIdag(M.map((r) => r.map(() => 0)), 59.8, 18.6, Date.UTC(2026, 11, 21)).andel, null, "inga olyckor ger ingen andel");
});

test("viltsidorna: statistiken är hopfälld i ordning, kartan och råden står öppet, och utskriften öppnar allt", () => {
  const { sidor } = bygg();
  const rubriker = (s: string) => [...s.matchAll(/<details class="vik"><summary><h2>(.*?)<\/h2>/g)].map((m) => m[1]);
  const s = sidor["vilt/sodertalje/index.html"];
  assert.deepEqual(rubriker(s), ["När sker flest viltolyckor i Södertälje?", "Vilka djur gäller det i Södertälje?", "Viltolyckor i Södertälje år för år", "Skriv ut eller hämta talen", "Så har vi räknat"]);
  assert.deepEqual(rubriker(sidor["vilt/index.html"]), ["Så har vi räknat"]);
  assert.deepEqual(rubriker(sidor["vilt/dovhjortso/index.html"]), ["Vilka djur gäller det i Dovhjortsö?", "Viltolyckor i Dovhjortsö år för år", "Skriv ut eller hämta talen", "Så har vi räknat"], "utan månader och timmar ingen tom rad");
  assert.ok(s.indexOf('class="karta"') < s.indexOf('class="vikgrupp"') && s.indexOf("Om du kör på ett djur") < s.indexOf('class="vikgrupp"'));
  assert.equal(antal(s, "När sker olyckorna?"), 0, "avsnittets gamla rubrik står inte kvar i det hopfällda");
  assert.ok(s.includes("addEventListener('beforeprint'"));
});

test("viltsidorna: djuren på vägen visas bara ur en färsk fil, aldrig som ett stillastående tal", async () => {
  const s = bygg().sidor["vilt/sodertalje/index.html"];
  assert.ok(s.includes('<div class="rutan" id="djurnu" hidden>') && s.includes("fetch('/data/djur.json'"));
  const kod = /<script>(\(function\(\)\{if\(!window\.fetch\).*?)<\/script>/s.exec(s)![1];
  const visar = async (svar: unknown, ok = true) => {
    const el: Record<string, { hidden?: boolean; textContent?: string }> = { "djurnu": { hidden: true }, "djurnu-n": {}, "djurnu-t": {}, "djurnu-nar": {} };
    const hamta = () => Promise.resolve({ ok, json: () => Promise.resolve(svar) });
    new Function("window", "fetch", "document", kod)({ fetch: hamta }, hamta, { getElementById: (id: string) => el[id] });
    await new Promise((r) => setTimeout(r, 5));
    return el.djurnu.hidden ? null : `${el["djurnu-n"].textContent} ${el["djurnu-t"].textContent}`;
  };
  const for_ = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  assert.equal(await visar({ tid: for_(5), antal: 14 }), "14 rapporter");
  assert.equal(await visar({ tid: for_(5), antal: 1 }), "1 rapport");
  assert.equal(await visar({ tid: for_(61), antal: 14 }), null, "äldre än en timme");
  assert.equal(await visar({ tid: for_(5), antal: 0 }), null);
  assert.equal(await visar({ antal: 14 }), null, "utan tid");
  assert.equal(await visar({}, false), null, "filen saknas");
});

test("viltsidorna: kartans linjer glesas utan att lämna vägen", () => {
  const linje: P[] = Array.from({ length: 400 }, (_, i) => [i, 40 * Math.sin(i / 25) + 0.1 * Math.sin(i)]);
  const g = glesa(linje);
  assert.ok(g.length < 80, `${g.length} punkter kvar av 400`);
  assert.deepEqual([g[0], g[g.length - 1]], [linje[0], linje[399]]);
  // Every point left out lies within 0.4 of the line that is drawn.
  const avst = (p: P) => Math.min(...g.slice(1).map((b, i) => {
    const a = g[i], dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
  }));
  assert.ok(Math.max(...linje.map(avst)) <= 0.4 + 1e-9);
  const ring: P[] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
  assert.deepEqual(glesa(ring), ring, "en ring behåller sina hörn");
});

test("viltsidorna: veckans rutor hamnar där kartan ritar vägarna, och visas bara ur en färsk veckofil", async () => {
  const s = bygg().sidor["vilt/sodertalje/index.html"];
  const [, k, proj] = /<svg class="karta" viewBox="[^"]+" data-k="(\d+)" data-proj="([^"]+)"/.exec(s)!;
  assert.equal(k, "0191");
  const [a, b, c, d] = proj.split(" ").map(Number);
  // Stretch 1 is the one with most accidents, E 4 from 17.63, 59.12 (HOTSPOTS above): the projection must put it where the path does.
  const [x, y] = /class="hs" data-nr="1" d="M([\d.]+) ([\d.]+)/.exec(s)!.slice(1).map(Number);
  assert.ok(Math.abs(a * 17.63 + b - x) < 0.6 && Math.abs(c * 59.12 + d - y) < 0.6, `${a * 17.63 + b} ${c * 59.12 + d} mot ${x} ${y}`);
  assert.equal(antal(s, '<g class="vecka"></g>'), 1);
  assert.ok(s.includes('<p class="vecka-rad" id="vecka-rad" hidden></p>') && s.includes('class="vecka-forkl" hidden'));

  const kod = [...s.matchAll(/<script>(\(function\(\)\{var S=.*?)<\/script>/gs)][0][1];
  const visar = async (svar: unknown) => {
    const g = { innerHTML: "" }, rad = { hidden: true, textContent: "" }, forkl = [{ hidden: true }, { hidden: true }], dag = [{ textContent: "1 december 2026" }];
    const svg = { getAttribute: (n: string) => (n === "data-k" ? k : proj), querySelector: () => g };
    const hamta = () => Promise.resolve({ ok: svar !== null, json: () => Promise.resolve(svar) });
    new Function("window", "fetch", "document", kod)({ fetch: hamta }, hamta,
      { querySelector: () => svg, getElementById: () => rad, querySelectorAll: (q: string) => (q.includes("kalla-till") ? dag : forkl) });
    await new Promise((r) => setTimeout(r, 5));
    return { rad: rad.hidden ? null : rad.textContent, rutor: antal(g.innerHTML, "<rect"), fler: antal(g.innerHTML, 'class="fler"'), forkl: !forkl[0].hidden, dag: dag[0].textContent };
  };
  const fil = (dygn: number, kommuner: Record<string, unknown>) => ({ hamtad: new Date(Date.now() - dygn * 864e5).toISOString(),
    till: "2026-12-21", vecka: { fran: "2026-12-14", till: "2026-12-20" }, kommuner });
  // The source line's day follows a fresh file (Bengt 22/12): the day the data reach, not the week's last day.
  assert.deepEqual(await visar(fil(1, { "0191": { n: 3, r: [[876, 5912, 2], [877, 5913, 1]] } })),
    { rad: "Senaste veckan (14–20 december), hittills inrapporterade: 3 viltolyckor i kommunen.", rutor: 2, fler: 1, forkl: true, dag: "21 december 2026" });
  assert.equal((await visar(fil(1, { "0191": { n: 1, r: [[876, 5912, 1]] } }))).rad, "Senaste veckan (14–20 december), hittills inrapporterade: en viltolycka i kommunen.");
  assert.deepEqual(await visar(fil(1, {})), { rad: "Senaste veckan (14–20 december), hittills inrapporterade: ingen viltolycka i kommunen.", rutor: 0, fler: 0, forkl: false, dag: "21 december 2026" });
  const over = await visar({ ...fil(1, {}), vecka: { fran: "2026-12-26", till: "2027-01-01" } });
  assert.equal(over.rad, "Senaste veckan (26 december–1 januari), hittills inrapporterade: ingen viltolycka i kommunen.");
  assert.equal((await visar(fil(2.9, { "0191": { n: 3, r: [] } }))).rad?.slice(0, 15), "Senaste veckan ", "en missad natt visas");
  assert.deepEqual(await visar(fil(3.1, { "0191": { n: 3, r: [] } })).then((v) => [v.rad, v.dag]), [null, "1 december 2026"], "äldre än tre dygn");
  assert.deepEqual(await visar(null).then((v) => [v.rad, v.dag]), [null, "1 december 2026"], "filen saknas");
});

test("viltsidorna: landets år tas ur en färsk veckofil, annars står sidans egna tal kvar", async () => {
  const s = bygg().sidor["vilt/index.html"];
  const kod = [...s.matchAll(/<script>(\(function\(\)\{var T=.*?)<\/script>/gs)][0][1];
  const visar = async (svar: unknown) => {
    const ruta = () => ({ span: { textContent: "gammal" }, b: { textContent: "gammal" } });
    const T = [ruta(), ruta()], till = { textContent: "1 december 2026" }, kalla = { textContent: "1 december 2026" };
    const el = T.map((t) => ({ querySelector: (q: string) => (q === "span" ? t.span : t.b) }));
    const hamta = () => Promise.resolve({ ok: svar !== null, json: () => Promise.resolve(svar) });
    new Function("window", "fetch", "document", kod)({ fetch: hamta }, hamta, { querySelectorAll: (q: string) => (q.includes("kalla-till") ? [till, kalla] : el) });
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(kalla.textContent, till.textContent, "källraden och årets rad säger samma dag");
    return [T[0].span.textContent, T[0].b.textContent, T[1].span.textContent, T[1].b.textContent, till.textContent].join(" | ");
  };
  const hamtad = new Date(Date.now() - 864e5).toISOString();
  assert.equal(await visar({ hamtad, till: "2026-12-21", per_ar: { 2025: 69361, 2026: 70718 } }),
    `Hittills 2026 | 70${NB}718 | Hela 2025 | 69${NB}361 | 21 december 2026`);
  assert.equal(await visar({ hamtad, till: "2026-12-31", per_ar: { 2025: 69361, 2026: 72000 } }).then((t) => t.split(" | ")[0]), "Hela 2026");
  assert.equal(await visar({ hamtad: new Date(Date.now() - 20 * 864e5).toISOString(), till: "2026-12-21", per_ar: { 2025: 1, 2026: 2 } }),
    "gammal | gammal | gammal | gammal | 1 december 2026", "en gammal fil ändrar ingenting");
  assert.equal(await visar(null), "gammal | gammal | gammal | gammal | 1 december 2026");
});

test("viltsidorna: kommunsidan länkar till de närmaste kommunerna och ortens väglag, och orten till en viltsida som finns", () => {
  const { sidor } = bygg(), s = sidor["vilt/sodertalje/index.html"], nav = s.slice(s.indexOf("<nav><h2>Viltolyckor i kommuner nära Södertälje</h2>")).split("</nav>")[0];
  assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ["../radjursnas/", "../dovhjortso/", "../kronvik/", "../../ort/sodertalje/"], "närmast först, och ingen utan sida");
  assert.ok(GRANNAR === 12 && s.includes('"@type":"BreadcrumbList"') && sidor["vilt/olycka/index.html"].includes('"@type":"BreadcrumbList"'));
  assert.deepEqual([iKommun("Gotland"), iKommun("Norrtälje")], ["på Gotland", "i Norrtälje"]);
  const riktiga = (JSON.parse(readFileSync(new URL("../data/kommuner/kommuner.json", import.meta.url), "utf8")) as { kommuner: Kommun[] }).kommuner;
  const adresser = new Set(viltAdresser(riktiga).values());
  for (const o of ORTER) assert.ok(adresser.has(viltOrtAdress(o)), o.namn);
  // The towns that are not a municipality (DECISIONS #1207) name theirs: the town's point lies inside that municipality, and the
  // town's page links to the municipality's wildlife page.
  const inne = (ringar: number[][][], x: number, y: number) => {
    let svar = false;
    for (const r of ringar) for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) svar = !svar;
    return svar;
  };
  const perKod = viltAdresser(riktiga);
  for (const o of ORTER.filter((x) => x.kommun)) {
    const k = riktiga.find((r) => r.n === o.kommun);
    assert.ok(k && inne(k.p, o.lon, o.lat), `${o.namn} lies in ${o.kommun}`);
    assert.equal(viltOrtAdress(o), perKod.get(k.k), o.namn);
  }
  // They are not drawn on the wildlife map, so the wildlife pages are the same as before them. Järna lies inside this Södertälje,
  // and one more road stretches the map's frame south past it.
  const jarna = ORTER.find((o) => o.namn === "Järna")!;
  assert.equal(jarna.kommun, "Södertälje");
  const medJarna = byggViltsidor({ aggregat: aggregat([STOR(), MELLAN(), LITEN(), EN(), INGEN()]),
    strackor: strackor([...LANKAR, lank("0191", 0.3, 4_000, [[17.52, 59.06], [17.56, 59.07]])]),
    kommuner: [ruta("0191", "Södertälje", 17.45, 59.05), ...KOMMUNER.slice(1)] }).sidor["vilt/sodertalje/index.html"];
  assert.ok(medJarna.includes(">Södertälje</text>") && !medJarna.includes(">Järna</text>"), "only the municipality's own place on the map");
});
