"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { audit, invoiceLabel } from "@/lib/audit";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatDate, formatTZS } from "@/lib/format";
import { flash } from "@/lib/flash";
import { nextCreditNoteNumber, nextInvoiceNumber } from "@/lib/invoices";
import { settledStatus } from "@/lib/invoice-calc";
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

const editSchema = z.object({
  id: z.string().min(1, "Invoice not found."),
  dueDate: z.string().refine((v) => parseLocalDate(v) !== null, "Enter the due date."),
  notes: optionalText,
});

export async function updateInvoice(formData: FormData) {
  const me = await requireCapability("invoices:edit");
  const parsed = editSchema.safeParse(Object.fromEntries(formData));
  const id = idOf(formData);
  const path = `/invoices/${id}`;
  if (!parsed.success) flash(path, "error", parsed.error.issues[0].message);
  const d = parsed.data;
  const inv = await db.invoice.findUnique({ where: { id: d.id }, select: { issueDate: true, status: true } });
  if (!inv) flash(path, "error", "Invoice not found.");
  if (inv.status === "VOID") flash(path, "error", "A voided invoice cannot be edited.");
  const dueDate = parseLocalDate(d.dueDate)!;
  if (dueDate < inv.issueDate) flash(path, "error", "The due date cannot be before the issue date.");
  await db.invoice.update({ where: { id: d.id }, data: { dueDate, notes: d.notes } });
  await audit(me, "invoice.edit", "Invoice", d.id, `Edited ${await invoiceLabel(d.id)}: due ${formatDate(dueDate)}${d.notes ? ` · notes: ${d.notes}` : ""}`);
  flash(path, "ok", "Invoice details updated.");
}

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
  let err: string | null;
  try {
    err = await db.$transaction(
      async (tx) => {
        const inv = await tx.invoice.findUnique({
          where: { id },
          include: {
            payments: { where: { reversedAt: null }, select: { id: true } },
            creditNotes: { where: { voidedAt: null }, select: { id: true } },
          },
        });
        if (!inv) return "Invoice not found.";
        if (inv.status === "VOID") return "Already void.";
        if (inv.payments.length > 0) return "This invoice has payments, so reverse them before voiding.";
        if (inv.creditNotes.length > 0) return "This invoice has credit notes, so void them before voiding.";
        await tx.invoice.update({ where: { id }, data: { status: "VOID" } });
        await tx.job.updateMany({ where: { invoiceId: id }, data: { invoiceId: null } });
        return null;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") {
      err = "Another payment or credit was being changed at the same time. Please try again.";
    } else throw e;
  }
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
      if (inv.status === "VOID" || inv.status === "PAID" || inv.status === "CREDITED") return "This invoice is not open for payments.";
      const paid = (await tx.payment.aggregate({ where: { invoiceId: d.id, reversedAt: null }, _sum: { amount: true } }))._sum.amount ?? 0;
      const credited = (await tx.creditNote.aggregate({ where: { invoiceId: d.id, voidedAt: null }, _sum: { amount: true } }))._sum.amount ?? 0;
      const balance = inv.total - paid - credited;
      if (balance <= 0) return "This invoice is already settled.";
      if (d.amount > balance) return `That is more than the balance of TZS ${balance.toLocaleString("en-US")}.`;
      await tx.payment.create({ data: { invoiceId: d.id, amount: d.amount, method: d.method, reference: d.reference, paidAt: parseLocalDate(d.paidAt)! } });
      await tx.invoice.update({
        where: { id: d.id },
        data: { status: settledStatus(inv.status, inv.total, paid + d.amount, credited) },
      });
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

const reverseSchema = z.object({
  paymentId: z.string().min(1, "Payment not found."),
  reason: z.string().trim().min(3, "Give a reason for reversing this payment.").max(200, "That reason is too long."),
});

export async function reversePayment(formData: FormData) {
  const me = await requireCapability("invoices:edit");
  const parsed = reverseSchema.safeParse(Object.fromEntries(formData));
  const paymentId = String(formData.get("paymentId") ?? "");
  if (!parsed.success) {
    const payment = await db.payment.findUnique({ where: { id: paymentId }, select: { invoiceId: true } });
    flash(payment ? `/invoices/${payment.invoiceId}` : "/invoices", "error", parsed.error.issues[0].message);
  }
  const d = parsed.data;
  const payment = await db.payment.findUnique({ where: { id: d.paymentId }, select: { invoiceId: true } });
  const path = payment ? `/invoices/${payment.invoiceId}` : "/invoices";
  type Result = { error: string } | { invoiceId: string; amount: number; method: string };
  let result: Result;
  try {
    result = await db.$transaction(
      async (tx) => {
        const p = await tx.payment.findUnique({ where: { id: d.paymentId }, include: { invoice: true } });
        if (!p) return { error: "Payment not found." };
        if (p.reversedAt) return { error: "This payment was already reversed." };
        await tx.payment.update({
          where: { id: p.id },
          data: { reversedAt: new Date(), reversalReason: d.reason },
        });
        const inv = p.invoice;
        const paid = (await tx.payment.aggregate({ where: { invoiceId: inv.id, reversedAt: null }, _sum: { amount: true } }))._sum.amount ?? 0;
        const credited = (await tx.creditNote.aggregate({ where: { invoiceId: inv.id, voidedAt: null }, _sum: { amount: true } }))._sum.amount ?? 0;
        await tx.invoice.update({
          where: { id: inv.id },
          data: { status: settledStatus(inv.status, inv.total, paid, credited) },
        });
        return { invoiceId: inv.id, amount: p.amount, method: p.method };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") {
      result = { error: "Another payment or credit was being changed at the same time. Please try again." };
    } else throw e;
  }
  if ("error" in result) flash(path, "error", result.error);
  await audit(
    me,
    "invoice.payment_reversed",
    "Invoice",
    result.invoiceId,
    `Reversed ${formatTZS(result.amount)} (${result.method.toLowerCase().replace("_", " ")}) on ${await invoiceLabel(result.invoiceId)}: ${d.reason}`,
  );
  flash(`/invoices/${result.invoiceId}`, "ok", "Payment reversed. The invoice balance was updated.");
}

const creditSchema = z.object({
  id: z.string().min(1, "Invoice not found."),
  amount: tzsAmount,
  issuedAt: z.string().refine((v) => parseLocalDate(v) !== null, "Enter the credit note date."),
  reason: z.string().trim().min(3, "Give a reason for this credit note.").max(200, "That reason is too long."),
});

export async function createCreditNote(formData: FormData) {
  const me = await requireCapability("invoices:edit");
  const parsed = creditSchema.safeParse(Object.fromEntries(formData));
  const id = idOf(formData);
  const path = `/invoices/${id}`;
  if (!parsed.success) flash(path, "error", parsed.error.issues[0].message);
  const d = parsed.data;
  if (d.issuedAt > todayInputValue()) flash(path, "error", "The credit note date cannot be in the future.");
  const issuedAt = parseLocalDate(d.issuedAt)!;
  type Result = { error: string } | { id: string; number: string; amount: number };
  let result: Result | null = null;
  let numberClash = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      result = await db.$transaction(
        async (tx) => {
          const inv = await tx.invoice.findUnique({ where: { id: d.id } });
          if (!inv) return { error: "Invoice not found." };
          if (inv.status === "DRAFT") return { error: "Mark the invoice as sent before issuing credit notes." };
          if (inv.status === "VOID") return { error: "A voided invoice cannot receive a credit note." };
          if (issuedAt < inv.issueDate) return { error: "The credit note date cannot be before the invoice issue date." };
          const paid = (await tx.payment.aggregate({ where: { invoiceId: inv.id, reversedAt: null }, _sum: { amount: true } }))._sum.amount ?? 0;
          const credited = (await tx.creditNote.aggregate({ where: { invoiceId: inv.id, voidedAt: null }, _sum: { amount: true } }))._sum.amount ?? 0;
          const balance = inv.total - paid - credited;
          if (balance <= 0) return { error: "This invoice has no outstanding balance to credit." };
          if (d.amount > balance) return { error: `That is more than the balance of TZS ${balance.toLocaleString("en-US")}.` };
          const number = await nextCreditNoteNumber(attempt);
          const cn = await tx.creditNote.create({
            data: { number, invoiceId: inv.id, amount: d.amount, reason: d.reason, issuedAt },
          });
          await tx.invoice.update({
            where: { id: inv.id },
            data: { status: settledStatus(inv.status, inv.total, paid, credited + d.amount) },
          });
          return { id: cn.id, number: cn.number, amount: cn.amount };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      break;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        numberClash = true;
        continue;
      }
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") {
        result = { error: "Another payment or credit was being changed at the same time. Please try again." };
        break;
      }
      throw e;
    }
  }
  if (!result) result = { error: numberClash ? "Could not number the credit note. Try again." : "Could not issue the credit note." };
  if ("error" in result) flash(path, "error", result.error);
  await audit(me, "invoice.credit_note", "Invoice", id, `Issued credit note ${result.number} for ${formatTZS(result.amount)} on ${await invoiceLabel(id)}: ${d.reason}`);
  flash(path, "ok", `Credit note ${result.number} issued for ${formatTZS(result.amount)}.`);
}

const voidCreditSchema = z.object({
  creditNoteId: z.string().min(1, "Credit note not found."),
  reason: z.string().trim().min(3, "Give a reason for voiding this credit note.").max(200, "That reason is too long."),
});

export async function voidCreditNote(formData: FormData) {
  const me = await requireCapability("invoices:edit");
  const parsed = voidCreditSchema.safeParse(Object.fromEntries(formData));
  const creditNoteId = String(formData.get("creditNoteId") ?? "");
  if (!parsed.success) {
    const cn = await db.creditNote.findUnique({ where: { id: creditNoteId }, select: { invoiceId: true } });
    flash(cn ? `/invoices/${cn.invoiceId}` : "/invoices", "error", parsed.error.issues[0].message);
  }
  const d = parsed.data;
  type Result = { error: string } | { invoiceId: string; number: string; amount: number };
  let result: Result;
  try {
    result = await db.$transaction(
      async (tx) => {
        const cn = await tx.creditNote.findUnique({ where: { id: d.creditNoteId }, include: { invoice: true } });
        if (!cn) return { error: "Credit note not found." };
        if (cn.voidedAt) return { error: "This credit note was already voided." };
        if (cn.invoice.status === "VOID") return { error: "A credit note on a voided invoice cannot be changed." };
        await tx.creditNote.update({
          where: { id: cn.id },
          data: { voidedAt: new Date(), voidReason: d.reason },
        });
        const inv = cn.invoice;
        const paid = (await tx.payment.aggregate({ where: { invoiceId: inv.id, reversedAt: null }, _sum: { amount: true } }))._sum.amount ?? 0;
        const credited = (await tx.creditNote.aggregate({ where: { invoiceId: inv.id, voidedAt: null }, _sum: { amount: true } }))._sum.amount ?? 0;
        await tx.invoice.update({
          where: { id: inv.id },
          data: { status: settledStatus(inv.status, inv.total, paid, credited) },
        });
        return { invoiceId: inv.id, number: cn.number, amount: cn.amount };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") {
      result = { error: "Another payment or credit was being changed at the same time. Please try again." };
    } else throw e;
  }
  if ("error" in result) {
    const cn = await db.creditNote.findUnique({ where: { id: d.creditNoteId }, select: { invoiceId: true } });
    flash(cn ? `/invoices/${cn.invoiceId}` : "/invoices", "error", result.error);
  }
  await audit(me, "invoice.credit_note_void", "Invoice", result.invoiceId, `Voided credit note ${result.number} (${formatTZS(result.amount)}) on ${await invoiceLabel(result.invoiceId)}: ${d.reason}`);
  flash(`/invoices/${result.invoiceId}`, "ok", `Credit note ${result.number} voided. The invoice balance was updated.`);
}
