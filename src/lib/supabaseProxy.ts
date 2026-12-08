// Route browser→Supabase traffic through our own origin (/api/sb/*, handled
// in src/server.ts) so it rides the same connection that already loaded the
// app. Some Egyptian Wi-Fi ISPs stall direct *.supabase.co connections.
//
// Safety net: if the proxy route itself fails at the network level, safe
// requests fall back to the direct Supabase URL.
export const PROXY_PREFIX = "/api/sb";
export const REQUEST_TIMEOUT_MS = 15000;

export function proxyEnabled(): boolean {
  if (typeof window === "undefined") return false;
  // OFF by default: every proxied call counts as a Worker request (free plan
  // = 100k/day). Opt in with VITE_SB_PROXY=1 at build time.
  if (import.meta.env["VITE_SB_PROXY"] !== "1") return false;
  const h = window.location.hostname;
  if (h === "localhost" || h === "127.0.0.1" || h.endsWith(".local")) return false;
  // Lovable preview hosts have no Worker in front of them.
  return !/(^|\.)(lovable\.app|lovableproject\.com|lovableproject-dev\.com|gpt-eng\.com|gptengineer\.run)$/.test(
    h,
  );
}

export function proxiedBaseUrl(directUrl: string): string {
  return proxyEnabled() ? window.location.origin + PROXY_PREFIX : directUrl;
}

const SAFE_POST = [/\/auth\/v1\/token/, /\/rest\/v1\/rpc\/generate_boarding_token/];

function withTimeout(
  init: RequestInit | undefined,
  ms: number,
): { init: RequestInit; done: () => void } {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  const outer = init?.signal;
  if (outer) {
    if (outer.aborted) ctrl.abort();
    else outer.addEventListener("abort", () => ctrl.abort(), { once: true });
  }
  return { init: { ...init, signal: ctrl.signal }, done: () => clearTimeout(timer) };
}

export function withProxyFallback(baseFetch: typeof fetch, directUrl: string): typeof fetch {
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const viaProxy = url.includes(PROXY_PREFIX + "/");
    const method = (
      init?.method ?? (typeof input !== "string" && !(input instanceof URL) ? input.method : "GET")
    ).toUpperCase();
    // Realtime/websocket and streaming calls never reach this wrapper; plain fetches do.
    const t = withTimeout(init, REQUEST_TIMEOUT_MS);
    try {
      return await baseFetch(input, t.init);
    } catch (err) {
      const callerAborted = init?.signal?.aborted === true;
      const retryable =
        method === "GET" || method === "HEAD" || SAFE_POST.some((re) => re.test(url));
      if (!viaProxy || callerAborted || !retryable) throw err;
      const direct = url.replace(
        window.location.origin + PROXY_PREFIX,
        directUrl.replace(/\/$/, ""),
      );
      const t2 = withTimeout(init, REQUEST_TIMEOUT_MS);
      try {
        return await baseFetch(direct, t2.init);
      } finally {
        t2.done();
      }
    } finally {
      t.done();
    }
  };
}
