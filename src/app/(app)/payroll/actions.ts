"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatTZS } from "@/lib/format";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";
import { MONTH, currentMonth, netPay, tripPayByDriver } from "@/lib/payroll";
import { optionalText } from "@/lib/validation";

// flash() appends ?ok=… to a bare path, so payroll keeps the month in its own redirect helper.
function go(month: string, kind: "ok" | "error", msg: string): never {
  revalidatePath("/payroll");
  redirect(`/payroll?${new URLSearchParams({ month, [kind]: msg })}`);
}

const monthOf = (fd: FormData) => {
  const m = String(fd.get("month") ?? "");
  return MONTH.test(m) && m <= currentMonth() ? m : currentMonth();
};

export async function generatePayroll(formData: FormData) {
  const me = await requireCapability("payroll:edit");
  const month = monthOf(formData);
  const trips = await tripPayByDriver(month);
  const [people, existing] = await Promise.all([
    db.employee.findMany({ where: { OR: [{ status: { not: "TERMINATED" } }, { id: { in: [...trips.keys()] } }] } }),
    db.payrollEntry.findMany({ where: { month }, select: { employeeId: true } }),
  ]);
  const have = new Set(existing.map((e) => e.employeeId));
  const rows = people
    .filter((p) => !have.has(p.id))
    .map((p) => {
      const tripPay = trips.get(p.id)?.pay ?? 0;
      // Someone who has left is only owed the trips they delivered, not a monthly salary.
      const baseSalary = p.status === "TERMINATED" ? 0 : p.baseSalary;
      return { employeeId: p.id, month, baseSalary, tripPay, net: baseSalary + tripPay };
    })
    .filter((r) => r.baseSalary > 0 || r.tripPay > 0);
  if (rows.length === 0) go(month, "error", "Nothing to generate. Everyone with pay already has an entry for this month.");
  await db.payrollEntry.createMany({
    data: rows.map((r) => ({ employeeId: r.employeeId, month, baseSalary: r.baseSalary, tripPay: r.tripPay, netPay: r.net })),
    skipDuplicates: true,
  });
  await audit(me, "payroll.generate", "Payroll", null, `Generated ${month} payroll for ${rows.length} ${rows.length === 1 ? "person" : "people"}`);
  go(month, "ok", `Payroll created for ${rows.length} ${rows.length === 1 ? "person" : "people"}.`);
}

const amount = (label: string) =>
  z.string().trim().optional().transform((v) => (v ?? "").replace(/[,\s]/g, ""))
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 50_000_000), `${label} must be whole shillings.`)
    .transform((v) => (v === "" ? 0 : Number(v)));

const editSchema = z.object({ id: z.string().min(1), allowances: amount("Allowances"), deductions: amount("Deductions"), advances: amount("Advances"), notes: optionalText });

export async function saveEntry(formData: FormData) {
  const me = await requireCapability("payroll:edit");
  const month = monthOf(formData);
  const parsed = editSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) go(month, "error", parsed.error.issues[0].message);
  const d = parsed.data;
  const entry = await db.payrollEntry.findUnique({ where: { id: d.id }, include: { employee: { select: { fullName: true } } } });
  if (!entry) go(month, "error", "Entry not found.");
  if (entry!.paidAt) go(month, "error", "This salary is already paid. Undo the payment to change it.");
  const net = netPay({ ...entry!, allowances: d.allowances, deductions: d.deductions, advances: d.advances });
  if (net < 0) go(month, "error", "Deductions and advances are more than the pay. Net pay cannot be negative.");
  const res = await db.payrollEntry.updateMany({ where: { id: d.id, paidAt: null }, data: { allowances: d.allowances, deductions: d.deductions, advances: d.advances, notes: d.notes, netPay: net } });
  if (res.count) {
    await audit(me, "payroll.edit", "Payroll", d.id, `Changed ${entry!.employee.fullName}'s ${entry!.month} pay: allowances ${formatTZS(d.allowances)}, deductions ${formatTZS(d.deductions)}, advances ${formatTZS(d.advances)}, net ${formatTZS(net)}`);
  }
  go(month, res.count ? "ok" : "error", res.count ? "Saved." : "This salary is already paid.");
}

export async function recalcTrips(formData: FormData) {
  await requireCapability("payroll:edit");
  const month = monthOf(formData);
  const entry = await db.payrollEntry.findUnique({ where: { id: String(formData.get("id") ?? "") } });
  if (!entry) go(month, "error", "Entry not found.");
  if (entry!.paidAt) go(month, "error", "This salary is already paid.");
  const tripPay = (await tripPayByDriver(entry!.month)).get(entry!.employeeId)?.pay ?? 0;
  const net = netPay({ ...entry!, tripPay });
  if (net < 0) go(month, "error", "Net pay would be negative. Reduce the deductions first.");
  await db.payrollEntry.updateMany({ where: { id: entry!.id, paidAt: null }, data: { tripPay, netPay: net } });
  go(month, "ok", "Trip pay recalculated from delivered jobs.");
}

const paySchema = z.object({
  id: z.string().min(1),
  paidAt: z.string().refine((v) => parseLocalDate(v) !== null, "Enter the payment date."),
  method: z.enum(["CASH", "BANK_TRANSFER", "MOBILE_MONEY", "CHEQUE"], "Pick how it was paid."),
});

export async function markPaid(formData: FormData) {
  const me = await requireCapability("payroll:edit");
  const month = monthOf(formData);
  const parsed = paySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) go(month, "error", parsed.error.issues[0].message);
  const d = parsed.data;
  if (d.paidAt > todayInputValue()) go(month, "error", "The payment date cannot be in the future.");
  const err = await db.$transaction(async (tx) => {
    const entry = await tx.payrollEntry.findUnique({ where: { id: d.id }, include: { employee: true } });
    if (!entry) return "Entry not found.";
    const paidAt = parseLocalDate(d.paidAt)!;
    const res = await tx.payrollEntry.updateMany({ where: { id: d.id, paidAt: null }, data: { paidAt } });
    if (res.count === 0) return "Already marked as paid.";
    if (entry.netPay > 0) {
      await tx.expense.create({
        data: { category: "SALARIES", amount: entry.netPay, date: paidAt, paymentMethod: d.method, employeeId: entry.employeeId, payrollEntryId: entry.id, description: `Salary ${entry.month}: ${entry.employee.fullName}` },
      });
    }
    return null;
  });
  if (!err) {
    const e = await db.payrollEntry.findUnique({ where: { id: d.id }, include: { employee: { select: { fullName: true } } } });
    await audit(me, "payroll.paid", "Payroll", d.id, `Paid ${e?.employee.fullName ?? "salary"} ${formatTZS(e?.netPay ?? 0)} for ${e?.month ?? month} (${d.method.toLowerCase().replace("_", " ")})`);
  }
  go(month, err ? "error" : "ok", err ?? "Marked as paid and recorded as an expense.");
}

export async function undoPaid(formData: FormData) {
  const me = await requireCapability("payroll:edit");
  const month = monthOf(formData);
  const id = String(formData.get("id") ?? "");
  const ok = await db.$transaction(async (tx) => {
    const res = await tx.payrollEntry.updateMany({ where: { id, paidAt: { not: null } }, data: { paidAt: null } });
    if (res.count === 0) return false;
    await tx.expense.deleteMany({ where: { payrollEntryId: id } });
    return true;
  });
  if (ok) {
    const e = await db.payrollEntry.findUnique({ where: { id }, include: { employee: { select: { fullName: true } } } });
    await audit(me, "payroll.undo_paid", "Payroll", id, `Undid the salary payment for ${e?.employee.fullName ?? "an employee"} (${e?.month ?? month}, ${formatTZS(e?.netPay ?? 0)})`);
  }
  go(month, ok ? "ok" : "error", ok ? "Payment undone and the expense removed." : "That salary is not marked as paid.");
}

export async function removeEntry(formData: FormData) {
  const me = await requireCapability("payroll:edit");
  const month = monthOf(formData);
  const id = String(formData.get("id") ?? "");
  const before = await db.payrollEntry.findUnique({ where: { id }, include: { employee: { select: { fullName: true } } } });
  const res = await db.payrollEntry.deleteMany({ where: { id, paidAt: null } });
  if (res.count && before) await audit(me, "payroll.remove", "Payroll", id, `Removed ${before.employee.fullName}'s ${before.month} payroll entry (${formatTZS(before.netPay)})`);
  go(month, res.count ? "ok" : "error", res.count ? "Entry removed." : "Only unpaid entries can be removed.");
}
