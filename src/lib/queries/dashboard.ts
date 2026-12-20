import { db } from "@/lib/db";
import { addDays, startOfDay, endOfDay, startOfMonth } from "@/lib/format";

export type DashboardData = {
  today: { total: number; pending: number; inTransit: number; delivered: number };
  fleet: { total: number; onJob: number; available: number; maintenance: number };
  month: { revenue: number; expenses: number; payroll: number; jobsDelivered: number };
  receivables: { outstanding: number; overdue: number; openInvoices: number };
  chart: { labels: string[]; revenue: number[]; expenses: number[] };
  alerts: Alert[];
  recentJobs: RecentJob[];
};

export type Alert = {
  kind: "document" | "service" | "stock" | "licence";
  severity: "danger" | "warning";
  title: string;
  detail: string;
  date?: Date | null;
};

export type RecentJob = {
  id: string;
  jobNumber: string;
  customer: string;
  pickup: string;
  dropoff: string;
  containerSize: "FT20" | "FT40";
  status: "PENDING" | "ASSIGNED" | "IN_TRANSIT" | "DELIVERED" | "CANCELLED";
  truck: string | null;
  driver: string | null;
  price: number;
  scheduledAt: Date;
};

const MONTHS_IN_CHART = 6;

export async function getDashboardData(): Promise<DashboardData> {
  const now = new Date();
  const dayStart = startOfDay(now);
  const dayEnd = endOfDay(now);
  const monthStart = startOfMonth(now);
  const chartStart = new Date(now.getFullYear(), now.getMonth() - (MONTHS_IN_CHART - 1), 1);
  const soon = addDays(now, 30);
  const serviceSoon = addDays(now, 14);

  const [
    todayJobs,
    trucks,
    monthJobs,
    monthExpenses,
    monthPayroll,
    openInvoices,
    chartJobs,
    chartExpenses,
    expiringDocs,
    expiringLicences,
    dueServices,
    stockItems,
    recent,
  ] = await Promise.all([
    db.job.groupBy({
      by: ["status"],
      where: { scheduledAt: { gte: dayStart, lte: dayEnd } },
      _count: { _all: true },
    }),
    db.truck.groupBy({ by: ["status"], _count: { _all: true } }),
    db.job.findMany({
      where: { status: "DELIVERED", deliveredAt: { gte: monthStart } },
      select: { price: true, extraCharges: true },
    }),
    db.expense.aggregate({ where: { date: { gte: monthStart } }, _sum: { amount: true } }),
    db.payrollEntry.aggregate({ where: { paidAt: { gte: monthStart } }, _sum: { netPay: true } }),
    db.invoice.findMany({
      where: { status: { in: ["SENT", "PARTIAL"] } },
      select: { total: true, dueDate: true, payments: { select: { amount: true } } },
    }),
    db.job.findMany({
      where: { status: "DELIVERED", deliveredAt: { gte: chartStart } },
      select: { price: true, extraCharges: true, deliveredAt: true },
    }),
    db.expense.findMany({ where: { date: { gte: chartStart } }, select: { amount: true, date: true } }),
    db.truckDocument.findMany({
      where: { expiresAt: { lte: soon } },
      include: { truck: { select: { plateNumber: true } } },
      orderBy: { expiresAt: "asc" },
      take: 10,
    }),
    db.employee.findMany({
      where: { status: "ACTIVE", role: "DRIVER", licenceExpiry: { lte: soon } },
      select: { fullName: true, licenceExpiry: true },
      orderBy: { licenceExpiry: "asc" },
      take: 10,
    }),
    db.serviceRecord.findMany({
      where: { doneAt: null, dueDate: { lte: serviceSoon } },
      include: { truck: { select: { plateNumber: true } } },
      orderBy: { dueDate: "asc" },
      take: 10,
    }),
    db.inventoryItem.findMany({
      where: { isActive: true },
      select: { name: true, quantity: true, reorderLevel: true, unit: true },
    }),
    db.job.findMany({
      orderBy: { scheduledAt: "desc" },
      take: 8,
      include: {
        customer: { select: { name: true } },
        pickup: { select: { name: true } },
        dropoff: { select: { name: true } },
        truck: { select: { plateNumber: true } },
        driver: { select: { fullName: true } },
      },
    }),
  ]);

  const todayCount = (s: string) => todayJobs.find((g) => g.status === s)?._count._all ?? 0;
  const truckCount = (s: string) => trucks.find((g) => g.status === s)?._count._all ?? 0;

  const revenue = monthJobs.reduce((sum, j) => sum + j.price + j.extraCharges, 0);

  const outstanding = openInvoices.reduce(
    (sum, i) => sum + (i.total - i.payments.reduce((p, x) => p + x.amount, 0)),
    0,
  );
  const overdue = openInvoices
    .filter((i) => i.dueDate < dayStart)
    .reduce((sum, i) => sum + (i.total - i.payments.reduce((p, x) => p + x.amount, 0)), 0);

  // Six-month revenue vs expenses, bucketed by calendar month.
  const labels: string[] = [];
  const revenueByMonth: number[] = Array(MONTHS_IN_CHART).fill(0);
  const expensesByMonth: number[] = Array(MONTHS_IN_CHART).fill(0);
  const bucket = (d: Date) =>
    (d.getFullYear() - chartStart.getFullYear()) * 12 + d.getMonth() - chartStart.getMonth();
  for (let i = 0; i < MONTHS_IN_CHART; i++) {
    labels.push(
      new Intl.DateTimeFormat("en-GB", { month: "short" }).format(
        new Date(chartStart.getFullYear(), chartStart.getMonth() + i, 1),
      ),
    );
  }
  for (const j of chartJobs) {
    if (!j.deliveredAt) continue;
    const b = bucket(j.deliveredAt);
    if (b >= 0 && b < MONTHS_IN_CHART) revenueByMonth[b] += j.price + j.extraCharges;
  }
  for (const e of chartExpenses) {
    const b = bucket(e.date);
    if (b >= 0 && b < MONTHS_IN_CHART) expensesByMonth[b] += e.amount;
  }

  const alerts: Alert[] = [
    ...expiringDocs.map<Alert>((d) => ({
      kind: "document",
      severity: d.expiresAt < dayStart ? "danger" : "warning",
      title: `${d.truck.plateNumber}: ${d.type.replace(/_/g, " ").toLowerCase()}`,
      detail: d.expiresAt < dayStart ? "Expired" : "Expiring soon",
      date: d.expiresAt,
    })),
    ...expiringLicences.map<Alert>((e) => ({
      kind: "licence",
      severity: e.licenceExpiry && e.licenceExpiry < dayStart ? "danger" : "warning",
      title: `${e.fullName}: driving licence`,
      detail: e.licenceExpiry && e.licenceExpiry < dayStart ? "Expired" : "Expiring soon",
      date: e.licenceExpiry,
    })),
    ...dueServices.map<Alert>((s) => ({
      kind: "service",
      severity: s.dueDate && s.dueDate < dayStart ? "danger" : "warning",
      title: `${s.truck.plateNumber}: ${s.title}`,
      detail: s.dueDate && s.dueDate < dayStart ? "Overdue" : "Service due",
      date: s.dueDate,
    })),
    ...stockItems
      .filter((i) => i.reorderLevel > 0 && i.quantity <= i.reorderLevel)
      .map<Alert>((i) => ({
        kind: "stock",
        severity: i.quantity === 0 ? "danger" : "warning",
        title: i.name,
        detail: `${i.quantity} ${i.unit} left (reorder at ${i.reorderLevel})`,
      })),
  ];

  return {
    today: {
      total: todayJobs.reduce((s, g) => s + g._count._all, 0),
      pending: todayCount("PENDING") + todayCount("ASSIGNED"),
      inTransit: todayCount("IN_TRANSIT"),
      delivered: todayCount("DELIVERED"),
    },
    fleet: {
      total: trucks.reduce((s, g) => s + g._count._all, 0),
      onJob: truckCount("ON_JOB"),
      available: truckCount("AVAILABLE"),
      maintenance: truckCount("MAINTENANCE"),
    },
    month: {
      revenue,
      expenses: monthExpenses._sum.amount ?? 0,
      payroll: monthPayroll._sum.netPay ?? 0,
      jobsDelivered: monthJobs.length,
    },
    receivables: { outstanding, overdue, openInvoices: openInvoices.length },
    chart: { labels, revenue: revenueByMonth, expenses: expensesByMonth },
    alerts,
    recentJobs: recent.map((j) => ({
      id: j.id,
      jobNumber: j.jobNumber,
      customer: j.customer.name,
      pickup: j.pickup.name,
      dropoff: j.dropoff.name,
      containerSize: j.containerSize,
      status: j.status,
      truck: j.truck?.plateNumber ?? null,
      driver: j.driver?.fullName ?? null,
      price: j.price + j.extraCharges,
      scheduledAt: j.scheduledAt,
    })),
  };
}
