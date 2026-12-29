/* RoboDad XP: one progression for every game.
 *
 *   RoboXP.award("chess", 60, { label: "Beat Modern Dad", events: ["chess", "beat_dad"] })
 *   RoboXP.award("brain", 15, { quiet: true })      // no XP toast (the game shows its own "+15"); level-ups still celebrate
 *   RoboXP.track("family")                          // quest progress without XP
 *   RoboXP.results(el, { ... })                     // the shared end-of-round reward card (stars, XP count-up, level bar)
 *   RoboXP.info()                                   // level, title, streak, quests: what the Play hub draws
 *
 * Everything lives on this device in localStorage "robodad.xp", like the rest of RoboDad's progress.
 * The first time it runs it counts the games you already played (Brain Teasers points, Vocab Duel and grammar XP,
 * Tile Talk games, chess boards won, lessons finished), so nobody starts from zero.
 * Quests and the weekly challenge are picked from the date, so everyone gets the same ones on the same day.
 * No timers that punish you, no "you'll lose it all" nags: a missed day just starts a new streak.
 */
(function () {
  "use strict";
  if (window.RoboXP) return;
  const KEY = "robodad.xp";

  // ---------- levels: each one needs a little more than the last (100, 140, 180...) ----------
  const need = (lv) => 100 + 40 * (lv - 1);
  function levelOf(xp) {
    let lv = 1, base = 0;
    while (lv < 99 && xp >= base + need(lv)) { base += need(lv); lv++; }
    return { lv, into: xp - base, need: need(lv), pct: Math.min(100, Math.round(100 * (xp - base) / need(lv))) };
  }
  const TITLES = [[1, "Rookie"], [3, "Rising Star"], [5, "Puzzle Pal"], [8, "Brainiac"], [12, "Word Wizard"],
    [16, "Champion"], [20, "Mastermind"], [25, "Legend"], [30, "Dad's Equal"]];
  const titleOf = (lv) => TITLES.filter(([n]) => lv >= n).pop()[1];
  // Player-card styles you unlock by levelling up (pure looks, nothing to buy)
  const CARDS = [
    { id: "classic", name: "Classic", lv: 1 },
    { id: "sunset", name: "Sunset", lv: 3 },
    { id: "neon", name: "Neon Grid", lv: 5 },
    { id: "ocean", name: "Deep Sea", lv: 8 },
    { id: "gold", name: "Gold Trophy", lv: 12 },
    { id: "galaxy", name: "Galaxy", lv: 16 },
    { id: "lava", name: "Lava Lamp", lv: 20 },
    { id: "holo", name: "Holo Foil", lv: 25 },
  ];

  const GAMES = {
    chess: "Chess", tiles: "Tile Talk", brain: "Brain Teasers", duel: "Vocab Duel",
    grammar: "Grammar games", family: "Family challenge", quest: "Quests",
  };

  // ---------- quests: three a day, one weekly challenge ----------
  // ev is the event that moves it; go is where the Play hub sends you to do it.
  const DAILY = [
    { id: "any3", ev: "game", n: 3, xp: 40, text: "Finish 3 games of anything", icon: "🎮" },
    { id: "duel", ev: "duel", n: 1, xp: 30, text: "Play a Vocab Duel", icon: "⚔️", go: "duel" },
    { id: "duelwin", ev: "duel_win", n: 1, xp: 50, text: "Win a Vocab Duel", icon: "🏆", go: "duel" },
    { id: "tm", ev: "tm", n: 1, xp: 35, text: "Run the Time Warp", icon: "⏳", go: "tm" },
    { id: "gram6", ev: "gram_good", n: 1, xp: 40, text: "Score 6 or more in a grammar game", icon: "✍️", go: "pairs" },
    { id: "safe", ev: "safe", n: 1, xp: 35, text: "Try today's Dad's Safe", icon: "🔐", go: "safe" },
    { id: "brain3", ev: "brain_solve", n: 3, xp: 40, text: "Solve 3 brain teasers", icon: "🧠", go: "run" },
    { id: "hands", ev: "hands_win", n: 1, xp: 40, text: "Beat a hands-on puzzle", icon: "🧩", go: "lights" },
    { id: "chess", ev: "chess", n: 1, xp: 45, text: "Play a game of chess against Dad", icon: "♞", go: "chess" },
    { id: "tiles", ev: "tiles", n: 1, xp: 45, text: "Finish a game of Tile Talk", icon: "🔤", go: "tiles" },
    { id: "streak5", ev: "streak5", n: 1, xp: 40, text: "Get 5 right in a row in any quiz", icon: "🔥", go: "duel" },
    { id: "family", ev: "family", n: 1, xp: 40, text: "Do the Daily Dad Challenge", icon: "👨‍👦", go: "challenge" },
  ];
  const WEEKLY = [
    { id: "w_beat", ev: "beat_dad", n: 3, xp: 200, text: "Beat 3 dads this week (any game)", icon: "🥊" },
    { id: "w_variety", ev: "distinct", n: 4, xp: 200, text: "Play 4 different games this week", icon: "🎲" },
    { id: "w_xp", ev: "xp", n: 600, xp: 200, text: "Earn 600 XP this week", icon: "⭐" },
    { id: "w_quests", ev: "quest", n: 10, xp: 200, text: "Finish 10 daily quests this week", icon: "📜" },
    { id: "w_family", ev: "family", n: 3, xp: 220, text: "Family week: 3 Daily Dad Challenges", icon: "🏡" },
  ];
  const SWEEP_XP = [40, 60, 80, 100];   // the daily chest: a surprise amount when all three quests are done

  // ---------- dates (the player's own calendar day) ----------
  const pad = (n) => String(n).padStart(2, "0");
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dayNum = (k) => { const [y, m, d] = k.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
  const weekKey = (d = new Date()) => { const n = dayNum(dayKey(d)); return "w" + Math.floor((n + 3) / 7); };   // weeks start on Monday
  // a repeatable random sequence from a string (so everyone gets the same quests on the same day)
  function seeded(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  }
  function questsFor(day) {
    const r = seeded("quests" + day), pool = DAILY.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const out = [], seen = new Set();
    for (const q of pool) { const g = q.go || q.id; if (seen.has(g) || (q.ev === "duel" && seen.has("duelwin"))) continue; seen.add(g); out.push(q); if (out.length === 3) break; }
    return out;
  }
  const weeklyFor = (wk) => WEEKLY[Math.floor(seeded("weekly" + wk)() * WEEKLY.length)];

  // ---------- storage ----------
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
  let S = null;
  function load() {
    S = read(KEY);
    if (!S || typeof S !== "object") S = { xp: 0, byGame: {}, days: [], card: "classic", v: 1 };
    S.byGame ||= {}; S.days ||= []; S.card ||= "classic";
    if (!S.backfilled) backfill();
    roll();
    return S;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }
  // a new day brings new quests; a new week a new challenge
  function roll() {
    const d = dayKey(), w = weekKey();
    if (!S.q || S.q.day !== d) S.q = { day: d, prog: {}, done: [], chest: false };
    if (!S.w || S.w.wk !== w) S.w = { wk: w, prog: 0, done: false, games: [], quests: 0 };
  }
  // Count what the player already did before RoboDad XP existed, once.
  function backfill() {
    let xp = 0;
    const lp = read("robodad.langProgress") || {};
    xp += (lp.brain && lp.brain.xp) || 0;
    xp += (read("robodad.vocab.duel") || {}).xp || 0;
    xp += (read("robodad.grammar") || {}).xp || 0;
    const tiles = read("robodad.tiles.stats") || {};
    xp += 40 * (tiles.games || 0) + 40 * Object.values(tiles.wins || {}).reduce((a, b) => a + b, 0);
    xp += 120 * ((read("robodad.chess.boards") || []).length || 0);
    ["fr", "es", "hi", "mr", "bn", "math"].forEach((k) => { xp += 25 * (((lp[k] || {}).done || []).length); });
    S.xp = Math.max(S.xp || 0, Math.round(xp));
    S.backfilled = true; S.seenLv = levelOf(S.xp).lv; S.welcome = S.xp > 0;
    save();
  }

  // ---------- streak: days you played anything ----------
  function markToday() {
    const d = dayKey();
    if (S.days[S.days.length - 1] !== d) { S.days.push(d); if (S.days.length > 60) S.days = S.days.slice(-60); return true; }
    return false;
  }
  function streak() {
    const ds = S.days.map(dayNum); if (!ds.length) return { n: 0, today: false };
    const t = dayNum(dayKey()), last = ds[ds.length - 1];
    if (t - last > 1) return { n: 0, today: false };
    let n = 1;
    for (let i = ds.length - 1; i > 0 && ds[i] - ds[i - 1] === 1; i--) n++;
    return { n, today: last === t };
  }

  // ---------- events and awards ----------
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => { try { fn(); } catch {} });
  function questsToday() { return questsFor(S.q.day); }
  function bumpQuest(ev, n) {
    const done = [];
    for (const q of questsToday()) {
      if (q.ev !== ev || S.q.done.includes(q.id)) continue;
      S.q.prog[q.id] = Math.min(q.n, (S.q.prog[q.id] || 0) + n);
      if (S.q.prog[q.id] >= q.n) { S.q.done.push(q.id); done.push(q); }
    }
    const W = weeklyFor(S.w.wk);
    if (!S.w.done && W.ev === ev) { S.w.prog = Math.min(W.n, S.w.prog + n); if (S.w.prog >= W.n) { S.w.done = true; done.push(Object.assign({ weekly: true }, W)); } }
    return done;
  }
  // track("family") etc. Quest rewards are paid straight away, with a toast each.
  function track(ev, n = 1) {
    load();
    const done = bumpQuest(ev, n);
    payQuests(done);
    save(); emit();
    return done;
  }
  function payQuests(done) {
    const queue = done.slice();          // paying one can finish the weekly challenge, which joins the queue
    while (queue.length) {
      const q = queue.shift();
      S.xp += q.xp; S.byGame.quest = (S.byGame.quest || 0) + q.xp;
      if (!q.weekly) { const more = bumpWeekly("quest", 1); if (more) queue.push(more); }
      const xpMore = bumpWeekly("xp", q.xp); if (xpMore) queue.push(xpMore);
      toast({ xp: q.xp, label: q.weekly ? "Weekly challenge complete!" : "Quest complete!", sub: q.text, icon: q.icon, kind: "quest" });
    }
    checkLevel();
  }
  function bumpWeekly(ev, n) {
    const W = weeklyFor(S.w.wk);
    if (S.w.done || W.ev !== ev) return null;
    S.w.prog = Math.min(W.n, S.w.prog + n);
    if (S.w.prog >= W.n) { S.w.done = true; return Object.assign({ weekly: true }, W); }
    return null;
  }
  function award(game, xp, opts = {}) {
    load();
    xp = Math.max(0, Math.round(xp || 0));
    const before = levelOf(S.xp).lv;
    S.xp += xp; S.byGame[game] = (S.byGame[game] || 0) + xp;
    const firstToday = markToday();
    const events = (opts.events || []).slice();
    if (opts.finished) events.push("game");       // a whole game or round, not a single answer
    let done = [];
    [...new Set(events)].forEach((ev) => { done = done.concat(bumpQuest(ev, 1)); });
    if (!S.w.games.includes(game) && game !== "family") { S.w.games.push(game); const d = bumpWeekly("distinct", 1); if (d) done.push(d); }
    const xd = bumpWeekly("xp", xp); if (xd) done.push(xd);
    if (!opts.quiet && xp) toast({ xp, label: opts.label || GAMES[game] || "Nice!", icon: opts.icon, streakUp: firstToday ? streak().n : 0 });
    payQuests(done);
    checkLevel();
    save(); emit();
    return { xp, level: levelOf(S.xp), before };
  }
  function checkLevel() {
    const lv = levelOf(S.xp).lv;
    if (S.seenLv == null) S.seenLv = lv;
    if (lv > S.seenLv) { const from = S.seenLv; S.seenLv = lv; save(); levelUp(from, lv); }
  }
  function openChest() {
    load();
    const all = questsToday().every((q) => S.q.done.includes(q.id));
    if (!all || S.q.chest) return 0;
    const xp = SWEEP_XP[Math.floor(Math.random() * SWEEP_XP.length)];
    S.q.chest = true; S.xp += xp; S.byGame.quest = (S.byGame.quest || 0) + xp;
    const d = bumpWeekly("xp", xp); if (d) payQuests([d]);
    checkLevel(); save(); emit();
    return xp;
  }
  function setCard(id) { load(); const c = CARDS.find((x) => x.id === id); if (c && levelOf(S.xp).lv >= c.lv) { S.card = id; save(); emit(); } }

  function info() {
    load();
    const L = levelOf(S.xp), W = weeklyFor(S.w.wk);
    return {
      xp: S.xp, level: L.lv, into: L.into, need: L.need, pct: L.pct, title: titleOf(L.lv), nextTitle: (TITLES.find(([n]) => n > L.lv) || [])[1] || null,
      nextTitleAt: (TITLES.find(([n]) => n > L.lv) || [])[0] || null,
      streak: streak(), byGame: Object.assign({}, S.byGame), card: S.card,
      cards: CARDS.map((c) => Object.assign({ open: L.lv >= c.lv }, c)),
      quests: questsToday().map((q) => Object.assign({ prog: S.q.prog[q.id] || 0, done: S.q.done.includes(q.id) }, q)),
      chest: { ready: questsToday().every((q) => S.q.done.includes(q.id)) && !S.q.chest, opened: !!S.q.chest },
      weekly: Object.assign({ prog: S.w.prog, done: S.w.done, daysLeft: 7 - ((dayNum(dayKey()) + 3) % 7) }, W),
      welcome: !!S.welcome,
    };
  }
  function seenWelcome() { load(); S.welcome = false; save(); }

  // ---------- look and feel: the toast, the level-up and the reward card ----------
  const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const sfx = (name, o) => { try { window.RoboSfx && window.RoboSfx.play(name, o); } catch {} };
  const buzz = (p) => { try { if (navigator.vibrate && !reduced()) navigator.vibrate(p); } catch {} };
  const CSS = `
#rxp-toasts{position:fixed; left:50%; bottom:calc(var(--tab-h, 60px) + 18px); transform:translateX(-50%); z-index:60; display:flex; flex-direction:column; gap:8px; align-items:center; pointer-events:none; width:min(360px, calc(100vw - 32px))}
.rxp-toast{display:flex; align-items:center; gap:10px; width:100%; padding:10px 14px 10px 10px; border-radius:18px; color:#fff;
  background:linear-gradient(135deg, rgba(23,20,58,.96), rgba(41,32,98,.96)); border:1px solid rgba(255,214,102,.45);
  box-shadow:0 10px 30px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.12); font:700 14px/1.25 Nunito, system-ui, sans-serif;
  animation:rxp-in .45s cubic-bezier(.2,1.4,.4,1) both}
.rxp-toast.out{animation:rxp-out .35s ease-in both}
.rxp-toast.quest{border-color:rgba(110,231,183,.6); background:linear-gradient(135deg, rgba(6,48,42,.97), rgba(10,82,64,.97))}
.rxp-coin{flex:none; width:40px; height:40px; border-radius:50%; display:grid; place-items:center; font-size:20px;
  background:radial-gradient(circle at 35% 30%, #FFF3B0, #FFC93C 45%, #E59A12); box-shadow:0 0 0 3px rgba(255,201,60,.25), 0 0 18px rgba(255,201,60,.55);
  animation:rxp-spin .8s ease-out}
.rxp-toast.quest .rxp-coin{background:radial-gradient(circle at 35% 30%, #D1FAE5, #34D399 50%, #059669); box-shadow:0 0 0 3px rgba(52,211,153,.25), 0 0 18px rgba(52,211,153,.5)}
.rxp-tx{flex:1; min-width:0}
.rxp-tx b{display:block; font-size:15px} .rxp-tx small{display:block; opacity:.8; font-weight:600; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
.rxp-amt{font:900 20px/1 Nunito, system-ui, sans-serif; color:#FFD666; text-shadow:0 0 12px rgba(255,214,102,.6)}
.rxp-toast.quest .rxp-amt{color:#6EE7B7; text-shadow:0 0 12px rgba(110,231,183,.6)}
.rxp-bar{height:6px; margin-top:6px; border-radius:6px; background:rgba(255,255,255,.15); overflow:hidden}
.rxp-bar i{display:block; height:100%; border-radius:6px; background:linear-gradient(90deg, #FFD666, #FF8A3D); transition:width .9s cubic-bezier(.3,.9,.3,1)}
@keyframes rxp-in{from{opacity:0; transform:translateY(24px) scale(.9)} to{opacity:1; transform:none}}
@keyframes rxp-out{to{opacity:0; transform:translateY(12px) scale(.96)}}
@keyframes rxp-spin{from{transform:rotateY(0) scale(.4)} 60%{transform:rotateY(540deg) scale(1.15)} to{transform:rotateY(720deg) scale(1)}}

#rxp-lvl{position:fixed; inset:0; z-index:70; display:grid; place-items:center; padding:24px; background:radial-gradient(circle at 50% 40%, rgba(60,40,140,.92), rgba(8,6,24,.96));
  color:#fff; text-align:center; font-family:Nunito, system-ui, sans-serif; animation:rxp-fade .3s ease-out; overflow:hidden}
#rxp-lvl .rays{position:absolute; left:50%; top:40%; width:900px; height:900px; margin:-450px 0 0 -450px; pointer-events:none; opacity:.35;
  background:repeating-conic-gradient(from 0deg, rgba(255,214,102,.5) 0 8deg, transparent 8deg 20deg); animation:rxp-rot 18s linear infinite;
  -webkit-mask:radial-gradient(circle, #000 0 30%, transparent 62%); mask:radial-gradient(circle, #000 0 30%, transparent 62%)}
#rxp-lvl .box{position:relative; max-width:340px}
#rxp-lvl .kick{letter-spacing:.3em; font-weight:900; font-size:13px; color:#FFD666; text-transform:uppercase}
#rxp-lvl .medal{width:150px; height:150px; margin:14px auto 10px; border-radius:50%; display:grid; place-items:center; position:relative;
  background:radial-gradient(circle at 35% 30%, #FFF6C8, #FFC93C 40%, #D9800B 80%); box-shadow:0 0 0 8px rgba(255,201,60,.25), 0 0 60px rgba(255,201,60,.6), inset 0 -8px 0 rgba(0,0,0,.15);
  animation:rxp-medal .9s cubic-bezier(.2,1.5,.4,1) both .15s}
#rxp-lvl .medal b{font:900 64px/1 var(--display, Nunito), Nunito, sans-serif; color:#5A2E00; text-shadow:0 2px 0 rgba(255,255,255,.5)}
#rxp-lvl .medal small{position:absolute; bottom:22px; font-weight:900; font-size:11px; letter-spacing:.2em; color:#7A4300}
#rxp-lvl h2{margin:6px 0 2px; font:900 28px/1.1 var(--display, Nunito), Nunito, sans-serif}
#rxp-lvl p{margin:6px 0; opacity:.9; font-weight:700}
#rxp-lvl .unlock{display:inline-flex; gap:8px; align-items:center; margin-top:10px; padding:8px 14px; border-radius:999px; background:rgba(255,255,255,.1); border:1px dashed rgba(255,214,102,.6); font-weight:800; font-size:14px}
#rxp-lvl button{margin-top:18px; padding:14px 30px; border:0; border-radius:999px; font:900 17px Nunito, system-ui, sans-serif; color:#2A1700; cursor:pointer;
  background:linear-gradient(180deg, #FFE27A, #FFB020); box-shadow:0 6px 0 #B86E00, 0 12px 24px rgba(0,0,0,.35)}
#rxp-lvl button:active{transform:translateY(4px); box-shadow:0 2px 0 #B86E00}
.rxp-confetti{position:absolute; inset:0; pointer-events:none; overflow:hidden}
.rxp-confetti i{position:absolute; top:-14px; width:9px; height:14px; border-radius:2px; animation:rxp-fall linear forwards}
@keyframes rxp-fall{to{transform:translateY(110vh) rotate(720deg)}}
@keyframes rxp-fade{from{opacity:0}}
@keyframes rxp-rot{to{transform:rotate(360deg)}}
@keyframes rxp-medal{from{transform:scale(0) rotate(-200deg)} to{transform:none}}

.rxp-res{flex:none; position:relative; overflow:hidden; text-align:center; padding:18px 16px 16px; border-radius:22px; color:var(--ink, #1B2A3A);
  background:linear-gradient(180deg, color-mix(in srgb, var(--mustard, #F2B533) 22%, var(--surface, #fff)), var(--surface, #fff)); border:2px solid color-mix(in srgb, var(--mustard, #F2B533) 55%, transparent)}
.rxp-res.lost{background:linear-gradient(180deg, color-mix(in srgb, var(--denim, #2E5C8A) 18%, var(--surface, #fff)), var(--surface, #fff)); border-color:color-mix(in srgb, var(--denim, #2E5C8A) 40%, transparent)}
.rxp-res .dad{width:84px; height:84px; margin:0 auto 4px; animation:rxp-hop .6s ease-out .2s both}
.rxp-res .dad svg{width:100%; height:100%}
.rxp-res .say{display:inline-block; max-width:100%; margin:0 0 8px; padding:8px 12px; border-radius:14px; background:var(--surface, #fff); border:1px solid var(--line, #D3DEE8); font-weight:700; font-size:.92rem}
.rxp-res h3{margin:4px 0 0; font:900 1.5rem/1.15 var(--display, Nunito), Nunito, sans-serif}
.rxp-res .score{font-weight:800; color:var(--muted, #5A6B7E); margin:4px 0 6px}
.rxp-stars{display:flex; justify-content:center; gap:8px; margin:6px 0}
.rxp-stars span{font-size:40px; line-height:1; filter:grayscale(1) opacity(.25); transform:scale(.6)}
.rxp-stars span.on{filter:none; animation:rxp-star .5s cubic-bezier(.2,1.6,.4,1) both}
@keyframes rxp-star{from{transform:scale(0) rotate(-90deg)} to{transform:scale(1)}}
.rxp-xpline{display:flex; align-items:center; justify-content:center; gap:8px; margin:10px 0 4px; font:900 1.6rem/1 Nunito, system-ui, sans-serif; color:var(--ink, #1B2A3A)}
.rxp-xpline .rxp-coin{width:34px; height:34px; font-size:16px}
.rxp-lv{display:flex; align-items:center; gap:8px; margin:6px auto 2px; max-width:320px; font-weight:800; font-size:.85rem; color:var(--muted, #5A6B7E)}
.rxp-lv .rxp-bar{flex:1; margin:0; height:10px; background:color-mix(in srgb, var(--ink, #000) 12%, transparent)}
.rxp-res .lines{margin:8px 0 0; font-size:.9rem; font-weight:700; color:var(--muted, #5A6B7E)}
.rxp-res .lines p{margin:3px 0}
.rxp-res .row{justify-content:center; margin-top:12px}
@keyframes rxp-hop{0%{transform:translateY(20px) scale(.8); opacity:0} 60%{transform:translateY(-8px) scale(1.05); opacity:1} 100%{transform:none}}
@media (prefers-reduced-motion: reduce){ .rxp-toast, .rxp-coin, #rxp-lvl .rays, #rxp-lvl .medal, .rxp-stars span.on, .rxp-res .dad{animation:none !important} .rxp-confetti{display:none} }
`;
  function addCSS() { if (document.getElementById("rxp-css")) return; const st = document.createElement("style"); st.id = "rxp-css"; st.textContent = CSS; document.head.append(st); }

  let tray = null;
  function toast(t) {
    if (!document.body) return;
    addCSS();
    tray ||= document.getElementById("rxp-toasts");
    if (!tray) { tray = document.createElement("div"); tray.id = "rxp-toasts"; tray.setAttribute("aria-live", "polite"); document.body.append(tray); }
    const L0 = levelOf(Math.max(0, S.xp - t.xp)), L1 = levelOf(S.xp);
    const el = document.createElement("div");
    el.className = "rxp-toast" + (t.kind === "quest" ? " quest" : "");
    const extra = t.streakUp > 1 ? ` · 🔥 ${t.streakUp}-day play streak` : "";
    el.innerHTML = `<span class="rxp-coin" aria-hidden="true">${esc(t.icon || (t.kind === "quest" ? "✔" : "★"))}</span>
      <span class="rxp-tx"><b>${esc(t.label)}</b><small>${esc((t.sub || `Level ${L1.lv} · ${titleOf(L1.lv)}`) + extra)}</small>
        <span class="rxp-bar" aria-hidden="true"><i style="width:${L1.lv > L0.lv ? 0 : L0.pct}%"></i></span></span>
      <span class="rxp-amt">+${t.xp}</span>`;
    el.setAttribute("role", "status");
    tray.append(el);
    while (tray.children.length > 3) tray.firstChild.remove();
    requestAnimationFrame(() => requestAnimationFrame(() => { const i = el.querySelector(".rxp-bar i"); if (i) i.style.width = L1.pct + "%"; }));
    sfx(t.kind === "quest" ? "badge" : "xp");
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 380); }, t.kind === "quest" ? 3600 : 2600);
  }

  function confettiHTML(n = 60) {
    const cols = ["#FFD666", "#FF6B9A", "#6EE7B7", "#60A5FA", "#C084FC", "#FF8A3D", "#FFFFFF"];
    let h = "";
    for (let i = 0; i < n; i++) h += `<i style="left:${(Math.random() * 100).toFixed(1)}%;background:${cols[i % cols.length]};animation-duration:${(2.2 + Math.random() * 2.2).toFixed(2)}s;animation-delay:${(Math.random() * .8).toFixed(2)}s;transform:rotate(${Math.round(Math.random() * 360)}deg)"></i>`;
    return `<div class="rxp-confetti" aria-hidden="true">${h}</div>`;
  }
  const lvQueue = [];
  function levelUp(from, to) {
    lvQueue.push(to);
    if (lvQueue.length === 1) setTimeout(showLevel, 700);   // let the toast land first
  }
  function showLevel() {
    const lv = lvQueue[0]; if (lv == null) return;
    addCSS();
    const card = CARDS.find((c) => c.lv === lv), title = TITLES.find(([n]) => n === lv);
    const el = document.createElement("div");
    el.id = "rxp-lvl"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", `Level ${lv}`);
    el.innerHTML = `<div class="rays"></div>${confettiHTML()}<div class="box">
      <div class="kick">Level up!</div>
      <div class="medal"><b>${lv}</b><small>LEVEL</small></div>
      <h2>${esc(titleOf(lv))}</h2>
      <p>${title ? "New title unlocked. Wear it with pride." : "Dad's impressed. Keep going!"}</p>
      ${card ? `<div class="unlock">🎴 New player card: <b>${esc(card.name)}</b></div>` : ""}
      <div><button type="button">Let's go!</button></div></div>`;
    const close = () => { el.remove(); lvQueue.shift(); if (lvQueue.length) setTimeout(showLevel, 250); };
    el.querySelector("button").addEventListener("click", close);
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    document.body.append(el);
    el.querySelector("button").focus();
    sfx("win", { stars: 3 }); buzz([20, 60, 20, 60, 40]);
    try { window.RDClips && window.RDClips.play("did"); } catch {}
  }

  /* The shared end-of-round reward card.
     opts: { title, score, total, stars (0-3), xp, won, dad (avatar id), say, lines: [..], buttons: html, share: false to hide the share button } */
  function results(box, o) {
    addCSS();
    const L1 = levelOf(S ? S.xp : load().xp), L0 = levelOf(Math.max(0, S.xp - (o.xp || 0)));
    const stars = o.stars != null ? o.stars : o.total ? (o.score >= o.total ? 3 : o.score >= Math.ceil(o.total * 0.75) ? 2 : o.score >= Math.ceil(o.total / 2) ? 1 : 0) : 0;
    const el = document.createElement("div");
    el.className = "rxp-res" + (o.won === false ? " lost" : "");
    const shareBtn = o.share !== false ? `<button class="btn" type="button" data-rxp="share">📤 Share</button>` : "";
    el.innerHTML = `${stars === 3 && !reduced() ? confettiHTML(36) : ""}
      ${o.dad ? `<div class="dad"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#av-${esc(o.dad)}"/></svg></div>` : ""}
      ${o.say ? `<p class="say">${esc(o.say)}</p>` : ""}
      <h3>${esc(o.title || "Round complete")}</h3>
      ${o.total ? `<p class="score">${o.score} of ${o.total} right</p>` : ""}
      <div class="rxp-stars" role="img" aria-label="${stars} of 3 stars">${[0, 1, 2].map((i) => `<span${i < stars ? ' class="on" style="animation-delay:' + (0.25 + i * 0.25) + 's"' : ""}>⭐</span>`).join("")}</div>
      <div class="rxp-xpline"><span class="rxp-coin" aria-hidden="true">★</span><span>+<span class="rxp-count">0</span> XP</span></div>
      <div class="rxp-lv"><span>Lv ${L1.lv}</span><span class="rxp-bar" aria-hidden="true"><i style="width:${L1.lv > L0.lv ? 0 : L0.pct}%"></i></span><span>${esc(titleOf(L1.lv))}</span></div>
      ${(o.lines || []).length ? `<div class="lines">${o.lines.map((l) => `<p>${l}</p>`).join("")}</div>` : ""}
      ${o.buttons || shareBtn ? `<div class="row">${o.buttons || ""}${shareBtn}</div>` : ""}`;
    box.append(el);
    const cnt = el.querySelector(".rxp-count"), target = o.xp || 0, t0 = performance.now(), dur = reduced() ? 1 : 900;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur); cnt.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    setTimeout(() => { const i = el.querySelector(".rxp-bar i"); if (i) i.style.width = L1.pct + "%"; }, 450);
    if (stars) for (let i = 0; i < stars; i++) setTimeout(() => sfx("correct", { streak: i + 1 }), 300 + i * 250);
    if (o.share !== false) {
      const btn = el.querySelector('[data-rxp="share"]');
      btn.addEventListener("click", () => { btn.disabled = true; shareResult(o, L1).finally(() => { btn.disabled = false; }); });
    }
    return el;
  }

  // One shareable picture for any game's result card: title, score, dad (if given), level, and
  // a caption with the already-tracked /go/share link, so sharing from any game adds to the
  // same "share" source count that Tile Talk's own win-share already feeds (see app/main.py TRACK_SOURCES).
  function flash(label, sub) {
    if (!document.body) return;
    addCSS();
    tray ||= document.getElementById("rxp-toasts");
    if (!tray) { tray = document.createElement("div"); tray.id = "rxp-toasts"; tray.setAttribute("aria-live", "polite"); document.body.append(tray); }
    const el = document.createElement("div");
    el.className = "rxp-toast"; el.setAttribute("role", "status");
    el.innerHTML = `<span class="rxp-coin" aria-hidden="true">📤</span><span class="rxp-tx"><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>`;
    tray.append(el);
    while (tray.children.length > 3) tray.firstChild.remove();
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 380); }, 3000);
  }
  function wrapLines(x, text, cx, y, maxW, lh, maxLines) {
    const words = String(text).split(/\s+/);
    let line = "", lines = [];
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (line && x.measureText(test).width > maxW) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…"; }
    lines.forEach((l, i) => x.fillText(l, cx, y + i * lh));
    return y + (lines.length - 1) * lh;
  }
  async function shareResult(o, L1) {
    L1 ||= levelOf(S ? S.xp : load().xp);
    try {
      const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
      const x = c.getContext("2d");
      const bg = x.createRadialGradient(W / 2, 480, 40, W / 2, 480, 950); bg.addColorStop(0, "#3A2F6B"); bg.addColorStop(1, "#0B0B14");
      x.fillStyle = bg; x.fillRect(0, 0, W, H);
      x.save(); x.translate(W / 2, 480); x.fillStyle = "rgba(245,197,24,.06)";
      for (let i = 0; i < 18; i++) { x.rotate(Math.PI * 2 / 18); x.beginPath(); x.moveTo(0, 0); x.lineTo(-70, -1100); x.lineTo(70, -1100); x.closePath(); x.fill(); }
      x.restore();
      try { await document.fonts.load("900 70px Nunito"); } catch {}
      const F = (w, px) => `${w} ${px}px Nunito, ui-rounded, system-ui, sans-serif`;
      x.textAlign = "center";
      x.fillStyle = "#F5C518"; x.font = F(900, 40); x.fillText("★  ROBODAD  ★", W / 2, 140);
      const AV = window.RoboAvatars;
      let topY = 420;
      if (AV && o.dad && AV.AVATARS[o.dad]) {
        const PAL = { ink: "#1B2A3A", metal: "#B9C7D4", jacket: "#3D7CB8", jacket2: "#1B2A3A", hair: "#3A2A1E", lens: "#1B2A3A" };
        const svg = AV.toneSvg(AV.AVATARS[o.dad].svg).replace(/var\(--([a-z0-9-]+)\)/g, (m, kk) => PAL[kk] || "#8896A5");
        const img = new Image();
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="380" height="380">${svg}</svg>`);
        await img.decode();
        x.fillStyle = "#FFF6D6"; x.beginPath(); x.arc(W / 2, topY, 210, 0, Math.PI * 2); x.fill();
        x.strokeStyle = "#F5C518"; x.lineWidth = 11; x.stroke();
        x.drawImage(img, W / 2 - 190, topY - 190, 380, 380);
      } else topY = 180;
      let y = topY + 290;
      x.fillStyle = "#FFF6D6"; x.font = F(900, 60);
      y = wrapLines(x, o.title || "Round complete", W / 2, y, 920, 70, 2) + 90;
      if (o.total) { x.font = F(800, 46); x.globalAlpha = .9; x.fillText(`${o.score} of ${o.total} right`, W / 2, y); x.globalAlpha = 1; y += 70; }
      x.fillStyle = "#F5C518"; x.font = F(900, 46);
      x.fillText(`+${o.xp || 0} XP · Lv ${L1.lv} ${titleOf(L1.lv)}`, W / 2, y); y += 80;
      if (o.say) { x.fillStyle = "#FFF6D6"; x.globalAlpha = .85; x.font = F(700, 36); y = wrapLines(x, `"${o.say}"`, W / 2, y, 880, 48, 3); x.globalAlpha = 1; }
      x.fillStyle = "#FFF6D6"; x.globalAlpha = .7; x.font = F(800, 30); x.fillText("RoboDad · robodad.app", W / 2, H - 60); x.globalAlpha = 1;
      const blob = await new Promise((res) => c.toBlob(res, "image/png"));
      const slug = (o.title || "robodad").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      const file = new File([blob], `robodad-${slug || "result"}.png`, { type: "image/png" });
      const text = `${o.title || "Playing RoboDad"} — ${o.total ? `${o.score}/${o.total}, ` : ""}Lv ${L1.lv} on RoboDad. Think you can beat it? https://robodad.app/go/share`;
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: o.title || "RoboDad", text });
      } else {
        const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = file.name;
        document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 5000);
        try { await navigator.clipboard.writeText(text); flash("Picture saved", "Caption copied — post it anywhere!"); }
        catch { flash("Picture saved", "Post it anywhere!"); }
      }
    } catch (e) { if (!e || e.name !== "AbortError") flash("Couldn't make the picture", "Try again."); }
  }

  window.RoboXP = {
    award, track, info, openChest, setCard, seenWelcome, results, shareResult, levelOf, titleOf,
    on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    // for the test script
    _questsFor: questsFor, _weeklyFor: weeklyFor, _need: need, _dayKey: dayKey, _weekKey: weekKey, DAILY, WEEKLY, CARDS, TITLES,
  };
})();
