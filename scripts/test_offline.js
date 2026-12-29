// RoboDad offline test: open the home page ONCE with a signal, go into airplane mode, then try all twenty games.
//
// Otto's ten must open and play. RoboDad's live ones must say they need a signal, and his others must still open.
// Also fails if any game is on both sides, crashes, or needs a file that wasn't saved on the phone.
//
// Needs Playwright with Chromium, like scripts/test_games.js. Run: node scripts/test_offline.js   (SHOTS=folder for pictures)
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const STATIC = path.join(ROOT, "static");

// ---------- a static server that mirrors the app's page routes ----------
function routes() {
  const src = fs.readFileSync(path.join(ROOT, "app", "main.py"), "utf8"), out = {};
  const re = /@app\.get\("([^"]+)"\)(?:(?!@app\.)[\s\S]){0,400}?FileResponse\(\s*os\.path\.join\(STATIC_DIR,\s*"([^"]+)"\)/g;
  for (let m; (m = re.exec(src));) if (!(m[1] in out) && !m[1].includes("{")) out[m[1]] = m[2];
  return out;
}
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".json": "application/json", ".txt": "text/plain", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };
function serve(pages) {
  const send = (res, code, type, body) => { res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" }); res.end(body); };
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split("?")[0]);
    if (req.method !== "GET" || p.startsWith("/api/")) return send(res, 200, "application/json", "{}");
    const file = pages[p] ? path.join(STATIC, pages[p]) : p.startsWith("/static/") ? path.join(ROOT, p) : null;
    if (!file || !file.startsWith(STATIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, "text/plain", "not found");
    send(res, 200, TYPES[path.extname(file)] || "application/octet-stream", fs.readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

// ---------- the run ----------
(async () => {
  const server = await serve(routes()), BASE = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => { try { localStorage.setItem("robodad.ageCheck", "ok"); localStorage.setItem("robodad.onboarded", "1"); } catch {} });
  const page = await ctx.newPage();
  let errors = [], missing = [], passed = 0, failed = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("requestfailed", (r) => { const u = new URL(r.url()); if (u.origin === BASE && !u.pathname.startsWith("/api/") && !/ERR_ABORTED/.test(r.failure()?.errorText || "")) missing.push(u.pathname); });
  const check = async (name, fn) => {
    errors = []; missing = []; let bad = [];
    try { await fn(); } catch (e) { bad.push(e.message.split("\n")[0]); }
    bad = bad.concat(errors, missing.map((m) => `not saved on the phone: ${m}`));
    if (bad.length) { failed++; console.log(`FAIL ${name}`); bad.forEach((b) => console.log(`       ${b}`)); } else { passed++; console.log(`ok   ${name}`); }
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, name.replace(/\W+/g, "-") + ".png") });
  };
  const must = (ok, why) => { if (!ok) throw new Error(why); };
  const open = async (u) => { await page.goto(BASE + u, { waitUntil: "load", timeout: 15000 }); await page.waitForTimeout(900); };

  await page.goto(BASE + "/");                                    // the one and only visit with a signal
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ctx.setOffline(true);

  let links = [];
  await check("Otto's shelf", async () => {
    await open("/otto");
    links = await page.$$eval("#handsShelf a, #logicShelf a", (as) => as.map((a) => [a.querySelector("b").textContent, a.getAttribute("href")]));
    must(links.length === 10, `expected 10 games, found ${links.length}`);
    must(/No signal/.test(await page.textContent("#sigTx")), "Otto should know there's no signal");
  });
  await check("RoboDad says so at once and points at Otto", async () => {
    await open("/"); await page.waitForTimeout(500);
    must(await page.locator("#wakeOtto").isVisible(), "no Play with Otto link");
    await open("/?tab=play"); await page.waitForTimeout(500);
    must(/Ten games/.test(await page.textContent(".ph-otto")), "no Otto card on the Play tab");
  });
  for (const [name, href] of links) await check(name, async () => {
    await open(href);
    if (href.startsWith("/otto/puzzles")) must(await page.locator("#brainBody button").first().isVisible() && !(await page.locator(".tabbar").count()), "not on Otto's own screen");
    if (href.startsWith("/?go=")) must(await page.locator(".overlay:not([hidden])").first().isVisible(), "the game didn't open");
    if (href.startsWith("/motion")) { must(await page.locator("canvas, button").first().isVisible(), "nothing to play"); await page.keyboard.press("Enter"); await page.waitForTimeout(400); }
  });

  let dads = [];
  await check("the split: ten each, none on both sides", async () => {
    await open("/?tab=play"); await page.waitForTimeout(400);
    dads = await page.$$eval("#playHub .ph-grid .ph-game", (gs) => gs.map((g) => [g.querySelector("b").textContent, g.getAttribute("href") || "/?go=" + g.dataset.go, g.classList.contains("nosig")]));
    must(dads.length === 10, `expected 10 RoboDad games, found ${dads.length}`);
    const both = dads.filter(([n]) => links.some(([o]) => o === n)); must(!both.length, `on both sides: ${both}`);
    must(dads.filter((d) => d[2]).length === 3, "Chess, Tile Talk and Phrase Meteors should be marked as needing a signal");
  });
  for (const [name, href, live] of dads) await check(`RoboDad: ${name} ${live ? "asks for a signal" : "still opens"}`, async () => {
    await open(href);
    must((await page.locator(".ns-card").count()) === (live ? 1 : 0), live ? "it started with no signal" : "it was blocked for no reason");
  });
  await check("the card goes away when the signal comes back", async () => {
    await open("/chess"); await ctx.setOffline(false); await page.waitForTimeout(400);
    must(!(await page.locator(".ns-card").count()), "still blocked"); await ctx.setOffline(true);
  });
  await check("Otto's puzzles stay with Otto, both ways", async () => {
    await open("/otto/puzzles?g=lights"); for (const back of ["← Hands-on", "← Menu"]) { await page.locator("#brainBody button", { hasText: back }).first().click({ timeout: 5000 }); await page.waitForTimeout(300); }
    must(!/Puzzle Run|Today's puzzle/.test(await page.textContent("#brainBody")), "RoboDad's puzzles are in Otto's menu");
    await page.click("a[href='/otto']"); await page.waitForURL("**/otto");
  });
  await check("Night Shift plays a sound and keeps a countdown", async () => {
    await open("/otto"); await page.click("#nightShelf a"); await page.waitForURL("**/otto/night");
    await page.click("[data-s=rain]"); await page.waitForTimeout(1500);
    must(await page.evaluate(() => window.RoboSleep.playing), "rain didn't start");
    await page.click("#out"); must(await page.locator("#dark").isVisible(), "no lights out"); await page.click("#back"); await page.click("#stop");
    await page.fill("#cdName", "Trip"); await page.fill("#cdDate", "2099-01-01"); await page.click("#cdForm button");
    must(/until Trip/.test(await page.textContent("#cdText")), "countdown not saved");
  });

  // play Otto's own games for real, with no signal
  await check("Garage Stack plays to the end and pays XP", async () => {
    await open("/otto/stack");
    const xp = () => page.evaluate(() => window.RoboXP.info().xp), before = await xp();
    for (let i = 0; i < 60 && (await xp()) === before; i++) { await page.click("#dropBtn"); await page.waitForTimeout(420); }
    must((await xp()) > before, "no XP after a run");
  });
  await check("Remote Hunt plays five rounds", async () => {
    await open("/otto/remote");
    for (let r = 0; r < 5; r++) {
      const spots = page.locator(".spot:not(.seen):not(.found)");
      for (let i = 0; i < 4 && !(await page.locator("#nextBtn").isVisible()) && !(await page.evaluate(() => __remoteHunt.state().over)); i++) { await spots.first().click(); await page.waitForTimeout(250); }
      if (r < 4) await page.click("#nextBtn");
    }
    await page.waitForTimeout(600);
    must((await page.evaluate(() => __remoteHunt.state())).over, "the game didn't finish");
  });
  await check("chess: Dad answers a move with no signal", async () => {
    await open("/chess");
    const reply = await page.evaluate(() => { const C = window.RoboChess, st = C.fromFEN(C.START); const m = C.chooseMove(st, "grandpa"); return m && C.legalMoves(st).some((x) => C.uci(x) === C.uci(m)); });
    must(reply, "Robo-Grandpa's backup engine gave no legal move");
  });

  await browser.close(); server.close();
  console.log(`\n${passed} ok, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
