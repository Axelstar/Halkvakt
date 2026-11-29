#!/usr/bin/env bash
# Introduktionens vägar på en emulator (kort #652; android.yml, jobbet introprov). Från en nollställd app: välkomstens bilder (V)
# och fem vägar: A (ja till allt), K (inte nu), L (backar från sidan utan "Tillåt alltid" och väljer det sedan i telefonens
# inställningar), M (ungefärlig plats) och N (tillåt inte). Emulatorn ställs på svenska,
# och texten i varje ruta från Android skrivs ut, så att introduktionens knappnamn går att stämma av mot systemets.
# Trycker på text (uiautomator), som demovideo.sh. Ett steg som saknas skriver MISSING och provet faller på slutet.
set -u
mkdir -p /tmp/introprov
APK=android/app/build/outputs/apk/debug/app-debug.apk
PKG=se.halkvakt.app
FEL=0
adb root >/dev/null 2>&1; sleep 2
adb shell "setprop persist.sys.locale sv-SE; setprop ctl.restart zygote" >/dev/null 2>&1
sleep 25; adb wait-for-device; until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 2; done; sleep 8
echo "locale: $(adb shell getprop persist.sys.locale | tr -d '\r')"
adb shell wm size 1080x2340; adb shell wm density 420
adb install -r "$APK"

dump() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > /tmp/u.xml 2>/dev/null; }
find_xy() { python3 - "$1" <<'P'
import re,sys,html
want=sys.argv[1].lower()
s=open('/tmp/u.xml',encoding='utf-8',errors='ignore').read()
for m in re.finditer(r'<node [^>]*>',s):
    n=m.group(0)
    t=html.unescape((re.search(r' text="([^"]*)"',n) or [0,''])[1]).lower()
    d=html.unescape((re.search(r'content-desc="([^"]*)"',n) or [0,''])[1]).lower()
    if want in (t,d):
        a,b,c,e=map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups())
        print((a+c)//2,(b+e)//2); break
P
}
# every text on the screen that does not belong to the app: what Android's own dialog says
systemtext() { dump; python3 - "$1" <<'P'
import re,sys,html
s=open('/tmp/u.xml',encoding='utf-8',errors='ignore').read()
ut=[]
for m in re.finditer(r'<node [^>]*>',s):
    n=m.group(0)
    if 'package="se.halkvakt.app"' in n: continue
    t=html.unescape((re.search(r' text="([^"]*)"',n) or [0,''])[1]).strip()
    if t and t not in ut: ut.append(t)
print("SYSTEMRUTA %s: %s" % (sys.argv[1], " | ".join(ut)))
P
}
tap() { for i in $(seq 1 "${2:-8}"); do dump; xy=$(find_xy "$1"); if [ -n "$xy" ]; then echo "tap '$1' @ $xy"; adb shell input tap $xy; sleep 2; return 0; fi; sleep 1; done; echo "MISSING '$1'"; FEL=$((FEL+1)); return 1; }
tap_any() { for i in 1 2 3 4 5; do for t in "$@"; do dump; xy=$(find_xy "$t"); [ -n "$xy" ] && { echo "tap '$t' @ $xy"; adb shell input tap $xy; sleep 2; return 0; }; done; sleep 1; done; echo "MISSING any of: $*"; FEL=$((FEL+1)); return 1; }
ser() { for i in 1 2 3 4 5 6; do dump; [ -n "$(find_xy "$1")" ] && { echo "ser '$1'"; return 0; }; sleep 1; done; echo "MISSING skärmen '$1'"; FEL=$((FEL+1)); return 1; }
shot() { adb exec-out screencap -p > "/tmp/introprov/$1.png"; }
ny() { adb shell pm clear $PKG >/dev/null; adb shell am start -S -W -n $PKG/.MainActivity >/dev/null; sleep 4; echo "=== väg $1"; ser "Kom igång"; }
tillplatsen() { tap "Kom igång"; ser "Nu slår vi på vakten"; tap "Fortsätt"; sleep 2; }
exaktplats() { tap_any "Exakt" "Precise"; tap_any "När du använder appen" "När appen används" "While using the app"; ser "Bra. En sida till: Alltid"; }
notiserna() { ser "Se varningen på skärmen"; tap "Fortsätt"; sleep 2; systemtext notiser; tap_any "Tillåt" "Allow"; ser "Notiser"; tap "Fortsätt"; }

# V: välkomstens tre bilder (DECISIONS #979). De byts av sig själva efter 5,5 sekunder och stannar på den sista; ett tryck
# byter bild. Provet väntar in den sista, trycker sig till den första och ser de två följande komma av sig själva.
ny V; sleep 8; ser "Vi varnar för"; ser "Fartkameror"; shot V3-ikonerna
dump; xy=$(find_xy "Vi varnar för"); echo "tryck på bilden @ $xy"; adb shell input tap $xy
ser "Varnad innan du är framme"; shot V1-kartan; ser "En röst i bilen, inget att titta på"; shot V2-rosten
sleep 8; ser "Vi varnar för"; adb shell input swipe 540 1600 540 700 400; sleep 2; shot V4-ansvaret; ser "Frysrisk"; ser "Halkvakt är ett stöd, inte en garanti. Den varnar för halka främst på de större vägarna där Trafikverket rapporterar väglaget, och är ofta tyst på mindre vägar och gator. Att den är tyst betyder inte att vägen är fri från halka. Kör alltid efter väglaget."

# A: ja till allt. Platsen, sedan "Tillåt alltid" på Androids sida, och sist rutorna om fysisk aktivitet och enheter i närheten
ny A; tillplatsen; systemtext platsen; shot A1-platsrutan; exaktplats; shot A2-alltid; tap "Fortsätt"; sleep 3
systemtext platssidan; shot A3-platssidan; tap_any "Tillåt alltid" "Tillåt hela tiden" "Allow all the time"; adb shell input keyevent 4; sleep 3
systemtext aktivitet; shot A4-aktivitetsrutan; tap_any "Tillåt" "Allow"; sleep 2; systemtext enheter; shot A5-enhetsrutan; tap_any "Tillåt" "Allow"
ser "Platsen är klar"; ser "Självstart när du kör"; shot A6-platsen-klar; tap "Fortsätt"
notiserna; ser "Vakten är redo"; ser "Själv när du kör"; shot A7-vakten-ar-redo; tap "Klar"; ser "Planera resa"; shot A8-startsidan
dump; [ -z "$(find_xy "Starta vakten")" ] || { echo "MISSING: startsidan har Starta vakten fast självstarten är på"; FEL=$((FEL+1)); }
# Tas "Tillåt alltid" bort i telefonens inställningar medan vippan är på, säger raden under vippan det, med vägen dit
adb shell pm revoke $PKG android.permission.ACCESS_BACKGROUND_LOCATION; adb shell am start -S -W -n $PKG/.MainActivity >/dev/null; sleep 4
tap "INSTÄLLNINGAR"; tap "Start"; shot A9-installningar-utan-alltid
ser "Vakten kan inte starta själv nu: platsen står inte på Tillåt alltid. Tryck Öppna inställningar, sedan Behörigheter och Plats, och välj Tillåt alltid."

# K: tillåter platsen, väljer "Inte nu, jag startar själv"
ny K; tillplatsen; exaktplats; tap "Inte nu, jag startar själv"; ser "Du startar vakten själv"; shot K2-startar-sjalv; tap "Fortsätt"
notiserna; ser "Redo när du startar"; shot K3-redo-nar-du-startar; tap "Klar"; ser "Starta vakten"; shot K4-startsidan
# Inställningar, Start: raden under vippan säger att självstarten kräver "Tillåt alltid"
tap "INSTÄLLNINGAR"; tap "Start"; shot K5-installningar-start
ser "Kräver att platsen står på Tillåt alltid. Slå på här och välj Tillåt alltid på sidan som öppnas."

# L: backar från sidan utan att välja "Tillåt alltid". Länken leder sedan till appens sida i telefonens inställningar,
# och med "Tillåt alltid" vald där går introduktionen vidare av sig själv när föraren är tillbaka
ny L; tillplatsen; exaktplats; tap "Fortsätt"; sleep 3; systemtext platssidan; shot L1-platssidan
adb shell input keyevent 4; sleep 3; ser "Du startar vakten själv"; shot L2-startar-sjalv
tap "Ändra till Alltid"; sleep 3; systemtext appsidan; shot L3-appsidan
tap_any "Behörigheter" "Permissions"; tap_any "Plats" "Location"; systemtext platssidan-igen; tap_any "Tillåt alltid" "Tillåt hela tiden" "Allow all the time"; shot L4-tillat-alltid
adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 3
systemtext efter-installningarna; tap_any "Tillåt" "Allow"; sleep 2; tap_any "Tillåt" "Allow"
ser "Platsen är klar"; shot L5-platsen-klar; tap "Fortsätt"
notiserna; ser "Vakten är redo"; shot L6-vakten-ar-redo

# M: väljer ungefärlig plats
ny M; tillplatsen; tap_any "Ungefärlig" "Approximate"; shot M1-ungefarlig; tap_any "När du använder appen" "När appen används" "While using the app"
ser "Exakt plats behövs"; shot M2-exakt-behovs; tap "Fortsätt utan exakt plats"
notiserna; ser "Nästan redo"; shot M3-nastan-redo; tap "Gör det senare"; ser "Starta vakten"

# N: tillåter inte platsen. Startsidan har då bara knappen Öppna inställningar (DECISIONS #981), och provet trycker på den
ny N; tillplatsen; tap_any "Tillåt inte" "Don’t allow" "Don't allow"
ser "Vakten kan inte varna"; shot N1-kan-inte-varna; tap "Fortsätt utan plats"
notiserna; ser "Nästan redo"; shot N2-nastan-redo; tap "Gör det senare"; ser "VAKTEN"; ser "Vakten kan inte varna"; shot N3-startsidan
tap "Öppna inställningar"; sleep 3; shot N4-oppna-installningar; systemtext efter-oppna; dump
python3 - <<'P'
import re,html
s=open('/tmp/u.xml',encoding='utf-8',errors='ignore').read()
print("SKÄRMENS TEXT EFTER ÖPPNA INSTÄLLNINGAR UTAN PLATS: " + " | ".join(dict.fromkeys(html.unescape(t) for t in re.findall(r' text="([^"]+)"',s))))
P

ls -la /tmp/introprov
echo "saknade steg: $FEL"
[ "$FEL" = "0" ]
