"use client";

import { useEffect } from "react";
import { LAST_ACTIVITY_KEY, LOCKED_AT_KEY } from "@/lib/auth/idle";
import { lastActivity, lockNow, noteActivity, rememberLockUser } from "./idle-lock";

const EVENTS = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart", "wheel"] as const;

/**
 * Locks the app after a period with no mouse, keyboard, scroll or touch (15 minutes unless the server says
 * otherwise). Sends a heartbeat so the server ends the session at the same time, and keeps several open
 * tabs in step: activity in one tab counts for all, and locking one locks all.
 */
export function IdleLock({ user, timeoutMs }: { user: { name: string; email: string }; timeoutMs: number }) {
  const { name, email } = user;
  useEffect(() => {
    rememberLockUser({ name, email });
    const heartbeatEvery = Math.min(20_000, timeoutMs / 4);
    let timer: ReturnType<typeof setTimeout>;
    let lastSent = 0;
    let locking = false;

    const lock = () => {
      if (locking) return;
      locking = true;
      void lockNow();
    };
    const check = () => {
      clearTimeout(timer);
      const idleFor = Date.now() - lastActivity();
      if (idleFor >= timeoutMs) lock();
      else timer = setTimeout(check, timeoutMs - idleFor + 250);
    };
    const onActivity = () => {
      const now = Date.now();
      noteActivity();
      if (now - lastSent >= heartbeatEvery) {
        lastSent = now;
        fetch("/api/session/activity", { method: "POST", credentials: "same-origin", keepalive: true })
          .then((r) => {
            if (r.status === 401) lock();
          })
          .catch(() => {}); // a hiccup in the network is not a reason to lock
      }
      clearTimeout(timer);
      timer = setTimeout(check, timeoutMs + 250);
    };
    const onStorage = (e: StorageEvent) => {
      // A full page load on purpose: it drops everything the old session left in the browser.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      if (e.key === LOCKED_AT_KEY && e.newValue) window.location.assign("/lock");
      if (e.key === LAST_ACTIVITY_KEY) {
        clearTimeout(timer);
        timer = setTimeout(check, timeoutMs + 250);
      }
    };
    // Waking a sleeping laptop or returning to an old tab: check straight away.
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };

    noteActivity();
    timer = setTimeout(check, timeoutMs + 250);
    EVENTS.forEach((name) => document.addEventListener(name, onActivity, { passive: true }));
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      EVENTS.forEach((name) => document.removeEventListener(name, onActivity));
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [name, email, timeoutMs]);

  return null;
}
