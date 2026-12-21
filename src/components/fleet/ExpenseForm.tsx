"use client";

import { useActionState, useState } from "react";
import { addExpense, type ExpenseFormState } from "@/app/(app)/expenses/actions";
import { inputClass } from "@/components/ui/FormFields";

type Opt = { id: string; name: string };
const lbl = "text-xs text-default mb-1 block";
const categories = [
  ["FUEL", "Fuel"], ["REPAIRS", "Repairs"], ["TYRES", "Tyres"], ["TOLLS_PARKING", "Tolls & parking"],
  ["DRIVER_ALLOWANCE", "Driver allowance"], ["OFFICE", "Office"], ["INSURANCE_LICENCE", "Insurance & licence"], ["OTHER", "Other"],
] as const;
const methods = [["CASH", "Cash"], ["MOBILE_MONEY", "Mobile money"], ["BANK_TRANSFER", "Bank transfer"], ["CHEQUE", "Cheque"]] as const;

export function ExpenseForm({ trucks, employees, today }: { trucks: Opt[]; employees: Opt[]; today: string }) {
  const [state, action, pending] = useActionState<ExpenseFormState, FormData>(addExpense, {});
  const v = (k: string, f = "") => state.values?.[k] ?? f;
  const [category, setCategory] = useState(v("category", "FUEL"));
  const fuel = category === "FUEL";
  return (
    <form action={action} key={state.values ? JSON.stringify(state.values) : "init"} className="bg-white border border-border-color rounded-md p-4 mb-4">
      <h2 className="text-lg text-title mb-3">Record an expense</h2>
      {state.error ? <div role="alert" className="mb-3 text-sm text-danger bg-danger-transparent rounded-md px-3 py-2">{state.error}</div> : null}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <label htmlFor="category" className={lbl}>Category</label>
          <select id="category" name="category" defaultValue={v("category", "FUEL")} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
            {categories.map(([val, l]) => <option key={val} value={val}>{l}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="amount" className={lbl}>Amount (TZS)</label>
          <input id="amount" name="amount" inputMode="numeric" required defaultValue={v("amount")} className={inputClass} />
        </div>
        <div>
          <label htmlFor="date" className={lbl}>Date</label>
          <input id="date" name="date" type="date" max={today} required defaultValue={v("date", today)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="paymentMethod" className={lbl}>Paid by</label>
          <select id="paymentMethod" name="paymentMethod" defaultValue={v("paymentMethod", "CASH")} className={inputClass}>
            {methods.map(([val, l]) => <option key={val} value={val}>{l}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="truckId" className={lbl}>Truck{fuel ? "" : " (optional)"}</label>
          <select id="truckId" name="truckId" defaultValue={v("truckId")} className={inputClass}>
            <option value="">{fuel ? "Select truck…" : "Not for a specific truck"}</option>
            {trucks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="employeeId" className={lbl}>Driver / staff (optional)</label>
          <select id="employeeId" name="employeeId" defaultValue={v("employeeId")} className={inputClass}>
            <option value="">—</option>
            {employees.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        {fuel ? (
          <>
            <div>
              <label htmlFor="litres" className={lbl}>Litres</label>
              <input id="litres" name="litres" inputMode="decimal" defaultValue={v("litres")} className={inputClass} />
            </div>
            <div>
              <label htmlFor="station" className={lbl}>Station</label>
              <input id="station" name="station" defaultValue={v("station")} className={inputClass} />
            </div>
          </>
        ) : null}
        <div>
          <label htmlFor="odometerKm" className={lbl}>Odometer km (optional)</label>
          <input id="odometerKm" name="odometerKm" inputMode="numeric" defaultValue={v("odometerKm")} className={inputClass} />
        </div>
        <div>
          <label htmlFor="receiptRef" className={lbl}>Receipt no. (optional)</label>
          <input id="receiptRef" name="receiptRef" defaultValue={v("receiptRef")} className={inputClass} />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="description" className={lbl}>Description (optional)</label>
          <input id="description" name="description" defaultValue={v("description")} className={inputClass} />
        </div>
      </div>
      <div className="mt-4">
        <button type="submit" disabled={pending} className="btn-sm bg-primary border border-primary text-white cursor-pointer">{pending ? "Saving…" : "Record expense"}</button>
      </div>
    </form>
  );
}
