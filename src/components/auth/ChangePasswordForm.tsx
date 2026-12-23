"use client";

import { useActionState } from "react";
import { changePassword, type PasswordState } from "@/lib/auth/actions";
import { PASSWORD_MIN } from "@/lib/auth/constants";
import { Field, FormError } from "./AuthFields";

const primaryBtn =
  "btn-sm bg-dark text-white border border-dark hover:bg-primary-hover cursor-pointer inline-flex items-center gap-1";
const secondaryBtn =
  "btn-sm bg-white border border-border-color text-gray-900 hover:bg-light cursor-pointer inline-flex items-center gap-1";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePassword, {});
  return (
    <form action={action} className="kd-account-form">
      <div className="kd-account-form-grid">
        <div className="kd-account-span-2">
          <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" />
        </div>
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} />
        <Field
          label="Confirm new password"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN}
        />
      </div>

      <FormError message={state.error} />
      {state.ok ? (
        <p role="status" className="text-sm text-success bg-success-transparent rounded-md px-3 py-2 mb-0">
          Password changed. Other devices were signed out.
        </p>
      ) : null}

      <div className="kd-account-actions">
        <button type="reset" className={secondaryBtn}>
          Clear
        </button>
        <button type="submit" disabled={pending} className={primaryBtn}>
          {pending ? "Saving…" : "Change password"}
        </button>
      </div>
    </form>
  );
}
