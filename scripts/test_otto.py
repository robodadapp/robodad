"""Checks O.T.T.O after the split: its home at robodad.app/otto and otto.robodad.app,
its install file and icons, the shared game pages, redirects for RoboDad-only pages,
and that robodad.app itself is unchanged.

    python scripts/test_otto.py

Runs offline.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# open every hunt chapter, so the finale's answers can be checked
os.environ.setdefault("ARG_START", "2020-01-01")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

failed = 0


def check(name, ok, detail=""):
    global failed
    if not ok:
        failed += 1
    print(f"{'ok  ' if ok else 'FAIL'} {name}{'  ' + detail if detail else ''}")


client = TestClient(app)
OTTO = {"host": "otto.robodad.app"}
APP = {"host": "robodad.app"}

# the O.T.T.O home, on both addresses
for label, path, headers in (("robodad.app/otto", "/otto", APP), ("otto.robodad.app/", "/", OTTO)):
    r = client.get(path, headers=headers)
    check(f"{label} is the O.T.T.O home", r.status_code == 200 and "otto.js" in r.text and "otto.webmanifest" in r.text)
    check(f"{label} has the security policy", "Content-Security-Policy" in r.headers)

# install file and icons
r = client.get("/otto.webmanifest", headers=OTTO)
m = r.json() if r.status_code == 200 else {}
check("O.T.T.O install file", m.get("short_name") == "O.T.T.O", str(m.get("short_name")))
for icon in m.get("icons", []):
    check(f"icon {icon['src']} exists", client.get(icon["src"], headers=OTTO).status_code == 200)

# shared game pages stay on the Otto address
for path in ("/cartridge", "/same-both-ways", "/stack", "/remote", "/attic", "/privacy", "/terms"):
    check(f"otto {path} is served", client.get(path, headers=OTTO, follow_redirects=False).status_code == 200)

# the Same Both Ways cartridge: its page, the age check, and a way back to Otto
r = client.get("/same-both-ways", headers=APP)
check("/same-both-ways is the story cartridge", r.status_code == 200 and "SAME BOTH WAYS" in r.text and "age-gate.js" in r.text and 'href="/otto"' in r.text)
check("the Otto home links to Same Both Ways", 'href="/same-both-ways"' in client.get("/otto", headers=APP).text)

# RoboDad-only pages go back to robodad.app, query kept, never off-site
for path in ("/chess", "/tiles", "/motion", "/learn", "/parents", "/changelog"):
    r = client.get(path + "?x=1", headers=OTTO, follow_redirects=False)
    loc = r.headers.get("location", "")
    check(f"otto {path} goes to RoboDad", r.status_code == 302 and loc == f"https://robodad.app{path}?x=1", loc)
r = client.get("//evil.example/x", headers=OTTO, follow_redirects=False)
check("otto redirects stay on robodad.app", r.headers.get("location", "").startswith("https://robodad.app/"), r.headers.get("location", ""))

# the hunt starts the same way on the Otto address
r = client.post("/api/code", json={"code": "press start", "hunt": 0}, headers=OTTO)
j = r.json() if r.status_code == 200 else {}
check("hunt starts on otto.robodad.app", j.get("kind") == "hunt" and j.get("chapter") == 1, r.text[:80])

# LATERLAND (the cartridge game, formerly DAD QUEST): new address, old address forwards, query kept
for label, headers in (("otto.robodad.app", OTTO), ("robodad.app", APP)):
    r = client.get("/quest?from=x", headers=headers, follow_redirects=False)
    check(f"{label}/quest forwards to /cartridge", r.status_code == 302 and r.headers.get("location") == "/cartridge?from=x", r.headers.get("location", ""))
    r = client.get("/cartridge", headers=headers)
    check(f"{label}/cartridge is the game", r.status_code == 200 and "quest.js" in r.text)
    check(f"{label}/cartridge doesn't name the game in its page text", "LATERLAND" not in r.text and "DAD QUEST" not in r.text)

# the finale: LATERLAND opens it, and the old answer still works as an alias for now
for code in ("LATERLAND", "later land", "dad quest"):
    r = client.post("/api/code", json={"code": code, "hunt": 5}, headers=OTTO)
    j = r.json() if r.status_code == 200 else {}
    check(f"finale answer {code!r} opens chapter 6", j.get("kind") == "hunt" and j.get("chapter") == 6, r.text[:80])

# the public listing and install file never name the secret game
m = client.get("/otto.webmanifest", headers=OTTO).text
check("install file doesn't name the game", "LATERLAND" not in m and "DAD QUEST" not in m)
home = client.get("/otto", headers=APP).text
check("O.T.T.O home page text doesn't name the game", "LATERLAND" not in home and "DAD QUEST" not in home)

# robodad.app is still RoboDad
r = client.get("/", headers=APP)
check("robodad.app / is still RoboDad", r.status_code == 200 and "otto.js" not in r.text)
check("robodad.app install file is still RoboDad's", client.get("/manifest.webmanifest", headers=APP).json().get("short_name") == "RoboDad")
check("robodad.app /chess still served", client.get("/chess", headers=APP, follow_redirects=False).status_code == 200)
check("robodad.app /motion served", client.get("/motion?g=sort", headers=APP, follow_redirects=False).status_code == 200)

print("\nAll O.T.T.O checks passed." if not failed else f"\n{failed} check(s) failed.")
sys.exit(1 if failed else 0)
