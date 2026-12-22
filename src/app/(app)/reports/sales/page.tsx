import { Empty, Kpi, RangeFilter, Share, card, td, th } from "@/components/reports/parts";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireAccess } from "@/lib/auth/session";
import { formatDate, formatTZS } from "@/lib/format";
import { salesData } from "@/lib/report-data";
import { parseRange } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sales report" };

function Breakdown({ title, rows, total }: { title: string; rows: { name: string; jobs: number; revenue: number }[]; total: number }) {
  return (
    <div className={card}>
      <h2 className="text-lg text-title mb-3">{title}</h2>
      {rows.length === 0 ? <Empty>No deliveries in this period.</Empty> : (
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Name</th><th className={th}>Jobs</th><th className={th}>Revenue</th><th className={th}>Share</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.name} className="border-b border-border-color last:border-0">
              <td className="py-2.5 px-2 text-xs text-title">{r.name}</td><td className={td}>{r.jobs}</td><td className="py-2.5 px-2 text-xs text-title">{formatTZS(r.revenue)}</td><td className="py-2.5 px-2 text-xs"><Share value={r.revenue} total={total} /></td>
            </tr>))}</tbody>
        </table></div>
      )}
    </div>
  );
}

export default async function SalesReport({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAccess("/reports/sales");
  const range = parseRange(await searchParams);
  const d = await salesData(range);
  return (
    <>
      <PageHeader title="Sales report" subtitle={`${formatDate(range.start)} to ${formatDate(new Date(range.end.getTime() - 1))} · revenue is counted when a job is delivered`} />
      <RangeFilter from={range.from} to={range.to} csvHref={`/reports/sales/csv?from=${range.from}&to=${range.to}`} />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <Kpi label="Revenue (delivered jobs)" value={formatTZS(d.revenue)} sub={`${d.jobs.length} jobs${d.jobs.length ? ` · avg ${formatTZS(d.revenue / d.jobs.length)}` : ""}`} />
        <Kpi label="Invoiced in period" value={formatTZS(d.invoiced)} sub={`${d.invoiceCount} invoices`} />
        <Kpi label="Collected in period" value={formatTZS(d.collected)} />
        <Kpi label="Owed by customers now" value={formatTZS(d.outstanding)} sub="Sent and part-paid invoices" />
      </div>
      <div className="flex flex-col gap-4">
        <Breakdown title="By customer" rows={d.byCustomer} total={d.revenue} />
        <Breakdown title="By route" rows={d.byRoute} total={d.revenue} />
        <Breakdown title="By truck" rows={d.byTruck} total={d.revenue} />
      </div>
    </>
  );
}
