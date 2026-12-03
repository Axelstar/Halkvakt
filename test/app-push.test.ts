import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { apnsKropp, b64urlText, dodAdress, kraverKommunval, pemTillDer } from "../supabase/functions/app-push/regler.ts";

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
