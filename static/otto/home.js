/* Otto's shelf (/otto): his ten games, none of which ever need the internet. RoboDad's ten are the words, languages and
   talking ones, on his Play tab (static/play-hub.js). No game is on both. scripts/test_offline.js opens all twenty
   in airplane mode and checks each one behaves the way its side promises. */
(function () {
  "use strict";
  const HANDS = [
    ["📦", "Garage Stack", "One tap. Stack the shelves.", "/otto/stack"],
    ["📺", "Remote Hunt", "Dad lost the remote. Again.", "/otto/remote"],
    ["🎮", "The Cartridge", "It says 1 OF 1. Blow on it.", "/otto/cartridge"],
    ["⏳", "Time Warp", "Fly through the right verb", "/motion?g=warp"],
    ["🛣️", "Analogy Lanes", "Steer into the missing word", "/motion?g=lanes"],
  ];
  const LOGIC = [
    ["🔐", "Crack Dad's Safe", "Code-breaking with clues", "/otto/puzzles?g=lock"],
    ["💡", "Blackout", "Switch the whole house off", "/otto/puzzles?g=lights"],
    ["🛶", "Crossings", "Dog, cat, pizza and a boat", "/otto/puzzles?g=river"],
    ["🧩", "Scramble", "Slide the picture back", "/otto/puzzles?g=tiles"],
    ["🚪", "Escape Dad's Garage", "4 rooms, 1 secret code", "/otto/puzzles?g=escape"],
  ];
  const LIVE = [
    ["💬", "Chat", "Ask him anything"],
    ["♞", "Chess", "He explains your worst move afterwards"],
    ["🔤", "Tile Talk", "He checks your sentences and explains your best word"],
    ["🌍", "Phrase Meteors", "Hear a real voice, then build what it said"],
  ];
  const NIGHT = [["🌙", "Night Shift", "Sleep sounds, timer, countdown", "/otto/night"]];
  const card = ([i, t, s, h]) => `<li><a href="${h}"><span aria-hidden="true">${i}</span><b>${t}</b><small>${s}</small></a></li>`;
  document.getElementById("handsShelf").innerHTML = HANDS.map(card).join("");
  document.getElementById("logicShelf").innerHTML = LOGIC.map(card).join("");
  document.getElementById("nightShelf").innerHTML = NIGHT.map(card).join("");
  document.getElementById("liveList").innerHTML = LIVE.map(([i, t, s]) => `<li><span aria-hidden="true">${i}</span><div><b>${t}</b><small>${s}</small></div></li>`).join("");

  // Is RoboDad reachable? navigator.onLine only knows about the phone's own connection, so ask the server too.
  const sig = document.getElementById("sig"), tx = document.getElementById("sigTx");
  let was = null, run = 0;
  async function check() {
    const me = ++run; let on = navigator.onLine;
    if (on) {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
      try { on = (await fetch("/api/status", { cache: "no-store", signal: c.signal })).ok; } catch { on = false; }
      clearTimeout(t);
    }
    if (me !== run) return;
    sig.className = "sig " + (on ? "on" : "off");
    tx.textContent = on ? "Signal's good" : "No signal. Otto's on.";
    if (was !== null && was !== on) window.OttoHero?.say(on ? "Signal's back. RoboDad's awake if you want him." : "Signal's gone. Good thing I never needed it.");
    was = on;
  }
  addEventListener("online", check); addEventListener("offline", check); check();
})();
