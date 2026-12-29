"use server";

import { z } from "zod";
import { audit } from "@/lib/audit";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatTZS } from "@/lib/format";
import { flash } from "@/lib/flash";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";
import { optionalText, tzsAmount } from "@/lib/validation";

export type ExpenseFormState = { error?: string; values?: Record<string, string> };

const opt = (label: string, max: number, decimals = false) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ?? "").replace(/[,\s]/g, ""))
    .refine((v) => v === "" || (decimals ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(v), `${label} must be a number.`)
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (v > 0 && v <= max), `${label} looks wrong.`);

const schema = z.object({
  category: z.enum(["FUEL", "REPAIRS", "TYRES", "TOLLS_PARKING", "DRIVER_ALLOWANCE", "OFFICE", "INSURANCE_LICENCE", "OTHER"], "Pick a category."),
  amount: tzsAmount,
  date: z.string().trim().refine((v) => parseLocalDate(v) !== null, "Enter the date."),
  paymentMethod: z.enum(["CASH", "BANK_TRANSFER", "MOBILE_MONEY", "CHEQUE"], "Pick how it was paid."),
  truckId: z.string().trim().optional(),
  employeeId: z.string().trim().optional(),
  description: optionalText,
  receiptRef: optionalText,
  station: optionalText,
  litres: opt("Litres", 2000, true),
  odometerKm: opt("Odometer", 5_000_000),
});

export async function addExpense(_prev: ExpenseFormState, formData: FormData): Promise<ExpenseFormState> {
  const me = await requireCapability("expenses:edit");
  const values = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const d = parsed.data;
  if (d.date > todayInputValue()) return { error: "The date cannot be in the future.", values };
  const isFuel = d.category === "FUEL";
  if (isFuel && !d.truckId) return { error: "Pick the truck that was fuelled.", values };
  if (!isFuel && (d.litres || d.station)) return { error: "Litres and station are only for fuel.", values };
  if (d.odometerKm && !d.truckId) return { error: "Pick a truck to record an odometer reading.", values };
  const truck = d.truckId ? await db.truck.findUnique({ where: { id: d.truckId } }) : null;
  if (d.truckId && !truck) return { error: "Truck not found.", values };
  if (d.employeeId && !(await db.employee.findUnique({ where: { id: d.employeeId } }))) return { error: "Employee not found.", values };

  const expenseId = await db.$transaction(async (tx) => {
    const created = await tx.expense.create({
      data: {
        category: d.category, amount: d.amount, date: parseLocalDate(d.date)!, paymentMethod: d.paymentMethod,
        truckId: d.truckId || null, employeeId: d.employeeId || null, description: d.description, receiptRef: d.receiptRef,
        station: isFuel ? d.station : null, litres: isFuel ? d.litres : null, odometerKm: d.odometerKm,
      },
    });
    if (truck && d.odometerKm && d.odometerKm > truck.odometerKm) {
      await tx.truck.update({ where: { id: truck.id }, data: { odometerKm: d.odometerKm } });
    }
    return created.id;
  });
  await audit(me, "expense.create", "Expense", expenseId, `Recorded ${enumLabel(d.category)} expense of ${formatTZS(d.amount)}${truck ? ` for ${truck.plateNumber}` : ""}`);
  flash("/expenses", "ok", "Expense recorded.");
}

export async function deleteExpense(formData: FormData) {
  const me = await requireCapability("expenses:delete");
  const id = String(formData.get("id") ?? "");
  const linked = await db.expense.findFirst({ where: { id, payrollEntryId: { not: null } } });
  if (linked) flash("/expenses", "error", "This is a salary payment. Undo it in Payroll instead.");
  const rent = await db.expense.findFirst({ where: { id, rentPaymentId: { not: null } } });
  if (rent) flash("/expenses", "error", "This is a trailer rent payment. Undo it on the trailer's page instead.");
  const before = await db.expense.findUnique({ where: { id } });
  const res = await db.expense.deleteMany({ where: { id } });
  if (res.count && before) {
    await audit(me, "expense.delete", "Expense", id, `Deleted ${enumLabel(before.category)} expense of ${formatTZS(before.amount)} dated ${before.date.toISOString().slice(0, 10)}${before.description ? ` (${before.description})` : ""}`);
  }
  flash("/expenses", res.count ? "ok" : "error", res.count ? "Expense deleted." : "Expense not found.");
}
