"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveTruck, type TruckFormState } from "@/app/(app)/trucks/actions";
import { TextField } from "@/components/ui/FormFields";

export type TruckDefaults = { id?: string; plateNumber?: string; trackerId?: string | null; make?: string | null; model?: string | null; year?: number | null; fuelType?: string; odometerKm?: number; notes?: string | null };

export function TruckForm({ defaults = {} }: { defaults?: TruckDefaults }) {
  const [state, action, pending] = useActionState<TruckFormState, FormData>(saveTruck, {});
  const v = (k: keyof TruckDefaults) => state.values?.[k] ?? (defaults[k] == null ? undefined : String(defaults[k]));
  return (
    <form action={action} className="bg-white border border-border-color rounded-md p-4" key={state.values ? JSON.stringify(state.values) : "init"}>
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      {state.error ? (
        <div role="alert" className="mb-3 text-sm text-danger bg-danger-transparent rounded-md px-3 py-2">{state.error}</div>
      ) : null}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <TextField label="Plate number" name="plateNumber" required defaultValue={v("plateNumber")} placeholder="T 123 ABC" />
        <TextField label="Make" name="make" defaultValue={v("make")} />
        <TextField label="Model" name="model" defaultValue={v("model")} />
        <TextField label="Year" name="year" inputMode="numeric" defaultValue={v("year")} />
        <TextField label="Fuel type" name="fuelType" required defaultValue={v("fuelType") ?? "Diesel"} />
        <TextField label="Odometer (km)" name="odometerKm" inputMode="numeric" defaultValue={v("odometerKm")} />
        <TextField label="GPS tracker ID" name="trackerId" defaultValue={v("trackerId")} hint="From the GPS provider. Leave empty to match by plate number." />
        <div className="md:col-span-3">
          <TextField label="Notes" name="notes" defaultValue={v("notes")} />
        </div>
      </div>
      <div className="flex gap-2 mt-4">
        <button type="submit" disabled={pending} className="btn-sm bg-primary border border-primary text-white cursor-pointer">
          {pending ? "Saving…" : defaults.id ? "Save changes" : "Add truck"}
        </button>
        <Link href={defaults.id ? `/trucks/${defaults.id}` : "/trucks"} className="btn-sm bg-white border border-border-color text-gray-900">Cancel</Link>
      </div>
    </form>
  );
}
