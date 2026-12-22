/**
 * Demo data for local development.
 *
 * Everything here is SAMPLE data: invented customers, plates and prices.
 * Replace the route rates with your real rate card before using the system.
 *
 *   npm run db:seed
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

if (process.env.NODE_ENV === "production") {
  throw new Error("Refusing to seed demo data in production.");
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

// Small deterministic PRNG so the demo data is the same on every run.
let state = 20260101;
const rand = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const pick = <T,>(items: T[]): T => items[Math.floor(rand() * items.length)];
const daysAgo = (n: number, hour = 9) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d;
};
const daysFromNow = (n: number) => daysAgo(-n);

async function main() {
  // Wipe in dependency order so the seed can be re-run.
  await db.stockMovement.deleteMany();
  await db.payment.deleteMany();
  await db.expense.deleteMany();
  await db.job.deleteMany();
  await db.invoice.deleteMany();
  await db.payrollEntry.deleteMany();
  await db.attendance.deleteMany();
  await db.serviceRecord.deleteMany();
  await db.truckDocument.deleteMany();
  await db.routeRate.deleteMany();
  await db.inventoryItem.deleteMany();
  await db.employee.deleteMany();
  await db.truck.deleteMany();
  await db.customer.deleteMany();
  await db.location.deleteMany();

  // ── Locations ──
  const locationNames: [string, string, "PORT" | "DEPOT" | "ICD" | "CFS" | "YARD", number, number][] = [
    ["Dar es Salaam Port", "Kurasini", "PORT", -6.8327, 39.2925],
    ["Kurasini Depot", "Kurasini", "DEPOT", -6.8553, 39.2840],
    ["Ubungo ICD", "Ubungo", "ICD", -6.7906, 39.2101],
    ["Vingunguti Yard", "Ilala", "YARD", -6.8380, 39.2360],
    ["Mbezi CFS", "Kinondoni", "CFS", -6.7372, 39.2201],
    ["Gongo la Mboto Depot", "Ilala", "DEPOT", -6.8781, 39.1612],
    ["Kigamboni Yard", "Kigamboni", "YARD", -6.8370, 39.3100],
  ];
  const locations = await Promise.all(
    locationNames.map(([name, area, type, latitude, longitude]) => db.location.create({ data: { name, area, type, latitude, longitude } })),
  );
  const loc = (name: string) => locations.find((l) => l.name === name)!;

  // ── Route rates (SAMPLE prices, TZS) ──
  const rateCard: [string, string, number, number][] = [
    ["Dar es Salaam Port", "Kurasini Depot", 90_000, 130_000],
    ["Dar es Salaam Port", "Ubungo ICD", 180_000, 260_000],
    ["Dar es Salaam Port", "Vingunguti Yard", 150_000, 220_000],
    ["Kurasini Depot", "Ubungo ICD", 170_000, 240_000],
    ["Kurasini Depot", "Mbezi CFS", 200_000, 280_000],
    ["Vingunguti Yard", "Gongo la Mboto Depot", 120_000, 170_000],
    ["Kigamboni Yard", "Dar es Salaam Port", 140_000, 200_000],
  ];
  const rates = [];
  for (const [from, to, p20, p40] of rateCard) {
    rates.push(
      await db.routeRate.create({
        data: { fromId: loc(from).id, toId: loc(to).id, containerSize: "FT20", price: p20 },
      }),
      await db.routeRate.create({
        data: { fromId: loc(from).id, toId: loc(to).id, containerSize: "FT40", price: p40 },
      }),
    );
  }

  // ── Customers (invented) ──
  const customers = await Promise.all([
    db.customer.create({
      data: { name: "Sample Shipping Line Ltd", type: "SHIPPING_LINE", billingCycle: "MONTHLY", paymentTermsDays: 30 },
    }),
    db.customer.create({
      data: { name: "Sample Container Depot", type: "CONTAINER_DEPOT", billingCycle: "WEEKLY", paymentTermsDays: 14 },
    }),
    db.customer.create({
      data: { name: "Sample Clearing & Forwarding", type: "CLEARING_AGENT", billingCycle: "PER_JOB", paymentTermsDays: 7 },
    }),
  ]);

  // ── Trucks ──
  const trucks = await Promise.all([
    db.truck.create({ data: { plateNumber: "T 111 AAA", make: "Sample Make", model: "Prime mover", year: 2018, odometerKm: 214_000 } }),
    db.truck.create({ data: { plateNumber: "T 222 BBB", make: "Sample Make", model: "Prime mover", year: 2020, odometerKm: 148_500 } }),
  ]);
  await db.truckDocument.createMany({
    data: [
      { truckId: trucks[0].id, type: "INSURANCE", expiresAt: daysFromNow(18), reference: "SAMPLE-INS-1" },
      { truckId: trucks[0].id, type: "ROAD_LICENCE", expiresAt: daysFromNow(190) },
      { truckId: trucks[1].id, type: "INSURANCE", expiresAt: daysFromNow(240) },
      { truckId: trucks[1].id, type: "INSPECTION", expiresAt: daysFromNow(-3) },
    ],
  });
  await db.serviceRecord.createMany({
    data: [
      { truckId: trucks[0].id, title: "Oil & filter change", dueDate: daysFromNow(6), dueOdometerKm: 220_000 },
      { truckId: trucks[1].id, title: "Tyre rotation", dueDate: daysFromNow(40) },
      { truckId: trucks[1].id, title: "Brake service", doneAt: daysAgo(45), cost: 450_000, odometerKm: 140_000, vendor: "Sample Garage" },
    ],
  });

  // ── Staff ──
  const drivers = await Promise.all([
    db.employee.create({
      data: { fullName: "Sample Driver One", role: "DRIVER", baseSalary: 450_000, perTripPay: 15_000, licenceExpiry: daysFromNow(25), licenceNumber: "SAMPLE-001" },
    }),
    db.employee.create({
      data: { fullName: "Sample Driver Two", role: "DRIVER", baseSalary: 450_000, perTripPay: 15_000, licenceExpiry: daysFromNow(400), licenceNumber: "SAMPLE-002" },
    }),
  ]);
  const clerk = await db.employee.create({
    data: { fullName: "Sample Office Clerk", role: "OFFICE", baseSalary: 600_000 },
  });
  for (let d = 0; d < 7; d++) {
    for (const e of [...drivers, clerk]) {
      const date = daysAgo(d, 0);
      const weekend = date.getDay() === 0;
      await db.attendance.create({
        data: { employeeId: e.id, date, status: weekend ? "OFF_DAY" : rand() < 0.05 ? "ABSENT" : "PRESENT" },
      });
    }
  }

  // ── Jobs: ~5 months of history ──
  const statuses = ["DELIVERED", "DELIVERED", "DELIVERED", "DELIVERED", "CANCELLED"] as const;
  let jobSeq = 1;
  const allJobs = [];
  for (let day = 150; day >= 0; day--) {
    const count = day === 0 ? 3 : rand() < 0.7 ? 1 + Math.floor(rand() * 3) : 0;
    for (let i = 0; i < count; i++) {
      const rate = pick(rates);
      const customer = pick(customers);
      const driver = pick(drivers);
      const truck = driver === drivers[0] ? trucks[0] : trucks[1];
      const today = day === 0;
      const status = today ? (["PENDING", "ASSIGNED", "IN_TRANSIT", "DELIVERED"] as const)[i % 4] : pick([...statuses]);
      const scheduledAt = daysAgo(day, 7 + i * 3);
      const delivered = status === "DELIVERED";
      const job = await db.job.create({
        data: {
          jobNumber: `JOB-${String(jobSeq++).padStart(5, "0")}`,
          customerId: customer.id,
          pickupId: rate.fromId,
          dropoffId: rate.toId,
          containerSize: rate.containerSize,
          containerNumber: `SAMP${String(1000000 + jobSeq)}`,
          status,
          scheduledAt,
          startedAt: status === "IN_TRANSIT" || delivered ? scheduledAt : null,
          deliveredAt: delivered ? new Date(scheduledAt.getTime() + 3 * 3600_000) : null,
          truckId: status === "PENDING" || status === "CANCELLED" ? null : truck.id,
          driverId: status === "PENDING" || status === "CANCELLED" ? null : driver.id,
          price: rate.price,
          driverTripPay: delivered ? driver.perTripPay : 0,
        },
      });
      allJobs.push(job);
    }
  }
  // Keep each truck's status in step with its active jobs (same rule the app uses).
  const busyTruckIds = new Set(
    allJobs
      .filter((j) => j.status === "ASSIGNED" || j.status === "IN_TRANSIT")
      .map((j) => j.truckId)
      .filter((id): id is string => id !== null),
  );
  for (const truck of trucks) {
    await db.truck.update({
      where: { id: truck.id },
      data: { status: busyTruckIds.has(truck.id) ? "ON_JOB" : "AVAILABLE" },
    });
  }

  // ── Invoices: one per customer per month for delivered jobs older than 30 days ──
  let invSeq = 1;
  const cutoff = daysAgo(30);
  for (const customer of customers) {
    const byMonth = new Map<string, typeof allJobs>();
    for (const j of allJobs) {
      if (j.customerId !== customer.id || j.status !== "DELIVERED" || !j.deliveredAt || j.deliveredAt > cutoff) continue;
      const key = `${j.deliveredAt.getFullYear()}-${j.deliveredAt.getMonth()}`;
      byMonth.set(key, [...(byMonth.get(key) ?? []), j]);
    }
    for (const jobs of byMonth.values()) {
      const total = jobs.reduce((s, j) => s + j.price + j.extraCharges, 0);
      const issue = new Date(Math.max(...jobs.map((j) => j.deliveredAt!.getTime())));
      const dueDate = new Date(issue.getTime() + customer.paymentTermsDays * 86_400_000);
      const roll = rand();
      const status = roll < 0.6 ? "PAID" : roll < 0.8 ? "PARTIAL" : "SENT";
      const invoice = await db.invoice.create({
        data: { number: `INV-${String(invSeq++).padStart(4, "0")}`, customerId: customer.id, status, issueDate: issue, dueDate, total },
      });
      await db.job.updateMany({ where: { id: { in: jobs.map((j) => j.id) } }, data: { invoiceId: invoice.id } });
      if (status !== "SENT") {
        await db.payment.create({
          data: {
            invoiceId: invoice.id,
            amount: status === "PAID" ? total : Math.round(total / 2),
            method: pick(["BANK_TRANSFER", "MOBILE_MONEY", "CASH"] as const),
            paidAt: new Date(issue.getTime() + 10 * 86_400_000),
          },
        });
      }
    }
  }

  // ── Expenses: fuel at stations, plus other costs ──
  for (let day = 150; day >= 0; day -= 2) {
    const truck = pick(trucks);
    const litres = 80 + Math.floor(rand() * 60);
    await db.expense.create({
      data: {
        category: "FUEL",
        amount: litres * 3_000,
        litres,
        station: pick(["Sample Station A", "Sample Station B"]),
        truckId: truck.id,
        date: daysAgo(day),
      },
    });
  }
  for (let m = 0; m < 6; m++) {
    await db.expense.createMany({
      data: [
        { category: "OFFICE", amount: 150_000, description: "Office rent & supplies (sample)", date: daysAgo(m * 30 + 3) },
        { category: "REPAIRS", amount: 80_000 + Math.floor(rand() * 200_000), truckId: pick(trucks).id, description: "Workshop (sample)", date: daysAgo(m * 30 + 10) },
        { category: "DRIVER_ALLOWANCE", amount: 60_000, description: "Meals & airtime (sample)", date: daysAgo(m * 30 + 15) },
      ],
    });
  }

  // ── Payroll for the last 3 months ──
  for (let m = 1; m <= 3; m++) {
    const d = new Date();
    d.setMonth(d.getMonth() - m);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    for (const e of [...drivers, clerk]) {
      const tripPay = e.role === "DRIVER" ? 20 * e.perTripPay : 0;
      await db.payrollEntry.create({
        data: { employeeId: e.id, month, baseSalary: e.baseSalary, tripPay, netPay: e.baseSalary + tripPay, paidAt: daysAgo(m * 30 - 28) },
      });
    }
  }

  // ── Inventory ──
  const items = await Promise.all([
    db.inventoryItem.create({ data: { name: "Truck tyre 315/80R22.5", sku: "TYR-001", category: "TYRE", quantity: 2, reorderLevel: 4, unitCost: 750_000 } }),
    db.inventoryItem.create({ data: { name: "Engine oil 15W-40", sku: "OIL-001", category: "OIL_LUBRICANT", unit: "litres", quantity: 60, reorderLevel: 40, unitCost: 12_000 } }),
    db.inventoryItem.create({ data: { name: "Brake pads (set)", sku: "BRK-001", category: "SPARE_PART", quantity: 3, reorderLevel: 2, unitCost: 180_000 } }),
  ]);
  await db.stockMovement.create({ data: { itemId: items[0].id, type: "OUT", quantity: 2, truckId: trucks[1].id, reference: "Replaced rear tyres", date: daysAgo(12) } });

  console.log("Seeded demo data. All names, plates and prices are SAMPLE values.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
