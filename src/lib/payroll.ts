import "server-only";
import { db } from "@/lib/db";
import { todayInputValue } from "@/lib/jobs";
import { monthRange as rangeOfMonth } from "@/lib/payroll-calc";

export { MONTH, monthRange, netPay, payrollTotals, shiftMonth } from "@/lib/payroll-calc";

export const currentMonth = () => todayInputValue().slice(0, 7);

/** Trip pay earned in a month: what each driver was owed for jobs delivered in it. */
export async function tripPayByDriver(month: string): Promise<Map<string, { trips: number; pay: number }>> {
  const { start, end } = rangeOfMonth(month);
  const rows = await db.job.groupBy({
    by: ["driverId"],
    where: { status: "DELIVERED", driverId: { not: null }, deliveredAt: { gte: start, lt: end } },
    _count: true,
    _sum: { driverTripPay: true },
  });
  return new Map(rows.map((r) => [r.driverId!, { trips: r._count, pay: r._sum.driverTripPay ?? 0 }]));
}
