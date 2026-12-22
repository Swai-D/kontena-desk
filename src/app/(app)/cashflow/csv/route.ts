import { cashflowData } from "@/lib/report-data";
import { csvResponse, parseRange } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const range = parseRange({ from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined });
  return csvResponse("/cashflow", `cashflow-${range.from}-to-${range.to}.csv`, async () => {
    const d = await cashflowData(range);
    return [["Month", "In (TZS)", "Out (TZS)", "Net (TZS)"], ...d.list.map((m) => [m.month, m.in, m.out, m.net]), ["TOTAL", d.totalIn, d.totalOut, d.totalIn - d.totalOut]];
  });
}
