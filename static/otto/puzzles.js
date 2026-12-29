/* Otto's five logic games (/otto/puzzles?g=lock). The game is the same static/brain.js RoboDad uses; this page only
   gives it a screen of its own, so RoboDad's home never loads first. Progress stays in the same saved place. */
(function () {
  "use strict";
  const KEY = "robodad.langProgress";
  let all = {}; try { all = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { all = {}; }
  const share = async (text, title) => {
    const body = `${text}\n${location.origin}`;
    try { if (navigator.share) { await navigator.share({ title, text: body }); return; } } catch (e) { if (e?.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(body); } catch {}
  };
  const bridge = {
    state: () => (all.brain ||= { done: [], rp: 0 }),
    save: () => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} },
    ping: () => {},
    shareText: share,
  };
  const want = new URLSearchParams(location.search).get("g");
  const body = document.getElementById("brainBody");
  window.BrainGame.open(body, bridge);
  window.BrainGame.go(["lock", "lights", "river", "tiles", "escape"].includes(want) ? want : "hands");
})();
