"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveEmployee, type StaffFormState } from "@/app/(app)/staff/actions";
import { TextField, SelectField } from "@/components/ui/FormFields";

export type StaffDefaults = {
  id?: string; fullName?: string; role?: string; phone?: string | null; altPhone?: string | null; licenceNumber?: string | null; licenceExpiry?: string;
  baseSalary?: number; perTripPay?: number; hiredAt?: string; notes?: string | null;
};

const roles = [
  { value: "DRIVER", label: "Driver" },
  { value: "TURNBOY", label: "Turn boy" },
  { value: "MECHANIC", label: "Mechanic" },
  { value: "OFFICE", label: "Office" },
  { value: "OTHER", label: "Other" },
];

export function StaffForm({ defaults = {} }: { defaults?: StaffDefaults }) {
  const [state, action, pending] = useActionState<StaffFormState, FormData>(saveEmployee, {});
  const v = (k: keyof StaffDefaults) => state.values?.[k] ?? (defaults[k] == null ? undefined : String(defaults[k]));
  return (
    <form action={action} className="bg-white border border-border-color rounded-md p-4" key={state.values ? JSON.stringify(state.values) : "init"}>
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      {state.error ? <div role="alert" className="mb-3 text-sm text-danger bg-danger-transparent rounded-md px-3 py-2">{state.error}</div> : null}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <TextField label="Full name" name="fullName" required defaultValue={v("fullName")} />
        <SelectField label="Role" name="role" required defaultValue={v("role") ?? "DRIVER"} options={roles} />
        <TextField label="Phone" name="phone" type="tel" inputMode="tel" defaultValue={v("phone")} />
        <TextField label="Second phone" name="altPhone" type="tel" inputMode="tel" defaultValue={v("altPhone")} />
        <TextField label="Driving licence number" name="licenceNumber" defaultValue={v("licenceNumber")} />
        <TextField label="Licence expires" name="licenceExpiry" type="date" defaultValue={v("licenceExpiry")} />
        <TextField label="Hired on" name="hiredAt" type="date" defaultValue={v("hiredAt")} />
        <TextField label="Monthly salary (TZS)" name="baseSalary" inputMode="numeric" defaultValue={v("baseSalary")} />
        <TextField label="Pay per trip (TZS, drivers)" name="perTripPay" inputMode="numeric" defaultValue={v("perTripPay")} hint="Paid on top of the salary for each delivered job." />
        <TextField label="Notes" name="notes" defaultValue={v("notes")} />
      </div>
      <div className="flex gap-2 mt-4">
        <button type="submit" disabled={pending} className="btn-sm bg-primary border border-primary text-white cursor-pointer">
          {pending ? "Saving…" : defaults.id ? "Save changes" : "Add employee"}
        </button>
        <Link href={defaults.id ? `/staff/${defaults.id}` : "/staff"} className="btn-sm bg-white border border-border-color text-gray-900">Cancel</Link>
      </div>
    </form>
  );
}
