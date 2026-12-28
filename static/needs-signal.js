/* RoboDad's online games (Dec 2026): Chess, Tile Talk and Phrase Meteors use his server, so they start with a signal.
   With none, this card sends you to Otto, whose games never need one. It only stops a game from STARTING: if the
   signal drops halfway through, the game keeps going with its backup.
     NeedsSignal.ok()     true, or false after putting the card up
   A page with a game to resume sets <html data-resuming> to skip the first check. */
(function () {
  "use strict";
  const CSS = `.ns-wrap{position:fixed; inset:0; z-index:200; display:flex; align-items:center; justify-content:center; padding:16px; background:#000c}
.ns-card{max-width:340px; padding:24px 20px; border-radius:22px; text-align:center; background:#15171F; color:#F3F7FC; border:2px solid #2F8EE0; font:700 16px/1.45 Nunito, system-ui, sans-serif}
.ns-eyes{display:flex; justify-content:center; gap:14px; margin-bottom:12px} .ns-eyes i{width:34px; height:34px; border-radius:50%; border:6px solid #7FD8FF; background:#1A2A44; box-shadow:0 0 14px rgba(127,216,255,.6)}
.ns-card h2{margin:0 0 6px; font-size:1.3rem; font-weight:900} .ns-card p{margin:0 0 16px; color:#A3AEBF}
.ns-card a{display:block; margin-top:10px; padding:13px; border-radius:14px; font-weight:900; text-decoration:none; color:#F3F7FC; border:2px solid #2A2F3D} .ns-card a.main{background:#F5C518; border-color:#F5C518; color:#1A1400}
.ns-card a:focus-visible{outline:3px solid #7FD8FF; outline-offset:2px}`;
  let wrap = null;
  function show() {
    if (wrap) return;
    const st = document.createElement("style"); st.textContent = CSS;
    wrap = document.createElement("div"); wrap.className = "ns-wrap";
    wrap.innerHTML = `<div class="ns-card" role="dialog" aria-modal="true" aria-labelledby="nsT"><div class="ns-eyes" aria-hidden="true"><i></i><i></i></div>
      <h2 id="nsT">This one needs a signal</h2><p>RoboDad plays it live. Otto's ten games don't need the internet at all.</p>
      <a class="main" href="/otto">Play with Otto</a><a href="/?tab=play">Back to Play</a></div>`;
    wrap.prepend(st); document.body.appendChild(wrap); wrap.querySelector("a").focus();
  }
  const hide = () => { wrap?.remove(); wrap = null; };
  const ok = () => { if (navigator.onLine !== false) return true; show(); return false; };
  addEventListener("online", hide);
  window.NeedsSignal = { ok };
  const start = () => { if (!document.documentElement.dataset.resuming) ok(); };
  const g = new URLSearchParams(location.search).get("g");
  if (location.pathname !== "/motion" || g === "phrase") { if (document.readyState === "loading") addEventListener("DOMContentLoaded", start); else start(); }
})();
