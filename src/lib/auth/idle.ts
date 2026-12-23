// Safe to import from both server and client code.

/** How long someone can be idle before the app locks. Set IDLE_LOCK_SECONDS to change it (tests use a short one). */
export function idleLockMs(): number {
  const seconds = Number(process.env.IDLE_LOCK_SECONDS);
  return Number.isFinite(seconds) && seconds >= 10 ? seconds * 1000 : 15 * 60 * 1000;
}

/** The server gives the browser a little extra time to lock itself first (the heartbeat is throttled). */
export const serverIdleLimitMs = (ms: number) => ms + Math.min(60_000, ms / 4);

/** sessionStorage / localStorage keys shared by the lock screen and the idle watcher. */
export const LOCK_USER_KEY = "kd.lock.user";
export const LOCK_NEXT_KEY = "kd.lock.next";
export const LAST_ACTIVITY_KEY = "kd.lastActivity";
export const LOCKED_AT_KEY = "kd.lockedAt";
