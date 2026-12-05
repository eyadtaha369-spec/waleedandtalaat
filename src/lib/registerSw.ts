// Registers the app-shell/push service worker once the page is idle, so
// it never competes with first paint. Failure is silent by design.
export function registerAppServiceWorker(): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (window.location.protocol !== "https:" && window.location.hostname !== "localhost") return;
  const start = () => {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  };
  const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => void })
    .requestIdleCallback;
  const go = () => (idle ? idle(start) : setTimeout(start, 2000));
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}
