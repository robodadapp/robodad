/* RoboDad motion games: the text-heavy games, rebuilt so your hands are busy.
 *
 *   Sort It!        sentences fall; swipe each into the Simile, Metaphor or Analogy bin before it lands
 *   Analogy Lanes   drive into the lane that finishes the analogy
 *   Time Warp       steer the time pod through the portal with the right verb
 *   Tense Dash      fly the paper plane through the reply that means it
 *   Word Blaster    Dad gives the meaning; shoot the letters in order to spell the word (the Vocab Duel words)
 *   Phrase Meteors  catch the phrase's words in order with a tractor beam, shoot the decoys (five languages)
 *   Maths Meteors   shoot the three wrong answers, let the right one land in your reactor
 *   Meteor Storm    today's mixed run of all three, a new one every day
 *
 * Every question comes from the same hand-checked content as the text games (grammar.js, vocab.js,
 * maths.js, lessons.js), so the learning is identical: only the way you answer changes.
 * Rain (sort into bins) and lanes (steer) drive the word games; the blast games share one sky and a Dad in the cockpit,
 * but each has its own job: spell, build or defend.
 * Get one wrong and the game stops to show the right answer and why, so a mistake still teaches.
 * /motion?g=sort|lanes|warp|dash|words|phrase|maths|storm opens a game; /motion alone shows the menu.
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
  const normW = (w) => String(w).toLocaleLowerCase();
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
  // Analogy Lanes: 108 analogies, so a run is 12 you haven't driven lately. Missed ones come back as rematches,
  // and the run mixes four kinds of gate: finish it, flipped (the blank moves), "Which link?" and a boss gate.
  const PROPER = /^(Monday|Tuesday|Mars|June|July|May|Arctic|DJ|TV)\b/;
  const lcFirst = (w) => (PROPER.test(w) ? w : w.charAt(0).toLowerCase() + w.slice(1));
  const ANALOGY = /^(.+?) is to (.+?) as (.+?) is to ___\.$/;
  const lanesMem = () => { const m = store().lanes || {}; return { seen: Array.isArray(m.seen) ? m.seen : [], miss: Array.isArray(m.miss) ? m.miss : [], links: Array.isArray(m.links) ? m.links : [] }; };
  const saveLanes = (m) => { const d = store(); d.lanes = { seen: m.seen.slice(-90), miss: m.miss.slice(-12), links: m.links }; saveStore(d); };
  function laneQ(row, kind) {
    const [t, ok, no, why, rel] = row, m = t.match(ANALOGY), base = { id: t, rel, why: `${cap(ok)}. The link: ${why.charAt(0).toLowerCase() + why.slice(1)}` };
    if (kind === "link" && m && rel) {
      const G = window.GRAMMAR, groups = G.ANALOGY_LINKS || [], mine = groups.find((g) => g.includes(rel)) || [rel];
      const others = shuffle(groups.filter((g) => g !== mine)).slice(0, 2).map((g) => pick(g));
      return mk(Object.assign(base, { fmt: "link", k: "Which link joins both pairs?", q: `${m[1]} → ${lcFirst(m[2])}.  ${cap(m[3])} → ${ok}.`, why: `${rel}. ${why}` }), rel, others);
    }
    if (kind === "flip" && m) return mk(Object.assign(base, { fmt: "flip", k: "Flipped! Finish the analogy", q: `${cap(m[3])} is to ___ as ${lcFirst(m[1])} is to ${m[2]}.` }), ok, shuffle(no).slice(0, 2));
    return mk(Object.assign(base, { fmt: kind === "boss" ? "boss" : "finish", boss: kind === "boss", k: kind === "boss" ? "👑 Boss gate · double points" : "Finish the analogy", q: t }), ok, shuffle(no).slice(0, 2));
  }
  function deckLanes() {
    const G = window.GRAMMAR; if (!G) return [];
    const mem = lanesMem(), seen = new Set(mem.seen), byId = new Map(G.FINISH.map((r) => [r[0], r]));
    const miss = mem.miss.map((id) => byId.get(id)).filter(Boolean).slice(-2);
    const rest = shuffle(G.FINISH.filter((r) => !miss.includes(r)));
    const fresh = rest.filter((r) => !seen.has(r[0])), old = rest.filter((r) => seen.has(r[0]));
    const rows = fresh.concat(old);
    miss.forEach((r, i) => rows.splice(i ? 5 : 1, 0, r));   // last run's misses come back early, as rematches
    // the twelve-gate run: mostly finish-it, two flipped, two "Which link?", and a boss gate to end on
    const FMT = ["finish", "finish", "finish", "link", "finish", "flip", "finish", "finish", "link", "flip", "finish", "boss"];
    return rows.map((r, i) => { const q = laneQ(r, FMT[i] || "finish"); if (miss.includes(r)) { q.k = "Rematch! " + q.k.replace(/^👑 /, ""); q.rematch = true; } return q; });
  }
  // Analogy Lanes remembers what you've driven, what you missed and which link types you've found
  function lanesAnswer(q, right) {
    const m = lanesMem();
    if (!m.seen.includes(q.id)) m.seen.push(q.id);
    m.miss = m.miss.filter((x) => x !== q.id); if (!right) m.miss.push(q.id);
    let fresh = false; if (right && q.rel && !m.links.includes(q.rel)) { m.links.push(q.rel); fresh = true; }
    saveLanes(m);
    if (!right && R && !q.again) {   // a miss comes back three gates later, in a new shape, unless that's the boss gate
      const at = R.i + 2, G = window.GRAMMAR, row = G && G.FINISH.find((r) => r[0] === q.id);
      if (row && at < R.qs.length - 1) { const again = laneQ(row, q.fmt === "link" ? "finish" : "link"); again.k = "Rematch! " + again.k; again.again = true; R.qs[at] = again; }
    }
    return fresh;
  }
  function lanesLines() {
    const G = window.GRAMMAR, all = G ? (G.ANALOGY_LINKS || []).flat().length : 0, m = lanesMem();
    const out = [`🔗 Link types found: ${m.links.length}/${all}`];
    if (R && R.newLinks && R.newLinks.length) out.push(`✨ New link${R.newLinks.length > 1 ? "s" : ""}: ${R.newLinks.slice(0, 3).join(", ")}${R.newLinks.length > 3 ? ` +${R.newLinks.length - 3} more` : ""}`);
    if (R && (R.locked || R.clutch)) out.push(`🎯 Locked in ×${R.locked || 0} · ⚡ Clutch ×${R.clutch || 0}`);
    return out;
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
  // Word Blaster: spell the word from its meaning (the Vocab Duel words)
  function deckSpell(level) {
    const V = window.VOCAB; if (!V) return [];
    const qs = [];
    V.DUEL.filter((d) => !d.secret && (TIERS[level] || TIERS.easy).includes(d.tier)).forEach((d) => d.m.forEach(([w, mean]) => {
      qs.push({ kind: "spell", dad: "bookworm", k: "Spell the word that means", q: mean, c: `${w.length} letters · shoot them in order`, word: w, opts: [w], ok: 0, why: `${cap(w)}: ${mean}.`,
        live: `Spell the word that means: ${mean}. ${w.length} letters. Type the letters, or tap the letter meteors in order.` });
    }));
    return shuffle(qs);
  }
  // Maths Meteors: shoot the three wrong answers, keep the right one
  function deckMaths(grade) {
    const M = window.MATHS; if (!M) return [];
    const qs = [];
    M.topics.filter((t) => grade === "all" || (grade === "910" ? t.grade >= 9 : t.grade === +grade)).forEach((t) =>
      t.quiz.forEach((x) => qs.push(mk({ kind: "defend", dad: "labdad", k: "Shoot the 3 wrong answers", q: x.q, c: t.title, why: x.why }, x.ok, x.no))));
    qs.forEach((q) => { q.live = `${q.q}. Answers falling, left to right: ${q.opts.join(", ")}. Shoot the three wrong ones with keys 1 to 4, and let the right one land.`; });
    return shuffle(qs);
  }
  // Phrase Meteors: the phrase split into words (punctuation stays out of the meteors), plus decoy words from the same lesson
  const LANGS = { fr: "French", es: "Spanish", hi: "Hindi", mr: "Marathi", bn: "Bengali" };
  const tokens = (s) => String(s).replace(/[¡¿]/g, "").split(/\s+/).map((w) => w.replace(/^[«"“(]+|[.,!?;:»"”)।]+$/g, "")).filter((w) => /[\p{L}\p{N}]/u.test(w));
  function deckBuild(lang) {
    const L = (window.LESSONS || {})[lang]; if (!L) return [];
    const qs = [], all = L.lessons.flatMap((les) => les.p.flatMap((x) => tokens(x.r || x.t)));
    L.lessons.forEach((les) => les.p.forEach((p) => {
      const roman = p.r || p.t, tk = tokens(roman);
      if (tk.length < 2 || tk.length > 6) return;
      const mine = new Set(tk.map(normW)), seen = new Set(), pool = [];
      const add = (w) => { const k = normW(w); if (!mine.has(k) && !seen.has(k)) { seen.add(k); pool.push(w); } };
      shuffle(les.p.filter((x) => x !== p).flatMap((x) => tokens(x.r || x.t))).forEach(add);
      if (pool.length < 2) shuffle(all).forEach(add);
      qs.push({ kind: "build", dad: "modern", k: `Build it in ${L.name}`, q: p.e, c: les.title, tokens: tk, decoys: pool.slice(0, tk.length >= 5 ? 1 : 2), full: roman, native: p.r ? p.t : "",
        opts: [roman], ok: 0, why: `${roman}${p.r ? ` (${p.t})` : ""} means "${p.e}"${/[.!?)]$/.test(p.e) ? "" : "."}`, say: { text: p.t, lang: L.voice },
        live: `Build it in ${L.name}: ${p.e}. ${tk.length} words. Catch them in order and shoot the decoys. Number keys pick meteors from left to right.` });
    }));
    return shuffle(qs);
  }
  // Meteor Storm: today's mixed run. The same day gives the same run (with your own level, grade and language).
  const today = () => new Date().toLocaleDateString("en-CA");
  function deckStorm() {
    const seed = [...today() + opt.words + opt.maths + opt.phrase].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;
    const keep = Math.random; Math.random = seeded(seed);
    try {
      const a = deckSpell(opt.words), b = deckMaths(opt.maths), c = deckBuild(opt.phrase), out = [];
      for (let i = 0; i < 4; i++) [a[i], b[i], c[i]].forEach((x) => x && out.push(x));
      return out;
    } finally { Math.random = keep; }
  }

  // ======================= the games =======================
  const GAMES = {
    sort: { art: "spot", music: "sort", mech: "rain", icon: "🗑️", title: "Sort It!", sub: "Simile, metaphor or analogy?", deck: deckSort, n: 12, xpGame: "grammar", ev: ["gram"], dad: "professor",
      how: "Sentences fall from the top. Swipe each one into the right bin before it lands. Or tap a bin, or press ← ↓ →.", classic: "/?go=grammar" },
    lanes: { art: "finish", music: "lanes", mech: "highway", skin: "road", icon: "🛣️", title: "Analogy Lanes", sub: "Steer into the missing word", deck: deckLanes, n: 12, xpGame: "grammar", ev: ["gram"], dad: "professor", onAnswer: lanesAnswer, lines: lanesLines,
      how: "Read the analogy, then steer through the glowing gate with the missing word before it reaches you. Watch for twists: flipped analogies, \"Which link?\" gates and a boss gate worth double. Line up early for Locked in, or swerve late for Clutch. Dodge the traffic, swipe up to hop the low barriers, grab coins for a shield, and dodge to fill your nitro. Swipe, tap a side, or use ← → ↑.", classic: "/?go=grammar" },
    warp: { art: "tm", music: "warp", mech: "lanes", skin: "warp", icon: "⏳", title: "Time Warp", sub: "Fly through the right verb", deck: deckWarp, n: 12, xpGame: "grammar", ev: ["gram", "tm"], dad: "professor",
      how: "Dad sends a sentence through time. Fly the pod through the portal with the verb that fits the gap. Swipe, tap a side, or use ← →.", classic: "/?go=grammar" },
    dash: { art: "pairs", music: "warp", mech: "lanes", skin: "chat", icon: "💬", title: "Tense Dash", sub: "Fly through the reply that means it", deck: deckDash, n: 10, xpGame: "grammar", ev: ["gram"], dad: "professor",
      how: "Read the message and the question. Two replies fly at you: one tiny tense change, a totally different meaning. Fly through the right one.", classic: "/?go=grammar" },
    words: { art: "blastWords", music: "blast", mech: "spell", skin: "space", icon: "☄️", title: "Word Blaster", sub: "Spell it, letter by letter", deck: () => deckSpell(opt.words), n: 12, xpGame: "vocab", ev: [], dad: "bookworm", cockpit: true,
      how: "Dad gives you the meaning, then the meteor breaks into letters. Shoot them in order to spell the word, and don't let a letter you need hit the ground. Three wrong letters and the word's gone. Tap the letters, or just type them.", classic: "/?go=vocab",
      pick: { key: "words", label: "Level", opts: [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]] } },
    phrase: { art: "blastPhrase", music: "blast", mech: "build", skin: "phrase", icon: "🌍", title: "Phrase Meteors", sub: "Catch the words in order", deck: () => deckBuild(opt.phrase), n: 12, xpGame: "lang", ev: [], dad: "modern", cockpit: true,
      how: "Listen: a real voice says the phrase. Now build it. Pull the words in with your tractor beam in the right order, and shoot the decoys before they hit your base. Finish the phrase and you'll hear it again.",
      pick: { key: "phrase", label: "Language", opts: Object.entries(LANGS) } },
    maths: { art: "blastMaths", music: "blast", mech: "defend", skin: "maths", icon: "🔢", title: "Maths Meteors", sub: "Shoot the wrong answers", deck: () => deckMaths(opt.maths), n: 12, xpGame: "maths", ev: [], dad: "labdad", cockpit: true,
      how: "Four answers fall. Shoot the three wrong ones before they hit your base, and let the right one land in your reactor. Blast the right one and it's gone, so check every answer. Tap, or keys 1 to 4.",
      pick: { key: "maths", label: "Grade", opts: [["all", "All"], ["7", "Gr 7"], ["8", "Gr 8"], ["910", "Gr 9–10"]] } },
    storm: { art: "blastStorm", music: "blast", mech: "storm", skin: "space", icon: "🌠", title: "Meteor Storm", sub: "Today's mixed run", deck: deckStorm, n: 12, xpGame: "storm", ev: [], dad: "bookworm", cockpit: true, daily: true,
      how: "A new storm every day: spelling, maths and phrase waves, one after another, with a different dad in the cockpit for each. It uses your Word Blaster level, Maths Meteors grade and this language. Finish today's storm for a +30 XP bonus.",
      pick: { key: "phrase", label: "Language", opts: Object.entries(LANGS) } },
  };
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
  const parts = [], floats = [], rings = [];
  let shake = 0, flash = null, time = 0, hitStop = 0;
  const glowCache = new Map();
  function glowSprite(col) {   // a soft round light, drawn once per colour (#RRGGBB) and then stamped with additive blending
    let c = glowCache.get(col); if (c) return c;
    c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "#FFFFFF"); gr.addColorStop(0.18, col); gr.addColorStop(0.55, col + "55"); gr.addColorStop(1, col + "00");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); glowCache.set(col, c); return c;
  }
  function burst(x, y, col, n = 18, sp = 220) {
    if (reduced) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random() * 0.8); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.5, t: 0, col, r: 2 + Math.random() * 3 }); }
  }
  // sparkle: soft additive light for rewards. It drifts and fades instead of falling like debris. Colours are #RRGGBB (one, or a list to mix).
  function sparkle(x, y, col, n = 24, sp = 300, o = {}) {
    if (reduced) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = o.up ? -Math.PI / 2 + (Math.random() - 0.5) * (o.spread || 1.2) : Math.random() * Math.PI * 2, v = sp * (0.25 + Math.random() * 0.9);
      parts.push({ x: x + (o.w ? (Math.random() - 0.5) * o.w : 0), y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.7, t: 0, col: Array.isArray(col) ? col[i % col.length] : col, r: 5 + Math.random() * 9, grav: o.grav == null ? 60 : o.grav, glow: true });
    }
  }
  const ring = (x, y, col, max = 120, life = 0.55) => { rings.push({ x, y, col, max, life, t: 0 }); };   // an expanding shockwave
  const floatText = (x, y, text, col, big) => floats.push({ x, y, text, col, big, t: 0 });
  // areas floating text must stay out of (Analogy Lanes' answer plates while you're still choosing); refilled every frame
  const keepOut = [];
  function fx(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.grav == null ? 380 : p.grav) * dt;
      if (p.glow) { p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.2 * dt; }
      if (p.t > p.life) parts.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; f.y -= 40 * dt; if (f.t > (f.big ? 1.3 : 1)) floats.splice(i, 1); }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > rings[i].life) rings.splice(i, 1); }
    shake = Math.max(0, shake - dt * 30);
    if (flash) { flash.t += dt; if (flash.t > 0.35) flash = null; }
  }
  function drawFx() {
    for (const p of parts) { if (p.glow) continue; ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    const lit = rings.length > 0 || parts.some((p) => p.glow);
    if (lit) ctx.globalCompositeOperation = "lighter";
    for (const p of parts) { if (!p.glow) continue; const a = 1 - p.t / p.life, sz = p.r * 2.6 * (0.6 + 0.4 * a); ctx.globalAlpha = Math.min(1, a * 1.5); ctx.drawImage(glowSprite(p.col), p.x - sz / 2, p.y - sz / 2, sz, sz); }
    for (const r of rings) { const k = r.t / r.life, e = 1 - (1 - k) * (1 - k); ctx.globalAlpha = (1 - k) * 0.9; ctx.strokeStyle = r.col; ctx.lineWidth = 2 + 6 * (1 - k); ctx.beginPath(); ctx.arc(r.x, r.y, 8 + r.max * e, 0, 7); ctx.stroke(); }
    if (lit) ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const f of floats) {
      const k = Math.min(1, f.t / 0.22), pop = 0.4 + 0.6 * k + 0.35 * Math.sin(k * Math.PI), life = f.big ? 1.3 : 1;
      const size = (f.big ? 28 : 20) * pop;
      ctx.font = `900 ${size}px ${FONT}`;
      if (keepOut.length) {   // fade out before reaching a word you still have to read, and stay gone once faded
        const hw = ctx.measureText(f.text).width / 2 + 6;
        for (const r of keepOut) {
          if (f.x + hw < r.x || f.x - hw > r.x + r.w || f.y + size / 2 < r.y) continue;
          const gap = (f.y - size / 2) - (r.y + r.h);
          f.fade = Math.min(f.fade == null ? 1 : f.fade, clamp((gap + 2) / 26, 0, 1));
        }
      }
      if (f.fade === 0) continue;
      ctx.globalAlpha = Math.min(1, (1 - f.t / life) * 1.6) * (f.fade == null ? 1 : f.fade); ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    if (flash) { ctx.fillStyle = flash.col; ctx.globalAlpha = 0.28 * (1 - flash.t / 0.35); ctx.fillRect(-60, -60, W + 120, H + 120); ctx.globalAlpha = 1; }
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
    $("live").textContent = q.live || `${q.k ? q.k + ". " : ""}${q.q}. ${q.read ? q.read : "Options: " + opts}`;
  }
  function start() {
    const qs = def.deck().slice(0, def.n);
    if (!qs.length) { ov.hidden = false; ov.innerHTML = `<div class="card"><h2>Still loading</h2><p class="how">Give it a second and try again.</p><button class="go" type="button" data-a="start">Try again</button></div>`; return; }
    R = { qs, i: 0, right: 0, hearts: 3, streak: 0, top: 0, xp: 0, coins: 0, shield: false };
    window.RoboSfx?.resetRun?.();
    parts.length = 0; floats.length = 0; rings.length = 0; keepOut.length = 0; hitStop = 0;
    ov.hidden = true; ov.classList.remove("full"); state = "play";
    mech = MECH[def.mech](def);
    mech.resize?.();
    cockpit(!!def.cockpit); if (def.cockpit) cockpitDad(def.dad);
    hud(); next(true);
    gestured = true; musicSync();
    try { cv.focus({ preventScroll: true }); } catch {}
  }
  function next(first) {
    if (R.i >= R.qs.length || R.hearts <= 0) return finish();
    const q = R.qs[R.i];
    showPrompt(q);
    if (def.cockpit) cockpitDad(q.dad || def.dad);
    mech.load(q, first);
    if (key === "phrase" && q.say) { speakLive(q.say); const nx = R.qs[R.i + 1]; if (nx?.say) clip(nx.say); }
  }
  // the mechanic calls this once per question: right or wrong, which option was picked (-1: too slow or none),
  // and an optional note for the why-card when "you picked" doesn't say what happened (a letter hit the ground)
  function resolve(right, picked, note) {
    const q = R.qs[R.i];
    R.i++;
    window.RoboSfx?.answer?.(right);
    let newLink = false; try { newLink = !!def.onAnswer?.(q, right); } catch {}
    $("prompt").classList.add(right ? "flash-ok" : "flash-bad");
    if (right) {
      R.right++; R.streak++; R.top = Math.max(R.top, R.streak);
      const pts = (10 + Math.min(R.streak - 1, 5) * 2) * (q.boss ? 2 : 1); R.xp += pts;
      if (newLink) (R.newLinks ||= []).push(q.rel);
      if (R.streak === 5) { try { window.RoboXP?.track("streak5"); } catch {} }
      if (q.say) (key === "phrase" ? speakLive : speak)(q.say);
      hud();
      if (def.cockpit) cockpitReact(true);
      setTimeout(() => { if (state === "play") next(); }, def.mech === "highway" ? 650 : 420);   // a longer beat in Analogy Lanes so the win plays out
    } else {
      R.streak = 0; if (R.shield) { R.shield = false; floatText(W / 2, H * 0.5, "Shield saved a heart!", "#8FD3FF"); } else R.hearts--; shake = 12; flash = { col: "#FF5A6E", t: 0 }; buzz([30, 40, 30]);
      hud();
      if (def.cockpit) cockpitReact(false);
      whyCard(q, picked, note);
      musicSync();
    }
  }
  function whyCard(q, picked, note) {
    state = "why";
    const verdict = note ? pick(["Not quite.", "Ooh, so close.", "Plot twist.", "Nope. Here's the trick."]) : picked < 0 ? pick(["Too slow!", "It landed!", "Missed it!"]) : pick(["Not quite.", "Close, but no taco.", "Plot twist: not that one.", "Nope. Here's the trick."]);
    const last = R.hearts <= 0 || R.i >= R.qs.length;
    ov.hidden = false;
    ov.innerHTML = `<div class="card why" role="alertdialog" aria-labelledby="whyV" aria-describedby="whyE">
      <p class="verdict" id="whyV">${verdict}${R.hearts <= 0 ? " Out of hearts." : ""}</p>
      ${q.card ? `<p class="ex">“${esc(q.card)}”</p>` : ""}
      ${note ? `<p class="how">${esc(note)}</p>` : picked >= 0 ? `<p class="how">You picked: <s>${esc(q.opts[picked])}</s></p>` : ""}
      <span class="right">${esc(q.opts[q.ok])}</span>
      <p class="ex" id="whyE">${esc(q.why)}</p>
      <button class="go" type="button" data-a="cont">${last ? "See results" : "Keep going"}</button></div>`;
    $("live").textContent = `${verdict} ${note ? note + " " : ""}The answer is ${q.opts[q.ok]}. ${q.why}`;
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
    d.best[key] = Math.max(prev, R.right);
    if (def.xpGame === "grammar") { d.best8 ||= {}; d.best8[key] = Math.max(d.best8[key] || 0, Math.floor(R.right / total * 8)); }   // the main page turns this into grammar badges
    d.plays = (d.plays || 0) + 1;
    const stormFirst = def.daily && R.hearts > 0 && d.stormDay !== today();   // today's storm, finished for the first time
    if (stormFirst) d.stormDay = today();
    saveStore(d);
    const bonus = 10 + (perfect ? 20 : 0) + (stormFirst ? 30 : 0);
    const ev = def.ev.slice(); if (def.xpGame === "grammar" && R.right >= 6) ev.push("gram_good");
    let rx = null;
    try { rx = window.RoboXP?.award(def.xpGame, R.xp + bonus, { quiet: true, finished: true, events: ev }); } catch {}
    musicSync(); RADIO?.setTempo?.(1); RADIO?.setEnergy?.(0.3);
    if (RADIO && opt.music && gestured && R.hearts > 0 && RADIO.jingle) RADIO.jingle(perfect ? "boss" : JINGLE[def.dad] || "modern", 0.5).catch?.(() => {});
    else sfx(R.hearts > 0 ? "roundDone" : "lose");
    const say = perfect ? "Perfect run! Not one wrong. Dad's speechless." : R.hearts <= 0 ? "Out of hearts, but you learned three things. Run it back?" : R.right >= total * 0.75 ? "Strong run. Your hands and your brain were both busy." : "Not bad. One more run and it'll click.";
    ov.hidden = false; ov.classList.add("full"); ov.innerHTML = `<div class="res" id="resBox"></div>`;
    if (pit) pit.hidden = true;
    const buttons = `<button class="primary go" type="button" data-a="start">Play again</button><a class="ghost" href="/motion">More motion games</a>`;
    const lines = [`Best streak ${R.top}`, firstBest ? `🏅 New personal best: ${R.right}/${total}` : `Your best here: ${d.best[key]}/${total}`, `+${bonus} XP run bonus${perfect ? " (perfect!)" : ""}`];
    if (def.lines) { try { lines.push(...def.lines()); } catch {} }
    if (def.daily) lines.push(stormFirst ? "🌠 Today's storm: weathered (+30 XP)" : d.stormDay === today() ? "🌠 Today's storm is done. A new one lands tomorrow." : "🌠 Finish the storm with a heart left for +30 XP");
    if (window.RoboXP && rx) {
      window.RoboXP.results($("resBox"), { title: perfect ? "Perfect run!" : R.hearts <= 0 ? "Out of hearts" : "Run complete!", score: R.right, total, xp: R.xp + bonus, won: R.hearts > 0, dad: def.dad, say, lines, buttons });
    } else {
      $("resBox").innerHTML = `<div class="card"><h2>${R.right}/${total}</h2><p class="how">${esc(say)}</p>${lines.map((l) => `<p>${l}</p>`).join("")}${buttons}</div>`;
    }
    $("live").textContent = `Run over. ${R.right} of ${total} right.`;
    setTimeout(() => ov.querySelector("[data-a=start]")?.focus(), 60);
  }
  // Phrase Meteors: a native-sounding voice from RoboDad's server. You hear the phrase first, then build it from memory.
  // Each clip is fetched once per visit; if it can't be had, the phone's own voice says it instead.
  const clips = new Map(); let voice = null, voiceNo = 0;
  function clip(s) {
    if (!clips.has(s.text)) clips.set(s.text, fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: s.text, lang: s.lang.slice(0, 2), fixed: true }) })
      .then((r) => { if (!r.ok) throw 0; return r.blob(); }).then((b) => URL.createObjectURL(b)).catch(() => { setTimeout(() => clips.delete(s.text), 60000); return null; }));
    return clips.get(s.text);
  }
  async function speakLive(s) {
    if (window.RoboSfx?.muted) return;
    const n = ++voiceNo, url = await clip(s);
    if (n !== voiceNo || (state !== "play" && state !== "why")) return;   // the game moved on while the clip was loading
    if (!url) return speak(s);
    voice?.pause(); voice = new Audio(url);
    if (RADIO?.playing) RADIO.duck(true);
    const back = () => { if (state === "play") RADIO?.duck?.(false); };
    voice.onended = voice.onerror = back;
    voice.play().catch(() => { back(); speak(s); });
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
    let n = d.skin === "chat" ? 2 : 3, lane = 1, px = 0, hz = 0, py = 0, gate = null, wait = 0, scroll = 0, tilt = 0, boost = 0, crash = 0, drag = null;
    const roadW = (y) => lerp(W * 0.44, W * 0.98, (y - hz) / (py + 60 - hz));
    const laneX = (i, y) => W / 2 + (i + 0.5 - n / 2) * roadW(y) / n;
    const depthY = (p) => hz + (py - hz) * (0.25 * p + 0.75 * p * p);
    return {
      label: (i) => (n === 2 ? ["Left", "Right"] : ["Left", "Middle", "Right"])[i],
      resize() { hz = H * 0.12; py = H * 0.84; px = laneX(lane, py); },
      load(q, first) {
        n = q.opts.length; if (first) { lane = n === 2 ? 0 : 1; px = laneX(lane, py); }
        lane = Math.min(lane, n - 1);
        gate = { q, p: 0, dur: (n === 2 ? 8.5 : 7) * pace(), hit: -1 };
        wait = first ? 1.1 : 0.55;
        pad(n === 2 ? ["◀ Left", "Right ▶"] : ["◀", "▶"], (i) => this.steer(i === 0 ? -1 : 1));
      },
      clear() { gate = null; },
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
        const g = ctx.createLinearGradient(0, 0, 0, hz + 30); sk.sky.forEach((c, i) => g.addColorStop(i / (sk.sky.length - 1), c));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = sk.ground; ctx.fillRect(0, hz, W, H - hz);
        if (d.skin === "road") { ctx.fillStyle = "#FFE27A"; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(W * 0.78, hz - 2, H * 0.05, Math.PI, 0); ctx.fill(); ctx.globalAlpha = 1; }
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
        // roadside posts on the road skin
        if (d.skin === "road") for (let k = 0; k < 8; k++) {
          const p = (k / 8 + scroll * 0.5) % 1, y = depthY(p), s = 0.3 + p;
          [-1, 1].forEach((side) => { const x = W / 2 + side * (roadW(y) / 2 + 14 * s); ctx.fillStyle = "#0B3B22"; ctx.beginPath(); ctx.moveTo(x, y - 34 * s); ctx.lineTo(x - 11 * s, y); ctx.lineTo(x + 11 * s, y); ctx.fill(); });
        }
        // the gate row
        if (gate && wait <= 0) {
          const y = depthY(gate.p), sc = 0.56 + 0.44 * gate.p, rw = roadW(y), lw = rw / n;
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
            const f = fit(gate.q.opts[i], signW / sc - 14, signH / sc - 10, n === 2 ? 17 : 19, 10, 900);
            ctx.scale(sc, sc); textBlock(f, 0, 0, sk.signInk);
            ctx.restore();
          }
        }
        // the player
        const ty = py + (crash > 0 ? Math.sin(time * 60) * 4 * crash : 0);
        ctx.save(); ctx.translate(px, ty); ctx.rotate(tilt * 0.18 + (crash > 0 ? Math.sin(time * 40) * 0.2 * crash : 0));
        const look = getComputedStyle(document.documentElement).getPropertyValue("--gold").trim() || "#F5C518";
        if (boost > 0) { ctx.globalAlpha = boost; ctx.fillStyle = "#FFE066"; for (let i = -1; i <= 1; i++) ctx.fillRect(i * 10 - 2, 22, 4, 30 + Math.random() * 20); ctx.globalAlpha = 1; }
        if (sk.player === "car") {
          ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(0, 24, 30, 8, 0, 0, 7); ctx.fill();
          ctx.fillStyle = look; rrect(-26, -22, 52, 44, 10); ctx.fill();
          ctx.fillStyle = "#1B2A3A"; rrect(-19, -30, 38, 20, 7); ctx.fill();
          ctx.fillStyle = "#8FD3FF"; rrect(-15, -27, 30, 13, 4); ctx.fill();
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
        ctx.restore();
        if (gate && wait > 0) {   // "get ready": read the prompt
          ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = `900 15px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(R && R.i === 0 ? "Read the question above ↑" : "Next one…", W / 2, H * 0.36);
        }
      },
    };
  }

  // ======================= mechanic 2b: highway (Analogy Lanes) =======================
  // Its own mechanic, so Time Warp and Tense Dash keep the plain lanes above. Traffic flows past without a break;
  // low barriers are jumped (swipe up, ↑ or the Jump button); coins trace the safe path; dodges and hops fill a nitro bar.
  // Every row of obstacles leaves at least one free lane that is one step from the last one, so a run can always be driven.
  function Highway(d) {
    const n = 3, NMAX = 6, TRAFFIC = ["#3FA9F5", "#C084FC", "#E8EAF0", "#34D399", "#FB7185"];
    let lane = 1, px = 0, hz = 0, py = 0, gate = null, curQ = null, wait = 0, scroll = 0, tilt = 0, boost = 0, crash = 0, drag = null;
    let fresh = true, items = [], clk = 0, nextArr = 0, safe = 1, lastDur = 7, jumpT = 0, nitro = 0, nitroT = 0, rowN = 0, lastBarrier = -9;
    let lastChange = { t: -9, from: 1 }, seenJump = !!store().seenJump, hintT = 0, skyline = null;
    let camX = 0, camY = 0, camRoll = 0, camZ = 1, prevPx = 0, joy = 0;
    const prog = () => (R ? clamp(R.right / R.qs.length, 0, 1) : 0);
    const roadW = (y) => lerp(W * 0.6, W * 0.98, (y - hz) / (py + 60 - hz));
    const laneX = (i, y) => W / 2 + (i + 0.5 - n / 2) * roadW(y) / n;
    const depthY = (p) => hz + (py - hz) * (0.25 * p + 0.75 * p * p);
    const mixHex = (a, b, t) => { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16); const ch = (sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };
    const hexOf = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#F5C518");
    const air = () => jumpT > 0.12 && jumpT < 0.88;
    const jumpH = () => (jumpT > 0 ? Math.sin(jumpT * Math.PI) * 34 : 0);

    // ---------------- planning: a never-ending road of rows ----------------
    function addItem(kind, ln, arrive, v, extra) {
      items.push(Object.assign({ kind, lane: ln, v, t0: arrive - 0.94 * lastDur / v, p: -1, done: false, jump: kind === "barrier" }, extra || {}));
    }
    function planRow(limit) {
      const dur = lastDur, t = prog(), gap = Math.max(1.05, 0.22 * dur);
      const A = nextArr + gap, nc = 3 + (Math.random() < 0.5 ? 1 : 0), end = A + 0.5 + (nc - 1) * 0.2;
      if (end > limit) return false;
      let ns = clamp(safe + pick([-1, 0, 0, 1]), 0, 2);
      // no cones: a row is open road (coins only), one car, two cars, or a low barrier to hop. There is always a free lane.
      const early = !R || R.right < 1;
      const w = [["clear", rowN === 0 ? 100 : early ? 55 : 35], ["traffic", rowN === 0 ? 0 : early ? 45 : 35], ["double", R && R.right >= 3 ? 14 + 20 * t : 0], ["barrier", R && R.right >= 2 && rowN - lastBarrier >= 3 ? 16 : 0]];
      let tot = 0; w.forEach((x) => (tot += x[1]));
      let r = Math.random() * tot, kind = "clear"; for (const [k, v] of w) { if ((r -= v) < 0) { kind = k; break; } }
      if (kind === "barrier") ns = safe;
      const others = [0, 1, 2].filter((l) => l !== ns);
      const car = (ln) => addItem("car", ln, A, 0.9, { col: pick(TRAFFIC), plate: pick(["RD-7", "AN-1", "GO-5", "L8R", "ZOOM"]) });
      if (kind === "traffic") car(pick(others));
      else if (kind === "double") { car(others[0]); car(others[1]); }
      else if (kind === "barrier") { for (let l = 0; l < 3; l++) addItem("barrier", l, A, 1); lastBarrier = rowN; }
      // coins trace the way from this row's free lane to the next one (so the coins show you where to go)
      const nxt = kind === "barrier" ? safe : clamp(ns + pick([-1, 0, 1]), 0, 2);
      for (let i = 0; i < nc; i++) addItem("coin", Math.round(lerp(ns, nxt, i / (nc - 1))), A + 0.5 + i * 0.2, 1);
      if (Math.random() < 0.14 && nitroT <= 0) addItem("bolt", nxt, A + 0.5 + nc * 0.2, 1);
      nextArr = end; safe = kind === "barrier" ? ns : nxt; rowN++;
      return true;
    }
    const addNitro = (k) => {
      if (nitroT > 0) return;
      nitro = Math.min(NMAX, nitro + k);
      if (nitro >= NMAX) { nitro = 0; nitroT = 4.5; floatText(px, py - 90, "NITRO!", "#7DF3FF"); sfx("streak"); sfx("premium"); buzz([20, 30, 20]); try { RADIO?.setEnergy?.(1); } catch {} }
    };

    // ---------------- drawing helpers ----------------
    // the car, seen from behind. Unit space: about 66 wide, centred on the body.
    function carRear(x, y, w, o) {
      const s = w / 66, body = hexOf(o.body), hi = mixHex(body, "#ffffff", 0.38), lo = mixHex(body, "#000000", 0.38);
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.fillStyle = "#101018"; rrect(-34, 4, 9, 23, 3); ctx.fill(); rrect(25, 4, 9, 23, 3); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.14)"; ctx.fillRect(-32, 6, 2, 19); ctx.fillRect(27, 6, 2, 19);
      let g = ctx.createLinearGradient(0, -2, 0, 27); g.addColorStop(0, hi); g.addColorStop(0.35, body); g.addColorStop(1, lo);
      ctx.fillStyle = g; rrect(-31, -2, 62, 29, 9); ctx.fill();
      g = ctx.createLinearGradient(0, -27, 0, 2); g.addColorStop(0, hi); g.addColorStop(1, body);
      ctx.fillStyle = g; rrect(-21, -27, 42, 31, 11); ctx.fill();
      ctx.fillStyle = lo; rrect(-26, -13, 6, 5, 2); ctx.fill(); rrect(20, -13, 6, 5, 2); ctx.fill();
      g = ctx.createLinearGradient(0, -23, 0, -4); g.addColorStop(0, "#9be2ff"); g.addColorStop(1, "#2a5784");
      ctx.fillStyle = g; rrect(-16.5, -23.5, 33, 19.5, 6); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.26)"; ctx.beginPath(); ctx.moveTo(-12, -22.5); ctx.lineTo(-2, -22.5); ctx.lineTo(-9, -5); ctx.lineTo(-16, -5); ctx.closePath(); ctx.fill();
      if (o.face) {   // Dad at the wheel, big: eyes, brows, a real smile, shades when cool, a fist pump on a win
        const m = o.face.mood, cool = o.face.cool, jy = o.face.joy || 0;
        const hy = -13.2 + (jy > 0 ? Math.sin(jy * 22) * 1.4 * Math.min(1, jy) : 0) + (m === "ouch" ? Math.sin(time * 55) * 1 : 0);
        if (jy > 0) {
          const lift = 9 * Math.min(1, jy * 2.2);
          ctx.strokeStyle = "#F6C9A0"; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(19, -8); ctx.lineTo(26, -17 - lift); ctx.stroke(); ctx.lineCap = "butt";
          ctx.fillStyle = "#F6C9A0"; ctx.beginPath(); ctx.arc(26, -20 - lift, 3.6, 0, 7); ctx.fill();
        }
        ctx.fillStyle = "#F6C9A0"; ctx.beginPath(); ctx.arc(0, hy, 9.1, 0, 7); ctx.fill();
        ctx.fillStyle = "#3A2A1A"; ctx.beginPath(); ctx.arc(0, hy - 1.2, 9.2, Math.PI * 1.04, Math.PI * 1.96); ctx.fill();
        if (m === "happy") { ctx.fillStyle = "rgba(255,120,120,.35)"; ctx.beginPath(); ctx.arc(-5.6, hy + 3.2, 2, 0, 7); ctx.arc(5.6, hy + 3.2, 2, 0, 7); ctx.fill(); }
        if (cool) { ctx.fillStyle = "#0c0c12"; rrect(-8, hy - 3.6, 7, 4.6, 1.8); ctx.fill(); rrect(1, hy - 3.6, 7, 4.6, 1.8); ctx.fill(); ctx.fillRect(-1.2, hy - 2.6, 2.4, 1.2); ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(-6.6, hy - 3, 2.6, 1); ctx.fillRect(2.6, hy - 3, 2.6, 1); }
        else if (m === "ouch") { ctx.strokeStyle = "#222"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-6, hy - 3); ctx.lineTo(-2.4, hy - 1); ctx.moveTo(-6, hy + 0.2); ctx.lineTo(-2.4, hy - 1.8); ctx.moveTo(6, hy - 3); ctx.lineTo(2.4, hy - 1); ctx.moveTo(6, hy + 0.2); ctx.lineTo(2.4, hy - 1.8); ctx.stroke(); }
        else { const ry = m === "happy" ? 2.1 : 2.6; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(-3.8, hy - 1.6, 2.5, ry, 0, 0, 7); ctx.ellipse(3.8, hy - 1.6, 2.5, ry, 0, 0, 7); ctx.fill(); ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(-3.8, hy - 1.4, 1.3, 0, 7); ctx.arc(3.8, hy - 1.4, 1.3, 0, 7); ctx.fill(); }
        if (!cool) { const by = hy - (m === "happy" ? 6.2 : 5.4), o1 = m === "ouch" ? 1.4 : 0, o2 = m === "ouch" ? -0.6 : 0; ctx.strokeStyle = "#3A2A1A"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-6.4, by + o1); ctx.lineTo(-1.8, by + o2); ctx.moveTo(6.4, by + o1); ctx.lineTo(1.8, by + o2); ctx.stroke(); }
        ctx.strokeStyle = "#7A2E1D"; ctx.fillStyle = "#7A2E1D"; ctx.lineWidth = 1.4;
        if (m === "happy") { ctx.beginPath(); ctx.arc(0, hy + 2.6, 4.2, Math.PI * 0.12, Math.PI * 0.88); if (jy > 0) { ctx.closePath(); ctx.fillStyle = "#5A1A12"; ctx.fill(); } ctx.stroke(); }
        else if (m === "ouch") { ctx.beginPath(); ctx.ellipse(0, hy + 5.6, 2.2, 2.9, 0, 0, 7); ctx.fill(); }
        else { ctx.beginPath(); ctx.moveTo(-2.6, hy + 5.4); ctx.lineTo(2.6, hy + 5.4); ctx.stroke(); }
      }
      ctx.fillStyle = lo; rrect(-29, -4, 58, 5.5, 2.7); ctx.fill(); ctx.fillStyle = "#0e0e14"; ctx.fillRect(-23, -1, 3, 4); ctx.fillRect(20, -1, 3, 4);
      const gl = o.glow == null ? 0.6 : o.glow;
      ctx.shadowColor = "rgba(255,40,70,.95)"; ctx.shadowBlur = 6 + 16 * gl;
      g = ctx.createLinearGradient(0, 6, 0, 15); g.addColorStop(0, "#ff7a8a"); g.addColorStop(1, "#c1122f");
      ctx.fillStyle = g; rrect(-30, 6, 18, 9, 3); ctx.fill(); rrect(12, 6, 18, 9, 3); ctx.fill();
      ctx.fillStyle = "#ff3050"; ctx.fillRect(-12, 9.6, 24, 2.2);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#14141c"; rrect(-27, 18, 54, 7.5, 3); ctx.fill();
      ctx.fillStyle = "#f6f6ee"; rrect(-10, 14.2, 20, 8.5, 1.6); ctx.fill();
      ctx.fillStyle = "#1b1b24"; ctx.font = `900 6.6px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(o.plate || "DAD", 0, 18.7);
      ctx.fillStyle = "#6b6f7a"; ctx.beginPath(); ctx.arc(-18, 25, 2.7, 0, 7); ctx.arc(18, 25, 2.7, 0, 7); ctx.fill();
      ctx.fillStyle = "#0a0a0e"; ctx.beginPath(); ctx.arc(-18, 25, 1.6, 0, 7); ctx.arc(18, 25, 1.6, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.42)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-25, 2); ctx.quadraticCurveTo(0, -3, 25, 2); ctx.stroke();
      if (o.flame) {   // nitro
        for (const fx of [-18, 18]) {
          const len = 16 + o.flame * 18 + Math.sin(time * 50 + fx) * 5, fg = ctx.createLinearGradient(0, 26, 0, 26 + len);
          fg.addColorStop(0, "#ffffff"); fg.addColorStop(0.35, "#7DF3FF"); fg.addColorStop(1, "rgba(60,120,255,0)");
          ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(fx - 4, 26); ctx.lineTo(fx + 4, 26); ctx.lineTo(fx, 26 + len); ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
    }
    const shadow = (x, y, w, a) => { ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.beginPath(); ctx.ellipse(x, y, w * 0.55, w * 0.12, 0, 0, 7); ctx.fill(); };
    function palm(x, y, s, col) {
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, 5 * s); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 8 * s, y - 40 * s, x + 4 * s, y - 78 * s); ctx.stroke();
      const tx = x + 4 * s, ty = y - 78 * s; ctx.lineWidth = Math.max(1, 3 * s);
      for (let i = 0; i < 6; i++) { const a = -Math.PI * 0.95 + i * Math.PI * 0.38; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + Math.cos(a) * 22 * s, ty + Math.sin(a) * 18 * s - 8 * s, tx + Math.cos(a) * 36 * s, ty + Math.sin(a) * 26 * s + 12 * s); ctx.stroke(); }
      ctx.lineCap = "butt";
    }
    function lamp(x, y, s, t) {
      ctx.strokeStyle = "#1b1030"; ctx.lineWidth = Math.max(1.5, 4 * s);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 70 * s); ctx.stroke();
      const gx = x, gy = y - 72 * s, g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 38 * s);
      g.addColorStop(0, `rgba(255,214,120,${0.55 * t})`); g.addColorStop(1, "rgba(255,214,120,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, gy, 38 * s, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffe8a8"; ctx.beginPath(); ctx.arc(gx, gy, Math.max(1.5, 4 * s), 0, 7); ctx.fill();
    }
    function ridge(base, amp, f1, f2, ph, shift, top, bot, rim) {
      const pts = []; for (let x = -60; x <= W + 66; x += 6) { const u = x - shift; pts.push([x, hz - base - amp * (0.55 + 0.45 * Math.sin(u * f1 + ph)) - amp * 0.35 * Math.sin(u * f2 + ph * 2)]); }
      const g = ctx.createLinearGradient(0, hz - base - amp * 1.4, 0, hz); g.addColorStop(0, top); g.addColorStop(1, bot);
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-60, hz); pts.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.lineTo(W + 66, hz); ctx.closePath(); ctx.fill();
      if (rim) { ctx.strokeStyle = rim; ctx.lineWidth = 1.5; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    }
    function buildSkyline() {
      let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      skyline = []; let x = -10;
      while (x < 1.2) { const w = 0.03 + rnd() * 0.04, h = 0.1 + rnd() * 0.24; skyline.push({ x, w, h, win: Array.from({ length: 40 }, () => rnd() < 0.55) }); x += w + rnd() * 0.012; }
    }
    function drawBackdrop(t, off) {
      // sky
      const sg = ctx.createLinearGradient(0, 0, 0, hz);
      sg.addColorStop(0, mixHex("#1d0b4f", "#05061a", t)); sg.addColorStop(0.55, mixHex("#b0246f", "#1a1050", t)); sg.addColorStop(1, mixHex("#ff9a3d", "#5a2a8a", t));
      ctx.fillStyle = sg; ctx.fillRect(-60, -60, W + 120, hz + 61);
      ctx.save(); ctx.beginPath(); ctx.rect(-60, -60, W + 120, hz + 60); ctx.clip();
      if (t > 0.25) { ctx.fillStyle = "#fff"; for (const s of stars) { ctx.globalAlpha = Math.min(1, (t - 0.25) * 1.3) * (0.4 + 0.6 * Math.abs(Math.sin(time * 1.6 + s.x * 40))); ctx.fillRect(s.x * W, s.y * (hz - 20), 1.6, 1.6); } ctx.globalAlpha = 1; }
      // striped sun that sinks as the run goes on, with a glow
      const r = Math.min(W, H) * 0.14, cx = W * 0.5 - off * 0.02, cy = hz - r * 0.12 + t * r * 1.3;
      let g = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2.1); g.addColorStop(0, `rgba(255,110,190,${0.5 * (1 - t * 0.6)})`); g.addColorStop(1, "rgba(255,110,190,0)");
      ctx.fillStyle = g; ctx.fillRect(-60, 0, W + 120, hz);
      ctx.save(); ctx.beginPath(); ctx.rect(cx - r, cy - r, 2 * r, r * 1.06);
      for (let i = 0; i < 5; i++) { const a = cy + r * (0.05 + 0.17 * i) + r * (0.035 + 0.02 * i), b = cy + r * (0.05 + 0.17 * (i + 1)); if (b > a) ctx.rect(cx - r, a, 2 * r, b - a); }
      ctx.clip(); g = ctx.createLinearGradient(0, cy - r, 0, cy + r); g.addColorStop(0, "#ffe45e"); g.addColorStop(1, "#ff3f8a");
      ctx.globalAlpha = 1 - t * 0.55; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.restore();
      ctx.globalAlpha = 1;
      if (t > 0.4) { ctx.globalAlpha = Math.min(1, (t - 0.4) * 1.8); ctx.fillStyle = "#F3F0FF"; ctx.beginPath(); ctx.arc(W * 0.17 - off * 0.02, hz * 0.62, r * 0.32, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      // mountains with a glowing rim, then the city
      ridge(8, hz * 0.34, 0.011, 0.029, 1.3, -off * 0.04, mixHex("#7a2fa0", "#241a5c", t), mixHex("#3a1670", "#0e0a30", t), `rgba(255,120,210,${0.55 - 0.25 * t})`);
      if (!skyline) buildSkyline();
      const bodyC = mixHex("#3a1f6b", "#0b0820", t), litC = `rgba(255,216,107,${0.25 + 0.7 * t})`;
      for (const b of skyline) {
        const bx = b.x * W - off * 0.1, bw = b.w * W, bh = b.h * hz;
        if (bx > W || bx + bw < 0) continue;
        ctx.fillStyle = bodyC; ctx.fillRect(bx, hz - bh, bw, bh);
        ctx.fillStyle = litC; let k = 0;
        for (let wy = hz - bh + 3; wy < hz - 3; wy += 6) for (let wx = bx + 2; wx < bx + bw - 2; wx += 5) { if (b.win[k++ % 40]) ctx.fillRect(wx, wy, 2, 3); }
      }
      ridge(0, hz * 0.2, 0.019, 0.044, 0.4, -off * 0.09, mixHex("#4a1f78", "#150f3e", t), mixHex("#221048", "#080620", t), `rgba(120,220,255,${0.3 + 0.2 * t})`);
      ctx.restore();
    }
    function drawGround(t, off) {
      const gg = ctx.createLinearGradient(0, hz, 0, H); gg.addColorStop(0, mixHex("#3a1470", "#120a3a", t)); gg.addColorStop(1, mixHex("#1b0b45", "#070420", t));
      ctx.fillStyle = gg; ctx.fillRect(-60, hz, W + 120, H - hz + 80);
      // a neon grid that streams toward you
      const gc = t > 0.5 ? "125,243,255" : "255,90,200";
      ctx.lineWidth = 1; ctx.strokeStyle = `rgba(${gc},.28)`; ctx.beginPath();
      for (let i = -6; i <= 14; i++) { ctx.moveTo(W / 2 + (i - 4) * 8 - off * 0.05, hz); ctx.lineTo(W * (i / 8) - off * 0.2, H + 10); }
      ctx.stroke();
      for (let k = 0; k < 14; k++) { const p = (k + (scroll % 1)) / 14, y = depthY(p); ctx.strokeStyle = `rgba(${gc},${0.1 + 0.3 * p})`; ctx.beginPath(); ctx.moveTo(-60, y); ctx.lineTo(W + 60, y); ctx.stroke(); }
    }
    function drawRoad(t) {
      const bot = H + 40, tl = W / 2 - roadW(hz) / 2, tr = W / 2 + roadW(hz) / 2, bl = W / 2 - roadW(bot) / 2, br = W / 2 + roadW(bot) / 2;
      const rg = ctx.createLinearGradient(0, hz, 0, H); rg.addColorStop(0, mixHex("#3a3466", "#1a1636", t)); rg.addColorStop(1, mixHex("#201c3c", "#0e0b22", t));
      ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(tl, hz); ctx.lineTo(tr, hz); ctx.lineTo(br, bot); ctx.lineTo(bl, bot); ctx.closePath(); ctx.fill();
      // rumble strips along both edges
      for (let k = 0; k < 16; k++) {
        const p0 = (k + (scroll * 1.5 % 1)) / 16, p1 = Math.min(1.2, p0 + 1 / 16), y0 = depthY(p0), y1 = depthY(p1); if (p0 < 0) continue;
        ctx.fillStyle = (k + Math.floor(scroll * 1.5)) % 2 ? "#ff3d6e" : "#f4f0ff";
        for (const sd of [-1, 1]) { const e0 = W / 2 + sd * roadW(y0) / 2, e1 = W / 2 + sd * roadW(y1) / 2, w0 = roadW(y0) * 0.035, w1 = roadW(y1) * 0.035; ctx.beginPath(); ctx.moveTo(e0, y0); ctx.lineTo(e0 - sd * w0, y0); ctx.lineTo(e1 - sd * w1, y1); ctx.lineTo(e1, y1); ctx.closePath(); ctx.fill(); }
      }
      ctx.shadowColor = t > 0.5 ? "#7DF3FF" : "#ff4fd8"; ctx.shadowBlur = 10; ctx.strokeStyle = t > 0.5 ? "#7DF3FF" : "#ff7ae0"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(tl, hz); ctx.lineTo(bl, bot); ctx.moveTo(tr, hz); ctx.lineTo(br, bot); ctx.stroke(); ctx.shadowBlur = 0;
      ctx.strokeStyle = "#FFE9C7";
      for (let i = 1; i < n; i++) for (let k = 0; k < 14; k++) {
        const p0 = (k + (scroll % 1)) / 14, p1 = p0 + 0.03; if (p1 > 1.1) continue;
        const y0 = depthY(p0), y1 = depthY(Math.min(p1, 1.15)), x0 = W / 2 + (i - n / 2) * roadW(y0) / n, x1 = W / 2 + (i - n / 2) * roadW(y1) / n;
        ctx.globalAlpha = 0.3 + 0.7 * p0; ctx.lineWidth = 1 + 3 * p0; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const ya = py - 110, yb = py + 54, wl = (y) => W / 2 + (lane - n / 2) * roadW(y) / n;   // a soft glow on your lane
      ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.beginPath(); ctx.moveTo(wl(ya), ya); ctx.lineTo(wl(ya) + roadW(ya) / n, ya); ctx.lineTo(wl(yb) + roadW(yb) / n, yb); ctx.lineTo(wl(yb), yb); ctx.closePath(); ctx.fill();
    }
    function drawProps(t) {
      const col = mixHex("#0d2a3a", "#05040e", t);
      for (let k = 0; k < 7; k++) {
        const p = (k / 7 + scroll * 0.5) % 1, y = depthY(p), s = 0.28 + 0.95 * p;
        for (const sd of [-1, 1]) { const x = W / 2 + sd * (roadW(y) / 2 + 46 * s); if ((k + (sd > 0 ? 1 : 0)) % 2 && t > 0.35) lamp(x, y, s, t); else palm(x, y, s, col); }
      }
    }
    function drawItem(it) {
      const p = Math.min(it.p, 1.2), y = depthY(p), lw = roadW(y) / n, x = laneX(it.lane, y), u = lw * 0.2;
      if (it.kind === "barrier") {
        const bw = lw * 0.88, bh = u * 1.5; shadow(x, y, bw, 0.3);
        ctx.fillStyle = "#2a2a34"; ctx.fillRect(x - bw * 0.42, y - bh, bw * 0.06, bh); ctx.fillRect(x + bw * 0.36, y - bh, bw * 0.06, bh);
        ctx.save(); ctx.beginPath(); ctx.rect(x - bw / 2, y - bh * 1.05, bw, bh * 0.55); ctx.clip();
        for (let i = -2; i < 10; i++) { ctx.fillStyle = i % 2 ? "#FFD23F" : "#1b1b22"; ctx.beginPath(); const sx = x - bw / 2 + i * bw / 8; ctx.moveTo(sx, y - bh * 1.05); ctx.lineTo(sx + bw / 8, y - bh * 1.05); ctx.lineTo(sx + bw / 8 - bh * 0.3, y - bh * 0.5); ctx.lineTo(sx - bh * 0.3, y - bh * 0.5); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      } else if (it.kind === "car") {
        const w = lw * 0.55; shadow(x, y, w * 1.05, 0.4); carRear(x, y - w * 0.36, w, { body: it.col, glow: 0.9, plate: it.plate });
      } else if (it.kind === "coin") {
        const sq = Math.abs(Math.cos(time * 5 + it.lane * 2 + it.t0)), r = u * 0.95;
        ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(x, y, r * 0.8, r * 0.22, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#FFD84D"; ctx.beginPath(); ctx.ellipse(x, y - r * 1.25, r * (0.25 + 0.75 * sq), r, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = "#B8860B"; ctx.lineWidth = Math.max(1, r * 0.18); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.ellipse(x - r * 0.25 * sq, y - r * 1.6, r * 0.12, r * 0.35, 0, 0, 7); ctx.fill();
      } else {   // bolt
        const r = u * 1.3, gy = y - r * 1.3 + Math.sin(time * 4) * 3, g = ctx.createRadialGradient(x, gy, 0, x, gy, r * 2);
        g.addColorStop(0, "rgba(125,243,255,.75)"); g.addColorStop(1, "rgba(125,243,255,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, gy, r * 2, 0, 7); ctx.fill();
        ctx.fillStyle = "#0c2a44"; ctx.beginPath(); ctx.arc(x, gy, r, 0, 7); ctx.fill(); ctx.strokeStyle = "#7DF3FF"; ctx.lineWidth = Math.max(1.5, r * 0.15); ctx.stroke();
        ctx.fillStyle = "#FFE066"; ctx.beginPath(); ctx.moveTo(x + r * 0.15, gy - r * 0.7); ctx.lineTo(x - r * 0.45, gy + r * 0.1); ctx.lineTo(x - r * 0.02, gy + r * 0.1); ctx.lineTo(x - r * 0.18, gy + r * 0.72); ctx.lineTo(x + r * 0.46, gy - r * 0.15); ctx.lineTo(x + r * 0.03, gy - r * 0.15); ctx.closePath(); ctx.fill();
      }
    }
    // ---- glowing answer gates: two light pillars, an arch, a shimmering veil and the word on a glass plate ----
    const rgba = (hex, a) => { const v = parseInt(hex.slice(1), 16); return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`; };
    const GATE_TINT = ["#19D3C5", "#B58CFF", "#FFB454"];   // fixed per lane, so colour never hints at the answer
    function drawGate() {
      const y = depthY(gate.p), lw = roadW(y) / n, lwRef = roadW(py) / n, k = lw / lwRef;
      const refW = lwRef * 0.9, refH = Math.min(H * 0.27, 150), gw = refW * k, gh = refH * k;
      const hit = gate.hit >= 0, since = hit ? Math.max(0, time - (gate.hitAt || 0)) : 0, near = clamp((gate.p - 0.5) / 0.45, 0, 1);
      if (!gate.fits) gate.fits = gate.q.opts.map((o) => fit(o, refW * 0.94 - 14, refH * 0.46 - 8, 24, 10, 900));
      for (let i = 0; i < n; i++) {
        const x = W / 2 + (i + 0.5 - n / 2) * lw, isOk = i === gate.q.ok, picked = i === gate.hit, aimed = !hit && i === lane;
        let col = gate.q.boss ? "#FFD84D" : GATE_TINT[i % 3], hot = 0.5 + 0.4 * near;   // the gates wake up as they near you
        if (hit && isOk) { col = "#5EEA9A"; hot = 1.5; }
        else if (hit && picked) { col = "#FF5A6E"; hot = 0.8 + 0.5 * Math.abs(Math.sin(since * 40)); }
        else if (hit) hot = 0.3;
        if (aimed) hot += 0.35 + 0.12 * Math.sin(time * 9);   // the gate you are lined up with glows brighter
        const a = clamp(hot, 0, 1.6), glow = glowSprite(col);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = clamp(0.5 * a, 0, 1); ctx.drawImage(glow, x - gw * 0.75, y - gw * 0.2, gw * 1.5, gw * 0.4);   // pool of light on the road
        const vg = ctx.createLinearGradient(0, y - gh, 0, y); vg.addColorStop(0, rgba(col, 0.02)); vg.addColorStop(1, rgba(col, clamp(0.38 * a, 0, 0.6)));
        ctx.globalAlpha = 1; ctx.fillStyle = vg; ctx.fillRect(x - gw / 2, y - gh, gw, gh);   // the veil
        ctx.fillStyle = rgba(col, clamp(0.28 * a, 0, 0.5));
        for (let b = 0; b < 3; b++) { const t = (time * 0.55 + b / 3 + i * 0.21) % 1; ctx.fillRect(x - gw / 2, y - t * gh, gw, 2.2 * k); }   // shimmer rising through it
        ctx.globalAlpha = clamp(0.55 * a, 0, 1);
        ctx.drawImage(glow, x - gw / 2 - 18 * k, y - gh - 12 * k, 36 * k, gh + 24 * k); ctx.drawImage(glow, x + gw / 2 - 18 * k, y - gh - 12 * k, 36 * k, gh + 24 * k); ctx.drawImage(glow, x - gw / 2, y - gh - 22 * k, gw, 44 * k);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
        ctx.strokeStyle = rgba(col, 0.95); ctx.lineWidth = Math.max(2, 5 * k); ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x - gw / 2, y); ctx.lineTo(x - gw / 2, y - gh); ctx.ellipse(x, y - gh, gw / 2, gh * 0.15, 0, Math.PI, Math.PI * 2); ctx.lineTo(x + gw / 2, y); ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = Math.max(1, 1.8 * k); ctx.stroke(); ctx.lineCap = "butt";
        const pcy = y - gh * 0.6, pw = refW * 0.94 * k, ph = refH * 0.46 * k;   // the word, on a glass plate
        if (!hit) keepOut.push({ x: x - pw / 2, y: pcy - ph / 2, w: pw, h: ph });
        ctx.fillStyle = hit && isOk ? "rgba(8,48,30,.92)" : "rgba(10,8,32,.8)"; rrect(x - pw / 2, pcy - ph / 2, pw, ph, 12 * k); ctx.fill();
        ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = Math.max(1.5, 2.2 * k); ctx.stroke();
        ctx.save(); ctx.translate(x, pcy); ctx.scale(k, k); textBlock(gate.fits[i], 0, 0, hit && isOk ? "#E8FFF2" : "#FFF6D6"); ctx.restore();
        if (hit && isOk && since < 0.8) {   // a column of light rises out of the right gate
          const q = since / 0.8, hh = gh * (1.6 + 2 * q), rg = ctx.createLinearGradient(0, y, 0, y - hh); rg.addColorStop(0, rgba("#FFE27A", 0.6 * (1 - q))); rg.addColorStop(1, rgba("#FFE27A", 0));
          ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = rg; const rw = gw * (0.5 + 0.9 * q); ctx.fillRect(x - rw / 2, y - hh, rw, hh);
        }
        ctx.restore();
      }
    }

    const api = {
      label: (i) => ["Left", "Middle", "Right"][i],
      resize() { hz = H * 0.3; py = H * 0.84; px = laneX(lane, py); },
      load(q, first) {
        if (first) { lane = 1; px = laneX(lane, py); }
        curQ = q;
        const dur = 7 * pace(); lastDur = dur;
        if (first || fresh) { fresh = false; wait = first ? 1.1 : 0.7; nextArr = clk + 1.2; safe = lane; }
        // the signs arrive after the rows that are already on the road, with a clear stretch before them
        const G = Math.max(nextArr + 1.2, clk + dur + 0.25);
        while (planRow(G - 1.0)) {}
        gate = { q, p: 0, dur, hit: -1, t0: G - dur, G };
        const tw = q.rematch || q.again ? ["Rematch!", "#FF9F43"] : q.boss ? ["👑 Boss gate!", "#FFD84D"] : q.fmt === "link" ? ["Which link?", "#C9B8FF"] : q.fmt === "flip" ? ["Flipped!", "#7DF3FF"] : null;
        if (tw && !first) setTimeout(() => { if (state === "play" && gate && gate.q === q) { floatText(W / 2, H * 0.42, tw[0], tw[1], true); sfx("tap"); } }, 250);
        nextArr = G + 1.0; safe = clamp(safe, 0, 2);
        pad(["◀", "▲ Jump", "▶"], (i) => (i === 0 ? this.steer(-1) : i === 2 ? this.steer(1) : this.jump()));
      },
      clear() { gate = null; items = []; nextArr = clk + 1.2; fresh = true; },
      steer(dir) {
        if (state !== "play") return;
        const nl = clamp(lane + dir, 0, n - 1); if (nl === lane) return;
        lastChange = { t: clk, from: lane }; lane = nl; tilt = dir; sfx("slide");
      },
      jump() {
        if (state !== "play" || jumpT > 0) return;
        jumpT = 0.0001; sfx("tilePlace"); if (!seenJump) { seenJump = true; const s = store(); s.seenJump = 1; saveStore(s); }
      },
      key(e) {
        if (["ArrowLeft", "a", "A"].includes(e.key)) { e.preventDefault(); this.steer(-1); }
        else if (["ArrowRight", "d", "D"].includes(e.key)) { e.preventDefault(); this.steer(1); }
        else if (["ArrowUp", "w", "W", " "].includes(e.key)) { e.preventDefault(); this.jump(); }
        else if (/^[1-3]$/.test(e.key)) { e.preventDefault(); const t = +e.key - 1; if (t !== lane) { lastChange = { t: clk, from: lane }; tilt = t > lane ? 1 : -1; lane = t; sfx("slide"); } }
      },
      down(x, y) { drag = { x, y }; },
      move() {},
      up(x, y) {
        if (!drag) return; const dx = x - drag.x, dy = y - drag.y; drag = null;
        if (dy < -30 && -dy > Math.abs(dx)) return this.jump();
        if (Math.abs(dx) > 26) return this.steer(dx < 0 ? -1 : 1);
        this.steer(x < W / 2 ? -1 : 1);
      },
      hitItem(it) {
        const x = laneX(it.lane, py);
        if (it.kind === "coin") {
          it.p = 9; sfx("xp"); sparkle(x, py - 24, "#FFD84D", 10, 170, { up: true });
          R.coins = Math.min(8, R.coins + (nitroT > 0 ? 2 : 1));
          if (R.coins >= 8 && !R.shield) { R.coins = 0; R.shield = true; floatText(x, py - 85, "Shield!", "#8FD3FF"); sfx("streak"); ring(x, py - 30, "#8FD3FF", 110); sparkle(x, py - 30, "#8FD3FF", 22, 280); }
        } else if (it.kind === "bolt") {
          it.p = 9; burst(x, py - 30, "#7DF3FF", 22, 260); addNitro(NMAX);
        } else if (nitroT > 0) {
          it.p = 9; burst(x, py - 24, "#FFB347", 24, 320); shake = Math.max(shake, 5); floatText(x, py - 70, pick(["SMASH!", "BOOM!", "CRUNCH!"]), "#FFD166");
        } else if (air() && it.jump) {
          floatText(x, py - 80, "Hop!", "#7DF3FF"); sfx("tilePick"); addNitro(1);
        } else if (R.shield) {
          R.shield = false; burst(x, py - 24, "#8FD3FF", 22, 240); floatText(x, py - 75, "Shield used", "#8FD3FF"); sfx("pass");
        } else {
          R.streak = 0; hud(); crash = 0.5; shake = 9; burst(x, py - 24, "#FF9F43", 20, 240); floatText(x, py - 75, "Bump!", "#FF9F43"); sfx("invalid"); buzz(25);
        }
      },
      update(dt) {
        const dur = gate ? gate.dur : lastDur;
        scroll += dt * (0.8 + 6 / dur) * (1 + boost * 2) * (nitroT > 0 ? 1.9 : 1);
        boost = Math.max(0, boost - dt); crash = Math.max(0, crash - dt); tilt *= Math.pow(0.002, dt);
        px = lerp(px, laneX(lane, py), 1 - Math.pow(0.0001, dt));
        {   // camera: follows you a little, leans into the turn, punches in on a win
          const vx = dt > 0 ? (px - prevPx) / dt : 0; prevPx = px;
          camX = lerp(camX, (px - W / 2) * 0.1, 1 - Math.pow(0.04, dt));
          camRoll = lerp(camRoll, clamp(-vx * 0.00009, -0.03, 0.03), 1 - Math.pow(0.001, dt));
          camZ = lerp(camZ, 1 + Math.min(R ? R.streak : 0, 8) * 0.004 + (nitroT > 0 ? 0.03 : 0) + (boost > 0 ? 0.045 * (boost / 0.6) : 0) - (crash > 0.4 ? 0.025 : 0), 1 - Math.pow(0.002, dt));
          camY = lerp(camY, boost > 0 ? 6 * (boost / 0.6) : 0, 1 - Math.pow(0.01, dt));
          joy = Math.max(0, joy - dt);
        }
        if (jumpT > 0) { jumpT += dt / 0.7; if (jumpT >= 1) jumpT = 0; }
        if (nitroT > 0) { nitroT -= dt; if (nitroT <= 0) { nitroT = 0; try { RADIO?.setEnergy?.(clamp(0.25 + R.streak * 0.12, 0, 1)); } catch {} } }
        if (wait > 0) { wait -= dt; return; }
        clk += dt;
        while (nextArr < clk + 0.94 * dur + 0.4) planRow(Infinity);
        for (const it of items) {
          if (it.p < 0) { if (clk < it.t0) continue; it.p = (clk - it.t0) * it.v / dur; }
          else it.p += dt * it.v / dur;
          if (!it.done && it.p >= 0.94 && it.p < 5) {
            it.done = true;
            const near = Math.abs(px - laneX(it.lane, py)) < roadW(py) / n * 0.38, magnet = nitroT > 0 && it.kind === "coin" && Math.abs(it.lane - lane) <= 1;
            if (near || magnet) this.hitItem(it);
            else if (it.kind !== "coin" && it.kind !== "bolt" && nitroT <= 0 && clk - lastChange.t < 1 && lastChange.from === it.lane) { floatText(px, py - 80, "Dodge!", "#FFE066"); sfx("tilePick"); addNitro(1); }
          }
        }
        items = items.filter((it) => it.p < 1.15);
        if (gate && gate.hit < 0) {
          gate.p = clamp((clk - gate.t0) / gate.dur, 0, 1);
          if (gate.p >= 1) {
            gate.hit = lane; const right = lane === gate.q.ok;
            gate.hitAt = time;
            const gx = laneX(lane, py);
            if (right) {
              boost = 0.6; joy = 1.2; if (!reduced) hitStop = 0.07;
              sparkle(gx, py - 70, ["#FFE27A", "#5EEA9A", "#FFFFFF", GATE_TINT[lane % 3]], 46, 360, { up: true, spread: 2.4, grav: 140, w: 40 });
              sparkle(gx, py - 20, "#FFE27A", 22, 220);
              ring(gx, py - 40, "#FFE27A", 150, 0.6); ring(gx, py - 40, "#5EEA9A", 100, 0.45);
              const above = py - Math.min(H * 0.27, 150) * 1.15 - 24;   // over the arch, so the right word stays readable
              const q = gate.q, boss = !!q.boss, lastP = (lastChange.t - gate.t0) / gate.dur;
              floatText(gx, above, `+${(10 + Math.min(R.streak, 5) * 2) * (boss ? 2 : 1)}${boss ? " ×2" : ""}`, "#5EEA9A", true);
              const st = R.streak + 1;
              if (st >= 3) floatText(gx, above - 34, st >= 8 ? "UNSTOPPABLE!" : st >= 5 ? `${st} in a row!` : "Streak!", "#FFE27A", true);
              // reading rewards: lined up early and held it, or swerved in at the last moment
              let tag = "";
              if (lastP < 0.5) { R.locked = (R.locked || 0) + 1; R.xp += 4; tag = "🎯 Locked in +4"; }
              else if (lastP > 0.85 && lastChange.from !== lane) { R.clutch = (R.clutch || 0) + 1; R.xp += 4; tag = "⚡ Clutch! +4"; sfx("premium"); }
              if (tag) floatText(W / 2, H * 0.47, tag, "#7DF3FF", true);
              if (q.rel && q.fmt !== "link") floatText(W / 2, H * 0.47 + 30, `🔗 ${q.rel}`, "#C9B8FF");
              if (st === 8) { sfx("streak"); ring(gx, py - 40, "#FF7AE0", 200, 0.7); }
              flash = { col: "#FFE27A", t: 0 }; shake = Math.max(shake, 3); sfx("boatGo"); buzz(12);
            } else { crash = 0.8; burst(gx, py - 20, "#FF5A6E", 30, 300); sfx("safeNo"); }
            const g = gate;
            if (right) setTimeout(() => { if (gate === g) gate = null; }, 650);
            resolve(right, lane);
          }
        }
      },
      draw() {
        const t = prog(), off = px - W / 2, ghost = state === "intro";
        drawBackdrop(t, off); drawGround(t, off); drawRoad(t); drawProps(t);
        const show = wait <= 0 && !ghost, list = items.filter((it) => it.p >= 0 && it.p < 1.2).sort((a, b) => a.p - b.p);
        const gp = show && gate && gate.p > 0 ? gate.p : -1;
        if (show) for (const it of list) if (gp < 0 || it.p <= gp) drawItem(it);
        keepOut.length = 0;
        if (gp >= 0) drawGate();
        if (show && gp >= 0) for (const it of list) if (it.p > gp) drawItem(it);
        // nitro: speed lines out of the vanishing point
        if (nitroT > 0) { ctx.strokeStyle = "rgba(180,245,255,.35)"; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2 + time, k = (time * 2.2 + i * 0.37) % 1; ctx.moveTo(W / 2 + Math.cos(a) * W * 0.15 * k, hz + 40 + Math.sin(a) * H * 0.1 * k); ctx.lineTo(W / 2 + Math.cos(a) * W * 0.6 * k, hz + 40 + Math.sin(a) * H * 0.6 * k); } ctx.stroke(); }
        if (boost > 0 && nitroT <= 0 && !reduced) {   // speed lines burst out of the vanishing point on a win
          ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = "#FFE9A8"; ctx.lineCap = "round"; const bb = boost / 0.6;
          for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2 + 0.3, r0 = 60 + ((i * 53 + time * 900) % 180), r1 = r0 + 40 + 80 * bb; ctx.globalAlpha = 0.35 * bb; ctx.lineWidth = 1.5 + (i % 3); ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * r0, hz + 40 + Math.sin(a) * r0 * 0.9); ctx.lineTo(W / 2 + Math.cos(a) * r1, hz + 40 + Math.sin(a) * r1 * 0.9); ctx.stroke(); }
          ctx.restore();
        }
        // the car
        const lwP = roadW(py) / n, cw = clamp(lwP * 0.78, 62, 128), ty = py + (crash > 0 ? Math.sin(time * 60) * 4 * crash : 0), jh = jumpH() * (cw / 66);
        const mood = crash > 0 ? "ouch" : joy > 0 || boost > 0 || nitroT > 0 || (R && R.streak >= 3) ? "happy" : "ok", cool = !!R && (R.streak >= 5 || nitroT > 0) && crash <= 0;
        shadow(px, ty + cw * 0.36, cw * (1.05 - 0.3 * jh / 34), 0.4 - 0.15 * Math.min(1, jh / 30));
        if (nitroT > 0) { const g = ctx.createRadialGradient(px, ty + cw * 0.4, 0, px, ty + cw * 0.4, cw * 1.1); g.addColorStop(0, "rgba(125,243,255,.45)"); g.addColorStop(1, "rgba(125,243,255,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, ty + cw * 0.4, cw * 1.1, 0, 7); ctx.fill(); }
        ctx.save(); ctx.translate(px, ty - jh); ctx.rotate(tilt * 0.16 + (crash > 0 ? Math.sin(time * 40) * 0.18 * crash : 0)); ctx.scale(1 - 0.08 * Math.abs(tilt) + jh * 0.002, 1 + 0.08 * Math.abs(tilt) + jh * 0.002);
        if (R && R.right >= 4 && nitroT <= 0) { ctx.globalAlpha = 0.14 + 0.02 * Math.min(R.right, 10); ctx.fillStyle = "#fff"; for (let i = -1; i <= 1; i++) ctx.fillRect(i * cw * 0.28 - 1, cw * 0.45, 2, cw * 0.4 + 10 * Math.sin(time * 14 + i)); ctx.globalAlpha = 1; }
        carRear(0, 0, cw, { body: getComputedStyle(document.documentElement).getPropertyValue("--gold").trim(), glow: 0.6 + (nitroT > 0 || boost > 0 ? 0.4 : 0), flame: nitroT > 0 ? 1 : boost > 0 ? 0.5 : 0, face: { mood, cool, joy }, plate: "DAD" });
        if (R && R.shield) { ctx.strokeStyle = "#8FD3FF"; ctx.lineWidth = 3; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(time * 6); ctx.beginPath(); ctx.ellipse(0, 2, cw * 0.66, cw * 0.58, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
        ctx.restore();
      },
      cam() { return { x: camX, y: camY, zoom: camZ, roll: camRoll + (crash > 0 ? Math.sin(time * 34) * 0.018 * crash : 0), oy: H * 0.72 }; },
      hud() {
        const ghost = state === "intro";
        // vignette
        const vg = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.38)"); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
        // meters: coins to a shield, dodges to nitro
        if (R && !ghost) {
          ctx.font = `900 13px ${FONT}`; ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.fillText(`🪙 ${R.coins}/8`, 12, H - 16);
          if (R.shield) { ctx.fillStyle = "#8FD3FF"; ctx.fillText("🛡️", 76, H - 16); }
          const bw = 78, bx = W - 12 - bw, by = H - 22, full = nitroT > 0 ? nitroT / 4.5 : nitro / NMAX;
          ctx.fillStyle = "rgba(255,255,255,.15)"; rrect(bx, by, bw, 12, 6); ctx.fill();
          if (full > 0) { const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, "#7DF3FF"); g.addColorStop(1, nitroT > 0 ? "#FFFFFF" : "#FFE066"); ctx.fillStyle = g; rrect(bx, by, Math.max(10, bw * full), 12, 6); ctx.fill(); }
          ctx.textAlign = "right"; ctx.fillStyle = "#7DF3FF"; ctx.font = `900 11px ${FONT}`; ctx.fillText("⚡", bx - 4, H - 16);
          if (!seenJump && items.some((it) => it.kind === "barrier" && it.p > 0.25 && it.p < 0.9)) { ctx.textAlign = "center"; ctx.font = `900 16px ${FONT}`; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.strokeText("Swipe up to jump! ▲", W / 2, H * 0.52); ctx.fillStyle = "#FFE066"; ctx.fillText("Swipe up to jump! ▲", W / 2, H * 0.52); }
        }
        if (gate && wait > 0) { ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.font = `900 15px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(R && R.i === 0 ? "Get ready…" : "Next one…", W / 2, H * 0.4); }
      },
    };
    return api;
  }

  // ======================= mechanic 3: the blast games, one sky and three different jobs =======================
  //   spell   Word Blaster: Dad gives the meaning, a meteor breaks into letters, shoot them in order to build the word
  //   build   Phrase Meteors: catch the phrase's words in order with the tractor beam, shoot the decoys
  //   defend  Maths Meteors: shoot the three wrong answers, let the right one land in the reactor
  //   storm   Meteor Storm: today's mixed run, spell, defend and build waves in turn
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
  const TRAY_X = () => W / 2 + 24;   // the ground strip's text sits right of centre, clear of Dad in the cockpit

  // the base every blast game stands on: sky, skyline, cannon (or reactor), and the beams it fires
  function Base(skinKey, ground, reactor) {
    const th = BLAST[skinKey] || BLAST.space;
    let gy = 0, sky = null, city = null, beacon = null, aim = -Math.PI / 2, hitFlash = 0, glow = 0, glowCol = "#5EEA9A";
    const beams = [];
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
      const rnd = seeded(skinKey.length * 97 + 5), maxH = Math.min(H * 0.24, 150), clear = 34;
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
      th,
      get gy() { return gy; },
      resize() { gy = H - ground; sky = bake(drawSky); city = bake(drawCity); },
      // a shot (a thin hot line) or the tractor beam (a wide soft cone that pulls)
      fire(x, y, col, tractor) { aim = Math.atan2(y - gy, x - W / 2); beams.push({ x, y, t: 0, life: tractor ? 0.42 : 0.26, col, tractor }); sfx(tractor ? "slide" : "tap"); },
      hit() { hitFlash = 1; shake = Math.max(shake, 9); },
      glow(col) { glow = 1; glowCol = col; },
      update(dt) {
        for (let i = beams.length - 1; i >= 0; i--) { beams[i].t += dt; if (beams[i].t > beams[i].life) beams.splice(i, 1); }
        hitFlash = Math.max(0, hitFlash - dt * 2); glow = Math.max(0, glow - dt * 1.4);
      },
      clear() { beams.length = 0; },
      draw() {
        if (sky) ctx.drawImage(sky, 0, 0, W, H); else { ctx.fillStyle = th.bg[0]; ctx.fillRect(0, 0, W, H); }
        ctx.fillStyle = "#fff";
        for (const s of stars) { const y = (s.y * H + time * 12 * s.z) % (gy - 20); ctx.globalAlpha = (0.25 + 0.5 * s.z) * (th.sun ? 0.5 : 1); ctx.fillRect(s.x * W, y, s.z * 2, s.z * 2); }
        ctx.globalAlpha = 1;
        if (city) ctx.drawImage(city, 0, 0, W, H); else { ctx.fillStyle = th.ground; ctx.fillRect(0, gy, W, H - gy); }
        if (beacon && Math.sin(time * 3) > 0.2) { ctx.fillStyle = "#FF5A6E"; ctx.beginPath(); ctx.arc(beacon.x, beacon.y, 2.5, 0, 7); ctx.fill(); ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(beacon.x, beacon.y, 8, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
        if (hitFlash > 0) { ctx.fillStyle = "#FFB547"; ctx.globalAlpha = hitFlash * 0.35; ctx.fillRect(0, gy - H * 0.25, W, H * 0.25 + ground); ctx.globalAlpha = 1; }
        for (const b of beams) {
          const k = b.t / b.life, x0 = W / 2, y0 = gy - 10;
          if (b.tractor) {   // a soft cone, wide at the meteor end, with rings running up it
            const a = Math.atan2(b.y - y0, b.x - x0), len = Math.hypot(b.x - x0, b.y - y0), wd = 26;
            ctx.save(); ctx.translate(x0, y0); ctx.rotate(a);
            const g = ctx.createLinearGradient(0, 0, len, 0); g.addColorStop(0, b.col + "AA"); g.addColorStop(1, b.col + "22");
            ctx.globalAlpha = 1 - k; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(len, -wd); ctx.lineTo(len, wd); ctx.lineTo(0, 5); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = b.col; ctx.lineWidth = 2;
            for (let j = 0; j < 3; j++) { const p = ((k * 2 + j / 3) % 1) * len, hw = 5 + (wd - 5) * p / len; ctx.beginPath(); ctx.moveTo(p, -hw); ctx.lineTo(p, hw); ctx.stroke(); }
            ctx.restore(); ctx.globalAlpha = 1;
          } else {
            ctx.strokeStyle = b.col; ctx.lineWidth = 5 * (1 - k); ctx.shadowColor = b.col; ctx.shadowBlur = 14;
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.shadowBlur = 0;
          }
        }
        // the cannon; Maths Meteors swaps the dome for a reactor that takes the right answer in
        ctx.save(); ctx.translate(W / 2, gy - 4); ctx.rotate(aim + Math.PI / 2);
        ctx.fillStyle = "#C9D3DC"; rrect(-6, -34, 12, 30, 4); ctx.fill(); ctx.restore();
        if (reactor) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 4);
          ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.35 + 0.25 * pulse + glow * 0.6;
          ctx.drawImage(glowSprite(glow > 0 ? glowCol : "#5EEA9A"), W / 2 - 34 - glow * 20, gy - 34 - glow * 20, 68 + glow * 40, 68 + glow * 40);
          ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
          ctx.fillStyle = "#1B3A2A"; ctx.beginPath(); ctx.arc(W / 2, gy, 20, Math.PI, 0); ctx.fill();
          ctx.strokeStyle = glow > 0 ? glowCol : "#5EEA9A"; ctx.lineWidth = 3; ctx.stroke();
          ctx.fillStyle = "#5EEA9A"; ctx.globalAlpha = 0.6 + 0.4 * pulse; ctx.beginPath(); ctx.arc(W / 2, gy - 2, 7, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = "#E8ECF5"; ctx.beginPath(); ctx.arc(W / 2, gy, 18, Math.PI, 0); ctx.fill();
        }
      },
    };
  }

  // one meteor. label: the text on it; o: { x, y, maxW, big, small, minR, maxR }
  function makeRock(label, sub, o) {
    const f = fit(label, o.maxW - 16, o.maxH || 64, o.big || 18, o.small || 11, 900);
    const sf = sub ? fit(sub, o.maxW - 16, 22, 13, 9, 700) : null;
    const tw = Math.max(f.w, sf ? sf.w : 0) + 18, thh = f.L.length * f.lh + (sf ? sf.lh + 2 : 0) + 14;
    const r = clamp(Math.hypot(tw / 2, thh / 2) * 0.86, o.minR || 34, Math.max(o.minR || 34, o.maxR || 80));
    return { f, sf, r, x: o.x, x0: o.x, y: o.y, vy: o.vy || 0, ph: Math.random() * 6, rot: 0, vr: (Math.random() - 0.5) * 0.6, st: "fall", t: 0, seed: Math.random() * 1000, wob: o.wob == null ? 6 : o.wob, sc: 1 };
  }
  function drawRock(r, th, badge) {
    const A = r.alpha == null ? 1 : r.alpha;
    ctx.save(); ctx.translate(r.x, r.y); if (r.sc !== 1) ctx.scale(r.sc, r.sc);
    ctx.globalAlpha = A;
    if (r.st === "fall" || r.st === "home") { ctx.globalAlpha = 0.4 * A; ctx.fillStyle = "#FFB547"; ctx.beginPath(); ctx.moveTo(-r.r * 0.55, -r.r * 0.3); ctx.lineTo(0, -r.r * 1.7 - Math.sin(time * 12 + r.ph) * 6); ctx.lineTo(r.r * 0.55, -r.r * 0.3); ctx.fill(); ctx.globalAlpha = A; }
    ctx.save(); ctx.rotate(r.rot);
    const bad = r.st === "cracked" || r.bump > 0;
    const rg = ctx.createRadialGradient(-r.r * 0.3, -r.r * 0.3, r.r * 0.2, 0, 0, r.r);
    rg.addColorStop(0, bad ? "#FF8A9A" : r.c0 || th.rock[0]); rg.addColorStop(1, bad ? "#7A1020" : r.c1 || th.rock[1]);
    ctx.fillStyle = rg; ctx.beginPath();
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, rr = r.r * (0.9 + 0.1 * Math.sin(r.seed + k * 2.3)); k ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(rr, 0); }
    ctx.closePath(); ctx.fill();
    if (r.ring) { ctx.strokeStyle = r.ring; ctx.lineWidth = 5; ctx.stroke(); }
    if (r.st === "cracked") { ctx.strokeStyle = "#2A0008"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r.r * 0.5, -r.r * 0.4); ctx.lineTo(0, 0); ctx.lineTo(-r.r * 0.1, r.r * 0.5); ctx.moveTo(0, 0); ctx.lineTo(r.r * 0.5, -r.r * 0.1); ctx.stroke(); }
    ctx.restore();
    // a dark plate under the text so it stays readable on any meteor
    const lh = r.f.L.length * r.f.lh + (r.sf ? r.sf.lh : 0), pw = Math.max(r.f.w, r.sf ? r.sf.w : 0);
    ctx.fillStyle = "rgba(0,0,0,.5)"; rrect(-pw / 2 - 7, -lh / 2 - 5, pw + 14, lh + 10, 8); ctx.fill();
    textBlock(r.f, 0, r.sf ? -r.sf.lh / 2 : 0, "#fff");
    if (r.sf) textBlock(r.sf, 0, (r.f.L.length * r.f.lh) / 2, "rgba(255,255,255,.75)", 700);
    if (badge && r.st === "fall") { const by = -lh / 2 - 16; ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.beginPath(); ctx.arc(0, by, 9, 0, 7); ctx.fill(); ctx.fillStyle = "#111"; ctx.font = `900 11px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(badge), 0, by + 0.5); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // the nearest live meteor to a tap
  const nearest = (list, x, y, ok = (r) => r.st === "fall") => { let best = null, bd = 1e9; for (const r of list) { if (!ok(r)) continue; const dd = Math.hypot(x - r.x, y - r.y); if (dd < r.r + 18 && dd < bd) { best = r; bd = dd; } } return best; };
  const firstHint = (text) => { ctx.fillStyle = "rgba(255,255,255,.88)"; ctx.font = `900 15px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, W / 2, H * 0.46); };
  // three small pips at the right of the ground strip: slips used this question
  function slipPips(base, used) {
    for (let i = 0; i < 3; i++) { const x = W - 14 - i * 13, y = base.gy + 14; ctx.fillStyle = i < used ? "#FF5A6E" : "rgba(255,255,255,.22)"; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fill(); }
  }
  // the meteors fall together: the lowest one reaches the ground after dur seconds, the rest follow
  function settle(rocks, gy, dur) {
    const lowest = Math.max(...rocks.map((r) => r.hy + r.r * 0.6));
    const vy = Math.max(16, (gy - lowest) / dur);
    rocks.forEach((r) => { r.vy = vy * (0.96 + Math.random() * 0.08); });
  }
  // moving meteors: drift, spin, fall; the split from the big meteor; the fly-away when a question is done
  function moveRock(r, dt) {
    r.t += dt; r.rot += r.vr * dt; r.bump = Math.max(0, (r.bump || 0) - dt);
    if (r.st === "split") { r.k = Math.min(1, r.k + dt / 0.45); const e = 1 - Math.pow(1 - r.k, 3); r.x = lerp(r.sx, r.hx, e); r.y = lerp(r.sy, r.hy, e); if (r.k >= 1) { r.st = "fall"; r.x0 = r.hx; } }
    else if (r.st === "fall") { r.y += r.vy * dt; r.x = r.x0 + Math.sin(r.t * 1.3 + r.ph) * r.wob; }
    else if (r.st === "away") { r.y -= 300 * dt; r.x += (r.x < W / 2 ? -1 : 1) * 200 * dt; r.alpha = Math.max(0, (r.alpha == null ? 0.6 : r.alpha) - dt * 1.2); }
    else if (r.st === "cracked") { r.y += 220 * dt; r.alpha = Math.max(0, (r.alpha == null ? 1 : r.alpha) - dt * 1.8); if (r.alpha <= 0) r.st = "gone"; }
  }

  // ---------- Word Blaster: spell it ----------
  function Spell(d, skin) {
    const B = Base(skin || d.skin || "space", 52);
    let q = null, rocks = [], idx = 0, slips = 0, wait = 0, locked = false, filled = 0, doneT = 0, big = null;
    const slotW = (n) => Math.min(26, (W - 96) / n);
    const slotX = (i, n) => TRAY_X() + (i - (n - 1) / 2) * slotW(n);
    function fail(note) { locked = true; resolve(false, -1, note); }
    const api = {
      label: () => "",
      resize() { B.resize(); },
      load(nq, first) {
        q = nq; idx = 0; slips = 0; locked = false; filled = 0; doneT = 0; B.clear();
        const letters = q.word.toLowerCase().split("");
        const decoys = shuffle("abcdefghijklmnopqrstuvwxyz".split("").filter((c) => !letters.includes(c))).slice(0, letters.length > 8 ? 2 : 3);
        const items = shuffle([...letters.map((c) => ({ c, need: true })), ...decoys.map((c) => ({ c, need: false }))]);
        const cols = clamp(Math.floor((W - 12) / 50), 4, 9), colW = (W - 12) / cols, rows = Math.ceil(items.length / cols);
        const top = Math.min(40, H * 0.08), rowGap = clamp((B.gy * 0.42) / rows, 44, 58);
        big = { x: W / 2, y: H * 0.2, t: 0 };
        rocks = items.map((it, k) => {
          const col = k % cols, row = Math.floor(k / cols), inRow = Math.min(cols, items.length - row * cols);
          const hx = W / 2 + (col - (inRow - 1) / 2) * colW + (Math.random() - 0.5) * colW * 0.2;
          const r = makeRock(it.c.toUpperCase(), null, { x: big.x, y: big.y, maxW: 60, big: 22, small: 16, minR: 21, maxR: 23, wob: 3 });
          return Object.assign(r, { c: it.c, need: it.need, st: "split", k: 0, sx: big.x, sy: big.y, hx, hy: top + row * rowGap + (col % 2) * 8, sc: 1 });
        });
        rocks.forEach((r) => { r.y = r.sy; r.x = r.sx; });
        settle(rocks, B.gy, (6 + letters.length * 0.85) * Math.max(0.72, pace()));
        wait = first ? 0.9 : 0.5;
        pad(null);
      },
      clear() { rocks = []; big = null; B.clear(); },
      peek: () => rocks.map((r) => ({ x: r.x, y: r.y, st: r.st, c: r.c, need: r.need })),
      shoot(r) {
        if (!r || locked || state !== "play" || r.st !== "fall" || wait > 0) return;
        const need = q.word[idx].toLowerCase();
        if (r.c === need) {
          B.fire(r.x, r.y, B.th.beam, true);
          r.st = "pull"; r.k = 0; r.fx = r.x; r.fy = r.y; r.slot = idx; idx++;
          sparkle(r.x, r.y, [B.th.rock[0], "#FFFFFF"], 10, 160); sfx("tilePick");
          if (idx >= q.word.length) {
            locked = true; doneT = 0.75;
            rocks.forEach((o) => { if (o.st === "fall") o.st = "away"; });
          }
        } else {
          B.fire(r.x, r.y, "#FF5A6E");
          r.st = "cracked"; burst(r.x, r.y, "#FF5A6E", 14, 160); sfx("safeNo"); buzz(25);
          slips++; dadSay("slip");
          if (slips >= 3) fail(`Three wrong letters. It's spelled ${q.word.toUpperCase().split("").join(" ")}.`);
          else floatText(r.x, r.y - 26, `Not ${r.c.toUpperCase()}`, "#FF8A9A");
        }
      },
      key(e) {
        if (!/^[a-z]$/i.test(e.key) || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        const c = e.key.toLowerCase(), live = rocks.filter((r) => r.st === "fall" && r.c === c).sort((a, b) => b.y - a.y);
        if (live.length) this.shoot(live[0]);
      },
      down(x, y) { this.shoot(nearest(rocks, x, y)); },
      move() {}, up() {},
      update(dt) {
        B.update(dt);
        if (big) big.t += dt;
        if (wait > 0) { wait -= dt; if (wait <= 0 && big) { burst(big.x, big.y, B.th.rock[0], 26, 240); ring(big.x, big.y, B.th.beam, 90, 0.4); sfx("tap"); big = null; } return; }
        for (const r of rocks) {
          if (r.st === "pull") {   // into its slot on the ground strip
            r.k = Math.min(1, r.k + dt / 0.3); const e = 1 - Math.pow(1 - r.k, 3);
            r.x = lerp(r.fx, slotX(r.slot, q.word.length), e); r.y = lerp(r.fy, B.gy + 28, e); r.sc = 1 - 0.55 * e;
            if (r.k >= 1) { r.st = "gone"; filled = Math.max(filled, r.slot + 1); }
            continue;
          }
          moveRock(r, dt);
          if (r.st === "fall" && r.y + r.r * 0.6 >= B.gy) {
            if (r.need && !locked) { r.st = "landed"; r.ring = "#5EEA9A"; B.hit(); burst(r.x, B.gy, B.th.rock[0], 26, 240); sfx("safeNo"); fail(`The ${r.c.toUpperCase()} hit the ground before you used it.`); return; }
            r.st = "gone"; burst(r.x, B.gy, B.th.rock[1], 10);   // a decoy just burns up
          }
        }
        if (doneT > 0) {
          doneT -= dt;
          if (doneT <= 0) {
            const n = q.word.length;
            sparkle(TRAY_X(), B.gy + 26, [B.th.rock[0], "#FFE066", "#FFFFFF"], 30, 260, { up: true, w: slotW(n) * n });
            floatText(W / 2, H * 0.4, q.word.toUpperCase(), "#FFE066", true); sfx("coin");
            resolve(true, 0);
          }
        }
      },
      draw() {
        B.draw();
        if (big) {   // the whole word, still in one piece, shaking before it breaks
          const s = Math.sin(big.t * 40) * Math.min(4, big.t * 6);
          const br = { f: fit("?", 40, 40, 30, 20), sf: null, r: 46, x: big.x + s, y: big.y, rot: big.t * 0.6, st: "fall", seed: 3, ph: 0, sc: 1 };
          drawRock(br, B.th);
        }
        for (const r of rocks) if (r.st !== "gone" && !(r.st === "split" && big)) drawRock(r, B.th);
        // the word you're building, on the ground strip
        if (q) {
          const n = q.word.length, sw = slotW(n), y = B.gy + 28;
          ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `900 ${Math.round(sw * 0.72)}px ${FONT}`;
          for (let i = 0; i < n; i++) {
            const x = slotX(i, n);
            ctx.fillStyle = i < filled ? "rgba(255,255,255,.16)" : "rgba(0,0,0,.35)"; rrect(x - sw / 2 + 1.5, y - 13, sw - 3, 26, 5); ctx.fill();
            if (i === idx && !locked) { ctx.strokeStyle = B.th.beam; ctx.lineWidth = 2; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 6); ctx.stroke(); ctx.globalAlpha = 1; }
            if (i < filled) { ctx.fillStyle = "#fff"; ctx.fillText(q.word[i].toUpperCase(), x, y + 1); }
          }
          slipPips(B, slips);
        }
        if (R && R.i === 0 && (wait > 0 || (rocks[0] && rocks[0].st === "split"))) firstHint("Shoot the letters in order ✦");
      },
    };
    return api;
  }

  // ---------- Phrase Meteors: build the phrase ----------
  function Build(d, skin) {
    const B = Base(skin || d.skin || "phrase", 60);
    let q = null, rocks = [], idx = 0, slips = 0, wait = 0, locked = false, doneT = 0, caught = 0;
    function fail(note) { locked = true; resolve(false, -1, note); }
    // a slip: a word caught out of order, or a decoy that got through. Three and the phrase falls apart.
    function slip(shout, why, x, y) {
      slips++; dadSay("slip"); buzz(25);
      if (slips >= 3) return fail(`Three slips. The last one: ${why}`);
      floatText(x, y, shout, "#FF8A9A");
    }
    const order = () => rocks.filter((r) => r.st === "fall").sort((a, b) => a.x - b.x);
    const api = {
      label: (i) => `Key ${i + 1}`,
      resize() { B.resize(); },
      load(nq, first) {
        q = nq; idx = 0; slips = 0; locked = false; doneT = 0; caught = 0; B.clear();
        const items = shuffle([...q.tokens.map((w) => ({ w, need: true })), ...q.decoys.map((w) => ({ w, need: false }))]);
        const cols = clamp(Math.floor(W / 112), 2, 4), colW = W / cols;
        rocks = items.map((it, k) => {
          const col = k % cols, row = Math.floor(k / cols);
          const x = colW * (col + 0.5) + (row % 2 ? 1 : -1) * colW * 0.12;
          const r = makeRock(it.w, null, { x, y: 0, maxW: Math.min(colW - 6, 160), big: 18, small: 11, minR: 30, maxR: colW / 2 - 3, wob: 5 });
          r.hy = r.y = r.r * 0.2 - row * 84 - Math.random() * 16;   // the first row peeks in at the top, the rest follow
          return Object.assign(r, { w: it.w, need: it.need, key: normW(it.w) });
        });
        settle(rocks, B.gy, (7.5 + q.tokens.length * 1.4) * Math.max(0.75, pace()));
        wait = first ? 0.9 : 0.4;
        pad(null);
      },
      clear() { rocks = []; B.clear(); },
      peek: () => rocks.map((r) => ({ x: r.x, y: r.y, st: r.st, w: r.w, need: r.need })),
      shoot(r) {
        if (!r || locked || state !== "play" || r.st !== "fall") return;
        if (!r.need) {   // a decoy: blast it out of the sky
          B.fire(r.x, r.y, B.th.beam); r.st = "boom";
          burst(r.x, r.y, B.th.rock[0], 24, 260); burst(r.x, r.y, "#FFE066", 8, 160); floatText(r.x, r.y - r.r, "Decoy down!", "#FFE066"); sfx("coin");
          if (R) R.xp += 2;
        } else if (r.key === normW(q.tokens[idx])) {   // the next word: the tractor beam pulls it into the phrase
          B.fire(r.x, r.y, "#7CF5FF", true); r.st = "pull"; r.k = 0; r.fx = r.x; r.fy = r.y; idx++;
          sparkle(r.x, r.y, ["#7CF5FF", "#FFFFFF"], 10, 150); sfx("tilePick");
          if (idx >= q.tokens.length) {
            locked = true; doneT = 0.95;
            rocks.forEach((o) => { if (o.st === "fall") { o.st = "boom"; burst(o.x, o.y, B.th.rock[1], 12, 180); } });
          }
        } else {   // a word from the phrase, but not the next one
          B.fire(r.x, r.y, "#FF5A6E"); r.bump = 0.35; r.y -= 26; sfx("safeNo"); shake = Math.max(shake, 4);
          slip("Not yet!", `"${r.w}" comes later in the phrase.`, r.x, r.y - r.r - 8);
        }
      },
      key(e) { if (/^[1-9]$/.test(e.key)) { e.preventDefault(); this.shoot(order()[+e.key - 1]); } },
      down(x, y) { this.shoot(nearest(rocks, x, y)); },
      move() {}, up() {},
      update(dt) {
        B.update(dt);
        if (wait > 0) { wait -= dt; return; }
        for (const r of rocks) {
          if (r.st === "pull") {
            r.k = Math.min(1, r.k + dt / 0.36); const e = 1 - Math.pow(1 - r.k, 3);
            r.x = lerp(r.fx, TRAY_X(), e); r.y = lerp(r.fy, B.gy + 30, e); r.sc = 1 - 0.65 * e; r.rot *= 0.9;
            if (r.k >= 1) { r.st = "gone"; caught++; }
            continue;
          }
          moveRock(r, dt);
          if (r.st === "fall" && r.y + r.r * 0.6 >= B.gy) {
            if (r.need && !locked) { r.st = "landed"; r.ring = "#5EEA9A"; B.hit(); burst(r.x, B.gy, B.th.rock[0], 26, 240); sfx("safeNo"); fail(`"${r.w}" hit the base before you caught it.`); return; }
            if (!r.need) { r.st = "gone"; B.hit(); burst(r.x, B.gy, "#FF5A6E", 18, 220); sfx("safeNo"); if (!locked) slip("Decoy hit!", `the decoy "${r.w}" hit your base.`, r.x, B.gy - 30); if (locked) return; }
          }
        }
        if (doneT > 0) { doneT -= dt; if (doneT <= 0) { sparkle(TRAY_X(), B.gy + 28, ["#7CF5FF", "#FFE066", "#FFFFFF"], 30, 260, { up: true, w: W * 0.5 }); sfx("coin"); resolve(true, 0); } }
      },
      draw() {
        B.draw();
        const ord = order();
        for (const r of rocks) if (r.st !== "gone" && r.st !== "boom") drawRock(r, B.th, ord.indexOf(r) + 1);
        if (!q) return;
        // the phrase so far on the ground strip: caught words, then a box for each word still to catch
        const got = q.tokens.slice(0, caught).join(" "), left = q.tokens.length - caught;
        const line = (got ? got + " " : "") + Array(left).fill("▢").join(" ");
        const f = fit(line, W - 110, 40, 17, 10, 900);
        textBlock(f, TRAY_X(), B.gy + 30, "#fff");
        slipPips(B, slips);
        if (doneT > 0) {   // the whole phrase, big, with its own script, before you hear it
          const a = Math.min(1, (0.95 - doneT) * 4);
          ctx.globalAlpha = a; ctx.fillStyle = "rgba(0,0,0,.55)"; rrect(16, H * 0.3, W - 32, q.native ? 96 : 64, 16); ctx.fill();
          textBlock(fit(q.full, W - 60, 40, 26, 14), W / 2, H * 0.3 + 32, "#B8FFF6");
          if (q.native) textBlock(fit(q.native, W - 60, 30, 22, 12, 800), W / 2, H * 0.3 + 70, "#fff", 800);
          ctx.globalAlpha = 1;
        }
        if (wait > 0 && R && R.i === 0) firstHint("Catch the words in order ✦ shoot the decoys");
      },
    };
    return api;
  }

  // ---------- Maths Meteors: defend the base ----------
  function Defend(d, skin) {
    const B = Base(skin || d.skin || "maths", 46, true);
    let q = null, rocks = [], wait = 0, locked = false, cleared = 0, need = 0;
    const order = () => rocks.filter((r) => r.st === "fall" || r.st === "dock").sort((a, b) => a.x - b.x);
    function win(r) {
      locked = true; r.st = "gone";
      B.glow("#5EEA9A"); ring(W / 2, B.gy - 6, "#5EEA9A", 110, 0.5); sparkle(W / 2, B.gy - 10, ["#5EEA9A", "#FFE066", "#FFFFFF"], 28, 280, { up: true });
      floatText(W / 2, B.gy - 60, `+${10 + Math.min(R.streak, 5) * 2}`, "#5EEA9A"); sfx("coin");
      resolve(true, q.ok);
    }
    const api = {
      label: (i) => `Key ${i + 1}`,
      resize() { B.resize(); },
      load(nq, first) {
        q = nq; locked = false; cleared = 0; need = q.opts.length - 1; wait = first ? 0.9 : 0.35; B.clear();
        const n = q.opts.length, colW = W / n, slots = shuffle([...Array(n).keys()]);
        const dur = 9.5 * pace();
        rocks = q.opts.map((o, i) => {
          const x = colW * (slots[i] + 0.5), y0 = -40 - Math.random() * 50 - (slots[i] % 2) * 30;
          const r = makeRock(o, null, { x, y: y0, maxW: Math.min(colW - 14, 150), big: 18, small: 11, minR: 34, maxR: colW / 2 - 4 });
          r.y = -r.r - Math.random() * 50 - (slots[i] % 2) * 30;
          return Object.assign(r, { i, right: i === q.ok, vy: (B.gy - r.y) / (dur * (0.92 + Math.random() * 0.16)) });
        });
        pad(null);
      },
      clear() { rocks = []; B.clear(); },
      peek: () => rocks.map((r) => ({ x: r.x, y: r.y, st: r.st, right: r.right })),
      shoot(r) {
        if (!r || locked || state !== "play" || (r.st !== "fall" && r.st !== "dock")) return;
        B.fire(r.x, r.y, B.th.beam);
        if (r.right) {   // that was the one to keep
          locked = true; r.st = "cracked"; r.alpha = 1; burst(r.x, r.y, "#FF5A6E", 20, 200); sfx("safeNo");
          resolve(false, -1, `You blasted the right answer. Let ${q.opts[q.ok]} land in the reactor, and shoot the other three.`);
          return;
        }
        r.st = "boom"; cleared++;
        burst(r.x, r.y, B.th.rock[0], 30, 280); burst(r.x, r.y, "#FFE066", 10, 180); floatText(r.x, r.y - r.r, "✕", "#FFE066"); sfx("tap");
        if (cleared >= need) {   // the coast is clear: the right answer heads for the reactor
          const k = rocks.find((o) => o.right);
          if (k.st === "dock") win(k); else { k.st = "home"; k.fx = k.x; k.fy = k.y; k.k = 0; }
        }
      },
      key(e) { if (/^[1-4]$/.test(e.key)) { e.preventDefault(); this.shoot(order()[+e.key - 1]); } },
      down(x, y) { this.shoot(nearest(rocks, x, y, (r) => r.st === "fall" || r.st === "dock")); },
      move() {}, up() {},
      update(dt) {
        B.update(dt);
        if (wait > 0) { wait -= dt; return; }
        for (const r of rocks) {
          if (r.st === "home") {
            r.k = Math.min(1, r.k + dt / 0.45); const e = r.k * r.k;
            r.x = lerp(r.fx, W / 2, e); r.y = lerp(r.fy, B.gy - 8, e); r.sc = 1 - 0.5 * e; r.ring = "#5EEA9A";
            if (r.k >= 1 && !locked) { win(r); return; }
            continue;
          }
          if (r.st === "dock") { r.t += dt; r.rot += r.vr * dt * 0.3; continue; }
          moveRock(r, dt);
          if (r.st === "fall" && r.y + r.r * 0.6 >= B.gy) {
            if (r.right) {   // it landed on its own: it waits by the reactor until the wrong ones are gone
              r.st = "dock"; r.y = B.gy - r.r * 0.6; r.ring = "#5EEA9A"; B.glow("#5EEA9A"); ring(r.x, B.gy, "#5EEA9A", 60, 0.4); sfx("tilePlace");
              if (cleared >= need) { win(r); return; }
            } else if (!locked) {
              locked = true; r.st = "landed"; r.ring = "#FF5A6E"; B.hit(); burst(r.x, B.gy, B.th.rock[0], 30, 260); sfx("safeNo");
              resolve(false, -1, `${q.opts[r.i]} got through and hit your base. It's wrong, so it needed blasting.`);
              return;
            }
          }
        }
      },
      draw() {
        B.draw();
        const ord = order();
        for (const r of rocks) {
          if (r.st === "boom" || r.st === "gone") continue;
          if (r.st === "dock") {   // a tether from the waiting answer to the reactor
            ctx.strokeStyle = "#5EEA9A"; ctx.globalAlpha = 0.5; ctx.setLineDash([4, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(W / 2, B.gy - 8); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
          }
          drawRock(r, B.th, ord.indexOf(r) + 1);
        }
        // cleared counter on the ground strip
        ctx.font = `900 13px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "rgba(255,255,255,.75)";
        if (q) ctx.fillText(`Wrong ones down: ${cleared}/${need}`, TRAY_X() + 40, B.gy + 24);
        if (wait > 0 && R && R.i === 0) firstHint("Shoot the WRONG answers ✦");
      },
    };
    return api;
  }

  // ---------- Meteor Storm: all three, in waves ----------
  function Storm(d) {
    const subs = { spell: Spell(d, "space"), build: Build(d, "phrase"), defend: Defend(d, "maths") };
    let cur = subs.spell;
    const api = { label: (i) => (cur.label ? cur.label(i) : "") };
    ["key", "down", "move", "up", "update", "draw"].forEach((k) => { api[k] = (...a) => cur[k](...a); });
    api.resize = () => Object.values(subs).forEach((s) => s.resize());
    api.clear = () => cur.clear();
    api.peek = () => cur.peek();
    api.load = (q, first) => {
      const nxt = subs[q.kind] || subs.spell;
      if (nxt !== cur && !first) { flash = { col: "#FFFFFF", t: 0.15 }; floatText(W / 2, H * 0.4, { spell: "SPELL IT!", build: "BUILD IT!", defend: "DEFEND!" }[q.kind] || "", "#FFE066", true); }
      cur = nxt; cur.load(q, first);
    };
    return api;
  }
  const MECH = { rain: Rain, lanes: Lanes, highway: Highway, spell: (d) => Spell(d), build: (d) => Build(d), defend: (d) => Defend(d), storm: Storm };

  // ---------- Dad in the cockpit (blast games): reacts to hits and misses, calls out streaks ----------
  const LINES = {
    hit: ["Nice shot!", "Boom. Clean.", "That's my kid!", "Textbook.", "Smooth."],
    miss: ["Shake it off, kiddo.", "Happens to the best of us.", "We learn, we reload.", "Eyes up. Next one's yours."],
    slip: ["Careful!", "Whoa, not that one.", "Steady hands.", "Easy, easy."],
    s3: ["Three in a row!", "Hat trick!"],
    s5: ["Five straight! I'm telling your mom.", "FIVE. Who taught you this?"],
    s8: ["Eight?! I need to sit down.", "Okay, you're officially better than me."],
    bookworm: { hit: ["Spelled like a dictionary.", "Every letter in its place."], miss: ["Even Shakespeare had off days.", "Say it slowly. Then spell it."] },
    labdad: { hit: ["Hypothesis confirmed.", "Checked every option. Beautiful."], miss: ["Back to the lab. Test every answer.", "Data says: try again."] },
    modern: { hit: ["Accent on point!", "You sound local already."], miss: ["Languages take reps. Again!", "Word order is half the battle."] },
    professor: { hit: ["Excellent work.", "Top marks."], miss: ["A fine mistake to learn from."] },
  };
  let pit = null, pitT = 0, pitDad = "";
  function cockpit(show) {
    if (!pit) {
      pit = document.createElement("div"); pit.className = "cockpit"; pit.setAttribute("aria-hidden", "true");
      pit.innerHTML = `<span class="pit"><svg viewBox="0 0 64 64"><use href="#av-modern"/></svg></span><span class="bub"></span>`;
      stage.appendChild(pit);
    }
    pit.hidden = !show;
  }
  function cockpitDad(k) { if (!pit || !k || k === pitDad) return; pitDad = k; pit.querySelector("use").setAttribute("href", `#av-${k}`); pit.classList.remove("swap"); void pit.offsetWidth; pit.classList.add("swap"); }
  function dadSay(kind, mood) {
    if (!pit || pit.hidden) return;
    const own = (LINES[pitDad] || {})[kind] || [], text = pick(own.length && Math.random() < 0.6 ? own : LINES[kind] || LINES.hit);
    pit.querySelector(".bub").textContent = text;
    pit.classList.remove("hop", "wince", "cheer"); void pit.offsetWidth;
    pit.classList.add("talk", mood || (kind === "hit" ? "hop" : kind.startsWith("s") && kind !== "slip" ? "cheer" : "wince"));
    clearTimeout(pitT); pitT = setTimeout(() => pit.classList.remove("talk"), 1600);
  }
  function cockpitReact(right) {
    if (!pit || pit.hidden) return;
    if (!right) return dadSay("miss");
    const s = R.streak;
    if (s === 3) dadSay("s3"); else if (s === 5) dadSay("s5"); else if (s === 8) dadSay("s8");
    else if (Math.random() < 0.55) dadSay("hit"); else { pit.classList.remove("hop"); void pit.offsetWidth; pit.classList.add("hop"); }
  }

  // on-screen buttons under the stage (lanes): big and thumb-friendly
  let padFn = null;
  function pad(labels, fn) {
    const p = $("pad");
    if (!labels) { p.hidden = true; p.innerHTML = ""; padFn = null; return; }
    if (p.dataset.k === labels.join("|") && !p.hidden) { padFn = fn; return; }
    p.dataset.k = labels.join("|"); p.hidden = false; padFn = fn;
    p.innerHTML = labels.map((l, i) => `<button type="button" data-pad="${i}" aria-label="${i === 0 ? "Steer left" : i === labels.length - 1 ? "Steer right" : "Jump"}">${l}</button>`).join("");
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
      + sec("📚 Word games", "Grammar, steering and swiping", ["sort", "dash"], true)
      + sec("☄️ Blast games", "Spell it, build it, defend it", ["words", "phrase", "maths", "storm"]);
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
      if (state === "play") { time += dt; if (hitStop > 0) hitStop -= dt; else mech.update(dt); fx(dt); }   // hit-stop: the game freezes for a beat on impact
      else if (state === "why" || state === "over") { time += dt * 0.3; fx(dt); }
      ctx.save();
      if (shake > 0 && !reduced) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      ctx.save();
      const cam = !reduced && mech.cam ? mech.cam() : null;   // camera: follows you a little, leans into turns, punches in on a win
      if (cam) { ctx.translate(W / 2, cam.oy); ctx.rotate(cam.roll); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-W / 2 - cam.x, -cam.oy + cam.y); }
      mech.draw(); drawFx();
      ctx.restore();
      if (mech.hud) mech.hud();   // meters and text that must stay still, drawn outside the camera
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
    if (key === "lanes" || key === "warp") { const x = $("exitBtn"); x.href = "/otto"; x.textContent = "← Otto"; x.setAttribute("aria-label", "Exit to Otto"); }   // Otto's games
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
  window.__motion = { GAMES, decks: { sort: deckSort, lanes: deckLanes, warp: deckWarp, dash: deckDash, words: deckSpell, maths: deckMaths, phrase: deckBuild, storm: deckStorm }, state: () => ({ state, key, R }), mech: () => mech };
})();
