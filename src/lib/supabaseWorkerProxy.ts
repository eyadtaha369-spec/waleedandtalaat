// Reverse proxy: /api/sb/<path> → https://<project>.supabase.co/<path>
// Runs inside the Cloudflare Worker (see src/server.ts).
const PREFIX = "/api/sb/";
const ALLOWED = ["auth/v1/", "rest/v1/", "functions/v1/", "storage/v1/", "realtime/v1/"];
const FALLBACK_TARGET = "https://xnpdrampegqxwxgwhgvt.supabase.co";

const CORS_BASE: Record<string, string> = {
  "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD",
  "access-control-max-age": "86400",
};

function targetOrigin(env: unknown): string {
  const fromEnv = (env as { SUPABASE_URL?: string } | undefined)?.SUPABASE_URL;
  const fromBuild = (import.meta as unknown as { env?: Record<string, string> }).env?.[
    "VITE_SUPABASE_URL"
  ];
  const fromProcess = typeof process !== "undefined" ? process.env?.["SUPABASE_URL"] : undefined;
  return (fromEnv || fromProcess || fromBuild || FALLBACK_TARGET).replace(/\/$/, "");
}

// Fail closed: the route exists only when the Worker variable
// SB_PROXY_ENABLED=1 is set. Otherwise /api/sb/* is just an unknown URL
// and falls through to the app (404) — no open relay to the backend.
function proxyOn(env: unknown): boolean {
  const fromEnv = (env as { SB_PROXY_ENABLED?: string } | undefined)?.SB_PROXY_ENABLED;
  const fromProcess =
    typeof process !== "undefined" ? process.env?.["SB_PROXY_ENABLED"] : undefined;
  return (fromEnv || fromProcess) === "1";
}

export function isSupabaseProxyRequest(url: URL, env?: unknown): boolean {
  if (!proxyOn(env)) return false;
  return url.pathname.startsWith(PREFIX) || url.pathname === PREFIX.slice(0, -1);
}

export async function handleSupabaseProxy(request: Request, env: unknown): Promise<Response> {
  const url = new URL(request.url);
  const rest = url.pathname.slice(PREFIX.length);
  // Same-origin only: no wildcard CORS, so other sites can't use this relay from a browser.
  const sameOrigin = request.headers.get("origin") === url.origin;
  const CORS: Record<string, string> = sameOrigin
    ? { ...CORS_BASE, "access-control-allow-origin": url.origin }
    : {};

  // Instant CORS preflight — never touches Supabase.
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        ...CORS,
        "access-control-allow-headers":
          request.headers.get("access-control-request-headers") ?? "*",
      },
    });
  }

  if (!ALLOWED.some((p) => rest.startsWith(p))) {
    return new Response(JSON.stringify({ error: "not_found" }), {
      status: 404,
      headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS },
    });
  }

  const upstreamUrl = targetOrigin(env) + "/" + rest + url.search;
  const headers = new Headers(request.headers);
  for (const h of ["host", "cookie", "origin", "referer", "x-forwarded-host"]) headers.delete(h);
  const clientIp = request.headers.get("cf-connecting-ip");
  if (clientIp) headers.set("x-forwarded-for", clientIp);

  const isWs = request.headers.get("upgrade")?.toLowerCase() === "websocket";
  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      ...(request.method === "GET" || request.method === "HEAD" ? {} : { body: request.body }),
      redirect: "manual",
    });
  } catch (err) {
    console.error("[sb-proxy] upstream fetch failed", upstreamUrl.split("?")[0], String(err));
    return new Response(JSON.stringify({ error: "upstream_unreachable" }), {
      status: 502,
      headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS },
    });
  }
  if (isWs) return upstream; // 101 + webSocket must be returned untouched

  const out = new Headers(upstream.headers);
  for (const [k, v] of Object.entries(CORS)) out.set(k, v);
  out.set("access-control-expose-headers", "content-range,x-supabase-api-version");
  // API data/auth must never be cached by the edge or the browser; public
  // storage objects (avatars) can be.
  const cacheable =
    request.method === "GET" && rest.startsWith("storage/v1/object/public/") && upstream.ok;
  out.set("cache-control", cacheable ? "public, max-age=3600" : "no-store");
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: out,
  });
}
