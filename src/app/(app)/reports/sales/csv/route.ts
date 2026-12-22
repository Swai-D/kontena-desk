import { containerSizeLabel, formatDate } from "@/lib/format";
import { salesData } from "@/lib/report-data";
import { csvResponse, parseRange } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const range = parseRange({ from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined });
  return csvResponse("/reports/sales", `sales-${range.from}-to-${range.to}.csv`, async () => {
    const d = await salesData(range);
    return [
      ["Job", "Delivered", "Customer", "Pickup", "Drop-off", "Size", "Container", "Truck", "Driver", "Price (TZS)", "Extra charges (TZS)", "Total (TZS)"],
      ...d.jobs.map((j) => [j.jobNumber, formatDate(j.deliveredAt), j.customer.name, j.pickup.name, j.dropoff.name, containerSizeLabel(j.containerSize), j.containerNumber, j.truck?.plateNumber ?? "", j.driver?.fullName ?? "", j.price, j.extraCharges, d.amount(j)]),
      ["TOTAL", "", "", "", "", "", "", "", "", "", "", d.revenue],
    ];
  });
}
