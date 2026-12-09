// Halkvakt live (kort #281): vilka län morgoninlägget tar med och hur texten låter.
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-ignore — .mjs utan typer
import { valjLan, rad, bildtext, rubrik, html, attPosta, postasKl } from "../marknadsforing/posta.mjs";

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

test("rubriken följer svensk tid", () => {
  assert.equal(rubrik("2026-11-12T05:30:00Z"), "Halt i morse");
  assert.equal(rubrik("2026-11-12T20:30:00Z"), "Halt i kväll");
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
import { valjHandelse, nyHistorik, lagg, sparr, pass, svepBilder, svepNamn } from "../marknadsforing/posta.mjs";

const L = (kod: number, kort: string, halt: number, kalla: number, yta: number | null = null) =>
  ({ kod, kort, slug: kort.toLowerCase(), halt, vagavsnitt: 40, kalla, kallast: yta === null ? null : { namn: "Station " + kort, yta }, olyckor: 0 });
const lanVid = (nu: string, lan: any[]) => Object.assign(lan, { generatedAt: nu });
const sedda = (h: any, ...kod: number[]) => ({ ...h, forsta: Object.fromEntries(kod.map(k => [k, "2026-10-09"])) });
const MORGON = "2026-11-12T05:50:00Z", LUNCH = "2026-11-12T11:50:00Z", KVALL = "2026-11-12T16:50:00Z";
const bas = (nu: string) => lanVid(nu, [L(25, "Norrbotten", 5, 4, -2), L(1, "Stockholms län", 0, 0)]);
const hist = (nu: string) => sedda(nyHistorik(nu, null, bas(nu)), 25);
const snofall = { smhi_vinter: [{ event: "Snöfall", niva: "Gul", niva_kod: "YELLOW", omrade: "Norrbottens län" }] };

test("passen följer svensk tid", () => {
  assert.deepEqual([MORGON, LUNCH, KVALL].map(pass), ["morgon", "lunch", "kvall"]);
});

test("varje pass utan händelse ger svepinlägget, eller inget när vägarna är fria (DECISIONS #777)", () => {
  assert.equal(valjHandelse(MORGON, bas(MORGON), null, hist(MORGON), {})?.nyckel, "svep:morgon");
  const lunch = valjHandelse(LUNCH, bas(LUNCH), null, hist(LUNCH), {});
  assert.equal(lunch?.nyckel, "svep:lunch");
  assert.match(lunch.text, /^Halkläget kl\. \d\d:\d\d, .+: halka på 5 vägavsnitt i 1 län\. Svep för att se ditt län\.\n\nNorrbotten: halka på 5 av 40 vägavsnitt/);
  assert.match(textX(lunch.textIg), /^Halkläget kl\. \d\d:\d\d, .+: halka på 5 vägavsnitt i 1 län\./, "X behåller siffrorna");
  assert.ok(!lunch.text.includes("—") && !lunch.text.includes("!"));
  const fritt = lanVid(KVALL, [L(25, "Norrbotten", 0, 2), L(1, "Stockholms län", 0, 0)]);
  assert.equal(valjHandelse(KVALL, fritt, null, hist(KVALL), {}), null);
});

test("svepinlägget: ett per pass och dag, högst åtta län, resten räknas (DECISIONS #777)", () => {
  const tva = (nu: string) => lanVid(nu, [L(25, "Norrbotten", 5, 4, -2), L(23, "Jämtland", 2, 3, -1)]);
  const lunchen = { "2026-11-12": [{ tid: LUNCH, nyckel: "svep:lunch", typ: "svep" }] };
  assert.equal(valjHandelse(KVALL, tva(KVALL), null, hist(KVALL), lunchen)?.nyckel, "svep:kvall");
  const igarKvall = { "2026-11-11": [{ tid: "2026-11-11T16:50:00Z", nyckel: "svep:kvall", typ: "svep" }] };
  assert.equal(valjHandelse(KVALL, tva(KVALL), null, hist(KVALL), igarKvall)?.nyckel, "svep:kvall", "i går kväll spärrar inte i kväll");
  const kvallen = { "2026-11-12": [{ tid: "2026-11-12T12:40:00Z", nyckel: "svep:kvall", typ: "svep" }] };
  assert.equal(valjHandelse(KVALL, tva(KVALL), null, hist(KVALL), kvallen), null);
  const tio = lanVid(MORGON, Array.from({ length: 10 }, (_, i) => L(i + 1, "Län " + i, 10 - i, 0)));
  const h = valjHandelse(MORGON, tio, null, sedda(hist(MORGON), ...tio.map((l: any) => l.kod)), {});
  assert.equal(h.lan.length, 8);
  assert.equal(h.fler, 2);
  assert.match(h.text, /halka på 55 vägavsnitt i 10 län/);
  assert.match(h.text, /Halka eller minusgrader även i 2 län till\./);
  const frost = lanVid(MORGON, [L(25, "Norrbotten", 0, 4, -2)]);
  assert.match(valjHandelse(MORGON, frost, null, hist(MORGON), {}).underrad, /^Vägbanan under noll i 1 län\.$/);
});

test("svepinlägget: omslaget numrerar länen, ett kort per län, appen sist", () => {
  const lan = lanVid(MORGON, [L(25, "Norrbotten", 5, 4, -2.4), L(23, "Jämtland", 0, 3, -1)]);
  const h = valjHandelse(MORGON, lan, null, sedda(hist(MORGON), 25, 23), {});
  const str = { lan: [{ kort: "Norrbotten", vagar: [{ vag: "E 10", strackor: [{ plats: "Kiruna - Abisko", halt: true, text: "Mycket besvärligt", info: ["Is"] }] }] }] };
  const b = svepBilder(h, lan, str, MORGON);
  assert.deepEqual(b.map((x: any) => [x.bild, x.nr, x.av]), [["omslag", 1, 4], ["lan", 2, 4], ["lan", 3, 4], ["appen", 4, 4]]);
  assert.deepEqual(b[0].lan.map((l: any) => [l.nr, l.kort]), [[2, "Norrbotten"], [3, "Jämtland"]]);
  assert.equal(b[1].hazard, "Halka");
  assert.deepEqual(b[1].roads, [{ road: "E10", stretch: "Kiruna–Abisko" }]);
  assert.equal(b[2].hazard, "Frysrisk", "bara stationer under noll: aldrig halka");
  assert.equal(svepNamn("2026-11-12-morgon", 0), "2026-11-12-morgon-01");
});

test("SMHI-varning för snö vinner över höstens första; vind till havs räknas inte", () => {
  const lan = lanVid(LUNCH, [L(23, "Jämtland", 3, 0), ...bas(LUNCH)]);
  assert.equal(valjHandelse(LUNCH, lan, snofall, hist(LUNCH), {}, true)?.typ, "smhi");
  const hav = { smhi_vinter: [{ event: "Medelvind till havs", niva: "Gul", niva_kod: "YELLOW", omrade: "Norra Östersjön" }] };
  assert.equal(valjHandelse(LUNCH, lan, hav, hist(LUNCH), {}, true)?.typ, "forsta");
});

// Larmen (DECISIONS #627): prövas bara i larmkollen, räknas inte mot dagens tre, högst fyra per dygn.
test("larmen: bara i larmkollen, utanför dagens tre, högst fyra per dygn", () => {
  const lan = lanVid(LUNCH, [L(23, "Jämtland", 3, 0), ...bas(LUNCH)]);
  const p = (tid: string, typ: string, nyckel = typ + tid) => ({ tid, nyckel, typ });
  assert.equal(valjHandelse(LUNCH, lan, snofall, hist(LUNCH), {})?.typ, "svep", "dagslägets pass tar inga larm");
  const tre = { "2026-11-12": [p("2026-11-12T00:10:00Z", "svep"), p("2026-11-12T05:20:00Z", "forandring"), p("2026-11-12T11:30:00Z", "kallaste")] };
  const v = valjHandelse(LUNCH, lan, snofall, hist(LUNCH), tre, true);
  assert.equal(v?.typ, "smhi", "dagens tre stoppar inte ett larm");
  assert.equal(v?.pass, "live");
  const fyra = { "2026-11-12": ["00", "03", "06", "09"].map(h => p(`2026-11-12T${h}:00:00Z`, "smhi")) };
  assert.match(sparr(fyra, LUNCH, true), /redan 4 larm/);
  assert.equal(valjHandelse(LUNCH, lan, snofall, hist(LUNCH), fyra, true), null);
  assert.equal(sparr(fyra, LUNCH), null, "larmen tar ingen av dagslägets platser och startar inte fyratimmarsspärren");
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

test("stor förändring: fördubbling med minst +10, eller två nya län; samma tid i går krävs", () => {
  const igar = "2026-11-11T11:50:00Z";
  const h = lagg(hist(igar), igar, lanVid(igar, [L(25, "Norrbotten", 6, 4, -2), L(24, "Västerbotten", 0, 0), L(22, "Västernorrland", 0, 0)]));
  const h2 = sedda(h, 25, 24, 22);
  const vaxt = lanVid(LUNCH, [L(25, "Norrbotten", 17, 9, -2)]);
  assert.equal(valjHandelse(LUNCH, vaxt, null, h2, {})?.typ, "forandring");
  const lite = lanVid(LUNCH, [L(25, "Norrbotten", 15, 9, -2)]);   // 15 < 2 × 6 + … : fördubblat men bara +9
  assert.equal(valjHandelse(LUNCH, lite, null, h2, {})?.typ, "svep");
  const nya = lanVid(LUNCH, [L(25, "Norrbotten", 6, 4, -2), L(24, "Västerbotten", 1, 0), L(22, "Västernorrland", 1, 0)]);
  assert.equal(valjHandelse(LUNCH, nya, null, h2, {})?.typ, "forandring");
  assert.equal(valjHandelse(LUNCH, vaxt, null, sedda(hist(LUNCH), 25), {})?.typ, "svep");   // ingen bild från i går
});

test("höstens kallaste: minst 0,5 °C under förra lägsta och högst −3 °C, utan avstånd i texten", () => {
  const h = { ...hist(LUNCH), kallaste: { yta: -4, namn: "Allejaur", kort: "Norrbotten" } };
  const kall = lanVid(LUNCH, [L(25, "Norrbotten", 5, 4, -4.6)]);
  const v = valjHandelse(LUNCH, kall, null, h, {});
  assert.equal(v?.typ, "kallaste");
  assert.ok(!/\bkm\b|\bmeter\b|framför|längre fram/.test(v.text));
  assert.equal(valjHandelse(LUNCH, lanVid(LUNCH, [L(25, "Norrbotten", 5, 4, -4.4)]), null, h, {})?.typ, "svep");
  const mild = { ...h, kallaste: { yta: -2, namn: "X", kort: "Norrbotten" } };
  assert.equal(valjHandelse(LUNCH, lanVid(LUNCH, [L(25, "Norrbotten", 5, 4, -2.8)]), null, mild, {})?.typ, "svep");
});

test("veckan: söndag kväll med minst fem dagars historik", () => {
  const sondag = "2026-11-15T16:50:00Z";
  let h = hist("2026-11-09T16:50:00Z");
  for (let i = 0; i < 6; i++) {
    const t = new Date(Date.parse("2026-11-09T16:50:00Z") + i * 864e5).toISOString();
    h = lagg(h, t, lanVid(t, [L(25, "Norrbotten", i * 3, 2, -1 - i)]));
  }
  const tyst = lanVid(sondag, [L(25, "Norrbotten", 0, 0)]);
  assert.equal(valjHandelse(sondag, tyst, null, h, {})?.typ, "vecka");
  assert.equal(valjHandelse("2026-11-14T16:50:00Z", tyst, null, h, {}), null);   // lördag
});

test("spärrarna: tre per dygn, fyra timmar isär, samma nyckel inte inom 20 h", () => {
  const p = (tid: string, nyckel = "x") => ({ tid, nyckel, typ: "x" });
  assert.match(sparr({ "2026-11-12": [p("2026-11-12T00:10:00Z"), p("2026-11-12T04:20:00Z"), p("2026-11-12T08:30:00Z")] }, "2026-11-12T13:00:00Z"), /redan 3/);
  assert.match(sparr({ "2026-11-12": [p("2026-11-12T08:30:00Z")] }, LUNCH), /mindre än 4 h/);
  assert.equal(sparr({ "2026-11-12": [p("2026-11-12T05:50:00Z")] }, LUNCH), null);
  const lan = lanVid(LUNCH, [L(23, "Jämtland", 3, 0), ...bas(LUNCH)]);
  const igar = { "2026-11-11": [{ tid: "2026-11-11T20:00:00Z", nyckel: "forsta:23", typ: "forsta" }] };
  assert.equal(valjHandelse(LUNCH, lan, null, hist(LUNCH), igar, true), null);
  // 16/10 skrevs ett enda kvitto per dag, inte en lista; det läses fortfarande och räknas mot fyratimmarsspärren
  assert.equal(valjHandelse(MORGON, bas(MORGON), null, hist(MORGON), { "2026-11-12": { tid: "2026-11-12T03:30:00Z" } }), null);
  // 17/10: gårdagens kvällsinlägg kl. 22 tystade morgonlistan. Morgonens svepinlägg spärras bara av ett samma morgon.
  assert.equal(valjHandelse(MORGON, bas(MORGON), null, hist(MORGON), { "2026-11-11": { tid: "2026-11-11T21:14:00Z" } })?.typ, "svep");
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
test("bilden: gul yta bara för SMHI-varning och höstens första, inga andra färger, ingen vikt 700", () => {
  const lan = [l("Norrbotten", 4, 6, { kallast: { namn: "Avvakko", yta: -3.4 } })];
  const morgon = html({ typ: "lista", etikett: "Halkläget kl. 06:45", rubrik: "Halt i morse", underrad: "lördag 17 oktober", lan });
  const smhi = html({ typ: "smhi", etikett: "SMHI-varning", rubrik: "Varning för väglaget", underrad: "Halkläget kl. 06:45",
    varning: { niva: "Gul varning", event: "Halka", omrade: "Norrbottens län", fler: 0 }, lan });
  const kall = html({ typ: "kallaste", etikett: "Höstens kallaste", rubrik: "Kallaste vägbanan i höst", underrad: "Avvakko",
    lyft: { stort: "−8,4°", liten: "på vägbanan" }, lan });
  assert.match(smhi, /<body class="live">/);
  for (const b of [morgon, kall]) {
    assert.match(b, /<body class="">/);
    assert.ok(!/color:\s*(#FFC94A|var\(--gul\))/i.test(b), "gult som textfärg");
  }
  for (const b of [morgon, smhi, kall]) {
    assert.ok(!/9AD8FF/i.test(b), "isblått finns inte i guiden");
    assert.ok(!/font:\s*700|font-weight:\s*700/.test(b), "rubriker är 600");
    assert.ok(!b.includes("—"), "inga långa tankstreck");
  }
});

// X (DECISIONS #645): the text carries no address (a link costs about thirteen times as much) and fits 280 characters.
import { textX, signatur } from "../marknadsforing/posta.mjs";
import { readFileSync, readdirSync, existsSync } from "node:fs";

test("textX: no address, at most 280 characters, the tail and source kept, whole lines only", () => {
  const dir = new URL("../marknadsforing/inlagg/", import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith(".json"))) {
    const d = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    if (!d.textIg) continue;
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

test("utkastet postas på minut 50 i samma timme som det ritades", () => {
  assert.equal(postasKl("2026-11-20T04:20:31.000Z"), "2026-11-20T04:50:00.000Z");
});

// ---------- Bildernas ord och tipsen (DECISIONS #1082) ----------
// @ts-ignore — .mjs utan typer
import { BILDTEXTER, BILDTEXT, bildtexter, tipsHtml, KATEGORIER } from "../marknadsforing/bildmall.mjs";
import { tipsDags, textXTips } from "../marknadsforing/posta.mjs";

test("bildens ord: ett ändrat ord står i bilden, ett okänt, tomt eller för långt ord ignoreras", () => {
  const t = bildtexter({ appraden: "Ladda ner appen", "smhi.rubrik": " ", okand: "x", "svep.uppmaning": "x".repeat(31) });
  assert.equal(t.appraden, "Ladda ner appen");
  assert.equal(t["smhi.rubrik"], BILDTEXT["smhi.rubrik"]);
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
  assert.ok(iMallen.length >= 7);
  for (const [, nyckel, standard] of iMallen) assert.equal(standard, BILDTEXT[nyckel], nyckel);
  // Löftet ändras bara med appens och policyns ord, aldrig här.
  assert.ok(!BILDTEXTER.some((b: any) => /skickas aldrig/.test(b.text)));
});

test("tipsets bild: kategorin, rubriken och texten, gult bara som yta, ingen vikt 700", () => {
  const b = tipsHtml({ kategori: "sakerhet", rubrik: "Bron fryser först", underrad: "Släpp på gasen <före> bron." });
  assert.ok(b.includes(KATEGORIER.sakerhet) && b.includes("Bron fryser först") && b.includes("&lt;före&gt;"));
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

test("tipsen tar ingen av dagslägets tre platser och inget larm", () => {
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
  // Halkvakts egna bilder (FÖRSLAG DECISIONS #1085), bara ur marknadsforing/bakgrunder på main.
  assert.ok(FOTOVARDAR.test("https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/bakgrunder/bron-svartvit.jpg"));
  assert.ok(!FOTOVARDAR.test("https://raw.githubusercontent.com/Axelstar/halkvakt/gren/marknadsforing/bakgrunder/x.jpg"));
  assert.ok(!FOTOVARDAR.test("https://raw.githubusercontent.com/annan/halkvakt/main/marknadsforing/bakgrunder/x.jpg"));
  assert.ok(existsSync(new URL("../marknadsforing/bakgrunder/bron-svartvit.jpg", import.meta.url)));
  assert.ok(!FOTOVARDAR.test('https://images.unsplash.com/x" onerror="y'));
  const b = tipsHtml({ kategori: "sakerhet", rubrik: "Vilt", underrad: "u", bakgrund: foto, bakgrund_av: "K G / Unsplash",
    stat: "72 320", stat_text: "viltolyckor 2025", kalla: "Nationella viltolycksrådet" });
  assert.ok(b.includes(`src="${foto.replace(/&/g, "&amp;")}"`) || b.includes(`src="${foto}"`));
  assert.ok(b.includes("72 320") && b.includes("viltolyckor 2025") && /NATIONELLA VILTOLYCKSRÅDET/.test(b) && b.includes("K G / Unsplash"));
  const fel = tipsHtml({ kategori: "sakerhet", rubrik: "r", underrad: "u", bakgrund: "https://example.com/x.jpg" });
  assert.ok(!fel.includes("example.com"), "en okänd värd ritas aldrig");
  assert.ok(!b.includes("—"));
});
