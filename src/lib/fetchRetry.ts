// Retries momentary mobile-network failures. Only idempotent requests
// (GET/HEAD) are retried, so a booking/RPC POST can never be sent twice.
const RETRY_DELAYS_MS = [400, 1200, 2500];
const RETRYABLE_STATUS = new Set([502, 503, 504]);

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function withRetry(baseFetch: typeof fetch): typeof fetch {
  return async (input, init) => {
    const method = (
      init?.method ??
      (typeof Request !== "undefined" && input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    if (method !== "GET" && method !== "HEAD") return baseFetch(input, init);

    let lastError: unknown;
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        const res = await baseFetch(input, init);
        if (!RETRYABLE_STATUS.has(res.status) || attempt === RETRY_DELAYS_MS.length) return res;
      } catch (err) {
        // An aborted request is the caller's choice — never retry it.
        if (init?.signal?.aborted) throw err;
        lastError = err;
        if (attempt === RETRY_DELAYS_MS.length) throw err;
      }
      await sleep(RETRY_DELAYS_MS[attempt] ?? 1000);
    }
    throw lastError;
  };
}
