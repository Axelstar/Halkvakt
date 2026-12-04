// RESTIDERNAS MÄTTID (DECISIONS #1042, kort #699; Bengt 4/12: "Ja gör lagningen"). LÄS-ONLY mot Trafikverkets öppna API just nu,
// räknat. Ingenting sparas, ingenting byggs, inget når appen.
// Trafikverket slutar uppdatera TravelTimeRoute 1/2 2027 och tar sedan bort datamängden. Favoriternas rapport hämtar MeasureTime men
// läser den inte, så en fryst restid skulle visas som färsk. Gränsen för hur gammal en restidssträcka får vara sätts ur den här
// mätningen, enligt regeln som är förregistrerad i #1042: 30 min om 99:e percentilen av åldern är under 15 min, annars dubbla 99:e
// percentilen avrundad uppåt till hela fem minuter.
// Två svar med två minuters mellanrum: det första ger åldern per sträcka, det andra hur många sträckor som fick en ny mättid emellan.
// Kör: vagarbeten-matning.yml med inmatningen skript = den här filen. TRAFIKVERKET_API_KEY krävs.

const KEY = process.env.TRAFIKVERKET_API_KEY;
const URL = "https://api.trafikinfo.trafikverket.se/v2/data.json";
const TAK = 20000;
const PAUS_MS = 120_000;

async function hamta(): Promise<{ rader: any[]; nu: number }> {
  const inc = ["Id", "Name", "TravelTime", "FreeFlowTravelTime", "TrafficStatus", "MeasureTime"].map((f) => `<INCLUDE>${f}</INCLUDE>`).join("");
  const q = `<REQUEST><LOGIN authenticationkey="${KEY}"/><QUERY objecttype="TravelTimeRoute" schemaversion="1.6" namespace="road.trafficinfo" ` +
    `limit="${TAK}">${inc}</QUERY></REQUEST>`;
  const r = await fetch(URL, { method: "POST", headers: { "Content-Type": "text/xml" }, body: q });
  const nu = Date.now();
  const body = await r.text();
  if (!r.ok) throw new Error(`TravelTimeRoute ${r.status}: ${body.slice(0, 400)}`);
  const rader = JSON.parse(body)?.RESPONSE?.RESULT?.[0]?.TravelTimeRoute ?? [];
  if (rader.length >= TAK) console.log(`mätt: TAKET ${TAK} NÅTT — talen är ofullständiga`);
  return { rader, nu };
}

const percentil = (s: number[], p: number) => s.length ? s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] : NaN;
const min1 = (x: number) => x.toLocaleString("sv-SE", { maximumFractionDigits: 1 });

async function main(): Promise<number> {
  if (!KEY) { console.error("TRAFIKVERKET_API_KEY not set"); return 1; }
  const a = await hamta();
  console.log(`mätt: svaret ${new Date(a.nu).toISOString()}: ${a.rader.length} sträckor`);

  // Åldern per sträcka i minuter. Saknad eller oläslig tid och tid mer än två minuter fram räknas för sig, inte som ålder.
  const aldrar: { namn: string; min: number }[] = [];
  let saknas = 0, olaslig = 0, framtid = 0, utanTid = 0;
  const status = new Map<string, number>(), tider = new Map<string, number>();
  for (const r of a.rader) {
    const s = String(r.TrafficStatus ?? "(saknas)"); status.set(s, (status.get(s) ?? 0) + 1);
    if (!Number.isFinite(Number(r.TravelTime))) utanTid++;
    if (r.MeasureTime == null || r.MeasureTime === "") { saknas++; continue; }
    const t = Date.parse(r.MeasureTime);
    if (!Number.isFinite(t)) { olaslig++; continue; }
    tider.set(r.MeasureTime, (tider.get(r.MeasureTime) ?? 0) + 1);
    const min = (a.nu - t) / 60000;
    if (min < -2) { framtid++; continue; }
    aldrar.push({ namn: String(r.Name ?? r.Id).slice(0, 60), min });
  }
  const s = aldrar.map((x) => x.min).sort((x, y) => x - y);
  console.log(`mätt: MeasureTime saknas ${saknas} · oläslig ${olaslig} · mer än 2 min fram ${framtid} · TravelTime saknas ${utanTid}`);
  console.log(`mätt: åldern i minuter (${s.length} sträckor): min ${min1(s[0])} · median ${min1(percentil(s, 0.5))} · p90 ${min1(percentil(s, 0.9))} · ` +
    `p99 ${min1(percentil(s, 0.99))} · max ${min1(s[s.length - 1])}`);
  for (const g of [5, 15, 30, 60, 24 * 60]) console.log(`mätt:   äldre än ${g} min: ${s.filter((x) => x > g).length}`);
  const topp = [...tider].sort((x, y) => y[1] - x[1])[0];
  console.log(`mätt: ${tider.size} olika mättider; den vanligaste bärs av ${topp?.[1] ?? 0} sträckor (${topp?.[0] ?? "–"})`);
  console.log(`mätt: TrafficStatus: ${[...status].sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join(" · ")}`);
  console.log("mätt: de fem äldsta:");
  for (const x of [...aldrar].sort((p, q) => q.min - p.min).slice(0, 5)) console.log(`mätt:   ${min1(x.min).padStart(8)} min  ${x.namn}`);

  // Regeln ur #1042, räknad här så att gränsen inte väljs efter att talen lästs.
  const p99 = percentil(s, 0.99);
  const grans = p99 < 15 ? 30 : Math.ceil((2 * p99) / 5) * 5;
  console.log(`mätt: gränsen enligt #1042: ${grans} min (p99 ${min1(p99)} min ${p99 < 15 ? "< 15" : ">= 15"})`);

  // Andra svaret: hur många sträckor fick en ny mättid på två minuter?
  await new Promise((r) => setTimeout(r, PAUS_MS));
  const b = await hamta();
  const fore = new Map(a.rader.map((r) => [String(r.Id), String(r.MeasureTime ?? "")]));
  let nya = 0, samma = 0, borta = 0;
  for (const r of b.rader) {
    const f = fore.get(String(r.Id));
    if (f === undefined) continue;
    if (f === String(r.MeasureTime ?? "")) samma++; else nya++;
  }
  for (const id of fore.keys()) if (!b.rader.some((r: any) => String(r.Id) === id)) borta++;
  console.log(`mätt: andra svaret ${new Date(b.nu).toISOString()}: ${b.rader.length} sträckor; ny mättid ${nya} · samma ${samma} · borta sedan första ${borta}`);
  return 0;
}

main().then((k) => process.exit(k), (e) => { console.error(String(e)); process.exit(1); });
