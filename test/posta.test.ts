// Halkvakt live (kort #281): vilka län morgoninlägget tar med och hur texten låter.
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-ignore — .mjs utan typer
import { valjLan, rad, bildtext, html, attPosta, postasKl } from "../marknadsforing/posta.mjs";

const l = (kort: string, halt: number, kalla: number, extra = {}) =>
  ({ kort, slug: kort.toLowerCase(), halt, vagavsnitt: 40, kalla, kallast: null, olyckor: 0, ...extra });

test("bara län med halka eller minst tre stationer under noll, flest halka först", () => {
  const ut = valjLan([l("A", 0, 2), l("B", 0, 3), l("C", 5, 0), l("D", 1, 9)]);
  assert.deepEqual(ut.map((x: any) => x.kort), ["C", "D", "B"]);
});

test("ingen halka ger inget inlägg", () => {
  assert.equal(valjLan([l("A", 0, 0), l("B", 0, 2)]).length, 0);
});

test("raden har minustecken, decimalkomma och rätt singular", () => {
  assert.equal(rad(l("Dalarna", 1, 1, { kallast: { namn: "Mora", yta: -6.3 }, olyckor: 1 })),
    "Dalarna: halka på 1 av 40 vägavsnitt, 1 station under noll, kallast −6,3 °C vid Mora, 1 olycka.");
});

test("texten visar högst fem län och räknar resten", () => {
  const alla = ["A", "B", "C", "D", "E", "F", "G"].map(k => l(k, 1, 0));
  const t = bildtext(alla, "2026-11-12T05:30:00Z");
  assert.match(t, /Halka eller minusgrader även i 2 län till\./);
  assert.ok(!t.includes("F: halka"));
});

test("Facebook får klickbar adress, Instagram hänvisar till profilen", () => {
  const alla = [l("A", 1, 0)];
  assert.match(bildtext(alla, "2026-11-12T05:30:00Z"), /https:\/\/halkvakt\.se\/lan/);
  const ig = bildtext(alla, "2026-11-12T05:30:00Z", "instagram");
  assert.ok(!ig.includes("halkvakt.se/lan"));
  assert.match(ig, /Länken finns i vår profil\./);
});

// ---------- Händelserna (DECISIONS #600) ----------
// @ts-ignore — .mjs utan typer
import { valjHandelse, nyHistorik, lagg, sparr, pass, svepBilder, svepNamn, treVagar, grupper } from "../marknadsforing/posta.mjs";

const L = (kod: number, kort: string, halt: number, kalla: number, yta: number | null = null) =>
  ({ kod, kort, slug: kort.toLowerCase(), halt, vagavsnitt: 40, kalla, kallast: yta === null ? null : { namn: "Station " + kort, yta }, olyckor: 0 });
const lanVid = (nu: string, lan: any[]) => Object.assign(lan, { generatedAt: nu });
const sedda = (h: any, ...kod: number[]) => ({ ...h, forsta: Object.fromEntries(kod.map(k => [k, "2026-10-09"])) });
const MORGON = "2026-11-12T05:50:00Z", LUNCH = "2026-11-12T10:30:00Z", KVALL = "2026-11-12T16:50:00Z";
const bas = (nu: string) => lanVid(nu, [L(25, "Norrbotten", 5, 4, -2), L(1, "Stockholms län", 0, 0)]);
const hist = (nu: string) => sedda(nyHistorik(nu, null, bas(nu)), 25);
const snofall = { smhi_vinter: [{ event: "Snöfall", niva: "Gul", niva_kod: "YELLOW", omrade: "Norrbottens län" }] };

test("passen följer svensk tid", () => {
  assert.deepEqual([MORGON, LUNCH, KVALL].map(pass), ["morgon", "lunch", "kvall"]);
});

// Morgonrapporten (DECISIONS #1142): ett inlägg om dygnet, på morgonen, bara med län som har rapporterad halka.
test("morgonrapporten: bara på morgonen, ett per dag, och inget när inget län har rapporterad halka", () => {
  const h = valjHandelse(MORGON, bas(MORGON), null, hist(MORGON), {});
  assert.equal(h?.nyckel, "svep:morgon");
  assert.match(h.text, /^Halkläget kl\. \d\d:\d\d, .+: halka på 5 vägavsnitt i Norrbotten\. Inget annat län har rapporterad halka\.\n\nNorrbotten: halka på 5 av 40 vägavsnitt/);
  assert.match(textX(h.textIg), /^Halkläget kl\. \d\d:\d\d, .+: halka på 5 vägavsnitt i Norrbotten\./, "X behåller siffrorna");
  assert.ok(!h.text.includes("—") && !h.text.includes("!"));
  assert.equal(valjHandelse(LUNCH, bas(LUNCH), null, hist(LUNCH), {}), null);
  assert.equal(valjHandelse(KVALL, bas(KVALL), null, hist(KVALL), {}), null);
  const postad = { "2026-11-12": [{ tid: "2026-11-12T04:50:00Z", nyckel: "svep:morgon", typ: "svep" }] };
  assert.equal(valjHandelse(MORGON, bas(MORGON), null, hist(MORGON), postad), null);
  const igarKvall = { "2026-11-11": [{ tid: "2026-11-11T21:14:00Z", nyckel: "svep:kvall", typ: "svep" }] };
  assert.equal(valjHandelse(MORGON, bas(MORGON), null, hist(MORGON), igarKvall)?.typ, "svep", "gårdagens inlägg spärrar inte");
  const frost = lanVid(MORGON, [L(25, "Norrbotten", 0, 9, -2)]);
  assert.equal(valjHandelse(MORGON, frost, null, hist(MORGON), {}), null, "stationer under noll är ingen rapporterad halka");
});

test("passen: morgonen är alltid morgonrapporten, 11:30 bara en händelse, och de spärrar inte varandra", () => {
  const h = { ...hist(MORGON), kallaste: { yta: -4, namn: "Allejaur", kort: "Norrbotten" } };
  const kall = (nu: string) => lanVid(nu, [L(25, "Norrbotten", 5, 4, -9)]);
  assert.equal(valjHandelse(MORGON, kall(MORGON), null, h, {})?.typ, "svep");
  const morgonen = { "2026-11-12": [{ tid: MORGON, nyckel: "svep:morgon", typ: "svep", pass: "morgon" }] };
  assert.equal(valjHandelse(LUNCH, kall(LUNCH), null, h, morgonen)?.typ, "kallaste");
  const bada = { "2026-11-12": [...morgonen["2026-11-12"], { tid: LUNCH, nyckel: "forandring", typ: "forandring", pass: "lunch" }] };
  assert.equal(valjHandelse(LUNCH, kall(LUNCH), null, h, bada), null);
  assert.equal(valjHandelse(KVALL, kall(KVALL), null, h, {}), null, "kvällen har inget pass");
});

const KONTUR = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [i + 1, [[[15, 60], [17, 60], [17, 61], [15, 61], [15, 60]]]]));
const VAGLAG = { features: [
  { properties: { lan: 25, code: 2 }, geometry: { type: "LineString", coordinates: [[15.2, 60.2], [16, 60.5]] } },
  { properties: { lan: 25, code: 1 }, geometry: { type: "LineString", coordinates: [[15.2, 60.8], [16, 60.8]] } },
  { properties: { lan: 1, code: 2 }, geometry: { type: "LineString", coordinates: [[16, 60.1], [16.5, 60.1]] } },
] };
const rapport = (n: number) => {
  const lan = lanVid(MORGON, Array.from({ length: n }, (_, i) => L(i + 1, "Län " + String.fromCharCode(65 + i), n - i, 0)));
  const h = valjHandelse(MORGON, lan, null, hist(MORGON), {});
  return { h, b: svepBilder(h, lan, { lan: [] }, VAGLAG, KONTUR, MORGON) };
};

test("morgonrapporten: antalet län avgör formen, och aldrig fler än 10 bilder", () => {
  const form = (n: number) => rapport(n).b.map((x: any) => x.bild === "trelan" ? x.lan.length : x.bild);
  assert.deepEqual(form(1), ["omslag", "appen"]);
  assert.deepEqual(form(2), ["omslag", "lan", "lan", "appen"]);
  assert.deepEqual(form(8), ["omslag", ...Array(8).fill("lan"), "appen"]);
  assert.deepEqual(form(9), ["omslag", 3, 3, 3, "appen"]);
  assert.deepEqual(form(10), ["omslag", 3, 3, 2, 2, "appen"]);
  assert.deepEqual(form(21), ["omslag", 3, 3, 3, 3, 3, 3, 3, "appen"]);
  for (let n = 1; n <= 21; n++) {
    const { b } = rapport(n);
    assert.ok(b.length <= 10, `${n} län: ${b.length} bilder`);
    assert.deepEqual(b.map((x: any) => [x.nr, x.av]), b.map((_: any, i: number) => [i + 1, b.length]));
    const med = n === 1 ? b[0].lan : b.filter((x: any) => x.bild !== "omslag").flatMap((x: any) => x.lan ?? (x.namn ? [x] : []));
    assert.equal(med.length, n, "varje län finns med en gång");
  }
  assert.deepEqual(grupper([1, 2, 3, 4], 3), [[1, 2], [3, 4]]);
  const { h } = rapport(21);
  assert.match(h.text, /halka på 231 vägavsnitt i 21 län\. Svep för att se ditt län\./);
  assert.match(h.text, /Halka även i 13 län till\./);
});

test("morgonrapporten: länen i bokstavsordning, kartan skiljer halka från övriga vägar", () => {
  const lan = lanVid(MORGON, [L(25, "Norrbotten", 5, 4), L(1, "Stockholms län", 2, 0), L(18, "Örebro län", 9, 0), L(8, "Kalmar län", 0, 9)]);
  const h = valjHandelse(MORGON, lan, null, hist(MORGON), {});
  const b = svepBilder(h, lan, { lan: [] }, VAGLAG, KONTUR, MORGON);
  assert.deepEqual(b[0].lan.map((l: any) => l.namn), ["Norrbotten", "Stockholm", "Örebro"], "Kalmar har ingen rapporterad halka");
  const k = b[1].karta;
  assert.equal((k.halka.match(/M/g) ?? []).length, 1);
  assert.equal((k.vagar.match(/M/g) ?? []).length, 1);
  assert.ok(k.w <= 540 && k.h <= 338);
  assert.equal(b[2].karta.vagar, "");
  assert.equal(svepNamn("2026-11-12-morgon", 0), "2026-11-12-morgon-01");
});

test("de tre vägarna: E-vägar först, sedan lägst vägnummer, en sträcka per väg, bara hala", () => {
  const s = (plats: string, halt = true) => ({ plats, halt });
  assert.deepEqual(treVagar({ vagar: [
    { vag: "Väg 55", strackor: [s("C - D")] }, { vag: "E 45", strackor: [s("Porjus - Jokkmokk (Norge)"), s("Porjus - Gällivare bortre")] },
    { vag: "E 4", strackor: [s("A - B", false)] }, { vag: "Väg 9", strackor: [s("E - F")] }, { vag: "Storgatan", strackor: [s("G - H")] }, { vag: "E 10", strackor: [s("I - J")] },
  ] }), [{ road: "E10", stretch: "I–J" }, { road: "E45", stretch: "Porjus–Jokkmokk" }, { road: "Väg 9", stretch: "E–F" }]);
  assert.deepEqual(treVagar(undefined), []);
});

test("svepmallens exempel: ett av varje bild, med de fält mallen läser", () => {
  const ex = JSON.parse(readFileSync(new URL("../marknadsforing/svep-mall/exempel.json", import.meta.url), "utf8"));
  for (const bild of ["omslag", "lan", "trelan", "appen"]) assert.equal(ex[bild].bild, bild);
  for (const l of [ex.lan, ...ex.trelan.lan]) assert.ok(l.namn && l.halt && l.roads.length && l.karta.kontur);
});

test("SMHI-varning för snö vinner över höstens första; vind till havs räknas inte", () => {
  const lan = lanVid(LUNCH, [L(23, "Jämtland", 3, 0), ...bas(LUNCH)]);
  assert.equal(valjHandelse(LUNCH, lan, snofall, hist(LUNCH), {}, true)?.typ, "smhi");
  const hav = { smhi_vinter: [{ event: "Medelvind till havs", niva: "Gul", niva_kod: "YELLOW", omrade: "Norra Östersjön" }] };
  assert.equal(valjHandelse(LUNCH, lan, hav, hist(LUNCH), {}, true)?.typ, "forsta");
});

// Larmen (DECISIONS #627): prövas bara i larmkollen, räknas inte mot dagens tre, högst fyra per dygn.
test("larmen: bara i larmkollen, utanför dagslägets inlägg, högst fyra per dygn", () => {
  const lan = lanVid(LUNCH, [L(23, "Jämtland", 3, 0), ...bas(LUNCH)]);
  const p = (tid: string, typ: string, nyckel = typ + tid) => ({ tid, nyckel, typ });
  assert.equal(valjHandelse(MORGON, lanVid(MORGON, [...lan]), snofall, hist(MORGON), {})?.typ, "svep", "dagslägets pass tar inga larm");
  const morgonen = { "2026-11-12": [p("2026-11-12T04:50:00Z", "svep")] };
  const v = valjHandelse(LUNCH, lan, snofall, hist(LUNCH), morgonen, true);
  assert.equal(v?.typ, "smhi", "morgonrapporten stoppar inte ett larm");
  assert.equal(v?.pass, "live");
  const fyra = { "2026-11-12": ["00", "03", "06", "09"].map(h => p(`2026-11-12T${h}:00:00Z`, "smhi")) };
  assert.match(sparr(fyra, LUNCH, true), /redan 4 larm/);
  assert.equal(valjHandelse(LUNCH, lan, snofall, hist(LUNCH), fyra, true), null);
  assert.equal(sparr(fyra, LUNCH), null, "larmen tar inte dagslägets plats");
  const sammaVarning = { "2026-11-12": [p("2026-11-12T08:00:00Z", "smhi", "smhi:Snöfall:Norrbottens län:YELLOW")] };
  assert.equal(valjHandelse(LUNCH, bas(LUNCH), snofall, hist(LUNCH), sammaVarning, true), null, "samma varning inom 20 h");
});

test("höstens första: bara län som inte setts, och första körningen påstår ingen första gång", () => {
  const lan = lanVid(MORGON, [L(23, "Jämtland", 3, 0), ...bas(MORGON)]);
  const h = valjHandelse(MORGON, lan, null, hist(MORGON), {}, true);
  assert.equal(h?.typ, "forsta");
  assert.match(h.text, /^I natt kom höstens första halka i Jämtland\./);
  assert.equal(valjHandelse(MORGON, lan, null, nyHistorik(MORGON, null, lan), {}, true), null);
  assert.equal(valjHandelse(MORGON, lan, null, hist(MORGON), {})?.typ, "svep", "morgonens pass tar svepinlägget, larmet tar larmkollen");
});

test("höstens första: ett län vars larm gått i höst larmas inte igen, fast historiken bara skrivs på morgonen (DECISIONS #1142)", () => {
  const lan = lanVid(LUNCH, [L(23, "Jämtland", 3, 0), ...bas(LUNCH)]);
  const gatt = (dag: string) => ({ [dag]: [{ tid: `${dag}T10:07:00Z`, nyckel: "forsta:23", typ: "forsta" }] });
  assert.equal(valjHandelse(LUNCH, lan, null, hist(LUNCH), gatt("2026-11-06"), true), null);
  assert.equal(valjHandelse(LUNCH, lan, null, hist(LUNCH), gatt("2026-02-06"), true)?.typ, "forsta", "förra säsongens räknas inte");
});

// Händelserna, passet 11:30 (DECISIONS #1142).
test("stor förändring: fördubbling med minst +10, eller två nya län; samma tid i går krävs", () => {
  const igar = "2026-11-11T10:30:00Z";
  const h = lagg(hist(igar), igar, lanVid(igar, [L(25, "Norrbotten", 6, 4, -2), L(24, "Västerbotten", 0, 0), L(22, "Västernorrland", 0, 0)]));
  const h2 = sedda(h, 25, 24, 22);
  const vaxt = lanVid(LUNCH, [L(25, "Norrbotten", 17, 9, -2)]);
  assert.equal(valjHandelse(LUNCH, vaxt, null, h2, {})?.typ, "forandring");
  const lite = lanVid(LUNCH, [L(25, "Norrbotten", 15, 9, -2)]);   // 15 < 2 × 6 + … : fördubblat men bara +9
  assert.equal(valjHandelse(LUNCH, lite, null, h2, {}), null);
  const nya = lanVid(LUNCH, [L(25, "Norrbotten", 6, 4, -2), L(24, "Västerbotten", 1, 0), L(22, "Västernorrland", 1, 0)]);
  assert.equal(valjHandelse(LUNCH, nya, null, h2, {})?.typ, "forandring");
  assert.equal(valjHandelse(LUNCH, vaxt, null, sedda(hist(LUNCH), 25), {}), null);   // ingen bild från i går
});

test("höstens kallaste: minst 0,5 °C under förra lägsta och högst −3 °C, utan avstånd i texten", () => {
  const h = { ...hist(LUNCH), kallaste: { yta: -4, namn: "Allejaur", kort: "Norrbotten" } };
  const kall = lanVid(LUNCH, [L(25, "Norrbotten", 5, 4, -4.6)]);
  const v = valjHandelse(LUNCH, kall, null, h, {});
  assert.equal(v?.typ, "kallaste");
  assert.ok(!/\bkm\b|\bmeter\b|framför|längre fram/.test(v.text));
  assert.equal(valjHandelse(LUNCH, lanVid(LUNCH, [L(25, "Norrbotten", 5, 4, -4.4)]), null, h, {}), null);
  const mild = { ...h, kallaste: { yta: -2, namn: "X", kort: "Norrbotten" } };
  assert.equal(valjHandelse(LUNCH, lanVid(LUNCH, [L(25, "Norrbotten", 5, 4, -2.8)]), null, mild, {}), null);
});

test("höstens kallaste 11:30 räknar nattens mätning från morgonpasset, med dess klockslag, mot rekordet före dagen", () => {
  const h0 = { ...hist("2026-11-11T10:30:00Z"), kallaste: { yta: -4, namn: "Allejaur", kort: "Norrbotten" } };
  const natt = Object.assign([L(25, "Norrbotten", 5, 4, -9)], { generatedAt: "2026-11-12T04:00:00Z" });
  const h = lagg(h0, "2026-11-12T04:20:00Z", natt);
  assert.equal(h.kallaste.yta, -4, "morgonen flyttar inte rekordet");
  const dagen = Object.assign([L(25, "Norrbotten", 5, 4, -3)], { generatedAt: "2026-11-12T10:00:00Z" });
  const v = valjHandelse(LUNCH, dagen, null, h, {});
  assert.equal(v?.typ, "kallaste");
  assert.match(v.text, /^−9,0 °C på vägbanan vid Station Norrbotten i Norrbotten kl\. 05:00\.\n.*Förra lägsta var −4,0 °C vid Allejaur\.\n\nHalkläget kl\. 11:00:\nNorrbotten: .*kallast −3,0/);
  assert.deepEqual(v.lan, [], "bilden visar inte dagens tal bredvid nattens");
  const efter = lagg(h, LUNCH, dagen);
  assert.equal(efter.kallaste.yta, -9);
  assert.equal(valjHandelse("2026-11-13T10:30:00Z", lanVid("2026-11-13T10:30:00Z", [L(25, "Norrbotten", 5, 4, -8)]), null, efter, {}), null);
});

test("veckan: söndag 11:30 med minst fem dagars historik", () => {
  const sondag = "2026-11-15T10:30:00Z";
  let h = hist("2026-11-09T10:30:00Z");
  for (let i = 0; i < 6; i++) {
    const t = new Date(Date.parse("2026-11-09T10:30:00Z") + i * 864e5).toISOString();
    h = lagg(h, t, lanVid(t, [L(25, "Norrbotten", i * 3, 2, -1 - i)]));
  }
  const tyst = lanVid(sondag, [L(25, "Norrbotten", 0, 0)]);
  assert.equal(valjHandelse(sondag, tyst, null, h, {})?.typ, "vecka");
  assert.equal(valjHandelse("2026-11-14T10:30:00Z", tyst, null, h, {}), null);   // lördag
});

test("spärrarna: ett dagsläge per pass och dygn, samma nyckel inte inom 20 h", () => {
  const p = (tid: string, nyckel = "x") => ({ tid, nyckel, typ: "x" });
  assert.match(sparr({ "2026-11-12": [p("2026-11-12T10:20:00Z")] }, LUNCH), /redan ett inlägg i passet lunch/);
  assert.equal(sparr({ "2026-11-12": [p("2026-11-12T04:50:00Z")] }, LUNCH), null, "morgonen spärrar inte 11:30");
  assert.equal(sparr({ "2026-11-11": [p("2026-11-11T21:50:00Z")] }, MORGON), null);
  // 16/10 skrevs ett enda kvitto per dag, inte en lista; det läses fortfarande.
  assert.equal(valjHandelse(MORGON, bas(MORGON), null, hist(MORGON), { "2026-11-12": { tid: "2026-11-12T03:30:00Z" } }), null);
  const varningen = { "2026-11-11": [{ tid: "2026-11-11T20:00:00Z", nyckel: "smhi:Snöfall:Norrbottens län:YELLOW", typ: "smhi" }] };
  assert.equal(valjHandelse(LUNCH, bas(LUNCH), snofall, hist(LUNCH), varningen, true), null);
});

test("App Store-länken står i Facebook-texten, inte i Instagram-texten", () => {
  const alla = [l("A", 1, 0)];
  assert.match(bildtext(alla, "2026-11-12T05:30:00Z"), /https:\/\/apps\.apple\.com\/se\/app\/halkvakt\/id6806939784/);
  assert.ok(!bildtext(alla, "2026-11-12T05:30:00Z", "instagram").includes("apps.apple.com"));
});

test("båda butikerna står i varje inlägg: länkarna på Facebook, orden på Instagram (DECISIONS #944)", () => {
  const alla = [l("A", 1, 0)], fb = bildtext(alla, "2026-11-12T05:30:00Z"), ig = bildtext(alla, "2026-11-12T05:30:00Z", "instagram");
  assert.match(fb, /https:\/\/play\.google\.com\/store\/apps\/details\?id=se\.halkvakt\.app/);
  assert.ok(!ig.includes("play.google.com"));
  for (const t of [fb, ig]) assert.match(t, /I appen säger Halkvakt till direkt, med rösten, innan du är där\. Gratis för iPhone och Android/);
});

test("varje inlägg säger att Halkvakt är oberoende och var siffrorna kommer från", () => {
  const t = bildtext([l("A", 1, 0)], "2026-11-12T05:30:00Z");
  assert.match(t, /Halkvakt är en oberoende app och sajt, inte en del av Trafikverket\. Siffrorna kommer från Trafikverkets öppna data\./);
});

test("varje inlägg slutar med #halkvakt, på båda kanalerna (DECISIONS #622)", () => {
  for (const kanal of ["facebook", "instagram"]) {
    const sista = bildtext([l("A", 1, 0)], "2026-11-12T05:30:00Z", kanal).trim().split("\n").at(-1);
    assert.match(sista, /^#halka #väglag .*#halkvakt$/);
  }
});

// Bilden följer Varumärkesguide 1.0 (DECISIONS #626): gult bara som yta för en fara som är live, aldrig som text.
test("bilden: gul yta bara för larmen, inga andra färger, ingen vikt 700", () => {
  const lan = [l("Norrbotten", 4, 6, { kallast: { namn: "Avvakko", yta: -3.4 } })];
  const morgon = html({ typ: "lista", etikett: "Halkläget kl. 06:45", rubrik: "Halt i morse", underrad: "lördag 17 oktober", lan });
  const larm = html({ typ: "forsta", etikett: "Höstens första", rubrik: "Första halkan i Norrbotten", underrad: "Halkläget kl. 06:45", lan });
  const kall = html({ typ: "kallaste", etikett: "Höstens kallaste", rubrik: "Kallaste vägbanan i höst", underrad: "Avvakko",
    lyft: { stort: "−8,4°", liten: "på vägbanan" }, lan });
  assert.match(larm, /<body class="live">/);
  for (const b of [morgon, kall]) {
    assert.match(b, /<body class="">/);
    assert.ok(!/color:\s*(#FFC94A|var\(--gul\))/i.test(b), "gult som textfärg");
  }
  for (const b of [morgon, larm, kall]) {
    assert.ok(!/9AD8FF/i.test(b), "isblått finns inte i guiden");
    assert.ok(!/font:\s*700|font-weight:\s*700/.test(b), "rubriker är 600");
    assert.ok(!b.includes("—"), "inga långa tankstreck");
  }
});

// X (DECISIONS #645): the text carries no address (a link costs about thirteen times as much) and fits 280 characters.
import { textX, signatur } from "../marknadsforing/posta.mjs";
import { existsSync, readFileSync, readdirSync } from "node:fs";

test("textX: no address, at most 280 characters, the tail and source kept, whole lines only", () => {
  const dir = new URL("../marknadsforing/inlagg/", import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith(".json"))) {
    const d = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    if (!d.textIg || d.typ === "tips") continue; // a tip has its own X text, textXTips
    const t = textX(d.textIg);
    assert.ok([...t].length <= 280, `${f}: ${[...t].length} tecken`);
    assert.doesNotMatch(t, /https?:|halkvakt\.se|apps\.apple/, f);
    assert.match(t, /länk i profilen\.\n\n#halka #halkvakt$/, f);
    const kropp = t.split("\n\nOberoende")[0];
    for (const r of kropp.split("\n")) assert.ok(d.textIg.split("\n").includes(r), `${f}: ${r}`);
  }
  assert.match(textX("SMHI har utfärdat en gul varning.\n\nLäget i ditt län uppdateras var 30:e minut. Länken finns i vår profil.\n\nSiffrorna kommer från SMHI och Trafikverkets öppna data."),
    /^SMHI har utfärdat en gul varning\.\n\n.*Siffrorna från SMHI och Trafikverkets öppna data\./);
});

test("signatur: X's own OAuth 1.0a example (docs.x.com, Creating a signature)", () => {
  const params = {
    include_entities: "true", oauth_consumer_key: "xvz1evFS4wEEPTGEFPHBog", oauth_nonce: "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg",
    oauth_signature_method: "HMAC-SHA1", oauth_timestamp: "1318622958", oauth_token: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb",
    oauth_version: "1.0", status: "Hello Ladies + Gentlemen, a signed OAuth request!",
  };
  // Split so the dependency map (scripts/beroendekartan.ts) does not read the example as a host we fetch from.
  assert.equal(signatur("POST", "https:" + "//api.twitter.com/1.1/statuses/update.json", params,
    "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw", "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE"), "hCtSmYh+iHYCEqBWrE7C7hYmtUk=");
});

import { veckorad } from "../marknadsforing/posta.mjs";
test("veckorad: sums the week's metrics and picks the most-viewed post (DECISIONS #646)", () => {
  const p = (id, v, l, r, q, s) => ({ id, text: `Rad ${id}\nmer`, public_metrics: { impression_count: v, like_count: l, retweet_count: r, quote_count: q, reply_count: s } });
  const rad = veckorad("2026-10-26T04:50:00Z", [p("1", 40, 2, 1, 0, 1), p("2", 120, 5, 2, 1, 0)]);
  assert.deepEqual(rad, { tid: "2026-10-26T04:50:00Z", inlagg: 2, visningar: 160, gillningar: 7, delningar: 4, svar: 1, basta: { id: "2", visningar: 120, text: "Rad 2" } });
  assert.equal(veckorad("2026-10-26T04:50:00Z", []).basta, null);
});

// Utkasten (DECISIONS #918): admin kan ändra texten eller slänga dagslägets inlägg innan passet går.
test("utkastet: slängt postas inte, ändrad text vinner, utan rad gäller filen", () => {
  const fil = { text: "fb", textIg: "ig" };
  assert.equal(attPosta(fil, { status: "slangd", text: "x", text_ig: "y" }), null);
  assert.deepEqual(attPosta(fil, { status: "vantar", text: "fb2", text_ig: "ig2" }), { text: "fb2", textIg: "ig2" });
  assert.deepEqual(attPosta(fil, null), { text: "fb", textIg: "ig" });
  assert.deepEqual(attPosta({ text: "fb" }, null), { text: "fb", textIg: "fb" });
});

test("utkastet postas i samma timme som det ritades: morgonen minut 50, händelserna minut 30", () => {
  assert.equal(postasKl("2026-11-20T04:20:31.000Z"), "2026-11-20T04:50:00.000Z");
  assert.equal(postasKl("2026-11-20T10:03:40.000Z"), "2026-11-20T10:30:00.000Z");
});

// ---------- Bildernas ord och tipsen (DECISIONS #1082) ----------
// @ts-ignore — .mjs utan typer
import { BILDTEXTER, BILDTEXT, bildtexter, tipsHtml, KATEGORIER } from "../marknadsforing/bildmall.mjs";
import { tipsDags, textXTips } from "../marknadsforing/posta.mjs";

test("bildens ord: ett ändrat ord står i bilden, ett okänt, tomt eller för långt ord ignoreras", () => {
  const t = bildtexter({ appraden: "Ladda ner appen", "smhi.rad": " ", okand: "x", "svep.uppmaning": "x".repeat(31) });
  assert.equal(t.appraden, "Ladda ner appen");
  assert.equal(t["smhi.rad"], BILDTEXT["smhi.rad"]);
  assert.equal(t["svep.uppmaning"], BILDTEXT["svep.uppmaning"]);
  assert.ok(!("okand" in t));
  const b = html({ typ: "svep", etikett: "e", rubrik: "r", underrad: "u", lan: [l("A", 1, 0)] }, t);
  assert.match(b, /<p class="app">Ladda ner appen<\/p>/);
  // Ett ord från admin är text, aldrig kod.
  assert.match(html({ typ: "svep", etikett: "e", rubrik: "r", underrad: "u", lan: [] }, bildtexter({ appraden: "<b>x</b>" })), /&lt;b&gt;x&lt;\/b&gt;/);
});

test("bildens ord: svepmallens egna ord är desamma som standardorden i bildmall.mjs", () => {
  const mall = readFileSync(new URL("../marknadsforing/svep-mall/halkvakt-svep.html", import.meta.url), "utf8");
  const iMallen = [...mall.matchAll(/ord\(d, '([^']+)', '([^']+)'\)/g)];
  assert.equal(iMallen.length, 8);
  for (const [, nyckel, standard] of iMallen) assert.equal(standard, BILDTEXT[nyckel], nyckel);
  // Löftet ändras bara med appens och policyns ord, aldrig här.
  assert.ok(!BILDTEXTER.some((b: any) => /skickas aldrig/.test(b.text)));
});

test("tipsets bild: kategorin, rubriken och texten, gult bara som yta, ingen vikt 700", () => {
  const b = tipsHtml({ kategori: "sakerhet", rubrik: "Bron fryser först", underrad: "Släpp på gasen <före> bron." });
  assert.ok(b.includes("Bron fryser först") && b.includes("&lt;före&gt;"));
  // Ingen kategorietikett i bilden, och en tom rubrik ger ingen rubrik (Malin 9/12, FÖRSLAG DECISIONS #1086).
  assert.ok(!b.includes(KATEGORIER.sakerhet));
  assert.ok(!tipsHtml({ kategori: "sakerhet", rubrik: "", underrad: "u" }).includes("<h1>"));
  assert.ok(!/color:\s*#FFC94A/i.test(b), "gult som textfärg");
  assert.ok(!/font:\s*700|font-weight:\s*700/.test(b));
  assert.ok(!b.includes("—"));
});

test("tipsen: av, före klockslaget, efter 22, ett om dagen och varannan dag", () => {
  const dag = { takt: "dag", kl: "18:00" }, varannan = { takt: "varannan", kl: "18:00" };
  const kvitto = (tid: string) => ({ typ: "tips", nyckel: "tips:1", pass: "tips", namn: "x", tid });
  assert.match(tipsDags("2026-12-09T17:10:00Z", { takt: "av", kl: "18:00" }, {})!, /avstängda/);
  assert.match(tipsDags("2026-12-09T17:10:00Z", null, {})!, /avstängda/);
  assert.match(tipsDags("2026-12-09T16:50:00Z", dag, {})!, /före 18:00/);        // 17.50 svensk tid
  assert.equal(tipsDags("2026-12-09T17:07:00Z", dag, {}), null);                   // 18.07
  assert.match(tipsDags("2026-12-09T21:07:00Z", dag, {})!, /efter 22/);           // 22.07
  assert.match(tipsDags("2026-12-09T17:37:00Z", dag, { "2026-12-09": [kvitto("2026-12-09T17:07:00Z")] })!, /redan/);
  const igar = { "2026-12-08": [kvitto("2026-12-08T17:07:00Z")] };
  assert.equal(tipsDags("2026-12-09T17:07:00Z", dag, igar), null);
  assert.match(tipsDags("2026-12-09T17:07:00Z", varannan, igar)!, /i går/);
  assert.equal(tipsDags("2026-12-10T17:07:00Z", varannan, igar), null);
});

test("tipsen tar inte dagslägets plats och inget larm", () => {
  const t = { typ: "tips", nyckel: "tips:1", pass: "tips", tid: "2026-11-12T05:00:00Z" };
  const postat = { "2026-11-12": [t, { ...t, tid: "2026-11-12T06:00:00Z" }, { ...t, tid: "2026-11-12T07:00:00Z" }] };
  assert.equal(sparr(postat, "2026-11-12T08:00:00Z"), null);
  assert.equal(sparr(postat, "2026-11-12T08:00:00Z", true), null);
});

test("tipset på X: hela texten när den ryms, annars hela rader och #halkvakt sist", () => {
  assert.equal(textXTips("Kort tips.\n\n#halkvakt"), "Kort tips.\n\n#halkvakt");
  const lang = ["Rad ett.", "x".repeat(200), "y".repeat(100), "#halka #halkvakt"].join("\n");
  const x = textXTips(lang);
  assert.ok(Array.from(x).length <= 280);
  assert.equal(x, "Rad ett.\n" + "x".repeat(200) + "\n\n#halkvakt");
});

// ---------- Inläggens fasta rader, fotot och talet (sql/170, FÖRSLAG DECISIONS #1084) ----------
// @ts-ignore — .mjs utan typer
import { TEXTMALLAR, TEXT, textmallar, fyll } from "../marknadsforing/textmallar.mjs";
// @ts-ignore — .mjs utan typer
import { FOTOVARDAR } from "../marknadsforing/bildmall.mjs";

test("textmallarna: en ändrad rad används, en okänd, för lång eller med främmande fält ignoreras", () => {
  const t = textmallar({ "lank.facebook": "Hämta Halkvakt:", okand: "x", "oberoende": "Data från {kalla} och {hemligt}.",
    "fler": "x".repeat(TEXTMALLAR.find((m: any) => m.nyckel === "fler").max + 1), "taggar.sist": " " });
  assert.equal(t["lank.facebook"], "Hämta Halkvakt:");
  assert.equal(t.oberoende, TEXT.oberoende);
  assert.equal(t.fler, TEXT.fler);
  assert.equal(t["taggar.sist"], TEXT["taggar.sist"]);
  assert.ok(!("okand" in t));
  assert.equal(fyll("{antal} till i {antal}", { antal: 3 }), "3 till i 3");
  // Det ett beslut kräver kan inte skrivas bort: oberoendet (#610) och #halkvakt sist (#622).
  const k = textmallar({ oberoende: "Siffrorna från {kalla}.", "taggar.sist": "#vinter", "x.svans": "Från {kalla}. #halkvakt" });
  assert.deepEqual([k.oberoende, k["taggar.sist"], k["x.svans"]], [TEXT.oberoende, TEXT["taggar.sist"], TEXT["x.svans"]]);
  for (const m of TEXTMALLAR) if (m.krav) assert.match(m.text, new RegExp(m.krav.re, "i"), m.nyckel);
  // Varje standardrad använder bara sina egna fält.
  for (const m of TEXTMALLAR) for (const [, f] of m.text.matchAll(/\{(\w+)\}/g)) assert.ok(f in m.falt, `${m.nyckel}: {${f}}`);
});

test("tipsets bild: fotot bara från bildbankerna, talet med sin källa, fotografen nämnd", () => {
  const foto = "https://images.unsplash.com/photo-1518203441944-e9578e4b1635?w=1080&h=1350&fit=crop&q=80";
  assert.ok(FOTOVARDAR.test(foto));
  assert.ok(!FOTOVARDAR.test("https://example.com/bild.jpg"));
  const eget = "https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/ovningskor.jpg";   // DECISIONS #1146
  assert.ok(FOTOVARDAR.test(eget) && !FOTOVARDAR.test(eget.replace("Axelstar", "nagon")));
  assert.ok(existsSync(new URL("../marknadsforing/foton/ovningskor.jpg", import.meta.url)));
  for (const k of ["dela", "sakerhet"]) assert.ok(!tipsHtml({ kategori: k, rubrik: "R", bakgrund: eget }).includes('class="kant"') && tipsHtml({ kategori: "appen", rubrik: "R" }).includes('class="kant"'));
  assert.ok(!FOTOVARDAR.test('https://images.unsplash.com/x" onerror="y'));
  const b = tipsHtml({ kategori: "sakerhet", rubrik: "Vilt", underrad: "u", bakgrund: foto, bakgrund_av: "K G / Unsplash",
    stat: "72 320", stat_text: "viltolyckor 2025", kalla: "Nationella viltolycksrådet" });
  assert.ok(b.includes(`src="${foto.replace(/&/g, "&amp;")}"`) || b.includes(`src="${foto}"`));
  assert.ok(b.includes("72 320") && b.includes("viltolyckor 2025") && /NATIONELLA VILTOLYCKSRÅDET/.test(b) && b.includes("K G / Unsplash"));
  assert.ok(!tipsHtml({ kategori: "sakerhet", rubrik: "r", underrad: "u", bakgrund: foto, visa_bild: false }).includes("<img"), "bilden avslagen");
  const fel = tipsHtml({ kategori: "sakerhet", rubrik: "r", underrad: "u", bakgrund: "https://example.com/x.jpg" });
  assert.ok(!fel.includes("example.com"), "en okänd värd ritas aldrig");
  assert.ok(!b.includes("—"));
});

test("tipset med filmen Du väljer varningarna har sin egen bild: de fem varningarna och telefonen, inget foto (DECISIONS #1143)", () => {
  const foto = "https://images.unsplash.com/photo-1518203441944-e9578e4b1635?w=1080&h=1350&fit=crop&q=80";
  const t = { kategori: "appen", rubrik: "Du väljer vad <Halkvakt> varnar för", underrad: "Kort text", bakgrund: foto, bakgrund_av: "K G / Unsplash" };
  const b = tipsHtml({ ...t, film: "varningar" });
  for (const ord of ["Du väljer vad &lt;Halkvakt&gt; varnar för", "Olyckor och hinder", "Halt väglag", "Frysrisk", "Vilt", "Fartkameror", "goteborg-start.png"]) assert.ok(b.includes(ord), ord);
  assert.ok(!b.includes("unsplash") && !b.includes("Kort text") && !b.includes("Unsplash"));
  assert.ok(tipsHtml({ ...t, film: "rosten" }).includes("unsplash"), "andra filmer behåller fotot");
});

import { smhiHtml, langdSmhi, stillTid, giltigText, radNyckel, MAX_VARNINGAR } from "../marknadsforing/smhifilm.mjs";

test("SMHI-reelen: alla gällande varningar i samma inlägg, den nya först, och ingen av dem postas igen inom 20 h (DECISIONS #1147)", () => {
  const v = (event: string, omrade: string) => ({ event, niva: "Gul", niva_kod: "YELLOW", omrade });
  const a = v("Snöfall", "Norrbottens län"), b = v("Ishalka", "Skåne län"), hav = v("Isbeläggning", "Norra Östersjöns hav");
  const forst = valjHandelse(LUNCH, bas(LUNCH), { smhi_vinter: [a, b, hav] }, hist(LUNCH), {}, true);
  assert.deepEqual(forst!.alla, ["smhi:Snöfall:Norrbottens län:YELLOW", "smhi:Ishalka:Skåne län:YELLOW"]);
  assert.equal(forst!.film, "smhi");
  const postat = { "2026-11-12": forst!.alla.map((nyckel: string, i: number) => ({ tid: "2026-11-12T08:00:00Z", typ: "smhi", nyckel, kopia: i > 0 })) };
  assert.equal(valjHandelse(LUNCH, bas(LUNCH), { smhi_vinter: [a, b] }, hist(LUNCH), postat, true), null);
  const c = v("Snöfall", "Dalarnas län");
  assert.equal(valjHandelse(LUNCH, bas(LUNCH), { smhi_vinter: [a, b, c] }, hist(LUNCH), postat, true)!.varningar[0].omrade, "Dalarnas län");
});

test("SMHI-reelen: tiderna, rådet, längden och texten (DECISIONS #1147)", () => {
  assert.equal(giltigText("2026-12-14T23:00:00Z", "2026-12-15T09:00:00Z"), "TIS 15 DEC · KL. 00–10");
  assert.equal(giltigText("2026-12-15T11:00:00Z", "2026-12-15T23:00:00Z"), "TIS 15 DEC · KL. 12–24");
  assert.equal(giltigText("2026-12-15T21:30:00Z", "2026-12-16T05:00:00Z"), "TIS 15 DEC KL. 22:30 – ONS 16 DEC KL. 06");
  assert.equal(giltigText("2026-12-15T21:00:00Z", null), "FRÅN TIS 15 DEC KL. 22");
  assert.equal(giltigText(null, null), "GÄLLER TILLS VIDARE");
  assert.deepEqual(["Plötslig ishalka", "Underkylt regn", "Snöfall", "Halka"].map(radNyckel), ["smhi.regn", "smhi.regn", "smhi.sno", "smhi.halka"]);
  assert.equal(langdSmhi(1).toFixed(1), "15.8");
  assert.equal(langdSmhi(5), 22);
  assert.ok(langdSmhi(MAX_VARNINGAR) < 60 && stillTid(5, 4) < 15);
  const konturer = JSON.parse(readFileSync(new URL("../marknadsforing/svep-mall/lanskonturer.json", import.meta.url), "utf8"));
  const v = { event: "Snö<b>", niva: "Orange", omrade: "Gotlands län", start: null, slut: null, geo: { type: "Polygon", coordinates: konturer["9"][0] ? [konturer["9"][0]] : [] } };
  const en = smhiHtml([v], konturer, BILDTEXT), flera = smhiHtml([v, v, v], konturer, BILDTEXT);
  assert.ok(en.includes("ORANGE VARNING FRÅN SMHI") && en.includes("Snö&lt;b&gt;") && !en.includes("Snö<b>") && en.includes("Snö kan göra vägen hal"));
  assert.ok(flera.includes("Varning 3 av 3") && !flera.includes('id="radet"'));
  assert.ok(!en.includes("—"));
});

test("en färdig bild från ytan är hela inlägget: ingen text ritas ovanpå, och bara från vår mapp (DECISIONS #1148)", () => {
  const b = "https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/foton/m1-fardig.jpg";
  const t = { kategori: "sakerhet", rubrik: "Myt", underrad: "u" };
  assert.ok(tipsHtml({ ...t, bakgrund: b }).includes(b) && !tipsHtml({ ...t, bakgrund: b }).includes("Myt"));
  assert.ok(tipsHtml({ ...t, bakgrund: "https://example.com/x-fardig.jpg" }).includes("Myt"));
  const sql = readFileSync(new URL("../sql/201_social_tips_nya_forslag.sql", import.meta.url), "utf8");
  for (const [, f] of sql.matchAll(/foton\/([\w-]+\.jpg)/g)) assert.ok(existsSync(new URL(`../marknadsforing/foton/${f}`, import.meta.url)), f);
});
