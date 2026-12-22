import { Empty, Kpi, RangeFilter, card, td, th } from "@/components/reports/parts";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireAccess } from "@/lib/auth/session";
import { formatDate, formatTZS } from "@/lib/format";
import { cashflowData } from "@/lib/report-data";
import { darMonth, parseRange } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cash flow" };

export default async function CashFlow({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAccess("/cashflow");
  const sp = await searchParams;
  const sixAgo = new Date();
  sixAgo.setMonth(sixAgo.getMonth() - 5);
  const range = parseRange(sp, `${darMonth(sixAgo)}-01`);
  const d = await cashflowData(range);
  return (
    <>
      <PageHeader title="Cash flow" subtitle={`${formatDate(range.start)} to ${formatDate(new Date(range.end.getTime() - 1))} · by the date money was received or spent`} />
      <RangeFilter from={range.from} to={range.to} csvHref={`/cashflow/csv?from=${range.from}&to=${range.to}`} />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <Kpi label="Money in (customer payments)" value={formatTZS(d.totalIn)} />
        <Kpi label="Money out (expenses)" value={formatTZS(d.totalOut)} />
        <Kpi label="Net" value={formatTZS(d.totalIn - d.totalOut)} />
      </div>
      <div className={card}>
        {d.list.length === 0 ? <Empty>No money moved in this period.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Month</th><th className={th}>In</th><th className={th}>Out</th><th className={th}>Net</th></tr></thead>
            <tbody>{d.list.map((m) => (
              <tr key={m.month} className="border-b border-border-color last:border-0">
                <td className="py-2.5 px-2 text-xs text-title">{m.month}</td><td className={td}>{formatTZS(m.in)}</td><td className={td}>{formatTZS(m.out)}</td>
                <td className="py-2.5 px-2 text-xs" style={{ color: m.net < 0 ? "var(--bs-danger, #dc2626)" : undefined }}>{formatTZS(m.net)}</td>
              </tr>))}</tbody>
          </table></div>
        )}
        <p className="text-xs text-default mt-3 mb-0">Salaries are not included until payroll is added, so real profit is lower than the net shown.</p>
      </div>
    </>
  );
}
