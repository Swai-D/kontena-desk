import "server-only";
import { db } from "@/lib/db";
import { daysUntil, formatDate } from "@/lib/format";
import { creditByInvoice, paidByInvoice } from "@/lib/invoices";
import type { Range } from "@/lib/reports";

export type OpenInvoice = { id: string; number: string; customerId: string; customerName: string; issued: Date; due: Date; total: number; balance: number; daysOverdue: number };

/** Sent and part-paid invoices that still have a balance, with how late each one is. */
export async function openInvoices(customerId?: string): Promise<OpenInvoice[]> {
  const rows = await db.invoice.findMany({ where: { status: { in: ["SENT", "PARTIAL"] }, ...(customerId ? { customerId } : {}) }, include: { customer: { select: { name: true } } }, orderBy: { dueDate: "asc" } });
  const ids = rows.map((r) => r.id);
  const [paid, credited] = await Promise.all([paidByInvoice(ids), creditByInvoice(ids)]);
  return rows
    .map((r) => ({ id: r.id, number: r.number, customerId: r.customerId, customerName: r.customer.name, issued: r.issueDate, due: r.dueDate, total: r.total, balance: r.total - (paid.get(r.id) ?? 0) - (credited.get(r.id) ?? 0), daysOverdue: Math.max(0, -daysUntil(r.dueDate)) }))
    .filter((r) => r.balance > 0);
}

export type StatementRow = { date: Date; kind: "invoice" | "payment" | "credit"; ref: string; detail: string; debit: number; credit: number; balance: number };

/**
 * A customer's account for a period: what they owed at the start, every invoice (debit), payment and credit note (credit),
 * and what they owe at the end. Draft and void invoices and reversed payments are left out.
 */
export async function statementData(customerId: string, range: Range) {
  const customer = await db.customer.findUnique({ where: { id: customerId } });
  if (!customer) return null;
  const invoices = await db.invoice.findMany({
    where: { customerId, status: { in: ["SENT", "PARTIAL", "PAID", "CREDITED"] } },
    include: { payments: { where: { reversedAt: null } }, creditNotes: { where: { voidedAt: null } } },
  });
  type Ev = { date: Date; kind: StatementRow["kind"]; ref: string; detail: string; debit: number; credit: number };
  const events: Ev[] = [];
  for (const i of invoices) {
    events.push({ date: i.issueDate, kind: "invoice", ref: i.number, detail: `Due ${formatDate(i.dueDate)}`, debit: i.total, credit: 0 });
    for (const p of i.payments) events.push({ date: p.paidAt, kind: "payment", ref: i.number, detail: `Payment${p.method ? ` (${p.method.toLowerCase().replace("_", " ")})` : ""}${p.reference ? `, ref ${p.reference}` : ""}`, debit: 0, credit: p.amount });
    for (const c of i.creditNotes) events.push({ date: c.issuedAt, kind: "credit", ref: c.number, detail: `Credit note for ${i.number}`, debit: 0, credit: c.amount });
  }
  events.sort((a, b) => a.date.getTime() - b.date.getTime() || (a.kind === "invoice" ? -1 : 1));
  const opening = events.filter((e) => e.date < range.start).reduce((n, e) => n + e.debit - e.credit, 0);
  let running = opening;
  const rows: StatementRow[] = events
    .filter((e) => e.date >= range.start && e.date < range.end)
    .map((e) => ({ ...e, balance: (running += e.debit - e.credit) }));
  return { customer, opening, rows, closing: running, totalDebit: rows.reduce((n, r) => n + r.debit, 0), totalCredit: rows.reduce((n, r) => n + r.credit, 0) };
}
