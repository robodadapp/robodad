/* Otto's games pay RoboDad XP. This keeps the name the games already call (OttoArcade.award) and has no
   tickets, prizes or shop: one progress system for the whole app. Works with no internet; nothing leaves the phone. */
(function () {
  "use strict";
  const PAY = {
    stack: { label: "Garage Stack", icon: "📦", xp: (o) => (+o.points || 0) },
    remote: { label: "Remote Hunt", icon: "📺", xp: (o) => (+o.points || 0) },
    quest: { label: "The Cartridge", icon: "🎮", xp: (o) => (+o.points || 0) / 100 },
  };
  const MAX = 30;                       // most XP one run can pay, about the same as a round of the other games
  function award(game, o) {
    const p = PAY[game]; if (!p) return 0;
    const xp = Math.max(0, Math.min(MAX, Math.floor(p.xp(o || {}))));
    if (xp) window.RoboXP?.award("otto_" + game, xp, { label: p.label, icon: p.icon });
    return xp;
  }
  window.OttoArcade = { award, fragment: () => false, toast: () => {} };
  // The cartridge had to be found through the hunt in the old Otto app. Here it is simply on the shelf.
  if (/cartridge/.test(location.pathname)) try { localStorage.setItem("otto.cartridge", "1"); } catch {}
  window.OTTO_SHARE_URL = "https://robodad.app";
})();
