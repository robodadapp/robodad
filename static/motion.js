/* RoboDad motion games: the text-heavy games, rebuilt so your hands are busy.
 *
 *   Sort It!        sentences fall; swipe each into the Simile, Metaphor or Analogy bin before it lands
 *   Analogy Lanes   drive into the lane that finishes the analogy
 *   Time Warp       steer the time pod through the portal with the right verb
 *   Tense Dash      fly the paper plane through the reply that means it
 *   Word Blaster    blast the word that matches the meaning (the Vocab Duel ladder)
 *   Maths Meteors   blast the right answer before it hits the ground
 *   Phrase Meteors  blast the French, Spanish, Hindi, Marathi or Bengali for the English
 *
 * Every question comes from the same hand-checked content as the text games (grammar.js, vocab.js,
 * maths.js, lessons.js), so the learning is identical: only the way you answer changes.
 * Three mechanics drive seven games: rain (sort into bins), lanes (steer) and blast (tap to shoot).
 * Get one wrong and the game stops to show the right answer and why, so a mistake still teaches.
 * /motion?g=sort|lanes|warp|dash|words|maths|phrase opens a game; /motion alone shows the menu.
 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const reduced = (() => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } })();
  const sfx = (n, o) => { try { window.RoboSfx && window.RoboSfx.play(n, o); } catch {} };
  const buzz = (p) => { try { if (navigator.vibrate && !reduced) navigator.vibrate(p); } catch {} };
  const FONT = '"Nunito", ui-rounded, system-ui, sans-serif';
  const STORE = "robodad.motion";
  const store = () => { try { return JSON.parse(localStorage.getItem(STORE) || "{}") || {}; } catch { return {}; } };
  const saveStore = (d) => { try { localStorage.setItem(STORE, JSON.stringify(d)); } catch {} };

  // ======================= content: decks built from the existing, hand-checked data =======================
  const KIND = { s: 0, m: 1, a: 2 };
  const BINS = [
    { name: "Simile", glyph: "≈", hint: "like / as", col: "#3E8ED0" },
    { name: "Metaphor", glyph: "=", hint: "says it IS", col: "#B8336A" },
    { name: "Analogy", glyph: "⚙", hint: "explains how", col: "#2E8B57" },
  ];
  // one question: { k: kicker, q: main line, c: context line, opts: [..], sub: [..] (small second line per option), ok: index, why, say: {text, lang} }
  const mk = (base, right, wrong, sub) => { const all = shuffle([right, ...wrong]); return Object.assign(base, { opts: all, ok: all.indexOf(right), sub: sub ? all.map(sub) : null }); };

  function deckSort() {
    const G = window.GRAMMAR; if (!G) return [];
    return shuffle(G.SPOT).map(([t, k, why]) => ({ k: "Sort the falling sentence", q: "Simile, metaphor or analogy?", read: t, opts: BINS.map((b) => b.name), ok: KIND[k], why, card: t }));
  }
  function deckLanes() {
    const G = window.GRAMMAR; if (!G) return [];
    return shuffle(G.FINISH).map(([t, ok, no, why]) => mk({ k: "Finish the analogy", q: t,
      why: `${cap(ok)}. The link: ${why.charAt(0).toLowerCase() + why.slice(1)}` }, ok, shuffle(no).slice(0, 2)));
  }
  function deckWarp() {
    const G = window.GRAMMAR; if (!G) return [];
    let out = [];
    for (let tries = 0; out.length < 14 && tries < 6; tries++) out = out.concat(G.questions("tm").filter((q) => !q.full));
    return shuffle(out).map((q) => mk({ k: q.label, q: `${q.cue} ${q.subj} ___ ${q.obj}.`, c: `From: "${q.base}"`, why: q.why, target: q.target },
      q.ok, shuffle(q.opts.filter((o) => o !== q.ok)).slice(0, 2)));
  }
  function deckDash() {
    const G = window.GRAMMAR; if (!G) return [];
    return shuffle(G.PAIRS).map((p) => mk({ k: p.sit, q: p.q, why: p.why }, p.s[p.ok], [p.s[1 - p.ok]]));
  }
  const TIERS = { easy: [1, 2], medium: [3], hard: [4, 5] };
  function deckWords(level) {
    const V = window.VOCAB; if (!V) return [];
    const tiers = V.DUEL.filter((d) => !d.secret && (TIERS[level] || TIERS.easy).includes(d.tier));
    const qs = [];
    tiers.forEach((d) => {
      d.m.forEach(([w, mean]) => {
        const others = shuffle(d.m.filter(([x]) => x !== w)).slice(0, 3).map(([x]) => x);
        qs.push(mk({ k: "Blast the word that means", q: mean, why: `${cap(w)}: ${mean}.` }, w, others));
      });
      d.u.forEach((u) => qs.push(mk({ k: `Level up the word "${u.plain}"`, q: u.ctx, why: u.why }, u.ok, u.no)));
    });
    return shuffle(qs);
  }
  function deckMaths(grade) {
    const M = window.MATHS; if (!M) return [];
    const qs = [];
    M.topics.filter((t) => grade === "all" || (grade === "910" ? t.grade >= 9 : t.grade === +grade)).forEach((t) =>
      t.quiz.forEach((x) => qs.push(mk({ k: t.title, q: x.q, why: x.why }, x.ok, x.no))));
    return shuffle(qs);
  }
  const LANGS = { fr: "French", es: "Spanish", hi: "Hindi", mr: "Marathi", bn: "Bengali" };
  function deckPhrase(lang) {
    const L = (window.LESSONS || {})[lang]; if (!L) return [];
    const roman = (p) => p.r || p.t, qs = [];
    L.lessons.forEach((les) => les.p.forEach((p) => {
      const pool = les.p.filter((x) => x !== p && roman(x) !== roman(p));
      const others = shuffle(pool).slice(0, 3);
      const right = roman(p), wrong = others.map(roman);
      const native = new Map([[right, p.r ? p.t : ""], ...others.map((x) => [roman(x), x.r ? x.t : ""])]);
      qs.push(mk({ k: `Say it in ${L.name}`, q: p.e, c: les.title, why: `${right}${p.r ? ` (${p.t})` : ""} means "${p.e}".`, say: { text: p.t, lang: L.voice } },
        right, wrong, p.r ? (o) => native.get(o) || "" : null));
    }));
    return shuffle(qs);
  }

  // ======================= the games =======================
  const GAMES = {
    sort: { art: "spot", music: "sort", mech: "rain", icon: "🗑️", title: "Sort It!", sub: "Simile, metaphor or analogy?", deck: deckSort, n: 12, xpGame: "grammar", ev: ["gram"], dad: "professor",
      how: "Sentences fall from the top. Swipe each one into the right bin before it lands. Or tap a bin, or press ← ↓ →.", classic: "/?go=grammar" },
    lanes: { art: "finish", music: "lanes", mech: "lanes", skin: "road", obst: true, banner: true, scenery: true, icon: "🛣️", title: "Analogy Lanes", sub: "Steer into the missing word", deck: deckLanes, n: 12, xpGame: "grammar", ev: ["gram"], dad: "professor",
      how: "Read the analogy, then steer into the lane with the missing word before the signs reach you. Swipe, tap a side, or use ← →.", classic: "/?go=grammar" },
    warp: { art: "tm", music: "warp", mech: "lanes", skin: "warp", icon: "⏳", title: "Time Warp", sub: "Fly through the right verb", deck: deckWarp, n: 12, xpGame: "grammar", ev: ["gram", "tm"], dad: "professor",
      how: "Dad sends a sentence through time. Fly the pod through the portal with the verb that fits the gap. Swipe, tap a side, or use ← →.", classic: "/?go=grammar" },
    dash: { art: "pairs", music: "warp", mech: "lanes", skin: "chat", icon: "💬", title: "Tense Dash", sub: "Fly through the reply that means it", deck: deckDash, n: 10, xpGame: "grammar", ev: ["gram"], dad: "professor",
      how: "Read the message and the question. Two replies fly at you: one tiny tense change, a totally different meaning. Fly through the right one.", classic: "/?go=grammar" },
    words: { art: "blastWords", music: "blast", mech: "blast", skin: "space", icon: "☄️", title: "Word Blaster", sub: "Blast the word that fits", deck: () => deckWords(opt.words), n: 12, xpGame: "vocab", ev: [], dad: "bookworm",
      how: "Word meteors are falling. Tap the one that matches before it hits the ground. Keys 1 to 4 work too.", classic: "/?go=vocab",
      pick: { key: "words", label: "Level", opts: [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]] } },
    maths: { art: "blastMaths", music: "blast", mech: "blast", skin: "maths", icon: "🔢", title: "Maths Meteors", sub: "Blast the right answer", deck: () => deckMaths(opt.maths), n: 12, xpGame: "maths", ev: [], dad: "labdad",
      how: "Work it out, then tap the meteor with the right answer before it lands. Keys 1 to 4 work too.",
      pick: { key: "maths", label: "Grade", opts: [["all", "All"], ["7", "Gr 7"], ["8", "Gr 8"], ["910", "Gr 9–10"]] } },
    phrase: { art: "blastPhrase", music: "blast", mech: "blast", skin: "phrase", icon: "🌍", title: "Phrase Meteors", sub: "Blast the right translation", deck: () => deckPhrase(opt.phrase), n: 12, xpGame: "lang", ev: [], dad: "modern",
      how: "Dad says it in English. Blast the meteor that says the same thing in your language. Get it right and you'll hear it out loud.",
      pick: { key: "phrase", label: "Language", opts: Object.entries(LANGS) } },
  };
  const ORDER = ["sort", "lanes", "warp", "dash", "words", "maths", "phrase"];
  const S0 = store();
  const opt = Object.assign({ words: "easy", maths: "all", phrase: "fr", slow: reduced, music: true }, S0.opt || {});

  // the Play hub's drawing for this game (static/play-hub.js), so the menu and the intro match the card you tapped
  const artFor = (g) => { const a = window.PlayHub?.ART?.[g.art]; return a ? a.replace("<svg ", '<svg preserveAspectRatio="xMidYMid slice" ') : ""; };

  // ======================= music: one loop per mechanic (radio.js "motion-*"), on by default, ♪ in the top bar =======================
  const RADIO = window.RoboRadio;
  let gestured = false;
  const JINGLE = { professor: "professor", bookworm: "modern", labdad: "lab", modern: "modern" };
  function musicSync() {
    if (!RADIO || !def) return;
    const on = opt.music && gestured && !document.hidden && (state === "play" || state === "why");
    if (!on) { if (RADIO.playing) RADIO.stop(); return; }
    RADIO.setVolume(0.22);
    RADIO.duck(state === "why");                 // quieter while you read why
    Promise.resolve(RADIO.play("motion-" + def.music)).catch(() => {});
  }
  function syncMusicBtn() {
    const b = $("musicBtn"); if (!b) return;
    b.hidden = !RADIO || !def;
    b.textContent = "♪";
    b.classList.toggle("off", !opt.music);
    b.setAttribute("aria-pressed", String(!!opt.music));
    b.setAttribute("aria-label", opt.music ? "Music on. Turn music off" : "Music off. Turn music on");
  }

  // ======================= stage, canvas and shared effects =======================
  const cv = $("cv"), stage = $("stage"), ov = $("ov");
  let ctx = cv.getContext("2d");
  let W = 360, H = 480, DPR = 1;
  function resize() {
    const r = stage.getBoundingClientRect();
    DPR = Math.min(2.5, window.devicePixelRatio || 1);
    W = Math.max(200, r.width); H = Math.max(240, r.height);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    fitCache.clear();
    if (mech && mech.resize) mech.resize();
  }
  const parts = [], floats = [];
  let shake = 0, flash = null, time = 0;
  function burst(x, y, col, n = 18, sp = 220) {
    if (reduced) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random() * 0.8); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.5, t: 0, col, r: 2 + Math.random() * 3 }); }
  }
  const floatText = (x, y, text, col) => floats.push({ x, y, text, col, t: 0 });
  function fx(dt) {
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 380 * dt; if (p.t > p.life) parts.splice(i, 1); }
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; f.y -= 40 * dt; if (f.t > 1) floats.splice(i, 1); }
    shake = Math.max(0, shake - dt * 30);
    if (flash) { flash.t += dt; if (flash.t > 0.35) flash = null; }
  }
  function drawFx() {
    for (const p of parts) { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const f of floats) { ctx.globalAlpha = 1 - f.t; ctx.font = `900 20px ${FONT}`; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y); }
    ctx.globalAlpha = 1;
    if (flash) { ctx.fillStyle = flash.col; ctx.globalAlpha = 0.28 * (1 - flash.t / 0.35); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }

  // ---------- text that fits a box (cached, since it's measured every frame otherwise) ----------
  const fitCache = new Map();
  function wrap(text, maxW) {
    // French puts a space before ! and ?: keep it glued so a lone "?" never wraps onto its own line
    const words = String(text).replace(/ ([!?:;»])/g, "\u00A0$1").replace(/(«) /g, "$1\u00A0").split(/ +/), lines = []; let cur = "";
    for (const w of words) { const t = cur ? cur + " " + w : w; if (!cur || ctx.measureText(t).width <= maxW) cur = t; else { lines.push(cur); cur = w; } }
    if (cur) lines.push(cur);
    return lines;
  }
  function fit(text, maxW, maxH, big, small, weight = 900) {
    const key = `${text}|${Math.round(maxW)}|${Math.round(maxH)}|${big}|${small}|${weight}`;
    if (fitCache.has(key)) return fitCache.get(key);
    let out = null;
    for (let s = big; s >= small; s--) {
      ctx.font = `${weight} ${s}px ${FONT}`;
      const L = wrap(text, maxW), lh = s * 1.18;
      if (L.length * lh <= maxH && L.every((l) => ctx.measureText(l).width <= maxW)) { out = { s, L, lh, w: Math.max(...L.map((l) => ctx.measureText(l).width)) }; break; }
    }
    if (!out) { ctx.font = `${weight} ${small}px ${FONT}`; const L = wrap(text, maxW); out = { s: small, L, lh: small * 1.18, w: Math.max(...L.map((l) => ctx.measureText(l).width)) }; }
    fitCache.set(key, out);
    return out;
  }
  function textBlock(f, x, y, col, weight = 900) {
    ctx.font = `${weight} ${f.s}px ${FONT}`; ctx.fillStyle = col; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const top = y - (f.L.length - 1) * f.lh / 2;
    f.L.forEach((l, i) => ctx.fillText(l, x, top + i * f.lh));
  }
  function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  const stars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7 }));
  // a static backdrop drawn once per size into an offscreen canvas, so the scenery costs one drawImage a frame
  function bake(draw) {
    const c = document.createElement("canvas"); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
    const g = c.getContext("2d"); if (!g) return null;
    const keep = ctx; g.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx = g; try { draw(); } finally { ctx = keep; }
    return c;
  }
  const seeded = (n) => () => ((n = (n * 16807) % 2147483647) / 2147483647);

  // ======================= the round: score, hearts, speed, the why-card =======================
  let def = null, key = "", mech = null, R = null, state = "menu";
  const pace = () => (opt.slow ? 1.45 : 1) * Math.pow(0.93, Math.min(R ? R.right : 0, 10));
  function hud() {
    const h = $("hearts"); h.innerHTML = [0, 1, 2].map((i) => `<i class="${i < R.hearts ? "on" : ""}">♥</i>`).join(""); h.setAttribute("aria-label", `${R.hearts} hearts left`);
    $("bar").style.width = `${100 * R.i / R.qs.length}%`;
    $("count").textContent = `${R.right}/${R.qs.length}`;
    $("streak").textContent = `🔥 ${R.streak}`;
    // the music follows the run: a streak brings in more layers, the last heart speeds it up
    if (RADIO) { RADIO.setEnergy(clamp(0.25 + R.streak * 0.12, 0, 1)); RADIO.setTempo(R.hearts === 1 ? 1.08 : 1); }
  }
  function showPrompt(q) {
    $("pk").textContent = q.k || "";
    $("pq").innerHTML = esc(q.q).replace(/_{3,}|(?<= )\?$/, (m) => `<em>${m === "?" ? "?" : "____"}</em>`);
    $("pc").textContent = q.c || "";
    $("prompt").classList.remove("flash-ok", "flash-bad");
    const opts = q.opts.map((o, i) => `${mech.label ? mech.label(i) : i + 1}: ${o}`).join(". ");
    $("live").textContent = `${q.k ? q.k + ". " : ""}${q.q}. ${q.read ? q.read : "Options: " + opts}`;
  }
  function start() {
    const qs = def.deck().slice(0, def.n);
    if (!qs.length) { ov.hidden = false; ov.innerHTML = `<div class="card"><h2>Still loading</h2><p class="how">Give it a second and try again.</p><button class="go" type="button" data-a="start">Try again</button></div>`; return; }
    R = { qs, i: 0, right: 0, hearts: 3, streak: 0, top: 0, xp: 0, coins: 0, shield: false };
    window.RoboSfx?.resetRun?.();
    parts.length = 0; floats.length = 0;
    ov.hidden = true; ov.classList.remove("full"); state = "play";
    mech = MECH[def.mech](def);
    mech.resize?.();
    hud(); next(true);
    gestured = true; musicSync();
    try { cv.focus({ preventScroll: true }); } catch {}
  }
  function next(first) {
    if (R.i >= R.qs.length || R.hearts <= 0) return finish();
    const q = R.qs[R.i];
    showPrompt(q);
    mech.load(q, first);
  }
  // the mechanic calls this once per question: right or wrong, which option was picked (-1: too slow)
  function resolve(right, picked) {
    const q = R.qs[R.i];
    R.i++;
    window.RoboSfx?.answer?.(right);
    $("prompt").classList.add(right ? "flash-ok" : "flash-bad");
    if (right) {
      R.right++; R.streak++; R.top = Math.max(R.top, R.streak);
      const pts = 10 + Math.min(R.streak - 1, 5) * 2; R.xp += pts;
      if (R.streak === 5) { try { window.RoboXP?.track("streak5"); } catch {} }
      if (q.say) speak(q.say);
      hud();
      setTimeout(() => { if (state === "play") next(); }, 420);
    } else {
      R.streak = 0; if (R.shield) { R.shield = false; floatText(W / 2, H * 0.5, "Shield saved a heart!", "#8FD3FF"); } else R.hearts--; shake = 12; flash = { col: "#FF5A6E", t: 0 }; buzz([30, 40, 30]);
      hud();
      whyCard(q, picked);
      musicSync();
    }
  }
  function whyCard(q, picked) {
    state = "why";
    const verdict = picked < 0 ? pick(["Too slow!", "It landed!", "Missed it!"]) : pick(["Not quite.", "Close, but no taco.", "Plot twist: not that one.", "Nope. Here's the trick."]);
    const last = R.hearts <= 0 || R.i >= R.qs.length;
    ov.hidden = false;
    ov.innerHTML = `<div class="card why" role="alertdialog" aria-labelledby="whyV" aria-describedby="whyE">
      <p class="verdict" id="whyV">${verdict}${R.hearts <= 0 ? " Out of hearts." : ""}</p>
      ${q.card ? `<p class="ex">“${esc(q.card)}”</p>` : ""}
      ${picked >= 0 ? `<p class="how">You picked: <s>${esc(q.opts[picked])}</s></p>` : ""}
      <span class="right">${esc(q.opts[q.ok])}</span>
      <p class="ex" id="whyE">${esc(q.why)}</p>
      <button class="go" type="button" data-a="cont">${last ? "See results" : "Keep going"}</button></div>`;
    $("live").textContent = `${verdict} The answer is ${q.opts[q.ok]}. ${q.why}`;
    setTimeout(() => ov.querySelector("[data-a=cont]")?.focus(), 30);
  }
  function cont() {
    if (state !== "why") return;
    ov.hidden = true; state = "play";
    mech.clear?.();
    musicSync();
    next();
  }
  function finish() {
    state = "over";
    const total = R.qs.length, perfect = R.right === total, d = store();
    d.best ||= {}; const prev = d.best[key] || 0, firstBest = R.right > prev;
    d.best[key] = Math.max(prev, R.right); d.plays = (d.plays || 0) + 1; saveStore(d);
    const bonus = 10 + (perfect ? 20 : 0);
    const ev = def.ev.slice(); if (def.xpGame === "grammar" && R.right >= 6) ev.push("gram_good");
    let rx = null;
    try { rx = window.RoboXP?.award(def.xpGame, R.xp + bonus, { quiet: true, finished: true, events: ev }); } catch {}
    musicSync(); RADIO?.setTempo?.(1); RADIO?.setEnergy?.(0.3);
    if (RADIO && opt.music && gestured && R.hearts > 0 && RADIO.jingle) RADIO.jingle(perfect ? "boss" : JINGLE[def.dad] || "modern", 0.5).catch?.(() => {});
    else sfx(R.hearts > 0 ? "roundDone" : "lose");
    const say = perfect ? "Perfect run! Not one wrong. Dad's speechless." : R.hearts <= 0 ? "Out of hearts, but you learned three things. Run it back?" : R.right >= total * 0.75 ? "Strong run. Your hands and your brain were both busy." : "Not bad. One more run and it'll click.";
    ov.hidden = false; ov.classList.add("full"); ov.innerHTML = `<div class="res" id="resBox"></div>`;
    const buttons = `<button class="primary go" type="button" data-a="start">Play again</button><a class="ghost" href="/motion">More motion games</a>`;
    const lines = [`Best streak ${R.top}`, firstBest ? `🏅 New personal best: ${R.right}/${total}` : `Your best here: ${d.best[key]}/${total}`, `+${bonus} XP run bonus${perfect ? " (perfect!)" : ""}`];
    if (window.RoboXP && rx) {
      window.RoboXP.results($("resBox"), { title: perfect ? "Perfect run!" : R.hearts <= 0 ? "Out of hearts" : "Run complete!", score: R.right, total, xp: R.xp + bonus, won: R.hearts > 0, dad: def.dad, say, lines, buttons });
    } else {
      $("resBox").innerHTML = `<div class="card"><h2>${R.right}/${total}</h2><p class="how">${esc(say)}</p>${lines.map((l) => `<p>${l}</p>`).join("")}${buttons}</div>`;
    }
    $("live").textContent = `Run over. ${R.right} of ${total} right.`;
    setTimeout(() => ov.querySelector("[data-a=start]")?.focus(), 60);
  }
  function speak(s) {
    try {
      if (!window.speechSynthesis || window.RoboSfx?.muted) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(s.text); u.lang = s.lang; u.rate = 0.9;
      const v = speechSynthesis.getVoices().find((x) => x.lang === s.lang) || speechSynthesis.getVoices().find((x) => x.lang.startsWith(s.lang.split("-")[0]));
      if (v) u.voice = v;
      if (RADIO?.playing) { RADIO.duck(true); u.onend = u.onerror = () => { if (state === "play") RADIO.duck(false); }; }
      speechSynthesis.speak(u);
    } catch {}
  }

  // ======================= mechanic 1: rain (Sort It!) =======================
  function Rain() {
    let card = null, binY = 0, binH = 0, bw = 0, gap = 8, drag = null, hintT = 0, binFlash = [0, 0, 0], binCol = ["", "", ""], room = null, belt = 0;
    const cardW = () => Math.min(W - 28, 380);
    const beltW = () => Math.min(W - 44, cardW() + 18), chuteH = 30;
    // the sorting room: riveted wall panels, pipes and a gauge, the chute the sentences drop from, the belt's rails, hazard tape over the bins
    function drawRoom() {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#343A4F"); g.addColorStop(0.6, "#262A3A"); g.addColorStop(1, "#1A1D29");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const pw = 72;
      for (let x = pw; x < W; x += pw) { ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fillRect(x - 1, 0, 2, binY); ctx.fillStyle = "rgba(255,255,255,.04)"; ctx.fillRect(x + 1, 0, 1, binY); }
      [H * 0.34, H * 0.62].forEach((y) => { if (y > binY - 10) return; ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, y, W, 2); ctx.fillStyle = "rgba(255,255,255,.05)"; ctx.fillRect(0, y + 2, W, 1);
        for (let x = 10; x < W; x += pw / 2) { ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.beginPath(); ctx.arc(x, y - 6, 1.8, 0, 7); ctx.arc(x, y + 9, 1.8, 0, 7); ctx.fill(); } });
      // pipes down both walls, with joints, and a gauge on the left
      [12, W - 12].forEach((x, side) => {
        const pg = ctx.createLinearGradient(x - 6, 0, x + 6, 0); pg.addColorStop(0, "#5B6178"); pg.addColorStop(0.45, "#9AA1B8"); pg.addColorStop(1, "#40455A");
        ctx.fillStyle = pg; ctx.fillRect(x - 6, 0, 12, binY - 4);
        for (let y = 40 + side * 30; y < binY - 20; y += 110) { ctx.fillStyle = "#2B2F3F"; ctx.fillRect(x - 8, y, 16, 8); ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(x - 8, y, 16, 2); }
      });
      const gx = 30, gy2 = H * 0.46;
      if (W > 300 && gy2 < binY - 40) {
        ctx.fillStyle = "#9AA1B8"; ctx.fillRect(12, gy2 - 2, 10, 4);
        ctx.fillStyle = "#1B1E2B"; ctx.strokeStyle = "#9AA1B8"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(gx + 6, gy2, 11, 0, 7); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#FF5A6E"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(gx + 6, gy2); ctx.lineTo(gx + 12, gy2 - 6); ctx.stroke();
      }
      // conveyor bed and rails
      const bwid = beltW(), bx = (W - bwid) / 2;
      ctx.fillStyle = "#14161E"; ctx.fillRect(bx, chuteH - 4, bwid, binY - chuteH);
      [bx - 7, bx + bwid].forEach((x) => { const rg = ctx.createLinearGradient(x, 0, x + 7, 0); rg.addColorStop(0, "#6B7290"); rg.addColorStop(0.5, "#B7BDD2"); rg.addColorStop(1, "#4A5068");
        ctx.fillStyle = rg; ctx.fillRect(x, chuteH - 6, 7, binY - chuteH - 2); });
      for (let y = chuteH + 30; y < binY - 20; y += 90) [bx - 12, bx + bwid + 5].forEach((x) => { ctx.fillStyle = "#2B2F3F"; ctx.fillRect(x, y, 7, 26); });
      // the chute at the top
      ctx.fillStyle = "#4A5068"; ctx.beginPath(); ctx.moveTo(bx - 18, 0); ctx.lineTo(bx + bwid + 18, 0); ctx.lineTo(bx + bwid + 4, chuteH); ctx.lineTo(bx - 4, chuteH); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#0C0D13"; ctx.fillRect(bx + 4, chuteH - 8, bwid - 8, 6);
      hazard(bx - 4, chuteH - 4, bwid + 8, 6);
      ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.font = `900 10px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("SORTING DEPT.", W / 2, chuteH * 0.42);
      // hazard tape over the bins
      hazard(0, binY - 7, W, 6);
    }
    function hazard(x, y, w, h) {
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      ctx.fillStyle = "#F2C230"; ctx.fillRect(x, y, w, h); ctx.fillStyle = "#1B1B1B";
      for (let k = x - h * 2; k < x + w + h; k += h * 2.4) { ctx.beginPath(); ctx.moveTo(k, y + h); ctx.lineTo(k + h, y); ctx.lineTo(k + h * 2.2, y); ctx.lineTo(k + h * 1.2, y + h); ctx.fill(); }
      ctx.restore();
    }
    const binX = (i) => gap + i * (bw + gap);
    return {
      label: (i) => ["Left", "Middle", "Right"][i],
      resize() { binH = clamp(H * 0.2, 74, 112); binY = H - binH - 8; bw = (W - gap * 4) / 3; room = bake(drawRoom); },
      load(q, first) {
        const f = fit(q.card, cardW() - 28, H * 0.3, 19, 13, 800);
        const h = f.L.length * f.lh + 26;
        card = { q, f, x: W / 2, y: -h / 2 - 4, h, w: cardW(), vy: (binY + h) / (10.5 * pace()), st: "fall", tx: 0, ty: 0, k: 0, rot: 0, dx: 0 };
        if (first) hintT = 4;
      },
      clear() { card = null; },
      choose(i) {
        if (!card || card.st !== "fall" || state !== "play") return;
        card.st = "fly"; card.pick = i; card.fx = card.x + card.dx; card.fy = card.y; card.tx = binX(i) + bw / 2; card.ty = binY + binH * 0.35; card.k = 0;
        sfx("tilePick"); hintT = 0;
      },
      key(e) {
        const m = { ArrowLeft: 0, "1": 0, ArrowDown: 1, "2": 1, ArrowRight: 2, "3": 2 }[e.key];
        if (m != null) { e.preventDefault(); this.choose(m); }
      },
      down(x, y) {
        for (let i = 0; i < 3; i++) if (y > binY && x > binX(i) && x < binX(i) + bw) return this.choose(i);
        drag = { x, y, t: time };
      },
      move(x) { if (drag && card && card.st === "fall") card.dx = clamp(x - drag.x, -W / 2, W / 2); },
      up(x, y) {
        if (!drag || !card) { drag = null; return; }
        const dx = x - drag.x, dy = y - drag.y; drag = null;
        if (Math.abs(dx) < 28 && dy < 28) { card.dx = 0; return; }
        if (dy > Math.abs(dx) * 1.1) return this.choose(1);
        const cx = card.x + dx;
        this.choose(cx < W / 3 ? 0 : cx > W * 2 / 3 ? 2 : dx < 0 ? 0 : 2);
      },
      update(dt) {
        hintT = Math.max(0, hintT - dt);
        binFlash = binFlash.map((v) => Math.max(0, v - dt));
        if (!card) return;
        if (card.st === "fall") {
          card.y += card.vy * dt;
          if (!drag) card.dx *= Math.pow(0.0005, dt);
          card.rot = card.dx / 600;
          if (card.y + card.h / 2 >= binY) { card.st = "done"; burst(card.x, binY, "#FFF8E1", 22); sfx("safeNo"); resolve(false, -1); }
        } else if (card.st === "fly") {
          card.k = Math.min(1, card.k + dt / 0.22);
          if (card.k >= 1) {
            card.st = "done"; const right = card.pick === card.q.ok;
            binFlash[card.pick] = 0.6; binCol[card.pick] = right ? "#5EEA9A" : "#FF5A6E";
            if (right) { binFlash[card.q.ok] = 0.6; burst(card.tx, card.ty, BINS[card.pick].col, 26); burst(card.tx, card.ty, "#FFE066", 10); floatText(card.tx, card.ty - 30, `+${10 + Math.min(R.streak, 5) * 2}`, "#5EEA9A"); sfx("tilePlace"); }
            else { binFlash[card.q.ok] = 1.6; binCol[card.q.ok] = "#5EEA9A"; }
            resolve(right, card.pick);
            card = null;
          }
        }
      },
      draw() {
        // the conveyor room (baked), then the belt's slats moving with the falling sentence, and two warning lamps
        if (room) ctx.drawImage(room, 0, 0, W, H); else { ctx.fillStyle = "#262A3A"; ctx.fillRect(0, 0, W, H); }
        const bwid = beltW(), bx = (W - bwid) / 2, sp = card && card.st === "fall" ? card.vy : 26;
        if (state === "play") belt = (belt + sp * (1 / 60)) % 24;
        ctx.save(); ctx.beginPath(); ctx.rect(bx, chuteH, bwid, binY - chuteH - 7); ctx.clip();
        for (let y = chuteH - 24 + belt; y < binY; y += 24) { ctx.fillStyle = "rgba(255,255,255,.05)"; ctx.fillRect(bx, y, bwid, 3); ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(bx, y + 3, bwid, 2); }
        ctx.restore();
        const danger0 = card && card.st === "fall" ? clamp((card.y + card.h / 2 - binY * 0.55) / (binY * 0.45), 0, 1) : 0;
        [W * 0.12, W * 0.88].forEach((x, i) => {
          const on = danger0 > 0.3 ? Math.sin(time * 14 + i * 3) > 0 : Math.sin(time * 2 + i * 3) > 0.6;
          ctx.fillStyle = "#2B2F3F"; ctx.fillRect(x - 7, 6, 14, 6);
          ctx.fillStyle = on ? (danger0 > 0.3 ? "#FF5A6E" : "#FFB547") : "#5A4030"; ctx.beginPath(); ctx.arc(x, 16, 6, Math.PI, 0); ctx.fill();
          if (on) { ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(x, 14, 16, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
        });
        // bins
        for (let i = 0; i < 3; i++) {
          const b = BINS[i], x = binX(i);
          ctx.fillStyle = b.col; ctx.beginPath(); ctx.moveTo(x, binY + 10); ctx.lineTo(x + bw, binY + 10); ctx.lineTo(x + bw - 8, binY + binH); ctx.lineTo(x + 8, binY + binH); ctx.closePath(); ctx.fill();
          rrect(x - 3, binY, bw + 6, 14, 6); ctx.fill();
          if (binFlash[i] > 0) { ctx.save(); ctx.globalAlpha = Math.min(1, binFlash[i] * 2); ctx.strokeStyle = binCol[i]; ctx.lineWidth = 5; rrect(x - 3, binY - 2, bw + 6, binH + 2, 10); ctx.stroke(); ctx.restore(); }
          ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#fff";
          ctx.font = `900 ${Math.round(binH * 0.26)}px ${FONT}`; ctx.fillText(b.glyph, x + bw / 2, binY + binH * 0.36);
          ctx.font = `900 ${clamp(bw / 7, 12, 16)}px ${FONT}`; ctx.fillText(b.name, x + bw / 2, binY + binH * 0.64);
          ctx.globalAlpha = 0.8; ctx.font = `800 ${clamp(bw / 10, 10, 12)}px ${FONT}`; ctx.fillText(b.hint, x + bw / 2, binY + binH * 0.84); ctx.globalAlpha = 1;
        }
        if (!card) return;
        let x = card.x + card.dx, y = card.y, sc = 1, rot = card.rot;
        if (card.st === "fly") { const k = 1 - Math.pow(1 - card.k, 3); x = lerp(card.fx, card.tx, k); y = lerp(card.fy, card.ty, k); sc = 1 - 0.7 * k; rot = (card.tx - card.fx) / 800 * (1 - k); }
        // danger glow as it nears the bins
        const danger = clamp((y + card.h / 2 - binY * 0.55) / (binY * 0.45), 0, 1);
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
        ctx.shadowColor = danger > 0.3 ? `rgba(255,90,110,${danger})` : "rgba(0,0,0,.35)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
        ctx.fillStyle = "#FFF8E1"; rrect(-card.w / 2, -card.h / 2, card.w, card.h, 12); ctx.fill();
        ctx.shadowColor = "transparent"; ctx.strokeStyle = "#F2B533"; ctx.lineWidth = 3; ctx.stroke();
        textBlock(card.f, 0, 0, "#2A1E00", 800);
        ctx.restore();
        if (hintT > 0 && card.st === "fall") {
          ctx.globalAlpha = Math.min(1, hintT); ctx.fillStyle = "#fff"; ctx.font = `900 26px ${FONT}`; ctx.textAlign = "center";
          const hy = y + card.h / 2 + 30 + Math.sin(time * 6) * 4;
          ctx.fillText("←", x - 60, hy); ctx.fillText("↓", x, hy); ctx.fillText("→", x + 60, hy);
          ctx.font = `800 13px ${FONT}`; ctx.fillText("swipe it into a bin", x, hy + 24); ctx.globalAlpha = 1;
        }
      },
    };
  }

  // ======================= mechanic 2: lanes (Analogy Lanes, Time Warp, Tense Dash) =======================
  const SKINS = {
    road: { sky: ["#FF8A3D", "#C2185B", "#2B1055"], ground: "#14532D", road: "#2A2D3A", line: "#FFE9C7", sign: "#1D4ED8", signEdge: "#fff", signInk: "#fff", player: "car" },
    warp: { sky: ["#0E1124", "#1A1240", "#0E1124"], ground: "#0E1124", road: "rgba(79,216,255,.08)", line: "#4FD8FF", sign: "rgba(20,14,48,.85)", signEdge: "#B48CFF", signInk: "#E9E1FF", player: "pod" },
    chat: { sky: ["#1C2438", "#141B2D", "#0D1220"], ground: "#0D1220", road: "rgba(62,142,208,.10)", line: "#3E8ED0", sign: "#3E8ED0", signEdge: "#CFE4F7", signInk: "#fff", player: "plane" },
  };
  function Lanes(d) {
    const sk = SKINS[d.skin] || SKINS.road;
    let items = [], n = d.skin === "chat" ? 2 : 3, lane = 1, px = 0, hz = 0, py = 0, gate = null, wait = 0, scroll = 0, tilt = 0, boost = 0, crash = 0, drag = null;
    const roadW = (y) => lerp(W * (d.banner ? 0.6 : 0.44), W * 0.98, (y - hz) / (py + 60 - hz));
    const laneX = (i, y) => W / 2 + (i + 0.5 - n / 2) * roadW(y) / n;
    const depthY = (p) => hz + (py - hz) * (0.25 * p + 0.75 * p * p);
    // ---- scenery (Analogy Lanes): the sky goes from sunset to night as the run goes on, with hills that slide as you steer ----
    const progNow = () => (d.scenery && R ? clamp(R.right / R.qs.length, 0, 1) : 0);
    const mixHex = (a, b, t) => { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16); const ch = (sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };
    const skyNow = () => { const t = progNow(); return [mixHex(sk.sky[0], "#0B1030", t), mixHex(sk.sky[1], "#241160", t), mixHex(sk.sky[2], "#4A2078", t)]; };
    const ridge = (base, amp, f1, f2, ph, shift, col) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, hz);
      for (let x = 0; x <= W + 6; x += 6) { const u = x - shift; ctx.lineTo(x, hz - base - amp * (0.55 + 0.45 * Math.sin(u * f1 + ph)) - amp * 0.35 * Math.sin(u * f2 + ph * 2)); }
      ctx.lineTo(W, hz); ctx.closePath(); ctx.fill();
    };
    const drawBackdrop = () => {
      const t = progNow(), off = px - W / 2;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, hz); ctx.clip();
      if (t > 0.3) {   // stars come out
        ctx.fillStyle = "#fff";
        for (const s of stars) { ctx.globalAlpha = Math.min(1, (t - 0.3) * 1.2) * (0.5 + 0.5 * Math.sin(time * 2 + s.x * 40)); ctx.fillRect(s.x * W, s.y * (hz - 14), 1.5, 1.5); }
        ctx.globalAlpha = 1;
      }
      const r = H * 0.05, sy = hz - 2 + t * r * 1.5;
      ctx.globalAlpha = 0.9 * (1 - t * 0.5); ctx.fillStyle = "#FFE27A"; ctx.beginPath(); ctx.arc(W * 0.78 - off * 0.02, sy, r, 0, 7); ctx.fill();
      if (t > 0.45) { ctx.globalAlpha = Math.min(1, (t - 0.45) * 1.6); ctx.fillStyle = "#F3F0FF"; ctx.beginPath(); ctx.arc(W * 0.2 - off * 0.02, hz * 0.5, r * 0.7, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 4; i++) {   // clouds drift
        const cx = ((i * 0.31 + time * 0.004 * (1 + i * 0.4)) % 1.3 - 0.15) * W - off * 0.03, cy = hz * (0.25 + 0.18 * ((i * 37) % 3));
        ctx.globalAlpha = 0.28 * (1 - t); ctx.fillStyle = "#FFD9C2";
        ctx.beginPath(); ctx.ellipse(cx, cy, 34, 9, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 22, cy + 3, 24, 7, 0, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ridge(6, 26, 0.012, 0.031, 1.3, -off * 0.05, mixHex("#5A2B7E", "#17113A", t));
      ridge(0, 18, 0.02, 0.047, 0.4, -off * 0.1, mixHex("#2F1B63", "#0D0A2A", t));
      ctx.restore();
    };
    return {
      label: (i) => (n === 2 ? ["Left", "Right"] : ["Left", "Middle", "Right"])[i],
      resize() { hz = H * (d.banner ? 0.22 : 0.12); py = H * 0.84; px = laneX(lane, py); },
      load(q, first) {
        n = q.opts.length; if (first) { lane = n === 2 ? 0 : 1; px = laneX(lane, py); }
        lane = Math.min(lane, n - 1);
        gate = { q, p: 0, dur: (n === 2 ? 8.5 : 7) * pace(), hit: -1, delay: 0 };
        items = [];
        if (d.obst && n === 3) {
          // cones in a lane each, with a coin in the gap after each one. One lane is blocked per row, rows are at least 0.9s apart,
          // and the road is clear before the signs arrive, so every run is solvable.
          const K = clamp(2 + Math.floor(R.right / 3), 2, 5), gap = Math.max(0.9, 0.2 * gate.dur);
          let prev = -1, t = 0.4;
          for (let i = 0; i < K; i++) {
            let ln = Math.floor(Math.random() * 3);
            if (ln === prev && Math.random() < 0.6) ln = (ln + 1 + Math.floor(Math.random() * 2)) % 3;
            items.push({ kind: "cone", lane: ln, t0: t, p: -1, done: false });
            items.push({ kind: "coin", lane: (ln + 1 + Math.floor(Math.random() * 2)) % 3, t0: t + gap / 2, p: -1, done: false });
            prev = ln; t += gap;
          }
          gate.delay = (t - gap) + Math.max(1, 0.18 * gate.dur);
        }
        wait = first ? 1.1 : 0.55;
        pad(n === 2 ? ["◀ Left", "Right ▶"] : ["◀", "▶"], (i) => this.steer(i === 0 ? -1 : 1));
      },
      clear() { gate = null; items = []; },
      collect(it) {
        const x = laneX(it.lane, py);
        if (it.kind === "coin") {
          it.p = 9; sfx("xp"); burst(x, py - 20, "#FFD84D", 10, 160);
          if (R.coins < 8) R.coins++;
          if (R.coins >= 8 && !R.shield) { R.coins = 0; R.shield = true; floatText(x, py - 80, "Shield!", "#8FD3FF"); sfx("streak"); }
        } else if (R.shield) {
          R.shield = false; burst(x, py - 20, "#8FD3FF", 22, 240); floatText(x, py - 70, "Shield used", "#8FD3FF"); sfx("pass");
        } else {
          R.streak = 0; hud(); crash = 0.5; shake = 8; burst(x, py - 20, "#FF9F43", 20, 240); floatText(x, py - 70, "Bump!", "#FF9F43"); sfx("invalid"); buzz(25);
        }
      },
      steer(dir) {
        if (state !== "play") return;
        const nl = clamp(lane + dir, 0, n - 1); if (nl === lane) return;
        lane = nl; tilt = dir; sfx("slide");
      },
      key(e) {
        if (["ArrowLeft", "a", "A"].includes(e.key)) { e.preventDefault(); this.steer(-1); }
        else if (["ArrowRight", "d", "D"].includes(e.key)) { e.preventDefault(); this.steer(1); }
        else if (/^[1-4]$/.test(e.key) && +e.key <= n) { e.preventDefault(); const t = +e.key - 1; if (t !== lane) { tilt = t > lane ? 1 : -1; lane = t; sfx("slide"); } }
      },
      down(x, y) { drag = { x, y }; },
      move() {},
      up(x) {
        if (!drag) return; const dx = x - drag.x; drag = null;
        if (Math.abs(dx) > 26) return this.steer(dx < 0 ? -1 : 1);
        this.steer(x < W / 2 ? -1 : 1);
      },
      update(dt) {
        const sp = gate ? 1 / gate.dur : 0.12;
        scroll += dt * (0.8 + sp * 6) * (1 + boost * 2);
        boost = Math.max(0, boost - dt); crash = Math.max(0, crash - dt); tilt *= Math.pow(0.002, dt);
        px = lerp(px, laneX(lane, py), 1 - Math.pow(0.0001, dt));
        if (!gate) return;
        if (wait > 0) { wait -= dt; return; }
        if (gate.hit >= 0) return;
        for (const it of items) {
          if (it.t0 > 0) { it.t0 -= dt; if (it.t0 <= 0) it.p = 0; continue; }
          it.p += dt / gate.dur;
          if (!it.done && it.p >= 0.94) {
            it.done = true;
            if (Math.abs(px - laneX(it.lane, py)) < roadW(py) / n * 0.4) this.collect(it);
          }
        }
        items = items.filter((it) => it.p < 1.15);
        if (gate.delay > 0) { gate.delay -= dt; return; }
        gate.p = Math.min(1, gate.p + dt / gate.dur);
        if (gate.p >= 1) {
          gate.hit = lane; const right = lane === gate.q.ok;
          if (right) { boost = 0.6; burst(laneX(lane, py), py - 30, "#5EEA9A", 28, 260); floatText(laneX(lane, py), py - 70, `+${10 + Math.min(R.streak, 5) * 2}`, "#5EEA9A"); sfx("boatGo"); }
          else { crash = 0.8; burst(laneX(lane, py), py - 20, "#FF5A6E", 30, 300); sfx("safeNo"); }
          const g = gate;
          if (right) setTimeout(() => { if (gate === g) gate = null; }, 380);
          resolve(right, lane);
        }
      },
      draw() {
        // sky and ground
        const g = ctx.createLinearGradient(0, 0, 0, hz + 30); (d.scenery ? skyNow() : sk.sky).forEach((c, i) => g.addColorStop(i / (sk.sky.length - 1), c));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = d.scenery ? mixHex(sk.ground, "#07160E", progNow()) : sk.ground; ctx.fillRect(0, hz, W, H - hz);
        if (d.scenery) drawBackdrop();
        if (d.skin === "road" && !d.scenery) { ctx.fillStyle = "#FFE27A"; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(W * 0.78, hz - 2, H * 0.05, Math.PI, 0); ctx.fill(); ctx.globalAlpha = 1; }
        if (d.skin !== "road") {   // stars streaming out of the vanishing point
          ctx.fillStyle = "#fff";
          for (const s of stars) {
            const k = (s.z + scroll * 0.25 * s.z) % 1, ang = s.x * Math.PI * 2;
            const x = W / 2 + Math.cos(ang) * k * k * W * 0.9, y = hz + Math.sin(ang) * k * k * H * 0.9;
            ctx.globalAlpha = k * 0.8; ctx.fillRect(x, y, 1 + k * 2, 1 + k * 2);
          }
          ctx.globalAlpha = 1;
        }
        // road with lane lines
        const bot = H + 40, tl = W / 2 - roadW(hz) / 2, tr = W / 2 + roadW(hz) / 2, bl = W / 2 - roadW(bot) / 2, br = W / 2 + roadW(bot) / 2;
        ctx.fillStyle = sk.road; ctx.beginPath(); ctx.moveTo(tl, hz); ctx.lineTo(tr, hz); ctx.lineTo(br, bot); ctx.lineTo(bl, bot); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = sk.line; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tl, hz); ctx.lineTo(bl, bot); ctx.moveTo(tr, hz); ctx.lineTo(br, bot); ctx.stroke();
        for (let i = 1; i < n; i++) {
          for (let k = 0; k < 14; k++) {
            const p0 = ((k + (scroll % 1)) / 14), p1 = p0 + 0.03;
            if (p1 > 1.1) continue;
            const y0 = depthY(p0) , y1 = depthY(Math.min(p1, 1.15));
            const x0 = W / 2 + (i - n / 2) * roadW(y0) / n, x1 = W / 2 + (i - n / 2) * roadW(y1) / n;
            ctx.globalAlpha = 0.3 + 0.7 * p0; ctx.lineWidth = 1 + 3 * p0; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
        if (d.scenery) {   // a soft glow on the lane you are in
          const ya = py - 110, yb = py + 54, wl = (y) => W / 2 + (lane - n / 2) * roadW(y) / n;
          ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.beginPath(); ctx.moveTo(wl(ya), ya); ctx.lineTo(wl(ya) + roadW(ya) / n, ya); ctx.lineTo(wl(yb) + roadW(yb) / n, yb); ctx.lineTo(wl(yb), yb); ctx.closePath(); ctx.fill();
        }
        // roadside posts on the road skin
        if (d.skin === "road") for (let k = 0; k < 8; k++) {
          const p = (k / 8 + scroll * 0.5) % 1, y = depthY(p), s = 0.3 + p;
          [-1, 1].forEach((side) => { const x = W / 2 + side * (roadW(y) / 2 + 14 * s); ctx.fillStyle = "#0B3B22"; ctx.beginPath(); ctx.moveTo(x, y - 34 * s); ctx.lineTo(x - 11 * s, y); ctx.lineTo(x + 11 * s, y); ctx.fill(); });
        }
        // cones and coins on the road
        if (items.length && gate && wait <= 0) {
          for (const it of items.slice().sort((a, b) => a.p - b.p)) {
            if (it.p < 0) continue;
            const y = depthY(Math.min(it.p, 1.2)), lw = roadW(y) / n, x = laneX(it.lane, y), u = lw * 0.2;
            if (it.kind === "cone") {
              ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(x, y, u * 1.5, u * 0.45, 0, 0, 7); ctx.fill();
              ctx.fillStyle = "#FF8A1F"; ctx.beginPath(); ctx.moveTo(x, y - u * 2.6); ctx.lineTo(x + u * 1.2, y); ctx.lineTo(x - u * 1.2, y); ctx.closePath(); ctx.fill();
              ctx.fillStyle = "#FFF4E0"; ctx.beginPath(); ctx.moveTo(x - u * 0.55, y - u * 1.2); ctx.lineTo(x + u * 0.55, y - u * 1.2); ctx.lineTo(x + u * 0.8, y - u * 0.55); ctx.lineTo(x - u * 0.8, y - u * 0.55); ctx.closePath(); ctx.fill();
              ctx.fillStyle = "#7A3B00"; ctx.fillRect(x - u * 1.4, y - u * 0.2, u * 2.8, u * 0.4);
            } else {
              const sq = Math.abs(Math.cos(time * 5 + it.lane));
              ctx.fillStyle = "#FFD84D"; ctx.beginPath(); ctx.ellipse(x, y - u * 1.1, u * 0.9 * (0.25 + 0.75 * sq), u * 0.9, 0, 0, 7); ctx.fill();
              ctx.strokeStyle = "#B8860B"; ctx.lineWidth = Math.max(1, u * 0.15); ctx.stroke();
            }
          }
        }
        // the gate row
        if (gate && wait <= 0 && gate.delay <= 0) {
          const y = depthY(gate.p), sc = d.banner ? 0.74 + 0.26 * gate.p : 0.56 + 0.44 * gate.p, rw = roadW(y), lw = rw / n;
          const signW = lw * 0.92, signH = Math.min(H * 0.17, (n === 2 ? 108 : 86)) * sc;
          for (let i = 0; i < n; i++) {
            const x = W / 2 + (i + 0.5 - n / 2) * lw;
            const hit = gate.hit >= 0, isOk = i === gate.q.ok, picked = i === gate.hit;
            let fill = sk.sign, edge = sk.signEdge;
            if (hit && isOk) { fill = "#1E9E5A"; edge = "#5EEA9A"; } else if (hit && picked) { fill = "#B3263A"; edge = "#FF5A6E"; }
            ctx.save(); ctx.translate(x, y - signH / 2 - 6 * sc);
            if (d.skin === "warp") { ctx.shadowColor = edge; ctx.shadowBlur = 16 * sc; }
            ctx.fillStyle = fill; rrect(-signW / 2, -signH / 2, signW, signH, (d.skin === "chat" ? 16 : 8) * sc); ctx.fill();
            ctx.shadowBlur = 0; ctx.strokeStyle = edge; ctx.lineWidth = 2.5 * sc; ctx.stroke();
            if (d.skin === "road") { ctx.fillStyle = "#555"; ctx.fillRect(-signW * 0.3, signH / 2, 4 * sc, 8 * sc); ctx.fillRect(signW * 0.3 - 4 * sc, signH / 2, 4 * sc, 8 * sc); }
            if (d.skin === "chat") { ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(signW * 0.25, signH / 2 - 2); ctx.lineTo(signW * 0.38, signH / 2 + 10 * sc); ctx.lineTo(signW * 0.1, signH / 2 - 2); ctx.fill(); }
            const f = fit(gate.q.opts[i], signW / sc - 14, signH / sc - 10, d.banner ? 24 : n === 2 ? 17 : 19, d.banner ? 11 : 10, 900);
            ctx.scale(sc, sc); textBlock(f, 0, 0, sk.signInk);
            ctx.restore();
          }
        }
        // the player
        const ty = py + (crash > 0 ? Math.sin(time * 60) * 4 * crash : 0);
        ctx.save(); ctx.translate(px, ty); ctx.rotate(tilt * 0.18 + (crash > 0 ? Math.sin(time * 40) * 0.2 * crash : 0));
        if (d.scenery) ctx.scale(1 - 0.1 * Math.abs(tilt), 1 + 0.1 * Math.abs(tilt));   // squash and stretch on a lane change
        const look = getComputedStyle(document.documentElement).getPropertyValue("--gold").trim() || "#F5C518";
        if (d.scenery && R && R.right >= 4) { ctx.globalAlpha = 0.14 + 0.02 * Math.min(R.right, 10); ctx.fillStyle = "#fff"; for (let i = -1; i <= 1; i++) ctx.fillRect(i * 16 - 1, 24, 2, 26 + 14 * Math.sin(time * 14 + i)); ctx.globalAlpha = 1; }   // speed trail
        if (boost > 0) { ctx.globalAlpha = boost; ctx.fillStyle = "#FFE066"; for (let i = -1; i <= 1; i++) ctx.fillRect(i * 10 - 2, 22, 4, 30 + Math.random() * 20); ctx.globalAlpha = 1; }
        if (sk.player === "car") {
          ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(0, 24, 30, 8, 0, 0, 7); ctx.fill();
          ctx.fillStyle = look; rrect(-26, -22, 52, 44, 10); ctx.fill();
          ctx.fillStyle = "#1B2A3A"; rrect(-19, -30, 38, 20, 7); ctx.fill();
          ctx.fillStyle = "#8FD3FF"; rrect(-15, -27, 30, 13, 4); ctx.fill();
          if (d.scenery) {   // Dad at the wheel: smiles on a streak, shades at 5, winces on a bump or a miss
            const mood = crash > 0 ? "ouch" : (boost > 0 || (R && R.streak >= 3)) ? "happy" : "ok";
            ctx.fillStyle = "#F6C9A0"; ctx.beginPath(); ctx.arc(0, -20.5, 5.2, 0, 7); ctx.fill();
            ctx.fillStyle = "#3A2A1A"; ctx.beginPath(); ctx.arc(0, -21.5, 5.2, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
            if (R && R.streak >= 5 && mood !== "ouch") { ctx.fillStyle = "#111"; ctx.fillRect(-4.4, -22.4, 8.8, 2.3); }
            else { ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(-2, -21, mood === "ouch" ? 0.6 : 0.95, 0, 7); ctx.arc(2, -21, mood === "ouch" ? 0.6 : 0.95, 0, 7); ctx.fill(); }
            ctx.strokeStyle = "#7A2E1D"; ctx.fillStyle = "#7A2E1D"; ctx.lineWidth = 1;
            if (mood === "happy") { ctx.beginPath(); ctx.arc(0, -19.6, 2.3, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
            else if (mood === "ouch") { ctx.beginPath(); ctx.ellipse(0, -18.2, 1.2, 1.7, 0, 0, 7); ctx.fill(); }
            else { ctx.beginPath(); ctx.moveTo(-1.6, -18.5); ctx.lineTo(1.6, -18.5); ctx.stroke(); }
          }
          ctx.fillStyle = "#FF5A6E"; ctx.fillRect(-24, 6, 10, 6); ctx.fillRect(14, 6, 10, 6);
          ctx.fillStyle = "#111"; ctx.fillRect(-30, -12, 6, 14); ctx.fillRect(24, -12, 6, 14); ctx.fillRect(-30, 8, 6, 12); ctx.fillRect(24, 8, 6, 12);
          ctx.fillStyle = "#2A1E00"; ctx.font = `900 11px ${FONT}`; ctx.textAlign = "center"; ctx.fillText("DAD", 0, 0);
        } else if (sk.player === "pod") {
          ctx.shadowColor = "#4FD8FF"; ctx.shadowBlur = 20;
          ctx.fillStyle = "#B48CFF"; ctx.beginPath(); ctx.ellipse(0, 0, 26, 30, 0, 0, 7); ctx.fill();
          ctx.shadowBlur = 0; ctx.fillStyle = "#E9E1FF"; ctx.beginPath(); ctx.ellipse(0, -8, 14, 12, 0, 0, 7); ctx.fill();
          ctx.fillStyle = "#4FD8FF"; ctx.beginPath(); ctx.arc(0, 18, 6 + Math.sin(time * 20) * 2, 0, 7); ctx.fill();
          ctx.fillStyle = "#1A1240"; ctx.font = `900 14px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("⏳", 0, -8);
        } else {
          ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(0, 30, 22, 6, 0, 0, 7); ctx.fill();
          ctx.fillStyle = "#F4F7FC"; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(28, 20); ctx.lineTo(0, 8); ctx.lineTo(-28, 20); ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#C9D3E6"; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 8); ctx.lineTo(-28, 20); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = look; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 8); ctx.stroke();
        }
        if (R && R.shield) { ctx.strokeStyle = "#8FD3FF"; ctx.lineWidth = 3; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(time * 6); ctx.beginPath(); ctx.ellipse(0, 0, 40, 38, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
        ctx.restore();
        if (d.banner && gate && R) {   // the question, on the road, so your eyes stay on the lanes
          const bf = fit(gate.q.q, W - 44, H * 0.14, 21, 12, 900), bh = bf.L.length * bf.lh + 16;
          ctx.fillStyle = "rgba(14,10,40,.66)"; rrect(10, 8, W - 20, bh, 14); ctx.fill();
          ctx.strokeStyle = "rgba(255,233,199,.55)"; ctx.lineWidth = 2; ctx.stroke();
          textBlock(bf, W / 2, 8 + bh / 2, "#FFF4E0");
        }
        if (d.obst && R && gate) {   // coin meter and shield
          ctx.font = `900 13px ${FONT}`; ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.9)";
          ctx.fillText(`🪙 ${R.coins}/8`, 12, H - 16);
          if (R.shield) { ctx.textAlign = "right"; ctx.fillStyle = "#8FD3FF"; ctx.fillText("🛡️ shield ready", W - 12, H - 16); }
        }
        if (gate && wait > 0) {   // "get ready": read the prompt
          ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = `900 15px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(R && R.i === 0 ? "Read the question above ↑" : "Next one…", W / 2, H * 0.36);
        }
      },
    };
  }

  // ======================= mechanic 3: blast (Word Blaster, Maths Meteors, Phrase Meteors) =======================
  const BLAST = {
    space: { bg: ["#0E0A24", "#241048"], rock: ["#8B6FD6", "#3A2A7A"], beam: "#E9E1FF", ground: "#2A1E5A",
      neb: ["rgba(180,80,220,.22)", "rgba(60,120,255,.16)"], moon: "#E9E1FF", far: "#2C2160", near: "#160F36", win: "#FF8AD8" },
    maths: { bg: ["#2A1206", "#6B2A0C"], rock: ["#F59E0B", "#7C2D12"], beam: "#FFE066", ground: "#3A1606",
      neb: ["rgba(255,140,60,.25)", "rgba(255,80,40,.14)"], moon: "#FFB547", sun: true, far: "#5A2410", near: "#2A0F05", win: "#FFE6A8" },
    phrase: { bg: ["#04161A", "#0B3A40"], rock: ["#2EC4B6", "#0E5E57"], beam: "#B8FFF6", ground: "#062328",
      neb: ["rgba(46,196,182,.2)", "rgba(80,160,255,.12)"], moon: "#D8FFF9", far: "#0F4A50", near: "#05262B", win: "#B8FFF6",
      // a few landmark shapes in the far row: a lattice tower, a dome, a tiered roof
      marks(base) {
        const s = Math.min(1.6, H / 400);
        ctx.fillStyle = "#1A6168"; ctx.globalAlpha = 0.9;
        const tx = W * 0.2; ctx.beginPath(); ctx.moveTo(tx - 22 * s, base); ctx.quadraticCurveTo(tx - 6 * s, base - 50 * s, tx - 2 * s, base - 120 * s); ctx.lineTo(tx + 2 * s, base - 120 * s); ctx.quadraticCurveTo(tx + 6 * s, base - 50 * s, tx + 22 * s, base); ctx.closePath(); ctx.fill();
        ctx.fillRect(tx - 14 * s, base - 44 * s, 28 * s, 4 * s); ctx.fillRect(tx - 1, base - 134 * s, 2, 16 * s);
        const dx = W * 0.8; ctx.fillRect(dx - 26 * s, base - 40 * s, 52 * s, 40 * s); ctx.beginPath(); ctx.arc(dx, base - 40 * s, 22 * s, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.moveTo(dx - 4 * s, base - 60 * s); ctx.quadraticCurveTo(dx, base - 78 * s, dx + 4 * s, base - 60 * s); ctx.fill();
        [W * 0.62].forEach((px) => { [[30, 0], [24, 20], [18, 38]].forEach(([hw, y]) => { ctx.beginPath(); ctx.moveTo(px - hw * s, base - y * s - 18 * s); ctx.lineTo(px + hw * s, base - y * s - 18 * s); ctx.lineTo(px + (hw - 6) * s, base - y * s - 26 * s); ctx.lineTo(px - (hw - 6) * s, base - y * s - 26 * s); ctx.fill(); ctx.fillRect(px - (hw - 10) * s, base - y * s - 18 * s, (hw - 10) * 2 * s, 18 * s); }); });
        ctx.globalAlpha = 1;
      } },
  };
  function Blast(d) {
    const th = BLAST[d.skin] || BLAST.space;
    let rocks = [], q = null, gy = 0, beam = null, aim = -Math.PI / 2, wait = 0, locked = false, sky = null, city = null, beacon = null, hitFlash = 0;
    // the sky: gradient, a soft nebula and a moon (or a low sun on the maths skin)
    function drawSky() {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.bg[0]); g.addColorStop(1, th.bg[1]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const r0 = seeded(11);
      th.neb.forEach((c, i) => { const x = W * (0.2 + 0.6 * r0()), y = H * (0.15 + 0.35 * r0()), r = Math.max(W, H) * (0.28 + 0.12 * i);
        const ng = ctx.createRadialGradient(x, y, 0, x, y, r); ng.addColorStop(0, c); ng.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = ng; ctx.fillRect(0, 0, W, H); });
      const mx = W * 0.8, my = H * (th.sun ? 0.62 : 0.14), mr = Math.min(W, H) * (th.sun ? 0.16 : 0.07);
      ctx.fillStyle = th.moon; ctx.globalAlpha = th.sun ? 0.55 : 0.9; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      if (!th.sun) { ctx.fillStyle = "rgba(0,0,0,.12)"; [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [-0.05, 0.35, 0.12]].forEach(([dx, dy, rr]) => { ctx.beginPath(); ctx.arc(mx + dx * mr, my + dy * mr, rr * mr, 0, 7); ctx.fill(); }); }
    }
    // the skyline: a far row and a near row of buildings with lit windows, a gap in the middle for the cannon
    function drawCity() {
      const rnd = seeded(d.skin.length * 97 + 5), maxH = Math.min(H * 0.24, 150), clear = 34;
      const row = (base, hmul, col, win, alpha) => {
        let x = -10;
        while (x < W + 10) {
          const w = 22 + rnd() * 34, h = (0.35 + rnd() * 0.65) * maxH * hmul;
          if (Math.abs(x + w / 2 - W / 2) < clear + w / 2 && alpha === 1) { x += w * 0.6; continue; }
          ctx.globalAlpha = alpha; ctx.fillStyle = col; ctx.fillRect(x, base - h, w, h);
          const roof = rnd();
          if (roof < 0.2) { ctx.beginPath(); ctx.moveTo(x, base - h); ctx.lineTo(x + w / 2, base - h - w * 0.4); ctx.lineTo(x + w, base - h); ctx.fill(); }
          else if (roof < 0.35) { ctx.fillRect(x + w * 0.4, base - h - 14, 2, 14); if (!beacon || h > beacon.h) beacon = { x: x + w * 0.4 + 1, y: base - h - 14, h }; }
          for (let wy = base - h + 6; wy < base - 8; wy += 9) for (let wx = x + 4; wx < x + w - 6; wx += 7) if (rnd() < 0.3) { ctx.fillStyle = win; ctx.globalAlpha = alpha * (0.5 + rnd() * 0.5); ctx.fillRect(wx, wy, 3, 4); }
          ctx.fillStyle = col; ctx.globalAlpha = 1;
          x += w + rnd() * 4;
        }
        ctx.globalAlpha = 1;
      };
      beacon = null;
      if (th.marks) th.marks(gy);
      row(gy, th.marks ? 0.8 : 1.15, th.far, th.win, 0.55);
      row(gy, 0.75, th.near, th.win, 1);
      ctx.fillStyle = th.ground; ctx.fillRect(0, gy, W, H - gy);
      ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(0, gy, W, 3);
      ctx.fillStyle = th.near; rrect(W / 2 - 30, gy - 10, 60, 14, 4); ctx.fill();   // the cannon's platform
    }
    return {
      label: (i) => `Key ${i + 1}`,
      resize() { gy = H - 46; sky = bake(drawSky); city = bake(drawCity); },
      load(nq, first) {
        q = nq; locked = false; wait = first ? 0.9 : 0.35; beam = null;
        const n = q.opts.length, colW = W / n, slots = shuffle([...Array(n).keys()]);
        const dur = 8.5 * pace();
        rocks = q.opts.map((o, i) => {
          const maxW = Math.min(colW - 14, 150);
          const f = fit(o, maxW - 16, 64, 18, 11, 900);
          const sf = q.sub && q.sub[i] ? fit(q.sub[i], maxW - 16, 22, 13, 9, 700) : null;
          const tw = Math.max(f.w, sf ? sf.w : 0) + 18, thh = f.L.length * f.lh + (sf ? sf.lh + 2 : 0) + 14;
          const r = clamp(Math.hypot(tw / 2, thh / 2) * 0.86, 34, colW / 2 - 4);
          const x = colW * (slots[i] + 0.5);
          const y0 = -r - Math.random() * 50 - (slots[i] % 2) * 30;
          return { i, f, sf, r, x, x0: x, y: y0, vy: (gy - y0) / (dur * (0.92 + Math.random() * 0.16)), ph: Math.random() * 6, rot: 0, vr: (Math.random() - 0.5) * 0.6, st: "fall", t: 0, seed: Math.random() * 1000 };
        });
        pad(null);
      },
      clear() { rocks = []; beam = null; },
      peek: () => rocks.map((r) => ({ i: r.i, x: r.x, y: r.y, st: r.st })),
      order() { return rocks.filter((r) => r.st === "fall").sort((a, b) => a.x - b.x); },
      shoot(r) {
        if (!r || locked || state !== "play" || r.st !== "fall") return;
        locked = true; aim = Math.atan2(r.y - gy, r.x - W / 2); beam = { r, t: 0 }; sfx("tap");
      },
      key(e) { if (/^[1-4]$/.test(e.key)) { e.preventDefault(); this.shoot(this.order()[+e.key - 1]); } },
      down(x, y) {
        let best = null, bd = 1e9;
        for (const r of rocks) { if (r.st !== "fall") continue; const dd = Math.hypot(x - r.x, y - r.y); if (dd < r.r + 18 && dd < bd) { best = r; bd = dd; } }
        this.shoot(best);
      },
      move() {}, up() {},
      update(dt) {
        if (wait > 0) { wait -= dt; return; }
        for (const r of rocks) {
          r.t += dt; r.rot += r.vr * dt;
          if (r.st === "fall") {
            r.y += r.vy * dt; r.x = r.x0 + Math.sin(r.t * 1.3 + r.ph) * 6;
            if (!locked && r.y + r.r * 0.6 >= gy && r.i === q.ok) { locked = true; r.st = "landed"; shake = 10; hitFlash = 1; burst(r.x, gy, th.rock[0], 30, 260); sfx("safeNo"); resolve(false, -1); return; }
            if (r.y + r.r * 0.6 >= gy) { r.st = "gone"; burst(r.x, gy, th.rock[1], 12); }
          } else if (r.st === "boom" || r.st === "gone" || r.st === "landed") r.y += 0;
          else if (r.st === "away") { r.y -= 300 * dt; r.x += (r.x < W / 2 ? -1 : 1) * 200 * dt; }
        }
        if (beam) {
          beam.t += dt;
          if (beam.t >= 0.12 && !beam.done) {
            beam.done = true; const r = beam.r, right = r.i === q.ok;
            if (right) {
              r.st = "boom"; burst(r.x, r.y, th.rock[0], 34, 300); burst(r.x, r.y, "#FFE066", 14, 200); floatText(r.x, r.y - r.r, `+${10 + Math.min(R.streak, 5) * 2}`, "#5EEA9A"); sfx("coin");
              rocks.forEach((o) => { if (o !== r && o.st === "fall") o.st = "away"; });
            } else { r.st = "cracked"; burst(r.x, r.y, "#FF5A6E", 16, 160); rocks.forEach((o) => { if (o.i === q.ok) o.st = "hint"; }); beam = null; }
            resolve(right, r.i);
            if (!beam) return;
          }
          if (beam.t > 0.3) beam = null;
        }
      },
      draw() {
        if (sky) ctx.drawImage(sky, 0, 0, W, H); else { ctx.fillStyle = th.bg[0]; ctx.fillRect(0, 0, W, H); }
        ctx.fillStyle = "#fff";
        for (const s of stars) { const y = (s.y * H + time * 12 * s.z) % (gy - 20); ctx.globalAlpha = (0.25 + 0.5 * s.z) * (th.sun ? 0.5 : 1); ctx.fillRect(s.x * W, y, s.z * 2, s.z * 2); }
        ctx.globalAlpha = 1;
        // the skyline (baked), a blinking beacon on the tallest roof, and a flash when a meteor lands
        if (city) ctx.drawImage(city, 0, 0, W, H); else { ctx.fillStyle = th.ground; ctx.fillRect(0, gy, W, H - gy); }
        if (beacon && Math.sin(time * 3) > 0.2) { ctx.fillStyle = "#FF5A6E"; ctx.beginPath(); ctx.arc(beacon.x, beacon.y, 2.5, 0, 7); ctx.fill(); ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(beacon.x, beacon.y, 8, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
        if (hitFlash > 0) { ctx.fillStyle = "#FFB547"; ctx.globalAlpha = hitFlash * 0.35; ctx.fillRect(0, gy - H * 0.25, W, H * 0.25 + 46); ctx.globalAlpha = 1; hitFlash = Math.max(0, hitFlash - 0.03); }
        if (beam) { ctx.strokeStyle = th.beam; ctx.lineWidth = 5 * (1 - beam.t / 0.3); ctx.shadowColor = th.beam; ctx.shadowBlur = 14; ctx.beginPath(); ctx.moveTo(W / 2, gy - 8); ctx.lineTo(beam.r.x, beam.r.y); ctx.stroke(); ctx.shadowBlur = 0; }
        ctx.save(); ctx.translate(W / 2, gy - 4); ctx.rotate(aim + Math.PI / 2);
        ctx.fillStyle = "#C9D3DC"; rrect(-6, -34, 12, 30, 4); ctx.fill(); ctx.restore();
        ctx.fillStyle = "#E8ECF5"; ctx.beginPath(); ctx.arc(W / 2, gy, 18, Math.PI, 0); ctx.fill();
        const ord = this.order();
        for (const r of rocks) {
          if (r.st === "boom" || r.st === "gone") continue;
          ctx.save(); ctx.translate(r.x, r.y);
          if (r.st === "away") ctx.globalAlpha = 0.5;
          // fire trail, behind the rock
          if (r.st === "fall") { ctx.globalAlpha = 0.4; ctx.fillStyle = "#FFB547"; ctx.beginPath(); ctx.moveTo(-r.r * 0.55, -r.r * 0.3); ctx.lineTo(0, -r.r * 1.7 - Math.sin(time * 12 + r.ph) * 6); ctx.lineTo(r.r * 0.55, -r.r * 0.3); ctx.fill(); ctx.globalAlpha = 1; }
          // the rock: a lumpy circle with a glow when it's the answer you missed
          ctx.save(); ctx.rotate(r.rot);
          const rg = ctx.createRadialGradient(-r.r * 0.3, -r.r * 0.3, r.r * 0.2, 0, 0, r.r);
          rg.addColorStop(0, r.st === "cracked" ? "#FF8A9A" : th.rock[0]); rg.addColorStop(1, r.st === "cracked" ? "#7A1020" : th.rock[1]);
          ctx.fillStyle = rg; ctx.beginPath();
          for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, rr = r.r * (0.9 + 0.1 * Math.sin(r.seed + k * 2.3)); k ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(rr, 0); }
          ctx.closePath(); ctx.fill();
          if (r.st === "hint" || r.st === "landed") { ctx.strokeStyle = "#5EEA9A"; ctx.lineWidth = 5; ctx.stroke(); }
          if (r.st === "cracked") { ctx.strokeStyle = "#2A0008"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r.r * 0.5, -r.r * 0.4); ctx.lineTo(0, 0); ctx.lineTo(-r.r * 0.1, r.r * 0.5); ctx.moveTo(0, 0); ctx.lineTo(r.r * 0.5, -r.r * 0.1); ctx.stroke(); }
          ctx.restore();
          // label plate so the words stay readable
          const lh = r.f.L.length * r.f.lh + (r.sf ? r.sf.lh : 0);
          ctx.fillStyle = "rgba(0,0,0,.5)"; rrect(-Math.max(r.f.w, r.sf ? r.sf.w : 0) / 2 - 7, -lh / 2 - 5, Math.max(r.f.w, r.sf ? r.sf.w : 0) + 14, lh + 10, 8); ctx.fill();
          textBlock(r.f, 0, r.sf ? -r.sf.lh / 2 : 0, "#fff");
          if (r.sf) textBlock(r.sf, 0, (r.f.L.length * r.f.lh) / 2, "rgba(255,255,255,.75)", 700);
          const n = ord.indexOf(r);
          if (n >= 0 && n < 4 && r.st === "fall") { const by = -lh / 2 - 16; ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.beginPath(); ctx.arc(0, by, 9, 0, 7); ctx.fill(); ctx.fillStyle = "#111"; ctx.font = `900 11px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(n + 1), 0, by + 0.5); }
          ctx.restore();
        }
        if (wait > 0 && R && R.i === 0) { ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = `900 15px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("Tap the right meteor ✦", W / 2, H * 0.45); }
      },
    };
  }
  const MECH = { rain: Rain, lanes: Lanes, blast: Blast };

  // on-screen buttons under the stage (lanes): big and thumb-friendly
  let padFn = null;
  function pad(labels, fn) {
    const p = $("pad");
    if (!labels) { p.hidden = true; p.innerHTML = ""; padFn = null; return; }
    if (p.dataset.k === labels.join("|") && !p.hidden) { padFn = fn; return; }
    p.dataset.k = labels.join("|"); p.hidden = false; padFn = fn;
    p.innerHTML = labels.map((l, i) => `<button type="button" data-pad="${i}" aria-label="Steer ${i === 0 ? "left" : "right"}">${l}</button>`).join("");
  }
  $("pad").addEventListener("click", (e) => { const b = e.target.closest("[data-pad]"); if (b && padFn) padFn(+b.dataset.pad); });

  // ======================= input =======================
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let ptrDown = false;
  stage.addEventListener("pointerdown", (e) => {
    if (e.target !== cv || state !== "play" || !mech) return;
    e.preventDefault(); ptrDown = true; try { cv.setPointerCapture(e.pointerId); } catch {}
    mech.down(...pt(e));
  });
  stage.addEventListener("pointermove", (e) => { if (ptrDown && mech && state === "play") mech.move(...pt(e)); });
  const up = (e) => { if (!ptrDown) return; ptrDown = false; if (mech && state === "play") mech.up(...pt(e)); };
  stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
  document.addEventListener("keydown", (e) => {
    if (state === "play" && mech && !e.altKey && !e.ctrlKey && !e.metaKey) mech.key(e);
    else if (state === "why" && (e.key === "Enter" || e.key === " ") && document.activeElement?.dataset?.a !== "cont") { e.preventDefault(); cont(); }
    else if (state === "paused" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); resume(); }
  });
  ov.addEventListener("click", (e) => {
    const b = e.target.closest("[data-a],[data-opt]"); if (!b) return;
    if (b.dataset.opt) { const [k, v] = b.dataset.opt.split("="); opt[k] = v; persistOpt(); intro(); return; }
    const a = b.dataset.a;
    if (a === "start") start();
    else if (a === "cont") cont();
    else if (a === "resume") resume();
    else if (a === "slow") { opt.slow = b.checked; persistOpt(); }
  });
  ov.addEventListener("change", (e) => { if (e.target.dataset.a === "slow") { opt.slow = e.target.checked; persistOpt(); } });
  function persistOpt() { const d = store(); d.opt = opt; saveStore(d); }
  function pause() {
    if (state !== "play") return;
    state = "paused"; ov.hidden = false; musicSync();
    ov.innerHTML = `<div class="card"><h2>Paused</h2><p class="how">Take a breath. Your run is waiting.</p><button class="go" type="button" data-a="resume">Keep playing</button></div>`;
    setTimeout(() => ov.querySelector("[data-a=resume]")?.focus(), 30);
  }
  function resume() { if (state !== "paused") return; ov.hidden = true; state = "play"; musicSync(); }
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

  // ======================= screens: menu and intro =======================
  function menu() {
    state = "menu"; $("game").style.display = "none"; $("title").textContent = "Motion games";
    const m = $("menu"); m.hidden = false;
    const best = store().best || {};
    const cardOf = (k) => {
      const g = GAMES[k], art = artFor(g);
      return `<a href="/motion?g=${k}">${art ? `<span class="art" aria-hidden="true">${art}</span>` : `<span aria-hidden="true">${g.icon}</span>`}<span class="tx"><b>${esc(g.title)}</b><small>${esc(g.sub)}${best[k] ? ` · best ${best[k]}/${g.n}` : ""}</small></span></a>`;
    };
    const sec = (h, sub, keys, first) => `<div class="menu-sec"><h2>${h}</h2><small>${sub}</small></div><div class="menu"${first ? ' id="menu"' : ""}>${keys.map(cardOf).join("")}</div>`;
    m.outerHTML = `<p class="menu-h">Same learning, but your hands are busy.</p>`
      + sec("📚 Word games", "Grammar, steering and swiping", ["sort", "lanes", "warp", "dash"], true)
      + sec("☄️ Blast games", "Vocab, maths and languages", ["words", "maths", "phrase"]);
  }
  function intro() {
    state = "intro";
    const best = (store().best || {})[key];
    const pk = def.pick;
    ov.hidden = false;
    const art = artFor(def);
    ov.innerHTML = `<div class="card">
      ${art ? `<div class="art" aria-hidden="true">${art}</div>` : ""}
      <h2>${art ? "" : def.icon + " "}${esc(def.title)}</h2>
      <p class="how">${esc(def.how)}</p>
      ${pk ? `<div class="chips" role="group" aria-label="${esc(pk.label)}">${pk.opts.map(([v, l]) => `<button type="button" data-opt="${pk.key}=${v}" aria-pressed="${opt[pk.key] === v}">${esc(l)}</button>`).join("")}</div>` : ""}
      <p class="best">${best ? `Your best: ${best}/${def.n}` : `${def.n} questions · 3 hearts`}</p>
      <button class="go" type="button" data-a="start">Start</button>
      <label class="toggle"><input type="checkbox" data-a="slow" ${opt.slow ? "checked" : ""}> Slow mode (more time to read)</label>
      ${def.classic ? `<br><a class="ghost" href="${def.classic}">Prefer reading? Play the classic version</a>` : ""}
    </div>`;
    $("pk").textContent = def.sub; $("pq").textContent = def.title; $("pc").textContent = "";
    setTimeout(() => ov.querySelector("[data-a=start]")?.focus(), 30);
  }

  // ======================= the loop =======================
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mech && state !== "menu") {
      if (state === "play") { time += dt; mech.update(dt); fx(dt); }
      else if (state === "why" || state === "over") { time += dt * 0.3; fx(dt); }
      ctx.save();
      if (shake > 0 && !reduced) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      mech.draw(); drawFx();
      ctx.restore();
    }
    requestAnimationFrame(frame);
  }

  // ======================= boot =======================
  try { const sp = $("avSprite"); window.RoboAvatars?.installSymbols?.(sp); } catch {}
  const mute = $("muteBtn");
  const syncMute = () => { const m = !!window.RoboSfx?.muted; mute.textContent = m ? "🔇" : "🔊"; mute.setAttribute("aria-pressed", String(m)); mute.setAttribute("aria-label", m ? "Sound off. Turn sound on" : "Sound on. Turn sound off"); };
  mute.addEventListener("click", () => { if (window.RoboSfx) window.RoboSfx.muted = !window.RoboSfx.muted; syncMute(); });
  syncMute();
  $("musicBtn")?.addEventListener("click", () => { opt.music = !opt.music; gestured = true; persistOpt(); syncMusicBtn(); musicSync(); });
  window.addEventListener?.("pagehide", () => { if (RADIO?.playing) RADIO.stop(); RADIO?.setTempo?.(1); RADIO?.setEnergy?.(0.5); });

  key = new URLSearchParams(location.search).get("g") || "";
  def = GAMES[key];
  if (!def) { menu(); }
  else {
    document.title = `${def.title} · RoboDad`;
    $("title").textContent = def.title;
    $("game").style.display = "contents"; $("menu").hidden = true;
    // a static first frame behind the intro card, so the game is visible before you start
    mech = MECH[def.mech](def);
    resize();
    if ("ResizeObserver" in window) new ResizeObserver(resize).observe(stage); else addEventListener("resize", resize);
    intro();
  }
  syncMusicBtn();
  requestAnimationFrame(frame);

  // read-only peek for the tests
  window.__motion = { GAMES, decks: { sort: deckSort, lanes: deckLanes, warp: deckWarp, dash: deckDash, words: deckWords, maths: deckMaths, phrase: deckPhrase }, state: () => ({ state, key, R }), mech: () => mech };
})();
