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

// A stale tab (opened before a deploy) asking for a chunk that no longer
// exists. Reloading fixes it; nothing else will.
export function isChunkLoadError(error: unknown): boolean {
  const msg = String((error as { message?: unknown } | null)?.message ?? error ?? "");
  return /dynamically imported module|importing a module script failed|error loading dynamically|loading chunk|failed to fetch dynamically|ChunkLoadError|preload/i.test(
    msg,
  );
}

// At most one automatic reload per minute (shared with the boot guard), so a
// genuinely broken build can never put a phone into a reload loop.
export function autoReloadOncePerMinute(): boolean {
  try {
    const last = Number(sessionStorage.getItem("__boot_reload") || 0);
    if (Date.now() - last < 60000) return false;
    sessionStorage.setItem("__boot_reload", String(Date.now()));
  } catch {
    return false;
  }
  void clearAppCachesAndReload();
  return true;
}

export function describeError(error: unknown): string {
  const e = error as { name?: unknown; message?: unknown } | null;
  const text =
    e && (e.message || e.name) ? `${e.name ?? "Error"}: ${e.message ?? ""}` : String(error ?? "");
  return text.slice(0, 200);
}
