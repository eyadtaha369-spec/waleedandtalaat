import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { handleSupabaseProxy, isSupabaseProxyRequest } from "./lib/supabaseWorkerProxy";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// SSR/HTML must always revalidate: a cached shell that points at chunk
// files from an older deploy is exactly how a user ends up on a white
// screen. (Done here, not via a catch-all _headers rule, because
// Cloudflare would *merge* it with the /assets immutable rule.)
function withHtmlCacheHeaders(response: Response): Response {
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("text/html")) return response;
  const headers = new Headers(response.headers);
  headers.set("cache-control", response.status >= 500 ? "no-store" : "no-cache");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// Old-domain redirector: when PAGES_TARGET_URL is set (Worker env var), every
// request is sent to the same path+query on the new host. Unset/empty/invalid
// → serve the app normally, so a deploy can never break the site by itself.
function redirectToPages(request: Request): Response | null {
  const raw = typeof process !== "undefined" ? process.env?.["PAGES_TARGET_URL"] : undefined;
  const target = raw?.trim();
  if (!target) return null;
  let to: URL;
  try {
    to = new URL(target);
  } catch {
    return null;
  }
  const url = new URL(request.url);
  if (url.host === to.host) return null; // never redirect to ourselves
  const safe = request.method === "GET" || request.method === "HEAD";
  return new Response(null, {
    status: safe ? 302 : 307, // 307 keeps the method/body for non-GET
    headers: { location: to.origin + url.pathname + url.search, "cache-control": "no-store" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const redirect = redirectToPages(request);
    if (redirect) return redirect;
    // Supabase reverse proxy: handled first, before the SSR app is even loaded.
    if (isSupabaseProxyRequest(new URL(request.url), env)) {
      return handleSupabaseProxy(request, env);
    }
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return withHtmlCacheHeaders(await normalizeCatastrophicSsrResponse(response));
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
  },
};
