// APP-PUSH — utskicket av notiser (DECISIONS #924; Axel 20/11). Tabellen: sql/131. Telefonerna: app_enhet (sql/130).
//
// Funktionen tar inte emot något. Ett anrop gör bara en sak: läser de öppna raderna i push_utskick, skickar dem genom Apple
// (APNs) till telefonerna som har en notisadress, och skriver antalet på raden. Vad som skickas och till vem bestäms av raden,
// och en rad kan bara läggas med SQL och tjänsterollen. Därför är anropet öppet: en främling kan som mest få kön tömd tidigare.
// Apple får notisadressen, rubriken och texten, aldrig id, kommun eller val. Ingen rad per telefon sparas.
// Android-telefonerna får samma utskick genom Google (Firebase Cloud Messaging; DECISIONS #941, #1033), som får notisadressen,
// rubriken och texten och inget mer. Tjänstekontots nyckel bor i FCM_SERVICE_ACCOUNT. Saknas den hoppas Android-raderna över,
// som förut, och utskicket till iPhone går som vanligt.
import postgres from "https://deno.land/x/postgresjs@v3.4.4/mod.js";
import { apnsKropp, b64urlBytes, b64urlText, dodAdress, dodFcmAdress, fcmAnsprak, fcmKropp, kraverKommunval, notisord, NYCKEL_SEK, nyckelDuger, pemTillDer, type Utskick } from "./regler.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
// Nyckelns id och lagets id är inga hemligheter (de står i varje anrop till Apple); nyckelfilen är det och bor i APNS_KEY_P8.
const KEY_ID = Deno.env.get("APNS_KEY_ID") ?? "XM6528R5BQ";
const TEAM_ID = Deno.env.get("APNS_TEAM_ID") ?? "R93LGMM343";
const TOPIC = "se.halkvakt.app";
const TAK = 2000;   // telefoner per anrop; ett större utskick fortsätter i nästa

const svar = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function signera(iat: number): Promise<string> {
  const pem = Deno.env.get("APNS_KEY_P8");
  if (!pem) throw new Error("APNS_KEY_P8 saknas");
  const nyckel = await crypto.subtle.importKey("pkcs8", pemTillDer(pem), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const huvud = `${b64urlText(JSON.stringify({ alg: "ES256", kid: KEY_ID }))}.${b64urlText(JSON.stringify({ iss: TEAM_ID, iat }))}`;
  const sign = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, nyckel, new TextEncoder().encode(huvud));
  return `${huvud}.${b64urlBytes(new Uint8Array(sign))}`;
}

// The token Apple sees is shared by every call through apns_nyckel (sql/195, DECISIONS #1136): a new one each minute made Apple refuse
// the notices with 429 TooManyProviderTokenUpdates. A new token replaces the row only if the row is still too old, so two calls at once
// cannot both replace it; the one that loses reads the winner's.
async function jwt(): Promise<string> {
  const nu = Math.floor(Date.now() / 1000);
  const [rad] = await sql`SELECT token, extract(epoch FROM iat)::bigint AS iat FROM apns_nyckel`;
  if (rad && nyckelDuger(Number(rad.iat), nu)) return rad.token;
  const token = await signera(nu);
  const [ny] = await sql`INSERT INTO apns_nyckel (en, token, iat) VALUES (true, ${token}, to_timestamp(${nu}))
    ON CONFLICT (en) DO UPDATE SET token = excluded.token, iat = excluded.iat
    WHERE apns_nyckel.iat <= to_timestamp(${nu - NYCKEL_SEK}) OR apns_nyckel.iat > to_timestamp(${nu})
    RETURNING token`;
  if (ny) return ny.token;
  const [vinnare] = await sql`SELECT token FROM apns_nyckel`;
  return vinnare.token;
}

// Googles åtkomstnyckel för FCM och projektets id, ur tjänstekontots nyckelfil. null när hemligheten saknas.
async function fcm(): Promise<{ nyckel: string; projekt: string } | null> {
  const fil = Deno.env.get("FCM_SERVICE_ACCOUNT");
  if (!fil) return null;
  const konto = JSON.parse(fil) as { client_email: string; private_key: string; project_id: string };
  const privat = await crypto.subtle.importKey("pkcs8", pemTillDer(konto.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const huvud = `${b64urlText(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64urlText(JSON.stringify(fcmAnsprak(konto.client_email, Math.floor(Date.now() / 1000))))}`;
  const sign = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privat, new TextEncoder().encode(huvud));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${huvud}.${b64urlBytes(new Uint8Array(sign))}` }),
  });
  if (!r.ok) throw new Error(`Google nekade åtkomstnyckeln: ${r.status} ${(await r.text()).slice(0, 80)}`);
  return { nyckel: (await r.json() as { access_token: string }).access_token, projekt: konto.project_id };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return svar(405, { fel: "bara POST" });
  try {
    const oppna = await sql`SELECT id, slag, enhet, kommun, lan, rubrik, text, partner, lank, varfor, sen FROM push_utskick WHERE klar IS NULL ORDER BY id LIMIT 5`;
    if (oppna.length === 0) return svar(200, { utskick: 0 });
    const token = await jwt();
    // Går Googles nyckel inte att hämta hoppas Android över i det här anropet, och svaret säger varför. iPhone får sitt utskick.
    let google: Awaited<ReturnType<typeof fcm>> = null;
    let googleFel: string | null = null;
    try { google = await fcm(); } catch (e) { googleFel = String(e).slice(0, 120); }
    const ut: unknown[] = [];
    for (const u of oppna) {
      // Erbjudanden går bara till den som valt dem. En telefon utan notisadress får ingenting.
      // Ett utskick till en kommun går till telefonerna som senast var där och till dem som varit där minst två olika dagar
      // de senaste 90 dygnen (sql/153, DECISIONS #1031): där föraren brukar köra, inte där hen var en enda gång.
      // Aldrig till den som stängt reglaget Varningar inom kommunen (sql/154, DECISIONS #1032).
      // En automatisk kommunvarning (sql/157, DECISIONS #1066) går bara till sina mottagare, som sedan notisflödet (sql/183,
      // DECISIONS #1116) är telefonerna som står i kommunen eller senast stod där, högst en notis per kommun och dygn.
      // Ett utskick som inte är en kommunvarning berörs inte.
      const mal = await sql`SELECT id, app, pushtoken FROM app_enhet
        WHERE (app = 'ios' OR ${google !== null}::boolean) AND pushtoken IS NOT NULL
          AND (${u.enhet}::uuid IS NULL OR id = ${u.enhet}::uuid)
          AND (${u.kommun}::text IS NULL OR kommun = ${u.kommun}
            OR EXISTS (SELECT 1 FROM app_enhet_kommun k WHERE k.id = app_enhet.id AND k.kommun = ${u.kommun} AND k.dagar >= 2))
          AND (${u.lan}::text IS NULL OR left(kommun, 2) = ${u.lan})
          AND (${u.slag} <> 'erbjudande' OR erbjudanden)
          AND (NOT ${kraverKommunval(u as unknown as Utskick)}::boolean OR kommunvarning)
          AND (NOT EXISTS (SELECT 1 FROM kommunvarning v WHERE v.utskick = ${u.id})
            OR app_enhet.id IN (SELECT m.id FROM kommunvarning_mottagare_utskick(${u.id}) m))
        LIMIT ${TAK}`;
      const [kv] = await sql`SELECT warning_id, ord FROM kommunvarning WHERE utskick = ${u.id} LIMIT 1`;
      const utskick = { ...u, ord: notisord(u as unknown as Utskick, (kv as { warning_id: string; ord: string } | undefined) ?? null) } as unknown as Utskick;
      const kropp = apnsKropp(utskick);
      let skickade = 0, fallna = 0, fel: string | null = null;
      for (const m of mal) {
        if (m.app === "android") {
          const r = await fetch(`https://fcm.googleapis.com/v1/projects/${google!.projekt}/messages:send`, {
            method: "POST", body: fcmKropp(utskick, m.pushtoken),
            headers: { authorization: `Bearer ${google!.nyckel}`, "content-type": "application/json" },
          });
          if (r.status === 200) { skickade++; await r.body?.cancel(); continue; }
          fallna++;
          const kod = ((await r.json().catch(() => ({})) as { error?: { details?: { errorCode?: string }[]; status?: string } }).error);
          const felkod = kod?.details?.find((d) => d.errorCode)?.errorCode ?? kod?.status;
          fel = `fcm ${r.status} ${felkod ?? ""}`.trim();
          if (dodFcmAdress(r.status, felkod)) await sql`UPDATE app_enhet SET pushtoken = NULL WHERE id = ${m.id}`;
          continue;
        }
        const r = await fetch(`https://api.push.apple.com/3/device/${m.pushtoken}`, {
          method: "POST", body: kropp,
          headers: { authorization: `bearer ${token}`, "apns-topic": TOPIC, "apns-push-type": "alert", "apns-priority": "10" },
        });
        if (r.status === 200) { skickade++; await r.body?.cancel(); continue; }
        fallna++;
        const reason = (await r.json().catch(() => ({})) as { reason?: string }).reason;
        fel = `${r.status} ${reason ?? ""}`.trim();
        if (dodAdress(r.status, reason)) await sql`UPDATE app_enhet SET pushtoken = NULL WHERE id = ${m.id}`;
      }
      await sql`UPDATE push_utskick SET klar = now(), skickade = ${skickade}, fallna = ${fallna}, fel = ${fel} WHERE id = ${u.id}`;
      ut.push({ id: u.id, skickade, fallna, fel });
    }
    return svar(200, { utskick: ut.length, ut, ...(googleFel ? { googleFel } : {}) });
  } catch (e) {
    return svar(500, { fel: String(e).slice(0, 160) });
  }
});
