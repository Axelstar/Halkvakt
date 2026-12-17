// The reel for SMHI's warnings (Malin 17/12, DECISIONS #1147): the warning with its map, the advice and the app for one warning, and one
// warning after the other and the app for several. A pure module without Node, like bildmall.mjs, so that admin.halkvakt.se shows the same
// film (so it imports nothing: admin loads it on its own). posta.mjs reads the warnings, records the film frame by frame (tipsfilm.mjs spelaIn) and posts it on Facebook and Instagram.

export const MAX_VARNINGAR = 8;   // 31 seconds; the warnings after that are not in the film
const EN = 5.4, RAD = 3.4, FLERA = 3, SLUT = 7;
export const langdSmhi = n => n === 1 ? EN + RAD + SLUT : n * FLERA + SLUT;
/** The second to show warning number i as a still: the cover (i = 0) and X's pictures. */
export const stillTid = (n, i) => n === 1 ? 2 : i * FLERA + 2;

const TZ = "Europe/Stockholm";
const del = (iso, o) => new Date(iso).toLocaleString("sv-SE", { timeZone: TZ, ...o }).replace(/\./g, "");
const dagText = iso => `${del(iso, { weekday: "short" }).slice(0, 3)} ${del(iso, { day: "numeric" })} ${del(iso, { month: "short" }).slice(0, 3)}`.toUpperCase();
const klText = iso => { const t = new Date(iso).toLocaleTimeString("sv-SE", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }); return t.endsWith(":00") ? t.slice(0, 2) : t; };

/** "TIS 15 DEC · KL. 00–10", or both days when the warning runs over midnight. SMHI may leave out the start or the end. */
export function giltigText(start, slut) {
  if (!start && !slut) return "GÄLLER TILLS VIDARE";
  if (!slut) return `FRÅN ${dagText(start)} KL. ${klText(start)}`;
  // An end at midnight belongs to the day before: 12–24, not 12–00 the next day.
  const midnatt = klText(slut) === "00", slutdag = midnatt ? new Date(Date.parse(slut) - 60e3).toISOString() : slut, slutkl = midnatt ? "24" : klText(slut);
  if (!start) return `TILL ${dagText(slutdag)} KL. ${slutkl}`;
  return dagText(start) === dagText(slutdag) ? `${dagText(start)} · KL. ${klText(start)}–${slutkl}`
    : `${dagText(start)} KL. ${klText(start)} – ${dagText(slutdag)} KL. ${slutkl}`;
}

/** The advice's headline, by what the warning is about. */
export const radNyckel = event => /underkyl|ishalk/i.test(event) ? "smhi.regn" : /snö/i.test(event) ? "smhi.sno" : "smhi.halka";

// The towns on the map, the largest first: a map shows those inside the warning's area before the others.
const STADER = [["Stockholm", 18.07, 59.33], ["Göteborg", 11.97, 57.71], ["Malmö", 13.0, 55.6], ["Uppsala", 17.64, 59.86], ["Linköping", 15.62, 58.41],
  ["Örebro", 15.21, 59.27], ["Västerås", 16.54, 59.61], ["Helsingborg", 12.69, 56.05], ["Norrköping", 16.19, 58.59], ["Jönköping", 14.16, 57.78],
  ["Umeå", 20.26, 63.83], ["Borås", 12.94, 57.72], ["Sundsvall", 17.31, 62.39], ["Gävle", 17.14, 60.67], ["Eskilstuna", 16.51, 59.37],
  ["Karlstad", 13.5, 59.38], ["Växjö", 14.81, 56.88], ["Halmstad", 12.86, 56.67], ["Luleå", 22.15, 65.58], ["Östersund", 14.64, 63.18],
  ["Trollhättan", 12.29, 58.28], ["Kalmar", 16.36, 56.66], ["Falun", 15.63, 60.61], ["Kristianstad", 14.16, 56.03], ["Karlskrona", 15.59, 56.16],
  ["Skellefteå", 20.95, 64.75], ["Skövde", 13.85, 58.39], ["Nyköping", 17.01, 58.75], ["Visby", 18.29, 57.64], ["Örnsköldsvik", 18.72, 63.29],
  ["Norrtälje", 18.7, 59.76], ["Hudiksvall", 17.1, 61.73], ["Kiruna", 20.23, 67.86], ["Mora", 14.54, 61.0], ["Gällivare", 20.66, 67.13],
  ["Strömstad", 11.17, 58.94], ["Västervik", 16.64, 57.76], ["Haparanda", 24.14, 65.84], ["Lycksele", 18.67, 64.6], ["Arvidsjaur", 19.17, 65.59],
  ["Sveg", 14.36, 62.03], ["Storuman", 17.11, 65.1], ["Hemavan", 15.08, 65.82], ["Arjeplog", 17.89, 66.05], ["Torsby", 13.0, 60.14],
  ["Strömsund", 15.56, 63.85], ["Åre", 13.08, 63.4], ["Jokkmokk", 19.83, 66.61], ["Pajala", 23.37, 67.21], ["Idre", 12.72, 61.86]];

const MARKE = "M55.196 6 L96.196 77 A6 6 0 0 1 91 86 L9 86 A6 6 0 0 1 3.804 77 L44.804 6 A6 6 0 0 1 55.196 6 Z M46.4 32 L53.6 32 L52 58 L48 58 Z M45.6 68 A4.4 4.4 0 1 0 54.4 68 A4.4 4.4 0 1 0 45.6 68 Z";
const FLINGA = [0, 60, -60].map(v => `<path transform="rotate(${v} 24 24)" d="M24 5 V43 M19 8 L24 13 L29 8 M19 40 L24 35 L29 40"/>`).join("");
const FAROR = [
  ["Halt väglag", '<path d="M13 18 L16 9 H32 L35 18"/><rect x="8" y="17" width="32" height="10" rx="3"/><path d="M13 22 H16 M32 22 H35 M13 27 V31 M35 27 V31"/><path d="M5 38 q4.5 -4 9.5 0 t9.5 0 t9.5 0 t9.5 0"/><path d="M5 45 q4.5 -4 9.5 0 t9.5 0 t9.5 0 t9.5 0"/>'],
  ["Frysrisk", FLINGA],
  ["Olyckor och hinder", '<rect x="5" y="13" width="38" height="13" rx="2.5"/><path d="M15 13 L10 26 M25 13 L20 26 M35 13 L30 26 M43 16 L39 26"/><path d="M12 26 V41 M36 26 V41 M7 41 H17 M31 41 H41"/>'],
  ["Fartkameror", '<rect x="6" y="14" width="30" height="20" rx="3"/><circle cx="21" cy="24" r="6"/><path d="M36 20 L43 16 V32 L36 28"/>'],
  ["Vilt", '<path d="M24 40 C17 40 13 33 14 25 C15 19 19 16 24 16 C29 16 33 19 34 25 C35 33 31 40 24 40 Z"/><path d="M17 18 C13 13 10 9 8 5 M12 11 L6 12 M31 18 C35 13 38 9 40 5 M36 11 L42 12"/>'],
];
const STARTSIDAN = "https://raw.githubusercontent.com/Axelstar/halkvakt/main/marknadsforing/tipsfilm/goteborg-start.png";   // Göteborg's, never ours (#1127)

// Mercator, which keeps the shapes of both Skåne and Lappland.
const proj = ([lon, lat]) => [lon, -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI];
const ringar = g => !g ? [] : g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : g.type === "GeometryCollection" ? g.geometries.flatMap(ringar) : [];
const bana = rr => rr.map(r => "M" + r.map(p => proj(p).map(v => v.toFixed(3)).join(" ")).join("L") + "Z").join("");

/** varningar: [{event, niva, omrade, start, slut, geo (GeoJSON)}], konturer: svep-mall/lanskonturer.json, T: the words (bildmall.mjs).
 *  The page has seek(t) and the promise redo;
 *  with `spela` it plays by itself and answers admin's player (social.js filmRam). */
export function smhiHtml(varningar, konturer, T, spela = false) {
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const v = varningar.slice(0, MAX_VARNINGAR), n = v.length, en = n === 1;
  const land = bana(Object.values(konturer).flat());
  const data = { n, en, EN, RAD, FLERA, langd: langdSmhi(n), spela, stader: STADER.map(([namn, ...p]) => [namn, ...proj(p)]),
    v: v.map(x => ({ ringar: ringar(x.geo).map(r => r.map(proj)) })) };
  const pill = x => `<svg width="42" height="42" viewBox="0 0 48 48"><path d="M24 6 L44 40 H4 Z" fill="#FFC94A"/><path d="M24 18 V29" stroke="#080B0D" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="35" r="2.8" fill="#080B0D"/></svg>${esc(`${x.niva} ${T["smhi.kalla"]}`.toUpperCase())}`;
  return `<!doctype html><html lang="sv"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box;margin:0}
  body{background:#FFC94A;color:#080B0D;font-family:"Instrument Sans","Helvetica Neue",Arial,sans-serif;overflow:hidden}
  #root{position:relative;width:1080px;height:1920px;margin:0 auto;overflow:hidden;background:#FFC94A}
  #root>*,.lager>*{position:absolute}.lager{inset:0}
  .mono{font-family:"IBM Plex Mono",ui-monospace,Menlo,monospace;font-weight:600}
  .pill{left:80px;top:220px;display:flex;align-items:center;gap:16px;padding:18px 32px 18px 24px;border-radius:999px;background:#080B0D;color:#FFC94A;font-size:33px;letter-spacing:.1em;white-space:nowrap}
  #dots{right:80px;top:246px;display:flex;gap:10px}#dots i{height:20px;border-radius:10px;background:#080B0D}
  .txt{left:80px;right:60px;top:${en ? 322 : 318}px;height:${en ? 372 : 456}px}
  .nr{font-size:54px;font-weight:700;letter-spacing:-.03em;line-height:1.1}
  .txt h1{margin-left:-6px;font-weight:700;letter-spacing:-.06em;line-height:.98}
  .txt .o{margin-top:${en ? 10 : 14}px;font-weight:700;letter-spacing:-.04em;line-height:1.05;text-wrap:balance}
  .txt .t{margin-top:${en ? 18 : 14}px;letter-spacing:.04em}
  #kort{left:80px;top:${en ? 712 : 790}px;width:920px;height:${en ? 850 : 790}px;border-radius:56px;overflow:hidden;background:#080B0D}
  #karta,#namn{position:absolute;left:0;top:0;display:block}
  #namn text{font:600 44px "Instrument Sans",Arial,sans-serif;stroke-width:8px;stroke-linejoin:round;paint-order:stroke}
  .rad1{left:80px;right:80px;top:520px;font-size:124px;font-weight:700;letter-spacing:-.05em;line-height:1.02;text-wrap:balance}
  .rad2{left:80px;right:80px;font-size:78px;font-weight:600;letter-spacing:-.035em;line-height:1.1;text-wrap:balance}
  .s1{left:78px;right:60px;top:212px;font-size:106px;font-weight:700;letter-spacing:-.05em;line-height:1;text-wrap:balance}
  .s2{left:80px;top:440px;height:72px;display:flex;align-items:center;gap:24px;font-size:46px;font-weight:600;letter-spacing:-.02em;white-space:nowrap}
  .s2 div{display:flex;align-items:center;gap:8px;height:72px}.s2 i{width:11px;border-radius:6px;background:#080B0D}.s2 p{display:flex;gap:12px}
  .faror{left:80px;top:552px;width:510px;height:886px;display:flex;flex-direction:column;justify-content:space-between}
  .faror>div{display:flex;align-items:center;gap:24px;font-size:46px;font-weight:600;line-height:1.08;letter-spacing:-.02em}
  .faror span{flex:none;width:112px;height:112px;border-radius:30px;background:#080B0D;display:flex;align-items:center;justify-content:center}
  .tel{right:80px;top:552px;width:410px;height:886px;border-radius:58px;background:#080B0D;padding:10px}
  .tel div{height:100%;border-radius:48px;overflow:hidden;background:#06090B}.tel img{display:block;width:100%}
  .slut{left:90px;right:90px;top:1510px;display:flex;flex-direction:column;align-items:center;gap:28px;font-size:38px;font-weight:500;line-height:1.2}
  .slut b{display:flex;align-items:center;gap:22px;font-size:68px;font-weight:600;line-height:1;letter-spacing:-.04em}
</style></head><body><div id="root">
<div class="lager" id="varningen">
  ${en ? "" : `<div id="dots">${v.map(() => "<i></i>").join("")}</div>`}
  <div id="kort"><svg id="karta" width="920" height="${en ? 850 : 790}"><defs><clipPath id="land"><path d="${land}"/></clipPath></defs>
    <path d="${land}" fill="#26343B" stroke="#4A5C65" stroke-linejoin="round" stroke-width="2" vector-effect="non-scaling-stroke"/>
    <g clip-path="url(#land)">${v.map(x => `<path class="omr" fill-rule="evenodd" fill="#FFC94A" d="${bana(ringar(x.geo))}"/>`).join("")}
    <path d="${land}" fill="none" stroke="#080B0D" stroke-opacity=".3" stroke-width="2.4" vector-effect="non-scaling-stroke"/></g></svg>
    <svg id="namn" width="920" height="${en ? 850 : 790}"></svg></div>
  ${v.map((x, i) => `<div class="txt">${en ? "" : `<p class="nr">Varning ${i + 1} av ${n}</p>`}<h1>${esc(x.event)}</h1><p class="o">${esc(x.omrade)}</p><p class="t mono">${esc(giltigText(x.start, x.slut))}</p></div>`).join("")}
</div>
${v.map(x => `<div class="pill mono">${pill(x)}</div>`).join("")}
${en ? `<div class="lager" id="radet"><p class="rad1">${esc(T[radNyckel(v[0].event)])}</p><p class="rad2">${esc(T["smhi.rad"])}</p></div>` : ""}
<div class="lager" id="slutet"><p class="s1">${esc(T["smhi.ladda"])}</p>
  <div class="s2"><div>${"<i></i>".repeat(7)}</div><p>${esc(T["smhi.rost"]).split(" ").map(o => `<span>${o}</span>`).join("")}</p></div>
  <div class="faror">${FAROR.map(([namn, ikon]) => `<div><span><svg width="64" height="64" viewBox="0 0 48 48" fill="none" stroke="#FFC94A" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${ikon}</svg></span>${namn}</div>`).join("")}</div>
  <div class="tel"><div><img src="${STARTSIDAN}" alt=""></div></div>
  <div class="slut"><b><svg width="76" height="67" viewBox="3 3 94 83"><path fill-rule="evenodd" fill="#080B0D" d="${MARKE}"/></svg>Halkvakt</b><p>Gratis för iPhone och Android</p></div></div>
</div><script>
"use strict";
const D = ${JSON.stringify(data).replace(/</g, "\\u003c")};
(${spelare})();
</script></body></html>`;
}

// Runs in the page. Everything is a function of the time t, so that any frame can be recorded.
function spelare() {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const W = 920, H = D.en ? 850 : 790, karta = $("#karta"), namn = $("#namn"), omr = $$(".omr"), txt = $$(".txt"), pill = $$(".pill");
  const mjuk = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const inne = (t, fran, tid = .4) => mjuk((t - fran) / tid);
  const visa = (e, o, dy = 0) => { e.style.opacity = o; e.style.visibility = o > 0 ? "visible" : "hidden"; e.style.transform = dy ? `translateY(${(1 - o) * dy}px)` : "none"; };

  // The view over each area: its box with a margin, at least 2.2 degrees wide, in the card's proportions.
  const vy = ringar => {
    const p = ringar.flat(), xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    if (!p.length) return { x: 17.5, y: -75.5, b: 30 };   // no area from SMHI: the whole country
    const x0 = Math.max(10.5, Math.min(...xs)), x1 = Math.min(24.5, Math.max(...xs)), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, b: Math.max(2.2, (x1 - x0) * 1.34, (y1 - y0) * 1.3 * W / H) };
  };
  const vyer = D.v.map(v => vy(v.ringar));
  const inuti = (ringar, [x, y]) => ringar.reduce((inne, r) => {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) inne = !inne;
    return inne;
  }, false);
  const punkt = (c, p) => [W / 2 + (p[0] - c.x) * W / c.b, H / 2 + (p[1] - c.y) * W / c.b];

  // The towns per view: those in the area first, then the others, each with a place for its name that covers no other name.
  const matt = document.createElement("canvas").getContext("2d");
  const SIDOR = [["start", 22, 14], ["end", -22, 14], ["middle", 0, -24], ["middle", 0, 54]];
  const stader = () => vyer.map((c, i) => {
    matt.font = '600 44px "Instrument Sans", Arial';
    const tagna = [], ut = [];
    const alla = D.stader.map(([namn, x, y]) => ({ namn, p: [x, y], inne: inuti(D.v[i].ringar, [x, y]) })).sort((a, b) => b.inne - a.inne);
    for (const s of alla) {
      const [x, y] = punkt(c, s.p), b = matt.measureText(s.namn).width;
      if (x < 30 || x > W - 30 || y < 30 || y > H - 30 || ut.length >= 7 || (!s.inne && ut.filter(u => !u.inne).length >= 3)) continue;
      const prick = [x - 16, y - 16, x + 16, y + 16];
      for (const [ankare, dx, dy] of SIDOR) {
        const l = x + dx - (ankare === "end" ? b : ankare === "middle" ? b / 2 : 0), r = [l, y + dy - 38, l + b, y + dy + 12];
        const krock = [r, prick].some(q => tagna.some(k => q[0] < k[2] + 8 && q[2] > k[0] - 8 && q[1] < k[3] + 4 && q[3] > k[1] - 4));
        if (l < 14 || l + b > W - 14 || r[1] < 10 || r[3] > H - 10 || krock) continue;
        // Dark on the yellow area only when the whole name lies on it; otherwise light, which reads on both.
        const hel = [[l, r[1]], [l + b, r[1]], [l, r[3]], [l + b, r[3]]].every(([px, py]) => inuti(D.v[i].ringar, [c.x + (px - W / 2) * c.b / W, c.y + (py - H / 2) * c.b / W]));
        tagna.push(r, prick); ut.push({ ...s, ankare, dx, dy, morkt: s.inne && hel }); break;
      }
    }
    return ut;
  });
  let STADER = [];

  // The words take the room they have: long names of events and areas are drawn smaller, then on two lines.
  const passa = () => txt.forEach(d => {
    const [h, o, t] = [$("h1", d), $(".o", d), $(".t", d)], bredd = d.clientWidth;
    let k = 1;
    const satt = () => { h.style.fontSize = `${(D.en ? 196 : 160) * k}px`; o.style.fontSize = `${Math.max(44, (D.en ? 72 : 62) * k)}px`; t.style.fontSize = `${D.en ? 42 : 40}px`; };
    satt(); h.style.whiteSpace = "nowrap";
    while (h.scrollWidth > h.clientWidth && k > .56) { k -= .02; satt(); }
    if (h.scrollWidth > h.clientWidth) { h.style.whiteSpace = "normal"; h.style.textWrap = "balance"; }
    while (d.scrollHeight > d.clientHeight && k > .3) { k -= .02; satt(); }
    t.style.whiteSpace = "nowrap";
    for (let f = 42; t.scrollWidth > bredd && f > 24; f--) t.style.fontSize = `${f}px`;
  });

  const rita = t => {
    const kvar = D.en ? D.EN : D.n * D.FLERA, i = Math.min(D.n - 1, Math.floor(t / D.FLERA)), lokal = D.en ? t : t - i * D.FLERA;
    // The map: one warning zooms in slowly; with several the camera goes from one area to the next.
    let c = vyer[D.en ? 0 : i];
    if (D.en) c = { ...c, b: c.b * (1.12 - .12 * mjuk(t / 4.5)) };
    else if (i) { const a = vyer[i - 1], k = mjuk(lokal / .9); c = { x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, b: a.b * (c.b / a.b) ** k }; }
    const h = c.b * H / W;
    karta.setAttribute("viewBox", `${c.x - c.b / 2} ${c.y - h / 2} ${c.b} ${h}`);
    const nu = D.en ? 0 : i, byte = D.en || !i ? 1 : mjuk(lokal / .7);
    omr.forEach((e, j) => e.setAttribute("fill-opacity", j === nu ? .22 + .78 * byte : j === nu - 1 ? 1 - .78 * byte : .22));
    const syns = D.en || !i ? 1 : inne(lokal, .9, .3);
    namn.innerHTML = (STADER[nu] ?? []).map(s => {
      const [x, y] = punkt(c, s.p), morkt = s.morkt;
      return `<g opacity="${syns}"><circle cx="${x}" cy="${y}" r="10" fill="#E9EFF2" stroke="#080B0D" stroke-width="5"/>` +
        `<text x="${x + s.dx}" y="${y + s.dy}" text-anchor="${s.ankare}" fill="${morkt ? "#080B0D" : "#E9EFF2"}" stroke="${morkt ? "#FFC94A" : "#080B0D"}" stroke-opacity=".85">${s.namn}</text></g>`;
    }).join("");
    txt.forEach((e, j) => visa(e, j === nu ? (D.en || !i ? 1 : inne(lokal, 0)) : 0, 24));
    pill.forEach((e, j) => visa(e, j === nu && t < kvar + (D.en ? D.RAD : 0) ? 1 : 0));
    $$("#dots i").forEach((e, j) => { e.style.width = `${j === nu ? 50 : 20}px`; e.style.opacity = j === nu ? 1 : .3; });
    visa($("#varningen"), t < kvar ? 1 - inne(t, kvar - .3, .3) : 0);
    const r = $("#radet");
    if (r) {
      const u = t - kvar; visa(r, u >= 0 && u < D.RAD ? 1 - inne(u, D.RAD - .3, .3) : 0);
      visa($(".rad1"), inne(u, 0), 30); visa($(".rad2"), inne(u, .9), 30);
    }
    const s = t - kvar - (D.en ? D.RAD : 0);
    visa($("#slutet"), s >= 0 ? 1 : 0);
    visa($(".s1"), inne(s, 0), 30); visa($(".tel"), inne(s, .3, .5), 60); visa($(".s2"), inne(s, .5), 0); visa($(".slut"), inne(s, 4.6), 20);
    $$(".s2 span").forEach((e, j) => { e.style.opacity = .15 + .85 * inne(s, .6 + j * .18, .2); });
    const pratar = s > .5 && s < 4.4 ? 1 : 0;
    $$(".s2 i").forEach((e, j) => { e.style.height = `${14 + pratar * [26, 42, 52, 58, 48, 36, 22][j] * Math.abs(Math.sin(s * (5 + j * .7) + j))}px`; });
    $$(".faror>div").forEach((e, j) => visa(e, inne(s, 1.7 + j * .5), 30));
  };
  let t = 0, paus = false, forra = 0, sagt = 0;
  window.seek = x => { t = x; rita(Math.min(x, D.langd)); };
  window.redo = Promise.all([document.fonts.ready, ...["700 160px", "600 44px"].map(f => document.fonts.load(`${f} "Instrument Sans"`).catch(() => {})), document.fonts.load('600 42px "IBM Plex Mono"').catch(() => {}),
    ...[...document.images].map(i => i.decode().catch(() => {}))]).then(() => {
    passa(); STADER = stader();
    $(".rad2") && ($(".rad2").style.top = `${$(".rad1").offsetTop + $(".rad1").offsetHeight + 60}px`);
    rita(t);
    if (!D.spela) return;
    window.addEventListener("message", e => { const d = e.data ?? {}; if (d.typ === "till") t = d.t; else if (d.typ === "paus") paus = true; else if (d.typ === "spela") paus = false; });
    requestAnimationFrame(function steg(nu) {
      if (forra && !paus) t = (t + (nu - forra) / 1000) % D.langd;
      forra = nu; rita(t);
      if (nu - sagt > 80) { sagt = nu; parent.postMessage({ typ: "tid", t, langd: D.langd, paus }, "*"); }
      requestAnimationFrame(steg);
    });
  });
}
