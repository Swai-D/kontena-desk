import assert from "node:assert/strict";
import test from "node:test";
import { MONTH, monthRange, netPay, payrollTotals, shiftMonth } from "../src/lib/payroll-calc";

test("MONTH accepts only yyyy-mm with a real month", () => {
  assert.equal(MONTH.test("2026-01"), true);
  assert.equal(MONTH.test("2026-12"), true);
  assert.equal(MONTH.test("2026-00"), false);
  assert.equal(MONTH.test("2026-13"), false);
  assert.equal(MONTH.test("2026-1"), false);
  assert.equal(MONTH.test("26-01"), false);
});

test("net pay adds salary, trip pay and allowances then subtracts deductions and advances", () => {
  assert.equal(
    netPay({ baseSalary: 450_000, tripPay: 60_000, allowances: 20_000, deductions: 10_000, advances: 15_000 }),
    505_000,
  );
  assert.equal(netPay({ baseSalary: 0, tripPay: 0, allowances: 0, deductions: 0, advances: 0 }), 0);
  assert.equal(netPay({ baseSalary: 300_000, tripPay: 0, allowances: 0, deductions: 0, advances: 300_000 }), 0);
});

test("monthRange returns the Dar es Salaam month boundaries", () => {
  const jan = monthRange("2026-01");
  assert.equal(jan.start.toISOString(), "2025-12-31T21:00:00.000Z");
  assert.equal(jan.end.toISOString(), "2026-01-31T21:00:00.000Z");

  const dec = monthRange("2026-12");
  assert.equal(dec.start.toISOString(), "2026-11-30T21:00:00.000Z");
  assert.equal(dec.end.toISOString(), "2026-12-31T21:00:00.000Z");
});

test("shiftMonth moves across year boundaries and negative offsets", () => {
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-03", -5), "2025-10");
  assert.equal(shiftMonth("2026-06", 6), "2026-12");
  assert.equal(shiftMonth("2026-07", 0), "2026-07");
});

test("payrollTotals separates paid entries from unpaid entries", () => {
  const totals = payrollTotals([
    { netPay: 500_000, paidAt: new Date("2026-01-31T10:00:00Z") },
    { netPay: 300_000, paidAt: null },
    { netPay: 200_000, paidAt: "2026-02-01T10:00:00Z" },
    { netPay: 100_000 },
  ]);
  assert.deepEqual(totals, { total: 1_100_000, paid: 700_000, remaining: 400_000 });
  assert.deepEqual(payrollTotals([]), { total: 0, paid: 0, remaining: 0 });
});
