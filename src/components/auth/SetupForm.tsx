"use client";

import { useActionState } from "react";
import { setupOwner, type FormState } from "@/lib/auth/actions";
import { PASSWORD_MIN } from "@/lib/auth/constants";
import { Field, FormError, SubmitButton } from "./AuthFields";

export function SetupForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(setupOwner, {});
  return (
    <form action={action} className="space-y-4">
      <Field label="Your name" name="name" autoComplete="name" defaultValue={state.values?.name} />
      <Field label="Email address" name="email" type="email" autoComplete="username" defaultValue={state.values?.email} />
      <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} />
      <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} />
      <FormError message={state.error} />
      <SubmitButton pending={pending}>Create owner account</SubmitButton>
    </form>
  );
}
