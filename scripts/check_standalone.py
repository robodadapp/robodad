"""Fails if anything in the app points outside it: another app, a server, or a web address.

    python3 scripts/check_standalone.py
"""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALLOWED = ("http://www.w3.org/", "http://schemas.android.com/",
           "https://play.google.com/store/apps/details?id=com.ottopuzzlehunt.app")   # the link a player shares
OTHER_APP = "robo" + "dad"
bad = []
for top in ("web", "android", ".github", "store", "README.md"):
    p = os.path.join(ROOT, top)
    files = [p] if os.path.isfile(p) else [os.path.join(d, f) for d, _, fs in os.walk(p) for f in fs]
    for f in files:
        raw = open(f, "rb").read()
        name = os.path.relpath(f, ROOT)
        if OTHER_APP.encode() in raw.lower() or OTHER_APP in name.lower():
            bad.append(f"{name}: names the other app")
        if not name.startswith("web") or b"\0" in raw[:2000]:
            continue
        text = raw.decode("utf-8")
        for url in re.findall(r"https?://[^\s\"'`)<>]+", text):
            if not url.startswith(ALLOWED):
                bad.append(f"{name}: outside address {url}")
        for word in ("fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", "serviceWorker"):
            if word in text:
                bad.append(f"{name}: can use the network ({word})")
        for ref in re.findall(r'(?:src|href)="([^"#?$+\']+)', text):
            if not re.match(r"https?:", ref) and not os.path.exists(os.path.join(ROOT, "web", ref)):
                bad.append(f"{name}: missing file {ref}")
        for key in re.findall(r"[gs]et(?:Item|Pref)?\(\"([a-zA-Z]+)\.", text):
            if key != "otto":
                bad.append(f"{name}: saved data outside otto.* ({key})")
print("\n".join(bad) if bad else "Standalone: no other app, no server, no outside addresses.")
sys.exit(1 if bad else 0)
