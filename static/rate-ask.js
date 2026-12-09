/* Ask for a Google Play rating at a happy moment: right after a teen beats a dad.
 * Android app only (window.RoboDadNative), and it shares the same rules and record as the
 * chat-side ask in index.html (localStorage "robodad.rate"): never if they already rated,
 * at most twice ever, 30 days apart, and only once they've come back on 3 different days.
 * Google Play itself decides whether the sheet actually shows. */
(function () {
  const KEY = "robodad.rate";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
  const save = (r) => { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch {} };
  const ping = (name) => { try {
    if (localStorage.getItem("robodad.ageCheck") !== "ok") return;
    fetch("/api/event", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }), keepalive: true }).catch(() => {});
  } catch {} };

  function afterWin() {
    const n = window.RoboDadNative;
    if (!n || typeof n.requestReview !== "function") return;
    const r = load();
    if (r.done || (r.asked || 0) >= 2) return;
    if (r.last && Date.now() - r.last < 30 * 864e5) return;
    if ((r.days || []).length < 3) return;
    r.asked = (r.asked || 0) + 1; r.last = Date.now(); save(r); ping("rate_shown_win");
    // Give the win card and its jingle a moment first.
    setTimeout(() => { try { n.requestReview(); } catch {} }, 4000);
  }

  window.RoboRate = { afterWin };
})();
