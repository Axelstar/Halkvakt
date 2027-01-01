// The wildlife pages on the website (kort #687; DECISIONS #1093, #1094; utredningens avsnitt 19): the page for the whole
// country (/vilt/), the page on what to do after hitting an animal (/vilt/olycka/) and one page per municipality, all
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
import { LAN, ORTER, SIDBAS, VILT_ORT, lsEsc, lsSkal, ortAdress, ortSlug } from "./lanssidor.ts";
import { ARTER, innanfor, type Aggregat, type Kommun, type Tal } from "./vilt-aggregat.ts";
import { TRAPPA, mitt, type Hotspot, type Lank, type P, type Strackfil } from "./vilt-strackor.ts";
import { vagForst, vagText } from "../supabase/functions/_shared/vagnamn.ts";
import { IDAG_SKRIPT } from "./vilt-idag.ts";
import { RUTA, VECKA_MAX_DYGN } from "./vilt-vecka.ts";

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
/** The steps of the country's map: accidents per municipality in the window. */
export const RIKSTRAPPA = [500, 1_000, 2_000, 3_000];
/** The nearest municipalities a municipality's page links to. */
export const GRANNAR = 12;

const MANADER = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
const ORD = ["", "en", "två", "tre", "fyra", "fem", "sex", "sju", "åtta", "nio", "tio", "elva", "tolv"];
const tal = (x: number) => x.toLocaleString("sv-SE");
const dec = (x: number, d = 1) => x.toFixed(d).replace(".", ",");
const stor = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const summa = (l: number[]) => l.reduce((s, x) => s + x, 0);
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

const andelAv = (del: number, hel: number) => Math.round((100 * del) / hel);
/** "76 % gällde rådjur", and never 100 % of something that is not all of it. */
const gallde = (del: number, hel: number, art: string) =>
  del === hel ? `Alla gällde ${art}` : andelAv(del, hel) >= 100 ? `Nästan alla gällde ${art}` : `${andelAv(del, hel)} % gällde ${art}`;
/** A share in the list of animals. */
const andelText = (del: number, hel: number) =>
  del === 0 ? "0 %" : del === hel ? "100 %" : andelAv(del, hel) < 1 ? "under 1 %" : andelAv(del, hel) >= 100 ? "över 99 %" : `${andelAv(del, hel)} %`;
const arterEfterAntal = (t: Tal) => [...ARTER].sort((a, b) => t.per_art[b] - t.per_art[a] || ARTER.indexOf(a) - ARTER.indexOf(b));

/** "1 december 2026" of "2026-12-01". */
const datumText = (d: string) => `${Number(d.slice(8, 10))} ${MANADER[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

/** The counts of one municipality must agree with each other before a page is written from them: a file that does not add up
 *  stops the build, and the pages from last time stay. */
function stam(t: Tal, vad: string, fonster: [number, number]): void {
  const hel = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
  const iFonstret = Object.entries(t.per_ar).filter(([ar]) => Number(ar) >= fonster[0] && Number(ar) <= fonster[1]).map(([, v]) => v);
  const ok = hel(t.antal) && t.per_manad.length === 12 && t.rutnat.length === 12 && t.rutnat.every((r) => r.length === 24 && r.every(hel)) &&
    Object.values(t.per_ar).every(hel) && ARTER.every((a) => hel(t.per_art[a])) && t.per_manad.every(hel) &&
    summa(t.per_manad) === t.antal && summa(ARTER.map((a) => t.per_art[a])) === t.antal && summa(iFonstret) === t.antal &&
    t.rutnat.every((r, m) => summa(r) === t.per_manad[m]);
  if (!ok) throw new Error(`${vad}: talen i aggregatet går inte ihop`);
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

/** The points a line needs to look the same on the map (Douglas–Peucker, within 0.4 of the map's 760 units). The whole site is
 *  uploaded again every few minutes, and the maps were two thirds of the pages. */
export function glesa(p: P[], tol = 0.4): P[] {
  if (p.length < 3) return p;
  const a = p[0], b = p[p.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  let max = 0, ix = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const u = l2 ? Math.max(0, Math.min(1, ((p[i][0] - a[0]) * dx + (p[i][1] - a[1]) * dy) / l2)) : 0;
    const v = Math.hypot(p[i][0] - a[0] - u * dx, p[i][1] - a[1] - u * dy);
    if (v > max) { max = v; ix = i; }
  }
  return max <= tol ? [a, b] : [...glesa(p.slice(0, ix + 1), tol), ...glesa(p.slice(ix), tol).slice(1)];
}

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
  const d = (delar: number[][][], slut = "") => delar.map((del) => "M" + glesa(del.map(p)).map((q) => q.map((v) => v.toFixed(1)).join(" ")).join("L") + slut).join("");

  let s = `<path class="kommun" fill-rule="evenodd" d="${d(kommun.p, "Z")}"/>`;
  for (let steg = 0; steg <= TRAPPA.length; steg++) {
    const delar = lankar.filter((l) => kartsteg(l) === steg).flatMap((l) => l.g);
    if (delar.length) s += `<path class="v v${steg}" d="${d(delar)}"/>`;
  }
  topp.forEach((h, i) => { s += `<path class="hs" data-nr="${i + 1}" d="${d(h.g)}"/>`; });
  // The week layer (publish/vilt-vecka.ts): empty here, drawn in the browser from /data/vilt-vecka.json, under the towns and numbers.
  s += `<g class="vecka"></g>`;
  for (const o of ORTER) {
    // The towns that are not a municipality (`kommun`, DECISIONS #1207) are left out: the map is the same as before they got a page.
    if (o.kommun || !innanfor(kommun.p, o.lon, o.lat)) continue;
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
  // The projection as four numbers, x = a·lon + b and y = c·lat + d, so that the week layer lands where p() would put it.
  const proj = [kx * skala, ox + (kant - x0 * kx) * skala, -ky * skala, (y1 * ky + kant) * skala].map((v) => v.toFixed(6)).join(" ");
  return `<div class="figur"><div class="rulla"><svg class="karta" viewBox="0 0 ${B} ${H}" data-k="${kommun.k}" data-proj="${proj}" role="img" aria-label="Karta över det statliga vägnätet i kommunen ${lsEsc(kommun.n)}. Vägarna är färgade efter antalet olyckor med klövvilt per kilometer och år ${period}.">${s}</svg></div>
<ul class="forklaring" aria-label="Olyckor per kilometer och år">${forklaring}<li class="vecka-forkl" hidden><i></i>ruta på ungefär 1 km med viltolycka den senaste veckan</li></ul>
<p class="figtext">Källa: Trafikverkets viltolyckskartor ${period}. Kommunens gräns är förenklad.<span class="vecka-kalla" hidden> Veckans olyckor: Nationella viltolycksrådet.</span></p></div>`;
}

/** The country's map: every municipality in one of five steps after its number of accidents, and a way to its page. */
function rikskarta(o: { aggregat: Aggregat; adresser: Map<string, string>; kommuner: Kommun[] }, ar: string): string {
  const antal = new Map(o.aggregat.kommuner.map((k) => [k.k, k.antal])), alla = o.kommuner.flatMap((k) => k.p.flat());
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of alla) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  // Mercator, so that the north is not drawn too wide: one degree is one unit, times the scale.
  const my = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
  const B = 430, skala = (B - 8) / (x1 - x0), H = Math.ceil((my(y1) - my(y0)) * skala + 8);
  const p = ([lon, lat]: number[]): P => [4 + (lon - x0) * skala, 4 + (my(y1) - my(lat)) * skala];
  const ytor = o.kommuner.map((k) => {
    const n = antal.get(k.k) ?? 0, steg = RIKSTRAPPA.filter((t) => n >= t).length;
    const yta = `<path class="k${steg}" fill-rule="evenodd" d="${k.p.map((del) => "M" + glesa(del.map(p), 0.7).map((q) => q.map((v) => v.toFixed(1)).join(" ")).join("L") + "Z").join("")}"/>`;
    return n ? `<a href="${o.adresser.get(k.k)}/" tabindex="-1" data-tip="${lsEsc(k.n)}: ${olyckor(n)} ${ar}">${yta}</a>` : yta;
  }).join("");
  const forklaring = [`under ${tal(RIKSTRAPPA[0])}`, ...RIKSTRAPPA.slice(1).map((t, i) => `${tal(RIKSTRAPPA[i])}–${tal(t - 1)}`), `${tal(RIKSTRAPPA[RIKSTRAPPA.length - 1])} eller fler`]
    .map((text, i) => `<li><i class="f" style="background:var(--${i ? `s${i}` : "v0"})"></i>${text}</li>`).join("");
  return `<h2>Karta över viltolyckor i Sverige</h2>
<p>Ju ljusare en kommun är, desto fler viltolyckor har anmälts där ${ar}. Välj en kommun på kartan för att se vägarna och sträckorna där olyckorna har skett.</p>
<div class="figur"><svg class="rikskarta" viewBox="0 0 ${B} ${H}" role="img" aria-label="Karta över Sveriges kommuner, färgade efter antalet anmälda viltolyckor på väg ${ar}.">${ytor}</svg>
<ul class="forklaring" aria-label="Olyckor per kommun ${ar}">${forklaring}</ul>
<p class="figtext">Antal olyckor, inte risk: en stor kommun med mycket trafik får fler. Kommunernas gränser är förenklade.</p></div>
`;
}

/** The way down to a page, for search engines: the country's page and then the page itself. */
export const brodsmulor = (namn: string, adress: string) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: [{ n: "Viltolyckor", u: `${SIDBAS}/vilt/` }, { n: namn, u: adress }].map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.n, item: x.u })) }).replace(/</g, "\\u003c")}</script>`;

/** "i Norrtälje", but "på Gotland": the municipalities that are islands in everyday speech. */
export const iKommun = (n: string) => `${["Gotland", "Lidingö", "Orust", "Tjörn"].includes(n) ? "på" : "i"} ${n}`;

/** A municipality's title and description in the search results. */
export const kommunHuvud = (n: string, antal: number, ar: string, medKarta: boolean) => ({
  titel: `Viltolyckor ${iKommun(n)}: ${medKarta ? "karta, vägar och tider" : "tider och djur"} | Halkvakt`,
  beskrivning: `${antal === 1 ? "En viltolycka" : `${tal(antal)} viltolyckor`} på väg anmäldes ${iKommun(n)} ${ar}. Se ${medKarta ? "kartan, sträckorna med flest olyckor, " : ""}dagens timmar och vilka djur det gäller.`,
});

/** The answer under a municipality's heading: how many over the years and in the last full one, which animal and when. The place is
 *  named, so that the sentence can be quoted as it stands. */
export function kommunSvar(n: string, t: Pick<Tal, "antal" | "per_art">, host: number, sista: [number, number], fa: number, ft: number): string {
  const varv = takt(t.antal, ft - fa + 1), art = [...ARTER].sort((a, b) => t.per_art[b] - t.per_art[a] || ARTER.indexOf(a) - ARTER.indexOf(b))[0];
  let svar = `${stor(iKommun(lsEsc(n)))} anmäldes ${t.antal === 1 ? "en viltolycka" : `${tal(t.antal)} viltolyckor`} på väg åren ${fa}–${ft}${varv ? `, ${varv}` : ""}.`;
  if (t.antal >= FA) svar += `\n${gallde(t.per_art[art], t.antal, art)}, och ${andelAv(host, t.antal)} % skedde i oktober–december. ${ft} anmäldes ${tal(sista[1])}, ${
    sista[1] === sista[0] ? "lika många som" : sista[1] > sista[0] ? "fler än" : "färre än"} året före${sista[1] === sista[0] ? "" : ` (${tal(sista[0])})`}.`;
  return svar;
}

/** The stretches in words, for the reader and for a search on a road: the one with most accidents, and the roads after it. */
export function strackText(topp: { vag: string; langd: string; n: string }[]): string {
  if (!topp.length) return "";
  const andra = [...new Set(topp.slice(1).map((h) => h.vag))].filter((v) => v !== topp[0].vag && v !== "Utan nummer").slice(0, 3).map((v) => v.replace(/^Väg /, "väg "));
  const forst = topp[0].vag === "Utan nummer" ? "en väg utan nummer" : topp[0].vag.replace(/^Väg /, "väg ");
  return `Flest olyckor har skett på en sträcka av ${forst}: ${topp[0].n === "1" ? "1 olycka" : `${topp[0].n} olyckor`} på ${topp[0].langd}.${andra.length
    ? ` Därefter kommer ${andra.length < 2 ? andra[0] : `${andra.slice(0, -1).join(", ")} och ${andra[andra.length - 1]}`}.` : ""}`;
}

/** The words around the map and the stretches. */
export const kartText = (period: string, antal: number) => `<p>Ju ljusare och bredare väg, desto fler olyckor med rådjur, vildsvin, älg och hjort per kilometer åren ${period}. Kartan visar de statliga vägarna.${
  antal > 1 ? ` Siffrorna 1–${antal} är sträckorna med flest olyckor.` : antal ? " Siffran 1 är sträckan med flest olyckor." : ""}</p>`;
export const KARTA_RISK = "<p>Många olyckor behöver inte betyda att vägen är farligare än andra. En väg med mycket trafik får fler olyckor, även om risken för varje bil är densamma.</p>";
export const strackNot = (period: string) => `<p>Sträckorna och antalen kommer från Trafikverkets viltolyckskartor ${period}. En del sträckor fortsätter in i grannkommunen, så de går inte att jämföra med kommunens antal. Peka på en rad så syns sträckan på kartan.</p>`;

/** The animals and the years in words: the three most common, and the first and the last full year. */
export function djurText(t: Pick<Tal, "antal" | "per_art">): string {
  const med = [...ARTER].sort((a, b) => t.per_art[b] - t.per_art[a] || ARTER.indexOf(a) - ARTER.indexOf(b)).filter((a) => t.per_art[a] > 0).slice(0, 3);
  if (t.antal < FA || med.length < 2) return "";
  return `<p>${stor(med[0])} är vanligast med ${olyckor(t.per_art[med[0]])}, följt av ${med[1]} med ${tal(t.per_art[med[1]])}${med[2] ? ` och ${med[2]} med ${tal(t.per_art[med[2]])}` : ""}.</p>\n`;
}
export function arText(plats: string, antal: number, allaAr: number[], perAr: number[]): string {
  const i = allaAr.length - 1;
  if (antal < FA || i < 1) return "";
  const flest = perAr.indexOf(Math.max(...perAr));
  return `<p>${allaAr[0]} anmäldes ${olyckor(perAr[0])} ${plats}, och ${allaAr[i]} var de ${tal(perAr[i])}.${flest > 0 && flest < i ? ` Flest var de ${allaAr[flest]}, ${tal(perAr[flest])}.` : ""}</p>\n`;
}

/** The headings of a municipality's page: the words people search for, with the place in them. */
export const kommunRubriker = (n: string) => ({
  karta: `Karta över viltolyckor ${iKommun(lsEsc(n))}`, strackor: `Vägsträckorna ${iKommun(lsEsc(n))} med flest viltolyckor`,
  nar: `När sker flest viltolyckor ${iKommun(lsEsc(n))}?`, djur: `Vilka djur gäller det ${iKommun(lsEsc(n))}?`, ar: `Viltolyckor ${iKommun(lsEsc(n))} år för år`,
});

/** The foot of a municipality's page: the nearest municipalities with a page, and the place's own page about the road conditions. */
export function kommunNav(kommun: Kommun, medSida: Kommun[], adresser: Map<string, string>): string {
  const kx = Math.cos((kommun.c[1] * Math.PI) / 180), langt = (k: Kommun) => Math.hypot((k.c[0] - kommun.c[0]) * kx, k.c[1] - kommun.c[1]);
  const nara = medSida.filter((k) => k.k !== kommun.k).sort((a, b) => langt(a) - langt(b) || a.k.localeCompare(b.k)).slice(0, GRANNAR);
  const slug = adresser.get(kommun.k)!, ort = ORTER.find((o) => ortAdress(o) === slug) ?? ORTER.find((o) => VILT_ORT[ortAdress(o)] === slug);
  return `<nav>${nara.length ? `<h2>Viltolyckor i kommuner nära ${lsEsc(kommun.n)}</h2><p>${nara.map((k) => `<a href="../${adresser.get(k.k)}/">${lsEsc(k.n)}</a>`).join(" · ")}</p>` : ""}${
    ort ? `<h2>Väglaget just nu</h2><p><a href="../../ort/${ortAdress(ort)}/">Halka och väglag i ${lsEsc(ort.namn)} idag</a></p>` : ""}</nav>
`;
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
svg.karta g.vecka rect{fill:#E8590C;fill-opacity:.85;stroke:#fff;stroke-width:1}svg.karta g.vecka rect.fler{fill-opacity:1}
.forklaring li.vecka-forkl i{width:10px;height:10px;background:#E8590C}.vecka-rad{font-weight:600;margin:12px 0 0}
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
.hamta a.tva{background:transparent;color:var(--text);border:1px solid var(--skilje)}.metod li{margin:6px 0}.steg{padding-left:22px}.steg li{margin:10px 0}
#vsok{font:500 16px var(--sans);color:var(--text);background:var(--panel);border:1px solid var(--skilje);border-radius:12px;padding:11px 14px;width:100%;max-width:360px}
#tip{position:fixed;z-index:50;pointer-events:none;background:#000;color:#fff;border:1px solid var(--skilje);border-radius:8px;padding:6px 10px;font:500 13px var(--sans);max-width:280px;display:none}
[data-tip]:focus-visible{outline:2px solid var(--gul);outline-offset:2px}
.idag{background:var(--panel);border:1px solid var(--gul);border-radius:18px;padding:20px 22px 16px;margin:18px 0 16px}
.dok .idag h2{font:600 clamp(22px,3.2vw,28px)/1.15 var(--sans);letter-spacing:-.02em;text-transform:none;color:var(--text);margin:0 0 6px}
.dok .idag-dag{font:500 12px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--gul);margin:0 0 6px}
.idag-rutor{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}.idag-rutor[hidden]{display:none}
.idag-ruta{background:var(--upp);border:1px solid var(--kant);border-radius:14px;padding:12px 14px;display:grid;gap:2px;align-content:start}
.idag-ruta span{font-size:14px;color:var(--text2)}.idag-ruta b{font:600 24px/1.25 var(--mono);color:var(--text);white-space:nowrap}
.idag-ruta em{font:600 12px var(--mono);font-style:normal;letter-spacing:.1em;text-transform:uppercase;color:var(--gul)}.idag-ruta.nu{border-color:var(--gul)}
.dok .idag p{font-size:16px;margin:0 0 10px}.dok .idag .idag-morker{color:var(--text)}.dok .idag .idag-not{font-size:14px;color:var(--dampad);margin:0}
.tim{display:flex;align-items:flex-end;gap:2px;height:84px;margin-top:4px}.tim i{flex:1;min-width:0;background:var(--s1);border-radius:3px 3px 0 0}.tim i.inne{background:var(--s4)}
.timaxel{display:flex;justify-content:space-between;font:500 11px var(--mono);color:var(--dampad);margin-top:4px}
.dok .idag .figtext,.dok #nu .figtext{font-size:13px;margin:6px 0 12px}.dok p.kalla{font-size:14px;color:var(--text2);margin-top:8px}
.rutan{background:var(--panel);border:1px solid var(--kant);border-radius:18px;padding:18px 22px;margin:18px 0 8px}
.rutan b{display:block;font-size:19px;color:var(--text);margin-bottom:4px}.dok .rutan p{margin:0}.dok .rutan p+p{margin-top:8px}.dok .rutan .figtext{font-size:13px}
.rutan .tal{font:600 19px var(--mono);color:var(--gul)}
.vikgrupp{margin-top:44px;border-bottom:1px solid var(--kant)}.dok details.vik{margin:0;font-size:inherit;color:inherit;border-top:1px solid var(--kant)}
details.vik>summary{list-style:none;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:18px 2px;cursor:pointer}
details.vik>summary::-webkit-details-marker{display:none}.dok details.vik>summary h2{margin:0}
details.vik>summary::after{content:"";width:9px;height:9px;border-right:2px solid var(--dampad);border-bottom:2px solid var(--dampad);transform:rotate(45deg);flex:none;margin:0 8px 4px 0}
details.vik[open]>summary::after{transform:rotate(225deg);margin-bottom:-4px}
details.vik>summary:focus-visible{outline:2px solid var(--gul);outline-offset:2px;border-radius:4px}details.vik>.vikin{padding:0 0 22px}
@media (max-width:560px){.djur .rad{grid-template-columns:76px 1fr 52px 74px}.idag{padding:18px 16px 14px}.idag-rutor{grid-template-columns:1fr}.rutan{padding:16px}
.idag-ruta b{font-size:clamp(18px,6.2vw,24px)}}
@media print{:root{--mark:#fff;--panel:#fff;--upp:#F4F4F1;--kant:#C9CDD0;--skilje:#C9CDD0;--text:#000;--text2:#222;--dampad:#555;
--gul:#6B4E00;--v0:#C2C8CC;--s1:#E3CF8E;--s2:#CDA43A;--s3:#9C7410;--s4:#5F4500;--h0:#F6F2E4;--h1:#7A5A00}
body{background:#fff}.idag{border-color:var(--kant)}.topp,.fot,.ladda,.hamta,.sidospalt,#djurnu,.kvalrad{display:none}.figur{break-inside:avoid}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;

// The country's page only: the map, this year's count and the way to a municipality.
const VS_STIL_RIKET = `.figur svg.rikskarta{max-width:430px;margin:0 auto}.rikskarta path{stroke:var(--mark);stroke-width:.7;stroke-linejoin:round}
.rikskarta .k0{fill:var(--v0)}.rikskarta .k1{fill:var(--s1)}.rikskarta .k2{fill:var(--s2)}.rikskarta .k3{fill:var(--s3)}.rikskarta .k4{fill:var(--s4)}
.rikskarta a:hover path{stroke:var(--text);stroke-width:2}.forklaring i.f{width:14px;height:14px}
.kvalrad{display:grid;grid-template-columns:repeat(2,minmax(0,360px));gap:12px 16px;margin:14px 0 12px}
.kval{display:grid;gap:6px;align-content:start}.kval label{font:500 12px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--dampad)}
.kval select,.kval #vsok{font:500 16px var(--sans);color:var(--text);background-color:var(--upp);border:1px solid var(--skilje);border-radius:12px;padding:12px 14px;width:100%;max-width:none;min-height:48px}
.kval select{appearance:none;-webkit-appearance:none;padding-right:40px;cursor:pointer;background-repeat:no-repeat;background-position:right 14px center;
background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%23FFC94A' stroke-width='1.6'/%3E%3C/svg%3E")}
.kval select:hover,.kval select:focus-visible,.kval #vsok:focus-visible{border-color:var(--gul);outline:none}
.dok .idag #vgaa{margin:4px 0 12px}.dok .idag details{margin:6px 0 0}
.dok .aret{margin:18px 0 6px}.dok .aret .idag-rutor{max-width:560px;margin:0 0 6px}.dok .aret p.figtext{font-size:13px;line-height:1.5;color:var(--dampad);margin:6px 2px 0}
@media (max-width:560px){.kvalrad{grid-template-columns:1fr}.dok .aret .idag-rutor{grid-template-columns:repeat(2,minmax(0,1fr))}}`;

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
 // A printout carries the folded parts too.
 addEventListener('beforeprint',function(){document.querySelectorAll('details.vik').forEach(function(d){d.open=true;});});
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

const KALLA_VILT = "Uppgifterna om olyckorna har hämtats från Nationella viltolycksrådet, www.viltolycka.se";
const KALLA_LANK = KALLA_VILT.replace("www.viltolycka.se", '<a href="https://www.viltolycka.se">www.viltolycka.se</a>');
const LADDA_VILT = { rubrik: "Hör varningen innan du är framme", text: "Halkvakt säger till med rösten när du närmar dig djur som Trafikverket har rapporterat på vägen, och när halka är rapporterad framför dig. Gratis för iPhone och Android." };
const M_VAD = "<li>Med viltolyckor menas här olyckor på väg med rådjur, vildsvin, dovhjort, älg och kronhjort. Andra djur och olyckor på järnväg är inte med.</li>";
const M_EN = "<li>En olycka räknas en gång, även när flera djur var inblandade.</li>";
const M_RISK = "<li>Antalet olyckor säger var och när de har skett. Det säger inte hur stor risken är för den som kör, eftersom trafikmängden inte är inräknad.</li>";
/** The municipality's page says how much higher the risk per car is in the dark, so its own line says how that was worked out. A fixed
 *  national figure: accidents 2021–2025 on state roads over Trafikverket's traffic on the same roads (NVDB Trafik, with its hourly
 *  curve), sun down against sun up. 6.9 over the year and 5.3 in December. Work it out again when the window of years moves. */
const MORKER = "Risken är hög så länge det är mörkt, också mitt i natten. Per bil är den ungefär sju gånger så hög som i dagsljus, räknat för hela landet.";
const M_MORKER = "<li>Antalet olyckor säger var och när de har skett, inte hur stor risken är för den som kör. Risken i mörker är räknad för sig, för hela landet: olyckorna 2021–2025 på statliga vägar, delade med Trafikverkets uppgifter om trafiken på samma vägar. Med mörker menas här att solen är nere. Då blir risken 6,9 gånger så hög som när solen är uppe, räknat över hela året. I december är skillnaden mindre, 5,3 gånger.</li>";
/** Reports can take up to two months to arrive: until then the end of the window is not complete. */
const mDatum = (a: Aggregat) => `<li>Uppgifterna är hämtade till och med ${datumText(a.sista_datum)}.${a.sista_datum < `${a.fonster[1] + 1}-03-01` ? ` En anmälan kan komma in upp till två månader efter olyckan, så talen för slutet av ${a.fonster[1]} kan öka.` : ""}</li>`;

/** The source where the numbers begin, and the day they reach (Bengt 21/12): the page's foot and "Så har vi räknat" say it too.
 *  A fresh week file moves the day forward (Bengt 22/12), so the line never stands weeks behind the week shown under it. */
const kallrad = (a: Aggregat) => `<p class="kalla">Källa: <a href="https://www.viltolycka.se">Nationella viltolycksrådet</a>, viltolycka.se. Uppgifterna når till och med <span class="kalla-till">${datumText(a.sista_datum)}</span>.</p>
`;

/** A part of the page folded under its own heading. `block` begins with its <h2>. */
function vik(rubrik: string, block: string): string {
  if (!block) return "";
  const inne = block.replace(/^<h2[^>]*>.*?<\/h2>\n?/, "");
  if (inne === block) throw new Error(`avsnittet ${rubrik} börjar inte med sin rubrik`);
  return `<details class="vik"><summary><h2>${rubrik}</h2></summary><div class="vikin">\n${inne.trim()}\n</div></details>\n`;
}

/** The hours of the day as bars under today's box and under the month; the script fills the bars. */
const timstaplar = (id: string, aria: string) => `<div id="${id}-fig" hidden><div class="tim" id="${id}-staplar" role="img" aria-label="${aria}"></div>
<div class="timaxel" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
<p class="figtext" id="${id}-figtext"></p></div>`;

/** "Flest viltolyckor i dag" (form B). Each month's row is the municipality's own from FA accidents in that month, and the
 *  county's under it: a share of thirty accidents is not a pattern, and the page says whose numbers it shows. */
function idagDel(kommun: Kommun, t: Tal, lan: { namn: string; rutnat: number[][] }, ar: string): string {
  const E = t.per_manad.map((n) => (n >= FA ? 1 : 0)), M = t.rutnat.map((rad, m) => (E[m] ? rad : lan.rutnat[m]));
  const D = { lat: +kommun.c[1].toFixed(3), lon: +kommun.c[0].toFixed(3), M, E, lan: lan.namn, ar };
  return `<section class="idag" aria-labelledby="idag-rubrik">
<p class="idag-dag" id="idag-dag"></p>
<h2 id="idag-rubrik">Då sker flest viltolyckor i dag</h2>
<div class="idag-rutor" id="idag-rutor" hidden>
<div class="idag-ruta" id="idag-morgon"><span>Runt soluppgången</span><b id="idag-m"></b><em hidden>Pågår nu</em></div>
<div class="idag-ruta" id="idag-kvall"><span>Efter solnedgången</span><b id="idag-k"></b><em hidden>Pågår nu</em></div>
</div>
<p id="idag-andel">Viltolyckor sker oftast runt soluppgången och de första timmarna efter solnedgången.</p>
<p class="idag-morker">${MORKER}</p>
${timstaplar("idag", `Olyckor per timme på dygnet den här månaden, ${ar}.`)}
<p class="idag-not">Tiderna följer solen, flyttar sig varje dag och är ungefärliga.</p>
</section>
<script>
window.HV_VILT=${JSON.stringify(D).replace(/</g, "\\u003c")};
${IDAG_SKRIPT}
</script>
`;
}

/** The week file (publish/vilt-vecka.ts), read in the browser: the same freshness rule for both pages, so a file the nightly flow
 *  failed to replace for days is not shown as the latest week. */
const VECKA_HAMTA = `var MAX=${VECKA_MAX_DYGN},M=${JSON.stringify(MANADER)};function farsk(d){var a=d?Date.now()-Date.parse(d.hamtad):NaN;return a<MAX*864e5&&a>-864e5;}
function vf(){return fetch('/data/vilt-vecka.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():null;});}
function dagen(d){var s=+d.till.slice(8,10)+' '+M[+d.till.slice(5,7)-1]+' '+d.till.slice(0,4);document.querySelectorAll('.aret-till,.kalla-till').forEach(function(e){e.textContent=s;});}`;

/** The municipality's week: its squares on the map and the line above it. Hidden until the file has been read. */
const VECKA_SKRIPT = `<script>(function(){var S=document.querySelector('svg.karta[data-proj]');if(!S||!window.fetch)return;${VECKA_HAMTA}
var R=${JSON.stringify(RUTA)};function d1(s,m){return +s.slice(8,10)+(m?' '+M[+s.slice(5,7)-1]:'');}
vf().then(function(d){if(!d||!d.vecka||!farsk(d))return;var p=S.getAttribute('data-proj').split(' ').map(Number),x=d.kommuner[S.getAttribute('data-k')]||{n:0,r:[]},h='';
x.r.forEach(function(q){var xa=p[0]*q[0]*R.lon+p[1],xb=p[0]*(q[0]+1)*R.lon+p[1],ya=p[2]*(q[1]+1)*R.lat+p[3],yb=p[2]*q[1]*R.lat+p[3];
h+='<rect'+(q[2]>1?' class="fler"':'')+' x="'+xa.toFixed(1)+'" y="'+ya.toFixed(1)+'" width="'+(xb-xa).toFixed(1)+'" height="'+(yb-ya).toFixed(1)+'"><title>'+(q[2]===1?'1 viltolycka':q[2]+' viltolyckor')+'</title></rect>';});
S.querySelector('g.vecka').innerHTML=h;var f=d.vecka.fran,t=d.vecka.till,per=d1(f,f.slice(5,7)!==t.slice(5,7))+'–'+d1(t,true),r=document.getElementById('vecka-rad');
r.textContent='Senaste veckan ('+per+'), hittills inrapporterade: '+(x.n?(x.n===1?'en viltolycka':x.n+' viltolyckor')+' i kommunen.':'ingen viltolycka i kommunen.');r.hidden=false;
document.querySelectorAll('.vecka-forkl,.vecka-kalla').forEach(function(e){e.hidden=!x.n;});dagen(d);}).catch(function(){});})();</script>
`;

/** The country's year tiles, from the week file when it is fresh: this year so far and the whole of last year. */
const ARET_SKRIPT = `<script>(function(){var T=document.querySelectorAll('.aret .idag-ruta');if(!window.fetch||T.length<2)return;${VECKA_HAMTA}
vf().then(function(d){if(!d||!d.per_ar||!farsk(d))return;var Y=Math.max.apply(null,Object.keys(d.per_ar).map(Number));
if(!(d.per_ar[Y]>0&&d.per_ar[Y-1]>0))return;function satt(e,s,v){e.querySelector('span').textContent=s;e.querySelector('b').textContent=v.toLocaleString('sv-SE');}
satt(T[0],(d.till.slice(5)==='12-31'?'Hela ':'Hittills ')+Y,d.per_ar[Y]);satt(T[1],'Hela '+(Y-1),d.per_ar[Y-1]);
dagen(d);}).catch(function(){});})();</script>
`;

/** Trafikverket's reports of animals on the road right now. The number comes from /data/djur.json, which the publishing writes
 *  every ten minutes. The box stays hidden when the file is missing, holds nothing or is more than an hour old, so the page
 *  never shows an old number as today's. */
const DJURNU = `<div class="rutan" id="djurnu" hidden><b>Djur på vägen just nu</b>
<p><span class="tal" id="djurnu-n"></span> <span id="djurnu-t"></span> i hela landet från Trafikverket om djur på eller vid vägen. Appen varnar med rösten när du närmar dig ett av dem.</p>
<p class="figtext" id="djurnu-nar"></p></div>
<script>(function(){if(!window.fetch)return;fetch('/data/djur.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():null;}).then(function(d){
var ms=d?Date.parse(d.tid):NaN,alder=Date.now()-ms;if(!d||!(d.antal>0)||!(alder<36e5&&alder>-3e5))return;function el(id){return document.getElementById(id);}
el('djurnu-n').textContent=d.antal.toLocaleString('sv-SE');el('djurnu-t').textContent=d.antal===1?'rapport':'rapporter';
el('djurnu-nar').textContent='Läst kl. '+new Date(ms).toLocaleTimeString('sv-SE',{timeZone:'Europe/Stockholm',hour:'2-digit',minute:'2-digit'}).replace(':','.')+'.';
el('djurnu').hidden=false;}).catch(function(){});})();</script>
`;

/** When: the grid from RUTNAT_MIN accidents, the months and the hours each on their own from FA, and nothing under it.
 *  `har` is "I kommunen" or "I landet". */
function narDel(t: Tal, ar: string, har: string): string {
  if (t.antal < FA) return "";
  const perTimme = Array.from({ length: 24 }, (_, h) => summa(t.rutnat.map((r) => r[h])));
  const toppManad = t.per_manad.indexOf(Math.max(...t.per_manad));
  const toppTimme = t.rutnat[toppManad].indexOf(Math.max(...t.rutnat[toppManad]));
  const inledning = `<h2>När sker olyckorna?</h2>
<p>Viltolyckor sker oftast i gryningen och skymningen, som flyttar sig över året. `;
  if (t.antal >= RUTNAT_MIN) return `${inledning}${har} sker flest i ${MANADER[toppManad]}, och då är det vanligast ${kl(toppTimme)}.</p>
${rutnat(t, ar, { m: toppManad, h: toppTimme })}
`;
  const flestTimme = perTimme.indexOf(Math.max(...perTimme));
  return `${inledning}${har} sker flest i ${MANADER[toppManad]}, och över hela året är det vanligast ${kl(flestTimme)}.</p>
<div class="figur"><div class="rulla">${staplar({ klass: "staplar", aria: `Olyckor per månad, ${ar}. Flest i ${MANADER[toppManad]}.`, varden: t.per_manad,
    etiketter: MANADER.map((m) => m.slice(0, 3)), tips: t.per_manad.map((v, m) => `${stor(MANADER[m])}: ${olyckor(v)} ${ar}`), visaVarden: true })}</div>
<p class="figtext">Olyckor per månad, ${ar}.</p></div>
<div class="figur"><div class="rulla">${staplar({ klass: "staplar", aria: `Olyckor per timme på dygnet, ${ar}. Flest ${kl(flestTimme)}.`, varden: perTimme,
    etiketter: perTimme.map((_, h) => String(h).padStart(2, "0")), tips: perTimme.map((v, h) => `${stor(kl(h))}: ${olyckor(v)} ${ar}`), visaVarden: false })}</div>
<p class="figtext">Olyckor per timme på dygnet, ${ar}. Klockslaget är det som står i anmälan.</p></div>
`;
}

/** Which animals, most first. */
function djurDel(t: Tal, ar: string): string {
  const arter = arterEfterAntal(t), storst = Math.max(...arter.map((a) => t.per_art[a]));
  return `<h2>Vilka djur gäller det?</h2>
<div class="figur djur">${arter.map((a) => `<div class="rad" data-tip="${stor(a)}: ${olyckor(t.per_art[a])} ${ar}"><span>${stor(a)}</span><i style="width:${((100 * t.per_art[a]) / storst).toFixed(1)}%"></i><b>${tal(t.per_art[a])}</b><em>${andelText(t.per_art[a], t.antal)}</em></div>`).join("")}
<p class="figtext">Anmälda olyckor på väg ${ar}. En olycka räknas en gång, efter det första av de fem djurslagen i anmälan.</p></div>
`;
}

/** The full years in the data, up to the end of the window: the year the data end in is not a full year and would look like a fall. */
function arsrad(t: Tal, fa: number, ft: number): { forsta: number; allaAr: number[]; perAr: number[] } {
  const aren = Object.keys(t.per_ar).map(Number).filter((a) => a <= ft);
  const forsta = Math.min(fa, ...aren), allaAr = Array.from({ length: ft - forsta + 1 }, (_, i) => forsta + i);
  return { forsta, allaAr, perAr: allaAr.map((a) => t.per_ar[a] ?? 0) };
}

/** Year by year. `plats` is "i kommunen" or "i Sverige". */
function arDel(t: Tal, fa: number, ft: number, plats: string): string {
  const { forsta, allaAr, perAr } = arsrad(t, fa, ft);
  return `<h2>År för år</h2>
<div class="figur"><div class="rulla">${staplar({ klass: "staplar", aria: `Anmälda viltolyckor på väg per år, ${forsta}–${ft}: från ${tal(perAr[0])} till ${tal(perAr[perAr.length - 1])}.`,
    varden: perAr, etiketter: allaAr.map(String), tips: allaAr.map((a, i) => `${a}: ${olyckor(perAr[i])}`), visaVarden: allaAr.length <= 14 })}</div>
<p class="figtext">Anmälda viltolyckor på väg per år ${plats}. Uppgifterna börjar ${forsta}.</p><details><summary>Visa talen som tabell</summary><div class="tabell"><table><thead><tr><th>År</th><th>Olyckor</th></tr></thead><tbody>${allaAr.map((a, i) => `<tr><td>${a}</td><td>${tal(perAr[i])}</td></tr>`).join("")}</tbody></table></div></details></div>
`;
}

/** How to drive where there are animals: Trafikverket's advice of 17 September 2026 in our own words. `lang` is the country's page,
 *  which says it in full; a municipality's page has it in two sentences. */
const UNDVIK_KALLA = "https://via.tt.se/pressmeddelande/4555087/trafikverket-varnar-for-vilt-pa-vagarna?lang=sv";
const UNDVIK = `<h2>Så undviker du en viltolycka</h2>
<ul class="metod">
<li><b>Kör saktare där det finns vilt,</b> särskilt i gryning och skymning. Lägre fart ger dig tid att reagera.</li>
<li><b>Håll koll på vägkanten,</b> mest vid skog, öppna fält och viltstängsel.</li>
<li><b>Räkna med fler djur.</b> Vilt rör sig ofta i grupp, så det kan komma fler efter det du ser.</li>
<li><b>Bromsa hårt hellre än att väja</b> för ett stort djur. Den som väjer kan köra av vägen eller möta trafik.</li>
<li><b>Håll avstånd</b> till bilen framför, så att du hinner stanna om den bromsar.</li>
</ul>
<p>Källa: <a href="${UNDVIK_KALLA}">Trafikverkets råd</a>, september 2026.</p>
`;
export const UNDVIK_KORT = `<div class="rutan"><b>Så undviker du en viltolycka</b>
<p>Sänk farten i gryning och skymning och håll koll på vägkanten. Ser du ett djur: bromsa, och räkna med att det kommer fler.</p>
<p><a href="../#undvik">Fler råd från Trafikverket</a></p></div>
`;

/** The advice in two lines, on every page with numbers. `till` is the path to the page that says it in full. */
const radKort = (till: string) => `<div class="rutan"><b>Om du kör på ett djur</b>
<p>Varna andra trafikanter, ring 112 och märk ut platsen. Det gäller även om djuret har sprungit därifrån.</p>
<p><a href="${till}">Så gör du vid en viltolycka, steg för steg</a></p></div>
`;

/** The page of one municipality. t is its counts, lankar and hotspots Trafikverket's rows placed in it. */
function kommunsida(o: { kommun: Kommun; t: Tal; lanet: number[][]; lankar: Lank[]; hotspots: Hotspot[]; slug: string; aggregat: Aggregat; period: [number, number]; nav: string }): string {
  const { kommun, t, slug } = o, [fa, ft] = o.aggregat.fonster, ar = `${fa}–${ft}`, period = `${o.period[0]}–${o.period[1]}`;
  const namn = lsEsc(kommun.n), lan = lanAv(kommun.k), antalAr = ft - fa + 1;
  const topp = toppen(o.hotspots), kartan = karta(kommun, o.lankar, topp, period);
  const arter = arterEfterAntal(t);

  // How many, first on the page.
  const R = kommunRubriker(kommun.n), svar = kommunSvar(kommun.n, t, summa(t.per_manad.slice(9)), [t.per_ar[ft - 1] ?? 0, t.per_ar[ft] ?? 0], fa, ft);

  // Where.
  let var_ = "";
  if (kartan) {
    var_ = `<h2>${R.karta}</h2>
${kartText(period, topp.length)}
<p class="vecka-rad" id="vecka-rad" hidden></p>
${kartan}${VECKA_SKRIPT}
${KARTA_RISK}
`;
    if (topp.length) {
      const rader = topp.map((h, i) => {
        const djur = Object.entries(h.arter).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([art, v]) => `${lsEsc(art)} ${tal(v)}`).join(", ");
        return `<tr data-nr="${i + 1}" tabindex="0"><td><span class="nrtag">${i + 1}</span></td><td>${lsEsc(vagForst(h.vag) ?? "Utan nummer")}</td><td>${dec(h.langd / 1000)} km</td><td>${tal(h.n)}</td><td>${dec(h.frek)}</td><td class="v-text">${djur}</td></tr>`;
      }).join("");
      var_ += `
<h2>${R.strackor}</h2>
<p>${strackText(topp.map((h) => ({ vag: lsEsc(vagForst(h.vag) ?? "Utan nummer"), langd: `${dec(h.langd / 1000)} km`, n: tal(h.n) })))}</p>
${strackNot(period)}
<div class="tabell"><table><thead><tr><th>Nr</th><th>Väg</th><th>Längd</th><th>Olyckor</th><th>Per km och år</th><th class="v-text">Vanligaste djuren</th></tr></thead><tbody>${rader}</tbody></table></div>
`;
    }
  }

  const nar = narDel(t, ar, stor(iKommun(namn))), { allaAr, perAr } = arsrad(t, fa, ft);

  // The numbers behind the figures, as a file: exactly what the page shows.
  const csv = [`Viltolyckor i ${kommun.n}`, KALLA_VILT, `Till och med ${o.aggregat.sista_datum}`, ...(kartan ? [`Sträckorna: Trafikverkets viltolyckskartor ${period} (CC0)`] : []), "",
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

  const metod = `<h2>Så har vi räknat</h2>
<ul class="metod">
${M_VAD}
${M_EN}
<li>Kommunen är den som olycksplatsen ligger i. Kommunernas gränser är förenklade här, så en olycka nära en gräns kan vara räknad till grannkommunen.</li>
${kartan ? `<li>Kartan och sträckorna gäller bara statliga vägar, och åren ${period}. Vägar kortare än ${KORT_M} meter färgas inte.</li>\n` : ""}${M_MORKER}
${mDatum(o.aggregat)}
</ul>
<p>${KALLA_LANK}.${kartan ? `
Sträckorna och kartan kommer från Trafikverkets viltolyckskartor ${period} (öppna data, CC0).` : ""}</p>
`;

  const innehall = `<p class="etikett"><a href="../">Viltolyckor</a> · kommun i ${lsEsc(lan?.namn ?? "Sverige")}</p>
<h1>Viltolyckor ${iKommun(namn)}</h1>
<p>${svar}</p>
${kallrad(o.aggregat)}${idagDel(kommun, t, { namn: lan?.namn ?? "länet", rutnat: o.lanet }, ar)}${var_}${DJURNU}${UNDVIK_KORT}${radKort("../olycka/")}<div class="vikgrupp">
${vik(R.nar, nar)}${vik(R.djur, `<h2></h2>\n${djurText(t)}${djurDel(t, ar).replace(/^<h2>.*<\/h2>\n/, "")}`)}${vik(R.ar, `<h2></h2>\n${arText(iKommun(namn), t.antal, allaAr, perAr)}${arDel(t, fa, ft, "i kommunen").replace(/^<h2>.*<\/h2>\n/, "")}`)}${vik("Skriv ut eller hämta talen", hamta)}${vik("Så har vi räknat", metod)}</div>
${o.nav}${VS_SKRIPT}`;
  const adress = `${SIDBAS}/vilt/${slug}/`;
  return lsSkal({
    ...kommunHuvud(kommun.n, t.antal, ar, Boolean(kartan)),
    adress, rot: "../../", innehall, ct: "vilt", aktiv: "vilt", extra: `${brodsmulor(kommun.n, adress)}<style>${VS_STIL}</style>`, grund: VILT_GRUND(period, Boolean(kartan)),
    kallor: `Halkvakt är ett stöd, inte en garanti. ${KALLA_VILT}.${kartan ? ` Sträckorna: Trafikverkets viltolyckskartor ${period} (CC0).` : ""} Fristående från myndigheterna.`,
    ladda: LADDA_VILT,
  });
}

/** The page for the whole country: how many a year, the map of the municipalities and the way to every municipality's page, year by
 *  year, when in the year and the day, which animals and what to do after hitting an animal. The headings are the questions people
 *  search for. No roads on the map: the country's road links are too many for one page. */
export function rikssida(o: { aggregat: Aggregat; adresser: Map<string, string>; kommuner: Kommun[] }): string {
  const t = o.aggregat.riket, [fa, ft] = o.aggregat.fonster, ar = `${fa}–${ft}`;
  const arter = arterEfterAntal(t), varv = takt(t.antal, ft - fa + 1);
  const omAret = `omkring ${tal(Math.round(t.antal / (ft - fa + 1) / 100) * 100)}`;
  const arstider = ([["på vintern (december–februari)", [11, 0, 1]], ["på våren (mars–maj)", [2, 3, 4]], ["på sommaren (juni–augusti)", [5, 6, 7]], ["på hösten (september–november)", [8, 9, 10]]] as const)
    .map(([namn, m]) => ({ namn, n: summa(m.map((i) => t.per_manad[i])) })).sort((a, b) => b.n - a.n);
  const svar = `I Sverige anmäls ${omAret} viltolyckor på väg om året${varv ? `, ${varv}` : ""}.
${gallde(t.per_art[arter[0]], t.antal, arter[0])}. Flest sker ${arstider[0].namn.replace(/ \(.*/, "")}, och de är vanligast i gryningen och skymningen.`;

  // This year so far beside the last full year: the council's own count for the whole country, with the day it reaches.
  const senast = Number(o.aggregat.sista_datum.slice(0, 4));
  const ruta = (rubrik: string, a: number) => (t.per_ar[a] === undefined ? "" : `<div class="idag-ruta"><span>${rubrik}</span><b>${tal(t.per_ar[a])}</b></div>\n`);
  const aret = `<section class="aret" aria-label="Viltolyckor i år och förra året">
<div class="idag-rutor">
${ruta(o.aggregat.sista_datum.endsWith("-12-31") ? `Hela ${senast}` : `Hittills ${senast}`, senast)}${ruta(`Hela ${senast - 1}`, senast - 1)}</div>
<p class="figtext">Anmälda viltolyckor på väg i hela landet, från Nationella viltolycksrådet, till och med <span class="aret-till">${datumText(o.aggregat.sista_datum)}</span>.
En anmälan kan komma in upp till två månader efter olyckan, så de senaste månadernas tal växer i efterhand.</p>
</section>
${ARET_SKRIPT}`;

  // This month, by the calendar in Sweden: the hour with most accidents before noon and the one after it. Nothing is fetched.
  const manader = t.rutnat.map((rad, m) => {
    const fm = rad.slice(0, 12).indexOf(Math.max(...rad.slice(0, 12))), em = 12 + rad.slice(12).indexOf(Math.max(...rad.slice(12)));
    const [a, b] = rad[fm] >= rad[em] ? [fm, em] : [em, fm];
    return `<p data-m="${m}" data-namn="${stor(MANADER[m])}" hidden>I ${MANADER[m]} sker flest viltolyckor ${kl(a)} och ${kl(b)}. ${stor(MANADER[m])} har ${andelAv(t.per_manad[m], t.antal)} % av årets olyckor.</p>`;
  }).join("\n");
  // The bars light the two hours of the sentence, read out of it, so that the figure and the text cannot say different things.
  const nu = `<section id="nu" hidden><h2>Den här månaden</h2>
${manader}
${timstaplar("nu", `Olyckor per timme på dygnet den här månaden i hela landet, ${ar}.`)}
<p>Timmarna följer solen, så de skiljer mellan norr och söder. På kommunens sida står dagens klockslag för just den kommunen.</p>
<script>(function(){var M=${JSON.stringify(t.rutnat)},m=parseInt(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',month:'numeric'}).format(new Date()),10)-1;
var s=document.getElementById('nu'),p=s.querySelector('[data-m="'+m+'"]');if(!p)return;p.hidden=false;s.hidden=false;
var ljusa={},max=Math.max.apply(null,M[m])||1,summa=0,namn=p.getAttribute('data-namn');p.textContent.replace(/kl\\.\\s(\\d+)–/g,function(_,h){ljusa[+h]=true;});
M[m].forEach(function(n,h){summa+=n;var i=document.createElement('i');i.style.height=Math.max(2,Math.round(100*n/max))+'%';if(ljusa[h])i.className='inne';
i.setAttribute('data-tip',namn+' kl. '+h+'–'+(h+1)+': '+n.toLocaleString('sv-SE')+' olyckor ${ar}');document.getElementById('nu-staplar').appendChild(i);});
document.getElementById('nu-figtext').textContent=namn+' i hela landet, timme för timme: '+summa.toLocaleString('sv-SE')+' olyckor ${ar}. De ljusa staplarna är de två timmarna ovan.';
document.getElementById('nu-fig').hidden=false;})();</script></section>
`;

  // Every municipality with a page: a list to choose from, a box that finds one by its name, and every link county by county.
  const med = o.aggregat.kommuner.filter((k) => k.antal > 0);
  const lank = (k: { k: string; n: string }) => `<a href="${o.adresser.get(k.k)}/">${lsEsc(k.n)}</a>`;
  const perLan = LAN.map((l) => ({ l, k: med.filter((k) => Number(k.k.slice(0, 2)) === l.kod).sort((a, b) => a.n.localeCompare(b.n, "sv")) })).filter((x) => x.k.length);
  const lankar = perLan.map(({ l, k }) => `<li><b>${lsEsc(l.kort)}</b> · ${k.map(lank).join(" · ")}</li>`).join("\n");
  const val = perLan.map(({ l, k }) => `<optgroup label="${lsEsc(l.kort)}">${k.map((x) => `<option value="${o.adresser.get(x.k)}">${lsEsc(x.n)}</option>`).join("")}</optgroup>`).join("");
  const flest = [...med].sort((a, b) => b.antal - a.antal || a.k.localeCompare(b.k)).slice(0, TOPP);
  const kommuner = `<section class="idag" id="kommun" aria-labelledby="kval-rubrik">
<h2 id="kval-rubrik">Välj din kommun</h2>
<p>Se när på dygnet det sker flest viltolyckor i dag, på vilka vägar och med vilka djur.</p>
<div class="kvalrad">
<div class="kval"><label for="vvalj">Välj i listan</label><select id="vvalj"><option value="">Välj kommun</option>${val}</select></div>
<div class="kval"><label for="vsok">eller skriv namnet</label><input id="vsok" type="search" placeholder="Skriv en kommun" autocomplete="off"></div>
</div>
<p id="vtraff" hidden></p>
<p id="vgaa" hidden><a class="knapp" id="vlank" href="#kommun">Visa</a></p>
<details><summary>Alla ${tal(med.length)} kommuner, län för län</summary>
<ul class="hv-lankar" id="vkommuner">
${lankar}
</ul></details>
<script>(function(){var f=document.getElementById('vsok'),l=document.getElementById('vkommuner'),t=document.getElementById('vtraff');
var v=document.getElementById('vvalj'),g=document.getElementById('vgaa'),k=document.getElementById('vlank');
function valt(){g.hidden=!v.value;if(v.value){k.href=v.value+'/';k.textContent='Visa viltolyckor i '+v.options[v.selectedIndex].textContent;}}
v.addEventListener('change',valt);valt();
f.addEventListener('input',function(){var q=f.value.trim().toLowerCase();t.textContent='';
if(q){l.querySelectorAll('a').forEach(function(a){if(a.textContent.toLowerCase().indexOf(q)>=0){if(t.childNodes.length)t.appendChild(document.createTextNode(' · '));t.appendChild(a.cloneNode(true));}});
if(!t.childNodes.length)t.textContent='Ingen kommun heter så.';}
t.hidden=!q;});})();</script>
</section>
<h2>Kommunerna med flest olyckor ${ar}</h2>
<div class="tabell"><table><thead><tr><th>Kommun</th><th>Län</th><th>Olyckor</th></tr></thead><tbody>${flest.map((k) => `<tr><td>${lank(k)}</td><td>${lsEsc(lanAv(k.k)?.kort ?? "")}</td><td>${tal(k.antal)}</td></tr>`).join("")}</tbody></table></div>
<p>Flest olyckor betyder inte störst risk. En stor kommun med mycket trafik får fler olyckor än en liten, även om risken för varje bil är densamma.</p>
`;

  // The two questions people ask, answered in the first line under their own heading.
  const { allaAr, perAr } = arsrad(t, fa, ft), iAr = perAr.length - 1, flestAr = perAr.indexOf(Math.max(...perAr));
  const perArDel = arDel(t, fa, ft, "i Sverige").replace("<h2>År för år</h2>", `<h2>Hur många viltolyckor sker varje år?</h2>
<p>I Sverige anmäls ${omAret} viltolyckor på väg om året. Det är snittet för ${ar}, då de var ${tal(t.antal)} tillsammans. ${allaAr[iAr]} var de ${tal(perAr[iAr])}${
    flestAr === iAr ? `, det högsta antalet sedan ${allaAr[0]}` : `, och flest var de ${allaAr[flestAr]}, ${tal(perAr[flestAr])}`}. Olyckor på järnväg är inte med, och inte heller olyckor med andra djur än rådjur, vildsvin, älg och hjort.</p>`);
  const narPa = narDel(t, ar, "I landet").replace("<h2>När sker olyckorna?</h2>", `<h2>När sker flest viltolyckor?</h2>
<p>Flest viltolyckor sker ${arstider[0].namn}, ${andelAv(arstider[0].n, t.antal)} % av årets, och minst ${arstider[3].namn}, ${andelAv(arstider[3].n, t.antal)} %.</p>`);

  const metod = `<h2>Så har vi räknat</h2>
<ul class="metod">
${M_VAD}
${M_EN}
${M_RISK}
${mDatum(o.aggregat)}
</ul>
<p>${KALLA_LANK}.</p>
`;
  const innehall = `<p class="etikett">Viltolyckor · hela landet</p>
<h1>Viltolyckor i Sverige</h1>
<p>${svar}</p>
${kallrad(o.aggregat)}${aret}${rikskarta(o, ar)}${kommuner}${perArDel}${narPa}${nu}${djurDel(t, ar).replace("Vilka djur gäller det?", "Vilka djur är vanligast i viltolyckor?").replace("</h2>\n", `</h2>\n${djurText(t)}`)}${UNDVIK.replace("<h2>", '<h2 id="undvik">')}${DJURNU}${radKort("olycka/")}<div class="vikgrupp">
${vik("Så har vi räknat", metod)}</div>
${VS_SKRIPT}`;
  return lsSkal({
    titel: "Viltolyckor i Sverige: karta och statistik per kommun | Halkvakt",
    beskrivning: `${stor(omAret)} viltolyckor på väg anmäls i Sverige varje år. Se kartan, statistiken för din kommun, när på dygnet de sker och vilka djur det gäller.`,
    adress: `${SIDBAS}/vilt/`, rot: "../", innehall, ct: "vilt", aktiv: "vilt", extra: `<style>${VS_STIL}\n${VS_STIL_RIKET}</style>`, grund: VILT_GRUND("", false),
    kallor: `Halkvakt är ett stöd, inte en garanti. ${KALLA_VILT}. Fristående från myndigheterna.`, ladda: LADDA_VILT,
  });
}

// What to do after hitting an animal. The facts are the council's own two pages, read on the day below and written in our own
// words: who must be told, what must be marked, what the police ask and where the strip is handed out. Nothing here is Halkvakt's
// own advice.
const RAD_KALLA = "https://www.viltolycka.se/information/krock/";
const REMSA_KALLA = "https://www.viltolycka.se/information/hamta-markeringsremsor/";
const RAD_LAST = "14 december 2026";

/** The page that says what to do after hitting an animal. */
function radsida(): string {
  const innehall = `<p class="etikett"><a href="../">Viltolyckor</a> · om det händer</p>
<h1>Har du kört på ett vilt djur?</h1>
<p class="svar">Varna andra trafikanter, ring 112 och märk ut platsen. Det gäller också när djuret har sprungit därifrån och inte ser skadat ut.</p>

<h2>Gör så här</h2>
<ol class="steg">
<li><b>Varna andra.</b> Ställ ut varningstriangeln, så att ingen kör in i olycksplatsen.</li>
<li><b>Ring 112 och anmäl olyckan.</b> Polisen skickar en eftersöksjägare som tar hand om djuret.</li>
<li><b>Märk ut platsen.</b> Använd en viltolycksremsa eller något annat som syns, till exempel en plastkasse. Häng den på den sida av
vägen där djuret försvann. Märk ut platsen också när djuret ligger dött: då ser andra att olyckan är anmäld.</li>
<li><b>Gå inte efter djuret.</b> Ett skadat djur som blir förföljt kan lida mer. Försök inte heller avliva det om du inte kan det.</li>
<li><b>Flytta ett dött djur från vägbanan</b> om det går utan fara för dig själv.</li>
<li><b>Håll telefonen på efteråt.</b> Jägaren kan behöva fråga dig om platsen.</li>
</ol>

<h2>Det här vill polisen veta</h2>
<ul class="metod">
<li>Var olyckan hände: vägens nummer, orten och något som går att känna igen. Appen 112 från SOS Alarm skickar din position.</li>
<li>Hur du har märkt ut platsen.</li>
<li>Vilket djur det var, och om det var ett eller flera.</li>
<li>Åt vilket håll djuret försvann.</li>
</ul>
<p>Platsen blir ofta fel angiven, och då hittar jägaren inte djuret. Vet du inte var du är: nollställ trippmätaren, kör till en
plats du känner igen och läs av hur långt det var.</p>

<h2>Vilka djur måste anmälas?</h2>
<p>Enligt 40 § jaktförordningen ska föraren anmäla olyckan till polisen och märka ut platsen efter en krock med björn, varg, järv,
lodjur, älg, kronhjort, dovhjort, rådjur, utter, vildsvin, mufflonfår eller örn. Det gäller också när djuret inte ser skadat ut.
Den som låter bli kan få böter.</p>
<p>För andra vilda djur finns ingen anmälningsplikt.</p>

<h2>Vildsvin, björn, varg och lodjur</h2>
<p>Sätt märket ungefär 100 meter från olycksplatsen, och säg det till polisen.</p>

<h2>Viltolycksremsan</h2>
<p>Remsan är gratis och finns på polisstationer, bilprovningsstationer och Trafikverkets regionkontor och förarprovskontor.
Ha en i bilen.</p>

<p>Källa: Nationella viltolycksrådet, <a href="${RAD_KALLA}">Så här gör du om du kolliderar med vilt</a> och
<a href="${REMSA_KALLA}">Skaffa viltolycksremsor</a>, lästa ${RAD_LAST}.
Texten här är Halkvakts sammanfattning. Vid en olycka gäller det polisen säger.</p>
`;
  return lsSkal({
    titel: "Kört på ett djur? Så gör du vid en viltolycka | Halkvakt",
    beskrivning: "Varna andra, ring 112 och märk ut platsen. Vilka djur som måste anmälas, vad polisen vill veta och var viltolycksremsan finns.",
    adress: `${SIDBAS}/vilt/olycka/`, rot: "../../", innehall, ct: "vilt", aktiv: "vilt", extra: `${brodsmulor("Så gör du vid en viltolycka", `${SIDBAS}/vilt/olycka/`)}<style>${VS_STIL}</style>`,
    grund: [{ "@type": "WebPage", name: "Så här gör du om du kolliderar med vilt", url: RAD_KALLA,
      publisher: { "@type": "Organization", name: "Nationella viltolycksrådet", url: "https://www.viltolycka.se" } }],
    kallor: "Halkvakt är ett stöd, inte en garanti. Råden bygger på Nationella viltolycksrådets anvisningar, www.viltolycka.se. Fristående från myndigheterna.",
    ladda: LADDA_VILT,
  });
}

/** Every page, by its path under the site's root: the country's, the advice page and every municipality's. `utan` lists the codes of the municipalities with no accident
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
  // The county's hours, for the months where a municipality has too few accidents of its own.
  const lanet = new Map<string, number[][]>();
  for (const t of d.aggregat.kommuner) {
    const l = lanet.get(t.k.slice(0, 2)) ?? Array.from({ length: 12 }, () => Array<number>(24).fill(0));
    t.rutnat.forEach((rad, m) => rad.forEach((v, h) => { l[m][h] += v; }));
    lanet.set(t.k.slice(0, 2), l);
  }
  const medSida = d.aggregat.kommuner.filter((t) => t.antal > 0).flatMap((t) => perKod.get(t.k) ?? []);
  const sidor: Record<string, string> = {}, utan: string[] = [];
  for (const t of d.aggregat.kommuner) {
    const kommun = perKod.get(t.k);
    if (!kommun) throw new Error(`aggregatet har kommunen ${t.k}, som inte finns i kommunfilen`);
    stam(t, `kommunen ${t.k}`, d.aggregat.fonster);
    if (!t.antal) { utan.push(t.k); continue; }
    const slug = adresser.get(t.k)!;
    sidor[`vilt/${slug}/index.html`] = kommunsida({ kommun, t, lanet: lanet.get(t.k.slice(0, 2))!, lankar: lankar.get(t.k) ?? [], hotspots: hotspots.get(t.k) ?? [], slug, aggregat: d.aggregat, period: d.strackor.period, nav: kommunNav(kommun, medSida, adresser) });
  }
  // The country last: a municipality whose counts do not add up is named before the sum it is part of.
  stam(d.aggregat.riket, "hela landet", d.aggregat.fonster);
  sidor["vilt/index.html"] = rikssida({ aggregat: d.aggregat, adresser, kommuner: d.kommuner });
  sidor["vilt/olycka/index.html"] = radsida();
  return { sidor, utan };
}
