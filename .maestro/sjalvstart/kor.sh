#!/bin/bash
# Självstartsprovet (maestro.yml, delen sjalvstart; kort #700, DECISIONS #1049): en påhittad bilresa i simulatorn. Vakten startas och
# stoppas för hand i Göteborg, så att parkeringsstaketet läggs där; efter stoppregelns tio minuter kör "bilen" norrut, först
# 600 m i 14 km/h (en långsam utfart: provet ska missa bilfarten och lägga ett nytt staket) och sedan 4 km i 72 km/h (nästa staket
# ska väcka appen och provet starta vakten). Sist fotas självstartsloggen och filen skrivs ut ur simulatorns appkatalog.
# Det bevisar logiken med iOS staketmotor, inte iOS fördröjning i en riktig telefon eller omstarten av en bortsvept app.
# Körs från katalogen där bilderna ska hamna.
set -uo pipefail
UDID=$1
HAR=$(cd "$(dirname "$0")" && pwd)
fel=0
mkdir -p bilder
flode() {
  maestro --device "$UDID" test "$1" 2>&1 | tee flode.log; local rc=${PIPESTATUS[0]}
  if [ "$rc" -ne 0 ] && grep -q 'driver not ready' flode.log; then
    echo "andra försöket för $1"
    xcrun simctl shutdown "$UDID"; xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b
    maestro --device "$UDID" test "$1"; rc=$?
  fi
  [ "$rc" -eq 0 ] || { echo "FEL i $1"; fel=1; }
}
loggen() {   # självstartsloggen ur appens katalog i simulatorn (bara klockslag och händelser, ingen position)
  local d; d=$(xcrun simctl get_app_container "$UDID" se.halkvakt.app data 2>/dev/null) || return 0
  echo "== sjalvstart.json ($1)"; cat "$d/Library/Application Support/sjalvstart.json" 2>/dev/null || echo "(ingen fil)"; echo
}
flode "$HAR/../notis/1-intro.yaml"   # introduktionen med ja till allt, platsen på Alltid
flode "$HAR/2-start-stopp.yaml"
loggen "efter stoppet"
echo "väntar ut stoppregeln (10 min)"; sleep 615
# Linjen norrut från Göteborg (ny.yaml). 600 m ≈ 0,0054° latitud; 4 km ≈ 0,036°.
xcrun simctl location "$UDID" start --speed=4 --interval=1 57.7089,11.9746 57.7143,11.9746
sleep 160
loggen "efter den långsamma utfarten"
xcrun simctl location "$UDID" start --speed=20 --interval=1 57.7143,11.9746 57.7503,11.9746
sleep 150
xcrun simctl location "$UDID" clear
loggen "efter landsvägen"
xcrun simctl io "$UDID" screenshot bilder/sjalvstart-02-hemskarmen-efter-korningen.png || fel=1
flode "$HAR/3-loggen.yaml"
# Provet: loggen ska visa att ett staket lades och att vakten startade efter en väckning av staketet. Ett prov utan bilfart i
# utfarten beror på när iOS rapporterar utträdet (körning 47393786421: efter omkring 380 m, i slutet av den långsamma delen),
# så det skrivs ut men krävs inte.
d=$(xcrun simctl get_app_container "$UDID" se.halkvakt.app data)
f="$d/Library/Application Support/sjalvstart.json"
grep -q '"staket_lagt"' "$f" || { echo "FEL: loggen saknar staket_lagt"; fel=1; }
python3 -c 'import json,sys; r=json.load(open(sys.argv[1]))["rader"]; sys.exit(0 if any(x["vad"]=="startade" and x.get("vag")=="staket" for x in r) else 1)' "$f" \
  || { echo "FEL: ingen start efter en väckning av staketet"; fel=1; }
grep -q '"ingen_bilfart"' "$f" && echo "ett prov utan bilfart i loggen" || echo "inget prov utan bilfart: iOS rapporterade utträdet sent"
exit $fel
