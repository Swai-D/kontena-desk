import assert from "node:assert/strict";
import test from "node:test";
import { aggregateCashflow } from "../src/lib/cashflow-calc";

test("aggregateCashflow returns empty totals when no money moved", () => {
  assert.deepEqual(aggregateCashflow([], []), { list: [], totalIn: 0, totalOut: 0 });
});

test("aggregateCashflow groups payments and expenses by month and sorts them", () => {
  const result = aggregateCashflow(
    [
      { amount: 300_000, paidAt: "2026-02-10T10:00:00+03:00" },
      { amount: 200_000, paidAt: "2026-02-20T10:00:00+03:00" },
      { amount: 500_000, paidAt: "2026-01-15T10:00:00+03:00" },
    ],
    [
      { amount: 120_000, date: "2026-02-05T08:00:00+03:00" },
      { amount: 80_000, date: "2026-03-01T09:00:00+03:00" },
    ],
  );

  assert.deepEqual(result.list, [
    { month: "2026-01", in: 500_000, out: 0, net: 500_000 },
    { month: "2026-02", in: 500_000, out: 120_000, net: 380_000 },
    { month: "2026-03", in: 0, out: 80_000, net: -80_000 },
  ]);
  assert.equal(result.totalIn, 1_000_000);
  assert.equal(result.totalOut, 200_000);
});

test("aggregateCashflow uses Dar es Salaam calendar months at the UTC boundary", () => {
  const result = aggregateCashflow(
    // 22:30 UTC on 31 Jan is 01:30 on 1 Feb in Dar es Salaam.
    [{ amount: 100_000, paidAt: new Date("2026-01-31T22:30:00Z") }],
    // 21:00 UTC on 31 Jan is midnight on 1 Feb in Dar es Salaam.
    [{ amount: 40_000, date: new Date("2026-01-31T21:00:00Z") }],
  );

  assert.deepEqual(result.list, [{ month: "2026-02", in: 100_000, out: 40_000, net: 60_000 }]);
  assert.equal(result.totalIn, 100_000);
  assert.equal(result.totalOut, 40_000);
});

test("aggregateCashflow keeps a month with only expenses and a negative net", () => {
  const result = aggregateCashflow(
    [{ amount: 50_000, paidAt: "2026-04-02T10:00:00+03:00" }],
    [{ amount: 90_000, date: "2026-04-03T10:00:00+03:00" }],
  );
  assert.deepEqual(result.list, [{ month: "2026-04", in: 50_000, out: 90_000, net: -40_000 }]);
  assert.equal(result.totalIn - result.totalOut, -40_000);
});
