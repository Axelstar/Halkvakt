// Trendar (DECISIONS #1083): what other Instagram accounts about traffic and safety post, and which of their posts do
// better than usual, so that Claude can propose Halkvakt tips that take inspiration from them without copying.
// Runs once a day in trender.yml:
//   node marknadsforing/trender.mjs → for each active account in social_konton: Instagram's Business Discovery
//                                     (GET /{META_IG_ID}?fields=business_discovery.username(x){…}) with Halkvakt's own page
//                                     token, the account's numbers to social_konton and its latest posts to social_trender.
// Business Discovery only reads public metadata of other professional (business or creator) accounts; it cannot search for
// accounts or follow them. An account that is not found, or is a personal account, is marked "saknas" and left for admin.
// Captions and images live only in the database, never in this public repo.
import { fileURLToPath } from "node:url";

const GRAPH = "https://graph.facebook.com/v23.0";
const ANTAL = 25;           // the account's latest posts; the baseline is their median
const DAGAR = 30;           // a post older than this is not trending any more
const SPARA_DAGAR = 60;     // rows older than this are deleted

/** Engagement of one post: likes, comments weighted three times (a comment costs more than a like), and views where given. */
export const engagemang = m => (m.like_count ?? 0) + 3 * (m.comments_count ?? 0) + Math.round((m.view_count ?? 0) / 20);

const median = v => { const s = [...v].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };

/** Pure: the account's posts as rows, each with poang = engagement relative to the account's own median (1 = a usual post). */
export function trendrader(konto, media, nu = new Date().toISOString()) {
  const bas = Math.max(1, median(media.map(engagemang)));
  return media
    .filter(m => (Date.parse(nu) - Date.parse(m.timestamp)) / 864e5 <= DAGAR)
    .map(m => ({
      id: m.id, konto, tid: m.timestamp, typ: m.media_type ?? null, text: m.caption ?? "", lank: m.permalink ?? null,
      bild: m.media_type === "VIDEO" ? (m.thumbnail_url ?? null) : (m.media_url ?? null),
      gilla: m.like_count ?? null, kommentarer: m.comments_count ?? null, visningar: m.view_count ?? null,
      poang: Math.round((engagemang(m) / bas) * 100) / 100,
    }));
}

async function hamtaKonto(anvandarnamn, ig, token) {
  const falt = `business_discovery.username(${anvandarnamn}){username,name,followers_count,media_count,profile_picture_url,` +
    `media.limit(${ANTAL}){id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count,view_count}}`;
  const r = await fetch(`${GRAPH}/${ig}?fields=${encodeURIComponent(falt)}&access_token=${encodeURIComponent(token)}`);
  const d = await r.json();
  if (!r.ok || d.error) throw Object.assign(new Error(d.error?.message ?? `HTTP ${r.status}`), { kod: d.error?.code });
  return d.business_discovery;
}

export async function main() {
  const { META_IG_ID: ig, META_PAGE_TOKEN: token, DATABASE_URL: url } = process.env;
  if (!ig || !token || !url) return console.log("Trendar: META_IG_ID, META_PAGE_TOKEN eller DATABASE_URL saknas, inget hämtat.");
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    const konton = (await db.query("SELECT anvandarnamn FROM social_konton WHERE aktiv ORDER BY anvandarnamn")).rows;
    let ok = 0, rader = 0;
    for (const { anvandarnamn } of konton) {
      try {
        const k = await hamtaKonto(anvandarnamn, ig, token);
        const media = k.media?.data ?? [];
        await db.query(`UPDATE social_konton SET namn = $2, foljare = $3, inlagg = $4, profilbild = $5, status = 'ok', fel = NULL, hamtad = now()
          WHERE anvandarnamn = $1`, [anvandarnamn, k.name ?? null, k.followers_count ?? null, k.media_count ?? null, k.profile_picture_url ?? null]);
        for (const t of trendrader(anvandarnamn, media)) {
          await db.query(`INSERT INTO social_trender (id, konto, tid, typ, text, lank, bild, gilla, kommentarer, visningar, poang, hamtad)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
            ON CONFLICT (id) DO UPDATE SET text = EXCLUDED.text, bild = EXCLUDED.bild, gilla = EXCLUDED.gilla,
              kommentarer = EXCLUDED.kommentarer, visningar = EXCLUDED.visningar, poang = EXCLUDED.poang, hamtad = now()`,
            [t.id, t.konto, t.tid, t.typ, t.text, t.lank, t.bild, t.gilla, t.kommentarer, t.visningar, t.poang]);
          rader++;
        }
        ok++;
        console.log(`@${anvandarnamn}: ${media.length} inlägg lästa.`);
      } catch (e) {
        // Code 110 or 100: the name is not a professional account Instagram can show. Anything else is kept as it was said.
        const saknas = e.kod === 110 || e.kod === 100;
        await db.query("UPDATE social_konton SET status = $2, fel = $3, hamtad = now() WHERE anvandarnamn = $1",
          [anvandarnamn, saknas ? "saknas" : "fel", e.message.slice(0, 300)]);
        console.log(`@${anvandarnamn}: ${saknas ? "finns inte som företags- eller kreatörskonto" : "fel"} (${e.message.slice(0, 120)})`);
      }
    }
    await db.query(`DELETE FROM social_trender WHERE tid < now() - interval '${SPARA_DAGAR} days'`);
    console.log(`Trendar: ${ok} av ${konton.length} konton lästa, ${rader} inlägg sparade.`);
  } finally { await db.end(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
