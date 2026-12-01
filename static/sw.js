// RoboDad service worker: makes the site installable and keeps it working when
// the free server is asleep or the phone is offline.
// Pages and app files are fetched fresh from the network first, so a new
// version shows up on the next open. If the network is slow (the free server
// waking up) or missing, the saved copy is used instead. Chat requests always
// go to the network.
const CACHE = "robodad-v156";
const SHELL = ["/", "/privacy", "/changelog", "/manifest.webmanifest", "/static/favicon.svg", "/static/radio.js", "/static/sfx.js", "/static/words.js", "/static/vocab.js", "/static/grammar.js", "/static/tiles-badges.js", "/static/glowup.js", "/static/tenses.js", "/static/lessons.js", "/static/maths.js", "/static/avatars.js", "/static/dad-clips.js", "/static/hunt.js", "/static/brainteasers.js", "/static/brain.js", "/static/robo-xp.js", "/static/play-hub.js", "/static/chess-engine.js", "/static/chess-worker.js", "/static/chess-puzzles.js", "/static/sleep.js", "/static/quest.js", "/static/arcade.js", "/static/stack.js", "/static/remote.js", "/static/otto.js", "/static/otto-icon.svg", "/static/otto-icon-192.png", "/static/icon-192.png", "/static/icon-512.png"];
const PAGES = ["/", "/otto", "/privacy", "/terms", "/testers", "/changelog", "/parents", "/learn", "/quest", "/attic", "/chess", "/tiles", "/stack", "/remote"];
const WAIT_MS = 3500;   // how long to wait for the network before using the saved copy

// O.T.T.O's own address (otto.robodad.app) doesn't use this worker. Anyone who opened that address
// before the split got RoboDad's worker there, and its saved copy of "/" is the RoboDad home, which
// it would keep showing while the free server wakes up. On that address the worker clears its saved
// copies, removes itself and reloads open tabs so they get the O.T.T.O home from the server.
const OTTO_HOST = /^otto\./i.test(self.location.hostname);
if (OTTO_HOST) {
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (e) => {
    e.waitUntil((async () => {
      await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
      await self.registration.unregister();
      const tabs = await self.clients.matchAll({ type: "window" });
      tabs.forEach((c) => c.navigate(c.url).catch(() => {}));
    })());
  });
}

self.addEventListener("install", (e) => {
  if (OTTO_HOST) return;
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  if (OTTO_HOST) return;
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (OTTO_HOST) return;                                             // straight to the network
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET") return;                                   // chat, feedback
  const same = url.origin === location.origin;
  if (same && (url.pathname.startsWith("/api/") || url.pathname === "/health" || url.pathname === "/sw.js" || url.pathname.startsWith("/go/") || url.pathname.startsWith("/learn/"))) return;

  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!same && !isFont) return;

  if (isFont) {                                                       // fonts never change: saved copy first
    e.respondWith(caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req); if (hit) return hit;
      const res = await fetch(req); if (res.ok || res.type === "opaque") cache.put(req, res.clone()); return res;
    }));
    return;
  }

  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (req.mode === "navigate" && !PAGES.includes(path)) return;
  const key = req.mode === "navigate" ? path : url.pathname;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = (req.mode === "navigate" ? fetch(req) : fetch(url.pathname + url.search, { cache: "no-cache" }))
      .then((res) => { if (res.ok) cache.put(key, res.clone()); return res; });
    const quick = await Promise.race([net.catch(() => null), new Promise((r) => setTimeout(r, WAIT_MS, null))]);
    if (quick) return quick;
    return (await cache.match(key)) || net;
  })());
});
