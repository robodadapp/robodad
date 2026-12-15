"""Plays through O.T.T.O in headless Chromium: the age check, the whole hunt, the book codes,
every cabinet and the cartridge game. Fails on any page error or any request outside the app.

    python3 scripts/test_game.py [screenshot folder]
"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
WEB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web")
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=WEB))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_port}/"
failed, errors, outside = [], [], []
def check(name, ok, detail=""):
    print(("ok   " if ok else "FAIL ") + name + (f"  {detail}" if detail and not ok else ""))
    if not ok: failed.append(name)
with sync_playwright() as p:
    chrome = "/usr/bin/google-chrome"
    b = p.chromium.launch(executable_path=chrome if os.path.exists(chrome) else None)
    c = b.new_context(viewport={"width": 412, "height": 892}, has_touch=True, is_mobile=True, device_scale_factor=2)
    pg = c.new_page()
    pg.on("pageerror", lambda e: errors.append(f"{pg.url}: {e}"))
    pg.on("console", lambda m: errors.append(f"{pg.url}: {m.text}") if m.type == "error" and "favicon" not in (m.location or {}).get("url", "") else None)
    pg.on("request", lambda r: outside.append(r.url) if not r.url.startswith((BASE, "data:", "blob:")) else None)
    shot = lambda n: SHOTS and pg.screenshot(path=os.path.join(SHOTS, n + ".png"))
    get = lambda k: pg.evaluate("k => localStorage.getItem(k)", k)

    pg.goto(BASE + "stack.html"); pg.wait_for_url("**/index.html?next=stack.html")
    check("a game page asks for the age check first", pg.locator("#gate").is_visible())
    shot("1-age")
    pg.select_option("#birthMonth", "1"); pg.select_option("#birthYear", "2008"); pg.click("#gateGo")
    pg.wait_for_url("**/stack.html"); check("then it goes back to the game", True)
    pg.goto(BASE + "index.html"); check("home opens", pg.locator("#huntGoBtn").is_visible()); pg.wait_for_timeout(500); shot("2-home")

    # wrong answer, then the whole hunt
    pg.click("#huntGoBtn"); pg.fill("#huntInput", "banana"); pg.click("#huntGo")
    pg.wait_for_function("!document.getElementById('huntMsg').hidden"); check("a wrong answer is refused", "Not quite" in pg.inner_text("#huntMsg"))
    for n, word in enumerate(("joypad", "attic", "badge"), 2):
        if n == 2: shot("3-chapter1")
        pg.fill("#huntInput", word); pg.click("#huntGo")
        pg.wait_for_function(f"localStorage.getItem('otto.hunt') === '{n}'", timeout=4000)
    check("three answers reach chapter 4", pg.inner_text("#huntKicker").lower().startswith("chapter 4"))
    pg.click(".hunt-link"); pg.wait_for_url("**/attic.html"); check("the attic is open", pg.locator("#attic").is_visible()); shot("4-attic")
    pg.click("a[href='index.html'] >> nth=0"); pg.wait_for_url("**/index.html")
    pg.click("#huntGoBtn"); pg.fill("#huntInput", "392"); pg.click("#huntGo"); pg.wait_for_function("localStorage.getItem('otto.hunt') === '5'")
    pg.fill("#huntInput", "laterland"); pg.click("#huntGo"); pg.wait_for_function("localStorage.getItem('otto.hunt.done') === '1'")
    check("the last answer finishes the hunt", pg.locator("#reveal").is_visible()); pg.wait_for_timeout(2900); shot("5-finale")
    pg.click("#revActs [data-act=next]")

    # book codes open in order
    def code(w):
        pg.click("#codeBtn"); pg.fill("#codeInput", w); pg.click("#codeGo"); pg.wait_for_timeout(250)
        if pg.locator("#codeDlg").is_visible():
            t = pg.inner_text("#codeMsg"); pg.click("#codeCancel"); return t
        pg.click("#revActs [data-act=next]"); return "opened"
    check("a later book code waits its turn", "online yet" in code("level"))
    check("an unknown code is refused", "not a code" in code("zzz"))
    for w in ("otto", "level", "look up", "999", "lettuce", "select", "talk to me", "ready"): check(f"book code {w}", code(w) == "opened")
    check("the last door needs its goals", "door isn't open" in code("player two"))
    pg.click("#shelfOpen"); pg.click("[data-otto=kit]"); check("kitchen-table cards open", pg.locator("#kitText").is_visible()); pg.click("#kitClose")
    pg.click("#shelfOpen"); pg.click("[data-otto=nb]"); pg.fill("#nbInput", "mom"); pg.click("#nbForm button"); check("notebook page solves", "nb01" in (get("otto.notebook") or "")); pg.click("#nbClose")
    pg.click("#arcOpen"); check("prize counter opens", pg.locator("#prizeDlg").is_visible()); shot("6-prizes"); pg.click("#prizeClose")
    pg.locator("#cabinets").scroll_into_view_if_needed(); shot("7-arcade")

    # cabinets
    pg.goto(BASE + "stack.html"); pg.click("#dropBtn"); pg.wait_for_timeout(600); pg.click("#dropBtn"); pg.wait_for_timeout(400); shot("8-stack")
    pg.goto(BASE + "remote.html"); pg.click(".spot >> nth=0"); pg.wait_for_timeout(300); shot("9-remote"); check("remote hunt answers a look", "Somebody moved" not in pg.inner_text("#say"))
    pg.evaluate("localStorage.setItem('otto.laterland.label','S'); localStorage.setItem('otto.laterland.debug','1'); localStorage.setItem('otto.laterland.best','12500')")
    pg.set_viewport_size({"width": 892, "height": 412}); pg.goto(BASE + "cartridge.html"); pg.wait_for_timeout(1500)
    check("the cartridge boots", pg.evaluate("!!window.__DQ") and pg.title().startswith("LATERLAND"))
    check("high scores unlock the two score looks", get("otto.laterland.skin.champ") == "1" and get("otto.laterland.skin.grandmaster") == "1")
    shot("10-title"); pg.evaluate("__DQ.start(0, 'story')"); pg.wait_for_timeout(1800)
    s = pg.evaluate("__DQ.s()"); check("a run plays", s["state"] in ("play", "over"), str(s)); shot("11-run")
    # every menu button on the title screen works without an error
    n = 0
    for i in range(14):
        pg.goto(BASE + "cartridge.html"); pg.wait_for_function("window.__DQ"); pg.wait_for_timeout(250)
        pg.evaluate("__DQ.blow()"); pg.wait_for_function("__DQ.s().state === 'title' && __DQ.btns().length > 0", timeout=8000)
        if i == 0: shot("12-title")
        cnt = pg.evaluate("__DQ.btns().length")
        if i >= cnt: break
        pg.evaluate("i => __DQ.act(i)", i); pg.wait_for_timeout(250); n += 1
        if SHOTS: shot(f"12-menu{i}")
    check(f"cartridge menu buttons ({n})", n >= 5)
    pg.set_viewport_size({"width": 412, "height": 892})
    for f in ("privacy.html", "terms.html"): pg.goto(BASE + f); check(f"{f} opens", pg.locator("h1").is_visible())
    keys = pg.evaluate("Object.keys(localStorage)"); check("everything saved is under otto.*", all(k.startswith("otto.") for k in keys), str(keys))
    check("no requests outside the app", not outside, str(outside[:5])); check("no page errors", not errors, "\n".join(errors[:8]))
    b.close()
print("\nAll good." if not failed else f"\n{len(failed)} failed"); sys.exit(1 if failed else 0)
