// RoboDad game smoke test: opens every game in a real browser and fails on any uncaught page error.
//
// The unit tests check the content (decks, puzzles, rules). This checks that every screen actually opens.
// It would have caught the v1.85 slip where a stale `drawLock` name crashed four hands-on games on open.
//
//   1. the main page: every [data-go] route (the Play hub's brain teasers and Vocab Duel, then Brain Gym, Grammar,
//      Looks, Badges and the rest), each opened from a fresh page load, then poked once (a window, a tile, an answer)
//   2. every motion game (/motion?g=...): Start, then a few answers on the keyboard
//   3. Beat Dad (/chess) and Tile Talk (/tiles): setup screen, Play, then a hint
//
// It serves the repo itself, with the page routes read from app/main.py, so it needs no Python backend.
// API calls get an empty JSON reply. Needs Playwright with Chromium:
//   npm install --no-save playwright && npx playwright install --with-deps chromium
// Run: node scripts/test_games.js        (GAMES_ONLY=b-lights,warp to run a few; HEADED=1 to watch)
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const STATIC = path.join(ROOT, "static");
const ONLY = (process.env.GAMES_ONLY || "").split(",").filter(Boolean);
const want = (id) => !ONLY.length || ONLY.includes(id);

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
  const pages = routes();
  for (const p of ["/", "/motion", "/chess", "/tiles"]) if (!pages[p]) throw new Error(`app/main.py has no route for ${p}`);
  const server = await serve(pages);
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: !process.env.HEADED });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("robodad.ageCheck", "ok"); } catch {} });
  const page = await ctx.newPage();
  let errors = [];
  page.on("pageerror", (e) => errors.push(`${e.message}${e.stack ? " " + (e.stack.split("\n")[1] || "").trim() : ""}`));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));

  let failed = 0, passed = 0;
  async function check(name, fn) {
    errors = [];
    let thrown = null;
    try { await fn(); } catch (e) { thrown = e.message.split("\n")[0]; }
    await page.waitForTimeout(150);
    const bad = [...errors, ...(thrown ? [`test step failed: ${thrown}`] : [])];
    if (bad.length) { failed++; console.log(`FAIL ${name}`); bad.forEach((b) => console.log(`       ${b}`)); }
    else { passed++; console.log(`ok   ${name}`); }
  }
  const open = async (url) => { await page.goto(BASE + url, { waitUntil: "load" }); await page.waitForTimeout(600); };
  const clickIf = async (sel) => { const el = page.locator(sel).first(); if (await el.count() && await el.isVisible() && await el.isEnabled()) { await el.click({ timeout: 2000 }); return true; } return false; };

  // 1. the Play hub's games
  await open("/?tab=play");
  await page.waitForSelector("#playHub [data-go]", { state: "attached", timeout: 15000 });
  // every [data-go] on the page: the hub's games first, then the other tiles (Brain Gym, Looks, Badges...)
  const gos = await page.$$eval("[data-go]", (els) => [...new Set(els.sort((a, b) => !!b.closest("#playHub") - !!a.closest("#playHub")).map((e) => e.dataset.go))]);
  const hub = await page.$$eval("#playHub .ph-grid .ph-game", (els) => els.length);
  if (hub !== 10) { console.log(`FAIL the Play hub lists ${hub} games, not RoboDad's ten`); failed++; }
  // Otto's five puzzles open on this page too, from his shelf (static/otto/home.js)
  const ottos = [...fs.readFileSync(path.join(STATIC, "otto", "home.js"), "utf8").matchAll(/\/otto\/puzzles\?g=([\w-]+)/g)].map((m) => m[1]);
  if (ottos.length !== 5) { console.log(`FAIL Otto's shelf has ${ottos.length} puzzles, not 5`); failed++; }
  for (const go of [...new Set([...gos, ...ottos])].filter(want)) {
    await check(`Main page: ${go}`, async () => {
      if (ottos.includes(go)) await open(`/otto/puzzles?g=${go}`);
      else { await open("/?tab=play"); await page.waitForSelector(`[data-go="${go}"]`, { state: "attached", timeout: 10000 }); }
      if (!ottos.includes(go)) await page.evaluate((g) => (document.querySelector(`#playHub [data-go="${g}"]`) || document.querySelector(`[data-go="${g}"]`)).click(), go);
      await page.waitForTimeout(900);
      const shown = ottos.includes(go) ? await page.locator("#brainBody button").first().isVisible() : await page.evaluate(() => !!document.querySelector(".side.open")
        || [...document.querySelectorAll(".overlay")].some((o) => !o.hidden && o.id !== "gate" && o.textContent.trim().length > 20));
      if (!shown) throw new Error("nothing opened");
      // one real move: whatever the screen offers first
      await clickIf(".bz-win:not(:disabled), .bz-tok:not(:disabled), .bz-pt:not(:disabled), .bz-opt:not(:disabled), .bz-skey:not(:disabled), .v-opt:not(:disabled)");
      await page.waitForTimeout(400);
    });
  }

  // a run in a Play tab grammar game counts towards the Grammar badges on the main page
  if (want("badges")) await check("Motion grammar runs earn Grammar badges", async () => {
    await open("/motion");
    await page.evaluate(() => localStorage.setItem("robodad.motion", JSON.stringify({ best: { warp: 11, sort: 10, dash: 9 }, best8: { warp: 7 } })));
    await open("/");
    await page.waitForTimeout(1800);
    const p = await page.evaluate(() => JSON.parse(localStorage.getItem("robodad.langProgress") || "{}").gram || {});
    if (!(p.rounds >= 1) || p.best?.tm !== 7 || p.best?.spot !== 6 || p.best?.pairs !== 7 || p.best?.finish) throw new Error(`got ${JSON.stringify(p)}`);
    const dates = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("robodad.badgeDates") || "{}")));
    for (const id of ["gcool", "gtime", "gcake"]) if (!dates.includes(id)) throw new Error(`badge ${id} not unlocked (${dates})`);
    if (dates.includes("ghawk")) throw new Error("ghawk unlocked too early");
    await page.evaluate(() => ["robodad.motion", "robodad.langProgress", "robodad.badgeDates"].forEach((k) => localStorage.removeItem(k)));
  });

  // 2. every motion game
  await open("/motion");
  const motion = await page.evaluate(() => Object.keys(window.__motion?.GAMES || {}));
  if (motion.length < 7) { console.log(`FAIL /motion lists only ${motion.length} games`); failed++; }
  await check("Motion games menu", async () => { if (!(await page.locator(".menu a").count())) throw new Error("menu is empty"); });
  for (const g of motion.filter(want)) {
    await check(`Motion: ${g}`, async () => {
      await open(`/motion?g=${g}`);
      await page.click("[data-a=start]", { timeout: 5000 });
      for (const k of ["1", "2", "3", "ArrowLeft", "ArrowRight"]) { await page.waitForTimeout(500); await page.keyboard.press(k); }
      await page.waitForTimeout(600);
      const st = await page.evaluate(() => window.__motion.state().state);
      if (!["play", "why", "over"].includes(st)) throw new Error(`stuck in state "${st}"`);
    });
  }

  // 3. the two classic games: setup screen, Play, a hint
  for (const [name, url] of [["Beat Dad (chess)", "/chess"], ["Tile Talk", "/tiles"]].filter(([, u]) => want(u.slice(1)))) {
    await check(name, async () => {
      await open(url);
      await page.waitForTimeout(800);   // Tile Talk loads its dictionary first
      await clickIf("#setupPlay");
      await page.waitForTimeout(800);
      await clickIf("#hintBtn");
      await page.waitForTimeout(600);
    });
  }

  await browser.close(); server.close();
  console.log(`\n${passed} game screens opened cleanly, ${failed} failed.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
