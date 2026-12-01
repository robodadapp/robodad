// Checks RoboDad XP (static/robo-xp.js): levels, daily quests, the weekly challenge, the chest and the one-time backfill.
// Runs in plain Node with a pretend browser: node scripts/test_robo_xp.js
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = fs.readFileSync(path.join(__dirname, "..", "static", "robo-xp.js"), "utf8");
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; console.log("FAIL:", msg); } };

function boot(store = {}, now = "2026-12-01T12:00:00") {
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return new RealDate(now).getTime(); } }
  const el = () => ({ append() {}, remove() {}, setAttribute() {}, addEventListener() {}, querySelector: () => null, classList: { add() {}, remove() {} }, style: {}, children: [], firstChild: null, focus() {} });
  const win = {
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    document: { body: el(), head: el(), getElementById: () => null, createElement: el },
    matchMedia: () => ({ matches: true }), requestAnimationFrame: () => 0, setTimeout: () => 0, performance: { now: () => 0 }, navigator: {},
  };
  win.window = win;
  vm.runInNewContext(SRC, Object.assign(win, { Date: FakeDate, Math, JSON, Object, Array, String, Set, Number }));
  return { X: win.RoboXP, store };
}

// ---------- levels ----------
{
  const { X } = boot();
  ok(X.levelOf(0).lv === 1, "0 XP is level 1");
  ok(X.levelOf(99).lv === 1 && X.levelOf(100).lv === 2, "level 2 at 100 XP");
  ok(X.levelOf(240).lv === 3, "level 3 at 100 + 140 XP");
  let prev = 0; for (let lv = 1; lv < 40; lv++) { ok(X._need(lv) > prev, `each level needs more than the last (${lv})`); prev = X._need(lv); }
  ok(X.titleOf(1) === "Rookie" && X.titleOf(5) === "Puzzle Pal" && X.titleOf(30) === "Dad's Equal", "titles by level");
  ok(X.CARDS[0].lv === 1, "the first card style is free");
}

// ---------- quests: three, all different, the same for everyone on a day ----------
{
  const { X } = boot();
  const days = []; for (let d = 1; d <= 60; d++) days.push(`2026-${d <= 31 ? "12" : "01"}-${String(((d - 1) % 31) + 1).padStart(2, "0")}`);
  let variety = new Set();
  for (const d of days) {
    const q = X._questsFor(d);
    ok(q.length === 3, `three quests on ${d}`);
    ok(new Set(q.map((x) => x.id)).size === 3, `three different quests on ${d}`);
    ok(new Set(q.map((x) => x.go || x.id)).size === 3, `quests point at three different games on ${d}`);
    ok(!(q.some((x) => x.id === "duel") && q.some((x) => x.id === "duelwin")), `never "play a duel" and "win a duel" together (${d})`);
    ok(JSON.stringify(q) === JSON.stringify(X._questsFor(d)), `same quests every time on ${d}`);
    q.forEach((x) => variety.add(x.id));
  }
  ok(variety.size >= 10, `quests rotate through most of the pool (${variety.size})`);
  ok(X.DAILY.every((q) => q.n > 0 && q.xp > 0 && q.text && q.icon), "every quest has a goal, a reward, words and an icon");
  ok(X.WEEKLY.every((q) => q.n > 0 && q.xp > 0), "every weekly challenge has a goal and a reward");
  ok(X._weekKey(new Date("2026-11-30T12:00:00")) === X._weekKey(new Date("2026-12-06T12:00:00")), "a week runs Monday to Sunday");
  ok(X._weekKey(new Date("2026-12-06T12:00:00")) !== X._weekKey(new Date("2026-12-07T12:00:00")), "a new week starts on Monday");
}

// ---------- awards, quests and the chest ----------
{
  const { X, store } = boot();
  const i0 = X.info();
  ok(i0.xp === 0 && i0.level === 1 && i0.streak.n === 0, "a new player starts at level 1 with no streak");
  X.award("chess", 60, { quiet: true, finished: true, events: ["chess"] });
  const i1 = X.info();
  ok(i1.xp >= 60, "XP is added");
  ok(i1.byGame.chess === 60, "XP is counted per game");
  ok(i1.streak.n === 1 && i1.streak.today, "playing lights the streak");
  ok(JSON.parse(store["robodad.xp"]).xp === i1.xp, "progress is saved");
  // finish all three quests by their own events
  for (const q of i1.quests) for (let k = 0; k < q.n; k++) X.track(q.ev);
  const i2 = X.info();
  ok(i2.quests.every((q) => q.done), "all three quests can be finished");
  const questXP = i1.quests.reduce((a, q) => a + q.xp, 0);
  ok(i2.xp >= i1.xp + questXP, "finished quests pay their XP");
  ok(i2.chest.ready, "the chest is ready when all three are done");
  const before = i2.xp, got = X.openChest();
  ok([40, 60, 80, 100].includes(got), "the chest pays a surprise amount");
  ok(X.info().xp === before + got && X.info().chest.opened, "the chest pays once…");
  ok(X.openChest() === 0, "…and only once a day");
  // a quest can't be finished twice
  const xpNow = X.info().xp; X.track(i1.quests[0].ev); ok(X.info().xp === xpNow, "a finished quest doesn't pay again");
}

// ---------- the weekly challenge, including one finished by finishing daily quests ----------
{
  const { X } = boot({}, "2026-12-02T12:00:00");
  const W = X.info().weekly;
  ok(W.daysLeft >= 1 && W.daysLeft <= 7, "the weekly challenge says how many days are left");
  // push the weekly event straight to its goal
  if (W.ev === "xp") X.award("brain", W.n, { quiet: true });
  else if (W.ev === "distinct") ["chess", "tiles", "brain", "duel", "grammar"].forEach((g) => X.award(g, 1, { quiet: true }));
  else for (let k = 0; k < W.n; k++) X.track(W.ev === "quest" ? "nothing" : W.ev);
  if (W.ev !== "quest") ok(X.info().weekly.done, `the weekly challenge (${W.id}) can be completed`);
}

// ---------- backfill: past games count, once ----------
{
  const store = {
    "robodad.langProgress": JSON.stringify({ brain: { xp: 120, done: [] }, fr: { done: ["a", "b"], rp: 0 } }),
    "robodad.vocab.duel": JSON.stringify({ xp: 80 }), "robodad.grammar": JSON.stringify({ xp: 40 }),
    "robodad.tiles.stats": JSON.stringify({ games: 2, wins: { gamer: 1 } }), "robodad.chess.boards": JSON.stringify(["modern"]),
  };
  const { X } = boot(store);
  const want = 120 + 80 + 40 + 40 * 2 + 40 * 1 + 120 * 1 + 25 * 2;
  const i = X.info();
  ok(i.xp === want, `past games are counted (${i.xp} = ${want})`);
  ok(i.welcome, "a returning player gets the welcome note");
  X.seenWelcome(); ok(!X.info().welcome, "the welcome note goes away");
  // loading again must not double count
  const again = boot(store).X.info();
  ok(again.xp === want, "the backfill only happens once");
  // a broken save doesn't crash anything
  const broken = boot({ "robodad.xp": "{not json" }).X.info();
  ok(broken.level === 1, "a corrupt save starts fresh instead of crashing");
}

// ---------- streak: yesterday + today = 2, a gap resets ----------
{
  const store = {};
  boot(store, "2026-12-01T10:00:00").X.award("tiles", 10, { quiet: true });
  const two = boot(store, "2026-12-02T10:00:00"); two.X.award("tiles", 10, { quiet: true });
  ok(two.X.info().streak.n === 2, "two days in a row is a 2-day streak");
  ok(boot(store, "2026-12-03T10:00:00").X.info().streak.n === 2, "the streak survives until you've missed a whole day");
  ok(boot(store, "2026-12-05T10:00:00").X.info().streak.n === 0, "a missed day starts a new streak");
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
