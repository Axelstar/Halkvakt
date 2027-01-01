// Länssidorna (kort #281, DECISIONS #458): vad sidan säger ska vara vad källorna säger, och "halt" ska betyda det motorn menar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arHalt, byggLanssidor, sitemapMed, sitemapDatum, medBlock, medId, lsLankar, lsStartsida, lsKartsida, lsNaraStationer, LS_NARA_KM, lsOrtVagar, lsAvsnittKm, LS_NARA_AVSNITT_KM, LS_FORBI_KM, sidAdresser, vagNyckel, vagvarningar, LAN, VAGAR, ORTER, ortSlug, ortAdress, SIDBAS, PENDLING, STRAK } from "../publish/lanssidor.ts";
import { buildMapData, VAGLAG_TID_SQL } from "../publish/map-core.ts";
import type { Q } from "../publish/snapshot-core.ts";

const NOW = new Date("2026-11-20T06:30:00Z");

test("länssidorna: halt är motorns halt — kod ≥ 2 eller halkord, och 'fläckvis Våt' är inte is", () => {
  assert.equal(arHalt(2, []), true);
  assert.equal(arHalt(1, ["Is"]), true);
  assert.equal(arHalt(1, ["Nysnö"]), true, "stammen räknas inuti ord, som i motorn");
  assert.equal(arHalt(1, ["fläckvis Våt"]), false, "'is' inuti ett ord är ingen is");
  assert.equal(arHalt(1, ["Moddsträngar"]), true, "modden är halt, som i motorn (DECISIONS #915)");
  assert.equal(arHalt(1, ["Torrt"]), false);
  assert.equal(arHalt(null, []), false);
  // Samma tecken som motorn — kontraktsgrinden vaktar också, men provet säger det där felet syns.
  const motor = readFileSync(new URL("../engine/src/engine.ts", import.meta.url), "utf8");
  const sida = readFileSync(new URL("../publish/lanssidor.ts", import.meta.url), "utf8");
  for (const namn of ["SLIPPERY_INFO", "SLIPPERY_STAM"]) {
    const rad = (s: string) => s.match(new RegExp(`const ${namn} = (.*);`))?.[1];
    assert.ok(rad(motor) && rad(motor) === rad(sida), `${namn} som i motorn`);
  }
});

test("länssidorna: 21 län och en översikt, svaret ur källorna, Trafikverkets text escapad, minus och komma på svenska", () => {
  const sidor = byggLanssidor({
    vaglag: [
      { code: 3, text: "Mycket besvärligt", info: ["Is", "<b>"], road: "E 6", plats: "E 6 Malmö - Lund", lan: 12 },
      { code: 1, text: "Normalt", info: ["fläckvis Våt"], road: "Väg 108", plats: "Väg 108 Lund - Staffanstorp", lan: 12 },
      { code: 1, text: "Normalt", info: ["Torrt"], road: "E 4", plats: null, lan: 1 },
    ],
    stationer: [
      { name: "Lund", yta: -1.5, fukt: true, lan: 12, vag: "E 6" }, { name: "Malmö", yta: 0.4, fukt: false, lan: 12 },
      { name: "Sthlm", yta: 2.1, fukt: false, lan: 1 },
    ],
    olyckor: [{ road: "E22", start: "2026-11-20T05:10:00Z", allvar: "Stor påverkan", lan: 12 }],   // olyckornas form: utan mellanslag
    now: NOW,
  });
  assert.equal(Object.keys(sidor).length, 31 + ORTER.length + 4 * LAN.length + 2 * Object.keys(STRAK).length + 1,
    "översikten, 21 län, 6 vägar, orterna, varningssidan, widgetens datafil, vägrutans, Datawrapper-tabellerna (vägar och hela läget per län, pendling per stråk) och strak.json");
  assert.deepEqual(Object.keys(sidor).filter((p) => p !== "lan/index.html" && !p.startsWith("data/")).sort(),
    ["varningar/index.html", ...LAN.map((l) => `lan/${l.slug}/index.html`), ...VAGAR.map((v) => `vag/${v.slug}/index.html`),
      ...ORTER.map((o) => `ort/${ortAdress(o)}/index.html`)].sort());
  // 29/10: orten Uppsala har egen sida med titeln "Halka i Uppsala idag", så länssidan säger "län" — två sidor, två titlar.
  assert.ok(sidor["lan/uppsala/index.html"].includes("<title>Halka i Uppsala län idag:"), "länet när en ort bär namnet");
  assert.ok(sidor["lan/stockholm/index.html"].includes("<title>Halka i Stockholms län idag:"), "länet när en ort bär namnet");
  assert.ok(sidor["lan/sodermanland/index.html"].includes("<title>Halka i Södermanland idag:"), "utan län när ingen ort bär namnet");
  const titlar = Object.entries(sidor).filter(([p]) => p.endsWith(".html")).map(([, h]) => h.match(/<title>(.*?)<\/title>/)![1]);
  assert.equal(new Set(titlar).size, titlar.length, "ingen titel används av två sidor");
  const skane = sidor["lan/skane/index.html"];
  assert.ok(skane.includes("<title>Halka i Skåne idag: väglag och trafikläget just nu | Halkvakt</title>"), "sökorden först, som folk skriver dem (28/10)");
  assert.ok(skane.includes(`<meta name="description" content="Kl. 07:30: halka eller vinterväglag på 1 av 2 vägavsnitt i Skåne län, kallast −1,5 °C vid Lund. Trafikverkets väglag, vägtemperatur och olyckor, uppdaterat var 30:e minut.">`), "dagens siffror i sökträffen");
  assert.ok(skane.includes(`<link rel="canonical" href="${SIDBAS}/lan/skane/">`));
  assert.ok(skane.includes("Kl. 07:30 rapporterar Trafikverket halka eller vinterväglag på 1 av länets 2 vägavsnitt."), "fläckvis Våt räknas inte");
  assert.ok(skane.includes("1 mätstation visar vägbana på 0 °C eller kallare, kallast −1,5 °C vid Lund."));
  assert.ok(skane.includes("E6 Malmö–Lund: Mycket besvärligt, Is, &lt;b&gt;"), "Trafikverkets ord, escapade, med vägen som #882 skriver den");
  assert.ok(!skane.includes(">E 6 Malmö - Lund"), "Trafikverkets råa sträcknamn visas aldrig i texten (#882); kartans skript matchar fortfarande på det");
  assert.ok(skane.includes("Lund: −1,5 °C, nederbörd eller fukt rapporteras") && !skane.includes("Malmö: 0,4"));
  assert.ok(!skane.includes("—"), "inga långa tankstreck (varumärkesguiden)");
  assert.ok(skane.includes("E22, sedan 20 nov. 06:10 (Stor påverkan)"), "svensk tid, vinter +1");
  assert.ok(skane.includes("Uppdaterad 20 nov. 07:30"));
  assert.ok(skane.includes(`<li><b>E6</b><span class="halt">Halka eller vinterväglag på 1 av 1 sträcka</span> · vägbanan −1,5 °C vid Lund<small>Malmö–Lund</small></li>`),
    "stora vägar: vägens namn som folk skriver det, läget och sträckans orter (DECISIONS #722)");
  assert.ok(!skane.includes("<li><b>väg 108</b>"), "en länsväg utan halka står inte i listan, bara E-vägar, riksvägar och vägar med halka");
  assert.ok(skane.includes("<h2>Pendla i Skåne</h2>") && skane.includes("E6 går mellan Malmö, Lund och Helsingborg"));
  assert.ok(skane.includes(`"@type":"FAQPage"`) && skane.includes("<h3>Hur ofta uppdateras väglaget i Skåne län?</h3>"), "frågorna syns och står som FAQPage");
  assert.ok(skane.includes(`HALT=new Set(["E 6 Malmö - Lund"])`), "kartan får de hala sträckorna härifrån, samma regel som texten");
  assert.ok(LAN.every((l) => PENDLING[l.slug]), "pendlingen är skriven för alla 21 län");
  const sthlm = sidor["lan/stockholm/index.html"];
  assert.ok(sthlm.includes(`content="Kl. 07:30: ingen halka på 1 vägavsnitt i Stockholms län, ingen mätstation under noll.`));
  assert.ok(sthlm.includes("Kl. 07:30 rapporterar Trafikverket ingen halka på länets 1 vägavsnitt just nu. Ingen mätstation i länet visar vägbana under noll."));
  assert.ok(sthlm.includes("Trafikverket rapporterar ingen pågående olycka i länet."));
  const oversikt = sidor["lan/index.html"];
  assert.ok(oversikt.includes("<title>Halka och väglag i Sverige just nu, län för län | Halkvakt</title>"));
  assert.ok(oversikt.includes(`content="Kl. 07:30: halka eller vinterväglag i 1 av 21 län, kallast −1,5 °C vid Lund.`));
  assert.ok(oversikt.includes(`<tr><td><a href="skane/">Skåne län</a></td><td>1 av 2</td><td>1</td><td>1</td><td><a class="lank-mono" href="../karta.html?lan=skane">Karta →</a></td></tr>`));
  const json = JSON.parse(sidor["data/lan.json"]);
  assert.equal(json.generated_at, NOW.toISOString());
  assert.deepEqual(json.lan.find((l: any) => l.slug === "skane"), { kod: 12, namn: "Skåne län", kort: "Skåne", slug: "skane", halt: 1, vagavsnitt: 2, kalla: 1, kallast: { namn: "Lund", yta: -1.5 }, olyckor: 1 });
  assert.equal(json.lan.find((l: any) => l.slug === "stockholm").kallast, null);
  assert.equal(json.lan.length, 21); assert.equal(json.vag.length, 6);
  for (const [p, html] of Object.entries(sidor)) if (!p.startsWith("data/")) assert.ok(!/undefined|NaN|null/.test(html), `${p}: inget tomt läckte ut`);
});

// Vägsidorna (#458, "vägsidorna sedan"): väglaget skriver "E 6" och "Väg 40", olyckorna "E22" — samma väg ska mötas.
test("vägsidorna: vägnumret utan form, vägens sträckor i alla län, stationen vid vägen och olyckan på den", () => {
  assert.deepEqual(["E 4", "E4", "Väg 40", "väg 274", null].map(vagNyckel), ["e4", "e4", "40", "274", ""]);
  const sidor = byggLanssidor({
    vaglag: [
      { code: 3, text: "Mycket besvärligt", info: ["Is"], road: "E 6", plats: "E 6 Malmö - Lund", lan: 12 },
      { code: 1, text: "Normalt", info: [], road: "E 6", plats: "E 6 Kungälv - Uddevalla", lan: 14 },
      { code: 2, text: "Besvärligt", info: [], road: "Väg 40", plats: "Väg 40 Borås - Ulricehamn", lan: 14 },
    ],
    stationer: [{ name: "Lund", yta: -1.5, fukt: false, lan: 12, vag: "E 6" }, { name: "Borås", yta: -0.5, fukt: false, lan: 14, vag: "Väg 40" },
      { name: "Kall men vid en annan väg", yta: -4, fukt: false, lan: 12, vag: "Väg 108" }],
    olyckor: [{ road: "E6", start: "2026-11-20T05:10:00Z", allvar: null, lan: 14 }],
    now: NOW,
  });
  const e6 = sidor["vag/e6/index.html"];
  assert.ok(e6.includes("<title>Väglag E6 idag: halka och trafikläget just nu | Halkvakt</title>"));
  assert.ok(e6.includes(`content="Kl. 07:30: halka eller vinterväglag på 1 av 2 vägavsnitt på E6, kallast −1,5 °C vid Lund.`));
  assert.ok(e6.includes("Kl. 07:30 rapporterar Trafikverket halka eller vinterväglag på 1 av E6:s 2 vägavsnitt. 1 mätstation visar vägbana på 0 °C eller kallare, kallast −1,5 °C vid Lund."));
  assert.ok(e6.includes("Skåne: E6 Malmö–Lund: Mycket besvärligt, Is") && !e6.includes("E6 Kungälv–Uddevalla:"), "bara det hala listas, med länet");
  // Vägen län för län (29/10): varje län med sina sträckor och länken dit, orterna längs vägen och frågorna.
  assert.ok(e6.includes(`<h2>E6 län för län</h2>`));
  assert.ok(e6.includes(`<li><b><a href="../../lan/skane/">Skåne</a></b><span class="halt">Halka eller vinterväglag på 1 av 1 sträcka</span> · vägbanan −1,5 °C vid Lund<small>Malmö–Lund</small></li>`));
  assert.ok(e6.includes(`<li><b><a href="../../lan/vastra-gotaland/">Västra Götaland</a></b>Ingen halka rapporterad på 1 sträcka<small>Kungälv–Uddevalla</small></li>`));
  assert.ok(e6.includes(`<h2>Orter längs E6</h2>`) && e6.includes(`<a href="../../ort/malmo/">Malmö</a>`) && e6.includes(`<a href="../../ort/uddevalla/">Uddevalla</a>`));
  assert.ok(e6.includes("Hur ofta uppdateras väglaget på E6?") && e6.includes(`"@type":"FAQPage"`));
  assert.ok(e6.includes("Skåne: Lund: −1,5 °C") && !e6.includes("Kall men vid en annan väg"));
  assert.ok(e6.includes("Västra Götaland: sedan 20 nov. 06:10"), "olyckan 'E6' möter väglagets 'E 6'");
  const rv40 = sidor["vag/rv40/index.html"];
  // Väg 40 överallt, också i titeln (DECISIONS #882 a); adressen rv40 ligger kvar.
  assert.ok(rv40.includes("Är det halt på väg 40 just nu?") && rv40.includes("1 av väg 40:s 1 vägavsnitt"));
  assert.ok(rv40.includes("Trafikverket rapporterar ingen pågående olycka på väg 40."));
  assert.ok(rv40.includes("<title>Väglag väg 40 idag: halka och trafikläget just nu | Halkvakt</title>"));
  assert.ok(!/[Rr]iksväg 40|Rv ?40/.test(rv40.replace(/rv40\//g, "")), "ingen riksväg 40 eller Rv40 i texten, bara i adressen");
  assert.ok(sidor["lan/index.html"].includes(`<tr><td><a href="../vag/e6/">E6</a></td><td>1 av 2</td><td>1</td><td>1</td><td></td></tr>`));
  assert.ok(sidor["lan/skane/index.html"].includes(`<a href="../../vag/e4/">E4</a>`), "länssidorna länkar till vägarna");
  for (const [p, html] of Object.entries(sidor)) if (!p.startsWith("data/")) assert.ok(!/undefined|NaN|null/.test(html), `${p}: inget tomt läckte ut`);
  // Datamängden bär description och creator (29/10): Search Console fällde sidorna utan dem.
  const ld = JSON.parse(e6.match(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema.org","@type":"WebPage".*?)<\/script>/)![1]);
  assert.equal(ld.isBasedOn["@type"], "Dataset");
  assert.ok(ld.isBasedOn.description.length > 50);
  assert.deepEqual(ld.isBasedOn.creator, { "@type": "Organization", name: "Trafikverket", url: "https://www.trafikverket.se/" });
});

test("sitemapen (3/11): lastmod flyttas bara när sidans läge ändras, inte vid varje omskrivning", () => {
  const data = (yta: number) => ({ vaglag: [{ code: 3, text: "Mycket besvärligt", info: ["Is"], road: "E 6", plats: "E 6 Malmö - Lund", lan: 12 }],
    stationer: [{ name: "Lund", yta, fukt: false, lan: 12, vag: "E 6" }], olyckor: [] });
  const t1 = new Date("2026-11-20T06:30:00Z"), t2 = new Date("2026-11-20T07:00:00Z"), t3 = new Date("2026-11-20T07:30:00Z");
  const axel = `<urlset>\n  <url><loc>${SIDBAS}/</loc><lastmod>2026-10-28</lastmod></url>\n  <url><loc>${SIDBAS}/lan/skane/</loc><lastmod>2026-10-28</lastmod><changefreq>hourly</changefreq></url>\n</urlset>\n`;
  const xml0 = sitemapMed(axel, sidAdresser())!;
  const a = sitemapDatum(xml0, byggLanssidor({ ...data(-1.5), now: t1 }), {}, t1);
  const urls = a.xml.match(/<url>[\s\S]*?<\/url>/g)!;
  assert.equal(urls.filter((u) => /<lastmod>/.test(u)).length, urls.length, "varje adress har ett datum");
  assert.ok(a.xml.includes(`<loc>${SIDBAS}/</loc><lastmod>2026-10-28</lastmod>`), "Axels handskrivna sidor orörda");
  assert.ok(a.xml.includes(`<loc>${SIDBAS}/lan/skane/</loc><lastmod>2026-11-20T06:30:00+00:00</lastmod><changefreq>hourly</changefreq>`), "det gamla datumet ersatt, resten av raden kvar");
  assert.equal((a.xml.match(new RegExp(`${SIDBAS}/lan/skane/</loc><lastmod>`, "g")) ?? []).length, 1, "ett datum per adress");
  // Samma läge en halvtimme senare: inget datum flyttas, fast klockslaget i sidan är nytt.
  const b = sitemapDatum(a.xml, byggLanssidor({ ...data(-1.5), now: t2 }), a.andrade, t2);
  assert.equal(b.xml, a.xml);
  // Kallaste stationen ändras: Skåne, Malmö, Lund, E6 och översikten flyttas; Norrbotten står kvar.
  const c = sitemapDatum(b.xml, byggLanssidor({ ...data(-2.1), now: t3 }), b.andrade, t3);
  const datum = (x: string, sida: string) => x.match(new RegExp(`${SIDBAS}/${sida}</loc><lastmod>([^<]*)`))![1];
  assert.equal(datum(c.xml, "lan/skane/"), "2026-11-20T07:30:00+00:00");
  assert.equal(datum(c.xml, "vag/e6/"), "2026-11-20T07:30:00+00:00");
  assert.equal(datum(c.xml, "lan/norrbotten/"), "2026-11-20T06:30:00+00:00");
  // En sida som inte byggdes den här gången behåller sitt datum och sitt läge.
  const d = sitemapDatum(c.xml, {}, c.andrade, t3);
  assert.equal(d.xml, c.xml);
  assert.deepEqual(d.andrade, c.andrade);
});

test("länkarna (3/11): /lan/ och startsidans block når varje län, ort och väg, varningarna och guiden", () => {
  const sidor = byggLanssidor({ vaglag: [], stationer: [], olyckor: [], now: NOW });
  for (const [html, rot] of [[sidor["lan/index.html"], "../"], [lsLankar(""), ""]] as const) {
    for (const o of ORTER) assert.ok(html.includes(`href="${rot}ort/${ortAdress(o)}/"`), `${rot || "start"}: ${o.namn}`);
    for (const l of LAN) assert.ok(html.includes(`href="${rot}lan/${l.slug}/"`), `${rot || "start"}: ${l.kort}`);
    for (const v of VAGAR) assert.ok(html.includes(`href="${rot}vag/${v.slug}/"`), `${rot || "start"}: ${v.namn}`);
    for (const x of ["varningar/", "nar-blir-det-halt.html", "app-som-varnar-for-halka.html"]) assert.ok(html.includes(`href="${rot}${x}"`));
  }
  const start = "<main>\n<!-- hv:lankar -->\ngammalt\n<!-- /hv:lankar -->\n</main>";
  const ny = medBlock(start, "lankar", lsLankar(""))!;
  assert.ok(ny.startsWith("<main>\n<!-- hv:lankar -->\n<ul") && ny.endsWith("<!-- /hv:lankar -->\n</main>") && !ny.includes("gammalt"));
  assert.equal(medBlock(ny, "lankar", lsLankar("")), null, "oförändrat: inget att skriva");
  assert.equal(medBlock("<main></main>", "lankar", "x"), null, "utan markörer rörs sidan inte");
});

test("länssidorna: sitemapen får de adresser som saknas, en gång, och Axels rader står kvar", () => {
  // Utan namnrymdens adress: beroendekartan läser varje värd i koden, och sitemapMed bryr sig inte om den.
  const axel = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset>\n  <url><loc>${SIDBAS}/</loc></url>\n</urlset>\n`;
  const ny = sitemapMed(axel, sidAdresser())!;
  assert.equal((ny.match(/<url>/g) ?? []).length, 30 + ORTER.length, "Axels 1 + översikten + varningssidan + 21 län + 6 vägar + orterna");
  assert.ok(ny.startsWith(axel.slice(0, axel.lastIndexOf("</urlset>"))) && ny.endsWith("</urlset>\n"), "Axels del orörd, slutet kvar");
  assert.equal(sitemapMed(ny, sidAdresser()), null, "andra varvet: inget att skriva");
  assert.equal(sitemapMed("<html>inte en sitemap</html>", sidAdresser()), null, "en fil utan </urlset> rörs inte");
});

test("kartkärnan: med appens väderpunkter skrivs länssidorna; stationen får närmaste sträckans län, utan dem inga sidor", async () => {
  const q: Q = async (text) => {
    if (text.includes("CROSS JOIN LATERAL")) return [{ station_id: "W1", name: "Kiruna", lan: "25" }, { station_id: "W9", name: "Varm", lan: "1" }];
    if (text.includes("FROM road_conditions")) return [
      { segment_id: "S1", condition_code: "2", condition_text: "Besvärligt", condition_info: ["Is"], road_number: "E10",
        location_text: "Kiruna", modified_time: "2026-11-20T06:00:00Z", lan: "25", g: { type: "LineString", coordinates: [[20.2, 67.8], [20.3, 67.9]] } },
    ];
    // De varmare stationerna (9/11): W9 vid Stockholm på 5,1 °C, och W1 en gång till, som appens lista redan bär.
    if (text.includes("surface_temp_c > 3")) return [{ station_id: "W9", surface_temp_c: 5.1, rain: false, snow: false, lon: 18.05, lat: 59.32 },
      { station_id: "W1", surface_temp_c: 4, rain: false, snow: false, lon: 20.25, lat: 67.85 }];
    if (text.includes("FROM weather_latest")) return [];
    if (text.includes("FROM deviations")) return [
      { land: "SE", deviation_id: "D1", message_type: "Olycka", message: "x", severity_text: null, road_number: "E10", start_time: new Date("2026-11-20T05:00:00Z"), g: null, lan: "25" },
      { land: "FI", deviation_id: "F1", message_type: "Onnettomuus", message: "x", severity_text: null, road_number: "4", start_time: "2026-11-20T05:00:00Z", g: null, lan: null },
    ];
    if (text.includes("FROM cameras")) return [];
    if (text.includes("FROM polisen_events")) return [{ dygn: "0", vecka: "0", vanligast: null }];
    if (text.includes("FROM smhi_warnings")) return [];
    if (text.includes("FROM waitlist")) return [{ n: 0 }];
    throw new Error("okänd fråga: " + text.slice(0, 60));
  };
  const utan = await buildMapData(q, { now: NOW });
  assert.equal(utan.sidor, null, "utan appens väderpunkter skrivs inga sidor (Node-vägen)");
  const med = await buildMapData(q, { now: NOW, appVader: [{ id: "W1", yta: -3.2, fukt: false }, { id: "W2", yta: -9, fukt: false }] });
  const nb = med.sidor!["lan/norrbotten/index.html"];
  // Tiden läst (#897, R5) men utan början för sträckan: den räknas som vinterväglag, som i lan.json och rutan.
  assert.ok(nb.includes("rapporterar Trafikverket ingen ny halkrisk det senaste dygnet, och vinterväglag på 1 av länets 1 vägavsnitt, som har varit halt längre än ett dygn."));
  assert.ok(nb.includes("Kiruna: −3,2 °C"), "W1 hör till Norrbotten via närmaste sträcka");
  assert.ok(!Object.values(med.sidor!).some((h) => h.includes("−9,0")), "W2 saknar län (ingen sträcka inom 20 km) och står inte på någon sida");
  assert.ok(nb.includes("E10, sedan 20 nov. 06:00"), "olyckan ur Date, i svensk tid");
  assert.ok(med.sidor!["ort/stockholm/index.html"].includes("Vägväderstationen inom 30 km från Stockholm, Varm, visar vägbana på 5,1 °C."),
    "en station över 3 °C räknas på ortssidan (9/11)");
  assert.ok(!nb.includes("4,0 °C"), "appens värde går före när stationen finns i båda");
  assert.equal((med.sidor!["lan/index.html"].match(/<td>1<\/td><td>1<\/td><td>[^<]*(<a[^>]*>[^<]*<\/a>)?<\/td><\/tr>/g) ?? []).length, 1, "bara Norrbottens rad bär olyckan; den finska räknas inte");
  // Startsidans och kartans tal följer med sidorna (6/11, DECISIONS #807); utan sidor inga tal.
  assert.equal(utan.start, null);
  assert.equal(med.start!["h-tid"], "Just nu · fredag 20 nov · 07:30");
  assert.ok(med.start!["halt-lista"].startsWith('<a class="lan-halt" href="lan/norrbotten/" title="Halka eller vinterväglag på 1 av 1 vägavsnitt"><span>Norrbotten</span><em>1 av 1</em>'), "länsraden (DECISIONS #820)");
  assert.ok(med.start!["halt-lista"].includes('<a href="lan/vasterbotten/">Västerbotten</a>.</p>'), "de lugna länen på en rad");
  assert.equal(typeof med.start!["v-e4"], "string", "vägarna följer med ur lan.json");
  assert.equal(med.start!["t-kallast"], "–", "inga stationer i vader.geojson i provet");
  assert.deepEqual(med.kartaText, { tid: "Uppdaterad 07:30", rader: "1 av 1 sträckor med halka eller vinterväglag." });
});

test("vägrutans fil: länets vägar i ordning E före väg, sträckan utan vägnamnet, halt som sidorna, kallast vid vägen", () => {
  const sidor = byggLanssidor({
    vaglag: [
      { code: 1, text: "Normalt", info: ["Våt"], road: "Väg 61", plats: "Väg 61 Kil - Karlstad", lan: 17 },
      { code: 1, text: "Normalt", info: ["fläckvis Is"], road: "E 18", plats: "E 18 Karlstad - Kristinehamn", lan: 17 },
      { code: 3, text: "Mycket besvärligt", info: [], road: "E 18", plats: "E 18 Grums - Karlstad", lan: 17 },
      { code: 1, text: "Normalt", info: [], road: "E 4", plats: "E 4 Malmö - Lund", lan: 12 },
    ],
    stationer: [
      { name: "Väse", yta: -2.4, fukt: true, lan: 17, vag: "E 18" }, { name: "Kil", yta: 0.6, fukt: false, lan: 17, vag: "Väg 61" },
      { name: "Molkom", yta: -0.5, fukt: false, lan: 17, vag: "E 18" },
    ],
    olyckor: [], now: NOW,
  });
  const d = JSON.parse(sidor["data/strackor.json"]);
  const v = d.lan.find((l: any) => l.slug === "varmland");
  assert.deepEqual(v.vagar.map((x: any) => x.vag), ["E 18", "Väg 61"]);
  assert.deepEqual(v.vagar[0].strackor.map((x: any) => [x.plats, x.halt]), [["Karlstad - Kristinehamn", true], ["Grums - Karlstad", true]]);
  assert.deepEqual(v.vagar[0].kallast, { namn: "Väse", yta: -2.4 });
  assert.equal(v.vagar[0].kalla, 2);
  assert.equal(v.vagar[1].strackor[0].halt, false);
  assert.equal(d.lan.find((l: any) => l.slug === "skane").vagar[0].strackor[0].plats, "Malmö - Lund");
});

test("läns- och vägsidorna hämtar typsnitten från halkvakt.se, aldrig från Google (DECISIONS #623)", () => {
  const sidor = byggLanssidor({ vaglag: [], stationer: [], olyckor: [], now: NOW });
  const html = Object.entries(sidor).filter(([namn]) => namn.endsWith(".html"));
  assert.ok(html.length > 0);
  for (const [namn, sida] of html) {
    assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(String(sida)), namn);
    assert.match(String(sida), /assets\/fonts\/fonts\.css/, namn);
  }
});

test("läns- och vägsidorna bär tiden och källan som strukturerad data (DECISIONS #629)", () => {
  const sidor = byggLanssidor({ vaglag: [], stationer: [], olyckor: [], now: NOW });
  for (const namn of ["lan/skane/index.html", "vag/e6/index.html", "lan/index.html"]) {
    const m = sidor[namn].match(/<script type="application\/ld\+json">(.*?)<\/script>/);
    assert.ok(m, namn);
    const d = JSON.parse(m![1]);
    assert.equal(d["@type"], "WebPage");
    assert.equal(d.dateModified, NOW.toISOString());
    assert.match(d.isBasedOn.name, /Trafikverkets öppna data/);
  }
  assert.ok(sidor["lan/skane/index.html"].includes("rapporterar Trafikverket ingen halka"), "noll halka sägs som noll, aldrig som halka");
});

test("läns- och vägsidorna bär sajtens ram: samma meny, spårkod per knapp, appens ruta före kartan (DECISIONS #732, #1075, #1209)", () => {
  const sidor = byggLanssidor({
    vaglag: [{ code: 3, text: "Mycket besvärligt", info: ["Is"], road: "E 6", plats: "E 6 Malmö - Lund", lan: 12 }],
    stationer: [], olyckor: [], now: NOW,
  });
  for (const [namn, ct] of [["lan/skane/index.html", "lan"], ["vag/e6/index.html", "vag"], ["lan/index.html", "lanen"]]) {
    const s = sidor[namn];
    assert.ok(!s.includes("#sa-funkar"), `${namn}: ingen länk till en rubrik som inte finns`);
    // 8/11: samma meny som startsidan, med Storstäderna och Vägar, och Vilt från viltsidornas släpp (kort #687) (Axel: "storstäderna fliken i toppen inte alltid är där").
    assert.match(s, /Livekartan<\/a>\s*<a [^>]*#storstader">Storstäderna<\/a>\s*<a [^>]*>Länen<\/a>\s*<a [^>]*#vagar">Vägar<\/a>\s*<a [^>]*vilt\/">Vilt<\/a>\s*<a [^>]*>Appen<\/a>\s*<a [^>]*>Om Halkvakt<\/a>/, namn);
    assert.ok(s.includes("?ct=huvud\">Hämta appen</a>"), namn);
    assert.ok(s.includes(`data-plattform="ios" href="https://apps.apple.com/se/app/halkvakt/id6806939784?ct=${ct}">App Store</a><a class="knapp" data-plattform="android" href="https://play.google.com/store/apps/details?id=se.halkvakt.app">Google Play</a>`), namn);
    assert.equal((s.match(/aria-label="Halka per län"/g) ?? []).length, 1, namn);
  }
  // 1/1 2027 (DECISIONS #1209): appens ruta står direkt under svaret på varje länssida, halt eller inte, före kartan. Under kartan
  // (8/12, #1075) delade den kartan från listan över länets stora vägar. Spårkoden är densamma, så att trycken går att följa.
  for (const lan of ["skane", "uppsala"]) {
    const s = sidor[`lan/${lan}/index.html`], svar = s.indexOf('<p class="svar">'), ruta = s.indexOf("?ct=lan-karta"), karta = s.indexOf('class="lankarta');
    assert.ok(svar >= 0 && svar < ruta && ruta < karta, `${lan}: svaret, appens ruta, kartan`);
    assert.equal(s.slice(s.indexOf("</p>", svar) + 4, s.indexOf('<div class="approta', svar)).trim(), "", `${lan}: inget mellan svaret och appens ruta`);
    assert.ok(karta < s.indexOf("<h2>Stora vägar i "), `${lan}: kartan står intill listan över länets stora vägar`);
    assert.ok(!s.slice(karta, s.indexOf("<h2>Stora vägar i ")).includes("approta"), `${lan}: ingen ruta mellan kartan och listan`);
    assert.equal((s.match(/\?ct=lan-karta"/g) ?? []).length, 1, `${lan}: en ruta`);
    assert.ok(s.includes("Ladda ned appen och få väglaget i realtid i bilen."), lan);
  }
  assert.ok(sidor["vag/e6/index.html"].includes("?ct=vag\">Hämta i App Store</a>"), "vägsidan har rutan");
  // 31/12 (DECISIONS #1202): på ortssidorna står appens ruta före kartan, direkt under svaret.
  const ortssidor = Object.keys(sidor).filter((k) => k.startsWith("ort/"));
  assert.ok(ortssidor.length > 0, "provet har ortssidor");
  for (const k of ortssidor) {
    const s = sidor[k], ruta = s.indexOf('?ct=ort"'), karta = s.indexOf('class="lankarta ortlive');
    assert.ok(s.indexOf('<p class="svar">') < ruta && ruta < karta, `${k}: svaret, appens ruta, kartan`);
  }
  // 8/12 (DECISIONS #1076): högerspalten med appen på varje sida, egen spårkod.
  for (const [namn, ct] of [["lan/skane/index.html", "lan"], ["vag/e6/index.html", "vag"]]) assert.ok(sidor[namn].includes('<aside class="sidospalt"') && sidor[namn].includes(`?ct=${ct}-sida`), namn);
  assert.ok(sidor["lan/index.html"].includes('<h2 id="vagar">Stora vägar</h2>'), "sidfotens Stora vägar har ett mål");
});

test("ortssidorna (28/10): ortens egna avsnitt i dess län, ett län i Länsgräns räknas inte, titeln som sökrutan", () => {
  assert.equal(ortSlug("Örnsköldsvik"), "ornskoldsvik");
  assert.equal(ortSlug("Älvdalen"), "alvdalen");
  assert.equal(new Set(ORTER.map((o) => ortAdress(o))).size, ORTER.length, "unika adresser");
  for (const o of ORTER) assert.ok(LAN.some((l) => l.kod === o.lan), `${o.namn}: länet finns`);
  const sidor = byggLanssidor({
    vaglag: [
      { code: 3, text: "Mycket besvärligt", info: ["Is"], road: "E 6", plats: "E 6 Malmö - Lund", lan: 12 },
      { code: 1, text: "Normalt", info: ["Torrt"], road: "E 65", plats: "E 65 Svedala - Malmö", lan: 12 },
      { code: 1, text: "Normalt", info: ["Torrt"], road: "Väg 108", plats: "Väg 108 Malmöhus - Staffanstorp", lan: 12 },
      { code: 3, text: "Mycket besvärligt", info: ["Is"], road: "E 18", plats: "E 18 Länsgräns Värmland/Örebro - Lekhyttan", lan: 18 },
      { code: 1, text: "Normalt", info: ["Torrt"], road: "E 20", plats: "E 20 Örebro - Laxå", lan: 18 },
    ],
    stationer: [{ name: "Lund", yta: -1.5, fukt: true, lan: 12, vag: "E 6" }],
    olyckor: [{ road: "E6", start: "2026-11-20T05:10:00Z", allvar: null, lan: 12 }, { road: "E4", start: null, allvar: null, lan: 12 }],
    now: NOW,
  });
  const malmo = sidor["ort/malmo/index.html"];
  assert.ok(malmo.includes("<title>Halka i Malmö idag: väglag och trafikläget just nu | Halkvakt</title>"));
  assert.ok(malmo.includes(`<link rel="canonical" href="${SIDBAS}/ort/malmo/">`));
  assert.ok(malmo.includes("halka eller vinterväglag på 1 av 2 vägavsnitt till och från Malmö"), "Malmöhus är inte Malmö");
  assert.ok(malmo.includes("kallast −1,5 °C vid Lund"), "länets kallaste station");
  assert.ok(malmo.includes("E6, sedan"), "olyckan på en väg genom orten");
  assert.ok(!malmo.includes("<li>E4</li>"), "olyckan på en annan väg hör inte hit");
  assert.ok(malmo.includes('href="../lund/"'), "grannorten i länet");
  assert.ok(sidor["ort/orebro/index.html"].includes("ingen halka på 1 vägavsnitt till och från Örebro"), "Länsgräns Värmland/Örebro är länet");
  assert.ok(sidor["lan/skane/index.html"].includes('href="../../ort/malmo/"'), "länssidan länkar till sina orter");
  assert.ok(sidAdresser().includes(`${SIDBAS}/ort/malmo/`), "orterna i sitemapen");
});

test("Datawrapper-tabellen per län (2/11, NWT): samma rader och samma mening som länssidan, giltig CSV, inget annat tal", () => {
  const d = {
    vaglag: [
      { code: 1, text: "Normalt", info: ["Våt"], road: "Väg 61", plats: "Väg 61 Kil - Karlstad", lan: 17 },
      { code: 1, text: "Normalt", info: ["fläckvis Is"], road: "E 18", plats: "E 18 Karlstad - Kristinehamn", lan: 17 },
      { code: 3, text: "Mycket besvärligt", info: [], road: "E 18", plats: "E 18 Grums - Karlstad", lan: 17 },
      { code: 1, text: "Normalt", info: [], road: "Väg 1234", plats: "Väg 1234 \"Byn\" - Ån", lan: 17 },
    ],
    stationer: [{ name: "Väse", yta: -2.4, fukt: true, lan: 17, vag: "E 18" }],
    olyckor: [], now: NOW,
  };
  const sidor = byggLanssidor(d);
  const csv = sidor["data/datawrapper/varmland.csv"];
  assert.equal(csv, [
    '"Väg","Halka","Vägbanan","Var"',
    '"E18","<span style=""background:#FFC94A&#59color:#080B0D&#59font-weight:600&#59padding:2px 8px&#59border-radius:10px&#59white-space:nowrap"">2 av 2 sträckor</span>","<span style=""font-weight:600&#59color:#181818"">−2,4 °C</span> <span style=""color:#8FA0A9&#59font-size:12px"">Väse</span>","Karlstad–Kristinehamn · Grums–Karlstad"',
    '"Väg 61","<span style=""color:#6F7C83&#59white-space:nowrap"">0 av 1 sträcka</span>","",""',
  ].join("\n") + "\n", "småvägen utan halka står inte med, precis som på länssidan; sträcknamn bara där det är halt; gult bara där det är halt (guiden 1.0)");
  // Inget rått semikolon: Datawrapper gissar skiljetecknet ur filen och läste en rad med fler ";" än "," som en kolumn (2/11).
  for (const lan of LAN) assert.ok(!sidor[`data/datawrapper/${lan.slug}.csv`].includes(";"), lan.slug);
  // Halkan först, oavsett vägnummer.
  const halkaSist = byggLanssidor({ ...d, vaglag: [
    { code: 1, text: "Normalt", info: [], road: "E 18", plats: "E 18 Grums - Karlstad", lan: 17 },
    { code: 3, text: "Mycket besvärligt", info: [], road: "Väg 61", plats: "Väg 61 Kil - Karlstad", lan: 17 },
  ] })["data/datawrapper/varmland.csv"];
  assert.deepEqual(halkaSist.split("\n").slice(1, 3).map((r) => r.split(",")[0]), ['"Väg 61"', '"E18"']);
  const meta = JSON.parse(sidor["data/datawrapper/varmland.json"]);
  assert.equal(meta.title, "Väglaget i Värmland just nu");
  assert.equal(meta.describe["source-url"], `${SIDBAS}/lan/varmland/`);
  const intro = "Kl. 07:30 rapporterar Trafikverket halka eller vinterväglag på 2 av länets 4 vägavsnitt.";
  assert.ok(meta.describe.intro.startsWith(intro), meta.describe.intro);
  assert.ok(sidor["lan/varmland/index.html"].includes(intro), "ingressen är länssidans mening, ord för ord");
  assert.ok(!/[—!]/.test(csv + JSON.stringify(meta)), "inga långa tankstreck eller utropstecken (guiden 1.0)");
  // Ett län utan väglag får en rad som säger det, inte en tom tabell.
  assert.match(sidor["data/datawrapper/gotland.csv"], /^"Väg","Halka","Vägbanan","Var"\n"","Trafikverket rapporterar inget väglag för länets stora vägar just nu.","",""\n$/);
  for (const lan of LAN) {
    assert.ok(sidor[`data/datawrapper/${lan.slug}.csv`] && sidor[`data/datawrapper/${lan.slug}.json`], lan.slug);
  }
});

// Varningssidan (1/11): SMHI:s vägvarningar med SMHI:s ord, Trafikverkets läge i varje varnat län, ingen egen prognos.
const SMHI = [
  { event_sv: "Snöfall och ishalka", level_sv: "Gul", level_code: "YELLOW", description_sv: "Snöfall som kan ge besvärliga vägförhållanden",
    area_name: "Värmlands län", affected_areas: [{ id: 17, sv: "Värmlands län" }], approx_start: "2026-11-20T16:00:00Z", approx_end: "2026-11-21T08:00:00Z" },
  { event_sv: "Snöfall", level_sv: "Orange", level_code: "ORANGE", description_sv: null, area_name: "Norrbottens fjäll", affected_areas: [], approx_start: null, approx_end: null },
  { event_sv: "Snöfall", level_sv: "Meddelande", level_code: "MESSAGE", area_name: "Skåne län" },
  { event_sv: "Medelvind till havs", level_sv: "Gul", level_code: "YELLOW", area_name: "Norra Östersjön" },
  { event_sv: "Risk för vattenbrist", level_sv: "Gul", level_code: "YELLOW", area_name: "Gotlands län" },
  { event_sv: "Isbeläggning till havs", level_sv: "Gul", level_code: "YELLOW", area_name: "Bottenviken" },
];

test("varningssidan: bara vägvarningar på gul, orange och röd nivå, inget till havs, länen ur områdets namn", () => {
  const v = vagvarningar(SMHI);
  assert.deepEqual(v.map((x) => x.omrade), ["Norrbottens fjäll", "Värmlands län"], "orange före gul; meddelandet, vinden till havs och vattenbristen bort");
  assert.deepEqual(v.map((x) => x.lan), [[25], [17]], "fjällen hör till Norrbotten, länet till sig självt");
  assert.equal(v[1].start, "2026-11-20T16:00:00.000Z");
  // Varje län känns igen ur sitt eget namn, och inget annat län följer med.
  for (const l of LAN) assert.deepEqual(vagvarningar([{ event_sv: "Snöfall", level_sv: "Gul", level_code: "YELLOW", area_name: l.namn }])[0].lan, [l.kod], l.namn);
});

test("varningssidan: SMHI:s ord, vägarna i det varnade länet, länkar dit från läns-, orts- och vägsidorna", () => {
  const d = {
    vaglag: [
      { code: 3, text: "Mycket besvärligt", info: ["Snö"], road: "E 18", plats: "E 18 Karlstad - Kristinehamn", lan: 17 },
      { code: 1, text: "Normalt", info: ["Torrt"], road: "E 18", plats: "E 18 Örebro - Arboga", lan: 18 },
      { code: 1, text: "Normalt", info: ["Torrt"], road: "E 4", plats: "E 4 Luleå - Piteå", lan: 25 },
    ],
    stationer: [{ name: "Torsby", yta: -4.2, fukt: true, lan: 17 }],
    olyckor: [],
    now: NOW,
  };
  const sidor = byggLanssidor({ ...d, smhi: SMHI });
  const s = sidor["varningar/index.html"];
  // 3/11: "halkvarning" först (den öppnaste sökningen), "varning för snöfall och is" kvar (Klarts största vägsökning).
  assert.ok(s.includes("<title>Halkvarning idag: varning för snöfall och is från SMHI, län för län | Halkvakt</title>"));
  assert.ok(s.includes("<h1>Halkvarning just nu: varning för snöfall och is</h1>"));
  // 5/12: sökordet ur Search Console står som en fråga i FAQ:n.
  assert.ok(s.includes("Vad betyder måttlig eller allvarlig varning för snöfall och is?"));
  // Varje datamängd bär licensen (Search Console 4/11: "Missing field license" på SMHI:s).
  const ld = JSON.parse(s.match(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema.org","@type":"WebPage".*?)<\/script>/)![1]);
  assert.deepEqual(ld.isBasedOn.map((x: { license?: string }) => x.license),
    ["https://creativecommons.org/publicdomain/zero/1.0/", "https://creativecommons.org/licenses/by/4.0/"]);
  assert.ok(s.includes(`<link rel="canonical" href="${SIDBAS}/varningar/">`));
  assert.ok(!s.includes('name="robots"'), "sidan ska kunna indexeras");
  assert.ok(s.includes("Kl. 07:30 varnar SMHI i Norrbottens fjäll (orange varning, snöfall) och Värmlands län (gul varning, snöfall och ishalka)."), "SMHI:s händelser och områden");
  assert.ok(s.includes('content="Kl. 07:30: SMHI varnar i Norrbottens fjäll och Värmlands län. Trafikverket: halka eller vinterväglag på 1 av 2 vägavsnitt där. Uppdaterat var 30:e minut."'), "dagens läge i sökträffen");
  assert.ok(s.includes("Trafikverket rapporterar halka eller vinterväglag på 1 av 2 vägavsnitt i de 2 länen."), "Trafikverkets läge i de varnade länen");
  assert.ok(s.includes("<small>SMHI · Gul varning</small>Snöfall och ishalka · Värmlands län"), "nivån och händelsen med SMHI:s ord");
  assert.ok(s.includes("Snöfall som kan ge besvärliga vägförhållanden"), "SMHI:s egen beskrivning");
  assert.ok(s.includes("Gäller från ungefär 20 nov. 17:00 till ungefär 21 nov. 09:00, enligt SMHI."), "giltighetstiden i svensk tid");
  assert.ok(s.includes("1, kallast −4,2 °C Torsby"), "kallaste stationen i det varnade länet");
  assert.ok(s.includes('href="../lan/varmland/"') && s.includes('href="../karta.html?lan=varmland"'));
  assert.ok(s.includes('"@type":"FAQPage"') && s.includes('"name":"SMHI"'), "frågorna och SMHI som källa i den strukturerade datan");
  assert.ok(!s.includes("Norra Östersjön") && !s.includes("Meddelande"), "inget till havs, inga meddelanden");
  const text = s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!doctype html>/gi, "");
  assert.ok(!text.includes("—") && !text.includes("!"), "inga långa tankstreck och inga utropstecken (varumärkesguiden)");
  assert.ok(!/prognos visar|enligt halkvakt/i.test(text), "ingen egen prognos på sidan");
  assert.ok(sidor["lan/varmland/index.html"].includes('<p class="varnad">SMHI varnar i länet: gul varning, snöfall och ishalka. <a href="../../varningar/">'), "länssidan");
  assert.ok(!sidor["lan/skane/index.html"].includes('class="varnad"'), "ett meddelande ger ingen rad");
  assert.ok(sidor["ort/karlstad/index.html"].includes('<p class="varnad">SMHI varnar i Värmland: gul varning, snöfall och ishalka.'), "ortssidan via sitt län");
  assert.ok(sidor["vag/e18/index.html"].includes("SMHI varnar längs vägen: gul varning, snöfall och ishalka (Värmlands län)."), "vägsidan när ett län längs vägen är varnat");
  assert.ok(!sidor["vag/e6/index.html"].includes('class="varnad"'), "ingen rad där vägen inte går");
  assert.ok(sidor["lan/uppsala/index.html"].includes('href="../../varningar/">SMHI-varningar</a>'), "sidfoten länkar alltid dit");

  const tom = byggLanssidor(d)["varningar/index.html"];
  assert.ok(tom.includes("Kl. 07:30 har SMHI ingen varning för snöfall, underkylt regn eller is. Trafikverket rapporterar halka eller vinterväglag i 1 län: Värmland."));
  assert.ok(!tom.includes('class="varnade"'), "inga kort utan varning");
});

test("Datawrapper, pendling och hela läget (2/11, Axel): bara det som är halt syns, resten bakom en knapp, inga semikolon i CSV", () => {
  const seg = (road: string, plats: string, halt: boolean) => ({ code: halt ? 3 : 1, text: halt ? "Mycket besvärligt" : "Normalt", info: [], road, plats: `${road} ${plats}`, lan: 17 });
  const d = {
    vaglag: [seg("E 18", "Karlstad - Kristinehamn", false), seg("E 45", "Torsby - Sunne", true), seg("E 18", "Grums - Karlstad", false),
      seg("E 45", "Fagerås - Grums", false), seg("E 45", "Sunne - Fagerås", false), seg("Väg 63", "Molkom - Karlstad", false)],
    stationer: [{ name: "Storberget", yta: -1.8, fukt: true, lan: 17, vag: "E 45" }], olyckor: [], now: NOW,
  };
  const sidor = byggLanssidor(d);
  const pend = sidor["data/datawrapper/pendling-varmland.csv"].split("\n");
  assert.equal(pend[0], '"Stråk","Väg","Halka","Var"');
  assert.equal(pend.length - 2, 1, "bara det hala stråket i tabellen");
  assert.match(pend[1], /Sunne och Torsby.*E18\/E45.*1 av 4 sträckor.*Torsby–Sunne/);
  const meta = JSON.parse(sidor["data/datawrapper/pendling-varmland.json"]);
  assert.equal(meta.title, "Halka på pendlarvägarna från Karlstad");
  assert.match(meta.annotate.notes, /<details>.*Visa övriga stråk.*\(4\)/, "Kristinehamn, Säffle, Filipstad och Årjäng (de två sista via delen Grums–Karlstad) bakom knappen; Arvika saknar data och står inte med");
  const hela = JSON.parse(sidor["data/datawrapper/hela-varmland.json"]);
  assert.match(hela.describe.intro, /^Kl\. 07:30 enligt Trafikverket: <span[^>]*>halka på 1 av 6 vägavsnitt<\/span> · <b>1 station<\/b> på 0 °C eller kallare · kallast <b>−1,8 °C<\/b> vid Storberget · inga pågående olyckor/);
  assert.match(hela.describe.intro, /Halka på pendlarvägarna från Karlstad<\/b>$/);
  assert.match(hela.annotate.notes, /Halka på länets stora vägar.*E45.*1 av 3 sträckor.*Visa övriga vägar/);
  // Utan halka: en rad som säger det, och allt bakom "Visa alla".
  const torr = byggLanssidor({ ...d, vaglag: d.vaglag.map((x) => ({ ...x, code: 1, text: "Normalt" })) });
  assert.equal(torr["data/datawrapper/pendling-varmland.csv"].split("\n")[1], '"Ingen halka på pendlarvägarna från Karlstad just nu.","","",""');
  assert.equal(JSON.parse(torr["data/datawrapper/pendling-varmland.json"]).title, "Pendlarvägarna från Karlstad just nu");
  assert.match(JSON.parse(torr["data/datawrapper/hela-varmland.json"]).annotate.notes, /Visa alla stråk.*Ingen halka på länets stora vägar just nu.*Visa alla vägar/);
  // Ett län utan stråk: vägarna är tabellen.
  assert.equal(sidor["data/datawrapper/hela-gotland.csv"].split("\n")[0], '"Väg","Halka","Vägbanan","Var"');
  for (const [namn, fil] of Object.entries(sidor)) if (namn.startsWith("data/datawrapper/") && namn.endsWith(".csv")) assert.ok(!fil.includes(";"), namn);
  assert.ok(!/[—!]/.test(Object.entries(sidor).filter(([n]) => n.startsWith("data/datawrapper/")).map(([, v]) => v).join("")), "inga långa tankstreck eller utropstecken");
});

test("ortssidorna (6/11, DECISIONS #807): stationerna inom 30 km från orten, kallast först, i svaret, i en egen lista och i beskrivningen", () => {
  for (const o of ORTER) assert.ok(o.lat > 55 && o.lat < 70 && o.lon > 10 && o.lon < 25, `${o.namn}: koordinaten i Sverige`);
  const boras = ORTER.find((o) => o.namn === "Borås")!;
  const stationer = [
    { name: "Kila", yta: -3.4, fukt: false, lan: 14, vag: "Väg 40", lon: 13.05, lat: 57.75 },          // ~7 km
    { name: "Viared", yta: -1.3, fukt: true, lan: 14, vag: "Väg 40", lon: 12.85, lat: 57.70 },         // ~6 km
    { name: "Ulricehamn", yta: 0.8, fukt: false, lan: 14, vag: "Väg 40", lon: 13.4, lat: 57.79 },       // ~28 km
    { name: "Nysäter", yta: -3.0, fukt: false, lan: 14, vag: "E 20", lon: 13.0, lat: 58.4 },            // ~76 km: länets kallaste, inte ortens
    { name: "Utan plats", yta: -9, fukt: false, lan: 14, vag: null },                                    // ingen koordinat: räknas inte
  ];
  const nara = lsNaraStationer(boras, stationer);
  assert.deepEqual(nara.map((s) => s.name), ["Kila", "Viared", "Ulricehamn"], "inom 30 km, kallast först, utan koordinat utanför");
  assert.equal(lsNaraStationer(boras, stationer, 5).length, 0, "radien räknas");
  const vaglag = [
    { code: 1, text: "Normalt", info: ["fläckvis Våt"], road: "Väg 40", plats: "Väg 40 Borås - Bollebygd", lan: 14 },
    { code: 1, text: "Normalt", info: ["fläckvis Våt"], road: "Väg 41", plats: "Väg 41 Borås - Kinna", lan: 14 },
    { code: 1, text: "Normalt", info: [], road: "E 20", plats: "E 20 Alingsås - Vårgårda", lan: 14 },
  ];
  const sidor = byggLanssidor({ vaglag, stationer, olyckor: [], now: NOW });
  const sida = sidor["ort/boras/index.html"];
  assert.ok(sida.includes("Kl. 07:30 rapporterar Trafikverket ingen halka på 2 vägavsnitt till och från Borås. Men 2 vägväderstationer inom 30 km från Borås visar vägbana på 0 °C eller kallare, kallast −3,4 °C vid Kila."), "svaret: Trafikverkets ord, sedan stationerna runt orten");
  assert.ok(sida.includes("<h2>Vägbanan runt Borås just nu</h2>"));
  assert.match(sida, /<li>Kila: −3,4 °C<\/li>\n<li>Viared: −1,3 °C, nederbörd eller fukt rapporteras<\/li>\n<li>Ulricehamn: 0,8 °C<\/li>/, "listan kallast först, bara inom 30 km");
  assert.ok(!sida.includes("<li>Nysäter"), "länets kallaste 76 km bort står inte i ortens lista");
  assert.ok(sida.includes("4 mätstationer visar vägbana på 0 °C eller kallare, kallast −9,0 °C vid Utan plats. Mer på"), "länets mening under Hela Västra Götaland räknar som förut: alla länets stationer, även utan koordinat");
  assert.ok(sida.includes('content="Kl. 07:30: ingen halka på 2 vägavsnitt till och från Borås, vägbanan −3,4 °C vid Kila. '), "beskrivningen bär stationen");
  // Halka rapporterad: ingen "Men". Inga stationer under noll: den kallaste nämns. Ingen station inom 30 km: länets mening som förut.
  const halt = byggLanssidor({ vaglag: vaglag.map((v) => ({ ...v, code: 2, text: "Besvärligt", info: ["Is"] })), stationer, olyckor: [], now: NOW })["ort/boras/index.html"];
  assert.ok(halt.includes("till och från Borås. 2 vägväderstationer inom 30 km från Borås visar"));
  const varm = byggLanssidor({ vaglag, stationer: stationer.map((s) => ({ ...s, yta: Math.abs(s.yta) })), olyckor: [], now: NOW })["ort/boras/index.html"];
  assert.ok(varm.includes("Ingen av de 3 vägväderstationerna inom 30 km från Borås visar vägbana på 0 °C eller kallare; den kallaste, Ulricehamn, visar 0,8 °C."));
  assert.ok(varm.includes('content="Kl. 07:30: ingen halka på 2 vägavsnitt till och från Borås. '), "ingen station i beskrivningen när ingen ligger under noll");
  const ensam = byggLanssidor({ vaglag, stationer: stationer.slice(2, 3), olyckor: [], now: NOW })["ort/boras/index.html"];
  assert.ok(ensam.includes("Vägväderstationen inom 30 km från Borås, Ulricehamn, visar vägbana på 0,8 °C."));
  // Ingen station inom 30 km (9/11): den närmaste med avståndet. Ingen station med koordinat alls: länets mening som förut.
  const utan = byggLanssidor({ vaglag, stationer: stationer.slice(3), olyckor: [], now: NOW })["ort/boras/index.html"];
  assert.ok(utan.includes("till och från Borås. Närmaste vägväderstation, Nysäter, ligger 76 km från Borås och visar vägbana på −3,0 °C."), "utan stationer inom 30 km: den närmaste");
  assert.ok(utan.includes(`Ingen av Trafikverkets vägväderstationer ligger inom ${LS_NARA_KM} km från Borås. Närmast är Nysäter, 76 km bort: −3,0 °C.`));
  const blind = byggLanssidor({ vaglag, stationer: stationer.slice(4), olyckor: [], now: NOW })["ort/boras/index.html"];
  assert.ok(blind.includes("till och från Borås. I Västra Götaland visar 1 mätstation vägbana på 0 °C eller kallare, kallast −9,0 °C vid Utan plats."), "utan koordinater: länets mening");
});

test("startsidan och kartan i HTML (6/11, DECISIONS #807): samma tal som sidornas skript, i samma element, bara det som ändras", () => {
  const vader = [
    { land: "SE", name: "1234 Kila Yta", yta: -3.4, luft: -2 }, { land: "SE", name: "Viared", yta: -1.3, luft: null },
    { land: "SE", name: "Varm", yta: 2.5, luft: 3 }, { land: "SE", name: "Trasig", yta: -49, luft: 1 },   // rimlig: skillnad ≥ 15 °C
    { land: "FI", name: "Rovaniemi", yta: -20, luft: -19 }, { land: "SE", name: "Tom", yta: null, luft: null },
  ];
  const vaglag = [{ code: 2, info: ["Is"] }, { code: 1, info: ["fläckvis Våt"] }, { code: 1, info: ["Nysnö"] }, { code: null, info: [] }];
  const lan = [{ kort: "Skåne", slug: "skane", halt: 1, vagavsnitt: 9 }, { kort: "Värmland", slug: "varmland", halt: 3, vagavsnitt: 4 }, { kort: "Gotland", slug: "gotland", halt: 0, vagavsnitt: 2 }];
  const t = lsStartsida({ vader, vaglag, lan, vag: [{ slug: "e4", halt: 2, vagavsnitt: 5 }, { slug: "e22", halt: 0, vagavsnitt: 3 }], now: NOW });
  assert.equal(t["h-tid"], "Just nu · fredag 20 nov · 07:30");
  assert.equal(t["t-tid"], "Hela landet · 07:30");
  assert.equal(t["k-tid"], "Livekartan · uppdaterad 07:30");
  // Svarsmeningen och länsraderna i nya startsidan (7/11, DECISIONS #820): datum och klockslag först, temperaturen med.
  assert.equal(t["l-mening"], "Fredag 20 november kl. 07:30 rapporterar Trafikverket halka eller vinterväglag på 4 vägavsnitt i 2 län. Vägbanan är under noll vid 2 av 3 stationer, kallast −3,4 °C vid Kila.");
  assert.equal(t["halt-lista"], '<a class="lan-halt" href="lan/varmland/" title="Halka eller vinterväglag på 3 av 4 vägavsnitt"><span>Värmland</span><em>3 av 4</em><s><u style="width:75%"></u></s></a>' +
    '<a class="lan-halt" href="lan/skane/" title="Halka eller vinterväglag på 1 av 9 vägavsnitt"><span>Skåne</span><em>1 av 9</em><s><u style="width:11%"></u></s></a>' +
    '<p class="lugnt">Ingen halka rapporterad i <a href="lan/gotland/">Gotland</a>.</p><a class="lank-mono" href="lan/">Alla 21 län →</a>');
  assert.equal(t["s-malmo"], undefined, "utan storstädernas rader i filen rörs korten inte (#1030: stadens rad, inte länets)");
  assert.equal(t["v-e4"], "2 av 5 hala"); assert.equal(t["v-e22"], "0 av 3 hala");
  assert.equal(t["t-halka"], "2", "arHalt som startsidan: kod 2 och Nysnö, inte fläckvis Våt");
  assert.equal(t["t-kalla"], "2"); assert.equal(t["t-av"], "av 3 stationer", "SE, rimlig och med yta: Trasig, Rovaniemi och Tom räknas inte");
  assert.equal(t["k-varma"], "1"); assert.equal(t["t-kallast"], "−3,4 °C"); assert.equal(t["t-plats"], "vid Kila");
  const lugn = lsStartsida({ vader: vader.slice(2, 3), vaglag: [{ code: 1, info: [] }], lan: lan.map((l) => ({ ...l, halt: 0 })), now: NOW });
  assert.equal(lugn["l-mening"], "Fredag 20 november kl. 07:30 rapporterar Trafikverket ingen halka på Sveriges vägar. Ingen station visar vägbana under noll. Kallast 2,5 °C vid Varm.");
  assert.ok(lugn["halt-lista"].startsWith('<p class="lugnt">Ingen halka rapporterad just nu i något län. </p>'));
  const k = lsKartsida({ vaglag, now: NOW });
  assert.deepEqual(k, { tid: "Uppdaterad 07:30", rader: "1 av 4 sträckor med halka eller vinterväglag." }, "kartan räknar kod över 1, som sidans halkMening");
  assert.deepEqual(lsKartsida({ vaglag: [], now: NOW }), { tid: "Uppdaterad 07:30" }, "utan sträckor rörs inte meningen");
  // medId: elementet med id:t, oavsett tagg och övriga attribut; samma innehåll ger null; okänt id ger null.
  const html = '<p class="etikett"><span class="ljus"></span><span id="h-tid">Just nu</span></p>\n<dd><b id="t-halka">–</b><span>sträckor</span></dd>';
  const ny = medId(html, "h-tid", t["h-tid"])!;
  assert.ok(ny.includes('<span id="h-tid">Just nu · fredag 20 nov · 07:30</span></p>'));
  assert.ok(medId(ny, "t-halka", "2")!.includes('<b id="t-halka">2</b><span>sträckor</span>'));
  assert.equal(medId(ny, "h-tid", t["h-tid"]), null);
  assert.equal(medId(html, "finns-inte", "x"), null);
});

test("kartorna (8/11): länsgränsen är aldrig gul och står i förklaringen; orten har livekartan inbäddad", () => {
  const sidor = byggLanssidor({
    vaglag: [{ code: 3, text: "Mycket besvärligt", info: ["Is"], road: "E 4", plats: "E 4 Stockholm - Södertälje", lan: 1 }],
    stationer: [], olyckor: [], now: NOW,
  });
  const lan = sidor["lan/stockholm/index.html"], ort = sidor["ort/stockholm/index.html"];
  assert.ok(!lan.includes("yta(mitt.geometry,'#162024','#FFC94A'"), "valda länets kant är inte halkans gula");
  assert.ok(lan.includes("Länsgräns"), "länskartans förklaring nämner länsgränsen");
  assert.ok(ort, "Stockholms ortssida byggs");
  assert.match(ort, /<iframe src="\.\.\/\.\.\/karta\.html\?lan=stockholm&amp;punkt=18\.046,59\.31&amp;namn=Stockholm&amp;inbaddad=1"/);
  assert.ok(ort.includes("Länsgräns") && ort.includes("Öppna i helskärm"), "förklaring och länk till hela kartan");
});

test("alla kommunerna (9/11): en ortssida per kommun, avsnitten nära orten när inget bär namnet, och ett svar när inget finns nära", () => {
  assert.equal(ORTER.length, 338, "290 kommuner (Region Gotland är Visby), Sälen och de 47 tätorterna (DECISIONS #1207)");
  assert.equal(new Set(ORTER.map((o) => ortAdress(o))).size, ORTER.length, "unika adresser");
  assert.equal(ortAdress(ORTER.find((o) => o.namn === "Håbo")!), "habo-balsta");
  assert.equal(ortAdress(ORTER.find((o) => o.namn === "Upplands Väsby")!), "upplands-vasby");
  const sim = ORTER.find((o) => o.namn === "Simrishamn")!;
  assert.equal(sim.lan, 12);
  // En rak sträcka 3 km norr om Simrishamn, en 40 km bort, ingen bär namnet.
  const linje = (dlat: number): [number, number][][] => [[[sim.lon - 0.2, sim.lat + dlat], [sim.lon + 0.2, sim.lat + dlat]]];
  const nara = { code: 2, text: "Besvärligt", info: ["Is"], road: "Väg 9", plats: "Väg 9 Kivik - Brantevik", lan: 12, linje: linje(0.027) };
  const langt = { code: 1, text: "Normalt", info: [], road: "E 22", plats: "E 22 Hörby - Kristianstad", lan: 12, linje: linje(0.36) };
  assert.ok(Math.abs(lsAvsnittKm(sim, nara) - 3) < 0.1, "avståndet till linjen, inte till en ändpunkt");
  const v = lsOrtVagar(sim, [nara, langt]);
  assert.deepEqual(v.avsnitt, [nara]); assert.equal(v.nara, true);
  const sida = byggLanssidor({ vaglag: [nara, langt], stationer: [], olyckor: [], now: NOW })["ort/simrishamn/index.html"];
  assert.ok(sida.includes(`Kl. 07:30 rapporterar Trafikverket halka eller vinterväglag på 1 av 1 vägavsnitt inom ${LS_NARA_AVSNITT_KM} km från Simrishamn.`));
  assert.ok(sida.includes("<h2>Vägarna runt Simrishamn</h2>") && sida.includes("Kivik–Brantevik · 3 km bort"));
  assert.ok(sida.includes("<title>Halka i Simrishamn idag: väglag och trafikläget just nu | Halkvakt</title>"));
  // Inget inom 10 km: den närmaste sträckan i landet, med avståndet och vad den visar.
  const tom = byggLanssidor({ vaglag: [langt], stationer: [], olyckor: [], now: NOW })["ort/simrishamn/index.html"];
  assert.ok(tom.includes(`rapporterar Trafikverket inget väglag för vägar inom ${LS_NARA_AVSNITT_KM} km från Simrishamn. Närmast är E22 Hörby–Kristianstad, 40 km bort: ingen halka rapporterad.`));
  assert.ok(tom.includes("Närmaste rapporterade sträcka:"));
  // Två avsnitt med ortens namn: regeln från 28/10, "till och från", också när det finns linjer.
  const namn = [1, 2].map((i) => ({ code: 1, text: "Normalt", info: [], road: "Väg 11", plats: `Väg 11 Simrishamn - Ort${i}`, lan: 12, linje: linje(0.5) }));
  assert.equal(lsOrtVagar(sim, [...namn, nara]).nara, false);
  // Centralorten räknas i avsnittens namn och står i länklistan som sökrutan läser.
  const ost = ORTER.find((o) => o.namn === "Österåker")!;
  assert.equal(ost.tatort, "Åkersberga");
  const ak = [1, 2].map((i) => ({ code: 1, text: "Normalt", info: [], road: "Väg 276", plats: `Väg 276 Åkersberga - Ort${i}`, lan: 1 }));
  assert.equal(lsOrtVagar(ost, ak).avsnitt.length, 2);
  assert.ok(lsLankar("").includes('<a href="ort/osteraker/" data-alias="Åkersberga">Österåker</a>'));
});

test("ortssidorna (1/1 2027, DECISIONS #1205): avsnitten inom 5 km visas också när de inte bär ortens namn, och centralorten står i titeln", () => {
  // Fallet 1/1: 36 av de 187 sidorna med namnregeln visade inte ett avsnitt inom 5 km från orten (E18 förbi Örebro, E22 förbi Lund).
  const sim = ORTER.find((o) => o.namn === "Simrishamn")!;
  const linje = (dlat: number): [number, number][][] => [[[sim.lon - 0.2, sim.lat + dlat], [sim.lon + 0.2, sim.lat + dlat]]];
  const namn = [1, 2].map((i) => ({ code: 1, text: "Normalt", info: [], road: "Väg 11", plats: `Väg 11 Simrishamn - Ort${i}`, lan: 12, linje: linje(0.5) }));
  const forbi = { code: 2, text: "Besvärligt", info: ["Is"], road: "Väg 9", plats: "Väg 9 Kivik - Brantevik", lan: 12, linje: linje(0.027) };
  const sex = { code: 2, text: "Besvärligt", info: ["Is"], road: "E 22", plats: "E 22 Hörby - Kristianstad", lan: 12, linje: linje(0.054) };
  assert.ok(Math.abs(lsAvsnittKm(sim, sex) - 6) < 0.1, "sex km bort: utanför");
  const v = lsOrtVagar(sim, [sex, forbi, ...namn]);
  assert.equal(v.nara, false, "namnregeln gäller som förut");
  assert.deepEqual(v.avsnitt, [...namn, forbi], "avsnitten med namnet först, sedan det som går förbi inom 5 km");
  assert.deepEqual([...v.km.keys()], [forbi], "avståndet bärs bara av avsnittet som inte bär namnet");
  assert.equal(LS_FORBI_KM, 5);
  const sida = byggLanssidor({ vaglag: [sex, forbi, ...namn], stationer: [], olyckor: [], now: NOW })["ort/simrishamn/index.html"];
  assert.ok(sida.includes("Kl. 07:30 rapporterar Trafikverket halka eller vinterväglag på 1 av 3 vägavsnitt till och från Simrishamn."));
  assert.ok(sida.includes("<h2>Vägarna till och från Simrishamn</h2>"));
  assert.ok(sida.includes("Kivik–Brantevik · 3 km bort"), "raden säger hur långt bort avsnittet går");
  assert.ok(!sida.includes("Hörby–Kristianstad"), "sex km bort står inte på sidan");
  assert.ok(!/Ort1[^<]* km bort/.test(sida), "avsnitten med ortens namn har inget avstånd");
  // Centralorten i titeln och rubriken på sidorna som heter som kommunen; övriga som förut.
  const tomma = byggLanssidor({ vaglag: [], stationer: [], olyckor: [], now: NOW }), bot = tomma["ort/botkyrka/index.html"];
  assert.ok(bot.includes("<title>Halka i Tumba och Botkyrka idag: väglag och trafikläget just nu | Halkvakt</title>"));
  assert.ok(bot.includes("<h1>Är det halt i Tumba och Botkyrka just nu?</h1>"));
  // Kommunens namn bär redan ortens: inget "Malung och Malung-Sälen".
  assert.ok(tomma["ort/malung-salen/index.html"].includes("<title>Halka i Malung-Sälen idag: väglag och trafikläget just nu | Halkvakt</title>"));
  assert.ok(tomma["ort/dals-ed/index.html"].includes("<h1>Är det halt i Dals-Ed just nu?</h1>"));
  assert.ok(sida.includes("<title>Halka i Simrishamn idag: väglag och trafikläget just nu | Halkvakt</title>"));
  assert.ok(sida.includes("<h1>Är det halt i Simrishamn just nu?</h1>"));
});

test("tätorterna (1/1 2027, DECISIONS #1207): varje tätort med minst 5 000 invånare har en egen sida, och viltlänken går till kommunens sida", () => {
  // Fallet 1/1: 47 av SCB:s tätorter med minst 5 000 invånare (419 000 invånare) hade ingen egen sida, bland dem Västerhaninge,
  // Höllviken och Onsala. Samma räkning här: en tätort har en sida när en del av dess namn är en sidas namn eller centralort.
  const tat = (JSON.parse(readFileSync(new URL("../data/orter/tatorter.json", import.meta.url), "utf8")) as { orter: [string, string, number][] }).orter;
  const norm = (x: string) => x.toLowerCase().replace(/[^a-zåäöé0-9]/g, "");
  const delar = (n: string) => n.split(/, | och |\//).map((d) => d.trim()).filter((d) => /^\p{Lu}/u.test(d));
  const egna = new Set(ORTER.flatMap((o) => [o.namn, o.tatort ?? o.namn]).map(norm));
  assert.deepEqual(tat.filter(([n, , folk]) => folk >= 5000 && !delar(n).some((d) => egna.has(norm(d)))).map(([n]) => n), [], "tätorter utan egen sida");
  // De nya raderna bär sin kommun: en tätort med minst 5 000 invånare i just den kommunen, och kommunens sida finns i samma län.
  const nya = ORTER.filter((o) => o.kommun);
  assert.equal(nya.length, 47);
  for (const o of nya) {
    assert.ok(tat.some(([n, k, folk]) => k === o.kommun && folk >= 5000 && (n === o.namn || delar(n).includes(o.namn))), `${o.namn}: tätort i ${o.kommun}`);
    assert.ok(ORTER.some((k) => k.namn === o.kommun && !k.kommun && k.lan === o.lan), `${o.namn}: kommunen ${o.kommun} har en sida i samma län`);
    assert.equal(o.tatort, undefined, `${o.namn}: en tätort har ingen centralort`);
  }
  const vh = ORTER.find((o) => o.namn === "Västerhaninge")!;
  assert.deepEqual([vh.kommun, vh.lan, ortAdress(vh)], ["Haninge", 1, "vasterhaninge"]);
  assert.equal(ortAdress(ORTER.find((o) => o.kommun === "Vellinge" && o.namn.startsWith("Höllviken"))!), "hollviken", "SCB:s Höllviken och Ljunghusen heter Höllviken");
  // Sidan: en sträcka 3 km norr om Västerhaninge som inte bär namnet, alltså avståndsregeln som för kommunerna (9/11).
  const linje: [number, number][][] = [[[vh.lon - 0.2, vh.lat + 0.027], [vh.lon + 0.2, vh.lat + 0.027]]];
  const sidor = byggLanssidor({ vaglag: [{ code: 2, text: "Besvärligt", info: ["Is"], road: "Väg 73", plats: "Väg 73 Jordbro - Ösmo", lan: 1, linje }], stationer: [], olyckor: [], now: NOW });
  const s = sidor["ort/vasterhaninge/index.html"];
  assert.ok(s.includes("<title>Halka i Västerhaninge idag: väglag och trafikläget just nu | Halkvakt</title>") && s.includes("<h1>Är det halt i Västerhaninge just nu?</h1>"));
  assert.ok(s.includes(`Kl. 07:30 rapporterar Trafikverket halka eller vinterväglag på 1 av 1 vägavsnitt inom ${LS_NARA_AVSNITT_KM} km från Västerhaninge.`));
  assert.ok(s.includes("<h2>Vägarna runt Västerhaninge</h2>") && s.includes("Jordbro–Ösmo · 3 km bort"));
  // Viltsidorna finns per kommun: länken går till kommunens sida och säger kommunens namn, inte tätortens.
  assert.ok(s.includes('Se <a href="../../vilt/haninge/">viltolyckor i Haninge: karta och tider</a>.'), "viltlänken");
  assert.ok(sidor["ort/haninge/index.html"].includes('Se <a href="../../vilt/haninge/">viltolyckor i Haninge: karta och tider</a>.'), "kommunens egen sida som förut");
  // Kommunens sida, länssidan och sökrutans lista länkar till tätorten.
  assert.ok(sidor["ort/haninge/index.html"].includes('<a href="../vasterhaninge/">Västerhaninge</a>'), "grannorterna");
  assert.ok(sidor["lan/stockholm/index.html"].includes('<a href="../../ort/vasterhaninge/">Västerhaninge</a>'), "länssidan");
  assert.ok(lsLankar("").includes('<a href="ort/vasterhaninge/">Västerhaninge</a>'), "länklistan som sökrutan läser");
});

test("storstäderna (3/12, DECISIONS #1030): alla avsnitt inom 10 km, också gatorna, utan taket, och kortet säger samma sak som sidan", () => {
  // Fallet 3/12: Göteborgs sida sa ny halkrisk på 4 av 14 avsnitt som bär stadens namn, medan tio hala gator inom 5 km från centrum
  // (Götaälvbron, Lillhagsvägen …) bär gatans namn och inte räknades. Startsidans kort bar länets 101 av 133.
  const gbg = ORTER.find((o) => o.namn === "Göteborg")!;
  const linje = (dlat: number, dlon = 0): [number, number][][] => [[[gbg.lon + dlon - 0.01, gbg.lat + dlat], [gbg.lon + dlon + 0.01, gbg.lat + dlat]]];
  const namn = [1, 2].map((i) => ({ code: 1, text: "Normalt", info: ["Våt"], road: "E 6", plats: `E 6 Ort${i} - Vädermotet Göteborg`, lan: 14,
    linje: linje(0.01 * i) }));
  const gator = Array.from({ length: 10 }, (_, i) => ({ code: 2, text: "Besvärligt (risk för)", info: ["Våt"], road: "Lillhagsvägen väg 572",
    plats: `Lillhagsvägen väg 572 Gata${i} - Brunnsbo`, lan: 14, linje: linje(0.005 * i, 0.02), ny: true }));
  const langt = { code: 2, text: "Besvärligt (risk för)", info: ["Is"], road: "E 6", plats: "E 6 Kungälv - Stenungsund", lan: 14, linje: linje(0.4) };
  const alla = [...namn, ...gator, langt];
  const v = lsOrtVagar(gbg, alla);
  assert.equal(v.nara, true, "storstaden väljer på avståndet fast två avsnitt bär namnet");
  assert.equal(v.avsnitt.length, 12, "alla tolv inom 10 km, inte högst åtta");
  assert.ok(gator.every((s) => v.avsnitt.includes(s)) && !v.avsnitt.includes(langt));
  const sidor = byggLanssidor({ vaglag: alla, stationer: [], olyckor: [], now: NOW });
  assert.ok(sidor["ort/goteborg/index.html"].includes(
    `Kl. 07:30 rapporterar Trafikverket halka eller vinterväglag på 10 av 12 vägavsnitt inom ${LS_NARA_AVSNITT_KM} km från Göteborg.`));
  const stader = JSON.parse(sidor["data/lan.json"]).stader as { slug: string; text: string; halt: number; vagavsnitt: number }[];
  assert.deepEqual(stader.map((s) => s.slug), ["stockholm", "goteborg", "malmo"]);
  const g = stader.find((s) => s.slug === "goteborg")!;
  assert.equal(g.text, `Inom ${LS_NARA_AVSNITT_KM} km från Göteborg: halka eller vinterväglag på 10 av 12 vägavsnitt · ` +
    "Västra Götaland: halka eller vinterväglag på 11 av 13 vägavsnitt");
  assert.equal(g.halt, 10); assert.equal(g.vagavsnitt, 12);
  // Med tiden: kortet och sidan med rutans ord, och länet delat på nytt och stående.
  const medTid = byggLanssidor({ vaglag: alla, stationer: [], olyckor: [], now: NOW, tid: true });
  assert.ok(medTid["ort/goteborg/index.html"].includes(`rapporterar Trafikverket ny halkrisk på 10 av 12 vägavsnitt inom ${LS_NARA_AVSNITT_KM} km från Göteborg.`));
  const gt = (JSON.parse(medTid["data/lan.json"]).stader as { slug: string; text: string }[]).find((s) => s.slug === "goteborg")!;
  assert.equal(gt.text, `Inom ${LS_NARA_AVSNITT_KM} km från Göteborg: ny halkrisk på 10 av 12 vägavsnitt · ` +
    "Västra Götaland: ny halkrisk på 10 och vinterväglag på 1 av 13 vägavsnitt");
  // Startsidan skriver kortets rad ur filen, samma rad som sidans skript läser; en stad utan avsnitt nära säger det.
  const t = lsStartsida({ vader: [], vaglag: [], lan: [], stader, now: NOW });
  assert.equal(t["s-goteborg"], g.text);
  assert.ok(t["s-stockholm"].startsWith(`Inom ${LS_NARA_AVSNITT_KM} km från Stockholm: inget väglag rapporterat · Stockholms län: `));
  // Andra orter som förut: högst åtta avsnitt nära orten.
  const sim = ORTER.find((o) => o.namn === "Simrishamn")!;
  const tio = Array.from({ length: 10 }, (_, i) => ({ code: 1, text: "Normalt", info: [], road: "Väg 9", plats: `Väg 9 A${i} - B${i}`, lan: 12,
    linje: [[[sim.lon - 0.01, sim.lat + 0.002 * i], [sim.lon + 0.01, sim.lat + 0.002 * i]]] as [number, number][][] }));
  assert.equal(lsOrtVagar(sim, tio).avsnitt.length, 8);
});

// Kort #668 steg R3 (DECISIONS #897): rutans två datafiler bär tiden och Trafikverkets fält. Vad som är nytt avgörs i databasen
// (vaglag_hal_sedan, sql/117); här prövas att filerna bär det som kommer därifrån, och ingenting annat.
const R3_TID = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const R3_VAGLAG = [
  { code: 2, text: "Besvärligt (risk för)", info: ["Våt"], road: "E 18", plats: "E 18 Karlstad - Kristinehamn", lan: 17,
    sedan: R3_TID(5), sedanKand: true, ny: true, nySedan: R3_TID(5),
    varning: ["Risk för halka"], orsak: ["Regn"], atgard: ["Halkbekämpning 20 nov. 04:00-08:00"] },
  { code: 2, text: "Besvärligt (risk för)", info: ["Is"], road: "E 18", plats: "E 18 Grums - Karlstad", lan: 17,
    sedan: R3_TID(240), sedanKand: true, ny: false, nySedan: null, varning: [], orsak: [], atgard: [] },
  // Höjd till Mycket besvärligt för två timmar sedan: hal sedan tre dygn, ny sedan höjningen. Början är inte känd.
  { code: 3, text: "Mycket besvärligt", info: [], road: "Väg 61", plats: "Väg 61 Kil - Karlstad", lan: 17,
    sedan: R3_TID(72), sedanKand: false, ny: true, nySedan: R3_TID(2) },
  // Inte hal, men Trafikverket varnar: varningen följer med, tiden gör det inte.
  { code: 1, text: "Normalt", info: ["Torrt"], road: "Väg 61", plats: "Väg 61 Arvika - Högboda", lan: 17, varning: ["Snörök"] },
  // Stående i två dygn: varken ny eller över en vecka.
  { code: 2, text: "Besvärligt (risk för)", info: [], road: "E 4", plats: "E 4 Malmö - Lund", lan: 12, sedan: R3_TID(48), sedanKand: true, ny: false },
];

test("#897 rutans filer: tiden per hal sträcka, Trafikverkets fält där de bär något, och länets tal om nytt och stående", () => {
  const sidor = byggLanssidor({ vaglag: R3_VAGLAG, stationer: [], olyckor: [], now: NOW, tid: true });
  const v = JSON.parse(sidor["data/strackor.json"]).lan.find((l: any) => l.slug === "varmland");
  assert.deepEqual(v.vagar[0].strackor, [
    { plats: "Karlstad - Kristinehamn", halt: true, text: "Besvärligt (risk för)", info: ["Våt"], sedan: R3_TID(5), sedan_kand: true, ny: true,
      ny_sedan: R3_TID(5), varning: ["Risk för halka"], orsak: ["Regn"], atgard: ["Halkbekämpning 20 nov. 04:00-08:00"] },
    { plats: "Grums - Karlstad", halt: true, text: "Besvärligt (risk för)", info: ["Is"], sedan: R3_TID(240), sedan_kand: true, ny: false },
  ], "E 18: den nya bär tiden, ny_sedan och Trafikverkets tre fält; den stående bara tiden");
  assert.deepEqual(v.vagar[1].strackor, [
    { plats: "Kil - Karlstad", halt: true, text: "Mycket besvärligt", info: [], sedan: R3_TID(72), sedan_kand: false, ny: true, ny_sedan: R3_TID(2) },
    { plats: "Arvika - Högboda", halt: false, text: "Normalt", info: ["Torrt"], varning: ["Snörök"] },
  ], "Väg 61: höjningen gör sträckan ny, och en sträcka som inte är hal bär ingen tid");

  const d = JSON.parse(sidor["data/lan.json"]);
  const lan = (slug: string) => d.lan.find((l: any) => l.slug === slug);
  assert.deepEqual([lan("varmland").halt, lan("varmland").ny, lan("varmland").ny_sedan, lan("varmland").vinter_vecka, lan("varmland").vagavsnitt],
    [3, 2, R3_TID(5), 1, 4], "Värmland: tre hala, två nya sedan fem timmar, en stående i över en vecka");
  assert.deepEqual([lan("skane").halt, lan("skane").ny, lan("skane").ny_sedan, lan("skane").vinter_vecka], [1, 0, null, 0],
    "Skåne: en stående i två dygn är varken ny eller över en vecka");
  assert.deepEqual([lan("gotland").halt, lan("gotland").ny, lan("gotland").ny_sedan, lan("gotland").vinter_vecka], [0, 0, null, 0],
    "ett län utan halka säger noll nya, inte ingenting");
  const e18 = d.vag.find((x: any) => x.slug === "e18");
  assert.deepEqual([e18.halt, e18.ny, e18.vinter_vecka], [2, 1, 1], "vägarna bär samma tal");
});

test("#897 rutans filer utan tiden: nycklarna saknas, så att rutan visar raden Halka som förut", () => {
  const utanTid = R3_VAGLAG.map(({ sedan: _s, sedanKand: _k, ny: _n, nySedan: _t, varning: _v, orsak: _o, atgard: _a, ...resten }: any) => resten);
  const sidor = byggLanssidor({ vaglag: utanTid, stationer: [], olyckor: [], now: NOW });
  const d = JSON.parse(sidor["data/lan.json"]);
  for (const l of d.lan) assert.deepEqual(["ny" in l, "ny_sedan" in l, "vinter_vecka" in l], [false, false, false], l.slug);
  assert.equal(d.lan.find((l: any) => l.slug === "varmland").halt, 3, "halt räknas som förut");
  const v = JSON.parse(sidor["data/strackor.json"]).lan.find((l: any) => l.slug === "varmland");
  assert.deepEqual(v.vagar[0].strackor[0], { plats: "Karlstad - Kristinehamn", halt: true, text: "Besvärligt (risk för)", info: ["Våt"] },
    "sträckan ser ut som före #897");
  // Tiden läst men inte för den här sträckan (regeln i databasen och regeln här skulle ha gått isär): sträckan räknas inte som ny.
  const delvis = byggLanssidor({ vaglag: utanTid, stationer: [], olyckor: [], now: NOW, tid: true });
  const dl = JSON.parse(delvis["data/lan.json"]).lan.find((l: any) => l.slug === "varmland");
  assert.deepEqual([dl.halt, dl.ny, dl.vinter_vecka], [3, 0, 0], "en hal sträcka utan tid är varken ny eller över en vecka");
});

test("#897 R5: läns-, väg- och ortsidorna säger ny halkrisk och vinterväglag med rutans ord, och utan tiden som förut", () => {
  const sidor = byggLanssidor({ vaglag: R3_VAGLAG, stationer: [], olyckor: [], now: NOW, tid: true });
  const v = sidor["lan/varmland/index.html"];
  assert.ok(v.includes("Kl. 07:30 rapporterar Trafikverket ny halkrisk på 2 av länets 4 vägavsnitt, som har blivit hala det senaste dygnet, och vinterväglag på 1, som har varit halt längre än så."), "svaret överst");
  assert.ok(v.includes('content="Kl. 07:30: ny halkrisk på 2 och vinterväglag på 1 av 4 vägavsnitt i Värmlands län,'), "sökträffen");
  assert.ok(v.includes('<li><b>E18</b><span class="halt">Ny halkrisk på 1, vinterväglag på 1 av 2 sträckor</span>'), "vägens rad, som rutans flik Vägarna");
  assert.ok(v.includes('<li><b>Väg 61</b><span class="halt">Ny halkrisk på 1 av 2 sträckor</span>'), "höjningen till Mycket besvärligt är ny");
  const lista = v.match(/<h2>Väglaget enligt Trafikverket<\/h2>\n<ul>\n([\s\S]*?)\n<\/ul>/)![1].split("\n");
  assert.deepEqual(lista, [
    "<li>E18 Karlstad–Kristinehamn: Besvärligt (risk för), Våt · ny halkrisk sedan 20 nov. 02:30</li>",
    "<li>Väg 61 Kil–Karlstad: Mycket besvärligt · ny halkrisk sedan 20 nov. 05:30</li>",
    "<li>E18 Grums–Karlstad: Besvärligt (risk för), Is · vinterväglag sedan 10 nov. 07:30</li>",
  ], "de nya först, var och en med sin tid; den nya höjningen räknas från höjningen");
  const sk = sidor["lan/skane/index.html"];
  assert.ok(sk.includes("rapporterar Trafikverket ingen ny halkrisk det senaste dygnet, och vinterväglag på 1 av länets 1 vägavsnitt, som har varit halt längre än ett dygn."), "bara stående");
  assert.ok(sk.includes('<li><b>E4</b>Vinterväglag på 1 av 1 sträcka<small>'), "vinterväglag är aldrig gult");
  assert.ok(sidor["lan/gotland/index.html"].includes("rapporterar Trafikverket ingen halkrisk på länets"), "ingen halka alls");
  const e18 = sidor["vag/e18/index.html"];
  assert.ok(e18.includes("ny halkrisk på 1 av E18:s 2 vägavsnitt, som har blivit halt det senaste dygnet, och vinterväglag på 1, som har varit halt längre än så."), "vägsidan");
  assert.ok(e18.includes('<span class="halt">Ny halkrisk på 1, vinterväglag på 1 av 2 sträckor</span>'), "vägsidan län för län");
  const ort = sidor["ort/karlstad/index.html"];
  assert.ok(ort.includes("rapporterar Trafikverket ny halkrisk på 2 av 3 vägavsnitt till och från Karlstad, och vinterväglag på 1."), "ortssidan");
  assert.ok(ort.includes('<li><b>E18</b>Vinterväglag<small>Grums–Karlstad · Besvärligt (risk för), Is · vinterväglag sedan 10 nov. 07:30</small></li>'), "ortssidans sträcka");
  const ov = sidor["lan/index.html"];
  assert.ok(ov.includes("<th>Län</th><th>Ny halkrisk¹</th><th>Vinterväglag¹</th>"), "översikten delar kolumnen");
  assert.ok(ov.includes('<tr><td><a href="varmland/">Värmlands län</a></td><td>2</td><td>1 av 4</td>'), "Värmlands rad");
  assert.ok(ov.includes('content="Kl. 07:30: ny halkrisk i 1 och vinterväglag i 2 av 21 län,'), "översiktens sökträff");
  assert.ok(v.includes("Ny halkrisk är en sträcka som har blivit hal det senaste dygnet, och vinterväglag en som har varit hal längre än så."), "vanliga frågor förklarar orden");
  // Datawrapper-filerna (tidningarnas diagram läser kolumnnamnen) är oförändrade.
  assert.ok(sidor["data/datawrapper/varmland.csv"].startsWith('"Väg","Halka","Vägbanan","Var"'), "kolumnerna står kvar");
  // Utan tiden: som före R5, och aldrig "ingen ny halkrisk".
  const utan = byggLanssidor({ vaglag: R3_VAGLAG, stationer: [], olyckor: [], now: NOW });
  assert.ok(utan["lan/varmland/index.html"].includes("rapporterar Trafikverket halka eller vinterväglag på 3 av länets 4 vägavsnitt."));
  assert.ok(!Object.values(utan).some((h) => /ny halkrisk|Ny halkrisk¹/.test(h.replace(/Ny halkrisk är en sträcka[^.]*\./g, ""))), "inga nya ord utan tiden");
});

test("ortssidornas textpaket (1/1 2027, DECISIONS #1208): när den senaste halkrisken kom, vad appen gör i rutan och i sökträffen, och centralortens namn i avstånden", () => {
  const bygg = (vaglag: any[], extra: Record<string, unknown> = { tid: true }) => byggLanssidor({ vaglag, stationer: [], olyckor: [], now: NOW, ...extra });
  const svar = (s: string) => s.match(/<p class="svar">([^<]*)<\/p>/)![1];
  const karlstad = (vaglag: any[], extra?: Record<string, unknown>) => svar(bygg(vaglag, extra)["ort/karlstad/index.html"]);
  const med = (i: number, andring: Record<string, unknown>) => R3_VAGLAG.map((s, j) => (j === i ? { ...s, ...andring } : s));

  // 1. När den senaste nya halkrisken kom, efter lägesmeningen. Tiden står redan på sträckans rad; svaret är det som citeras.
  assert.ok(karlstad(R3_VAGLAG).startsWith("Kl. 07:30 rapporterar Trafikverket ny halkrisk på 2 av 3 vägavsnitt till och från Karlstad, och vinterväglag på 1. " +
    "Den senaste kom kl. 05:30, på väg 61 Kil–Karlstad. "), karlstad(R3_VAGLAG));
  assert.ok(karlstad(med(2, { ny: false, nySedan: null })).includes("ny halkrisk på 1 av 3 vägavsnitt till och från Karlstad, och vinterväglag på 2. " +
    "Den kom kl. 02:30, på E18 Karlstad–Kristinehamn. "), "en enda ny sträcka: Den kom");
  assert.ok(karlstad(med(2, { ny: false, nySedan: null }).map((s, j) => (j === 0 ? { ...s, nySedan: R3_TID(10) } : s)))
    .includes("Den kom 19 nov. 21:30, på E18 Karlstad–Kristinehamn. "), "i går kväll: datumet står med, så att klockslaget inte läses som i dag");
  // Samma hämtning ger tider som skiljer på millisekunder (1/1 2027: 11:02:27.179 och 11:02:27.163): samma minut är samtidigt.
  const strax = new Date(NOW.getTime() - 2 * 3_600_000 + 20_000).toISOString();
  assert.ok(karlstad(med(0, { nySedan: strax })).includes("ny halkrisk på 2 av 3 vägavsnitt till och från Karlstad, och vinterväglag på 1. Den nya halkrisken kom kl. 05:30. "),
    "de nya sträckorna blev nya i samma minut: ingen av dem är den senaste, så ingen pekas ut, och meningen går inte att läsa som vinterväglaget");
  assert.ok(karlstad(med(1, { ny: true, nySedan: R3_TID(2) })).includes("ny halkrisk på 3 av 3 vägavsnitt till och från Karlstad. " +
    "Den senaste kom kl. 05:30, på E18 Grums–Karlstad och 1 vägavsnitt till. "), "två av tre delar den senaste tiden: den första nämns och den andra räknas");
  assert.ok(karlstad(R3_VAGLAG.map((s) => (s.lan === 17 && s.code !== 1 ? { ...s, ny: true, nySedan: R3_TID(2) } : s))).includes("ny halkrisk på 3 av 3 vägavsnitt till och från Karlstad. Den nya halkrisken kom kl. 05:30. "), "tre av tre samtidigt");
  for (const [vad, s] of [
    ["utan tiden", karlstad(R3_VAGLAG, {})],
    ["bara vinterväglag", karlstad(med(0, { ny: false, nySedan: null }).map((x, j) => (j === 2 ? { ...x, ny: false, nySedan: null } : x)))],
    ["ny utan känd tid", karlstad(R3_VAGLAG.map((x) => (x.ny ? { ...x, sedan: null, nySedan: null } : x)))],
  ] as const) assert.ok(!/ kom (kl\.|\d)/.test(s), `${vad}: ingen mening om när (${s})`);

  // 2. Rutan under svaret säger vad appen gör, kort nog för två rader på en telefon. Läns- och vägsidornas ruta är som förut.
  const ruta = (s: string) => s.match(/<div class="approta appval">[\s\S]*?<\/p><\/div>/)![0];
  const sidor = bygg(R3_VAGLAG), ort = sidor["ort/karlstad/index.html"];
  assert.ok(ruta(ort).includes('<p class="et">När du kör</p><b>Appen varnar med rösten för halka.</b>'), ruta(ort));
  assert.ok(ruta(ort).match(/<b>([^<]*)<\/b>/)![1].length <= 35, "rubriken är inte längre än den som mätts till två rader på 320 px");
  assert.ok(ruta(ort).includes('<p class="liten">Gratis · inget konto<br>'), "raden under knappen upprepar inte rubriken");
  assert.ok(ruta(ort).includes('?ct=ort">Hämta i App Store</a>'), "knappen och dess kod är som förut");
  for (const k of ["lan/varmland/index.html", "vag/e18/index.html"]) {
    assert.ok(ruta(sidor[k]).includes("<b>Ladda ned appen och få väglaget i realtid i bilen.</b>"), k);
    assert.ok(ruta(sidor[k]).includes("Gratis · rösten varnar medan du kör"), k);
  }

  // 3. Sökträffens beskrivning: appens mening direkt efter läget, där den ryms före klippet. Läns- och vägsidorna som förut.
  assert.ok(ort.includes('<meta name="description" content="Kl. 07:30: ny halkrisk på 2 och vinterväglag på 1 av 3 vägavsnitt till och från Karlstad. ' +
    'Appen varnar med rösten när du kör. Trafikverkets väglag, vägtemperatur och olyckor, uppdaterat var 30:e minut.">'), ort.match(/<meta name="description"[^>]*>/)![0]);
  for (const k of ["lan/varmland/index.html", "vag/e18/index.html", "lan/index.html"]) assert.ok(!sidor[k].includes("Appen varnar med rösten när du kör."), k);

  // 4. Sidorna med centralorten i rubriken (DECISIONS #1205) mäter från centralortens punkt: avstånden säger centralorten, inte kommunen.
  const habo = ORTER.find((o) => o.namn === "Håbo")!;
  const forbi = { code: 2, text: "Besvärligt", info: ["Is"], road: "E 18", plats: "E 18 Ort1 - Ort2", lan: 3,
    linje: [[[habo.lon - 0.2, habo.lat + 0.027], [habo.lon + 0.2, habo.lat + 0.027]]] as [number, number][][] };
  const station = { name: "Ekolsundsbron", yta: -0.6, fukt: false, lan: 3, lon: habo.lon + 0.05, lat: habo.lat };
  const b = byggLanssidor({ vaglag: [forbi], stationer: [station], olyckor: [], now: NOW })["ort/habo-balsta/index.html"];
  assert.equal(svar(b), "Kl. 07:30 rapporterar Trafikverket halka eller vinterväglag på 1 av 1 vägavsnitt inom 10 km från Bålsta. " +
    "1 vägväderstation inom 30 km från Bålsta visar vägbana på 0 °C eller kallare, kallast −0,6 °C vid Ekolsundsbron.");
  assert.ok(b.includes('content="Kl. 07:30: halka eller vinterväglag på 1 av 1 vägavsnitt inom 10 km från Bålsta, vägbanan −0,6 °C vid Ekolsundsbron. Appen varnar'));
  assert.ok(b.includes("vid Trafikverkets vägväderstationer inom 30 km från Bålsta, kallast först:"), "stycket längre ned mäter från samma punkt");
  assert.ok(!b.includes("km från Håbo"), "inget avstånd från kommunen");
  assert.ok(b.includes("<h1>Är det halt i Bålsta och Håbo just nu?</h1>") && b.includes("<h2>Vägarna runt Håbo</h2>"), "rubrikerna är som förut");
  const tomma = byggLanssidor({ vaglag: [], stationer: [], olyckor: [], now: NOW });
  assert.ok(svar(tomma["ort/habo-balsta/index.html"]).startsWith("Kl. 07:30 rapporterar Trafikverket inget väglag för vägarna vid Bålsta."));
  // Namnregeln: "till och från" bär kommunens namn som förut, som rubriken längre ned. Avsnitten kan bära det namnet (Sigtuna, Åre),
  // som är en egen ort. Avståndet till stationerna mäts från centralortens punkt och säger den.
  const tumba = [1, 2].map((i) => ({ code: 1, text: "Normalt", info: [], road: "Väg 226", plats: `Väg 226 Tumba - Ort${i}`, lan: 1 }));
  const bot = ORTER.find((o) => o.namn === "Botkyrka")!;
  const botSida = byggLanssidor({ vaglag: tumba, stationer: [{ name: "Tullinge", yta: 1.5, fukt: false, lan: 1, lon: bot.lon + 0.05, lat: bot.lat }], olyckor: [], now: NOW })["ort/botkyrka/index.html"];
  assert.equal(svar(botSida), "Kl. 07:30 rapporterar Trafikverket ingen halka på 2 vägavsnitt till och från Botkyrka. " +
    "Vägväderstationen inom 30 km från Tumba, Tullinge, visar vägbana på 1,5 °C.");
  assert.ok(botSida.includes("<h2>Vägarna till och från Botkyrka</h2>"));
  // Kommunens namn bär redan ortens (Malung-Sälen), och en ort utan centralort: som förut.
  assert.ok(svar(tomma["ort/malung-salen/index.html"]).includes("för vägarna vid Malung-Sälen."));
  assert.ok(svar(tomma["ort/simrishamn/index.html"]).includes("för vägarna vid Simrishamn."));
});

test("#897 kartkärnan: tiden och fälten läses i en egen fråga, och ett fel där stoppar inte sidorna", async () => {
  const db = (tid: Record<string, unknown>[] | "kastar"): Q => async (text) => {
    if (text === VAGLAG_TID_SQL) { if (tid === "kastar") throw new Error("function vaglag_hal_sedan() does not exist"); return tid; }
    if (text.includes("CROSS JOIN LATERAL")) return [];
    if (text.includes("FROM road_conditions")) return [
      { segment_id: "S1", condition_code: "2", condition_text: "Besvärligt (risk för)", condition_info: ["Is"], road_number: "E 10",
        location_text: "E 10 Kiruna - Skaulo", modified_time: "2026-11-20T06:00:00Z", lan: "25", g: { type: "LineString", coordinates: [[20.2, 67.8], [20.3, 67.9]] } },
      { segment_id: "S2", condition_code: "1", condition_text: "Normalt", condition_info: [], road_number: "E 10",
        location_text: "E 10 Skaulo - Stenbron", modified_time: "2026-11-20T06:00:00Z", lan: "25", g: { type: "LineString", coordinates: [[20.3, 67.9], [20.4, 68]] } },
    ];
    if (text.includes("surface_temp_c > 3") || text.includes("FROM weather_latest") || text.includes("FROM deviations") || text.includes("FROM cameras") || text.includes("FROM smhi_warnings")) return [];
    if (text.includes("FROM polisen_events")) return [{ dygn: "0", vecka: "0", vanligast: null }];
    if (text.includes("FROM waitlist")) return [{ n: 0 }];
    throw new Error("okänd fråga: " + text.slice(0, 60));
  };
  const appVader = [{ id: "W1", yta: -3.2, fukt: false }];
  // Databasen ger tiderna som Date och text[] som listor; en sträcka som inte är hal har NULL i tidens kolumner.
  const med = await buildMapData(db([
    { segment_id: "S1", hal_sedan: new Date(R3_TID(30)), sedan_kand: true, ny: false, ny_sedan: null, trv_varning: ["Risk för halka"], trv_orsak: [], trv_atgard: null },
    { segment_id: "S2", hal_sedan: null, sedan_kand: null, ny: null, ny_sedan: null, trv_varning: [], trv_orsak: [], trv_atgard: [] },
  ]), { now: NOW, appVader });
  const omTiden = (n: string[]) => n.filter((x) => x.startsWith("väglagets tid"));
  assert.deepEqual(omTiden(med.notes), [], "ingen not om tiden när frågan går");
  const strackor = JSON.parse(med.sidor!["data/strackor.json"]).lan.find((l: any) => l.slug === "norrbotten").vagar[0].strackor;
  assert.deepEqual(strackor, [
    { plats: "Kiruna - Skaulo", halt: true, text: "Besvärligt (risk för)", info: ["Is"], sedan: R3_TID(30), sedan_kand: true, ny: false, varning: ["Risk för halka"] },
    { plats: "Skaulo - Stenbron", halt: false, text: "Normalt", info: [] },
  ]);
  const nb = JSON.parse(med.sidor!["data/lan.json"]).lan.find((l: any) => l.slug === "norrbotten");
  assert.deepEqual([nb.halt, nb.ny, nb.ny_sedan, nb.vinter_vecka], [1, 0, null, 0], "Norrbotten: en hal sträcka, ingen ny");

  const utan = await buildMapData(db("kastar"), { now: NOW, appVader });
  assert.equal(omTiden(utan.notes).length, 1);
  assert.match(omTiden(utan.notes)[0], /^väglagets tid och fält: ej läsbara \(function vaglag_hal_sedan\(\) does not exist\)/, "felet står i noten, med källans namn först");
  const nb2 = JSON.parse(utan.sidor!["data/lan.json"]).lan.find((l: any) => l.slug === "norrbotten");
  assert.deepEqual([nb2.halt, "ny" in nb2], [1, false], "sidorna och filerna skrivs ändå, utan nycklarna");
  assert.ok(utan.sidor!["lan/norrbotten/index.html"].includes("halka eller vinterväglag på 1 av länets 2 vägavsnitt"), "länssidan är oförändrad");
});

test("#898 källraden: sidorna som ritar prognosen nämner MET Norway, de andra inte", () => {
  const sidor = byggLanssidor({ vaglag: [], stationer: [], olyckor: [], now: NOW });
  const kalla = (p: string) => sidor[p].match(/<p class="kallor">(.*?)<\/p>/)![1];
  const met = "Prognosen på kartan räknas ur data från MET Norway (CC BY 4.0).";
  for (const l of LAN) assert.ok(kalla(`lan/${l.slug}/index.html`).includes(met), `länssidan ${l.slug} ritar prognosen`);
  for (const o of ORTER) assert.ok(kalla(`ort/${ortAdress(o)}/index.html`).includes(met), `ortsidan ${o.namn} bäddar in livekartan`);
  for (const p of ["lan/index.html", "varningar/index.html", ...VAGAR.map((v) => `vag/${v.slug}/index.html`)])
    assert.ok(!kalla(p).includes("MET Norway"), `${p} har ingen karta och ingen prognos`);
});

test("#899 ansvaret: varje genererad sida börjar sidfoten med ansvaret och länkar till ansvarssidan", () => {
  const sidor = byggLanssidor({ vaglag: [], stationer: [], olyckor: [], now: NOW });
  const html = Object.keys(sidor).filter((p) => p.endsWith(".html"));
  assert.ok(html.length > 300, `alla sidorna prövas (${html.length})`);
  for (const p of html) {
    const kalla = sidor[p].match(/<p class="kallor">(.*?)<\/p>/)?.[1];
    if (kalla === undefined) continue;
    assert.ok(kalla.startsWith("Halkvakt är ett stöd, inte en garanti. "), `${p}: källraden börjar med ansvaret`);
    assert.match(sidor[p], /<nav aria-label="Sidfot">.*?href="(\.\.\/)*ansvar\.html">Ansvar och källor<\/a>/, `${p}: menyn länkar till ansvarssidan`);
  }
});
