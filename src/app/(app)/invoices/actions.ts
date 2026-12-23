"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { audit, invoiceLabel } from "@/lib/audit";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatTZS } from "@/lib/format";
import { flash } from "@/lib/flash";
import { nextInvoiceNumber } from "@/lib/invoices";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";
import { optionalText, tzsAmount } from "@/lib/validation";

const createSchema = z.object({
  customerId: z.string().min(1, "Pick a customer."),
  issueDate: z.string().refine((v) => parseLocalDate(v) !== null, "Enter the issue date."),
  dueDate: z.string().refine((v) => parseLocalDate(v) !== null, "Enter the due date."),
  notes: optionalText,
});

export async function createInvoice(formData: FormData) {
  const me = await requireCapability("invoices:edit");
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  const customerId = String(formData.get("customerId") ?? "");
  const back = (msg: string): never => {
    revalidatePath("/invoices/new");
    redirect(`/invoices/new?${new URLSearchParams({ ...(customerId ? { customerId } : {}), error: msg })}`);
  };
  if (!parsed.success) return back(parsed.error.issues[0].message);
  const d = parsed.data;
  const jobIds = formData.getAll("jobId").map(String);
  if (jobIds.length === 0) return back("Tick at least one job.");
  if (d.dueDate < d.issueDate) return back("The due date cannot be before the issue date.");
  if (d.issueDate > todayInputValue()) return back("The issue date cannot be in the future.");

  let invoiceId: string | null = null;
  let message = "";
  for (let attempt = 0; attempt < 5 && !invoiceId; attempt++) {
    try {
      invoiceId = await db.$transaction(async (tx) => {
        const jobs = await tx.job.findMany({ where: { id: { in: jobIds }, customerId: d.customerId, status: "DELIVERED", invoiceId: null } });
        if (jobs.length !== jobIds.length) throw new Error("Some of those jobs were already invoiced or are not delivered. Reload and try again.");
        const total = jobs.reduce((n, j) => n + j.price + j.extraCharges, 0);
        const inv = await tx.invoice.create({
          data: { number: await nextInvoiceNumber(attempt), customerId: d.customerId, issueDate: parseLocalDate(d.issueDate)!, dueDate: parseLocalDate(d.dueDate)!, total, notes: d.notes },
        });
        await tx.job.updateMany({ where: { id: { in: jobIds }, invoiceId: null }, data: { invoiceId: inv.id } });
        return inv.id;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      message = e instanceof Error ? e.message : "Could not create the invoice.";
      break;
    }
  }
  if (!invoiceId) return back(message || "Could not number the invoice. Try again.");
  await audit(me, "invoice.create", "Invoice", invoiceId, `Created draft ${await invoiceLabel(invoiceId)} for ${jobIds.length} job${jobIds.length === 1 ? "" : "s"}`);
  flash(`/invoices/${invoiceId}`, "ok", "Invoice created as a draft.");
}

const idOf = (fd: FormData) => String(fd.get("id") ?? "");

export async function markSent(formData: FormData) {
  const me = await requireCapability("invoices:edit");
  const id = idOf(formData);
  const res = await db.invoice.updateMany({ where: { id, status: "DRAFT" }, data: { status: "SENT" } });
  if (res.count) await audit(me, "invoice.send", "Invoice", id, `Marked ${await invoiceLabel(id)} as sent`);
  flash(`/invoices/${id}`, res.count ? "ok" : "error", res.count ? "Marked as sent." : "Only a draft can be marked as sent.");
}

export async function voidInvoice(formData: FormData) {
  const me = await requireCapability("invoices:edit");
  const id = idOf(formData);
  const path = `/invoices/${id}`;
  const err = await db.$transaction(async (tx) => {
    const inv = await tx.invoice.findUnique({ where: { id }, include: { _count: { select: { payments: true } } } });
    if (!inv) return "Invoice not found.";
    if (inv.status === "VOID") return "Already void.";
    if (inv._count.payments > 0) return "This invoice has payments, so it cannot be voided.";
    await tx.invoice.update({ where: { id }, data: { status: "VOID" } });
    await tx.job.updateMany({ where: { invoiceId: id }, data: { invoiceId: null } });
    return null;
  });
  if (!err) await audit(me, "invoice.void", "Invoice", id, `Voided ${await invoiceLabel(id)}`);
  flash(path, err ? "error" : "ok", err ?? "Invoice voided. Its jobs can be invoiced again.");
}

const paySchema = z.object({
  id: z.string().min(1),
  amount: tzsAmount,
  method: z.enum(["CASH", "BANK_TRANSFER", "MOBILE_MONEY", "CHEQUE"], "Pick how it was paid."),
  paidAt: z.string().refine((v) => parseLocalDate(v) !== null, "Enter the payment date."),
  reference: optionalText,
});

export async function recordPayment(formData: FormData) {
  const me = await requireCapability("invoices:edit");
  const parsed = paySchema.safeParse(Object.fromEntries(formData));
  const id = idOf(formData);
  const path = `/invoices/${id}`;
  if (!parsed.success) flash(path, "error", parsed.error.issues[0].message);
  const d = parsed.data;
  if (d.paidAt > todayInputValue()) flash(path, "error", "The payment date cannot be in the future.");
  let err: string | null;
  try {
    err = await db.$transaction(
    async (tx) => {
      const inv = await tx.invoice.findUnique({ where: { id: d.id } });
      if (!inv) return "Invoice not found.";
      if (inv.status === "DRAFT") return "Mark the invoice as sent before recording payments.";
      if (inv.status === "VOID" || inv.status === "PAID") return "This invoice is not open for payments.";
      const paid = (await tx.payment.aggregate({ where: { invoiceId: d.id }, _sum: { amount: true } }))._sum.amount ?? 0;
      const balance = inv.total - paid;
      if (d.amount > balance) return `That is more than the balance of TZS ${balance.toLocaleString("en-US")}.`;
      await tx.payment.create({ data: { invoiceId: d.id, amount: d.amount, method: d.method, reference: d.reference, paidAt: parseLocalDate(d.paidAt)! } });
      await tx.invoice.update({ where: { id: d.id }, data: { status: d.amount === balance ? "PAID" : "PARTIAL" } });
      return null;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") err = "Another payment was being recorded at the same time. Please try again.";
    else throw e;
  }
  if (!err) {
    await audit(me, "invoice.payment", "Invoice", d.id, `Recorded ${formatTZS(d.amount)} (${d.method.toLowerCase().replace("_", " ")}) on ${await invoiceLabel(d.id)}`);
  }
  flash(path, err ? "error" : "ok", err ?? "Payment recorded.");
}
