import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { removeCurrentPushSubscription } from "@/lib/push";
import { clearSessionState } from "@/hooks/usePersistentState";
import { clearPassCache, readPassCache, writePassCache } from "@/lib/passCache";

// A shared-device collections form shouldn't hand the next person who
// logs in whatever name/amount the previous one typed.
const COLLECTIONS_SESSION_KEYS = [
  "collections.studentName",
  "collections.amount",
  "collections.paymentMethod",
  "collections.route",
];

export type Profile = {
  id: string;
  full_name: string;
  username: string | null;
  phone: string | null;
  route: string | null;
  pickup_stop: string | null;
  subscription_type: string;
  payment_status: string;
  trips_total: number;
  trips_remaining: number;
  photo_url: string | null;
  assigned_route: string | null;
  must_change_password: boolean;
};

type AuthState = {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  roles: string[];
  isStaff: boolean;
  isAdmin: boolean;
  isSupervisor: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

// Reads the persisted supabase session synchronously (no network, no
// refresh) so a returning student can be shown their cached pass at once.
function readStoredSession(): Session | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && /^sb-.*-auth-token$/.test(key)) {
        const parsed = JSON.parse(localStorage.getItem(key) ?? "null") as Session | null;
        if (parsed?.user?.id && parsed.refresh_token) return parsed;
      }
    }
  } catch {
    // storage unavailable / corrupted — behave as logged out
  }
  return null;
}

function isNetworkAuthError(err: unknown): boolean {
  const e = err as { name?: string; message?: string; status?: number } | null;
  if (!e) return false;
  return (
    e.name === "AuthRetryableFetchError" ||
    e.status === 0 ||
    /fetch|network|timeout|abort/i.test(e.message ?? "")
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  // sessionResolved: has the very first getSession() call finished.
  // profileLoading: is a profile/roles fetch currently in flight — set
  // on EVERY auth state change, not just the initial one. Consumers
  // need loading to stay true until BOTH are settled, or a redirect
  // decision gets made on stale pre-sign-in profile/roles data (null/
  // empty) and then corrects itself a moment later once the real
  // profile arrives — which is exactly what was happening here: /auth
  // and /dashboard's guards would fire on that stale null profile
  // (isAdmin/isSupervisor wrongly false, must_change_password wrongly
  // undefined), navigate somewhere, then re-fire once the real
  // profile loaded and navigate again — a visible bounce.
  const [sessionResolved, setSessionResolved] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);

  // load(uid, { silent: true }) never toggles profileLoading — used
  // for a deliberate background refresh (the public refresh()) where
  // the caller already has a profile on screen and a loading flash
  // would be pure noise, not for any auth-state-change path below.
  // A hung/slow profile fetch must never leave the app on an endless
  // spinner: give up after 8s and keep whatever profile we already had.
  const withTimeout = <T,>(p: PromiseLike<T>, ms: number): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), ms);
      Promise.resolve(p).then(
        (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        (e) => {
          clearTimeout(timer);
          reject(e);
        },
      );
    });

  const load = async (uid: string | undefined, opts?: { silent?: boolean }) => {
    const silent = opts?.silent ?? false;
    if (!silent) setProfileLoading(true);
    if (!uid) {
      clearPassCache();
      setProfile(null);
      setRoles([]);
      if (!silent) setProfileLoading(false);
      return;
    }
    try {
      const [{ data: p }, { data: r }] = await withTimeout(
        Promise.all([
          supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
          supabase.from("user_roles").select("role").eq("user_id", uid),
        ]),
        8000,
      );
      const nextRoles = (r ?? []).map((x: { role: string }) => x.role);
      setProfile((p as Profile) ?? null);
      setRoles(nextRoles);
      if (p) writePassCache({ uid, profile: p as Profile, roles: nextRoles });
    } catch {
      // Network drop / timeout: don't wipe a valid profile; the next auth
      // event or refresh() retries.
    } finally {
      if (!silent) setProfileLoading(false);
    }
  };

  // onAuthStateChange re-fires on things that have nothing to do with
  // "who is signed in" — a backgrounded mobile tab refocusing re-emits
  // SIGNED_IN for the SAME user once its access token has quietly
  // refreshed, and TOKEN_REFRESHED/USER_UPDATED fire on their own too.
  // Reloading the profile on every one of those used to flip loading
  // back to true, which unmounts every guarded page (AdminGuard and
  // friends render a spinner in its place) and wipes whatever form
  // state was live. Track the previously-seen uid in a ref (not
  // `session` state, which this effect's closure would otherwise see
  // as stale forever, since the effect itself only runs once) so only
  // an ACTUAL sign-in (uid changed) or sign-out reloads the profile.
  const lastUidRef = useRef<string | undefined>(undefined);
  const profileRef = useRef<Profile | null>(null);
  profileRef.current = profile;

  useEffect(() => {
    let sub: { subscription: { unsubscribe: () => void } } | undefined;
    let settled = false;
    const settle = () => {
      settled = true;
      setSessionResolved(true);
    };

    // Never block first paint on the session check: after 5s stop waiting
    // and treat the visitor as logged-out. A late getSession()/auth event
    // still updates the state afterwards.
    const timeout = setTimeout(() => {
      // With a stored session the visitor is NOT logged out — they are just
      // on a slow network; never bounce them to the login screen for that.
      if (!settled && !readStoredSession()) {
        setProfileLoading(false);
        settle();
      }
    }, 5000);

    // A corrupted/stale stored token can make getSession() throw or hang
    // on some mobile WebViews — drop it and continue logged-out.
    const clearBadAuthStorage = () => {
      try {
        for (const store of [localStorage, sessionStorage]) {
          for (const key of Object.keys(store)) {
            if (/^sb-.*-auth-token/.test(key)) store.removeItem(key);
          }
        }
      } catch {
        // storage unavailable — nothing to clear
      }
    };

    // Offline-first boot: a returning student whose profile is cached gets
    // their pass immediately; everything below then revalidates silently.
    const cached = readPassCache();
    const stored = readStoredSession();
    const optimistic = !!(cached && stored && stored.user.id === cached.uid);
    if (optimistic && cached && stored) {
      lastUidRef.current = cached.uid;
      setSession(stored);
      setProfile(cached.profile);
      setRoles(cached.roles);
      setProfileLoading(false);
      settle();
    }

    try {
      sub = supabase.auth.onAuthStateChange((event, s) => {
        const prevUid = lastUidRef.current;
        const nextUid = s?.user?.id;
        lastUidRef.current = nextUid;
        setSession(s);

        if (event === "TOKEN_REFRESHED" && nextUid && !profileRef.current) {
          setTimeout(() => void load(nextUid, { silent: true }), 0);
        }
        if (event === "TOKEN_REFRESHED" || event === "USER_UPDATED") return;
        if (event === "SIGNED_IN" && prevUid !== undefined && prevUid === nextUid) return;

        setTimeout(() => void load(nextUid), 0);
      }).data;
      void supabase.auth
        .getSession()
        .then(async ({ data, error }) => {
          // Couldn't reach the server to refresh an expired token: keep the
          // cached signed-in view; the auto-refresh loop retries on its own.
          if (!data.session && error && isNetworkAuthError(error)) {
            const keep = readStoredSession();
            if (keep) {
              lastUidRef.current = keep.user.id;
              setSession(keep);
              setProfileLoading(false);
              return;
            }
          }
          lastUidRef.current = data.session?.user?.id;
          setSession(data.session);
          if (optimistic && data.session) {
            void load(data.session.user.id, { silent: true });
            return;
          }
          await load(data.session?.user?.id);
        })
        .catch(() => {
          if (optimistic) return;
          clearBadAuthStorage();
          lastUidRef.current = undefined;
          setSession(null);
          setProfile(null);
          setRoles([]);
          setProfileLoading(false);
        })
        .finally(() => {
          clearTimeout(timeout);
          settle();
        });
    } catch {
      clearBadAuthStorage();
      setProfileLoading(false);
      clearTimeout(timeout);
      settle();
    }

    return () => {
      clearTimeout(timeout);
      sub?.subscription.unsubscribe();
    };
  }, []);

  const value: AuthState = {
    user: session?.user ?? null,
    session,
    profile,
    roles,
    isStaff: roles.includes("admin") || roles.includes("supervisor"),
    isAdmin: roles.includes("admin"),
    isSupervisor: roles.includes("supervisor"),
    loading: !sessionResolved || profileLoading,
    // Silent — a consumer calling this deliberately (e.g. after saving
    // their own profile) already has data on screen; no loading flash.
    refresh: async () => load(session?.user?.id, { silent: true }),
    signOut: async () => {
      // Best-effort — a shared-phone's next student shouldn't keep
      // getting this one's reminders, but a failure here must never
      // block the actual sign-out.
      await removeCurrentPushSubscription().catch(() => undefined);
      for (const key of COLLECTIONS_SESSION_KEYS) clearSessionState(key);
      clearPassCache();
      await supabase.auth.signOut({ scope: "local" });
      setProfile(null);
      setRoles([]);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
