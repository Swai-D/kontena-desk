import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { addDocument, deleteDocument } from "@/app/(app)/trucks/actions";
import { addService, completeService, deleteService } from "@/app/(app)/maintenance/actions";
import { inputClass } from "@/components/ui/FormFields";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { dueState, docTypeLabels, latestDocuments } from "@/lib/fleet";
import { formatDate, formatTZS } from "@/lib/format";

export const btn =
  "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
export const btnPrimary = "btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1 cursor-pointer";
const lbl = "text-xs text-default mb-1 block";
const th = "text-left py-2 px-2 font-semibold text-gray-900";

type TruckOpt = { id: string; plateNumber: string };

export function AddServiceForm({ trucks, truckId, returnTo }: { trucks: TruckOpt[]; truckId?: string; returnTo: string }) {
  return (
    <form action={addService} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
      <input type="hidden" name="returnTo" value={returnTo} />
      {truckId ? (
        <input type="hidden" name="truckId" value={truckId} />
      ) : (
        <div>
          <label htmlFor="svc-truck" className={lbl}>Truck</label>
          <select id="svc-truck" name="truckId" required className={inputClass} defaultValue="">
            <option value="">Select truck…</option>
            {trucks.map((t) => <option key={t.id} value={t.id}>{t.plateNumber}</option>)}
          </select>
        </div>
      )}
      <div>
        <label htmlFor={`svc-title-${truckId ?? "x"}`} className={lbl}>Service</label>
        <input id={`svc-title-${truckId ?? "x"}`} name="title" required placeholder="e.g. Oil and filter change" className={inputClass} />
      </div>
      <div>
        <label htmlFor={`svc-date-${truckId ?? "x"}`} className={lbl}>Due date</label>
        <input id={`svc-date-${truckId ?? "x"}`} name="dueDate" type="date" className={inputClass} />
      </div>
      <div>
        <label htmlFor={`svc-km-${truckId ?? "x"}`} className={lbl}>Or due at odometer (km)</label>
        <input id={`svc-km-${truckId ?? "x"}`} name="dueOdometerKm" inputMode="numeric" className={inputClass} />
      </div>
      <div>
        <label htmlFor={`svc-vendor-${truckId ?? "x"}`} className={lbl}>Garage (optional)</label>
        <input id={`svc-vendor-${truckId ?? "x"}`} name="vendor" className={inputClass} />
      </div>
      <div>
        <button type="submit" className={btnPrimary}>Schedule service</button>
      </div>
    </form>
  );
}

export function AddDocumentForm({ trucks, truckId, returnTo }: { trucks: TruckOpt[]; truckId?: string; returnTo: string }) {
  const k = truckId ?? "x";
  return (
    <form action={addDocument} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
      <input type="hidden" name="returnTo" value={returnTo} />
      {truckId ? (
        <input type="hidden" name="truckId" value={truckId} />
      ) : (
        <div>
          <label htmlFor="doc-truck" className={lbl}>Truck</label>
          <select id="doc-truck" name="truckId" required className={inputClass} defaultValue="">
            <option value="">Select truck…</option>
            {trucks.map((t) => <option key={t.id} value={t.id}>{t.plateNumber}</option>)}
          </select>
        </div>
      )}
      <div>
        <label htmlFor={`doc-type-${k}`} className={lbl}>Document</label>
        <select id={`doc-type-${k}`} name="type" className={inputClass} defaultValue="INSURANCE">
          {Object.entries(docTypeLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`doc-exp-${k}`} className={lbl}>Expires on</label>
        <input id={`doc-exp-${k}`} name="expiresAt" type="date" required className={inputClass} />
      </div>
      <div>
        <label htmlFor={`doc-ref-${k}`} className={lbl}>Reference (optional)</label>
        <input id={`doc-ref-${k}`} name="reference" className={inputClass} />
      </div>
      <div>
        <label htmlFor={`doc-cost-${k}`} className={lbl}>Cost (optional, saved as expense)</label>
        <input id={`doc-cost-${k}`} name="cost" inputMode="numeric" className={inputClass} />
      </div>
      <div>
        <button type="submit" className={btnPrimary}>Save document</button>
      </div>
    </form>
  );
}

type ServiceRow = {
  id: string;
  title: string;
  dueDate: Date | null;
  dueOdometerKm: number | null;
  doneAt: Date | null;
  cost: number | null;
  vendor: string | null;
  truck?: { plateNumber: string };
};

export function ServiceTable({ rows, canEdit, returnTo, showTruck }: { rows: ServiceRow[]; canEdit: boolean; returnTo: string; showTruck?: boolean }) {
  if (rows.length === 0) return <p className="text-xs text-default mb-0">Nothing scheduled.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-default border-b border-border-color">
            {showTruck ? <th className={th}>Truck</th> : null}
            <th className={th}>Service</th>
            <th className={th}>Due</th>
            <th className={th}>Status</th>
            {canEdit ? <th className={th}>Actions</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const state = s.doneAt ? null : dueState(s.dueDate);
            return (
              <tr key={s.id} className="border-b border-border-color last:border-0 align-top">
                {showTruck ? <td className="py-2.5 px-2 text-xs font-semibold text-title">{s.truck?.plateNumber}</td> : null}
                <td className="py-2.5 px-2 text-xs text-title">
                  {s.title}
                  {s.vendor ? <><br /><span className="text-default">{s.vendor}</span></> : null}
                </td>
                <td className="py-2.5 px-2 text-xs text-default">
                  {s.dueDate ? formatDate(s.dueDate) : null}
                  {s.dueDate && s.dueOdometerKm ? <br /> : null}
                  {s.dueOdometerKm ? `${s.dueOdometerKm.toLocaleString("en-US")} km` : null}
                </td>
                <td className="py-2.5 px-2">
                  {s.doneAt ? (
                    <StatusBadge tone="gray">Done {formatDate(s.doneAt)}{s.cost ? ` · ${formatTZS(s.cost)}` : ""}</StatusBadge>
                  ) : state ? (
                    <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
                  ) : (
                    <StatusBadge tone="info">Scheduled</StatusBadge>
                  )}
                </td>
                {canEdit ? (
                  <td className="py-2.5 px-2">
                    {s.doneAt ? null : (
                      <details className="kd-done">
                        <summary className={btn}>Update</summary>
                        <div className="flex flex-col gap-2">
                        <form action={completeService} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="id" value={s.id} />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <input name="doneAt" type="date" aria-label={`Date done for ${s.title}`} className={inputClass} style={{ width: "9.5rem" }} />
                          <input name="odometerKm" inputMode="numeric" placeholder="Odometer km" aria-label={`Odometer for ${s.title}`} className={inputClass} style={{ width: "8rem" }} />
                          <input name="cost" inputMode="numeric" placeholder="Cost TZS" aria-label={`Cost of ${s.title}`} className={inputClass} style={{ width: "8rem" }} />
                          <button type="submit" className={btn}>Mark done</button>
                        </form>
                        <form action={deleteService}>
                          <input type="hidden" name="id" value={s.id} />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <ConfirmButton title="Remove this record?" message="This cannot be undone here." className="text-xs text-danger bg-transparent border-0 p-0 cursor-pointer">Remove</ConfirmButton>
                        </form>
                        </div>
                      </details>
                    )}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type DocRow = { id: string; truckId: string; type: string; reference: string | null; expiresAt: Date; truck?: { plateNumber: string } };

export function DocumentTable({ rows, canEdit, returnTo, showTruck }: { rows: DocRow[]; canEdit: boolean; returnTo: string; showTruck?: boolean }) {
  if (rows.length === 0) return <p className="text-xs text-default mb-0">No documents recorded.</p>;
  const current = new Set(latestDocuments(rows).map((d) => d.id));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-default border-b border-border-color">
            {showTruck ? <th className={th}>Truck</th> : null}
            <th className={th}>Document</th>
            <th className={th}>Expires</th>
            <th className={th}>Status</th>
            {canEdit ? <th className={th}>Actions</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => {
            const state = dueState(d.expiresAt)!;
            return (
              <tr key={d.id} className="border-b border-border-color last:border-0">
                {showTruck ? <td className="py-2.5 px-2 text-xs font-semibold text-title">{d.truck?.plateNumber}</td> : null}
                <td className="py-2.5 px-2 text-xs text-title">
                  {docTypeLabels[d.type] ?? d.type}
                  {d.reference ? <><br /><span className="text-default">{d.reference}</span></> : null}
                </td>
                <td className="py-2.5 px-2 text-xs text-default">{formatDate(d.expiresAt)}</td>
                <td className="py-2.5 px-2">
                  {current.has(d.id) ? (
                    <StatusBadge tone={state.tone}>{state.label.replace(/^Overdue by (.*)$/, "Expired $1 ago")}</StatusBadge>
                  ) : (
                    <StatusBadge tone="gray">Renewed</StatusBadge>
                  )}
                </td>
                {canEdit ? (
                  <td className="py-2.5 px-2">
                    <form action={deleteDocument}>
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="returnTo" value={returnTo} />
                      <ConfirmButton title="Remove this record?" message="This cannot be undone here." className="text-xs text-danger bg-transparent border-0 p-0 cursor-pointer">Remove</ConfirmButton>
                    </form>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
