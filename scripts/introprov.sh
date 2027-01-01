#!/usr/bin/env bash
# Introduktionens vägar på en emulator (kort #652; android.yml, jobbet introprov), som variant 2 den 3/12. Från en nollställd
# app: välkomstens bilder (V) och fem vägar: A (ja till allt), K (manuellt på allt, sedan startsidans ruta, bladet, reglaget
# och Integritet), L (backar från sidan utan "Tillåt alltid", väljer det i telefonens inställningar, säger ja på frågan och
# Tillåt inte i notisrutan), M (ungefärlig plats) och N (tillåt inte). Emulatorn ställs på svenska,
# och texten i varje ruta från Android skrivs ut, så att introduktionens knappnamn går att stämma av mot systemets.
# Trycker på text (uiautomator), som demovideo.sh. Ett steg som saknas skriver MISSING och provet faller på slutet.
#
# Brädans rader (4/12): argumentet väljer delen. Utan argument, eller `sidor`, går vägarna ovan. `a`, `b`, `c` och `d` går
# Android-brädans rader (Väg 1–8, grenarna från 4b och 1e, Ungefärlig plats) och `aldre` raderna för Android 12 och äldre,
# var och en från en nollställd app. Varje skärm får en bild och en textfil med allt som står på den, döpta
# <rad>-<steg>-<skärm>, och en rad i steg.tsv (raden, steget, skärmen, brädans namn på den, trycket som ledde dit och om
# skärmens rubrik, knapp och rader stämde). `avbrott`, `avbrott12` och `avbrott17` prövar i stället ordet för varför ett vaktpass avbröts
# (DECISIONS #1201), på Android 14 och 12. Brädans ord prövas med stor och liten bokstav; `^` framför ett ord prövar utan
# (appens små versaler), `~` att texten finns någonstans på skärmen, `reglage:Namn=på` ett reglages läge.
set -u
DEL="${1:-sidor}"; DEL="${DEL%17}"   # `sidor17` är vägarna i `sidor` på Android 17, och så för varje del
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

sidovagar() {
# V: välkomstens fyra bilder (DECISIONS #979, nya som på iPhone 3/12, fyra 4/12 i DECISIONS #1047). De byts av sig själva efter
# 6,5 sekunder och stannar på den sista; ett tryck på vänstra tredjedelen går tillbaka, ett tryck annars framåt.
# Provet väntar in den sista, trycker sig till den första och ser den andra komma av sig själv. Ansvaret står i den fjärde.
ny V; sleep 21; har "Du kör, du bedömer väglaget"; har "Tyst är inte samma som fritt"; shot V4-bedomer; sleep 8; har "Du kör, du bedömer väglaget"
adb shell input tap 180 1000; har "Så får du ut mest av Halkvakt"; shot V3-mest-bakat
adb shell input tap 540 1000; adb shell input tap 540 1000; har "Hör om halkan innan du är där"; shot V1-halkan
sleep 5; har "Planera resan, eller bara kör"; shot V2-resan

# A: ja till allt. Platsen, "Tillåt alltid" på Androids sida, rutorna om fysisk aktivitet och enheter i närheten, och sedan
# direkt frågan om kommunen (sidan Platsen är klar är borta), Androids notisruta och slutskärmen med fyra bockar
ny A; tillplatsen; systemtext platsen; shot A1-platsrutan; exaktplats; shot A2-alltid; tillfragan; shot A3-platssidan; alltid; adb shell input keyevent 4; sleep 3
systemtext aktivitet; shot A4-aktivitetsrutan; tap_any "Tillåt" "Allow"; sleep 2; systemtext enheter; shot A5-enhetsrutan; tap_any "Tillåt" "Allow"
ser "När det är halt i din kommun säger Halkvakt till"; shot A6-fragan; tap "Ja, varna mig"; sleep 2; systemtext notiser; tap_any "Tillåt" "Allow"
ser "Vakten är redo"; ser "Vakten startar själv"; ser "Varningar inom kommunen"; ser "Pushnotiser under resans gång"; shot A7-vakten-ar-redo; tap "Klar"; ser "Planera resa"; shot A8-startsidan
dump; [ -z "$(find_xy "Starta vakten")" ] || { echo "MISSING: startsidan har Starta vakten fast självstarten är på"; FEL=$((FEL+1)); }
dump; [ -z "$(find_xy "För bästa upplevelse")" ] || { echo "MISSING: rutan För bästa upplevelse visas fast allt är på"; FEL=$((FEL+1)); }
tap "INSTÄLLNINGAR"; ser "Automatisk"; ser "En notis när det är halt i kommunen, högst en om dagen, och vid varningar från SMHI."; shot A9-installningar
# The panel Rösten (DECISIONS #1095) pushed the groups below it off the first screen
adb shell input swipe 540 1700 540 900 400; sleep 2; ser "Kommundata på"; shot A9b-installningar-nedre
# Tas "Tillåt alltid" bort i telefonens inställningar medan vippan är på, ser vippan inte påslagen ut: den är av och grå, raden
# säger vad som saknas (DECISIONS #1051), och knappen öppnar Androids egen sida om platsen (#1184). Med ett ja är vippan på igen
adb shell pm revoke $PKG android.permission.ACCESS_BACKGROUND_LOCATION; adb shell am start -S -W -n $PKG/.MainActivity >/dev/null; sleep 4
tap "INSTÄLLNINGAR"; tap "Start"; shot A10-installningar-utan-alltid
ser "Vakten kan inte starta själv. Det här saknas i telefonens inställningar för Halkvakt: Plats: Tillåt alltid."; ser "Slå på självstart"
dump; ui has "reglage:Vaknar själv när du kör=av" | grep -q . && { echo "MISSING: vippan Vaknar själv ser påslagen ut utan Tillåt alltid"; FEL=$((FEL+1)); }
tap "Slå på självstart"; ser "Sista steget: Tillåt alltid"; shot A11-sista-steget; tap "Fortsätt"; sleep 3; systemtext platssidan-fran-start; shot A12-platssidan
alltid; adb shell input keyevent 4; sleep 3; shot A13-vippan-pa-igen; vippan_pa "väg A"

# K: manuellt på allt. Backar från Androids sida utan att välja, Fortsätt utan Alltid, Inte nu på frågan, Inte nu bara rösten
ny K; tillplatsen; exaktplats; tillfragan; adb shell input keyevent 4; sleep 3; ser "Du startar vakten"; ser "Låt vakten starta själv"; shot K1-startar-sjalv
tap "Fortsätt utan Alltid"; ser "När det är halt i din kommun säger Halkvakt till"; tap "Inte nu"; ser "Få varningar under körningen"; ser "Halkvakt fungerar bäst med notiser."; shot K2-notiserna
tap "Inte nu, bara rösten"; ser "Redo när du startar"; ser "Startar inte av sig själv"; shot K3-redo-nar-du-startar
adb shell input swipe 540 1600 540 700 400; sleep 2; ser "Notiserna är av"; shot K3b-redo-nedre; tap "Klar"; ser "Starta vakten"; adb shell input swipe 540 1700 540 900 400; sleep 2
ser "För bästa upplevelse"; ser "Slå på självstart →"; shot K4-startsidan
# Rutans länk går genom Androids egna rutor och sida så länge Android frågar (DECISIONS #1184). Föraren backar från sidan en andra
# gång utan att välja: då frågar Android inte mer, och bladets knapp öppnar telefonens sida för appen (DECISIONS #1051)
tap "Slå på självstart →"; vanta_system "fysisk aktivitet"; tap_any "Tillåt" "Allow"; sleep 2; vanta_system "enheter i närheten"; tap_any "Tillåt inte" "Don’t allow" "Don't allow"
ser "Sista steget: Tillåt alltid"; shot K4b-sista-steget; tap "Fortsätt"; sleep 3; systemtext platssidan-fran-rutan; shot K4c-platssidan; adb shell input keyevent 4; sleep 3
tap "Läs mer"; ser "Självstart och notiser"; shot K5-bladet; tap "Gå till Inställningar"; sleep 3; systemtext appinfo-fran-bladet; shot K5b-appinfo
adb shell input keyevent 4; sleep 2; tap "INSTÄLLNINGAR"; ser "Manuell"; ser "Kräver att du delar din kommun. Tryck för att läsa mer och godkänna."; shot K6-installningar
# Reglaget öppnar bladet, aldrig Integritet. Ett tryck godkänner och Android frågar om notiser, som inte har frågats förut
tap "Varningar inom kommunen"; ser "Varningar inom din kommun"; ser "I nästa steg frågar Android om notiser. Välj Tillåt."; shot K7-bladet-kommun
tap "Godkänn och slå på notiser"; sleep 2; systemtext notiser-fran-bladet; tap_any "Tillåt" "Allow"
ser "En notis när det är halt i kommunen, högst en om dagen, och vid varningar från SMHI."; adb shell input swipe 540 1700 540 900 400; sleep 2; ser "För alla aktiva varningar."; shot K8-installningar-efterat
# Reglaget stängs utan att delningen stängs
tap "Varningar inom kommunen"; ser "Av. Din kommun delas fortfarande, ändra under Integritet."; shot K9-reglaget-av; tap "Varningar inom kommunen"; ser "En notis när det är halt i kommunen, högst en om dagen, och vid varningar från SMHI."
adb shell input swipe 540 1700 540 900 400; sleep 2; ser "Kommundata på"; tap "Integritet"; sleep 2; shot K10-integritet
adb shell input swipe 540 1700 540 600 400; sleep 2; ser "Dela min kommun"; shot K11-din-data; adb shell input swipe 540 1700 540 600 400; sleep 2; ser "Radera min data"; shot K11b-radera
# Dela min kommun av: varningarna slocknar och kräver nytt godkännande
tap "Radera min data"; sleep 3; ser "Du delar inte din kommun. Inget om den här telefonens plats är sparat hos oss."; shot K12-delar-inte
adb shell input keyevent 4; sleep 2; ser "Kräver att du delar din kommun. Tryck för att läsa mer och godkänna."
# Inställningar, Start: vippan är av och grå, och raden säger vad som saknas (DECISIONS #1051)
tap "Start"; shot K13-installningar-start
# K gave movement from the box and never Alltid. Enheter i närheten is no longer required (DECISIONS #1162), so one is named, and
# Android has stopped asking about it: the button leads to the phone's page for the app
ser "Vakten kan inte starta själv. Det här saknas i telefonens inställningar för Halkvakt: Plats: Tillåt alltid."; ser "Öppna Inställningar"

# L: backar från sidan utan att välja "Tillåt alltid". Öppna Inställningar på 1d leder till appens sida i telefonens
# inställningar, och med "Tillåt alltid" vald där går introduktionen vidare till frågan när föraren är tillbaka.
# Sedan ja på frågan men Tillåt inte i notisrutan: steget med Slå på i Inställningar, och slutskärmen med kommunen godkänd
ny L; tillplatsen; exaktplats; tillfragan; shot L1-platssidan
adb shell input keyevent 4; sleep 3; ser "Du startar vakten"; shot L2-startar-sjalv
tap "Öppna Inställningar"; sleep 3; systemtext appsidan; shot L3-appsidan
tap_any "Behörigheter" "Permissions"; tap_any "Plats" "Location"; systemtext platssidan-igen; alltid; shot L4-tillat-alltid
adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 1; adb shell input keyevent 4; sleep 3
systemtext efter-installningarna; tap_any "Tillåt" "Allow"; sleep 2; tap_any "Tillåt" "Allow"
ser "När det är halt i din kommun säger Halkvakt till"; shot L5-fragan; tap "Ja, varna mig"; sleep 2; tap_any "Tillåt inte" "Don’t allow" "Don't allow"
ser "Få varningar under körningen"; ser "Slå på i Inställningar"; shot L6-notiserna-avslagna; tap "Inte nu, bara rösten"
ser "Vakten är redo"; adb shell input swipe 540 1600 540 700 400; sleep 2; ser "Du har godkänt kommundata, men notiserna är av. Slå på dem så får du varningarna."; shot L7-vakten-ar-redo

# M: väljer ungefärlig plats. Frågan om kommunen hoppas över, notissteget visas. Startsidan säger sedan Exakt plats behövs, utan Starta vakten (4/12)
ny M; tillplatsen; tap_any "Ungefärlig" "Approximate"; shot M1-ungefarlig; tap_any "När du använder appen" "När appen används" "While using the app"
ser "Exakt plats behövs"; shot M2-exakt-behovs; tap "Fortsätt utan exakt plats"
ser "Få varningar under körningen"; tap "Slå på notiser"; sleep 2; tap_any "Tillåt" "Allow"; ser "Nästan redo"; ser "Det här får du när platsen är på"; shot M3-nastan-redo; tap "Gör det senare"; ser "Exakt plats behövs"; shot M4-startsidan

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
}

# ---------- Brädans rader (4/12) ----------
# One dump per screen: skarm waits for the first text, checks the rest in the same dump and takes the picture; tryck reads
# the same dump. After a tap the dump is thrown away, so that a stale one is never tapped.
UT=/tmp/introprov
cat > /tmp/ui.py <<'P'
import re, sys, html
try: s = open('/tmp/u.xml', encoding='utf-8', errors='ignore').read()
except OSError: s = ''
APP = 'se.halkvakt.app'
def attr(n, a):
    m = re.search(r' %s="([^"]*)"' % a, n)
    return html.unescape(m.group(1)).strip() if m else ''
nodes = re.findall(r'<node [^>]*>', s)
def centre(n):
    a, b, c, e = map(int, re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"', n).groups())
    return '%d %d' % ((a + c) // 2, (b + e) // 2)
def strs(n): return [x for x in (attr(n, 'text'), attr(n, 'content-desc')) if x]
def toggles():
    """A toggle's name is the first text after it in the dump (the row is the switch, its texts are its children)."""
    out = {}; pending = None
    for n in nodes:
        if attr(n, 'checkable') == 'true': pending = attr(n, 'checked') == 'true'
        t = attr(n, 'text')
        if t and pending is not None: out[t] = pending; pending = None
    return out
def has(w):
    if w.startswith('reglage:'):
        namn, lage = w[8:].rsplit('=', 1)
        return any(v == (lage == 'på') for k, v in toggles().items() if k == namn or k.startswith(namn + ','))
    if w.startswith('rad:'):   # rad:A=B: the two texts stand side by side
        a, b = w[4:].split('=', 1); ya = [int(centre(n).split()[1]) for n in nodes if a in strs(n)]; yb = [int(centre(n).split()[1]) for n in nodes if b in strs(n)]
        return bool(ya and yb) and abs(ya[0] - yb[0]) < 30
    if w.startswith('~'): return w[1:] in html.unescape(s)
    if w.startswith('^'): return any(w[1:].lower() == x.lower() for n in nodes for x in strs(n))
    return any(w == x for n in nodes for x in strs(n))
cmd = sys.argv[1]
if cmd == 'xy':
    w = sys.argv[2].lower()
    for n in nodes:
        if w in [x.lower() for x in strs(n)]: print(centre(n)); break
elif cmd == 'has':
    for w in sys.argv[2:]:
        if not has(w): print(w)
elif cmd == 'sys':
    ut = []
    for n in nodes:
        if 'package="%s"' % APP in n: continue
        for x in strs(n):
            if x not in ut: ut.append(x)
    if any(sys.argv[2].lower() in x.lower() for x in ut): print(' | '.join(ut))
    else: sys.exit(1)
elif cmd == 'switchxy':
    for n in nodes:
        if attr(n, 'checkable') == 'true' and 'package="%s"' % APP not in n: print(centre(n)); break
elif cmd == 'texts':
    for n in nodes:
        pre = '' if 'package="%s"' % APP in n else '[Android] '
        if attr(n, 'checkable') == 'true': print('%s[reglage %s]' % (pre, 'på' if attr(n, 'checked') == 'true' else 'av'))
        if attr(n, 'selected') == 'true': print('%s[vald]' % pre)
        for x in strs(n): print(pre + x.replace('\n', ' '))
P
ui() { python3 /tmp/ui.py "$@"; }
slang() { : > /tmp/u.xml; }
vanta() { for i in $(seq 1 "${2:-8}"); do dump; [ -z "$(ui has "$1")" ] && return 0; sleep 1; done; return 1; }
RAD=""; N=0; STATUS=ok
# bild KOD TITEL ATGARD [extra]: the picture, the texts and the row in steg.tsv. PRE=fil uses a picture already taken.
bild() {
  local namn
  if [ "${4:-}" = extra ]; then EX=$((EX+1)); namn=$(printf '%s-%02d-%s-%d' "$RAD" "$N" "$1" "$EX"); else N=$((N+1)); EX=1; namn=$(printf '%s-%02d-%s' "$RAD" "$N" "$1"); fi
  if [ -n "${PRE:-}" ]; then mv "$PRE" "$UT/$namn.png"; else adb exec-out screencap -p > "$UT/$namn.png"; fi
  ui texts > "$UT/$namn.txt"
  printf '%s\t%02d\t%s\t%s\t%s\t%s\t%s\t%s\n' "$RAD" "$N" "$1" "$2" "$3" "$STATUS" "$namn.png" "${4:-}" >> "$UT/steg.tsv"
}
# kolla TEXT...: every text in the dump at hand, or MISSING
kolla() {
  local saknas; saknas=$(ui has "$@")
  if [ -n "$saknas" ]; then STATUS="SAKNAS: $(echo "$saknas" | tr '\n' '|')"; echo "MISSING $RAD: $(echo "$saknas" | tr '\n' '|')"; FEL=$((FEL+1)); return 1; fi
  return 0
}
# skarm KOD TITEL ATGARD TEXT...
skarm() {
  local kod=$1 titel=$2 atg=$3; shift 3; STATUS=ok
  vanta "$1" || true
  kolla "$@" && echo "ser $RAD $kod"
  bild "$kod" "$titel" "$atg"
}
# nedre KOD TITEL TEXT...: what stands further down the same screen. Sweeps while something is missing; every sweep is a picture.
nedre() {
  local kod=$1 titel=$2; shift 2; local kvar=("$@") nya v
  for v in 0 1 2 3; do
    nya=(); while IFS= read -r l; do [ -n "$l" ] && nya+=("$l"); done < <(ui has "${kvar[@]}")
    [ ${#nya[@]} -eq 0 ] && { kvar=(); break; }
    kvar=("${nya[@]}"); [ $v = 3 ] && break
    svep; dump; STATUS=ok; bild "$kod" "$titel" "svep" extra
  done
  if [ ${#kvar[@]} -gt 0 ]; then echo "MISSING $RAD $kod längre ned: ${kvar[*]}"; FEL=$((FEL+1))
    printf '%s\t%02d\t%s\t%s\t%s\t%s\t%s\t%s\n' "$RAD" "$N" "$kod" "$titel" "svep" "SAKNAS: $(printf '%s|' "${kvar[@]}")" "" "extra" >> "$UT/steg.tsv"; fi
}
# avviker KOD TITEL TEXT...: a known difference from the board that waits for a decision: a row in steg.tsv, no failure
avviker() { local kod=$1 titel=$2 s; shift 2; s=$(ui has "$@"); [ -z "$s" ] && return 0; echo "AVVIKER $RAD $kod: $(echo "$s" | tr '\n' '|')"
  printf '%s\t%02d\t%s\t%s\t%s\t%s\t%s\t%s\n' "$RAD" "$N" "$kod" "$titel" "-" "AVVIKER: $(echo "$s" | tr '\n' '|')" "" "extra" >> "$UT/steg.tsv"; }
saknar() { dump; if [ -z "$(ui has "$1")" ]; then echo "MISSING $RAD: '$1' visas fast den inte ska"; FEL=$((FEL+1)); printf '%s\t%02d\t%s\t%s\t%s\t%s\t%s\t%s\n' "$RAD" "$N" "-" "-" "-" "FINNS: $1" "" "extra" >> "$UT/steg.tsv"; fi; }
# tryck TEXT: in the dump at hand, otherwise a new one; then further down and further up the page
tryck() {
  local xy i; xy=$(ui xy "$1")
  for i in 1 2 3 4 5 6 7 8 9; do
    [ -n "$xy" ] && break
    case $i in 4|5) svep;; 6|7|8|9) adb shell input swipe $((BR/2)) $((HO*52/100)) $((BR/2)) $((HO*78/100)) 1000;; *) sleep 1;; esac
    dump; xy=$(ui xy "$1")
  done
  if [ -z "$xy" ]; then echo "MISSING $RAD: knappen '$1'"; FEL=$((FEL+1)); printf '%s\t%02d\t%s\t%s\t%s\t%s\t%s\t%s\n' "$RAD" "$N" "-" "-" "$1" "SAKNAS: knappen $1" "" "extra" >> "$UT/steg.tsv"; return 1; fi
  echo "tryck '$1' @ $xy"; adb shell input tap $xy; slang; sleep "${SOV:-2}"
}
tryck_any() { local t; dump; for t in "$@"; do [ -n "$(ui xy "$t")" ] && { tryck "$t"; return; }; done; tryck "$1"; }
# system KOD TITEL ATGARD NYCKELORD: one of Android's own dialogs or pages, known by a word in it
system() {
  local t="" i; STATUS=ok
  for i in 1 2 3 4 5 6 7 8; do dump; t=$(ui sys "$4") && break; t=""; sleep 1; done
  if [ -n "$t" ]; then echo "SYSTEMRUTA $RAD $1: $t"; else STATUS="SAKNAS: Androids ruta eller sida ($4)"; echo "MISSING $RAD: Androids ruta eller sida '$4'"; FEL=$((FEL+1)); fi
  bild "$1" "$2" "$3"
}
vanta_system() { local i; for i in 1 2 3 4 5 6 7 8; do dump; ui sys "$1" >/dev/null && return 0; sleep 1; done; echo "MISSING $RAD: Androids ruta eller sida '$1'"; FEL=$((FEL+1)); return 1; }
bakat() { adb shell input keyevent 4; slang; sleep "${1:-2}"; }
# back to the top, in the margin beside the panels: a swipe that starts on the volume slider does not move the page
upp() { local i; for i in 1 2 3; do adb shell input swipe $((BR*4/100)) $((HO*40/100)) $((BR*4/100)) $((HO*88/100)) 250; sleep 1; done; slang; }
# one slow sweep up the page, a quarter of the screen, slow enough not to fling
svep() { adb shell input swipe $((BR/2)) $((HO*78/100)) $((BR/2)) $((HO*52/100)) 1000; sleep 1; }

nyrad() { RAD=$1; N=0; EX=1; adb shell pm clear $PKG >/dev/null; adb shell am start -S -W -n $PKG/.MainActivity >/dev/null; sleep 3; slang; echo "=== rad $1"; }

# ----- The screens, with the board's captions and words -----
valkomsten() {
  vanta "~Du kör, du bedömer väglaget" 25 || true; adb shell input tap $((BR/2)) $((HO*52/100)); slang; sleep 1
  skarm 0a "0a Välkommen" "Appen öppnas" "~Hör om halkan innan du är där" "~Ungefär 30 sekunder innan" "Kom igång" "^Välkommen"
  skarm 0b "0b Planera, eller bara kör" "Efter 6,5 s eller ett tryck" "~Planera resan, eller bara kör" "~Vakten startar själv" "Kom igång"
  skarm 0c "0c Så får du ut mest" "Efter 6,5 s eller ett tryck" "~Så får du ut mest av Halkvakt" "~Platsen: Alltid" "~Din kommun" "~Ljudet på" "Kom igång"
  skarm 0d "0d Du kör, du bedömer väglaget" "Efter 6,5 s eller ett tryck" "~Du kör, du bedömer väglaget" "~Halkvakt är ett stöd, inte en garanti." "~Trafikverkets rapporter" "~Vägväderstationer" "~Tyst är inte samma som fritt" "Kom igång"
}
p1a() { tryck "Kom igång"; skarm 1a "1a Nu slår vi på vakten" "Kom igång" "Nu slår vi på vakten" "Fortsätt" "^Steg 1 av 2" "Först platsen: vakten behöver veta var du är för att kunna varna." "Exakt" "När du använder appen"
  nedre 1a "1a Nu slår vi på vakten" "Bara den här gången" "Tillåt inte" "Sedan visar Android en sida till. Vi visar vad du väljer där också."; }
platsrutan() { tryck "Fortsätt"; system platsrutan "Android: platsrutan" "Fortsätt" "plats"; }
p1b() { skarm 1b "1b En sida till: Alltid" "$1" "Bra. En sida till: Alltid" "Fortsätt" "^Steg 1 av 2" "Tillåt bara när appen används" "Tillåt alltid" "Din exakta position skickas aldrig till Halkvakt, även med Alltid."; }
# The start of every Väg: the welcome, 1a, Android's location dialog with Exakt and När du använder appen, and 1b
borjan() { valkomsten; p1a; platsrutan; tryck "Exakt"; tryck "När du använder appen"; p1b "Exakt, När du använder appen"; }
tyst_till_1b() { tryck "Kom igång"; tryck "Fortsätt"; vanta_system "plats"; tryck "Exakt"; tryck "När du använder appen"; vanta "Bra. En sida till: Alltid" || true; }
platssidan() { tryck "Fortsätt"; system platsbehorighet "Telefonens inställningar: Behörighet till Plats" "$1" "tillåt"; }
valj_alltid() { tryck_any "Tillåt alltid" "Tillåt hela tiden"; dump; STATUS=ok; bild platsbehorighet "Telefonens inställningar: Behörighet till Plats" "Tillåt alltid" extra; }
sjalvstartsrutorna() {
  system aktivitet "Android: Fysisk aktivitet" "$1" "fysisk aktivitet"; tryck "Tillåt"
  system enheter "Android: Enheter i närheten" "Tillåt" "enheter i närheten"; tryck "Tillåt"
}
# 1b → Android's page → Tillåt alltid → back → the two dialogs
med_alltid() { platssidan "Fortsätt"; valj_alltid; bakat 3; sjalvstartsrutorna "Tillåt alltid, sedan bakåt"; }
p1d() { skarm 1d "1d Du startar vakten" "$1" "Du startar vakten" "Öppna Inställningar" "^Fortsätt utan Alltid" "^Steg 1 av 2" "Låt vakten starta själv" "Ändra platsen till Alltid i telefonens inställningar:" "Tryck Öppna Inställningar" "Välj Behörigheter, sedan Plats" "Välj Tillåt alltid och gå tillbaka"; }
# 1b → Android's page, the choice is left as it is → back → 1d
utan_alltid() { platssidan "Fortsätt"; bakat 3; p1d "Tillåt bara när appen används, sedan bakåt"; }
# From the app into the phone's settings and Tillåt alltid there, then back to the app
alltid_i_installningarna() {
  system appinfo "Telefonens inställningar: Appinformation" "$1" "Behörigheter"; tryck "Behörigheter"
  # Known by its title: on Android 17 Plats lies below the edge of the screen, and only `tryck` scrolls
  system appbehorigheter "Telefonens inställningar: Appbehörigheter" "Behörigheter" "Appbehörigheter"; tryck "Plats"
  system platsbehorighet "Telefonens inställningar: Behörighet till Plats" "Plats" "tillåt"; valj_alltid
  bakat 1; bakat 1; bakat 3
}
# Screen 2 as Malin's board draws it (Axel 4/12 19.27, DECISIONS #1052), and no line about the test build
fragan() { skarm 2 "2 Varning före resan?" "$1" "När det är halt i din kommun säger Halkvakt till" "Ja, varna mig" "^Inte nu" "^Steg 2 av 2" "^Exempel på notis" "Gul varning för blixthalka i Göteborg"
  nedre 2 "2 Varning före resan?" "Vi sparar kommunen där telefonen är när du öppnar appen och när vakten stannar, kopplat till ett slumpat nummer. Aldrig din exakta position. Halka är säsongsbunden, så kommunerna sparas från en vinter till nästa. Läs mer eller ta bort delning när du vill under Integritet." "Läs mer i vår integritetspolicy."
  saknar "~Testbygge"; }
notisrutan() { system notisrutan "Android: notisrutan" "$1" "aviseringar"; }
n3a() { skarm 3a "3a Notiserna" "$1" "Få varningar under körningen" "Slå på notiser" "^Inte nu, bara rösten" "^Steg 2 av 2" "Fartkamera om 500 meter. Gränsen är 80." "Halkvakt fungerar bäst med notiser."; }
n3c() { skarm 3c "3c Notiserna avslagna" "$1" "Få varningar under körningen" "Slå på i Inställningar" "^Inte nu, bara rösten" "^Steg 2 av 2" "Halkvakt fungerar bäst med notiser."; }
n3b() { skarm 3b "3b Notiser: På" "$1" "Se varningen på skärmen" "Fortsätt" "^Steg 2 av 2" "^Fartkamera · 500 m" "^6 s" "Fartkamera om 500 meter. Gränsen är 80." "Notiser" "^På"; }
# slut SJALV KOMMUN NOTISER ATGARD: the final screen, 4a with the self-start and 4b without, and its four rows
slut() {
  local kod=4b titel="Redo när du startar" t l
  [ "$1" = 1 ] && { kod=4a; titel="Vakten är redo"; }
  t=("$titel" "Klar" "^Klart" "^Det här har du nu")
  if [ "$1" = 1 ]; then t+=("Vakten startar själv" "När du kör iväg. Du behöver inte öppna appen.")
    if [ "$2$3" = 11 ]; then t+=("Du behöver inte göra något mer. Kör som vanligt, så säger Halkvakt till."); else t+=("Kör som vanligt, så säger Halkvakt till. En del är avstängt, tryck för att ändra."); fi
  else t+=("Startar inte av sig själv" "Starta vakten i appen före varje körning." "^Ändra till Alltid →"); fi
  vanta "$titel" 3 || upp
  skarm "$kod" "$kod $titel" "$4" "${t[@]}"
  l=("Varnar för allt på vägen" "Halka, olyckor, fartkameror, vilt och frysrisk.")
  case "$2$3" in
    11) l+=("Varningar inom kommunen" "En notis när det är halt i kommunen, inte bara när du kör.");;
    10) l+=("Inga varningar inom kommunen" "Du har godkänt kommundata, men notiserna är av. Slå på dem så får du varningarna.");;
    01) l+=("Inga varningar inom kommunen" "Godkänn att vi använder din kommun, så får du en notis när det är halt där." "^Godkänn kommundata →");;
    00) l+=("Inga varningar inom kommunen" "Godkänn att vi använder din kommun och slå på notiser, för varningar inom kommunen och under körningen." "^Godkänn och slå på notiser →");;
  esac
  if [ "$3" = 1 ]; then l+=("Pushnotiser under resans gång" "För alla aktiva varningar."); else l+=("Notiserna är av" "Inga pushnotiser alls, varken under resans gång eller om varningar inom kommunen." "^Slå på notiser →"); fi
  l+=("^Allt går att ändra i Inställningar")
  nedre "$kod" "$kod $titel" "${l[@]}"
}
nastan() { skarm 4c "4c Nästan redo" "$1" "Nästan redo" "Slå på platsen" "^Gör det senare" "^En sak kvar" "En sak saknas. Utan platsen vet Halkvakt inte vad som ligger framför dig och kan inte varna." "^Det här saknas" "$2" "Slå på den så kan vakten varna dig på vägen." "^Av"
  nedre 4c "4c Nästan redo" "^Det här får du när platsen är på" "Varnar för allt på vägen" "Varningar inom kommunen" "En notis när det är halt i kommunen, inte bara när du kör."; }
# start AUTO SAKNAS ATGARD [TITEL]: the start page. SAKNAS = what the box För bästa upplevelse lists (plats notis kommun), or nothing
start() {
  local l=() s lank="^Gå till Inställningar →" titel="${4:-Start Startsidan}"
  if [ "$1" = 1 ]; then skarm start "$titel" "$3" "Planera resa" "^Starta vakten nu" "^Vakten"
    [ -z "$(ui has "Starta vakten")" ] && { echo "MISSING $RAD: startsidan har Starta vakten fast självstarten är på"; FEL=$((FEL+1)); }
  else skarm start "$titel" "$3" "Starta vakten" "Planera resa" "rad:Starta vakten=Planera resa" "^Vakten"
    # Axel 4/12 (DECISIONS #1040): the two buttons side by side, and no link under them
    [ -z "$(ui has "^Låt vakten starta själv")" ] && { echo "MISSING $RAD: startsidan har länken Låt vakten starta själv"; FEL=$((FEL+1)); }; fi
  if [ -n "$2" ]; then
    [ "$2" = kommun ] && lank="^Godkänn kommundata →"
    [[ " $2 " == *" plats "* ]] && lank="^Slå på självstart →"   # Android still asks (DECISIONS #1184)
    l=("För bästa upplevelse" "Läs mer")
    for s in $2; do case $s in plats) l+=("Plats: Alltid. Vakten startar själv.");; notis) l+=("Notiser på. Varningar på skärmen.");; kommun) l+=("Dela din kommun. Varningar inom kommunen.");; esac; done
    nedre start "$titel" "${l[@]}" "$lank"
    svep; dump; STATUS=ok; bild start "$titel" "svep" extra
  else
    svep; saknar "För bästa upplevelse"; STATUS=ok; bild start "$titel" "svep" extra
  fi
}
# The box För bästa upplevelse folds to one row on ^, stays folded when the app is opened again, and opens on a tap on the row
# (DECISIONS #1047). Then the row Du kör, du bedömer väglaget under the map, and its sheet.
ihop_prov() {
  local xy
  tryck "Fäll ihop"; dump; STATUS=ok; kolla "För bästa upplevelse" "Läs mer" "Öppna"; saknar "^Gå till Inställningar →"; bild start-ihop "Start Rutan ihopfälld" "^"
  adb shell am start -S -W -n $PKG/.MainActivity >/dev/null; sleep 4; slang; vanta "För bästa upplevelse" 10 || true
  STATUS=ok; kolla "För bästa upplevelse" "Öppna"; saknar "^Gå till Inställningar →"; bild start-ihop "Start Rutan ihopfälld efter omstart" "Appen öppnas igen"
  xy=$(ui xy "För bästa upplevelse"); adb shell input tap $((BR/10)) "${xy#* }"; slang; sleep 2; dump
  STATUS=ok; kolla "^Gå till Inställningar →" "Fäll ihop"; bild start-oppen "Start Rutan öppen igen" "Raden"
  tryck "Du kör, du bedömer väglaget"; dump; STATUS=ok; kolla "Halkvakt är ett stöd, inte en garanti. Den säger till när vi vet något om vägen framför dig." "Trafikverkets rapporter" "Tyst är inte samma som fritt"
  bild bedomer "Info Du kör, du bedömer väglaget" "Raden under kartan"; tryck "Stäng"; upp
}
# The sheet's button when Alltid is missing and Android still asks (DECISIONS #1184): Android's two dialogs, the explanation and
# Android's page about the location. The choice there is left as it is, so the rest of the row reads the board's Inställningar
# without Alltid; back from it, and on to the app's tab Inställningar
sjalvstartsknappen() {
  tryck "Slå på självstart"; sjalvstartsrutorna "Slå på självstart"
  skarm sista "Info Sista steget" "Tillåt" "Sista steget: Tillåt alltid" "Fortsätt" "Inte nu"; platssidan "Fortsätt"; bakat 3; tryck "INSTÄLLNINGAR"
}
# blad KOD TITEL ATGARD RUBRIK KNAPP LANK [TEXT...]: a sheet from the bottom
blad() {
  local kod=$1 titel=$2 atg=$3 rubrik=$4 knapp=$5 lank=$6; shift 6
  skarm "$kod" "$titel" "$atg" "$rubrik" "$@"
  local extra=(); [ "$rubrik" = "Varningar inom din kommun" ] && extra=("~Så skyddas det. Inget konto och inget namn. Uppgifterna raderas om du inte använder appen på 12 månader" "~Därför 12 månader. Halka är säsongsbunden.")
  nedre "$kod" "$titel" "${extra[@]}" "$knapp" "^$lank"
}
blad_i() { tryck "Läs mer"; blad info "Info Efter tryck på ⓘ" "Trycker på ⓘ" "$@"; }
BLAD_VSS=("Vakten startar själv" "Slå på självstart" "Stäng" "~När platsen är på Alltid känner Halkvakt av när du börjar köra" "~Vi byggde självstarten för att det är lätt att glömma")
BLAD_SN2=("Självstart och notiser" "Slå på självstart" "Stäng" "~Självstart. Med platsen på Alltid" "~Notiser under körningen. Varningar på vägen framför dig")
BLAD_SN3=("Självstart och notiser" "Slå på självstart" "Stäng" "~Självstart. Med platsen på Alltid" "~Notiser under körningen. Varningar på vägen framför dig" "~Notiser inom kommunen. En notis när det är halt i din kommun")
BLAD_SK=("Självstart och kommundata" "Slå på självstart" "Stäng" "~När platsen är på Alltid känner Halkvakt av när du börjar köra" "~Kommundata. Godkänn att vi använder din kommun")
BLAD_2N=("Två sorters notiser" "Gå till Inställningar" "Stäng" "~1. Under resans gång. Varningar på vägen framför dig" "~2. Inom din kommun. En notis när det är halt i kommunen" "~När du inte kör vet appen inte var du är.")
BLAD_PLATS=("Därför behövs platsen" "Gå till Inställningar" "Stäng" "~Halkvakt jämför var du är med varningarna på vägen framför dig." "~Välj Alltid, så startar vakten dessutom själv när du kör.")
BLAD_KN=("Varningar inom din kommun" "Godkänn och slå på notiser" "Inte nu" "~Därför är det bra. Du får veta när det är halt i kommunen där telefonen står" "~Det här sparar vi. Vi sparar kommunen där telefonen är när du öppnar appen" "~Så skyddas det. Inget konto och inget namn." "I nästa steg frågar Android om notiser. Välj Tillåt.")
BLAD_K=("Varningar inom din kommun" "Godkänn kommundata" "Inte nu" "~Därför är det bra. Du får veta när det är halt i kommunen där telefonen står" "~Det här sparar vi. Vi sparar kommunen där telefonen är när du öppnar appen" "~Så skyddas det. Inget konto och inget namn.")
# inst KOD TITEL ATGARD START KOMMUN RESAN INTEG: the tab Inställningar. START auto|manuell|av, KOMMUN on|need|tel|plats, RESAN on|tel|plats, INTEG pa|-
inst() {
  local t=("Inställningar" "Allt är på från början." "Varna för" "^5 av 5" "Förvarning" "^1,2 km" "Start" "Rösten" "Testa rösten" "^Fler val →") l=()
  case $4 in
    auto) t+=("^Automatisk" "Vakten känner av när du kör och startar själv.");;
    manuell) t+=("^Manuell" "Starta vakten i appen före varje körning. Välj Alltid för platsen så startar den själv.");;
    av) t+=("^Av" "Platsen är avstängd för Halkvakt. Vakten kan inte varna.");;
  esac
  skarm "$1" "$2" "$3" "${t[@]}"
  l=("^Notiser" "Varningar inom kommunen" "Under resans gång" "Integritet" "Kommundata, vad som sparas och Radera min data." "Visa introduktionen igen" "Om Halkvakt" "Tipsa en vän" "Tyck till" "Betygsätt Halkvakt")
  case $5 in
    on) l+=("En notis när det är halt i kommunen, högst en om dagen, och vid varningar från SMHI." "reglage:Varningar inom kommunen=på");;
    need) l+=("Kräver att du delar din kommun. Tryck för att läsa mer och godkänna." "reglage:Varningar inom kommunen=av");;
    tel) l+=("reglage:Varningar inom kommunen=av");;
    plats) l+=("Kräver att platsen är på." "reglage:Varningar inom kommunen=av");;
  esac
  case $6 in
    on) l+=("För alla aktiva varningar." "reglage:Under resans gång=på");;
    tel) l+=("Av i telefonens inställningar. Reglaget öppnar inställningar." "reglage:Under resans gång=av");;
    plats) l+=("Aktiveras när du delar platsen." "reglage:Under resans gång=på");;
  esac
  [ "$7" = pa ] && l+=("^Kommundata på")
  nedre "$1" "$2" "${l[@]}"
  [ "$7" = pa ] || { [ -z "$(ui has "^Kommundata på")" ] && { echo "MISSING $RAD: Inställningar säger Kommundata på fast kommunen inte delas"; FEL=$((FEL+1)); }; }
  # The beta test is gone (DECISIONS #1044): no row Betatest
  [ -z "$(ui has "Betatest")" ] && { echo "MISSING $RAD: Inställningar har raden Betatest"; FEL=$((FEL+1)); }
  # The page ends with the group Halkvakt: the block Löftet is gone (Axel 4/12, DECISIONS #1040). One sweep to the end, and a picture.
  svep; dump; STATUS=ok; [ -z "$(ui has "^Löftet")" ] && { STATUS="FINNS: Löftet"; echo "MISSING $RAD: Inställningar slutar med blocket Löftet"; FEL=$((FEL+1)); }
  kolla "Betygsätt Halkvakt" || true; bild "$1" "$2" "svep" extra
}
# integ TITEL pa|av: the page Integritet, to its end
integ() {
  tryck "Integritet"
  skarm int "$1" "Integritet" "Integritet" "^Löftet" "Din exakta position skickas aldrig till Halkvakt av sig själv." "All matchning mot vägdata sker lokalt i appen. Inget konto. Ett undantag, bara om du själv säger ja: platsdelningen, som sparar vilken kommun du är i."
  if [ "$2" = pa ]; then nedre int "$1" "^Kommundata" "Dela min kommun" "reglage:Dela min kommun=på" "Vi sparar kommunen där telefonen är när du öppnar appen och när vakten stannar, kopplat till ett slumpat nummer. Ger en notis när det är halt i din kommun och när SMHI varnar." "^Din data" "^Kommun" "^Skickad" "Ditt nummer, om du mejlar oss om din data:" "Integritetspolicy" "Radera min data"
  else nedre int "$1" "^Kommundata" "Dela min kommun" "reglage:Dela min kommun=av" "^Din data" "Du delar inte din kommun. Inget om den här telefonens plats är sparat hos oss." "Integritetspolicy"
    [ -z "$(ui has "Radera min data")" ] && { echo "MISSING $RAD: Radera min data visas fast kommunen inte delas"; FEL=$((FEL+1)); }; fi
  [ -z "$(ui has "Betatest")" ] && { echo "MISSING $RAD: Integritet har raden Betatest"; FEL=$((FEL+1)); }
  return 0
}
# The end of a row without the self-start, with everything else on (the board's TAIL4)
svans4() { slut 0 1 1 "$1"; tryck "Klar"; start 0 "plats" "Klar"; blad_i "${BLAD_VSS[@]}"; sjalvstartsknappen
  inst inst "Inst Inställningar" "INSTÄLLNINGAR" manuell on on pa; integ "Int Integritet" pa; }
# The end of a row with everything on
svans1() { slut 1 1 1 "$1"; tryck "Klar"; start 1 "" "Klar"; tryck "INSTÄLLNINGAR"; inst inst "Inst Inställningar" "Fliken Inställningar" auto on on pa; integ "Int Integritet" pa; }
# Inställningar → the toggle → the sheet → Godkänn och slå på notiser → Android's dialog → Tillåt → Inställningar and Integritet afterwards
godkann_i_installningar() {
  tryck "Varningar inom kommunen"; blad bladet "Info Bladet över Inställningar" "Trycker på Varningar inom kommunen" "${BLAD_KN[@]}"
  tryck "Godkänn och slå på notiser"; notisrutan "Godkänn och slå på notiser"; tryck "Tillåt"; upp
  inst inst-efterat "Inst Inställningar efteråt" "Tillåt" "$1" on on pa; integ "Int Integritet efteråt" pa
}
# To 4b with nothing on, as Väg 2, without pictures: the branches from 4b start there
tyst_till_4b() {
  tyst_till_1b; tryck "Fortsätt"; vanta_system "tillåt"; bakat 3; tryck "Fortsätt utan Alltid"; tryck "Inte nu"; tryck "Inte nu, bara rösten"
  slut 0 0 0 "Som Väg 2 fram hit"
}

rad_V1() { nyrad V1; borjan; med_alltid; fragan "Tillåt"; tryck "Ja, varna mig"; notisrutan "Ja, varna mig"; tryck "Tillåt"; svans1 "Tillåt"; }
rad_V2() { nyrad V2; borjan; utan_alltid; tryck "Fortsätt utan Alltid"; fragan "Fortsätt utan Alltid"; tryck "Inte nu"; n3a "Inte nu"; tryck "Inte nu, bara rösten"
  slut 0 0 0 "Inte nu, bara rösten"; tryck "Klar"; start 0 "plats notis kommun" "Klar"; blad_i "${BLAD_SN3[@]}"; sjalvstartsknappen
  inst inst "Inst Inställningar" "INSTÄLLNINGAR" manuell need tel -; godkann_i_installningar manuell; }
rad_G2a() { nyrad G2a; tyst_till_4b; tryck "Ändra till Alltid →"; alltid_i_installningarna "Ändra till Alltid"; sjalvstartsrutorna "Tillåt alltid, sedan bakåt"
  slut 1 0 0 "Tillåt"; tryck "Klar"; start 1 "notis kommun" "Klar"; blad_i "${BLAD_2N[@]}"; tryck "Stäng"; tryck "INSTÄLLNINGAR"
  inst inst "Inst Inställningar" "Stäng, sedan fliken Inställningar" auto need tel -; godkann_i_installningar auto; }
rad_G2b() { nyrad G2b; tyst_till_4b; tryck "Godkänn och slå på notiser →"; fragan "Godkänn och slå på notiser"; tryck "Ja, varna mig"; notisrutan "Ja, varna mig"; tryck "Tillåt"; svans4 "Tillåt"; }
rad_G2c() { nyrad G2c; tyst_till_4b; tryck "Godkänn och slå på notiser →"; fragan "Godkänn och slå på notiser"; tryck "Ja, varna mig"; notisrutan "Ja, varna mig"; tryck "Tillåt inte"
  n3c "Tillåt inte"; tryck "Inte nu, bara rösten"; slut 0 1 0 "Inte nu, bara rösten"; tryck "Klar"; start 0 "plats notis" "Klar"; blad_i "${BLAD_SN2[@]}"; sjalvstartsknappen
  inst inst "Inst Inställningar" "INSTÄLLNINGAR" manuell tel tel pa; integ "Int Integritet" pa; }
rad_G2d() { nyrad G2d; tyst_till_4b; tryck "Godkänn och slå på notiser →"; tryck "Ja, varna mig"; tryck "Tillåt inte"; n3c "Som raden ovan fram hit"; tryck "Slå på i Inställningar"
  system aviseringar "Telefonens inställningar: Aviseringar" "Slå på i Inställningar" "aviseringar"
  xy=$(ui switchxy); [ -n "$xy" ] && adb shell input tap $xy; sleep 2; dump; STATUS=ok; bild aviseringar "Telefonens inställningar: Aviseringar" "Slår på" extra
  adb shell dumpsys package $PKG | grep -q "POST_NOTIFICATIONS: granted=true" || { echo "MISSING $RAD: aviseringarna gick inte att slå på i telefonens inställningar"; FEL=$((FEL+1)); adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS; }
  bakat 3; n3b "Slår på och går tillbaka"; tryck "Fortsätt"; svans4 "Fortsätt"; }
rad_G2e() { nyrad G2e; tyst_till_4b; tryck "Slå på notiser →"; notisrutan "Slå på notiser"; tryck "Tillåt"; slut 0 0 1 "Tillåt"; tryck "Klar"
  start 0 "plats kommun" "Klar"; blad_i "${BLAD_SK[@]}"; sjalvstartsknappen; inst inst "Inst Inställningar" "INSTÄLLNINGAR" manuell need on -
  tryck "Varningar inom kommunen"; blad bladet "Info Bladet över Inställningar" "Trycker på Varningar inom kommunen" "${BLAD_K[@]}"; tryck "Godkänn kommundata"; upp
  inst inst-efterat "Inst Inställningar efteråt" "Godkänn kommundata" manuell on on pa; integ "Int Integritet efteråt" pa; }
rad_G2f() { nyrad G2f; tyst_till_4b; tryck "Slå på notiser →"; tryck "Tillåt"; slut 0 0 1 "Som raden ovan fram hit"; tryck "Godkänn kommundata →"
  fragan "Godkänn kommundata"; tryck "Ja, varna mig"; svans4 "Ja, varna mig"; }
rad_V3() { nyrad V3; borjan; utan_alltid; tryck "Öppna Inställningar"; alltid_i_installningarna "Öppna Inställningar"; sjalvstartsrutorna "Tillåt alltid, sedan bakåt"
  fragan "Tillåt"; tryck "Ja, varna mig"; notisrutan "Ja, varna mig"; tryck "Tillåt"; svans1 "Tillåt"; }
# Start page with only the kommun missing: the sheet from the ⓘ and from the link, the yes, the receipt and the box gone
kommun_fran_startsidan() {
  tryck "Läs mer"; blad bladet "Info Bladet" "Trycker på ⓘ eller Godkänn kommundata" "${BLAD_K[@]}"; tryck "Inte nu"
  tryck "Godkänn kommundata →"; vanta "Varningar inom din kommun" || true; STATUS=ok; kolla "Varningar inom din kommun" "Godkänn kommundata"; bild bladet "Info Bladet" "Godkänn kommundata (länken)" extra
  SOV=0.3 tryck "Godkänn kommundata"; adb exec-out screencap -p > /tmp/pre.png; dump
  if [ -z "$(ui has "Klart. Varningar inom kommunen är på.")" ]; then STATUS=ok; else STATUS="kvittot hann inte läsas ur skärmens text, se bilden"; echo "kvittot hann inte läsas ($RAD)"; fi
  PRE=/tmp/pre.png bild start-kvitto "Start Startsidan, rutan är borta" "Godkänn kommundata"
  sleep 4; saknar "För bästa upplevelse"; dump; STATUS=ok; bild start-kvitto "Start Startsidan, rutan är borta" "efter kvittot" extra
}
rad_V4() { nyrad V4; borjan; med_alltid; fragan "Tillåt"; tryck "Inte nu"; n3a "Inte nu"; tryck "Slå på notiser"; notisrutan "Slå på notiser"; tryck "Tillåt"
  slut 1 0 1 "Tillåt"; tryck "Klar"; start 1 "kommun" "Klar"; kommun_fran_startsidan; upp; tryck "INSTÄLLNINGAR"
  inst inst-efterat "Inst Inställningar efteråt" "Fliken Inställningar" auto on on pa; integ "Int Integritet efteråt" pa; }
rad_V5() { nyrad V5; borjan; med_alltid; fragan "Tillåt"; tryck "Ja, varna mig"; notisrutan "Ja, varna mig"; tryck "Tillåt inte"; n3c "Tillåt inte"; tryck "Inte nu, bara rösten"
  slut 1 1 0 "Inte nu, bara rösten"; tryck "Klar"; start 1 "notis" "Klar"; blad_i "${BLAD_2N[@]}"; tryck "Stäng"; upp; ihop_prov; tryck "INSTÄLLNINGAR"
  inst inst "Inst Inställningar" "Stäng, sedan fliken Inställningar" auto tel tel pa; integ "Int Integritet" pa; }
rad_V6() { nyrad V6; borjan; utan_alltid; tryck "Fortsätt utan Alltid"; fragan "Fortsätt utan Alltid"; tryck "Ja, varna mig"; notisrutan "Ja, varna mig"; tryck "Tillåt"; svans4 "Tillåt"; }
rad_V7() { nyrad V7; valkomsten; p1a; platsrutan; tryck "Exakt"; tryck "Bara den här gången"; p1b "Exakt, Bara den här gången"; tryck "Fortsätt"
  # Android shows its page after a one-time yes too, with Fråga varje gång chosen (4/12; the board said no page until then).
  system platsbehorighet "Telefonens inställningar: Behörighet till Plats" "Fortsätt" "Fråga varje gång"; bakat 3
  p1d "Fråga varje gång står kvar, sedan bakåt"; tryck "Fortsätt utan Alltid"; fragan "Fortsätt utan Alltid"; tryck "Inte nu"; n3a "Inte nu"; tryck "Inte nu, bara rösten"
  slut 0 0 0 "Inte nu, bara rösten"; tryck "Klar"; start 0 "plats notis kommun" "Klar"; blad_i "${BLAD_SN3[@]}"; sjalvstartsknappen
  inst inst "Inst Inställningar" "INSTÄLLNINGAR" manuell need tel -; godkann_i_installningar manuell; }
p1e() { skarm 1e "1e Vakten kan inte varna" "$1" "Vakten kan inte varna" "Öppna Inställningar" "^Fortsätt utan plats" "^Steg 1 av 2" "^Platsen är av" "Utan platsen vet Halkvakt inte vad som ligger framför dig. Det ändras i telefonens inställningar." "^Så gör du" "Tryck Öppna Inställningar" "Tryck Behörigheter, sedan Plats" "Välj Tillåt alltid eller Tillåt bara när appen används" "Kom tillbaka hit"; }
rad_V8() { nyrad V8; valkomsten; p1a; platsrutan; tryck "Tillåt inte"; p1e "Tillåt inte"; tryck "Fortsätt utan plats"; n3a "Fortsätt utan plats"; tryck "Slå på notiser"; notisrutan "Slå på notiser"; tryck "Tillåt"
  nastan "Tillåt" "Platsen"; tryck "Gör det senare"
  skarm start "Start Startsidan" "Gör det senare" "Vakten kan inte varna" "Utan platsen vet Halkvakt inte vad som ligger framför dig." "^Vakten"
  nedre start "Start Startsidan" "Platsen är avstängd för Halkvakt" "Vakten behöver din position i telefonen för att kunna varna. Slå på Plats → Tillåt bara när appen används eller Tillåt alltid." "Öppna Inställningar" "Läs mer" "^Halkan i landet just nu" "Slå på platsen för att se vad som finns nära dig." "^Slå på platsen"
  # The map without a position (Axel 4/12, DECISIONS #1045): the country's fixed view, drawn only where Google Play services are
  # there. The emulator image has neither them nor the Maps key, so here the map is missing: written down, not a failure.
  avviker start "Start Startsidan" "^Kartan kommer från Google"
  # Without the location the page never shows a position: no list Nära dig, no heading with a distance
  [ -z "$(ui has "^Nära dig just nu")" ] && { echo "MISSING $RAD: startsidan utan plats visar Nära dig"; FEL=$((FEL+1)); }
  svep; dump; STATUS=ok; bild start "Start Startsidan" "svep" extra
  blad_i "${BLAD_PLATS[@]}"; tryck "Gå till Inställningar"; inst inst "Inst Inställningar" "Gå till Inställningar" av plats plats -; integ "Int Integritet" av; }
rad_G8() { nyrad G8; tryck "Kom igång"; tryck "Fortsätt"; vanta_system "plats"; tryck "Tillåt inte"; p1e "Som Väg 8 fram hit"; tryck "Öppna Inställningar"
  alltid_i_installningarna "Öppna Inställningar"; sjalvstartsrutorna "Tillåt alltid, sedan bakåt"; fragan "Tillåt"; tryck "Ja, varna mig"; notisrutan "Ja, varna mig"; tryck "Tillåt"; svans1 "Tillåt"; }
rad_U() { nyrad U; tryck "Kom igång"; platsrutan; tryck "Ungefärlig"; dump; STATUS=ok; bild platsrutan "Android: platsrutan" "Ungefärlig" extra; tryck "När du använder appen"
  skarm 1f "1f Exakt plats behövs" "Ungefärlig, När du använder appen" "Exakt plats behövs" "Öppna Inställningar" "^Fortsätt utan exakt plats" "^Steg 1 av 2" "^Platsen är ungefärlig" "Med ungefärlig plats vet Halkvakt inte vilken väg du kör på, och kan inte varna. Det ändras i telefonens inställningar." "Tryck Öppna Inställningar" "Tryck Behörigheter, sedan Plats" "Slå på Använd exakt plats" "Kom tillbaka hit"
  tryck "Fortsätt utan exakt plats"; n3a "Fortsätt utan exakt plats"; tryck "Slå på notiser"; notisrutan "Slå på notiser"; tryck "Tillåt"; nastan "Tillåt" "Exakt plats"
  # Past the board: the start page of a phone with approximate location says what is wrong, as it does without the location
  tryck "Gör det senare"
  skarm start "Start Startsidan (utanför brädan)" "Gör det senare" "Exakt plats behövs" "Med ungefärlig plats vet Halkvakt inte vilken väg du kör på, och kan inte varna." "^Vakten"
  [ -z "$(ui has "Starta vakten")" ] && { echo "MISSING $RAD: startsidan har Starta vakten fast platsen är ungefärlig"; FEL=$((FEL+1)); }
  nedre start "Start Startsidan (utanför brädan)" "Platsen är ungefärlig" "Vakten behöver din exakta position i telefonen för att kunna varna. Slå på Plats → Använd exakt plats." "Öppna Inställningar" "^Halkan i landet just nu" "^Slå på platsen"
  svep; dump; STATUS=ok; bild start "Start Startsidan (utanför brädan)" "svep" extra; }
# Android 12 and older: notifications are on from the start, so no dialog. The whole walk gets its pictures.
rad_A1() { nyrad A1; borjan; med_alltid; fragan "Tillåt"; tryck "Ja, varna mig"; slut 1 1 1 "Ja, varna mig"; }
rad_A2() { nyrad A2; tyst_till_1b; tryck "Fortsätt"; vanta_system "tillåt"; tryck_any "Tillåt alltid" "Tillåt hela tiden"; bakat 3; tryck "Tillåt"; tryck "Tillåt"; fragan "Som raden ovan fram hit"; tryck "Inte nu"
  n3b "Inte nu"; tryck "Fortsätt"; slut 1 0 1 "Fortsätt"; tryck "Klar"; start 1 "kommun" "Klar"; kommun_fran_startsidan; }

# ---------- Del avbrott: varför ett vaktpass avbröts (Bengt 31/12, DECISIONS #1201) ----------
# A debug build counts nothing but writes the word in the log (Raknare.avbrutet), or `inget` when the pass before got its end. Every
# row starts the guard, ends its process in one way and reads the word at the next start, whether Android restarts the guard by itself
# or the row does it. Then the guard is stopped the right way, and the next row's first start must say `inget`.
vakten_gar() { local i; for i in $(seq 1 "${1:-10}"); do adb shell dumpsys activity services $PKG | grep -q "isForeground=true" && return 0; sleep 1; done; return 1; }
starta_vakten() {
  vakten_gar 1 && return 0
  adb shell am start -W --activity-clear-task -n $PKG/.MainActivity --ez auto_start true >/dev/null
  vakten_gar || { echo "MISSING $RAD: vakten startade inte"; FEL=$((FEL+1)); return 1; }
}
ordet() { adb logcat -d -s Avbrott:I | tr -d '\r' | sed -n 's/.* Avbrott *: //p' | head -1; }
# ord_ar "ORD ..." VAD: the first word since the log was emptied. No word in 15 s means that Android did not restart the guard.
ord_ar() {
  local i o=""; for i in $(seq 1 15); do o=$(ordet); [ -n "$o" ] && break; sleep 1; done
  if [ -z "$o" ]; then starta_vakten; for i in $(seq 1 10); do o=$(ordet); [ -n "$o" ] && break; sleep 1; done; else echo "$RAD: ordet kom utan att raden startade vakten"; fi
  printf '%s\t%s\t%s\t%s\n' "$RAD" "$2" "$1" "$o" >> "$UT/avbrott.tsv"
  case " $1 " in *" ${o%%:*} "*) echo "$RAD $2: $o";; *) echo "MISSING $RAD $2: ordet är '${o:-tomt}', väntat $1"; FEL=$((FEL+1));; esac
  # How long the guard was gone (DECISIONS #1211): unknown when no death is left to count from, otherwise the seconds the row took
  case "${o%%:*}" in ""|inget) return;; dubbelstart|telefonen) i="okand";; *) i="under1 1-5";; esac
  case " $i " in *" ${o#*:} "*) ;; *) echo "MISSING $RAD $2: tiden är '$o', väntat $i"; FEL=$((FEL+1));; esac
}
# The last four deaths as Android wrote them, one a line. Android 12 puts every field on a line of its own.
dodsfall() {
  adb shell dumpsys activity exit-info $PKG | tr -d '\r' | grep -oE '\b(timestamp=[0-9-]+ [0-9:.]+|pid=[0-9]+|reason=[0-9]+|status=[0-9]+)' \
    | tr '\n' ' ' | sed 's/timestamp=/\n  /g' | sed 1d | head -4; echo
}
avbrott() {   # RAD VAD "ORD ..." KOMMANDO...
  RAD=$1; local vad=$2 vantat=$3; shift 3; echo "=== rad $RAD: $vad"
  adb logcat -c; starta_vakten; ord_ar inget "starten före"
  local pid; pid=$(adb shell pidof $PKG | tr -d '\r')
  adb logcat -c; "$@"; ord_ar "$vantat" "$vad"
  echo "$RAD: vakten hade pid ${pid:-okänd}, $(adb shell dumpsys package $PKG | tr -d '\r' | grep -m1 -o 'lastUpdateTime=.*'), Androids dödsfall, nyast först:"; dodsfall
  adb shell am stopservice -n $PKG/.GuardService >/dev/null; sleep 3
}
doda() { adb shell kill -9 "$(adb shell pidof $PKG | tr -d '\r')"; }
starta_om() {
  adb reboot; sleep 10; timeout 240 adb wait-for-device; adb root >/dev/null 2>&1; sleep 3; timeout 60 adb wait-for-device
  local i; for i in $(seq 1 120); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break; sleep 2; done; sleep 15; adb logcat -c
}
avbrotten() {
  adb shell pm clear $PKG >/dev/null
  for b in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION ACCESS_BACKGROUND_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $PKG android.permission.$b 2>/dev/null; done
  avbrott S1 "vakten startad en gång till" dubbelstart adb shell am start-foreground-service -n $PKG/.GuardService
  avbrott S2 "krasch" krasch adb shell am crash $PKG
  avbrott S3 "dödad utifrån (signal 9)" "signal minne_trolig" doda
  avbrott S4 "tvångsstoppad" tvangsstopp adb shell am force-stop $PKG
  avbrott S5 "uppdaterad" uppdaterad adb install -r "$APK"
  avbrott S6 "en behörighet borttagen" behorighet adb shell pm revoke $PKG android.permission.ACCESS_BACKGROUND_LOCATION
  avbrott S7 "telefonen omstartad under passet" telefonen starta_om
  dygnet_slut S8 "5-9"
}
# The day is over (DECISIONS #1210): with the date a day ahead, the app sends one word for how many passes it found interrupted, the seven
# above. Every row above opened the app or started the guard, so a word sent before the day was over would leave fewer than seven here.
dygnet_slut() {   # RAD ORD
  RAD=$1; local i o=""; echo "=== rad $RAD: dygnet är slut"; adb logcat -c
  adb root >/dev/null 2>&1; sleep 3; timeout 60 adb wait-for-device
  adb shell settings put global auto_time 0; adb shell "date @$(( $(adb shell date +%s | tr -d '\r') + 86400 ))" >/dev/null
  adb shell am start -W --activity-clear-task -n $PKG/.MainActivity >/dev/null
  for i in $(seq 1 15); do o=$(adb logcat -d -s Avbrottsdygn:I | tr -d '\r' | sed -n 's/.* Avbrottsdygn *: //p' | tr '\n' ' ' | sed 's/ $//'); [ -n "$o" ] && break; sleep 1; done
  printf '%s\t%s\t%s\t%s\n' "$RAD" "dygnet är slut" "$2" "$o" >> "$UT/avbrott.tsv"
  if [ "$o" = "$2" ]; then echo "$RAD dygnets ord: $o"; else echo "MISSING $RAD: dygnets ord är '${o:-tomt}', väntat $2"; FEL=$((FEL+1)); fi
}

: > "$UT/steg.tsv"
# ---------- Del e: introduktionen avbruten (Bengt 18/12, DECISIONS #1162) ----------
# Each from a nulled app, to the page before Alltid (1b). The app is then closed in three ways, and the introduction must go on
# where the driver stopped, never skip to the start page with the self-start off.
uppgift() { adb shell am stack list 2>/dev/null | tr -d '\r' | grep "$PKG" | grep -o 'taskId=[0-9]*' | head -1 | cut -d= -f2; }
svep_bort() { local t; t=$(uppgift); if [ -n "$t" ]; then echo "svep bort uppgift $t"; adb shell am stack remove "$t"; else echo "MISSING: ingen uppgift för $PKG"; FEL=$((FEL+1)); fi; sleep 3; }
oppna() { adb shell am start -W -n $PKG/.MainActivity >/dev/null; sleep 4; }
till_1b() { nyrad "$1"; tap "Kom igång"; ser "Nu slår vi på vakten"; tap "Fortsätt"; sleep 2; exaktplats; }
# Android's dialog about movement must come by itself, then the one about Bluetooth, then the kommun question
rutorna_av_sig_sjalva() {
  vanta_system "fysisk aktivitet"; systemtext "$1-aktivitet"; shot "$1-aktivitet"; tap_any "Tillåt" "Allow"; sleep 2
  vanta_system "enheter i närheten"; tap_any "Tillåt" "Allow"
  ser "När det är halt i din kommun säger Halkvakt till"; shot "$1-fragan"
  adb shell dumpsys package $PKG | grep -q "ACTIVITY_RECOGNITION: granted=true" || { echo "MISSING $1: fysisk aktivitet frågades aldrig"; FEL=$((FEL+1)); }
}
rad_E1() {   # Tillåt alltid, sedan bortsvept innan föraren tryckt bakåt
  till_1b E1; tap "Fortsätt"; sleep 3; alltid; shot E1-alltid; svep_bort; oppna
  rutorna_av_sig_sjalva E1
}
rad_E2() {   # Tillåt alltid, och Android stänger appen i bakgrunden medan sidan är öppen (am kill biter inte, appen står som föregående)
  till_1b E2; tap "Fortsätt"; sleep 3; alltid; adb shell cmd activity compat reset-all $PKG; sleep 3
  adb shell pidof $PKG >/dev/null && echo "obs E2: processen lever fortfarande"
  adb shell input keyevent 4; sleep 4; shot E2-tillbaka
  rutorna_av_sig_sjalva E2
}
rad_E3() {   # bara När du använder appen, sedan bortsvept: sidan om Alltid igen, inte startsidan
  till_1b E3; svep_bort; oppna; ser "Bra. En sida till: Alltid"; shot E3-igen
  dump; [ -z "$(find_xy "Planera resa")" ] || { echo "MISSING E3: startsidan visades i stället för introduktionen"; FEL=$((FEL+1)); }
}
# The toggle on the page Start is on
vippan_pa() { dump; [ -z "$(ui has "reglage:Vaknar själv när du kör=på")" ] && { echo "vippan är på: $1"; return 0; }; echo "MISSING $1: vippan Vaknar själv är inte på"; FEL=$((FEL+1)); }
rad_E4() {   # en förare som redan fastnat: platsen Alltid, introduktionen klar, fysisk aktivitet aldrig frågad. Vippan frågar direkt.
  # The location is given before the app is first opened: an opened app has started its introduction, and goes on with it
  RAD=E4; echo "=== rad E4"; adb shell pm clear $PKG >/dev/null
  for b in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION ACCESS_BACKGROUND_LOCATION; do adb shell pm grant $PKG android.permission.$b; done
  oppna; slang; ser "Planera resa"; shot E4-startsidan
  tap "INSTÄLLNINGAR"; tap "Start"; ser "Vakten kan inte starta själv. Det här saknas i telefonens inställningar för Halkvakt: Fysisk aktivitet."
  ser "Slå på självstart"; shot E4-start-gra; tap "Slå på självstart"
  vanta_system "fysisk aktivitet"; systemtext E4-aktivitet; tap_any "Tillåt" "Allow"; sleep 2; vanta_system "enheter i närheten"; tap_any "Tillåt inte" "Don’t allow" "Don't allow"; sleep 3
  vippan_pa "E4 efter Tillåt (utan Enheter i närheten)"; shot E4-start-pa
}
# DECISIONS #1184: the way from the page Start, as the notice after an update opens it. start_fran RAD BEHÖRIGHET...: an app with
# the exact location and what is named, that has never asked about the rest, on the page Start
start_fran() {
  RAD=$1; shift; echo "=== rad $RAD"; adb shell pm clear $PKG >/dev/null
  for b in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION "$@"; do adb shell pm grant $PKG android.permission.$b; done
  oppna; slang; ser "Planera resa"; tap "INSTÄLLNINGAR"; tap "Start"; ser "Vaknar själv när du kör"; shot "$RAD-start"
}
# From the button to Android's page about the location: movement yes, Nearby devices no, the explanation
till_platssidan() {
  tap "Slå på självstart"; vanta_system "fysisk aktivitet"; tap_any "Tillåt" "Allow"; sleep 2; vanta_system "enheter i närheten"; tap_any "Tillåt inte" "Don’t allow" "Don't allow"
  ser "Sista steget: Tillåt alltid"; shot "$RAD-sista-steget"; tap "Fortsätt"; sleep 3; systemtext "$RAD-platssidan"; shot "$RAD-platssidan"
}
rad_E5() {   # allt givet men självstarten av: vippan frågar om Bluetooth en gång, ett nej går vidare, och nästa tryck frågar inte igen
  start_fran E5 ACCESS_BACKGROUND_LOCATION ACTIVITY_RECOGNITION
  tap "Vaknar själv när du kör"; ser "Vakten vaknar själv"; tap "Fortsätt"; vanta_system "enheter i närheten"; tap_any "Tillåt inte" "Don’t allow" "Don't allow"
  sleep 2; vanta_system "aviseringar"; tap_any "Tillåt" "Allow"; sleep 3; vippan_pa "E5 efter nej till Enheter i närheten"; shot E5-pa
  tap "Vaknar själv när du kör"; dump; [ -z "$(ui has "reglage:Vaknar själv när du kör=av")" ] || { echo "MISSING E5: vippan gick inte att slå av"; FEL=$((FEL+1)); }
  tap "Vaknar själv när du kör"; vippan_pa "E5 på igen utan en fråga"
}
rad_E6() {   # bara När du använder appen: knappen leder genom Androids rutor och sida, och vippan är på när föraren är tillbaka
  start_fran E6; ser "Vakten kan inte starta själv. Det här saknas i telefonens inställningar för Halkvakt: Plats: Tillåt alltid och Fysisk aktivitet."
  till_platssidan; alltid; adb shell input keyevent 4; sleep 3; vippan_pa "E6"; shot E6-pa
}
rad_E7() {   # Android frågar inte längre om platsen: telefonens inställningar öppnas, och självstarten slår på sig själv när föraren är tillbaka
  start_fran E7 ACTIVITY_RECOGNITION; adb shell pm set-permission-flags $PKG android.permission.ACCESS_BACKGROUND_LOCATION user-fixed
  tap "Slå på självstart"; ser "Sista steget: Tillåt alltid"; tap "Fortsätt"; vanta_system "behörigheter"; systemtext E7-appinfo; shot E7-appinfo
  tap_any "Behörigheter" "Permissions"; tap_any "Plats" "Location"; alltid
  for i in 1 2 3; do adb shell input keyevent 4; sleep 1; done; sleep 2; vippan_pa "E7"; shot E7-pa
}
rad_E8() {   # Tillåt alltid valt på Androids sida, och appen bortsvept innan föraren backat: på när appen öppnas igen
  start_fran E8; till_platssidan; alltid; svep_bort; oppna; tap "INSTÄLLNINGAR"; tap "Start"; vippan_pa "E8"; shot E8-pa
}
rad_E9() {   # backar från Androids sida utan att välja: sidan säger att det inte gick, vippan leder samma väg, och efter två gånger står stegen under knappen
  start_fran E9; till_platssidan; bakat 3
  ser "Självstarten är inte på än. Tryck Slå på självstart igen och välj Tillåt alltid på telefonens sida."; ser "Slå på självstart"; shot E9-inte-an
  tap "Vaknar själv när du kör"; ser "Sista steget: Tillåt alltid"; tap "Fortsätt"; sleep 3; bakat 3
  ser "Självstarten är inte på än. Följ stegen här under."; ser "Öppna Inställningar"; shot E9-stegen
  svep; ser "Välj Behörigheter (rulla ned om det inte syns), sedan Plats"; ser "Välj Tillåt alltid"; ser "Gå tillbaka till Halkvakt"; shot E9-stegen-nedre; upp
  tap "Öppna Inställningar"; vanta_system "behörigheter"; tap_any "Behörigheter" "Permissions"; tap_any "Plats" "Location"; alltid
  for i in 1 2 3; do adb shell input keyevent 4; sleep 1; done; sleep 2; vippan_pa "E9"; shot E9-pa
}

# The screen as the dumps count it (not wm size: the emulators report 320x640 there, and the Android 14 one dumps 1080x1920,
# the Android 12 one 640x1280). Sweeps and taps are counted in percent of it, and a screen that is not 1080 wide gets the
# density that makes it 411 dp wide, like the Android 14 emulator's.
dump; read BR HO <<< "$(python3 -c "
import re
s=open('/tmp/u.xml',encoding='utf-8',errors='ignore').read()
b=[(int(c),int(e)) for c,e in re.findall(r'bounds=\"\[\d+,\d+\]\[(\d+),(\d+)\]\"',s)]
print(max(x for x,_ in b) if b else 1080, max(y for _,y in b) if b else 1920)")"
if [ "$DEL" != sidor ] && [ "$BR" != 1080 ]; then adb shell wm density $((BR*160/411)); sleep 3; fi
echo "skärm: ${BR}x${HO}"
echo "android: $(adb shell getprop ro.build.version.release | tr -d '\r') (API $(adb shell getprop ro.build.version.sdk | tr -d '\r')), del $DEL" | tee "$UT/android.txt"
case "$DEL" in
  sidor) sidovagar;;
  avbrott|avbrott12) avbrotten;;
  a) rad_V1; rad_V2; rad_G2a;;
  b) rad_G2b; rad_G2c; rad_G2d; rad_G2e; rad_G2f;;
  c) rad_V3; rad_V4; rad_V5;;
  d) rad_V6; rad_V7; rad_V8; rad_G8; rad_U;;
  aldre) rad_A1; rad_A2;;
  e) rad_E1; rad_E2; rad_E3; rad_E4; rad_E5; rad_E6; rad_E7; rad_E8; rad_E9;;
  *) echo "okänd del: $DEL"; FEL=$((FEL+1));;
esac
grep -c . "$UT/steg.tsv" | sed 's/^/steg i steg.tsv: /'

ls -la /tmp/introprov
echo "saknade steg: $FEL"
[ "$FEL" = "0" ]
