#!/usr/bin/env bash
# Introduktionens vägar på en emulator (kort #652; android.yml, jobbet introprov), som variant 2 den 3/12. Från en nollställd
# app: välkomstens bilder (V) och fem vägar: A (ja till allt), K (manuellt på allt, sedan startsidans ruta, bladet, reglaget
# och Integritet), L (backar från sidan utan "Tillåt alltid", väljer det i telefonens inställningar, säger ja på frågan och
# Tillåt inte i notisrutan), M (ungefärlig plats) och N (tillåt inte). Emulatorn ställs på svenska,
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
# text anywhere on the screen, also inside a picture's description (the welcome pictures are one element each for TalkBack)
har() { for i in 1 2 3 4 5 6; do dump; grep -qF "$1" /tmp/u.xml && { echo "har '$1'"; return 0; }; sleep 1; done; echo "MISSING texten '$1'"; FEL=$((FEL+1)); return 1; }
tillfragan() { tap "Fortsätt"; sleep 3; systemtext platssidan; }
alltid() { tap_any "Tillåt alltid" "Tillåt hela tiden" "Allow all the time"; }

# V: välkomstens tre bilder (DECISIONS #979, nya som på iPhone 3/12). De byts av sig själva efter 5,5 sekunder och stannar på
# den sista; ett tryck byter bild.
# Provet väntar in den sista, trycker sig till den första och ser den andra komma av sig själv. Ansvaret står i den första.
ny V; sleep 12; har "Så får du ut mest av Halkvakt"; shot V3-mest; sleep 7; har "Så får du ut mest av Halkvakt"
adb shell input tap 540 1000; har "Hör om halkan innan du är där"; har "Ett stöd, inte en garanti"; shot V1-halkan
har "Planera resan, eller bara kör"; shot V2-resan

# A: ja till allt. Platsen, "Tillåt alltid" på Androids sida, rutorna om fysisk aktivitet och enheter i närheten, och sedan
# direkt frågan om kommunen (sidan Platsen är klar är borta), Androids notisruta och slutskärmen med fyra bockar
ny A; tillplatsen; systemtext platsen; shot A1-platsrutan; exaktplats; shot A2-alltid; tillfragan; shot A3-platssidan; alltid; adb shell input keyevent 4; sleep 3
systemtext aktivitet; shot A4-aktivitetsrutan; tap_any "Tillåt" "Allow"; sleep 2; systemtext enheter; shot A5-enhetsrutan; tap_any "Tillåt" "Allow"
ser "Få en varning innan du kör"; shot A6-fragan; tap "Ja, varna mig"; sleep 2; systemtext notiser; tap_any "Tillåt" "Allow"
ser "Vakten är redo"; ser "Vakten startar själv"; ser "Varningar inom kommunen"; ser "Pushnotiser under resans gång"; shot A7-vakten-ar-redo; tap "Klar"; ser "Planera resa"; shot A8-startsidan
dump; [ -z "$(find_xy "Starta vakten")" ] || { echo "MISSING: startsidan har Starta vakten fast självstarten är på"; FEL=$((FEL+1)); }
dump; [ -z "$(find_xy "För bästa upplevelse")" ] || { echo "MISSING: rutan För bästa upplevelse visas fast allt är på"; FEL=$((FEL+1)); }
tap "INSTÄLLNINGAR"; ser "Automatisk"; ser "Notiser om större varningar inom kommunen."; ser "Kommundata på"; shot A9-installningar
# Tas "Tillåt alltid" bort i telefonens inställningar medan vippan är på, säger raden under vippan det, med vägen dit
adb shell pm revoke $PKG android.permission.ACCESS_BACKGROUND_LOCATION; adb shell am start -S -W -n $PKG/.MainActivity >/dev/null; sleep 4
tap "INSTÄLLNINGAR"; tap "Start"; shot A10-installningar-utan-alltid
ser "Vakten kan inte starta själv nu: platsen står inte på Tillåt alltid. Tryck Öppna inställningar, sedan Behörigheter och Plats, och välj Tillåt alltid."

# K: manuellt på allt. Backar från Androids sida utan att välja, Fortsätt utan Alltid, Inte nu på frågan, Inte nu bara rösten
ny K; tillplatsen; exaktplats; tillfragan; adb shell input keyevent 4; sleep 3; ser "Du startar vakten"; ser "Låt vakten starta själv"; shot K1-startar-sjalv
tap "Fortsätt utan Alltid"; ser "Få en varning innan du kör"; tap "Inte nu"; ser "Få varningar under körningen"; ser "Halkvakt fungerar bäst med notiser."; shot K2-notiserna
tap "Inte nu, bara rösten"; ser "Redo när du startar"; ser "Startar inte av sig själv"; shot K3-redo-nar-du-startar
adb shell input swipe 540 1600 540 700 400; sleep 2; ser "Notiserna är av"; shot K3b-redo-nedre; tap "Klar"; ser "Starta vakten"; adb shell input swipe 540 1700 540 900 400; sleep 2
ser "För bästa upplevelse"; ser "Gå till Inställningar →"; shot K4-startsidan
# ⓘ öppnar bladet för allt som saknas, och knappen leder till appens flik Inställningar
tap "Läs mer"; ser "Självstart och notiser"; shot K5-bladet; tap "Gå till Inställningar"; ser "Manuell"; ser "Kräver att du delar din kommun. Tryck för att läsa mer och godkänna."; shot K6-installningar
# Reglaget öppnar bladet, aldrig Integritet. Ett tryck godkänner och Android frågar om notiser, som inte har frågats förut
tap "Varningar inom kommunen"; ser "Varningar inom din kommun"; ser "I nästa steg frågar Android om notiser. Välj Tillåt."; shot K7-bladet-kommun
tap "Godkänn och slå på notiser"; sleep 2; systemtext notiser-fran-bladet; tap_any "Tillåt" "Allow"
ser "Notiser om större varningar inom kommunen."; ser "För alla aktiva varningar."; shot K8-installningar-efterat
# Reglaget stängs utan att delningen stängs
tap "Varningar inom kommunen"; ser "Av. Din kommun delas fortfarande, ändra under Integritet."; shot K9-reglaget-av; tap "Varningar inom kommunen"; ser "Notiser om större varningar inom kommunen."
adb shell input swipe 540 1700 540 900 400; sleep 2; ser "Kommundata på"; tap "Integritet"; sleep 2; shot K10-integritet
adb shell input swipe 540 1700 540 600 400; sleep 2; ser "Dela min kommun"; shot K11-din-data; adb shell input swipe 540 1700 540 600 400; sleep 2; ser "Radera min data"; shot K11b-radera
# Dela min kommun av: varningarna slocknar och kräver nytt godkännande
tap "Radera min data"; sleep 3; ser "Du delar inte din kommun. Inget om den här telefonens plats är sparat hos oss."; shot K12-delar-inte
adb shell input keyevent 4; sleep 2; ser "Kräver att du delar din kommun. Tryck för att läsa mer och godkänna."
# Inställningar, Start: raden under vippan säger att självstarten kräver "Tillåt alltid"
tap "Start"; shot K13-installningar-start
ser "Kräver att platsen står på Tillåt alltid. Slå på här och välj Tillåt alltid på sidan som öppnas."

# L: backar från sidan utan att välja "Tillåt alltid". Öppna Inställningar på 1d leder till appens sida i telefonens
# inställningar, och med "Tillåt alltid" vald där går introduktionen vidare till frågan när föraren är tillbaka.
# Sedan ja på frågan men Tillåt inte i notisrutan: steget med Slå på i Inställningar, och slutskärmen med kommunen godkänd
ny L; tillplatsen; exaktplats; tillfragan; shot L1-platssidan
adb shell input keyevent 4; sleep 3; ser "Du startar vakten"; shot L2-startar-sjalv
tap "Öppna Inställningar"; sleep 3; systemtext appsidan; shot L3-appsidan
tap_any "Behörigheter" "Permissions"; tap_any "Plats" "Location"; systemtext platssidan-igen; alltid; shot L4-tillat-alltid
adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 3
systemtext efter-installningarna; tap_any "Tillåt" "Allow"; sleep 2; tap_any "Tillåt" "Allow"
ser "Få en varning innan du kör"; shot L5-fragan; tap "Ja, varna mig"; sleep 2; tap_any "Tillåt inte" "Don’t allow" "Don't allow"
ser "Få varningar under körningen"; ser "Slå på i Inställningar"; shot L6-notiserna-avslagna; tap "Inte nu, bara rösten"
ser "Vakten är redo"; adb shell input swipe 540 1600 540 700 400; sleep 2; ser "Du har godkänt kommundata, men notiserna är av. Slå på dem så får du varningarna."; shot L7-vakten-ar-redo

# M: väljer ungefärlig plats. Frågan om kommunen hoppas över, notissteget visas
ny M; tillplatsen; tap_any "Ungefärlig" "Approximate"; shot M1-ungefarlig; tap_any "När du använder appen" "När appen används" "While using the app"
ser "Exakt plats behövs"; shot M2-exakt-behovs; tap "Fortsätt utan exakt plats"
ser "Få varningar under körningen"; tap "Slå på notiser"; sleep 2; tap_any "Tillåt" "Allow"; ser "Nästan redo"; ser "Det här får du när platsen är på"; shot M3-nastan-redo; tap "Gör det senare"; ser "Starta vakten"

# N: tillåter inte platsen. Startsidan har då bara knappen Öppna inställningar (DECISIONS #981), och provet trycker på den
ny N; tillplatsen; tap_any "Tillåt inte" "Don’t allow" "Don't allow"
ser "Vakten kan inte varna"; shot N1-kan-inte-varna; tap "Fortsätt utan plats"
ser "Få varningar under körningen"; tap "Inte nu, bara rösten"; ser "Nästan redo"; shot N2-nastan-redo; tap "Gör det senare"; ser "VAKTEN"; ser "Vakten kan inte varna"; shot N3-startsidan
tap "Öppna inställningar"; sleep 3; shot N4-oppna-installningar; systemtext efter-oppna; dump
python3 - <<'P'
import re,html
s=open('/tmp/u.xml',encoding='utf-8',errors='ignore').read()
print("SKÄRMENS TEXT EFTER ÖPPNA INSTÄLLNINGAR UTAN PLATS: " + " | ".join(dict.fromkeys(html.unescape(t) for t in re.findall(r' text="([^"]+)"',s))))
P

ls -la /tmp/introprov
echo "saknade steg: $FEL"
[ "$FEL" = "0" ]
