import assert from "node:assert/strict";
import test from "node:test";
import {
  activeCreditTotal,
  activePaymentTotal,
  invoiceBalance,
  settledStatus,
} from "../src/lib/invoice-calc";

test("active payments include only payments that were not reversed", () => {
  const total = activePaymentTotal([
    { amount: 100_000, reversedAt: null },
    { amount: 250_000, reversedAt: new Date("2026-02-01T10:00:00Z") },
    { amount: 50_000 },
    { amount: 75_000, reversedAt: "2026-02-02T10:00:00Z" },
  ]);
  assert.equal(total, 150_000);
});

test("active credit notes ignore voided credits", () => {
  const total = activeCreditTotal([
    { amount: 40_000, voidedAt: null },
    { amount: 10_000, voidedAt: new Date("2026-02-03T10:00:00Z") },
    { amount: 25_000 },
    { amount: 5_000, voidedAt: "2026-02-04T10:00:00Z" },
  ]);
  assert.equal(total, 65_000);
});

test("invoice balance subtracts payments and credits from the invoice total", () => {
  assert.equal(invoiceBalance(500_000, 0, 0), 500_000);
  assert.equal(invoiceBalance(500_000, 200_000, 0), 300_000);
  assert.equal(invoiceBalance(500_000, 200_000, 75_000), 225_000);
  assert.equal(invoiceBalance(500_000, 500_000, 0), 0);
});

test("settled status keeps draft and void invoices unchanged", () => {
  assert.equal(settledStatus("DRAFT", 500_000, 500_000, 0), "DRAFT");
  assert.equal(settledStatus("VOID", 500_000, 0, 500_000), "VOID");
});

test("settled status follows payments and credits", () => {
  assert.equal(settledStatus("SENT", 500_000, 0, 0), "SENT");
  assert.equal(settledStatus("SENT", 500_000, 100_000, 0), "PARTIAL");
  assert.equal(settledStatus("SENT", 500_000, 0, 100_000), "PARTIAL");
  assert.equal(settledStatus("PARTIAL", 500_000, 500_000, 0), "PAID");
  assert.equal(settledStatus("PARTIAL", 500_000, 200_000, 300_000), "PAID");
  assert.equal(settledStatus("SENT", 500_000, 0, 500_000), "CREDITED");
  assert.equal(settledStatus("PARTIAL", 500_000, 0, 500_000), "CREDITED");
  assert.equal(settledStatus("SENT", 500_000, 600_000, 0), "PAID");
  assert.equal(settledStatus("SENT", 500_000, 0, 600_000), "CREDITED");
});
