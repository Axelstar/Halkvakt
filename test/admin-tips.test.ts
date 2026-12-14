// Tipsen och bildernas ord i admin-funktionen (sql/168, DECISIONS #1082): delarna tips och bildtexter kräver menyvalet
// social, ett tips prövas innan det sparas, en ändring gör ett godkänt tips till förslag igen, och varje ändring loggas med vem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
  resolve: (spec, ctx, next) =>
    spec.startsWith("https://") ? { url: "data:text/javascript,export default function postgres() {}", shortCircuit: true } : next(spec, ctx),
});

let hantera: (req: Request) => Promise<Response> = () => { throw new Error("Deno.serve anropades inte"); };
(globalThis as Record<string, unknown>).Deno = {
  env: { get: (k: string) => ({ SUPABASE_URL: "http://localhost:54321", SUPABASE_SERVICE_ROLE_KEY: "nyckel" } as Record<string, string>)[k] },
  serve: (h: typeof hantera) => { hantera = h; },
};

let menyval: string[] = [];
let anrop: { url: string; metod: string; kropp?: Record<string, unknown> }[] = [];
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = decodeURIComponent(String(input)), metod = init?.method ?? "GET";
  if (url.includes("/auth/v1/user")) return Response.json({ id: "00000000-0000-4000-8000-000000000001" });
  if (url.includes("/rest/v1/admin_behorighet")) return Response.json([{ epost: "malin@exempel.se", menyval }]);
  anrop.push({ url, metod, kropp: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
  if (url.includes("social_tips") && metod === "PATCH") return Response.json(url.includes("id=eq.99") ? [] : [{ id: 3 }]);
  if (url.includes("social_tips") && metod === "POST") return Response.json([{ id: 3 }]);
  if (url.includes("social_santfalskt") && metod !== "GET") return Response.json([{ id: 5, tema: "bro", bakgrund: "https://images.unsplash.com/photo-1?w=1080" }]);
  if (url.includes("social_bilder") && metod === "GET") return Response.json([{ id: 7, tema: "bro", url: "https://images.unsplash.com/photo-1?w=1080" }]);
  if (url.includes("social_bilder")) return Response.json([{ id: 7 }]);
  if (url.includes("social_installning") && metod === "GET")
    return Response.json([{ nyckel: "tips", varde: { takt: "dag", kl: "19:00" }, andrad: "x", andrad_av: "y" },
      { nyckel: "bildtext:appraden", varde: "Ladda ner appen", andrad: "x", andrad_av: "y" }]);
  return Response.json([]);
}) as typeof fetch;

await import("../supabase/functions/admin/index.ts");
const get = (q: string) => hantera(new Request(`http://x/admin?${q}`, { headers: { Authorization: "Bearer t" } }));
const post = (kropp: unknown) => hantera(new Request("http://x/admin", { method: "POST", headers: { Authorization: "Bearer t" }, body: JSON.stringify(kropp) }));
const patch = () => anrop.filter((a) => a.metod === "PATCH" && a.url.includes("social_tips")).at(-1)!;
const nytt = { del: "tips", gor: "skapa", kategori: "sakerhet", rubrik: "Bron fryser först", text: "FB", text_ig: "IG" };

test("tipsen och bildtexterna kräver menyvalet social", async () => {
  menyval = ["statistik"];
  assert.equal((await get("del=tips")).status, 403);
  assert.equal((await post(nytt)).status, 403);
  assert.equal((await get("del=bildtexter")).status, 403);
  menyval = ["social"];
  const r = await (await get("del=tips")).json();
  assert.deepEqual(r.installning, { takt: "dag", kl: "19:00", andrad: "x", andrad_av: "y" });
  assert.deepEqual(await (await get("del=bildtexter")).json(), [{ nyckel: "appraden", text: "Ladda ner appen", andrad: "x", andrad_av: "y" }]);
});

test("ett tips prövas, en ändring kräver nytt godkännande, och godkännandet bär vem och när", async () => {
  menyval = ["social"];
  anrop = [];
  assert.equal((await post({ ...nytt, kategori: "reklam" })).status, 400);
  assert.equal((await post({ ...nytt, kategori: "nyhet" })).status, 400, "Nytt i appen gick upp i Om appen (#1085)");
  assert.equal((await post({ ...nytt, rubrik: "x".repeat(61) })).status, 400);
  assert.equal((await post({ ...nytt, visa_bild: "nej" })).status, 400);
  assert.equal((await post({ ...nytt, text_ig: "" })).status, 400);
  assert.equal(anrop.filter((a) => a.metod !== "GET").length, 0, "inget sparas när fälten är fel");
  assert.equal((await post(nytt)).status, 200);
  assert.equal(anrop.find((a) => a.metod === "POST" && a.url.includes("social_tips"))!.kropp!.foreslagen_av, "malin@exempel.se");

  assert.equal((await post({ del: "tips", gor: "spara", id: 3, rubrik: "Ny rubrik" })).status, 200);
  let p = patch();
  assert.equal(p.kropp!.status, "forslag");
  assert.equal(p.kropp!.godkand, null);
  assert.match(p.url, /status=in\.\(forslag,godkand\)/);

  assert.equal((await post({ del: "tips", gor: "godkann", id: 3, text: "FB ändrad" })).status, 200);
  p = patch();
  assert.equal(p.kropp!.status, "godkand");
  assert.equal(p.kropp!.godkand_av, "malin@exempel.se");
  assert.equal(p.kropp!.text, "FB ändrad");

  assert.equal((await post({ del: "tips", gor: "slang", id: 3 })).status, 200);
  assert.equal((await post({ del: "tips", gor: "aterta", id: 3 })).status, 200);
  assert.match(patch().url, /status=in\.\(slangd\)/);
  assert.equal((await post({ del: "tips", gor: "godkann", id: 99 })).status, 409, "ett postat tips ändras inte");
  assert.deepEqual(anrop.filter((a) => a.url.includes("admin_logg")).map((a) => a.kropp!.gor),
    ["skapa_tips", "spara_tips", "godkann_tips", "slang_tips", "aterta_tips"]);
});

test("takten och klockslaget prövas", async () => {
  menyval = ["social"];
  assert.equal((await post({ del: "tips", gor: "installning", takt: "varje timme", kl: "18:00" })).status, 400);
  assert.equal((await post({ del: "tips", gor: "installning", takt: "dag", kl: "18:15" })).status, 400);
  assert.equal((await post({ del: "tips", gor: "installning", takt: "dag", kl: "23:00" })).status, 400);
  anrop = [];
  assert.equal((await post({ del: "tips", gor: "installning", takt: "varannan", kl: "07:30" })).status, 200);
  assert.deepEqual(anrop.find((a) => a.metod === "POST" && a.url.includes("social_installning"))!.kropp!.varde, { takt: "varannan", kl: "07:30" });
});

test("bildens ord: sparas och återställs, och det som aldrig kan vara ett ord stoppas", async () => {
  menyval = ["social"];
  anrop = [];
  assert.equal((await post({ del: "bildtexter", gor: "spara", nyckel: "bildtext:x", text: "a" })).status, 400);
  assert.equal((await post({ del: "bildtexter", gor: "spara", nyckel: "appraden", text: " " })).status, 400);
  assert.equal((await post({ del: "bildtexter", gor: "spara", nyckel: "appen.rubrik", text: "Rösten  säger till." })).status, 200);
  const sparat = anrop.find((a) => a.metod === "POST" && a.url.includes("social_installning"))!;
  assert.deepEqual([sparat.kropp!.nyckel, sparat.kropp!.varde], ["bildtext:appen.rubrik", "Rösten säger till."]);
  assert.equal((await post({ del: "bildtexter", gor: "aterstall", nyckel: "appen.rubrik" })).status, 200);
  assert.ok(anrop.some((a) => a.metod === "DELETE" && a.url.includes("nyckel=eq.bildtext:appen.rubrik")));
});

test("Trendar: kontona kräver social, ett namn prövas och @ tas bort, och ändringen loggas", async () => {
  menyval = ["statistik"];
  assert.equal((await get("del=trender")).status, 403);
  menyval = ["social"];
  assert.equal((await get("del=trender")).status, 200);
  anrop = [];
  assert.equal((await post({ del: "trender", gor: "lagg_till", anvandarnamn: "inte ett namn!" })).status, 400);
  assert.equal((await post({ del: "trender", gor: "lagg_till", anvandarnamn: "@NTF_Sverige" })).status, 200);
  const ny = anrop.find((a) => a.metod === "POST" && a.url.includes("social_konton"))!;
  assert.equal(ny.kropp!.anvandarnamn, "ntf_sverige");
  assert.equal(ny.kropp!.tillagd_av, "malin@exempel.se");
  assert.ok(anrop.some((a) => a.url.includes("admin_logg") && a.kropp!.gor === "lagg_till_konto"));
});

test("fotot och talet: bara bildbankerna, talet kräver källa, tomt tar bort (FÖRSLAG DECISIONS #1084)", async () => {
  menyval = ["social"];
  const foto = "https://images.pexels.com/photos/1/a.jpeg?w=1080";
  assert.equal((await post({ ...nytt, bakgrund: "https://example.com/a.jpg" })).status, 400);
  assert.equal((await post({ ...nytt, stat: "72 320" })).status, 400, "ett tal utan källa");
  assert.equal((await post({ ...nytt, stat: "72 320", kalla: "NVR", kalla_url: "http://x" })).status, 400);
  anrop = [];
  assert.equal((await post({ ...nytt, bakgrund: foto, bakgrund_av: "A / Pexels", stat: "72 320", stat_text: "viltolyckor", kalla: "NVR", kalla_url: "https://kalla/nvr" })).status, 200);
  const k = anrop.find((a) => a.metod === "POST" && a.url.includes("social_tips"))!.kropp!;
  assert.deepEqual([k.bakgrund, k.stat, k.kalla], [foto, "72 320", "NVR"]);
  assert.equal((await post({ del: "tips", gor: "spara", id: 3, bakgrund: "", stat: "", kalla: "" })).status, 200);
  assert.deepEqual([patch().kropp!.bakgrund, patch().kropp!.stat], [null, null]);
  assert.equal((await post({ del: "tips", gor: "spara", id: 3, stat: "13", kalla: "" })).status, 400);
  // Rubriken får vara tom, och bilden går att slå av (FÖRSLAG DECISIONS #1086).
  assert.equal((await post({ del: "tips", gor: "spara", id: 3, rubrik: "", visa_bild: false })).status, 200);
  assert.deepEqual([patch().kropp!.rubrik, patch().kropp!.visa_bild], ["", false]);
});

test("inläggens fasta rader: kräver social, sparas med radbrytningar under text:, och återställs", async () => {
  menyval = ["statistik"];
  assert.equal((await get("del=textmallar")).status, 403);
  menyval = ["social"];
  assert.deepEqual(await (await get("del=textmallar")).json(), []);
  anrop = [];
  assert.equal((await post({ del: "textmallar", gor: "spara", nyckel: "lank.facebook", text: "x".repeat(401) })).status, 400);
  assert.equal((await post({ del: "textmallar", gor: "spara", nyckel: "taggar.forst", text: "#halka\n#vinter" })).status, 200);
  const s = anrop.find((a) => a.metod === "POST" && a.url.includes("social_installning"))!;
  assert.deepEqual([s.kropp!.nyckel, s.kropp!.varde], ["text:taggar.forst", "#halka\n#vinter"]);
  assert.equal((await post({ del: "textmallar", gor: "aterstall", nyckel: "taggar.forst" })).status, 200);
  assert.ok(anrop.some((a) => a.metod === "DELETE" && a.url.includes("nyckel=eq.text:taggar.forst")));
  assert.deepEqual(anrop.filter((a) => a.url.includes("admin_logg")).map((a) => a.kropp!.gor), ["spara_textmall", "aterstall_textmall"]);
});

test("filmerna: samma lista i admin och i filmer.mjs, och varje skärmbild finns (DECISIONS #1087)", async () => {
  // @ts-ignore — .mjs utan typer
  const { FILMER: F, langd, SLUT } = await import("../marknadsforing/filmer.mjs");
  const { FILMER } = await import("../supabase/functions/_shared/admin-data.ts");
  assert.deepEqual(Object.keys(F), FILMER);
  const sql = readFileSync(new URL("../sql/174_social_tips_film.sql", import.meta.url), "utf8");
  assert.ok(sql.includes(`CHECK (film IN (${FILMER.map((f) => `'${f}'`).join(", ")}))`), "kolumnens CHECK bär samma filmer");
  const film = readFileSync(new URL("../marknadsforing/tipsfilm/film.html", import.meta.url), "utf8");
  for (const [k, f] of Object.entries(F) as [string, any][]) {
    for (const s of f.scener) {
      // A canvas scene (DECISIONS #1127): its template is in film.html, and every picture it names is in the repo.
      if (s.dc) {
        assert.ok(film.includes(`"${s.dc}": {`), `${k}: mallen ${s.dc} finns i film.html`);
        const mall = film.slice(film.indexOf(`"${s.dc}": {`)).split('"html": "')[1].split('",\n')[0];
        for (const [, src] of mall.matchAll(/src=\\"(\.{1,2}\/[^"\\]+)\\"/g))
          assert.ok(existsSync(new URL(`../marknadsforing/tipsfilm/${src}`, import.meta.url)), `${k}: ${src}`);
      }
      if (s.bild) assert.ok(existsSync(new URL(s.bild.startsWith("./") ? `../marknadsforing/tipsfilm/${s.bild.slice(2)}` : `../docs/produktbok/${s.bild}`, import.meta.url)), `${k}: ${s.bild}`);
      if (s.ring) assert.ok(s.ring.every((v: number) => v >= 0 && v <= 1) && s.ring[0] + s.ring[2] <= 1, `${k}: ringen ryms`);
      assert.ok((s.text ?? s.rubrik).length <= 80, `${k}: texten ryms på två rader`);
    }
    // The first scene is the cover the feed shows: a finished picture with a headline (Malin 9/12).
    assert.ok(f.scener[0].omslag && f.scener[0].rubrik && f.scener.slice(1).every((s: any) => !s.omslag), `${k}: omslaget först`);
    assert.ok(langd(f) - SLUT >= 8 && langd(f) <= 20, `${k}: ${langd(f)} s`);
  }
  menyval = ["social"];
  assert.equal((await post({ ...nytt, film: "okand" })).status, 400);
  assert.equal((await post({ del: "tips", gor: "spara", id: 3, film: "rosten" })).status, 200);
  assert.equal(patch().kropp!.film, "rosten");
  assert.equal((await post({ del: "tips", gor: "spara", id: 3, film: "" })).status, 200);
  assert.equal(patch().kropp!.film, null);
  // A carousel of the film's parts instead of a reel (sql/191, DECISIONS #1130).
  assert.equal((await post({ del: "tips", gor: "spara", id: 3, karusell: "ja" })).status, 400);
  assert.equal((await post({ del: "tips", gor: "spara", id: 3, film: "rosten", karusell: true })).status, 200);
  assert.equal(patch().kropp!.karusell, true);
});

test("karusellen: filmens delar blir en bild eller en film var, i 4:5 (DECISIONS #1130)", async () => {
  if (!process.env.HV_CHROMIUM) return;   // needs a browser and ffmpeg, as tipsfilm.mjs does in the job
  // @ts-ignore — .mjs utan typer
  const { filmaDelar } = await import("../marknadsforing/tipsfilm.mjs");
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const delar = await filmaDelar("rosten", mkdtempSync(tmpdir() + "/karusell-") + "/rosten");
  assert.deepEqual(delar.map((d: any) => d.typ), ["bild", "film", "film", "film", "film", "bild"], "omslaget, fyra scener och slutet");
  for (const d of delar) {
    const [b, h, s] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "csv=p=0:s=,", d.fil], { encoding: "utf8" }).trim().split(/[,\n]+/);
    assert.equal(`${b}x${h}`, "1080x1350", d.fil);
    if (d.typ === "film") assert.ok(Number(s) >= 3 && Number(s) <= 60, `${d.fil}: ${s} s`);
  }
});

test("bildbanken och Sant eller falskt: kräver social, prövas, och en postad story räknar fotot som använt (DECISIONS #1088)", async () => {
  const { TEMAN } = await import("../supabase/functions/_shared/admin-data.ts");
  const sql = readFileSync(new URL("../sql/175_social_bildbank_sant_falskt.sql", import.meta.url), "utf8");
  assert.equal(sql.split(`CHECK (tema IN (${TEMAN.map((t) => `'${t}'`).join(", ")}))`).length - 1, 3, "samma teman i alla tre CHECK");
  for (const t of TEMAN) assert.equal(sql.split(`('${t}', 'https://images.unsplash.com/`).length - 1, 10, `tio foton i ${t}`);
  menyval = ["statistik"];
  assert.equal((await get("del=bilder")).status, 403);
  assert.equal((await get("del=santfalskt")).status, 403);
  menyval = ["social"];
  anrop = [];
  const foto = "https://images.unsplash.com/photo-1?w=1080";
  assert.equal((await post({ del: "bilder", gor: "lagg_till", tema: "okant", url: foto, fotograf: "A" })).status, 400);
  assert.equal((await post({ del: "bilder", gor: "lagg_till", tema: "bro", url: "https://example.com/a.jpg", fotograf: "A" })).status, 400);
  assert.equal((await post({ del: "bilder", gor: "aktiv", id: 4, aktiv: "nej" })).status, 400);
  assert.equal(anrop.filter((a) => a.metod !== "GET").length, 0);
  // A tip gets a theme, and an unknown theme is stopped.
  assert.equal((await post({ ...nytt, tema: "havet" })).status, 400);
  assert.equal((await post({ del: "tips", gor: "spara", id: 3, tema: "bro" })).status, 200);
  assert.equal(patch().kropp!.tema, "bro");
  // Sant eller falskt.
  const sf = { del: "santfalskt", gor: "skapa", pastaende: "Broar fryser först.", sant: true, forklaring: "De kyls från två håll.", kalla: "Trafikverket" };
  assert.equal((await post({ ...sf, sant: "ja" })).status, 400);
  assert.equal((await post({ ...sf, kalla: "" })).status, 400);
  assert.equal((await post({ ...sf, pastaende: "x".repeat(141) })).status, 400);
  assert.equal((await post({ ...sf, kalla_url: "http://x" })).status, 400);
  const fore = anrop.length;
  assert.equal((await post(sf)).status, 200);
  const skapad = anrop.slice(fore).find((a) => a.metod === "POST" && a.url.includes("social_santfalskt"))!;
  assert.deepEqual([skapad.kropp!.sant, skapad.kropp!.foreslagen_av], [true, "malin@exempel.se"]);
  const sfPatch = () => anrop.filter((a) => a.metod === "PATCH" && a.url.includes("social_santfalskt")).at(-1)!;
  await post({ del: "santfalskt", gor: "postad", id: 5, bakgrund: foto });
  assert.ok(sfPatch().url.includes("status=in.(godkand)"), "bara ett godkänt kan markeras postat");
  assert.deepEqual([sfPatch().kropp!.status, sfPatch().kropp!.postad_av, sfPatch().kropp!.bakgrund], ["postad", "malin@exempel.se", foto]);
  const anvand = anrop.filter((a) => a.metod === "PATCH" && a.url.includes("social_bilder")).at(-1)!;
  assert.ok(anvand.url.includes("id=eq.7") && typeof anvand.kropp!.senast_anvand === "string", "fotot räknas som använt");
});

test("förslagen går att ordna: bara förslag flyttas, och en trasig lista stoppas (DECISIONS #1090)", async () => {
  menyval = ["social"];
  anrop = [];
  for (const ider of [[], [1, 1], [1, "x"], "1,2"]) assert.equal((await post({ del: "tips", gor: "ordning", ider })).status, 400);
  assert.equal(anrop.filter((a) => a.metod === "PATCH").length, 0);
  assert.equal((await post({ del: "tips", gor: "ordning", ider: [9, 4, 12] })).status, 200);
  const p = anrop.filter((a) => a.metod === "PATCH" && a.url.includes("social_tips"));
  assert.deepEqual(p.map((a) => [a.url.match(/id=eq\.(\d+)/)![1], a.kropp!.ordning]), [["9", 1], ["4", 2], ["12", 3]]);
  assert.ok(p.every((a) => a.url.includes("status=eq.forslag")));
  assert.equal(anrop.filter((a) => a.url.includes("admin_logg")).at(-1)!.kropp!.gor, "ordna_tips");
});

test("kön går att ordna: bara godkända flyttas, och ett nytt godkännande hamnar sist (DECISIONS #1128)", async () => {
  menyval = ["social"];
  anrop = [];
  assert.equal((await post({ del: "tips", gor: "ordning", lista: "x", ider: [1] })).status, 400);
  assert.equal((await post({ del: "tips", gor: "ordning", lista: "kon", ider: [5, 3] })).status, 200);
  const p = anrop.filter((a) => a.metod === "PATCH" && a.url.includes("social_tips"));
  assert.deepEqual(p.map((a) => [a.url.match(/id=eq\.(\d+)/)![1], a.kropp!.ordning]), [["5", 1], ["3", 2]]);
  assert.ok(p.every((a) => a.url.includes("status=eq.godkand")));
  anrop = [];
  await post({ del: "tips", gor: "godkann", id: 7 });
  const g = anrop.filter((a) => a.metod === "PATCH" && a.url.includes("social_tips")).at(-1)!;
  assert.equal(g.kropp!.status, "godkand");
  assert.equal(g.kropp!.ordning, null);
  const posta = readFileSync(new URL("../marknadsforing/posta.mjs", import.meta.url), "utf8");
  assert.ok(posta.includes("WHERE status = 'godkand' ORDER BY ordning NULLS LAST, godkand, id"), "flödet postar i köns ordning");
});
