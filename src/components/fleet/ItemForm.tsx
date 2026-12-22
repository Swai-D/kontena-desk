"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveItem, type ItemFormState } from "@/app/(app)/inventory/actions";
import { SelectField, TextField } from "@/components/ui/FormFields";

export type ItemDefaults = { id?: string; name?: string; sku?: string | null; category?: string; unit?: string; reorderLevel?: number; unitCost?: number; location?: string | null };
const cats = [{ value: "SPARE_PART", label: "Spare part" }, { value: "TYRE", label: "Tyre" }, { value: "OIL_LUBRICANT", label: "Oil & lubricant" }, { value: "TOOL", label: "Tool" }, { value: "OTHER", label: "Other" }];

export function ItemForm({ defaults = {} }: { defaults?: ItemDefaults }) {
  const [state, action, pending] = useActionState<ItemFormState, FormData>(saveItem, {});
  const v = (k: string): string | undefined => state.values?.[k] ?? ((defaults as Record<string, unknown>)[k] == null ? undefined : String((defaults as Record<string, unknown>)[k]));
  return (
    <form action={action} key={state.values ? JSON.stringify(state.values) : "init"} className="bg-white border border-border-color rounded-md p-4">
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      {state.error ? <div role="alert" className="mb-3 text-sm text-danger bg-danger-transparent rounded-md px-3 py-2">{state.error}</div> : null}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <TextField label="Item name" name="name" required defaultValue={v("name")} placeholder="e.g. 315/80R22.5 tyre" />
        <TextField label="Code / SKU (optional)" name="sku" defaultValue={v("sku")} />
        <SelectField label="Category" name="category" required defaultValue={v("category") ?? "SPARE_PART"} options={cats} />
        <TextField label="Unit" name="unit" required defaultValue={v("unit") ?? "pcs"} hint="pcs, litres, sets…" />
        <TextField label="Reorder level" name="reorderLevel" inputMode="numeric" defaultValue={v("reorderLevel") ?? "0"} hint="Warn when stock falls to this number." />
        <TextField label="Unit cost (TZS)" name="unitCost" inputMode="numeric" defaultValue={v("unitCost")} />
        {defaults.id ? null : <TextField label="Opening quantity" name="openingQuantity" inputMode="numeric" defaultValue={v("openingQuantity") ?? "0"} hint="What is on the shelf today." />}
        <TextField label="Where it is kept" name="location" defaultValue={v("location")} />
      </div>
      <div className="flex gap-2 mt-4">
        <button type="submit" disabled={pending} className="btn-sm bg-primary border border-primary text-white cursor-pointer">{pending ? "Saving…" : defaults.id ? "Save changes" : "Add item"}</button>
        <Link href={defaults.id ? `/inventory/${defaults.id}` : "/inventory"} className="btn-sm bg-white border border-border-color text-gray-900">Cancel</Link>
      </div>
    </form>
  );
}
