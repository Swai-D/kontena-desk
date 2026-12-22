import { enumLabel, formatDate } from "@/lib/format";
import { expensesData } from "@/lib/report-data";
import { csvResponse, parseRange } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const range = parseRange({ from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined });
  return csvResponse("/reports/expenses", `expenses-${range.from}-to-${range.to}.csv`, async () => {
    const d = await expensesData(range);
    return [
      ["Date", "Category", "Amount (TZS)", "Paid by", "Truck", "Staff", "Litres", "Station", "Odometer km", "Receipt", "Description"],
      ...d.rows.map((e) => [formatDate(e.date), enumLabel(e.category), e.amount, enumLabel(e.paymentMethod), e.truck?.plateNumber ?? "", e.employee?.fullName ?? "", e.litres, e.station, e.odometerKm, e.receiptRef, e.description]),
      ["TOTAL", "", d.total, "", "", "", "", "", "", "", ""],
    ];
  });
}
