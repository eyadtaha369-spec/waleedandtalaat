// Shared by the React error screens and the boot guard: drop the app's
// own HTTP caches (NOT the service worker registration — unregistering it
// would also drop the student's push subscription) and reload with a
// cache-busting query so a stale/broken HTML or chunk can't be reused.
export async function clearAppCachesAndReload(): Promise<void> {
  try {
    if (typeof caches !== "undefined") {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // Cache API unavailable (private mode / old WebView) — just reload.
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("_r", String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

export function markAppReady(): void {
  if (typeof window === "undefined") return;
  const w = window as unknown as { __appReady?: boolean; __hideBootRecovery?: () => void };
  w.__appReady = true;
  try {
    w.__hideBootRecovery?.();
  } catch {
    // ignore
  }
}
