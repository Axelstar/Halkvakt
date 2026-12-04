#!/bin/bash
# Notisprovet (maestro.yml, delen notis): en påhittad notis läggs i simulatorn med `xcrun simctl push`, med samma form som
# servern skickar (apnsKropp i supabase/functions/app-push/regler.ts, slaget varning). Ingenting går genom servern, Apple
# eller någon riktig telefon: simctl lämnar filen direkt till simulatorn. Körs från katalogen där bilderna ska hamna.
set -uo pipefail
UDID=$1
HAR=$(cd "$(dirname "$0")" && pwd)
# Formen här är en kopia av apnsKropp. Ändras den där ska provet ändras med den, annars prövar det en notis som inte finns.
grep -qF 'JSON.stringify({ aps: { alert: { title: u.rubrik, body: u.text }, "thread-id": `halkvakt.${u.slag}` }, slag: u.slag, ...erbj })' \
  "$HAR/../../supabase/functions/app-push/regler.ts" || { echo "apnsKropp har ändrats: rätta notisens form i $0"; exit 1; }
fel=0
mkdir -p bilder
skicka() {   # rubrik, text, bildens namn
  printf '{"aps":{"alert":{"title":"%s","body":"%s"},"thread-id":"halkvakt.varning"},"slag":"varning"}' "$1" "$2" > prov.apns
  cat prov.apns; echo
  xcrun simctl push "$UDID" se.halkvakt.app prov.apns || fel=1
  sleep 3
  xcrun simctl io "$UDID" screenshot "bilder/$3.png" || fel=1
}
# Ett försök till bara när Maestros drivare aldrig kom igång, efter en omstart av simulatorn (körning 47326509083: drivaren
# kom inte igång före 1-intro, och resten föll av det). Ett flöde som faller på en text körs inte om.
flode() {
  maestro --device "$UDID" test "$HAR/$1.yaml" 2>&1 | tee flode.log; local rc=${PIPESTATUS[0]}
  if [ "$rc" -ne 0 ] && grep -q 'driver not ready' flode.log; then
    echo "andra försöket för $1"
    xcrun simctl shutdown "$UDID"; xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b
    maestro --device "$UDID" test "$HAR/$1.yaml"; rc=$?
  fi
  [ "$rc" -eq 0 ] || { echo "FEL i $1"; fel=1; }
}
flode 1-intro
skicka "PROV 1: Gul varning för blixthalka" "Det här är ett prov i simulatorn, ingen riktig varning." notis-02-banner-appen-i-bakgrunden
flode 2-notiscentret
flode 3-vakten
# Med vakten igång och appen framme visar appen ingen notis från servern (DECISIONS #1039).
skicka "PROV 2: Gul varning för blixthalka" "Prov i simulatorn medan vakten går och appen är framme." notis-07-vakten-gar-appen-framme-ingen-banner
flode 4-hem
skicka "PROV 3: Gul varning för blixthalka" "Prov i simulatorn medan vakten går och appen ligger i bakgrunden." notis-09-banner-vakten-gar-appen-i-bakgrunden
flode 5-slut
exit $fel
