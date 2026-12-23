"use client";

import { useActionState } from "react";
import { Field, FormError } from "@/components/auth/AuthFields";
import { updateProfile, type ProfileState } from "@/lib/auth/actions";

const primaryBtn =
  "btn-sm bg-dark text-white border border-dark hover:bg-primary-hover cursor-pointer inline-flex items-center gap-1";
const secondaryBtn =
  "btn-sm bg-white border border-border-color text-gray-900 hover:bg-light cursor-pointer inline-flex items-center gap-1";

export function ProfileForm({ name, email, roleLabel }: { name: string; email: string; roleLabel: string }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(updateProfile, {});

  return (
    <form action={action} className="kd-account-form">
      <div className="kd-account-form-grid">
        <div className="kd-account-span-2">
          <Field label="Full name" name="name" defaultValue={name} autoComplete="name" />
        </div>
        <Field label="Email address" name="email" type="email" defaultValue={email} autoComplete="email" />
        <div>
          <span className="text-sm font-semibold text-gray-900 mb-1 block">Role</span>
          <div className="kd-account-readonly">
            <i className="ph-duotone ph-shield-check" aria-hidden="true" />
            <span>{roleLabel}</span>
            <i className="ph-duotone ph-lock-simple kd-account-readonly-lock" aria-hidden="true" />
          </div>
        </div>
      </div>

      <FormError message={state.error} />
      {state.ok ? (
        <p role="status" className="text-sm text-success bg-success-transparent rounded-md px-3 py-2 mb-0">
          Your profile details were updated.
        </p>
      ) : null}

      <div className="kd-account-actions">
        <button type="reset" className={secondaryBtn}>
          Cancel
        </button>
        <button type="submit" disabled={pending} className={primaryBtn}>
          {pending ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
