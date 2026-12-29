// The online half of the games, with the server's answers faked: Chess shows your worst move after a game, Phrase
// Meteors says the phrase in a real voice (and falls back to the phone's), Tile Talk offers your best word.
// The real chess engine is checked in scripts/test_chess_api.py, the voice clips in scripts/test_voice_clips.py.
//
// Needs Playwright with Chromium, like scripts/test_games.js. Run: node scripts/test_online_games.js   (SHOTS=folder for pictures)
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

const REVIEW = { clean: false, number: 2, played: "g4", better: "e3", fen: "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2", played_uci: "g2g4", better_uci: "e2e3",
  facts: "On move 2 you played g4, and it let Dad force checkmate in 1. Dad's best answer was Qh4#. e3 was better.", dad: "You opened the front door and went on holiday, champ." };

(async () => {
  const server = await serve(routes()), BASE = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("robodad.ageCheck", "ok"); } catch {}
    window.__said = []; if (window.speechSynthesis) speechSynthesis.speak = (u) => window.__said.push(u.text); });
  let review = { status: 200, json: REVIEW }, voiceUp = true; const sent = [], voice = [];
  await ctx.route("**/api/chess/review", (r) => { sent.push(r.request().postDataJSON()); r.fulfill(review); });
  await ctx.route("**/api/tts", (r) => { voice.push(r.request().postDataJSON()); voiceUp ? r.fulfill({ status: 200, contentType: "audio/wav", body: wav() }) : r.fulfill({ status: 503, json: {} }); });
  const page = await ctx.newPage(); let errors = [], passed = 0, failed = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  const must = (ok, why) => { if (!ok) throw new Error(why); };
  const check = async (name, fn) => {
    errors = []; let bad = []; try { await fn(); } catch (e) { bad.push(e.message.split("\n")[0]); } bad = bad.concat(errors);
    if (bad.length) { failed++; console.log(`FAIL ${name}`); bad.forEach((b) => console.log(`       ${b}`)); } else { passed++; console.log(`ok   ${name}`); }
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "online-" + name.replace(/\W+/g, "-") + ".png") });
  };
  function wav() { const n = 800, b = Buffer.alloc(44 + n); b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40); b.fill(128, 44); return b; }

  // Resign lives under More, and asks twice
  async function resign(card) {
    for (let i = 0; i < 3 && !(await page.locator(card).count()); i++) {
      if (!(await page.locator("#resignBtn").isVisible())) await page.click("#moreBtn");
      await page.click("#resignBtn", { timeout: 5000 }); await page.waitForTimeout(250);
    }
  }
  // three quiet pawn moves against Modern Dad, then resign
  async function shortGame() {
    await page.goto(BASE + "/chess"); await page.waitForTimeout(700);
    if (await page.locator("#setupPlay").isVisible()) await page.click("#setupPlay");
    const sq = (s) => page.click(`#board [data-i="${"abcdefgh".indexOf(s[0]) + 8 * (+s[1] - 1)}"]`);
    for (const [a, b] of [["a2", "a3"], ["h2", "h3"], ["a3", "a4"]]) {
      await sq(a); await sq(b); await page.waitForTimeout(250);
      await page.waitForFunction(() => /Your move|Check|over|wins/i.test(document.querySelector("#status").textContent) && !/thinking/i.test(document.querySelector("#status").textContent), null, { timeout: 15000 });
      await page.waitForTimeout(500);
    }
    await resign(".res-card");
    await page.waitForSelector(".res-card");
  }
  await check("chess: Dad shows your worst move on a little board", async () => {
    await shortGame(); await page.click('[data-r="review"]'); await page.waitForSelector(".rv-board");
    must(sent[0].moves.length >= 6 && sent[0].moves[0] === "a3", `sent ${JSON.stringify(sent[0])}`);
    must((await page.locator(".rv-board i").count()) === 64, "the board isn't 64 squares");
    must((await page.locator(".rv-board i.bad").count()) === 1 && (await page.locator(".rv-board i.good").count()) === 1, "moves not marked");
    must(/front door/.test(await page.textContent(".rv-d")) && /e3 was better/.test(await page.textContent(".rv-f")), "Dad's words or the facts are missing");
  });
  await check("chess: a busy server says so and lets you try again", async () => {
    review = { status: 503, json: { error: "Dad's reading glasses are missing. Try again in a bit." } };
    await shortGame(); await page.click('[data-r="review"]'); await page.waitForSelector(".rv");
    must(/reading glasses/.test(await page.textContent(".rv")) && await page.isEnabled('[data-r="review"]'), "no message, or no second try");
  });
  await check("Phrase Meteors: the real voice speaks first, and only for lesson phrases", async () => {
    await page.goto(BASE + "/motion?g=phrase"); await page.waitForTimeout(500); await page.click("[data-a=start]"); await page.waitForTimeout(1200);
    must(voice.length >= 1 && voice[0].lang === "fr" && voice[0].fixed === true, `asked for ${JSON.stringify(voice[0])}`);
    must(!(await page.evaluate(() => __said.length)), "the phone's voice spoke too");
  });
  await check("Phrase Meteors: no real voice, so the phone says it", async () => {
    voiceUp = false; await page.goto(BASE + "/motion?g=phrase"); await page.waitForTimeout(500); await page.click("[data-a=start]"); await page.waitForTimeout(1200);
    must(await page.evaluate(() => __said.length) >= 1, "silence");
  });
  await check("Tile Talk: Dad's idea scores, then the result offers your best word", async () => {
    await page.goto(BASE + "/tiles"); await page.waitForTimeout(1500);
    for (const id of ["#setupPlay", "#setupStart"]) if (await page.locator(id).count() && await page.locator(id).isVisible()) await page.click(id);
    await page.waitForTimeout(800); await page.click("#hintBtn"); await page.waitForTimeout(500); await page.click("#playBtn"); await page.waitForTimeout(6000);
    if (await page.locator("#bonus").isVisible()) await page.locator("#bonus [data-bx=go]").click().catch(() => {});
    await page.waitForTimeout(3000); await resign(".win-card");
    await page.waitForSelector(".win-card"); await page.click('[data-r="word"]'); await page.waitForTimeout(500);
    must(await page.locator("#explain").isVisible(), "Dad didn't explain it");
  });
  await browser.close(); server.close(); console.log(`\n${passed} ok, ${failed} failed`); process.exit(failed ? 1 : 0);
})();
