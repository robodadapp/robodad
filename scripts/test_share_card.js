// Checks the shared "share my result" feature in static/robo-xp.js: the Share button
// shows on the results card by default, can be hidden with share:false, and the share
// card itself (shareResult) runs end to end — with and without a dad avatar, with and
// without a "say" line — without throwing, on both the Web Share path and the
// download+clipboard fallback path. Runs in plain Node with a pretend browser + canvas:
// node scripts/test_share_card.js
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = fs.readFileSync(path.join(__dirname, "..", "static", "robo-xp.js"), "utf8");
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; console.log("FAIL:", msg); } };

// A fake <canvas> 2D context: records nothing, just has to not throw and to answer
// measureText with something length-shaped so the word-wrap logic actually wraps.
function fakeCtx() {
  return {
    createRadialGradient: () => ({ addColorStop() {} }),
    save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
    fill() {}, stroke() {}, arc() {}, drawImage() {}, fillRect() {}, fillText() {},
    measureText: (s) => ({ width: String(s).length * 10 }),
    set fillStyle(v) {}, set strokeStyle(v) {}, set font(v) {}, set textAlign(v) {}, set lineWidth(v) {}, set globalAlpha(v) {},
  };
}
function fakeEl() {
  const children = [];
  let html = "";
  const e = {
    children, style: {}, dataset: {},
    get innerHTML() { return html; }, set innerHTML(v) { html = v; },
    append(c) { children.push(c); }, appendChild(c) { children.push(c); }, remove() {},
    setAttribute() {}, addEventListener() {}, removeEventListener() {},
    classList: { add() {}, remove() {}, contains: () => false },
    // only matches if the real markup actually contains the share button's own marker
    querySelector(sel) { return sel.includes('data-rxp="share"') && html.includes('data-rxp="share"') ? e._shareBtn : null; },
    getContext: () => fakeCtx(),
    toBlob(cb) { cb({ size: 1 }); },
    focus() {}, click() {},
  };
  e._shareBtn = Object.assign(fakeEl0(), { disabled: false });
  return e;
}
function fakeEl0() {
  return { style: {}, addEventListener(ev, fn) { this._onclick = fn; }, remove() {}, setAttribute() {}, focus() {}, click() { this._onclick && this._onclick(); } };
}

function boot({ canShare = false, canShareFiles = false, clipboardOk = true } = {}) {
  const el = fakeEl();
  const shareCalls = [], downloadCalls = [], flashes = [];
  const win = {
    localStorage: { getItem: () => null, setItem() {} },
    document: {
      body: { append() {} }, head: { append() {} },
      getElementById: () => null,
      createElement: (tag) => (tag === "canvas" ? Object.assign(fakeEl(), { width: 0, height: 0 }) : tag === "a" ? Object.assign(fakeEl0(), { href: "", download: "" }) : fakeEl()),
      fonts: { load: () => Promise.resolve() },
    },
    Image: class { decode() { return Promise.resolve(); } set src(v) {} },
    matchMedia: () => ({ matches: true }),
    requestAnimationFrame: () => 0, setTimeout: (fn, ms) => fn(), performance: { now: () => 0 },
    navigator: {
      canShare: canShare ? (o) => canShareFiles : undefined,
      share: (o) => { shareCalls.push(o); return Promise.resolve(); },
      clipboard: { writeText: (t) => (clipboardOk ? Promise.resolve() : Promise.reject(new Error("no"))) },
      vibrate: () => true,
    },
    URL: { createObjectURL: () => "blob:fake", revokeObjectURL() {} },
    RoboAvatars: { AVATARS: { modern: { svg: "<g></g>" } }, toneSvg: (s) => s },
  };
  win.window = win;
  vm.runInNewContext(SRC, Object.assign(win, { Math, JSON, Object, Array, String, Set, Number, Promise }));
  return { X: win.RoboXP, box: el, shareCalls, downloadCalls };
}

(async () => {
  // Share button shows by default and is wired to call shareResult without throwing (Web Share path, with a dad avatar)
  {
    const { X, box, shareCalls } = boot({ canShare: true, canShareFiles: true });
    const card = X.results(box, { title: "Perfect run!", score: 8, total: 8, xp: 42, won: true, dad: "modern", say: "Dad's speechless.", lines: ["Best streak 8"] });
    ok(!!card, "results() returns the card element");
    ok(!!card.querySelector('[data-rxp="share"]'), "share button is present by default");
    try { card._shareBtn.click(); await new Promise((r) => setTimeout(r, 0)); ok(true, "clicking Share does not throw (with dad avatar, Web Share path)"); }
    catch (e) { ok(false, "clicking Share threw: " + e.message); }
  }
  // share:false hides the button
  {
    const { X, box } = boot();
    const card = X.results(box, { title: "Run complete!", score: 3, total: 8, xp: 10, won: false, share: false });
    ok(!card.querySelector('[data-rxp="share"]'), "share:false hides the share button");
  }
  // No dad avatar, no say line, download+clipboard fallback path (no Web Share API)
  {
    const { X } = boot({ canShare: false });
    try { await X.shareResult({ title: "Out of hearts", score: 2, total: 8, xp: 4 }, X.levelOf(0)); ok(true, "shareResult runs with no dad/say, fallback download path, no throw"); }
    catch (e) { ok(false, "shareResult (fallback path) threw: " + e.message); }
  }
  // Clipboard write fails: should still not throw (falls back to a plainer flash message)
  {
    const { X } = boot({ canShare: false, clipboardOk: false });
    try { await X.shareResult({ title: "A tie!", score: 4, total: 8, xp: 6, dad: "modern" }, X.levelOf(0)); ok(true, "shareResult tolerates a failed clipboard write"); }
    catch (e) { ok(false, "shareResult (clipboard failure) threw: " + e.message); }
  }

  console.log(`${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
})();
