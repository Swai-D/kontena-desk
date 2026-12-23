"use client";

import { useEffect } from "react";
import { readLockUser } from "./idle-lock";

/** On the sign-in page: if this browser tab was locked (or timed out), go to the lock screen instead. */
export function LockRedirect() {
  useEffect(() => {
    if (readLockUser()) window.location.replace("/lock");
  }, []);
  return null;
}
