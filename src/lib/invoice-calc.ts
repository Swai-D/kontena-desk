import type { InvoiceStatus } from "@/generated/prisma/client";

type DatedAmount = { amount: number; reversedAt?: Date | string | null };
type CreditAmount = { amount: number; voidedAt?: Date | string | null };

/** Payments that still count: reversed payments stay in the history but not in the totals. */
export function activePaymentTotal(payments: readonly DatedAmount[]): number {
  return payments.reduce((sum, payment) => (payment.reversedAt ? sum : sum + payment.amount), 0);
}

/** Credit notes that still reduce the balance; voided notes are ignored. */
export function activeCreditTotal(credits: readonly CreditAmount[]): number {
  return credits.reduce((sum, credit) => (credit.voidedAt ? sum : sum + credit.amount), 0);
}

export function invoiceBalance(total: number, paid: number, credited: number): number {
  return total - paid - credited;
}

/**
 * Status after payments or credit notes change. Drafts and void invoices keep their status.
 * Fully settled by cash only is PAID; settled without any cash is CREDITED.
 */
export function settledStatus(status: InvoiceStatus, total: number, paid: number, credited: number): InvoiceStatus {
  if (status === "DRAFT" || status === "VOID") return status;
  const balance = invoiceBalance(total, paid, credited);
  if (balance <= 0) return paid > 0 ? "PAID" : "CREDITED";
  if (balance < total) return "PARTIAL";
  return "SENT";
}
