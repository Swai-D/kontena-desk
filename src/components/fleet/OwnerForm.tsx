"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveOwner, type TrailerFormState } from "@/app/(app)/trailers/actions";
import { TextField } from "@/components/ui/FormFields";

export type OwnerDefaults = { id?: string; name?: string; phone?: string | null; altPhone?: string | null; notes?: string | null };

export function OwnerForm({ defaults = {} }: { defaults?: OwnerDefaults }) {
  const [state, action, pending] = useActionState<TrailerFormState, FormData>(saveOwner, {});
  const v = (k: keyof OwnerDefaults) => state.values?.[k] ?? (defaults[k] == null ? undefined : String(defaults[k]));
  return (
    <form action={action} className="bg-white border border-border-color rounded-md p-4 mb-4" key={`${defaults.id ?? "new"}-${state.values ? JSON.stringify(state.values) : "init"}`}>
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      <h2 className="text-lg text-title mb-3">{defaults.id ? "Edit owner" : "Add owner"}</h2>
      {state.error ? <div role="alert" className="mb-3 text-sm text-danger bg-danger-transparent rounded-md px-3 py-2">{state.error}</div> : null}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <TextField label="Name" name="name" required defaultValue={v("name")} />
        <TextField label="Phone" name="phone" type="tel" inputMode="tel" defaultValue={v("phone")} />
        <TextField label="Second phone" name="altPhone" type="tel" inputMode="tel" defaultValue={v("altPhone")} />
        <TextField label="Notes" name="notes" defaultValue={v("notes")} />
      </div>
      <div className="flex gap-2 mt-4">
        <button type="submit" disabled={pending} className="btn-sm bg-primary border border-primary text-white cursor-pointer">
          {pending ? "Saving…" : defaults.id ? "Save changes" : "Add owner"}
        </button>
        {defaults.id ? <Link href="/trailers/owners" className="btn-sm bg-white border border-border-color text-gray-900">Cancel</Link> : null}
      </div>
    </form>
  );
}
