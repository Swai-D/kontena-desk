import { Empty, Kpi, RangeFilter, Share, card, td, th } from "@/components/reports/parts";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { requireAccess } from "@/lib/auth/session";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";
import { inventoryData } from "@/lib/report-data";
import { parseRange } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inventory report" };

export default async function InventoryReport({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAccess("/reports/inventory");
  const range = parseRange(await searchParams);
  const d = await inventoryData(range);
  const usage = d.usageByTruck.reduce((n, u) => n + u.value, 0);
  return (
    <>
      <PageHeader title="Inventory report" subtitle={`Stock now, and movements from ${formatDate(range.start)} to ${formatDate(new Date(range.end.getTime() - 1))}`} />
      <RangeFilter from={range.from} to={range.to} csvHref={`/reports/inventory/csv?from=${range.from}&to=${range.to}`} />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
        <Kpi label="Stock value now" value={formatTZS(d.value)} sub={`${d.rows.length} active items`} />
        <Kpi label="Low or out of stock" value={String(d.low.length)} />
        <Kpi label="Bought in period" value={formatTZS(d.purchased)} />
        <Kpi label="Used on trucks in period" value={formatTZS(usage)} />
      </div>
      <div className="flex flex-col gap-4">
        <div className={card}>
          <h2 className="text-lg text-title mb-3">Stock and movements</h2>
          {d.rows.length === 0 ? <Empty>No stock items yet.</Empty> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Item</th><th className={th}>Category</th><th className={th}>Received</th><th className={th}>Issued</th><th className={th}>Adjusted</th><th className={th}>On hand</th><th className={th}>Value</th><th className={th}>Status</th></tr></thead>
              <tbody>{d.rows.map((i) => (
                <tr key={i.id} className="border-b border-border-color last:border-0">
                  <td className="py-2.5 px-2 text-xs text-title">{i.name}</td><td className={td}>{enumLabel(i.category)}</td>
                  <td className={td}>{i.received || "—"}</td><td className={td}>{i.issued || "—"}</td><td className={td}>{i.adjusted ? (i.adjusted > 0 ? "+" : "") + i.adjusted : "—"}</td>
                  <td className="py-2.5 px-2 text-xs text-title">{i.quantity} {i.unit}</td><td className="py-2.5 px-2 text-xs text-title">{formatTZS(i.value)}</td>
                  <td className="py-2.5 px-2">{i.quantity === 0 ? <StatusBadge tone="danger">Out of stock</StatusBadge> : i.low ? <StatusBadge tone="warning">Low</StatusBadge> : <StatusBadge tone="success">OK</StatusBadge>}</td>
                </tr>))}</tbody>
            </table></div>
          )}
        </div>
        <div className={card}>
          <h2 className="text-lg text-title mb-3">Stock used by truck (at cost)</h2>
          {d.usageByTruck.length === 0 ? <Empty>Nothing was issued in this period.</Empty> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Truck</th><th className={th}>Value used</th><th className={th}>Share</th></tr></thead>
              <tbody>{d.usageByTruck.map((u) => (
                <tr key={u.name} className="border-b border-border-color last:border-0"><td className="py-2.5 px-2 text-xs text-title">{u.name}</td><td className="py-2.5 px-2 text-xs text-title">{formatTZS(u.value)}</td><td className="py-2.5 px-2 text-xs"><Share value={u.value} total={usage} /></td></tr>))}</tbody>
            </table></div>
          )}
        </div>
      </div>
    </>
  );
}
