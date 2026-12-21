"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveCustomer, type CustomerFormState } from "@/app/(app)/customers/actions";
import { SelectField, TextField } from "@/components/ui/FormFields";

export type CustomerDefaults = {
  id?: string;
  name?: string;
  type?: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  tin?: string | null;
  address?: string | null;
  billingCycle?: string;
  paymentTermsDays?: number;
};

const typeOptions = [
  { value: "SHIPPING_LINE", label: "Shipping line" },
  { value: "CONTAINER_DEPOT", label: "Container depot" },
  { value: "CLEARING_AGENT", label: "Clearing agent" },
];

const cycleOptions = [
  { value: "PER_JOB", label: "Per job" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
];

export function CustomerForm({ defaults = {} }: { defaults?: CustomerDefaults }) {
  const [state, action, pending] = useActionState<CustomerFormState, FormData>(saveCustomer, {});
  // After a failed save, show what the user typed rather than the stored values.
  const v = (key: keyof CustomerDefaults): string | undefined =>
    state.values?.[key] ?? (defaults[key] === null || defaults[key] === undefined ? undefined : String(defaults[key]));

  return (
    <form action={action} className="bg-white border border-border-color rounded-md p-4">
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <TextField label="Customer name" name="name" required defaultValue={v("name")} />
        <SelectField label="Type" name="type" required defaultValue={v("type") ?? "SHIPPING_LINE"} options={typeOptions} />
        <TextField label="Contact person" name="contactPerson" defaultValue={v("contactPerson")} />
        <TextField label="Phone" name="phone" type="tel" inputMode="tel" defaultValue={v("phone")} />
        <TextField label="Email" name="email" type="email" defaultValue={v("email")} />
        <TextField label="TIN" name="tin" defaultValue={v("tin")} hint="Tax identification number, for invoices." />
        <div className="md:col-span-2">
          <TextField label="Address" name="address" defaultValue={v("address")} />
        </div>
        <SelectField
          label="Billing cycle"
          name="billingCycle"
          required
          defaultValue={v("billingCycle") ?? "MONTHLY"}
          options={cycleOptions}
        />
        <TextField
          label="Payment terms (days)"
          name="paymentTermsDays"
          inputMode="numeric"
          required
          defaultValue={v("paymentTermsDays") ?? "30"}
          hint="How many days after the invoice they have to pay."
        />
      </div>

      {state.error ? (
        <p role="alert" className="text-sm text-danger bg-danger-transparent rounded-md px-3 py-2 mt-4 mb-0">
          {state.error}
        </p>
      ) : null}

      <div className="flex items-center gap-2 mt-4">
        <button
          type="submit"
          disabled={pending}
          style={{ opacity: pending ? 0.6 : 1 }}
          className="btn-sm bg-primary border border-primary text-white cursor-pointer py-2"
        >
          {pending ? "Saving…" : defaults.id ? "Save changes" : "Add customer"}
        </button>
        <Link href="/customers" className="btn-sm bg-white border border-border-color text-gray-900">
          Cancel
        </Link>
      </div>
    </form>
  );
}
