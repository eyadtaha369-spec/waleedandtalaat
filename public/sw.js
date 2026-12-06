// Service worker: Web Push booking reminders ONLY.
// It deliberately has NO fetch handler and caches nothing — runtime
// caching here was pinning some phones on stale/broken assets after a
// deploy. This file also cleans up the caches an earlier version created.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith("wt-")).map((k) => caches.delete(k)));
      } catch {
        // Cache API unavailable — nothing to clean.
      }
      await self.clients.claim();
    })(),
  );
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
