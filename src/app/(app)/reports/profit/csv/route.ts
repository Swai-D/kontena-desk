import { profitData } from "@/lib/report-data";
import { csvResponse, parseRange } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const range = parseRange({ from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined });
  return csvResponse("/reports/profit", `profit-${range.from}-to-${range.to}.csv`, async () => {
    const { byTruck, byRoute, totals: t } = await profitData(range);
    return [
      ["Truck", "Trips", "Revenue (TZS)", "Trip pay (TZS)", "Fuel (TZS)", "Litres", "Other costs (TZS)", "Profit (TZS)"],
      ...byTruck.map((r) => [r.name, r.trips, r.revenue, r.tripPay, r.fuel, r.litres, r.otherCosts, r.profit]),
      ["TOTAL", t.trips, t.revenue, t.tripPay, t.fuel, t.litres, t.otherCosts, t.profit],
      [],
      ["Route", "Trips", "Revenue (TZS)", "Trip pay (TZS)", "Margin before fuel (TZS)"],
      ...byRoute.map((r) => [r.name, r.trips, r.revenue, r.tripPay, r.margin]),
    ];
  });
}
