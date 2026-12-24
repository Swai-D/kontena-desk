import "server-only";
import { db } from "@/lib/db";
import { aggregateCashflow } from "@/lib/cashflow-calc";
import { darDay, type Range } from "@/lib/reports";

/** Revenue is counted when a job is delivered: its price plus any extra charges. */
export async function salesData(r: Range) {
  const jobs = await db.job.findMany({
    where: { status: "DELIVERED", deliveredAt: { gte: r.start, lt: r.end } },
    include: { customer: true, pickup: true, dropoff: true, truck: true, driver: true },
    orderBy: { deliveredAt: "asc" },
  });
  const amount = (j: { price: number; extraCharges: number }) => j.price + j.extraCharges;
  const revenue = jobs.reduce((n, j) => n + amount(j), 0);
  const group = <K extends string>(key: (j: (typeof jobs)[number]) => K) => {
    const m = new Map<K, { jobs: number; revenue: number }>();
    for (const j of jobs) {
      const g = m.get(key(j)) ?? { jobs: 0, revenue: 0 };
      g.jobs += 1;
      g.revenue += amount(j);
      m.set(key(j), g);
    }
    return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.revenue - a.revenue);
  };
  const [invoiced, collected] = await Promise.all([
    db.invoice.aggregate({ where: { status: { not: "VOID" }, issueDate: { gte: r.start, lt: r.end } }, _sum: { total: true }, _count: true }),
    db.payment.aggregate({ where: { invoice: { status: { not: "VOID" } }, reversedAt: null, paidAt: { gte: r.start, lt: r.end } }, _sum: { amount: true } }),
  ]);
  const open = await db.invoice.findMany({ where: { status: { in: ["SENT", "PARTIAL"] } }, select: { id: true, total: true } });
  const openIds = open.map((o) => o.id);
  const paid = open.length ? await db.payment.groupBy({ by: ["invoiceId"], where: { invoiceId: { in: openIds }, reversedAt: null }, _sum: { amount: true } }) : [];
  const credits = open.length ? await db.creditNote.groupBy({ by: ["invoiceId"], where: { invoiceId: { in: openIds }, voidedAt: null }, _sum: { amount: true } }) : [];
  const paidMap = new Map(paid.map((p) => [p.invoiceId, p._sum.amount ?? 0]));
  const creditMap = new Map(credits.map((c) => [c.invoiceId, c._sum.amount ?? 0]));
  return {
    jobs, revenue, amount,
    byCustomer: group((j) => j.customer.name),
    byRoute: group((j) => `${j.pickup.name} → ${j.dropoff.name}`),
    byTruck: group((j) => j.truck?.plateNumber ?? "No truck"),
    invoiced: invoiced._sum.total ?? 0, invoiceCount: invoiced._count, collected: collected._sum.amount ?? 0,
    outstanding: open.reduce((n, i) => n + i.total - (paidMap.get(i.id) ?? 0) - (creditMap.get(i.id) ?? 0), 0),
  };
}

/**
 * Profit per truck: revenue of its delivered jobs, minus the driver trip pay on those jobs,
 * minus the costs recorded against that truck (fuel first, then repairs, tyres and so on).
 * Costs with no truck (office, salaries) are not included. Salaries are paid through Payroll.
 */
export async function profitData(r: Range) {
  const [jobs, costs] = await Promise.all([
    db.job.findMany({
      where: { status: "DELIVERED", deliveredAt: { gte: r.start, lt: r.end } },
      include: { pickup: true, dropoff: true, truck: true },
    }),
    db.expense.findMany({ where: { date: { gte: r.start, lt: r.end }, truckId: { not: null }, category: { not: "SALARIES" } }, include: { truck: true } }),
  ]);
  type Row = { name: string; trips: number; revenue: number; tripPay: number; fuel: number; litres: number; otherCosts: number };
  const trucks = new Map<string, Row>();
  const row = (name: string): Row => {
    const g = trucks.get(name) ?? { name, trips: 0, revenue: 0, tripPay: 0, fuel: 0, litres: 0, otherCosts: 0 };
    trucks.set(name, g);
    return g;
  };
  for (const j of jobs) {
    const g = row(j.truck?.plateNumber ?? "No truck");
    g.trips += 1;
    g.revenue += j.price + j.extraCharges;
    g.tripPay += j.driverTripPay;
  }
  for (const e of costs) {
    const g = row(e.truck!.plateNumber);
    if (e.category === "FUEL") { g.fuel += e.amount; g.litres += e.litres ?? 0; } else g.otherCosts += e.amount;
  }
  const profit = (g: Row) => g.revenue - g.tripPay - g.fuel - g.otherCosts;
  const byTruck = [...trucks.values()].map((g) => ({ ...g, profit: profit(g) })).sort((a, b) => b.profit - a.profit);
  const routes = new Map<string, { name: string; trips: number; revenue: number; tripPay: number }>();
  for (const j of jobs) {
    const name = `${j.pickup.name} → ${j.dropoff.name}`;
    const g = routes.get(name) ?? { name, trips: 0, revenue: 0, tripPay: 0 };
    g.trips += 1; g.revenue += j.price + j.extraCharges; g.tripPay += j.driverTripPay;
    routes.set(name, g);
  }
  const byRoute = [...routes.values()].map((g) => ({ ...g, margin: g.revenue - g.tripPay })).sort((a, b) => b.margin - a.margin);
  const sum = (k: "trips" | "revenue" | "tripPay" | "fuel" | "litres" | "otherCosts" | "profit") => byTruck.reduce((n, g) => n + g[k], 0);
  return { byTruck, byRoute, totals: { trips: sum("trips"), revenue: sum("revenue"), tripPay: sum("tripPay"), fuel: sum("fuel"), litres: sum("litres"), otherCosts: sum("otherCosts"), profit: sum("profit") } };
}

export async function expensesData(r: Range) {
  const rows = await db.expense.findMany({ where: { date: { gte: r.start, lt: r.end } }, include: { truck: true, employee: true }, orderBy: { date: "asc" } });
  const total = rows.reduce((n, e) => n + e.amount, 0);
  const group = (key: (e: (typeof rows)[number]) => string) => {
    const m = new Map<string, number>();
    for (const e of rows) m.set(key(e), (m.get(key(e)) ?? 0) + e.amount);
    return [...m.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  };
  const fuel = rows.filter((e) => e.category === "FUEL");
  const litres = fuel.reduce((n, e) => n + (e.litres ?? 0), 0);
  const fuelWithLitres = fuel.filter((e) => e.litres).reduce((n, e) => n + e.amount, 0);
  return {
    rows, total,
    byCategory: group((e) => e.category),
    byTruck: group((e) => e.truck?.plateNumber ?? "Not for a truck"),
    byMethod: group((e) => e.paymentMethod),
    fuelTotal: fuel.reduce((n, e) => n + e.amount, 0), litres, avgPerLitre: litres ? fuelWithLitres / litres : 0,
  };
}

/** Money received and money paid out, month by month (Dar es Salaam months). */
export async function cashflowData(r: Range) {
  const [payments, expenses] = await Promise.all([
    db.payment.findMany({ where: { invoice: { status: { not: "VOID" } }, reversedAt: null, paidAt: { gte: r.start, lt: r.end } }, select: { amount: true, paidAt: true } }),
    db.expense.findMany({ where: { date: { gte: r.start, lt: r.end } }, select: { amount: true, date: true } }),
  ]);
  return aggregateCashflow(payments, expenses);
}

export { darDay };

/** Stock on hand now, plus what came in and went out in the period. */
export async function inventoryData(r: Range) {
  const [items, moves] = await Promise.all([
    db.inventoryItem.findMany({ where: { isActive: true }, orderBy: [{ category: "asc" }, { name: "asc" }] }),
    db.stockMovement.findMany({ where: { date: { gte: r.start, lt: r.end } }, include: { truck: true } }),
  ]);
  const per = new Map<string, { received: number; issued: number; adjusted: number }>();
  for (const m of moves) {
    const p = per.get(m.itemId) ?? { received: 0, issued: 0, adjusted: 0 };
    if (m.type === "IN") p.received += m.quantity;
    else if (m.type === "OUT") p.issued += -m.quantity;
    else p.adjusted += m.quantity;
    per.set(m.itemId, p);
  }
  const rows = items.map((i) => ({ ...i, ...(per.get(i.id) ?? { received: 0, issued: 0, adjusted: 0 }), value: i.quantity * i.unitCost, low: i.reorderLevel > 0 && i.quantity <= i.reorderLevel }));
  const unitCostOf = new Map(items.map((i) => [i.id, i.unitCost]));
  const byTruck = new Map<string, number>();
  for (const m of moves) if (m.type === "OUT") byTruck.set(m.truck?.plateNumber ?? "Not for a truck", (byTruck.get(m.truck?.plateNumber ?? "Not for a truck") ?? 0) + -m.quantity * (m.unitCost ?? unitCostOf.get(m.itemId) ?? 0));
  const purchased = moves.filter((m) => m.type === "IN").reduce((n, m) => n + m.quantity * (m.unitCost ?? 0), 0);
  return {
    rows, value: rows.reduce((n, i) => n + i.value, 0), low: rows.filter((i) => i.low), purchased,
    usageByTruck: [...byTruck.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
  };
}
