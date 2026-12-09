// Trendar (DECISIONS #1083): ett inläggs poäng är dess engagemang mot kontots eget median, och gamla inlägg trendar inte.
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-ignore — .mjs utan typer
import { trendrader, engagemang } from "../marknadsforing/trender.mjs";

const NU = "2026-12-09T12:00:00Z";
const m = (id: string, likes: number, kommentarer: number, dagar: number, extra = {}) =>
  ({ id, like_count: likes, comments_count: kommentarer, timestamp: new Date(Date.parse(NU) - dagar * 864e5).toISOString(),
     media_type: "IMAGE", media_url: `https://bild/${id}`, permalink: `https://instagram.com/p/${id}`, caption: `Text ${id}`, ...extra });

test("engagemanget: likes, kommentarer tre gånger, visningar delat med tjugo", () => {
  assert.equal(engagemang({ like_count: 10, comments_count: 2, view_count: 400 }), 10 + 6 + 20);
  assert.equal(engagemang({}), 0);
});

test("poängen är mot kontots median, och ett inlägg äldre än 30 dagar trendar inte", () => {
  const rader = trendrader("ntf_sverige", [m("a", 100, 0, 1), m("b", 100, 0, 2), m("c", 400, 0, 3), m("gammal", 900, 0, 40)], NU);
  assert.deepEqual(rader.map((r: any) => r.id), ["a", "b", "c"]);
  // Median of 100, 100, 400, 900 is 250: the usual post scores 0.4, the strong one 1.6.
  assert.equal(rader.find((r: any) => r.id === "c").poang, 1.6);
  assert.equal(rader[0].konto, "ntf_sverige");
  assert.equal(rader[0].lank, "https://instagram.com/p/a");
});

test("en film visar sin miniatyr, och ett konto utan engagemang delar inte med noll", () => {
  const [r] = trendrader("x", [m("v", 0, 0, 1, { media_type: "VIDEO", thumbnail_url: "https://tumme/v", media_url: "https://film/v" })], NU);
  assert.equal(r.bild, "https://tumme/v");
  assert.equal(r.poang, 0);
});
