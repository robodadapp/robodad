/*
 * RoboDad Radio: relaxing background music generated live in the browser.
 *
 * Nothing is downloaded or streamed. Every note is synthesised with the Web
 * Audio API, so there are no recordings and no licences to worry about. The
 * "Canon in D" station plays Pachelbel's chord progression and opening violin
 * line, a composition written around 1700 and long in the public domain.
 * "Jukebox '55" is an original doo-wop tune on the classic I-vi-IV-V changes.
 * "Half-Pipe '99", "Respawn Lounge" and "Block Party '03" are original loops in
 * the style of late-90s pop-punk, mid-2000s game-lobby electronica and
 * early-2000s boom-bap; "Haunted Hayride" is an original spooky tune for
 * Halloween; "Filmi Nights '75" is an original 1970s Bollywood-style groove and
 * "Diya Glow" a gentle festive tune for Diwali; "Snow Day", "Lantern Festival"
 * and "Crescent Night" are original holiday tunes, and "Study Hall" is an
 * original lo-fi loop for focus sessions. None of them borrow melodies
 * from real songs or films.
 *
 *   RoboRadio.play("lounge" | "canon" | "drive")
 *   RoboRadio.stop()
 *   RoboRadio.setVolume(0..1)
 *   RoboRadio.duck(true|false)     // quieter while RoboDad reads a reply aloud
 *   RoboRadio.setEnergy(0..1)      // game loops add layers as the energy rises
 *   RoboRadio.onchange = (state) => { ... }
 */
(function () {
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // small seeded random so melodies vary but stay pleasant
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pickOne = (a) => a[Math.floor(rand() * a.length)];

  let ctx, master, comp, wet, dry, delay, delayFb, delayOut;
  // The effects (reverb, echo) are shared. Each time a station starts it gets its own fresh input bus
  // (dry, wet, delay above), so the old station's already-scheduled notes can be faded out cleanly
  // instead of playing on under the new one.
  let dryFx, wetFx, delayNode;
  // How far ahead notes are scheduled. A phone that freezes for a moment (a big redraw, a slow
  // Android WebView) has this long before the music runs dry.
  const LOOKAHEAD = 1.2;
  let timer = null, current = null, bar = 0, nextBarTime = 0;
  let volume = 0.35, ducked = false, tempoMul = 1, playToken = 0, energy = 0.5;

  function impulse(seconds, decay) {
    const len = ctx.sampleRate * seconds, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function setup(useCtx) {
    if (ctx && !useCtx) return;
    ctx = useCtx || new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0;
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3;
    // a 40 Hz high-pass clears rumble nobody can hear, so the compressor spends its headroom on what phones and laptops can play
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 40; hp.Q.value = 0.7;
    master.connect(hp).connect(comp).connect(ctx.destination);

    dryFx = ctx.createGain(); dryFx.gain.value = 0.8; dryFx.connect(master);
    const rev = ctx.createConvolver(); rev.buffer = impulse(2.8, 2.5);
    wetFx = ctx.createGain(); wetFx.gain.value = 0.35; wetFx.connect(rev).connect(master);

    // tempo-synced echo for the synthwave arpeggio
    delayNode = ctx.createDelay(1.5); delayFb = ctx.createGain(); delayFb.gain.value = 0.35;
    delayOut = ctx.createGain(); delayOut.gain.value = 0.3;
    delayNode.connect(delayFb).connect(delayNode); delayNode.connect(delayOut).connect(wetFx);
    newBus();
    // Android can pause the audio engine on its own (another app, a call, a slow WebView).
    // If that happens while a station is meant to be playing, ask for it back.
    if (!useCtx) ctx.onstatechange = () => { if (timer && ctx.state !== "running") rescue("stall"); };
  }

  // iPhones mute Web Audio when the ring/silent switch is on, unless the page
  // tells Safari this is media playback. Newer Safari has navigator.audioSession;
  // older versions switch modes once an <audio> element is playing.
  let unlockEl = null;
  function unlockMediaPlayback() {
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
    if (unlockEl) { unlockEl.play().catch(() => {}); return; }
    const sr = 8000, n = sr / 2, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
    unlockEl = new Audio(URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
    unlockEl.loop = true; unlockEl.volume = 0.01; unlockEl.setAttribute("playsinline", "");
    unlockEl.play().catch(() => {});
  }

  function newBus() {
    dry = ctx.createGain(); dry.connect(dryFx);
    wet = ctx.createGain(); wet.connect(wetFx);
    delay = ctx.createGain(); delay.connect(delayNode);
  }
  // fade the current bus out (its notes are still scheduled) and start a fresh one
  function swapBus() {
    const old = [dry, wet, delay], t = ctx.currentTime;
    old.forEach(g => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.25); });
    setTimeout(() => old.forEach(g => { try { g.disconnect(); } catch (e) {} }), (LOOKAHEAD + 5) * 1000);
    newBus();
  }

  // Watchdog: while a station is on, the audio engine must be running and the notes must keep
  // flowing. If either slips, put it right and tell the page (it counts it, anonymously).
  let lastKick = 0;
  const told = {};
  function report(kind) {
    const now = performance.now();
    if (told[kind] && now - told[kind] < 60000) return;
    told[kind] = now;
    try { api.onstall && api.onstall(kind); } catch (e) {}
  }
  function rescue(kind) {
    if (document.hidden) return;                       // the phone put us away; pick it up when we're back
    const now = performance.now(); if (now - lastKick < 1500) return; lastKick = now;
    report(kind);
    unlockMediaPlayback();
    ctx.resume().catch(() => {});
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && timer && ctx && ctx.state !== "running") rescue("stall"); });

  function out(node, sendDelay) {
    node.connect(dry); node.connect(wet);
    if (sendDelay) node.connect(delay);
  }

  function env(g, t, a, peak, d, sustain, rel, end) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + d);
    g.gain.setValueAtTime(Math.max(sustain, 0.0001), end);
    g.gain.exponentialRampToValueAtTime(0.0001, end + rel);
  }

  // ---------- instruments ----------
  function pad(notes, t, dur, { type = "sawtooth", cutoff = 900, level = 0.05 } = {}) {
    notes.forEach((n) => {
      [-7, 7].forEach((cents) => {
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = type; o.frequency.value = mtof(n); o.detune.value = cents;
        f.type = "lowpass"; f.frequency.value = cutoff; f.Q.value = 0.4;
        env(g, t, 0.9, level, 0.5, level * 0.8, 1.4, t + dur);
        o.connect(f).connect(g); out(g);
        o.start(t); o.stop(t + dur + 1.6);
      });
    });
  }

  function epiano(n, t, dur, vel = 1) {
    // two-operator FM: a warm electric-piano tone
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    const f = mtof(n);
    c.frequency.value = f; m.frequency.value = f;
    mg.gain.setValueAtTime(f * 1.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 1.2);
    m.connect(mg).connect(c.frequency);
    env(g, t, 0.018, 0.09 * vel, 1.4, 0.02 * vel, 0.5, t + dur);
    c.connect(g); out(g);
    c.start(t); m.start(t); c.stop(t + dur + 0.6); m.stop(t + dur + 0.6);
  }

  function pluck(n, t, { type = "triangle", level = 0.08, decay = 1.6, cutoff = 2400, echo = false } = {}) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.frequency.value = mtof(n);
    f.type = "lowpass"; f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(cutoff * 0.3, t + decay);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(f).connect(g); out(g, echo);
    o.start(t); o.stop(t + decay + 0.05);
  }

  function bass(n, t, dur, { type = "triangle", level = 0.12, cutoff = 500 } = {}) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.frequency.value = mtof(n);
    f.type = "lowpass"; f.frequency.value = cutoff;
    env(g, t, 0.02, level, 0.3, level * 0.7, 0.15, t + dur);
    o.connect(f).connect(g); g.connect(dry);
    o.start(t); o.stop(t + dur + 0.2);
  }

  let noiseBuf = null;
  function noise() {
    if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  function brush(t, level = 0.05) {
    noise();
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noiseBuf; f.type = "bandpass"; f.frequency.value = 3200; f.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    n.connect(f).connect(g); out(g); n.start(t); n.stop(t + 0.2);
  }

  function sax(n, t, dur, level = 0.05) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = "sawtooth"; o.frequency.value = mtof(n);
    lfo.frequency.value = 5.2; lg.gain.value = 6; lfo.connect(lg).connect(o.detune);
    f.type = "lowpass"; f.frequency.value = 1400; f.Q.value = 1.2;
    env(g, t, 0.06, level, 0.2, level * 0.75, 0.25, t + dur);
    o.connect(f).connect(g); out(g);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.3); lfo.stop(t + dur + 0.3);
  }

  function softKick(t, level = 0.16) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(dry); o.start(t); o.stop(t + 0.32);
  }

  // drums and a crunchy guitar for the newer stations
  function hit(t, { type = "highpass", freq = 7000, q = 0.7, level = 0.03, decay = 0.05 } = {}) {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    n.connect(f).connect(g); out(g); n.start(t); n.stop(t + Math.min(0.29, decay + 0.02));
  }
  const hat = (t, level = 0.025, open = false) => hit(t, { level, decay: open ? 0.2 : 0.045 });
  function snare(t, level = 0.08, tone = 190) {
    hit(t, { type: "bandpass", freq: 2200, q: 0.6, level, decay: 0.17 });
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(tone, t); o.frequency.exponentialRampToValueAtTime(tone * 0.7, t + 0.08);
    g.gain.setValueAtTime(level * 0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g); out(g); o.start(t); o.stop(t + 0.12);
  }
  function kick(t, level = 0.22) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(dry); o.start(t); o.stop(t + 0.37);
  }
  let shaper = null;
  function crunch() {
    if (!shaper) { shaper = new Float32Array(1025); for (let i = 0; i < 1025; i++) shaper[i] = Math.tanh((i / 512 - 1) * 4); }   // odd length, so silence stays silent
    const w = ctx.createWaveShaper(); w.curve = shaper; w.oversample = "2x"; return w;
  }
  // power chord (root, fifth, octave) through a little distortion; muted = palm-muted chug
  function power(root, t, dur, { level = 0.03, muted = true } = {}) {
    const pre = ctx.createGain(), ws = crunch(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    pre.gain.value = 0.9; g.gain.value = 0; f.type = "lowpass"; f.frequency.value = muted ? 1400 : 2600;
    [0, 7, 12].forEach((iv) => [-6, 6].forEach((c) => {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(root + iv); o.detune.value = c;
      o.connect(pre); o.start(t); o.stop(t + dur + 0.1);
    }));
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.005);
    g.gain.exponentialRampToValueAtTime(level * (muted ? 0.12 : 0.55), t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    pre.connect(ws).connect(f).connect(g); out(g);
  }

  // a wobbly, gliding sine: the "theremin" for the Halloween station
  function theremin(notes, t, step, level = 0.05) {
    const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = "sine"; lfo.frequency.value = 6; lg.gain.value = 14; lfo.connect(lg).connect(o.detune);
    o.frequency.setValueAtTime(mtof(notes[0]), t);
    notes.forEach((n, k) => { if (k) o.frequency.setTargetAtTime(mtof(n), t + k * step - 0.05, 0.07); });
    const end = t + notes.length * step;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.25);
    g.gain.setValueAtTime(level, end - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, end + 0.4);
    o.connect(g); out(g, true); o.start(t); lfo.start(t); o.stop(end + 0.5); lfo.stop(end + 0.5);
  }

  // Indian-style instruments, approximated with simple synthesis
  function drum(t, freq, level, decay, bend = 0.6) {          // dholak/tabla-style tuned hit
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * bend, t + decay);
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g); out(g); o.start(t); o.stop(t + decay + 0.02);
  }
  const dha = (t, l = 0.16) => { drum(t, 110, l, 0.32, 0.55); hit(t, { type: "bandpass", freq: 900, level: l * 0.18, decay: 0.05 }); };
  const na = (t, l = 0.07) => { drum(t, 420, l, 0.12, 0.9); hit(t, { type: "highpass", freq: 3000, level: l * 0.25, decay: 0.03 }); };
  function harmonium(notes, t, dur, level = 0.022) {             // reedy, slightly wavering drone
    notes.forEach((n) => {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      o.type = "square"; o.frequency.value = mtof(n); l.frequency.value = 4.5; lg.gain.value = 4; l.connect(lg).connect(o.detune);
      f.type = "lowpass"; f.frequency.value = 1500; env(g, t, 0.15, level, 0.3, level * 0.85, 0.4, t + dur);
      o.connect(f).connect(g); out(g); o.start(t); l.start(t); o.stop(t + dur + 0.5); l.stop(t + dur + 0.5);
    });
  }
  function sitar(n, t, level = 0.05, slide = 0) {                // bright pluck with a little slide into the note
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "sawtooth"; o2.type = "sawtooth"; o2.detune.value = 9;
    [o, o2].forEach((x) => { x.frequency.setValueAtTime(mtof(n - slide), t); x.frequency.exponentialRampToValueAtTime(mtof(n), t + (slide ? 0.12 : 0.001)); });
    f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 1.4;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(f); o2.connect(f); f.connect(g); out(g, true); o.start(t); o2.start(t); o.stop(t + 1.5); o2.stop(t + 1.5);
  }
  function bell(n, t, level = 0.04) {
    [1, 2.76, 5.4].forEach((r, k) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = mtof(n) * r;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level / (k + 1), t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2 / (k + 1));
      o.connect(g); out(g, true); o.start(t); o.stop(t + 2.3);
    });
  }

  function gong(n, t, level = 0.06) {                                 // soft gong for Lunar New Year
    [1, 1.48, 2.1, 2.9].forEach((r, k) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.setValueAtTime(mtof(n) * r, t);
      o.frequency.exponentialRampToValueAtTime(mtof(n) * r * 0.985, t + 3);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level / (k + 1), t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
      o.connect(g); out(g); o.start(t); o.stop(t + 3.6);
    });
  }
  function zither(n, t, level = 0.07, bend = 0) {                     // guzheng/oud-style pluck with an optional bend
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "sawtooth"; o.frequency.setValueAtTime(mtof(n), t);
    if (bend) { o.frequency.setValueAtTime(mtof(n), t + 0.12); o.frequency.linearRampToValueAtTime(mtof(n + bend), t + 0.32); }
    f.type = "lowpass"; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.9);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    o.connect(f).connect(g); out(g, true); o.start(t); o.stop(t + 1.4);
  }

  // ---------- stations ----------
  const STATIONS = {
    // Lobby Lounge: smooth "elevator" jazz in F
    lounge: {
      name: "Lobby Lounge", bpm: 84,
      bars: [
        { root: 43, chord: [58, 62, 65, 69] }, // Gm9
        { root: 36, chord: [58, 62, 64, 69] }, // C13
        { root: 41, chord: [57, 60, 64, 67] }, // Fmaj9
        { root: 38, chord: [53, 57, 60, 64] }, // Dm9
        { root: 46, chord: [58, 62, 65, 69] }, // Bbmaj7
        { root: 45, chord: [55, 60, 64, 67] }, // Am7
        { root: 43, chord: [53, 58, 62, 65] }, // Gm7
        { root: 36, chord: [58, 65, 67, 70] }, // C7sus
      ],
      play(i, t, b) {
        const { root, chord } = this.bars[i % this.bars.length];
        chord.forEach((n) => epiano(n, t, b * 1.5, 0.8));
        chord.forEach((n) => epiano(n, t + b * 2.5, b * 1, 0.45));
        bass(root, t, b * 1.5); bass(root + 7, t + b * 2, b * 0.9); bass(root + 12, t + b * 3, b * 0.9, { level: 0.08 });
        const scale = [77, 79, 81, 84, 86, 89];
        [0.5, 1.5, 3].forEach((beat) => { if (rand() < 0.55) epiano(pickOne(scale), t + b * beat, b * 0.9, 0.5); });
      },
    },
    // Canon in D: Pachelbel's progression with harp arpeggios and the violin line
    canon: {
      name: "Canon in D", bpm: 58,
      chords: [
        { bass: 50, arp: [62, 66, 69, 74], top: 78 }, // D
        { bass: 45, arp: [61, 64, 69, 73], top: 76 }, // A
        { bass: 47, arp: [59, 62, 66, 71], top: 74 }, // Bm
        { bass: 42, arp: [57, 61, 66, 69], top: 73 }, // F#m
        { bass: 43, arp: [55, 59, 62, 67], top: 71 }, // G
        { bass: 38, arp: [62, 66, 69, 74], top: 69 }, // D
        { bass: 43, arp: [55, 59, 62, 67], top: 71 }, // G
        { bass: 45, arp: [57, 61, 64, 69], top: 73 }, // A
      ],
      play(i, t, b) {
        // two chords per bar (each lasts two beats)
        for (let k = 0; k < 2; k++) {
          const idx = (i * 2 + k) % 8, c = this.chords[idx], cycle = Math.floor((i * 2 + k) / 8);
          const ct = t + k * 2 * b;
          bass(c.bass, ct, 2 * b, { level: 0.13, cutoff: 400 });
          pad(c.arp.slice(0, 3), ct, 2 * b, { type: "triangle", cutoff: 1400, level: 0.035 });
          const order = cycle % 2 === 0 ? [0, 1, 2, 3] : [3, 2, 1, 2];
          order.forEach((o, j) => pluck(c.arp[o] + (cycle % 3 === 2 ? 12 : 0), ct + j * b / 2, { level: 0.1, decay: 1.8 }));
          if (cycle >= 1) pad([c.top], ct, 2 * b, { type: "triangle", cutoff: 2600, level: 0.05 });
        }
      },
    },
    // Jukebox '55: original doo-wop on I-vi-IV-V, swung 12/8 feel
    jukebox: {
      name: "Jukebox '55", bpm: 66,
      bars: [
        { walk: [36, 40, 43, 45], chord: [60, 64, 67], tones: [72, 76, 79] }, // C
        { walk: [33, 36, 40, 45], chord: [60, 64, 69], tones: [72, 76, 81] }, // Am
        { walk: [29, 33, 36, 38], chord: [60, 65, 69], tones: [72, 77, 81] }, // F
        { walk: [31, 35, 38, 40], chord: [59, 62, 67], tones: [71, 74, 79] }, // G
      ],
      play(i, t, b) {
        const { walk, chord, tones } = this.bars[i % 4];
        for (let beat = 0; beat < 4; beat++) {
          for (let tr = 0; tr < 3; tr++) {
            const tt = t + beat * b + tr * b / 3, acc = tr === 0 ? 1 : 0.6;
            chord.forEach((n) => pluck(n, tt, { type: "triangle", level: 0.035 * acc, decay: 0.45, cutoff: 2600 }));
          }
          bass(walk[beat], t + beat * b, b * 0.85, { level: 0.15, cutoff: 600 });
          if (beat % 2 === 1) brush(t + beat * b, 0.06);
        }
        pad(chord.map((n) => n - 12), t, 4 * b, { type: "triangle", cutoff: 1600, level: 0.022 });
        if (i % 8 >= 4) {
          const motif = i % 2 ? [tones[2], tones[1], tones[0]] : [tones[0], tones[1], tones[2]];
          sax(motif[0], t, b * 1.4); sax(motif[1], t + b * 1.67, b * 0.6); sax(motif[2], t + b * 2.33, b * 1.4);
        }
      },
    },
    // Midnight Drive: mellow synthwave in A minor
    drive: {
      name: "Midnight Drive", bpm: 92,
      bars: [
        { root: 33, chord: [57, 60, 64] }, // Am
        { root: 29, chord: [53, 57, 60] }, // F
        { root: 36, chord: [55, 60, 64] }, // C
        { root: 31, chord: [55, 59, 62] }, // G
      ],
      play(i, t, b) {
        const { root, chord } = this.bars[i % 4];
        pad(chord.map((n) => n - 12), t, 4 * b, { type: "sawtooth", cutoff: 700, level: 0.05 });
        for (let s = 0; s < 8; s++) bass(root + (s % 4 === 3 ? 12 : 0), t + s * b / 2, b * 0.4, { type: "sawtooth", level: 0.08, cutoff: 380 });
        const arp = [...chord, chord[0] + 12];
        for (let s = 0; s < 16; s++) pluck(arp[s % 4] + 12, t + s * b / 4, { type: "sawtooth", level: 0.04, decay: 0.35, cutoff: 1300, echo: true });
        softKick(t); softKick(t + 2 * b);
      },
    },
  };

  // Half-Pipe '99: original late-90s skate pop-punk in D (I-V-vi-IV), fast and bright
  STATIONS.skate = {
    name: "Half-Pipe '99", bpm: 152,
    roots: [50, 45, 47, 43], // D A Bm G power chords
    lead: [[74, 76, 78, 76], [73, 76, 73, 69], [71, 74, 78, 76], [74, 71, 67, 69]],
    play(i, t, b) {
      const r = this.roots[i % 4], chorus = i % 16 >= 8;
      for (let e = 0; e < 8; e++) {
        power(r, t + e * b / 2, b / 2 * 0.9, { muted: !chorus || e % 4 === 3, level: chorus ? 0.085 : 0.09 });
        bass(r - 12, t + e * b / 2, b * 0.42, { type: "sawtooth", level: 0.08, cutoff: 450 });
        hat(t + e * b / 2, e % 2 ? 0.018 : 0.026, chorus && e === 0);
      }
      kick(t, 0.16); kick(t + 2.5 * b, 0.13); kick(t + 2 * b, 0.16);
      snare(t + b, 0.055); snare(t + 3 * b, 0.055);
      if (chorus) this.lead[i % 4].forEach((n, k) => pluck(n, t + k * b, { type: "square", level: 0.022, decay: 0.5, cutoff: 2200 }));
    },
  };
  // Respawn Lounge: original mid-2000s game-lobby electronica in E minor, pumping and spacey
  STATIONS.lobby = {
    name: "Respawn Lounge", bpm: 124,
    bars: [
      { root: 40, chord: [64, 67, 71] }, // Em
      { root: 36, chord: [60, 64, 67] }, // C
      { root: 43, chord: [62, 67, 71] }, // G
      { root: 38, chord: [62, 66, 69] }, // D
    ],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 4];
      pad(chord.map((n) => n - 12), t, 4 * b, { type: "sawtooth", cutoff: 600, level: 0.032 });
      for (let k = 0; k < 4; k++) {
        softKick(t + k * b, 0.21);
        chord.forEach((n) => pluck(n, t + k * b + 0.06, { type: "sawtooth", level: 0.03, decay: b * 0.8, cutoff: 1100 }));
        hat(t + (k + 0.5) * b, 0.03);
        bass(root, t + (k + 0.5) * b, b * 0.4, { type: "square", level: 0.1, cutoff: 320 });
      }
      snare(t + b, 0.05, 230); snare(t + 3 * b, 0.05, 230);
      const arp = [chord[0], chord[1], chord[2], chord[1] + 12];
      if (i % 8 >= 2) for (let s = 0; s < 16; s++) pluck(arp[(s * 3) % 4] + 12, t + s * b / 4, { type: "square", level: 0.024, decay: 0.22, cutoff: 2400, echo: true });
    },
  };
  // Block Party '03: original laid-back early-2000s boom-bap with warm keys, swung
  STATIONS.block = {
    name: "Block Party '03", bpm: 88,
    bars: [
      { root: 38, chord: [53, 57, 60, 64] }, // Dm9
      { root: 43, chord: [53, 59, 64] },     // G13
      { root: 36, chord: [52, 55, 59, 62] }, // Cmaj9
      { root: 33, chord: [55, 59, 60, 64] }, // Am9
    ],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 4], sw = b * 0.08;   // swing
      chord.forEach((n) => epiano(n, t, b * 1.6, 0.75));
      chord.forEach((n) => epiano(n, t + 1.5 * b + sw, b * 0.9, 0.45));
      [0, 1.5, 2.5].forEach((p) => { kick(t + p * b + (p % 1 ? sw : 0), 0.2); bass(root, t + p * b + (p % 1 ? sw : 0), b * 0.7, { level: 0.12, cutoff: 260 }); });
      snare(t + b, 0.07, 170); snare(t + 3 * b, 0.07, 170);
      for (let e = 0; e < 8; e++) hat(t + e * b / 2 + (e % 2 ? sw : 0), e % 2 ? 0.013 : 0.02);
      if (rand() < 0.6) hit(t + rand() * 4 * b, { level: 0.006, decay: 0.01, freq: 3000 });   // vinyl crackle
      if (i % 8 >= 4) [0.5, 2, 3].forEach((p) => { if (rand() < 0.7) pluck(pickOne([69, 72, 74, 76, 79]), t + p * b + sw, { type: "sine", level: 0.05, decay: 1.2, cutoff: 3000 }); });
    },
  };

  // Haunted Hayride: original spooky organ, music box and theremin in D minor (i-VI-iv-V)
  STATIONS.haunt = {
    name: "Haunted Hayride", bpm: 96,
    bars: [
      { root: 38, chord: [62, 65, 69], box: [74, 77, 81, 77] }, // Dm
      { root: 34, chord: [62, 65, 70], box: [74, 77, 82, 77] }, // Bb
      { root: 43, chord: [62, 67, 70], box: [74, 79, 82, 79] }, // Gm
      { root: 45, chord: [61, 64, 69], box: [73, 76, 81, 76] }, // A
    ],
    tunes: [[74, 73, 74, 77], [70, 69, 67, 69], [74, 77, 76, 74], [73, 76, 73, 69]],
    play(i, t, b) {
      const { root, chord, box } = this.bars[i % 4];
      pad(chord.map((n) => n - 12), t, 4 * b, { type: "square", cutoff: 900, level: 0.03 });
      bass(root, t, b * 1.8, { level: 0.11, cutoff: 300 }); bass(root + 7, t + 2 * b, b * 1.8, { level: 0.08, cutoff: 300 });
      for (let k = 0; k < 8; k++) pluck(box[k % 4] + 12, t + k * b / 2, { type: "triangle", level: 0.035, decay: 0.9, cutoff: 4000, echo: k % 4 === 3 });
      if (i % 8 >= 4) theremin(this.tunes[i % 4], t, b, 0.05);
      softKick(t, 0.12); brush(t + 2 * b, 0.04);
    },
  };

  // Filmi Nights '75: original 1970s Bollywood-style groove in D minor, dholak, harmonium, sitar and strings
  STATIONS.filmi = {
    name: "Filmi Nights '75", bpm: 104,
    bars: [
      { root: 38, chord: [62, 65, 69] }, // Dm
      { root: 36, chord: [60, 64, 67] }, // C
      { root: 34, chord: [58, 62, 65] }, // Bb
      { root: 33, chord: [57, 61, 64] }, // A
    ],
    riffs: [[74, 75, 77, 74, 72, 74], [72, 74, 76, 72, 70, 72], [70, 72, 74, 70, 69, 70], [69, 70, 73, 76, 75, 73]],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 4];
      harmonium(chord.map((n) => n - 12), t, 4 * b, 0.03);
      bass(root, t, b * 0.9, { level: 0.15, cutoff: 280 }); bass(root + 7, t + 2 * b, b * 0.9, { level: 0.12, cutoff: 280 });
      [0, 1.5, 2, 3.5].forEach((p) => dha(t + p * b, p ? 0.2 : 0.26));       // keherwa-style feel
      [0.5, 1, 2.5, 3, 3.75].forEach((p) => na(t + p * b, 0.1));
      const r = this.riffs[i % 4];
      if (i % 8 >= 2) r.forEach((n, k) => sitar(n, t + k * b * 0.66, 0.085, k === 0 ? 2 : 0));
      if (i % 8 >= 4) pad(chord.map((n) => n + 12), t, 4 * b, { type: "sawtooth", cutoff: 2200, level: 0.026 });   // string swell
    },
  };
  // Diya Glow: original gentle festive tune for Diwali, drone, santoor-like shimmer, bells and soft hand drum
  STATIONS.diya = {
    name: "Diya Glow", bpm: 80,
    scale: [62, 64, 66, 69, 71, 74, 76, 78],   // D major pentatonic-ish, warm and bright
    play(i, t, b) {
      harmonium([50, 57], t, 4 * b, 0.03);                                     // Sa-Pa drone
      bass(38, t, b * 3, { level: 0.13, cutoff: 220 });
      for (let k = 0; k < 8; k++) {                                              // santoor shimmer: quick repeated plucks
        const n = this.scale[(i * 3 + k * 2) % this.scale.length];
        pluck(n, t + k * b / 2, { type: "triangle", level: 0.085, decay: 0.9, cutoff: 5000 });
        if (k % 2) pluck(n, t + k * b / 2 + b / 8, { type: "triangle", level: 0.045, decay: 0.6, cutoff: 5000 });
      }
      if (i % 2 === 0) bell(86, t, 0.06); else bell(81, t + 2 * b, 0.05);
      drum(t, 120, 0.16, 0.35, 0.6); drum(t + 2.5 * b, 120, 0.11, 0.3, 0.6); na(t + 1.5 * b, 0.06); na(t + 3 * b, 0.06);
    },
  };

  // Snow Day: original cozy winter tune in F, celesta bells, sleigh-bell shaker, warm pad
  STATIONS.snow = {
    name: "Snow Day", bpm: 92,
    bars: [
      { root: 41, chord: [65, 69, 72], arp: [77, 81, 84, 81] }, // F
      { root: 38, chord: [62, 65, 69], arp: [74, 77, 81, 77] }, // Dm
      { root: 46, chord: [62, 65, 70], arp: [74, 77, 82, 77] }, // Bb
      { root: 36, chord: [64, 67, 72], arp: [76, 79, 84, 79] }, // C
    ],
    play(i, t, b) {
      const { root, chord, arp } = this.bars[i % 4];
      pad(chord.map((n) => n - 12), t, 4 * b, { type: "triangle", cutoff: 1400, level: 0.04 });
      bass(root, t, b * 1.8, { level: 0.12, cutoff: 260 }); bass(root + 7, t + 2 * b, b * 1.8, { level: 0.09, cutoff: 260 });
      for (let k = 0; k < 8; k++) pluck(arp[k % 4], t + k * b / 2, { type: "sine", level: 0.07, decay: 1.4, cutoff: 6000, echo: k === 7 });
      if (i % 4 === 0) bell(89, t, 0.04);
      for (let k = 0; k < 8; k++) hit(t + k * b / 2, { type: "highpass", freq: 8000, level: k % 2 ? 0.012 : 0.02, decay: 0.08 });
      softKick(t, 0.1); brush(t + 2 * b, 0.04);
    },
  };
  // Lantern Festival: original Lunar New Year tune on a major pentatonic scale, zither plucks, drum and gong
  STATIONS.lantern = {
    name: "Lantern Festival", bpm: 100,
    lines: [[72, 74, 76, 79, 76, 74], [79, 81, 79, 76, 74, 76], [72, 76, 74, 72, 69, 72], [74, 76, 79, 81, 79, 76]],
    play(i, t, b) {
      const roots = [48, 45, 41, 43], r = roots[i % 4];
      harmonium([r + 12, r + 19], t, 4 * b, 0.018);
      bass(r - 12, t, b * 1.8, { level: 0.12, cutoff: 260 }); bass(r - 5, t + 2 * b, b * 1.8, { level: 0.09, cutoff: 260 });
      this.lines[i % 4].forEach((n, k) => zither(n, t + k * b * 0.66, 0.12, k === 5 && i % 2 ? 2 : 0));
      drum(t, 95, 0.2, 0.4, 0.6); drum(t + 2 * b, 95, 0.15, 0.35, 0.6); na(t + b, 0.07); na(t + 3 * b, 0.07); na(t + 3.5 * b, 0.05);
      if (i % 8 === 0) gong(43, t, 0.07);
    },
  };
  // Crescent Night: original gentle tune for Eid, oud-like plucks on a hijaz-flavoured scale, frame drum and drone
  STATIONS.crescent = {
    name: "Crescent Night", bpm: 84,
    lines: [[62, 63, 66, 67, 69, 67], [69, 70, 69, 67, 66, 63], [62, 66, 67, 69, 70, 69], [67, 66, 63, 62, 63, 62]],
    play(i, t, b) {
      harmonium([50, 57], t, 4 * b, 0.03);
      bass(38, t, b * 2, { level: 0.12, cutoff: 240 });
      this.lines[i % 4].forEach((n, k) => zither(n - 12, t + k * b * 0.66, 0.13, k === 2 ? -1 : 0));
      if (i % 4 >= 2) this.lines[(i + 1) % 4].slice(0, 3).forEach((n, k) => pluck(n + 12, t + (k + 4) * b * 0.5, { type: "sine", level: 0.04, decay: 1.2, cutoff: 5000, echo: true }));
      drum(t, 85, 0.2, 0.45, 0.6); na(t + 1.5 * b, 0.06); drum(t + 2 * b, 85, 0.13, 0.4, 0.6); na(t + 3 * b, 0.06); na(t + 3.5 * b, 0.05);
    },
  };
  // Study Hall: original lo-fi loop for focus sessions. Jazzy ii-V-I-vi with rootless 9th voicings on
  // electric piano, a lazy swung boom-bap beat kept very quiet, and a little vinyl crackle.
  STATIONS.study = {
    name: "Study Hall", bpm: 74,
    bars: [
      { root: 38, chord: [65, 69, 72, 76] },   // Dm9
      { root: 43, chord: [65, 69, 71, 76] },   // G13
      { root: 36, chord: [64, 67, 71, 74] },   // Cmaj9
      { root: 45, chord: [60, 64, 67, 71] },   // Am9
    ],
    lines: [[76, 74, 72], [79, 76], [74, 76, 79, 81], [72, 69]],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 4];
      chord.forEach((n, k) => epiano(n, t + k * 0.025, 2.2 * b, 0.68));
      chord.slice(1).forEach((n, k) => epiano(n, t + 2.5 * b + k * 0.02, 1.2 * b, 0.35));
      bass(root, t, b * 2.2, { level: 0.11, cutoff: 300 }); bass(root + 7, t + 2.5 * b, b * 1.2, { level: 0.08, cutoff: 300 });
      if (i % 2 === 1) this.lines[i % 4].forEach((n, k) => pluck(n, t + (1 + k * 0.75) * b, { type: "sine", level: 0.035, decay: 1.6, cutoff: 3500, echo: k === this.lines[i % 4].length - 1 }));
      softKick(t, 0.12); softKick(t + 1.75 * b, 0.08); softKick(t + 2.5 * b, 0.1);
      brush(t + b, 0.05); brush(t + 3 * b, 0.05);
      for (let k = 0; k < 8; k++) hit(t + (Math.floor(k / 2) + (k % 2 ? 0.58 : 0)) * b, { type: "highpass", freq: 7500, level: k % 2 ? 0.006 : 0.011, decay: 0.05 });
      for (let k = 0; k < 6; k++) hit(t + rand() * 4 * b, { type: "highpass", freq: 3000, level: 0.004, decay: 0.012 });   // vinyl crackle
    },
  };

  // ---------- chess stations ----------
  // One original loop per dad for the chess page ("Beat Dad"). They are hidden from the radio
  // picker (hidden: true) and are played by key: RoboRadio.play("chess-skater"). Each is written
  // to sound like the dad: his board, his sound effects and his trash talk.
  function brass(notes, t, dur, level = 0.055) {            // short, bright section stab
    notes.forEach((n) => {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = "sawtooth"; o.frequency.value = mtof(n); o.detune.value = ((n % 3) - 1) * 5;
      f.type = "lowpass"; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(2600, t + 0.06); f.frequency.exponentialRampToValueAtTime(1200, t + dur);
      env(g, t, 0.02, level, 0.1, level * 0.6, 0.12, t + dur);
      o.connect(f).connect(g); out(g); o.start(t); o.stop(t + dur + 0.2);
    });
  }
  function clav(n, t, level = 0.06) {                       // plucky, funky electric clavinet
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "sawtooth"; o.frequency.value = mtof(n);
    f.type = "bandpass"; f.Q.value = 2.2; f.frequency.setValueAtTime(2800, t); f.frequency.exponentialRampToValueAtTime(900, t + 0.14);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(f).connect(g); out(g); o.start(t); o.stop(t + 0.22);
  }
  function blip(n, t, { type = "square", level = 0.03, dur = 0.07, to = 0, echo = true } = {}) {   // arcade-style beep
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(mtof(n), t); if (to) o.frequency.exponentialRampToValueAtTime(mtof(to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); out(g, echo); o.start(t); o.stop(t + dur + 0.03);
  }
  const chess = (key, def) => { STATIONS["chess-" + key] = Object.assign({ hidden: true }, def); };

  // Modern Dad: easy-going Saturday-afternoon dad rock/lo-fi in G (Gmaj7-Em7-Cmaj7-D6), warm keys and brushes
  chess("modern", {
    name: "Modern Dad", bpm: 88,
    bars: [
      { root: 43, chord: [59, 62, 66, 71] },   // Gmaj7
      { root: 40, chord: [59, 62, 64, 67] },   // Em7
      { root: 36, chord: [60, 64, 67, 71] },   // Cmaj7
      { root: 38, chord: [62, 66, 69, 71] },   // D6
    ],
    scale: [79, 81, 83, 86, 88],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 4];
      chord.forEach((n, k) => epiano(n, t + k * 0.02, 1.6 * b, 0.75));
      chord.slice(1).forEach((n, k) => epiano(n, t + 2.5 * b + k * 0.02, 1.2 * b, 0.4));
      bass(root, t, b * 1.8, { level: 0.11, cutoff: 320 }); bass(root + 7, t + 2.5 * b, b * 1.2, { level: 0.08, cutoff: 320 });
      [0.5, 1.5, 3, 3.5].forEach((beat) => { if (rand() < (i % 8 >= 4 ? 0.7 : 0.4)) epiano(pickOne(this.scale), t + b * beat, b * 0.8, 0.45); });
      softKick(t, 0.13); softKick(t + 2 * b, 0.1); brush(t + b, 0.045); brush(t + 3 * b, 0.05);
    },
  });

  // Skater Dad: fast pop-punk in E (I-V-vi-IV), chugging power chords and a bratty lead
  chess("skater", {
    name: "Skater Dad", bpm: 150,
    roots: [40, 47, 49, 45],                   // E B C# A
    lead: [[80, 83, 85, 83], [83, 85, 88, 85], [85, 88, 90, 88], [80, 83, 85, 80]],
    play(i, t, b) {
      const r = this.roots[i % 4], chorus = i % 8 >= 4;
      for (let e = 0; e < 8; e++) {
        power(r, t + e * b / 2, b / 2 * 0.9, { muted: !chorus || e % 4 === 3, level: chorus ? 0.08 : 0.085 });
        bass(r, t + e * b / 2, b * 0.42, { type: "sawtooth", level: 0.07, cutoff: 450 });
        hat(t + e * b / 2, e % 2 ? 0.017 : 0.025, chorus && e === 0);
      }
      kick(t, 0.16); kick(t + 2 * b, 0.16); kick(t + 2.5 * b, 0.12);
      snare(t + b, 0.055); snare(t + 3 * b, 0.055);
      if (chorus) this.lead[i % 4].forEach((n, k) => pluck(n, t + k * b, { type: "square", level: 0.022, decay: 0.5, cutoff: 2200 }));
    },
  });

  // Arcade Dad: 80s synthwave in A minor (Am-F-C-G), gated drums, pulsing bass and an echoing arpeggio
  chess("eighties", {
    name: "Arcade Dad", bpm: 116,
    bars: [
      { root: 45, arp: [69, 72, 76, 81] },   // Am
      { root: 41, arp: [65, 69, 72, 77] },   // F
      { root: 48, arp: [67, 72, 76, 79] },   // C
      { root: 43, arp: [67, 71, 74, 79] },   // G
    ],
    play(i, t, b) {
      const { root, arp } = this.bars[i % 4];
      pad(arp.slice(0, 3).map((n) => n - 12), t, 4 * b, { type: "sawtooth", cutoff: 900, level: 0.03 });
      for (let s = 0; s < 8; s++) bass(root + (s % 4 === 3 ? 12 : 0), t + s * b / 2, b * 0.42, { type: "sawtooth", level: 0.08, cutoff: 520 });
      const order = [0, 1, 2, 3, 2, 1, 2, 3, 0, 2, 1, 3, 2, 3, 1, 2];
      if (i % 8 >= 1) for (let s = 0; s < 16; s++) pluck(arp[order[s]], t + s * b / 4, { type: "sawtooth", level: 0.03, decay: 0.3, cutoff: 1900, echo: true });
      for (let k = 0; k < 4; k++) { kick(t + k * b, 0.17); hat(t + (k + 0.5) * b, 0.022, k === 3); }
      snare(t + b, 0.06, 210); snare(t + 3 * b, 0.06, 210);
    },
  });

  function cowbell(n, t, level = 0.05, decay = 0.22) {       // two detuned squares through a band-pass: the 808 cowbell, tuned to a note
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = "bandpass"; f.frequency.value = Math.min(6000, mtof(n) * 2); f.Q.value = 2.5;
    [1, 1.48].forEach((r) => { const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = mtof(n) * r; o.connect(f); o.start(t); o.stop(t + decay + 0.05); });
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.003);
    g.gain.exponentialRampToValueAtTime(level * 0.35, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    f.connect(g); out(g, true);
  }
  function sub808(n, t, dur, { level = 0.11, slideTo = 0 } = {}) {   // a sine pushed into distortion, so its overtones still come through a phone speaker
    const o = ctx.createOscillator(), pre = ctx.createGain(), ws = crunch(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(mtof(n) * 1.6, t); o.frequency.exponentialRampToValueAtTime(mtof(n), t + 0.04);
    if (slideTo) { o.frequency.setValueAtTime(mtof(n), t + dur * 0.45); o.frequency.exponentialRampToValueAtTime(mtof(slideTo), t + dur * 0.95); }
    pre.gain.value = 0.7; f.type = "lowpass"; f.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.006);
    g.gain.setValueAtTime(level, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(pre).connect(ws).connect(f).connect(g); g.connect(dry); o.start(t); o.stop(t + dur + 0.05);
  }
  const clap = (t, level = 0.06) => { [0, 0.012, 0.026].forEach((d, k) => hit(t + d, { type: "bandpass", freq: 1500, q: 1.1, level: level * (k === 2 ? 1 : 0.6), decay: k === 2 ? 0.16 : 0.03 })); };
  // a rising noise sweep: the riser into a drop (its own two-second noise bed, so the loop never buzzes)
  let swBuf = null;
  function sweep(t, dur, level = 0.04, from = 300, to = 7500) {
    if (!swBuf || swBuf.sampleRate !== ctx.sampleRate) {
      swBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = swBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = swBuf; n.loop = true; f.type = "bandpass"; f.Q.value = 1.2;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + dur * 0.95); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
    n.connect(f).connect(g); out(g); n.start(t); n.stop(t + dur + 0.1);
  }
  // a growly detuned saw pair pushed into distortion: gives the bass body a phone speaker can actually play
  function reese(n, t, dur, level = 0.045) {
    const pre = ctx.createGain(), ws = crunch(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    pre.gain.value = 1.4; f.type = "lowpass"; f.frequency.value = 1000; f.Q.value = 0.8;
    [-11, 11].forEach((c) => { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(n); o.detune.value = c; o.connect(pre); o.start(t); o.stop(t + dur + 0.05); });
    pre.connect(ws).connect(f).connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.01);
    g.gain.setValueAtTime(level, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(dry);
  }

  // Gamer Dad: drift phonk in E, written from scratch for this game. Every sound is made here from oscillators and noise
  // (no samples, no vocal chops). It opens straight on the weight (bass, pad and the cowbell hook, never a thin tinkle), builds
  // for one bar, then runs a 16-bar loop: eight bars of drop, a four-bar breakdown ending in a snare roll and riser, and
  // a four-bar second drop with a counter-line and a crash. The intro plays once; after that the loop never goes quiet.
  chess("gamer", {
    name: "Gamer Dad", bpm: 132,
    roots: [40, 40, 41, 40, 40, 40, 43, 41],                 // E E F E | E E G F: the flat second gives it the dark drift feel
    riffs: [                                                 // cowbell melody, 16 steps a bar (0 = rest)
      [76, 0, 76, 79, 0, 76, 0, 77, 76, 0, 76, 79, 0, 81, 79, 77],
      [76, 0, 76, 79, 0, 76, 0, 77, 76, 0, 74, 76, 0, 0, 0, 0],
      [77, 0, 77, 81, 0, 77, 0, 79, 77, 0, 77, 81, 0, 84, 81, 79],
      [76, 0, 76, 79, 0, 76, 0, 77, 83, 81, 79, 77, 76, 0, 74, 0],
    ],
    play(i, t, b) {
      const s16 = b / 4, intro = i < 2, j = intro ? i : (i - 2) % 16;
      const root = this.roots[j % 8], riff = this.riffs[j % 4];
      const sect = intro ? "intro" : j < 8 ? "a" : j < 12 ? "break" : "b";
      const soft = sect === "intro" || sect === "break";
      const roll = (t0, n, span, from, to) => { for (let r = 0; r < n; r++) snare(t0 + r * span / n, from + (to - from) * r / (n - 1), 260 + r * 12); };
      // the hook
      riff.forEach((n, s) => { if (n) cowbell(n, t + s * s16, intro ? 0.05 : soft ? 0.04 : 0.058, s16 * 1.9); });
      if (sect === "b") riff.forEach((n, s) => { if (n && s % 4 === 2) blip(n + 12, t + s * s16, { type: "square", level: 0.014, dur: s16 }); });
      // hats
      for (let s = 0; s < 16; s++) {
        if (sect === "break") { if (s % 4 === 0) hat(t + s * s16, 0.014); continue; }
        if (s % 2 === 0) hat(t + s * s16, 0.02);
        else if (!intro && (s === 7 || s === 15 || j % 2)) hat(t + s * s16, 0.012);
      }
      if (sect !== "break" && (intro ? i === 1 : j % 4 === 3)) for (let r = 0; r < 6; r++) hat(t + 3.5 * b + r * (b / 12), 0.01 + r * 0.003);
      // intro: weight first, then a one-bar build
      if (intro) {
        if (i === 0) {
          sub808(root, t, 12 * s16, { level: 0.11 }); reese(root + 12, t, 12 * s16, 0.06);
          pad([root + 12, root + 15, root + 19], t, 8 * b, { type: "sawtooth", cutoff: 700, level: 0.03 });
        } else {
          sweep(t, 4 * b, 0.04); roll(t + 2 * b, 12, 2 * b, 0.018, 0.075); kick(t + 14 * s16, 0.17);
        }
        return;
      }
      // breakdown: no kick or claps, a held bass, a wide pad, and a snare roll plus riser in its last bar
      if (sect === "break") {
        if (j % 2 === 0) { sub808(root, t, 8 * s16, { level: 0.09 }); reese(root + 12, t, 8 * s16, 0.05); }
        if (j % 4 === 0) pad([root + 12, root + 15, root + 19, root + 24], t, 8 * b, { type: "sawtooth", cutoff: 600, level: 0.024 });
        if (j === 11) { sweep(t, 4 * b, 0.045); roll(t + 2 * b, 16, 2 * b, 0.02, 0.08); }
        return;
      }
      // the drops
      if (j === 0 || j === 12) hit(t, { type: "highpass", freq: 4500, level: 0.05, decay: 0.28 });          // crash
      [0, 6, 10].forEach((s) => kick(t + s * s16, 0.21));
      if (sect === "b" && j % 2) kick(t + 14 * s16, 0.15);
      clap(t + b); clap(t + 3 * b); snare(t + b, 0.035); snare(t + 3 * b, 0.035);
      const slide = j % 4 === 3 ? root + 12 : j % 2 ? root - 5 : 0;
      sub808(root, t, 5.5 * s16, { level: 0.09 }); sub808(root, t + 6 * s16, 3.5 * s16, { level: 0.09 }); sub808(root, t + 10 * s16, 5.5 * s16, { level: 0.09, slideTo: slide });
      reese(root + 12, t, 5.5 * s16, 0.075); reese(root + 12, t + 6 * s16, 3.5 * s16, 0.075); reese(slide ? slide + 12 : root + 12, t + 10 * s16, 5.5 * s16, 0.075);
      if (j % 4 === 0) pad([root + 12, root + 15, root + 19], t, 8 * b, { type: "sawtooth", cutoff: 520, level: 0.016 });
    },
  });

  // Gamer Dad, second track: the original drift-phonk loop (4-bar quiet intro, then the drop), kept as a variation. Chess
  // alternates it with the reworked track above from one game to the next. Same cowbell hook and 808, a different shape.
  chess("gamer-b", {
    name: "Gamer Dad", bpm: 132,
    roots: [40, 40, 41, 40, 40, 40, 43, 41],                 // E E F E | E E G F: the flat second gives it the dark drift feel
    riffs: [                                                 // cowbell melody, 16 steps a bar (0 = rest)
      [76, 0, 76, 79, 0, 76, 0, 77, 76, 0, 76, 79, 0, 81, 79, 77],
      [76, 0, 76, 79, 0, 76, 0, 77, 76, 0, 74, 76, 0, 0, 0, 0],
      [77, 0, 77, 81, 0, 77, 0, 79, 77, 0, 77, 81, 0, 84, 81, 79],
      [76, 0, 76, 79, 0, 76, 0, 77, 83, 81, 79, 77, 76, 0, 74, 0],
    ],
    play(i, t, b) {
      const s16 = b / 4, k = i % 16, intro = k < 4, root = this.roots[i % 8], riff = this.riffs[i % 4];
      riff.forEach((n, s) => { if (n) cowbell(n, t + s * s16, intro ? 0.032 : 0.042, s16 * 1.9); });
      for (let s = 0; s < 16; s++) {
        if (s % 2 === 0) hat(t + s * s16, 0.02);
        else if (!intro && (s === 7 || s === 15 || i % 2)) hat(t + s * s16, 0.012);
      }
      if (i % 4 === 3) for (let r = 0; r < 6; r++) hat(t + 3.5 * b + r * (b / 12), 0.01 + r * 0.003);      // hat roll into the next phrase
      if (intro) { if (k === 3) sweep(t, 4 * b, 0.04); return; }   // riser before the drop: a rising noise sweep (the first version slid a saw tone down, which sounded like a siren)
      [0, 6, 10].forEach((s) => kick(t + s * s16, 0.21));
      clap(t + b); clap(t + 3 * b);
      sub808(root, t, 5.5 * s16);
      sub808(root, t + 6 * s16, 3.5 * s16);
      sub808(root, t + 10 * s16, 5.5 * s16, { slideTo: i % 4 === 3 ? root + 12 : i % 2 ? root - 5 : 0 });
      if (k % 4 === 0) pad([root + 12, root + 15, root + 19], t, 8 * b, { type: "sawtooth", cutoff: 520, level: 0.016 });
    },
  });

  // Coach Dad: stadium march in C (C-F-G-C, then Am-F-G), brass stabs, snare cadence and a rally fanfare
  chess("coach", {
    name: "Coach Dad", bpm: 112,
    bars: [
      { root: 36, chord: [60, 64, 67, 72] },   // C
      { root: 41, chord: [60, 65, 69, 72] },   // F
      { root: 43, chord: [59, 62, 67, 71] },   // G
      { root: 36, chord: [60, 64, 67, 72] },   // C
      { root: 45, chord: [57, 60, 64, 69] },   // Am
      { root: 41, chord: [60, 65, 69, 72] },   // F
      { root: 43, chord: [59, 62, 67, 71] },   // G
      { root: 43, chord: [62, 65, 67, 71] },   // G7 (turnaround)
    ],
    fanfare: [72, 72, 76, 79],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 8];
      brass(chord, t, b * 0.7); brass(chord, t + 1.5 * b, b * 0.35); brass(chord, t + 2 * b, b * 0.7, 0.045); brass(chord, t + 3.5 * b, b * 0.35, 0.045);
      bass(root, t, b * 0.8, { type: "sawtooth", level: 0.13, cutoff: 360 }); bass(root + 7, t + 2 * b, b * 0.8, { type: "sawtooth", level: 0.11, cutoff: 360 });
      kick(t, 0.2); kick(t + 2 * b, 0.2);
      [1, 3].forEach((k) => snare(t + k * b, 0.07, 200));
      [0.5, 1.5, 2.5, 3.5].forEach((p) => snare(t + p * b, 0.025, 260));
      if (i % 8 === 7) [0, 0.25, 0.5, 0.75].forEach((p, k) => snare(t + (3 + p) * b, 0.03 + k * 0.012, 260));      // roll into the loop
      if (i % 8 === 3) this.fanfare.forEach((n, k) => brass([n], t + k * b, b * 0.8, 0.05));
    },
  });

  // Bookworm Dad: quiet library harpsichord in D minor, broken-chord arpeggios over a soft cello and the odd page turn
  chess("bookworm", {
    name: "Bookworm Dad", bpm: 76,
    bars: [
      { root: 38, arp: [62, 65, 69, 74] },   // Dm
      { root: 43, arp: [62, 67, 70, 74] },   // Gm
      { root: 45, arp: [61, 64, 69, 73] },   // A
      { root: 38, arp: [62, 65, 69, 74] },   // Dm
      { root: 46, arp: [62, 65, 70, 74] },   // Bb
      { root: 41, arp: [60, 65, 69, 72] },   // F
      { root: 45, arp: [61, 64, 69, 73] },   // A
      { root: 38, arp: [62, 65, 69, 74] },   // Dm
    ],
    shapes: [[0, 1, 2, 3, 2, 1, 2, 1], [0, 2, 1, 3, 2, 3, 1, 2], [3, 2, 1, 0, 1, 2, 3, 2]],
    play(i, t, b) {
      const { root, arp } = this.bars[i % 8], shape = this.shapes[Math.floor(i / 8) % 3];
      bass(root, t, b * 3.6, { type: "sine", level: 0.09, cutoff: 500 });
      pad(arp.slice(0, 3).map((n) => n - 12), t, 4 * b, { type: "triangle", cutoff: 800, level: 0.022 });
      shape.forEach((s, k) => pluck(arp[s], t + k * b / 2, { type: "triangle", level: 0.07, decay: 1.1, cutoff: 3200, echo: k % 4 === 0 }));
      if (i % 8 === 0) bell(arp[3] + 12, t, 0.025);
      if (rand() < 0.22) brush(t + 3.5 * b, 0.03);                 // a page turns
    },
  });

  // Lab Dad: bubbling sci-fi in C major pentatonic over a bouncy two-chord vamp, with the odd theremin swoop
  chess("labdad", {
    name: "Lab Dad", bpm: 104,
    bars: [
      { root: 36, chord: [60, 64, 67, 71] },   // Cmaj7
      { root: 38, chord: [62, 66, 69, 73] },   // Dmaj7
    ],
    notes: [72, 74, 76, 79, 81, 84, 86, 88],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 2];
      pad(chord, t, 4 * b, { type: "triangle", cutoff: 1500, level: 0.026 });
      [0, 1.5, 2, 3.5].forEach((p) => bass(root + (p === 2 ? 12 : 0), t + p * b, b * 0.4, { type: "triangle", level: 0.11, cutoff: 420 }));
      for (let s = 0; s < 16; s++) if (rand() < 0.42) pluck(pickOne(this.notes) + (i % 2 ? 2 : 0), t + s * b / 4, { type: "sine", level: 0.045, decay: 0.45, cutoff: 4000, echo: true });
      softKick(t, 0.1); softKick(t + 2.5 * b, 0.07);
      [1, 3].forEach((k) => hit(t + k * b, { type: "bandpass", freq: 2600, q: 2, level: 0.03, decay: 0.05 }));      // beaker clink
      if (i % 4 === 3) theremin([79, 84, 81, 88], t + b, b * 0.9, 0.035);
    },
  });

  // Professor Dad: stately organ and tournament-hall harpsichord in E minor, slow and grand
  chess("professor", {
    name: "Professor Dad", bpm: 62,
    bars: [
      { root: 40, chord: [59, 64, 67, 71] },   // Em
      { root: 45, chord: [60, 64, 69, 72] },   // Am
      { root: 47, chord: [59, 63, 66, 71] },   // B
      { root: 40, chord: [59, 64, 67, 71] },   // Em
      { root: 36, chord: [60, 64, 67, 72] },   // C
      { root: 45, chord: [60, 64, 69, 72] },   // Am
      { root: 47, chord: [59, 63, 66, 71] },   // B
      { root: 40, chord: [59, 64, 67, 71] },   // Em
    ],
    lines: [[83, 84, 83, 81], [81, 83, 84, 81], [87, 83, 81, 83], [79, 81, 83, 79], [84, 83, 81, 79], [81, 84, 83, 81], [87, 86, 83, 78], [76, 79, 83, 79]],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 8];
      harmonium([root + 12, root + 19], t, 4 * b, 0.02);
      pad(chord, t, 4 * b, { type: "triangle", cutoff: 1100, level: 0.03 });
      bass(root, t, b * 3.6, { type: "sine", level: 0.1, cutoff: 400 });
      this.lines[i % 8].forEach((n, k) => pluck(n, t + k * b, { type: "triangle", level: 0.06, decay: 1.8, cutoff: 3500, echo: true }));
      if (i % 2 === 0) drum(t, 70, 0.16, 0.5, 0.5);                // timpani
      if (i % 8 === 0) gong(40, t, 0.035);
    },
  });

  // Robo-Grandpa: "In the Hall of the Mountain King" (Edvard Grieg, 1875; the composition is in the
  // public domain). This is RoboDad's own 8-bit arrangement, played live by the oscillators here, so no
  // one's recording is used. Like the original it starts as a quiet tiptoe and gets louder, fuller and
  // faster each time round, ends on crashing chords, then Grandpa nods off and it starts again.
  function chip(n, t, dur, { type = "square", level = 0.03, echo = false } = {}) {   // a held chip-tune note with a short tail
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = mtof(n);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.005);
    g.gain.exponentialRampToValueAtTime(level * 0.55, t + Math.max(0.03, dur * 0.7)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); out(g, echo); o.start(t); o.stop(t + dur + 0.03);
  }
  const MK = (() => {
    // the tune in eighth notes, B minor, one array per bar; 0 holds the note before it
    const A1 = [47, 49, 50, 52, 54, 50, 54, 0], A2 = [53, 49, 53, 0, 52, 48, 52, 0], A3 = [47, 49, 50, 52, 54, 50, 54, 59];
    const A4 = [57, 54, 50, 54, 57, 0, 0, 0], A4end = [57, 54, 50, 54, 59, 0, 0, 0];
    const B1 = [54, 56, 58, 59, 61, 58, 61, 0], B2 = [62, 58, 62, 0, 61, 58, 61, 0], B4 = [62, 58, 62, 0, 61, 0, 0, 0];
    const Bm = { roots: [47, 42], chord: [59, 62, 66] }, D = { roots: [50, 45], chord: [57, 62, 66] }, DBm = { roots: [50, 47], chord: [59, 62, 66] }, Fs = { roots: [42, 49], chord: [58, 61, 66] };
    const a = [[A1, Bm], [A2, Bm], [A3, Bm], [A4, D]], aEnd = [[A1, Bm], [A2, Bm], [A3, Bm], [A4end, DBm]], bb = [[B1, Fs], [B2, Fs], [B1, Fs], [B4, Fs]];
    return [...a, ...a, ...bb, ...bb, ...aEnd, ...aEnd];     // 24 bars
  })();
  chess("grandpa", {
    name: "Robo-Grandpa", bpm: 96,
    speeds: [96, 108, 124, 142, 160, 176],                    // one step per time round, sliding smoothly between them
    tempo(i) {
      const k = i % 122; if (k >= 120) return 176;
      const c = Math.floor(k / 24), f = (k % 24) / 24;
      return this.speeds[c] + (this.speeds[c + 1] - this.speeds[c]) * f;
    },
    play(i, t, b) {
      const k = i % 122, e = b / 2;
      if (k === 120) {                                         // the ending: three crashing chords and a drum roll
        [0, 1, 2].forEach((q) => { [47, 59, 62, 66, 71].forEach((n) => chip(n, t + q * b, b * 0.5, { level: 0.03 })); kick(t + q * b, 0.22); hit(t + q * b, { freq: 5000, level: 0.05, decay: 0.25 }); });
        for (let r = 0; r < 8; r++) snare(t + 3 * b + r * (b / 8), 0.03 + r * 0.006, 200);
        return;
      }
      if (k === 121) {                                         // last chord, then Grandpa powers down for a nap
        [35, 47, 59, 62, 66, 71].forEach((n) => chip(n, t, b * 1.6, { level: 0.034 })); kick(t, 0.24); hit(t, { freq: 4000, level: 0.06, decay: 0.28 });
        blip(71, t + 2 * b, { type: "sawtooth", level: 0.028, dur: 1.6 * b, to: 35, echo: false });
        return;
      }
      const c = Math.floor(k / 24), [tune, harm] = MK[k % 24];
      // melody: tiptoe on a soft triangle first, then square leads stacking up an octave at a time
      for (let s = 0; s < 8; s++) {
        const n = tune[s]; if (!n) continue;
        let len = 1; while (s + len < 8 && tune[s + len] === 0) len++;
        const dur = len > 1 ? e * len * 0.85 : e * 0.8, at = t + s * e;
        if (c === 0) chip(n + 12, at, dur, { type: "triangle", level: 0.105 });
        else {
          chip(n + 12, at, dur, { level: c === 1 ? 0.058 : 0.036 });
          if (c >= 2) chip(n + 24, at, dur, { level: 0.027, echo: c >= 3 && s % 4 === 0 });
          if (c >= 4) chip(n + 36, at, dur * 0.8, { type: "triangle", level: 0.022 });
        }
      }
      // plucked bass on the beat, chord stabs off it
      [0, 2].forEach((q, j) => bass(harm.roots[j], t + q * b, b * 0.45, { type: c >= 3 ? "square" : "triangle", level: c === 0 ? 0.085 : 0.11, cutoff: c >= 3 ? 520 : 420 }));
      if (c >= 1) [1, 3].forEach((q) => harm.chord.forEach((n) => chip(n, t + q * b, b * 0.3, { type: "triangle", level: c >= 3 ? 0.034 : 0.03 })));
      // drums come in on the third time round and fill out after that
      if (c >= 2) { kick(t, 0.17); kick(t + 2 * b, 0.15); snare(t + b, 0.05, 190); snare(t + 3 * b, 0.05, 190); }
      if (c >= 3) for (let s = 0; s < 8; s++) hat(t + s * e, s % 2 ? 0.012 : 0.02);
      if (c >= 4) { for (let s = 0; s < 8; s++) hat(t + s * e + e / 2, 0.01); [1, 3].forEach((q) => hit(t + q * b, { freq: 5000, level: 0.03, decay: 0.2 })); }   // the offbeat crashes
      if (k % 24 === 23) for (let r = 0; r < 4; r++) snare(t + 3 * b + r * (b / 4), 0.02 + r * 0.008 + c * 0.004, 220);   // a little roll into the next time round
      // he is still a robot: the odd glitchy bleep on the long notes
      if (k % 4 === 3 && rand() < 0.6) blip(pickOne([83, 86, 90, 95]), t + (2.5 + Math.floor(rand() * 3) * 0.5) * b, { level: 0.022, dur: 0.06, to: rand() < 0.4 ? 102 : 0 });
    },
  });

  // ---------- Tile Talk stations ----------
  // One loop per dad for Tile Talk, played by key: RoboRadio.play("tiles-skater"). Like the chess loops they
  // are hidden from the radio picker and are not used anywhere else, so each game has music of its own.
  // Everything is made live from oscillators and noise. Two are RoboDad's own renditions of public-domain
  // compositions (Bach's Prelude in C, 1722, and Joplin's "The Entertainer", 1902); the rest are original.
  const tiles = (key, def) => { STATIONS["tiles-" + key] = Object.assign({ hidden: true }, def); };

  function rhodes(n, t, dur, vel = 1) {                      // electric piano through a low-pass, drifting slightly off pitch like a worn tape
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    const hz = mtof(n), wob = Math.sin(t * 2 * Math.PI * 0.45) * 9;
    c.frequency.value = hz; m.frequency.value = hz; m.detune.value = wob;
    c.detune.setValueAtTime(wob, t); c.detune.linearRampToValueAtTime(-wob, t + dur + 0.6);
    mg.gain.setValueAtTime(hz * 0.9, t); mg.gain.exponentialRampToValueAtTime(hz * 0.04, t + 0.9);
    m.connect(mg).connect(c.frequency);
    f.type = "lowpass"; f.frequency.value = 1700;
    env(g, t, 0.02, 0.1 * vel, 1.2, 0.025 * vel, 0.5, t + dur);
    c.connect(f).connect(g); out(g);
    c.start(t); m.start(t); c.stop(t + dur + 0.6); m.stop(t + dur + 0.6);
  }
  function crackle(t, dur, amount = 10, level = 0.012) {     // record-surface pops
    for (let k = 0; k < amount; k++) hit(t + rand() * dur, { type: "highpass", freq: 2500 + rand() * 4500, level: level * (0.4 + rand()), decay: 0.012 });
  }
  function harpsi(n, t, level = 0.05, decay = 0.9) {         // harpsichord: 8' and 4' strings, a hollow lute-stop reed, a jack click and a faint soundboard ring
    pluck(n, t, { type: "sawtooth", level, decay, cutoff: 5000 });
    pluck(n + 12, t, { type: "sawtooth", level: level * 0.42, decay: decay * 0.55, cutoff: 6500 });
    pluck(n, t, { type: "square", level: level * 0.16, decay: decay * 0.35, cutoff: 1500 });
    pluck(n, t, { type: "sine", level: level * 0.12, decay: decay * 2.2, cutoff: 3000 });
    hit(t, { type: "bandpass", freq: 3200, q: 1.4, level: level * 0.22, decay: 0.012 });
  }
  let gram = null;
  function gramBus() {                                       // an old gramophone horn: no deep bass, no sparkle
    if (!gram || gram.context !== ctx) {
      const hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      hp.type = "highpass"; hp.frequency.value = 380; lp.type = "lowpass"; lp.frequency.value = 2600; g.gain.value = 1.2;
      hp.connect(lp).connect(g); g.connect(dry); g.connect(wet);
      gram = hp;
    }
    return gram;
  }
  function tack(n, t, dur, level = 0.06) {                   // a slightly out-of-tune upright piano, heard through the horn
    const wow = Math.sin(t * 2 * Math.PI * 0.6) * 7, g = ctx.createGain();
    [[-9, "triangle", 1], [8, "square", 0.25]].forEach(([cents, type, amt]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; o.frequency.value = mtof(n); o.detune.value = cents + wow; og.gain.value = amt;
      o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.25);
    });
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.006);
    g.gain.exponentialRampToValueAtTime(level * 0.3, t + Math.min(dur, 0.25)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
    g.connect(gramBus());
  }

  // Modern Dad: lo-fi. Worn electric piano, lazy swung drums and record crackle (Fmaj7-Em7-Dm7-Cmaj7)
  tiles("modern", {
    name: "Sunday Crossword", bpm: 74,
    bars: [
      { root: 41, chord: [60, 64, 65, 69] },   // Fmaj7
      { root: 40, chord: [59, 62, 64, 67] },   // Em7
      { root: 38, chord: [57, 60, 62, 65] },   // Dm7
      { root: 36, chord: [55, 59, 60, 64] },   // Cmaj7
    ],
    licks: [[76, 0, 79, 76, 0, 72, 0, 0], [74, 0, 0, 76, 72, 0, 69, 0], [72, 0, 77, 0, 76, 0, 72, 0], [0, 71, 72, 0, 76, 0, 0, 0]],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 4], lazy = b * 0.04, swing = b * 0.12;
      chord.forEach((n, k) => rhodes(n, t + k * 0.025, 2.2 * b, 0.7));
      chord.slice(1).forEach((n, k) => rhodes(n, t + 2.5 * b + lazy + k * 0.02, 1.2 * b, 0.4));
      bass(root + 12, t, b * 1.6, { type: "triangle", level: 0.11, cutoff: 400 }); bass(root + 12, t + 2.5 * b, b * 0.9, { type: "triangle", level: 0.07, cutoff: 400 });
      if (i % 8 >= 2) this.licks[(i + Math.floor(i / 8)) % 4].forEach((n, s) => { if (n) rhodes(n, t + s * b / 2 + (s % 2 ? swing : 0), b * 0.9, 0.5); });
      softKick(t, 0.15); softKick(t + 2.5 * b, 0.11); if (i % 2) softKick(t + 3.5 * b + swing, 0.07);
      [1, 3].forEach((q) => hit(t + q * b + lazy, { type: "bandpass", freq: 1700, q: 1.4, level: 0.045, decay: 0.09 }));   // rim click, a touch late
      for (let s = 0; s < 8; s++) hat(t + s * b / 2 + (s % 2 ? swing : 0), s % 2 ? 0.01 : 0.016);
      crackle(t, 4 * b);
    },
  });

  // Skater Dad: liquid drum & bass. A two-step break, a warm pad and an echoing lead (Am7-Fmaj7-C-G, two bars each)
  tiles("skater", {
    name: "Kickflip Breaks", bpm: 168,
    bars: [
      { root: 45, chord: [57, 60, 64, 67] },   // Am7
      { root: 41, chord: [57, 60, 64, 65] },   // Fmaj7
      { root: 48, chord: [55, 60, 64, 67] },   // C
      { root: 43, chord: [55, 59, 62, 67] },   // G
    ],
    lead: [[76, 0, 0, 79, 0, 76, 0, 0], [72, 0, 0, 76, 0, 72, 0, 69], [79, 0, 0, 76, 0, 72, 0, 0], [74, 0, 0, 79, 0, 74, 0, 71]],
    play(i, t, b) {
      const c = Math.floor(i / 2) % 4, { root, chord } = this.bars[c], first = i % 2 === 0, k = i % 32, full = k >= 4;
      if (first) pad(chord, t, 8 * b, { type: "sawtooth", cutoff: 1200, level: 0.027 });
      if (first) this.lead[c].forEach((n, s) => { if (n) pluck(n, t + s * b / 2, { type: "triangle", level: 0.07, decay: 0.8, cutoff: 3000, echo: true }); });
      else if (k >= 16) this.lead[c].forEach((n, s) => { if (n && s % 3 === 0) pluck(n + 12, t + s * b / 2, { type: "sine", level: 0.03, decay: 0.6, cutoff: 4000, echo: true }); });
      for (let s = 0; s < 8; s++) hat(t + s * b / 2, s % 2 ? 0.02 : 0.012);
      if (!full) return;
      bass(root, t, b * 1.4, { type: "sawtooth", level: 0.085, cutoff: 300 }); bass(root, t + 2.5 * b, b * 1.2, { type: "sawtooth", level: 0.075, cutoff: 300 });
      bass(root + 12, t, b * 1.4, { type: "sine", level: 0.06, cutoff: 600 });
      kick(t, 0.19); kick(t + 2.5 * b, 0.17);
      snare(t + b, 0.065, 220); snare(t + 3 * b, 0.065, 220);
      snare(t + 1.75 * b, 0.018, 260); if (!first) snare(t + 3.75 * b, 0.022, 260);                    // ghost notes
      if (k === 31) [0, 0.25, 0.5, 0.75].forEach((p, j) => snare(t + (3 + p) * b, 0.03 + j * 0.01, 240));   // fill before it drops back to the intro
    },
  });

  // Arcade Dad: bright 80s power-pop synth in D (D-Bm-G-A), gated snare, tom fills and a singing lead
  tiles("eighties", {
    name: "Neon Thesaurus", bpm: 104,
    bars: [
      { root: 50, chord: [62, 66, 69] },   // D
      { root: 47, chord: [62, 66, 71] },   // Bm
      { root: 43, chord: [62, 67, 71] },   // G
      { root: 45, chord: [61, 64, 69] },   // A
    ],
    lead: [[78, 0, 81, 0, 86, 0, 85, 81], [78, 0, 0, 74, 78, 0, 0, 0], [79, 0, 83, 0, 86, 0, 88, 86], [85, 0, 0, 81, 76, 0, 81, 0]],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 4], k = i % 16, chorus = k >= 8;
      pad(chord, t, 4 * b, { type: "sawtooth", cutoff: 1300, level: 0.029 });
      for (let s = 0; s < 8; s++) bass(root, t + s * b / 2, b * 0.4, { type: "sawtooth", level: s % 2 ? 0.065 : 0.09, cutoff: 600 });
      if (k >= 4) this.lead[i % 4].forEach((n, s) => { if (n) pluck(n - (chorus ? 0 : 12), t + s * b / 2, { type: "sawtooth", level: 0.046, decay: 0.7, cutoff: 2600, echo: true }); });
      kick(t, 0.18); kick(t + 2 * b, 0.18); if (chorus) kick(t + 3.5 * b, 0.1);
      [1, 3].forEach((q) => { snare(t + q * b, 0.065, 200); hit(t + q * b, { type: "bandpass", freq: 1200, q: 0.5, level: 0.03, decay: 0.26 }); });   // the big gated snare
      for (let s = 0; s < 8; s++) hat(t + s * b / 2, s % 2 ? 0.02 : 0.012, chorus && s === 7);
      if (i % 8 === 7) [0, 1, 2, 3].forEach((q) => drum(t + (3 + q / 4) * b, 190 - q * 30, 0.1, 0.18));    // tom fill
    },
  });

  // Gamer Dad: a half-time trap beat in F# minor: glassy bells, rolling hats and a sliding 808. Nothing sampled
  tiles("gamer", {
    name: "Lag Switch", bpm: 140,
    bars: [
      { root: 42, chord: [54, 57, 61] },   // F#m
      { root: 38, chord: [54, 57, 62] },   // D
      { root: 45, chord: [52, 57, 61] },   // A
      { root: 40, chord: [52, 56, 59] },   // E
    ],
    bells: [
      [85, 0, 0, 81, 0, 0, 78, 0, 0, 0, 81, 0, 80, 0, 78, 0],
      [86, 0, 0, 81, 0, 0, 78, 0, 0, 0, 74, 0, 0, 0, 0, 0],
      [85, 0, 0, 81, 0, 0, 76, 0, 0, 0, 81, 0, 85, 0, 88, 0],
      [83, 0, 0, 80, 0, 0, 76, 0, 0, 0, 80, 0, 0, 0, 0, 0],
    ],
    play(i, t, b) {
      const s16 = b / 4, k = i % 16, { root, chord } = this.bars[i % 4], full = k >= 4;
      pad(chord, t, 4 * b, { type: "triangle", cutoff: 900, level: 0.03 });
      this.bells[i % 4].forEach((n, s) => { if (n) pluck(n, t + s * s16, { type: "sine", level: 0.05, decay: 0.9, cutoff: 5000, echo: true }); });
      for (let s = 0; s < 8; s++) hat(t + s * b / 2, s % 2 ? 0.012 : 0.018);
      if (i % 2) for (let r = 0; r < 6; r++) hat(t + 2.5 * b + r * (b / 12), 0.008 + r * 0.002);         // trap roll
      if (!full) return;
      kick(t, 0.2); kick(t + 2.75 * b, 0.14); if (i % 2) kick(t + 1.5 * b, 0.12);
      clap(t + 2 * b, 0.065);                                                                             // half-time: the clap lands on three
      sub808(root, t, 2.6 * b, { level: 0.1 }); sub808(root, t + 2.75 * b, 1.2 * b, { level: 0.09, slideTo: i % 4 === 3 ? root + 7 : 0 });
    },
  });

  // Coach Dad: a halftime-show drumline in B flat: snare cadences, tuned bass drums, a tuba line, brass hits and a whistle
  tiles("coach", {
    name: "Halftime Drumline", bpm: 100,
    cadence: [                                   // 16 steps a bar: 2 = accent, 1 = tap
      [2, 0, 1, 1, 2, 0, 1, 1, 2, 1, 1, 2, 0, 1, 2, 0],
      [2, 1, 1, 2, 1, 1, 2, 0, 1, 1, 2, 0, 2, 0, 2, 0],
      [2, 0, 0, 1, 2, 0, 0, 1, 2, 1, 2, 1, 2, 1, 1, 1],
      [2, 1, 1, 1, 2, 1, 1, 1, 2, 2, 0, 2, 2, 0, 2, 0],
    ],
    tuba: [[46, 0, 0, 46, 0, 0, 53, 0, 46, 0, 0, 46, 0, 53, 51, 0], [51, 0, 0, 51, 0, 0, 58, 0, 53, 0, 0, 53, 0, 48, 50, 0]],
    play(i, t, b) {
      const s16 = b / 4, k = i % 16;
      this.cadence[i % 4].forEach((v, s) => { if (v) snare(t + s * s16, v === 2 ? 0.07 : 0.022, v === 2 ? 210 : 250); });
      [0, 1.5, 2, 3].forEach((q, j) => drum(t + q * b, [62, 62, 78, 94][(j + i) % 4], 0.2, 0.3, 0.7));   // tuned bass drums
      if (k >= 4) this.tuba[i % 2].forEach((n, s) => { if (n) bass(n, t + s * s16, s16 * 1.6, { type: "sawtooth", level: 0.1, cutoff: 380 }); });
      if (k >= 8 && i % 2 === 0) { brass([65, 70, 74], t + 2 * b, b * 0.4); brass([65, 70, 74], t + 2.75 * b, b * 0.25); brass([67, 70, 75], t + 3.5 * b, b * 0.45, 0.05); }
      if (k >= 8 && i % 2 === 1) brass([60, 65, 69, 72], t + 3 * b, b * 0.9, 0.05);
      if (i % 4 === 0) hit(t, { freq: 5000, level: 0.05, decay: 0.28 });                                  // cymbal
      if (i % 8 === 7) blip(96, t + 3 * b, { type: "sine", level: 0.04, dur: 0.5 * b, to: 98, echo: false });   // the coach's whistle
    },
  });

  // Lab Dad: a patient little computer working something out. Sine arpeggios that shift each bar, bubbles and a theremin
  tiles("labdad", {
    name: "Periodic Table", bpm: 96,
    bars: [
      { root: 53, arp: [65, 69, 72, 76] },   // F (add the major 7th)
      { root: 53, arp: [65, 69, 72, 79] },   // F
      { root: 55, arp: [67, 71, 74, 79] },   // G
      { root: 50, arp: [62, 65, 69, 72] },   // Dm
    ],
    order: [0, 2, 1, 3, 2, 0, 3, 1, 0, 3, 2, 1, 3, 2, 1, 0],
    play(i, t, b) {
      const s16 = b / 4, { root, arp } = this.bars[i % 4], k = i % 16;
      pad(arp.slice(0, 3), t, 4 * b, { type: "triangle", cutoff: 1400, level: 0.026 });
      for (let s = 0; s < 16; s++) if ((s * 7 + i * 3) % 5 !== 0) pluck(arp[this.order[s]] + (s % 5 === 4 ? 12 : 0), t + s * s16, { type: "sine", level: 0.05, decay: 0.4, cutoff: 4000, echo: s % 4 === 0 });
      [0, 1.5, 2.5].forEach((q) => bass(root, t + q * b, b * 0.45, { type: "triangle", level: 0.1, cutoff: 500 }));
      if (k >= 4) { softKick(t, 0.11); softKick(t + 2 * b, 0.09); [1, 3].forEach((q) => hit(t + q * b, { type: "bandpass", freq: 2600, q: 2, level: 0.028, decay: 0.05 })); }
      for (let n = 0; n < 2; n++) if (rand() < 0.5) blip(72 + Math.floor(rand() * 12), t + Math.floor(rand() * 16) * s16, { type: "sine", level: 0.02, dur: 0.12, to: 96 });   // bubbles
      if (k === 14) theremin([84, 88, 83, 86], t, b, 0.03);
    },
  });

  // Prelude in C (Bach, BWV 846, bars 1 to 19, public domain), played as a harpsichordist would: a fuller instrument,
  // a held pedal bass underneath, the top note leaning out of each arpeggio, a swell into the dark chords in the middle,
  // a slowing last two bars, and a small change of colour on each pass so a long game never hears the same minute twice.
  const PRELUDE_ARC = [0.9, 0.92, 0.95, 1, 1, 1.02, 1.05, 1.05, 1, 1.08, 1.1, 1.14, 1.16, 1.18, 1.1, 1, 0.98, 1.2, 0.86];
  tiles("professor", {
    name: "Prelude in C", bpm: 66,
    chords: [
      [60, 64, 67, 72, 76], [60, 62, 69, 74, 77], [59, 62, 67, 74, 77], [60, 64, 67, 72, 76], [60, 64, 69, 76, 81],
      [60, 62, 66, 69, 74], [59, 62, 67, 74, 79], [59, 60, 64, 67, 72], [57, 60, 64, 67, 72], [50, 57, 62, 66, 72],
      [55, 59, 62, 67, 71], [55, 58, 64, 67, 73], [53, 57, 62, 69, 74], [53, 56, 62, 65, 71], [52, 55, 60, 67, 72],
      [52, 53, 57, 60, 65], [50, 53, 57, 60, 65], [43, 50, 55, 59, 65], [48, 52, 55, 60, 64],
    ],
    tempo(i) { const k = i % 19; return k === 17 ? 60 : k === 18 ? 50 : 66; },      // breathe out over the last two bars
    play(i, t, b) {
      const k = i % 19, pass = Math.floor(i / 19) % 3, c = this.chords[k], s16 = b / 4, m = PRELUDE_ARC[k];
      // pedal bass: one long bowed-sounding note an octave under the bar's lowest note
      bass(c[0] - 12, t, 4 * b, { type: "sawtooth", level: 0.05 * m, cutoff: 650 });
      if (pass === 1) pad([c[2], c[3], c[4]], t, 4 * b, { type: "triangle", cutoff: 1300, level: 0.011 });
      for (let h = 0; h < 2; h++) [0, 1, 2, 3, 4, 2, 3, 4].forEach((idx, s) => {
        const at = t + (h * 8 + s) * s16 + (rand() - 0.5) * 0.012;                      // a human hand, never quite on the grid
        const top = idx === 4, lvl = (top ? 0.15 : idx === 0 ? 0.13 : 0.1) * m;
        harpsi(c[idx], at, lvl, idx === 0 ? 2.4 : idx === 1 ? 1.8 : 1.0);
        if (pass === 2 && top && h === 1) pluck(c[idx] + 12, at, { type: "sine", level: 0.03 * m, decay: 1.6, cutoff: 4000 });
      });
    },
  });

  // Robo-Grandpa: Scott Joplin, "The Entertainer" (1902, public domain), the first strain, on a tinny upright piano
  // heard through an old gramophone, crackle and all. The beat here is an eighth note, so each bar below is two of Joplin's.
  const RAG = (() => {
    const D4 = 62, Ds4 = 63, E4 = 64, Fs4 = 66, G4 = 67, A4 = 69, B4 = 71, C5 = 72, D5 = 74, Ds5 = 75, E5 = 76;
    const open = [[E4, 1], [C5, 2], [E4, 1], [C5, 2], [E4, 1], [C5, 5]];                       // runs 12 sixteenths, into the next bar
    const answer = [[E5, 1], [C5, 1], [D5, 1], [E5, 2], [B4, 1], [D5, 2]], turn = [[E5, 1], [C5, 1], [D5, 1], [E5, 2], [C5, 1], [D5, 1], [C5, 1]];
    const home = [[C5, 6], [D4, 1], [Ds4, 1]];
    const tune = [
      ...open, [0, 1], [C5, 1], [D5, 1], [Ds5, 1], ...answer, ...home,
      ...open, [0, 2], [A4, 1], [G4, 1], [Fs4, 1], [A4, 1], [C5, 1], [E5, 2], [D5, 1], [C5, 1], [A4, 1], [D5, 6], [D4, 1], [Ds4, 1],
      ...open, [0, 1], [C5, 1], [D5, 1], [Ds5, 1], ...answer, [C5, 4], [0, 2], [C5, 1], [D5, 1],
      ...turn, ...turn, ...answer, ...home,
    ];
    const notes = []; let at = 0; tune.forEach(([n, len]) => { if (n) notes.push([at, n, len]); at += len; });      // 128 sixteenths in all
    const C = [55, 60, 64], C7 = [58, 60, 64], G7 = [53, 55, 59], D7 = [54, 57, 60], G = [55, 59, 62], F = [57, 60, 65], Fm = [56, 60, 65];
    const left = [                                                                              // per bar: bass note then chord, twice
      [48, C, 43, C], [48, C, 43, C], [43, C, 43, G7], [48, C, 43, G7],
      [48, C, 43, C], [48, C, 43, C], [50, D7, 45, D7], [43, G, 43, G7],
      [48, C, 43, C], [48, C, 43, C], [43, C, 43, G7], [48, C, 48, C],
      [48, C, 46, C7], [45, F, 44, Fm], [43, C, 43, G7], [48, C, 43, G7],
    ];
    return { notes, left };
  })();
  tiles("grandpa", {
    name: "The Entertainer", bpm: 140,
    play(i, t, b) {
      const s = b / 2, from = (i % 8) * 16;
      RAG.notes.forEach(([at, n, len]) => { if (at >= from && at < from + 16) { tack(n, t + (at - from) * s, len * s * 0.95, 0.075); tack(n + 12, t + (at - from) * s, len * s * 0.8, 0.028); } });
      for (let half = 0; half < 2; half++) {
        const [b1, c1, b2, c2] = RAG.left[(i % 8) * 2 + half], o = t + half * 8 * s;
        [[b1, c1, 0], [b2, c2, 4]].forEach(([bassNote, chord, off]) => {
          tack(bassNote, o + off * s, b * 0.9, 0.07); tack(bassNote + 12, o + off * s, b * 0.6, 0.03);
          chord.forEach((n) => tack(n, o + (off + 2) * s, b * 0.5, 0.032));
        });
      }
      crackle(t, 4 * b, 14, 0.014);
      hit(t + rand() * 2 * b, { type: "bandpass", freq: 3000, q: 0.4, level: 0.004, decay: 0.28 });      // a breath of surface hiss
    },
  });

  // Final Chapter: an original, tense-but-not-scary boss theme for Bookworm Dad in D minor.
  // Harpsichord-ish echoing arpeggios over a pulsing bass, like turning pages fast.
  STATIONS.boss = {
    hidden: true,                                // the boss fight's music, not a radio station
    name: "Final Chapter", bpm: 112,
    bars: [
      { root: 38, chord: [62, 65, 69] },   // Dm
      { root: 34, chord: [58, 62, 65] },   // Bb
      { root: 36, chord: [60, 64, 67] },   // C
      { root: 33, chord: [57, 61, 64] },   // A (harmonic minor lift)
    ],
    play(i, t, b) {
      const { root, chord } = this.bars[i % 4];
      pad(chord.map((n) => n - 12), t, 4 * b, { type: "triangle", cutoff: 900, level: 0.04 });
      for (let s = 0; s < 8; s++) bass(root + (s % 2 ? 12 : 0), t + s * b / 2, b * 0.35, { type: "sawtooth", level: 0.07, cutoff: 420 });
      const arp = [chord[0], chord[1], chord[2], chord[1] + 12, chord[2] + 12, chord[1] + 12, chord[2], chord[1]];
      for (let s = 0; s < 16; s++) pluck(arp[s % 8] + 12, t + s * b / 4, { type: "square", level: 0.022, decay: 0.28, cutoff: 1800, echo: s % 4 === 0 });
      kick(t, 0.16); kick(t + 2 * b, 0.14); kick(t + 2.75 * b, 0.08);
      snare(t + b, 0.05); snare(t + 3 * b, 0.05);
      for (let k = 0; k < 8; k++) hit(t + k * b / 2, { type: "highpass", freq: 8000, level: k % 2 ? 0.006 : 0.01, decay: 0.04 });
    },
  };

  function tick() {
    const st = STATIONS[current]; if (!st) return;
    if (ctx.state !== "running") { rescue("stall"); return; }
    // fell behind (the page froze for longer than the lookahead): skip ahead rather than
    // firing a pile of late notes at once
    if (nextBarTime < ctx.currentTime) { report("lag"); nextBarTime = ctx.currentTime + 0.05; }
    while (nextBarTime < ctx.currentTime + LOOKAHEAD) {
      const beat = 60 / ((st.tempo ? st.tempo(bar) : st.bpm) * tempoMul);   // a station can set its own speed bar by bar
      st.play(bar, nextBarTime, beat);
      nextBarTime += 4 * beat; bar++;
    }
  }

  let sleepT = 0, sleepFade = 0, sleepEnd = 0;
  // lock-screen and headphone controls: shows the station name and lets play/pause work from the notification
  function session() {
    const ms = typeof navigator !== "undefined" && navigator.mediaSession; if (!ms) return;
    try {
      const st = STATIONS[current];
      if (timer && st && !st.hidden) { ms.metadata = new MediaMetadata({ title: st.name, artist: "RoboDad Radio" }); }
      ms.playbackState = timer ? "playing" : "paused";
      ms.setActionHandler("play", () => { if (!timer) api.play(current || "lounge"); });
      ms.setActionHandler("pause", () => api.stop());
      ms.setActionHandler("stop", () => api.stop());
    } catch (e) {}
  }
  function targetGain() { return volume * 1.4 * (ducked ? 0.25 : 1); }

  // ---------------------------------------------------------------- Vocab Duel loops
  // One quiet, steady loop per rung of the Vocab Duel ladder, so reading under a timer never fights the music.
  // Eight-bar cycles: the last two bars tick faster, like a quiz-show clock. Hidden from the picker, played by key:
  // RoboRadio.play("duel-modern"). All original, made live from oscillators.
  const duel = (key, def) => { STATIONS["duel-" + key] = Object.assign({ hidden: true }, def); };
  const tickUp = (k, t, b, level = 0.02) => { if (k >= 6) for (let s = 0; s < 8; s++) hat(t + s * b / 2, level + (k - 6) * 0.006 + s * 0.001); };
  duel("modern", {
    name: "Duel: Lo-fi Study", bpm: 88,
    ch: [[48, [60, 64, 67, 71]], [45, [57, 60, 64, 67]], [41, [60, 64, 65, 69]], [43, [59, 62, 65, 67]]],
    play(i, t, b) {
      const k = i % 8, [r, ns] = this.ch[k % 4];
      ns.forEach((n, j) => epiano(n, t + j * 0.012, b * 3.8, 0.7));
      bass(r, t, b * 1.8, { level: 0.1 }); bass(r, t + 2.5 * b, b * 1.2, { level: 0.08 });
      kick(t, 0.16); kick(t + 2 * b, 0.13); snare(t + b, 0.04); snare(t + 3 * b, 0.045);
      for (let s = 0; s < 8; s++) hat(t + s * b / 2, s % 2 ? 0.012 : 0.02);
      if (k >= 4) pluck(ns[3] + 12, t + 1.5 * b, { level: 0.04 });
      tickUp(k, t, b, 0.012);
    },
  });
  duel("skater", {
    name: "Duel: Garage Band", bpm: 108,
    ch: [45, 41, 48, 43], riff: [0, 3, 5, 7, 5, 3, 0, 3],
    play(i, t, b) {
      const k = i % 8, r = this.ch[k % 4];
      for (let s = 0; s < 8; s++) bass(r - 12 + (s % 4 === 3 ? 7 : 0), t + s * b / 2, b * 0.45, { type: "sawtooth", level: 0.08, cutoff: 420 });
      kick(t, 0.2); kick(t + 1.5 * b, 0.15); kick(t + 2 * b, 0.18); snare(t + b, 0.07); snare(t + 3 * b, 0.075);
      for (let s = 0; s < 8; s++) hat(t + s * b / 2, 0.02);
      if (k % 2 === 1) this.riff.forEach((o, s) => pluck(r + 24 + o, t + s * b / 2, { type: "sawtooth", level: 0.03, decay: 0.3, cutoff: 1800 }));
      tickUp(k, t, b);
    },
  });
  duel("gamer", {
    name: "Duel: Boss Select", bpm: 112,
    ch: [[50, [62, 65, 69]], [46, [62, 65, 70]], [53, [60, 65, 69]], [48, [60, 64, 67]]],
    play(i, t, b) {
      const k = i % 8, [r, ns] = this.ch[k % 4], s16 = b / 4;
      for (let s = 0; s < 16; s++) blip(ns[s % 3] + (s % 6 < 3 ? 12 : 24), t + s * s16, { level: 0.02, dur: s16 * 0.8, echo: s % 4 === 0 });
      for (let s = 0; s < 8; s++) bass(r - 12, t + s * b / 2, b * 0.4, { type: "square", level: 0.045, cutoff: 360 });
      kick(t, 0.2); kick(t + 2 * b, 0.2); kick(t + 3.5 * b, 0.12); snare(t + b, 0.06); snare(t + 3 * b, 0.065);
      for (let s = 0; s < 16; s++) hat(t + s * s16, s % 4 === 2 ? 0.026 : 0.012);
      tickUp(k, t, b);
    },
  });
  duel("bookworm", {
    name: "Duel: Reading Room", bpm: 92,
    ch: [[52, [64, 67, 71]], [48, [64, 67, 72]], [43, [62, 67, 71]], [50, [62, 66, 69]]],
    play(i, t, b) {
      const k = i % 8, [r, ns] = this.ch[k % 4], s8 = b / 2;
      for (let s = 0; s < 8; s++) harpsi(ns[[0, 1, 2, 1, 0, 2, 1, 2][s]] + (s > 4 ? 12 : 0), t + s * s8 + (rand() - 0.5) * 0.008, 0.12, 0.6);
      harpsi(r - 12, t, 0.18, 1.2); harpsi(r - 5, t + 2 * b, 0.12, 1.0);
      if (k >= 4) hit(t + 3 * b, { type: "bandpass", freq: 1800, q: 2, level: 0.03, decay: 0.05 });
      if (k % 2 === 0) kick(t, 0.1);
      tickUp(k, t, b, 0.01);
    },
  });
  duel("professor", {
    name: "Duel: Final Exam", bpm: 76,
    ch: [[45, [57, 60, 64, 69]], [41, [57, 60, 65, 69]], [38, [57, 62, 65, 69]], [40, [56, 59, 64, 68]]],
    play(i, t, b) {
      const k = i % 8, [r, ns] = this.ch[k % 4];
      pad(ns, t, b * 4, { type: "triangle", cutoff: 1200, level: 0.04 });
      for (let s = 0; s < 4; s++) harpsi(ns[s] + 12, t + s * b, 0.04, 1.4);
      bass(r - 12, t, b * 3.5, { level: 0.1, cutoff: 300 });
      if (k >= 2) kick(t, 0.08); if (k >= 4) { snare(t + 2 * b, 0.03); hat(t + 3 * b, 0.015); }
      tickUp(k, t, b, 0.012);
    },
  });
  duel("grandpa", {
    name: "Duel: Porch Stride", bpm: 100,
    ch: [[48, [60, 64, 67]], [43, [59, 62, 67]], [43, [59, 62, 65]], [48, [60, 64, 67]]], mel: [76, 74, 72, 74, 76, 76, 76, 0],
    play(i, t, b) {
      const k = i % 8, [r, ns] = this.ch[k % 4];
      [0, 2].forEach((q) => bass(r - 12 + (q ? 7 : 0), t + q * b, b * 0.8, { level: 0.16, cutoff: 600 }));       // oom
      [1, 3].forEach((q) => ns.forEach((n, j) => pluck(n, t + q * b + j * 0.01, { level: 0.07, decay: 0.35 })));  // pah
      if (k % 4 < 2) this.mel.forEach((n, s) => { if (n) pluck(n + (k % 4 ? 0 : 0), t + s * b / 2, { type: "triangle", level: 0.08, decay: 0.5 }); });
      hit(t + 3 * b, { type: "bandpass", freq: 1200, q: 1, level: 0.02, decay: 0.08 });
      tickUp(k, t, b, 0.012);
    },
  });

  // ---------------------------------------------------------------- victory jingles
  // A few seconds each, one per dad, all original: played when you beat him. They run on their own
  // bus (straight into the compressor), so they still sound after the background station fades out.
  let jbus = null, jrev = null, jingleUntil = 0;
  function jsetup() {
    if (jbus && jbus.context === ctx) return;
    jbus = ctx.createGain(); jbus.gain.value = 0.9; jbus.connect(comp);
    const r = ctx.createConvolver(); r.buffer = impulse(1.8, 3);
    jrev = ctx.createGain(); jrev.gain.value = 0.25; jrev.connect(r).connect(comp);
  }
  // one note: n is a MIDI note, t and dur in seconds
  function jn(n, t, dur, { type = "square", level = 0.07, cutoff = 5000, attack = 0.008, release = 0.18, glide = 0, vib = 0, detune = 0 } = {}) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.detune.value = detune;
    if (glide) { o.frequency.setValueAtTime(mtof(n + glide), t); o.frequency.exponentialRampToValueAtTime(mtof(n), t + 0.07); }
    else o.frequency.setValueAtTime(mtof(n), t);
    if (vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + Math.min(0.4, dur));
      l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + release + 0.05);
    }
    f.type = "lowpass"; f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.setValueAtTime(level, t + Math.max(attack, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack, dur) + release);
    o.connect(f).connect(g); g.connect(jbus); g.connect(jrev);
    o.start(t); o.stop(t + dur + release + 0.05);
  }
  const jchord = (ns, t, dur, o) => ns.forEach((n) => jn(n, t, dur, o));
  let jnoiseBuf = null;
  function jnoise(t, { type = "highpass", freq = 6000, q = 0.7, level = 0.05, decay = 0.3, attack = 0.002 } = {}) {
    if (!jnoiseBuf || jnoiseBuf.sampleRate !== ctx.sampleRate) {
      jnoiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2.5, ctx.sampleRate);
      const d = jnoiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = jnoiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    s.connect(f).connect(g); g.connect(jbus); g.connect(jrev); s.start(t); s.stop(t + Math.min(2.45, attack + decay + 0.05));
  }
  function jdrum(t, { from = 150, to = 50, level = 0.25, decay = 0.35 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + decay * 0.8);
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(jbus); o.start(t); o.stop(t + decay + 0.05);
  }
  const JINGLES = {
    // Gamer Dad: an 8-bit level-clear arpeggio and a coin bling
    gamer: (t) => {
      [72, 76, 79, 84, 76, 79, 84, 88].forEach((n, i) => jn(n, t + i * 0.085, 0.07, { level: 0.05, release: 0.04 }));
      [48, 52, 55, 60].forEach((n, i) => jn(n, t + i * 0.17, 0.15, { type: "triangle", level: 0.12, release: 0.05 }));
      jn(91, t + 0.72, 0.55, { level: 0.05, vib: 6 }); jn(60, t + 0.72, 0.55, { type: "triangle", level: 0.12 });
      jn(88, t + 1.45, 0.06, { level: 0.045, release: 0.03 }); jn(93, t + 1.52, 0.5, { level: 0.045, release: 0.35 });
      return 2.2;
    },
    // Skater Dad: pop-punk power-chord stabs and a crash
    skater: (t) => {
      const pc = (r, at, d) => [r, r + 7, r + 12].forEach((n, i) => jn(n, at, d, { type: "sawtooth", level: 0.05, cutoff: 1900, detune: i ? 6 : -6, release: 0.08 }));
      [50, 50, 55, 57].forEach((r, i) => { pc(r, t + i * 0.2, 0.12); jdrum(t + i * 0.2, { from: 120, to: 45, level: 0.2, decay: 0.2 }); jnoise(t + i * 0.2 + 0.1, { type: "bandpass", freq: 2000, level: 0.06, decay: 0.12 }); });
      pc(50, t + 0.85, 1.1); pc(62, t + 0.85, 1.1);
      jdrum(t + 0.85, { level: 0.28 }); jnoise(t + 0.85, { freq: 5000, level: 0.07, decay: 1.6 });
      return 2.6;
    },
    // Arcade Dad: a coin-up sweep, then a high-score fanfare
    arcade: (t) => {
      for (let i = 0; i < 12; i++) jn(60 + i * 3, t + i * 0.03, 0.03, { level: 0.04, release: 0.02 });
      const mel = [[67, 0, 0.12], [72, 0.13, 0.12], [76, 0.26, 0.12], [79, 0.39, 0.4], [77, 0.85, 0.12], [76, 0.98, 0.12], [77, 1.11, 0.12], [84, 1.24, 0.8]];
      mel.forEach(([n, at, d]) => { jn(n, t + 0.45 + at, d, { level: 0.05, vib: d > 0.3 ? 8 : 0 }); jn(n - 12, t + 0.45 + at, d, { type: "triangle", level: 0.07 }); });
      jn(48, t + 1.69, 0.8, { type: "triangle", level: 0.12 });
      return 3;
    },
    // Coach Dad: two whistle blasts, a brass fanfare and a cheering crowd
    coach: (t) => {
      jn(98, t, 0.12, { type: "sine", level: 0.05, vib: 30, release: 0.03 }); jn(98, t + 0.2, 0.4, { type: "sine", level: 0.05, vib: 30, release: 0.05 });
      const br = { type: "sawtooth", level: 0.045, cutoff: 1700, attack: 0.03, release: 0.12 };
      [67, 72, 76, 79].forEach((n, i) => { jn(n, t + 0.75 + i * 0.16, 0.12, br); jdrum(t + 0.75 + i * 0.16, { from: 110, to: 60, level: 0.14, decay: 0.15 }); });
      jchord([60, 64, 67, 72, 84], t + 1.4, 0.9, { ...br, vib: 4 });
      jdrum(t + 1.4, { level: 0.3, decay: 0.5 });
      jnoise(t + 1.35, { type: "bandpass", freq: 1200, q: 0.4, level: 0.05, decay: 1.6, attack: 0.25 });
      return 3.2;
    },
    // Modern Dad: a smooth rolled chord, then a ba-dum-tss (it's a dad joke)
    modern: (t) => {
      [60, 64, 67, 71, 74].forEach((n, i) => { jn(n, t + i * 0.07, 1.1, { type: "sine", level: 0.07, release: 0.6 }); jn(n + 12, t + i * 0.07, 0.15, { type: "triangle", level: 0.015, release: 0.4 }); });
      jn(36, t, 1.2, { type: "triangle", level: 0.12, release: 0.5 });
      jdrum(t + 1.25, { from: 220, to: 160, level: 0.16, decay: 0.18 });
      jdrum(t + 1.42, { from: 160, to: 110, level: 0.18, decay: 0.2 });
      jdrum(t + 1.62, { from: 90, to: 45, level: 0.22, decay: 0.3 });
      jnoise(t + 1.62, { freq: 7000, level: 0.06, decay: 0.8 });
      return 2.7;
    },
    // Lab Dad: bubbling bleeps, a zap, and a shimmering "eureka" chord
    lab: (t) => {
      [72, 79, 76, 84, 81, 88, 86, 93].forEach((n, i) => jn(n, t + i * 0.09, 0.05, { type: "sine", level: 0.06, glide: -7, release: 0.04 }));
      const z = ctx.createOscillator(), zg = ctx.createGain();
      z.type = "sawtooth"; z.frequency.setValueAtTime(200, t + 0.75); z.frequency.exponentialRampToValueAtTime(2400, t + 1.0);
      zg.gain.setValueAtTime(0.03, t + 0.75); zg.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
      z.connect(zg).connect(jbus); z.start(t + 0.75); z.stop(t + 1.1);
      jchord([72, 76, 79, 83, 88], t + 1.05, 1.1, { type: "triangle", level: 0.045, vib: 10, release: 0.7 });
      return 2.9;
    },
    // Professor Dad: a little harpsichord cadence with a trill, all very proper
    professor: (t) => {
      const hp = { type: "sawtooth", level: 0.04, cutoff: 3200, release: 0.35 };
      jchord([43, 55, 67, 71, 74], t, 0.3, hp);
      jchord([45, 57, 69, 73, 76], t + 0.38, 0.3, hp);
      for (let i = 0; i < 6; i++) jn(i % 2 ? 73 : 74, t + 0.76 + i * 0.06, 0.05, { ...hp, release: 0.05 });
      jn(73, t + 1.12, 0.12, hp);
      jchord([38, 50, 62, 66, 69, 74], t + 1.26, 1, { ...hp, release: 0.9 });
      return 2.9;
    },
    // Robo-Grandpa: a quick jukebox doo-wop turnaround and a bell
    grandpa: (t) => {
      const ch = [[48, 60, 64, 67], [45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 62]];
      const top = [76, 72, 72, 74];
      ch.forEach((c, i) => {
        jn(c[0], t + i * 0.3, 0.26, { type: "triangle", level: 0.12, release: 0.06 });
        jchord(c.slice(1), t + i * 0.3, 0.24, { type: "triangle", level: 0.03, release: 0.08 });
        jn(top[i], t + i * 0.3, 0.26, { type: "sawtooth", level: 0.03, cutoff: 1500, vib: 5, attack: 0.04 });
      });
      jchord([48, 60, 64, 67], t + 1.2, 1, { type: "triangle", level: 0.05, release: 0.5 });
      jn(79, t + 1.2, 1, { type: "sawtooth", level: 0.035, cutoff: 1500, vib: 7, attack: 0.05, release: 0.4 });
      jn(96, t + 1.25, 0.05, { type: "sine", level: 0.06, release: 1.4 }); jn(103, t + 1.25, 0.05, { type: "sine", level: 0.025, release: 1.2 });
      return 2.8;
    },
    // Bookworm Dad, the boss: timpani, brass and a big final chord
    boss: (t) => {
      for (let i = 0; i < 8; i++) jdrum(t + i * 0.065, { from: 95, to: 70, level: 0.06 + i * 0.025, decay: 0.2 });
      const br = { type: "sawtooth", level: 0.035, cutoff: 1600, attack: 0.04, release: 0.15 };
      jchord([60, 64, 67], t + 0.6, 0.22, br); jdrum(t + 0.6, { from: 100, to: 60, level: 0.2 });
      jchord([65, 69, 72], t + 0.9, 0.22, br); jdrum(t + 0.9, { from: 100, to: 60, level: 0.2 });
      jchord([67, 71, 74], t + 1.2, 0.3, br); jdrum(t + 1.2, { from: 110, to: 60, level: 0.22 });
      jchord([48, 55, 60, 64, 67, 72, 76], t + 1.6, 1.5, { ...br, release: 0.9, vib: 3 });
      jn(84, t + 1.6, 1.5, { type: "square", level: 0.02, cutoff: 2600, vib: 6, release: 0.9 });
      jdrum(t + 1.6, { from: 90, to: 40, level: 0.32, decay: 0.8 }); jnoise(t + 1.6, { freq: 4500, level: 0.06, decay: 2 });
      return 3.6;
    },
  };


  // ---------------------------------------------------------------- Motion game loops
  // One original loop per mechanic for the motion games (/motion): Sort It!, Analogy Lanes, Time Warp and Tense Dash,
  // and the three Blast games. Hidden from the picker, played by key: RoboRadio.play("motion-sort").
  // Eight-bar cycles. Each reads `energy` (0 calm .. 1 on fire, RoboRadio.setEnergy) to add or drop layers, so a hot
  // streak sounds busier than a shaky start. All original, made live from oscillators.
  const motion = (key, def) => { STATIONS["motion-" + key] = Object.assign({ hidden: true }, def); };
  const woodblock = (t, level = 0.03, freq = 1700) => hit(t, { type: "bandpass", freq, q: 9, level, decay: 0.06 });

  // Sort It!: "Conveyor Belt", a mechanical funk vamp in E minor. Clav on the sixteenths, a clanking belt on the off-beats.
  motion("sort", {
    name: "Motion: Conveyor Belt", bpm: 104,
    bars: [[40, [64, 67, 71, 74]], [40, [64, 67, 71, 74]], [45, [61, 64, 67]], [45, [61, 64, 67]],
           [40, [64, 67, 71, 74]], [40, [64, 67, 71, 74]], [48, [60, 64, 67, 71]], [47, [59, 63, 66, 69]]],
    play(i, t, b) {
      const k = i % 8, [r, ch] = this.bars[k], s = b / 4;
      [0, 3, 6, 8, 11, 14].forEach((p, j) => ch.slice(j % 2, j % 2 + 3).forEach((n) => clav(n, t + p * s, 0.034)));
      [[0, 0, 0.9], [1.5, 12, 0.4], [2.5, 0, 0.5], [3.5, 10, 0.4]].forEach(([at, iv, d]) => bass(r + iv, t + at * b, b * d, { type: "sawtooth", level: 0.153, cutoff: 520 }));
      kick(t, 0.272); kick(t + 2 * b, 0.238); if (k % 2) kick(t + 2.75 * b, 0.153);
      snare(t + b, 0.085); snare(t + 3 * b, 0.093);
      for (let e = 0; e < 8; e++) hat(t + e * b / 2, e % 2 ? 0.012 : 0.018);
      if (energy > 0.35) for (let e = 1; e < 8; e += 2) woodblock(t + e * b / 2, 0.044, 900);   // the belt clanking along
      if (energy > 0.65) { [0.75, 1.75, 2.75, 3.75].forEach((at) => hat(t + at * b, 0.017)); if (k === 7) brass([71, 74, 78], t + 3 * b, b * 0.8, 0.051); }
    },
  });

  // Analogy Lanes: "Sunset Highway", a driving synth-pop cruise in D (D-A-Bm-G) with an echoing arpeggio.
  motion("lanes", {
    name: "Motion: Sunset Highway", bpm: 122,
    bars: [[38, [62, 66, 69]], [45, [61, 64, 69]], [47, [62, 66, 71]], [43, [62, 67, 71]]],
    lead: [[78, 76, 74, 76], [76, 73, 69, 73], [74, 76, 78, 81], [79, 78, 76, 74]],
    play(i, t, b) {
      const k = i % 8, [r, ch] = this.bars[k % 4];
      pad(ch, t, 4 * b, { type: "sawtooth", cutoff: 1100, level: 0.031 });
      for (let e = 0; e < 8; e++) bass(e % 2 ? r + 12 : r, t + e * b / 2, b * 0.42, { type: "sawtooth", level: 0.105, cutoff: 600 });
      const arp = [0, 1, 2, 1, 0, 1, 2, 1];
      arp.forEach((a, e) => pluck(ch[a] + 12, t + e * b / 2, { type: "triangle", level: 0.042, decay: 0.35, cutoff: 3200, echo: true }));
      for (let q = 0; q < 4; q++) kick(t + q * b, 0.21);
      snare(t + b, 0.063); snare(t + 3 * b, 0.07);
      if (energy > 0.3) for (let e = 1; e < 8; e += 2) hat(t + e * b / 2, 0.022, true);
      if (k >= 4 && energy > 0.45) this.lead[k % 4].forEach((n, j) => pluck(n, t + j * b, { type: "square", level: 0.028, decay: 0.6, cutoff: 2600, echo: true }));
      if (energy > 0.75) for (let e = 0; e < 16; e++) hat(t + e * b / 4, 0.011);
    },
  });

  // Time Warp and Tense Dash: "Clockwork Nebula", spacey synthwave in A minor. A ticking clock, pulsing bass,
  // a sixteenth-note arpeggio in the echo, and a rising sweep into every eighth bar.
  motion("warp", {
    name: "Motion: Clockwork Nebula", bpm: 112,
    bars: [[45, [69, 72, 76]], [41, [69, 72, 77]], [43, [67, 71, 74]], [40, [67, 71, 76]]],
    play(i, t, b) {
      const k = i % 8, [r, ch] = this.bars[k % 4];
      pad(ch.map((n) => n - 12), t, 4 * b, { type: "sawtooth", cutoff: 800, level: 0.042 });
      for (let e = 0; e < 8; e++) bass(r, t + e * b / 2, b * 0.38, { type: "sawtooth", level: 0.105, cutoff: 420 + (e % 2) * 160 });
      for (let e = 0; e < 8; e++) woodblock(t + e * b / 2, e % 2 ? 0.012 : 0.02, e % 2 ? 1500 : 2100);   // tick, tock
      if (energy > 0.3) for (let e = 0; e < 16; e++) blip(ch[e % 3] + (e % 6 < 3 ? 12 : 24), t + e * b / 4, { type: "square", level: 0.017, dur: 0.06 });
      kick(t, 0.21); kick(t + 2 * b, 0.195);
      if (energy > 0.5) { snare(t + b, 0.06, 220); snare(t + 3 * b, 0.068, 220); }
      if (k === 7) blip(57, t + 2 * b, { type: "sawtooth", level: 0.027, dur: 2 * b, to: 93 });     // the warp
      if (energy > 0.75 && k % 2) brass(ch, t + 3.5 * b, b * 0.4, 0.038);
    },
  });

  // Word Blaster, Maths Meteors, Phrase Meteors: "Meteor Shower", fast chiptune in C minor (Cm-Ab-Bb-G).
  motion("blast", {
    name: "Motion: Meteor Shower", bpm: 138,
    bars: [[36, [60, 63, 67]], [44, [60, 63, 68]], [46, [62, 65, 70]], [43, [62, 67, 71]]],
    lead: [[72, 75, 79, 77, 75, 72, 70, 72], [68, 72, 75, 77, 75, 72, 68, 67], [70, 74, 77, 79, 77, 74, 72, 70], [71, 74, 79, 77, 74, 71, 74, 79]],
    play(i, t, b) {
      const k = i % 8, [r, ch] = this.bars[k % 4];
      for (let e = 0; e < 8; e++) blip(r + (e % 2 ? 12 : 0), t + e * b / 2, { type: "triangle", level: 0.126, dur: b * 0.4, echo: false });
      for (let e = 0; e < 16; e++) blip(ch[e % 3] + 12, t + e * b / 4, { type: "square", level: 0.019, dur: 0.05, echo: false });
      kick(t, 0.315); kick(t + 1.5 * b, 0.21); kick(t + 2 * b, 0.315);
      hit(t + b, { type: "bandpass", freq: 1800, q: 0.8, level: 0.105, decay: 0.12 }); hit(t + 3 * b, { type: "bandpass", freq: 1800, q: 0.8, level: 0.116, decay: 0.12 });
      for (let e = 0; e < 8; e++) hat(t + e * b / 2, 0.025);
      if (energy > 0.4 && k >= 2) this.lead[k % 4].forEach((n, j) => blip(n, t + j * b / 2, { type: "square", level: 0.038, dur: b * 0.42 }));
      if (energy > 0.75) { blip(ch[2] + 24, t + 3.5 * b, { type: "square", level: 0.029, dur: b * 0.5, to: ch[2] + 31 }); for (let e = 1; e < 16; e += 2) hat(t + e * b / 4, 0.015); }
    },
  });


  // ---------------------------------------------------------------- Brain teaser loops
  // Quiet loops for Brain Teasers with Dad: thinking music that never fights a puzzle. Hidden, played by key:
  // RoboRadio.play("brain-hands"). They read `energy` too (your puzzle streak). All original, made live.
  const brain = (key, def) => { STATIONS["brain-" + key] = Object.assign({ hidden: true }, def); };

  // Hands-on games and Dad's Safe: "Tinker Time", a mellow marimba groove in F (Fmaj7-Dm7-Bbmaj7-C).
  brain("hands", {
    name: "Brain: Tinker Time", bpm: 96,
    bars: [[41, [65, 69, 72, 76]], [38, [62, 65, 69, 72]], [46, [62, 65, 69, 70]], [36, [60, 64, 67, 70]]],
    tune: [[81, 79, 77, 76], [77, 76, 74, 72], [74, 76, 77, 79], [79, 77, 76, 72]],
    play(i, t, b) {
      const k = i % 8, [r, ch] = this.bars[k % 4];
      [0, 1, 2, 3, 2, 1, 0, 2].forEach((a, e) => pluck(ch[a], t + e * b / 2, { type: "triangle", level: 0.05, decay: 0.45, cutoff: 3000 }));
      bass(r, t, b * 1.6, { level: 0.11, cutoff: 300 }); bass(r + 7, t + 2 * b, b * 1.2, { level: 0.08, cutoff: 300 });
      softKick(t, 0.12); softKick(t + 2.5 * b, 0.08); brush(t + b, 0.04); brush(t + 3 * b, 0.045);
      if (energy > 0.4) for (let e = 1; e < 8; e += 2) hat(t + e * b / 2, 0.012);
      if (k >= 4 && energy > 0.55) this.tune[k % 4].forEach((n, j) => pluck(n, t + j * b + b / 2, { type: "sine", level: 0.045, decay: 0.9, cutoff: 4000, echo: true }));
    },
  });

  // Puzzles, the daily and Puzzle Run: "Thinking Cap", slow lo-fi on a ii-V-I in C with a soft kick.
  brain("puzzle", {
    name: "Brain: Thinking Cap", bpm: 76,
    bars: [[38, [60, 65, 69, 72]], [43, [59, 64, 65, 69]], [36, [59, 64, 67, 71]], [45, [60, 64, 67, 72]]],
    play(i, t, b) {
      const k = i % 8, [r, ch] = this.bars[k % 4];
      ch.forEach((n, j) => epiano(n, t + j * 0.015, b * 3.6, 0.6));
      ch.slice(2).forEach((n, j) => epiano(n + 12, t + 2.5 * b + j * 0.02, b * 1.2, 0.3));
      bass(r, t, b * 2.6, { level: 0.1, cutoff: 260 }); bass(r + 7, t + 3 * b, b * 0.8, { level: 0.07, cutoff: 260 });
      softKick(t, 0.11); softKick(t + 1.75 * b, 0.07); softKick(t + 2.5 * b, 0.09);
      brush(t + b, 0.035); brush(t + 3 * b, 0.04);
      if (energy > 0.45) for (let e = 0; e < 8; e++) hat(t + e * b / 2 + (e % 2) * b * 0.08, e % 2 ? 0.008 : 0.012);   // a lazy swing
      if (energy > 0.65 && k % 2) pluck(ch[3] + 12, t + 3.5 * b, { type: "sine", level: 0.04, decay: 1.2, echo: true });
    },
  });

  // Blackout Blitz: "Beat the Clock", a ticking, pulsing chase in E minor.
  brain("blitz", {
    name: "Brain: Beat the Clock", bpm: 128,
    roots: [40, 40, 36, 38],
    play(i, t, b) {
      const k = i % 8, r = this.roots[k % 4];
      for (let e = 0; e < 8; e++) bass(r + (e % 4 === 3 ? 12 : 0), t + e * b / 2, b * 0.36, { type: "sawtooth", level: 0.08, cutoff: 480 });
      for (let e = 0; e < 8; e++) hit(t + e * b / 2, { type: "bandpass", freq: e % 2 ? 1500 : 2100, q: 9, level: 0.05, decay: 0.05 });   // tick, tock
      kick(t, 0.17); kick(t + 2 * b, 0.15); snare(t + b, 0.05); snare(t + 3 * b, 0.055);
      [0, 3, 7, 12].forEach((iv, j) => blip(r + 36 + iv, t + j * b, { type: "square", level: 0.016, dur: b * 0.3 }));
      if (energy > 0.5 || k >= 6) for (let e = 0; e < 16; e++) hat(t + e * b / 4, 0.009 + (k >= 6 ? 0.004 : 0));
    },
  });

  const api = {
    stations: Object.fromEntries(Object.entries(STATIONS).filter(([, v]) => !v.hidden).map(([k, v]) => [k, v.name])),
    names: Object.fromEntries(Object.entries(STATIONS).map(([k, v]) => [k, v.name])),   // every loop, the hidden game ones included
    get station() { return current; },
    get playing() { return !!timer; },
    onchange: null,
    onstall: null,                               // called with "stall" or "lag" when the watchdog had to step in
    async play(name) {
      const mine = ++playToken;
      unlockMediaPlayback();
      setup();
      if (ctx.state === "suspended") await ctx.resume();
      if (mine !== playToken) return;            // stopped, or another station was asked for, while the browser was still waiting for a tap
      if (timer && name === current) return;
      if (timer) { clearInterval(timer); timer = null; }
      swapBus();                                 // the old station's queued notes fade out instead of playing on
      current = STATIONS[name] ? name : "lounge";
      delayNode.delayTime.value = (60 / (STATIONS[current].bpm * tempoMul)) * 0.75;
      bar = 0; seed = 7; nextBarTime = ctx.currentTime + 0.15;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(targetGain(), ctx.currentTime + 1.5);
      tick(); timer = setInterval(tick, 50);
      session();
      api.onchange && api.onchange(api);
    },
    stop() {
      playToken++;
      if (!ctx || !timer) return;
      clearInterval(timer); timer = null;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
      setTimeout(() => { if (!timer && performance.now() > jingleUntil && ctx.state === "running") ctx.suspend(); if (!timer && performance.now() > jingleUntil && unlockEl) unlockEl.pause(); }, 4000);
      session();
      api.onchange && api.onchange(api);
    },
    // Sleep timer: fades out and stops after this many minutes. sleepIn(0) cancels it; sleepLeft() is minutes remaining (0 when off).
    sleepIn(min) {
      clearTimeout(sleepT); clearTimeout(sleepFade); sleepEnd = 0;
      if (min > 0) {
        sleepEnd = Date.now() + min * 60000;
        sleepFade = setTimeout(() => { if (ctx && timer) master.gain.setTargetAtTime(0, ctx.currentTime, 2.5); }, Math.max(0, min * 60000 - 9000));
        sleepT = setTimeout(() => { sleepEnd = 0; api.stop(); }, min * 60000);
      }
      api.onchange && api.onchange(api);
    },
    sleepLeft() { return sleepEnd ? Math.max(0, Math.ceil((sleepEnd - Date.now()) / 60000)) : 0; },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, v));
      if (ctx && timer) master.gain.setTargetAtTime(targetGain(), ctx.currentTime, 0.1);
    },
    // Speeds the current station up (1 = normal, 1.12 = a touch faster). It takes effect from the next bar.
    setTempo(mul) {
      tempoMul = Math.min(1.5, Math.max(0.75, +mul || 1));
      if (ctx && timer && STATIONS[current]) delayNode.delayTime.setTargetAtTime((60 / (STATIONS[current].bpm * tempoMul)) * 0.75, ctx.currentTime, 0.5);
    },
    // How busy the game loops are, 0 (calm) to 1 (on fire). Loops that read it add or drop layers from the next bar.
    setEnergy(v) { energy = Math.min(1, Math.max(0, +v || 0)); },
    get volume() { return volume; },
    get energy() { return energy; },
    duck(on) {
      ducked = !!on;
      if (ctx && timer) master.gain.setTargetAtTime(targetGain(), ctx.currentTime, 0.25);
    },
    // Renders a station to an AudioBuffer without playing it (used for testing).
    async renderPreview(name, seconds = 20, sampleRate = 44100, startBar = 0) {
      const saved = { ctx, master, comp, wet, dry, delay, delayFb, delayOut, dryFx, wetFx, delayNode, current, bar, nextBarTime };
      const off = new OfflineAudioContext(2, Math.ceil(sampleRate * seconds), sampleRate);
      setup(off);
      const st = STATIONS[name]; let beat = 60 / st.bpm;
      master.gain.setValueAtTime(0, 0); master.gain.linearRampToValueAtTime(volume * 1.4, 1.5);
      delayNode.delayTime.value = beat * 0.75; seed = 7;
      for (let i = startBar, t = 0.1; t < seconds; i++, t += 4 * beat) { beat = 60 / (st.tempo ? st.tempo(i) : st.bpm); st.play(i, t, beat); }
      const buf = await off.startRendering();
      ({ ctx, master, comp, wet, dry, delay, delayFb, delayOut, dryFx, wetFx, delayNode, current, bar, nextBarTime } = saved);
      return buf;
    },
    // Stops the station and plays a short celebration tune. style: gamer, skater, arcade, coach, modern,
    // lab, professor, grandpa or boss. Resolves when it's done.
    jingles: Object.keys(JINGLES),
    async jingle(style, level = 0.6) {
      api.stop();
      unlockMediaPlayback();
      setup(); jsetup();
      if (ctx.state === "suspended") await ctx.resume();
      // jingles follow the music volume (0.35 is the Radio's usual setting), so a quiet game never gets a loud fanfare
      jbus.gain.value = Math.min(1, Math.max(0, level)) * 1.5 * Math.max(0.3, Math.min(1.2, volume / 0.35));
      const len = (JINGLES[style] || JINGLES.gamer)(ctx.currentTime + 0.5);
      jingleUntil = performance.now() + (len + 2.5) * 1000;
      await new Promise((res) => setTimeout(res, (len + 0.5) * 1000));
      setTimeout(() => { if (!timer && performance.now() > jingleUntil && ctx.state === "running") ctx.suspend(); }, 2600);
    },
    // Renders a jingle offline (used for testing).
    async renderJingle(style, sampleRate = 44100) {
      const saved = { ctx, master, comp, wet, dry, delay, delayFb, delayOut, dryFx, wetFx, delayNode, jbus, jrev };
      const off = new OfflineAudioContext(2, sampleRate * 5, sampleRate);
      setup(off); jbus = null; jsetup();
      JINGLES[style](0.1);
      const buf = await off.startRendering();
      ({ ctx, master, comp, wet, dry, delay, delayFb, delayOut, dryFx, wetFx, delayNode, jbus, jrev } = saved);
      return buf;
    },
    chime() {
      setup(); if (ctx.state === "suspended") ctx.resume();
      const t = ctx.currentTime + 0.05;
      [76, 79, 84].forEach((n, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = mtof(n); g.gain.setValueAtTime(0.0001, t + i * 0.18);
        g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.18 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 1.2);
        o.connect(g).connect(ctx.destination); o.start(t + i * 0.18); o.stop(t + i * 0.18 + 1.3);
      });
    },
  };
  window.RoboRadio = api;
})();
