// Offline-first cache for the student boarding pass.
//
// What is cached: identity/package data (name, route, stop, trips, photo)
// plus the last bookings/scans and the last rotating QR token. The pass
// page paints from this instantly and refreshes silently behind it.
//
// What is NOT possible: the QR token itself is a 60-second, single-use,
// server-signed value (scan_pass() rejects an expired token). A cached
// token is shown only as a placeholder until a fresh one arrives; it will
// not scan once it has expired.
import type { Profile } from "@/hooks/useAuth";

const KEY = "wt:pass:v1";

export type PassCache = {
  uid: string;
  profile: Profile;
  roles: string[];
  bookings?: Array<{
    kind: string;
    slot: string;
    service_date: string;
    pickup_stop: string | null;
  }>;
  scans?: Array<{ slot: string; service_date: string; scanned_at: string }>;
  token?: { value: string; expiresAt: number } | null;
  savedAt: number;
};

export function readPassCache(uid?: string): PassCache | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as PassCache;
    if (!c || !c.uid || !c.profile || (uid && c.uid !== uid)) return null;
    return c;
  } catch {
    return null;
  }
}

export function writePassCache(patch: Partial<PassCache> & { uid: string }): void {
  try {
    if (typeof window === "undefined") return;
    const prev = readPassCache();
    const base = prev && prev.uid === patch.uid ? prev : null;
    if (!base && !patch.profile) return; // nothing meaningful to store yet
    const next = { ...(base ?? {}), ...patch, savedAt: Date.now() } as PassCache;
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage full / private mode — the cache is best-effort
  }
}

export function clearPassCache(): void {
  try {
    if (typeof window !== "undefined") window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
