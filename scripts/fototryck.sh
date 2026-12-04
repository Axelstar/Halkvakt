#!/usr/bin/env bash
# Fotostudion (android.yml): tap the row with the given text, wherever it is on the screen. The settings page has grown
# longer than the emulator's screen, so the row is found by its text (uiautomator) and the page is swiped up until it shows.
# Usage: bash scripts/fototryck.sh "Betatest"
set -u
for i in 1 2 3 4 5; do
  adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > /tmp/u.xml 2>/dev/null
  xy=$(python3 - "$1" <<'P'
import re,sys,html
want=sys.argv[1].lower()
s=open('/tmp/u.xml',encoding='utf-8',errors='ignore').read()
for m in re.finditer(r'<node [^>]*>',s):
    n=m.group(0)
    t=html.unescape((re.search(r' text="([^"]*)"',n) or [0,''])[1]).lower()
    if t==want:
        a,b,c,e=map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups())
        if e>b: print((a+c)//2,(b+e)//2); break
P
)
  if [ -n "$xy" ]; then echo "tap '$1' @ $xy"; adb shell input tap $xy; exit 0; fi
  SZ=$(adb shell wm size | tr -d '\r' | awk '{print $NF}'); W=${SZ%x*}; H=${SZ#*x}
  adb shell input swipe $((W/2)) $((H*70/100)) $((W/2)) $((H*40/100)) 400; sleep 1
done
echo "MISSING '$1'"; exit 0
