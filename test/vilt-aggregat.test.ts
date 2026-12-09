import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aggregera, falt, kommunkarta, lasFil, nyttUrval, RESERV_M, type Kommun } from "../publish/vilt-aggregat.ts";

// Kort #687, DECISIONS #1093. Every row below is made up: the council's raw data never enters this repository.
const HUVUD = "DjurID;OlycksID;Typ av olycka;Datum;Län;Kommun;Viltslag;Lat WGS84;Long WGS84;Lat RT90;Long RT90;Kön";
const rad = (id: string, typ: string, datum: string, kommun: string, art: string, lat: string, lon: string) =>
  `1;${id};${typ};${datum};Provlän;${kommun};${art};${lat};${lon};0;0;Okänt`;
const fil = (...rader: string[]) => [HUVUD, ...rader].join("\r\n") + "\r\n";

// Two square municipalities side by side, and a third with a hole.
const A: Kommun = { k: "9901", n: "Aby", c: [15.5, 60.5], p: [[[15, 60], [16, 60], [16, 61], [15, 61], [15, 60]]] };
const B: Kommun = { k: "9902", n: "Bestad", c: [16.5, 60.5], p: [[[16, 60], [17, 60], [17, 61], [16, 61], [16, 60]]] };
const C: Kommun = { k: "9903", n: "Cevik", c: [18.45, 60.45], p: [[[18, 60], [19, 60], [19, 61], [18, 61], [18, 60]], [[18.4, 60.4], [18.6, 60.4], [18.6, 60.6], [18.4, 60.6], [18.4, 60.4]]] };

test("viltaggregatet: urvalet är väg, fem arter och en olycka per år och OlycksID", () => {
  const u = nyttUrval();
  lasFil(u, fil(
    rad("10", "Väg", "2024-11-05 16:30", "Aby", "Rådjur", "60,5", "15,5"),
    rad("10", "Väg", "2024-11-05 16:30", "Aby", "Rådjur", "60,5", "15,5"),      // the second animal of the same accident
    rad("11", "Järnväg", "2024-11-05 17:00", "Aby", "Älg", "60,5", "15,5"),
    rad("12", "Väg", "2024-11-06 07:00", "Aby", "Utter", "60,5", "15,5"),
    rad("13", "Väg", "2024-13-06 07:00", "Aby", "Älg", "60,5", "15,5"),          // no such month
    rad("14", "Väg", "2025-01-01 00:10", "Bestad", "Vildsvin", "60,5", "16,5"),  // 1 January, carried by the 2024 file
    "1;15;Väg",                                                                   // too few fields
  ));
  lasFil(u, fil(
    rad("14", "Väg", "2025-01-01 00:10", "Bestad", "Vildsvin", "60,5", "16,5"),  // the same accident in the 2025 file
    rad("10", "Väg", "2025-03-01 12:00", "Aby", "Dovhjort", "60,5", "15,5"),     // the id of 2024 again, another year: counts
  ));
  assert.equal(u.rader, 9);
  assert.deepEqual(u.bortfall, { falt: 1, jarnvag: 1, annan_art: 1, datum: 1, dubblett: 2 });
  assert.deepEqual(u.olyckor.map((o) => `${o.ar} ${o.art} ${o.timme}${o.helTimme ? " hel" : ""}`), ["2024 rådjur 16", "2025 vildsvin 0", "2025 dovhjort 12 hel"]);
});

test("viltaggregatet: en fil utan en av kolumnerna är inte rådatafilen och stoppar", () => {
  assert.throws(() => lasFil(nyttUrval(), "DjurID;OlycksID;Datum\r\n1;2;2024-01-01 10:00\r\n"), /kolumnen Typ av olycka saknas/);
});

test("viltaggregatet: ett fält inom citattecken får bära ett semikolon", () => {
  assert.deepEqual(falt('1;"Stor; gata";"säger ""hej""";x'), ["1", "Stor; gata", 'säger "hej"', "x"]);
});

test("viltaggregatet: kommunen är den koordinaterna ligger i, med appens reserv", () => {
  const hitta = kommunkarta([A, B, C]);
  assert.equal(hitta(15.2, 60.9)?.kommun.k, "9901");
  assert.equal(hitta(16.2, 60.9)?.hur, "yta");
  // In the hole of C there is no area, but C's centre is within the reserve.
  assert.equal(innanforHalet(hitta), "reserv");
  // Just outside A's western edge, far from every centre: no answer.
  assert.equal(hitta(14.99, 60.95), null);
  // The reserve is the app's (Kommunkarta.kt and Kommunkarta.swift).
  assert.equal(RESERV_M, 15_000);
});
function innanforHalet(hitta: ReturnType<typeof kommunkarta>) {
  const svar = hitta(18.41, 60.41);
  assert.equal(svar?.kommun.k, "9903");
  return svar?.hur;
}

test("viltaggregatet: talen per kommun, fönstret och det som inte går att placera", () => {
  const u = nyttUrval();
  lasFil(u, fil(
    rad("1", "Väg", "2019-06-10 23:15", "Aby", "Rådjur", "60,5", "15,5"),      // before the window: only in per_ar
    rad("2", "Väg", "2024-11-05 16:00", "Aby", "Rådjur", "60,5", "15,5"),
    rad("3", "Väg", "2024-11-20 16:45", "Aby", "Älg", "60,6", "15,6"),
    rad("4", "Väg", "2025-06-01 23:05", "Fel namn", "Vildsvin", "60,5", "16,5"),  // the column says something else than the map
    rad("5", "Väg", "2025-07-01 03:00", "Aby", "Rådjur", "0", "0"),             // a code, not a place
    rad("6", "Väg", "2025-07-02 03:00", "Aby", "Rådjur", "57,0", "12,0"),       // in the country, but in none of the three
  ));
  const a = aggregera(u.olyckor, [A, B, C], [2021, 2025]);
  assert.equal(a.sista_datum, "2025-07-02");
  assert.deepEqual(a.placering, { yta: 4, reserv: 0, utan_kommun: 1, utan_koordinat: 1 });
  assert.deepEqual(a.kolumnen, { lika: 3, olika: 1 });
  const aby = a.kommuner.find((k) => k.k === "9901")!;
  assert.deepEqual(aby.per_ar, { 2019: 1, 2024: 2 });
  assert.equal(aby.antal, 2);
  assert.deepEqual([aby.per_art["rådjur"], aby.per_art["älg"]], [1, 1]);
  assert.equal(aby.rutnat[10][16], 2);      // November, 16–17
  assert.equal(aby.per_manad[10], 2);
  assert.equal(aby.hel_timme, 1);
  assert.equal(a.kommuner.find((k) => k.k === "9902")!.antal, 1);
  assert.equal(a.kommuner.find((k) => k.k === "9903")!.antal, 0);
  // The country counts the two that could not be placed as well.
  assert.equal(a.riket.antal, 5);
  assert.deepEqual(a.riket.per_ar, { 2019: 1, 2024: 2, 2025: 3 });
});

test("viltaggregatet: registrets kommunfil ger rätt kommun för två kända platser", () => {
  const kommuner = (JSON.parse(readFileSync("data/kommuner/kommuner.json", "utf8")) as { kommuner: Kommun[] }).kommuner;
  const hitta = kommunkarta(kommuner);
  assert.equal(hitta(18.7033, 59.758)?.kommun.n, "Norrtälje");
  assert.equal(hitta(13.0, 55.6)?.kommun.n, "Malmö");
  assert.equal(hitta(5.0, 60.0), null);   // far out at sea
});
