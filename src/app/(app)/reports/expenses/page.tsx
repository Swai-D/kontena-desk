import { Empty, Kpi, RangeFilter, Share, card, th } from "@/components/reports/parts";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireAccess } from "@/lib/auth/session";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";
import { expensesData } from "@/lib/report-data";
import { parseRange } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "Expenses report" };

function Breakdown({ title, rows, total, label }: { title: string; rows: { name: string; amount: number }[]; total: number; label?: (n: string) => string }) {
  return (
    <div className={card}>
      <h2 className="text-lg text-title mb-3">{title}</h2>
      {rows.length === 0 ? <Empty>No expenses in this period.</Empty> : (
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Name</th><th className={th}>Amount</th><th className={th}>Share</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.name} className="border-b border-border-color last:border-0">
              <td className="py-2.5 px-2 text-xs text-title">{label ? label(r.name) : r.name}</td><td className="py-2.5 px-2 text-xs text-title">{formatTZS(r.amount)}</td><td className="py-2.5 px-2 text-xs"><Share value={r.amount} total={total} /></td>
            </tr>))}</tbody>
        </table></div>
      )}
    </div>
  );
}

export default async function ExpensesReport({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAccess("/reports/expenses");
  const range = parseRange(await searchParams);
  const d = await expensesData(range);
  return (
    <>
      <PageHeader title="Expenses report" subtitle={`${formatDate(range.start)} to ${formatDate(new Date(range.end.getTime() - 1))}`} />
      <RangeFilter from={range.from} to={range.to} csvHref={`/reports/expenses/csv?from=${range.from}&to=${range.to}`} />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <Kpi label="Total expenses" value={formatTZS(d.total)} sub={`${d.rows.length} entries`} />
        <Kpi label="Fuel" value={formatTZS(d.fuelTotal)} sub={d.litres ? `${d.litres.toLocaleString("en-US", { maximumFractionDigits: 1 })} L · avg ${formatTZS(d.avgPerLitre)}/L` : "No litres recorded"} />
        <Kpi label="Salaries paid" value={formatTZS(d.byCategory.find((c) => c.name === "SALARIES")?.amount ?? 0)} sub="From Payroll, once marked paid" />
      </div>
      <div className="flex flex-col gap-4">
        <Breakdown title="By category" rows={d.byCategory} total={d.total} label={enumLabel} />
        <Breakdown title="By truck" rows={d.byTruck} total={d.total} />
        <Breakdown title="By payment method" rows={d.byMethod} total={d.total} label={enumLabel} />
      </div>
    </>
  );
}
