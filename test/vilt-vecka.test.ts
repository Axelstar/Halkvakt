// The wildlife pages' week file (kort #687; publish/vilt-vecka.ts). Every row and municipality below is made up: the council's raw
// data and its counts per municipality never enter this repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lasFil, nyttUrval, type Kommun } from "../publish/vilt-aggregat.ts";
import { doldaFalt, prova, RUTA, sjuDygn, veckan, type Veckofil } from "../publish/vilt-vecka.ts";

const HUVUD = "DjurID;OlycksID;Typ av olycka;Datum;Län;Kommun;Viltslag;Lat WGS84;Long WGS84;Lat RT90;Long RT90;Kön";
const rad = (id: string, typ: string, datum: string, art: string, lat: string, lon: string) =>
  `1;${id};${typ};${datum};Provlän;Provkommun;${art};${lat};${lon};0;0;Okänt`;
const fil = (...rader: string[]) => [HUVUD, ...rader].join("\r\n") + "\r\n";
const A: Kommun = { k: "9901", n: "Aby", c: [15.5, 60.5], p: [[[15, 60], [16, 60], [16, 61], [15, 61], [15, 60]]] };
const B: Kommun = { k: "9902", n: "Bestad", c: [16.5, 60.5], p: [[[16, 60], [17, 60], [17, 61], [16, 61], [16, 60]]] };
const FILER = { "2026": { rader: 9, sha256: "x" } };

test("veckofilen: de sju dygnen slutar i förrgår, också över månads- och årsskiftet", () => {
  assert.deepEqual(sjuDygn("2026-12-22"), { fran: "2026-12-14", till: "2026-12-20" });
  assert.deepEqual(sjuDygn("2026-12-23"), { fran: "2026-12-15", till: "2026-12-21" }, "nästa natt flyttar ett dygn");
  assert.deepEqual(sjuDygn("2027-01-03"), { fran: "2026-12-26", till: "2027-01-01" });
  assert.deepEqual(sjuDygn("2027-03-02"), { fran: "2027-02-22", till: "2027-02-28" });
});

test("veckofilen: veckans olyckor räknas per kommun i rutor, och landets år räknar alla i urvalet", () => {
  const u = nyttUrval();
  lasFil(u, fil(
    rad("1", "Väg", "2026-12-15 07:10", "Rådjur", "60,503", "15,501"),
    rad("1", "Väg", "2026-12-15 07:10", "Rådjur", "60,503", "15,501"),   // the second animal of the same accident
    rad("2", "Väg", "2026-12-16 17:00", "Älg", "60,507", "15,519"),      // the same square as 1
    rad("3", "Väg", "2026-12-20 23:50", "Vildsvin", "60,52", "15,55"),   // another square, the week's last evening
    rad("4", "Väg", "2026-12-18 06:00", "Rådjur", "60,5", "16,5"),       // Bestad
    rad("5", "Väg", "2026-12-21 06:00", "Rådjur", "60,5", "15,5"),       // after the week: counted in the year only
    rad("6", "Järnväg", "2026-12-17 06:00", "Älg", "60,5", "15,5"),
    rad("7", "Väg", "2026-12-17 06:00", "Rådjur", "0", "15,5"),          // no usable coordinate: in the year, on no map
    rad("8", "Väg", "2025-06-01 12:00", "Rådjur", "60,5", "15,5"),
    rad("9", "Väg", "2026-12-28 06:00", "Rådjur", "60,5", "15,5"),       // a date after the run: in the year, not in till
  ));
  const v = veckan(u.olyckor, [A, B], "2026-12-22T03:00:00Z", FILER, "2026-12-22");
  assert.equal(v.till, "2026-12-21");
  assert.deepEqual(v.vecka, { fran: "2026-12-14", till: "2026-12-20" });
  assert.deepEqual(v.per_ar, { "2025": 1, "2026": 7 });
  const i = Math.floor(15.501 / RUTA.lon), j = Math.floor(60.503 / RUTA.lat);
  assert.deepEqual(v.kommuner["9901"], { n: 3, r: [[i, j, 2], [Math.floor(15.55 / RUTA.lon), Math.floor(60.52 / RUTA.lat), 1]] });
  assert.equal(v.kommuner["9902"].n, 1);
  assert.equal(Object.keys(v.kommuner).length, 2);
  assert.ok(!JSON.stringify(v).includes("15.501"), "ingen olyckas egen koordinat står i filen");
});

test("veckofilen: vakten släpper inte en fil som inte når de sju dygnens sista dag, går bakåt eller har krympt", () => {
  const fil_ = (till: string, rader: number, idag = "2026-12-22"): Veckofil => ({ schema: 1, kalla: "Nationella viltolycksrådet", hamtad: "",
    till, vecka: sjuDygn(idag), per_ar: {}, kommuner: {}, filer: { "2026": { rader, sha256: "" } } });
  assert.deepEqual(prova(fil_("2026-12-21", 1000), null), []);
  assert.deepEqual(prova(fil_("2026-12-21", 1000), fil_("2026-12-20", 980, "2026-12-21")), [], "natten efter");
  assert.deepEqual(prova(fil_("2026-12-20", 1000), null), [], "rådets nattuppdatering sen: i förrgår räcker");
  assert.match(prova(fil_("2026-12-19", 1000), null)[0], /före de sju dygnens sista dag 2026-12-20/);
  assert.match(prova(fil_("2026-12-20", 1000), fil_("2026-12-21", 1000, "2026-12-21"))[0], /före förra filens/);
  assert.match(prova(fil_("2026-12-21", 940), fil_("2026-12-20", 1000, "2026-12-21"))[0], /krympt/);
  assert.deepEqual(prova(fil_("2026-12-21", 950), fil_("2026-12-20", 1000, "2026-12-21")), [], "fem procent färre går");
});

test("veckofilen: formulärets dolda fält läses med sina tecken", () => {
  const sida = `<form><input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="a&amp;b&#43;c" />
<input type="text" name="sok" value="nej" /><input type="hidden" name="__EVENTVALIDATION" value="x&quot;y" /><input type="hidden" name="tom" /></form>`;
  assert.deepEqual(doldaFalt(sida), { "__VIEWSTATE": "a&b+c", "__EVENTVALIDATION": 'x"y', tom: "" });
});
