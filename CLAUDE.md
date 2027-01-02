# CLAUDE.md — Halkvakt (working title)

## 1. Think Before Coding
Don't assume. Don't hide confusion. Surface tradeoffs.
- State assumptions explicitly; if uncertain, ask rather than guess.
- Present multiple interpretations when ambiguity exists; don't pick silently.
- Push back when a simpler approach exists. Stop and name what's unclear when confused.

## 2. Simplicity First
Minimum code that solves the problem. Nothing speculative.
- No features beyond what was asked. No abstractions for single-use code.
- No unrequested "flexibility"/"configurability". No error handling for impossible cases.
- If 200 lines could be 50, rewrite. Test: would a senior engineer call it overcomplicated?

## 3. Surgical Changes
Touch only what you must. Clean up only your own mess.
- Don't "improve" adjacent code, comments, or formatting. Don't refactor what isn't broken.
- Match existing style. Mention unrelated dead code; don't delete it.
- Remove imports/vars/functions YOUR change orphaned; leave pre-existing dead code alone.
Test: every changed line traces directly to the request.

## 4. Goal-Driven Execution
Define success criteria. Loop until verified.
- "Fix the bug" → "write a failing test that reproduces it, make it pass."
- Multi-step work: brief plan, each step with its verify check.

## Project-Specific Rules

**Product invariants (violating these is a bug, not a style issue):**
- No user location, GPS trace, or movement data may ever leave the device AUTOMATICALLY.
  Matching happens on the phone against downloaded snapshots. The beta test's facit answers and misses are gone from the
  apps (Axel 4/12: iPhone DECISIONS #1041 from 0.4.3 (94), Android DECISIONS #1044 from 0.4.3 (93); they were #267/#379); the answers already collected stay on the server until the
  deletion promised for 31/5 2027 (sql/120). What is transmitted is, since 1/11 (DECISIONS #772, Axel and Bengt), the
  anonymous counter: one word per event
  (`{h, v, app, ver, k}` to `app-raknare`; the six areas since DECISIONS #787: the way in, active days, the guard session,
  the warnings, settings changed and what went wrong — the value list lives in `supabase/functions/app-raknare/index.ts`;
  since DECISIONS #1081 (Axel 9/12), the way in also carries the steps of the introduction and the choices when it is first
  completed — location, notifications and the yes or no to kommundata — each with the introduction's version number;
  since DECISIONS #1138 (Axel 15/12) the active days also carry `aktiv_period` vecka|manad, once per calendar week and month the
  guard ran, so that different phones can be counted without an id;
  since DECISIONS #1141 (Axel 17/12) also `kommunnotis`: that a kommun notice was shown, opened, held while the guard
  ran (Android) or followed by a guard start within two hours, with the kind of notice and never the kommun, and the switch
  *Varningar inom kommunen* among the settings;
  since DECISIONS #1162 (Axel 18/12, Android) the way in also carries `intro_steg` hoppad | tillbaka | aktivitet_ja|nej |
  enheter_ja|nej and `sjalvstart_pa` once per phone;
  since DECISIONS #1165 (Axel 19/12, Android) also `start_vag` (the way behind a start that is not a plain hand start:
  overgang | avlasning | bluetooth | ring | omstart | notis), `start_nej` (a refused attempt: way_reason, reason sparr |
  plats | annat), `efter_nej` (time from the first no to the next start in four buckets: under1 | 1-5 | 5-30 | ingen; the
  time of the no stays on the phone) and `ring` (lagd | kom | fel); since DECISIONS #1167 (Axel 19/12, Android) at the day's
  first self-start also `oppnad_sedan` (the maker in two classes, samsung | annan, and the days since the app was last on screen in
  the buckets 0-3 | 4-16 | 17-90 | over90; the time stays on the phone) and `vila` (Android's hibernation av | pa | saknas);
  since DECISIONS #1185 (Android, from the version after 0.4.6) also `sjalvstart_notis` (visad | tryckt | pa_efter: the notice about
  the self-start after an update was shown, it was tapped, and the self-start was turned on after the tap);
  since DECISIONS #1193 (Android, from 0.4.8 (110)) also `sjalvstart_vecka` (ny | tidigare, then startad | signal |
  ingen: once per phone, what the first seven days with the self-start on gave), and this is the one time the counter's queue is
  sent with the app closed: one job seven days after the self-start was turned on, never while the guard runs;
  since DECISIONS #1201 (Android, from the version after 0.4.8) also `avbrott`: for a guard session that never got its end, Android's own
  reason as one of seventeen words (memory, crash, force stop, update, the phone restarted …; the list lives in `Avbrottsskal.kt`)
  and how long the guard was gone in four groups of minutes (under 1, 1–5, 5–30, over 30; DECISIONS #1211),
  never Android's text about it or its time; since DECISIONS #1210 (same version) also `avbrott_dygn`: once per phone and day, after the
  day is over and only if there were any, how many of its guard sessions were interrupted, in four groups (1, 2–4, 5–9, 10 or more)),
  counted as one row per day, app, app version, cohort (new or existing install), event and value — no id, no time finer
  than the day, no position and no distance: a guard session is only its start method, its length in four buckets and how
  it ended. Always on and stated in integritet.html (variant A). One exception since 14/11 (Axel, DECISIONS
  #870, #872), on iPhone: the start page and a planned trip show Apple's map (the planned trip drew the route on its own outline of Sweden in
  0.4.1 (68)–(70), DECISIONS #930, and is back on Apple's map from (71): Apple's terms allow their route only on their map, DECISIONS #933), so MapKit fetches map tiles from Apple for the
  area shown without the driver pressing anything, and when the driver searches an address, or saves or opens a saved searched trip
  (DECISIONS #985, #986), the search text, the driver's position and the destination go to Apple — never to Halkvakt. Stated in integritet.html and next to the map and the search.
  The same on Android since 21/11 (Axel, DECISIONS #941, #943), from 0.4.1 (72), with Google in Apple's place: when the driver searches
  an address in Planera resa the search text goes to Google, when the driver picks a suggestion the driver's position and the
  chosen place go to Google, and the map on the planned trip fetches map tiles from Google for the area along the route —
  never to Halkvakt, and nothing before the driver searches. From the build after 0.4.3 (86) (Axel 29/11, DECISIONS #997) the same
  goes to Google when the driver opens a saved searched trip (the driver's position and the place's id, and for a trip saved both
  ways the saved address the trip was saved from), and when the driver saves one the driver's position goes to the phone's own
  address service (android.location.Geocoder, Google's on a phone with Google Play) to get the street address. Never coordinates
  in the saved trip, never the route. Stated in integritet.html and next to the search and the map.
  And on Android from the build after 0.4.3 (86) (Axel 29/11 on Bengt's proposal, DECISIONS #998): when the app is opened and the
  guard is not running, Google Play's in-app update library asks Google Play whether a newer version exists — Google Play gets the
  device's metadata, the app's version and the list of installed modules, without the driver pressing anything. Never to Halkvakt.
  And the start page on Android shows Google's map of the area around the driver from the same build (Axel 29/11, DECISIONS
  #1000), as the iPhone start page shows Apple's: the map fetches map tiles from Google for the area shown without the driver
  pressing anything, when the app is open, location is allowed and the guard is not running. Never to Halkvakt.
  From 0.4.3 (94) (Axel 4/12, DECISIONS #1045) the Android start page also shows Google's map when location is NOT allowed (or only
  approximate): then it is always the same fixed view of the whole of Sweden, with the halka stretches every phone downloads, and
  the map fetches tiles from Google for that fixed view without the driver pressing anything. No position is read for it, and the
  view is never worked out from the device. Never to Halkvakt.
  One more exception since 20/11 (Axel and Bengt, DECISIONS #917, #918), on iPhone, first only in TestFlight builds and from
  the build after 0.4.3 (94) in App Store builds too (Axel 4/12, DECISIONS #1054): after the driver's yes on its own screen, `{id, app, kommun, erbj, token, kommuner, varn}` goes to `app-enhet` — a random id made in the
  app, the code of the municipality the phone was last in (worked out on the phone, `Kommunkarta`), the choice about offers, and, once the driver has allowed notifications,
  the address Apple gives the app for sending a notification to that phone (DECISIONS #924). Since 2/12 (Axel, DECISIONS #1031) also
  `kommuner`: the codes of the municipalities the phone has stood in during the last 12 months (365 days, DECISIONS #1041:
  halka is seasonal, and with 90 days the list emptied over the summer), at most ten, codes only (no day, no time,
  no order; the server sets the day), and only after a yes to the question that says so. Since 3/12 (Axel and Malin, DECISIONS #1032) also
  `varn`: whether the driver's switch *Varningar inom kommunen* is on, true or false, so that the server sends no municipality notice when it is off. Never
  coordinates, never a trip; sent only while the car stands still; one row per id plus one row per municipality in the list, deleted by
  *Radera min data* or after 12 months (365 days, sql/155). `Platsdelning.tillaten` is true in every build; `Platsord.testbygge` now only keeps the self-start log to TestFlight. The same on Android from the build after
  0.4.3 (87) (Axel 3/12, variant 2, DECISIONS #1033), first only in a test build and from 0.4.3 (95) in the public release too (Axel 4/12 19.30, DECISIONS #1053): after the driver's yes, `{id, app, kommun, erbj, kommuner, varn, token}`
  goes to `app-enhet` (the same list of at most ten codes, kept on the phone for 12 months from 0.4.3 (93) (DECISIONS #1044), `varn`, the toggle *Varningar inom kommunen*, and, once the driver has allowed
  notifications, the address Google gives the app for sending a notification to that phone: Firebase Cloud Messaging, DECISIONS #941,
  #978; Firebase registers the app with Google only after the yes, and the app carries no Analytics). The gate is `BuildConfig.PLATSDELNING_TILLATEN`: true in a release build unless it is built
  with `-Phalkvakt.platsdelning=false`, so the Play build asks and, after the yes, sends; a debug build asks and shows the screens
  but sends nothing (`Platsdelning.kt`). Rewritten 20/9 by Axel
  (DECISIONS #264) because the old wording ("Full stop") became untrue on 16/9 when S4 shipped, and
  stayed in four documents for four days. Change what the app sends ⇒ this line, the Play Data Safety
  file, integritet.html in the map repo and the product book change in the SAME commit.
- Alert copy must never overstate the data: segment sources (RoadCondition) may say
  "on the road ahead"; point sources (weather stations) say "framöver", never a distance
  the data doesn't support.
- Alert discipline: priority A3>A1>A2>A4>A5>K (K = kandidatens betavarning, always last so it can never silence
  another warning — DECISIONS #577; and silent for 2 min after the A1 warning for the same stretch — #581) picks ONE winner per step, lower dropped —
  never queued. Within 10 s of an utterance only a MORE important hazard may speak
  (priority-aware cooldown, kort #127 13/9 — replaced the blind 45 s that silenced ice
  20 s behind a camera, v23). Same hazard never repeated within 10 min / 5 km; slippery stretches whose lines lie within
  500 m are one hazard for this rule (the halka zone, kort #360, DECISIONS #621, #624, v48–v50). Covered by
  tests in `engine/vectors/` — never weaken a vector to make a build pass. The cadence is
  MEASURED, not assumed: skuggrapportens `takt` (tätaste följd, följder inom 60 s) is where
  any cap must come from (Bengt 16/9, DECISIONS #200).
- Silence is a feature. When in doubt, don't alert.
- Driven routes are saved only when the driver asks (the switch *Erbjud att spara resor* in the Favoriter tab, off by
  default), only on the phone and never in a backup (iOS: Application Support with `isExcludedFromBackup`; Android:
  `noBackupFilesDir`), and no code that reaches the network may touch them — `scripts/rutterspar.ts` in ci
  (DECISIONS #616, #625).

**Engineering:**
- The alert engine is pure and platform-free; Android (and later iOS) implementations
  must pass the shared JSON test vectors in `engine/vectors/` byte-for-byte.
- Geometry is WGS84 everywhere. Timestamps UTC ISO-8601 everywhere.
- Ingesters are idempotent and delta-based (Trafikverket `changeid`); a rerun must never
  duplicate rows.
- Snapshot files are versioned + checksummed via `manifest.json`; the app must reject a
  snapshot with a bad checksum and keep the previous one.
- Free tier is a constraint, not a suggestion: no service or dependency that requires a
  paid plan without an entry in DECISIONS.md approved by Axel.
- Battery budget on device: < 8 %/h screen-off while active. Treat regressions as
  release blockers.
- Secrets (Trafikverket key etc.) live in GitHub Actions secrets / local `.env`; never
  in code, snapshots, or the client app. One exception (Axel 21/11, DECISIONS #941): the Google Maps key in the Android app,
  which the map requires. It is locked in Google Cloud to the app's package, the signing keys and three services. It is read
  from the secret `GOOGLE_MAPS_KEY` when the app is built and is never written in the code.
- Log significant choices in DECISIONS.md (date, decision, alternatives, why). Varje nytt beslut slutar med raden
  `**Stomdokument:** MAT, SYS` eller `**Stomdokument:** inga — skälet` (DOKUMENTSYNKEN nedan; stomvakten i md-vakt fäller annars). Ett beslut = ett
  unikt nummer, nästa är högsta + 1 (`scripts/beslutsnumren.ts` i CI fäller dubbletter). Hänvisa
  alltid med rymden utskriven: `DECISIONS #NN`, `kort #NN`, `issue #NN`, `PR #NN` (kort #220).
- **VÄRDEVAKTEN (Bengts order 2026-09-12).** Ett fält får inte bära en mätning, en tröskel eller
  en varning förrän det passerat `scripts/vardevakten.ts`. Ett fält utan deklarerat spann
  rapporteras som **OBESIKTIGAT** — det är ett hinder, inte en varning, och det friskförklaras
  inte av att talen råkar se rimliga ut. Bygger du något nytt som ska mätas: deklarera spannet i
  skriptets `SPANN` och kör knappen INNAN fältet används i en grind eller en tröskel.
  Värdevakten (`vardevakten.yml`, måndagar 08.00 UTC) gör hindren till ett öppet ärende med etiketten `vardevakten`, tilldelat
  Bengt; det kommenteras när listan ändras, och ett fält som står kvar när ärendet är stängt öppnar ett nytt (Bengt 1/12, DECISIONS #1015).
  Skälet: på ett dygn visade sig fyra fält innehålla koder som är typgiltiga men fysiskt omöjliga
  — byvind 85,5 m/s (trasig givare), sikt 20 000 m (sentinel i halva materialet), molnmängd 113 %
  (SMHI:s kod för himlen skymd), `precipitation` "no"/"Dry" (strängar som betyder torrt). Plus två
  äldre: SeverityCode 3 som aldrig funnits, och Camera.Bearing som pekar åt motsatt håll.
  **Inget av dem hittades av en vakt** — alla av att en människa läste en utskrift.

**Language:** code + comments in English; all user-facing strings in `strings/sv.xml`
first, English second.

## PUBLIKT REPO (Bengts ja 9/10 — repot publikt sedan 9/10, DECISIONS #499–#503, #506)
Allt i repot är publikt och går inte att ta tillbaka: filerna, historiken, ärendena, PR:erna, releaserna och Actions-loggarna.
- **Får ligga här:** kod, parametrar, dokument, och öppna data med fri licens och källhänvisning (Trafikverkets öppna API och NVDB,
  SMHI, MET Nordic, ECMWF via Open-Meteo, NASA, OpenStreetMap).
- **Får aldrig ligga här** — varken i en fil, en release, en logg eller ett ärende: Trafikverkets leverans och allt som räknats ur den
  rad för rad (den ligger i hinken `arkiv`); testarnas svar och missar (DB-knappen spärrar dem, #498); hemligheter; personuppgifter
  (namn på privatpersoner, privata e-postadresser, telefonnummer). Ett aggregat per station är inte rad för rad.
- **Fysik, kuvös och småvägar bor inte här** (Axel och Bengt 31/10, DECISIONS #768): ny kod, data, förregistreringar, mätningar och resultat
  committas i det privata Axelstar/halkvakt-kuvos, aldrig här och inte heller på en gren här. Ett flöde här som kör den koden lägger den ovanpå
  med `KUVOS_LASNYCKEL` och skriver bara klart eller fel: inga parametrar, särdrag, tal eller modellutskrifter i logg, sammanfattning eller ärende.
  *Undantag* (Bengt och Axel 6/11, DECISIONS #804): driftens rörarbete för storstädernas punkter (B och C som K) får ligga här — tabellen,
  laddaren, radarn, regeln, kedjans steg — och deras varningar står i `live.json` som K:s. Punkterna, särdragen, historiken och fysiken bor kvar i kuvösen. Stomdokumenten beskriver samma rörarbete, utan punkter, särdrag, kuvösens tal och fysik (DECISIONS #810).
  *Samma undantag för småvägsrösten* (Bengt 19/11, DECISIONS #910): röstens rörarbete i driften (#828) — tabellerna, flödena, regeln,
  brytarna och betavarningen i appen — beskrivs i stomdokumenten som storstädernas. Punkterna, särdragen, fysiken och kuvösens
  småvägsprov (P-II, kartans ord) bor kvar i kuvösen.
- Varje fil under `data/` står i `data/KALLOR.json` med källa och licens; publikvakten (`scripts/publikvakt.ts`, i ci) fäller en fil som
  saknas där, en fil över 20 MB och kända mönster (Trafikverkets leveransfiler, `.npy`, `oof`, exporter av testarnas svar).
- Osäker? Lägg det i hinken, inte i repot, och fråga.

## Session protocol (self-steering)
Every session, in order:
1. Run the kartsynk first (`node --experimental-strip-types scripts/kartsynk.ts`) and book what it lists (PROJEKTKARTAN →
   Kartsynken below). Read the morning's dokumentsynk (DOKUMENTSYNKEN below): its STATUS line and its PR (merged by the flow `synk-ihop`, DECISIONS #731;
   if it is still open, the flow's comment says why). The pages are built and published once a day by Bengt's repo
   895845/halkvakt-sidor, and the flow `sidorna` here scans them (#731, #733): an open
   issue *Genomsökningen av sidorna hittade fel* is raised with Bengt like a frist. Then the open issues labelled `frist`, `dom` (DECISIONS #649) and `olycka`
   (DECISIONS #797): a frist due today or overdue, a dom waiting to be booked, and an olycksfacit day whose silent slippery accidents
   still lack an action (a card or *ingen åtgärd* with the reason), are raised with Bengt before anything else. Then orient per SESSIONSREGELN below: the project map (`docs/PROJEKTKARTAN.html`, PROJEKTKARTAN below) for where every part stands, the latest `docs/BEDOMNING-*.md` in full, `docs/INTEGRATIONSKARTAN.md` when it
   changed or a new grepp starts, TAVLA.md's 🟡 section, DECISIONS added since last session, latest CI runs. Search
   TAVLA, STATUS and DECISIONS — don't read them whole (halved 26/9; the older half is in TAVLA-ARKIV.md and
   DECISIONS-ARKIV.md — search there too).
2. Take the top unblocked item in the bedömning (§1 NU, then its calendar) or the TAVLA card it names. Build against its
   *Verify* line. (BACKLOG.md avvecklad 26/9, kort #221 — kön bor i bedömningen och på tavlan.) While kort #664 is open, read
   `docs/KORLISTAN.md` first and take the next open point in its order (KÖRLISTEREGELN below, DECISIONS #887); the frister,
   domar and olycksfacit of step 1 still come before it.
3. Prove it: tests/CI/logs — never claim done without evidence.
4. Commit with a message explaining what + why. Update the bedömning (läget överst,
   §4.2) and TAVLA; a session-log line in STATUS.md. Log decisions in DECISIONS.md, each with its **Stomdokument:** line —
   the eight stomdokument's hand text is reconciled once a day by the morning dokumentsynk, not in each round (STOMREGELN,
   DECISIONS #522). Run the card review (`scripts/kortkartan.ts
   --genomgang`) and close every card whose Verify is met, in the same commit (TAVELREGELN 5).
5. End by telling Axel: what shipped, what's next, and ONLY the questions that
   block progress. Batch questions; never drip them.

## KÖRLISTEREGELN (Bengts order 2026-11-17 — körlistan hålls i fas och inget tappas bort, DECISIONS #887)
`docs/KORLISTAN.md` bär varje punkt på vägen till ett tillförlitligt system, mätt nytta för användarna och en redovisning för Bengt och
Axel: vad, vem, vad som räknas som klart, källorna och läget. Bengt 17/11: *"Jag vill att du gör så att du kan hålla reda på alla
dessa punkter o att vi genomför dessa utan att tappa bort något"*. Kort #664 står öppet tills varje punkt är klar eller struken.
1. **Vid start — läs körlistan hela,** efter kartsynken, fristerna och bedömningen. Den är kort, och den säger själv hur den används (§2).
2. **Nästa punkt** är den första öppna i listans ordning (§3) som inte väntar på en annan punkt eller på någons ord, om Bengt inte
   säger annat. Säg i början av varvet vilken punkt det gäller. Kolumnen *Vem* säger vems ord som krävs.
3. **Läget står bara i körlistan och ändras i samma commit som beviset.** *klar* kräver beviset på raden (commit, grön körning,
   mätning efter driftsättningen, beslut). Ett bygge som inte har gått i drift är *pågår*.
4. **Ingen rad tas bort.** En punkt stryks bara på Bengts ord, med datum och beslutets nummer på raden.
5. **Nytt arbete** som hör till de tre målen får en egen rad i samma varv, med nästa lediga id i sin del och en rad i listans §9.
6. **Sessionens slut:** rapporten till Bengt säger vilka punkter som rörde sig, vilken som står på tur och vad som väntar på hans
   eller Axels ord.
7. **Bara ord i körlistan.** Tal och resultat ur halkvakt-kuvos står i bakgrunden där (`docs/KORLISTAN-BAKGRUND-2026-11-17.md`,
   BESLUT F71), aldrig här.

## SESSIONSREGELN (Bengts order 2026-09-17 — inga obesvarade trådar, DECISIONS #228)
Repot är enda synken mellan sessioner (dator, webb, mobil). Det som bara stod i chatten finns inte nästa gång.
1. **Vid start — orientera.** Läs den senaste bedömningen (`docs/BEDOMNING-*.md`) hela: den är den enda listan, med
   bevakningen (§0b) och de öppna besluten (§4.2). Läs `docs/INTEGRATIONSKARTAN.md` när `git log` visar att den ändrats
   sedan förra sessionen eller när ett nytt grepp börjar (~14 000 tokens).
2. **Innan något stryks eller sägs vara omöjligt — sök i repot.** Lista tabellerna
   (`grep -ho "CREATE TABLE[A-Z ]* [a-z_]*" sql/*.sql`) och sök nyckelordet i `docs/TROSKLAR-*.md` och i koden. Det
   kostar några hundra tokens. Skälet: 16/9 ströks radarn för att den "inte gick att spela upp" — fast `radar_precip`
   aldrig gallras och `trend_kandidater` sparar fallen. Missen kostade en dags omtag (DECISIONS #223/#224).
3. **Inga trådar bara i chatten.** En fråga till Bengt eller Axel skrivs in i bedömningen (§4.2) i samma varv som den
   ställs; ett beslut i chatten skrivs in i DECISIONS och bedömningen (§4.1, §0b) i samma varv som det fattas.
   Kontroll före sessionens slut: frågorna i sista svaret ska finnas som rader i §4.2.
4. **Stryk fortlöpande i bedömningen.** En rad stryks i samma varv som beviset finns, med beviset på raden, och
   läget överst (var vi är, vart vi är på väg) hålls aktuellt.

## KONTAKTREGELN (Bengts order 2026-10-12 — externa kontakter är ingen frågetjänst, DECISIONS #538)
Bengts kontakter hos Trafikverket och andra myndigheter svarar av välvilja, och varje fråga drar på den. Bengt väljer noga innan han
besvärar dem; en session får aldrig behandla dem som en resurs att fråga när svaret går att ta fram själv.
1. **Egna vägar först.** Innan en fråga till en extern kontakt föreslås prövas repot, öppna källor och dokumentation, en egen läsning
   (DB-knappen, kuvösen) och att vänta på data. Förslaget säger vilka vägar som prövats och varför de inte räcker.
2. **Bara det som blockerar.** En fråga föreslås bara när svaret blockerar något viktigt som inte går att få fram på annat sätt —
   aldrig för att något vore bra att veta.
3. **Samlat, aldrig droppat.** Flera frågor till samma kontakt samlas till ett tillfälle; en enstaka liten fråga föreslås inte.
4. **Bengt väljer.** Vad som skickas, till vem och när är Bengts beslut. Ett nej bokförs och frågan återkommer inte i nästa varv.
Skälet: 12/10 föreslog Claude att fråga Trafikverket vad is- och snöflaggan betyder (kort #324), fast den egna läsningen av
frostnätterna redan visade att flaggan inte markerar is (ingen av 718 rader under 0 °C) — den räckte för att lägga flaggan åt sidan.

## Skills (obligatoriskt före app-kod)
Före kod i `android/` eller `ios/`: läs relevant `skills/<namn>/SKILL.md` enligt
katalogen i `docs/SKILLS.md`. Minimum: `halkvakt-android` för allt Android-arbete,
`swiftui-pro`+`swift-concurrency-pro` för iOS. Nya hårt vunna läxor förs in i
`skills/halkvakt-android/SKILL.md` §5 i samma commit som de lärs.


## TAVELREGELN (Axels order 2026-08-28 — järnlag)
Varje arbetsvarv AVSLUTAS med att TAVLA.md synkas mot verkligheten:
1. Byggt klart något → kortet till 🟢 KLART (med en rads bevis).
2. Nytt arbete upptäckt/beställt → NYTT KORT direkt, i rätt sektion
   (Axel/Bengt/Claude olåst/Claude låst — låsta kort anger sin nyckel).
3. Verkligheten bevisar något (commit, kvitto, skärmbild) → kortet flyttas
   utan att fråga.
4. Finns det inte på tavlan finns det inte. Idéer utan kort = tappade idéer.
5. **Kortgenomgången (Bengts krav 3/10, DECISIONS #451) — ett krav, som kartan och sidorna:** varje varv avslutas, och varje
   kartsynk körs, med `node --experimental-strip-types scripts/kortkartan.ts --genomgang`, som listar varje öppet kort med dess
   Verify-rad och "Kvar". Vart och ett prövas mot beviset: ett kort vars Verify är uppfylld med ett bevis som går att följa flyttas
   till 🟢 med beviset på raden **i samma commit** (kortkartan.json och delens `kort` i projektkartan.json följer med), och ett kort
   utan Verify-rad får en. Kortvakten i CI (#449) fäller det kartan själv vet; genomgången tar resten.
6. **Ett kort som stängs söks i koden (Bengts ja 8/12, DECISIONS #1072).** Innan ett kort flyttas till 🟢 körs
   `git grep -n "kort #NN"` utanför TAVLA, DECISIONS och arkiven. Ett ställe där koden fortfarande skickar arbete till kortet (en
   förifylld åtgärd, ett larm, en länk) rättas i samma commit eller får ett eget kort. Skälet: kort #46 stängdes 29/11, och
   olycksfacit förifyllde det på varje rimfrostmiss nio dygn till, utan att någon läste missarna. Kortkartans kontroll fäller
   sedan dess en förifylld åtgärd i olycksfacit som pekar på ett kort som inte är öppet.
Tavlan är människolagret; bedömningen, STATUS och DECISIONS är djuplagren.

## STOMREGELN (Bengts order 2026-10-01 — sex stomdokument sedan 31/10, DECISIONS #415, #425, #445, #557, #768, #769)
Sex dokument är Bengts facit och kontrollpunkter för var vi är, och stommen för det fortsatta bygget. Sidorna läses på
https://895845.github.io/halkvakt-sidor/, som byggs ur main en gång per dygn i Bengts repo 895845/halkvakt-sidor (Bengt 27/10,
DECISIONS #731 och #733; Pages kräver adminrätt här); deras adresser på claude.ai uppdateras inte längre:
1. *Halkvaktens mätningar* — https://895845.github.io/halkvakt-sidor/MATNINGAR.html, källa `docs/MATNINGAR.html`
2. *Halkvaktens app* — https://895845.github.io/halkvakt-sidor/APPEN.html, källa `docs/APPEN.html`
3. *Halkvaktens systembild* — https://895845.github.io/halkvakt-sidor/SYSTEMBILDEN.html, källa `docs/SYSTEMBILDEN.html`
4. Bedömningen — den senaste `docs/BEDOMNING-*.md`
5. Integrationskartan — `docs/INTEGRATIONSKARTAN.md` (inte längre fryst sedan 22/10, DECISIONS #678)
6. *Halkvaktens favoriter* — https://895845.github.io/halkvakt-sidor/FAVORITER.html, källa `docs/FAVORITER.html` (tillagd 3/10 på Bengts order, DECISIONS #445)
*Halkvaktens kuvös* (KUVOSEN.html) och *Nivå 2+blandning live* (NIVA2-LIVE.html) flyttade 31/10 till det privata
halkvakt-kuvos och stäms av där (DECISIONS #768, #769); filerna här ändras inte och tas bort när flytten är klar.
**En gång per dygn (Bengts order 11/10, DECISIONS #522).** De sex stäms av EN gång per dygn, av morgonens dokumentsynk (DOKUMENTSYNKEN
nedan): den läser allt som hänt sedan förra synken och rättar handtexten. Flödet `synk-ihop` slår ihop synkens PR när kontrollerna
är gröna, 895845/halkvakt-sidor bygger och publicerar sidorna ur main 05.30 UTC, och flödet `sidorna` här söker 06.00 UTC
igenom att allt är aktuellt (Bengt 27/10, DECISIONS #731 och #733). I varje varv förs bara in det som maskinerna prövar: beslutet med sin rad `**Stomdokument:**` (som
säger vad synken ska stämma av), tavlan, projektkartan och kortkartan (skripten skriver lägesraderna och korten i sidorna) och en
rad i STATUS. Skälet: 107 av 118 commits 4–11/10 rörde dokument, och varje ändring rättade två till tre sidor och republicerade dem
efter sammanslagningen. Sidorna och löptexten ligger högst ett dygn efter main (Bengt 27/10: *"det räcker med en gång per
dygn"*); Run workflow i 895845/halkvakt-sidor bygger om direkt. Integrationskartans frysregel är hävd
sedan 22/10 (Bengt, DECISIONS #678): den rättas av synken som de andra. Kontrollen att inget
beslut glömts är `stomvakten.ts --lage` i synken. För varje dokument visar den varje beslut från #772 som namnger dokumentet men inte
nämns med sitt nummer i handtexten. Beslutet är öppet (⚠) tills synken bokför det, och står sedan som bokfört utan handtext (DECISIONS #811).
**KORTKARTAN (Bengts order 3/10, DECISIONS #445).** Varje öppet kort på tavlan hör till ett eller flera avsnitt i stomdokumenten,
och varje stomdokument visar sina öppna kort under rubriken *Öppna kort*. Kopplingen bor på ETT ställe, `docs/kortkartan.json`;
listorna skrivs av `node --experimental-strip-types scripts/kortkartan.ts` och ändras aldrig för hand. Ett nytt kort, ett stängt kort
eller en ny rubrik på ett kort ⇒ kortkartan.json och skriptet i SAMMA commit som tavlan; sidorna byggs om nästa morgon (#733). `--check` (i ci.yml, och i md-vakt.yml för commits som bara ändrar .md) fäller på okopplade kort, kopplingar till stängda kort, okända avsnitt och listor som inte är aktuella.

## PROJEKTKARTAN (Bengts ja 2026-10-03 — navet över bygget, DECISIONS #446)
*Halkvaktens projektkarta* — https://895845.github.io/halkvakt-sidor/PROJEKTKARTAN.html, källa `docs/PROJEKTKARTAN.html`, skriven ur `docs/projektkartan.json` av
`node --experimental-strip-types scripts/projektkartan.ts` (ändras aldrig för hand). Den är navet OVANFÖR de sex stomdokumenten:
varje del av projektet med block, läge, bevis eller nyckel, vad som saknas, beroenden, kort, beslut och var delen beskrivs.
- **Kartan äger LÄGET per del** och är vägen in i bygget. Den är **underordnad BEVISET**: grönt kräver ett bevis som går att följa
  (commit, grön körning, mätning efter driftsättning, beslut), blått en nyckel, orange och rött en lista över vad som saknas. Säger
  koden eller ett prov något annat är kartan fel, inte koden. Besluten stannar i DECISIONS, ordningen och kalendern i bedömningen,
  arbetet på tavlan och reglerna i tröskeldokumenten.
- **Samma commit:** byggs, mäts, stängs eller öppnas något ⇒ delens rad i projektkartan.json och skriptet i SAMMA commit som ändringen;
  sidan byggs om nästa morgon (#733). Ett nytt kort ska hänga på en del. `--check` i ci.yml (och i md-vakt.yml för commits som bara ändrar .md) fäller en del som bär ett öppet kort fast den är grön eller dess Verify-steg är klart (kortvakten, DECISIONS #449), grönt utan bevis, blått utan nyckel,
  orange och rött utan lista, okända beroenden och avsnitt, öppna kort utan del och en sida som inte är aktuell.
- **Mätt mot koden 3/10** (kort #286): varje del har byggsteg med bevis, och procenten räknas ur stegen, viktad 1–3. En ny del får byggsteg
  från början; ett steg är klart bara med bevis.
- **Takten** (Bengts val 10/10, DECISIONS #515): överst de senaste sju dygnens klara, nya och borttagna steg per block, och varje
  ändring med sin commit i en fällbar lista, ur git-historiken (`scripts/takten.ts` → `docs/takten.json`). Skrivs varje gång
  projektkartan.ts körs; `--check` prövar sidan mot filen. Ett namnbyte eller en flytt i samma commit följer sitt läge.
- **Lägesraderna i stomdokumenten skrivs ur kartan** (Bengts val (a) 3/10): under varje avsnitt som beskriver delar står de med färg,
  procent och vad som återstår, och i html går varje rad att fälla ut till delens byggsteg. Raderna skrivs av projektkartan.ts mellan
  markörerna `LÄGESRADER` och ändras aldrig för hand; handskrivna lägesrader förs inte. Läget ändras i projektkartan.json, och
  `--check` fäller en sida vars rader inte är aktuella.
- **Kartsynken (Bengts ja 3/10, DECISIONS #447) — allt arbete bokförs i kartan**, Bengts och Axels, i vilken session eller på
  vilken enhet det än görs. `node --experimental-strip-types scripts/kartsynk.ts` är FÖRSTA steget i varje session. (Schemat
  morgon och kväll i Claude-appen är avstängt sedan 6/10: två körningar hängde på sitt första kommando; Bengts ord.) (1) *Maskinvägen:* steg med `regel` bockas ur
  byggsignalerna (edge function `byggsignaler` varje timme → tabellen `byggsignaler` → ärendet *📡 Byggsignaler*), bara framåt och
  med signalens tidpunkt som bevis; `kvar` är delens saknas-rader som stryks när steget blir klart. (2) *Bokföringsvägen:*
  skriptet listar varje commit på main sedan `synk.till` som inte rörde kartan (utom Marknadsmotorns och Halkvakt lives, trv-bevakningens och
  kartsynkens egna). Sessionen bokför var och en på sin del — steget och kort sha som bevis — eller konstaterar att den inte rör
  någon del, och kör sedan `--bokford`. Grenen heter `kartsynk/<datum>`, PR-rubriken börjar med "Kartsynk:", och en gren där
  `--tillatna` är grön (den rör bara kartan och det kartan skriver) slås ihop på grön CI på exakt huvudet utan "slå ihop";
  allt annat väntar på Bengts ord. Regeln *samma commit* ovan gäller fortfarande — kartsynken är nätet under den.
  En session utan GitHub-API (webben, mobilen) gör bokföringsvägen; signalerna tar nästa session som når dem. Kartsynken listar
  också **öppna PR:er** (6/10): en PR som väntar lyfts i rapporten till Bengt, och kartgrenar slås ihop av sessionen, aldrig av CI.
- **Bokföringen når main av sig själv (Bengt 11/11: *"bygg a och b"*, DECISIONS #834).** Bokföring av det som redan är gjort eller
  beslutat (STATUS, tavlan, kartan, kalendern, fristerna, stomdokumentens text och nya beslut sist i DECISIONS) läggs i en PR vars rubrik
  börjar med `Bokföring:`, och en kartsynk med `Kartsynk:`. Flödet `synk-ihop` slår ihop den på dokumentsynkens villkor: bara dokument,
  ci och md-vakt gröna på exakt huvudet och kontrollerna gröna på det ihopslagna trädet. Ett gammalt beslut får inte ändras, och ett
  förslag eller utkast får aldrig den rubriken eller ett nytt beslut som heter FÖRSLAG eller UTKAST (de väntar på ett ord, som förut).
  Kod och migrationer läggs alltid i en egen PR. Det gäller alla sessioner, Axels också, och molnets och mobilens, som inte får slå ihop
  själva. Genomsökningen 06.00 UTC (`sidorna.ts`) larmar en PR som inte är ett utkast och väntat mer än två dygn.

## DOKUMENTSYNKEN (Bengts ja 2026-10-07 — styrdokumenten stäms av varje dygn, DECISIONS #484, kort #304)
Genomgången 7/10 (DECISIONS #483) behövde ett sjuttiotal rättelser i handtexten, fast kartan visade stomdokumenten gröna: CI
prövade bara det skripten skriver, och regeln *samma varv* hängde på minnet. Tre delar håller nu dokumenten i fas, för alla
sessioner på alla enheter:
- **Stomvakten (CI).** Varje nytt beslut slutar med `**Stomdokument:** MAT, SYS` (koderna ur `docs/kortkartan.json`: MAT APP SYS
  BED KAR FAV; text efter koden är fri, t.ex. `BED §4.2`) eller `**Stomdokument:** inga — skälet`. `scripts/stomvakten.ts --bas
  <sha>` i md-vakt.yml fäller ett nytt beslut utan raden, ett *inga* utan skäl och en okänd kod. Att det namngivna dokumentets
  handtext ändras prövas inte längre i PR:en (#522): det gör morgonens synk. Gamla beslut prövas inte. Kuvösregeln (#489) är borta sedan 31/10 (#769).
  `stomvakten.ts --lage` visar per dokument varje beslut från #772 som namnger dokumentet men inte nämns med sitt nummer i handtexten.
  Beslutet är öppet (⚠) tills synken bokför det. Sedan står det som *bokfört utan handtext*, och där står det kvar (DECISIONS #811).
  Det beror inte på när handtexten senast ändrades. Den gamla listan räknade från den senaste handtextändringen, och 7/11 försvann
  #804 och #809 ur den när synken rättade samma sidor för olycksfacit. Listan är synkens lista över vad som ska stämmas av, men den
  ersätter inte läsningen.
- **Morgonrutinen** — claude.ai-rutinen *Halkvakt: dokumentsynken varje morgon* (`trig_015zMNvnicaHT1wFNk4ZWdaH`), kl. 03:30 UTC
  (05:30 sommartid, 04:30 vintertid), i molnet och inte bunden till någon dator. Den gör stegen nedan.
- **Väntar på Bengt / Väntar på Axel** överst i projektkartan, skrivna av `projektkartan.ts` ur tavlans avsnitt för Bengt och Axel
  (kortets *Kvar*, annars dess nyckel) och kartsynkens lista över öppna PR:er (`synk.prar`). Ändras aldrig för hand. Sedan 11/11
  (DECISIONS #834) läser sidan de öppna PR:erna ur GitHub när den öppnas; kartsynkens lista är reserven, och svarar GitHub inte står
  det i rött hur gammal den är (kartsynkens läsning föll tyst 9–11/11).

**Fristvakten och domlarmet** (Bengts order 20/10, DECISIONS #649). Kalendern listade datumen men larmade inte, och en dom som
en körning skrev nådde aldrig synken, som läser beslut och commits, inte utskrifter (V-B fälldes 19/10 och bokfördes först 20/10):
- **Fristvakten.** `docs/fristerna.json` bär varje frist: datum, förvarning, vad, ägare, källa och *klart när*. `fristvakten.yml`
  (07:13, 11:13 och 15:13 UTC; GitHubs cron och inte pulsklockan, som står när databasen står) gör ett ärende med etiketten `frist`,
  tilldelat ägarna, förvarningen före datumet, kommenterar på dagen och en gång per dygn efter. Ett stängt ärende tiger, och ett
  flyttat datum ger ny rubrik. `fristvakten.ts --check` i ci fäller en trasig lista. Repot är publikt: en frist med personuppgifter,
  hemligheter eller leveransinnehåll skrivs inte dit.
- **Domlarmet.** Grindskripten skriver en rad `DOMRAD: <grind> · <KLARAR|FALLER|LÄS|OAVGJORT|SPÄRRAD> · <text>`
  (`scripts/domrad.ts`). Grindflödenas sista steg (`scripts/domlarm.ts`) gör ett ärende med etiketten `dom`, tilldelat Bengt, när
  grindens utfall ändras: varje utfall, också SPÄRRAD och OAVGJORT, som skiljer sig från grindens senaste dom-ärende (öppet eller
  stängt) eller, utan ärende, från den bokförda domen. Samma utfall igen tiger, också efter att ärendet stängts. Stäng ärendet när
  domen är bokförd; en dom som väntar (SPÄRRAD, OAVGJORT) stängs först när den har en frist i `docs/fristerna.json` — datumet då
  spärren ska ha släppt eller underlaget räcka — så att ingen dom väntar utan gräns (Bengt 1/12, DECISIONS #1015). Ett nytt
  grindskript skriver en domrad, och dess flöde får domlarmets steg.
- **En ägare per grind.** I projektkartan står en grinds dom i en enda ämnesdels Dom-steg; *Grindarna och domkalendern* bär bara det
  gemensamma (tröskeldokumenten, pulsklockan, självtesterna, domkalendern, domlarmet och fristvakten). En del som vilar på en annan
  dels grind pekar dit utan att upprepa talen: S1-grinden står i tillståndet, vägpunktsgrinden i prognoslagret.

**Dokumentsynken, steg för steg** (rutinen varje morgon, eller en session som gör den för hand):
1. `git fetch origin`; gren `claude/dokumentsynk-<ÅÅÅÅ-MM-DD>` från origin/main.
2. Kartsynken (PROJEKTKARTAN ovan): bokför varje obokförd commit på sin del, och läs varje maskinbock mot beviset innan den får
   stå — 7/10 bockade regeln `inlamnad:0.3.9` en inlämning som App Review avvisat. Sedan `--bokford`.
3. Kortgenomgången (TAVELREGELN 5): `kortkartan.ts --genomgang`; stäng varje kort vars Verify är uppfylld, med beviset.
4. Stomgenomgången: `stomvakten.ts --lage`. Läs allt som hänt sedan förra dokumentsynken — commits på main från alla författare,
   nya beslut, nya STATUS-rader, sammanslagna och öppna PR:er — och rätta handtexten i de sex, `docs/KALENDERN.md` och TAVLA.md
   där den inte längre stämmer. **Fristerna** (#649): varje nytt datum som någon ska agera på — i ett beslut, en STATUS-rad,
   bedömningens §4.2, kalendern eller på tavlan — får en rad i `docs/fristerna.json`, ett flyttat datum rättas där, och en
   frist vars ärende är stängt tas bort. **En rad i ett skriptskrivet block (LÄGESRADER, Öppna kort) räknas inte som att handtexten
   stämmer** (Bengts ja 13/10, DECISIONS #546). Varje ⚠ i `--lage` blir antingen text i dokumentets handtext, i det avsnitt
   beslutets rad `**Stomdokument:**` namnger, eller en post i synkens STATUS-rad med skälet: *#NN: ingen handtext, skälet*. När beslutet namnger flera dokument och bara
   några blir utan text, står koden med: *#NN (SYS): ingen handtext, skälet* (#811). En post flyttar beslutet till *bokförda utan
   handtext* i `--lage`, och där står det kvar. Läs den listan också, och skriv texten när skälet inte längre håller. Ett tal förs bara in om det står i källan (DECISIONS, STATUS, koden, en körning) — aldrig ur minnet.
   **Kuvösen, fysiken och småvägarna** (DECISIONS #768, #769): synken skriver ingen sådan text i Halkvakt, varken i docs/,
   projektkartan, MATNINGAR eller STATUS. De stäms av i halkvakt-kuvos. Driftens rörarbete är inte kuvös: tabellerna, flödena,
   regeln och brytarna för kandidaten, storstäderna och småvägsrösten, och småvägsröstens betavarning i appen, skrivs i Halkvakts
   stomdokument, utan punkter, särdrag, kuvösens tal och fysik (DECISIONS #804, #810, #910). Ett beslut om det rörarbetet bokförs
   alltså inte som *hör till halkvakt-kuvos*.
5. `projektkartan.ts` och `kortkartan.ts`, sedan `--check` på båda, `kartsynk.ts --check`, `fristvakten.ts --check` och
   `stomvakten.ts --tillatna`.
6. En rad i STATUS.md: *Dokumentsynk <datum>:* vad som rättades per dokument, eller *inget att stämma av* — en tyst morgon ska inte
   se ut som en lyckad. Raden och rapporten listar också de öppna
   ärendena med etiketterna `frist`, `dom` (#649) och `olycka` (#797); ett dom-ärende bokförs på Bengts ord, aldrig av rutinen,
   och ett olycksfacit-ärende stängs först när varje rad under *Att åtgärda* har en åtgärd.
7. Commit (märk den aldrig så att CI hoppas över), push, PR med rubriken *Dokumentsynk: <datum>*. Rutinen slår inte ihop själv (auto-läget
   nekade det 8/10, DECISIONS #488). Flödet `synk-ihop` (`.github/workflows/synk-ihop.yml`, `scripts/synk-ihop.ts`) slår ihop PR:en
   när grenen bara rör dokumenten (`--tillatna`), ci och md-vakt är gröna på exakt huvudet och dokumentkontrollerna är gröna på det
   ihopslagna trädet; annars står den kvar med en kommentar, och nästa synk bär innehållet (Bengt 27/10, DECISIONS #731). Rapporten
   säger PR:ens nummer och om `--tillatna` är grön.
8. Rutinen publicerar ingenting själv. Sidorna byggs om 05.30 UTC i 895845/halkvakt-sidor, efter att synk-ihop har slagit ihop
   PR:en, och dygnets genomsökning 06.00 UTC prövar att dagens synk finns på main (DECISIONS #731 och #733).
Rutinen fattar inga beslut, ändrar inga trösklar, rör ingen kod och inga hemligheter och kör inga flöden. Det som kräver ett
beslut skrivs som en fråga i §4.2 och står i rapporten.

## PRODUKTBOKSREGELN (Axels order 2026-08-29)
Ändras något användaren SER, HÖR eller GÖR (skärm, rösttext, flöde, behörighet)
⇒ docs/PRODUKTBOK.md uppdateras i samma varv, med färska skärmbilder ur
fotostudions senaste artefakt (app-screenshots) committade till docs/produktbok/. Alla fyra
i samma commit när de överlappar.
- Supabase-gatewayen TVÅNGSSTÄMPLAR funktions-HTML till text/plain + nosniff på GET (HEAD ljuger och visar text/html — verifiera alltid med GET!). Regel: funktioner serverar JSON-API, människosidor bor på Pages (karta-repot).
- /tmp/karta kan sakna git-identitet i färsk container: git config user.email/name lokalt före commit.
- En omstart av databasen nollställer pg_nets räknare för anropens id (`net.http_request_queue_id_seq`, olagrad), och `public.anrop` har pg_nets id som primärnyckel. Efter en omstart faller därför varje jobb som anropar en funktion med *duplicate key … anrop_pkey*, tills räknaren flyttas förbi tabellen: `select setval('net.http_request_queue_id_seq', (select max(id) from public.anrop) + 1000)` (3/11, DECISIONS #783). Omstarten kom av ett nytt tungt SQL-jobb vars prov bara gått i liten skala. Ett jobb som bygger något i full skala i produktionen prövas först i full skala utanför den.
- En SQL-funktion (`LANGUAGE sql`) som inte kan inlinas läcker minne i Supabases Postgres: omkring 230 byte per anrop, som frigörs
  först när satsen är klar (pgaudit står för drygt hälften, trots `pgaudit.log = none`). Planeraren inlinar bara en kropp som är ett
  enda uttryck: en `FROM`, en delfråga, `SET`, `SECURITY DEFINER` eller ett dyrt argument som används två gånger stoppar det. Den
  snabba kandidatens avståndsfunktion hade `FROM (SELECT …)` och anropades omkring tio miljoner gånger i en sats, och databasen
  föll (3/11, DECISIONS #783). **En lokal Postgres läcker inte**, så ett prov på datorn frikände koden; bara Supabases egen avbild
  (`supabase/postgres:<version>` i en container med produktionens minne) visade det. Regel: en funktion som anropas per rad i en stor
  sats skrivs som ett enda uttryck, och beviset är `EXPLAIN (VERBOSE)` där funktionens namn inte står kvar (en kuvösfunktions plan bär dess kropp: skriv bara ut
  ja eller nej i en publik logg).
- Apple Developer-inskrivning: Developer-APPEN kan låsa ID-steget till körkort; WEBBEN (developer.apple.com/enroll) gick igenom utan ID-fråga och gav omedelbar beställning (31/8 2026, Sverige). Individual visar juridiskt namn som säljare; migrering till organisation möjlig senare.
- iOS-uppladdning kräver AppIcon i Assets.xcassets (1024 px universal räcker sedan Xcode 14) + ASSETCATALOG_COMPILER_APPICON_NAME — utan ikon vägrar App Store Connect bygget.
- xcodegen-genererad Info.plist får 1.0 (1) som standard — koppla CFBundleShortVersionString/CFBundleVersion till $(MARKETING_VERSION)/$(CURRENT_PROJECT_VERSION) i info.properties, ANNARS låser första uppladdningen versionsspåret (Apple tillåter aldrig lägre version än uppladdad). Fångat i Organizer 31/8 sekunder före upload.
- Xcodes gula "All interface orientations must be supported unless the app requires full screen" är INTE kosmetisk: App Store-valideringen stoppar uploaden. iPhone-app ⇒ TARGETED_DEVICE_FAMILY "1" + UIRequiresFullScreen true. (Ignorerade varningen 31/8, kostade ett arkiveringsvarv.)
- App Store Connect i Brave: Shields dödar kryssrutor/knappar (formulär ser döda ut). Använd Safari för alla Apple-webbsidor. (31/8, Users and Access-formuläret.)
- Intern TestFlight-testare = teammedlem i App Store Connect (Users and Access → +, roll App Manager räcker) — granskningsfritt, bygget direkt. Extern grupp/publik länk = Beta App Review (timmar–dygn).
- Filer som presenteras i chatten måste LADDAS NER samma stund — de finns inte kvar på ägarens dator av sig själva (lördagens nyckelfiler försvann så). Upload-nyckeln roterad 31/8 (ny jks + lösenord i GitHub Secrets HV_KEYSTORE_B64/PASS, alias halkvakt, utfärdare Lagerlöf Labs). Riskfritt före första Play-uppladdningen — efter den är nyckeln bunden hos Google.
- Vektorgeneratorns 5-metersregel är inte kosmetisk: första utkastet till v15 lade
  10 km-gränsen 1,7 m från en fixpunkt. Node valde t=41; Swift/Kotlin hade mycket väl
  kunnat välja t=40 på libm-avrundning och brutit parvisheten. MÄT marginalen (avstånd
  vid fixen före och efter tröskeln) innan en vektor fryses — gissa aldrig på geometrin.
- Trafikverkets SeverityCode är fyrgradig i praktiken: 1, 2, 4, 5. Kod 3 finns i
  dokumentationen men har aldrig dykt upp i vårt arkiv. Skriv aldrig `>= 3`-logik.
- ÅTGÄRDAT 31/8 (upptäckt under #28): `KEEP`-filtret i ingest/sources/situations.ts
  matchar "Obstruction" och "Incident", men Trafikverket använder aldrig de orden — de
  riktiga värdena är "VehicleObstruction", "GeneralObstruction", "AnimalPresenceObstruction"
  m.fl. Filtret släpper alltså i praktiken bara igenom "Accident". Inte trasigt för oss
  idag, men det gör inte det man tror. Eget kort krävs innan någon "fixar" det — att
  vidga filtret släpper in vägarbeten, som DECISIONS #5 medvetet stängde ute.
  ÅTGÄRD: filtret säger nu sanningen (bara "Accident"); vidgningen är kort #32.
- Ett filter med formen `if (!KEEP.has(x) && !deleted) continue;` har TVÅ effekter, inte en.
  Den andra är osynlig: raderingar av OTRACKADE typer släpps in och skapar rader. Halkvakts
  deviations-tabell bestod till 94 % av gravstenar för vägarbeten vi aldrig lagrat levande
  (4 584 rader, ~650/dygn). Läxa: separera "vad vi lagrar" från "vad som får radera" —
  raderingar ska vara UPDATE, aldrig INSERT, så de kan städa men aldrig skapa.
- Nyckelrotation är inte klar förrän ett BYGGE har signerats med den nya nyckeln.
  31/8 roterades upload-nyckeln och CI-secrets "byttes ut" — men HV_KEYSTORE_PASS och
  HV_KEYSTORE_B64 kom inte från samma jks, och det syntes först fyra commits senare när
  android.yml kördes nästa gång ("keystore password was incorrect"). Läxa: efter varje
  rotation, TRIGGA bygget direkt och läs domen. Ett grönt kort på tavlan är inte bevis;
  en grön körning är.
- En ändrad fil under supabase/functions/ är INTE en deploy. Livemotorn kör ur Supabase,
  inte ur repot. Gravstensläckan "tätades" 08:45 i git och läckte vidare till 08:53 när
  funktionen faktiskt deployades. Regel: varje commit som rör supabase/functions/ följs av
  `supabase functions deploy` i samma varv, och beviset är en mätning EFTER deployen
  (räknare som står still / kursor som rullar), inte commit-hashen.
- "RLS på" i panelen bevisar ingenting. Bevisa med anon-nyckeln: PATCH mot ett påhittat id
  ger 204 om rättigheten finns (0 rader matchade men anropet var tillåtet) och 401 om den
  saknas. Ett DELETE som faller på kolumnnamn (400) har PASSERAT rättighetskontrollen.
  Lås alltid dubbelt: RLS utan policy + REVOKE, så en klickruta inte kan öppna arkivet igen.
- Migrationer som rör Supabase-rollerna (anon/authenticated) måste vakta med
  `IF EXISTS (SELECT 1 FROM pg_roles ...)`. CI:s slit-och-släng-PostGIS har inga sådana
  roller, och en naken REVOKE fäller integrationstestet (003, 31/8). 002 kördes bara via
  Management API och gick därför oupptäckt förbi — hade den legat i auto-migrationen hade
  samma sak hänt.
- Från 30/10 2026 ger Supabase INTE längre nya tabeller i `public` några rättigheter av sig själv (DECISIONS #653). Våra
  edge-funktioner går via supabase-js med service-nyckeln, och `service_role` går förbi RLS men inte förbi GRANT. Regel: varje
  migration som skapar en tabell i `public` ger `service_role` sina rättigheter i SAMMA fil (`GRANT ALL ON TABLE x TO service_role`,
  och `GRANT USAGE, SELECT, UPDATE ON SEQUENCE x_id_seq TO service_role` för en serial-kolumn), vaktat på `pg_roles` som ovan.
  `anon` och `authenticated` får fortfarande ingenting utan ett beslut. `test/rattigheter.test.ts` fäller en fil från 064 som saknar det.
- Tabeller och index delar namn i Postgres, och `CREATE TABLE IF NOT EXISTS` hoppar tyst över en tabell vars namn bärs av ett index.
  sql/130 döpte indexet på `app_enhet (kommun)` till `app_enhet_kommun`, och sql/153 skulle skapa tabellen med samma namn: tabellen
  skapades aldrig, och nästa sats föll med *cannot open relation* (dbknapp 47197561732, 3/12; transaktionen rullades tillbaka). CI
  såg det inte, eftersom filerna körs med knappen och inte i sviten. Regel: ett index heter `<tabell>_<kolumn>_idx`, och en
  migration som skapar en tabell prövas mot en databas där de tidigare filerna är körda, innan den körs i driften.
- `CREATE OR REPLACE FUNCTION` utan `SET search_path` nollställer den fasta sökvägen som sql/081 satte (3/11, DECISIONS #784). En ny
  eller omskriven plpgsql-funktion i public skriver `SET search_path = public, extensions` i definitionen, annars körs 081 om efteråt.
  sql-funktioner får ingen SET-klausul: då inlinas de inte, och reglerna körs per rad.
- SwiftUI TabView(.page) lägger sidprickarna OVANPÅ innehållet, inte under det. Sista
  elementet på varje sida måste ha ≥ 56 pt fri höjd under sig, annars täcks knappar.
  Fångat på Axels telefon 31/8: "Byt bilkoppling" låg under prickarna och gick inte att träffa.
- Genvägar har TVÅ plus. Det uppe till höger på första fliken skapar en GENVÄG; utlösare
  (CarPlay/Bluetooth/Fokus/App) finns bara under fliken Automation längst ner i mitten,
  som en scrollbar lista — inte sökbara bland åtgärder. Axel gick rakt i fällan 31/8 trots
  att guiden sa "fliken Automation". Deeplink shortcuts://create-automation (odokumenterad,
  Vox Silva) landar rätt; steg 1 måste ändå namnge fel-plusset uttryckligen.
- Döp aldrig ett enum-fall till `none` om typen någonsin används som optional: `x = .none`
  på `Enum?` blir `Optional.none` (nil), tyst, utan varning. CarSetup.none → "Inte alls"
  sparade ingenting (Axels telefon 31/8). Använd `noConnection`, `off`, `manual` — vad som
  helst utom `none`.
- Fokus "Kör" finns INTE som standard på alla iPhones (Axels hade DND/Personal/Sleep/Work).
  Guider som säger "Fokus → Kör" måste täcka "+ → Kör → Anpassa fokus". Uppmätt 31/8.
  Bonus-fynd: Fokus Kör har inbyggda utlösare "Automatiskt", "Vid bilens Bluetooth" och
  "Aktivera med CarPlay" — EN automation ("Kör slås på → Starta vakten") skulle kunna täcka
  alla tre bilkopplingarna. Genvägars direkta CarPlay/Bluetooth-utlösare är färre steg, så
  guiden behåller tre spår; men det är ett kandidatsätt att förenkla till ett spår.
- Klistra ALDRIG motorkod in i en edge function. Skuggmotorn körde ett dygn på gammal motor
  efter #28 utan att någon märkte det — rapportsidan såg levande ut. Regel: index.ts är
  genererad (scripts/bundle-skuggmotor.ts), källan är engine/src, CI kör --check.
  Efter varje motorändring: bunta + deploya skuggmotor i samma varv som testerna.
- Xcode "Attaching to … / Logging Error: Failed to initialize logging system" + vit skärm som
  överlever omstart + INGEN kraschrapport i Analysdata = halvinstallerad app (installationen
  avbröts när debuggern föll). Lösning: radera appen från telefonen → ▶. Inte koden. 31/8.
- En fail-soft-gren för en fil som aldrig funnits är ett tyst ALDRIG: kameror-vaglag hoppade
  över skrivningen på TRV 400 i varje varv ("förra filen kvar på CDN" — det fanns ingen) och
  jobbet var grönt. Regel: en ny fils FÖRSTA publicering bevisas med filens egen logg-rad,
  och fel-loggen ska bära API:ets svarskropp — "TRV 400" utan kropp kostade ett diagnosvarv.
  (1/9: rotorsaken var "Invalid query attribute Camera.RoadNumber" — fältet finns i
  TrafficSafetyCamera, inte i Camera.)
- Trafikverkets Camera.Bearing = riktningen kameran TITTAR (mot trafiken), INTE färdriktningen
  den bevakar. Övervakad kurs = bearing + 180°. Samma fälla finns i NVDB. Kontrollera alltid
  vinkelkonventioner mot en känd mätplats innan filter byggs på dem (2/9, Bengts E4-mätning).
- Signeringshemligheter roteras ALLTID i par: HV_KEYSTORE_B64 och HV_KEYSTORE_PASS måste komma
  från samma jks i samma sittning. 31/8 roterades bara lösenordet ⇒ tre dagars trasig
  Play-pipeline. jks-filen ska ligga i iCloud, aldrig bara i GitHub — utan filen kan paret
  inte lagas, bara ersättas (2/9, DECISIONS #58).
- ALDRIG be Axel arkivera när ios-engine (Swift-vektorerna) är röd. Xcode kompilerar glatt
  kod som bryter kontraktet — 2/9 låg ios-engine röd i FYRA körningar medan 0.3.4 byggdes,
  deployades och testades i bil av Bengt. Vägnumret nådde aldrig EARLY-grenen i vare sig
  Swift eller Kotlin (texten delad över två rader ⇒ min sträng-ersättning missade), och
  fältrapporterna blev omöjliga att tolka. Kontroll före varje "arkivera nu": kör
  ios-engine + android + ci, alla gröna, INNAN uppmaningen skickas.
- "Filen på CDN är färsk" är INTE "appen har den". Apparna verifierar sha256 ur manifest.json
  och behåller cachen vid fel. publicera skrev live.json utan manifest 8/9 06:10–12:40: 38 gröna
  commits, noll nya snapshots i telefonen. Bevisa alltid med manifestets sha = filens sha.
- Ett tröskelvärde som kopieras till mer än en fil FÖRS IN i `scripts/kontraktsgrinden.ts` i samma
  commit som den andra kopian skrivs. #75:s givarvakt hann bli sjutton kopior i tolv filer innan
  någon vakt fanns; varje kopia sitter i en mätning som lämnar en dom, så en drivande kopia
  förfalskar domen och inte bara en siffra. Grinden är ett skyddsnät MELLAN ändringstillfällena —
  när en tröskel faktiskt ändras gäller fortfarande en fullständig grep över hela kodbasen.
- Ett commit-steg som gör `git add <en sökväg>` antar tyst att RESTEN av trädet är rent, och faller på
  en fil det aldrig rört. 12/9 infördes `*.bat text eol=crlf` medan `android/gradlew.bat` låg i git med
  CRLF redan i bloben ⇒ filen är permanent "ändrad" varje gång git läser innehåll i stället för att lita
  på stat-cachen, och `git pull --rebase` vägrar med "You have unstaged changes" UTAN att nämna filen.
  Nyckfullt (fyra gröna dygn emellan), så mönstret syns inte i en enskild logg. Följden var värre än de
  röda jobben: trv-bevaknings state nådde aldrig main, och sex källvakter seedade om sig varje körning —
  levande i loggen, oförmögna att larma. Regel: flöden som committar tillbaka använder
  `git pull --rebase --autostash` och skriver ut `git status --porcelain` i fel-grenen; och ett nytt
  radslutsattribut följs av `git add --renormalize` i samma commit.
- **HTTP 200 är ingen katalog.** Vegvesens DATEX-server svarar 200 på `pulldeltadata`, `pullhistoricdata`,
  `pullhistorydata` OCH `pullarchivedata` — men varje svar bär `<pullSnapshotDataOutput>`: servern struntar i sökvägen
  och lämnar samma ögonblicksbild. Fyra 200 som ser ut som fyra historiska ingångar och är noll. Ett 404 hade varit
  ärligare. Värre: rekognoseringsskriptet räknade `r.ok` som "svar" och redovisade sex lästa svar med grönt jobb, fast
  fyra var samma snapshot i förklädnad (27/9, kort #232). Regel: en sond som provar kandidat-ändpunkter räknar på
  SVARETS ROTELEMENT eller en annan innehållsmarkör, aldrig på statuskoden — och skriver ut markören den räknade på.
  Samma familj som `shadow_log.suppressed`: att något svarar bevisar inte att det bär något.
- `Boolean(precipitation)` är en falsklarmsmaskin: Trafikverket skriver "no" vid uppehåll och
  de nordiska källorna "Dry". Nederbördsklasser är strängar med ordlista, aldrig sanningsvärden.
- Ett bevis på att en KOLUMN skrivs är inte ett bevis på att den bär något. `shadow_log.suppressed`
  verifierades som `[]` i varje rad i två dygn och bokfördes som "spärren synlig" (#127 a): kroken hade
  skrivits i den GENERERADE `index.ts`, bunten skrev över den från `main.ts`, och deployen gick utan
  krok. Fjärde gången på tio dagar som "fanns" togs för "fungerade" (Axel 16/9, DECISIONS #193/#196).
  Regel: ändra aldrig en genererad fil (bundle-skriptets rad 4 säger det), och beviset för en ny logg
  är en rad MED innehåll — framkallad med prov eller inväntad — aldrig att fältet finns.

- En tavelsynk som ERSÄTTER en sektion måste diffas på kortantal före push. 99473c7 (8/9 20:43)
  skrev om "Axels nästa steg" och svalde 174 rader — hela #38b (stråket, grind A, ankar-
  breddningen med höjd- och SMHI-proven) plus tretton kort till, utan att någon märkte det på
  två dygn; tre nya kort hänvisade till ett #38b som inte fanns. Regel: `git diff --stat TAVLA.md`
  med fler än ~30 raderade rader ⇒ lista de raderade `- [ ]`-raderna och bekräfta varje flytt.
- Ett FASTSTÄLLT dokument som inte är incheckat finns inte. TROSKLAR-TRENDEN skrevs och fastställdes
  10/9 23:04 och låg ett dygn som enda kopia i ett arbetsträd — inte på origin, inte i gren, inte i
  PR. Repot är enda synken mellan parallella sessioner, så ett dygns arbete hängde på en disk, och
  tavlans kort #88 sa fortfarande "tröskeldokument först" som om inget fanns. Regel: fastställande
  och incheckning sker i SAMMA varv, med kortraden och DECISIONS-raden i samma commit. Kontroll före
  varje sessionsslut: `git status --porcelain --untracked-files=all` — en ospårad fil under docs/ är
  ett larm, inte en detalj.
- DEPLOYA ALDRIG en Supabase-funktion utan att först `git pull` och verifiera att lokala filen
  är identisk med main (`git diff origin/main -- supabase/functions/X/`). 12/9 skrev jag över
  Bengts check 7 med en version som saknade den; main hade båda, driften bara min. Efter
  deploy: kör funktionens egna prov så varje check bevisligen finns i det som kör. En check
  som tyst försvinner ur driften är värre än en som aldrig byggdes (DECISIONS #126b).
- En vitlista som finns på TVÅ ställen är en lista som glider isär. `scripts/dbknapp.ts` hade
  FLAGGOR och `dbknapp.yml` räknade upp samma flaggor i sin if-sats. 13/9 lades `kassaprov` till i
  skriptet men inte i YAML:en, och körningen föll TYST ned i else-grenen och körde en migration i
  stället för larmprovet. Ofarligt just då (filen var idempotent) men fel sak gjord utan ett ord.
  Regel: när ett val ska styra vilken gren som körs, fråga efter DEN ENA grenen (`if migrera`) och
  låt allt annat gå till den andra, så att den riktiga listan ligger i koden och en okänd flagga
  avvisas högljutt i stället för att tolkas som något annat.
- GitHubs `/actions/runs` paginerar bara fram till **1 000 träffar** och säger det inte. Kassavaktens
  första körning 13/9 räknade exakt 1 000 körningar, rapporterade 94 min/dygn och såg fullt rimlig ut
  — mot 202 min/dygn som mätts oberoende samma dygn. Talet var alltså halverat utan ett felmeddelande,
  och en vakt som tyst halverar sig själv ger lugn på fel grund. Regel: paginera aldrig en månad i ett
  svep, dela upp i fönster som säkert rymmer under taket (ett dygn), och lita aldrig på att "sista
  sidan var kort" betyder "det var allt". Samma fälla finns i alla list-API:er med hårt träfftak.
- TypeScript räknar i binär flyttal, Postgres i exakt `numeric`. `4.8 - 4.4` är **0,39999999999999947**
  i den ena och **0,4** i den andra — och en tröskel på 0,4 skiljer dem åt. Uppmätt 13/9 av
  trendarkivets driftvakt: SQL valde **862 av 4 713** kandidater som TypeScript inte valde, utan en
  enda skillnad i logik. Regel: när samma regel finns i BÅDA språken, avrunda på TypeScript-sidan
  till fler decimaler än mätvärdet har (mätvärde med en decimal ⇒ avrunda till tre) INNAN
  jämförelsen mot tröskeln. Och bygg en jämförelse som kör båda sidorna över samma fönster —
  kontraktsgrinden vaktar att kopiorna bär samma TAL, men bara en jämförelse vaktar att de fattar
  samma BESLUT.
- Ett byggnummer som sätts FÖRE den sista ändringen bevisar inte vilket bygge som är ute. 16/9 sattes iOS 0.3.7 (10) kl.
  13:45 och facitknapparna (`FacitRow`) kom 13:53 med samma nummer; bygget i TestFlight saknade knapparna, och två
  provkörningar gick åt innan det syntes (18/9, DECISIONS #240). Regel: byggnumret höjs i samma commit som den sista
  ändringen före ett bygge — eller efter den, aldrig före — och uppmaningen "arkivera nu" nämner commit-hashen.
- Ett motprov som fälls av KONTRAKTSGRINDEN bevisar inte att PROVET fångar felet — grinden kör före testerna och
  stoppar bygget innan de startar. 20/9 (#207) såg motprovet grönt ut som bevis: ordgränsen i halkorden togs bort,
  bygget blev rött, och det såg ut som om testet hade fångat fällan "fläckvis Våt". Det hade det inte. Ett andra
  motprov, osynligt för grinden (facitradien vidgad till 500 km), krävdes för att fälla provet självt. Regel: när en
  regel vaktas av BÅDE ett kontrakt och ett prov, mutera en gång per vakt — och läs VILKEN rad som föll.
- En fälla i testdata måste ligga där den kan fälla något. Samma dag låg "fläckvis Våt" vid stationen som redan hade
  ett riktigt fynd, och eftersom kolumnen räknar EPISODER och inte rader kunde fällan aldrig ändra ett tal. Regel:
  lägg varje falsk-positiv-fälla vid ett fall som annars ger NOLL.
- En kontaktuppgift — e-postadress, telefonnummer, formulär — som ges till Bengt eller Axel ska vara LÄST på
  källsidan, inte tagen ur en automatisk sammanfattning (WebFetch). 17/9 fick Bengt `datex@trafikverket.se`, som
  sammanfattningen av trafficdata.se hittade på: katalogposten har inga kontaktfält och Trafikverket ingen sådan
  adress. Rätt väg var Datautbytesportalens kontaktformulär. En fel adress kostar ett utskick och ett varv.
  *(Not 21/9, DECISIONS #294: adressen STÅR i Trafikverkets egna katalogposter på trafficdata.se (`contact_email`) — men den
  TAR INTE EMOT POST: Bengts mejl 17/9 08:12 studsade med "Adressen hittades inte". Samma dag, 21/9, gavs den ändå till Bengt en
  gång till, nu "läst på källan". Skärpt regel: att en adress STÅR på en källsida bevisar inte att den FUNGERAR. Sök i repot
  och fråga mottagaren av förra utskicket om adressen har prövats, innan den ges vidare. Formulär går före e-post hos
  Trafikverket — deras kontaktsida har inga adresser alls.)*
- `[skip ci]` verkar på HELA commit-meddelandet, inte bara rubriken. 21/9 fick mätskriptets PR (#428) ingen körning
  alls på nio minuter: kroppen sa *"Egen commit utan [skip ci]: den bär kod"*, och GitHub läste märket i meningen som
  förnekade det. Regel: skriv aldrig märket i ett meddelande som ska testas, inte ens för att säga att det saknas — och
  kontrollera direkt efter push att en körning har startat (`/actions/runs?head_sha=`) innan du väntar på den.
- `[skip ci]` på PR:ens SISTA commit stoppar också PR:ens CI. 1/10 öppnades PR #652 med 38 commits, nio av dem kod, och fick
  ingen körning alls: huvudcommiten var en dokumentsynk märkt `[skip ci]`, och GitHub läser märket på PR:ens head, inte på
  paketet. `mergeable_state: clean` såg ut som grönt — det betyder bara "inga konflikter". Regel: commiten närmast före en PR
  (eller en push som ska pröva en PR) bär aldrig märket; och en PR utan check runs är inte grön, den är oprövad.
- En grind som LÅNAR en annan grinds trösklar måste låna dess VAKTER också. 23/9 föll vägpunktsgrinden på alla tre kandidater
  (A2 9–18 %, 7–15 km-bandet 25 % grova fel) och domen var färdig att bokföras — men höjdprovet läste arkivet utan #75, radvakten
  och karantänen, som grind A bär sedan 22/9 (DECISIONS #299 räknade upp nio mätningar; höjdprovet stod inte med). Med vakterna:
  0,71 °C och 3,8 %, grinden ÖPPEN (DECISIONS #324). Vakterna tar under två procent av raderna och bar hela skillnaden. Regel: när
  en mätning lyfts från diagnos till grind, kopiera hela WHERE-satsen från grinden den speglar, inte bara talen. Kontraktsgrinden
  vaktar talen; ingen vakt ser populationen. Och en dom som ser förkrossande ut på första körningen är ett skäl att läsa
  populationen, inte att skriva DECISIONS.
- Intervallaritmetik på `timestamptz` räknas i SESSIONENS tidszon. `sample_time - interval '7 days'` är 167 timmar i Europe/Stockholm
  över sommartiden och 168 i UTC — kuvösens karantän gav 20 rader olika mellan en lokal databas och Actions (2/10, DECISIONS #439).
  Regel: varje anslutning som räknar på arkivet sätter `SET TimeZone = 'UTC'`, som Supabase; lita inte på klustrets standard.
- En kortrubrik är en ögonblicksbild, inte ett läge. Målbladets första utgåva 29/9 tog #219:s rubrik från 20/9 ("Android sju versioner
  efter, Play-kontot saknas") som sanning — nio dagar efter att koden (versionCode 18 = iOS), tre beslut (#346, #377, #379) och appsidan
  28/9 motbevisat den; samma varv togs "kalendern är Bengts öppna beslut" ur §6.3 fast #381 hade avgjort det två dagar tidigare. Regel:
  ett dokument som ska frysas läses mot koden och besluten SEDAN kortet skrevs, inte mot rubriken; och en rubrik som verkligheten
  motbevisat får *↪ överspelad* med datum och bevis samma varv (TAVELREGELN 3), så nästa läsare inte går i samma fälla (DECISIONS #402).
- En `git worktree add` som misslyckas tyst gör nästa kommando farligt. 3/10 fällde scratchpad-sökvägen worktreen med *Filename too long*
  (Windows gräns på 260 tecken; appens bilder i `Assets.xcassets` är djupast), felet doldes av `2>$null`, `Set-Location` föll, och grenbytet
  och kartsynken kördes i Bengts arbetsträd i stället — en ocommittad ändring följde med till fel gren. Inget hann pushas. Regel: worktrees
  på Windows läggs på kort sökväg (`%TEMP%\hvks-<tid>`, `git -c core.longpaths=true worktree add`), git körs med `-C <worktree>`, och ett
  steg som resten bygger på får aldrig få sitt stderr dolt — misslyckas det, stannar kedjan.
