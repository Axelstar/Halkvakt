# Väntelägen och tysta lägen i Halkvakt — genomgången 1/12 2026

Bengt 1/12: *"gå igenom systemets övriga flöden och leta efter lägen som får vänta eller saknas utan gräns"*. Felklassen är densamma
som i kort #685, där driftkontrollen stod på *väntar* i 16 dygn utan att någon fick veta det. Ett läge räknas som fynd när ett resultat,
en fil, en mätning, en dom eller en körning kan vänta, saknas, hoppas över eller bli gammal, och något av följande gäller:
- (a) ingen gräns för hur länge;
- (b) ingen människa får veta när gränsen passeras.

**Metod.** Fyra läsare gick igenom var sitt område på main (cbb91621). De bara läste och ändrade ingenting:
1. kuvösen, småvägsrösten och kandidaten;
2. grindarna, domarna och rapporterna;
3. Supabase och databasen;
4. inmatningen, publiceringen och apparna.

Claude prövade sedan själv varje HÖG-fynd mot koden, och där det gick mot läget i drift. Kolumnen *Prövat* säger hur.
- **Prövat** betyder att Claude har läst koden själv.
- **Läsarens** betyder att det är läsarens läsning och att Claude inte har prövat den.

Ett av läsarnas påståenden höll inte och är struket (se slutet).

Ungefär 235 filer lästes helt eller delvis. Läsarna hoppade över engångsflödena för rekognosering, de genererade buntarna och en del
SQL-filer, som bara söktes igenom.

## Redan rättat i dag

| Fynd | Vad | Läge |
|---|---|---|
| Kort #685 | Uppföljningen gick före P-II:s fil, och larmet läste bara dygnet som väntade | i drift (PR #1999, pulsklockan 13.36) |
| Fel i rättelsen | GitHub-reserven startar 8–13 h sent. Efter midnatt hade den skrivit dygnet före filen | PR #2001, väntar på Bengts ord |

## HÖG — en varning till förare, en dom eller en mätning kan bli fel eller utebli tyst

| # | Läget | Vad som blir tyst | Gräns / larm | Prövat |
|---|---|---|---|---|
| H1 | Den långsamma vakten och trenden i `ingest-live` fångar sina fel och svarar ändå `ok: true` (`index.ts:95-113`, `:125`). 2xx-svar raderas (`sql/051:57`). | Faller `langsam_vakt()` tystas inga trasiga givare efter 3 h, och givare som Ö Ljungby ger falska is- och brovarningar igen. Faller trenden försvinner efterhalkans betavarning. En tom tabell ser ut som lugnt väder. | Ingen. Datavakterna känner bara igen orden "ej läsbar". | Prövat: koden; ingen vakthundskontroll läser fälten |
| H2 | SMHI:s vintervarningar i `meta.json` begränsas till tre (`LIMIT 3`) **innan** havsvarningarna filtreras bort (`publish/map-core.ts:274-278`). | halkvakt-larm postar inte isvarningen. MCP svarar "SMHI har ingen varning som rör väglaget". Webben saknar den. Appen påverkas inte. | Ingen. | Prövat: koden, och **pågår nu**: meta.json 10.30 UTC bär tre "Medelvind till havs" |
| H3 | Den nya kandidatens timflöde gör läget TRASIG (del A lyckades, PH saknas) grönt med `exit 0` (`ny-kandidat-timme.yml:90-100`). Den frysta kandidatens flöde gör det rött. | Efter två timmar faller talande timmen tillbaka till den frysta, som inte har storstädernas punkter, och storstäderna tystnar. Vakthundens 3c jämför då 0 mot 0 och larmar inte. | Ingen. Veckorapporten visar det en vecka sent. | Prövat: koden. Pågår inte (läsaren: inga TRASIG på 60 körningar) |
| H4 | `kuvos-stad` startas av `workflow_run` och ligger därför utanför mätvakten, som bara tar flöden med cron eller puls. Storstädernas PH-steg är `continue-on-error` och ger bara `::warning::`. | Stadsmiljöns PH, P-II:s filer och storstädernas PH kan saknas i dygn. | Ingen. #1999 täcker bara P-II:s dygnsfil. | Prövat: mätvakten. Pågår inte |
| H5 | Supabases egna `halkvakt-*`-jobb har ingen vakt. Vakthunden läser bara `puls-%` och livemotorns jobb. | `olycksfacit` fångar bara olyckor yngre än 12 h, `olycksfacit-drift` bara de senaste 6 h och kandidatloggen `kandidat_live` (raderas efter 6 h). Står ett jobb still längre än så går olyckorna eller timmarna förlorade för gott. Ärendejobben, vägen ut till en människa, saknar också vakt. | Ingen. | Prövat: vakthundens två jobbfrågor |
| H6 | Mätningar som läser driften längre bakåt än de 14 dygn den bär. Väderraderna raderas efter 14 dygn (`sql/044`, oförändrat i 072). | **SMHI-provet varje måndag** säger "60 dygn bakåt" men räknar på ~14. **Tystnadsfelets dom** räknar 30 dygn som 14, och äldre missar blir "okänd". Likadant `cell-matning` (60), `anomalin` (60), `smhi-forstarkaren-steg0` (30) och `vardevakten` (30). | Ingen. Grindarna löste det med det tillfälliga arkivet (#513), men dessa gör det inte. | Prövat: smhi-prov.ts och tystnadsfelet.ts mot raderingen |
| H7 | `ingest/hinken.ts` gör "filen saknas" och "hinken svarar inte" (403, 500, timeout) till samma kod 3 (`curl()` ger null). | Avbrottsprovningen landar i "inga resor i hinken" och exit 0, så dygnet prövas aldrig. Stationsfukten räknar tyst på färre filer. Timreserven tror att filen saknas. Flödenas skydd "hinken svarade inte" kan aldrig nås. | Ingen. | Prövat: koden |
| H8 | Skuggmotorn läser inte svaret när den skriver till `shadow_log_c`, `forsprang_log` och grannländerna. Vakthunden ser bara huvudkörningen. | Underlaget till försprångets dom (FS) och väg C kan saknas tyst upp till en månad. | Fristerna `fs-underlag-1-1` och `-1-2` når en människa först 1/1 och 1/2. | Läsarens |
| H9 | Kamerafacit V2/V3 har ingen egen vakt. Vakthunden ser den senaste filen i hela hinken, och skuggmotorns bilder håller den nöjd. | Tystnadsstickprovet V3 och frysriskbilderna V2, som ska döma i mars, kan saknas. | Fristen `bildfacit-beslut` 1/2, sent och indirekt. | Läsarens |
| H10 | Stadsmiljöns dygn väntar på alla fem körningarna inom tre dygn och har ingen regel för när väntan ska ta slut, som P-II har. | Ett dygn som glider ur fönstret bedöms aldrig, och mätdygnet för stadsmiljöns dom (B i storstäderna) försvinner. | Inget förrän domfilen 1/4. | Läsarens. **Har hänt** 19/11; kuvos-smavags reserv räddade dygnet |
| H11 | Radarfilen kring stationerna i uppföljningen: läsfel ger bara `::warning::`, och efter tre morgnar har databasen gallrat raderna. | Driftkontrollen räknar ett dygn utan radarfil som torrt, och ett "över larmgränsen" kan utebli. | Ingen (#1999 gäller P-II-filen). | Läsarens. Låg sannolikhet |

## MEDEL — en rapport, en uppföljning eller ett ärende blir tyst

| # | Läget | Prövat |
|---|---|---|
| M1 | **Värdevakten** hittar fält som inte får bära en mätning men avslutas med 0 och skriver inget ärende. 30/11 (46378014002) flaggades fem fält: `surface_grip` (kvalitetstavlans friktion), `wind_gust_ms` och `visibility_m` (W-A), `weather_latest.visibility_m` och `radar_precip.rate_max_mmh`. | Prövat: koden och körningen |
| M2 | **Domlarmet** tiger när en dom går till OAVGJORT eller SPÄRRAD, och när ett utfall kommer tillbaka (ett stängt ärende räknas). Kodgrinden C har varit SPÄRRAD i 35 dygn utan frist; beslutet om kort #52 väntar utan slut. | Läsarens |
| M3 | **Frostmätningarnas svar** (overgangar-steg0, var 2:a dygn) står bara i Actions-sammanfattningen. Flödet har inget domlarm, och `vindsikt-steg0` kan aldrig släppa utan det tillfälliga arkivet (B4-93). | Läsarens |
| M4 | **Dygnsaggregaten** (`sasongsfacit`, `sasongsfacit-stad`, `lagesfilen`) räknar bara gårdagen. Ett missat dygn blir ett permanent hål, och `sasongsfacit-stad.ts` avbryter då, så storstädernas avsnitt i veckorapporten faller resten av säsongen. | Läsarens |
| M5 | **Arkivexportens larm** ser inte en ensam tabell som står still (gränsen är fler väntande dygn än antalet tabeller), och den egna gallringen raderar efter 14 dygn. Sena rader efter dygnets export exporteras aldrig. | Läsarens |
| M6 | **Olycksfacits dygns- och veckoärende** väntar utan slut så länge Trafikverket fortsätter att ändra en olycka. | Läsarens |
| M7 | **Mätvakten** tappar flöden som stängs av i GitHub (`state === "active"`) och flöden vars YAML inte går att läsa. Den räknar också PR-körningar, så att fristvaktens schema kan stå still utan att det syns. | Läsarens |
| M8 | **Kopiorna i hinken** går inte att hämta för kandidat_skugga, kandidat_station, stadsloggen, fuktskuggan och trend_*, samma mönster som domloggen (#1008). Ett gallrat dygn i storstädernas säsongsfacit blir aldrig räknat. | Läsarens |
| M9 | **Vakthundens egna kontroller** för databasens storlek, lagringen (90 %-larmen), arkivvakten, gränssnapshoten, fältgolvet och grannarkiven tystnar vid vilket fel som helst, inte bara när tabellen saknas. | Läsarens |
| M10 | **Sammanslagna funktionsändringar som inte deployats.** Gäller `app-raknare` (f7eb5388, Androids `start_nekad`) och `olycksfacit` (cdf7adf1). Ingen vakt jämför driften med main. | Läsarens (en deploy från terminalen syns inte i Actions) |
| M11 | **Reels-mätningen** har fallit i varje körning sedan 4/11 (`continue-on-error`, behörighet som saknas i Meta). Ingen av 27 reels har statistik. | Läsarens, med loggen 46585272902 |
| M12 | **Radarns komposit** prövas inte på ålder. Står SMHI:s listning still läses det som torrt, och stadstabellerna har ingen egen vakt. | Läsarens |
| M13 | **Storstädernas skuggmätningar** (MET:s fukt, stadsloggen, stadens fuktskugga) faller bara med `::warning::` och gallras efter 48 h. | Läsarens |

## LÅG

- Favoritprovets del 1–3 kan stå still medan vakten ser grönt.
- Nyckelkalendern tystnar när utgångsdatumet saknas.
- `app-push` har ingen schemaläggare.
- Kvalitetstavlan räknar bara om två dygn.
- Källbevakningen kan hoppa över en INSTABIL källa för alltid.
- Tre flöden saknar `shell: bash`, så `tee` äter felet.
- Larmärenden utan mottagare (sidorna, healthcheck).
- V-B2 väntar för alltid.
- Polisens viltdata kan sluta tyst.
- Norges nederbördstyp har aldrig lästs (0 av 476 stationer).
- App Store-raderna: 404 räknas som noll.
- Danmark räknas som synkat med noll stationer.
- X-mätningen går bara måndag morgon.
- Morgonreelen är torrkörning utan slutdatum.
- Vägnummer för nya punkter kräver knappen.
- Stadsmiljöns dygn bedöms en gång, 37 minuter efter midnatt.
- Identitetsprovet §6 d hoppas tyst.
- Stationsfuktens reserv hamnar på udda timmar.
- Olyckornas omräkningsfönster saknar påminnelse.

## Vad som går igen

Nästan alla fynd har en av tre former:
1. **Ett fel som fångas och blir grönt**: `ok: true`, `exit 0`, `continue-on-error`, `::warning::`. Ingen läser varningar i Actions, och ett grönt flöde ser friskt ut.
2. **En vakt som ser fel sak**: senaste filen i hela hinken, huvudkörningen i stället för den del som står still, 0 mot 0, cron men inte `workflow_run`.
3. **Ett fönster utan påminnelse**: data gallras efter N dygn eller timmar medan läsningen eller domen behöver längre, eller så räknas ett dygn bara en gång.

## Struket

En läsare påstod att den snabba kandidaten läser ett annat par (`kandidat_par`) än timvärdet, eftersom paret skulle skilja sig mellan
`kuvos/kandidat-2027-28.json` och `-t4.json`. Det stämmer inte. `lasPar` läser `par.W` och `par.L_km`, och nyckeln `par` är identisk i
båda filerna (prövat utan att talen skrevs ut). Andra nycklar skiljer sig, men de läses inte av `skriv-par`.

## Förslag till ordning (Bengts val)

1. **H2** (SMHI-varningarna): en rad SQL, och den pågår nu.
2. **H1** och **H3**: varningar till förare kan tystna eller bli falska utan larm.
3. **H5** och **H4**: vakthunden bevakar Supabases egna jobb och flödena som startas av andra flöden.
4. **H6**: mätningarna läser det tillfälliga arkivet som grindarna, eller säger hur många dygn de faktiskt räknade.
5. **H7**: hinken skiljer "saknas" från "svarar inte".
6. Resten i en andra omgång, där **M1** (värdevaktens ärende) och **M2** (domlarmet) är billigast.
