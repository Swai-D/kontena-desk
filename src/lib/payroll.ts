import "server-only";
import { db } from "@/lib/db";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";

export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const currentMonth = () => todayInputValue().slice(0, 7);

export function monthRange(month: string) {
  const start = parseLocalDate(`${month}-01`)!;
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start, end: parseLocalDate(`${next}-01`)! };
}

export const shiftMonth = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** Trip pay earned in a month: what each driver was owed for jobs delivered in it. */
export async function tripPayByDriver(month: string): Promise<Map<string, { trips: number; pay: number }>> {
  const { start, end } = monthRange(month);
  const rows = await db.job.groupBy({
    by: ["driverId"],
    where: { status: "DELIVERED", driverId: { not: null }, deliveredAt: { gte: start, lt: end } },
    _count: true,
    _sum: { driverTripPay: true },
  });
  return new Map(rows.map((r) => [r.driverId!, { trips: r._count, pay: r._sum.driverTripPay ?? 0 }]));
}

export const netPay = (e: { baseSalary: number; tripPay: number; allowances: number; deductions: number; advances: number }) =>
  e.baseSalary + e.tripPay + e.allowances - e.deductions - e.advances;
