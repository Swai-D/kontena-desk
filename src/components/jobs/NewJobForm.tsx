"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createJob, type JobFormState } from "@/app/(app)/jobs/actions";
import { inputClass } from "@/components/ui/FormFields";

type Option = { id: string; name: string };
export type RateOption = { fromId: string; toId: string; size: string; customerId: string | null; price: number };

const label = "text-sm font-semibold text-gray-900 mb-1 block";
const tzs = (n: number) => `TZS ${n.toLocaleString("en-US")}`;

export function NewJobForm({
  customers,
  locations,
  trucks,
  trailers,
  drivers,
  rates,
  today,
  canOverridePrice,
  defaultTruckId,
}: {
  customers: Option[];
  locations: Option[];
  trucks: Option[];
  trailers: Option[];
  drivers: Option[];
  rates: RateOption[];
  today: string;
  canOverridePrice: boolean;
  defaultTruckId?: string;
}) {
  const [state, action, pending] = useActionState<JobFormState, FormData>(createJob, {});
  const v = (k: string, fallback = "") => state.values?.[k] ?? fallback;
  // React will not change a select's default after it mounts, so remount the selects after a failed save.
  const remount = state.values ? JSON.stringify(state.values) : "initial";
  const [customerId, setCustomerId] = useState(v("customerId"));
  const [pickupId, setPickupId] = useState(v("pickupId"));
  const [dropoffId, setDropoffId] = useState(v("dropoffId"));
  const [size, setSize] = useState(v("containerSize", "FT20"));

  // Display only: the server looks the price up again when the job is saved.
  const matches = rates.filter((r) => r.fromId === pickupId && r.toId === dropoffId && r.size === size);
  const specific = matches.find((r) => r.customerId && r.customerId === customerId);
  const standard = matches.find((r) => !r.customerId);
  const shown = specific ?? standard;
  const ready = pickupId && dropoffId && pickupId !== dropoffId;

  return (
    <form action={action} className="bg-white border border-border-color rounded-md p-4">
      {state.error ? (
        <div role="alert" className="mb-3 text-sm text-danger bg-danger-transparent rounded-md px-3 py-2">
          {state.error}
        </div>
      ) : null}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label htmlFor="customerId" className={label}>Customer <span className="text-danger">*</span></label>
          <select key={remount} id="customerId" name="customerId" required defaultValue={v("customerId")} onChange={(e) => setCustomerId(e.target.value)} className={inputClass}>
            <option value="">Select customer…</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="scheduledDate" className={label}>Job date <span className="text-danger">*</span></label>
          <input id="scheduledDate" name="scheduledDate" type="date" required defaultValue={v("scheduledDate", today)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="pickupId" className={label}>Pickup <span className="text-danger">*</span></label>
          <select key={remount} id="pickupId" name="pickupId" required defaultValue={v("pickupId")} onChange={(e) => setPickupId(e.target.value)} className={inputClass}>
            <option value="">Select pickup…</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="dropoffId" className={label}>Drop-off <span className="text-danger">*</span></label>
          <select key={remount} id="dropoffId" name="dropoffId" required defaultValue={v("dropoffId")} onChange={(e) => setDropoffId(e.target.value)} className={inputClass}>
            <option value="">Select drop-off…</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="containerSize" className={label}>Container size <span className="text-danger">*</span></label>
          <select key={remount} id="containerSize" name="containerSize" required defaultValue={v("containerSize", "FT20")} onChange={(e) => setSize(e.target.value)} className={inputClass}>
            <option value="FT20">20ft</option>
            <option value="FT40">40ft</option>
          </select>
        </div>
        <div>
          <span className={label}>Price</span>
          <div className="text-sm rounded-md px-3 py-2 bg-gray-transparent" aria-live="polite">
            {!ready ? (
              <span className="text-default">Pick a route to see the rate.</span>
            ) : shown ? (
              <>
                <strong className="text-title">{tzs(shown.price)}</strong>{" "}
                <span className="text-default">({specific ? "customer rate" : "standard rate"})</span>
              </>
            ) : (
              <span className="text-danger">No rate for this route and size.</span>
            )}
          </div>
        </div>
        {canOverridePrice ? (
          <div>
            <label htmlFor="priceOverride" className={label}>Override price (optional)</label>
            <input id="priceOverride" name="priceOverride" inputMode="numeric" defaultValue={v("priceOverride")} placeholder="Leave empty to use the rate" className={inputClass} />
          </div>
        ) : null}
        <div>
          <label htmlFor="containerNumber" className={label}>Container number</label>
          <input id="containerNumber" name="containerNumber" defaultValue={v("containerNumber")} placeholder="e.g. MSKU1234567" className={inputClass} />
        </div>
        <div>
          <label htmlFor="reference" className={label}>Booking / delivery order reference</label>
          <input id="reference" name="reference" defaultValue={v("reference")} className={inputClass} />
        </div>
        <div>
          <label htmlFor="truckId" className={label}>Truck (optional)</label>
          <select id="truckId" name="truckId" defaultValue={v("truckId", defaultTruckId)} className={inputClass}>
            <option value="">Assign later</option>
            {trucks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="trailerId" className={label}>Trailer (optional)</label>
          <select id="trailerId" name="trailerId" defaultValue={v("trailerId")} className={inputClass}>
            <option value="">Assign later</option>
            {trailers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="driverId" className={label}>Driver (optional)</label>
          <select id="driverId" name="driverId" defaultValue={v("driverId")} className={inputClass}>
            <option value="">Assign later</option>
            {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div className="md:col-span-2">
          <label htmlFor="notes" className={label}>Notes</label>
          <input id="notes" name="notes" defaultValue={v("notes")} className={inputClass} />
        </div>
      </div>
      <div className="flex gap-2 mt-4">
        <button type="submit" disabled={pending} className="btn-sm bg-primary border border-primary text-white cursor-pointer">
          {pending ? "Saving…" : "Create job"}
        </button>
        <Link href="/jobs" className="btn-sm bg-white border border-border-color text-gray-900">Cancel</Link>
      </div>
    </form>
  );
}
