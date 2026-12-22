import { enumLabel } from "@/lib/format";
import { inventoryData } from "@/lib/report-data";
import { csvResponse, parseRange } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const range = parseRange({ from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined });
  return csvResponse("/reports/inventory", `inventory-${range.from}-to-${range.to}.csv`, async () => {
    const d = await inventoryData(range);
    return [
      ["Item", "Code", "Category", "Unit", "Received in period", "Issued in period", "Adjusted in period", "On hand", "Reorder level", "Unit cost (TZS)", "Value (TZS)"],
      ...d.rows.map((i) => [i.name, i.sku, enumLabel(i.category), i.unit, i.received, i.issued, i.adjusted, i.quantity, i.reorderLevel, i.unitCost, i.value]),
      ["TOTAL", "", "", "", "", "", "", "", "", "", d.value],
    ];
  });
}
