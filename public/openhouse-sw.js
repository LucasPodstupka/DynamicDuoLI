// Service worker for the iPad open house sign-in (/openhouse only).
// Lets the page open and run with no Wi-Fi. Registered from OpenHouseKiosk.js with scope "/openhouse",
// so it never controls the rest of the site. API calls (/api/*) are never cached.
const VERSION = "v3";
const CACHE = "ddli-openhouse-" + VERSION;
const PAGE = "/openhouse";

self.addEventListener("install", () => { self.skipWaiting(); });

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("ddli-openhouse-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const ok = (res) => res && (res.ok || res.type === "opaque");
const isOpenhousePage = (url) => url.origin === self.location.origin && (url.pathname === PAGE || url.pathname === PAGE + "/");

// Store the page under one key so any query string (?listing=...) opens the same saved copy offline.
async function putPage(res) {
  if (!ok(res) || res.redirected) return;
  const c = await caches.open(CACHE);
  await c.put(PAGE, res.clone());
}

async function cacheUrls(urls) {
  const c = await caches.open(CACHE);
  let n = 0;
  await Promise.all((urls || []).map(async (u) => {
    try {
      const url = new URL(u, self.location.origin);
      if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
      const res = await fetch(url.href, { credentials: "same-origin" });
      if (!ok(res)) return;
      if (isOpenhousePage(url)) await c.put(PAGE, res); else await c.put(url.href, res);
      n++;
    } catch {}
  }));
  return n;
}

async function isReady() {
  const c = await caches.open(CACHE);
  if (!(await c.match(PAGE))) return false;
  const keys = await c.keys();
  return keys.some((r) => new URL(r.url).pathname.startsWith("/_next/static/") && r.url.endsWith(".js"));
}

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type === "CACHE_URLS") {
    event.waitUntil((async () => {
      await cacheUrls(d.urls);
      const ready = await isReady();
      if (event.source) event.source.postMessage({ type: "CACHED", ready });
    })());
  } else if (d.type === "CHECK_READY") {
    event.waitUntil((async () => {
      const ready = await isReady();
      if (event.source) event.source.postMessage({ type: "CACHED", ready });
    })());
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // always network

  // The sign-in page itself (any query string): network first, fall back to the saved copy.
  if (isOpenhousePage(url) && (req.mode === "navigate" || req.headers.get("rsc") === "1")) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (req.mode === "navigate") event.waitUntil(putPage(res.clone()));
        return res;
      } catch {
        const c = await caches.open(CACHE);
        const hit = await c.match(PAGE);
        if (hit) return hit;
        return new Response("<!doctype html><meta name=viewport content='width=device-width'><body style='font-family:sans-serif;padding:40px'><h2>Open house sign-in isn\'t saved on this iPad yet</h2><p>Connect to Wi-Fi, open this page once, then it will work offline.</p>", { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
    })());
    return;
  }
  if (req.mode === "navigate") return; // e.g. /openhouse/feedback: normal network

  // Files the page needs (JS, CSS, fonts, icons, listing photos): saved copy first, refresh in the background.
  const p = url.pathname;
  const cacheable = p.startsWith("/_next/static/") || p.startsWith("/listings/") || p === "/openhouse-manifest.json" || p === "/logo.png" || p === "/icon-512.png" || p === "/apple-touch-icon.png" || p === "/favicon.ico";
  if (!cacheable) return;
  event.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    const refresh = fetch(req).then((res) => { if (ok(res)) c.put(req, res.clone()).catch(() => {}); return res; }).catch(() => null);
    if (hit) { event.waitUntil(refresh); return hit; }
    const res = await refresh;
    return res || new Response("", { status: 504, statusText: "Offline" });
  })());
});
