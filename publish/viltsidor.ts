// The wildlife pages on the website (kort #687; DECISIONS #1093, #1094; utredningens avsnitt 19): one page per municipality,
// written from the two files of the data layer, the counts per municipality (vilt-aggregat.ts) and Trafikverket's road links
// and hotspots (vilt-strackor.ts), inside the site's own shell (lanssidor.ts). Pure: no files, no clock, no network.
// scripts/vilt-sidor.ts reads the files and writes the pages to a folder OUTSIDE this repository: the counts per municipality
// are not published until that is decided (DECISIONS #1028).
//
// The page follows the pilot page for Norrtälje (2/12). Two things of the pilot are not here, because the data layer does not
// carry them for the whole country: the column "Ungefär var" and the road signs on the map (both need place names and labels
// placed by hand or from OpenStreetMap). The places on the map are the site's own list (ORTER).
//
// What the page calls a stretch is Trafikverket's hotspot rows, as on the pilot page. Which definition the site and the app
// share is not decided (utredningens avsnitt 19.3.2): it is chosen in one place, `toppen` below.
import { LAN, ORTER, SIDBAS, lsEsc, lsSkal, ortSlug } from "./lanssidor.ts";
import { ARTER, innanfor, type Aggregat, type Kommun, type Tal } from "./vilt-aggregat.ts";
import { TRAPPA, mitt, type Hotspot, type Lank, type P, type Strackfil } from "./vilt-strackor.ts";
import { vagForst, vagText } from "../supabase/functions/_shared/vagnamn.ts";

/** The grid of month by hour is shown from this many accidents in the window. Under it most of its 288 squares hold 0 or 1,
 *  and the months and the hours are shown each on their own instead. */
export const RUTNAT_MIN = 1_000;
/** Under this many accidents in the window the page says how many, which species and which years, and nothing about months,
 *  hours or shares: a share of thirty accidents is not a pattern. */
export const FA = 100;
/** A link shorter than this is drawn but not coloured (the pilot page's rule): one accident on a short link gives a high rate. */
export const KORT_M = 250;
/** The stretches in the table and numbered on the map. */
export const TOPP = 10;

const MANADER = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
const ORD = ["", "en", "två", "tre", "fyra", "fem", "sex", "sju", "åtta", "nio", "tio", "elva", "tolv"];
const tal = (x: number) => x.toLocaleString("sv-SE");
const dec = (x: number, d = 1) => x.toFixed(d).replace(".", ",");
const stor = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const summa = (l: number[]) => l.reduce((s, x) => s + x, 0);
const rada = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} och ${l[l.length - 1]}`);
const olyckor = (x: number) => (x === 1 ? "1 olycka" : `${tal(x)} olyckor`);
const kl = (h: number) => `kl. ${h}–${h + 1}`;
const lanAv = (kod: string) => LAN.find((l) => l.kod === Number(kod.slice(0, 2)));

/** The address of each municipality's page, by its code: the name as the site writes a place, and the county added where two
 *  municipalities would share an address (Håbo and Habo). */
export function viltAdresser(kommuner: { k: string; n: string }[]): Map<string, string> {
  const antal = new Map<string, number>();
  for (const k of kommuner) antal.set(ortSlug(k.n), (antal.get(ortSlug(k.n)) ?? 0) + 1);
  return new Map(kommuner.map((k) => [k.k, antal.get(ortSlug(k.n))! > 1 ? `${ortSlug(k.n)}-${lanAv(k.k)?.slug ?? k.k}` : ortSlug(k.n)]));
}

/** "ungefär tre om dygnet": the shortest time in which at least two accidents happen. null under two a year. */
export function takt(antal: number, ar: number): string | null {
  for (const [dygn, ord] of [[1, "om dygnet"], [7, "i veckan"], [30.44, "i månaden"], [365.25, "om året"]] as const) {
    const v = Math.round((antal / (ar * 365.25)) * dygn);
    if (v >= 2) return `ungefär ${v <= 12 ? ORD[v] : tal(v)} ${ord}`;
  }
  return null;
}

/** "1 december 2026" of "2026-12-01". */
const datumText = (d: string) => `${Number(d.slice(8, 10))} ${MANADER[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

/** The counts of one municipality must agree with each other before a page is written from them: a file that does not add up
 *  stops the build, and the pages from last time stay. */
function stam(t: Tal & { k: string }, fonster: [number, number]): void {
  const hel = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
  const iFonstret = Object.entries(t.per_ar).filter(([ar]) => Number(ar) >= fonster[0] && Number(ar) <= fonster[1]).map(([, v]) => v);
  const ok = hel(t.antal) && t.per_manad.length === 12 && t.rutnat.length === 12 && t.rutnat.every((r) => r.length === 24 && r.every(hel)) &&
    Object.values(t.per_ar).every(hel) && ARTER.every((a) => hel(t.per_art[a])) && t.per_manad.every(hel) &&
    summa(t.per_manad) === t.antal && summa(ARTER.map((a) => t.per_art[a])) === t.antal && summa(iFonstret) === t.antal &&
    t.rutnat.every((r, m) => summa(r) === t.per_manad[m]);
  if (!ok) throw new Error(`kommunen ${t.k}: talen i aggregatet går inte ihop`);
}

// ── The figures ──────────────────────────────────────────────────────────────────────────────────────────────
/** The step between the lines of a bar chart: the smallest of 1, 2, 5 times a power of ten that gives at most four lines. */
function trappsteg(max: number): number {
  for (let p = 1; ; p *= 10) for (const m of [1, 2, 5]) if (max / (m * p) <= 4) return m * p;
}

/** A bar chart, 760 wide: one bar per value, its label under it and, when there is room, its value over it. */
function staplar(o: { klass: string; aria: string; varden: number[]; etiketter: string[]; tips: string[]; visaVarden: boolean }): string {
  const VANSTER = 46, HOGER = 752, BAS = 214, TAK = 14, steg = trappsteg(Math.max(...o.varden)), max = Math.max(1, Math.ceil(Math.max(...o.varden) / steg)) * steg;
  const y = (v: number) => BAS - (v / max) * (BAS - TAK), bredd = (HOGER - VANSTER) / o.varden.length, b = Math.min(24, bredd * 0.7), r = Math.min(4, b / 2);
  let s = "";
  for (let v = 0; v <= max; v += steg) s += `<path class="grid" d="M${VANSTER} ${y(v).toFixed(1)}H${HOGER}"/><text class="axel" x="${VANSTER - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${tal(v)}</text>`;
  o.varden.forEach((v, i) => {
    const mx = VANSTER + (i + 0.5) * bredd, x0 = mx - b / 2, topp = y(v), rr = Math.min(r, BAS - topp);
    if (v > 0) s += `<path class="stapel" d="M${x0.toFixed(1)} ${BAS}V${(topp + rr).toFixed(1)}q0 -${rr.toFixed(1)} ${rr.toFixed(1)} -${rr.toFixed(1)}h${(b - 2 * rr).toFixed(1)}q${rr.toFixed(1)} 0 ${rr.toFixed(1)} ${rr.toFixed(1)}V${BAS}Z" data-tip="${lsEsc(o.tips[i])}" tabindex="0"/>`;
    s += `<text class="axel" x="${mx.toFixed(1)}" y="232" text-anchor="middle">${lsEsc(o.etiketter[i])}</text>`;
    if (o.visaVarden) s += `<text class="varde" x="${mx.toFixed(1)}" y="${(topp - 6).toFixed(1)}" text-anchor="middle">${tal(v)}</text>`;
  });
  return `<svg class="${o.klass}" viewBox="0 0 760 240" role="img" aria-label="${lsEsc(o.aria)}">${s}</svg>`;
}

/** Twelve months by twenty-four hours: the lighter a square, the more accidents. */
function rutnat(t: Tal, ar: string, flest: { m: number; h: number }): string {
  const max = Math.max(...t.rutnat.flat());
  let s = "";
  for (let h = 0; h < 24; h += 3) s += `<text class="axel" x="${(44 + h * 27.4 + 12.7).toFixed(1)}" y="15" text-anchor="middle">${String(h).padStart(2, "0")}</text>`;
  t.rutnat.forEach((rad, m) => {
    const y = 24 + m * 22;
    s += `<text class="axel" x="36" y="${y + 15}" text-anchor="end">${MANADER[m].slice(0, 3)}</text>`;
    rad.forEach((v, h) => {
      s += `<rect x="${(44 + h * 27.4).toFixed(1)}" y="${y}" width="25.4" height="20" rx="3" style="--v:${(max ? (v / max) ** 0.7 : 0).toFixed(3)}" data-tip="${stor(MANADER[m])} ${kl(h)}: ${olyckor(v)} ${ar}"/>`;
    });
    s += `<text class="summa" x="756" y="${y + 15}" text-anchor="end">${tal(t.per_manad[m])}</text>`;
  });
  return `<div class="figur"><div class="rulla"><svg class="rutnat" viewBox="0 0 760 290" role="img" aria-label="Olyckor per månad och timme på dygnet, ${ar}. Flest i ${MANADER[flest.m]} ${kl(flest.h)}.">${s}</svg></div>
<div class="skalrad"><span>0</span><i></i><span>${olyckor(max)}</span></div>
<p class="figtext">Olyckor per månad (rad) och timme på dygnet (kolumn), ${ar}. Talet till höger är månadens summa.
Klockslaget är det som står i anmälan.</p></div>`;
}

/** The step of the map a link is drawn in: 0 is the lowest, and a short link is never coloured. */
export const kartsteg = (l: { langd: number; frek: number }) => (l.langd < KORT_M ? 0 : TRAPPA.filter((t) => l.frek > t).length);

/** The stretches of the table and the map: Trafikverket's hotspot rows in the municipality, the ones with most accidents first. */
export const toppen = (hotspots: Hotspot[]) => [...hotspots].sort((a, b) => b.n - a.n || b.frek - a.frek || a.id - b.id).slice(0, TOPP);

const vagAv = (h: { vag: string }) => vagText(h.vag) ?? "väg utan nummer";

/** The map: the municipality's border, the state roads in five steps, and the numbered stretches. "" without roads. */
function karta(kommun: Kommun, lankar: Lank[], topp: Hotspot[], period: string): string {
  const punkter = lankar.flatMap((l) => l.g.flat());
  if (!punkter.length) return "";
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of punkter) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  // Metres on a flat earth, as the rest of the wildlife code: good enough across one municipality.
  const kx = Math.cos((((y0 + y1) / 2) * Math.PI) / 180) * 111_320, ky = 110_540;
  const kant = Math.max(500, 0.04 * Math.max((x1 - x0) * kx, (y1 - y0) * ky));
  const bredd = (x1 - x0) * kx + 2 * kant, hojd = (y1 - y0) * ky + 2 * kant, B = 760, skala = Math.min(B / bredd, 1000 / hojd);
  const H = Math.ceil(hojd * skala), ox = (B - bredd * skala) / 2;
  const p = ([lon, lat]: number[]): P => [ox + ((lon - x0) * kx + kant) * skala, ((y1 - lat) * ky + kant) * skala];
  const d = (delar: number[][][], slut = "") => delar.map((del) => "M" + del.map((q) => p(q).map((v) => v.toFixed(1)).join(" ")).join("L") + slut).join("");

  let s = `<path class="kommun" fill-rule="evenodd" d="${d(kommun.p, "Z")}"/>`;
  for (let steg = 0; steg <= TRAPPA.length; steg++) {
    const delar = lankar.filter((l) => kartsteg(l) === steg).flatMap((l) => l.g);
    if (delar.length) s += `<path class="v v${steg}" d="${d(delar)}"/>`;
  }
  topp.forEach((h, i) => { s += `<path class="hs" data-nr="${i + 1}" d="${d(h.g)}"/>`; });
  for (const o of ORTER) {
    if (!innanfor(kommun.p, o.lon, o.lat)) continue;
    const [x, y] = p([o.lon, o.lat]);
    if (x < 8 || x > B - 8 || y < 14 || y > H - 8) continue;
    const hoger = x > B * 0.7;
    s += `<circle class="ortp" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.4"/><text class="ort${o.namn === kommun.n ? " stad" : ""}" text-anchor="${hoger ? "end" : "start"}" x="${(x + (hoger ? -7 : 7)).toFixed(1)}" y="${(y + 4).toFixed(1)}">${lsEsc(o.namn)}</text>`;
  }
  topp.forEach((h, i) => {
    const m = mitt(h.g.map((del) => del.map(p)));
    if (!m) return;
    const tip = `Sträcka ${i + 1}, ${vagAv(h)}: ${olyckor(h.n)} ${period} på ${dec(h.langd / 1000)} km`;
    s += `<g class="nr" data-nr="${i + 1}" data-tip="${lsEsc(tip)}" tabindex="0"><circle cx="${m[0].toFixed(1)}" cy="${m[1].toFixed(1)}" r="10"/><text x="${m[0].toFixed(1)}" y="${(m[1] + 4).toFixed(1)}">${i + 1}</text></g>`;
  });
  const km = [50, 20, 10, 5, 2, 1].find((k) => k * 1000 * skala <= 160) ?? 1;
  s += `<g class="skala"><path d="M16 ${H - 14}v-5v5h${(km * 1000 * skala).toFixed(1)}v-5"/><text x="${(22 + km * 1000 * skala).toFixed(1)}" y="${H - 11}">${km} km</text></g>`;

  const kant2 = (v: number) => dec(v, Number.isInteger(v) ? 0 : 1);
  const forklaring = [`högst ${kant2(TRAPPA[0])}`, ...TRAPPA.slice(1).map((t, i) => `${kant2(TRAPPA[i])}–${kant2(t)}`), `över ${kant2(TRAPPA[TRAPPA.length - 1])} olyckor per km och år`]
    .map((text, i) => `<li><i style="height:${2 + i}px;background:var(--${i ? `s${i}` : "v0"})"></i>${text}</li>`).join("");
  return `<div class="figur"><div class="rulla"><svg class="karta" viewBox="0 0 ${B} ${H}" role="img" aria-label="Karta över det statliga vägnätet i kommunen ${lsEsc(kommun.n)}. Vägarna är färgade efter antalet olyckor med klövvilt per kilometer och år ${period}.">${s}</svg></div>
<ul class="forklaring" aria-label="Olyckor per kilometer och år">${forklaring}</ul>
<p class="figtext">Källa: Trafikverkets viltolyckskartor ${period}. Kommunens gräns är förenklad.</p></div>`;
}

// ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────
// The site's own style (assets/hv.css and the shell's) carries the frame; this is what the figures need. From the pilot page.
const VS_STIL = `.figur{background:var(--panel);border:1px solid var(--kant);border-radius:18px;padding:16px 16px 12px;margin:18px 0 8px}
.figur svg{display:block;width:100%;height:auto}.figtext{font-size:13px;color:var(--dampad);margin:8px 2px 0}.rulla{overflow-x:auto}
@media (max-width:700px){.rulla svg.karta{min-width:640px}.rulla svg.rutnat{min-width:620px}.rulla svg.staplar{min-width:560px}.dok td.v-text{min-width:150px}}
:root{--v0:#39454B;--s1:#6B5720;--s2:#A07F2A;--s3:#D9A93A;--s4:#FFE08A;--h0:#162026;--h1:#FFC94A}
.karta .kommun{fill:var(--upp);stroke:var(--skilje);stroke-width:1}.karta .v{fill:none;stroke-linecap:round;stroke-linejoin:round}
.karta .v0{stroke:var(--v0);stroke-width:1.1}.karta .v1{stroke:var(--s1);stroke-width:2}.karta .v2{stroke:var(--s2);stroke-width:2.6}
.karta .v3{stroke:var(--s3);stroke-width:3.2}.karta .v4{stroke:var(--s4);stroke-width:4}
.karta .hs{fill:none;stroke:var(--text);stroke-width:9;stroke-linecap:round;stroke-linejoin:round;opacity:0;transition:opacity .12s}.karta .hs.pa{opacity:.42}
.karta .ortp{fill:var(--text2);stroke:var(--upp);stroke-width:1}
.karta .ort{font:500 12px var(--sans);fill:var(--text);paint-order:stroke;stroke:var(--upp);stroke-width:3.5px;stroke-linejoin:round}.karta .ort.stad{font-weight:700;font-size:13.5px}
.karta .nr circle{fill:var(--text);stroke:var(--upp);stroke-width:2}.karta .nr text{font:700 11px var(--mono);fill:var(--mark);text-anchor:middle}
.karta .nr{cursor:default}.karta .skala path{stroke:var(--dampad);stroke-width:1.5;fill:none}.karta .skala text{font:500 11px var(--mono);fill:var(--dampad)}
.forklaring{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px;color:var(--text2);margin:10px 2px 0;padding:0;list-style:none}
.forklaring i{display:inline-block;width:26px;border-radius:2px;vertical-align:middle;margin-right:7px}
.dok th,.dok td{padding:9px 10px;border-bottom:1px solid var(--kant);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.dok th:nth-child(-n+2),.dok td:nth-child(-n+2),.dok .v-text{text-align:left}.dok td.v-text{white-space:normal;color:var(--text2)}
.dok tbody tr[data-nr]:hover,.dok tbody tr.pa{background:var(--upp)}
.nrtag{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--text);color:var(--mark);font:700 11px var(--mono)}
.rutnat rect{fill:color-mix(in oklab,var(--h0),var(--h1) calc(var(--v)*100%))}
.axel{font:500 11px var(--mono);fill:var(--dampad)}.summa{font:500 12px var(--mono);fill:var(--text2)}.varde{font:600 12px var(--mono);fill:var(--text)}
.skalrad{display:flex;align-items:center;gap:8px;font:500 11px var(--mono);color:var(--dampad);margin:10px 2px 0}
.skalrad i{display:block;width:120px;height:8px;border-radius:4px;background:linear-gradient(90deg,var(--h0),var(--h1))}
.djur .rad{display:grid;grid-template-columns:92px 1fr 64px 78px;align-items:center;gap:10px;padding:7px 0}
.djur .rad i{display:block;height:14px;border-radius:0 4px 4px 0;background:var(--s3)}
.djur .rad b{font:600 14px var(--mono);text-align:right}.djur .rad em{font:500 13px var(--mono);font-style:normal;color:var(--dampad);text-align:right;white-space:nowrap}
.staplar .stapel{fill:var(--s3)}.staplar .grid{stroke:var(--skilje);stroke-width:1}
.dok details{margin:10px 2px 0;font-size:14px;color:var(--text2)}.dok summary{cursor:pointer}
.hamta{display:flex;flex-wrap:wrap;gap:12px;margin:14px 0 0}
.hamta a,.hamta button{font:600 15px var(--sans);color:var(--mark);background:var(--gul);border:0;border-radius:12px;padding:11px 18px;text-decoration:none;cursor:pointer}
.hamta a.tva{background:transparent;color:var(--text);border:1px solid var(--skilje)}.metod li{margin:6px 0}
#tip{position:fixed;z-index:50;pointer-events:none;background:#000;color:#fff;border:1px solid var(--skilje);border-radius:8px;padding:6px 10px;font:500 13px var(--sans);max-width:280px;display:none}
[data-tip]:focus-visible{outline:2px solid var(--gul);outline-offset:2px}
@media (max-width:560px){.djur .rad{grid-template-columns:76px 1fr 52px 74px}}
@media print{:root{--mark:#fff;--panel:#fff;--upp:#F4F4F1;--kant:#C9CDD0;--skilje:#C9CDD0;--text:#000;--text2:#222;--dampad:#555;
--gul:#6B4E00;--v0:#C2C8CC;--s1:#E3CF8E;--s2:#CDA43A;--s3:#9C7410;--s4:#5F4500;--h0:#F6F2E4;--h1:#7A5A00}
body{background:#fff}.topp,.fot,.ladda,.hamta,.sidospalt{display:none}.figur{break-inside:avoid}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;

// A box with the numbers on hover and focus, the stretch lit on the map from its row and its number, and on a narrow screen the
// map opened with the municipality's own town in view. From the pilot page.
const VS_SKRIPT = `<div id="tip" role="status"></div>
<script>
(function(){
 var tip=document.getElementById('tip');
 function visa(e,el){tip.textContent=el.getAttribute('data-tip');tip.style.display='block';
  var x=(e.clientX||el.getBoundingClientRect().left)+14,y=(e.clientY||el.getBoundingClientRect().top)+14;
  tip.style.left=Math.min(x,innerWidth-tip.offsetWidth-8)+'px';tip.style.top=Math.min(y,innerHeight-tip.offsetHeight-8)+'px';}
 function dolj(){tip.style.display='none';}
 document.querySelectorAll('[data-tip]').forEach(function(el){
  el.addEventListener('mousemove',function(e){visa(e,el)});el.addEventListener('mouseleave',dolj);
  el.addEventListener('focus',function(e){visa(e,el)});el.addEventListener('blur',dolj);});
 function tand(nr,pa){document.querySelectorAll('.hs[data-nr="'+nr+'"],tr[data-nr="'+nr+'"]').forEach(function(x){x.classList.toggle('pa',pa)});}
 document.querySelectorAll('.nr[data-nr],tr[data-nr]').forEach(function(el){var nr=el.getAttribute('data-nr');
  ['mouseenter','focus'].forEach(function(h){el.addEventListener(h,function(){tand(nr,true)})});
  ['mouseleave','blur'].forEach(function(h){el.addEventListener(h,function(){tand(nr,false)})});});
 document.querySelectorAll('.rulla').forEach(function(r){var s=r.querySelector('.ort.stad');
  if(s&&r.scrollWidth>r.clientWidth){var b=s.getBoundingClientRect(),c=r.getBoundingClientRect();r.scrollLeft+=b.left-c.left-c.width/2;}});
})();
</script>`;

/** What the page builds on, for search engines: the council always, Trafikverket's maps only where the page shows them. */
const VILT_GRUND = (period: string, medKarta: boolean) => [
  { "@type": "Dataset", name: "Nationella viltolycksrådets uppgifter om viltolyckor",
    description: "Anmälda viltolyckor på väg, sammanställda per kommun, år, djurslag, månad och timme.",
    url: "https://www.viltolycka.se", creator: { "@type": "Organization", name: "Nationella viltolycksrådet", url: "https://www.viltolycka.se" } },
  ...(medKarta ? [{ "@type": "Dataset", name: `Trafikverkets viltolyckskartor ${period}`,
    description: "Olyckor med klövvilt per kilometer och år på det statliga vägnätet, och sträckor med många olyckor.",
    creator: { "@type": "Organization", name: "Trafikverket", url: "https://www.trafikverket.se/" },
    license: "https://creativecommons.org/publicdomain/zero/1.0/" }] : []),
];

/** The page of one municipality. t is its counts, lankar and hotspots Trafikverket's rows placed in it. */
function kommunsida(o: { kommun: Kommun; t: Tal; lankar: Lank[]; hotspots: Hotspot[]; slug: string; aggregat: Aggregat; period: [number, number] }): string {
  const { kommun, t, slug } = o, [fa, ft] = o.aggregat.fonster, ar = `${fa}–${ft}`, period = `${o.period[0]}–${o.period[1]}`;
  const namn = lsEsc(kommun.n), lan = lanAv(kommun.k), antalAr = ft - fa + 1;
  const topp = toppen(o.hotspots), kartan = karta(kommun, o.lankar, topp, period);
  const arter = [...ARTER].sort((a, b) => t.per_art[b] - t.per_art[a] || ARTER.indexOf(a) - ARTER.indexOf(b));
  const andel = (del: number) => Math.round((100 * del) / t.antal);
  const andelText = (del: number) => (del === 0 ? "0 %" : andel(del) < 1 ? "under 1 %" : `${andel(del)} %`);

  // The answer on top.
  const varv = takt(t.antal, antalAr);
  let svar = `I kommunen anmäldes ${t.antal === 1 ? "en viltolycka" : `${tal(t.antal)} viltolyckor`} på väg åren ${ar}.${varv ? ` Det är ${varv}.` : ""}`;
  if (t.antal >= FA) svar += `\n${andel(t.per_art[arter[0]])} % gällde ${arter[0]}, och ${andel(summa(t.per_manad.slice(9)))} % skedde i oktober–december.`;

  // Where.
  let var_ = "";
  if (kartan) {
    var_ = `<h2>Var har olyckorna skett?</h2>
<p>Kartan visar de statliga vägarna i kommunen. Ju ljusare och bredare en väg är ritad, desto fler olyckor med klövvilt har skett där
per kilometer och år ${period}.${topp.length > 1 ? ` Siffrorna 1–${topp.length} är de sträckor där flest olyckor har skett.` : topp.length ? " Siffran 1 är den sträcka där flest olyckor har skett." : ""}</p>
${kartan}
<p>Kartan visar var olyckor har skett. Den visar inte hur stor risken är för den som kör där: en väg med mycket trafik får fler
olyckor än en väg med lite trafik, även om risken per bil är densamma.</p>
`;
    if (topp.length) {
      const rader = topp.map((h, i) => {
        const djur = Object.entries(h.arter).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([art, v]) => `${lsEsc(art)} ${tal(v)}`).join(", ");
        return `<tr data-nr="${i + 1}" tabindex="0"><td><span class="nrtag">${i + 1}</span></td><td>${lsEsc(vagForst(h.vag) ?? "Utan nummer")}</td><td>${dec(h.langd / 1000)} km</td><td>${tal(h.n)}</td><td>${dec(h.frek)}</td><td class="v-text">${djur}</td></tr>`;
      }).join("");
      var_ += `
<h2>${topp.length === TOPP ? "De tio sträckorna med flest olyckor" : "Sträckorna med flest olyckor"}</h2>
<p>Sträckorna är Trafikverkets egna, ur viltolyckskartorna ${period}, och olyckorna är räknade för de åren. Peka på en rad för att se sträckan på kartan.</p>
<div class="tabell"><table><thead><tr><th>Nr</th><th>Väg</th><th>Längd</th><th>Olyckor</th><th>Per km och år</th><th class="v-text">Vanligaste djuren</th></tr></thead><tbody>${rader}</tbody></table></div>
`;
    }
  }

  // When: the grid, or the months and the hours each on their own, or nothing.
  let nar = "";
  if (t.antal >= FA) {
    const perTimme = Array.from({ length: 24 }, (_, h) => summa(t.rutnat.map((r) => r[h])));
    const toppManad = t.per_manad.indexOf(Math.max(...t.per_manad));
    const toppTimme = t.rutnat[toppManad].indexOf(Math.max(...t.rutnat[toppManad]));
    nar = `<h2>När sker olyckorna?</h2>
<p>Viltolyckor sker oftast i gryningen och skymningen, som flyttar sig över året. `;
    if (t.antal >= RUTNAT_MIN) {
      nar += `I kommunen sker flest i ${MANADER[toppManad]}, och då är det vanligast ${kl(toppTimme)}.</p>
${rutnat(t, ar, { m: toppManad, h: toppTimme })}
`;
    } else {
      const flestTimme = perTimme.indexOf(Math.max(...perTimme));
      nar += `I kommunen sker flest i ${MANADER[toppManad]}, och över hela året är det vanligast ${kl(flestTimme)}.</p>
<div class="figur"><div class="rulla">${staplar({ klass: "staplar", aria: `Olyckor per månad, ${ar}. Flest i ${MANADER[toppManad]}.`, varden: t.per_manad,
        etiketter: MANADER.map((m) => m.slice(0, 3)), tips: t.per_manad.map((v, m) => `${stor(MANADER[m])}: ${olyckor(v)} ${ar}`), visaVarden: true })}</div>
<p class="figtext">Olyckor per månad, ${ar}.</p></div>
<div class="figur"><div class="rulla">${staplar({ klass: "staplar", aria: `Olyckor per timme på dygnet, ${ar}. Flest ${kl(flestTimme)}.`, varden: perTimme,
        etiketter: perTimme.map((_, h) => String(h).padStart(2, "0")), tips: perTimme.map((v, h) => `${stor(kl(h))}: ${olyckor(v)} ${ar}`), visaVarden: false })}</div>
<p class="figtext">Olyckor per timme på dygnet, ${ar}. Klockslaget är det som står i anmälan.</p></div>
`;
    }
  }

  // Which animals.
  const storst = Math.max(...arter.map((a) => t.per_art[a]));
  const djur = `<h2>Vilka djur gäller det?</h2>
<div class="figur djur">${arter.map((a) => `<div class="rad" data-tip="${stor(a)}: ${olyckor(t.per_art[a])} ${ar}"><span>${stor(a)}</span><i style="width:${((100 * t.per_art[a]) / storst).toFixed(1)}%"></i><b>${tal(t.per_art[a])}</b><em>${andelText(t.per_art[a])}</em></div>`).join("")}
<p class="figtext">Anmälda olyckor på väg ${ar}. En olycka räknas en gång, efter det första av de fem djurslagen i anmälan.</p></div>
`;

  // Year by year: full years only. The year the data end in is not a full year and would look like a fall.
  const aren = Object.keys(t.per_ar).map(Number).filter((a) => a <= ft).sort((a, b) => a - b);
  const forsta = Math.min(fa, ...aren), allaAr = Array.from({ length: ft - forsta + 1 }, (_, i) => forsta + i), perAr = allaAr.map((a) => t.per_ar[a] ?? 0);
  const arFor = `<h2>År för år</h2>
<div class="figur"><div class="rulla">${staplar({ klass: "staplar", aria: `Anmälda viltolyckor på väg per år, ${forsta}–${ft}: från ${tal(perAr[0])} till ${tal(perAr[perAr.length - 1])}.`,
    varden: perAr, etiketter: allaAr.map(String), tips: allaAr.map((a, i) => `${a}: ${olyckor(perAr[i])}`), visaVarden: allaAr.length <= 14 })}</div>
<p class="figtext">Anmälda viltolyckor på väg per år i kommunen. Uppgifterna börjar ${forsta}.</p><details><summary>Visa talen som tabell</summary><div class="tabell"><table><thead><tr><th>År</th><th>Olyckor</th></tr></thead><tbody>${allaAr.map((a, i) => `<tr><td>${a}</td><td>${tal(perAr[i])}</td></tr>`).join("")}</tbody></table></div></details></div>
`;

  // The numbers behind the figures, as a file: exactly what the page shows.
  const kallaVilt = "Uppgifterna om olyckorna har hämtats från Nationella viltolycksrådet, www.viltolycka.se";
  const csv = [`Viltolyckor i ${kommun.n}`, kallaVilt, `Till och med ${o.aggregat.sista_datum}`, ...(kartan ? [`Sträckorna: Trafikverkets viltolyckskartor ${period} (CC0)`] : []), "",
    "Olyckor per år", "År;Olyckor", ...allaAr.map((a, i) => `${a};${perAr[i]}`), "",
    `Olyckor per djur ${ar}`, "Djur;Olyckor", ...arter.map((a) => `${a};${t.per_art[a]}`)];
  if (t.antal >= RUTNAT_MIN) csv.push("", `Olyckor per månad och timme ${ar}`, `Månad;${Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")).join(";")}`, ...t.rutnat.map((r, m) => `${MANADER[m]};${r.join(";")}`));
  else if (t.antal >= FA) csv.push("", `Olyckor per månad ${ar}`, "Månad;Olyckor", ...t.per_manad.map((v, m) => `${MANADER[m]};${v}`),
    "", `Olyckor per timme på dygnet ${ar}`, "Timme;Olyckor", ...Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")};${summa(t.rutnat.map((r) => r[h]))}`));
  if (kartan && topp.length) csv.push("", `Sträckorna med flest olyckor ${period} (Trafikverket)`, "Nr;Väg;Längd km;Olyckor;Olyckor per km och år",
    ...topp.map((h, i) => `${i + 1};${h.vag};${dec(h.langd / 1000)};${h.n};${dec(h.frek, 2)}`));
  const hamta = `<h2>Ladda ned</h2>
<p>Sidan går att skriva ut eller spara som pdf, och talen bakom diagrammen går att hämta som en fil för kalkylprogram.</p>
<div class="hamta"><button type="button" onclick="window.print()">Skriv ut eller spara som pdf</button>
<a class="tva" download="viltolyckor-${slug}-${fa}-${ft}.csv" href="data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + csv.join("\r\n") + "\r\n")}">Hämta talen (csv)</a></div>
`;

  // How it was counted. Reports can take up to two months to arrive: until then the end of the window is not complete.
  const ofullstandigt = o.aggregat.sista_datum < `${ft + 1}-03-01`;
  const metod = `<h2>Så har vi räknat</h2>
<ul class="metod">
<li>Med viltolyckor menas här olyckor på väg med rådjur, vildsvin, dovhjort, älg och kronhjort. Andra djur och olyckor på järnväg är inte med.</li>
<li>En olycka räknas en gång, även när flera djur var inblandade.</li>
<li>Kommunen är den som olycksplatsen ligger i. Kommunernas gränser är förenklade här, så en olycka nära en gräns kan vara räknad till grannkommunen.</li>
${kartan ? `<li>Kartan och sträckorna gäller bara statliga vägar, och åren ${period}. Vägar kortare än ${KORT_M} meter färgas inte.</li>\n` : ""}<li>Antalet olyckor säger var och när de har skett. Det säger inte hur stor risken är för den som kör, eftersom trafikmängden inte är inräknad.</li>
<li>Uppgifterna är hämtade till och med ${datumText(o.aggregat.sista_datum)}.${ofullstandigt ? ` En anmälan kan komma in upp till två månader efter olyckan, så talen för slutet av ${ft} kan öka.` : ""}</li>
</ul>
<p>${kallaVilt.replace("www.viltolycka.se", '<a href="https://www.viltolycka.se">www.viltolycka.se</a>')}.${kartan ? `
Sträckorna och kartan kommer från Trafikverkets viltolyckskartor ${period} (öppna data, CC0).` : ""}</p>
`;

  const innehall = `<p class="etikett">Viltolyckor · kommun i ${lsEsc(lan?.namn ?? "Sverige")}</p>
<h1>Viltolyckor i ${namn}</h1>
<p class="svar">${svar}</p>

${var_}${nar}${djur}${arFor}${hamta}${metod}${VS_SKRIPT}`;
  const delar = [...(kartan ? ["var de har skett"] : []), "vilka djur det gäller", ...(nar ? ["när på året och dygnet de sker"] : [])];
  return lsSkal({
    titel: `Viltolyckor i ${kommun.n} | Halkvakt`,
    beskrivning: `${t.antal === 1 ? "En viltolycka" : `${tal(t.antal)} viltolyckor`} på väg anmäldes i kommunen ${kommun.n} ${ar}. Se ${rada(delar)}.`,
    adress: `${SIDBAS}/vilt/${slug}/`, rot: "../../", innehall, ct: "vilt", extra: `<style>${VS_STIL}</style>`, grund: VILT_GRUND(period, Boolean(kartan)),
    kallor: `Halkvakt är ett stöd, inte en garanti. ${kallaVilt}.${kartan ? ` Sträckorna: Trafikverkets viltolyckskartor ${period} (CC0).` : ""} Fristående från myndigheterna.`,
    ladda: { rubrik: "Djur på vägen i appen", text: "Halkvakt varnar med rösten för halka, och för djur som Trafikverket just har rapporterat på vägen. Gratis för iPhone och Android." },
  });
}

/** Every municipality's page, by its path under the site's root. `utan` lists the codes of the municipalities with no accident
 *  in the window: they get no page. Throws when the files do not fit each other or a municipality's counts do not add up. */
export function byggViltsidor(d: { aggregat: Aggregat; strackor: Strackfil; kommuner: Kommun[] }): { sidor: Record<string, string>; utan: string[] } {
  if (d.aggregat.schema !== 1 || d.strackor.schema !== 1) throw new Error("okänt schema i aggregatet eller sträckfilen");
  const adresser = viltAdresser(d.kommuner), perKod = new Map(d.kommuner.map((k) => [k.k, k]));
  const grupp = <T extends { k: string }>(l: T[]) => {
    const m = new Map<string, T[]>();
    for (const x of l) { const lista = m.get(x.k); if (lista) lista.push(x); else m.set(x.k, [x]); }
    return m;
  };
  const lankar = grupp(d.strackor.lankar), hotspots = grupp(d.strackor.hotspots);
  const sidor: Record<string, string> = {}, utan: string[] = [];
  for (const t of d.aggregat.kommuner) {
    const kommun = perKod.get(t.k);
    if (!kommun) throw new Error(`aggregatet har kommunen ${t.k}, som inte finns i kommunfilen`);
    stam(t, d.aggregat.fonster);
    if (!t.antal) { utan.push(t.k); continue; }
    const slug = adresser.get(t.k)!;
    sidor[`vilt/${slug}/index.html`] = kommunsida({ kommun, t, lankar: lankar.get(t.k) ?? [], hotspots: hotspots.get(t.k) ?? [], slug, aggregat: d.aggregat, period: d.strackor.period });
  }
  return { sidor, utan };
}
