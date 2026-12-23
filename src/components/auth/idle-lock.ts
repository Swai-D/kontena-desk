"use client";

import { LAST_ACTIVITY_KEY, LOCKED_AT_KEY, LOCK_NEXT_KEY, LOCK_USER_KEY } from "@/lib/auth/idle";

const safe = <T,>(fn: () => T): T | undefined => {
  try {
    return fn();
  } catch {
    return undefined; // storage can be blocked (private windows); the lock still works without it
  }
};

export function rememberLockUser(user: { name: string; email: string }) {
  safe(() => sessionStorage.setItem(LOCK_USER_KEY, JSON.stringify(user)));
}

export function forgetLockUser() {
  safe(() => {
    sessionStorage.removeItem(LOCK_USER_KEY);
    sessionStorage.removeItem(LOCK_NEXT_KEY);
  });
}

export function readLockUser(): { name: string; email: string } | null {
  const raw = safe(() => sessionStorage.getItem(LOCK_USER_KEY));
  if (!raw) return null;
  try {
    const u = JSON.parse(raw);
    return typeof u?.email === "string" && typeof u?.name === "string" ? u : null;
  } catch {
    return null;
  }
}

export function readLockNext(): string {
  const next = safe(() => sessionStorage.getItem(LOCK_NEXT_KEY)) ?? "/";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") && !next.startsWith("/lock") ? next : "/";
}

export const noteActivity = () => safe(() => localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now())));
export const lastActivity = (): number => Number(safe(() => localStorage.getItem(LAST_ACTIVITY_KEY))) || 0;

/** Ends the session on the server, tells other open tabs, and shows the lock screen. */
export async function lockNow(): Promise<void> {
  safe(() => sessionStorage.setItem(LOCK_NEXT_KEY, location.pathname + location.search));
  try {
    await fetch("/api/session/lock", { method: "POST", credentials: "same-origin", keepalive: true });
  } catch {
    // Offline: still hide the screen; the server also expires the session by itself.
  }
  safe(() => localStorage.setItem(LOCKED_AT_KEY, String(Date.now())));
  // A full page load on purpose: it drops everything the old session left in the browser.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/lock");
}
