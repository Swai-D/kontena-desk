"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveTrailer, type TrailerFormState } from "@/app/(app)/trailers/actions";
import { SelectField, TextField } from "@/components/ui/FormFields";

export type TrailerDefaults = {
  id?: string;
  plateNumber?: string;
  ownerId?: string;
  trailerType?: string | null;
  capacityTons?: number | null;
  monthlyRent?: number;
  rentFrom?: string;
  notes?: string | null;
};

export function TrailerForm({ owners, defaults = {} }: { owners: { id: string; name: string }[]; defaults?: TrailerDefaults }) {
  const [state, action, pending] = useActionState<TrailerFormState, FormData>(saveTrailer, {});
  const v = (k: keyof TrailerDefaults) => state.values?.[k] ?? (defaults[k] == null ? undefined : String(defaults[k]));
  return (
    <form action={action} className="bg-white border border-border-color rounded-md p-4" key={state.values ? JSON.stringify(state.values) : "init"}>
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      {state.error ? <div role="alert" className="mb-3 text-sm text-danger bg-danger-transparent rounded-md px-3 py-2">{state.error}</div> : null}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <TextField label="Plate number" name="plateNumber" required defaultValue={v("plateNumber")} placeholder="T 829 DLH" />
        <SelectField
          label="Owner"
          name="ownerId"
          required
          defaultValue={v("ownerId")}
          options={[{ value: "", label: "Select owner…" }, ...owners.map((o) => ({ value: o.id, label: o.name }))]}
        />
        <TextField label="Monthly rent (TZS)" name="monthlyRent" required inputMode="numeric" defaultValue={v("monthlyRent")} placeholder="600000" hint="What we pay the owner each month." />
        <TextField label="Type" name="trailerType" defaultValue={v("trailerType")} placeholder="Skeletal 40ft" />
        <TextField label="Load capacity (tons)" name="capacityTons" inputMode="numeric" defaultValue={v("capacityTons")} placeholder="31" />
        <TextField label="Rented since" name="rentFrom" type="date" defaultValue={v("rentFrom")} />
        <div className="md:col-span-3">
          <TextField label="Notes" name="notes" defaultValue={v("notes")} />
        </div>
      </div>
      {owners.length === 0 ? (
        <p className="text-xs text-warning mt-3 mb-0">Add the trailer&apos;s owner first under <Link href="/trailers/owners" className="text-primary">Owners</Link>.</p>
      ) : null}
      <div className="flex gap-2 mt-4">
        <button type="submit" disabled={pending} className="btn-sm bg-primary border border-primary text-white cursor-pointer">
          {pending ? "Saving…" : defaults.id ? "Save changes" : "Add trailer"}
        </button>
        <Link href={defaults.id ? `/trailers/${defaults.id}` : "/trailers"} className="btn-sm bg-white border border-border-color text-gray-900">Cancel</Link>
      </div>
    </form>
  );
}
