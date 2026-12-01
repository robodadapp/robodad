/* Hero Otto: the one animated Otto at the top of the O.T.T.O home screen (v1.87).
   He sleeps until you tap him, then follows your finger, blinks, breathes, reacts to the hunt
   (thinking, right, wrong, hint) and bobs to his own music. The music is made live in the browser
   with WebAudio (no samples, nothing downloaded), so it's copyright-free.
   Other scripts talk to him through window.OttoHero:
     OttoHero.set("thinking" | "correct" | "wrong" | "clue" | "listening" | "idle", { quiet })
     OttoHero.say("text")
   quiet: react without Otto's own sounds or speech (for moments RoboSfx already scores). */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const svg = $("ohSvg"); if (!svg) return;
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const getPref = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const MUSIC_KEY = "otto.music", TRACK_KEY = "otto.track";

  /* ---------- music engine ---------- */
  const TR = [
    { name:"Midnight Hunt", bpm:82, swing:.14, cut:900, chords:[[57,60,64,67],[53,57,60,64],[48,52,55,59],[55,59,62,65]], bass:[45,41,36,43], arp:0, keys:1 },
    { name:"Arcade Night", bpm:108, swing:0, cut:2200, chords:[[57,60,64],[53,57,60],[48,52,55],[55,59,62]], bass:[45,41,48,43], arp:1, keys:0 },
  ];
  const A = { ctx:null, on:false, tr:Math.min(TR.length - 1, parseInt(getPref(TRACK_KEY) || "0", 10) || 0), step:0, next:0, timer:null, ev:[], level:0, buf:null };
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  function init(){
    if (A.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    const c = A.ctx = new AC();
    A.comp = c.createDynamicsCompressor(); A.an = c.createAnalyser(); A.an.fftSize = 256; A.buf = new Uint8Array(A.an.frequencyBinCount);
    A.comp.connect(A.an); A.an.connect(c.destination);
    A.mus = c.createGain(); A.mus.gain.value = 0; A.mus.connect(A.comp);
    A.sfx = c.createGain(); A.sfx.gain.value = .45; A.sfx.connect(A.comp);
    A.pad = c.createBiquadFilter(); A.pad.type = "lowpass"; A.pad.connect(A.mus);
    A.dl = c.createDelay(); A.dl.delayTime.value = .33; const fb = c.createGain(); fb.gain.value = .32; A.dl.connect(fb); fb.connect(A.dl); A.dl.connect(A.mus);
    const n = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; A.noise = n;
    return true;
  }
  function tone(type, f, t, dur, g, dest, a = .005, det = 0){
    const c = A.ctx, o = c.createOscillator(), e = c.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det;
    e.gain.setValueAtTime(.0001, t); e.gain.exponentialRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(e); e.connect(dest); o.start(t); o.stop(t + dur + .05); return o;
  }
  function noise(t, dur, g, type, f, dest){
    const c = A.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), e = c.createGain(); s.buffer = A.noise; fl.type = type; fl.frequency.value = f;
    e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(fl); fl.connect(e); e.connect(dest); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  }
  function kick(t){ const o = tone("sine", 150, t, .38, .9, A.mus); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); A.ev.push({ t, k:"kick" }); }
  function seq(){
    const c = A.ctx, T = TR[A.tr], sd = 60 / T.bpm / 4;
    while (A.next < c.currentTime + .14) {
      const s = A.step % 16, bar = Math.floor(A.step / 16) % 4, t = A.next + (s % 2 ? T.swing * sd : 0), ch = T.chords[bar];
      if (s === 0) { A.pad.frequency.setValueAtTime(T.cut, t); ch.forEach((m) => { tone("sawtooth", hz(m), t, sd * 16, .035, A.pad, .5, -7); tone("sawtooth", hz(m), t, sd * 16, .035, A.pad, .5, 7); }); }
      if (T.arp) {
        if (s % 4 === 0 || s === 10) kick(t);
        if (s === 4 || s === 12) { noise(t, .18, .35, "bandpass", 1800, A.mus); A.ev.push({ t, k:"snare" }); }
        noise(t, s % 4 === 2 ? .12 : .04, s % 4 === 2 ? .12 : .05, "highpass", 7000, A.mus);
        if (s % 2 === 0) tone("square", hz(T.bass[bar] - 12 + (s % 4 ? 12 : 0)), t, sd * 1.6, .09, A.mus);
        tone("square", hz(ch[s % ch.length] + 12 + (s >= 8 ? 12 : 0)), t, sd * .9, .035, A.dl);
        tone("square", hz(ch[s % ch.length] + 12), t, sd * .9, .04, A.mus);
      } else {
        if (s === 0 || s === 10) kick(t);
        if (s === 4 || s === 12) { noise(t, .2, .22, "bandpass", 1500, A.mus); A.ev.push({ t, k:"snare" }); }
        if (s % 2 === 0) noise(t, .05, .05, "highpass", 6500, A.mus);
        if (s === 0 || s === 10) tone("triangle", hz(T.bass[bar]), t, sd * (s ? 5 : 8), .22, A.mus, .01);
        if (T.keys && [2, 6, 7, 11, 14].includes(s) && ((A.step * 7 + bar * 3) % 5 < 3)) {
          const pent = [0, 3, 5, 7, 10], m = 69 + pent[(A.step * 3 + bar) % 5] + (s > 10 ? 12 : 0);
          tone("triangle", hz(m), t, .6, .07, A.mus, .01); tone("sine", hz(m), t, .6, .03, A.dl, .01);
        }
      }
      A.next += sd; A.step++;
    }
  }
  function music(on, remember = true){
    if (!init()) return;
    A.ctx.resume(); A.on = on; const c = A.ctx;
    A.mus.gain.cancelScheduledValues(c.currentTime); A.mus.gain.setTargetAtTime(on ? .5 : 0, c.currentTime, on ? .6 : .25);
    if (on && !A.timer) { A.step = 0; A.next = c.currentTime + .06; A.timer = setInterval(seq, 25); }
    if (!on) setTimeout(() => { if (!A.on) { clearInterval(A.timer); A.timer = null; } }, 900);
    if (remember) setPref(MUSIC_KEY, on ? "on" : "off");
    $("ohMusic").setAttribute("aria-pressed", String(on)); $("ohMusicLbl").textContent = on ? "Music on" : "Music off";
  }
  const SFX = {
    blip(){ if (A.ctx) tone("square", 880 + Math.random() * 220, A.ctx.currentTime, .04, .02, A.sfx); },
    chirp(){ if (!A.ctx) return; const t = A.ctx.currentTime, o = tone("sine", 600, t, .18, .22, A.sfx); o.frequency.exponentialRampToValueAtTime(1400, t + .12); },
    win(){ if (!A.ctx) return; const t = A.ctx.currentTime; [72, 76, 79, 84].forEach((m, i) => tone("square", hz(m), t + i * .08, .22, .07, A.sfx)); },
    lose(){ if (!A.ctx) return; const t = A.ctx.currentTime, o = tone("triangle", 330, t, .35, .22, A.sfx); o.frequency.exponentialRampToValueAtTime(140, t + .3); },
    ding(){ if (!A.ctx) return; const t = A.ctx.currentTime; tone("sine", hz(88), t, 1.1, .18, A.sfx); tone("sine", hz(95), t, .8, .05, A.sfx); },
    boot(){ if (!A.ctx) return; const t = A.ctx.currentTime; [60, 67, 72, 79].forEach((m, i) => tone("triangle", hz(m), t + i * .09, .3, .11, A.sfx)); },
  };

  /* ---------- springs ---------- */
  const sp = (v, k = .12, d = .72) => ({ x:v, v:0, to:v, k, d });
  const S = { y:sp(0), sq:sp(1, .18, .6), tilt:sp(0, .1, .7), gx:sp(0, .15, .7), gy:sp(0, .15, .7), toast:sp(0, .14, .62), eyeS:sp(0, .16, .62), blink:sp(1, .45, .5), dome:sp(.15, .1, .7), lean:sp(1, .12, .7) };
  const step = (s, f) => { s.v += (s.to - s.x) * s.k * f; s.v *= s.d ** f; s.x += s.v * f; };

  /* ---------- Otto ---------- */
  const el = { hover:$("ohHover"), body:$("ohBody"), shadow:$("ohShadow"), toast:$("ohToast"), domeGlow:$("ohDomeGlow"), mouth:$("ohMouth"), eyes:[$("ohEyeL"), $("ohEyeR")], bubble:$("ohBubble"), wrap:$("ohWrap"), floor:$("ohFloor") };
  const O = { state:"sleep", awake:false, talk:0, lastPtr:0, dancing:false, taps:0, shake:0, eyeMode:"sleep", t0:performance.now(), visible:true };
  const LINES = {
    wake: "Oh! You're here. Player Two, right? I've been waiting.",
    idle: ["Observe. Think. Talk. Offer. That's the rule.", "Dad's cartridge is out there somewhere. I can feel it in my circuits.", "Something in this mall reads the same both ways.", "I'm one of one. It says so on my plate.", "Tap Start the hunt. I'll be right here."],
    listening: "I'm listening. Go on.",
    thinking: "Hmm. Let me check…",
    correct: ["Same both ways. Nice.", "Ding! That's the good kind of ding.", "Memory restored. You're good at this."],
    wrong: ["Nope. But that was a confident nope.", "Close. Try reading it backwards.", "Not it. Want a hint?"],
    clue: ["Hint coming up. Look closer.", "Here's a nudge. Don't tell Dad."],
    tap: ["Hey! That tickles. …Robots can't be tickled. Probably.", "Boop received.", "Careful, my dome's warm.", "Player Two! Still here. Still one of one."],
    dance: "Okay. Nobody's watching. Right?",
  };
  const pick = (a) => Array.isArray(a) ? a[Math.floor(Math.random() * a.length)] : a;
  let typeT = null, hideT = null;
  function say(txt, hold = 3200){
    clearInterval(typeT); clearTimeout(hideT);
    const b = el.bubble; b.textContent = ""; b.classList.add("on"); let i = 0; O.talk = 1;
    if (RM) { b.textContent = txt; O.talk = 0; hideT = setTimeout(() => b.classList.remove("on"), hold + 1200); return; }
    typeT = setInterval(() => {
      b.textContent = txt.slice(0, ++i); if (i % 2) SFX.blip();
      if (i >= txt.length) { clearInterval(typeT); O.talk = 0; hideT = setTimeout(() => b.classList.remove("on"), hold); }
    }, 28);
  }
  function setEyes(mode){
    O.eyeMode = mode;
    el.eyes.forEach((e) => {
      const show = (c, on) => e.querySelector(c).setAttribute("opacity", on ? 1 : 0);
      show(".happy", mode === "happy"); show(".sleep", mode === "sleep"); show(".load", mode === "load");
      show(".ring", mode === "ring" || mode === "load"); show(".pupil", mode === "ring");
      e.querySelector(".glow").style.display = mode === "ring" || mode === "load" ? "" : "none";
    });
  }
  function hop(p = -34, sq = .82){ S.sq.x = sq; S.sq.v = 0; S.sq.to = 1; S.y.v += p / 6; }
  function sparks(n = 18){
    if (RM) return;
    const r = el.wrap.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const s = document.createElement("i"); s.className = "oh-spark";
      s.style.left = r.width / 2 + "px"; s.style.top = r.height * .35 + "px"; s.style.background = ["#8FDCFF", "#FFFFFF", "#4FB3FF", "#F5C518"][i % 4];
      el.wrap.appendChild(s);
      const a = Math.random() * Math.PI * 2, d = 70 + Math.random() * 90;
      s.animate([{ transform:"translate(0,0) rotate(0)", opacity:1 }, { transform:`translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 40}px) rotate(${Math.random() * 540}deg)`, opacity:0 }],
        { duration:900 + Math.random() * 400, easing:"cubic-bezier(.2,.8,.3,1)" }).onfinish = () => s.remove();
    }
  }
  let backT = null;
  function back(ms){ clearTimeout(backT); backT = setTimeout(() => set("idle", { quiet:true }), ms); }
  function set(s, opt = {}){
    const q = !!opt.quiet;
    if (!O.awake) wake(true);
    clearTimeout(backT);
    O.state = s; S.lean.to = 1; S.eyeS.to = 0; S.tilt.to = 0;
    if (s !== "dance") O.dancing = false;
    switch (s) {
      case "idle": setEyes("ring"); break;
      case "listening": setEyes("ring"); S.lean.to = 1.04; S.eyeS.to = .12; S.gx.to = 0; S.gy.to = -3; if (!q) say(LINES.listening); break;
      case "thinking": setEyes("load"); S.tilt.to = -4; if (!q) say(LINES.thinking); back(8000); break;
      case "correct": setEyes("happy"); hop(-44, .78); sparks(); if (!q) { SFX.win(); say(pick(LINES.correct)); } back(2600); break;
      case "wrong": setEyes("ring"); S.eyeS.to = -.55; O.shake = performance.now(); if (!q) { SFX.lose(); say(pick(LINES.wrong)); } back(2200); break;
      case "clue":
        setEyes("ring"); S.gx.to = 6; S.gy.to = -7; S.dome.x = 1.4;
        setTimeout(() => { S.toast.to = -78; S.toast.v = -9; hop(-20, .86); if (!q) { SFX.ding(); say(opt.text || pick(LINES.clue), 4200); } setTimeout(() => { S.toast.to = 0; }, 4200); }, q ? 0 : 500);
        back(4800); break;
      case "dance": O.dancing = true; setEyes("ring"); if (!A.on) music(true); if (!q) say(LINES.dance, 2000); break;
    }
  }
  function wake(quiet){
    if (O.awake) return;
    O.awake = true; $("ohWake")?.remove(); svg.setAttribute("aria-label", "Otto. Tap him to say hi.");
    S.dome.to = .85; S.blink.x = .05; S.blink.to = 1; setEyes("ring"); hop(-50, .7); O.state = "idle";
    if (quiet) return;
    if (init()) { A.ctx.resume(); SFX.boot(); }
    setTimeout(() => { if (getPref(MUSIC_KEY) !== "off") music(true, false); say(LINES.wake, 3800); }, 450);
    setTimeout(() => { if (O.state === "idle" && !el.bubble.classList.contains("on")) say(pick(LINES.idle)); }, 14000);
  }
  setEyes("sleep");

  /* ---------- input ---------- */
  svg.addEventListener("pointerdown", () => svg.classList.remove("kb"));
  svg.addEventListener("click", () => {
    if (!O.awake) { wake(false); return; }
    init(); A.ctx?.resume();
    O.taps++;
    if (O.taps % 6 === 0) { set("dance"); setTimeout(() => { if (O.dancing) set("idle", { quiet:true }); }, 6000); return; }
    SFX.chirp(); hop(-30, .8); S.tilt.v += (Math.random() < .5 ? -1 : 1) * 3; say(pick(LINES.tap), 2200);
  });
  svg.addEventListener("keydown", (e) => { svg.classList.add("kb"); if (e.key === "Enter" || e.key === " ") { e.preventDefault(); svg.click(); } });
  addEventListener("pointermove", (e) => {
    const r = svg.getBoundingClientRect(); if (!r.width) return;
    const cx = r.left + r.width * .5, cy = r.top + r.height * .5;
    S.gx.to = Math.max(-1, Math.min(1, (e.clientX - cx) / (r.width * .9))) * 8;
    S.gy.to = Math.max(-1, Math.min(1, (e.clientY - cy) / (r.height * .9))) * 7;
    O.lastPtr = performance.now();
  }, { passive:true });
  $("ohMusic").addEventListener("click", () => { if (!O.awake) wake(true); music(!A.on); });
  const trackLabel = () => { $("ohTrack").textContent = "Track: " + TR[A.tr].name; };
  $("ohTrack").addEventListener("click", () => { A.tr = (A.tr + 1) % TR.length; setPref(TRACK_KEY, String(A.tr)); trackLabel(); if (A.ctx && A.on) { A.step = 0; A.next = A.ctx.currentTime + .06; } });
  trackLabel();
  // music pauses when the app goes to the background, and picks up again when it comes back
  document.addEventListener("visibilitychange", () => {
    if (!A.ctx) return;
    if (document.hidden) A.ctx.suspend(); else if (A.on) A.ctx.resume();
  });
  // no drawing work while Otto is scrolled out of sight
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { O.visible = es[0].isIntersecting; }).observe(svg);

  /* ---------- idle habits ---------- */
  let nextBlink = performance.now() + 2500, nextHabit = performance.now() + 7000, wander = 0;
  function habits(now){
    if (!O.awake) return;
    if (now > nextBlink && O.eyeMode === "ring") { S.blink.x = .08; S.blink.v = 0; nextBlink = now + 2200 + Math.random() * 3800; if (Math.random() < .2) setTimeout(() => { S.blink.x = .08; }, 180); }
    if (O.state !== "idle" || O.dancing) return;
    if (now - O.lastPtr > 2500 && now > wander) { S.gx.to = (Math.random() * 2 - 1) * 8; S.gy.to = (Math.random() * 2 - 1) * 5; wander = now + 1400 + Math.random() * 1800; }
    if (now > nextHabit) {
      nextHabit = now + 7000 + Math.random() * 6000; const h = Math.floor(Math.random() * 3);
      if (h === 0) { S.tilt.to = 6; setTimeout(() => { if (O.state === "idle") S.tilt.to = 0; }, 900); }
      if (h === 1) { S.gx.to = -8; S.gy.to = -6; setTimeout(() => { S.gx.to = 8; }, 700); }
      if (h === 2) S.dome.x = .2;
    }
  }

  /* ---------- main loop ---------- */
  let last = performance.now();
  const eqB = [...document.querySelectorAll("#ohEq b")];
  function frame(now){
    requestAnimationFrame(frame);
    const f = Math.min(3, (now - last) / 16.67); last = now;
    if (!O.visible) return;
    const t = (now - O.t0) / 1000;
    habits(now);
    let lvl = 0;
    if (A.ctx && A.on) {
      A.an.getByteFrequencyData(A.buf); let s = 0; for (let i = 1; i < 9; i++) s += A.buf[i]; lvl = s / (8 * 255);
      while (A.ev.length && A.ev[0].t <= A.ctx.currentTime) {
        const e = A.ev.shift();
        if (e.k === "kick") { S.dome.x = Math.max(S.dome.x, 1.2); if (O.dancing) hop(-22, .86); else if (O.awake && !RM) S.sq.x = Math.min(S.sq.x, .975); }
        if (e.k === "snare" && O.dancing) S.tilt.to = S.tilt.to > 0 ? -9 : 9;
      }
    } else A.ev.length = 0;
    A.level += (lvl - A.level) * .25;
    eqB.forEach((b, i) => { b.style.height = (3 + (A.on && A.buf ? Math.min(13, A.buf[2 + i * 4] / 255 * 15) : 0)) + "px"; });
    S.y.to = O.awake && !RM ? Math.sin(t * 1.6) * 5 : 0;
    if (S.dome.x > 1) S.dome.to = O.awake ? .85 : .15;
    Object.values(S).forEach((s) => step(s, f));
    let sx = 0; if (O.shake) { const k = (now - O.shake) / 500; if (k < 1) sx = Math.sin(k * 30) * 10 * (1 - k); else O.shake = 0; }
    const br = RM ? 1 : O.awake ? 1 + Math.sin(t * 2.1) * .012 : 1 + Math.sin(t * .9) * .02;
    const sq = S.sq.x * br, sw = 1 / Math.sqrt(sq);
    el.hover.setAttribute("transform", `translate(${sx} ${S.y.x})`);
    el.body.setAttribute("transform", `rotate(${S.tilt.x} 150 272) translate(150 272) scale(${sw * S.lean.x} ${sq * S.lean.x}) translate(-150 -272)`);
    const h = Math.max(0, -S.y.x); el.shadow.setAttribute("rx", 112 - h * .7); el.shadow.setAttribute("opacity", .6 - h * .006);
    el.toast.setAttribute("transform", `translate(0 ${S.toast.x})`); el.toast.setAttribute("opacity", S.toast.x < -2 ? 1 : 0);
    const dome = Math.max(.1, S.dome.x + (O.state === "thinking" ? Math.sin(t * 12) * .3 : 0) + A.level * .5);
    el.domeGlow.setAttribute("opacity", Math.min(1, dome * .6));
    const es = 1 + S.eyeS.x, bl = Math.max(.06, Math.min(1, S.blink.x)), lv = A.level * .06;
    el.eyes.forEach((e, i) => {
      e.setAttribute("transform", `translate(${(i ? 194 : 106) + S.gx.x * .35} 154) scale(${es + lv} ${(es + lv) * bl})`);
      e.querySelector(".pupil").setAttribute("transform", `translate(${S.gx.x * .6} ${S.gy.x * .6})`);
      e.querySelector(".load").setAttribute("transform", `rotate(${t * 360 * (i ? -1 : 1)})`);
      e.querySelector(".glow").setAttribute("opacity", .45 + A.level * .8);
    });
    const mw = O.talk ? 8 + Math.abs(Math.sin(t * 22)) * 22 : 20;
    el.mouth.setAttribute("width", mw); el.mouth.setAttribute("x", 150 - mw / 2); el.mouth.setAttribute("opacity", O.talk ? .85 : 0);
    if (el.floor) el.floor.style.backgroundPosition = `0 ${(t * (RM ? 0 : A.on ? (O.dancing ? 60 : 26) : 8)) % 48}px`;
    if (!O.awake && !RM && Math.random() < .008 * f) zz();
  }
  function zz(){
    const z = document.createElement("div"); z.className = "oh-zz"; z.textContent = "z"; el.wrap.appendChild(z);
    z.animate([{ transform:"translate(0,0) scale(.7)", opacity:0 }, { opacity:.9, offset:.3 }, { transform:"translate(30px,-60px) scale(1.2)", opacity:0 }], { duration:2600 }).onfinish = () => z.remove();
  }
  requestAnimationFrame(frame);
  window.OttoHero = { set, say:(t, hold) => { if (!O.awake) wake(true); say(t, hold); }, music, wake:() => wake(false) };
})();
