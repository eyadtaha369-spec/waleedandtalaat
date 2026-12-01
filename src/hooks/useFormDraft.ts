import { useCallback, useEffect, useRef, useState } from "react";

const DRAFT_PREFIX = "wt:draft:";
const DRAFT_VERSION = 1;
const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const DEBOUNCE_MS = 300;

type DraftEnvelope<T> = { v: number; savedAt: number; data: T };

function isPlainObject(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function sameShape(a: unknown, b: unknown): boolean {
  if (Array.isArray(a)) return Array.isArray(b);
  return typeof a === typeof b;
}

/**
 * Merges a persisted draft over `initial` so a new field added to a
 * form later doesn't crash an old draft shape, and an old field that
 * no longer exists is quietly dropped — only keys present on BOTH
 * `initial` and `stored`, with roughly matching value shapes, are
 * copied over; everything else falls back to `initial`.
 */
function mergeOverInitial<T>(initial: T, stored: unknown): T {
  if (!isPlainObject(initial) || !isPlainObject(stored)) {
    return sameShape(initial, stored) ? (stored as T) : initial;
  }
  const merged: Record<string, unknown> = { ...initial };
  for (const k of Object.keys(initial)) {
    if (k in stored && sameShape(initial[k], stored[k])) {
      merged[k] = stored[k];
    }
  }
  return merged as T;
}

function isDraftEnvelope(x: unknown): x is DraftEnvelope<unknown> {
  return (
    typeof x === "object" &&
    x !== null &&
    "v" in x &&
    "savedAt" in x &&
    "data" in x &&
    typeof (x as DraftEnvelope<unknown>).savedAt === "number"
  );
}

function readEnvelope(storageKey: string): unknown {
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    // Private mode, quota, corrupt JSON — behave as if nothing stored.
    return undefined;
  }
}

function hydrate<T>(
  enabled: boolean,
  storageKey: string,
  initial: T,
): { value: T; restored: boolean } {
  if (!enabled) return { value: initial, restored: false };
  const raw = readEnvelope(storageKey);
  if (!isDraftEnvelope(raw)) return { value: initial, restored: false };
  if (raw.v !== DRAFT_VERSION) return { value: initial, restored: false };
  if (Date.now() - raw.savedAt > DRAFT_MAX_AGE_MS) return { value: initial, restored: false };
  return { value: mergeOverInitial(initial, raw.data), restored: true };
}

/**
 * A `useState` that mirrors its value to localStorage under `key`, so
 * a half-filled form survives a mobile browser discarding the tab in
 * the background (switching to WhatsApp/the gallery and back) or a
 * same-device reload. Falls back to plain in-memory state — never
 * throws — when `key` is null, `opts.enabled` is false, or storage is
 * unavailable (private mode / quota).
 *
 * Writes are debounced ~300ms, but flushed synchronously the moment
 * the page might be about to go away (tab hidden, pagehide,
 * beforeunload) — that's the path that actually matters on mobile.
 *
 * Never store secrets or `File`/`Blob` objects here — they aren't
 * JSON-serializable and don't belong in localStorage; see
 * `src/lib/draftBlobStore.ts` for file-shaped draft data instead.
 */
export function useFormDraft<T>(
  key: string | null,
  initial: T,
  opts?: { enabled?: boolean },
): { value: T; setValue: (u: T | ((prev: T) => T)) => void; clear: () => void; restored: boolean } {
  const enabled = (opts?.enabled ?? true) && key !== null && typeof window !== "undefined";
  const storageKey = key ? DRAFT_PREFIX + key : "";

  const [state, setState] = useState(() => ({
    key,
    ...hydrate(enabled, storageKey, initial),
  }));

  // Re-hydrate synchronously, during render (not an effect), whenever
  // the draft's own key changes — e.g. a long-lived dialog component
  // switching from "edit trip A" to "edit trip B" without unmounting.
  // This is React's documented "adjust state while rendering" escape
  // hatch, so there's no flash of the previous key's data first.
  if (state.key !== key) {
    setState({ key, ...hydrate(enabled, storageKey, initial) });
  }

  const valueRef = useRef(state.value);
  valueRef.current = state.value;
  // `initial` is a fresh object from the caller most renders (e.g. a
  // form recomputing its defaults from freshly-fetched data) — keep
  // the latest one in a ref so the memoized `clear` below never
  // closes over a stale snapshot of it.
  const initialRef = useRef(initial);
  initialRef.current = initial;
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const writeNow = useCallback(() => {
    if (!enabled) return;
    try {
      const envelope: DraftEnvelope<T> = {
        v: DRAFT_VERSION,
        savedAt: Date.now(),
        data: valueRef.current,
      };
      window.localStorage.setItem(storageKey, JSON.stringify(envelope));
    } catch {
      // Storage blocked or full — the draft just doesn't persist.
    }
  }, [enabled, storageKey]);

  useEffect(() => {
    if (!enabled) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(writeNow, DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [state.value, enabled, writeNow]);

  // The critical path on mobile: a tab switch to WhatsApp/the Gallery
  // can have this page discarded before the debounce timer ever
  // fires, so flush immediately the moment it might happen.
  useEffect(() => {
    if (!enabled) return;
    const flush = () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      writeNow();
    };
    const onVisibility = () => {
      if (document.hidden) flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
    };
  }, [enabled, writeNow]);

  const setValue = useCallback((u: T | ((prev: T) => T)) => {
    setState((prev) => ({
      ...prev,
      value: typeof u === "function" ? (u as (p: T) => T)(prev.value) : u,
    }));
  }, []);

  const clear = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (enabled) {
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
    }
    setState((prev) => ({ ...prev, value: initialRef.current, restored: false }));
  }, [enabled, storageKey]);

  return { value: state.value, setValue, clear, restored: state.restored };
}
