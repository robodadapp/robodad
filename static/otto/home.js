/* Otto's shelf (/otto): every game here plays with no internet. The second list is what only works online,
   because it needs RoboDad's server. scripts/test_offline.py opens every shelf link in airplane mode, so if a
   game starts needing the network, that test fails and the game moves to the online list. */
(function () {
  "use strict";
  const OTTO = [
    ["📦", "Garage Stack", "One tap. Stack the shelves.", "/otto/stack"],
    ["📺", "Remote Hunt", "Dad lost the remote. Again.", "/otto/remote"],
    ["🎮", "The Cartridge", "It says 1 OF 1. Blow on it.", "/otto/cartridge"],
  ];
  const DAD = [
    ["♞", "Chess", "Nine dads to beat", "/chess"],
    ["🔤", "Tile Talk", "Words on the board", "/tiles"],
    ["⚔️", "Vocab Duel", "Battle dads with words", "/?go=v-duel"],
    ["🧠", "Puzzle Run", "5 stops, 3 hearts, 1 boss", "/?go=b-run"],
    ["🔐", "Crack Dad's Safe", "Code-breaking with clues", "/?go=b-lock"],
    ["💡", "Blackout", "Switch the whole house off", "/?go=b-lights"],
    ["🛶", "Crossings", "Dog, cat, pizza and a boat", "/?go=b-river"],
    ["🧩", "Scramble", "Slide the picture back", "/?go=b-tiles"],
    ["🚪", "Escape Dad's Garage", "4 rooms, 1 secret code", "/?go=b-escape"],
    ["⏰", "Time Warp", "Fly through the right verb", "/motion?g=warp"],
    ["💬", "Tense Dash", "The reply that means it", "/motion?g=dash"],
    ["🗑️", "Sort It!", "Swipe sentences into bins", "/motion?g=sort"],
    ["🐟", "Analogy Lanes", "Steer into the missing word", "/motion?g=lanes"],
    ["🚀", "Word Blaster", "Spell it, letter by letter", "/motion?g=words"],
    ["🗣️", "Phrase Meteors", "Catch the words in order", "/motion?g=phrase"],
    ["➗", "Maths Meteors", "Shoot the wrong answers", "/motion?g=maths"],
    ["☄️", "Meteor Storm", "All three. New daily", "/motion?g=storm"],
  ];
  const LIVE = [
    ["💬", "Talking to RoboDad", "His answers come from the server"],
    ["♟️", "Chess Daily Board", "The server checks your answer"],
    ["👴", "Professor Dad and Robo-Grandpa at full strength", "Offline they still play, a little weaker"],
    ["📖", "Dad's word coach in Tile Talk", "Offline he only checks the basics"],
    ["🗓️", "On this day with Dad", "Looked up fresh each day"],
  ];
  const card = ([i, t, s, h]) => `<li><a href="${h}"><span aria-hidden="true">${i}</span><b>${t}</b><small>${s}</small></a></li>`;
  document.getElementById("ottoShelf").innerHTML = OTTO.map(card).join("");
  document.getElementById("dadShelf").innerHTML = DAD.map(card).join("");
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
