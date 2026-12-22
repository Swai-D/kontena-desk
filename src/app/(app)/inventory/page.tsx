import Link from "next/link";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatTZS } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inventory" };
const cats = ["TYRE", "OIL_LUBRICANT", "SPARE_PART", "TOOL", "OTHER"] as const;
const th = "text-left py-2 px-2 font-semibold text-gray-900";
const card = "bg-white border border-border-color rounded-md p-4";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; low?: string; inactive?: string; ok?: string; error?: string }> }) {
  const user = await requireAccess("/inventory");
  const sp = await searchParams;
  const q = sp.q ?? "";
  const category = sp.category ?? "";
  const all = await db.inventoryItem.findMany({
    where: {
      ...(sp.inactive === "1" ? {} : { isActive: true }),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { sku: { contains: q, mode: "insensitive" as const } }] } : {}),
      ...((cats as readonly string[]).includes(category) ? { category: category as (typeof cats)[number] } : {}),
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
  const isLow = (i: { quantity: number; reorderLevel: number }) => i.reorderLevel > 0 && i.quantity <= i.reorderLevel;
  const items = sp.low === "1" ? all.filter(isLow) : all;
  const lowCount = all.filter((i) => i.isActive && isLow(i)).length;
  const value = all.filter((i) => i.isActive).reduce((n, i) => n + i.quantity * i.unitCost, 0);

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Tyres, oil, spare parts and tools"
        actions={can(user.role, "inventory:edit") ? <Link href="/inventory/new" className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1"><i className="icon-plus" /> Add item</Link> : null}
      />
      <FlashMessage ok={sp.ok} error={sp.error} />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <div className={card}><div className="text-xs text-default">Items</div><div className="text-lg text-title font-semibold">{all.filter((i) => i.isActive).length}</div></div>
        <div className={card}><div className="text-xs text-default">Stock value</div><div className="text-lg text-title font-semibold">{formatTZS(value)}</div></div>
        <div className={card}><div className="text-xs text-default">Low or out of stock</div><div className="text-lg font-semibold" style={{ color: lowCount ? "var(--bs-danger, #dc2626)" : undefined }}>{lowCount}</div></div>
      </div>
      <div className={card}>
        <form className="flex flex-wrap items-center gap-2 mb-3">
          <input name="q" defaultValue={q} placeholder="Name or code" aria-label="Search" className={inputClass} style={{ maxWidth: "14rem" }} />
          <select name="category" defaultValue={category} aria-label="Category" className={inputClass} style={{ maxWidth: "12rem" }}>
            <option value="">All categories</option>
            {cats.map((c) => <option key={c} value={c}>{enumLabel(c)}</option>)}
          </select>
          <label className="text-xs text-default inline-flex items-center gap-1"><input type="checkbox" name="low" value="1" defaultChecked={sp.low === "1"} /> Low stock only</label>
          <label className="text-xs text-default inline-flex items-center gap-1"><input type="checkbox" name="inactive" value="1" defaultChecked={sp.inactive === "1"} /> Show deactivated</label>
          <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Filter</button>
          {q || category || sp.low || sp.inactive ? <Link href="/inventory" className="text-xs text-default">Clear</Link> : null}
        </form>
        {items.length === 0 ? <p className="text-xs text-default mb-0">{q || category || sp.low ? "No items match that filter." : "No stock items yet."}</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Item</th><th className={th}>Category</th><th className={th}>On hand</th><th className={th}>Reorder at</th><th className={th}>Unit cost</th><th className={th}>Value</th><th className={th}>Status</th></tr></thead>
            <tbody>{items.map((i) => (
              <tr key={i.id} className="border-b border-border-color last:border-0">
                <td className="py-2.5 px-2 text-xs"><Link href={`/inventory/${i.id}`} className="font-semibold text-primary">{i.name}</Link>{i.sku ? <><br /><span className="text-default">{i.sku}</span></> : null}</td>
                <td className="py-2.5 px-2 text-xs text-default">{enumLabel(i.category)}</td>
                <td className="py-2.5 px-2 text-xs text-title">{i.quantity} {i.unit}</td>
                <td className="py-2.5 px-2 text-xs text-default">{i.reorderLevel || "—"}</td>
                <td className="py-2.5 px-2 text-xs text-default">{formatTZS(i.unitCost)}</td>
                <td className="py-2.5 px-2 text-xs text-title">{formatTZS(i.quantity * i.unitCost)}</td>
                <td className="py-2.5 px-2">{!i.isActive ? <StatusBadge tone="gray">Deactivated</StatusBadge> : i.quantity === 0 ? <StatusBadge tone="danger">Out of stock</StatusBadge> : isLow(i) ? <StatusBadge tone="warning">Low</StatusBadge> : <StatusBadge tone="success">OK</StatusBadge>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
