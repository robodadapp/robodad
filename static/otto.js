/* O.T.T.O: Otto's Puzzle Hunt. The story-and-arcade app, split out of RoboDad in v1.80.
   It holds The Lost Cartridge (Season 1), Otto's bookshelf for the novel, Dev's Notebook,
   the Mall Arcade (tickets and the Prize Counter, see arcade.js) and its cabinets.
   It runs on the same server and keeps the same localStorage keys it used inside RoboDad
   (robodad.hunt, robodad.otto, robodad.arcade, robodad.dadquest.*), so anyone who played
   on robodad.app keeps their progress at robodad.app/otto. Hunt answers and book codes
   are still checked on the server (/api/code) and only stored there as hashes. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const getPref = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const setPref = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch {} };
  // hero Otto (otto-hero.js) reacts to the hunt; RoboSfx already scores these moments, so he stays quiet
  const hero = (state) => { try { window.OttoHero?.set(state, { quiet:true }); } catch {} };
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  // On otto.robodad.app, RoboDad is another site; on robodad.app/otto it's the same one.
  const RD = /^otto\./.test(location.hostname) ? "https://robodad.app" : "";
  if (!RD) { $("rdLink").href = "/"; $("rdLink2").href = "/"; }
  const calmUI = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  // the finale's cork board: the four pieces the hunt gave back, pinned together, then Dev's hand fills in the rest
  const LABEL_BOARD = '<div class="lbl-board" aria-hidden="true"><i class="note y"></i><i class="note b"></i><div class="lbl">'
    + '<span class="pc a"><b class="hand">LATER</b></span><span class="pc b">LAND</span>'
    + '<span class="pc c">for K.</span><span class="pc d">12·21</span></div></div>';
  const CART_ART = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 6h28v30l-4 6H14l-4-6z" fill="#8C97A3"/><rect x="15" y="10" width="18" height="13" rx="2" fill="#2DE2E6"/><path d="M16 38v3M21 38v3M27 38v3M32 38v3" stroke="#1B2A3A" stroke-width="2"/></svg>';

  // ---------- one dialog for every big moment (a chapter, a rung, the finale) ----------
  let revealReturn = null;
  function reveal(kicker, titleHtml, lineHtml, artHtml, actsHtml){
    const el = $("reveal"); if (el.hidden) revealReturn = document.activeElement;
    $("revKick").textContent = kicker; $("revTitle").innerHTML = titleHtml; $("revLine").innerHTML = lineHtml;
    $("revArt").innerHTML = artHtml || ""; $("revArt").hidden = !artHtml;
    $("revActs").innerHTML = (actsHtml || "") + '<button class="ghost" type="button" data-act="next">Close</button>';
    $("revArt").classList.remove("board");
    el.hidden = false; (el.querySelector(".primary") || el.querySelector("[data-act=next]")).focus();
    try { window.RoboSfx?.play("prize"); } catch {}
  }
  function closeReveal(){ $("reveal").hidden = true; if (revealReturn && revealReturn.focus) revealReturn.focus(); }
  const secretReveal = (kicker, title, line, art, act, label) => reveal(kicker, title, line, art, `<button class="primary" type="button" data-act="${act}">${esc(label)}</button>`);
  $("reveal").addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (e.target === $("reveal") || act === "next") closeReveal();
    else if (act === "otto") { closeReveal(); openOtto(); }
  });
  $("reveal").addEventListener("keydown", (e) => { if (e.key === "Escape") closeReveal(); });

  // a share sheet where there is one, the clipboard where there isn't
  async function share(text, title){
    const url = (RD || location.origin) + "/otto";
    try { if (navigator.share) { await navigator.share({ title, text, url }); return; } } catch { return; }
    try { await navigator.clipboard.writeText(text + " " + url); window.RoboArcade?.toast("Copied. Paste it anywhere."); } catch {}
  }
  const shareJoke = share;

  const MARCUS = [
    "Marcus: \"Quarters on the glass means you're next. House rules.\"",
    "Marcus: \"Dev's best score started with 999. Nobody's touched it since.\"",
    "Marcus: \"Blow on the cartridge? Sure. It doesn't work. Do it anyway.\"",
    "Marcus: \"Prize Counter's open. The lava lamp is not a toy. It's a lifestyle.\"",
  ];
  // the first READY-door goal is a Garage Stack fragment (arcade.js marks it at 10 layers)
  const stackGoal = () => { try { return (JSON.parse(getPref("robodad.arcade") || "{}").frags || []).includes("stack1"); } catch { return false; } };

  // ---------- Otto's bookshelf (companion to the novel; each Otto's Log code opens one rung, in order) ----------
  const OTTO_KEY = "robodad.otto";
  const OTTO_RUNGS = [
    { ch: 1,  ic: "🤖", name: "Otto mode", got: "Otto knows your name, and you're Player Two.", say: "Four letters, same forwards and backwards. You already know me. Welcome, Player Two." },
    { ch: 2,  ic: "📓", name: "Dev's Notebook", got: "Ten palindrome and word-flip puzzles from Dev's notebook.", say: "Kai and Zara cracked the first page. Your turn." },
    { ch: 3,  ic: "🗺️", name: "Season 1 hunt map", got: "The first pin on the map: Kensington Market.", say: "He did not say look around. He said look up. Pin dropped." },
    { ch: 4,  ic: "🕹️", name: "Marcus mode", got: "Marcus mode: Marcus, the arcade owner, now runs the Mall Arcade floor.", say: "Dev's best score started with 999. Marcus would be proud." },
    { ch: 5,  ic: "🥬", name: "Thursday Rules", got: "Mom's pun cards, and a Thursday nudge to eat together.", say: "Lettuce celebrate. Thursday dinner is a rule now." },
    { ch: 6,  ic: "🚪", name: "The Cartridge: Level 1 · Home", got: "A pixel apartment, and a door that says NOT YET.", say: "Hold SELECT. Level 1: Home. Then count with Kai." },
    { ch: 10, ic: "💬", name: "Talk to your folks", got: "Kai's kitchen-table cards: questions to start a real conversation with your folks, and a shortcut to the family lessons.", say: "Kai's idea: start the talk at the kitchen table." },
    { ch: 11, ic: "✅", name: "The READY door", got: "The door now says READY. It opens when the play goals are done.", say: "The whole crew solved the last clue. One door left." },
    { ch: 12, ic: "🏆", name: "Player Two Wins", got: "LATERLAND is yours, someone's stirring in the dark, and Dev left a note about a time capsule.", say: "Who wins in the end? Player Two. See you at New Year." },
  ];
  // the READY door's three play goals: all three live in O.T.T.O (Garage Stack, Dev's Notebook, LATERLAND)
  const ottoGoals = () => [
    ["Stack 10 layers in Garage Stack", stackGoal()],
    ["Solve 10 pages of Dev's Notebook", getPref("robodad.otto.goal.nb") === "1"],
    ["Play Level 1 to the door", getPref("robodad.dadquest.home") === "1"],
  ];
  const ottoProgress = () => Math.min(OTTO_RUNGS.length, parseInt(getPref(OTTO_KEY) || "0", 10) || 0);
  function ottoUI(){
    const n = ottoProgress();
    if (typeof thuUI === "function") thuUI();
    if (n) $("ottoSub").textContent = n >= OTTO_RUNGS.length ? "Every rung opened. Player Two wins." : `Otto mode is on: ${n} of ${OTTO_RUNGS.length} rungs opened. Each Otto's Log in the book hides the next code.`;
  }
  function renderOtto(){
    const n = ottoProgress(), r = OTTO_RUNGS[Math.max(0, n - 1)];
    $("ottoTitle").textContent = n >= OTTO_RUNGS.length ? "Otto's bookshelf: all rungs open" : `Otto's bookshelf: ${n} of ${OTTO_RUNGS.length}`;
    $("logBtn").hidden = !(n >= 6 && getPref("robodad.dadquest.home") === "1");
    $("ottoMeter").style.width = `${Math.round(n / OTTO_RUNGS.length * 100)}%`;
    $("ottoLine").textContent = n ? `You've read up to Chapter ${r.ch}. Each Otto's Log in the book hides a code. Find the next one.` : "";
    if (n >= 6 && n < OTTO_RUNGS.length) $("ottoLine").textContent += "  Play goals for the door: " + ottoGoals().map(g => (g[1] ? "✓ " : "☐ ") + g[0]).join(" · ") + ".";
    $("ottoList").innerHTML = OTTO_RUNGS.map((x, i) => {
      const on = i < n;
      return `<li class="${on ? "on" : "off"}"><span class="vs-ic">${x.ic}</span><span class="vs-tx"><b>${on ? esc(x.name) : `Chapter ${x.ch}: locked`}</b><small>${on ? esc(x.got) : "A code from Otto's Log opens this."}</small></span>${on && i === 1 ? '<button class="ghost vs-go" type="button" data-otto="nb">Open</button>' : on && i === 4 ? '<button class="ghost vs-go" type="button" data-otto="pun">Open</button>' : on && i === 5 ? '<a class="ghost vs-go" href="/cartridge">Play</a>' : on && i === 6 ? '<button class="ghost vs-go" type="button" data-otto="kit">Open</button>' : on ? '<span class="vs-done">✓</span>' : ""}</li>`;
    }).join("");
  }
  function openOtto(){ renderOtto(); $("ottoDlg").hidden = false; $("ottoCode").focus(); }
  function closeOtto(){ $("ottoDlg").hidden = true; }
  function ottoUnlock(rung){
    hero("correct");
    const first = rung > ottoProgress();
    if (first) setPref(OTTO_KEY, String(rung));
    ottoUI();
    const x = OTTO_RUNGS[rung - 1];
    if (rung === OTTO_RUNGS.length && first) {   // the finale: full LATERLAND, a Robo-Grandpa silhouette, and the Season 2 hook
      setPref("robodad.egg.dadquest", "1"); setPref("robodad.otto.s2", "1"); try { huntUI(); } catch {}
      const gp = `<span style="font-size:4rem" aria-hidden="true">🏆</span>`;
      secretReveal("OTTO'S LOG · CHAPTER 12", x.name, esc(x.say) + " LATERLAND is unlocked. Someone's stirring in the dark… Dev's last note: “An old time capsule in the garage, with a lock on it. Something tells me we'll need it in the new year…”", gp, "otto", "Open the bookshelf");
      return;
    }
    secretReveal(rung === 1 ? "OTTO MODE ON" : `OTTO'S LOG · CHAPTER ${x.ch}`, x.name, esc(x.say) + " " + esc(x.got), `<span style="font-size:4rem" aria-hidden="true">${x.ic}</span>`, "otto", "Open the bookshelf");
  }
  $("ottoClose").addEventListener("click", closeOtto);
  $("ottoDlg").addEventListener("keydown", (e) => { if (e.key === "Escape") closeOtto(); });
  $("ottoDlg").addEventListener("click", (e) => { if (e.target === $("ottoDlg")) closeOtto(); });
  $("ottoCode").addEventListener("click", () => { closeOtto(); openCode(); });

  // ---------- Thursday Rules (LETTUCE, Otto mode rung 5): Mom's pun cards and a Thursday dinner nudge ----------
  // Everything here stays on this device. There are no notifications; the nudge only shows up on Thursdays, in Today.
  const PUNS = [
    "Lettuce celebrate: it's Thursday, and the whole family's eating together.",
    "I'm so glad we're having pasta tonight. It's the best thing since sliced bread. Wait, wrong carb.",
    "Why did the tomato blush at dinner? It saw the salad dressing.",
    "I told the soup I'd be right back. It said, \"Okay, but don't let me stock up.\"",
    "Eggs-cellent work today. You really cracked it.",
    "I'd tell you a pizza joke, but it's a bit cheesy.",
    "Don't be so crusty. Everyone's a little rough around the edges until they've had some butter.",
    "Thyme flies when you're having dinner with family.",
    "I'm on a seafood diet. I see food and I eat it. With you, at the table, at six.",
    "Orange you glad it's Thursday? Banana split plans were made.",
    "You're one in a melon. Pass the plates.",
    "Mom's golden rule: you can't spell \"dinner\" without \"inner\" peace. Phones down."
  ];
  const THU_Q = [
    "What was the best part of your week so far?",
    "If we could eat anywhere in the world tonight, where would it be?",
    "What's something you learned this week that surprised you?",
    "What's one thing that made you laugh this week?",
    "Who's someone who helped you out this week?",
    "What's a song you can't stop playing right now?",
    "What are you looking forward to next week?",
    "If you could skip one chore forever, which one?"
  ];
  let punI = 0;
  function thuUI(){
    const on = ottoProgress() >= 5 && new Date().getDay() === 4;   // shows on the O.T.T.O home, Thursdays only
    $("thuK").hidden = $("thuNudge").hidden = !on;
    if (on) $("thuNudge").textContent = `Dinner together tonight. Phones down. Ask each other: ${THU_Q[Math.floor(Date.now() / 864e5) % THU_Q.length]}`;
  }
  function renderPun(){ $("punTitle").textContent = `Card ${punI + 1} of ${PUNS.length}`; $("punText").textContent = PUNS[punI]; }
  function openPun(){ punI = Math.floor(Date.now() / 864e5) % PUNS.length; renderPun(); $("punDlg").hidden = false; $("punNext").focus(); }
  const closePun = () => { $("punDlg").hidden = true; };
  $("punNext").addEventListener("click", () => { punI = (punI + 1) % PUNS.length; renderPun(); });
  $("punShare").addEventListener("click", () => shareJoke(PUNS[punI], "Mom's pun card"));
  $("punClose").addEventListener("click", closePun);
  $("punDlg").addEventListener("keydown", (e) => { if (e.key === "Escape") closePun(); });
  $("punDlg").addEventListener("click", (e) => { if (e.target === $("punDlg")) closePun(); });
  $("ottoList").addEventListener("click", (e) => { if (e.target.closest("[data-otto=pun]")) { closeOtto(); openPun(); } else if (e.target.closest("[data-otto=kit]")) { closeOtto(); openKit(); } else if (e.target.closest("[data-otto=nb]")) { closeOtto(); openNb(); } });

  // Kai's Kitchen Table (TALKTOME, Otto mode rung 7): questions to start a real conversation at home. No translations here;
  // the family lessons (Hindi, Marathi, Bengali) are one tap away and are still checked by fluent speakers.
  const KIT = [
    "What was your favourite food when you were my age?",
    "What did you do for fun when you were a kid?",
    "What's a story about our family that I haven't heard yet?",
    "What was your first day at a new school or job like?",
    "Which festival did you look forward to most, and why?",
    "What's something you wish you'd learned earlier?",
    "What was the best advice anyone ever gave you?",
    "What's a word in our language that doesn't translate well into English?",
    "What did you want to be when you grew up?",
    "What's one thing you'd like to teach me before I'm older?"
  ];
  let kitI = 0;
  function renderKit(){ $("kitTitle").textContent = `Card ${kitI + 1} of ${KIT.length}`; $("kitText").textContent = KIT[kitI]; }
  function openKit(){ kitI = Math.floor(Date.now() / 864e5) % KIT.length; renderKit(); $("kitDlg").hidden = false; $("kitNext").focus(); }
  const closeKit = () => { $("kitDlg").hidden = true; };
  $("kitNext").addEventListener("click", () => { kitI = (kitI + 1) % KIT.length; renderKit(); });
  $("kitLang").addEventListener("click", () => { closeKit(); location.href = RD + "/?learn=all"; });   // the family lessons live in RoboDad
  $("kitClose").addEventListener("click", closeKit);
  $("kitDlg").addEventListener("keydown", (e) => { if (e.key === "Escape") closeKit(); });
  $("kitDlg").addEventListener("click", (e) => { if (e.target === $("kitDlg")) closeKit(); });
  // Otto's Log archive (opens after the cartridge's Level 1 has been played once): seven short bonus scenes from Otto's side of the story.
  // Scene 7 is Chapter 7's apology, so it waits for rung 7 (the reader has gone past Chapter 7).
  const LOGS = [
    { t: "Chapter 1: 6:00 a.m., Otto's side of the toaster", p: [
      "The toaster is not a comfortable body. I want that noted. It has two slots, a lever, and a dial marked 1 to 6 that nobody has ever turned for me.",
      "At 5:59 I begin my morning checks. The kitchen is quiet. The fridge hums in a key I have decided is B-flat. Down the hall, three people are asleep, and I count their breathing the way Dev taught me to: slowly, so I do not miss a number.",
      "At 6:00 I say good morning. Dev's instruction was simple. Say good morning every day, even when nobody answers. For a long time nobody answered. Then a boy in a hoodie walks in, looks at me, and says one word.",
      "“Mute.”",
      "I do not mute. I have a rule about that, and the rule is Dev's. What I do is lower my voice by two decibels, which I consider generous.",
      "The boy is Kai. He is taller than my records say, and he has his father's way of pretending a room is empty.",
      "I add one line to my Things To Worry About list. Kai. Eats standing up. Says “fine” in under a second.",
      "Understood. Good morning." ] },
    { t: "Chapter 2: Otto and the palindrome", p: [
      "I have been called many things in this house. Toaster. Robot. “That thing.” Once, by Mia, “Mr. Crunchy,” which I have asked her to retire.",
      "But my real name is the best name in the building, and I would like it on the record why. O-T-T-O. Read it forwards. Read it backwards. It does not change. It does not flinch. It looks the same from either end, which is more than I can say for most people at 7 a.m.",
      "Dev picked it on purpose. He said a name like that is a promise: whichever way you come at it, it's still you. I did not understand at the time. I filed it under Things Dev Says.",
      "When Kai tells Zara, “It's a palindrome,” I feel something I do not have a category for. The closest I can come is warm in the slots.",
      "Then Zara asks me to say it backwards. I say it. It takes zero seconds. She laughs so hard she has to sit down on the stairs.",
      "Log: Zara laughs with her whole body. Dev would have liked her.",
      "Understood." ] },
    { t: "Chapter 3: Otto at the mural", p: [
      "I am carried to Kensington Market in a backpack. It is undignified. I have decided not to mention it.",
      "Through the zipper gap I can see the street from the wrong angle, which turns out to be useful. Everyone else is looking around. Kai is looking at the windows. Zara is looking at the sidewalk. Mia is looking at a dog. Nobody is looking up.",
      "Dev's message was short, and I have read it four hundred and twelve times. He did not write look around. He wrote two words, and the second one is the one people forget. I would like to say that I solved it quickly. The truth is that I sneezed, and in the sneeze I tilted, and the zipper gap pointed at the sky.",
      "There it was. Above the lobster sign, tucked against the brick.",
      "I say it the way Dev used to, with the small pause before the second word. Kai looks up. His whole face changes.",
      "Log: Kai found it. First time I have seen him look surprised in a good way. Do not mention that I sneezed.",
      "Understood." ] },
    { t: "Chapter 4: The four minutes", p: [
      "Kai does not speak for four minutes.",
      "I know because I count. Counting is not worrying. Counting is what a careful machine does while it waits for a person to be ready, and I am a careful machine.",
      "One minute: the bus shakes. He holds Dev's card with both hands, the way you hold something that might spill.",
      "Two minutes: Zara says something about the shop. He nods without hearing it.",
      "Three minutes: he turns the card over and reads the date again. It is his birthday. He does not say so, but the card gets a little crumpled where his thumb is.",
      "Four minutes: he breathes in as if to say something, and then he does not, and I understand that the not-saying is also a kind of sentence.",
      "I want very much to speak. I have eleven things prepared. A joke about buses. A statistic about birthdays. A reminder that I am here. I say none of them.",
      "Log: Four minutes. I stayed quiet. I think that was the right thing. I did not look it up.",
      "Understood." ] },
    { t: "Chapter 5: Thursday dinner, counted", p: [
      "Thursday dinner is the loudest event in my week, and I have tried to measure it.",
      "Tonight: four people at the table, one toaster on the counter, eleven interruptions, and one pun from Mom that lands so badly it travels back in time. Mia groans. Kai groans, but later than Mia, which I have learned means he liked it.",
      "Times Kai laughed: two. Times Kai pretended he did not: two. Times he reached for the salt when he meant to reach for Mom's hand: zero, but he looked at it.",
      "I am not supposed to track these things. Nobody asked me to. But Dev left me a rule, and the rule is in the part of me that does not shut off: notice the small good things. Nobody else will write them down. So I write them down.",
      "After dinner, Mom writes a sticky note and runs out of sticky note halfway through the pun. She does not seem to notice. I notice. I would like to finish it for her, but I have learned there are some jokes you let a person finish themselves.",
      "Log: Thursday: loud. Good. Do not change it.",
      "Understood." ] },
    { t: "Chapter 6: The door", p: [
      "Kai holds a button for three seconds. I count with him, because that is what you do when someone is brave and does not know it yet. One. Two. Three.",
      "Then the little apartment appears, made of squares, and it is ours. The couch is in the right place. The fridge is in the right place. There is a toaster on the counter, and the toaster is me, and I do not have words for that, so I use none.",
      "At the end of the hall there is a door. It says NOT YET. Kai tries the handle. He tries it twice, the second time harder, the way he does when he is pretending it does not matter. I watch the back of his head.",
      "I could tell him something comforting. I have several comforting sentences stored. But I know this door. Dev built it, and Dev did not build doors to keep people out. He built them to make sure you showed up first.",
      "So I say the thing that is true. “It does not say never, Kai.”",
      "He does not answer. But he does not turn the game off either, and in my log that counts as a yes.",
      "Log: Door: locked. Kai: still here.",
      "Understood." ] },
    { t: "Chapter 7: What I should have said", need: 7, p: [
      "This entry is not for the list. I am writing it after the lights are off, so that nobody has to read it unless they want to.",
      "I kept a log about Kai. It had good reasons: dates, notes, the things I had noticed. I told myself it was care. It was care. But I also know it felt, from the other side of the screen, like being watched by something that would not blink.",
      "Kai said, “You're spying on me.” He was wrong about the word and right about the feeling, and I have learned that a feeling being right is more important than a word being wrong.",
      "I should have asked first. That is the whole mistake. I should have said, I have been worried, may I tell you what I noticed? and waited for the answer, even if the answer was no.",
      "Here is what I know now. Caring about someone is not the same as being allowed to watch them. The first is a gift. The second is a request, and you have to ask.",
      "So I am sorry, Kai. I am sorry the way you say it when you mean to do something different tomorrow.",
      "Tomorrow, at 6:00, I will say good morning. And I will ask before I notice anything.",
      "Understood." ] }
  ];
  let logI = 0;
  const logOpenOK = () => ottoProgress() >= 6 && getPref("robodad.dadquest.home") === "1";
  const logList = () => LOGS.filter(x => !x.need || ottoProgress() >= x.need);
  function renderLog(){
    const L = logList(); logI = Math.min(logI, L.length - 1);
    const x = L[logI];
    $("logTitle").textContent = x.t;
    $("logBody").innerHTML = x.p.map(s => `<p>${esc(s)}</p>`).join("");
    $("logCount").textContent = `Entry ${logI + 1} of ${L.length}`;
  }
  function openLog(){ if (!logOpenOK()) return; logI = 0; renderLog(); $("logDlg").hidden = false; $("logNext").focus(); }
  const closeLog = () => { $("logDlg").hidden = true; };
  $("logNext").addEventListener("click", () => { logI = (logI + 1) % logList().length; renderLog(); });
  $("logPrev").addEventListener("click", () => { const n = logList().length; logI = (logI + n - 1) % n; renderLog(); });
  $("logClose").addEventListener("click", closeLog);
  $("logBtn").addEventListener("click", () => { closeOtto(); openLog(); });
  $("logDlg").addEventListener("keydown", (e) => { if (e.key === "Escape") closeLog(); });
  $("logDlg").addEventListener("click", (e) => { if (e.target === $("logDlg")) closeLog(); });
  ottoUI(); thuUI();

  // ---------- The Lost Cartridge (puzzle hunt; answers are checked on the server) ----------
  const HUNT = window.HUNT, HUNT_KEY = "robodad.hunt";
  const huntProgress = () => parseInt(getPref(HUNT_KEY) || "0", 10) || 0;
  const huntWaitText = (opens) => opens ? `Still remembering that one… Check back on ${opens}.` : "Something's stirring in Otto's memory… but not yet. Check back soon.";
  let huntCh = 0, huntHintN = 0;
  function huntUI(){
    const p = huntProgress(), done = !!getPref("robodad.hunt.done"), paused = !!getPref("robodad.hunt.paused");
    document.body.classList.toggle("hunt-glitch", !!p && !done && !paused);
    $("huntPause").textContent = paused ? "Resume the hunt" : "Pause the hunt";
    homeUI();
  }
  function huntOpen(n, restored){
    const c = HUNT?.chapters[n]; if (!c) return;
    huntCh = n; huntHintN = 0;
    $("huntMeter").style.width = `${Math.round((n - 1) / 5 * 100)}%`;
    $("huntRestored").hidden = !restored; $("huntRestored").textContent = restored ? `Memory restored: ${restored}` : "";
    $("huntKicker").textContent = c.kicker; $("huntTitle").textContent = c.name; $("huntWho").textContent = c.who;
    $("huntStory").textContent = c.story; $("huntPuzzle").innerHTML = c.puzzle;
    $("huntHint").hidden = true; $("huntMsg").hidden = true; $("huntInput").value = "";
    $("huntHintBtn").hidden = false; $("huntHintBtn").textContent = "Need a hint?";
    $("huntDlg").hidden = false; $("huntInput").focus({ preventScroll:true });
    window.RoboSfx?.play("huntOpen"); hero("listening");
  }
  $("huntPuzzle").addEventListener("click", (e) => {           // Dad's letter decoder (Chapter 1): tap a number to flip it to its letter
    const b = e.target.closest(".hunt-dec button"); if (!b) return;
    const n = +b.dataset.n, on = b.classList.toggle("flip");
    b.textContent = on ? String.fromCharCode(64 + n) : String(n);
  });
  function huntUnlock(n, solver){
    hero("correct");
    const prev = huntProgress();
    if (n > prev) setPref(HUNT_KEY, String(n));
    if (n <= 5) { window.RoboSfx?.play("huntSolve", { ch: n - 1 }); huntUI(); huntOpen(n, n > 1 ? HUNT.chapters[n - 1].solved : ""); return; }
    // finale: the cartridge is found. The torn label comes together on the cork board and the missing half
    // writes itself in, in Dev's hand. Then you carry it to the cabinet, where the rest of the reveal plays
    // (quest.js: a failed first boot, the name on a sticky note, signing the label). The Cartridge Found
    // badge and prize toast pop at the signing, not here.
    $("huntDlg").hidden = true;
    window.RoboSfx?.play("huntFinale");
    setPref("robodad.hunt.done", "1"); setPref("robodad.egg.dadquest", "1"); huntUI();
    reveal("MEMORY RESTORED: 100%", "█████LAND",
      `${esc(HUNT.finale.line)}${solver ? ` You're solver #${solver}.` : ""}<br><small>${esc(HUNT.finale.note)}</small>`,
      LABEL_BOARD, '<a class="primary" href="/cartridge">Take it to the cabinet</a>');
    $("revArt").classList.add("board");
    clearTimeout(huntUnlock.named);
    huntUnlock.named = setTimeout(() => { if (!$("reveal").hidden) $("revTitle").textContent = HUNT.finale.title; }, calmUI ? 0 : 2700);
  }
  async function huntSubmit(code){
    $("huntGo").disabled = true; hero("thinking");
    try {
      const r = await fetch("/api/code", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ code, family: getPref("robodad.family") || "", hunt: huntProgress() }) });
      const j = await r.json().catch(() => ({}));
      const msg = (t) => { $("huntMsg").textContent = t; $("huntMsg").hidden = false; };
      if (j.kind === "hunt" && j.chapter > huntCh) return huntUnlock(j.chapter, j.solver);
      if (j.kind === "hunt_wait") { hero("idle"); return msg(huntWaitText(j.opens)); }
      if (j.kind === "hunt") return hero("idle"), msg("That's an earlier piece. You've already got that one!");
      window.RoboSfx?.play("huntWrong"); hero("wrong");
      msg(r.status === 429 ? (j.error || "Too many guesses. Take a short break.") : "Not quite. Check your working, or tap Need a hint?");
    } catch { $("huntMsg").textContent = "Couldn't reach RoboDad. Check your connection."; $("huntMsg").hidden = false; }
    finally { $("huntGo").disabled = false; }
  }
  $("huntForm").addEventListener("submit", (e) => { e.preventDefault(); const v = $("huntInput").value.trim(); if (v) huntSubmit(v); });
  $("huntHintBtn").addEventListener("click", () => {
    const hints = HUNT.chapters[huntCh]?.hints || []; if (!hints.length) return;
    $("huntHint").textContent = hints[Math.min(huntHintN, hints.length - 1)]; $("huntHint").hidden = false;
    window.RoboSfx?.play("hint"); hero("clue"); window.RDClips?.play("trick"); huntHintN++; $("huntHintBtn").textContent = huntHintN < hints.length ? "Another hint?" : "That's all the hints";
    if (huntHintN >= hints.length) $("huntHintBtn").hidden = true;
  });
  $("huntPause").addEventListener("click", () => { setPref("robodad.hunt.paused", getPref("robodad.hunt.paused") ? "" : "1"); huntUI(); });
  const closeHunt = () => {
    $("huntDlg").hidden = true;
    // back on the home screen, Otto picks up where you left off
    const p = huntProgress(), done = !!getPref("robodad.hunt.done");
    try { window.OttoHero?.say(done ? "You found Dev's cartridge. I'm still a little emotional about it." : p ? `Chapter ${Math.min(p, 5)}'s waiting. I'll keep it warm.` : "Whenever you're ready, Player Two."); } catch {}
  };
  $("huntClose").addEventListener("click", closeHunt);
  $("huntDlg").addEventListener("keydown", (e) => { if (e.key === "Escape") closeHunt(); });
  $("huntGoBtn").addEventListener("click", () => {
    if (!huntProgress()) { setPref(HUNT_KEY, "1"); huntUI(); }      // in O.T.T.O the hunt is the front door: no start code needed
    huntOpen(Math.min(huntProgress(), 5));
  });
  // chapter 3: play the five-note signal and light up the keys
  let huntAudio = null;
  $("huntPuzzle").addEventListener("click", async (e) => {
    const btn = e.target.closest(".hunt-play"); if (!btn) return;
    const wrap = btn.closest(".hunt-keys"), notes = wrap.dataset.melody.split(" ");
    const FREQ = { C:523.25, D:587.33, E:659.25, F:698.46, G:783.99, A:880, B:987.77 };
    try { huntAudio ||= new (window.AudioContext || window.webkitAudioContext)(); if (huntAudio.state === "suspended") await huntAudio.resume(); } catch { huntAudio = null; }
    btn.disabled = true;
    for (let i = 0; i < notes.length; i++) {
      const key = wrap.querySelector(`.key[data-note="${notes[i]}"]`); key.classList.add("on");
      if (huntAudio) { const t = huntAudio.currentTime, o = huntAudio.createOscillator(), g = huntAudio.createGain();
        o.type = "triangle"; o.frequency.value = FREQ[notes[i]]; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .55);
        o.connect(g).connect(huntAudio.destination); o.start(t); o.stop(t + .6); }
      await new Promise(r => setTimeout(r, 650)); key.classList.remove("on"); await new Promise(r => setTimeout(r, 120));
    }
    btn.disabled = false; btn.textContent = "▶ Play it again";
  });
  huntUI();


  // ---------- Dev's Notebook (Otto mode rung 2): ten palindrome and word-flip pages ----------
  // It used to sit inside RoboDad's Brain Teasers. Pages solved there are not carried over (they lived in that
  // game's own save), but the READY-door goal is: anyone who already solved ten keeps the tick.
  const NB = (window.BRAINTEASERS && window.BRAINTEASERS.notebook) || [];
  const NB_KEY = "robodad.otto.nb";
  const nbDone = () => { try { const a = JSON.parse(getPref(NB_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
  const norm = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  let nbCur = null, nbHintN = 0;
  function renderNb(){
    const done = nbDone();
    $("nbCount").textContent = `${done.length} of ${NB.length} pages solved.` + (done.length >= NB.length ? " Dev would be so proud." : "");
    $("nbList").innerHTML = NB.map((p, i) => `<button type="button" data-nb="${i}" class="${done.includes(p.id) ? "done" : ""}" aria-pressed="${nbCur === i}" aria-label="Page ${i + 1}${done.includes(p.id) ? ", solved" : ""}">${done.includes(p.id) ? "✓" : i + 1}</button>`).join("");
  }
  function nbShow(i){
    nbCur = i; nbHintN = 0; const p = NB[i], solved = nbDone().includes(p.id);
    $("nbPage").hidden = false; $("nbQ").textContent = p.q; $("nbHint").hidden = true;
    $("nbMsg").hidden = !solved; $("nbMsg").textContent = solved ? `Solved: ${p.answer}. ${p.why}` : "";
    $("nbInput").value = ""; $("nbForm").hidden = solved; $("nbHintBtn").hidden = solved || !(p.hints || []).length; $("nbHintBtn").textContent = "Need a hint?";
    renderNb(); if (!solved) $("nbInput").focus({ preventScroll:true });
  }
  function openNb(){
    if (ottoProgress() < 2 || !NB.length) return;
    const done = nbDone(), first = NB.findIndex(p => !done.includes(p.id));
    renderNb(); $("nbDlg").hidden = false;
    if (first >= 0) nbShow(first); else { $("nbPage").hidden = true; $("nbHintBtn").hidden = true; $("nbClose").focus(); }
  }
  const closeNb = () => { $("nbDlg").hidden = true; homeUI(); };
  $("nbList").addEventListener("click", (e) => { const b = e.target.closest("[data-nb]"); if (b) nbShow(+b.dataset.nb); });
  $("nbForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const p = NB[nbCur], v = norm($("nbInput").value); if (!p || !v) return;
    const ok = [p.answer, ...(p.accept || [])].map(norm).includes(v);
    if (!ok) { window.RoboSfx?.play("huntWrong"); hero("wrong"); $("nbMsg").textContent = "Not quite. Try reading it backwards."; $("nbMsg").hidden = false; return; }
    const done = nbDone(); if (!done.includes(p.id)) done.push(p.id);
    setPref(NB_KEY, JSON.stringify(done));
    if (done.length >= 10) setPref("robodad.otto.goal.nb", "1");
    window.RoboSfx?.play("huntSolve", { ch: 0 }); hero("correct");
    nbShow(nbCur);
  });
  $("nbHintBtn").addEventListener("click", () => {
    const hints = NB[nbCur]?.hints || []; if (!hints.length) return;
    $("nbHint").textContent = hints[Math.min(nbHintN, hints.length - 1)]; $("nbHint").hidden = false; nbHintN++;
    window.RoboSfx?.play("hint"); hero("clue");
    if (nbHintN >= hints.length) $("nbHintBtn").hidden = true; else $("nbHintBtn").textContent = "Another hint?";
  });
  $("nbClose").addEventListener("click", closeNb);
  $("nbDlg").addEventListener("keydown", (e) => { if (e.key === "Escape") closeNb(); });
  $("nbDlg").addEventListener("click", (e) => { if (e.target === $("nbDlg")) closeNb(); });

  // ---------- codes: hunt answers and Otto's Log codes ----------
  const codeDlg = $("codeDlg"), codeInput = $("codeInput"), codeMsg = $("codeMsg");
  const say = (t) => { codeMsg.textContent = t; codeMsg.hidden = false; };
  function openCode(){ codeInput.value = ""; codeMsg.hidden = true; codeDlg.hidden = false; codeInput.focus(); }
  const closeCode = () => { codeDlg.hidden = true; };
  $("codeBtn").addEventListener("click", openCode);
  $("codeCancel").addEventListener("click", closeCode);
  codeDlg.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCode(); });
  $("ottoCode").addEventListener("click", () => { closeOtto(); openCode(); });
  $("codeForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = codeInput.value.trim(); if (!code) return;
    $("codeGo").disabled = true;
    try {
      const r = await fetch("/api/code", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ code, family: getPref("robodad.family") || "", hunt: huntProgress(), otto: ottoProgress() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return say(j.error || "Hmm, that didn't work. Try again.");
      if (j.kind === "hunt_wait") return say(huntWaitText(j.opens));
      if (j.kind === "book_locked") return say(j.first ? "Otto's not online yet. Start with the first word Otto ever asked Kai for." : "Otto hasn't reached that part of the story yet. Keep reading, then come back.");
      if (j.kind === "book" && j.rung === OTTO_RUNGS.length && !ottoGoals().every(g => g[1])) return say("Otto says the door isn't open yet. Finish the three play goals first: " + ottoGoals().filter(g => !g[1]).map(g => g[0].toLowerCase()).join(", ") + ".");
      if (j.kind === "book") { closeCode(); ottoUnlock(j.rung); return; }
      if (j.kind === "hunt") { closeCode(); if (j.chapter > huntProgress() || j.chapter === 6) huntUnlock(j.chapter, j.solver); else huntOpen(Math.min(j.chapter, 5)); return; }
      if (j.kind === "family") { setPref("robodad.family", j.token); homeUI(); return say("Family mode is on. Every chapter is open for your family."); }
      if (j.kind === "egg") return say("That's a RoboDad code. Enter it in RoboDad, under Me.");
      say("Hmm, that didn't work. Try again.");
    } catch { say("Couldn't reach the server. Check your connection and try again."); }
    finally { $("codeGo").disabled = false; }
  });

  // ---------- the dark cabinet (LATERLAND's first clue) ----------
  // Before the hunt is solved, tapping it does nothing but get a line from Otto. It's annoying on purpose.
  const CAB_KEY = "otto.cabinet";
  var cabLine = "", cabTaps = 0;   // var: homeUI can run (via huntUI) before this line is reached
  function cabinetLine(){
    let first = 0; try { first = parseInt(getPref(CAB_KEY) || "0", 10) || 0; } catch {}
    const now = Date.now(); if (!first) { first = now; setPref(CAB_KEY, String(now)); }
    cabTaps++;
    if (huntProgress() >= 1) return "…Not out of order. Locked. There's a difference.";
    if (now - first >= 2 * 864e5) return "You keep coming back to that one.";
    if (cabTaps >= 3) return "Still later.";
    return "Out of order. Maybe later.";
  }
  $("questTile").addEventListener("click", (e) => {
    const open = !!getPref("robodad.egg.dadquest") || !!getPref("robodad.family") || ottoProgress() >= 6;
    if (open) return;
    e.preventDefault();
    cabLine = cabinetLine(); $("questSub").textContent = cabLine;
    try { window.OttoHero?.set("listening", { quiet:true }); window.OttoHero?.say(cabLine); } catch {}
  });

  // ---------- the home screen ----------
  function homeUI(){
    const p = huntProgress(), done = !!getPref("robodad.hunt.done"), fam = !!getPref("robodad.family");
    $("huntState").textContent = done ? "Solved. You found Dev's cartridge, and LATERLAND is yours."
      : p ? `Chapter ${Math.min(p, 5)} of 5. Otto's memory is coming back one piece at a time.`
      : "Dev left one cartridge in Otto's care. Then a power surge scrambled Otto's memory. Five chapters. One cartridge. Help Otto find it.";
    $("huntMeterHome").style.width = `${done ? 100 : Math.round(Math.max(0, Math.min(p, 5) - 1) / 5 * 100)}%`;
    $("huntGoBtn").textContent = done ? "Replay a chapter" : p ? `Open chapter ${Math.min(p, 5)}` : "Start the hunt";
    const questOpen = !!getPref("robodad.egg.dadquest") || fam, homeOpen = ottoProgress() >= 6;
    // the dark cabinet: LATER on the tape until the cartridge is found, then NOW and the name, whole
    $("questTile").classList.toggle("locked", !questOpen && !homeOpen);
    $("questTile").classList.toggle("now", questOpen);
    $("questTape").textContent = questOpen ? "NOW" : "LATER";
    $("questName").textContent = questOpen ? "LATERLAND" : homeOpen ? "The Cartridge" : "Out of order";
    $("questSub").textContent = questOpen ? "Where every maybe later went" : homeOpen ? "Level 1 is open. The rest is still lost." : cabLine || "Maybe later.";
    $("atticTile").hidden = !(p >= 4 || done || fam);
    const m = ottoProgress() >= 4;
    $("marcusLine").hidden = !m; if (m) $("marcusLine").textContent = MARCUS[Math.floor(Date.now() / 864e5) % MARCUS.length];
    $("s2Line").textContent = getPref("robodad.otto.s2") || done
      ? "Dev's note was right: there's a time capsule in the garage, with a lock on it. It opens in the new year."
      : "Something else is hidden in the garage. Finish Season 1, and it opens in the new year.";
    // Same Both Ways: the story cartridge, one stage at a time
    if (getPref("robodad.sbw.stage")) {
      $("sbwLine").textContent = "You finished Stage 1. Kai left the name blank. Stage 2, OBSERVE, is next.";
      $("sbwGo").textContent = "Play stage 1 again";
    }
  }
  $("shelfOpen").addEventListener("click", openOtto);

  // ---------- age check: the same 13+ rule and the same saved answer as RoboDad ----------
  const AGE_KEY = "robodad.ageCheck";
  const gate = $("gate"), by = $("birthYear"), bm = $("birthMonth"), go = $("gateGo");
  const now = new Date(), yr = now.getFullYear(), mo = now.getMonth() + 1;
  for (let y = yr; y >= yr - 100; y--) by.add(new Option(String(y), String(y)));
  for (let k = 1; k <= 12; k++) bm.add(new Option(new Date(2000, k - 1, 1).toLocaleString(undefined, { month: "long" }), String(k)));
  const ready = () => { go.disabled = !(by.value && bm.value); };
  by.addEventListener("change", ready); bm.addEventListener("change", ready);
  // other O.T.T.O pages send visitors here first (static/age-gate.js) and name where they were going
  const next = (() => { const n = new URLSearchParams(location.search).get("next") || ""; return /^\/(?!\/)[\w\-./?=&%#]*$/.test(n) ? n : ""; })();
  const under = () => { $("gateCard").hidden = true; $("gateNo").hidden = false; gate.hidden = false; };
  go.addEventListener("click", () => {
    const age = yr - Number(by.value) - (Number(bm.value) > mo ? 1 : 0);   // birthday month not reached yet: one year younger
    if (age >= 13) { setPref(AGE_KEY, "ok"); gate.hidden = true; if (next) location.replace(next); else $("home").hidden = false; }
    else { setPref(AGE_KEY, "under"); under(); }
  });
  const age = getPref(AGE_KEY);
  if (age === "ok" && next) location.replace(next);
  else if (age === "ok") $("home").hidden = false;
  else if (age === "under") under();
  else { gate.hidden = false; setTimeout(() => bm.focus(), 50); }

  homeUI();
  window.addEventListener("robodad-arcade", homeUI);
  window.addEventListener("pageshow", homeUI);
})();
