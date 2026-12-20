"use client";

import { useActionState } from "react";
import { login, type FormState } from "@/lib/auth/actions";
import { Field, FormError, SubmitButton } from "./AuthFields";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field
        label="Email address"
        name="email"
        type="email"
        autoComplete="username"
        placeholder="you@company.co.tz"
        defaultValue={state.values?.email}
      />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      <FormError message={state.error} />
      <SubmitButton pending={pending}>Sign in</SubmitButton>
    </form>
  );
}
