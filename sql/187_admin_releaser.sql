-- 187: Releaser i admin.halkvakt.se (DECISIONS #1126). Idempotent.
-- admin_releaser: förslag på releaser och det som har släppts, per plattform (iphone, android, bada = båda apparna, webb), med version, datum,
-- en kort överblick och länkar till artefakten och Claudes beskrivningssida. Sidan Teamet → Releaser skriver raderna
-- (edge-funktionen admin, delen releaser, under menyvalet prioriteringar).
-- status: forslag (datum = tänkt datum, får saknas) eller slappt (datum = när den gick ut).
-- prd: releasens beskrivning i Markdown, i en PRD:s form (problemet, mål, utanför, berättelser, krav, mått, öppna frågor, tidplan).
-- En ny release får mallen ifylld av admin-funktionen. admin_releaser_kommentar: teamets kommentarer på beskrivningen, så länge
-- releasen är ett förslag (Malin 14/12).
CREATE TABLE IF NOT EXISTS admin_releaser (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'forslag' CHECK (status IN ('forslag', 'slappt')),
  plattform text NOT NULL CHECK (plattform IN ('iphone', 'android', 'bada', 'webb')),
  version text NOT NULL DEFAULT '' CHECK (length(version) <= 40),
  datum date,
  rubrik text NOT NULL CHECK (length(rubrik) BETWEEN 1 AND 120),
  overblick text NOT NULL DEFAULT '' CHECK (length(overblick) <= 4000),
  artifakt text CHECK (artifakt IS NULL OR artifakt ~ '^https://'),
  beskrivning text CHECK (beskrivning IS NULL OR beskrivning ~ '^https://'),
  prd text NOT NULL DEFAULT '' CHECK (length(prd) <= 50000),
  skapad timestamptz NOT NULL DEFAULT now(),
  andrad timestamptz NOT NULL DEFAULT now(),
  andrad_av text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS admin_releaser_datum_idx ON admin_releaser (datum DESC NULLS FIRST);
ALTER TABLE admin_releaser ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS admin_releaser_kommentar (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  release uuid NOT NULL REFERENCES admin_releaser (id) ON DELETE CASCADE,
  text text NOT NULL CHECK (length(text) BETWEEN 1 AND 4000),
  av text NOT NULL,
  skapad timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_releaser_kommentar_release_idx ON admin_releaser_kommentar (release, skapad);
ALTER TABLE admin_releaser_kommentar ENABLE ROW LEVEL SECURITY;

-- Låst dubbelt: RLS utan policy och REVOKE. Bara service_role (admin-funktionen) når tabellen.
REVOKE ALL ON TABLE admin_releaser, admin_releaser_kommentar FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE admin_releaser, admin_releaser_kommentar FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE admin_releaser, admin_releaser_kommentar FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE admin_releaser TO service_role;
    GRANT ALL ON TABLE admin_releaser_kommentar TO service_role;
  END IF;
END $$;

-- Det som redan har släppts, ur STATUS.md (raden står i overblick). Läggs bara in när tabellen är tom.
INSERT INTO admin_releaser (status, plattform, version, datum, rubrik, overblick, andrad_av)
SELECT * FROM (VALUES
  ('slappt', 'iphone', '0.4.0', DATE '2026-11-14', 'iPhone 0.4.0 i App Store', 'Godkänd av App Review enligt App Store Connects svar (STATUS 14/11).', 'sql/187'),
  ('slappt', 'android', '0.4.0 (49)', DATE '2026-11-14', 'Android 0.4.0 i Google Play', 'Publicerad i produktion, med introduktionen och nya butikssidan (STATUS 14/11, DECISIONS #862).', 'sql/187'),
  ('slappt', 'iphone', '0.4.1 (73)', DATE '2026-11-25', 'iPhone 0.4.1 i App Store', 'Ute i App Store enligt Bengt (STATUS 25/11).', 'sql/187'),
  ('slappt', 'iphone', '0.4.2 (76)', DATE '2026-11-27', 'iPhone 0.4.2 i App Store', 'Släppt av Axel (STATUS 27/11).', 'sql/187'),
  ('slappt', 'android', '0.4.2 (79)', DATE '2026-11-28', 'Android 0.4.2 i Google Play', 'Godkänd av Google och publicerad till alla 28/11 00.03, med självstarten rättad (STATUS 28/11, DECISIONS #974, #975).', 'sql/187')
) AS v(status, plattform, version, datum, rubrik, overblick, andrad_av)
WHERE NOT EXISTS (SELECT 1 FROM admin_releaser);

-- Den första beskrivningen (Malin 14/12): kommunnotiserna i 0.4.4, som ligger i TestFlight. Läggs in en gång.
INSERT INTO admin_releaser (status, plattform, version, datum, rubrik, overblick, prd, andrad_av)
SELECT 'forslag', 'bada', '0.4.4 (105) · 101', NULL, 'Kommunnotiserna: halka där du står',
  'Notis när det blir halt i kommunen där telefonen står, högst en per kommun och dag, halkperioder med påminnelse på måndagar och en ruta som säger varför. iPhone 0.4.4 (105) och Android versionCode 101 i TestFlight och testspåret (DECISIONS #1116).',
  $prd$# Kommunnotiserna: halka där du står

**Release:** iPhone 0.4.4 och Android 0.4.4 · **I TestFlight:** iPhone 0.4.4 (105), Android versionCode 101 · **Status:** förslag, inte släppt
**Ansvarig:** Axel · **Underlag:** DECISIONS #1116 (notisflödet), #1105, #1032, #1053 och #1054 (kommunfrågan i de publika släppen), #1034 (Android genom Firebase)

> Beskrivningen är ett förslag som kommenteras här innan releasen går ut. Det som står under *Öppna frågor* ska vara besvarat före släppet.

## Problemet

En förare som inte har vakten igång får i dag ingen förvarning om att det är halt där hen bor eller står parkerad. Halkvakt säger bara till under körning. Malin och Axel vill att appen säger till en gång när det blir halt i den kommun där telefonen står, men utan att bli brus: en förare som får en notis varje dag under en hel vinter slutar läsa dem, och en notis under körning stör.

## Mål

1. **En notis när det betyder något:** föraren får veta när det blir halt i kommunen där telefonen står, högst en gång per kommun och dag.
2. **Tystnad går att förstå:** under en halkperiod kommer en påminnelse varje måndag, och rutan säger att ingen notis betyder att halkan fortsätter.
3. **Ingen notis under körning:** en kommunnotis visas aldrig medan vakten går på Android. På iPhone visar iOS notisen när appen ligger i bakgrunden.
4. **Ingenting mer om föraren lämnar telefonen:** releasen skickar inget nytt. Den använder bara det föraren redan har sagt ja till.

## Utanför releasen

- **Admins egna kommunutskick** ändras inte. De går som förut.
- **Kommuner där telefonen brukar vara** räknas inte längre för de automatiska notiserna, bara den där telefonen står eller senast stod. Att få notiser för hemkommunen när man är bortrest är ett senare beslut.
- **Malins dagliga variant** (*halka råder i kommunen, kör säkert* varje dag i en halkperiod) är inte valt, eftersom den blir brus (#1116).
- **Rösten vid start och kommunens läge på startsidan** står öppna i #1116 och byggs i egna steg.

## Användarberättelser

**Föraren som har sagt ja till kommunvarningar**
- Som förare vill jag få en notis när det blir halt i kommunen där bilen står, så att jag vet det innan jag sätter mig i bilen.
- Som förare vill jag få en notis när jag kommit till en ny kommun med halka och stått där en stund, så att jag vet vad som gäller där jag är nu.
- Som förare vill jag kunna trycka på notisen och se varför jag fick den och vad som händer sen, så att jag förstår varför appen säger till och när den tiger.
- Som förare vill jag kunna stänga av kommunvarningarna med reglaget *Varningar inom kommunen*, så att jag slipper dem om jag inte vill ha dem.

**Föraren som kör**
- Som förare på Android vill jag inte få en kommunnotis medan vakten går, så att jag inte störs under körning. Notisen visas när vakten stannar samma dag.

**Teamet i admin**
- Som admin vill jag se vilka notiser som gick ut och till hur många, så att jag kan följa att flödet gör det det ska.

## Krav

### Måste finnas (P0)

| Krav | Klart när |
| --- | --- |
| Bara telefonerna som står i kommunen, eller senast stod där, får dess notis | En telefon som bara brukar vara i kommunen får ingen notis (prövat lokalt 12/12) |
| Dagtid 06–21 | Det som rapporteras på natten går ut 06.00, och natten ger 0 notiser |
| Högst en notis per kommun och dag, utom när SMHI höjer nivån | En andra körning samma dag ger 0 |
| Halkperioden: börjar på den tionde halkdagen på 30 dagar, påminnelse måndagar från 06.30, slut efter 7 dagar i rad utan halka | Lund (10 halkdagar) fick *Halkperioden har börjat*, Höör (8 dagar utan) *Halkperioden är över* i provet 12/12 |
| Ny kommun efter minst 10 minuters stillastående, en gång per telefon, kommun och dag | 5 minuter gav inget och 10 minuter en notis, en gång |
| Rutan med *Varför du fick den* och *Vad händer sen* när föraren trycker på notisen, i båda apparna | Provnotisen push_utskick 19 öppnade rutan i full höjd på Axels iPhone i 0.4.4 (105) |
| Reglaget *Varningar inom kommunen* av betyder inga notiser | Telefonen med reglaget av fick inget i provet 12/12 |
| Notisen kommer fram på Android | En kommunnotis syns på en Android-telefon med versionCode 101 *(öppet, se nedan)* |

### Bra att ha (P1)

- En Android-notis som kommer under körning hålls och visas när vakten stannar samma dag (byggt 12/12).
- Notisen *Det kan frysa på* vid frysrisk som inte fanns i går, både i och utanför en halkperiod.

### Senare (P2)

- Kommunens läge på startsidan och rösten vid start (#1116, öppet).
- Trösklarna (10 av 30 dagar, 7 dagar, måndag 06.30, 10 minuter) justeras när vi sett en vinter. De är Claudes förslag och kan ändras på Axels ord.

## Hur vi vet att det fungerar

| Mått | Var det läses | Förslag på mål |
| --- | --- | --- |
| Notiser per kommun och dag | Admin → Notiser (push_utskick) | Aldrig mer än en per kommun och dag, utom SMHI-höjning |
| Andel förare som stänger av *Varningar inom kommunen* första månaden | Appens anonyma räknare (inställning ändrad) | Under 10 % |
| Notiser som når fram på Android | Googles svar i app-push mot notiser som visas | Varje provnotis syns på telefonen |
| Notiser under körning | Felrapporter och teamets egna körningar | Inga på Android |

Målen är förslag att diskutera här, inte beslutade.

## Öppna frågor

- **Kommer notisen fram på Android?** 4/12 gav fyra provnotiser till Bengts telefon (0.4.3 (95)) svar 200 från Google men ingen notis. *Axel, blockerar släppet på Android.*
- **När slås brytaren om från skugga?** Serverdelen (sql/183) räknar i skugga tills Axel slår om. *Axel.*
- **Gäller trösklarna** (10 av 30 dagar, 7 dagar, måndag 06.30, 10 minuter) till släppet? *Axel och Malin.*
- **Är integritetstexten och butikernas uppgifter i fas** med att bara den kommun där telefonen står används för de automatiska notiserna? *Axel.*

## Tidplan och beroenden

1. Android: provnotisen syns på en telefon med versionCode 101.
2. Brytaren slås om från skugga när teamet sagt ja här.
3. iPhone 0.4.4 skickas till App Review och Android 0.4.4 till Google Play, efter att kommentarerna här är besvarade.$prd$, 'sql/187'
WHERE NOT EXISTS (SELECT 1 FROM admin_releaser WHERE rubrik = 'Kommunnotiserna: halka där du står');
