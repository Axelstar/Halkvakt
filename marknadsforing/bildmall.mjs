// Halkvakt live, bilderna (DECISIONS #626): html() ritar händelsernas bild och höstens första (SMHI-varningen är en film: smhifilm.mjs), tipsHtml() de egna inläggen. Ren modul utan
// Node, så att admin.halkvakt.se kan rita exakt samma bild i webbläsaren när en text ändras (Sociala medier → Mallar och Tips).
// posta.mjs importerar härifrån; inget annat ändras i hur bilden ritas.

export const MAX_LAN = 5;
export const LARMTYPER = new Set(["smhi", "forsta"]);
const TZ = "Europe/Stockholm";
export const minus = n => n.toFixed(1).replace(".", ",").replace("-", "−");
export const veckodag = d => new Date(d + "T12:00:00Z").toLocaleDateString("sv-SE", { timeZone: TZ, weekday: "long" });

// The fixed words in the images. Admin can replace each one (social_installning, nyckel "bildtext:<nyckel>"); with no row the text
// below is used, so a post drawn without the database is the same as before. `mall` is the template the word sits in, as named on
// the admin page; `max` is the length the layout has room for. A promise about privacy never stands here: it changes
// only with the app's and the policy's wording (CLAUDE.md, the product invariants).
export const BILDTEXTER = [
  { nyckel: "appraden", mall: "alla", namn: "Appraden längst ned", max: 60, text: "Varningen direkt i appen · iPhone och Android" },
  { nyckel: "smhi.kalla", mall: "smhi", namn: "Etiketten, efter nivån (Gul, Orange eller Röd)", max: 24, text: "varning från SMHI" },
  { nyckel: "smhi.regn", mall: "smhi", namn: "Rådet vid ishalka och underkylt regn", max: 44, text: "Regn kan frysa direkt på vägen" },
  { nyckel: "smhi.sno", mall: "smhi", namn: "Rådet vid snö", max: 44, text: "Snö kan göra vägen hal" },
  { nyckel: "smhi.halka", mall: "smhi", namn: "Rådet vid annan halka", max: 44, text: "Vägen kan vara hal" },
  { nyckel: "smhi.rad", mall: "smhi", namn: "Raden under rådet", max: 60, text: "Sänk farten och håll avstånd." },
  { nyckel: "smhi.ladda", mall: "smhi", namn: "Slutbildens rubrik", max: 40, text: "Ladda ner Halkvakt innan du kör" },
  { nyckel: "smhi.rost", mall: "smhi", namn: "Slutbildens rad bredvid rösten", max: 32, text: "Rösten varnar innan du är där" },
  { nyckel: "forsta.etikett", mall: "forsta", namn: "Etiketten", max: 30, text: "Höstens första" },
  { nyckel: "forandring.etikett", mall: "forandring", namn: "Etiketten", max: 30, text: "Sedan i går" },
  { nyckel: "forandring.rubrik", mall: "forandring", namn: "Rubriken", max: 40, text: "Halkan sprider sig" },
  { nyckel: "forandring.underrad", mall: "forandring", namn: "Raden under rubriken", max: 60, text: "vägavsnitt med halka, mot samma tid i går" },
  { nyckel: "kallaste.etikett", mall: "kallaste", namn: "Etiketten", max: 30, text: "Höstens kallaste" },
  { nyckel: "kallaste.rubrik", mall: "kallaste", namn: "Rubriken", max: 40, text: "Kallaste vägbanan i höst" },
  { nyckel: "vecka.etikett", mall: "vecka", namn: "Etiketten", max: 30, text: "Veckan i halka" },
  { nyckel: "vecka.rubrik", mall: "vecka", namn: "Rubriken", max: 40, text: "Veckan på vägarna" },
  { nyckel: "rapport.etikett", mall: "omslag", namn: "Etiketten överst", max: 34, text: "Halkvakts morgonrapport" },
  { nyckel: "rapport.rubrik", mall: "omslag", namn: "Rubriken", max: 24, text: "Så hala är vägarna" },
  { nyckel: "svep.uppmaning", mall: "omslag", namn: "Uppmaningen", max: 30, text: "Svep till ditt län" },
  { nyckel: "svep.ett", mall: "omslag", namn: "Uppmaningen när bara ett län har halka", max: 40, text: "Svep och få varningarna i bilen" },
  { nyckel: "rapport.app", mall: "lan", namn: "Rutan om appen, rubriken", max: 42, text: "Få varningarna i realtid i appen Halkvakt" },
  { nyckel: "rapport.appunder", mall: "lan", namn: "Rutan om appen, texten", max: 110, text: "Rösten säger till när du närmar dig halka, frysrisk, olyckor, fartkameror eller vilt. Ladda ner gratis." },
  { nyckel: "rapport.slut", mall: "appen", namn: "Rubriken", max: 50, text: "Halkvakt varnar med rösten innan du är där" },
  { nyckel: "rapport.lank", mall: "appen", namn: "Länkraden", max: 54, text: "Gratis för iPhone och Android · Länken i profilen" },
  { nyckel: "tips.appraden", mall: "tips", namn: "Appraden längst ned", max: 60, text: "Gratis för iPhone och Android · Länken finns i profilen" },
];
export const BILDTEXT = Object.fromEntries(BILDTEXTER.map(b => [b.nyckel, b.text]));

/** The words to draw with: the defaults, with every saved text that is a known key, a string and not too long. */
export function bildtexter(sparade = {}) {
  const t = { ...BILDTEXT };
  for (const b of BILDTEXTER) {
    const s = sparade[b.nyckel];
    if (typeof s === "string" && s.trim() && s.length <= b.max) t[b.nyckel] = s.trim();
  }
  return t;
}

// Bilden följer Varumärkesguide 1.0 och Sociala mallar (Axel 17/10, DECISIONS #626): gult är bara ytan för en fara som är live
// (SMHI-varning, höstens första), allt annat är Dagsläget på mörk mark. Gult är aldrig text, och inga andra färger.
const MARKE = "M55.196 6 L96.196 77 A6 6 0 0 1 91 86 L9 86 A6 6 0 0 1 3.804 77 L44.804 6 A6 6 0 0 1 55.196 6 Z M46.4 32 L53.6 32 L52 58 L48 58 Z M45.6 68 A4.4 4.4 0 1 0 54.4 68 A4.4 4.4 0 1 0 45.6 68 Z";
const FRYS = `<svg class="ikon" viewBox="0 0 48 48"><g><path d="M24 5 V43 M19 8 L24 13 L29 8 M19 40 L24 35 L29 40"/></g><g transform="rotate(60 24 24)"><path d="M24 5 V43 M19 8 L24 13 L29 8 M19 40 L24 35 L29 40"/></g><g transform="rotate(-60 24 24)"><path d="M24 5 V43 M19 8 L24 13 L29 8 M19 40 L24 35 L29 40"/></g></svg>`;
const HALKA = `<svg class="ikon" viewBox="0 0 48 48"><path d="M13 18 L16 9 H32 L35 18"/><rect x="8" y="17" width="32" height="10" rx="3"/><path d="M13 22 H16 M32 22 H35 M13 27 V31 M35 27 V31"/><path d="M5 38 q4.5 -4 9.5 0 t9.5 0 t9.5 0 t9.5 0"/><path d="M5 45 q4.5 -4 9.5 0 t9.5 0 t9.5 0 t9.5 0"/></svg>`;

export function html(h, T = BILDTEXT) {
  const live = LARMTYPER.has(h.typ);
  // Med ett stort tal ryms tre län; annars fem.
  const valda = h.lan.slice(0, h.lyft ? 3 : MAX_LAN), fler = h.lan.length - valda.length;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const forst = s => s.charAt(0).toUpperCase() + s.slice(1);
  const kallast = l => l.kallast ? `${minus(l.kallast.yta)}°` : "över 0°";
  const rader = valda.map(l => live ? `
    <div class="r"><div class="namn">${esc(l.kort)}</div><div class="v"><b>${l.halt} av ${l.vagavsnitt}</b>
      <span>med halka · ${l.kalla} under noll · ${l.kallast ? "kallast " + kallast(l) : "alla över 0°"}</span></div></div>` : `
    <div class="rad"><div class="namn">${esc(l.kort)}</div>
      <div class="t"><b>${l.halt}</b><span>av ${l.vagavsnitt} med halka</span></div>
      <div class="t"><b>${l.kalla}</b><span>stationer under noll</span></div>
      <div class="t"><b>${kallast(l)}</b><span>${l.kallast ? esc(l.kallast.namn) + ", kallast" : "alla stationer"}</span></div></div>`).join("");
  const lyft = h.lyft ? `<div class="lyft"><b>${esc(h.lyft.stort)}</b>${h.lyft.liten ? `<span>${esc(h.lyft.liten)}</span>` : ""}
    ${h.lyft.fot ? `<p>${esc(h.lyft.fot)}</p>` : ""}</div>` : "";
  const max = Math.max(1, ...(h.staplar ?? []).map(d => d.halt));
  const staplar = h.staplar ? `<div class="staplar">${h.staplar.map(d => `
    <div class="stapel"><b>${d.halt}</b><i style="height:${Math.round(8 + 360 * d.halt / max)}px" class="${d.halt ? "halt" : ""}"></i>
      <span>${esc(veckodag(d.dag).slice(0, 3))}</span></div>`).join("")}</div>
    <p class="fler">Vägavsnitt med halka, högsta värdet per dag</p>` : "";
  const ink = live ? "#080B0D" : "#FFC94A";
  return `<!doctype html><html lang="sv"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">
<style>
  :root{--sans:"Instrument Sans","Helvetica Neue",Arial,sans-serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,monospace}
  *{box-sizing:border-box;margin:0}
  body{width:1080px;height:1350px;padding:72px 72px 60px;display:flex;flex-direction:column;font-family:var(--sans);background:#080B0D;color:#E9EFF2}
  .meta{display:flex;justify-content:space-between;align-items:center;font:500 24px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:#8FA0A9}
  .meta span:first-child{display:flex;align-items:center;gap:.6em}
  .prick{width:.5em;height:.5em;border-radius:50%;background:#FFC94A;box-shadow:0 0 .6em #FFC94A}
  h1{margin-top:56px;font-size:96px;font-weight:600;letter-spacing:-.035em;line-height:1;text-wrap:balance}
  .under{margin-top:18px;font-size:30px;color:#A9B5BB}
  .panel{margin-top:48px;background:#0F1518;border-radius:36px;padding:4px 40px}
  .rad{display:grid;grid-template-columns:1.3fr 1fr 1fr 1fr;gap:18px;align-items:center;padding:22px 0;border-bottom:2px dashed #253036}.rad:last-child{border-bottom:0}
  .namn{font-size:32px;font-weight:600}
  .t b{display:block;font:600 52px/1 var(--mono);letter-spacing:-.02em}
  .t span{display:block;margin-top:8px;font:500 19px/1.3 var(--mono);letter-spacing:.06em;text-transform:uppercase;color:#8FA0A9}
  .fler{font:500 24px var(--mono);letter-spacing:.06em;color:#A9B5BB;margin-top:22px}
  .lyft{margin-top:56px}
  .lyft b{display:block;font:600 200px/0.95 var(--mono);letter-spacing:-.04em}
  .lyft span{display:block;font:600 44px/1.2 var(--sans);letter-spacing:-.015em;margin-top:18px}
  .lyft p{font:500 26px/1.4 var(--mono);color:#A9B5BB;margin-top:22px}
  .staplar{display:flex;align-items:flex-end;gap:22px;height:520px;margin-top:56px;background:#0F1518;border-radius:36px;padding:30px 36px}
  .stapel{flex:1;display:flex;flex-direction:column;align-items:center;gap:12px;font:600 34px var(--mono)}
  .stapel i{display:block;width:100%;border-radius:10px;background:#26323A}.stapel i.halt{background:#A9B5BB}
  .stapel span{font:500 24px var(--mono);color:#8FA0A9;text-transform:uppercase}
  .app{margin-top:auto;padding-top:28px;font:500 22px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:#E9EFF2}.live .app{color:#080B0D}
  .fot{margin-top:20px;padding-top:28px;display:flex;justify-content:space-between;align-items:center;font:500 20px var(--mono);letter-spacing:.12em;color:#6F7C83}
  .fot .lock{display:flex;align-items:center;gap:13px;font:600 22px var(--mono);letter-spacing:.12em;color:#E9EFF2}
  .fot .h{display:flex;gap:1.2em}.fot .u{color:#8FA0A9;letter-spacing:.04em;text-transform:none}
  /* Live: hela ytan gul, bläck #080B0D, sekundär text #3A2E0B. */
  body.live{background:#FFC94A;color:#080B0D}
  .live .meta{color:#080B0D;font-weight:600}.live .prick{background:#080B0D;box-shadow:none}
  .live .ikon{display:block;width:150px;height:150px;margin-top:64px;fill:none;stroke:#080B0D;stroke-width:3.5;stroke-linecap:round;stroke-linejoin:round}
  .live h1{margin-top:36px;font-size:104px;line-height:.95}
  .live .under,.live .fler,.live .lyft p,.live .v span{color:#3A2E0B}
  .live .lyft{margin-top:40px}.live .lyft b{font-size:180px}
  .rader{margin-top:44px}
  .r{display:flex;justify-content:space-between;align-items:center;gap:24px;padding:20px 0;border-top:3px dashed rgba(8,11,13,.4)}
  .r .v{text-align:right}.r .v b{display:block;font:600 52px/1 var(--mono);letter-spacing:-.02em}
  .r .v span{display:block;margin-top:8px;font:500 19px var(--mono);letter-spacing:.06em;text-transform:uppercase}
  .live .fot{border-top:3px solid #080B0D;color:#3A2E0B}.live .fot .lock{color:#080B0D}.live .fot .u{color:#3A2E0B}
</style></head><body class="${live ? "live" : ""}">
  <div class="meta"><span><span class="prick"></span>${live ? "Live · " : ""}${esc(h.etikett)}</span></div>
  ${live ? (h.ikon === "frys" ? FRYS : HALKA) : ""}
  <h1>${esc(h.rubrik)}</h1>
  <p class="under">${esc(forst(h.underrad))}</p>
  ${lyft}
  ${rader ? (live ? `<div class="rader">${rader}</div>` : `<div class="panel">${rader}</div>`) : ""}
  ${fler ? `<p class="fler">+ ${fler} län till</p>` : ""}
  ${staplar}
  <p class="app">${esc(T.appraden)}</p>
  <div class="fot"><span class="lock"><svg width="40.5" height="35.8" viewBox="3 3 94 83"><path fill-rule="evenodd" fill="${ink}" d="${MARKE}"/></svg>HALKVAKT</span>
    <span class="h"><span>KÄLLA TRAFIKVERKET</span><span class="u">halkvakt.se/lan</span></span></div>
</body></html>`;
}


// ---------- De egna inläggen: tips och nyheter (DECISIONS #1082) ----------
// En mörk bild som omslaget (#777): kategorin överst, rubriken stor, en kort text i en panel och appraden sist. Gult bara som kanten
// och pricken, aldrig som text (#626). Rubriken och texten skrivs i admin och godkänns där, med just den här bilden bredvid.
// Tre kategorier sedan sql/172: Nytt i appen gick upp i Om appen (Malin 9/12, DECISIONS #1085).
export const KATEGORIER = { sakerhet: "Säker körning", appen: "Om appen", dela: "Tipsa någon" };
export const TIPS_MAX = { rubrik: 60, underrad: 160 };

// Med ett foto (FÖRSLAG DECISIONS #1084, Malin 9/12: flödet är för statiskt) fyller fotot bilden, tonat mörkt så att texten
// alltid går att läsa, och fotografen står i foten. Fotot kommer från Unsplash eller Pexels, vars licenser tillåter kommersiellt
// bruk. Ett statistiktal står stort med sin källa i foten; talet och källan skrivs i admin och godkänns med tipset.
// Our own edited photos live in marknadsforing/foton (DECISIONS #1146).
export const FOTOVARDAR = /^https:\/\/(images\.(unsplash|pexels)\.com|raw\.githubusercontent\.com\/Axelstar\/halkvakt\/main\/marknadsforing\/foton)\/[^\s"'<>]+$/;

// A tip with the film *Du väljer varningarna* has its own picture from the design canvas (Malin 17/12, DECISIONS #1143): the film's
// cover in 4:5, the five warnings beside the app's start page. It carries the tip's headline, and no photo and no short text.
// The start page is Göteborg's, as in the film (the repo is public). An absolute address, since the admin draws this in a frame.
const STARTSIDAN = "https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/tipsfilm/goteborg-start.png";
const FAROR = [
  ["Olyckor och hinder", '<rect x="5" y="13" width="38" height="13" rx="2.5"/><path d="M15 13 L10 26 M25 13 L20 26 M35 13 L30 26 M43 16 L39 26"/><path d="M12 26 V41 M36 26 V41 M7 41 H17 M31 41 H41"/>'],
  ["Halt väglag", '<path d="M13 18 L16 9 H32 L35 18"/><rect x="8" y="17" width="32" height="10" rx="3"/><path d="M13 22 H16 M32 22 H35 M13 27 V31 M35 27 V31"/><path d="M5 38 q4.5 -4 9.5 0 t9.5 0 t9.5 0 t9.5 0"/><path d="M5 45 q4.5 -4 9.5 0 t9.5 0 t9.5 0 t9.5 0"/>'],
  ["Frysrisk", [0, 60, -60].map(v => `<path transform="rotate(${v} 24 24)" d="M24 5 V43 M19 8 L24 13 L29 8 M19 40 L24 35 L29 40"/>`).join("")],
  ["Vilt", '<path d="M24 40 C17 40 13 33 14 25 C15 19 19 16 24 16 C29 16 33 19 34 25 C35 33 31 40 24 40 Z"/><path d="M17 18 C13 13 10 9 8 5 M12 11 L6 12 M31 18 C35 13 38 9 40 5 M36 11 L42 12"/>'],
  ["Fartkameror", '<rect x="6" y="14" width="30" height="20" rx="3"/><circle cx="21" cy="24" r="6"/><path d="M36 20 L43 16 V32 L36 28"/>'],
];
export const FARDIG = /-fardig\.jpg$/;
export const egenBild = t => t.film === "varningar";

export function tipsHtml(t, T = BILDTEXT) {
  // A picture finished on the canvas (DECISIONS #1148) is the whole post: its words are in it, and nothing is drawn on top.
  if (FARDIG.test(t.bakgrund ?? "") && FOTOVARDAR.test(t.bakgrund) && t.visa_bild !== false && !egenBild(t))
    return `<!doctype html><html lang="sv"><head><meta charset="utf-8"><style>body{margin:0;background:#080B0D}img{display:block;width:1080px;height:1350px;object-fit:cover}</style></head><body><img src="${t.bakgrund}" alt=""></body></html>`;
  const varningar = egenBild(t), kant = varningar || t.kategori === "appen";   // only Om appen has the yellow edge (DECISIONS #1146)
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const n = Array.from(t.rubrik ?? "").length, storlek = n <= 24 ? 120 : n <= 42 ? 100 : 84;
  // visa_bild false keeps the photo but draws the dark image (Malin 9/12, DECISIONS #1086).
  const foto = !varningar && t.visa_bild !== false && FOTOVARDAR.test(t.bakgrund ?? "") ? t.bakgrund : null;
  const kalla = t.kalla ? `KÄLLA ${esc(String(t.kalla).toUpperCase())}` : "HALKVAKT.SE";
  return `<!doctype html><html lang="sv"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">
<style>
  :root{--sans:"Instrument Sans","Helvetica Neue",Arial,sans-serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,monospace}
  *{box-sizing:border-box;margin:0}
  body{position:relative;width:1080px;height:1350px;padding:72px ${kant ? 120 : 72}px 60px 72px;display:flex;flex-direction:column;font-family:var(--sans);background:#080B0D;color:#E9EFF2;overflow:hidden}
  .foto{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0}
  .ton{position:absolute;inset:0;z-index:0;background:linear-gradient(180deg,rgba(8,11,13,.55) 0%,rgba(8,11,13,.25) 30%,rgba(8,11,13,.7) 60%,rgba(8,11,13,.94) 100%)}
  body>*:not(.foto):not(.ton){position:relative;z-index:1}
  .kant{position:absolute !important;top:0;right:0;bottom:0;width:40px;background:#FFC94A}
  .mitt{margin:auto 0;padding:40px 0}
  .med-foto .mitt{margin:auto 0 0}
  .tal{display:block;font:600 200px/0.95 var(--mono);letter-spacing:-.04em}
  .taltext{display:block;font:600 40px/1.2 var(--sans);letter-spacing:-.015em;margin-top:16px;max-width:860px}
  h1{margin-top:40px;font-size:${storlek}px;font-weight:600;letter-spacing:-.035em;line-height:1;text-wrap:balance}
  .tal+.taltext+h1{margin-top:56px;font-size:${Math.min(storlek, 84)}px}
  .panel{margin-top:56px;background:#0F1518;border-radius:36px;padding:40px 44px;font-size:40px;font-weight:500;line-height:1.3;color:#E9EFF2}
  .med-foto .panel{margin-top:36px;background:rgba(15,21,24,.82)}
  .app{padding-top:28px;font:500 22px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:#E9EFF2}
  .fot{margin-top:20px;padding-top:28px;border-top:2px dashed #253036;display:flex;justify-content:space-between;align-items:center;gap:24px;font:500 20px var(--mono);letter-spacing:.12em;color:#8FA0A9}
  .fot .lock{display:flex;align-items:center;gap:13px;font:600 22px var(--mono);letter-spacing:.12em;color:#E9EFF2}
  .fot .h{display:flex;flex-direction:column;align-items:flex-end;gap:6px;text-align:right}
  .varningar h1{margin-top:0;font-size:86px;line-height:1.04}
  .varningar ul{position:absolute !important;left:72px;top:338px;width:490px;padding:0;list-style:none;display:flex;flex-direction:column;gap:44px}
  .varningar li{display:flex;align-items:center;gap:26px;font-size:44px;font-weight:600;line-height:1.1;letter-spacing:-.015em}
  .varningar li span{flex:none;width:104px;height:104px;border-radius:28px;background:#1A2327;border:2px solid #3A2E0B;display:flex;align-items:center;justify-content:center}
  .tel{position:absolute !important;left:582px;top:282px;width:640px;height:1386px;border-radius:72px;background:#1A2327;padding:14px;box-shadow:0 40px 120px rgba(0,0,0,.6);transform:scale(.59);transform-origin:0 0}
  .tel div{height:100%;border-radius:58px;overflow:hidden;background:#0B0F11}
  .tel img{display:block;width:100%}
  .varningar .app{margin-top:auto}
  .fotograf{font:500 16px var(--mono);letter-spacing:.06em;color:#8FA0A9;text-transform:none}
</style></head><body class="${varningar ? "varningar" : foto ? "med-foto" : ""}">
  ${foto ? `<img class="foto" src="${esc(foto)}" alt=""><div class="ton"></div>` : ""}
  ${kant ? `<div class="kant"></div>` : ""}
  ${varningar ? `<h1>${esc(t.rubrik)}</h1>
  <ul>${FAROR.map(([namn, ikon]) => `<li><span><svg width="64" height="64" viewBox="0 0 48 48"><g fill="none" stroke="#FFC94A" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${ikon}</g></svg></span>${namn}</li>`).join("")}</ul>
  <div class="tel"><div><img src="${STARTSIDAN}" alt=""></div></div>` : `<div class="mitt">
    ${t.stat ? `<b class="tal">${esc(t.stat)}</b>${t.stat_text ? `<span class="taltext">${esc(t.stat_text)}</span>` : ""}`
      : foto ? "" : `<svg width="120" height="106" viewBox="3 3 94 83"><path fill-rule="evenodd" fill="#FFC94A" d="${MARKE}"/></svg>`}
    ${t.rubrik ? `<h1>${esc(t.rubrik)}</h1>` : ""}
    ${t.underrad ? `<p class="panel">${esc(t.underrad)}</p>` : ""}
  </div>`}
  <p class="app">${esc(T["tips.appraden"])}</p>
  <div class="fot"><span class="lock"><svg width="40.5" height="35.8" viewBox="3 3 94 83"><path fill-rule="evenodd" fill="#FFC94A" d="${MARKE}"/></svg>HALKVAKT</span>
    <span class="h"><span>${kalla}</span>${foto && t.bakgrund_av ? `<span class="fotograf">Foto: ${esc(t.bakgrund_av)}</span>` : ""}</span></div>
</body></html>`;
}
