---
name: halkvakt-android
description: Projektspecifika regler för Halkvakts Android-app — bakgrundsposition, doze/OEM-överlevnad, TTS/Bluetooth-röst, Play-policyn och motor-kontraktet. Läses FÖRE all kod i android/. Kompletterar kotlin-concurrency-and-flow (Flow-mönster) och compose-state-and-effects (UI).
---

# Halkvakt Android — det generiska skills inte täcker

Appens natur: bakgrundstjänst som röstvarnar under körning. UI:t är sekundärt.
Allt nedan är destillat av projektets beslut (DECISIONS.md) och Play-dossiern.

## 1 · Motor-kontraktet (viktigast av allt)
- `engine/` är facit. Kotlin-porten i `android/` får ALDRIG avvika i beteende utan att
  replay-vektorerna i `engine/replay/` uppdateras i samma commit — vektorerna är domaren.
- Motorlogik hålls JVM-ren: inga `android.*`-importer i motorlagret. Androidberoenden
  (plats, ljud, livscykel) injiceras via gränssnitt. Detta gör motorn testbar med `./gradlew test`
  utan emulator.
- Positionen lämnar aldrig enheten. Ingen telemetri med koordinater, inte ens loggning.
  Detta är produktlöftet OCH Play-deklarationen — bryts det ena bryts båda.

## 2 · Bakgrundsposition & Play-policyn
- Foreground service med `foregroundServiceType="location"` måste vara STARTAD innan
  platsuppdateringar begärs i bakgrund. Ordningen är policykrav, inte stil.
- Behörighetstrappa (Android 11+): FINE i förgrunden → egen förklaringsskärm ("varnar
  medan du kör, skärmen släckt") → först därefter BACKGROUND, som slussar användaren
  till systeminställningar. Begär aldrig allt på en gång — det ger avslag i Play-granskningen.
- Ny bakgrundsanvändning av plats? Uppdatera `docs/PLAY-BACKGROUND-LOCATION.md`
  (deklarationstext + demovideo-manus) FÖRE koden. Konsol-deklaration och kod i osynk
  = avslag eller nedplockning.

## 3 · Doze, batteri och OEM-döden
- Inga exakta alarm, inga polling-timers. Motor-tick drivs av fused-location-callbacks
  (intervall styrt av hastighet); underhåll (datauppdatering) via WorkManager med
  nätverksvillkor.
- Activity Recognition (`IN_VEHICLE`) är väckningen — appen startar sig själv när körning
  upptäcks. Ingen "kom ihåg att öppna appen".
- **Övergångarna räcker inte (27/11, DECISIONS #974).** På Bengts Galaxy J6 (Android 10) kom
  `ActivityTransition` ENTER aldrig fram: ny installation, alla behörigheter, vippan på, ingen
  notis, ingen start. De avlästa lägena (`requestActivityUpdates`, var 30:e sekund) kom fram samma
  kväll. Självstarten lyssnar därför på båda (`sampleStarts` i Autostart.kt). Tre saker till:
  svaret på en registrering är en `Task` och ett nej syns bara med `addOnFailureListener`;
  registreringen överlever varken omstart eller en uppdatering av appen, så den görs om på
  `BOOT_COMPLETED`, `MY_PACKAGE_REPLACED` och när appen öppnas; och ett fel i självstarten går
  inte att se utan en rad på skärmen (`AutostartManager.status`), för föraren ser bara en tyst app.
- Anta att processen dödas när som helst (Samsung/Xiaomi är aggressivast — vår testmobil
  är Samsung A just därför). ALLT tillstånd (aktiva varningszoner, senaste positionshink,
  TTS-kö) måste återskapas ur persistens vid kallstart, tyst och snabbt.
- Vid batterisparläge: degradera hellre uppdateringstakt än att döda varningar.

## 4 · Rösten (TTS + Bluetooth)
- Initiera TTS vid tjänstestart, inte vid första varningen — kallstart tar sekunder och
  första varningen får inte ätas upp.
- En `TtsGate` äger allt tal: prioritetskö (halka > olycka > vilt > kamera), dedupe per
  zon, max en aktiv utterance.
- Audio focus: `AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK` — musiken duckar, navigatorn
  avbryts inte. Tala först EFTER focus-grant (Bluetooth-fördröjning annars klipper
  första ordet).
- Svensk röst kan saknas på enheten: kontrollera vid start, fall tillbaka till
  engelska + visa engångshänvisning till röstinställningar.

## 5 · Datakällornas egenheter (hårt vunna)
- Produktionens källnamn är `deviations` och `road_conditions` — INTE "situations"/
  "roadcondition". Fel namn ⇒ tysta nollresultat.
- Trafikverkets delta-protokoll: spara `LASTCHANGEID` per källa; `changeid=0` = full
  omhämtning; `includedeletedobjects=true` krävs för att zoner ska släckas.
- WKT-geometri är `lon lat`-ordning (WGS84). Blandas ordningen hamnar varningarna i
  Norska havet.
- android-emulator-runner (CI): kör VARJE script-rad i eget skal — `cd` och variabler
  överlever inte radbyten; kedja med `&&`/`;` eller använd fulla sökvägar. `profile:
  pixel_5` bootar inte alls med default-imagen — standard-AVD + UI-knack i PROCENT av
  `wm size` är det stabila mönstret för skärmdumpar.
- `adb shell am start -n` mot en app som redan är öppen skapar ingen ny aktivitet: uppgiften förs bara fram, `onCreate`
  körs inte och en `--ez`-flagga läses aldrig. Fotostudions första betakort (11/10, DECISIONS #525) blev byte för byte samma
  bild som skärmen före. En krok i `onCreate` startas med `am start -S -W` (appen stoppas först), och en ny skärmbild jämförs
  med föregående (md5) innan den förs in i produktboken.

- JVM-enhetstester har INTE Androids org.json: `testImplementation("org.json:json:…")` ger json-java, som beter sig annorlunda
  (3/10, kort #289). `getString()` på ett tal KASTAR där Android gör om det till text, och `optString()` på JSON-null ger `""` där
  Android ger `"null"`. Läsarkod som ska provas i JVM läser id med `get("id").toString()` och null med `isNull()`, aldrig med
  `optString`. Utan testberoendet alls är `JSONObject` en stubbe som kastar "Method … not mocked".
- android.yml körs bara vid push till main (och workflow_dispatch) — PR:ens CI (`ci.yml`) bygger inte Android alls. Beviset
  före sammanslagning tas med workflow_dispatch på grenen, och motprovet likadant på en egen gren (kort #218, 26/9).
- Emulatorn i android.yml ÄR en telefon för allt som räknar eller skickar: den installerar debug-APK:n, beviljar platsen och
  startar vakten för fotostudion och Skåneuppspelningen. Räknaren (DECISIONS #772) fick tre rader från CI innan någon telefon
  hade 0.3.15 (1/11). Regel: allt som lämnar telefonen och räknas i drift stängs av med `BuildConfig.DEBUG` (och `#if DEBUG` på
  iOS) — butiksbygget är release, emulatorn och Xcode är debug — och bevisas med en tom tabell efter en grön CI-körning.
- En ny farotyp (ett nytt `HazardKind` och en ny `Hazard`-typ) når långt utanför motorn: appens uttömmande `when`-satser (ikon,
  rubrik, åldersgrind, I närheten, vakten, läsarprovet) och filer som importerar motorns typer en och en. Motorns egen modul
  kompilerade grönt medan appen föll på en saknad import i `Guard.kt` (12/11, DECISIONS #844). Bara android.yml kompilerar appen:
  kör den med knappen på grenen innan en PR med en ny farotyp kallas klar.
- Vakten har TVÅ trådar: `GuardService` laddar ny vägdata på en egen tråd (`loadSnapshot`), och positionerna stegar motorn på
  huvudtråden. Motorn byter sina listor före sina rutnät, så ett steg mitt i bytet läste den ena mängden med den andras nummer
  (25/11: `GuardTest.snapshotSwapDuringAFixNeverBreaksTheStep` kastade IndexOutOfBounds inom några byten). iOS är main-actor
  och har inte felet, så det syns aldrig i den delade motorns vektorer. Regel: allt som laddtråden byter och huvudtråden läser
  går genom `Guard`s lås (`@Synchronized`), och ett fält som sätts på laddtråden är `@Volatile`.

- `Location.hasSpeed()` falskt eller en noggrannhet sämre än motorns `maxAccuracyM` är inget bil-läge (wifi, mobilmast, inomhus).
  Utan telefonens fart räknar motorn fart och kurs ur hoppet mellan två lägen, och ett hopp på 150 m inomhus blev 108 km/h och
  en halkvarning (v87, 25/11). Appen lämnar bara färska lägen med noggrannhet och egen fart till motorn; självstoppet får de
  dåliga som tid, aldrig som förflyttning.

- android.yml har fem jobb som hämtar från Maven Central samtidigt, och Maven Central svarar ibland *429 Too Many Requests*
  (3/12: introprov föll så i körning 47200997953, butiksbilder i 47208429338). Ett rött jobb läses i loggen innan koden
  misstänks: står det 429 är det hämtningen, och jobbet körs om. Samma sak lokalt: bygget görs om tills det går.
- uiautomator ser bara det som ligger på skärmen. En rad under vecket i en Compose-sida (Inställningar blev längre än skärmen
  3/12) finns inte i dumpen förrän sidan har svepts dit, och texten i en yta med `clearAndSetSemantics` finns bara i ytans
  beskrivning. Introprovet sveper före `ser`, och fotostudion trycker på radens text (`scripts/fototryck.sh`) i stället för på
  en procent av skärmen. En knapp med fast bredd (`YellowPill`, 220 dp) rymmer inte en lång text: läs bilden, inte bara loggen.
- Introprovet går hela Android-brädan sedan 4/12 (`scripts/introprov.sh a|b|c|d|aldre`, sex delar i matrisen i android.yml,
  APK:n hämtas från jobbet build). Fyra läxor ur de första körningarna: (1) `adb shell wm size` säger 320x640 på båda emulatorerna
  och är inte skärmen provet trycker på. Måtten tas ur uiautomator-dumpen (1080x1920 på API 34, 640x1280 på API 32), och svep räknas
  i procent av dem. `wm size reset` gav bilder om 320 px. (2) En systemruta är ett eget fönster, och dumpen bär bara det aktiva
  fönstret: appens sida 1a har raderna *Exakt* och *Tillåt inte* som text, så ett tryck på *Tillåt inte* innan rutan har kommit
  träffar appens rad. Vänta in rutan på ett ord som bara den har. (3) Text som ligger under den flytande flikraden finns i dumpen
  men går inte att trycka på: svep den fri först. (4) Emulatorn är 411 × 731 dp, kortare än en telefon: sista raderna på 1a och
  slutskärmen ligger under vecket där, och en sida som har rullats står kvar rullad när föraren kommer tillbaka från en ruta.
  (5) Introprovet körs bara med knappen i android.yml, aldrig på main. Volympanelen (10/12, DECISIONS #1095) tog bort raden provet
  letade efter, och det syntes först 17/12. Ändras en skärm som provet läser: kör android.yml med knappen på grenen före sammanslagningen.
- **En FCM-tjänst gör jobbet innan `onMessageReceived` returnerar (4/12, DECISIONS #1055).** 0.4.3 (95) lämnade läsningen av
  läget och `notify` till en korutin och returnerade direkt. Fyra provnotiser till Bengts Galaxy J6 togs emot av Google (200) och
  ingen syntes, minst av allt med skärmen släckt: telefonen håller appen vaken bara medan metoden körs. Metoden körs redan på en
  bakgrundstråd, så `runBlocking` med en tidsgräns är rätt, och varje utfall loggas med `Log.w`/`Log.i` i stället för en tyst
  `runCatching`. En kanals vikt går inte att höja på en telefon där kanalen redan finns: en ny vikt kräver ett nytt id.
- **När ett krav tas bort ska varje väg som frågar om det prövas efter ett nej (25/12, DECISIONS #1184).** #1162 gjorde *Enheter i
  närheten* frivilligt, men vippan i `onAutostartToggle` hade kvar det i sin lista över det som saknas. Efter ett nej kom samma ruta
  tillbaka vid varje tryck i 0.4.6, och inget prov gick den vägen. En frivillig behörighet frågas högst en gång och får aldrig
  stå mellan föraren och påslaget. Androids sida om *Tillåt alltid* visas två gånger: backar föraren utan att välja båda gångerna
  slutar Android fråga (introprov, väg K), och då är telefonens sida för appen enda vägen.
- **Ett räknarord som köas i bakgrunden lämnar telefonen först när appen öppnas eller vakten står stilla (25/12, DECISIONS #1185).**
  Räknaren skickar aldrig ur en mottagare. På en telefon där självstarten är av går vakten inte, så ett ord som `BootReceiver` köar
  (`sjalvstart_notis visad`) skickas bara om föraren öppnar appen: talet är ett golv och säger inget om de tysta telefonerna. Det som
  ska mäta dem räknas där föraren är i appen (trycket, påslaget) och skickas då direkt, för den som ger upp öppnar kanske aldrig appen igen.
- **Ska en tyst telefon räknas måste telefonen själv komma ihåg att säga till (26/12, DECISIONS #1193).** `Sjalvstartsveckan` lägger ett
  enda jobb (`JobScheduler`) som körs när veckan är slut och det finns nät. Tre fällor: ett jobb med nätvillkor kräver
  `ACCESS_NETWORK_STATE` från targetSdk 34, annars kastar `schedule()`; `setPersisted` kräver `RECEIVE_BOOT_COMPLETED`; och Android kör
  jobbet när det passar, så det som ska räknas skrivs när det händer och fönstret stängs på klockan, inte på jobbet.
  Med ett debugbygge körs jobbet direkt med `adb shell cmd jobscheduler run -f se.halkvakt.app 1193`.
- **En gräns för GPS-hopp räknas i fart, inte bara i meter (27/12).** Resans kilometer kastade varje steg på 500 m eller mer. Långt från
  faror kommer positionen var 15:e sekund (`CadencePolicy.FAR_MS`), och i 120 km/h är det 500 m; efter en tunnel är steget hela
  tunneln. Bilens egna steg kastades som hopp. `TripDistance` prövar steget mot tiden som gått. Prova varje regel om steg mellan
  lägen i alla tre takterna och över ett glapp.
- **En koppling till en annan app öppnas med appens eget sammanhang, aldrig med skärmens (28/12, kort #732).** Raden *Låt appen vara vaken*
  frågade Google Play om appens vila med skärmen som avsändare. På Android 10 och äldre går frågan över en tjänstekoppling, och Android
  river den när skärmen byggs om (vridning, upplåsning). Kommer svaret efteråt kopplar biblioteket ner en gång till på en egen tråd, och
  appen dör: `runCatching` runt anropet hjälper inte. Bengts J6 väntade 1 min 26 s på svaret när den var nyväckt. Emulatorn är API 30 och
  går aldrig den vägen, så felet provas på en telefon med Android 10: skärmen vrids medan telefonen är belastad och Google Play startar kallt.
- **Android minns varför appen dog, men glömmer det senaste när telefonen startas om (31/12, DECISIONS #1201).** `getHistoricalProcessExitReasons`
  (Android 11+) ger skälet utan någon behörighet för den egna appen. Uppmätt på Android 14 i emulatorn, med vakten på: `am crash` ger 4,
  `kill -9` ger 2 med status 9, tvångsstopp 10, en uppdatering 16, en borttagen behörighet 8. Efter krasch, signal 9 och borttagen behörighet
  startar Android om vakten av sig själv. Att svepa bort appen ur listan dödar den inte. Efter en omstart av telefonen var skälen från de
  senaste två minuterna borta. Passet hör till den ÄLDSTA döden efter att det började: den omstartade processen kan också dö innan nästa
  pass. Läs listan för hand med `adb shell dumpsys activity exit-info se.halkvakt.app`; ordet står i ett debugbygges logg (`Avbrott`), som `skäl:borta`. Tiden vakten var borta räknas
  från den dödens tid till starten; i emulatorn är det sekunder, och ett långt tal kan vara en parkerad bil.
- **Räknarens kö rymmer 50 ord och kastar de äldsta (1/1 2027, DECISIONS #1210).** En start som hittar ett avbrutet pass lägger minst tre ord
  i kön (fyra med skälet), och kön går iväg först när appen öppnas eller bilen har stått stilla i 30 sekunder. En telefon vars vakt startas om gång på gång under en
  resa kan alltså få iväg högst 12–16 avbrott åt gången, och summan på servern är ett golv. Det som ska räknas
  per telefon förs i en egen rad i telefonen och blir ett ord först när kön skickas, sist i kön.

## 6 · Innan du kodar
1. Läs bedömningen (`docs/BEDOMNING-*.md`) + relevant kort på tavlan (BACKLOG avvecklad 26/9).
2. UI-arbete → läs `skills/compose-state-and-effects/SKILL.md`.
3. Coroutines/Flow-arbete → läs `skills/kotlin-concurrency-and-flow/SKILL.md`.
4. Motorändring → kör replay-vektorerna, uppdatera vid avsiktlig beteendeändring.
