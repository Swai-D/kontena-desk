"use client";

import { useActionState } from "react";
import { changePassword, type PasswordState } from "@/lib/auth/actions";
import { PASSWORD_MIN } from "@/lib/auth/constants";
import { Field, FormError, SubmitButton } from "./AuthFields";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePassword, {});
  return (
    <form action={action} className="space-y-4" style={{ maxWidth: "24rem" }}>
      <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" />
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} />
      <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} />
      <FormError message={state.error} />
      {state.ok ? (
        <p role="status" className="text-sm text-success bg-success-transparent rounded-md px-3 py-2 mb-0">
          Password changed. Other devices were signed out.
        </p>
      ) : null}
      <SubmitButton pending={pending}>Change password</SubmitButton>
    </form>
  );
}
