import { RevenueChart } from "@/components/dashboard/RevenueChart";
import { Empty, Kpi, RangeFilter, card, td, th } from "@/components/reports/parts";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireAccess } from "@/lib/auth/session";
import { formatDate, formatTZS } from "@/lib/format";
import { cashflowData } from "@/lib/report-data";
import { darMonth, parseRange } from "@/lib/reports";

const monthName = (month: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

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
        <Kpi label="Money out (expenses and salaries)" value={formatTZS(d.totalOut)} />
        <Kpi label="Net" value={formatTZS(d.totalIn - d.totalOut)} />
      </div>
      {d.list.length > 0 ? (
        <div className={`${card} mb-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg text-title mb-0">Money in and out by month</h2>
            <p className="text-xs text-default mb-0 flex gap-3">
              <span><i className="ph-fill ph-circle text-success" /> Money in</span>
              <span><i className="ph-fill ph-circle text-orange" /> Money out</span>
            </p>
          </div>
          <RevenueChart labels={d.list.map((m) => monthName(m.month))} revenue={d.list.map((m) => m.in)} expenses={d.list.map((m) => m.out)} names={["Money in", "Money out"]} height={280} />
        </div>
      ) : null}
      <div className={card}>
        {d.list.length === 0 ? <Empty>No money moved in this period.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Month</th><th className={th}>In</th><th className={th}>Out</th><th className={th}>Net</th></tr></thead>
            <tbody>{d.list.map((m) => (
              <tr key={m.month} className="border-b border-border-color last:border-0">
                <td className="py-2.5 px-2 text-xs text-title">{monthName(m.month)}</td><td className={td}>{formatTZS(m.in)}</td><td className={td}>{formatTZS(m.out)}</td>
                <td className="py-2.5 px-2 text-xs" style={{ color: m.net < 0 ? "var(--bs-danger, #dc2626)" : undefined }}>{formatTZS(m.net)}</td>
              </tr>))}</tbody>
          </table></div>
        )}
        <p className="text-xs text-default mt-3 mb-0">Salaries count as money out when they are marked paid in Payroll.</p>
      </div>
    </>
  );
}
