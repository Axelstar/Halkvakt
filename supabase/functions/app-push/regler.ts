// APP-PUSH, reglerna (DECISIONS #924). Ren kod utan import, så att den prövas i test/app-push.test.ts.
export type Utskick = { slag: "prov" | "varning" | "erbjudande"; rubrik: string; text: string; partner?: string | null; lank?: string | null;
  enhet?: string | null; kommun?: string | null; lan?: string | null; varfor?: string | null; sen?: string | null;
  ord?: Notisord | null };

// Kommunnotisens slag, för appens anonyma räknare (kommunnotis visad|oppnad|vakt_efter:<slag>, DECISIONS #1141). Samma lista som i
// app-raknare/index.ts; provet i test/app-push.test.ts håller dem lika. Slaget är detsamma för alla i utskicket.
export const NOTISORD = ["halka", "frysrisk", "period_start", "paminnelse", "period_slut", "smhi", "ny_kommun"] as const;
export type Notisord = typeof NOTISORD[number];

// Slaget ur kommunvarningens rad (kv, null när utskicket inte har någon). Notisen till den som kommit till en ny kommun går till en
// enda telefon och har ingen rad (kommunvarning_ny_kommun, sql/183). null = ett utskick för hand: det räknas inte.
export function notisord(u: Pick<Utskick, "slag" | "enhet" | "varfor">, kv: { warning_id: number | string; ord: string } | null): Notisord | null {
  if (u.slag !== "varning") return null;
  if (kv) return Number(kv.warning_id) > 0 ? "smhi" : NOTISORD.find((o) => o === kv.ord) ?? null;
  return u.enhet && u.varfor ? "ny_kommun" : null;
}

// Rutan som en varning öppnar (notisflödet, sql/183, DECISIONS #1116): varför notisen kom och vad som händer sen. Samma för alla
// i utskicket, och ingenting om föraren. Bara på en varning som bär dem.
function ruta(u: Utskick): Record<string, string> {
  if (u.slag !== "varning") return {};
  const r: Record<string, string> = {};
  if (u.varfor) r.varfor = u.varfor;
  if (u.sen) r.sen = u.sen;
  if (u.ord) r.ord = u.ord;
  return r;
}

// Ett utskick som riktas efter var telefonen har varit (en kommun eller ett län) går bara till den som har reglaget Varningar
// inom kommunen på (DECISIONS #1032; kolumnen kommunvarning, sql/154). Ett utskick till en enda telefon (provet) och ett till
// alla riktas inte efter kommunen och berörs inte.
export function kraverKommunval(u: Pick<Utskick, "kommun" | "lan">): boolean {
  return u.kommun != null || u.lan != null;
}

// Det Apple tar emot. Ingenting om föraren: rubriken, texten och slaget, som är desamma för alla i utskicket. Slaget säger
// appen vad ett tryck öppnar (DECISIONS #926), och ett erbjudande bär också partnerns namn och länk till bladet i appen.
export function apnsKropp(u: Utskick): string {
  const erbj = u.slag === "erbjudande" ? { partner: u.partner, lank: u.lank } : {};
  return JSON.stringify({ aps: { alert: { title: u.rubrik, body: u.text }, "thread-id": `halkvakt.${u.slag}` }, slag: u.slag, ...erbj,
    ...ruta(u) });
}

// Det Google tar emot för en Android-telefon (Firebase Cloud Messaging, HTTP v1; DECISIONS #941, #1033). Ingenting om föraren.
// Bara data och ingen färdig notis: då visar Android den inte själv, utan appen får meddelandet och avgör (Kommunnotis.kt):
// aldrig en notis medan vakten går (DECISIONS #923). Hög prioritet, så att meddelandet kommer fram också när telefonen vilar.
// Fälten är text, som FCM kräver. Ett erbjudande bär partnerns namn och länk, som hos Apple.
export function fcmKropp(u: Utskick, adress: string): string {
  const data: Record<string, string> = { slag: u.slag, rubrik: u.rubrik, text: u.text, ...ruta(u) };
  if (u.slag === "erbjudande") {
    if (u.partner) data.partner = u.partner;
    if (u.lank) data.lank = u.lank;
  }
  return JSON.stringify({ message: { token: adress, data, android: { priority: "high" } } });
}

// En adress som Google säger inte finns längre (appen avinstallerad, eller adressen bytt) tas bort ur app_enhet. Ett fel i
// vårt eget anrop (INVALID_ARGUMENT), en nekad nyckel eller ett fel hos Google rör inte adressen.
export function dodFcmAdress(status: number, kod: string | undefined): boolean {
  return status === 404 || kod === "UNREGISTERED";
}

// Anspråken i den signerade begäran om en åtkomstnyckel hos Google, ur tjänstekontots e-postadress. En timme, som Google tillåter.
export function fcmAnsprak(epost: string, nu: number): Record<string, string | number> {
  return { iss: epost, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: nu, exp: nu + 3600 };
}

// En notisadress som Apple säger är död tas bort ur app_enhet. Allt annat är ett fel hos oss eller hos Apple, och adressen står kvar.
export function dodAdress(status: number, reason: string | undefined): boolean {
  return status === 410 || (status === 400 && (reason === "BadDeviceToken" || reason === "DeviceTokenNotForTopic"));
}

// Apple refuses a provider token replaced more often than every 20 minutes and accepts one for up to 60 (DECISIONS #1136). A stored
// token is reused while it is younger than 40 minutes, so it is replaced at most every 40 and is never shown older than 41 (a call
// runs for under a minute). A token stamped in the future (a clock that jumped) is not reused.
export const NYCKEL_SEK = 40 * 60;
export function nyckelDuger(iat: number, nu: number): boolean {
  return nu >= iat && nu - iat < NYCKEL_SEK;
}

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const b64urlText = (s: string) => b64url(new TextEncoder().encode(s));
export const b64urlBytes = b64url;

// Nyckelfilens innehåll (PEM) till de råa byten som WebCrypto vill ha.
export function pemTillDer(pem: string): Uint8Array {
  const b = atob(pem.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, ""));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
