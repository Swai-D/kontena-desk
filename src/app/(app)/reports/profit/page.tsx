import { Empty, Kpi, RangeFilter, card, td, th } from "@/components/reports/parts";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireAccess } from "@/lib/auth/session";
import { formatDate, formatTZS } from "@/lib/format";
import { profitData } from "@/lib/report-data";
import { parseRange } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profit report" };

const money = "py-2.5 px-2 text-xs text-title";

export default async function ProfitReport({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAccess("/reports/profit");
  const range = parseRange(await searchParams);
  const { byTruck, byRoute, totals: t } = await profitData(range);
  const lossClass = (n: number) => (n < 0 ? "py-2.5 px-2 text-xs text-danger font-semibold" : "py-2.5 px-2 text-xs text-title font-semibold");
  return (
    <>
      <PageHeader
        title="Profit report"
        subtitle={`${formatDate(range.start)} to ${formatDate(new Date(range.end.getTime() - 1))} · what each truck earned after trip pay, fuel and its other costs`}
      />
      <RangeFilter from={range.from} to={range.to} csvHref={`/reports/profit/csv?from=${range.from}&to=${range.to}`} />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-4">
        <Kpi label="Revenue (delivered jobs)" value={formatTZS(t.revenue)} sub={`${t.trips} trips`} />
        <Kpi label="Driver trip pay" value={formatTZS(t.tripPay)} />
        <Kpi label="Fuel" value={formatTZS(t.fuel)} sub={t.litres ? `${Math.round(t.litres).toLocaleString("en-US")} litres` : "No litres recorded"} />
        <Kpi label="Other truck costs" value={formatTZS(t.otherCosts)} sub="Repairs, tyres, tolls and so on" />
        <Kpi label="Profit" value={formatTZS(t.profit)} sub={t.revenue ? `${Math.round((t.profit / t.revenue) * 100)}% of revenue` : undefined} />
      </div>

      <div className="flex flex-col gap-4">
        <div className={card}>
          <h2 className="text-lg text-title mb-3">By truck</h2>
          {byTruck.length === 0 ? <Empty>No deliveries or truck costs in this period.</Empty> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color">
                <th className={th}>Truck</th><th className={th}>Trips</th><th className={th}>Revenue</th><th className={th}>Trip pay</th><th className={th}>Fuel</th><th className={th}>Other costs</th><th className={th}>Profit</th><th className={th}>Profit per trip</th><th className={th}>Fuel per trip</th>
              </tr></thead>
              <tbody>{byTruck.map((r) => (
                <tr key={r.name} className="border-b border-border-color last:border-0" data-truck={r.name}>
                  <td className={money}>{r.name}</td><td className={td}>{r.trips}</td>
                  <td className={money}>{formatTZS(r.revenue)}</td><td className={td}>{formatTZS(r.tripPay)}</td>
                  <td className={td}>{formatTZS(r.fuel)}{r.litres ? <span className="block text-[11px]">{Math.round(r.litres).toLocaleString("en-US")} L</span> : null}</td>
                  <td className={td}>{formatTZS(r.otherCosts)}</td>
                  <td className={lossClass(r.profit)}>{formatTZS(r.profit)}</td>
                  <td className={td}>{r.trips ? formatTZS(Math.round(r.profit / r.trips)) : "–"}</td>
                  <td className={td}>{r.trips ? formatTZS(Math.round(r.fuel / r.trips)) : "–"}</td>
                </tr>))}</tbody>
            </table></div>
          )}
          <p className="text-xs text-default mt-3 mb-0">Only costs recorded against a truck are counted here. Office costs, salaries and costs with no truck are not.</p>
        </div>

        <div className={card}>
          <h2 className="text-lg text-title mb-3">By route (before fuel)</h2>
          {byRoute.length === 0 ? <Empty>No deliveries in this period.</Empty> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color">
                <th className={th}>Route</th><th className={th}>Trips</th><th className={th}>Revenue</th><th className={th}>Trip pay</th><th className={th}>Margin</th><th className={th}>Margin per trip</th>
              </tr></thead>
              <tbody>{byRoute.map((r) => (
                <tr key={r.name} className="border-b border-border-color last:border-0">
                  <td className={money}>{r.name}</td><td className={td}>{r.trips}</td><td className={money}>{formatTZS(r.revenue)}</td><td className={td}>{formatTZS(r.tripPay)}</td>
                  <td className={lossClass(r.margin)}>{formatTZS(r.margin)}</td><td className={td}>{formatTZS(Math.round(r.margin / r.trips))}</td>
                </tr>))}</tbody>
            </table></div>
          )}
          <p className="text-xs text-default mt-3 mb-0">Fuel is bought for a truck, not for a route, so routes show revenue minus trip pay only.</p>
        </div>
      </div>
    </>
  );
}
