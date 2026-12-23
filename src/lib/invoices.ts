import "server-only";
import { db } from "@/lib/db";

export async function nextInvoiceNumber(attempt = 0): Promise<string> {
  const prefix = `INV-${new Date().getFullYear()}-`;
  const last = await db.invoice.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: "desc" }, select: { number: true } });
  const n = last ? Number(last.number.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n + attempt).padStart(4, "0")}`;
}

export async function nextCreditNoteNumber(attempt = 0): Promise<string> {
  const prefix = `CN-${new Date().getFullYear()}-`;
  const last = await db.creditNote.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: "desc" }, select: { number: true } });
  const n = last ? Number(last.number.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n + attempt).padStart(4, "0")}`;
}

/**
 * What each invoice has actually received: only payments that have not been reversed.
 * Credit notes are tracked separately because they reduce the balance without cash arriving.
 */
export async function paidByInvoice(ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const sums = await db.payment.groupBy({
    by: ["invoiceId"],
    where: { invoiceId: { in: ids }, reversedAt: null },
    _sum: { amount: true },
  });
  return new Map(sums.map((s) => [s.invoiceId, s._sum.amount ?? 0]));
}

/** Active credit notes per invoice (voided ones are ignored). */
export async function creditByInvoice(ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const sums = await db.creditNote.groupBy({
    by: ["invoiceId"],
    where: { invoiceId: { in: ids }, voidedAt: null },
    _sum: { amount: true },
  });
  return new Map(sums.map((s) => [s.invoiceId, s._sum.amount ?? 0]));
}
