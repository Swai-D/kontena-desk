export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The month as a range from its first day up to (not including) the first day of the next month. */
export function monthRange(month: string) {
  const start = new Date(`${month}-01T00:00:00+03:00`);
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start, end: new Date(`${next}-01T00:00:00+03:00`) };
}

export const shiftMonth = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

export const netPay = (e: { baseSalary: number; tripPay: number; allowances: number; deductions: number; advances: number }) =>
  e.baseSalary + e.tripPay + e.allowances - e.deductions - e.advances;

/** Totals for a month's payroll entries: what is owed, what has been paid and what is still to pay. */
export function payrollTotals(entries: readonly { netPay: number; paidAt?: Date | string | null }[]) {
  const total = entries.reduce((sum, entry) => sum + entry.netPay, 0);
  const paid = entries.reduce((sum, entry) => (entry.paidAt ? sum + entry.netPay : sum), 0);
  return { total, paid, remaining: total - paid };
}
