import "server-only";
import type { UserRole } from "@/generated/prisma/client";
import { canAccess } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { docTypeLabels, latestDocuments } from "@/lib/fleet";
import { daysUntil } from "@/lib/format";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";
import { getAlerts } from "@/lib/queries/alerts";
import { darDay, darMonth, parseRange, type Range } from "@/lib/reports";
import { expensesData, profitData, salesData } from "@/lib/report-data";
import { serviceDue } from "@/lib/truck-insights";

/**
 * Read-only tools the advisor can call. Each tool belongs to one page of the app and is offered only to
 * roles that may open that page, so the assistant can never see more than the person could on screen.
 * Results never include phone numbers, emails, tax numbers or licence numbers.
 */
export type ToolDef = {
  name: string;
  description: string;
  parameters: { type: "object"; properties: Record<string, { type: string; description: string }>; required?: string[] };
  /** The page that decides who may use the tool. */
  path: string;
  run: (args: Record<string, unknown>, role: UserRole) => Promise<unknown>;
};

const period = { from: { type: "string", description: "First day, yyyy-mm-dd. Default: first day of this month." }, to: { type: "string", description: "Last day, yyyy-mm-dd. Default: today." } };
const rangeOf = (a: Record<string, unknown>): Range => parseRange({ from: typeof a.from === "string" ? a.from : undefined, to: typeof a.to === "string" ? a.to : undefined });
const top = <T,>(rows: T[], n = 10) => ({ shown: Math.min(rows.length, n), total: rows.length, rows: rows.slice(0, n) });
const day = (d: Date | null | undefined) => (d ? darDay(d) : null);

/** Open invoices with what is still owed on each. */
async function openInvoices() {
  const open = await db.invoice.findMany({ where: { status: { in: ["SENT", "PARTIAL"] } }, include: { customer: { select: { name: true } } } });
  const ids = open.map((o) => o.id);
  const [paid, credits] = ids.length
    ? await Promise.all([
        db.payment.groupBy({ by: ["invoiceId"], where: { invoiceId: { in: ids }, reversedAt: null }, _sum: { amount: true } }),
        db.creditNote.groupBy({ by: ["invoiceId"], where: { invoiceId: { in: ids }, voidedAt: null }, _sum: { amount: true } }),
      ])
    : [[], []];
  const p = new Map(paid.map((x) => [x.invoiceId, x._sum.amount ?? 0]));
  const c = new Map(credits.map((x) => [x.invoiceId, x._sum.amount ?? 0]));
  return open.map((i) => ({ number: i.number, customer: i.customer.name, issued: day(i.issueDate), due: day(i.dueDate), total: i.total, balance: i.total - (p.get(i.id) ?? 0) - (c.get(i.id) ?? 0), daysOverdue: Math.max(0, -daysUntil(i.dueDate)) }));
}

/** Adds the latest logged follow-up and any promised payment date to each debtor (for the biggest 10). */
async function withFollowUps<T extends { customer: string }>(debtors: T[]) {
  const names = debtors.slice(0, 10).map((d) => d.customer);
  const reminders = names.length ? await db.paymentReminder.findMany({ where: { customer: { name: { in: names } } }, orderBy: { createdAt: "desc" }, include: { customer: { select: { name: true } } } }) : [];
  return debtors.map((d) => {
    const mine = reminders.filter((r) => r.customer.name === d.customer);
    const last = mine[0];
    const promise = mine.find((r) => r.promisedDate);
    return { ...d, lastFollowUp: last ? { date: day(last.createdAt), how: last.channel.toLowerCase(), note: last.note } : null, promisedPaymentDate: promise?.promisedDate ? day(promise.promisedDate) : null };
  });
}

export const TOOLS: ToolDef[] = [
  {
    name: "get_alerts",
    description: "Things that need attention right now: expiring truck documents, services due, low stock, driver licences, overdue invoices. Only the kinds this person may see.",
    parameters: { type: "object", properties: {} }, path: "/",
    run: async (_a, role) => (await getAlerts(role)).slice(0, 40).map((a) => ({ kind: a.kind, severity: a.severity, title: a.title, detail: a.detail, date: day(a.date) })),
  },
  {
    name: "get_sales_summary",
    description: "Revenue (delivered jobs: price plus extra charges), number of jobs, breakdown by customer, route and truck, amount invoiced and collected in the period, and the total still owed on open invoices today.",
    parameters: { type: "object", properties: period }, path: "/reports/sales",
    run: async (a) => {
      const r = rangeOf(a); const d = await salesData(r);
      return { period: `${r.from} to ${r.to}`, deliveredJobs: d.jobs.length, revenue: d.revenue, invoicedInPeriod: d.invoiced, invoiceCount: d.invoiceCount, collectedInPeriod: d.collected, outstandingOnOpenInvoicesToday: d.outstanding, byCustomer: top(d.byCustomer), byRoute: top(d.byRoute), byTruck: top(d.byTruck) };
    },
  },
  {
    name: "get_monthly_trend",
    description: "Month-by-month figures for the last N months (default 6, max 24): delivered jobs and revenue, and, if this person may see them, expenses and cash received. Use it to judge how the business is trending.",
    parameters: { type: "object", properties: { months: { type: "number", description: "How many months back including this one (1-24). Default 6." } } }, path: "/reports/sales",
    run: async (a, role) => {
      const n = Math.min(24, Math.max(1, Math.round(Number(a.months) || 6)));
      const [y, m] = todayInputValue().slice(0, 7).split("-").map(Number);
      const keys: string[] = [];
      for (let i = n - 1; i >= 0; i--) { const t = y * 12 + (m - 1) - i; keys.push(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`); }
      const start = parseLocalDate(`${keys[0]}-01`)!;
      const rows = new Map(keys.map((k) => [k, { month: k, deliveredJobs: 0, revenue: 0, expenses: 0, cashReceived: 0 }]));
      const jobs = await db.job.findMany({ where: { status: "DELIVERED", deliveredAt: { gte: start } }, select: { deliveredAt: true, price: true, extraCharges: true } });
      for (const j of jobs) { const r = rows.get(darMonth(j.deliveredAt!)); if (r) { r.deliveredJobs++; r.revenue += j.price + j.extraCharges; } }
      const out: Record<string, unknown> = {};
      if (canAccess(role, "/reports/expenses")) {
        for (const e of await db.expense.findMany({ where: { date: { gte: start } }, select: { date: true, amount: true } })) { const r = rows.get(darMonth(e.date)); if (r) r.expenses += e.amount; }
      } else out.note = "Expenses are not available for this role.";
      if (canAccess(role, "/cashflow")) {
        for (const p of await db.payment.findMany({ where: { invoice: { status: { not: "VOID" } }, reversedAt: null, paidAt: { gte: start } }, select: { paidAt: true, amount: true } })) { const r = rows.get(darMonth(p.paidAt)); if (r) r.cashReceived += p.amount; }
      }
      const cols = [...rows.values()].map((r) => ({ month: r.month, deliveredJobs: r.deliveredJobs, revenue: r.revenue, ...(canAccess(role, "/reports/expenses") ? { expenses: r.expenses } : {}), ...(canAccess(role, "/cashflow") ? { cashReceived: r.cashReceived } : {}) }));
      return { ...out, currentMonthIsPartial: true, months: cols };
    },
  },
  {
    name: "get_profit_by_truck_and_route",
    description: "Profit per truck (revenue minus driver trip pay, fuel and other costs recorded against the truck) and margin per route (revenue minus trip pay). Company-wide costs and salaries are not included.",
    parameters: { type: "object", properties: period }, path: "/reports/profit",
    run: async (a) => { const r = rangeOf(a); const d = await profitData(r); return { period: `${r.from} to ${r.to}`, totals: d.totals, byTruck: d.byTruck, byRoute: top(d.byRoute, 15) }; },
  },
  {
    name: "get_expenses_summary",
    description: "Money spent in the period: total, by category, by truck, by payment method, and fuel (litres and average price per litre).",
    parameters: { type: "object", properties: period }, path: "/reports/expenses",
    run: async (a) => { const r = rangeOf(a); const d = await expensesData(r); return { period: `${r.from} to ${r.to}`, total: d.total, count: d.rows.length, byCategory: d.byCategory, byTruck: top(d.byTruck), byPaymentMethod: d.byMethod, fuel: { total: d.fuelTotal, litres: d.litres, averagePerLitre: Math.round(d.avgPerLitre) } }; },
  },
  {
    name: "get_receivables",
    description: "Money customers still owe on open invoices: total, how much is overdue, aging buckets, who owes the most, and the biggest overdue invoices. Each top debtor also shows the last follow-up logged and any promised payment date.",
    parameters: { type: "object", properties: {} }, path: "/invoices",
    run: async () => {
      const rows = (await openInvoices()).filter((r) => r.balance > 0);
      const bucket = (lo: number, hi: number) => rows.filter((r) => r.daysOverdue >= lo && r.daysOverdue <= hi).reduce((n, r) => n + r.balance, 0);
      const byCustomer = new Map<string, number>();
      for (const r of rows) byCustomer.set(r.customer, (byCustomer.get(r.customer) ?? 0) + r.balance);
      return {
        openInvoices: rows.length, totalOwed: rows.reduce((n, r) => n + r.balance, 0), notYetDue: rows.filter((r) => r.daysOverdue === 0).reduce((n, r) => n + r.balance, 0),
        overdue: { "1-30 days": bucket(1, 30), "31-60 days": bucket(31, 60), "61-90 days": bucket(61, 90), "over 90 days": bucket(91, 99999) },
        topDebtors: top(await withFollowUps([...byCustomer.entries()].map(([customer, owed]) => ({ customer, owed })).sort((x, y) => y.owed - x.owed))),
        biggestOverdueInvoices: top(rows.filter((r) => r.daysOverdue > 0).sort((x, y) => y.balance - x.balance), 10),
      };
    },
  },
  {
    name: "get_jobs_overview",
    description: "Jobs scheduled in the period by status, plus the jobs that are open right now (pending, assigned, in transit) and delivered jobs not yet invoiced.",
    parameters: { type: "object", properties: period }, path: "/jobs",
    run: async (a) => {
      const r = rangeOf(a);
      const [grouped, active, uninvoiced] = await Promise.all([
        db.job.groupBy({ by: ["status"], where: { scheduledAt: { gte: r.start, lt: r.end } }, _count: true }),
        db.job.findMany({ where: { status: { in: ["PENDING", "ASSIGNED", "IN_TRANSIT"] } }, orderBy: { scheduledAt: "asc" }, take: 25, include: { customer: { select: { name: true } }, pickup: { select: { name: true } }, dropoff: { select: { name: true } }, truck: { select: { plateNumber: true } }, driver: { select: { fullName: true } } } }),
        db.job.aggregate({ where: { status: "DELIVERED", invoiceId: null }, _count: true, _sum: { price: true, extraCharges: true } }),
      ]);
      return {
        period: `${r.from} to ${r.to}`, byStatus: Object.fromEntries(grouped.map((g) => [g.status, g._count])),
        openJobsNow: active.map((j) => ({ job: j.jobNumber, status: j.status, scheduled: day(j.scheduledAt), customer: j.customer.name, route: `${j.pickup.name} → ${j.dropoff.name}`, size: j.containerSize, truck: j.truck?.plateNumber ?? null, driver: j.driver?.fullName ?? null })),
        deliveredNotInvoiced: { jobs: uninvoiced._count, value: (uninvoiced._sum.price ?? 0) + (uninvoiced._sum.extraCharges ?? 0) },
      };
    },
  },
  {
    name: "get_fleet_status",
    description: "Every truck with its status and odometer, documents that are expired or expire within 60 days, and scheduled services that are due or overdue.",
    parameters: { type: "object", properties: {} }, path: "/trucks",
    run: async () => {
      const trucks = await db.truck.findMany({ orderBy: { plateNumber: "asc" }, include: { documents: true, services: { where: { doneAt: null } } } });
      return trucks.map((t) => ({
        plate: t.plateNumber, status: t.status, odometerKm: t.odometerKm,
        documentsNeedingAttention: latestDocuments(t.documents).filter((d) => daysUntil(d.expiresAt) <= 60).map((d) => ({ type: docTypeLabels[d.type], expires: day(d.expiresAt), daysLeft: daysUntil(d.expiresAt) })),
        servicesNeedingAttention: t.services.map((s) => ({ title: s.title, ...serviceDue(s, t.odometerKm) })).filter((s) => s.urgency !== "ok").map((s) => ({ title: s.title, urgency: s.urgency, when: s.label })),
      }));
    },
  },
  {
    name: "get_staff_and_attendance",
    description: "Headcount by role, attendance counts (present, absent, leave, off day) in the period, drivers whose licence expires within 60 days, and, if this person may see payroll, the monthly base salary bill.",
    parameters: { type: "object", properties: period }, path: "/attendance",
    run: async (a, role) => {
      const r = rangeOf(a);
      const [staff, att, lic] = await Promise.all([
        db.employee.findMany({ where: { status: "ACTIVE" }, select: { role: true, baseSalary: true } }),
        db.attendance.groupBy({ by: ["status"], where: { date: { gte: r.start, lt: r.end } }, _count: true }),
        db.employee.findMany({ where: { status: "ACTIVE", role: "DRIVER", licenceExpiry: { lte: new Date(Date.now() + 60 * 86_400_000) } }, select: { fullName: true, licenceExpiry: true } }),
      ]);
      const byRole: Record<string, number> = {}; for (const s of staff) byRole[s.role] = (byRole[s.role] ?? 0) + 1;
      return {
        period: `${r.from} to ${r.to}`, activeStaffByRole: byRole, attendance: Object.fromEntries(att.map((x) => [x.status, x._count])),
        driverLicencesExpiringSoon: lic.map((l) => ({ driver: l.fullName, expires: day(l.licenceExpiry) })),
        ...(canAccess(role, "/payroll") ? { monthlyBaseSalaryBill: staff.reduce((n, s) => n + s.baseSalary, 0) } : {}),
      };
    },
  },
  {
    name: "get_payroll_summary",
    description: "Payroll for one month: totals (base salary, trip pay, allowances, deductions, advances, net pay), how many are paid, and each person's net pay.",
    parameters: { type: "object", properties: { month: { type: "string", description: "yyyy-mm. Default: this month." } } }, path: "/payroll",
    run: async (a) => {
      const month = typeof a.month === "string" && /^\d{4}-\d{2}$/.test(a.month) ? a.month : todayInputValue().slice(0, 7);
      const rows = await db.payrollEntry.findMany({ where: { month }, include: { employee: { select: { fullName: true, role: true } } } });
      const sum = (k: "baseSalary" | "tripPay" | "allowances" | "deductions" | "advances" | "netPay") => rows.reduce((n, r) => n + r[k], 0);
      return { month, entries: rows.length, paid: rows.filter((r) => r.paidAt).length, unpaid: rows.filter((r) => !r.paidAt).length, totals: { baseSalary: sum("baseSalary"), tripPay: sum("tripPay"), allowances: sum("allowances"), deductions: sum("deductions"), advances: sum("advances"), netPay: sum("netPay") }, people: rows.map((r) => ({ name: r.employee.fullName, role: r.employee.role, netPay: r.netPay, paid: !!r.paidAt })), note: rows.length ? undefined : "No payroll has been prepared for this month." };
    },
  },
  {
    name: "get_inventory_status",
    description: "Stock: number of items, total stock value, and the items at or below their reorder level.",
    parameters: { type: "object", properties: {} }, path: "/inventory",
    run: async () => {
      const items = await db.inventoryItem.findMany({ where: { isActive: true } });
      return { items: items.length, stockValue: items.reduce((n, i) => n + i.quantity * i.unitCost, 0), lowStock: items.filter((i) => i.quantity <= i.reorderLevel).map((i) => ({ name: i.name, category: i.category, quantity: i.quantity, unit: i.unit, reorderLevel: i.reorderLevel })) };
    },
  },
  {
    name: "get_customer_profile",
    description: "One customer by name (partial match): type, payment terms, number of jobs and revenue in the last 12 months and all time, last job date and, if this person may see invoices, what they owe.",
    parameters: { type: "object", properties: { name: { type: "string", description: "Customer name or part of it." } }, required: ["name"] }, path: "/customers",
    run: async (a, role) => {
      const name = String(a.name ?? "").trim();
      if (name.length < 2) return { error: "Give at least 2 letters of the customer's name." };
      const found = await db.customer.findMany({ where: { name: { contains: name, mode: "insensitive" } }, take: 5 });
      if (!found.length) return { error: `No customer matches "${name}".` };
      if (found.length > 1) return { matches: found.map((c) => c.name), note: "Several customers match; ask which one." };
      const c = found[0];
      const [all, last12, owed] = await Promise.all([
        db.job.aggregate({ where: { customerId: c.id, status: "DELIVERED" }, _count: true, _sum: { price: true, extraCharges: true }, _max: { deliveredAt: true } }),
        db.job.aggregate({ where: { customerId: c.id, status: "DELIVERED", deliveredAt: { gte: new Date(Date.now() - 365 * 86_400_000) } }, _count: true, _sum: { price: true, extraCharges: true } }),
        canAccess(role, "/invoices") ? openInvoices() : Promise.resolve(null),
      ]);
      const v = (x: { _sum: { price: number | null; extraCharges: number | null } }) => (x._sum.price ?? 0) + (x._sum.extraCharges ?? 0);
      return { name: c.name, type: c.type, active: c.isActive, billingCycle: c.billingCycle, paymentTermsDays: c.paymentTermsDays, deliveredJobsAllTime: all._count, revenueAllTime: v(all), lastDelivery: day(all._max.deliveredAt), deliveredJobsLast12Months: last12._count, revenueLast12Months: v(last12), ...(owed ? { owesNow: owed.filter((i) => i.customer === c.name).reduce((n, i) => n + i.balance, 0) } : {}) };
    },
  },
];

export const toolsForRole = (role: UserRole) => TOOLS.filter((t) => canAccess(role, t.path));

/** Runs one tool for a person. Refuses if their role may not use it, whatever the model asked for. */
export async function runTool(name: string, args: Record<string, unknown>, role: UserRole): Promise<string> {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool || !canAccess(role, tool.path)) return JSON.stringify({ error: "This information is not available for this person's role." });
  try {
    const text = JSON.stringify(await tool.run(args ?? {}, role));
    return text.length > 24000 ? text.slice(0, 24000) + '..."truncated"' : text;
  } catch (e) {
    console.error("AI tool failed:", name, e);
    return JSON.stringify({ error: "The data could not be read just now." });
  }
}
