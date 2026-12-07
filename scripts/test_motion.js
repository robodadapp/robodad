// RoboDad motion games: every deck builds, every question has exactly one right answer among
// distinct options, an explanation, and enough questions for a full run.
// Loads the real content files and static/motion.js against a tiny fake page. Run: node scripts/test_motion.js
"use strict";
const path = require("path");
const S = (f) => path.join(__dirname, "..", "static", f);

// a fake element that accepts anything the game does to it at load time
const fake = () => new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "dataset" || k === "style" ? {} : k === "getBoundingClientRect" ? () => ({ width: 360, height: 480, left: 0, top: 0 }) : fake()),
  set: () => true,
  apply: () => fake(),
});
global.window = global;
global.document = { getElementById: () => fake(), addEventListener() {}, documentElement: fake(), hidden: false, title: "" };
global.location = { search: "" };
global.localStorage = { getItem: () => null, setItem() {} };
global.matchMedia = () => ({ matches: false });
global.requestAnimationFrame = () => 0;
global.performance = { now: () => 0 };
global.getComputedStyle = () => ({ getPropertyValue: () => "" });

["grammar.js", "vocab.js", "maths.js", "lessons.js", "motion.js"].forEach((f) => require(S(f)));

let failed = 0, checked = 0;
const check = (ok, msg) => { checked++; if (!ok) { failed++; console.log("FAIL", msg); } };
const M = window.__motion;
check(M && M.decks, "motion.js exposes its decks");

const runs = {
  sort: [[]], lanes: [[]], warp: [[]], dash: [[]],
  words: [["easy"], ["medium"], ["hard"]],
  maths: [["all"], ["7"], ["8"], ["910"]],
  phrase: [["fr"], ["es"], ["hi"], ["mr"], ["bn"]],
  storm: [[]],
};
// the blast games check their own shapes: a word to spell, a phrase to build, four answers to defend
const shape = {
  spell: (q, where) => {
    check(/^[a-z]+$/.test(q.word), `${where}: spells a plain lowercase word (${q.word})`);
    check(q.opts.length === 1 && q.opts[0] === q.word && q.ok === 0, `${where}: the answer is the word`);
  },
  build: (q, where) => {
    check(q.tokens.length >= 2 && q.tokens.length <= 6, `${where}: 2 to 6 words (${q.tokens.join(" | ")})`);
    check(q.tokens.every((w) => /[\p{L}\p{N}]/u.test(w) && !/[.,!?¡¿;:]$/.test(w)), `${where}: no bare punctuation on a meteor (${q.tokens.join(" | ")})`);
    check(q.decoys.length >= 1 && q.decoys.length <= 2, `${where}: one or two decoys`);
    const mine = new Set(q.tokens.map((w) => w.toLowerCase()));
    check(q.decoys.every((w) => !mine.has(w.toLowerCase())), `${where}: no decoy is also in the phrase (${q.decoys.join(" | ")})`);
    check(new Set(q.decoys.map((w) => w.toLowerCase())).size === q.decoys.length, `${where}: decoys differ`);
    check(q.opts.length === 1 && q.opts[0] === q.full && q.say && q.say.text, `${where}: the answer is the whole phrase, read aloud`);
  },
  defend: (q, where) => check(q.opts.length === 4, `${where}: four answers fall, three to shoot`),
};
for (const [k, argsList] of Object.entries(runs)) {
  const g = M.GAMES[k];
  check(!!g, `game ${k} exists`);
  for (const args of argsList) {
    for (let rep = 0; rep < 5; rep++) {         // decks are shuffled: build a few times
      const deck = M.decks[k](...args), tag = `${k}${args.length ? "/" + args[0] : ""}`;
      if (rep === 0) check(deck.length >= g.n, `${tag}: ${deck.length} questions for a run of ${g.n}`);
      deck.forEach((q, i) => {
        const where = `${tag} #${i} "${String(q.q).slice(0, 40)}"`;
        if (q.kind) {
          check(!!shape[q.kind], `${where}: known kind ${q.kind}`);
          shape[q.kind]?.(q, where);
          check(typeof q.why === "string" && q.why.length > 3 && typeof q.live === "string", `${where}: has an explanation and a screen-reader line`);
          if (q.kind !== "defend") return;
        }
        check(Array.isArray(q.opts) && q.opts.length >= 2 && q.opts.length <= 4, `${where}: 2 to 4 options`);
        check(new Set(q.opts.map((o) => String(o).toLowerCase())).size === q.opts.length, `${where}: options are distinct (${q.opts.join(" | ")})`);
        check(Number.isInteger(q.ok) && q.ok >= 0 && q.ok < q.opts.length, `${where}: right answer is one of the options`);
        check(typeof q.why === "string" && q.why.length > 3, `${where}: has an explanation`);
        check(typeof q.q === "string" && q.q.length > 0, `${where}: has a prompt`);
        if (g.mech === "lanes") check(q.opts.length === (k === "dash" ? 2 : 3), `${where}: lane count`);
        if (q.sub) check(q.sub.length === q.opts.length, `${where}: one script line per option`);
      });
    }
  }
}
// Meteor Storm: three of each kind, in turn, and the same run all day
{
  const a = M.decks.storm(), b = M.decks.storm();
  check(a.length === 12 && ["spell", "defend", "build"].every((k) => a.filter((q) => q.kind === k).length === 4), "storm: four of each kind");
  check(a.every((q, i) => q.kind === ["spell", "defend", "build"][i % 3]), "storm: kinds take turns");
  check(JSON.stringify(a.map((q) => q.q)) === JSON.stringify(b.map((q) => q.q)), "storm: the same run twice in one day");
  const r1 = Math.random(), r2 = Math.random();
  check(r1 !== r2, "storm: Math.random is put back after the seeded build");
}
// the content the decks lean on: wrong answers really are wrong
const G = window.GRAMMAR;
G.FINISH.forEach(([t, ok, no]) => check(!no.includes(ok), `Finish the analogy "${t}": right answer isn't also listed as wrong`));
G.PAIRS.forEach((p) => check(p.s[0] !== p.s[1] && (p.ok === 0 || p.ok === 1), `Tense pair "${p.q}"`));
window.VOCAB.DUEL.forEach((d) => d.u.forEach((u) => check(!u.no.includes(u.ok), `Vocab upgrade "${u.ctx}"`)));
window.MATHS.topics.forEach((t) => t.quiz.forEach((x) => check(!x.no.includes(x.ok), `Maths "${x.q}"`)));

console.log(`\n${checked} checks, ${failed} failed.`);
process.exit(failed ? 1 : 0);
