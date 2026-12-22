import { ConfirmButton } from "@/components/ui/ConfirmButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ItemForm } from "@/components/fleet/ItemForm";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";
import { todayInputValue } from "@/lib/jobs";
import { moveStock, setItemActive } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stock item" };
const card = "bg-white border border-border-color rounded-md p-4";
const lbl = "text-xs text-default mb-1 block";
const th = "text-left py-2 px-2 font-semibold text-gray-900";
const btnPrimary = "btn-sm bg-primary border border-primary text-white cursor-pointer";

export default async function ItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/inventory");
  const { id } = await params;
  const sp = await searchParams;
  const item = await db.inventoryItem.findUnique({ where: { id }, include: { movements: { orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 50, include: { truck: true } } } });
  if (!item) notFound();
  const canEdit = can(user.role, "inventory:edit");
  const trucks = canEdit ? await db.truck.findMany({ orderBy: { plateNumber: "asc" }, select: { id: true, plateNumber: true } }) : [];
  const today = todayInputValue();
  const low = item.reorderLevel > 0 && item.quantity <= item.reorderLevel;

  return (
    <>
      <PageHeader
        title={item.name}
        subtitle={`${enumLabel(item.category)}${item.sku ? ` · ${item.sku}` : ""}${item.location ? ` · ${item.location}` : ""}`}
        actions={<>{!item.isActive ? <StatusBadge tone="gray">Deactivated</StatusBadge> : item.quantity === 0 ? <StatusBadge tone="danger">Out of stock</StatusBadge> : low ? <StatusBadge tone="warning">Low</StatusBadge> : <StatusBadge tone="success">OK</StatusBadge>}<Link href="/inventory" className="btn-sm bg-white border border-border-color text-gray-900">Back to inventory</Link></>}
      />
      <FlashMessage ok={sp.ok} error={sp.error} />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <div className={card}><div className="text-xs text-default">On hand</div><div className="text-lg text-title font-semibold">{item.quantity} {item.unit}</div><div className="text-xs text-default">Reorder at {item.reorderLevel || "—"}</div></div>
        <div className={card}><div className="text-xs text-default">Unit cost (last purchase)</div><div className="text-lg text-title font-semibold">{formatTZS(item.unitCost)}</div></div>
        <div className={card}><div className="text-xs text-default">Stock value</div><div className="text-lg text-title font-semibold">{formatTZS(item.quantity * item.unitCost)}</div></div>
      </div>

      <div className="flex flex-col gap-4">
        {canEdit && item.isActive ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <form action={moveStock} className={card}>
              <h2 className="text-lg text-title mb-3">Receive stock</h2>
              <input type="hidden" name="itemId" value={item.id} /><input type="hidden" name="type" value="IN" />
              <div className="flex flex-col gap-2">
                <div><label htmlFor="in-qty" className={lbl}>Quantity ({item.unit})</label><input id="in-qty" name="quantity" inputMode="numeric" required className={inputClass} /></div>
                <div><label htmlFor="in-cost" className={lbl}>Cost per {item.unit} (TZS)</label><input id="in-cost" name="unitCost" inputMode="numeric" defaultValue={item.unitCost || ""} className={inputClass} /></div>
                <div><label htmlFor="in-date" className={lbl}>Date</label><input id="in-date" name="date" type="date" max={today} defaultValue={today} required className={inputClass} /></div>
                <div><label htmlFor="in-ref" className={lbl}>Receipt / supplier</label><input id="in-ref" name="reference" className={inputClass} /></div>
                <label className="text-xs text-default inline-flex items-center gap-1"><input type="checkbox" name="recordExpense" defaultChecked /> Record the purchase as an expense</label>
                <button type="submit" className={btnPrimary}>Receive</button>
              </div>
            </form>
            <form action={moveStock} className={card}>
              <h2 className="text-lg text-title mb-3">Issue stock</h2>
              <input type="hidden" name="itemId" value={item.id} /><input type="hidden" name="type" value="OUT" />
              <div className="flex flex-col gap-2">
                <div><label htmlFor="out-qty" className={lbl}>Quantity ({item.unit})</label><input id="out-qty" name="quantity" inputMode="numeric" required className={inputClass} /></div>
                <div><label htmlFor="out-truck" className={lbl}>Used on truck</label><select id="out-truck" name="truckId" className={inputClass} defaultValue=""><option value="">Not for a truck</option>{trucks.map((t) => <option key={t.id} value={t.id}>{t.plateNumber}</option>)}</select></div>
                <div><label htmlFor="out-date" className={lbl}>Date</label><input id="out-date" name="date" type="date" max={today} defaultValue={today} required className={inputClass} /></div>
                <div><label htmlFor="out-ref" className={lbl}>Reason / reference</label><input id="out-ref" name="reference" className={inputClass} /></div>
                <button type="submit" className={btnPrimary}>Issue</button>
              </div>
            </form>
            <form action={moveStock} className={card}>
              <h2 className="text-lg text-title mb-3">Adjust count</h2>
              <input type="hidden" name="itemId" value={item.id} /><input type="hidden" name="type" value="ADJUSTMENT" />
              <div className="flex flex-col gap-2">
                <div><label htmlFor="adj-qty" className={lbl}>Change (+ or −)</label><input id="adj-qty" name="quantity" inputMode="numeric" required placeholder="-2 or 5" className={inputClass} /></div>
                <div><label htmlFor="adj-date" className={lbl}>Date</label><input id="adj-date" name="date" type="date" max={today} defaultValue={today} required className={inputClass} /></div>
                <div><label htmlFor="adj-notes" className={lbl}>Why (stock count, damaged…)</label><input id="adj-notes" name="notes" className={inputClass} /></div>
                <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Adjust</button>
              </div>
            </form>
          </div>
        ) : null}

        <div className={card}>
          <h2 className="text-lg text-title mb-3">Movements</h2>
          {item.movements.length === 0 ? <p className="text-xs text-default mb-0">Nothing yet.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Date</th><th className={th}>Type</th><th className={th}>Quantity</th><th className={th}>Details</th></tr></thead>
              <tbody>{item.movements.map((m) => (
                <tr key={m.id} className="border-b border-border-color last:border-0">
                  <td className="py-2 px-2 text-xs text-default">{formatDate(m.date)}</td>
                  <td className="py-2 px-2 text-xs text-title">{m.type === "IN" ? "Received" : m.type === "OUT" ? "Issued" : "Adjusted"}</td>
                  <td className="py-2 px-2 text-xs" style={{ color: m.quantity < 0 ? "var(--bs-danger, #dc2626)" : undefined }}>{m.quantity > 0 ? "+" : ""}{m.quantity} {item.unit}</td>
                  <td className="py-2 px-2 text-xs text-default">{[m.truck?.plateNumber, m.reference, m.notes, m.type === "IN" && m.unitCost ? `@ ${formatTZS(m.unitCost)}` : null].filter(Boolean).join(" · ") || "—"}</td>
                </tr>))}</tbody>
            </table></div>
          )}
          {item.movements.length === 50 ? <p className="text-xs text-default mt-3 mb-0">Showing the latest 50.</p> : null}
        </div>

        {canEdit ? (
          <>
            <div className={card}>
              <form action={setItemActive} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={item.id} /><input type="hidden" name="active" value={item.isActive ? "false" : "true"} />
                <ConfirmButton title="Deactivate item?" message="It will be hidden from the list." ask={item.isActive} className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">{item.isActive ? "Deactivate item" : "Re-activate item"}</ConfirmButton>
                <span className="text-xs text-default">Deactivated items are hidden from the list and cannot be moved.</span>
              </form>
            </div>
            <div><h2 className="text-lg text-title mb-3">Edit item</h2>
              <ItemForm defaults={{ id: item.id, name: item.name, sku: item.sku, category: item.category, unit: item.unit, reorderLevel: item.reorderLevel, unitCost: item.unitCost, location: item.location }} />
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}
