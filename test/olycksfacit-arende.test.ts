// Olycksfacit, steg 3 (DECISIONS #797, kort #376): dagens ärende, de rena delarna. Ärendet ligger i det publika repot: det får
// bära väg, tid, läge, koderna och antalen, aldrig kandidatens tal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ATERKOMMANDE, DYGN_EFTER, MARK, MARKV, type Olycka, arendeKropp, arendeTitel, arendetsAtgarder, atgardsnycklar, atgardsRader,
  bedomning, behoverAtgard, forifylld, kollision, omrade,
  paminnelse, smavagText, svenskDag, svenskTid, vagbit, vagbitsRader, veckaKropp, veckaPaminnelse, veckaTitel, veckansForslag, veckansLasrader }
  from "../supabase/functions/olycksfacit/arende.ts";

const o = (x: Partial<Olycka>): Olycka => ({ tid: "2026-11-06T05:23:00.000Z", vag: "Väg 134", lon: 15.5434, lat: 57.9831,
  utfall: "TYST_TACKT", orsaker: ["A1: väglaget Normalt", "K: fukt saknades", "A2: ingen station inom 5 km"], klass: "TROLIG",
  skal: "singelolycka, yta ≤ 0 °C och fukt", dubblett: false, talade: [], art: "ett fordon", smavag: null, flackvisVat: false, ...x });

test("behoverAtgard: bara tysta olyckor med tydlig eller trolig koppling, aldrig en dubblett", () => {
  assert.equal(behoverAtgard(o({})), true);
  assert.equal(behoverAtgard(o({ utfall: "TYST_OTACKT", klass: "TYDLIG" })), true);
  assert.equal(behoverAtgard(o({ utfall: "VARNADE" })), false, "appen varnade");
  assert.equal(behoverAtgard(o({ klass: "OKLAR" })), false);
  assert.equal(behoverAtgard(o({ klass: "INTE" })), false);
  assert.equal(behoverAtgard(o({ klass: null })), false, "inte klassad än");
  assert.equal(behoverAtgard(o({ dubblett: true })), false);
});

test("svenskTid: klockslaget i svensk tid, också över sommartiden", () => {
  assert.equal(svenskTid("2026-11-06T05:23:00.000Z"), "06:23");
  assert.equal(svenskTid("2026-07-01T05:23:00.000Z"), "07:23");
});

test("arendeKropp: tabellen per klass och utfall, orsakerna, raden att åtgärda och stängningsregeln", () => {
  const k = arendeKropp("2026-11-06", [
    o({}),
    o({ tid: "2026-11-06T05:24:00.000Z", dubblett: true }),
    o({ tid: "2026-11-06T04:23:55.000Z", vag: "E18", utfall: "VARNADE", orsaker: [], klass: "TYDLIG", talade: ["A1", "K"] }),
    o({ tid: "2026-11-06T03:43:00.000Z", vag: "Väg 700", utfall: "TYST_OTACKT", klass: "OKLAR",
        orsaker: ["A1: ingen sträcka", "K: ingen vägpunkt", "A2: ingen station inom 5 km"] }),
  ]);
  assert.ok(k.startsWith(MARK("2026-11-06")));
  assert.ok(k.includes("| TYDLIG | 1 | 0 | 0 | 1 |"));
  assert.ok(k.includes("| TROLIG | 0 | 1 | 0 | 1 |"), "dubbletten räknas inte");
  assert.ok(k.includes("| OKLAR | 0 | 0 | 1 | 1 |"));
  assert.ok(k.includes("| **Summa** | 1 | 1 | 1 | 3 |"));
  assert.ok(k.includes("3 olyckor; 1 dubbletter"));
  assert.ok(k.includes("| A2: ingen station inom 5 km | 2 |"), "orsakerna räknas över de tysta olyckorna");
  assert.ok(!k.includes("| A1: väglaget Normalt | 2 |"));
  const rader = k.split("\n").filter((r) => r.startsWith("- [ ] "));
  assert.equal(rader.length, 1, "bara Kisa ska åtgärdas: E18 varnade, väg 700 är OKLAR");
  assert.ok(rader[0].startsWith("- [ ] 06:23 väg 134 (15.543, 57.983) — tyst, täckt, TROLIG"), "vägen mitt i raden som #882 skriver den");
  assert.ok(rader[0].endsWith(" — område: Fukten syntes inte — **Åtgärd:** i veckans ärende"),
    "missens förbättringsområde (§9.4), och utan förifylld åtgärd läses den i veckans ärende (§11, B)");
  assert.ok(k.includes("**Läsningen**") && k.includes("Det här ärendet stängs av funktionen."), "dagens ärende stängs alltid (§11, B)");
  // §9.4: listan Rätt varning tar E18 (varnade, TYDLIG), inte Kisa (tyst) eller väg 700 (OKLAR).
  const ratt = k.split("\n").filter((r) => r.startsWith("- 05:23"));
  assert.deepEqual(ratt, ["- 05:23 E18 (15.543, 57.983) — TYDLIG (singelolycka, yta ≤ 0 °C och fukt) — varnade: A1, K"]);
  assert.ok(k.includes("**Rätt varning**"));
});

test("bedomning (§9.2): fem bedömningar, ingen för en dubblett eller en oklassad olycka", () => {
  assert.equal(bedomning(o({ utfall: "VARNADE", klass: "TYDLIG" })), "RÄTT VARNING");
  assert.equal(bedomning(o({ utfall: "VARNADE", klass: "TROLIG" })), "RÄTT VARNING");
  assert.equal(bedomning(o({ utfall: "VARNADE", klass: "OKLAR" })), "VARNING, HALKA INTE BEKRÄFTAD");
  assert.equal(bedomning(o({ utfall: "VARNADE", klass: "INTE" })), "VARNING, HALKA INTE BEKRÄFTAD");
  assert.equal(bedomning(o({ utfall: "TYST_TACKT", klass: "TYDLIG" })), "MISS");
  assert.equal(bedomning(o({ utfall: "TYST_OTACKT", klass: "TROLIG" })), "MISS");
  assert.equal(bedomning(o({ utfall: "TYST_TACKT", klass: "OKLAR" })), "OKLAR TYSTNAD");
  assert.equal(bedomning(o({ utfall: "TYST_OTACKT", klass: "INTE" })), "RÄTT TYSTNAD");
  assert.equal(bedomning(o({ dubblett: true })), null);
  assert.equal(bedomning(o({ klass: null })), null);
  // En miss är exakt det som ska ha en åtgärd i dagens ärende (§5).
  for (const u of ["VARNADE", "TYST_TACKT", "TYST_OTACKT"] as const) for (const kl of ["TYDLIG", "TROLIG", "OKLAR", "INTE", null] as const)
    for (const d of [false, true]) { const x = o({ utfall: u, klass: kl, dubblett: d }); assert.equal(bedomning(x) === "MISS", behoverAtgard(x)); }
});

test("omrade (§9.3): varje rad, i ordning, och bara för en miss", () => {
  const k = (s: string, extra: string[] = []) => o({ orsaker: ["A1: väglaget Normalt", `K: ${s}`, "A2: ingen fukt vid stationen", ...extra] });
  assert.equal(omrade(o({ utfall: "TYST_OTACKT", orsaker: ["A1: ingen sträcka", "K: spridningsspärren", "A2: ingen station inom 5 km"] })),
    "Täckningen", "otäckt går före K:s orsak");
  assert.equal(omrade(k("ingen vägpunkt")), "Täckningen");
  assert.equal(omrade(k("spridningsspärren", ["rimfrost"])), "Spridningsspärren", "spärren går före rimfrosten");
  assert.equal(omrade(k("veto")), "Vetot");
  assert.equal(omrade(k("yta över 0")), "Ytan i modellen");
  assert.equal(omrade(k("fukt saknades", ["rimfrost"])), "Rimfrosten");
  assert.equal(omrade(k("fukt saknades")), "Fukten syntes inte");
  assert.equal(omrade(k("ingen timme")), "Kandidatens drift");
  assert.equal(omrade(k("inget värde")), "Kandidatens drift");
  assert.equal(omrade(k("något nytt")), "Övrigt");
  assert.equal(omrade(o({ utfall: "TYST_TACKT", klass: "TROLIG", orsaker: ["A1: väglaget Normalt"] })), "Övrigt", "utan K-orsak");
  assert.equal(omrade(o({ klass: "OKLAR" })), null, "en oklar tystnad är ingen miss");
  assert.equal(omrade(o({ utfall: "VARNADE" })), null);
});

test("veckaKropp (§9.5): bedömningarna, lagren, områdena, fallen, säsongen och förslagen vid minst två missar", () => {
  assert.equal(ATERKOMMANDE, 2);
  const veckans = [
    o({}),                                                                         // miss, Fukten syntes inte
    o({ tid: "2026-11-07T06:10:00.000Z" }),                                        // miss, Fukten syntes inte
    o({ tid: "2026-11-07T06:11:00.000Z", dubblett: true }),                        // dubbletten räknas inte
    o({ tid: "2026-11-07T07:00:00.000Z", orsaker: ["A1: väglaget Normalt", "K: spridningsspärren", "A2: isrisk"] }),  // en spärrmiss
    o({ tid: "2026-11-08T05:00:00.000Z", vag: "E18", utfall: "VARNADE", klass: "TYDLIG", orsaker: [], talade: ["A1", "K"] }),
    o({ tid: "2026-11-08T05:30:00.000Z", utfall: "VARNADE", klass: "OKLAR", orsaker: [], talade: ["A2"] }),
    o({ tid: "2026-11-08T06:00:00.000Z", klass: "INTE", skal: "vilt" }),
  ];
  const k = veckaKropp("2026-V45", "2026-11-06", "2026-11-08", veckans, veckans);
  assert.ok(k.startsWith(MARKV("2026-V45")));
  assert.equal(veckaTitel("2026-V45"), "Olycksfacit vecka 2026-V45");
  for (const r of ["| RÄTT VARNING | 1 |", "| VARNING, HALKA INTE BEKRÄFTAD | 1 |", "| MISS | 3 |", "| OKLAR TYSTNAD | 0 |",
                   "| RÄTT TYSTNAD | 1 |", "| **Summa** | 6 |"]) assert.ok(k.includes(r), r);
  assert.ok(k.includes("(TYDLIG och TROLIG, 4): A1 varnade vid 1, K varnade vid 1, A2 varnade vid 0."), "A2 vid en OKLAR räknas inte");
  assert.ok(k.includes("| Fukten syntes inte | 2 |") && k.includes("| Spridningsspärren | 1 |"));
  assert.ok(k.includes("- 2026-11-08 06:00 E18 (15.543, 57.983) — TYDLIG"), "fallet med dag och svensk tid");
  assert.ok(k.includes("4 halkkopplade olyckor; Halkvakt hade rätt varning vid 1 av dem (25 %) och missade 3."));
  assert.ok(k.includes("**Säljregeln**"));
  const rader = k.split("\n").filter((r) => r.startsWith("- [ ] "));
  assert.deepEqual(rader, ["- [ ] Fukten syntes inte — 2 missar den här veckan, 2 under säsongen — **Åtgärd:** "],
    "bara området med två missar under säsongen är återkommande");
  const egna = veckans.filter((x) => !x.dubblett);
  assert.deepEqual(veckansForslag(egna, egna), [["Fukten syntes inte", 2, 2]]);
  assert.ok(!/pb|narmaste_pb|pb_min|frys_min/.test(k), "inga tal ur kandidaten");
});

test("veckaKropp: en vecka utan återkommande område stängs, och säsongen räknas för sig", () => {
  const sasong = [o({ tid: "2026-11-06T05:00:00.000Z", utfall: "VARNADE", talade: ["A1"] }), o({ tid: "2026-11-10T05:00:00.000Z" })];
  const k = veckaKropp("2026-V46", "2026-11-09", "2026-11-15", [sasong[1]], sasong);
  assert.ok(k.includes("Inget förbättringsområde har en miss den här veckan och 2 eller fler under säsongen.") &&
    k.includes("Ingen rad att åtgärda. Ärendet stängs av funktionen."));
  assert.ok(!k.includes("- [ ] "));
  assert.ok(k.includes("**Säsongen sedan 2026-11-06:** 2 halkkopplade olyckor; Halkvakt hade rätt varning vid 1 av dem (50 %) och missade 1."));
  assert.ok(veckaPaminnelse("2026-V46", 7).startsWith(MARKV("2026-V46")));
  assert.equal(svenskDag("2026-11-08T23:30:00.000Z"), "2026-11-09", "dagen i svensk tid");
});

test("arendeKropp: ett dygn utan något att åtgärda säger det, och inga tal ur kandidaten följer med", () => {
  const k = arendeKropp("2026-11-07", [o({ klass: "INTE", skal: "vilt" })]);
  assert.ok(k.includes("Ingen tyst olycka med tydlig eller trolig koppling till halka det här dygnet"));
  assert.ok(!k.includes("- [ ] "));
  assert.ok(!/pb|narmaste_pb|pb_min/.test(k));
  assert.equal(arendeTitel("2026-11-07"), "Olycksfacit 2026-11-07");
  assert.ok(paminnelse("2026-11-07", 7).startsWith(MARK("2026-11-07")));
});

test("dygnet i går och måndagen efter veckan (TROSKLAR-OLYCKSFACIT §10, DECISIONS #842): båda frågorna i funktionen läser DYGN_EFTER", () => {
  assert.equal(DYGN_EFTER, 1, "dagens ärende gäller dygnet i går, veckans skrivs måndagen efter veckan (förut 2: i förrgår och tisdagen)");
  const index = readFileSync(new URL("../supabase/functions/olycksfacit/index.ts", import.meta.url), "utf8");
  assert.match(index, /::date - \$\{DYGN_EFTER\}::int, interval '1 day'\) AS g\(t\)/, "dygnen: till och med i dag minus DYGN_EFTER");
  assert.match(index, /::date - \(6 \+ \$\{DYGN_EFTER\}::int\)\)::timestamp, interval '7 days'\) AS g\(m\)/,
    "veckorna: måndagen senast DYGN_EFTER + 6 dygn bort, så att söndagen är i går");
  assert.ok(!/::date - [0-9]+[,)]/.test(index), "inget inskrivet antal dygn kvar i frågorna");
  assert.ok(arendeKropp("2026-11-10", []).includes("klassningen när olyckan är minst sex timmar gammal och har lämnat flödet"));
});

// ── Det nya upplägget (TROSKLAR-OLYCKSFACIT §11, DECISIONS #852) ──
test("D2: en kollision på frusen väg är TROLIG och en miss i statistiken, men får ingen åtgärdsrad och inget område", () => {
  const k = o({ art: "flera fordon", skal: "kollision, yta ≤ 0 °C och fukt" });
  assert.equal(kollision(k), true);
  assert.equal(kollision(o({})), false, "ett fordon");
  assert.equal(kollision(o({ art: "flera fordon", klass: "OKLAR" })), false, "bara TROLIG");
  assert.equal(behoverAtgard(k), false);
  assert.equal(bedomning(k), "MISS", "räknas som miss i statistiken");
  assert.equal(omrade(k), null);
  const tva = [k, { ...k, tid: "2026-11-06T06:00:00.000Z" }];
  assert.deepEqual(veckansForslag(tva, tva), [], "två kollisioner gör inget återkommande område");
  const dag = arendeKropp("2026-11-06", [k, { ...k, tid: "2026-11-06T06:00:00.000Z", utfall: "VARNADE", orsaker: [], talade: ["A1"] }]);
  assert.ok(dag.includes("**Kollisioner på frusen väg** (TROLIG, flera fordon; TROSKLAR-OLYCKSFACIT §11): 2, varav 1 där Halkvakt varnade."));
  assert.ok(!dag.includes("- [ ] "), "ingen åtgärdsrad");
  assert.ok(dag.includes("— TROLIG (kollision, yta ≤ 0 °C och fukt) — varnade: A1"), "en varnad kollision är rätt varning");
  // Utom kollisionen är en miss fortfarande exakt det som ska ha en åtgärd (§5).
  for (const art of ["ett fordon", "flera fordon", null]) for (const kl of ["TYDLIG", "TROLIG", "OKLAR", "INTE"] as const) {
    const x = o({ art, klass: kl });
    assert.equal(bedomning(x) === "MISS" && !kollision(x), behoverAtgard(x), `${art} ${kl}`);
  }
});

test("A: de förifyllda åtgärderna M1–M3, och fällorna där mönstret inte gäller", () => {
  const otackt = { utfall: "TYST_OTACKT" as const, orsaker: ["A1: ingen sträcka", "K: ingen vägpunkt", "A2: ingen station inom 5 km"] };
  assert.match(forifylld(o({ ...otackt, smavag: "varnar" })) ?? "", /^kort #647 — förifylld \(M1 småväg\): .*småvägsrösten: skulle ha talat\.$/);
  assert.match(forifylld(o({ ...otackt, smavag: "torr" })) ?? "", /^kort #647 .*småvägsrösten: teg, torrt\.$/);
  assert.equal(forifylld(o({ ...otackt, smavag: "ingen småvägspunkt" })), null, "M1 kräver en punkt inom 0,5 km");
  assert.equal(forifylld(o({ ...otackt, smavag: null })), null, "M1 kräver lagret (olyckor före sql/110)");
  assert.equal(forifylld(o({ smavag: "varnar" })), null, "M1 gäller bara otäckta: en täckt miss har en egen orsak");
  const rimfrost = { klass: "TROLIG" as const, skal: "singelolycka, yta ≤ 0 °C och rimfrost" };
  assert.match(forifylld(o(rimfrost)) ?? "", /^kort #727 — förifylld \(M2 rimfrost\): .*rimfrostuppföljningen\.$/,
    "rimfrostuppföljningen sedan 24/12 (DECISIONS #1183); kort #710 är stängt efter diagnosen");
  assert.equal(forifylld(o({ ...rimfrost, utfall: "TYST_OTACKT" })), null, "M2 gäller bara täckta");
  assert.equal(forifylld(o({ klass: "TYDLIG", skal: "halkord i texten och yta ≤ +1 °C" })), null, "M2 kräver TROLIG");
  assert.equal(forifylld(o({})), null, "TROLIG på fukt utan fläckvis Våt passar inget mönster");
  assert.match(forifylld(o({ flackvisVat: true })) ?? "", /^kort #645 — förifylld \(M3 fläckvis Våt\)/);
  assert.equal(forifylld(o({ flackvisVat: true, orsaker: ["A1: väglaget Normalt", "K: spridningsspärren"] })), null,
    "M3 kräver att K räknade sträckan torr");
  assert.equal(forifylld(o({ flackvisVat: true, utfall: "VARNADE" })), null, "bara en miss förifylls");
  assert.equal(forifylld(o({ ...rimfrost, art: "flera fordon" })), null, "en kollision får ingen rad alls");
  // I dagens ärende: en förifylld rad är bokförd ([x]); småvägsrösten står i ord, aldrig med tal.
  const dag = arendeKropp("2026-11-06", [o({ ...otackt, smavag: "varnar" }), o({ tid: "2026-11-06T06:00:00.000Z" })]);
  const x = dag.split("\n").filter((r) => r.startsWith("- [x] "));
  assert.equal(x.length, 1);
  assert.ok(x[0].includes(" — småvägsrösten: skulle ha talat — **Åtgärd:** kort #647 — förifylld (M1 småväg)"), x[0]);
  assert.equal(dag.split("\n").filter((r) => r.startsWith("- [ ] ")).length, 1, "den andra läses i veckans ärende");
  assert.equal(smavagText(o({ smavag: "fryser inte" })), "teg, fryser inte");
  assert.ok(!/pb|ned|mmh|N3/.test(dag), "inga tal ur kuvösen eller kandidaten");
});

// §18 (DECISIONS #1118): missarna där småvägsrösten finns. Raderna från 12/12 2026 står som de stod i det publika ärendet för dygnet:
// MET:s temperatur saknades, rösten hade ingen timme, och missarna hamnade under Täckningen med kort #647.
const OTACKT = { utfall: "TYST_OTACKT" as const, orsaker: ["A1: ingen sträcka", "K: ingen vägpunkt", "A2: ingen station inom 5 km"] };
const DEN_12 = [
  o({ tid: "2026-12-12T12:42:00.000Z", vag: "Väg 27", lon: 13.884, lat: 57.166 }),
  o({ ...OTACKT, tid: "2026-12-12T13:47:00.000Z", vag: "Väg 1195", lon: 18.397, lat: 60.276, smavag: "ingen timme", smavagPa: true }),
  o({ ...OTACKT, tid: "2026-12-12T15:52:00.000Z", vag: "Väg 510", lon: 14.931, lat: 58.165, smavag: "ingen timme", smavagPa: true }),
  o({ ...OTACKT, tid: "2026-12-12T15:52:00.000Z", vag: null, lon: 18.529, lat: 60.251, smavag: "ingen timme", smavagPa: true }),
];

test("§18 områdena: rösten stod still är drift, rösten teg är regeln, och utan påslagen röst är det täckningen", () => {
  const s = (smavag: string | null, x: Partial<Olycka> = {}) => omrade(o({ ...OTACKT, smavag, smavagPa: true, ...x }));
  assert.equal(s("ingen timme"), "Småvägsröstens drift");
  assert.equal(s("torr"), "Småvägsröstens regel");
  assert.equal(s("fryser inte"), "Småvägsröstens regel");
  assert.equal(s("ingen småvägspunkt", { smavagPa: false }), "Täckningen", "ingen punkt: en verklig brist på täckning");
  assert.equal(s(null, { smavagPa: undefined }), "Täckningen", "utan lagret");
  assert.equal(s("gallrad"), "Täckningen", "vad rösten sa går inte att avgöra");
  for (const u of ["ingen timme", "torr", "fryser inte"])
    for (const pa of [false, undefined]) assert.equal(s(u, { smavagPa: pa }), "Täckningen", `${u}: brytaren av, som före 25/11`);
  // K: ingen vägpunkt räcker, också när A1 hade en sträcka.
  assert.equal(s("ingen timme", { utfall: "TYST_TACKT" }), "Småvägsröstens drift");
  // Där kandidaten hade en vägpunkt avgör kandidatens orsak, som förut.
  const k = (orsak: string, smavag: string) => omrade(o({ orsaker: ["A1: ingen sträcka", `K: ${orsak}`], smavag, smavagPa: true }));
  assert.equal(k("ingen timme", "ingen timme"), "Kandidatens drift");
  assert.equal(k("fukt saknades", "torr"), "Fukten syntes inte");
  // Bara en miss har ett område.
  assert.equal(s("ingen timme", { klass: "OKLAR" }), null);
  assert.equal(s("ingen timme", { art: "flera fordon" }), null, "en kollision får inget område (D2)");
  assert.equal(s("ingen timme", { utfall: "VARNADE" }), null);
});

test("§18 M4: driftlarmet i stället för kort #647 när rösten stod still, och M1 som förut annars", () => {
  const f = (smavag: string, x: Partial<Olycka> = {}) => forifylld(o({ ...OTACKT, smavag, smavagPa: true, ...x })) ?? "";
  assert.match(f("ingen timme"), /^driftlarmet — förifylld \(M4 småvägsröstens drift\): /);
  assert.doesNotMatch(f("ingen timme"), /kort #/, "orsaken är driften, inte vägen");
  assert.match(f("ingen timme", { utfall: "TYST_TACKT" }), /^driftlarmet — /, "M4 följer området, också när A1 hade en sträcka");
  assert.match(f("torr"), /^kort #647 — förifylld \(M1 småväg\)/);
  assert.match(f("fryser inte"), /^kort #647 — /);
  assert.match(f("ingen timme", { smavagPa: false }), /^kort #647 — /, "brytaren av: rösten kunde inte ha talat, så M1 gäller");
  assert.equal(f("ingen timme", { art: "flera fordon" }), "", "en kollision får ingen rad alls");
});

test("§18 med 12/12: de tre missarna blir småvägsröstens drift, i dygnets ärende, i veckans tabeller och under säsongen", () => {
  assert.deepEqual(DEN_12.map(omrade), ["Fukten syntes inte", "Småvägsröstens drift", "Småvägsröstens drift", "Småvägsröstens drift"]);
  const dag = arendeKropp("2026-12-12", DEN_12).split("\n");
  const bokforda = dag.filter((r) => r.startsWith("- [x] "));
  assert.deepEqual(bokforda.map((r) => r.slice(6, 11)), ["14:47", "16:52", "16:52"]);
  for (const r of bokforda) {
    assert.ok(r.includes(" — område: Småvägsröstens drift — småvägsrösten: ingen timme — **Åtgärd:** driftlarmet — förifylld (M4"), r);
    assert.ok(!r.includes("#647"), r);
  }
  assert.equal(dag.filter((r) => r.startsWith("- [ ] ")).length, 1, "väg 27 läses i veckans ärende, som förut");
  // Veckan: områdena summerar till missarna, och missarna räknas på driftlarmet i tabellen per åtgärd, före de andra utan kort.
  const lasdagar = new Set(["2026-12-12"]);
  const vecka = veckaKropp("2026-V50", "2026-12-07", "2026-12-13", DEN_12, DEN_12, lasdagar);
  assert.ok(vecka.includes("| Område | Missar |\n| :-- | --: |\n| Småvägsröstens drift | 3 |\n| Fukten syntes inte | 1 |"));
  assert.ok(!vecka.includes("| Täckningen |"));
  const per = atgardsRader("2026-12-07", "2026-12-13", [...DEN_12, o({ ...OTACKT, tid: "2026-12-12T16:00:00.000Z", smavag: "torr", smavagPa: true })],
    lasdagar, [{ dag: "2026-12-01", nycklar: ["ingen åtgärd"] }]).filter((r) => /^\| (?!Åtgärd|:--)/u.test(r));
  assert.deepEqual(per, ["| kort #647 | 1 | 1 |", "| driftlarmet | 3 | 3 |", "| ingen åtgärd | 0 | 1 |", "| läses i det här ärendet | 1 | 1 |"]);
});

test("B: veckans ärende tar missarna utan förifylld åtgärd, bara från de dygn som lämnade dem dit", () => {
  const veckans = [
    o({ tid: "2026-11-16T05:00:00.000Z" }),                                                    // dygn med veckoläsning: läses här
    o({ tid: "2026-11-17T05:00:00.000Z", flackvisVat: true }),                                 // förifylld (M3): inte här
    o({ tid: "2026-11-18T05:00:00.000Z" }),                                                    // dygn utan veckoläsning (äldre ärende)
    o({ tid: "2026-11-16T06:00:00.000Z", utfall: "VARNADE", talade: ["K"] }),                  // varnade
  ];
  const lasdagar = new Set(["2026-11-16", "2026-11-17"]);
  assert.deepEqual(veckansLasrader(veckans, lasdagar).map((x) => x.tid), ["2026-11-16T05:00:00.000Z"]);
  const k = veckaKropp("2026-V47", "2026-11-16", "2026-11-22", veckans, veckans, lasdagar);
  const rader = k.split("\n").filter((r) => r.startsWith("- [ ] "));
  assert.deepEqual(rader, [
    "- [ ] 2026-11-16 06:00 väg 134 (15.543, 57.983) — tyst, täckt, TROLIG (singelolycka, yta ≤ 0 °C och fukt) — A1: väglaget Normalt · " +
      "K: fukt saknades · A2: ingen station inom 5 km — område: Fukten syntes inte — **Åtgärd:** ",
    "- [ ] Fukten syntes inte — 3 missar den här veckan, 3 under säsongen — **Åtgärd:** ",
  ], "missen att läsa, och det återkommande området räknar alla tre missar, också den förifyllda och den från dygnet utan veckoläsning");
  assert.ok(k.includes("**Stängningsregeln:**"));
  assert.ok(k.includes("| kort #645 | 1 | 1 |") && k.includes("| läses i det här ärendet | 1 | 1 |"),
    "per åtgärd (§16): den förifyllda på sitt kort, den att läsa här; dygnet utan veckoläsning står i sitt eget ärende");
  assert.equal(veckaKropp("2026-V47", "2026-11-16", "2026-11-22", veckans.slice(3), veckans, lasdagar).includes("Ingen rad att åtgärda."), true);
});

test("E: nämnaren per klass, med INTE delad på viltet och värmen", () => {
  const veckans = [
    o({ utfall: "VARNADE", talade: ["A1"] }), o({ tid: "2026-11-06T06:00:00.000Z" }),
    o({ tid: "2026-11-06T07:00:00.000Z", art: "flera fordon", utfall: "VARNADE", talade: ["K"] }),
    o({ tid: "2026-11-06T08:00:00.000Z", klass: "INTE", skal: "yta över +3 °C" }),
    o({ tid: "2026-11-06T09:00:00.000Z", klass: "INTE", skal: "yta över +3 °C", utfall: "VARNADE", talade: ["A2"] }),
    o({ tid: "2026-11-06T10:00:00.000Z", klass: "INTE", skal: "vilt" }),
    o({ tid: "2026-11-06T11:00:00.000Z", klass: "OKLAR", dubblett: true }),
  ];
  const k = veckaKropp("2026-V45", "2026-11-06", "2026-11-08", veckans, veckans);
  for (const r of ["| TYDLIG | 0 | 0 | – |", "| TROLIG, ett fordon | 2 | 1 | 50 % |", "| TROLIG, kollision | 1 | 1 | 100 % |",
                   "| OKLAR | 0 | 0 | – |", "| INTE, vilt | 1 | 0 | 0 % |", "| INTE, varmt | 2 | 1 | 50 % |"]) assert.ok(k.includes(r), r);
  assert.ok(k.includes("**Nämnaren**"));
  assert.ok(k.includes("| TROLIG, rimfrost | 0 | 0 | – |") && !k.includes("Utan klassen TROLIG, rimfrost"),
    "utan rimfrostolyckor står raden med noll och säsongsraden som förut");
  // DECISIONS #1183: TROLIG på rimfrost står för sig i nämnaren och lyfts ur ett fordon; säsongens andel också utan klassen.
  const rim = { klass: "TROLIG" as const, skal: "singelolycka, yta ≤ 0 °C och rimfrost" };
  const medRim = [...veckans, o({ ...rim, tid: "2026-11-07T06:00:00.000Z", utfall: "VARNADE", talade: ["A1"] }),
    o({ ...rim, tid: "2026-11-07T07:00:00.000Z" }), o({ ...rim, tid: "2026-11-07T08:00:00.000Z", art: "flera fordon" })];
  const kr = veckaKropp("2026-V45", "2026-11-06", "2026-11-08", medRim, medRim);
  for (const r of ["| TROLIG, ett fordon | 2 | 1 | 50 % |", "| TROLIG, rimfrost | 2 | 1 | 50 % |", "| TROLIG, kollision | 2 | 1 | 50 % |"])
    assert.ok(kr.includes(r), r);
  assert.ok(kr.includes("Halkvakt hade rätt varning vid 3 av dem (50 %) och missade 3. Utan klassen TROLIG, rimfrost (2 olyckor, " +
    "DECISIONS #1183): rätt varning vid 2 av 4 (50 %)."), "kollisionen på rimfrost är en kollision, inte klassen");
});

test("§9.5 punkt 8 (DECISIONS #925): lagren tillsammans, raderna utesluter varandra och summerar till de halkkopplade", () => {
  const sasong = [
    o({ utfall: "VARNADE", talade: ["A1", "K"] }),
    o({ tid: "2026-11-06T06:00:00.000Z", utfall: "VARNADE", talade: ["A1", "K", "A2"] }),   // A2 med: fortfarande "Både A1 och K"
    o({ tid: "2026-11-06T07:00:00.000Z", utfall: "VARNADE", talade: ["A1", "A2"] }),        // bara A1, fast A2 också talade
    o({ tid: "2026-11-06T08:00:00.000Z", utfall: "VARNADE", talade: ["K"] }),
    o({ tid: "2026-11-06T09:00:00.000Z", utfall: "VARNADE", talade: ["A2"] }),
    o({ tid: "2026-11-06T10:00:00.000Z" }),                                                  // tyst
    o({ tid: "2026-11-06T11:00:00.000Z", klass: "OKLAR", utfall: "VARNADE", talade: ["K"] }), // inte halkkopplad: räknas inte
    o({ tid: "2026-11-06T12:00:00.000Z", dubblett: true, utfall: "VARNADE", talade: ["K"] }), // dubbletten räknas inte
  ];
  const veckans = sasong.slice(3);
  const k = veckaKropp("2026-V45", "2026-11-06", "2026-11-08", veckans, sasong);
  for (const r of ["| Både A1 och K | 0 | 2 | 33 % |", "| Bara A1 | 0 | 1 | 17 % |", "| Bara K | 1 | 1 | 17 % |",
                   "| Varken A1 eller K, men ett annat lager | 1 | 1 | 17 % |", "| Inget lager | 1 | 1 | 17 % |",
                   "| **Summa** | 3 | 6 | 100 % |"]) assert.ok(k.includes(r), r);
  assert.ok(k.indexOf("**Lagren tillsammans**") > k.indexOf("**Lagren vid de halkkopplade olyckorna**") &&
            k.indexOf("**Lagren tillsammans**") < k.indexOf("**Nämnaren**"), "tabellen står mellan lagren och nämnaren");
  assert.ok(!/pb|narmaste_pb|pb_min|frys_min/.test(k), "inga tal ur kandidaten");
});

test("veckans ärende: rätt varning i TROLIG, väglaget, märks och räknas för sig (DECISIONS #942)", () => {
  const vg = o({ utfall: "VARNADE", talade: ["A1"], skal: "väglaget efteråt, yta ≤ +1 °C", tid: "2026-11-17T06:00:00.000Z" });
  const k = veckaKropp("2026-V47", "2026-11-16", "2026-11-22", [vg], [vg]);
  assert.match(k, /\| TROLIG, väglaget \| 1 \| 1 \| 100 % \|/);
  assert.match(k, /varnade: A1 — anförs inte utåt \(väglaget, §13\)/);
  assert.match(k, /Av de rätta varningarna är 1 i klassen TROLIG, väglaget, och de får inte anföras utåt/);
  assert.doesNotMatch(veckaKropp("2026-V47", "2026-11-16", "2026-11-22", [], [o({ utfall: "VARNADE" })]), /Av de rätta varningarna/);
});

test("veckaKropp (§14, DECISIONS #946): missarna mot facit som inte bygger på stationen, för veckan och säsongen", () => {
  const veckans = [
    o({ klass: "TYDLIG" }),                                                        // halkordet: oberoende
    o({ tid: "2026-11-07T06:10:00.000Z", halkaEfter: true }),                      // väglaget efteråt: oberoende
    o({ tid: "2026-11-07T07:10:00.000Z", skal: "väglaget efteråt, yta okänd" }),   // TROLIG, väglaget: oberoende
    o({ tid: "2026-11-07T08:10:00.000Z" }),                                        // bara på stationen
    o({ tid: "2026-11-07T09:10:00.000Z", halkaEfter: false }),                     // bara på stationen
    o({ tid: "2026-11-07T09:11:00.000Z", dubblett: true, halkaEfter: true }),      // dubbletten räknas inte
    o({ tid: "2026-11-08T05:00:00.000Z", utfall: "VARNADE", klass: "TYDLIG", talade: ["A1"] }),   // ingen miss
  ];
  const sasong = [...veckans, o({ tid: "2026-11-01T05:00:00.000Z", halkaEfter: true })];
  const k = veckaKropp("2026-V45", "2026-11-06", "2026-11-08", veckans, sasong);
  assert.ok(k.includes("| Med facit som inte bygger på stationen: halkordet eller väglaget efteråt | 3 | 4 |"), k);
  assert.ok(k.includes("| Bara på stationen | 2 | 2 |"));
  assert.ok(k.includes("| **Summa** | 5 | 6 |"));
});

test("vagbitsRader (§15): vägbiten är vägen i en fast ruta om omkring 10 km, och listan bär bara summor", () => {
  const a = vagbit({ vag: "Väg 40", lon: 13.10, lat: 57.71 }), b = vagbit({ vag: "40", lon: 13.14, lat: 57.73 });
  assert.equal(a.nyckel, b.nyckel, "samma väg, samma ruta, oavsett hur Trafikverket skriver vägen");
  assert.notEqual(vagbit({ vag: "E4", lon: 13.10, lat: 57.71 }).nyckel, a.nyckel, "en annan väg i samma ruta är en annan vägbit");
  assert.notEqual(vagbit({ vag: "40", lon: 13.10, lat: 57.85 }).nyckel, a.nyckel, "nästa band norrut");
  // Rutan är omkring 10 km bred både i syd och i norr.
  for (const lat of [55.6, 67.8]) {
    const r = vagbit({ vag: "E4", lon: 15, lat }), m = /\(([\d.]+), ([\d.]+)\)/.exec(r.namn)!;
    const bredd = (0.09 / Math.cos((Number(m[2]) * Math.PI) / 180)) * 111.32 * Math.cos((Number(m[2]) * Math.PI) / 180);
    assert.ok(Math.abs(bredd - 10) < 0.1, `${lat}: ${bredd}`);
  }
  assert.equal(vagbit({ vag: null, lon: 13.1, lat: 57.71 }).namn.startsWith("Okänd väg kring"), true);

  const vid = (x: Partial<Olycka>) => o({ lon: 13.10, lat: 57.71, vag: "Väg 40", ...x });
  const sasong = [vid({}), vid({ utfall: "VARNADE", talade: ["A1"] }), vid({ tid: "2026-11-17T05:00:00.000Z" }),
    o({}), o({ tid: "2026-11-17T06:00:00.000Z" }), o({ lon: 20, lat: 65 })];
  const veckans = sasong.filter((x) => x.tid.startsWith("2026-11-17"));
  const r = vagbitsRader(veckans, sasong);
  assert.equal(r.length, 4, "två vägbitar med minst två, den ensamma står inte med");
  assert.match(r[2], /^\| Väg 40 kring \(13\.\d\d, 57\.73\) \| 3 \| 1 \| 1 \|$/);
  assert.match(r[3], /^\| Väg 134 kring \(15\.\d\d, 58\.00\) \| 2 \| 1 \| 0 \|$/);
  assert.deepEqual(vagbitsRader([], [o({})]), ["Ingen vägbit har 2 olyckor eller fler under säsongen."]);
});

test("veckaKropp: topplistorna per vägbit står i ärendet, halkolyckorna för sig och utan dubbletter", () => {
  const sasong = [o({}), o({ tid: "2026-11-17T06:00:00.000Z" }), o({ tid: "2026-11-17T06:01:00.000Z", dubblett: true }),
    o({ tid: "2026-11-17T07:00:00.000Z", klass: "INTE", skal: "vilt" })];
  const k = veckaKropp("2026-V47", "2026-11-16", "2026-11-22", sasong.slice(1), sasong);
  assert.ok(k.includes("**Vägbitarna med flest olyckor** (TROSKLAR-OLYCKSFACIT §15)"));
  const halk = k.indexOf("*Halkolyckorna*"), alla = k.indexOf("*Alla olyckor:*");
  assert.ok(halk > 0 && alla > halk);
  assert.match(k.slice(halk, alla), /\| Väg 134 kring \([\d., ]+\) \| 2 \| 1 \| 0 \|/, "viltet räknas inte bland halkolyckorna");
  assert.match(k.slice(alla), /\| Väg 134 kring \([\d., ]+\) \| 3 \| 2 \| 0 \|/, "dubbletten räknas inte");
});

// ── Tillägget 8/12 (TROSKLAR-OLYCKSFACIT §16, DECISIONS #1072) ──
test("§16: ett område med en miss i veckan är återkommande när säsongen har två, och ett område utan miss i veckan står inte med", () => {
  const sparr = (tid: string) => o({ tid, orsaker: ["A1: väglaget Normalt", "K: spridningsspärren"] });
  const veckans = [o({ tid: "2026-11-17T05:00:00.000Z" })];                                  // Fukten syntes inte, en i veckan
  const sasong = [o({ tid: "2026-11-10T05:00:00.000Z" }), sparr("2026-11-10T06:00:00.000Z"), sparr("2026-11-11T06:00:00.000Z"), ...veckans];
  assert.deepEqual(veckansForslag(veckans, sasong), [["Fukten syntes inte", 1, 2]], "spärren har två under säsongen men ingen i veckan");
  const k = veckaKropp("2026-V47", "2026-11-16", "2026-11-22", veckans, sasong);
  assert.deepEqual(k.split("\n").filter((r) => r.startsWith("- [ ] ")),
    ["- [ ] Fukten syntes inte — 1 miss den här veckan, 2 under säsongen — **Åtgärd:** "]);
  assert.deepEqual(veckansForslag(veckans, veckans), [], "en ensam miss under säsongen är inget mönster");
});

test("§16: åtgärden läses ur raderna i de tidigare ärendena", () => {
  assert.deepEqual(atgardsnycklar("kort #645 och kort #647 — olyckan låg nära väg 86, se kort #9"), ["kort #645", "kort #647"],
    "korten före första tankstrecket");
  assert.deepEqual(atgardsnycklar("kort #675 (Ytan i modellen) och kort #46 (rimfrost vid stationen)."), ["kort #675", "kort #46"]);
  assert.deepEqual(atgardsnycklar("kort #683 (orsaken är *K: uppehåll*; DECISIONS #1009)"), ["kort #683"], "ett besluts nummer är inget kort");
  assert.deepEqual(atgardsnycklar("*ingen åtgärd* i regeln — kandidatens drift rättas i kort #642"), ["ingen åtgärd"]);
  assert.deepEqual(atgardsnycklar("en fråga i bedömningens §4.2"), ["fråga i §4.2"]);
  assert.deepEqual(atgardsnycklar("läst"), ["annat"]);
  const rad = (kryss: string, dag: string, atgard: string) => `- [${kryss}] ${dag}05:23 väg 134 (15.543, 57.983) — tyst, täckt, ` +
    `TROLIG (singelolycka) — K: fukt saknades — område: Fukten syntes inte — småvägsrösten: teg, torrt — **Åtgärd:** ${atgard}`;
  const vecka = [rad("x", "2026-11-17 ", "kort #711 (daggpunktsvägen)"), rad(" ", "2026-11-18 ", ""),
    "- [x] Fukten syntes inte — 2 missar — **Åtgärd:** kort #711", "text"].join("\n");
  assert.deepEqual(arendetsAtgarder(vecka), [{ dag: "2026-11-17", nycklar: ["kort #711"] }, { dag: "2026-11-18", nycklar: ["ingen åtgärd än"] }],
    "områdesraden räknas inte, och en rad utan kryss har ingen åtgärd än");
  const dygn = [rad("x", "", "kort #46 — Trafikverket skrev bara fläckvis Torrt"), rad(" ", "", "i veckans ärende")].join("\n");
  assert.deepEqual(arendetsAtgarder(dygn, "2026-11-08"), [{ dag: "2026-11-08", nycklar: ["kort #46"] }],
    "dygnets rad som lämnades till veckans ärende räknas där");
});

test("§16: missarna per åtgärd, de förifyllda på sitt kort, veckans övriga lästa här och de tidigare ur raderna", () => {
  const rimfrost = { klass: "TROLIG" as const, skal: "singelolycka, yta ≤ 0 °C och rimfrost" };
  const sasong = [
    o({ tid: "2026-11-10T05:00:00.000Z" }),                                       // dygn före veckoläsningen: i dygnets ärende
    o({ ...rimfrost, tid: "2026-11-16T05:00:00.000Z" }),                          // förra veckan, förifylld (M2)
    o({ tid: "2026-11-17T05:00:00.000Z" }),                                       // förra veckan, läst i förra veckans ärende
    o({ ...rimfrost, tid: "2026-11-24T05:00:00.000Z" }),                          // veckan, förifylld (M2)
    o({ tid: "2026-11-25T05:00:00.000Z" }),                                       // veckan, läses här
    o({ tid: "2026-11-25T06:00:00.000Z", utfall: "VARNADE", talade: ["A1"] }),    // ingen miss
  ];
  const lasdagar = new Set(["2026-11-16", "2026-11-17", "2026-11-24", "2026-11-25"]);
  const tidigare = [{ dag: "2026-11-10", nycklar: ["kort #46"] }, { dag: "2026-11-17", nycklar: ["kort #711", "kort #647"] }];
  const tabell = (r: string[]) => r.filter((x) => x.startsWith("| ") && !x.startsWith("| Åtgärd") && !x.startsWith("| :--"));
  assert.deepEqual(tabell(atgardsRader("2026-11-23", "2026-11-29", sasong, lasdagar, tidigare)), [
    "| kort #46 | 0 | 1 |", "| kort #647 | 0 | 1 |", "| kort #711 | 0 | 1 |", "| kort #727 | 1 | 2 |", "| läses i det här ärendet | 1 | 1 |"]);
  const k = veckaKropp("2026-V48", "2026-11-23", "2026-11-29", sasong.slice(3), sasong, lasdagar, tidigare);
  const i = k.indexOf("**Missarna per åtgärd**");
  assert.ok(i > k.indexOf("| Område (säsongen) | Missar |") && i < k.indexOf("**Säljregeln**"), "tabellen står efter säsongens områden");
  assert.ok(k.includes("| kort #727 | 1 | 2 |"));
  assert.deepEqual(atgardsRader("2026-11-23", "2026-11-29", [], new Set(), []), [], "ingen miss, ingen tabell");
});
