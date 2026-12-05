// Service worker: Web Push booking reminders + a light offline/slow-network
// cache. Strategy is deliberately conservative so it can never pin a
// student on a broken deploy:
//   - /assets/* (content-hashed, immutable): cache-first, cached at runtime.
//   - icons / manifest / favicon: stale-while-revalidate.
//   - page navigations: network-first with a 6s timeout, falling back to
//     the last good copy. Old hashed chunks stay cached, so a cached page
//     keeps working until the network returns.
//   - everything else (Supabase, fonts, POSTs, other origins): untouched.
const VERSION = "v2";
const ASSET_CACHE = "wt-assets-" + VERSION;
const PAGE_CACHE = "wt-pages-" + VERSION;
const STATIC_CACHE = "wt-static-" + VERSION;
const MAX_ASSETS = 200;
const NAV_TIMEOUT_MS = 6000;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([ASSET_CACHE, PAGE_CACHE, STATIC_CACHE]);
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("wt-") && !keep.has(k)).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && res.ok) {
    cache
      .put(request, res.clone())
      .then(() => trim(ASSET_CACHE, MAX_ASSETS))
      .catch(() => undefined);
  }
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  const network = fetch(request)
    .then((res) => {
      if (res && res.ok) cache.put(request, res.clone()).catch(() => undefined);
      return res;
    })
    .catch(() => undefined);
  return hit || (await network) || Response.error();
}

async function networkFirstPage(request) {
  const cache = await caches.open(PAGE_CACHE);
  const cacheKey = new URL(request.url).pathname;
  try {
    const res = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), NAV_TIMEOUT_MS)),
    ]);
    if (res && res.ok && res.headers.get("content-type")?.includes("text/html")) {
      cache.put(cacheKey, res.clone()).catch(() => undefined);
    }
    return res;
  } catch (err) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
    // Slow but not dead: one more, un-raced attempt before giving up.
    return fetch(request);
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/favicon.png"
  ) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
  }
});

self.addEventListener("push", (event) => {
  let data = {
    title: "🚌 الحجز مفتوح الآن!",
    body: "",
    url: "/dashboard",
    tag: "booking-reminder",
  };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {
    // Malformed payload — fall back to the defaults above.
  }
  const { title, body, url, tag } = data;
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag,
      renotify: true,
      requireInteraction: true,
      silent: false,
      vibrate: [200, 100, 200],
      timestamp: Date.now(),
      dir: "rtl",
      lang: "ar",
      data: { url },
      actions: [{ action: "open", title: "احجز الآن" }],
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  // Resolve against our own origin so a relative "/dashboard" works, then
  // only trust it if it actually stayed on this origin.
  let target = "/";
  const rawUrl = event.notification.data && event.notification.data.url;
  if (rawUrl) {
    try {
      const resolved = new URL(rawUrl, self.location.origin);
      if (resolved.origin === self.location.origin) {
        target = resolved.pathname + resolved.search + resolved.hash;
      }
    } catch {
      // Ignore an unparseable url — keep the "/" default.
    }
  }

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of allClients) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});
