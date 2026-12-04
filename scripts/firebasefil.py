#!/usr/bin/env python3
# Writes Firebase's configuration file for the Android build from the secret GOOGLE_SERVICES_JSON (android.yml; DECISIONS #941).
# The secret may hold the file as text or as base64. Only yes or no is printed, never the content: the repo and its logs are
# public. The file is written only when it is the configuration of the package se.halkvakt.app; otherwise the app is built
# without Firebase (app/build.gradle.kts applies the plugin only when the file exists).
# Usage: GOOGLE_SERVICES_JSON=... python3 scripts/firebasefil.py android/app/google-services.json
import base64, json, os, sys

PAKET = "se.halkvakt.app"
raw = os.environ.get("GOOGLE_SERVICES_JSON", "").strip()
if not raw:
    print("firebasefil: hemligheten GOOGLE_SERVICES_JSON saknas eller är tom. Bygget får ingen Firebase.")
    sys.exit(0)
fil = None
for kandidat in (lambda: raw, lambda: base64.b64decode(raw).decode("utf-8")):
    try:
        fil = json.loads(kandidat())
        text = json.dumps(fil)
        break
    except Exception:
        fil = None
if not isinstance(fil, dict):
    print("firebasefil: hemligheten GOOGLE_SERVICES_JSON är varken JSON eller base64 av JSON. Bygget får ingen Firebase.")
    sys.exit(0)
paket = [c.get("client_info", {}).get("android_client_info", {}).get("package_name") for c in fil.get("client", []) if isinstance(c, dict)]
if PAKET not in paket:
    print(f"firebasefil: filen i GOOGLE_SERVICES_JSON gäller inte paketet {PAKET}. Bygget får ingen Firebase.")
    sys.exit(0)
with open(sys.argv[1], "w", encoding="utf-8") as f:
    f.write(text)
print(f"firebasefil: google-services.json skriven ur hemligheten, för paketet {PAKET}.")
