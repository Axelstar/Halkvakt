import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { apnsKropp, b64urlText, dodAdress, dodFcmAdress, fcmAnsprak, fcmKropp, kraverKommunval, NOTISORD, notisord, NYCKEL_SEK, nyckelDuger, pemTillDer } from "../supabase/functions/app-push/regler.ts";

// DECISIONS #924: Apple får rubriken och texten, ingenting om föraren.
test("app-push: kroppen bär rubrik, text, tråd och slag, och bara erbjudandet bär partner och länk", () => {
  const k = JSON.parse(apnsKropp({ slag: "prov", rubrik: "Halkvakt", text: "Provnotis.", partner: "X", lank: "https://example.com" }));
  assert.deepEqual(k, { aps: { alert: { title: "Halkvakt", body: "Provnotis." }, "thread-id": "halkvakt.prov" }, slag: "prov" });
  const e = JSON.parse(apnsKropp({ slag: "erbjudande", rubrik: "R", text: "T", partner: "Däckverkstaden", lank: "https://example.com/a" }));
  assert.deepEqual(e, { aps: { alert: { title: "R", body: "T" }, "thread-id": "halkvakt.erbjudande" }, slag: "erbjudande",
    partner: "Däckverkstaden", lank: "https://example.com/a" });
});

test("app-push: bara en adress som Apple säger är död tas bort", () => {
  assert.equal(dodAdress(410, "Unregistered"), true);
  assert.equal(dodAdress(400, "BadDeviceToken"), true);
  assert.equal(dodAdress(400, "DeviceTokenNotForTopic"), true);
  for (const [s, r] of [[400, "BadTopic"], [403, "InvalidProviderToken"], [429, "TooManyRequests"], [500, undefined], [0, undefined]] as const) {
    assert.equal(dodAdress(s, r), false, `${s} ${r}`);
  }
});

test("app-push: base64url utan utfyllnad, och PEM till byte", () => {
  assert.equal(b64urlText('{"alg":"ES256"}'), "eyJhbGciOiJFUzI1NiJ9");
  assert.deepEqual([...pemTillDer("-----BEGIN PRIVATE KEY-----\nAQID\nBA==\n-----END PRIVATE KEY-----\n")], [1, 2, 3, 4]);
});

// DECISIONS #1032: servern skickar ingen varning om kommunen till den som stängt reglaget Varningar inom kommunen.
test("app-push: ett utskick till en kommun eller ett län kräver reglaget, ett prov till en telefon gör det inte", () => {
  assert.equal(kraverKommunval({ kommun: "1480", lan: null }), true);
  assert.equal(kraverKommunval({ kommun: null, lan: "14" }), true);
  assert.equal(kraverKommunval({ kommun: null, lan: null }), false);
  assert.equal(kraverKommunval({}), false);
  // Urvalet i funktionen bär villkoret: utan det går utskicket också till den som stängt reglaget.
  const kod = readFileSync(new URL("../supabase/functions/app-push/index.ts", import.meta.url), "utf8");
  assert.match(kod, /AND \(NOT \$\{kraverKommunval\(u as unknown as Utskick\)\}::boolean OR kommunvarning\)/);
});

// DECISIONS #1033: Android får utskicket genom Google. Bara data, så att appen själv avgör om notisen visas (aldrig under körning).
test("app-push: Google får adressen, slaget, rubriken och texten som data, och ingen färdig notis", () => {
  const k = JSON.parse(fcmKropp({ slag: "varning", rubrik: "Gul varning för blixthalka i Göteborg", text: "Kör försiktigt.", kommun: "1480", partner: "X", lank: "https://example.com" }, "adress-1"));
  assert.deepEqual(k, { message: { token: "adress-1", data: { slag: "varning", rubrik: "Gul varning för blixthalka i Göteborg", text: "Kör försiktigt." }, android: { priority: "high" } } });
  assert.equal("notification" in k.message, false, "en färdig notis hade Android visat själv, också medan vakten går");
  assert.equal(JSON.stringify(k).includes("1480"), false, "kommunen lämnar inte servern");
  const e = JSON.parse(fcmKropp({ slag: "erbjudande", rubrik: "R", text: "T", partner: "Däckverkstaden", lank: "https://example.com/a" }, "a"));
  assert.deepEqual(e.message.data, { slag: "erbjudande", rubrik: "R", text: "T", partner: "Däckverkstaden", lank: "https://example.com/a" });
  for (const v of Object.values(e.message.data)) assert.equal(typeof v, "string", "FCM tar bara text i data");
});

test("app-push: bara en adress som Google säger inte finns tas bort", () => {
  assert.equal(dodFcmAdress(404, "UNREGISTERED"), true);
  assert.equal(dodFcmAdress(404, undefined), true);
  assert.equal(dodFcmAdress(400, "UNREGISTERED"), true);
  for (const [s, k] of [[400, "INVALID_ARGUMENT"], [401, "UNAUTHENTICATED"], [403, "SENDER_ID_MISMATCH"], [429, "QUOTA_EXCEEDED"], [500, "INTERNAL"], [503, "UNAVAILABLE"], [0, undefined]] as const) {
    assert.equal(dodFcmAdress(s, k), false, `${s} ${k}`);
  }
});

test("app-push: begäran om Googles åtkomstnyckel gäller bara meddelanden och en timme", () => {
  assert.deepEqual(fcmAnsprak("konto@halkvakt.iam.gserviceaccount.com", 1000), { iss: "konto@halkvakt.iam.gserviceaccount.com",
    scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: 1000, exp: 4600 });
});

// DECISIONS #1066: en automatisk kommunvarning (sql/157) går bara till sina mottagare, och ett annat utskick berörs inte.
test("app-push: urvalet för en kommunvarning är sql/157:s mottagare, med dygnstaket", () => {
  const k = readFileSync(new URL("../supabase/functions/app-push/index.ts", import.meta.url), "utf8");
  assert.ok(k.includes("NOT EXISTS (SELECT 1 FROM kommunvarning v WHERE v.utskick = ${u.id})"), "ett utskick som inte är en kommunvarning går som förut");
  assert.ok(k.includes("app_enhet.id IN (SELECT m.id FROM kommunvarning_mottagare_utskick(${u.id}) m)"), "en kommunvarning går till mottagarna");
  const s = readFileSync(new URL("../sql/157_kommunvarningar.sql", import.meta.url), "utf8");
  for (const villkor of ["e.pushtoken IS NOT NULL", "e.kommunvarning", "k.dagar >= 2"])
    assert.ok(s.includes(villkor), `sql/157 räknar mottagarna med app-push villkor: ${villkor}`);
  for (const villkor of ["pushtoken IS NOT NULL", "OR kommunvarning)", "k.dagar >= 2"])
    assert.ok(k.includes(villkor), `app-push bär villkoret: ${villkor}`);
});

test("app-push: en varning bär rutans två rader till båda apparna, ett erbjudande och ett prov gör det inte (DECISIONS #1116)", () => {
  const u = { slag: "varning" as const, rubrik: "Halka i Lund", text: "T", kommun: "1281", varfor: "Varför", sen: "Sen" };
  const a = JSON.parse(apnsKropp(u));
  assert.equal(a.varfor, "Varför");
  assert.equal(a.sen, "Sen");
  const g = JSON.parse(fcmKropp(u, "a"));
  assert.deepEqual(g.message.data, { slag: "varning", rubrik: "Halka i Lund", text: "T", varfor: "Varför", sen: "Sen" });
  assert.equal(JSON.parse(apnsKropp({ slag: "prov", rubrik: "R", text: "T", varfor: "V" })).varfor, undefined);
  assert.equal(JSON.parse(apnsKropp({ slag: "varning", rubrik: "R", text: "T", varfor: null })).varfor, undefined);
});

// DECISIONS #1136: Apple refuses a token replaced more often than every 20 minutes and accepts one for 60. 15/12 app-push signed a new
// one each minute, and 234 notices were refused with 429 TooManyProviderTokenUpdates.
test("app-push: Apple-nyckeln återanvänds i 40 minuter, aldrig längre och aldrig en från framtiden", () => {
  const iat = 1_800_000_000;
  assert.ok(NYCKEL_SEK >= 20 * 60 && NYCKEL_SEK <= 59 * 60);
  assert.equal(nyckelDuger(iat, iat), true);
  assert.equal(nyckelDuger(iat, iat + 60), true);
  assert.equal(nyckelDuger(iat, iat + NYCKEL_SEK - 1), true);
  assert.equal(nyckelDuger(iat, iat + NYCKEL_SEK), false);
  assert.equal(nyckelDuger(iat, iat - 1), false);
});

test("app-push: en körning signerar inte en ny nyckel utan att först läsa den sparade", () => {
  const src = readFileSync(new URL("../supabase/functions/app-push/index.ts", import.meta.url), "utf8");
  const jwt = src.slice(src.indexOf("async function jwt()"));
  assert.ok(jwt.indexOf("FROM apns_nyckel") < jwt.indexOf("signera("), "jwt() läser apns_nyckel före signera()");
  assert.equal((src.match(/signera\(/g) ?? []).length, 2, "signera definieras en gång och anropas bara från jwt()");
});

// DECISIONS #1141: slaget i notisen, för appens anonyma räknare.
test("app-push: kommunnotisen bär sitt slag, och ett utskick för hand bär inget", () => {
  assert.equal(notisord({ slag: "varning" }, { warning_id: "-20261217", ord: "halka" }), "halka");
  assert.equal(notisord({ slag: "varning" }, { warning_id: "4711", ord: "blixthalka" }), "smhi");
  assert.equal(notisord({ slag: "varning" }, { warning_id: "-20261217", ord: "okänt" }), null);
  assert.equal(notisord({ slag: "varning", enhet: "e", varfor: "v" }, null), "ny_kommun");
  assert.equal(notisord({ slag: "varning" }, null), null, "för hand");
  assert.equal(notisord({ slag: "prov", enhet: "e" }, null), null);
  const u = { slag: "varning", rubrik: "R", text: "T", varfor: "V", sen: "S", ord: "halka" } as const;
  assert.equal(JSON.parse(apnsKropp(u)).ord, "halka");
  assert.equal(JSON.parse(fcmKropp(u, "a")).message.data.ord, "halka");
  assert.equal("ord" in JSON.parse(apnsKropp({ ...u, ord: null })), false);
});

test("app-raknare känner varje slag som app-push skickar", () => {
  const kod = readFileSync(new URL("../supabase/functions/app-raknare/index.ts", import.meta.url), "utf8");
  const lista = JSON.parse(kod.match(/const NOTISORD = (\[[^\]]*\]);/)![1]);
  assert.deepEqual(lista, [...NOTISORD]);
});
