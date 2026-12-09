// Annonstratten: Meta-annonsernas dagssiffror och App Store-nedladdningarna till Supabase, så att en fråga kan lägga
// kostnad, klick, nedladdningar och appräknarens "kom igenom introduktionen" bredvid varandra per dygn.
//
//   Meta:      kontots insights per annonsuppsättning (= län) och dygn, de senaste DAGAR dygnen → meta_annons_dag (sql/102)
//   App Store: Apples dagliga försäljningsrapport (SALES/SUMMARY) för samma dygn, bara Halkvakts rader → appstore_dag (sql/102)
//   Google Play: Play Consoles månadsfil med installationer per dygn ur rapporthinken, för samma dygn → play_dag (sql/167,
//              DECISIONS #1081). Google lägger in dygnen några dagar i efterhand; fönstret skrivs om, så de kommer med.
//
// Fönstret skrivs om i sin helhet varje körning: Metas och Apples sena justeringar kommer med, och en omkörning dubblar inget.
// Bara plattformarnas egna aggregat: ingen användare, ingen position. Appräknaren rörs inte (den har inget län och ska inte få det).
//
//   node marknadsforing/annonsdata.mjs          hämtar och skriver
//   node marknadsforing/annonsdata.mjs --torr   hämtar och skriver ut, rör inte databasen
//
// Varje källa utan sina nycklar hoppas över med en rad som säger det: META_ADS_TOKEN för Meta;
// ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 och ASC_VENDOR (leverantörsnumret under Betalningar och ekonomiska rapporter) för App Store;
// PLAY_SA_JSON (ett tjänstekonto i Google Cloud med läsrätt till rapporterna i Play Console) och PLAY_BUCKET (hinken, ur
// Play Console → Ladda ned rapporter → Kopiera Cloud Storage-URI, till exempel pubsite_prod_rev_0123456789) för Google Play.

import { createPrivateKey, sign } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { pem } from "./appleannonser.mjs";

const DAGAR = 14;
const GRAPH = "https://graph.facebook.com/v23.0";
const KONTO = "act_1760320565448083";          // samma konto som annonsstyrning.mjs
const ASC = "https://api.appstoreconnect.apple.com";
const APPLE_ID = "6806939784";                  // Halkvakt i App Store
const PAKET = "se.halkvakt.app";                // Halkvakt i Google Play
const torr = process.argv.includes("--torr");
const env = (n) => (process.env[n] ?? "").trim();

const dag = (d) => d.toISOString().slice(0, 10);
export function fonster(slut = new Date(), dagar = DAGAR) {
  // Gårdagen är det senaste hela dygnet hos båda; i dag är aldrig klart.
  const sista = new Date(slut.getTime() - 86400e3);
  return Array.from({ length: dagar }, (_, i) => dag(new Date(sista.getTime() - (dagar - 1 - i) * 86400e3)));
}

// ---- Meta ----

/** En insights-rad (level=adset, time_increment=1) blir en databasrad. Länkklick är klicken till App Store. */
export function metaRad(r, valuta) {
  return {
    dag: r.date_start,
    kampanj: r.campaign_name ?? "",
    annonsuppsattning: r.adset_name ?? "",
    visningar: Number(r.impressions ?? 0),
    rackvidd: Number(r.reach ?? 0),
    klick: Number(r.clicks ?? 0),
    lankklick: Number(r.inline_link_clicks ?? 0),
    kostnad: Number(r.spend ?? 0),
    valuta,
  };
}

async function meta(dagar) {
  const token = env("META_ADS_TOKEN");
  if (!token) { console.log("Meta: META_ADS_TOKEN saknas, hoppar över."); return null; }
  const get = async (url) => {
    const r = await fetch(url);
    const j = await r.json();
    if (!r.ok || j.error) throw new Error(`Meta ${r.status}: ${JSON.stringify(j.error ?? j).slice(0, 300)}`);
    return j;
  };
  const valuta = (await get(`${GRAPH}/${KONTO}?fields=currency&access_token=${token}`)).currency ?? "";
  const q = new URLSearchParams({
    level: "adset", time_increment: "1", limit: "500", access_token: token,
    time_range: JSON.stringify({ since: dagar[0], until: dagar.at(-1) }),
    fields: "campaign_name,adset_name,impressions,reach,clicks,inline_link_clicks,spend",
  });
  const ut = [];
  for (let url = `${GRAPH}/${KONTO}/insights?${q}`; url;) {
    const j = await get(url);
    ut.push(...(j.data ?? []).map((r) => metaRad(r, valuta)));
    url = j.paging?.next;
  }
  return ut;
}

// ---- App Store ----

export function ascToken(iss, kid, nyckel, nu = Math.floor(Date.now() / 1000)) {
  const b64 = (b) => Buffer.from(b).toString("base64url");
  const huvud = b64(JSON.stringify({ alg: "ES256", kid, typ: "JWT" }));
  const kropp = b64(JSON.stringify({ iss, iat: nu, exp: nu + 1200, aud: "appstoreconnect-v1" }));
  const sig = sign("sha256", Buffer.from(`${huvud}.${kropp}`), { key: createPrivateKey(nyckel), dsaEncoding: "ieee-p1363" });
  return `${huvud}.${kropp}.${b64(sig)}`;
}

/** Apples försäljningsrapport (tabbseparerad) → rader för Halkvakt, summerade per land, produkttyp och version.
 *  Produkttyp 1/1F/1T är en första nedladdning, 3/3F/3T en återhämtning och 7/7F/7T en uppdatering. */
export function appstoreRader(tsv, datum) {
  const [huvud, ...rader] = tsv.trim().split("\n").map((l) => l.split("\t"));
  const k = (n) => huvud.indexOf(n);
  const summa = new Map();
  for (const r of rader) {
    if (r[k("Apple Identifier")] !== APPLE_ID) continue;
    const rad = { dag: datum, land: r[k("Country Code")] ?? "", produkttyp: r[k("Product Type Identifier")] ?? "",
      version: r[k("Version")] ?? "", enheter: 0 };
    const nyckel = `${rad.land}|${rad.produkttyp}|${rad.version}`;
    const s = summa.get(nyckel) ?? rad;
    s.enheter += Number(r[k("Units")] ?? 0);
    summa.set(nyckel, s);
  }
  return [...summa.values()];
}

async function appstore(dagar) {
  const iss = env("ASC_ISSUER_ID"), kid = env("ASC_KEY_ID"), ra = env("ASC_KEY_P8"), vendor = env("ASC_VENDOR");
  const saknas = [!iss && "ASC_ISSUER_ID", !kid && "ASC_KEY_ID", !ra && "ASC_KEY_P8", !vendor && "ASC_VENDOR"].filter(Boolean);
  if (saknas.length) { console.log(`App Store: ${saknas.join(", ")} saknas, hoppar över.`); return null; }
  const token = ascToken(iss, kid, pem(ra));
  const ut = [];
  for (const d of dagar) {
    const q = new URLSearchParams({ "filter[frequency]": "DAILY", "filter[reportType]": "SALES", "filter[reportSubType]": "SUMMARY",
      "filter[vendorNumber]": vendor, "filter[reportDate]": d, "filter[version]": "1_1" });
    const r = await fetch(`${ASC}/v1/salesReports?${q}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/a-gzip" } });
    // 404 betyder "ingen försäljning det dygnet" eller "rapporten inte klar än": båda är noll rader.
    if (r.status === 404) continue;
    if (!r.ok) throw new Error(`App Store ${r.status} ${d}: ${(await r.text()).slice(0, 300)}`);
    ut.push(...appstoreRader(gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"), d));
  }
  return ut;
}

// ---- Google Play ----

/** Tjänstekontots JWT till Googles tokentjänst (RS256), med läsrätt till Cloud Storage. */
export function playJwt(konto, nu = Math.floor(Date.now() / 1000)) {
  const b64 = (b) => Buffer.from(b).toString("base64url");
  const huvud = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const kropp = b64(JSON.stringify({ iss: konto.client_email, scope: "https://www.googleapis.com/auth/devstorage.read_only",
    aud: "https://oauth2.googleapis.com/token", iat: nu, exp: nu + 1200 }));
  const sig = sign("sha256", Buffer.from(`${huvud}.${kropp}`), createPrivateKey(konto.private_key));
  return `${huvud}.${kropp}.${b64(sig)}`;
}

/** Play Consoles installationsfil (UTF-16 med BOM, kommaseparerad) → en rad per dygn i fönstret. installationer är
 *  Daily Device Installs: enheter som installerade appen det dygnet. Saknas kolumnen har Google ändrat filen: det ska larma. */
export function playRader(buf, dagar) {
  const text = (buf[0] === 0xff && buf[1] === 0xfe ? buf.subarray(2).toString("utf16le") : buf.toString("utf8")).replace(/^\uFEFF/, "");
  const [huvud, ...rader] = text.trim().split(/\r?\n/).map((l) => l.split(",").map((c) => c.trim().replace(/^"|"$/g, "")));
  const kDag = huvud.indexOf("Date"), kInst = huvud.indexOf("Daily Device Installs");
  if (kDag < 0 || kInst < 0) throw new Error(`Google Play: oväntade kolumner i filen: ${huvud.join(", ").slice(0, 200)}`);
  const i = new Set(dagar);
  return rader.filter((r) => i.has(r[kDag])).map((r) => ({ dag: r[kDag], installationer: Number(r[kInst]) || 0 }));
}

async function play(dagar) {
  const json = env("PLAY_SA_JSON"), hink = env("PLAY_BUCKET").replace(/^gs:\/\//, "").replace(/\/.*$/, "");
  const saknas = [!json && "PLAY_SA_JSON", !hink && "PLAY_BUCKET"].filter(Boolean);
  if (saknas.length) { console.log(`Google Play: ${saknas.join(", ")} saknas, hoppar över.`); return null; }
  const tr = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: playJwt(JSON.parse(json)) }),
  });
  if (!tr.ok) throw new Error(`Google Play: token ${tr.status}: ${(await tr.text()).slice(0, 300)}`);
  const { access_token } = await tr.json();
  const ut = [];
  for (const man of [...new Set(dagar.map((d) => d.slice(0, 7).replace("-", "")))]) {
    const fil = encodeURIComponent(`stats/installs/installs_${PAKET}_${man}_overview.csv`);
    const r = await fetch(`https://storage.googleapis.com/storage/v1/b/${hink}/o/${fil}?alt=media`,
      { headers: { Authorization: `Bearer ${access_token}` } });
    // 404: månadens fil finns inte än (de första dygnen i en månad).
    if (r.status === 404) continue;
    if (!r.ok) throw new Error(`Google Play ${r.status} ${man}: ${(await r.text()).slice(0, 300)}`);
    ut.push(...playRader(Buffer.from(await r.arrayBuffer()), dagar));
  }
  return ut;
}

// ---- Databasen ----

async function skriv(db, tabell, kolumner, nyckel, rader, dagar) {
  await db.query(`delete from ${tabell} where dag >= $1 and dag <= $2`, [dagar[0], dagar.at(-1)]);
  for (const r of rader) {
    const v = kolumner.map((_, i) => `$${i + 1}`).join(",");
    const upd = kolumner.filter((c) => !nyckel.includes(c)).map((c) => `${c} = excluded.${c}`).join(", ");
    await db.query(`insert into ${tabell} (${kolumner.join(",")}) values (${v})
      on conflict (${nyckel.join(",")}) do update set ${upd}, hamtad = now()`, kolumner.map((c) => r[c]));
  }
}

async function main() {
  const dagar = fonster();
  const m = await meta(dagar);
  const a = await appstore(dagar);
  // Ett fel hos Google får inte stoppa Meta och App Store: det skrivs ut, de andra skrivs, och körningen blir röd till sist.
  const p = await play(dagar).catch((e) => { console.error(e.message); process.exitCode = 1; return null; });
  const sum = (rs, f) => (rs ?? []).reduce((s, r) => s + r[f], 0);
  console.log(`${dagar[0]}–${dagar.at(-1)}`);
  if (m) console.log(`Meta: ${m.length} rader, ${sum(m, "visningar")} visningar, ${sum(m, "lankklick")} länkklick, ${sum(m, "kostnad").toFixed(2)} ${m[0]?.valuta ?? ""}.`);
  if (a) console.log(`App Store: ${a.length} rader, ${sum(a.filter((r) => r.produkttyp.startsWith("1")), "enheter")} första nedladdningar.`);
  if (p) console.log(`Google Play: ${p.length} dygn, ${sum(p, "installationer")} installationer.`);
  if (torr) { for (const r of [...(m ?? []), ...(a ?? []), ...(p ?? [])].slice(0, 30)) console.log(JSON.stringify(r)); return; }
  if (!m && !a && !p) return;

  const pg = (await import("pg")).default;
  const db = new pg.Client({ connectionString: env("DATABASE_URL") });
  await db.connect();
  try {
    await db.query("begin");
    if (m) await skriv(db, "meta_annons_dag", ["dag", "kampanj", "annonsuppsattning", "visningar", "rackvidd", "klick", "lankklick", "kostnad", "valuta"],
      ["dag", "kampanj", "annonsuppsattning"], m, dagar);
    if (a) await skriv(db, "appstore_dag", ["dag", "land", "produkttyp", "version", "enheter"], ["dag", "land", "produkttyp", "version"], a, dagar);
    // Bara dygnen Google har lagt in: ett dygn som inte finns i filen än ska inte bli noll.
    if (p?.length) await skriv(db, "play_dag", ["dag", "installationer"], ["dag"], p, p.map((r) => r.dag).sort());
    await db.query("commit");
  } catch (e) {
    await db.query("rollback");
    throw e;
  } finally {
    await db.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
