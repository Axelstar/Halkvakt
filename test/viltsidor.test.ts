// The wildlife pages (kort #687; DECISIONS #1093, #1094). Every number, road and municipality below is made up: the council's
// counts per municipality never enter this repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { byggViltsidor, kartsteg, takt, toppen, viltAdresser, FA, KORT_M, RUTNAT_MIN, TOPP } from "../publish/viltsidor.ts";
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
  assert.deepEqual(Object.keys(sidor).sort(), ["vilt/dovhjortso/index.html", "vilt/kronvik/index.html", "vilt/radjursnas/index.html", "vilt/sodertalje/index.html"]);
  assert.deepEqual(utan, ["0195"], "kommunen utan olyckor i fönstret får ingen sida");
  const s = sidor["vilt/sodertalje/index.html"];
  assert.ok(s.includes('<link rel="canonical" href="https://halkvakt.se/vilt/sodertalje/">'));
  assert.ok(s.includes("<h1>Viltolyckor i Södertälje</h1>") && s.includes("kommun i Stockholms län"));
  assert.ok(s.includes(`I kommunen anmäldes 1${NB}000 viltolyckor på väg åren 2021–2025. Det är ungefär fyra i veckan.`), "svaret");
  assert.ok(s.includes(`76${NB}% gällde rådjur, och 35${NB}% skedde i oktober–december.`), "andelarna");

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
  assert.ok(s.includes("De tio sträckorna med flest olyckor"));
  assert.match(s, /<tr data-nr="1" tabindex="0"><td><span class="nrtag">1<\/span><\/td><td>E4<\/td><td>4,2 km<\/td><td>120<\/td><td>2,4<\/td><td class="v-text">rådjur 117, älg 2, vildsvin 1<\/td>/);
  assert.ok(s.includes("<td>Gamla vägen &lt;x&gt;</td>") && !s.includes("<x>"), "Trafikverkets text escapas");
  assert.ok(s.includes("Sträcka 3, väg 76: 100 olyckor 2020–2024 på 4,2 km"));
  assert.ok(!s.includes("999") && !s.includes("<td>20</td>"), "grannkommunens sträcka och de två minsta är inte med");

  // When: the grid, and the month and hour with most.
  assert.equal(antal(s, 'class="rutnat"'), 1);
  assert.equal(antal(s.slice(s.indexOf('<svg class="rutnat"')).split("</svg>")[0], "<rect "), 288);
  assert.ok(s.includes(`I kommunen sker flest i november, och då är det vanligast kl.${NB}16–17.`));
  assert.ok(s.includes(`data-tip="November kl.${NB}16–17: 139 olyckor 2021–2025"`) && s.includes('style="--v:1.000"'));
  assert.ok(s.includes("<span>139 olyckor</span>"));

  // The animals, most first, and a share under one per cent in words.
  const djur = [...s.matchAll(/<div class="rad" data-tip="([^:]+):/g)].map((m) => m[1]);
  assert.deepEqual(djur, ["Rådjur", "Vildsvin", "Älg", "Dovhjort", "Kronhjort"]);
  assert.ok(s.includes("<b>3</b><em>under 1 %</em>") && s.includes("<b>760</b><em>76 %</em>"));

  // Year by year: every full year in the data, and not the year the data end in.
  assert.ok(s.includes('data-tip="2019: 150 olyckor"') && s.includes('data-tip="2025: 220 olyckor"') && !s.includes("2026: "));
  assert.equal(antal(s.slice(s.indexOf("<details>")).split("</details>")[0], "<tr><td>"), 7);
  assert.ok(s.includes("Uppgifterna börjar 2019."));
});

test("viltsidorna: källan, datumet, appens ruta och sidans egna data står som de ska", () => {
  const s = bygg().sidor["vilt/sodertalje/index.html"];
  assert.ok(s.includes('Uppgifterna om olyckorna har hämtats från Nationella viltolycksrådet, <a href="https://www.viltolycka.se">www.viltolycka.se</a>.'));
  assert.ok(s.includes('<p class="kallor">Halkvakt är ett stöd, inte en garanti. Uppgifterna om olyckorna har hämtats från Nationella viltolycksrådet, www.viltolycka.se. Sträckorna: Trafikverkets viltolyckskartor 2020–2024 (CC0).'));
  assert.ok(s.includes("Uppgifterna är hämtade till och med 1 december 2026.</li>"), "fönstret är komplett: ingen reservation");
  assert.ok(s.includes("Det säger inte hur stor risken är för den som kör") && s.includes("Den visar inte hur stor risken är för den som kör där"));
  assert.ok(s.includes("Djur på vägen i appen") && s.includes("för djur som Trafikverket just har rapporterat på vägen"));
  assert.ok(s.includes("?ct=vilt\"") && s.includes("?ct=vilt-sida\""), "egna spårkoder");
  // The page's structured data name the council and the wildlife maps, not the road conditions.
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(s)![1]);
  assert.deepEqual(ld.isBasedOn.map((d: { name: string }) => d.name), ["Nationella viltolycksrådets uppgifter om viltolyckor", "Trafikverkets viltolyckskartor 2020–2024"]);
  assert.ok(!s.includes("vägväderstationer"));
  assert.equal(ld.url, "https://halkvakt.se/vilt/sodertalje/");
  assert.ok(ld.description.endsWith("Se var de har skett, vilka djur det gäller och när på året och dygnet de sker."));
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
  assert.ok(!mellan.includes('class="rutnat"') && mellan.includes("När sker olyckorna?"));
  assert.equal(antal(mellan, '<svg class="staplar"'), 3, "månaderna, timmarna och åren");
  assert.ok(mellan.includes(`I kommunen sker flest i november, och över hela året är det vanligast kl.${NB}7–8.`));
  assert.ok(mellan.includes(`data-tip="November: 18 olyckor 2021–2025"`) && mellan.includes(`data-tip="Kl.${NB}7–8: 144 olyckor 2021–2025"`));
  assert.ok(mellan.includes("Det är ungefär tre i månaden.") && mellan.includes(`67${NB}% gällde rådjur`));
  // One stretch: no ten, and the sentence under the map says one.
  assert.ok(mellan.includes("<h2>Sträckorna med flest olyckor</h2>") && mellan.includes("Siffran 1 är den sträcka där flest olyckor har skett."));

  const liten = sidor["vilt/dovhjortso/index.html"];
  assert.ok(liten.includes("I kommunen anmäldes 30 viltolyckor på väg åren 2021–2025. Det är ungefär sex om året.</p>"));
  assert.ok(!liten.includes("När sker olyckorna?") && !liten.includes("% gällde") && !liten.includes("<svg class=\"rutnat\""));
  assert.ok(liten.includes("<b>30</b><em>100 %</em>") && liten.includes("<b>0</b><em>0 %</em>"));
  // No road link in the municipality: no map, no stretches, and neither the footer nor the description promises them.
  assert.ok(!liten.includes("Var har olyckorna skett?") && !liten.includes("viltolyckskartor") && !liten.includes('class="karta"'));
  assert.ok(liten.includes('content="30 viltolyckor på väg anmäldes i kommunen Dovhjortsö 2021–2025. Se vilka djur det gäller."'));

  const en = sidor["vilt/kronvik/index.html"];
  assert.ok(en.includes("I kommunen anmäldes en viltolycka på väg åren 2021–2025.</p>") && en.includes("Kronhjort: 1 olycka 2021–2025"));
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
