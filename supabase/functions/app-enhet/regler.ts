// APP-ENHET, reglerna (DECISIONS #917, #1031). Ren kod utan import, så att samma regler prövas i test/app-enhet.test.ts.
// Det enda appen får skicka: {id, app, kommun, token?, erbj?, kommuner?, varn?}. Allt annat avvisas, så att formen är skyddet (som app-raknare).
// kommuner (#1031): koderna för de kommuner telefonen varit i de senaste 90 dygnen, högst tio. Bara koder: ingen dag, ingen tid
// och ingen ordning tas emot. null när appen inte skickar fältet (ett äldre bygge, där föraren inte sagt ja till listan).
// varn (#1032): reglaget Varningar inom kommunen. Falskt = kommunen delas, men ingen notis om kommunen skickas. Ett bygge utan
// reglaget skickar inte fältet, och då gäller förarens ja till varningen: sant.
export const MAX_BYTES = 1024;
export const MAX_KOMMUNER = 10;
// Länskoderna (kommunkodens två första siffror). 02, 11, 15 och 16 finns inte.
const LAN = new Set(["01", "03", "04", "05", "06", "07", "08", "09", "10", "12", "13", "14", "17", "18", "19", "20", "21", "22", "23", "24", "25"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TOKEN = /^[A-Za-z0-9:_-]{32,512}$/;   // APNs: 64 hex; FCM: omkring 160 tecken med kolon, streck och understreck

export type Enhet = { id: string; app: "ios" | "android"; kommun: string; token: string | null; erbj: boolean; kommuner: string[] | null; varn: boolean };

export function lasId(d: unknown): string | null {
  const id = (d as { id?: unknown })?.id;
  return typeof id === "string" && UUID.test(id.toLowerCase()) ? id.toLowerCase() : null;
}

// Null när något inte stämmer. Ett okänt fält fäller anropet: appen ska inte kunna skicka mer än beslutet säger.
export function lasEnhet(d: unknown): Enhet | null {
  if (typeof d !== "object" || d === null || Array.isArray(d)) return null;
  const o = d as Record<string, unknown>;
  if (Object.keys(o).some((k) => !["id", "app", "kommun", "token", "erbj", "kommuner", "varn"].includes(k))) return null;
  const id = lasId(o);
  const app = o.app === "ios" || o.app === "android" ? o.app : null;
  const kod = (k: unknown): k is string => typeof k === "string" && /^[0-9]{4}$/.test(k) && LAN.has(k.slice(0, 2));
  const kommun = kod(o.kommun) ? o.kommun : null;
  if (!id || !app || !kommun) return null;
  if (o.token !== undefined && o.token !== null && !(typeof o.token === "string" && TOKEN.test(o.token))) return null;
  if (o.erbj !== undefined && typeof o.erbj !== "boolean") return null;
  if (o.varn !== undefined && typeof o.varn !== "boolean") return null;
  let kommuner: string[] | null = null;
  if (o.kommuner !== undefined) {
    if (!Array.isArray(o.kommuner) || o.kommuner.length > MAX_KOMMUNER || !o.kommuner.every(kod)) return null;
    // Den senaste kommunen hör alltid till listan, och en kod står där en gång.
    kommuner = [...new Set([kommun, ...(o.kommuner as string[])])].slice(0, MAX_KOMMUNER);
  }
  return { id, app, kommun, token: (o.token as string | null | undefined) ?? null, erbj: o.erbj === true, kommuner, varn: o.varn !== false };
}
