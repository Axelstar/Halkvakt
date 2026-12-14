// Vakternas ärenden (DECISIONS #384, #1125; supabase/functions/vakthund/fyndrader.ts): en kommentar skrivs när fynden ändras, inte varje
// timme. Fallet är ärende #1794: GitHub lämnar de äldsta hundra kommentarerna på första sidan, så från kommentar 101 (1/12) jämförde
// mätvakten med en två veckor gammal rad och skrev i varje varv. Raderna nedan är ur ärendet 14/12.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fyndrader, fyndUtanTal, nyttFynd } from "../supabase/functions/vakthund/fyndrader.ts";
import { strackKropp, STRACKVAKT } from "../supabase/functions/vakthund/strackvakt.ts";

const MARK = "<!-- matvakt -->";
const kropp = (tid: string, ...rader: string[]) => [MARK, `**Mätvakten ${tid}**`, "", ...rader.map((r) => `- ❌ KÖRNING · ${r}`), "", "Bevakade flöden: …"].join("\n");
const stad = (tid: string) => `**kuvos-stad**: senaste körningen failure (${tid})`;
const reels = "**reels**: senaste körningen är grön, men ett steg med continue-on-error föll — läs körningens varningar";

/** GitHubs lista: äldst först, högst hundra per sida, och första sidan när ingen anges. */
const github = (texter: string[]) => {
  const fragor: string[] = [];
  return { fragor, gh: async (path: string) => {
    fragor.push(path);
    const q = new URL(path, "https://x").searchParams, n = Math.min(100, Number(q.get("per_page") ?? 30)), s = Number(q.get("page") ?? 1);
    return texter.slice((s - 1) * n, s * n).map((body) => ({ body }));
  } };
};
const arende = (texter: string[], body = "") => ({ number: 1794, comments: texter.length, body });

test("samma fynd tiger också efter hundra kommentarer, och ett nytt fynd skrivs", async () => {
  const nu = kropp("2026-12-14T10:07", stad("2026-12-14T07:10"), reels);
  for (const n of [1, 99, 100, 101, 200, 201, 413]) {
    const texter = [...Array(n - 1).fill(kropp("2026-12-01T12:07", "**ingest-grannar**: senaste körningen failure (2026-12-01T11:24)")), nu];
    const { gh } = github(texter);
    assert.equal(await nyttFynd(gh, arende(texter), MARK, kropp("2026-12-14T11:07", stad("2026-12-14T07:10"), reels), fyndUtanTal), false, `${n} kommentarer, samma fynd`);
    assert.equal(await nyttFynd(gh, arende(texter), MARK, kropp("2026-12-14T11:07", reels), fyndUtanTal), true, `${n} kommentarer, kuvos-stad blev grön`);
  }
});

test("utan kommentarer jämförs med ärendets egen text", async () => {
  const { gh } = github([]);
  const a = arende([], kropp("2026-12-14T07:07", reels));
  assert.equal(await nyttFynd(gh, a, MARK, kropp("2026-12-14T08:07", reels), fyndUtanTal), false);
  assert.equal(await nyttFynd(gh, a, MARK, kropp("2026-12-14T08:07", reels, stad("2026-12-14T07:10")), fyndUtanTal), true);
});

test("en människas kommentar i ärendet gör inte fyndet nytt", async () => {
  const texter = [kropp("2026-12-14T07:07", reels), "Läst, Axel ger behörigheten."];
  assert.equal(await nyttFynd(github(texter).gh, arende(texter), MARK, kropp("2026-12-14T08:07", reels), fyndUtanTal), false);
});

test("mätvakten: ett nytt klockslag eller en timme till är samma fel, ett annat flöde eller ett annat fel är det inte", () => {
  const lika = (a: string, b: string) => fyndUtanTal(kropp("2026-12-14T07:07", a)) === fyndUtanTal(kropp("2026-12-14T08:07", b));
  assert.ok(lika(stad("2026-12-14T06:45"), stad("2026-12-14T07:10")), "en omkörning som föll igen");
  assert.ok(lika("**kvalitetstavlan**: 9 h sedan senaste körning, kadens 24 h (frist 3 h)", "**kvalitetstavlan**: 10 h sedan senaste körning, kadens 24 h (frist 3 h)"));
  assert.ok(lika("**radar_precip** tyst i 3.9 h MEDAN 12 stationsmätningar visat nederbörd", "**radar_precip** tyst i 14.1 h MEDAN 230 stationsmätningar visat nederbörd"));
  assert.ok(!lika("**cell-matning-v3**: senaste körningen failure (2026-12-14T06:45)", "**cell-matning-v4**: senaste körningen failure (2026-12-14T06:45)"), "namnet jämförs helt");
  assert.ok(!lika(stad("2026-12-14T06:45"), "**kuvos-stad**: 28 h sedan senaste körning, kadens 24 h (frist 3 h)"), "från rött till uteblivet");
});

test("sträckvaktens tal är fyndet: fler punkter ger en ny kommentar", async () => {
  const v = (punkter: number, tid: string) => strackKropp([{ fran: "370000", till: "370010", punkter, langst_m: 99151 }], tid);
  const texter = [v(32, "2026-12-13T12:07:00Z")];
  assert.equal(await nyttFynd(github(texter).gh, arende(texter), STRACKVAKT, v(32, "2026-12-13T13:07:00Z")), false);
  assert.equal(await nyttFynd(github(texter).gh, arende(texter), STRACKVAKT, v(40, "2026-12-13T13:07:00Z")), true);
  assert.equal(fyndrader(v(32, "x")), "- ❌ 32 punkter på sträcka 370000 hör till 370010 (som längst 99,2 km bort)");
});

test("vakthunden: de tre vakterna jämför här, och ingen läser bara första sidan", () => {
  const src = readFileSync(new URL("../supabase/functions/vakthund/index.ts", import.meta.url), "utf8");
  assert.ok(src.includes("await nyttFynd(gh, minM, MATVAKT, mKropp, fyndUtanTal)"), "mätvakten, utan tal");
  assert.ok(src.includes("await nyttFynd(gh, minS, STRAKVAKT, sKropp)"), "stråkvakten");
  assert.ok(src.includes("await nyttFynd(gh, minK, STRACKVAKT, kropp)"), "sträckvakten, med tal");
  for (const m of src.matchAll(/comments\?per_page=100(.{0,7})/gu)) assert.match(m[1], /^&(since|page)=/u, "en läsning av kommentarer säger vilka");
});
