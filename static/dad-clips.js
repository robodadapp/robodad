// Modern Dad's performance clips: four short animated moments played on top of the SVG rig.
// They are flat pictures, so they only play when the dad on screen is exactly the one they show:
// Modern Dad, Steel, hair as drawn, no beard, the Classic look in light mode. Everyone else keeps the rig.
// Taps are never blocked, and a missing file simply means the rig carries on.
// Every other dad gets the same four moments from the SVG rig instead: the clips' beats, re-timed in CSS
// (see "Rig performances" in index.html), with a simple hand drawn in his own sleeve colour.
(() => {
  const FILES = { hello: "hello_wave", try: "try_again", did: "you_did_it", trick: "heres_the_trick" };
  const BASE = "/static/clips/modern_", VERSION = "?v=1";
  const LENGTH = 4000, FADE = 120;
  const blobs = {};            // name -> Promise<Blob|null>
  let live = null, misses = 0, rigLive = null;

  const $ = (id) => document.getElementById(id);
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function eligible(){
    const AV = window.RoboAvatars;
    if (!AV || !window.RDDadKind || window.RDDadKind() !== "modern") return false;
    if (AV.getSkin() !== "steel" || AV.getHair() !== "drawn" || AV.getBeard()) return false;
    const root = document.documentElement;
    if ((root.dataset.look || "classic") !== "classic") return false;
    // The clips are painted in Classic light colours; dark mode changes these.
    return getComputedStyle(root).getPropertyValue("--metal").trim().toUpperCase() === "#B9C7D4";
  }

  function load(name){
    if (!blobs[name]) blobs[name] = fetch(BASE + FILES[name] + ".webp" + VERSION)
      .then((r) => (r.ok ? r.blob() : null))
      .catch(() => null)
      .then((b) => { if (!b) delete blobs[name]; return b; });
    return blobs[name];
  }

  // Never perform over a crisis or check-in reply.
  function serious(){
    const all = document.querySelectorAll(".bubble");
    return !!all.length && all[all.length - 1].classList.contains("safety");
  }

  function stop(){
    if (!live) return;
    const { img, hero, url, timer } = live; live = null;
    clearTimeout(timer);
    removeEventListener("pointerdown", stop, true);
    removeEventListener("wheel", stop, true);
    removeEventListener("touchmove", stop, true);
    removeEventListener("resize", stop);
    if (hero) hero.style.visibility = "";
    img.style.opacity = "0";
    setTimeout(() => { img.remove(); URL.revokeObjectURL(url); }, FADE);
  }

  // On the home screen he performs in place of the big dad. Inside a game he pops up in the corner.
  function place(img){
    const hero = $("avHero"), r = hero?.getBoundingClientRect();
    const covered = document.querySelector(".overlay:not([hidden])");
    const s = img.style;
    s.position = "fixed"; s.zIndex = "9999"; s.pointerEvents = "none";
    s.opacity = "0"; s.transition = `opacity ${FADE}ms linear`;
    if (!covered && r && r.width && r.bottom > 0 && r.top < innerHeight) {
      // The clip frame is 1.333 times the avatar box; these offsets line his shoulders up with the SVG.
      s.width = s.height = r.width * 1.3333 + "px";
      s.left = r.left - r.width * 0.1667 + "px";
      s.top = r.top - r.height * 0.3177 + "px";
      return hero;
    }
    s.width = s.height = "148px";
    s.right = "8px"; s.bottom = "calc(8px + env(safe-area-inset-bottom, 0px))";
    s.background = "var(--surface)"; s.border = "2px solid var(--line)"; s.borderRadius = "24px";
    return null;
  }

  // ---------- Rig performances: the same moments for every dad ----------
  const INK = "var(--ink)", SKIN = "var(--skin, var(--metal))";
  const HAND = {
    palm: `<rect x="50.5" y="40" width="9" height="10.5" rx="3.5" fill="${SKIN}" stroke="${INK}" stroke-width="1.8"/>
      <path d="M52.6 40.5 v-3 M55 40.2 v-4 M57.4 40.5 v-3" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M52.6 40.5 v-3 M55 40.2 v-4 M57.4 40.5 v-3" stroke="${SKIN}" stroke-width="1.2" stroke-linecap="round"/>`,
    point: `<rect x="53.2" y="33.5" width="3.6" height="10" rx="1.8" fill="${SKIN}" stroke="${INK}" stroke-width="1.6"/>
      <rect x="50.5" y="42" width="9" height="8.5" rx="3.5" fill="${SKIN}" stroke="${INK}" stroke-width="1.8"/>`,
    fist: `<rect x="50" y="41" width="10" height="9.5" rx="4" fill="${SKIN}" stroke="${INK}" stroke-width="1.8"/>
      <path d="M52.6 43.4 v2.6 M55 43 v3 M57.4 43.4 v2.6 M51.2 47.6 h4.6" stroke="${INK}" stroke-width="1.1" stroke-linecap="round"/>`,
  };
  const RIG = { hello: "palm", try: "point", did: "fist", trick: "point" };
  const RIG_LENGTH = 4000;

  function rigStop(){
    if (!rigLive) return;
    const { els, timer } = rigLive; rigLive = null;
    clearTimeout(timer);
    els.forEach((el) => {
      [...el.classList].filter((c) => c.startsWith("pf-")).forEach((c) => el.classList.remove(c));
      el.querySelectorAll(".pf-clip, .pf-hand").forEach((h) => h.remove());
      el.style.removeProperty("--pf-t");
    });
  }

  function rig(name){
    const els = ["avHero", "avHead"].map($).filter((el) => el && el.querySelector(".rig"));
    if (!els.length) return false;
    rigStop();
    const rate = window.RDDadTempo?.() || 1, length = RIG_LENGTH / rate;
    els.forEach((el) => {
      [...el.classList].filter((c) => c.startsWith("do-")).forEach((c) => el.classList.remove(c));   // this moment outranks an idle move
      const sleeve = el.querySelector(".body path")?.getAttribute("fill") || "var(--metal)";
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "pf-hand");
      g.innerHTML = `<rect x="51" y="49" width="8" height="30" rx="2" fill="${sleeve}" stroke="${INK}" stroke-width="1.6"/>` + HAND[RIG[name]];
      // The arm is drawn reaching up from below his frame; clip it to the frame so it rises from the bottom edge
      // instead of hanging out under him (the home-screen dad draws outside his box for moves and entrances).
      const clip = document.createElementNS("http://www.w3.org/2000/svg", "g"), cid = "pfclip-" + el.id;
      clip.setAttribute("class", "pf-clip"); clip.setAttribute("clip-path", `url(#${cid})`);
      clip.innerHTML = `<clipPath id="${cid}" clipPathUnits="userSpaceOnUse"><rect x="-20" y="-24" width="104" height="88"/></clipPath>`;
      clip.appendChild(g);
      el.querySelector(".rig").appendChild(clip);
      el.style.setProperty("--pf-t", length + "ms");
      void el.getBoundingClientRect();
      el.classList.add("pf-" + name);
    });
    rigLive = { els, timer: setTimeout(rigStop, length + 60) };
    return true;
  }

  function ready(){ return !live && !document.hidden && !calm() && eligible() && !serious(); }

  async function play(name){
    if (!FILES[name] || live || document.hidden || calm() || serious()) return false;
    if (!eligible()) return rig(name);
    const asked = Date.now();
    const blob = await load(name);
    if (!blob && Date.now() - asked <= 1500 && !live && !calm() && !serious()) return rig(name);   // no clip file: the rig does it
    // Too late to feel like a reaction, or things changed while it loaded.
    if (!blob || Date.now() - asked > 1500 || !ready()) return false;
    const img = new Image(), url = URL.createObjectURL(blob);   // a fresh URL restarts the animation
    img.alt = ""; img.setAttribute("aria-hidden", "true"); img.className = "dad-clip";
    img.src = url;
    rigStop();
    const hero = place(img);
    live = { img, hero, url, timer: 0 };
    const mine = live;
    try { await img.decode(); } catch { /* shows as soon as it can */ }
    if (live !== mine) return false;
    document.body.appendChild(img);
    requestAnimationFrame(() => { img.style.opacity = "1"; if (hero) hero.style.visibility = "hidden"; });
    mine.timer = setTimeout(stop, LENGTH - FADE);
    addEventListener("pointerdown", stop, true);
    addEventListener("wheel", stop, true);
    addEventListener("touchmove", stop, true);
    addEventListener("resize", stop);
    return true;
  }

  // Quizzes report every answer: the second miss in a row gets "Try again".
  function answer(ok){
    misses = ok ? 0 : misses + 1;
    if (misses >= 2) { misses = 0; play("try"); }
  }

  // One hello a day, on the home screen, once nothing else is in the way.
  function hello(){
    const KEY = "robodad.clipHello", today = new Date().toDateString();
    try { if (localStorage.getItem(KEY) === today) return; } catch { return; }
    const gate = $("gate"), home = $("hello");
    if ((gate && !gate.hidden) || !home || home.hidden || document.querySelector(".overlay:not([hidden])")) return;
    const hero = $("avHero");   // let his entrance (and the wave after it) finish first
    if (hero && (hero.classList.contains("enter") || [...hero.classList].some((c) => c.startsWith("do-")))) { setTimeout(hello, 700); return; }
    play("hello").then((shown) => { if (shown) try { localStorage.setItem(KEY, today); } catch {} });
  }

  window.RDClips = { play, answer, stop, busy: () => !!(live || rigLive) };

  // Fetch the clips quietly after the page has settled, unless the phone asks to save data.
  addEventListener("load", () => setTimeout(async () => {
    if (calm()) return;
    if (!eligible()) { hello(); return; }   // every other dad says hello with the rig; nothing to download
    await load("hello");
    hello();
    if (!navigator.connection?.saveData) ["try", "did", "trick"].forEach(load);
  }, 1200));
})();
