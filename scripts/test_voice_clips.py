"""Checks the phrase clips behind Phrase Meteors: a lesson phrase is made once and reused, a chat line is never kept.

    python scripts/test_voice_clips.py

Runs offline: the voice service is faked.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ["AZURE_SPEECH_KEY"] = "test"

import httpx  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import main  # noqa: E402

failed = calls = 0


def check(name, ok, detail=""):
    global failed
    if not ok:
        failed += 1
    print(f"{'ok  ' if ok else 'FAIL'} {name}{'  ' + detail if detail else ''}")


def fake(request):
    global calls
    calls += 1
    return httpx.Response(200, content=b"mp3")


with TestClient(main.app) as client:
    main.state["client"] = httpx.AsyncClient(transport=httpx.MockTransport(fake))
    say = lambda text, **kw: client.post("/api/tts", json={"text": text, "lang": "fr", **kw})  # noqa: E731
    phrase = "Bonjour !"
    check("a lesson phrase plays", say(phrase, fixed=True).status_code == 200 and calls == 1)
    used = main._lang_usage["chars"]
    check("the second time costs nothing", say(phrase, fixed=True).content == b"mp3" and calls == 1 and main._lang_usage["chars"] == used)
    main._lang_usage["chars"] = main.LANG_TTS_DAILY_CHARS
    check("it still plays when the day's allowance is gone", say(phrase, fixed=True).status_code == 200)
    main._lang_usage["chars"] = 0
    say("Je m'appelle Zoé et j'habite ici", fixed=True)
    say(phrase + " Zoé")
    check("anything that isn't a lesson phrase is never kept", list(main._clips) == [("fr", phrase)], str(list(main._clips)))

print("\nall good" if not failed else f"\n{failed} failed")
sys.exit(1 if failed else 0)
