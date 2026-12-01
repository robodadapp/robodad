// Checks Crack Dad's Safe (static/brain.js): run with `node scripts/test_safe.js`.
// - every daily safe for the next year has exactly one code that fits its notes, and is built the same way every time
// - the week ramps: Monday's safes read easier than Saturday's on average, and Sunday is a 4-digit safe
// - building a daily safe stays quick (it runs on phones)
// - the Master Vault code has four different digits
// - the step-by-step replay ends on the right code when the notes pin it down
global.window = {}; global.document = { getElementById: () => null };
require("../static/brain.js");
const G = window.BrainGame;
let bad = 0; const fail = (m) => { bad++; console.log("FAIL", m); };
const fits = (L, len) => G._codesOf(len).filter(s => L.clues.every(([g, A, B]) => { const [x, y] = G._score(s, g); return x === A && y === B; }));
const byDay = Array.from({ length:7 }, () => []);
let slowest = 0;
for (let no = 1; no <= 380; no++) {
  const sp = G._dailySpec(no), t0 = Date.now(), L = G._dailyLock(no); slowest = Math.max(slowest, Date.now() - t0);
  const f = fits(L, sp.len);
  if (f.length !== 1 || f[0] !== L.code) fail(`safe #${no} fits ${f.length} codes`);
  if (L.code.length !== sp.len) fail(`safe #${no} has ${L.code.length} digits, expected ${sp.len}`);
  if (JSON.stringify(G._dailyLock(no)) !== JSON.stringify(L)) fail(`safe #${no} isn't the same every time`);
  if ((no - 1) % 7 === 6 && sp.len !== 4) fail(`safe #${no} is a Sunday but not 4 digits`);
  byDay[sp.wd].push(G._rateLock(L));
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
if (!(avg(byDay[0]) < avg(byDay[5]))) fail(`Monday (${avg(byDay[0]).toFixed(2)}) isn't easier than Saturday (${avg(byDay[5]).toFixed(2)})`);
if (slowest > 1500) fail(`building a daily safe took ${slowest} ms`);
for (let wk = 1; wk <= 60; wk++) { const v = G._vaultCode(wk); if (v.length !== 4 || new Set(v).size !== 4) fail(`vault week ${wk} code ${v}`); }
for (let no = 1; no <= 30; no++) {
  const sp = G._dailySpec(no), L = G._dailyLock(no);
  const steps = G._replaySteps({ len:sp.len, lock:L, tries:[], fixed:Array(sp.len).fill(false), mode:"daily" });
  if (!steps.at(-1).text.includes(L.code)) fail(`replay for safe #${no} doesn't end on ${L.code}`);
}
console.log(bad ? `${bad} problem(s)` : `All good: 380 daily safes, Mon ${avg(byDay[0]).toFixed(2)} → Sat ${avg(byDay[5]).toFixed(2)} difficulty, slowest build ${slowest} ms.`);
process.exit(bad ? 1 : 0);
