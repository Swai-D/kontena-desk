"use client";

import Link from "next/link";
import { useActionState, useEffect, useSyncExternalStore } from "react";
import { login, type FormState } from "@/lib/auth/actions";
import { Field, FormError, SubmitButton } from "./AuthFields";
import { forgetLockUser, readLockNext, readLockUser } from "./idle-lock";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** The lock screen: the same sign-in as the login page, for the account that was just locked. */
const subscribe = () => () => {};

export function LockForm() {
  // sessionStorage only exists in the browser: the server renders nothing, the browser then shows the form.
  const rawUser = useSyncExternalStore(subscribe, () => JSON.stringify(readLockUser()), () => "pending");
  const next = useSyncExternalStore(subscribe, readLockNext, () => "/");
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  const who: { name: string; email: string } | null = rawUser === "pending" ? null : JSON.parse(rawUser);

  useEffect(() => {
    // Nothing to unlock (a fresh browser, or the person signed out): use the normal sign-in page.
    if (rawUser === "null") window.location.replace("/login");
  }, [rawUser]);

  if (!who) return null;
  return (
    <>
      <div className="text-center mb-6" style={{ marginTop: -8 }}>
        <span
          className="size-16 rounded-full bg-primary-transparent text-primary font-semibold text-xl inline-flex items-center justify-center border border-border-color mb-3"
          aria-hidden="true"
        >
          {initials(who.name)}
        </span>
        <h1 className="text-xl font-bold text-title mb-1" data-testid="lock-name">{who.name}</h1>
        <p className="text-sm text-default mb-0" data-testid="lock-email">{who.email}</p>
        <p className="text-xs text-default mt-2 mb-0">Locked after a while without activity. Enter your password to continue.</p>
      </div>
      <form action={action} className="space-y-4">
        <input type="hidden" name="email" value={who.email} />
        <input type="hidden" name="next" value={next} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
        <FormError message={state.error} />
        <SubmitButton pending={pending}>Unlock</SubmitButton>
        <p className="text-center text-sm text-default mb-0">
          Not you?{" "}
          <Link href="/login" onClick={forgetLockUser} className="text-primary hover:underline">
            Sign in as a different user
          </Link>
        </p>
      </form>
    </>
  );
}
